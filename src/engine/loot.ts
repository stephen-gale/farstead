// Gear, for the two classes: the Knight wears plate, the Archer leather (each can find the other's, but can't wear it).
// A new class of gear every five levels (plate: Recruit's, Iron, Steel, Knight's, Reinforced, Champion's; leather:
// Scout's, Hide, Tanned, Ranger's, Hardened, Stalker's), each with its own look: six armour pieces and the weapons. An item's class gives its base (armour for
// armour and shields, a damage rating for weapons); its suffix ("of the Bear") gives attributes (Strength, Stamina,
// Agility, Spirit). Greens (uncommon) have one suffix; blues (rare) two different ones and a name of their own. One
// suffix pool for everything.
import { rand } from './rng';
import type { Effects } from './talents';

// ── Slots ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** What an item is: an armour piece, a one-handed weapon (main or off hand), a shield or a two-handed weapon. */
export type ItemKind = 'head' | 'shoulders' | 'chest' | 'hands' | 'legs' | 'feet' | 'one' | 'shield' | 'two' | 'ranged' | 'quiver';
/** Where it's worn: the six armour slots, and the weapon slots of the three fighting styles (sword and shield: main
 *  hand + shield; two-handed; dual wield: main hand + off hand). */
export type GearSlot = 'head' | 'shoulders' | 'chest' | 'hands' | 'legs' | 'feet' | 'main' | 'off' | 'shield' | 'two' | 'ranged' | 'quiver';
export const ARMOUR_SLOTS: GearSlot[] = ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet'];
export const WEAPON_SLOTS: GearSlot[] = ['main', 'off', 'shield', 'two', 'ranged', 'quiver'];
export const GEAR_SLOTS: GearSlot[] = [...ARMOUR_SLOTS, ...WEAPON_SLOTS];
export const SLOT_NAMES: Record<GearSlot, string> = {
  head: 'Helm', shoulders: 'Shoulders', chest: 'Chest', hands: 'Gloves', legs: 'Leggings', feet: 'Boots',
  main: 'Main hand', off: 'Off hand', shield: 'Shield', two: 'Two hand', ranged: 'Ranged', quiver: 'Quiver',
};
export const KIND_NAMES: Record<ItemKind, string> = {
  head: 'Helm', shoulders: 'Shoulders', chest: 'Chest', hands: 'Gloves', legs: 'Leggings', feet: 'Boots',
  one: 'One-handed', shield: 'Shield', two: 'Two-handed', ranged: 'Ranged', quiver: 'Quiver',
};
/** The slots an item can go in (a one-handed weapon in either hand). */
export const slotsFor = (k: ItemKind): GearSlot[] => (k === 'one' ? ['main', 'off'] : [k]);

/** The fighting styles, by the weapons worn: sword and shield, two-handed, dual wield. */
export type Style = 'shield' | 'two' | 'dual';
export const STYLES: Style[] = ['shield', 'two', 'dual'];
export const STYLE_NAMES: Record<Style, string> = { shield: 'Weapon and shield', two: 'Two-handed', dual: 'Dual wield' };
/** Weapon types: swords, axes and maces come one- or two-handed; spears (polearms) only two-handed (all the Knight's);
 *  bows and crossbows are ranged (the Archer's). */
export type WeaponType = 'sword' | 'axe' | 'mace' | 'spear' | 'bow' | 'crossbow';
export const ONE_TYPES: WeaponType[] = ['sword', 'axe', 'mace'];
export const TWO_TYPES: WeaponType[] = ['sword', 'axe', 'mace', 'spear'];
export const RANGED_TYPES: WeaponType[] = ['bow', 'crossbow'];

