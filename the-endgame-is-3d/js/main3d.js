// The Endgame is 3D: the page. This is the 2D game's main.js (/the-endgame-is-me/js/main.js), kept line for line
// wherever it can be: input, the fixed-step loop, the between-maps store, overlays, saves and the best score. Every
// rule and every shell module (menus, title, attract mode, Phenotype, Humanstiary, saves, achievements, sound) is the
// 2D game's own, imported unchanged; the save and the settings are the same ones (bosshours.* keys). What differs is
// only where the picture goes: the world is drawn by render3d.js into #view (WebGL), and everything the 2D game
// drew on its 320×180 buffer on top of the world (HUD, world text, title logo, the ending's bars and hearts) is drawn
// on #hud, a high resolution canvas using 320×180 coordinates. Differences from main.js are marked "3D:".
// See docs/shell.md.

import { createGame, step, nextMap, W, H, ABILITIES, abilityOffer, buyAbility, upgradeAbility, unmutateAbility, setSlot, createDemo, demoSet, demoStep, newGamePlus, createEnding, endingStep, jumpToLevel, migrate, healOffer, healBoss, HEAL_STEP, HEAL_COST } from '/the-endgame-is-me/js/world.js';
import { PAL, drawText } from '/the-endgame-is-me/js/art.js';
import { createAudio } from '/the-endgame-is-me/js/audio.js';
import { setScene } from '/the-endgame-is-me/js/music.js';
import { ponyParts } from './sugar3d.js';
import { realm, sugar, ashen, style, styles, nextStyle, setStyle, graphics, graphicsNames } from './style3d.js';
import { REAL } from './look3d.js';
import { createTitle as moonTitle } from './title3d.js';
import { createTitle as storyTitle } from './storybookTitle.js';
import { createMenu } from '/the-endgame-is-me/js/menu.js';
import { createAttract } from '/the-endgame-is-me/js/attract.js';
import { createAppearance, currentLook, bossName } from '/the-endgame-is-me/js/appearance.js';
import { writeSave, readSave, saveInfo, clearSave, unlockPlus, plusData, unlockCow, hasCow } from '/the-endgame-is-me/js/save.js';
import { createDebug, isSecretName } from '/the-endgame-is-me/js/debug.js';
import { achieve, achieveNow, syncAll } from '/the-endgame-is-me/js/achievements.js';
import { controls, keyAction, poll, hit, held, stick, dpad, slotLabel, spaceLabel, onChange, setMode, padName, SLOTS, PAD_A, PAD_B } from '/the-endgame-is-me/js/controls.js';
import { createPlayControls } from './playControls.js';
import { options, wireOptions } from './options3d.js';
import { createChat } from './chat3d.js';
import { createCamera } from './camera3d.js';
import { createRenderer3D } from './render3d.js';
import { prepareStyle, loadAssets, loadFiles, models } from './assets3d.js';
import * as moonHud from './hud.js';
import * as storyHud from './storybookHud.js';

const createTitle = opts => (style === 'storybook' ? storyTitle : moonTitle)(opts);
let art = style === 'storybook' ? storyHud : moonHud;

const $ = id => document.getElementById(id);
// 3D: the WebGL view (it has the 2D canvas's jobs: focus, the mouse, the cursor) and the 320×180 overlay over it
const canvas = $('view'), hud = $('hud'), out = hud.getContext('2d');
let R;
// ?q=auto|floor|lean|low|medium|high (or 0..4) sets the quality; default: auto on a real GPU (the renderer follows
// its own frame time), low on software GL. ?fps=1 shows the tier in force. docs/perf.md
try { R = createRenderer3D(canvas, { quality: new URLSearchParams(location.search).get('q') || undefined }); }
catch (e) { console.warn('[endgame3d] no WebGL', e); $('nogl').hidden = false; throw e; }
const audio = createAudio();
const fmt = n => Math.floor(n).toLocaleString('en-US');

// ---------------------------------------------------------------------------------------------- saved things

const BEST_KEY = 'bosshours.best.v1';
let best = 0;
try { best = Number(JSON.parse(localStorage.getItem(BEST_KEY) || '{}').score) || 0; } catch {}
syncAll();
if (best >= 1e6) achieveNow('MEGA');
function showBest() { $('best').textContent = best ? `Best shift: ${fmt(best)}` : ''; }
showBest();

let g = createGame(undefined, currentLook());
let mode = 'title';   // title | play | store | paused | ending | won | over
const camera = createCamera(canvas, () => mode === 'play' && !g.scene && !g.boss.dead && !debug.on, pause);
// Winning plays the walk home. Homecoming, the painted ending, has its own button on the results card.
import { homecoming, duration } from '/the-endgame-is-me/js/homecoming.js';
let film = null;      // Homecoming while it plays; null during the walk home
let ending = null;    // the walk home after the castle falls
const DT = 1 / 60;
let acc = 0, last = performance.now();
let frozen = false;   // tests only: stop the clock so a screenshot shows exactly the stepped state
const thud = name => audio.play(name);
let title = createTitle({ instant: matchMedia('(prefers-reduced-motion: reduce)').matches, onThud: thud });
const attract = createAttract(currentLook);
// Launch order: the sound gate if the browser needs it, the studio splash, then the logo and the music together.
let booted = false;

// a throwaway context tells us whether this browser will play sound without being clicked first
async function soundBlocked() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || (navigator.webdriver && !/[?&]gate=1/.test(location.search))) return false;
  const probe = new AC();
  const allowed = await Promise.race([probe.resume().then(() => true, () => false), new Promise(r => setTimeout(r, 300, false))]);
  const running = allowed && probe.state === 'running';
  probe.close().catch(() => {});
  return !running;
}
// browsers keep every page silent until it's been clicked, so when that's in force, one press comes first
function soundGate() {
  return new Promise(done => {
    const gate = $('soundGate'), EVENTS = ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown'];
    gate.hidden = false;
    $('soundGo').focus({ preventScroll: true });
    let raf = 0;
    const go = () => {
      cancelAnimationFrame(raf);
      for (const ev of EVENTS) removeEventListener(ev, hear, true);
      audio.arm();
      gate.hidden = true;
      done();
    };
    const hear = e => {
      e.stopImmediatePropagation();
      if (e.type === 'keydown' && (e.repeat || e.ctrlKey || e.altKey || e.metaKey || /^(Escape|Tab|Shift|Control|Alt|Meta|F\d+)$/.test(e.key))) return;
      if (e.cancelable) e.preventDefault();
      if (e.type === 'pointerdown') return;   // on touch the press only counts when the finger lifts
      go();
    };
    for (const ev of EVENTS) addEventListener(ev, hear, true);
    // any controller button or stick gets past it too. A browser doesn't count that as permission to play sound, so
    // there the game stays silent until the first key or click (audio.js listens for it); the desktop build never
    // asks. The splash after this ignores the button until it is let go, so one press doesn't skip both.
    const pads = window.SlopwareSplash?.padWatch?.();
    if (pads) (function watch() { if (pads()) go(); else raf = requestAnimationFrame(watch); })();
  });
}
// 3D: the models. Everything that is in every level (the boss, heroes, pets, the horse guy, adds) and the Clearing's
// own scenery load before the title shows (the bar under the splash): that is all the title needs. A level's own files
// are fetched when it is entered (awaitLevel: the run waits at its door behind the LOADING card), and the next
// level's start to come while the Hoard is open (openStore). Attract mode only plays levels whose files are here
// (attractNext): the Clearing, the Low Wood (one small file, fetched behind the title: a new run needs it next), and
// the levels this browser has been to before (they are in its cache); R.preloadKnown fetches those two kinds.
// docs/perf.md has the bytes.
// Then the title's shaders (R.warm): compiled in the background, so the splash goes on moving meanwhile.
let assetsDone = false;
$('loadBar').hidden = false;
const assetsReady = loadAssets((n, of) => { $('loadBar').firstElementChild.style.width = `${Math.round(n / Math.max(1, of) * 100)}%`; })
  .then(async files => { await R.ensureLevel('clearing'); return files; });
assetsReady.catch(e => console.warn('[endgame3d] assets', e)).finally(() => {
  assetsDone = true;
  R.preloadKnown?.();
});
const shadersReady = assetsReady.catch(() => {}).then(() => R.warm(attract.g, { bare: true, calm }))
  .catch(e => console.warn('[endgame3d] shaders', e)).finally(() => { $('loadBar').hidden = true; });
