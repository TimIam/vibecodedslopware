// The band. An original score, played live from computed notes (music-inst.js) into audio.js's music bus.
//
//   music.update(dt, app)     once a frame: menu or level, phase, tension, last one standing. With this nothing else needs calling
//   music.event(e, ctx)       every sim event: endings, and a little more heat when snowballs land close
//   music.play(id, { fade })  'menu' or a level's `music` id. Asking for what is already on does nothing
//   music.phase(name)         a sim phase, or 'last' (one left). Changes on the next beat
//   music.intensity(0..1)     how many players join in (update() does this by itself)
//   music.sting(name)         'round-won' 'round-lost' 'draw' 'match-won' 'match-lost', in the key of the piece that is on
//   music.stop({ fade })      music.preload(id)   await music.ready(id)   music.beating = the score is playing a heartbeat of its own
//
// Notes are handed to the browser 2.5 seconds ahead, so a page that is busy loading does not make the band stumble. Changes are
// made on the volume of a whole section, which works at once whatever has already been handed over.
import { audio } from './audio.js';
import { INST } from './music-inst.js';
import { perform } from './music-score.js';
import { TUNES } from './music-tunes.js';
import { TICK } from './shared/tune.js';

const AHEAD = 2.5, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const LEVEL = 0.72;                                // the whole band against the rest of the game
const STING = { 'round-won': 1, 'round-lost': 1, draw: 1, 'match-won': 1, 'match-lost': 1 };
const SAID = { won: 'round-won', win: 'round-won', 'round-win': 'round-won', lost: 'round-lost', lose: 'round-lost', 'round-lose': 'round-lost', 'round-draw': 'draw', victory: 'match-won', 'match-win': 'match-won', defeat: 'match-lost', 'match-lose': 'match-lost' };
const PART = { warmup: 'prep', prep: 'prep', fight: 'fight', whiteout: 'whiteout', last: 'last', roundEnd: 'prep', matchEnd: 'prep', main: 'main', menu: 'main' };
const dash = s => String(s || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[\s_.]+/g, '-');

