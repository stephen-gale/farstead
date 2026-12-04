import type { EnemyType } from './tuning';

export interface Vec { x: number; z: number }

export type PlayerAction =
  | { kind: 'none' }
  | { kind: 'swing'; step: number; t: number; target: number | null; hit: boolean }
  | { kind: 'charge'; t: number; target: number | null; dir: Vec; hit: boolean }
  | { kind: 'recover'; t: number; dur: number }
  | { kind: 'overpower'; t: number; target: number | null; hit: boolean };

export interface Player {
  pos: Vec; vel: Vec; facing: number; hp: number;
  action: PlayerAction;
  blocking: boolean; blockT: number;
  chargeCd: number; overpowerT: number; invuln: number;
  queued: boolean; grace: number; lastStep: number;
}

export type EnemyState = 'spawn' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'stunned' | 'staggered' | 'dead';

export interface Enemy {
  id: number; type: EnemyType;
  pos: Vec; knock: Vec; facing: number; hp: number; maxHp: number;
  state: EnemyState; t: number; cd: number; token: boolean;
  orbit: number; // which way it circles while waiting
}

export type Phase = 'fight' | 'clear' | 'dead';

export interface State {
  tick: number; seed: number;
  room: number; phase: Phase;
  player: Player; enemies: Enemy[]; nextId: number;
}

export interface Input {
  move: Vec; // drag to move, length 0..1, screen up = -z
  strike: boolean; // held: swing, chaining the combo
  block: boolean; // held
  charge: boolean; // pressed this tick
  overpower: boolean; // pressed this tick
}

export type GameEvent =
  | { type: 'swing'; step: number }
  | { type: 'hit'; id: number; damage: number; pos: Vec; heavy: boolean; hitstop: number; kind: 'strike' | 'charge' | 'overpower' }
  | { type: 'kill'; id: number; pos: Vec }
  | { type: 'charge' }
  | { type: 'windup'; id: number }
  | { type: 'enemySwing'; id: number }
  | { type: 'hurt'; damage: number }
  | { type: 'blocked'; id: number; damage: number }
  | { type: 'parry'; id: number; pos: Vec }
  | { type: 'overpowerReady' }
  | { type: 'overpower' }
  | { type: 'spawn'; id: number }
  | { type: 'clear' }
  | { type: 'exit' }
  | { type: 'die' };
