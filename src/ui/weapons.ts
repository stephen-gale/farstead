// The weapon you see in the warrior's hand: the one he has on, from the Fantasy Weapons pack (same scale and grip as
// his own sword, which shows when he has none).
import * as THREE from 'three';
import type { Item } from '../engine/loot';
import type { Figure } from './models';
import { propGroup } from './world';

/** Which model each weapon shows as: greens by their base name, blues by their own. */
const MODELS: [string, string][] = [
  ['Chipped Sword', 'fw_sword_a'], ['Soldier\'s Longsword', 'fw_sword_c'], ['Runed Broadsword', 'fw_sword_b'],
  ['Gloomreaver', 'fw_sword_d'], ['Bonesplitter', 'fw_axe_b'], ['Ruinbringer', 'fw_hammer_b'],
  ['Stormcleaver', 'fw_axe_c'], ['Warlord\'s Edge', 'fw_sword_e'],
];

export const weaponModel = (item?: Item | null) => (item ? MODELS.find(([n]) => item.name.startsWith(n))?.[1] ?? null : null);

/** Put `item` in the figure's right hand (or his own sword back if there's none). */
export function wield(f: Figure, item?: Item | null) {
  // (the hand is whatever holds his own sword: three.js loads the bone 'handslot.r' as 'handslotr')
  const own = f.body.getObjectByName('1H_Sword'), hand = own?.parent ?? f.body.getObjectByName('handslotr');
  if (!hand) return;
  const kind = weaponModel(item);
  const old = hand.getObjectByName('wielded');
  if ((old?.userData.kind ?? null) === kind) return;
  if (old) hand.remove(old);
  if (own) own.visible = !kind;
  if (!kind) return;
  void propGroup(kind).then(g => {
    if (weaponModel(item) !== kind || hand.getObjectByName('wielded')) return;
    g.name = 'wielded'; g.userData.kind = kind;
    g.rotation.y = Math.PI; // (as his own sword sits)
    g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    hand.add(g);
  }).catch(() => { if (own) own.visible = true; });
}
