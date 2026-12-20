// Aisle of the Damned audio: the score. Every theme is data (key, scale, tempo, a chord progression, hand-written
// lead phrases and a stack of layers); a small sequencer turns it into notes a bar at a time and plays them on the
// sampled instruments of js/audio-dsp.js. The score is adaptive in three ways:
//   - the theme follows where you are (region, capital, Brindlemarket, your shop, a dungeon, a boss) and cross-fades;
//   - inside a theme, layers fade with what is happening: `combat` layers come in on aggro and the calm lead steps
//     back, `night` and `day` layers follow the scenery clock, `tension` layers play in contested zones, `p2` is a
//     boss's second phase. They share the theme's tempo and key, so the hand-over is in time and in tune;
//   - the shop's muzak is cursed: its tape drifts, and every so often it sags and plays the tune in the wrong scale.
// Phrases are written as scale degrees: "4:2 7:1 _:1" = degree 4 for 2 steps, degree 7 for 1, a rest for 1.
import { INSTR, sampleFor, rng } from './audio-dsp.js';

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], mpent: [0, 3, 5, 7, 10], whole: [0, 2, 4, 6, 8, 10], cursed: [0, 1, 4, 5, 7, 8, 11],
};
const pad = (inst, g, o = {}) => ({ kind: 'pad', inst, g, ...o });
const arp = (inst, pat, g, o = {}) => ({ kind: 'arp', inst, pat, g, ...o });
const bass = (inst, pat, g, o = {}) => ({ kind: 'bass', inst, pat, g, oct: -2, ...o });
const lead = (inst, form, g, o = {}) => ({ kind: 'lead', inst, form, g, ...o });
const perc = (kit, g, o = {}) => ({ kind: 'perc', kit, g, ...o });
const chord = (inst, pat, g, o = {}) => ({ kind: 'chord', inst, pat, g, ...o });
const drone = (inst, degs, g, o = {}) => ({ kind: 'drone', inst, degs, g, ...o });
const twinkle = (inst, prob, g, o = {}) => ({ kind: 'twinkle', inst, prob, g, ...o });
const CALM = 'calm', DAY = ['day', 'calm'], FIGHT = 'combat';
// the layers a fight adds: drums, a driving ostinato, stabs on the chord changes, a low pulse
const fight = o => [
  perc(o.drums, o.dg ?? 0.5, { when: FIGHT }),
  arp(o.ost[0], o.ost[1], o.ost[3] ?? 0.3, { when: FIGHT, oct: o.ost[2] ?? -1, len: 0.8, a: 0.008, r: 0.06 }),
  chord(o.stab[0], o.stab[3] || (o.six ? 'X.....' : 'X.......'), o.stab[2] ?? 0.26, { when: FIGHT, oct: o.stab[1] ?? -1, len: 3, a: 0.02 }),
  bass(o.low?.[0] || 'bass', o.low?.[1] || (o.six ? 'R..R..' : 'R.R.R.R.'), o.low?.[2] ?? 0.36, { when: FIGHT, len: 1 }),
];
// contested ground: a slow heartbeat and a low second rubbing against the tonic
const tension = (six = false) => [perc([['bdrum', six ? 'x.x...' : 'x..x....', 1]], 0.32, { when: 'tension' }), drone('strings', [0, 1], 0.2, { oct: -2, when: 'tension', every: 2 })];

const TH = {};
// The main theme. Its first four notes (A D E F, rising) are the game's motif: the shop's muzak plays them in major.
TH.title = { name: 'Aisle of the Damned (title)', bpm: 84, root: 62, scale: 'minor', prog: [0, 5, 2, 6, 0, 5, 3, 4], rev: 0.3,
  phrases: { A: '4:2 7:1 8:1 9:3 8:1 7:2 5:2 4:4 4:2 7:1 8:1 9:2 10:2 10:3 9:1 8:4', B: '7:2 9:1 11:1 12:3 11:1 10:2 9:2 8:2 9:2 10:3 9:1 8:2 7:2 8:6 _:2' },
  layers: [pad('strings', 0.34, { oct: -1 }), arp('harp', '01232123', 0.3, { oct: -1 }), bass('bass', 'R.......', 0.4, { len: 6 }),
    lead('horn', 'AB..', 0.44, { oct: -1 }), lead('flute', '..AB', 0.36), pad('choir', 0.2, { bars: [8, 16] }),
    perc([['timp', 'x...............', 1, 38], ['bdrum', 'x.......', 0.6]], 0.3, { bars: [8, 16] }), twinkle('celesta', 0.08, 0.16, { oct: 1, bars: [8, 16] })] };
TH.town = { name: 'Brindlemarket', bpm: 108, root: 67, scale: 'major', prog: [0, 3, 0, 4, 5, 3, 4, 0], swing: 0.1,
  phrases: { A: '4:2 7:1 8:1 9:3 8:1 7:2 5:2 7:4 9:2 8:1 7:1 8:2 9:2 8:6 _:2', B: '9:2 11:2 9:2 7:2 10:2 9:1 8:1 7:4 8:2 6:2 8:2 11:2 7:6 _:2' },
  layers: [chord('lute', 'x..x..x.x..x.x..', 0.24, { oct: -1, len: 1.4 }), bass('bass', 'R...5...', 0.4), pad('strings', 0.16, { oct: -1 }),
    lead('clarinet', 'AB..', 0.4, { oct: -1 }), lead('flute', '..AB', 0.34, { when: 'day' }), lead('ocarina', '..AB', 0.26, { when: 'night' }),
    perc([['tamb', '..x...x.', 0.6], ['frame', 'x...x...', 0.8], ['shaker', 'o.o.o.o.', 0.4]], 0.28, { when: 'day' }), perc([['frame', 'x.......', 0.6], ['shaker', '..o...o.', 0.4]], 0.2, { when: 'night' }),
    twinkle('celesta', 0.06, 0.16, { oct: 1, when: 'night' })] };
