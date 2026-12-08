# ARPG Weapon and Combat System

## Design goals

The game is a low-input, mobile-friendly action RPG designed to be
playable one-handed.

Core principles:

-   Combat should be accessible and not depend on precise timing or
    complicated button combinations.
-   Basic attacks automatically chain into weapon-specific combos.
-   Block can be held continuously; it does not require timed parries.
-   Players can freely switch weapon configurations, including during
    combat and boss encounters.
-   All weapon configurations should be viable as a player's preferred
    everyday setup.
-   Weapon choice should change combat feel and tactical strengths, not
    impose general quality-of-life penalties.
-   Baseline single-target DPS should be approximately equal across
    configurations and weapon types.

## Weapon configurations

There are three configurations:

1.  Two-handed weapon
2.  One-handed weapon and shield
3.  Dual wield (two one-handed weapons)

Polearm is a dedicated two-handed weapon category.

### Two-handed

**Identity: power, heavy hits and stagger**

-   High damage per hit.
-   Slower attack cadence.
-   Strong cleave and area damage.
-   High stagger potential.
-   Powerful heavy attacks and Overpower strikes.

### One-handed weapon + shield

**Identity: defence and counterattacks**

-   Moderate damage per hit and a quicker attack cadence.
-   Strongest damage mitigation while blocking.
-   Shield bash and defensive counterattack potential.
-   Good survivability, particularly against bosses.

### Dual wield

**Identity: rapid attacks and combos**

-   Low damage per hit and the highest attack frequency.
-   Fast, flowing attack combos.
-   Strong potential for on-hit effects.
-   Less effective blocking than a shield configuration.

### Movement and usability

Movement speed should be identical for all configurations.

Do not make two-handed weapons or shield configurations slower to move
around with. A player who enjoys two-handed combat should not feel
forced to dual wield for general movement or convenience.

Avoid general movement, dodge or other quality-of-life penalties that
make one configuration the obvious default. Differences should come from
combat strengths and attack behaviour.

## Weapon types

Weapon types should have distinct identities through attack animations,
damage profiles, reach and special effects.

### Sword

**Identity: balanced and versatile**

-   Balanced damage and attack speed.
-   Medium reach.
-   Good combo potential.
-   Slashing and thrusting attacks.
-   Potential strengths: critical hits, combo consistency and reliable
    attacks.

### Axe

**Identity: heavy damage and cleave**

-   High damage per hit.
-   Slower attacks.
-   Medium reach.
-   Strong cleave and stagger.
-   Potential strengths: hitting multiple enemies and powerful finishing
    attacks.

### Mace

**Identity: crushing force and armour pressure**

-   High damage per hit.
-   Slow attack cadence.
-   Short-to-medium reach.
-   Strong stagger.
-   Potential strengths: armour penetration, concussion and damage
    against heavily armoured enemies.

### Polearm (spear)

**Identity: reach and piercing**

-   Two-handed only.
-   Longest melee reach.
-   Medium damage and relatively quick thrusts.
-   Strong linear attacks and piercing.
-   Less suited to close-range attacks when surrounded.
-   Potential strengths: hitting enemies before they reach the player
    and piercing multiple targets.

Polearm should be treated as its own two-handed category, not as a
one-handed spear that can also be used with a shield or dual wielded.

## Core combat actions

The current core actions are basic attack, block, Overpower and Charge.

### Basic attack

-   The main source of regular combat damage.
-   Repeated taps or holding the attack control should trigger automatic
    weapon-specific combos.
-   Weapon type and configuration determine the combo animations, attack
    cadence, damage per hit and final-hit effects.

Possible combo identities:

  Weapon    Basic attack identity
  --------- -----------------------
  Sword     Three quick slashes
  Axe       Two heavier chops
  Mace      Two crushing strikes
  Polearm   Three forward thrusts

Possible final-combo effects:

-   Sword: increased critical chance.
-   Axe: cleaves nearby enemies.
-   Mace: bonus stagger.
-   Polearm: pierces enemies in a line.

These are starting concepts, not fixed requirements.

### Block

-   Hold to reduce incoming damage.
-   No timing-based parry requirement.
-   Shield configuration provides the strongest block.
-   Two-handed weapons can block less effectively using the weapon.
-   Dual wield provides the weakest block, using the weapons to deflect
    attacks.

