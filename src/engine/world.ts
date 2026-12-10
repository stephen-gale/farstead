// The open world: one zone, Gloomwood, laid out afresh from each run's seed. A path winds north from the start past
// camps to old ruins; side trails lead to more camps for grinding. Scenery is worked out cell by cell
// (a pure function of the seed and the cell), which is what lets the game load areas lazily as you move.
import { rand } from './rng';
import type { ShrineKind } from './talents';
import type { EnemyType } from './tuning';
import type { Vec } from './types';
import { TOWN, inTown, layTown, type Side, type Town } from './town';
import { namer } from './names';
const SIDE: Record<Side, [number, number]> = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

/** Which stretch of forest a point is in (its index in zone.woods), by its chunk. */
export function woodAt(z: Zone, p: Vec): number {
  const i = Math.floor((p.x + WORLD.hw) / CHUNKS.size), j = Math.floor((p.z + WORLD.hh) / CHUNKS.size);
  return z.woodOf.get(`${Math.max(0, Math.min(CHUNKS.w - 1, i))},${Math.max(0, Math.min(CHUNKS.h - 1, j))}`) ?? 0;
}
/** The default world seed (tests use it); each run in the game picks its own, so the map is new every time. */
export const WORLD_SEED = 7;
/** Size of one scenery cell in metres. */
export const CELL = 4;
/** The world is a grid of chunks, as Torchlight II builds its overworlds: CHUNKS.w wide by CHUNKS.h tall, each
 *  CHUNKS.size m (10 cells) square, centred on the origin, north being −z. Each run lays it out afresh: the areas (cave,
 *  crypt, swamp, desert) each take a 2 × 2 block of chunks somewhere, the rest is forest, its chunks joined by open,
 *  part-open or closed edges. */
export const CHUNKS = { w: 10, h: 8, size: 40 };
export const WORLD = { hw: CHUNKS.w * CHUNKS.size / 2, hh: CHUNKS.h * CHUNKS.size / 2 };
/** You can't go further south than this in the forest: the camera looks north from behind you, so the world's southern
 *  edge stays out of sight. */
export const SOUTH = WORLD.hh - 16;

export interface CampDef { id: number; x: number; z: number; enemies: EnemyType[]; tier: number; boss?: boolean; side?: boolean; cave?: boolean } // tier: 0 (near the start) to 3 (the toughest)

/** A piece of scenery. `r` is its collision radius (0 = walk through). `kind` names a model in public/models/props. */
export interface Prop { kind: string; x: number; z: number; rot: number; scale: number; r: number; sy?: number } // sy: squash the height (low walls)

export interface Zone {
  start: Vec;
  paths: Vec[][]; // the paths between the forest's chunks, then the trails to the areas' mouths
  camps: CampDef[];
  ruins: { x: number; z: number; r: number };
  shrines: { id: number; x: number; z: number; kind: ShrineKind }[];
  dungeons: Cave[]; // the cave, the crypt, the swamp, the desert and the snowfields
  /** Where the adventure starts: the town's main gate opens onto the forest, or onto the way into one of the areas. */
  startIn: DungeonKind | 'forest';
  /** The town you set out from, in the first chunk (and its pieces by cell). */
  town: Town;
  townCells: Map<string, Prop[]>;
  /** The separate stretches of forest (chunks touching side to side, the town's chunk with the one its main gate opens
   *  onto), each with its own name; `woodOf` is each forest chunk's (`i,j`) stretch. */
  woods: { name: string }[];
  /** Where each boss waits for his quest: the forest's in the ruins, each area's in its far room. */
  lairs: Record<'forest' | DungeonKind, Vec>;
  woodOf: Map<string, number>;
  cave: Cave; // (the first of them)
  /** Which chunk is which ('forest' or an area), [column][row], and the borders between forest chunks that aren't
   *  open: ridges of rock (with a gap in the middle when `gap`). */
  chunks: (DungeonKind | 'forest')[][];
  ridges: { a: Vec; b: Vec; gap: boolean }[];
}

/** The areas (the cave, the crypt, the swamp, the desert and the snowfields): each fills a 2 × 2 block of chunks, walled in, with two
 *  mouths on its edges where it meets the forest (`entrance` the one nearer the start). A trail leaves the forest's
 *  paths for each mouth, and a passage carries on from it to the rooms inside, joined by tunnels. */
