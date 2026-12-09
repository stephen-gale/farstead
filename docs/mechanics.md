# Warrior: mechanics

Every rule and number in the game. Numbers live in code (`src/engine/tuning.ts`, `src/engine/talents.ts`,
`src/engine/loot.ts`, `src/engine/world.ts`); keep this file in step with them. `src/engine/mechanics.test.ts` checks
the talent, shrine, suffix and enemy tables against the code. (The Mage is out of the game for now: `docs/mage.md`.) Why things are the way they are: `docs/design.md`.

## The character (kept between runs)
Early-WoW style: the character levels up for good, talents change the abilities, and gear (greens only, for now) adds
stats. Everything is saved in the browser (`warrior-character`).
- **Levels 1–30.** **Quests** give most of the XP, kills a little; it's kept whatever happens to the run (died or
  quit). The first levels come quickly: **40, 120, 250, 450 and 650 XP** to reach levels 2 to 6 (a few camps to level 2,
  the first quest to about 4). From level 6 a level takes `860 × 1.6^((level − 1) / 6)` XP, × (1 + 0.12 per level past
  11), rounded to 10 (1,380 at level 7, 1,640 at 11, 2,740 at 15, 4,610 at 20). A pair of quests (one of each
  kind) at the run level meant for you gives about 580 × that run level's XP (260 + 200, the Chieftain 60, kills the
  rest; a boss quest gives 320), so a level is a grind of about **a pair and a half of quests up to level 11** (roughly two of the old runs),
  and more and more after.
- **The ding:** each level heals you fully and raises your attributes: **+3 Strength, +2 Stamina, +1 Agility, +1
  Spirit** (from 20 / 20 / 15 / 15 at level 1; only what's above the level-1 values counts, the same as gear's
  points). That's +3% damage, +4 max health, +0.4% crit and 3% faster health back per level, plus a **talent point**. No menu: the fight carries on.
- **Level power:** with that Strength, your damage grows **×1.5 every six levels** (the same as enemies' health from
  one run level to the next), so at the level meant for a run level a fight takes the same number of hits whichever
  run it is. A camp mob takes about **eight hits** of the combo there; one or two only when you go back down a run
  level or two.
- **Talents** (home screen, between runs; the button appears at level 2): **one point per level up**, the first at level 2 (29 at level 30), spent in a tree of six rows of
  three (below); Reset is free.
  Talents are on the home screen and in the **pause menu**, so a point can be spent mid-run and works straight away
  (a gold dot on the pause button means one is waiting).