// a run is about to be played on a level whose files are still on their way: the clock stops until they land
// The first picture of a level this session also costs a moment: its scenery is built and its shaders compiled. The
// LOADING card stays up over the old picture, and the level is not drawn, until R.warm has them all (holding; warmed:
// the levels drawn so far, attract mode's included).
let waiting = 0, holding = 0;
const warmed = new Set();
const nextFrame = () => new Promise(requestAnimationFrame);
function awaitLevel(run) {
  const id = run.map.level?.id;
  if (!id) return;
  const first = !warmed.has(id) && !frozen;
  if (!first && R.levelReady(id)) return;
  waiting++;
  if (first) holding++;
  (async () => {
    try {
      await R.ensureLevel(id);
      if (first) { await nextFrame(); await nextFrame(); await R.warm(run, { calm }); }   // (two frames: the card is on screen)
    } catch (e) { console.warn('[endgame3d] level', e); }
    waiting--;
    if (first) holding--;
    last = performance.now();
  })();
}
// the title's fights: a cut to a level not drawn before stays on the last picture until the new one is ready
let cutting = false;
function warmCut() {
  const run = attract.g, id = run.map.level?.id;
  if (cutting || !booted || !id || warmed.has(id) || !R.levelReady(id)) return;
  cutting = true;
  R.warm(run, { bare: true, calm }).catch(() => {}).finally(() => { warmed.add(id); cutting = false; });
}
// 3D: attract.js cuts to any level at random (never the one it just showed). Here its roll is steered to a level whose
// models are loaded, by answering the one Math.random() call in next() that picks the level (its first; its second
// for a profile with the cow, whose first is the roll for the Fens). With every level loaded this is attract.js's own
// choice. With nowhere to cut to (a first visit's first seconds: only the Clearing is here) the clip runs on.
function attractNext() {
  const was = attract.rec?.level || 0, ready = [];
  for (let n = 1; n <= 7; n++) if (n !== was && R.levelReady(R.levelIdOf(n))) ready.push(n);
  if (!ready.length) { if (R.levelReady(attract.g.map.level?.id || 'clearing')) attract.dur = Math.max(attract.dur, attract.t + 1); return; }
  const n = ready[Math.floor(Math.random() * ready.length)], real = Math.random;
  const fenRoll = hasCow() && was <= 7, fenOk = R.levelReady('fen');
  let k = 0;
  Math.random = () => { k++; if (fenRoll && k === 1) return fenOk ? real() : 0.99; if (k === (fenRoll ? 2 : 1)) return (n - 0.5) / 7; return real(); };
  try { attract.next(); } finally { Math.random = real; }
}
function loadingCard() {
  const s = 'LOADING' + '.'.repeat(1 + Math.floor(performance.now() / 300) % 3);
  if (holding) out.clearRect(W / 2 - 34, 84, 68, 13);   // (nothing else clears the overlay meanwhile)
  out.fillStyle = PAL.ink; out.globalAlpha = 0.6; out.fillRect(W / 2 - 34, 84, 68, 13); out.globalAlpha = 1;
  drawText(out, s, W / 2 - 22, 88, PAL.cream);
}
async function boot() {
  if (!menu.graphicsLaunch) {
    if (await soundBlocked()) await soundGate();
    await window.SlopwareSplash?.start();
  } else title.skip();
  await shadersReady;   // 3D: nothing to look at until there are models, and shaders to draw them with
  try { R.render(attract.g, { bare: true, calm }); shown = attract.g; warmed.add(attract.g.map.level?.id); }   // (under the black)
  catch (e) { console.warn('[endgame3d] first picture', e); }
  poll();   // a button still held from skipping the splash is not a fresh press on the title
  booted = true;
  last = performance.now();
  audio.unlock();
  if (menu.graphicsLaunch === 'resume') {
    const saved = readSave();
    if (saved) resumeFrom(saved);
  }
}

let calm = false;
try { calm = localStorage.getItem('bosshours.calm') === '1'; } catch {}
title.calm = calm;   // 3D: no setCalm; the renderer is told with view.calm each frame

const appearance = createAppearance({
  audio,
  onLook(look) { g.look = look; attract.g.look = look; if (demo) demo.look = look; },
  onName(name) { g.boss.name = name; secretHint(); },
});
const menu = createMenu({
  audio, appearance, title: () => title,
  actions: {
    graphics: { current: graphics, apply: applyStyle, saveNow, camera },
    newGame: () => newRun(),
    plus: () => newRun(plusData()),
    cont: () => { const s = readSave(); if (s) resumeFrom(s); else menu.refreshTitle(); },
    resume: () => resume(),
    saveQuit: () => { saveNow(); goTitle(); },
    quit: () => goTitle(),
  },
  saves: { info: saveInfo, plus: plusData },
  clearBest() { best = 0; try { localStorage.removeItem(BEST_KEY); } catch {} showBest(); },
  hasBest: () => best > 0,
  slots: () => g.slots.map(id => id && ABILITIES.find(a => a.id === id)?.name),
  calm: {
    get: () => calm,
    set(on) { calm = on; title.calm = on; try { localStorage.setItem('bosshours.calm', on ? '1' : '0'); } catch {} },
  },
});

// Both menus change presentation in place. Keep the run, current input focus,
// save, music and camera, and rebuild the renderer's style-dependent views.
const cycleOnly = window.slopDesktop && !menu.hasGraphics;
function styleHint() {
  $('menuHint').textContent = 'Switch to ' + styles[nextStyle()] + '.';
}
function showStyle() {
  document.documentElement.dataset.style = style;
  $('storybookCss').media = style === 'storybook' ? 'all' : 'not all';
  $('moonriseCss').media = style === 'storybook' ? 'not all' : 'all';
  $('realmCss').media = realm ? 'all' : 'not all';
  $('sugarCss').media = sugar ? 'all' : 'not all';
  for (const radio of $('lookRows').querySelectorAll('input[data-part]')) {
    const label = radio.nextElementSibling;
    label.dataset.original ??= label.textContent;
    label.textContent = realm?.parts[radio.dataset.part]?.[radio.value] || (sugar && ponyParts[radio.dataset.part]?.[radio.value]) || label.dataset.original;
  }
  $('ashenCss').media = ashen ? 'all' : 'not all';
  document.querySelector('.cover img').src = realm ? './assets/'+style+'/seal.svg' : sugar ? './assets/sugar/seal.svg' : ashen ? './assets/ashen/seal.svg' : './crest.svg';
  document.querySelector('meta[name="theme-color"]').content = realm ? realm.shade : sugar ? '#96e0fb' : ashen ? '#100d10' : style === 'moonrise' ? '#070e1a' : '#141a12';
  const label = cycleOnly ? 'Style · ' + graphicsNames[graphics()] : 'Graphics';
  $('titleStyle').firstElementChild.textContent = $('pauseStyle').textContent = label;
  for (const id of ['titleStyle', 'pauseStyle']) {
    $(id).title = cycleOnly ? 'Switch to ' + styles[nextStyle()] : 'Current graphics · ' + graphicsNames[graphics()];
    $(id).setAttribute('aria-label', label + '. ' + $(id).title);
  }
  $('furCow').nextElementSibling.textContent = ashen || realm ? 'Cow Skin (no armor)' : 'Cow Skin';
  $('furNatural').textContent = style === 'storybook' ? 'Natural brown' : 'Default coat';
  if (cycleOnly && document.activeElement === $('titleStyle')) styleHint();
}
showStyle();

async function applyStyle(name) {
  // (to or from the real look the page loads again: the chooser does that itself, and this is for the one-button
  // cycle of an older launcher. A run in progress is saved and resumed, as when crossing to the 2D game)
  if (REAL || name === 'real') {
    const running = mode !== 'title' && saveNow();
    location.replace(location.pathname + '?graphics=' + encodeURIComponent(name) + (running ? '&resume=1' : ''));
    return new Promise(() => {});
  }
  await prepareStyle(name);
  setStyle(name);
  art = style === 'storybook' ? storyHud : moonHud;
  showStyle();
  title = createTitle({ instant: true, onThud: thud });
  title.calm = calm;
  fit();
  R.rebuild();
}

// Keep the one-button cycle when paired with an older base game without the picker.
if (cycleOnly) {
  $('titleMenu').addEventListener('focusin', e => { if (e.target === $('titleStyle')) styleHint(); });
  let switching = false;
  for (const id of ['titleStyle', 'pauseStyle']) $(id).addEventListener('click', async e => {
    e.stopPropagation();
    if (switching) return;
    switching = true;
    const label = id === 'titleStyle' ? $(id).firstElementChild : $(id);
    const next = nextStyle();
    label.textContent = 'Loading ' + styles[next] + '…';
    try {
      await applyStyle(next);
      audio.play('menuGo');
    } catch (error) {
      console.warn(error);
      label.textContent = 'Retry ' + styles[next];
    } finally { switching = false; }
  });
}

// the music for where a game is: its level, or the secret level (which keeps its level's number for the cello score)
const stageMusic = run => audio.setStage(run.map.level?.secret ? 'secret' : run.map.n, run.map.n);
audio.setStage('title');

// debug.js stops the level and inspects it; this is all it needs from the page
const debug = createDebug({
  canvas,
  host: {
    game: () => g,
    can: () => (mode === 'play' || mode === 'paused') && !menu.open,
    freeze() { const was = mode; if (mode === 'play') pause(); $('paused').hidden = true; return was; },
    thaw(was) { if (was === 'play') resume(); else { $('paused').hidden = false; $('resume').focus({ preventScroll: true }); } },
    jump(n) { jumpToLevel(g, n); R.reset(g); stageMusic(g); awaitLevel(g); },
    store(t, back) { openStore({ tab: t, debug: { back } }); },
    closeStore: () => closeStore(),
    get storeOpen() { return mode === 'store'; },
  },
});
// a boss named after the debug keys cannot be hurt, and is told the keys on the pause screen
const unkillable = () => isSecretName(bossName());
function secretHint() {
  const on = unkillable();
  $('pausedSecret').hidden = !on;
  $('pausedSecret').textContent = on ? 'Nothing can hurt you. Hold Shift and Ctrl, press , then . to see why.' : '';
}

// ---------------------------------------------------------------------------------------------- input

