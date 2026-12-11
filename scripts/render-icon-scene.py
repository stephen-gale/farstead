# Renders the app icon's picture, art/icon-scene.png: a busy corner of the town (the red house, tavern, smithy, market,
# well, church and windmill), the wall far back, against a dusk sky (the game's own models, lit as the game
# lights them). scripts/make-icon.py adds the quest's gold sword and makes the icons. Run from the repo root (needs
# Playwright); the camera can be moved with query values, e.g. python3 scripts/render-icon-scene.py "fov=22&cy=9.5".
from playwright.sync_api import sync_playwright
import sys, os
PAGE = r'''<!doctype html><html><body style="margin:0">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const N = 1024, T = 4, F = 0.73, q = new URLSearchParams(location.search);
let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; // (the same picture every time)
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(N, N); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
// Dusk sky: deep blue above to amber at the horizon; fog the same amber so the ground melts into it.
const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256; const g2 = sky.getContext('2d');
const gr = g2.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#16213a'); gr.addColorStop(0.1, '#33314f'); gr.addColorStop(0.22, '#b4765c'); gr.addColorStop(0.32, '#eaa564'); gr.addColorStop(1, '#e9a463'); g2.fillStyle = gr; g2.fillRect(0, 0, 4, 256);
const skyTex = new THREE.CanvasTexture(sky); skyTex.colorSpace = THREE.SRGBColorSpace; scene.background = skyTex;
scene.fog = new THREE.Fog(0xe9a463, 30, 85);
scene.add(new THREE.HemisphereLight(0xc8d8ff, 0x6a5030, 1.2));
const sun = new THREE.DirectionalLight(0xffd9a8, 3.0); sun.position.set(-8, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 }); sun.shadow.bias = -0.0005; scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 70), new THREE.MeshStandardMaterial({ color: 0x5f7a3a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.z = -6; ground.receiveShadow = true; scene.add(ground);
const dirt = new THREE.Mesh(new THREE.CircleGeometry(5.2, 48), new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 1 }));
dirt.rotation.x = -Math.PI / 2; dirt.position.set(0.5, 0.01, 1); dirt.scale.set(2.7, 2.0, 1); dirt.receiveShadow = true; scene.add(dirt);
const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), cache = {};
const put = async (m, x, z, rot = 0, s = 1) => {
  cache[m] ??= (await L.loadAsync('/public/models/props/' + m + '.glb')).scene;
  const o = cache[m].clone(); o.position.set(x, 0, z); o.rotation.y = rot; o.scale.setScalar(s);
  o.traverse(c => { if (c.isMesh) c.castShadow = c.receiveShadow = true; }); scene.add(o); return o;
};
// A busy corner of the town: the red house in front, the tavern and the smithy either side, another house, the
// windmill, the church and another house behind, a well and a market stall; the wall and its towers far back, half hidden.
await put('t_home_a_red', 0.3, 2, 0.35, T);
await put('t_tavern_red', -5.6, -2.2, 0.9, T);
await put('t_blacksmith_red', 6.2, -1.2, -0.6, T);
await put('t_home_b_red', 4.6, -7.2, -0.3, T);
await put('t_windmill_red', -4.8, -15, 0.5, T);
await put('t_church_red', -1, -10, 0.1, T);
await put('t_well_red', -3.6, 4.6, 0.4, T);
await put('t_market_red', 4.6, 4.2, -0.3, T);
for (let k = -14; k <= 14; k++) await put('t_wall', k * 4.1 * 0.8, -36, 0, T * 0.8);
await put('t_tower_red', -17, -36.3, 0.3, T * 1.1); await put('t_tower_red', 17, -36.3, 1.1, T * 1.1);
await put('wall_broken', -10.5, 5, 0.6, 0.5); for (const [x, z] of [[-9.4, 6.4], [-8.6, 5.6], [-10, 7.4], [-8.2, 7]]) await put(['f_rock_2_a', 'f_rock_2_c', 'f_rock_2_e', 'f_rock_2_g'][Math.floor(Math.random() * 4)], x, z, Math.random() * 6, F * (0.22 + Math.random() * 0.15));
await put('t_barrel', 11.2, 3, 0.3, T); await put('t_barrel', 11.9, 2.2, 1.2, T); await put('t_crate', 10.8, 4.2, 0.5, T); await put('t_wheelbarrow', -5.2, 1.2, 2.2, T); await put('t_sack', 3.2, 2.6, 0.9, T); await put('t_crates_long', -11.5, 1.5, 1.4, T);
for (const [m, x, z, s] of [['f_tree_1_a', -15, -6, 1.1], ['f_tree_2_b', 15, -6, 1], ['f_tree_1_c', -16, 5, 1.2], ['f_tree_2_a', 16, 6, 1.15], ['f_tree_1_b', -6, -19, 1], ['f_tree_2_c', 9, -19, 1.1], ['f_tree_1_a', 15, -15, 1]]) await put(m, x, z, Math.random() * 6, F * s);
for (const [m, x, z] of [['f_bush_1_a', -3.2, -3.4], ['f_bush_4_a', 4.4, -3.6], ['f_bush_1_b', -12.5, 8]]) await put(m, x, z, Math.random() * 6, F);
for (let k = 0; k < 60; k++) { const x = (Math.random() - 0.5) * 34, z = (Math.random() - 0.5) * 30; if (Math.abs(x) < 4 && z > -1 && z < 8) continue; await put(['f_grass_1_a', 'f_grass_2_b', 'f_grass_1_c'][k % 3], x, z, Math.random() * 6, F * 1.2); }

const cam = new THREE.PerspectiveCamera(+(q.get('fov') || 25), 1, 0.1, 200);
cam.position.set(+(q.get('cx') || 0), +(q.get('cy') || 12.5), +(q.get('cz') || 25)); cam.lookAt(+(q.get('lx') || 0), +(q.get('ly') || 2.9), +(q.get('lz') || -3));
r.render(scene, cam); window.done = true;
</script></body></html>
'''
REPO = os.getcwd()
def serve(route):
    path = route.request.url.split('http://icon.local', 1)[1].split('?')[0]
    if path == '/scene.html': return route.fulfill(body=PAGE, content_type='text/html')
    f = REPO + path
    if not os.path.isfile(f): return route.fulfill(status=404)
    route.fulfill(path=f, content_type='text/javascript' if f.endswith('.js') else 'application/octet-stream')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 1024, 'height': 1024})
    pg.route('http://icon.local/**', serve)
    pg.goto('http://icon.local/scene.html?' + (sys.argv[1] if len(sys.argv) > 1 else '')); pg.wait_for_function('window.done', timeout=120000)
    pg.locator('canvas').screenshot(path='art/icon-scene.png')
    b.close()
print('art/icon-scene.png written')
