// Aisle of the Damned audio: the synthesizer. Pure JavaScript DSP (no WebAudio, no DOM), so the same code runs
// in the render worker (js/audio-worker.js), on the main thread as a fallback, and in node (tools/audio-check.mjs).
// Everything the game plays is made here from oscillators, noise and filters: sound effects (js/audio-sfx.js),
// ambience loops (js/audio-ambience.js) and the sampled instruments the score plays (INSTR below).
// Nothing is downloaded and nothing is recorded.
export const SR = 32000;
export const TAU = Math.PI * 2;

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const m2f = m => 440 * 2 ** ((m - 69) / 12);
export const buf = (sec, sr = SR) => new Float32Array(Math.max(1, Math.round(sec * sr)));

// A parameter over a sound's life: a number, a function of u (0..1), [a, b] (straight line),
// [a, b, 'x'] (exponential, for pitch) or [a, b, k] (line bent by the power k).
export function val(v, u) {
  if (typeof v === 'number') return v;
  if (typeof v === 'function') return v(u);
  const c = v[2];
  if (c === 'x') return v[0] * (v[1] / v[0]) ** u;
  return v[0] + (v[1] - v[0]) * (c ? u ** c : u);
}
// a pitch contour through equally spaced points (exponential between them)
export const ct = pts => u => { const x = Math.min(0.9999, Math.max(0, u)) * (pts.length - 1), i = Math.floor(x); return pts[i] * (pts[i + 1] / pts[i]) ** (x - i); };

// Envelope at time t of a sound dur long. { a: attack s, tau: exponential decay s | d, s: decay to sustain level, r: release s }
export function envAt(e, t, dur) {
  if (!e) return 1;
  const a = e.a ?? 0.002, r = e.r ?? 0.008;
  let g = t < a ? t / a : 1;
  if (e.tau) g *= Math.exp(-Math.max(0, t - a) / e.tau);
  else if (e.d != null && t > a) { const x = (t - a) / e.d, s = e.s ?? 0; g *= x < 1 ? 1 + (s - 1) * x : s; }
  if (t > dur - r) g *= Math.max(0, (dur - t) / r);
  return g;
}
function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }

// Add an oscillator to out. o: { w: sin|tri|saw|sq, f, t0, dur, amp, env, vib: [rate Hz, depth semitones, delay s],
// pw, ph, fm: [ratio, index] } (f, amp, pw and the fm index take val() forms).
export function osc(out, o, sr = SR) {
  const n0 = Math.round((o.t0 || 0) * sr), n = Math.min(out.length - n0, Math.round(o.dur * sr));
  if (n <= 0) return out;
  const w = o.w || 'sin', amp = o.amp ?? 1, vib = o.vib, fm = o.fm;
  let ph = o.ph || 0, mph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = i / n;
    let f = val(o.f, u);
    if (vib) { const d = vib[2] || 0; if (t > d) f *= 2 ** (vib[1] * Math.min(1, (t - d) * 4) * Math.sin(TAU * vib[0] * t) / 12); }
    const dp = f / sr;
    let p = ph, x;
    if (fm) { mph += dp * fm[0]; p += val(fm[1], u) * Math.sin(TAU * mph) / TAU; p -= Math.floor(p); }
    if (w === 'sin') x = Math.sin(TAU * p);
    else if (w === 'tri') x = 4 * Math.abs(p - 0.5) - 1;
    else if (w === 'saw') x = 2 * p - 1 - blep(p, dp);
    else { const pw = o.pw ? val(o.pw, u) : 0.5; let q = p - pw; if (q < 0) q += 1; x = (p < pw ? 1 : -1) + blep(p, dp) - blep(q, dp); }
    out[n0 + i] += x * val(amp, u) * envAt(o.env, t, o.dur);
    ph += dp; ph -= Math.floor(ph);
  }
  return out;
}
// Add noise to out. o: { t0, dur, amp, env, seed, color: white|pink|brown }
export function noise(out, o, sr = SR) {
  const n0 = Math.round((o.t0 || 0) * sr), n = Math.min(out.length - n0, Math.round(o.dur * sr));
  if (n <= 0) return out;
  const r = rng(o.seed || 1), amp = o.amp ?? 1, col = o.color || 'white';
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const wn = r() * 2 - 1;
    let x = wn;
    if (col === 'pink') { b0 = 0.99765 * b0 + wn * 0.0990460; b1 = 0.96300 * b1 + wn * 0.2965164; b2 = 0.57000 * b2 + wn * 1.0526913; x = (b0 + b1 + b2 + wn * 0.1848) * 0.28; }
    else if (col === 'brown') { br = (br + 0.03 * wn) / 1.03; x = br * 3.2; }
    out[n0 + i] += x * val(amp, i / n) * envAt(o.env, i / sr, o.dur);
  }
  return out;
}
// State-variable filter, in place. type: lp | hp | bp (unity gain at the centre) | bpk (resonant: louder as q rises) | notch.
// fc and q take val() forms and are followed every 16 samples.
export function svf(x, type, fc, q = 0.707, sr = SR) {
  const n = x.length, dyn = typeof fc !== 'number' || typeof q !== 'number';
  const T = type === 'lp' ? 0 : type === 'hp' ? 1 : type === 'bp' ? 2 : type === 'bpk' ? 3 : 4;
  let ic1 = 0, ic2 = 0, g = 0, k = 1, a1 = 0, a2 = 0, a3 = 0;
  for (let i = 0; i < n; i++) {
    if (i === 0 || (dyn && (i & 15) === 0)) {
      const f = Math.min(sr * 0.45, Math.max(12, val(fc, i / n)));
      g = Math.tan(Math.PI * f / sr); k = 1 / Math.max(0.05, val(q, i / n)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
    }
    const v3 = x[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    x[i] = T === 0 ? v2 : T === 1 ? x[i] - k * v1 - v2 : T === 2 ? k * v1 : T === 3 ? v1 : x[i] - k * v1;
  }
  return x;
}
export function mix(out, src, t0 = 0, g = 1, sr = SR) { const n0 = Math.round(t0 * sr), n = Math.min(src.length, out.length - n0); for (let i = 0; i < n; i++) out[n0 + i] += src[i] * g; return out; }
export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= typeof g === 'number' ? g : val(g, i / x.length); return x; }
export function fade(x, tin = 0.002, tout = 0.01, sr = SR) {
  const a = Math.min(x.length >> 1, Math.round(tin * sr)), b = Math.min(x.length >> 1, Math.round(tout * sr));
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
  return x;
}
export function peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }
export function rms(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, x.length)); }
export function norm(x, to = 0.9) { const p = peak(x); if (p > 1e-9) { const g = to / p; for (let i = 0; i < x.length; i++) x[i] *= g; } return x; }
export function dc(x) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length || 1; for (let i = 0; i < x.length; i++) x[i] -= m; return x; }
export function shape(x, drive = 2) { const k = 1 / Math.tanh(drive); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * k; return x; }
export function reverse(x) { x.reverse(); return x; }
// amplitude wobble: rate Hz, depth 0..1 (1 = down to silence), optional noise-driven (grain) instead of a sine
export function trem(x, rate, depth, sr = SR, ph = 0) { const n = x.length; for (let i = 0; i < n; i++) { ph += val(rate, i / n) / sr; x[i] *= 1 - depth * (0.5 + 0.5 * Math.sin(TAU * ph)); } return x; }
// halve the sample rate (dark loops do not need the top octave)
export function halve(x, sr = SR) { svf(x, 'lp', sr * 0.21, 0.6, sr); const out = new Float32Array(x.length >> 1); for (let i = 0; i < out.length; i++) out[i] = x[i * 2]; return out; }
// drop the silence a sound ends in (baked reverb tails, long modal buffers)
export function trim(x, floor = 0.0012, sr = SR) { let n = x.length; while (n > 1 && Math.abs(x[n - 1]) < floor) n--; n = Math.min(x.length, n + Math.round(0.02 * sr)); return n < x.length ? x.slice(0, n) : x; }
// a random, smoothed gain (gusts, crunch, flutter): rate = how many new random levels per second, lo = the floor
export function grain(x, rate, lo = 0, seed = 3, sr = SR) {
  const r = rng(seed), step = Math.max(1, Math.round(sr / rate));
  let a = r(), b = r();
  for (let i = 0; i < x.length; i++) { const k = i % step; if (k === 0) { a = b; b = r(); } const u = k / step, s = u * u * (3 - 2 * u); x[i] *= lo + (1 - lo) * (a + (b - a) * s); }
  return x;
}
// a bell-shaped swell over the whole buffer, peaking at pk (0..1), sharpness p
export function bell(x, pk = 0.5, p = 1.5) { const n = x.length; for (let i = 0; i < n; i++) { const u = i / n, w = u < pk ? 0.5 * u / pk : 0.5 + 0.5 * (u - pk) / (1 - pk); x[i] *= Math.sin(Math.PI * w) ** p; } return x; }
export function echo(x, time, fb = 0.35, wet = 0.4, sr = SR) { const d = Math.round(time * sr); for (let i = d; i < x.length; i++) x[i] += x[i - d] * (i < 2 * d ? wet : fb); return x; }
// A small room baked into a sound (Schroeder: four damped combs, two all-passes). Returns a new, longer buffer.
export function reverb(x, { decay = 1.2, wet = 0.3, damp = 0.35, pre = 0.012 } = {}, sr = SR) {
  const out = new Float32Array(x.length + Math.round((decay * 1.2 + pre) * sr)), n = out.length;
  const acc = new Float32Array(n), p0 = Math.round(pre * sr);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const d = Math.round(ms * sr / 1000), g = 10 ** (-3 * (ms / 1000) / decay), line = new Float32Array(d);
    let w = 0, lp = 0;
    for (let i = 0; i < n; i++) { const xin = i >= p0 && i - p0 < x.length ? x[i - p0] : 0, y = line[w]; lp = y + (lp - y) * damp; line[w] = xin + lp * g; acc[i] += y; if (++w >= d) w = 0; }
  }
  for (const ms of [5.0, 1.7]) {
    const d = Math.round(ms * sr / 1000), line = new Float32Array(d); let w = 0;
    for (let i = 0; i < n; i++) { const v = line[w], y = -0.6 * acc[i] + v; line[w] = acc[i] + 0.6 * y; acc[i] = y; if (++w >= d) w = 0; }
  }
  for (let i = 0; i < n; i++) out[i] = (i < x.length ? x[i] : 0) + acc[i] * wet * 0.25;
  return out;
}
// Karplus-Strong plucked string. o: { bright 0..1 (pick hardness), t60: seconds to die away, soft 0..1 (how dull it gets), seed }
export function ks(f, dur, o = {}, sr = SR) {
  const s = o.soft ?? 0.5, out = buf(dur, sr), N = Math.max(2, sr / f - s), L = Math.ceil(N) + 4, d = new Float32Array(L), r = rng(o.seed || 7), br = o.bright ?? 0.5;   // the loop's low-pass delays by s samples: take them off the string, or high notes go flat
  let prev = 0, m = 0;
  for (let i = 0; i < L; i++) { const w = r() * 2 - 1; prev += (w - prev) * (0.12 + 0.88 * br); d[i] = prev; m += prev; }
  m /= L; for (let i = 0; i < L; i++) d[i] -= m;
  const g = 10 ** (-3 / (f * (o.t60 || 2)));
  let wp = 0, last = 0;
  for (let i = 0; i < out.length; i++) {
    let rp = wp - N; while (rp < 0) rp += L;
    const i0 = Math.floor(rp), fr = rp - i0, y = d[i0 % L] * (1 - fr) + d[(i0 + 1) % L] * fr;
    d[wp] = (y * (1 - s) + last * s) * g; last = y; out[i] = y;
    if (++wp >= L) wp = 0;
  }
  return out;
}
// Struck things: a sum of dying sine partials. parts: [[freq, tau, amp], ...]; f scales every partial.
export function modal(o, sr = SR) {
  const dur = o.dur, out = buf(dur, sr), r = rng(o.seed || 5), f = o.f || 1, a = o.a ?? 0.001;
  for (const [pf, tau, amp = 1] of o.parts) {
    const fr = pf * f; if (fr > sr * 0.46) continue;
    const ph = r() * TAU, w = TAU * fr / sr, n = Math.min(out.length, Math.round(tau * 7 * sr));
    for (let i = 0; i < n; i++) { const t = i / sr; out[i] += amp * Math.sin(w * i + ph) * Math.exp(-t / tau) * (t < a ? t / a : 1); }
  }
  if (o.strike) noise(out, { dur: Math.min(dur, 0.012), amp: o.strike, env: { a: 0.0005, tau: 0.003 }, seed: (o.seed || 5) + 1 }, sr);
  return out;
}
// Air moving: noise through a band-pass that sweeps, under a bell-shaped swell.
export function whoosh(o, sr = SR) {
  const x = buf(o.dur, sr);
  noise(x, { dur: o.dur, seed: o.seed || 11, color: o.color || 'white' }, sr);
  svf(x, 'bpk', o.f, o.q || 1.2, sr);
  if (o.hp) svf(x, 'hp', o.hp, 0.7, sr);
  return bell(x, o.pk ?? 0.5, o.p ?? 1.5);
}
// A body hit: a sine that drops in pitch, with an optional noise click on top.
export function thud(o, sr = SR) {
  const dur = o.dur || Math.min(1.5, (o.tau || 0.1) * 6), x = buf(dur, sr);
  osc(x, { f: [o.f0, o.f1 ?? o.f0 * 0.5, 'x'], dur, env: { a: o.a ?? 0.002, tau: o.tau || 0.1 } }, sr);
  if (o.click) noise(x, { dur: Math.min(dur, 0.03), amp: o.click, env: { a: 0.0005, tau: 0.006 }, seed: o.seed || 2 }, sr);
  return x;
}
// A voice: a buzzing source (saw with jitter and roughness) plus breath, pushed through formant band-passes.
// o: { dur, f (val form or contour), form: [[fc, q, gain], ...], breath, rough, jit, env, seed, sub }
export function vox(o, sr = SR) {
  const dur = o.dur, n = Math.round(dur * sr), src = new Float32Array(n), r = rng(o.seed || 9);
  const breath = o.breath ?? 0.1, rough = o.rough || 0, jit = o.jit ?? 0.01;
  let ph = 0, sph = 0, drift = 0, rgh = 1, rT = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    drift += (r() - 0.5) * jit * 0.2; drift *= 0.995;
    const f = val(o.f, u) * (1 + drift), dp = f / sr;
    if (rough && --rT <= 0) { rT = Math.round(sr / (f * 0.5) * (0.6 + r() * 0.8)); rgh = 1 - rough * r(); }
    let x = (2 * ph - 1 - blep(ph, dp)) * rgh;
    if (o.sub) { sph += dp * 0.5; sph -= Math.floor(sph); x += o.sub * Math.sin(TAU * sph); }
    src[i] = x * (1 - breath) + (r() * 2 - 1) * breath * 1.6;
    ph += dp; ph -= Math.floor(ph);
  }
  const out = new Float32Array(n), tmp = new Float32Array(n);
  for (const [fc, q, g = 1] of o.form) { tmp.set(src); svf(tmp, 'bp', fc, q, sr); for (let i = 0; i < n; i++) out[i] += tmp[i] * g; }
  const e = o.env || { a: 0.02, r: 0.06 };
  for (let i = 0; i < n; i++) out[i] *= envAt(e, i / sr, dur);
  return out;
}
// lay parts into one buffer: layer(dur, [buffer, at seconds, gain], ...)
export function layer(dur, ...parts) { const out = buf(dur); for (const p of parts) if (p) mix(out, p[0], p[1] || 0, p[2] ?? 1); return out; }
// Make a buffer loop without a seam: the last xf seconds are folded over the start.
export function seamless(x, xf, sr = SR) {
  const k = Math.round(xf * sr), n = x.length - k, out = new Float32Array(n);
  out.set(x.subarray(0, n));
  for (let i = 0; i < k; i++) { const u = i / k; out[i] = x[i] * Math.sqrt(u) + x[n + i] * Math.sqrt(1 - u); }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Instruments. Each is rendered once per pitch it is needed at (every `step` semitones; the player bends the
// nearest one) and cached as a sample. sus: the note is held by the player's own envelope, so the sample is a
// long steady tone. drum: one sample, played at any rate. sr: rendered at a lower rate when the tone is dark.
const harm = (out, f, dur, amps, o = {}, sr = SR) => { amps.forEach((a, k) => { const fr = f * (k + 1) * (o.stretch ? 1 + o.stretch * k * k : 1); if (a && fr < sr * 0.45) osc(out, { f: fr, dur, amp: a, vib: o.vib, env: o.env, ph: k * 0.37 }, sr); }); return out; };
const saws = (out, f, dur, cents, o = {}, sr = SR) => { cents.forEach((c, k) => osc(out, { w: o.w || 'saw', f: f * 2 ** (c / 1200), dur, amp: 1 / cents.length, ph: k * 0.31, vib: o.vib }, sr)); return out; };
const sus = (x, a = 0.03, sr = SR) => fade(x, a, 0.05, sr);

export const INSTR = {
  harp: { step: 4, len: 3, make: f => svf(ks(f, 3, { bright: 0.55, t60: 2.2 + 300 / f, soft: 0.5, seed: 3 }), 'lp', Math.min(7000, f * 9)) },
  lute: { step: 4, len: 2, make: f => { const x = ks(f, 2, { bright: 0.85, t60: 1.2 + 200 / f, soft: 0.42, seed: 5 }); noise(x, { dur: 0.008, amp: 0.25, env: { tau: 0.002 }, seed: 8 }); return svf(x, 'hp', 90); } },
  pizz: { step: 4, len: 0.8, make: f => svf(ks(f, 0.8, { bright: 0.4, t60: 0.38 + 60 / f, soft: 0.6, seed: 11 }), 'lp', Math.min(4200, f * 7)) },
  bass: { step: 4, len: 1.6, make: f => { const x = ks(f, 1.6, { bright: 0.3, t60: 1.1, soft: 0.62, seed: 13 }); osc(x, { f, dur: 1.6, amp: 0.5, env: { a: 0.004, tau: 0.45 } }); return svf(x, 'lp', 900); } },
  kalimba: { step: 4, len: 1.4, make: f => { const x = buf(1.4); osc(x, { f, dur: 1.4, fm: [3.01, u => 2.6 * Math.exp(-u * 40)], env: { a: 0.001, tau: 0.38 } }); osc(x, { f: f * 5.4, dur: 0.2, amp: 0.12, env: { tau: 0.03 } }); noise(x, { dur: 0.01, amp: 0.2, env: { tau: 0.002 } }); return x; } },
  marimba: { step: 4, len: 1.2, make: f => { const t = 0.42 * Math.sqrt(220 / f); return modal({ dur: 1.2, f, parts: [[1, t, 1], [3.93, t * 0.22, 0.32], [9.2, t * 0.08, 0.12]], strike: 0.12 }); } },
  musicbox: { step: 3, len: 2, make: f => modal({ dur: 2, f, parts: [[1, 1.1, 1], [2.0, 0.45, 0.14], [5.42, 0.22, 0.3], [8.93, 0.09, 0.12]], strike: 0.2 }) },
  celesta: { step: 3, len: 1.8, make: f => modal({ dur: 1.8, f, parts: [[1, 0.9, 1], [3.0, 0.3, 0.2], [6.27, 0.12, 0.1]], strike: 0.08 }) },
  bell: { step: 4, len: 4, make: f => modal({ dur: 4, f, parts: [[0.5, 3.2, 0.35], [1, 2.6, 1], [1.19, 2.1, 0.55], [1.56, 1.6, 0.3], [2, 1.5, 0.5], [2.51, 1.0, 0.25], [2.66, 0.9, 0.2], [3.01, 0.7, 0.2], [4.1, 0.45, 0.14]], strike: 0.1 }) },
  vibes: { step: 4, len: 3, make: f => trem(modal({ dur: 3, f, parts: [[1, 2.2, 1], [4, 0.5, 0.22], [10, 0.12, 0.07]], strike: 0.06 }), 5.3, 0.3) },
  epiano: { step: 4, len: 2.6, make: f => { const x = buf(2.6); osc(x, { f, dur: 2.6, fm: [1, u => 0.25 + 1.5 * Math.exp(-u * 9)], env: { a: 0.003, tau: 1.1 } }); osc(x, { f, dur: 0.5, fm: [14, u => 0.9 * Math.exp(-u * 30)], amp: 0.3, env: { a: 0.001, tau: 0.07 } }); return trem(x, 4.6, 0.12); } },
  organ: { sus: 1, step: 4, len: 3.2, make: f => { const x = buf(3.2); harm(x, f, 3.2, [1, 0.55, 0.3, 0.2, 0, 0.1], { vib: [6.1, 0.1, 0.1] }); osc(x, { f: f / 2, dur: 3.2, amp: 0.45 }); noise(x, { dur: 0.02, amp: 0.1, env: { tau: 0.005 } }); return sus(x, 0.008); } },
  flute: { sus: 1, step: 4, len: 3.2, make: f => {
    const x = buf(3.2), v = [5.1, 0.16, 0.35];
    harm(x, f, 3.2, [1, 0.34, 0.12, 0.05], { vib: v });
    const b = buf(3.2); noise(b, { dur: 3.2, seed: 21 }); svf(b, 'bp', Math.min(9000, f * 2.2), 1.1); mix(x, b, 0, 0.09);
    const ch = buf(0.08); noise(ch, { dur: 0.08, env: { a: 0.002, tau: 0.02 }, seed: 22 }); svf(ch, 'hp', 1800); mix(x, ch, 0, 0.25);
    return sus(trem(x, 5.1, 0.08), 0.055);
  } },
  ocarina: { sus: 1, step: 4, len: 3, make: f => { const x = buf(3); harm(x, f, 3, [1, 0.09, 0.04], { vib: [4.6, 0.1, 0.4] }); const ch = buf(0.06); noise(ch, { dur: 0.06, env: { tau: 0.015 } }); svf(ch, 'bp', f * 2, 2); mix(x, ch, 0, 0.3); const b = buf(3); noise(b, { dur: 3, seed: 23 }); svf(b, 'bp', f * 1.5, 2); mix(x, b, 0, 0.04); return sus(x, 0.04); } },
  clarinet: { sus: 1, step: 4, len: 3.2, make: f => sus(svf(harm(buf(3.2), f, 3.2, [1, 0.03, 0.42, 0.03, 0.22, 0.02, 0.1, 0, 0.05], { vib: [5, 0.1, 0.5] }), 'lp', Math.min(5000, f * 7)), 0.05) },
  reed: { sus: 1, step: 4, len: 3.2, make: f => { const x = harm(buf(3.2), f, 3.2, [1, 0.6, 0.5, 0.22, 0.2, 0.1, 0.07], { vib: [5.4, 0.32, 0.18] }); const y = new Float32Array(x); svf(y, 'bp', 900, 2.2); mix(x, y, 0, 0.8); const b = buf(3.2); noise(b, { dur: 3.2, seed: 27 }); svf(b, 'bp', 2400, 0.8); mix(x, b, 0, 0.03); return sus(x, 0.07); } },
  horn: { sus: 1, step: 4, len: 3, make: f => sus(svf(saws(buf(3), f, 3, [-4, 3]), 'lp', u => Math.min(3200, f * 2.4) * (u < 0.03 ? 0.35 + 22 * u : 1 - 0.25 * Math.min(1, (u - 0.03) * 3)), 0.9), 0.06) },
  brass: { sus: 1, step: 4, len: 2.2, make: f => sus(svf(saws(buf(2.2), f, 2.2, [-5, 0, 6]), 'lp', u => Math.min(6000, f * 6) * (u < 0.015 ? 0.25 + 50 * u : 1 - 0.45 * Math.min(1, (u - 0.015) * 5)), 1.1), 0.02) },
  tuba: { sus: 1, step: 4, len: 2.6, make: f => { const x = saws(buf(2.6), f, 2.6, [-3, 3]); osc(x, { f, dur: 2.6, amp: 0.6 }); return sus(svf(x, 'lp', u => 180 + 420 * (u < 0.03 ? 33 * u : 1 - 0.4 * Math.min(1, u * 3)), 0.9), 0.05); } },
  strings: { sus: 1, sr: 16000, step: 5, len: 6.5, make: (f, sr) => { const x = saws(buf(6.5, sr), f, 6.5, [-13, -6, 0, 5, 12], {}, sr); osc(x, { w: 'saw', f: f * 2.003, dur: 6.5, amp: 0.12 }, sr); return sus(svf(x, 'lp', Math.min(3200, f * 6), 0.7, sr), 0.04, sr); } },
  choir: { sus: 1, sr: 16000, step: 5, len: 6.5, make: (f, sr) => {
    const s = saws(buf(6.5, sr), f, 6.5, [-9, -3, 4, 10], { vib: [4.7, 0.12, 0] }, sr), nz = buf(6.5, sr); noise(nz, { dur: 6.5, seed: 31 }, sr); mix(s, nz, 0, 0.06, sr);
    const out = buf(6.5, sr), tmp = buf(6.5, sr);
    for (const [fc, q, g] of [[420, 4, 1], [850, 5, 0.6], [2500, 6, 0.22], [700, 4, 0.5], [1150, 5, 0.3]]) { tmp.set(s); svf(tmp, 'bp', fc, q, sr); mix(out, tmp, 0, g, sr); }
    return sus(out, 0.09, sr);
  } },
  glass: { sus: 1, sr: 16000, step: 5, len: 6.5, make: (f, sr) => { const x = buf(6.5, sr); osc(x, { f, dur: 6.5 }, sr); osc(x, { f: f * 1.0022, dur: 6.5, amp: 0.8 }, sr); osc(x, { f: f * 2.001, dur: 6.5, amp: 0.16 }, sr); osc(x, { f: f * 3.004, dur: 6.5, amp: 0.05 }, sr); const b = buf(6.5, sr); noise(b, { dur: 6.5, seed: 33 }, sr); svf(b, 'bp', Math.min(6000, f * 3), 6, sr); mix(x, b, 0, 0.05, sr); return sus(x, 0.12, sr); } },
  warmpad: { sus: 1, sr: 16000, step: 5, len: 6.5, make: (f, sr) => { const x = saws(buf(6.5, sr), f, 6.5, [-8, 0, 9], { w: 'tri' }, sr); saws(x, f, 6.5, [-5, 6], {}, sr); osc(x, { f: f / 2, dur: 6.5, amp: 0.5 }, sr); return sus(svf(x, 'lp', u => 650 + 550 * Math.sin(TAU * 0.9 * u), 1.2, sr), 0.1, sr); } },
  timp: { step: 5, len: 2, make: f => { const x = modal({ dur: 2, f, parts: [[1, 0.9, 1], [1.5, 0.5, 0.5], [1.98, 0.35, 0.3], [2.44, 0.2, 0.2]] }); const t = thud({ f0: f * 1.6, f1: f, tau: 0.05, dur: 0.3 }); mix(x, t, 0, 0.5); const nz = buf(0.1); noise(nz, { dur: 0.1, env: { tau: 0.02 } }); svf(nz, 'lp', 500); mix(x, nz, 0, 0.6); return x; } },
  // ---- drums and one-shots (played at any rate; midi 60 = as rendered)
  kick: { drum: 1, len: 0.5, make: () => thud({ f0: 115, f1: 42, tau: 0.13, dur: 0.5, click: 0.25 }) },
  bdrum: { drum: 1, len: 1.4, make: () => { const x = thud({ f0: 74, f1: 36, tau: 0.42, dur: 1.4 }); const nz = buf(0.3); noise(nz, { dur: 0.3, env: { tau: 0.07 }, color: 'brown' }); svf(nz, 'lp', 260); mix(x, nz, 0, 1.2); return x; } },
  taiko: { drum: 1, len: 1, make: () => { const x = thud({ f0: 160, f1: 64, tau: 0.26, dur: 1 }); const b = buf(0.3); noise(b, { dur: 0.3, env: { tau: 0.06 } }); svf(b, 'bpk', 190, 2); mix(x, b, 0, 0.9); const s = buf(0.05); noise(s, { dur: 0.05, env: { tau: 0.008 } }); svf(s, 'hp', 1800); mix(x, s, 0, 0.5); return x; } },
  frame: { drum: 1, len: 0.7, make: () => { const x = thud({ f0: 175, f1: 96, tau: 0.17, dur: 0.7 }); const b = buf(0.25); noise(b, { dur: 0.25, env: { tau: 0.05 } }); svf(b, 'bpk', 420, 2.2); mix(x, b, 0, 0.7); return x; } },
  tek: { drum: 1, len: 0.3, make: () => { const x = modal({ dur: 0.3, parts: [[520, 0.05, 1], [860, 0.04, 0.6], [1450, 0.02, 0.3]] }); const s = buf(0.04); noise(s, { dur: 0.04, env: { tau: 0.008 } }); svf(s, 'hp', 2200); mix(x, s, 0, 0.6); return x; } },
  shaker: { drum: 1, len: 0.25, make: () => svf(noise(buf(0.25), { dur: 0.25, env: { a: 0.02, tau: 0.045 } }), 'hp', 5200) },
  tamb: { drum: 1, len: 0.35, make: () => { const x = svf(noise(buf(0.35), { dur: 0.35, env: { a: 0.002, tau: 0.05 } }), 'hp', 6000); mix(x, modal({ dur: 0.35, parts: [[5200, 0.09, 0.4], [7100, 0.07, 0.4], [8900, 0.06, 0.3], [11300, 0.05, 0.2]] }), 0, 0.5); return x; } },
  wood: { drum: 1, len: 0.2, make: () => modal({ dur: 0.2, parts: [[1150, 0.03, 1], [2370, 0.016, 0.4], [3900, 0.008, 0.2]], strike: 0.3 }) },
  rim: { drum: 1, len: 0.2, make: () => modal({ dur: 0.2, parts: [[430, 0.03, 1], [1120, 0.02, 0.7], [1800, 0.012, 0.4]], strike: 0.5 }) },
  hat: { drum: 1, len: 0.15, make: () => svf(noise(buf(0.15), { dur: 0.15, env: { a: 0.001, tau: 0.028 } }), 'hp', 7000) },
  brush: { drum: 1, len: 0.4, make: () => { const x = svf(noise(buf(0.4), { dur: 0.4, env: { a: 0.012, tau: 0.08 } }), 'bp', 1900, 0.7); osc(x, { f: 190, dur: 0.15, amp: 0.25, env: { tau: 0.04 } }); return x; } },
  snare: { drum: 1, len: 0.45, make: () => { const x = svf(noise(buf(0.45), { dur: 0.45, env: { a: 0.001, tau: 0.1 } }), 'hp', 1200); osc(x, { f: [200, 160, 'x'], dur: 0.2, amp: 0.7, env: { tau: 0.07 } }); return x; } },
  anvil: { drum: 1, len: 1, make: () => modal({ dur: 1, parts: [[1970, 0.24, 1], [3260, 0.18, 0.7], [4410, 0.12, 0.5], [5830, 0.08, 0.3], [820, 0.05, 0.6]], strike: 0.5 }) },
  clave: { drum: 1, len: 0.2, make: () => modal({ dur: 0.2, parts: [[2400, 0.035, 1], [4900, 0.012, 0.2]], strike: 0.2 }) },
  bongo: { drum: 1, len: 0.35, make: () => thud({ f0: 340, f1: 255, tau: 0.08, dur: 0.35, click: 0.4 }) },
  tri: { drum: 1, len: 1.6, make: () => modal({ dur: 1.6, parts: [[4210, 0.9, 1], [5730, 0.6, 0.6], [8140, 0.4, 0.5], [10900, 0.25, 0.3]], strike: 0.2 }) },
  gong: { drum: 1, len: 5, make: () => { const r = rng(41), parts = []; for (let i = 0; i < 26; i++) parts.push([70 * (1 + i * 0.83 + r() * 0.5), 3.4 / (1 + i * 0.14), 1 / (1 + i * 0.3)]); const x = modal({ dur: 5, parts, a: 0.04 }); const s = modal({ dur: 5, parts: parts.slice(8).map(p => [p[0] * 2.7, p[1] * 0.5, p[2]]), a: 0.5 }); mix(x, s, 0, 0.5); mix(x, thud({ f0: 90, f1: 60, tau: 0.5, dur: 2 }), 0, 1.5); return x; } },
  cym: { drum: 1, len: 3, make: () => svf(gain(noise(buf(3), { dur: 3, seed: 43 }), u => u < 0.55 ? (u / 0.55) ** 2.2 : Math.exp(-(u - 0.55) * 7)), 'hp', 3500) },
};
// One note of one instrument at the pitch it is sampled at. Returns { data, sr }.
export function renderNote(name, midi) {
  const I = INSTR[name]; if (!I) throw new Error('no instrument ' + name);
  const sr = I.sr || SR, x = I.make(I.drum ? 0 : m2f(midi), sr);
  dc(x); norm(x, 0.85); fade(x, 0.0008, Math.min(0.25, I.len * 0.12), sr);
  return { data: x, sr };
}
// which sampled pitch plays a note, and how far to bend it
export function sampleFor(name, midi) {
  const I = INSTR[name]; if (!I || I.drum) return { midi: 60, rate: I ? 2 ** ((midi - 60) / 12) : 1 };
  const m = 36 + Math.round((midi - 36) / I.step) * I.step;
  return { midi: m, rate: 2 ** ((midi - m) / 12) };
}
// A short phrase baked into one buffer (stingers and fanfares in js/audio-sfx.js):
// notes: [[instrument, midi, at seconds, length seconds, gain], ...]
export function phrase(dur, notes, cache = new Map()) {
  const out = buf(dur);
  for (const [name, midi, t0, len = 1, g = 1] of notes) {
    const I = INSTR[name], s = sampleFor(name, midi), key = name + s.midi;
    let smp = cache.get(key); if (!smp) { smp = renderNote(name, s.midi); cache.set(key, smp); }
    const step = s.rate * smp.sr / SR, n0 = Math.round(t0 * SR), n = Math.min(out.length - n0, Math.round(len * SR), Math.floor((smp.data.length - 2) / step));
    const a = I.sus ? Math.round(0.02 * SR) : 0, rel = Math.round(Math.min(len * 0.4, I.sus ? 0.12 : 0.05) * SR);
    for (let i = 0; i < n; i++) {
      const p = i * step, i0 = Math.floor(p), fr = p - i0;
      let e = 1; if (i < a) e = i / a; if (i > n - rel) e *= (n - i) / rel;
      out[n0 + i] += (smp.data[i0] * (1 - fr) + smp.data[i0 + 1] * fr) * g * e;
    }
  }
  return out;
}
