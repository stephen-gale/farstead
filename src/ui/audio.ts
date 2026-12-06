// Sound: recorded effects from Kenney's CC0 Impact Sounds and RPG Audio packs (public/sounds/: hits, blocks,
// parries, thuds, footsteps, leather and coins), layered with synthesised whooshes, rumbles and chimes (Web Audio)
// for what the packs don't have. A short reverb gives the hits some space. Starts on the first touch.
let ctx: AudioContext | null = null;
let master: GainNode;
let reverb: GainNode; // send to the reverb
let noise: AudioBuffer;
const VOLUME = 0.6;

/** Mute: all the game's sound off (remembered between visits). */
let muted = (() => { try { return localStorage.getItem('warrior-muted') === '1'; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(on: boolean) {
  muted = on;
  try { localStorage.setItem('warrior-muted', on ? '1' : '0'); } catch { /* storage unavailable */ }
  if (ctx) master.gain.setTargetAtTime(on ? 0 : VOLUME, ctx.currentTime, 0.02);
}

/** Each sound and its recorded variations (one is picked at random each time). */
const SAMPLES: Record<string, string[]> = {
  punch: [0, 1, 2, 3, 4].map(k => `impact_punch_medium_00${k}`),
  punchHeavy: [0, 1, 2, 3, 4].map(k => `impact_punch_heavy_00${k}`),
  plate: [0, 1, 2, 3, 4].map(k => `impact_plate_medium_00${k}`),
  plateHeavy: [0, 1, 2].map(k => `impact_plate_heavy_00${k}`),
  metal: [0, 1, 2, 3, 4].map(k => `impact_metal_medium_00${k}`),
  metalHeavy: [0, 1, 2].map(k => `impact_metal_heavy_00${k}`),
  bell: [0, 1, 2].map(k => `impact_bell_heavy_00${k}`),
  body: [0, 1, 2, 3, 4].map(k => `impact_soft_heavy_00${k}`),
  stone: [0, 1, 2, 3, 4].map(k => `impact_mining_00${k}`),
  wood: [0, 1, 2].map(k => `impact_wood_heavy_00${k}`),
  step: [0, 1, 2, 3, 4].map(k => `footstep_grass_00${k}`),
  leather: ['handle_small_leather', 'handle_small_leather_2'],
  coins: ['handle_coins', 'handle_coins_2'],
  cloth: ['cloth_1', 'cloth_2', 'cloth_3'],
  belt: ['belt_handle_1'],
  book: ['book_place_1', 'book_flip_1'],
  click: ['metal_click'],
  draw: ['draw_knife_1', 'draw_knife_2'],
  chop: ['chop'],
};
const buffers: Record<string, AudioBuffer[]> = {};
let voices = 0;

/** Load the recordings (in the background; until they arrive, only the synthesised layers play). */
function loadSamples(c: AudioContext) {
  const base = `${import.meta.env.BASE_URL}sounds/`;
  for (const [key, files] of Object.entries(SAMPLES)) {
    buffers[key] = [];
    for (const f of files) {
      fetch(`${base}${f}.ogg`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(buf => { buffers[key].push(buf); }).catch(() => {});
    }
  }
}

/** Play one of a sound's recordings: `vol`, slightly varied pitch, `wet` of it to the reverb. */
function play(key: string, vol: number, { rate = 1, vary = 0.06, wet = 0.15, delay = 0 } = {}) {
  const list = buffers[key];
  if (!ctx || !list?.length || muted || voices >= 16) return; // (at most 16 recordings at once)
  const src = ctx.createBufferSource();
  src.buffer = list[Math.floor(Math.random() * list.length)];
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(g); g.connect(master);
  if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(reverb); }
  voices++; src.onended = () => { voices--; };
  src.start(ctx.currentTime + delay);
}

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : VOLUME;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // A little space round the hits: a short, dark echo (a delay feeding back through a low-pass), far cheaper on a
  // phone than a convolution reverb.
  reverb = ctx.createGain(); reverb.gain.value = 0.5;
  const delay = ctx.createDelay(0.5); delay.delayTime.value = 0.09;
  const fb = ctx.createGain(); fb.gain.value = 0.35;
  const dark = ctx.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 2200;
  reverb.connect(delay).connect(dark).connect(fb).connect(delay);
  dark.connect(master);
  loadSamples(ctx);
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
  /** The swing: a soft, low whoosh (the finisher a little deeper and longer). */
  swing(step: number) { burst('bandpass', step === 2 ? 380 : 520, step === 2 ? 1500 : 1900, step === 2 ? 0.22 : 0.16, 0.16, 0.9); },
  /** A sword hit: a meaty punch (heavy: a heavier one with an armour clank). Recorded only. */
  hit(heavy: boolean) {
    play(heavy ? 'punchHeavy' : 'punch', heavy ? 1.3 : 1.1, { rate: heavy ? 0.9 : 1 });
    if (heavy) play('plate', 0.6, { rate: 0.85 });
  },
  kill() { play('body', 1.2, { rate: 0.85 }); play('cloth', 0.4); },
  charge() { burst('bandpass', 300, 1400, 0.35, 0.25, 0.8); play('belt', 0.6); },
  chargeHit() { play('punchHeavy', 1.4, { rate: 0.8 }); play('wood', 0.9, { rate: 0.75 }); },
  blocked() { play('metal', 1.2, { wet: 0.2 }); play('plate', 0.5); },
  /** A parry: a heavy metal clash and a bright bell ring. */
  parry() { play('metalHeavy', 1.2, { wet: 0.25 }); play('bell', 0.9, { rate: 1.15, wet: 0.35 }); },
  overpower() { burst('bandpass', 380, 1600, 0.2, 0.25, 1); play('draw', 2); },
  hurt() { play('punch', 1.1, { rate: 0.75 }); play('cloth', 0.5); },
  /** A footstep on grass (the view calls this as the warrior walks). */
  step() { play('step', 0.35, { vary: 0.1, wet: 0.05 }); },
  /** Hooves: the footstep, heavier and lower. */
  hoof() { play('step', 0.55, { rate: 0.6, vary: 0.08, wet: 0.05 }); play('wood', 0.12, { rate: 1.6 }); },
  mount() { play('leather', 0.9); play('cloth', 0.5, { delay: 0.04 }); play('belt', 0.5, { delay: 0.08 }); },
  dismount() { play('cloth', 0.6); play('step', 0.5, { rate: 0.8, delay: 0.06 }); },
  /** Menus: putting an item on, learning a talent, a button. */
  equip() { play('belt', 0.6); play('cloth', 0.35, { delay: 0.05 }); },
  sell() { play('coins', 0.8); play('leather', 1); },
  learn() { play('book', 0.6); tone('triangle', 660, 990, 0.12, 0.08, 0.05); },
  /** The parry window opening: a short bright tick. */
  cue() { tone('sine', 1320, 1320, 0.06, 0.12); },
  windup() { tone('sine', 220, 330, 0.25, 0.06); },
  /** Level-up: our own fanfare in the spirit of WoW's: a deep boom, a swelling brass-and-choir major chord that
   *  opens up, a rising run of bells shimmering over it, all in a big reverb. About 3 s. */
  ding() {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    // The boom underneath.
    tone('sine', 110, 40, 0.8, 0.7);
    // Brass: detuned saws through a filter that opens as the chord swells, held, then fading.
    const brass = (f: number, vol: number, at: number, dur: number) => {
      const f2 = ctx!.createBiquadFilter(); f2.type = 'lowpass'; f2.Q.value = 2;
      f2.frequency.setValueAtTime(300, t0 + at); f2.frequency.exponentialRampToValueAtTime(3200, t0 + at + 0.35); f2.frequency.exponentialRampToValueAtTime(1200, t0 + at + dur);
      const g = ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.12); g.gain.setValueAtTime(vol, t0 + at + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      f2.connect(g); g.connect(master); const w = ctx!.createGain(); w.gain.value = 0.5; g.connect(w).connect(reverb);
      for (const d of [-7, 7]) { const o = ctx!.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(f2); o.start(t0 + at); o.stop(t0 + at + dur); }
    };
    // Choir: soft vowels (filtered triangles with a slow vibrato).
    const choir = (f: number, vol: number, at: number, dur: number) => {
      const o = ctx!.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const lfo = ctx!.createOscillator(), depth = ctx!.createGain(); lfo.frequency.value = 5.2; depth.gain.value = f * 0.008; lfo.connect(depth).connect(o.frequency);
      const bp = ctx!.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
      const g = ctx!.createGain(); g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(bp).connect(g); g.connect(master); const w = ctx!.createGain(); w.gain.value = 0.7; g.connect(w).connect(reverb);
      o.start(t0 + at); lfo.start(t0 + at); o.stop(t0 + at + dur); lfo.stop(t0 + at + dur);
    };
    // A quick pickup into the chord, then the chord (C major), lifting to the octave.
    [262, 330, 392].forEach((f, k) => brass(f, 0.07, k * 0.07, 0.35));
    [262, 330, 392, 523].forEach(f => brass(f, 0.075, 0.22, 2.4));
    [131, 196].forEach(f => brass(f, 0.06, 0.22, 2.4));
    [523, 659, 784].forEach(f => choir(f, 0.09, 0.25, 2.6));
    // Bells: a rising run, each with a metallic overtone, shimmering on top.
    [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, k) => {
      const at = 0.3 + k * 0.08;
      tone('triangle', f, f, 1.2, 0.06, at); tone('sine', f * 2.76, f * 2.76, 0.6, 0.02, at);
    });
    burst('highpass', 6000, 9000, 1.6, 0.05, 1); // a fine shimmer of air
  },
  twang() { tone('triangle', 220, 140, 0.09, 0.18); burst('highpass', 3000, 1500, 0.06, 0.12); },
  fireball() { burst('lowpass', 600, 1800, 0.4, 0.35); },
  /** Thunderclap: the slam on stone and wood, a crack, and a long rumble. */
  thunderclap() {
    play('stone', 1.4, { rate: 0.7, wet: 0.4 }); play('wood', 1.1, { rate: 0.6, wet: 0.3 }); play('punchHeavy', 1.1, { rate: 0.6 });
    burst('lowpass', 900, 50, 1.0, 0.45); // the rumble after
  },
  /** Whirlwind: a whoosh for each turn of the blade, rising a little each time. */
  whirlwind(hit: number) { burst('bandpass', 420 + hit * 90, 1500 + hit * 200, 0.28, 0.3, 1.2); play('draw', 0.9, { rate: 1 + hit * 0.08 }); },
  /** A skeleton getting up off the crypt floor: a dry rattle of bones. */
  awaken() { play('wood', 0.45, { rate: 1.9, vary: 0.15 }); play('stone', 0.3, { rate: 1.6, delay: 0.12, vary: 0.2 }); },
  /** A quest item: a soft rising chime (a brighter one for the last). */
  questItem(last: boolean) { tone('sine', 880, 1175, 0.12, 0.08); if (last) [988, 1319, 1568].forEach((f, k) => tone('triangle', f, f, 0.35, 0.09, k * 0.09)); },
  noRage() { tone('square', 180, 140, 0.08, 0.05); },
  zap() { burst('highpass', 3000, 6000, 0.12, 0.35, 2); tone('square', 1200, 300, 0.08, 0.05); },
  shrine() { [523, 659, 784, 1047].forEach((f, k) => tone('sine', f, f, 0.6, 0.12, k * 0.07)); burst('bandpass', 800, 3000, 0.6, 0.2, 2); },
  drop() { tone('sine', 880, 1320, 0.25, 0.12); tone('triangle', 1320, 1760, 0.3, 0.08, 0.08); },
  /** Picking up an item: leather and a jingle, and a little chime. */
  pickup() { play('leather', 1.4); play('coins', 0.3, { delay: 0.04 }); tone('triangle', 990, 1320, 0.15, 0.06, 0.06); },
  blast() { play('stone', 1.2, { rate: 0.8, wet: 0.3 }); burst('lowpass', 900, 60, 0.6, 0.35); },
  pick() { tone('triangle', 660, 990, 0.12, 0.2); },
  /** The Chieftain rising: a low rumble and a horn-like swell. */
  bossRises() { burst('lowpass', 300, 60, 1.6, 0.9); tone('sawtooth', 82, 98, 1.4, 0.18); tone('sawtooth', 123, 147, 1.4, 0.1); },
  clear() { [523, 659, 784, 1047].forEach((f, k) => tone('triangle', f, f, 0.35, 0.18, k * 0.09)); },
  die() { play('body', 1.3, { rate: 0.7, wet: 0.3 }); play('plateHeavy', 0.9, { rate: 0.8, delay: 0.25 }); },
};

/** Short buzzes on Android (ignored where unsupported). */
export function buzz(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}
