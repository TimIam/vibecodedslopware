// The orchestra. Every note is computed: no recordings. Pure maths on Float32Arrays, so it runs in a worker, on the page or in Node.
//   renderNote('pizz', 60, 0) -> { sr, chans: [Float32Array, ...], loop: [startSec, endSec] | null }
// Plucked and struck instruments are sums of dying partials. Blown and bowed ones read a set of single-cycle waves, dark to bright,
// and repeat a stretch that holds a whole number of every wobble in it, so the seam cannot be heard.
const TAU = Math.PI * 2, HI = 48000, LO = 24000;
export const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// step = how many semitones one recording covers. a, r = fade in and out in seconds. ring = never cut short. pan -1..1. send = how much of the room.
export const INST = {
  whistle:  { gain: 0.44, pan: 0.05, send: 0.34, a: 0.02, r: 0.09, step: 3, hold: 1 },
  clarinet: { gain: 0.52, pan: -0.28, send: 0.24, a: 0.015, r: 0.08, step: 3, hold: 1 },
  trumpet:  { gain: 0.50, pan: 0.24, send: 0.26, a: 0.008, r: 0.07, step: 3, hold: 1 },
  horn:     { gain: 0.55, pan: -0.18, send: 0.36, a: 0.02, r: 0.12, step: 3, hold: 1 },
  bones:    { gain: 0.44, pan: 0.30, send: 0.26, a: 0.01, r: 0.08, step: 3, hold: 1 },
  tuba:     { gain: 0.55, pan: 0.10, send: 0.16, a: 0.01, r: 0.08, step: 3, hold: 1 },
  accordion:{ gain: 0.38, pan: -0.32, send: 0.18, a: 0.02, r: 0.07, step: 3, hold: 1 },
  strings:  { gain: 0.40, pan: -0.10, send: 0.34, a: 0.18, r: 0.32, step: 3, hold: 1 },
  trem:     { gain: 0.40, pan: -0.14, send: 0.30, a: 0.08, r: 0.20, step: 3, hold: 1 },
  choir:    { gain: 0.40, pan: 0.0, send: 0.45, a: 0.28, r: 0.5, step: 3, hold: 1 },
  glass:    { gain: 0.30, pan: 0.12, send: 0.5, a: 0.35, r: 0.7, step: 3, hold: 1 },
  spicc:    { gain: 0.61, pan: -0.22, send: 0.24, a: 0, r: 0.1, step: 3, ring: 1 },
  pizz:     { gain: 0.50, pan: -0.16, send: 0.24, a: 0, r: 0.1, step: 3, ring: 1 },
  bass:     { gain: 0.64, pan: 0.0, send: 0.08, a: 0, r: 0.09, step: 3 },
  guitar:   { gain: 0.46, pan: 0.14, send: 0.34, a: 0, r: 0.12, step: 3 },
  celesta:  { gain: 0.50, pan: 0.30, send: 0.34, a: 0, r: 0.3, step: 3, ring: 1 },
  glock:    { gain: 0.38, pan: 0.38, send: 0.36, a: 0, r: 0.3, step: 3, ring: 1 },
  timp:     { gain: 0.83, pan: 0.16, send: 0.30, a: 0, r: 0.3, step: 2, ring: 1 },
  // no pitch: one recording, a few takes
  sleigh:   { gain: 0.82, pan: -0.34, send: 0.2, takes: 4, drum: 1 },
  shaker:   { gain: 0.40, pan: 0.36, send: 0.1, takes: 3, drum: 1 },
  brush:    { gain: 0.99, pan: 0.12, send: 0.14, takes: 3, drum: 1 },
  swish:    { gain: 0.45, pan: 0.05, send: 0.12, takes: 2, drum: 1 },
  snare:    { gain: 1.35, pan: 0.10, send: 0.2, takes: 3, drum: 1 },
  drum:     { gain: 0.98, pan: 0.0, send: 0.2, takes: 2, drum: 1 },
  crash:    { gain: 0.42, pan: 0.2, send: 0.25, takes: 1, drum: 1 },
  swell:    { gain: 0.45, pan: -0.2, send: 0.25, takes: 1, drum: 1 },
  wood:     { gain: 0.75, pan: 0.42, send: 0.22, takes: 2, drum: 1 },
  wood2:    { gain: 0.75, pan: -0.42, send: 0.22, takes: 2, drum: 1 },
  tri:      { gain: 0.40, pan: 0.45, send: 0.3, takes: 1, drum: 1 },
  tick:     { gain: 0.62, pan: 0.18, send: 0.16, takes: 2, drum: 1 },
  tock:     { gain: 0.62, pan: -0.18, send: 0.16, takes: 2, drum: 1 },
  stomp:    { gain: 0.79, pan: -0.05, send: 0.24, takes: 3, drum: 1 },
  creak:    { gain: 0.46, pan: -0.4, send: 0.4, takes: 3, drum: 1 },
  heart:    { gain: 0.70, pan: 0.0, send: 0.1, takes: 2, drum: 1 },
};

