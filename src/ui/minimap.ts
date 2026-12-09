// The mini map: a round window in the top-right corner, north always up, the warrior a dot in the middle with an
// arrow the way he faces, showing the paths, the town and the areas round him. The whole world is drawn once per
// world (2 px a metre) and the window just shows the part round him each frame.
import { CELL, CHUNKS, WORLD, openness, type Zone } from '../engine/world';
import { inTown } from '../engine/town';
import type { Vec } from '../engine/types';

const PX = 2; // map pixels a metre
const SPAN = 42; // metres from the middle to the window's edge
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
      const [ax, ay] = at(r.a.x, r.a.z), [bx, by] = at(r.b.x, r.b.z);
      g.beginPath();
      if (r.gap) { const mx = (ax + bx) / 2, my = (ay + by) / 2, len = Math.hypot(bx - ax, by - ay), gx = (bx - ax) / len * 10, gy = (by - ay) / len * 10; g.moveTo(ax, ay); g.lineTo(mx - gx, my - gy); g.moveTo(mx + gx, my + gy); g.lineTo(bx, by); }
      else { g.moveTo(ax, ay); g.lineTo(bx, by); }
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

  /** The window round him: north up, him in the middle, the arrow his facing (0 = south, as the engine's). */
  draw(p: Vec, facing: number) {
    const el = this.el, g = this.g, dpr = Math.min(devicePixelRatio, 2), size = el.clientWidth;
    if (!size) return;
    if (el.width !== Math.round(size * dpr)) { el.width = el.height = Math.round(size * dpr); }
    const S = el.width, r = S / 2;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#0d0c0a'; g.fillRect(0, 0, S, S);
    const src = SPAN * 2 * PX;
    g.drawImage(this.map, (p.x + WORLD.hw - SPAN) * PX, (p.z + WORLD.hh - SPAN) * PX, src, src, 0, 0, S, S);
    // Him: a white arrow the way he faces, round a dot.
    g.translate(r, r); g.rotate(Math.atan2(Math.sin(facing), -Math.cos(facing)));
    const u = S / 100;
    g.beginPath(); g.moveTo(0, -9 * u); g.lineTo(6 * u, 6 * u); g.lineTo(0, 3 * u); g.lineTo(-6 * u, 6 * u); g.closePath();
    g.fillStyle = '#ffffff'; g.strokeStyle = '#000000cc'; g.lineWidth = 1.6 * u; g.lineJoin = 'round'; g.stroke(); g.fill();
    g.restore();
    // N at the top.
    g.font = `700 ${11 * S / 100}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.lineWidth = 3 * S / 100; g.strokeStyle = '#000000'; g.strokeText('N', r, 2 * S / 100); g.fillStyle = '#f2d48a'; g.fillText('N', r, 2 * S / 100);
  }
}
