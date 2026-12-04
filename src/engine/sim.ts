// The whole fight, as pure functions: step(state, input) advances one fixed tick and returns the new state plus what
// happened, for the UI to turn into animation, sound and screen effects. No DOM, no timing, no Math.random.
import { rand } from './rng';
import {
  AIM_RANGE, ATTACKERS, BLOCK, CAMP, CHARGE, CIRCLE_DIST, COMBO, COMBO_GRACE, ENEMIES, MAGE, OVERPOWER, PLAYER, SHOT, TICK, type ClassId, type EnemyType,
} from './tuning';
import type { Enemy, GameEvent, HitKind, Input, Player, Shot, State, Vec } from './types';
import { PERKS, PERK_IDS, RIFT, XP, mods, swingFor, xpToNext, type PerkId } from './perks';
import { WORLD_SEED, collide, openness, zone } from './world';

const len = (v: Vec) => Math.hypot(v.x, v.z);
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, z: a.z - b.z });
const dirOf = (a: number): Vec => ({ x: Math.sin(a), z: Math.cos(a) });
const angleOf = (v: Vec) => Math.atan2(v.x, v.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const turnTo = (from: number, to: number, max: number) => { const d = wrap(to - from); return from + Math.max(-max, Math.min(max, d)); };
const alive = (e: Enemy) => e.state !== 'dead';
const targetable = (e: Enemy) => alive(e) && e.state !== 'spawn';

export function newPlayer(at: Vec): Player {
  return { pos: { ...at }, vel: { x: 0, z: 0 }, facing: Math.PI, hp: PLAYER.hp, maxHp: PLAYER.hp, calm: 99, action: { kind: 'none' },
    blocking: false, blockT: 0, sincePress: 99, chargeCd: 0, overpowerT: 0, invuln: 0, queued: false, grace: 0, lastStep: -1 };
}

/** A new game: the warrior at the start of the zone, every camp asleep. */
export function newGame(seed: number, worldSeed = WORLD_SEED, cls: ClassId = 'warrior'): State {
  const z = zone(worldSeed);
  return { tick: 0, seed, worldSeed, cls, shots: [], phase: 'fight', player: newPlayer(z.start), enemies: [], nextId: 1,
    camps: z.camps.map(c => ({ id: c.id, status: 'dormant', timer: 0 })),
    level: 1, xp: 0, perks: {}, kills: 0, killsBy: {}, rift: { camps: 0, need: RIFT.first, boss: null, round: 0 }, choices: null, pending: 0 };
}

/** Take one of the upgrades on offer; if more level-ups are waiting, the next three come straight away. */
export function choose(prev: State, perk: PerkId): State {
  const s: State = structuredClone(prev);
  if (!s.choices?.includes(perk)) return s;
  s.perks[perk] = (s.perks[perk] ?? 0) + 1;
  const m = mods(s);
  if (perk === 'vigour') s.player.hp += m.maxHp - s.player.maxHp;
  s.player.maxHp = m.maxHp;
  s.choices = null;
  if (s.pending > 0) { s.pending--; s.choices = rollChoices(s); }
  return s;
}

/** Three different upgrades that aren't maxed out yet. */
function rollChoices(s: State): PerkId[] {
  const pool = PERK_IDS.filter(id => (s.perks[id] ?? 0) < PERKS[id].max), out: PerkId[] = [];
  while (out.length < 3 && pool.length) { let r: number; [r, s.seed] = rand(s.seed); out.push(pool.splice(Math.floor(r * pool.length), 1)[0]); }
  return out;
}

function gainXp(s: State, amount: number, at: Vec, ev: GameEvent[]) {
  s.xp += amount;
  ev.push({ type: 'xp', amount, pos: { ...at } });
  while (s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level); s.level++;
    ev.push({ type: 'levelUp', level: s.level });
    if (s.choices) s.pending++; else s.choices = rollChoices(s);
  }
}

/** The Chieftain rises a little way ahead of you, on open ground. */
function spawnBoss(s: State, ev: GameEvent[]) {
  const p = s.player, z = zone(s.worldSeed);
  let at = { x: p.pos.x, z: p.pos.z - 8 };
  for (let k = 0; k < 16; k++) {
    const a = Math.PI + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * 0.4, c = { x: p.pos.x + Math.sin(a) * 9, z: p.pos.z + Math.cos(a) * 9 };
    if (openness(z, c) <= 0) { at = c; break; }
  }
  const d = ENEMIES.chieftain, hp = Math.round(d.hp * (1 + RIFT.bossScale * s.rift.round));
  const id = s.nextId++;
  s.enemies.push({ id, type: 'chieftain', camp: 0, home: { ...at }, pos: { ...at }, knock: { x: 0, z: 0 }, facing: Math.PI, hp, maxHp: hp,
    state: 'spawn', t: d.spawn, cd: 1, token: false, orbit: 1, slow: 0 });
  s.rift.boss = id;
  ev.push({ type: 'spawn', id }, { type: 'bossRises', id, pos: { ...at } });
}

