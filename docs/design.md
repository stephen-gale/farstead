# Warrior: design

## The pitch
A satisfying fight you can play **one-handed in portrait**, with minimal moving. Not twitchy like Hades: Strike
auto-aims, Charge finds its own target, Block covers every side, and a clear cue says when to parry. The grind is
the game, as in WoW, so progression has to stay enticing; moment to moment it should feel good, not demanding.

## Controls (one thumb)
- The warrior only moves and attacks when you tell him to.
- **Drag anywhere above the buttons** to move (a stick appears under your thumb).
- **Buttons (Diablo Immortal style):** a cluster in the bottom-right corner: a big Strike in the corner and four
  ability slots in an arc round its upper left. Overpower is dim until a parry opens it, with a
  draining ring. Default: Block left, Overpower upper-left, Charge upper-right, right slot empty.
- **Abilities** (Pause → Abilities): the cluster as it appears in play; tap a slot, then pick Block, Charge, Overpower
  or Empty. Moving an ability into a taken slot swaps the two. Saved in the browser (`warrior-slots`).
- **Pause** at the top right (Resume, Abilities, Quit run); the game also pauses when the app goes to the background.
- The start screen is just the title and **Start run** (no how-to-play screen).
- **Block cue:** when an attack is about to land on you, a red ring closes in on the Block button and a red "!" floats
  over the attacker. The ring meets the button's edge as the parry window opens: the button turns gold and reads
  **NOW**, the "!" turns gold, with a tick and a buzz. Press then to parry.

## The world and a run
- **Gloomwood:** one open zone (200 × 200 m) instead of rooms. A path winds north from the start past camps to old
  ruins; side trails lead to more camps. Scenery (KayKit Forest Nature Pack for trees, bushes, rocks and grass;
  Medieval Hexagon for camps and the edge; Dungeon Remastered for the ruins) is generated cell by
  cell from a fixed seed and streamed in 16 m chunks around you (`src/engine/world.ts`, `src/ui/world.ts`).
- **Camps** wake as you approach (their enemies rise), notice you within 8.5 m, give up and walk home beyond 22 m,
  and come back a minute after being cleared once you're out of sight.
- **A run** starts at level 1. Kills give XP; each level-up plays our own golden "ding" (pillar of light, fanfare)
  and offers three upgrades, Archero-style (`src/engine/perks.ts`; they stack, each has a maximum). The fight waits
  while you pick.
- **The rift bar** at the top counts kills towards the Chieftain (40 for the first, 20 more each time). When it fills
  he rises near you and the bar shows his health; killing him gives 300 XP (loot later). Dying ends the run.
- Health comes back after 5 s out of the fight. Sun shadows from everything near you (one 1024 px map that follows you).
- **Classes:** Warrior or Mage (`MAGE` in `src/engine/tuning.ts`, `MAGE_PERKS` in `src/engine/perks.ts`). The Mage's
  spells use the Warrior's four slots and the same twelve upgrade effects under her own names.
- **Shots** (`updateShots` in `src/engine/sim.ts`): Frost Bolts, crossbow bolts and fireballs. The Block cue counts
  down a shot on its way; a timed Block reflects it at the shooter for 2.5× damage and opens Overpower/Fire Blast.
- **Home:** Start run (with the class choice under it), Stats (time played in runs, enemies defeated; more is tracked in `src/ui/stats.ts`), Guide
  (`docs/guide.md`, shown in the app; a test keeps it in step with the upgrades and enemies).

## Combat rules (numbers in `src/engine/tuning.ts`)
- **Strike:** hold for the three-hit combo (10, 10, 18), auto-aimed at the nearest enemy. Each swing lunges towards the target, stopping at arm's length.
- **Charge:** 5 s cooldown. Rushes the nearest enemy within 9 m (invulnerable while charging), hits everything within
  1.6 m of the impact for 12 and stuns them for 1.1 s, ending in a shield bash.
- **Block:** hold. Blocks 80% of hits **from any side**, turning to face the attacker, at 40% speed. It can cut a
  swing short, so the cue can always be answered. A hit landing within **0.3 s** of starting to block is **parried**:
  no damage, the attacker staggers for 1.4 s, the game slows to 30% for 0.3 s, and Overpower opens for 2.5 s.
