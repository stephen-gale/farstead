// The whole fight, as pure functions: step(state, input) advances one fixed tick and returns the new state plus what
// happened, for the UI to turn into animation, sound and screen effects. No DOM, no timing, no Math.random.
import { rand } from './rng';
import {
  AIM_RANGE, ATTACKERS, BLOCK, CAMP, CHARGE, CIRCLE_DIST, COMBO, COMBO_GRACE, ENEMIES, OVERPOWER, PLAYER, TICK, type EnemyType,
} from './tuning';
import type { Enemy, GameEvent, Input, Player, State, Vec } from './types';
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
    blocking: false, blockT: 0, chargeCd: 0, overpowerT: 0, invuln: 0, queued: false, grace: 0, lastStep: -1 };
}

/** A new game: the warrior at the start of the zone, every camp asleep. */
export function newGame(seed: number, worldSeed = WORLD_SEED): State {
  const z = zone(worldSeed);
  return { tick: 0, seed, worldSeed, phase: 'fight', player: newPlayer(z.start), enemies: [], nextId: 1,
    camps: z.camps.map(c => ({ id: c.id, status: 'dormant', timer: 0 })),
    level: 1, xp: 0, perks: {}, kills: 0, rift: { kills: 0, need: RIFT.first, boss: null, round: 0 }, choices: null, pending: 0 };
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
    state: 'spawn', t: d.spawn, cd: 1, token: false, orbit: 1 });
  s.rift.boss = id;
  ev.push({ type: 'spawn', id }, { type: 'bossRises', id, pos: { ...at } });
}

/** Advance one tick. */
export function step(prev: State, input: Input): { state: State; events: GameEvent[] } {
  const s: State = structuredClone(prev);
  const ev: GameEvent[] = [];
  s.tick++;
  if (s.phase === 'dead' || s.choices) return { state: s, events: ev }; // run over, or picking an upgrade
  const p = s.player;
  updatePlayer(s, p, input, ev);
  for (const e of s.enemies) updateEnemy(s, e, ev);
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
  const busy = a.kind === 'charge' || a.kind === 'overpower';

  // Block: hold to block.
  const wasBlocking = p.blocking;
  p.blocking = input.block && !busy;
  if (p.blocking) { if (!wasBlocking) p.blockT = 0; else p.blockT += TICK; if (a.kind === 'swing' || a.kind === 'recover') p.action = { kind: 'none' }; }

  // Start actions.
  if (input.overpower && p.overpowerT > 0 && !(p.action.kind === 'charge')) {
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
  } else if (act.kind === 'recover') {
    act.t += TICK; damp(p, 0.8);
    if (act.t >= act.dur) p.action = { kind: 'none' };
  } else {
    speed = PLAYER.speed * m.move * (p.blocking ? PLAYER.blockSpeed : 1);
  }

  // Free movement: accelerate towards the stick, ease to a stop, turn smoothly. He only moves when you drag.
  const go = mv, going = moving;
  if (p.action.kind === 'none') {
    const want = { x: go.x * speed, z: go.z * speed };
    const dv = sub(want, p.vel), dl = len(dv);
    const rate = (going ? PLAYER.accel : PLAYER.decel) * TICK;
    if (dl <= rate) p.vel = want; else p.vel = { x: p.vel.x + dv.x / dl * rate, z: p.vel.z + dv.z / dl * rate };
    if (p.blocking) {
      // Blocking turns you to face whoever is about to hit you (generous on a touchscreen).
      const threat = s.enemies.filter(e => e.state === 'windup' || e.state === 'strike').sort((x, y) => len(sub(x.pos, p.pos)) - len(sub(y.pos, p.pos)))[0];
      const to = threat ? angleOf(sub(threat.pos, p.pos)) : moving ? angleOf(mv) : p.facing;
      p.facing = turnTo(p.facing, to, PLAYER.turn * TICK);
    } else if (going) p.facing = turnTo(p.facing, angleOf(go), PLAYER.turn * TICK);
  }
  p.pos = { x: p.pos.x + p.vel.x * TICK, z: p.pos.z + p.vel.z * TICK };
  collide(s.worldSeed, p.pos, PLAYER.radius);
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
  if (!best) return null;
  return { id: best.id, left: best.t, total: ENEMIES[best.type].windup, now: best.t <= mods(s).parryWindow };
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

function damageEnemy(s: State, e: Enemy, damage: number, dir: Vec, knock: number, heavy: boolean, kind: 'strike' | 'charge' | 'overpower' | 'thorns', hitstop: number, ev: GameEvent[]) {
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
    gainXp(s, XP[e.type], e.pos, ev);
    // The rift: every kill fills the bar; the Chieftain rises once it's full, and killing him starts it again.
    if (e.type === 'chieftain') {
      s.rift = { kills: 0, need: s.rift.need + RIFT.more, boss: null, round: s.rift.round + 1 };
      ev.push({ type: 'bossDown', pos: { ...e.pos } });
    } else if (s.rift.boss === null && ++s.rift.kills >= s.rift.need) spawnBoss(s, ev);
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
  e.t -= TICK; e.cd -= TICK;
  if (e.state === 'dead') { e.t += 2 * TICK; return; }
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
      const sp = d.speed * (e.token ? 1 : 0.55);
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
  const to = sub(p.pos, e.pos), dist = len(to);
  if (dist > d.reach + PLAYER.radius || Math.abs(wrap(angleOf(to) - e.facing)) > d.arc / 2) return;
  if (p.action.kind === 'charge' || p.invuln > 0) return;
  const m = mods(s);
  if (p.blocking) {
    // Blocks from any side, turning to face the hit.
    p.facing = angleOf(sub(e.pos, p.pos));
    if (p.blockT <= m.parryWindow) {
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
  const rest = ready.filter(e => !keep.includes(e) && (e.state === 'chase'))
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
          hp: d.hp, maxHp: d.hp, state: 'spawn', t: d.spawn + r * 0.4, cd: 0.5 + r * 0.5, token: false, orbit: r < 0.5 ? -1 : 1 });
        ev.push({ type: 'spawn', id: s.nextId - 1 });
      });
      c.status = 'awake';
      ev.push({ type: 'campWoke', id: c.id });
    } else if (c.status === 'awake') {
      if (!mine.length) { c.status = 'cleared'; c.timer = CAMP.respawn; ev.push({ type: 'campCleared', id: c.id, boss: !!def.boss }); }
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