// ---- the five home regions
TH.vale = { name: 'The Breadbasket Vale', bpm: 60, beats: 2, div: 3, root: 65, scale: 'major', prog: [0, 0, 3, 0, 5, 3, 4, 0],
  phrases: { A: '2:2 4:1 7:3 8:2 7:1 5:2 4:1 5:3 7:2 5:1 4:5 _:1', B: '7:2 9:1 8:2 7:1 5:2 7:1 5:2 3:1 4:2 6:1 8:2 6:1 7:5 _:1' },
  layers: [pad('strings', 0.3, { oct: -1 }), arp('harp', '021312', 0.28, { oct: -1 }), bass('bass', 'R.....', 0.34, { len: 5 }),
    lead('flute', 'AB..', 0.42, { when: DAY }), lead('clarinet', '..AB', 0.36, { oct: -1, when: CALM }), lead('ocarina', 'A...', 0.24, { when: ['night', 'calm'] }),
    perc([['shaker', 'o..o..', 1], ['frame', 'x.....', 0.5]], 0.2, { when: DAY }), twinkle('celesta', 0.07, 0.16, { oct: 1, when: 'night' }),
    ...fight({ six: 1, drums: [['snare', '...x.x', 0.7], ['bdrum', 'x.....', 1], ['frame', 'x..x..', 0.5]], ost: ['pizz', '012012'], stab: ['horn'] })] };
TH.spore = { name: 'Sporewood', bpm: 76, root: 62, scale: 'dorian', prog: [0, 3, 0, 3, 6, 3, 0, 0], rev: 0.34,
  phrases: { A: '0:3 2:1 4:4 5:3 4:1 3:2 1:2 2:2 4:2 7:4 5:2 6:2 4:4', B: '6:2 8:2 10:4 9:1 8:1 7:2 5:4 4:2 2:2 1:2 2:2 0:6 _:2' },
  layers: [pad('warmpad', 0.32, { oct: -1 }), arp('kalimba', '0..2.1.3', 0.3), arp('marimba', '..1...2.', 0.2, { oct: -1, bars: [8, 16] }), bass('bass', 'R.....5.', 0.32),
    lead('clarinet', 'A..B', 0.4, { oct: -1, when: CALM }), lead('ocarina', '..A.', 0.24, { when: CALM }), twinkle('celesta', 0.06, 0.14, { oct: 1 }),
    perc([['wood', '..o...o.', 0.5, 52], ['shaker', '....o...', 0.4], ['frame', 'x.......', 0.4, 55]], 0.22, { when: CALM }),
    ...fight({ drums: [['taiko', 'x..x..x.', 0.7], ['frame', '..x...x.', 0.6], ['wood', 'o.oo.oo.', 0.4, 64]], ost: ['marimba', '01210121'], stab: ['reed'] })] };
TH.cog = { name: 'The Cogspire Mountains', bpm: 116, root: 57, scale: 'harm', prog: [0, 0, 3, 4, 0, 5, 3, 4], tight: 1,
  phrases: { A: '0:1 2:1 4:1 2:1 7:2 4:2 6:1 7:1 6:1 4:1 2:2 4:2 3:1 5:1 7:1 5:1 10:2 7:2 8:2 6:2 4:4', B: '7:2 9:1 8:1 7:2 4:2 5:2 7:1 9:1 12:4 10:2 9:1 8:1 7:2 5:2 6:2 8:2 11:4' },
  layers: [arp('musicbox', '02130213', 0.24, { oct: 1 }), bass('pizz', 'R.5.R.5.', 0.34, { oct: -1 }), pad('horn', 0.18, { oct: -1 }),
    lead('celesta', 'AB..', 0.36, { oct: 1, when: CALM }), lead('clarinet', '..AB', 0.34, { when: CALM }),
    perc([['wood', 'x.x.x.x.', 0.5, 62], ['wood', '.x.x.x.x', 0.4, 57], ['rim', '....x.......x...', 0.5], ['anvil', '............................o...', 0.5]], 0.22),
    ...fight({ drums: [['snare', '....x..x....x.xx', 0.6], ['bdrum', 'x.......x..x....', 0.9], ['anvil', '....x.......x...', 0.35]], ost: ['pizz', '00120012'], stab: ['brass', -1, 0.22, 'X..X....'] })] };
TH.steppe = { name: 'The Rootlands Steppe', bpm: 100, root: 64, scale: 'mpent', prog: [0, 0, 3, 0, 2, 0, 3, 0],
  phrases: { A: '5:3 4:1 3:2 4:2 5:2 6:2 5:4 3:2 4:1 5:1 4:2 3:2 2:2 1:2 0:4', B: '2:2 3:2 5:3 4:1 3:4 2:2 1:2 2:1 3:1 4:2 5:2 7:2 5:6 _:2' },
  layers: [drone('reed', [0, 3], 0.2, { oct: -2, every: 2 }), pad('strings', 0.16, { oct: -1 }), arp('lute', '0...0.1.', 0.26, { oct: -1 }),
    lead('ocarina', 'AB..', 0.42, { when: CALM }), lead('reed', '..AB', 0.3, { oct: -1, when: CALM }),
    perc([['frame', 'x..x..x.', 0.8], ['tek', '..o..o.o', 0.5], ['shaker', 'o.o.o.o.', 0.3]], 0.3, { when: DAY }), perc([['frame', 'x.......', 0.6]], 0.22, { when: ['night', 'calm'] }),
    ...fight({ drums: [['taiko', 'x..x..x.x..x.x..', 1], ['frame', '..x..x....x..xx.', 0.6], ['tek', '.o.o.o.o', 0.4]], dg: 0.55, ost: ['pizz', '0.00.0.0'], stab: ['horn'] })] };
