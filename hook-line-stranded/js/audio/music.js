// Plays pieces bar by bar on the audio clock.
import { clamp, rng } from './dsp.js';
import { piece, fanfare, FANFARE_BAND } from './songs.js';
const STEADY = /flute|reed|fiddle|strings|horns/; // instruments whose length is baked into the note
const noteSpec = (e, beat) => ['note', e.i, Math.round(e.m), STEADY.test(e.i) ? Math.max(0.1, Math.round(e.d * beat * 10) / 10) : 1];

function strips(eng, band, out) {
  const map = {};
  for (const [i, [g, pan, send]] of Object.entries(band)) { const p = eng.ac.createStereoPanner(); p.pan.value = pan; const n = eng.G(g, p); p.connect(out.dry); const w = eng.G(send, out.wet); p.connect(w); map[i] = n; }
  return map;
}
export function createPlayer(eng, id, opts = {}) {
  const { ac, bank } = eng, p = piece(id, opts), beat = 60 / p.bpm, R = rng(id.length * 97 + (opts.variation || 0)), barLen = p.beats * beat;
  const dry = eng.G(0, eng.buses.music), wet = eng.G(0, eng.hallIn), ch = strips(eng, p.band, { dry, wet });
  let i = 0, next = 0, playing = false, want = false, ending = false, disposeAt = 0;
  const live = new Set();
  const prefetch = (from, n) => { const w = []; for (let k = from; k < from + n; k++) for (const e of p.bar(k, 1) || []) w.push(bank.ready(noteSpec(e, beat))); return Promise.all(w); };
  const fade = (v, at, tc) => { for (const g of [dry.gain, wet.gain]) { g.cancelScheduledValues(at); g.setTargetAtTime(v, at, tc); } };
  const api = {
    id, intensity: 0, barLen, length: p.length, prefetch,
    get playing() { return playing; }, get bar() { return i; }, get finished() { return i >= p.length; }, get active() { return playing || want; },
    // begin (or continue from the bar where it was paused) as soon as the first bars are rendered
    async start({ at, fadeIn = 1.2 } = {}) {
      if (playing || want) return; want = true; ending = false;
      await Promise.race([prefetch(i, p.reactive ? 8 : 2), new Promise(r => setTimeout(r, 5000))]);
      if (!want) return;
      next = at ?? ac.currentTime + 0.08; playing = true; want = false; fade(p.level ?? 1, Math.max(0, next - 0.02), fadeIn / 3);
    },
    pause(fadeOut = 1.5) {
      want = false; if (!playing) return; playing = false; const t = ac.currentTime; fade(0, t, fadeOut / 4);
      for (const s of live) try { s.stop(t + fadeOut * 1.6); } catch { /* already over */ }
      live.clear();
    },
    schedule(until) {
      if (!playing) return;
      if (next < ac.currentTime - 0.3) next = ac.currentTime + 0.05; // the tab slept
      while (next < until) {
        const ev = p.bar(i, clamp(api.intensity)); if (!ev) { if (!ending) { ending = true; } playing = false; return; }
        for (const e of ev) {
          const b = bank.peek(noteSpec(e, beat)); if (!b) { bank.stats.missed++; continue; }
          const s = ac.createBufferSource(); s.buffer = b; const g = eng.G(Math.pow(e.v, 1.4) * (0.92 + 0.16 * R()), ch[e.i]); s.connect(g);
          s.start(Math.max(ac.currentTime, next + e.b * beat + (p.reactive ? 0.004 : 0.012) * R())); live.add(s); s.onended = () => { live.delete(s); g.disconnect(); };
        }
        i++; next += barLen; if (isFinite(p.length) || i < 16) prefetch(i, 3);
      }
    },
    dispose() { api.pause(0.5); setTimeout(() => { dry.disconnect(); wet.disconnect(); }, 3000); },
  };
  return api;
}
export function warmFanfares(eng, where) { return Promise.all(['common', 'uncommon', 'rare', 'legendary', 'junk'].flatMap(k => fanfare(k, where).map(e => eng.bank.ready(noteSpec(e, 1))))); }
export function playFanfare(eng, kind, where, at = eng.ac.currentTime + 0.02, gain = 1) {
  const out = { dry: eng.G(gain, eng.buses.sfx), wet: eng.G(gain, eng.hallIn) }, ch = strips(eng, FANFARE_BAND, out); let end = 0;
  for (const e of fanfare(kind, where)) { const b = eng.bank.peek(noteSpec(e, 1)); if (!b) continue; const s = eng.ac.createBufferSource(); s.buffer = b; s.connect(eng.G(Math.pow(e.v, 1.4), ch[e.i])); s.start(at + e.b); end = Math.max(end, e.b + b.duration); }
  if (eng.ac instanceof (globalThis.AudioContext || class {})) setTimeout(() => { out.dry.disconnect(); out.wet.disconnect(); }, (end + 4) * 1000);
  return end;
}
