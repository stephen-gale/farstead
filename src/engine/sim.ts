// The whole fight, as pure functions: step(state, input) advances one fixed tick and returns the new state plus what
// happened, for the UI to turn into animation, sound and screen effects. No DOM, no timing, no Math.random.
import { rand } from './rng';
import {
  AIM_RANGE, ATTACKERS, AWAKEN, BLOCK, CAMP, CHARGE, CIRCLE_DIST, COMBO_GRACE, DEFENCE, ENEMIES, OVERPOWER, PLAYER, RAGE, RAGE_ABILITIES, BOSSES, isBoss, SHOT, type Ground, SLOWED, THUNDERCLAP, TICK, WHIRLWIND, type EnemyType,
} from './tuning';
import type { Enemy, GameEvent, HitKind, Input, Player, Shot, State, Vec } from './types';
import { MAX_LEVEL, QUEST, QUESTS, SHRINE, XP, type QuestId, addFx, bossLevel, campLevel, comboOf, dealtBy, defence, mobScale, questLevel, takenFrom, xpFor, mods, swingFor, talentFx, validTalents, xpToNext, type Build } from './talents';
import { LOOT, gearFxOf, kitOf, rollItem, stylesOf } from './loot';
import { along, route } from './nav';
import { inTown } from './town';
import { BIOME_LABEL } from './names';
import { CHUNKS, WORLD, WORLD_SEED, woodAt, collide, depthIn, dungeonAt, inCave, standable, zone } from './world';

const len = (v: Vec) => Math.hypot(v.x, v.z);
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, z: a.z - b.z });
const dirOf = (a: number): Vec => ({ x: Math.sin(a), z: Math.cos(a) });
const angleOf = (v: Vec) => Math.atan2(v.x, v.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const turnTo = (from: number, to: number, max: number) => { const d = wrap(to - from); return from + Math.max(-max, Math.min(max, d)); };
const alive = (e: Enemy) => e.state !== 'dead';
const targetable = (e: Enemy) => alive(e) && e.state !== 'spawn' && e.state !== 'lying';

export function newPlayer(at: Vec): Player {
  return { pos: { ...at }, vel: { x: 0, z: 0 }, facing: Math.PI, hp: PLAYER.hp, maxHp: PLAYER.hp, calm: 99, action: { kind: 'none' },
    blocking: false, blockT: 0, sincePress: 99, chargeCd: 0, overpowerT: 0, invuln: 0, queued: false, grace: 0, lastStep: -1, rage: 0, mounted: false, runT: 0 };
}

/** A new run: the character (its level, talents and gear from `build`) at the start of a zone laid out from
 *  `worldSeed`, every camp asleep. */
export function newGame(seed: number, worldSeed = WORLD_SEED, build: Build = { level: 1, xp: 0 }): State {
  const z = zone(worldSeed), kit = build.kit ?? kitOf({}), style = build.style && kit.styles[build.style] ? build.style : 'shield', gear = gearFxOf(kit, style);
  const level = Math.max(1, Math.min(MAX_LEVEL, build.level)), runLevel = Math.max(1, build.runLevel ?? 1), talents = validTalents(build.talents, level);
  const s: State = { tick: 0, seed, worldSeed, shots: [], phase: 'fight', player: newPlayer(z.start), enemies: [], nextId: 1,
    camps: z.camps.map(c => ({ id: c.id, status: 'dormant', timer: 0 })),
    level, xp: build.xp, xpRun: 0, runLevel, rageAbility: RAGE_ABILITIES.includes(build.rageAbility ?? 'whirlwind') ? build.rageAbility ?? 'whirlwind' : RAGE_ABILITIES[0], talents, gear, fx: addFx(talentFx(talents), gear), kit, style, loot: [], found: [],
    kills: 0, killsBy: {}, quest: { id: 'ears', have: 0 }, quests: 0, boss: null,
    shrines: z.shrines.map(sh => ({ id: sh.id, kind: sh.kind, used: false })), buff: null, zapT: 0, place: 'town' };
  s.player.hp = s.player.maxHp = mods(s).maxHp;
  s.quest = takeQuest(s);
  return s;
}

export const questOf = (s: State) => QUESTS.find(q => q.id === s.quest.id)!;

/** The next quest. */
const takeQuest = (s: State, not?: string): State['quest'] => ({ id: pickQuest(s, not), have: 0 });
/** The name of the quest you're on. */
export const questName = (s: State) => questOf(s).name;

/** A quest this map has enough of the right mobs for (not the one just done, if there's a choice). */
function pickQuest(s: State, not?: string): QuestId {
  const all = zone(s.worldSeed).camps.flatMap(c => c.enemies);
  const of = QUESTS;
  // (Every map has every boss's lair; but a run starts on an ordinary quest.)
  let can = of.filter(q => q.kind === 'boss' ? not !== undefined : all.filter(e => q.from.includes(e)).length >= q.need / q.chance * QUEST.supply);
  if (can.length > 1) can = can.filter(q => q.id !== not);
  if (!can.length) can = of;
  let r: number; [r, s.seed] = rand(s.seed);
  return can[Math.floor(r * can.length)].id;
}

/** A quest's finished: its XP, its reward (flung from the last mob it needed, like any drop, so you see it land and
 *  whether it's a blue: one now and then), and the next quest straight away. */
function finishQuest(s: State, ev: GameEvent[], from: Vec) {
  const ql = questLevel(s.runLevel), q = questOf(s), xp = Math.round(q.xp * mobScale(ql).xp * xpFor(ql, s.level, true));
  s.quests++;
  ev.push({ type: 'questDone', id: q.id, xp });
  gainXp(s, xp, s.player.pos, ev, true);
  for (let k = 0; k < LOOT.quest; k++) dropItem(s, from, ev, LOOT.blueChance, true);
  s.quest = takeQuest(s, q.id);
  ev.push({ type: 'questStart', id: s.quest.id });
}

/** XP goes to the character; each level (the ding) makes it a little stronger and heals it fully. */
function gainXp(s: State, amount: number, at: Vec, ev: GameEvent[], quest = false) {
  s.xpRun += amount;
  ev.push({ type: 'xp', amount, pos: { ...at }, ...(quest ? { quest: true as const } : {}) });
  if (s.level >= MAX_LEVEL) return;
  s.xp += amount;
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level); s.level++;
    s.player.hp = s.player.maxHp = mods(s).maxHp;
    ev.push({ type: 'levelUp', level: s.level });
  }
  if (s.level >= MAX_LEVEL) s.xp = 0;
}

