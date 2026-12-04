// A run's progression: XP from kills, levels, and an upgrade picked from three at every level-up (Archero-style;
// they stack). Also the rift: kills fill a bar until the Chieftain rises; killing him gives a pile of XP and the bar
// starts again for a tougher one. All numbers here; the effects are read through the helpers below.
import { BLOCK, CHARGE, COMBO, MAGE, OVERPOWER, PLAYER, type ClassId, type EnemyType, type Swing } from './tuning';
import type { State } from './types';

export type PerkId = 'might' | 'fury' | 'vigour' | 'leech' | 'cleave' | 'ram' | 'bulwark' | 'execute' | 'swift' | 'crit' | 'thorns' | 'mend';

export const PERKS: Record<PerkId, { name: string; text: string; max: number }> = {
  might: { name: 'Might', text: '+20% damage', max: 5 },
  fury: { name: 'Fury', text: '+15% attack speed', max: 4 },
  vigour: { name: 'Vigour', text: '+25 max health', max: 5 },
  leech: { name: 'Bloodthirst', text: 'Heal 2 per hit', max: 3 },
  cleave: { name: 'Cleave', text: 'Wider, longer swings', max: 3 },
  ram: { name: 'Battering Ram', text: 'Charge: faster, harder', max: 3 },
  bulwark: { name: 'Bulwark', text: 'Easier parries, sturdier block', max: 3 },
  execute: { name: 'Executioner', text: 'Overpower: +50% damage', max: 3 },
  swift: { name: 'Swiftness', text: '+12% move speed', max: 3 },
  crit: { name: 'Keen Edge', text: '+12% chance to crit', max: 4 },
  thorns: { name: 'Spiked Shield', text: 'Blocked hits hurt back', max: 3 },
  mend: { name: 'Second Wind', text: 'Heal sooner and faster', max: 3 },
};
export const PERK_IDS = Object.keys(PERKS) as PerkId[];

/** The Mage gets the same twelve upgrades with their own names (and Cleave, Battering Ram and Executioner become
 *  spell upgrades). */
export const MAGE_PERKS: Record<PerkId, { name: string; text: string; max: number }> = {
  might: { name: 'Arcane Power', text: '+20% spell damage', max: 5 },
  fury: { name: 'Quickening', text: '+15% cast speed', max: 4 },
  vigour: { name: 'Fortitude', text: '+25 max health', max: 5 },
  leech: { name: 'Siphon', text: 'Heal 2 per hit', max: 3 },
  cleave: { name: 'Piercing Ice', text: 'Frost Bolt passes through one more', max: 3 },
  ram: { name: 'Shimmer', text: 'Blink: shorter cooldown, freezes foes', max: 3 },
  bulwark: { name: 'Ward', text: 'Easier parries, sturdier shield', max: 3 },
  execute: { name: 'Inferno', text: 'Fire Blast: +50% damage', max: 3 },
  swift: { name: 'Swiftness', text: '+12% move speed', max: 3 },
  crit: { name: 'Shatter', text: '+12% chance to crit', max: 4 },
  thorns: { name: 'Arcane Backlash', text: 'Shielded hits hurt back', max: 3 },
  mend: { name: 'Second Wind', text: 'Heal sooner and faster', max: 3 },
};
export const perkInfo = (cls: ClassId, id: PerkId) => (cls === 'mage' ? MAGE_PERKS : PERKS)[id];

/** XP for each kill, and how much a level takes. */
export const XP: Record<EnemyType, number> = { goblin: 10, minion: 15, brute: 40, chieftain: 300, archer: 15, skelmage: 20 };
export const xpToNext = (level: number) => 80 + 60 * (level - 1);

/** The rift: kills needed for the first Chieftain, and how many more each time after. */
export const RIFT = { first: 40, more: 20, bossScale: 0.3 };

const n = (s: State, id: PerkId) => s.perks[id] ?? 0;

/** Every effect, in one place. */
export const mods = (s: State) => ({
  damage: 1 + 0.2 * n(s, 'might'),
  speed: 1 + 0.15 * n(s, 'fury'),
  maxHp: PLAYER.hp + 25 * n(s, 'vigour'),
  leech: 2 * n(s, 'leech'),
  arc: 1 + 0.25 * n(s, 'cleave'), reach: 0.3 * n(s, 'cleave'),
  chargeCd: CHARGE.cooldown * Math.pow(0.8, n(s, 'ram')), chargeDamage: CHARGE.damage * (1 + 0.5 * n(s, 'ram')),
  parryWindow: BLOCK.parryWindow + 0.08 * n(s, 'bulwark'), blockReduce: Math.min(0.95, BLOCK.reduce + 0.05 * n(s, 'bulwark')),
  overpower: OVERPOWER.damage * (1 + 0.5 * n(s, 'execute')),
  move: 1 + 0.12 * n(s, 'swift'),
  crit: 0.12 * n(s, 'crit'),
  thorns: 12 * n(s, 'thorns'),
  regenAfter: Math.max(1.5, PLAYER.regenAfter - 1.2 * n(s, 'mend')), regen: PLAYER.regen * (1 + 0.5 * n(s, 'mend')),
  // The Mage's versions.
  pierce: n(s, 'cleave'),
  blinkCd: MAGE.blink.cooldown * Math.pow(0.8, n(s, 'ram')), freeze: n(s, 'ram') > 0 ? MAGE.blink.freeze * n(s, 'ram') : 0,
  blast: MAGE.blast.damage * (1 + 0.5 * n(s, 'execute')),
  /** The cooldown on the Charge slot, whichever class. */
  slotCd: s.cls === 'mage' ? MAGE.blink.cooldown * Math.pow(0.8, n(s, 'ram')) : CHARGE.cooldown * Math.pow(0.8, n(s, 'ram')),
});

/** One swing of the combo with Fury and Cleave applied (the view uses the same numbers to time the animation). */
export function swingFor(s: State, step: number): Swing {
  const sw = COMBO[step], m = mods(s);
  return { ...sw, windup: sw.windup / m.speed, active: sw.active / m.speed, recover: sw.recover / m.speed,
    damage: sw.damage * m.damage, arc: sw.arc * m.arc, range: sw.range + m.reach };
}
