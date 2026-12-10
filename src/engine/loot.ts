// Gear: all plate (he's a warrior). A new class of gear every five levels (Recruit's, Iron, Steel, Knight's, Reinforced,
// Champion's), each with its own look: six armour pieces and the weapons. An item's class gives its base (armour for
// armour and shields, a damage rating for weapons); its suffix ("of the Bear") gives attributes (Strength, Stamina,
// Agility, Spirit). Greens (uncommon) have one suffix; blues (rare) two different ones and a name of their own. One
// suffix pool for everything.
import { rand } from './rng';
import type { Effects } from './talents';

// ── Slots ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** What an item is: an armour piece, a one-handed weapon (main or off hand), a shield or a two-handed weapon. */
export type ItemKind = 'head' | 'shoulders' | 'chest' | 'hands' | 'legs' | 'feet' | 'one' | 'shield' | 'two';
/** Where it's worn: the six armour slots, and the weapon slots of the three fighting styles (sword and shield: main
 *  hand + shield; two-handed; dual wield: main hand + off hand). */
export type GearSlot = 'head' | 'shoulders' | 'chest' | 'hands' | 'legs' | 'feet' | 'main' | 'off' | 'shield' | 'two';
export const ARMOUR_SLOTS: GearSlot[] = ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet'];
export const WEAPON_SLOTS: GearSlot[] = ['main', 'off', 'shield', 'two'];
export const GEAR_SLOTS: GearSlot[] = [...ARMOUR_SLOTS, ...WEAPON_SLOTS];
export const SLOT_NAMES: Record<GearSlot, string> = {
  head: 'Helm', shoulders: 'Shoulders', chest: 'Chest', hands: 'Gloves', legs: 'Leggings', feet: 'Boots',
  main: 'Main hand', off: 'Off hand', shield: 'Shield', two: 'Two hand',
};
export const KIND_NAMES: Record<ItemKind, string> = {
  head: 'Helm', shoulders: 'Shoulders', chest: 'Chest', hands: 'Gloves', legs: 'Leggings', feet: 'Boots',
  one: 'One-handed', shield: 'Shield', two: 'Two-handed',
};
/** The slots an item can go in (a one-handed weapon in either hand). */
export const slotsFor = (k: ItemKind): GearSlot[] => (k === 'one' ? ['main', 'off'] : [k]);

/** The fighting styles, by the weapons worn: sword and shield, two-handed, dual wield. */
export type Style = 'shield' | 'two' | 'dual';
export const STYLES: Style[] = ['shield', 'two', 'dual'];
export const STYLE_NAMES: Record<Style, string> = { shield: 'Weapon and shield', two: 'Two-handed', dual: 'Dual wield' };
/** Weapon types: swords, axes and maces come one- or two-handed; spears (polearms) only two-handed. */
export type WeaponType = 'sword' | 'axe' | 'mace' | 'spear';
export const ONE_TYPES: WeaponType[] = ['sword', 'axe', 'mace'];
export const TWO_TYPES: WeaponType[] = ['sword', 'axe', 'mace', 'spear'];

// ── Stats ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The attributes: the character's own from his level, and gear's from its suffixes. */
export type Stat = 'str' | 'sta' | 'agi' | 'spi';
export const STAT_NAMES: Record<Stat, string> = { str: 'Strength', sta: 'Stamina', agi: 'Agility', spi: 'Spirit' };
/** What one point of each attribute gives. */
export const STAT_FX: Record<Stat, Effects> = { str: { damage: 0.01, parry: 0.0005 }, sta: { hp: 2 }, agi: { crit: 0.004, dodge: 0.001 }, spi: { regen: 0.03 } };
/** The character's own attributes from its level: a value at level 1 and a gain per level. Only what's above the
 *  level-1 value has an effect. */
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

/** How an attribute reads on an item: "+5 Strength". */
export const statText = (k: Stat, points: number) => `+${points} ${STAT_NAMES[k]}`;

