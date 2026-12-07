// The Endgame is 3D (DEMO): the page. A trimmed copy of the 2D game's main.js flow (sound gate, title, play, pause,
// game over and respawn, and DEMO COMPLETE where the 2D game would open the Hoard after Level 1). The rules, controls,
// sounds and music are the 2D game's own modules, imported unchanged; only the picture is new (render3d.js, hud.js).

import { createGame, step, W, H } from '/the-endgame-is-me/js/world.js';
import { createAudio } from '/the-endgame-is-me/js/audio.js';
import { setScene } from '/the-endgame-is-me/js/music.js';
import { currentLook, bossName } from '/the-endgame-is-me/js/appearance.js';
import { isSecretName } from '/the-endgame-is-me/js/debug.js';
import { controls, keyAction, poll, hit, held, stick, dpad, setMode, padName, slotLabel, spaceLabel, onChange, SLOTS, PAD_A, PAD_B, PAD_SELECT, fullscreen } from '/the-endgame-is-me/js/controls.js';
import { createRenderer3D } from './render3d.js';
import { loadAssets, models } from './assets3d.js';
import { drawHud, drawBlood, drawCursor, drawWorldText } from './hud.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.floor(n).toLocaleString('en-US');
const view = $('view'), hud = $('hud'), hctx = hud.getContext('2d');
const audio = createAudio();

let R;
// ?q=low or ?q=high forces the quality (default: low on software GL, high otherwise)
try { R = createRenderer3D(view, { quality: new URLSearchParams(location.search).get('q') || undefined }); }
catch (e) { console.warn('[endgame3d] no WebGL', e); $('nogl').hidden = false; throw e; }

// ---------------------------------------------------------------------------------------------- saved things

// (its own best score: the 2D game's is for the whole campaign)
const BEST_KEY = 'endgame3d.best.v1';
let best = 0;
try { best = Number(JSON.parse(localStorage.getItem(BEST_KEY) || '{}').score) || 0; } catch {}
function showBest() { $('best').textContent = best ? `Best shift: ${fmt(best)}` : ''; }
showBest();
let calm = false;   // the 2D game's Settings: screen shake off
try { calm = localStorage.getItem('bosshours.calm') === '1'; } catch {}

// a boss named after the 2D game's debug keys cannot be hurt (main.js: unkillable), and the pause card says why
const unkillable = () => isSecretName(bossName());
function secretHint() {
  const on = unkillable(), el = $('pausedSecret');
  el.hidden = !on;
  el.textContent = on ? 'Nothing can hurt you. Hold Shift and Ctrl, press , then . to see why.' : '';
}
const fresh = () => { const run = createGame(undefined, currentLook()); run.boss.name = bossName(); return run; };
let g = fresh();
let mode = 'title';   // title | play | paused | over | done
const DT = 1 / 60;
let acc = 0, last = performance.now();
let frozen = false;   // tests only: stop the clock so a screenshot shows exactly the stepped state
let booted = false;
let titleK = 1;       // 1 on the title's wide shot, easing to 0 (the play camera) once a run starts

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
    (function watch() { poll(); if (controls.gamepad?.connected && [...Array(17).keys()].some(i => hit(i))) go(); else raf = requestAnimationFrame(watch); })();
  });
}
(async () => {
  if (await soundBlocked()) await soundGate();
  poll();
  booted = true;
  last = performance.now();
  audio.unlock();
  audio.setStage('title');
  $('startBtn').focus({ preventScroll: true });
})();

// the models: placeholders until the GLBs arrive, then everything is rebuilt from them
let assetsDone = false;
$("startBtn").disabled = true; $("startBtn").dataset.label = $("startBtn").textContent; $("startBtn").textContent = "Loading…";
$("loadBar").hidden = false;
const assetsReady = loadAssets((n, of) => {
  $('loadBar').hidden = n >= of;
  $('loadBar').firstElementChild.style.width = `${Math.round(n / of * 100)}%`;
}).then(files => { if (files.length) R.rebuild(); return files; }).finally(() => {
  assetsDone = true; $("loadBar").hidden = true;
  const b = $("startBtn"); b.disabled = false; b.textContent = b.dataset.label;
  if (mode === "title") b.focus({ preventScroll: true });
});

// ---------------------------------------------------------------------------------------------- input

const keys = new Set();
const mouse = { cx: null, cy: null, l: false, moved: false };
const press = {};
const WALK = new Set(['up', 'down', 'left', 'right']);
let aim = { x: W / 2 + 40, y: H / 2 };   // world px under the mouse, refreshed once a frame

