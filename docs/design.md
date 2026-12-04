# Warrior: design

## The pitch
Archero's room-by-room structure with hands-on melee: a warrior who has to read enemy wind-ups, block and parry at
the right moment, and punish with Overpower. Played one-handed-each in portrait on a phone.

## Controls
- Floating joystick on the left 55% of the screen (appears under your thumb, follows if you drag past its edge).
- Right thumb: Strike (big), Block, Charge, Overpower (dim until a parry opens it, with a draining ring).
- Strike auto-aims at the nearest enemy, weighted towards where you're pushing. Blocking turns you to face whoever
  is about to hit you. Both are deliberate touchscreen generosity.

## Combat rules (numbers in `src/engine/tuning.ts`)
- **Strike:** three-hit combo (10, 10, 18). Each swing lunges you towards the target, stopping at arm's length.
  Holding or tapping during a swing's recovery chains the next; a short grace after a swing still continues it.
- **Charge:** 5 s cooldown. Rushes the nearest enemy within 9 m (invulnerable while charging), hits everything within
  1.6 m of the impact for 12 and stuns them for 1.1 s, ending in a shield bash.
- **Block:** hold. Blocks 80% of hits from in front, at 40% speed. A hit landing within 0.2 s of starting to block is
  **parried**: no damage, the attacker staggers for 1.4 s, the game slows to 30% for 0.3 s, and Overpower opens for
  2.5 s.
- **Overpower:** only after a parry. A long lunge at the nearest enemy for 50.
- Light enemies (goblins, skeleton minions) flinch out of their wind-up when hit. Brutes have **poise**: they finish
  their swing whatever you do, so the answer is to block, parry, charge or get out of the way.
- At most three enemies attack at once; the rest circle at a distance waiting their turn.
- Every enemy attack shows a red wedge on the floor (where it will land) that fills as the wind-up runs, and the
  enemy stops tracking you for the last third of it.

## Feel
- Hit-stop: 50 ms on light hits, 90 on the combo finisher, 80 on charge, 140 on Overpower.
- Enemy flash, sparks, damage numbers, a slash arc on every swing, camera shake (trauma²), Android vibration.
- Fixed 60 Hz simulation with interpolated rendering, so movement stays smooth on 90/120 Hz screens.
- Synthesised sound effects (no files): swing whooshes, thumps, a metallic ring on a parry.

## Rooms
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
Upgrades between rooms (Archero's pick-one-of-three), a rage resource, more enemy types (ranged, chargers), bosses,
loot, a home screen, saving. Charge and Overpower are WoW's ability names; rename them if this follows the healer
game's own-names rule.

## Decisions
| Date | Decision |
|---|---|
| 2026-12-04 | Build a one-room-at-a-time prototype first to judge the feel on Steve's phone before designing the rest. |
