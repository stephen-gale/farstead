import type { AbilityId } from '../engine/tuning';
// The button cluster, Diablo Immortal style: Charge big in the bottom-right corner, the other abilities in an arc
// round it, and the fighting-style button. (Auto attack has no button: it starts by itself.)

/** What each button is called. */
export const NAMES: Record<AbilityId, string> = {
  heroic: 'Heroic Strike', charge: 'Charge', cleave: 'Cleave', rend: 'Rend', thunderclap: 'Thunder Clap', overpower: 'Overpower', execute: 'Execute',
};
/** The buttons' icons: game-icons.net (credited), except Charge's two chevrons, which Steve chose. */
/** Painted icons (J. W. Bjerk's Painterly Spell Icons, CC BY 3.0; `scripts/make-ability-icons.py` picks them). */
const paint = (id: AbilityId) => `<img class="paint" src="${import.meta.env.BASE_URL}abilities/${id}.webp" alt="">`;
export const ICONS: Record<AbilityId, string> = {
  heroic: paint('heroic'), charge: paint('charge'), cleave: paint('cleave'), rend: paint('rend'),
  thunderclap: paint('thunderclap'), overpower: paint('overpower'), execute: paint('execute'),
};

/** The cluster sits in the bottom-right corner (300 × 280): Charge big in the corner (dragging it also walks); round
 *  its upper left a single arc 120 px out, 33° apart (Heroic Strike 200°, Rend 167°, Cleave 134°, Thunder Clap 101°), 60 px buttons;
 *  the style button (52 px) at the far left. Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 300, h: 280 };
export const STRIKE = { x: 222, y: 80, size: 104 };
export const SLOT_SIZE = 60;
const at = (r: number, deg: number) => ({ x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * r), y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * r) });
/** Overpower and Execute aren't in the cluster: they pop up under the warrior only while they can be used. */
export const POPUPS = ['overpower', 'execute'] as const;
export type ArcAbility = Exclude<AbilityId, typeof POPUPS[number] | 'charge'>;
export const ARC_IDS: ArcAbility[] = ['heroic', 'rend', 'cleave', 'thunderclap'];
export const SLOTS: Record<ArcAbility, { x: number; y: number }> = {
  heroic: at(120, 200), rend: at(120, 167), cleave: at(120, 134), thunderclap: at(120, 101),
};
/** The pop-ups' row: centred this far (px, to the buttons' centres) under the warrior's feet, 60 px buttons 14 px apart. */
export const PROCS = { below: 40, gap: 14 };
/** The fighting-style button (shown once you have a second style's weapons and level): tap for the next style. */
export const STYLE_BTN = { x: 30, y: 192, size: 52 };
