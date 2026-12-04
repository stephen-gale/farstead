// docs/mechanics.md must keep up with the game: every upgrade and enemy listed, with the real numbers.
import { describe, expect, it } from 'vitest';
import { MAGE_PERKS, PERKS, PERK_IDS, XP } from './perks';
import { ENEMIES, ENEMY_NAMES, type EnemyType } from './tuning';

import guide from '../../docs/mechanics.md?raw';

const row = (name: string) => guide.split('\n').find((l: string) => l.startsWith(`| ${name} |`))?.split('|').slice(1, -1).map((c: string) => c.trim());

describe('docs/mechanics.md', () => {
  it('lists every upgrade, for both classes, with its maximum', () => {
    for (const list of [PERKS, MAGE_PERKS]) for (const id of PERK_IDS) {
      const r = row(list[id].name);
      expect(r, list[id].name).toBeDefined();
      expect(r![2]).toBe(String(list[id].max));
    }
  });

  it('lists every enemy with its health, hit, wind-up and XP', () => {
    for (const type of Object.keys(ENEMIES) as EnemyType[]) {
      const r = row(ENEMY_NAMES[type]), d = ENEMIES[type];
      expect(r, ENEMY_NAMES[type]).toBeDefined();
      expect(r!.slice(1, 5)).toEqual([String(d.hp), String(d.damage), `${d.windup} s`, String(XP[type])]);
    }
  });
});
