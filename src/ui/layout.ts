// The button cluster, Diablo Immortal style: a big Strike in the bottom-right corner, ability slots in an arc round
// it.

export type Ability = 'block' | 'charge' | 'overpower' | 'thunderclap';
/** What each slot is called. */
export const NAMES: Record<Ability | 'strike', string> = { strike: 'Strike', block: 'Block', charge: 'Charge', overpower: 'Overpower', thunderclap: 'Thunderclap' };
export const ICONS: Record<Ability | 'strike', string> = {
  strike: '<svg viewBox="0 0 24 24"><path d="M19 2l3 0 0 3-9.5 9.5 1.5 1.5-1.5 1.5-1.8-1.8L6 20l-2 2-2-2 2-2 4.3-4.7-1.8-1.8L8 10l1.5 1.5z"/></svg>',
  block: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/></svg>',
  // Two chevrons pointing up: forward, fast.
  charge: '<svg viewBox="0 0 24 24"><path d="M2 11L12 2l10 9v4.5l-10-9-10 9z"/><path d="M2 19l10-9 10 9v4.5l-10-9-10 9z"/></svg>',
  overpower: '<svg viewBox="0 0 24 24"><path d="M12 2l2.4 6.2L21 9l-5 4.3L17.6 20 12 16.6 6.4 20 8 13.3 3 9l6.6-.8z"/></svg>',
  // A lightning bolt striking the ground, with the shockwave either side.
  thunderclap: '<svg viewBox="0 0 24 24"><path d="M13 1L6 12h5l-2 7 8-11h-5l3-7z"/><path d="M1 20c3-2 5-2 7-1v2c-2-1-4-1-7 1zM23 20c-3-2-5-2-7-1v2c2-1 4-1 7 1z"/><path d="M5 23h14v-1.6H5z"/></svg>',
};
export const ABILITIES: { id: Ability; name: string; note: string }[] = [
  { id: 'block', name: 'Block', note: 'Parry on NOW' },
  { id: 'charge', name: 'Charge', note: 'Rush and stun' },
  { id: 'overpower', name: 'Overpower', note: 'After a parry' },
  { id: 'thunderclap', name: 'Thunderclap', note: 'Costs rage' },
];

/** Diablo Immortal's corner: the cluster sits in the bottom-right corner (270 × 236), Strike big in the corner and the
 *  four 70 px slots in an arc round its upper left, 118 px from its centre at 195°, 155°, 115° and 75° (40° apart, so
 *  neighbouring slots clear each other). Positions are centres in px from the cluster's bottom-left corner. */
export const CLUSTER = { w: 270, h: 236 };
export const STRIKE = { x: 192, y: 80, size: 104 };
export const SLOTS = [195, 155, 115, 75].map(deg => ({
  x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * 118),
  y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * 118),
}));
export const SLOT_SIZE = 70;

/** Which ability sits in which slot: the fourth holds the rage ability (Thunderclap, the only one so far). */
export const DEFAULT_LAYOUT: (Ability | null)[] = ['overpower', 'block', 'charge', 'thunderclap'];