TH.isles = { name: 'The Lanternmere Isles', bpm: 60, root: 57, scale: 'lydian', prog: [0, 1, 0, 1, 5, 1, 0, 0], rev: 0.4, loose: 1,
  phrases: { A: '4:4 6:2 7:2 8:4 5:4 4:2 2:2 3:2 4:2 5:6 _:2', B: '7:4 9:2 7:2 8:2 10:2 8:4 6:2 4:2 2:2 4:2 0:8' },
  layers: [pad('glass', 0.36), pad('choir', 0.2, { when: 'night' }), arp('harp', '0.2.4.3.', 0.3), bass('bass', 'R.......', 0.28, { oct: -1, len: 7 }),
    lead('celesta', 'A..B', 0.34, { oct: 1, when: CALM }), lead('ocarina', '..A.', 0.22, { oct: 1, when: DAY }), twinkle('vibes', 0.08, 0.2, { oct: 1 }),
    ...fight({ drums: [['timp', 'x..x..x.', 1, 45], ['bdrum', 'x.......', 0.8], ['tri', '....o...', 0.3]], ost: ['harp', '01230123'], stab: ['choir', 0, 0.26], low: ['bass', 'R...R...', 0.3] }),
    arp('strings', '0.0.0.0.', 0.22, { when: FIGHT, oct: -1, len: 0.7, a: 0.01, r: 0.06 })] };
// ---- the middle, the contested band and the frontiers
TH.wood = { name: 'The Middling Wood', bpm: 88, beats: 3, div: 2, root: 60, scale: 'major', prog: [0, 5, 3, 4, 0, 5, 1, 4],
  phrases: { A: '4:2 7:2 9:2 9:3 8:1 7:2 7:2 5:2 7:2 8:4 _:2', B: '9:2 11:2 9:2 12:3 11:1 9:2 10:2 8:2 5:2 6:2 8:2 4:2' },
  layers: [pad('strings', 0.3, { oct: -1 }), arp('harp', '012.1.', 0.3, { oct: -1 }), bass('pizz', 'R.....', 0.34, { oct: -1 }),
    lead('clarinet', 'AB..', 0.42, { when: CALM }), lead('flute', '..AB', 0.34, { when: DAY }), twinkle('celesta', 0.07, 0.16, { oct: 1, when: 'night' }),
    ...fight({ six: 1, drums: [['frame', 'x..x.x', 0.8], ['bdrum', 'x.....', 0.9], ['snare', '...x..', 0.5]], ost: ['pizz', '012012'], stab: ['horn'] })] };
TH.marches = { name: 'The Shrinking Marches (contested)', bpm: 72, root: 62, scale: 'minor', prog: [0, 0, 5, 4, 0, 3, 5, 4],
  phrases: { A: '4:6 5:2 4:4 2:4 5:4 7:2 5:2 4:8', B: '7:4 8:2 7:2 5:4 3:4 2:2 3:2 5:4 4:6 _:2' },
  layers: [pad('strings', 0.34, { oct: -1 }), arp('harp', '0...2...', 0.24, { oct: -1 }), lead('reed', 'A..B', 0.42, { when: CALM }), ...tension(),
    ...fight({ drums: [['taiko', 'x.....x.x...x...', 1], ['snare', '....x.......x.xx', 0.6]], ost: ['strings', '00.00.0.'], stab: ['brass'] })] };
TH.cold = { name: 'The Cold Chain', bpm: 66, root: 59, scale: 'minor', prog: [0, 5, 0, 6, 0, 5, 3, 0], rev: 0.4,
  phrases: { A: '7:4 4:4 5:2 7:2 9:4 8:2 7:2 4:4 6:4 8:4', B: '4:2 7:2 9:2 11:2 12:4 9:4 10:2 9:2 7:4 7:8' },
  layers: [pad('glass', 0.34), pad('strings', 0.2, { oct: -1 }), pad('choir', 0.18, { when: 'night' }), arp('celesta', '0...2.4.', 0.24, { oct: 1 }),
    lead('ocarina', 'A..B', 0.36, { when: CALM }), twinkle('celesta', 0.05, 0.14, { oct: 2 }), ...tension(),
    ...fight({ drums: [['timp', 'x..x..x.', 1, 47], ['bdrum', 'x.......', 0.8], ['snare', '....x.......x...', 0.5]], ost: ['pizz', '01210121', 0], stab: ['horn'] })] };
TH.clearance = { name: 'The Clearance', bpm: 80, root: 64, scale: 'phrygian', prog: [0, 1, 0, 6, 0, 1, 3, 0],
  phrases: { A: '7:3 8:1 7:2 6:2 5:2 7:2 8:4 7:2 6:1 5:1 4:4 3:2 5:2 3:4', B: '4:2 5:1 4:1 2:4 3:2 5:2 8:4 7:2 5:2 3:2 2:2 1:2 0:6' },
  layers: [drone('warmpad', [0, 4], 0.22, { oct: -2, every: 2 }), pad('strings', 0.2, { oct: -1 }), arp('lute', '0..1..2.', 0.28, { oct: -1 }), lead('reed', 'A..B', 0.44, { when: CALM }),
    perc([['frame', 'x.....o.', 0.7], ['tek', '...o....', 0.4]], 0.22, { when: CALM }), ...tension(),
    ...fight({ drums: [['frame', 'x..x..x.', 1], ['tek', '.oo.oo.o', 0.5], ['bdrum', 'x...x...', 0.8]], ost: ['lute', '01020102'], stab: ['horn'] })] };
