// The ability icons, rendered from the game's own low-poly models (`python3 scripts/make-ability-icons.py` opens this
// page headlessly and saves each to public/abilities/<id>.webp). Each is a small scene: the weapon that does it, a
// simple effect in the ability's colour (a slash, a sweep, drops, speed lines, rings, a burst), lit like the game, on a
// flat round backdrop in that colour. Not part of the game's build.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const SIZE = 256;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = (f: string) => loader.loadAsync(`/models/props/${f}.glb`).then(g => g.scene);

/** A model fitted into a box `size` tall (its longest side), centred on the origin. */
function fit(o: THREE.Object3D, size: number) {
  const box = new THREE.Box3().setFromObject(o), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = size / Math.max(s.x, s.y, s.z);
  const g = new THREE.Group(); o.position.sub(c); g.add(o); g.scale.setScalar(k);
  return g;
}
const glow = (hex: number, opacity = 1) => new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
/** A flat arc (a slash or a sweep): radius r, `width` thick, from a0 to a1 radians, tapering at both ends. */
function arc(r: number, width: number, a0: number, a1: number, hex: number) {
  const n = 24, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + (a1 - a0) * u, w = width * Math.sin(u * Math.PI);
    pos.push(Math.cos(a) * (r - w / 2), Math.sin(a) * (r - w / 2), 0, Math.cos(a) * (r + w / 2), Math.sin(a) * (r + w / 2), 0);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, glow(hex));
}

/** Each weapon type's model in the icons (what your main hand holds decides which set the buttons show). */
type W = 'sword' | 'axe' | 'mace' | 'spear';
const WEAPONS: W[] = ['sword', 'axe', 'mace', 'spear'];
const MODEL: Record<W, string> = { sword: 'aw_sword_1h', axe: 'aw_axe_1h', mace: 'fw_hammer_a', spear: 'fw_spear' };
const BIG: Record<W, string> = { sword: 'aw_sword_2h', axe: 'aw_axe_2h', mace: 'fw_hammer_b', spear: 'fw_halberd' };
/** The weapon, fitted, held at an angle (a spear runs longer, so it's drawn a little bigger and steeper). */
const weapon = async (w: W, size: number, tilt: number, big = false) => {
  const o = fit(await load((big ? BIG : MODEL)[w]), size * (w === 'spear' ? 1.15 : 1));
  o.rotation.set(0, 0.3, tilt * (w === 'spear' ? 0.85 : 1));
  return o;
};

