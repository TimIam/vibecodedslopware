// Mixer and sample bank on any BaseAudioContext (live or offline).
//   one-shot -> bus (amb | music | sfx | ui) -> master -> limiter -> soft ceiling -> out,  with a send to a shared space reverb
import { clamp, rng, svf } from './dsp.js';
import { synth } from './synth.js';
import { VOICES } from './voices.js';

const VARIANTS = { default: 4, reel_tick: 6, step_sand: 6, step_wood: 6, step_snow: 6, step_mud: 6, step_stone: 6, songbird: 6, gull: 5, lap: 6, plop: 5, foghorn: 1, horn: 1, ui_click: 2, sell: 3, buy: 2, build: 2, boom: 3, splash_big: 3 };
const NOTE_BUDGET = 64e6; // bytes of instrument notes kept

export function createBank(ac, { sync = false } = {}) {
  const map = new Map(), sr = ac.sampleRate, R = rng(77);
  let worker = null, noteBytes = 0;
  const stats = { made: 0, failed: 0, missed: 0 };
  const store = (key, x) => {
    const e = map.get(key); if (!e || e.buffer) return;
    const b = ac.createBuffer(1, x.length, sr); b.copyToChannel(x, 0); e.buffer = b; stats.made++;
    if (key.startsWith('note')) { noteBytes += x.byteLength; if (noteBytes > NOTE_BUDGET) evict(); }
    e.done(b);
  };
  const evict = () => {
    const notes = [...map.entries()].filter(([k, e]) => e.buffer && k.startsWith('note')).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of notes) { if (noteBytes < NOTE_BUDGET * 0.7) break; noteBytes -= e.buffer.length * 4; map.delete(k); }
  };
  // without a worker: one sound per task, so no frame pays for more than one
  const queue = []; let draining = false;
  const drain = () => { const j = queue.shift(); if (!j) { draining = false; return; } try { store(j.key, synth(j.spec, sr)); } catch (e) { stats.failed++; console.error('audio synth', j.key, e); } setTimeout(drain, 12); };
  const local = j => { queue.push(j); if (!draining) { draining = true; setTimeout(drain, 0); } };
  if (!sync) try {
    const pending = new Map();
    worker = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { pending.delete(data.key); if (data.x) store(data.key, data.x); else { stats.failed++; console.error('audio synth', data.key, data.error); } };
    worker.onerror = () => { worker = null; for (const j of pending.values()) local(j); pending.clear(); };
    worker.pending = pending;
  } catch { worker = null; }
  const load = spec => {
    const key = spec.join(':'); let e = map.get(key);
    if (!e) {
      e = { buffer: null, used: 0 }; e.promise = new Promise(r => { e.done = r; }); map.set(key, e);
      if (sync) store(key, synth(spec, sr));
      else if (worker) { worker.pending.set(key, { key, spec }); worker.postMessage({ key, spec, sr }); }
      else local({ key, spec });
    }
    e.used = ac.currentTime; return e;
  };
  const variants = name => VARIANTS[name] || VARIANTS.default;
  return {
    stats, load, ready: spec => load(spec).promise, peek: spec => load(spec).buffer,
    // a random take that is already rendered (never the same take twice running when there is a choice)
    voice(name) {
      if (!VOICES[name]) return null;
      const n = variants(name), ok = []; let last = null;
      for (let i = 0; i < n; i++) { const e = load(['voice', name, i]); if (e.buffer) ok.push(e); if (e.last) last = e; }
      const pool = ok.length > 1 ? ok.filter(e => e !== last) : ok, e = pool[(R() * pool.length) | 0];
      if (!e) { stats.missed++; return null; }
      if (last) last.last = false; e.last = true; return e.buffer;
    },
    warm(names) { return Promise.all(names.flatMap(n => VOICES[n] ? Array.from({ length: variants(n) }, (_, i) => load(['voice', n, i]).promise) : [])); },
    get size() { return map.size; }, get noteBytes() { return noteBytes; },
    dispose() { worker?.terminate(); },
  };
}

