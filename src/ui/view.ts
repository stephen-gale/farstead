// Draws the game: interpolates positions between ticks, picks each model's animation from its state (attacks are
// scrubbed frame-exactly to the combat timings), shows wind-up telegraphs, and turns events into hits you can feel.
import * as THREE from 'three';
import { mods, swingFor } from '../engine/perks';
import { ENEMIES, MAGE, OVERPOWER, type ClassId, type EnemyType } from '../engine/tuning';
import type { Enemy, GameEvent, Shot, State } from '../engine/types';
import { buzz, sfx } from './audio';
import { Fx } from './fx';
import { attach, flash, loop, makeFigure, makeProp, once, scrub, type Figure } from './models';
import { SwordTrail } from './trail';
import { WorldView } from './world';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** Map a combat timeline onto a clip: wind-up plays [from → impact], the rest plays [impact → to]. */
function clipTime(t: number, windup: number, rest: number, from: number, impact: number, to: number) {
  if (t < windup) return lerp(from, impact, t / windup);
  return lerp(impact, to, Math.min(1, (t - windup) / rest));
}

interface EnemyView {
  fig: Figure; type: EnemyType; shadow: THREE.Mesh;
  zone: THREE.Group; zoneFill: THREE.Mesh;
  stars: THREE.Group; bar: THREE.Group; barFill: THREE.Mesh;
  flashT: number; last: string; lastPos: THREE.Vector2; deadT: number; spawnT: number;
}