export type DungeonKind = 'cave' | 'crypt' | 'swamp' | 'desert' | 'snow';
export interface Cave {
  kind: DungeonKind; name: string;
  box: Box; // its cells
  mouths: { at: Vec; dir: Vec }[]; // on its edge (just outside), and the way in (a unit step)
  entrance: Vec; exit: Vec; // (the two mouths)
  start: Vec; end: Vec; // the passages' first cells inside
  rooms: { x: number; z: number; w: number; h: number }[]; // in cells (x, z the top-left cell)
  open: Set<string>; // open cells, as "cx,cz"
  torches: Vec[];
  water: Set<string>; // the swamp's open cells that are shallow water (walkable; the others are mud and grass)
}
/** A box of scenery cells (inclusive). */
export interface Box { cx0: number; cx1: number; cz0: number; cz1: number }
const inBox = (b: Box, p: Vec) => p.x >= b.cx0 * CELL && p.x < (b.cx1 + 1) * CELL && p.z >= b.cz0 * CELL && p.z < (b.cz1 + 1) * CELL;
export const cellInBox = (b: Box, cx: number, cz: number) => cx >= b.cx0 && cx <= b.cx1 && cz >= b.cz0 && cz <= b.cz1;
/** Which area a point is in (if any). */
export const dungeonAt = (z: Zone, p: Vec) => z.dungeons.find(d => inBox(d.box, p));
/** Whether a point is in one of the areas of the world laid out last (the game's: every tick lays out its own first). */
export const inCave = (p: Vec) => !!cached && !!dungeonAt(cached.zone, p);
/** How far into its area a point is (0 at its edge): the light and haze change over the first few metres in. */
export const depthIn = (d: Cave, p: Vec) => Math.max(0, Math.min(p.x - d.box.cx0 * CELL, (d.box.cx1 + 1) * CELL - p.x, p.z - d.box.cz0 * CELL, (d.box.cz1 + 1) * CELL - p.z));
/** How far a point is from an area's box (0 inside it). */
const boxDist = (b: Box, p: Vec) => Math.hypot(Math.max(b.cx0 * CELL - p.x, 0, p.x - (b.cx1 + 1) * CELL), Math.max(b.cz0 * CELL - p.z, 0, p.z - (b.cz1 + 1) * CELL));
/** A chunk's top-left corner and centre (m). */
const chunkAt = (i: number, j: number) => ({ x: -WORLD.hw + i * CHUNKS.size, z: -WORLD.hh + j * CHUNKS.size });
const chunkMid = (i: number, j: number) => ({ x: -WORLD.hw + (i + 0.5) * CHUNKS.size, z: -WORLD.hh + (j + 0.5) * CHUNKS.size });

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
// The snowfields: snowling swarms, ice wolf packs, frost raiders' war parties, and yetis.
const SNOW_TIERS: EnemyType[][][] = [
  [['snowling', 'snowling', 'snowling', 'snowling'], ['icewolf', 'icewolf', 'snowling'], ['raider', 'raider', 'raider']],
  [['raider', 'raider', 'raider', 'snowling'], ['icewolf', 'icewolf', 'icewolf'], ['yeti', 'snowling', 'snowling', 'snowling']],
  [['yeti', 'raider', 'raider', 'raider'], ['icewolf', 'icewolf', 'icewolf', 'icewolf', 'raider'], ['snowling', 'snowling', 'snowling', 'snowling', 'snowling', 'yeti']],
  [['yeti', 'yeti', 'raider', 'raider'], ['yeti', 'icewolf', 'icewolf', 'icewolf'], ['raider', 'raider', 'raider', 'raider', 'raider']],
];
// The desert: bandit gangs, pricklings among the cacti, and thornhulks.
const DESERT_TIERS: EnemyType[][][] = [
  [['bandit', 'bandit', 'bandit'], ['prickling', 'prickling', 'prickling', 'prickling'], ['bandit', 'bandit', 'prickling', 'prickling']],
  [['bandit', 'bandit', 'bandit', 'bandit'], ['thornhulk', 'prickling', 'prickling', 'prickling'], ['bandit', 'bandit', 'bandit', 'prickling']],
  [['thornhulk', 'bandit', 'bandit', 'bandit'], ['prickling', 'prickling', 'prickling', 'prickling', 'prickling', 'thornhulk'], ['bandit', 'bandit', 'bandit', 'bandit', 'bandit']],
  [['thornhulk', 'thornhulk', 'prickling', 'prickling'], ['thornhulk', 'bandit', 'bandit', 'bandit', 'bandit'], ['bandit', 'bandit', 'bandit', 'bandit', 'prickling', 'prickling']],
];

/** Lay out an area in its box from the zone's random stream: a room in each of its four chunks (4–6 cells wide), joined
 *  by tunnels round the box (one link left out now and then), and a passage from each mouth to its chunk's room. Each
 *  room holds a camp. Torches along the walls. */
function layCave(r: () => number, kind: DungeonKind, box: Box, slots: { cx: number; cz: number; dir: Vec }[]): { cave: Cave; camps: Omit<CampDef, 'id' | 'enemies' | 'tier'>[] } {
  const open = new Set<string>(), key = (cx: number, cz: number) => `${cx},${cz}`, carve = (cx: number, cz: number) => open.add(key(cx, cz));
  const rooms: Cave['rooms'] = [];
  for (const [qx, qz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x0 = box.cx0 + qx * 10, z0 = box.cz0 + qz * 10, w = 4 + Math.floor(r() * 3), h = 4 + Math.floor(r() * 2);
    rooms.push({ x: x0 + 2 + Math.floor(r() * (7 - w)), z: z0 + 2 + Math.floor(r() * (7 - h)), w, h });
  }
  for (const rm of rooms) for (let i = 0; i < rm.w; i++) for (let j = 0; j < rm.h; j++) carve(rm.x + i, rm.z + j);
  const mid = (rm: Cave['rooms'][number]) => ({ cx: rm.x + Math.floor(rm.w / 2), cz: rm.z + Math.floor(rm.h / 2) });
  // A winding tunnel: along one axis, then the other; two cells (8 m) wide, so it doesn't feel cramped.
  const wide = (cx: number, cz: number, alongX: boolean) => { carve(cx, cz); const nx = alongX ? cx : cx + 1, nz = alongX ? cz + 1 : cz; if (nx > box.cx0 && nx < box.cx1 && nz > box.cz0 && nz < box.cz1) carve(nx, nz); }; // (never its outer ring: the mouths stay one cell)
  const tunnel = (a: { cx: number; cz: number }, b: { cx: number; cz: number }, xFirst: boolean) => {
    let { cx, cz } = a;
    const stepX = () => { while (cx !== b.cx) { wide(cx, cz, true); cx += Math.sign(b.cx - cx); } };
    const stepZ = () => { while (cz !== b.cz) { wide(cx, cz, false); cz += Math.sign(b.cz - cz); } };
    if (xFirst) { stepX(); stepZ(); } else { stepZ(); stepX(); }
    carve(b.cx, b.cz);
  };
  const ring = [[0, 1], [1, 3], [3, 2], [2, 0]], skip = r() < 0.5 ? Math.floor(r() * 4) : -1;
  ring.forEach(([a, b], k) => { if (k !== skip) tunnel(mid(rooms[a]), mid(rooms[b]), r() < 0.5); });
  // The passages: straight in from each mouth, then across to its chunk's room.
  const mouths: Cave['mouths'] = [], inner: Vec[] = [];
  for (const s of slots) {
    const q = (s.cx >= box.cx0 + 10 ? 1 : 0) + (s.cz >= box.cz0 + 10 ? 2 : 0), m = mid(rooms[q]);
    tunnel({ cx: s.cx, cz: s.cz }, m, s.dir.x !== 0);
    const c = { x: (s.cx + 0.5) * CELL, z: (s.cz + 0.5) * CELL };
    mouths.push({ at: { x: c.x - s.dir.x * (CELL / 2 + 0.05), z: c.z - s.dir.z * (CELL / 2 + 0.05) }, dir: s.dir });
    inner.push(c);
  }
  // Torches: on open cells against a wall, now and then (the cave's and crypt's; the swamp's become glowing toadstools).
  const torches: Vec[] = [];
  for (const k of [...open].sort()) {
    const [cx, cz] = k.split(',').map(Number);
    const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => !open.has(key(cx + dx, cz + dz)) && cellInBox(box, cx + dx, cz + dz));
    if (walls.length && r() < 0.3 && kind !== 'desert' && kind !== 'snow') { // (the desert and the snowfields are light enough: no torches)
      const [dx, dz] = walls[0];
      torches.push({ x: (cx + 0.5 + dx * 0.38) * CELL, z: (cz + 0.5 + dz * 0.38) * CELL });
    }
  }
  const camps = rooms.map(rm => ({ x: (rm.x + rm.w / 2) * CELL, z: (rm.z + rm.h / 2) * CELL, cave: true }));
  // The swamp's water: pools in the rooms and stretches of the tunnels, kept clear of the passages in and of the camps
  // (so fights happen on firmer ground).
  const water = new Set<string>();
  if (kind === 'swamp') {
    const near = (cx: number, cz: number, p: Vec, d: number) => Math.hypot((cx + 0.5) * CELL - p.x, (cz + 0.5) * CELL - p.z) < d;
    for (const k of [...open].sort()) {
      const [cx, cz] = k.split(',').map(Number);
      if (inner.some(c => near(cx, cz, c, 12)) || camps.some(c => near(cx, cz, c, 6.5))) continue;
      if (r() < 0.45) water.add(k);
    }
  }
  return { cave: { kind, name: '' /* (named in zone) */, box, mouths,
    entrance: mouths[0].at, exit: mouths[1].at, start: inner[0], end: inner[1], rooms, open, torches, water }, camps };
}

