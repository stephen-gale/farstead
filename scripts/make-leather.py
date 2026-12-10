#!/usr/bin/env python3
"""The Archer's leather in each class of gear (Scout's … Stalker's): the KayKit Rogue's palette texture with its green
cloth recoloured to the class's colour and its leather to the class's leather (skin and hair stay).
src/ui/gearLook.ts puts each worn piece's texture on its part of the Rogue.
Usage: python3 scripts/make-leather.py <rogue_texture.png>   (Adventurers pack: Characters/gltf/rogue_texture.png)
Writes public/models/leather_0.webp … leather_5.webp (256 × 256)."""
import sys
from PIL import Image

SRC = sys.argv[1]
# The swatch grid: 8 columns × 4 rows. The Rogue's green cloth (tunic, hood, cape) and leather (belt, boots, bracers,
# straps); (1, 0) is her hair, left as it is.
CLOTH = [(0, 1), (1, 1), (1, 2), (2, 2), (0, 3)]
LEATHER = [(5, 0), (6, 0), (5, 1), (6, 1), (7, 1), (3, 2), (4, 2), (5, 2), (6, 2), (7, 0)]
# Each class: cloth light → dark, leather light → dark.
BRACKETS = [
    ('Scout\'s', ('#a49a74', '#3e3a26'), ('#b49470', '#4a3a28')),     # undyed: oatmeal cloth, pale leather
    ('Hide', ('#6e9a4e', '#1e3416'), ('#a0704a', '#3a2416')),         # moss green, brown hide
    ('Tanned', ('#c0563a', '#4a1610'), ('#c89a62', '#5a3a1e')),       # russet, tan
    ('Ranger\'s', ('#3aa878', '#0a3a2a'), ('#7a5236', '#261810')),    # forest green (the Rogue's own), dark leather
    ('Hardened', ('#7a4aa8', '#22103a'), ('#5a5450', '#161412')),     # deep purple, blackened leather
    ('Stalker\'s', ('#3a4a6a', '#0c1220'), ('#d8b468', '#5e4214')),   # midnight blue, gilded leather
]

def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def lerp(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

src = Image.open(SRC).convert('RGB')
W, H = src.size
cw, ch = W // 8, H // 4
for n, (name, cloth, leather) in enumerate(BRACKETS):
    im = src.copy()
    px = im.load()
    for cells, (light, dark) in ((CLOTH, cloth), (LEATHER, leather)):
        lo, hi = hexrgb(dark), hexrgb(light)
        for cx, cy in cells:
            box = [(x, y) for x in range(cx * cw, (cx + 1) * cw) for y in range(cy * ch, (cy + 1) * ch)]
            lum = {p: sum(px[p]) / 765 for p in box}
            a, b = min(lum.values()), max(lum.values())
            for p in box: px[p] = lerp(lo, hi, 0.35 + 0.65 * (lum[p] - a) / (b - a or 1))
    im.resize((256, 256), Image.LANCZOS).save(f'public/models/leather_{n}.webp', 'WEBP', quality=90)
    print(n, name)
