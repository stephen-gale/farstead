// Item icons (game-icons.net, credited): the piece's shape on a dark square, tinted by what it's made of (padded cloth, chain, banded
// steel), framed in the item's rarity colour (green or blue). Empty slots show the shape faintly.
import type { GearSlot, Item } from '../engine/loot';
import { GAME_ICONS } from './gameIcons';


/** Padded (item levels 1–9), chain (10–19), banded (20+). */
const TINT: [string, string][] = [['#c89a68', '#6a4422'], ['#c8d0d8', '#5a6470'], ['#f0e0a0', '#8a6a28']];
const tier = (level: number) => (level < 10 ? 0 : level < 20 ? 1 : 2);

/** An item's icon, `size` px square. */
export function itemIcon(it: Item, size = 56): string {
  const [a, b] = TINT[tier(it.level)];
  return `<span class="iicon ${it.rarity ?? 'green'}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 512 512" style="fill:url(#g${tier(it.level)})"><defs><linearGradient id="g${tier(it.level)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path d="${GAME_ICONS[it.slot]}"/></svg></span>`;
}

/** An empty slot: the shape, faint. */
export function slotIcon(slot: GearSlot, size = 56): string {
  return `<span class="iicon empty" style="width:${size}px;height:${size}px"><svg viewBox="0 0 512 512"><path d="${GAME_ICONS[slot]}"/></svg></span>`;
}
