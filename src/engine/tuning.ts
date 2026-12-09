// Every number that shapes how combat feels, in one place. Distances in metres, times in seconds.

export const TICK = 1 / 60;

/** Camps wake when you come within `wake` m, fall back asleep beyond `sleep` m if untouched, chase you up to `leash` m
 *  from home, notice you within `aggro` m, and come back `respawn` s after being cleared (once you're out of sight). */
/** The crypt's skeletons lie among the bones until you come close, then get up (a beat apart) before they fight. */
export const AWAKEN = { range: 9.5, time: 1.5, stagger: 0.45 };
export const CAMP = { wake: 26, sleep: 42, aggro: 8.5, leash: 22, respawn: 45, away: 30 }; // respawn: s after clearing, once you're `away` m off

export const PLAYER = {
  radius: 0.45,
  hp: 100,
  speed: 5.6,
  accel: 45, // reach full speed in ~0.12 s
  decel: 60,
  turn: 20, // radians per second towards where you're going
  blockSpeed: 0.4, // fraction of speed while blocking
  hurtInvuln: 0.35,
  regenAfter: 5, // seconds without being hurt before health comes back
  regen: 8, // health per second
};

/** One swing of a combo: wind-up, the frames that hit, recovery. Input during recovery chains the next swing. */
export interface Swing {
  windup: number; active: number; recover: number; damage: number; range: number; arc: number; lunge: number; knock: number; hitstop: number;
  clip: string; clipFrom: number; clipImpact: number; clipTo: number;
  targets?: number; // how many it can hit (1 if not given; Cleave adds to it)
  crit?: number; // + chance to crit on this swing (a sword's finisher)
  stagger?: number; // staggers what it hits for this long, poise or not (a mace's finisher)
}

export const COMBO: Swing[] = [
  { windup: 0.1, active: 0.06, recover: 0.2, damage: 10, range: 1.9, arc: 2.0, lunge: 1.1, knock: 2.5, hitstop: 0.05, clip: '1H_Melee_Attack_Slice_Diagonal', clipFrom: 0.2, clipImpact: 0.42, clipTo: 0.85 },
  { windup: 0.1, active: 0.06, recover: 0.2, damage: 10, range: 1.9, arc: 2.2, lunge: 1.1, knock: 2.5, hitstop: 0.05, clip: '1H_Melee_Attack_Slice_Horizontal', clipFrom: 0.25, clipImpact: 0.45, clipTo: 0.9 },
  { windup: 0.14, active: 0.08, recover: 0.32, damage: 18, range: 2.1, arc: 1.6, lunge: 1.5, knock: 6, hitstop: 0.09, clip: '1H_Melee_Attack_Chop', clipFrom: 0.2, clipImpact: 0.5, clipTo: 1.0 },
];
/** How long after a swing's recovery a tap still continues the combo. */
export const COMBO_GRACE = 0.25;
/** Auto-aim: the nearest enemy within this range, favouring the one you're pushing towards. */
export const AIM_RANGE = 4.5;

export const CHARGE = {
  cooldown: 5,
  range: 9, // finds a target this far away
  speed: 24,
  noTargetDist: 4,
  maxTime: 0.5,
  damage: 30,
  stun: 1.1,
  splash: 1.6, // radius around the impact
  knock: 5,
  hitstop: 0.08,
  recover: 0.2,
};

export const BLOCK = {
  reduce: 0.8, // damage blocked
  parryWindow: 0.3, // a hit landing this soon after you start blocking is parried (the Block button flashes NOW)
  parryStagger: 1.4,
  slowmo: 0.3, // seconds of slow motion on a parry
  slowmoScale: 0.3,
};

export const OVERPOWER = {
  lunge: 3,
  windup: 0.12, active: 0.08, recover: 0.35,
  damage: 100,
  range: 2.4, arc: 2.0,
  knock: 9,
  hitstop: 0.14,
  clip: '1H_Melee_Attack_Stab', clipFrom: 0.35, clipImpact: 0.75, clipTo: 1.35,
};

