# Renders public/icons/* from the Strike button's sword (game-icons.net "broadsword" by Lorc, CC BY 3.0, the same glyph
# as in src/ui/gameIcons.ts), on the Strike button's red, so the app icon matches the biggest button in the game.
# Run from the repo root: python3 scripts/make-icon.py
import os, re
from playwright.sync_api import sync_playwright
from PIL import Image

path = re.search(r"strike: '([^']+)'", open('src/ui/gameIcons.ts').read()).group(1)

def svg(glyph: float) -> str:
    """The icon as SVG, the sword taking `glyph` of the width."""
    s = 512 * glyph; o = (512 - s) / 2
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="30%" r="75%"><stop offset="0" stop-color="#9a3022"/><stop offset="1" stop-color="#2e0a08"/></radialGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="{s * 0.02:.1f}" stdDeviation="{s * 0.012:.1f}" flood-color="#000" flood-opacity="0.75"/></filter>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate({o:.1f} {o:.1f}) scale({s / 512:.4f})" filter="url(#sh)"><path d="{path}" fill="#efe2c4"/></g>
</svg>'''

def render(glyph: float) -> Image.Image:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 512, 'height': 512})
        pg.set_content(f'<html><body style="margin:0">{svg(glyph)}</body></html>')
        pg.screenshot(path='/tmp/icon-render.png', clip={'x': 0, 'y': 0, 'width': 512, 'height': 512})
        b.close()
    return Image.open('/tmp/icon-render.png').convert('RGB')

os.makedirs('public/icons', exist_ok=True)
im = render(0.72)
im.save('public/icons/icon-512.png')
im.resize((192, 192), Image.LANCZOS).save('public/icons/icon-192.png')
im.resize((180, 180), Image.LANCZOS).save('public/icons/apple-touch-icon.png')
# Maskable: the sword kept well inside the 80% safe zone (launchers crop to a circle or squircle).
render(0.56).save('public/icons/maskable-512.png')
