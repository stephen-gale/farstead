import { describe, expect, it } from 'vitest';
import { newGame, objective, setStyle, step, threat } from './sim';
import { along, route } from './nav';
import { MOB, QUEST, QUESTS, RUN, campLevel, con, dealtBy, mobScale, questLevel, takenFrom, xpFor, SHRINE, TALENTS, XP, canLearn, talent, mods, runOpen, runScale, talentFx, validTalents, weaponFactor, xpToNext } from './talents';
import { BRACKETS, LOOT, OWN_RATING, SUFFIXES, armourFor, bracketOf, itemFx, kitOf, ratingFor, rollItem, type Item } from './loot';
import { CHUNKS, WORLD, collide, dungeonAt, inCave, standable, zone } from './world';
import { inTown } from './town';
import { PLACE_NAMES } from './names';
import { AWAKEN, BLOCK, CAMP, CHARGE, COMBO, ENEMIES, STYLE_BLOCK, comboFor, BOSSES, MOUNT, OVERPOWER, PLAYER, RAGE, SHOT, THUNDERCLAP, TICK, WHIRLWIND, type EnemyType } from './tuning';
import type { Enemy, GameEvent, Input, State } from './types';

const idle: Input = { move: { x: 0, z: 0 }, strike: false, block: false, blockTap: false, charge: false, rageAbility: false };

/** A fight in the middle of a cleared camp's clearing (open ground), with the given enemies placed exactly relative
 *  to the warrior, already risen and chasing. Every camp is cleared, so nothing else wakes. */
// The test arena: the forest camp nearest the middle of the default world (clear of its edges).
const C3 = [...zone(7).camps].filter(c => !c.cave).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], CI = C3.id - 1, O = { x: C3.x, z: C3.z };
function arena(...placed: [EnemyType, number, number][]): State {
  const s = newGame(1);
  s.shrines.forEach(sh => { sh.used = true; }); // no shrine buffs unless a test wants one
  for (const c of s.camps) { c.status = 'cleared'; c.timer = 999; }
  s.player.pos = { ...O }; s.player.facing = Math.PI;
  s.enemies = placed.map(([type, x, z], k): Enemy => ({ id: k + 1, type, level: s.level, camp: C3.id, home: { x: O.x + x, z: O.z + z }, pos: { x: O.x + x, z: O.z + z }, knock: { x: 0, z: 0 }, facing: 0, hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp, state: 'chase', t: 0, cd: 99, token: false, orbit: 1, slow: 0 }));
  return s;
}

function run(s: State, ticks: number, input: Partial<Input> | ((k: number) => Partial<Input>) = {}) {
  const all: GameEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    const r = step(s, { ...idle, ...(typeof input === 'function' ? input(k) : input) });
    s = r.state; all.push(...r.events);
  }
  return { s, events: all };
}
const secs = (t: number) => Math.ceil(t / TICK);
const kill = (s: State) => { s.enemies[0].hp = 1; return run(s, secs(0.4), { strike: true }); };

describe('combat', () => {
  it('left alone, the warrior neither moves nor attacks', () => {
    const s = arena(['brute', 0, -5]);
    s.enemies[0].cd = 99;
    const { events, s: after } = run(s, secs(2));
    expect(after.player.pos).toEqual(O);
    expect(events.some(e => e.type === 'swing')).toBe(false);
  });

  it('holding Strike runs the three-hit combo, auto-aiming at the nearest enemy', () => {
    const s = arena(['brute', 0, -1.6]);
    s.enemies[0].hp = 999;
    const { events } = run(s, secs(1.6), { strike: true });
    expect(events.filter(e => e.type === 'swing').map(e => (e as { step: number }).step).slice(0, 3)).toEqual([0, 1, 2]);
    expect(events.filter(e => e.type === 'hit').map(e => (e as { damage: number }).damage).slice(0, 3)).toEqual(COMBO.map(c => c.damage));
  });

  it('a strike interrupts a goblin\'s wind-up, but not a brute\'s', () => {
    let s = arena(['goblin', 0, -1.5]);
    s.enemies[0].state = 'windup'; s.enemies[0].t = 0.4;
    s = run(s, secs(COMBO[0].windup + 0.02), { strike: true }).s;
    expect(s.enemies[0].state).toBe('hurt');
    s = arena(['brute', 0, -1.6]);
    s.enemies[0].state = 'windup'; s.enemies[0].t = 0.6;
    s = run(s, secs(COMBO[0].windup + 0.02), { strike: true }).s;
    expect(s.enemies[0].state).toBe('windup');
  });

  it('blocking just as a hit lands parries it: the enemy staggers and Overpower opens up', () => {
    const s = arena(['brute', 0, -1.8]);
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.1; e.token = true; e.facing = 0;
    const { s: after, events } = run(s, 12, k => ({ block: k >= 2 }));
    expect(events.some(x => x.type === 'parry')).toBe(true);
    expect(after.player.hp).toBe(100);
    expect(after.enemies[0].state).toBe('staggered');
    expect(after.player.overpowerT).toBeGreaterThan(0);
  });

  it('blocks and parries from behind too, turning to face the attacker', () => {
    const s = arena(['minion', 0, 1.6]); // behind: the warrior faces -z
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.1; e.token = true; e.facing = Math.PI;
    const { s: after, events } = run(s, 12, k => ({ block: k >= 1 }));
    expect(events.some(x => x.type === 'parry')).toBe(true);
    expect(Math.abs(Math.cos(after.player.facing) - 1)).toBeLessThan(0.05); // now facing +z
  });

  it('the cue shows which attack is coming, and says NOW inside the parry window', () => {
    const s = arena(['goblin', 0, -1.3], ['goblin', 3, -4]);
    s.enemies[0].state = 'windup'; s.enemies[0].t = 0.45;
    s.enemies[1].state = 'windup'; s.enemies[1].t = 0.1; // too far away to hit
    expect(threat(s)).toMatchObject({ id: 1, now: false });
    s.enemies[0].t = BLOCK.parryWindow - 0.01;
    expect(threat(s)).toMatchObject({ id: 1, now: true });
    s.enemies[0].state = 'chase';
    expect(threat(s)).toBeNull();
  });

  it('spamming Block parries: a press counts even if the thumb is up when the hit lands', () => {
    for (const offset of [0, 1, 2, 3]) {
      const s = arena(['brute', 0, -1.8]);
      const e = s.enemies[0]; e.state = 'windup'; e.t = 0.2; e.token = true; e.facing = 0;
      // Tap every 4 ticks (down one tick, up three), starting at different moments.
      const r = run(s, 30, k => ({ block: (k + offset) % 4 === 0, blockTap: (k + offset) % 4 === 0 }));
      expect(r.events.some(x => x.type === 'parry'), `offset ${offset}`).toBe(true);
      expect(r.s.player.hp).toBe(100);
    }
  });

  it('a tap too quick to be seen as held still parries', () => {
    const s = arena(['brute', 0, -1.8]);
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.15; e.token = true;
    const r = run(s, 20, k => ({ blockTap: k === 2 }));
    expect(r.events.some(x => x.type === 'parry')).toBe(true);
  });

  it('spamming sends arrows back too', () => {
    const s = arena(['archer', 0, -9]);
    s.enemies[0].hp = 999;
    s.shots.push({ id: 99, kind: 'bolt', mine: false, owner: 1, pos: { x: O.x, z: O.z - 3 }, vel: { x: 0, z: 13 }, damage: 8, life: 3, pierce: 0, hit: [] });
    const r = run(s, 40, k => ({ blockTap: k % 5 === 0, block: k % 5 === 0 }));
    expect(r.events.some(x => x.type === 'reflect')).toBe(true);
  });

  it('a block held from earlier softens the hit and readies Overpower, which keeps until used', () => {
    const s = arena(['brute', 0, -1.8]);
    const e = s.enemies[0]; e.state = 'windup'; e.t = BLOCK.parryWindow + 0.3; e.token = true;
    const { s: after, events } = run(s, secs(BLOCK.parryWindow + 0.4), { block: true });
    expect(events.some(x => x.type === 'parry')).toBe(false);
    expect(events.some(x => x.type === 'blocked')).toBe(true);
    expect(after.player.hp).toBe(100 - Math.round(ENEMIES.brute.damage * (1 - BLOCK.reduce)));
    expect(events.some(x => x.type === 'overpowerReady')).toBe(true);
    after.enemies = [];
    expect(run(after, secs(10)).s.player.overpowerT).toBeGreaterThan(0); // (no time limit)
  });

  it('an unblocked hit hurts in full', () => {
    const s = arena(['goblin', 0, -1.3]);
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.05;
    expect(run(s, 10).s.player.hp).toBe(100 - ENEMIES.goblin.damage);
  });

  it('with Overpower ready, the next strike is one: a lunge at the enemy for a huge hit', () => {
    const s = arena(['minion', 0, -3]);
    s.player.overpowerT = 1;
    s.enemies[0].state = 'staggered'; s.enemies[0].t = 1; s.enemies[0].hp = OVERPOWER.damage * 0.9; // (most of a minion's health)
    const { s: after, events } = run(s, secs(0.6), k => ({ strike: k === 0 }));
    expect(events.some(x => x.type === 'overpower')).toBe(true);
    expect(events.some(x => x.type === 'kill')).toBe(true);
    expect(after.player.pos.z).toBeLessThan(O.z - 1);
    expect(after.player.overpowerT).toBe(0);
  });

  it('without a block first, a strike is just a strike; with nobody in reach, Overpower keeps', () => {
    const s = arena(['minion', 0, -1.5]);
    const { events } = run(s, 10, k => ({ strike: k === 0 }));
    expect(events.some(x => x.type === 'overpower')).toBe(false);
    const t = arena(); t.player.overpowerT = 1;
    const r = run(t, 10, k => ({ strike: k === 0 }));
    expect(r.events.some(x => x.type === 'overpower')).toBe(false);
    expect(r.s.player.overpowerT).toBe(1);
  });

  it('Charge rushes the nearest enemy, stuns everyone near the impact and goes on cooldown', () => {
    const s = arena(['minion', 0, -6], ['minion', 1, -6.6], ['minion', 4, 6]);
    const { s: after, events } = run(s, secs(0.6), k => ({ charge: k === 0 }));
    expect(events.filter(x => x.type === 'hit')).toHaveLength(2);
    expect(after.enemies.filter(e => e.state === 'stunned')).toHaveLength(2);
    expect(after.player.pos.z).toBeLessThan(O.z - 4.5);
    expect(after.player.chargeCd).toBeGreaterThan(CHARGE.cooldown - 1);
    expect(run(after, 5, k => ({ charge: k === 0 })).events.some(x => x.type === 'charge')).toBe(false);
  });

  it('only three enemies attack at once; the rest wait their turn', () => {
    const s = arena(['goblin', 0, -3], ['goblin', 1, -3], ['goblin', -1, -3], ['goblin', 2, -3], ['goblin', -2, -3]);
    expect(run(s, 30).s.enemies.filter(e => e.token)).toHaveLength(3);
  });

});