- **The horse** (once you've learned **Riding**, a talent from level 20): run for **3 s** (moving, not attacking or blocking, not hurt) and
  you're instantly mounted: a horse under you, **60% faster**. You stay up standing still; Strike, Block, Charge,
  Overpower or the rage ability, or being hurt, puts you straight back on foot (and stopping before you're up starts
  the count again). Nothing changes its speed (MOUNT in tuning.ts). No timer takes it away.
- **Character** (home screen and pause menu): a paper doll with the six armour slots round the warrior (helm,
  shoulders and chest on the left; gloves, leggings and boots on the right), level and XP under him, then the weapon
  slots by style (weapon and shield: main hand, shield; two-handed; dual wield: main hand, off hand; the style in use
  lit), then stats (health, damage bonus, crit, armour and what it takes off a hit from your level, block, damage
  reduction; Strength, Stamina, Agility, Spirit from your level), then the **inventory** of **24**: a grid of item
  icons, each with a green ▲ or red ▼ when its item level is higher or lower than what's worn in its slot (for a
  one-handed weapon, the lower of the two hands; none when equal; ▲ for an empty slot). Tap one to compare it with
  what's worn (base and stat differences) and Equip it (a one-handed weapon: Main hand or Off hand) or Discard it;
  tap a worn piece to see it. **Sell all** empties the
  inventory, blues too (what's worn stays), after an "Are you sure?" (Sell all / Cancel). Changes made from the pause menu work straight away.
- Greens go into the inventory **the moment you pick them up**: on if their slot is empty (working at once),
  otherwise into the inventory; with it full they're lost ("Bag full"; the summary says how many).

## Run levels
Shown in Roman numerals (Run II), so they're never confused with the character's level. Picked under Start run
with the arrows (shown once more than one is open); reaching the level that opens the next says so in the level-up banner ("Run II unlocked"). Each is a band of **mob levels** (Run I: 1–5, Run II: 7–11, III: 13–17, IV: 19–23, V: 25–29; shown under it,
coloured by how the band's middle compares with your level) and drops better greens. Run level N (up to **5**) opens once your character reaches level
**1 + 6 × (N − 1)** (7, 13, 19, 25), and nothing else, so you move up only after a good deal of progress. You can always go back
down.

## A run
- You start in **a town**, just inside its main gate, at full health, with your level, talents and gear; its name comes
  up, then your first quest. Its main gate opens onto the forest or onto the way into one of the five areas (one in
  six each, picked with the map).
- **Quests**, one after another for as long as the run goes on: a new one is taken up as soon as one's done (its name
  and what it asks show in a banner). Each is picked at random from those the map has enough of the right
  mobs for (at least 0.9 × need ÷ chance across its camps; cleared camps come back), never the same one twice running.
  A boss quest is a quest like any other (every map has every boss's lair, so they can always come up), though a run
  never starts on one:

  | Quest | Kind | Asks | From | Chance a kill | XP |
  |---|---|---|---|---|---|
  | Rattling Bones | collect | 10 skeleton bones | the crypt's skeletons (any kind) | 65% | 260 |
  | Goblin Trophies | collect | 12 goblin ears | goblins | 45% | 260 |
  | Grey Pelts | collect | 8 wolf pelts | wolves | 50% | 260 |
  | Rat Tails | collect | 10 rat tails | the cave's rats | 65% | 260 |
  | Spider Silk | collect | 5 silk glands | the cave's spiders | 70% | 260 |
  | Wasp Stingers | collect | 10 stingers | the swamp's wasps | 60% | 260 |
  | Venom Fangs | collect | 6 snake fangs | the swamp's snakes | 60% | 260 |
  | Rotting Hearts | collect | 8 rotting hearts | the crypt's zombies | 60% | 260 |
  | Bandit Colours | collect | 10 bandit scarves | the desert's bandits | 55% | 260 |
  | Cactus Spines | collect | 10 spines | the desert's pricklings | 65% | 260 |
  | Yeti Furs | collect | 6 yeti furs | the snowfields' yetis | 60% | 260 |
  | Raider Axes | collect | 10 raider axes | the snowfields' frost raiders | 55% | 260 |
  | Hobgoblin Tusks | collect | 3 hobgoblin tusks | hobgoblins | 60% | 260 |
  | Thin the Rabble | slay | slay 15 goblins | goblins | every kill | 200 |
  | Wolves at the Door | slay | slay 10 wolves | wolves | every kill | 200 |
  | Lay Them to Rest | slay | slay 12 skeletons | the crypt's skeletons | every kill | 200 |
  | Cold Blood | slay | slay 8 snakes | the swamp's snakes | every kill | 200 |
  | Sand and Steel | slay | slay 12 bandits | the desert's bandits | every kill | 200 |
  | Raiders in the Snow | slay | slay 12 raiders | the snowfields' frost raiders | every kill | 200 |
  | Break the Warband | slay | slay 6 hobgoblins | hobgoblins | every kill | 200 |
  | The Chieftain | boss | defeat him in his lair | the forest's ruins | — | 320 |
  | The Sporeking | boss | defeat him in his lair | the cave's far room | — | 320 |
  | The Lich | boss | defeat him in his lair | the crypt's far room | — | 320 |
  | The Bog Tyrant | boss | defeat him in his lair | the swamp's far room | — | 320 |
  | The Sand Reaver | boss | defeat him in his lair | the desert's far room | — | 320 |
  | The Rime Fiend | boss | defeat him in his lair | the snowfields' far room | — | 320 |

  A collect quest's items float up in quest yellow from the kill with a chime; the bar at the top counts them
  (Skeleton bones 3 / 10), or a slay quest's kills (Goblins slain 4 / 15); a slay quest ends on its last kill, with no
  boss. A **boss quest** sends you to **his lair** on his own ground (the guide arrow leads there): the forest's boss in
  the ruins, each area's in its room farthest from its first mouth. As you come within **26 m** of it he rises there
  with **two escorts** either side of him (in a narrow tunnel or room, in front of and behind him; always on open
  ground, never in a wall; at least 480 health each at level 1, by their level); the banner names him and the bar
  shows his health. They **wait in the lair** like a camp and come for you within 8.5 m (giving up past 22 m and
  walking back, healing). Leave him be and go **42 m** away and they sink back, to rise again whole when you return.
  He's a strong mob like any other (60 XP, no drop of his own); defeating him finishes the quest. Each fights his own
  way:

  | Where | Boss | Escort | How he fights |
  |---|---|---|---|
  | The forest | The Chieftain | two Chieftain's Guards | the plain heavy hitter: a slow, hard axe |
  | The cave | The Sporeking | two cave spiders | slow, with a huge, wide slam (3.2 m, a broad arc) |
  | The crypt | The Lich | two brutes | stands off about 9 m and hurls fireballs: parry them back |
  | The swamp | The Bog Tyrant | two mire snakes | a long, narrow lunge (3.6 m) |
  | The desert | The Sand Reaver | two thornhulks | quick: short wind-ups and lighter hits, coming often |
  | The snowfields | The Rime Fiend | two yetis | the toughest: a wide, crushing blow |
- **A finished quest** gives its XP (by its level, as below) and a **reward**: an item flung from the last mob the
  quest needed (or the boss), landing out of your reach so you see it fall, its colour showing what it is: a **blue
  10%** of the time, else a green. Walk over it to pick it up.
- **The run goes on** until you fall or quit (pause → Exit run); either way a summary shows the quests completed, time,
  enemies defeated (and of each type), XP gained and the greens found.
- **Greens:** a cleared camp drops one **10%** of the time (camps no longer count towards anything else). It flies up out of the camp in an arc, trailing green light
  across the sky, and lands up to 2.5 m away under a tall green beam; walk within **2.6 m** to pick it up.
- **Shrines:** four per map, one of each kind, on the path (halfway along three of its legs and at the bend of a side
  trail): an old pillar with a glowing crystal. **Walk up to one** (within 2.2 m; no button) and its buff lasts
  **15 kills** (no timer), shown under your health with the kills left; a new shrine replaces the buff. Each shrine works once a run.
- **The arrow** is a guide, as in Diablo III, sitting at the edge of the screen on the side the target is (clear of the
  bars at the top and the buttons at the bottom). It **always** points to the nearest of the quest's mobs (one already
  up, or the nearest camp of them), **down the way you'd walk**: it finds the shortest way along the paths and trails
  and through the areas' passages and open cells (never across a ridge or an area's wall) and points at a spot 12 m
  along it, worked out four times a second. While a boss is up it points to him. Hidden once the target's on screen, or within 12 m.
