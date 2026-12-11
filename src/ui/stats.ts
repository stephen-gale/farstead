// Lifetime stats, kept in the browser: the character's (`warrior-stats`) and the account's (`warrior-account`, every
// character rolled up, kept after one is deleted). The Stats screen shows time played and enemies defeated (by type)
// for each; the rest is recorded in case it's wanted later.
import type { GameEvent, State } from '../engine/types';
import { markSaved } from './cloud';

export interface Stats {
  timePlayed: number; // seconds in runs (not paused or on menus)
  enemiesDefeated: number;
  runs: number;
  runsCompleted: number; // Chieftain killed
  fastestRun: number; // seconds, 0 = none yet
  deaths: number;
  bossesSlain: number;
  bestLevel: number;
  mostKillsInRun: number;
  longestRun: number; // seconds
  parries: number;
  overpowers: number;
  charges: number;
  crits: number;
  damageDealt: number;
  damageTaken: number;
  kills: Record<string, number>; // by enemy type
  itemsFound: number;
  shrinesUsed: number;
}

const KEY = 'warrior-stats';
const empty = (): Stats => ({ timePlayed: 0, enemiesDefeated: 0, runs: 0, runsCompleted: 0, fastestRun: 0, deaths: 0, bossesSlain: 0, bestLevel: 1, mostKillsInRun: 0,
  longestRun: 0, parries: 0, overpowers: 0, charges: 0, crits: 0, damageDealt: 0, damageTaken: 0, kills: {}, itemsFound: 0, shrinesUsed: 0 });

export function loadStats(): Stats {
  try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return empty(); }
}

/** Account-wide stats (`warrior-account`): every character's, rolled up and kept for good, even after a character is
 *  deleted. The first time, it's made from every character there is (the one in play and the roster's). */
export const ACCOUNT_KEY = 'warrior-account';
/** One set of stats added into another: counts summed, bests kept. */
export function rollUp(into: Stats, s: Partial<Stats>) {
  const sums = ['timePlayed', 'enemiesDefeated', 'runs', 'runsCompleted', 'deaths', 'bossesSlain', 'parries', 'overpowers', 'charges', 'crits', 'damageDealt', 'damageTaken', 'itemsFound', 'shrinesUsed'] as const;
  for (const k of sums) into[k] += s[k] ?? 0;
  into.bestLevel = Math.max(into.bestLevel, s.bestLevel ?? 1);
  into.mostKillsInRun = Math.max(into.mostKillsInRun, s.mostKillsInRun ?? 0);
  into.longestRun = Math.max(into.longestRun, s.longestRun ?? 0);
  if (s.fastestRun) into.fastestRun = into.fastestRun ? Math.min(into.fastestRun, s.fastestRun) : s.fastestRun;
  for (const [k, v] of Object.entries(s.kills ?? {})) into.kills[k] = (into.kills[k] ?? 0) + v;
  return into;
}
function loadAccount(): Stats {
  try {
    const kept = localStorage.getItem(ACCOUNT_KEY);
    if (kept) return { ...empty(), ...JSON.parse(kept) };
    const a = rollUp(empty(), loadStats());
    const roster = JSON.parse(localStorage.getItem('warrior-roster') ?? 'null') as { chars?: Record<string, { stats: string | null }> } | null;
    for (const c of Object.values(roster?.chars ?? {})) if (c.stats) rollUp(a, JSON.parse(c.stats) as Partial<Stats>);
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
    return a;
  } catch { return empty(); }
}

let stats = loadStats();
let account = loadAccount();
let dirty = false;
export const getStats = () => stats;
export const getAccountStats = () => account;
/** Both: the character's and the account's (every change goes to both). */
const both = () => [stats, account];

let frozen = false;
/** Stop saving (another save is about to be loaded in its place). */
export const freezeStats = () => { frozen = true; };

export function saveStats() {
  if (!dirty || frozen) return;
  try { localStorage.setItem(KEY, JSON.stringify(stats)); localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account)); dirty = false; markSaved(); } catch { /* storage unavailable */ }
}

/** Record what a tick's events say about the run. */
export function track(events: GameEvent[], s: State) {
  for (const e of events) {
    for (const st of both()) switch (e.type) {
      case 'kill': {
        st.enemiesDefeated++;
        const type = s.enemies.find(x => x.id === e.id)?.type ?? 'unknown';
        st.kills[type] = (st.kills[type] ?? 0) + 1;
        break;
      }
      case 'hit': st.damageDealt += e.damage; if (e.crit) st.crits++; break;
      case 'hurt': st.damageTaken += e.damage; break;
      case 'blocked': st.damageTaken += e.damage; break;
      case 'parry': st.parries++; break;
      case 'overpower': st.overpowers++; break;
      case 'charge': st.charges++; break;
      case 'bossDown': st.bossesSlain++; break;
      case 'levelUp': st.bestLevel = Math.max(st.bestLevel, e.level); break;
      case 'pickup': st.itemsFound++; break;
      case 'shrine': st.shrinesUsed++; break;
      default: continue;
    }
    dirty = true;
  }
}

export function trackTime(seconds: number) { for (const st of both()) st.timePlayed += seconds; dirty = true; }
export function trackRunStart() { for (const st of both()) st.runs++; dirty = true; saveStats(); }
export function trackRunEnd(s: State, seconds: number, died: boolean, completed = false) {
  for (const st of both()) {
    if (died) st.deaths++;
    if (completed) { st.runsCompleted++; st.fastestRun = st.fastestRun ? Math.min(st.fastestRun, seconds) : seconds; }
    st.mostKillsInRun = Math.max(st.mostKillsInRun, s.kills);
    st.longestRun = Math.max(st.longestRun, seconds);
  }
  dirty = true; saveStats();
}

/** "1 h 23 m", "12 m 05 s", "45 s". */
export function formatTime(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = Math.floor(sec % 60);
  return h ? `${h} h ${m} m` : m ? `${m} m ${String(s).padStart(2, '0')} s` : `${s} s`;
}