addEventListener('keydown', e => {
  if (!/^(Shift|Control|Alt|Meta)/.test(e.code)) setMode('keyboard');
  if (e.target.closest?.('a, button, select') && ['Enter', 'Space'].includes(e.code)) return;
  if (mode === 'over' && (e.code === 'KeyR' || e.code === 'Enter')) { e.preventDefault(); audio.play('menuGo'); respawn(); return; }
  if (mode === 'title' && e.code === 'Enter' && booted) { e.preventDefault(); audio.play('menuGo'); begin(); return; }
  if (e.code === 'KeyM') { audio.toggleMute(); return; }
  // (no keyboard fullscreen, as in the 2D game: F is Fire Breath's spare key there (controls.js KB_SPARE), so
  // keyAction('KeyF') is never empty. Select does it on a controller, F11 on a keyboard)
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); return; }
  if (mode === 'paused' && e.code === 'Space') { e.preventDefault(); resume(); return; }
  const a = keyAction(e.code);
  if (a || ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!e.repeat && a && !WALK.has(a)) press[a] = true;
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.l = false; if (mode === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });

let lastPt = null;
addEventListener('pointermove', e => {
  mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.moved = true;
  if (lastPt && Math.hypot(e.clientX - lastPt[0], e.clientY - lastPt[1]) > 6) setMode('keyboard');
  lastPt = [e.clientX, e.clientY];
});
view.addEventListener('pointerdown', e => {
  mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.moved = true;
  setMode('keyboard');
  view.focus();
  if (mode !== 'play') return;
  refreshAim();
  if (e.button === 0) { press.slot0 = true; mouse.l = true; }
  if (e.button === 2) press.slot1 = true;
});
addEventListener('pointerup', e => { if (e.button === 0) mouse.l = false; });
addEventListener('contextmenu', e => e.preventDefault());

// the mouse ray, cast onto the ground
function refreshAim() {
  if (!mouse.moved || mouse.cx == null) return;
  const p = R.pick(mouse.cx, mouse.cy);
  if (p) aim = p;
}

