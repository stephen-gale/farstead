// Progression that lasts, early-WoW style: the character's level and XP are kept between runs (XP is never wasted),
// every level past the first gives a talent point, and talents are what change the abilities. Gear (green items, see
// loot.ts) adds stats. Each run also has a quest (its items summon the Chieftain, whose death completes the run)
// and shrines (walk up to one for a buff that lasts a number of kills). All numbers here; their effects are read through mods() below.
import { BLOCK, CHARGE, DEFENCE, MOUNT, OVERPOWER, PLAYER, RAGE, STYLE_BLOCK, STYLE_CHARGE, STYLE_OVERPOWER, THUNDERCLAP, TYPE_CHARGE, TYPE_OVERPOWER, WHIRLWIND, comboFor, type EnemyType, type Ground, type RageAbility, type Swing } from './tuning';
import type { State } from './types';
import { BASE_STATS, OWN_RATING, STAT_FX, levelFx, levelScale, ratingFor, type Kit, type Style } from './loot';

/** Everything that can change how the character plays, in plain units. Talents set them, and so do gear's stats. */
export interface Effects {
  damage?: number; // +fraction to everything you deal
  haste?: number; // +fraction attack speed
  hp?: number; // +max health
  crit?: number; // chance to crit (double damage)
  critDamage?: number; // +fraction on top of a crit's double
  leech?: number; // health back per hit
  move?: number; // +fraction move speed
  regen?: number; // health comes back this much faster (and a little sooner)
  chargeCd?: number; // −fraction Charge cooldown
  chargeDamage?: number; // +fraction Charge damage
  parry?: number; // +seconds on the parry window
  block?: number; // +fraction of a hit blocked (to 95%)
  overpower?: number; // +fraction Overpower damage
  thorns?: number; // damage back when you block a hit
  cleave?: number; // per rank: Strike hits one more enemy (and from the first rank swings wider and further)
  shock?: number; // per rank: Charge stuns everything near where you land for this many seconds
  sweep?: number; // 1: Overpower hits everything around you
  whirlwind?: number; // 1: the Whirlwind rage ability
  riding?: number; // 1: the horse
  rageGain?: number; // +fraction rage from everything
  rageCost?: number; // rage abilities cost this much less
  rageMax?: number; // more rage you can hold
  rageDamage?: number; // +fraction damage while you have at least half your rage
  rageHeal?: number; // a rage ability heals this fraction of max health
  rampage?: number; // 1: a rage ability that hits three or more enemies gives some rage back
  armour?: number; // gear: armour (cuts hits, by the attacker's level)
  resist?: number; // gear: fraction off every hit (up to half)
  stagger?: number; // gear: chance a hit staggers what it hits
}
export type Effect = keyof Effects;

export interface Talent {
  id: string; name: string; text: string; max: number;
  tier: number; col: number; // its row (0 at the top) and column: 0 offence, 1 defence and health, 2 movement and the rest
  fx: Effects; // per rank
  level?: number; // a new ability (one rank): only from this character level
  req?: string; // needs every rank of this talent first
}

/** The Warrior's talent tree: rows of three, a choice of how to play (hit harder, last longer, get about faster). A row
 *  opens once ROW_POINTS per row above it are spent in the rows above. New abilities are one-rank talents that wait for
 *  a level too (Whirlwind 10, Riding 20); everything else can be bought up to a few ranks. Some need every rank of one
 *  above. */
