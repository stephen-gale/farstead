#!/usr/bin/env python3
"""The ability buttons' icons, rendered from the game's own low-poly models by tools/icons.ts (a page the Vite dev
server serves; not part of the game's build), saved as 128 px webp in public/abilities/. Usage:
python3 scripts/make-ability-icons.py   (needs `npm install` and Chrome, as `npm run shot` does)"""
import base64, io, os, subprocess, time
from PIL import Image
from playwright.sync_api import sync_playwright

port = 5199
server = subprocess.Popen(['npx', 'vite', '--port', str(port), '--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(4)
    chrome = os.environ.get('CHROME', '/usr/bin/google-chrome')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chrome, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 1200, 'height': 400})
        errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(f'http://127.0.0.1:{port}/tools/icons.html')
        pg.wait_for_function('window.__icons', timeout=120000)
        icons = pg.evaluate('window.__icons')
        pg.screenshot(path='shots/ability-icons.png')
        b.close()
    os.makedirs('public/abilities', exist_ok=True)
    for name, url in icons.items():
        im = Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1]))).convert('RGB').resize((128, 128), Image.LANCZOS)
        im.save(f'public/abilities/{name}.webp', quality=90)
        print(name)
    print('page errors:', errors or 'none')
finally:
    server.terminate()
