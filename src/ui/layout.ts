import { gameIcon } from './gameIcons';
import { THUNDERCLAP, WHIRLWIND, type RageAbility } from '../engine/tuning';
// The button cluster, Diablo Immortal style: a big Strike in the bottom-right corner, ability slots in an arc round
// it.

export type Ability = 'block' | 'charge' | 'thunderclap';
/** What each slot is called. */
export const NAMES: Record<Ability | 'strike', string> = { strike: 'Strike', block: 'Block', charge: 'Charge', thunderclap: 'Thunderclap' };
/** The buttons' icons: game-icons.net (credited), except Charge's two chevrons, which Steve chose. */
export const ICONS: Record<Ability | 'strike', string> = {
  strike: gameIcon('strike'),
  block: gameIcon('block'),
  // Two chevrons pointing up: forward, fast.
  charge: '<svg viewBox="0 0 24 24"><path d="M2 11L12 2l10 9v4.5l-10-9-10 9z"/><path d="M2 19l10-9 10 9v4.5l-10-9-10 9z"/></svg>',
  thunderclap: gameIcon('thunderclap'),
};
/** The rage abilities you can put in the fourth slot (chosen on the Talents screen): name, icon and what it does. */
export const RAGE_INFO: Record<RageAbility, { name: string; icon: string; text: string }> = {
  thunderclap: { name: 'Thunderclap', icon: gameIcon('thunderclap'), text: `Slam the ground: ${THUNDERCLAP.damage} damage to everything within ${THUNDERCLAP.radius} m, stunning them` },
  whirlwind: { name: 'Whirlwind', icon: gameIcon('whirlwind'), text: `Spin with your blade out: ${WHIRLWIND.hits} hits of ${WHIRLWIND.damage} to everything within ${WHIRLWIND.radius} m; steer as you spin` },
};
export const ABILITIES: { id: Ability; name: string; note: string }[] = [
  { id: 'block', name: 'Block', note: 'Parry on NOW' },
  { id: 'charge', name: 'Charge', note: 'Rush and stun' },
  { id: 'thunderclap', name: 'Thunderclap', note: 'Costs rage' },
];

/** Diablo Immortal's corner: the cluster sits in the bottom-right corner (270 × 236), Strike big in the corner and the
 *  three 70 px slots in an arc round its upper left, 118 px from its centre at 186°, 135° and 75°, spread round Strike
 *  from its left to above it. Block at 186° leaves the same 31 px gap to Charge as to Strike (chord 2·118·sin(25.5°)
 *  ≈ 101 px less 70, against 118 less 52 + 35), and sits clear of the XP bar. (Overpower has no button: Strike turns gold when it's ready.) Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 270, h: 236 };
export const STRIKE = { x: 192, y: 80, size: 104 };
export const SLOTS = [186, 135, 75].map(deg => ({
  x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * 118),
  y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * 118),
}));
export const SLOT_SIZE = 70;
/** The fighting-style button (shown once you have the weapons for a second style): smaller, to the left of Charge and
 *  above Block, clear of both by 8 px or more. Tap to switch to the next style. */
export const STYLE_BTN = { x: 30, y: 150, size: 56 };

/** Which ability sits in which slot: the third holds the rage ability (Whirlwind). */
export const DEFAULT_LAYOUT: (Ability | null)[] = ['block', 'charge', 'thunderclap'];