// ── Fighting styles and weapon types ──────────────────────────────────────────────────────────────────────────
// Every style and weapon has the same damage over a held combo (about 37 a second at level 1 with a level-1 weapon;
// a test checks); they differ in how it comes: two-handed in big, slow, wide hits; sword and shield in the middle; dual
// wield in many small ones. Clip times are where the hand moves fastest in each animation (measured from the clips).
const rep = (sw: Swing, o: Partial<Swing>): Swing => ({ ...sw, ...o });
const TWO_SLICE: Swing = { windup: 0.2, active: 0.08, recover: 0.34, damage: 18, range: 2.3, arc: 2.6, lunge: 1.2, knock: 5, hitstop: 0.08, clip: '2H_Melee_Attack_Slice', clipFrom: 0.12, clipImpact: 0.38, clipTo: 0.85, targets: 3 };
const TWO_CHOP: Swing = { windup: 0.26, active: 0.1, recover: 0.44, damage: 27, range: 2.4, arc: 1.8, lunge: 1.6, knock: 8, hitstop: 0.12, clip: '2H_Melee_Attack_Chop', clipFrom: 0.35, clipImpact: 0.72, clipTo: 1.35, targets: 3 };
const THRUST: Swing = { windup: 0.13, active: 0.06, recover: 0.22, damage: 12, range: 3.2, arc: 0.8, lunge: 0.8, knock: 3, hitstop: 0.06, clip: '2H_Melee_Attack_Stab', clipFrom: 0.15, clipImpact: 0.38, clipTo: 0.8, targets: 3 };
const DUAL_SLICE: Swing = { windup: 0.08, active: 0.05, recover: 0.16, damage: 8, range: 1.8, arc: 2.0, lunge: 1.0, knock: 2, hitstop: 0.04, clip: 'Dualwield_Melee_Attack_Slice', clipFrom: 0.3, clipImpact: 0.55, clipTo: 0.95 };
const DUAL_CHOP: Swing = rep(DUAL_SLICE, { clip: 'Dualwield_Melee_Attack_Chop', clipFrom: 0.3, clipImpact: 0.55, clipTo: 0.8, arc: 1.8 });
const DUAL_STAB: Swing = { windup: 0.1, active: 0.06, recover: 0.22, damage: 12, range: 1.9, arc: 1.6, lunge: 1.3, knock: 4, hitstop: 0.07, clip: 'Dualwield_Melee_Attack_Stab', clipFrom: 0.15, clipImpact: 0.38, clipTo: 0.8, targets: 2 };
/** Each style's combo with a sword (spears have their own). */
export const STYLE_COMBOS: Record<'shield' | 'two' | 'dual' | 'spear', Swing[]> = {
  shield: COMBO,
  two: [TWO_SLICE, TWO_CHOP],
  dual: [DUAL_SLICE, DUAL_CHOP, DUAL_SLICE, DUAL_STAB],
  spear: [THRUST, THRUST, rep(THRUST, { windup: 0.16, active: 0.07, recover: 0.3, damage: 16, knock: 5, hitstop: 0.09 })],
};
/** Weapon types: `speed` (slower swings hit harder by as much, so damage over time stays the same), reach, and what the
 *  combo's last hit does: a sword's is likelier to crit, an axe's cleaves, a mace's staggers; a spear's every thrust
 *  pierces. */
