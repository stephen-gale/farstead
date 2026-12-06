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

export interface CampDef { id: number; x: number; z: number; enemies: EnemyType[]; tier: number; boss?: boolean; side?: boolean; cave?: boolean } // tier: 0 (near the start) to 3 (the toughest)

/** A piece of scenery. `r` is its collision radius (0 = walk through). `kind` names a model in public/models/props. */
export interface Prop { kind: string; x: number; z: number; rot: number; scale: number; r: number; sy?: number } // sy: squash the height (low walls)

export interface Zone {
  start: Vec;
  paths: Vec[][]; // the main path, then side trails
  camps: CampDef[];
  ruins: { x: number; z: number; r: number };
  shrines: { id: number; x: number; z: number; kind: ShrineKind }[];
  dungeons: Cave[]; // the cave (a goblin mine) and the crypt
  cave: Cave; // (the first of them)
}

/** The areas round the forest (the cave, the crypt, the swamp and the desert): each fills a box of the scenery grid just
 *  past the forest's east or west edge, reached by walking: a trail leaves the path and runs out through the trees to
 *  a mouth at the edge (`entrance` at the area's south end, `exit` at its north end), and a passage carries on from
 *  there into rooms joined by tunnels. */
export type DungeonKind = 'cave' | 'crypt' | 'swamp' | 'desert';
export interface Cave {
  kind: DungeonKind; name: string;
  box: Box; side: 1 | -1; // its cells, and which side of the forest it's on (1 east, -1 west)
  entrance: Vec; exit: Vec; // the mouths, on the forest's edge
  start: Vec; end: Vec; // the passages' first cells inside
  rooms: { x: number; z: number; w: number; h: number }[]; // in cells (x, z the top-left cell)
  open: Set<string>; // open cells, as "cx,cz"
  torches: Vec[];
  water: Set<string>; // the swamp's open cells that are shallow water (walkable; the others are mud and grass)
}
/** A box of scenery cells (inclusive). */
export interface Box { cx0: number; cx1: number; cz0: number; cz1: number }
/** The forest ends at x = ±EDGE; past it, east and west, are the areas, two to a side (south and north halves). */
export const EDGE = 100;
export const AREA_BOX: Record<DungeonKind, Box> = {
  cave: { cx0: 25, cx1: 46, cz0: -2, cz1: 21 }, crypt: { cx0: 25, cx1: 46, cz0: -23, cz1: -3 },
  swamp: { cx0: -47, cx1: -26, cz0: -2, cz1: 21 }, desert: { cx0: -47, cx1: -26, cz0: -23, cz1: -3 },
};
/** Whether a point is in one of the areas (past the forest's edge). */
export const inCave = (p: Vec) => Math.abs(p.x) > EDGE;
const inBox = (b: Box, p: Vec) => p.x >= b.cx0 * CELL && p.x < (b.cx1 + 1) * CELL && p.z >= b.cz0 * CELL && p.z < (b.cz1 + 1) * CELL;
/** Which area a point is in (if any). */
export const dungeonAt = (z: Zone, p: Vec) => (inCave(p) ? z.dungeons.find(d => inBox(d.box, p)) : undefined);
/** How far into its area a point is (0 at the forest's edge): for the light and haze, which change as you walk in. */
export const depthIn = (p: Vec) => Math.max(0, Math.abs(p.x) - EDGE);
/** The funnel into each mouth from the forest: its half-width where it starts (4 m short of the edge) and at the edge. */
export const FUNNEL = { open: 10, passage: 1.6 };

let cached: { seed: number; zone: Zone } | null = null;

/** What camps hold, by how far along the zone they are (0 near the start, 1 by the ruins). The forest has woodland
 *  things (goblins, wolves, hobgoblins); the cave is the goblins' mine (goblins and their hobgoblin bosses); the crypt
 *  has the dead (skeletons of every kind). */