export const TALENTS: Talent[] = [
  { id: 'cruelty', name: 'Cruelty', text: '+2% chance to crit', max: 5, tier: 0, col: 0, fx: { crit: 0.02 } },
  { id: 'toughness', name: 'Toughness', text: '+8 max health', max: 5, tier: 0, col: 1, fx: { hp: 8 } },
  { id: 'fleet', name: 'Fleet Foot', text: '+3% move speed', max: 5, tier: 0, col: 2, fx: { move: 0.03 } },
  { id: 'flurry', name: 'Flurry', text: '+4% attack speed', max: 5, tier: 1, col: 0, fx: { haste: 0.04 } },
  { id: 'shieldMastery', name: 'Shield Mastery', text: 'Parry window +0.03 s, block 3% more', max: 5, tier: 1, col: 1, fx: { parry: 0.03, block: 0.03 } },
  { id: 'whirlwind', name: 'Whirlwind', text: 'Spend rage to spin, hitting everything around you three times', max: 1, tier: 1, col: 2, fx: { whirlwind: 1 }, level: 10 },
  { id: 'cleave', name: 'Cleave', text: 'Strike hits one more enemy, and swings wider', max: 4, tier: 2, col: 0, fx: { cleave: 1 } },
  { id: 'bloodCraze', name: 'Blood Craze', text: 'Heal 1 per hit', max: 5, tier: 2, col: 1, fx: { leech: 1 } },
  { id: 'impCharge', name: 'Improved Charge', text: 'Charge cooldown 8% shorter', max: 5, tier: 2, col: 2, fx: { chargeCd: 0.08 } },
  { id: 'impale', name: 'Impale', text: 'Crits deal +20% more', max: 5, tier: 3, col: 0, fx: { critDamage: 0.2 }, req: 'cruelty' },
  { id: 'shockwave', name: 'Shockwave', text: 'Charge stuns everything near where you land for 0.5 s', max: 3, tier: 3, col: 1, fx: { shock: 0.5 } },
  { id: 'riding', name: 'Riding', text: 'Run for 3 s to mount a horse: 60% faster', max: 1, tier: 3, col: 2, fx: { riding: 1 }, level: 20 },
  { id: 'battleFury', name: 'Battle Fury', text: '+5% damage while at half rage or more', max: 3, tier: 4, col: 0, fx: { rageDamage: 0.05 } },
  { id: 'fervour', name: 'Fervour', text: 'Rage abilities heal 5% of max health', max: 3, tier: 4, col: 1, fx: { rageHeal: 0.05 } },
  { id: 'momentum', name: 'Momentum', text: 'Charge deals +12% more', max: 5, tier: 4, col: 2, fx: { chargeDamage: 0.12 }, req: 'impCharge' },
  { id: 'executioner', name: 'Executioner', text: '+4% damage', max: 5, tier: 5, col: 0, fx: { damage: 0.04 } },
  { id: 'unbreakable', name: 'Unbreakable', text: '+10 max health, block 3% more', max: 5, tier: 5, col: 1, fx: { hp: 10, block: 0.03 } },
  { id: 'sweep', name: 'Sweeping Strikes', text: 'Overpower hits everything around you, +10% damage', max: 3, tier: 5, col: 2, fx: { sweep: 1, overpower: 0.1 } },
];
/** Points that must be spent in the rows above to open each row (per row above). */
export const ROW_POINTS = 5;
export type Talents = Record<string, number>;

export const talent = (id: string) => TALENTS.find(t => t.id === id);
/** A talent point at every level up (the first at level 2; 29 at level 30). */
export const pointsAt = (level: number) => Math.max(0, level - 1);
export const spent = (t: Talents) => Object.values(t).reduce((a, b) => a + b, 0);
const spentAbove = (t: Talents, tier: number) => TALENTS.filter(x => x.tier < tier).reduce((a, x) => a + (t[x.id] ?? 0), 0);
/** Points a row needs spent in the rows above: ROW_POINTS per row above. */
export const rowGate = (tier: number): number => tier * ROW_POINTS;
/** Whether a row is open: enough points spent in the rows above. */
export const tierOpen = (t: Talents, tier: number) => spentAbove(t, tier) >= rowGate(tier);
/** Why a talent can't be learned yet (or null if it can, points aside). */
export function talentLock(t: Talents, id: string, level = 99): string | null {
  const d = talent(id);
  if (!d) return 'unknown';
  if (spentAbove(t, d.tier) < rowGate(d.tier)) return `Needs ${rowGate(d.tier)} points above`;
  if (d.req && (t[d.req] ?? 0) < talent(d.req)!.max) return `Needs ${talent(d.req)!.max} in ${talent(d.req)!.name}`;
  if (d.level && level < d.level) return `Level ${d.level}`;
  return null;
}
/** Whether one more point can go into a talent. */
export const canLearn = (t: Talents, level: number, id: string) => {
  const d = talent(id);
  return !!d && (t[id] ?? 0) < d.max && spent(t) < pointsAt(level) && !talentLock(t, id, level);
};

