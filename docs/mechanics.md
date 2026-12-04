# Warrior: mechanics

Every rule and number in the game. Numbers live in code (`src/engine/tuning.ts`, `src/engine/perks.ts`,
`src/engine/world.ts`); keep this file in step with them. `src/engine/mechanics.test.ts` checks the upgrade and enemy
tables against the code. Why things are the way they are: `docs/design.md`.

## A run
- Choose **Warrior** or **Mage** under Start run (remembered between visits).
- Every run starts at **level 1** at the south end of Gloomwood, at full health (100).
- Kills give XP. A level takes `80 + 60 × (level − 1)` XP (80 to reach level 2, 140 more to reach 3, …).
- Each level-up offers **three different upgrades** that aren't maxed out; pick one. They stack. The fight waits while
  you choose; several level-ups at once offer their choices one after another.
- **The rift:** every camp you clear fills the bar at the top. After **4** camps the **Chieftain** rises about 9 m from
  you on open ground and comes straight for you; the bar shows his health and camps don't count while he's up. Killing
  him gives 300 XP and **completes the run**: a summary shows the time, enemies defeated and a count of each type.
- **The arrow** at your feet points to the nearest camp you haven't cleared (or the Chieftain while he's up), hidden
  once you're within 12 m.
- Health comes back at **8 per second** after **5 s** without being hurt.
- **Dying ends the run** (summary: level, kills, time), back to the home screen.
- Stats (the bar-chart button on the home screen) shows time played in runs, enemies defeated and a count of each
  enemy type over all runs.

## The world: Gloomwood
- One zone, 200 × 200 m, **laid out afresh every run** from the run's seed. You can't go further south than the start.
- A path winds north from the start in eight legs (wandering east and west) with a camp beside each bend, ending at
  ruins with a camp inside; up to four side trails branch off east or west, each to a camp (11–12 camps).
- What a camp holds depends on how far north it is: goblins near the start, then skeletons and archers, then brutes
  and skeleton mages near the ruins.
- The forest thins near open ground and thickens further in; trees and rocks block movement, bushes and grass don't.
- **Camps:** a camp wakes when you come within **26 m** (its enemies rise from the ground and wait). They notice you
  within **8.5 m**, and once one notices you (or is hit) the whole camp comes. Chase them more than **22 m** from their
  camp and they give up, walk home and heal. An untouched camp goes back to sleep when you're **42 m** away. A cleared
  camp comes back **60 s** later, once you're 42 m away.

## Combat (both classes)
- At most **three** melee enemies attack you at once; the rest circle at 2.8 m, waiting their turn. Ranged enemies
  don't wait.
- Every enemy attack has a wind-up shown by a red wedge on the ground where it will land, filling as it winds up. An
  enemy tracks you for the first two thirds of its wind-up, then commits.
- Light enemies (goblins, skeletons, archers, skeleton mages) flinch out of their wind-up when hit. Brutes and the
  Chieftain have **poise**: they finish their swing whatever you do.
- **Block** (Arcane Shield for the Mage): hold to block **80%** of a hit **from any side**; you turn to face it and
  move at 40% speed. Block can be pressed at any time except mid-charge, mid-overpower or mid-Fire Blast, cutting a
  swing or cast short.
- **Parry:** a hit landing within **0.3 s** of a press of Block is parried, whether you're still holding it or not, so
  tapping or spamming Block works: no damage, the attacker staggers for **1.4 s**
  (knocked back), the game slows to 30% for 0.3 s, and **Overpower / Fire Blast** opens for **2.5 s**.
- **The cue:** when an attack (or a shot) is about to land on you, a red ring closes in on the Block button and a red
  "!" floats over the attacker. The ring meets the button's edge as the parry window opens: the button turns gold and
  reads **NOW**, with a tick and a buzz.
- **Shots** (crossbow bolts, fireballs): holding Block stops 80%. A shot arriving within the parry window is **sent
  back** at whoever fired it at 20 m/s for **2.5×** its damage, and opens Overpower / Fire Blast.
- **Crits** (Keen Edge / Shatter) double a hit's damage.
- Hits from the player have hit-stop: 50 ms (light), 90 ms (combo finisher), 80 ms (Charge), 140 ms (Overpower),
  120 ms (Fire Blast), 70 ms on a crit.

