// One-thumb touch controls. The big Charge button doubles as the movement wheel: tap it to Charge, or press and drag
// it to walk that way. Dragging anywhere else below the top of his head also moves (a floating stick appears under
// your thumb); swiping left or right above him turns the camera round him instead (he stays put). The ability buttons are taps. Keyboard for testing on a computer (WASD move, J attack, 1–7 the
// abilities in ABILITY_IDS order, O the style button).
import type { Input, Vec } from '../engine/types';
import { ABILITY_IDS, type AbilityId } from '../engine/tuning';

/** How far the camera turns for a swipe across the whole screen (radians). */
export const LOOK_SWIPE = Math.PI * 1.1;
/** Pixels the thumb must move before the warrior runs (then always at full speed). */
const STICK_DEAD = 8;
const STICK_R = 56; // px the knob can travel

export class Controls {
  private move: Vec = { x: 0, z: 0 };
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private held = { strike: false };
  private pressed = { style: false, strike: false };
  private ability: AbilityId | null = null; // (the last tapped, kept until a tick uses it)
  private target: number | null = null; // (an enemy tapped, kept until a tick uses it)
  private tapAt = { x: 0, y: 0, t: 0 };
  /** A tap on the world (not a drag): the enemy there, if any (main.ts finds it on screen). */
  enemyAt: (x: number, y: number) => number | null = () => null;
  /** A tap on the world: a quest giver there? (main.ts speaks to them and says so; then it's not a tap on an enemy.) */
  npcAt: (x: number, y: number) => boolean = () => false;
  /** The screen height above which a drag turns the camera (the top of his head; main.ts finds it on screen). */
  lookAbove: () => number = () => innerHeight * 0.45;
  /** Called with how far to turn the camera (radians) as a swipe above him goes. */
  onLook: (dYaw: number) => void = () => {};
  private looking = false; private lookX = 0;
  // Strike's wheel: 'pending' until the thumb either lifts (a tap), stays put (a held combo) or drags (walking).
  private wheel: { id: number; x: number; y: number; t: number; mode: 'pending' | 'hold' | 'move' } | null = null;
  private wheelMove: Vec = { x: 0, z: 0 };
  private keys = new Set<string>();
  onFirstTouch: () => void = () => {};