/** Advance one tick. */
export function step(prev: State, input: Input): { state: State; events: GameEvent[] } {
  const s: State = structuredClone(prev);
  const ev: GameEvent[] = [];
  s.tick++;
  if (s.phase !== 'fight' || s.choices) return { state: s, events: ev }; // run over (or won), or picking an upgrade
  const p = s.player;
  updatePlayer(s, p, input, ev);
  for (const e of s.enemies) updateEnemy(s, e, ev);
  updateShots(s, ev);
  assignTokens(s);
  separate(s);
  s.enemies = s.enemies.filter(e => !(e.state === 'dead' && e.t > 4));
  updateCamps(s, ev);
  if (p.hp <= 0) { s.phase = 'dead'; ev.push({ type: 'die' }); }
  return { state: s, events: ev };
}

// ---------------------------------------------------------------------------------------------------------------- player

/** Auto-aim: the enemy nearest to you, weighted towards the direction you're pushing (or facing). */
export function pickTarget(s: State, range: number, aim: number): Enemy | null {
  let best: Enemy | null = null, bestScore = Infinity;
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = sub(e.pos, s.player.pos), dist = len(d);
    if (dist > range) continue;
    const score = dist + Math.abs(wrap(angleOf(d) - aim)) * 1.6;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function updatePlayer(s: State, p: Player, input: Input, ev: GameEvent[]) {
  const mv = len(input.move) > 0.12 ? input.move : { x: 0, z: 0 };
  const moving = len(mv) > 0;
  const aim = moving ? angleOf(mv) : p.facing;
  p.chargeCd = Math.max(0, p.chargeCd - TICK);
  p.invuln = Math.max(0, p.invuln - TICK);
  if (p.overpowerT > 0) p.overpowerT = Math.max(0, p.overpowerT - TICK);
  p.grace = Math.max(0, p.grace - TICK);
  // Out of the fight for a while, health comes back.
  p.calm += TICK;
  const m = mods(s);
  if (p.calm > m.regenAfter && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + m.regen * TICK);
  const a = p.action;
  // Block works any time except mid-charge or mid-overpower, cutting a swing short, so the cue can always be answered.
  const busy = a.kind === 'charge' || a.kind === 'overpower' || a.kind === 'blast';

  // Block: hold to block.
  const wasBlocking = p.blocking;
  p.blocking = input.block && !busy;
  if (p.blocking) { if (!wasBlocking) p.blockT = 0; else p.blockT += TICK; }
  // Every press opens the parry window (even a tap too quick to see as held, and every press when spamming).
  p.sincePress += TICK;
  if ((input.blockTap || (p.blocking && !wasBlocking)) && !busy) p.sincePress = 0;
  if ((p.blocking || p.sincePress === 0) && (a.kind === 'swing' || a.kind === 'cast' || a.kind === 'recover')) p.action = { kind: 'none' };

  // Start actions.
  const mage = s.cls === 'mage';
  if (mage && input.overpower && p.overpowerT > 0) {
    // Fire Blast: an explosion round the nearest enemy.
    const t = pickTarget(s, MAGE.bolt.range, aim);
    p.action = { kind: 'blast', t: 0, target: t?.id ?? null, hit: false };
    p.overpowerT = 0; p.blocking = false; p.queued = false;
    ev.push({ type: 'overpower' });
  } else if (mage && input.charge && p.chargeCd <= 0 && p.action.kind !== 'blast') {
    blink(s, p, aim, m, ev);
  } else if (mage && input.strike && !p.blocking) {
    // Frost Bolt: cast at the nearest enemy (auto-aimed); holding it keeps casting.
    if (p.action.kind === 'none') startCast(s, p, aim);
    else if (p.action.kind === 'cast') p.queued = true;
  } else if (mage) {
    // (no new action)
  } else if (input.overpower && p.overpowerT > 0 && !(p.action.kind === 'charge')) {
    const t = pickTarget(s, AIM_RANGE + 1, aim);
    p.action = { kind: 'overpower', t: 0, target: t?.id ?? null, hit: false };
    p.overpowerT = 0; p.blocking = false; p.queued = false;
    ev.push({ type: 'overpower' });
  } else if (input.charge && p.chargeCd <= 0 && p.action.kind !== 'charge' && p.action.kind !== 'overpower') {
    const t = pickTarget(s, CHARGE.range, aim);
    const dir = t ? norm(sub(t.pos, p.pos)) : dirOf(aim);
    p.action = { kind: 'charge', t: 0, target: t?.id ?? null, dir, hit: false };
    p.chargeCd = m.chargeCd; p.blocking = false; p.queued = false; p.facing = angleOf(dir);
    ev.push({ type: 'charge' });
  } else if (input.strike && !p.blocking) {
    // Strike: swing at the nearest enemy (auto-aimed); holding it chains the combo.
    const cur = p.action;
    if (cur.kind === 'none') startSwing(s, p, p.grace > 0 && p.lastStep < COMBO.length - 1 ? p.lastStep + 1 : 0, aim, ev);
    else if (cur.kind === 'swing') p.queued = true;
  }

  // Run the current action.
  const act = p.action;
  let speed = 0;
  if (act.kind === 'swing') {
    const sw = swingFor(s, act.step), tgt = s.enemies.find(e => e.id === act.target && targetable(e));
    act.t += TICK;
    if (act.t <= sw.windup + sw.active) lungeTowards(p, tgt, sw.lunge / (sw.windup + sw.active));
    else damp(p, 0.75);
    if (tgt) p.facing = turnTo(p.facing, angleOf(sub(tgt.pos, p.pos)), PLAYER.turn * 2 * TICK);
    if (!act.hit && act.t >= sw.windup) { act.hit = true; meleeHit(s, p, sw.range, sw.arc, sw.damage, sw.knock, sw.hitstop, act.step === 2, 'strike', ev); }
    const total = sw.windup + sw.active + sw.recover;
    // A queued tap cuts the recovery short and starts the next swing.
    if (p.queued && act.step < COMBO.length - 1 && act.t >= sw.windup + sw.active + sw.recover * 0.4) { p.queued = false; startSwing(s, p, act.step + 1, aim, ev); }
    else if (act.t >= total) { p.lastStep = act.step; p.grace = act.step < COMBO.length - 1 ? COMBO_GRACE : 0; p.action = { kind: 'none' }; p.queued = false; }
  } else if (act.kind === 'charge') {
    act.t += TICK;
    const tgt = s.enemies.find(e => e.id === act.target && alive(e));
    if (tgt) act.dir = norm(sub(tgt.pos, p.pos));
    p.vel = { x: act.dir.x * CHARGE.speed, z: act.dir.z * CHARGE.speed };
    p.facing = angleOf(act.dir);
    p.invuln = Math.max(p.invuln, 0.1);
    const contact = tgt && len(sub(tgt.pos, p.pos)) <= PLAYER.radius + ENEMIES[tgt.type].radius + 0.25;
    if (contact || act.t >= (tgt ? CHARGE.maxTime : CHARGE.noTargetDist / CHARGE.speed)) {
      if (tgt || contact) chargeImpact(s, p, ev);
      p.vel = { x: p.vel.x * 0.15, z: p.vel.z * 0.15 };
      p.action = { kind: 'recover', t: 0, dur: CHARGE.recover };
    }
  } else if (act.kind === 'overpower') {
    const tgt = s.enemies.find(e => e.id === act.target && targetable(e));
    act.t += TICK;
    if (act.t <= OVERPOWER.windup + OVERPOWER.active) lungeTowards(p, tgt, OVERPOWER.lunge / (OVERPOWER.windup + OVERPOWER.active));
    else damp(p, 0.7);
    if (tgt) p.facing = turnTo(p.facing, angleOf(sub(tgt.pos, p.pos)), PLAYER.turn * 3 * TICK);
    if (!act.hit && act.t >= OVERPOWER.windup) { act.hit = true; meleeHit(s, p, OVERPOWER.range, OVERPOWER.arc, m.overpower, OVERPOWER.knock, OVERPOWER.hitstop, true, 'overpower', ev); }
    if (act.t >= OVERPOWER.windup + OVERPOWER.active + OVERPOWER.recover) p.action = { kind: 'none' };
  } else if (act.kind === 'cast') {
    const b = MAGE.bolt, tgt = s.enemies.find(e => e.id === act.target && targetable(e));
    const wind = b.windup / m.speed, total = (b.windup + b.recover) / m.speed;
    act.t += TICK;
    speed = PLAYER.speed * m.move * b.walk; // walking while casting
    if (tgt) p.facing = turnTo(p.facing, angleOf(sub(tgt.pos, p.pos)), PLAYER.turn * 2 * TICK);
    if (!act.fired && act.t >= wind) {
      act.fired = true;
      const dir = tgt ? norm(sub(tgt.pos, p.pos)) : dirOf(p.facing);
      fire(s, { kind: 'frost', mine: true, owner: 0, from: p.pos, dir, speed: b.speed, damage: b.damage * m.damage, pierce: m.pierce }, ev);
    }
    if (act.t >= total) { p.action = { kind: 'none' }; if (p.queued) { p.queued = false; startCast(s, p, aim); } }
  } else if (act.kind === 'blast') {
    const b = MAGE.blast, tgt = s.enemies.find(e => e.id === act.target && targetable(e));
    act.t += TICK; damp(p, 0.6);
    if (tgt) p.facing = turnTo(p.facing, angleOf(sub(tgt.pos, p.pos)), PLAYER.turn * 3 * TICK);
    if (!act.hit && act.t >= b.windup) {
      act.hit = true;
      const at = tgt ? { ...tgt.pos } : { x: p.pos.x + Math.sin(p.facing) * 4, z: p.pos.z + Math.cos(p.facing) * 4 };
      ev.push({ type: 'blast', pos: at });
      let first = true;
      for (const e of s.enemies) {
        if (!targetable(e) || len(sub(e.pos, at)) > b.radius + ENEMIES[e.type].radius) continue;
        damageEnemy(s, e, m.blast, norm(sub(e.pos, at)), b.knock, true, 'blast', first ? b.hitstop : 0, ev);
        first = false;
      }
    }
    if (act.t >= b.windup + b.recover) p.action = { kind: 'none' };
  } else if (act.kind === 'recover') {
    act.t += TICK; damp(p, 0.8);
    if (act.t >= act.dur) p.action = { kind: 'none' };
  } else {
    speed = PLAYER.speed * m.move * (p.blocking ? PLAYER.blockSpeed : 1);
  }

  // Free movement: accelerate towards the stick, ease to a stop, turn smoothly. He only moves when you drag.
  const go = mv, going = moving;
  const casting = p.action.kind === 'cast';
  if (p.action.kind === 'none' || casting) {
    const want = { x: go.x * speed, z: go.z * speed };
    const dv = sub(want, p.vel), dl = len(dv);
    const rate = (going ? PLAYER.accel : PLAYER.decel) * TICK;
    if (dl <= rate) p.vel = want; else p.vel = { x: p.vel.x + dv.x / dl * rate, z: p.vel.z + dv.z / dl * rate };
    if (casting) {
      // Casting faces the target (set above); the walk doesn't turn her.
    } else if (p.blocking) {
      // Blocking turns you to face whoever is about to hit you (generous on a touchscreen).
      const threat = s.enemies.filter(e => e.state === 'windup' || e.state === 'strike').sort((x, y) => len(sub(x.pos, p.pos)) - len(sub(y.pos, p.pos)))[0];
      const to = threat ? angleOf(sub(threat.pos, p.pos)) : moving ? angleOf(mv) : p.facing;
      p.facing = turnTo(p.facing, to, PLAYER.turn * TICK);
    } else if (going) p.facing = turnTo(p.facing, angleOf(go), PLAYER.turn * TICK);
  }
  p.pos = { x: p.pos.x + p.vel.x * TICK, z: p.pos.z + p.vel.z * TICK };
  collide(s.worldSeed, p.pos, PLAYER.radius);
}

/** Frost Bolt: start a cast at the nearest enemy. */
function startCast(s: State, p: Player, aim: number) {
  const t = pickTarget(s, MAGE.bolt.range, aim);
  if (t) p.facing = angleOf(sub(t.pos, p.pos)); else p.facing = aim;
  p.action = { kind: 'cast', t: 0, target: t?.id ?? null, fired: false };
}

/** Blink: jump a short way the way you're dragging (or facing), stopping short of anything solid. Shimmer freezes
 *  enemies near where you were. */
function blink(s: State, p: Player, aim: number, m: ReturnType<typeof mods>, ev: GameEvent[]) {
  const from = { ...p.pos }, dir = dirOf(aim);
  let to = { ...from };
  for (let d = 0.5; d <= MAGE.blink.distance; d += 0.5) {
    const c = { x: from.x + dir.x * d, z: from.z + dir.z * d }, check = { ...c };
    collide(s.worldSeed, check, PLAYER.radius);
    if (len(sub(check, c)) > 0.05) break; // something in the way
    to = c;
  }
  p.pos = to; p.vel = { x: 0, z: 0 }; p.facing = aim;
  p.chargeCd = m.blinkCd; p.invuln = Math.max(p.invuln, MAGE.blink.invuln); p.blocking = false; p.queued = false;
  p.action = { kind: 'recover', t: 0, dur: MAGE.blink.recover };
  if (m.freeze) for (const e of s.enemies) if (targetable(e) && len(sub(e.pos, from)) < 3) { e.state = 'stunned'; e.t = m.freeze; e.token = false; }
  ev.push({ type: 'blink', from, to: { ...to } }, { type: 'charge' });
}

/** Launch a projectile. */
function fire(s: State, o: { kind: Shot['kind']; mine: boolean; owner: number; from: Vec; dir: Vec; speed: number; damage: number; pierce?: number }, ev: GameEvent[]) {
  const id = s.nextId++;
  s.shots.push({ id, kind: o.kind, mine: o.mine, owner: o.owner, pos: { x: o.from.x + o.dir.x * 0.6, z: o.from.z + o.dir.z * 0.6 },
    vel: { x: o.dir.x * o.speed, z: o.dir.z * o.speed }, damage: o.damage, life: SHOT.life, pierce: o.pierce ?? 0, hit: [] });
  ev.push({ type: 'shot', id, kind: o.kind, mine: o.mine });
}

/** Move every projectile; the player's hit enemies, enemies' hit the player, who can block them (holding Block) or
 *  send them back at the shooter (Block pressed just as one arrives). */
function updateShots(s: State, ev: GameEvent[]) {
  const p = s.player, m = mods(s), keep: Shot[] = [];
  for (const sh of s.shots) {
    sh.pos = { x: sh.pos.x + sh.vel.x * TICK, z: sh.pos.z + sh.vel.z * TICK };
    sh.life -= TICK;
    let gone = sh.life <= 0;
    if (sh.mine) {
      for (const e of s.enemies) {
        if (gone || !targetable(e) || sh.hit.includes(e.id)) continue;
        if (len(sub(e.pos, sh.pos)) > ENEMIES[e.type].radius + SHOT.radius) continue;
        const kind: HitKind = sh.kind === 'frost' ? 'frost' : 'reflect';
        damageEnemy(s, e, sh.damage, norm(sh.vel), sh.kind === 'frost' ? 1.5 : 4, kind === 'reflect', kind, kind === 'reflect' ? 0.08 : 0.03, ev);
        if (sh.kind === 'frost' && alive(e)) e.slow = MAGE.bolt.slow;
        sh.hit.push(e.id);
        ev.push({ type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
        if (sh.pierce-- <= 0) gone = true;
      }
    } else if (!gone && len(sub(p.pos, sh.pos)) < PLAYER.radius + SHOT.radius && s.phase === 'fight') {
      if (p.action.kind === 'charge' || p.invuln > 0) { keep.push(sh); continue; }
      gone = true;
      if (p.sincePress <= m.parryWindow) {
        // Parried: it flies back at whoever fired it, harder.
        const owner = s.enemies.find(e => e.id === sh.owner && alive(e));
        const dir = owner ? norm(sub(owner.pos, p.pos)) : norm({ x: -sh.vel.x, z: -sh.vel.z });
        fire(s, { kind: sh.kind, mine: true, owner: 0, from: p.pos, dir, speed: SHOT.reflectSpeed, damage: sh.damage * SHOT.reflectDamage }, ev);
        p.overpowerT = OVERPOWER.window;
        ev.push({ type: 'reflect', pos: { ...p.pos } }, { type: 'overpowerReady' });
      } else if (p.blocking) {
        const dmg = Math.round(sh.damage * (1 - m.blockReduce));
        p.hp -= dmg; p.calm = 0; p.facing = angleOf({ x: -sh.vel.x, z: -sh.vel.z });
        ev.push({ type: 'blocked', id: sh.owner, damage: dmg });
      } else {
        p.hp -= sh.damage; p.invuln = PLAYER.hurtInvuln; p.calm = 0;
        ev.push({ type: 'hurt', damage: sh.damage }, { type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
      }
    }
    if (!gone) keep.push(sh);
  }
  s.shots = keep;
}

/** Where the arrow points: the Chieftain while he's up, otherwise the nearest camp you haven't cleared. */
export function objective(s: State): Vec | null {
  const boss = s.rift.boss === null ? undefined : s.enemies.find(e => e.id === s.rift.boss && alive(e));
  if (boss) return { ...boss.pos };
  const z = zone(s.worldSeed), p = s.player.pos;
  let best: Vec | null = null, bd = Infinity;
  for (const c of s.camps) {
    if (c.status === 'cleared') continue;
    const d = z.camps.find(x => x.id === c.id)!, dist = Math.hypot(d.x - p.x, d.z - p.z);
    if (dist < bd) { bd = dist; best = { x: d.x, z: d.z }; }
  }
  return best;
}

/** The nearest enemy that can be hit. */
export function nearest(s: State): Enemy | null {
  let best: Enemy | null = null, bd = Infinity;
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = len(sub(e.pos, s.player.pos));
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/** The attack about to land on you, if any: for the Block button's cue. `now` is true inside the parry window. */
export function threat(s: State): { id: number; left: number; total: number; now: boolean } | null {
  const p = s.player;
  let best: Enemy | null = null;
  for (const e of s.enemies) {
    if (e.state !== 'windup') continue;
    const d = ENEMIES[e.type], to = sub(p.pos, e.pos);
    if (len(to) > d.reach + PLAYER.radius + 0.5) continue;
    if (!best || e.t < best.t) best = e;
  }
  // A shot on its way counts too: its time to arrive is the countdown.
  const win = mods(s).parryWindow;
  let shot: { id: number; left: number; total: number } | null = null;
  for (const sh of s.shots) {
    if (sh.mine) continue;
    const rel = sub(p.pos, sh.pos), along = (rel.x * sh.vel.x + rel.z * sh.vel.z) / len(sh.vel);
    if (along < 0) continue;
    const miss = Math.abs(rel.x * sh.vel.z - rel.z * sh.vel.x) / len(sh.vel);
    if (miss > PLAYER.radius + SHOT.radius + 0.2) continue;
    const left = along / len(sh.vel);
    if (!shot || left < shot.left) shot = { id: sh.owner, left, total: Math.max(left, 0.6) };
  }
  if (shot && (!best || shot.left < best.t)) return { ...shot, now: shot.left <= win };
  if (!best) return null;
  return { id: best.id, left: best.t, total: ENEMIES[best.type].windup, now: best.t <= win };
}

function startSwing(s: State, p: Player, stepIdx: number, aim: number, ev: GameEvent[]) {
  const t = pickTarget(s, AIM_RANGE, aim);
  if (t) p.facing = angleOf(sub(t.pos, p.pos));
  else p.facing = aim;
  p.action = { kind: 'swing', step: stepIdx, t: 0, target: t?.id ?? null, hit: false };
  p.grace = 0;
  ev.push({ type: 'swing', step: stepIdx });
}

/** Step towards the target, stopping at arm's length (or just forwards when there's no target). */
function lungeTowards(p: Player, tgt: Enemy | undefined, speed: number) {
  if (tgt) {
    const d = sub(tgt.pos, p.pos), dist = len(d), stop = PLAYER.radius + ENEMIES[tgt.type].radius + 0.35;
    const go = Math.max(0, Math.min(speed, (dist - stop) / TICK));
    p.vel = { x: d.x / (dist || 1) * go, z: d.z / (dist || 1) * go };
  } else {
    const f = dirOf(p.facing);
    p.vel = { x: f.x * speed * 0.5, z: f.z * speed * 0.5 };
  }
}

const damp = (p: Player, k: number) => { p.vel = { x: p.vel.x * k, z: p.vel.z * k }; };
const norm = (v: Vec): Vec => { const l = len(v) || 1; return { x: v.x / l, z: v.z / l }; };

function meleeHit(s: State, p: Player, range: number, arc: number, damage: number, knock: number, hitstop: number, heavy: boolean, kind: 'strike' | 'overpower', ev: GameEvent[]) {
  let any = false;
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = sub(e.pos, p.pos), dist = len(d);
    if (dist > range + ENEMIES[e.type].radius) continue;
    if (Math.abs(wrap(angleOf(d) - p.facing)) > arc / 2 && dist > PLAYER.radius + ENEMIES[e.type].radius + 0.2) continue;
    damageEnemy(s, e, damage, norm(d), knock, heavy, kind, any ? 0 : hitstop, ev);
    any = true;
  }
}

function chargeImpact(s: State, p: Player, ev: GameEvent[]) {
  let first = true;
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = sub(e.pos, p.pos);
    if (len(d) > CHARGE.splash + ENEMIES[e.type].radius) continue;
    damageEnemy(s, e, mods(s).chargeDamage, norm(d), CHARGE.knock, true, 'charge', first ? CHARGE.hitstop : 0, ev);
    if (alive(e)) { e.state = 'stunned'; e.t = CHARGE.stun; e.token = false; }
    first = false;
  }
}

function damageEnemy(s: State, e: Enemy, damage: number, dir: Vec, knock: number, heavy: boolean, kind: HitKind, hitstop: number, ev: GameEvent[]) {
  const d = ENEMIES[e.type], m = mods(s);
  aggroCamp(s, e.camp);
  // Keen Edge: a chance to hit twice as hard. Bloodthirst: heal a little on every hit.
  let r: number; [r, s.seed] = rand(s.seed);
  const crit = kind !== 'thorns' && r < m.crit;
  damage = Math.round(damage * (crit ? 2 : 1));
  if (kind !== 'thorns' && m.leech) s.player.hp = Math.min(s.player.maxHp, s.player.hp + m.leech);
  e.hp -= damage;
  const k = knock * d.knockScale;
  e.knock = { x: e.knock.x + dir.x * k, z: e.knock.z + dir.z * k };
  ev.push({ type: 'hit', id: e.id, damage, pos: { ...e.pos }, heavy: heavy || crit, hitstop: crit ? Math.max(hitstop, 0.07) : hitstop, kind, crit });
  if (e.hp <= 0) {
    e.hp = 0; e.state = 'dead'; e.t = 0; e.token = false;
    e.knock = { x: e.knock.x * 1.6, z: e.knock.z * 1.6 };
    ev.push({ type: 'kill', id: e.id, pos: { ...e.pos } });
    s.kills++;
    s.killsBy[e.type] = (s.killsBy[e.type] ?? 0) + 1;
    gainXp(s, XP[e.type], e.pos, ev);
    // Killing the Chieftain completes the run.
    if (e.type === 'chieftain') {
      s.rift = { camps: 0, need: s.rift.need + RIFT.more, boss: null, round: s.rift.round + 1 };
      s.phase = 'won';
      ev.push({ type: 'bossDown', pos: { ...e.pos } });
    }
    return;
  }
  // A hit interrupts a wind-up, unless the enemy has poise; stuns and staggers keep running.
  if (e.state === 'stunned' || e.state === 'staggered') return;
  if (d.poise && (e.state === 'windup' || e.state === 'strike')) return;
  e.state = 'hurt'; e.t = d.hurt * (heavy ? 1.6 : 1);
  if (d.poise) e.t = d.hurt;
}

// --------------------------------------------------------------------------------------------------------------- enemies

function updateEnemy(s: State, e: Enemy, ev: GameEvent[]) {
  const d = ENEMIES[e.type], p = s.player;
  // Knockback slides and fades.
  e.pos = { x: e.pos.x + e.knock.x * TICK, z: e.pos.z + e.knock.z * TICK };
  const fade = Math.pow(0.0015, TICK);
  e.knock = { x: e.knock.x * fade, z: e.knock.z * fade };
  collide(s.worldSeed, e.pos, d.radius);
  // Frost Bolt slows: everything it does runs at a little over half speed.
  const pace = e.slow > 0 ? 1 - MAGE.bolt.slowBy : 1;
  e.slow = Math.max(0, e.slow - TICK);
  e.t -= TICK * pace; e.cd -= TICK * pace;
  if (e.state === 'dead') { e.t += TICK * (2 + pace); return; }
  const to = sub(p.pos, e.pos), dist = len(to), face = angleOf(to);
  const touch = d.radius + PLAYER.radius;
  switch (e.state) {
    case 'spawn': if (e.t <= 0) { e.state = e.camp === 0 ? 'chase' : 'idle'; e.facing = face; } break; // the boss comes straight for you
    case 'idle':
      // Waiting at camp until you come close.
      if (s.phase === 'fight' && dist < CAMP.aggro) aggroCamp(s, e.camp);
      break;
    case 'home': {
      // Gave up the chase: walk home, healing on the way.
      const g = sub(e.home, e.pos), gl = len(g);
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.5 * TICK);
      if (gl < 0.3) { e.state = 'idle'; e.hp = e.maxHp; break; }
      const m = Math.min(d.speed * 1.2 * TICK, gl);
      e.pos = { x: e.pos.x + g.x / gl * m, z: e.pos.z + g.z / gl * m };
      e.facing = turnTo(e.facing, angleOf(g), 8 * TICK);
      break;
    }
    case 'hurt': case 'stunned': case 'staggered': if (e.t <= 0) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.3); } break;
    case 'chase': {
      if (s.phase === 'dead') break;
      // Too far from home: the whole camp gives up and goes back.
      if (e.camp !== 0 && Math.hypot(p.pos.x - e.home.x, p.pos.z - e.home.z) > CAMP.leash) {
        for (const o of s.enemies) if (o.camp === e.camp && o.state === 'chase') { o.state = 'home'; o.token = false; }
        break;
      }
      if (d.ranged) {
        // Ranged: keep your distance (back off if too close, close in if too far), then shoot.
        const want = d.ranged.range, off = dist - want;
        let mv: Vec = { x: 0, z: 0 };
        if (off > 1) mv = { x: to.x / dist, z: to.z / dist };
        else if (off < -2) mv = { x: -to.x / dist, z: -to.z / dist };
        else mv = { x: -to.z / dist * e.orbit * 0.5, z: to.x / dist * e.orbit * 0.5 };
        const sp = d.speed * pace * TICK;
        e.pos = { x: e.pos.x + mv.x * sp, z: e.pos.z + mv.z * sp };
        e.facing = turnTo(e.facing, face, 8 * TICK);
        if (e.cd <= 0 && dist < want + 4) { e.state = 'windup'; e.t = d.windup; e.facing = face; ev.push({ type: 'windup', id: e.id }); }
        break;
      }
      let goal: Vec;
      if (e.token) {
        if (dist <= d.reach * 0.8 + touch - 0.4 && e.cd <= 0) { e.state = 'windup'; e.t = d.windup; e.facing = face; ev.push({ type: 'windup', id: e.id }); break; }
        goal = dist > d.reach * 0.7 + touch - 0.4 ? p.pos : e.pos;
      } else {
        // Wait your turn: hold a ring around the player, drifting round it.
        const ang = Math.atan2(-to.x, -to.z) + e.orbit * 0.35;
        goal = { x: p.pos.x + Math.sin(ang) * CIRCLE_DIST, z: p.pos.z + Math.cos(ang) * CIRCLE_DIST };
      }
      const g = sub(goal, e.pos), gl = len(g);
      const sp = d.speed * pace * (e.token ? 1 : 0.55);
      if (gl > 0.15) { const m = Math.min(sp * TICK, gl); e.pos = { x: e.pos.x + g.x / gl * m, z: e.pos.z + g.z / gl * m }; }
      e.facing = turnTo(e.facing, face, 8 * TICK);
      break;
    }
    case 'windup':
      // Tracks you for most of the wind-up, then commits: that's your moment to dodge or parry.
      if (e.t > d.windup * 0.35) e.facing = turnTo(e.facing, face, 6 * TICK);
      if (e.t <= 0) { e.state = 'strike'; e.t = d.active; enemyStrike(s, e, ev); }
      break;
    case 'strike': if (e.t <= 0) { e.state = 'recover'; e.t = d.recover; } break;
    case 'recover': if (e.t <= 0) { e.state = 'chase'; let r: number; [r, s.seed] = rand(s.seed); e.cd = d.cooldown + r * 0.5; } break;
  }
}

function enemyStrike(s: State, e: Enemy, ev: GameEvent[]) {
  const d = ENEMIES[e.type], p = s.player;
  ev.push({ type: 'enemySwing', id: e.id });
  if (d.ranged) {
    // Shoot where you are now (it's up to you to block, parry or step aside).
    fire(s, { kind: d.ranged.shot, mine: false, owner: e.id, from: e.pos, dir: norm(sub(p.pos, e.pos)), speed: d.ranged.speed, damage: d.damage }, ev);
    return;
  }
  const to = sub(p.pos, e.pos), dist = len(to);
  if (dist > d.reach + PLAYER.radius || Math.abs(wrap(angleOf(to) - e.facing)) > d.arc / 2) return;
  if (p.action.kind === 'charge' || p.invuln > 0) return;
  const m = mods(s);
  if (p.blocking || p.sincePress <= m.parryWindow) {
    // Blocks from any side, turning to face the hit; a press just before it lands parries.
    p.facing = angleOf(sub(e.pos, p.pos));
    if (p.sincePress <= m.parryWindow) {
      e.state = 'staggered'; e.t = BLOCK.parryStagger; e.token = false;
      const away = norm(sub(e.pos, p.pos));
      e.knock = { x: away.x * 3 * d.knockScale, z: away.z * 3 * d.knockScale };
      p.overpowerT = OVERPOWER.window;
      ev.push({ type: 'parry', id: e.id, pos: { ...e.pos } }, { type: 'overpowerReady' });
      return;
    }
    const dmg = Math.round(d.damage * (1 - m.blockReduce));
    p.hp -= dmg; p.calm = 0;
    // Spiked Shield: blocked hits hurt the attacker.
    if (m.thorns) damageEnemy(s, e, m.thorns, norm(sub(e.pos, p.pos)), 1, false, 'thorns', 0, ev);
    const away = norm(sub(p.pos, e.pos)), push = d.poise ? 4 : 1.5;
    p.vel = { x: p.vel.x + away.x * push, z: p.vel.z + away.z * push };
    ev.push({ type: 'blocked', id: e.id, damage: dmg });
    return;
  }
  p.hp -= d.damage; p.invuln = PLAYER.hurtInvuln; p.calm = 0;
  const away = norm(sub(p.pos, e.pos)), push = d.poise ? 6 : 2;
  p.vel = { x: p.vel.x + away.x * push, z: p.vel.z + away.z * push };
  ev.push({ type: 'hurt', damage: d.damage });
}

/** The nearest few enemies get to attack; the rest wait. Anyone mid-swing keeps their turn. */
function assignTokens(s: State) {
  const p = s.player;
  const ready = s.enemies.filter(e => alive(e) && e.state !== 'spawn');
  const keep = ready.filter(e => e.token && (e.state === 'windup' || e.state === 'strike' || e.state === 'recover'));
  const rest = ready.filter(e => !keep.includes(e) && e.state === 'chase' && !ENEMIES[e.type].ranged)
    .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos)));
  for (const e of ready) e.token = keep.includes(e);
  for (const e of rest.slice(0, Math.max(0, ATTACKERS - keep.length))) e.token = true;
}

