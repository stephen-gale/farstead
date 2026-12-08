I'd approach this with two interconnected progression systems:

* Talents: Long-term character development. Players choose what their character becomes good at.

* Equipment: Randomised loot that constantly gives players reasons to explore, fight enemies and hunt for better combinations.

I think you can achieve everything you're describing with one main talent tree, rather than separate trees for health, weapons, defence, etc.

For loot, I'd use a combination of fixed item identities, randomised stats and randomised affixes. That gives you variety without needing hundreds of manually designed items.

### Part 1 – Talent system

### 1\. One talent tree with specialisations

I'd have a single interconnected talent tree.

Players earn talent points as they level up and spend them on nodes. Some nodes are general character improvements, while others unlock optional specialisations.

Think of it as a web of progression rather than three separate trees.

![How Does a Developer Make an Addictive Isometric Action RPG? | by Alex Cicala | The Game Development Library by Black Shell Media | Medium](https://images.openai.com/static-rsc-4/4q_9sUNpeJcODkM_fwg6Ojcy2e_4fMFmnpno3fWhrWmQ7K37ii5VVwLUoiaFnzg-GWimm1X0eiS6wJfsZjQpPEhWndf2V4VQ7KLuaUako6ucgOlD7HfKDGC_Aj86rJXjJRJLRP06ylLnTJIie82dvIfjmLr-qKzc2ZRvV42WSUYdJgoSGqm6-IGyN_hc10rG?purpose=fullsize)

I'd divide the talents into three broad categories, but keep them all on the same tree:

| Category       | What it improves                                  |
| -------------- | ------------------------------------------------- |
| Physical       | Health, regeneration, movement, stamina           |
| Combat         | Damage, attack speed, critical chance, defence    |
| Specialisation | Weapon types, configurations and unique abilities |

These are organisational groupings, not separate trees.

### 2\. General character talents

These are important because they let players develop their character independently of their equipment.

I'd include:

| Talent       | Effect                                            |
| ------------ | ------------------------------------------------- |
| Vitality     | Increased maximum HP                              |
| Regeneration | Increased health regeneration                     |
| Swiftness    | Increased movement speed                          |
| Endurance    | Increased stamina or resource pool, if applicable |
| Resilience   | Reduced incoming damage                           |
| Precision    | Increased critical chance                         |
| Strength     | Increased physical damage                         |
| Fortitude    | Increased resistance to stagger                   |

Some talents could have multiple ranks.

For example:

Vitality

* Rank 1: +3% maximum HP

* Rank 2: +3% maximum HP

* Rank 3: +4% maximum HP

This gives players straightforward progression without having to commit to a particular weapon.

### 3\. Specialisation talents

This is where I'd make the system interesting.

Rather than requiring players to choose a permanent class, let them unlock specialisations as they progress.

Examples:

* Berserker: Increased damage when below 50% health.

* Guardian: Increased block effectiveness.

* Duelist: Increased critical chance against individual enemies.

* Executioner: Increased damage against low-health enemies.

* Juggernaut: Increased resistance to stagger.

* Vampiric: Recover a small amount of health from dealing damage.

These should be optional enhancements, not prerequisites for using a weapon or configuration.

### 4\. Weapon talents within the same tree

I'd also include weapon mastery nodes.

For example, a Sword Mastery node might unlock a sword-specific bonus, while Axe Mastery unlocks cleave improvements.

The important distinction:

* You can use every weapon without investing talent points.

* Talents make you better at particular weapons.

* You can invest in multiple weapon types.

* No talent should make a weapon mandatory.

I'd avoid making players choose between health and weapon mastery too aggressively. General character improvements should remain accessible throughout progression.

### Part 2 – Armour and equipment

I think this is where you can create a really addictive loot-hunting loop.

I'd use a system inspired by traditional ARPGs: recognisable base items, randomised attributes, prefixes and suffixes, and different rarities.

The key is that the item type determines its identity, but its randomised stats determine whether it's worth keeping.

### 1\. Equipment slots

You have five armour slots:

![metal knight helmet with visor dark souls emoji | AI Emoji Generator](https://images.openai.com/static-rsc-4/pPHu7U4EBF_wGgZrs0MDOJ4h1JQrKNFr7bIzOpA1vbCv0mZzHPYkMUEq3nRzqS7NxQJPHpog0ehBla3N8X9F5HeMEWIIGEOfh_njHFbERRK8mHwjAG1P8bsqSWCIF5-PZU0o-B_GgLN6rN5v7ZgAbCgXjcEMyx_YrwuFCg8zrrfUnFlZJ419JWCZr4I2gCNu?purpose=fullsize)

Helm

![Pauldron - Pauldrons & Spaulders Armor - Calimacil](https://images.openai.com/static-rsc-4/YD8sR24QlY-Dc7FYUd4R5o18uwdZ3tVu5-OeClJT74o-j3gTbGoeg86kB5_nEOLmGigeoMUlynQJ_-p6AwqBbTb0s6g8oOnta_VNOGN4jIAHjvaCG1K4ybPA1e85bIgY_P0fSqVg3oXEK31GJA8m3HJWLTBZuumZn4lrGQx1wKuN-3KZTxZQoyvhFgg7h3Ts?purpose=fullsize)

Shoulders

![Free Game Assets](https://images.openai.com/static-rsc-4/h9-dhFguWKO7kRxWixkQuAj3CtWqIc4k4nhadX5Oe2L1eP7viG5NlpmtIjKhGQKHtNxsntkakm6BstTpyrC6mAklIOKfrKnZumilJGRT-DX1GfWmbthfIMeKELM2aboVubGG-Al3oESnDTswIGFS3Cnw6oDO7-2Kcpn-RdRZooxA9wwFHIIILDoasfERXVyu?purpose=fullsize)

Chest

![Fantasy Gauntlet 3d Model: Armored Gauntlet With Gold Trim, Fantasy Style Glove, Dark Gray Plates And Plate | Tripo AI](https://images.openai.com/static-rsc-4/MZYj4-bjg5jH7b99xPlT0SGk8Zc_GR18fxwPpfjnWkhltJQLA-Sm-w4H_qMQi4O3Kd158LnPsUbVnE8LNC8pVz1a1l532TE05KUiScJD4YSh4k3Rn7NhlPfCrjBPj3JWNcSZ-1g0Qgbc0bNTxfq-nESeUM6K-cYcIx4urtEBZ3h0wb27ckw_XPHJdOGdd6dM?purpose=fullsize)

Gloves

![HLW - Hero Lane Wars | Lane Defense MOBA](https://images.openai.com/static-rsc-4/2w4O2ZCKee-tv16Y1nRnE8YUADC8H3gtsFCzvFP-dcbvorQ9YzM2RZGdyaWwP4819p3CxnOLfFcIFOrC5EGd7IKdRrL1gqRXd6RQhX9-1eMBCMwqjfraoGP2Jic69IlMidyqjDZEgCJSnhcRuuuPgY3uv6SKLpypiXq5DywgCg0aNkRHC4og4TB7qt3ib4S-?purpose=fullsize)

Boots

Each armour piece can have:

* Base armour value.

* One or more inherent attributes.

* Randomised prefixes.

* Randomised suffixes.

For weapons, I'd have separate equipment slots for each configuration:

| Configuration | Equipment                          |
| ------------- | ---------------------------------- |
| Two-handed    | Two-handed weapon                  |
| Shield        | Main-hand weapon + shield          |
| Dual wield    | Main-hand weapon + off-hand weapon |
| Polearm       | Two-handed polearm                 |

This is important because players can maintain all their configurations without having to constantly swap individual pieces around.

### 2\. Base armour types

I'd create several base items for each slot within each level range.

For example, imagine a level 10–19 equipment tier:

![Leather Medieval Hood Mask – Gothic Hooded Cowl Cape – Renaissance Costume Head Cover - Etsy Australia](https://images.openai.com/static-rsc-4/a0hN6GstfUadzUJaOasdnosMB73EiMAr6g0skCtNSi0y2Yu6-ctby4En10o1sU_lzLxbNDtQMjtQdhW-EgDxNcp589CLQKHYXo5s4dcz0ib4Bc7o7F7qb_13BbGmomKh3IfUUSGt4GYZ9uGeamZQkzHZ2p8kqHp4JC4IdCQqPqb5w4TZrlgCFEXg-MDB6gp8?purpose=fullsize)

Leather Hood

* Low armour

* Slightly higher movement-related potential

* Suited to agile characters

![Tutorial de Adds | Wiki Metin2 Legado](https://images.openai.com/static-rsc-4/RN9wU53J_F4IDYbPnDDYs6aLGOxoGs4ikgFV7GhCl_TWQrWfOoKDnezfFX9FoKA0lMU1-RA4-ObG0UGHC2P3Wih1Dl0ebVK8w97EqIYyBZZtZQOUbYOZaqsCZkq8dDvCKDa2i3-J_1jjxg2If55Njzlx01JywAeyn6HX498umR131zeFbtrooLF_t1onoR4n?purpose=fullsize)

Iron Helm

* Medium armour

* Balanced attributes

* General-purpose equipment

![Dead Rails | Roblox Item - Rolimon's](https://images.openai.com/static-rsc-4/HYc-nmm7eCvUtyRCQxiuoA5jzgjPnzae0f-zCQYvuA5pSzqKC3NKViPlz4AAn86GaM3ioPVut1zc-KeiEQMF566qbG5imAewV9flWS53gopygHTA-dFeezc2oe2mLXCb-XiBoe9OaijFTeVdH_5h5_3J1v1Ll64clQxuhBKisk7AKPq-h5mRQHFFO11HQlXy?purpose=fullsize)

Heavy Helm

* High armour

* Potentially more health or resilience

* Suited to defensive characters

You could have three to five base items per slot per level range.

However, I'd be careful about making leather inherently worse than plate or vice versa. Armour types should have different stat profiles, not simply different power levels.

For example:

| Armour type | Natural strengths                               |
| ----------- | ----------------------------------------------- |
| Cloth       | Mana/resource regeneration, magic-related stats |
| Leather     | Critical chance, movement-related stats         |
| Mail        | Balanced armour and health                      |
| Plate       | High armour and resilience                      |

This also means a player who likes dual wield isn't forced to wear leather, and a two-handed warrior isn't forced into plate.

### 3\. Randomised prefixes and suffixes

This is probably the most important part of your loot system.

I'd use two affix slots:

* Prefix: Appears before the item name.

* Suffix: Appears after the item name.

For example:

* Sturdy Iron Helm

* Iron Helm of the Tiger

* Powerful Iron Helm of the Bear

Each affix provides a stat bonus.

### Example prefixes

| Prefix       | Possible bonus                |
| ------------ | ----------------------------- |
| Sturdy       | Increased armour              |
| Vital        | Increased maximum HP          |
| Powerful     | Increased physical damage     |
| Swift        | Increased attack speed        |
| Resilient    | Increased damage resistance   |
| Keen         | Increased critical chance     |
| Regenerating | Increased health regeneration |
| Nimble       | Increased movement speed      |

### Example suffixes

I'd give suffixes more personality, using animals and archetypes.

| Suffix         | Possible bonus                         |
| -------------- | -------------------------------------- |
| Of the Tiger   | Critical chance and critical damage    |
| Of the Boar    | Maximum HP and armour                  |
| Of the Wolf    | Attack speed and movement speed        |
| Of the Bear    | Maximum HP and damage resistance       |
| Of the Eagle   | Critical chance and attack range       |
| Of the Serpent | Damage over time and attack speed      |
| Of the Stag    | Health regeneration and movement speed |
| Of the Giant   | Physical damage and stagger            |

These are examples rather than fixed definitions.

I particularly like animal-themed suffixes because they're easy to recognise and remember. Players can start hunting for particular affixes rather than just looking for higher item levels.

### 4\. How randomised loot should actually work

I'd use a generation system with four components:

### Example generated item

![3D model Fantasy Medieval Knight Helmet VR / AR / low-poly | CGTrader](https://images.openai.com/static-rsc-4/WVY02DPaOqbNebGJERqYGfTIIfcekXl6SdhqeuOH-S2_otbIfk9g-Dk7_ORQ4_ds7q5xeyovvyfRjb-k1PMrqLJIJyO7SttrQfR4FosqOenD-TyoDQK_WhggwJSTMwUNUeJcmSqK5B2aydu3EwzyB1V_DXRW5qGJBCnz5B-eqBcCxXsKzEIPhDZfafQRQR1E?purpose=fullsize)

Rare

Vital Iron Helm of the Bear

Level 15 · Helm

### 125

Armour

Base attributes

\- 125 Armour

Prefix: Vital

\- +8% Maximum HP

Suffix: Of the Bear

* +5% Maximum HP

* +3% Damage Resistance

    Total HP bonus

    ### +13%

The generation process:

* Select an equipment slot.

* Select a base item appropriate to the player's level.

* Generate its base armour value.

* Roll a prefix from the available prefix pool.

* Roll a suffix from the available suffix pool.

* Generate the numerical strength of each affix.

This gives you a huge number of possible combinations without needing to manually create every item.

### 5\. Rarity system

I'd start with four rarities.

| Rarity   | Affixes | Purpose                |
| -------- | ------- | ---------------------- |
| Common   | None    | Basic equipment        |
| Uncommon | 1       | Early upgrades         |
| Rare     | 2       | Main equipment hunting |
| Epic     | 3       | Powerful equipment     |

Potentially introduce Legendary items later, with a unique effect rather than simply more random stats.

CommonUncommonRareEpicLegendary

One important detail: I'd make rarity affect the number of affixes and their possible quality, rather than simply multiplying all stats.

A well-rolled Rare item should occasionally be better than a poorly rolled Epic item.

### 6\. How to make hunting for best-in-slot interesting

This is where I'd introduce some controlled randomness.

Imagine three different level 15 helmets:

![Medieval Knight Barbute Iron 3D Model - TurboSquid 1286462](https://images.openai.com/static-rsc-4/BtUzd3Cb17CSBFooVdssAzVub_igkU9yUsbwn8Ir5P9OtziyogSz4IqWDps7TJE05cQSlpJc38a73Mhi8LGQTlAYVSd91KdrSj0wLJhmyQ85jYFM35zLwSHE2NnDXVVtw4TENHUGDvjw8wwbye24hftMSktLvla8EnIkeWaOdYOEnxaLeu70BxjrWsF3gKQT?purpose=fullsize)

Iron Helm

Rare

* 125 Armour

* +8% HP

* +5% Critical chance

![Sage's Hood - Dragon's Dogma 2 Database | Gamer Guides®](https://images.openai.com/static-rsc-4/kPygNV4HXvfLNSe7bwR_rksph6vCmVUosEWzbULlsn1LyLAEv4wilycAxe8FiPGFn1xA0zM9VcswJqXF6xsKEcbj-H7Ty701OESCvMsajpwVsM3cSy08YfXa9zh09U8CmGqZErqhHqaUXWheqceVzvPCpVYFJe_Sx0x-kr5KLEc03wXxRs0KAqF2ls3mIENz?purpose=fullsize)

Ranger Hood

Rare

* 95 Armour

* +10% Critical damage

* +4% Movement speed

![RPG Game Item Icons Midjourney Prompt | PromptBase](https://images.openai.com/static-rsc-4/mh3ZE_iAn0O6CMNqF1KUYmxKoMzY0pT87SLzfcSCgx9y7JYCZ-m8QSxrNl83nP1dMs5IWAwFcEIR1TG7YxAFtxCu0YyFQ6cbPvfyXjx8dIhOGO9aIItcNkzAmpc-rXAwunC5xSAo6KdYWqTjB-KD3hY1eVlzfumdSEfkRMESIcmp2PFERQYQ5uE1vaVc1zf0?purpose=fullsize)

Knight's Helm

Epic

* 155 Armour

* +12% HP

* +4% Damage resistance

* +3% Health regeneration

All three are potentially desirable depending on the player's build.

But the real excitement comes when the player finds an exceptional random roll.

For example, they might find a Ranger Hood with:

* +12% Critical chance.

* +10% Critical damage.

* +5% Movement speed.

Even if the item has lower armour, a player pursuing a critical-hit build might consider it their best-in-slot helmet.

This is what I'd aim for: players hunting for the perfect combination of base item and affixes, rather than simply replacing everything with the highest-level item.

### 7\. Level ranges and item progression

I'd use equipment tiers rather than introducing entirely new armour sets every few levels.

For example:

| Character level | Equipment tier |
| --------------- | -------------- |
| 1–9             | Basic          |
| 10–19           | Iron           |
| 20–29           | Steel          |
| 30–39           | Reinforced     |
| 40–49           | Exceptional    |
| 50–59           | Masterwork     |
| 60+             | Endgame        |

Within each tier, you have several base item variations.

Items should have an item level within their tier, which influences:

* Base armour.

* Base weapon damage.

* Maximum affix values.

* Which affixes can roll.

This lets a level 19 item potentially be better than a level 12 item of the same base type, without making the lower-level item completely worthless.

I'd also allow some affixes to appear only at higher tiers.

For example, early equipment might roll +3% HP, while endgame equipment could roll +12% HP.

### 8\. Avoiding boring loot

There are a few things I'd deliberately build into the loot system.

A. Don't randomise everything

Keep base item identities recognisable. A Knight's Helm should always have a high armour profile, even though its affixes vary.

B. Make affixes useful in different combinations

A player shouldn't only want Strength and Critical Chance. Health regeneration, movement speed, defence and other stats should all have viable uses.

C. Introduce rare affix combinations

Some combinations should be uncommon. Finding an item with both Of the Tiger and a powerful critical prefix should feel exciting.

D. Allow players to improve equipment

Eventually, consider a crafting system where players can reroll one affix, upgrade an item's level or replace a prefix/suffix.

This helps avoid the frustration of finding an almost-perfect item with one disappointing stat.

E. Make drops relevant to the character

The player should regularly find equipment they can use, but shouldn't exclusively receive their currently equipped weapon type.

### Part 3 – How I'd put everything together

Here's the overall structure I'd recommend.

### Character progression

Character level

Provides talent points and unlocks higher equipment tiers.

Single talent tree

Health, regeneration, movement, damage, defence and weapon specialisations.

Equipment progression

Five armour slots and separate weapon configurations.

Randomised loot

Base items + item levels + prefixes + suffixes + rarity.

Build optimisation

Players hunt for equipment that complements their chosen talents and combat style.

### My biggest recommendation: separate item power from build identity

Talents should determine what the player wants to specialise in. Equipment should give them opportunities to improve that build.

For example:

* Talents increase critical chance.

* Equipment provides critical damage.

* A Tiger suffix provides more critical chance.

* A particular helmet base has a useful inherent bonus.

The player starts recognising combinations that work together.

That's the foundation of a compelling ARPG loot system.

### A few decisions I'd like to settle before designing the detailed loot tables

There are three things that will significantly influence the system:

1\. Should equipment have primary attributes as well as secondary stats?

Both – Strength, Agility, Vitality etc. plus HP, crit, armour, regeneration.

Secondary stats only – HP, crit, armour, attack speed, regeneration, etc.

2\. How many random affixes should a normal item have?

One prefix + one suffix for Rare items.

Variable number depending on rarity.

Three or more possible affixes on higher rarities.

3\. Should armour be shared across all weapon configurations?

Yes – one set of five armour pieces for every stance.

No – each stance has its own armour loadout.

Submit choices

My initial preference would be shared armour, variable affixes by rarity, and secondary stats alongside a small number of primary attributes.