/** Walking into an area or back out to the forest: its name comes up (nothing moves you: the areas are joined to the
 *  forest by their passages). */
function updateCave(s: State, ev: GameEvent[]) {
  const z = zone(s.worldSeed), here: string = dungeonAt(z, s.player.pos)?.kind ?? (inTown(z.town, s.player.pos) ? 'town' : `forest:${woodAt(z, s.player.pos)}`);
  if (here === s.place) return;
  // Named once you're a few steps in (or out), so wavering at the edge doesn't flash it back and forth.
  const p = s.player.pos, inside = dungeonAt(z, p);
  if (inside ? depthIn(inside, p) < 3 : z.dungeons.some(d => d.mouths.some(m => Math.hypot(p.x - m.at.x, p.z - m.at.z) < 3))) return;
  if (here !== 'town' && inTown(z.town, p, 2.5)) return; // (just out of the gate: a few steps more)
  // (Between two stretches of forest: named once you're a few steps into the new one's chunk.)
  if (here.startsWith('forest:') && s.place?.startsWith('forest:')) { const C = CHUNKS.size, fx = (((p.x + WORLD.hw) % C) + C) % C, fz = (((p.z + WORLD.hh) % C) + C) % C; if (Math.min(fx, C - fx, fz, C - fz) < 3) return; }
  s.place = here;
  const forest = here.startsWith('forest:'), kind = forest ? 'forest' : here as keyof typeof BIOME_LABEL;
  const name = forest ? z.woods[woodAt(z, p)].name : here === 'town' ? z.town.name : z.dungeons.find(g => g.kind === here)!.name;
  ev.push({ type: 'cave', enter: !forest && here !== 'town', at: { ...s.player.pos }, name, label: BIOME_LABEL[kind] });
}
/** Drop an item on the ground near `at`: a green, or (the Chieftain's, sometimes) a blue. */
function dropItem(s: State, at: Vec, ev: GameEvent[], blueChance = 0, clear = false) {
  let item, a: number, b: number;
  [b, s.seed] = rand(s.seed);
  [item, s.seed] = rollItem(s.seed, s.runLevel, s.nextId++, b < blueChance ? 'blue' : 'green');
  [a, s.seed] = rand(s.seed);
  let pos = { x: at.x + Math.sin(a * 6.283) * 2.5, z: at.z + Math.cos(a * 6.283) * 2.5 };
  // `clear`: land it out of your reach (on the far side of the mob from you), so it's picked up by walking over it, not
  // the moment it drops.
  const p = s.player.pos;
  if (clear && Math.hypot(pos.x - p.x, pos.z - p.z) < LOOT.reach + 1.2) {
    const dx = at.x - p.x, dz = at.z - p.z, l = Math.hypot(dx, dz) || 1, far = LOOT.reach + 1.6;
    pos = { x: p.x + dx / l * far + (a - 0.5) * 1.5, z: p.z + dz / l * far + (b - 0.5) * 1.5 };
  }
  collide(s.worldSeed, pos, 0.3);
  s.loot.push({ id: item.id, pos, item });
  ev.push({ type: 'drop', id: item.id, from: { x: at.x, z: at.z }, pos: { ...pos }, item });
}

/** Walk over an item to pick it up. */
function updateLoot(s: State, ev: GameEvent[], all = false) {
  s.loot = s.loot.filter(l => {
    if (!all && len(sub(l.pos, s.player.pos)) > LOOT.reach) return true;
    s.found.push(l.item);
    ev.push({ type: 'pickup', id: l.id, item: l.item });
    return false;
  });
}

/** Shrines: walk up to an unused one and its buff starts (replacing any other). Shrine of Storms zaps nearby enemies
 *  while it lasts. */
function updateShrines(s: State, ev: GameEvent[]) {
  const p = s.player, z = zone(s.worldSeed);
  for (const sh of s.shrines) {
    if (sh.used) continue;
    const at = z.shrines.find(d => d.id === sh.id)!;
    if (len(sub(p.pos, at)) > SHRINE.reach) continue;
    sh.used = true; s.buff = { kind: sh.kind, kills: SHRINE.kills }; s.zapT = 0;
    ev.push({ type: 'shrine', id: sh.id, kind: sh.kind });
  }
  if (!s.buff) return;
  if (s.buff.kind === 'storm') {
    s.zapT -= TICK;
    if (s.zapT <= 0) {
      const st = SHRINE.storm, near = s.enemies.filter(e => targetable(e) && len(sub(e.pos, p.pos)) < st.range)
        .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos))).slice(0, st.targets);
      if (near.length) {
        s.zapT = st.every;
        ev.push({ type: 'zap', from: { ...p.pos }, to: near.map(e => ({ ...e.pos })) });
        for (const e of near) damageEnemy(s, e, st.damage, norm(sub(e.pos, p.pos)), 1, false, 'zap', 0, ev);
      }
    }
  }
  if (s.buff.kills <= 0) { ev.push({ type: 'buffEnd', kind: s.buff.kind }); s.buff = null; }
}