describe('the world', () => {
  const near = (s: State, id: number, d: number) => { const c = zone(s.worldSeed).camps.find(x => x.id === id)!; s.player.pos = { x: c.x, z: c.z + d }; return c; };
  const sleep = (s: State) => { for (const c of s.camps) { c.status = 'cleared'; c.timer = 999; } return s; };

  it('starts in a town in the first chunk, just inside its main gate, which opens onto the forest or any of the areas', () => {
    const s = newGame(3);
    expect(s.player.pos).toEqual(zone(s.worldSeed).start);
    expect(s.enemies).toHaveLength(0);
    expect(s.camps.every(c => c.status === 'dormant')).toBe(true);
    const seen = new Set<string>(), names = new Set<string>(), colours = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const z = zone(seed * 31), t = z.town, g = t.gates[0];
      seen.add(z.startIn); names.add(t.name); colours.add(t.colour);
      // Inside the walls, a few steps from the main gate, on open ground, with buildings in sight (within 12 m).
      expect(inTown(t, z.start)).toBe(true);
      expect(Math.hypot(z.start.x - g.at.x, z.start.z - g.at.z)).toBeLessThan(5);
      const v = { ...z.start }; collide(seed * 31, v, PLAYER.radius); expect(Math.hypot(v.x - z.start.x, v.z - z.start.z)).toBeLessThan(0.01);
      expect(t.pieces.filter(p => /^t_(home|tavern|blacksmith|church|market|well|windmill|lumbermill)/.test(p.kind) && Math.hypot(p.x - z.start.x, p.z - z.start.z) < 12).length).toBeGreaterThanOrEqual(2);
      expect(t.pieces.filter(p => /^t_(home|tavern)/.test(p.kind)).length).toBeGreaterThanOrEqual(4);
      // No camp in the town, and none near it.
      for (const c of z.camps) expect(inTown(t, c, 6)).toBe(false);
      if (z.startIn !== 'forest') {
        // The main gate looks onto that area's first way in, a short walk off.
        const d = z.dungeons.find(dg => dg.kind === z.startIn)!;
        expect(Math.hypot(d.mouths[0].at.x - g.at.x, d.mouths[0].at.z - g.at.z)).toBeLessThan(14);
        expect(z.camps.filter(c => dungeonAt(z, c) === d).every(c => c.tier <= 1)).toBe(true);
      }
    }
    expect(seen.size).toBe(6); // the forest and all five areas
    expect(names.size).toBeGreaterThan(10); expect(colours.size).toBe(4); // a different town each time
  });

  it('names every place afresh each run: each area, and each separate stretch of forest (no name twice in a run)', () => {
    const seenNames = new Set<string>();
    let split = 0;
    for (let seed = 1; seed < 60; seed++) {
      const z = zone(seed * 37), names = [...z.dungeons.map(d => d.name), ...z.woods.map(w => w.name)];
      for (const d of z.dungeons) expect(PLACE_NAMES[d.kind]).toContain(d.name);
      for (const w of z.woods) expect(PLACE_NAMES.forest).toContain(w.name);
      expect(new Set(names).size).toBe(names.length);
      names.forEach(n => seenNames.add(n));
      // Every forest chunk belongs to a stretch, and chunks side by side share one.
      for (let i = 0; i < CHUNKS.w; i++) for (let j = 0; j < CHUNKS.h; j++) {
        if (z.chunks[i][j] !== 'forest') continue;
        expect(z.woodOf.has(`${i},${j}`)).toBe(true);
      }
      if (z.woods.length > 1) split++;
    }
    expect(seenNames.size).toBeGreaterThan(40); // (different every run)
    expect(split).toBeGreaterThanOrEqual(0);
  });

  it('walking out of the town names the forest, with what kind of place it is under it', () => {
    const z = zone(7), g = z.town.gates[0], o = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, e: { x: 1, z: 0 }, w: { x: -1, z: 0 } }[g.side];
    const s = newGame(1, 7); s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; });
    const r = run(s, 200, { move: o });
    const e = r.events.find(x => x.type === 'cave');
    expect(e).toBeTruthy();
    if (e?.type === 'cave') expect([...z.woods.map(w => w.name), ...z.dungeons.map(d => d.name)]).toContain(e.name), expect(['Forest', 'Cave', 'Crypt', 'Swamp', 'Desert', 'Snowfields']).toContain(e.label);
  });

  it('with Riding (a talent from level 20), running 3 s mounts the horse (60% faster); striking or being hurt puts you back on foot', () => {
    expect(canLearn({ cruelty: 5, flurry: 5, cleave: 4, bloodCraze: 1 }, 19, 'riding')).toBe(false);
    expect(canLearn({ cruelty: 5, flurry: 5, cleave: 4, bloodCraze: 1 }, 20, 'riding')).toBe(true);
    const open = (riding = 1) => { const s = newGame(1, 7); s.fx = { ...s.fx, riding }; s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; }); s.player.pos = { x: 0, z: 0 }; return s; };
    const away = { move: { x: 1, z: 0 } };
    // Not without it.
    expect(run(open(0), secs(5), away).s.player.mounted).toBe(false);
    let r = run(open(), secs(2.9), away);
    expect(r.s.player.mounted).toBe(false);
    r = run(r.s, secs(0.2), away);
    expect(r.s.player.mounted).toBe(true);
    expect(r.events.filter(e => e.type === 'mount' && e.on)).toHaveLength(1);
    r = run(r.s, secs(1), away);
    expect(Math.hypot(r.s.player.vel.x, r.s.player.vel.z)).toBeCloseTo(PLAYER.speed * mods(r.s).move * (1 + MOUNT.speed), 1);
    // Standing still, you stay up; a Strike puts you down.
    r = run(r.s, secs(0.5));
    expect(r.s.player.mounted).toBe(true);
    r = run(r.s, 2, { strike: true });
    expect(r.s.player.mounted).toBe(false);
    expect(r.events.some(e => e.type === 'mount' && !e.on)).toBe(true);
    // Stopping resets the count.
    r = run(open(), secs(2), away); r = run(r.s, secs(0.3)); r = run(r.s, secs(2), away);
    expect(r.s.player.mounted).toBe(false);
  });

  it('walking straight out of the main gate leaves the town', () => {
    for (const ws of [7, 101, 202, 303]) {
      const z = zone(ws), g = z.town.gates[0], o = { n: { x: 0, z: -1 }, s: { x: 0, z: 1 }, e: { x: 1, z: 0 }, w: { x: -1, z: 0 } }[g.side];
      const s = newGame(1, ws); s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; });
      const r = run(s, 150, { move: o });
      expect(inTown(z.town, r.s.player.pos, 1), `${ws}`).toBe(false);
    }
  });

  it('a camp wakes as you approach: its enemies rise and wait until you come close, then all of them come', () => {
    let s = sleep(newGame(1)); s.camps[0].status = 'dormant';
    const c = near(s, 1, 20);
    let r = run(s, 1);
    expect(r.events.some(e => e.type === 'campWoke')).toBe(true);
    expect(r.s.enemies.map(e => e.type)).toEqual(c.enemies);
    r = run(r.s, secs(2.5));
    expect(r.s.enemies.every(e => e.state === 'idle')).toBe(true);
    s = r.s; s.player.pos = { x: c.x, z: c.z + 7 };
    expect(run(s, 2).s.enemies.every(e => e.state === 'chase')).toBe(true);
  });

  it('chase too far from their camp and they give up and walk home, healing', () => {
    const s = arena(['goblin', 0, -1.5]);
    s.enemies[0].hp = 5; s.enemies[0].home = { x: O.x, z: O.z - 30 };
    const after = run(s, 2).s.enemies[0];
    expect(after.state).toBe('home');
    expect(after.hp).toBeGreaterThan(5);
  });

  it('clearing a camp says so; it comes back a minute later, once you are out of sight', () => {
    const s = arena(['goblin', 0, -1.2]);
    s.camps[CI].status = 'awake'; s.enemies[0].hp = 1;
    const cleared = run(s, secs(0.4), { strike: true });
    expect(cleared.events.some(e => e.type === 'campCleared' && e.id === C3.id)).toBe(true);
    const c = cleared.s.camps[CI];
    expect(c.status).toBe('cleared');
    c.timer = 0.01;
    expect(run(cleared.s, 3).s.camps[CI].status).toBe('cleared'); // still in sight
    const away = cleared.s; away.player.pos = { x: O.x + (O.x < 0 ? 50 : -50), z: O.z };
    expect(run(away, 3).s.camps[CI].status).toBe('dormant');
  });

  it('you can\'t leave the zone', () => {
    for (const seed of [7, 101, 202]) {
      const z = zone(seed);
      // Forest chunks on the east edge of the world: walking east stops 4 m short of it.
      for (let j = 0; j < CHUNKS.h; j++) if (z.chunks[CHUNKS.w - 1][j] === 'forest') {
        const v = { x: WORLD.hw - 1, z: -WORLD.hh + (j + 0.5) * CHUNKS.size }; collide(seed, v, 0.45);
        expect(v.x).toBeLessThanOrEqual(WORLD.hw - 4);
      }
      // And walking into an area's wall anywhere but a mouth puts you back outside.
      for (const d of z.dungeons) {
        const v = { x: d.box.cx0 * 4 + 0.3, z: (d.box.cz0 + 10) * 4 + 2 }, i = (d.box.cx0 * 4 + WORLD.hw) / CHUNKS.size - 1, j = (d.box.cz0 * 4 + WORLD.hh) / CHUNKS.size + 1;
        if (i < 0 || z.chunks[i][j] !== 'forest' || d.mouths.some(m => Math.hypot(m.at.x - v.x, m.at.z - v.z) < 8)) continue; // (forest to its west)
        collide(seed, v, 0.45); expect(dungeonAt(z, v)).toBeUndefined();
      }
    }
  });

  it('health comes back after a few seconds out of the fight', () => {
    const s = arena(); s.player.hp = 40; s.player.calm = 0;
    expect(run(s, secs(3)).s.player.hp).toBe(40);
    expect(run(s, secs(8)).s.player.hp).toBeGreaterThan(60);
  });

  it('dying ends the run', () => {
    const s = arena(['brute', 0, -1.5]);
    s.player.hp = 0;
    const dead = run(s, 1);
    expect(dead.events.some(e => e.type === 'die')).toBe(true);
    expect(dead.s.phase).toBe('dead');
  });

  it('the sim is deterministic for a seed', () => {
    const a = run(newGame(42), 600, k => ({ move: { x: 0.2, z: -1 }, strike: k % 40 < 5 })).s;
    const b = run(newGame(42), 600, k => ({ move: { x: 0.2, z: -1 }, strike: k % 40 < 5 })).s;
    expect(a).toEqual(b);
  });
});

