import type { EnemyType } from './tuning';

/** Each room's enemies. After the last room it loops, a little tougher each time round. */
export const ROOMS: EnemyType[][] = [
  ['goblin', 'goblin', 'goblin', 'goblin'],
  ['minion', 'minion', 'goblin', 'goblin', 'goblin'],
  ['brute', 'minion', 'minion'],
  ['goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'goblin', 'minion'],
  ['brute', 'brute', 'goblin', 'goblin', 'minion'],
];

/** Health multiplier for a room: +15% each time round the loop. */
export const roomScale = (room: number) => 1 + Math.floor(room / ROOMS.length) * 0.15;