  /** The class's moves, for the keys 1–8, and the big button's (Charge, or the Archer's Arcane Shot). */
  keyIds: readonly AbilityId[] = ABILITY_IDS;
  big: AbilityId = 'charge';
  constructor(zone: HTMLElement, private base: HTMLElement, private knob: HTMLElement, buttons: Partial<Record<'big' | 'style' | AbilityId, HTMLElement>>) {
    zone.addEventListener('pointerdown', e => this.stickDown(e));
    window.addEventListener('pointermove', e => this.stickMove(e));
    window.addEventListener('pointerup', e => this.stickUp(e));
    window.addEventListener('pointercancel', e => this.stickUp(e));
    this.setupWheel(buttons.big!);
    for (const [name, el] of Object.entries(buttons) as [keyof typeof buttons, HTMLElement][]) {
      if (name === 'big') continue;
      const down = (e: PointerEvent) => {
        e.preventDefault(); this.onFirstTouch();
        el.setPointerCapture(e.pointerId);
        el.classList.add('down');
        if (name === 'style') this.pressed.style = true; else this.ability = name;
      };
      const up = () => { el.classList.remove('down'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    }
    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      this.onFirstTouch();
      this.keys.add(e.code);
      const n = Number(e.key);
      if (n >= 1 && n <= this.keyIds.length) this.ability = this.keyIds[n - 1];
      if (e.code === 'KeyJ') this.pressed.strike = true;
      if (e.code === 'KeyO') this.pressed.style = true;
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.releaseAll());
    // Going to the background (minimising): a finger on the screen then never lifts as far as the game knows, so let
    // go of everything, or he'd walk off on his own once you're back.
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  private setupWheel(el: HTMLElement) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); this.onFirstTouch();
      el.setPointerCapture(e.pointerId);
      el.classList.add('down');
      this.wheel = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), mode: 'pending' };
    });
    el.addEventListener('pointermove', e => {
      const w = this.wheel;
      if (!w || e.pointerId !== w.id) return;
      const dx = e.clientX - w.x, dy = e.clientY - w.y, d = Math.hypot(dx, dy);
      if (w.mode !== 'move' && d > 14) { w.mode = 'move'; this.held.strike = false; el.classList.add('steer'); }
      if (w.mode !== 'move') return;
      const m = 1; // (once it's steering, full speed: a nudge is a run)
      this.wheelMove = { x: dx / (d || 1) * m, z: dy / (d || 1) * m };
      const k = Math.min(d, 26) / (d || 1);
      // The icon stays put; the button tilts towards the thumb and an arc on its rim points the way you're going.
      el.style.setProperty('--tx', (dx * k / 26).toFixed(3)); el.style.setProperty('--ty', (dy * k / 26).toFixed(3));
      el.style.setProperty('--wa', `${Math.atan2(dx, -dy) * 180 / Math.PI}deg`); el.style.setProperty('--wm', String(m));
    });
    const up = (e: PointerEvent) => {
      const w = this.wheel;
      if (!w || e.pointerId !== w.id) return;
      if (w.mode !== 'move') this.ability = this.big; // a tap (not a drag): Charge (the Archer: Arcane Shot)
      this.wheel = null; this.held.strike = false; this.wheelMove = { x: 0, z: 0 };
      el.classList.remove('down', 'steer'); for (const v of ['--tx', '--ty', '--wa', '--wm']) el.style.removeProperty(v);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  private stickDown(e: PointerEvent) {
    if (this.stickId !== null) return;
    this.onFirstTouch();
    this.stickId = e.pointerId;
    this.origin = { x: e.clientX, y: e.clientY };
    this.tapAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    // (Above him: a swipe turns the camera, no stick.)
    if (e.clientY < this.lookAbove()) { this.looking = true; this.lookX = e.clientX; return; }
    this.base.style.left = `${e.clientX}px`; this.base.style.top = `${e.clientY}px`;
    this.base.classList.add('on');
    this.setKnob(0, 0);
  }

  private stickMove(e: PointerEvent) {
    if (e.pointerId !== this.stickId) return;
    if (this.looking) { this.onLook((e.clientX - this.lookX) / innerWidth * LOOK_SWIPE); this.lookX = e.clientX; return; }
    let dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    // Dragging past the edge pulls the stick along, so you never run out of room.
    if (d > STICK_R) {
      const over = d - STICK_R;
      this.origin.x += dx / d * over; this.origin.y += dy / d * over;
      this.base.style.left = `${this.origin.x}px`; this.base.style.top = `${this.origin.y}px`;
      dx = e.clientX - this.origin.x; dy = e.clientY - this.origin.y;
    }
    this.setKnob(dx, dy);
    // A small dead zone (a few pixels, so a resting thumb doesn't wander), then full speed: however far you push it,
    // a nudge is a run.
    const mag = Math.hypot(dx, dy) < STICK_DEAD ? 0 : 1;
    const l = Math.hypot(dx, dy) || 1;
    this.move = { x: dx / l * mag, z: dy / l * mag };
  }

  private stickUp(e: PointerEvent) {
    if (e.pointerId !== this.stickId) return;
    // A tap (hardly moved, quickly lifted) on an enemy: target it.
    if (Math.hypot(e.clientX - this.tapAt.x, e.clientY - this.tapAt.y) < 14 && performance.now() - this.tapAt.t < 350) {
      if (!this.npcAt(e.clientX, e.clientY)) {
        const id = this.enemyAt(e.clientX, e.clientY);
        if (id !== null) this.target = id;
      }
    }
    this.release();
  }

  private release() {
    this.stickId = null; this.move = { x: 0, z: 0 }; this.looking = false;
    this.base.classList.remove('on');
  }

  /** Let go of everything: the stick, a drag on Strike, held buttons and keys (the window lost focus, or the app went
   *  to the background, so no lift or key-up will come). */
  private releaseAll() {
    this.keys.clear(); this.held.strike = false; this.release();
    this.wheel = null; this.wheelMove = { x: 0, z: 0 };
    document.querySelectorAll('#buttons .down, #buttons .steer').forEach(el => el.classList.remove('down', 'steer'));
  }

  private setKnob(dx: number, dy: number) { this.knob.style.transform = `translate(${dx}px, ${dy}px)`; }

  /** This tick's input. Taps are kept until a tick uses them. */
  read(): Input {
    let { x, z } = this.wheel?.mode === 'move' ? this.wheelMove : this.move;
    const k = this.keys;
    if (k.size) {
      const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const kz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); x = kx / l; z = kz / l; }
    }
    const input: Input = {
      move: { x, z },
      strike: this.pressed.strike,
      ability: this.ability,
      swap: this.pressed.style,
      target: this.target,
    };
    this.pressed.style = this.pressed.strike = false; this.ability = null; this.target = null;
    return input;
  }
}
