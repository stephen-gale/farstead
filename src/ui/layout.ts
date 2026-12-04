// The button cluster, Diablo Immortal style: a big Strike in the bottom-right corner, ability slots in an arc round
// it. Which ability sits in which slot is the player's choice (Pause → Abilities), saved in the browser.

export type Ability = 'block' | 'charge' | 'overpower';
import type { ClassId } from '../engine/tuning';
/** What each slot is called for each class (the Mage's spells sit in the Warrior's slots). */
export const NAMES: Record<ClassId, Record<Ability | 'strike', string>> = {
  warrior: { strike: 'Strike', block: 'Block', charge: 'Charge', overpower: 'Overpower' },
  mage: { strike: 'Frost Bolt', block: 'Arcane Shield', charge: 'Blink', overpower: 'Fire Blast' },
};
export const MAGE_ICONS: Record<Ability | 'strike', string> = {
  strike: '<svg viewBox="0 0 24 24"><path d="M11 1h2v5l3-2 1 2-4 2.5V11h3.5L19 7l2 1-2 3h3v2h-3l2 3-2 1-2.5-4H13v3.5L17 18l-1 2-3-2v5h-2v-5l-3 2-1-2 4-2.5V13H7.5L5 17l-2-1 2-3H2v-2h3L3 8l2-1 2.5 4H11V7.5L7 6l1-2 3 2z"/></svg>',
  block: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm0 3a7 7 0 110 14 7 7 0 010-14z"/><circle cx="12" cy="12" r="3"/></svg>',
  charge: '<svg viewBox="0 0 24 24"><path d="M12 2c3 3 1 5 3 7s5 0 5 4a8 8 0 01-16 0c0-4 3-6 3-6s0 3 2 3c-1-3 0-6 3-8z" opacity=".35"/><path d="M4 12h9l-3-4h3l5 4-5 4h-3l3-4H4z"/></svg>',
  overpower: '<svg viewBox="0 0 24 24"><path d="M12 1c4 4 1 7 4 9 1-2 3-3 3-3s2 3 2 6a9 9 0 01-18 0c0-4 3-7 3-7s0 4 3 4c-2-4 0-7 3-9z"/></svg>',
};
export const ICONS: Record<Ability | 'strike', string> = {
  strike: '<svg viewBox="0 0 24 24"><path d="M19 2l3 0 0 3-9.5 9.5 1.5 1.5-1.5 1.5-1.8-1.8L6 20l-2 2-2-2 2-2 4.3-4.7-1.8-1.8L8 10l1.5 1.5z"/></svg>',
  block: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/></svg>',
  charge: '<svg viewBox="0 0 24 24"><path d="M4 12h11l-4-5h3l6 5-6 5h-3l4-5H4z"/></svg>',
  overpower: '<svg viewBox="0 0 24 24"><path d="M12 2l2.4 6.2L21 9l-5 4.3L17.6 20 12 16.6 6.4 20 8 13.3 3 9l6.6-.8z"/></svg>',
};
export const ABILITIES: { id: Ability; name: string; note: string }[] = [
  { id: 'block', name: 'Block', note: 'Parry on NOW' },
  { id: 'charge', name: 'Charge', note: 'Rush and stun' },
  { id: 'overpower', name: 'Overpower', note: 'After a parry' },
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

export type Layout = (Ability | null)[];
const KEY = 'warrior-slots';
export const DEFAULT_LAYOUT: Layout = ['block', 'overpower', 'charge', null];

export function loadLayout(): Layout {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(raw) && raw.length === SLOTS.length) {
      const seen = new Set<string>();
      const ok = raw.map((a: unknown) => (typeof a === 'string' && ABILITIES.some(x => x.id === a) && !seen.has(a) && seen.add(a) ? a as Ability : null));
      // Any ability missing from the saved layout goes into the first empty slot.
      for (const a of ABILITIES) if (!ok.includes(a.id)) { const i = ok.indexOf(null); if (i >= 0) ok[i] = a.id; }
      return ok;
    }
  } catch { /* storage unavailable */ }
  return [...DEFAULT_LAYOUT];
}

export function saveLayout(l: Layout) {
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* storage unavailable */ }
}

/** Put an ability (or nothing) in a slot; if it was in another slot, whatever was here moves there. */
export function assign(l: Layout, slot: number, ability: Ability | null): Layout {
  const out = [...l];
  const from = ability ? out.indexOf(ability) : -1;
  if (from >= 0) out[from] = out[slot];
  out[slot] = ability;
  return out;
}