describe('a run', () => {

  it('starts at level 1; kills give XP', () => {
    const s = arena(['goblin', 0, -1.2]);
    expect(s.level).toBe(1);
    const r = kill(s);
    expect(r.s.xp).toBe(XP.goblin);
    expect(r.s.kills).toBe(1);
  });

  it('a level-up is the ding: it heals fully and makes the character stronger, and the fight carries on', () => {
    const s = arena(['goblin', 0, -1.2], ['goblin', 3, -3]);
    s.xp = xpToNext(1) - 1; s.player.hp = 40;
    const r = kill(s);
    expect(r.events.some(e => e.type === 'levelUp' && e.level === 2)).toBe(true);
    expect(r.s.level).toBe(2);
    expect(r.s.player.maxHp).toBe(104);
    expect(r.s.player.hp).toBe(104);
    expect(mods(r.s).out / weaponFactor(OWN_RATING, 2)).toBeCloseTo(Math.pow(RUN.hp, 1 / 6)); // level power keeps pace with the run levels' health (×1.5 every six levels; his own sword falls behind)
    expect(run(r.s, 30, { move: { x: 1, z: 0 } }).s.player.pos).not.toEqual(r.s.player.pos);
  });

  it('level and XP carry over from the character into the run, and XP gained is counted', () => {
    const s = newGame(1, 7, { level: 5, xp: 120 });
    expect(s.level).toBe(5); expect(s.xp).toBe(120);
    expect(s.player.maxHp).toBe(116);
  });
  it('quest names are each their own (the Chieftain\'s aren\'t all "The Chieftain\'s …")', () => {
    expect(new Set(QUESTS.map(q => q.name.split(' ')[0])).size).toBeGreaterThan(QUESTS.length / 2);
    expect(QUESTS.filter(q => q.kind === 'slay').every(q => !q.name.startsWith('The Chieftain'))).toBe(true);
  });

  it('a collect quest: its last item gives its XP and a reward, and the next quest is taken up', () => {
    const q = QUESTS.find(x => x.id === 'ears')!;
    let r!: ReturnType<typeof run>;
    for (let seed = 1; seed < 60; seed++) {
      const s = arena(['goblin', 0, -1.2]); s.seed = seed;
      s.quest = { id: 'ears', have: q.need - 1 };
      r = kill(s);
      if (r.events.some(e => e.type === 'questDone')) break;
    }
    const done = r.events.find(e => e.type === 'questDone');
    expect(done && done.type === 'questDone' && done.xp).toBe(Math.round(q.xp * mobScale(questLevel(1)).xp * xpFor(questLevel(1), 1, true))); // (its level's XP, by how it compares with yours)
    expect(r.events.filter(e => e.type === 'drop')).toHaveLength(LOOT.quest);
    expect(r.s.quests).toBe(1);
    expect(r.s.quest.id).not.toBe('ears'); // a different quest straight away
    expect(r.s.quest.have).toBe(0);
    expect(r.events.some(e => e.type === 'questStart')).toBe(true);
    expect(r.events.some(e => e.type === 'bossRises')).toBe(false);
  });

  it('a slay quest counts its kills and finishes on the last, with no boss', () => {
    const q = QUESTS.find(x => x.id === 'chiefWolves')!;
    const s = arena(['wolf', 0, -1.2]); s.quest = { id: q.id, have: q.need - 1 };
    const r = kill(s);
    expect(r.events.some(e => e.type === 'bossRises')).toBe(false);
    expect(r.events.some(e => e.type === 'questDone')).toBe(true);
    expect(r.s.boss).toBeNull();
  });

  it('a boss quest: he waits in his lair (the forest\'s in the ruins) with two guards, rising as you near it; defeating him finishes it, and the run goes on', () => {
    const q = QUESTS.find(x => x.id === 'bossForest')!, z = zone(7);
    const s = newGame(1, 7); s.shrines.forEach(sh => { sh.used = true; }); s.quest = { id: q.id, have: 0 };
    s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
    const far = run(s, 2);
    expect(far.s.boss).toBeNull(); // (not while you're far off)
    expect(objective(far.s)!.target).toEqual(z.lairs.forest); // the arrow leads to his lair
    s.player.pos = { x: z.lairs.forest.x, z: z.lairs.forest.z + 20 };
    let r = run(s, 2);
    expect(r.events.some(e => e.type === 'bossRises')).toBe(true);
    const boss = r.s.enemies.find(e => e.id === r.s.boss)!;
    expect(boss.type).toBe('chieftain');
    expect(Math.hypot(boss.pos.x - z.lairs.forest.x, boss.pos.z - z.lairs.forest.z)).toBeLessThan(10);
    const guards = r.s.enemies.filter(e => e.type === 'guard');
    expect(guards).toHaveLength(2);
    for (const g of guards) { expect(g.maxHp).toBeGreaterThan(ENEMIES.brute.hp); expect(g.maxHp).toBeLessThan(boss.maxHp / 2); }
    // He waits for you rather than coming for you.
    r = run(r.s, secs(3));
    expect(['spawn', 'idle']).toContain(r.s.enemies.find(e => e.id === r.s.boss)!.state);
    // Leave him be and he sinks back; come back and he's there again.
    const away = run({ ...r.s, player: { ...r.s.player, pos: { x: z.lairs.forest.x, z: z.lairs.forest.z + 60 } } }, 2);
    expect(away.s.boss).toBeNull(); expect(away.s.enemies.filter(e => e.camp === 0)).toHaveLength(0);
    const t = r.s, lvl = t.level; t.enemies = [{ ...boss, pos: { x: t.player.pos.x, z: t.player.pos.z - 1.6 }, state: 'chase', hp: 1 }];
    r = run(t, secs(0.4), { strike: true });
    expect(r.events.some(e => e.type === 'bossDown')).toBe(true);
    const done = r.events.find(e => e.type === 'questDone');
    expect([0, 1, 2].map(k => Math.round(q.xp * mobScale(questLevel(1)).xp * xpFor(questLevel(1), lvl + k, true)))).toContain(done && done.type === 'questDone' && done.xp);
    expect(r.events.filter(e => e.type === 'drop')).toHaveLength(LOOT.quest); // the quest's reward, nothing of his own
    expect(r.s.boss).toBeNull();
    expect(r.s.phase).toBe('fight');
    expect(r.s.quest.id).not.toBe(q.id);
    expect(run(r.s, 30, { move: { x: 1, z: 0 } }).s.player.pos).not.toEqual(r.s.player.pos);
  });

  it('every new game lays out a different map; the same seed gives the same one', () => {
    const a = zone(101), b = zone(202), a2 = zone(101);
    expect(a.camps.map(c => [Math.round(c.x), Math.round(c.z)])).not.toEqual(b.camps.map(c => [Math.round(c.x), Math.round(c.z)]));
    expect(a2.camps).toEqual(a.camps);
    for (const z of [a, b]) {
      expect(z.camps.length).toBeGreaterThanOrEqual(10);
      for (const c of z.camps) if (!c.cave) { expect(Math.abs(c.x)).toBeLessThan(WORLD.hw - 7); expect(Math.abs(c.z)).toBeLessThan(WORLD.hh - 7); expect(dungeonAt(z, c)).toBeUndefined(); }
      // The areas are somewhere new each run.
      expect(a.dungeons.map(d => d.box)).not.toEqual(b.dungeons.map(d => d.box));
      expect(inTown(z.town, z.start)).toBe(true);
    }
  });
});


