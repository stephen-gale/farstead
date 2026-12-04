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
    pg.click('#stats'); pg.wait_for_timeout(150); pg.screenshot(path='shots/stats.png'); pg.click('#back')
    pg.click('#guide'); pg.wait_for_timeout(150); pg.screenshot(path='shots/guide.png'); pg.click('#back')
    pg.click('#go')
    pg.wait_for_timeout(2500)
    pg.screenshot(path='shots/room.png')
    # Walk up and fight: hold Strike.
    pg.keyboard.down('KeyW'); pg.wait_for_timeout(900); pg.keyboard.up('KeyW')
    pg.keyboard.down('KeyJ'); pg.wait_for_timeout(700); pg.screenshot(path='shots/auto.png'); pg.keyboard.up('KeyJ')
    # A goblin winding up next to him: the Block cue, then NOW.
    pg.evaluate('__tp(8, 60)'); pg.wait_for_timeout(2500); pg.screenshot(path='shots/camp.png')
    pg.evaluate("__set(s => { const e = s.enemies.find(e => e.state !== 'dead'); if (!e) return; e.pos = { x: s.player.pos.x + 1.1, z: s.player.pos.z }; e.state = 'windup'; e.t = 0.7; e.token = true; })")
    pg.wait_for_timeout(120); pg.screenshot(path='shots/cue.png')
    pg.evaluate("__set(s => { const e = s.enemies.find(e => e.state === 'windup'); if (e) e.t = 0.25; })")
    pg.wait_for_timeout(60); pg.screenshot(path='shots/now.png')
    pg.keyboard.press('KeyK'); pg.wait_for_timeout(300); pg.screenshot(path='shots/parry.png')
    # Installable: a manifest with icons, and a service worker in control.
    installable = pg.evaluate('''async () => { const r = await navigator.serviceWorker.getRegistration(); const m = await (await fetch('manifest.webmanifest')).json(); return !!r && m.icons.length >= 2; }''')
    print('installable:', installable)
    # A level-up: the ding, then three upgrades to pick from.
    pg.evaluate("__set(s => { s.xp = 39; s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; }); s.rift.kills = 10; })")
    pg.evaluate("__set(s => { s.enemies = [{ id: 900, type: 'goblin', camp: 0, home: { ...s.player.pos }, pos: { x: s.player.pos.x, z: s.player.pos.z - 1.2 }, knock: { x: 0, z: 0 }, facing: 0, hp: 1, maxHp: 28, state: 'chase', t: 0, cd: 99, token: false, orbit: 1 }]; })")
    pg.keyboard.press('KeyJ'); pg.wait_for_timeout(500); pg.screenshot(path='shots/ding.png')
    pg.wait_for_selector('.card', timeout=5000); pg.screenshot(path='shots/levelup.png')
    pg.click('.card'); pg.wait_for_timeout(1800); pg.screenshot(path='shots/boss.png')
    pg.click('#pause'); pg.wait_for_timeout(200); pg.screenshot(path='shots/paused.png')
    pg.click('#abilities'); pg.wait_for_timeout(200); pg.screenshot(path='shots/abilities.png')
    pg.click('[data-slot="3"]'); pg.click('[data-pick="block"]'); pg.wait_for_timeout(200); pg.screenshot(path='shots/abilities-moved.png')
    pg.click('#back'); pg.click('#resume'); pg.wait_for_timeout(300); pg.screenshot(path='shots/moved-in-play.png')
    if not installable: errors.append('not installable')
    print('page errors:', errors or 'none')
    b.close()
srv.shutdown()
sys.exit(1 if errors else 0)
