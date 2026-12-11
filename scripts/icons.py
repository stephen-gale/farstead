# Builds src/ui/gameIcons.ts from game-icons.net (CC BY 3.0: credited in the game's Credits). Each entry is the icon's
# glyph path (the black background square is dropped), drawn on a 512 × 512 view box.
#   python3 scripts/icons.py <path to a clone of github.com/game-icons/icons>
import re, subprocess, sys, json
REPO = sys.argv[1]
ICONS = {
  # Abilities
  'strike': 'lorc/broadsword', 'block': 'lorc/checked-shield', 'overpower': 'lorc/sword-clash', 'thunderclap': 'lorc/earth-crack', 'whirlwind': 'lorc/spinning-sword', 'skull': 'lorc/skull-crack',
  # Talents
  'cruelty': 'lorc/ragged-wound', 'toughness': 'zeromancer/heart-plus', 'impCharge': 'delapouite/charging-bull', 'bloodCraze': 'lorc/dripping-sword',
  'shieldMastery': 'delapouite/armor-upgrade', 'impOverpower': 'lorc/sword-slice', 'flurry': 'lorc/sword-spin', 'cleave': 'lorc/axe-swing',
  'spiked': 'delapouite/spiked-shield', 'impale': 'lorc/piercing-sword', 'shockwave': 'lorc/heavy-fall', 'secondWind': 'delapouite/heart-beats',
  'fleet': 'lorc/run', 'sweep': 'lorc/whirlwind', 'wrath': 'delapouite/angry-eyes', 'focus': 'delapouite/crosshair', 'battleFury': 'lorc/muscle-up',
  'fervour': 'lorc/heartburn', 'rampage': 'delapouite/barbarian', 'reserves': 'lorc/fire-bottle', 'momentum': 'delapouite/charging-bull', 'riding': 'delapouite/cavalry', 'executioner': 'delapouite/executioner-hood', 'unbreakable': 'delapouite/heart-armor', 'juggernaut': 'darkzaitzev/ram',
  # Gear slots
  'weapon': 'lorc/broadsword', 'head': 'lorc/visored-helm', 'chest': 'lorc/breastplate', 'hands': 'delapouite/gauntlet', 'legs': 'delapouite/leg-armor', 'feet': 'lorc/boots',
  'shoulders': 'skoll/pauldrons', 'shield': 'lorc/checked-shield', 'one_axe': 'lorc/stone-axe', 'two_axe': 'lorc/battle-axe', 'one_mace': 'delapouite/flanged-mace',
  'two_mace': 'lorc/spiked-mace', 'two_sword': 'lorc/relic-blade', 'two_spear': 'lorc/barbed-spear',
  # The Archer's: bows and crossbows, and leather
  'ranged_bow': 'lorc/pocket-bow', 'ranged_crossbow': 'carl-olsen/crossbow',
  'l_head': 'lorc/hood', 'l_chest': 'lorc/leather-vest', 'l_hands': 'delapouite/gloves', 'l_legs': 'lorc/trousers', 'l_feet': 'lorc/leather-boot', 'l_shoulders': 'delapouite/shoulder-armor',
  # The Archer's moves
  'ab_arcane': 'lorc/broadhead-arrow', 'ab_concussive': 'lorc/heavy-arrow', 'ab_multishot': 'lorc/striking-arrows', 'ab_sting': 'lorc/scorpion-tail',
  'ab_mark': 'lorc/arrow-scope', 'ab_rapidfire': 'lorc/fast-arrow', 'ab_pierce': 'lorc/arrow-flights', 'ab_trap': 'lorc/snowflake-1', 'quiver': 'delapouite/quiver', 'ab_killshot': 'lorc/supersonic-arrow',
  # The Archer's talents
  'lethalShots': 'lorc/arrowhead', 'swiftShots': 'lorc/fast-arrow', 'evasion': 'lorc/dodging', 'focusedAim': 'lorc/archery-target',
  'impMultishot': 'lorc/arrow-cluster', 'impConcussive': 'lorc/heavy-arrow', 'mortalShots': 'lorc/broadhead-arrow', 'entrapment': 'lorc/frozen-block',
  'impRapidFire': 'lorc/arrowed', 'huntersFury': 'lorc/bowman', 'frostWard': 'lorc/ice-shield', 'concussiveForce': 'lorc/arrow-dunk',
  'marksman': 'delapouite/bow-arrow', 'survivalist': 'delapouite/heart-wings', 'barrage': 'lorc/striking-arrows',
  # The classes
  'cls_knight': 'lorc/visored-helm', 'cls_archer': 'lorc/high-shot',
  # Abilities (the WoW-style kit)
  'heroic': 'lorc/sword-wound', 'cleaveAbility': 'lorc/axe-swing', 'rend': 'lorc/bleeding-wound', 'execute': 'lorc/decapitation',
  # Fighting styles (the style button)
  'style_shield': 'lorc/checked-shield', 'style_two': 'lorc/broadsword', 'style_dual': 'lorc/crossed-swords',
  # Menus
  'settings': 'lorc/cog', 'stats': 'delapouite/histogram', 'sound': 'delapouite/speaker', 'muted': 'delapouite/speaker-off', 'start': 'lorc/crossed-swords', 'cloud': 'delapouite/cloud-upload', 'credits': 'delapouite/scroll-quill', 'camera': 'delapouite/video-camera', 'waypoint': 'delapouite/position-marker', 'map': 'lorc/treasure-map', 'trash': 'delapouite/trash-can',
}
out, authors = {}, set()
for key, path in ICONS.items():
    svg = subprocess.run(['git', '-C', REPO, 'show', f'HEAD:{path}.svg'], capture_output=True, text=True, check=True).stdout
    ds = [d for d in re.findall(r'<path[^>]*\sd="([^"]+)"', svg) if d != 'M0 0h512v512H0z']
    out[key] = ' '.join(ds)
    authors.add(path.split('/')[0])