TH.lastaisle = { name: 'The Last Aisle', bpm: 64, root: 60, scale: 'phrygian', prog: [0, 0, 1, 0, 0, 5, 1, 0], rev: 0.38,
  phrases: { A: '0:6 1:2 0:8 1:4 3:4 2:2 1:2 0:4', B: '4:4 5:4 5:2 7:2 5:4 3:4 1:4 0:8' },
  layers: [drone('strings', [0, 4], 0.3, { oct: -2, every: 2 }), pad('choir', 0.22, { oct: -1 }), lead('horn', 'A..B', 0.36, { oct: -1, when: CALM }),
    perc([['bdrum', 'x...............', 1], ['anvil', '........................o.......', 0.4]], 0.3), twinkle('musicbox', 0.04, 0.12, { oct: 1 }), ...tension(),
    ...fight({ drums: [['taiko', 'x..x..x.x..x.x..', 1], ['anvil', '....x.......x...', 0.3], ['snare', '............x.xx', 0.5]], ost: ['strings', '0.00.0.0'], stab: ['brass'] })] };
// ---- your store: cosy bossa muzak on the main motif, on a tape that is not well
TH.shop = { name: 'Your store (cursed muzak)', bpm: 96, root: 60, scale: 'major', sev: 1, prog: [0, 5, 1, 4, 0, 5, 1, 4], warble: 5, sag: 110, rev: 0.16,
  curse: bar => Math.floor(bar / 8) % 3 === 2 && bar % 8 >= 4,
  phrases: { A: '4:2 7:1 8:1 9:3 8:1 7:2 5:2 4:4 3:2 6:1 7:1 8:3 7:1 6:2 4:2 8:4', B: '9:2 8:1 7:1 9:2 11:2 12:3 11:1 9:4 10:2 8:2 7:2 5:2 6:2 8:2 4:4' },
  layers: [chord('epiano', 'x..x..x...x.x...', 0.24, { len: 1.6, voices: 4 }), bass('bass', 'R..5R..5', 0.4), pad('organ', 0.1),
    lead('vibes', 'AB..', 0.4), lead('flute', '..AB', 0.24), drone('choir', [0], 0.3, { oct: -1, tr: 6, curse: 1 }),
    perc([['hat', 'o.o.o.o.', 0.5], ['rim', '..x..x..x...x.x.', 0.6], ['brush', '....o.......o...', 0.5], ['shaker', '.o.o.o.o', 0.3]], 0.2)] };
// ---- the Endcap: the same tune in the wrong scale, slow, under a drone. The cursed supermarket.
TH.megastore = { ...TH.shop, name: 'The Endcap (the cursed supermarket)', bpm: 70, root: 57, scale: 'cursed', warble: 14, sag: 170, rev: 0.4, curse: bar => bar % 8 >= 6,
  layers: [chord('epiano', 'x..x..x...x.x...', 0.2, { len: 1.6, voices: 4, when: CALM }), bass('bass', 'R..5R..5', 0.34), pad('organ', 0.2), drone('strings', [0, 4], 0.26, { oct: -2, every: 2 }),
    lead('vibes', 'AB..', 0.34, { when: CALM }), lead('organ', '..AB', 0.2, { when: CALM }), drone('choir', [0], 0.3, { oct: -1, tr: 6, curse: 1 }),
    perc([['hat', 'o.o.o.o.', 0.4], ['rim', '..x..x..x...x.x.', 0.5]], 0.16, { when: CALM }), ...tension(),
    ...fight({ drums: [['taiko', 'x..x..x.x..x.x..', 1], ['anvil', '....x.......x...', 0.3], ['snare', '....x.......x.xx', 0.5]], ost: ['strings', '0.00.0.0'], stab: ['brass'] })] };
// ---- dungeons: mostly air, a drone and a lonely phrase; the fight brings the drums
const dun = o => ({ name: o.name, bpm: 56, root: o.root, scale: o.scale, prog: [0, 0, 5, 4, 0, 0, 3, 0], rev: 0.45, warble: o.warble || 0, sag: 60, curse: o.warble ? bar => bar % 8 === 7 : null,
  phrases: { A: '4:6 5:2 4:4 2:4 0:8 _:8', B: '7:4 6:2 5:2 4:8 3:4 2:4 0:8' },
  layers: [drone(o.pad || 'strings', [0, 4], 0.3, { oct: -2, every: 2 }), pad('choir', 0.14, { oct: -1, bars: [8, 16] }), lead(o.lead, 'A..B', 0.34, { oct: o.oct ?? 0, when: CALM }),
    twinkle(o.arp, 0.05, 0.2, { oct: 1 }), perc([['bdrum', 'x...............................', 1]], 0.3),
    ...fight({ drums: [['taiko', 'x..x..x.', 0.9], ['bdrum', 'x...x...', 0.7], ['snare', '............x.o.', 0.4]], dg: 0.5, ost: ['strings', '0.0.0.0.'], stab: ['brass'] })] });
