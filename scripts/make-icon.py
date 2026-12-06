# Renders public/icons/* and the home screen's logo (public/logo.webp) from Steve's icon art (art/icon.png: a sword
# swung through a red arc on black, a rounded square on white), so the app icon and the home screen match.
# Run from the repo root: python3 scripts/make-icon.py
from PIL import Image, ImageDraw

src = Image.open('art/icon.png').convert('RGB')
N = src.size[0]
# The art's rounded square: corners of about a sixth of its width, a little inside the edge (the white beyond it goes).
INSET, RADIUS = N * 0.003, N * 0.175

def rounded(size: int) -> Image.Image:
    """The art as a rounded square with transparent corners (for "any" icons and the home screen)."""
    big = 4  # (drawn large and scaled down, for smooth corners)
    mask = Image.new('L', (N * big, N * big), 0)
    ImageDraw.Draw(mask).rounded_rectangle([INSET * big, INSET * big, (N - INSET) * big, (N - INSET) * big], RADIUS * big, fill=255)
    out = src.convert('RGBA'); out.putalpha(mask.resize((N, N), Image.LANCZOS))
    return out.resize((size, size), Image.LANCZOS)

def full(size: int) -> Image.Image:
    """The art filling the square (its corners the art's own near-black), for maskable and Apple icons, which the
    phone rounds or masks itself."""
    bg = Image.new('RGBA', (N, N), (20, 20, 20, 255))
    bg.alpha_composite(rounded(N))
    return bg.convert('RGB').resize((size, size), Image.LANCZOS)

rounded(192).save('public/icons/icon-192.png', optimize=True)
rounded(512).save('public/icons/icon-512.png', optimize=True)
full(512).save('public/icons/maskable-512.png', optimize=True)
full(180).save('public/icons/apple-touch-icon.png', optimize=True)
rounded(360).save('public/logo.webp', quality=88)
print('icons and logo written')
