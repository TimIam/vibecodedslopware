import { T, buildWorld, makeProps, makeCraftModel, tickThermal, makeJumpPlane, markFlat } from './world.js';
import { MISSIONS, LICENSES, FREE, rate } from './missions.js';
import { Run, DT, fmtTime } from './sim.js';
import { SPECS } from './craft.js';
import { autopilot } from './auto.js';
import * as A from './audio.js';
import { terrain, RUNWAY, SIZE, HALF } from './terrain.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── Save ───────────────────────────────────────────────────────
const SAVE_KEY = 'flightrisk.v1';
const save = { best: {}, invert: false, sound: true, music: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* fresh start */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const passed = id => (save.best[id] ?? -1) >= 55;
const licenseDone = i => MISSIONS.filter(m => m.lic === i).every(m => passed(m.id));
const licenseOpen = i => i === 0 || licenseDone(i - 1);

// ── Renderer & world ───────────────────────────────────────────
for (const m of MISSIONS) if (m.target?.x !== undefined) markFlat(m.target.x, m.target.z, m.target.r);
for (const m of MISSIONS) if (m.start.agl === 0) markFlat(m.start.x, m.start.z, 10);
const canvas = $('#view');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const camera = new T.PerspectiveCamera(62, 1, .4, 12000);
const { scene, sun, sky, clouds } = buildWorld(renderer);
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

// Next-objective arrow.
const arrow = new T.Group();
{
  const m = new T.MeshLambertMaterial({ color: '#ff7a1f', emissive: '#c2410c', emissiveIntensity: .5 });
  const head = new T.Mesh(new T.ConeGeometry(.7, 1.6, 12), m); head.rotation.x = -Math.PI / 2; head.position.z = -1;
  const shaft = new T.Mesh(new T.CylinderGeometry(.22, .22, 1.6, 8), m); shaft.rotation.x = -Math.PI / 2; shaft.position.z = .5;
  arrow.add(head, shaft);
  scene.add(arrow);
}

// ── State ──────────────────────────────────────────────────────
let mode = 'title';        // title | brief | fly | result | free | issued
let run = null, mission = null, props = null, model = null, jump = null;
let attract = false, paused = false, botOn = false, camMode = 0;
let acc = 0, ended = 0, lastInp = { roll: 0, pitch: 0, thrust: 0, ease: 0, action: false };
let pendingIssue = -1, warned = 0, flashT = 0;
const camPos = new T.Vector3(), camLook = new T.Vector3();

function clearRun() {
  if (props) scene.remove(props.group);
  if (model) scene.remove(model);
  if (jump) scene.remove(jump);
  props = model = jump = null;
}

function startRun(m, opts = {}) {
  clearRun();
  mission = m; attract = !!opts.attract; run = new Run(m);
  props = makeProps(run); scene.add(props.group);
  model = makeCraftModel(m.craft); model.rotation.order = 'YXZ'; scene.add(model);
  if (m.craft === 'skydiver') {
    jump = makeJumpPlane(); jump.rotation.order = 'YXZ';
    jump.position.set(run.craft.x, run.craft.y + 6, run.craft.z); jump.rotation.y = run.craft.yaw;
    scene.add(jump);
  }
  acc = 0; ended = 0; warned = 0; paused = false; camMode = attract ? 0 : camMode;
  placeModel();
  snapCamera();
}

// ── Input ──────────────────────────────────────────────────────
const keys = new Set();
const touch = { x: 0, y: 0, burn: false, ease: false };
let actionLatch = false;
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && (mode === 'fly' || mode === 'free')) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  A.init();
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