/** Whether a point is open ground in an area (on an open cell). */
export const caveOpenAt = (z: Zone, p: Vec) => !!dungeonAt(z, p)?.open.has(`${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`);
/** Whether a body could stand here: open ground in the forest, or an open cell in an area. */
export const standable = (z: Zone, p: Vec) => (dungeonAt(z, p) ? caveOpenAt(z, p) : openness(z, p) <= 0);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** How open the world is: the chance a border between forest chunks off the spanning tree opens too (the rest are
 *  ridges), and how many mouths an area can have (as many edges as it has facing the forest, apart, up to this). */
export const OPEN_EDGES = 0.65, MOUTHS = 4;

/** The world, laid out afresh from the seed (as Torchlight II lays out an overworld from its chunks):
 *  1. The start is in a chunk on the south edge. The four areas take a 2 × 2 block of chunks each, anywhere the forest
 *     left over stays in one piece and each area meets the forest on at least two edges (for its two mouths).
 *  2. The forest's chunks are joined like a maze: a random spanning tree from the start gives the open edges (a path
 *     crosses each), a few more open now and then; the rest are ridges of rock, closed or with a gap.
 *  3. Each forest chunk has a node (its middle, nudged); paths join the nodes across the open edges. The ruins sit in
 *     the chunk furthest from the start; most other chunks have a camp beside their node, harder the further from the
 *     start; shrines go in four of them.
 *  4. Each area's mouths go on its edges facing the forest (the furthest-apart pair), with a trail to each from the
 *     node of the forest chunk it faces. */
