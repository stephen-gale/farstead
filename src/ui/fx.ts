// Screen effects: sparks, slash arcs, ground rings, floating damage numbers and camera shake.
import * as THREE from 'three';

interface Spark { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; max: number; float?: boolean }
interface Fade { mesh: THREE.Mesh; life: number; max: number; grow: number; opacity: number; spin?: number }

export class Fx {
  private sparks: Spark[] = [];
  private fades: Fade[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.22);
  private trauma = 0;
  shake = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private layer: HTMLElement) {}

  /** A burst of sparks flying away from a hit. */
  sparksAt(pos: THREE.Vector3, dir: THREE.Vector3, count: number, colour = 0xfff0b0) {
    for (let k = 0; k < count; k++) {
      const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true }));
      m.position.copy(pos);
      const v = new THREE.Vector3(dir.x + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 1.2, dir.z + (Math.random() - 0.5) * 1.6).normalize().multiplyScalar(4 + Math.random() * 5);
      m.lookAt(pos.clone().add(v));
      this.scene.add(m);
      const life = 0.18 + Math.random() * 0.18;
      this.sparks.push({ mesh: m, vel: v, life, max: life });
    }
  }

  /** The sword's sweep: a bright crescent in front of the warrior. */
  slash(pos: THREE.Vector3, facing: number, arc: number, radius: number, colour = 0xffffff, tilt = 0) {
    const geo = new THREE.RingGeometry(radius * 0.55, radius, 24, 1, -arc / 2, arc);
    // RingGeometry lies in XY with angle 0 along +X: lay it flat, point its middle along +Z, then turn it to `facing`.
    geo.rotateX(-Math.PI / 2); geo.rotateY(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.position.set(pos.x, 0.9, pos.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = facing;
    mesh.rotation.z = tilt;
    this.scene.add(mesh);
    this.fades.push({ mesh, life: 0.16, max: 0.16, grow: 0.15, opacity: 0.75 });
  }

  /** A flat ring that grows and fades (impacts, parries, charges). */
  ring(pos: THREE.Vector3, radius: number, colour: number, life = 0.35, width = 0.12, opacity = 0.9) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(radius - width, radius, 40), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.05, pos.z);
    this.scene.add(mesh);
    this.fades.push({ mesh, life, max: life, grow: 1.4, opacity });
  }

  /** A floating number (or word) over a point in the world. */
  text(pos: THREE.Vector3, label: string, cls: string) {
    const v = pos.clone(); v.y += 1.9;
    v.project(this.camera);
    const el = document.createElement('div');
    el.className = `pop ${cls}`;
    el.textContent = label;
    el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 40}px`);
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  /** The level-up "ding": a golden pillar of light round the warrior, a burst ring and sparks drifting up. */
  /** The level-up: a towering column of golden light bursting up from the ground, a second brighter core inside it,
   *  sparks spiralling up round you, three shockwave rings, and a flash of warm light over everything near. */
  levelUp(pos: THREE.Vector3) {
    const column = (radius: number, height: number, life: number, colour: number, swirl: number) => {
      const geo = new THREE.CylinderGeometry(radius, radius * 1.15, height, 40, 1, true);
      geo.translate(0, height / 2, 0);
      const mat = new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, c: { value: new THREE.Color(colour) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float t; uniform vec3 c; varying vec2 vUv; void main() {
          float rise = smoothstep(0.0, 0.12, t);                         // shoots up fast
          float fade = 1.0 - smoothstep(0.45, 1.0, t);
          float bands = 0.6 + 0.4 * sin(vUv.x * ${swirl.toFixed(1)} + vUv.y * 8.0 - t * 26.0);
          float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.3) * step(vUv.y, rise) * fade * bands;
          gl_FragColor = vec4(c * a * 1.6, a); }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, 0, pos.z);
      this.scene.add(m);
      const start = performance.now();
      const tick = () => {
        const t = (performance.now() - start) / (life * 1000);
        mat.uniforms.t.value = t;
        m.rotation.y += 0.04;
        m.scale.set(1 + t * 0.35, 1, 1 + t * 0.35);
        if (t < 1) requestAnimationFrame(tick); else { this.scene.remove(m); geo.dispose(); mat.dispose(); }
      };
      requestAnimationFrame(tick);
    };
    column(1.3, 16, 2.2, 0xffc850, 30);
    column(0.6, 18, 1.8, 0xfff4d0, 18);
    // A warm glow on the ground round the warrior (a lit disc, not a real light: adding a light makes every material
    // recompile, which stalls the game).
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(4.5, 40), glowMat);
    disc.rotation.x = -Math.PI / 2; disc.position.set(pos.x, 0.04, pos.z);
    this.scene.add(disc);
    const t0 = performance.now();
    const glow = () => {
      const t = (performance.now() - t0) / 1600;
      glowMat.opacity = 0.55 * Math.max(0, t < 0.08 ? t / 0.08 : 1 - (t - 0.08) / 0.92);
      if (t < 1) requestAnimationFrame(glow); else { this.scene.remove(disc); disc.geometry.dispose(); glowMat.dispose(); }
    };
    requestAnimationFrame(glow);
    // Three shockwave rings, one after another.
    this.ring(pos, 3.2, 0xffd060, 0.7, 0.35);
    setTimeout(() => this.ring(pos, 2.4, 0xfff2b0, 0.6, 0.25), 120);
    setTimeout(() => this.ring(pos, 4.2, 0xffb840, 0.9, 0.3), 260);
    // Sparks spiralling up round you.
    for (let k = 0; k < 60; k++) {
      const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: k % 3 ? 0xffd870 : 0xfff6d8, transparent: true }));
      const a = (k / 60) * Math.PI * 6, r = 0.7 + (k % 5) * 0.15;
      m.position.set(pos.x + Math.sin(a) * r, 0.1 + (k / 60) * 1.2, pos.z + Math.cos(a) * r);
      const v = new THREE.Vector3(Math.cos(a) * 1.6, 4 + (k % 7) * 0.7, -Math.sin(a) * 1.6);
      m.lookAt(m.position.clone().add(v));
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel: v, life: 1.2 + (k % 4) * 0.25, max: 2, float: true });
    }
    this.kick(0.6);
  }

  ding(pos: THREE.Vector3, colour = 0xffd060) {
    const geo = new THREE.CylinderGeometry(1.1, 1.1, 7, 32, 1, true);
    geo.translate(0, 3.5, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, c: { value: new THREE.Color(colour).lerp(new THREE.Color(0xffffff), 0.25) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float t; uniform vec3 c; varying vec2 vUv; void main() { float a = (1.0 - vUv.y) * (1.0 - t) * (0.55 + 0.45 * sin(vUv.x * 40.0 + t * 20.0)); gl_FragColor = vec4(c * a, a); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const pillar = new THREE.Mesh(geo, mat);
    pillar.position.set(pos.x, 0, pos.z);
    this.scene.add(pillar);
    const start = performance.now();
    const tick = () => {
      const t = (performance.now() - start) / 1400;
      mat.uniforms.t.value = t;
      pillar.scale.set(1 + t * 0.6, 1, 1 + t * 0.6);
      if (t < 1) requestAnimationFrame(tick); else { this.scene.remove(pillar); geo.dispose(); mat.dispose(); }
    };
    requestAnimationFrame(tick);
    this.ring(pos, 2.2, colour, 0.6, 0.25);
    this.ring(pos, 1.2, 0xfff2b0, 0.45, 0.15);
    for (let k = 0; k < 24; k++) {
      const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true }));
      const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.8;
      m.position.set(pos.x + Math.sin(a) * r, 0.2 + Math.random() * 1.5, pos.z + Math.cos(a) * r);
      const v = new THREE.Vector3(Math.sin(a) * 0.4, 3 + Math.random() * 3, Math.cos(a) * 0.4);
      m.lookAt(m.position.clone().add(v));
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel: v, life: 1 + Math.random() * 0.5, max: 1.5, float: true });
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
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xd8c0ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(mesh);
    this.fades.push({ mesh, life: 0.14, max: 0.14, grow: 0, opacity: 1 });
    this.sparksAt(to, new THREE.Vector3(0, 0.5, 0), 5, 0xd8c0ff);
  }

  /** Camera shake: trauma decays, and the shake is its square, so big hits jolt and small ones tick. */
  kick(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }

  update(dt: number) {
    for (const s of this.sparks) {
      s.life -= dt;
      if (!s.float) s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life / s.max);
      if (s.life <= 0) { this.scene.remove(s.mesh); (s.mesh.material as THREE.Material).dispose(); }
    }
    this.sparks = this.sparks.filter(s => s.life > 0);
    for (const f of this.fades) {
      f.life -= dt;
      const k = 1 - f.life / f.max;
      f.mesh.scale.setScalar(1 + k * f.grow);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = f.opacity * Math.max(0, 1 - k * k);
      if (f.life <= 0) { this.scene.remove(f.mesh); f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose(); }
    }
    this.fades = this.fades.filter(f => f.life > 0);
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const a = this.trauma * this.trauma * 0.35, t = performance.now() / 1000;
    this.shake.set(Math.sin(t * 61) * a, Math.sin(t * 47 + 1) * a * 0.6, Math.sin(t * 53 + 2) * a);
  }
}
