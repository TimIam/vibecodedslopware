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
  },
  race: {
    bpm: 132,
    lead: bars(
      `E4 . G4 . B4 . G4 . E5 . B4 . G4 . B4 .  C5 . G4 . E4 . G4 . C5 . E5 . D5 . C5 .  D5 . A4 . F#4 . A4 . D5 . F#5 . E5 . D5 .  B4 . F#4 . D#5 . F#5 . B5 . . . A5 . F#5 .`,
    ),
    bass: bars(
      `E2 . E2 E3 . E2 E2 . E2 . E2 E3 . E2 D2 D#2  C2 . C2 C3 . C2 C2 . C2 . C2 C3 . C2 C2 . D2 . D2 D3 . D2 D2 . D2 . D2 D3 . D2 D2 .  B1 . B1 B2 . B1 B1 . B1 . B1 B2 . A1 A#1 B1`,
    ),
  },
  break: {
    bpm: 92,
    lead: bars(
      `E5 . . G5 . . A5 . G5 . E5 . . . D5 .  C5 . . E5 . . G5 . E5 . C5 . . . A4 .  D5 . . F5 . . A5 . F5 . D5 . . . C5 .  B4 . . D5 . . G5 . . . . . . . . .`,
    ),
    bass: bars(
      `C3 . . . G3 . . . C3 . . . G3 . . .  A2 . . . E3 . . . A2 . . . E3 . . .  D3 . . . A3 . . . D3 . . . A3 . . .  G2 . . . D3 . . . G2 . . . D3 . . .`,
    ),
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
  },
  results: {
    bpm: 120,
    lead: bars(`C5 E5 G5 C6 . . G5 . C6 . . . . . . .  A5 . G5 . F5 . E5 . D5 . E5 . C5 . . .`),
    bass: bars(`C3 . . . C3 . . . C3 . G2 . C3 . . .  F2 . . . G2 . . . G2 . G2 . C3 . . .`),
  },
};

// Offline renderer. From the site root with FFmpeg on PATH:
// npm install --prefix tools --no-save --package-lock=false generaluser@1.47.1 spessasynth_core@4.4.16
// node tools/pit-crew-score.mjs
// Only the mixed recordings ship with the game. Instruments from GeneralUser GS
// by S. Christian Collins, https://www.schristiancollins.com/generaluser.php
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { SoundBankLoader, SpessaLog, SpessaSynthProcessor } from 'spessasynth_core';
const sr = 44100,
  tau = 2 * Math.PI;
SpessaLog.setLogLevel(false, false, false);
const synth = new SpessaSynthProcessor(sr, { effectsEnabled: false, eventsEnabled: false });
const bytes = readFileSync(new URL(import.meta.resolve('generaluser')));
synth.soundBankManager.addSoundBank(
  SoundBankLoader.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
  'gs',
);
await synth.ready;
const bank = new Map();
// Cache dry notes, so the performances can vary in phrasing, pitch and dynamics independently.
function sample(program, key, drum = false, velocity = 113) {
  const id = [program, key, drum, velocity].join('/');
  if (bank.has(id)) return bank.get(id);
  const ch = drum ? 9 : 0;
  synth.stopAll(true);
  synth.programChange(ch, program);
  synth.noteOn(ch, key, velocity);
  const len = sr * 4;
  const l = new Float32Array(len),
    r = new Float32Array(len);
  for (let i = 0; i < len; i += 128) synth.process(l, r, i, Math.min(len - i, 128));
  let peak = 0,
    sum = 0;
  for (let i = 0; i < len; i++) {
    l[i] = (l[i] + r[i]) * 0.5;
    peak = Math.max(peak, Math.abs(l[i]));
  }
  if (!peak) throw Error('Empty note ' + id);
  let start = 0;
  while (Math.abs(l[start]) < peak * 0.006) start++;
  start = Math.max(0, start - 24);
  for (let i = start; i < start + 8820; i++) sum += l[i] * l[i];
  const gain = 1 / Math.max(peak * 0.67, Math.sqrt(sum / 8820) * 3.4);
  for (let i = start; i < len; i++) l[i] *= gain;
  const sound = l.subarray(start);
  bank.set(id, sound);
  return sound;
}