describe('rage and Thunderclap', () => {
  it('rage builds from dealing damage and from taking it, and nothing else costs it', () => {
    const s = arena(['minion', 0, -1.4]);
    const r = run(s, secs(0.4), k => ({ strike: k === 0 }));
    expect(r.s.player.rage).toBeCloseTo(COMBO[0].damage / ENEMIES.minion.hp * RAGE.perEnemy);
    const h = arena(['goblin', 0, -1.2]); h.enemies[0].cd = 0; h.enemies[0].token = true;
    expect(run(h, secs(1.5)).s.player.rage).toBeCloseTo(ENEMIES.goblin.damage * RAGE.taken);
    const c = arena(['brute', 0, -6]); c.enemies[0].hp = 999;
    expect(run(c, secs(0.6), k => ({ charge: k === 0 })).s.player.rage).toBeGreaterThanOrEqual(RAGE.charge); // Charge costs none, gives some
  });

  it('rage never drains (no time pressure)', () => {
    const s = arena(); s.player.rage = 50;
    expect(run(s, secs(60)).s.player.rage).toBe(50);
  });

  it('a camp gives about one Thunderclap, whatever your damage: killing three enemies is enough', () => {
    for (const out of [1, 3]) {
      let s = arena(['goblin', 0, -1.2], ['goblin', 0.8, -1], ['goblin', -0.8, -1]);
      s.enemies.forEach(e => { e.cd = 99; }); s.fx = { damage: out - 1 };
      for (let k = 0; k < 3; k++) { const next = s.enemies.find(e => e.hp > 0); if (!next) break; next.pos = { x: s.player.pos.x, z: s.player.pos.z - 1.2 }; s = run(s, secs(3), { strike: true }).s; }
      expect(s.enemies.every(e => e.hp <= 0)).toBe(true);
      expect(s.player.rage).toBeGreaterThanOrEqual(THUNDERCLAP.cost);
    }
  });

  it('the rage ability is Whirlwind (Thunderclap set aside), a talent learned from level 10', () => {
    expect(newGame(1, 7, { level: 12, xp: 0, rageAbility: 'thunderclap' }).rageAbility).toBe('whirlwind');
    expect(canLearn({ cruelty: 5 }, 9, 'whirlwind')).toBe(false);
    expect(canLearn({ cruelty: 5 }, 10, 'whirlwind')).toBe(true);
    const s = arena(['goblin', 0, -2]); s.player.rage = 60; // (not learned)
    expect(run(s, secs(0.5), k => ({ rageAbility: k === 0 })).s.player.rage).toBe(60);
    s.fx = { ...s.fx, whirlwind: 1 };
    expect(run(s, 2, k => ({ rageAbility: k === 0 })).s.player.action.kind).toBe('spin');
  });

  it('Thunderclap needs rage: without enough nothing happens', () => {
    const s = arena(['goblin', 0, -2]); s.fx = { ...s.fx, whirlwind: 1 }; s.rageAbility = 'thunderclap'; s.player.rage = THUNDERCLAP.cost - 1;
    const r = run(s, secs(1), k => ({ rageAbility: k === 0 }));
    expect(r.events.some(e => e.type === 'noRage')).toBe(true);
    expect(r.events.some(e => e.type === 'thunderclap')).toBe(false);
  });

  it('Thunderclap spends rage, hits and stuns everything around you; the Chieftain only takes the damage', () => {
    const s = arena(['goblin', 0, -2], ['brute', 3, 1], ['chieftain', -2.5, 1], ['goblin', 0, 7]);
    s.fx = { ...s.fx, whirlwind: 1 }; s.rageAbility = 'thunderclap'; // (set aside for now, but its rules stand)
    s.enemies.forEach(e => { e.hp = 999; e.maxHp = 999; });
    s.player.rage = 60;
    const r = run(s, secs(THUNDERCLAP.windup + 0.1), k => ({ rageAbility: k === 0 }));
    expect(r.s.player.rage).toBeCloseTo(60 - THUNDERCLAP.cost);
    expect(r.events.filter(e => e.type === 'hit' && e.kind === 'clap')).toHaveLength(3);
    const [g, b, c, far] = r.s.enemies;
    expect(g.state).toBe('stunned'); expect(b.state).toBe('stunned');
    expect(c.state).not.toBe('stunned'); expect(c.hp).toBeLessThan(999);
    expect(far.hp).toBe(999);
  });

  it('Whirlwind (if chosen) spends rage and hits everything near you three times as you spin; nothing is stunned', () => {
    const s = arena(['goblin', 0, -2], ['brute', 2.5, 1], ['chieftain', -2.5, 1], ['goblin', 0, 7]);
    s.rageAbility = 'whirlwind'; s.fx = { ...s.fx, whirlwind: 1 };
    s.enemies.forEach(e => { e.hp = 999; e.maxHp = 999; e.cd = 99; });
    s.player.rage = 60;
    const r = run(s, secs(WHIRLWIND.dur + 0.1), k => ({ rageAbility: k === 0 }));
    expect(r.s.player.rage).toBeCloseTo(60 - WHIRLWIND.cost);
    expect(r.events.filter(e => e.type === 'whirlwind')).toHaveLength(WHIRLWIND.hits);
    expect(r.events.some(e => e.type === 'thunderclap')).toBe(false);
    const [g, b, c, far] = r.s.enemies;
    for (const e of [g, b, c]) { expect(e.hp).toBeLessThan(999); expect(e.state).not.toBe('stunned'); }
    expect(far.hp).toBe(999);
  });

  it('you can steer while you spin', () => {
    const s = arena(); s.rageAbility = 'whirlwind'; s.fx = { ...s.fx, whirlwind: 1 }; s.player.rage = 60;
    const from = { ...s.player.pos };
    const r = run(s, secs(WHIRLWIND.dur - 0.05), k => ({ rageAbility: k === 0, move: { x: 1, z: 0 } }));
    expect(r.s.player.action.kind).toBe('spin');
    expect(r.s.player.pos.x - from.x).toBeGreaterThan(1.5);
  });

  it('max rage can differ (more max rage holds a fourth use); an ability still costs a third of the base bar', () => {
    const base = arena(); expect(mods(base).rageMax).toBe(RAGE.max); expect(mods(base).clapCost).toBeCloseTo(RAGE.max / 3);
    const s = arena(); s.fx = { rageMax: 34 };
    const m = mods(s);
    expect(m.rageMax).toBe(134); expect(m.clapCost).toBeCloseTo(RAGE.max / 3);
    expect(Math.floor(m.rageMax / m.clapCost)).toBe(4);
    s.player.rage = 120; s.enemies = []; // over the base bar's top: kept
    const r = run(s, secs(0.5), { block: true });
    expect(r.s.player.rage).toBeGreaterThan(RAGE.max);
    expect(r.s.player.rage).toBeLessThanOrEqual(134);
  });

  it('Fervour (level 20): a rage ability heals 15% of max health', () => {
    const h = arena(['goblin', 0, -2]); h.fx = { ...h.fx, whirlwind: 1 }; h.fx = talentFx({ fervour: 3, whirlwind: 1 }); h.player.rage = 60; h.player.hp = 50;
    expect(run(h, 2, k => ({ rageAbility: k === 0 })).s.player.hp).toBeCloseTo(50 + 100 * 0.15, 0);
  });

  it('Battle Fury adds damage only at half rage or more', () => {
    const s = arena(); s.fx = talentFx({ battleFury: 3 });
    s.player.rage = 49; const low = mods(s).out;
    s.player.rage = 50; expect(mods(s).out).toBeCloseTo(low * 1.15);
  });
});

