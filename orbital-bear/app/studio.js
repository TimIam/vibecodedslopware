import {pilot} from './models/kirk/studio.js';
// The studio: camera and mic in, one state out, to the preview here and the overlay in OBS.
import { createStage } from './core/stage.js';
import { createTracker, explain } from './core/tracker.js';
import { createMotion, SETTINGS } from './core/motion.js';
import { createVoice } from './core/voice.js';
import { NEUTRAL, REACTIONS, PLAIN, FRAMINGS, clamp, merge, pack } from './core/state.js';
import { MODELS, known, renamed, DEFAULT } from './models/index.js';
import { SLOTS, findGear } from './core/gear-list.js';
import { SANTA } from './core/santa.js';

const $ = (id) => document.getElementById(id), KEY = 'orbitalBear2';
const DEFAULTS = { ...SETTINGS, skin: NEUTRAL.skin, mic: 1, showCam: true, helmet: false, shades: false, hat: 0, prop: 0, wear: 0, santa: 0, framing: 1, backdrop: 0, model: DEFAULT, camId: '', micId: '', centre: null };
const opt = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEFAULTS) if (k === 'centre' ? s[k] && typeof s[k] === 'object' : typeof s[k] === typeof DEFAULTS[k]) opt[k] = s[k]; } catch {}
opt.model = renamed(opt.model); if (opt.skin === 0xbaca62) opt.skin = NEUTRAL.skin; // 2.7.0 saved its default green even when nobody picked it
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch {} };
function skinColor(rgb) {
  opt.skin = clamp(Math.round(rgb), 0, 0xffffff);
  $('skin').value = '#' + opt.skin.toString(16).padStart(6, '0');
  $('skinHex').value = $('skin').value.toUpperCase();
}
skinColor(opt.skin);
$('skin').oninput = () => skinColor(parseInt($('skin').value.slice(1), 16));
$('skin').onchange = save;
$('skinReset').onclick = () => { skinColor(NEUTRAL.skin); save(); };
const press = (b, on) => b.setAttribute('aria-pressed', String(!!on));

// ---- messages -------------------------------------------------------------------------------
let noteTimer = 0;
function note(text, { bad = false, hold = false } = {}) {
  clearTimeout(noteTimer); const n = $('note'); n.hidden = !text; n.textContent = text || ''; n.classList.toggle('bad', bad);
  if (text && !hold) noteTimer = setTimeout(() => { n.hidden = true; }, bad ? 9000 : 3500);
}