let seed;
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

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
const { sin, exp, tanh, min, max } = Math;
for (const [name, { bpm, lead, bass }] of Object.entries(SONGS)) {
  if (process.argv[2] && name !== process.argv[2]) continue;
  seed = 712 + name.charCodeAt(0);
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
  // Two guitar takes, with each string struck independently. The tremolo arm
  // scoops into key notes and the left hand adds vibrato on sustained notes.
  function voice(pos, len, key, program, vol, pan, bend = 0, style = '') {
    const bass = style === 'bass',
      lead = style === 'lead',
      rhythm = style === 'rhythm',
      pad = style === 'pad';
    const wav = sample(program, key, false, pad ? 86 : quiet ? 82 : summer ? 97 : 115);
    const vibrato = lead ? 0.0078 : rhythm ? 0.0008 : 0.0019;
    const attack = pad ? 0.109 : 0.002;
    const hold = len * beat;
    const tail = pad ? 0.54 : lead ? 0.082 : rhythm ? 0.036 : bass ? 0.055 : 0.206;
    const detune = 1 + 0.0032 * pan + (rand() - 0.5) * 0.002;
    const move = rand() * 2;
    let pointer = 0,
      low = 0,
      body = 0;
    const amp = vol * (0.945 + rand() * 0.11);
    render(pos + (rand() - 0.46) * (summer ? 0.043 : 0.028), hold + tail, amp, pan, (t) => {
      const j = Math.floor(pointer);
      if (j + 1 >= wav.length) return 0;
      const x = wav[j] + (wav[j + 1] - wav[j]) * (pointer - j);
      pointer += detune * (1 + bend * exp(-t * (lead ? 23 : 44)) + vibrato * min(1, t * 4) * sin(33 * t + move));
      const env = min(1, t / attack) * exp((-max(0, t - hold) * 4.5) / tail);
      if (lead || rhythm) {
        body += (x - body) * 0.016;
        const amp = tanh((x - 0.81 * body) * (lead ? 2.24 : 1.95));
        low += (amp - low) * (lead ? 0.51 : 0.36);
        return env * low * 0.67;
      }
      if (bass) {
        low += (x - low) * 0.046;
        return env * (0.45 * tanh(1.97 * x) + 0.67 * low);
      }
      return env * x;
    });
  }
  function note(pos, len, n, kind, vol, pan = 0, bend = 0) {
    switch (kind) {
      case 'power': {
        const muted = len < 1.5;
        const patch = muted ? 28 : pan > 0 ? 29 : 30;
        for (const [i, interval] of [0, 7, 12].entries()) {
          voice(
            pos + i * 0.039,
            len * (muted ? 0.79 : 0.92),
            n + interval,
            patch,
            vol * [0.93, 0.73, 0.48][i],
            pan,
            bend * 0.25,
            'rhythm',
          );
        }
        return;
      }
      case 'lead':
        if (summer) return voice(pos, len, n, 27, vol * 1.37, pan, bend);
        voice(pos, len, n, 29, vol * 1.23, pan, bend, 'lead');
        if (title || finale) voice(pos + 0.082, len * 0.97, n, 30, vol * 0.55, 0.21, bend * 0.81, 'lead');
        return;
      case 'bass':
        voice(pos, len, n, summer ? 35 : quiet ? 33 : 34, vol * 1.23, pan, bend, 'bass');
        return;
      case 'pad':
        return voice(pos, len, n, quiet ? 48 : summer ? 49 : 89, vol * 1.44, pan, 0, 'pad');
      case 'ep':
        return voice(pos, len, n, quiet ? 0 : 4, vol * 1.2, pan);
      case 'glass':
        if (race) {
          voice(pos, len, n, 81, vol * 0.71, pan);
          voice(pos + 0.05, len, n - 12, 27, vol * 1.18, 0.19);
        } else if (title) {
          voice(pos, len, n, 27, vol * 1.15, pan);
          voice(pos + 0.05, len, n + 12, 4, vol * 0.55, 0.35);
        } else voice(pos, len, n, quiet ? 8 : 11, vol, pan);
    }
  }
  function hit(pos, kind, v) {
    const [key, seconds, pan, gain] = {
      k: [36, 0.48, 0, 0.88],
      s: [38, 0.56, -0.078, 1.19],
      t: [pos % 16 > 14 ? 43 : 47, 0.57, 0.28, 1.15],
      h: [42, 0.125, 0.46, 0.91],
      o: [46, 0.27, 0.39, 0.96],
      c: [49, 1.96, -0.48, 0.89],
      ride: [51, 0.66, -0.34, 1.3],
      sidestick: [37, 0.33, -0.12, 1.34],
      ghost: [38, 0.23, -0.1, 0.69],
    }[kind];
    const kit = summer ? 32 : race ? 8 : 16;
    const wav = sample(kit, key, true, kind === 'ghost' ? 64 : 111);
    const speed = 0.985 + rand() * 0.034;
    render(pos + (rand() - 0.49) * 0.042, seconds, v * gain * (0.91 + rand() * 0.17), pan, (t, i) => {
      const j = (i * speed) | 0;
      return wav[j] * min(1, (seconds - t) / min(0.09, seconds * 0.26));
    });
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
    if (summer) {
      // The acoustic guitar anticipates the backbeat in the second chorus.
      if (section % 2)
        for (const k of [0, 6, 11]) c.forEach((n, i) => voice(base + k + i * 0.09, 3.2, n + 12, 24, 0.079, -0.47));
    }
    if (quiet && section === 1) voice(base + 0.24, 14, root + 12, 42, 0.095, -0.33);
    if (finale) {
      for (const off of [0, 6, 12])
        c.slice(1).forEach((n, i) => voice(base + off, off === 12 ? 3 : 1.58, n + 12, 61, 0.061, 0.24 * i - 0.18));
    }
    if (title && section === 3) {
      for (const k of [2, 6, 10, 14]) voice(base + k, 1.01, root + 19, 18, 0.054, -0.33);
    }
    if (!quiet) {
      if (b % 4 === 0 && !summer) hit(base, 'c', 0.23);
      for (const k of summer
        ? [0, 7, 11]
        : breakdown
          ? [0, 3, 9]
          : race
            ? [0, 4, 8, 12, 14]
            : b % 2
              ? [0, 3, 8, 10, 15]
              : [0, 6, 8, 11])
        hit(base + k, 'k', summer ? 0.32 : 0.61);

      for (const k of breakdown ? [8] : [4, 12])
        hit(base + k + 0.045, summer && section % 2 === 0 ? 'sidestick' : 's', summer ? 0.2 : 0.434);
      if (!summer && !breakdown && b % 2) hit(base + 7.14, 'ghost', 0.149);
      if (fill && !summer)
        for (const k of [10, 13, 14, 15]) hit(base + k, k > 13 ? 't' : 's', 0.21 + 0.041 * (k - 10));
      for (let j = 0; j < 16; j += 2)
        hit(
          base + j + (summer && j % 4 ? 0.24 : 0),
          section === 4 || section === 6 ? 'ride' : j === 14 || (race && j % 4 && !breakdown) ? 'o' : 'h',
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
        quiet ? 0.127 : summer ? 0.246 : title ? 0.39 : 0.33,
        0,
        i % 4 === 0 ? -0.018 : 0,
      );
    });
    if (title || finale || (race && section % 3 === 1)) {
      const pattern = breakdown ? [] : fill ? [0, 3, 6, 8, 11, 13, 14] : [0, 3, 6, 8, 10, 12, 14];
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
      const kind =
        race && [1, 6].includes(section)
          ? 'lead'
          : quiet || (summer && section % 2)
            ? 'ep'
            : race || move
              ? 'glass'
              : 'lead';
      const m = n - (move || (title && [0, 1, 3].includes(section)) || summer ? 12 : 0);
      note(
        base + k,
        len * 0.95,
        m,
        kind,
        quiet ? 0.2 : race ? 0.141 : title ? 0.185 : 0.165,
        -0.1,
        k === 0 && title ? -0.105 : 0,
      );
      note(base + k + 3, len * 0.73, m, kind, 0.039, 0.69);
      if ((section === 4 && title) || finale || (race && section === 7))
        note(base + k + 0.04, len * 0.84, m - 12, 'lead', 0.089, 0.37);
      if (summer || quiet) note(base + k + 0.11, len * 0.86, m + 12, 'glass', 0.044, 0.61);
    }
  }
  // Print the ambience across the loop boundary. The results sting decays once.
  const out = new Float32Array(N * 2);
  let energy = 0;
  for (let side = 0; side < 2; side++) {
    const src = side ? R : L,
      other = side ? L : R;
    let rumble = 0;
    for (let j = 0; j < N; j++) {
      let y = src[j];
      for (const d of [1063, 1777, 2711, 3851, 5317, 9157, 11939, 16141]) {
        const off = j - d - (side ? 229 : 0);
        if (off >= 0 || !finale)
          y += other[(N + off) % N] * (quiet ? 0.132 : summer ? 0.096 : 0.067) * (1 - d / 19000);
      }
      rumble += 0.0026 * (y - rumble);
      y -= rumble;
      if (finale) y *= min(1, (N - j) / sr / 0.8, j / 70);
      out[j * 2 + side] = y;

      energy += y * y;
    }
  }
  const rms = Math.sqrt(energy / (N * 2));
  const gain = (quiet ? 0.132 : summer ? 0.19 : 0.215) / rms;
  for (let i = 0; i < out.length; i++) out[i] = 0.86 * tanh(out[i] * gain);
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
      '320k',
      file,
    ],
    { input: Buffer.from(out.buffer) },
  );
  if (proc.status !== 0) throw new Error(proc.error || String(proc.stderr));
  console.log(file, N / sr);
}
