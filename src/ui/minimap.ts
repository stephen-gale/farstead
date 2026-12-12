// The mini map: a round window in the top-right corner, north always up, the warrior a dot in the middle with an
// arrow the way he faces, showing the paths, the town and the areas round him. The whole world is drawn once per
// world (2 px a metre) and the window just shows the part round him each frame.
import { CELL, CHUNKS, WORLD, openness, type Zone } from '../engine/world';
import { inTown } from '../engine/town';
import type { Vec } from '../engine/types';
import { GAME_ICONS } from './gameIcons';

/** Something else worth going to: an unused shrine (its colour) or loot lying about (its rarity's colour). */
export interface Mark { x: number; z: number; kind: 'shrine' | 'loot' | 'giver'; colour: string; glyph?: string }
/** An objective: where to go (a quest giver's shows their ! or ? in place of the sword). */
export type Goal = Vec & { glyph?: string };

const PX = 2; // map pixels a metre
const SPAN = 126; // metres from the middle to the window's edge (zoomed out: most of the world at a glance)
const FOREST = '#24361f', PATH = '#9a8556', TOWN = '#b3a78c', WALL = '#4a4236', RIDGE = '#14130e';
const AREA: Record<string, { open: string; shut: string }> = {
  cave: { open: '#77746c', shut: '#26241f' },
  crypt: { open: '#7a6f86', shut: '#231f2b' },
  swamp: { open: '#66753d', shut: '#1e2916' },
  desert: { open: '#d4b26c', shut: '#6e5630' },
  snow: { open: '#e6edf1', shut: '#7d8a93' },
};

export class MiniMap {
  private map = document.createElement('canvas');
  private seed = -1;
  private g: CanvasRenderingContext2D;
  constructor(private el: HTMLCanvasElement) { this.g = el.getContext('2d')!; }

