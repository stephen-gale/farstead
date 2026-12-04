# Builds were done by `npm run shot`; this serves dist/, plays a few seconds headlessly at a phone's size
# (393 x 744, Steve's Android with Chrome's address bar) and saves screenshots into shots/.
import http.server, socketserver, threading, os, sys
from functools import partial
from playwright.sync_api import sync_playwright

os.makedirs('shots', exist_ok=True)
handler = partial(http.server.SimpleHTTPRequestHandler, directory='dist')
handler.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
chrome = os.environ.get('CHROME', '/usr/bin/google-chrome')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 393, 'height': 744}, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(f'http://127.0.0.1:{port}/#autotest')
    pg.wait_for_selector('#go', timeout=60000)
    pg.screenshot(path='shots/title.png')
    pg.click('#go')
    pg.wait_for_timeout(2500)
    pg.screenshot(path='shots/room.png')
    # Walk up towards the enemies, then fight with the keyboard.
    pg.keyboard.down('KeyW'); pg.wait_for_timeout(900); pg.keyboard.up('KeyW')
    pg.keyboard.press('KeyL'); pg.wait_for_timeout(250)
    pg.screenshot(path='shots/charge.png')
    pg.keyboard.down('KeyJ'); pg.wait_for_timeout(450)
    pg.screenshot(path='shots/combo.png')
    pg.wait_for_timeout(900); pg.keyboard.up('KeyJ')
    pg.screenshot(path='shots/after.png')
    # Installable: a manifest with icons, and a service worker in control.
    installable = pg.evaluate('''async () => { const r = await navigator.serviceWorker.getRegistration(); const m = await (await fetch('manifest.webmanifest')).json(); return !!r && m.icons.length >= 2; }''')
    print('installable:', installable)
    if not installable: errors.append('not installable')
    print('page errors:', errors or 'none')
    b.close()
srv.shutdown()
sys.exit(1 if errors else 0)