/** Whether something of radius `r` can stand at `c` (its middle and its edges all on open ground). */
const fits = (z: ReturnType<typeof zone>, c: Vec, r: number) =>
  standable(z, c) && [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => standable(z, { x: c.x + dx, z: c.z + dz }));

/** A boss quest's boss rises in his lair (as you come within sight of it), an escort either side, and waits there for
 *  you like a camp. */
function spawnBoss(s: State, ev: GameEvent[], ground: Ground) {
  const z = zone(s.worldSeed), { boss, escort } = BOSSES[ground], lair = z.lairs[ground];
  let at = { ...lair };
  for (let k = 0; k < 24 && !fits(z, at, ENEMIES[boss].radius); k++) at = { x: lair.x + Math.sin(k * 2.4) * (1 + k * 0.4), z: lair.z + Math.cos(k * 2.4) * (1 + k * 0.4) };
  const d = ENEMIES[boss], level = bossLevel(s.runLevel), hp = Math.round(d.hp * mobScale(level).hp);
  const id = s.nextId++;
  s.enemies.push({ id, type: boss, level, camp: 0, home: { ...at }, pos: { ...at }, knock: { x: 0, z: 0 }, facing: Math.PI, hp, maxHp: hp,
    state: 'spawn', t: d.spawn, cd: 1, token: false, orbit: 1, slow: 0 });
  s.boss = id;
  ev.push({ type: 'spawn', id }, { type: 'bossRises', id, pos: { ...at } });
  // His escort rises either side of him: two of his ground's toughest, as hardy as the Chieftain's guards.
  const g = ENEMIES[escort], glevel = bossLevel(s.runLevel, true), ghp = Math.round(Math.max(g.hp, ENEMIES.guard.hp) * mobScale(glevel).hp);
  for (const side of [-1, 1]) {
    // Either side of him if there's room; in a narrow tunnel, in front of or behind him instead; never inside a wall.
    const tries = [[side * 2.6, 0.8], [side * 1.6, 0.6], [0, side * 2.4], [side * 1.2, side * 1.6], [0, side * 1.4]];
    const off = tries.find(([dx, dz]) => fits(z, { x: at.x + dx, z: at.z + dz }, g.radius)) ?? [0, 0];
    const pos = { x: at.x + off[0], z: at.z + off[1] };
    collide(s.worldSeed, pos, g.radius);
    const gid = s.nextId++;
    s.enemies.push({ id: gid, type: escort, level: glevel, camp: 0, home: { ...pos }, pos, knock: { x: 0, z: 0 }, facing: Math.PI, hp: ghp, maxHp: ghp,
      state: 'spawn', t: g.spawn, cd: 1.5, token: false, orbit: side, slow: 0 });
    ev.push({ type: 'spawn', id: gid });
  }
}

/** A boss quest: its boss rises in his lair as you come within sight of it, and (if you leave him be) sinks back once
 *  you're well away, to rise again when you return, whole. */
function updateLair(s: State, ev: GameEvent[]) {
  const q = questOf(s);
  if (q.kind !== 'boss' || s.phase !== 'fight') return;
  const lair = zone(s.worldSeed).lairs[q.ground!], dist = len(sub(lair, s.player.pos));
  if (s.boss === null) { if (dist < CAMP.wake) spawnBoss(s, ev, q.ground!); return; }
  const mine = s.enemies.filter(e => e.camp === 0);
  if (dist > CAMP.sleep && mine.some(e => e.id === s.boss) && mine.every(e => e.state === 'idle' || e.state === 'spawn' || e.state === 'home' || e.state === 'dead')) {
    s.enemies = s.enemies.filter(e => e.camp !== 0);
    s.boss = null;
  }
}

