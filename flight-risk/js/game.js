import { T, buildWorld, makeProps, tickThermal, markFlat } from './world.js';
import { wingTrails } from './trails.js';
import { makeCraftModel, makeJumpPlane } from './models.js';
import { MISSIONS, LICENSES, FREE, rate } from './missions.js';
import { Run, DT, BOAT, fmtTime } from './sim.js';
import { SPECS, MAX_TILT, JUMP_SPEED } from './craft.js';
import { autopilot } from './auto.js';
import * as A from './audio.js';
import { tracks } from './radio.js';
import { RUNWAY, SIZE, HALF } from './terrain.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── Save ───────────────────────────────────────────────────────
const SAVE_KEY = 'flightrisk.v1';
const save = { best: {}, invert: false, sound: true, music: true, track: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* fresh start */ }
if (!Number.isInteger(save.track) || !tracks[save.track]) save.track = 0;
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const passed = id => (save.best[id] ?? -1) >= 55;
const licenseDone = i => MISSIONS.filter(m => m.lic === i).every(m => passed(m.id));
const licenseOpen = i => i === 0 || licenseDone(i - 1);

// ── Renderer & world ───────────────────────────────────────────
for (const m of MISSIONS) if (m.target?.x !== undefined) markFlat(m.target.x, m.target.z, m.target.r);
for (const m of MISSIONS) if (m.start.agl === 0) markFlat(m.start.x, m.start.z, 10);
const canvas = $('#view'), title = $('#title');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
const camera = new T.PerspectiveCamera(62, 1, .4, 12000);
const { scene, sun, sky, sea, terrainGrid } = buildWorld();
const SUN_DIR = new T.Vector3(.45, .6, -.65).normalize();

function resize() {
  const r = canvas.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.fov = camera.aspect < 1 ? 78 : 62;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();

// ── State ──────────────────────────────────────────────────────
let mode = 'title';        // title | brief | fly | result | free | issued
let run = null, mission = null, props = null, model = null, jump = null;
let attract = false, paused = false, botOn = false, camMode = 0;
let acc = 0, ended = 0, lastInp = { roll: 0, pitch: 0, thrust: 0, ease: 0, action: false };
let pendingIssue = -1, warned = 0, flashT = 0;

// Only per-run resources are discarded. Texture maps stay shared.
function release(group) {
  scene.remove(group);
  group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
}

function clearRun() {
  stopLook(true);
  for (const group of [props?.group,model,jump]) if (group) release(group);
  props = model = jump = null;
}

function startRun(m, opts = {}) {
  clearRun();
  mission = m; attract = !!opts.attract; run = new Run(m);
  props = makeProps(run); scene.add(props.group);
  props.trails = wingTrails(props.group, run);
  model = makeCraftModel(m.craft); model.rotation.order = 'YXZ'; scene.add(model);
  if (m.craft === 'skydiver') {
    jump = makeJumpPlane(); jump.rotation.order = 'YXZ';
    jump.position.set(run.craft.x, run.craft.y + 6, run.craft.z); jump.rotation.y = run.craft.yaw;
    scene.add(jump);
  }
  acc = 0; ended = 0; warned = 0; paused = false; camMode = attract ? 0 : camMode;
  pull = 0;
  remember(); pose();
  placeModel();
  snapCamera();
}

// ── Input ──────────────────────────────────────────────────────
// Parachute free-look is a camera offset, never a steering input.
const drag = { id:null, x:0, y:0, yaw:0, elevation:0 };
function canLook() {
  return !paused && !attract && (mode === 'fly' || mode === 'free') &&
    run?.state === 'fly' && run.craft.kind === 'skydiver';
}
function stopLook(reset = false) {
  const id = drag.id;
  drag.id = null;
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  canvas.style.cursor = '';
  // Return by the shorter arc even if the player has turned all the way around.
  drag.yaw = Math.atan2(Math.sin(drag.yaw), Math.cos(drag.yaw));
  if (reset) drag.yaw = drag.elevation = 0;
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.button !== 0 || !canLook()) return;
  canvas.setPointerCapture(e.pointerId);
  drag.id = e.pointerId;
  drag.x = e.clientX; drag.y = e.clientY;
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', e => {
  if (drag.id !== e.pointerId) return;
  if (!(e.buttons & 1)) return stopLook();
  const speed = Math.PI / Math.min(520, canvas.clientWidth * .46);
  drag.yaw -= (e.clientX - drag.x) * speed;
  drag.elevation = clamp(drag.elevation + (e.clientY - drag.y) * speed, -2.5, 1.6);
  drag.x = e.clientX; drag.y = e.clientY;
});
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event, e => { if (drag.id === e.pointerId) stopLook(); });
}
addEventListener('blur', () => stopLook());

const keys = new Set();
const touch = { x: 0, y: 0, burn: false, ease: false };
let actionLatch = false;
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && (mode === 'fly' || mode === 'free')) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  A.init();
  if (!radio.hidden && !e.altKey && !e.ctrlKey && !e.metaKey &&
      (e.code === 'BracketLeft' || e.code === 'BracketRight')) {
    e.preventDefault();
    switchTrack(e.code === 'BracketLeft' ? -1 : 1);
    return;
  }
  if (mode === 'fly' || mode === 'free') {
    if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    else if (e.code === 'KeyC') camMode = (camMode + 1) % 3;
    else if (e.code === 'KeyR') retry();
  } else if (mode === 'result' && e.code === 'KeyR') retry();
  else if (mode === 'brief' && e.code === 'Enter') fly();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const k = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;

// A key is all or nothing, and a stick isn't. Ease the keyboard's elevator in so a
// tap is a nudge and a flare can be judged.
let pull = 0;
function readInput() {
  let roll = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA');
  let pitch = k('ArrowDown', 'KeyS') - k('ArrowUp', 'KeyW');
  let thrust = k('Space', 'KeyE'), ease = k('ShiftLeft', 'ShiftRight', 'KeyQ');
  if (run.craft.kind === 'glider' || run.craft.kind === 'plane') {
    const rate = pitch && pitch * pull >= 0 ? 4 : 9;
    pitch = pull += clamp(pitch - pull, -rate*DT, rate*DT);
  }
  for (const pad of navigator.getGamepads?.() || []) {
    if (!pad) continue;
    const dz = v => Math.abs(v) < .15 ? 0 : v;
    roll += dz(pad.axes[0] || 0); pitch += dz(pad.axes[1] || 0);
    if (pad.buttons[0]?.pressed || (pad.buttons[7]?.value || 0) > .3) thrust = 1;
    if (pad.buttons[1]?.pressed || (pad.buttons[6]?.value || 0) > .3) ease = 1;
    if (pad.buttons[9]?.pressed && !readInput.start) togglePause();
    readInput.start = pad.buttons[9]?.pressed;
  }
  roll += touch.x; pitch += touch.y;
  if (touch.burn) thrust = 1;
  if (touch.ease) ease = 1;
  const kind = run.craft.kind;
  if (save.invert && (kind === 'glider' || kind === 'plane')) pitch = -pitch;
  const action = thrust && !actionLatch;
  actionLatch = !!thrust;
  return { roll: clamp(roll, -1, 1), pitch: clamp(pitch, -1, 1), thrust, ease, action };
}

