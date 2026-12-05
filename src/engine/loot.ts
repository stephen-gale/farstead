// Gear, early-WoW style: green (uncommon) items, each with a level and a suffix that decides its stats ("of the Bear":
// Strength and Stamina), and blue (rare) items: one named piece per slot, which only the Chieftain drops (sometimes).
// Epic and legendary items and set bonuses come later.
import { rand } from './rng';
import type { Effects } from './talents';

export type GearSlot = 'weapon' | 'head' | 'chest' | 'legs' | 'hands' | 'feet';
export const GEAR_SLOTS: GearSlot[] = ['weapon', 'head', 'chest', 'hands', 'legs', 'feet'];
export const SLOT_NAMES: Record<GearSlot, string> = { weapon: 'Weapon', head: 'Head', chest: 'Chest', hands: 'Hands', legs: 'Legs', feet: 'Feet' };

export type Stat = 'str' | 'sta' | 'agi' | 'spi';
export const STAT_NAMES: Record<Stat, string> = { str: 'Strength', sta: 'Stamina', agi: 'Agility', spi: 'Spirit' };
/** What one point of each stat gives. */
export const STAT_FX: Record<Stat, Effects> = { str: { damage: 0.01 }, sta: { hp: 2 }, agi: { crit: 0.004 }, spi: { regen: 0.03 } };

/** The character's own attributes from its level (gear adds to them): a value at level 1 and a gain per level. Only
 *  what's above the level-1 value has an effect, so a new character is as before. */
export const BASE_STATS: Record<Stat, { at1: number; per: number }> = { str: { at1: 20, per: 3 }, sta: { at1: 20, per: 2 }, agi: { at1: 15, per: 1 }, spi: { at1: 15, per: 1 } };
export const baseStat = (stat: Stat, level: number) => BASE_STATS[stat].at1 + BASE_STATS[stat].per * (level - 1);
/** What the character's level adds through its attributes (the part above level 1). */
export function levelFx(level: number): Effects {
  const out: Effects = {};
  for (const k of Object.keys(BASE_STATS) as Stat[]) for (const [e, x] of Object.entries(STAT_FX[k])) {
    const key = e as keyof Effects; out[key] = (out[key] ?? 0) + (x as number) * BASE_STATS[k].per * (level - 1);
  }
  return out;
}

export type Rarity = 'green' | 'blue';
export interface Item { id: number; slot: GearSlot; name: string; level: number; stats: Partial<Record<Stat, number>>; rarity?: Rarity }
/** Rarity colours, WoW-style: green uncommon, blue rare. */
export const RARITY_COLOUR: Record<Rarity, number> = { green: 0x1eff00, blue: 0x2a8cff };

/** The blues: six named pieces per run level (one per slot), each with its own stats (weights for how its points are
 *  split) and more points than a green of the same level. Run I is the Gloomwood's edge, II its graves, III the old
 *  ruins, IV the storm, V the warlords. */
type Blue = { name: string; stats: Partial<Record<Stat, number>> };
export const BLUES: Record<number, Record<GearSlot, Blue>> = {
  1: {
    weapon: { name: 'Gloomreaver', stats: { str: 3, agi: 2 } },
    head: { name: 'Thornwarden Helm', stats: { sta: 2, str: 1, spi: 1 } },
    chest: { name: 'Oakheart Cuirass', stats: { sta: 3, str: 2 } },
    hands: { name: 'Ironbark Grips', stats: { str: 2, agi: 2 } },
    legs: { name: 'Rootbound Greaves', stats: { sta: 2, agi: 1, spi: 1 } },
    feet: { name: 'Mossrunner Boots', stats: { agi: 2, spi: 1, sta: 1 } },
  },
  2: {
    weapon: { name: 'Bonesplitter', stats: { str: 3, sta: 1, agi: 1 } },
    head: { name: 'Gravewatch Helm', stats: { sta: 2, spi: 2 } },
    chest: { name: 'Ribcage Hauberk', stats: { sta: 3, agi: 1 } },
    hands: { name: 'Marrowgrip Gauntlets', stats: { str: 3, spi: 1 } },
    legs: { name: 'Cairnstride Legguards', stats: { sta: 2, str: 2 } },
    feet: { name: 'Ashwalk Boots', stats: { agi: 3, sta: 1 } },
  },
  3: {
    weapon: { name: 'Ruinbringer', stats: { str: 4, agi: 1 } },
    head: { name: 'Crownless Visor', stats: { str: 2, agi: 2, sta: 1 } },
    chest: { name: 'Stonevein Breastplate', stats: { sta: 3, spi: 1, str: 1 } },
    hands: { name: 'Rubblefist Gauntlets', stats: { str: 2, sta: 2 } },
    legs: { name: 'Pillarstand Legplates', stats: { sta: 3, str: 1 } },
    feet: { name: 'Duskmarch Sabatons', stats: { agi: 2, sta: 2 } },
  },
  4: {
    weapon: { name: 'Stormcleaver', stats: { str: 3, agi: 3 } },
    head: { name: 'Thundercrest Helm', stats: { sta: 2, str: 2 } },
    chest: { name: 'Galeforged Plate', stats: { sta: 3, agi: 2 } },
    hands: { name: 'Squallgrip Gauntlets', stats: { agi: 3, str: 1 } },
    legs: { name: 'Tempest Greaves', stats: { sta: 2, spi: 2 } },
    feet: { name: 'Skyfall Sabatons', stats: { agi: 2, str: 1, sta: 1 } },
  },
  5: {
    weapon: { name: 'Warlord\'s Edge', stats: { str: 4, agi: 2 } },
    head: { name: 'Dread Helm', stats: { sta: 3, str: 2 } },
    chest: { name: 'Bloodoath Carapace', stats: { sta: 3, str: 2, spi: 1 } },
    hands: { name: 'Ironclaw Fists', stats: { str: 3, agi: 2 } },
    legs: { name: 'Kingslayer Legplates', stats: { sta: 3, agi: 2 } },
    feet: { name: 'Ironwake Treads', stats: { agi: 2, sta: 2, spi: 1 } },
  },
};

