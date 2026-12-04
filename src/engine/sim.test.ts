import { describe, expect, it } from 'vitest';
import { enterRoom, newGame, step, threat } from './sim';
import { BLOCK, CHARGE, COMBO, ENEMIES, OVERPOWER, TICK, type EnemyType } from './tuning';
import type { Enemy, GameEvent, Input, State } from './types';

const idle: Input = { move: { x: 0, z: 0 }, strike: false, block: false, charge: false, overpower: false };

/** A room with the given enemies placed exactly, already risen. */
function arena(...placed: [EnemyType, number, number][]): State {
  const s = newGame(1);
  s.player.pos = { x: 0, z: 0 }; s.player.facing = Math.PI;
  s.enemies = placed.map(([type, x, z], k): Enemy => ({ id: k + 1, type, pos: { x, z }, knock: { x: 0, z: 0 }, facing: 0, hp: ENEMIES[type].hp, maxHp: ENEMIES[type].hp, state: 'chase', t: 0, cd: 99, token: false, orbit: 1 }));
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
    expect(after.player.pos).toEqual({ x: 0, z: 0 });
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
    expect(after.player.pos.z).toBeLessThan(-1);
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
    expect(after.player.pos.z).toBeLessThan(-4.5);
    expect(after.player.chargeCd).toBeGreaterThan(CHARGE.cooldown - 1);
    expect(run(after, 5, k => ({ charge: k === 0 })).events.some(x => x.type === 'charge')).toBe(false);
  });

  it('only three enemies attack at once; the rest wait their turn', () => {
    const s = arena(['goblin', 0, -3], ['goblin', 1, -3], ['goblin', -1, -3], ['goblin', 2, -3], ['goblin', -2, -3]);
    expect(run(s, 30).s.enemies.filter(e => e.token)).toHaveLength(3);
  });

  it('clearing a room opens the door, and walking through it exits', () => {
    const s = arena(['goblin', 0, -1.2]);
    s.enemies[0].hp = 1;
    const cleared = run(s, secs(0.4), { strike: true });
    expect(cleared.events.some(x => x.type === 'clear')).toBe(true);
    const out = run(cleared.s, secs(3), { move: { x: 0, z: -1 } });
    expect(out.events.some(x => x.type === 'exit')).toBe(true);
  });

  it('each room spawns its enemies away from the player, rising before they fight', () => {
    const r = enterRoom(newGame(5), 2);
    expect(r.state.enemies.map(e => e.type).sort()).toEqual(['brute', 'minion', 'minion']);
    for (const e of r.state.enemies) {
      expect(e.state).toBe('spawn');
      expect(Math.hypot(e.pos.x - r.state.player.pos.x, e.pos.z - r.state.player.pos.z)).toBeGreaterThan(4);
    }
  });

  it('the bot-free sim is deterministic for a seed', () => {
    const a = run(newGame(42), 300, k => ({ block: k % 50 < 10 })).s;
    const b = run(newGame(42), 300, k => ({ block: k % 50 < 10 })).s;
    expect(a).toEqual(b);
  });
});