// Outdoor spaces: decay seconds, damping, discrete echoes [delay, gain]
const SPACES = {
  castaway: { t: 0.9, lp: 2600, echo: [] }, mangrove: { t: 1.4, lp: 1900, echo: [[0.11, 0.3], [0.19, 0.2]] },
  frostfang: { t: 3.4, lp: 2300, echo: [[0.62, 0.5], [1.13, 0.32], [1.9, 0.16]] }, lantern: { t: 1.6, lp: 3000, echo: [[0.07, 0.4], [0.16, 0.25]] },
  ember: { t: 2.3, lp: 1700, echo: [[0.38, 0.25]] }, open: { t: 1.0, lp: 1800, echo: [] }, hall: { t: 2.6, lp: 3400, echo: [[0.023, 0.4], [0.041, 0.3]] },
};
export function impulse(ac, id) {
  const s = SPACES[id] || SPACES.castaway, sr = ac.sampleRate, n = Math.ceil(sr * s.t * 1.15), b = ac.createBuffer(2, n, sr), R = rng(id.length * 31 + 5);
  for (let c = 0; c < 2; c++) {
    let x = new Float32Array(n); const pre = 0.012 * sr;
    for (let i = pre | 0; i < n; i++) x[i] = (R() * 2 - 1) * Math.exp(-6.9 * (i - pre) / sr / s.t) * Math.min(1, (i - pre) / (0.02 * sr));
    x = svf(x, sr, 'lp', t => s.lp * (0.35 + 0.65 * Math.exp(-t * 2.2 / s.t)), 0.6); x = svf(x, sr, 'hp', 140, 0.6);
    let e = 0; for (const v of x) e += v * v; const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) x[i] *= g;
    for (const [d, a] of s.echo) { const o = (d * (c ? 1.03 : 1) * sr) | 0, w = (0.03 * sr) | 0, body = x.slice(pre | 0, (pre | 0) + w * 3); for (let i = 0; i < body.length && o + i < n; i++) x[o + i] += body[i] * a * 2.2; }
    b.copyToChannel(x, c);
  }
  return b;
}

export function createEngine(ac, { sync = false } = {}) {
  const bank = createBank(ac, { sync });
  const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  // soft ceiling: untouched below 0.6, bends towards 0.94 and can never pass it
  const ceil = ac.createWaveShaper(), curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) { const x = (i / 2048 - 1) * 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.34 * Math.tanh((a - 0.6) / 0.34)); }
  ceil.curve = curve; ceil.connect(ac.destination);
  const limit = ac.createDynamicsCompressor(); Object.assign(limit.threshold, { value: -10 }); limit.knee.value = 8; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.18;
  const trim = G(0.72, ceil); limit.connect(trim); // the compressor adds its own make-up gain; take it back out
  const rumble = ac.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 38; rumble.Q.value = 0; rumble.connect(limit); // nothing below what speakers can play
  const master = G(1, rumble);
  const amb = G(1, master), music = G(1, master), sfx = G(1, master), ui = G(1, master);
  const space = ac.createConvolver(); space.normalize = false; const spaceIn = G(1, space), spaceOut = G(0.5, master); space.connect(spaceOut);
  const hall = ac.createConvolver(); hall.normalize = false; hall.buffer = impulse(ac, 'hall'); const hallIn = G(1, hall); hall.connect(G(0.5, music));
  const buses = { amb, music, sfx, ui };
  let spaceId = null;
  const eng = {
    ac, bank, G, master, buses, spaceIn, hallIn, limit, output: ceil,
    setSpace(id) { if (id === spaceId) return; spaceId = id; space.buffer = impulse(ac, id); },
    // play a buffer once. Returns the source and its gain node.
    shot(buffer, { at = ac.currentTime, gain = 1, rate = 1, pan = 0, lp = 0, send = 0, bus = 'sfx', to = null, offset = 0, dur } = {}) {
      if (!buffer || gain <= 0.0005) return null;
      const s = ac.createBufferSource(); s.buffer = buffer; s.playbackRate.value = rate;
      let n = s; if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4; n.connect(f); n = f; }
      const g = G(gain); n.connect(g); n = g;
      if (pan) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; }
      n.connect(to || buses[bus]); if (send) { const w = G(send, spaceIn); n.connect(w); }
      s.start(Math.max(0, at), offset, dur); return { src: s, gain: g };
    },
    voice(name, opts = {}) { return eng.shot(bank.voice(name), opts); },
    loop(buffer, { at = ac.currentTime, gain = 0, rate = 1, pan = 0, to = amb, offset = 0 } = {}) {
      const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; const g = G(gain);
      if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; s.connect(p); p.connect(g); } else s.connect(g);
      g.connect(to); s.start(at, offset % buffer.duration); return { src: s, gain: g };
    },
  };
  return eng;
}