- Health comes back at **8 per second** after **5 s** without being hurt.
- **Dying ends the run** (summary: XP gained, kills, time, greens found), back to the home screen. You keep the XP and
  the greens.
- Stats (the bar-chart button on the home screen) shows time played in runs, enemies defeated and a count of each
  enemy type over all runs (it also tracks greens found and shrines used).

## The world: Gloomwood
- **Place names**, new every run: each area, and each separate stretch of forest (forest chunks touching side to side;
  the town's chunk goes with the stretch its main gate opens onto), gets a name from its kind's list (`src/engine/names.ts`:
  20 for the forest, 12 for each area; the town has its own 24), shuffled, never the same name twice in a run. About
  half of runs have the forest in two or more stretches, cut apart by the areas and the town. Walking into somewhere
  new (a few steps in) brings up its name with what kind of place it is under it (Forest, Cave, Crypt, Swamp, Desert,
  Snowfields, Town).
- **Laid out afresh every run** from the run's seed, as Torchlight II lays out its overworlds: a grid of **7 × 6
  chunks**, each 40 m square (280 × 240 m in all). The forest's south edge stays out of sight: you can't go further south than
  near it.
- The five areas (cave, crypt, swamp, desert, snowfields) each take a **2 × 2 block of chunks**, somewhere new every
  run (never on the forest's south start chunk or the chunk north of it), placed so the forest left over stays in one
  piece and each area meets it on at least two edges. The rest (about 22 chunks) is forest.
- **The town** you set out from fills the first chunk: on the forest's south edge (its main gate the north one), or the
  forest chunk outside one of the areas' ways in (its main gate straight across from it; no camp in the room by that
  way in). That chunk counts as the start for everything that grows harder further off. Each run's town is new: a
  name (one of 24), a roof colour (blue, red, green or yellow, on its towers, banners and every building) and its own
  layout.
  - Walls 32 × 24 m in 8 m sections (KayKit Medieval Hexagon, drawn 4× size) with a tower at each corner; the south
    side, facing the camera, low. A gate (doors standing open, a banner either side) toward every open edge of its
    chunk, and toward an area that needs the chunk for one of its two ways in; a gate in the south wall is a plain gap.
    The paths run out through the gates; streets from each gate meet at a square in the middle.
  - Its buildings are set down where they fit, clear of the streets, walls and each other, each facing the nearest
    street: two homes first near the main gate (so the town is round you from the start), a well (or a market) by the
    square, a tavern, then homes and perhaps a blacksmith, church, lumber mill or windmill; barrels, crates, sacks and
    buckets by their doors, and lumber, long crates and wheelbarrows by the walls. You bump into the walls, towers and
    buildings, not the clutter.
  - **Townsfolk**, only for show (nothing in the game touches them; Quaternius's characters, loaded behind the
    loading card ("Writing your adventure"), with its scenery, so nothing pops in; a range of skin tones): two guards inside the main gate, either side of the street; someone at a few of the doors; two chatting
    by the square; two or three walking the streets between the gates and the square, pausing at each end. Those
    standing turn to look at you within 6 m and wave the first time you come within 3.5 m (again after 12 s).
  - No camps, shrines or mobs inside or near it. Leaving it (a few steps out of a gate) names the forest outside, and coming
    back names the town.
- The forest's chunks are joined like a maze: a random spanning tree from the start gives the **open** edges (a path
  crosses each), and about two in three of the others open too (`OPEN_EDGES`); the rest are **ridges** of rock and trees along the border, half
  of them with a gap in the middle. Each forest chunk has a node near its middle (nudged up to 7 m); paths join the
  nodes across the open edges, crossing each border at a random point.
- **Camps:** the ruins sit in the forest chunk furthest from the start, with a camp inside; most other forest chunks
  (all the dead ends) have a camp beside their node, within 12 m of the chunk's middle. What a camp holds depends on
  how far the chunk is from the start along the paths: goblins and wolves near the start, then more wolves and
  hobgoblins. Shrines go in four forest chunks, by the node, across from its camp.
- Mountains ring the world's edge (not the south, behind the camera) and the areas' outer walls, leaving gaps where
  the trails come through. The forest is oaks, birches and pines (with the odd dead tree, mossy stump or fallen log) where
  you'd see them, and lighter pines deep in the woods, in open glades near the paths and camps (the odd tree within 3 m of them), thickening further off; trees and rocks block movement,
  bushes and grass don't.
