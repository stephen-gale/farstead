# The Mage (taken out, kept for later)

The game had a second class, the Mage, from 2026-12-04 until Steve took it out the same day to focus on the Warrior.
This is everything needed to bring her back.

**Restore from git:** the last commit with the Mage fully working is `d25a9b2` ("Killing the Chieftain completes the
run…"). `git show d25a9b2:<path>` gives every file as it was. At that point the game still had Archero-style run
upgrades (since replaced by talents and gear), so her upgrades need turning into talents (see the end).

## How she played
Her spells sat in the Warrior's four slots, with the same controls.
- **Frost Bolt** (Strike): tap to cast, hold still to keep casting; dragging the button walks without casting
  (Steve rejected casting while dragging: it spammed bolts). Wind-up 0.16 s, recovery 0.16 s (0.32 s a cast); she
  walks at 75% speed while a cast finishes. An icy bolt at the nearest enemy within 13 m, 24 m/s: **14** damage, and
  it **slows** them (everything they do at 55% speed) for **2 s**.
- **Arcane Shield** (Block): exactly like Block, drawn as a glowing violet bubble. Parries reflect shots the same way.
- **Fire Blast** (Overpower): only in the 2.5 s after a parry. An explosion round the nearest enemy (or 4 m ahead):
  **45** damage to everything within **2.6 m**, knock 6, hit-stop 0.12 s.
- **Blink** (Charge): **5 s** cooldown. Jump up to **7 m** the way you're dragging (or facing), stopping short of
  trees and rocks; invulnerable for 0.25 s, 0.12 s recovery.

Tuning (`MAGE` in `src/engine/tuning.ts`):
```ts
bolt:  { windup: 0.16, recover: 0.16, walk: 0.75, speed: 24, damage: 14, range: 13, slow: 2, slowBy: 0.45,
         clip: 'Spellcast_Shoot', clipFrom: 0.15, clipImpact: 0.45, clipTo: 0.9 },
blast: { windup: 0.15, recover: 0.4, damage: 45, radius: 2.6, knock: 6, hitstop: 0.12,
         clip: 'Spellcast_Raise', clipFrom: 0.6, clipImpact: 1.0, clipTo: 1.6 },
blink: { cooldown: 5, distance: 7, invuln: 0.25, recover: 0.12, freeze: 1 },
```
Balance: a test kept her damage per second within 20% of the Warrior's (`sim.test.ts`, "Mage" block, at `d25a9b2`).
Steve's note: she first felt "a lot slower than the warrior", which led to the faster cast and walking while casting.

## Her upgrades (from the run-upgrade era)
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

Ideas for her talents, mirroring the Warrior's ability-changing ones: Piercing Ice (Frost Bolt pierces), Frost Nova
(Blink freezes everything where you left), Firestorm (Fire Blast radius ×1.6).

## Where she lived in the code (at `d25a9b2`)
- Engine: `ClassId`, `MAGE` (tuning.ts); `cls` in `State`, `newGame(seed, worldSeed, cls)`; player actions `cast` and
  `blast`; shot kind `frost`; `startCast`, `blink`, Frost Bolt slow (`Enemy.slow`, `pace`) in sim.ts; `MAGE_PERKS`
  and `perkInfo` in perks.ts.
- UI: the `mage` figure (`public/models/mage.glb`, still built and kept) with the `staff` (models.ts, HEIGHT 1.95);
  the Arcane Shield bubble, cast/blast/blink animation (`Dodge_Forward` for Blink), frost shots and blink effect in
  view.ts; `NAMES.mage` and `MAGE_ICONS` in layout.ts; the Warrior/Mage radio buttons on the home screen
  (localStorage `warrior-class`) and `body[data-cls]` in main.ts; Mage button colours in style.css (Frost Bolt icy,
  Arcane Shield violet, Blink purple, Fire Blast fiery).
