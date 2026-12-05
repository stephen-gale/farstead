// docs/mechanics.md must keep up with the game: every talent, shrine and enemy listed, with the real numbers.
import { describe, expect, it } from 'vitest';
import { SHRINE_NAMES, TALENTS, XP } from './talents';
import { BLUES, SLOT_NAMES, SUFFIXES, type GearSlot } from './loot';
import { ENEMIES, ENEMY_NAMES, type EnemyType } from './tuning';

import guide from '../../docs/mechanics.md?raw';

const row = (name: string) => guide.split('\n').find((l: string) => l.startsWith(`| ${name} |`))?.split('|').slice(1, -1).map((c: string) => c.trim());

describe('docs/mechanics.md', () => {
  it('lists every talent with its effect per rank and maximum', () => {
    for (const t of TALENTS) {
      const r = row(t.name);
      expect(r, t.name).toBeDefined();
      expect(r!.slice(1, 4)).toEqual([String(t.tier + 1), t.text, String(t.max)]);
    }
  });

  it('lists every shrine and suffix', () => {
    for (const s of Object.values(SHRINE_NAMES)) expect(row(s.name), s.name).toBeDefined();
    for (const s of SUFFIXES) expect(row(s.name), s.name).toBeDefined();
  });

  it('lists every blue with its slot', () => {
    for (const [run, set] of Object.entries(BLUES)) for (const [slot, b] of Object.entries(set)) {
      expect(row(b.name)?.slice(1, 3), b.name).toEqual([['', 'I', 'II', 'III', 'IV', 'V'][Number(run)], SLOT_NAMES[slot as GearSlot]]);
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