/** The suffixes, and the attributes each splits its points between (shared by armour and weapons). */
export const SUFFIXES: { name: string; stats: Stat[] }[] = [
  { name: 'of Strength', stats: ['str'] }, { name: 'of Stamina', stats: ['sta'] }, { name: 'of Agility', stats: ['agi'] },
  { name: 'of Spirit', stats: ['spi'] }, { name: 'of the Bear', stats: ['str', 'sta'] }, { name: 'of the Tiger', stats: ['str', 'agi'] },
  { name: 'of the Monkey', stats: ['agi', 'sta'] }, { name: 'of the Boar', stats: ['str', 'spi'] }, { name: 'of the Whale', stats: ['sta', 'spi'] },
  { name: 'of the Wolf', stats: ['agi', 'spi'] },
];

// ── Classes (every five levels) ───────────────────────────────────────────────────────────────────────────────────
export const BRACKETS = ['Recruit\'s', 'Iron', 'Steel', 'Knight\'s', 'Reinforced', 'Champion\'s'];
/** Which class an item level belongs to: 1–5 Recruit's, 6–10 Iron … 26–30 Champion's. */
export const bracketOf = (level: number) => Math.max(0, Math.min(BRACKETS.length - 1, Math.floor((level - 1) / 5)));
/** Base names. */
const NOUNS: Record<Exclude<ItemKind, 'one' | 'two'>, string> = { head: 'Helm', shoulders: 'Pauldrons', chest: 'Breastplate', hands: 'Gauntlets', legs: 'Legplates', feet: 'Sabatons', shield: 'Shield' };
const ONE_NOUNS: Record<WeaponType, string> = { sword: 'Sword', axe: 'Axe', mace: 'Mace', spear: 'Spear' };
const TWO_NOUNS: Record<WeaponType, string> = { sword: 'Greatsword', axe: 'Greataxe', mace: 'Maul', spear: 'Spear' };
export const baseName = (kind: ItemKind, level: number, weapon?: WeaponType) =>
  `${BRACKETS[bracketOf(level)]} ${kind === 'one' ? ONE_NOUNS[weapon!] : kind === 'two' ? TWO_NOUNS[weapon!] : NOUNS[kind]}`;

/** A blue's name: its own, from the class's word and a word for the piece ("Gravewatch Helm", "Bonesplitter"). */
const ROOTS = [
  ['Gloom', 'Thorn', 'Moss', 'Oak', 'Bramble', 'Fern'],
  ['Grave', 'Bone', 'Marrow', 'Cairn', 'Ash', 'Dusk'],
  ['Stone', 'Ruin', 'Crown', 'Rubble', 'Pillar', 'Flint'],
  ['Storm', 'Thunder', 'Gale', 'Squall', 'Tempest', 'Sky'],
  ['Frost', 'Dread', 'Blood', 'Wraith', 'Grim', 'Night'],
  ['Dawn', 'Sun', 'King', 'Glory', 'Oath', 'Star'],
];
const TAILS = ['warden', 'heart', 'bound', 'watch', 'guard', 'crest', 'forged', 'vein', 'wake', 'born'];
const BLUE_NOUNS: Record<Exclude<ItemKind, 'one' | 'two'>, string[]> = {
  head: ['Helm', 'Visor', 'Greathelm'], shoulders: ['Pauldrons', 'Mantle', 'Spaulders'], chest: ['Cuirass', 'Breastplate', 'Carapace'],
  hands: ['Gauntlets', 'Grips', 'Fists'], legs: ['Greaves', 'Legguards', 'Legplates'], feet: ['Sabatons', 'Treads', 'Stompers'], shield: ['Aegis', 'Bulwark', 'Ward'],
};
const WEAPON_TAILS: Record<WeaponType, string[]> = {
  sword: ['reaver', 'fang', 'edge', 'brand'], axe: ['splitter', 'cleaver', 'bite', 'hewer'],
  mace: ['breaker', 'crusher', 'smasher', 'fall'], spear: ['piercer', 'lance', 'spire', 'thorn'],
};