const DUN = {
  dun_root_cellar: { name: 'The Root Cellar', root: 62, scale: 'minor', lead: 'reed', oct: -1, arp: 'pizz' },
  dun_fungal_deeps: { name: 'The Fungal Deeps', root: 62, scale: 'dorian', lead: 'clarinet', oct: -1, arp: 'kalimba', pad: 'warmpad' },
  dun_bone_pantry: { name: 'The Bone Pantry', root: 61, scale: 'phrygian', lead: 'marimba', arp: 'marimba' },
  dun_ember_warehouse: { name: 'The Ember Warehouse', root: 57, scale: 'harm', lead: 'horn', oct: 0, arp: 'bell' },
  dun_freezer_aisle: { name: 'The Freezer Aisle', root: 59, scale: 'minor', lead: 'celesta', oct: 1, arp: 'celesta', pad: 'glass' },
  dun_lost_and_found: { name: 'The Lost & Found', root: 60, scale: 'whole', lead: 'vibes', arp: 'musicbox', pad: 'warmpad' },
  dun_grand_closing: { name: 'The Grand Closing', root: 57, scale: 'cursed', lead: 'organ', arp: 'musicbox', pad: 'choir', warble: 12 },
};
for (const [id, o] of Object.entries(DUN)) TH['dun:' + id] = dun(o);
TH.dungeon = dun({ name: 'Dungeon', root: 62, scale: 'minor', lead: 'reed', oct: -1, arp: 'pizz' });
// ---- bosses
TH.boss = { name: 'Boss', bpm: 138, root: 62, scale: 'harm', prog: [0, 0, 5, 4, 0, 0, 3, 4], rev: 0.24,
  phrases: { A: '0:2 0:1 2:1 4:4 5:2 4:2 2:2 4:2 7:3 5:1 9:4 8:2 6:2 4:4', B: '7:2 7:1 9:1 11:4 12:2 11:2 9:2 7:2 10:3 9:1 7:2 5:2 6:2 8:2 11:4' },
  layers: [arp('strings', '0.00.0.0', 0.3, { oct: -1, len: 0.7, a: 0.008, r: 0.05 }), bass('bass', 'R.R.R.R.', 0.4, { len: 1 }), pad('choir', 0.2),
    perc([['taiko', 'x..x..x.x..x..xx', 1], ['snare', '....x.......x...', 0.7], ['hat', 'oooooooo', 0.25], ['anvil', '............x...............x.x.', 0.3], ['timp', 'x.......x..x....', 0.8, 38]], 0.46),
    lead('brass', 'ABAB', 0.4, { oct: -1 }), chord('horn', 'X.......', 0.24, { oct: -1, len: 4 }),
    perc([['cym', 'x...............................', 0.5], ['snare', '..x...x...x...xx', 0.5]], 0.4, { when: 'p2' })] };
// Grubb, Warden of Two Rocks. Two chords, Rock and Other Rock, walked between for ever; it never resolves and he never dies.
TH.grubb = { name: 'The Two Rocks (Grubb)', bpm: 76, root: 53, scale: 'mixo', prog: [0, 6, 0, 6, 0, 6, 3, 6], rev: 0.26,
  phrases: { A: '0:4 2:2 4:2 3:4 1:4 4:4 5:2 4:2 3:2 1:2 -1:4', B: '7:4 5:2 4:2 6:4 3:4 5:2 7:2 9:4 8:2 6:2 3:4' },
  layers: [bass('tuba', 'R..R5...', 0.5, { oct: -1, len: 2.5 }), chord('pizz', '..x...x.', 0.3, { len: 1 }), pad('strings', 0.2), perc([['timp', 'x...o...', 1, 41], ['bdrum', 'x.......', 0.7]], 0.4),
    lead('horn', 'AB..', 0.42), lead('clarinet', '..AB', 0.34, { oct: 1 }),
    perc([['snare', '..x...x.', 0.6], ['taiko', 'x...x...', 0.8]], 0.4, { when: FIGHT }), chord('brass', 'X.......', 0.22, { len: 3, when: FIGHT }),
    arp('strings', '01020102', 0.3, { len: 0.7, a: 0.008, r: 0.05, when: 'p2' }), perc([['anvil', '..x...x...x..x.x', 0.5], ['hat', 'oooooooo', 0.3]], 0.4, { when: 'p2' })] };
// ---- capitals: the region's own tune with the market's band under it
const cap = (base, name, bpm, kit) => ({ ...base, name, bpm, layers: [...base.layers.filter(L => L.when !== FIGHT && L.when !== 'tension').map(L => L.kind === 'lead' && L.form === 'AB..' ? { ...L, form: 'ABAB', when: 'always' } : L), ...kit] });
TH['cap:crumbton'] = cap(TH.vale, 'Crumbton', 66, [chord('lute', 'x..x.x', 0.22, { oct: -1, len: 1.5 }), perc([['tamb', '..x..x', 0.6], ['frame', 'x..x..', 0.6]], 0.26), bass('bass', 'R..5..', 0.34)]);
TH['cap:mulch_halls'] = cap(TH.spore, 'The Mulch Halls', 84, [chord('marimba', 'x..x..x.', 0.22, { oct: -1, len: 1 }), perc([['shaker', 'o.o.o.o.', 0.5], ['wood', '..x...x.', 0.5, 55], ['frame', 'x...x...', 0.5]], 0.26)]);
TH['cap:gearhold'] = cap(TH.cog, 'Gearhold', 120, [chord('brass', 'x...x...', 0.12, { len: 1 }), perc([['brush', '....x.......x...', 0.6], ['hat', 'o.o.o.o.', 0.4]], 0.22)]);
TH['cap:snoutfall'] = cap(TH.steppe, 'Snoutfall', 108, [chord('lute', 'x.x..x.x', 0.24, { oct: -1, len: 1 }), perc([['frame', 'x..x..x.', 0.9], ['tek', '.oo.oo.o', 0.5], ['tamb', '..x...x.', 0.5]], 0.32), bass('bass', 'R...R.5.', 0.34)]);
TH['cap:wickhaven'] = cap(TH.isles, 'Wickhaven', 72, [chord('vibes', 'x...x...', 0.2, { len: 3 }), perc([['tri', '....o...', 0.5], ['shaker', 'o...o...', 0.3]], 0.2)]);
export const THEMES = TH;
export const REGION_THEME = { breadbasket_vale: 'vale', sporewood: 'spore', cogspire: 'cog', rootlands: 'steppe', lanternmere: 'isles', middling_wood: 'wood', shrinking_marches: 'marches', cold_chain: 'cold', the_clearance: 'clearance', last_aisle: 'lastaisle' };
export const themeOf = id => TH[id] || (id && id.startsWith('dun:') ? TH.dungeon : null);

