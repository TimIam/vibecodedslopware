#!/usr/bin/env node
// Node check of the audio data and the synthesizer (no browser): renders every cue variant and every instrument,
// and walks every theme and ambience profile. Fails (exit 1) on a NaN, a silent or clipped sample, an instrument
// more than 8 cents out of tune, a phrase that does not fill its bars, or a name that points at nothing.
//   node aisle-of-the-damned/tools/audio-check.mjs [--table] [--balance [theme,theme]]
// --table prints every cue's length and level; --balance bounces every layer of every theme by itself and prints how
// loud each comes out (the loudest 2 s, RMS), which is what the layer gains in js/audio-music.js are set from.
import { CUES, CUE_IDS, renderCue } from '../js/audio-sfx.js';
import { INSTR, renderNote, m2f, peak, rms, SR } from '../js/audio-dsp.js';
import { THEMES, REGION_THEME, barNotes, samplesOf, SCALES, TRIM, envOf } from '../js/audio-music.js';
import { sampleFor } from '../js/audio-dsp.js';
import { PROFILES } from '../js/audio-ambience.js';

const table = process.argv.includes('--table'), bad = [];
const fail = (...a) => { bad.push(a.join(' ')); console.log('FAIL', ...a); };
const dB = v => (v > 1e-9 ? (20 * Math.log10(v)).toFixed(1) : '-inf');
const finite = x => { for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i])) return false; return true; };

let t0 = Date.now(), bytes = 0, bufs = 0;
if (table) console.log('cue'.padEnd(18), 'bus  v  seconds  peak dB  RMS dB  gain  heard dB');
for (const id of CUE_IDS) {
  const c = CUES[id];
  for (let v = 0; v < c.v; v++) {
    let r; try { r = renderCue(id, v); } catch (e) { fail('cue', id, v, 'threw', e.message); continue; }
    bufs++; bytes += r.data.length * 4;
    const p = peak(r.data), q = rms(r.data), sec = r.data.length / r.sr;
    if (!finite(r.data)) fail('cue', id, v, 'has NaN');
    else if (p > 1.0001) fail('cue', id, v, 'clips', p.toFixed(3));
    else if (q < 0.004) fail('cue', id, v, 'is silent', dB(q));
    if (!c.loop && sec > 6) fail('cue', id, v, 'is', sec.toFixed(1), 's long');
    if (!['sfx', 'ui', 'amb'].includes(c.bus)) fail('cue', id, 'bus', c.bus);
    if (table && v === 0) console.log(id.padEnd(18), c.bus.padEnd(4), String(c.v).padStart(1), sec.toFixed(2).padStart(8), dB(p).padStart(8), dB(q).padStart(7), String(c.g).padStart(5), dB(q * c.g).padStart(9));
  }
}
console.log(`cues: ${CUE_IDS.length} (${bufs} samples, ${(bytes / 1e6).toFixed(1)} MB if every one is loaded) rendered in ${Date.now() - t0} ms`);

// instruments: in tune and audible
function power(x, sr, f, n0, n) { let re = 0, im = 0; const w = 2 * Math.PI * f / sr; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), s = x[n0 + i] * h; re += s * Math.cos(w * i); im -= s * Math.sin(w * i); } return re * re + im * im; }
t0 = Date.now();
for (const [name, I] of Object.entries(INSTR)) {
  for (const m of I.drum ? [60] : [45, 57, 69, 81]) {
    let r; try { r = renderNote(name, m); } catch (e) { fail('instrument', name, m, 'threw', e.message); continue; }
    if (!finite(r.data) || rms(r.data) < 0.01) { fail('instrument', name, m, 'is silent or NaN'); continue; }
    if (I.drum) continue;
    const f = m2f(m), n = Math.min(r.data.length - 200, Math.round(r.sr * 0.5)), n0 = Math.round(r.sr * 0.08);
    let best = -1, cents = 0; for (let c = -60; c <= 60; c += 2) { const p = power(r.data, r.sr, f * 2 ** (c / 1200), n0, n); if (p > best) { best = p; cents = c; } }
    const tol = /strings|choir|warmpad|glass/.test(name) ? 20 : 8;         // the pads are several detuned voices: their centre wanders
    if (Math.abs(cents) > tol) fail('instrument', name, 'midi', m, 'is', cents, 'cents out');
  }
}
console.log(`instruments: ${Object.keys(INSTR).length} in tune, rendered in ${Date.now() - t0} ms`);