// ── Bases ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Gear grows ×1.5 every six item levels, like the character's power and the mobs' health. */
export const levelScale = (level: number) => Math.pow(1.5, (level - 1) / 6);
/** Base armour: a piece's share of a set (the chest most), × 8 × the level's scale. A shield counts only in the sword
 *  and shield style. */
export const ARMOUR_SHARE: Partial<Record<ItemKind, number>> = { chest: 1, legs: 0.8, head: 0.6, shoulders: 0.6, hands: 0.5, feet: 0.5, shield: 1.2 };
export const ARMOUR_BASE = 8;
export const armourFor = (kind: ItemKind, level: number) => Math.round((ARMOUR_SHARE[kind] ?? 0) * ARMOUR_BASE * levelScale(level));
/** A weapon's damage rating (what the item shows): 10 × the level's scale. */
export const ratingFor = (level: number) => Math.round(10 * levelScale(level));

/** Loot: how often a cleared camp drops an item, quests' rewards, blues' chance and points, and an item's stat points
 *  by level. Weapons carry more (the active style's weapons add up to 2.6 items' worth whichever style). */
export const LOOT = {
  campChance: 0.1, quest: 1, blueChance: 0.1, blue: 1.5, reach: 2.6, rewardAfter: 1.6, // rewardAfter: s till a quest's reward comes to you
  budget: (level: number) => 1 + Math.round(level * 0.6),
  weight: { one: 1.3, shield: 1.3, two: 2.6 } as Partial<Record<ItemKind, number>>,
};
/** How often each kind drops. */
const DROPS: [ItemKind, number][] = [['head', 1], ['shoulders', 1], ['chest', 1], ['hands', 1], ['legs', 1], ['feet', 1], ['one', 1.3], ['shield', 0.7], ['two', 1]];

export type Rarity = 'poor' | 'green' | 'blue';
export interface Item {
  id: number; kind: ItemKind; name: string; level: number; rarity?: Rarity;
  weapon?: WeaponType; // weapons: sword, axe, mace or spear
  armour?: number; // armour pieces and shields: base armour
  damage?: number; // weapons: damage rating
  suffixes: string[]; // one (green) or two (blue)
  stats: Partial<Record<Stat, number>>; // attribute points, from the suffixes
}
/** Rarity colours, WoW-style: green uncommon, blue rare. */
export const RARITY_COLOUR: Record<Rarity, number> = { poor: 0x9d9d9d, green: 0x1eff00, blue: 0x2a8cff };
/** What a new character starts with: a poor (grey) sword and shield, nothing else. */
export const starterGear = (): Partial<Record<GearSlot, Item>> => ({
  main: { id: 1, kind: 'one', name: 'Worn Shortsword', level: 1, rarity: 'poor', weapon: 'sword', damage: ratingFor(1), suffixes: [], stats: {} },
  shield: { id: 2, kind: 'shield', name: 'Battered Buckler', level: 1, rarity: 'poor', armour: Math.round(armourFor('shield', 1) * 0.6), suffixes: [], stats: {} },
});

/** Roll an item (a green unless asked for a blue) on run level `run`: item levels span the six character levels that
 *  run level is meant for (run level 1: item levels 1–6, run level 2: 7–12…). Returns the item and the new seed. */
