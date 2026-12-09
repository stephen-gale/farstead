export type DungeonKindName = 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow';
import type { QuestId } from './talents';
import type { RageAbility } from './tuning';
import type { Item, Kit, Style } from './loot';
import type { Effects, ShrineKind, Talents } from './talents';
import type { EnemyType } from './tuning';

export interface Vec { x: number; z: number }

export type PlayerAction =
  | { kind: 'none' }
  | { kind: 'swing'; step: number; t: number; target: number | null; hit: boolean }
  | { kind: 'charge'; t: number; target: number | null; dir: Vec; hit: boolean }
  | { kind: 'recover'; t: number; dur: number }
  | { kind: 'overpower'; t: number; target: number | null; hit: boolean; hits?: number }
  | { kind: 'clap'; t: number; hit: boolean }
  | { kind: 'spin'; t: number; hits: number };

/** Anything flying: archers' bolts, skeleton mages' fireballs, and shots parried back. */
export interface Shot {
  id: number; kind: 'bolt' | 'fireball';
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
  rage: number; // kept for the whole run: it never drains
  mounted: boolean; runT: number; // on the horse; seconds run (moving, not fighting) toward mounting
}

export type EnemyState = 'lying' | 'spawn' | 'idle' | 'home' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'stunned' | 'staggered' | 'dead';

export interface Enemy {
  id: number; type: EnemyType; camp: number; home: Vec;
  level: number; // its level (shown by its health bar, coloured by how it compares with yours)
  pos: Vec; knock: Vec; facing: number; hp: number; maxHp: number;
  state: EnemyState; t: number; cd: number; token: boolean;
  orbit: number; // which way it circles while waiting
  slow: number; // seconds left of being slowed (Frost Bolt)
}

export type Phase = 'fight' | 'dead'; // (a run goes on, quest after quest, until you fall or quit)

/** A camp sleeps until you come near, wakes (its enemies rise), and once cleared comes back after a while. */
export interface CampState { id: number; status: 'dormant' | 'awake' | 'cleared'; timer: number }

export interface State {
  tick: number; seed: number; worldSeed: number;
  shots: Shot[];
  phase: Phase; camps: CampState[];
  /** The character's level and XP (kept between runs), XP gained this run, its talents, and their effects added up
   *  with gear's. Then this run's kills, its quest and the Chieftain. */
  level: number; xp: number; xpRun: number; runLevel: number; rageAbility: RageAbility; talents: Talents; gear: Effects; fx: Effects; kills: number;
  /** What's worn (armour, and each fighting style's weapons) and the style in use: switch any time. */
  kit: Kit; style: Style;
  killsBy: Partial<Record<EnemyType, number>>; // this run's kills by type
  quest: { id: QuestId; have: number }; // the quest you're on, and how many of its items (or kills) you have
  quests: number; // quests finished this run
  boss: number | null; // the Chieftain's id while he's up (a Chieftain quest's kills are done)
  /** This run's shrines (where they are comes from the zone) and the buff from the last one used. */
  shrines: { id: number; kind: ShrineKind; used: boolean }[];
  buff: { kind: ShrineKind; kills: number } | null; // kills left before it wears off
  zapT: number; // Shrine of Storms: seconds to the next lightning strike
  /** Items lying on the ground (walk over one to pick it up), and those picked up this run. */
  loot: { id: number; pos: Vec; item: Item }[]; found: Item[];
  player: Player; enemies: Enemy[]; nextId: number;
  place: string | null; // where you are, named as you walk in: an area's kind, 'town', or `forest:N` (a stretch of forest)
}

export interface Input {
  move: Vec; // drag to move, length 0..1, screen up = -z
  strike: boolean; // held: swing, chaining the combo
  block: boolean; // held
  blockTap: boolean; // pressed this tick (so quick taps and spamming count)
  charge: boolean; // pressed this tick
  rageAbility: boolean; // the rage ability (Thunderclap or Whirlwind, whichever is chosen) pressed this tick
  swap?: boolean; // the style button pressed this tick: on to the next fighting style you have the weapons for
}

export type GameEvent =
  | { type: 'swing'; step: number }
  | { type: 'hit'; id: number; damage: number; pos: Vec; heavy: boolean; hitstop: number; kind: HitKind; crit: boolean }
  | { type: 'shot'; id: number; kind: Shot['kind']; mine: boolean }
  | { type: 'shotHit'; kind: Shot['kind']; pos: Vec }
  | { type: 'reflect'; pos: Vec }
  | { type: 'kill'; id: number; pos: Vec }
  | { type: 'charge' }
  | { type: 'windup'; id: number }
  | { type: 'enemySwing'; id: number }
  | { type: 'hurt'; damage: number }
  | { type: 'blocked'; id: number; damage: number }
  | { type: 'parry'; id: number; pos: Vec }
  | { type: 'overpowerReady' }
  | { type: 'swapStyle'; style: Style }
  | { type: 'overpower' }
  | { type: 'thunderclap'; pos: Vec; radius: number }
  | { type: 'questItem'; id: QuestId; pos: Vec; have: number; need: number } // one of a collect quest's items from a kill
  | { type: 'questDone'; id: QuestId; xp: number } // a quest's finished (its reward drops)
  | { type: 'questStart'; id: QuestId } // the next quest's been taken up
  | { type: 'awaken'; id: number } // a skeleton lying on the crypt floor starts to get up
  | { type: 'whirlwind'; pos: Vec; radius: number; hit: number } // one turn of the spin landing (hit 0, 1, 2)
  | { type: 'noRage' } // a rage ability pressed without enough rage
  | { type: 'spawn'; id: number }
  | { type: 'campCleared'; id: number; boss: boolean }
  | { type: 'xp'; amount: number; pos: Vec; quest?: true } // (quest: a quest's reward XP)
  | { type: 'levelUp'; level: number }
  | { type: 'shrine'; id: number; kind: ShrineKind }
  | { type: 'mount'; on: boolean } // onto the horse (on) or back on foot
  | { type: 'cave'; enter: boolean; at: Vec; name: string; label: string } // walked into somewhere new: its name, and what kind of place (`label`)
  | { type: 'drop'; id: number; from: Vec; pos: Vec; item: Item } // flies from `from` (the camp or the Chieftain) to `pos`
  | { type: 'pickup'; id: number; item: Item }
  | { type: 'buffEnd'; kind: ShrineKind }
  | { type: 'zap'; from: Vec; to: Vec[] }
  | { type: 'shock'; pos: Vec; radius: number }
  | { type: 'bossRises'; id: number; pos: Vec }
  | { type: 'bossDown'; pos: Vec; boss: EnemyType }
  | { type: 'campWoke'; id: number }
  | { type: 'die' };

export type HitKind = 'strike' | 'charge' | 'overpower' | 'thorns' | 'reflect' | 'zap' | 'clap' | 'spin';