const TIERS: EnemyType[][][] = [
  [['goblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'wolf'], ['wolf', 'wolf', 'goblin']],
  [['wolf', 'wolf', 'wolf'], ['goblin', 'goblin', 'goblin', 'wolf'], ['hobgoblin', 'goblin', 'goblin'], ['goblin', 'goblin', 'wolf', 'wolf']],
  [['hobgoblin', 'wolf', 'wolf'], ['goblin', 'goblin', 'goblin', 'goblin', 'wolf'], ['hobgoblin', 'goblin', 'goblin', 'goblin'], ['wolf', 'wolf', 'wolf', 'wolf']],
  [['hobgoblin', 'hobgoblin', 'goblin', 'wolf'], ['wolf', 'wolf', 'wolf', 'goblin', 'hobgoblin'], ['hobgoblin', 'hobgoblin', 'wolf'], ['hobgoblin', 'goblin', 'goblin', 'goblin']],
];
// The cave: rats and spiders in the dark, and the goblins working their mine.
const MINE_TIERS: EnemyType[][][] = [
  [['rat', 'rat', 'rat', 'rat', 'rat'], ['rat', 'rat', 'rat', 'rat', 'spider'], ['goblin', 'goblin', 'goblin', 'rat', 'rat']],
  [['rat', 'rat', 'rat', 'rat', 'spider'], ['spider', 'spider', 'rat', 'rat', 'rat'], ['goblin', 'goblin', 'goblin', 'rat', 'rat'], ['hobgoblin', 'goblin', 'goblin']],
  [['spider', 'spider', 'spider', 'rat', 'rat'], ['rat', 'rat', 'rat', 'rat', 'rat', 'rat'], ['hobgoblin', 'goblin', 'goblin', 'rat', 'rat'], ['spider', 'spider', 'goblin', 'goblin']],
  [['spider', 'spider', 'spider', 'rat', 'rat', 'rat'], ['hobgoblin', 'hobgoblin', 'spider'], ['rat', 'rat', 'rat', 'rat', 'rat', 'spider'], ['hobgoblin', 'goblin', 'goblin', 'spider']],
];
// The swamp: frogs in the reeds, wasps over the water, snakes in the mud.
const SWAMP_TIERS: EnemyType[][][] = [
  [['frog', 'frog', 'frog', 'frog'], ['frog', 'frog', 'wasp', 'wasp'], ['wasp', 'wasp', 'wasp']],
  [['wasp', 'wasp', 'wasp', 'frog'], ['snake', 'frog', 'frog', 'frog'], ['snake', 'snake', 'wasp']],
  [['snake', 'snake', 'frog', 'frog'], ['wasp', 'wasp', 'wasp', 'wasp', 'snake'], ['snake', 'snake', 'snake']],
  [['snake', 'snake', 'wasp', 'wasp', 'wasp'], ['snake', 'snake', 'snake', 'frog', 'frog'], ['wasp', 'wasp', 'wasp', 'wasp', 'wasp', 'snake']],
];
// The crypt: the dead, bare bones and rotting (skeletons of every kind, and zombies).
const CRYPT_TIERS: EnemyType[][][] = [
  [['minion', 'minion', 'minion'], ['minion', 'minion', 'archer'], ['zombie', 'zombie', 'minion'], ['zombie', 'zombie', 'zombie']],
  [['minion', 'minion', 'archer', 'skelmage'], ['zombie', 'zombie', 'minion', 'archer'], ['brute', 'minion', 'minion'], ['zombie', 'zombie', 'zombie', 'skelmage']],
  [['brute', 'minion', 'minion', 'archer'], ['zombie', 'zombie', 'skelmage', 'skelmage'], ['brute', 'zombie', 'zombie'], ['minion', 'minion', 'minion', 'archer', 'skelmage'], ['zombie', 'zombie', 'zombie', 'zombie']],
  [['brute', 'brute', 'skelmage'], ['zombie', 'zombie', 'archer', 'skelmage', 'brute'], ['brute', 'brute', 'archer'], ['brute', 'zombie', 'zombie', 'zombie']],
];
// The desert: bandit gangs, pricklings among the cacti, and thornhulks.
const DESERT_TIERS: EnemyType[][][] = [
  [['bandit', 'bandit', 'bandit'], ['prickling', 'prickling', 'prickling', 'prickling'], ['bandit', 'bandit', 'prickling', 'prickling']],
  [['bandit', 'bandit', 'bandit', 'bandit'], ['thornhulk', 'prickling', 'prickling', 'prickling'], ['bandit', 'bandit', 'bandit', 'prickling']],
  [['thornhulk', 'bandit', 'bandit', 'bandit'], ['prickling', 'prickling', 'prickling', 'prickling', 'prickling', 'thornhulk'], ['bandit', 'bandit', 'bandit', 'bandit', 'bandit']],
  [['thornhulk', 'thornhulk', 'prickling', 'prickling'], ['thornhulk', 'bandit', 'bandit', 'bandit', 'bandit'], ['bandit', 'bandit', 'bandit', 'bandit', 'prickling', 'prickling']],
];

/** Lay out the cave from the zone's random stream: five rooms going north (the first and last empty, the middle
 *  three each holding a camp), each joined to the next by a winding tunnel, plus a side room off one of them with
 *  another camp. Torches along the walls. */
function layCave(r: () => number, kind: DungeonKind): { cave: Cave; camps: Omit<CampDef, 'id' | 'enemies' | 'tier'>[] } {
  const open = new Set<string>(), key = (cx: number, cz: number) => `${cx},${cz}`;
  const box = AREA_BOX[kind], side: 1 | -1 = box.cx0 > 0 ? 1 : -1;
  // Rooms keep a cell of rock round them (two on the forest side), so the forest edge stays a wall but for the passages.
  const lo = box.cx0 + (side > 0 ? 3 : 1), hi = box.cx1 - (side > 0 ? 1 : 3), rows = box.cz1 - box.cz0 + 1, step = (rows - 5) / 4;
  const rooms: Cave['rooms'] = [];
  let x = Math.round((lo + hi) / 2) - 2;
  for (let k = 0; k < 5; k++) {
    const end = k === 0 || k === 4, w = end ? 3 : 4 + Math.floor(r() * 3), h = end || step < 5.5 ? 3 : 3 + Math.floor(r() * 2);
    // The first and last rooms near the forest side (short passages in); the middle ones wander across.
    x = end ? (side > 0 ? lo + Math.floor(r() * 3) : hi - w + 1 - Math.floor(r() * 3)) : Math.max(lo, Math.min(hi - w + 1, x + Math.round((r() - 0.5) * 10)));
    const bottom = box.cz1 - 1 - Math.round(k * step);
    rooms.push({ x, z: bottom - h + 1, w, h });
  }
  const carve = (cx: number, cz: number) => open.add(key(cx, cz));
  for (const rm of rooms) for (let i = 0; i < rm.w; i++) for (let j = 0; j < rm.h; j++) carve(rm.x + i, rm.z + j);
  // Tunnels: from the middle of each room's north wall to the next room's south wall, east-west then north-south.
  const tunnel = (ax: number, az: number, bx: number, bz: number) => {
    const midz = Math.round((az + bz) / 2);
    for (let z = az; z !== midz; z += Math.sign(midz - az) || 1) carve(ax, z);
    for (let xx = ax; xx !== bx; xx += Math.sign(bx - ax)) carve(xx, midz);
    for (let z = midz; z !== bz; z += Math.sign(bz - midz) || 1) carve(bx, z);
    carve(bx, bz);
  };
  for (let k = 0; k < rooms.length - 1; k++) {
    const a = rooms[k], b = rooms[k + 1];
    tunnel(a.x + Math.floor(a.w / 2), a.z - 1, b.x + Math.floor(b.w / 2), b.z + b.h);
  }
  // A side room off one of the middle rooms, east or west.
  const host = rooms[1 + Math.floor(r() * 3)], east = host.x + host.w + 5 <= hi + 1 || host.x - 5 < lo;
  const nook = { x: east ? host.x + host.w + 2 : host.x - 5, z: host.z, w: 3, h: 3 };
  for (let i = 0; i < nook.w; i++) for (let j = 0; j < nook.h; j++) carve(nook.x + i, nook.z + j);
  const sz = host.z + 1;
  if (east) for (let xx = host.x + host.w; xx < nook.x; xx++) carve(xx, sz); else for (let xx = nook.x + nook.w; xx < host.x; xx++) carve(xx, sz);
  rooms.push(nook);
  const centre = (rm: Cave['rooms'][number]) => ({ x: (rm.x + rm.w / 2) * CELL, z: (rm.z + rm.h / 2) * CELL });
  // The passages out to the forest's edge: along the middle row of the first and last rooms.
  const edgeCol = side > 0 ? box.cx0 : box.cx1;
  const passage = (rm: Cave['rooms'][number]) => {
    const row = rm.z + 1;
    if (side > 0) for (let c = edgeCol; c < rm.x; c++) carve(c, row); else for (let c = edgeCol; c > rm.x + rm.w - 1; c--) carve(c, row);
    return { mouth: { x: side * EDGE, z: (row + 0.5) * CELL }, inside: { x: (edgeCol + 0.5) * CELL, z: (row + 0.5) * CELL } };
  };
  const pin = passage(rooms[0]), pout = passage(rooms[4]);
  const entrance = pin.mouth, exit = pout.mouth, start = pin.inside, end = pout.inside;
  // Torches: on open cells against a wall, now and then.
  const torches: Vec[] = [];
  for (const k of [...open].sort()) {
    const [cx, cz] = k.split(',').map(Number);
    const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => !open.has(key(cx + dx, cz + dz)));
    if (walls.length && r() < 0.3) {
      const [dx, dz] = walls[0];
      torches.push({ x: (cx + 0.5 + dx * 0.38) * CELL, z: (cz + 0.5 + dz * 0.38) * CELL });
    }
  }
  const camps = [1, 2, 3, 5].map(k => ({ ...centre(rooms[k]), cave: true, side: k === 5 }));
  // The swamp's water: pools in the rooms and stretches of the channels between them, kept clear of where you arrive
  // and of the camps (so fights happen on firmer ground).
  const water = new Set<string>();
  if (kind === 'swamp') {
    const near = (cx: number, cz: number, p: Vec, d: number) => Math.hypot((cx + 0.5) * CELL - p.x, (cz + 0.5) * CELL - p.z) < d;
    for (const k of open) {
      const [cx, cz] = k.split(',').map(Number);
      if (near(cx, cz, start, 12) || near(cx, cz, end, 12) || camps.some(c => near(cx, cz, c, 6.5))) continue;
      if (r() < 0.45) water.add(k);
    }
  }
  return { cave: { kind, name: { cave: 'The Hollows', crypt: 'The Ashen Crypt', swamp: 'Blackwater Mire', desert: 'The Searing Sands' }[kind], box, side, entrance, exit, start, end, rooms, open, torches, water }, camps };
}

/** Whether a point is open ground underground (on an open cell). */
export const caveOpenAt = (z: Zone, p: Vec) => !!dungeonAt(z, p)?.open.has(`${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`);
/** Whether a body could stand here: open ground in the forest, or an open cell in the cave. */
export const standable = (z: Zone, p: Vec) => (inCave(p) ? caveOpenAt(z, p) : openness(z, p) <= 0);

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
    camps.push({ id: camps.length + 1, x: a.x + (-dz / l) * off * side, z: a.z + (dx / l) * off * side, enemies: fill(a.z), tier: tierAt(a.z) });
  }
  // The ruins at the end of the path, with a camp inside.
  const end = main[main.length - 1], ruins = { x: end.x, z: end.z, r: 17 };
  camps.push({ id: camps.length + 1, x: end.x, z: end.z - 2, enemies: fill(end.z), tier: tierAt(end.z) });
  // Side trails: four branches off the path, east or west, each to a camp.
  const sides: Vec[][] = [];
  const picks = [1, 3, 5, 6].map(k => k + (r() < 0.5 ? 0 : 1)).filter((k, n, a) => a.indexOf(k) === n);
  for (const k of picks) {
    const from = main[k], dir = from.x > 0 ? -1 : from.x < 0 ? 1 : (r() < 0.5 ? -1 : 1);
    const len = 30 + r() * 15, bend = { x: from.x + dir * len * 0.5, z: from.z + (r() - 0.5) * 12 };
    const to = { x: Math.max(-lim, Math.min(lim, from.x + dir * len)), z: from.z + (r() - 0.5) * 16 };
    sides.push([from, bend, to]);
    camps.push({ id: camps.length + 1, x: to.x, z: to.z, enemies: fill(to.z), tier: tierAt(to.z), side: true });
  }
  // Shrines: halfway along three legs of the path and one side trail, each a different kind.
  const kinds: ShrineKind[] = ['power', 'frenzy', 'warding', 'storm'];
  for (let k = kinds.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [kinds[k], kinds[j]] = [kinds[j], kinds[k]]; }
  const spots: Vec[] = [2, 4, 6].map(k => ({ x: (main[k].x + main[k + 1].x) / 2, z: (main[k].z + main[k + 1].z) / 2 }));
  if (sides.length) spots.push(sides[Math.floor(r() * sides.length)][1]);
  const shrines = spots.map((p, i) => ({ id: i + 1, x: p.x, z: p.z, kind: kinds[i] }));
  // The areas round the forest, and a trail out to each of their mouths from the nearest point of the path (with a
  // bend, so it wanders like the side trails).
  const laid = layCave(r, 'cave'), crypt = layCave(r, 'crypt'), swamp = layCave(r, 'swamp'), desert = layCave(r, 'desert');
  const trails: Vec[][] = [];
  for (const d of [laid, crypt, swamp, desert]) for (const m of [d.cave.entrance, d.cave.exit]) {
    let from = main[0], bd = Infinity;
    for (let k = 0; k < main.length - 1; k++) {
      const a = main[k], b = main[k + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const f = Math.max(0, Math.min(1, ((m.x - a.x) * dx + (m.z - a.z) * dz) / l2)), q = { x: a.x + dx * f, z: a.z + dz * f };
      const dd = Math.hypot(m.x - q.x, m.z - q.z);
      if (dd < bd) { bd = dd; from = q; }
    }
    const side = Math.sign(m.x), near = { x: m.x - side * 10, z: m.z }; // the last stretch runs straight at the mouth
    const bend = { x: (from.x + near.x) / 2, z: (from.z + near.z) / 2 + (r() - 0.5) * 14 };
    trails.push([from, bend, near, { x: m.x + side * 1, z: m.z }]);
  }
  for (const [d, list] of [[laid, MINE_TIERS], [crypt, CRYPT_TIERS], [swamp, SWAMP_TIERS], [desert, DESERT_TIERS]] as const) for (const c of d.camps) {
    const tier = Math.min(list.length - 1, Math.max(0, tierAt(d.cave.entrance.z)) + (c.z < d.cave.rooms[2].z * CELL ? 1 : 0));
    const t2 = list[tier];
    camps.push({ id: camps.length + 1, ...c, enemies: [...t2[Math.floor(r() * t2.length)]], tier });
  }
  const z: Zone = { start: { x: main[0].x + (main[1].x - main[0].x) * 0.25, z: main[0].z - 5 },
    paths: [main, ...sides, ...trails], camps, ruins, shrines,
    dungeons: [laid.cave, crypt.cave, swamp.cave, desert.cave], cave: laid.cave };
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
  for (const c of z.camps) if (!c.cave) d = Math.min(d, Math.hypot(p.x - c.x, p.z - c.z) - (c.boss ? 10 : 7));
  if (z.dungeons) for (const g of z.dungeons) for (const m of [g.entrance, g.exit]) d = Math.min(d, Math.hypot(p.x - m.x, p.z - m.z) - (g.kind === 'crypt' && m === g.entrance ? GRAVEYARD : 6.5));
  d = Math.min(d, Math.hypot(p.x - z.ruins.x, p.z - z.ruins.z) - z.ruins.r);
  d = Math.min(d, Math.hypot(p.x - z.start.x, p.z - z.start.z) - 5); // a clearing round the start
  return Math.max(0, d);
}

