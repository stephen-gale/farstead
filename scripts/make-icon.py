# Renders public/icons/* and the home screen's logo (public/logo.webp): the knight charging down a rise at a goblin camp in the forest (art/icon-scene.png, rendered
# by scripts/render-icon-scene.py) with the gold sword that marks the quest's mobs (game-icons' "strike", as in
# src/ui/gameIcons.ts) at the top right. So the app icon and home match.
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
    """The picture with the sword at its top right; fit < 1 brings the sword in toward the middle (maskable icons are cut
    to a circle)."""
    out = Image.open('art/icon-scene.png').convert('RGBA').resize((N, N), Image.LANCZOS)
    m = (1 - fit) / 2 * N
    sw = sword(int(N * 0.34 * fit)); halo = Image.new('RGBA', sw.size, (255, 200, 80, 0))
    halo.putalpha(sw.getchannel('A').filter(ImageFilter.GaussianBlur(18 * fit)).point(lambda v: int(v * 0.75)))
    at = (int(m + N * 0.6 * fit), int(m + N * 0.04 * fit)); out.alpha_composite(halo, at); out.alpha_composite(sw, at)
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
