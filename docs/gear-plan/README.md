# Gear and talents plan (to review and build)

Logged 2026-12-08 from Steve's conversation with another agent. **Built 2026-12-09** (the gear and fighting styles: see `docs/mechanics.md` and the decisions table; talents are still to do, as their own piece). Before that nothing here was built or decided; when Steve
confirms parts, record them in the decisions table in `docs/design.md` and the rules in `docs/mechanics.md`.

Read in order; later files refine earlier ones, and where they disagree the later one wins:

1. `1-weapon-and-combat-spec.md`: the original spec. Weapon configurations (two-handed, sword and shield, dual
   wield), weapon types (sword, axe, mace, polearm), equal baseline DPS, block strength by configuration, Overpower
   on the next attack after a block (already built, 2026-12-07), Charge varying by weapon, free weapon switching,
   weapon and configuration talents.
2. `2-talents-and-loot-refinement.md`: one talent tree; loot with base items, affixes and rarities; three questions
   at the end, left open there.
3. `3-plate-and-suffixes-refinement.md`, where Steve settled:
   - All plate (a warrior, not a rogue): no cloth, leather or mail.
   - Keep it simple to start: Uncommon (one suffix) and Rare (two different suffixes, a special name of its own); no
     prefixes, no Epics, no rarity-only stats.
   - A new item class every 5 levels, each with its own look: **six** armour pieces (helm, shoulders, chest, gloves,
     leggings, boots) and new weapons per bracket. (Steve, 2026-12-08: six, not the five in the pasted chats; leggings
     added. Read every "five armour slots" in files 2 and 3 as six.)
   - One shared suffix pool for armour and weapons.

Next session (Steve's ask):
- Review the plan against the game as it is (`docs/mechanics.md`, the current talents, gear and suffixes), flag
  opportunities to improve it and any clashes (e.g. the no-time-pressure rule, one-thumb controls, the current
  three-slot gear and talent tree, the 30-level cap), then build.
- Models are needed for the different weapon types and armour classes (six pieces per 5-level bracket); check the KayKit and
  Quaternius packs already on the `models` branch first, and find free CC0 ones for the gaps.