const CLIPS: Record<EnemyType, { idle: string; run: string; hurt: string; stun: string; death: string; spawn?: string; runScale: number }> = {
  archer: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_A', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  skelmage: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_A', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  goblin: { idle: 'Idle', run: 'Run', hurt: 'RecieveHit', stun: 'RecieveHit', death: 'Death', runScale: 1.1 },
  minion: { idle: 'Idle_Combat', run: 'Running_C', hurt: 'Hit_A', stun: 'Hit_B', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  chieftain: { idle: 'Idle_Combat', run: 'Walking_D_Skeletons', hurt: 'Block_Hit', stun: 'Block_Hit', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1 },
  brute: { idle: 'Idle_Combat', run: 'Walking_D_Skeletons', hurt: 'Hit_A', stun: 'Block_Hit', death: 'Death_C_Skeletons', spawn: 'Spawn_Ground_Skeletons', runScale: 1.2 },
};

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 1, 0.5, 90);
  readonly fx: Fx;
  world: WorldView;
  private worldSeed: number;
  private arrow: THREE.Mesh;
  private player: Figure;
  private playerShadow: THREE.Mesh;
  private enemies = new Map<number, EnemyView>();
  private camPos = new THREE.Vector3();
  private playerFlash = 0;
  private cheer = false;
  private dead = false;
  private sun!: THREE.DirectionalLight;
  private bubble: THREE.Mesh;
  private cls: ClassId = 'warrior';
  private shots = new Map<number, THREE.Object3D>();
  private bang: THREE.Sprite;
  private trail: SwordTrail;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, popLayer: HTMLElement, seed: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    // Shadows: one 1024 px map from the sun, following the warrior, so everything near you casts one.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // A misty forest evening: soft sky light, a low warm sun, and fog that hides where the world stops loading.
    const mist = 0x8aa39c;
    this.scene.background = new THREE.Color(mist);
    this.scene.fog = new THREE.Fog(mist, 30, 56);
    this.scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x4a5638, 1.45));
    const sun = new THREE.DirectionalLight(0xffe2b8, 2.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 26, bottom: -14, near: 1, far: 70 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    this.world = new WorldView(this.scene, seed);
    this.worldSeed = seed;
    // The arrow at your feet pointing to the next camp (or the Chieftain): a golden chevron that bobs outwards.
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55); shape.lineTo(0.42, -0.1); shape.lineTo(0.16, -0.1); shape.lineTo(0.16, -0.45); shape.lineTo(-0.16, -0.45); shape.lineTo(-0.16, -0.1); shape.lineTo(-0.42, -0.1); shape.closePath();
    const ag = new THREE.ShapeGeometry(shape); ag.rotateX(-Math.PI / 2); ag.rotateY(Math.PI);
    this.arrow = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.85, depthWrite: false }));
    this.arrow.scale.setScalar(1.7);
    this.arrow.visible = false;
    this.scene.add(this.arrow);
    this.fx = new Fx(this.scene, this.camera, popLayer);
    this.player = makeFigure('knight');
    this.scene.add(this.player.root);
    this.playerShadow = this.blob(0.55);
    loop(this.player, 'Idle');
    this.trail = new SwordTrail(this.player.body.getObjectByName('1H_Sword')!);
    this.scene.add(this.trail.mesh);
    // The Mage's Arcane Shield: a glowing bubble while blocking.
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float t; varying vec3 vN; varying vec3 vV; void main() { float f = pow(1.0 - abs(dot(vN, vV)), 2.2); float a = f * 0.9 + 0.08 + 0.05 * sin(t * 6.0); gl_FragColor = vec4(vec3(0.55, 0.65, 1.0) * a, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.bubble.visible = false;
    this.scene.add(this.bubble);
    // The "!" over whoever is about to hit you (red while it winds up, gold inside the parry window).
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.font = '900 104px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#1a0808'; g.strokeText('!', 64, 70); g.fillStyle = '#ffffff'; g.fillText('!', 64, 70);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.bang = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, color: 0xff5a3c }));
    this.bang.scale.setScalar(0.9); this.bang.renderOrder = 20; this.bang.visible = false;
    this.scene.add(this.bang);
  }

  /** Point the arrow at the objective; hidden once you're close. */
  pointTo(at: { x: number; z: number } | null, dead: boolean) {
    const p = this.player.root.position;
    const d = at ? Math.hypot(at.x - p.x, at.z - p.z) : 0;
    this.arrow.visible = !!at && !dead && d > 12;
    if (!this.arrow.visible || !at) return;
    const a = Math.atan2(at.x - p.x, at.z - p.z), r = 2.1 + Math.sin(this.time * 5) * 0.2;
    this.arrow.position.set(p.x + Math.sin(a) * r, 0.06, p.z + Math.cos(a) * r);
    this.arrow.rotation.y = a;
  }

  marker(id: number | null, now: boolean) {
    const v = id === null ? undefined : this.enemies.get(id);
    this.bang.visible = !!v;
    if (!v) return;
    const top = v.type === 'chieftain' ? 4.6 : v.type === 'brute' ? 3.3 : 2.6;
    this.bang.position.set(v.fig.root.position.x, top + Math.sin(this.time * 14) * 0.06, v.fig.root.position.z);
    (this.bang.material as THREE.SpriteMaterial).color.setHex(now ? 0xffd040 : 0xff5a3c);
    this.bang.scale.setScalar(now ? 1.15 : 0.9);
  }

  private blob(r: number) {
    // A faint contact shadow right under the feet; the sun casts the real one.
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.015;
    this.scene.add(m);
    return m;
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** A fresh room: drop the old enemies' models. */
  reset(s: State) {
    // Each run has its own map: rebuild the world when the seed changes.
    if (s.worldSeed !== this.worldSeed) {
      this.scene.remove(this.world.group);
      this.world = new WorldView(this.scene, s.worldSeed);
      this.worldSeed = s.worldSeed;
    }
    for (const v of this.enemies.values()) this.removeEnemy(v);
    this.enemies.clear();
    this.cheer = false; this.dead = false;
    for (const o of this.shots.values()) this.scene.remove(o);
    this.shots.clear();
    // The chosen class's figure: the knight or the mage (staff in hand).
    if (s.cls !== this.cls) {
      this.cls = s.cls;
      this.scene.remove(this.player.root);
      this.player = makeFigure(s.cls === 'mage' ? 'mage' : 'knight');
      this.scene.add(this.player.root);
      this.trail.mesh.visible = false;
    }
    loop(this.player, 'Idle', 0);
    this.camPos.set(s.player.pos.x, 0, s.player.pos.z);
  }

  private removeEnemy(v: EnemyView) {
    this.scene.remove(v.fig.root, v.shadow, v.zone);
  }

  private addEnemy(e: Enemy): EnemyView {
    // The Chieftain is a brute twice as tall.
    const fig = e.type === 'chieftain' ? makeFigure('brute', 3.6) : makeFigure(e.type);
    if (e.type === 'minion') attach(fig, 'handslot.r', makeProp('blade'));
    if (e.type === 'brute' || e.type === 'chieftain') attach(fig, 'handslot.r', makeProp('axe'));
    if (e.type === 'archer') attach(fig, 'handslot.r', makeProp('crossbow'));
    if (e.type === 'skelmage') attach(fig, 'handslot.r', makeProp('staff'));
    this.scene.add(fig.root);
    const d = ENEMIES[e.type];
    // The strike zone: a faint wedge showing where the hit will land, filling up as the wind-up runs.
    const sector = (opacity: number) => {
      const g = new THREE.CircleGeometry(d.reach + 0.45, 28, -d.arc / 2, d.arc);
      g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity, depthWrite: false }));
    };
    const zone = new THREE.Group();
    zone.add(sector(0.18));
    const zoneFill = sector(0.4);
    zone.add(zoneFill);
    zone.position.y = 0.03; zone.visible = false;
    this.scene.add(zone);
    // Dizzy stars for stunned and staggered enemies.
    const stars = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: 0xffe25a }));
      st.position.set(Math.cos(k * 2.09) * 0.32, 0, Math.sin(k * 2.09) * 0.32);
      stars.add(st);
    }
    stars.visible = false;
    fig.root.add(stars);
    stars.position.y = e.type === 'chieftain' ? 3.7 : e.type === 'brute' ? 2.4 : 1.9;
    // A health bar, shown once it's been hit.
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.1), new THREE.MeshBasicMaterial({ color: 0x1a0d10, depthTest: false }));
    const fillGeo = new THREE.PlaneGeometry(0.86, 0.06); fillGeo.translate(0.43, 0, 0);
    const barFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xe0402a, depthTest: false }));
    barFill.position.set(-0.43, 0, 0.001);
    bg.renderOrder = 10; barFill.renderOrder = 11;
    bar.add(bg, barFill);
    bar.position.y = stars.position.y + 0.25;
    bar.visible = false;
    fig.root.add(bar);
    const v: EnemyView = { fig, type: e.type, shadow: this.blob(d.radius * 1.15), zone, zoneFill, stars, bar, barFill, flashT: 0, last: '', lastPos: new THREE.Vector2(e.pos.x, e.pos.z), deadT: 0, spawnT: 0 };
    this.enemies.set(e.id, v);
    return v;
  }

  /** Draw a frame between two ticks. `dt` is animation time (0 during hit-stop). */
  render(prev: State, cur: State, alpha: number, dt: number, realDt: number) {
    this.time += dt;
    const p0 = prev.player, p1 = cur.player;
    const px = lerp(p0.pos.x, p1.pos.x, alpha), pz = lerp(p0.pos.z, p1.pos.z, alpha);
    this.player.root.position.set(px, 0, pz);
    this.player.root.rotation.y = lerpAngle(p0.facing, p1.facing, alpha);
    this.playerShadow.position.set(px, 0.015, pz);
    this.animatePlayer(cur);
    this.player.mixer.update(dt);
    // The swoosh follows the blade from just before the hit through the follow-through (the Warrior's sword only).
    const a = this.cls === 'warrior' ? p1.action : { kind: 'none' as const };
    const sw = a.kind === 'swing' ? swingFor(cur, a.step) : null;
    const swinging = sw && a.kind === 'swing' ? a.t > sw.windup * 0.4 && a.t < sw.windup + sw.active + sw.recover * 0.45
      : a.kind === 'overpower' ? a.t > OVERPOWER.windup * 0.4 && a.t < OVERPOWER.windup + OVERPOWER.active + OVERPOWER.recover * 0.4 : false;
    this.trail.update(realDt, swinging, a.kind === 'overpower' ? 1 : a.kind === 'swing' && a.step === 2 ? 0.35 : 0);
    this.bubble.visible = this.cls === 'mage' && p1.blocking;
    if (this.bubble.visible) { this.bubble.position.set(px, 0.95, pz); (this.bubble.material as THREE.ShaderMaterial).uniforms.t.value += realDt; }
    this.drawShots(prev, cur, alpha, realDt);
    this.playerFlash = Math.max(0, this.playerFlash - realDt);
    flash(this.player, this.playerFlash > 0 ? 0.9 : 0, 0xff2020);

    const seen = new Set<number>();
    for (const e of cur.enemies) {
      seen.add(e.id);
      const v = this.enemies.get(e.id) ?? this.addEnemy(e);
      const e0 = prev.enemies.find(x => x.id === e.id) ?? e;
      const x = lerp(e0.pos.x, e.pos.x, alpha), z = lerp(e0.pos.z, e.pos.z, alpha);
      v.fig.root.position.set(x, 0, z);
      v.fig.root.rotation.y = lerpAngle(e0.facing, e.facing, alpha);
      v.shadow.position.set(x, 0.015, z);
      this.animateEnemy(v, e, x, z, dt);
      v.fig.mixer.update(dt);
      v.flashT = Math.max(0, v.flashT - realDt);
      flash(v.fig, v.flashT > 0 ? 0.55 : e.state === 'staggered' ? 0.25 + Math.sin(this.time * 18) * 0.15 : 0, e.state === 'staggered' && v.flashT <= 0 ? 0xffd040 : 0xffffff);
      v.bar.visible = e.hp < e.maxHp && e.state !== 'dead';
      v.barFill.scale.x = Math.max(0.001, e.hp / e.maxHp);
      v.bar.quaternion.copy(this.camera.quaternion);
      v.bar.quaternion.premultiply(v.fig.root.quaternion.clone().invert());
    }
    for (const [id, v] of this.enemies) if (!seen.has(id)) { this.removeEnemy(v); this.enemies.delete(id); }

    this.world.update(px, pz);
    // The sun (and its shadow map) follows the warrior; snapped to texels so shadows don't shimmer as you move.
    const snap = 40 / 1024, sx = Math.round(px / snap) * snap, sz = Math.round(pz / snap) * snap;
    this.sun.position.set(sx - 12, 22, sz + 8);
    this.sun.target.position.set(sx, 0, sz - 4);
    this.fx.update(realDt);
    this.updateCamera(px, pz, realDt);
    this.renderer.render(this.scene, this.camera);
  }

  private animatePlayer(s: State) {
    const p = s.player, a = p.action, f = this.player;
    if (s.phase === 'dead') { if (!this.dead) { this.dead = true; once(f, 'Death_A', 0.1); } return; }
    if (a.kind === 'cast') {
      // Cast timing follows Quickening, the same way the engine does.
      const b = MAGE.bolt, sp = mods(s).speed;
      scrub(f, b.clip, clipTime(a.t, b.windup / sp, b.recover / sp, b.clipFrom, b.clipImpact, b.clipTo), 0.05);
      return;
    }
    if (a.kind === 'blast') { const b = MAGE.blast; scrub(f, b.clip, clipTime(a.t, b.windup, b.recover, b.clipFrom, b.clipImpact, b.clipTo), 0.04); return; }
    if (a.kind === 'recover' && this.cls === 'mage') { scrub(f, 'Dodge_Forward', 0.25 + a.t, 0.03); return; }
    if (a.kind === 'swing') {
      const sw = swingFor(s, a.step);
      scrub(f, sw.clip, clipTime(a.t, sw.windup, sw.active + sw.recover, sw.clipFrom, sw.clipImpact, sw.clipTo), 0.05);
      return;
    }
    if (a.kind === 'overpower') {
      scrub(f, OVERPOWER.clip, clipTime(a.t, OVERPOWER.windup, OVERPOWER.active + OVERPOWER.recover, OVERPOWER.clipFrom, OVERPOWER.clipImpact, OVERPOWER.clipTo), 0.04);
      return;
    }
    if (a.kind === 'charge') { scrub(f, 'Blocking', 0.4, 0.05); return; }
    if (a.kind === 'recover') { scrub(f, 'Block_Attack', 0.35 + a.t * 2, 0.04); return; }
    if (p.blocking) { loop(f, 'Blocking', 0.08); return; }
    if (this.cheer && Math.hypot(p.vel.x, p.vel.z) < 0.2 && p.action.kind === 'none') { this.cheer = false; once(f, 'Cheer', 0.2); return; }
    if (f.current === f.actions.Cheer && f.actions.Cheer.isRunning() && Math.hypot(p.vel.x, p.vel.z) < 0.2) return;
    const speed = Math.hypot(p.vel.x, p.vel.z);
    if (speed > 0.6) loop(f, 'Running_A', 0.12, Math.max(0.7, speed / 5.6 * 1.15));
    else if (f.current === f.actions.Hit_A && f.actions.Hit_A.isRunning()) return;
    else loop(f, 'Idle', 0.18);
  }

  private animateEnemy(v: EnemyView, e: Enemy, x: number, z: number, dt: number) {
    const c = CLIPS[e.type], d = ENEMIES[e.type], f = v.fig;
    const moved = Math.hypot(x - v.lastPos.x, z - v.lastPos.y) / Math.max(dt, 1e-4);
    v.lastPos.set(x, z);
    v.zone.visible = e.state === 'windup';
    v.stars.visible = e.state === 'stunned' || e.state === 'staggered';
    if (v.stars.visible) v.stars.rotation.y += dt * 6;
    const changed = v.last !== e.state;
    v.last = e.state;
    switch (e.state) {
      case 'spawn': {
        v.spawnT += dt;
        if (c.spawn) scrub(f, c.spawn, Math.min(3.5, v.spawnT / d.spawn * 2.2), 0);
        else loop(f, c.idle, 0);
        f.root.scale.setScalar(c.spawn ? 1 : Math.min(1, 0.3 + v.spawnT / d.spawn));
        break;
      }
      case 'windup': case 'strike': case 'recover': {
        f.root.scale.setScalar(1);
        const t = e.state === 'windup' ? d.windup - e.t : e.state === 'strike' ? d.windup + (d.active - e.t) : d.windup + d.active + (d.recover - e.t);
        scrub(f, d.clipAttack, clipTime(t, d.windup, d.active + d.recover, d.clipFrom, d.clipImpact, d.clipTo), 0.08);
        if (e.state === 'windup') {
          v.zone.position.set(x, 0.03, z);
          v.zone.rotation.y = e.facing;
          v.zoneFill.scale.setScalar(Math.max(0.05, 1 - e.t / d.windup));
        }
        break;
      }
      case 'hurt': if (changed) once(f, c.hurt, 0.04, 1.4); break;
      case 'stunned': case 'staggered': if (changed) once(f, c.stun, 0.05, 0.7); break;
      case 'dead':
        if (changed) { once(f, c.death, 0.05, e.type === 'goblin' ? 1.6 : 1.3); v.deadT = 0; }
        v.deadT += dt;
        v.shadow.visible = v.deadT < 2.5;
        if (v.deadT > 2.5) f.root.position.y = -(v.deadT - 2.5) * 0.8; // sink away
        break;
      default:
        f.root.scale.setScalar(1);
        if (moved > 0.5) loop(f, c.run, 0.15, c.runScale); else loop(f, c.idle, 0.2);
    }
  }

  private updateCamera(px: number, pz: number, dt: number) {
    // Follow the warrior, eased.
    const k = 1 - Math.exp(-dt * 7);
    this.camPos.x += (px - this.camPos.x) * k;
    this.camPos.z += (pz - this.camPos.z) * k;
    const s = this.fx.shake;
    // About 50° down and far back, so characters are small on screen as in Diablo Immortal.
    this.camera.position.set(this.camPos.x + s.x, 22.5 + s.y, this.camPos.z + 19 + s.z);
    this.camera.lookAt(this.camPos.x + s.x * 0.5, 0, this.camPos.z - 0.8);
  }

  /** Turn events into feel: sound, buzz, sparks, flashes, shake, numbers. Returns hit-stop seconds wanted. */
  handle(events: GameEvent[], s: State): { hitstop: number; slowmo: boolean } {
    let hitstop = 0, slowmo = false;
    const at = (x: number, z: number, y = 1) => new THREE.Vector3(x, y, z);
    const p = s.player;
    for (const e of events) {
      switch (e.type) {
        case 'swing': sfx.swing(e.step); break;
        case 'hit': {
          const v = this.enemies.get(e.id);
          if (v) v.flashT = e.heavy ? 0.1 : 0.07;
          const dir = new THREE.Vector3(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize();
          const where = at(e.pos.x, e.pos.z, 1);
          this.fx.sparksAt(where, dir, e.heavy ? 14 : 7, e.kind === 'overpower' ? 0xffd27a : 0xfff0c0);
          this.fx.text(where, e.crit ? `${e.damage}!` : String(e.damage), e.crit ? 'big crit' : e.kind === 'overpower' ? 'big gold' : e.heavy ? 'big' : '');
          if (e.kind === 'charge') { this.fx.ring(at(p.pos.x, p.pos.z), 1.6, 0xffe0a0, 0.35, 0.18); sfx.chargeHit(); }
          else sfx.hit(e.heavy);
          this.fx.kick(e.kind === 'overpower' ? 0.75 : e.heavy ? 0.4 : 0.18);
          buzz(e.kind === 'overpower' ? 45 : e.heavy ? 22 : 10);
          hitstop = Math.max(hitstop, e.hitstop);
          break;
        }
        case 'kill': sfx.kill(); break;
        case 'charge': if (this.cls === 'warrior') { sfx.charge(); this.fx.ring(at(p.pos.x, p.pos.z), 0.9, 0xffffff, 0.25, 0.1, 0.5); } break;
        case 'shot': if (e.mine) { if (e.kind === 'frost') sfx.frost(); } else if (e.kind === 'bolt') sfx.twang(); else sfx.fireball(); break;
        case 'shotHit': this.fx.sparksAt(at(e.pos.x, e.pos.z, 1.1), new THREE.Vector3(0, 0.5, 0), 8, e.kind === 'frost' ? 0xbfe8ff : e.kind === 'fireball' ? 0xff8a30 : 0xfff0c0); break;
        case 'reflect':
          sfx.parry(); buzz([15, 30, 25]);
          this.fx.ring(at(p.pos.x, p.pos.z), 1.2, 0xfff2a0, 0.45, 0.16);
          this.fx.text(at(p.pos.x, p.pos.z), 'REFLECT!', 'parry');
          this.fx.kick(0.25); hitstop = Math.max(hitstop, 0.06); slowmo = true;
          break;
        case 'blink': {
          sfx.blink();
          for (const v of [e.from, e.to]) { this.fx.ring(at(v.x, v.z), 1, 0xb08aff, 0.35, 0.14); this.fx.sparksAt(at(v.x, v.z, 1), new THREE.Vector3(0, 1, 0), 10, 0xc8b0ff); }
          break;
        }
        case 'blast':
          sfx.blast(); buzz(45); this.fx.kick(0.7);
          this.fx.ring(at(e.pos.x, e.pos.z), 2.6, 0xff8a20, 0.45, 0.4);
          this.fx.ring(at(e.pos.x, e.pos.z), 1.4, 0xffe080, 0.35, 0.3);
          this.fx.sparksAt(at(e.pos.x, e.pos.z, 0.8), new THREE.Vector3(0, 1.4, 0), 26, 0xffa040);
          break;
        case 'overpower': sfx.overpower(); break;
        case 'windup': if (this.enemies.get(e.id)?.type === 'brute') sfx.windup(); break;
        case 'hurt': sfx.hurt(); buzz(40); this.playerFlash = 0.15; this.fx.kick(0.35); this.fx.text(at(p.pos.x, p.pos.z), `-${e.damage}`, 'hurt');
          if (p.action.kind === 'none' && !p.blocking) once(this.player, 'Hit_A', 0.05, 1.5);
          break;
        case 'blocked': sfx.blocked(); buzz(12); this.fx.kick(0.15); this.fx.sparksAt(at(p.pos.x, p.pos.z, 1.1), new THREE.Vector3(0, 0, -1), 5, 0xc8d8ff);
          once(this.player, 'Block_Hit', 0.04, 1.6); break;
        case 'parry':
          sfx.parry(); buzz([15, 30, 25]);
          this.fx.ring(at(p.pos.x, p.pos.z), 1.2, 0xfff2a0, 0.45, 0.16);
          this.fx.ring(at(e.pos.x, e.pos.z), 0.9, 0xffd040, 0.5, 0.12);
          this.fx.sparksAt(at((p.pos.x + e.pos.x) / 2, (p.pos.z + e.pos.z) / 2, 1.2), new THREE.Vector3(0, 1, 0), 18, 0xfff6c0);
          this.fx.text(at(p.pos.x, p.pos.z), 'PARRY!', 'parry');
          this.fx.kick(0.3);
          hitstop = Math.max(hitstop, 0.08); slowmo = true;
          break;
        case 'campCleared': sfx.clear(); this.cheer = true; break;
        case 'xp': this.fx.text(at(e.pos.x, e.pos.z, 0.6), `+${e.amount} XP`, 'xp'); break;
        case 'levelUp': sfx.ding(); buzz([20, 40, 60]); this.fx.ding(at(p.pos.x, p.pos.z, 0)); this.cheer = true; break;
        case 'bossRises': sfx.bossRises(); buzz([80, 60, 120]); this.fx.kick(0.6); this.fx.ring(at(e.pos.x, e.pos.z), 3, 0x8a2aff, 1, 0.3); break;
        case 'bossDown': this.fx.kick(0.8); this.fx.ring(at(e.pos.x, e.pos.z), 3.5, 0xffd040, 0.9, 0.35); break;
        case 'die': sfx.die(); buzz([60, 40, 120]); break;
      }
    }
    return { hitstop, slowmo };
  }

  /** Projectiles: icy Frost Bolts, crossbow bolts (the arrow model) and fireballs, each with a little trail. */
  private drawShots(prev: State, cur: State, alpha: number, dt: number) {
    const seen = new Set<number>();
    for (const sh of cur.shots) {
      seen.add(sh.id);
      let o = this.shots.get(sh.id);
      if (!o) { o = this.makeShot(sh); this.shots.set(sh.id, o); this.scene.add(o); }
      const p0 = prev.shots.find(x => x.id === sh.id) ?? sh;
      o.position.set(p0.pos.x + (sh.pos.x - p0.pos.x) * alpha, 1.1, p0.pos.z + (sh.pos.z - p0.pos.z) * alpha);
      o.rotation.y = Math.atan2(sh.vel.x, sh.vel.z);
      o.rotation.z += dt * 8;
      if (Math.random() < 0.6) this.fx.sparksAt(o.position.clone(), new THREE.Vector3(-sh.vel.x, 0, -sh.vel.z).normalize().multiplyScalar(0.2), 1,
        sh.kind === 'frost' ? 0xbfe8ff : sh.kind === 'fireball' ? 0xffa040 : 0xfff0c0);
    }
    for (const [id, o] of this.shots) if (!seen.has(id)) { this.scene.remove(o); this.shots.delete(id); }
  }

  private makeShot(sh: Shot): THREE.Object3D {
    if (sh.kind === 'bolt') {
      const g = new THREE.Group(), arrow = makeProp('arrow');
      arrow.scale.setScalar(1.6); arrow.rotation.x = Math.PI / 2; g.add(arrow);
      if (sh.mine) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
      return g;
    }
    const colour = sh.kind === 'frost' ? 0x3a9cff : 0xff7a20, core = sh.kind === 'frost' ? 0xbfe8ff : 0xffe080;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(sh.kind === 'fireball' ? 0.32 : 0.2, 0), new THREE.MeshBasicMaterial({ color: core })));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(sh.kind === 'fireball' ? 0.55 : 0.36, 12, 8), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
    return g;
  }

  /** Overpower's shockwave the moment it lands (the sword trail covers every swing). */
  impacts(prev: State, cur: State) {
    const a = cur.player.action, b = prev.player.action, pos = new THREE.Vector3(cur.player.pos.x, 0, cur.player.pos.z);
    if (a.kind === 'overpower' && a.hit && !(b.kind === 'overpower' && b.hit)) this.fx.ring(pos, 1.5, 0xffc040, 0.35, 0.16);
  }
}
