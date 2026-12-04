// The open world: one zone, Gloomwood, laid out afresh from each run's seed. A path winds north from the start past
// camps to old ruins; side trails lead to more camps for grinding. Scenery is worked out cell by cell
// (a pure function of the seed and the cell), which is what lets the game load areas lazily as you move.
import { rand } from './rng';
import type { ShrineKind } from './talents';
import type { EnemyType } from './tuning';
import type { Vec } from './types';

export const ZONE = { name: 'Gloomwood', half: 100 };
/** The default world seed (tests use it); each run in the game picks its own, so the map is new every time. */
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
  shrines: { id: number; x: number; z: number; kind: ShrineKind }[];
}

let cached: { seed: number; zone: Zone } | null = null;

/** What camps hold, by how far along the zone they are (0 near the start, 1 by the ruins). */
const TIERS: EnemyType[][][] = [
  [['goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'minion']],
  [['minion', 'minion', 'goblin', 'archer'], ['goblin', 'goblin', 'goblin', 'archer'], ['minion', 'minion', 'minion'], ['goblin', 'goblin', 'skelmage']],
  [['brute', 'minion', 'minion'], ['goblin', 'goblin', 'goblin', 'goblin', 'archer', 'archer'], ['minion', 'minion', 'skelmage', 'skelmage'], ['brute', 'goblin', 'archer']],
  [['brute', 'brute', 'goblin', 'skelmage'], ['minion', 'minion', 'archer', 'skelmage', 'brute'], ['brute', 'brute', 'archer'], ['brute', 'minion', 'minion', 'minion']],
];

/** The zone's layout, laid out afresh from the seed: a path winding north from the start through seven camps to the
 *  ruins, with side trails to more camps. Camps get harder the further along they are. */
export function zone(seed: number): Zone {
  if (cached?.seed === seed) return cached.zone;
  let s = seed;
  const r = () => { let v: number; [v, s] = rand(s); return v; };
  const lim = ZONE.half - 22;
  // The main path: from the south edge northwards in eight legs, wandering east and west.
  const main: Vec[] = [{ x: (r() - 0.5) * 30, z: SOUTH + 2 }];
  for (let k = 1; k <= 8; k++) {
    const prev = main[k - 1];
    main.push({ x: Math.max(-lim, Math.min(lim, prev.x + (r() - 0.5) * 36)), z: SOUTH + 2 - k * 20 }); // the last bend, and the ruins, end up about 74 m north of centre
  }
  const camps: CampDef[] = [];
  const tierAt = (z: number) => Math.min(TIERS.length - 1, Math.floor(((SOUTH - z) / (SOUTH + 80)) * TIERS.length));
  const fill = (z: number) => { const t = TIERS[tierAt(z)]; return [...t[Math.floor(r() * t.length)]]; };
  // A camp beside the path at each bend (not the first), on alternating-ish sides.
  for (let k = 1; k < main.length - 1; k++) {
    const a = main[k], b = main[k + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const side = r() < 0.5 ? -1 : 1, off = 7 + r() * 3;
    camps.push({ id: camps.length + 1, x: a.x + (-dz / l) * off * side, z: a.z + (dx / l) * off * side, enemies: fill(a.z) });
  }
  // The ruins at the end of the path, with a camp inside.
  const end = main[main.length - 1], ruins = { x: end.x, z: end.z, r: 17 };
  camps.push({ id: camps.length + 1, x: end.x, z: end.z - 2, enemies: fill(end.z) });
  // Side trails: four branches off the path, east or west, each to a camp.
  const sides: Vec[][] = [];
  const picks = [1, 3, 5, 6].map(k => k + (r() < 0.5 ? 0 : 1)).filter((k, n, a) => a.indexOf(k) === n);
  for (const k of picks) {
    const from = main[k], dir = from.x > 0 ? -1 : from.x < 0 ? 1 : (r() < 0.5 ? -1 : 1);
    const len = 30 + r() * 15, bend = { x: from.x + dir * len * 0.5, z: from.z + (r() - 0.5) * 12 };
    const to = { x: Math.max(-lim, Math.min(lim, from.x + dir * len)), z: from.z + (r() - 0.5) * 16 };
    sides.push([from, bend, to]);
    camps.push({ id: camps.length + 1, x: to.x, z: to.z, enemies: fill(to.z), side: true });
  }
  // Shrines: halfway along three legs of the path and one side trail, each a different kind.
  const kinds: ShrineKind[] = ['power', 'frenzy', 'warding', 'storm'];
  for (let k = kinds.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [kinds[k], kinds[j]] = [kinds[j], kinds[k]]; }
  const spots: Vec[] = [2, 4, 6].map(k => ({ x: (main[k].x + main[k + 1].x) / 2, z: (main[k].z + main[k + 1].z) / 2 }));
  if (sides.length) spots.push(sides[Math.floor(r() * sides.length)][1]);
  const shrines = spots.map((p, i) => ({ id: i + 1, x: p.x, z: p.z, kind: kinds[i] }));
  const z: Zone = { start: { x: main[0].x + (main[1].x - main[0].x) * 0.25, z: main[0].z - 5 }, paths: [main, ...sides], camps, ruins, shrines };
  cached = { seed, zone: z };
  propCache.clear(); // a new world: the old scenery is no use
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
