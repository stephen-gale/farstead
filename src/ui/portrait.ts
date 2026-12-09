import { dress } from './gearLook';
import type { GearSlot, Item, Style } from '../engine/loot';
// The paper doll's warrior: the real knight model in a small 3D view of its own (idle, softly lit, on a transparent
// background), made when the Character screen opens and thrown away when it closes. The game isn't drawing then, so a
// second small renderer costs little.
import * as THREE from 'three';
import { loop, makeFigure, type ModelKey } from './models';

/** Spinning the doll: radians per pixel dragged, and how much of its spin it keeps each second after you let go. */
const SPIN = { perPx: 0.014, slow: 0.04 };
let turn = 0.45; // which way he faces, kept between visits to the screen

export class Portrait {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  private mixer: THREE.AnimationMixer;
  private raf = 0;
  private last = performance.now();

  constructor(canvas: HTMLCanvasElement, key: ModelKey = 'knight', worn: Partial<Record<GearSlot, Item>> = {}, style: Style = 'shield') {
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
    if (key === 'knight') dress(f, worn, style);
    f.root.rotation.y = turn; // turned a little, like a character sheet (or as you last left him)
    this.scene.add(f.root);
    if (location.hash.includes('autotest')) (window as unknown as { __dollFig: unknown }).__dollFig = f; // (for checks)
    this.mixer = f.mixer;
    loop(f, f.actions.Idle_Combat ? 'Idle_Combat' : 'Idle', 0);
    // Frame the whole figure.
    const box = new THREE.Box3().setFromObject(f.root, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const dist = (size.y * 0.62) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(mid.x, mid.y + size.y * 0.08, mid.z + dist);
    this.camera.lookAt(mid.x, mid.y, mid.z);
    // Swipe him left or right to spin him round; he carries on a little after you let go, slowing to a stop.
    let dragging = false, lastX = 0, spin = 0;
    // (caught by the canvas's parent, his column: the canvas itself reaches over the gear slots and lets taps through)
    const pad = canvas.parentElement ?? canvas;
    pad.style.touchAction = 'pan-y'; // (up and down still scrolls the page)
    pad.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; spin = 0; pad.setPointerCapture(e.pointerId); });
    pad.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      f.root.rotation.y += dx * SPIN.perPx; spin = dx * SPIN.perPx * 60;
    });
    const up = () => { dragging = false; };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    const tick = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (!dragging && Math.abs(spin) > 0.01) { f.root.rotation.y += spin * dt; spin *= Math.pow(SPIN.slow, dt); }
      turn = f.root.rotation.y;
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

/** A head-and-shoulders picture of him as he's dressed (for the HUD's portrait), drawn once with a throwaway renderer.
 *  Returns a data URL (empty if WebGL isn't to be had). */
export function headshot(worn: Partial<Record<GearSlot, Item>> = {}, style: Style = 'shield', size = 128): string {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return ''; }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
  scene.add(new THREE.HemisphereLight(0xc8d4e8, 0x2a2016, 1.3));
  const key = new THREE.DirectionalLight(0xffd8a8, 2.8); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8ab0ff, 1.6); rim.position.set(-3, 2.5, -3); scene.add(rim);
  const f = makeFigure('knight'); dress(f, worn, style);
  f.root.rotation.y = 0.35;
  scene.add(f.root);
  loop(f, f.actions.Idle ? 'Idle' : 'Idle_Combat', 0); f.mixer.update(0.01);
  f.root.updateMatrixWorld(true);
  // Frame the head (and a little of the shoulders).
  const head = f.root.getObjectByName('Knight_Head') ?? f.root;
  const box = new THREE.Box3().setFromObject(head, true), mid = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).y || 1;
  camera.position.set(mid.x + 0.25 * h, mid.y + 0.1 * h, mid.z + h * 3.6); camera.lookAt(mid.x, mid.y - 0.12 * h, mid.z);
  renderer.render(scene, camera);
  const url = canvas.toDataURL('image/png');
  renderer.dispose(); renderer.forceContextLoss();
  return url;
}