/** The suffixes, and the stats they split their points between. */
export const SUFFIXES: { name: string; stats: Stat[] }[] = [
  { name: 'of Strength', stats: ['str'] }, { name: 'of Stamina', stats: ['sta'] }, { name: 'of Agility', stats: ['agi'] },
  { name: 'of Spirit', stats: ['spi'] }, { name: 'of the Bear', stats: ['str', 'sta'] }, { name: 'of the Tiger', stats: ['str', 'agi'] },
  { name: 'of the Monkey', stats: ['agi', 'sta'] }, { name: 'of the Boar', stats: ['str', 'spi'] }, { name: 'of the Whale', stats: ['sta', 'spi'] },
  { name: 'of the Wolf', stats: ['agi', 'spi'] },
];

/** Base names by slot, for item levels 1–9, 10–19 and 20+. */
const BASES: Record<GearSlot, string[]> = {
  weapon: ['Chipped Sword', 'Soldier\'s Longsword', 'Runed Broadsword'],
  head: ['Padded Cap', 'Chain Coif', 'Banded Helm'],
  chest: ['Padded Vest', 'Chain Hauberk', 'Banded Breastplate'],
  hands: ['Padded Gloves', 'Chain Gloves', 'Banded Gauntlets'],
  legs: ['Padded Trousers', 'Chain Leggings', 'Banded Legplates'],
  feet: ['Padded Boots', 'Chain Boots', 'Banded Sabatons'],
};

/** Loot: how often a cleared camp drops a green, how many the Chieftain drops, and an item's stat points by level
 *  (weapons get more). */
export const LOOT = { campChance: 0.1, chieftain: 1, blueChance: 0.1, blue: 1.5, reach: 2.6, budget: (level: number) => 1 + Math.round(level * 0.6), weapon: 1.6 };

/** Roll an item (a green unless asked for a blue) on run level `run`: item levels span the six character levels that run level is meant for
 *  (run level 1: item levels 1–6, run level 2: 7–12…). Returns the item and the new seed. */
export function rollItem(seed: number, run: number, id: number, rarity: Rarity = 'green'): [Item, number] {
  let s = seed;
  const r = () => { let v: number; [v, s] = rand(s); return v; };
  const slot = GEAR_SLOTS[Math.floor(r() * GEAR_SLOTS.length)];
  const lvl = Math.min(30, 1 + 6 * (run - 1) + Math.floor(r() * 6));
  if (rarity === 'blue') {
    // A blue: its own name and stat mix, half as many points again as a green.
    const b = BLUES[Math.min(5, Math.max(1, run))][slot], total = Object.values(b.stats).reduce((a, x) => a + x, 0);
    const points = Math.round(LOOT.budget(lvl) * (slot === 'weapon' ? LOOT.weapon : 1) * LOOT.blue);
    const stats: Partial<Record<Stat, number>> = {};
    for (const [k, w] of Object.entries(b.stats) as [Stat, number][]) stats[k] = Math.max(1, Math.round(points * w / total));
    return [{ id, slot, name: b.name, level: lvl, stats, rarity: 'blue' }, s];
  }
  const suf = SUFFIXES[Math.floor(r() * SUFFIXES.length)];
  const points = Math.max(1, Math.round(LOOT.budget(lvl) * (slot === 'weapon' ? LOOT.weapon : 1)));
  const stats: Partial<Record<Stat, number>> = {};
  if (suf.stats.length === 1) stats[suf.stats[0]] = points;
  else { const a = Math.max(1, Math.round(points * (0.35 + r() * 0.3))); stats[suf.stats[0]] = a; if (points - a > 0) stats[suf.stats[1]] = points - a; }
  const base = BASES[slot][lvl < 10 ? 0 : lvl < 20 ? 1 : 2];
  return [{ id, slot, name: `${base} ${suf.name}`, level: lvl, stats }, s];
}

/** Gear's stats as effects. */
export function gearFx(items: Item[]): Effects {
  const out: Effects = {};
  for (const it of items) for (const [k, v] of Object.entries(it.stats)) for (const [e, x] of Object.entries(STAT_FX[k as Stat])) {
    const key = e as keyof Effects; out[key] = (out[key] ?? 0) + (x as number) * (v as number);
  }
  return out;
}

/** An item's stats, for showing: "+5 Strength, +3 Stamina". */
export const statLine = (it: Item) => (Object.entries(it.stats) as [Stat, number][]).map(([k, v]) => `+${v} ${STAT_NAMES[k]}`).join(', ');
/** A rough worth, for comparing items in the same slot. */
export const score = (it: Item) => Object.values(it.stats).reduce((a, b) => a + b, 0);
