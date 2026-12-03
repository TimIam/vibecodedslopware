// A 16-bit console sound chip in the manner of the Super Famicom's: sampled instruments squeezed through 4-bit BRR,
// Gaussian interpolation (the chip's famous muffle), ADSR that moves in chip steps, a noise channel, and the echo unit
// (a delay line with feedback through an 8-tap FIR) that gave that era of JRPG its wet, wide sound.
// Plain JS with no Web Audio, so the same code renders in a worker in the game and in Node for WAVs and measuring.
// Nothing is sampled from any game: every instrument in sfc-bank.js is built here from partials and noise at first use.

export const SR = 32000;
const BLOCK = 16;                  // the chip's BRR block, and how often envelopes and pitch move
const LOOP = 16384;                // tonal loops: half a second, long enough for ensembles to beat slowly
const TAU = Math.PI * 2;
export const hz = m => 440 * 2 ** ((m - 69) / 12);

export function mulberry(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

// ---- an in-place radix-2 FFT, used backwards to build seamless loops out of partials
export function fft(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inverse ? TAU : -TAU) / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h;
        const br = re[b] * cr - im[b] * ci, bi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - br; im[b] = im[a] - bi;
        re[a] += br; im[a] += bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// ---- BRR: 16 samples to a block, 4 bits each, a shift and one of four predictors. Encoding and decoding again is
// where the grit comes from. The loop's first block always uses filter 0, as real encoders did, so the seam is clean.
const PRED = [
  () => 0,
  (p1) => p1 * 15 / 16,
  (p1, p2) => p1 * 61 / 32 - p2 * 15 / 16,
  (p1, p2) => p1 * 115 / 64 - p2 * 13 / 16,
];
function brr(x, loopStart) {
  const n = x.length, out = new Float32Array(n), tmp = new Float32Array(16), best = new Float32Array(16);
  let p1 = 0, p2 = 0;
  for (let b = 0; b < n; b += 16) {
    const filters = b === 0 || b === loopStart ? 1 : 4;
    let bestErr = Infinity;
    for (let f = 0; f < filters; f++) {
      const pred = PRED[f];
      for (let s = 0; s <= 12; s++) {
        let q1 = p1, q2 = p2, err = 0;
        const half = (1 << s) / 2;
        for (let i = 0; i < 16; i++) {
          const pr = pred(q1, q2), want = x[b + i] * 32767;
          let nib = Math.round((want - pr) / half);
          if (nib > 7) nib = 7; else if (nib < -8) nib = -8;
          let v = pr + Math.floor(nib * half);
          if (v > 32767) v = 32767; else if (v < -32768) v = -32768;
          err += (v - want) * (v - want);
          if (err >= bestErr) break;
          tmp[i] = v; q2 = q1; q1 = v;
        }
        if (err < bestErr) { bestErr = err; best.set(tmp); }
      }
    }
    for (let i = 0; i < 16; i++) out[b + i] = best[i] / 32767;
    p1 = best[15]; p2 = best[14];
  }
  return out;
}

// ---- Gaussian interpolation: four taps, 256 positions, a soft bell that rolls the top end off like the real chip
const GAUSS = (() => {
  const t = new Float32Array(256 * 4), sig = 0.62, h = x => Math.exp(-(x * x) / (2 * sig * sig));
  for (let i = 0; i < 256; i++) {
    const f = i / 256, w = [h(1 + f), h(f), h(1 - f), h(2 - f)], s = w[0] + w[1] + w[2] + w[3];
    for (let k = 0; k < 4; k++) t[i * 4 + k] = w[k] / s;
  }
  return t;
})();

// ---- building samples from a layer recipe (see sfc-bank.js for the recipes)
// tone layers: partials (harmonic or not) with ensemble copies, formants and a roll-off, built per zone so high notes
// never alias: a zone is rooted every octave and serves six semitones either side.
function formantGain(fs, f) {
  if (!fs) return 1;
  let g = 0.1;
  for (const [c, w, k] of fs) g += k / (1 + ((f - c) / w) ** 2);
  return g;
}
function buildTone(L, root, rng) {
  const re = new Float64Array(LOOP), im = new Float64Array(LOOP);
  const target = hz(root), C = Math.max(1, Math.round(target * LOOP / SR)), f0 = C * SR / LOOP;
  const top = Math.min(L.top ?? 9000, 15000 / 2 ** (7 / 12));
  const copies = L.copies || [0];
  const parts = [];
  if (L.harm) for (let n = 1; n * f0 < top; n++) { const a = L.harm(n); if (a) parts.push([n, a]); }
  if (L.ratios) parts.push(...L.ratios);
  for (const [r, a] of parts) {
    for (const c of copies) {
      const f = r * f0 * 2 ** (c / 1200);
      if (f >= top || f < 20) continue;
      const bin = Math.round(f * LOOP / SR);
      if (bin <= 0 || bin >= LOOP / 2) continue;
      const amp = a * formantGain(L.formants, f) / (1 + (f / (L.roll ?? 6000)) ** 2) / Math.sqrt(copies.length);
      const ph = rng() * TAU;
      re[bin] += amp / 2 * Math.cos(ph); im[bin] += amp / 2 * Math.sin(ph);
      re[LOOP - bin] += amp / 2 * Math.cos(ph); im[LOOP - bin] -= amp / 2 * Math.sin(ph);
    }
  }
  fft(re, im, true);
  return { data: Float32Array.from(re), loopStart: 0, f0 };
}
// noise loops: every bin in a band, random phase, so the loop is seamless and pitchable
function buildNoiseLoop(L, root, rng) {
  const re = new Float64Array(LOOP), im = new Float64Array(LOOP);
  const k = 2 ** ((root - 60) / 12), [lo, hi] = L.noise.map(f => f * k);
  for (let bin = 1; bin < LOOP / 2; bin++) {
    const f = bin * SR / LOOP;
    if (f < lo || f > Math.min(hi, 14000)) continue;
    const amp = (0.5 + rng()) * formantGain(L.formants, f), ph = rng() * TAU;
    re[bin] = amp * Math.cos(ph); im[bin] = amp * Math.sin(ph);
    re[LOOP - bin] = re[bin]; im[LOOP - bin] = -im[bin];
  }
  fft(re, im, true);
  return { data: Float32Array.from(re), loopStart: 0, f0: hz(root) };
}
// one-shots: drawn in time by the recipe's own function, at the recipe's root
function buildShot(L, rng) {
  const n = Math.ceil(L.len * SR / 16) * 16, d = new Float32Array(n);
  L.shot(d, rng, SR);
  const loop = L.tailLoop ? n - L.tailLoop * 16 : -1;
  return { data: d, loopStart: loop, f0: hz(L.root ?? 60) };
}
// loops are levelled by loudness so a recipe's gain means the same thing for every timbre; one-shots by their peak
function finish(s, L) {
  let peak = 1e-9, sq = 0;
  for (const v of s.data) { peak = Math.max(peak, Math.abs(v)); sq += v * v; }
  const loud = s.loopStart === 0 ? 0.28 / Math.sqrt(sq / s.data.length + 1e-12) : Infinity;
  const k = Math.min(loud, 0.96 / peak);
  for (let i = 0; i < s.data.length; i++) s.data[i] *= k;
  const d = L.raw ? s.data : brr(s.data, s.loopStart);
  // padded copy: one sample before (the loop's end, or silence) and three after (the loop's start, or silence)
  const len = d.length, P = new Float32Array(len + 4);
  P.set(d, 1);
  if (s.loopStart >= 0) { P[0] = d[len - 1]; for (let i = 0; i < 3; i++) P[len + 1 + i] = d[s.loopStart + i]; }
  return { P, len, loopStart: s.loopStart, f0: s.f0 };
}

export function createBank(recipes, seed = 1) {
  const cache = new Map();
  function zone(name, li, m) {
    const inst = recipes[name];
    if (!inst) throw new Error('no instrument ' + name);
    const L = inst.layers[li];
    const root = L.shot ? 0 : L.noise ? 60 + 12 * Math.round((m - 60) / 12) : 30 + 12 * Math.round((m - 30) / 12);
    const key = name + '/' + li + '/' + root;
    let z = cache.get(key);
    if (!z) {
      const rng = mulberry(hashStr(key) + seed);
      const s = L.shot ? buildShot(L, rng) : L.noise ? buildNoiseLoop(L, root, rng) : buildTone(L, root, rng);
      z = finish(s, L);
      cache.set(key, z);
    }
    return z;
  }
  return { recipes, zone };
}

// ---- envelopes, in seconds: linear attack, exponential decay to a sustain level, an optional slow sustain fall,
// linear release from wherever key-off finds it
const STEP = BLOCK / SR;
function envNext(v) {
  const e = v.env;
  switch (v.st) {
    case 0:
      v.e += e.a > 0 ? STEP / e.a : 1;
      if (v.e >= 1) { v.e = 1; v.st = e.sl >= 1 ? 2 : 1; }
      break;
    case 1:
      v.e = e.sl + (v.e - e.sl) * v.kD;
      if (Math.abs(v.e - e.sl) < 1e-3) { v.e = e.sl; v.st = 2; }
      if (e.sl <= 0 && v.e < 2e-4) v.st = 4;
      break;
    case 2:
      v.e *= v.kS;
      if (v.e < 2e-4) v.st = 4;
      break;
    case 3:
      v.e -= v.rel;
      if (v.e <= 0) { v.e = 0; v.st = 4; }
      break;
  }
}
function bendAt(pts, t) {
  if (!pts) return 0;
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [t1, c1] = pts[i];
    if (t <= t1) { const [t0, c0] = pts[i - 1]; return c0 + (c1 - c0) * (t - t0) / Math.max(1e-6, t1 - t0); }
  }
  return pts[pts.length - 1][1];
}