// ---- avatars --------------------------------------------------------------------------------
const stage = createStage($('stage'), { onError: (err, id) => { console.error(id, err); note(`${MODELS.find((m) => m.id === id)?.name || id} could not load: ${err.message}`, { bad: true, hold: true }); } });
const does = (what) => MODELS.find((m) => m.id === opt.model)?.does.includes(what);
function pick(id, tell = true) {
  if (!known(id)) return;
  $('helmet').firstChild.textContent = id === 'kirk' ? 'Headlights ' : 'Helmet ';
  opt.model = id; save(); if (stage.wanted !== id) stage.load(id);
  for (const b of $('models').children) { const on = b.dataset.id === id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
  for (const el of document.querySelectorAll('[data-does]')) el.hidden = !does(el.dataset.does);
  if (PLAIN[REACTIONS[held]] && !does('emotes')) react(0, false);
  tracker.body(bodyWanted());
  if (tell && relay) fetch(`./api/model?id=${encodeURIComponent(id)}`, { method: 'POST' }).catch(() => {});
}
// arrow keys move inside a group, as in any radio group
function group(box, items, choose) {
  items.forEach(([label, value, extra], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.id = value;
    if (extra) { b.title = extra.title; const im = new Image(); im.src = extra.img; im.alt = ''; im.width = im.height = 96; const s = document.createElement('span'); s.textContent = label; b.append(im, s); } else b.textContent = label;
    b.onclick = () => choose(value, i);
    b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = box.children[(i + d + items.length) % items.length]; n.focus(); n.click(); } };
    box.append(b);
  });
}
const mark = (box, i) => [...box.children].forEach((b, j) => { b.setAttribute('aria-checked', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
group($('models'), MODELS.map((m) => [m.name, m.id, { title: m.blurb, img: `./models/${m.id}/thumb.webp` }]), (id) => pick(id));

// ---- look and reactions ---------------------------------------------------------------------
let held = 0, afk = false;
const LABEL = { happy: 'Happy', angry: 'Angry', shocked: 'Shocked', sad: 'Sad', smug: 'Smug', pog: 'Pog', laugh: 'Laugh', cry: 'Cry', nervous: 'Nervous', dance: 'Dance', love: 'Love', sleepy: 'Sleepy' };
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'D', 'L', 'Z'];
REACTIONS.slice(1).forEach((name, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.expr = i + 1; if (PLAIN[name]) b.dataset.does = 'emotes'; b.innerHTML = `${LABEL[name]} <kbd>${KEYS[i]}</kbd>`; b.onclick = () => react(i + 1); $('reactions').append(b); });
function react(n, toggle = true) { if (PLAIN[REACTIONS[n]] && !does('emotes')) n = REACTIONS.indexOf(PLAIN[REACTIONS[n]]); held = toggle && held === n ? 0 : n; for (const b of $('reactions').children) press(b, +b.dataset.expr === held); }
function look(name, on) {
  if (name === 'afk') afk = on ?? !afk; else { opt[name] = on ?? !opt[name]; save(); }
  press($('helmet'), opt.helmet); press($('shades'), opt.shades); press($('afk'), afk);
}
for (const n of ['helmet', 'shades', 'afk']) $(n).onclick = () => look(n);
// one menu per slot; the key, or /do/hat, steps through it, and /do/<piece> puts one on or takes it off
for (const s of SLOTS) {
  const label = document.createElement('label'), sel = document.createElement('select'); sel.id = s.id; sel.append(new Option('None', '0'), ...s.items.map(([, name], i) => new Option(name, i + 1)));
  const text = document.createElement('span'); text.innerHTML = `${s.name} <kbd>${s.key}</kbd>`; label.append(text, sel); $('gear').append(label); sel.onchange = () => dress(s.id, +sel.value);
}
function dress(slot, n) { const s = SLOTS.find((x) => x.id === slot); n = Math.round(n) || 0; opt[slot] = n >= 0 && n <= s.items.length ? n : 0; save(); $(slot).value = String(opt[slot]); }
const nextGear = (s) => dress(s.id, (opt[s.id] + 1) % (s.items.length + 1));
// Santa hats fit every avatar, over whatever else is on
function santa(n) { opt.santa = clamp(Math.round(n) || 0, 0, SANTA.length - 1); save(); $('santa').value = String(opt.santa); document.body.classList.toggle('is-santa', !!opt.santa); }
$('santa').append(...SANTA.map(([name], i) => new Option(name, i))); $('santa').onchange = () => santa(+$('santa').value); const nextSanta = () => santa((opt.santa + 1) % SANTA.length);
const frame = (v) => { opt.framing = clamp(+v, 0, 2); save(); mark($('framing'), opt.framing); };
const BACK = [['Studio', ''], ['Checks', 'check'], ['Green', 'green'], ['Light', 'light']];
const back = (i) => { opt.backdrop = clamp(+i, 0, 3); save(); mark($('backdrop'), opt.backdrop); const s = $('stage'); BACK.forEach(([, c]) => c && s.classList.toggle(c, c === BACK[opt.backdrop][1])); };
group($('framing'), FRAMINGS.map((f, i) => [f, i]), frame); group($('backdrop'), BACK.map(([l], i) => [l, i]), back);

// ---- tuning ---------------------------------------------------------------------------------
const RANGES = { tHead: 'head', tMouth: 'mouth', tMic: 'mic', tEyes: 'eyes' }, CHECKS = { oMirror: 'mirror', oBody: 'body', oReact: 'autoReact', oCam: 'showCam' };
function paintTuning() {
  for (const id in RANGES) { $(id).value = opt[RANGES[id]]; $(id).previousElementSibling.textContent = Math.round(opt[RANGES[id]] * 100) + '%'; }
  for (const id in CHECKS) $(id).checked = opt[CHECKS[id]];
  $('cam').hidden = !(tracker.running && opt.showCam); $('cam').classList.toggle('mirror', opt.mirror);
}
for (const id in RANGES) $(id).oninput = () => { opt[RANGES[id]] = +$(id).value; save(); paintTuning(); };
for (const id in CHECKS) $(id).onchange = () => { opt[CHECKS[id]] = $(id).checked; save(); paintTuning(); tracker.body(bodyWanted()); };
$('reset').onclick = () => { for (const k of [...Object.values(RANGES), ...Object.values(CHECKS)]) opt[k] = DEFAULTS[k]; save(); paintTuning(); tracker.body(bodyWanted()); };
const bodyWanted = () => opt.body && !!does('body');

// ---- camera ---------------------------------------------------------------------------------
const motion = createMotion(opt.centre);
let camWanted = false, camBusy = false, lastResult = 0, retryAt = 0;
const tracker = createTracker({
  onStage: (s) => { if (s === 'face') note('Almost ready…', { hold: true }); },
  onResult: (r) => { lastResult = performance.now(); motion.feed(r, lastResult); },
  onLost: (err) => { console.warn('camera:', err.message); tracker.stop(); paintDevices(); if (camWanted) { note('The camera stopped. Trying again…', { bad: true, hold: true }); retryAt = performance.now() + 2500; } },
});
async function camera(on, quiet = false) {
  camWanted = on; retryAt = 0;
  if (!on) { tracker.stop(); motion.reset(); paintDevices(); return false; }
  if (camBusy) return false;
  camBusy = true; paintDevices(); if (!quiet) note('Starting the camera. The first time takes a few seconds…', { hold: true });
  try {
    const ok = await tracker.start(opt.camId, $('cam'));
    if (!ok) return false;
    motion.reset(); motion.begin(performance.now()); lastResult = performance.now(); tracker.body(bodyWanted());
    note('Look straight at your screen for a moment.', { hold: true }); listDevices(); return true;
  } catch (err) {
    console.warn('camera:', err); if (quiet) retryAt = performance.now() + 4000; else { camWanted = false; note(explain(err, 'camera'), { bad: true, hold: true }); }
    return false;
  } finally { camBusy = false; paintDevices(); }
}
function recenter() { if (!tracker.running) return note('Start the camera first.'); motion.begin(performance.now()); note('Look straight at your screen for a moment.', { hold: true }); }
$('center').onclick = recenter;

// ---- microphone -----------------------------------------------------------------------------
let micBusy = false;
const voice = createVoice({ onLost: () => { note('The mic was unplugged.', { bad: true }); paintDevices(); } });
async function mic(on) {
  if (!on) { voice.stop(); paintDevices(); return false; }
  if (micBusy) return false; micBusy = true; paintDevices();
  try { await voice.start(opt.micId); listDevices(); return true; }
  catch (err) { console.warn('mic:', err); note(explain(err, 'microphone'), { bad: true, hold: true }); return false; }
  finally { micBusy = false; paintDevices(); }
}
function paintDevices() {
  press($('camBtn'), tracker.running); press($('micBtn'), voice.running); $('camBtn').disabled = camBusy; $('micBtn').disabled = micBusy; $('go').disabled = camBusy;
  $('go').textContent = camBusy ? 'Starting…' : 'Start camera and mic';
  $('cover').hidden = blocked ? false : tracker.running || voice.running;
  $('center').disabled = !tracker.running; paintTuning();
}
$('go').onclick = async () => { if (blocked) return takeOver(); const cam = await camera(true); if (cam && !voice.running) await mic(true); };
$('camBtn').onclick = () => camera(!tracker.running); $('micBtn').onclick = () => mic(!voice.running);
$('camSel').onchange = () => { opt.camId = $('camSel').value; save(); if (tracker.running) camera(true); };
$('micSel').onchange = () => { opt.micId = $('micSel').value; save(); if (voice.running) mic(true); };
async function listDevices() {
  let list = []; try { list = await navigator.mediaDevices.enumerateDevices(); } catch { return; }
  for (const [sel, kind, name, id] of [[$('camSel'), 'videoinput', 'Default camera', opt.camId], [$('micSel'), 'audioinput', 'Default microphone', opt.micId]]) {
    const found = list.filter((d) => d.kind === kind && d.deviceId && !['default', 'communications'].includes(d.deviceId));
    sel.replaceChildren(new Option(name, ''), ...found.map((d, i) => new Option(d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/, '') || `${name.replace('Default ', '')} ${i + 1}`, d.deviceId)));
    sel.value = found.some((d) => d.deviceId === id) ? id : '';
  }
}
navigator.mediaDevices?.addEventListener?.('devicechange', listDevices);

// ---- link to the overlay --------------------------------------------------------------------
let relay = false, myId = null, blocked = false, overlays = 0, posting = false, lastPost = 0;
// the preview takes the shape of the OBS source, so what is cut off here is what is cut off there
function shape(view) { $('stage').classList.toggle('framed', !!view); if (view) $('stage').style.setProperty('--shape', view[0] / view[1]); }
function takeOver() { fetch(`./api/lead?id=${myId}`, { method: 'POST' }).catch(() => {}); }
function setBlocked(on) { // two studio windows would fight over the bear, so only one drives
  if (on === blocked) return; blocked = on;
  if (on) { camera(false); mic(false); note('Orbital Bear is being driven from another window.', { hold: true }); } else note('');
  paintDevices(); if (on) { $('go').textContent = 'Use this window instead'; $('go').disabled = false; }
}
async function connect() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) relay = await fetch('./api/hello').then((r) => r.ok && r.json()).then((d) => d?.app === 'orbital-bear' && d).catch(() => false);
  document.body.classList.toggle('is-web', !relay); $('lObs').hidden = !relay;
  const asked = renamed(new URLSearchParams(location.search).get('model'));
  pick(known(asked) ? asked : relay && known(relay.model) ? relay.model : opt.model, known(asked));
  if (!relay) return;
  $('url').textContent = location.origin + '/overlay'; $('doUrl').textContent = location.origin + '/do/happy';
  const link = new EventSource('./api/events?as=studio'); let up = false;
  link.addEventListener('hello', (e) => { myId = JSON.parse(e.data).id; if (up === null) note('Reconnected.'); up = true; });
  link.addEventListener('model', (e) => { const { id } = JSON.parse(e.data); if (id !== opt.model) pick(id, false); });
  link.addEventListener('status', (e) => { const s = JSON.parse(e.data); overlays = s.overlays; shape(s.view); $('stale').hidden = !s.old; setBlocked(s.lead !== null && myId !== null && s.lead !== myId); });
  link.addEventListener('action', (e) => act(JSON.parse(e.data).do));
  link.onerror = () => { overlays = 0; $('stale').hidden = true; if (up) { up = null; note('Lost the Orbital Bear window. Start it again to reconnect.', { bad: true, hold: true }); } };
}
function act(a) {
  const n = REACTIONS.indexOf(a);
  if (n >= 0) react(n, n > 0); else if (['helmet', 'shades', 'afk'].includes(a)) look(a); else if (a === 'recenter') recenter();
  else if (a === 'bare') { SLOTS.forEach((s) => dress(s.id, 0)); santa(0); } else if (a === 'santa') nextSanta();
  else if (SLOTS.some((s) => s.id === a)) nextGear(SLOTS.find((s) => s.id === a));
  else if (findGear(a)) { const { slot, n } = findGear(a); dress(slot, opt[slot] === n ? 0 : n); }
  else if (a === 'next') pick(MODELS[(MODELS.findIndex((m) => m.id === opt.model) + 1) % MODELS.length].id);
}
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('url').textContent); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('url')); $('copy').textContent = 'Press Ctrl+C'; } setTimeout(() => { $('copy').textContent = 'Copy'; }, 1800); };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('select, input:not([type=checkbox]), textarea')) return;
  const k = e.key.toLowerCase(), slot = does('gear') && SLOTS.find((s) => s.key.toLowerCase() === k); if (slot) return nextGear(slot);
  const face = KEYS.indexOf(k.toUpperCase()) + 1; if (face && (face < 6 || does('emotes'))) react(face); else if (k === '0' || k === 'escape') react(0, false);
  else if (k === 'h' && does('helmet')) look('helmet'); else if (k === 's' && does('shades')) look('shades'); else if (k === 'x') nextSanta(); else if (k === 'a') look('afk'); else if (k === 'c') recenter(); else if (k === 'f') frame((opt.framing + 1) % 3);
});

