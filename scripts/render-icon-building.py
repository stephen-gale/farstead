# Renders a town building (default the red house) on transparent, lit as the game lights it, for the app icon:
# art/icon-building.png, which scripts/make-icon.py turns into the icons. Run from the repo root (needs Playwright):
#   python3 scripts/render-icon-building.py t_home_a_red:0.6     (model name in public/models/props, turn in radians)
PAGE = r'''<!doctype html><html><body style="margin:0;background:transparent">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const q = new URLSearchParams(location.search), N = 1024;
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(N, N); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x5a4a30, 1.3));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.6); sun.position.set(-4, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); scene.add(sun);
const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/public/models/props/' + q.get('m') + '.glb');
const m = g.scene; m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
const s = 2 / Math.max(size.x, size.y, size.z); m.scale.setScalar(s); m.position.set(-c.x * s, -box.min.y * s, -c.z * s);
const pivot = new THREE.Group(); pivot.add(m); pivot.rotation.y = +(q.get('rot') || 0.6); scene.add(pivot);
const ground = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), new THREE.ShadowMaterial({ opacity: 0.35 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
const h = size.y * s; cam.position.set(0, h * 0.55 + 2.2, 5.4); cam.lookAt(0, h * 0.45, 0);
r.render(scene, cam); window.done = true;
</script></body></html>
'''
from playwright.sync_api import sync_playwright
import sys, os, mimetypes
REPO = os.getcwd()
def serve(route):
    path = route.request.url.split('http://icon.local', 1)[1].split('?')[0]
    if path == '/render.html': return route.fulfill(body=PAGE, content_type='text/html')
    f = REPO + path
    if not os.path.isfile(f): return route.fulfill(status=404)
    route.fulfill(path=f, content_type='text/html' if f.endswith('.html') else 'text/javascript' if f.endswith('.js') else 'application/octet-stream')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1024, 'height': 1024})
    pg.route('http://icon.local/**', serve)
    for spec in sys.argv[1:]:
        m, rot = spec.split(':')
        pg.goto(f'http://icon.local/render.html?m={m}&rot={rot}'); pg.wait_for_function('window.done', timeout=60000)
        pg.locator('canvas').screenshot(path='art/icon-building.png' if len(sys.argv) == 2 else f'art/{m}.png', omit_background=True)
    b.close()
