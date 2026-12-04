// The loop: a fixed 60 Hz simulation with rendering interpolated between ticks (smooth on 90/120 Hz screens too),
// plus hit-stop (the world freezes for a beat on a big hit) and slow motion after a parry.
import { enterRoom, newGame, step, threat } from './engine/sim';
import { BLOCK, CHARGE, OVERPOWER, PLAYER, TICK } from './engine/tuning';
import type { State } from './engine/types';
import { buzz, sfx, unlockAudio } from './ui/audio';
import { Controls } from './ui/input';
import { ABILITIES, ICONS, SLOTS, STRIKE, assign, loadLayout, saveLayout, type Ability } from './ui/layout';
import { loadModels } from './ui/models';
import { View } from './ui/view';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const overlay = $('overlay'), fade = $('fade'), banner = $('banner');
const hpFill = $('hpfill'), hpText = $('hptext'), roomLabel = $('room');
const bOp = $('b-overpower'), bCharge = $('b-charge'), bBlock = $('b-block'), bStrike = $('b-strike');
const abilityBtn: Record<Ability, HTMLElement> = { block: bBlock, charge: bCharge, overpower: bOp };
// Fill the buttons from the shared icons, then place them in the player's chosen slots.
bStrike.innerHTML = `${ICONS.strike}<span>Strike</span>`;
for (const a of ABILITIES) abilityBtn[a.id].insertAdjacentHTML('beforeend', `${ICONS[a.id]}<span${a.id === 'block' ? ' id="blocklabel"' : ''}>${a.name}</span>`);
const blockLabel = $('blocklabel');
const at = (el: HTMLElement, x: number, y: number) => { el.style.left = `${x}px`; el.style.bottom = `${y}px`; };
let layout = loadLayout();
function placeButtons() {
  at(bStrike, STRIKE.x, STRIKE.y);
  const cluster = $('buttons');
  cluster.querySelectorAll('.empty-slot').forEach(e => e.remove());
  SLOTS.forEach((p, i) => {
    const a = layout[i];
    if (a) { at(abilityBtn[a], p.x, p.y); abilityBtn[a].style.display = ''; return; }
    const e = document.createElement('div'); e.className = 'empty-slot'; at(e, p.x, p.y); cluster.appendChild(e);
  });
  for (const a of ABILITIES) if (!layout.includes(a.id)) abilityBtn[a.id].style.display = 'none';
}
placeButtons();

document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

declare global { interface Window { __game?: () => State; __set?: (fn: (s: State) => void) => void; __room?: (n: number) => void } }