- **Camps:** a camp wakes when you come within **26 m** (its enemies rise from the ground and wait). They notice you
  within **8.5 m**, and once one notices you (or is hit) the whole camp comes. Chase them more than **22 m** from their
  camp and they give up, walk home and heal. An untouched camp goes back to sleep when you're **42 m** away. A cleared
  camp comes back **45 s** later, once you're 30 m away (out of sight).

## The areas: the cave, the crypt, the swamp, the desert and the snowfields
- Every map has all five, each walled in within its block of chunks and **joined to the forest** by **two to four mouths** on
  its edges facing the forest (the furthest-apart pair, then any other edge facing another forest chunk not next to one
  taken, never into the ruins' chunk if it can help it; the **entrance** is the one nearer the start), so it's a way
  through. A **trail** runs to each mouth from the node of the forest chunk it faces, and a passage (one 4 m cell wide)
  carries on inside to the room of that chunk. **Nothing moves you**: you walk in and out. Walking into an area's wall
  anywhere else puts you back outside; at a mouth, open ground up to 1.6 m away wins, so it's forgiving.
- As you walk in, the light and haze change over the first **10 m** from the forest's midday to the area's own, and its
  name comes up once you're 3 m in (the forest's name once you're 3 m back out from a mouth). Whatever was chasing you goes home when you cross
  (a boss too), and the camps inside don't follow you out.
- The mouths: the **cave**'s is an opening between heaps of rock, torches either side, the passage beyond fading into
  the dark. The **crypt**'s is an open gateway (gateposts either side, nothing across it; kept low when it's on the crypt's south side, facing the camera) in a stretch of stone wall with green-burning torches, its
  entrance in a **graveyard** (graves, gravestones, a broken fence, dead trees, lantern posts, about 12 m across, with a
  mausoleum). The **swamp**'s is the trail running into the reeds between two lantern posts. The **desert**'s is sand
  running out over the forest floor between boulders and cacti, with a brazier either side. The **snowfields**' is snow
  drifting out over the forest floor between snowy rocks and pines, with a torch either side.
- **The snowfields**: open snow under a cold, pale light and a blue-grey haze, walled by snowbound pines, birches and
  snowy rocks (low rocks and bushes on the side facing the camera, rocks and smaller trees at the sides, tall pines and
  big rocks to the north), with the odd snowy bush, rock, stump, fallen log or dead tree, the raiders' crates, barrels,
  chests and weapon stands, and torches. Snowlings, ice wolves, frost raiders and yetis.
- **The desert**: open sand under a hard sun and a pale dusty haze, walled by sandstone boulders and cacti (low rocks
  and dry grass on the side facing the camera, tall cacti and big boulders to the north), with dry grass, small cacti,
  bleached bones and pebbles, the bandits' crates, barrels and weapon stands, and braziers. Bandits, pricklings and thornhulks. **The swamp**: walled by jungle (low
  berry bushes and reeds on the side facing the camera, bamboo and bushes at the sides, palms and tall bamboo to the
  north), with shallow pools of murky water you can wade through (never by the passages or round a camp), reeds round
  the water, grass, flowers, vines and mushrooms on the mud, now and then a cauldron or pots, and glowing toadstools; a dim green haze under a dull sky.
  Frogs, wasps and snakes.
- Inside each, laid out afresh each run: a **room in each of its four chunks** (4–6 cells wide, 4–5 deep), joined by
  winding tunnels round the block (one link left out half the time), each holding a **camp**; the passages from the
  mouths lead to their chunks' rooms. Camps are a tier harder than the forest at the entrance, one more if they're over
  30 m from both mouths.