/** Keep only the ranks that are allowed, in tree order (a save from an older version, or too few points). */
export function validTalents(t: Talents | undefined, level: number): Talents {
  const out: Talents = {};
  for (const d of [...TALENTS].sort((a, b) => a.tier - b.tier || (a.req ? 1 : 0) - (b.req ? 1 : 0))) for (let r = 0; r < (t?.[d.id] ?? 0); r++) if (canLearn(out, level, d.id)) out[d.id] = (out[d.id] ?? 0) + 1;
  return out;
}

/** Add effects together. */
export function addFx(...all: Effects[]): Effects {
  const out: Effects = {};
  for (const fx of all) for (const [k, v] of Object.entries(fx)) out[k as Effect] = (out[k as Effect] ?? 0) + (v as number);
  return out;
}
export const talentFx = (t: Talents): Effects =>
  addFx(...Object.entries(t).map(([id, r]) => { const d = talent(id); return d ? Object.fromEntries(Object.entries(d.fx).map(([k, v]) => [k, v * r])) : {}; }));

/** What the character brings into a run: level, XP, talents and gear's effects. */
export interface Build { level: number; xp: number; runLevel?: number; rageAbility?: RageAbility; talents?: Talents; kit?: Kit; style?: Style }

/** XP for each kill, and how much each character level takes. */
export const XP: Record<EnemyType, number> = { goblin: 2, minion: 2, brute: 5, chieftain: 60, archer: 2, skelmage: 3, guard: 10, wolf: 2, hobgoblin: 5, rat: 1, spider: 4, wasp: 2, snake: 4, frog: 1, zombie: 3, bandit: 2, prickling: 1, thornhulk: 5, snowling: 1, icewolf: 2, raider: 2, yeti: 5, sporeking: 60, lich: 60, bogtyrant: 60, sandreaver: 60, rimefiend: 60 }; // (little: the quest gives most of a run's XP)
export const MAX_LEVEL = 30;
/** A grind between levels: a pair of quests (one of each) at the run level meant for you gives about 580 XP on Run I
 *  (260 + 200, the Chieftain 60, the kills the rest), so a level takes about one and a half pairs up to level 11 (the amount needed grows at the
 *  same pace as the run levels' XP bonus, ×1.6 every 6 levels), and steadily more after (+12% more a level). */
/** XP from one level to the next. The first few come quickly (a few camps to level 2, the first quest to about 4), so
 *  your first talents and the feel of levelling come early; from level 6 it's the grind. */
export const EARLY_XP = [40, 120, 250, 450, 650];
export const xpToNext = (level: number) => EARLY_XP[level - 1] ?? Math.round(860 * Math.pow(RUN.xp, (level - 1) / 6) * (1 + 0.12 * Math.max(0, level - 11)) / 10) * 10;
/** Each level past the first also raises the character's attributes (BASE_STATS in loot.ts: +3 Strength, +2 Stamina,
 *  +1 Agility, +1 Spirit), which is +3% damage, +4 health, +0.4% crit and 3% faster health back. */

/** Run levels: pick one on the home screen. Each is a band of mob levels starting at `RUN.level(N)` (so much harder
 *  than the last, with more XP and better greens), and opens once your character reaches that level. */
export const RUN = { max: 5, hp: 1.5, damage: 1.35, xp: 1.6, level: (n: number) => 1 + 6 * (n - 1) };
export const runScale = (n: number) => ({ hp: Math.pow(RUN.hp, n - 1), damage: Math.pow(RUN.damage, n - 1), xp: Math.pow(RUN.xp, n - 1) });

/** Mob levels, as in WoW. A run level's mobs span its band of levels: from the run level's own (1, 7, 13, 19, 25) for
 *  camps near the start up to 4 above for the toughest (heavies one more, within the band); the Chieftain's guards are
 *  the band's top and he's one above it. A mob's health, damage and XP grow with its level (×1.5, ×1.35 and ×1.6 every
 *  six levels, the same as from one run level to the next), and the gap between its level and yours colours its level
 *  and changes the fight both ways, by `step` a level (each way capped):
 *  grey (10+ below: no contest, no XP), green (3–9 below: easy), white (within 2), red (3–9 above: hard),
 *  skull (10+ above: certain death). */
