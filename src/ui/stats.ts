// Lifetime stats, kept in the browser (`warrior-stats`). The Stats screen shows only time played and enemies
// defeated; the rest is recorded in case it's wanted later.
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

let stats = loadStats();
let dirty = false;
export const getStats = () => stats;

let frozen = false;
/** Stop saving (another save is about to be loaded in its place). */
export const freezeStats = () => { frozen = true; };

export function saveStats() {
  if (!dirty || frozen) return;
  try { localStorage.setItem(KEY, JSON.stringify(stats)); dirty = false; markSaved(); } catch { /* storage unavailable */ }
}

/** Record what a tick's events say about the run. */
export function track(events: GameEvent[], s: State) {
  for (const e of events) {
    switch (e.type) {
      case 'kill': {
        stats.enemiesDefeated++;
        const type = s.enemies.find(x => x.id === e.id)?.type ?? 'unknown';
        stats.kills[type] = (stats.kills[type] ?? 0) + 1;
        break;
      }
      case 'hit': stats.damageDealt += e.damage; if (e.crit) stats.crits++; break;
      case 'hurt': stats.damageTaken += e.damage; break;
      case 'blocked': stats.damageTaken += e.damage; break;
      case 'parry': stats.parries++; break;
      case 'overpower': stats.overpowers++; break;
      case 'charge': stats.charges++; break;
      case 'bossDown': stats.bossesSlain++; break;
      case 'levelUp': stats.bestLevel = Math.max(stats.bestLevel, e.level); break;
      case 'pickup': stats.itemsFound++; break;
      case 'shrine': stats.shrinesUsed++; break;
      default: continue;
    }
    dirty = true;
  }
}

export function trackTime(seconds: number) { stats.timePlayed += seconds; dirty = true; }
export function trackRunStart() { stats.runs++; dirty = true; saveStats(); }
export function trackRunEnd(s: State, seconds: number, died: boolean, completed = false) {
  if (died) stats.deaths++;
  if (completed) { stats.runsCompleted++; stats.fastestRun = stats.fastestRun ? Math.min(stats.fastestRun, seconds) : seconds; }
  stats.mostKillsInRun = Math.max(stats.mostKillsInRun, s.kills);
  stats.longestRun = Math.max(stats.longestRun, seconds);
  dirty = true; saveStats();
}

/** "1 h 23 m", "12 m 05 s", "45 s". */
export function formatTime(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = Math.floor(sec % 60);
  return h ? `${h} h ${m} m` : m ? `${m} m ${String(s).padStart(2, '0')} s` : `${s} s`;
}
