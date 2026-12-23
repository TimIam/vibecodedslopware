// The score of Snowbody's Safe. All of it is original. One small idea runs through everything: a step up, a leap to a cheeky
// raised fourth, and home ("Snow-bo-dy's sa-afe"). The menu whistles it, Maple Court marches to it, the endings shout or sigh it.
// music-score.js explains the notation. `from` (the number after the instrument) is the intensity at which a part joins in.
import { section } from './music-score.js';

const bars = (...a) => a.join(' | ');

/* ---------- menu: a whistled stroll, F major, swung ---------- */
function menu() {
  const A = 'F F/A Gm7 C7 Bb F/C', s = section('menu', { bpm: 106, swing: 0.3, chords: `${A} G7,C7 F,C7 ${A} G7,C7 F  Dm A7 Dm D7 Gm F/C G7 C7  ${A} G7,C7 F` });
  const head = 'A4.2 C5 D5 B4 C5.3 | r.2 A4 C5 F5.2 D5.2 | Bb4.2 D5 Eb5 C#5 D5.3 | r.2 Bb4 D5 G5.2 E5.2 | F5.3 D5 Bb4.2 D5.2 | C5.3 A4 F4.2 A4.2', one = head + ' | B4.2 D5 B4 C5.3 Bb4 | A4.4 r.4', two = head + ' | B4.2 D5 F5 E5.3 G5 | F5.6 r.2';
  const bridge = 'D5.4 F5.3 E5 | E5.3 C#5 A4.4 | A4 D5 F5 A5 G5.2 F5.2 | F#5.6 r.2 | G5.4 Bb5.3 A5 | A5.3 F5 C5.4 | B4.2 D5.2 F5.2 D5.2 | E5.4 C5.2 Bb4.2';
  s.line('whistle', 0, one, { up: 12, v: 0.72 }).line('whistle', 0, two, { at: 8, up: 12, v: 0.76 }).line('accordion', 0, bridge, { at: 16, v: 0.75 }).line('trumpet', 0, two, { at: 24, v: 0.8 }).line('whistle', 0, two, { at: 24, up: 12, v: 0.7 });
  s.under('clarinet', 0, two, { at: 8, v: 0.6 }).under('clarinet', 0, bridge, { at: 16, v: 0.62 }).under('horn', 0, two, { at: 24, v: 0.6 });
  s.bass('bass', 0, 'R - . . 5 - . . | R - . . 5 - . a', { v: 0.8, mid: 41 }).bass('tuba', 0, 'R - . . 5 - . .', { at: 16, v: 0.62, legato: 0.6 });
  s.comp('pizz', 0, '. . x . . . x o | . . x . . . x .', { lo: 57, hi: 74, n: 3, v: 0.9 });
  s.hit('celesta', 0, [[1, 0, 0.5, 'C6', 1], [1, 1, 0.5, 'F6', 1], [3, 0, 0.5, 'E6', 1], [3, 1, 0.5, 'G6', 1], [7, 4, 0.5, 'C6', 1], [7, 5, 0.55, 'E6', 1], [7, 6, 0.6, 'G6', 2], [9, 0, 0.5, 'A5', 1], [9, 1, 0.5, 'C6', 1], [11, 0, 0.5, 'Bb5', 1], [11, 1, 0.5, 'E6', 1], [15, 4, 0.5, 'A5', 1], [15, 5, 0.5, 'C6', 1], [15, 6, 0.6, 'F6', 2]]);
  s.arp('celesta', 0, '0 2 1 3 2 1 3 2', { at: 16, to: 24, lo: 72, hi: 93, v: 0.42, name: 'celesta bridge' }).arp('glock', 0, '. . . . 2 . 3 .', { at: 24, lo: 77, hi: 96, v: 0.4 });
  s.pad('choir', 0, { at: 16, to: 24, lo: 53, hi: 72, v: 0.55 }).pad('strings', 0, { at: 24, lo: 55, hi: 74, v: 0.5 });
  s.drum('brush', 0, '. . x . . . x . | . . x . . . x o', { at: 4, v: 0.75 }).drum('swish', 0, 'x - - - x - - -', { at: 8, v: 0.8 }).drum('drum', 0, 'o . . . . . . .', { at: 16, v: 0.6 }).drum('sleigh', 0, 'x . o . x . o .', { at: 16, v: 0.62 }).drum('wood', 0, '. . . . . . . . | . . . . . o . x', { at: 8, to: 16, v: 0.7 });
  return s;
}

/* ---------- what all the levels share ---------- */
// One left. Almost everything stops: a heart, a held breath and what is left of the tune. Parts creep back as it drags on.
function lastStand({ bpm, bar = 8, pulse = 2, chords, tune, lead = 'celesta', up = 0, extra }) {
  const s = section('last', { bpm, bar, pulse, chords }), even = bar === 8;
  s.drum('heart', 0, even ? 'X o . . X o . .' : 'X o . . . .', { v: 1 }).line(lead, 0, tune, { v: 0.62, up }).pad('strings', 0, { n: 2, lo: 67, hi: 81, v: 0.4 }).pad('trem', 0.55, { n: 2, lo: 50, hi: 64, v: 0.5 });
  s.bass('bass', 0.4, even ? 'R - . . . . . .' : 'R - . . . .', { v: 0.6 }).comp('pizz', 0.7, even ? '. . o . . . o o' : '. . o . o .', { n: 2, lo: 55, hi: 69 }).drum('tick', 0.1, even ? '. . o . . . o .' : '. . . o . .', { v: 0.8 }).drum('snare', 0.85, even ? 'o o o o o o o o' : 'o o o o o o', { v: 0.5 });
  s.start('timp', [[0, 0, 0.7, at(chords), 4]]); extra?.(s); return s;
}
const ROOT = { C: 'C3', D: 'D3', E: 'E3', F: 'F2', G: 'G2', A: 'A2', B: 'B2' }, at = c => ROOT[c.trim()[0]];

