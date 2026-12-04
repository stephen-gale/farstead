// The loop: a fixed 60 Hz simulation with rendering interpolated between ticks (smooth on 90/120 Hz screens too),
// plus hit-stop (the world freezes for a beat on a big hit) and slow motion after a parry.
import { mods, perkInfo, xpToNext, type PerkId } from './engine/perks';
import { choose, newGame, step, threat } from './engine/sim';
import { WORLD_SEED, ZONE } from './engine/world';
import { BLOCK, OVERPOWER, TICK, type ClassId } from './engine/tuning';
import guideText from '../docs/guide.md?raw';
import { markdown } from './ui/markdown';
import { perkIcon } from './ui/perkIcons';
import { formatTime, getStats, saveStats, track, trackPerk, trackRunEnd, trackRunStart, trackTime } from './ui/stats';
import type { State } from './engine/types';
import { buzz, sfx, unlockAudio } from './ui/audio';
import { Controls } from './ui/input';
import { ABILITIES, ICONS, MAGE_ICONS, NAMES, SLOTS, STRIKE, assign, loadLayout, saveLayout, type Ability } from './ui/layout';
import { loadModels } from './ui/models';
import { View } from './ui/view';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const overlay = $('overlay'), banner = $('banner');
const hpFill = $('hpfill'), hpText = $('hptext'), lvl = $('lvl'), xpFill = $('xpfill'), rift = $('rift'), riftFill = $('riftfill'), riftText = $('rifttext');
const bOp = $('b-overpower'), bCharge = $('b-charge'), bBlock = $('b-block'), bStrike = $('b-strike');
const abilityBtn: Record<Ability, HTMLElement> = { block: bBlock, charge: bCharge, overpower: bOp };
// The chosen class (Warrior or Mage), remembered between visits.
let cls: ClassId = (() => { try { return localStorage.getItem('warrior-class') === 'mage' ? 'mage' : 'warrior'; } catch { return 'warrior'; } })();
const iconFor = (c: ClassId, a: Ability | 'strike') => (c === 'mage' ? MAGE_ICONS : ICONS)[a];
// Fill the buttons with the class's icons and names (the Mage's spells sit in the Warrior's slots).
function dressButtons(c: ClassId) {
  bStrike.innerHTML = `${iconFor(c, 'strike')}<span>${NAMES[c].strike}</span>`;
  for (const a of ABILITIES) {
    const el = abilityBtn[a.id];
    el.querySelectorAll('svg, span').forEach(n => n.remove());
    el.insertAdjacentHTML('beforeend', `${iconFor(c, a.id)}<span${a.id === 'block' ? ' id="blocklabel"' : ''}>${NAMES[c][a.id]}</span>`);
  }
  document.body.dataset.cls = c;
}
dressButtons(cls);
let blockLabel = $('blocklabel');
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

declare global { interface Window { __game?: () => State; __set?: (fn: (s: State) => void) => void; __tp?: (x: number, z: number) => void } }