/** Advance one tick. */
export function step(prev: State, input: Input): { state: State; events: GameEvent[] } {
  const s: State = structuredClone(prev);
  const ev: GameEvent[] = [];
  s.tick++;
  if (s.phase !== 'fight') return { state: s, events: ev }; // run over
  const p = s.player;
  updatePlayer(s, p, input, ev);
  for (const e of s.enemies) updateEnemy(s, e, ev);
  updateShots(s, ev);
  assignTokens(s);
  separate(s);
  s.enemies = s.enemies.filter(e => !(e.state === 'dead' && e.t > 4));
  updateCamps(s, ev);
  updateLair(s, ev);
  if (s.phase === 'fight') { updateShrines(s, ev); updateLoot(s, ev); updateCave(s, ev); }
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
  p.grace = Math.max(0, p.grace - TICK);
  // Out of the fight for a while, health comes back.
  p.calm += TICK;
  const m = mods(s);
  if (p.calm > m.regenAfter && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + m.regen * TICK);
  const a = p.action;
  // Block works any time except mid-charge, mid-overpower or mid-Thunderclap, cutting a swing short, so the cue can
  // always be answered.
  const busy = a.kind === 'charge' || a.kind === 'overpower' || a.kind === 'clap' || a.kind === 'spin';

  // Block: hold to block.
  const wasBlocking = p.blocking;
  p.blocking = input.block && !busy;
  if (p.blocking) { if (!wasBlocking) p.blockT = 0; else p.blockT += TICK; }
  // Every press opens the parry window (even a tap too quick to see as held, and every press when spamming).
  p.sincePress += TICK;
  if ((input.blockTap || (p.blocking && !wasBlocking)) && !busy) p.sincePress = 0;
  if ((p.blocking || p.sincePress === 0) && (a.kind === 'swing' || a.kind === 'recover')) p.action = { kind: 'none' };

  // The style button: on to the next fighting style you have the weapons for, any time but mid-charge, mid-Overpower or
  // mid-Whirlwind (it cuts a swing short). Its gear comes with it.
  if (input.swap && !busy) {
    const all = stylesOf(s.kit), next = all[(all.indexOf(s.style) + 1) % all.length];
    if (next !== s.style) {
      setStyle(s, next);
      if (p.action.kind === 'swing' || p.action.kind === 'recover') p.action = { kind: 'none' };
      p.grace = 0; p.lastStep = -1; p.queued = false;
      ev.push({ type: 'swapStyle', style: next });
    }
  }

  // Start actions.
  const free = p.action.kind !== 'charge' && p.action.kind !== 'overpower' && p.action.kind !== 'clap' && p.action.kind !== 'spin';
  // (The rage ability comes at character level RAGE_UNLOCK: Whirlwind for now, Thunderclap set aside.)
  const rageOn = input.rageAbility && m.whirlwind; // (the Whirlwind talent, from level 10)
  if (rageOn && free && p.rage < m.clapCost) ev.push({ type: 'noRage' });
  if (rageOn && free && p.rage >= m.clapCost) {
    // The rage ability: spend the rage, then slam the ground (Thunderclap) or spin (Whirlwind).
    p.rage -= m.clapCost;
    p.action = s.rageAbility === 'whirlwind' ? { kind: 'spin', t: 0, hits: 0 } : { kind: 'clap', t: 0, hit: false };
    p.blocking = false; p.queued = false;
    if (m.rageHeal) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * m.rageHeal); // Fervour
  } else if (input.charge && p.chargeCd <= 0 && free) {
    const t = pickTarget(s, CHARGE.range + m.chargeType.range, aim);
    const dir = t ? norm(sub(t.pos, p.pos)) : dirOf(aim);
    p.action = { kind: 'charge', t: 0, target: t?.id ?? null, dir, hit: false };
    p.chargeCd = m.chargeCd; p.blocking = false; p.queued = false; p.facing = angleOf(dir);
    addRage(s, RAGE.charge);
    ev.push({ type: 'charge' });
  } else if (input.strike && !p.blocking) {
    // Strike: swing at the nearest enemy (auto-aimed); holding it chains the combo.
    const cur = p.action;
    // With Overpower ready (from a block or a parry) and someone in reach, the strike is an Overpower instead.
    if (cur.kind === 'none' && startOverpower(s, p, aim, ev)) { /* (it is) */ }
    else if (cur.kind === 'none') startSwing(s, p, p.grace > 0 && p.lastStep < comboOf(s).length - 1 ? p.lastStep + 1 : 0, aim, ev);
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
    const last = comboOf(s).length - 1;
    if (!act.hit && act.t >= sw.windup) { act.hit = true; meleeHit(s, p, sw.range, sw.arc, sw.damage, sw.knock, sw.hitstop, act.step === last, 'strike', ev, (sw.targets ?? 1) + m.strikeTargets - 1, { crit: sw.crit, stagger: sw.stagger }); }
    const total = sw.windup + sw.active + sw.recover;
    // A queued tap cuts the recovery short and starts the next swing.
    if (p.queued && act.step < last && act.t >= sw.windup + sw.active + sw.recover * 0.4) { p.queued = false; if (!startOverpower(s, p, aim, ev)) startSwing(s, p, act.step + 1, aim, ev); }
    else if (act.t >= total) { p.lastStep = act.step; p.grace = act.step < last ? COMBO_GRACE : 0; p.action = { kind: 'none' }; p.queued = false; }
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
    // By style and weapon (STYLE_OVERPOWER, TYPE_OVERPOWER): its wind-up, how many blows, how wide and far.
    const os = m.opStyle, ot = m.opType, wu = os.windup, dur = wu + OVERPOWER.active + OVERPOWER.recover + os.every * (os.hits - 1);
    const tgt = s.enemies.find(e => e.id === act.target && targetable(e));
    act.t += TICK;
    if (act.t <= wu + OVERPOWER.active) lungeTowards(p, tgt, (OVERPOWER.lunge + ot.range) / (wu + OVERPOWER.active));
    else damp(p, 0.7);
    if (tgt) p.facing = turnTo(p.facing, angleOf(sub(tgt.pos, p.pos)), PLAYER.turn * 3 * TICK);
    const done = act.hits ?? 0;
    if (done < os.hits && act.t >= wu + os.every * done) {
      act.hits = done + 1; act.hit = true;
      // Sweeping Strike: all the way round, a little further.
      const range = OVERPOWER.range + ot.range + (m.sweep ? 1 : 0), arc = m.sweep ? Math.PI * 2 : os.arc * ot.arc;
      meleeHit(s, p, range, arc, m.overpower * os.damage, OVERPOWER.knock, done ? OVERPOWER.hitstop * 0.5 : OVERPOWER.hitstop, true, 'overpower', ev, ot.targets, { crit: ot.crit, stagger: Math.max(os.stagger, ot.stagger) });
      if (m.sweep && !done) ev.push({ type: 'shock', pos: { ...p.pos }, radius: range });
    }
    if (act.t >= dur) p.action = { kind: 'none' };
  } else if (act.kind === 'clap') {
    const c = THUNDERCLAP;
    act.t += TICK; damp(p, 0.6);
    if (!act.hit && act.t >= c.windup) {
      act.hit = true;
      ev.push({ type: 'thunderclap', pos: { ...p.pos }, radius: c.radius });
      let hits = 0;
      for (const e of s.enemies) {
        if (!targetable(e) || len(sub(e.pos, p.pos)) > c.radius + ENEMIES[e.type].radius) continue;
        damageEnemy(s, e, c.damage, norm(sub(e.pos, p.pos)), c.knock, true, 'clap', hits ? 0 : c.hitstop, ev);
        hits++;
        // Stunned, except the Chieftain, who only takes the damage.
        if (alive(e) && !isBoss(e.type)) { e.state = 'stunned'; e.t = c.stun; e.token = false; }
      }
      if (m.rampage && hits >= 3) p.rage = Math.min(m.rageMax, p.rage + 15);
    }
    if (act.t >= c.windup + c.recover) p.action = { kind: 'none' };
  } else if (act.kind === 'spin') {
    // Whirlwind: three turns of the blade, each hitting everything in reach; you can steer as you spin.
    const w = WHIRLWIND;
    act.t += TICK;
    const want = { x: mv.x * PLAYER.speed * m.move * w.move, z: mv.z * PLAYER.speed * m.move * w.move };
    p.vel = { x: p.vel.x + (want.x - p.vel.x) * 0.25, z: p.vel.z + (want.z - p.vel.z) * 0.25 };
    if (act.hits < w.hits && act.t >= w.first + act.hits * w.every) {
      ev.push({ type: 'whirlwind', pos: { ...p.pos }, radius: w.radius, hit: act.hits });
      let n = 0;
      for (const e of s.enemies) {
        if (!targetable(e) || len(sub(e.pos, p.pos)) > w.radius + ENEMIES[e.type].radius) continue;
        damageEnemy(s, e, w.damage, norm(sub(e.pos, p.pos)), w.knock, true, 'spin', n ? 0 : w.hitstop, ev);
        n++;
      }
      act.hits++;
      if (m.rampage && n >= 3 && act.hits === 1) p.rage = Math.min(m.rageMax, p.rage + 15);
    }
    if (act.t >= w.dur) p.action = { kind: 'none' };
  } else if (act.kind === 'recover') {
    act.t += TICK; damp(p, 0.8);
    if (act.t >= act.dur) p.action = { kind: 'none' };
  } else {
    speed = PLAYER.speed * m.move * (p.blocking ? PLAYER.blockSpeed : 1);
  }

  // The horse: run a while (moving, not fighting) and you're mounted; fighting or being hurt puts you back on foot.
  const fighting = p.action.kind !== 'none' || p.blocking, hurt = p.calm < TICK * 1.5;
  if (p.mounted && (fighting || hurt || s.phase !== 'fight')) { p.mounted = false; p.runT = 0; ev.push({ type: 'mount', on: false }); }
  else if (!p.mounted) {
    p.runT = moving && !fighting && !hurt && m.riding ? p.runT + TICK : 0; // (the Riding talent, from level 20)
    if (p.runT >= m.mountAfter) { p.mounted = true; ev.push({ type: 'mount', on: true }); }
  }
  // Free movement: accelerate towards the stick, ease to a stop, turn smoothly. He only moves when you drag.
  const go = mv, going = moving;
  if (p.action.kind === 'none') {
    const ride = p.mounted ? m.mountSpeed : 1;
    const want = { x: go.x * speed * ride, z: go.z * speed * ride };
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
        damageEnemy(s, e, sh.damage, norm(sh.vel), 4, true, 'reflect', 0.08, ev);
        sh.hit.push(e.id);
        ev.push({ type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
        if (sh.pierce-- <= 0) gone = true;
      }
    } else if (!gone && len(sub(p.pos, sh.pos)) < PLAYER.radius + SHOT.radius && s.phase === 'fight') {
      if (p.action.kind === 'charge' || p.invuln > 0) { keep.push(sh); continue; }
      gone = true;
      const shooter = s.enemies.find(e => e.id === sh.owner), def = defence(s, shooter?.level ?? s.level); // (armour against the shooter's level)
      if (p.sincePress <= m.parryWindow) {
        // Parried: it flies back at whoever fired it, harder.
        const owner = s.enemies.find(e => e.id === sh.owner && alive(e));
        const dir = owner ? norm(sub(owner.pos, p.pos)) : norm({ x: -sh.vel.x, z: -sh.vel.z });
        fire(s, { kind: sh.kind, mine: true, owner: 0, from: p.pos, dir, speed: SHOT.reflectSpeed, damage: sh.damage * SHOT.reflectDamage }, ev);
        ev.push({ type: 'reflect', pos: { ...p.pos } });
        readyOverpower(p, ev);
      } else if (p.blocking) {
        const dmg = Math.round(sh.damage * def * (1 - m.blockReduce) * m.taken);
        p.hp -= dmg; p.calm = 0; p.facing = angleOf({ x: -sh.vel.x, z: -sh.vel.z });
        addRage(s, RAGE.blocked + dmg * RAGE.taken);
        ev.push({ type: 'blocked', id: sh.owner, damage: dmg });
        readyOverpower(p, ev);
      } else {
        const dmg = Math.round(sh.damage * def * m.taken);
        p.hp -= dmg; p.invuln = PLAYER.hurtInvuln; p.calm = 0;
        addRage(s, dmg * RAGE.taken);
        ev.push({ type: 'hurt', damage: dmg }, { type: 'shotHit', kind: sh.kind, pos: { ...sh.pos } });
      }
    }
    if (!gone) keep.push(sh);
  }
  s.shots = keep;
}