// ── Classes ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The two classes: the Knight (plate, Strength) and the Archer (leather, Agility). */
export type ClassId = 'knight' | 'archer';
export const CLASSES: ClassId[] = ['knight', 'archer'];
export const CLASS_NAMES: Record<ClassId, string> = { knight: 'Knight', archer: 'Archer' };
/** Armour types: plate for the Knight, leather for the Archer. */
export type ArmourType = 'plate' | 'leather';
export const ARMOUR_OF: Record<ClassId, ArmourType> = { knight: 'plate', archer: 'leather' };
/** What each class can use: its armour, its weapon types, shields and two-handers (the Knight), the ranged slot and a
 *  quiver (the Archer: no melee weapons at all). */
export const CLASS_GEAR: Record<ClassId, { kinds: ItemKind[]; weapons: WeaponType[] }> = {
  knight: { kinds: ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet', 'one', 'shield', 'two'], weapons: ['sword', 'axe', 'mace', 'spear'] },
  archer: { kinds: ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet', 'ranged', 'quiver'], weapons: ['bow', 'crossbow'] },
};
/** An item's armour type (armour pieces only; items from before leather are plate). */
export const armourType = (it: Item): ArmourType | undefined => (ARMOUR_KINDS.includes(it.kind) ? it.material ?? 'plate' : undefined);
const ARMOUR_KINDS: ItemKind[] = ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet'];
/** The Archer's quiver slot opens at level 16 (as the Knight's off hand); none drop before. */
export const QUIVER_LEVEL = 16;
/** Whether a class can wear or wield an item (at a level: a quiver from QUIVER_LEVEL). */
export function usable(cls: ClassId, it: Item, level = 99): boolean {
  if (it.kind === 'quiver' && level < QUIVER_LEVEL) return false;
  const g = CLASS_GEAR[cls];
  if (!g.kinds.includes(it.kind)) return false;
  if (it.weapon && !g.weapons.includes(it.weapon)) return false;
  const a = armourType(it);
  return !a || a === ARMOUR_OF[cls];
}
/** Why a class can't use an item, for its card: "Knight only". */
export const onlyFor = (it: Item): ClassId | null => CLASSES.filter(c => usable(c, it)).length === 1 ? CLASSES.find(c => usable(c, it))! : null;

// ── Stats ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The attributes: the character's own from his level, and gear's from its suffixes. */
export type Stat = 'str' | 'sta' | 'agi' | 'spi';
export const STAT_NAMES: Record<Stat, string> = { str: 'Strength', sta: 'Stamina', agi: 'Agility', spi: 'Spirit' };
/** What one point of each attribute gives, by class: each class's main attribute (the Knight's Strength, the Archer's
 *  Agility) gives 1% damage; the other one far less (a Knight's Agility half the crit, an Archer's Strength a fifth of
 *  the damage). Stamina and Spirit are the same for both. */
export const CLASS_STAT_FX: Record<ClassId, Record<Stat, Effects>> = {
  knight: { str: { damage: 0.01, parry: 0.0005 }, sta: { hp: 2 }, agi: { crit: 0.002, dodge: 0.001 }, spi: { regen: 0.03 } },
  archer: { str: { damage: 0.002 }, sta: { hp: 2 }, agi: { damage: 0.01, crit: 0.0015, dodge: 0.0008 }, spi: { regen: 0.03 } },
};
/** The Knight's (kept as the default). */
export const STAT_FX = CLASS_STAT_FX.knight;
/** Each class's main attribute (the one that grows fastest and gives the damage). */
export const PRIMARY: Record<ClassId, Stat> = { knight: 'str', archer: 'agi' };
/** The character's own attributes from its level, by class: a value at level 1 and a gain per level. Only what's above
 *  the level-1 value has an effect. The main attribute grows by 3 a level, the other one by 1. */
export const CLASS_BASE_STATS: Record<ClassId, Record<Stat, { at1: number; per: number }>> = {
  knight: { str: { at1: 20, per: 3 }, sta: { at1: 20, per: 2 }, agi: { at1: 15, per: 1 }, spi: { at1: 15, per: 1 } },
  archer: { str: { at1: 15, per: 1 }, sta: { at1: 20, per: 2 }, agi: { at1: 20, per: 3 }, spi: { at1: 15, per: 1 } },
};
export const BASE_STATS = CLASS_BASE_STATS.knight;
export const baseStat = (stat: Stat, level: number, cls: ClassId = 'knight') => CLASS_BASE_STATS[cls][stat].at1 + CLASS_BASE_STATS[cls][stat].per * (level - 1);
/** What the character's level adds through its attributes (the part above level 1). */
export function levelFx(level: number, cls: ClassId = 'knight'): Effects {
  const out: Effects = {}, base = CLASS_BASE_STATS[cls], fx = CLASS_STAT_FX[cls];
  for (const k of Object.keys(base) as Stat[]) for (const [e, x] of Object.entries(fx[k])) {
    const key = e as keyof Effects; out[key] = (out[key] ?? 0) + (x as number) * base[k].per * (level - 1);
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

// ── Gear classes (every five levels) ──────────────────────────────────────────────────────────────────────────────
export const BRACKETS = ['Recruit\'s', 'Iron', 'Steel', 'Knight\'s', 'Reinforced', 'Champion\'s'];
/** Leather's, and the Archer's weapons'. */
export const LEATHER_BRACKETS = ['Scout\'s', 'Hide', 'Tanned', 'Ranger\'s', 'Hardened', 'Stalker\'s'];
/** Which class an item level belongs to: 1–5 Recruit's, 6–10 Iron … 26–30 Champion's. */
export const bracketOf = (level: number) => Math.max(0, Math.min(BRACKETS.length - 1, Math.floor((level - 1) / 5)));
/** Base names. */
type ArmourKind = Exclude<ItemKind, 'one' | 'two' | 'ranged' | 'quiver'>;
const NOUNS: Record<ArmourKind, string> = { head: 'Helm', shoulders: 'Pauldrons', chest: 'Breastplate', hands: 'Gauntlets', legs: 'Legplates', feet: 'Sabatons', shield: 'Shield' };
const LEATHER_NOUNS: Record<ArmourKind, string> = { head: 'Hood', shoulders: 'Shoulderpads', chest: 'Jerkin', hands: 'Gloves', legs: 'Breeches', feet: 'Boots', shield: 'Shield' };
const ONE_NOUNS: Partial<Record<WeaponType, string>> = { sword: 'Sword', axe: 'Axe', mace: 'Mace', spear: 'Spear', bow: 'Bow', crossbow: 'Crossbow' };
const TWO_NOUNS: Partial<Record<WeaponType, string>> = { sword: 'Greatsword', axe: 'Greataxe', mace: 'Maul', spear: 'Spear' };
/** Is it the Archer's (named by leather's classes): leather, bows and crossbows. */
const leathery = (weapon?: WeaponType, material?: ArmourType) => material === 'leather' || weapon === 'bow' || weapon === 'crossbow';
export const baseName = (kind: ItemKind, level: number, weapon?: WeaponType, material?: ArmourType) =>
  `${(leathery(weapon, material) || kind === 'quiver' ? LEATHER_BRACKETS : BRACKETS)[bracketOf(level)]} ${kind === 'quiver' ? 'Quiver' : kind === 'one' || kind === 'ranged' ? ONE_NOUNS[weapon!] : kind === 'two' ? TWO_NOUNS[weapon!] : (material === 'leather' ? LEATHER_NOUNS : NOUNS)[kind]}`;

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
const BLUE_NOUNS: Record<ArmourKind, string[]> = {
  head: ['Helm', 'Visor', 'Greathelm'], shoulders: ['Pauldrons', 'Mantle', 'Spaulders'], chest: ['Cuirass', 'Breastplate', 'Carapace'],
  hands: ['Gauntlets', 'Grips', 'Fists'], legs: ['Greaves', 'Legguards', 'Legplates'], feet: ['Sabatons', 'Treads', 'Stompers'], shield: ['Aegis', 'Bulwark', 'Ward'],
};
const BLUE_LEATHER: Record<ArmourKind, string[]> = {
  head: ['Hood', 'Cowl', 'Mask'], shoulders: ['Shoulderpads', 'Mantle', 'Spaulders'], chest: ['Jerkin', 'Tunic', 'Vest'],
  hands: ['Gloves', 'Grips', 'Handwraps'], legs: ['Breeches', 'Leggings', 'Trousers'], feet: ['Boots', 'Treads', 'Footpads'], shield: ['Ward'],
};
const WEAPON_TAILS: Record<WeaponType, string[]> = {
  sword: ['reaver', 'fang', 'edge', 'brand'], axe: ['splitter', 'cleaver', 'bite', 'hewer'],
  mace: ['breaker', 'crusher', 'smasher', 'fall'], spear: ['piercer', 'lance', 'spire', 'thorn'],
  bow: ['string', 'flight', 'song', 'reach'], crossbow: ['bolt', 'quarrel', 'striker', 'shot'],
};

// ── Bases ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Gear grows ×1.5 every six item levels, like the character's power and the mobs' health. */
export const levelScale = (level: number) => Math.pow(1.5, (level - 1) / 6);
/** Base armour: a piece's share of a set (the chest most), × 8 × the level's scale. A shield counts only in the sword
 *  and shield style. */
export const ARMOUR_SHARE: Partial<Record<ItemKind, number>> = { chest: 1, legs: 0.8, head: 0.6, shoulders: 0.6, hands: 0.5, feet: 0.5, shield: 1.2 };
export const ARMOUR_BASE = 8;
/** Leather gives this much of plate's armour (the Archer fights more from range). */
export const LEATHER_ARMOUR = 0.6;
export const armourFor = (kind: ItemKind, level: number, material: ArmourType = 'plate') => Math.round((ARMOUR_SHARE[kind] ?? 0) * ARMOUR_BASE * levelScale(level) * (material === 'leather' ? LEATHER_ARMOUR : 1));
/** A weapon's damage rating (what the item shows): 10 × the level's scale. */
export const ratingFor = (level: number) => Math.round(10 * levelScale(level));

/** Loot: how often a cleared camp drops an item, quests' rewards, blues' chance and points, and an item's stat points
 *  by level. Weapons carry more (the active style's weapons add up to 2.6 items' worth whichever style). */
export const LOOT = {
  campChance: 0.1, quest: 1, blueChance: 0.1, blue: 1.5, reach: 2.6, rewardAfter: 1.6, // rewardAfter: s till a quest's reward comes to you
  budget: (level: number) => 1 + Math.round(level * 0.6),
  weight: { one: 1.3, shield: 1.3, two: 2.6, ranged: 1.3, quiver: 0.5 } as Partial<Record<ItemKind, number>>, // (a quiver: half an item's points)
  /** The share of drops made for your own class (armour of your type, your weapons); the rest are the other class's. */
  own: 0.75,
};
/** How often each kind drops, by class (each class's own kinds). */
const DROPS: Record<ClassId, [ItemKind, number][]> = {
  knight: [['head', 1], ['shoulders', 1], ['chest', 1], ['hands', 1], ['legs', 1], ['feet', 1], ['one', 1.3], ['shield', 0.7], ['two', 1]],
  archer: [['head', 1], ['shoulders', 1], ['chest', 1], ['hands', 1], ['legs', 1], ['feet', 1], ['ranged', 1.8], ['quiver', 1]],
};

export type Rarity = 'poor' | 'green' | 'blue';
export interface Item {
  id: number; kind: ItemKind; name: string; level: number; rarity?: Rarity;
  weapon?: WeaponType; // weapons: sword, axe, mace, spear, bow or crossbow
  material?: ArmourType; // armour pieces: plate (the default: items from before leather) or leather
  armour?: number; // armour pieces and shields: base armour
  damage?: number; // weapons: damage rating
  suffixes: string[]; // one (green) or two (blue)
  stats: Partial<Record<Stat, number>>; // attribute points, from the suffixes
}
/** Rarity colours, WoW-style: green uncommon, blue rare. */
export const RARITY_COLOUR: Record<Rarity, number> = { poor: 0x9d9d9d, green: 0x1eff00, blue: 0x2a8cff };
/** What a new character starts with: a poor (grey) sword and shield (the Knight) or bow (the Archer). */
export const starterGear = (cls: ClassId = 'knight'): Partial<Record<GearSlot, Item>> => cls === 'archer' ? {
  ranged: { id: 2, kind: 'ranged', name: 'Warped Shortbow', level: 1, rarity: 'poor', weapon: 'bow', damage: ratingFor(1), suffixes: [], stats: {} },
} : {
  main: { id: 1, kind: 'one', name: 'Worn Shortsword', level: 1, rarity: 'poor', weapon: 'sword', damage: ratingFor(1), suffixes: [], stats: {} },
  shield: { id: 2, kind: 'shield', name: 'Battered Buckler', level: 1, rarity: 'poor', armour: Math.round(armourFor('shield', 1) * 0.6), suffixes: [], stats: {} },
};

/** Roll an item (a green unless asked for a blue) on run level `run`: item levels span the six character levels that
 *  run level is meant for (run level 1: item levels 1–6, run level 2: 7–12…). Returns the item and the new seed. */
/** `charLevel`: two-handed weapons only drop once you can use them (two-handed is learned at level 10). `cls`: whose
 *  run it is: most drops (LOOT.own) are made for that class, the rest for the other (findable, but not wearable). */
export function rollItem(seed: number, run: number, id: number, rarity: Rarity = 'green', charLevel = 99, cls: ClassId = 'knight'): [Item, number] {
  let s = seed;
  const r = () => { let v: number; [v, s] = rand(s); return v; };
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const forCls: ClassId = cls === 'knight' ? (r() < LOOT.own ? 'knight' : 'archer') : (r() < LOOT.own ? 'archer' : 'knight');
  const drops = DROPS[forCls].filter(([k]) => (k !== 'two' || charLevel >= STYLE_LEVEL.two) && (k !== 'quiver' || charLevel >= QUIVER_LEVEL));
  let w = r() * drops.reduce((a, [, x]) => a + x, 0), kind: ItemKind = 'head';
  for (const [k, x] of drops) { if ((w -= x) < 0) { kind = k; break; } }
  const level = Math.min(30, Math.max(1, 6 * (run - 1)) + Math.floor(r() * 6)); // (from the run level's lowest: RUN.level)
  const mine = (xs: WeaponType[]) => xs.filter(x => CLASS_GEAR[forCls].weapons.includes(x));
  const weapon = kind === 'one' ? pick(mine(ONE_TYPES)) : kind === 'two' ? pick(TWO_TYPES) : kind === 'ranged' ? pick(RANGED_TYPES) : undefined;
  const material: ArmourType | undefined = ARMOUR_KINDS.includes(kind) ? ARMOUR_OF[forCls] : undefined;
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
    ? weapon ? `${pick(ROOTS[b])}${pick(WEAPON_TAILS[weapon])}` : kind === 'quiver' ? `${pick(ROOTS[b])}${pick(['fletch', 'flight', 'feather', 'shaft'])} Quiver` : `${pick(ROOTS[b])}${pick(TAILS)} ${pick((material === 'leather' ? BLUE_LEATHER : BLUE_NOUNS)[kind as ArmourKind])}`
    : `${baseName(kind, level, weapon, material)} ${sufs[0].name}`;
  const item: Item = { id, kind, name, level, suffixes: sufs.map(x => x.name), stats };
  if (rarity === 'blue') item.rarity = 'blue';
  if (weapon) { item.weapon = weapon; item.damage = ratingFor(level); }
  if (material === 'leather') item.material = 'leather';
  if (ARMOUR_SHARE[kind]) item.armour = armourFor(kind, level, material);
  return [item, s];
}

/** An item's attributes (and base armour) as effects, for a class (what each attribute gives depends on it). */
export function itemFx(it: Item, cls: ClassId = 'knight'): Effects {
  const out: Effects = {};
  const add = (e: Effects, n: number) => { for (const [k, x] of Object.entries(e)) out[k as keyof Effects] = (out[k as keyof Effects] ?? 0) + (x as number) * n; };
  for (const [k, v] of Object.entries(it.stats)) add(CLASS_STAT_FX[cls][k as Stat] ?? {}, v as number);
  if (it.armour) add({ armour: 1 }, it.armour);
  return out;
}
const sum = (fxs: Effects[]) => { const out: Effects = {}; for (const e of fxs) for (const [k, x] of Object.entries(e)) out[k as keyof Effects] = (out[k as keyof Effects] ?? 0) + (x as number); return out; };

/** What a style fights with: its weapons' stats, the weapon type that sets the swings, and the damage rating (both
 *  weapons' average when dual wielding). With no weapon in the main hand he uses his own sword (a Recruit's Sword's
 *  rating at level 1) and his own shield. */
export interface StyleKit { fx: Effects; weapon: WeaponType; rating: number; off?: WeaponType; block?: number }
/** The Archer's ranged weapon: its type (bow or crossbow) and damage rating. */
export interface RangedKit { weapon: WeaponType; rating: number }
/** Everything worn, as the run needs it: the class, the armour's effects (and the ranged weapon's attributes, worn in
 *  every style), each available style, and the ranged weapon. */
export interface Kit { cls?: ClassId; armour: Effects; styles: Partial<Record<Style, StyleKit>>; ranged?: RangedKit }
export const OWN_RATING = ratingFor(1);
/** A shield's chance to block: 10%, +1% for each class above Recruit's (his own shield counts as Recruit's). */
export const SHIELD_BLOCK = { base: 0.1, per: 0.01 };
/** Only what the class can use counts (anything else worn, from an old save, is ignored). */
export function kitOf(worn: Partial<Record<GearSlot, Item>>, cls: ClassId = 'knight', level = 99): Kit {
  const ok = (it: Item | undefined) => (it && usable(cls, it) ? it : undefined), fx = (it: Item) => itemFx(it, cls);
  const ranged = ok(worn.ranged);
  const armour = sum([...ARMOUR_SLOTS.map(s => ok(worn[s])), ranged, worn.quiver && usable(cls, worn.quiver, level) ? worn.quiver : undefined].filter((x): x is Item => !!x).map(fx)); // (her bow and quiver: worn in every style)
  if (cls === 'archer') {
    // The Archer: one style (no melee weapons), her bow (or crossbow) its weapon.
    const r: RangedKit = { weapon: ranged?.weapon ?? 'bow', rating: ranged?.damage ?? OWN_RATING };
    return { cls, armour, styles: { shield: { fx: {}, weapon: r.weapon, rating: r.rating, block: 0 } }, ranged: r };
  }
  const main = ok(worn.main), off = ok(worn.off), shield = ok(worn.shield), two = ok(worn.two);
  const own: WeaponType = 'sword';
  const styles: Kit['styles'] = {
    shield: { fx: sum([main, shield].filter((x): x is Item => !!x).map(fx)), weapon: main?.weapon ?? own, rating: main?.damage ?? OWN_RATING, block: SHIELD_BLOCK.base + SHIELD_BLOCK.per * (shield ? bracketOf(shield.level) : 0) },
  };
  if (two) styles.two = { fx: fx(two), weapon: two.weapon ?? 'sword', rating: two.damage ?? OWN_RATING };
  if (off) styles.dual = { fx: sum([main, off].filter((x): x is Item => !!x).map(fx)), weapon: main?.weapon ?? own, off: off.weapon ?? own, rating: Math.round(((main?.damage ?? OWN_RATING) + (off.damage ?? OWN_RATING)) / 2) };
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
