// The open world: one zone, Gloomwood, generated from the seed. A path winds north from the start through camps to
// ruins where the Chieftain waits; side trails lead to more camps for grinding. Scenery is worked out cell by cell
// (a pure function of the seed and the cell), which is what lets the game load areas lazily as you move.
import { rand } from './rng';
import type { EnemyType } from './tuning';
import type { Vec } from './types';

export const ZONE = { name: 'Gloomwood', half: 100 };
/** The world's seed: fixed, so Gloomwood looks the same every time you play. */
export const WORLD_SEED = 7;
/** Size of one scenery cell in metres. */
export const CELL = 4;
/** You can't go further south than this: the camera looks north from behind you, so the zone's southern edge stays
 *  out of sight. */
export const SOUTH = 84;

export interface CampDef { id: number; x: number; z: number; enemies: EnemyType[]; boss?: boolean; side?: boolean }

/** A piece of scenery. `r` is its collision radius (0 = walk through). `kind` names a model in public/models/props. */
export interface Prop { kind: string; x: number; z: number; rot: number; scale: number; r: number }

export interface Zone {
  start: Vec;
  paths: Vec[][]; // the main path, then side trails
  camps: CampDef[];
  ruins: { x: number; z: number; r: number };
}

const MAIN: Vec[] = [
  { x: 0, z: 86 }, { x: 8, z: 72 }, { x: -9, z: 50 }, { x: 7, z: 28 }, { x: -9, z: 6 },
  { x: 5, z: -16 }, { x: -6, z: -38 }, { x: 0, z: -58 }, { x: 0, z: -78 },
];
const SIDES: Vec[][] = [
  [{ x: 8, z: 72 }, { x: 24, z: 62 }, { x: 40, z: 52 }],
  [{ x: -9, z: 6 }, { x: -26, z: 12 }, { x: -44, z: 8 }],
  [{ x: 5, z: -16 }, { x: 22, z: -24 }, { x: 40, z: -30 }],
  [{ x: -9, z: 50 }, { x: -30, z: 46 }, { x: -48, z: 54 }],
];

let cached: { seed: number; zone: Zone } | null = null;

/** The zone's layout (camps, paths, ruins). The same seed always gives the same zone. */
export function zone(seed: number): Zone {
  if (cached?.seed === seed) return cached.zone;
  const camps: CampDef[] = [
    { id: 1, x: 10, z: 70, enemies: ['goblin', 'goblin', 'goblin'] },
    { id: 2, x: -10, z: 48, enemies: ['goblin', 'goblin', 'goblin', 'goblin'] },
    { id: 3, x: 8, z: 26, enemies: ['minion', 'minion', 'goblin', 'archer'] },
    { id: 4, x: -10, z: 4, enemies: ['brute', 'minion', 'minion'] },
    { id: 5, x: 6, z: -18, enemies: ['goblin', 'goblin', 'goblin', 'goblin', 'archer', 'archer'] },
    { id: 6, x: -6, z: -40, enemies: ['brute', 'brute', 'goblin', 'skelmage'] },
    { id: 7, x: 0, z: -60, enemies: ['minion', 'minion', 'archer', 'skelmage', 'brute'] },
    { id: 8, x: 0, z: -80, enemies: ['brute', 'minion', 'minion', 'minion'] },
    { id: 9, x: 40, z: 52, enemies: ['goblin', 'goblin', 'goblin', 'goblin', 'goblin'], side: true },
    { id: 10, x: -44, z: 8, enemies: ['minion', 'minion', 'skelmage', 'skelmage'], side: true },
    { id: 11, x: 40, z: -30, enemies: ['brute', 'brute', 'archer'], side: true },
    { id: 12, x: -48, z: 54, enemies: ['goblin', 'goblin', 'minion', 'minion'], side: true },
  ];
  // The start is on the path (which runs from (0, 86) to (8, 72)).
  const z: Zone = { start: { x: 4.6, z: 78 }, paths: [MAIN, ...SIDES], camps, ruins: { x: 0, z: -76, r: 17 } };
  cached = { seed, zone: z };
  return z;
}