/** `charLevel`: two-handed weapons only drop once you can use them (two-handed is learned at level 10). */
export function rollItem(seed: number, run: number, id: number, rarity: Rarity = 'green', charLevel = 99): [Item, number] {
  let s = seed;
  const r = () => { let v: number; [v, s] = rand(s); return v; };
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const drops = DROPS.filter(([k]) => k !== 'two' || charLevel >= STYLE_LEVEL.two);
  let w = r() * drops.reduce((a, [, x]) => a + x, 0), kind: ItemKind = 'head';
  for (const [k, x] of drops) { if ((w -= x) < 0) { kind = k; break; } }
  const level = Math.min(30, Math.max(1, 6 * (run - 1)) + Math.floor(r() * 6)); // (from the run level's lowest: RUN.level)
  const weapon = kind === 'one' ? pick(ONE_TYPES) : kind === 'two' ? pick(TWO_TYPES) : undefined;
  const points = Math.max(1, Math.round(LOOT.budget(level) * (LOOT.weight[kind] ?? 1) * (rarity === 'blue' ? LOOT.blue : 1)));
  // The suffixes: one, or two different ones, each with an even share of the points, split between its attributes
  // (35–65% to the first).
  const sufs = [pick(SUFFIXES)];
  if (rarity === 'blue') { let b = pick(SUFFIXES); while (b === sufs[0]) b = pick(SUFFIXES); sufs.push(b); }
  const stats: Partial<Record<Stat, number>> = {};
  sufs.forEach((suf, i) => {
    const share = rarity === 'blue' ? (i === 0 ? Math.ceil(points / 2) : Math.floor(points / 2)) : points;
    if (suf.stats.length === 1) { stats[suf.stats[0]] = (stats[suf.stats[0]] ?? 0) + share; return; }
    const a = Math.min(share, Math.max(1, Math.round(share * (0.35 + r() * 0.3))));
    stats[suf.stats[0]] = (stats[suf.stats[0]] ?? 0) + a;
    if (share - a > 0) stats[suf.stats[1]] = (stats[suf.stats[1]] ?? 0) + share - a;
  });
  const b = bracketOf(level);
  const name = rarity === 'blue'
    ? weapon ? `${pick(ROOTS[b])}${pick(WEAPON_TAILS[weapon])}` : `${pick(ROOTS[b])}${pick(TAILS)} ${pick(BLUE_NOUNS[kind as keyof typeof BLUE_NOUNS])}`
    : `${baseName(kind, level, weapon)} ${sufs[0].name}`;
  const item: Item = { id, kind, name, level, suffixes: sufs.map(x => x.name), stats };
  if (rarity === 'blue') item.rarity = 'blue';
  if (weapon) { item.weapon = weapon; item.damage = ratingFor(level); }
  if (ARMOUR_SHARE[kind]) item.armour = armourFor(kind, level);
  return [item, s];
}

/** An item's attributes (and base armour) as effects. */
export function itemFx(it: Item): Effects {
  const out: Effects = {};
  const add = (e: Effects, n: number) => { for (const [k, x] of Object.entries(e)) out[k as keyof Effects] = (out[k as keyof Effects] ?? 0) + (x as number) * n; };
  for (const [k, v] of Object.entries(it.stats)) add(STAT_FX[k as Stat] ?? {}, v as number);
  if (it.armour) add({ armour: 1 }, it.armour);
  return out;
}
const sum = (fxs: Effects[]) => { const out: Effects = {}; for (const e of fxs) for (const [k, x] of Object.entries(e)) out[k as keyof Effects] = (out[k as keyof Effects] ?? 0) + (x as number); return out; };

/** What a style fights with: its weapons' stats, the weapon type that sets the swings, and the damage rating (both
 *  weapons' average when dual wielding). With no weapon in the main hand he uses his own sword (a Recruit's Sword's
 *  rating at level 1) and his own shield. */