export const MOB = { band: 4, step: 1.12, dealt: [0.25, 3] as const, taken: [0.25, 4] as const, grey: -10, green: -3, red: 3, skull: 10, xpDown: 0.12, xpUp: 0.05, xpMin: 0.1, xpMax: 1.3, greyQuest: 0.05 };
export type Con = 'grey' | 'green' | 'white' | 'red' | 'skull';
export const con = (mob: number, me: number): Con => {
  const d = mob - me;
  return d <= MOB.grey ? 'grey' : d <= MOB.green ? 'green' : d < MOB.red ? 'white' : d < MOB.skull ? 'red' : 'skull';
};
const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
/** What your hits do to a mob of `mob` level (×), and what its hits do to you (×). */
export const dealtBy = (mob: number, me: number) => clamp(Math.pow(MOB.step, me - mob), MOB.dealt);
export const takenFrom = (mob: number, me: number) => clamp(Math.pow(MOB.step, mob - me), MOB.taken);
export const mobScale = (level: number) => ({ hp: Math.pow(RUN.hp, (level - 1) / 6), damage: Math.pow(RUN.damage, (level - 1) / 6), xp: Math.pow(RUN.xp, (level - 1) / 6) });
/** XP for a kill (or quest) of `mob` level: falling away fast below you (−12% a level, to a tenth) so lower runs
 *  aren't worth farming, a little more above (+5% a level, to ×1.3), none for grey (a grey quest a twentieth). */
export const xpFor = (mob: number, me: number, quest = false) => {
  const d = mob - me;
  if (con(mob, me) === 'grey') return quest ? MOB.greyQuest : 0;
  return d < 0 ? Math.max(MOB.xpMin, 1 + MOB.xpDown * d) : Math.min(MOB.xpMax, 1 + MOB.xpUp * d);
};
/** A camp's mobs' level on run level `run` (heavies a level up), and the Chieftain's and his guards'. */
export const campLevel = (run: number, tier: number, heavy = false) => RUN.level(run) + Math.min(MOB.band, Math.round(tier * MOB.band / 3) + (heavy ? 1 : 0));
export const bossLevel = (run: number, guard = false) => RUN.level(run) + MOB.band + (guard ? 0 : 1);
/** A quest's level: the middle of its run level's band. */
export const questLevel = (run: number) => RUN.level(run) + MOB.band / 2;
/** Whether run level `n` is open for a character of `level`: each opens at its level (7, 13, 19, 25), nothing else. */
export const runOpen = (n: number, level: number) => n >= 1 && n <= RUN.max && level >= RUN.level(n);

/** Quests: each run starts with one, to collect so many of something from one kind of mob (each kill of that kind has
 *  `chance` to give one). Finishing it gives a chunk of XP (`QUEST.xp`, × the run level's XP) and the Chieftain rises
 *  where you are; killing him completes the run. A run's quest is picked from those the map has enough mobs for. */
/** Quests, one after another for as long as the run goes on (a new one is taken up as soon as one's done), picked at
 *  random from those the map has enough of the right mobs for (never the same twice running). A **collect** quest asks
 *  for so many of something from one kind of mob (each kill has `chance` to give one); a **Chieftain** quest asks you
 *  to slay so many of one kind of mob, then he rises, and defeating him finishes it. Each finished quest gives its XP
 *  (× the run level's XP) and a reward item (a blue `LOOT.blueChance` of the time). */
export type QuestId = 'bones' | 'ears' | 'pelts' | 'tusks' | 'tails' | 'silk' | 'stingers' | 'fangs' | 'hearts' | 'scarves' | 'spines' | 'furs' | 'axes' | 'chiefRaiders' | 'chiefSnakes' | 'chiefBandits' | 'chiefGoblins' | 'chiefWolves' | 'chiefDead' | 'chiefHobs'
  | 'bossForest' | 'bossCave' | 'bossCrypt' | 'bossSwamp' | 'bossDesert' | 'bossSnow';