function segDist(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** How far a point is from open ground (a path, a camp clearing or the ruins): 0 means you're on it. */
export function openness(z: Zone, p: Vec): number {
  let d = Infinity;
  for (const path of z.paths) for (let i = 0; i < path.length - 1; i++) d = Math.min(d, segDist(p, path[i], path[i + 1]) - 2.5);
  for (const c of z.camps) d = Math.min(d, Math.hypot(p.x - c.x, p.z - c.z) - (c.boss ? 10 : 7));
  d = Math.min(d, Math.hypot(p.x - z.ruins.x, p.z - z.ruins.z) - z.ruins.r);
  d = Math.min(d, Math.hypot(p.x - z.start.x, p.z - z.start.z) - 5); // a clearing round the start
  return Math.max(0, d);
}

/** A seeded random stream for one cell. */
function cellRng(seed: number, cx: number, cz: number) {
  let s = (seed * 73856093) ^ (cx * 19349663) ^ (cz * 83492791);
  return () => { let r: number; [r, s] = rand(s); return r; };
}

const PROP_SCALE = 5, RUIN_SCALE = 0.75, FOREST = 0.73;
// The Forest Nature Pack's models (public/models/props/f_*), made for KayKit's characters at their own size: our knight
// is 0.73 of that, so everything here is scaled to match (FOREST).
const letters = (base: string, n: number) => Array.from({ length: n }, (_, k) => `${base}_${String.fromCharCode(97 + k)}`);
const TREES = [...letters('f_tree_1', 3), ...letters('f_tree_2', 5), ...letters('f_tree_3', 3), ...letters('f_tree_4', 3)];
const BARE = [...letters('f_tree_bare_1', 3), ...letters('f_tree_bare_2', 3)];
const BUSHES = [...letters('f_bush_1', 7), ...letters('f_bush_2', 6), ...letters('f_bush_3', 3), ...letters('f_bush_4', 6)];
const ROCKS = [...letters('f_rock_1', 17), ...letters('f_rock_3', 18)];
const PEBBLES = letters('f_rock_2', 8);
const GRASS = [...letters('f_grass_1', 4), ...letters('f_grass_2', 4)];
const pick = <T,>(r: number, list: T[]) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

const propCache = new Map<string, Prop[]>();

/** The scenery in one cell: trees thicken with distance from open ground, rocks and bushes scatter, camps get tents
 *  and crates, the ruins get walls and pillars, and mountains ring the edge of the zone. */
export function cellProps(seed: number, cx: number, cz: number): Prop[] {
  const key = `${seed}:${cx}:${cz}`;
  const hit = propCache.get(key);
  if (hit) return hit;
  const z = zone(seed), rnd = cellRng(seed, cx, cz), out: Prop[] = [];
  const x0 = cx * CELL, z0 = cz * CELL;
  const p = { x: x0 + CELL / 2 + (rnd() - 0.5) * CELL * 0.7, z: z0 + CELL / 2 + (rnd() - 0.5) * CELL * 0.7 };
  const rot = rnd() * Math.PI * 2;
  const edge = ZONE.half - Math.max(Math.abs(p.x), Math.abs(p.z));
  const open = openness(z, p);
  const ruin = Math.hypot(p.x - z.ruins.x, p.z - z.ruins.z);
  if (edge < 6 && p.z < SOUTH) {
    // The edge of the world: mountains (not to the south, behind the camera, where they'd block the view).
    if (rnd() < 0.55) out.push({ kind: 'mountain', x: p.x, z: p.z, rot, scale: 6 + rnd() * 2, r: 5 });
  } else if (ruin < z.ruins.r + 3 && ruin > z.ruins.r - 4) {
    // The ruins' broken outer wall, with gaps.
    const a = Math.atan2(p.x - z.ruins.x, p.z - z.ruins.z);
    const gap = Math.abs(Math.sin(a * 2.5)) < 0.3 || Math.abs(a) > 2.9; // the way in faces south
    if (!gap) {
      const k = rnd();
      out.push(k < 0.45 ? { kind: k < 0.2 ? 'wall_broken' : 'wall', x: p.x, z: p.z, rot: -a, scale: RUIN_SCALE, r: 1.5 }
        : k < 0.7 ? { kind: pick(rnd(), ['pillar', 'pillar_dec']), x: p.x, z: p.z, rot, scale: RUIN_SCALE, r: 0.9 }
        : { kind: 'rubble_half', x: p.x, z: p.z, rot, scale: RUIN_SCALE * 0.7, r: 1.2 });
    }
  } else if (ruin < z.ruins.r - 4) {
    // Inside the ruins: an old tiled floor, the odd pillar, banners and torches near the middle.
    out.push({ kind: 'floor_tile', x: x0 + CELL / 2, z: z0 + CELL / 2, rot: 0, scale: 1, r: 0 });
    const k = rnd();
    if (ruin > 6 && k < 0.12) out.push({ kind: 'column', x: p.x, z: p.z, rot, scale: RUIN_SCALE, r: 0.5 });
    else if (ruin > 8 && k < 0.2) out.push({ kind: 'torch', x: p.x, z: p.z, rot, scale: 1, r: 0.3 });
    else if (ruin > 6 && k < 0.26) out.push({ kind: 'bones_sword', x: p.x, z: p.z, rot, scale: 0.6, r: 0 });
  } else if (open <= 0) {
    // Open ground: now and then a pebble or a tuft at the edge of the path.
    if (rnd() < 0.08) out.push({ kind: pick(rnd(), PEBBLES), x: p.x, z: p.z, rot, scale: FOREST * 1.4, r: 0 });
  } else {
    // The forest: sparse near open ground, thick further in (two trees to a cell deep in), with bushes, rocks and
    // the odd dead tree between.
    const density = Math.min(0.9, 0.14 + open * 0.07);
    const k = rnd();
    if (k < density) {
      const bare = rnd() < 0.07;
      out.push({ kind: pick(rnd(), bare ? BARE : TREES), x: p.x, z: p.z, rot, scale: FOREST * ((bare ? 1.3 : 0.9) + rnd() * 0.35), r: 0.7 });
      if (open > 9 && rnd() < 0.6) {
        const q = { x: x0 + rnd() * CELL, z: z0 + rnd() * CELL };
        out.push({ kind: pick(rnd(), TREES), x: q.x, z: q.z, rot: rnd() * 6.28, scale: FOREST * (0.85 + rnd() * 0.35), r: 0.7 });
      }
    } else if (k < density + 0.12) {
      out.push({ kind: pick(rnd(), BUSHES), x: p.x, z: p.z, rot, scale: FOREST * (1.3 + rnd() * 0.8), r: 0 });
    } else if (k < density + 0.18) {
      out.push({ kind: pick(rnd(), ROCKS), x: p.x, z: p.z, rot, scale: FOREST * (0.8 + rnd() * 0.9), r: 0.6 });
    }
  }
  // Grass tufts everywhere there's grass (not on the path or in the ruins): two or three to a cell.
  if (edge >= 6 && ruin > z.ruins.r + 2) {
    const tufts = open > 0 ? 3 : 1;
    for (let t = 0; t < tufts; t++) {
      const g = { x: x0 + rnd() * CELL, z: z0 + rnd() * CELL };
      if (openness(z, g) < 0.6) continue;
      out.push({ kind: pick(rnd(), GRASS), x: g.x, z: g.z, rot: rnd() * 6.28, scale: FOREST * (0.7 + rnd() * 0.4), r: 0 });
    }
  }
  // Camp dressing: tents, crates, barrels and a weapon rack round the edge of each camp.
  for (const c of z.camps) {
    if (c.boss) continue;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d > 4.5 && d < 7.5 && rnd() < 0.45) {
      const kind = pick(rnd(), ['tent', 'tent', 'crate', 'barrel', 'sack', 'weaponrack', 'lumber']); // no flags: they looked like objectives
      out.push({ kind, x: p.x, z: p.z, rot: Math.atan2(c.x - p.x, c.z - p.z), scale: PROP_SCALE, r: kind === 'tent' ? 1.3 : kind === 'flag' || kind === 'sack' ? 0 : 0.5 });
    }
  }
  propCache.set(key, out);
  return out;
}

/** Everything solid near a point (3 × 3 cells), for collisions. */
export function obstaclesNear(seed: number, x: number, z: number): Prop[] {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), out: Prop[] = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const p of cellProps(seed, cx + i, cz + j)) if (p.r > 0) out.push(p);
  return out;
}

/** Push a body of radius r out of any scenery it overlaps, and keep it inside the zone. */
export function collide(seed: number, v: Vec, r: number) {
  for (const o of obstaclesNear(seed, v.x, v.z)) {
    const dx = v.x - o.x, dz = v.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
    if (d < min && d > 1e-6) { v.x = o.x + dx / d * min; v.z = o.z + dz / d * min; }
  }
  const lim = ZONE.half - 4;
  v.x = Math.max(-lim, Math.min(lim, v.x));
  v.z = Math.max(-lim, Math.min(SOUTH, v.z));
}
