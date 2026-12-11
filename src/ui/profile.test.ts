import { describe, expect, it } from 'vitest';
import type { Item } from '../engine/loot';
import { compare, worth } from './profile';

const ring = (level: number, stats: Item['stats']): Item => ({ id: level, kind: 'chest', name: 'Test', level, suffixes: [], stats, material: 'plate', armour: 10 });

describe('gear comparison', () => {
  it("weighs attributes by class: a Knight's Strength, an Archer's Agility", () => {
    const str = ring(10, { str: 6 }), agi = ring(10, { agi: 6 });
    expect(worth('knight', str)).toBeGreaterThan(worth('knight', agi));
    expect(worth('archer', agi)).toBeGreaterThan(worth('archer', ring(10, { str: 6 })));
    // (A Knight wearing Agility sees the same level's Strength as better, and a higher level's Agility as worse than it.)
    const p = { cls: 'knight', level: 12, worn: { chest: agi }, bag: [] } as never;
    expect(compare(p, str)).toBe('up');
    const q = { cls: 'knight', level: 12, worn: { chest: str }, bag: [] } as never;
    expect(compare(q, ring(12, { agi: 7 }))).toBe('down');
  });
});
