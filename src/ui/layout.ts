// The button cluster, Diablo Immortal style: a big Strike in the middle of the cluster, ability slots in an arc round
// its top. Which ability sits in which slot is the player's choice (Pause → Abilities), saved in the browser.

export type Ability = 'block' | 'charge' | 'overpower';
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

/** Slot centres in px from the cluster's bottom-left corner (the cluster is 300 × 214). Strike sits at (150, 70),
 *  104 px across; the four 70 px slots sit 104 px from its centre, at 180°, 128°, 52° and 0°. */
export const CLUSTER = { w: 300, h: 214 };
export const STRIKE = { x: 150, y: 70, size: 104 };
export const SLOTS = [180, 128, 52, 0].map(deg => ({
  x: Math.round(STRIKE.x + Math.cos(deg * Math.PI / 180) * 104),
  y: Math.round(STRIKE.y + Math.sin(deg * Math.PI / 180) * 104),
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
