// Loads the GLB models once, then hands out animated copies: each with its own mixer, clip actions and materials
// (so one enemy can flash white without the others).
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export type ModelKey = FolkKey | 'knight' | 'rogue' | 'horse' | 'goblin' | 'wolf' | 'rat' | 'spider' | 'wasp' | 'snake' | 'frog' | 'zombie' | 'bandit' | 'woodbandit' | 'ogre' | 'golem' | 'thornhulk' | 'prickling' | 'snowling' | 'icewolf' | 'raider' | 'yeti' | 'sporeking' | 'bogtyrant' | 'sandreaver' | 'rimefiend' | 'minion' | 'brute' | 'archer' | 'skelmage' | 'blade' | 'axe' | 'crossbow' | 'staff' | 'arrow';
// (The Mage's model, models/mage.glb, is kept but not loaded while she's out of the game: docs/mage.md.)
const KEYS: ModelKey[] = ['knight', 'rogue', 'horse', 'goblin', 'wolf', 'rat', 'spider', 'wasp', 'snake', 'frog', 'zombie', 'bandit', 'woodbandit', 'ogre', 'golem', 'thornhulk', 'prickling', 'snowling', 'icewolf', 'raider', 'yeti', 'sporeking', 'bogtyrant', 'sandreaver', 'rimefiend', 'minion', 'brute', 'archer', 'skelmage', 'blade', 'axe', 'crossbow', 'staff', 'arrow'];
/** Height in metres each model is scaled to. */
const HEIGHT: Partial<Record<ModelKey, number>> = { wolf: 1.15, rat: 0.75, spider: 0.85, wasp: 1.1, snake: 1.0, frog: 0.8, zombie: 1.85, bandit: 1.85, woodbandit: 1.85, ogre: 3.4, golem: 1.9, thornhulk: 2.5, prickling: 0.95, snowling: 0.95, icewolf: 1.15, raider: 1.9, yeti: 2.5, archer: 1.8, skelmage: 1.85, knight: 1.9, rogue: 1.82, horse: 2.0, goblin: 1.9, minion: 1.8, brute: 2.4 };

const loaded = new Map<ModelKey, GLTF>();
/** The townsfolk: loaded when a run starts (not with the rest, to keep the first load short). */
export type FolkKey = 'v_chef' | 'v_elder' | 'v_lady' | 'v_worker' | 'v_workwoman' | 'v_man' | 'v_woman' | 'v_lass' | 'v_guard';
let more: Promise<void> | null = null;
export function loadFolk(base: string): Promise<void> {
  const keys: FolkKey[] = ['v_chef', 'v_elder', 'v_lady', 'v_worker', 'v_workwoman', 'v_man', 'v_woman', 'v_lass', 'v_guard'];
  more ??= (async () => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(keys.map(async k => { loaded.set(k, await loader.loadAsync(`${base}models/${k}.glb`)); }));
  })().catch(() => { more = null; });
  return more;
}

/** Less chunky than the packs' own proportions: smaller heads, and bodies a little taller and slimmer. */
export const PROPORTIONS = { head: 0.65, tall: 1.06, slim: 0.9 };
const CHARACTERS: ModelKey[] = ['knight', 'rogue', 'minion', 'brute', 'archer', 'skelmage']; // the KayKit ones (the goblin is already slender)

export async function loadModels(base: string, onProgress?: (done: number, total: number) => void) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  await Promise.all(KEYS.map(async k => {
    const g = await loader.loadAsync(`${base}models/${k}.glb`);
    // The head's size is ours to set (PROPORTIONS), so drop the clips' scale keys for the head bone.
    for (const clip of g.animations) clip.tracks = clip.tracks.filter(tr => !/^head\.scale$/i.test(tr.name));
    loaded.set(k, g);
    onProgress?.(++done, KEYS.length);
  }));
}

/** The model a class's character is drawn with: the Knight, or the Rogue for the Archer. */
export const figureOf = (cls: 'knight' | 'archer'): ModelKey => (cls === 'archer' ? 'rogue' : 'knight');