/** Where the arrow points: the Chieftain while he's up, otherwise the nearest camp you haven't cleared. */
/** Where the guide arrow points: the Chieftain while he's up, else the nearest of the quest's mobs (one already up, or a
 *  camp of them that isn't cleared), found along the paths and through the areas' mouths (`route`). Gives the target
 *  and a point 12 m down the way there (what the arrow points at), or null if there's nothing to find. */
export function objective(s: State): { at: Vec; target: Vec } | null {
  const q = questOf(s), z = zone(s.worldSeed), p = s.player.pos;
  const boss = s.boss === null ? undefined : s.enemies.find(e => e.id === s.boss && alive(e));
  const targets = boss ? [boss.pos] : q.kind === 'boss' ? [z.lairs[q.ground!]] : [
    ...s.enemies.filter(e => alive(e) && e.state !== 'home' && q.from.includes(e.type)).map(e => e.pos),
    ...s.camps.filter(c => c.status !== 'cleared').map(c => z.camps.find(x => x.id === c.id)!).filter(d => d.enemies.some(e => q.from.includes(e))).map(d => ({ x: d.x, z: d.z })),
  ];
  if (!targets.length) return null;
  const r = route(z, p, targets);
  if (!r) return { at: { ...targets[0] }, target: { ...targets[0] } };
  return { at: along(p, r.way, 12), target: { ...r.target } };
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

/** A melee swing: everything in its reach and arc, nearest first, up to `most` of them (Strike: one, more with Cleave). */
/** Fight in another style: its weapons' stats come in (and its block, combo, Overpower and Charge); health keeps its
 *  share of the most. */
export function setStyle(s: State, style: State['style']) {
  const p = s.player, before = p.maxHp;
  s.style = style;
  s.gear = gearFxOf(s.kit, style);
  s.fx = addFx(talentFx(s.talents), s.gear);
  p.maxHp = mods(s).maxHp;
  p.hp = Math.max(1, Math.min(p.maxHp, Math.round(p.hp * p.maxHp / before)));
}

/** A blocked (or parried) hit readies Overpower: the next strike at someone in reach is one. It keeps until used. */
function readyOverpower(p: Player, ev: GameEvent[]) {
  if (p.overpowerT > 0) return;
  p.overpowerT = 1;
  ev.push({ type: 'overpowerReady' });
}

/** Overpower, if it's ready and someone's in reach: a lunging stab for big damage. */
function startOverpower(s: State, p: Player, aim: number, ev: GameEvent[]) {
  if (p.overpowerT <= 0) return false;
  const t = pickTarget(s, AIM_RANGE + 1, aim);
  if (!t) return false;
  p.action = { kind: 'overpower', t: 0, target: t.id, hit: false };
  p.overpowerT = 0; p.blocking = false; p.queued = false;
  ev.push({ type: 'overpower' });
  return true;
}

function meleeHit(s: State, p: Player, range: number, arc: number, damage: number, knock: number, hitstop: number, heavy: boolean, kind: 'strike' | 'overpower', ev: GameEvent[], most = Infinity, extra: HitExtra = {}) {
  const hits = s.enemies.filter(e => {
    if (!targetable(e)) return false;
    const d = sub(e.pos, p.pos), dist = len(d);
    if (dist > range + ENEMIES[e.type].radius) return false;
    return Math.abs(wrap(angleOf(d) - p.facing)) <= arc / 2 || dist <= PLAYER.radius + ENEMIES[e.type].radius + 0.2;
  }).sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos))).slice(0, most);
  hits.forEach((e, k) => damageEnemy(s, e, damage, norm(sub(e.pos, p.pos)), knock, heavy, kind, k ? 0 : hitstop, ev, extra));
}
/** A hit's extras: + chance to crit, and a stagger (seconds) whatever its poise (not a boss). */
interface HitExtra { crit?: number; stagger?: number }

