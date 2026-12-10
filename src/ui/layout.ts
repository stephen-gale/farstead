import type { AbilityId, Weapon } from '../engine/tuning';
// The button cluster, Diablo Immortal style: Charge big in the bottom-right corner, the other abilities in an arc
// round it, and the fighting-style button. (Auto attack has no button: it starts by itself.)

/** What each button is called. */
export const NAMES: Record<AbilityId, string> = {
  heroic: 'Heroic Strike', charge: 'Charge', cleave: 'Cleave', rend: 'Rend', sunder: 'Sunder Armour', thunderclap: 'Thunder Clap', overpower: 'Overpower', execute: 'Execute',
};
/** The buttons' icons: game-icons.net (credited), except Charge's two chevrons, which Steve chose. */
/** Icons rendered from the game's own low-poly models (`tools/icons.ts`, saved by `scripts/make-ability-icons.py`): one
 *  per weapon type (your main hand's type decides). */
export const ABILITY_ICON = (id: AbilityId, weapon: Weapon = 'sword') => `${import.meta.env.BASE_URL}abilities/${id}_${weapon}.webp`;
export const iconFor = (id: AbilityId, weapon: Weapon = 'sword') => `<img class="paint" src="${ABILITY_ICON(id, weapon)}" alt="">`;
export const ICONS = Object.fromEntries((['heroic', 'charge', 'cleave', 'rend', 'sunder', 'thunderclap', 'overpower', 'execute'] as AbilityId[]).map(id => [id, iconFor(id)])) as Record<AbilityId, string>;

/** The cluster sits in the bottom-right corner (300 × 280): Charge big in the corner (dragging it also walks); round
 *  its upper left a fan 120 px out, 34° apart, centred on 135° (straight up-left), so it widens evenly both ways as more
 *  are learned (all four: Heroic Strike 186°, Rend 152°, Cleave 118°, Thunder Clap 84°), 60 px buttons;
 *  the style button (52 px) at the far left. Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 300, h: 280 };
export const STRIKE = { x: 222, y: 80, size: 104 };
export const SLOT_SIZE = 60;
const at = (r: number, deg: number) => ({ x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * r), y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * r) });
/** Overpower and Execute aren't in the cluster: they pop up under the warrior only while they can be used. */
export const POPUPS = ['overpower', 'execute'] as const;
export type ArcAbility = Exclude<AbilityId, typeof POPUPS[number] | 'charge'>;
export const ARC_IDS: ArcAbility[] = ['heroic', 'cleave', 'rend', 'sunder', 'thunderclap'];
export const FAN = { r: 120, step: 34, mid: 135 };
/** Where the abilities you have sit: a fan centred on `FAN.mid`, `FAN.step` apart, in ARC_IDS order (lower left first). */
export const fan = (ids: ArcAbility[]): Partial<Record<ArcAbility, { x: number; y: number }>> =>
  Object.fromEntries(ids.map((id, i) => [id, at(FAN.r, FAN.mid + ((ids.length - 1) / 2 - i) * FAN.step)]));
/** All four learned. */
export const SLOTS = fan(ARC_IDS) as Record<ArcAbility, { x: number; y: number }>;
/** The pop-ups' row: centred this far (px, to the buttons' centres) under the warrior's feet, 60 px buttons 14 px apart. */
export const PROCS = { below: 62, gap: 14 }; // (clear of his feet and of whoever he's fighting)
/** The fighting-style button (shown once you have a second style's weapons and level): tap for the next style. */
export const STYLE_BTN = { x: 30, y: 192, size: 52 };