// ---- the chip: events in, stereo out. Events are { inst, m, t, d, v, pan, o } with times in seconds.
// o may override env pieces (a, d, sl, sr, r), and add vib {depth, rate, delay}, trem {depth, rate}, bend [[t, cents]...],
// echo (send 0..1), noise (Hz, for noise instruments).
// echo = { ms (16 to 240), fb, vol, fir: [8] } like the chip's EDL/EFB/EVOL/FIR registers.
const DEFAULT_FIR = [0.02, 0.06, 0.14, 0.28, 0.28, 0.14, 0.06, 0.02];
export function createRender(bank, events, { seconds, echo = null, seed = 1 } = {}) {
  const total = Math.ceil(seconds * SR / BLOCK) * BLOCK;
  const L = new Float32Array(total), R = new Float32Array(total);
  const evs = events.map(e => ({ ...e, s0: Math.round(e.t * SR) })).filter(e => e.s0 < total).sort((a, b) => a.s0 - b.s0);
  const voices = [];
  const rng = mulberry(seed);
  const eLen = echo ? Math.max(BLOCK, Math.round((echo.ms ?? 160) * SR / 1000)) : 0;
  const ebL = new Float32Array(eLen || 1), ebR = new Float32Array(eLen || 1);
  const hL = new Float32Array(8), hR = new Float32Array(8);
  const fir = echo ? echo.fir || DEFAULT_FIR : DEFAULT_FIR, efb = echo ? echo.fb ?? 0.4 : 0, evol = echo ? echo.vol ?? 0.35 : 0;
  const dL = new Float32Array(BLOCK), dR = new Float32Array(BLOCK), sL = new Float32Array(BLOCK), sR = new Float32Array(BLOCK);
  let ei = 0, s0 = 0, ePos = 0, hp = 0;

  function spawn(e) {
    const inst = bank.recipes[e.inst];
    if (!inst) throw new Error('no instrument ' + e.inst);
    const o = { ...inst.o, ...e.o };
    const vel = Math.max(0, e.v ?? 0.8);
    const pan = Math.max(-1, Math.min(1, (e.pan ?? 0) + (inst.pan ?? 0)));
    const send = o.echo ?? inst.echo ?? 1;
    inst.layers.forEach((Ly, li) => {
      if (Ly.minV && vel < Ly.minV) return;
      const z = Ly.live ? null : bank.zone(e.inst, li, e.m);
      const env = { ...Ly.env, ...(li === 0 || Ly.followEnv ? pick(o, ['a', 'd', 'sl', 'sr', 'r']) : {}) };
      const amp = vel ** 1.5 * (inst.gain ?? 0.5) * (Ly.gain ?? 1);
      const lp = pan + (Ly.pan ?? 0);
      const v = {
        z, Ly, env, st: 0, e: 0, pos: 0, t: 0,
        kD: Math.exp(-STEP / Math.max(1e-4, env.d ?? 0.2)), kS: env.sr && env.sr < Infinity ? Math.exp(-STEP / env.sr) : 1,
        rel: 0, off: e.s0 + Math.max(BLOCK, Math.round((e.d ?? 0.25) * SR)),
        gL: amp * Math.min(1, 1 - lp), gR: amp * Math.min(1, 1 + lp), send,
        step0: !z ? 0 : Ly.fixed ? 1 : hz(e.m + (Ly.tune ?? 0)) / z.f0,
        vib: o.vib === false ? null : o.vib || inst.vib || null, trem: o.trem || null,
        bend: o.bend || Ly.bend || null,
        nRate: Ly.live ? (o.noise ?? Ly.rate ?? hz(e.m) * 8) / SR : 0, nPh: 0, nLfsr: 0x4000 | (rng() * 0x3fff), nV: 1,
      };
      if (env.a <= 0) { v.e = 1; v.st = env.sl >= 1 ? 2 : 1; }
      voices.push(v);
    });
  }
  const pick = (o, ks) => { const r = {}; for (const k of ks) if (o[k] !== undefined) r[k] = o[k]; return r; };

  function voiceBlock(v) {
    // envelope across the block: from where it is now to where it will be, ramped so there's no zipper
    if (v.st < 3 && s0 >= v.off) { v.st = 3; v.rel = v.e * STEP / Math.max(STEP, v.env.r ?? 0.05); }
    const e0 = v.e;
    envNext(v);
    let e1 = v.e;
    if (v.trem) {
      const tr = v.trem, k = 1 - tr.depth * (0.5 + 0.5 * Math.sin(TAU * tr.rate * v.t));
      e1 *= k;
    }
    v.t += STEP;
    const de = (e1 - (v.eLast ?? e0)) / BLOCK;
    let g = v.eLast ?? e0;
    v.eLast = e1;
    if (v.Ly.live) {
      // the noise channel: a 15-bit shift register clocked at the note's rate
      for (let i = 0; i < BLOCK; i++) {
        v.nPh += v.nRate;
        while (v.nPh >= 1) { v.nPh -= 1; const b = (v.nLfsr ^ (v.nLfsr >> 1)) & 1; v.nLfsr = (v.nLfsr >> 1) | (b << 14); v.nV = v.nLfsr & 1 ? 1 : -1; }
        const x = v.nV * g * 0.5; g += de;
        dL[i] += x * v.gL; dR[i] += x * v.gR; sL[i] += x * v.gL * v.send; sR[i] += x * v.gR * v.send;
      }
      return v.st === 4;
    }
    let cents = bendAt(v.bend, v.t);
    if (v.vib) {
      const vb = v.vib, k = Math.max(0, Math.min(1, (v.t - (vb.delay ?? 0.2)) / 0.3));
      if (k > 0) cents += vb.depth * k * Math.sin(TAU * vb.rate * (v.t - (vb.delay ?? 0.2)));
    }
    const step = v.step0 * 2 ** (cents / 1200);
    const { P, len, loopStart } = v.z, loopLen = len - loopStart;
    let pos = v.pos;
    for (let i = 0; i < BLOCK; i++) {
      const ip = pos | 0, gi = ((pos - ip) * 256 | 0) * 4;
      const x = (P[ip] * GAUSS[gi] + P[ip + 1] * GAUSS[gi + 1] + P[ip + 2] * GAUSS[gi + 2] + P[ip + 3] * GAUSS[gi + 3]) * g;
      g += de;
      dL[i] += x * v.gL; dR[i] += x * v.gR; sL[i] += x * v.gL * v.send; sR[i] += x * v.gR * v.send;
      pos += step;
      if (pos >= len) {
        if (loopStart < 0) { v.st = 4; break; }
        pos -= loopLen * Math.ceil((pos - len + 1e-9) / loopLen);
      }
    }
    v.pos = pos;
    return v.st === 4;
  }

  // renders up to n blocks; returns true when done
  function step(n = Infinity) {
    for (let k = 0; k < n && s0 < total; k++, s0 += BLOCK) {
      while (ei < evs.length && evs[ei].s0 < s0 + BLOCK) spawn(evs[ei++]);
      dL.fill(0); dR.fill(0); sL.fill(0); sR.fill(0);
      for (let i = voices.length - 1; i >= 0; i--) if (voiceBlock(voices[i])) voices.splice(i, 1);
      if (eLen) {
        for (let i = 0; i < BLOCK; i++) {
          hL[hp] = ebL[ePos]; hR[hp] = ebR[ePos];
          let fL = 0, fR = 0;
          for (let j = 0; j < 8; j++) { const q = (hp - j) & 7; fL += fir[j] * hL[q]; fR += fir[j] * hR[q]; }
          hp = (hp + 1) & 7;
          L[s0 + i] = dL[i] + fL * evol; R[s0 + i] = dR[i] + fR * evol;
          ebL[ePos] = sL[i] + fL * efb; ebR[ePos] = sR[i] + fR * efb;
          if (++ePos >= eLen) ePos = 0;
        }
      } else { L.set(dL, s0); R.set(dR, s0); }
    }
    return s0 >= total;
  }
  return { step, L, R, get progress() { return s0 / total; } };
}