// Touch controls: a virtual stick on the left, BURN / EASE on the right.
const coarse = matchMedia('(pointer: coarse)').matches;
{
  const stick = $('#stick'), knob = $('#knob');
  let id = null, cx = 0, cy = 0;
  stick.addEventListener('pointerdown', e => { id = e.pointerId; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; stick.setPointerCapture(id); move(e); A.init(); });
  const move = e => {
    if (e.pointerId !== id) return;
    const radius = stick.clientWidth * .4;
    const dx = clamp((e.clientX - cx) / radius, -1, 1), dy = clamp((e.clientY - cy) / radius, -1, 1);
    touch.x = dx; touch.y = dy;
    knob.style.transform = `translate(${dx * radius * .7}px,${dy * radius * .7}px)`;
  };
  stick.addEventListener('pointermove', move);
  const up = e => { if (e.pointerId !== id) return; id = null; touch.x = touch.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
  for (const [sel, key] of [['#tBurn', 'burn'], ['#tEase', 'ease']]) {
    const b = $(sel);
    b.addEventListener('pointerdown', e => { touch[key] = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); A.init(); });
    const off = () => { touch[key] = false; b.classList.remove('on'); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  }
  $('#tPause').addEventListener('click', togglePause);
}

// One player moves between the hangar, HUD and pause menu without
// restarting the arrangement. The course missions keep their original mix.
const radio = $('#radio');
function renderRadio() {
  const track = tracks[save.track];
  $('#track').textContent = track.name;
  $('#tuning').textContent = !save.sound ? 'Muted' : !save.music ? 'Off' :
    String(save.track + 1).padStart(2, '0') + ' / ' + String(tracks.length).padStart(2, '0');
  $('#radioPower').setAttribute('aria-pressed', save.music);
}
function switchTrack(delta) {
  A.init();
  save.track = (save.track + delta + tracks.length) % tracks.length;
  persist();
  renderRadio();
  A.flightMusic(save.track);
}
$('#previousTrack').onclick = () => switchTrack(-1);
$('#nextTrack').onclick = () => switchTrack(1);

// ── Screens ────────────────────────────────────────────────────
const SCREENS = ['title', 'board', 'brief', 'result', 'issued', 'free', 'help', 'pause'];
function show(name) {
  for (const s of SCREENS) $('#' + s).hidden = s !== name;
  const flying = name === null;
  if (!flying) stopLook(true);
  $('#hud').hidden = !flying;
  $('#touch').hidden = !(flying && coarse);
  if (flying && coarse) {
    const labels = { glider: [], plane: ['POWER +', 'POWER −'], jetpack: ['BURN','EASE'], skydiver: ['CHUTE'] };
    const [burn,ease] = labels[mission.craft];
    $('#tBurn').hidden = !burn;
    $('#tEase').hidden = !ease;
    $('#tBurn').textContent = burn || '';
    $('#tEase').textContent = ease || '';
  }
  if (name === 'title') A.update({quiet:true});
  const host = name === 'free' ? $('#pickerRadio') :
    mode === 'free' && flying ? $('#flightRadio') :
    mode === 'free' && name === 'pause' ? $('#pauseRadio') : null;
  radio.hidden = !host;
  if (host) host.append(radio);
  A.menuMusic(!host && !flying && name !== 'pause');
  A.flightMusic(host ? save.track : null);
  if (name === 'pause') $('#pQuit').textContent = mission.free ? 'Main menu' : 'Quit to board';
  if (flying) document.activeElement?.blur?.();
  else setTimeout(() => { const el = $('#' + name); (el?.querySelector('.big.hot') || el?.querySelector('.big'))?.focus({ preventScroll: true }); }, 30);
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
function go(where) {
  A.sfx('click');
  if (where === 'title') { mode = 'title'; startAttract(); show('title'); }
  else if (where === 'board') { mode = 'title'; if (!attract) startAttract(); renderBoard(); show('board'); }
}
$('#goLicenses').onclick = () => go('board');
$('#goFree').onclick = () => { A.sfx('click'); renderFree(); show('free'); };
$('#goHelp').onclick = () => { A.sfx('click'); show('help'); };
$('#invert').checked = save.invert;
$('#invert').onchange = e => { save.invert = e.target.checked; persist(); };

const preview = kind => `<i class="model ${kind}" aria-hidden="true"></i>`;
const wings = n => `<span class="wings">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

function renderBoard() {
  const box = $('#licenses');
  box.innerHTML = '';
  LICENSES.forEach((L, i) => {
    const open = licenseOpen(i), done = licenseDone(i);
    const sec = document.createElement('section');
    sec.className = 'lic' + (open ? '' : ' locked');
    const total = MISSIONS.filter(m => m.lic === i).reduce((s, m) => s + Math.max(0, save.best[m.id] ?? 0), 0);
    sec.innerHTML = `<header><h3>${L.name}</h3><p>${open ? L.blurb : 'Locked. Earn the ' + LICENSES[i - 1].name + ' first.'}</p>${done ? `<span class="stamp">Licensed · ${total}</span>` : ''}</header><div class="tests"></div>`;
    for (const m of MISSIONS.filter(q => q.lic === i)) {
      const b = document.createElement('button');
      b.className = 'test';
      const best = save.best[m.id];
      b.innerHTML = `<span class="craft">${SPECS[m.craft].name}</span>${preview(m.craft)}<b>${m.title}</b>
        <span class="score">${best === undefined ? '<span>Not flown</span>' : `<span>${best}</span>${wings(rate(best)[2])}`}</span>`;
      b.disabled = !open;
      b.onclick = () => openBrief(m);
      sec.querySelector('.tests').append(b);
    }
    box.append(sec);
  });
}

function renderFree() {
  const box = $('#freeCrafts');
  box.innerHTML = '';
  for (const kind of ['glider', 'jetpack', 'plane', 'skydiver']) {
    const b = document.createElement('button');
    b.innerHTML = `${preview(kind)}${SPECS[kind].name}`;
    b.onclick = () => { A.sfx('click'); startFree(kind); };
    box.append(b);
  }
}

const KEYS = {
  glider: [['← →', 'Bank and turn'], ['↑', 'Nose down: speed up'], ['↓', 'Nose up: slow down, flare to land']],
  jetpack: [['Space', 'Full burn: climb'], ['Shift', 'Gentle burn: slow sink'], ['← →', 'Turn'], ['↑ ↓', 'Lean forward / back · let go to brake']],
  plane: [['Space · Shift', 'Throttle up · down'], ['← →', 'Bank and turn'], ['↑ ↓', 'Nose down · nose up']],
  skydiver: [['W S · ↑ ↓', 'Tip forward or back'], ['A D · ← →', 'Tip left or right'], ['Release', 'Hold tilt · glide near 35°'], ['Tap back', 'Stops at flat · stop gliding'], ['Space', 'Open chute · then W dives, S flares'], ['Left drag', 'Look around']],
};
function keyList(kind) {
  const list = KEYS[kind].map(([a, b]) => [a, b]);
  if (save.invert && (kind === 'glider' || kind === 'plane')) list.forEach(r => { if (r[0] === '↑') r[0] = '↓'; else if (r[0] === '↓') r[0] = '↑'; else if (r[0] === '↑ ↓') r[0] = '↓ ↑'; });
  return list;
}

function openBrief(m) {
  A.sfx('click');
  startRun(m);
  mode = 'brief';
  $('#bLic').textContent = `${LICENSES[m.lic].name} · Test ${MISSIONS.filter(q => q.lic === m.lic).indexOf(m) + 1} of 4`;
  $('#bTitle').textContent = m.title;
  $('#bCraft').innerHTML = `${preview(m.craft)}${SPECS[m.craft].name}${m.wind?.some(v => v) ? ' · wind ' + Math.hypot(...m.wind).toFixed(1) + ' m/s' : ''}`;
  $('#bText').textContent = m.brief;
  $('#bKeys').innerHTML = keyList(m.craft).map(([a, b]) => `<span>${a.split(' · ').map(x => `<kbd>${x}</kbd>`).join(' ')}</span><span>${b}</span>`).join('') + '<span><kbd>C</kbd> <kbd>R</kbd> <kbd>Esc</kbd></span><span>Camera · retry · pause</span>';
  const best = save.best[m.id];
  $('#bBest').innerHTML = best === undefined ? `Par time ${fmtTime(m.par)}` : `Your best: <b>${best}</b> ${wings(rate(best)[2])} · par time ${fmtTime(m.par)}`;
  show('brief');
}
$('#bFly').onclick = fly;
function fly() {
  if (mode !== 'brief') return;
  A.init(); A.sfx('click');
  mode = 'fly';
  show(null);
  hudSetup();
  flash('Go!', mission.title, 1400);
}

function startFree(kind) {
  const m = { id: 'free-' + kind, free: true, craft: kind, start: FREE[kind], wind: kind === 'skydiver' ? [2, 0] : [0, 0], rings: [], limit: 1e9 };
  startRun(m);
  mode = 'free';
  show(null);
  hudSetup();
  flash('Free flight', SPECS[kind].name, 1600);
}

function retry() {
  if (!mission) return;
  if (mission.free) { startRun(mission); mode = 'free'; show(null); hudSetup(); return; }
  startRun(mission);
  mode = 'fly';
  show(null); hudSetup();
  flash('Go!', 'Attempt again', 900);
}

function togglePause() {
  if (mode !== 'fly' && mode !== 'free') return;
  paused = !paused;
  if (paused) { show('pause'); $('#hud').hidden = false; }
  else show(null);
}
$('#pResume').onclick = togglePause;
$('#pRetry').onclick = () => { paused = false; retry(); };
$('#pQuit').onclick = () => { paused = false; go(mission?.free ? 'title' : 'board'); };

// ── Results ────────────────────────────────────────────────────
const QUIPS = {
  Ace: ['I have nothing to correct. That has never happened. I need a minute.', 'Textbook. Our textbook, which I wrote, on a napkin.', 'Clean. If anyone asks, I taught you that.', 'Show-off. Do it again so I can film it for the brochure.'],
  Solid: ['Good flying. I only flinched twice.', 'Solid. I would let you fly my cousin\'s plane, and I don\'t even like my cousin.', 'Nice. Tidy it up and you\'ll be dangerous. Well. More dangerous.'],
  Pass: ['A pass is a pass. The insurance people may want a word.', 'Technically airworthy. Technically.', 'I\'ve seen worse. I\'ve mostly seen worse from you, but still.'],
  Fail: ['You landed, which is the main thing. It is not, however, the only thing.', 'Points for survival. Not many. Some.', 'The rings are the round things. Go through those.'],
  Crash: ['That one is coming out of your deposit.', 'I have filled in the form for you. It is the long form.', 'On the bright side, the paperwork builds character.', 'Let\'s call that a practice crash and never speak of it.'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];

function showResult() {
  const r = run.result, m = mission;
  mode = 'result';
  const wasDone = licenseDone(m.lic);
  const prev = save.best[m.id];
  let fresh = false;
  if (!r.crashed && (prev === undefined || r.total > prev)) { save.best[m.id] = r.total; fresh = true; persist(); }
  else if (r.crashed && prev === undefined) { save.best[m.id] = 0; persist(); }
  const [, word, n] = rate(r.total);
  $('#rTitle').textContent = `${LICENSES[m.lic].name} · ${m.title}`;
  $('#rHead').textContent = r.crashed ? 'Crashed' : `${word}${fresh && prev !== undefined ? ' · new best' : ''}`;
  $('#rWings').innerHTML = [1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}" style="animation-delay:${.15 + i * .12}s"></i>`).join('');
  const rows = r.crashed ? `<tr><td colspan="2">${r.reason}</td><td>0</td></tr>` : r.parts.map(([a, b, c, d]) => `<tr><td>${a}</td><td>${b}</td><td>${c} / ${d}</td></tr>`).join('');
  $('#rTable').innerHTML = rows + `<tr class="total"><td>Score</td><td></td><td>${r.total}</td></tr>`;
  $('#rQuip').textContent = pick(QUIPS[r.crashed ? 'Crash' : word]);
  pendingIssue = !wasDone && licenseDone(m.lic) ? m.lic : -1;
  const next = MISSIONS[MISSIONS.indexOf(m) + 1];
  const nextBtn = $('#rNext');
  if (pendingIssue >= 0) nextBtn.innerHTML = 'Collect license <span>»</span>';
  else if (next && licenseOpen(next.lic)) nextBtn.innerHTML = 'Next test <span>»</span>';
  else nextBtn.innerHTML = 'Course board <span>»</span>';
  show('result');
}
$('#rRetry').onclick = () => { A.sfx('click'); retry(); };
$('#rNext').onclick = () => {
  A.sfx('click');
  if (pendingIssue >= 0) return issue(pendingIssue);
  const next = MISSIONS[MISSIONS.indexOf(mission) + 1];
  if (next && licenseOpen(next.lic)) openBrief(next); else go('board');
};