/** A seeded random stream for one cell. */
function cellRng(seed: number, cx: number, cz: number) {
  let s = (seed * 73856093) ^ (cx * 19349663) ^ (cz * 83492791);
  return () => { let r: number; [r, s] = rand(s); return r; };
}

/** How far the graveyard round the crypt's mausoleum reaches. */
export const GRAVEYARD = 12;
const MK = 1.1; // the Props MegaKit's models (real-world metres)
const PROP_SCALE = 5, RUIN_SCALE = 0.75, FOREST = 0.73, RB = 0.9, HW = 0.9, CRYPT_WALL = 1; // RB: Resource Bits (the cave's ore, stone and timber)
// The Forest Nature Pack's models (public/models/props/f_*), made for KayKit's characters at their own size: our knight
// is 0.73 of that, so everything here is scaled to match (FOREST).
const letters = (base: string, n: number) => Array.from({ length: n }, (_, k) => `${base}_${String.fromCharCode(97 + k)}`);
// The lighter variants of each tree (the leafiest ones, 1,400–2,200 triangles each, were nearly half of everything
// drawn): f_tree_1_c, 2_d, 2_e and 3_c are left out for the frame rate. Each tree shape is still there.
const TREES = [...letters('f_tree_1', 2), ...letters('f_tree_2', 3), ...letters('f_tree_3', 2), ...letters('f_tree_4', 3)];
const BARE = [...letters('f_tree_bare_1', 3), ...letters('f_tree_bare_2', 3)];
const BUSHES = [...letters('f_bush_1', 7), ...letters('f_bush_2', 6), ...letters('f_bush_3', 3), ...letters('f_bush_4', 6)];
const ROCKS = [...letters('f_rock_1', 17), ...letters('f_rock_3', 18)];
const PEBBLES = letters('f_rock_2', 8);
const GRASS = [...letters('f_grass_1', 2), ...letters('f_grass_2', 2)]; // the lighter tufts only (the denser ones cost ~10× the triangles)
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
  if (x0 >= EDGE || x0 + CELL <= -EDGE) { const c = caveProps(z, cx, cz, rnd); propCache.set(key, c); return c; }
  const p = { x: x0 + CELL / 2 + (rnd() - 0.5) * CELL * 0.7, z: z0 + CELL / 2 + (rnd() - 0.5) * CELL * 0.7 };
  const rot = rnd() * Math.PI * 2;
  const edge = ZONE.half - Math.max(Math.abs(p.x), Math.abs(p.z));
  const open = openness(z, p);
  const ruin = Math.hypot(p.x - z.ruins.x, p.z - z.ruins.z);
  if (edge < 6 && p.z < SOUTH && open > 7) {
    // The edge of the world: mountains (not to the south, behind the camera, where they'd block the view, nor where a
    // trail goes through to an area).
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
  } else if (Math.hypot(p.x - z.dungeons[1].entrance.x, p.z - z.dungeons[1].entrance.z) < GRAVEYARD + 1.5) {
    // The graveyard round the crypt.
    out.push(...graveyardProps(z, p, rnd));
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
  const byMouth = z.dungeons.some(g => [g.entrance, g.exit].some(m => Math.hypot(p.x - m.x, p.z - m.z) < (g.kind === 'crypt' ? GRAVEYARD + 1 : 7)));
  for (const c of z.camps) {
    if (c.boss || c.cave || byMouth) continue;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d > 4.5 && d < 7.5 && rnd() < 0.45) {
      const kind = pick(rnd(), ['tent', 'tent', 'crate', 'barrel', 'sack', 'weaponrack', 'lumber', 'mk_crate', 'mk_barrel', 'mk_weaponstand']); // no flags: they looked like objectives
      out.push({ kind, x: p.x, z: p.z, rot: Math.atan2(c.x - p.x, c.z - p.z), scale: kind.startsWith('mk_') ? MK : PROP_SCALE, r: kind === 'tent' ? 1.3 : kind === 'flag' || kind === 'sack' ? 0 : 0.5 });
    }
  }
  propCache.set(key, out);
  return out;
}