// one call, start to finish (the worker and Node use this; the page's fallback steps it in slices)
export function renderEvents(bank, events, opts) {
  const r = createRender(bank, events, opts);
  r.step();
  return { L: r.L, R: r.R };
}

// ---- helpers for whoever takes the output: folding a tail over the head of a loop, loudness, clipping, WAV
export function foldTail(ch, loopFrames) {
  const out = new Float32Array(loopFrames);
  out.set(ch.subarray(0, loopFrames));
  for (let i = loopFrames; i < ch.length; i++) out[(i - loopFrames) % loopFrames] += ch[i];
  return out;
}
export function rms(chs) {
  let s = 0, n = 0;
  for (const d of chs) for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; n++; }
  return Math.sqrt(s / Math.max(1, n));
}
const KNEE = 0.82;
export function softClip(x) {
  const a = Math.abs(x);
  if (a <= KNEE) return x;
  const y = KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE));
  return x < 0 ? -y : y;
}
export function wav(chs, rate = SR) {
  const n = chs[0].length, nc = chs.length, buf = new ArrayBuffer(44 + n * nc * 2), dv = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * nc * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, nc, true); dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * nc * 2, true); dv.setUint16(32, nc * 2, true); dv.setUint16(34, 16, true); str(36, 'data');
  dv.setUint32(40, n * nc * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++, o += 2) dv.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(softClip(chs[c][i]) * 32767))), true);
  return new Uint8Array(buf);
}