export interface StyleKit { fx: Effects; weapon: WeaponType; rating: number; off?: WeaponType; block?: number }
/** Everything worn, as the run needs it: the armour's effects and each available style. */
export interface Kit { armour: Effects; styles: Partial<Record<Style, StyleKit>> }
export const OWN_RATING = ratingFor(1);
/** A shield's chance to block: 10%, +1% for each class above Recruit's (his own shield counts as Recruit's). */
export const SHIELD_BLOCK = { base: 0.1, per: 0.01 };
export function kitOf(worn: Partial<Record<GearSlot, Item>>): Kit {
  const armour = sum(ARMOUR_SLOTS.map(s => worn[s]).filter((x): x is Item => !!x).map(itemFx));
  const main = worn.main, off = worn.off, shield = worn.shield, two = worn.two;
  const styles: Kit['styles'] = {
    shield: { fx: sum([main, shield].filter((x): x is Item => !!x).map(itemFx)), weapon: main?.weapon ?? 'sword', rating: main?.damage ?? OWN_RATING, block: SHIELD_BLOCK.base + SHIELD_BLOCK.per * (shield ? bracketOf(shield.level) : 0) },
  };
  if (two) styles.two = { fx: itemFx(two), weapon: two.weapon ?? 'sword', rating: two.damage ?? OWN_RATING };
  if (off) styles.dual = { fx: sum([main, off].filter((x): x is Item => !!x).map(itemFx)), weapon: main?.weapon ?? 'sword', off: off.weapon ?? 'sword', rating: Math.round(((main?.damage ?? OWN_RATING) + (off.damage ?? OWN_RATING)) / 2) };
  return { armour, styles };
}
/** The effects of what's worn in a style. */
export const gearFxOf = (kit: Kit, style: Style): Effects => sum([kit.armour, kit.styles[style]?.fx ?? kit.styles.shield!.fx]);
/** The styles you can switch between, in order (sword and shield always; two-handed from level 10, dual wield from 18). */
export const stylesOf = (kit: Kit, level = 99): Style[] => STYLES.filter(s => kit.styles[s] && level >= STYLE_LEVEL[s]);
const STYLE_LEVEL: Record<Style, number> = { shield: 1, two: 10, dual: 16 }; // (as in tuning.ts)

/** An item's attributes, for showing: "+5 Strength, +3 Stamina". */
export const statLine = (it: Item) => (Object.entries(it.stats) as [Stat, number][]).map(([k, v]) => statText(k, v)).join(', ');
/** Its base line: "48 Armour" or "Damage 14". */
export const baseLine = (it: Item) => (it.damage ? `Damage ${it.damage}` : it.armour ? `${it.armour} Armour` : '');
/** A rough worth, for comparing items in the same slot. */
export const score = (it: Item) => Object.values(it.stats).reduce((a, b) => a + b, 0) + (it.armour ?? 0) / 3 + (it.damage ?? 0) / 2;

/** Items saved before plate (a single weapon slot), or with this morning's direct stats: the same item in today's
 *  terms: its slot (the old weapon slot is the main hand), item level and points, as attributes (Damage → Strength,
 *  Health → Stamina, Crit → Agility, Regen → Spirit; armour, damage reduction and block → Stamina, attack speed and crit
 *  damage → Agility, stagger → Strength), with its class's base armour or damage. */
const BACK: Record<string, Stat> = { str: 'str', sta: 'sta', agi: 'agi', spi: 'spi', damage: 'str', hp: 'sta', crit: 'agi', regen: 'spi', armour: 'sta', resist: 'sta', block: 'sta', haste: 'agi', critDmg: 'agi', stagger: 'str' };
export function upgradeItem(old: Record<string, unknown>): Item | null {
  if (typeof old !== 'object' || !old || typeof old.level !== 'number' || typeof old.name !== 'string') return null;
  const stats: Partial<Record<Stat, number>> = {};
  for (const [k, v] of Object.entries((old.stats ?? {}) as Record<string, number>)) if (BACK[k]) stats[BACK[k]] = (stats[BACK[k]] ?? 0) + v;
  if (old.kind) return { ...(old as unknown as Item), stats };
  const slotMap: Record<string, ItemKind> = { weapon: 'one', head: 'head', chest: 'chest', hands: 'hands', legs: 'legs', feet: 'feet' };
  const kind = slotMap[old.slot as string];
  if (!kind) return null;
  const level = old.level;
  const it: Item = { id: old.id as number, kind, name: old.name, level, suffixes: [], stats };
  if (old.rarity === 'blue') it.rarity = 'blue';
  if (kind === 'one') { it.weapon = /axe|splitter|cleaver/i.test(old.name) ? 'axe' : /hammer|bringer/i.test(old.name) ? 'mace' : 'sword'; it.damage = ratingFor(level); }
  if (ARMOUR_SHARE[kind]) it.armour = armourFor(kind, level);
  return it;
}
