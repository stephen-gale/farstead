// Screen effects: sparks, slash arcs, ground rings, floating damage numbers and camera shake.
import * as THREE from 'three';
import { heightAt } from './terrain';

interface Spark { pos: THREE.Vector3; vel: THREE.Vector3; life: number; max: number; colour: THREE.Color; float?: boolean }
interface Fade { mesh: THREE.Mesh; life: number; max: number; grow: number; opacity: number; spin?: number; key: string; keepGeo: boolean }

/** Most sparks alive at once (all drawn in one go). */
const MAX_SPARKS = 320;

// Speed: nothing here is made and thrown away per effect. Sparks are one instanced mesh (one draw call however many),
// and every material goes back to a pool when its effect ends instead of being disposed: once the last material
// using a shader is disposed, three.js deletes the shader, and the next effect has to compile it again mid-fight
// (the stutter on every Thunderclap). Ring and slash shapes are made once per size and kept.
export class Fx {
  private sparks: Spark[] = [];
  private fades: Fade[] = [];
  private sparkMesh: THREE.InstancedMesh;
  private pool = new Map<string, THREE.Material[]>();
  private geos = new Map<string, THREE.BufferGeometry>();
  private trauma = 0;
  shake = new THREE.Vector3();
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v3 = new THREE.Vector3(); private s3 = new THREE.Vector3(); private c3 = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0); private zero = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private layer: HTMLElement) {
    this.sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }), MAX_SPARKS);
    this.sparkMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 3), 3);
    this.sparkMesh.count = 0; this.sparkMesh.frustumCulled = false;
    this.scene.add(this.sparkMesh);
  }

  /** Compile the effects' shaders up front (while loading), so the first hit or Thunderclap doesn't stall to do it. */
  warm(renderer: THREE.WebGLRenderer) {
    const tmp = [THREE.FrontSide, THREE.DoubleSide].map(side => { const { m, key } = this.basic(0xffffff, 0, side); const mesh = new THREE.Mesh(this.geo('warm', () => new THREE.PlaneGeometry(0.01, 0.01)), m); mesh.position.y = -50; this.scene.add(mesh); return { mesh, m, key }; });
    renderer.compile(this.scene, this.camera);
    for (const { mesh, m, key } of tmp) { this.scene.remove(mesh); this.done(key, m); }
  }

  /** A material from the pool (or a new one), for an effect; `done` puts it back. */
  private mat<M extends THREE.Material>(key: string, make: () => M): M {
    const free = this.pool.get(key);
    return (free?.pop() as M | undefined) ?? make();
  }
  private done(key: string, m: THREE.Material) { (this.pool.get(key) ?? this.pool.set(key, []).get(key)!).push(m); }
  private basic(colour: number, opacity: number, side: THREE.Side = THREE.FrontSide) {
    const key = `basic${side}`;
    const m = this.mat(key, () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side }));
    m.color.setHex(colour); m.opacity = opacity;
    return { m, key };
  }
  private geo(key: string, make: () => THREE.BufferGeometry) { let g = this.geos.get(key); if (!g) this.geos.set(key, g = make()); return g; }

  /** One spark, flying off from `pos` at `vel` (drawn with all the others). */
  private spark(pos: THREE.Vector3, vel: THREE.Vector3, life: number, max: number, colour: number, float = false) {
    if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
    this.sparks.push({ pos: pos.clone(), vel, life, max, colour: new THREE.Color(colour), float });
  }

  /** A burst of sparks flying away from a hit. */
  sparksAt(pos: THREE.Vector3, dir: THREE.Vector3, count: number, colour = 0xfff0b0) {
    for (let k = 0; k < count; k++) {
      const v = new THREE.Vector3(dir.x + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 1.2, dir.z + (Math.random() - 0.5) * 1.6).normalize().multiplyScalar(4 + Math.random() * 5);
      const life = 0.18 + Math.random() * 0.18;
      this.spark(pos, v, life, life, colour);
    }
  }

  /** The sword's sweep: a bright crescent in front of the warrior. */
  slash(pos: THREE.Vector3, facing: number, arc: number, radius: number, colour = 0xffffff, tilt = 0) {
    const geo = this.geo(`slash${radius.toFixed(2)}|${arc.toFixed(2)}`, () => {
      const g = new THREE.RingGeometry(radius * 0.55, radius, 24, 1, -arc / 2, arc);
      // RingGeometry lies in XY with angle 0 along +X: lay it flat, point its middle along +Z, then turn it to `facing`.
      g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2);
      return g;
    });
    const { m: mat, key } = this.basic(colour, 0.75, THREE.DoubleSide);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 0.9, pos.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = facing;
    mesh.rotation.z = tilt;
    this.scene.add(mesh);
    this.fades.push({ mesh, life: 0.16, max: 0.16, grow: 0.15, opacity: 0.75, key, keepGeo: true });
  }

  /** A flat ring that grows and fades (impacts, parries, charges). */
  ring(pos: THREE.Vector3, radius: number, colour: number, life = 0.35, width = 0.12, opacity = 0.9) {
    const { m: mat, key } = this.basic(colour, opacity);
    const mesh = new THREE.Mesh(this.geo(`ring${radius.toFixed(2)}|${width.toFixed(2)}`, () => new THREE.RingGeometry(radius - width, radius, 40)), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.05, pos.z);
    this.scene.add(mesh);
    this.fades.push({ mesh, life, max: life, grow: 1.4, opacity, key, keepGeo: true });
  }

  /** A floating number (or word) over a point in the world. */
  text(pos: THREE.Vector3, label: string, cls: string) {
    const v = pos.clone(); v.y += 1.9 + heightAt(v.x, v.z); // (on the hills: terrain.ts)
    v.project(this.camera);
    const el = document.createElement('div');
    el.className = `pop ${cls}`;
    el.textContent = label;
    el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 40}px`);
    this.layer.appendChild(el);
    el.addEventListener('animationend', () => el.remove()); setTimeout(() => el.remove(), 3200); // (each lasts as long as its animation)
  }

  /** The level-up "ding": a golden pillar of light round the warrior, a burst ring and sparks drifting up. */
  /** The level-up: a towering column of golden light bursting up from the ground, a second brighter core inside it,
   *  sparks spiralling up round you, three shockwave rings, and a flash of warm light over everything near. */
  levelUp(pos: THREE.Vector3) {
    const column = (radius: number, height: number, life: number, colour: number, swirl: number) => {
      const geo = this.geo(`col${radius}|${height}`, () => { const g = new THREE.CylinderGeometry(radius, radius * 1.15, height, 40, 1, true); g.translate(0, height / 2, 0); return g; });
      const key = `column${swirl}`;
      const mat = this.mat(key, () => new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, c: { value: new THREE.Color(colour) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float t; uniform vec3 c; varying vec2 vUv; void main() {
          float rise = smoothstep(0.0, 0.12, t);                         // shoots up fast
          float fade = 1.0 - smoothstep(0.45, 1.0, t);
          float bands = 0.6 + 0.4 * sin(vUv.x * ${swirl.toFixed(1)} + vUv.y * 8.0 - t * 26.0);
          float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.3) * step(vUv.y, rise) * fade * bands;
          gl_FragColor = vec4(c * a * 1.6, a); }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      }));
      mat.uniforms.t.value = 0; (mat.uniforms.c.value as THREE.Color).setHex(colour);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, 0, pos.z);
      this.scene.add(m);
      const start = performance.now();
      const tick = () => {
        const t = (performance.now() - start) / (life * 1000);
        mat.uniforms.t.value = t;
        m.rotation.y += 0.04;
        m.scale.set(1 + t * 0.35, 1, 1 + t * 0.35);
        if (t < 1) requestAnimationFrame(tick); else { this.scene.remove(m); this.done(key, mat); }
      };
      requestAnimationFrame(tick);
    };
    column(1.3, 16, 2.2, 0xffc850, 30);
    column(0.6, 18, 1.8, 0xfff4d0, 18);
    // A warm glow on the ground round the warrior (a lit disc, not a real light: adding a light makes every material
    // recompile, which stalls the game).
    const { m: glowMat, key: gk } = this.basic(0xffc860, 0);
    const disc = new THREE.Mesh(this.geo('disc4.5', () => new THREE.CircleGeometry(4.5, 40)), glowMat);
    disc.rotation.x = -Math.PI / 2; disc.position.set(pos.x, 0.04, pos.z);
    this.scene.add(disc);
    const t0 = performance.now();
    const glow = () => {
      const t = (performance.now() - t0) / 1600;
      glowMat.opacity = 0.55 * Math.max(0, t < 0.08 ? t / 0.08 : 1 - (t - 0.08) / 0.92);
      if (t < 1) requestAnimationFrame(glow); else { this.scene.remove(disc); this.done(gk, glowMat); }
    };
    requestAnimationFrame(glow);
    // Three shockwave rings, one after another.
    this.ring(pos, 3.2, 0xffd060, 0.7, 0.35);
    setTimeout(() => this.ring(pos, 2.4, 0xfff2b0, 0.6, 0.25), 120);
    setTimeout(() => this.ring(pos, 4.2, 0xffb840, 0.9, 0.3), 260);
    // Sparks spiralling up round you.
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * Math.PI * 6, r = 0.7 + (k % 5) * 0.15;
      const at = new THREE.Vector3(pos.x + Math.sin(a) * r, 0.1 + (k / 60) * 1.2, pos.z + Math.cos(a) * r);
      const v = new THREE.Vector3(Math.cos(a) * 1.6, 4 + (k % 7) * 0.7, -Math.sin(a) * 1.6);
      this.spark(at, v, 1.2 + (k % 4) * 0.25, 2, k % 3 ? 0xffd870 : 0xfff6d8, true);
    }
    this.kick(0.6);
  }

  ding(pos: THREE.Vector3, colour = 0xffd060) {
    const geo = this.geo('ding', () => { const g = new THREE.CylinderGeometry(1.1, 1.1, 7, 32, 1, true); g.translate(0, 3.5, 0); return g; });
    const mat = this.mat('ding', () => new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, c: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float t; uniform vec3 c; varying vec2 vUv; void main() { float a = (1.0 - vUv.y) * (1.0 - t) * (0.55 + 0.45 * sin(vUv.x * 40.0 + t * 20.0)); gl_FragColor = vec4(c * a, a); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    mat.uniforms.t.value = 0; (mat.uniforms.c.value as THREE.Color).setHex(colour).lerp(new THREE.Color(0xffffff), 0.25);
    const pillar = new THREE.Mesh(geo, mat);
    pillar.position.set(pos.x, 0, pos.z);
    this.scene.add(pillar);
    const start = performance.now();
    const tick = () => {
      const t = (performance.now() - start) / 1400;
      mat.uniforms.t.value = t;
      pillar.scale.set(1 + t * 0.6, 1, 1 + t * 0.6);
      if (t < 1) requestAnimationFrame(tick); else { this.scene.remove(pillar); this.done('ding', mat); }
    };
    requestAnimationFrame(tick);
    this.ring(pos, 2.2, colour, 0.6, 0.25);
    this.ring(pos, 1.2, 0xfff2b0, 0.45, 0.15);
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.8;
      const at = new THREE.Vector3(pos.x + Math.sin(a) * r, 0.2 + Math.random() * 1.5, pos.z + Math.cos(a) * r);
      const v = new THREE.Vector3(Math.sin(a) * 0.4, 3 + Math.random() * 3, Math.cos(a) * 0.4);
      this.spark(at, v, 1 + Math.random() * 0.5, 1.5, colour, true);
    }
  }

  /** A jagged bolt of lightning between two points, gone in a blink (Shrine of Storms). */
  bolt(from: THREE.Vector3, to: THREE.Vector3) {
    const pts: THREE.Vector3[] = [], n = 7;
    for (let k = 0; k <= n; k++) {
      const p = from.clone().lerp(to, k / n);
      if (k > 0 && k < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
      pts.push(p);
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 16, 0.05, 4);
    const { m: mat, key } = this.basic(0xd8c0ff, 1);
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    this.fades.push({ mesh, life: 0.14, max: 0.14, grow: 0, opacity: 1, key, keepGeo: false });
    this.sparksAt(to, new THREE.Vector3(0, 0.5, 0), 5, 0xd8c0ff);
  }

  /** Camera shake: trauma decays, and the shake is its square, so big hits jolt and small ones tick. */
  kick(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }

  update(dt: number) {
    this.sparks = this.sparks.filter(s => (s.life -= dt) > 0);
    let n = 0;
    for (const s of this.sparks) {
      if (!s.float) s.vel.y -= 14 * dt;
      s.pos.addScaledVector(s.vel, dt);
      // Pointing along its flight; fading (it's drawn additively, so a darker colour is a fainter spark).
      const k = Math.max(0, s.life / s.max);
      this.m4.lookAt(this.zero, this.v3.copy(s.vel).negate(), this.up); this.q.setFromRotationMatrix(this.m4);
      this.m4.compose(s.pos, this.q, this.s3.setScalar(0.6 + 0.4 * k));
      this.sparkMesh.setMatrixAt(n, this.m4);
      this.sparkMesh.setColorAt(n, this.c3.copy(s.colour).multiplyScalar(k));
      n++;
    }
    this.sparkMesh.count = n;
    if (n) { this.sparkMesh.instanceMatrix.needsUpdate = true; this.sparkMesh.instanceColor!.needsUpdate = true; }
    for (const f of this.fades) {
      f.life -= dt;
      const k = 1 - f.life / f.max;
      f.mesh.scale.setScalar(1 + k * f.grow);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = f.opacity * Math.max(0, 1 - k * k);
      if (f.life <= 0) { this.scene.remove(f.mesh); if (!f.keepGeo) f.mesh.geometry.dispose(); this.done(f.key, f.mesh.material as THREE.Material); }
    }
    this.fades = this.fades.filter(f => f.life > 0);
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const a = this.trauma * this.trauma * 0.35, t = performance.now() / 1000;
    this.shake.set(Math.sin(t * 61) * a, Math.sin(t * 47 + 1) * a * 0.6, Math.sin(t * 53 + 2) * a);
  }
}
