// One-thumb touch controls: drag anywhere above the buttons to move (a floating stick appears under your thumb); the
// buttons sit in one row at the bottom centre. Keyboard for testing on a computer (WASD move, J strike, K block,
// L charge, Space overpower).
import type { Input, Vec } from '../engine/types';

const STICK_R = 56; // px the knob can travel

export class Controls {
  private move: Vec = { x: 0, z: 0 };
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private held = { block: false, strike: false };
  private pressed = { charge: false, overpower: false };
  private keys = new Set<string>();
  onFirstTouch: () => void = () => {};

  constructor(zone: HTMLElement, private base: HTMLElement, private knob: HTMLElement, buttons: Record<'strike' | 'block' | 'charge' | 'overpower', HTMLElement>) {
    zone.addEventListener('pointerdown', e => this.stickDown(e));
    window.addEventListener('pointermove', e => this.stickMove(e));
    window.addEventListener('pointerup', e => this.stickUp(e));
    window.addEventListener('pointercancel', e => this.stickUp(e));
    for (const [name, el] of Object.entries(buttons) as [keyof typeof buttons, HTMLElement][]) {
      const down = (e: PointerEvent) => {
        e.preventDefault(); this.onFirstTouch();
        el.setPointerCapture(e.pointerId);
        el.classList.add('down');
        if (name === 'block' || name === 'strike') this.held[name] = true; else this.pressed[name] = true;
      };
      const up = () => { el.classList.remove('down'); if (name === 'block' || name === 'strike') this.held[name] = false; };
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
      if (e.code === 'Space' || e.code === 'KeyI') this.pressed.overpower = true;
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.held.block = this.held.strike = false; this.release(); });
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
    // A small dead zone, then full speed quickly: most of the throw is "run".
    const m = Math.min(1, Math.hypot(dx, dy) / STICK_R), mag = m < 0.15 ? 0 : Math.min(1, (m - 0.15) / 0.55);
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

  private setKnob(dx: number, dy: number) { this.knob.style.transform = `translate(${dx}px, ${dy}px)`; }

  /** This tick's input. Taps on Charge and Overpower are kept until a tick uses them. */
  read(): Input {
    let { x, z } = this.move;
    const k = this.keys;
    if (k.size) {
      const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const kz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); x = kx / l; z = kz / l; }
    }
    const input: Input = {
      move: { x, z },
      strike: this.held.strike || k.has('KeyJ'),
      block: this.held.block || k.has('KeyK'),
      charge: this.pressed.charge,
      overpower: this.pressed.overpower,
    };
    this.pressed.charge = this.pressed.overpower = false;
    return input;
  }
}