function chargeImpact(s: State, p: Player, ev: GameEvent[]) {
  let first = true;
  const m = mods(s), shock = m.shock, cs = m.chargeStyle, ct = m.chargeType;
  // Shockwave: everything near where you land is stunned too.
  if (shock) {
    for (const e of s.enemies) if (targetable(e) && len(sub(e.pos, p.pos)) < shock.radius) { e.state = 'stunned'; e.t = shock.stun; e.token = false; }
    ev.push({ type: 'shock', pos: { ...p.pos }, radius: shock.radius });
  }
  for (const e of s.enemies) {
    if (!targetable(e)) continue;
    const d = sub(e.pos, p.pos);
    if (len(d) > CHARGE.splash + ENEMIES[e.type].radius) continue;
    // By style: a shield bash, a heavier two-handed blow, or both blades (two hits).
    for (let k = 0; k < cs.hits && alive(e); k++) damageEnemy(s, e, m.chargeDamage * cs.damage, norm(d), CHARGE.knock / cs.hits, true, 'charge', first && !k ? CHARGE.hitstop : 0, ev);
    if (alive(e)) { e.state = 'stunned'; e.t = CHARGE.stun + ct.stun; e.token = false; }
    first = false;
  }
}

/** Add rage (Unbridled Wrath adds more), up to the most you can hold. */
function addRage(s: State, amount: number) {
  const m = mods(s);
  s.player.rage = Math.min(m.rageMax, s.player.rage + amount * m.rageGain);
}