export function createMusic(opt = {}) {
  const desk = opt.audio || null; let ctx = null, G = null, timer = 0, hurt = 0;
  const now = opt.now || (() => ctx.currentTime), rand = opt.random || Math.random;

  /* ---------- notes: computed once, in a worker, only those the score needs ---------- */
  const bank = new Map(), asked = new Set(), queue = [], waiting = new Map(), pieces = new Map(); let worker = null, tried = false, slow = 0;
  const keyOf = (inst, m, take = 0) => { const I = INST[inst]; return I.drum ? `${inst}:0:${take}` : `${inst}:${Math.round(m / I.step) * I.step}:0`; };
  function piece(id) {
    let p = pieces.get(id); if (p) return p; const parts = {}, made = TUNES[id].make(); for (const k in made) { const s = parts[k] = perform(made[k]), need = new Map(), at = (key, t) => { if (!(need.get(key) <= t)) need.set(key, t); };
      for (const t of s.tracks) { const I = INST[t.inst], late = t.from > 0.45 ? 8 : 0; if (I.drum) for (let i = 0; i < I.takes; i++) at(keyOf(t.inst, 0, i), (t.notes[0]?.t || 0) + late + i); else for (const n of t.notes) at(keyOf(t.inst, n.m), n.t + late); }
      s.need = [...need.keys()].sort((a, b) => need.get(a) - need.get(b)); s.soon = s.need.filter(k => need.get(k) < 8);       // soon = enough to begin with: the rest arrives while the first bars play
    }
    pieces.set(id, p = { id, parts, room: TUNES[id].room, trim: Math.pow(10, (TUNES[id].trim || 0) / 20) }); return p;
  }
  function keep(key, o) {
    waiting.delete(key); if (o && !o.error && asked.has(key) && G) {
      const b = ctx.createBuffer(o.chans.length, o.chans[0].length, o.sr); o.chans.forEach((c, i) => b.copyToChannel(c, i)); bank.set(key, { b, loop: o.loop, m: +key.split(':')[1] || 0 });
      if (key === 'room:0:0') G.conv.buffer = atRate(b);
    }
    fill();
  }
  // A convolver only takes the context's own rate, which depends on the sound card: anything else throws
  function atRate(b) {
    const step = b.sampleRate / ctx.sampleRate; if (step === 1) return b; const n = Math.floor((b.length - 1) / step), r = ctx.createBuffer(b.numberOfChannels, n, ctx.sampleRate), g = Math.sqrt(step);
    for (let c = 0; c < b.numberOfChannels; c++) { const i = b.getChannelData(c), o = r.getChannelData(c); for (let k = 0; k < n; k++) { const x = k * step, j = Math.floor(x), f = x - j; o[k] = (i[j] * (1 - f) + i[j + 1] * f) * g; } } return r;
  }
  function hire() {
    tried = true; if (typeof Worker === 'undefined' || opt.noWorker) return;
    try {
      const w = worker = new Worker(new URL('./music-worker.js', import.meta.url), { type: 'module' }); let heard = 0, last = -1;
      const quit = () => { if (worker !== w) return; worker = null; w.terminate(); clearInterval(watch); queue.unshift(...waiting.values()); waiting.clear(); fill(); };       // no worker here: do it on the page, a note at a time
      const watch = setInterval(() => { if (!waiting.size) last = -1; else if (last === heard) quit(); else last = heard; }, 12000);
      w.onmessage = e => { heard++; keep(e.data.key, e.data); }; w.onerror = quit;
    } catch { worker = null; }
  }
  function fill() {
    if (!ctx) return; if (!tried) hire();
    if (worker) { while (waiting.size < 3 && queue.length) { const q = queue.shift(); waiting.set(q.key, q); worker.postMessage(q); } }
    else if (queue.length && !slow) slow = setTimeout(async () => { const I = await import('./music-inst.js'); slow = 0; const q = queue.shift(); if (!q) return; let o = null; try { o = q.inst === 'room' ? I.renderRoom() : I.renderNote(q.inst, q.midi, q.take); } catch { /* one note less */ } keep(q.key, o); }, 8);
  }
  function want(keys, soon) {
    const add = []; for (const key of keys) if (!asked.has(key)) { asked.add(key); const [inst, midi, take] = key.split(':'); add.push({ key, inst, midi: +midi, take: +take }); }
    if (soon) { const set = new Set(keys), first = queue.filter(q => set.has(q.key)), rest = queue.filter(q => !set.has(q.key)); queue.length = 0; queue.push(...add, ...first, ...rest); } else queue.push(...add); fill();
  }
  const ORDER = ['main', 'prep', 'fight', 'round-won', 'round-lost', 'whiteout', 'last', 'draw', 'match-won', 'match-lost'];
  function preload(id) { if (!TUNES[id]) return; const p = piece(id); if (p.wanted || !ctx) return; p.wanted = true; for (const k of ORDER) if (p.parts[k] && (id !== 'menu' || k === 'main')) want(p.parts[k].need, k === 'prep' || k === 'main'); }
  const isIn = keys => { for (const k of keys) if (!bank.has(k) && (!asked.has(k) || waiting.has(k) || queue.some(q => q.key === k))) return false; return true; };
  // Only the menu's notes and the current level's stay in memory
  function tidy(id) { const use = new Set(['room:0:0']); for (const [k, p] of pieces) if (k === 'menu' || k === id) { for (const s of Object.values(p.parts)) for (const n of s.need) use.add(n); } else p.wanted = false; for (const k of [...asked]) if (!use.has(k)) { asked.delete(k); bank.delete(k); } for (let i = queue.length - 1; i >= 0; i--) if (!use.has(queue[i].key)) queue.splice(i, 1); }

  /* ---------- the desk ---------- */
  function connect(c, node) {
    if (ctx) return; const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const shelf = (type, f, db, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = db; b.connect(to); return b; };
    // less boom, more air: it has to live under footsteps and splats
    const D = { out: gain(LEVEL, shelf('lowshelf', 120, -2.5, shelf('highshelf', 2200, 4.5, node))) }; D.conv = c.createConvolver(); D.conv.normalize = false; D.wet = gain(0.55, D.out); D.conv.connect(D.wet); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; hp.Q.value = 0.5; hp.connect(D.conv); D.room = hp; ctx = c; G = D;                     // only once it is all there: half a desk would throw at every note
    want(['room:0:0']); preload('menu'); if (cur.id) preload(cur.id);
    if (!opt.now) timer = setInterval(() => { try { pump(); } catch (e) { if (!hurt) console.error('[snow] music', e); if (++hurt > 50) clearInterval(timer); } }, 180);
  }

  /* ---------- playing a section ---------- */
  const cur = { id: null, phase: null, I: 0.4 }, runs = []; let run = null, next = null, sting = null, quietAt = 0, silent = false;
  const layer = (t, on) => t.def.from <= 0 ? 1 : cur.level >= t.def.from - (on ? 0.07 : 0) ? 1 : 0;
  function start(p, name, T, fade = 0) {
    const s = p.parts[name], bus = ctx.createGain(), rev = ctx.createGain(); bus.connect(G.out); rev.connect(G.room);
    const v = p.trim; bus.gain.value = 0; rev.gain.value = 0; for (const [g, q] of [[bus.gain, v], [rev.gain, v * p.room]]) { g.setValueAtTime(0, T - 0.01); g.linearRampToValueAtTime(q, T + Math.max(0.005, fade)); }
    const r = { p, name, s, T, bus, rev, live: [], end: s.loop ? Infinity : T + s.sec, off: 0, tracks: s.tracks.map(def => ({ def, I: INST[def.inst], g: null, on: false, k: 0, i: 0, take: 0, sent: -1 })) }; runs.push(r); return r;
  }
  function fadeOut(r, T, sec) {
    if (r.off) return; r.off = T + sec * 1.8 + 0.05; for (const g of [r.bus.gain, r.rev.gain]) { if (g.cancelAndHoldAtTime) { g.cancelAndHoldAtTime(T); g.setTargetAtTime(0, T, sec / 3); continue; } g.cancelScheduledValues(T); const v = r === run || r.full ? r.p.trim * (g === r.rev.gain ? r.p.room : 1) : g.value; g.setValueAtTime(v, T); g.setTargetAtTime(0, T, sec / 3); }
    for (const n of r.live) if (n.end > r.off) try { n.src.stop(r.off); } catch { /* over */ }
  }
  function open(r, t) { const I = t.I, d = t.def; t.g = ctx.createGain(); t.g.gain.value = 0; let to = t.g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = d.pan ?? I.pan; t.g.connect(p); to = p; } to.connect(r.bus); const s = ctx.createGain(); s.gain.value = (d.send ?? I.send); to.connect(s); s.connect(r.rev); }
  function note(r, t, n, T) {
    const I = t.I; let take = 0; if (I.drum) { take = Math.floor(rand() * I.takes); if (take === t.take && I.takes > 1) take = (take + 1) % I.takes; t.take = take; }
    const e = bank.get(keyOf(t.def.inst, n.m, take)); if (!e) return; const src = ctx.createBufferSource(), g = ctx.createGain(), amp = Math.pow(n.v, 1.6) * I.gain * t.def.gain; src.buffer = e.b;
    src.playbackRate.value = I.drum ? 0.98 + rand() * 0.04 : Math.pow(2, (n.m - e.m) / 12); src.connect(g); g.connect(t.g); let end = T + e.b.duration / src.playbackRate.value, from = 0;
    if (I.hold) {
      const a = Math.min(I.a, n.d * 0.6); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(amp, T + a); g.gain.setValueAtTime(amp, T + n.d); g.gain.setTargetAtTime(0, T + n.d, I.r / 3);
      if (e.loop) { src.loop = true; src.loopStart = e.loop[0]; src.loopEnd = e.loop[1]; if (e.loop[0] === 0) from = rand() * e.loop[1] * 0.9; } end = T + n.d + I.r * 2;
    } else if (!I.ring && !I.drum && T + n.d < end) { g.gain.setValueAtTime(amp, T); g.gain.setValueAtTime(amp, T + n.d); g.gain.setTargetAtTime(0, T + n.d, I.r / 3); end = Math.min(end, T + n.d + I.r * 2); } else g.gain.value = amp;
    src.start(T, from); src.stop(end); r.live.push({ src, end }); made++;
  }
  let made = 0;
  function feed(r, t0) {
    const far = t0 + AHEAD, stopAt = r.off || Infinity; if (r.live.length > 40) r.live = r.live.filter(n => n.end > t0);
    for (const t of r.tracks) {
      const on = !!layer(t, t.on);
      if (on !== t.on) {
        t.on = on; if (on) { if (!t.g) open(r, t); const g = t.g.gain, fresh = t0 < r.T + 0.02; g.cancelScheduledValues(t0); if (fresh) g.setValueAtTime(1, t0); else g.setTargetAtTime(1, t0, 0.3); if (t.k * r.s.sec + r.T < t0) { t.k = Math.max(0, Math.floor((t0 - r.T) / r.s.sec)); t.i = 0; } }
        else { t.g.gain.cancelScheduledValues(t0); t.g.gain.setTargetAtTime(0, t0, 0.5); }
      }
      if (!on || r.off) continue; const L = t.def.notes; if (!L.length) continue;
      for (;;) {
        if (t.i >= L.length) { if (!r.s.loop || t.def.once) break; t.i = 0; t.k++; }
        const n = L[t.i], T = r.T + t.k * r.s.sec + n.t; if (T > far || T > stopAt) break; t.i++; if (T > t.sent && T > t0 - 0.02) { t.sent = T - 1e-4; if (!silent) note(r, t, n, Math.max(T, t0)); }
      }
    }
  }
  // The next place in the bar where a change does not trip anybody up
  function beatAfter(t) { if (!run || run.off || run.T > t) return t; const g = run.s.beat > 0.42 ? run.s.beat / 2 : run.s.beat; return run.T + Math.ceil((t - run.T) / g) * g; }
  function change(name, { fade = 0.35, rise = 0, now: at = false } = {}) { if (!cur.id) return; next = { p: piece(cur.id), name, fade, rise, at, by: (ctx ? now() : 0) + 4 }; if (ctx) { preload(cur.id); want(next.p.parts[name].need, true); } }

  function pump() {
    if (!ctx || ctx.state === 'closed') return; const t = now(); cur.level = cur.I; silent = !!desk && (desk.muted || desk.getVolume('music') < 0.004);
    if (next && (isIn(next.p.parts[next.name].soon) || t > next.by)) {
      const n = next, T = n.at ? t + 0.05 : Math.max(t + 0.05, beatAfter(t + 0.07)); next = null; const was = run; if (was) { was.full = true; fadeOut(was, T, n.fade); }
      run = start(n.p, n.name, T, n.rise); sting = STING[n.name] ? run : null; quietAt = 0; if (!was || was.p !== n.p) tidy(n.p.id);
    }
    if (sting && t > sting.end + 0.4) { sting = null; run = null; if (cur.id === 'menu') change('main', { rise: 1 }); else if (cur.phase === 'roundEnd' || cur.phase === 'matchEnd') { cur.I = 0; change('prep', { rise: 1.5 }); } else go(); }
    if (quietAt && t > quietAt) { quietAt = 0; if (!sting && !next && (cur.phase === 'roundEnd' || cur.phase === 'matchEnd')) { cur.I = 0; change('prep', { fade: 1.2, rise: 1 }); } }
    for (let i = runs.length - 1; i >= 0; i--) { const r = runs[i]; feed(r, t); if ((r.off && t > r.off + 0.3) || t > r.end + 1.5) { if (!opt.now) { r.bus.disconnect(); r.rev.disconnect(); } runs.splice(i, 1); if (r === run) run = null; } }
  }
  function go(o) { const p = piece(cur.id), name = p.parts.main ? 'main' : PART[cur.phase] || 'prep'; if (next ? next.name === name && next.p === p : run && !run.off && run.name === name && run.p === p) return; change(name, o); }

  /* ---------- what the game says ---------- */
  function play(id, o = {}) {
    id = dash(id); if (!TUNES[id]) id = 'menu'; if (cur.id === id) return; const first = !cur.id, fade = o.fade ?? 1.2; cur.id = id; if (id === 'menu') cur.phase = 'main'; else if (!cur.phase || cur.phase === 'main') cur.phase = 'prep'; pend = null; quietAt = 0;
    go({ fade, rise: first ? 0.05 : Math.min(fade, 0.8), now: true });
  }
  function phase(name) {
    if (!PART[name]) name = dash(name) === 'round-end' ? 'roundEnd' : dash(name) === 'match-end' ? 'matchEnd' : 'prep'; if (cur.phase === name) return; const was = cur.phase; cur.phase = name; if (!cur.id || cur.id === 'menu') return;
    if (name === 'roundEnd' || name === 'matchEnd') { if (!sting && !(next && STING[next.name]) && ctx) quietAt = now() + 0.8; return; }
    quietAt = 0; pend = null; if (name === 'prep' && was === 'warmup' && run && !sting) return; go({ fade: name === 'last' ? 0.8 : sting ? 0.9 : 0.35, rise: name === 'last' ? 0.3 : 0 });
  }
  function ending(name) { name = SAID[dash(name)] || dash(name); if (!STING[name]) return false; if (!cur.id) cur.id = 'menu'; quietAt = 0; change(name, { fade: 0.22, now: true }); if (next) next.by = (ctx ? now() : 0) + 0.7; return true; }
  function stop({ fade = 0.8 } = {}) { next = null; pend = null; sting = null; quietAt = 0; cur.id = null; cur.phase = null; if (ctx) { const t = now(); for (const r of runs) { r.full = r === run; fadeOut(r, t + 0.01, fade); } } run = null; }

  let heat = 0, pend = null, lastT = 0, alone = false, round = '', stingsOff = false, look = 0, awake = 0;
  function update(dt, app) {
    awake = Date.now(); if (!app || !(dt >= 0)) return; heat *= Math.exp(-Math.min(dt, 0.25) / 5); const st = app.playing ? app.state || app.session?.state : null;
    if (!st || !app.level) { alone = false; round = ''; cur.I = 0.5; play('menu', { fade: 1.6 }); }
    else {
      play(app.level.music || app.level.id); const me = Number.isInteger(app.me) ? app.me : -1, mine = st.players?.[me], left = (st.phaseEnd - st.tick) / TICK, key = st.matchNo + '/' + st.round + '/' + st.phase; if (st.phase !== 'whiteout' && key !== round) { alone = false; lastT = 0; } round = key;
      let my = 0, foe = 0, all = 0; for (const p of st.players || []) if (p && p.on !== false) { all++; if (p.alive) { if (p.team === mine?.team) my++; else foe++; } }
      const fighting = st.phase === 'fight' || st.phase === 'whiteout'; if (fighting && mine && my === 1 && foe > 0) alone = true; if (alone) lastT += dt; const gone = all ? 1 - (my + foe) / all : 0;
      const I = st.phase === 'prep' ? clamp(1 - left / 22, 0, 1) : alone && fighting ? 0.12 + lastT / 45 + heat * 0.15 : st.phase === 'fight' ? 0.26 + 0.22 * clamp(1 - left / 70, 0, 1) + 0.4 * gone + heat * 0.25 : st.phase === 'whiteout' ? 0.38 + 0.42 * clamp(1 - left / 60, 0, 1) + 0.2 * gone + heat * 0.2 : 0;
      cur.I = clamp(I, 0, 1); phase(alone && fighting ? 'last' : st.phase);
      // Our endings, once they are ready and can be heard; until then audio.js plays its own
      if (desk?.setStings && ctx && (look -= dt) <= 0) { look = 0.4; const ok = desk.getVolume('music') > 0.02 && isIn(piece(cur.id).parts['round-won'].need) && isIn(piece(cur.id).parts['round-lost'].need); if (ok !== stingsOff) { stingsOff = ok; desk.setStings(!ok); } }
    }
    if (pend && (pend.left -= dt) <= 0) { const p = pend; pend = null; ending(p.name); }
  }
  function event(e, c = {}) {
    if (!e || !c || (awake && Date.now() - awake > 1200 && !opt.now)) return; const type = e.type || e.t;       // old news from while the tab was hidden
    if (type === 'near') heat = Math.min(1, heat + (e.slot === c.me ? 0.35 : 0.04)); else if (type === 'hit') heat = Math.min(1, heat + 0.2); if (type !== 'roundWon' && type !== 'matchWon') return;
    if (c.playing === false || !cur.id || cur.id === 'menu' || !stingsOff) return; const mine = (c.state?.players || c.session?.state?.players)?.[c.me]; if (!mine) return; const w = e.team ?? -1;
    pend = type === 'matchWon' ? { name: w === mine.team ? 'match-won' : 'match-lost', left: 0.1 } : pend && pend.name.startsWith('match') ? pend : { name: w < 0 ? 'draw' : w === mine.team ? 'round-won' : 'round-lost', left: 0.12 }; quietAt = 0;       // the last round's ending gives way to the match's
  }

  const api = {
    play, phase, stop, update, event, preload, connect, pump, sting: ending, intensity(v) { if (Number.isFinite(+v)) cur.I = clamp(+v, 0, 1); return cur.I; },
    ready(id = cur.id || 'menu') { return new Promise((ok, no) => { const t0 = Date.now(), look = () => { if (ctx) { preload(id); if (Object.entries(piece(id).parts).every(([k, s]) => id === 'menu' && k !== 'main' || isIn(s.need)) && bank.has('room:0:0')) return ok(api); } if (Date.now() - t0 > 60000) return no(new Error('music notes took too long')); setTimeout(look, 30); }; look(); }); },
    get beating() { return !!run && run.name === 'last' && !run.off && !silent; }, get playing() { return run ? { id: run.p.id, part: run.name, at: ctx ? now() - run.T : 0 } : null; }, tunes: Object.fromEntries(Object.entries(TUNES).map(([k, t]) => [k, t.name])),
    stats: () => ({ id: cur.id, phase: cur.phase, intensity: cur.I, part: run?.name || null, runs: runs.length, sources: ctx ? runs.reduce((a, r) => a + r.live.filter(n => n.end > now()).length, 0) : 0, notes: made, bank: bank.size, mb: [...bank.values()].reduce((a, e) => a + e.b.length * e.b.numberOfChannels * 4, 0) / 1048576, queued: queue.length + waiting.size, worker: !!worker, on: run ? run.tracks.filter(t => t.on).map(t => t.def.name) : [] }),
  };
  if (opt.context) connect(opt.context, opt.node || opt.context.destination); else desk?.connectMusic?.(connect);
  return api;
}

export const music = createMusic({ audio });
export default music;