export interface Figure {
  root: THREE.Group; // positioned and turned by the game
  body: THREE.Object3D; // the model, scaled
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  current: THREE.AnimationAction | null;
  materials: THREE.MeshStandardMaterial[];
}

export function makeFigure(key: ModelKey, height?: number): Figure {
  const g = loaded.get(key)!;
  const body = cloneSkinned(g.scene);
  const materials: THREE.MeshStandardMaterial[] = [];
  body.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;
    m.castShadow = true;
    const list = (Array.isArray(m.material) ? m.material : [m.material]).map(x => {
      const c = (x as THREE.MeshStandardMaterial).clone();
      c.emissive = new THREE.Color(0, 0, 0);
      materials.push(c);
      return c;
    });
    m.material = Array.isArray(m.material) ? list : list[0];
  });
  // Scale to height and stand on the floor (measured on this copy, the same way the healer game does). Characters are
  // measured before their head is shrunk, so the body keeps its size rather than growing to fill the height, then
  // stretched a little taller and slimmer (PROPORTIONS): athletic, not chunky.
  const shape = CHARACTERS.includes(key);
  const want = height ?? HEIGHT[key];
  const root = new THREE.Group();
  if (want) {
    body.updateMatrixWorld(true); // (so a skinned mesh is measured posed by its bones: the FBX-converted vermin's skeletons carry a ×0.01 scale)
    const box = new THREE.Box3().setFromObject(body, true), tall = box.getSize(new THREE.Vector3()).y || 1;
    const k = want / tall, ky = k * (shape ? PROPORTIONS.tall : 1), kxz = k * (shape ? PROPORTIONS.slim : 1);
    body.scale.set(body.scale.x * kxz, body.scale.y * ky, body.scale.z * kxz);
    body.position.y = -box.min.y * ky;
  }
  if (shape) body.traverse(o => { if ((o as THREE.Bone).isBone && /^head$/i.test(o.name)) o.scale.multiplyScalar(PROPORTIONS.head); });
  root.add(body);
  const mixer = new THREE.AnimationMixer(body);
  const actions: Record<string, THREE.AnimationAction> = {};
  for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
  return { root, body, mixer, actions, current: null, materials };
}

/** A plain prop (a weapon) to hang on a hand bone. */
export function makeProp(key: ModelKey): THREE.Object3D {
  return loaded.get(key)!.scene.clone(true);
}

export function attach(f: Figure, bone: string, prop: THREE.Object3D) {
  const b = f.body.getObjectByName(bone) ?? f.body.getObjectByName(bone.replace('.', '')); // (the loader drops dots from names)
  if (b) b.add(prop);
}

/** Crossfade to a looping clip (does nothing if it's already playing). */
export function loop(f: Figure, name: string, fade = 0.15, timeScale = 1) {
  const a = f.actions[name];
  if (!a) return;
  a.timeScale = timeScale;
  if (f.current === a) return;
  a.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(fade).play();
  f.current?.fadeOut(fade);
  f.current = a;
}

/** Play a clip once and hold its last frame. */
export function once(f: Figure, name: string, fade = 0.08, timeScale = 1) {
  const a = f.actions[name];
  if (!a) return;
  a.reset().setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.timeScale = timeScale;
  a.fadeIn(fade).play();
  if (f.current && f.current !== a) f.current.fadeOut(fade);
  f.current = a;
}

/** Drive a clip by hand: the game sets exactly which frame shows, so animation matches the combat timing. */
export function scrub(f: Figure, name: string, time: number, fade = 0.06) {
  const a = f.actions[name];
  if (!a) return;
  if (f.current !== a) {
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.fadeIn(fade).play();
    f.current?.fadeOut(fade);
    f.current = a;
  }
  a.timeScale = 0;
  a.time = Math.min(time, a.getClip().duration - 0.001);
}

export function flash(f: Figure, amount: number, colour = 0xffffff) {
  for (const m of f.materials) { m.emissive.setHex(colour); m.emissiveIntensity = amount; }
}