const keys = new Set();
const mouse = { x: W / 2 + 40, y: H / 2, l: false, cx: null, cy: null, moved: false };
// 3D: the mouse is still kept in buffer px (the crosshair on the overlay, debug.js), but what the boss looks at is the
// world point under it: the mouse ray cast onto the ground through the 3D camera, once a frame
let aim = { x: W / 2 + 40, y: H / 2 };
let shown = null;   // the game the view last drew (R.pick goes through that game's camera)
function refreshAim() {
  if (!debug.on && camera.current() !== 'overhead') return;
  if (!mouse.moved || mouse.cx == null || shown !== g) return;
  const p = R.pick(mouse.cx, mouse.cy);
  if (p) aim = p;
}
const press = {};
const playControls = createPlayControls(canvas, camera, pause);
wireOptions(() => audio.play('menuMove'));
const chat = createChat();
let chatAt = 0;
// which key does what lives in controls.js (rebindable); 'space' roars, or shakes while somebody is in the fur (world.js decides)
const WALK = new Set(['up', 'down', 'left', 'right']);

addEventListener('keydown', e => {
  if (!/^(Shift|Control|Alt|Meta)/.test(e.code)) setMode('keyboard');   // keyboard and controller both work; the labels follow the last one
  if (debug.key(e)) return;
  if (menu.key(e, mode)) return;
  if (mode === 'over' && e.code === 'KeyR') { e.preventDefault(); respawn(); return; }
  if (e.target.closest?.('a, button, select')) return;
  if (mode === 'over' && e.code === 'Enter') { e.preventDefault(); respawn(); return; }
  if (mode === 'won' && e.code === 'Enter') { e.preventDefault(); newRun(plusData()); return; }
  if (mode === 'ending') {   // any key at all (bar the modifiers, the F keys and browser shortcuts) moves the ending on
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(Shift|Control|Alt|Meta|CapsLock|Tab|F\d+)$/.test(e.key)) return;
    if (['Enter', 'Space', 'Escape'].includes(e.code)) e.preventDefault();
    endingDone();
    return;
  }
  if (e.code === 'KeyM') { audio.toggleMute(); return; }
  if (mode === 'store') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); return; }
  if (mode === 'paused' && e.code === 'Space') { e.preventDefault(); resume(); return; }
  const a = keyAction(e.code);
  if (mode === 'play' && !debug.on && playControls.key(e)) return;
  if (a || ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!e.repeat && a && !WALK.has(a)) press[a] = true;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.l = false; if (mode === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });

function toBuffer(e) {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width * W;
  mouse.y = (e.clientY - r.top) / r.height * H;
  mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.moved = true;
}
let lastPt = null;
addEventListener('pointermove', e => {
  if (e.target.closest?.('#playControls')) return;
  toBuffer(e);
  // a real nudge of the mouse hands the boss's gaze back to it (not the odd stray event while a stick is in use)
  if (lastPt && Math.hypot(e.clientX - lastPt[0], e.clientY - lastPt[1]) > 6) setMode('keyboard');
  lastPt = [e.clientX, e.clientY];
});
canvas.addEventListener('pointerdown', e => {
  if (mode === 'play' && !debug.on && e.pointerType === 'touch') {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX-r.left)*W/r.width, y = (e.clientY-r.top)*H/r.height;
    if (y >= 155 && x >= 109 && x < 211) {
      const index = Math.floor((x-109)/17);
      press[index === 5 ? 'space' : 'slot'+index] = true;
      return;
    }
    if (camera.current() !== 'overhead') return; // drag to look without firing
  }
  toBuffer(e);
  setMode('keyboard');
  canvas.focus();
  refreshAim();
  // 3D: debug.js thinks in buffer px on a flat screen at g.cam: it gets the ground point under the mouse, put that way
  if (debug.on) { if (e.button === 0) debug.click(aim.x - g.cam.x, aim.y - g.cam.y); return; }
  if (mode === 'ending') { endingDone(); return; }
  if (mode !== 'play') return;
  if (e.pointerType === 'mouse') camera.lock();
  if (e.button === 0) { press.slot0 = true; mouse.l = true; }
  if (e.button === 2) press.slot1 = true;
});
addEventListener('pointerup', e => { if (e.button === 0) mouse.l = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// no long-press or right-click menu anywhere but the name box (a Steam Deck's trackpad right-clicks easily)
addEventListener('contextmenu', e => { if (!e.target.closest?.('input')) e.preventDefault(); });

// With a controller the boss has no mouse to look at, so it looks ahead of itself: the aim point sits AIM_AT pixels
// out along its facing, nudged round by a "turn and walk" stick (TURN radians a second at full tilt; world.js turns
// the boss toward it at its own rate) or set outright by a "face" stick.
const TURN = 3.4, AIM_AT = 40;
function readInput() {
  const b = g.boss;
  let r = false, l = false, u = false, d = false, slot0 = mouse.l;
  const close = !debug.on && camera.current() !== 'overhead' && !g.scene && !b.dead;
  let turnKey = 0, tilt = 0;
  for (const c of keys) {
    if (close && (c === 'ArrowLeft' || c === 'ArrowRight') && !Object.values(controls.kb).includes(c)) {
      turnKey += c === 'ArrowLeft' ? -1 : 1; continue;
    }
    const a = keyAction(c);
    if (a === 'right') r = true; else if (a === 'left') l = true; else if (a === 'down') d = true; else if (a === 'up') u = true; else if (a === 'slot0') slot0 = true;
  }
  let ax = (r ? 1 : 0) - (l ? 1 : 0), ay = (d ? 1 : 0) - (u ? 1 : 0);
  ax += playControls.motion.x; ay += playControls.motion.y;
  let mx = aim.x, my = aim.y;   // aim in world pixels (3D: the ground under the mouse)
  if (controls.gamepad.connected) {   // the controller works alongside the keys; it only steers the gaze when it was used last
    let turn = 0, face = null;
    for (const s of ['left', 'right']) {
      const [x, y] = stick(s), role = controls.sticks[s];
      if (role === 'move') { ax += x; ay += y; }
      else if (close && (role === 'aim' || role === 'tank')) {
        turnKey += x;
        if (role === 'tank') ay += y; else tilt += y;
      }
      else if (role === 'tank') { turn += x; ax -= Math.cos(b.face) * y; ay -= Math.sin(b.face) * y; }
      else if (role === 'aim' && (x || y)) face = Math.atan2(y, x);
    }
    const [px, py] = dpad();
    ax += px; ay += py;
    if (controls.mode === 'pad') {
      const ang = face ?? b.face + Math.max(-1, Math.min(1, turn)) * TURN * DT;
      mx = b.x + Math.cos(ang) * AIM_AT; my = b.y + Math.sin(ang) * AIM_AT;
    }
    if (held(controls.pad.slot0)) slot0 = true;
  }
  if (close) ({ ax, ay, mx, my } = camera.drive(g, ax, -ay, turnKey * TURN * DT, tilt * 1.7 * DT));
  // every way of walking at once (keys, sticks, D-pad) still only adds up to walking: never faster than one of them
  const len = Math.hypot(ax, ay);
  if (len > 1) { ax /= len; ay /= len; }
  return { mx, my, ax, ay, press: { ...press }, hold: { slot0 } };
}

// ---------------------------------------------------------------------------------------------- flow

function start(next) {
  audio.unlock();
  ending = null;
  setScene(null);   // the ending's lullaby hands back to the stage music
  g = next;
  g.counts = true;   // this one is really being played: its kills go in the Humanstiary's counts (tally.js)
  R.reset(g);
  awaitLevel(g);
  acc = 0;
  mode = 'play';
  for (const id of ['title', 'over', 'paused', 'store', 'won', 'panel']) $(id).hidden = true;
  stageMusic(g);
  canvas.focus();
}
// a new run, or New Game+ when handed the build carried over from a win; either way it is saved from the first step
function newRun(plus) {
  const run = plus ? newGamePlus(plus, currentLook()) : createGame(undefined, currentLook());
  run.boss.name = bossName();
  start(run);
  writeSave(g);
}
function saveNow() {
  if (g.boss.dead || g.over) return false;
  return writeSave(g, mode === 'store' ? 'store' : 'play');
}
// back into a saved run: at the Hoard if that's where it left off, otherwise on break so nobody gets jumped
function resumeFrom({ g: run, phase }) {
  migrate(run);   // a save from before Roar moved to Space, or from before fireballs
  run.look = currentLook();
  run.boss.name = bossName();
  start(run);
  if (phase === 'store') openStore(); else pause();
}
function respawn() {
  const s = readSave();
  if (s) resumeFrom(s); else newRun();
}
// back to the menu from a pause, a defeat or a win; the logo doesn't replay
function goTitle() {
  audio.setCombat(false);
  ending = null;
  setScene(null);
  audio.setStage('title');
  acc = 0;
  mode = 'title';
  for (const id of ['over', 'paused', 'store', 'won', 'panel']) $(id).hidden = true;
  showBest();
  title = createTitle({ instant: true, onThud: thud });
  title.calm = calm;
  menu.reset();
  $('title').hidden = false;
  menu.reveal();
}
function pause() { mode = 'paused'; playControls.reset(); keys.clear(); for (const k in press) delete press[k]; mouse.l = false; camera.sync(); secretHint(); $('paused').hidden = false; $('resume').focus({ preventScroll: true }); }
function resume() { mode = 'play'; $('paused').hidden = true; last = performance.now(); canvas.focus(); }

const LINES = {
  raid: ['by a raid.', 'They are arguing about who gets your fur.'],
  dungeon: ['by five people who met an hour ago.', 'One of them was AFK for most of it.'],
  rider: ['by a quiet man on a horse.', 'The horse did not help.'],
};
// killed by the wall itself: a line of its own, and the arrow most of all (9 damage a go: it should hardly ever be
// the one that does it)
const SHOT_LINES = {
  arrow: [
    ['by one arrow, fired off the city wall.', d => `It did ${d.dmg} damage. You had ${d.left} left. That archer will never pay for a drink in this town again.`],
    ['by a single arrow from the wall.', d => `${d.dmg} damage, out of the ${d.left} you had left. They are already carving it over the gate.`],
    ['by an arrow. One arrow.', () => 'The archer says he was aiming at a pigeon. He is getting a statue anyway.'],
  ],
  bolt: [
    ['by a ballista bolt from the city wall.', d => `A tree with a point on one end. ${d.dmg} damage. The crew had been winding that thing up since breakfast.`],
    ['by a ballista bolt.', () => 'Somebody on the wall finally read the instructions on the side of the ballista.'],
  ],
};
// Danse Moocabre: blown up by a Suicide Steer, with two or more of the herd still on screen to dance round the body
function danseMoocabre() {
  if (g.map.level?.id !== 'fen' || g.lastBlow !== 'steer') return;
  const x0 = g.cam.x, y0 = g.cam.y, on = g.critters.filter(c => c.kind === 'fen_steer' && !c.dead && c.x >= x0 && c.x <= x0 + W && c.y >= y0 && c.y <= y0 + H);
  if (on.length >= 2) achieve(g, 'DANSE_MOOCABRE');
}
// R or Enter respawns from the keyboard; with a controller, A on the Respawn button (it has the focus)
function overNote() {
  $('overNote').textContent = `Bosses respawn on reset. Reset is whenever you press ${controls.mode === 'pad' ? padName(PAD_A) : 'R'}.`;
}
function gameOver() {
  mode = 'over';
  danseMoocabre();
  const killer = Object.entries(g.blame).sort((a, b) => b[1] - a[1])[0][0];
  // (on the secret level nobody saw what happened)
  const shot = g.deathBy && SHOT_LINES[g.deathBy.kind];
  const pickShot = () => { const [x, y] = shot[Math.floor(Math.random() * shot.length)]; return [x, y(g.deathBy)]; };
  const [a, b] = g.map.level?.id === 'fen' ? ['The Kingdom saw you disappear without a trace.', "You'll be back after the reset."] : shot ? pickShot() : LINES[killer];
  $('overBy').textContent = a;
  $('overSub').textContent = b;
  const newBest = g.score > best;
  if (newBest) { best = Math.floor(g.score); try { localStorage.setItem(BEST_KEY, JSON.stringify({ score: best, at: Date.now() })); } catch {} }
  if (best >= 1e6) achieveNow('MEGA');
  const m = Math.floor(g.t / 60), s = String(Math.floor(g.t % 60)).padStart(2, '0');
  $('stats').innerHTML = [
    ['Score', fmt(g.score) + (newBest ? ' <em>new best</em>' : '')],
    ['Shift length', `${m}:${s}`],
    ['Levels cleared', g.maps],
    ['Laps between rocks', g.laps],
    ['Adventurers eaten', g.kills],
    ['Raids wiped', g.wipes.raid + g.wipes.final],
    ['5-mans wiped', g.wipes.dungeon],
    ['Horse guys', g.wipes.rider],
    ['Points spent', fmt(g.spent)],
    ['Adds summoned', g.summoned],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  showBest();
  overNote();
  $('overLoadout').hidden = !saveInfo();   // (nothing to respawn into, nothing to change)
  $('over').hidden = false;
  $('again').focus();
}

// the castle is down: the run is over, so the save goes and New Game+ opens. First the walk home, then the card
function gameWon() {
  clearSave();
  unlockPlus(g);
  audio.setCombat(false);
  setScene('ending');   // the walk home and the card after it get their own lullaby, whatever the jukebox says
  audio.setStage(1);   // back in the Clearing, so its tune is next once the lullaby hands back
  playEnding();
}

function playEnding(painted = false) {
  $('won').hidden = true;
  mode = 'ending';
  canvas.focus();
  film?.remove();
  film = painted ? homecoming(graphics(), g.look, g.boss.name, calm, endingDone) : null;
  camera.sync();
  playControls.update(false, g);
  ending = createEnding(g.look);
  R.reset(ending);
  acc = 0;
}
$('replayEnding').addEventListener('click', () => playEnding());
$('playHomecoming').addEventListener('click', () => playEnding(true));

// The walk home never moves on by itself: it takes a key, a click or a tap, and only once its last part (the boss patting
// its rocks) is looping. A press before that skips ahead to the last part instead. Behind the card the loop carries on.
// Homecoming ends by itself, or at a press. A press carried out of the fight must not skip the start of either.
const ENDING_PROMPT = 5, ENDING_HOLD = 0.5;   // seconds into the loop: when "any key" fades up, and when a press first counts
function endingDone() {
  if (mode !== 'ending' || ending.end.t < 1) return;
  const en = ending.end, painted = !!film;
  film?.remove();
  film = null;
  if (en.phase !== 'home') {
    const { A, B } = ending.map;
    Object.assign(ending.boss, { x: (A.x + B.x) / 2, y: A.y + 3, face: Math.PI / 2, act: null, queue: null });
    Object.assign(en, { phase: 'home', at: en.t, caption: 'TOGETHER AGAIN. AS IT SHOULD BE.', capT: 0 });
    if (!painted) return;
  }
  if (!painted && en.t - en.at < ENDING_HOLD) return;   // a press meant as a skip must not also dismiss the scene
  showWon();
}
function showWon() {
  mode = 'won';
  const newBest = g.score > best;
  if (newBest) { best = Math.floor(g.score); try { localStorage.setItem(BEST_KEY, JSON.stringify({ score: best, at: Date.now() })); } catch {} }
  if (best >= 1e6) achieveNow('MEGA');
  const m = Math.floor(g.t / 60), s = String(Math.floor(g.t % 60)).padStart(2, '0');
  $('wonStats').innerHTML = [
    ['Score', fmt(g.score) + (newBest ? ' <em>new best</em>' : '')],
    ['Time', `${m}:${s}`],
    ...(g.ng ? [['Round', `New Game +${g.ng > 1 ? g.ng : ''}`]] : []),
    ['Adventurers eaten', g.kills],
    ['Raids wiped', g.wipes.raid + g.wipes.final],
    ['Points spent', fmt(g.spent)],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  showBest();
  $('wonPlus').textContent = g.ng ? `New Game +${g.ng + 1}` : 'New Game +';
  $('won').hidden = false;
  $('wonPlus').focus();
}

$('wonAgain').addEventListener('click', () => newRun());
$('wonPlus').addEventListener('click', () => newRun(plusData()));
$('again').addEventListener('click', respawn);
$('overLoadout').addEventListener('click', () => { if (!saveInfo()) return; audio.play('menuGo'); $('over').hidden = true; openStore({ dead: true }); });
// the slots picked on the death screen go into the save the respawn loads (only abilities that save owns)
function deadLoadoutSave() {
  const s = readSave();
  if (!s) return;
  const was = s.g.slots.join();
  s.g.slots = g.slots.map(id => id && s.g.owned.has(id) ? id : null);
  if (s.g.slots.join() !== was) s.g.loadoutChanged = true;
  writeSave(s.g, s.phase);
}
$('resume').addEventListener('click', resume);

// ---------------------------------------------------------------------------------------------- the store, between maps

let tab = 'abil', sel = 'summon', demo = null, demoRaf = 0;
// (3D: no second renderer for the demo reel; the one renderer draws the demo's game into #demo with R.renderTo)

// The debug mode can open the Hoard (or its Loadout tab) over a stopped level at any time: there everything is free,
// mutations can be taken back off, nothing is saved, and the button goes back to the level instead of on to the next.
let storeDebug = null;   // while the debug mode has the Hoard open: { back() }
// The death screen's Loadout button opens the Hoard's Loadout tab on its own; Back goes back to the death screen, and
// the slots as they are then are written into the save, so the respawn comes back with them
let storeDead = false;
function openStore(opts = {}) {
  storeDebug = opts.debug || null;
  storeDead = !!opts.dead;
  if (!storeDebug && !storeDead) R.preloadNext?.(g);   // 3D: the next level's models start to come while the player shops
  $('store').classList.toggle('deadLo', storeDead);
  mode = 'store';
  keys.clear(); mouse.l = false;
  $('storeSub').dataset.text ??= $('storeSub').innerHTML;
  $('storeSub').innerHTML = storeDebug ? `Debug: level ${g.map.n} is on hold. Everything here is free, and Unmutate takes a level back off.` : storeDead ? 'Set your slots for the respawn.' : $('storeSub').dataset.text;
  $('storeMap') && ($('storeMap').textContent = g.map.n);
  tab = storeDead ? 'slots' : opts.tab || 'abil';
  if (!ABILITIES.some(a => a.id === sel)) sel = 'summon';
  demo ||= createDemo(g.look);
  sizeDemo();
  showDemo();
  drawStore();
  $('store').classList.toggle('dbg', !!storeDebug);
  $('storeGo').dataset.label ??= $('storeGo').innerHTML;
  $('storeGo').innerHTML = storeDebug ? 'Back to the level' : storeDead ? 'Back' : $('storeGo').dataset.label;
  $('store').hidden = false;
  drawHeal();   // (again, now it can be measured)
  ((storeDead ? $('tabSlots').querySelector('.slotBtn:enabled') : $('abilList').querySelector('.item.sel')) || $('storeGo')).focus({ preventScroll: true });
  if (!storeDebug && !storeDead) writeSave(g, 'store');
  cancelAnimationFrame(demoRaf);
  let then = performance.now(), acc = 0;
  const tick = now => {
    if (mode !== 'store') return;
    acc = Math.min(0.25, acc + (now - then) / 1000); then = now;
    if (tab === 'abil') {
      while (acc >= DT) { demoStep(demo, DT); acc -= DT; }
      paintDemo();
    } else acc = 0;
    demoRaf = requestAnimationFrame(tick);
  };
  demoRaf = requestAnimationFrame(tick);
}
function closeStore() {
  cancelAnimationFrame(demoRaf);
  $('leaveAsk').hidden = true; closeSlotPick(false);
  $('store').hidden = true;
  if (storeDebug) { const d = storeDebug; storeDebug = null; mode = 'paused'; d.back(); return; }
  if (storeDead) { storeDead = false; $('store').classList.remove('deadLo'); deadLoadoutSave(); mode = 'over'; $('over').hidden = false; $('overLoadout').focus({ preventScroll: true }); return; }
  nextMap(g);
  R.reset(g);
  mode = 'play';
  stageMusic(g);
  writeSave(g);
  awaitLevel(g);   // 3D: the next level's models, if they are not here yet (the game waits, "LOADING")
  last = performance.now();
  canvas.focus();
}

// the Hoard's lists are drawn again after every pick, so whatever had focus is found again by name afterwards
function redraw(draw) {
  const k = menu.nav.keyOf(document.activeElement);
  draw();
  menu.nav.restore(k, $('store'));
  menu.nav.restore(`[data-sel="${sel}"]`, $('store'));
}
function drawStore() {
  $('storePts').textContent = fmt(g.points);
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.tab === tab);
  $('tabAbil').hidden = tab !== 'abil'; $('tabSlots').hidden = tab !== 'slots';
  if (tab === 'abil') drawAbilities();
  if (tab === 'slots') drawSlots();
  $('storeHeal').hidden = tab !== 'abil';   // (not on the Loadout tab)
  drawHeal();
}
// health carries over between levels; points buy it back here, a quarter of the bar at a time
function drawHeal() {
  const b = g.boss, o = healOffer(g), hp = storeDebug ? o.hp : o.afford;
  $('healTxt').textContent = `Health ${Math.ceil(b.hp)} / ${b.maxhp}`;
  $('healWhat').textContent = o.missing <= 0 ? 'already full' : hp > 0 ? `+${hp} health` : "can't afford";
  $('healCost').textContent = o.missing <= 0 ? '' : storeDebug ? 'FREE' : fmt(Math.max(o.cost, 1));
  $('healBtn').setAttribute('aria-disabled', o.missing <= 0 || hp <= 0 ? 'true' : 'false');
  sizeHeal(o);
}
// The button is as wide as the widest thing it can say: "Heal +N health" at the most it can ever cost, or "Heal
// already full". It is measured once it is on screen, so it doesn't jump about as the numbers change.
function sizeHeal(o) {
  const btn = $('healBtn');
  if (!btn.offsetParent) return;
  const step = Math.round(g.boss.maxhp * HEAL_STEP), key = `${step}|${!!storeDebug}`;
  if (btn.dataset.sized === key) return;
  const what = $('healWhat'), cost = $('healCost'), keep = [what.textContent, cost.textContent];
  btn.style.minWidth = '';
  let w = 0;
  for (const [a, b] of [[`+${step} health`, storeDebug ? 'FREE' : fmt(Math.ceil(step * HEAL_COST))], ['already full', ''], ["can't afford", fmt(Math.ceil(step * HEAL_COST))]]) {
    what.textContent = a; cost.textContent = b;
    w = Math.max(w, btn.getBoundingClientRect().width);
  }
  [what.textContent, cost.textContent] = keep;
  btn.style.minWidth = Math.ceil(w) + 'px';
  btn.dataset.sized = key;
}

// what the Mutate button would buy for one ability: its price, and the level the demo should show
function mutateOffer(id) {
  const o = abilityOffer(g, id);
  if (o.buyCost != null) return { o, cost: o.buyCost, what: 'Learn it', show: 0 };
  if (o.upCost != null) return { o, cost: o.upCost, what: o.upText, show: o.it.passive ? o.lvl : o.lvl + 1 };
  return { o, cost: null, what: 'Fully mutated', show: o.lvl };
}

function drawAbilities() {
  $('abilList').innerHTML = ABILITIES.map(a => {
    const { o, cost } = mutateOffer(a.id);
    const pips = `<span class="pips">${Array.from({ length: o.max }, (_, i) => `<i class="${i < o.lvl ? 'on' : ''}"></i>`).join('')}</span>`;
    const owned = o.owned || (a.passive && o.lvl > 0);
    const line = cost == null ? '<span class="cost dim">maxed</span>' : `<span class="cost ${g.points < cost && !storeDebug ? 'dim' : ''}">${owned ? 'upgrade' : 'learn'} ${storeDebug ? 'free' : fmt(cost)}</span>`;
    return `<button type="button" class="item ${owned ? 'owned' : ''} ${a.id === sel ? 'sel' : ''}" data-sel="${a.id}" aria-pressed="${a.id === sel}">${art.icon(a.id)}<b class="nm">${a.name}</b>${pips}${line}</button>`;
  }).join('');
  sizeInfo();
  $('abilInfo').innerHTML = infoHTML(sel);
}
// the right-hand panel for one ability: what it is, and the Mutate button
function infoHTML(id) {
  const { o, cost: price, what } = mutateOffer(id), a = o.it;
  const cost = storeDebug && price != null ? 0 : price;
  const back = storeDebug && o.lvl > 0 ? `<button type="button" class="mutate" id="abilUnmutate"><span>Unmutate <small>debug: one level back off</small></span><b>${o.lvl}</b></button>` : '';
  const tag = a.passive ? (o.lvl ? `level ${o.lvl}` : 'not grown') : a.space ? `always on ${spaceLabel(true).toUpperCase()}` : o.owned ? (g.slots.includes(a.id) ? `on ${slotLabel(g.slots.indexOf(a.id), true)}` : 'owned, not slotted') : 'not owned';
  const desc = a.id === 'summon' && o.owned && o.lvl > 0 ? a.ups[o.lvl - 1] : a.desc;
  return `<b class="nm">${art.icon(a.id)} ${a.name}</b><span class="up">${tag}</span><span class="desc">${desc}</span>` +
    (cost == null ? `<span class="up">Fully mutated${a.ups && !a.passive && a.id !== 'summon' ? ': ' + a.ups[a.ups.length - 1][0].toLowerCase() + a.ups[a.ups.length - 1].slice(1) : ''}. Nothing left to grow.</span>`
      : `<button type="button" class="mutate" id="abilMutate" ${g.points < cost ? 'aria-disabled="true"' : ''}><span>Mutate <small>${what}</small></span><b>${storeDebug ? 'FREE' : fmt(cost)}</b></button>`) + back;
}
// The panel is as tall as the tallest ability's (measured once per width), so picking one ability after another
// never shoves the Heal and Next level buttons about (on a Steam Deck the whole card would jump)
function sizeInfo() {
  const el = $('abilInfo');
  if (!el.offsetParent) return;
  // (measured again after a purchase changes the texts, but only ever grows while the width stays the same)
  const key = `${el.clientWidth}|${g.spent}|${!!storeDebug}`;
  if (el.dataset.sized === key) return;
  const sameW = el.dataset.sized?.split('|')[0] === String(el.clientWidth);
  let h = sameW ? parseFloat(el.style.minHeight) || 0 : 0;
  el.style.minHeight = '';
  for (const a of ABILITIES) { el.innerHTML = infoHTML(a.id); h = Math.max(h, el.offsetHeight); }
  el.style.minHeight = h + 'px';
  el.dataset.sized = key;
}

// the demo reel: the selected ability (at the level Mutate would give you), cast on a loop at a 5-man
function showDemo() {
  const { show } = mutateOffer(sel);
  demoSet(demo, sel, show, g.look);
  for (let i = 0; i < 20; i++) demoStep(demo, DT);
  paintDemo();
}
// 3D: the same window of the demo's field the 2D reel crops out of its buffer (240×135 at 10,28), drawn in 3D
const DEMO_CROP = { x: 10, y: 28, w: 240, h: 135 };
// (and over it what the 2D reel has on its buffer: floating texts, barks, health pips. The reel shows 240 buffer px
// across, so the words are drawn in a 240-wide overlay of their own, scaled up to the canvas.)
const demoP = (x, h, y) => { const p = R.project(x, h, y, demo); p.x *= DEMO_CROP.w / W; p.y *= DEMO_CROP.h / H; return p; };
function demoText(c) {
  c.save();
  c.setTransform(c.canvas.width / DEMO_CROP.w, 0, 0, c.canvas.height / DEMO_CROP.h, 0, 0);
  c.imageSmoothingEnabled = false;
  art.drawWorldText(c, demo, demoP, demo.look || g.look);
  c.restore();
}
function paintDemo() {
  R.renderTo($('demo'), demo, { bare: true, calm, crop: DEMO_CROP, after: demoText });
}
// (the reel is 480×270 CSS px; on a sharper screen it gets the pixels to match)
function sizeDemo() {
  const cv = $('demo'), k = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  if (cv.width !== Math.round(480 * k)) { cv.width = Math.round(480 * k); cv.height = Math.round(270 * k); }
}

function drawSlots() {
  const owned = loadoutOptions();
  // Each editable slot opens the Hoard's own list beside the slots (openSlotPick): ">" shut, "<" open. In
  // the list each choice shows the key it is already on; moving an ability from another slot leaves that one (EMPTY)
  const name = id => ABILITIES.find(a => a.id === id)?.name || '(EMPTY)';
  $('tabSlots').innerHTML = `<p class="hint">Swipe is locked to slot 1. Pick abilities for slots 2–5. Moving an ability leaves its old slot empty. Use <kbd>${spaceLabel(true)}</kbd> to roar or shake somebody out of your fur.</p>` +
    '<div class="slotCols"><div class="slotRows">' +
    g.slots.map((id, i) => `<div class="slot"><kbd>${slotLabel(i, true)}</kbd>${art.icon(id || 'empty')}
      ${i === 0 ? '<button type="button" class="slotBtn" disabled>Swipe (locked)</button>' :
        `<button type="button" class="slotBtn" data-slot="${i}" aria-haspopup="listbox" aria-expanded="false" ${owned.length ? '' : 'disabled'}><i aria-hidden="true">&gt;</i><span>${name(id)}</span></button>`}</div>`).join('') +
    '</div></div>';
  $('tabSlots').querySelector('.slotCols').appendChild(slotPickEl);   // (the list lives beside the slots, so the tab grows to fit it)
  slotPickEl.hidden = true; slotPickFor = null;
}

// ---------------------------------------------------------------------------------------------- leaving the Hoard

// Next level asks first. The line it asks with is picked at random from these, never one of the last LEAVE_FRESH
// shown (remembered across sessions), so they stay fresh.
const LEAVE_LINES = [
  'The gold will still be here. Probably.',
  'Points do not spend themselves. Well, they do, but only when you are not looking.',
  'There is a whole raid out there that has not been stepped on yet.',
  'The next level has fewer shiny things in it and more people with swords.',
  'Done shopping? The heroes have been gearing up while you browsed.',
  'Last chance to grow something horrible before the next lot turns up.',
  'Unspent points earn no interest. The Hoard checked.',
  'Leaving with points in your pocket is how bosses end up as rugs.',
  'Are you sure? The adventurers never are, and look at them.',
  'The Hoard will miss you. It will not say so.',
  'Your loadout looks fine. Loadouts always look fine until they are not.',
  'Somewhere out there, a hunter\'s pet is already pulling.',
  'Rock and Other Rock send their regards. Mind them on the way out.',
  'The next lot has watched a guide about you. Twice.',
  'No more mutating until the next Hoard. Horns do not grow on trees.',
  'A boss with unspent points is just a large, angry savings account.',
  'Ready? The healers say they are. The healers are lying.',
  'The way out is that way. So is the fire.',
  'Hold Swipe to keep swinging. Your other attacks still get a turn.',
  'One more look at the shelves would not hurt anyone. The next level will.',
  'Out there it is all walls, wizards and people typing GG. In here it is quiet.',
];
const LEAVE_FRESH = 7, LEAVE_KEY = 'bosshours.leaveLines';
function leaveLine() {
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(LEAVE_KEY) || '[]').filter(Number.isInteger); } catch {}
  const pool = LEAVE_LINES.map((_, i) => i).filter(i => !recent.includes(i));
  const i = pool[Math.floor(Math.random() * pool.length)];
  try { localStorage.setItem(LEAVE_KEY, JSON.stringify([...recent, i].slice(-LEAVE_FRESH))); } catch {}
  return LEAVE_LINES[i];
}
function askLeave() {
  if (storeDebug || storeDead) { closeStore(); return; }   // (the debug Hoard and the death screen's Loadout just go back)
  closeSlotPick(false);
  $('leaveText').textContent = leaveLine();
  $('leaveAsk').hidden = false;
  $('leaveBack').focus({ preventScroll: true });
  audio.play('menuGo');
}
function leaveAnswer(go) {
  $('leaveAsk').hidden = true;
  audio.play(go ? 'menuGo' : 'menuMove');
  if (go) closeStore(); else $('storeGo').focus({ preventScroll: true });
}
$('leaveBack').addEventListener('click', () => leaveAnswer(false));
$('leaveGo').addEventListener('click', () => leaveAnswer(true));

// ---------------------------------------------------------------------------------------------- the Loadout's own list

// Pressing a Loadout slot (click, Enter, or A) opens this list in the room beside the slots, its top level with the
// first slot; only one is open at a time. The arrows and the D-pad only ever walk: picking from the list is what sets
// the slot. Back or pressing the slot again shuts it.
let slotPickFor = null;
const slotPickEl = $('slotPick');
const slotBtn = i => $('tabSlots').querySelector(`button[data-slot="${i}"]`);
function markSlot(i, open) {
  const b = slotBtn(i);
  if (!b) return;
  b.setAttribute('aria-expanded', open);
  b.querySelector('i').textContent = open ? '<' : '>';
}
const loadoutOptions = () => ABILITIES.filter(a => a.id !== 'swipe' && !a.passive && !a.space && g.owned.has(a.id));
function openSlotPick(s) {
  const i = +s.dataset.slot, list = slotPickEl;
  const owned = loadoutOptions();
  if (!i || !owned.length) return;
  if (slotPickFor != null) markSlot(slotPickFor, false);
  slotPickFor = i;
  list.innerHTML = owned.map(a => {
    const j = g.slots.indexOf(a.id);
    return `<button type="button" class="pickOpt" role="option" data-pick="${a.id}" aria-selected="${j === i}">${art.icon(a.id)}<span>${a.name}</span><small>${j >= 0 && j !== i ? 'on ' + slotLabel(j) : ''}</small></button>`;
  }).join('');
  list.hidden = false;
  markSlot(i, true);
  (list.querySelector('[aria-selected="true"]') || list.querySelector('button')).focus({ preventScroll: true });
  audio.play('menuMove');
}
function closeSlotPick(refocus = true) {
  const list = slotPickEl;
  if (list.hidden) return;
  list.hidden = true;
  const i = slotPickFor;
  slotPickFor = null;
  markSlot(i, false);
  if (refocus) slotBtn(i)?.focus({ preventScroll: true });
}
$('slotPick').addEventListener('popclose', () => closeSlotPick(true));
$('slotPick').addEventListener('click', e => {
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  const i = slotPickFor;
  closeSlotPick(false);
  setSlot(g, i, b.dataset.pick);
  audio.play('menuGo');
  drawStore();
  slotBtn(i)?.focus({ preventScroll: true });
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#slotPick, button[data-slot]')) closeSlotPick(false); });

// ---------------------------------------------------------------------------------------------- buying from a controller

// On a controller the ability list is the whole shop: walking onto an ability shows it, and pressing any face button
// on it mutates it there and then (the keyboard and mouse still pick it, then press Mutate)
function mutate(id) {
  const o = abilityOffer(g, id);
  const ok = o.buyCost != null ? buyAbility(g, id, !!storeDebug) : upgradeAbility(g, id, !!storeDebug);
  if (ok) showDemo();
  return ok;
}
$('store').addEventListener('padbuy', e => {
  const t = e.target.closest('[data-sel]');
  if (!t) return;
  if (sel !== t.dataset.sel) { sel = t.dataset.sel; showDemo(); }
  if (mutate(sel)) { audio.play('buy'); redraw(drawStore); }
  else { audio.play('menuMove'); redraw(drawAbilities); }
});
$('store').addEventListener('focusin', e => {
  const t = e.target.closest?.('.item[data-sel]');
  if (!t || controls.mode !== 'pad' || t.dataset.sel === sel) return;
  sel = t.dataset.sel; showDemo(); redraw(drawAbilities);
});

$('store').addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t || t.getAttribute('aria-disabled') === 'true') return;
  if (t.closest('#slotPick, #leaveAsk')) return;
  if (t.dataset.tab) { tab = t.dataset.tab; closeSlotPick(false); redraw(drawStore); return; }
  if (t.id === 'storeGo') { askLeave(); return; }
  if (t.dataset.slot != null) { if (slotPickFor === +t.dataset.slot) { closeSlotPick(true); audio.play('menuMove'); } else openSlotPick(t); return; }
  if (t.dataset.sel) { sel = t.dataset.sel; showDemo(); redraw(drawAbilities); return; }
  let ok = false;
  if (t.id === 'abilMutate') ok = mutate(sel);
  if (t.id === 'abilUnmutate' && storeDebug) { ok = unmutateAbility(g, sel); if (ok) showDemo(); }
  if (t.id === 'healBtn') ok = healBoss(g, !!storeDebug);
  if (ok) { audio.play('buy'); redraw(drawStore); }
});
$('store').addEventListener('change', e => {
  const s = e.target.closest('select[data-slot]');
  if (s && s.value) { setSlot(g, +s.dataset.slot, s.value); redraw(drawStore); }
});
// a controller turning up mid-shop changes every key label in it
onChange(() => { if (mode === 'store') redraw(drawStore); if (mode === 'over') overNote(); });

