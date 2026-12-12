const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (n) => {
  const m = n.match(/^([A-G]#?)(\d)$/);
  return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12);
};
const bars = (s) => s.trim().split(/\s+/);

const SONGS = {
  title: {
    bpm: 148,
    lead: bars(`A4 . C5 . E5 . A5 . G5 . E5 . C5 . D5 .  F5 . . . E5 . C5 . A4 . . . C5 . . .  E5 . G5 . C6 . G5 . E5 . G5 . A5 . G5 .  D5 . . . B4 . D5 . G5 . . . F5 . E5 D5
                A4 . C5 . E5 . A5 . B5 . A5 . G5 . E5 .  F5 . A5 . C6 . A5 . G5 . F5 . E5 . C5 .  E5 . . . G5 . . . C6 . . . B5 . A5 .  G5 . F5 . E5 . D5 . B4 . . . . . . .`),
    bass: bars(
      `A2 A3 A2 A3 A2 A3 A2 A3 A2 A3 A2 A3 A2 A3 A2 A3  F2 F3 F2 F3 F2 F3 F2 F3 F2 F3 F2 F3 F2 F3 F2 F3  C3 C4 C3 C4 C3 C4 C3 C4 C3 C4 C3 C4 C3 C4 C3 C4  G2 G3 G2 G3 G2 G3 G2 G3 G2 G3 G2 G3 G2 G3 G2 G3`,
    ),
    drums: 'k.h.s.h.k.k.s.hh',
  },
  race: {
    bpm: 132,
    lead: bars(
      `E4 . G4 . B4 . G4 . E5 . B4 . G4 . B4 .  C5 . G4 . E4 . G4 . C5 . E5 . D5 . C5 .  D5 . A4 . F#4 . A4 . D5 . F#5 . E5 . D5 .  B4 . F#4 . D#5 . F#5 . B5 . . . A5 . F#5 .`,
    ),
    bass: bars(
      `E2 . E2 E3 . E2 E2 . E2 . E2 E3 . E2 D2 D#2  C2 . C2 C3 . C2 C2 . C2 . C2 C3 . C2 C2 . D2 . D2 D3 . D2 D2 . D2 . D2 D3 . D2 D2 .  B1 . B1 B2 . B1 B1 . B1 . B1 B2 . A1 A#1 B1`,
    ),
    drums: 'k.h.s.hkk.h.s.h.',
    leadVol: 0.5,
  },
  break: {
    bpm: 92,
    lead: bars(
      `E5 . . G5 . . A5 . G5 . E5 . . . D5 .  C5 . . E5 . . G5 . E5 . C5 . . . A4 .  D5 . . F5 . . A5 . F5 . D5 . . . C5 .  B4 . . D5 . . G5 . . . . . . . . .`,
    ),
    bass: bars(
      `C3 . . . G3 . . . C3 . . . G3 . . .  A2 . . . E3 . . . A2 . . . E3 . . .  D3 . . . A3 . . . D3 . . . A3 . . .  G2 . . . D3 . . . G2 . . . D3 . . .`,
    ),
    drums: 'k.....h.s.....h.',
    leadVol: 0.45,
  },
  // a slow one for an empty office
  laurels: {
    bpm: 56,
    lead: bars(
      `E4 . . . G4 . . . B4 . . . A4 . . .  G4 . . . E4 . . . D4 . . . . . . .  C4 . . . E4 . . . G4 . . . F#4 . . .  E4 . . . . . . . . . . . . . . .`,
    ),
    bass: bars(
      `E2 . . . . . . . B2 . . . . . . .  C3 . . . . . . . G2 . . . . . . .  A2 . . . . . . . D3 . . . . . . .  E2 . . . . . . . B1 . . . . . . .`,
    ),
    drums: '................',
    leadVol: 0.3,
  },
  results: {
    bpm: 120,
    lead: bars(`C5 E5 G5 C6 . . G5 . C6 . . . . . . .  A5 . G5 . F5 . E5 . D5 . E5 . C5 . . .`),
    bass: bars(`C3 . . . C3 . . . C3 . G2 . C3 . . .  F2 . . . G2 . . . G2 . G2 . C3 . . .`),
    drums: 'k...s...k.k.s...',
  },
};

// Offline 44.1 kHz stereo score. Run from site/ with node tools/pit-crew-score.mjs
// and ffmpeg on PATH (or FFMPEG set). No external samples.
import { spawnSync } from 'node:child_process';
const sr = 44100,
  tau = 2 * Math.PI;
let seed = 712;
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const midi = (n) => Math.round(69 + 12 * Math.log2(freq(n) / 440));
const form = {
  title: [
    24,
    [
      [45, 48, 52, 55],
      [41, 45, 48, 52],
      [48, 52, 55, 59],
      [43, 47, 50, 57],
    ],
  ],
  race: [
    32,
    [
      [40, 43, 47, 50],
      [36, 40, 43, 47],
      [38, 42, 45, 52],
      [35, 39, 42, 45],
    ],
  ],
  break: [
    16,
    [
      [48, 52, 55, 59],
      [45, 48, 52, 55],
      [38, 41, 45, 48],
      [43, 47, 50, 53],
    ],
  ],
  laurels: [
    12,
    [
      [40, 43, 47, 50],
      [36, 40, 43, 47],
      [45, 48, 52, 55],
      [40, 43, 47, 54],
    ],
  ],
  results: [
    4,
    [
      [48, 52, 55, 60],
      [41, 45, 48, 53],
      [43, 47, 50, 55],
      [48, 52, 55, 60],
    ],
  ],
};
const { sin, cos, exp, tanh, min, max } = Math;
for (const [name, { bpm, lead, bass }] of Object.entries(SONGS)) {
  const [barCount, chords] = form[name],
    beat = 15 / bpm;
  const finale = name === 'results',
    title = name === 'title',
    race = name === 'race',
    summer = name === 'break',
    quiet = name === 'laurels';
  const N = Math.round((barCount * 16 * beat + (finale ? 1.4 : 0)) * sr);
  const L = new Float32Array(N),
    R = new Float32Array(N);
  function render(pos, seconds, amp, pan, fn) {
    const start = Math.round(pos * beat * sr),
      len = Math.round(seconds * sr);
    const a = amp * Math.sqrt(1 - pan),
      b = amp * Math.sqrt(1 + pan);
    for (let i = 0; i < len; i++) {
      let j = start + i;
      if (j >= N && finale) break;
      j = (j + N) % N;
      const sample = fn(i / sr, i) * min(1, i / 34, (len - i) / 400);
      L[j] += a * sample;
      R[j] += b * sample;
    }
  }
  // Damped, dispersive string with a pickup comb, noisy pick transient,
  // bent attacks, double-tracked amps and a two-pole cabinet roll-off.
  function note(pos, len, n, kind, vol, pan = 0, bend = 0) {
    const f = hz(n),
      dur = len * beat;
    const low = kind === 'bass',
      pad = kind === 'pad',
      keys = kind === 'ep',
      power = kind === 'power',
      guitar = power || kind === 'lead';
    let phase = rand() * 0.25,
      y = 0,
      z = 0,
      body = 0;
    const det = 1 + 0.0027 * pan,
      a = rand() * 5;
    render(pos, dur + (pad ? 0.52 : keys ? 0.25 : 0.047), vol, pan, (t, i) => {
      const slide = bend * exp(-t * 32);
      phase +=
        ((tau * f * det) / sr) * (1 + slide + 0.004 * sin(33 * t + a) * min(1, t * 3) + 0.009 * exp(-90 * t));
      const p = phase;
      const env =
        min(1, t / (pad ? 0.22 : keys ? 0.007 : 0.0025)) * exp(-max(0, t - dur) * (pad ? 9 : keys ? 17 : 82));
      if (keys)
        return (
          env *
          (sin(p + 1.72 * exp(-6 * t) * sin(p * 2.003)) +
            0.33 * sin(p * 1.004) +
            0.13 * sin(p * 4.01) * exp(-9 * t)) *
          exp(-1.74 * t)
        );
      if (pad) return env * (sin(p) + 0.65 * sin(0.995 * p) + 0.15 * sin(2.005 * p) + 0.4 * sin(p * 1.006));
      if (kind === 'glass')
        return (
          env * (sin(p + 0.61 * sin(2 * p + sin(p * 1.002) * exp(-t * 4))) + 0.43 * sin(p * 0.501)) * exp(-t * 3.4)
        );
      const pick = (rand() - 0.5) * 0.66 * exp(-126 * t);
      let str =
        sin(p) +
        (0.49 * sin(p * 2.0007 + 0.4) + 0.34 * sin(p * 3.002) + 0.21 * sin(p * 4.004) + 0.1 * sin(5.007 * p)) *
          exp(-t * 3.8) +
        pick;
      if (low)
        return env * (0.61 * sin(p) + 0.49 * tanh(str * 1.66) + 0.18 * sin(p * 4) * exp(-t * 14)) * exp(-1.05 * t);
      if (guitar) {
        // String buzz, sliding initial pick noise and the higher partials
        // that give a clipped amp a different attack from a synth lead.
        const ring =
          sin(p * 6.004) +
          sin(p * 8.014) * 0.8 +
          sin(p * 9.021) * 0.52 +
          sin(p * 11.043) * 0.38 +
          sin(p * 13.064) * 0.31;
        str += 0.36 * ring * exp(-t * 8) + 0.22 * sin(p * 0.499) * exp(-t * 3.5) + 0.84 * pick;
      }
      if (power) str += 0.73 * sin(p * 1.499) + 0.42 * sin(p * 2.999) + 0.48 * sin(p * 1.996);
      const drive = tanh(str * (power ? 6.25 : guitar ? 3.88 : 1.05) * exp(-t * (power ? 3.4 : 1.7)));
      y += (drive - y) * (low ? 0.125 : 0.356);
      z += (y - z) * 0.31;
      body += (z - body) * 0.019;
      return env * (z - 1.16 * body + (drive - y) * 0.132);
    });
  }
  function hit(pos, kind, V) {
    const kick = kind === 'k',
      sn = kind === 's',
      tom = kind === 't',
      crash = kind === 'c';
    let prev = 0,
      lp = 0;
    render(
      pos,
      kick ? 0.36 : sn ? 0.27 : tom ? 0.44 : crash ? 1.36 : kind === 'o' ? 0.28 : 0.092,
      V,
      kick ? 0 : sn ? -0.09 : tom ? 0.35 : crash ? -0.53 : 0.43,
      (t) => {
        const n = rand() * 2 - 1,
          high = n - prev;
        prev = n;
        lp += (n - lp) * 0.53;
        if (kick) return sin(tau * (49 * t + 2.97 * (1 - exp(-64 * t)))) * exp(-10 * t) + 0.32 * n * exp(-230 * t);
        if (tom) return sin(tau * (105 * t + 0.91 * (1 - exp(-24 * t)))) * exp(-10 * t);
        if (sn)
          return (
            0.92 * lp * exp(-16 * t) +
            0.52 * sin(tau * (181 * t + 0.61 * (1 - exp(-52 * t)))) * exp(-23 * t) +
            0.23 * high * exp(-28 * t)
          );
        return (
          (high * 0.52 + 0.16 * sin(38960 * t) * sin(11027 * t)) * exp(-(crash ? 3.8 : kind === 'o' ? 14 : 56) * t)
        );
      },
    );
  }
  for (let b = 0; b < barCount; b++) {
    const base = b * 16,
      c = chords[b % 4],
      root = c[0],
      section = b >> 2,
      fill = b % 4 === 3;
    const breakdown = (race && [2, 5].includes(section)) || (title && section === 2);
    if (finale && b === 3) {
      c.forEach((n, i) => note(base + i * 0.08, 11, n + 12, 'lead', 0.12, i / 4 - 0.4));
      note(base, 10, 36, 'bass', 0.35);
      hit(base, 'k', 0.58);
      hit(base, 'c', 0.24);
      continue;
    }
    if (!quiet) {
      if (b % 4 === 0 && !summer) hit(base, 'c', 0.23);
      for (const k of summer ? [0, 7, 11] : race ? [0, 4, 8, 12, 14] : b % 2 ? [0, 3, 8, 10, 15] : [0, 6, 8, 11])
        hit(base + k, 'k', summer ? 0.32 : 0.61);
      for (const k of [4, 12]) hit(base + k + 0.04, 's', summer ? 0.19 : 0.48);
      if (fill && !summer)
        for (const k of [10, 13, 14, 15]) hit(base + k, k > 13 ? 't' : 's', 0.21 + 0.041 * (k - 10));
      for (let j = 0; j < 16; j += 2)
        hit(
          base + j + (summer && j % 4 ? 0.24 : 0),
          j === 14 || (race && j % 4) ? 'o' : 'h',
          (j % 4 ? 0.128 : 0.08) * (summer ? 0.56 : 1),
        );
    }
    const riff = title
      ? [0, 2, 3, 6, 8, 10, 12, 14]
      : race
        ? [0, 2, 3, 5, 6, 8, 10, 11, 13, 14, 15]
        : summer
          ? [0, 4, 7, 10, 12]
          : [0, 8];
    riff.forEach((k, i) => {
      let n = root - 12;
      if (race || quiet || summer)
        n = midi(
          bass[(base + k) % bass.length] === '.' ? bass[base % bass.length] : bass[(base + k) % bass.length],
        );
      if (title) n += [0, 0, 12, 7, 0, 12, 0, fill ? 10 : 7][i];
      if (n < 28) n += 12;
      note(
        base + k,
        (riff[i + 1] ?? 16) - k - 0.18,
        n,
        'bass',
        quiet ? 0.14 : summer ? 0.225 : 0.33,
        0,
        i % 4 === 0 ? -0.018 : 0,
      );
    });
    if (title || finale || (race && section % 3 === 1)) {
      const pattern = breakdown ? [0, 8] : fill ? [0, 3, 6, 8, 11, 13, 14] : [0, 3, 6, 8, 10, 12, 14];
      for (const pan of [-0.74, 0.74])
        pattern.forEach((k, i) => {
          const open = i === 0 || k === 6 || k === 12;
          note(
            base + k + (pan > 0 ? 0.105 : 0),
            open ? 2.86 : 0.94,
            root + (root < 40 ? 12 : 0),
            'power',
            (open ? 0.216 : 0.146) * (breakdown ? 0.48 : 1),
            pan,
            -0.029,
          );
        });
    }
    c.forEach((n, i) => {
      const pitch = n + 12;
      if (!title || breakdown || b > 15)
        note(base + i * 0.06, 15, pitch, 'pad', quiet ? 0.071 : summer ? 0.064 : 0.037, 0.32 * (i - 1.5));
      if (quiet || summer || breakdown || race) {
        for (const off of quiet ? [0, 8] : summer ? [2, 7, 10, 14] : [2, 6, 10, 14])
          note(
            base + off + 0.048 * i,
            quiet ? 7 : summer ? 2.58 : 1.83,
            pitch,
            'ep',
            quiet ? 0.083 : summer ? 0.067 : 0.041,
            i % 2 ? 0.48 : -0.43,
          );
      }
    });
    for (let k = 0; k < 16; k++) {
      const idx = (base + k) % lead.length;
      if (lead[idx] === '.') continue;
      let len = 1;
      while (lead[(idx + len) % lead.length] === '.' && len < 12) len++;
      const n = midi(lead[idx]),
        move = breakdown || (race && section === 3);
      const kind = quiet || (summer && section % 2) ? 'ep' : race || move ? 'glass' : 'lead';
      const m = n - (move || (title && [0, 1, 3].includes(section)) || summer ? 12 : 0);
      note(
        base + k,
        len * 0.95,
        m,
        kind,
        quiet ? 0.176 : race ? 0.133 : 0.155,
        -0.1,
        k === 0 && title ? -0.105 : 0,
      );
      note(base + k + 3, len * 0.73, m, kind, 0.039, 0.69);
      if ((section === 4 && title) || finale || (race && section === 7))
        note(base + k + 0.04, len * 0.84, m - 12, 'lead', 0.089, 0.37);
      if (summer || quiet) note(base + k + 0.11, len * 0.86, m + 12, 'glass', 0.044, 0.61);
    }
  }
  // Cross-fed early reflections, stereo chorus and soft bus saturation.
  const out = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) {
    for (let side = 0; side < 2; side++) {
      const src = side ? R : L,
        other = side ? L : R;
      let y = src[j];
      for (const d of [1063, 1777, 2711, 3851, 5317, 9157]) {
        const off = j - d - (side ? 229 : 0);
        if (off >= 0 || !finale) y += other[(N + off) % N] * (quiet ? 0.135 : 0.082);
      }
      out[j * 2 + side] = 0.88 * tanh(y * (quiet ? 1.47 : summer ? 1.14 : 0.89));
    }
  }
  const file = 'pit-crew-2027/music/' + name + '.mp3';
  const proc = spawnSync(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'f32le',
      '-ar',
      String(sr),
      '-ac',
      '2',
      '-i',
      'pipe:0',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '160k',
      file,
    ],
    { input: Buffer.from(out.buffer) },
  );
  if (proc.status !== 0) throw new Error(proc.error || String(proc.stderr));
  console.log(file, N / sr);
}