// themes
let need = new Set();
for (const [id, T] of Object.entries(THEMES)) {
  const S = (T.beats || 4) * (T.div || 2);
  if (!SCALES[T.scale]) fail('theme', id, 'scale', T.scale);
  for (const [k, p] of Object.entries(T.phrases || {})) { let n = 0; for (const tok of p.trim().split(/\s+/)) n += +tok.split(':')[1]; if (n !== S * (T.plen || 4)) fail('theme', id, 'phrase', k, 'is', n, 'steps, wants', S * (T.plen || 4)); }
  for (const L of T.layers) {
    for (const inst of L.kit ? L.kit.map(k => k[0]) : [L.inst]) if (!INSTR[inst]) fail('theme', id, 'instrument', inst);
    for (const pat of L.kit ? L.kit.map(k => k[1]) : L.pat ? [L.pat] : []) if (pat.length % S) fail('theme', id, L.kind, 'pattern', pat, 'is not whole bars of', S);
    if (L.kind === 'lead') for (const ch of L.form) if (ch !== '.' && !T.phrases[ch]) fail('theme', id, 'phrase', ch, 'missing');
    for (let b = 0; b < 32; b++) barNotes(T, L, b, (inst, midi, s, len, vel) => { if (![midi, s, len, vel].every(Number.isFinite)) fail('theme', id, L.kind, 'bad note'); if (!INSTR[inst].drum && (midi < 28 || midi > 100)) fail('theme', id, L.kind, inst, 'note out of range', midi); });
  }
  for (const s of samplesOf(T)) need.add(s.join(':'));
}
for (const [r, t] of Object.entries(REGION_THEME)) if (!THEMES[t]) fail('region', r, 'theme', t);
console.log(`themes: ${Object.keys(THEMES).length}, ${need.size} instrument samples between them`);

// balance: each layer alone, as the sequencer would play it (no reverb, no limiter)
if (process.argv.includes('--balance')) {
  const arg = process.argv[process.argv.indexOf('--balance') + 1], only = arg && !arg.startsWith('--') ? arg.split(',') : null, cache = new Map();
  const smp = (inst, m) => { const k = inst + m; let s = cache.get(k); if (!s) cache.set(k, s = renderNote(inst, m)); return s; };
  for (const [id, T] of Object.entries(THEMES)) {
    if (only ? !only.includes(id) : /^(cap:|dun:)/.test(id) && id !== 'dun:dun_root_cellar') continue;
    const S = (T.beats || 4) * (T.div || 2), step = 60 / T.bpm / (T.div || 2), barDur = step * S, bars = 16, n = Math.round((bars * barDur + 4) * SR), W = 2 * SR;
    console.log('== ' + id + '  (' + T.name + ')');
    for (const L of T.layers) {
      const out = new Float32Array(n);
      for (let b = 0; b < bars; b++) barNotes({ ...T, curse: T.curse ? () => !!L.curse : null }, L, b, (inst, midi, s, len, vel) => {
        const I = INSTR[inst], sf = sampleFor(inst, midi), d = smp(inst, sf.midi), rate = sf.rate * d.sr / SR, life = d.data.length / d.sr / sf.rate;
        let [a, r] = envOf(L, I); let dur = Math.min(len * step, life - 0.03); a = Math.min(a, dur * 0.5);
        const n0 = Math.round((b * barDur + s * step) * SR), nn = Math.min(n - n0, Math.round((dur + r) * SR), Math.floor((d.data.length - 2) / rate)), g = vel * (TRIM[inst] ?? 1) * L.g;
        for (let i = 0; i < nn; i++) { const t = i / SR, p = i * rate, i0 = Math.floor(p), e = t < a ? t / a : t > dur ? Math.max(0, 1 - (t - dur) / r) : 1; out[n0 + i] += (d.data[i0] + (d.data[i0 + 1] - d.data[i0]) * (p - i0)) * g * e; }
      });
      let best = 0, acc = 0; for (let i = 0; i < n; i++) { acc += out[i] * out[i]; if (i >= W) acc -= out[i - W] * out[i - W]; if (acc > best) best = acc; }
      console.log('  ' + L.kind.padEnd(8), (L.inst || L.kit.map(k => k[0]).join('+')).slice(0, 26).padEnd(27), String(L.when || 'always').padEnd(12), 'g', String(L.g).padEnd(5), 'loudest 2 s', dB(Math.sqrt(best / W)).padStart(6), ' peak', dB(peak(out)).padStart(6));
    }
  }
}

// ambience
for (const [k, p] of Object.entries(PROFILES)) {
  for (const b of Object.keys(p.beds)) { const id = 'amb_' + (b[1] === ':' ? b.slice(2) : b); if (!CUES[id]?.loop) fail('ambience', k, 'bed', id); }
  for (const l of [p.day, p.night]) for (let i = 0; i < l.length; i += 2) if (!CUES[l[i]] || CUES[l[i]].loop) fail('ambience', k, 'one-shot', l[i]);
}
console.log(`ambience: ${Object.keys(PROFILES).length} profiles`);
console.log(bad.length ? `FAILED (${bad.length})` : 'audio check ok');
process.exit(bad.length ? 1 : 0);
