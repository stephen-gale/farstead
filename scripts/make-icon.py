# Renders public/icons/* and the home screen's logo (public/logo.webp): a town house (art/icon-building.png, rendered
# by scripts/render-icon-building.py) against a dusk sky glowing amber behind it, with the gold sword that marks the
# quest's mobs (game-icons' "strike", as in src/ui/gameIcons.ts) at the top right. So the app icon and home match.
# Run from the repo root: python3 scripts/make-icon.py (needs rsvg-convert)
import re, subprocess, io
from PIL import Image, ImageDraw, ImageFilter

N = 1024
SWORD_PATH = re.search(r"strike: '([^']*)'", open('src/ui/gameIcons.ts').read()).group(1)

def sword(size: int) -> Image.Image:
    """The gold sword with its black outline (as the minimap and health bars draw it)."""
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -40 592 592" width="{size}" height="{size}"><path d="{SWORD_PATH}" fill="none" stroke="#000" stroke-width="64" stroke-linejoin="round"/><path d="{SWORD_PATH}" fill="#ffd24a"/></svg>'
    return Image.open(io.BytesIO(subprocess.run(['rsvg-convert'], input=svg.encode(), capture_output=True, check=True).stdout)).convert('RGBA')

def art(fit: float) -> Image.Image:
    """The picture, square; fit < 1 shrinks the house and sword toward the middle (maskable icons are cut to a circle)."""
    bg = Image.new('RGB', (N, N)); d = ImageDraw.Draw(bg)
    top, low = (22, 34, 58), (180, 108, 58)  # dusk blue to amber
    for y in range(N):
        t = min(1, (y / N) ** 1.6 * 1.25); d.line([(0, y), (N, y)], tuple(int(top[i] + (low[i] - top[i]) * t) for i in range(3)))
    glow = Image.new('L', (N, N), 0); ImageDraw.Draw(glow).ellipse([N * 0.12, N * 0.3, N * 0.88, N * 1.05], fill=150)
    bg = Image.composite(Image.new('RGB', (N, N), (255, 196, 120)), bg, glow.filter(ImageFilter.GaussianBlur(N * 0.08)))
    out = bg.convert('RGBA'); m = (1 - fit) / 2 * N
    house = Image.open('art/icon-building.png').convert('RGBA'); house = house.crop(house.getbbox())
    s = min(N * 0.8 * fit / house.width, N * 0.78 * fit / house.height); house = house.resize((int(house.width * s), int(house.height * s)), Image.LANCZOS)
    out.alpha_composite(house, ((N - house.width) // 2 - int(N * 0.04 * fit), int(N - m - house.height - N * 0.07 * fit)))
    sw = sword(int(N * 0.36 * fit)); halo = Image.new('RGBA', sw.size, (255, 200, 80, 0))
    halo.putalpha(sw.getchannel('A').filter(ImageFilter.GaussianBlur(18 * fit)).point(lambda v: int(v * 0.7)))
    at = (int(m + N * 0.6 * fit), int(m + N * 0.05 * fit)); out.alpha_composite(halo, at); out.alpha_composite(sw, at)
    return out

def rounded(size: int) -> Image.Image:
    """Rounded square with transparent corners (for "any" icons and the home screen)."""
    mask = Image.new('L', (N * 2, N * 2), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, N * 2 - 1, N * 2 - 1], N * 0.35, fill=255)
    out = art(1.0); out.putalpha(mask.resize((N, N), Image.LANCZOS))
    return out.resize((size, size), Image.LANCZOS)

def full(size: int, fit: float) -> Image.Image:
    """Filling the square, for maskable and Apple icons, which the phone rounds or masks itself."""
    return art(fit).convert('RGB').resize((size, size), Image.LANCZOS)

rounded(192).save('public/icons/icon-192.png')
rounded(512).save('public/icons/icon-512.png')
full(512, 0.8).save('public/icons/maskable-512.png')  # (inside the safe circle)
full(180, 1.0).save('public/icons/apple-touch-icon.png')
rounded(360).save('public/logo.webp', quality=88)
print('icons and logo written')