describe('talents', () => {
  it('a Strike hits the nearest enemy only; each rank of Cleave adds one more (2, 3, 4, 5)', () => {
    const hitBy = (cleave: number) => {
      const s = arena(['goblin', 0, -1.2], ['goblin', 0.5, -1.4], ['goblin', -0.5, -1.4], ['goblin', 0.9, -1.1], ['goblin', -0.9, -1.1], ['goblin', 0, -1.7]);
      s.enemies.forEach(e => { e.hp = 999; e.maxHp = 999; });
      if (cleave) s.fx = talentFx({ cleave });
      const r = run(s, secs(0.6), k => ({ strike: k === 0 }));
      return r.s.enemies.filter(e => e.hp < 999).length;
    };
    expect(hitBy(0)).toBe(1);
    expect([1, 2, 3, 4].map(hitBy)).toEqual([2, 3, 4, 5]);
  });

  it('a point every level up (the first at level 2); rows of three, each opening after 5 points per row above; new abilities one rank and from their level; some talents need every rank of one above', () => {
    expect(TALENTS.every(x => TALENTS.filter(y => y.tier === x.tier).length === 3)).toBe(true);
    expect(TALENTS.filter(x => x.max === 1).every(x => x.level)).toBe(true); // (only new abilities are one rank)
    expect(canLearn({}, 1, 'cruelty')).toBe(false); // no point at level 1
    expect(canLearn({}, 2, 'cruelty')).toBe(true); // the first at level 2
    expect(canLearn({ cruelty: 4 }, 6, 'flurry')).toBe(false); // row 2 needs 5 points above
    expect(canLearn({ cruelty: 2, toughness: 3 }, 7, 'flurry')).toBe(true); // (any of the rows above count)
    // Cleave: up to 4 ranks, one more enemy each.
    expect(talent('cleave')!.max).toBe(4);
    // Impale needs every rank of Cruelty.
    const base = { toughness: 5, flurry: 5, cleave: 4, bloodCraze: 1 };
    expect(canLearn({ ...base, cruelty: 4 }, 22, 'impale')).toBe(false);
    expect(canLearn({ ...base, cruelty: 5 }, 22, 'impale')).toBe(true);
    expect(canLearn({ cruelty: 5 }, 10, 'cruelty')).toBe(false);
    expect(validTalents({ cruelty: 2, whirlwind: 1 }, 9)).toEqual({ cruelty: 2 }); // (Whirlwind given back below level 10)
  });

  it('there are more ranks than points, so the tree is a choice', () => {
    expect(TALENTS.reduce((a, t) => a + t.max, 0)).toBeGreaterThan(30);
  });

  it('talents do what they say', () => {
    const fx = talentFx({ toughness: 5, cruelty: 3 });
    expect(fx.hp).toBe(40); expect(fx.crit).toBeCloseTo(0.06);
    const s = newGame(1, 7, { level: 6, xp: 0, talents: { toughness: 5 } });
    expect(s.player.maxHp).toBe(100 + 40 + 20);
  });

  it('Cleave widens the swing to catch an enemy beside you', () => {
    const make = () => { const s = arena(['brute', 0, -1.5], ['goblin', 2.2, -0.4]); s.enemies.forEach(e => { e.hp = 999; }); return s; };
    const plain = make(), cleave = make(); cleave.fx = talentFx({ cleave: 1 });
    const hits = (s: State) => run(s, secs(0.4), k => ({ strike: k === 0 })).events.filter(e => e.type === 'hit' && e.id === 2).length;
    expect(hits(plain)).toBe(0);
    expect(hits(cleave)).toBe(1);
  });

  it('Shockwave: Charge stuns everything near where you land', () => {
    const s = arena(['brute', 0, -6], ['minion', 2.2, -6.5]); s.fx = talentFx({ shockwave: 1 });
    s.enemies[1].cd = 99;
    const r = run(s, secs(0.6), k => ({ charge: k === 0 }));
    expect(r.events.some(e => e.type === 'shock')).toBe(true);
    expect(r.s.enemies[1].state).toBe('stunned');
  });

  it('Sweeping Strikes: Overpower hits everything around you', () => {
    const s = arena(['minion', 0, -1.6], ['minion', 0, 1.6]); s.fx = talentFx({ sweep: 1 });
    s.enemies.forEach(e => { e.hp = 999; });
    s.player.overpowerT = 1;
    const r = run(s, secs(0.5), k => ({ strike: k === 0 }));
    expect(r.events.filter(e => e.type === 'hit' && e.kind === 'overpower')).toHaveLength(2);
  });
});

describe('the guide at an area\'s mouth', () => {
  it('heading in for something inside, it points on in, never back out to the trail', () => {
    let bad = 0, n = 0;
    for (const seed of [7, 11, 23, 42, 99]) {
      const z = zone(seed);
      for (const d of z.dungeons) for (const m of d.mouths) for (const back of [-3, -1, 1, 3, 5]) {
        const p = { x: m.at.x + m.dir.x * back, z: m.at.z + m.dir.z * back };
        if (!standable(z, p)) continue;
        const r = route(z, p, [z.lairs[d.kind]]);
        if (!r) continue;
        const a = along(p, r.way, 12); n++;
        if ((a.x - p.x) * m.dir.x + (a.z - p.z) * m.dir.z < 0) bad++;
      }
    }
    expect(n).toBeGreaterThan(100); expect(bad).toBe(0);
  });
});

describe('fighting styles and weapon types', () => {
  const kitWith = (worn: Parameters<typeof kitOf>[0]) => kitOf(worn);
  const weapon = (kind: 'one' | 'two', w: 'sword' | 'axe' | 'mace' | 'spear', id = 1): Item => ({ id, kind, name: 'x', level: 1, weapon: w, damage: ratingFor(1), suffixes: [], stats: {} });

  it('every style and weapon deals the same damage over a held combo (within 5%)', () => {
    const dps = (style: 'shield' | 'two' | 'dual', w: 'sword' | 'axe' | 'mace' | 'spear') => {
      const c = comboFor(style, w);
      const time = c.slice(0, -1).reduce((a, x) => a + x.windup + x.active + x.recover * 0.4, 0) + c[c.length - 1].windup + c[c.length - 1].active + c[c.length - 1].recover;
      return c.reduce((a, x) => a + x.damage, 0) / time;
    };
    const base = dps('shield', 'sword');
    for (const style of ['shield', 'two', 'dual'] as const) for (const w of ['sword', 'axe', 'mace'] as const) expect(dps(style, w) / base, `${style} ${w}`).toBeGreaterThan(0.95), expect(dps(style, w) / base, `${style} ${w}`).toBeLessThan(1.05);
    expect(dps('two', 'spear') / base).toBeGreaterThan(0.95); expect(dps('two', 'spear') / base).toBeLessThan(1.05);
  });

  it('the style button switches to the next style you have the weapons for, and its swings and block come with it', () => {
    const s = arena(); s.kit = kitWith({ two: weapon('two', 'axe'), off: weapon('one', 'mace', 2) });
    expect(s.style).toBe('shield');
    let r = run(s, 2, k => ({ swap: k === 0 }));
    expect(r.s.style).toBe('two'); expect(r.events.some(e => e.type === 'swapStyle')).toBe(true);
    r = run(r.s, 2, k => ({ swap: k === 0 })); expect(r.s.style).toBe('dual');
    r = run(r.s, 2, k => ({ swap: k === 0 })); expect(r.s.style).toBe('shield');
    const t = arena(); expect(run(t, 2, k => ({ swap: k === 0 })).s.style).toBe('shield'); // (nothing else to switch to)
    expect(mods(r.s).blockReduce).toBeCloseTo(STYLE_BLOCK.shield);
    setStyle(r.s, 'two'); expect(mods(r.s).blockReduce).toBeCloseTo(STYLE_BLOCK.two);
    setStyle(r.s, 'dual'); expect(mods(r.s).blockReduce).toBeCloseTo(STYLE_BLOCK.dual);
  });

  it('two-handed swings hit several at once; sword and shield one', () => {
    const hits = (style: 'shield' | 'two') => {
      const s = arena(['goblin', -0.5, -1.4], ['goblin', 0.5, -1.4], ['goblin', 0, -1.6]); s.enemies.forEach(e => { e.hp = 999; });
      s.kit = kitWith({ two: weapon('two', 'sword') }); setStyle(s, style);
      return run(s, secs(0.4), k => ({ strike: k === 0 })).events.filter(e => e.type === 'hit').length;
    };
    expect(hits('shield')).toBe(1); expect(hits('two')).toBe(3);
  });

  it('a mace\'s last hit staggers even a brute; a spear reaches further', () => {
    const s = arena(['brute', 0, -1.6]); s.enemies[0].hp = 9999;
    s.kit = kitWith({ main: weapon('one', 'mace') }); setStyle(s, 'shield');
    // Hold Strike through the combo: after the third hit (the finisher), the brute stands staggered.
    let cur = s, hits = 0;
    for (let k = 0; k < secs(3) && hits < 3; k++) { const o = step(cur, { ...idle, strike: true }); cur = o.state; hits += o.events.filter(e => e.type === 'hit').length; }
    expect(hits).toBe(3);
    expect(cur.enemies[0].state).toBe('staggered');
    const far = arena(['goblin', 0, -3.4]); far.enemies[0].hp = 999; far.enemies[0].state = 'stunned'; far.enemies[0].t = 99;
    far.kit = kitWith({ two: weapon('two', 'spear') }); setStyle(far, 'two');
    expect(run(far, secs(0.4), k => ({ strike: k === 0 })).events.some(e => e.type === 'hit')).toBe(true);
  });

  it('dual wield\'s Overpower strikes twice', () => {
    const s = arena(['minion', 0, -1.6]); s.enemies[0].hp = 9999;
    s.kit = kitWith({ off: weapon('one', 'sword') }); setStyle(s, 'dual'); s.player.overpowerT = 1;
    expect(run(s, secs(0.7), k => ({ strike: k === 0 })).events.filter(e => e.type === 'hit' && e.kind === 'overpower')).toHaveLength(2);
  });
});