/* ---------- tools ---------- */
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const buf = (sec, sr) => new Float32Array(Math.max(8, Math.round(sec * sr)));
// One dying partial, as a two-pole ringer: two multiplies a sample
function ring(b, sr, f, amp, t60, at = 0, phase = 0) {
  if (f > sr * 0.45 || f < 10) return; const w = TAU * f / sr, r = Math.pow(0.001, 1 / (t60 * sr)), c = 2 * Math.cos(w) * r, d = r * r; let i = Math.round(at * sr);
  let y1 = amp * Math.sin(phase - w) / r, y2 = amp * Math.sin(phase - 2 * w) / d; const end = Math.min(b.length, i + Math.ceil(t60 * 1.5 * sr));
  for (; i < end; i++) { const y = c * y1 - d * y2; y2 = y1; y1 = y; b[i] += y; }
}
function filt(b, sr, type, f, q = 0.707) {
  const w = TAU * Math.min(f, sr * 0.45) / sr, s = Math.sin(w), c = Math.cos(w), al = s / (2 * q); let b0, b1, b2; const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -1 - c; } else { b0 = al; b1 = 0; b2 = -al; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < b.length; i++) { const x = b[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y; } return b;
}
const noise = (sec, sr, r) => { const b = buf(sec, sr); for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1; return b; };
const shape = (b, sr, fn) => { for (let i = 0; i < b.length; i++) b[i] *= fn(i / sr); return b; };
const mix = (a, b, g = 1, at = 0, sr = HI) => { const o = Math.round(at * sr), n = Math.min(b.length, a.length - o); for (let i = 0; i < n; i++) a[i + o] += b[i] * g; return a; };
const hit = (a, d) => t => t < a ? t / a : Math.exp(-(t - a) / d);
function peak(chans, to) { let p = 0; for (const c of chans) for (const x of c) p = Math.max(p, Math.abs(x)); if (p) for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= to / p; return chans; }
function level(chans, to, from = 0, len = Infinity) { let s = 0, n = 0; for (const c of chans) for (let i = from; i < Math.min(c.length, from + len); i++) { s += c[i] * c[i]; n++; } const g = to / Math.sqrt(s / n || 1); for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= g; return chans; }
const tail = (b, sr, sec = 0.03) => { const n = Math.min(b.length, Math.round(sec * sr)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; };
const drive = (b, k) => { const n = Math.tanh(k); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k) / n; return b; };
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  const C = new Float64Array(n / 2), S = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { C[i] = Math.cos(TAU * i / n); S[i] = Math.sin(TAU * i / n); }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1, st = n / L; for (let i = 0; i < n; i += L) for (let k = 0; k < h; k++) { const c = C[k * st], s = S[k * st], x = re[i + k + h] * c - im[i + k + h] * s, y = re[i + k + h] * s + im[i + k + h] * c; re[i + k + h] = re[i + k] - x; im[i + k + h] = im[i + k] - y; re[i + k] += x; im[i + k] += y; } }
}
const bell = (f, c, w) => { const x = (f - c) / w; return Math.exp(-x * x); };

