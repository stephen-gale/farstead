// Rolling ground: gentle hills and hollows over the forest, so the world isn't one flat plane. It's only for show: the
// game's rules stay on the flat (the engine is 2D), and the drawing lifts everything (the ground, scenery, characters,
// effects, health bars) by the height under it, in the vertex shader. The town and the areas stay flat (their floors,
// walls and water are built level), the hills easing down to them over 12 m.
//
// The same height comes from `heightAt` (for the camera and anything placed on screen from a world position) and from
// the GLSL below, written out for each world with its numbers baked in; only the game's own renderer uses it (the
// portrait and the character screen's figure have renderers of their own, and stay level).
import * as THREE from 'three';
import { CELL, type Zone } from '../engine/world';
import { TOWN } from '../engine/town';

/** How high the hills go (m), how quickly they ease down to the flat places (m). */
const HILLS = { height: 3.6, fade: 12 };

interface Terrain { key: string; phase: number[]; boxes: [number, number, number, number][] }
let T: Terrain | null = null;
let main: THREE.WebGLRenderer | null = null;

/** The height (m) at a point. */
export function heightAt(x: number, z: number): number {
  if (!T) return 0;
  const p = T.phase;
  const h = 0.5 * Math.sin(x * 0.09 + p[0]) * Math.sin(z * 0.08 + p[1]) + 0.2 * Math.sin((x * 0.6 + z * 0.8) * 0.06 + p[2])
    + 0.35 * Math.sin((x * -0.8 + z * 0.5) * 0.17 + p[3]) + 0.2 * Math.sin((x * 0.3 - z * 0.9) * 0.26 + p[0] + p[2]) + 0.3;
  let m = 1;
  for (const [x0, z0, x1, z1] of T.boxes) {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), d = Math.hypot(dx, dz);
    const u = Math.min(1, d / HILLS.fade); m = Math.min(m, u * u * (3 - 2 * u));
  }
  return HILLS.height * h * m;
}

const glsl = (t: Terrain) => {
  const f = (v: number) => v.toFixed(4);
  return `
float terrainH(vec2 q) {
  float h = 0.5 * sin(q.x * 0.09 + ${f(t.phase[0])}) * sin(q.y * 0.08 + ${f(t.phase[1])}) + 0.2 * sin((q.x * 0.6 + q.y * 0.8) * 0.06 + ${f(t.phase[2])})
    + 0.35 * sin((q.x * -0.8 + q.y * 0.5) * 0.17 + ${f(t.phase[3])}) + 0.2 * sin((q.x * 0.3 - q.y * 0.9) * 0.26 + ${f(t.phase[0] + t.phase[2])}) + 0.3;
  float m = 1.0;
${t.boxes.map(([x0, z0, x1, z1]) => `  { vec2 d = max(max(vec2(${f(x0)}, ${f(z0)}) - q, q - vec2(${f(x1)}, ${f(z1)})), 0.0); m = min(m, smoothstep(0.0, ${f(HILLS.fade)}, length(d))); }`).join('\n')}
  return ${f(HILLS.height)} * h * m;
}
`;
};

/** Lay the hills for a world (once per world; the game's renderer only). */
export function setTerrain(renderer: THREE.WebGLRenderer, seed: number, z: Zone) {
  main = renderer;
  let s = (seed * 2654435761) >>> 0;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const boxes: Terrain['boxes'] = [[z.town.x - TOWN.wide / 2 - 3, z.town.z - TOWN.deep / 2 - 3, z.town.x + TOWN.wide / 2 + 3, z.town.z + TOWN.deep / 2 + 3]];
  for (const d of z.dungeons) boxes.push([d.box.cx0 * CELL - 1, d.box.cz0 * CELL - 1, (d.box.cx1 + 1) * CELL + 1, (d.box.cz1 + 1) * CELL + 1]);
  T = { key: `t${seed}`, phase: [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28], boxes };
  // (Every shader built with the last world's hills again, including the cached models' shared materials that aren't in
  // the scene just now: left alone, the next run's scenery and mobs stood on the old hills, floating or sunk.)
  for (const m of lifted) m.needsUpdate = true;
}
/** Every material whose shader has the hills in it. */
const lifted = new Set<THREE.Material>();

// Every material's shader, when the game's renderer compiles it: everything lifted by the ground's height under it
// (meshes, instanced scenery, skinned figures, shadows, and sprites by their middle).
const proto = THREE.Material.prototype as THREE.Material & { onBeforeCompile: (s: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => void };
const baseKey = proto.customProgramCacheKey;
proto.customProgramCacheKey = function (this: THREE.Material) { return baseKey.call(this) + (T?.key ?? ''); };
proto.onBeforeCompile = function (this: THREE.Material, sh, renderer) { if (renderer === main) lifted.add(this); lift(sh, renderer); };
/** Put the hills into a shader (materials with an onBeforeCompile of their own call this too). */
export function lift(sh: { vertexShader: string }, renderer: THREE.WebGLRenderer) {
  if (!T || renderer !== main) return;
  let v = sh.vertexShader;
  if (v.includes('terrainH')) return;
  v = v.replace('#include <common>', `#include <common>\n#define TERRAIN 1\n${glsl(T)}`)
    .replace('#include <project_vertex>', `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 tWorld = modelMatrix * mvPosition; tWorld.y += terrainH(tWorld.xz);
mvPosition = viewMatrix * tWorld;
gl_Position = projectionMatrix * mvPosition;`)
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n  worldPosition.y += terrainH(worldPosition.xz);\n#endif')
    .replace('vec4 mvPosition = modelViewMatrix[ 3 ];', 'vec4 sWorld = modelMatrix[ 3 ]; sWorld.y += terrainH(sWorld.xz); vec4 mvPosition = viewMatrix * sWorld;');
  sh.vertexShader = v;
}