export const WEAPON_TYPES: Record<'sword' | 'axe' | 'mace' | 'spear', { speed: number; reach: number; finisher: Partial<Swing> }> = {
  sword: { speed: 1, reach: 0, finisher: { crit: 0.2 } },
  axe: { speed: 0.88, reach: 0, finisher: { targets: 4 } },
  mace: { speed: 0.8, reach: -0.15, finisher: { stagger: 0.8 } },
  spear: { speed: 1, reach: 0, finisher: {} },
};
/** The combo for a style and weapon type. */
const combos = new Map<string, Swing[]>();
export function comboFor(style: 'shield' | 'two' | 'dual', weapon: 'sword' | 'axe' | 'mace' | 'spear'): Swing[] {
  const key = `${style}:${weapon}`;
  let c = combos.get(key);
  if (!c) combos.set(key, c = makeCombo(style, weapon));
  return c;
}
function makeCombo(style: 'shield' | 'two' | 'dual', weapon: 'sword' | 'axe' | 'mace' | 'spear'): Swing[] {
  const base = weapon === 'spear' ? STYLE_COMBOS.spear : STYLE_COMBOS[style], w = WEAPON_TYPES[weapon];
  return base.map((sw, i) => {
    const out = { ...sw, windup: sw.windup / w.speed, active: sw.active / w.speed, recover: sw.recover / w.speed, damage: sw.damage / w.speed, range: sw.range + w.reach };
    if (i === base.length - 1) { Object.assign(out, w.finisher); if (w.finisher.targets) { out.arc = sw.arc * 1.4; out.targets = Math.max(sw.targets ?? 1, w.finisher.targets); } }
    return out;
  });
}
/** Block by style: a shield stops most of a hit, a two-handed weapon less, two blades least. */
export const STYLE_BLOCK: Record<'shield' | 'two' | 'dual', number> = { shield: 0.8, two: 0.45, dual: 0.3 };
/** Overpower by style (then weapon type): sword and shield bash with the shield and strike, staggering; two-handed is a
 *  great wide chop; dual wield strikes with both blades. A sword's is likelier to crit, an axe's cleaves all round, a
 *  mace's staggers longer, a spear's reaches further. */
export const STYLE_OVERPOWER: Record<'shield' | 'two' | 'dual', { damage: number; hits: number; every: number; arc: number; stagger: number; windup: number; clip: string; clipFrom: number; clipImpact: number; clipTo: number }> = {
  shield: { damage: 1, hits: 1, every: 0, arc: 2.0, stagger: 1, windup: 0.12, clip: 'Block_Attack', clipFrom: 0.2, clipImpact: 0.43, clipTo: 0.95 },
  two: { damage: 1.3, hits: 1, every: 0, arc: 2.6, stagger: 0, windup: 0.18, clip: '2H_Melee_Attack_Chop', clipFrom: 0.4, clipImpact: 0.72, clipTo: 1.35 },
  dual: { damage: 0.65, hits: 2, every: 0.14, arc: 2.0, stagger: 0, windup: 0.1, clip: 'Dualwield_Melee_Attack_Chop', clipFrom: 0.35, clipImpact: 0.55, clipTo: 1.05 },
};
export const TYPE_OVERPOWER: Record<'sword' | 'axe' | 'mace' | 'spear', { crit: number; arc: number; targets: number; stagger: number; range: number }> = {
  sword: { crit: 0.25, arc: 1, targets: Infinity, stagger: 0, range: 0 },
  axe: { crit: 0, arc: 1.6, targets: Infinity, stagger: 0, range: 0 },
  mace: { crit: 0, arc: 1, targets: Infinity, stagger: 1.4, range: -0.15 },
  spear: { crit: 0, arc: 0.5, targets: Infinity, stagger: 0, range: 1.5 },
};
/** Charge by style (then type): sword and shield bash; two-handed lands a heavier blow; dual wield hits twice. A mace's
 *  stuns longer; a spear's reaches further. */
export const STYLE_CHARGE: Record<'shield' | 'two' | 'dual', { damage: number; hits: number }> = { shield: { damage: 1, hits: 1 }, two: { damage: 1.3, hits: 1 }, dual: { damage: 0.65, hits: 2 } };
export const TYPE_CHARGE: Record<'sword' | 'axe' | 'mace' | 'spear', { stun: number; range: number }> = { sword: { stun: 0, range: 0 }, axe: { stun: 0, range: 0 }, mace: { stun: 0.5, range: 0 }, spear: { stun: 0, range: 3 } };
/** Gear: armour cuts a hit by armour / (armour + K), K = ARMOUR_K × the attacker's level scale (so a set of your level's
 *  armour takes off about a fifth); damage reduction (Bear) takes its share off what's left, up to half. A stagger
 *  (Bull) holds a mob still this long. */
export const DEFENCE = { armourK: 128, resistMax: 0.5, stagger: 0.6 };

/** Rage: 0–100, built by dealing damage and taking it, plus a little for blocks, parries and Charge. Dealing damage
 *  gives `perEnemy` for taking an enemy from full health to nothing (brutes and guards count `heavy` times, the
 *  Chieftain `boss` times), whatever your damage or the run level, so a camp gives about one rage ability. Taking damage
 *  gives `taken` per point. It never drains (no time pressure: docs/design.md). Only rage
 *  abilities spend it. */
