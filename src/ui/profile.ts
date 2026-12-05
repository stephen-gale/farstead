import type { RageAbility } from '../engine/tuning';
// The character, kept between runs in the browser: level and XP, talents, gear worn and the bag (items go in as
// they're picked up), the run level picked and the best run level completed.
import { GEAR_SLOTS, gearFx, type GearSlot, type Item } from '../engine/loot';
import { MAX_LEVEL, RUN, runOpen, validTalents, type Build, type Talents } from '../engine/talents';
import type { State } from '../engine/types';

const KEY = 'warrior-character';
export const BAG_SIZE = 24;

export interface Profile {
  level: number; xp: number; talents: Talents;
  worn: Partial<Record<GearSlot, Item>>; bag: Item[]; nextItem: number;
  runLevel: number; bestRun: number; // best run level completed (0: none yet)
  rageAbility?: RageAbility; // which rage ability sits in the fourth slot (Thunderclap unless chosen)
  upgrade?: boolean; // an item better than what's worn has gone in the bag since the Character screen was last open (the dot)
}

const fresh = (): Profile => ({ level: 1, xp: 0, talents: {}, worn: {}, bag: [], nextItem: 1, runLevel: 1, bestRun: 0 });

export function loadProfile(): Profile {
  try {
    const p = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Profile;
    p.level = Math.max(1, Math.min(MAX_LEVEL, p.level));
    p.talents = validTalents(p.talents, p.level);
    if (!runOpen(p.runLevel, p.level, p.bestRun)) p.runLevel = 1;
    return p;
  } catch { return fresh(); }
}

export function saveProfile(p: Profile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}

export const worn = (p: Profile) => GEAR_SLOTS.map(s => p.worn[s]).filter((x): x is Item => !!x);

/** What the character takes into a run. */
export const buildOf = (p: Profile): Build => ({ level: p.level, xp: p.xp, runLevel: p.runLevel, rageAbility: p.rageAbility ?? 'thunderclap', talents: p.talents, gear: gearFx(worn(p)) });

/** An item picked up (straight away, mid-run): it goes on if its slot is empty, otherwise into the bag; with the
 *  bag full it's lost. */
export function addItem(p: Profile, it: Item): 'worn' | 'bag' | 'lost' {
  const item = { ...it, id: p.nextItem++ };
  let where: 'worn' | 'bag' | 'lost' = 'lost';
  if (!p.worn[item.slot]) { p.worn[item.slot] = item; where = 'worn'; }
  else if (p.bag.length < BAG_SIZE) { p.bag.push(item); where = 'bag'; if (compare(p, item) === 'up') p.upgrade = true; }
  saveProfile(p);
  return where;
}

/** After a run (finished, died or quit): keep the level and XP, and note a completed run level. */
export function absorb(p: Profile, s: State, completed: boolean) {
  p.level = s.level; p.xp = s.xp;
  if (completed) p.bestRun = Math.max(p.bestRun, s.runLevel);
  saveProfile(p);
}

/** Wear an item from the bag; what was worn goes into its place in the bag. */
export function equip(p: Profile, id: number) {
  const k = p.bag.findIndex(i => i.id === id);
  if (k < 0) return;
  const item = p.bag[k], old = p.worn[item.slot];
  p.worn[item.slot] = item;
  if (old) p.bag[k] = old; else p.bag.splice(k, 1);
  saveProfile(p);
}

export function discard(p: Profile, id: number) {
  p.bag = p.bag.filter(i => i.id !== id);
  saveProfile(p);
}

/** How an item in the bag compares with what's worn in its slot, by item level: up, down or the same. */
export const compare = (p: Profile, it: Item): 'up' | 'down' | 'same' => {
  const w = p.worn[it.slot];
  return !w || it.level > w.level ? 'up' : it.level < w.level ? 'down' : 'same';
};

/** Sell trash: get rid of every green in the bag with a lower item level than what's worn in its slot (blues are
 *  kept). Returns how many went. */
export function sellTrash(p: Profile): number {
  const before = p.bag.length;
  p.bag = p.bag.filter(it => it.rarity === 'blue' || compare(p, it) !== 'down');
  saveProfile(p);
  return before - p.bag.length;
}

/** The next run level, and what it takes to open it (for the home screen). */
export function nextRun(p: Profile): { n: number; level: number; done: boolean } | null {
  const n = p.runLevel + 1;
  if (n > RUN.max) return null;
  return { n, level: RUN.level(n), done: p.bestRun >= n - 1 };
}
