# Renders public/icons/* from the knight's sword model (scripts/icon/index.html) with the Vite dev server.
import subprocess, time, os, signal
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFilter
srv = subprocess.Popen(['npx', 'vite', '--port', '5199', '--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, preexec_fn=os.setsid)
time.sleep(4)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 512, 'height': 512})
        errs = []; pg.on('pageerror', lambda e: print('ERR', e)); pg.on('console', lambda m: print('CON', m.text))
        pg.goto('http://localhost:5199/scripts/icon/index.html')
        pg.wait_for_function('window.done === true', timeout=20000)
        pg.locator('#c').screenshot(path='/tmp/icon-render.png', omit_background=True)
        print('errors', errs)
        b.close()
finally:
    os.killpg(os.getpgid(srv.pid), signal.SIGTERM)
sword = Image.open('/tmp/icon-render.png').convert('RGBA')
# Background: the game's dark dungeon red, lighter in the middle.
bg = Image.new('RGBA', (512, 512))
d = ImageDraw.Draw(bg)
for r in range(380, 0, -4):
    t = r / 380
    d.ellipse((256 - r, 236 - r, 256 + r, 236 + r), fill=(int(106 * (1 - t) + 20 * t), int(36 * (1 - t) + 10 * t), int(32 * (1 - t) + 14 * t), 255))
# A thick dark outline round the silhouette, like the game's chunky style.
alpha = sword.split()[3].point(lambda a: 255 if a > 40 else 0)
ring = alpha.filter(ImageFilter.MaxFilter(23)).filter(ImageFilter.GaussianBlur(1.2))
bg.paste((18, 10, 16, 255), (0, 0), ring)
bg.alpha_composite(sword)
im = bg.convert('RGB')
im.save('public/icons/icon-512.png')
im.resize((192, 192), Image.LANCZOS).save('public/icons/icon-192.png')
im.resize((180, 180), Image.LANCZOS).save('public/icons/apple-touch-icon.png')
# Maskable: the art inside the 80% safe zone, on the background's edge colour.
m = Image.new('RGB', (512, 512), (20, 10, 14)); m.paste(im.resize((410, 410), Image.LANCZOS), (51, 51)); m.save('public/icons/maskable-512.png')
