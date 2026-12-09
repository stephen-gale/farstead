import { describe, expect, it } from 'vitest';
import { ARC_IDS, CLUSTER, POPUPS, SLOTS, SLOT_SIZE, STRIKE, STYLE_BTN } from './layout';
import { ABILITY_IDS } from '../engine/tuning';

describe('button layout', () => {
  it('every ability has a slot in the cluster, or pops up under the warrior', () => {
    expect(Object.keys(SLOTS).sort()).toEqual([...ARC_IDS].sort());
    expect([...ARC_IDS, ...POPUPS, 'charge'].sort()).toEqual([...ABILITY_IDS].sort()); // (Charge: the big button)
  });

  it('every button fits in the cluster and clears Strike and every other by 8 px, all at least 44 px', () => {
    const all = [...Object.values(SLOTS).map(p => ({ ...p, r: SLOT_SIZE / 2 })), { ...STYLE_BTN, r: STYLE_BTN.size / 2 }];
    all.forEach((p, i) => {
      expect(p.x - p.r).toBeGreaterThanOrEqual(0);
      expect(p.x + p.r).toBeLessThanOrEqual(CLUSTER.w);
      expect(p.y - p.r).toBeGreaterThanOrEqual(0);
      expect(p.y + p.r).toBeLessThanOrEqual(CLUSTER.h);
      expect(p.r * 2).toBeGreaterThanOrEqual(44);
      expect(Math.hypot(p.x - STRIKE.x, p.y - STRIKE.y)).toBeGreaterThanOrEqual(STRIKE.size / 2 + p.r + 8);
      for (const q of all.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(p.r + q.r + 8);
    });
  });
});
