import { wield } from './weapons';
import type { Item } from '../engine/loot';
// The paper doll's warrior: the real knight model in a small 3D view of its own (idle, softly lit, on a transparent
// background), made when the Character screen opens and thrown away when it closes. The game isn't drawing then, so a
// second small renderer costs little.
import * as THREE from 'three';
import { loop, makeFigure, type ModelKey } from './models';

export class Portrait {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  private mixer: THREE.AnimationMixer;
  private raf = 0;
  private last = performance.now();

  constructor(canvas: HTMLCanvasElement, key: ModelKey = 'knight', weapon?: Item | null) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    const w = canvas.clientWidth || 120, h = canvas.clientHeight || 180;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    // Lit like a character sheet: a warm key light, a cool rim from behind, soft fill.
    this.scene.add(new THREE.HemisphereLight(0xc8d4e8, 0x2a2016, 1.2));
    const key1 = new THREE.DirectionalLight(0xffd8a8, 2.6); key1.position.set(2, 3, 4); this.scene.add(key1);
    const rim = new THREE.DirectionalLight(0x8ab0ff, 1.8); rim.position.set(-3, 2.5, -3); this.scene.add(rim);
    const f = makeFigure(key);
    if (key === 'knight') wield(f, weapon);
    f.root.rotation.y = 0.45; // turned a little, like a character sheet
    this.scene.add(f.root);
    this.mixer = f.mixer;
    loop(f, f.actions.Idle_Combat ? 'Idle_Combat' : 'Idle', 0);
    // Frame the whole figure.
    const box = new THREE.Box3().setFromObject(f.root, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const dist = (size.y * 0.62) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(mid.x, mid.y + size.y * 0.08, mid.z + dist);
    this.camera.lookAt(mid.x, mid.y, mid.z);
    const tick = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      this.mixer.update(dt);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