async function start() {
  overlay.classList.add('on');
  overlay.innerHTML = '<h1>Warrior</h1><div class="bar"><i id="load"></i></div>';
  await loadModels(import.meta.env.BASE_URL, (d, t) => { $('load').style.width = `${d / t * 100}%`; });

  const view = new View(canvas, $('pops'));
  const controls = new Controls($('stickzone'), $('stick'), $('knob'), { strike: $('b-strike'), block: bBlock, charge: bCharge, overpower: bOp });
  controls.onFirstTouch = unlockAudio;
  const resize = () => view.resize(innerWidth, innerHeight);
  addEventListener('resize', resize); resize();

  let seed = (Date.now() % 100000) + 1;
  let state = newGame(seed), prev = state;
  let cued = -1;
  let acc = 0, hitstop = 0, slowmo = 0, paused = true, transitioning = false;
  view.reset(state);
  if (location.hash.includes('autotest')) { window.__game = () => state; window.__set = fn => { fn(state); prev = state; }; window.__room = n => { state = enterRoom(state, n).state; prev = state; view.reset(state); }; }

  const showBanner = (text: string) => { banner.textContent = text; banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show'); };

  const pauseBtn = $('pause');
  // The start screen: just the title and Start run.
  const title = () => {
    paused = true;
    pauseBtn.classList.add('hidden');
    overlay.innerHTML = '<h1>Warrior</h1><button id="go">Start run</button>';
    overlay.classList.add('on');
    $('go').addEventListener('click', () => {
      unlockAudio();
      seed++; state = newGame(seed); prev = state; view.reset(state);
      overlay.classList.remove('on'); pauseBtn.classList.remove('hidden'); paused = false; showBanner('Room 1');
    });
  };
  title();
  pauseBtn.addEventListener('click', () => {
    if (paused || state.phase === 'dead') return;
    paused = true;
    pauseMenu();
  });
  function pauseMenu() {
    overlay.innerHTML = '<h1>Paused</h1><button id="resume">Resume</button><button id="abilities" class="alt">Abilities</button><button id="quit" class="alt">Quit run</button>';
    overlay.classList.add('on');
    $('resume').addEventListener('click', () => { overlay.classList.remove('on'); paused = false; last = performance.now(); });
    $('abilities').addEventListener('click', () => abilitiesScreen(0));
    $('quit').addEventListener('click', title);
  }
  // Abilities: the cluster as it appears in play. Tap a slot, then pick what goes in it.
  function abilitiesScreen(sel: number) {
    const slotHtml = (a: Ability | null, i: number) => {
      const p = SLOTS[i], style = `left:${p.x}px;bottom:${p.y}px`;
      const cls = a ? `slot btn ${a === 'block' ? 'block' : a === 'charge' ? 'charge' : 'op ready'}` : 'slot empty';
      return `<div role="button" tabindex="0" class="${cls}${i === sel ? ' sel' : ''}" data-slot="${i}" style="${style}">${a ? `${ICONS[a]}<span>${ABILITIES.find(x => x.id === a)!.name}</span>` : '<span>Empty</span>'}</div>`;
    };
    const current = layout[sel];
    overlay.innerHTML = `<h1>Abilities</h1>
      <div class="editor"><div class="slot btn strike" style="left:${STRIKE.x}px;bottom:${STRIKE.y}px">${ICONS.strike}<span>Strike</span></div>${layout.map(slotHtml).join('')}</div>
      <div class="picks">${ABILITIES.map(a => `<button data-pick="${a.id}" class="${current === a.id ? 'on' : ''}">${ICONS[a.id]}${a.name}</button>`).join('')}<button data-pick="" class="${current ? '' : 'on'}">Empty</button></div>
      <button id="back">Done</button>`;
    overlay.querySelectorAll<HTMLElement>('[data-slot]').forEach(b => b.addEventListener('click', () => abilitiesScreen(Number(b.dataset.slot))));
    overlay.querySelectorAll<HTMLElement>('[data-pick]').forEach(b => b.addEventListener('click', () => {
      layout = assign(layout, sel, (b.dataset.pick || null) as Ability | null);
      saveLayout(layout); placeButtons(); abilitiesScreen(sel);
    }));
    $('back').addEventListener('click', pauseMenu);
  }
  // Pause by itself when the app goes to the background.
  document.addEventListener('visibilitychange', () => { if (document.hidden && !paused && state.phase !== 'dead') pauseBtn.click(); });

  const nextRoom = () => {
    transitioning = true;
    fade.classList.add('on');
    setTimeout(() => {
      // A breather between rooms: a quarter of your health back.
      state = enterRoom(state, state.room + 1, Math.min(PLAYER.hp, state.player.hp + 25)).state; prev = state;
      view.reset(state);
      fade.classList.remove('on');
      showBanner(`Room ${state.room + 1}`);
      transitioning = false;
    }, 320);
  };

  const died = () => {
    setTimeout(() => {
      paused = true;
      pauseBtn.classList.add('hidden');
      overlay.innerHTML = `<h1>You fell</h1><p>You reached room ${state.room + 1}.</p><button id="go">Start run</button>`;
      overlay.classList.add('on');
      $('go').addEventListener('click', () => {
        seed++; state = newGame(seed); prev = state; view.reset(state);
        overlay.classList.remove('on'); pauseBtn.classList.remove('hidden'); paused = false; showBanner('Room 1');
      });
    }, 1400);
  };

  let last = performance.now();
  const frame = (now: number) => {
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let animDt = 0;
    if (!paused && !transitioning) {
      if (hitstop > 0) hitstop -= realDt;
      else {
        const scale = slowmo > 0 ? BLOCK.slowmoScale : 1;
        slowmo = Math.max(0, slowmo - realDt);
        acc += realDt * scale; animDt = realDt * scale;
        while (acc >= TICK) {
          prev = state;
          const r = step(state, controls.read());
          state = r.state;
          acc -= TICK;
          view.impacts(prev, state);
          const fx = view.handle(r.events, state);
          if (fx.slowmo) slowmo = BLOCK.slowmo;
          for (const e of r.events) {
            if (e.type === 'exit') nextRoom();
            if (e.type === 'die') died();
            if (e.type === 'hurt') { document.body.classList.remove('hurt'); void document.body.offsetWidth; document.body.classList.add('hurt'); }
            if (e.type === 'clear') showBanner('Cleared!');
          }
          if (fx.hitstop > 0) { hitstop = fx.hitstop; acc = Math.min(acc, TICK * 0.5); break; }
          if (transitioning) break;
        }
      }
    }
    view.render(prev, state, Math.min(1, acc / TICK), animDt, realDt);
    // HUD.
    const p = state.player, hp = Math.max(0, p.hp);
    hpFill.style.width = `${hp}%`; hpText.textContent = String(Math.ceil(hp));
    hpFill.parentElement!.classList.toggle('low', hp < 30);
    roomLabel.textContent = `Room ${state.room + 1}`;
    bCharge.style.setProperty('--cd', String(p.chargeCd / CHARGE.cooldown));
    bCharge.classList.toggle('cooling', p.chargeCd > 0);
    bOp.classList.toggle('ready', p.overpowerT > 0);
    bOp.style.setProperty('--left', String(p.overpowerT / OVERPOWER.window));
    // The Block cue: a ring closes in as an attack winds up, and the button flashes NOW inside the parry window.
    const th = state.phase === 'fight' ? threat(state) : null;
    bBlock.classList.toggle('cueing', !!th);
    bBlock.classList.toggle('now', !!th?.now);
    bBlock.style.setProperty('--k', th ? String(Math.min(1, Math.max(0, (th.total - th.left) / (th.total - BLOCK.parryWindow)))) : '0');
    blockLabel.textContent = th?.now ? 'NOW' : 'Block';
    view.marker(th?.id ?? null, !!th?.now);
    if (th?.now && cued !== th.id) { cued = th.id; sfx.cue(); buzz(8); }
    if (!th) cued = -1;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void start();

// Installable and playable offline (production builds only).
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && import.meta.env.PROD) {
  // Check for a new version on every launch; when one takes over, reload once so it shows straight away.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}