// ---- thirty times a second ------------------------------------------------------------------
let demo = null, warned = '', state = { ...NEUTRAL };
const light = (id, on, warn) => { $(id).classList.toggle('on', !!on); $(id).classList.toggle('warn', !!warn); };
function tick() {
  const now = performance.now(), s = { ...NEUTRAL, limbs: null }; let m = null;
  if (tracker.running) {
    if (now - lastResult > 6000) { lastResult = now; tracker.stop(); retryAt = now; } // the camera froze without saying so
    m = motion.update(now, opt); Object.assign(s, m.state);
    if (m.store) { opt.centre = m.store; save(); note('Centered. You are live.'); warned = ''; }
    const w = m.calibrating ? '' : m.warning || '';
    if (w !== warned) { warned = w;
      if (w === 'lost') note('Can’t see your face. He will pick up again when you are back.', { hold: true });
      else if (w === 'kept') { note('Couldn’t get a steady look, so your last center is still in use.'); motion.dismiss(); warned = ''; }
      else if (w === 'uncalibrated') { note('Face the camera and hold still for a second so he can find your center.', { hold: true }); motion.begin(now); warned = ''; }
      else note(''); }
  } else if (camWanted && !camBusy && retryAt && now > retryAt) camera(true, true);
  const v = voice.read(opt.mic);
  if (v.mouth > 0) { s.mouth = Math.max(s.mouth, v.mouth); s.pucker = Math.max(s.pucker, v.pucker * (1 - s.smile)); s.smile = Math.max(s.smile, v.wide * 0.35); }
  if (held) s.expr = held;
  s.helmet = opt.helmet && does('helmet') ? 1 : 0; s.shades = opt.shades && does('shades') ? 1 : 0; s.afk = afk ? 1 : 0; s.frame = opt.framing;
  s.santa = opt.santa; s.skin = opt.skin;
  for (const g of SLOTS) s[g.id] = does('gear') ? opt[g.id] : 0;
  pilot(s, opt.model, blocked || tracker.running || voice.running || camBusy, now);
  if (demo) merge(s, demo);
  state = s; stage.set(s);
  $('meter').style.transform = `scaleX(${s.mouth.toFixed(3)})`;
  light('lFace', m?.face, tracker.running && !m?.face); light('lBody', m?.body && bodyWanted()); light('lVoice', v.mouth > 0, voice.running && !v.mouth);
  light('lObs', overlays > 0); $('lObs').lastChild.textContent = overlays > 1 ? `OBS ×${overlays}` : 'OBS';
  // idle needs only a slow heartbeat; live goes out every tick
  if (relay && myId !== null && !blocked && !posting && (s.live || s.mouth || now - lastPost > 100)) {
    posting = true; lastPost = now;
    fetch(`./api/state?id=${myId}`, { method: 'POST', body: JSON.stringify(pack(s)), signal: AbortSignal.timeout(2000) }).catch(() => {}).finally(() => { posting = false; });
  }
}
// A worker's timer keeps its pace when this window sits behind a game; a page's own does not.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
ticker.onmessage = tick;

look('helmet', opt.helmet); for (const s of SLOTS) dress(s.id, opt[s.id]); santa(opt.santa); look('afk', false); frame(opt.framing); back(opt.backdrop); react(0, false); paintDevices(); listDevices();
addEventListener('pagehide', () => { tracker.stop(); voice.stop(); });
connect();
window.__studio = { stage, motion, tracker, voice, pose: (p) => { demo = p; }, get state() { return state; }, opt };