const ISSUE_TEXT = [
  'You may now legally fly over the island. Please don\'t make it weird.',
  'Private License granted. You may carry passengers, provided they sign the waiver and the other waiver.',
  'Ace Rating. You are the academy\'s first. Marv has framed a copy and hung it in the hangar, slightly crooked.',
];
function issue(i) {
  mode = 'issued';
  const total = MISSIONS.filter(m => m.lic === i).reduce((s, m) => s + (save.best[m.id] ?? 0), 0);
  $('#iName').textContent = LICENSES[i].name;
  $('#iDate').textContent = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  $('#iScore').textContent = `${total} / 400`;
  $('#iText').textContent = ISSUE_TEXT[i];
  A.sfx('jingle');
  show('issued');
}

// ── Attract mode (title background) ────────────────────────────
function startAttract() {
  const m = pick(MISSIONS);
  startRun(m, { attract: true });
}

// ── HUD ────────────────────────────────────────────────────────
const hud = { tilt: $('#tilt'), degrees: $('#degrees'), dot: $('#tiltDot'), title: $('#hTitle'), craft: $('#hCraft'), time: $('#hTime'), goal: $('#hGoal'), objective: $('#objective'), bearing: $('#bearing'), distance: $('#distance'), msg: $('#hMsg'), warn: $('#hWarn'),
  alt: $('#gAlt'), spd: $('#gSpd'), vs: $('#gVs'), barBox: $('#gBarBox'), bar: $('#gBar'), barLabel: $('#gBarLabel'), keys: $('#hKeys') };