// ---------------------------------------------------------------------------------------------- loop

// 3D: the view keeps the game's 16:9, as large as the window allows (no whole-number scale: the 3D picture has no
// pixels to keep square); the overlay keeps the same 320×180 logical coordinates. The menus still get --cw,
// --ch and --u (css px per buffer px), so the title stage sits exactly over the view.
function fit() {
  const dpr = window.devicePixelRatio || 1;
  const bar = document.querySelector(".site-topbar") ? 52 : 0;   // the desktop build has no site bar
  const availW = innerWidth, availH = innerHeight - bar;
  const fitScale = Math.min(availW / W, availH / H);
  const cssW = Math.max(1, Math.floor(W * fitScale)), cssH = Math.max(1, Math.floor(cssW * H / W));
  const st = $('stage').style;
  st.width = cssW + 'px'; st.height = cssH + 'px';
  R.setSize(cssW, cssH, dpr);
  const unit = cssW / W;
  // Render lettering at display resolution, capped at 1920 x 1080.
  hud.width = style !== 'storybook' ? Math.min(1920, Math.max(W, Math.round(cssW * dpr))) : W;
  hud.height = Math.round(hud.width * H / W);
  out.setTransform(hud.width / W, 0, 0, hud.height / H, 0, 0);
  const root = document.documentElement.style;
  root.setProperty('--cw', cssW + 'px'); root.setProperty('--ch', cssH + 'px'); root.setProperty('--u', unit);
  out.imageSmoothingEnabled = false;
}
addEventListener('resize', fit);
fit();