export interface QuestDef {
  id: QuestId; kind: 'collect' | 'slay' | 'boss'; name: string;
  item: string; items: string; // what's collected (collect) or what the count says (slay: "Goblins slain"; boss: his name)
  ground?: Ground; // a boss quest: whose ground he waits on (in his lair: the forest's ruins, or the far room of an area)
  need: number; chance: number; from: EnemyType[]; xp: number;
}
const SKELETONS: EnemyType[] = ['minion', 'archer', 'skelmage', 'brute'];
export const QUESTS: QuestDef[] = [
  { id: 'bones', kind: 'collect', name: 'Rattling Bones', item: 'Skeleton bone', items: 'Skeleton bones', need: 10, chance: 0.65, from: SKELETONS, xp: 260 },
  { id: 'ears', kind: 'collect', name: 'Goblin Trophies', item: 'Goblin ear', items: 'Goblin ears', need: 12, chance: 0.45, from: ['goblin'], xp: 260 },
  { id: 'pelts', kind: 'collect', name: 'Grey Pelts', item: 'Wolf pelt', items: 'Wolf pelts', need: 8, chance: 0.5, from: ['wolf'], xp: 260 },
  { id: 'tails', kind: 'collect', name: 'Rat Tails', item: 'Rat tail', items: 'Rat tails', need: 10, chance: 0.65, from: ['rat'], xp: 260 },
  { id: 'silk', kind: 'collect', name: 'Spider Silk', item: 'Silk gland', items: 'Silk glands', need: 5, chance: 0.7, from: ['spider'], xp: 260 },
  { id: 'stingers', kind: 'collect', name: 'Wasp Stingers', item: 'Stinger', items: 'Stingers', need: 10, chance: 0.6, from: ['wasp'], xp: 260 },
  { id: 'fangs', kind: 'collect', name: 'Venom Fangs', item: 'Snake fang', items: 'Snake fangs', need: 6, chance: 0.6, from: ['snake'], xp: 260 },
  { id: 'hearts', kind: 'collect', name: 'Rotting Hearts', item: 'Rotting heart', items: 'Rotting hearts', need: 8, chance: 0.6, from: ['zombie'], xp: 260 },
  { id: 'scarves', kind: 'collect', name: 'Bandit Colours', item: 'Bandit scarf', items: 'Bandit scarves', need: 10, chance: 0.55, from: ['bandit'], xp: 260 },
  { id: 'spines', kind: 'collect', name: 'Cactus Spines', item: 'Spine', items: 'Spines', need: 10, chance: 0.65, from: ['prickling'], xp: 260 },
  { id: 'furs', kind: 'collect', name: 'Yeti Furs', item: 'Yeti fur', items: 'Yeti furs', need: 6, chance: 0.6, from: ['yeti'], xp: 260 },
  { id: 'axes', kind: 'collect', name: 'Raider Axes', item: 'Raider axe', items: 'Raider axes', need: 10, chance: 0.55, from: ['raider'], xp: 260 },
  { id: 'tusks', kind: 'collect', name: 'Hobgoblin Tusks', item: 'Hobgoblin tusk', items: 'Hobgoblin tusks', need: 3, chance: 0.6, from: ['hobgoblin'], xp: 260 },
  { id: 'chiefGoblins', kind: 'slay', name: 'Thin the Rabble', item: 'Goblin slain', items: 'Goblins slain', need: 15, chance: 1, from: ['goblin'], xp: 200 },
  { id: 'chiefWolves', kind: 'slay', name: 'Wolves at the Door', item: 'Wolf slain', items: 'Wolves slain', need: 10, chance: 1, from: ['wolf'], xp: 200 },
  { id: 'chiefDead', kind: 'slay', name: 'Lay Them to Rest', item: 'Skeleton slain', items: 'Skeletons slain', need: 12, chance: 1, from: SKELETONS, xp: 200 },
  { id: 'chiefSnakes', kind: 'slay', name: 'Cold Blood', item: 'Snake slain', items: 'Snakes slain', need: 8, chance: 1, from: ['snake'], xp: 200 },
  { id: 'chiefBandits', kind: 'slay', name: 'Sand and Steel', item: 'Bandit slain', items: 'Bandits slain', need: 12, chance: 1, from: ['bandit'], xp: 200 },
  { id: 'chiefRaiders', kind: 'slay', name: 'Raiders in the Snow', item: 'Raider slain', items: 'Raiders slain', need: 12, chance: 1, from: ['raider'], xp: 200 },
  // The bosses, each waiting in his lair on his own ground: go there and defeat him.
  { id: 'bossForest', kind: 'boss', name: 'The Chieftain', item: 'Chieftain', items: 'The Chieftain', need: 1, chance: 1, from: ['chieftain'], xp: 320, ground: 'forest' },
  { id: 'bossCave', kind: 'boss', name: 'The Sporeking', item: 'Sporeking', items: 'The Sporeking', need: 1, chance: 1, from: ['sporeking'], xp: 320, ground: 'cave' },
  { id: 'bossCrypt', kind: 'boss', name: 'The Lich', item: 'Lich', items: 'The Lich', need: 1, chance: 1, from: ['lich'], xp: 320, ground: 'crypt' },
  { id: 'bossSwamp', kind: 'boss', name: 'The Bog Tyrant', item: 'Bog Tyrant', items: 'The Bog Tyrant', need: 1, chance: 1, from: ['bogtyrant'], xp: 320, ground: 'swamp' },
  { id: 'bossDesert', kind: 'boss', name: 'The Sand Reaver', item: 'Sand Reaver', items: 'The Sand Reaver', need: 1, chance: 1, from: ['sandreaver'], xp: 320, ground: 'desert' },
  { id: 'bossSnow', kind: 'boss', name: 'The Rime Fiend', item: 'Rime Fiend', items: 'The Rime Fiend', need: 1, chance: 1, from: ['rimefiend'], xp: 320, ground: 'snow' },
  { id: 'chiefHobs', kind: 'slay', name: 'Break the Warband', item: 'Hobgoblin slain', items: 'Hobgoblins slain', need: 6, chance: 1, from: ['hobgoblin'], xp: 200 },
];
/** How many of a quest's mobs a map needs before it can be given (× need / chance; under 1 as cleared camps come
 *  back). (The arrow at the screen edge always points to the nearest of them.) */
