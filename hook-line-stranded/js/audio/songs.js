// The score. All original. One four-note idea (5-1-2-3, "washed ashore") opens the title and comes back in every
// island's tune in that island's key, mode and band, then in full on the open sea.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = s => PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
export const midi = s => { const m = /^([A-G][#b]?)(-?\d)$/.exec(s); return pc(m[1]) + 12 * (+m[2] + 1); };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], 9: [0, 4, 7, 10, 14], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6] };
export function chord(s) {
  const [c, b] = s.split('/'), m = /^([A-G][#b]?)(.*)$/.exec(c), root = pc(m[1]);
  return { name: s, root, bass: b ? pc(b) : root, pcs: QUAL[m[2]].map(i => (root + i + 24) % 12) };
}
const near = (p, lo) => lo + ((p - lo) % 12 + 12) % 12; // lowest note of pitch class p at or above lo
const voicing = (c, lo, n) => { const v = c.pcs.map(p => near(p, lo)).sort((a, b) => a - b); while (v.length < n) v.push(v[v.length - c.pcs.length] + 12); return v.slice(0, n); };
// "A4/1.5 _/.5 C5/2t | ..." : note/beats, t = thirds of a beat, _ = rest, default 1
export const melody = s => s.split('|').map(bar => { let b = 0; return bar.trim().split(/\s+/).map(tok => { const [n, d = '1'] = tok.split('/'), dur = d.endsWith('t') ? parseInt(d) / 3 : +d, e = { b, d: dur, n }; b += dur; return e; }); });

const S = (chords, mel) => ({ chords: chords.split('|').map(s => s.trim()), mel: melody(mel) });

// arrangement helpers: every one pushes {b (beat), d (beats), i (instrument), m (midi), v (velocity)}
const arp = (ev, i, c, lo, pattern, step, v, d = 2) => { const n = voicing(c, lo, 6); pattern.forEach((k, x) => { if (k >= 0) ev.push({ b: x * step, d, i, m: n[k], v: v * (x % 2 ? 0.8 : 1) }); }); };
const strum = (ev, i, c, lo, n, b, v, up) => voicing(c, lo, n).forEach((m, k, a) => ev.push({ b: b + (up ? a.length - 1 - k : k) * 0.022, d: 1, i, m, v: v * (0.85 + 0.15 * Math.sin(k * 2.1)) }));
const pad = (ev, i, c, lo, n, d, v) => voicing(c, lo, n).forEach(m => ev.push({ b: 0, d, i, m, v }));
const hit = (ev, i, m, beats, v) => beats.forEach(b => Array.isArray(b) ? ev.push({ b: b[0], d: 0.5, i, m, v: v * b[1] }) : ev.push({ b, d: 0.5, i, m, v }));
const bassNote = (c, lo = 38) => near(c.bass, lo);

// Song: sections, a form, and an arranger called for each bar.
export const SONGS = {
  title: {
    level: 0.85, bpm: 72, beats: 4, form: ['intro', 'A', 'B', 'A2', 'outro'],
    A: S('D|A/C#|Bm7|G|D/F#|G|Em7|A', 'A4/1 D5/1 E5/.5 F#5/1.5 | E5/3 C#5/1 | D5/1 B4/1 A4/2 | B4/3 _/1 | A4/1 D5/1 F#5/2 | G5/1.5 F#5/.5 D5/2 | G5/1 F#5/.5 E5/.5 D5/2 | E5/3 _/1'),
    B: S('G|A|Bm|F#m|G|D/F#|Em7|A7sus4', 'B4/1 D5/1 G5/1.5 F#5/.5 | E5/3 C#5/1 | D5/1 F#5/1 B5/1.5 A5/.5 | F#5/3 _/1 | G5/1.5 F#5/.5 D5/1 B4/1 | A4/1 D5/1 F#5/2 | E5/1 D5/.5 E5/.5 G5/1 E5/1 | E5/2 D5/2'),
    band: { nylon: [0.3, -0.25, 0.25], piano: [0.4, 0.15, 0.4], strings: [0.17, 0, 0.6], bass: [0.3, 0, 0.05], fiddle: [0.12, 0.3, 0.6] },
    leads: ['piano'],
    arr(ev, { c, sec, lead }) {
      arp(ev, 'nylon', c, 50, [0, 2, 3, 4, 2, 3, 4, 3], 0.5, 0.62); ev.push({ b: 0, d: 4, i: 'bass', m: bassNote(c), v: 0.7 });
      if (sec !== 'intro') pad(ev, 'strings', c, 55, 3, 4, sec === 'A' ? 0.45 : 0.75);
      if (sec === 'A2') lead('fiddle', -12, 0.7);
    },
  },
  castaway: {
    level: 0.82, bpm: 98, beats: 4, swing: 0.07, form: ['intro', 'A', 'A', 'B', 'A2', 'outro'],
    A: S('G|C|G|D|G|C|D|G', 'D4/1 G4/.5 A4/.5 B4/1.5 G4/.5 | E5/1.5 D5/.5 C5/1 A4/1 | B4/1 D5/.5 B4/.5 G4/2 | A4/2.5 _/.5 B4/.5 A4/.5 | D4/1 G4/.5 A4/.5 B4/1.5 D5/.5 | E5/1.5 G5/.5 E5/1 C5/1 | D5/1 C5/.5 A4/.5 F#4/1 A4/1 | G4/3 _/1'),
    B: S('Em|Bm|C|G|Am|C|D|D7', 'E5/1.5 D5/.5 B4/2 | D5/1.5 B4/.5 F#4/2 | G4/.5 A4/.5 C5/1 E5/1.5 D5/.5 | B4/3 _/1 | C5/1 B4/.5 A4/.5 E4/1 A4/1 | G4/1 C5/1 E5/1 G5/1 | F#5/1.5 E5/.5 D5/1 A4/1 | C5/1 B4/.5 A4/.5 F#4/2'),
    band: { uke: [0.17, -0.35, 0.15], marimba: [0.34, 0.2, 0.25], kalimba: [0.32, 0.2, 0.3], nylon: [0.34, 0.15, 0.25], bass: [0.34, 0, 0.03], shaker: [0.1, 0.45, 0.1], hand: [0.13, -0.15, 0.1], flute: [0.1, -0.1, 0.4] },
    leads: ['marimba', 'nylon', 'kalimba'],
    arr(ev, { c, sec, bar, lead }) {
      strum(ev, 'uke', c, 60, 4, 0, 0.6); strum(ev, 'uke', c, 60, 4, 1.5, 0.5, true); strum(ev, 'uke', c, 60, 3, 2.5, 0.5, true); strum(ev, 'uke', c, 60, 4, 3, 0.45);
      const r = bassNote(c, 40); ev.push({ b: 0, d: 1, i: 'bass', m: r, v: 0.8 }, { b: 1.5, d: 1, i: 'bass', m: near((c.bass + 7) % 12, 40), v: 0.55 }, { b: 3, d: 1, i: 'bass', m: r, v: 0.6 });
      if (sec !== 'intro' && sec !== 'outro') { hit(ev, 'shaker', 60, [[0.5, 0.7], 1, [1.5, 0.6], [2.5, 0.7], 3, [3.5, 0.6]], 0.8); hit(ev, 'hand', bar % 2 ? 52 : 50, [0, [2.5, 0.7]], 0.7); }
      if (sec === 'A2') lead('flute', 12, 0.55);
    },
  },
  mangrove: {
    level: 0.95, bpm: 60, beats: 4, form: ['intro', 'A', 'B', 'A2', 'outro'],
    A: S('Am7|Am7|D9|Am7|F|C|E7|Am', 'E4/2t A4/1t B4/2t C5/4t A4/1 | G4/2t A4/1t E4/3 | F#4/2t A4/1t C5/2t E5/4t D5/1 | C5/2t A4/1t A4/3 | C5/2t A4/1t F4/2t A4/4t C5/1 | G4/2t E4/1t E4/3 | G#4/2t B4/1t D5/2t B4/4t G#4/1 | A4/3 _/1'),
    B: S('Dm7|Am7|Dm7|Am7|F|G|Am|E7', 'D5/2t F5/1t E5/2t D5/4t C5/1 | A4/3 _/1 | D5/2t F5/1t A5/2t G5/4t F5/1 | E5/3 _/1 | C5/2t D5/1t C5/2t A4/4t F4/1 | B4/2t D5/1t B4/2t G4/4t D4/1 | E4/2t A4/1t C5/3 | B4/2 G#4/2'),
    band: { steel: [0.34, -0.2, 0.25], reed: [0.1, 0.25, 0.5], fiddle: [0.11, 0.25, 0.5], bass: [0.36, 0, 0.05], frame: [0.2, 0.05, 0.2], brush: [0.09, 0.3, 0.15], strings: [0.1, 0, 0.6] },
    leads: ['reed', 'fiddle'],
    arr(ev, { c, sec, bar, lead }) {
      const n = voicing(c, 52, 5), t = 1 / 3; [[0, 0], [2 * t, 2], [1, 3], [1 + 2 * t, 1], [2, 4], [2 + 2 * t, 3], [3 + t, 2], [3 + 2 * t, 1]].forEach(([b, k], x) => ev.push({ b, d: 1, i: 'steel', m: n[k], v: x % 2 ? 0.42 : 0.62 }));
      ev.push({ b: 0, d: 2, i: 'bass', m: bassNote(c, 36), v: 0.8 }, { b: 2 + 2 * t, d: 1, i: 'bass', m: bassNote(c, 36) + (bar % 2 ? 7 : 0), v: 0.5 });
      if (sec !== 'intro') { hit(ev, 'frame', 60, [0, [2 + 2 * t, 0.5]], 0.6); hit(ev, 'brush', 60, [1, 3], 0.7); }
      if (sec === 'B' || sec === 'A2') pad(ev, 'strings', c, 48, 3, 4, 0.6);
    },
  },
  frostfang: {
    level: 0.56, bpm: 66, beats: 3, form: ['intro', 'A', 'B', 'A2', 'B', 'outro'],
    A: S('Em|C|G|D|Am|Em|C|B', 'B4/1 E5/1 F#5/1 | G5/2 E5/1 | D5/2 B4/1 | A4/3 | C5/1 E5/1 A5/1 | G5/2 F#5/1 | E5/1 G5/1 E5/1 | D#5/3'),
    B: S('G|D/F#|Em|C|G/B|Am7|Bsus4|B', 'D5/1 G5/1 A5/1 | A5/2 F#5/1 | G5/1 F#5/1 E5/1 | G5/2 E5/1 | D5/1 B4/1 D5/1 | C5/2 A4/1 | E5/3 | D#5/2 B4/1'),
    band: { piano: [0.32, -0.15, 0.5], glass: [0.17, 0.3, 0.7], strings: [0.18, 0, 0.7], fiddle: [0.12, 0.2, 0.65], bass: [0.18, 0, 0.1] },
    leads: ['glass', 'fiddle'],
    arr(ev, { c, sec, bar, lead }) {
      const n = voicing(c, 52, 4); ev.push({ b: 0, d: 3, i: 'piano', m: bassNote(c, 40), v: 0.55 }, { b: 1, d: 2, i: 'piano', m: n[1], v: 0.38 }, { b: 1.5, d: 2, i: 'piano', m: n[2], v: 0.34 }, { b: 2, d: 1, i: 'piano', m: n[3], v: 0.42 });
      pad(ev, 'strings', c, 48, 3, 3, sec === 'intro' ? 0.4 : sec[0] === 'B' ? 0.85 : 0.6);
      if (sec === 'A2') lead('piano', 0, 0.6);
      if (sec !== 'A' && bar % 4 === 3) ev.push({ b: 2, d: 1, i: 'glass', m: n[2] + 24, v: 0.35 });
    },
  },
  lantern: {
    level: 0.95, bpm: 78, beats: 4, key: -3, swing: 0.05, form: ['intro', 'A', 'B', 'A2', 'outro'],
    A: S('Gmaj9|D/F#|Em7|Cmaj7|G|Bm7|Am7|D7sus4', 'D4/1 G4/.5 A4/.5 B4/2 | A4/1.5 F#4/.5 D4/2 | E4/.5 G4/.5 B4/1 D5/1.5 B4/.5 | G4/1 E4/1 B4/2 | D5/1 B4/.5 A4/.5 G4/1 D5/1 | F#5/1.5 D5/.5 B4/2 | C5/.5 B4/.5 A4/1 E4/1 G4/1 | A4/3 _/1'),
    B: S('Em7|Bm7|Cmaj7|G|Em7|A7|Am7|D7', 'E5/1.5 D5/.5 B4/1 G4/1 | F#4/1 A4/1 D5/2 | E5/.5 D5/.5 C5/1 G4/1 E4/1 | D4/1 G4/1 B4/2 | E5/1 G5/.5 E5/.5 D5/1 B4/1 | C#5/2 E5/1 A4/1 | C5/1 E5/.5 C5/.5 A4/2 | F#4/1 A4/1 C5/1 D5/1'),
    band: { vibes: [0.13, -0.3, 0.4], koto: [0.36, 0.2, 0.35], flute: [0.12, 0.1, 0.6], bass: [0.36, 0, 0.03], brush: [0.1, 0.3, 0.1], wood: [0.06, -0.4, 0.3], strings: [0.1, 0, 0.6] },
    leads: ['koto', 'flute'],
    arr(ev, { c, sec, bar, lead }) {
      const n = voicing(c, 55, 4); n.forEach((m, k) => ev.push({ b: 0.03 * k, d: 2, i: 'vibes', m, v: 0.6 })); n.slice(1).forEach(m => ev.push({ b: 2.5, d: 1.5, i: 'vibes', m, v: 0.42 }));
      const r = bassNote(c, 40); ev.push({ b: 0, d: 1.5, i: 'bass', m: r, v: 0.8 }, { b: 1.5, d: 0.5, i: 'bass', m: r, v: 0.4 }, { b: 2, d: 1, i: 'bass', m: near((c.root + 7) % 12, 40), v: 0.6 });
      if (sec !== 'intro') { hit(ev, 'brush', 60, [1, 3, [2.5, 0.4]], 0.7); if (bar % 2) hit(ev, 'wood', 79, [3.5], 0.6); }
      if (sec === 'B') pad(ev, 'strings', c, 50, 3, 4, 0.6);
      if (sec === 'A2') lead('vibes', 12, 0.7);
    },
  },
  ember: {
    level: 0.58, bpm: 88, beats: 4, form: ['intro', 'A', 'B', 'A2', 'outro'],
    A: S('Cm|Ab|Eb|Bb|Fm|Cm|Ab|G', 'G4/1 C5/.5 D5/.5 Eb5/1.5 D5/.5 | C5/3 _/1 | Bb4/1 Eb5/.5 F5/.5 G5/1.5 F5/.5 | D5/3 _/1 | F5/1.5 Eb5/.5 C5/1 Ab4/1 | G4/1 C5/1 Eb5/2 | C5/1 D5/.5 C5/.5 Ab4/1 C5/1 | B4/3 _/1'),
    B: S('Eb|Bb|Cm|Ab|Fm|Cm|Ddim|G', 'G5/1.5 F5/.5 Eb5/2 | D5/1 F5/1 Bb5/2 | G5/1.5 F5/.5 Eb5/1 C5/1 | Eb5/3 _/1 | Ab4/1 C5/1 F5/1 Ab5/1 | G5/1.5 Eb5/.5 C5/2 | D5/1 F5/1 Ab5/1 F5/1 | D5/2 B4/2'),
    band: { marimba: [0.24, -0.25, 0.25], flute: [0.13, 0.15, 0.6], nylon: [0.32, 0.2, 0.3], bass: [0.34, 0, 0.05], hand: [0.22, 0.2, 0.2], taiko: [0.2, -0.1, 0.4], strings: [0.16, 0, 0.65], shaker: [0.08, 0.4, 0.1] },
    leads: ['flute', 'nylon'],
    arr(ev, { c, sec, bar, lead }) {
      const n = voicing(c, 48, 4), p = [0, 2, 1, 0, 2, 1, 0, 2]; p.forEach((k, x) => ev.push({ b: x / 2, d: 0.5, i: 'marimba', m: n[k], v: x % 3 ? 0.42 : 0.68 }));
      ev.push({ b: 0, d: 1.5, i: 'bass', m: bassNote(c, 36), v: 0.8 }, { b: 1.5, d: 1.5, i: 'bass', m: bassNote(c, 36), v: 0.55 }, { b: 3, d: 1, i: 'bass', m: near((c.root + 7) % 12, 36), v: 0.55 });
      hit(ev, 'hand', 45, [0, [1.5, 0.8], [3, 0.8]], 0.75); hit(ev, 'hand', 57, [[1, 0.4], [2.5, 0.5], [3.5, 0.45]], 0.7);
      if (sec !== 'intro') { pad(ev, 'strings', c, 48, 3, 4, sec === 'A' ? 0.5 : 0.8); if (bar % 4 === 0) hit(ev, 'taiko', 60, [0], 0.7); hit(ev, 'shaker', 60, [0.5, 1.5, 2.5, 3.5], 0.5); }
      if (sec === 'A2') lead('strings', -12, 0.5);
    },
  },
  open: {
    level: 0.8, bpm: 178, beats: 6, form: ['intro', 'A', 'B', 'A2', 'B', 'A', 'outro'],
    A: S('D|G|D|A|Bm|G|A|D', 'A4/2 D5/1 E5/1 F#5/2 | G5/2 F#5/1 D5/3 | F#5/2 E5/1 D5/2 B4/1 | A4/5 _/1 | B4/2 D5/1 F#5/3 | G5/2 B5/1 A5/2 G5/1 | E5/2 F#5/1 E5/2 C#5/1 | D5/5 _/1'),
    B: S('G|D|Em|A|G|D/F#|Em|A', 'B5/3 A5/2 G5/1 | F#5/3 A5/3 | G5/2 F#5/1 E5/2 B4/1 | C#5/3 E5/3 | D5/2 G5/1 B5/3 | A5/2 F#5/1 D5/3 | E5/2 F#5/1 G5/2 E5/1 | A5/5 _/1'),
    band: { nylon: [0.27, -0.25, 0.2], reed: [0.09, 0.25, 0.35], fiddle: [0.11, 0.1, 0.45], flute: [0.1, -0.1, 0.5], bass: [0.32, 0, 0.04], strings: [0.15, 0, 0.6], frame: [0.24, 0, 0.2], horns: [0.1, 0, 0.5], shaker: [0.07, 0.4, 0.1] },
    leads: ['fiddle', 'reed'],
    arr(ev, { c, sec, bar, lead, full }) {
      arp(ev, 'nylon', c, 50, [0, 2, 3, 4, 3, 2], 1, 0.6); ev.push({ b: 0, d: 3, i: 'bass', m: bassNote(c, 38), v: 0.8 }, { b: 3, d: 3, i: 'bass', m: near((c.root + 7) % 12, 38), v: 0.55 });
      if (sec !== 'intro') pad(ev, 'strings', c, 50, 3, 6, full ? 0.9 : 0.5);
      if (sec === 'A2') lead('flute', 12, 0.7);
      if (full && sec !== 'outro') { hit(ev, 'frame', 60, [0, [3, 0.7], [5, 0.4]], 0.8); hit(ev, 'shaker', 60, [0, 1, 2, 3, 4, 5], 0.6); if (sec[0] === 'B') { pad(ev, 'horns', c, 50, 2, 5.5, 0.7); lead('reed', -12, 0.5); } }
    },
  },
};
SONGS.sail = { ...SONGS.open, level: 0.8, bpm: 200, full: true, leads: ['fiddle'], form: ['intro', 'A', 'A2', 'B', 'A', 'B', 'outro'] };

// A calm piece as a list of bars of events (null past the end). variation picks the lead instrument.
export function compile(id, variation = 0) {
  const s = SONGS[id], bars = [], key = s.key || 0, first = s.leads[variation % s.leads.length];
  const add = (name, secBars, tune) => {
    const src = s[name[0]] && name !== 'intro' && name !== 'outro' ? s[name[0]] : s.A;
    for (let k = 0; k < secBars; k++) {
      const last = name === 'outro', i = last ? 4 + k : k, ev = [], c = chord(src.chords[i]);
      const play = (inst, shift, v) => src.mel[i].forEach(({ b, d, n }) => { if (n !== '_') ev.push({ b, d: d * 0.95, i: inst, m: midi(n) + shift, v: v * (b === 0 ? 1 : 0.88) }); });
      s.arr(ev, { c, sec: name, bar: k, lead: play, full: s.full });
      if (tune) play(first, 0, 0.85);
      bars.push(ev);
    }
  };
  for (const f of s.form) add(f, f === 'intro' || f === 'outro' ? 4 : 8, f !== 'intro' && f !== 'outro');
  const c = chord(s.A.chords[0]), end = []; voicing(c, 50, 4).forEach((m, k) => end.push({ b: k * 0.12, d: s.beats, i: Object.keys(s.band)[0], m, v: 0.5 })); end.push({ b: 0, d: s.beats, i: 'bass', m: bassNote(c), v: 0.6 }); bars.push(end);
  for (const b of bars) for (const e of b) { if (!/shaker|brush|frame|taiko|wood|hand/.test(e.i)) e.m += key; if (s.swing && Math.abs(e.b % 1 - 0.5) < 0.05) e.b += s.swing; }
  return { id, level: s.level, bpm: s.bpm, beats: s.beats, band: s.band, length: bars.length, bar: i => bars[i] || null };
}

// ---- music that answers the game: intensity 0..1 decides which layers play
const ROOT = { castaway: 4, mangrove: 9, frostfang: 4, lantern: 1, ember: 0, open: 11 }; // minor keys close to each island's tune
export function fight(where = 'castaway') {
  const r = ROOT[where] ?? 4, cyc = [[0, 'm'], [0, 'm'], [8, ''], [8, ''], [3, ''], [3, ''], [10, ''], [7, '']];
  const name = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  return {
    id: 'fight', bpm: 132, beats: 4, length: Infinity, reactive: true,
    band: { bass: [0.36, 0, 0.03], frame: [0.26, 0.1, 0.15], hand: [0.17, -0.3, 0.12], spic: [0.27, 0.2, 0.3], taiko: [0.3, -0.1, 0.3], strings: [0.18, 0, 0.5], horns: [0.19, 0.05, 0.45], shaker: [0.09, 0.4, 0.05] },
    bar(i, x = 0) {
      const [iv, q] = cyc[i % 8], c = chord(name[(r + iv) % 12] + q), ev = [], b = bassNote(c, 36), n = voicing(c, 55, 4);
      hit(ev, 'bass', b, [0, [0.5, 0.6], [1, 0.75], [1.5, 0.6], [2, 0.9], [2.5, 0.6], [3, 0.75], [3.5, 0.65]], 0.75); hit(ev, 'frame', 60, [0, [1.5, 0.7], [3, 0.8]], 0.8); hit(ev, 'shaker', 60, [0.5, 1.5, 2.5, 3.5], 0.5);
      if (x > 0.22) [0, 2, 1, 2, 3, 2, 1, 2].forEach((k, j) => ev.push({ b: j / 2, d: 0.4, i: 'spic', m: n[k], v: j % 4 ? 0.55 : 0.85 }));
      if (x > 0.42) { hit(ev, 'hand', 47, [[0.75, 0.6], 1, [1.75, 0.6], 2.5, [3.25, 0.6], 3.5], 0.75); pad(ev, 'strings', c, 48, 3, 4, 0.7); }
      if (x > 0.6) { hit(ev, 'taiko', 60, i % 4 === 3 ? [0, 2, 2.5, 3, 3.5] : [0, [2.5, 0.75]], 0.85); [0.25, 0.75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.75].forEach((t, j) => ev.push({ b: t, d: 0.3, i: 'spic', m: n[(j * 2 + 1) % 4], v: 0.42 })); }
      if (x > 0.8 && i % 2 === 0) { ev.push({ b: 0, d: 3.6, i: 'horns', m: near(c.root, 48), v: 0.85 }, { b: 0, d: 3.6, i: 'horns', m: near(c.pcs[2], 48), v: 0.7 }); }
      return ev;
    },
  };
}
const JIG = {
  A: S('D|D|G|A|D|G|A|D', 'F#5 A5 F#5 D5 E5 F#5 | D5/2 A4 A4 B4 D5 | G5 F#5 G5 B5 A5 G5 | E5/2 C#5 E5/3 | F#5 A5 F#5 D5 E5 F#5 | G5 F#5 E5 D5 B4 G4 | A4 C#5 E5 G5 F#5 E5 | D5/3 D5/2 _'),
  B: S('Bm|Bm|G|D|Em|G|A|A', 'B5/2 F#5 D5 F#5 B5 | A5/2 F#5 D5/3 | G5 A5 B5 G5 D5 B4 | A4 D5 F#5 A5/3 | G5/2 E5 B4 E5 G5 | B5/2 G5 D5/3 | E5 F#5 G5 A5 G5 E5 | C#5 E5 A5 E5/3'),
};
export function tournament() {
  return {
    id: 'tournament', bpm: 336, beats: 6, length: Infinity, reactive: true,
    band: { fiddle: [0.12, 0.15, 0.3], flute: [0.1, -0.2, 0.35], reed: [0.07, 0.3, 0.2], nylon: [0.24, -0.3, 0.1], bass: [0.38, 0, 0.03], frame: [0.28, 0, 0.12], hand: [0.17, -0.2, 0.1], taiko: [0.32, 0, 0.25], shaker: [0.09, 0.4, 0.05], horns: [0.12, 0, 0.4], spic: [0.14, 0.1, 0.2] },
    bar(i, x = 0) {
      const p = i % 40, sec = p < 16 ? 'A' : p < 32 ? 'B' : null, k = i % 8, src = JIG[sec || 'A'], c = chord(src.chords[k]), ev = [];
      strum(ev, 'nylon', c, 52, 4, 0, 0.7); strum(ev, 'nylon', c, 57, 3, 2, 0.42, true); strum(ev, 'nylon', c, 52, 4, 3, 0.6); strum(ev, 'nylon', c, 57, 3, 5, 0.42, true);
      ev.push({ b: 0, d: 3, i: 'bass', m: bassNote(c, 38), v: 0.85 }, { b: 3, d: 2, i: 'bass', m: near((c.root + 7) % 12, 38), v: 0.65 });
      hit(ev, 'frame', 60, [0, [2, 0.4], [3, 0.75], [5, 0.45]], 0.75); hit(ev, 'shaker', 60, [0, [1, 0.6], [2, 0.6], 3, [4, 0.6], [5, 0.6]], 0.6);
      const tune = (inst, sh, v) => src.mel[k].forEach(({ b, d, n }) => { if (n !== '_') ev.push({ b, d: d * 0.8, i: inst, m: midi(n) + sh, v: v * (b % 3 ? 0.82 : 1) }); });
      if (sec) { tune(p % 16 < 8 ? 'fiddle' : 'flute', 0, 0.85); if (p % 16 >= 8) tune('fiddle', -12, 0.6); } else pad(ev, 'reed', c, 57, 3, 5.4, 0.6);
      if (x > 0.35) hit(ev, 'hand', 48, [0, 1, 2, 3, 4, 5].map(b => [b, b % 3 ? 0.55 : 1]), 0.7);
      if (x > 0.55) { hit(ev, 'taiko', 60, [0, [3, 0.7]], 0.8); const n = voicing(c, 55, 4); [0, 1, 2, 3, 2, 1].forEach((j, b) => ev.push({ b, d: 0.7, i: 'spic', m: n[j], v: b % 3 ? 0.5 : 0.8 })); }
      if (x > 0.78) pad(ev, 'horns', c, 48, 2, 5, 0.75);
      return ev;
    },
  };
}
export const piece = (id, { variation = 0, where } = {}) => id === 'fight' ? fight(where) : id === 'tournament' ? tournament() : compile(id, variation);

// landing fanfares, in the key of the place. beats at 1 = one second
const KEY = { title: 2, castaway: 7, mangrove: 9, frostfang: 4, lantern: 4, ember: 3, open: 2 };
export function fanfare(kind, where) {
  const k = 60 + (KEY[where] ?? 7) - ((KEY[where] ?? 7) > 7 ? 12 : 0), ev = [], n = (b, i, m, v = 0.8, d = 0.5) => ev.push({ b, i, m: k + m, v, d });
  if (kind === 'junk') { n(0, 'reed', -5, 0.8, 0.22); n(0.26, 'reed', -6, 0.8, 0.22); n(0.52, 'reed', -7, 0.85, 0.55); n(0, 'bass', -17, 0.7); n(0.52, 'bass', -19, 0.8); ev.push({ b: 1.12, i: 'wood', m: 72, v: 0.8, d: 0.1 }, { b: 1.24, i: 'wood', m: 67, v: 0.7, d: 0.1 }); }
  if (kind === 'common') [7, 12, 16].forEach((m, i) => n(i * 0.12, 'kalimba', m, 0.7 + i * 0.08));
  if (kind === 'uncommon') { [7, 12, 14, 16, 19].forEach((m, i) => n(i * 0.11, 'kalimba', m, 0.75)); [0, 4, 7].forEach(m => n(0.44, 'nylon', m, 0.6)); }
  if (kind === 'rare') { [7, 12, 14, 16].forEach((m, i) => { n(i * 0.14, 'nylon', m, 0.85); n(i * 0.14, 'glass', m + 12, 0.5); }); [0, 4, 7, 12].forEach(m => n(0.56, 'strings', m, 0.8, 1.6)); [19, 24, 28].forEach((m, i) => n(0.7 + i * 0.1, 'glass', m, 0.55)); n(0.56, 'frame', 0, 0.8); n(0.56, 'bass', -24, 0.8); }
  if (kind === 'legendary') {
    [7, 12, 14, 16].forEach((m, i) => { n(i * 0.3, 'horns', m - 12, 0.85, i === 3 ? 0.9 : 0.24); n(i * 0.3, 'glass', m + 12, 0.45); }); ev.push({ b: 0, i: 'taiko', m: 60, v: 0.7, d: 1 }, { b: 0.9, i: 'taiko', m: 60, v: 1, d: 1 }, { b: 1.9, i: 'taiko', m: 60, v: 1, d: 1 }, { b: 3.4, i: 'taiko', m: 60, v: 1, d: 1 });
    [0, 4, 7].forEach(m => n(0.9, 'strings', m, 0.8, 0.9)); [-3, 5, 9].forEach(m => n(1.9, 'strings', m, 0.85, 1.3)); [-3 + 12, 5].forEach(m => n(1.9, 'horns', m, 0.8, 1.2)); [0, 4, 7, 12].forEach(m => n(3.4, 'strings', m, 0.95, 2.4)); [0, 7, 4].forEach(m => n(3.4, 'horns', m, 0.8, 2)); [12, 16, 19, 24, 28, 31].forEach((m, i) => n(3.4 + i * 0.09, 'glass', m, 0.55)); n(0.9, 'bass', -24, 0.8); n(1.9, 'bass', -19, 0.8); n(3.4, 'bass', -24, 0.9);
  }
  return ev;
}
export const FANFARE_BAND = { kalimba: [0.26, 0.1, 0.35], nylon: [0.34, -0.15, 0.3], glass: [0.17, 0.25, 0.6], strings: [0.17, 0, 0.6], horns: [0.16, 0, 0.45], taiko: [0.36, 0, 0.3], frame: [0.28, 0, 0.2], bass: [0.34, 0, 0.05], reed: [0.15, 0, 0.25], wood: [0.14, 0.1, 0.2] };