describe('gear', () => {
  it('greens: within the run level\'s six item levels, stats from the suffix, weapons with more', () => {
    let seed = 5;
    for (let k = 0; k < 200; k++) {
      const run = 1 + (k % 5);
      let it; [it, seed] = rollItem(seed, run, k);
      expect(it.level).toBeGreaterThanOrEqual(RUN.level(run));
      expect(it.level).toBeLessThan(RUN.level(run) + 6);
      expect(Object.keys(it.stats).length).toBeGreaterThan(0);
      expect(it.name).toMatch(/ of /);
      expect(it.name.startsWith(BRACKETS[bracketOf(it.level)])).toBe(true); // its class, by item level (every five)
      expect(it.suffixes).toHaveLength(1);
      if (it.kind === 'one' || it.kind === 'two') { expect(it.weapon).toBeDefined(); expect(it.damage).toBe(ratingFor(it.level)); }
      else expect(it.armour).toBe(armourFor(it.kind, it.level));
      if (it.kind === 'one') expect(it.weapon).not.toBe('spear'); // (spears are two-handed only)
    }
  });

  it('blues: two different suffixes, a name of their own, more points than a green', () => {
    let seed = 9; const names = new Set<string>();
    for (let k = 0; k < 120; k++) {
      let b, g; [b, seed] = rollItem(seed, 2, k, 'blue'); const s2 = seed; [g] = rollItem(s2, 2, k);
      expect(b.rarity).toBe('blue'); expect(b.name).not.toMatch(/ of /);
      expect(b.suffixes).toHaveLength(2); expect(b.suffixes[0]).not.toBe(b.suffixes[1]);
      names.add(b.name);
      const pts = (it: typeof b) => Object.values(it.stats).reduce((a, x) => a + x, 0);
      if (g.kind === b.kind && g.level === b.level) expect(pts(b)).toBeGreaterThan(pts(g));
    }
    expect(names.size).toBeGreaterThan(40);
  });

  it('a quest\'s reward is a blue about one time in ten; the Chieftain drops nothing himself', () => {
    let blues = 0, n = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = arena(['chieftain', 0, -1.8]); s.seed = seed; s.enemies[0].hp = 1; s.enemies[0].state = 'chase'; s.boss = s.enemies[0].id; s.quest = { id: 'bossForest', have: 0 };
      const r = run(s, secs(0.5), { strike: true });
      const drops = r.events.filter(e => e.type === 'drop');
      if (!drops.length) continue;
      n++; expect(drops).toHaveLength(LOOT.quest);
      if (drops.some(e => e.type === 'drop' && e.item.rarity === 'blue')) blues++;
    }
    expect(n).toBeGreaterThan(250);
    expect(blues / n).toBeGreaterThan(0.05); expect(blues / n).toBeLessThan(0.16);
    const s = arena(['chieftain', 0, -1.8]); s.enemies[0].hp = 1; // (not the quest's: just a strong mob)
    expect(run(s, secs(0.5), { strike: true }).events.some(e => e.type === 'drop')).toBe(false);
  });

  it('stats turn into effects; armour cuts hits; only the style in use counts its weapons', () => {
    const helm: Item = { id: 1, kind: 'head', name: 'Recruit\'s Helm of the Bear', level: 3, armour: 60, suffixes: ['of the Bear'], stats: { str: 2, sta: 3 } };
    const fx = itemFx(helm);
    expect(fx.hp).toBe(6); expect(fx.damage).toBeCloseTo(0.02); expect(fx.armour).toBe(60);
    const axe: Item = { id: 2, kind: 'two', name: 'Iron Greataxe of the Bull', level: 8, weapon: 'axe', damage: ratingFor(8), suffixes: ['of Strength'], stats: { str: 5 } };
    const kit = kitOf({ head: helm, two: axe });
    expect(Object.keys(kit.styles).sort()).toEqual(['shield', 'two']);
    const s = arena(['goblin', 0, -1.3]); s.kit = kit;
    setStyle(s, 'two'); expect(s.fx.damage).toBeCloseTo(0.07);
    setStyle(s, 'shield'); expect(s.fx.damage).toBeCloseTo(0.02); expect(s.fx.armour).toBe(60);
    // Armour (60, a lot for level 1) against a same-level hit: about a third off.
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.05;
    const before = s.player.hp, hurt = before - run(s, 10).s.player.hp;
    expect(hurt).toBeLessThan(ENEMIES.goblin.damage * 0.8); expect(hurt).toBeGreaterThan(ENEMIES.goblin.damage * 0.5);
  });

  it('every suffix gives one attribute or two different ones', () => {
    for (const s of SUFFIXES) { expect(s.stats.length).toBeGreaterThan(0); expect(new Set(s.stats).size).toBe(s.stats.length); }
  });

  it('cleared camps sometimes drop a green; walking over it picks it up', () => {
    let drops = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = arena(['goblin', 0, -1.2]); s.seed = seed;
      s.camps[CI].status = 'awake';
      const r = kill(s);
      const d = r.events.find(e => e.type === 'drop');
      if (!d || d.type !== 'drop') continue;
      drops++;
      const t = r.s; t.player.pos = { ...d.pos };
      const p = run(t, 2); // (it may already have been picked up: it lands right by the warrior)
      expect([...r.events, ...p.events].filter(e => e.type === 'pickup')).toHaveLength(1);
      expect(p.s.found).toHaveLength(1);
    }
    expect(drops).toBeGreaterThan(200 * LOOT.campChance * 0.5);
    expect(drops).toBeLessThan(200 * LOOT.campChance * 1.6);
  });
});

describe('shrines', () => {
  it('walking up to one starts its buff (no button), once; it lasts a number of kills, not a time', () => {
    const s = newGame(1), sh = zone(7).shrines.find(x => x.id === s.shrines[0].id)!;
    s.player.pos = { x: sh.x + 1.5, z: sh.z };
    let r = run(s, 2);
    expect(r.events.some(e => e.type === 'shrine')).toBe(true);
    expect(r.s.buff?.kind).toBe(s.shrines[0].kind);
    r.s.enemies = []; r.s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
    r = run(r.s, secs(60));
    expect(r.s.buff?.kills).toBe(SHRINE.kills); // no timer: it waits for kills
    expect(r.events.some(e => e.type === 'shrine')).toBe(false);
    r.s.buff!.kills = 1;
    r.s.enemies = arena(['goblin', 0, -1.2]).enemies.map(e => ({ ...e, pos: { x: r.s.player.pos.x, z: r.s.player.pos.z - 1.2 } }));
    r = kill(r.s);
    expect(r.s.buff).toBeNull();
    expect(r.events.some(e => e.type === 'buffEnd')).toBe(true);
  });

  it('Power doubles damage, Warding halves damage taken, Storms zaps nearby enemies', () => {
    const s = arena(['minion', 0, -1.4]); s.enemies[0].hp = 999;
    const dmg = (t: State) => (run(t, secs(0.4), k => ({ strike: k === 0 })).events.find(e => e.type === 'hit') as { damage: number }).damage;
    const base = dmg(structuredClone(s));
    s.buff = { kind: 'power', kills: 10 };
    expect(dmg(s)).toBe(base * 2);
    const w = arena(['brute', 0, -1.6]); w.enemies[0].cd = 0; w.enemies[0].token = true; w.buff = { kind: 'warding', kills: 10 };
    expect(100 - run(w, secs(2.5)).s.player.hp).toBe(ENEMIES.brute.damage / 2);
    const z = arena(['goblin', 3, -3], ['goblin', -3, -3]); z.buff = { kind: 'storm', kills: 10 };
    const zr = run(z, secs(1));
    expect(zr.events.filter(e => e.type === 'zap').length).toBeGreaterThan(0);
    expect(zr.events.some(e => e.type === 'hit' && e.kind === 'zap')).toBe(true);
  });

  it('every map has four, one of each kind, on open ground', () => {
    for (const seed of [7, 101, 202]) {
      const z = zone(seed);
      expect(new Set(z.shrines.map(s => s.kind)).size).toBe(4);
    }
  });
});