/** The cave's scenery for one cell: solid cells beside open ground are heaped with big dark rocks (the cave walls;
 *  the rock itself is solid from the cave grid, so these don't collide); open cells get the odd pebble, bones or rubble;
 *  and torches stand against the walls. Solid cells further from open ground are left empty: just darkness. */
function caveProps(z: Zone, cx: number, cz: number, rnd: () => number): Prop[] {
  const x0 = cx * CELL, z0 = cz * CELL, dg = dungeonAt(z, { x: x0 + 2, z: z0 + 2 });
  if (!dg) return [];
  if (dg.kind === 'crypt') return cryptProps(dg, cx, cz, rnd);
  if (dg.kind === 'swamp') return swampProps(dg, cx, cz, rnd);
  if (dg.kind === 'desert') return desertProps(dg, cx, cz, rnd);
  const out: Prop[] = [], open = dg.open, has = (i: number, j: number) => open.has(`${i},${j}`);
  if (!has(cx, cz)) {
    let near = false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (has(cx + i, cz + j)) near = true;
    if (!near) return out;
    // Walls south of open ground stand between it and the camera, so they're kept low; those beside it (east or west)
    // are middling, so a tunnel never hides you; only walls to the north stand tall.
    const camSide = has(cx, cz - 1) || has(cx - 1, cz - 1) || has(cx + 1, cz - 1), beside = has(cx - 1, cz) || has(cx + 1, cz);
    for (let k = 0; k < 3; k++) {
      out.push({ kind: pick(rnd(), ['rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e']), x: x0 + 0.5 + rnd() * (CELL - 1), z: z0 + 0.5 + rnd() * (CELL - 1),
        rot: rnd() * 6.28, scale: PROP_SCALE * (camSide ? 0.55 + rnd() * 0.35 : beside ? 0.6 + rnd() * 0.3 : 1.0 + rnd() * 0.6), r: 0 });
    }
    return out;
  }
  // Against a wall: ore glinting in the rock, a heap of stone chunks, or old mine timber.
  const wall = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => !has(cx + dx, cz + dz));
  if (wall && dg.torches.every(t => Math.floor(t.x / CELL) !== cx || Math.floor(t.z / CELL) !== cz) && rnd() < 0.1) {
    // A lantern hung on the wall, facing into the room.
    const [dx, dz] = wall;
    out.push({ kind: 'mk_lantern', x: x0 + CELL / 2 + dx * 1.9, z: z0 + CELL / 2 + dz * 1.9, rot: Math.atan2(-dx, -dz), scale: MK, r: 0 });
  } else if (wall && rnd() < 0.3) {
    const [dx, dz] = wall, w = rnd();
    const kind = w < 0.45 ? pick(rnd(), ['rb_gold', 'rb_silver', 'rb_iron', 'rb_copper', 'rb_gold_l', 'rb_iron_l']) : w < 0.8 ? pick(rnd(), ['rb_stone_l', 'rb_stone_s']) : pick(rnd(), ['rb_logs', 'rb_planks', 'rb_pallet']);
    out.push({ kind, x: x0 + CELL / 2 + dx * 1.3 + (rnd() - 0.5) * 1.5, z: z0 + CELL / 2 + dz * 1.3 + (rnd() - 0.5) * 1.5, rot: rnd() * 6.28, scale: RB * (0.8 + rnd() * 0.5), r: 0 });
  }
  // The floor: pebbles, loose stone and ore, spilt timber, rubble (the dead are in the crypt now).
  const k = rnd(), at = () => ({ x: x0 + 0.6 + rnd() * (CELL - 1.2), z: z0 + 0.6 + rnd() * (CELL - 1.2) });
  const put = (kind: string, scale: number) => out.push({ kind, ...at(), rot: rnd() * 6.28, scale, r: 0 });
  if (k < 0.14) put(pick(rnd(), PEBBLES), FOREST * 1.6);
  else if (k < 0.22) put('rb_stone_s', RB * 0.7);
  else if (k < 0.26) put(pick(rnd(), ['rb_iron', 'rb_copper', 'rb_silver']), RB * 0.6);
  else if (k < 0.29) put('rb_planks', RB * 0.8);
  else if (k < 0.33) put('rubble_half', RUIN_SCALE * 0.5);
  else if (k < 0.37) put(pick(rnd(), ['mk_crate', 'mk_barrel', 'mk_crate']), MK);
  else if (k < 0.39) put(pick(rnd(), ['mk_chain', 'mk_anvil']), MK);
  for (const t of dg.torches) if (Math.floor(t.x / CELL) === cx && Math.floor(t.z / CELL) === cz) out.push({ kind: 'torch', x: t.x, z: t.z, rot: 0, scale: 1, r: 0 });
  return out;
}