// With a controller the boss has no mouse to look at, so it looks ahead of itself (main.js: TURN, AIM_AT)
const TURN = 3.4, AIM_AT = 40;
function readInput() {
  const b = g.boss;
  let r = false, l = false, u = false, d = false, slot0 = mouse.l;
  for (const c of keys) {
    const a = keyAction(c);
    if (a === 'right') r = true; else if (a === 'left') l = true; else if (a === 'down') d = true; else if (a === 'up') u = true; else if (a === 'slot0') slot0 = true;
  }
  let ax = (r ? 1 : 0) - (l ? 1 : 0), ay = (d ? 1 : 0) - (u ? 1 : 0);
  let mx = aim.x, my = aim.y;
  if (controls.gamepad.connected) {
    let turn = 0, face = null;
    for (const s of ['left', 'right']) {
      const [x, y] = stick(s), role = controls.sticks[s];
      if (role === 'move') { ax += x; ay += y; }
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
  const len = Math.hypot(ax, ay);
  if (len > 1) { ax /= len; ay /= len; }
  return { mx, my, ax, ay, press: { ...press }, hold: { slot0 } };
}

// ---------------------------------------------------------------------------------------------- flow

const hideAll = () => { for (const id of ['title', 'over', 'paused', 'done']) $(id).hidden = true; };
// (the 2D start() also sets g.counts, so real play fills the Humanstiary's tallies and earns achievements. The demo
// leaves it off on purpose: it must not write into the 2D game's achievement or tally storage. The rules don't read it.)
function start(next) {
  audio.unlock();
  setScene(null);
  if (next !== g) { g = next; R.reset(); }
  acc = 0;
  for (const k in press) delete press[k];
  mode = 'play';
  hideAll();
  audio.setStage(1, 1);
  last = performance.now();
  view.focus();
}
// from the title: the run that has been standing there behind the card (so the scene doesn't jump)
function begin() { if (!assetsDone) return; start(g.t === 0 ? g : fresh()); }
function newRun() { start(fresh()); }
// (the 2D game respawns from its save; the demo has no saves, so a respawn is a fresh Level 1)
function respawn() { titleK = 0; newRun(); }
function pause() { mode = 'paused'; secretHint(); $('paused').hidden = false; $('resume').focus({ preventScroll: true }); }
function resume() { mode = 'play'; $('paused').hidden = true; last = performance.now(); view.focus(); }

const LINES = {
  raid: ['by a raid.', 'They are arguing about who gets your fur.'],
  dungeon: ['by five people who met an hour ago.', 'One of them was AFK for most of it.'],
  rider: ['by a quiet man on a horse.', 'The horse did not help.'],
};
function keepBest() {
  const newBest = g.score > best;
  if (newBest) { best = Math.floor(g.score); try { localStorage.setItem(BEST_KEY, JSON.stringify({ score: best, at: Date.now() })); } catch {} }
  showBest();
  return newBest;
}
const clock = () => `${Math.floor(g.t / 60)}:${String(Math.floor(g.t % 60)).padStart(2, '0')}`;
function overNote() {
  $('overNote').textContent = `Bosses respawn on reset. Reset is whenever you press ${controls.mode === 'pad' ? padName(PAD_A) : 'R'}.`;
}
// (the combat music plays on under the defeat card, as in the 2D game; only the demo's end stops it)
function gameOver() {
  mode = 'over';
  const killer = Object.entries(g.blame).sort((a, b) => b[1] - a[1])[0][0];
  const [a, b] = LINES[killer] || LINES.dungeon;
  $('overBy').textContent = a;
  $('overSub').textContent = b;
  const newBest = keepBest();
  $('stats').innerHTML = [
    ['Score', fmt(g.score) + (newBest ? ' <em>new best</em>' : '')],
    ['Shift length', clock()],
    ['Levels cleared', g.maps],
    ['Laps between rocks', g.laps],
    ['Adventurers eaten', g.kills],
    ['Raids wiped', g.wipes.raid + g.wipes.final],
    ['5-mans wiped', g.wipes.dungeon],
    ['Horse guys', g.wipes.rider],
    ['Points spent', fmt(g.spent)],
    ['Adds summoned', g.summoned],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  overNote();
  $('over').hidden = false;
  $('again').focus();
}
// Level 1 is cleared: where the 2D game opens the Hoard, the demo ends
function demoDone() {
  if (mode === 'done') return;
  mode = 'done';
  audio.setCombat(false);
  const newBest = keepBest();
  $('doneStats').innerHTML = [
    ['Score', fmt(g.score) + (newBest ? ' <em>new best</em>' : '')],
    ['Time', clock()],
    ['Laps between rocks', g.laps],
    ['Adventurers eaten', g.kills],
    ['Raids wiped', g.wipes.raid + g.wipes.final],
    ['5-mans wiped', g.wipes.dungeon],
    ['Horse guys', g.wipes.rider],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('doneLine').textContent = g.wipes.final ? 'The Clearing is yours. The 40-man is a pile of loot and regret.' : 'The Clearing is yours. Some of the 40-man got away, and they will tell everyone.';
  $('done').hidden = false;
  $('done').querySelector('.btn').focus({ preventScroll: true });
}

// the 2D menus' sounds: menuGo on a press, menuMove when the focus walks to another button
const go = f => () => { audio.play('menuGo'); f(); };
$('startBtn').addEventListener('click', go(() => { if (booted) begin(); }));
$('again').addEventListener('click', go(respawn));
$('resume').addEventListener('click', go(resume));
$('restart').addEventListener('click', go(() => { titleK = 0; newRun(); }));
$('doneAgain').addEventListener('click', go(() => { titleK = 0; newRun(); }));
let focusWas = null, pointerAt = -1e9;
addEventListener('pointerdown', () => { pointerAt = performance.now(); }, true);
document.addEventListener('focusin', e => {
  const b = e.target.closest?.('.overlay button, .overlay a.btn');
  // (a click is its own menuGo: only a walk with the keys or the D-pad moves)
  if (b && focusWas && b !== focusWas && booted && mode !== 'play' && performance.now() - pointerAt > 400) audio.play('menuMove');
  focusWas = b || null;
});
onChange(() => { if (mode === 'over') overNote(); });

function drain() {
  for (const e of g.events) {
    if (e === 'over') gameOver();
    else if (e === 'store' || e === 'won') demoDone();
    else if (e === 'stage' || e === 'cowunlock' || e === 'newmap') {}
    else audio.play(e);
  }
  g.events.length = 0;
}

// ---------------------------------------------------------------------------------------------- layout

// the view keeps the game's 16:9, as large as the window allows; the HUD canvas is 320×180 scaled over it
function fit() {
  const bar = document.querySelector('.site-topbar') ? 52 : 0;
  const availW = innerWidth, availH = innerHeight - bar;
  const s = Math.min(availW / W, availH / H);
  const cssW = Math.floor(W * s), cssH = Math.floor(H * s);
  const st = $('stage').style;
  st.width = cssW + 'px'; st.height = cssH + 'px';
  R.setSize(cssW, cssH, window.devicePixelRatio || 1);
}
addEventListener('resize', fit);
fit();

// ---------------------------------------------------------------------------------------------- loop

function paint() {
  const b = g.boss, pad = controls.mode === 'pad';
  const ax = pad ? b.x + Math.cos(b.face) * AIM_AT : aim.x, ay = pad ? b.y + Math.sin(b.face) * AIM_AT : aim.y;
  R.render(g, { cursor: mode === 'play', mx: ax, my: ay, calm, titleK, frozen, live: mode === 'title' });
  hctx.clearRect(0, 0, W, H);
  hctx.imageSmoothingEnabled = false;
  if (mode === 'title') return;
  drawWorldText(hctx, g, R.project, g.look);
  drawBlood(hctx, g);
  drawHud(hctx, g, { muted: audio.muted });
  if (mode === 'play') {
    // the crosshair: where the mouse is (or, with a controller, where the boss is looking)
    let cx, cy;
    if (pad || mouse.cx == null) { const p = R.project(ax, 0, ay); cx = p.x; cy = p.y; }
    else { const r = view.getBoundingClientRect(); cx = (mouse.cx - r.left) / r.width * W; cy = (mouse.cy - r.top) / r.height * H; }
    drawCursor(hctx, cx, cy, g);
  }
}

// the controller, once a frame: its buttons go to the boss, or press whatever button has the focus in a card
function padFrame() {
  poll();
  // Select is fullscreen anywhere, as in the 2D game's menus (a browser may refuse it from a controller button: F11 then)
  if (hit(PAD_SELECT)) fullscreen();
  if (mode === 'play') {
    for (const a of [...SLOTS, 'space']) if (hit(controls.pad[a])) press[a] = true;
    if (hit(controls.pad.pause)) pause();
  } else if (hit(PAD_A) || hit(controls.pad.pause)) {
    if (mode === 'title') { audio.play('menuGo'); begin(); }
    else if (mode === 'paused') { audio.play('menuGo'); resume(); }
    else if (mode === 'over') { audio.play('menuGo'); respawn(); }
    else document.activeElement?.click?.();
  } else if (hit(PAD_B) && mode === 'paused') { audio.play('menuGo'); resume(); }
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
${st.calls} calls  ${(st.tris / 1000).toFixed(0)}k tris  ${R.renderer.getPixelRatio()}x ${R.quality}`;
  fpsS.n = 0; fpsS.t0 = now; fpsS.worst = 0;
}

function frame(now) {
  if (fpsBox) fpsTick(now);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (booted) padFrame();
  if (mode !== 'title') titleK = Math.max(0, titleK - dt / 1.4);
  if (mode === 'play' && !frozen) {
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
  paint();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------------------------------------- test hooks

if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
  window.__bh3 = {
    get g() { return g; },
    get mode() { return mode; },
    get booted() { return booted; },
    R, audio, models, assetsReady,
    start() { titleK = 0; begin(); return mode; },
    newRun, respawn, pause, resume, demoDone,
    freeze(on = true) { frozen = on; },
    // aim at a world point, as the mouse would
    aim(x, y) { aim = { x, y }; mouse.moved = false; },
    input: () => readInput(),
    // steps n frames with the given input (like __bh.step), then drains events and renders once
    step(n = 60, inp = {}) {
      for (let i = 0; i < n; i++) { if (unkillable()) g.boss.hp = g.boss.maxhp; step(g, { mx: g.boss.x + 30, my: g.boss.y, ax: 0, ay: 0, press: {}, hold: {}, ...inp }, DT); inp = { ...inp, press: {} }; }
      drain();
      paint();
      return { t: g.t, score: Math.round(g.score), hp: Math.round(g.boss.hp), units: g.units.length, mult: g.mult, mode };
    },
    // steps without rendering (for bots), draining events as the game would
    tick(inp) { if (unkillable()) g.boss.hp = g.boss.maxhp; step(g, { mx: g.boss.x + 30, my: g.boss.y, ax: 0, ay: 0, press: {}, hold: {}, ...inp }, DT); drain(); },
    shot() { paint(); return R.stats(); },
    stats: () => R.stats(),
    drain,
    world: () => import('/the-endgame-is-me/js/world.js'),
  };
}