- **Overpower:** only after a parry. A long lunge at the nearest enemy for 50.
- Wind-ups are long enough to read (goblin 0.85 s, minion 0.95 s, brute 1.3 s). Light enemies flinch out of their
  wind-up when hit. Brutes have **poise**: they finish their swing whatever you do, so block, parry, or charge them.
- At most three enemies attack at once; the rest circle at a distance waiting their turn.
- Every enemy attack also shows a red wedge on the floor (where it will land) that fills as the wind-up runs.

## Feel
- A swoosh trails every swing: a ribbon traced by the blade over the last 0.14 s, warm white with a faint ember-orange
  edge (hotter on the combo finisher and Overpower). Kept subtle because it's the basic attack.
- Camera far back and high, so characters are small on screen as in Diablo Immortal; the room is 13 × 20 m.
- Hit-stop: 50 ms on light hits, 90 on the combo finisher, 80 on charge, 140 on Overpower.
- Enemy flash, sparks, damage numbers, a slash arc on every swing, camera shake (trauma²), Android vibration.
- Fixed 60 Hz simulation with interpolated rendering, so movement stays smooth on 90/120 Hz screens.
- Synthesised sound effects (no files): swing whooshes, thumps, a metallic ring on a parry.

## Rooms (replaced by the open world)
Five rooms that loop, enemies getting 15% more health each time round. Clearing a room raises the portcullis; walk
through it for the next room and a quarter of your health back. Death restarts from room 1.

| Room | Enemies |
|---|---|
| 1 | 4 goblins |
| 2 | 2 skeleton minions, 3 goblins |
| 3 | 1 brute, 2 minions |
| 4 | 6 goblins, 1 minion |
| 5 | 2 brutes, 2 goblins, 1 minion |

## Not in the prototype yet
Progression (the grind: levels, loot, upgrades between rooms), a rage resource, more enemy types (ranged, chargers), bosses,
loot, a home screen, saving. Charge and Overpower are WoW's ability names; rename them if this follows the healer
game's own-names rule.

## Decisions
| Date | Decision |
|---|---|
| 2026-12-04 | Build a one-room-at-a-time prototype first to judge the feel on Steve's phone before designing the rest. |
| 2026-12-04 | The Mage felt slow: Frost Bolt casts in 0.32 s (was 0.5), flies 40% faster, and she walks at 75% speed while casting; dragging the Frost Bolt button walks and keeps casting. A test keeps her damage within 20% of the Warrior's. |
| 2026-12-04 | A Mage class, chosen under Start run (Warrior / Mage, remembered): Frost Bolt (Strike, slows), Arcane Shield (Block), Fire Blast (Overpower), Blink (Charge), with its own twelve upgrades. Ranged enemies (Skeleton Archers, Skeleton Mages): holding Block stops a shot, a timed Block sends it back at the shooter, for both classes. |
| 2026-12-04 | One open world (Gloomwood) streamed in chunks instead of rooms. Runs start at level 1 with XP, a ding and three upgrades per level; a rift bar summons the Chieftain. Home screen with Start run, Stats and Guide. Strike doubles as a movement wheel. Shadows. |
| 2026-12-04 | Like Diablo Immortal: the cluster sits bottom right, characters are small on screen (camera pulled back, bigger room), and swings leave a subtle fiery swoosh. |
| 2026-12-04 | Controls follow Diablo Immortal: a big Strike in the middle with ability slots round it; Pause → Abilities chooses which ability goes in which slot. |
| 2026-12-04 | The warrior doesn't move or attack on his own: Strike is back as a held button (auto-aimed). Pause button; the start screen is just Start run, no how-to-play. Icon: the knight's sword with an extremely thick blade. |
| 2026-12-04 | One-handed, portrait, not twitchy; the grind is the game (like WoW), kept enticing. The warrior auto-fights (no Strike button), moving is optional, Charge auto-targets, Block works from any side and turns you to face the hit, and a ring-and-NOW cue on Block (plus a "!" over the attacker) shows when to press it. |