/** The crypt's scenery for one cell: dressed stone walls along the edges of open ground (low on the side facing the
 *  camera), a tiled floor, pillars, coffins, bones, candles and skulls. */
function cryptProps(dg: Cave, cx: number, cz: number, rnd: () => number): Prop[] {
  const out: Prop[] = [], has = (i: number, j: number) => dg.open.has(`${i},${j}`);
  const x0 = cx * CELL, z0 = cz * CELL;
  if (!has(cx, cz)) return out;
  out.push({ kind: 'floor_tile', x: x0 + CELL / 2, z: z0 + CELL / 2, rot: 0, scale: 1, r: 0 });
  // Walls on each side that borders rock: full walls north, east and west; broken (low) ones south, towards the camera.
  for (const [dx, dz, rot] of [[0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, 0]] as const) {
    if (has(cx + dx, cz + dz) || (dg.side > 0 ? cx + dx < dg.box.cx0 : cx + dx > dg.box.cx1)) continue; // (no wall across a passage's mouth)
    // Walls lower towards the camera: full height to the north, lower at the sides, broken stubs to the south.
    const south = dz === 1, side = dx !== 0;
    out.push({ kind: south ? 'wall_broken' : rnd() < 0.15 ? 'wall_broken' : 'wall', x: x0 + CELL / 2 + dx * CELL / 2, z: z0 + CELL / 2 + dz * CELL / 2, rot, scale: CRYPT_WALL, r: 0, sy: south ? 0.35 : side ? 0.5 : 0.8 });
  }
  const at = () => ({ x: x0 + 0.7 + rnd() * (CELL - 1.4), z: z0 + 0.7 + rnd() * (CELL - 1.4) });
  const put = (kind: string, scale: number) => out.push({ kind, ...at(), rot: rnd() * 6.28, scale, r: 0 });
  const k = rnd();
  if (k < 0.16) put(pick(rnd(), ['hw_bone_a', 'hw_bone_b', 'hw_bone_c', 'hw_ribcage', 'hw_skull']), HW);
  else if (k < 0.26) put(pick(rnd(), ['hw_skull_candle', 'hw_candles', 'hw_candle_melted']), HW);
  else if (k < 0.31) put('hw_coffin', HW * 0.45);
  else if (k < 0.35) put('bones_sword', 0.6);
  else if (k < 0.39) put('rubble_half', RUIN_SCALE * 0.4);
  else if (k < 0.42) put('mk_cage', MK);
  else if (k < 0.44) put('mk_candles', MK);
  else if (k < 0.46) put('mk_chain', MK);
  // A pillar in a room corner now and then (corners: two walls meet).
  if (!has(cx - 1, cz) && !has(cx, cz - 1) && rnd() < 0.5) out.push({ kind: 'pillar', x: x0 + 0.6, z: z0 + 0.6, rot: 0, scale: CRYPT_WALL, r: 0 });
  for (const t of dg.torches) if (Math.floor(t.x / CELL) === cx && Math.floor(t.z / CELL) === cz) out.push({ kind: 'torch', x: t.x, z: t.z, rot: 0, scale: 1, r: 0 });
  return out;
}