// ---------------------------------------------------------------------------------------------------------
const parsed = new Map();
function parse(str) {
  let p = parsed.get(str); if (p) return p;
  p = []; let at = 0;
  for (const tok of str.trim().split(/\s+/)) { const [d, l] = tok.split(':'), len = +l || 1; if (d !== '_') p.push({ at, deg: +d, len }); at += len; }
  p.total = at; parsed.set(str, p); return p;
}
const ARP = [0, 2, 4, 7, 9, 11];
// How loud each instrument's sample plays for a layer gain of 1. Every sample is normalized to the same peak, which
// makes a held tone far louder than a pluck or a click; this evens them out, so a layer's g means the same thing
// whatever plays it (tools/audio-check.mjs --balance prints what each layer comes to).
export const TRIM = { strings: 0.6, choir: 0.8, glass: 0.55, warmpad: 0.7, organ: 0.6, flute: 0.9, ocarina: 0.7, clarinet: 0.9, horn: 0.9, brass: 1.1, tuba: 1, reed: 1,
  harp: 2, lute: 2.2, pizz: 2, kalimba: 1.5, marimba: 1.5, musicbox: 1.5, celesta: 1.4, vibes: 1.2, epiano: 1.1, bell: 1.3, bass: 1.4, timp: 1.5,
  kick: 1.4, bdrum: 1.5, taiko: 1.5, frame: 1.5, snare: 1.6, tek: 2.2, shaker: 2.4, tamb: 2.4, wood: 2, rim: 2.4, hat: 2.4, brush: 2.4, anvil: 1.6, clave: 2, bongo: 1.6, tri: 1.5, cym: 1.3, gong: 1 };
// the envelope a layer plays an instrument with: [attack, release] seconds
export const envOf = (L, I) => [L.a ?? (L.kind === 'pad' || L.kind === 'drone' ? 0.45 : I.sus ? 0.035 : 0.003), L.r ?? (L.kind === 'pad' || L.kind === 'drone' ? 0.9 : I.sus ? 0.14 : 0.09)];
const whenOf = (w, m) => { let f = 1; for (const k of Array.isArray(w) ? w : [w || 'always']) f *= k === 'calm' ? 1 - 0.7 * m.combat : k === 'combat' ? m.combat : k === 'day' ? 1 - m.night : k === 'night' ? m.night : k === 'tension' ? m.tension * (1 - 0.6 * m.combat) : k === 'p2' ? m.p2 : 1; return f; };