export function zone(seed: number): Zone {
  if (cached?.seed === seed) return cached.zone;
  let s = seed;
  const r = () => { let v: number; [v, s] = rand(s); return v; };
  const W = CHUNKS.w, H = CHUNKS.h, si = 1 + Math.floor(r() * (W - 2));
  const kinds: DungeonKind[] = ['cave', 'crypt', 'swamp', 'desert', 'snow'];
  let grid: (DungeonKind | 'forest')[][] = [], blocks: Record<string, { i: number; j: number }> = {};
  const forestAdj = (g: typeof grid, i: number, j: number) => {
    // The block's edge segments (each a chunk long) that face forest.
    const out: { i: number; j: number; fi: number; fj: number; dir: Vec }[] = [];
    for (let a = 0; a < 2; a++) {
      for (const [ci, cj, fi, fj, dir] of [[i + a, j, i + a, j - 1, { x: 0, z: 1 }], [i + a, j + 1, i + a, j + 2, { x: 0, z: -1 }], [i, j + a, i - 1, j + a, { x: 1, z: 0 }], [i + 1, j + a, i + 2, j + a, { x: -1, z: 0 }]] as const) {
        if (fi >= 0 && fi < W && fj >= 0 && fj < H && g[fi][fj] === 'forest') out.push({ i: ci, j: cj, fi, fj, dir });
      }
    }
    return out;
  };
  for (let tries = 0; ; tries++) {
    grid = Array.from({ length: W }, () => Array<DungeonKind | 'forest'>(H).fill('forest')); blocks = {};
    let ok = true;
    for (const k of kinds) {
      const spots: { i: number; j: number }[] = [];
      for (let i = 0; i < W - 1; i++) for (let j = 0; j < H - 1; j++) {
        if ([0, 1].some(a => [0, 1].some(b => grid[i + a][j + b] !== 'forest' || (i + a === si && j + b >= H - 2)))) continue;
        spots.push({ i, j });
      }
      if (!spots.length) { ok = false; break; }
      const sp = spots[Math.floor(r() * spots.length)];
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) grid[sp.i + a][sp.j + b] = k;
      blocks[k] = sp;
    }
    if (ok) {
      // The forest must stay in one piece, and each area meet it on two edges.
      const seen = new Set([`${si},${H - 1}`]), todo = [[si, H - 1]];
      while (todo.length) { const [i, j] = todo.pop()!; for (const [dx, dz] of DIRS) { const a = i + dx, b = j + dz; if (a >= 0 && a < W && b >= 0 && b < H && grid[a][b] === 'forest' && !seen.has(`${a},${b}`)) { seen.add(`${a},${b}`); todo.push([a, b]); } } }
      const forest = grid.flat().filter(c => c === 'forest').length;
      ok = seen.size === forest && kinds.every(k => forestAdj(grid, blocks[k].i, blocks[k].j).length >= 2);
    }
    if (ok || tries > 400) break;
  }
  // Where the run starts: the forest's south edge, or just inside one of the areas (then the forest is laid out from the
  // chunk outside that area's way in, which is the start for everything that grows harder further off).
  const startIn = pick(r(), ['forest', ...kinds] as (DungeonKind | 'forest')[]);
  let homeSeg: ReturnType<typeof forestAdj>[number] | null = null;
  if (startIn !== 'forest') { const adj = forestAdj(grid, blocks[startIn].i, blocks[startIn].j); homeSeg = adj[Math.floor(r() * adj.length)]; }
  const hi = homeSeg ? homeSeg.fi : si, hj = homeSeg ? homeSeg.fj : H - 1, isHome = (i: number, j: number) => i === hi && j === hj;
  // The forest's edges: a random spanning tree from the start (open), plus a few more.
  const F: [number, number][] = [];
  for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) if (grid[i][j] === 'forest') F.push([i, j]);
  const isF = (i: number, j: number) => i >= 0 && i < W && j >= 0 && j < H && grid[i][j] === 'forest';
  const ek = (a: number[], b: number[]) => (a[0] * H + a[1] < b[0] * H + b[1] ? `${a}|${b}` : `${b}|${a}`);
  const openE = new Set<string>(), depth = new Map<string, number>([[`${hi},${hj}`, 0]]), parent = new Map<string, string>();
  const frontier: [number[], number[]][] = [];
  const grow = (i: number, j: number) => { for (const [dx, dz] of DIRS) if (isF(i + dx, j + dz) && !depth.has(`${i + dx},${j + dz}`)) frontier.push([[i, j], [i + dx, j + dz]]); };
  grow(hi, hj);
  while (frontier.length) {
    const [a, b] = frontier.splice(Math.floor(r() * frontier.length), 1)[0];
    if (depth.has(`${b}`)) continue;
    depth.set(`${b}`, depth.get(`${a}`)! + 1); parent.set(`${b}`, `${a}`); openE.add(ek(a, b));
    grow(b[0], b[1]);
  }
  const ridges: Zone['ridges'] = [];
  for (const [i, j] of F) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    if (!isF(i + dx, j + dz)) continue;
    const k = ek([i, j], [i + dx, j + dz]);
    if (!openE.has(k) && r() < OPEN_EDGES) openE.add(k);
    if (openE.has(k)) continue;
    const c = chunkAt(i + dx, j + dz); // the border's start: the far chunk's top-left
    ridges.push(dx ? { a: { x: c.x, z: c.z }, b: { x: c.x, z: c.z + CHUNKS.size }, gap: r() < 0.5 } : { a: { x: c.x, z: c.z }, b: { x: c.x + CHUNKS.size, z: c.z }, gap: r() < 0.5 });
  }
  // Nodes, the start, and the paths across open edges.
  const maxDepth = Math.max(...depth.values());
  const far = F.filter(([i, j]) => !isHome(i, j)).sort((a, b) => depth.get(`${b}`)! - depth.get(`${a}`)!)[0];
  const node = new Map<string, Vec>();
  for (const [i, j] of F) {
    const m = chunkMid(i, j), still = (i === far[0] && j === far[1]) || isHome(i, j);
    node.set(`${i},${j}`, still ? m : { x: m.x + (r() - 0.5) * 14, z: m.z + (r() - 0.5) * 14 });
  }
  // The town, in the first chunk (on the forest's south edge, against its north side; or the chunk outside the start
  // area's way in, in its middle): a gate toward each open edge, and one toward the area, which is where you start.
  const borders = new Map<string, Vec>();
  for (const k of [...openE].sort()) {
    const [a, b] = k.split('|').map(x => x.split(',').map(Number));
    borders.set(k, a[0] !== b[0] ? { x: chunkAt(Math.max(a[0], b[0]), 0).x, z: chunkMid(0, a[1]).z + (r() - 0.5) * 16 } : { x: chunkMid(a[0], 0).x + (r() - 0.5) * 16, z: chunkAt(0, Math.max(a[1], b[1])).z });
  }
  const sideTo = (i: number, j: number): Side => (i > hi ? 'e' : i < hi ? 'w' : j > hj ? 's' : 'n');
  const hm = chunkMid(hi, hj), townC = { x: hm.x + CELL / 2, z: hj < H - 1 ? hm.z + CELL / 2 : chunkAt(0, hj).z + 2 + TOWN.deep / 2 }; // (on the south edge: kept north, in sight; its gates on cell middles, across from an area's way in)
  node.set(`${hi},${hj}`, townC);
  const gateSides: { side: Side; toward: Vec }[] = [];
  if (homeSeg) gateSides.push({ side: sideTo(homeSeg.i, homeSeg.j), toward: chunkMid(homeSeg.i, homeSeg.j) });
  const homeEdges = [...borders.keys()].filter(k => k.split('|').includes(`${hi},${hj}`));
  for (const k of homeEdges) {
    const o = k.split('|').find(x => x !== `${hi},${hj}`)!.split(',').map(Number), side = sideTo(o[0], o[1]);
    if (!gateSides.some(g => g.side === side)) gateSides.push({ side, toward: borders.get(k)! });
  }
  // (An area that needs the town's chunk for one of its two ways in gets a gate toward it too.)
  for (const k of kinds) {
    if (k === startIn) continue;
    const adj = forestAdj(grid, blocks[k].i, blocks[k].j), mine = adj.filter(sg => isHome(sg.fi, sg.fj));
    const others = adj.filter(sg => !isHome(sg.fi, sg.fj) && !(sg.fi === far[0] && sg.fj === far[1]));
    if (mine.length && others.length < 2) { const side = sideTo(mine[0].i, mine[0].j); if (!gateSides.some(g => g.side === side)) gateSides.push({ side, toward: chunkMid(mine[0].i, mine[0].j) }); }
  }
  if (!homeSeg) gateSides.sort((a, b) => (a.side === 'n' ? -1 : 0) - (b.side === 'n' ? -1 : 0)); // (on the forest's edge: the north gate first)
  const town = layTown(r, townC, gateSides);
  const start = { ...town.start };
  const gateOn = (side: Side) => town.gates.find(g => g.side === side)!.at;
  const paths: Vec[][] = [];
  for (const k of [...openE].sort()) {
    const [a, b] = k.split('|').map(x => x.split(',').map(Number));
    const na = node.get(`${a}`)!, nb = node.get(`${b}`)!, border = borders.get(k)!;
    // (Out of the town, through its gate.)
    if (isHome(a[0], a[1])) paths.push([na, gateOn(sideTo(b[0], b[1])), border, nb]);
    else if (isHome(b[0], b[1])) paths.push([na, border, gateOn(sideTo(a[0], a[1])), nb]);
    else paths.push([na, border, nb]);
  }
  // The ruins, camps (harder further from the start) and shrines.
  const ruinsAt = node.get(`${far}`)!, ruins = { x: ruinsAt.x, z: ruinsAt.z, r: 17 };
  const tierOf = (i: number, j: number) => Math.min(TIERS.length - 1, Math.floor((depth.get(`${i},${j}`) ?? 0) / Math.max(1, maxDepth) * TIERS.length));
  const camps: CampDef[] = [];
  const pickOf = (list: EnemyType[][]) => [...list[Math.floor(r() * list.length)]];
  const campDir = new Map<string, number>();
  for (const [i, j] of F) {
    if (isHome(i, j) || (i === far[0] && j === far[1])) continue;
    const leaf = ![...openE].some(k => k !== ek([i, j], parent.get(`${i},${j}`)!.split(',').map(Number)) && k.split('|').includes(`${i},${j}`));
    if (r() > 0.8 && !leaf) continue; // (a few chunks with no camp)
    const n = node.get(`${i},${j}`)!, a = r() * Math.PI * 2, off = 9 + r() * 2, t = tierOf(i, j);
    campDir.set(`${i},${j}`, a);
    const m = chunkMid(i, j), keep = (v: number, c: number) => Math.max(c - 12, Math.min(c + 12, v)); // (well inside its chunk)
    camps.push({ id: camps.length + 1, x: keep(n.x + Math.cos(a) * off, m.x), z: keep(n.z + Math.sin(a) * off, m.z), enemies: pickOf(TIERS[t]), tier: t, ...(leaf ? { side: true } : {}) });
  }
  camps.push({ id: camps.length + 1, x: ruins.x, z: ruins.z - 2, enemies: pickOf(TIERS[TIERS.length - 1]), tier: TIERS.length - 1 });
  const shrineKinds: ShrineKind[] = ['power', 'frenzy', 'warding', 'storm'];
  for (let k = shrineKinds.length - 1; k > 0; k--) { const q = Math.floor(r() * (k + 1)); [shrineKinds[k], shrineKinds[q]] = [shrineKinds[q], shrineKinds[k]]; }
  const shrineChunks = F.filter(([i, j]) => !isHome(i, j) && !(i === far[0] && j === far[1]));
  for (let k = shrineChunks.length - 1; k > 0; k--) { const q = Math.floor(r() * (k + 1)); [shrineChunks[k], shrineChunks[q]] = [shrineChunks[q], shrineChunks[k]]; }
  const shrines = shrineChunks.slice(0, 4).map(([i, j], n) => {
    const nd = node.get(`${i},${j}`)!, a = (campDir.get(`${i},${j}`) ?? r() * 6.28) + Math.PI;
    return { id: n + 1, x: nd.x + Math.cos(a) * 6, z: nd.z + Math.sin(a) * 6, kind: shrineKinds[n] };
  });
  // The areas: two mouths each on edges facing the forest (the furthest-apart pair), and a trail to each.
  const dungeons: Cave[] = [], trails: Vec[][] = [];
  for (const k of kinds) {
    const { i, j } = blocks[k], c0 = chunkAt(i, j), box = { cx0: c0.x / CELL, cx1: c0.x / CELL + 19, cz0: c0.z / CELL, cz1: c0.z / CELL + 19 };
    // (Not into the ruins' chunk, whose walls would stand in the way, if there are others; nor the town's, but for the way
    // in it looks onto or one it has a gate for.)
    const hasGate = (sg: { fi: number; fj: number; i: number; j: number }) => isHome(sg.fi, sg.fj) && town.gates.some(g => g.side === sideTo(sg.i, sg.j));
    const all = forestAdj(grid, i, j).filter(sg => !isHome(sg.fi, sg.fj) || hasGate(sg) && (k !== startIn || sg.i === homeSeg!.i && sg.j === homeSeg!.j)), clear = all.filter(sg => !(sg.fi === far[0] && sg.fj === far[1])), segs = clear.length >= 2 ? clear : all;
    let best = [segs[0], segs[1]], bd = -1;
    for (let a = 0; a < segs.length; a++) for (let b = a + 1; b < segs.length; b++) {
      const d = Math.hypot(segs[a].fi - segs[b].fi, segs[a].fj - segs[b].fj);
      if (d > bd) { bd = d; best = [segs[a], segs[b]]; }
    }
    // (The area you start in: its first way in is the one out to the forest's start.)
    if (k === startIn && homeSeg) {
      const h = all.find(sg => sg.i === homeSeg!.i && sg.j === homeSeg!.j && sg.fi === homeSeg!.fi && sg.fj === homeSeg!.fj)!;
      const other = segs.filter(sg => sg !== h).sort((a, b) => Math.hypot(b.fi - h.fi, b.fj - h.fj) - Math.hypot(a.fi - h.fi, a.fj - h.fj))[0] ?? all.find(sg => sg !== h)!;
      best = [h, other];
    }
    // More ways in: other edges facing other forest chunks, not next to one already taken, up to MOUTHS.
    for (const sg of segs) {
      if (best.length >= MOUTHS) break;
      if (best.some(b => b === sg || Math.hypot(b.fi - sg.fi, b.fj - sg.fj) < 1.5)) continue;
      best.push(sg);
    }
    best.sort((a, b) => (depth.get(`${a.fi},${a.fj}`) ?? 0) - (depth.get(`${b.fi},${b.fj}`) ?? 0)); // the entrance nearer the start
    const slots = best.map(sg => {
      const cc = chunkAt(sg.i, sg.j);
      let along = 3 + Math.floor(r() * 4); // a few cells from the chunk's corners
      // (The way in from the town: across from its gate.)
      const home = isHome(sg.fi, sg.fj);
      if (home) { const g = gateOn(sideTo(sg.i, sg.j)); along = Math.max(2, Math.min(7, Math.floor(((sg.dir.x ? g.z - cc.z : g.x - cc.x)) / CELL))); }
      const cx = sg.dir.x === 1 ? box.cx0 : sg.dir.x === -1 ? box.cx1 : cc.x / CELL + along;
      const cz = sg.dir.z === 1 ? box.cz0 : sg.dir.z === -1 ? box.cz1 : cc.z / CELL + along;
      return { cx, cz, dir: sg.dir, from: home ? gateOn(sideTo(sg.i, sg.j)) : node.get(`${sg.fi},${sg.fj}`)!, tier: tierOf(sg.fi, sg.fj) };
    });
    const laid = layCave(r, k, box, slots);
    dungeons.push(laid.cave);
    laid.cave.mouths.forEach((m, n) => {
      const out = { x: m.at.x - m.dir.x * 10, z: m.at.z - m.dir.z * 10 };
      trails.push([slots[n].from, { x: (slots[n].from.x + out.x) / 2 + (r() - 0.5) * 6, z: (slots[n].from.z + out.z) / 2 + (r() - 0.5) * 6 }, out, { x: m.at.x + m.dir.x * 1, z: m.at.z + m.dir.z * 1 }]);
    });
    const list = { cave: MINE_TIERS, crypt: CRYPT_TIERS, swamp: SWAMP_TIERS, desert: DESERT_TIERS, snow: SNOW_TIERS }[k];
    // The area the town looks onto: no camp in the room by its way in from the town.
    const inAt = laid.cave.start;
    const beside = k === startIn ? laid.camps.reduce((a, c) => (Math.hypot(c.x - inAt.x, c.z - inAt.z) < Math.hypot(a.x - inAt.x, a.z - inAt.z) ? c : a)) : null;
    for (const c of laid.camps) {
      if (c === beside) continue;
      const deep = laid.cave.mouths.every(m => Math.hypot(c.x - m.at.x, c.z - m.at.z) > 30) ? 1 : 0;
      const tier = Math.min(list.length - 1, slots[0].tier + deep);
      camps.push({ id: camps.length + 1, ...c, enemies: pickOf(list[tier]), tier });
    }
  }
  // Names: each area, and each separate stretch of forest.
  const nameNext = namer(r);
  for (const d of dungeons) d.name = nameNext(d.kind);
  const woodOf = new Map<string, number>(), woods: { name: string }[] = [];
  for (const [i0, j0] of F) {
    if (isHome(i0, j0) || woodOf.has(`${i0},${j0}`)) continue;
    const n = woods.length; woods.push({ name: nameNext('forest') });
    const q = [[i0, j0]]; woodOf.set(`${i0},${j0}`, n);
    while (q.length) {
      const [i, j] = q.pop()!;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (grid[a]?.[b] !== 'forest' || isHome(a, b) || woodOf.has(`${a},${b}`)) continue;
        woodOf.set(`${a},${b}`, n); q.push([a, b]);
      }
    }
  }
  { // (the town's chunk: with the stretch its main gate opens onto, else its first neighbour's)
    const o = SIDE[town.gates[0].side], near = [[hi + o[0], hj + o[1]], [hi + 1, hj], [hi - 1, hj], [hi, hj + 1], [hi, hj - 1]].find(([a, b]) => woodOf.has(`${a},${b}`));
    woodOf.set(`${hi},${hj}`, near ? woodOf.get(`${near[0]},${near[1]}`)! : woods.push({ name: nameNext('forest') }) - 1);
  }
  const townCells = new Map<string, Prop[]>();
  for (const p of town.pieces) { const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`; townCells.set(key, [...(townCells.get(key) ?? []), p]); }
  const lairs = { forest: { x: ruins.x, z: ruins.z } } as Zone['lairs'];
  for (const d of dungeons) {
    const m = d.mouths[0].at, mid = (q: Cave['rooms'][number]) => ({ x: (q.x + q.w / 2) * CELL, z: (q.z + q.h / 2) * CELL });
    lairs[d.kind] = mid([...d.rooms].sort((a, b) => Math.hypot(mid(b).x - m.x, mid(b).z - m.z) - Math.hypot(mid(a).x - m.x, mid(a).z - m.z))[0]);
  }
  const z: Zone = { start, startIn, town, townCells, woods, woodOf, lairs, paths: [...paths, ...trails], camps, ruins, shrines, dungeons, cave: dungeons[0], chunks: grid, ridges };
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
  if (z.town) d = Math.min(d, Math.hypot(p.x - z.town.x, p.z - z.town.z) - 4.5); // (the town square)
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
// The trees. Where you'd see them (glades and the edge of the woods): the Ultimate Nature Pack's oaks, birches and pines.
// Deep in the woods (two to a cell, so many more of them): the lighter Forest Nature Pack and Medieval Hexagon pines,
// the tallest now and then. (The pack's blob- and box-topped broadleaves looked like placeholders.) TREE_SCALE sizes
// each to the forest.
const NEAR_TREES = [...Array.from({ length: 5 }, (_, k) => `un_oak_${k + 1}`), ...Array.from({ length: 5 }, (_, k) => `un_birch_${k + 1}`), ...Array.from({ length: 5 }, (_, k) => `un_pine_${k + 1}`)];
const TREES = ['f_tree_4_a', 'f_tree_4_b', 'f_tree_4_a', 'f_tree_4_b', 'f_tree_4_c', 'tree_a', 'tree_b', 'tree_b'];
const TREE_SCALE: Record<string, number> = { tree_a: 3.6 / FOREST, tree_b: 3.6 / FOREST, f_tree_4_c: 0.8 };
const tree = (kind: string, k: number) => (kind.startsWith('un_') ? 2 * k : FOREST * k * (TREE_SCALE[kind] ?? 1));
const BARE = ['un_dead_1', 'un_dead_2']; // (dead trees, now and then)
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
  if (dungeonAt(z, { x: x0 + CELL / 2, z: z0 + CELL / 2 })) { const c = caveProps(z, cx, cz, rnd); propCache.set(key, c); return c; }
  // The town (and a strip round its walls): its own pieces only.
  if (inTown(z.town, { x: x0 + CELL / 2, z: z0 + CELL / 2 }, 3)) { const c = z.townCells.get(`${cx},${cz}`) ?? []; propCache.set(key, c); return c; }
  const p = { x: x0 + CELL / 2 + (rnd() - 0.5) * CELL * 0.7, z: z0 + CELL / 2 + (rnd() - 0.5) * CELL * 0.7 };
  const rot = rnd() * Math.PI * 2;
  // The world's edge (not the south, behind the camera) and the areas' walls are ringed with mountains.
  const edge = Math.min(p.z < SOUTH ? Math.min(WORLD.hw - Math.abs(p.x), WORLD.hh - Math.abs(p.z)) : 99, ...z.dungeons.map(d => boxDist(d.box, p) + 1));
  const open = openness(z, p);
  const ruin = Math.hypot(p.x - z.ruins.x, p.z - z.ruins.z);
  const ridge = z.ridges.find(rg => { const d = segDist(p, rg.a, rg.b), l = Math.hypot(rg.b.x - rg.a.x, rg.b.z - rg.a.z), f = Math.hypot(p.x - rg.a.x, p.z - rg.a.z) / l; return d < 2.6 && !(rg.gap && f > 0.38 && f < 0.62); });
  if (edge < 6 && open > 7) {
    // The edge of the world: mountains (not to the south, behind the camera, where they'd block the view, nor where a
    // trail goes through to an area).
    if (rnd() < 0.55) out.push({ kind: 'mountain', x: p.x, z: p.z, rot, scale: 6 + rnd() * 2, r: 5 });
  } else if (ridge && open > 1.5) {
    // A ridge between two forest chunks that aren't joined: a wall of rock (with a gap in the middle, sometimes).
    out.push({ kind: pick(rnd(), ['rock_a', 'rock_b', 'rock_c', 'rock_d', 'rock_e']), x: p.x, z: p.z, rot, scale: PROP_SCALE * (0.75 + rnd() * 0.4), r: 1.7 });
    if (rnd() < 0.5) { const kind = pick(rnd(), TREES); out.push({ kind, x: x0 + rnd() * CELL, z: z0 + rnd() * CELL, rot: rnd() * 6.28, scale: tree(kind, 0.9 + rnd() * 0.3), r: 0.7 }); }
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
    // The forest: open glades near the paths and camps (the odd tree), thickening further off (two trees to a cell deep
    // in), with bushes, rocks and the odd dead tree between.
    const density = open < 3 ? 0.04 : Math.min(0.7, 0.04 + (open - 3) * 0.045);
    const k = rnd();
    if (k < density) {
      const bare = rnd() < 0.07;
      const kind = pick(rnd(), bare ? BARE : open < 10 ? NEAR_TREES : TREES);
      out.push({ kind, x: p.x, z: p.z, rot, scale: tree(kind, 0.9 + rnd() * 0.35), r: 0.7 });
      if (open > 14 && rnd() < 0.6) {
        const q = { x: x0 + rnd() * CELL, z: z0 + rnd() * CELL };
        const k2 = pick(rnd(), TREES); out.push({ kind: k2, x: q.x, z: q.z, rot: rnd() * 6.28, scale: tree(k2, 0.85 + rnd() * 0.35), r: 0.7 });
      }
    } else if (k < density + 0.17) {
      out.push({ kind: pick(rnd(), BUSHES), x: p.x, z: p.z, rot, scale: FOREST * (1.3 + rnd() * 0.8), r: 0 });
    } else if (k < density + 0.23) {
      out.push({ kind: pick(rnd(), ROCKS), x: p.x, z: p.z, rot, scale: FOREST * (0.8 + rnd() * 0.9), r: 0.6 });
    } else if (k < density + 0.25) {
      out.push({ kind: pick(rnd(), ['un_stump', 'un_log']), x: p.x, z: p.z, rot, scale: 2 * (0.9 + rnd() * 0.3), r: 0.5 }); // (a mossy stump or a fallen log)
    }
  }
  // Grass tufts everywhere there's grass (not on the path or in the ruins): five to a cell (cheap: drawn instanced, the
  // light tufts only), two at the path's edge.
  if (edge >= 6 && ruin > z.ruins.r + 2) {
    const tufts = open > 0 ? 5 : 2;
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

/** Whether a solid cell is part of an area's outer wall near one of its mouths (dressed, as the rest of the outside of an
 *  area hides behind the mountains round it). */
function edgeWall(dg: Cave, cx: number, cz: number) {
  const b = dg.box;
  if (dg.open.has(`${cx},${cz}`) || !(cx === b.cx0 || cx === b.cx1 || cz === b.cz0 || cz === b.cz1)) return false;
  return dg.mouths.some(m => Math.max(Math.abs(Math.floor((m.at.x + m.dir.x * 2) / CELL) - cx), Math.abs(Math.floor((m.at.z + m.dir.z * 2) / CELL) - cz)) <= 4);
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
  if (dg.kind === 'snow') return snowProps(dg, cx, cz, rnd);
  const out: Prop[] = [], open = dg.open, has = (i: number, j: number) => open.has(`${i},${j}`);
  if (!has(cx, cz)) {
    let near = false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (has(cx + i, cz + j)) near = true;
    if (!near && !edgeWall(dg, cx, cz)) return out;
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
  if (!has(cx, cz)) {
    // Its outer wall either side of a gate: stone walls along the edge.
    if (edgeWall(dg, cx, cz)) for (const [dx, dz, rot] of [[0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, 0]] as const) {
      if (cellInBox(dg.box, cx + dx, cz + dz)) continue;
      out.push({ kind: 'wall', x: x0 + CELL / 2 + dx * CELL / 2, z: z0 + CELL / 2 + dz * CELL / 2, rot, scale: CRYPT_WALL, r: 0, sy: dz === 1 ? 0.35 : dx ? 0.5 : 0.8 });
    }
    return out;
  }
  out.push({ kind: 'floor_tile', x: x0 + CELL / 2, z: z0 + CELL / 2, rot: 0, scale: 1, r: 0 });
  // Walls on each side that borders rock: full walls north, east and west; broken (low) ones south, towards the camera.
  for (const [dx, dz, rot] of [[0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, 0]] as const) {
    if (has(cx + dx, cz + dz) || !cellInBox(dg.box, cx + dx, cz + dz)) continue; // (no wall across a passage's mouth)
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
    if (!near && !edgeWall(dg, cx, cz)) return out;
    const camSide = has(cx, cz - 1) || has(cx - 1, cz - 1) || has(cx + 1, cz - 1), beside = has(cx - 1, cz) || has(cx + 1, cz);
    for (let k = 0; k < 3; k++) {
      const kind = camSide ? pick(rnd(), ['sw_bush_3', 'sw_bush_4', 'sw_reed_4', 'sw_reed_3'])
        : beside ? pick(rnd(), ['sw_bush_4', 'sw_bamboo_3', 'sw_bush_4', 'sw_palm_3'])
        : pick(rnd(), ['sw_palm_4', 'sw_bamboo_4', 'un_willow_1', 'un_willow_2', 'un_willow_4', 'sw_bush_4', 'un_willow_dead']);
      out.push({ kind, ...at(), rot: rnd() * 6.28, scale: (SWAMP_SCALE[kind] ?? 2.1) * (camSide ? 0.75 : 0.9 + rnd() * 0.3), r: 0 }); // (willows: 2.1)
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
    if (!near && !edgeWall(dg, cx, cz)) return out;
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
  if (k < 0.34) { const kind = pick(rnd(), ['ds_grass_2', 'ds_grass_3', 'ds_grass_4']); put(kind, DESERT_SCALE[kind]); }
  else if (k < 0.3) { const kind = pick(rnd(), ['ds_cactus_1', 'ds_cactus_2', 'ds_cactus_5']); put(kind, DESERT_SCALE[kind], 0.8); }
  else if (k < 0.37) put(pick(rnd(), ['hw_bone_a', 'hw_bone_b', 'hw_ribcage', 'hw_skull']), HW);
  else if (k < 0.45) put(pick(rnd(), PEBBLES), FOREST * 1.6);
  else if (k < 0.5) put(pick(rnd(), ['mk_crate', 'mk_barrel', 'mk_weaponstand', 'mk_crate']), MK); // (the bandits' stores)
  for (const t of dg.torches) if (Math.floor(t.x / CELL) === cx && Math.floor(t.z / CELL) === cz) out.push({ kind: 'torch', x: t.x, z: t.z, rot: 0, scale: 1, r: 0 });
  return out;
}

/** The snowfields' scenery for one cell: snowbound pines, birches and snowy rocks for walls (low rocks and bushes on the
 *  side facing the camera, rocks and smaller trees at the sides, tall pines to the north); on the open snow, the odd
 *  bush, rock, stump, fallen log or dead tree, and the raiders' stores; torches where the cave has them. */
function snowProps(dg: Cave, cx: number, cz: number, rnd: () => number): Prop[] {
  const out: Prop[] = [], has = (i: number, j: number) => dg.open.has(`${i},${j}`);
  const x0 = cx * CELL, z0 = cz * CELL, at = (m = 0.5) => ({ x: x0 + m + rnd() * (CELL - 2 * m), z: z0 + m + rnd() * (CELL - 2 * m) });
  const put = (kind: string, scale: number, m?: number) => out.push({ kind, ...at(m), rot: rnd() * 6.28, scale, r: 0 });
  const ROCK = ['sn_rock_1', 'sn_rock_2', 'sn_rock_3', 'sn_rock_4'], PINE = ['sn_pine_1', 'sn_pine_2', 'sn_pine_3', 'sn_pine_4', 'sn_pine_5'];
  if (!has(cx, cz)) {
    const near = [-1, 0, 1].some(i => [-1, 0, 1].some(j => has(cx + i, cz + j)));
    if (!near && !edgeWall(dg, cx, cz)) return out;
    const camSide = has(cx, cz - 1) || has(cx - 1, cz - 1) || has(cx + 1, cz - 1), beside = has(cx - 1, cz) || has(cx + 1, cz);
    for (let k = 0; k < 3; k++) {
      const w = rnd();
      if (camSide) { if (w < 0.55) put(pick(rnd(), ROCK), 1.6 + rnd() * 0.8); else put(pick(rnd(), ['sn_bush_1', 'sn_bush_2']), 1.2 + rnd() * 0.4); }
      else if (beside) { if (w < 0.5) put(pick(rnd(), ROCK), 2.6 + rnd() * 1.2); else put(pick(rnd(), [...PINE, 'sn_birch_1', 'sn_birch_2']), 1.3 + rnd() * 0.3); }
      else if (w < 0.3) put(pick(rnd(), ROCK), 3.5 + rnd() * 2);
      else put(pick(rnd(), [...PINE, ...PINE, 'sn_oak_1', 'sn_oak_3']), 1.8 + rnd() * 0.5);
    }
    return out;
  }
  const k = rnd();
  if (k < 0.12) put(pick(rnd(), ['sn_bush_1', 'sn_bush_2']), 1.1 + rnd() * 0.3);
  else if (k < 0.22) put(pick(rnd(), ROCK), 0.9 + rnd() * 0.7);
  else if (k < 0.27) put(pick(rnd(), ['sn_stump', 'sn_log']), 1.8, 0.8);
  else if (k < 0.3) put(pick(rnd(), ['sn_dead_1', 'sn_dead_3']), 1.7, 0.8);
  else if (k < 0.35) put(pick(rnd(), ['mk_crate', 'mk_barrel', 'mk_weaponstand', 'mk_chest']), MK); // (the raiders' stores)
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
  const c = z.dungeons.find(g => g.kind === 'crypt')!, { at: m, dir } = c.mouths[0], dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
  if (d > GRAVEYARD + 1.5 || d < 3.5 || dungeonAt(z, p)) return [];
  const out1 = -(dx * dir.x + dz * dir.z), across = Math.abs(dx * dir.z - dz * dir.x); // (how far out from the gate, and to the side)
  if (across < 2.6 && out1 > 0) return []; // the way in, along the trail from the forest
  if (d < 7 && out1 > 0) return []; // and clear in front of the gate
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
  const z = zone(seed), dg = dungeonAt(z, v);
  if (dg) {
    const open = dg.open, cx = Math.floor(v.x / CELL), cz = Math.floor(v.z / CELL);
    if (!open.has(`${cx},${cz}`)) {
      // In the rock (walked into an area's wall from outside, knocked into it, or stepped off a passage): to the
      // nearest open ground next to it if that's close, or back out of the area.
      const b = dg.box, outs = [v.x - b.cx0 * CELL, (b.cx1 + 1) * CELL - v.x, v.z - b.cz0 * CELL, (b.cz1 + 1) * CELL - v.z];
      let bd = Math.max(1.6, Math.min(...outs) + 0.05), best: Vec | null = null; // (open ground up to 1.6 m away wins: a passage's mouth is forgiving)
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (open.has(`${cx + i},${cz + j}`)) {
        const c = { x: Math.max((cx + i) * CELL + r, Math.min((cx + i + 1) * CELL - r, v.x)), z: Math.max((cz + j) * CELL + r, Math.min((cz + j + 1) * CELL - r, v.z)) };
        const d = Math.hypot(c.x - v.x, c.z - v.z);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) { v.x = best.x; v.z = best.z; }
      else {
        const k = outs.indexOf(Math.min(...outs));
        if (k === 0) v.x = b.cx0 * CELL - 0.05; else if (k === 1) v.x = (b.cx1 + 1) * CELL + 0.05; else if (k === 2) v.z = b.cz0 * CELL - 0.05; else v.z = (b.cz1 + 1) * CELL + 0.05;
        return;
      }
    }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (open.has(`${cx + i},${cz + j}`) || !cellInBox(dg.box, cx + i, cz + j)) continue; // (outside the box: the forest, past a passage's mouth)
      // Push out of this solid cell (a square).
      const x0 = (cx + i) * CELL, z0 = (cz + j) * CELL;
      const nx = Math.max(x0, Math.min(x0 + CELL, v.x)), nz = Math.max(z0, Math.min(z0 + CELL, v.z));
      const dx = v.x - nx, dz = v.z - nz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-6) { v.x = nx + dx / d * r; v.z = nz + dz / d * r; }
    }
    return;
  }
  for (const o of obstaclesNear(seed, v.x, v.z)) {
    const dx = v.x - o.x, dz = v.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
    if (d < min && d > 1e-6) { v.x = o.x + dx / d * min; v.z = o.z + dz / d * min; }
  }
  // The world's edge holds you in, 4 m short of it (and in the south, short of where the camera would see past it).
  v.x = Math.max(-(WORLD.hw - 4), Math.min(WORLD.hw - 4, v.x));
  v.z = Math.max(-(WORLD.hh - 4), Math.min(SOUTH, v.z));
}