async function start() {
  overlay.classList.add('on');
  overlay.innerHTML = '<h1>Warrior</h1><div class="bar"><i id="load"></i></div>';
  await loadModels(import.meta.env.BASE_URL, (d, t) => { $('load').style.width = `${d / t * 100}%`; });

  const view = new View(canvas, $('pops'), WORLD_SEED);
  const controls = new Controls($('stickzone'), $('stick'), $('knob'), { strike: $('b-strike'), block: bBlock, charge: bCharge, overpower: bOp });
  controls.onFirstTouch = unlockAudio;
  const resize = () => view.resize(innerWidth, innerHeight);
  addEventListener('resize', resize); resize();

  let seed = (Date.now() % 100000) + 1;
  let state = newGame(seed), prev = state;
  let cued = -1;
  let acc = 0, hitstop = 0, slowmo = 0, paused = true;
  view.reset(state);
  if (location.hash.includes('autotest')) { window.__game = () => state; window.__set = fn => { fn(state); prev = state; }; window.__tp = (x, z) => { state.player.pos = { x, z }; prev = state; view.reset(state); }; }

  const showBanner = (text: string) => { banner.textContent = text; banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show'); };

  const pauseBtn = $('pause');
  let runTime = 0, offering = false;
  const startRun = () => {
    unlockAudio();
    seed++; state = newGame(seed, undefined, cls); prev = state; view.reset(state); runTime = 0; cued = -1;
    dressButtons(cls); blockLabel = $('blocklabel');
    controls.castWhileMoving = cls === 'mage';
    trackRunStart();
    overlay.classList.remove('on'); document.body.classList.remove('menu'); pauseBtn.classList.remove('hidden'); paused = false; showBanner(ZONE.name);
  };
  // Home: Start run, Stats and Guide.
  const title = () => {
    paused = true;
    pauseBtn.classList.add('hidden');
    overlay.innerHTML = `<h1>Warrior</h1><button id="go">Start run</button>
      <div class="classes" role="radiogroup">${(['warrior', 'mage'] as ClassId[]).map(c => `<button role="radio" aria-checked="${c === cls}" class="cls${c === cls ? ' on' : ''}" data-cls="${c}">${c === 'mage' ? 'Mage' : 'Warrior'}</button>`).join('')}</div>
      <button id="stats" class="alt">Stats</button><button id="guide" class="alt">Guide</button>`;
    overlay.classList.add('on');
    overlay.querySelectorAll<HTMLElement>('[data-cls]').forEach(b => b.addEventListener('click', () => {
      cls = b.dataset.cls as ClassId;
      try { localStorage.setItem('warrior-class', cls); } catch { /* storage unavailable */ }
      title();
    }));
    document.body.classList.add('menu');
    $('go').addEventListener('click', startRun);
    $('stats').addEventListener('click', statsScreen);
    $('guide').addEventListener('click', guideScreen);
  };
  const statsScreen = () => {
    const st = getStats();
    overlay.innerHTML = `<h1>Stats</h1><div class="statlist"><span>Time played</span><b>${formatTime(st.timePlayed)}</b><span>Enemies defeated</span><b>${st.enemiesDefeated.toLocaleString('en-GB')}</b></div><button id="back">Back</button>`;
    $('back').addEventListener('click', title);
  };
  const guideScreen = () => {
    overlay.innerHTML = `<div class="guide">${markdown(guideText)}</div><button id="back" class="sticky">Back</button>`;
    overlay.classList.add('scroll');
    $('back').addEventListener('click', () => { overlay.classList.remove('scroll'); title(); });
  };
  // Level-up: pick one of three upgrades (the fight waits).
  const choicesScreen = () => {
    if (!state.choices) return;
    paused = true;
    overlay.innerHTML = `<h1>Level ${state.level - state.pending}</h1><div class="cards">${state.choices.map(id =>
      `<button class="card" data-perk="${id}">${perkIcon(id)}<b>${perkInfo(state.cls, id).name}</b><span>${perkInfo(state.cls, id).text}</span>${state.perks[id] ? `<i>${'●'.repeat(state.perks[id]!)}</i>` : ''}</button>`).join('')}</div>`;
    overlay.classList.add('on');
    overlay.querySelectorAll<HTMLElement>('[data-perk]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.perk as PerkId;
      state = choose(state, id); prev = state; trackPerk(id); sfx.pick();
      if (state.choices) choicesScreen();
      else { overlay.classList.remove('on'); paused = false; last = performance.now(); }
    }));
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
    $('quit').addEventListener('click', () => { trackRunEnd(state, runTime, false); title(); });
  }
  // Abilities: the cluster as it appears in play. Tap a slot, then pick what goes in it.
  function abilitiesScreen(sel: number) {
    const slotHtml = (a: Ability | null, i: number) => {
      const p = SLOTS[i], style = `left:${p.x}px;bottom:${p.y}px`;
      const klass = a ? `slot btn ${a === 'block' ? 'block' : a === 'charge' ? 'charge' : 'op ready'}` : 'slot empty';
      return `<div role="button" tabindex="0" class="${klass}${i === sel ? ' sel' : ''}" data-slot="${i}" style="${style}">${a ? `${iconFor(state.cls, a)}<span>${NAMES[state.cls][a]}</span>` : '<span>Empty</span>'}</div>`;
    };
    const current = layout[sel];
    overlay.innerHTML = `<h1>Abilities</h1>
      <div class="editor"><div class="slot btn strike" style="left:${STRIKE.x}px;bottom:${STRIKE.y}px">${iconFor(state.cls, 'strike')}<span>${NAMES[state.cls].strike}</span></div>${layout.map(slotHtml).join('')}</div>
      <div class="picks">${ABILITIES.map(a => `<button data-pick="${a.id}" class="${current === a.id ? 'on' : ''}">${iconFor(state.cls, a.id)}${NAMES[state.cls][a.id]}</button>`).join('')}<button data-pick="" class="${current ? '' : 'on'}">Empty</button></div>
      <button id="back">Done</button>`;
    overlay.querySelectorAll<HTMLElement>('[data-slot]').forEach(b => b.addEventListener('click', () => abilitiesScreen(Number(b.dataset.slot))));
    overlay.querySelectorAll<HTMLElement>('[data-pick]').forEach(b => b.addEventListener('click', () => {
      layout = assign(layout, sel, (b.dataset.pick || null) as Ability | null);
      saveLayout(layout); placeButtons(); abilitiesScreen(sel);
    }));
    $('back').addEventListener('click', pauseMenu);
  }
  // Pause by itself when the app goes to the background.
  document.addEventListener('visibilitychange', () => { saveStats(); if (document.hidden && !paused && state.phase !== 'dead') pauseBtn.click(); });
  setInterval(saveStats, 5000);

  const died = () => {
    trackRunEnd(state, runTime, true);
    setTimeout(() => {
      paused = true;
      pauseBtn.classList.add('hidden');
      overlay.innerHTML = `<h1>You fell</h1><div class="statlist"><span>Level</span><b>${state.level}</b><span>Enemies defeated</span><b>${state.kills}</b><span>Time</span><b>${formatTime(runTime)}</b></div><button id="go">Home</button>`;
      overlay.classList.add('on');
      $('go').addEventListener('click', title);
    }, 1400);
  };

  let last = performance.now();
  const frame = (now: number) => {
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let animDt = 0;
    if (!paused) {
      if (hitstop > 0) hitstop -= realDt;
      else {
        const scale = slowmo > 0 ? BLOCK.slowmoScale : 1;
        slowmo = Math.max(0, slowmo - realDt);
        acc += realDt * scale; animDt = realDt * scale;
        if (state.phase === 'fight' && !state.choices) { runTime += realDt; trackTime(realDt); }
        if (state.choices) acc = 0; // the fight waits while upgrades are on offer
        while (acc >= TICK) {
          prev = state;
          const r = step(state, controls.read());
          state = r.state;
          acc -= TICK;
          view.impacts(prev, state);
          track(r.events, prev);
          const fx = view.handle(r.events, state);
          if (fx.slowmo) slowmo = BLOCK.slowmo;
          for (const e of r.events) {
            if (e.type === 'die') died();
            if (e.type === 'hurt') { document.body.classList.remove('hurt'); void document.body.offsetWidth; document.body.classList.add('hurt'); }
            if (e.type === 'campCleared') showBanner('Camp cleared');
            if (e.type === 'levelUp') showBanner(`Level ${e.level}`);
            if (e.type === 'bossRises') showBanner('The Chieftain rises!');
            if (e.type === 'bossDown') showBanner('Chieftain slain!');
          }
          if (fx.hitstop > 0) { hitstop = fx.hitstop; acc = Math.min(acc, TICK * 0.5); break; }
          if (state.choices) { acc = 0; break; }
        }
      }
    }
    // A level-up: let the ding play, then offer the upgrades.
    if (state.choices && !offering && !paused) { offering = true; setTimeout(() => { offering = false; if (state.choices) choicesScreen(); }, 1100); }
    view.render(prev, state, Math.min(1, acc / TICK), animDt, realDt);
    // HUD.
    const p = state.player, hp = Math.max(0, p.hp);
    hpFill.style.width = `${hp / p.maxHp * 100}%`; hpText.textContent = `${Math.ceil(hp)} / ${p.maxHp}`;
    hpFill.parentElement!.classList.toggle('low', hp < p.maxHp * 0.3);
    lvl.textContent = String(state.level);
    xpFill.style.width = `${state.xp / xpToNext(state.level) * 100}%`;
    // The rift bar: kills towards the Chieftain, then his health while he's up.
    const boss = state.rift.boss === null ? undefined : state.enemies.find(e => e.id === state.rift.boss);
    rift.classList.toggle('boss', !!boss);
    riftFill.style.width = `${boss ? boss.hp / boss.maxHp * 100 : state.rift.kills / state.rift.need * 100}%`;
    riftText.textContent = boss ? 'Chieftain' : `Chieftain · ${state.rift.need - state.rift.kills} more`;
    bCharge.style.setProperty('--cd', String(p.chargeCd / mods(state).slotCd));
    bCharge.classList.toggle('cooling', p.chargeCd > 0);
    bOp.classList.toggle('ready', p.overpowerT > 0);
    bOp.style.setProperty('--left', String(p.overpowerT / OVERPOWER.window));
    // The Block cue: a ring closes in as an attack winds up, and the button flashes NOW inside the parry window.
    const th = state.phase === 'fight' ? threat(state) : null;
    bBlock.classList.toggle('cueing', !!th);
    bBlock.classList.toggle('now', !!th?.now);
    const win = mods(state).parryWindow;
    bBlock.style.setProperty('--k', th ? String(Math.min(1, Math.max(0, (th.total - th.left) / (th.total - win)))) : '0');
    blockLabel.textContent = th?.now ? 'NOW' : NAMES[state.cls].block;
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
