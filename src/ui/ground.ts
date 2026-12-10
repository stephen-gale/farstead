// The ground's surface up close: painted tiles (grass blades, soil with pebbles, sand, snow, mud, stone), drawn once
// on canvases and repeated over the world in the shader, two sizes mixed and turned so the repeat doesn't show, with
// a soft noise to break up where grass meets soil. The world's own low-resolution map (world.ts) still says where
// each goes and tints it, so paths, clearings and the ruins keep their look from afar.
import * as THREE from 'three';
import { baked } from './bake';

type Paint = (g: CanvasRenderingContext2D, S: number, r: () => number) => void;

/** A tile S px square that repeats seamlessly: everything is drawn again shifted by a tile each way. */
function tile(S: number, seed: number, base: string, paint: Paint): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const wrap = (draw: (dx: number, dy: number) => void) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) draw(dx, dy); };
  const proxy = new Proxy(g, {
    get(t, k) {
      const v = (t as unknown as Record<string | symbol, unknown>)[k];
      if (typeof v !== 'function') return v;
      // Shapes are drawn nine times (wrapped); state calls pass straight through.
      if (k === 'fillRect' || k === 'fill' || k === 'stroke') return (...a: unknown[]) => {
        if (k === 'fillRect') { const [x, y, w, h] = a as number[]; wrap((dx, dy) => t.fillRect(x + dx, y + dy, w, h)); return; }
        const m = t.getTransform(); wrap((dx, dy) => { t.setTransform(m.a, m.b, m.c, m.d, m.e + dx, m.f + dy); (t[k as 'fill'])(); }); t.setTransform(m);
      };
      return (v as (...a: unknown[]) => unknown).bind(t);
    },
    set(t, k, v) { (t as unknown as Record<string | symbol, unknown>)[k] = v; return true; },
  });
  paint(proxy, S, r);
  const tex = baked(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

const rgb = (a: number[]) => `rgb(${a.map(v => Math.max(0, Math.min(255, v | 0))).join(',')})`;
const blob = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };

/** Grass: a mottled green under a thick layer of short blades leaning every way, a few clover leaves and tiny flowers. */
const grass: Paint = (g, S, r) => {
  for (let k = 0; k < 70; k++) { g.fillStyle = rgb([70 + r() * 20, 100 + r() * 26, 46 + r() * 14]); g.globalAlpha = 0.35; blob(g, r() * S, r() * S, 8 + r() * 20, 6 + r() * 16, r() * 3); }
  g.globalAlpha = 1; g.lineCap = 'round';
  for (let k = 0; k < 2600; k++) {
    const x = r() * S, y = r() * S, len = 3 + r() * 6, a = -Math.PI / 2 + (r() - 0.5) * 1.6, v = r();
    g.strokeStyle = v < 0.25 ? rgb([44 + r() * 12, 70 + r() * 16, 34]) : v < 0.85 ? rgb([78 + r() * 26, 112 + r() * 30, 50 + r() * 16]) : rgb([104 + r() * 20, 132 + r() * 16, 60]);
    g.lineWidth = 0.8 + r() * 0.9;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 2, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (let k = 0; k < 14; k++) { // clover
    const x = r() * S, y = r() * S; g.fillStyle = rgb([60, 108 + r() * 20, 44]);
    for (let l = 0; l < 3; l++) blob(g, x + Math.cos(l * 2.1) * 1.6, y + Math.sin(l * 2.1) * 1.6, 1.5, 1.5);
  }
  for (let k = 0; k < 10; k++) { g.fillStyle = r() < 0.5 ? '#e8e2c8' : '#d8c060'; blob(g, r() * S, r() * S, 1, 1); }
};

/** Soil: packed earth in patches of brown, small stones with a lit top and a shadow, a few cracks and twigs. */
const soil: Paint = (g, S, r) => {
  for (let k = 0; k < 900; k++) { const v = r(); g.fillStyle = rgb([104 + v * 34, 84 + v * 26, 60 + v * 18]); g.globalAlpha = 0.22; blob(g, r() * S, r() * S, 1.5 + r() * 3, 1 + r() * 2.5, r() * 3); }
  g.globalAlpha = 1;
  for (let k = 0; k < 1400; k++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(60,44,30,.35)' : 'rgba(190,160,120,.25)'; g.fillRect(r() * S, r() * S, 1, 1); }
  g.strokeStyle = 'rgba(62,46,32,.45)'; g.lineWidth = 0.8;
  for (let k = 0; k < 10; k++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 14; y += (r() - 0.5) * 14; g.lineTo(x, y); } g.stroke(); }
  for (let k = 0; k < 40; k++) {
    const x = r() * S, y = r() * S, w = 1.2 + r() * 3, h = w * (0.6 + r() * 0.3), rot = r() * 3, v = 96 + r() * 40;
    g.fillStyle = 'rgba(40,30,22,.5)'; blob(g, x + 0.8, y + 0.9, w, h, rot);
    g.fillStyle = rgb([v, v * 0.95, v * 0.88]); blob(g, x, y, w, h, rot);
    g.fillStyle = 'rgba(255,250,235,.18)'; blob(g, x - w * 0.25, y - h * 0.3, w * 0.45, h * 0.35, rot);
  }
  g.strokeStyle = 'rgba(70,50,30,.8)'; g.lineWidth = 1;
  for (let k = 0; k < 5; k++) { const x = r() * S, y = r() * S, a = r() * 6.28, l = 5 + r() * 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
};

/** Soft noise (grey), for breaking up edges and big patches of light and dark. */
const noise: Paint = (g, S, r) => {
  g.filter = 'blur(6px)';
  for (let k = 0; k < 160; k++) { const v = r() * 255; g.fillStyle = rgb([v, v, v]); g.globalAlpha = 0.5; blob(g, r() * S, r() * S, 8 + r() * 22, 8 + r() * 22); }
  g.globalAlpha = 1; g.filter = 'none';
};

let tiles: { grass: THREE.Texture; soil: THREE.Texture; noise: THREE.Texture } | null = null;
const theTiles = () => tiles ??= { grass: tile(256, 7, '#5a7a3a', grass), soil: tile(256, 13, '#7a6044', soil), noise: tile(128, 29, '#808080', noise) };

/** Turn the forest's ground material into the painted one. Its map's colour is the tint; its alpha, how much is soil
 * (1) rather than grass (0). The ground mesh sits at the world's origin, so its own x, z are the world's. */
export function paintGround(mat: THREE.MeshStandardMaterial) {
  const t = theTiles();
  mat.onBeforeCompile = sh => {
    sh.uniforms.tGrass = { value: t.grass }; sh.uniforms.tSoil = { value: t.soil }; sh.uniforms.tNoise = { value: t.noise };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz; vUp = normal.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
uniform sampler2D tGrass, tSoil, tNoise; varying vec2 vGround; varying float vUp;
// Two sizes of the same tile, the second turned, mixed by the noise, so no repeat shows.
vec3 twice(sampler2D t, vec2 p, float n) {
  vec3 a = texture2D(t, p / 3.2).rgb, b = texture2D(t, mat2(0.8, -0.6, 0.6, 0.8) * p / 5.3 + 0.37).rgb;
  return mix(a, b, smoothstep(0.35, 0.65, n));
}`)
      .replace('#include <map_fragment>', `
vec4 macro = texture2D(map, vMapUv);
float n = texture2D(tNoise, vGround / 17.0).r, big = texture2D(tNoise, vGround / 71.0 + 0.5).r;
// How much soil: the map's say, its edge broken up by the noise, and more on steep slopes.
float soilAmt = clamp(macro.a + (n - 0.5) * 0.7 + (1.0 - vUp) * 5.0, 0.0, 1.0);
soilAmt = smoothstep(0.38, 0.62, soilAmt);
vec3 gr = twice(tGrass, vGround, n) * vec3(0.84, 0.86, 0.9), so = twice(tSoil, vGround, 1.0 - n);
// Tint by the map against the plain grass and soil it was made from, so the ruins' grey and every world's shades stay.
vec3 plain = mix(vec3(0.069, 0.136, 0.034), vec3(0.195, 0.120, 0.061), macro.a);
vec3 tint = clamp(macro.rgb / plain, 0.6, 1.6);
diffuseColor.rgb *= mix(gr, so, soilAmt) * mix(vec3(1.0), tint, 0.7) * (0.88 + big * 0.24);
`);
  };
  mat.customProgramCacheKey = () => 'ground';
}

/** A finer grain for the areas' floors (their own map keeps its colour): the noise at two sizes and the soil's specks
 * and stones, greyed, so sand, snow, mud and stone all get texture without changing colour. */
export function grainFloor(mat: THREE.MeshStandardMaterial, kind: string) {
  const t = theTiles();
  const amt = kind === 'snow' ? 0.35 : kind === 'desert' ? 0.6 : 0.9;
  mat.onBeforeCompile = sh => {
    sh.uniforms.tSoil = { value: t.soil }; sh.uniforms.tNoise = { value: t.noise };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D tSoil, tNoise; varying vec2 vFloor;')
      .replace('#include <map_fragment>', `#include <map_fragment>
vec3 s = texture2D(tSoil, vFloor / 3.6).rgb; float g = dot(s, vec3(0.333)) / 0.13;
float n = texture2D(tNoise, vFloor / 13.0).r, big = texture2D(tNoise, vFloor / 53.0 + 0.3).r;
diffuseColor.rgb *= mix(1.0, clamp(g, 0.5, 1.5), ${amt.toFixed(2)}) * (0.86 + n * 0.14 + big * 0.14);
`);
  };
  mat.customProgramCacheKey = () => `floor-${kind}`;
}