/** The swamp's scenery for one cell. Solid cells next to open ground are jungle: low berry bushes and reeds on the
 *  side facing the camera, bamboo and bushes at the sides, palms and tall bamboo to the north. Open ground: reeds round
 *  the water, grass, flowers, vines and mushrooms on the mud; glowing toadstools where the cave has torches. */
function swampProps(dg: Cave, cx: number, cz: number, rnd: () => number): Prop[] {
  const out: Prop[] = [], has = (i: number, j: number) => dg.open.has(`${i},${j}`);
  const x0 = cx * CELL, z0 = cz * CELL, at = (m = 0.5) => ({ x: x0 + m + rnd() * (CELL - 2 * m), z: z0 + m + rnd() * (CELL - 2 * m) });
  if (!has(cx, cz)) {
    const near = [-1, 0, 1].some(i => [-1, 0, 1].some(j => has(cx + i, cz + j)));
    if (!near) return out;
    const camSide = has(cx, cz - 1) || has(cx - 1, cz - 1) || has(cx + 1, cz - 1), beside = has(cx - 1, cz) || has(cx + 1, cz);
    for (let k = 0; k < 3; k++) {
      const kind = camSide ? pick(rnd(), ['sw_bush_3', 'sw_bush_4', 'sw_reed_4', 'sw_reed_3'])
        : beside ? pick(rnd(), ['sw_bush_4', 'sw_bamboo_3', 'sw_bush_4', 'sw_palm_3'])
        : pick(rnd(), ['sw_palm_4', 'sw_bamboo_4', 'sw_palm_4', 'sw_bush_4', 'sw_bamboo_4']);
      out.push({ kind, ...at(), rot: rnd() * 6.28, scale: SWAMP_SCALE[kind] * (camSide ? 0.75 : 0.9 + rnd() * 0.3), r: 0 });
    }
    return out;
  }
  const wet = dg.water.has(`${cx},${cz}`), k = rnd();
  if (wet) {
    // Reeds at the water's edge, now and then a stand of them out in it.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!dg.water.has(`${cx + dx},${cz + dz}`) && rnd() < 0.55) {
      const kind = pick(rnd(), ['sw_reed_3', 'sw_reed_4', 'sw_reed_2']);
      out.push({ kind, x: x0 + CELL / 2 + dx * (CELL / 2 - 0.4) + (rnd() - 0.5) * 2, z: z0 + CELL / 2 + dz * (CELL / 2 - 0.4) + (rnd() - 0.5) * 2, rot: rnd() * 6.28, scale: SWAMP_SCALE[kind], r: 0 });
    }
    if (k < 0.2) out.push({ kind: 'sw_reed_4', ...at(1), rot: rnd() * 6.28, scale: SWAMP_SCALE.sw_reed_4, r: 0 });
  } else if (k < 0.3) {
    const kind = pick(rnd(), ['sw_grass_3', 'sw_grass_4', 'sw_grass_4']); out.push({ kind, ...at(), rot: rnd() * 6.28, scale: SWAMP_SCALE[kind], r: 0 });
  } else if (k < 0.4) {
    const kind = pick(rnd(), ['sw_flower_3', 'sw_flower_4']); out.push({ kind, ...at(), rot: rnd() * 6.28, scale: SWAMP_SCALE[kind], r: 0 });
  } else if (k < 0.48) {
    const kind = pick(rnd(), ['sw_mush_3', 'sw_mush_4']); out.push({ kind, ...at(), rot: rnd() * 6.28, scale: SWAMP_SCALE[kind], r: 0 });
  } else if (k < 0.53) out.push({ kind: 'sw_vine', ...at(), rot: rnd() * 6.28, scale: SWAMP_SCALE.sw_vine, r: 0 });
  else if (k < 0.56) out.push({ kind: pick(rnd(), ['mk_cauldron', 'mk_pot', 'mk_pot']), ...at(), rot: rnd() * 6.28, scale: MK, r: 0 }); // (someone lives out here)
  // Glowing toadstools stand where the cave has torches (the swamp's only light besides the sky).
  for (const t of dg.torches) if (Math.floor(t.x / CELL) === cx && Math.floor(t.z / CELL) === cz) out.push({ kind: 'sw_mush_4', x: t.x, z: t.z, rot: rnd() * 6.28, scale: SWAMP_SCALE.sw_mush_4 * 1.3, r: 0 });
  return out;
}