function drain() {
  for (const e of g.events) {
    if (e === 'over') gameOver();
    else if (e === 'store') openStore();
    else if (e === 'won') gameWon();
    else if (e === 'stage') { stageMusic(g); R.reset(g); writeSave(g); awaitLevel(g); }   // a level changed without the Hoard (the secret level's way in and out)
    else if (e === 'cowunlock') { unlockCow(); achieve(g, 'MOO'); }
    else audio.play(e);
  }
  g.events.length = 0;
}

// the ending: the clearing, the boss, its rocks, hearts, and a line of narration letterboxed at the bottom
const HEART = ['.#.#.', '#####', '#####', '.###.', '..#..'];
// 3D: one frame of the world. The renderer draws game `run` into the view; the overlay starts clean each frame.
function world(run, view) {
  if (run.map.level?.id) warmed.add(run.map.level.id);
  R.render(run, { calm, frozen, ...view });
  shown = run;
  out.globalAlpha = 1;
  out.clearRect(0, 0, W, H);
  out.imageSmoothingEnabled = false;
  // (the 2D renderer writes these over the world even on a bare frame: floating texts, barks, the thought bubble,
  // the rocks' names)
  art.drawWorldText(out, run, R.project, run.look);
}
// 3D: the picture is the renderer's (R.render(ending, { bare })); the hearts, the bars, the caption and the wash are
// the 2D ones, drawn on the overlay. A heart is a point over the boss that rises: in 3D it rises straight up.
function paintEnding(card = false) {
  world(ending, { bare: true });
  const c = out, en = ending.end;
  for (const h of en.hearts) {
    if (h.t < 0) continue;
    c.globalAlpha = h.t > 1.6 ? Math.max(0, (2.4 - h.t) / 0.8) : 1;
    const p = R.project(h.x, 12 + 9 * h.t, h.y + 9 * h.t + 11);
    if (p.z > 1) continue;
    const x = Math.round(p.x) - 2, y = Math.round(p.y) - 2;
    c.fillStyle = PAL.ink; HEART.forEach((r, j) => { for (let i = 0; i < 5; i++) if (r[i] === '#') c.fillRect(x + i - 1, y + j, 3, 1); });
    HEART.forEach((r, j) => { for (let i = 0; i < 5; i++) if (r[i] === '#') { c.fillStyle = i === 1 && j === 1 ? '#ffd0dc' : '#e2486a'; c.fillRect(x + i, y + j, 1, 1); } });
  }
  c.globalAlpha = 1;
  const warm = Math.min(0.32, en.t * 0.012);
  if (card) { c.globalAlpha = warm; c.fillStyle = '#ff9a4a'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; return; }
  // letterbox bars, the caption typed out, and a warm wash that deepens toward the end
  const k = Math.min(1, en.t / 1.2);
  c.fillStyle = '#0a0806'; c.fillRect(0, 0, W, Math.round(16 * k)); c.fillRect(0, H - Math.round(22 * k), W, 22);
  c.globalAlpha = warm; c.fillStyle = '#ff9a4a'; c.fillRect(0, 16, W, H - 38); c.globalAlpha = 1;
  if (en.caption) drawText(c, en.caption.slice(0, Math.floor(en.capT * 28)), W / 2, H - 15, PAL.cream, { align: 'center' });
  if (en.phase !== 'home') { if (en.t > 2) drawText(c, 'CLICK TO SKIP', W - 4, 5, '#6b665c', { align: 'right', shadow: false }); }
  else {
    // the last part loops until the player moves on: the prompt fades up in the lower right corner 5 s into the loop
    const a = Math.min(1, (en.t - en.at - ENDING_PROMPT) / 1.5);
    if (a > 0) drawText(c, 'ANY KEY TO CONTINUE...', W - 4, H - 8, PAL.cream, { align: 'right', alpha: a });
  }
}

