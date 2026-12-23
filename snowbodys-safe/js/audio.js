// All the sound in the game. Nothing is a file: clips are computed in a worker (audio-book.js) and mixed here.
//
//   audio.play(name, { x, y, z, gain, rate, delay })  -> handle { stop(), set({ gain, rate, x, y, z }) }, never null. No position = in your head.
//   audio.event(e, ctx)       every sim event; ctx = { me, state, level, view(slot) } (the session itself will also do)
//   audio.listener(camera)    once a frame, then
//   audio.update(dt, app)     app = { me, state, level, views, session, now, demo }: feet, packing, arms, near misses, storm, countdown, heartbeat
//   audio.ambience(level)     level or its id, or null for silence. update() calls it by itself when app.level changes.
//   audio.step({ x, y, z, surface, speed, crouch, own })  only if something else wants to place feet exactly; the built-in feet then stay quiet
//   audio.setVolume('master' | 'effects' | 'music' | 'voices', 0..1), audio.getVolume(bus), audio.setMuted(bool), audio.muted   (remembered)
//   audio.connectMusic(fn)    fn(context, node) as soon as there is a context: music.js plays into `node` and gets volume, mute and ducking for free
// It starts on the first click, key or touch. Until then everything is accepted and nothing is heard.
import { BOOK, renderClip } from './audio-book.js';
import { PLACES, NOWHERE } from './audio-amb.js';
import { GRADES, SAY } from './audio-fx.js';
import { LOOKS } from './audio-voice.js';
import { clamp, db } from './audio-dsp.js';
import { PACK, TICK } from './shared/tune.js';
import { gradeOf } from './shared/physics.js';

const KEY = 'sbs.audio', MAX_VOICES = 40, MAX_HRTF = 8, NOTHING = Object.freeze({ stop() { }, set() { return NOTHING; }, playing: false });
const DEFAULTS = { master: 0.8, effects: 0.9, music: 0.6, voices: 0.8 };
const BUS = { fx: 'effects', sfx: 'effects', effect: 'effects', sound: 'effects', voice: 'voices', all: 'master', main: 'master' };
const FAMILY = { step: 10, splat: 10, throw: 7, pack: 6, v: 7 };      // most of one kind at once
const ALIAS = {
  button: 'click', select: 'click', confirm: 'click', open: 'toggle', close: 'back', tick: 'count', beep: 'count', countdown: 'count', go: 'count-go', 'match-found': 'queue-found', found: 'queue-found', win: 'victory', lose: 'defeat', loss: 'defeat',
  draw: 'round-draw', hit: 'splat-packed-person', splat: 'splat-packed-snow', throw: 'throw-mid', whoosh: 'throw-mid', whizz: 'flyby', near: 'flyby', roll: 'roll-snow', step: 'step-powder', footstep: 'step-powder', pack: 'pack-2', packed: 'pack-done-packed',
  barrier: 'barrier-drop', wall: 'wall-up', build: 'wall-pat', crack: 'wall-crack', creak: 'creak-wood', wind: 'gust', heart: 'heartbeat', deny: 'error', focus: 'hover', 'no-ammo': 'empty', hitmarker: 'hit-confirm', crowd: 'cheer', boo: 'groan',
};
const STEP = { powder: 'step-powder', packed: 'step-packed', snow: 'step-powder', ice: 'step-ice', wood: 'step-wood', deck: 'step-wood', road: 'step-road' };
const HARD = { ice: 1, wood: 1, deck: 1, road: 1 };

// What a collider is made of, from the name of the model on it
function stuff(name) {
  const n = String(name || '').toLowerCase();
  if (/ice_?block|rink|iceberg/.test(n)) return 'ice';
  if (/inflatable|walrus|goose|hay|net|pad|tent|sail|gift|sack/.test(n)) return 'person';                 // soft and full of air
  if (/berm|rampart|ridge|snow_?(pile|man|bank|drift)|windrow|hedge|pine|igloo/.test(n)) return 'snow';
  if (/fm_wagon|sledge|sleigh|lodge|shack|stall|crate|barrel_bar|log/.test(n)) return 'wood';
  if (/hatchback|wagon|car\b|truck|plough|snowcat|\bcat\b|tower|bullwheel|station|gun|lantern|fire|hoop|trampoline|swing|mailbox|bins|goal|gate|chair|stove|anchor|pump|winch|boiler|funnel|rail_metal/.test(n)) return 'metal';
  return 'wood';
}

