// One-thumb touch controls. Strike doubles as the movement wheel: tap it to swing, hold it still to keep the combo
// going, or press and drag it to walk that way. Dragging anywhere else on the screen also moves (a floating stick
// appears under your thumb). Keyboard for testing on a computer (WASD move, J strike, K block,
// L charge, Space overpower, U Thunderclap).
import type { Input, Vec } from '../engine/types';

/** Pixels the thumb must move before the warrior runs (then always at full speed). */
const STICK_DEAD = 8;
const STICK_R = 56; // px the knob can travel

export class Controls {
  private move: Vec = { x: 0, z: 0 };
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private held = { block: false, strike: false };
  private pressed = { charge: false, overpower: false, strike: false, block: false, thunderclap: false };
  // Strike's wheel: 'pending' until the thumb either lifts (a tap), stays put (a held combo) or drags (walking).
  private wheel: { id: number; x: number; y: number; t: number; mode: 'pending' | 'hold' | 'move' } | null = null;
  private wheelMove: Vec = { x: 0, z: 0 };
  private keys = new Set<string>();
  onFirstTouch: () => void = () => {};

  constructor(zone: HTMLElement, private base: HTMLElement, private knob: HTMLElement, buttons: Record<'strike' | 'block' | 'charge' | 'overpower' | 'thunderclap', HTMLElement>) {
    zone.addEventListener('pointerdown', e => this.stickDown(e));
    window.addEventListener('pointermove', e => this.stickMove(e));
    window.addEventListener('pointerup', e => this.stickUp(e));
    window.addEventListener('pointercancel', e => this.stickUp(e));
    this.setupWheel(buttons.strike);
    for (const [name, el] of Object.entries(buttons) as [keyof typeof buttons, HTMLElement][]) {
      if (name === 'strike') continue;
      const down = (e: PointerEvent) => {
        e.preventDefault(); this.onFirstTouch();
        el.setPointerCapture(e.pointerId);
        el.classList.add('down');
        if (name === 'block') { this.held.block = true; this.pressed.block = true; } else this.pressed[name] = true;
      };
      const up = () => { el.classList.remove('down'); if (name === 'block') this.held.block = false; };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    }
    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      this.onFirstTouch();
      this.keys.add(e.code);
      if (e.code === 'KeyL') this.pressed.charge = true;
      if (e.code === 'KeyK') this.pressed.block = true;
      if (e.code === 'KeyU') this.pressed.thunderclap = true;
      if (e.code === 'Space' || e.code === 'KeyI') this.pressed.overpower = true;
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
      if (w.mode === 'pending') this.pressed.strike = true; // a tap: one swing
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
    this.base.style.left = `${e.clientX}px`; this.base.style.top = `${e.clientY}px`;
    this.base.classList.add('on');
    this.setKnob(0, 0);
  }

  private stickMove(e: PointerEvent) {
    if (e.pointerId !== this.stickId) return;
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
    this.release();
  }

  private release() {
    this.stickId = null; this.move = { x: 0, z: 0 };
    this.base.classList.remove('on');
  }

  /** Let go of everything: the stick, a drag on Strike, held buttons and keys (the window lost focus, or the app went
   *  to the background, so no lift or key-up will come). */
  private releaseAll() {
    this.keys.clear(); this.held.block = this.held.strike = false; this.release();
    this.wheel = null; this.wheelMove = { x: 0, z: 0 };
    document.querySelectorAll('#buttons .down, #buttons .steer').forEach(el => el.classList.remove('down', 'steer'));
  }

  private setKnob(dx: number, dy: number) { this.knob.style.transform = `translate(${dx}px, ${dy}px)`; }

  /** This tick's input. Taps on Charge and Overpower are kept until a tick uses them. */
  read(): Input {
    // Strike held still for a moment keeps the combo going.
    if (this.wheel?.mode === 'pending' && performance.now() - this.wheel.t > 200) { this.wheel.mode = 'hold'; this.held.strike = true; }
    let { x, z } = this.wheel?.mode === 'move' ? this.wheelMove : this.move;
    const k = this.keys;
    if (k.size) {
      const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const kz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); x = kx / l; z = kz / l; }
    }
    const input: Input = {
      move: { x, z },
      strike: this.held.strike || this.pressed.strike || k.has('KeyJ'),
      block: this.held.block || k.has('KeyK'),
      blockTap: this.pressed.block,
      charge: this.pressed.charge,
      overpower: this.pressed.overpower,
      rageAbility: this.pressed.thunderclap,
    };
    this.pressed.charge = this.pressed.overpower = this.pressed.strike = this.pressed.block = this.pressed.thunderclap = false;
    return input;
  }
}