Illustrative starting damage reduction values:

  Configuration           Damage reduction while blocking
  --------------------- ---------------------------------
  Two-handed                                          25%
  One-handed + shield                                 60%
  Dual wield                                          10%

These values need playtesting and should be balanced against enemy
damage and attack patterns.

### Overpower

Overpower rewards successful defence.

Suggested behaviour:

1.  The player blocks an incoming enemy attack.
2.  Overpower becomes available.
3.  The next basic attack is automatically empowered.
4.  The empowered attack consumes the Overpower charge.

No separate Overpower button is required. A visual effect on the
character or weapon should communicate that the next attack is
empowered.

Weapon types can change the Overpower effect:

-   Sword: powerful slash with bonus critical potential.
-   Axe: wide cleave.
-   Mace: crushing blow with strong stagger.
-   Polearm: long-range piercing thrust.

Configuration can also modify the move:

-   Two-handed: powerful, high-damage strike.
-   Shield: defensive counterattack or shield-assisted strike.
-   Dual wield: rapid sequence of strikes.

### Charge

-   A forward movement attack that closes distance and damages enemies.
-   Weapon type and configuration change its animation and effect.
-   It should remain simple to activate.

Possible weapon-specific effects:

-   Sword: forward lunge and slash.
-   Axe: shoulder charge followed by an axe strike.
-   Mace: heavy bash with stagger.
-   Polearm: extended forward impale.

Possible configuration differences:

-   Two-handed: powerful charge with a heavy finishing strike.
-   Shield: shield-first bash.
-   Dual wield: spinning or rapid multi-hit attack.

## Equal baseline DPS

The central balancing principle is:

**Baseline single-target DPS should be approximately equal across all
configurations and weapon types. The damage profile and combat strengths
should differ.**

Example configuration profiles, using a target of 100 DPS:

  Configuration           Damage per hit   Attacks per second   Baseline DPS
  --------------------- ---------------- -------------------- --------------
  Two-handed                         100                  1.0            100
  One-handed + shield                 50                  2.0            100
  Dual wield                        33.3                  3.0            100

Example two-handed weapon profiles:

  Weapon      Damage per hit   Attacks per second   Baseline DPS
  --------- ---------------- -------------------- --------------
  Sword                   80                 1.25            100
  Axe                    125                  0.8            100
  Mace                   150                 0.67          \~100
  Polearm                 75                 1.33          \~100

These are illustrative starting numbers, not final balance values.

Equal DPS should be measured over a representative sustained
single-target attack cycle, accounting for combo timing, animation
recovery and missed or interrupted attacks. Do not rely only on
multiplying a tooltip hit value by a nominal attack rate.

## Distinct strengths beyond baseline DPS

Equal baseline DPS does not mean every configuration should perform
identically in every situation.

Differences should come from other combat properties:

  Category                  Two-handed   Shield          Dual wield
  ------------------------- ------------ --------------- ----------------------
  Main identity             Power        Defence         Attack frequency
  Damage profile            Large hits   Moderate hits   Small, frequent hits
  Blocking                  Moderate     Strong          Weak
  Area damage               Strong       Limited         Moderate
  Stagger                   Strong       Moderate        Low
  On-hit effect frequency   Lower        Medium          Higher

Weapon-specific strengths:

  Weapon    Additional strengths
  --------- -------------------------------------
  Sword     Critical hits and combo consistency
  Axe       Cleave and multi-enemy damage
  Mace      Armour penetration and stagger
  Polearm   Reach and piercing

These additional strengths can make a weapon better suited to a
particular encounter without making its baseline single-target damage
inherently higher.

## Balance considerations

Equal baseline DPS is the starting point, not the only balancing metric.

Watch for:

-   **Cleave:** An attack hitting several enemies can multiply effective
    damage.
-   **Critical hits:** Faster weapons may create more opportunities for
    critical strikes.
-   **On-hit effects:** Dual wield can become disproportionately strong
    if effects trigger on every hit.
-   **Stagger:** Heavy attacks may prevent enemies from attacking,
    creating defensive value beyond their damage.
-   **Armour:** Flat damage reduction disproportionately affects fast,
    low-damage attacks.
-   **Blocking:** Shield mitigation must be strong enough to feel
    worthwhile without making boss encounters trivial.
-   **Boss mechanics:** Some attacks may partially or fully bypass block
    mitigation, giving players reasons to use Charge or other responses
    rather than holding block indefinitely.