export const RAGE = { max: 100, perEnemy: 14, heavy: 2, boss: 6, taken: 0.8, blocked: 4, parry: 6, charge: 10 };

/** Thunderclap, the rage ability: slam the ground, hitting and stunning everything around you (the Chieftain only
 *  takes the damage). */
export const THUNDERCLAP = {
  // cost: a third of a full rage bar (the bar's sections show the uses)
  cost: 100 / 3, radius: 4, damage: 60, stun: 2.5, knock: 4, hitstop: 0.12,
  windup: 0.32, recover: 0.38,
  clip: '2H_Melee_Attack_Chop', clipFrom: 0.3, clipImpact: 0.78, clipTo: 1.4,
};

/** Whirlwind, the other rage ability: spin with the sword out, hitting everything around you three times. You can
 *  steer while you spin; nothing is stunned, but the Chieftain takes it all. */
export const WHIRLWIND = {
  cost: 100 / 3, radius: 3.4, damage: 32, hits: 3, knock: 1.5, hitstop: 0.05, move: 0.55,
  dur: 1.0, first: 0.22, every: 0.26, // the hits land at 0.22, 0.48 and 0.74 s
  clip: '2H_Melee_Attack_Spin', clipFrom: 0.05, clipTo: 1.0,
};

export type RageAbility = 'thunderclap' | 'whirlwind';
/** The rage abilities you can use: Whirlwind only for now (Thunderclap is set aside), learned as a talent (from level 10). */
export const RAGE_ABILITIES: RageAbility[] = ['whirlwind'];

/* Enemy health (ENEMIES below) is set so a camp mob takes about three times the hits it used to at the character
 * level meant for its run level (your level's power keeps pace with the run levels: talents.ts levelPower); one- and
 * two-hit kills are for going back to lower runs. The Chieftain and his guards have twice their old health, and the
 * big hits (Charge, Overpower, Thunderclap, Whirlwind, shrine lightning) were raised to match. */
export type EnemyType = 'goblin' | 'minion' | 'brute' | 'chieftain' | 'archer' | 'skelmage' | 'guard' | 'wolf' | 'hobgoblin' | 'rat' | 'spider' | 'wasp' | 'snake' | 'frog' | 'zombie' | 'bandit' | 'thornhulk' | 'prickling'
  | 'snowling' | 'icewolf' | 'raider' | 'yeti' | 'sporeking' | 'lich' | 'bogtyrant' | 'sandreaver' | 'rimefiend';