describe('caves', () => {
  it("the crypt's skeletons lie on the floor (out of reach) until you come close, then all get up", () => {
    const seed = 7, z = zone(seed), crypt = z.dungeons[1];
    const camp = z.camps.find(k => k.cave && dungeonAt(z, k) === crypt)!;
    const s = newGame(seed, seed);
    // Somewhere open, near enough to wake the camp but not to stir it.
    const spot = [...crypt.open].map(k => k.split(',').map(Number)).map(([cx, cz]) => ({ x: (cx + 0.5) * 4, z: (cz + 0.5) * 4 }))
      .find(p => { const d = Math.hypot(p.x - camp.x, p.z - camp.z); return d > AWAKEN.range + 5 && d < CAMP.wake - 2; })!;
    s.player.pos = spot;
    s.enemies = [];
    let r = run(s, 2);
    const mine = r.s.enemies.filter(e => e.camp === camp.id);
    expect(mine.length).toBe(camp.enemies.length);
    expect(mine.every(e => e.state === 'lying')).toBe(true);
    expect(r.events.some(e => e.type === 'awaken')).toBe(false);
    // Walk up: they all start to get up, and stand ready once the awakening is done.
    r.s.player.pos = { x: camp.x, z: camp.z + AWAKEN.range - 1 };
    r = run(r.s, 2);
    expect(r.events.filter(e => e.type === 'awaken')).toHaveLength(camp.enemies.length);
    expect(r.s.enemies.filter(e => e.camp === camp.id).every(e => e.state === 'spawn')).toBe(true);
    r = run(r.s, secs(AWAKEN.time + AWAKEN.stagger + 0.2));
    expect(r.s.enemies.filter(e => e.camp === camp.id).every(e => e.state !== 'lying' && e.state !== 'spawn')).toBe(true);
  });

  it('every map has a cave (rats, spiders and a goblin mine), a crypt and a swamp: two mouths each in the forest, rooms joined by tunnels, four camps inside', () => {
    for (const seed of [7, 101, 202, 303]) {
      const z = zone(seed);
      expect(z.dungeons.map(d => d.kind)).toEqual(['cave', 'crypt', 'swamp', 'desert', 'snow']);
      for (const c of z.dungeons) {
        expect(inCave(c.entrance)).toBe(false); expect(inCave(c.exit)).toBe(false);
        expect(Math.hypot(c.exit.x - c.entrance.x, c.exit.z - c.entrance.z)).toBeGreaterThan(20); // two ways in, apart
        const inside = z.camps.filter(k => k.cave && dungeonAt(z, k) === c);
        expect(inside).toHaveLength(z.startIn === c.kind ? 3 : 4); // (one fewer where you start: none in the room beside you)
        // Everything inside is reachable from where you arrive.
        const key = (p: { x: number; z: number }) => `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
        const seen = new Set([key(c.start)]), todo = [key(c.start)];
        while (todo.length) {
          const [x, y] = todo.pop()!.split(',').map(Number);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (c.open.has(k) && !seen.has(k)) { seen.add(k); todo.push(k); } }
        }
        expect(seen.has(key(c.end))).toBe(true);
        for (const k of inside) expect(seen.has(key(k))).toBe(true);
        expect(c.torches.length).toBeGreaterThan(c.kind === 'swamp' ? 2 : 5);
        const mobs = c.kind === 'cave' ? ['goblin', 'hobgoblin', 'rat', 'spider'] : c.kind === 'swamp' ? ['wasp', 'snake', 'frog'] : c.kind === 'desert' ? ['bandit', 'prickling', 'thornhulk'] : c.kind === 'snow' ? ['snowling', 'icewolf', 'raider', 'yeti'] : ['minion', 'archer', 'skelmage', 'brute', 'zombie'];
        if (c.kind === 'swamp') { expect(c.water.size).toBeGreaterThan(5); for (const k of c.water) expect(c.open.has(k)).toBe(true); } // (water only on open ground: you can wade it)
        expect(inside.flatMap(k => k.enemies).every(e => mobs.includes(e)), c.kind).toBe(true);
      }
      expect(z.camps.filter(k => !k.cave).flatMap(k => k.enemies).every(e => ['goblin', 'wolf', 'hobgoblin'].includes(e))).toBe(true);
      // The four mouths are apart from each other.
      const mouths = z.dungeons.flatMap(d => [d.entrance, d.exit]);
      for (let i = 0; i < mouths.length; i++) for (let j = i + 1; j < mouths.length; j++) expect(Math.hypot(mouths[i].x - mouths[j].x, mouths[i].z - mouths[j].z)).toBeGreaterThan(15);
    }
  });

  it('you walk from the forest into an area along its passage, and back out (its name comes up each way)', () => {
    const s = newGame(1); s.shrines.forEach(sh => { sh.used = true; });
    const c = zone(7).cave, { at, dir } = c.mouths[0];
    s.player.pos = { x: at.x - dir.x * 8, z: at.z - dir.z * 8 };
    let r = run(s, secs(4), { move: { x: dir.x, z: dir.z } });
    expect(r.events.some(e => e.type === 'cave' && e.enter && e.name === c.name)).toBe(true);
    expect(inCave(r.s.player.pos)).toBe(true);
    r = run(r.s, secs(5), { move: { x: -dir.x, z: -dir.z } });
    expect(r.events.some(e => e.type === 'cave' && !e.enter)).toBe(true);
    expect(inCave(r.s.player.pos)).toBe(false);
  });

  it('the rock is solid: you can\'t walk out of the cave\'s open cells', () => {
    const s = newGame(1), c = zone(7).cave;
    s.player.pos = { ...c.start };
    const r = run(s, secs(4), { move: { x: 1, z: 0 } });
    const p = r.s.player.pos;
    expect(c.open.has(`${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`)).toBe(true);
  });

  it('each area\'s boss waits in its far room with two of its toughest; nothing follows you out through the mouth', () => {
    const z = zone(7);
    for (const d of z.dungeons) {
      const q = QUESTS.find(x => x.kind === 'boss' && x.ground === d.kind)!;
      const s = newGame(1, 7); s.shrines.forEach(sh => { sh.used = true; }); s.quest = { id: q.id, have: 0 };
      s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
      s.player.pos = { ...z.lairs[d.kind] };
      const r = run(s, 2);
      const boss = r.s.enemies.find(e => e.id === r.s.boss)!;
      expect(boss.type).toBe(BOSSES[d.kind].boss);
      expect(dungeonAt(z, boss.pos)?.kind).toBe(d.kind);
      expect(r.s.enemies.filter(e => e.type === BOSSES[d.kind].escort && e.camp === 0)).toHaveLength(2);
    }
    const s = newGame(1, 7); s.shrines.forEach(sh => { sh.used = true; }); s.quest = { id: 'bossCave', have: 0 };
    s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; });
    s.player.pos = { ...z.lairs.cave };
    const r = run(s, secs(2));
    r.s.enemies.forEach(e => { if (e.camp === 0) e.state = 'chase'; });
    r.s.player.pos = { x: z.cave.entrance.x, z: z.cave.entrance.z + 4 }; // (as if just come out of the mouth)
    const out = run(r.s, secs(2));
    expect(inCave(out.s.player.pos)).toBe(false);
    for (const e of out.s.enemies) expect(inCave(e.pos)).toBe(true);
  });
});

describe('levelling pace', () => {
  it('the first levels come quickly; then a grind: about a pair and a half of quests a level up to level 11, more after', () => {
    expect(xpToNext(1)).toBeLessThanOrEqual(8 * 4 * XP.goblin); // (a few camps of goblins to level 2)
    // A pair of quests at the run level meant for you (one of each kind): their XP, the Chieftain and the kills they take
    // (about need / chance of each quest's mobs, plus as many others on the way), at that run level's XP.
    const collect = QUESTS[1], chief = QUESTS.find(q => q.id === 'chiefGoblins')!;
    const pairXp = (level: number) => {
      const n = Math.min(RUN.max, Math.floor((level - 1) / 6) + 1), kills = 2 * (collect.need / collect.chance + chief.need);
      return (collect.xp + chief.xp + XP.chieftain + kills * XP.goblin) * runScale(n).xp;
    };
    const runs = (level: number) => xpToNext(level) / pairXp(level);
    for (let l = 6; l <= 11; l++) { expect(runs(l), `level ${l}`).toBeGreaterThan(1.1); expect(runs(l), `level ${l}`).toBeLessThan(2.4); }
    expect(runs(12)).toBeGreaterThan(runs(11) * 0.95);
    expect(runs(20)).toBeGreaterThan(runs(11) * 1.4);
    expect(runs(28)).toBeGreaterThan(runs(20));
  });

  it('kills give little XP: the quest is most of a run', () => {
    const q = QUESTS[1], kills = 2 * q.need / q.chance;
    expect(kills * XP.goblin).toBeLessThan(q.xp / 2);
  });

  it('every map\'s first quest is one it has the mobs for, and the guide arrow always points to the nearest of its mobs', () => {
    for (const seed of [7, 101, 202, 303]) {
      const s = newGame(seed, seed), z = zone(seed), q = QUESTS.find(x => x.id === s.quest.id)!;
      expect(z.camps.flatMap(c => c.enemies).filter(e => q.from.includes(e)).length).toBeGreaterThanOrEqual(q.need / q.chance * QUEST.supply);
      expect(objective(s)).not.toBeNull(); // (shown from the start, to find them)
    }
    const s = arena(['goblin', 0, -1.4]); s.quest = { id: 'ears', have: 0 };
    s.enemies[0].hp = 999; s.enemies[0].maxHp = 999; s.enemies[0].cd = 99;
    let r = run(s, secs(0.3), { strike: true });
    expect(objective(r.s)!.target).toEqual(r.s.enemies[0].pos); // fighting one: it still points to it (the screen hides it when it's in view)
  });

  it('mob levels, as in WoW: the gap to yours colours its level and changes the fight both ways (and the XP)', () => {
    expect(con(1, 11)).toBe('grey'); expect(con(2, 11)).toBe('green'); expect(con(8, 11)).toBe('green');
    expect(con(9, 11)).toBe('white'); expect(con(13, 11)).toBe('white'); expect(con(14, 11)).toBe('red');
    expect(con(20, 11)).toBe('red'); expect(con(21, 11)).toBe('skull');
    expect(dealtBy(10, 10)).toBe(1); expect(takenFrom(10, 10)).toBe(1);
    expect(dealtBy(5, 10)).toBeGreaterThan(1.7); expect(takenFrom(5, 10)).toBeLessThan(0.6); // green: easy
    expect(dealtBy(15, 10)).toBeLessThan(0.6); expect(takenFrom(15, 10)).toBeGreaterThan(1.7); // red: hard
    expect(dealtBy(25, 10)).toBe(MOB.dealt[0]); expect(takenFrom(25, 10)).toBe(MOB.taken[1]); // skull: no chance
    const at = (level: number, mob: number) => {
      const s = newGame(1, 7, { level, xp: 0, runLevel: 1 }); s.shrines.forEach(sh => { sh.used = true; });
      const p = s.player.pos; s.enemies = [{ id: 900, type: 'brute', level: mob, camp: 0, home: { ...p }, pos: { x: p.x, z: p.z - 1.6 }, knock: { x: 0, z: 0 }, facing: 0, hp: 1, maxHp: 130, state: 'chase', t: 0, cd: 99, token: false, orbit: 1, slow: 0 }];
      return run(s, secs(0.5), { strike: true }).s.xpRun;
    };
    expect(at(5, 5)).toBe(Math.round(XP.brute * mobScale(5).xp));
    expect(at(5, 8)).toBeGreaterThan(at(5, 5)); // higher: more
    expect(at(10, 5)).toBeLessThan(Math.round(XP.brute * mobScale(5).xp)); // lower: less
    expect(at(15, 5)).toBe(0); // grey: none
    // Farming a lower run's quests isn't worth it: a quest two run levels down (grey) gives a twentieth, one run level
    // down (green) well under half.
    expect(xpFor(questLevel(1), 14, true)).toBe(MOB.greyQuest);
    expect(xpFor(questLevel(2), 14 + 1, true)).toBeLessThan(0.5);
  });

  it('a fight is the same at the level meant for each run level, and lower runs fall fast', () => {
    // Hits for a goblin of a camp's level at the start of a run level, by a character of `me` level (combo damage).
    const hits = (me: number, run: number) => {
      // (with a weapon of his level: an older one falls behind)
      const s = newGame(1, 7, { level: me, xp: 0, runLevel: run, kit: kitOf({ main: { id: 1, kind: 'one', name: 'x', level: me, weapon: 'sword', damage: ratingFor(me), suffixes: [], stats: {} } }) }), lv = campLevel(run, 0);
      return ENEMIES.goblin.hp * mobScale(lv).hp / (mods(s).out * dealtBy(lv, me) * 12);
    };
    for (const n of [1, 2, 3, 4, 5]) expect(hits(RUN.level(n), n)).toBeCloseTo(hits(1, 1), 0);
    expect(hits(13, 1)).toBeLessThan(hits(1, 1) / 4); // two run levels down: a few hits at most
  });

});

describe('run levels', () => {
  it('each is much harder, gives more XP and opens only after real progress', () => {
    const a = newGame(1, 7, { level: 1, xp: 0, runLevel: 1 }), b = newGame(1, 7, { level: 1, xp: 0, runLevel: 2 });
    for (const c of [a, b]) { c.camps[0].status = 'dormant'; c.player.pos = { x: zone(7).camps[0].x, z: zone(7).camps[0].z + 10 }; }
    const ea = run(a, 2).s.enemies[0], eb = run(b, 2).s.enemies[0];
    expect(eb.maxHp).toBe(Math.round(ea.maxHp * RUN.hp));
    expect(runOpen(2, 7)).toBe(true);
    expect(runOpen(2, 6)).toBe(false); // character level too low
    expect(runOpen(5, 25)).toBe(true); expect(runOpen(5, 24)).toBe(false);
    expect(runOpen(1, 1)).toBe(true); expect(runOpen(6, 30)).toBe(false);
  });
});

describe('shots', () => {
  const incoming = (s: State, distance: number) => {
    s.shots.push({ id: 99, kind: 'bolt', mine: false, owner: 1, pos: { x: O.x, z: O.z - distance }, vel: { x: 0, z: 13 }, damage: 8, life: 3, pierce: 0, hit: [] });
    return s;
  };

  it('an arrow that reaches you hurts', () => {
    const s = incoming(arena(['archer', 0, -9]), 3);
    expect(run(s, secs(0.4)).s.player.hp).toBe(100 - 8);
  });

  it('holding Block stops most of it', () => {
    const s = incoming(arena(['archer', 0, -9]), 3);
    s.player.blocking = true; s.player.blockT = 2;
    const r = run(s, secs(0.4), { block: true });
    expect(r.events.some(e => e.type === 'blocked')).toBe(true);
    expect(r.s.player.hp).toBeGreaterThan(95);
  });

  it('Block pressed just as it arrives sends it back at the archer, harder', () => {
    const s = incoming(arena(['archer', 0, -9]), 2);
    s.enemies[0].hp = 999;
    const r = run(s, secs(1.2), k => ({ block: k >= 2 })); // it arrives about 0.1 s in
    expect(r.events.some(e => e.type === 'reflect')).toBe(true);
    expect(r.events.some(e => e.type === 'hit' && e.kind === 'reflect' && e.damage === 8 * SHOT.reflectDamage)).toBe(true);
    expect(r.s.player.hp).toBe(100);
  });

  it('archers keep their distance and shoot', () => {
    const s = arena(['archer', 0, -3]);
    s.enemies[0].cd = 0;
    const r = run(s, secs(2.5));
    const a = r.s.enemies[0];
    expect(Math.hypot(a.pos.x - r.s.player.pos.x, a.pos.z - r.s.player.pos.z)).toBeGreaterThan(4);
    expect(r.events.some(e => e.type === 'shot' && e.kind === 'bolt')).toBe(true);
  });

  it('the Block cue counts down an arrow on its way', () => {
    const s = incoming(arena(['archer', 0, -9]), 6);
    expect(threat(s)).toMatchObject({ id: 1, now: false });
    s.shots[0].pos.z = O.z - 2;
    expect(threat(s)?.now).toBe(true);
  });
});

describe('saving a run', () => {
  it('the state survives JSON (as the run save stores it): a reloaded run plays on exactly the same', () => {
    let s = newGame(5, 5);
    const input = (k: number): Partial<Input> => ({ move: { x: Math.sin(k / 50), z: -0.6 }, strike: k % 30 < 12, blockTap: k % 97 === 0 });
    s = run(s, secs(20), input).s; // walk north into a camp, fighting
    const copy = JSON.parse(JSON.stringify(s)) as State;
    expect(copy).toEqual(s);
    const a = run(s, secs(10), k => input(k + 1200)).s, b = run(copy, secs(10), k => input(k + 1200)).s;
    expect(JSON.stringify(b)).toEqual(JSON.stringify(a));
  });
});

describe('the ways into the areas', () => {
  it('walking up the trail into a mouth takes you in (both mouths of every area, on several maps)', () => {
    for (const ws of [7, 101, 202]) {
      const z = zone(ws);
      for (const d of z.dungeons) for (const { at, dir } of d.mouths) for (const off of [-1.2, 0, 1.2]) {
        const s = newGame(1, ws); s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 1e9; });
        s.player.pos = { x: at.x - dir.x * 9 + dir.z * off, z: at.z - dir.z * 9 + dir.x * off };
        const r = run(s, 300, { move: { x: dir.x, z: dir.z } });
        expect(dungeonAt(z, r.s.player.pos), `${ws} ${d.kind} ${at.x},${at.z} ${off}`).toBe(d);
      }
    }
  });
});

describe('quest rewards', () => {
  it('drop from the last mob the quest needed, landing out of reach (walk over it to pick it up)', () => {
    const s = arena(['goblin', 0, -1.2]);
    s.quest = { id: 'ears', have: QUESTS.find(q => q.id === 'ears')!.need - 1 };
    const goblin = { ...s.enemies[0].pos };
    let r = kill(s);
    for (let k = 0; k < 40 && !r.events.some(e => e.type === 'questDone'); k++) { r.s.enemies = [{ ...s.enemies[0], id: 800 + k, hp: 1, pos: { ...goblin }, state: 'idle' }]; r = kill(r.s); }
    const drop = r.events.find(e => e.type === 'drop');
    expect(drop && drop.type === 'drop' && Math.hypot(drop.from.x - goblin.x, drop.from.z - goblin.z)).toBeLessThan(1.5);
    expect(r.events.some(e => e.type === 'pickup')).toBe(false);
    expect(r.s.loot).toHaveLength(1);
  });
});

describe('finding the way', () => {
  it('routes follow the paths and the areas\' passages: every camp can be reached, and no leg cuts across an area\'s wall or a ridge', () => {
    for (const seed of [7, 101, 202, 303]) {
      const z = zone(seed);
      for (const c of z.camps) {
        const r = route(z, z.start, [{ x: c.x, z: c.z }]);
        expect(r, `${seed} camp ${c.id}`).not.toBeNull();
        let at = z.start;
        for (const p of r!.way) {
          // Each leg: sampled along, never inside an area it isn't walking through (on its open cells), never across a
          // ridge.
          for (let k = 1; k <= 20; k++) {
            const q = { x: at.x + (p.x - at.x) * k / 20, z: at.z + (p.z - at.z) * k / 20 }, dg = dungeonAt(z, q);
            if (dg) expect(dg.open.has(`${Math.floor(q.x / 4)},${Math.floor(q.z / 4)}`), `${seed} ${c.id} in ${dg.kind} at ${q.x},${q.z}`).toBe(true);
          }
          for (const rg of z.ridges) if (!rg.gap) expect(crosses(at, p, rg.a, rg.b), `${seed} ${c.id} crosses a ridge`).toBe(false);
          at = p;
        }
      }
    }
  });
});
function crosses(a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }, d: { x: number; z: number }) {
  const o = (p: typeof a, q: typeof a, r: typeof a) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