interface Scene { bg: [string, string]; build: (s: THREE.Scene, w: W) => Promise<void>; perWeapon?: boolean }
const SCENES: Record<string, Scene> = {
  heroic: { bg: ['#c8402a', '#3a0c08'], perWeapon: true, build: async (s, w) => {
    s.add(await weapon(w, 2.5, -0.75));
    const a = arc(1.0, 0.3, 2.5, 0.4, 0xffd2a0); a.position.set(0.05, -0.05, 0.4); s.add(a);
  } },
  charge: { bg: ['#d6a23e', '#4a2e08'], perWeapon: true, build: async (s, w) => {
    // The weapon thrust forward (pointing right), speed lines streaming behind it.
    const o = await weapon(w, 2.3, -Math.PI / 2 + 0.25); o.position.set(0.3, 0.05, 0); s.add(o);
    for (const [y, l] of [[0.45, 0.8], [0, 1.1], [-0.45, 0.8]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(l, 0.11, 0.05), glow(0xfff0c0)); b.position.set(-0.85 - l / 2 + 0.3, y, 0.4); s.add(b); }
  } },
  cleave: { bg: ['#4aa83a', '#0e2a0a'], perWeapon: true, build: async (s, w) => {
    const o = await weapon(w, 2.2, 0.6); o.position.set(0.25, 0.15, 0); s.add(o);
    const a = arc(1.35, 0.34, 3.6, 5.9, 0xd8ffb0); a.position.set(0, 0.45, 0.4); a.scale.y = 0.55; s.add(a);
  } },
  rend: { bg: ['#9a2030', '#2a060a'], perWeapon: true, build: async (s, w) => {
    const o = await weapon(w, 2.2, -0.8); o.position.set(-0.15, 0.2, 0); s.add(o);
    for (const [x, y, k] of [[0.55, -0.35, 0.22], [0.85, -0.7, 0.16], [0.3, -0.85, 0.13]]) {
      const d = new THREE.Mesh(new THREE.IcosahedronGeometry(k, 0), new THREE.MeshStandardMaterial({ color: 0xd8202a, flatShading: true, roughness: 0.4 }));
      d.position.set(x, y, 0.5); d.scale.y = 1.35; s.add(d);
    }
  } },
  sunder: { bg: ['#7d8aa0', '#161a22'], perWeapon: true, build: async s => {
    // A plate of steel with a jagged crack across it and a couple of shards flying: armour broken (the same for every weapon).
    const steel = new THREE.MeshStandardMaterial({ color: 0x8c98a6, metalness: 0.7, roughness: 0.4, flatShading: true });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.22, 7), steel); plate.rotation.set(Math.PI / 2 - 0.25, 0.3, 0); s.add(plate);
    const boss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), steel); boss.position.set(0, 0, 0.2); s.add(boss);
    const crack = new THREE.MeshBasicMaterial({ color: 0x0a0c10 });
    const pts: [number, number][] = [[-0.95, 0.55], [-0.45, 0.2], [-0.25, 0.42], [0.1, -0.05], [0.35, 0.12], [0.6, -0.35], [0.95, -0.25]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1].map(v => v * 0.78), [x1, y1] = pts[i].map(v => v * 0.78), l = Math.hypot(x1 - x0, y1 - y0);
      const b = new THREE.Mesh(new THREE.BoxGeometry(l + 0.04, 0.09, 0.05), crack); b.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.05, 0.3); b.rotation.z = Math.atan2(y1 - y0, x1 - x0); s.add(b);
    }
    for (const [x, y, k] of [[1.15, 0.55, 0.16], [1.35, 0.15, 0.11]]) { const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(k, 0), steel); sh.position.set(x, y, 0.4); sh.rotation.set(x, y, k * 9); s.add(sh); }
  } },
  thunderclap: { bg: ['#3a7ac8', '#081a3a'], perWeapon: true, build: async (s, w) => {
    const o = await weapon(w, 1.9, Math.PI); o.rotation.y = 0.5; o.position.set(0, 0.35, 0); s.add(o);
    for (const [r, op] of [[0.75, 1], [1.15, 0.6]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 4, 24), glow(0xd8f0ff, op)); t.rotation.x = Math.PI / 2.4; t.position.y = -0.65; s.add(t); }
  } },
  overpower: { bg: ['#e07a26', '#3a1804'], perWeapon: true, build: async (s, w) => {
    for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 4), glow(0xfff0b0)); const a = i / 8 * Math.PI * 2; c.position.set(Math.cos(a) * 0.95, Math.sin(a) * 0.95, -0.2); c.rotation.z = a - Math.PI / 2; s.add(c); }
    s.add(await weapon(w, 2.4, -0.35, true));
  } },
  execute: { bg: ['#7a1018', '#1a0204'], perWeapon: true, build: async (s, w) => {
    s.add(await weapon(w, 2.3, -0.55, true));
    const a = arc(1.05, 0.26, 2.0, -0.3, 0xff6050); a.position.set(0.15, -0.05, 0.45); s.add(a);
  } },
};

async function render(id: string, sc: Scene, w: W): Promise<string> {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setSize(SIZE, SIZE); gl.setPixelRatio(1);
  gl.outputColorSpace = THREE.SRGBColorSpace; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  cam.position.set(0, 0, 5.4); cam.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2a1a, 1.4));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(-3, 1, -2); scene.add(rim);
  await sc.build(scene, w);
  gl.render(scene, cam);
  // The backdrop: a flat round gradient in the ability's colour, the scene over it.
  const out = document.createElement('canvas'); out.width = out.height = SIZE;
  const g = out.getContext('2d')!, grad = g.createRadialGradient(SIZE * 0.45, SIZE * 0.35, SIZE * 0.05, SIZE / 2, SIZE / 2, SIZE * 0.7);
  grad.addColorStop(0, sc.bg[0]); grad.addColorStop(1, sc.bg[1]);
  g.fillStyle = grad; g.fillRect(0, 0, SIZE, SIZE);
  g.drawImage(gl.domElement, 0, 0);
  gl.dispose();
  out.id = id; document.body.append(out);
  return out.toDataURL('image/png');
}

(async () => {
  const done: Record<string, string> = {};
  for (const [id, sc] of Object.entries(SCENES)) {
    if (sc.perWeapon) for (const w of WEAPONS) done[`${id}_${w}`] = await render(`${id}_${w}`, sc, w);
    else done[id] = await render(id, sc, 'sword');
  }
  (window as unknown as { __icons: Record<string, string> }).__icons = done;
})();