export const QUEST = { supply: 0.9 };

/** Shrines: walk up to one for a buff that lasts `kills` kills (no timer: time limits add stress). Each is used once. */
export type ShrineKind = 'power' | 'frenzy' | 'warding' | 'storm';
export const SHRINE = {
  reach: 2.2, kills: 15,
  power: { damage: 2 }, frenzy: { speed: 1.4, move: 1.3 }, warding: { taken: 0.5 },
  storm: { every: 0.5, range: 7, targets: 3, damage: 28 },
};
export const SHRINE_NAMES: Record<ShrineKind, { name: string; text: string }> = {
  power: { name: 'Shrine of Power', text: 'Double damage' },
  frenzy: { name: 'Shrine of Frenzy', text: 'Faster attacks and movement' },
  warding: { name: 'Shrine of Warding', text: 'Take half damage' },
  storm: { name: 'Shrine of Storms', text: 'Lightning strikes nearby enemies' },
};

const f = (s: State, k: Effect) => s.fx[k] ?? 0;
// The level's attributes, cached per level (mods() runs often).
const lvCache = new Map<number, Effects>();
const lv = (s: State, k: Effect) => { let e = lvCache.get(s.level); if (!e) lvCache.set(s.level, e = levelFx(s.level)); return e[k] ?? 0; };
const buff = (s: State, kind: ShrineKind) => s.buff?.kind === kind;

/** Your level's power: together with the Strength each level gives (+3% damage a level), damage grows ×1.5 every six
 *  levels, the same as enemies' health from one run level to the next. So at the level meant for a run level a fight
 *  takes the same number of hits whichever run it is, and going back down a run or two makes mobs fall in one or two. */
export const levelPower = (level: number) => Math.pow(RUN.hp, (level - 1) / 6) / (1 + (STAT_FX.str.damage ?? 0) * BASE_STATS.str.per * (level - 1));

