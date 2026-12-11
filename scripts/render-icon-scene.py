# Renders the app icon's picture, art/icon-scene.png: the knight, big and close, charging down a rise from the top left,
# sword out, at a goblin camp at the bottom right (a hobgoblin and three goblins, at their sizes in the game, before their
# tents, all facing him), on a forest path among trees, bushes, grass and flowers (the game's own
# models and animations, lit as the game lights them). scripts/make-icon.py adds the quest's gold sword and makes the
# icons. Run from the repo root (needs Playwright); poses and the camera can be changed with query values, e.g.
#   python3 scripts/render-icon-scene.py "kclip=1H_Melee_Attack_Chop&kt=0.3&fov=36"
from playwright.sync_api import sync_playwright
import sys, os
PAGE = r'''<!doctype html><html><body style="margin:0">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
const N = 1024, F = 0.73, q = new URLSearchParams(location.search), num = (k, d) => +(q.get(k) ?? d);
let seed = 11; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(N, N); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6f8f5a); scene.fog = new THREE.Fog(0x8fae7a, 14, 34);
scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x4a5a30, 1.3));
const sun = new THREE.DirectionalLight(0xfff0d0, 3.2); sun.position.set(-6, 12, 7); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 50 }); sun.shadow.bias = -0.0004; scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x5c7a34, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
// A rise in the ground at the top left: the knight comes charging down it (on foot: no jumping in the game).
const H = { x: num('hx0', -5), z: num('hz0', 1), r: num('hr', 5.5), h: num('hh', 2.2) };
const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), ground.material);
hill.scale.set(H.r, H.h, H.r); hill.position.set(H.x, 0, H.z); hill.receiveShadow = true; scene.add(hill);
const hillY = (x, z) => { const d = Math.hypot(x - H.x, z - H.z) / H.r; return d >= 1 ? 0 : H.h * Math.sqrt(1 - d * d); };
const path = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 30), new THREE.MeshStandardMaterial({ color: 0x8d6c45, roughness: 1 }));
path.rotation.x = -Math.PI / 2; path.rotation.z = 0.95; path.position.set(0, 0.01, 0); path.receiveShadow = true; scene.add(path);
const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), cache = {};
const load = async m => (cache[m] ??= await L.loadAsync('/public/models/' + m + '.glb'));
const put = async (m, x, z, rot = 0, s = 1) => {
  const o = (await load('props/' + m)).scene.clone(); o.position.set(x, typeof hillY === 'function' ? hillY(x, z) : 0, z); o.rotation.y = rot; o.scale.setScalar(s);
  o.traverse(c => { if (c.isMesh) c.castShadow = c.receiveShadow = true; }); scene.add(o); return o;
};
const figure = async (m, clip, t, x, z, rot, height, hide = [], lean = 0) => {
  const g = await load(m), o = SkeletonUtils.clone(g.scene);
  o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; c.frustumCulled = false; if (hide.includes(c.name)) c.visible = false; } });
  const box = new THREE.Box3().setFromObject(o), s = height / (box.max.y - box.min.y);
  o.scale.setScalar(s); o.position.set(x, 0, z); o.rotation.order = 'YXZ'; o.rotation.y = rot; o.rotation.x = lean; scene.add(o);
  const mx = new THREE.AnimationMixer(o), a = mx.clipAction(g.animations.find(c => c.name === clip)); a.play(); mx.setTime(t);
  return o;
};
// The knight charging down the rise from the top left, sword out, at a camp at the bottom right: a hobgoblin and three goblins,
// at their sizes in the game (the knight 1.9 m, goblins 1.9 m with their ears, the hobgoblin the goblin at 2.7 m).
const kn = await figure('knight', q.get('kclip') ?? 'Running_A', num('kt', 0.35), num('kx', -2.2), num('kz', 1.8), num('kr', 1.55), 1.9, ['1H_Sword_Offhand', '2H_Sword'], num('klean', 0.3));
kn.position.y = hillY(num('kx', -2.2), num('kz', 1.8));
const armed = async (o, prop) => { const b = o.getObjectByName('FistR') ?? o.getObjectByName('Fist.R'); if (b) { const w = (await load(prop)).scene.clone(); w.traverse(c => { if (c.isMesh) c.castShadow = true; }); b.add(w); } };
const kx = num('kx', -2.2), kz = num('kz', 1.8);
const face = (x, z) => Math.atan2(kx - x, kz - z); // (towards the knight)
const camp = [['hob', num('hx', 2.6), num('hz', -0.8), 2.7, 'SwordSlash', 0.25], ['gob', 1.5, 0.9, 1.9, 'Run', 0.3], ['gob', 3.9, 0.7, 1.9, 'Idle', 0.6], ['gob', 3.4, -2.6, 1.9, 'SwordSlash', 0.4]];
for (const [k, x, z, h, clip, t] of camp) await armed(await figure('goblin', clip, t, x, z, face(x, z), h), k === 'hob' ? 'axe' : 'blade');
// Their camp behind them: tents, a crate and barrels.
await put('tent', 6.4, 1.6, -0.6, 5); await put('tent', 5.6, -3.6, 0.4, 5); await put('crate', 5.4, -0.8, 0.3, 5); await put('barrel', 5.6, 0.2, 0, 5);
// (Dust kicked up behind the knight, when he's on the ground.)
if (num('ky', 2.7) < 0.5) for (let k = 0; k < 7; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.25 + Math.random() * 0.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8b088, transparent: true, opacity: 0.55 - k * 0.06, roughness: 1 })); const kr = num('kr', 1.55); p.position.set(kx - Math.sin(kr) * (0.9 + k * 0.5) + (Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.4, kz - Math.cos(kr) * (0.9 + k * 0.5) + (Math.random() - 0.5) * 0.4); scene.add(p); }
// The forest: trees framing it, bushes, rocks and grass.
for (const [m, x, z, s] of [['un_oak_1', -4.6, -5.2, 1.0], ['un_pine_2', -1.2, -6.8, 0.95], ['un_oak_3', 2.6, -6.2, 1.0], ['un_birch_2', 5.2, -4.2, 0.95], ['un_pine_4', -7.5, -2.5, 1.0], ['un_birch_4', 7, -1, 0.95], ['un_pine_1', 5.5, -9, 1.0], ['un_oak_5', 0.5, -10, 1.0], ['un_birch_1', -6.5, -8, 0.95], ['un_pine_3', 9, -6, 1.0], ['un_oak_4', -9.5, 1.5, 1.0]]) await put(m, x, z, Math.random() * 6, 2 * s);
for (const [m, x, z, s] of [['f_bush_1_a', -3.8, 1.6, 1.0], ['f_bush_2_a', 3.8, -2.6, 1.0], ['f_bush_4_a', -4.2, -2.6, 1.1], ['f_bush_1_b', 3.6, 3.0, 0.9], ['f_bush_4_b', 0.6, -4.8, 1.0]]) await put(m, x, z, Math.random() * 6, F * s);
for (const [m, x, z, s] of [['f_grass_2_a', -2.8, 2.4, 2.2], ['f_grass_1_b', -3.4, 1.6, 2.0], ['f_bush_4_c', 3.8, 3.4, 1.2], ['f_bush_1_a', 4.4, 0.8, 1.1], ['un_stump', -4.6, -0.2, 0.9]]) await put(m, x, z, Math.random() * 6, m.startsWith('un_') ? 2 * s : F * s);
for (let k = 0; k < 26; k++) { const x = (Math.random() - 0.5) * 14, z = (Math.random() - 0.5) * 12; if (Math.abs(x - z * 0.9) < 2.4 && Math.abs(x) < 6) continue; await put(['sw_flower_1', 'sw_flower_2', 'sw_flower_3', 'sw_flower_4'][k % 4], x, z, Math.random() * 6, 1.4); }
for (const [m, x, z, s] of [['f_rock_2_a', 3.6, -0.4, 0.35], ['f_rock_2_c', -3.2, 1.2, 0.3], ['f_rock_2_e', 1.4, 3.6, 0.25]]) await put(m, x, z, Math.random() * 6, F * s);
for (let k = 0; k < 90; k++) { const x = (Math.random() - 0.5) * 20, z = (Math.random() - 0.5) * 18; if (Math.abs(x - z * 0.9) < 2.2 && Math.abs(x) < 6) continue; await put(['f_grass_1_a', 'f_grass_2_b', 'f_grass_1_c', 'f_grass_2_a'][k % 4], x, z, Math.random() * 6, F * 1.3); }
const cam = new THREE.PerspectiveCamera(num('fov', 55), 1, 0.1, 200);
cam.position.set(num('cx', -2.6), num('cy', 3.2), num('cz', 6.6)); cam.lookAt(num('lx', 0.4), num('ly', 1.6), num('lz', 0.4));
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
    pg.locator('canvas').screenshot(path=os.environ.get('OUT', 'art/icon-scene.png'))
    b.close()
print('art/icon-scene.png written')