- Walls are solid (they come from each place's grid) and kept low on the side facing the camera. Both are **well lit,
  like WoW's caves and dungeons** (bright coloured light, a tinted haze, not darkness): the cave warm amber, the crypt
  cool blue-green, with **torches** along the walls (warm flames in the cave, ghostly green in the crypt) and daylight at
  the passages in.
- **The cave** is the goblins' mine gone to the vermin: rock walls, ore, stone and old timber, lanterns on the walls, crates, barrels, chains and the odd anvil; rats (in swarms) and cave spiders, with goblins and hobgoblins in some rooms. **The crypt** is dressed
  stone: tiled floor, stone walls, pillars, coffins, bones, skulls and candles, iron cages and candle stands; the dead (skeletons, skeleton archers,
  skeleton mages, skeleton brutes, and zombies). The forest keeps woodland things (goblins, wolves, hobgoblins).
- **The crypt's dead lie on the floor** (skeletons as heaps of bones, zombies where they fell) until you come within **9.5 m** of one, then the whole
  camp gets up (**1.5 s**, up to 0.45 s apart) before fighting. Lying or getting up, they can't be hit.
- **A boss** waits in his lair on his own ground for his quest: the forest's in the ruins, each area's in its far room.

## Combat
- At most **three** melee enemies attack you at once; the rest circle at 2.8 m, waiting their turn. Ranged enemies
  don't wait.
- Every enemy attack has a wind-up shown by a red wedge on the ground where it will land, filling as it winds up. An
  enemy tracks you for the first two thirds of its wind-up, then commits.
- Light enemies (goblins, skeletons, archers, skeleton mages) flinch out of their wind-up when hit. Brutes and the
  Chieftain have **poise**: they finish their swing whatever you do.
- **Block:** hold to block **80%** of a hit with a shield (45% two-handed, 30% dual wield: below) **from any side**; you turn to face it and move at 40% speed. Block can be
  pressed at any time except mid-charge or mid-overpower, cutting a swing short. **Every blocked hit readies
  Overpower** (no timing needed).
- **Parry:** a hit landing within **0.3 s** of a press of Block is parried, whether you're still holding it or not, so
  tapping or spamming Block works: no damage, the attacker staggers for **1.4 s**
  (knocked back), the game slows to 30% for 0.3 s, and **Overpower** is readied.
- **The cue:** when an attack (or a shot) is about to land on you, a red ring closes in on the Block button and a red
  "!" floats over the attacker. The ring meets the button's edge as the parry window opens: the button turns gold and
  reads **NOW**, with a tick and a buzz.
- **Shots** (crossbow bolts, fireballs): holding Block stops the same share. A shot arriving within the parry window is **sent
  back** at whoever fired it at 20 m/s for **2.5×** its damage; blocked or sent back, it readies Overpower.
- **Crits** (from Cruelty and Agility) double a hit's damage (more with Impale).
- Hits from the player have hit-stop: 50 ms (light), 90 ms (combo finisher), 80 ms (Charge), 140 ms (Overpower),
  70 ms on a crit.

## Warrior
- **Strike:** tap for a swing, hold (or keep tapping) for the combo, which is the fighting style's with the weapon
  type's changes (below). With a sword and shield: three hits, **10, 10, 18** damage; swings 0.1 s wind-up, 0.2 s
  recovery (the finisher 0.14 and 0.32); reach 1.9 m (finisher 2.1 m). Auto-aims at the nearest enemy within 4.5 m
  (favouring the way you're pushing) and lunges towards it, stopping at arm's length. A tap within 0.25 s of a swing
  ending continues the combo.
- **Charge:** **5 s** cooldown. Rushes the nearest enemy within 9 m at 24 m/s (invulnerable while charging), hits
  everything within 1.6 m of the impact for **30** and stuns them for **1.1 s**, ending in a shield bash. With nobody
  in range it dashes 4 m forward. Two-handed it hits for ×1.3; dual wield hits twice for ×0.65 each; with a mace it
  stuns 0.5 s longer, with a spear it finds a target 3 m further.
- **Block:** as above.
- **Overpower:** no button of its own. A blocked or parried hit readies it, and the **Strike button turns gold**
  (glowing) until it's used: it keeps, with no time limit. The next strike with an enemy within 5.5 m (a tap, or the
  next swing of a held combo) is an Overpower instead: a 3 m lunge at the nearest enemy for **100**, hitting
  everything in a 2.4 m arc in front. With nobody in reach the strike is an ordinary swing and Overpower keeps.
  By style: with a shield it's a shield bash and strike that staggers what it hits for 1 s; two-handed a great chop
  (×1.3, a wider arc); dual wield strikes with both blades (two hits of ×0.65, 0.14 s apart). By weapon: a sword's is
  25% likelier to crit, an axe's arc is 60% wider, a mace's staggers for 1.4 s, a spear's reaches 1.5 m further in a
  narrow line.

## Fighting styles and weapon types
Three styles, by the weapons worn, and four weapon types. **Switch any time** with the **style button** (a smaller
button left of Charge, shown once you have a second style's weapons: a two-handed weapon, or a one-handed weapon in
the off hand), even mid-fight: it cycles weapon and shield → two-handed → dual wield, cutting a swing short (not
mid-Charge, mid-Overpower or mid-Whirlwind). The style's weapons' stats come with it; health keeps its share of the
most. A run starts in the style last used. Movement is the same in every style.

**Every style and weapon deals the same damage over a held combo** at the same weapon rating (about 37 a second at
level 1, within 5%: a test checks); they differ in how it comes.

| Style | Block | Combo (sword) |
|---|---|---|
| Weapon and shield | 80% | 10, 10, 18: three swings, one target each |
| Two-handed | 45% | 18, 27: a wide slice and a chop (0.2 / 0.26 s wind-ups), up to three targets each |
| Dual wield | 30% | 8, 8, 8, 12: four quick cuts (0.08 s wind-ups), the last a stab at up to two |

| Weapon | Speed | Last hit of the combo |
|---|---|---|
| Sword | ×1 | +20% chance to crit |
| Axe | ×0.88 | Cleaves: up to four targets, 40% wider |
| Mace | ×0.8 | Staggers what it hits for 0.8 s, poise or not (not a boss); 0.15 m shorter reach |
| Spear | ×1 | Two-handed only: three thrusts of 12, 12, 16, 3.2 m reach in a narrow line, each through up to three |

A slower weapon's swings take longer by its speed and hit harder by as much. Cleave adds its targets to a style's.

## Rage
- A red bar under the (green) health bar, **0–100**, empty at the start of a run.
- Built by **dealing damage**: **14** rage for taking an enemy from full health to nothing (brutes and guards count
  double, the Chieftain six times), so it's the same whatever your damage or the run level, and a camp gives about one
  Thunderclap. Also by **taking damage** (**0.8** per point taken), blocking a hit or shot (**4**, plus 0.8 per point that gets through), a parry
  (**6**) and Charge (**10**). The rage abilities and shrine lightning don't build it.
- It **never drains**: what you build stays for the rest of the run (no time pressure).
- None of Strike, Block, Charge or Overpower cost rage; only the **rage ability** does: **Whirlwind**, learned
  as a talent from **level 10** (its button in the fourth slot of the cluster appears once it's learned). **Thunderclap
  is set aside for now** (its rules below stay for when it comes back). Rage still builds before then.
- **Rage** runs from 0 to your **max rage**: 100 (other effects can raise it).
  **The rage bar** (under the health bar, over the warrior) shows it in sections, one per use of the rage ability:
  three on the base bar. It's hidden until Whirlwind is learned.
- **Thunderclap:** costs **33 rage** (a third of the base bar). A two-handed slam (0.32 s wind-up, 0.38 s recovery): **60** damage to everything
  within **4 m** and a **2.5 s** stun; the Chieftain only takes the damage. The button fills with rage up to the cost
  and glows when it's ready; pressed without enough rage it shakes and nothing happens.
- **Whirlwind:** costs **33 rage** (a third of the base bar). A spin with the blade out lasting **1 s**: **3** hits (at 0.22, 0.48 and 0.74 s) of
  **32** damage to everything within **3.4 m**. No stun, but the Chieftain takes all of it. You can steer while you spin
  (at 55% speed).

## Talents
| Talent | Row | Effect per rank | Max |
|---|---|---|---|
| Cruelty | 1 | +2% chance to crit | 5 |
| Toughness | 1 | +8 max health | 5 |
| Fleet Foot | 1 | +3% move speed | 5 |
| Flurry | 2 | +4% attack speed | 5 |
| Shield Mastery | 2 | Parry window +0.03 s, block 3% more | 5 |
| Whirlwind | 2 | Spend rage to spin, hitting everything around you three times | 1 |
| Cleave | 3 | Strike hits one more enemy, and swings wider | 4 |
| Blood Craze | 3 | Heal 1 per hit | 5 |
| Improved Charge | 3 | Charge cooldown 8% shorter | 5 |
| Impale | 4 | Crits deal +20% more | 5 |
| Shockwave | 4 | Charge stuns everything near where you land for 0.5 s | 3 |
| Riding | 4 | Run for 3 s to mount a horse: 60% faster | 1 |
| Battle Fury | 5 | +5% damage while at half rage or more | 3 |
| Fervour | 5 | Rage abilities heal 5% of max health | 3 |
| Momentum | 5 | Charge deals +12% more | 5 |
| Executioner | 6 | +4% damage | 5 |
| Unbreakable | 6 | +10 max health, block 3% more | 5 |
| Sweeping Strikes | 6 | Overpower hits everything around you, +10% damage | 3 |

- **Rows of three**, one talent in each column for a way to play: offence (left), defence and health (middle),
  movement and the rest (right).
- A **row opens once 5 points per row above it** are spent in the rows above (any of their talents count): row 2
  needs 5, row 4 needs 15.
- **New abilities** are one-rank talents, framed in gold, that also wait for a level: **Whirlwind** (row 2) from
  **level 10**, **Riding** (row 4) from **level 20**. Everything else can be bought up to 3, 4 or 5 ranks.
- **Impale** needs all 5 ranks of Cruelty first, and **Momentum** all 5 of Improved Charge.
- **Cleave:** a Strike hits only the nearest enemy in its arc; each rank of Cleave adds one more (2, 3, 4, 5), and from
  the first rank it swings 75% wider and 0.9 m longer.
- What can't be had yet is greyed out. A save from before the tree changed keeps what still fits and gives the rest back
  as points.
- **Shockwave:** stuns everything within 3.5 m of where you land, 0.5 s per rank. **Sweeping Strikes:** Overpower hits all the way round, 1 m further. Charge's cooldown can't go below 40% (2 s).
  Block can't stop more than 95%. All talent damage, like everything you deal, is then multiplied
  by your level and gear bonus.

## Gear
All plate: he's a warrior. Greens (uncommon) and blues (rare) for now; no prefixes, epics or set bonuses yet. An item
has a kind (an armour piece, a one-handed weapon, a shield or a two-handed weapon), an item level, a **class** by its
item level, a base, and suffixes. Item levels follow the run level: run level 1 drops item levels 1–6, run level 2
drops 7–12, and so on (`rollItem` in loot.ts).

**Slots:** six armour pieces (helm, shoulders, chest, gloves, leggings, boots), always worn, and the weapon slots of
the three fighting styles: **main hand**, **off hand**, **shield** and **two-handed**. A one-handed weapon goes in
either hand. Only the style in use counts its weapons (armour always counts).

**Classes**, a new one every five item levels, each with its own look on the warrior (below) and its own name:

| Class | Item levels |
|---|---|
| Recruit's | 1–5 |
| Iron | 6–10 |
| Steel | 11–15 |
| Knight's | 16–20 |
| Reinforced | 21–25 |
| Champion's | 26–30 |

Names: the class, then the piece: Helm, Pauldrons, Breastplate, Gauntlets, Legplates, Sabatons, Shield; one-handed
Sword, Axe or Mace; two-handed Greatsword, Greataxe, Maul or Spear (spears are two-handed only). A green adds its
suffix ("Steel Breastplate of the Bear").

**Bases:** armour pieces and shields have **armour** = share × 8 × 1.5^((item level − 1) / 6), rounded; shares: chest
1, leggings 0.8, helm and shoulders 0.6, gloves and boots 0.5, shield 1.2 (counted only in the weapon and shield
style). Weapons have a **damage** rating = 10 × 1.5^((item level − 1) / 6). Everything you deal is multiplied by the
square root of your weapon's rating over the rating of a weapon of your level (between ×0.6 and ×1.3; dual wield
averages the two blades), so an old weapon falls behind as you level and a new class is a real upgrade. With no main
hand weapon he fights with his own sword (rating 10) and shield.

**Armour** cuts a hit by armour / (armour + 128 × 1.5^((attacker level − 1) / 6)): a full set of your level's armour
takes off about a fifth. **Damage reduction** then takes its share off what's left (up to half).

**Suffixes** give the stats: an item has `1 + round(0.6 × item level)` points (one-handed weapons and shields ×1.3,
two-handed weapons ×2.6, so every style's weapons add up to the same), split between the suffix's two stats (35–65%
to the first). One pool for armour and weapons:

| Suffix | Stats |
|---|---|
| of the Bear | Health, Damage reduction |
| of the Boar | Health, Armour |
| of the Tiger | Crit chance, Crit damage |
| of the Wolf | Attack speed, Damage |
| of the Bull | Damage, Stagger chance |
| of the Stag | Health regen, Health |
| of the Eagle | Crit chance, Attack speed |
| of the Titan | Armour, Damage |
| of the Tortoise | Armour, Block |

| Stat | One point gives |
|---|---|
| Health | +2 max health |
| Armour | +3 armour |
| Damage reduction | +0.4% off every hit (up to 50%) |
| Block | +0.5% of a blocked hit stopped (to 95%) |
| Health regen | Health comes back 3% faster (and a little sooner) |
| Damage | +1% damage |
| Attack speed | +0.6% faster swings |
| Crit chance | +0.4% chance to crit |
| Crit damage | +2% on a crit |
| Stagger chance | +0.5% chance a blow (Strike, Overpower, Charge) staggers what it hits for 0.6 s, poise or not (not a boss) |

**Blues:** a quest's reward is a blue **10%** of the time instead of a green. A blue has **two different suffixes**
(each with half of 1.5× a green's points) and a name of its own: its class's word and a word for the piece
("Gravewatch Helm", "Bonesplitter"). Blues show in blue (names, icon frames, beam, sky trail) and go only if you Sell
all.

Items saved before plate keep their slot (the old weapon slot is the main hand), item level and points: Strength
points become Damage, Stamina Health, Agility Crit chance, Spirit Health regen, and they get their class's base.

## Gear you can see
Each armour piece worn shows on the warrior in its class's colours: the knight's own plate with its metal recoloured
(Recruit's worn rust-brown iron, Iron dull iron, Steel bright steel, Knight's blued steel, Reinforced blackened steel,
Champion's gold) and its cloth too (drab, green, red, royal blue, crimson, white). The arms split at the elbow
(shoulders, gloves) and the legs at the knee (leggings, boots), so every piece shows on its own; an empty slot shows
his own steel. He holds the weapons of the style in use (sword and shield: main hand and shield; two-handed; dual
wield: a blade in each hand), a model for each class and weapon type from the KayKit packs, tinted to the class's
metal (`src/ui/gearLook.ts`). In the run and on the paper doll.


## Shrines
| Shrine | Buff for 15 kills |
|---|---|
| Shrine of Power | Double damage |
| Shrine of Frenzy | 40% faster attacks, 30% faster movement |
| Shrine of Warding | Take half damage |
| Shrine of Storms | Every 0.5 s, lightning strikes the 3 nearest enemies within 7 m for 28 |

## Enemies
| Enemy | Health | Hit | Wind-up | XP | Notes |
|---|---|---|---|---|---|
| Goblin | 84 | 6 | 0.85 s | 2 | Fast, in packs. Hitting it interrupts its swing |
| Wolf | 66 | 5 | 0.7 s | 2 | The forest's: very fast, in packs, a short bite. Hitting it interrupts it |
| Rat | 45 | 4 | 0.6 s | 1 | The cave's: quick, in swarms, a nip. Hitting it interrupts it |
| Cave Spider | 200 | 14 | 1 s | 4 | The cave's heavy: a slow venomous lunge. Can't be interrupted |
| Bog Frog | 70 | 6 | 0.7 s | 1 | The swamp's: hops in, a tongue-lash. Hitting it interrupts it |
| Marsh Wasp | 50 | 5 | 0.55 s | 2 | The swamp's: very fast and fragile, a sting. Hitting it interrupts it |
| Mire Snake | 140 | 13 | 0.95 s | 4 | The swamp's: a long lunge with a clear wind-up. Hitting it interrupts it |
| Zombie | 150 | 11 | 1 s | 3 | The crypt's: slow and sturdy, a heavy swing. Lies on the floor till you come close, then rises. Hitting it interrupts it |
| Dune Bandit | 95 | 8 | 0.8 s | 2 | The desert's: quick, in gangs, a blade. Hitting it interrupts it |
| Prickling | 60 | 5 | 0.65 s | 1 | The desert's: a small biting cactus. Hitting it interrupts it |
| Thornhulk | 330 | 20 | 1.2 s | 5 | The desert's heavy: a hulking cactus with a slow punch. Can't be interrupted |
| Hobgoblin | 360 | 22 | 1.25 s | 5 | The forest's heavy: a hulking goblin with an axe. Can't be interrupted |
| Skeleton | 120 | 9 | 0.95 s | 2 | Rises from the ground. Hitting it interrupts its swing |
| Brute | 390 | 24 | 1.3 s | 5 | Can't be interrupted: block, parry or charge it |
| Snowling | 60 | 5 | 0.65 s | 1 | The snowfields': a little yeti, in swarms, a bite. Hitting it interrupts it |
| Ice Wolf | 80 | 6 | 0.7 s | 2 | The snowfields': very fast, in packs, a little tougher than the forest's. Hitting it interrupts it |
| Frost Raider | 110 | 9 | 0.85 s | 2 | The snowfields': axe-men in war parties. Hitting it interrupts it |
| Yeti | 380 | 22 | 1.25 s | 5 | The snowfields' heavy: a slow, crushing punch. Can't be interrupted |
| Chieftain | 1300 | 30 | 1.4 s | 60 | The forest's boss: waits in the ruins for his quest. Can't be interrupted |
| The Sporeking | 1400 | 32 | 1.6 s | 60 | The cave's boss: a huge, wide slam. Can't be interrupted |
| The Lich | 1000 | 26 | 1.2 s | 60 | The crypt's boss: keeps about 9 m away and hurls fireballs. Can't be interrupted |
| The Bog Tyrant | 1300 | 30 | 1.3 s | 60 | The swamp's boss: a long, narrow lunge. Can't be interrupted |
| The Sand Reaver | 1150 | 22 | 0.95 s | 60 | The desert's boss: quick, short wind-ups, often. Can't be interrupted |
| The Rime Fiend | 1500 | 34 | 1.5 s | 60 | The snowfields' boss: the toughest, a wide, crushing blow. Can't be interrupted |
| Chieftain's Guard | 480 | 18 | 1.2 s | 10 | Two rise with the Chieftain, either side of him (the other bosses bring two of their ground's toughest, with at least as much health). Can't be interrupted |
| Skeleton Archer | 102 | 8 | 0.9 s | 2 | Keeps about 8 m away and fires crossbow bolts |
| Skeleton Mage | 135 | 16 | 1.1 s | 3 | Keeps about 9 m away and throws slow, heavy fireballs |

- **Mob levels**, as in WoW. A camp's mobs are its run level's first level near the start of the map up to 4 above
  for the toughest camps (heavies one more, within the band); a boss's escort are the band's top and he's one
  above it. Each level gives ×1.5 health, ×1.35 damage and ×1.6 XP every six levels. The level shows to the left of the
  health bar (always shown while it's up; a quest-yellow sword beside it marks the mobs the quest you're on asks for, or
  the boss while he's up), coloured by the gap to yours, and the gap changes the fight both ways by
  **12% a level** (your damage × 1.12^(you − it), its damage to you × 1.12^(it − you)):

  | Colour | Its level | Your damage | Its damage | XP |
  |---|---|---|---|---|
  | Grey | 10+ below | up to ×3 | down to ×0.25 | none (a grey quest gives a twentieth) |
  | Green | 3–9 below | ×1.4–2.8 | ×0.36–0.71 | much less (−12% a level, to a tenth) |
  | White | within 2 | ×0.8–1.25 | ×0.8–1.25 | about the same |
  | Red | 3–9 above | ×0.36–0.71 | ×1.4–2.8 | a little more (+5% a level, to ×1.3) |
  | Skull (no number) | 10+ above | ×0.25 | ×4 | — you won't live to see it |

  With your level's power keeping pace (×1.5 damage every six levels), a fight at the level meant for a run level takes
  the same hits whichever run it is, and two run levels down mobs fall in one or two. Camp mobs have three times the
  health they had; the Chieftain and his guards twice. Quests have the level of the middle of their band, and their XP falls away the same way, so farming a lower run's quests isn't worth it (one run level down: well under half; two: a twentieth).

- At most **three** enemies attack at once; the rest circle, waiting their turn.
- Every attack shows a red wedge on the ground where it will land.