/** Nobody overlaps: enemies push each other apart, and the player shoves them. */
function separate(s: State) {
  const bodies = s.enemies.filter(e => alive(e) && e.state !== 'spawn');
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i], ra = ENEMIES[a.type].radius;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j], d = sub(b.pos, a.pos), dist = len(d) || 0.01, min = ra + ENEMIES[b.type].radius;
      if (dist < min) { const push = (min - dist) / 2; a.pos.x -= d.x / dist * push; a.pos.z -= d.z / dist * push; b.pos.x += d.x / dist * push; b.pos.z += d.z / dist * push; }
    }
    const p = s.player, d = sub(a.pos, p.pos), dist = len(d) || 0.01, min = ra + PLAYER.radius;
    if (dist < min && p.action.kind !== 'charge') {
      const push = min - dist;
      a.pos.x += d.x / dist * push * 0.75; a.pos.z += d.z / dist * push * 0.75;
      p.pos.x -= d.x / dist * push * 0.25; p.pos.z -= d.z / dist * push * 0.25;
    }
  }
}

// ----------------------------------------------------------------------------------------------------------------- camps

/** Wake camps you come near (their enemies rise from the ground), put untouched ones back to sleep when you leave,
 *  notice when one is cleared, and bring cleared ones back after a while once you're out of sight. */