function damageEnemy(s: State, e: Enemy, damage: number, dir: Vec, knock: number, heavy: boolean, kind: HitKind, hitstop: number, ev: GameEvent[], extra: HitExtra = {}) {
  const d = ENEMIES[e.type], m = mods(s);
  aggroCamp(s, e.camp);
  // Keen Edge: a chance to hit twice as hard. Bloodthirst: heal a little on every hit.
  let r: number; [r, s.seed] = rand(s.seed);
  const crit = kind !== 'thorns' && r < m.crit + (extra.crit ?? 0);
  damage = Math.round(damage * m.out * dealtBy(e.level, s.level) * (crit ? m.critMult : 1)); // (harder on lower-level mobs, softer on higher)
  if (kind !== 'thorns' && m.leech) s.player.hp = Math.min(s.player.maxHp, s.player.hp + m.leech);
  // Rage from what you deal, by how much of the enemy's health it took (Thunderclap and shrine lightning don't build it).
  if (kind !== 'clap' && kind !== 'spin' && kind !== 'zap') {
    const weight = isBoss(e.type) ? RAGE.boss : d.poise ? RAGE.heavy : 1;
    addRage(s, Math.min(damage, Math.max(0, e.hp)) / e.maxHp * RAGE.perEnemy * weight);
  }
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
    if (s.buff) s.buff.kills--; // a shrine's buff wears off after so many kills
    const xp = Math.round(XP[e.type] * mobScale(e.level).xp * xpFor(e.level, s.level));
    if (xp > 0) gainXp(s, Math.max(1, xp), e.pos, ev); // (grey mobs give none)
    // The quest: a collect quest's mobs each have a chance of giving one of its items; a slay quest counts its kills; a
    // boss quest ends with him. With them all (or him dead), it's done.
    const q = questOf(s);
    if (q.kind !== 'boss' && s.quest.have < q.need && q.from.includes(e.type)) {
      let r = 0;
      if (q.chance < 1) [r, s.seed] = rand(s.seed);
      if (r < q.chance) {
        s.quest.have++;
        if (q.kind === 'collect') ev.push({ type: 'questItem', id: q.id, pos: { ...e.pos }, have: s.quest.have, need: q.need });
        if (s.quest.have >= q.need) finishQuest(s, ev, e.pos);
      }
    }
    // The Chieftain: a strong mob like any other (his quest gives the reward).
    if (isBoss(e.type) && e.id === s.boss) {
      s.boss = null;
      ev.push({ type: 'bossDown', pos: { ...e.pos }, boss: e.type });
      finishQuest(s, ev, e.pos);
    }
    return;
  }
  // A stagger (a mace's finisher, Overpower's, or gear's chance on any blow of yours) holds it still, poise or not;
  // bosses only take the damage.
  let st = extra.stagger ?? 0;
  if (!st && m.stagger && (kind === 'strike' || kind === 'overpower' || kind === 'charge')) { let r2: number; [r2, s.seed] = rand(s.seed); if (r2 < m.stagger) st = DEFENCE.stagger; }
  if (st && !isBoss(e.type) && e.state !== 'stunned' && !(e.state === 'staggered' && e.t > st)) { e.state = 'staggered'; e.t = st; e.token = false; return; }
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
  // Slowed: everything it does runs at a little over half speed.
  const pace = e.slow > 0 ? SLOWED : 1;
  e.slow = Math.max(0, e.slow - TICK);
  e.t -= TICK * pace; e.cd -= TICK * pace;
  if (e.state === 'dead') { e.t += TICK * (2 + pace); return; }
  // You've gone through a cave mouth: nothing follows you; whatever was after you goes home.
  if (inCave(e.pos) !== inCave(p.pos) && e.state !== 'idle' && e.state !== 'home' && e.state !== 'spawn' && e.state !== 'lying') { e.state = 'home'; e.token = false; }
  const to = sub(p.pos, e.pos), dist = len(to), face = angleOf(to);
  const touch = d.radius + PLAYER.radius;
  switch (e.state) {
    case 'lying':
      // On the crypt floor among the bones: you come close and the whole camp gets up.
      if (s.phase === 'fight' && dist < AWAKEN.range) for (const o of s.enemies) if (o.camp === e.camp && o.state === 'lying') {
        let r: number; [r, s.seed] = rand(s.seed);
        o.state = 'spawn'; o.t = AWAKEN.time + r * AWAKEN.stagger;
        ev.push({ type: 'awaken', id: o.id });
      }
      break;
    case 'spawn': if (e.t <= 0) { e.state = 'idle'; e.facing = face; } break; // (then waits: a camp, or a boss in his lair)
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
    fire(s, { kind: d.ranged.shot, mine: false, owner: e.id, from: e.pos, dir: norm(sub(p.pos, e.pos)), speed: d.ranged.speed, damage: d.damage * mobScale(e.level).damage * takenFrom(e.level, s.level) }, ev);
    return;
  }
  const to = sub(p.pos, e.pos), dist = len(to);
  if (dist > d.reach + PLAYER.radius || Math.abs(wrap(angleOf(to) - e.facing)) > d.arc / 2) return;
  if (p.action.kind === 'charge' || p.invuln > 0) return;
  const m = mods(s), hit = d.damage * mobScale(e.level).damage * takenFrom(e.level, s.level) * defence(s, e.level); // (harder from higher-level mobs; armour and damage reduction take some off)
  if (p.blocking || p.sincePress <= m.parryWindow) {
    // Blocks from any side, turning to face the hit; a press just before it lands parries.
    p.facing = angleOf(sub(e.pos, p.pos));
    if (p.sincePress <= m.parryWindow) {
      e.state = 'staggered'; e.t = BLOCK.parryStagger; e.token = false;
      const away = norm(sub(e.pos, p.pos));
      e.knock = { x: away.x * 3 * d.knockScale, z: away.z * 3 * d.knockScale };
      addRage(s, RAGE.parry);
      ev.push({ type: 'parry', id: e.id, pos: { ...e.pos } });
      readyOverpower(p, ev);
      return;
    }
    const dmg = Math.round(hit * (1 - m.blockReduce) * m.taken);
    p.hp -= dmg; p.calm = 0;
    // Spiked Shield: blocked hits hurt the attacker.
    if (m.thorns) damageEnemy(s, e, m.thorns, norm(sub(e.pos, p.pos)), 1, false, 'thorns', 0, ev);
    const away = norm(sub(p.pos, e.pos)), push = d.poise ? 4 : 1.5;
    p.vel = { x: p.vel.x + away.x * push, z: p.vel.z + away.z * push };
    addRage(s, RAGE.blocked + dmg * RAGE.taken);
    ev.push({ type: 'blocked', id: e.id, damage: dmg });
    readyOverpower(p, ev);
    return;
  }
  const dmg = Math.round(hit * m.taken);
  p.hp -= dmg; p.invuln = PLAYER.hurtInvuln; p.calm = 0;
  const away = norm(sub(p.pos, e.pos)), push = d.poise ? 6 : 2;
  p.vel = { x: p.vel.x + away.x * push, z: p.vel.z + away.z * push };
  addRage(s, dmg * RAGE.taken);
  ev.push({ type: 'hurt', damage: dmg });
}