lines = ['// Icons from game-icons.net (CC BY 3.0), by ' + ', '.join(sorted(authors)) + '. Built by scripts/icons.py; credited in the game.',
         '// Each is a glyph path on a 512 × 512 view box, drawn in whatever colour the button wants.',
         f'export const ICON_AUTHORS = {json.dumps(sorted(authors))};',
         'export const GAME_ICONS: Record<string, string> = {']
for k, d in out.items(): lines.append(f"  {k}: '{d}',")
# Icons turned so every arrow flies up and to the left (the Archer's): 'turn' half way round, 'flip' mirrored left to right.
TURN = {
  'ab_arcane': 'turn', 'ab_multishot': 'turn', 'ab_rapidfire': 'turn', 'ab_killshot': 'turn', 'ab_mark': 'turn', 'ab_pierce': 'flip',
  'lethalShots': 'turn', 'swiftShots': 'turn', 'mortalShots': 'turn', 'barrage': 'turn', 'impConcussive': 'turn', 'concussiveForce': 'turn',
  'huntersFury': 'flip', 'ranged_crossbow': 'flip', 'cls_archer': 'flip', 'quiver': 'flip',
}
lines += ['};', '',
          '/** Icons turned so their arrows fly up and to the left: half way round, or mirrored left to right. */',
          f'export const ICON_TURN: Record<string, \'turn\' | \'flip\'> = {json.dumps(TURN)};',
          '/** As SVG transforms, and as matrices (for canvas: `Path2D.addPath`). */',
          'export const TURN_SVG = { turn: \'rotate(180 256 256)\', flip: \'matrix(-1 0 0 1 512 0)\' } as const;',
          'export const TURN_MATRIX = { turn: [-1, 0, 0, -1, 512, 512], flip: [-1, 0, 0, 1, 512, 0] } as const;',
          '/** An icon\'s path element (turned if it\'s one to turn). */',
          'export const iconPath = (key: string) => `<path d="${GAME_ICONS[key] ?? \'\'}"${ICON_TURN[key] ? ` transform="${TURN_SVG[ICON_TURN[key]]}"` : \'\'}/>`;',
          '/** An icon as inline SVG, filled with the current colour. */',
          'export const gameIcon = (key: string, cls = \'\') => `<svg class="gi ${cls}" viewBox="0 0 512 512">${iconPath(key)}</svg>`;', '']
open('src/ui/gameIcons.ts', 'w').write('\n'.join(lines))
print(len(out), 'icons;', 'authors:', sorted(authors), round(sum(map(len, out.values())) / 1024), 'KB of paths')
