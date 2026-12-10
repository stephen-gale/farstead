import { describe, expect, it } from 'vitest';
import { ARC_IDS, ARCHER_ARC, ARCHER_POPUPS, CLUSTER, POPUPS, SLOTS, SLOT_SIZE, STRIKE, STYLE_BTN, fan } from './layout';
import { ABILITY_IDS, ARCHER_IDS } from '../engine/tuning';

describe('button layout', () => {
  it('however many abilities you have, they fan out evenly round 135°, inside the cluster, clear of each other', () => {
    for (const ids of [ARC_IDS, ARCHER_ARC.filter(id => id !== 'dash')]) for (let n = 1; n <= ids.length; n++) {
      const pos = Object.values(fan(ids.slice(0, n)));
      const angles = pos.map(p => (Math.atan2(p.y - STRIKE.y, p.x - STRIKE.x) * 180 / Math.PI + 360) % 360);
      expect((Math.max(...angles) + Math.min(...angles)) / 2).toBeCloseTo(135, 0);
      for (const p of pos) { expect(p.x - SLOT_SIZE / 2).toBeGreaterThanOrEqual(0); expect(p.y + SLOT_SIZE / 2).toBeLessThanOrEqual(CLUSTER.h); }
      for (let i = 1; i < pos.length; i++) expect(Math.hypot(pos[i].x - pos[i - 1].x, pos[i].y - pos[i - 1].y)).toBeGreaterThan(SLOT_SIZE + 4);
    }
  });

  it('every ability has a slot in the cluster, or pops up under the warrior', () => {
    expect(Object.keys(SLOTS).sort()).toEqual([...ARC_IDS].sort());
    expect([...ARC_IDS, ...POPUPS, 'charge'].sort()).toEqual([...ABILITY_IDS].sort()); // (Charge: the big button)
    expect([...ARCHER_ARC, ...ARCHER_POPUPS, 'arcane'].sort()).toEqual([...ARCHER_IDS].sort()); // (the Archer's: Arcane Shot)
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
