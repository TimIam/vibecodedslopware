// Aisle of the Damned audio: the engine. One AudioContext, a mixer (master, music, sfx, ambience and UI buses,
// a shared reverb and a limiter on the way out), a store of synthesized samples (made off the main thread by
// js/audio-worker.js; on the main thread in small slices if a worker cannot start), and voices with positions.
//
//   bus.in -> [duck / compressor] -> bus.vol -> master -> limiter -> out (tab-hidden mute) -> speakers
//                                    bus.vol -> bus.send -> reverb -> master
//
// Nothing here knows about the game: js/audio.js listens to the game and calls play(). Every entry point is
// safe with no AudioContext at all (node, a browser that refuses one): the engine then only counts what it
// was asked to play, which is also how automated runs stay silent and fast (opts.silent).
import { CUES } from './audio-sfx.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MAX_VOICES = 28;                 // sound effects at once; quieter, older, less important ones give way
const HEAR = 55, REF = 13, PAN_W = 15;        // metres: beyond HEAR nothing plays; half volume at REF; full pan at PAN_W off-centre
const curve = v => v * v;                     // a slider's 0..1 to gain

function impulse(ctx, sec) {
  const sr = ctx.sampleRate, n = Math.round(sec * sr), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0, s = 12345 + c * 7919;
    for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const w = s / 2147483648 - 1, t = i / n; lp += (w - lp) * (0.6 - 0.5 * t); d[i] = lp * (1 - t) ** 2 * Math.exp(-3.2 * t) * (i < 300 ? i / 300 : 1); }
  }
  return b;
}

