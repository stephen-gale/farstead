#!/usr/bin/env python3
"""The ability buttons' painted icons: J. W. Bjerk's Painterly Spell Icons (opengameart.org, CC BY 3.0; a copy on
GitHub in fossephate/multiplayerFramework, public/assets/models/icons/spells), resized to 128 px webp in
public/abilities/. Usage: python3 scripts/make-ability-icons.py <folder holding painterly-spell-icons-1..4>"""
import glob, os, sys
from PIL import Image

PICK = {  # ability: icon (the strongest, -3, version)
    'heroic': 'enchant-red', 'charge': 'needles-fire', 'cleave': 'slice-acid', 'rend': 'rip-water',
    'thunderclap': 'air-burst-sky', 'overpower': 'explosion-orange', 'execute': 'horror-red',
}
src = sys.argv[1]
os.makedirs('public/abilities', exist_ok=True)
for ability, name in PICK.items():
    f = glob.glob(os.path.join(src, 'painterly-spell-icons-*', f'{name}-3.png'))[0]
    Image.open(f).convert('RGB').resize((128, 128), Image.LANCZOS).save(f'public/abilities/{ability}.webp', quality=88)
    print(ability, '<-', os.path.basename(f))