/** Every effect, in one place. */
export const mods = (s: State) => {
  const frenzy = buff(s, 'frenzy');
  const style: Style = s.style ?? 'shield', kit = s.kit?.styles?.[style], weapon = kit?.weapon ?? 'sword';
  return {
    style, weapon, off: kit?.off,
    /** Everything you deal is multiplied by `out` (gear and level, the weapon's damage against your level's, Shrine of
     *  Power); everything you take by `taken`. */
    out: (1 + f(s, 'damage') + lv(s, 'damage')) * levelPower(s.level) * weaponFactor(kit?.rating ?? OWN_RATING, s.level) * (buff(s, 'power') ? SHRINE.power.damage : 1)
      * ((s.player?.rage ?? 0) >= (RAGE.max + f(s, 'rageMax')) / 2 ? 1 + f(s, 'rageDamage') : 1),
    taken: buff(s, 'warding') ? SHRINE.warding.taken : 1,
    speed: (1 + f(s, 'haste')) * (frenzy ? SHRINE.frenzy.speed : 1),
    mountAfter: MOUNT.after, // seconds of running before you mount
    mountSpeed: 1 + MOUNT.speed, // × move speed on the horse
    move: (1 + f(s, 'move')) * (frenzy ? SHRINE.frenzy.move : 1),
    maxHp: Math.round(PLAYER.hp + f(s, 'hp') + lv(s, 'hp')),
    crit: f(s, 'crit') + lv(s, 'crit'), critMult: 2 + f(s, 'critDamage'),
    leech: f(s, 'leech'),
    arc: f(s, 'cleave') ? 1.75 : 1, reach: f(s, 'cleave') ? 0.9 : 0, strikeTargets: 1 + f(s, 'cleave'), // (Strike hits one enemy, one more per rank of Cleave)
    whirlwind: f(s, 'whirlwind') > 0, riding: f(s, 'riding') > 0,
    chargeCd: CHARGE.cooldown * (1 - Math.min(0.6, f(s, 'chargeCd'))), chargeDamage: CHARGE.damage * (1 + f(s, 'chargeDamage')),
    shock: f(s, 'shock') ? { radius: 3.5, stun: f(s, 'shock') } : null,
    parryWindow: BLOCK.parryWindow + f(s, 'parry'), blockReduce: Math.min(0.95, STYLE_BLOCK[style] + (BLOCK.reduce - STYLE_BLOCK.shield) + f(s, 'block')),
    overpower: OVERPOWER.damage * (1 + f(s, 'overpower')),
    opStyle: STYLE_OVERPOWER[style], opType: TYPE_OVERPOWER[weapon],
    chargeStyle: STYLE_CHARGE[style], chargeType: TYPE_CHARGE[weapon],
    /** Gear's defence: armour (against an attacker's level) and damage reduction; and the chance a hit staggers. */
    armour: f(s, 'armour'), resist: Math.min(DEFENCE.resistMax, f(s, 'resist')), stagger: f(s, 'stagger'),
    sweep: f(s, 'sweep') > 0,
    thorns: f(s, 'thorns'),
    rageGain: 1 + f(s, 'rageGain'),
    clapCost: Math.max(10, (s.rageAbility === 'whirlwind' ? WHIRLWIND.cost : THUNDERCLAP.cost) - f(s, 'rageCost')), // (whichever rage ability is chosen: a third of the base bar)
    rageMax: RAGE.max + f(s, 'rageMax'), // how much rage you can hold (more with Deep Reserves)
    rageHeal: f(s, 'rageHeal'), rampage: f(s, 'rampage') > 0,
    regenAfter: Math.max(1.5, PLAYER.regenAfter - 2.4 * (f(s, 'regen') + lv(s, 'regen'))), regen: PLAYER.regen * (1 + f(s, 'regen') + lv(s, 'regen')),
  };
};

/** A weapon's damage against what your level expects: a weapon of your level ×1, older ones less, newer more (by the
 *  square root, between ×0.6 and ×1.3). */
export const weaponFactor = (rating: number, level: number) => Math.max(0.6, Math.min(1.3, Math.sqrt(rating / ratingFor(level))));
/** What's left of a hit from a mob of `mobLevel` after armour and damage reduction. */
export const defence = (s: State, mobLevel: number) => {
  const m = mods(s);
  return (1 - m.armour / (m.armour + DEFENCE.armourK * levelScale(mobLevel))) * (1 - m.resist);
};
/** The combo you have: your style's with your weapon type. */
export const comboOf = (s: State) => { const m = mods(s); return comboFor(m.style, m.weapon); };
/** One swing of the combo with attack speed and Cleave applied (the view uses the same numbers to time the animation). */
export function swingFor(s: State, step: number): Swing {
  const combo = comboOf(s), sw = combo[Math.min(step, combo.length - 1)], m = mods(s);
  return { ...sw, windup: sw.windup / m.speed, active: sw.active / m.speed, recover: sw.recover / m.speed,
    arc: sw.arc * m.arc, range: sw.range + m.reach };
}