function paint() {
  camera.sync();
  playControls.update(mode === 'play' && !debug.on && !g.scene && !g.walkoff && !g.boss.dead && !g.won && !waiting, g);
  if (mode === 'title' && !booted && !frozen) {   // nothing shows until the gate and the splash are done
    out.globalAlpha = 1;
    out.fillStyle = '#000';
    out.fillRect(0, 0, W, H);
    return;
  }
  if (mode === 'title') {
    // Skip the 3D draw when the illustrated cover completely hides it.
    if (cutting) out.clearRect(0, 0, W, H);
    else if (style === 'storybook' || title.cover < 1) world(attract.g, { bare: true });
    if (style === 'storybook') {
      out.globalAlpha = 0.65 + 0.35 * Math.max(0, 1 - attract.t / 0.14);
      out.fillStyle = '#000';
      out.fillRect(0, 0, W, H);
      out.globalAlpha = 1;
    }
    title.draw(out);
    return;
  }
  if (holding && !frozen) { loadingCard(); return; }   // 3D: the level's first picture is being made ready
  // with a controller the crosshair marks where the boss is facing instead of where the mouse is
  const b = g.boss, pad = controls.mode === 'pad';
  // 3D: the renderer wants the aim point in world px (a soft glow on the ground); the crosshair itself is the 2D one,
  // on the overlay: at the mouse, or where the boss's gaze lands on the ground
  const ax = pad ? b.x + Math.cos(b.face) * AIM_AT : aim.x, ay = pad ? b.y + Math.sin(b.face) * AIM_AT : aim.y;
  const perspective = !debug.on && (mode === 'play' || mode === 'paused') && camera.view(g);
  world(g, { perspective, mx: ax, my: ay, cursor: mode === 'play' && !perspective, muted: audio.muted });
  art.drawBlood(out, g);
  art.drawHud(out, g, { muted: audio.muted, portrait: R.bossPortrait });
  const now = performance.now(), passed = Math.min(0.1, (now - chatAt) / 1000);
  chatAt = now;
  if (mode === 'play' && !debug.on && !g.scene) {
    chat.update(g, passed);   // (by the clock on the wall: it only reads the game)
    // above the WRECK IT line, and above the walking pad when the game is played by touch
    if (!options.hideChat) chat.draw(out, { pixel: style === 'storybook', bottom: playControls.touch ? 124 : 156 });
  }
  if (mode === 'play') {
    let cx = mouse.x, cy = mouse.y;
    camera.overlay(out, style === 'dust' ? '#86fd7c' : '#fff0b3');
    if (perspective) { cx = W / 2; cy = H / 2; }
    else if (pad || !mouse.moved) { const p = R.project(ax, 0, ay); cx = p.x; cy = p.y; }
    art.drawCursor(out, cx, cy, g);
  }
  if (waiting) loadingCard();   // 3D: the level's models are still on their way
  debugMark();
}
// 3D: debug.js outlines things by painting its 2D sprites on the buffer, flat, which would not sit on the 3D scene.
// Its window, level jump and Hoard all work as they are; here whatever it has selected just gets a bracket on screen.
function debugMark() {
  if (!debug.on) return;
  const o = debug.selected?.o;
  if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) {
    const p = R.project(o.x, 0, o.y), q = R.project(o.x, o === g.boss ? 20 : 10, o.y);
    if (p.z < 1) {
      const x = Math.round(p.x), y0 = Math.round(q.y) - 3, y1 = Math.round(p.y) + 2, w = Math.max(5, Math.round((y1 - y0) * 0.45));
      out.fillStyle = PAL.gold;
      for (const sx of [-1, 1]) {
        out.fillRect(x + sx * w, y0, 1, y1 - y0 + 1);
        out.fillRect(Math.min(x + sx * w, x + sx * (w - 2)), y0, 3, 1); out.fillRect(Math.min(x + sx * w, x + sx * (w - 2)), y1, 3, 1);
      }
    }
  }
  drawText(out, 'DEBUG', W / 2, 150, PAL.gold, { align: 'center' });
}

