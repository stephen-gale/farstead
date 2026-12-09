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
 *  inner arc (94 px out: Heroic Strike at 180°, and Overpower at 135° and Execute at 90°, which show only while they
 *  can be used) and an outer arc (166 px out: Charge 170°, Rend 140°, Cleave 110°, Thunder Clap 80°), 60 px buttons;
 *  the style button (52 px) at the far left. Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 300, h: 280 };
export const STRIKE = { x: 222, y: 80, size: 104 };
export const SLOT_SIZE = 60;
const at = (r: number, deg: number) => ({ x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * r), y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * r) });
export const SLOTS: Record<AbilityId, { x: number; y: number }> = {
  heroic: at(94, 180), overpower: at(94, 135), execute: at(94, 90),
  charge: at(166, 170), rend: at(166, 140), cleave: at(166, 110), thunderclap: at(166, 80),
};
/** Overpower and Execute pop up only while usable. */
export const POPUPS: AbilityId[] = ['overpower', 'execute'];
/** The fighting-style button (shown once you have a second style's weapons and level): tap for the next style. */
export const STYLE_BTN = { x: 30, y: 192, size: 52 };