/* ---------- blown and bowed: waves that change colour, then a loop ---------- */
const TN = 2048;
function table(f, sr, spec) {      // one cycle with harmonics spec(n, hz)
  const re = new Float64Array(TN), im = new Float64Array(TN); for (let n = 1; n < TN / 2 && n * f < sr * 0.42; n++) { const a = spec(n, n * f), p = n * n * 0.37; re[n] = a * Math.sin(p); im[n] = -a * Math.cos(p); }
  fft(re, im); const t = new Float32Array(TN + 1); let s = 0; for (let i = 0; i < TN; i++) { t[i] = re[i]; s += re[i] * re[i]; } s = Math.sqrt(s / TN) || 1; for (let i = 0; i < TN; i++) t[i] /= s; t[TN] = t[0]; return t;
}
// o: f, specs [dark..bright], bright(t) 0..1, amp(t), voices [{ cents, at, g }], vib { hz, cents, from }, scoop (semitones below, sec), air { g, lo, hi }, A, L, sec (no loop when set)
function blow(o, sr, r) {
  const { f, A = 0.4 } = o, k = Math.round((o.L || 1) * f), L = o.sec ? 0 : Math.round(k * sr / f), n = o.sec ? Math.round(o.sec * sr) : Math.round(A * sr) + L, b = new Float32Array(n), T = o.specs.map(s => table(f, sr, s)), N = T.length - 1;
  for (const v of o.voices || [{ cents: 0, at: 0, g: 1 }]) {
    const cyc = o.sec ? f * Math.pow(2, v.cents / 1200) * 1 : Math.round(k * Math.pow(2, v.cents / 1200)) * sr / L, vh = o.vib ? (o.sec ? o.vib.hz : Math.max(1, Math.round(o.vib.hz * L / sr)) * sr / L) : 0, dv = o.vib ? f * (Math.pow(2, o.vib.cents / 1200) - 1) / (TAU * vh) : 0, p0 = v.p ?? r(), v0 = r() * TAU, sc = o.scoop ? f * (1 - Math.pow(2, -o.scoop[0] / 12)) * o.scoop[1] : 0, delay = v.at || 0;
    for (let i = Math.round(delay * sr); i < n; i++) {
      const t = i / sr, u = t - delay, a = o.amp(u); if (a <= 0) continue; let ph = p0 + cyc * t + 64; if (sc) ph += sc * Math.exp(-u / o.scoop[1]);
      if (dv) { const w = Math.min(1, Math.max(0, (t - (o.vib.from || 0)) / 0.22)); if (w) ph += dv * w * Math.sin(TAU * vh * t + (v.vp ?? v0)); }
      const x = (ph - Math.floor(ph)) * TN, j = x | 0, q = x - j, c = Math.min(0.9999, Math.max(0, o.bright(u))) * N, m = c | 0, z = c - m, t0 = T[m], t1 = T[m + 1] || t0;
      b[i] += a * v.g * ((t0[j] + (t0[j + 1] - t0[j]) * q) * (1 - z) + (t1[j] + (t1[j + 1] - t1[j]) * q) * z);
    }
  }
  if (o.air) {     // breath, itself a loop: noise made as a spectrum
    const M = o.sec ? n : L, P = 1 << Math.ceil(Math.log2(M)), re = new Float64Array(P), im = new Float64Array(P); for (let i = 1; i < P / 2; i++) { const F = i * sr / P, g = o.air.fn(F); if (g > 0.001) { const p = r() * TAU; re[i] = g * Math.cos(p); im[i] = g * Math.sin(p); } } fft(re, im);
    let s = 0; for (let i = 0; i < P; i++) s += re[i] * re[i]; s = o.air.g / Math.sqrt(s / P || 1);
    const X = Math.min(P - M, 2048), at = i => { let y = re[i]; if (X > 0 && i > M - X) { const w = (i - (M - X)) / X; y = re[i] * Math.sqrt(1 - w) + (re[(i - M + P) % P]) * Math.sqrt(w); } return y; };       // blend the end into what comes before the start
    for (let i = 0; i < n; i++) { const t = i / sr; b[i] += s * at(o.sec ? i : (i - (n - L) + L * 4) % L) * o.amp(t) * (1 + (o.air.puff || 0) * Math.exp(-t / 0.03)); }
  }
  return { sr, chans: [b], loop: L ? [(n - L) / sr, n / sr] : null };
}
const swellTo = (a, s, d) => t => t < 0 ? 0 : t < a ? Math.sin(t / a * Math.PI / 2) : s + (1 - s) * Math.exp(-(t - a) / d);
const many = (n, cents, spread, r) => Array.from({ length: n }, (_, i) => ({ cents: n > 1 ? (i / (n - 1) * 2 - 1) * cents : 0, at: i ? r() * spread : 0, g: 1 / Math.sqrt(n) }));

/* ---------- pads: a crowd of players, as one spectrum with loose phases ---------- */
function crowd(f, sr, spec, o, r) {
  const P = 65536, out = []; for (let ch = 0; ch < 2; ch++) {
    const re = new Float64Array(P), im = new Float64Array(P);
    for (let n = 1; n * f < sr * 0.44; n++) { const F = n * f, a = spec(n, F); if (a < 1e-4) continue; const w = Math.max(1.2, F * (Math.pow(2, o.cents / 1200) - 1) * (1 + n * 0.02)) * P / sr, c = F * P / sr; for (let i = Math.max(1, Math.floor(c - w * 3)); i <= c + w * 3; i++) { const x = (i - c) / w, g = a * Math.exp(-x * x) / Math.sqrt(w), p = r() * TAU; re[i] += g * Math.cos(p); im[i] += g * Math.sin(p); } }
    if (o.air) for (let i = 1; i < P / 2; i++) { const g = o.air(i * sr / P); if (g > 1e-5) { const p = r() * TAU; re[i] += g * Math.cos(p); im[i] += g * Math.sin(p); } }
    fft(re, im); out.push(Float32Array.from(re));
  }
  if (o.trem) { const L = P / sr, k = Math.round(o.trem * L), wob = Array.from({ length: k }, () => 0.75 + 0.5 * r()); for (const c of out) for (let i = 0; i < P; i++) { const x = i / P * k, j = x | 0, q = x - j; c[i] *= 0.28 + 0.9 * wob[j] * Math.pow(Math.sin(Math.PI * q), 0.8); } }
  level(out, 0.16); return { sr, chans: out, loop: [0, P / sr] };
}