Balance the underlying single-target damage first, then tune these
additional properties through playtesting.

## Talents and progression

Talents should provide optional specialisation and deepen weapon
identities. Basic weapon behaviours should be enjoyable and functional
without talents.

Use two broad talent categories:

### Weapon-specific talents

These improve a particular weapon type, regardless of configuration.

Possible examples:

**Sword** - Improved Edge: increased basic attack damage. - Flourish:
final combo attack gains critical chance. - Riposte: Overpower deals
additional damage. - Blade Master: basic combos attack faster. -
Whirlwind: Charge hits additional nearby enemies.

**Axe** - Heavy Hitter: increased damage. - Cleave: basic attacks hit
additional enemies. - Executioner: increased damage against low-health
enemies. - Brutal Impact: Overpower causes additional stagger. -
Rampage: Charge deals increased damage.

**Mace** - Crushing Force: increased damage against armour. -
Concussion: basic attacks have a chance to stagger. - Bonebreaker:
Overpower deals bonus damage. - Heavy Impact: Charge briefly stuns
enemies. - Demolisher: increased damage against bosses.

**Polearm** - Extended Reach: increased attack range. - Piercing Thrust:
basic attacks penetrate additional enemies. - Precision: increased
critical chance against distant enemies. - Impaler: Overpower deals
increased damage. - Lancer: Charge travels further and deals more
damage.

### Configuration talents

These improve a fighting style regardless of the weapon type used with
it.

**Two-handed** - Increased heavy attack damage. - Increased stagger. -
Improved cleave. - Faster heavy attacks. - Increased Charge damage.

**Shield** - Increased block effectiveness. - Increased counterattack
damage. - Reduced movement penalty while blocking (if any is introduced;
preferably avoid movement penalties altogether). - Overpower grants
temporary defence. - Improved shield bash.

**Dual wield** - Increased attack speed. - Increased combo damage. -
Increased critical chance. - Improved on-hit effects. - Faster Charge
recovery.

Talents should enhance strengths or add interesting effects, not be
mandatory fixes for weaknesses. For example, a mace should naturally
feel powerful and slow before any talents are purchased.

## Free weapon switching

Players can freely change weapon configurations, including during combat
and boss encounters.

Suggested rules:

-   No weapon-switch cooldown.
-   No resource cost.
-   No restriction during combat.
-   Attack animations and blocking behaviour change immediately.
-   Weapon-specific talents apply whenever that weapon is equipped.
-   Configuration talents apply whenever that configuration is active.

This allows tactical choices. For example, a player might dual wield
while exploring, switch to a two-handed axe for groups, and equip a
shield when a boss appears.

Balance the strengths of each configuration rather than restricting
switching. A shield should be a useful defensive choice, but it should
not make a boss encounter trivial simply because the player can equip it
instantly.

## Mobile control philosophy

Keep the controls minimal and suitable for one-handed play.

Suggested primary controls:

-   Movement joystick.
-   Attack: hold or repeatedly tap to perform basic combos.
-   Block: hold to mitigate incoming damage.
-   Charge: tap when available.

Overpower should activate automatically on the next basic attack after a
successful block, avoiding the need for a separate button.

## Overall design summary

  -----------------------------------------------------------------------
  System                              Purpose
  ----------------------------------- -----------------------------------
  4 weapon types                      Distinct attack identities

  3 configurations                    Different combat styles

  Basic attack                        Automatic weapon-specific combo

  Block                               Hold to mitigate damage

  Overpower                           Reward for successfully blocking

  Charge                              Mobility and offensive ability

  Weapon talents                      Optional weapon specialisation

  Configuration talents               Optional fighting-style
                                      specialisation

  Free switching                      Tactical adaptation

  Equal baseline DPS                  No configuration is inherently
                                      inferior for sustained
                                      single-target damage

  Equal movement speed                No configuration is the default
                                      choice for convenience
  -----------------------------------------------------------------------

### Core design principle

Every configuration and weapon should be viable as a player's preferred
everyday choice. Players should not feel forced to dual wield for
movement, switch to a particular weapon for baseline damage, or invest
in talents just to make a weapon functional.

The choices should be about how the player wants to fight: heavy hits,
defence, rapid combos, reach, cleave, stagger and other distinctive
combat effects.