  /** Draw the world (once per world). */
  setWorld(seed: number, z: Zone) {
    if (seed === this.seed) return;
    this.seed = seed;
    const W = WORLD.hw * 2, H = WORLD.hh * 2, m = this.map;
    m.width = W * PX; m.height = H * PX;
    const g = m.getContext('2d')!;
    const at = (x: number, zz: number) => [(x + WORLD.hw) * PX, (zz + WORLD.hh) * PX] as const;
    g.fillStyle = FOREST; g.fillRect(0, 0, m.width, m.height);
    // The forest's paths and clearings, sampled every 2 m.
    const step = 2;
    g.fillStyle = PATH;
    for (let i = 0; i < CHUNKS.w; i++) for (let j = 0; j < CHUNKS.h; j++) {
      if (z.chunks[i][j] !== 'forest') continue;
      const x0 = -WORLD.hw + i * CHUNKS.size, z0 = -WORLD.hh + j * CHUNKS.size;
      for (let x = x0; x < x0 + CHUNKS.size; x += step) for (let zz = z0; zz < z0 + CHUNKS.size; zz += step) {
        if (openness(z, { x: x + step / 2, z: zz + step / 2 }) <= 0) { const [px, py] = at(x, zz); g.fillRect(px, py, step * PX + 0.5, step * PX + 0.5); }
      }
    }
    // The areas: rock (or their own ground) with their open cells lighter, the swamp's water blue.
    for (const d of z.dungeons) {
      const c = AREA[d.kind];
      const [bx, by] = at(d.box.cx0 * CELL, d.box.cz0 * CELL);
      g.fillStyle = c.shut; g.fillRect(bx, by, (d.box.cx1 - d.box.cx0 + 1) * CELL * PX, (d.box.cz1 - d.box.cz0 + 1) * CELL * PX);
      for (const k of d.open) {
        const [cx, cz] = k.split(',').map(Number);
        const [px, py] = at(cx * CELL, cz * CELL);
        g.fillStyle = d.water.has(k) ? '#3f6878' : c.open; g.fillRect(px, py, CELL * PX + 0.5, CELL * PX + 0.5);
      }
    }
    // Ridges of rock between forest chunks.
    g.strokeStyle = RIDGE; g.lineWidth = 3; g.lineCap = 'round';
    for (const r of z.ridges) {
      // (Along its wandering line; a gap in the middle when it has one.)
      const len = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z), f = (p: { x: number; z: number }) => ((p.x - r.a.x) * (r.b.x - r.a.x) + (p.z - r.a.z) * (r.b.z - r.a.z)) / (len * len);
      g.beginPath();
      let pen = false;
      for (let k = 0; k <= 40; k++) {
        const t = k / 40 * (r.pts.length - 1), i = Math.min(r.pts.length - 2, Math.floor(t)), u = t - i;
        const p = { x: r.pts[i].x + (r.pts[i + 1].x - r.pts[i].x) * u, z: r.pts[i].z + (r.pts[i + 1].z - r.pts[i].z) * u };
        const [px, py] = at(p.x, p.z), off = r.gap && f(p) > 0.4 && f(p) < 0.6;
        if (off) { pen = false; continue; }
        if (pen) g.lineTo(px, py); else { g.moveTo(px, py); pen = true; }
      }
      g.stroke();
    }
    // The town, walled.
    const t = z.town;
    for (let x = t.x - 40; x < t.x + 40; x += 1) for (let zz = t.z - 40; zz < t.z + 40; zz += 1) if (inTown(t, { x, z: zz })) { const [px, py] = at(x, zz); g.fillStyle = TOWN; g.fillRect(px, py, PX + 0.5, PX + 0.5); }
    g.strokeStyle = WALL; g.lineWidth = 2;
    for (let x = t.x - 40; x < t.x + 40; x += 1) for (let zz = t.z - 40; zz < t.z + 40; zz += 1) {
      if (inTown(t, { x, z: zz }) && !inTown(t, { x, z: zz }, -1)) { const [px, py] = at(x, zz); g.fillStyle = WALL; g.fillRect(px, py, PX, PX); }
    }
  }

  /** The window round him, him in the middle. `up`: the way (as the engine's angles: 0 = south, π = north) that's up
   *  the window: north for a fixed map, or the camera's way so it turns as he does. The arrow is his facing. */
  draw(p: Vec, facing: number, up = Math.PI, goals: Goal[] = [], marks: Mark[] = []) {
    const el = this.el, g = this.g, dpr = Math.min(devicePixelRatio, 2), size = el.clientWidth;
    if (!size) return;
    if (el.width !== Math.round(size * dpr)) { el.width = el.height = Math.round(size * dpr); }
    const S = el.width, r = S / 2, k = S / (SPAN * 2 * PX);
    const turn = -Math.PI / 2 - Math.atan2(Math.cos(up), Math.sin(up)); // (rotates the way `up` onto the window's up)
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#0d0c0a'; g.fillRect(0, 0, S, S);
    g.translate(r, r); g.rotate(turn); g.scale(k, k);
    const reach = SPAN * 1.45 * PX; // (a little past the corners, as it turns)
    g.drawImage(this.map, (p.x + WORLD.hw) * PX - reach, (p.z + WORLD.hh) * PX - reach, reach * 2, reach * 2, -reach, -reach, reach * 2, reach * 2);
    g.restore();
    // The quest's objectives: the gold sword (as by the quest's mobs' health bars), the three nearest only (the full map
    // has them all); if none is in the window, the nearest sits right on its edge with a pointer beyond it, the way to go.
    const c = Math.cos(turn), sn = Math.sin(turn), rim = r - 9 * S / 100;
    // Shrines not yet used and loot to pick up, where they're in the window.
    for (const m of marks) {
      const dx = m.x - p.x, dz = m.z - p.z, x = (dx * c - dz * sn) * PX * k, y = (dx * sn + dz * c) * PX * k;
      if (Math.hypot(x, y) < rim) mark(g, r + x, r + y, 10 * S / 100, m);
    }
    const near = goals.map(o => ({ o, d: Math.hypot(o.x - p.x, o.z - p.z) })).sort((a, b) => a.d - b.d).slice(0, 3);
    const inside = near.filter(n => n.d * PX * k < rim);
    for (const { o } of inside.length ? inside : near.slice(0, 1)) {
      const dx = o.x - p.x, dz = o.z - p.z;
      let x = (dx * c - dz * sn) * PX * k, y = (dx * sn + dz * c) * PX * k;
      const d = Math.hypot(x, y);
      const far = d > rim;
      if (far) { const e = r - 15 * S / 100; x *= e / d; y *= e / d; }
      if (o.glyph) glyphMark(g, r + x, r + y, 19 * S / 100, o.glyph); else questMark(g, r + x, r + y, 14 * S / 100);
      if (far) {
        // Out of the window: at its edge, with a gold pointer out to the rim, so it reads as far off that way, not near.
        const ux = x / Math.hypot(x, y), uy = y / Math.hypot(x, y), w = 5 * S / 100;
        const tx = r + ux * (r - 3 * S / 100), ty = r + uy * (r - 3 * S / 100), bx = tx - ux * 7 * S / 100, by = ty - uy * 7 * S / 100;
        g.beginPath(); g.moveTo(tx, ty); g.lineTo(bx - uy * w, by + ux * w); g.lineTo(bx + uy * w, by - ux * w); g.closePath();
        g.lineWidth = 2 * S / 100; g.strokeStyle = '#000'; g.stroke(); g.fillStyle = '#ffd24a'; g.fill();
      }
    }
    arrow(g, r, r, S / 100, facing, turn);
    // N on the rim, wherever north is.
    const n = Math.PI * 3 / 2 + turn, nx = r + Math.cos(n) * r * 0.8, ny = r + Math.sin(n) * r * 0.8;
    g.font = `700 ${11 * S / 100}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3 * S / 100; g.strokeStyle = '#000000'; g.strokeText('N', nx, ny); g.fillStyle = '#f2d48a'; g.fillText('N', nx, ny);
  }

  /** The whole world, north up, fitted to a canvas (the full map), him the arrow. */
  drawAll(el: HTMLCanvasElement, p: Vec, facing: number, goals: Goal[] = [], marks: Mark[] = []) {
    const dpr = Math.min(devicePixelRatio, 2), w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const g = el.getContext('2d')!, m = this.map, k = Math.min(w / m.width, h / m.height);
    const ox = (w - m.width * k) / 2, oy = (h - m.height * k) / 2;
    g.clearRect(0, 0, w, h);
    g.imageSmoothingEnabled = false;
    g.drawImage(m, ox, oy, m.width * k, m.height * k);
    g.strokeStyle = '#b08a4a'; g.lineWidth = 2 * dpr; g.strokeRect(ox, oy, m.width * k, m.height * k);
    for (const m of marks) mark(g, ox + (m.x + WORLD.hw) * PX * k, oy + (m.z + WORLD.hh) * PX * k, 13 * dpr, m);
    for (const o of goals) if (o.glyph) glyphMark(g, ox + (o.x + WORLD.hw) * PX * k, oy + (o.z + WORLD.hh) * PX * k, 26 * dpr, o.glyph); else questMark(g, ox + (o.x + WORLD.hw) * PX * k, oy + (o.z + WORLD.hh) * PX * k, 18 * dpr);
    arrow(g, ox + (p.x + WORLD.hw) * PX * k, oy + (p.z + WORLD.hh) * PX * k, 1.6 * dpr, facing, 0);
  }
}

/** Him on a map: a white arrow (u: its scale) pointing his way, on a map turned by `turn`. */
function arrow(g: CanvasRenderingContext2D, x: number, y: number, u: number, facing: number, turn: number) {
  g.save(); g.translate(x, y); g.rotate(Math.atan2(Math.sin(facing), -Math.cos(facing)) + turn);
  g.beginPath(); g.moveTo(0, -9 * u); g.lineTo(6 * u, 6 * u); g.lineTo(0, 3 * u); g.lineTo(-6 * u, 6 * u); g.closePath();
  g.fillStyle = '#ffffff'; g.strokeStyle = '#000000cc'; g.lineWidth = 1.6 * u; g.lineJoin = 'round'; g.stroke(); g.fill();
  g.restore();
}

/** The quest's mark: the gold sword the quest's mobs have by their health bars, `size` across, centred on x, y. */
const SWORD = new Path2D(GAME_ICONS.strike);
function questMark(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 512, size / 512);
  g.lineWidth = 70; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.stroke(SWORD); g.fillStyle = '#ffd24a'; g.fill(SWORD);
  g.restore();
}

/** A quest giver's ! or ? (gold; grey for a quest of theirs not yet done). */
function glyphMark(g: CanvasRenderingContext2D, x: number, y: number, size: number, glyph: string, colour = '#ffd200') {
  g.save(); g.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size * 0.22; g.strokeStyle = '#000'; g.strokeText(glyph, x, y); g.fillStyle = colour; g.fillText(glyph, x, y);
  g.restore();
}

/** A shrine: a glowing orb in its colour. Loot: a cut gem in its rarity's colour (as the gem in its beam). */
function mark(g: CanvasRenderingContext2D, x: number, y: number, size: number, m: Mark) {
  if (m.kind === 'giver') { glyphMark(g, x, y, size * 1.9, m.glyph ?? '!', m.colour); return; }
  const h = size / 2;
  g.save(); g.translate(x, y); g.lineJoin = 'round';
  g.shadowColor = m.colour; g.shadowBlur = size * 0.6;
  g.beginPath();
  if (m.kind === 'shrine') g.arc(0, 0, h * 0.8, 0, Math.PI * 2);
  else { g.moveTo(0, -h); g.lineTo(h * 0.75, 0); g.lineTo(0, h); g.lineTo(-h * 0.75, 0); g.closePath(); }
  g.fillStyle = m.colour; g.fill();
  g.shadowBlur = 0; g.lineWidth = Math.max(1.5, size * 0.14); g.strokeStyle = '#000000d0'; g.stroke();
  g.fillStyle = '#ffffffcc'; g.beginPath(); g.arc(-h * 0.2, -h * 0.25, h * 0.22, 0, Math.PI * 2); g.fill();
  g.restore();
}