/* ---------- the players ---------- */
// How hard each partial of a plucked string starts and how long it lives
function pluck(b, sr, f, r, { n, at, bright, t60, damp, stiff = 0.0002, delay = 0, g = 1, body }) {
  for (let i = 1; i <= n; i++) { const F = i * f * Math.sqrt(1 + stiff * i * i); if (F > sr * 0.43) break; const a = g * Math.abs(Math.sin(Math.PI * i * at)) / Math.pow(i, 0.7) * Math.exp(-F / bright) * (body ? body(F) : 1); ring(b, sr, F, a, t60 / (1 + damp * (i - 1)), delay, r() * 0.6); }
}
const woodBody = F => 0.55 + 0.9 * bell(F, 270, 90) + 0.7 * bell(F, 520, 160) + 0.5 * bell(F, 1100, 400);
const brassSpec = (fc, form, tilt = 0.35) => (n, F) => Math.pow(n, -tilt) * Math.exp(-F / fc) * (form ? form(F) : 1);
const VOWEL = { ah: [[620, 110, 1], [1080, 130, 0.5], [2500, 260, 0.16]], oo: [[330, 90, 1], [760, 120, 0.28], [2350, 260, 0.05]] };
const vowel = (F, v) => { let s = 0.03; for (const [c, w, g] of VOWEL[v]) s += g / (1 + Math.pow((F - c) / w, 2)); return s; };