function updateCamps(s: State, ev: GameEvent[]) {
  const z = zone(s.worldSeed), p = s.player;
  for (const c of s.camps) {
    const def = z.camps.find(d => d.id === c.id)!;
    const dist = Math.hypot(p.pos.x - def.x, p.pos.z - def.z);
    const mine = s.enemies.filter(e => e.camp === c.id && alive(e));
    if (c.status === 'dormant' && dist < CAMP.wake && s.phase === 'fight') {
      def.enemies.forEach((type, k) => {
        const a = (k / def.enemies.length) * Math.PI * 2 + 0.4;
        let r: number; [r, s.seed] = rand(s.seed);
        const ring = type === 'chieftain' ? 0 : 2.4 + r * 1.2;
        const home = { x: def.x + Math.sin(a) * ring, z: def.z + Math.cos(a) * ring };
        const d = ENEMIES[type];
        s.enemies.push({ id: s.nextId++, type, camp: c.id, home: { ...home }, pos: { ...home }, knock: { x: 0, z: 0 }, facing: r * 6.28,
          hp: d.hp, maxHp: d.hp, state: 'spawn', t: d.spawn + r * 0.4, cd: 0.5 + r * 0.5, token: false, orbit: r < 0.5 ? -1 : 1, slow: 0 });
        ev.push({ type: 'spawn', id: s.nextId - 1 });
      });
      c.status = 'awake';
      ev.push({ type: 'campWoke', id: c.id });
    } else if (c.status === 'awake') {
      if (!mine.length) {
        c.status = 'cleared'; c.timer = CAMP.respawn; ev.push({ type: 'campCleared', id: c.id, boss: !!def.boss });
        // The rift: every camp cleared fills the bar; the Chieftain rises once it's full.
        if (s.rift.boss === null && ++s.rift.camps >= s.rift.need) spawnBoss(s, ev);
      }
      else if (dist > CAMP.sleep && mine.every(e => e.state === 'idle' || e.state === 'spawn' || e.state === 'home')) {
        s.enemies = s.enemies.filter(e => e.camp !== c.id);
        c.status = 'dormant';
      }
    } else if (c.status === 'cleared') {
      c.timer -= TICK;
      if (c.timer <= 0 && dist > CAMP.sleep) c.status = 'dormant';
    }
  }
}

/** A camp's enemies all join in once one of them notices you or gets hit. */
function aggroCamp(s: State, camp: number) {
  for (const e of s.enemies) if (e.camp === camp && (e.state === 'idle' || e.state === 'home')) e.state = 'chase';
}

export type { EnemyType };
