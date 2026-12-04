// The room itself: a torch-lit stone floor, walls, and a door at the top that opens when the room is clear.
import * as THREE from 'three';
import { DOOR } from '../engine/sim';
import { ARENA } from '../engine/tuning';

function stoneTexture(size: number, tiles: number, base: [number, number, number], seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const step = size / tiles;
  for (let y = 0; y < tiles; y++) for (let x = 0; x < tiles; x++) {
    const v = 0.82 + rnd() * 0.3;
    g.fillStyle = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v | 0})`;
    const off = y % 2 ? step / 2 : 0;
    g.fillRect(x * step + off + 2, y * step + 2, step - 4, step - 4);
    g.fillRect(x * step + off + 2 - size, y * step + 2, step - 4, step - 4);
    // Speckles and the odd crack.
    for (let k = 0; k < 18; k++) {
      g.fillStyle = `rgba(0,0,0,${rnd() * 0.12})`;
      g.fillRect(x * step + off + rnd() * step, y * step + rnd() * step, 2 + rnd() * 4, 2 + rnd() * 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export interface World {
  group: THREE.Group;
  setDoor(open: boolean): void;
  update(dt: number, time: number): void;
}

export function buildWorld(scene: THREE.Scene): World {
  const group = new THREE.Group();
  scene.add(group);
  const W = ARENA.halfW, D = ARENA.halfD;

  // Floor: a little bigger than the arena so the walls sit on it.
  const floorTex = stoneTexture(512, 4, [78, 80, 90], 7);
  floorTex.repeat.set((W * 2 + 4) / 2.5, (D * 2 + 6) / 2.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 4, D * 2 + 6), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -1;
  group.add(floor);

  // Walls.
  const wallTex = stoneTexture(256, 4, [62, 60, 72], 3);
  const wallMat = (len: number) => { const t = wallTex.clone(); t.needsUpdate = true; t.repeat.set(len / 1.6, 1.4); return new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); };
  const H = 2.2, T = 0.8;
  const wall = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallMat(Math.max(w, d)));
    m.position.set(x, H / 2, z);
    group.add(m);
    return m;
  };
  wall(T, D * 2 + T * 2, -W - T / 2, 0);
  wall(T, D * 2 + T * 2, W + T / 2, 0);
  const side = W - DOOR.halfW;
  wall(side, T, -W + side / 2, -D - T / 2);
  wall(side, T, W - side / 2, -D - T / 2);
  // A low front wall (the camera looks over it).
  const front = wall(W * 2 + T * 2, T, 0, D + T / 2);
  front.scale.y = 0.35; front.position.y = H * 0.35 / 2;

  // The door: a dark passage behind a portcullis that rises when the room is clear.
  const passage = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.halfW * 2, H), new THREE.MeshBasicMaterial({ color: 0x050308 }));
  passage.position.set(0, H / 2, -D - T + 0.01);
  group.add(passage);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR.halfW * 2 + 0.4, 0.5, T + 0.1), wallMat(3));
  lintel.position.set(0, H + 0.05, -D - T / 2);
  group.add(lintel);
  const bars = new THREE.Group();
  const barMat = new THREE.MeshStandardMaterial({ color: 0x2b2a30, metalness: 0.7, roughness: 0.5 });
  for (let k = 0; k < 7; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, H, 0.08), barMat);
    b.position.set(-DOOR.halfW + 0.15 + k * (DOOR.halfW * 2 - 0.3) / 6, H / 2, 0);
    bars.add(b);
  }
  for (const y of [0.5, 1.4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(DOOR.halfW * 2, 0.08, 0.08), barMat); b.position.y = y; bars.add(b); }
  bars.position.z = -D - T / 2;
  group.add(bars);
  // A golden glow on the floor in front of the open door.
  const glow = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.02, -D + 0.6);
  group.add(glow);

  // Torches: two flickering lights and four flames.
  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040 });
  const lights: THREE.PointLight[] = [];
  for (const [x, z] of [[-W, -D * 0.45], [W, -D * 0.45], [-W, D * 0.45], [W, D * 0.45]] as const) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4), barMat);
    const sx = x < 0 ? x + 0.12 : x - 0.12;
    holder.position.set(sx, 1.5, z);
    group.add(holder);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), flameMat);
    f.position.set(sx, 1.78, z);
    group.add(f);
    flames.push(f);
  }
  for (const z of [-D * 0.45, D * 0.45]) {
    const l = new THREE.PointLight(0xff9a4a, 14, 11, 1.6);
    l.position.set(0, 2.2, z);
    group.add(l);
    lights.push(l);
  }

  let doorOpen = false, lift = 0;
  return {
    group,
    setDoor(open) { doorOpen = open; },
    update(dt, time) {
      lift += ((doorOpen ? 1 : 0) - lift) * Math.min(1, dt * 2.5);
      bars.position.y = lift * (H - 0.2);
      (glow.material as THREE.MeshBasicMaterial).opacity = lift * (0.35 + Math.sin(time * 4) * 0.1);
      lights.forEach((l, k) => { l.intensity = 13 + Math.sin(time * 11 + k * 3) * 1.2 + Math.sin(time * 23 + k) * 0.8; });
      flames.forEach((f, k) => f.scale.setScalar(1 + Math.sin(time * 17 + k * 2) * 0.12));
    },
  };
}
