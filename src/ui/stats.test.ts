import { describe, expect, it } from 'vitest';
import { rollUp, type Stats } from './stats';

describe('account stats', () => {
  it('roll every character up: counts summed, bests kept', () => {
    const base = (): Stats => ({ timePlayed: 0, enemiesDefeated: 0, runs: 0, runsCompleted: 0, fastestRun: 0, deaths: 0, bossesSlain: 0, bestLevel: 1, mostKillsInRun: 0,
      longestRun: 0, parries: 0, overpowers: 0, charges: 0, crits: 0, damageDealt: 0, damageTaken: 0, kills: {}, itemsFound: 0, shrinesUsed: 0 });
    const a = rollUp(rollUp(base(), { timePlayed: 60, enemiesDefeated: 5, bestLevel: 7, fastestRun: 300, kills: { wolf: 3 } }), { timePlayed: 30, enemiesDefeated: 2, bestLevel: 4, fastestRun: 200, kills: { wolf: 1, rat: 1 } });
    expect([a.timePlayed, a.enemiesDefeated, a.bestLevel, a.fastestRun, a.kills]).toEqual([90, 7, 7, 200, { wolf: 4, rat: 1 }]);
  });
});