const PLAY = {
  pizz(m, r) {
    const f = hz(m), sr = HI, b = buf(Math.min(1.5, 0.75 + 130 / f), sr); for (let v = 0; v < 3; v++) pluck(b, sr, f * Math.pow(2, (v - 1) * 5 / 1200), r, { n: 26, at: 0.19 + r() * 0.05, bright: 2100 + f, t60: 0.5 + 95 / f, damp: 0.22, delay: v * 0.0035 + r() * 0.003, g: v === 1 ? 1 : 0.6, body: woodBody });
    ring(b, sr, 185, 0.16, 0.09); mix(b, shape(filt(noise(0.03, sr, r), sr, 'bp', 1800, 0.8), sr, hit(0.0005, 0.006)), 0.35); return { sr, chans: peak([tail(b, sr, 0.1)], 0.6) };
  },
  bass(m, r) {
    const f = hz(m), sr = LO, b = buf(2.1, sr); pluck(b, sr, f, r, { n: 30, at: 0.17, bright: 850, t60: 2.4, damp: 0.26, stiff: 0.00012, body: F => 0.6 + 0.8 * bell(F, 105, 40) + 0.4 * bell(F, 220, 80) + 0.35 * bell(F, 700, 260) });
    ring(b, sr, 72, 0.3, 0.12); mix(b, shape(filt(noise(0.05, sr, r), sr, 'bp', 900, 0.7), sr, hit(0.001, 0.011)), 0.5, 0, sr); for (let i = 0; i < 40; i++) b[i] *= i / 40; return { sr, chans: peak([tail(drive(peak([b], 1)[0], 1.1), sr, 0.2)], 0.6) };
  },
  guitar(m, r) {      // a hollow box through a small hot amp with its tremolo on
    const f = hz(m), sr = HI, b = buf(2.0, sr); pluck(b, sr, f, r, { n: 40, at: 0.11, bright: 3400, t60: 2.6, damp: 0.13, stiff: 0.00006, body: F => 0.6 + 0.7 * bell(F, 2300, 900) }); pluck(b, sr, f * 1.0018, r, { n: 12, at: 0.2, bright: 1500, t60: 2.2, damp: 0.2, g: 0.4 });
    mix(b, shape(filt(noise(0.02, sr, r), sr, 'hp', 2500), sr, hit(0.0004, 0.003)), 0.25); drive(peak([b], 1)[0], 1.5); shape(b, sr, t => 0.86 + 0.14 * Math.cos(TAU * 6.1 * t)); return { sr, chans: peak([tail(b, sr, 0.25)], 0.55) };
  },
  celesta(m, r) {
    const f = hz(m), sr = HI, d = Math.pow(523 / f, 0.45), b = buf(Math.min(2.4, 1.9 * d), sr); for (const [k, a, t] of [[1, 1, 2.3], [2.003, 0.10, 1.2], [3.01, 0.05, 0.6], [4.02, 0.17, 0.55], [6.9, 0.05, 0.18], [10.3, 0.03, 0.09]]) { ring(b, sr, f * k, a, t * d, 0, 0.2); ring(b, sr, f * k * 1.0009, a * 0.35, t * d * 0.9, 0, 1); }
    ring(b, sr, 340, 0.12, 0.05); mix(b, shape(filt(noise(0.02, sr, r), sr, 'bp', 3200, 1), sr, hit(0.0003, 0.003)), 0.2); return { sr, chans: peak([tail(b, sr, 0.3)], 0.5) };
  },
  glock(m, r) {
    const f = hz(m), sr = HI, b = buf(2.2, sr); for (const [k, a, t] of [[1, 1, 2.6], [2.756, 0.32, 1.1], [5.404, 0.18, 0.5], [8.93, 0.08, 0.2]]) ring(b, sr, f * k, a, t, 0, 0.3); mix(b, shape(filt(noise(0.012, sr, r), sr, 'hp', 5000), sr, hit(0.0002, 0.002)), 0.25); return { sr, chans: peak([tail(b, sr, 0.4)], 0.45) };
  },
  timp(m, r) {
    const f = hz(m), sr = LO, b = buf(2.0, sr); for (const [k, a, t] of [[1, 1, 2.2], [1.504, 0.62, 1.7], [1.742, 0.2, 0.5], [2.0, 0.36, 1.3], [2.44, 0.18, 0.9], [2.9, 0.1, 0.7], [0.82, 0.3, 0.16]]) ring(b, sr, f * k, a, t, 0, 0.2 + r()); mix(b, shape(filt(noise(0.09, sr, r), sr, 'lp', 1100), sr, hit(0.001, 0.02)), 1.0, 0, sr); return { sr, chans: peak([tail(b, sr, 0.4)], 0.6) };
  },
  spicc(m, r) {
    const f = hz(m), sr = HI, body = F => (0.5 + 0.7 * bell(F, 290, 110) + 0.6 * bell(F, 560, 200) + 0.7 * bell(F, 1300, 500) + 0.5 * bell(F, 2700, 800)) * Math.exp(-F / 5200), o = blow({ f, sec: 0.42, voices: many(4, 9, 0.012, r), specs: [(n, F) => Math.pow(n, -1.5) * body(F), (n, F) => body(F) / n], bright: hit(0.01, 0.09), amp: t => t < 0 ? 0 : t < 0.012 ? t / 0.012 : Math.exp(-(t - 0.012) / 0.075) * (t > 0.36 ? Math.max(0, (0.42 - t) / 0.06) : 1), air: { g: 0.12, fn: F => bell(F, 2600, 1500), puff: 3 } }, sr, r); peak(o.chans, 0.6); return o;
  },
  whistle(m, r) { const f = hz(m), o = blow({ f, L: 1.2, A: 0.5, specs: [n => [0, 1, 0.045, 0.012][n] || 0, n => [0, 1, 0.09, 0.03, 0.008][n] || 0], bright: () => 0.5, amp: swellTo(0.045, 0.92, 0.2), vib: { hz: 5.4, cents: 17, from: 0.16 }, scoop: [0.9, 0.028], voices: [{ cents: 0, g: 1 }], air: { g: 0.10, fn: F => bell(F, f, f * 0.16) + 0.12 * bell(F, f * 2.6, f), puff: 3 } }, HI, r); level(o.chans, 0.16); return o; },
  clarinet(m, r) { const f = hz(m), s = fc => (n, F) => (n % 2 ? 1 : 0.10 + 0.5 * Math.min(1, F / 3500)) * Math.pow(n, -0.75) * Math.exp(-F / fc); const o = blow({ f, L: 1.2, A: 0.35, specs: [s(700), s(1500), s(2600)], bright: t => 0.62 * (1 - Math.exp(-Math.max(0, t) / 0.03)) + 0.25 * Math.exp(-Math.max(0, t) / 0.1), amp: swellTo(0.03, 0.86, 0.15), vib: { hz: 4.8, cents: 5, from: 0.2 }, voices: [{ cents: 0, g: 1 }], air: { g: 0.012, fn: F => bell(F, 2400, 1600), puff: 2 } }, HI, r); level(o.chans, 0.15); return o; },
  // A harmon-ish mute: thin at the bottom, a buzz at two to three thousand
  trumpet(m, r) { const f = hz(m), mute = F => 0.25 + 1.5 * bell(F, 1650, 520) + 1.2 * bell(F, 2900, 700) + 0.35 * bell(F, 5200, 1500) + 0.35 * bell(F, 560, 260); const o = blow({ f, L: 1.2, A: 0.4, specs: [brassSpec(700, mute, 0.2), brassSpec(1500, mute, 0.2), brassSpec(3000, mute, 0.15), brassSpec(4600, mute, 0.1)], bright: t => t < 0 ? 0 : 0.62 * (1 - Math.exp(-t / 0.018)) + 0.32 * Math.exp(-Math.pow((t - 0.035) / 0.035, 2)), amp: swellTo(0.018, 0.78, 0.13), vib: { hz: 5.3, cents: 13, from: 0.2 }, scoop: [0.5, 0.014], voices: [{ cents: -2.5, g: 0.75 }, { cents: 3.5, at: 0.006, g: 0.6 }], air: { g: 0.02, fn: F => bell(F, 3000, 1800), puff: 3 } }, HI, r); level(o.chans, 0.14); return o; },
  horn(m, r) { const f = hz(m), b = F => 0.5 + bell(F, 420, 260) + 0.25 * bell(F, 1200, 500); const o = blow({ f, L: 1.6, A: 0.4, specs: [brassSpec(320, b), brassSpec(650, b), brassSpec(1250, b), brassSpec(2100, b)], bright: t => t < 0 ? 0 : 0.5 * (1 - Math.exp(-t / 0.05)) + 0.25 * Math.exp(-Math.pow((t - 0.08) / 0.06, 2)), amp: swellTo(0.05, 0.85, 0.25), vib: { hz: 4.6, cents: 6, from: 0.25 }, scoop: [0.6, 0.02], voices: many(3, 6, 0.012, r) }, HI, r); level(o.chans, 0.16); return o; },
  bones(m, r) { const f = hz(m), b = F => 0.6 + 0.7 * bell(F, 520, 300) + 0.5 * bell(F, 1400, 600); const o = blow({ f, L: 1.6, A: 0.4, specs: [brassSpec(380, b), brassSpec(900, b), brassSpec(1900, b), brassSpec(3400, b)], bright: t => t < 0 ? 0 : 0.5 * (1 - Math.exp(-t / 0.022)) + 0.42 * Math.exp(-Math.pow((t - 0.045) / 0.05, 2)), amp: swellTo(0.022, 0.74, 0.16), scoop: [0.7, 0.016], voices: many(3, 7, 0.01, r), air: { g: 0.01, fn: F => bell(F, 1500, 900), puff: 3 } }, HI, r); level(o.chans, 0.16); return o; },
  tuba(m, r) { const f = hz(m), b = F => 0.7 + 0.8 * bell(F, 230, 130); const o = blow({ f, L: 1.3, A: 0.4, specs: [brassSpec(170, b, 0.2), brassSpec(340, b, 0.2), brassSpec(700, b, 0.25), brassSpec(1200, b, 0.3)], bright: t => t < 0 ? 0 : 0.45 * (1 - Math.exp(-t / 0.03)) + 0.4 * Math.exp(-Math.pow((t - 0.05) / 0.05, 2)), amp: swellTo(0.028, 0.72, 0.2), scoop: [0.8, 0.018], voices: [{ cents: 0, g: 1 }], air: { g: 0.02, fn: F => bell(F, 700, 500), puff: 4 } }, LO, r); level(o.chans, 0.17); return o; },
  accordion(m, r) { const f = hz(m), b = F => (0.6 + 0.8 * bell(F, 900, 500) + 0.5 * bell(F, 2300, 700)) * Math.exp(-F / 4200), reed = (n, F) => Math.pow(n, -0.75) * (n % 3 ? 1 : 0.7) * b(F); const o = blow({ f, L: 1.5, A: 0.3, specs: [(n, F) => reed(n, F) * Math.exp(-F / 1500), reed], bright: t => 0.35 + 0.45 * Math.min(1, Math.max(0, t) / 0.09), amp: swellTo(0.05, 0.9, 0.2), voices: [{ cents: -9, g: 0.55 }, { cents: 0, g: 0.75 }, { cents: 10, g: 0.55 }], air: { g: 0.012, fn: F => bell(F, 1800, 1500), puff: 3 } }, HI, r); level(o.chans, 0.14); return o; },
  strings: (m, r) => crowd(hz(m), LO, (n, F) => Math.pow(n, -1.05) * (0.5 + 0.6 * bell(F, 450, 220) + 0.6 * bell(F, 1200, 500) + 0.4 * bell(F, 2800, 900)) * Math.exp(-F / 4500), { cents: 13 }, r),
  trem: (m, r) => crowd(hz(m), LO, (n, F) => Math.pow(n, -0.95) * (0.4 + 0.6 * bell(F, 450, 220) + 0.7 * bell(F, 1400, 600) + 0.5 * bell(F, 3000, 1000)) * Math.exp(-F / 5000), { cents: 14, trem: 13.2, air: F => 0.0012 * bell(F, 3000, 1800) }, r),
  choir: (m, r) => crowd(hz(m), LO, (n, F) => Math.pow(n, -0.85) * vowel(F, m < 55 ? 'oo' : 'ah') * Math.exp(-F / 3800), { cents: 17, air: F => 0.0010 * bell(F, 2600, 1700) }, r),
  glass: (m, r) => crowd(hz(m), LO, (n, F) => [0, 1, 0.22, 0.10, 0.05, 0.02][n] || 0, { cents: 7, air: F => 0.0003 * bell(F, 5000, 3000) }, r),

  sleigh(_, r, v) { const sr = HI, b = buf(0.5, sr); for (let g = 0; g < 5; g++) { const at = g ? g * 0.011 + r() * 0.012 : 0, w = g ? 0.6 * Math.exp(-g * 0.35) : 1; for (let i = 0; i < 16; i++) ring(b, sr, 3100 * Math.pow(3.9, r()), w * (0.3 + r()) * 0.1, 0.10 + r() * 0.34, at, r() * 6); } mix(b, shape(filt(noise(0.1, sr, r), sr, 'hp', 6500), sr, hit(0.001, 0.02)), 0.12); return { sr, chans: peak([tail(b, sr)], 0.5) }; },
  shaker(_, r) { const sr = HI, b = shape(filt(filt(noise(0.12, sr, r), sr, 'hp', 4500), sr, 'bp', 7500, 0.7), sr, t => t < 0.018 ? t / 0.018 : Math.exp(-(t - 0.018) / 0.022)); return { sr, chans: peak([tail(b, sr)], 0.5) }; },
  brush(_, r) { const sr = HI, b = shape(filt(filt(noise(0.28, sr, r), sr, 'hp', 900), sr, 'lp', 7500), sr, t => (t < 0.002 ? t / 0.002 : 1) * (0.8 * Math.exp(-t / 0.018) + 0.3 * Math.exp(-t / 0.06))); ring(b, sr, 210, 0.22, 0.12); ring(b, sr, 335, 0.12, 0.08); return { sr, chans: peak([tail(b, sr)], 0.5) }; },
  swish(_, r) { const sr = HI, D = 0.42, b = shape(filt(filt(noise(D, sr, r), sr, 'hp', 1500), sr, 'lp', 6500), sr, t => Math.pow(Math.sin(Math.PI * Math.min(1, t / D)), 1.6) * (0.8 + 0.2 * Math.sin(t * 190 + r() * 0.4))); return { sr, chans: peak([b], 0.4) }; },
  snare(_, r) { const sr = HI, b = shape(filt(filt(noise(0.3, sr, r), sr, 'hp', 1400), sr, 'lp', 9000), sr, t => (t < 0.001 ? t / 0.001 : 1) * (0.7 * Math.exp(-t / 0.028) + 0.4 * Math.exp(-t / 0.075))); ring(b, sr, 192, 0.6, 0.16); ring(b, sr, 288, 0.35, 0.12); ring(b, sr, 430, 0.16, 0.07); return { sr, chans: peak([tail(b, sr)], 0.6) }; },
  drum(_, r) { const sr = LO, b = buf(0.9, sr); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / sr; p += (46 + 38 * Math.exp(-t / 0.035)) / sr; b[i] = Math.sin(TAU * p) * Math.exp(-t / 0.2) * Math.min(1, t / 0.002); } ring(b, sr, 97, 0.25, 0.35); ring(b, sr, 143, 0.14, 0.22); mix(b, shape(filt(noise(0.06, sr, r), sr, 'lp', 1600), sr, hit(0.001, 0.012)), 0.7, 0, sr); return { sr, chans: peak([tail(b, sr, 0.1)], 0.7) }; },
  crash(_, r) { const sr = HI, out = []; for (let c = 0; c < 2; c++) { const b = filt(noise(2.4, sr, r), sr, 'hp', 3200); shape(b, sr, t => Math.min(1, t / 0.003) * (0.6 * Math.exp(-t / 0.09) + 0.5 * Math.exp(-t / 0.62))); for (let i = 0; i < 40; i++) ring(b, sr, 420 * Math.pow(22, r()), 0.05 * (0.3 + r()), 0.7 + r() * 1.6, 0, r() * 6); out.push(tail(b, sr, 0.6)); } return { sr, chans: peak(out, 0.5) }; },
  swell(_, r) { const sr = HI, out = [], D = 1.6; for (let c = 0; c < 2; c++) { const b = filt(noise(D + 0.5, sr, r), sr, 'hp', 2600); for (let i = 0; i < b.length; i++) b[i] *= 0.6; const s = buf(D + 0.5, sr); for (let i = 0; i < 24; i++) { const f = 400 * Math.pow(20, r()), p = r() * 6; for (let j = 0; j < s.length; j++) s[j] += 0.05 * Math.sin(TAU * f * j / sr + p); } mix(b, s); shape(b, sr, t => t < D ? Math.pow(t / D, 2.6) : Math.exp(-(t - D) / 0.09)); out.push(tail(b, sr, 0.1)); } return { sr, chans: peak(out, 0.5) }; },
  wood(_, r) { const sr = HI, b = buf(0.2, sr); ring(b, sr, 1180, 1, 0.09); ring(b, sr, 1790, 0.5, 0.06); ring(b, sr, 3100, 0.25, 0.03); mix(b, shape(noise(0.01, sr, r), sr, hit(0.0003, 0.0015)), 0.4); return { sr, chans: peak([tail(b, sr)], 0.5) }; },
  wood2(_, r) { const sr = HI, b = buf(0.22, sr); ring(b, sr, 830, 1, 0.1); ring(b, sr, 1310, 0.45, 0.07); ring(b, sr, 2400, 0.2, 0.03); mix(b, shape(noise(0.01, sr, r), sr, hit(0.0003, 0.0015)), 0.35); return { sr, chans: peak([tail(b, sr)], 0.5) }; },
  tri(_, r) { const sr = HI, b = buf(1.6, sr); for (const [f, a, t] of [[1630, 0.25, 1.4], [4060, 1, 1.9], [5230, 0.6, 1.5], [6870, 0.7, 1.2], [9310, 0.5, 0.9], [11800, 0.3, 0.6]]) ring(b, sr, f, a, t, 0, r() * 6); return { sr, chans: peak([tail(b, sr, 0.3)], 0.4) }; },
  tick(_, r) { const sr = HI, b = buf(0.09, sr); ring(b, sr, 2650, 1, 0.035); ring(b, sr, 4300, 0.6, 0.02); ring(b, sr, 960, 0.4, 0.04); mix(b, shape(noise(0.006, sr, r), sr, hit(0.0002, 0.001)), 0.6); return { sr, chans: peak([tail(b, sr, 0.02)], 0.5) }; },
  tock(_, r) { const sr = HI, b = buf(0.1, sr); ring(b, sr, 1950, 1, 0.04); ring(b, sr, 3250, 0.5, 0.02); ring(b, sr, 720, 0.5, 0.05); mix(b, shape(noise(0.006, sr, r), sr, hit(0.0002, 0.001)), 0.5); return { sr, chans: peak([tail(b, sr, 0.02)], 0.5) }; },
  stomp(_, r) { const sr = LO, b = buf(0.6, sr); for (let k = 0; k < 4; k++) { const at = k ? 0.004 + r() * 0.022 : 0, g = k ? 0.4 : 1; for (const [f, a, t] of [[82, 1, 0.26], [131, 0.6, 0.18], [214, 0.4, 0.11], [385, 0.25, 0.07], [620, 0.15, 0.04]]) ring(b, sr, f * (0.94 + r() * 0.12), a * g, t, at, 0); mix(b, shape(filt(noise(0.04, sr, r), sr, 'lp', 1700), sr, hit(0.0008, 0.008)), 0.5 * g, at, sr); } return { sr, chans: peak([tail(b, sr)], 0.65) }; },
  creak(_, r, v) { const sr = HI, D = 0.9 + r() * 0.5, b = buf(D + 0.3, sr); let t = 0.02; const hi = 38 + r() * 22; while (t < D) { const u = t / D, rate = hi * (0.35 + Math.sin(Math.PI * u) * (0.8 + 0.3 * Math.sin(u * 9 + v))), g = Math.sin(Math.PI * u) * (0.5 + r() * 0.5); for (const [f, a] of [[430, 1], [760, 0.7], [1240, 0.6], [1980, 0.25]]) ring(b, sr, f * (0.98 + 0.05 * u), a * g * 0.3, 0.025, t, r()); t += 1 / Math.max(8, rate) * (0.85 + r() * 0.3); } return { sr, chans: peak([tail(b, sr)], 0.4) }; },
  heart(_, r, v) { const sr = LO, b = buf(0.45, sr); let p = 0; const lo = v ? 50 : 42; for (let i = 0; i < b.length; i++) { const t = i / sr; p += (lo + 34 * Math.exp(-t / 0.03)) / sr; b[i] = Math.sin(TAU * p) * Math.min(1, t / 0.006) * Math.exp(-t / 0.085); } ring(b, sr, 112, 0.25, 0.14); return { sr, chans: peak([tail(b, sr, 0.08)], 0.7) }; },
};

