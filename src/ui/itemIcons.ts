// Item icons (game-icons.net, credited): the piece's shape on a dark square, tinted by its class (Recruit's worn iron,
// Iron, Steel, Knight's blued steel, Reinforced dark steel, Champion's gold), framed in the item's rarity colour (green
// or blue). Empty slots show the shape faintly.
import { bracketOf, type GearSlot, type Item } from '../engine/loot';
import { GAME_ICONS } from './gameIcons';

/** Each class's metal, light to dark (the same colours as the armour on the warrior: BRACKET_METAL in gearLook.ts). */
export const TINT: [string, string][] = [
  ['#b8a690', '#5a4a3a'], ['#c0c4c8', '#585e66'], ['#eef2f6', '#7a8590'],
  ['#c8d8f0', '#3e5272'], ['#8a8e98', '#2a2c32'], ['#f6e0a0', '#8a6420'],
];
/** The icon for an item: its slot's shape, a weapon's by its type. */
const iconKey = (it: Item) => (it.kind === 'one' ? (it.weapon === 'sword' ? 'weapon' : `one_${it.weapon}`) : it.kind === 'two' ? `two_${it.weapon}` : it.kind === 'ranged' ? `ranged_${it.weapon}` : it.material === 'leather' ? `l_${it.kind}` : it.kind);
const SLOT_ICON: Record<GearSlot, string> = { head: 'head', shoulders: 'shoulders', chest: 'chest', hands: 'hands', legs: 'legs', feet: 'feet', main: 'weapon', off: 'weapon', shield: 'shield', two: 'two_sword', ranged: 'ranged_bow', quiver: 'quiver' };

/** An item's icon, `size` px square. */
export function itemIcon(it: Item, size = 56): string {
  const b = bracketOf(it.level), [a, c] = TINT[b];
  return `<span class="iicon ${it.rarity ?? 'green'}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 512 512" style="fill:url(#g${b})"><defs><linearGradient id="g${b}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><path d="${GAME_ICONS[iconKey(it)]}"/></svg></span>`;
}

/** An empty slot: the shape, faint. */
export function slotIcon(slot: GearSlot, size = 56): string {
  return `<span class="iicon empty" style="width:${size}px;height:${size}px"><svg viewBox="0 0 512 512"><path d="${GAME_ICONS[SLOT_ICON[slot]]}"/></svg></span>`;
}