function hudSetup() {
  hud.title.textContent = mission.free ? 'Free flight' : mission.title;
  hud.craft.textContent = SPECS[mission.craft].name;
  hud.time.hidden = !!mission.free;
  hud.keys.innerHTML = keyList(mission.craft).map(([a, b]) => `${a.split(' · ').map(x => `<kbd>${x}</kbd>`).join(' ')} ${b}`).join('<br>');
  hud.barBox.hidden = mission.craft === 'skydiver' || (mission.craft === 'glider' && !mission.thermals?.length);
  hud.barLabel.textContent = { glider: 'LIFT', jetpack: 'FUEL', plane: 'THROTTLE', skydiver: '' }[mission.craft];
  clearTimeout(hud.keyTimer);
  hud.keyTimer = setTimeout(() => { hud.keys.style.opacity = '0'; }, 9000);
  hud.keys.style.opacity = '';
  hud.msg.classList.remove('on');
}
function flash(text, sub = '', ms = 1100) {
  hud.msg.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
  hud.msg.classList.add('on');
  flashT = ms / 1000;
}

function updateHud(dt) {
  const c = run.craft;
  if (flashT > 0 && (flashT -= dt) <= 0) hud.msg.classList.remove('on');
  hud.time.textContent = fmtTime(run.t);
  const rings = run.rings.length, done = run.rings.filter(r => r.done).length;
  const padsLeft = run.pads.filter(p => !p.done).length;
  let goal = '';
  if (run.ring) goal = `${run.rings[0].kind === 'balloon' ? 'Balloons' : 'Rings'} ${done}/${rings}`;
  else if (padsLeft) goal = `Rooftops ${run.pads.length - padsLeft}/${run.pads.length}`;
  else if (run.target) goal = run.target.kind === 'runway' ? 'Land on the runway' : run.target.kind === 'deck' ? 'Land on the ferry' : 'Land on the target';
  hud.goal.textContent = goal;
  const next = run.next;
  hud.objective.hidden = !goal || !next;
  if (goal && next) {
    const dx = next.x - c.x, dz = next.z - c.z, dy = next.y - c.y;
    const angle = Math.atan2(dx, -dz) + c.yaw;
    hud.bearing.style.transform = `rotate(${angle}rad)`;
    hud.distance.textContent = Math.round(Math.hypot(dx, dy, dz)) + ' m' +
      (Math.abs(dy) > 4 ? (dy > 0 ? ' • ↑ ' : ' • ↓ ') + Math.round(Math.abs(dy)) + ' m' : '');
  }
  const agl = Math.max(0, c.y - run.groundAt(c.x, c.z)[0]);
  hud.alt.textContent = agl < 100 ? agl.toFixed(1) : Math.round(agl);
  hud.spd.textContent = Math.round(Math.hypot(c.vx, c.vy, c.vz) * 3.6);
  hud.vs.textContent = (c.vy >= 0 ? '+' : '') + c.vy.toFixed(1);
  hud.tilt.hidden = c.phase !== 'freefall';
  if (c.kind === 'skydiver') {
    const [wx,wz] = run.wind;
    const speed = Math.hypot(wx,wz);
    const bearing = Math.atan2(wx,-wz) + c.yaw;
    const arrow = '↑↗→↘↓↙←↖'[Math.round(bearing*4/Math.PI) & 7];
    hud.craft.textContent = !hud.tilt.hidden && speed
      ? `Wind ${arrow} ${speed} m/s` : SPECS.skydiver.name;
  }
  if (!hud.tilt.hidden) {
    const degrees = Math.round(Math.hypot(c.tiltRight,c.tiltForward)*180/Math.PI);
    hud.degrees.textContent = degrees + '°';
    hud.dot.setAttribute('cx', 26 + 21*c.tiltRight/MAX_TILT);
    hud.dot.setAttribute('cy', 26 - 21*c.tiltForward/MAX_TILT);
    hud.dot.setAttribute('fill', degrees >= 28 && degrees <= 42 ? '#75ffbf' : '#fff');
  }
  let w = 0, low = false;
  if (c.kind === 'jetpack') { w = c.fuel / (mission.start.fuel || 100); low = w < .2; }
  else if (c.kind === 'plane') w = c.throttle;
  else if (c.kind === 'glider') w = clamp(run.lift(c.x, c.y, c.z) / 5, 0, 1);
  hud.bar.style.width = (w * 100).toFixed(0) + '%';
  hud.bar.classList.toggle('low', low);
  // Warnings.
  let warn = '';
  if (run.state === 'fly') {
    if (c.kind === 'skydiver' && c.phase === 'freefall' && agl < 380) warn = 'Pull the chute!';
    else if ((c.kind === 'glider' || c.kind === 'plane') && c.stall > .4 && !c.onGround) warn = 'Stall';
    else if (c.kind === 'jetpack' && c.fuel <= 0) warn = 'Out of fuel';
    else if (c.kind === 'jetpack' && low) warn = 'Low fuel';
    else if (mission.lic === 0 && !mission.free && agl < (c.kind === 'plane' ? 5 : 3.6) && agl > .5 && (c.kind === 'glider' || c.phase === 'canopy' || (c.kind === 'plane' && run.next === run.target)) && lastInp.pitch <= 0) warn = 'Flare ↓';
  }
  if (warn !== hud.warn.textContent) {
    hud.warn.textContent = warn;
    hud.warn.className = warn && warn !== 'Flare ↓' ? 'blink' : '';
    if (warn && performance.now() - warned > 2500) { A.sfx('warn'); warned = performance.now(); }
  }
  drawMini();
}