/** The desert's scenery for one cell. Solid cells next to open ground are sandstone and cactus: low rocks and dry grass
 *  on the side facing the camera, boulders and cacti at the sides, big boulders and tall cacti to the north. Open sand:
 *  dry grass, small cacti, sun-bleached bones and pebbles; braziers where the cave has torches. */
function desertProps(dg: Cave, cx: number, cz: number, rnd: () => number): Prop[] {
  const out: Prop[] = [], has = (i: number, j: number) => dg.open.has(`${i},${j}`);
  const x0 = cx * CELL, z0 = cz * CELL, at = (m = 0.5) => ({ x: x0 + m + rnd() * (CELL - 2 * m), z: z0 + m + rnd() * (CELL - 2 * m) });
  const put = (kind: string, scale: number, m?: number) => out.push({ kind, ...at(m), rot: rnd() * 6.28, scale, r: 0 });
  if (!has(cx, cz)) {
    const near = [-1, 0, 1].some(i => [-1, 0, 1].some(j => has(cx + i, cz + j)));
    if (!near) return out;
    const camSide = has(cx, cz - 1) || has(cx - 1, cz - 1) || has(cx + 1, cz - 1), beside = has(cx - 1, cz) || has(cx + 1, cz);
    for (let k = 0; k < 3; k++) {
      const w = rnd();
      if (camSide) { if (w < 0.5) put(pick(rnd(), ['rock_a', 'rock_c', 'rock_e']), PROP_SCALE * (0.28 + rnd() * 0.14)); else { const kind = pick(rnd(), ['ds_grass_3', 'ds_grass_4', 'ds_cactus_1']); put(kind, DESERT_SCALE[kind]); } }
      else if (beside) { if (w < 0.55) put(pick(rnd(), ['rock_a', 'rock_b', 'rock_d']), PROP_SCALE * (0.6 + rnd() * 0.3)); else { const kind = pick(rnd(), ['ds_cactus_2', 'ds_cactus_3', 'ds_cactus_5']); put(kind, DESERT_SCALE[kind]); } }
      else if (w < 0.6) put(pick(rnd(), ['rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e']), PROP_SCALE * (1.0 + rnd() * 0.6));
      else { const kind = pick(rnd(), ['ds_cactus_4', 'ds_cactus_3', 'ds_cactus_4']); put(kind, DESERT_SCALE[kind] * (0.9 + rnd() * 0.3)); }
    }
    return out;
  }
  const k = rnd();
  if (k < 0.22) { const kind = pick(rnd(), ['ds_grass_2', 'ds_grass_3', 'ds_grass_4']); put(kind, DESERT_SCALE[kind]); }
  else if (k < 0.3) { const kind = pick(rnd(), ['ds_cactus_1', 'ds_cactus_2', 'ds_cactus_5']); put(kind, DESERT_SCALE[kind], 0.8); }
  else if (k < 0.37) put(pick(rnd(), ['hw_bone_a', 'hw_bone_b', 'hw_ribcage', 'hw_skull']), HW);
  else if (k < 0.45) put(pick(rnd(), PEBBLES), FOREST * 1.6);
  else if (k < 0.5) put(pick(rnd(), ['mk_crate', 'mk_barrel', 'mk_weaponstand', 'mk_crate']), MK); // (the bandits' stores)
  for (const t of dg.torches) if (Math.floor(t.x / CELL) === cx && Math.floor(t.z / CELL) === cz) out.push({ kind: 'torch', x: t.x, z: t.z, rot: 0, scale: 1, r: 0 });
  return out;
}

/** Each desert model's size, to match the knight. */
const DESERT_SCALE: Record<string, number> = {
  ds_cactus_1: 3, ds_cactus_2: 2.6, ds_cactus_3: 2.4, ds_cactus_4: 2, ds_cactus_5: 2.6, ds_grass_2: 2.6, ds_grass_3: 2.4, ds_grass_4: 2.2,
};

/** Each swamp model's size, to match the knight (the pack's growth stages are tiny: stage 1 is a sprout). */
const SWAMP_SCALE: Record<string, number> = {
  sw_palm_3: 2.6, sw_palm_4: 2.2, sw_bamboo_3: 2.4, sw_bamboo_4: 2, sw_bush_3: 2.2, sw_bush_4: 1.6, sw_reed_2: 2.4, sw_reed_3: 2.2, sw_reed_4: 1.8,
  sw_grass_3: 2.4, sw_grass_4: 2.2, sw_flower_3: 3, sw_flower_4: 3, sw_mush_3: 3, sw_mush_4: 2.6, sw_vine: 2,
};

/** The graveyard round the crypt's mausoleum: rows of graves and gravestones, a broken fence round the edge, dead trees,
 *  lantern posts and the odd jack-o'-lantern, leaving a clear way to the door from the path. */