// Endings, written in C and moved into the key the level was in
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const move = (text, k) => text.replace(/([A-G])([#b]?)(?=[^A-G]|$)/g, (_, n, a) => NAMES[(((pc[n] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + k) % 12) + 12) % 12]);
function endings(k, lead, colour) {
  const T = (n, o = 0) => 48 + ((k + n) % 12 + 12) % 12 - (((k + n) % 12 + 12) % 12 > 7 ? 12 : 0) + o, mk = (id, bpm, chords, end) => section(id, { bpm, chords: move(chords, k), loop: false, end });
  const thump = (s, list) => s.hit('timp', 0, list.map(([b, e, n, v = 0.8]) => [b, e, v, T(n), 4])), out = {};
  {
    const s = out['round-won'] = mk('round-won', 138, 'C F,G C C', 26), t = 'E5.2 G5 A5 F#5 G5.3 | A5.2 C6 A5 G5.2 B5.2 | C6.6 r.2';
    s.line(lead, 0, t, { up: k, v: 0.85 }).under('trumpet', 0, t, { up: k, v: 0.75 }).line('glock', 0, t, { up: k + 12, v: 0.55, lead: false }).pad('bones', 0, { to: 3, lo: 50, hi: 67, v: 0.7 }).comp('pizz', 0, '. . x . . . x . | . . x . . . x . | x . x . X . . .', { to: 3 });
    s.bass('tuba', 0, 'R - . . 5 - . . | R - . . R - . . | R - 5 - R - - -', { to: 3 }).drum('snare', 0, 'x . o o x . o . | x . o o x o o o | X . . . . . . .', { to: 3 }).drum('drum', 0, 'x . . . x . . . | x . . . x . . . | X . . . . . . .', { to: 3 }).drum('sleigh', 0, 'x . x . x . x .', { to: 3 }).start('crash', [[0, 0, 0.6], [2, 0, 0.9]]); thump(s, [[0, 0, 0], [1, 4, 7], [2, 0, 0, 0.95], [2, 2, 7, 0.6], [2, 4, 0, 0.9]]);
  }
  {
    const s = out['round-lost'] = mk('round-lost', 112, 'Cm Ab,G7 Cm Cm', 27), t = 'Eb5.2 G5 Ab5 F#5 G5.3 | Eb5.2 C5.2 B4.2 D5.2 | C5.5 r.3';
    s.line('trumpet', 0, t, { up: k, v: 0.68 }).under('clarinet', 0, t, { up: k, v: 0.6 }).comp('pizz', 0, '. . x . . . x . | . . o . . . o . | o . . . . . . .', { to: 3 }).pad('strings', 0, { to: 3, lo: 53, hi: 70, v: 0.45 });
    s.bass('tuba', 0, 'R - . . 5 - . . | R - . . R - . . | R - . . . . . .', { to: 3, v: 0.65 }).hit('tuba', 0, [[2, 5, 0.6, T(7) - 12, 1], [2, 6, 0.75, T(0) - 12, 3]], { name: 'tuba sigh' }).drum('brush', 0, '. . x . . . x . | . . x . . . x . | . . . . . . . .', { to: 3 }).drum('drum', 0, '. . . . . . . . | . . . . . . . . | . . . . . . x .', { to: 3 });
  }
  {
    const s = out.draw = mk('draw', 120, 'C F Gsus4 Gsus4', 24), t = 'E5.2 G5 A5 F#5 G5.3 | A5.2 C6 A5 E5 F5.3 | r.2 F#5 G5.5';
    s.line('celesta', 0, t, { up: k, v: 0.7 }).under('clarinet', 0, t, { up: k, v: 0.6 }).comp('pizz', 0, '. . x . . . x . | . . x . . . x . | o . . . . . . .', { to: 3 }).bass('bass', 0, 'R - . . 5 - . . | R - . . 5 - . . | R - - - . . . .', { to: 3 }).drum('wood', 0, '. . . . . . . . | . . . . . . . . | . . . . . . x x', { to: 3 }).pad('glass', 0, { to: 3, lo: 60, hi: 76, v: 0.5 });
  }
  {
    const s = out['match-won'] = mk('match-won', 134, 'C Am,D7 F,G7 Ab,Bb C C', 45), t = 'E5.2 G5 A5 F#5 G5.3 | C6.3 A5 F#5.2 A5.2 | A5.2 F5 A5 G5.2 B5.2 | C6.3 Eb6 D6.2 Bb5.2 | C6.8 | C6.3 r.5';
    s.line(lead, 0, t, { up: k, v: 0.88 }).line('trumpet', 0, t, { up: k, v: 0.75, lead: false }).under('horn', 0, t, { up: k > -4 ? k - 12 : k, v: 0.8 }).line('glock', 0, t, { up: k + 12, v: 0.55, lead: false }).pad('bones', 0, { to: 5, lo: 50, hi: 67, v: 0.8 }).pad('choir', 0, { to: 5, lo: 55, hi: 74, v: 0.75 }).pad('trem', 0, { to: 5, lo: 60, hi: 79, v: 0.7 });
    s.bass('tuba', 0, 'R - . R 5 - R . | R - . R R - R . | R - . R R - R . | R - . R R - R . | R - 5 - R - 5 - | R - . . . . . .', { v: 0.85 }).comp('bones', 0, '. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | X - . . . . . .', { lo: 50, hi: 67, name: 'last chord' }).comp('pizz', 0, '. . x . . . x x', { to: 4 }).arp(colour, 0, '0 1 2 3 4 3 2 1', { at: 4, to: 5, lo: 72, hi: 90, v: 0.6, name: 'sparkle' });
    s.drum('snare', 0, 'x . o o x . o o | x . o o x . x x | x . o o x . o o | x o x o x o x o | x o o o x o o o | X . . . . . . .').drum('drum', 0, 'x . . . x . . . | x . . . x . . . | x . . . x . . . | x . x . x . x . | X . . . x . . . | X . . . . . . .').drum('sleigh', 0, 'x . x . x . x .', { to: 5 }).start('crash', [[0, 0, 0.7], [4, 0, 0.9], [5, 0, 0.9]]).start('swell', [[2, 6.2, 0.7]]);
    thump(s, [[0, 0, 0], [0, 4, 7], [1, 0, 9 - 12], [1, 4, 2], [2, 0, 5], [2, 4, 7], [3, 0, 8 - 12], [3, 4, 10 - 12], [4, 0, 0, 0.95], [4, 4, 7, 0.7], [4, 6, 0, 0.7], [5, 0, 0, 1]]);
  }
  {
    const s = out['match-lost'] = mk('match-lost', 94, 'C Fm C/G,G7 C C', 36), t = 'E5.2 G5 A5 F#5 G5.3 | Ab5.3 F5 C5.4 | E5.2 C5.2 D5.2 B4.2 | C5.7 r';
    s.line('clarinet', 0, t, { up: k, v: 0.66 }).line('celesta', 0, t, { up: k + (k > 0 ? 0 : 12), v: 0.42, lead: false }).pad('strings', 0, { to: 4, lo: 53, hi: 72, v: 0.55 }).pad('choir', 0, { at: 1, to: 4, lo: 50, hi: 69, v: 0.45 }).comp('pizz', 0, '. . x . . . x .', { to: 3 });
    s.bass('bass', 0, 'R - . . 5 - . . | R - . . 5 - . . | R - . . R - . . | R - - - - - . . | . . . . . . . .', { v: 0.7 }).hit('celesta', 0, [[3, 4, 0.4, T(7, 24), 1], [3, 5, 0.42, T(4, 24), 1], [3, 6, 0.45, T(12, 24), 4]], { name: 'last word' }).hit('tuba', 0, [[3, 7, 0.5, T(7) - 12, 1], [4, 0, 0.6, T(0) - 12, 3]]);
  }
  return out;
}

/* ---------- Maple Court: a caper march for people behind hedges, G minor ---------- */
function maple() {
  const a = bars('G4.2 Bb4 D5 C#5 D5.3', 'G5.3 F5 D5.4', 'C5.2 Eb5 G5 F#5 G5.3', 'F#5.3 D5 A4.4', 'G4.2 Bb4 D5 C#5 D5.3', 'Bb5.3 G5 Eb5.2 G5.2', 'A5.2 G5.2 F#5.2 D5.2', 'G5.3 D5 G4.2 r.2');
  const b = bars('G3.3 A3 Bb3.2 D4.2', 'C4.3 A3 F3.4', 'G3.3 Bb3 Eb4.2 D4.2', 'C4.2 A3.2 F#3.4', 'Bb3.3 C4 D4.2 G4.2', 'Eb4.3 D4 C4.4', 'C#4.2 E4.2 D4.2 C4.2', 'Bb3.3 A3 G3.4');
  const c = bars('D5.2 F5.2 Bb5.3 A5', 'A5.3 G5 F5.2 Eb5.2', 'G5.3 F5 Eb5.2 G5.2', 'F5.6 r.2', 'D5.2 G5.2 Bb5.3 A5', 'G5.3 E5 C5.2 E5.2', 'Eb5.4 G5.4', 'F#5.6 r.2');
  const A = 'Gm Gm Cm D7 Gm Eb Am7b5,D7 Gm', B = 'Gm F Eb D7 Gm Cm A7,D7 Gm', C = 'Bb F7 Eb Bb Gm C7 Cm D7';
  const prep = section('prep', { bpm: 126, chords: 'Gm Gm Cm Cm Gm Eb D7 D7' });
  prep.drum('tick', 0, 'x . . . x . . .').drum('tock', 0, '. . x . . . x .').bass('bass', 0, 'R . . . 5 . . . | R . . . 5 . a .', { v: 0.72 }).comp('pizz', 0, '. . . . . . . . | . . x . x . . . ', { n: 3, lo: 58, hi: 75, v: 0.8 });
  prep.line('clarinet', 0.2, bars('G4.2 Bb4 D5 C#5 D5.3', 'r.8', 'C5.2 Eb5 G5 F#5 G5.3', 'r.8', 'D5.2 Bb4.2 G4.2 r.2', 'G4.2 Bb4.2 Eb5.2 r.2', 'D5 r C5 r A4 r F#4 r', 'A4.2 F#4.2 D4.4'), { v: 0.62 });
  prep.arp('pizz', 0.45, '0 . 1 . 2 . 1 .', { lo: 50, hi: 70, v: 0.55, name: 'tiptoe' }).drum('brush', 0.4, '. . x . . . x o', { v: 0.8 }).drum('shaker', 0.6, 'x o x o x o x o', { v: 0.8 }).pad('trem', 0.7, { n: 2, lo: 67, hi: 82, v: 0.4 }).drum('snare', 0.85, 'o o o o o o o o', { v: 0.6 });
  const fight = section('fight', { bpm: 126, chords: `${A} ${B} ${C} ${A}` });
  fight.line('trumpet', 0, a, { v: 0.8 }).line('clarinet', 0, a, { v: 0.6, lead: false }).line('bones', 0, b, { at: 8, v: 0.85 }).line('trumpet', 0, c, { at: 16, v: 0.8 }).line('trumpet', 0, a, { at: 24, v: 0.85 });
  fight.under('clarinet', 0.35, c, { at: 16, v: 0.65 }).under('horn', 0.35, a, { at: 24, v: 0.7 }).line('glock', 0.6, a, { at: 24, up: 12, v: 0.5, lead: false });
  fight.bass('tuba', 0, 'R - . . 5 - . . | R - . . 5 - a .', { v: 0.78, legato: 0.7, mid: 36 }).bass('bass', 0, 'R . R . 5 . 5 .', { v: 0.7 });
  fight.comp('pizz', 0, '. . x . . . x . | . . x . . . x x', { lo: 57, hi: 75 }).comp('clarinet', 0.35, '. . . x . . x . ', { at: 8, to: 16, n: 2, lo: 65, hi: 79, v: 0.8, name: 'chatter' }).arp('pizz', 0.5, '0 1 2 1 0 1 2 1', { at: 8, to: 24, lo: 62, hi: 80, v: 0.5, name: 'scurry' });
  fight.comp('bones', 0.65, 'x . . . . . . . | . . . X . . x .', { to: 8, lo: 50, hi: 67, name: 'stabs', legato: 0.5 }).comp('bones', 0.65, 'x . . . . . . . | . . . X . . x .', { at: 16, lo: 50, hi: 67, name: 'stabs 2', legato: 0.5 }).comp('spicc', 0.8, 'x o o x o o x o', { n: 2, lo: 55, hi: 70, v: 0.75 });
  fight.drum('snare', 0, 'x . o o x . o . | x . o o x o o o').drum('drum', 0, 'x . . . x . . .', { v: 0.85 }).drum('sleigh', 0.4, '. . x . . . x .').drum('shaker', 0.6, 'x o x o x o x o').drum('wood', 0.25, '. . . . . . . . | . . . . . x . x', { v: 0.8 });
  fight.hit('timp', 0.65, [[0, 0, 0.7, 'G2'], [3, 0, 0.7, 'D3'], [7, 4, 0.7, 'G2'], [15, 4, 0.7, 'G2'], [23, 0, 0.6, 'D3'], [23, 2, 0.6, 'D3'], [23, 4, 0.7, 'D3'], [23, 6, 0.8, 'D3'], [24, 0, 0.9, 'G2']]).hit('crash', 0.65, [[16, 0, 0.6], [24, 0, 0.7]]).start('crash', [[0, 0, 0.8]]).start('timp', [[0, 0, 0.9, 'G2']], { name: 'go' });
  const w = `${a.replace(/ \| G5\.3 D5 G4\.2 r\.2$/, ' | G5.3 D5 G5.4')} | ` + bars('G5 r G5 r Bb5.4', 'Ab5 r Ab5 r C6.4', 'Bb5.3 A5 G5.4', 'Ab5.3 G5 Eb5.4', 'C5 D5 Eb5 G5 C6.4', 'Bb5.3 G5 E5.4', 'D5.2 F#5.2 A5.2 C6.2', 'D6.6 r.2');
  const white = section('whiteout', { bpm: 144, chords: `${A} Gm Ab Gm Ab Cm C#dim7 D7 D7` });
  storm(white, w, 'G2', 'D3'); return { prep, fight, whiteout: white, last: lastStand({ bpm: 92, chords: 'Gm Gm Eb Eb Cm Cm D7 D7', tune: bars('G4.2 Bb4 D5 C#5 D5.3', 'r.8', 'Eb5.3 D5 Bb4.4', 'r.8', 'C5.2 Eb5 G5 F#5 G5.3', 'r.8', 'F#4.4 A4.4', 'D5.6 r.2'), up: 12 }) };
}
// The centre line is gone: everybody plays, faster, over a low string storm. 4/4 levels share this frame.
function storm(s, tune, tonic, dom, { lead = 'trumpet', second = 'horn', low = 0 } = {}) {
  const n = s.bars; s.line(lead, 0, tune, { v: 0.88 }).line('horn', 0, tune, { v: 0.75, lead: false, up: -12, name: 'horn octave' }).under(second, 0.5, tune, { v: 0.7, name: 'second' });
  s.comp('spicc', 0, 'x o o x o o x o', { n: 3, lo: 52 + low, hi: 70 + low, v: 0.85 }).bass('tuba', 0, 'R - . R . R . .', { v: 0.8, legato: 0.7, mid: 36 }).bass('bass', 0, 'R R 8 R R R 8 a', { v: 0.72, legato: 0.7 }).comp('bones', 0.45, 'X . . . . . . . | . . . X . . X .', { lo: 50, hi: 67, legato: 0.5 }).pad('trem', 0.3, { n: 2, lo: 64, hi: 79, v: 0.6 }).pad('choir', 0.7, { n: 3, lo: 55, hi: 74, v: 0.7 }).arp('glock', 0.75, '0 1 2 3 2 1 2 3', { lo: 77, hi: 94, v: 0.38 });
  s.drum('snare', 0, 'x o o x o o x o | x o o x o x x x', { v: 0.95 }).drum('drum', 0, 'x . . x . . x .').drum('sleigh', 0, 'x . x . x . x .', { v: 0.8 }).drum('shaker', 0.4, 'x o x o x o x o');
  const t = []; for (let b = 0; b < n; b++) { t.push([b, 0, 0.8, b % 4 === 3 ? dom : tonic]); if (b % 2) t.push([b, 6, 0.6, dom]); } const p = m => ({ G2: 7, D3: 2, A2: 9, E3: 4, B2: 11, C3: 0 })[m], fits = (b, m) => { const c = s.at(b % n * 8); return c.root === p(m) || c.fifth === p(m); }, same = t.filter(([b, e, , m]) => fits(b, m) && (!e || fits(b + 1, m)));      // drums ring on: they must suit the next bar as well
  s.hit('timp', 0.2, same).hit('crash', 0.5, [[8, 0, 0.7]]).hit('swell', 0.4, [[n - 1, 0, 0.7]]).start('crash', [[0, 0, 0.9]]);
}

/* ---------- Frostmarket: a waltz that has had some mulled wine, A minor ---------- */
function frost() {
  const a = bars('A4.2 E5.3 D5', 'C5.3 B4 C5.2', 'D5.2 A5.3 G5', 'F5.3 E5 F5.2', 'E5.3 F5 D5.2', 'B4.4 G#4.2', 'A4.3 B4 C5.2', 'E5.6', 'A4.2 E5.3 D5', 'C5.3 B4 C5.2', 'D5.2 A5.3 G5', 'F5.3 D5 Bb4.2', 'A4.2 C5.2 E5.2', 'D5.3 B4 G#4.2', 'A4.6', 'r.6');
  const c = bars('E5.4 G4.2', 'E5.2 F5.2 E5.2', 'D5.4 G4.2', 'D5.2 E5.2 D5.2', 'F5.4 A4.2', 'F5.2 G5.2 F5.2', 'E5.3 C5 G4.2', 'C5.4 r.2', 'A5.4 C5.2', 'Ab5.2 G5.2 F5.2', 'G5.4 E5.2', 'C#5.2 E5.2 G5.2', 'F5.3 E5 D5.2', 'D5.2 B4.2 G#4.2', 'A4.6', 'r.6');
  const A = 'Am Am Dm Dm E7 E7 Am Am Am Am Dm Bb Am/E E7 Am Am', C = 'C C G7 G7 Dm G7 C C F Fm C/G A7 Dm E7 Am E7', o = { bar: 6, pulse: 2 };
  const prep = section('prep', { ...o, bpm: 178, chords: 'Am Am Dm Dm E7 E7 Am Am F F Dm Dm E7 E7 E7 E7' });
  prep.drum('tick', 0, 'x . . . . .').drum('tock', 0, '. . x . x .', { v: 0.8 }).bass('bass', 0, 'R - . . . . | 5 - . . . .', { v: 0.7 }).comp('pizz', 0, '. . x . x . | . . o . o .', { lo: 57, hi: 74, v: 0.8 });
  prep.line('celesta', 0.15, bars('A4.2 E5.3 D5', 'C5.4 r.2', 'D5.2 A5.3 G5', 'F5.4 r.2', 'E5.3 F5 D5.2', 'B4.4 r.2', 'A4.3 B4 C5.2', 'E5.4 r.2', 'F5.2 A5.3 G5', 'F5.2 C5.2 A4.2', 'D5.2 F5.3 E5', 'D5.2 A4.2 F4.2', 'E4.2 G#4.2 B4.2', 'D5.4 r.2', 'E5.2 D5.2 B4.2', 'G#4.4 r.2'), { up: 12, v: 0.6 });
  prep.comp('accordion', 0.45, '. . x . x .', { lo: 60, hi: 76, v: 0.7, legato: 0.5 }).drum('sleigh', 0.35, 'x . . . . .', { v: 0.7 }).drum('brush', 0.6, '. . x . x .', { v: 0.7 }).pad('trem', 0.75, { n: 2, lo: 67, hi: 82, v: 0.38 }).drum('snare', 0.88, 'o o o o o o', { v: 0.55 });
  const fight = section('fight', { ...o, bpm: 178, chords: `${A} ${C} ${A}` });
  fight.line('accordion', 0, a, { v: 0.82 }).line('trumpet', 0, c, { at: 16, v: 0.78 }).line('accordion', 0, a, { at: 32, v: 0.88 }).line('trumpet', 0, a, { at: 32, v: 0.7, lead: false }).line('celesta', 0.3, a, { at: 0, up: 12, v: 0.5, lead: false }).under('clarinet', 0.35, c, { at: 16, v: 0.62 }).under('horn', 0.5, a, { at: 32, v: 0.7 });
  fight.hit('clarinet', 0.3, [[7, 0, 0.6, 'E4', 1], [7, 1, 0.6, 'A4', 1], [7, 2, 0.62, 'C5', 1], [7, 3, 0.65, 'E5', 1], [7, 4, 0.7, 'A5', 1.6], [14, 2, 0.6, 'C5', 1], [14, 3, 0.6, 'B4', 1], [14, 4, 0.6, 'A4', 1], [15, 0, 0.62, 'G4', 1], [15, 2, 0.62, 'A4', 1], [15, 4, 0.65, 'B4', 1.6]], { name: 'hiccup' });
  fight.bass('tuba', 0, 'R - . . . . | 5 - . . . .', { v: 0.82, mid: 36 }).bass('bass', 0, 'R - . . 5 . | R - . . a .', { v: 0.68 }).comp('accordion', 0, '. . x . x .', { at: 16, to: 32, lo: 58, hi: 75, legato: 0.45, v: 0.75, name: 'chords' }).comp('pizz', 0, '. . x . x . | . . x . x o', { lo: 57, hi: 75 }).arp('glock', 0.6, '. . 1 . 2 . | . . 3 . 2 .', { lo: 76, hi: 93, v: 0.42 }).pad('strings', 0.55, { at: 16, to: 32, lo: 55, hi: 74, v: 0.6 }).comp('spicc', 0.75, 'x o x o x o', { n: 2, lo: 52, hi: 69, v: 0.65 }).comp('bones', 0.7, 'X . . . . . | . . . . . . | . . . . . . | . . x . x .', { lo: 50, hi: 67, legato: 0.5 });
  fight.drum('drum', 0, 'x . . . . .', { v: 0.85 }).drum('snare', 0, '. . o . o . | . . o . o o', { v: 0.9 }).drum('sleigh', 0, 'x . o . o .', { v: 0.7 }).drum('tri', 0.4, '. . . . x . | . . . . . . ', { v: 0.6 }).drum('wood2', 0.35, '. . . . . . | . . . . . . | . . . . . . | . . x . . x', { v: 0.8 });
  fight.hit('timp', 0.6, [[0, 0, 0.7, 'A2'], [6, 0, 0.7, 'A2'], [13, 0, 0.7, 'E3'], [14, 0, 0.8, 'A2'], [30, 0, 0.7, 'A2'], [31, 0, 0.6, 'E3'], [31, 2, 0.65, 'E3'], [31, 4, 0.75, 'E3'], [32, 0, 0.85, 'A2'], [46, 0, 0.8, 'A2']]).hit('crash', 0.6, [[16, 0, 0.55], [32, 0, 0.7]]).start('crash', [[0, 0, 0.8]]).start('timp', [[0, 0, 0.9, 'A2']], { name: 'go' });
  const w = `${a.replace('A4.6 | r.6', 'A4.6 | E5.2 G#4.2 B4.2')} | ` + bars('A4 B4 C5 D5 E5.2', 'A5.4 E5.2', 'Bb4 C5 D5 E5 F5.2', 'Bb5.4 F5.2', 'C5 D5 E5 G5 A5.2', 'C6.4 A5.2', 'D5 E5 F5 A5 Bb5.2', 'D6.4 Bb5.2', 'A5.2 F5.2 D5.2', 'D5.2 F5.2 A5.2', 'Ab5.2 F5.2 D5.2', 'B4.2 D5.2 F5.2', 'E5.4 G#5.2', 'B5.4 G#5.2', 'D6.2 B5.2 G#5.2', 'E5.6');
  const white = section('whiteout', { ...o, bpm: 206, chords: `${A.replace(/Am$/, 'E7')} Am Am Bb Bb Am Am Bb Bb Dm Dm Bdim7 Bdim7 E7 E7 E7 E7` });
  white.line('accordion', 0, w, { v: 0.88 }).line('trumpet', 0, w, { v: 0.72, lead: false }).under('clarinet', 0.45, w, { v: 0.72 }).line('celesta', 0.6, w, { up: 12, v: 0.45, lead: false }).bass('tuba', 0, 'R - . . . . | 5 - . . . .', { v: 0.85, mid: 36 }).bass('bass', 0, 'R . 8 . 5 .', { v: 0.7 }).comp('spicc', 0, 'x o o x o o', { n: 3, lo: 52, hi: 70, v: 0.8 }).comp('bones', 0.45, '. . X . X .', { lo: 50, hi: 67, legato: 0.45, v: 0.85 }).pad('trem', 0.3, { n: 2, lo: 64, hi: 79, v: 0.55 }).pad('choir', 0.7, { lo: 55, hi: 74, v: 0.7 });
  white.drum('drum', 0, 'x . . . . .').drum('snare', 0, 'x . o o o o', { v: 0.9 }).drum('sleigh', 0, 'x . x . x .', { v: 0.75 }).drum('shaker', 0.45, 'x o x o x o').hit('timp', 0.2, [0, 6, 8, 14, 16, 20].map(b => [b, 0, 0.8, 'A2']).concat([4, 5, 13, 28, 29, 30, 31].map(b => [b, 0, 0.75, 'E3']), [[31, 2, 0.8, 'E3'], [31, 4, 0.9, 'E3']])).hit('crash', 0.5, [[16, 0, 0.7]]).hit('swell', 0.4, [[30, 2, 0.7]]).start('crash', [[0, 0, 0.9]]);
  return { prep, fight, whiteout: white, last: lastStand({ ...o, bpm: 118, chords: 'Am Am Am Am Dm Dm E7 E7 Am Am F F Dm Dm E7 E7', lead: 'celesta', up: 12, tune: bars('A4.2 E5.3 D5', 'C5.6', 'r.6', 'r.6', 'D5.2 A5.3 G5', 'F5.6', 'E5.4 D5.2', 'B4.6', 'A4.2 E5.3 D5', 'C5.6', 'F5.4 C5.2', 'A4.6', 'D5.4 F5.2', 'A5.6', 'G#5.4 E5.2', 'B4.6') }) };
}

/* ---------- Black Ice: a very big, very quiet lake, D minor ---------- */
function ice() {
  const a = bars('A4.6 D5.2', 'E5.6 G5.2', 'D5.8', 'C5.4 D5.4', 'A4.6 C5.2', 'F5.6 C5.2', 'G5.6 E5.2', 'C5.8', 'A4.6 D5.2', 'A5.6 F5.2', 'Bb5.6 G5.2', 'F5.4 D5.4', 'F5.6 D5.2', 'D5.4 F5.4', 'E5.8', 'C#5.6 r.2');
  const b = bars('A5.4 G5.2 F5.2', 'G5.6 C5.2', 'D5.4 Bb5.4', 'A5.8', 'Bb5.4 F5.4', 'G5.4 E5.4', 'D5.8', 'r.8'), A = 'Dmadd9 C/E Bbmaj7 Bbmaj7 F F C C Dm Dm Gm7 Gm7 Bb Bb Asus4 A', B = 'F C Gm Dm Bb C Dm Dm';
  const prep = section('prep', { bpm: 104, chords: 'Dmadd9 Dmadd9 Bbmaj7 Bbmaj7 Gm7 Gm7 Asus4 A' });
  prep.drum('tick', 0, 'x . . . . . . .').drum('tock', 0, '. . . . x . . .', { v: 0.8 }).pad('glass', 0, { plain: 1, n: 3, lo: 62, hi: 81, v: 0.7 }).bass('bass', 0, 'R - - . . . 5 . | R - - . . . . .', { v: 0.68 });
  prep.line('celesta', 0.1, bars('A4 D5 E5 A5.5', 'r.4 F5 E5 D5.2', 'D5 F5 A5 D6.5', 'r.8', 'G4 Bb4 D5 F5.5', 'r.4 G5 F5 D5.2', 'A4 D5 E5 A5.5', 'C#5.2 E5.2 A5.4'), { up: 12, v: 0.55 });
  prep.arp('pizz', 0.4, '0 . 2 . 1 . 3 .', { lo: 57, hi: 77, v: 0.5 }).drum('brush', 0.55, '. . . . x . . . | . . . . x . . o', { v: 0.7 }).drum('shaker', 0.5, 'x o o o x o o o', { v: 0.7 }).pad('choir', 0.65, { plain: 1, n: 2, lo: 57, hi: 72, v: 0.5 }).hit('timp', 0.8, [[6, 0, 0.4, 'A2'], [6, 4, 0.45, 'A2'], [7, 0, 0.5, 'A2'], [7, 2, 0.5, 'A2'], [7, 4, 0.6, 'A2'], [7, 6, 0.65, 'A2']]);
  const fight = section('fight', { bpm: 104, chords: `${A} ${B}` });
  fight.line('horn', 0, a, { v: 0.8, legato: 0.98 }).line('trumpet', 0, b, { at: 16, v: 0.78, legato: 0.98 }).line('whistle', 0.3, a, { up: 12, v: 0.5, lead: false, legato: 0.98 }).under('horn', 0.35, b, { at: 16, v: 0.7, name: 'horn below' });
  fight.arp('celesta', 0, '0 2 1 3 2 4 3 1', { lo: 69, hi: 91, v: 0.5 }).pad('choir', 0, { plain: 1, n: 3, lo: 53, hi: 72, v: 0.6 }).bass('bass', 0, 'R - . R . . 5 . | R - . R . . 8 .', { v: 0.8 }).pad('glass', 0.2, { plain: 1, n: 2, lo: 72, hi: 88, v: 0.5 });
  fight.comp('spicc', 0.35, 'x o o x o o x o', { plain: 1, n: 2, lo: 50, hi: 66, v: 0.75 }).bass('tuba', 0.55, 'R - - - - - . .', { v: 0.6, mid: 38 }).comp('bones', 0.7, '. . . . . . . . | . . . . . . X -', { plain: 1, lo: 50, hi: 67 }).pad('trem', 0.8, { plain: 1, n: 2, lo: 62, hi: 77, v: 0.55 }).arp('pizz', 0.5, '0 1 2 0 1 2 0 1', { n: 3, lo: 57, hi: 74, v: 0.5 });
  fight.drum('drum', 0, 'x . . x . . . . | x . . x . . x .').drum('brush', 0, '. . . . x . . . | . . . . x . o .').drum('shaker', 0.2, 'x o o x o o x o').drum('snare', 0.55, '. . . . x . . . | . . . . x . o o', { v: 0.85 }).drum('sleigh', 0.45, 'x . . . x . . .', { v: 0.55 });
  fight.hit('timp', 0.4, [[0, 0, 0.7, 'D3'], [8, 0, 0.7, 'D3'], [14, 0, 0.6, 'A2'], [15, 0, 0.6, 'A2'], [15, 4, 0.65, 'A2', 2], [15, 6, 0.7, 'A2', 2], [16, 0, 0.8, 'F2'], [19, 0, 0.7, 'D3'], [22, 0, 0.8, 'D3']]).hit('crash', 0.5, [[16, 0, 0.6]]).hit('swell', 0.4, [[15, 2, 0.5]]).start('crash', [[0, 0, 0.7]]).start('timp', [[0, 0, 0.9, 'D3']], { name: 'go' });
  const w = bars('D5.6 A4.2', 'F5.4 A5.4', 'F5.6 D5.2', 'Bb4.4 D5.4', 'G5.6 F5.2', 'Bb5.4 G5.4', 'A5.6 G5.2', 'E5.4 C#5.4', 'D5 r D5 F5 A5.4', 'G5 r G5 E5 C5.4', 'F5 r F5 D5 Bb4.4', 'E5.4 G5.4', 'Bb5.6 G5.2', 'F5.4 Bb5.4', 'A5.8', 'A5.4 C#6.4');
  const white = section('whiteout', { bpm: 124, chords: 'Dm Dm Bb Bb Gm Gm A7 A7 Dm C Bb A7 Gm Bb Asus4 A' }); storm(white, w, 'D3', 'A2'); white.arp('celesta', 0, '0 2 1 3 2 4 3 1', { lo: 69, hi: 91, v: 0.42 });
  return { prep, fight, whiteout: white, last: lastStand({ bpm: 84, chords: 'Dm Dm Bb Bb Gm Gm A A', up: 12, tune: bars('A4.6 D5.2', 'F5.4 r.4', 'D5.8', 'r.8', 'G4.4 Bb4.4', 'D5.8', 'E5.8', 'C#5.4 r.4'), extra: s => s.pad('glass', 0, { plain: 1, n: 2, lo: 74, hi: 88, v: 0.4 }) }) };
}

/* ---------- Last Chair: stolen skis, one-piece suits, E minor ---------- */
function chair() {
  const a1 = bars('B3.3 E4 G4.4', 'F#4.3 E4 B3.4', 'C4.3 E4 G4.4', 'A4.3 G4 E4.4'), a = `${a1} | ` + bars('E4.3 A4 C5.4', 'B4.3 G4 E4.4', 'A4.2 F#4.2 D#4.2 F#4.2', 'B4.6 r.2'), a2 = `${a1} | ` + bars('A4.3 B4 C5.2 A4.2', 'B4.3 A4 F#4.2 D#4.2', 'E4.3 F#4 G4.4', 'E4.6 r.2');
  const c = bars('G4 D5 B5.2 G5 D5 B4.2', 'A4 D5 F#5.2 A5 F#5 D5.2', 'G4 C5 E5.2 G5 E5 C5.2', 'D5.6 r.2', 'G4 B4 E5.2 G5 E5 B4.2', 'A4 C#5 E5.2 G5 E5 C#5.2', 'C5.2 E5.2 A5.4', 'B5.2 A5.2 F#5.2 D#5.2');
  const A1 = 'Em Em C C Am Em B7 B7', A2 = 'Em Em C C Am B7 Em Em', C = 'G D C G Em A7 Am B7', run = 'R R 5 R 7 5 R 5 | R R 5 R 8 7 5 a';
  const prep = section('prep', { bpm: 160, chords: 'Em Em C C Am Am B7 B7' });
  prep.drum('tick', 0, 'x . . . x . . .').drum('shaker', 0, '. . x . . . x .', { v: 0.8 }).bass('bass', 0, 'R . . R . . 5 . | R . . R . . a .', { v: 0.78 }).line('guitar', 0.12, bars('B3.3 E4 G4.4', 'r.8', 'C4.3 E4 G4.4', 'r.8', 'C4.3 E4 A4.4', 'r.4 G4.2 E4.2', 'F#4.4 D#4.4', 'B3.6 r.2'), { v: 0.68 });
  prep.comp('pizz', 0.35, '. . . x . . x . | . . . x . . . .', { lo: 59, hi: 76, v: 0.8 }).drum('sleigh', 0.45, 'x . o . x . o .', { v: 0.6 }).drum('brush', 0.55, '. . x . . . x .', { v: 0.8 }).comp('trumpet', 0.7, '. . . . . . . . | . . . . . . x -', { n: 2, lo: 64, hi: 79, v: 0.7 }).drum('snare', 0.85, 'o o o o o o o o', { v: 0.55 });
  const fight = section('fight', { bpm: 160, chords: `${A1} ${A2} ${C} ${A2}` });
  fight.line('guitar', 0, a, { v: 0.85 }).line('guitar', 0, a2, { at: 8, v: 0.85 }).line('horn', 0, c, { at: 16, up: -12, v: 0.85, lead: false }).line('guitar', 0, a2, { at: 24, v: 0.9 }).line('trumpet', 0, a2, { at: 24, v: 0.75, up: 12, lead: false }).line('trumpet', 0, c, { at: 16, v: 0.78 }).under('horn', 0.4, a2, { at: 8, v: 0.68, up: 12 });
  fight.bass('bass', 0, run, { v: 0.8, legato: 0.75, mid: 40 }).bass('tuba', 0.45, 'R . . . R . . .', { v: 0.7, mid: 40, legato: 0.5 }).comp('pizz', 0, '. . x . . . x . | . . x . . x . x', { lo: 57, hi: 75, v: 0.85 }).comp('trumpet', 0.3, '. . . . . . . . | . . . . . . X . | . . . . . . . . | . . . X . . X .', { to: 8, n: 3, lo: 62, hi: 79, legato: 0.5, v: 0.85, name: 'stabs' }).comp('bones', 0.55, 'X . . . . . . . | . . . X . . x .', { lo: 50, hi: 67, legato: 0.5 }).arp('glock', 0.65, '0 1 2 3 2 1 0 1', { at: 16, to: 24, lo: 76, hi: 94, v: 0.42 }).comp('spicc', 0.75, 'x o x o x o x o', { n: 2, lo: 55, hi: 70, v: 0.65 }).pad('strings', 0.5, { at: 16, to: 24, lo: 55, hi: 74, v: 0.6 });
  fight.drum('drum', 0, 'x . . x . . . . | x . . x . . x .', { v: 0.85 }).drum('snare', 0, '. . x . . . x . | . . x . . o x o', { v: 0.9 }).drum('shaker', 0, 'x o x o x o x o').drum('sleigh', 0.25, 'x . x . x . x .', { v: 0.6 }).drum('wood', 0.5, 'x . . x . . x . | . . x . x . . .', { v: 0.6 });
  fight.hit('timp', 0.6, [[0, 0, 0.7, 'E3'], [6, 0, 0.7, 'B2'], [7, 4, 0.6, 'B2'], [7, 6, 0.7, 'B2'], [8, 0, 0.8, 'E3'], [16, 0, 0.8, 'G2'], [23, 4, 0.7, 'B2'], [23, 6, 0.8, 'B2'], [24, 0, 0.9, 'E3'], [31, 4, 0.7, 'E3']]).hit('crash', 0.55, [[16, 0, 0.7], [24, 0, 0.7]]).start('crash', [[0, 0, 0.8]]).start('timp', [[0, 0, 0.9, 'E3']], { name: 'go' });
  const w = bars('B4.3 E5 G5.4', 'E5.3 D5 B4.4', 'C5.3 F5 A5.4', 'G5.3 F5 C5.4', 'E5.3 G5 B5.4', 'A5.3 G5 E5.4', 'F5.3 A5 C6.4', 'A5.3 G5 F5.4', 'E5.2 A5 C6 B5 A5.3', 'C6.3 B5 A5.4', 'G5.2 C6 D6 B5 C6.3', 'C6.4 G5.4', 'A5.3 C6 A5.4', 'F#5.3 A5 C6.4', 'B5 B5 r B5 r B5 B5 r', 'D#5 F#5 A5 B5 r.4');
  const white = section('whiteout', { bpm: 174, chords: 'Em Em F F Em Em F F Am Am C C F#m7b5 F#m7b5 B7 B7' }); storm(white, w, 'E3', 'B2'); white.line('guitar', 0, w, { v: 0.85, lead: false, up: -12 });
  return { prep, fight, whiteout: white, last: lastStand({ bpm: 96, chords: 'Em Em C C Am Am B7 B7', lead: 'guitar', tune: bars('B3.3 E4 G4.4', 'r.8', 'C4.3 E4 G4.4', 'r.8', 'C4.3 E4 A4.4', 'r.8', 'F#4.4 D#4.4', 'B3.8') }) };
}

/* ---------- Stuck Fast: a shanty for a ship that is not going anywhere, C minor, then C major ---------- */
function ship() {
  const o = { bar: 6, pulse: 3 }, a = bars('G4.2 G4 C5.2 D5', 'Eb5.2 D5 C5.3', 'D5.2 Bb4 F5.2 D5', 'Bb4.3 G4.3', 'C5.2 C5 Eb5.2 F5', 'G5.2 F5 Eb5.3', 'F5.2 C5 D5.2 B4', 'C5.3 r.3', 'G5.2 G5 G5.2 Eb5', 'F5.2 Eb5 C5.3', 'F5.2 F5 F5.2 D5', 'Eb5.2 F5 G5.3', 'Ab5.2 G5 Eb5.2 C5', 'Bb4.2 Eb5 G5.3', 'Eb5.2 C5 D5.2 B4', 'C5.3 r.3');
  const b = bars('G4.2 C5 E5.2 G5', 'A5.2 G5 F5.3', 'E5.2 E5 G5.2 E5', 'D5.3 B4.2 G4', 'A4.2 C5 E5.2 A5', 'A5.2 F5 C5.3', 'E5.2 C5 D5.2 B4', 'C5.3 r.3', 'C5.2 Eb5 Ab5.3', 'Bb5.2 Ab5 F5.3', 'G5.2 E5 C5.2 E5', 'G5.6', 'Ab5.2 G5 Eb5.3', 'F5.2 D5 Bb4.2 D5', 'G5.2 F5 D5.2 B4', 'C5.6');
  const A = 'Cm Cm Bb Gm Ab Eb Fm,G7 Cm Cm Fm Bb Eb Ab Eb/Bb Ab,G7 Cm', B = 'C F C G Am F C/G,G7 C Ab Bb C C Ab Bb G7 Cm';
  const prep = section('prep', { ...o, bpm: 102, chords: A });
  prep.line('accordion', 0, a, { up: -12, v: 0.62 }).pad('choir', 0, { n: 2, lo: 48, hi: 63, v: 0.6 }).drum('stomp', 0, 'x . . . . . | . . . o . .', { v: 0.8 }).drum('tick', 0, '. . . x . .', { v: 0.8 }).hit('creak', 0, [[1, 3, 0.7], [5, 3, 0.6], [9, 3, 0.7], [13, 3, 0.6]]).bass('bass', 0, 'R - - . . .', { v: 0.66 });
  prep.bass('tuba', 0.35, 'R - . R - .', { v: 0.5 }).comp('pizz', 0.3, '. . x . . x', { lo: 55, hi: 72, v: 0.7 }).drum('sleigh', 0.5, '. . . x . .', { v: 0.6 }).drum('shaker', 0.6, 'x o o x o o', { v: 0.7 }).pad('trem', 0.7, { n: 2, lo: 62, hi: 77, v: 0.42 }).drum('snare', 0.85, 'o o o o o o', { v: 0.55 });
  const fight = section('fight', { ...o, bpm: 159, chords: `${A} ${B}` });
  fight.line('accordion', 0, a, { v: 0.85 }).line('horn', 0, b, { at: 16, up: -12, v: 0.88, lead: false }).line('trumpet', 0, b, { at: 16, v: 0.8 }).under('clarinet', 0.3, a, { v: 0.62 }).under('bones', 0.4, b, { at: 16, v: 0.7 }).line('whistle', 0.45, a, { up: 12, v: 0.45, lead: false }).line('accordion', 0.2, b, { at: 16, v: 0.6, lead: false });
  fight.bass('tuba', 0, 'R - . 5 - .', { v: 0.8, mid: 38, under: true }).bass('bass', 0, 'R . R 5 . a', { v: 0.7 }).comp('pizz', 0, '. x x . x x', { lo: 57, hi: 75, v: 0.72 }).pad('choir', 0, { at: 16, n: 3, lo: 53, hi: 72, v: 0.72 }).pad('choir', 0.5, { to: 16, n: 2, lo: 50, hi: 65, v: 0.6, name: 'choir low' }).comp('spicc', 0.6, 'x o o x o o', { n: 2, lo: 52, hi: 69, v: 0.75 }).comp('bones', 0.65, 'X . . . . . | . . . X . x', { to: 16, lo: 50, hi: 67, legato: 0.6, name: 'heave' }).arp('glock', 0.7, '0 1 2 3 2 1', { at: 16, lo: 76, hi: 93, v: 0.4 }).pad('trem', 0.75, { at: 16, n: 2, lo: 62, hi: 79, v: 0.55 });
  fight.drum('stomp', 0, 'X . . x . . | X . . x . o').drum('snare', 0, '. . . x . o | . . o x o o', { v: 0.8 }).drum('drum', 0.3, 'x . . . . x', { v: 0.8 }).drum('sleigh', 0.35, 'x . x x . x', { v: 0.6 }).drum('shaker', 0.5, 'x o o x o o').hit('creak', 0, [[7, 3, 0.6], [15, 3, 0.7]]);
  fight.hit('timp', 0.45, [[0, 0, 0.7, 'C3'], [3, 0, 0.6, 'G2'], [7, 0, 0.7, 'C3'], [8, 0, 0.75, 'C3'], [15, 0, 0.7, 'C3'], [15, 3, 0.7, 'C3'], [16, 0, 0.9, 'C3'], [19, 0, 0.7, 'G2'], [23, 0, 0.8, 'C3'], [24, 0, 0.8, 'Ab2'], [26, 0, 0.8, 'C3'], [30, 0, 0.7, 'G2'], [30, 3, 0.75, 'G2'], [31, 0, 0.8, 'C3']]).hit('crash', 0.4, [[16, 0, 0.8], [24, 0, 0.6]]).start('crash', [[0, 0, 0.8]]).start('timp', [[0, 0, 0.9, 'C3']], { name: 'go' });
  const w = `${a} | ` + bars('C5.2 Eb5 Ab5.3', 'Bb5.2 Ab5 F5.3', 'G5.2 Eb5 C5.2 Eb5', 'G5.6', 'Ab5.2 G5 Eb5.3', 'F5.2 D5 Bb4.2 D5', 'G5.2 F5 D5.2 B4', 'G4.3 B4.3');
  const white = section('whiteout', { ...o, bpm: 186, chords: `${A} Ab Bb Cm Cm Ab Bb G7 G7` });
  white.line('horn', 0, w, { up: -12, v: 0.88, lead: false }).line('accordion', 0, w, { v: 0.75, lead: false }).line('trumpet', 0, w, { v: 0.82 }).under('bones', 0.45, w, { v: 0.7 }).bass('tuba', 0, 'R - . 5 - .', { v: 0.85, mid: 38, under: true }).bass('bass', 0, 'R R 8 R R 8', { v: 0.7, legato: 0.7 }).comp('spicc', 0, 'x o o x o o', { n: 3, lo: 52, hi: 70, v: 0.85 }).pad('choir', 0, { n: 3, lo: 53, hi: 72, v: 0.75 }).pad('trem', 0.35, { n: 2, lo: 64, hi: 79, v: 0.6 }).arp('glock', 0.7, '0 1 2 3 2 1', { lo: 76, hi: 93, v: 0.38 });
  white.drum('stomp', 0, 'X . . x . .').drum('snare', 0, 'x o o x o o | x o o x x x', { v: 0.85 }).drum('drum', 0, 'x . . . . x').drum('sleigh', 0, 'x . x x . x', { v: 0.7 }).drum('shaker', 0.4, 'x o o x o o').hit('timp', 0.2, [0, 1, 7, 8, 15, 18, 19].map(b => [b, 0, 0.8, 'C3']).concat([3, 6.5, 14.5, 22, 22.5, 23, 23.5].map(b => [Math.floor(b), (b % 1) * 6, 0.75, 'G2']))).hit('crash', 0.5, [[8, 0, 0.6], [16, 0, 0.8]]).hit('swell', 0.4, [[21, 0, 0.7]]).start('crash', [[0, 0, 0.9]]);
  return { prep, fight, whiteout: white, last: lastStand({ ...o, bpm: 105, chords: 'Cm Cm Bb Gm Ab Eb Fm,G7 Cm', lead: 'accordion', tune: bars('G4.2 G4 C5.2 D5', 'Eb5.2 D5 C5.3', 'D5.2 Bb4 F5.2 D5', 'Bb4.3 G4.3', 'C5.2 C5 Eb5.2 F5', 'G5.2 F5 Eb5.3', 'F5.2 C5 D5.2 B4', 'C5.3 r.3'), extra: s => s.hit('creak', 0, [[3, 3, 0.6]]) }) };
}

// room = how much echo. trim = loudness against the others, in dB, set from tools/music-check.mjs
export const TUNES = {
  menu: { name: "Snowbody's Theme", room: 0.8, trim: 3, make: () => ({ main: menu(), ...endings(-7, 'horn', 'celesta') }) },
  'maple-court': { name: 'Hedge Fund', room: 0.75, make: () => ({ ...maple(), ...endings(-5, 'horn', 'celesta') }) },
  frostmarket: { name: 'Mulled', room: 0.8, make: () => ({ ...frost(), ...endings(-3, 'accordion', 'celesta') }) },
  'black-ice': { name: 'Load Bearing', room: 1.5, make: () => ({ ...ice(), ...endings(-10, 'horn', 'celesta') }) },
  'last-chair': { name: 'Off Piste', room: 0.85, trim: -1, make: () => ({ ...chair(), ...endings(-8, 'horn', 'glock') }) },
  'stuck-fast': { name: 'Nobody Leaves the Boat', room: 1.0, trim: -1.5, make: () => ({ ...ship(), ...endings(0, 'accordion', 'glock') }) },
};
