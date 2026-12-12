// The townsfolk, only for show: guards by the gate, people at their doors and by the square, a few walking the streets.
// Those standing about turn to look at you as you pass, and wave the first time you come close.
import * as THREE from 'three';
import type { Town } from '../engine/town';
import type { Vec } from '../engine/types';
import { loadFolk, loop, makeFigure, once, type Figure, type FolkKey } from './models';

/** How they move: walking pace, a pause at each end of a walk, how near you come before they look round and wave. */
const FOLK = { walk: 1.2, pause: 2.5, look: 6, wave: 3.5, waveAgain: 12 };
/** Skin tones (linear colour), pale to dark. */
const SKIN: [number, number, number][] = [[0.88, 0.6, 0.42], [0.8, 0.5, 0.32], [0.7, 0.42, 0.25], [0.52, 0.28, 0.15], [0.34, 0.17, 0.08], [0.2, 0.09, 0.04]];

interface One { giver?: number; fig: Figure; at: Vec; face: number; walk?: Vec[]; leg: number; dir: 1 | -1; wait: number; waved: number; yaw: number }

/** What floats over a quest giver, as in WoW: a gold ! (a quest to take), a gold ? (one to hand in), a grey ? (yours,
 *  not done yet), or nothing. */
export type GiverMark = '!' | '?' | 'grey?' | null;
const MARK = { y: 2.6, size: 1.05, bob: 0.1 };
const markTex = new Map<string, THREE.Texture>();
function markTexture(m: Exclude<GiverMark, null>) {
  let t = markTex.get(m);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '900 88px "Arial Black", Impact, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = '#1a1206'; g.strokeText(m[m.length - 1], 32, 52);
  const grad = g.createLinearGradient(0, 12, 0, 90);
  if (m === 'grey?') { grad.addColorStop(0, '#d8d8d8'); grad.addColorStop(1, '#8a8a8a'); } else { grad.addColorStop(0, '#fff27a'); grad.addColorStop(0.55, '#ffd200'); grad.addColorStop(1, '#c88a00'); }
  g.fillStyle = grad; g.fillText(m[m.length - 1], 32, 52);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  markTex.set(m, t);
  return t;
}

export class Folk {
  readonly group = new THREE.Group();
  private list: One[] = [];
  private town: Town | null = null;
  /** The givers' marks, one sprite each (made with the town; shown as their quests stand). */
  private marks: THREE.Sprite[] = [];
  private want: GiverMark[] = [];

  constructor(scene: THREE.Scene) { scene.add(this.group); }

  /** A new run's town: its folk come in once their models have loaded. */
  private ready: Promise<void> = Promise.resolve();
  /** Resolves once the current town's folk are standing in it. */
  get loaded() { return this.ready; }