export function createAudio(opt = {}) {
  const inBrowser = typeof window !== 'undefined', offline = !!opt.context;
  let ctx = opt.context || null, G = null, started = offline, rand = opt.random || Math.random;
  const vol = { ...DEFAULTS }; let muted = false, hrtf = true;
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEFAULTS) if (Number.isFinite(s[k])) vol[k] = clamp(s[k], 0, 1); muted = !!s.muted; } catch { /* private window */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...vol, muted })); } catch { /* fine */ } };

  /* ---------- the store: clips made in the background ---------- */
  const clips = new Map(), queue = [], waiting = new Map(), asked = new Set(); let worker = null, workerTried = false, busy = 0, seq = 0, timer = 0, heard = 0;
  const key = (n, v) => n + '#' + v;
  function keep(name, v, r) {
    busy = Math.max(0, busy - 1); waiting.delete(key(name, v));
    if (r && asked.has(key(name, v))) {
      const b = new AudioBuffer({ length: r.chans[0].length, numberOfChannels: r.chans.length, sampleRate: r.sr }); r.chans.forEach((c, i) => b.copyToChannel(c, i));
      if (name.startsWith('echo:')) clips.set(name, [b]); else { const l = clips.get(name) || []; l.push(b); clips.set(name, l); }
      if (name.startsWith('echo:') && place && name === 'echo:' + place.id) setEcho();
    }
    pump();
  }
  function startWorker() {
    workerTried = true; if (typeof Worker === 'undefined' || opt.noWorker) return;
    try {
      worker = new Worker(new URL('./audio-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = e => { heard++; keep(e.data.name, e.data.v, e.data.error ? null : e.data); };
      // No worker allowed here: make the clips on the page instead, one at a time
      const w = worker, quit = () => { if (worker !== w) return; worker = null; w.terminate(); for (const q of waiting.values()) queue.unshift(q); waiting.clear(); busy = 0; pump(); };
      worker.onerror = quit; let last = -1; const watch = setInterval(() => { if (worker !== w) return clearInterval(watch); if (!waiting.size) { last = -1; return; } if (last === heard) { clearInterval(watch); quit(); } else last = heard; }, 10000);   // or if it goes quiet
      watch.unref?.();
    } catch { worker = null; }
  }
  function pump() {
    if (!workerTried) startWorker();
    if (worker) while (busy < 3 && queue.length) { const q = queue.shift(); busy++; waiting.set(key(q.name, q.v), q); worker.postMessage({ id: ++seq, ...q }); }
    else if (queue.length && !timer) timer = setTimeout(() => { timer = 0; const q = queue.shift(); if (!q) return; let r = null; try { r = renderClip(q.name, q.v); } catch { /* skip it */ } busy++; keep(q.name, q.v, r); }, offline ? 0 : 12);
  }
  function want(names, soon = false) {
    if (typeof AudioBuffer === 'undefined') return;
    const add = []; for (const name of names) { const n = name.startsWith('echo:') ? 1 : BOOK[name]?.n || 0; for (let v = 0; v < n; v++) if (!asked.has(key(name, v))) { asked.add(key(name, v)); add.push({ name, v }); } }
    if (!add.length) return; if (soon) queue.unshift(...add); else queue.push(...add); pump();
  }
  function forget(name) { clips.delete(name); for (let v = 0; v < (BOOK[name]?.n || 1); v++) asked.delete(key(name, v)); for (let i = queue.length - 1; i >= 0; i--) if (queue[i].name === name) queue.splice(i, 1); }
  // Screen sounds, then what you hear in the first ten seconds, then the rest, then voices
  function stock() {
    const all = Object.values(BOOK).filter(s => s.bus !== 'amb');
    want(all.filter(s => s.first).map(s => s.name));
    want(['step-packed', 'step-powder', 'pack-0', 'pack-1', 'pack-2', 'pack-3', 'pack-4', 'throw-mid', 'throw-hard', 'splat-packed-snow', 'splat-packed-person', 'hit-me', 'flyby', 'whistle', 'count', 'count-go', 'hum', 'barrier-drop', 'pack-done-packed', 'roll-snow', 'hit-confirm']);
    want(all.filter(s => !s.late).map(s => s.name)); want(all.filter(s => s.late).map(s => s.name));
  }

  /* ---------- the desk ---------- */
  function buildDesk() {
    const c = ctx, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const ear = to => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.4; f.connect(to); return f; };      // shuts when snow fills your ears
    G = {};
    // The last stage bends instead of breaking: straight up to -2.5 dB, and it can never pass 0.97
    const lim = c.createWaveShaper(), n = 4097, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 3, a = Math.abs(x); cv[i] = a < 0.75 ? x : Math.sign(x) * (0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); } lim.curve = cv;
    lim.connect(c.destination); G.lim = lim; G.pre = gain(1 / 3, lim);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -17; comp.knee.value = 14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2; comp.connect(G.pre); G.comp = comp;
    G.master = gain(0, comp); G.world = gain(1, G.master);               // `world` dips behind the menu and in a hidden tab; ui and music do not
    G.effects = gain(0, G.world); G.voices = gain(0, G.world); G.ui = gain(0, G.master); G.musicVol = gain(0, G.master);
    G.duck = gain(1, G.musicVol); G.musicEar = ear(G.duck); G.music = gain(1, G.musicEar);
    G.fxEar = ear(G.effects); G.voEar = ear(G.voices); G.fx = gain(1, G.fxEar); G.voice = gain(1, G.voEar); G.amb = gain(1, G.fxEar);
    G.wet = gain(0, G.world); G.conv = c.createConvolver(); G.conv.normalize = false; G.conv.connect(G.wet);
    G.sendFx = gain(0, G.conv); G.sendVo = gain(0, G.conv);
    const w = c.createPanner(); w.panningModel = 'HRTF'; w.connect(G.fx); G.warm = w;          // the browser loads its head model on first use: do that now, not on the first throw
    level(0);
    if (musicFn) for (const f of musicFn.splice(0)) f(c, G.music);
  }
  const glide = (p, v, tc = 0.04) => { const t = ctx.currentTime; if (offline) { p.setValueAtTime(v, t); return; } p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); };
  function level(tc = 0.04) {
    if (!G) return; const q = v => v * v, set = (p, v) => tc ? glide(p, v, tc) : (p.value = v);
    set(G.master.gain, muted ? 0 : q(vol.master)); set(G.effects.gain, q(vol.effects)); set(G.ui.gain, q(vol.effects)); set(G.voices.gain, q(vol.voices)); set(G.musicVol.gain, q(vol.music)); set(G.sendFx.gain, q(vol.effects)); set(G.sendVo.gain, q(vol.voices));
  }
  let worldWas = 1;
  function dim() { if (!G) return; const v = (backstage ? 0.45 : 1) * (inBrowser && document.hidden ? 0.3 : 1); if (v !== worldWas) { worldWas = v; glide(G.world.gain, v, 0.25); } }

  function unlock() {
    if (offline) return true;
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
      try { ctx = new A({ latencyHint: 'interactive' }); } catch { return false; }
      buildDesk(); if (place) setEcho();
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume?.()?.catch?.(() => { });
    started = true; return true;
  }
  const musicFn = [];

  /* ---------- playing ---------- */
  const ear = { x: 0, y: 1.6, z: 0, fx: 0, fy: 0, fz: 1 }, live = [], lastPick = new Map(), unknown = new Set(); let hrtfNow = 0;
  function resolve(raw) {
    let n = String(raw || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[\s_.:/]+/g, '-').replace(/^(sfx|fx|sound|ui)-/, '');
    if (BOOK[n]) return n; if (ALIAS[n]) return ALIAS[n];
    for (let p = n; p.includes('-');) { p = p.slice(0, p.lastIndexOf('-')); if (BOOK[p]) return p; if (ALIAS[p]) return ALIAS[p]; }
    return null;
  }
  const family = n => n.slice(0, n.indexOf('-') < 0 ? undefined : n.indexOf('-'));
  function release(v) { if (v.gone) return; v.gone = true; const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); if (v.hrtf) hrtfNow--; }
  function cut(v, sec = 0.02) { if (v.gone) return; const t = ctx.currentTime; try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, sec / 3); v.src.stop(t + sec * 1.6 + 0.005); } catch { /* already over */ } release(v); }
  const setPos = (p, x, y, z) => { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); };

  function play(raw, o = {}) {
    if (!o || typeof o !== 'object') o = {};
    const name = resolve(raw); if (!name) { if (raw && !unknown.has(raw)) { unknown.add(raw); if (inBrowser) console.debug('[snow] no sound called', raw); } return NOTHING; }
    if (!started || !ctx || !G || ctx.state === 'closed' || (inBrowser && !offline && ctx.state !== 'running' && ctx.currentTime > 0)) return NOTHING;
    const s = BOOK[name], list = clips.get(name); if (!list?.length) { want([name], true); return NOTHING; }
    const p = o.pos || o.position || o, placed = Number.isFinite(p.x) && Number.isFinite(p.z) && s.bus !== 'ui', now = ctx.currentTime;
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end < now) release(live[i]);
    const x = +p.x || 0, y = Number.isFinite(p.y) ? p.y : 1, z = +p.z || 0, d = placed ? Math.hypot(x - ear.x, y - ear.y, z - ear.z) : 0;
    const gain = Number.isFinite(o.gain) ? clamp(o.gain, 0, 4) : 1, att = placed ? s.ref / (s.ref + 1.15 * Math.max(0, d - s.ref)) : 1;
    const loud = s.mix + 20 * Math.log10(gain * att + 1e-6); if (loud < -58 && !s.loop) return NOTHING;
    const pri = s.pri + (o.own ? 2 : 0), score = pri * 7 + loud;
    // Too many of the same, or too many at all: the least interesting one gives way, which may be the new one
    const fam = family(name), same = live.filter(v => v.name === name), kin = FAMILY[fam] ? live.filter(v => v.fam === fam) : [];
    const pool = same.length >= s.cap ? same : FAMILY[fam] && kin.length >= FAMILY[fam] ? kin : live.length >= MAX_VOICES ? live.filter(v => !v.loop) : null;
    if (pool) { let worst = null, ws = Infinity; for (const v of pool) { const q = v.score - (now - v.t0) * 14; if (q < ws) { ws = q; worst = v; } } if (!worst || ws > score) return NOTHING; cut(worst); }

    let k = Math.floor(rand() * list.length); if (list.length > 1 && lastPick.get(name) === k) k = (k + 1) % list.length; lastPick.set(name, k);
    const rate = clamp((Number.isFinite(o.rate) ? o.rate : 1) * (o.exact ? 1 : 1 + (rand() * 2 - 1) * s.vary), 0.25, 4), src = ctx.createBufferSource(); src.buffer = list[k]; src.playbackRate.value = rate; src.loop = !!s.loop;
    const g = ctx.createGain(), full = db(s.mix) * gain * (s.loop || o.exact ? 1 : db((rand() * 2 - 1) * 1.2)); let head = src, pan = null, lp = null, send = null;
    const at = now + Math.max(0, o.delay || 0);
    if (s.loop || o.fade) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(full, at + (o.fade || 0.4)); } else g.gain.value = full;
    if (placed && d > 6) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = clamp(19000 * Math.exp(-(d - 6) / 17), 850, 19000); lp.Q.value = 0.3; head.connect(lp); head = lp; }    // snow eats the top end over distance
    else if (Number.isFinite(o.muffle)) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.muffle; head.connect(lp); head = lp; }
    head.connect(g);
    const bus = s.bus === 'voice' ? G.voice : s.bus === 'ui' ? G.ui : s.bus === 'amb' ? G.amb : G.fx, v = { name, fam, src, g, pri, score, loop: !!s.loop, t0: at, end: s.loop ? Infinity : at + list[k].duration / rate + 0.05, hrtf: false, gone: false };
    if (placed) {
      pan = ctx.createPanner(); v.hrtf = hrtf && hrtfNow < MAX_HRTF && s.pri >= 3 && d < 30 && s.bus !== 'amb'; if (v.hrtf) hrtfNow++;
      pan.panningModel = v.hrtf ? 'HRTF' : 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = s.ref; pan.rolloffFactor = 1.15; pan.maxDistance = 1000; setPos(pan, x, y, z);
      if (o.to && pan.positionX) { const T = at + (o.to.t || 0.4); for (const [a, from, to] of [['positionX', x, o.to.x], ['positionY', y, o.to.y], ['positionZ', z, o.to.z]]) { pan[a].setValueAtTime(from, at); pan[a].linearRampToValueAtTime(to, T); } }
      g.connect(pan); pan.connect(bus);
      send = ctx.createGain(); send.gain.value = Math.pow(att, 0.65) * (0.35 + 0.65 * Math.min(1, d / 22)); g.connect(send); send.connect(s.bus === 'voice' ? G.sendVo : G.sendFx);
    } else g.connect(bus);
    src.onended = () => { release(v); try { src.disconnect(); g.disconnect(); pan?.disconnect(); lp?.disconnect(); send?.disconnect(); } catch { /* gone */ } };
    if (s.loop) src.start(at, rand() * list[k].duration); else src.start(at);
    live.push(v);
    const h = { name, get playing() { return !v.gone; }, stop(sec = 0.05) { cut(v, Math.max(0.005, sec)); }, set(q = {}) {
      if (v.gone) return h; const t = ctx.currentTime;
      if (Number.isFinite(q.gain)) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(db(s.mix) * q.gain, t, q.glide || 0.12); }
      if (Number.isFinite(q.rate)) src.playbackRate.setTargetAtTime(clamp(q.rate, 0.25, 4), t, 0.08);
      if (pan && Number.isFinite(q.x)) setPos(pan, q.x, Number.isFinite(q.y) ? q.y : y, q.z); return h; } };
    return h;
  }

  function listener(cam) {
    const e = cam?.matrixWorld?.elements; if (!e) return;
    ear.x = e[12]; ear.y = e[13]; ear.z = e[14]; ear.fx = -e[8]; ear.fy = -e[9]; ear.fz = -e[10];
    if (!ctx || !Number.isFinite(ear.x + ear.fx)) return;
    const l = ctx.listener; if (l.positionX) { l.positionX.value = ear.x; l.positionY.value = ear.y; l.positionZ.value = ear.z; l.forwardX.value = ear.fx; l.forwardY.value = ear.fy; l.forwardZ.value = ear.fz; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; }
    else { l.setPosition(ear.x, ear.y, ear.z); l.setOrientation(ear.fx, ear.fy, ear.fz, e[4], e[5], e[6]); }
  }

  /* ---------- places ---------- */
  let place = null, backstage = false; const loops = new Map();
  // A loop that should be on at this level: starts when its clip is ready, glides, and stops by itself at zero
  function hold(id, name, gain, pos) {
    let h = loops.get(id);
    if (gain <= 0.001) { if (h) { h.h.stop(0.6); loops.delete(id); } return; }
    if (!h || !h.h.playing) { const n = play(name, { ...pos, gain, fade: 1.2, exact: true }); if (n === NOTHING) return; loops.set(id, h = { h: n, gain, pos }); return; }
    if (Math.abs(h.gain - gain) > 0.01 || pos) { h.gain = gain; h.h.set({ gain, ...pos, glide: 0.3 }); }
  }
  function setEcho() {
    const src = clips.get('echo:' + place.id)?.[0]; if (!G || !src || G.echoOf === src) return; G.echoOf = src;
    // A convolver only takes the context's own rate, which depends on the sound card
    const step = src.sampleRate / ctx.sampleRate, n = Math.floor((src.length - 1) / step), b = ctx.createBuffer(2, n, ctx.sampleRate), level = Math.sqrt(step);
    for (let c = 0; c < 2; c++) { const i = src.getChannelData(c), o = b.getChannelData(c); for (let k = 0; k < n; k++) { const x = k * step, j = Math.floor(x), f = x - j; o[k] = (i[j] * (1 - f) + i[j + 1] * f) * level; } }
    G.conv.buffer = b; glide(G.wet.gain, place.echo.wet * 1.6, 0.2);
  }
  function anchor(level, word, fallback) { const re = word === 'lift' ? /station|bullwheel|tower/ : new RegExp(word), p = (level?.props || []).find(q => re.test(q.m)); return p ? { x: p.x, y: (p.y || 0) + 3, z: p.z } : { x: fallback[0], y: fallback[1], z: fallback[2] }; }
  function ambience(lv) {
    const id = typeof lv === 'string' ? lv : lv?.id || null; if (place && place.id === id) { if (typeof lv === 'object' && lv) place.level = lv; return; }
    for (const [k, h] of loops) { h.h.stop(0.8); loops.delete(k); }
    if (place) { for (const n of place.names) forget(n); forget('echo:' + place.id); }
    place = null; made.clear(); steps.fill(null); if (!id) return;
    const P = PLACES[id] || NOWHERE, level = typeof lv === 'object' ? lv : null;
    place = { id, level, bed: P.bed, echo: P.echo, loops: P.loops.map(([n, at, word]) => ({ n, pos: anchor(level, word, at) })), once: P.once.map(([n, a, b, at, word]) => ({ n, a, b, at: word ? anchor(level, word, [-14, 7, 0]) : at && { x: at[0], y: at[1], z: at[2] }, left: a * (0.3 + rand()) })), names: [] };
    place.names = [P.bed, ...place.loops.map(l => l.n), ...place.once.map(o => o.n)].filter(n => n && BOOK[n].bus === 'amb'); want(['echo:' + id, ...place.names], true);
  }
  function weather(dt, storm) {
    if (!place) return;
    hold('bed', place.bed || 'gust', place.bed ? 1 - 0.55 * storm : 0); for (const l of place.loops) hold('at-' + l.n, l.n, 1 - 0.7 * storm, l.pos);
    hold('storm', 'storm', storm < 0.02 ? 0 : 0.15 + 0.85 * storm); hold('howl', 'howl', storm < 0.15 ? 0 : storm * storm);
    for (const o of place.once) { o.left -= dt * (1 - 0.6 * storm); if (o.left > 0) continue; o.left = o.a + (o.b - o.a) * rand(); const a = rand() * 6.283, r = 24 + rand() * 22; play(o.n, o.at || { x: Math.sin(a) * r, y: 3 + rand() * 5, z: Math.cos(a) * r }); }
  }

  /* ---------- the match ---------- */
  const steps = new Array(16).fill(null), made = new Map(), wallAt = new Map(), flown = new Map();
  let host = null, seen = -9, lastSec = -1, beat = 0, cheerAt = [-9, -9], stepAt = -9, whizzAt = -9, sting = null, wasMatch = null;
  const time = () => ctx ? ctx.currentTime : 0;
  const slotOf = m => Number.isInteger(m) ? m : m && Number.isInteger(m.slot) ? m.slot : -1;
  const stateOf = c => c?.state || c?.app?.state || null, levelOf = c => place?.level || c?.level || c?.app?.level || null;
  function who(c, slot) { let v = null; try { v = typeof c?.view === 'function' ? c.view(slot, c.now ?? performance.now()) : c?.views?.[slot]; } catch { /* use the state */ } return v || stateOf(c)?.players?.[slot] || null; }
  const teamOf = (c, slot) => stateOf(c)?.players?.[slot]?.team ?? who(c, slot)?.team ?? -1;
  // Speak, unless this person has just spoken
  function say(c, slot, word, chance = 1, o = {}) {
    if (rand() > chance) return; const p = stateOf(c)?.players?.[slot], v = who(c, slot); if (!p && !v) return; const t = time(), s = steps[slot] ||= {}; if (!o.now && t - (s.said ?? -9) < 1.3) return;
    s.said = t; const look = LOOKS.includes(p?.look || v?.look) ? p?.look || v.look : LOOKS[slot % 8], own = slot === slotOf(c.me);
    return play(`v-${look}-${word}`, own ? { gain: 0.6, own, ...o } : { x: v?.x ?? p.x, y: (v?.y ?? p.y ?? 0) + 1.55, z: v?.z ?? p.z, ...o });
  }
  function bench(c, team, name, gain = 1, gap = 2.6) { const t = time(); if ((team !== 0 && team !== 1) || t - cheerAt[team] < gap) return; cheerAt[team] = t; const b = levelOf(c)?.bench?.[team], z = team ? 24 : -24; play(name, { x: b?.x ?? 0, y: (b?.y ?? 0) + 1.4, z: b?.z ?? z, gain, delay: 0.12 + rand() * 0.2 }); }
  function under(c, x, z, v) { const l = levelOf(c); let s = v?.surface; try { s ||= l?.surface?.(x, z); } catch { /* snow then */ } s ||= 'snow'; if (s === 'snow') { let d = 0.2; try { d = l?.snow?.(x, z) ?? 0.2; } catch { /* deep */ } if (d < 0.1) s = 'packed'; } return s; }
  const grade = q => GRADES.includes(q) ? q : Number.isFinite(q) ? gradeOf(q) : 'packed';
  function target(c, e) {
    if (e.kind === 'wall') return 'snow';
    if (e.kind === 'prop') {
      const l = levelOf(c); if (!l) return 'wood'; if (made.size === 0 && l.props) { made.set('', 'wood'); for (const p of l.props) for (const id of [].concat(p.c ?? [])) made.set(id, stuff(p.m)); for (const k of l.colliders || []) if (!made.has(k.id)) made.set(k.id, stuff(k.id)); }
      const id = e.on ?? e.target ?? e.prop ?? e.collider; if (id != null && made.has(id)) return made.get(id);
      let best = 'wood', bd = 1.0; for (const k of l.colliders || []) { const a = Math.cos(k.ry || 0), b = Math.sin(k.ry || 0), dx = e.x - k.x, dz = e.z - k.z, u = Math.abs(dx * a - dz * b), w = Math.abs(dx * b + dz * a), d = k.t === 'cyl' ? Math.abs(Math.hypot(dx, dz) - k.r) + (e.y > k.y + k.h + 0.3 ? 1 : 0) : Math.max(u - k.hx, w - k.hz, Math.abs(e.y - k.y) - k.hy, 0); if (d < bd) { bd = d; best = made.get(k.id) || 'wood'; } } return best;
    }
    const s = under(c, e.x, e.z); return s === 'ice' ? 'ice' : s === 'wood' || s === 'deck' ? 'wood' : 'snow';
  }
  function whizz(ball, d, tca) {
    const sp = Math.hypot(ball.vx, ball.vy || 0, ball.vz), rate = clamp(sp / 19, 0.72, 1.5), T = 0.32 / rate, lead = 0.16 / rate; whizzAt = time();
    const a = tca - lead, at = t => ({ x: ball.x + ball.vx * t, y: ball.y + (ball.vy || 0) * t, z: ball.z + ball.vz * t }), from = at(Math.max(0, a)), to = at(tca + lead); play('flyby', { ...from, to: { ...to, t: T }, rate, gain: clamp(1.25 - d / 2.6, 0.2, 1.2), delay: Math.max(0, a), own: true });
  }
  // Your ears are full of snow: everything goes dull, a thin ring, then the world comes back
  function ringing() {
    if (!G) return; const t = ctx.currentTime; for (const f of [G.fxEar, G.voEar, G.musicEar]) { const p = f.frequency; p.cancelScheduledValues(t); p.setValueAtTime(420, t); p.setValueAtTime(420, t + 0.45); p.exponentialRampToValueAtTime(1500, t + 1.4); p.exponentialRampToValueAtTime(20000, t + 2.6); }
    duck(0.35, 1.4); play('ring', { delay: 0.05 });
  }
  function duck(to = 0.4, sec = 1.2) { if (!G) return; const t = ctx.currentTime, p = G.duck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(to, t, 0.04); p.setTargetAtTime(1, t + sec, 0.5); }

  function event(e, c = host) {
    if (!e || typeof e !== 'object' || (inBrowser && !offline && awake && performance.now() - awake > 1200)) return; c ||= {}; const type = e.type || e.t, me = slotOf(c.me), st = stateOf(c), driven = time() - seen < 0.5, mine = e.slot === me && me >= 0, quiet = backstage || me < 0;
    const at = s => { const v = who(c, s); return v ? { x: v.x, y: (v.y || 0) + 1.2, z: v.z } : {}; };
    switch (type) {
      case 'throw': { const b = e.ball || e, s = e.slot ?? b.owner, sp = Math.hypot(b.vx || 0, b.vy || 0, b.vz || 0); if (!driven) swing(c, s, clamp((sp - 9) / 14, 0, 1), s === me ? {} : { x: b.x, y: b.y, z: b.z }); break; }
      case 'splat': { const g = grade(e.q); play(`splat-${g}-${target(c, e)}`, { x: e.x, y: e.y, z: e.z, gain: 0.55 + 0.6 * clamp(e.splat ?? 0.7, 0, 1), rate: 1.08 - 0.12 * clamp(e.splat ?? 0.6, 0, 1) }); break; }
      case 'hit': {
        const g = grade(e.q);
        if (mine && !backstage) { play('hit-me', { own: true }); play(`splat-${g}-person`, { gain: 0.8, own: true }); ringing(); say(c, me, 'oof', 1, { now: true, muffle: 1300, delay: 0.03, gain: 0.8 }); }
        else { play(`splat-${g}-person`, { x: e.x, y: e.y, z: e.z, gain: 1.15 }); say(c, e.slot, rand() < 0.6 ? 'oof' : 'ow', 0.95, { now: true, delay: 0.04 }); }
        if (e.by === me && me >= 0 && !backstage && !mine) play('hit-confirm', { delay: 0.02 });
        const t = teamOf(c, e.by); if (t >= 0) { bench(c, t, 'cheer', 0.9); if (rand() < 0.35) bench(c, 1 - t, 'groan', 0.8); } break;
      }
      case 'friendly': play(`splat-${grade(e.q)}-person`, { x: e.x, y: e.y, z: e.z }); say(c, e.slot, 'hey', 1, { delay: 0.18, now: true }); break;
      case 'burst': play('burst', { x: e.x, y: e.y, z: e.z }); break;
      case 'near': if (mine) { if (time() - whizzAt > 0.45) { const v = who(c, me), s = rand() < 0.5 ? -1 : 1; if (v) whizz({ x: v.x + Math.cos(v.yaw || 0) * s * 0.7, y: (v.y || 0) + 1.6, z: v.z - Math.sin(v.yaw || 0) * s * 0.7, vx: -Math.sin(v.yaw || 0) * 18, vz: -Math.cos(v.yaw || 0) * 18 }, 0.7, 0); } } else say(c, e.slot, 'whoa', 0.3); break;
      case 'roll': if (!driven) tumble(c, e.slot, mine ? {} : at(e.slot)); break;
      case 'packed': play('pack-done-' + grade(e.q), mine ? { gain: 0.8, own: true } : { ...at(e.slot), gain: 0.8 }); break;
      case 'empty': if (mine && !backstage) play('empty'); break;
      case 'wallUp': { const w = e.wall || e; wallAt.set(w.id, { x: w.x, y: (w.y || 0) + 0.6, z: w.z }); play('wall-up', wallAt.get(w.id)); if (Number.isInteger(w.by ?? w.owner)) say(c, w.by ?? w.owner, 'hah', 0.4, { delay: 0.3 }); break; }
      case 'wallHit': play('wall-hit', { x: e.x, y: e.y, z: e.z, rate: 1.1 - 0.07 * (4 - (e.hp ?? 2)) }); if ((e.hp ?? 3) <= 2) play('wall-crack', { x: e.x, y: e.y, z: e.z, delay: 0.05, gain: 0.7 + 0.2 * (3 - e.hp) }); break;
      case 'wallDown': { const w = Number.isFinite(e.x) ? { x: e.x, y: (e.y || 0) + 0.5, z: e.z } : wallAt.get(e.id) || (st?.walls || []).find(q => q.id === e.id); wallAt.delete(e.id); if (w) play('wall-down', { x: w.x, y: w.y, z: w.z }); break; }
      case 'phase': phase(e.phase, c); break;
      case 'roundWon': {
        const w = e.team ?? -1, mt = teamOf(c, me); if (w >= 0) { cheerAt = [-9, -9]; bench(c, w, 'cheer-big', 1.1); bench(c, 1 - w, 'groan', 1); let k = 0; for (const p of st?.players || []) if (p.alive && p.team === w && k < 3) { say(c, p.slot, 'woohoo', 0.6, { delay: 0.3 + k * 0.35, now: true }); k++; } }
        if (!quiet) { const n = w < 0 ? 'round-draw' : w === mt ? 'round-win' : 'round-lose'; if (stings) sting = { n, left: 0.12 }; } break;
      }
      case 'matchWon': sting = null; if (!quiet && stings) { duck(0.3, 4); play((e.team ?? -1) === teamOf(c, me) ? 'victory' : 'defeat', { delay: 0.1 }); } cheerAt = [-9, -9]; bench(c, e.team, 'cheer-big', 1.2); break;
      case 'emote': say(c, e.slot, ['hey', 'laugh', 'woohoo', 'nyah'][((e.n || 1) - 1) & 3], 1, { now: true }); break;
      case 'join': if (!quiet) play('join'); break;
      case 'leave': if (!quiet) play('leave'); break;
    }
  }
  function phase(p, c) {
    if (p === 'prep') { play('barrier-up', { x: clamp(ear.x, -14, 14), y: 1, z: 0 }); play('whistle', { x: 0, y: 2, z: 0, delay: 0.25 }); bench(c, 0, 'claps', 0.7); bench(c, 1, 'claps', 0.7); }
    if (p === 'fight') { if (!backstage) play('count-go'); play('barrier-drop', { x: clamp(ear.x, -14, 14), y: 1, z: 0 }); play('whistle-long', { x: 0, y: 2, z: 0, delay: 0.08 }); bench(c, 0, 'cheer', 0.8, 0); bench(c, 1, 'cheer', 0.8, 0); }
    if (p === 'whiteout') { play('siren', { x: 0, y: 14, z: 0 }); play('barrier-drop', { x: clamp(ear.x, -14, 14), y: 1, z: 0, rate: 0.8 }); if (!backstage) duck(0.5, 3.5); }
    if (p === 'roundEnd') play('whistle-long', { x: 0, y: 2, z: 0 });
  }
  function swing(c, slot, charge, pos) { const own = slot === slotOf(c.me), n = charge < 0.4 ? 'throw-soft' : charge < 0.8 ? 'throw-mid' : 'throw-hard'; play(n, { ...pos, rate: 0.94 + 0.12 * charge, gain: own ? 0.75 : 1, own }); say(c, slot, rand() < 0.5 ? 'hup' : 'hah', own ? 0.4 : 0.3); }
  function tumble(c, slot, pos) { const v = who(c, slot), own = slot === slotOf(c.me), s = v ? under(c, v.x, v.z, v) : 'snow'; play(HARD[s] ? 'roll-hard' : 'roll-snow', { ...pos, gain: own ? 0.75 : 1, own }); say(c, slot, 'effort', 0.55, { delay: 0.05 }); }

  // For a rig that knows exactly when a sole lands
  function step(a, b) {
    const o = typeof a === 'string' ? { ...b, surface: a } : { ...a }; if (!o.auto) stepAt = time(); let s = o.surface || 'snow'; if (s === 'snow' && Number.isFinite(o.x) && o.depth === undefined) s = under(host || {}, o.x, o.z, o); if (o.depth < 0.1 && s === 'snow') s = 'packed';
    const sp = Number.isFinite(o.speed) ? o.speed : 5, soft = o.crouch ? 0.32 : clamp(0.35 + sp * 0.11, 0.35, 1.1);
    return play(STEP[s] || 'step-powder', { ...(o.own ? {} : { x: o.x, y: o.y, z: o.z }), gain: soft * (o.own ? 0.6 : 1) * (o.gain ?? 1), rate: (o.crouch ? 0.92 : 1) * (o.rate ?? 1), own: o.own });
  }

  let stings = true, awake = 0;        // when the last frame was: online a match goes on in a hidden tab, and all of it arrives at once when you come back
  function update(dt, app = host) {
    awake = inBrowser ? performance.now() : 0; if (!app || !(dt >= 0)) return; host = app; dt = Math.min(dt, 0.25); backstage = !!app.demo && !app.playing; dim();
    const lv = app.level || null; if (lv && place?.id !== lv.id) ambience(lv); else if (lv && place) place.level = lv;
    if (!started || !ctx || !G) return; const st = stateOf(app), me = slotOf(app.me), t = time(); seen = t;
    weather(dt, clamp(st?.storm || 0, 0, 1));
    if (sting && (sting.left -= dt) <= 0) { duck(0.4, 1.6); play(sting.n); sting = null; }
    if (!st) { hold('hum', 'hum', 0); return; }
    if (wasMatch !== st.matchNo) { wasMatch = st.matchNo; steps.fill(null); flown.clear(); wallAt.clear(); lastSec = -1; }
    hold('hum', 'hum', st.phase === 'prep' || st.phase === 'warmup' ? 1 : 0, { x: clamp(ear.x, -17, 17), y: 1.2, z: 0 });
    for (let i = 0; i < 16; i++) person(dt, app, i, i === me, t);

    // Near misses, heard from your own head while you are in, from the camera when you are not
    const meV = me >= 0 ? app.views?.[me] || who(app, me) : null, hx = meV?.alive ? meV.x : ear.x, hy = meV?.alive ? (meV.y || 0) + 1.5 : ear.y, hz = meV?.alive ? meV.z : ear.z;
    let balls = null; try { balls = typeof app.session?.balls === 'function' ? app.session.balls(app.now) : typeof app.balls === 'function' ? app.balls(app.now) : st.balls; } catch { /* none */ }
    for (const b of balls || []) {
      if (!b || b.dead || b.owner === me || flown.has(b.id)) continue; const v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz; if (v2 < 40) continue;
      const rx = hx - b.x, ry = hy - b.y, rz = hz - b.z, tca = (rx * b.vx + ry * b.vy + rz * b.vz) / v2; if (tca < 0 || tca > 0.17) continue;
      const d = Math.hypot(rx - b.vx * tca, ry - b.vy * tca, rz - b.vz * tca); if (d > 2.3) continue; flown.set(b.id, t); whizz(b, d, tca);
    }
    if (flown.size > 60) for (const [k, q] of flown) if (t - q > 5) flown.delete(k);

    // The clock
    const left = (st.phaseEnd - st.tick) / TICK, sec = Math.ceil(left); if (sec !== lastSec) {
      const old = lastSec; lastSec = sec;
      if (!backstage && old > sec && sec > 0) { if (st.phase === 'prep' && sec <= 5) play('count', { exact: true, gain: sec <= 3 ? 1.1 : 0.7 }); else if ((st.phase === 'whiteout' && sec <= 10) || (st.phase === 'fight' && sec <= 3)) play('count', { exact: true, rate: 0.75, gain: 0.6 + 0.05 * (10 - sec) }); }
    }
    // Last one standing
    const mine = me >= 0 ? st.players?.[me] : null; let mates = 0, foes = 0; for (const p of st.players || []) if (p?.on !== false && p?.alive) { if (p.team === mine?.team) mates++; else foes++; }
    if (mine?.alive && !backstage && mates === 1 && foes > 0 && !app.music?.beating && (st.phase === 'fight' || st.phase === 'whiteout')) { beat -= dt; if (beat <= 0) { const bpm = 88 + Math.min(foes, 5) * 8; beat = 60 / bpm; play('heartbeat', { rate: 0.95 + bpm / 1600, gain: 0.8 + foes * 0.05 }); } } else beat = 0;
  }

  // What one body is doing, from what it looks like on this screen
  function person(dt, app, i, own, t) {
    const v = app.views ? app.views[i] : who(app, i); const s = steps[i] ||= {}; if (!v || !Number.isFinite(v.x)) { s.act = null; return; }
    const pos = own ? {} : { x: v.x, y: (v.y || 0) + 1, z: v.z }, far = own ? 0 : Math.hypot(v.x - ear.x, v.z - ear.z), act = v.alive === false ? 'out' : v.act || 'free', was = s.act;
    if (act !== was) {
      s.act = act; s.t = 0; s.next = 0; if (s.arm) { s.arm.stop(0.06); s.arm = null; }
      if (was) {
        if (act === 'windup') s.arm = play('windup', { ...pos, gain: own ? 0.8 : 1, own });
        else if ((act === 'release' || act === 'follow') && was !== 'release' && was !== 'follow') swing(app, i, s.charge ?? 0.7, pos);
        else if (act === 'roll') tumble(app, i, pos); else if (was === 'windup' && act === 'free') play('cancel', { ...pos, gain: own ? 0.8 : 1 });
      }
    }
    if (act === 'windup' && Number.isFinite(v.charge)) s.charge = v.charge;
    s.t += dt; const held = Number.isFinite(v.actT) && v.actT < 30 ? v.actT : s.t;
    if (act === 'pack') {
      // Pitch and squeak climb without a break; the grades are where the ball changes name
      const T = [PACK.powder * 0.8, PACK.packed * 0.62, PACK.packed, (PACK.packed + PACK.ice) / 2], k = T.filter(q => held >= q).length, span = clamp((held - (T[k - 1] || 0)) / ((T[k] || PACK.ice) - (T[k - 1] || 0)), 0, 1);
      if ((s.next -= dt) <= 0) { s.next += 0.42 + rand() * 0.10; if (s.next < 0) s.next = 0.42; play('pack-' + k, { ...pos, rate: 0.97 + 0.06 * span, gain: (own ? 0.8 : 0.6) * (0.85 + rand() * 0.15), own }); }
      const g = held >= PACK.ice - 0.02 ? 3 : held >= PACK.packed ? 2 : held >= PACK.powder ? 1 : 0; if (own && !backstage && g > (s.grade || 0) && g < 3) play('pack-grade', { rate: g === 1 ? 0.75 : 1, exact: true }); s.grade = g;
    } else s.grade = 0;
    if (act === 'build' && (s.next -= dt) <= 0) { s.next = 0.42 + rand() * 0.08; play('wall-pat', { ...pos, gain: own ? 0.8 : 1, own }); }

    if (far > 30 || t - stepAt < 2 || (act !== 'free' && act !== 'windup' && act !== 'recover')) return;
    const sp = Math.hypot(v.vx || 0, v.vz || 0); if (sp < 0.5) { s.walk = 0.6; return; }
    s.walk = (s.walk ?? 0.6) + sp * dt / (0.52 + 0.215 * sp); if (s.walk < 1) return; s.walk %= 1;       // stride grows with speed: about three steps a second at a run
    const sf = under(app, v.x, v.z, v); s.foot = !s.foot; step({ ...pos, own, surface: sf, depth: 1, speed: sp, crouch: !!v.crouch, rate: s.foot ? 1.02 : 0.98, auto: true }); if (v.crouch && rand() < 0.4) play('scuff', { ...pos, gain: own ? 0.5 : 0.8 });
  }

  const busName = b => { b = String(b || 'master').toLowerCase(); return BUS[b] || b; };
  const api = {
    play, event, listener, ambience, update, step, unlock, resume: unlock, duck, ringing, has: n => !!resolve(n), names: () => Object.keys(BOOK),
    say: (slot, word, o) => SAY.includes(word) && host ? say(host, slot, word, 1, { now: true, ...o }) || NOTHING : NOTHING,
    connectMusic(fn) { if (G) fn(ctx, G.music); else musicFn.push(fn); },
    setVolume(b, v) { if (typeof b === 'number') { v = b; b = 'master'; } b = busName(b); if (!(b in vol) || !Number.isFinite(+v)) return; vol[b] = clamp(+v, 0, 1); save(); level(); },
    getVolume: b => vol[busName(b)] ?? 0, volume(b, v) { if (v === undefined) return api.getVolume(b); api.setVolume(b, v); return v; }, get volumes() { return { ...vol }; },
    setMuted(m = true) { muted = !!m; save(); level(); return muted; }, mute(m = true) { return api.setMuted(m); }, toggleMute() { return api.setMuted(!muted); }, get muted() { return muted; }, set muted(m) { api.setMuted(m); },
    setHrtf(on) { hrtf = !!on; }, setStings(on) { stings = !!on; },          // music.js may want to play its own endings
    stopAll() { for (const v of live.slice()) cut(v, 0.05); loops.clear(); },
    get context() { return ctx; }, get musicNode() { return G?.music || null; }, get running() { return !!ctx && ctx.state === 'running'; },
    stats: () => ({ voices: live.length, hrtf: hrtfNow, clips: [...clips.values()].reduce((a, l) => a + l.length, 0), queued: queue.length + waiting.size, place: place?.id || null, reduction: G?.comp.reduction ?? 0, unknown: [...unknown], playing: live.map(v => v.name), worker: !!worker }),
    ready: names => { if (names) want(names, true); else stock(); return new Promise(ok => { const look = () => (names ? names.every(n => !queue.some(q => q.name === n) && ![...waiting.values()].some(q => q.name === n)) : !queue.length && !waiting.size) ? ok(api) : setTimeout(look, 25); look(); }); },
  };
  if (offline) buildDesk();
  if (inBrowser && !offline) {
    const go = () => { if (!navigator.userActivation || navigator.userActivation.hasBeenActive) unlock(); };
    for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(n, go, { capture: true, passive: true });
    document.addEventListener('visibilitychange', dim);
    (window.requestIdleCallback || (f => setTimeout(f, 300)))(stock);
  }
  return api;
}

export const audio = createAudio();
export default audio;
