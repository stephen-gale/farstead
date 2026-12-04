import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, SLOTS, SLOT_SIZE, STRIKE, CLUSTER, assign, loadLayout } from './layout';

describe('ability layout', () => {
  it('starts with every ability in a slot and one slot free', () => {
    expect(loadLayout()).toEqual(DEFAULT_LAYOUT);
    expect(DEFAULT_LAYOUT.filter(Boolean).sort()).toEqual(['block', 'charge', 'overpower']);
  });

  it('moving an ability into a taken slot swaps the two', () => {
    expect(assign(['block', 'overpower', 'charge', null], 3, 'block')).toEqual([null, 'overpower', 'charge', 'block']);
    expect(assign(['block', 'overpower', 'charge', null], 0, 'charge')).toEqual(['charge', 'overpower', 'block', null]);
    expect(assign(['block', 'overpower', 'charge', null], 1, null)).toEqual(['block', null, 'charge', null]);
  });

  it('every slot fits in the cluster and clears Strike and its neighbours', () => {
    for (const [i, p] of SLOTS.entries()) {
      expect(p.x - SLOT_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + SLOT_SIZE / 2).toBeLessThanOrEqual(CLUSTER.w);
      expect(p.y + SLOT_SIZE / 2).toBeLessThanOrEqual(CLUSTER.h);
      expect(Math.hypot(p.x - STRIKE.x, p.y - STRIKE.y)).toBeGreaterThan(STRIKE.size / 2 + SLOT_SIZE / 2 + 8);
      for (const q of SLOTS.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(SLOT_SIZE + 8);
    }
  });
});