// The notes of one bar of one layer: emit(instrument, midi, step (may be fractional), length in steps, velocity)
export function barNotes(T, L, bar, emit) {
  const S = (T.beats || 4) * (T.div || 2), cyc = T.cyc || 16, cb = bar % cyc;
  if (L.bars && (cb < L.bars[0] || cb >= L.bars[1])) return;
  const cursed = !!(T.curse && T.curse(bar));
  if (L.curse && !cursed) return;
  const sc = SCALES[cursed ? 'cursed' : T.scale], n = sc.length, r = T.prog[bar % T.prog.length], oct = L.oct || 0;
  const N = (d, o = 0) => T.root + 12 * o + 12 * Math.floor(d / n) + sc[((d % n) + n) % n];
  const near = (d, c) => { let p = N(d, oct); while (p - c > 6) p -= 12; while (c - p > 6) p += 12; return p; };
  const centre = T.root + 12 * oct + 5;
  const voicing = k => { const out = []; for (let i = 0; i < (k || (T.sev ? 4 : 3)); i++) out.push(near(r + 2 * i, centre)); return out; };
  const patAt = (pat, s) => pat[(bar * S + s) % pat.length];
  switch (L.kind) {
    case 'pad': { const ev = L.every || 1; if (bar % ev) return; for (const p of voicing(L.voices)) emit(L.inst, p, 0, S * ev + 0.6, 0.9); break; }
    case 'drone': { const ev = L.every || 1; if (bar % ev) return; for (const d of L.degs) emit(L.inst, N(d, oct) + (L.tr || 0), 0, S * ev + 0.8, 0.9); break; }
    case 'chord': for (let s = 0; s < S; s++) { const c = patAt(L.pat, s); if (c === '.') continue; for (const p of voicing(L.voices)) emit(L.inst, p, s, L.len || 1.5, c === 'X' ? 1 : 0.8); } break;
    case 'arp': for (let s = 0; s < S; s++) { const c = patAt(L.pat, s); if (c === '.') continue; emit(L.inst, N(r + ARP[+c] || r, oct), s, L.len || 2, s === 0 ? 1 : 0.8); } break;
    case 'bass': for (let s = 0; s < S; s++) { const c = patAt(L.pat, s); if (c === '.') continue; emit(L.inst, N(c === '5' ? r + 4 : c === '3' ? r + 2 : c === '8' ? r + 7 : r, oct), s, L.len || 2, s === 0 ? 1 : 0.85); } break;
    case 'perc': for (const [inst, pat, g = 1, midi = 60] of L.kit) for (let s = 0; s < S; s++) { const c = patAt(pat, s); if (c !== '.') emit(inst, midi, s, 8, g * (c === 'X' ? 1.25 : c === 'o' ? 0.5 : 1)); } break;
    case 'lead': {
      const plen = T.plen || 4, ch = L.form[Math.floor(cb / plen) % L.form.length]; if (ch === '.') return;
      const P = parse(T.phrases[ch]), b0 = (cb % plen) * S;
      for (const nt of P) if (nt.at >= b0 && nt.at < b0 + S) emit(L.inst, N(nt.deg, oct), nt.at - b0, nt.len * (L.leg ?? 0.94), nt.at % (S / (T.beats || 4) * 2) === 0 ? 1 : 0.86);
      break;
    }
    case 'twinkle': { const rr = rng(bar * 7919 + L.inst.length * 131 + 3); for (let s = 0; s < S; s++) if (rr() < L.prob) { let p = N(r + ARP[Math.floor(rr() * 5)], oct); while (p > 93) p -= 12; emit(L.inst, p, s, 3, 0.5 + rr() * 0.5); } break; }
    default: break;
  }
}
// every sample a theme will ask for (one pass over its whole cycle)
export function samplesOf(T) {
  const set = new Map(), add = (inst, midi) => { const s = sampleFor(inst, midi); set.set(inst + ':' + s.midi, [inst, s.midi]); };
  for (const curse of T.curse ? [null, () => true] : [null]) for (const L of T.layers) for (let b = 0; b < (T.cyc || 16); b++) barNotes({ ...T, curse }, L.kind === 'twinkle' ? { ...L, prob: 2 } : L, b, add);
  return [...set.values()];
}