// 3D: Phenotype. appearance.js turns the 2D sprite in #preview; when the renderer can draw a portrait of the 3D boss
// (R.bossPortrait, feature-detected), it is drawn each frame on a canvas laid over that one while the panel is open.
// (the marker's own preview stays the 2D one: it shows while a marker option was the last thing picked)
let pvPart = null, pvOpen = false, pvBroken = false, pvLook = null, pvKey = '';
document.addEventListener('change', e => { const r = e.target.closest?.('#lookRows input[data-part]'); pvPart = r ? r.dataset.part : e.target.id === 'furCow' ? 'fur' : pvPart; });
document.addEventListener('pointerdown', e => { if (e.target.closest?.('#furPick, #furNatural, #lookDie, #lookRevert')) pvPart = null; });
function paintPreview(now) {
  const cv = $('preview3d'), open = menu.open === 'settings';
  if (open && !pvOpen) pvPart = null;
  pvOpen = open;
  let ok = false;
  if (open && !pvBroken && typeof R.bossPortrait === 'function' && pvPart !== 'marker') {
    // (a full turn in 4.48 s, as the sprite does: 32 headings, 140 ms each)
    // (the look being tried on; the same object from frame to frame until something in it changes)
    const lk = currentLook(), key = JSON.stringify(lk);
    if (key !== pvKey) { pvKey = key; pvLook = lk; }
    try { ok = R.bossPortrait(cv, pvLook, (now % 4480) / 4480 * Math.PI * 2) !== false; }
    catch (e) { pvBroken = true; console.warn('[endgame3d] bossPortrait', e); }
  }
  if (cv.hidden === ok) cv.hidden = !ok;
}

// the controller, once a frame: the menus get first say (walking, picking, binding, fullscreen); otherwise its
// buttons go to the boss, or move the ending on
function padFrame(dt) {
  poll();
  if (debug.on || menu.pad(mode, dt)) return;
  if (mode === 'play') {
    playControls.gamepad();
    for (const a of [...SLOTS, 'space']) if (hit(controls.pad[a])) press[a] = true;
    if (hit(controls.pad.pause)) pause();
  }
  if (mode === 'ending' && (hit(PAD_A) || hit(PAD_B) || hit(controls.pad.pause))) endingDone();
}

// ?fps=1: a little meter (frames per second over the last second, the worst frame, draw calls, triangles, pixel
// ratio), so the frame rate can be read on real hardware
const fpsBox = /[?&]fps=1/.test(location.search) ? Object.assign(document.body.appendChild(document.createElement('div')), {
  style: 'position:fixed;right:6px;top:58px;z-index:10000;font:12px/1.3 monospace;color:#fff3d6;background:rgba(20,16,12,.72);padding:4px 7px;border-radius:4px;pointer-events:none;white-space:pre',
}) : null;
const fpsS = { n: 0, t0: performance.now(), worst: 0, prev: performance.now() };
function fpsTick(now) {
  const ft = now - fpsS.prev; fpsS.prev = now; fpsS.n++; fpsS.worst = Math.max(fpsS.worst, ft);
  if (now - fpsS.t0 < 1000) return;
  const st = R.stats(), fps = fpsS.n * 1000 / (now - fpsS.t0);
  fpsBox.textContent = `${fps.toFixed(1)} fps  worst ${fpsS.worst.toFixed(0)} ms
${st.calls} calls  ${(st.tris / 1000).toFixed(0)}k tris  ${R.renderer.getPixelRatio()}x ${R.qualityInfo ? (i => `${i.name}${i.auto ? ' auto' : ''} ${i.frameMs}ms`)(R.qualityInfo()) : R.quality}`;
  fpsS.n = 0; fpsS.t0 = now; fpsS.worst = 0;
}

function frame(now) {
  if (fpsBox) fpsTick(now);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (booted) padFrame(dt);
  menu.draw(mode);
  paintPreview(now);
  if (mode === 'play' && !frozen && !waiting) {
    refreshAim();
    acc += dt;
    while (acc >= DT && mode === 'play') {
      if (unkillable()) g.boss.hp = g.boss.maxhp;
      step(g, readInput(), DT);
      for (const k in press) delete press[k];
      acc -= DT;
      drain();
    }
    audio.setCombat(g.parties.some(p => p.engaged));
  }
  if (mode === 'title' && !frozen && booted && !cutting) {
    // 3D: the next clip is cut to here, a few frames before attract.update would cut to it, so it can be on a level
    // whose models are loaded (attractNext); and a clip that is on one that is not (the very first) is replaced
    if (assetsDone && attract.t + dt + 2 / 60 >= attract.dur) attractNext();
    attract.update(dt);
    for (let i = 0; i < 3 && assetsDone && !R.levelReady(attract.g.map.level?.id || 'clearing'); i++) attractNext();
    warmCut();
  }
  if (mode === 'title' && !frozen && booted) {
    title.update(dt);
    if (title.done) menu.reveal();
  }
  if (mode === 'won' && ending) {
    endingStep(ending, Math.min(dt, 0.05));
    ending.events.length = 0;
    paintEnding(true); requestAnimationFrame(frame); return;
  }
  if (mode === 'ending') {
    acc += dt;
    while (acc >= DT && mode === 'ending') {
      endingStep(ending, DT);
      for (const e of ending.events) audio.play(e);
      ending.events.length = 0;
      acc -= DT;
    }
    if (!film) paintEnding();   // (the walk home never ends by itself: see endingDone)
    else if (ending.end.t >= duration) endingDone();
    else film.paint(ending.end.t);
    requestAnimationFrame(frame);
    return;
  }
  paint();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

boot();

// leaving the page keeps your place
addEventListener('pagehide', () => { if (mode === 'play' || mode === 'paused' || mode === 'store') saveNow(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && (mode === 'play' || mode === 'paused' || mode === 'store')) saveNow(); });

// headless test hooks
if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
  // 3D: every member of the 2D game's __bh, with the same names and meaning (aim is in world px here, not buffer px),
  // plus R, models, assetsReady, tick, shot, stats, jump, pause, resume, drain, waiting
  window.__bh3 = {
    get g() { return g; },
    get mode() { return mode; },
    debug,
    get title() { return title; },
    goTitle,
    // (start(run) as in 2D; with no run it starts a fresh one, which is what the 3D tools call)
    start(next) { if (next) start(next); else newRun(); return mode; },
    win: () => gameWon(),
    get booted() { return booted; },
    get ending() { return ending; },
    newRun,
    respawn,
    attract,
    saveNow,
    readSave,
    saveInfo,
    unlockCow: () => import('/the-endgame-is-me/js/save.js').then(m => m.unlockCow()),
    audio,
    openStore, closeStore,
    tab(t) { tab = t; drawStore(); },
    freeze(on = true) { frozen = on; },
    // covers the page with a magnified crop of the buffer (w buffer px wide), for close-up screenshots
    zoom(cx, cy, w = 100) {
      let z = document.getElementById('bhzoom');
      if (!cx && z) { z.remove(); return; }
      if (!z) { z = document.createElement('canvas'); z.id = 'bhzoom'; z.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99;image-rendering:pixelated'; document.body.appendChild(z); }
      z.width = 1200; z.height = 900;
      // (3D: the view is painted again first, so the WebGL canvas still holds its frame when it is copied; then the overlay)
      paint();
      const c = z.getContext('2d'), s = canvas.width / W, h = w * 0.75;
      c.imageSmoothingEnabled = true;
      c.drawImage(canvas, (cx - w / 2) * s, (cy - h / 2) * s, w * s, h * s, 0, 0, 1200, 900);
      c.imageSmoothingEnabled = false;
      const k = hud.width / W;
      c.drawImage(hud, (cx - w / 2) * k, (cy - h / 2) * k, w * k, h * k, 0, 0, 1200, 900);
    },
    // aim at a world point, as the mouse would (it holds until the real mouse moves)
    aim(x, y) { aim = { x, y }; mouse.moved = false; },
    input: () => readInput(),
    controls: () => import('/the-endgame-is-me/js/controls.js'),
    menu,
    // steps n frames with the given input (and renders once at the end)
    step(n = 60, inp = {}) {
      for (let i = 0; i < n; i++) { if (unkillable()) g.boss.hp = g.boss.maxhp; step(g, { mx: g.boss.x + 30, my: g.boss.y, ax: 0, ay: 0, press: {}, hold: {}, ...inp }, DT); inp = { ...inp, press: {} }; }
      drain();
      paint();
      return { t: g.t, score: Math.round(g.score), hp: Math.round(g.boss.hp), units: g.units.length, mult: g.mult };
    },
    world: () => import('/the-endgame-is-me/js/world.js'),
    level: async n => { jumpToLevel(g, n); R.reset(g); stageMusic(g); await R.ensureLevel(g.map.level.id); paint(); return g.map.name; },
    // 3D extras
    R, models, assetsReady,
    get waiting() { return waiting; },
    pause, resume, drain, applyStyle,
    // steps one frame without drawing (for bots), draining events as the game would
    tick(inp) { if (unkillable()) g.boss.hp = g.boss.maxhp; step(g, { mx: g.boss.x + 30, my: g.boss.y, ax: 0, ay: 0, press: {}, hold: {}, ...inp }, DT); drain(); },
    shot() { paint(); return R.stats(); },
    stats: () => R.stats(),
    // drops the run straight into level n (1..7; past 7: the secret level), starting a run first if none is on
    async jump(n) {
      if (mode !== 'play') newRun();
      jumpToLevel(g, n);
      g.events.length = 0;
      R.reset(g);
      stageMusic(g);
      await R.ensureLevel(g.map.level.id);
      paint();
      return g.map.name;
    },
  };
}