export interface EnemyDef {
  hp: number; radius: number; speed: number;
  windup: number; active: number; recover: number; cooldown: number;
  reach: number; damage: number; arc: number;
  /** Heavy enemies shrug off normal hits mid-swing; only a parry or a charge stops them. */
  poise: boolean;
  knockScale: number;
  spawn: number; // seconds to rise from the ground
  hurt: number; // flinch time
  clipAttack: string; clipFrom: number; clipImpact: number; clipTo: number;
  /** Ranged enemies keep their distance and shoot: a projectile of this kind, speed (m/s) and preferred range (m). */
  ranged?: { shot: 'bolt' | 'fireball'; speed: number; range: number };
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  goblin: { hp: 84, radius: 0.4, speed: 3.6, windup: 0.85, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.25, damage: 6, arc: 1.6, poise: false, knockScale: 1.2, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  minion: { hp: 120, radius: 0.42, speed: 2.7, windup: 0.95, active: 0.08, recover: 0.5, cooldown: 1.3, reach: 1.4, damage: 9, arc: 1.6, poise: false, knockScale: 1, spawn: 1.6, hurt: 0.4, clipAttack: '1H_Melee_Attack_Slice_Diagonal', clipFrom: 0.1, clipImpact: 0.45, clipTo: 1.0 },
  chieftain: { hp: 1300, radius: 0.9, speed: 2.3, windup: 1.4, active: 0.12, recover: 0.9, cooldown: 1.6, reach: 2.7, damage: 30, arc: 1.6, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: '1H_Melee_Attack_Jump_Chop', clipFrom: 0.15, clipImpact: 0.8, clipTo: 1.33 },
  archer: { hp: 102, radius: 0.42, speed: 2.8, windup: 0.9, active: 0.05, recover: 0.6, cooldown: 1.6, reach: 1.2, damage: 8, arc: 1, poise: false, knockScale: 1, spawn: 1.6, hurt: 0.4, clipAttack: '1H_Ranged_Shoot', clipFrom: 0.1, clipImpact: 0.55, clipTo: 1.0, ranged: { shot: 'bolt', speed: 13, range: 8 } },
  skelmage: { hp: 135, radius: 0.42, speed: 2.4, windup: 1.1, active: 0.05, recover: 0.7, cooldown: 2.2, reach: 1.2, damage: 16, arc: 1, poise: false, knockScale: 1, spawn: 1.6, hurt: 0.4, clipAttack: 'Spellcast_Shoot', clipFrom: 0.1, clipImpact: 0.5, clipTo: 0.9, ranged: { shot: 'fireball', speed: 8.5, range: 9 } },
  // The forest's wolves: quick, fragile, in packs; a short bite with a readable lunge.
  wolf: { hp: 66, radius: 0.45, speed: 4.6, windup: 0.7, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.3, damage: 5, arc: 1.4, poise: false, knockScale: 1.3, spawn: 0.5, hurt: 0.3, clipAttack: 'Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The cave's vermin: rats (quick, weak, in swarms; a hit interrupts them) and spiders (heavier, a slow venomous lunge
  // that can't be interrupted).
  rat: { hp: 45, radius: 0.4, speed: 4.4, windup: 0.6, active: 0.08, recover: 0.45, cooldown: 0.9, reach: 1.1, damage: 4, arc: 1.4, poise: false, knockScale: 1.5, spawn: 0.5, hurt: 0.3, clipAttack: 'Rat_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The swamp's: frogs (weak hoppers), wasps (fast, fragile stingers) and snakes (a long, readable lunge; a hit can
  // stop it).
  frog: { hp: 70, radius: 0.5, speed: 3.6, windup: 0.7, active: 0.08, recover: 0.5, cooldown: 1.1, reach: 1.3, damage: 6, arc: 1.4, poise: false, knockScale: 1.3, spawn: 0.5, hurt: 0.3, clipAttack: 'Frog_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  wasp: { hp: 50, radius: 0.45, speed: 4.8, windup: 0.55, active: 0.08, recover: 0.45, cooldown: 0.9, reach: 1.3, damage: 5, arc: 1.4, poise: false, knockScale: 1.6, spawn: 0.5, hurt: 0.25, clipAttack: 'Wasp_Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  snake: { hp: 140, radius: 0.55, speed: 3.2, windup: 0.95, active: 0.1, recover: 0.6, cooldown: 1.3, reach: 1.9, damage: 13, arc: 1.0, poise: false, knockScale: 0.9, spawn: 0.5, hurt: 0.3, clipAttack: 'Snake_Attack', clipFrom: 0.05, clipImpact: 0.5, clipTo: 0.95 },
  // The crypt's zombies: slow and sturdy, a heavy two-handed swing you can see coming. A hit interrupts it.
  zombie: { hp: 150, radius: 0.45, speed: 2.2, windup: 1.0, active: 0.08, recover: 0.6, cooldown: 1.4, reach: 1.4, damage: 11, arc: 1.4, poise: false, knockScale: 1, spawn: 0.5, hurt: 0.4, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  // The desert's: bandits (quick blades, in gangs), pricklings (small biting cacti) and thornhulks (big cactus brutes
  // that can't be interrupted).
  bandit: { hp: 95, radius: 0.42, speed: 3.8, windup: 0.8, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.35, damage: 8, arc: 1.6, poise: false, knockScale: 1.1, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  prickling: { hp: 60, radius: 0.45, speed: 3.4, windup: 0.65, active: 0.08, recover: 0.45, cooldown: 1.0, reach: 1.2, damage: 5, arc: 1.4, poise: false, knockScale: 1.4, spawn: 0.5, hurt: 0.3, clipAttack: 'Bite_Front', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  thornhulk: { hp: 330, radius: 0.65, speed: 2.2, windup: 1.2, active: 0.1, recover: 0.8, cooldown: 1.7, reach: 1.9, damage: 20, arc: 1.4, poise: true, knockScale: 0.3, spawn: 0.6, hurt: 0.25, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  spider: { hp: 200, radius: 0.7, speed: 3.4, windup: 1.0, active: 0.1, recover: 0.7, cooldown: 1.4, reach: 1.6, damage: 14, arc: 1.2, poise: true, knockScale: 0.6, spawn: 0.6, hurt: 0.25, clipAttack: 'Spider_Attack', clipFrom: 0.05, clipImpact: 0.5, clipTo: 0.95 },
  // The forest's heavy: a hulking goblin with an axe (the brute's job up top).
  hobgoblin: { hp: 360, radius: 0.6, speed: 2.2, windup: 1.25, active: 0.1, recover: 0.8, cooldown: 1.8, reach: 1.9, damage: 22, arc: 1.4, poise: true, knockScale: 0.3, spawn: 0.5, hurt: 0.25, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  // The snowfields': snowlings (little yetis in swarms), ice wolves (a pack hunter, a little tougher than the forest's),
  // frost raiders (axe-men, in war parties) and yetis (the heavy: a slow, crushing punch that can't be interrupted).
  snowling: { hp: 60, radius: 0.45, speed: 3.5, windup: 0.65, active: 0.08, recover: 0.45, cooldown: 1.0, reach: 1.2, damage: 5, arc: 1.4, poise: false, knockScale: 1.4, spawn: 0.5, hurt: 0.3, clipAttack: 'Bite_Front', clipFrom: 0, clipImpact: 0.25, clipTo: 0.4 },
  icewolf: { hp: 80, radius: 0.45, speed: 4.6, windup: 0.7, active: 0.08, recover: 0.5, cooldown: 1.0, reach: 1.3, damage: 6, arc: 1.4, poise: false, knockScale: 1.3, spawn: 0.5, hurt: 0.3, clipAttack: 'Attack', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.95 },
  raider: { hp: 110, radius: 0.42, speed: 3.4, windup: 0.85, active: 0.08, recover: 0.5, cooldown: 1.1, reach: 1.4, damage: 9, arc: 1.6, poise: false, knockScale: 1, spawn: 0.5, hurt: 0.35, clipAttack: 'SwordSlash', clipFrom: 0.1, clipImpact: 0.5, clipTo: 1.0 },
  yeti: { hp: 380, radius: 0.65, speed: 2.2, windup: 1.25, active: 0.1, recover: 0.8, cooldown: 1.8, reach: 1.9, damage: 22, arc: 1.4, poise: true, knockScale: 0.3, spawn: 0.6, hurt: 0.25, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  // The bosses, one to each kind of ground (BOSSES): each fights its own way. The Chieftain (the forest) is the plain
  // heavy hitter; the Sporeking (the cave) slow, with a huge, wide slam; the Lich (the crypt) stands off and hurls
  // fireballs (parry them back); the Bog Tyrant (the swamp) lunges a long way, narrowly; the Sand Reaver (the desert) is
  // quick, with short wind-ups and lighter hits; the Rime Fiend (the snowfields) toughest of all, a wide, crushing blow.
  sporeking: { hp: 1400, radius: 0.9, speed: 2.0, windup: 1.6, active: 0.12, recover: 1.0, cooldown: 1.8, reach: 3.2, damage: 32, arc: 2.6, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  lich: { hp: 1000, radius: 0.8, speed: 2.2, windup: 1.2, active: 0.05, recover: 0.7, cooldown: 1.8, reach: 1.6, damage: 26, arc: 1, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Spellcast_Shoot', clipFrom: 0.1, clipImpact: 0.5, clipTo: 0.9, ranged: { shot: 'fireball', speed: 9, range: 9 } },
  bogtyrant: { hp: 1300, radius: 0.9, speed: 2.8, windup: 1.3, active: 0.12, recover: 0.9, cooldown: 1.6, reach: 3.6, damage: 30, arc: 1.0, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Punch', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  sandreaver: { hp: 1150, radius: 0.85, speed: 3.4, windup: 0.95, active: 0.1, recover: 0.6, cooldown: 1.0, reach: 2.4, damage: 22, arc: 1.8, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  rimefiend: { hp: 1500, radius: 0.9, speed: 2.2, windup: 1.5, active: 0.12, recover: 1.1, cooldown: 1.7, reach: 2.9, damage: 34, arc: 2.0, poise: true, knockScale: 0.1, spawn: 1.6, hurt: 0.2, clipAttack: 'Weapon', clipFrom: 0.05, clipImpact: 0.45, clipTo: 0.86 },
  // The Chieftain's two bodyguards: tougher than any camp enemy, well short of the Chieftain.
  guard: { hp: 480, radius: 0.6, speed: 2.4, windup: 1.2, active: 0.1, recover: 0.8, cooldown: 1.7, reach: 2.0, damage: 18, arc: 1.4, poise: true, knockScale: 0.3, spawn: 1.6, hurt: 0.25, clipAttack: '1H_Melee_Attack_Jump_Chop', clipFrom: 0.15, clipImpact: 0.8, clipTo: 1.33 },
  brute: { hp: 390, radius: 0.6, speed: 2.1, windup: 1.3, active: 0.1, recover: 0.8, cooldown: 1.8, reach: 2.0, damage: 24, arc: 1.4, poise: true, knockScale: 0.3, spawn: 1.6, hurt: 0.25, clipAttack: '1H_Melee_Attack_Jump_Chop', clipFrom: 0.15, clipImpact: 0.8, clipTo: 1.33 },
};

/** At most this many enemies swing at you at once; the rest circle, waiting their turn. */
export const ATTACKERS = 3;
export const CIRCLE_DIST = 2.8;

/** What each enemy is called on screen and in docs/mechanics.md. */
export const ENEMY_NAMES: Record<EnemyType, string> = { rat: 'Rat', spider: 'Cave Spider', wasp: 'Marsh Wasp', snake: 'Mire Snake', frog: 'Bog Frog', zombie: 'Zombie', bandit: 'Dune Bandit', prickling: 'Prickling', thornhulk: 'Thornhulk', goblin: 'Goblin', minion: 'Skeleton', brute: 'Brute', chieftain: 'Chieftain', guard: 'Chieftain\'s Guard', wolf: 'Wolf', hobgoblin: 'Hobgoblin', archer: 'Skeleton Archer', skelmage: 'Skeleton Mage',
  snowling: 'Snowling', icewolf: 'Ice Wolf', raider: 'Frost Raider', yeti: 'Yeti', sporeking: 'The Sporeking', lich: 'The Lich', bogtyrant: 'The Bog Tyrant', sandreaver: 'The Sand Reaver', rimefiend: 'The Rime Fiend' };

/** Where you stand when a boss quest's last kill falls decides who rises: each kind of ground has its own boss, and two
 *  of its toughest as his escort (the forest's Chieftain his old guards). */
export type Ground = 'forest' | 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow';
export const BOSSES: Record<Ground, { boss: EnemyType; escort: EnemyType }> = {
  forest: { boss: 'chieftain', escort: 'guard' }, cave: { boss: 'sporeking', escort: 'spider' }, crypt: { boss: 'lich', escort: 'brute' },
  swamp: { boss: 'bogtyrant', escort: 'snake' }, desert: { boss: 'sandreaver', escort: 'thornhulk' }, snow: { boss: 'rimefiend', escort: 'yeti' },
};
export const isBoss = (t: EnemyType) => Object.values(BOSSES).some(b => b.boss === t);

/** How much slower a slowed enemy does everything. */
export const SLOWED = 0.55;

/** Projectiles: how fast a reflected shot flies back, and how hard it hits. */
export const SHOT = { reflectSpeed: 20, reflectDamage: 2.5, radius: 0.35, life: 3 };

/** The horse, once Riding is learned (a talent, from level 20): run (moving, not fighting) for `after` seconds and you're
 *  instantly mounted, `speed` faster (a fraction); attacking, blocking or being hurt puts you back on foot. */
export const MOUNT = { after: 3, speed: 0.6 };