export function createMusic(E) {
  const M = { want: null, wantFade: 2.5, cur: null, players: [], loading: null, mix: { combat: 0, night: 0, tension: 0, p2: 0 }, target: { combat: 0, night: 0, tension: 0, p2: 0 }, stats: { switches: 0, notes: 0, bars: 0 }, lastTick: 0 };
  const AHEAD = 0.45;

  function note(P, node, inst, midi, t, dur, vel, L) {
    const I = INSTR[inst]; if (!I) return;
    const s = sampleFor(inst, midi), b = E.buffer('i', inst, s.midi); if (!b) return;
    const ctx = E.ctx, src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = s.rate;
    if (P.detune && src.detune && !I.drum) P.detune.connect(src.detune);
    const g = ctx.createGain(), life = b.duration / s.rate;
    let [a, r] = envOf(L, I); vel *= TRIM[inst] ?? 1;
    dur = Math.min(dur, life - 0.03); a = Math.min(a, dur * 0.5);
    const end = t + dur;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + a);
    g.gain.setValueAtTime(vel, Math.max(t + a, end)); g.gain.linearRampToValueAtTime(0, end + r);
    src.connect(g); g.connect(node);
    src.start(t); src.stop(Math.min(end + r, t + life) + 0.02);
    src.onended = () => { try { g.disconnect(); } catch { } };
    M.stats.notes++;
  }
  function scheduleBar(P, bar, t0, only, after = -1) {
    const T = P.T, S = (T.beats || 4) * (T.div || 2), step = 60 / T.bpm / (T.div || 2), sw = (T.swing || 0) * step, jit = T.tight ? 0 : T.loose ? 0.02 : 0.008;
    if (T.curse && P.sag && !only) { const c = T.curse(bar), was = P.cursed; if (c !== was) { P.cursed = c; P.sag.offset.setTargetAtTime(c ? -(T.sag || 100) : 0, t0, c ? 0.5 : 0.25); } }
    for (const pl of P.layers) {
      if (only && !only.includes(pl)) continue;
      if (!only && !P.all && pl.f < 0.02) { pl.skipped = bar; continue; }
      barNotes(T, pl.L, bar, (inst, midi, s, len, vel) => {
        const t = t0 + s * step + (s % 2 === 1 ? sw : 0) + (pl.L.kind === 'perc' && T.tight ? 0 : (P.r() - 0.5) * jit);
        if (t < after) return;
        note(P, pl.node, inst, midi, Math.max(t, t0), len * step, vel * (0.92 + P.r() * 0.16), pl.L);
      });
    }
    M.stats.bars++;
  }
  function makePlayer(id, T, t0, fadeIn) {
    const ctx = E.ctx, out = ctx.createGain();
    out.gain.setValueAtTime(0, t0); out.gain.setTargetAtTime(T.gain ?? 0.9, t0, Math.max(0.02, fadeIn / 3.5));
    out.connect(E.buses.music.in);
    E.buses.music.send.gain.setTargetAtTime(T.rev ?? 0.22, t0, 0.6);   // how much room this theme sits in
    const P = { id, T, out, bar: 0, barTime: t0 + 0.06, r: rng(id.length * 977 + 5), layers: [], detune: null, sag: null, cursed: false, recent: [], all: !!E.offline };
    for (const L of T.layers) { const node = ctx.createGain(), f = whenOf(L.when, M.mix); node.gain.value = L.g * f; node.connect(out); P.layers.push({ L, node, f, skipped: -1 }); }
    if (T.warble) {
      // tape wow: a slow LFO on every pitched note's detune, plus a sag that the cursed bars pull down
      const sum = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(), sag = ctx.createConstantSource();
      lfo.frequency.value = 0.37; lg.gain.value = T.warble; lfo.connect(lg); lg.connect(sum); sag.offset.value = 0; sag.connect(sum); lfo.start(t0); sag.start(t0);
      P.detune = sum; P.sag = sag; P.lfo = lfo;
    }
    return P;
  }
  function retire(P, fade) {
    const t = E.ctx.currentTime;
    P.out.gain.cancelScheduledValues(t); P.out.gain.setTargetAtTime(0, t, fade / 3.5);
    P.deadAt = t + fade * 1.5 + 4;
  }
  function advance(P, until) {
    const T = P.T, barDur = 60 / T.bpm * (T.beats || 4);
    while (P.barTime < until) { scheduleBar(P, P.bar, P.barTime); P.recent.push([P.bar, P.barTime]); if (P.recent.length > 3) P.recent.shift(); P.barTime += barDur; P.bar++; }
  }
  function begin(id) {
    const T = themeOf(id); if (!T) return;
    const mine = M.loading = id;
    Promise.all(samplesOf(T).map(([inst, m]) => E.need('i', inst, m, true))).then(() => {
      if (M.loading !== mine) return;
      M.loading = null;
      if (M.want !== id || !E.running()) return;
      const t = E.ctx.currentTime, first = !M.cur;
      for (const p of M.players) if (!p.deadAt) retire(p, M.wantFade);
      const P = makePlayer(id, T, t + (first ? 0.05 : M.wantFade * 0.25), first ? 1.2 : Math.max(0.6, M.wantFade * 0.6));
      M.players.push(P); M.cur = P; M.stats.switches++;
    });
  }
  // which theme should be playing (cross-fades over `fade` seconds once its instruments are ready)
  M.set = (id, o = {}) => { if (M.want === id) return; M.want = id; M.wantFade = o.fade ?? 2.5; if (id == null && E.ctx) { for (const p of M.players) if (!p.deadAt) retire(p, M.wantFade); M.cur = null; } };
  M.setMix = m => Object.assign(M.target, m);
  // call every frame (or at least a few times a second)
  M.tick = () => {
    if (!E.running()) return;
    const now = E.ctx.currentTime, dt = Math.min(0.5, Math.max(0, now - M.lastTick)); M.lastTick = now;
    for (const k of Object.keys(M.mix)) { const d = M.target[k] - M.mix[k], rate = k === 'combat' ? (d > 0 ? 2.2 : 0.3) : k === 'p2' ? 1.2 : 0.5; M.mix[k] += Math.sign(d) * Math.min(Math.abs(d), rate * dt); }
    if (M.want && (!M.cur || M.cur.id !== M.want) && M.loading !== M.want) begin(M.want);
    for (let i = M.players.length - 1; i >= 0; i--) {
      const P = M.players[i];
      if (P.deadAt) { if (now > P.deadAt) { try { P.out.disconnect(); P.lfo?.stop(); P.sag?.stop(); } catch { } M.players.splice(i, 1); } continue; }
      const woke = [];
      for (const pl of P.layers) { const f = whenOf(pl.L.when, M.mix); if (Math.abs(f - pl.f) > 0.004) { if (pl.f < 0.02 && f >= 0.02) woke.push(pl); pl.f = f; pl.node.gain.setTargetAtTime(pl.L.g * f, now, 0.12); } }
      if (P.barTime < now - 0.2) P.barTime = now + 0.05;        // the tab slept: pick the beat up from here
      if (woke.length) for (const [bar, t0] of P.recent) scheduleBar(P, bar, t0, woke, now + 0.03);   // a layer that just came in joins the bar already playing
      advance(P, now + AHEAD);
    }
  };
  // Offline: schedule a whole theme for `dur` seconds at once. timeline: [[seconds, { combat, night, tension, p2 }], ...]
  M.offline = async (id, dur, timeline = [], solo = null) => {
    const T = themeOf(id); if (!T) throw new Error('no theme ' + id);
    await Promise.all(samplesOf(T).map(([inst, m]) => E.need('i', inst, m)));
    Object.assign(M.mix, { combat: 0, night: 0, tension: 0, p2: 0 }, timeline[0] && timeline[0][0] <= 0 ? timeline[0][1] : {});
    const P = makePlayer(id, T, 0, 0.3); P.all = true; M.players.push(P); M.cur = P; M.want = id;
    const mix = { ...M.mix };
    if (solo != null) P.layers.forEach((pl, i) => { pl.node.gain.value = i === solo ? pl.L.g : 0; });      // one layer alone, at its written gain (tools: balance)
    else for (const [t, m] of timeline) { Object.assign(mix, m); for (const pl of P.layers) pl.node.gain.setTargetAtTime(pl.L.g * whenOf(pl.L.when, mix), Math.max(0, t), 0.5); }
    advance(P, dur);
    return P;
  };
  M.state = () => ({ want: M.want, playing: M.cur?.id || null, name: M.cur ? M.cur.T.name : null, bar: M.cur?.bar || 0, loading: M.loading, players: M.players.length, mix: Object.fromEntries(Object.entries(M.mix).map(([k, v]) => [k, +v.toFixed(2)])), target: { ...M.target }, notes: M.stats.notes });
  return M;
}
