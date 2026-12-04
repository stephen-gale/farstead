import { describe, expect, it } from 'vitest';
import { newGame, respawn, step, threat } from './sim';
import { zone } from './world';
import { BLOCK, CHARGE, COMBO, ENEMIES, OVERPOWER, TICK, type EnemyType } from './tuning';
import type { Enemy, GameEvent, Input, State } from './types';

const idle: Input = { move: { x: 0, z: 0 }, strike: false, block: false, charge: false, overpower: false };

/** A fight in the middle of a cleared camp's clearing (open ground), with the given enemies placed exactly relative
 *  to the warrior, already risen and chasing. Every camp is cleared, so nothing else wakes. */
const O = { x: 8, z: 26 };
function arena(...placed: [EnemyType, number, number][]): State {
  const s = newGame(1);
  for (const c of s.camps) { c.status = 'cleared'; c.timer = 999; }
  s.player.pos = { ...O }; s.player.facing = Math.PI;
  s.enemies = placed.map(([type, x, z], k): Enemy => ({ id: k + 1, type, camp: 3, home: { x: O.x + x, z: O.z + z }, pos: { x: O.x + x, z: O.z + z }, knock: { x: 0, z: 0 }, facing: 0, hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp, state: 'chase', t: 0, cd: 99, token: false, orbit: 1 }));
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
    expect(s.player.pos).toEqual(zone(3).start);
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

  it('dying sends you back to the start at full health; awake camps fall asleep, cleared ones stay cleared', () => {
    const s = arena(['brute', 0, -1.5]);
    s.camps[2].status = 'awake'; s.camps[0].status = 'cleared';
    s.player.hp = 0;
    const dead = run(s, 1);
    expect(dead.events.some(e => e.type === 'die')).toBe(true);
    const back = respawn(dead.s);
    expect(back.player.hp).toBe(100);
    expect(back.player.pos).toEqual(zone(1).start);
    expect(back.camps[2].status).toBe('dormant');
    expect(back.camps[0].status).toBe('cleared');
    expect(back.enemies.filter(e => e.camp === 3)).toHaveLength(0);
  });

  it('the sim is deterministic for a seed', () => {
    const a = run(newGame(42), 600, k => ({ move: { x: 0.2, z: -1 }, strike: k % 40 < 5 })).s;
    const b = run(newGame(42), 600, k => ({ move: { x: 0.2, z: -1 }, strike: k % 40 < 5 })).s;
    expect(a).toEqual(b);
  });
});
