// The run in progress, kept in the browser (`warrior-run`) so closing the app, or the phone unloading it, doesn't lose
// it: the game's whole state (the engine's state is plain data) plus the bits main.ts keeps beside it. Saved when you
// pause or leave the app, after each quest and every 10 s of play; cleared when the run ends. Bump RUN_VERSION when
// the engine's State changes shape: an older save is then dropped rather than loaded wrong.
import type { State } from '../engine/types';
import { markSaved } from './cloud';
import { activeId } from './roster';

const KEY = 'warrior-run';
export const RUN_VERSION = 19; // 19: quest givers in town, the Hearthstone (givers, hearthT); 18: the open desert (its camps changed); 17: big chunks, landmarks (the camps changed); 16: no Dash, Concussive Shot's cooldown; 15: classes (cls; the Archer's shots, trap, dash); 14: quest rewards come to you (loot.reward); 13: Sunder Armour (enemies' sunderT); 12: WoW-style combat (auto attack, abilities, GCD, hit tables, bleeds); 11: plate gear, fighting styles (kit, style); 10: bosses wait in lairs for their own quests; 9: the horse; 8: places named per run; 7: the town you set out from; 6: the snowfields, a boss for each; 5: the map opened up; 4: the guide timer went; 3: the world became a chunk grid

/** char: whose run it is (the roster's id), so it's never carried on by another character. */
export interface RunSave { v: number; state: State; runTime: number; runLost: number; char?: string | null }

export function saveRun(r: Omit<RunSave, 'v'>) {
  try { localStorage.setItem(KEY, JSON.stringify({ v: RUN_VERSION, char: activeId(), ...r })); markSaved(); } catch { /* storage unavailable */ }
}

export function loadRun(): RunSave | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RunSave | null;
    const me = activeId();
    return r && r.v === RUN_VERSION && r.state?.phase === 'fight' && !(r.char && me && r.char !== me) ? r : null; // (another character's: never)
  } catch { return null; }
}

export function clearRun() {
  try { if (localStorage.getItem(KEY) !== null) { localStorage.removeItem(KEY); markSaved(); } } catch { /* storage unavailable */ }
}