function graveyardProps(z: Zone, p: Vec, rnd: () => number): Prop[] {
  const c = z.dungeons.find(g => g.kind === 'crypt')!, m = c.entrance, dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
  if (d > GRAVEYARD + 1.5 || d < 3.5) return [];
  if (Math.abs(dz) < 2.6 && dx * c.side < 0) return []; // the way in, along the trail from the forest
  if (d < 7 && dx * c.side < 0) return []; // and clear in front of the gate (the funnel into it)
  const out: Prop[] = [], rot = (rnd() - 0.5) * 0.4;
  if (d > GRAVEYARD - 1) {
    // The fence round the edge (with gaps), and dead trees outside it.
    if (rnd() < 0.7) out.push({ kind: pick(rnd(), ['hw_fence', 'hw_fence', 'hw_fence_broken', 'hw_fence_pillar']), x: p.x, z: p.z, rot: Math.atan2(dx, dz) + Math.PI / 2, scale: HW * 1.2, r: 0.4 });
    else if (rnd() < 0.5) out.push({ kind: pick(rnd(), ['hw_dead_l', 'hw_dead_m', 'hw_dead_s']), x: p.x, z: p.z, rot: rnd() * 6.28, scale: HW * 1.3, r: 0.5 });
    return out;
  }
  const k = rnd();
  if (k < 0.55) out.push({ kind: pick(rnd(), ['hw_grave_a', 'hw_grave_b', 'hw_grave_broken', 'hw_gravestone', 'hw_marker_a', 'hw_marker_b']), x: p.x, z: p.z, rot, scale: HW * 1.2, r: 0.4 });
  else if (k < 0.72) out.push({ kind: pick(rnd(), ['hw_post_lantern', 'hw_post_skull']), x: p.x, z: p.z, rot: rnd() * 6.28, scale: HW * 1.2, r: 0.25 });
  else if (k < 0.76) out.push({ kind: 'hw_pumpkin', x: p.x, z: p.z, rot: rnd() * 6.28, scale: HW, r: 0 });
  else if (k < 0.8) out.push({ kind: pick(rnd(), ['hw_dead_m', 'hw_dead_s']), x: p.x, z: p.z, rot: rnd() * 6.28, scale: HW * 1.2, r: 0.4 });
  return out;
}

/** Everything solid near a point (3 × 3 cells), for collisions. */
export function obstaclesNear(seed: number, x: number, z: number): Prop[] {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), out: Prop[] = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const p of cellProps(seed, cx + i, cz + j)) if (p.r > 0) out.push(p);
  return out;
}

/** Push a body of radius r out of any scenery it overlaps, and keep it inside the zone (or, underground, out of the
 *  cave's rock). */
export function collide(seed: number, v: Vec, r: number) {
  if (inCave(v)) {
    const dg = dungeonAt(zone(seed), v), open = dg?.open ?? new Set<string>(), cx = Math.floor(v.x / CELL), cz = Math.floor(v.z / CELL);
    if (!open.has(`${cx},${cz}`)) {
      // Inside the rock (knocked into it, or stepped off a passage at the forest's edge): out to the nearest open
      // ground, or back into the forest if that's nearer.
      let best: Vec | null = null, bd = Math.abs(v.x) - EDGE + 0.05;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (open.has(`${cx + i},${cz + j}`)) {
        const c = { x: Math.max((cx + i) * CELL + r, Math.min((cx + i + 1) * CELL - r, v.x)), z: Math.max((cz + j) * CELL + r, Math.min((cz + j + 1) * CELL - r, v.z)) };
        const d = Math.hypot(c.x - v.x, c.z - v.z);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) { v.x = best.x; v.z = best.z; } else { v.x = Math.sign(v.x) * (EDGE - 0.05); return; }
    }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (open.has(`${cx + i},${cz + j}`)) continue;
      if (dg && (dg.side > 0 ? cx + i < dg.box.cx0 : cx + i > dg.box.cx1)) continue; // (the forest, past the passage's mouth)
      // Push out of this solid cell (a square).
      const x0 = (cx + i) * CELL, z0 = (cz + j) * CELL;
      const nx = Math.max(x0, Math.min(x0 + CELL, v.x)), nz = Math.max(z0, Math.min(z0 + CELL, v.z));
      const dx = v.x - nx, dz = v.z - nz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-6) { v.x = nx + dx / d * r; v.z = nz + dz / d * r; }
        else { // inside the rock: back out to the middle of this open cell
          v.x = (cx + 0.5) * CELL; v.z = (cz + 0.5) * CELL;
        }
      }
    }
    return;
  }
  for (const o of obstaclesNear(seed, v.x, v.z)) {
    const dx = v.x - o.x, dz = v.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
    if (d < min && d > 1e-6) { v.x = o.x + dx / d * min; v.z = o.z + dz / d * min; }
  }
  // The forest's edge holds you in (4 m short of it), but for a funnel at each mouth, as wide as the gap in the edge's
  // mountains: its sides slant in from 10 m either side of the way in, 4 m short of the edge, to the passage's width at
  // the edge, so walking at the edge anywhere in the gap slides you along a side into the passage.
  const lim = ZONE.half - 4, ax = Math.abs(v.x), sx = Math.sign(v.x) || 1;
  const mouth = ax > lim ? zone(seed).dungeons.filter(d => d.side === sx).flatMap(d => [d.entrance, d.exit]).find(m => Math.abs(v.z - m.z) < FUNNEL.open) : undefined;
  if (mouth) {
    const dz = v.z - mouth.z, sz = Math.sign(dz) || 1, w = ax >= EDGE ? FUNNEL.passage : FUNNEL.open - (ax - lim) / (EDGE - lim) * (FUNNEL.open - FUNNEL.passage);
    if (Math.abs(dz) > w) {
      // Onto the nearest point of that side: the segment from (lim, open) to (EDGE, passage) in (|x|, |dz|).
      const ax0 = lim, dz0 = FUNNEL.open, ex = EDGE - lim, ez = FUNNEL.passage - FUNNEL.open, l2 = ex * ex + ez * ez;
      const f = Math.max(0, Math.min(1, ((ax - ax0) * ex + (Math.abs(dz) - dz0) * ez) / l2));
      v.x = sx * (ax0 + ex * f); v.z = mouth.z + sz * (dz0 + ez * f);
    }
  } else v.x = Math.max(-lim, Math.min(lim, v.x));
  v.z = Math.max(-lim, Math.min(SOUTH, v.z));
}