export function renderNote(inst, midi, take = 0) {
  const p = PLAY[inst]; if (!p) throw new Error('no instrument ' + inst); let seed = 2166136261; for (const c of inst + midi + '/' + take) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const o = p(midi, rng(seed), take); return { sr: o.sr, chans: o.chans, loop: o.loop || null };
}
// The room everybody sits in
export function renderRoom(sec = 1.9) {
  const sr = HI, out = []; for (let c = 0; c < 2; c++) { const r = rng(77 + c * 13), b = buf(sec, sr); let lp = 0, dc = 0; for (let i = 0; i < b.length; i++) { const t = i / sr; if (t < 0.012) continue; const x = r() * 2 - 1, k = 0.12 + 0.5 * Math.exp(-t / 0.35); lp += (x - lp) * k; dc += (lp - dc) * 0.02; b[i] = (lp - dc) * Math.exp(-t * 6.9 / sec) * Math.min(1, (t - 0.012) / 0.03 + 0.25); } for (let k = 0; k < 9; k++) b[Math.round((0.013 + r() * 0.06) * sr)] += (r() < 0.5 ? -1 : 1) * 0.5 * (1 - k / 12); out.push(tail(b, sr, 0.2)); }
  let e = 0; for (const c of out) for (const x of c) e += x * x; const g = 1 / Math.sqrt(e / 2); for (const c of out) for (let i = 0; i < c.length; i++) c[i] *= g; return { sr, chans: out, loop: null };
}
