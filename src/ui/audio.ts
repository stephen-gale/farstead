// Synthesised sound effects (Web Audio), so there's nothing to download. Starts on the first touch.
let ctx: AudioContext | null = null;
let master: GainNode;
let noise: AudioBuffer;

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.6;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function burst(filter: BiquadFilterType, from: number, to: number, dur: number, vol: number, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur);
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur);
}

export const sfx = {
  swing(step: number) { burst('bandpass', 900 + step * 200, 3500, 0.13, 0.25, 1.5); },
  hit(heavy: boolean) {
    burst('lowpass', heavy ? 2200 : 3000, 200, heavy ? 0.22 : 0.12, heavy ? 0.9 : 0.6);
    tone('sine', heavy ? 140 : 190, 45, heavy ? 0.25 : 0.14, heavy ? 0.9 : 0.6);
  },
  kill() { burst('lowpass', 1800, 120, 0.35, 0.5); tone('triangle', 120, 40, 0.3, 0.5); },
  charge() { burst('bandpass', 300, 1600, 0.35, 0.4, 0.8); },
  chargeHit() { burst('lowpass', 1500, 80, 0.4, 1); tone('sine', 90, 30, 0.4, 1); },
  blocked() { tone('square', 520, 380, 0.08, 0.15); burst('highpass', 2500, 1200, 0.1, 0.35); },
  parry() {
    // A bright metallic ring: detuned partials over a sharp crack.
    burst('highpass', 4000, 2000, 0.06, 0.8);
    for (const [f, v] of [[1180, 0.25], [1767, 0.18], [2490, 0.12], [3320, 0.08]]) tone('triangle', f, f * 0.98, 0.7, v);
  },
  overpower() { burst('bandpass', 400, 2500, 0.16, 0.5, 1.2); },
  hurt() { burst('lowpass', 900, 150, 0.2, 0.7); tone('sawtooth', 160, 90, 0.18, 0.15); },
  /** The parry window opening: a short bright tick. */
  cue() { tone('sine', 1320, 1320, 0.06, 0.12); },
  windup() { tone('sine', 220, 330, 0.25, 0.06); },
  /** Level-up: our own fanfare, a bright rising arpeggio over a warm chord, with a shimmer on top. */
  ding() {
    [392, 523, 659, 784, 1047].forEach((f, k) => tone('triangle', f, f, 0.5, 0.2, k * 0.07));
    [523, 659, 784].forEach(f => tone('sine', f, f, 1.4, 0.12, 0.35));
    for (let k = 0; k < 6; k++) tone('sine', 2093 + k * 180, 2093 + k * 180, 0.25, 0.04, 0.4 + k * 0.06);
  },
  twang() { tone('triangle', 220, 140, 0.09, 0.18); burst('highpass', 3000, 1500, 0.06, 0.12); },
  fireball() { burst('lowpass', 600, 1800, 0.4, 0.35); },
  thunderclap() { burst('lowpass', 1800, 60, 0.9, 1.2); tone('sine', 90, 35, 0.7, 0.9); burst('highpass', 4000, 1500, 0.25, 0.4, 1); },
  noRage() { tone('square', 180, 140, 0.08, 0.05); },
  zap() { burst('highpass', 3000, 6000, 0.12, 0.35, 2); tone('square', 1200, 300, 0.08, 0.05); },
  shrine() { [523, 659, 784, 1047].forEach((f, k) => tone('sine', f, f, 0.6, 0.12, k * 0.07)); burst('bandpass', 800, 3000, 0.6, 0.2, 2); },
  drop() { tone('sine', 880, 1320, 0.25, 0.12); tone('triangle', 1320, 1760, 0.3, 0.08, 0.08); },
  pickup() { tone('triangle', 660, 990, 0.12, 0.12); tone('triangle', 990, 1320, 0.15, 0.1, 0.06); },
  blast() { burst('lowpass', 2000, 100, 0.6, 1); tone('sine', 120, 40, 0.5, 0.8); },
  pick() { tone('triangle', 660, 990, 0.12, 0.2); },
  /** The Chieftain rising: a low rumble and a horn-like swell. */
  bossRises() { burst('lowpass', 300, 60, 1.6, 0.9); tone('sawtooth', 82, 98, 1.4, 0.18); tone('sawtooth', 123, 147, 1.4, 0.1); },
  clear() { [523, 659, 784, 1047].forEach((f, k) => tone('triangle', f, f, 0.35, 0.18, k * 0.09)); },
  die() { tone('sawtooth', 300, 60, 1.0, 0.25); burst('lowpass', 800, 80, 0.8, 0.5); },
};

/** Short buzzes on Android (ignored where unsupported). */
export function buzz(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}