function readInput() {
  let roll = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA');
  let pitch = k('ArrowDown', 'KeyS') - k('ArrowUp', 'KeyW');
  let thrust = k('Space', 'KeyE'), ease = k('ShiftLeft', 'ShiftRight', 'KeyQ');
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
    const dx = clamp((e.clientX - cx) / 60, -1, 1), dy = clamp((e.clientY - cy) / 60, -1, 1);
    touch.x = dx; touch.y = dy;
    knob.style.transform = `translate(${dx * 42}px,${dy * 42}px)`;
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

// ── Screens ────────────────────────────────────────────────────
const SCREENS = ['title', 'board', 'brief', 'result', 'issued', 'free', 'help', 'pause'];
function show(name) {
  for (const s of SCREENS) $('#' + s).hidden = s !== name;
  const flying = name === null;
  $('#hud').hidden = !flying;
  $('#touch').hidden = !(flying && coarse);
  A.menuMusic(!flying && name !== 'pause');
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

const ICONS = {
  glider: '<svg viewBox="0 0 40 40"><path d="M2 26L20 8L38 26L33 27L20 19L7 27Z" fill="#ffd21f" stroke="#13233a" stroke-width="1.5" stroke-linejoin="round"/><circle cx="20" cy="31" r="3" fill="#2d6fd2"/><path d="M20 19V28" stroke="#13233a" stroke-width="1.5"/></svg>',
  jetpack: '<svg viewBox="0 0 40 40"><circle cx="20" cy="8" r="4" fill="#f0c9a2" stroke="#13233a" stroke-width="1.5"/><rect x="15" y="13" width="10" height="13" rx="4" fill="#d63a3a" stroke="#13233a" stroke-width="1.5"/><path d="M15 27L13 37M25 27L27 37" stroke="#ffb23d" stroke-width="4" stroke-linecap="round"/></svg>',
  plane: '<svg viewBox="0 0 40 40"><path d="M20 3C22 3 22 6 22 9V15L37 20V23L22 21V31L27 34V36L20 35L13 36V34L18 31V21L3 23V20L18 15V9C18 6 18 3 20 3Z" fill="#fff" stroke="#13233a" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 20L8 18.5V22.4L3 23Z M37 20L32 18.5V22.4L37 23Z" fill="#f26a1b"/></svg>',
  skydiver: '<svg viewBox="0 0 40 40"><path d="M4 17Q20 1 36 17L30 18Q20 12 10 18Z" fill="#ff5a1f" stroke="#13233a" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 17L19 31M32 17L21 31" stroke="#13233a" stroke-width="1"/><circle cx="20" cy="33" r="3.5" fill="#7b3fd1" stroke="#13233a" stroke-width="1.2"/></svg>',
};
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
      b.innerHTML = `<span class="craft">${ICONS[m.craft]}${SPECS[m.craft].name}</span><b>${m.title}</b>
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
    b.innerHTML = `${ICONS[kind]}${SPECS[kind].name}`;
    b.onclick = () => { A.sfx('click'); startFree(kind); };
    box.append(b);
  }
}

const KEYS = {
  glider: [['← →', 'Bank and turn'], ['↑', 'Nose down: speed up'], ['↓', 'Nose up: slow down, flare to land']],
  jetpack: [['Space', 'Full burn: climb'], ['Shift', 'Gentle burn: slow sink'], ['← →', 'Turn'], ['↑ ↓', 'Lean forward / back']],
  plane: [['Space · Shift', 'Throttle up · down'], ['← →', 'Bank and turn'], ['↑ ↓', 'Nose down · nose up']],
  skydiver: [['↑', 'Track forward'], ['↓', 'Slow your fall · brakes under canopy'], ['← →', 'Turn'], ['Space', 'Open the chute']],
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
  $('#bCraft').innerHTML = `${ICONS[m.craft]}${SPECS[m.craft].name}${m.wind?.some(v => v) ? ' · wind ' + Math.hypot(...m.wind).toFixed(1) + ' m/s' : ''}`;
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
  const m = { id: 'free-' + kind, free: true, craft: kind, start: FREE[kind], wind: [0, 0], rings: [], limit: 1e9 };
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
const hud = { title: $('#hTitle'), craft: $('#hCraft'), time: $('#hTime'), goal: $('#hGoal'), msg: $('#hMsg'), warn: $('#hWarn'),
  alt: $('#gAlt'), spd: $('#gSpd'), vs: $('#gVs'), barBox: $('#gBarBox'), bar: $('#gBar'), barLabel: $('#gBarLabel'), keys: $('#hKeys') };
function hudSetup() {
  hud.title.textContent = mission.free ? 'Free flight' : mission.title;
  hud.craft.textContent = SPECS[mission.craft].name;
  hud.time.hidden = !!mission.free;
  hud.keys.innerHTML = keyList(mission.craft).map(([a, b]) => `${a.split(' · ').map(x => `<kbd>${x}</kbd>`).join(' ')} ${b}`).join('<br>');
  hud.barBox.hidden = mission.craft === 'skydiver' || (mission.craft === 'glider' && !mission.thermals?.length);
  hud.barLabel.textContent = { glider: 'LIFT', jetpack: 'FUEL', plane: 'THROTTLE', skydiver: '' }[mission.craft];
  setTimeout(() => { if (hud.keys) hud.keys.style.opacity = '0'; }, 9000);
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
  if (rings && done < rings) goal = `${run.rings[0].kind === 'balloon' ? 'Balloons' : 'Rings'} ${done}/${rings}`;
  else if (padsLeft) goal = `Rooftops ${run.pads.length - padsLeft}/${run.pads.length}`;
  else if (run.target) goal = run.target.kind === 'runway' ? 'Land on the runway' : run.target.kind === 'deck' ? 'Land on the ferry' : 'Land on the target';
  hud.goal.textContent = goal;
  hud.goal.hidden = !goal;
  const agl = Math.max(0, c.y - run.groundAt(c.x, c.z)[0]);
  hud.alt.textContent = agl < 100 ? agl.toFixed(1) : Math.round(agl);
  hud.spd.textContent = Math.round(Math.hypot(c.vx, c.vy, c.vz) * 3.6);
  hud.vs.textContent = (c.vy >= 0 ? '+' : '') + c.vy.toFixed(1);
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
    else if (mission.lic === 0 && !mission.free && agl < 7 && agl > .5 && (c.kind === 'glider' || (c.kind === 'skydiver' && c.phase === 'canopy')) && lastInp.pitch <= 0) warn = 'Flare ↓';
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
const MAP = document.createElement('canvas'), MAPN = 600, MPP = SIZE / MAPN;
{
  MAP.width = MAP.height = MAPN;
  const g = MAP.getContext('2d'), img = g.createImageData(MAPN, MAPN);
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) {
    const h = terrain(-HALF + i * MPP, -HALF + j * MPP), o = (j * MAPN + i) * 4;
    let r, gg, b;
    if (h < 0) { const d = clamp(-h / 40, 0, 1); r = 40 - d * 20; gg = 120 - d * 40; b = 170 - d * 30; }
    else if (h < 5) { r = 230; gg = 214; b = 160; }
    else { const t = clamp(h / 560, 0, 1); r = 120 + t * 70 + (t > .8 ? (t - .8) * 300 : 0); gg = 175 - t * 45 + (t > .8 ? (t - .8) * 450 : 0); b = 85 + t * 25 + (t > .8 ? (t - .8) * 600 : 0); }
    img.data.set([r, gg, b, 255], o);
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = '#333'; g.lineWidth = 3;
  g.beginPath(); g.moveTo((RUNWAY.x - RUNWAY.len / 2 + HALF) / MPP, (RUNWAY.z + HALF) / MPP); g.lineTo((RUNWAY.x + RUNWAY.len / 2 + HALF) / MPP, (RUNWAY.z + HALF) / MPP); g.stroke();
}
function drawMini() {
  const c = run.craft, W = mini.width, R = W / 2, view = 900, s = R / view;
  mctx.save();
  mctx.clearRect(0, 0, W, W);
  mctx.beginPath(); mctx.arc(R, R, R, 0, 7); mctx.clip();
  const sx = (c.x + HALF) / MPP - view / MPP, sz = (c.z + HALF) / MPP - view / MPP;
  mctx.drawImage(MAP, sx, sz, view * 2 / MPP, view * 2 / MPP, 0, 0, W, W);
  const P = (x, z) => [R + (x - c.x) * s, R + (z - c.z) * s];
  for (const th of run.thermals) { const [x, y] = P(th.x, th.z); mctx.fillStyle = 'rgba(255,240,170,.45)'; mctx.beginPath(); mctx.arc(x, y, th.r * s, 0, 7); mctx.fill(); }
  const nxt = run.next;
  for (const r of run.rings) {
    if (r.done) continue;
    const [x, y] = P(r.x, r.z);
    mctx.fillStyle = r === nxt ? '#ff7a1f' : '#fff';
    mctx.beginPath(); mctx.arc(x, y, r === nxt ? 5 : 3.5, 0, 7); mctx.fill();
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
  mctx.fillStyle = '#fff'; mctx.font = 'bold 12px Barlow, sans-serif'; mctx.textAlign = 'center'; mctx.fillText('N', R, 13);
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
function placeModel() {
  const c = run.craft;
  model.position.set(c.x, c.y, c.z);
  model.rotation.set(c.pitch, c.yaw, -c.bank);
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
    if (open) { const s = c.phase === 'deploy' ? clamp(c.phaseT / 1.6, .15, 1) : 1; u.canopy.scale.set(s, s, s); }
    // Under canopy the diver hangs upright; the root still carries yaw and bank.
    u.diver.rotation.x = open ? 0 : 0;
  }
}

function updateVisuals(dt) {
  clock += dt;
  if (!run) return;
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
      m.material.color.set(hot ? '#ff8a2a' : '#ffffff');
      m.material.emissive.setRGB(hot ? .55 + pulse * .3 : .12, hot ? .2 + pulse * .1 : .12, hot ? 0 : .14);
    } else if (m.userData.ball) m.position.y = r.y + Math.sin(clock * 1.3 + i) * .6;
  });
  run.pads.forEach((p, i) => { if (p.done) props.pads[i].material.color.set('#7be09a'); });
  if (props.boat) { props.boat.position.set(run.target.x - 4, 0, run.target.z); }
  for (const th of props.thermals) tickThermal(th, dt);
  if (jump) {
    jump.position.x += -Math.sin(jump.rotation.y) * 45 * dt;
    jump.position.z += -Math.cos(jump.rotation.y) * 45 * dt;
    jump.position.y += 2 * dt;
    if (run.t > 10) { scene.remove(jump); jump = null; }
  }
  // Objective arrow above the craft.
  const goal = run.state === 'fly' && !mission.free ? nxt : null;
  if (goal) {
    const gy = goal.y ?? run.target?.y ?? 0;
    const d = Math.hypot(goal.x - c.x, gy - c.y, goal.z - c.z);
    arrow.visible = d > 25 && !attract;
    const up = { glider: 4.2, plane: 5.2, jetpack: 3.2, skydiver: c.phase === 'freefall' ? 3 : 10.5 }[c.kind];
    arrow.position.set(c.x, c.y + up, c.z);
    arrow.lookAt(goal.x, gy, goal.z);
    arrow.rotateY(Math.PI);
    arrow.scale.setScalar(c.kind === 'plane' ? 1.4 : 1);
  } else arrow.visible = false;
  clouds.position.x = (clock * 3) % 400;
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

const CAM = { glider: [11, 3.4], plane: [21, 6], jetpack: [9, 3.6], skydiver: [10, 5] };
function cameraTarget(out, look) {
  const c = run.craft;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  let [dist, hgt] = CAM[c.kind];
  if (c.kind === 'skydiver' && c.phase !== 'freefall') { dist = 19; hgt = 5.5; }
  if (c.kind === 'skydiver' && c.phase === 'freefall') { dist = 8; hgt = 7; }
  if (camMode === 1) { dist *= 2.3; hgt *= 2; }
  if (attract || run.state === 'done' || run.state === 'crash') {
    // Slow cinematic orbit.
    const a = clock * .18 + (attract ? 0 : 1.2), d = (attract ? 30 : 20) * (c.kind === 'plane' ? 1.5 : 1);
    out.set(c.x + Math.sin(a) * d, c.y + d * .35, c.z + Math.cos(a) * d);
    look.set(c.x, c.y + 1.5, c.z);
  } else {
    out.set(c.x - fx * dist, c.y + hgt, c.z - fz * dist);
    const ly = c.kind === 'skydiver' ? (c.phase === 'freefall' ? -6 : 3.5) : 1.2;
    look.set(c.x + fx * 8, c.y + ly, c.z + fz * 8);
  }
  const floor = run.groundAt(out.x, out.z)[0] + 1.5;
  if (out.y < floor) out.y = floor;
}
function snapCamera() { cameraTarget(camPos, camLook); camera.position.copy(camPos); camera.lookAt(camLook); }
const tmpP = new T.Vector3(), tmpL = new T.Vector3();
function updateCamera(dt) {
  if (!run) return;
  const c = run.craft;
  if (camMode === 2 && !attract && (c.kind === 'plane' || c.kind === 'glider') && (run.state === 'fly' || run.state === 'rollout')) {
    // Pilot's eye.
    model.updateMatrixWorld();
    camera.position.copy(new T.Vector3(0, c.kind === 'plane' ? 2.5 : 1.9, c.kind === 'plane' ? -1.2 : .2).applyMatrix4(model.matrixWorld));
    camera.quaternion.copy(model.quaternion);
    model.visible = c.kind === 'glider';
    sky.position.copy(camera.position);
    return;
  }
  model.visible = true;
  cameraTarget(tmpP, tmpL);
  const k = 1 - Math.exp(-dt * (c.kind === 'plane' ? 4 : 5));
  camPos.lerp(tmpP, k); camLook.lerp(tmpL, 1 - Math.exp(-dt * 9));
  if (camPos.distanceTo(tmpP) > 400) { camPos.copy(tmpP); camLook.copy(tmpL); }
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  sky.position.copy(camera.position);
}

// ── Loop ───────────────────────────────────────────────────────
let last = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000);
  last = now;
  simulate(dt);
  updateVisuals(dt);
  updateCamera(dt);
  if (run && (mode === 'fly' || mode === 'free')) updateHud(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// Top bar tools.
const soundBtn = $('#sound'), musicBtn = $('#music');
const syncTools = () => { soundBtn.setAttribute('aria-pressed', save.sound); musicBtn.setAttribute('aria-pressed', save.music); A.setSound(save.sound); A.setMusic(save.music); };
soundBtn.onclick = () => { A.init(); save.sound = !save.sound; persist(); syncTools(); };
musicBtn.onclick = () => { A.init(); save.music = !save.music; persist(); syncTools(); };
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
  step(n = 60) { for (let i = 0; i < n; i++) simulate(DT); updateVisuals(DT); updateCamera(DT); if (mode === 'fly' || mode === 'free') updateHud(DT); renderer.render(scene, camera); },
  cam(m) { camMode = m; },
  unlockAll() { for (const m of MISSIONS) save.best[m.id] = Math.max(save.best[m.id] ?? 0, 60); persist(); renderBoard(); },
};
