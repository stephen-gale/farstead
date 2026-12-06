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

interface One { fig: Figure; at: Vec; face: number; walk?: Vec[]; leg: number; dir: 1 | -1; wait: number; waved: number; yaw: number }

export class Folk {
  readonly group = new THREE.Group();
  private list: One[] = [];
  private town: Town | null = null;

  constructor(scene: THREE.Scene) { scene.add(this.group); }

  /** A new run's town: its folk come in once their models have loaded. */
  private ready: Promise<void> = Promise.resolve();
  /** Resolves once the current town's folk are standing in it. */
  get loaded() { return this.ready; }

  reset(town: Town) {
    this.town = town;
    for (const o of this.list) this.group.remove(o.fig.root);
    this.list = [];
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
        this.list.push({ fig, at: { ...f.at }, face: f.face, walk: f.walk, leg: 0, dir: 1, wait: 0, waved: -99, yaw: f.face });
      }
    });
  }

  update(dt: number, me: Vec, now: number) {
    // (Only near the town: out of sight, they wait.)
    this.group.visible = !!this.town && Math.hypot(me.x - this.town.x, me.z - this.town.z) < 60;
    if (!this.group.visible) return;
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
