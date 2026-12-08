// The 16-bit score: eleven pieces for the sfc.js chip (ten originals and a cover of the cello score's level 6) and its bank, written in the moods of a lonely-giant
// adventure (grand overtures, colossus fights, long rides, dread, a fall, and the quiet after). Melodies, harmony and
// arrangement are this game's own; nothing is transcribed. Each track has a base stem and a fight stem that fades in
// during combat, exactly like music.js's cello tracks. Which track goes where is decided by tools/sfc-rate.mjs,
// which rates them and writes sfc-slots.js.
import { hz, createRender, foldTail, hashStr, SR } from './sfc.js';

// ---- pitch and harmony
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = n => (PC[n[0]] + (n.slice(1).match(/#/g) || []).length - (n.slice(1).match(/b/g) || []).length + 12) % 12;
export function midi(name) {
  const m = /^([A-G][b#]*)(-?\d)$/.exec(name);
  if (!m) throw new Error('bad note ' + name);
  return pcOf(m[1]) + 12 * (+m[2] + 1);
}
const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], sus4: [0, 5, 7], sus2: [0, 2, 7], aug: [0, 4, 8],
};
function parseChord(sym) {
  const m = /^([A-G][b#]?)(maj7|m7|dim7|dim|sus4|sus2|aug|m|7)?(?:\/([A-G][b#]?))?$/.exec(sym);
  if (!m) throw new Error('bad chord ' + sym);
  const root = pcOf(m[1]), ints = QUAL[m[2] || ''];
  return { sym, root, ints, qual: m[2] || '', bass: m[3] ? pcOf(m[3]) : root, pcs: ints.map(i => (root + i) % 12) };
}
function parseProg(str, beats) {
  const out = [];
  let at = 0;
  for (const bar of str.split('|')) {
    const parts = bar.trim().split(',');
    const d = beats / parts.length;
    for (const p of parts) { out.push({ ...parseChord(p.trim()), at, dur: d }); at += d; }
  }
  return out;
}
const above = (low, pc) => low + ((pc - low) % 12 + 12) % 12;   // the first pitch of this class at or above low

// ---- the score builder: tracks call these; times are in beats
export function makeScore(track) {
  const events = [];
  const spb = 60 / track.bpm, total = track.bars * track.beats;
  const chords = parseProg(track.chords, track.beats);
  if (Math.abs(chords.at(-1).at + chords.at(-1).dur - total) > 1e-6) throw new Error(`${track.id}: chords cover ${chords.length} slots, not ${track.bars} bars`);
  const add = (inst, m, at, dur, v, { pan = 0, o } = {}) => {
    const e = { inst, m, t: at * spb, d: Math.max(0.02, dur) * spb, v, pan, o: o || {} };
    events.push(e);
    return e;
  };
  const chordAt = at => chords.find(ch => at >= ch.at - 1e-6 && at < ch.at + ch.dur - 1e-6) || chords.at(-1);
  const span = (a, z) => chords.filter(ch => ch.at >= a * track.beats - 1e-6 && ch.at < z * track.beats - 1e-6);
  const DEG = { 1: 0, b2: 1, 2: 2, b3: 3, 4: 5, '#4': 6, b5: 6, b6: 8, 6: 9, M7: 11, 8: 12, 9: 14 };
  const degree = (tok, ch, low) => {
    let oct = 0;
    while (tok[0] === 'v') { oct -= 12; tok = tok.slice(1); }
    while (tok[0] === '^') { oct += 12; tok = tok.slice(1); }
    if (tok === '1') return above(low, ch.bass) + oct;
    const root = above(low, ch.root);
    const iv = tok === 'R' ? 0 : tok === '3' ? ch.ints[1] : tok === '5' ? ch.ints[2] : tok === '7' ? (ch.ints[3] ?? 10)
      : tok === '10' ? ch.ints[1] + 12 : tok === '12' ? ch.ints[2] + 12 : DEG[tok];
    if (iv === undefined) throw new Error(`${track.id}: bad degree ${tok}`);
    return root + iv + oct;
  };
  // close voicing of a chord's tones, the n lowest from low up (the bottom note doubled on top past three)
  const voicing = (ch, low, n) => {
    const out = [];
    let at = low;
    const order = [];
    for (let k = 0; k < 12; k++) if (ch.pcs.includes((low + k) % 12)) order.push((low + k) % 12);
    for (let i = 0; out.length < n; i++) { const m = above(at, order[i % order.length]); out.push(m); at = m + 1; }
    return out;
  };

  const b = {
    chords, total, spb, span, chordAt,

    hit(inst, m, at, dur, vel = 0.8, opts) { return add(inst, typeof m === 'string' ? midi(m) : m, at, dur, vel, opts); },

    // 'D4:2 F4:1 _:1 | ...' note:beats; _ rests; D4+F4:2 stacks; a trailing ! accents and ? softens.
    // Every bar line must close a whole bar.
    line(inst, seq, { at = 0, vel = 0.8, leg = 0.95, tr = 0, pan = 0, o } = {}) {
      let pos = at, bar = 0;
      for (let tok of seq.split(/\s+/)) {
        if (!tok) continue;
        if (tok === '|') {
          if (Math.abs(bar - track.beats) > 1e-6) throw new Error(`${track.id}: ${inst} bar of ${bar} beats near beat ${pos}`);
          bar = 0;
          continue;
        }
        let k = 1;
        if (tok.endsWith('!')) { k = 1.15; tok = tok.slice(0, -1); } else if (tok.endsWith('?')) { k = 0.7; tok = tok.slice(0, -1); }
        const [n, d] = tok.split(':'), dur = parseFloat(d);
        if (!(dur > 0)) throw new Error(`${track.id}: bad token ${tok}`);
        if (n !== '_') for (const x of n.split('+')) add(inst, midi(x) + tr, pos, dur * leg, Math.min(1, vel * k), { pan, o });
        pos += dur; bar += dur;
      }
      if (bar > 1e-6) throw new Error(`${track.id}: ${inst} line ends mid-bar`);
    },

    // a figure on the chords: degrees 1 (the bass) R 3 5 7 8 9 10 12 b2 2 4 #4 b6 6 M7, v/^ shift an octave, - rests
    fig(inst, pattern, { from = 0, to = track.bars, low = 48, step = 0.5, vel = 0.7, len = 0.85, accent, pan = 0, o } = {}) {
      const toks = pattern.trim().split(/\s+/);
      for (const ch of span(from, to)) {
        let i = 0;
        for (let at = ch.at; at < ch.at + ch.dur - 1e-6; at += step, i++) {
          const tk = toks[i % toks.length];
          if (tk === '-') continue;
          add(inst, degree(tk, ch, low), at, step * len, vel * (accent ? accent[i % accent.length] : 1), { pan, o });
        }
      }
    },

    // held chords, voice-led so each moves as little as it can; a note kept from one chord to the next is tied over
    pad(inst, { from = 0, to = track.bars, low = 55, high = 74, n = 4, vel = 0.55, leg = 0.97, pan = 0, o } = {}) {
      let prev = null, held = new Map();   // pitch -> { e, end } for the chord just played
      for (const ch of span(from, to)) {
        let best = null, bestCost = Infinity;
        for (let s = low; s < low + 12; s++) {
          const v = voicing(ch, s, n);
          if (v.at(-1) > high && best) continue;
          let cost = prev ? v.reduce((c, m, i) => c + Math.abs(m - prev[i]), 0) : Math.abs((v[0] + v.at(-1)) / 2 - (low + high) / 2);
          if (v.at(-1) > high) cost += 50;
          if (cost < bestCost) { bestCost = cost; best = v; }
        }
        const next = new Map();
        for (const m of best) {
          const was = held.get(m), end = (ch.at + ch.dur) * spb;
          if (was && Math.abs(was.end - ch.at * spb) < 1e-3) { was.e.d += ch.dur * spb; was.end = end; next.set(m, was); }
          else next.set(m, { e: add(inst, m, ch.at, ch.dur * leg, vel, { pan, o }), end });
        }
        prev = best; held = next;
      }
    },

    // one chord, struck: close voicing from low
    stab(inst, at, dur, vel = 0.8, { low = 55, n = 4, pan = 0, o } = {}) {
      for (const m of voicing(chordAt(at), low, n)) add(inst, m, at, dur, vel, { pan, o });
    },

    // drums: one pattern string per instrument per bar; digits are velocity, dots rests. fills replace bars.
    drums(main, fills = {}, { from = 0, to = track.bars, amp = 1, m = 60 } = {}) {
      for (let bar = from; bar < to; bar++) {
        const pat = { ...main, ...(fills[bar] || {}) };
        for (const inst of Object.keys(pat)) {
          const p = pat[inst];
          if (!p) continue;
          const step = track.beats / p.length;
          for (let s = 0; s < p.length; s++) {
            const c = p[s];
            if (c === '.') continue;
            add(inst, m, bar * track.beats + s * step, inst === 'cymbal' ? 6 : inst === 'bigdrum' ? 3 : step * 2, amp * (+c) / 9);
          }
        }
      }
    },

    // timpani on the chord: digits strike the root, letters a-i the fifth below it (a soft, i loud)
    timp(pattern, fills = {}, { from = 0, to = track.bars, low = 38, amp = 1 } = {}) {
      for (let bar = from; bar < to; bar++) {
        const p = fills[bar] ?? pattern;
        if (!p) continue;
        const step = track.beats / p.length;
        for (let s = 0; s < p.length; s++) {
          const c = p[s];
          if (c === '.') continue;
          const at = bar * track.beats + s * step, ch = chordAt(at), root = above(low, ch.bass);
          if (c >= '1' && c <= '9') add('timp', root, at, 3, amp * (+c) / 9);
          else add('timp', root - 5 < low - 2 ? root + 7 : root - 5, at, 3, amp * (c.charCodeAt(0) - 96) / 9);
        }
      }
    },

    // a roll: quick strokes swelling (or falling) from v0 to v1
    roll(inst, at, dur, { m = 'root', v0 = 0.2, v1 = 0.8, rate = 14, low = 38 } = {}) {
      const step = rate * spb;   // strokes per beat
      const n = Math.max(1, Math.round(dur * step));
      for (let i = 0; i < n; i++) {
        const t = at + i / step, k = i / Math.max(1, n - 1);
        const note = m === 'root' ? above(low, chordAt(t).bass) : typeof m === 'string' ? midi(m) : m;
        add(inst, note, t, 1, v0 + (v1 - v0) * k);
      }
    },

    // a suspended cymbal swelling up to a beat
    swell(at, dur, vel = 0.7) { add('susp', 60, at, dur + 0.25, vel, { o: { a: dur * spb, r: 0.35 } }); },
    crash(at, vel = 0.8) { add('cymbal', 60, at, 6, vel); },
  };
  return { b, events };
}

export function scoreTrack(track, stem = 'base') {
  const { b, events } = makeScore(track);
  track[stem](b);
  return events;
}

// ---- the tracks
// bpm is the score's beat; pulse is what a person would tap. level sets loudness against the others.
// echo is the chip's echo unit: delay in ms (16 to 240), feedback, volume.
function T(def) { return { engine: 'sfc', ...def, seconds: def.bars * def.beats * 60 / def.bpm }; }

export const SFC_TRACKS = [
  T({
    id: 'overture', name: 'Overture for a Large Animal', bpm: 116, pulse: 116, beats: 4, bars: 20, level: 1,
    key: 'D minor', meter: '4/4', echo: { ms: 208, fb: 0.5, vol: 0.34 },
    desc: 'A choir clears its throat, a horn finds the theme, then the trumpets take it through D flat and home.',
    chords: 'Dm | Bb | Gm | Asus4,A | Dm | Bb | Gm | A | Dm | Am | Bb | Asus4,A | Bb | C | F | Db | Eb | F | Gm,A7 | A',
    base(b) {
      b.line('contra', 'D2:4 | D2:4 | D2:4 | A1:4 |', { vel: 0.7 });
      b.fig('contra', 'v1 - 1 -', { from: 4, low: 43, step: 1, vel: 0.68, len: 1.9 });
      b.pad('ooh', { from: 0, to: 4, low: 50, high: 66, vel: 0.5 });
      b.pad('strings', { from: 4, low: 50, high: 67, vel: 0.45 });
      b.pad('choir', { from: 12, low: 59, high: 76, vel: 0.62 });
      b.hit('tam', 'D2', 0, 6, 0.45);
      b.roll('timp', 8, 8, { v0: 0.12, v1: 0.75 });
      b.line('horn', `
        D4:1 A4:2 G4:.5 F4:.5 | F4:1.5 G4:.5 D4:2 | G4:1 Bb4:1 A4:1 G4:1 | A4:3 E4:1 |
        D4:1 A4:2 C5:.5 Bb4:.5 | A4:1.5 G4:.5 E4:1 C4:1 | D4:1 F4:1 Bb4:1 D5:1 | D5:2 C#5:2 |`, { at: 16, vel: 0.85 });
      const theme = `
        F4:1 Bb4:1 D5:1.5 C5:.5 | C5:1 E5:1 G5:2 | F5:3 C5:1 | Ab4:1 Db5:1 F5:2 |
        G5:1.5 F5:.5 Eb5:1 Bb4:1 | C5:1 F5:1 A5:2 | G5:1 F5:1 E5:1 C#5:1 | A4:4 |`;
      b.line('trumpet', theme, { at: 48, vel: 0.85 });
      b.line('horn', theme, { at: 48, vel: 0.6, tr: -12 });
      b.fig('harp', '1 5 8 10 12 10 8 5', { from: 4, to: 12, low: 45, step: 0.5, vel: 0.42 });
      b.fig('spic', '1 1 8 1 5 1 3 5', { from: 0, to: 12, low: 38, step: 0.25, vel: 0.4, accent: [1, 0.6, 0.8, 0.6] });
      b.fig('spic', '8 5 3 5 8 5 3 5', { from: 12, low: 50, step: 0.5, vel: 0.42, accent: [1, 0.6, 0.8, 0.6] });
      b.timp('9.......', { 11: '9...a.9.', 19: '9...9.a.' }, { from: 4, to: 12 });
      b.timp('9...a...', { 15: '9.a.9...', 19: '9.a.9.99' }, { from: 12 });
      for (const bar of [12, 15, 18]) b.hit('bigdrum', 60, bar * 4, 3, 0.85);
      b.swell(44, 4, 0.7);
      b.crash(48, 0.8); b.crash(60, 0.75); b.crash(72, 0.6);
      b.drums({ snare: '9..5..5.9..5.555', bigdrum: '9.......9.......', hat: '7575757575757575' }, { 3: { snare: '9.5.9.5.99999999' }, 11: { snare: '9.5.9.5.99999999' }, 19: { snare: '9.5.9.5.99999999' } }, { amp: 0.62 });
    },
    fight(b) {
      b.drums({ bigdrum: '9.......7...5...', snare: '....7.......7.57' }, {}, { amp: 0.8 });
      b.fig('lowbrass', '1 - - 1 - - 1 -', { low: 38, step: 0.5, vel: 0.55, len: 0.7 });
      b.fig('spic', '8 5 3 5', { low: 50, step: 0.25, vel: 0.32, len: 0.6 });
    },
  }),

  T({
    id: 'climb', name: 'Somebody Is Climbing Me', bpm: 156, pulse: 156, beats: 4, bars: 24, level: 1.05,
    key: 'E minor', meter: '4/4', echo: { ms: 144, fb: 0.38, vol: 0.28 },
    desc: 'The fight on the fur: a strings engine that never stops, horns, then trumpets, then the flat side of a Neapolitan.',
    chords: 'Em | C | Em | D | Em | C | Am | B | C | D | B/D# | Em | C | D | B | B7 | Em | F | Em | F | C | D | B | B',
    base(b) {
      b.fig('spic', '1 1 8 1 5 1 3 5', { low: 40, step: 0.5, vel: 0.55, accent: [1, 0.6, 0.8, 0.6] });
      b.fig('contra', '1 - - 1 - - 1 -', { low: 31, step: 0.5, vel: 0.75, len: 0.9 });
      b.pad('strings', { to: 16, low: 52, high: 69, vel: 0.42 });
      b.pad('choir', { from: 8, to: 16, low: 60, high: 76, vel: 0.42 });
      b.pad('choir', { from: 16, low: 55, high: 72, vel: 0.62 });
      b.line('horn', `
        E4:1.5 G4:.5 B4:2 | C5:1 B4:.5 A4:.5 G4:2 | E4:1 G4:1 B4:1 E5:1 | D5:1.5 C5:.5 A4:2 |
        B4:1.5 E5:.5 D5:1 B4:1 | C5:1 E5:1 G5:1 E5:1 | A4:1 C5:1 E5:1 D5:1 | D#5:3 B4:1 |`, { vel: 0.85 });
      const B = `
        E5:2 G5:2 | F#5:2 A5:1 F#5:1 | F#5:1 D#5:1 B4:2 | E5:3 B4:1 |
        G5:2 E5:1 C5:1 | A5:2 F#5:1 D5:1 | B5:2 F#5:1 D#5:1 | A5:1 F#5:1 D#5:1 B4:1 |`;
      b.line('trumpet', B, { at: 32, vel: 0.85 });
      b.line('horn', B, { at: 32, vel: 0.55, tr: -12 });
      b.line('lowbrass', `
        E3:1 _:1 G3:.5 F#3:.5 E3:1 | F3:1 _:1 A3:.5 G3:.5 F3:1 | E3:1 _:1 B3:.5 A3:.5 G3:1 | F3:1 _:1 C4:.5 Bb3:.5 A3:1 |
        G3:2 C4:2 | A3:2 D4:2 | B3:4 | B3:2 D#4:1 F#4:1 |`, { at: 64, vel: 0.9 });
      b.timp('9...6...', {}, { to: 16 });
      b.timp('9.6.9.6.', { 22: '9.9.9.99', 23: '9999a.a.' }, { from: 16 });
      b.swell(60, 4, 0.6);
      b.crash(32, 0.75); b.crash(64, 0.85);
      b.hit('bigdrum', 60, 64, 3, 0.9); b.hit('bigdrum', 60, 72, 3, 0.8);
      b.drums({ snare: '....9..5....9.55', bigdrum: '9.....9.9.......', hat: '7575757575757575' }, { 7: { snare: '9999999999999999' }, 15: { snare: '9999999999999999' }, 23: { snare: '9999999999999999' } }, { amp: 0.62 });
    },
    fight(b) {
      b.drums({ snare: '9.5.7.5.9.5.7.59', bigdrum: '9.....9.9.......' }, { 7: { snare: '9999999999999999' }, 15: { snare: '9999999999999999' }, 23: { snare: '9999999999999999' } }, { amp: 0.75 });
      b.fig('spic', '8 5 3 5', { low: 52, step: 0.25, vel: 0.35, len: 0.6 });
    },
  }),

  T({
    id: 'grip', name: 'Grip and Shake', bpm: 168, pulse: 168, beats: 4, bars: 20, level: 1.05,
    key: 'D major', meter: '4/4', echo: { ms: 176, fb: 0.42, vol: 0.3 },
    desc: 'The turn of the fight, in the major: trumpets and horns in octaves, a flat-side swerve to B flat and C, and home.',
    chords: 'D | G/D | D | C | G | A | Bm | A | F | G | D/F# | G | Bb | C | D | D | Em | G | A | A7',
    base(b) {
      const tune = `
        A4:1 D5:1 F#5:1.5 E5:.5 | D5:1 B4:1 G4:2 | A4:1 D5:1 A5:2 | G5:1.5 E5:.5 C5:2 |
        B4:1 D5:1 G5:1 F#5:1 | E5:2 C#5:1 A4:1 | F#5:1.5 E5:.5 D5:1 B4:1 | C#5:2 E5:2 |
        C5:1 F5:1 A5:2 | B4:1 D5:1 G5:2 | F#5:1 A5:1 D5:2 | G5:1 F#5:1 E5:1 D5:1 |
        D5:1 F5:1 Bb5:2 | C5:1 E5:1 G5:1.5 F5:.5 | F#5:4 | A5:2 F#5:1 D5:1 |
        E5:1.5 G5:.5 B4:2 | D5:1.5 G5:.5 B4:2 | C#5:1 E5:1 A5:2 | G5:1 E5:1 C#5:1 A4:1 |`;
      b.line('trumpet', tune, { vel: 0.85 });
      b.line('horn', tune, { vel: 0.62, tr: -12 });
      b.fig('spic', '1 5 8 5 3 5 8 5', { low: 50, step: 0.5, vel: 0.45, accent: [1, 0.6, 0.8, 0.6] });
      b.pad('strings', { low: 50, high: 67, vel: 0.4 });
      b.pad('choir', { from: 8, low: 59, high: 76, vel: 0.55 });
      b.fig('contra', 'v1 - 1 -', { low: 43, step: 1, vel: 0.7, len: 0.9 });
      b.timp('9...5...', { 7: '9.5.9.99', 15: '9.9.9999', 19: '9.a.9.99' });
      for (const bar of [0, 8, 12]) { b.hit('bigdrum', 60, bar * 4, 3, 0.85); b.crash(bar * 4, 0.7); }
      b.swell(52, 4, 0.65); b.crash(56, 0.8);
      b.drums({ snare: '....9.......9..5', bigdrum: '9.....7.9.......', hat: '7575757575757575' }, { 7: { snare: '9.9.9.9.99999999' }, 15: { snare: '9.9.9.9.99999999' } }, { amp: 0.6 });
      b.fig('spic', '8 5 3 5', { low: 62, step: 0.25, vel: 0.32, len: 0.6 });
    },
    fight(b) {
      b.drums({ snare: '9..59..57..59.57', bigdrum: '9.......9.......' }, { 7: { snare: '9.9.9.9.99999999' }, 15: { snare: '9.9.9.9.99999999' } }, { amp: 0.75 });
      for (let bar = 0; bar < 20; bar++) { b.stab('lowbrass', bar * 4 + 2.5, 0.4, 0.55, { low: 45, n: 3 }); }
    },
  }),

  // a cover: the cello score's level 6 track, Urban Renewal (music.js), arranged for the chip. Same tune, same chords.
  T({
    id: 'renewal', name: 'Urban Renewal (16-bit)', cover: 'urban', bpm: 186, pulse: 186, beats: 4, bars: 16, level: 1.05,
    key: 'B minor', meter: '4/4', echo: { ms: 112, fb: 0.3, vol: 0.24 },
    desc: 'The cello score\'s level 6, on the chip: the city rebuilt in minor thirds, then a very fast circle of fifths, with square waves running for the exits.',
    chords: 'Bm | Dm | Fm | Abm | Bm | G | C#dim7 | F#7 | Em | A | D | G | C#dim7 | F#7 | Bm | F#7',
    base(b) {
      const tune = `
        F#4:1.5 D4:.5 B3:1 D4:1 | A4:1.5 F4:.5 D4:1 F4:1 | Ab4:1.5 F4:.5 C4:1 Ab3:1 | Eb4:1.5 B3:.5 Ab3:1 B3:1 |
        F#4:1.5 E4:.5 D4:1 B3:1 | G4:1.5 F#4:.5 D4:1 B3:1 | E4:1 G4:1 Bb3:1 C#4:1 | C#4:1 E4:1 F#4:1 A#3:1 |
        E4:1 G4:1 B3:1 G4:1 | E4:1 A4:1 C#4:1 A4:1 | F#4:1 A4:1 D4:1 A4:1 | D4:1 G4:1 B3:1 G4:1 |
        E4:1 G4:1 C#4:1 G4:1 | C#4:1 F#4:1 A#3:1 E4:1 | D4:1 F#4:1 B3:1 D4:1 | F#4:.5 E4:.5 C#4:.5 A#3:.5 F#4:2 |`;
      b.line('cello', tune, { vel: 0.85, tr: 12 });
      b.line('trumpet', tune, { at: 32, vel: 0.62, tr: 24, pan: 0.2 });
      b.line('square', tune, { vel: 0.3, tr: 24, leg: 0.6, pan: -0.25 });
      b.fig('spic', '1 3 5 8 5 3 5 3', { low: 54, step: 0.5, vel: 0.5, len: 0.7, accent: [1, 0.55, 0.75, 0.55] });
      b.fig('contra', '1 1 - 5 1 1 - 5', { low: 36, step: 0.5, vel: 0.8, len: 0.8 });
      for (const bar of [0, 8]) { b.stab('lowbrass', bar * 4, 0.5, 0.8, { low: 47, n: 3 }); b.crash(bar * 4, 0.75); }
      const F = { snare: '....9.......9.99', hat: '75757575757575..' };
      const G = { bigdrum: '9.....6.........', snare: '....9...........', hat: null };
      b.drums({ bigdrum: '9.....6.9.5.....', snare: '....9.......9..5', hat: '7575757575757575' }, { 3: F, 7: G, 11: F, 15: G }, { amp: 0.7 });
      // the cello track's tom fill, high to low, on the timpani
      b.timp('', { 7: '........iihhggff', 15: '........99887766' });
    },
    fight(b) {
      b.fig('spic', '8 5 3 5 8 3 5 3', { low: 62, step: 0.25, vel: 0.45, len: 0.6, accent: [1, 0.55, 0.75, 0.55] });
      const R = { snare: '9999999999999999', hat: null };
      b.drums({ bigdrum: '9.5.9.5.9.5.9.5.', snare: '....7..5....7.55', hat: '5353535353535353' }, { 3: R, 7: R, 11: R, 15: R }, { amp: 0.62 });
    },
  }),

  T({
    id: 'ride', name: 'The Long Ride Over', bpm: 84, pulse: 84, beats: 3, bars: 24, level: 0.85,
    key: 'A minor', meter: '3/4', echo: { ms: 224, fb: 0.48, vol: 0.36 },
    desc: 'Open country: a flute, then an oboe, over slow strings and a harp. Somewhere a horse is trotting.',
    chords: 'Am | F | C | G | Am | F | Dm | E | F | G | Am | Em | F | C | Dm | E | Am | F | C | G | F | Dm | E | E',
    base(b) {
      b.line('flute', `
        E5:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:3 | B4:1 D5:1 G5:1 | E5:1.5 D5:.5 C5:1 | A4:1 C5:1 F5:1 |
        E5:1.5 D5:.5 A4:1 | G#4:3 | A4:1 C5:1 E5:1 | D5:2 B4:1 | C5:1.5 B4:.5 A4:1 | B4:3 |`, { vel: 0.78 });
      b.line('oboe', `
        A5:2 G5:1 | E5:2 C5:1 | F5:1.5 E5:.5 D5:1 | B4:3 | E5:2 A5:1 | G5:1.5 F5:.5 C5:1 |
        E5:3 | D5:2 G4:1 | A4:1.5 C5:.5 F5:1 | F5:1.5 E5:.5 D5:1 | B4:1 G#4:1 E4:1 | _:3 |`, { at: 36, vel: 0.72 });
      b.pad('strings', { low: 52, high: 69, vel: 0.38 });
      b.fig('harp', '1 5 8 10 8 5', { low: 45, step: 0.5, vel: 0.36 });
      b.fig('contra', 'v1 - -', { low: 45, step: 1, vel: 0.5, len: 2.6 });
      b.fig('pizz', '1 - 5 - 8 -', { from: 12, low: 45, step: 0.5, vel: 0.38 });
      for (const [at, n] of [[22.5, 'B5'], [23, 'E6'], [58.5, 'B5'], [59, 'D6']]) b.hit('celesta', n, at, 1, 0.35);
      b.hit('timp', 'A2', 0, 3, 0.35);
    },
    fight(b) {
      b.timp('9a.', {}, { amp: 0.65 });
      b.fig('spic', '1 5 8 5 3 5', { low: 50, step: 0.5, vel: 0.4, len: 0.6 });
      b.drums({ snare: '7.5.5.' }, {}, { amp: 0.55 });
    },
  }),

  T({
    id: 'figure', name: 'A Small Figure on the Horizon', bpm: 112, pulse: 112, beats: 4, bars: 16, level: 0.92,
    key: 'C phrygian', meter: '4/4', echo: { ms: 240, fb: 0.5, vol: 0.34 },
    desc: 'Pizzicato with a flat second in it, a heartbeat on the timpani, an oboe asking a question and a horn answering.',
    chords: 'Cm | Db/C | Cm | Db/C | Ab | Bbm | Cm | G | Fm | Db | Ab | G7 | Cm | Db | Bdim7 | G7',
    base(b) {
      const step = (a, c, x, y) => ` ${a}:.5 ${a}:.5 ${c}:.5 ${a}:.5 ${x}:.5 ${a}:.5 ${y}:.5 ${a}:.5 |`;
      b.line('pizz', step('C3', 'Db3', 'C3', 'G2').repeat(4) + step('Ab2', 'Bb2', 'Eb3', 'C3') + step('Bb2', 'C3', 'F3', 'Db3') + step('C3', 'Db3', 'G3', 'Eb3') + step('G2', 'Ab2', 'D3', 'B2'), { vel: 0.62 });
      b.fig('pizz', '1 - 1 1 5 - 1 -', { from: 8, low: 43, step: 0.5, vel: 0.6 });
      b.line('oboe', `
        _:2 G4:1.5 Ab4:.5 | G4:3 _:1 | _:2 Eb5:1.5 D5:.5 | Db5:3 _:1 |
        C5:1 Eb5:1 Ab5:1.5 G5:.5 | F5:2 Db5:2 | Eb5:1.5 D5:.5 C5:2 | B4:4 |`, { vel: 0.72 });
      b.line('horn', `
        Ab4:1 C5:1 F5:2 | F5:1.5 Eb5:.5 Db5:2 | C5:1 Eb5:1 Ab5:2 | G5:2 F5:1 D5:1 |
        Eb5:4 | F5:2 Ab4:2 | D5:2 F5:1 Ab4:1 | G4:2 B4:1 D5:1 |`, { at: 32, vel: 0.78, tr: -12 });
      b.pad('ooh', { low: 55, high: 70, vel: 0.42 });
      b.pad('strlo', { low: 40, high: 55, n: 3, vel: 0.4 });
      b.pad('trem', { from: 12, low: 67, high: 80, n: 3, vel: 0.34 });
      b.timp('9.5.....', { 7: '9.5...5.', 15: '9.5.9.5.' }, { amp: 0.7 });
      b.hit('tam', 'C2', 0, 6, 0.3);
      b.swell(28, 4, 0.5);
      b.drums({ bigdrum: '9.....6.', snare: '....7..5', hat: '5555555555555555' }, { 7: { snare: '55779999' }, 15: { snare: '55779999' } }, { amp: 0.62 });
    },
    fight(b) {
      b.drums({ bigdrum: '9.....9.', snare: '....7..5' }, { 7: { snare: '55779999' }, 15: { snare: '55779999' } }, { amp: 0.75 });
      b.fig('spic', '1 b2 1 5 1 b2 1 3', { low: 48, step: 0.25, vel: 0.36, len: 0.6 });
    },
  }),

  T({
    id: 'mountain', name: 'Hide Like a Mountain', bpm: 126, pulse: 126, beats: 4, bars: 16, level: 1,
    key: 'G minor', meter: '4/4', echo: { ms: 176, fb: 0.42, vol: 0.3 },
    desc: 'A march for something very large walking very slowly. Trombones first, horns second, A flat on the way home.',
    chords: 'Gm | Gm | Eb | D | Gm | Cm | D | D | Eb | F | Bb | Gm | Cm | Ab | D | D7',
    base(b) {
      b.line('lowbrass', `
        G3:1.5 G3:.5 Bb3:1 D4:1 | D4:1.5 C4:.5 Bb3:1 A3:1 | G3:1.5 G3:.5 Bb3:1 Eb4:1 | D4:3 A3:1 |
        G3:1.5 G3:.5 Bb3:1 D4:1 | Eb4:1.5 D4:.5 C4:1 G3:1 | F#3:1 A3:1 D4:1 F#4:1 | A4:2 F#4:1 D4:1 |`, { vel: 0.85 });
      b.line('horn', `
        G4:1.5 G4:.5 Bb4:1 Eb5:1 | F4:1.5 A4:.5 C5:2 | D5:1.5 C5:.5 Bb4:1 F4:1 | G4:2 D5:2 |
        Eb5:1.5 D5:.5 C5:1 G4:1 | Ab4:1 C5:1 Eb5:2 | D5:2 F#4:1 A4:1 | C5:1 A4:1 F#4:1 D4:1 |`, { at: 32, vel: 0.85 });
      b.line('lowbrass', `
        Eb3:4 | F3:4 | Bb2:4 | G2:4 | C3:4 | Ab2:4 | D3:4 | D3:4 |`, { at: 32, vel: 0.55 });
      b.drums({ snare: '9...5.5.9...5.55', bigdrum: '9.......7.......', hat: '7575757575757575' }, { 7: { snare: '9.5.9.5.99999999' }, 15: { snare: '9.5.9.5.99999999' } }, { amp: 0.62 });
      b.timp('9...5...', {}, { amp: 0.8 });
      b.pad('strings', { low: 50, high: 67, vel: 0.4 });
      b.pad('ooh', { from: 8, low: 57, high: 72, vel: 0.5 });
      b.fig('contra', 'v1 - 5 -', { low: 43, step: 1, vel: 0.7 });
      b.crash(32, 0.7); b.crash(52, 0.65);
      b.fig('spic', '1 5 8 5', { low: 50, step: 0.25, vel: 0.32, len: 0.6 });
    },
    fight(b) {
      b.drums({ snare: '9595959595959599', bigdrum: '9...9...9...9...' }, {}, { amp: 0.6 });
      b.fig('spic', '1 5 8 5', { low: 50, step: 0.25, vel: 0.36, len: 0.6 });
    },
  }),

  T({
    id: 'fen', name: 'Something in the Fen', bpm: 66, pulse: 66, beats: 5, bars: 12, level: 0.85,
    key: 'D minor, mostly', meter: '5/4', echo: { ms: 240, fb: 0.6, vol: 0.42 },
    desc: 'A music box that has learned the wrong notes, a drone with a semitone stuck in it, a glass harmonica, and something lowing out in the dark.',
    chords: 'Dm | Eb | Dm | C#dim7 | Dm | Bb | Edim | A7 | Dm | Eb | Gm | C#dim7',
    base(b) {
      b.line('celesta', `
        D6:1 A5:1 G#5:1.5 _:1.5 | Eb6:1 Bb5:1 A5:2 _:1 | D6:1 F6:1 E6:.5 Eb6:.5 D6:1 _:1 | C#6:2 Bb5:1 G5:1 E5:1 |
        _:5 | _:2 F5:1 D5:1 Bb4:1 | Bb5:1.5 G5:.5 E5:1 _:2 | C#6:1 E6:1 G6:1 A5:2 |
        D6:1 A5:1 G#5:1.5 _:1.5 | Eb6:1 Bb5:1 A5:2 _:1 | G5:1 Bb5:1 D6:1 C#6:2 | _:5 |`, { vel: 0.6, leg: 0.6 });
      b.line('glass', 'A4:5 | Bb4:3 A4:2 | G#4:5 | A4:5 |', { at: 20, vel: 0.55, leg: 1 });
      for (let bar = 0; bar < 12; bar++) b.hit('contra', 'D2', bar * 5, 5, 0.55);
      b.hit('organ', 'D2', 0, 60, 0.32); b.hit('organ', 'A2', 0, 60, 0.22);
      for (const bar of [1, 9]) { b.hit('strlo', 'D3', bar * 5, 5, 0.45); b.hit('strlo', 'Eb3', bar * 5, 5, 0.45); }
      for (const bar of [2, 10]) { b.hit('trem', 'F5', bar * 5, 10, 0.32, { o: { a: 4 } }); b.hit('trem', 'F#5', bar * 5 + 1, 9, 0.3, { o: { a: 4 } }); }
      b.pad('ooh', { low: 50, high: 64, n: 3, vel: 0.33 });
      for (const at of [7, 27, 47]) b.hit('breath', 60 + (at % 3), at, 3, 0.5, { o: { a: 1.2 } });
      // lowing: a trombone note that sags a fifth, far off
      for (const at of [36, 56]) b.hit('lowbrass', 'A2', at, 2.5, 0.42, { pan: -0.4, o: { bend: [[0, 0], [0.4, 30], [2.2, -700]], a: 0.3 } });
      b.drums({ wood: '5....3..2.' }, { 1: { wood: '..4...3...' }, 3: { wood: '3..3..3...' }, 5: { wood: '.....5....' }, 7: { wood: '2.2.2.2.2.' }, 9: { wood: '..4...3...' }, 11: { wood: '3..3..3...' } }, { m: 81 });
      for (const bar of [3, 7, 11]) b.hit('timp', 'A2', bar * 5 + 4.5, 2, 0.45);
      b.hit('tam', 'D2', 0, 8, 0.35); b.hit('tam', 'D2', 40, 8, 0.3);
    },
    fight(b) {
      b.drums({ bigdrum: '9.5.......' }, {}, { amp: 0.75 });
      b.fig('spic', '1 b2 1 b2 1 b2 1 b2 1 b2', { low: 38, step: 0.5, vel: 0.42, len: 0.6 });
    },
  }),

  T({
    id: 'moss', name: 'Moss Grows Back', bpm: 64, pulse: 64, beats: 3, bars: 16, level: 0.78,
    key: 'F major', meter: '3/4', echo: { ms: 240, fb: 0.5, vol: 0.38 },
    desc: 'After. A flute, a harp, the choir humming under its breath. Nothing left to fight.',
    chords: 'F | C/E | Dm | Bb | F/A | Gm | C | F | Bb | F/A | Gm | Dm | Bb | C | F | F',
    base(b) {
      b.line('flute', `
        C5:2 A4:1 | G4:2 C5:1 | D5:1.5 C5:.5 A4:1 | D5:2 Bb4:1 | C5:2 F5:1 | D5:1.5 C5:.5 Bb4:1 | G4:1 C5:1 E5:1 | F5:3 |
        F5:1.5 D5:.5 Bb4:1 | C5:2 A4:1 | Bb4:1.5 A4:.5 G4:1 | A4:2 F4:1 | D5:2 F5:1 | E5:1.5 D5:.5 C5:1 | C5:3 | _:3 |`, { vel: 0.7 });
      b.fig('harp', '1 5 8 10 8 5', { low: 41, step: 0.5, vel: 0.34 });
      b.pad('strings', { low: 53, high: 69, vel: 0.33 });
      b.pad('ooh', { from: 8, low: 57, high: 72, n: 3, vel: 0.3 });
      b.fig('contra', 'v1 - -', { low: 41, step: 1, vel: 0.4, len: 2.7 });
      for (const [at, n] of [[23.5, 'F5'], [24, 'D6'], [44.5, 'F5'], [45, 'A5']]) b.hit('celesta', n, at, 1, 0.3);
    },
    fight(b) {
      b.fig('harp', '8 5 3 5 8 5', { low: 53, step: 0.5, vel: 0.32, len: 0.6 });
      b.timp('7..', {}, { amp: 0.4 });
    },
  }),

  T({
    id: 'wrath', name: 'Wrath of the Old Stone', bpm: 192, pulse: 192, beats: 4, bars: 24, level: 1.1,
    key: 'B minor', meter: '4/4', echo: { ms: 128, fb: 0.32, vol: 0.26 },
    desc: 'Everything at once: sixteenths in the strings, trumpets on top, the choir shouting, and a C major nobody wanted.',
    chords: 'Bm | G | Bm | F# | Bm | G | Em | F# | Em | C | Bm | G | Em | C#dim | F# | F#7 | Bm | C | Bm | C | G | A | F# | F#',
    base(b) {
      b.line('trumpet', `
        B4:1 B4:.5 D5:.5 F#5:2 | G5:1 F#5:.5 E5:.5 D5:2 | B4:1 B4:.5 D5:.5 F#5:1 B5:1 | A#5:2 F#5:2 |
        D5:1 C#5:.5 B4:.5 F#4:2 | G4:1 B4:1 D5:1 G5:1 | G5:1.5 F#5:.5 E5:1 B4:1 | C#5:2 A#4:2 |
        E5:2 G5:2 | G5:1.5 E5:.5 C5:2 | F#5:2 D5:1 B4:1 | D5:1 G5:1 B5:2 |
        B5:1 G5:1 E5:1 B4:1 | E5:2 G5:2 | F#5:3 C#5:1 | E5:1 C#5:1 A#4:1 F#4:1 |`, { vel: 0.88 });
      b.line('horn', `
        B3:4 | D4:4 | F#4:4 | F#4:4 | F#4:4 | D4:4 | E4:4 | F#4:4 | G4:4 | E4:4 | D4:4 | B3:4 | E4:4 | E4:4 | F#4:4 | E4:4 |`, { vel: 0.4 });
      b.line('lowbrass', `
        B2:1 _:.5 B2:.5 D3:1 F#3:1 | C3:1 _:.5 C3:.5 E3:1 G3:1 | B2:1 _:.5 B2:.5 D3:1 F#3:1 | C3:1 _:.5 C3:.5 G3:1 E3:1 |
        G2:1 B2:1 D3:1 G3:1 | A2:1 C#3:1 E3:1 A3:1 | F#3:4 | F#3:2 A#3:1 C#4:1 |`, { at: 64, vel: 0.95 });
      b.fig('spic', '1 8 5 8 3 8 5 8', { low: 47, step: 0.25, vel: 0.45, len: 0.7, accent: [1, 0.55, 0.75, 0.55] });
      b.fig('contra', '1 1 - 1 1 - 1 -', { low: 31, step: 0.5, vel: 0.75 });
      b.pad('choir', { to: 16, low: 57, high: 74, vel: 0.4 });
      for (let bar = 16; bar < 24; bar++) { b.stab('choir', bar * 4, 0.6, 0.8, { low: 57, o: { a: 0.02, r: 0.18 } }); b.stab('choir', bar * 4 + 1.5, 0.6, 0.7, { low: 57, o: { a: 0.02, r: 0.18 } }); }
      b.timp('9.5.9.5.', { 7: '9.9.9999', 15: '9999a.a.' }, { to: 16 });
      b.timp('9..9..9.', { 23: '99999999' }, { from: 16 });
      b.drums({ bigdrum: '9.9.9.9.', snare: '....9.......9...', hat: '7575757575757575' }, { 7: { snare: '....9...9.9.9999' }, 15: { snare: '....9...9.9.9999' } }, { amp: 0.7 });
      for (const bar of [0, 8, 16, 22]) b.crash(bar * 4, 0.75);
      // the old stone grinding: B held under everything (against the C and C#dim chords), and a semitone shiver up top
      for (let bar = 0; bar < 24; bar++) b.hit('strlo', 'B2', bar * 4, 4, 0.55);
      b.hit('trem', 'B5', 64, 32, 0.5); b.hit('trem', 'C6', 64, 32, 0.48); b.hit('trem', 'F5', 48, 16, 0.38); b.hit('trem', 'F#5', 48, 16, 0.36);
    },
    fight(b) {
      b.drums({ snare: '9595959595959599', hat: '7575757575757575' }, {}, { amp: 0.6 });
      for (let bar = 0; bar < 24; bar++) b.stab('trumpet', bar * 4 + 3.5, 0.35, 0.45, { low: 62, n: 3 });
    },
  }),

  T({
    id: 'sky', name: 'The Sky Falls In', bpm: 60, pulse: 60, beats: 4, bars: 12, level: 1,
    key: 'E minor', meter: '4/4', echo: { ms: 240, fb: 0.55, vol: 0.4 },
    desc: 'Something enormous going down slowly. A horn alone, then the whole choir, then the strings and trumpets carrying it out.',
    chords: 'Em | C | Am | B | Em | C | G | D | C | Am | B | B',
    base(b) {
      b.line('horn', 'B4:2 G4:1 E4:1 | E4:1 G4:1 C5:2 | C5:1.5 B4:.5 A4:2 | B4:2 D#5:2 |', { vel: 0.85 });
      const rest = `
        E5:2 D5:1 B4:1 | C5:2 E5:1 G5:1 | G5:1.5 F#5:.5 D5:2 | F#5:2 A5:1 F#5:1 |
        G5:2 E5:1 C5:1 | E5:1.5 D5:.5 C5:1 A4:1 | B4:2 D#5:2 | F#5:2 D#5:1 B4:1 |`;
      b.line('strings', rest, { at: 16, vel: 0.75 });
      b.line('trumpet', rest.split('|').slice(4).join('|'), { at: 32, vel: 0.72 });
      b.pad('choir', { low: 59, high: 78, vel: 0.62 });
      b.pad('ooh', { low: 45, high: 60, n: 3, vel: 0.5 });
      b.fig('contra', 'v1', { low: 45, step: 4, vel: 0.7, len: 0.98 });
      b.fig('lowbrass', '1', { from: 4, low: 40, step: 4, vel: 0.6, len: 0.98 });
      b.roll('timp', 12, 4, { v0: 0.15, v1: 0.8 });
      b.roll('timp', 40, 8, { v0: 0.2, v1: 0.9 });
      for (const bar of [0, 4, 8]) b.hit('bigdrum', 60, bar * 4, 3, 0.8);
      b.hit('tam', 'E2', 0, 8, 0.55); b.hit('tam', 'E2', 32, 8, 0.6);
      b.swell(12, 4, 0.55); b.swell(28, 4, 0.6);
      b.crash(16, 0.6); b.crash(32, 0.7);
    },
    fight(b) {
      b.timp('9.5.9.5.', {}, { amp: 0.7 });
      b.drums({ bigdrum: '9.......9.......' }, {}, { amp: 0.7 });
      b.fig('spic', '1 5 8 5', { low: 47, step: 0.25, vel: 0.36, len: 0.6 });
    },
  }),
];

// ---- rendering a stem to a seamless loop: the loop plus a tail (echo, releases) folded back over its start.
// step(n) renders n blocks and says whether it's done, so the page can spread it over frames if it has no worker.
export const TAIL = 3;
export function createStemRender(track, stem, bank) {
  const events = scoreTrack(track, stem);
  const r = createRender(bank, events, { seconds: track.seconds + TAIL, echo: track.echo, seed: hashStr(track.id) + (stem === 'fight' ? 991 : 0) });
  const loopFrames = Math.round(track.seconds * SR);
  return { step: n => r.step(n), result: () => ({ L: foldTail(r.L, loopFrames), R: foldTail(r.R, loopFrames), loopFrames }) };
}
export function renderStem(track, stem, bank) {
  const r = createStemRender(track, stem, bank);
  r.step();
  return r.result();
}
