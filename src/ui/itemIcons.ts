// Our own item icons: the piece's shape on a dark square, tinted by what it's made of (padded cloth, chain, banded
// steel), framed in the item's rarity colour (green or blue). Empty slots show the shape faintly.
import type { GearSlot, Item } from '../engine/loot';

const SHAPE: Record<GearSlot, string> = {
  weapon: '<path d="M19 2h3v3l-9.5 9.5 1.5 1.5-1.5 1.5-1.8-1.8L6 20l-2 2-2-2 2-2 4.3-4.7-1.8-1.8L8 10l1.5 1.5z"/>',
  head: '<path d="M12 3c-5 0-8 3.6-8 8.5V17h3v-4h10v4h3v-5.5C20 6.6 17 3 12 3z"/><path d="M11 13h2v7h-2z"/><path d="M4 17h5v3H4zM15 17h5v3h-5z"/>',
  chest: '<path d="M8 3l4 2 4-2 5 3-2 5-2-1v11H7V10l-2 1-2-5z"/><path fill="#0004" d="M11.2 6h1.6v14h-1.6z"/>',
  hands: '<path d="M7 21v-6L4.5 10.5a1.3 1.3 0 012.2-1.4L8 11V4.5a1.3 1.3 0 012.6 0V10h.6V3.3a1.3 1.3 0 012.6 0V10h.6V4.3a1.3 1.3 0 012.6 0V11h.4V7a1.3 1.3 0 012.6 0v7.5c0 2.5-1 4.5-3 6.5z"/>',
  legs: '<path d="M6 3h12l1 18h-5l-2-11-2 11H5z"/><path fill="#0004" d="M6 3h12v2.5H6z"/>',
  feet: '<path d="M7 3h6v10l7 3c1 .4 1.5 1.3 1.5 2.3V21H3v-4l2-1z"/><path fill="#0004" d="M3 19h18.5v2H3z"/>',
};

/** Padded (item levels 1–9), chain (10–19), banded (20+). */
const TINT: [string, string][] = [['#c89a68', '#6a4422'], ['#c8d0d8', '#5a6470'], ['#f0e0a0', '#8a6a28']];
const tier = (level: number) => (level < 10 ? 0 : level < 20 ? 1 : 2);

/** An item's icon, `size` px square. */
export function itemIcon(it: Item, size = 56): string {
  const [a, b] = TINT[tier(it.level)];
  return `<span class="iicon ${it.rarity ?? 'green'}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 24 24" style="fill:url(#g${tier(it.level)})"><defs><linearGradient id="g${tier(it.level)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${SHAPE[it.slot]}</svg></span>`;
}

/** An empty slot: the shape, faint. */
export function slotIcon(slot: GearSlot, size = 56): string {
  return `<span class="iicon empty" style="width:${size}px;height:${size}px"><svg viewBox="0 0 24 24">${SHAPE[slot]}</svg></span>`;
}
