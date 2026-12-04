import { describe, expect, it } from 'vitest';
import { choose, newGame, step, threat } from './sim';
import { PERKS, RIFT, XP, mods, xpToNext } from './perks';
import { zone } from './world';
import { BLOCK, CHARGE, COMBO, ENEMIES, MAGE, OVERPOWER, SHOT, TICK, type EnemyType } from './tuning';
import type { Enemy, GameEvent, Input, State } from './types';

const idle: Input = { move: { x: 0, z: 0 }, strike: false, block: false, blockTap: false, charge: false, overpower: false };

/** A fight in the middle of a cleared camp's clearing (open ground), with the given enemies placed exactly relative
 *  to the warrior, already risen and chasing. Every camp is cleared, so nothing else wakes. */
const C3 = zone(7).camps[2], O = { x: C3.x, z: C3.z };
function arena(...placed: [EnemyType, number, number][]): State {
  const s = newGame(1);
  for (const c of s.camps) { c.status = 'cleared'; c.timer = 999; }
  s.player.pos = { ...O }; s.player.facing = Math.PI;
  s.enemies = placed.map(([type, x, z], k): Enemy => ({ id: k + 1, type, camp: 3, home: { x: O.x + x, z: O.z + z }, pos: { x: O.x + x, z: O.z + z }, knock: { x: 0, z: 0 }, facing: 0, hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp, state: 'chase', t: 0, cd: 99, token: false, orbit: 1, slow: 0 }));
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
    expect(after.player.overpowerT).toBeGreaterThan(OVERPOWER.window - 0.3);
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

  it('a block held from earlier only softens the hit', () => {
    const s = arena(['brute', 0, -1.8]);
    const e = s.enemies[0]; e.state = 'windup'; e.t = BLOCK.parryWindow + 0.3; e.token = true;
    const { s: after, events } = run(s, secs(BLOCK.parryWindow + 0.4), { block: true });
    expect(events.some(x => x.type === 'parry')).toBe(false);
    expect(events.some(x => x.type === 'blocked')).toBe(true);
    expect(after.player.hp).toBe(100 - Math.round(ENEMIES.brute.damage * (1 - BLOCK.reduce)));
  });

  it('an unblocked hit hurts in full', () => {
    const s = arena(['goblin', 0, -1.3]);
    const e = s.enemies[0]; e.state = 'windup'; e.t = 0.05;
    expect(run(s, 10).s.player.hp).toBe(100 - ENEMIES.goblin.damage);
  });

  it('Overpower lunges at the staggered enemy for a huge hit', () => {
    const s = arena(['minion', 0, -3]);
    s.player.overpowerT = 2;
    s.enemies[0].state = 'staggered'; s.enemies[0].t = 1;
    const { s: after, events } = run(s, secs(0.6), k => ({ overpower: k === 0 }));
    expect(events.some(x => x.type === 'kill')).toBe(true);
    expect(after.player.pos.z).toBeLessThan(O.z - 1);
  });

  it('Overpower does nothing without a parry first', () => {
    const s = arena(['minion', 0, -1.5]);
    const { events } = run(s, 10, k => ({ overpower: k === 0 }));
    expect(events.some(x => x.type === 'overpower')).toBe(false);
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

  it('starts at the south end of the zone with every camp asleep', () => {
    const s = newGame(3);
    expect(s.player.pos).toEqual(zone(s.worldSeed).start);
    expect(s.player.pos.z).toBeGreaterThan(70);
    expect(s.enemies).toHaveLength(0);
    expect(s.camps.every(c => c.status === 'dormant')).toBe(true);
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
    s.camps[2].status = 'awake'; s.enemies[0].hp = 1;
    const cleared = run(s, secs(0.4), { strike: true });
    expect(cleared.events.some(e => e.type === 'campCleared' && e.id === 3)).toBe(true);
    const c = cleared.s.camps[2];
    expect(c.status).toBe('cleared');
    c.timer = 0.01;
    expect(run(cleared.s, 3).s.camps[2].status).toBe('cleared'); // still in sight
    const away = cleared.s; away.player.pos = { x: O.x, z: O.z + 50 };
    expect(run(away, 3).s.camps[2].status).toBe('dormant');
  });

  it('you can\'t leave the zone', () => {
    const s = sleep(newGame(1));
    s.player.pos = { x: 92, z: 0 };
    const after = run(s, secs(3), { move: { x: 1, z: 0 } }).s;
    expect(after.player.pos.x).toBeLessThanOrEqual(96);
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
  const kill = (s: State) => { s.enemies[0].hp = 1; return run(s, secs(0.4), { strike: true }); };

  it('starts at level 1; kills give XP', () => {
    const s = arena(['goblin', 0, -1.2]);
    expect(s.level).toBe(1);
    const r = kill(s);
    expect(r.s.xp).toBe(XP.goblin);
    expect(r.s.kills).toBe(1);
  });

  it('a level-up offers three different upgrades and the fight waits until you pick one', () => {
    const s = arena(['goblin', 0, -1.2], ['goblin', 3, -3]);
    s.xp = xpToNext(1) - 1;
    const r = kill(s);
    expect(r.events.some(e => e.type === 'levelUp' && e.level === 2)).toBe(true);
    expect(r.s.level).toBe(2);
    expect(new Set(r.s.choices).size).toBe(3);
    const frozen = run(r.s, 30, { move: { x: 1, z: 0 } }).s;
    expect(frozen.player.pos).toEqual(r.s.player.pos);
    const picked = choose(r.s, r.s.choices![0]);
    expect(picked.choices).toBeNull();
    expect(picked.perks[r.s.choices![0]]).toBe(1);
  });

  it('several level-ups at once offer their choices one after another', () => {
    const s = arena(['brute', 0, -1.5]);
    s.xp = xpToNext(1) - XP.brute; s.level = 1;
    s.enemies[0].hp = 1;
    const r = run(s, secs(0.4), { strike: true }); // a brute's XP tips it over into level 2
    expect(r.s.level).toBe(2);
    const t = structuredClone(r.s); t.pending = 1;
    const after = choose(t, t.choices![0]);
    expect(after.choices).toHaveLength(3);
    expect(after.pending).toBe(0);
  });

  it('upgrades do what they say: Vigour adds health, Might adds damage, maxed ones stop being offered', () => {
    let s = arena(); s.choices = ['vigour', 'might', 'fury'];
    s = choose(s, 'vigour');
    expect(s.player.maxHp).toBe(125);
    expect(s.player.hp).toBe(125);
    s.choices = ['might', 'fury', 'swift']; s = choose(s, 'might');
    expect(mods(s).damage).toBeCloseTo(1.2);
    s.perks.fury = PERKS.fury.max;
    for (let seed = 1; seed < 30; seed++) {
      const t = structuredClone(s); t.seed = seed; t.choices = ['swift', 'crit', 'leech']; t.pending = 1;
      expect(choose(t, 'swift').choices).not.toContain('fury');
    }
  });

  it('the rift: clear enough camps and the Chieftain rises nearby; killing him gives a pile of XP and completes the run', () => {
    const s = arena(['goblin', 0, -1.2]);
    s.camps[2].status = 'awake'; s.rift.camps = RIFT.first - 1;
    let r = kill(s);
    expect(r.events.some(e => e.type === 'campCleared')).toBe(true);
    expect(r.events.some(e => e.type === 'bossRises')).toBe(true);
    const boss = r.s.enemies.find(e => e.type === 'chieftain')!;
    expect(Math.hypot(boss.pos.x - r.s.player.pos.x, boss.pos.z - r.s.player.pos.z)).toBeLessThan(12);
    expect(r.s.rift.boss).toBe(boss.id);
    r.s.choices = null;
    const t = r.s; t.enemies = [{ ...boss, pos: { x: t.player.pos.x, z: t.player.pos.z - 1.6 }, state: 'chase', hp: 1 }];
    const xpBefore = t.xp, levelBefore = t.level;
    r = run(t, secs(0.4), { strike: true });
    expect(r.events.some(e => e.type === 'bossDown')).toBe(true);
    expect(r.s.level > levelBefore || r.s.xp > xpBefore).toBe(true);
    expect(r.s.phase).toBe('won');
    expect(r.s.killsBy).toMatchObject({ goblin: 1, chieftain: 1 });
    expect(run(r.s, 30, { move: { x: 1, z: 0 } }).s.player.pos).toEqual(r.s.player.pos); // nothing moves once it's won
  });

  it('every new game lays out a different map; the same seed gives the same one', () => {
    const a = zone(101), b = zone(202), a2 = zone(101);
    expect(a.camps.map(c => [Math.round(c.x), Math.round(c.z)])).not.toEqual(b.camps.map(c => [Math.round(c.x), Math.round(c.z)]));
    expect(a2.camps).toEqual(a.camps);
    for (const z of [a, b]) {
      expect(z.camps.length).toBeGreaterThanOrEqual(10);
      for (const c of z.camps) expect(Math.max(Math.abs(c.x), Math.abs(c.z))).toBeLessThan(92);
      expect(z.start.z).toBeGreaterThan(70);
    }
  });
});


describe('the Mage', () => {
  const mage = (...placed: [EnemyType, number, number][]) => { const s = arena(...placed); s.cls = 'mage'; return s; };

  it('Frost Bolt: a cast sends an icy bolt at the nearest enemy, which hurts and slows it', () => {
    const s = mage(['brute', 0, -6]);
    s.enemies[0].hp = 999;
    const r = run(s, secs(0.9), k => ({ strike: k === 0 }));
    expect(r.events.some(e => e.type === 'shot' && e.kind === 'frost')).toBe(true);
    expect(r.events.some(e => e.type === 'hit' && e.kind === 'frost')).toBe(true);
    expect(r.s.enemies[0].slow).toBeGreaterThan(0);
  });

  it('she walks while casting, and keeps the Warrior\'s pace for damage', () => {
    const s = mage(['brute', 0, -7]);
    s.enemies[0].hp = 9999; s.enemies[0].state = 'stunned'; s.enemies[0].t = 99;
    const r = run(s, secs(3), { strike: true, move: { x: 1, z: 0 } });
    expect(r.s.player.pos.x - O.x).toBeGreaterThan(5);
    const mageDamage = r.events.filter(e => e.type === 'hit').reduce((a, e) => a + (e as { damage: number }).damage, 0);
    const w = arena(['brute', 0, -1.6]); w.enemies[0].hp = 9999; w.enemies[0].state = 'stunned'; w.enemies[0].t = 99;
    const warriorDamage = run(w, secs(3), { strike: true }).events.filter(e => e.type === 'hit').reduce((a, e) => a + (e as { damage: number }).damage, 0);
    expect(mageDamage / warriorDamage).toBeGreaterThan(0.8);
  });

  it('Blink jumps a short way the way you push, and goes on cooldown', () => {
    const s = mage();
    const r = run(s, 2, k => ({ move: { x: 1, z: 0 }, charge: k === 0 }));
    // Up to 7 m, stopping short of anything solid (camps have crates and tents round the edge).
    expect(r.s.player.pos.x - O.x).toBeGreaterThan(3);
    expect(r.s.player.pos.x - O.x).toBeLessThanOrEqual(7.01);
    expect(r.events.some(e => e.type === 'blink')).toBe(true);
    expect(r.s.player.chargeCd).toBeGreaterThan(MAGE.blink.cooldown - 0.5);
  });

  it('Fire Blast, after a parry, blows up everything round the target', () => {
    const s = mage(['minion', 0, -5], ['minion', 1, -5.5], ['minion', 6, 4]);
    s.player.overpowerT = 2;
    const r = run(s, secs(0.4), k => ({ overpower: k === 0 }));
    expect(r.events.filter(e => e.type === 'hit' && e.kind === 'blast')).toHaveLength(2);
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

  it('Block pressed just as it arrives sends it back at the archer, harder (for either class)', () => {
    for (const cls of ['warrior', 'mage'] as const) {
      const s = incoming(arena(['archer', 0, -9]), 2); s.cls = cls;
      s.enemies[0].hp = 999;
      const r = run(s, secs(1.2), k => ({ block: k >= 2 })); // it arrives about 0.1 s in
      expect(r.events.some(e => e.type === 'reflect'), cls).toBe(true);
      expect(r.events.some(e => e.type === 'hit' && e.kind === 'reflect' && e.damage === 8 * SHOT.reflectDamage), cls).toBe(true);
      expect(r.s.player.hp).toBe(100);
    }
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