  reset(town: Town) {
    this.town = town;
    for (const o of this.list) this.group.remove(o.fig.root);
    for (const m of this.marks) this.group.remove(m);
    this.list = []; this.marks = [];
    this.ready = loadFolk(import.meta.env.BASE_URL).then(() => {
      if (this.town !== town) return; // (another run started meanwhile)
      for (const f of town.folk) {
        const h = ((f.at.x * 7.3 + f.at.z * 3.1) % 1 + 1) % 1, fig = makeFigure(f.kind as FolkKey, f.kind === 'v_guard' ? 1.9 : 1.6 + h * 0.2);
        // (The models' skin is left near black, to be set: a range of skin tones.)
        const tone = SKIN[Math.floor(h * 997) % SKIN.length];
        for (const m of fig.materials) if (m.name === 'Skin') m.color.setRGB(tone[0], tone[1], tone[2]);
        fig.root.position.set(f.at.x, 0, f.at.z); fig.root.rotation.y = f.face;
        this.group.add(fig.root);
        loop(fig, f.walk ? 'Walk' : 'Idle', 0);
        fig.mixer.update(Math.random() * 2); // (not all in step)
        this.list.push({ fig, at: { ...f.at }, face: f.face, walk: f.walk, leg: 0, dir: 1, wait: 0, waved: -99, yaw: f.face, giver: f.giver });
        if (f.giver !== undefined) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
          sp.scale.set(MARK.size, MARK.size * 1.5, 1); sp.renderOrder = 5; sp.position.set(f.at.x, MARK.y, f.at.z);
          this.marks[f.giver] = sp; this.group.add(sp);
        }
      }
      this.setMarks(this.want);
    });
  }

  /** What each giver has over their head. */
  setMarks(marks: GiverMark[]) {
    this.want = marks;
    this.marks.forEach((sp, k) => {
      const m = marks[k] ?? null;
      sp.visible = !!m;
      if (m && sp.material.map !== markTexture(m)) { sp.material.map = markTexture(m); sp.material.needsUpdate = true; }
    });
  }

  /** The giver drawn nearest a point on the screen (within 48 px of their body), for tapping one to speak to them. */
  giverAt(x: number, y: number, camera: THREE.Camera, w: number, h: number): number | null {
    let best: number | null = null, bd = 48;
    for (const o of this.list) {
      if (o.giver === undefined) continue;
      for (const up of [0.9, MARK.y]) {
        const p = new THREE.Vector3(o.at.x, up, o.at.z).project(camera);
        if (p.z > 1) continue;
        const d = Math.hypot((p.x + 1) / 2 * w - x, (1 - p.y) / 2 * h - y);
        if (d < bd) { bd = d; best = o.giver; }
      }
    }
    return best;
  }

  update(dt: number, me: Vec, now: number) {
    // (Only near the town: out of sight, they wait.)
    this.group.visible = !!this.town && Math.hypot(me.x - this.town.x, me.z - this.town.z) < 60;
    if (!this.group.visible) return;
    this.marks.forEach((sp, k) => { if (sp) sp.position.y = MARK.y + Math.sin(now * 2.2 + k) * MARK.bob; });
    for (const o of this.list) {
      const dx = me.x - o.at.x, dz = me.z - o.at.z, d = Math.hypot(dx, dz);
      let want = o.face;
      if (o.walk && o.wait <= 0) {
        // Walking: on to the next point; a pause there, then on (and back again at the end).
        const to = o.walk[o.leg + o.dir] ?? o.walk[o.leg];
        const tx = to.x - o.at.x, tz = to.z - o.at.z, td = Math.hypot(tx, tz);
        if (td < 0.1) {
          o.leg += o.dir;
          if (o.leg + o.dir < 0 || o.leg + o.dir >= o.walk.length) { o.dir = o.dir === 1 ? -1 : 1; o.wait = FOLK.pause; loop(o.fig, 'Idle'); }
        } else {
          const step = Math.min(td, FOLK.walk * dt);
          o.at.x += tx / td * step; o.at.z += tz / td * step;
          want = o.face = Math.atan2(tx, tz);
          loop(o.fig, 'Walk');
        }
      } else {
        o.wait -= dt;
        if (o.walk && o.wait <= 0) loop(o.fig, 'Walk');
        // Standing: look at you as you pass; wave the first time you come close (and now and then after).
        if (d < FOLK.look) want = Math.atan2(dx, dz);
        if (d < FOLK.wave && now - o.waved > FOLK.waveAgain) {
          o.waved = now; once(o.fig, 'Victory', 0.15);
          setTimeout(() => { if (o.fig.current === o.fig.actions.Victory) loop(o.fig, o.walk && o.wait <= 0 ? 'Walk' : 'Idle', 0.3); }, 1800);
        }
      }
      // Turn smoothly toward where they want to face.
      let diff = want - o.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      o.yaw += diff * Math.min(1, dt * 6);
      o.fig.root.position.set(o.at.x, 0, o.at.z); o.fig.root.rotation.y = o.yaw;
      o.fig.mixer.update(dt);
    }
  }
}