/** The nearest few enemies get to attack; the rest wait. Anyone mid-swing keeps their turn. */
function assignTokens(s: State) {
  const p = s.player;
  const ready = s.enemies.filter(e => alive(e) && e.state !== 'spawn' && e.state !== 'lying');
  const keep = ready.filter(e => e.token && (e.state === 'windup' || e.state === 'strike' || e.state === 'recover'));
  const rest = ready.filter(e => !keep.includes(e) && e.state === 'chase' && !ENEMIES[e.type].ranged)
    .sort((a, b) => len(sub(a.pos, p.pos)) - len(sub(b.pos, p.pos)));
  for (const e of ready) e.token = keep.includes(e);
  for (const e of rest.slice(0, Math.max(0, ATTACKERS - keep.length))) e.token = true;
}

/** Nobody overlaps: enemies push each other apart, and the player shoves them. */
function separate(s: State) {
  const bodies = s.enemies.filter(e => alive(e) && e.state !== 'spawn' && e.state !== 'lying');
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
      const lying = def.cave && dungeonAt(z, def)?.kind === 'crypt'; // the crypt's dead lie on the floor till you come close
      def.enemies.forEach((type, k) => {
        const a = (k / def.enemies.length) * Math.PI * 2 + 0.4;
        let r: number; [r, s.seed] = rand(s.seed);
        const ring = isBoss(type) ? 0 : 2.4 + r * 1.2;
        const home = { x: def.x + Math.sin(a) * ring, z: def.z + Math.cos(a) * ring };
        const d = ENEMIES[type], level = campLevel(s.runLevel, def.tier, !!d.poise), hp = Math.round(d.hp * mobScale(level).hp);
        s.enemies.push({ id: s.nextId++, type, level, camp: c.id, home: { ...home }, pos: { ...home }, knock: { x: 0, z: 0 }, facing: r * 6.28,
          hp, maxHp: hp, state: lying ? 'lying' : 'spawn', t: lying ? 0 : d.spawn + r * 0.4, cd: 0.5 + r * 0.5, token: false, orbit: r < 0.5 ? -1 : 1, slow: 0 });
        if (!lying) ev.push({ type: 'spawn', id: s.nextId - 1 });
      });
      c.status = 'awake';
      ev.push({ type: 'campWoke', id: c.id });
    } else if (c.status === 'awake') {
      if (!mine.length) {
        c.status = 'cleared'; c.timer = CAMP.respawn; ev.push({ type: 'campCleared', id: c.id, boss: !!def.boss });
        // Sometimes a green.
        let r: number; [r, s.seed] = rand(s.seed);
        if (r < LOOT.campChance) dropItem(s, def, ev);
      }
      else if (dist > CAMP.sleep && mine.every(e => e.state === 'idle' || e.state === 'spawn' || e.state === 'home' || e.state === 'lying')) {
        s.enemies = s.enemies.filter(e => e.camp !== c.id);
        c.status = 'dormant';
      }
    } else if (c.status === 'cleared') {
      c.timer -= TICK;
      if (c.timer <= 0 && dist > CAMP.away) c.status = 'dormant'; // (back once you're out of sight of it)
    }
  }
}

/** A camp's enemies all join in once one of them notices you or gets hit. */
function aggroCamp(s: State, camp: number) {
  for (const e of s.enemies) if (e.camp === camp && (e.state === 'idle' || e.state === 'home')) e.state = 'chase';
}

export type { EnemyType };
