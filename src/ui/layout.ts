import { gameIcon } from './gameIcons';
import type { AbilityId } from '../engine/tuning';
// The button cluster, Diablo Immortal style: a big Auto attack button in the bottom-right corner, the abilities in
// two arcs round it, and the fighting-style button.

/** What each button is called. */
export const NAMES: Record<AbilityId | 'strike', string> = {
  strike: 'Attack', heroic: 'Heroic Strike', charge: 'Charge', cleave: 'Cleave', rend: 'Rend', thunderclap: 'Thunder Clap', overpower: 'Overpower', execute: 'Execute',
};
/** The buttons' icons: game-icons.net (credited), except Charge's two chevrons, which Steve chose. */
export const ICONS: Record<AbilityId | 'strike', string> = {
  strike: gameIcon('strike'),
  heroic: gameIcon('heroic'),
  // Two chevrons pointing up: forward, fast.
  charge: '<svg viewBox="0 0 24 24"><path d="M2 11L12 2l10 9v4.5l-10-9-10 9z"/><path d="M2 19l10-9 10 9v4.5l-10-9-10 9z"/></svg>',
  cleave: gameIcon('cleaveAbility'),
  rend: gameIcon('rend'),
  thunderclap: gameIcon('thunderclap'),
  overpower: gameIcon('overpower'),
  execute: gameIcon('execute'),
};

/** The cluster sits in the bottom-right corner (300 × 280): Auto attack big in the corner; round its upper left an
 *  single arc 120 px out, 33° apart (Heroic Strike 200°, Charge 167°, Rend 134°, Cleave 101°, Thunder Clap 68°), 60 px buttons;
 *  the style button (52 px) at the far left. Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 300, h: 280 };
export const STRIKE = { x: 222, y: 80, size: 104 };
export const SLOT_SIZE = 60;
const at = (r: number, deg: number) => ({ x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * r), y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * r) });
/** Overpower and Execute aren't in the cluster: they pop up under the warrior only while they can be used. */
export const POPUPS = ['overpower', 'execute'] as const;
export type ArcAbility = Exclude<AbilityId, typeof POPUPS[number]>;
export const ARC_IDS: ArcAbility[] = ['heroic', 'charge', 'cleave', 'rend', 'thunderclap'];
export const SLOTS: Record<ArcAbility, { x: number; y: number }> = {
  heroic: at(120, 200), charge: at(120, 167), rend: at(120, 134), cleave: at(120, 101), thunderclap: at(120, 68),
};
/** The pop-ups' row: centred this far (px, to the buttons' centres) under the warrior's feet, 60 px buttons 14 px apart. */
export const PROCS = { below: 40, gap: 14 };
/** The fighting-style button (shown once you have a second style's weapons and level): tap for the next style. */
export const STYLE_BTN = { x: 30, y: 192, size: 52 };
