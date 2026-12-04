import type { PerkId } from './perks';
import type { ClassId, EnemyType } from './tuning';

export interface Vec { x: number; z: number }

export type PlayerAction =
  | { kind: 'none' }
  | { kind: 'swing'; step: number; t: number; target: number | null; hit: boolean }
  | { kind: 'charge'; t: number; target: number | null; dir: Vec; hit: boolean }
  | { kind: 'recover'; t: number; dur: number }
  | { kind: 'overpower'; t: number; target: number | null; hit: boolean }
  // The Mage: casting a Frost Bolt, or a Fire Blast.
  | { kind: 'cast'; t: number; target: number | null; fired: boolean }
  | { kind: 'blast'; t: number; target: number | null; hit: boolean };

/** Anything flying: the Mage's Frost Bolts, archers' bolts, skeleton mages' fireballs, and shots parried back. */
export interface Shot {
  id: number; kind: 'frost' | 'bolt' | 'fireball';
  mine: boolean; // the player's (or reflected by the player)
  owner: number; // who fired it (an enemy id, or 0 for the player)
  pos: Vec; vel: Vec; damage: number; life: number;
  pierce: number; hit: number[]; // enemies it has already hit
}

export interface Player {
  pos: Vec; vel: Vec; facing: number; hp: number; maxHp: number;
  calm: number; // seconds since last hurt (health comes back after a while)
  action: PlayerAction;
  blocking: boolean; blockT: number;
  sincePress: number; // seconds since Block was last pressed: every press opens the parry window, held or not
  chargeCd: number; overpowerT: number; invuln: number;
  queued: boolean; grace: number; lastStep: number;
}

export type EnemyState = 'spawn' | 'idle' | 'home' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'stunned' | 'staggered' | 'dead';

export interface Enemy {
  id: number; type: EnemyType; camp: number; home: Vec;
  pos: Vec; knock: Vec; facing: number; hp: number; maxHp: number;
  state: EnemyState; t: number; cd: number; token: boolean;
  orbit: number; // which way it circles while waiting
  slow: number; // seconds left of being slowed (Frost Bolt)
}

export type Phase = 'fight' | 'dead' | 'won'; // won: the Chieftain is dead and the run is complete

/** A camp sleeps until you come near, wakes (its enemies rise), and once cleared comes back after a while. */
export interface CampState { id: number; status: 'dormant' | 'awake' | 'cleared'; timer: number }

export interface State {
  tick: number; seed: number; worldSeed: number; cls: ClassId;
  shots: Shot[];
  phase: Phase; camps: CampState[];
  /** This run's progress: level and XP, upgrades taken, kills, and the rift towards the next Chieftain. */
  level: number; xp: number; perks: Partial<Record<PerkId, number>>; kills: number;
  killsBy: Partial<Record<EnemyType, number>>; // this run's kills by type
  rift: { camps: number; need: number; boss: number | null; round: number }; // camps cleared towards the Chieftain
  /** Upgrades on offer after a level-up; the fight waits while these are shown. `pending` = more level-ups to come. */
  choices: PerkId[] | null; pending: number;
  player: Player; enemies: Enemy[]; nextId: number;
}

export interface Input {
  move: Vec; // drag to move, length 0..1, screen up = -z
  strike: boolean; // held: swing, chaining the combo
  block: boolean; // held
  blockTap: boolean; // pressed this tick (so quick taps and spamming count)
  charge: boolean; // pressed this tick
  overpower: boolean; // pressed this tick
}

export type GameEvent =
  | { type: 'swing'; step: number }
  | { type: 'hit'; id: number; damage: number; pos: Vec; heavy: boolean; hitstop: number; kind: HitKind; crit: boolean }
  | { type: 'shot'; id: number; kind: Shot['kind']; mine: boolean }
  | { type: 'shotHit'; kind: Shot['kind']; pos: Vec }
  | { type: 'reflect'; pos: Vec }
  | { type: 'blink'; from: Vec; to: Vec }
  | { type: 'blast'; pos: Vec }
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
  | { type: 'campCleared'; id: number; boss: boolean }
  | { type: 'xp'; amount: number; pos: Vec }
  | { type: 'levelUp'; level: number }
  | { type: 'bossRises'; id: number; pos: Vec }
  | { type: 'bossDown'; pos: Vec }
  | { type: 'campWoke'; id: number }
  | { type: 'die' };

export type HitKind = 'strike' | 'charge' | 'overpower' | 'thorns' | 'frost' | 'blast' | 'reflect';