// Minimap: the island painted once, then a moving window around the craft.
const mini = $('#mini'), mctx = mini.getContext('2d');
const MAP = document.createElement('canvas'), MAPN = terrainGrid.parameters.widthSegments + 1, MPP = SIZE / (MAPN - 1);
{
  MAP.width = MAP.height = MAPN;
  const g = MAP.getContext('2d'), img = g.createImageData(MAPN, MAPN);
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) {
    const index = j * MAPN + i, o = index * 4;
    const h = terrainGrid.attributes.position.getY(index);
    let r, gg, b;
    if (h < 0) { const d = clamp(-h / 40, 0, 1); r = 44 - d * 39; gg = 225 - d * 126; b = 221 - d * 48; }
    else if (h < 5) { r = 230; gg = 214; b = 160; }
    else { const t = clamp(h / 560, 0, 1); r = 103 + t * 118; gg = 193 - t * 56; b = 100 + t * 23; }
    const light = h < 5 ? 1 : 1 + terrainGrid.attributes.normal.getX(index)*.32;
    img.data[o] = r*light; img.data[o+1] = gg*light; img.data[o+2] = b*light; img.data[o+3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = '#333'; g.lineWidth = 3;
  g.beginPath(); g.moveTo((RUNWAY.x - RUNWAY.len / 2 + HALF) / MPP, (RUNWAY.z + HALF) / MPP); g.lineTo((RUNWAY.x + RUNWAY.len / 2 + HALF) / MPP, (RUNWAY.z + HALF) / MPP); g.stroke();
}
function drawMini() {
  const c = run.craft, W = mini.width, R = W / 2, view = 900, s = R / view;
  mctx.save();
  mctx.fillStyle = '#0563ad'; mctx.fillRect(0,0,W,W);
  mctx.beginPath(); mctx.arc(R, R, R, 0, 7); mctx.clip();
  const sx = (c.x + HALF) / MPP - view / MPP, sz = (c.z + HALF) / MPP - view / MPP;
  mctx.drawImage(MAP, sx, sz, view * 2 / MPP, view * 2 / MPP, 0, 0, W, W);
  mctx.strokeStyle = '#fff7'; mctx.lineWidth = 1.1;
  mctx.beginPath(); mctx.arc(R,R,R*.52,0,Math.PI*2); mctx.stroke();
  for(let i=0;i<36;i++) {
    mctx.save(); mctx.translate(R,R); mctx.rotate(i*Math.PI/18);
    mctx.fillStyle = i%9 ? '#fffc' : '#082144';
    mctx.fillRect(-1,-R,2,i%9 ? 6 : 12); mctx.restore();
  }
  const P = (x, z) => [R + (x - c.x) * s, R + (z - c.z) * s];
  for (const th of run.thermals) { const [x, y] = P(th.x, th.z); mctx.fillStyle = 'rgba(255,240,170,.45)'; mctx.beginPath(); mctx.arc(x, y, th.r * s, 0, 7); mctx.fill(); }
  const nxt = run.next;
  for (const r of run.rings) {
    if (r.done) continue;
    const [x, y] = P(r.x, r.z);
    mctx.fillStyle = r === nxt ? '#ff5510' : '#fff';
    mctx.beginPath(); mctx.arc(x, y, r === nxt ? 6 : 4, 0, 7);
    mctx.strokeStyle='#072953'; mctx.lineWidth=1.8; mctx.fill(); mctx.stroke();
  }
  for (const p of run.pads) { if (p.done) continue; const [x, y] = P(p.x, p.z); mctx.fillStyle = '#ffd21f'; mctx.fillRect(x - 4, y - 4, 8, 8); }
  const t = run.target;
  if (t && t.kind !== 'runway') {
    const [x, y] = P(t.x, t.z);
    mctx.strokeStyle = '#e8342b'; mctx.lineWidth = 3; mctx.beginPath(); mctx.arc(x, y, 6, 0, 7); mctx.stroke();
  }
  // Player.
  mctx.translate(R, R); mctx.rotate(-c.yaw);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#13233a'; mctx.lineWidth = 2;
  mctx.beginPath(); mctx.moveTo(0, -9); mctx.lineTo(6, 7); mctx.lineTo(0, 3); mctx.lineTo(-6, 7); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
  // North tick.
  mctx.fillStyle='#082144'; mctx.beginPath(); mctx.arc(R,11,12,0,7); mctx.fill();
  mctx.fillStyle = '#fff'; mctx.font = 'bold 12px Barlow, sans-serif'; mctx.textAlign = 'center'; mctx.fillText('N', R, 16);
}

// ── Simulation step & events ───────────────────────────────────
function simulate(dt) {
  if (!run || paused) return;
  const live = run.state === 'fly' || run.state === 'rollout';
  const flying = mode === 'fly' || mode === 'free' || attract;
  if (!flying) return;
  if (live) {
    acc += Math.min(dt, .1);
    while (acc >= DT && (run.state === 'fly' || run.state === 'rollout')) {
      const inp = attract || botOn ? autopilot(run) : readInput();
      lastInp = inp;
      remember();
      run.step(inp);
      acc -= DT;
    }
    handleEvents();
  } else {
    ended += dt;
    if (attract && ended > 3.5) startAttract();
    else if (mode === 'fly' && ended > 1.8) showResult();
    else if (mode === 'free' && run.state === 'crash' && ended > 2.6) retry();
  }
}

function handleEvents() {
  for (const e of run.events.splice(0)) {
    if (attract) continue;
    if (e.type === 'ring') { A.sfx('ring'); const n = run.rings.filter(r => r.done).length; flash(n === run.rings.length ? 'All rings' : `${n} / ${run.rings.length}`, n === run.rings.length ? 'Now land it' : '', 700); }
    else if (e.type === 'pop') { A.sfx('pop'); flash('Pop!', `${run.rings.filter(r => r.done).length} / ${run.rings.length}`, 700); }
    else if (e.type === 'pad') { A.sfx('pad'); flash('Rooftop!', `${run.pads.filter(p => p.done).length} / ${run.pads.length}`, 900); }
    else if (e.type === 'touch') { A.sfx('touch'); if (run.craft.kind === 'plane') flash('Touchdown', 'Hold it straight', 900); }
    else if (e.type === 'landed') flash('Landed', 'Space to take off again', 1400);
    else if (e.type === 'land') {
      A.sfx('land');
      if (mission.free) flash('Landed', 'Press R to fly again', 4000);
      else { const r = run.result; flash(r.onTarget ? 'Landed!' : 'Landed', `${r.total} points`, 3000); }
    } else if (e.type === 'crash') { A.sfx('crash'); flash('Crashed', run.result.reason, 3000); }
  }
}

// ── Visuals ────────────────────────────────────────────────────
let clock = 0;
// The sim ticks at 60 Hz and the screen rarely does. Draw the craft part way between
// its last two ticks, or it judders against a smooth camera.
const was = {}, at = {};
const POSE = ['x','y','z','vx','vy','vz','yaw','pitch','bank','tiltForward','tiltRight','brake','surge'];
function remember() { for (const key of POSE) was[key] = run.craft[key] ?? 0; }
function pose() {
  const c = run.craft, live = run.state === 'fly' || run.state === 'rollout', k = live ? acc / DT : 1;
  for (const key of POSE) at[key] = was[key] + ((c[key] ?? 0) - was[key]) * k;
}
const tiltAxis = new T.Vector3(), pivotOffset = new T.Vector3();
function placeModel() {
  const c = run.craft;
  model.position.set(at.x, at.y, at.z);
  // Positive jetpack pitch accelerates toward local -Z. The upright pilot
  // needs a negative X rotation to lean in that direction.
  model.rotation.set(c.kind === 'jetpack' ? -at.pitch : at.pitch, at.yaw, -at.bank);
  props.trails?.(model);
  const u = model.userData;
  if (u.prop) u.prop.rotation.z += .6 + c.throttle * 1.2;
  if (u.flames) {
    const live = run.state === 'fly' && c.fuel > 0;
    const k = !live ? 0 : lastInp.thrust ? 1 : lastInp.ease ? .55 : .2;
    u.flames.forEach(f => { f.visible = k > 0; f.scale.set(1, k * (.8 + Math.random() * .4), 1); });
  }
  if (u.canopy) {
    const open = c.phase !== 'freefall';
    u.canopy.visible = open;
    const fill = c.phase === 'deploy' ? clamp(c.phaseT / 2, 0, 1) : open ? 1 : 0;
    // In the belly-down pose local +Y points forward. Tip around the
    // jumper's centre, with the low side matching the glide vector.
    const tilt = Math.hypot(at.tiltForward,at.tiltRight);
    const lean = tilt*Math.max(0,1-3*fill);
    tiltAxis.set(-at.tiltForward,at.tiltRight,0).normalize();
    u.jumper.quaternion.setFromAxisAngle(tiltAxis,lean);
    const height = 1.06*(1-fill);
    model.position.y += height;
    model.position.sub(pivotOffset.set(0,height,0)
      .applyQuaternion(u.jumper.quaternion).applyQuaternion(model.quaternion));
    const sweep = (.18 + 1.45*Math.sin(lean)**2)*(1-fill) - .52*fill + .3*at.brake;
    for (const arm of u.arms) {
      arm.rotation.z = -Math.sign(arm.position.x)*sweep;
    }
    if (open) {
      const rise = .1 + .9*Math.sqrt(fill);
      u.canopy.scale.set(.12+.88*fill, rise, .16+.84*fill);
      u.canopy.position.y = 1.42*(1-rise);
      // Lines stay taut along the pull; brakes rock the canopy back a little.
      u.canopy.rotation.x = .16*at.brake - .05;
    }
  }
}

function updateVisuals(dt) {
  clock += dt;
  if (!run) return;
  pose();
  placeModel();
  const c = run.craft;
  // Rings: next one glows, passed ones swell and fade out.
  const nxt = run.next;
  run.rings.forEach((r, i) => {
    const m = props.rings[i];
    if (r.done) {
      if (m.visible) { m.scale.multiplyScalar(1 + dt * (r.kind === 'balloon' ? 9 : 2.5)); if (m.scale.x > (r.kind === 'balloon' ? 1.6 : 1.5)) m.visible = false; }
      if (m.material) { m.material.color.set('#38d27a'); m.material.emissive.set('#1c7a42'); }
      return;
    }
    if (m.material) {
      const hot = r === nxt;
      const pulse = hot ? .5 + .5 * Math.sin(clock * 6) : 0;
      m.material.color.set(hot ? '#ff470c' : '#0687ee');
      m.material.emissive.setRGB(hot ? .64 + pulse * .32 : .02, hot ? .075 + pulse * .08 : .29, hot ? .005 : .7);
    } else if (m.userData.ball) m.position.y = r.y + Math.sin(clock * 1.3 + i) * .6;
  });
  run.pads.forEach((p, i) => { if (p.done) props.pads[i].material.color.set('#7be09a'); });
  if (props.boat) { const behind = run.state === 'fly' || run.state === 'rollout' ? DT - acc : 0;
    props.boat.position.set(run.target.x - BOAT.aft - run.target.vx*behind, 0, run.target.z - run.target.vz*behind); }
  for (const th of props.thermals) tickThermal(th, dt);
  if (jump) {
    jump.position.x += -Math.sin(jump.rotation.y) * JUMP_SPEED * dt;
    jump.position.z += -Math.cos(jump.rotation.y) * JUMP_SPEED * dt;
    jump.position.y += 2 * dt;
    if (run.t > 10) { release(jump); jump = null; }
  }
  sea.material.uniforms.time.value = clock;
  // Shadows follow the craft.
  sun.position.set(c.x + SUN_DIR.x * 800, c.y + SUN_DIR.y * 800, c.z + SUN_DIR.z * 800);
  sun.target.position.set(c.x, c.y, c.z);
  sun.target.updateMatrixWorld();
  // Sound.
  const air = Math.hypot(c.vx, c.vy, c.vz);
  const live = run.state === 'fly' || run.state === 'rollout';
  A.update({
    air: live ? air : 0,
    throttle: c.kind === 'plane' && live ? c.throttle : -1, rpm: c.kind === 'plane' ? c.throttle * .7 + Math.min(1, c.v / 50) * .3 : 0,
    rocket: c.kind === 'jetpack' && live && c.fuel > 0 ? (lastInp.thrust ? 1 : lastInp.ease ? .45 : .08) : 0,
    quiet: attract || paused || (mode !== 'fly' && mode !== 'free'),
  });
}

// The chase camera sits behind the craft along its path, not along its nose, and looks
// the same way it is moving. So the middle of the screen is where you are going: up in
// a climb, down in a dive, at the landing spot under a canopy, at the earth in freefall.
// back and up: metres from a point `mid` above the craft's feet. settle: seconds to
// swing round to a new direction. lean: how much of the bank the horizon shows.
const CAM = {
  glider: { back: 13, up: 2.9, mid: 2, settle: .3, lean: .3 },
  plane: { back: 17.5, up: 3.6, mid: 1.8, settle: .26, lean: .35 },
  jetpack: { back: 8, up: 2.6, mid: 1.3, settle: .2, lean: .15 },
  canopy: { back: 20, up: 0, mid: 4.3, settle: .4, lean: .12 },
  fall: { back: 11, up: 1.8, mid: .6, settle: .35, lean: 0 },
};
const rig = { yaw: 0, down: 0, side: 0, roll: 0, back: 10, up: 3, mid: 1, raise: 0 };
const wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
const turnX = new T.Quaternion(), turnY = new T.Quaternion(), X = new T.Vector3(1,0,0), Y = new T.Vector3(0,1,0), Z = new T.Vector3(0,0,1);
const camPos = new T.Vector3(), camTurn = new T.Quaternion(), ray = new T.Vector3(), from = new T.Vector3(), fromTurn = new T.Quaternion();
let shot = '', shotT = 1;

// Where the camera wants to look, from the way the craft is really moving over the ground.
function heading(c) {
  const sin = Math.sin(at.yaw), cos = Math.cos(at.yaw);
  const ahead = -at.vx*sin - at.vz*cos, side = at.vx*cos - at.vz*sin, flat = Math.hypot(at.vx, at.vz);
  if (c.phase === 'freefall' || (c.phase === 'deploy' && c.phaseT < .8)) {
    // Out of the door the path is level, then it bends over until the earth is straight
    // ahead. Never quite plumb, so the top of the screen stays the way the jumper faces.
    const fall = Math.max(4, -at.vy);
    return { yaw: at.yaw, down: Math.min(1.4, Math.atan2(fall, Math.max(ahead, .1))), side: clamp(Math.atan2(side, fall)*.55, -.45, .45), kind: 'fall' };
  }
  if (c.kind === 'jetpack') {
    // The belt goes any way it likes, so face the pilot's way and tip with the climb or drop.
    return { yaw: at.yaw, down: .14 + clamp(Math.atan2(-at.vy, Math.max(8, flat))*.8, -.5, .85), side: 0, kind: 'jetpack' };
  }
  // With speed over the ground follow the track, drift and all; without it, the nose.
  const trust = clamp((flat - 3)/5, 0, 1);
  return {
    yaw: at.yaw + wrap(Math.atan2(-at.vx, -at.vz) - at.yaw)*trust,
    down: clamp(Math.atan2(-at.vy, Math.max(flat, 4)), -1, 1.1)*(c.onGround ? .4 : 1), side: 0, kind: c.kind === 'skydiver' ? 'canopy' : c.kind,
  };
}

function followRig(dt, snap) {
  const c = run.craft, want = heading(c), K = CAM[want.kind];
  const k = tau => snap ? 1 : 1 - Math.exp(-dt/tau);
  let { back, up } = K;
  if (camera.aspect < 1) { const wide = Math.max(1, .74/camera.aspect); back *= wide; up *= wide; }
  if (camMode === 1) { back *= 2.3; up *= 2; }
  // Power pushes the craft away from the camera a little; braking brings it back.
  if (want.kind === 'plane') back += clamp(at.surge*.5, -1.5, 1.5);
  // Smoothing trails a steady turn, so aim ahead by just as much as it trails.
  const lead = want.kind === 'fall' ? 0 : (c.yawRate || 0)*K.settle;
  rig.yaw += wrap(want.yaw - lead - rig.yaw)*k(K.settle);
  rig.down += (want.down - rig.down)*k(K.settle);
  rig.side += (want.side - rig.side)*k(.5);
  rig.roll += ((c.kind === 'skydiver' && want.kind === 'fall' ? 0 : at.bank*K.lean) - rig.roll)*k(.2);
  rig.back += (back - rig.back)*k(.6); rig.up += (up - rig.up)*k(.6); rig.mid += (K.mid - rig.mid)*k(.6);

  // Free-look swings the camera round the jumper without touching the controls.
  const free = Math.min(1, 3*Math.hypot(drag.yaw, drag.elevation));
  const yaw = rig.yaw + drag.yaw, down = clamp(rig.down + drag.elevation, -1.45, 1.45);
  camTurn.setFromAxisAngle(Y, yaw).multiply(turnX.setFromAxisAngle(X, -down)).multiply(turnY.setFromAxisAngle(Y, -rig.side*(1-free)));
  camPos.set(at.x, at.y + rig.mid, at.z)
    .addScaledVector(ray.set(0,0,-1).applyQuaternion(camTurn), -rig.back)
    .addScaledVector(ray.set(0,1,0).applyQuaternion(camTurn), rig.up);
  // Keep out of the hillside, and tip down to keep the craft in shot when pushed up by it.
  const low = Math.max(0, run.groundAt(camPos.x, camPos.z)[0] + 1.5 - camPos.y);
  rig.raise = Math.max(low, rig.raise + (low - rig.raise)*k(.5));
  camPos.y += rig.raise;
  camTurn.multiply(turnX.setFromAxisAngle(X, -Math.atan2(rig.raise, rig.back)*.8));
  camTurn.multiply(turnY.setFromAxisAngle(Z, -rig.roll));
}

function orbitShot() {
  const c = run.craft, a = clock*.18 + (attract ? 0 : 1.2), d = (attract ? 30 : 20)*(c.kind === 'plane' ? 1.5 : 1);
  const tall = c.kind === 'skydiver' && c.phase !== 'freefall' ? 4 : 1.5;
  camPos.set(at.x + Math.sin(a)*d, at.y + d*.35, at.z + Math.cos(a)*d);
  camPos.y = Math.max(camPos.y, run.groundAt(camPos.x, camPos.z)[0] + 1.5);
  // Camera look-at: a camera looks down its own -Z.
  const dx = at.x - camPos.x, dy = at.y + tall - camPos.y, dz = at.z - camPos.z;
  camTurn.setFromAxisAngle(Y, Math.atan2(-dx, -dz)).multiply(turnX.setFromAxisAngle(X, Math.atan2(dy, Math.hypot(dx, dz))));
}

// Through the pilot's own eyes. The nose points where it points; the world slides past
// in the direction of travel, so a slow wing looks up and a crosswind looks sideways.
const EYES = { plane: [0,2.5,-1.2], glider: [0,1.51,-.79], jetpack: [0,1.85,-.1], skydiver: [0,1.75,-.1] };
function eyeShot(dt) {
  const c = run.craft;
  followRig(dt);
  model.updateMatrixWorld();
  camPos.set(...EYES[c.kind]).applyMatrix4(model.matrixWorld);
  if (c.kind === 'plane' || c.kind === 'glider') { camTurn.copy(model.quaternion); return; }
  if (c.kind === 'skydiver') camPos.set(at.x, at.y + (c.phase === 'freefall' ? .6 : 1.75), at.z);
  camTurn.setFromAxisAngle(Y, (c.kind === 'jetpack' ? at.yaw : rig.yaw) + drag.yaw)
    .multiply(turnX.setFromAxisAngle(X, -clamp(rig.down + drag.elevation, -1.45, 1.45)))
    .multiply(turnY.setFromAxisAngle(Y, -rig.side))
    .multiply(turnY.setFromAxisAngle(Z, -at.bank*.6));
}

function snapCamera() { shot = ''; updateCamera(0); }
function updateCamera(dt) {
  if (!run) return;
  if (!canLook() && (drag.id !== null || drag.yaw || drag.elevation)) stopLook(true);
  if (drag.id === null) {
    const decay = Math.exp(-dt*8);
    drag.yaw *= decay; drag.elevation *= decay;
    if (Math.abs(drag.yaw) + Math.abs(drag.elevation) < .001) drag.yaw = drag.elevation = 0;
  }
  const live = run.state === 'fly' || run.state === 'rollout';
  const next = attract || !live ? 'orbit' : camMode === 2 ? 'eye' : 'follow';
  if (next !== shot) {
    // Glide between shots rather than cutting, except at the start of a flight.
    from.copy(camera.position).sub(ray.set(at.x, at.y, at.z)); fromTurn.copy(camera.quaternion);
    shotT = shot && next !== 'eye' && shot !== 'eye' ? 0 : 1;
    if (!shot) followRig(0, true);
    shot = next;
  }
  if (shot === 'orbit') orbitShot(); else if (shot === 'eye') eyeShot(dt); else followRig(dt);
  const eye = shot === 'eye', kind = run.craft.kind;
  model.visible = !eye || kind === 'glider';
  if (shotT < 1) {
    shotT = Math.min(1, shotT + dt/1.4);
    const k = shotT*shotT*(3 - 2*shotT);
    camera.position.copy(from).add(ray.set(at.x, at.y, at.z)).lerp(camPos, k);
    camera.quaternion.slerpQuaternions(fromTurn, camTurn, k);
    const floor = run.groundAt(camera.position.x, camera.position.z)[0] + 1.5;
    camera.position.y = Math.max(camera.position.y, floor);
  } else {
    camera.position.copy(camPos);
    camera.quaternion.copy(camTurn);
  }
  sky.position.copy(camera.position);
}

// ── Loop ───────────────────────────────────────────────────────
let last = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000);
  last = now;
  if (!title.hidden) {
    requestAnimationFrame(frame);
    return;
  }
  simulate(dt);
  updateVisuals(dt);
  updateCamera(dt);
  if (run && (mode === 'fly' || mode === 'free')) updateHud(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// Top bar tools.
const soundBtn = $('#sound'), musicBtn = $('#music');
const syncTools = () => { soundBtn.setAttribute('aria-pressed', save.sound); musicBtn.setAttribute('aria-pressed', save.music); A.setSound(save.sound); A.setMusic(save.music); renderRadio(); };
soundBtn.onclick = () => { A.init(); save.sound = !save.sound; persist(); syncTools(); };
musicBtn.onclick = () => { A.init(); save.music = !save.music; persist(); syncTools(); };
$('#radioPower').onclick = musicBtn.onclick;
$('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
syncTools();
addEventListener('pointerdown', () => A.init(), { once: true });

startAttract();
show('title');
requestAnimationFrame(frame);

// Test hooks (headless checks): __fr.start('l1-glider'), __fr.fly(), __fr.bot = true, __fr.step(n).
window.__fr = {
  get run() { return run; }, get mode() { return mode; }, save,
  start(id) { openBrief(MISSIONS.find(m => m.id === id)); },
  fly, free: startFree, retry, board: () => go('board'),
  set bot(v) { botOn = v; }, get bot() { return botOn; },
  tick(n = 1) { for (let i = 0; i < n; i++) { simulate(DT); updateVisuals(DT); updateCamera(DT); } },
  step(n = 60) { for (let i = 0; i < n; i++) { simulate(DT); updateVisuals(DT); updateCamera(DT); } if (mode === 'fly' || mode === 'free') updateHud(DT); renderer.render(scene, camera); },
  cam(m) { camMode = m; },
  get view() { return { rig, at, camera }; },
  unlockAll() { for (const m of MISSIONS) save.best[m.id] = Math.max(save.best[m.id] ?? 0, 60); persist(); renderBoard(); },
};
