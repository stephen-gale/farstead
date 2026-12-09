import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, SLOTS, SLOT_SIZE, STRIKE, STYLE_BTN, CLUSTER } from './layout';

describe('ability layout', () => {
  it('every ability has a slot', () => {
    expect(DEFAULT_LAYOUT.filter(Boolean).sort()).toEqual(['block', 'charge', 'thunderclap']);
    expect(DEFAULT_LAYOUT).toHaveLength(SLOTS.length);
  });

  it('every slot fits in the cluster and clears Strike and its neighbours', () => {
    for (const [i, p] of SLOTS.entries()) {
      expect(p.x - SLOT_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + SLOT_SIZE / 2).toBeLessThanOrEqual(CLUSTER.w);
      expect(p.y + SLOT_SIZE / 2).toBeLessThanOrEqual(CLUSTER.h);
      expect(Math.hypot(p.x - STRIKE.x, p.y - STRIKE.y)).toBeGreaterThan(STRIKE.size / 2 + SLOT_SIZE / 2 + 8);
      for (const q of SLOTS.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(SLOT_SIZE + 8);
      expect(Math.hypot(p.x - STYLE_BTN.x, p.y - STYLE_BTN.y), 'style button').toBeGreaterThan(SLOT_SIZE / 2 + STYLE_BTN.size / 2 + 8);
    }
    expect(STYLE_BTN.x - STYLE_BTN.size / 2).toBeGreaterThanOrEqual(0);
    expect(STYLE_BTN.size).toBeGreaterThanOrEqual(44);
  });
});