## Warrior
- **Strike:** tap for a swing, hold (or keep tapping) for the three-hit combo: **10, 10, 18** damage. Auto-aims at the
  nearest enemy within 4.5 m (favouring the way you're pushing) and lunges towards it, stopping at arm's length. A tap
  within 0.25 s of a swing ending continues the combo. Swings: 0.1 s wind-up, 0.2 s recovery (the finisher 0.14 and
  0.32). Reach 1.9 m (finisher 2.1 m).
- **Charge:** **5 s** cooldown. Rushes the nearest enemy within 9 m at 24 m/s (invulnerable while charging), hits
  everything within 1.6 m of the impact for **12** and stuns them for **1.1 s**, ending in a shield bash. With nobody
  in range it dashes 4 m forward.
- **Block:** as above.
- **Overpower:** only in the 2.5 s after a parry. A 3 m lunge at the nearest enemy for **50**, hitting everything in
  a 2.4 m arc in front.

## Mage
The Mage's spells sit in the same four slots.
- **Frost Bolt** (Strike): tap to cast, hold still to keep casting; dragging the button walks (no casting). 0.32 s per
  cast; she can walk at 75% speed while a cast finishes. An icy bolt at the nearest enemy within 13 m (24 m/s): **14** damage,
  and it **slows** them (everything they do at 55% speed) for **2 s**.
- **Arcane Shield** (Block): works exactly like Block.
- **Fire Blast** (Overpower): only in the 2.5 s after a parry. An explosion round the nearest enemy (or 4 m ahead):
  **45** damage to everything within **2.6 m**.
- **Blink** (Charge): **5 s** cooldown. Jump up to **7 m** the way you're dragging (or facing), stopping short of
  trees and rocks; briefly invulnerable.

## Warrior upgrades
| Upgrade | Effect | Max |
|---|---|---|
| Might | +20% damage | 5 |
| Fury | +15% attack speed | 4 |
| Vigour | +25 max health | 5 |
| Bloodthirst | Heal 2 per hit | 3 |
| Cleave | Swings 25% wider and 0.3 m longer | 3 |
| Battering Ram | Charge: 20% shorter cooldown, +50% damage | 3 |
| Bulwark | Parry window +0.08 s, block 5% more | 3 |
| Executioner | Overpower: +50% damage | 3 |
| Swiftness | +12% move speed | 3 |
| Keen Edge | +12% chance to crit (double damage) | 4 |
| Spiked Shield | Blocked hits deal 12 damage back | 3 |
| Second Wind | Health comes back 1.2 s sooner and 50% faster | 3 |

## Mage upgrades
| Upgrade | Effect | Max |
|---|---|---|
| Arcane Power | +20% spell damage | 5 |
| Quickening | +15% cast speed | 4 |
| Fortitude | +25 max health | 5 |
| Siphon | Heal 2 per hit | 3 |
| Piercing Ice | Frost Bolt passes through one more enemy | 3 |
| Shimmer | Blink: 20% shorter cooldown; freezes enemies where you left for 1 s | 3 |
| Ward | Parry window +0.08 s, shield blocks 5% more | 3 |
| Inferno | Fire Blast: +50% damage | 3 |
| Swiftness | +12% move speed | 3 |
| Shatter | +12% chance to crit (double damage) | 4 |
| Arcane Backlash | Shielded hits deal 12 damage back | 3 |
| Second Wind | Health comes back 1.2 s sooner and 50% faster | 3 |

## Enemies
| Enemy | Health | Hit | Wind-up | XP | Notes |
|---|---|---|---|---|---|
| Goblin | 28 | 6 | 0.85 s | 10 | Fast, in packs. Hitting it interrupts its swing |
| Skeleton | 40 | 9 | 0.95 s | 15 | Rises from the ground. Hitting it interrupts its swing |
| Brute | 130 | 24 | 1.3 s | 40 | Can't be interrupted: block, parry or charge it |
| Chieftain | 650 | 30 | 1.4 s | 300 | The rift boss. Can't be interrupted. +30% health each time |
| Skeleton Archer | 34 | 8 | 0.9 s | 15 | Keeps about 8 m away and fires crossbow bolts |
| Skeleton Mage | 45 | 16 | 1.1 s | 20 | Keeps about 9 m away and throws slow, heavy fireballs |

- At most **three** enemies attack at once; the rest circle, waiting their turn.
- Every attack shows a red wedge on the ground where it will land.

