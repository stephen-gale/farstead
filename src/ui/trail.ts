// The swoosh behind a swing: a ribbon traced by the sword blade over the last ~0.14 s, glowing warm white at the edge
// with a faint ember-orange fringe. Subtle for basic attacks, hotter for Overpower; Heroic Strike's burns red and
// Cleave's green, and hang a little longer, so it's clear which swing it was.
import * as THREE from 'three';

const MAX = 40; // samples kept
const LIFE = 0.14; // seconds a point of the ribbon lasts

interface Sample { base: THREE.Vector3; tip: THREE.Vector3; age: number }

export class SwordTrail {
  readonly mesh: THREE.Mesh;
  private samples: Sample[] = [];
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAX * 2 * 3);
  private uv = new Float32Array(MAX * 2 * 2);
  private mat: THREE.ShaderMaterial;
  private baseLocal = new THREE.Vector3();
  private tipLocal = new THREE.Vector3();
  private life = LIFE;

  constructor(private blade: THREE.Object3D) {
    // Find the blade's long axis in its own space. The crossguard is the widest point along it; the tip is the end
    // furthest from the guard (the model files centre each mesh, so the grip isn't at the origin).
    const pts: THREE.Vector3[] = [];
    blade.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) pts.push(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i))); });
    const box = new THREE.Box3().setFromPoints(pts), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const ax = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
    const across = (v: THREE.Vector3) => { const d = v.clone().sub(mid); d[ax] = 0; return d.length(); };
    const guard = pts.reduce((b, v) => across(v) > across(b) ? v : b)[ax];
    const tipEnd = box.max[ax] - guard > guard - box.min[ax] ? box.max[ax] : box.min[ax];
    this.tipLocal.copy(mid); this.tipLocal[ax] = guard + (tipEnd - guard) * 1.12; // a little past the tip, so the sweep reads at a distance
    this.baseLocal.copy(mid); this.baseLocal[ax] = guard + (tipEnd - guard) * 0.3;
    const idx: number[] = [];
    for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { heat: { value: 0 }, tint: { value: new THREE.Color() }, tintAmt: { value: 0 } },
      vertexShader: `#include <common>
varying vec2 vUv; void main() { vUv = uv; vec3 transformed = position;
#include <project_vertex>
}`, // (the standard chunk, so the hills lift it as they do the blade: terrain.ts)
      // u = age along the ribbon (0 newest), v = across the blade (1 at the tip).
      fragmentShader: `uniform float heat; uniform vec3 tint; uniform float tintAmt; varying vec2 vUv;
        void main() {
          float fade = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.6);
          float edge = smoothstep(0.0, 1.0, vUv.y);
          vec3 core = vec3(1.0, 0.96, 0.82);
          vec3 ember = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.35, 0.05), heat);
          vec3 col = mix(ember, core, edge * (1.0 - vUv.x * 0.7));
          col = mix(col, tint * (0.75 + 0.5 * edge), tintAmt);
          float a = fade * (0.3 + 0.7 * edge) * (0.9 + 0.1 * heat) * (1.0 + 0.6 * tintAmt);
          gl_FragColor = vec4(col * a, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  /** Call every frame. `on` while the sword is mid-swing; `heat` 0 for Strike, 1 for Overpower. */
  update(dt: number, on: boolean, heat: number, tint: number | null = null) {
    if (on) {
      this.mat.uniforms.tintAmt.value = tint === null ? 0 : 1;
      if (tint !== null) this.mat.uniforms.tint.value.setHex(tint);
      this.life = tint === null ? LIFE : LIFE * 2.2;
    }
    for (const s of this.samples) s.age += dt;
    this.samples = this.samples.filter(s => s.age < this.life);
    if (on) {
      this.blade.updateWorldMatrix(true, false);
      const base = this.baseLocal.clone().applyMatrix4(this.blade.matrixWorld);
      const tip = this.tipLocal.clone().applyMatrix4(this.blade.matrixWorld);
      const last = this.samples[0];
      // Fill fast sweeps in with a few in-between points so the ribbon stays smooth.
      if (last) {
        const steps = Math.min(4, Math.floor(tip.distanceTo(last.tip) / 0.18));
        for (let k = 1; k <= steps; k++) {
          const t = k / (steps + 1);
          this.samples.unshift({ base: last.base.clone().lerp(base, t), tip: last.tip.clone().lerp(tip, t), age: last.age * (1 - t) });
        }
      }
      this.samples.unshift({ base, tip, age: 0 });
      if (this.samples.length > MAX) this.samples.length = MAX;
      this.mat.uniforms.heat.value = heat;
    }
    const n = this.samples.length;
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    for (let i = 0; i < MAX; i++) {
      const s = this.samples[Math.min(i, n - 1)];
      this.pos.set([s.base.x, s.base.y, s.base.z, s.tip.x, s.tip.y, s.tip.z], i * 6);
      const u = Math.min(1, s.age / this.life);
      this.uv.set([u, 0, u, 1], i * 4);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.uv.needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
  }
}
