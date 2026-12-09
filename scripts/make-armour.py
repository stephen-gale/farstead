#!/usr/bin/env python3
"""The warrior's armour in each class of gear (Recruit's … Champion's): the KayKit knight's palette texture with its
metal swatches recoloured to the class's metal and its red cloth to the class's colour (leather and skin stay).
src/ui/gearLook.ts puts each worn piece's texture on its part of the knight.
Usage: python3 scripts/make-armour.py <knight_texture.png>   (Adventurers pack: Characters/gltf/knight_texture.png)
Writes public/models/armour_0.webp … armour_5.webp (256 × 256)."""
import sys
from PIL import Image

SRC = sys.argv[1]
# The swatch grid: 8 columns × 4 rows. Metal swatches the knight uses, and its red cloth (cape, rosette).
METAL = [(3, 0), (4, 0), (7, 0), (7, 1), (2, 1), (3, 1)]
CLOTH = [(0, 1), (2, 2)]
# Each class: metal light → dark, cloth light → dark. (The same metal colours as the item icons: TINT in itemIcons.ts.)
BRACKETS = [
    ('Recruit\'s', ('#b8a690', '#4a3e32'), ('#8a7650', '#3e3220')),   # worn, rust-brown iron; drab cloth
    ('Iron', ('#b4b8bc', '#40464e'), ('#4e6e46', '#1e2e1c')),         # dull iron; dark green
    ('Steel', ('#eef2f6', '#6a7480'), ('#d03a34', '#5a1018')),        # bright steel; red
    ('Knight\'s', ('#c8d8f0', '#32466a'), ('#3a5ec8', '#14204e')),    # blued steel; royal blue
    ('Reinforced', ('#8a8e98', '#1e2026'), ('#7a1c1c', '#2a0808')),   # blackened steel; dark crimson
    ('Champion\'s', ('#f6e0a0', '#7a5418'), ('#f4f0e6', '#8a7e6a')),  # gold; white
]

def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def lerp(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

src = Image.open(SRC).convert('RGB')
W, H = src.size
cw, ch = W // 8, H // 4
for n, (name, metal, cloth) in enumerate(BRACKETS):
    im = src.copy()
    px = im.load()
    for cells, (light, dark) in ((METAL, metal), (CLOTH, cloth)):
        lo, hi = hexrgb(dark), hexrgb(light)
        for cx, cy in cells:
            # The swatch's own range of brightness, mapped onto the class's colour.
            box = [(x, y) for x in range(cx * cw, (cx + 1) * cw) for y in range(cy * ch, (cy + 1) * ch)]
            lum = {p: sum(px[p]) / 765 for p in box}
            a, b = min(lum.values()), max(lum.values())
            for p in box: px[p] = lerp(lo, hi, (lum[p] - a) / (b - a or 1))
    im.resize((256, 256), Image.LANCZOS).save(f'public/models/armour_{n}.webp', 'WEBP', quality=90)
    print(n, name)