export function createEngine(opts = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  const E = {
    ctx: null, offline: !!opts.context, silent: !!opts.silent || (!AC && !opts.context), buses: {}, master: null, out: null,
    listener: { x: 0, z: 0, rx: 1, rz: 0 }, vols: { master: 0.8, music: 0.6, sfx: 0.8, amb: 0.7, ui: 0.7 },
    stats: { asked: 0, played: 0, dropped: 0, stolen: 0, missed: 0, rendered: 0, peakVoices: 0, cues: {} },
  };

  // ---------------------------------------------------------------- samples
  const raw = new Map(), bufs = new Map(), pending = new Map(), failed = new Set(), queue = [];
  let worker = null, workerDead = !!opts.noWorker || typeof Worker === 'undefined', busy = false, current = null, seq = 0, mods = null;
  const keyOf = (kind, name, n) => kind + ':' + name + ':' + n;
  function onMain(job) {
    (mods ||= Promise.all([import('./audio-sfx.js'), import('./audio-dsp.js')])).then(([S, D]) => setTimeout(() => {
      let r = null; try { r = job.kind === 'c' ? S.renderCue(job.name, job.n) : D.renderNote(job.name, job.n); } catch { r = null; }
      finish(job, r);
    }, 0), () => finish(job, null));
  }
  function finish(job, r) {
    busy = false; current = null; pending.delete(job.key);
    if (r) { raw.set(job.key, r); E.stats.rendered++; } else failed.add(job.key);
    job.res(!!r); pump();
  }
  function pump() {
    if (busy || !queue.length) return;
    const job = queue.shift(); busy = true;
    if (!workerDead) {
      try {
        if (!worker) {
          worker = new Worker(new URL('./audio-worker.js', import.meta.url), { type: 'module' });
          worker.onmessage = e => { const j = current; if (!j) return; finish(j, e.data.error ? null : { data: e.data.data, sr: e.data.sr }); };
          worker.onerror = ev => { ev.preventDefault?.(); workerDead = true; const j = current; current = null; try { worker.terminate(); } catch { } worker = null; if (j) onMain(j); };
        }
        current = job; worker.postMessage({ id: ++seq, kind: job.kind === 'c' ? 'cue' : 'inst', name: job.name, n: job.n });
        return;
      } catch { workerDead = true; worker = null; }
    }
    onMain(job);
  }
  // make sure a sample exists. kind 'c' (a cue, n = variant) or 'i' (an instrument, n = midi pitch). Resolves true when it does.
  E.need = (kind, name, n = 0, urgent = false) => {
    const k = keyOf(kind, name, n);
    if (bufs.has(k) || raw.has(k)) return Promise.resolve(true);
    if (failed.has(k) || E.silent) return Promise.resolve(false);
    const p = pending.get(k);
    if (p) { if (urgent) { const i = queue.findIndex(j => j.key === k); if (i > 0) queue.unshift(queue.splice(i, 1)[0]); } return p; }
    let res; const promise = new Promise(r => { res = r; });
    const job = { key: k, kind, name, n, res };
    pending.set(k, promise);
    if (urgent) queue.unshift(job); else queue.push(job);
    pump();
    return promise;
  };
  E.buffer = (kind, name, n = 0) => {
    const k = keyOf(kind, name, n);
    let b = bufs.get(k); if (b) return b;
    const r = raw.get(k);
    if (r && E.ctx) { b = E.ctx.createBuffer(1, r.data.length, r.sr); b.copyToChannel(r.data, 0); bufs.set(k, b); raw.delete(k); return b; }
    if (!r) E.need(kind, name, n, true);
    return null;
  };
  E.prerender = ids => Promise.all(ids.flatMap(id => CUES[id] ? Array.from({ length: CUES[id].v }, (_, v) => E.need('c', id, v)) : []));
  E.pending = () => queue.length + (busy ? 1 : 0);
  E.samples = () => ({ ready: bufs.size + raw.size, waiting: E.pending(), failed: failed.size, bytes: [...bufs.values()].reduce((s, b) => s + b.length * 4, 0) + [...raw.values()].reduce((s, r) => s + r.data.length * 4, 0) });

  // ---------------------------------------------------------------- the mixer
  let hideT = 0;
  function boot() {
    if (E.ctx) return true;
    if (E.silent) return false;
    try { E.ctx = opts.context || new AC({ latencyHint: 'interactive' }); } catch { E.silent = true; return false; }
    const ctx = E.ctx, G = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const master = E.master = G(curve(E.vols.master)), lim = ctx.createDynamicsCompressor(), out = E.out = G(1);
    lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = 0.003; lim.release.value = 0.14;
    master.connect(lim); lim.connect(out); out.connect(ctx.destination);
    const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, 2.3);
    const revOut = G(0.8); conv.connect(revOut); revOut.connect(master);
    const bus = (name, send, mid) => {
      const input = G(1), vol = G(curve(E.vols[name])), s = G(send);
      if (mid) { input.connect(mid); mid.connect(vol); } else input.connect(vol);
      vol.connect(master); vol.connect(s); s.connect(conv);
      return (E.buses[name] = { in: input, vol, send: s, mid: mid || null });
    };
    const duck = G(1), comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    bus('music', 0.22, duck).duck = duck;
    bus('sfx', 0.1, comp);
    bus('amb', 0.06);
    bus('ui', 0);
    E.limiter = lim;
    return true;
  }
  E.running = () => !!E.ctx && (E.offline || E.ctx.state === 'running');
  // call from a user gesture: browsers keep a new AudioContext suspended until one
  E.unlock = () => { if (!boot()) return false; if (!E.offline && E.ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) E.ctx.resume().catch(() => { }); return true; };
  E.setVolumes = v => {
    for (const k of Object.keys(E.vols)) if (v[k] != null && isFinite(v[k])) E.vols[k] = clamp(+v[k], 0, 1);
    if (!E.ctx) return;
    const t = E.ctx.currentTime;
    E.master.gain.setTargetAtTime(curve(E.vols.master), t, 0.03);
    for (const k of ['music', 'sfx', 'amb', 'ui']) E.buses[k].vol.gain.setTargetAtTime(curve(E.vols[k]), t, 0.03);
  };
  // how wet the world is: 0.1 outdoors, more in a dungeon
  E.room = (sfx, amb = sfx * 0.6) => { if (!E.ctx) return; const t = E.ctx.currentTime; E.buses.sfx.send.gain.setTargetAtTime(sfx, t, 0.4); E.buses.amb.send.gain.setTargetAtTime(amb, t, 0.4); };
  // pull the music down under a big moment, then let it back up
  E.duck = (depth = 0.4, hold = 1, rel = 1.4) => { if (!E.running()) return; const t = E.ctx.currentTime, p = E.buses.music.duck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(depth, t, 0.05); p.setTargetAtTime(1, t + hold, rel / 3); E.stats.ducks = (E.stats.ducks || 0) + 1; };
  if (typeof document !== 'undefined' && !E.offline) document.addEventListener('visibilitychange', () => {
    if (!E.ctx) return;
    clearTimeout(hideT);
    if (document.hidden) { E.out.gain.setTargetAtTime(0, E.ctx.currentTime, 0.06); hideT = setTimeout(() => { if (document.hidden && E.ctx.state === 'running') E.ctx.suspend().catch(() => { }); }, 400); }
    else { E.ctx.resume().catch(() => { }); E.out.gain.setTargetAtTime(1, E.ctx.currentTime, 0.15); }
  });

  // ---------------------------------------------------------------- voices
  const voices = [], cs = new Map();
  function end(v) { if (v.done) return; v.done = true; v.st.live = Math.max(0, v.st.live - 1); const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); }
  function kill(v, fade = 0.05, t = E.ctx.currentTime) {
    if (v.done) return;
    try { v.gn.gain.cancelScheduledValues(t); v.gn.gain.setTargetAtTime(0, t, fade / 3); v.src.stop(t + fade + 0.02); } catch { }
    end(v);
  }
  // Play a cue. o: { x, z (a place in the world: panned and faded by distance from the listener), pan, gain, rate,
  // delay, at (context time), pri, tag (stopTag() ends it early), bus, v (which variant), force (ignore the cue's own spacing) }
  E.play = (id, o = {}) => {
    const c = CUES[id]; if (!c) return null;
    E.stats.asked++; E.stats.cues[id] = (E.stats.cues[id] || 0) + 1;
    if (!E.running()) return null;
    const ctx = E.ctx, now = ctx.currentTime, at = o.at ?? now + (o.delay || 0);
    let st = cs.get(id); if (!st) cs.set(id, st = { last: -9, live: 0, v: -1 });
    if (at - st.last < c.gap && !o.force) { E.stats.dropped++; return null; }
    let g = c.g * (o.gain ?? 1), pan = o.pan || 0;
    if (o.x != null) {
      const L = E.listener, dx = o.x - L.x, dz = o.z - L.z, d = Math.hypot(dx, dz);
      if (d > HEAR) { E.stats.dropped++; return null; }
      g *= 1 / (1 + (d / REF) ** 2); pan = clamp((dx * L.rx + dz * L.rz) / PAN_W, -1, 1) * 0.8;
    }
    if (g < 0.003) { E.stats.dropped++; return null; }
    const pri = o.pri ?? c.pri;
    if (E.offline) for (const v of [...voices]) if (v.endT <= at) end(v);      // nothing ends by itself before an offline render runs
    if (st.live >= c.max) { const own = voices.find(v => v.id === id); if (own && at - own.t > 0.08) kill(own, 0.03, at); else { E.stats.dropped++; return null; } }
    if (voices.length >= MAX_VOICES) {
      let vic = null;
      for (const v of voices) if (v.pri < pri || (v.pri === pri && at - v.t > 0.25)) { if (!vic || v.pri < vic.pri || (v.pri === vic.pri && v.t < vic.t)) vic = v; }
      if (!vic) { E.stats.dropped++; return null; }
      kill(vic, 0.03, at); E.stats.stolen++;
    }
    let vn = o.v != null ? o.v % c.v : c.v > 1 ? Math.floor(Math.random() * c.v) : 0;
    if (o.v == null && c.v > 1 && vn === st.v) vn = (vn + 1) % c.v;
    let b = E.buffer('c', id, vn);
    for (let k = 1; !b && k < c.v; k++) { vn = (vn + 1) % c.v; b = E.buffer('c', id, vn); }
    if (!b) { E.stats.missed++; return null; }
    st.v = vn; st.last = at; st.live++;
    g /= 1 + 0.35 * (st.live - 1);                // a pile of the same sound does not add up to a wall
    const src = ctx.createBufferSource(); src.buffer = b;
    src.playbackRate.value = (c.rate[0] + Math.random() * (c.rate[1] - c.rate[0])) * (o.rate || 1);
    const gn = ctx.createGain(); gn.gain.value = g; src.connect(gn);
    let tail = gn;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; gn.connect(p); tail = p; }
    tail.connect(E.buses[o.bus || c.bus].in);
    const v = { id, src, gn, tail, pri, t: at, endT: at + b.duration / src.playbackRate.value, tag: o.tag || null, st, done: false };
    src.onended = () => { end(v); try { tail.disconnect(); } catch { } };
    src.start(at);
    voices.push(v); E.stats.played++; if (voices.length > E.stats.peakVoices) E.stats.peakVoices = voices.length;
    return v;
  };
  E.stop = (v, fade) => { if (v && E.ctx) kill(v, fade); };
  E.stopTag = (tag, fade = 0.08) => { if (E.ctx) for (const v of [...voices]) if (v.tag === tag) kill(v, fade); };
  E.voices = () => voices.length;
  // A looping bed. Starts when its sample is ready and it is asked to be audible; set(gain, pan) glides.
  E.loop = (id, bus = 'amb') => {
    const L = { id, src: null, gn: null, pn: null, g: 0 };
    L.set = (g, pan = 0, tau = 0.7) => {
      L.g = g;
      if (!E.running()) return;
      const ctx = E.ctx, t = ctx.currentTime;
      if (!L.src) {
        if (g <= 0.001) return;
        const b = E.buffer('c', id, 0); if (!b) return;
        L.src = ctx.createBufferSource(); L.src.buffer = b; L.src.loop = true;
        L.gn = ctx.createGain(); L.gn.gain.value = 0; L.src.connect(L.gn);
        if (ctx.createStereoPanner) { L.pn = ctx.createStereoPanner(); L.gn.connect(L.pn); L.pn.connect(E.buses[bus].in); } else L.gn.connect(E.buses[bus].in);
        L.src.start(t, E.offline ? 0 : Math.random() * b.duration);
      }
      L.gn.gain.setTargetAtTime(g * (CUES[id]?.g ?? 1), t, tau);
      if (L.pn) L.pn.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.3);
    };
    L.stop = (fade = 1.5) => {
      if (!L.src) return;
      const t = E.ctx.currentTime, s = L.src, tailNode = L.pn || L.gn;
      try { L.gn.gain.setTargetAtTime(0, t, fade / 4); s.stop(t + fade); s.onended = () => { try { tailNode.disconnect(); } catch { } }; } catch { }
      L.src = L.gn = L.pn = null; L.g = 0;
    };
    return L;
  };
  E.setListener = (x, z, rx, rz) => { const L = E.listener; L.x = x; L.z = z; if (rx != null) { L.rx = rx; L.rz = rz; } };
  if (opts.context) boot();
  return E;
}
