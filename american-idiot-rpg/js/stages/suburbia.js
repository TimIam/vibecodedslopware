// JESUS OF SUBURBIA / SNEAKING OUT: top-down stealth out of the family house at night, one room
// for each of the song's five movements. D-pad moves, hold B to tiptoe, A grabs. A shared NOISE
// meter fills when you stomp and drains when you're quiet; the dog, Mom on the couch, the little
// brother behind his door and a motion-sensor porch light all stand between you and the street.
import { W, H, P, rect, px, line, ellipse, ring, poly, bake, mix, win } from '../gfx.js';
import { text, measure, wrap } from '../font.js';
import { topBar, hearts, Pops, Particles } from '../hud.js';
import { person, drawPerson, ICONS } from '../sprites.js';
import { getSong, register } from '../songs.js';

const OY = 16;            // map row 0 starts here (12 rows of 16px, down to y 208)
const WALK = 56, TIP = 26;

// ----------------------------------------------------------------- night colours
const N = {
  void: '#06060c',
  wood0: '#1e130d', wood1: '#33211a', wood2: '#3b271e', wood3: '#4a3226',
  carp0: '#13172d', carp1: '#1b2040', carp2: '#262d52',
  lino0: '#182030', lino1: '#263046', lino2: '#36425e',
  wall0: '#171930', wall1: '#21254a', wall2: '#2a2f58', mold: '#3a4070', base: '#0b0b15', baseHi: '#2c2e48',
  top0: '#0a0a12', top1: '#262840',
  grass0: '#0a170e', grass1: '#102416', grass2: '#17311e', grass3: '#204228',
  stone0: '#1c1c26', stone1: '#2e2e3a', stone2: '#41414f',
  plank0: '#24190f', plank1: '#3a2a1e', plank2: '#4b3826',
  side0: '#161c2c', side1: '#202a40', side2: '#2a3550',
  roof0: '#0c0c16', roof1: '#18182a', roof2: '#23233a',
  fence0: '#2e2e40', fence1: '#5c5c76', fence2: '#7c7c98',
  hedge0: '#051108', hedge1: '#0c2211', hedge2: '#14321b', hedge3: '#1d4426',
};
function hsh(x, y) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ----------------------------------------------------------------- the house
// Map chars: ' ' void, '#' wall, '.' floor, 'D' exit. Yard: R roof, W siding, O front door,
// p porch, g grass, s stone path, F fence, h hedge, n neighbour's yard, G gate.
const ROOMS = [
  {
    roman: 'I', name: 'JESUS OF SUBURBIA', song: 'suburbia', floor: 'carpet', who: 'MOM',
    hint: ['Grab GUITAR, JACKET and CASH with Ⓐ.', 'Hold Ⓑ to tiptoe. Mind the junk on the floor.'],
    map: [
      '                ',
      '  ############  ',
      '  #..........#  ',
      '  #..........#  ',
      '  #..........#  ',
      '  #..........#  ',
      '  #..........#  ',
      '  #..........#  ',
      '  #..........#  ',
      '  #####DD#####  ',
      '                ',
      '                ',
    ],
    start: [100, 72, 'down'], exit: { x: 112, y: 166, w: 32, h: 12 },
    noise: { walk: 3, tip: 1, decay: 22 }, parT: 34,
    decor: [{ k: 'poster', c: 4, col: P.red }, { k: 'window', c: 7 }, { k: 'poster2', c: 10, col: '#3fd0d8' }, { k: 'clock', c: 12 }],
    furn: [
      { k: 'bed', x: 50, y: 50, w: 30, h: 46 }, { k: 'desk', x: 158, y: 50, w: 48, h: 16 },
      { k: 'stand', x: 194, y: 104, w: 12, h: 20 }, { k: 'chair', x: 52, y: 134, w: 16, h: 16 }, { k: 'amp', x: 184, y: 140, w: 22, h: 18 },
    ],
    rug: { x: 92, y: 82, w: 72, h: 50 },
    items: [
      { id: 'cash', name: 'CASH', x: 184, y: 72, req: true }, { id: 'guitar', name: 'GUITAR', x: 186, y: 116, req: true },
      { id: 'jacket', name: 'JACKET', x: 76, y: 144, req: true },
    ],
    hazards: [{ k: 'board', x: 110, y: 96, w: 20, h: 8 }, { k: 'cds', x: 86, y: 121, w: 12, h: 7 }, { k: 'toy', x: 146, y: 140, w: 9, h: 6 }],
    hz: [30, 6],
    lights: [{ k: 'moon', x: 120, y: 64, rx: 26, ry: 14 }, { k: 'lamp', x: 182, y: 60, rx: 22, ry: 14 }],
    bot: [[184, 74, 'grab'], [184, 100], [184, 116, 'grab'], [140, 118], [74, 118], [78, 143, 'grab'], [128, 150], [128, 172]],
  },
  {
    roman: 'II', name: 'CITY OF THE DAMNED', song: 'suburbia-2', floor: 'wood', who: 'LITTLE BROTHER',
    hint: ['Creaky boards! Tiptoe over the cracked planks.', 'When the light under his door is on, he listens.'],
    map: [
      '                ',
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '##########.....#',
      '         #.....#',
      '         #.....#',
      '         #.....#',
      '         #.....#',
      '         ###DD##',
      '                ',
    ],
    start: [28, 72, 'right'], exit: { x: 192, y: 180, w: 32, h: 12 },
    noise: { walk: 12, tip: 1.5, decay: 18 }, parT: 30,
    decor: [{ k: 'photo', c: 2 }, { k: 'door', c: 4, light: true }, { k: 'photo', c: 7 }, { k: 'door', c: 9 }, { k: 'photo', c: 11 }, { k: 'door', c: 13 }],
    furn: [{ k: 'side', x: 112, y: 84, w: 16, h: 12 }],
    items: [{ id: 'photo', name: 'OLD PHOTO', x: 120, y: 80, bonus: true }],
    creaks: [[3, 2], [3, 4], [5, 2], [5, 3], [5, 4], [7, 3], [8, 2], [9, 4], [11, 2], [11, 3], [11, 4], [13, 3], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [11, 8], [13, 8]],
    hz: [34, 7],
    lights: [{ k: 'lamp', x: 200, y: 150, rx: 26, ry: 16 }],
    bot: [[100, 72], [120, 74, 'grab'], [168, 72], [200, 72], [200, 100], [200, 150], [208, 172], [208, 186]],
  },
  {
    roman: 'III', name: "I DON'T CARE", song: 'suburbia-3', floor: 'lino', who: 'THE DOG',
    hint: ["Don't wake the dog. Tiptoe when you're close.", 'Moving fast near him is the worst idea.'],
    map: [
      '                ',
      ' ############## ',
      ' #............# ',
      ' #............# ',
      ' #............# ',
      ' #............# ',
      ' #............D ',
      ' #............D ',
      ' #............# ',
      ' #............# ',
      ' ############## ',
      '                ',
    ],
    start: [44, 82, 'down'], exit: { x: 230, y: 112, w: 12, h: 32 },
    noise: { walk: 9, tip: 1, decay: 20 }, parT: 30,
    decor: [{ k: 'window', c: 4 }, { k: 'calendar', c: 9 }],
    furn: [
      { k: 'counter', x: 32, y: 48, w: 144, h: 18 }, { k: 'fridge', x: 192, y: 48, w: 30, h: 30 },
      { k: 'island', x: 96, y: 98, w: 64, h: 26 }, { k: 'table', x: 36, y: 124, w: 40, h: 28 }, { k: 'dogbed', x: 180, y: 148, w: 34, h: 22 },
    ],
    items: [{ id: 'snack', name: 'SNACK CAKE', x: 82, y: 138, bonus: true }],
    hazards: [{ k: 'pan', x: 58, y: 100, w: 12, h: 7 }],
    hz: [40, 8],
    dog: { x: 197, y: 158, r: 62 },
    lights: [{ k: 'fridge', x: 207, y: 86, rx: 20, ry: 10 }, { k: 'moon', x: 72, y: 74, rx: 24, ry: 10 }],
    bot: [[60, 80], [86, 94], [86, 136, 'grab'], [86, 92], [178, 86], [216, 92], [216, 128], [233, 128]],
  },
  {
    roman: 'IV', name: 'DEARLY BELOVED', song: 'suburbia-4', floor: 'carpet', who: 'MOM',
    hint: ['Mom fell asleep in front of the TV.', 'When she stirs, FREEZE or get behind something.'],
    map: [
      '                ',
      '################',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '#..............#',
      '############DD##',
      '                ',
    ],
    start: [28, 72, 'right'], exit: { x: 192, y: 180, w: 32, h: 12 },
    noise: { walk: 10, tip: 1.5, decay: 20 }, parT: 34,
    decor: [{ k: 'photo', c: 3 }, { k: 'window', c: 5 }, { k: 'photo', c: 11 }],
    furn: [
      { k: 'tv', x: 110, y: 48, w: 36, h: 14 }, { k: 'shelf', x: 206, y: 48, w: 32, h: 14 }, { k: 'ctable', x: 100, y: 84, w: 56, h: 12 },
      { k: 'couch', x: 82, y: 116, w: 92, h: 26 }, { k: 'armchair', x: 30, y: 112, w: 28, h: 26 }, { k: 'plant', x: 184, y: 120, w: 14, h: 14 },
      { k: 'lamp', x: 18, y: 156, w: 12, h: 12 },
    ],
    rug: { x: 90, y: 74, w: 76, h: 34 },
    items: [{ id: 'remote', name: 'TV REMOTE', x: 128, y: 80, bonus: true }],
    mom: { x: 96, y: 124 },
    cover: ['armchair', 'plant', 'tv', 'shelf'],
    lights: [{ k: 'lamp', x: 24, y: 150, rx: 22, ry: 14 }],
    bot: [[60, 76], [128, 78, 'grab'], [196, 78], [214, 110], [214, 160], [208, 186]],
  },
  {
    roman: 'V', name: 'TALES OF ANOTHER BROKEN HOME', song: 'suburbia-5', outdoor: true, who: 'THE NEIGHBORS',
    hint: ['Tiptoe past the porch light sensor.', 'Time the sprinkler. The dog next door bites.'],
    map: [
      'RRRRRRRRRRRRRFnn',
      'WWWWWWWOOWWWWFnn',
      'gggggppppppggFnn',
      'gggggppppppggFnn',
      'gghggggssggggFnn',
      'gghggggssgghgFnn',
      'gggggggssggggFnn',
      'gggggggssggggFnn',
      'gggggggssggggFnn',
      'ghhggggssgghhFnn',
      'gggggggssssssFnn',
      'FFFFFFFFFFFGGFnn',
    ],
    start: [128, 62, 'down'], exit: { x: 176, y: 198, w: 32, h: 10 },
    noise: { walk: 8, tip: 1, decay: 22 }, parT: 30,
    furn: [],
    items: [{ id: 'key', name: 'SPARE KEY', x: 26, y: 108, bonus: true }],
    porch: { x: 128, y: 62, r: 46, lx: 128, ly: 38 },
    sprinkler: { x: 88, y: 136, reach: 52 },
    ndog: { x: 238, y0: 64, y1: 194 },
    lights: [{ k: 'street', x: 192, y: 206, rx: 40, ry: 14 }],
    bot: [[60, 70, 'tip'], [20, 70], [22, 110, 'grab'], [20, 70], [44, 70], [108, 84, 'tip'], [128, 96, 'wait'], [128, 184], [192, 184], [192, 204]],
  },
];
const CREAK = ROOMS.map(R => new Set((R.creaks || []).map(([c, r]) => c + ',' + r)));
const PASS = '.DpgsG';

// ----------------------------------------------------------------- music
// Five movements, five feels. All original; only tempo and colour borrowed from the record.
const SONG1 = {
  title: 'I. Jesus of Suburbia', bpm: 126, key: 'E', mode: 'major',
  ins: { lead: 'sqLead', bass: 'bassP', arp: 'acou' }, oct: { lead: 5, bass: 2, arp: 4 },
  parts: {
    A: {
      chords: '1 4 1 5', gtr: 'm.m.m.m.m.m.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.......x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      lead: "5 - 5 - 6 - 5 - 3 - - - 2 - 1 - | 1 - - - 2 - 3 - 2 - - - - - - - | 5 - 5 - 6 - 1' - 6 - 5 - 3 - - - | 2 - - - 3 - 2 - 7, - - - - - - -",
    },
    B: {
      chords: '6 4 1 5', gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.xo' },
      lead: "1' - - - 7 - 6 - 5 - - - 3 - - - | 4 - - - 5 - 6 - 5 - - - - - - - | 6 - - - 5 - 3 - 1 - - - 3 - 5 - | 5 - - - 4 - 3 - 2 - - - - - - -",
    },
  },
  order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
};
register('suburbia-2', {
  title: 'II. City of the Damned', bpm: 76, key: 'C', mode: 'minor',
  ins: { lead: 'gtrLead', arp: 'acou', pad: 'strings', bass: 'bassP' }, oct: { lead: 4, arp: 4, pad: 3, bass: 2 }, vol: { lead: 0.7, pad: 0.7 },
  parts: {
    A: {
      chords: '1 6 3 7', arp: '1.3.8.3.2.3.8.3.', bass: 'R.......R.......', drums: { B: 'x.......x.......', S: '........x.......', h: 'x.x.x.x.x.x.x.x.' },
      lead: ". . . . . . . . 5 - - - 3 - 4 - | 5 - - - - - - - - - - - . . . . | 5 - - - 7 - 1' - 2' - - - 1' - 7 - | 5 - - - - - - - - - - - . . . .",
    },
    B: {
      chords: '4 5M 1 1', pad: true, gtr: 'x-------x-------', bass: 'R.......R.R.....', drums: { B: 'x.......x.x.....', S: '........x.......', h: 'x.x.x.x.x.x.x.x.' },
      lead: "1' - - - - - 7 - 6 - - - 5 - - - | 4 - - - 5 - - - #7 - - - - - - - | 1' - - - 2' - 3' - 2' - - - 1' - 7 - | 1' - - - - - - - - - - - - - - -",
    },
  },
  order: ['A', 'A', 'B', 'A'], loop: 0,
});
register('suburbia-3', {
  title: "III. I Don't Care", bpm: 186, key: 'A', mode: 'minor',
  ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP' }, oct: { lead: 5, lead2: 4, bass: 2 }, vol: { lead2: 0.75 },
  parts: {
    A: {
      chords: '1 1 6 7', gtr: 'x.m.m.m.x.m.m.m.', bass: 'R.R.R.R.R.R.R.R.', drums: { B: 'x.x.x.x.x.x.x.x.', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      lead: "1' - 1' - 7 - 5 - 6 - - - 5 - - - | 1' - 1' - 7 - 5 - 3 - - - - - - - | 4 - 4 - 5 - 6 - 7 - - - 6 - - - | 5 - - - - - - - #7 - - - - - - -",
    },
    B: {
      chords: '4 4 5M 5M', gtr: 'X---x.x.X---x.x.', bass: 'R...R.R.R...R.R.', drums: { B: 'x.....x.x.....x.', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: 'x...............' },
      lead2: "4' - - - 3' - 2' - 1' - - - - - - - | 6 - - - 7 - 1' - 2' - - - - - - - | #7 - - - 2' - - - 5' - - - 4' - 2' - | #7 - - - - - - - - - - - - - - -",
    },
  },
  order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
});
register('suburbia-4', {
  title: 'IV. Dearly Beloved', bpm: 68, key: 'G', mode: 'major',
  ins: { lead: 'vibes', arp: 'acou', pad: 'darkPad', bass: 'fmSub' }, oct: { lead: 5, arp: 4, pad: 3, bass: 2 }, vol: { arp: 0.8 },
  parts: {
    A: {
      chords: '1 6 4 5', pad: true, arp: '1...2...3...2...', bass: 'R-------5-------', drums: { t: '....x.......x...' },
      lead: "3 - - - 2 - 1 - 5, - - - - - - - | 6, - - - 1 - 2 - 3 - - - - - - - | 4 - - - 3 - 2 - 1 - - - 6, - - - | 7, - - - 1 - 2 - 2 - - - - - - -",
    },
    B: {
      chords: '4 5 3m 6', pad: true, arp: '1...2...3...8...', bass: 'R-------5-------', drums: { t: '....x.......x...' },
      lead: '6 - - - 5 - 4 - 3 - - - - - - - | 2 - - - 3 - 4 - 5 - - - - - - - | 5 - - - 4 - 3 - 7, - - - - - - - | 1 - - - - - - - - - - - - - - -',
    },
  },
  order: ['A', 'B', 'A'], loop: 0,
});
register('suburbia-5', {
  title: 'V. Tales of Another Broken Home', bpm: 118, key: 'D', mode: 'major',
  ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP', pad: 'strings' }, oct: { lead: 5, lead2: 4, bass: 2, pad: 3 }, vol: { lead2: 0.75, pad: 0.7 },
  parts: {
    A: {
      chords: '1 5 6 4', gtr: 'x---x.x.x---x.x.', bass: 'R...R.R.R...R.R.', drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      lead: '1 - - - 1 - 2 - 3 - - - 5 - - - | 5 - - - 4 - 3 - 2 - - - - - - - | 6 - - - 5 - 3 - 1 - - - 2 - 3 - | 2 - - - - - - - 5, - - - - - - -',
    },
    B: {
      chords: '4 5 6 6 | 4 5 1 1', bars: 8, pad: true, gtr: 'X-------x.x.x.x.', bass: 'R...R...R.R.R.R.', drums: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
      lead2: "4 - - - - - - - 5 - - - 6 - - - | 1' - - - - - - - 7 - - - 6 - - - | 5 - - - - - - - 6 - - - 5 - - - | 3 - - - - - - - - - - - - - - - | 4 - - - - - - - 5 - - - 6 - - - | 1' - - - - - - - 2' - - - 3' - - - | 2' - - - - - - - 1' - - - 7 - - - | 1' - - - - - - - - - - - - - - -",
    },
  },
  order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
});

// ----------------------------------------------------------------- small sprites
const DOG_SLEEP = sprite([
  '....eeBBBb.....',
  '..eeBBBBBBbb...',
  '.bBBBBBBBBBbb..',
  'bBBwwBBBBBBBbb.',
  'bBwwwwBBBBBBbbb',
  '.bBwkwBBBBBbbb.',
  '..bbbbbbbbbbb..',
], { e: '#5a3420', B: '#a8703f', b: '#6e4426', w: '#e8dcc8', k: '#0a0a10' });
const DOG_UP = sprite([
  '.ee.ee......',
  '.eBBBe......',
  'kBwBBB......',
  '.wwBBBb.....',
  '..wBBBbb....',
  '..bBBBBBb...',
  '..wBBBBBBb..',
  '..wBBBBBBbb.',
  '..wbBBBBBbb.',
  '..bb.bb.bbb.',
], { e: '#5a3420', B: '#a8703f', b: '#6e4426', w: '#e8dcc8', k: '#0a0a10' });
const DOG_BARK = sprite([
  '.ee.ee......',
  '.eBBBe......',
  'kBwBBB......',
  'rrwBBBb.....',
  '.wwBBBbb....',
  '..bBBBBBb...',
  '..wBBBBBBb..',
  '..wBBBBBBbb.',
  '..wbBBBBBbb.',
  '..bb.bb.bbb.',
], { e: '#5a3420', B: '#a8703f', b: '#6e4426', w: '#e8dcc8', k: '#0a0a10', r: '#d8343f' });
// The neighbour's dog: big, black and tan, side view.
const NDOG = [0, 1, 2].map(f => sprite([
  'ee................',
  'eKKe..............',
  'KKkKK.......K.....',
  (f === 2 ? 'rrtKKKKKKKKKK.....' : 'ttKKKKKKKKKKKK....'),
  '.ttKKKKKKKKKKK....',
  '..tKKKKKKKKKKK....',
  '...KKKKKKKKKKt....',
  '...tKKtttKKtKt....',
  f === 1 ? '...Kt.tK.Kt.tK....' : '...tK.Kt..tK.Kt...',
  f === 1 ? '..KK..KK.KK..KK...' : '...KK.KK..KK.KK...',
], { e: '#24242c', K: '#1c1c24', k: '#e8e0d0', t: '#8a5a2c', r: '#d8343f' }));
function sprite(rows, pal) {
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const c = document.createElement('canvas'); c.width = w + 2; c.height = h + 2;
  const g = c.getContext('2d');
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = pal[r[x]]; if (!col) continue; g.fillStyle = col; g.fillRect(x + 1, y + 1, 1, 1); } });
  // outline
  const d = g.getImageData(0, 0, c.width, c.height).data, on = (x, y) => x >= 0 && y >= 0 && x < c.width && y < c.height && d[(y * c.width + x) * 4 + 3] > 0;
  g.fillStyle = P.ink;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.fillRect(x, y, 1, 1);
  return c;
}

// ----------------------------------------------------------------- baking a room
function tileAt(R, c, r) { if (r < 0 || r >= 12 || c < 0 || c >= 16) return ' '; return R.map[r][c] || ' '; }
function isFloorCh(ch) { return PASS.includes(ch); }

function floorTile(g, kind, x, y, c, r) {
  if (kind === 'wood') {
    for (let i = 0; i < 4; i++) {
      const yy = y + i * 4, k = hsh(c * 4 + i, r * 9 + i * 3);
      rect(g, x, yy, 16, 3, k < 0.33 ? N.wood1 : k < 0.66 ? N.wood2 : N.wood3);
      rect(g, x, yy + 3, 16, 1, N.wood0);
      const j = ((r * 4 + i) * 7 + c * 5) % 16;
      rect(g, x + j, yy, 1, 3, N.wood0);
      if (k > 0.7) rect(g, x + ((j + 5) % 14), yy + 1, 2, 1, N.wood3);
    }
  } else if (kind === 'carpet') {
    rect(g, x, y, 16, 16, N.carp1);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const k = hsh(x + i, y + j); if (k < 0.09) px(g, x + i, y + j, N.carp0); else if (k > 0.94) px(g, x + i, y + j, N.carp2); }
  } else if (kind === 'lino') {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) rect(g, x + i * 8, y + j * 8, 8, 8, (i + j) % 2 ? N.lino0 : N.lino1);
    px(g, x + 1, y + 1, N.lino2); px(g, x + 9, y + 9, N.lino2);
  } else if (kind === 'grass' || kind === 'nyard') {
    const dark = kind === 'nyard';
    rect(g, x, y, 16, 16, dark ? N.grass0 : N.grass1);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const k = hsh(x + i * 3, y + j * 5);
      if (k < 0.12) px(g, x + i, y + j, dark ? '#050c07' : N.grass0);
      else if (k > 0.9) { px(g, x + i, y + j, dark ? N.grass1 : N.grass2); if (k > 0.97 && !dark) px(g, x + i, y + j - 1, N.grass3); }
    }
  } else if (kind === 'stone') {
    rect(g, x, y, 16, 16, N.grass1);
    for (const [sx, sy, sw, sh] of [[1, 1, 7, 6], [9, 2, 6, 5], [2, 9, 5, 6], [8, 8, 7, 7]]) {
      rect(g, x + sx, y + sy, sw, sh, N.stone1); rect(g, x + sx, y + sy, sw, 1, N.stone2); rect(g, x + sx, y + sy + sh - 1, sw, 1, N.stone0);
    }
  } else if (kind === 'porch') {
    for (let i = 0; i < 16; i += 4) { rect(g, x + i, y, 3, 16, hsh(c * 4 + i, r) > 0.5 ? N.plank1 : N.plank2); rect(g, x + i + 3, y, 1, 16, N.plank0); }
  }
}

function wallFace(g, x, y) {
  rect(g, x, y, 16, 16, N.wall1);
  for (let i = 2; i < 16; i += 4) rect(g, x + i, y + 3, 1, 10, N.wall2);
  rect(g, x, y, 16, 2, N.mold); rect(g, x, y + 2, 16, 1, N.wall0);
  rect(g, x, y + 13, 16, 3, N.base); rect(g, x, y + 13, 16, 1, N.baseHi);
}
function wallTop(g, x, y, R, c, r) {
  rect(g, x, y, 16, 16, N.top0);
  const f = (cc, rr) => isFloorCh(tileAt(R, cc, rr));
  if (f(c + 1, r)) { rect(g, x + 15, y, 1, 16, N.top1); rect(g, x + 14, y, 1, 16, '#141420'); }
  if (f(c - 1, r)) { rect(g, x, y, 1, 16, N.top1); rect(g, x + 1, y, 1, 16, '#141420'); }
  if (f(c, r - 1)) { rect(g, x, y, 16, 1, N.top1); rect(g, x, y + 1, 16, 1, '#141420'); }
}

function bakeRoom(i) {
  const R = ROOMS[i];
  return bake('sub-room-' + i, 256, 192, g => {
    g.translate(0, -OY);
    rect(g, 0, OY, 256, 192, N.void);
    for (let r = 0; r < 12; r++) for (let c = 0; c < 16; c++) {
      const ch = tileAt(R, c, r), x = c * 16, y = OY + r * 16;
      if (R.outdoor) {
        if (ch === 'g' || ch === 'G' || ch === 'h') floorTile(g, 'grass', x, y, c, r);
        else if (ch === 'n') floorTile(g, 'nyard', x, y, c, r);
        else if (ch === 's') floorTile(g, 'stone', x, y, c, r);
        else if (ch === 'p') floorTile(g, 'porch', x, y, c, r);
        else if (ch === 'F') floorTile(g, tileAt(R, c, r - 1) === 'n' || c >= 13 ? 'nyard' : 'grass', x, y, c, r);
        continue;
      }
      if (ch === '.' ) floorTile(g, R.floor, x, y, c, r);
      else if (ch === 'D') exitTile(g, i, x, y, c, r);
      else if (ch === '#') { if (isFloorCh(tileAt(R, c, r + 1))) wallFace(g, x, y); else wallTop(g, x, y, R, c, r); }
    }
    if (R.outdoor) yardStatic(g, R);
    if (R.rug) rugDraw(g, R.rug, i);
    for (const [c, r] of R.creaks || []) creakDraw(g, c * 16, OY + r * 16);
    for (const d of R.decor || []) decorDraw(g, d, OY + 16);
    for (const f of R.furn) furnDraw(g, f);
    for (const z of R.hazards || []) hazardDraw(g, z);
  });
}

function exitTile(g, i, x, y, c, r) {
  if (i === 0 || i === 3) { // a doorway in the bottom wall
    rect(g, x, y, 16, 16, N.top0);
    rect(g, x, y, 16, 12, i === 3 ? '#3a2418' : N.wood1); rect(g, x, y + 11, 16, 1, N.wood0);
    if (i === 3) { rect(g, x + 2, y + 2, 12, 9, '#4e2c1c'); rect(g, x + 3, y + 3, 10, 3, '#5e3822'); if (c === 13) px(g, x + 3, y + 7, P.gold2); else px(g, x + 12, y + 7, P.gold2); }
    rect(g, x, y + 12, 16, 4, '#2a2a3a');
  } else if (i === 1) { // stairs down
    for (let s = 0; s < 4; s++) { rect(g, x, y + s * 4, 16, 4, mix(N.wood2, N.void, s * 0.24)); rect(g, x, y + s * 4 + 3, 16, 1, N.void); }
  } else if (i === 2) { // doorway in the right wall
    rect(g, x, y, 16, 16, N.lino0); rect(g, x + 10, y, 6, 16, '#0e0e18'); rect(g, x + 9, y, 1, 16, N.top1);
  }
}

function rugDraw(g, rg, i) {
  const col = i === 0 ? '#3a1828' : '#2a1a3a', edge = i === 0 ? '#5a2238' : '#3c2650';
  rect(g, rg.x, rg.y, rg.w, rg.h, col);
  rect(g, rg.x + 2, rg.y + 2, rg.w - 4, 1, edge); rect(g, rg.x + 2, rg.y + rg.h - 3, rg.w - 4, 1, edge);
  rect(g, rg.x + 2, rg.y + 2, 1, rg.h - 4, edge); rect(g, rg.x + rg.w - 3, rg.y + 2, 1, rg.h - 4, edge);
  for (let k = 0; k < rg.w; k += 4) { px(g, rg.x + k, rg.y - 1, edge); px(g, rg.x + k + 1, rg.y + rg.h, edge); }
}
function creakDraw(g, x, y) {
  // A pale, warped board with a jagged split: the floor tells you where not to step.
  rect(g, x + 1, y + 3, 14, 10, '#140b06');
  rect(g, x + 2, y + 4, 12, 8, '#6e5038'); rect(g, x + 2, y + 4, 12, 1, '#8a6a4a'); rect(g, x + 2, y + 11, 12, 1, '#4a3222');
  line(g, x + 3, y + 8, x + 6, y + 6, '#140b06'); line(g, x + 6, y + 6, x + 9, y + 9, '#140b06'); line(g, x + 9, y + 9, x + 12, y + 7, '#140b06');
  px(g, x + 3, y + 5, '#140b06'); px(g, x + 12, y + 5, '#140b06'); // nail heads
}
function decorDraw(g, d, fy) {
  const x = d.c * 16, y = fy; // the wall face tile on row 1
  if (d.k === 'poster' || d.k === 'poster2') {
    rect(g, x + 2, y + 3, 12, 9, d.col); rect(g, x + 2, y + 3, 12, 1, mix(d.col, P.white, 0.3));
    if (d.k === 'poster') { rect(g, x + 4, y + 5, 8, 2, P.ink); rect(g, x + 6, y + 8, 4, 2, P.ink); }
    else { ellipse(g, x + 8, y + 7, 3, 3, P.ink); px(g, x + 8, y + 7, d.col); }
  } else if (d.k === 'window') {
    rect(g, x + 1, y + 2, 14, 11, '#0d1530'); rect(g, x + 1, y + 2, 14, 1, '#5a6aa0'); rect(g, x + 7, y + 2, 1, 11, '#3a4470'); rect(g, x + 1, y + 7, 14, 1, '#3a4470');
    px(g, x + 4, y + 4, '#bdeaf4'); px(g, x + 11, y + 5, '#8aa0d0'); ellipse(g, x + 11, y + 10, 2, 2, '#c8d8f0');
  } else if (d.k === 'clock') {
    ellipse(g, x + 8, y + 7, 4, 4, P.s3); ellipse(g, x + 8, y + 7, 3, 3, P.cream); px(g, x + 8, y + 5, P.ink); px(g, x + 8, y + 6, P.ink); px(g, x + 9, y + 7, P.ink);
  } else if (d.k === 'photo') {
    rect(g, x + 4, y + 4, 8, 7, P.gold1); rect(g, x + 5, y + 5, 6, 5, '#2a3a5a'); px(g, x + 7, y + 7, P.tan); px(g, x + 9, y + 7, P.tan);
  } else if (d.k === 'calendar') {
    rect(g, x + 4, y + 3, 8, 10, P.cream); rect(g, x + 4, y + 3, 8, 2, P.red); for (let k = 0; k < 3; k++) rect(g, x + 5, y + 7 + k * 2, 6, 1, P.s3);
  } else if (d.k === 'door') {
    rect(g, x + 2, y, 12, 16, '#3a2418'); rect(g, x + 3, y + 1, 10, 15, '#4e2c1c'); rect(g, x + 4, y + 2, 8, 5, '#5a3420'); rect(g, x + 4, y + 9, 8, 5, '#5a3420');
    px(g, x + 11, y + 8, P.gold2);
  }
}
function furnDraw(g, f) {
  const { x, y, w, h } = f;
  const O = (xx, yy, ww, hh) => { rect(g, xx - 1, yy - 1, ww + 2, hh + 2, P.ink); };
  switch (f.k) {
    case 'bed':
      O(x, y, w, h); rect(g, x, y, w, h, '#2a2240'); rect(g, x + 2, y + 2, w - 4, 9, '#c8c8d8'); rect(g, x + 2, y + 10, w - 4, 1, '#8a8aa0');
      rect(g, x + 1, y + 13, w - 2, h - 14, '#5a2236'); for (let k = y + 16; k < y + h - 2; k += 5) rect(g, x + 2, k, w - 4, 1, '#7a2e48');
      rect(g, x + 3, y + 22, 10, 6, '#7a2e48'); break;
    case 'desk':
      O(x, y, w, h); rect(g, x, y, w, h, '#3a2a1e'); rect(g, x, y, w, 2, '#5a4030'); rect(g, x + 2, y + h - 3, w - 4, 2, '#24180f');
      rect(g, x + 4, y + 3, 14, 9, '#1a1a2a'); rect(g, x + 5, y + 4, 12, 6, '#2a3a5a'); // an old monitor
      rect(g, x + 32, y + 4, 9, 6, P.cream); break; // homework
    case 'stand':
      rect(g, x + 5, y + 14, 2, 6, P.s1); rect(g, x + 1, y + 19, 10, 1, P.s1); break;
    case 'chair':
      O(x, y, w, h); rect(g, x, y, w, h, '#4e2c1c'); rect(g, x, y, w, 4, '#3a2014'); rect(g, x + 2, y + 6, w - 4, h - 8, '#5e3822'); break;
    case 'amp':
      O(x, y, w, h); rect(g, x, y, w, h, '#1a1a20'); rect(g, x, y, w, 3, '#3a3a44'); rect(g, x + 2, y + 5, w - 4, h - 7, '#2a2a30');
      for (let k = y + 6; k < y + h - 2; k += 2) rect(g, x + 3, k, w - 6, 1, '#202026'); rect(g, x + 3, y + 1, 4, 1, P.gold2); px(g, x + w - 4, y + 1, P.red); break;
    case 'side':
      O(x, y, w, h); rect(g, x, y, w, h, '#4e2c1c'); rect(g, x, y, w, 2, '#6a3e26'); break;
    case 'counter':
      O(x, y, w, h); rect(g, x, y, w, h, '#2c3242'); rect(g, x, y + h - 4, w, 4, '#1e2230'); rect(g, x, y, w, 2, '#4a5268');
      rect(g, x + 20, y + 3, 18, 9, '#1a1e2a'); rect(g, x + 22, y + 4, 14, 7, '#4a5a78'); rect(g, x + 28, y + 1, 2, 3, P.s3); // sink
      for (const [sx, sy] of [[96, 4], [110, 4], [96, 10], [110, 10]]) ring(g, x + sx + 3, y + sy + 2, 3, '#1a1a20'); // stove
      rect(g, x + 64, y + 4, 8, 6, P.s1); rect(g, x + 66, y + 2, 4, 2, P.s2); break; // toaster
    case 'fridge':
      O(x, y, w, h); rect(g, x, y, w, h, '#a8acbc'); rect(g, x, y + 12, w, 1, '#6a6e80'); rect(g, x + w - 4, y + 3, 1, 7, '#6a6e80'); rect(g, x + w - 4, y + 15, 1, 10, '#6a6e80');
      rect(g, x, y + h - 3, w, 3, '#7a7e90'); rect(g, x + 4, y + 16, 5, 6, P.red); rect(g, x + 11, y + 17, 6, 4, '#3fd0d8'); break; // magnets
    case 'island':
      O(x, y, w, h); rect(g, x, y, w, h, '#3a2a1e'); rect(g, x, y, w, 3, '#5a4030'); rect(g, x, y + h - 4, w, 4, '#24180f');
      rect(g, x + 8, y + 6, 10, 6, '#c8c8d8'); rect(g, x + 40, y + 7, 6, 6, P.amber); break; // fruit bowl, mail
    case 'table':
      O(x, y, w, h); rect(g, x, y, w, h, '#4e2c1c'); rect(g, x, y, w, 2, '#6a3e26'); rect(g, x + 4, y + 6, 10, 8, P.cream);
      for (const [cx, cy] of [[-6, 6], [w - 2, 6], [-6, 18], [w - 2, 18]]) { rect(g, x + cx, y + cy, 8, 7, P.ink); rect(g, x + cx + 1, y + cy + 1, 6, 5, '#3a2014'); } break;
    case 'dogbed':
      ellipse(g, x + w / 2, y + h / 2, w / 2 + 1, h / 2 + 1, P.ink); ellipse(g, x + w / 2, y + h / 2, w / 2, h / 2, '#6a2a3a'); ellipse(g, x + w / 2, y + h / 2 + 1, w / 2 - 4, h / 2 - 4, '#4a1e2a');
      rect(g, x - 8, y + 10, 6, 4, P.ink); rect(g, x - 7, y + 11, 4, 2, P.s2); break; // water bowl
    case 'tv':
      O(x, y, w, h); rect(g, x, y, w, h, '#2a1e18'); rect(g, x + 4, y - 6, w - 8, 14, P.ink); rect(g, x + 5, y - 5, w - 10, 12, '#1a1a22'); break;
    case 'shelf':
      O(x, y, w, h); rect(g, x, y, w, h, '#3a2418'); for (let k = 0; k < 7; k++) rect(g, x + 2 + k * 4, y + 2, 3, h - 5, [P.red, P.cyan, P.amber, P.s3, P.green, P.violet, P.cream][k]); break;
    case 'ctable':
      O(x, y, w, h); rect(g, x, y, w, h, '#4e2c1c'); rect(g, x, y, w, 2, '#6a3e26'); rect(g, x + 36, y + 4, 8, 5, P.s3); rect(g, x + 6, y + 4, 6, 5, P.red); break; // mug, magazines
    case 'couch':
      O(x, y, w, h); rect(g, x, y, w, h, '#3a3a6a'); rect(g, x + 3, y + 2, w - 6, 13, '#4a4a84'); rect(g, x + 3, y + 8, w - 6, 1, '#3a3a6a');
      rect(g, x, y, 4, h, '#2e2e58'); rect(g, x + w - 4, y, 4, h, '#2e2e58'); break; // the backrest is drawn over Mom
    case 'armchair':
      O(x, y, w, h); rect(g, x, y, w, h, '#5a2a2a'); rect(g, x + 4, y + 4, w - 8, h - 10, '#7a3a3a'); rect(g, x, y + h - 6, w, 6, '#4a2020'); break;
    case 'plant':
      rect(g, x + 3, y + 8, 8, 6, P.ink); rect(g, x + 4, y + 9, 6, 5, '#7a4a2c');
      for (const [lx, ly, r] of [[7, 4, 5], [3, 3, 3], [11, 3, 3], [7, -1, 3]]) { ellipse(g, x + lx, y + ly, r + 1, r + 1, P.ink); }
      for (const [lx, ly, r] of [[7, 4, 5], [3, 3, 3], [11, 3, 3], [7, -1, 3]]) { ellipse(g, x + lx, y + ly, r, r, '#1f5a3a'); px(g, x + lx - 1, y + ly - 1, '#3fae5a'); } break;
    case 'lamp':
      ellipse(g, x + 6, y + 6, 6, 6, P.ink); ellipse(g, x + 6, y + 6, 5, 5, '#e0c080'); ellipse(g, x + 6, y + 5, 3, 3, '#fff0c0'); break;
  }
}
function hazardDraw(g, z) {
  const { x, y, w, h } = z;
  if (z.k === 'board') {
    rect(g, x - 1, y - 1, w + 2, h + 2, P.ink); rect(g, x, y, w, h, '#d02038'); rect(g, x + 1, y + 1, w - 2, 1, '#ff6a7a');
    for (const wx of [x + 2, x + w - 4]) { rect(g, wx, y - 1, 2, 1, P.amber); rect(g, wx, y + h, 2, 1, P.amber); }
    rect(g, x + 7, y + 3, 6, 2, P.ink);
  } else if (z.k === 'cds') {
    for (let k = 0; k < 3; k++) { ellipse(g, x + 4 + k * 3, y + 3 + (k % 2), 4, 3, P.ink); ellipse(g, x + 4 + k * 3, y + 3 + (k % 2), 3, 2, ['#c8c8e8', '#e8c8f0', '#c8f0e8'][k]); px(g, x + 4 + k * 3, y + 3 + (k % 2), P.ink); }
  } else if (z.k === 'toy') {
    rect(g, x - 1, y, w + 2, h, P.ink); rect(g, x, y + 1, w, h - 2, P.cream); rect(g, x - 1, y - 1, 3, 3, P.ink); rect(g, x + w - 2, y - 1, 3, 3, P.ink); px(g, x, y, P.cream); px(g, x + w - 1, y, P.cream);
  } else if (z.k === 'pan') {
    ellipse(g, x + 5, y + 3, 6, 4, P.ink); ellipse(g, x + 5, y + 3, 5, 3, P.s2); ellipse(g, x + 5, y + 3, 3, 2, P.s1); rect(g, x + 10, y + 2, 6, 2, P.ink); rect(g, x + 11, y + 2, 5, 1, '#2a2a30');
  }
}

// The yard's fixed scenery: house, porch rails, fences, hedges, mailbox, car.
function yardStatic(g, R) {
  for (let c = 0; c < 13; c++) {
    const x = c * 16;
    // roof
    rect(g, x, OY, 16, 16, N.roof1);
    for (let k = 0; k < 16; k += 4) { rect(g, x, OY + k, 16, 1, N.roof0); for (let s = (k / 4) % 2 ? 0 : 4; s < 16; s += 8) rect(g, x + s, OY + k, 1, 4, N.roof0); }
    rect(g, x, OY + 13, 16, 3, N.roof2);
    // siding
    const y = OY + 16;
    rect(g, x, y, 16, 16, N.side1); for (let k = 0; k < 16; k += 3) rect(g, x, y + k, 16, 1, N.side0);
    if (c === 7 || c === 8) { rect(g, x, y, 16, 16, '#3a2418'); rect(g, x + (c === 7 ? 2 : 0), y + 1, 14, 15, '#5e3822'); if (c === 8) px(g, x + 2, y + 9, P.gold2); rect(g, x + (c === 7 ? 4 : 1), y + 3, 10, 4, '#7a4a2c'); }
    if (c === 3 || c === 11) { rect(g, x + 2, y + 2, 12, 10, P.ink); rect(g, x + 3, y + 3, 10, 8, '#0d1530'); rect(g, x + 8, y + 3, 1, 8, N.side1); rect(g, x + 3, y + 7, 10, 1, N.side1); rect(g, x + 1, y + 12, 14, 2, N.side2); }
  }
  // porch rails and steps
  rect(g, 80, OY + 32, 1, 32, N.fence1); rect(g, 175, OY + 32, 1, 32, N.fence1);
  rect(g, 112, OY + 62, 32, 2, N.plank0);
  // fences: vertical along col 13, horizontal along row 11 with the gate gap
  for (let y = OY; y < OY + 192; y += 4) { rect(g, 211, y, 3, 3, N.fence1); px(g, 211, y, N.fence2); }
  rect(g, 208, OY, 1, 192, N.fence0); rect(g, 215, OY, 1, 192, N.fence0);
  for (let x = 0; x < 213; x += 4) { if (x >= 176 && x < 208) continue; rect(g, x, OY + 178, 3, 12, N.fence1); rect(g, x, OY + 178, 3, 1, N.fence2); rect(g, x + 1, OY + 176, 1, 2, N.fence1); }
  rect(g, 0, OY + 182, 176, 1, N.fence0); rect(g, 0, OY + 187, 176, 1, N.fence0); rect(g, 208, OY + 182, 5, 1, N.fence0);
  // gate posts, open gate swung in
  for (const gx of [174, 206]) { rect(g, gx, OY + 172, 4, 19, P.ink); rect(g, gx + 1, OY + 173, 2, 17, N.fence2); }
  for (let k = 0; k < 4; k++) rect(g, 178 + k * 3, OY + 164 - k, 2, 10, N.fence1);
  // hedges
  for (let r = 0; r < 12; r++) for (let c = 0; c < 16; c++) if (tileAt(R, c, r) === 'h') hedge(g, c * 16, OY + r * 16);
  // mailbox by the gate, a parked car in the neighbour's... no: by the curb glow
  rect(g, 165, OY + 172, 2, 12, P.ink); rect(g, 161, OY + 165, 10, 8, P.ink); rect(g, 162, OY + 166, 8, 6, P.s2); rect(g, 169, OY + 163, 1, 3, P.red);
  // trash cans by the house
  for (const tx of [20, 34]) { rect(g, tx - 1, OY + 34, 12, 12, P.ink); rect(g, tx, OY + 35, 10, 10, '#2a3a2a'); rect(g, tx, OY + 35, 10, 2, '#3a4e3a'); }
  // a rock that hides something
  ellipse(g, 34, OY + 98, 5, 3, P.ink); ellipse(g, 34, OY + 97, 4, 2, N.stone2);
}
function hedge(g, x, y) {
  for (const [hx, hy, r] of [[5, 6, 6], [11, 5, 6], [8, 11, 6]]) ellipse(g, x + hx, y + hy, r + 1, r + 1, P.ink);
  for (const [hx, hy, r] of [[5, 6, 6], [11, 5, 6], [8, 11, 6]]) { ellipse(g, x + hx, y + hy, r, r, N.hedge1); ellipse(g, x + hx - 1, y + hy - 1, r - 2, r - 2, N.hedge2); px(g, x + hx - 2, y + hy - 3, N.hedge3); }
}

// Additive light pools in three bands (the 16-bit way to glow).
function pool(g, x, y, rx, ry, col, a = 0.1) {
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = a;
  for (const k of [1, 0.7, 0.42]) ellipse(g, x, y, rx * k, ry * k, col);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
const LIGHT = { moon: ['#4a6ab0', 0.09], lamp: ['#ffb04a', 0.1], fridge: ['#b8d8ff', 0.08], street: ['#ffb04a', 0.12] };

// ----------------------------------------------------------------- the stage
export default {
  id: 'suburbia', track: 2, name: 'Jesus of Suburbia', title: 'Sneaking Out',
  blurb: 'Midnight in Jingletown. Pack your things and get out of the house without waking anyone. Five rooms, five movements, one way out.',
  how: ['◀▶▲▼ SNEAK', 'Ⓑ HOLD: TIPTOE', 'Ⓐ GRAB STUFF', 'FULL NOISE = CAUGHT'],
  par: [0, 1700, 2450, 3150], exp: 150,
  music: SONG1,
  make(ctx) {
    const { I } = ctx;
    const jesus = person('jesus'), mom = person('mom');
    const pops = Pops(), parts = Particles();
    let ri = 0, ph = 'intro', phT = 0, roomT = 0, lives = 3, score = 0, noise = 0, peak = 0;
    let pl = null, moved = false, tip = false, stepT = 0, stepI = 0, slow = 0, msgT = 0, msg = '';
    let got = {}, onHaz = new Set(), lastTile = '', caughtBy = '', caughtWhy = '';
    let roomScores = [], bonus = 0, ghosts = 0, totalT = 0, caughtN = 0;
    const found = new Set();
    let dog = null, momS = null, sib = null, porch = null, spr = null, ndog = null;
    let bi = 0, botRest = false, botA = 0, botStuck = 0, botLast = [0, 0];
    let result = null;

    const R = () => ROOMS[ri];
    function startRoom(i, retry = false) {
      ri = i; const Rm = ROOMS[i];
      pl = { x: Rm.start[0], y: Rm.start[1], dir: Rm.start[2] };
      ph = 'intro'; phT = 0; roomT = 0; noise = 0; peak = 0; slow = 0; msgT = 0;
      got = {}; onHaz = new Set(); lastTile = ''; bi = 0; botRest = false;
      dog = Rm.dog ? { stir: 0, z: 0 } : null;
      momS = Rm.mom ? { st: 'sleep', t: 0, next: 2.6, dir: 'up', ang: -1.45 } : null;
      sib = i === 1 ? { on: false, t: 0, next: 2.5 } : null;
      porch = Rm.porch ? { on: 0 } : null;
      spr = Rm.sprinkler ? { a: -1.4, ph: 'sweep', t: 0, cd: 0, tick: 0 } : null;
      ndog = Rm.ndog ? { y: 120, v: 26, pause: 0, bark: 0, barkCd: 0, f: 0 } : null;
      if (i > 0 && !retry) {
        const s = ctx.A.songInfo();
        if (!s || s.id !== Rm.song) ctx.A.playSong(getSong(Rm.song));
      }
    }
    startRoom(0);

    // --------------------------------------------- collision
    function solidRects() {
      const Rm = R(), out = Rm.furn.slice();
      if (ri === 0 && !allReq()) out.push({ x: 112, y: 160, w: 32, h: 16 });
      return out;
    }
    function tileSolid(x, y) {
      const c = Math.floor(x / 16), r = Math.floor((y - OY) / 16);
      return !isFloorCh(tileAt(R(), c, r));
    }
    function free(x, y) {
      const x0 = x - 5, x1 = x + 5, y0 = y - 5, y1 = y;
      for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [x, y0], [x, y1]]) if (tileSolid(cx, cy)) return false;
      for (const f of solidRects()) if (x1 > f.x && x0 < f.x + f.w && y1 > f.y && y0 < f.y + f.h) return false;
      return true;
    }
    const allReq = () => ROOMS[0].items.every(it => got[it.id]);
    const inRect = (x, y, r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

    function addNoise(n) { noise = Math.min(100, Math.max(0, noise + n)); peak = Math.max(peak, noise); if (noise >= 100 && ph === 'play') caught(R().who, noiseWhy()); }
    function noiseWhy() { return ['Mom heard the racket upstairs.', 'Your little brother yelled for Mom.', 'The dog woke the whole house.', 'Mom woke up to the noise.', 'The neighbors turned their lights on.'][ri]; }
    function caught(who, why) {
      if (ph !== 'play') return;
      ph = 'caught'; phT = 0; caughtBy = who; caughtWhy = why; lives--; caughtN++;
      ctx.sfx('alarm'); ctx.flash(0.5); ctx.shake(4);
    }
    function grabNear() {
      for (const it of R().items) {
        if (got[it.id]) continue;
        if (Math.hypot(pl.x - it.x, pl.y - it.y) < 20) {
          got[it.id] = true;
          const fresh = !found.has(it.id); found.add(it.id);
          if (!fresh) { pops.add(it.name, it.x, it.y - 18, P.s3); ctx.sfx('item'); }
          else if (it.req) { score += 50; pops.add('+' + it.name, it.x, it.y - 18, P.amber); ctx.sfx('item'); }
          else { bonus++; score += 100; pops.add(it.name + ' +100', it.x, it.y - 18, P.lime); ctx.sfx('chest'); }
          parts.burst(it.x, it.y - 8, 10, [P.amber, P.white, P.cream], 40, 0.5, 60);
          if (ri === 0 && allReq()) { msg = "That's everything. Door's open."; msgT = 2; }
          return true;
        }
      }
      return false;
    }

    function clearRoom() {
      ph = 'clear'; phT = 0;
      const Rm = R();
      const tb = Math.max(0, Math.round((Rm.parT - roomT) * 8));
      const ghost = peak < 45;
      const pts = 200 + tb + (ghost ? 150 : 0);
      if (ghost) ghosts++;
      score += pts; totalT += roomT;
      roomScores.push({ pts, ghost, t: roomT });
      pops.add('+' + pts + (ghost ? ' GHOST!' : ''), pl.x, pl.y - 30, ghost ? P.cyan : P.amber, 1.2);
      ctx.sfx(ghost ? 'perfect' : 'good');
    }
    function finish(win) {
      const lifeB = win ? lives * 100 : 0;
      score += lifeB;
      const m = Math.floor(totalT / 60), s = Math.floor(totalT % 60);
      result = {
        win, score,
        lines: win
          ? [`ROOMS 5/5  LIVES LEFT ${lives} +${lifeB}`, `GHOST ROOMS ${ghosts}/5  FINDS ${bonus}/4`, `TIME ${m}:${String(s).padStart(2, '0')}  CAUGHT ${caughtN}x`, "You're out. Don't look back."]
          : [`MADE IT TO ROOM ${ROOMS[ri].roman}`, `GHOST ROOMS ${ghosts}`, 'Grounded. Try again tomorrow.'],
      };
      inst.result = result;
    }

    // --------------------------------------------- per-room hazards
    function updateHazards(dt, moving) {
      const Rm = R();
      // floor junk and the frying pan
      for (const z of Rm.hazards || []) {
        const over = pl.x + 5 > z.x && pl.x - 5 < z.x + z.w && pl.y > z.y && pl.y - 5 < z.y + z.h;
        if (over && !onHaz.has(z) && moved) {
          addNoise(tip ? Rm.hz[1] : Rm.hz[0]);
          const word = { board: 'CLATTER!', cds: 'CRUNCH!', toy: 'SQUEAK!', pan: 'CLANG!' }[z.k];
          pops.add(tip ? '(' + word.toLowerCase() + ')' : word, z.x + z.w / 2, z.y - 6, tip ? P.s3 : P.red);
          ctx.sfx(z.k === 'pan' ? 'hit' : 'bump', tip ? 0.4 : 1);
          if (!tip) ctx.shake(2);
        }
        if (over) onHaz.add(z); else onHaz.delete(z);
      }
      // creaky boards
      if (CREAK[ri].size) {
        const c = Math.floor(pl.x / 16), r = Math.floor((pl.y - 2 - OY) / 16), key = c + ',' + r;
        if (key !== lastTile) {
          if (CREAK[ri].has(key) && moved) {
            const mul = sib && sib.on ? 1.5 : 1;
            addNoise((tip ? Rm.hz[1] : Rm.hz[0]) * mul);
            pops.add(tip ? '(creak)' : 'CREAAAK!', pl.x, pl.y - 30, tip ? P.s3 : P.red);
            ctx.sfx('bump', tip ? 0.35 : 1);
          }
          lastTile = key;
        }
      }
      // little brother's light
      if (sib) {
        sib.t += dt;
        if (sib.t > sib.next) { sib.on = !sib.on; sib.t = 0; sib.next = sib.on ? 2.6 + ctx.rng() * 1.4 : 3.2 + ctx.rng() * 2; if (sib.on) ctx.sfx('tick'); }
      }
      // the dog in the kitchen
      if (dog) {
        const d = Math.hypot(pl.x - Rm.dog.x, pl.y - 4 - Rm.dog.y);
        if (d < Rm.dog.r) dog.stir += (moving ? (tip ? 12 : 130) : -15) * dt;
        else dog.stir -= 30 * dt;
        dog.stir = Math.max(0, Math.min(100, dog.stir)); dog.z += dt;
        if (dog.stir >= 100) { ctx.sfx('hurt'); caught('THE DOG', 'WOOF! WOOF! The whole house is up.'); }
      }
      // Mom on the couch
      if (momS) updateMom(dt);
      // the yard
      if (porch) {
        const p = Rm.porch, d = Math.hypot(pl.x - p.x, pl.y - p.y);
        if (moving && !tip && d < p.r && porch.on <= 0) { porch.on = 4; addNoise(40); ctx.sfx('lock'); pops.add('CLICK!', p.lx, p.ly + 6, P.amber); ctx.flash(0.25); }
        if (porch.on > 0) { porch.on -= dt; if (moving && d < 64) addNoise((tip ? 4 : 40) * dt); }
      }
      if (spr) {
        const s = Rm.sprinkler;
        spr.cd -= dt;
        if (spr.ph === 'sweep') {
          spr.a += 0.8 * dt; spr.tick += dt;
          if (spr.tick > 0.25) { spr.tick = 0; ctx.sfx('tick', 0.25); }
          if (spr.a >= 1.4) { spr.ph = 'reset'; spr.t = 0; }
          const dx = pl.x - s.x, dy = pl.y - 6 - s.y, d = Math.hypot(dx, dy);
          let da = Math.atan2(dy, dx) - spr.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          if (d < s.reach && d > 6 && Math.abs(da) < 0.2 && spr.cd <= 0) {
            spr.cd = 0.9; slow = 0.7; addNoise(25); pops.add('SPLASH!', pl.x, pl.y - 30, P.cyan); ctx.sfx('whoosh');
            parts.burst(pl.x, pl.y - 10, 14, [P.ice, P.cyan, P.white], 50, 0.5, 120);
          }
        } else { spr.t += dt; spr.a = 1.4 - 2.8 * Math.min(1, spr.t / 0.6); if (spr.t >= 0.6) { spr.ph = 'sweep'; spr.a = -1.4; } }
      }
      if (ndog) {
        const n = Rm.ndog;
        ndog.f += dt; ndog.barkCd -= dt;
        if (ndog.bark > 0) ndog.bark -= dt;
        else if (ndog.pause > 0) ndog.pause -= dt;
        else { ndog.y += ndog.v * dt; if (ndog.y < n.y0 || ndog.y > n.y1) { ndog.v = -ndog.v; ndog.y = Math.max(n.y0, Math.min(n.y1, ndog.y)); } if (ctx.rng() < dt * 0.25) ndog.pause = 0.8 + ctx.rng(); }
        const d = Math.hypot(pl.x - n.x, pl.y - ndog.y);
        const range = tip || !moving ? 24 : 52;
        if (d < range) {
          if (ndog.bark <= 0) { addNoise(45); pops.add('WOOF!', n.x - 8, ndog.y - 18, P.red); ctx.sfx('hurt'); ctx.shake(2); }
          ndog.bark = 0.6; addNoise((tip ? 25 : 60) * dt);
        }
      }
    }

    function updateMom(dt) {
      const m = momS, Rm = R();
      m.t += dt;
      if (m.st === 'sleep' && m.t > m.next) {
        m.st = 'warn'; m.t = 0;
        // Half the time she turns toward wherever you are.
        const toward = Math.atan2(pl.y - 8 - Rm.mom.y, pl.x - Rm.mom.x);
        const opts = [['left', -2.55], ['up', -1.45], ['right', 0.2]];
        let pick = opts[Math.floor(ctx.rng() * 3)];
        if (ctx.rng() < 0.5) pick = opts.reduce((b, o) => Math.abs(angDiff(o[1], toward)) < Math.abs(angDiff(b[1], toward)) ? o : b);
        m.dir = pick[0]; m.ang = pick[1];
        ctx.sfx('talk');
      } else if (m.st === 'warn' && m.t > 1.1) { m.st = 'look'; m.t = 0; }
      else if (m.st === 'look') {
        if (m.t > 0.15 && moved && seen()) { ctx.sfx('hurt'); caught('MOM', 'She saw you move. Busted.'); }
        if (m.t > 1.9) { m.st = 'sleep'; m.t = 0; m.next = 2.6 + ctx.rng() * 2.6; }
      }
    }
    const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
    function blocked(x, y) {
      const Rm = R();
      if (tileSolid(x, y)) return true;
      for (const f of Rm.furn) if (Rm.cover.includes(f.k) && x >= f.x && x < f.x + f.w && y >= f.y - 8 && y < f.y + f.h) return true;
      return false;
    }
    function seen() {
      const Rm = R(), hx = Rm.mom.x, hy = Rm.mom.y, tx = pl.x, ty = pl.y - 8;
      const d = Math.hypot(tx - hx, ty - hy);
      if (d > 190) return false;
      if (Math.abs(angDiff(Math.atan2(ty - hy, tx - hx), momS.ang)) > 0.55) return false;
      for (let s = 10; s < d; s += 3) { const k = s / d; if (blocked(hx + (tx - hx) * k, hy + (ty - hy) * k)) return false; }
      return true;
    }
    function coneRays() {
      const Rm = R(), hx = Rm.mom.x, hy = Rm.mom.y, pts = [[hx, hy]];
      for (let a = momS.ang - 0.55; a <= momS.ang + 0.551; a += 0.04) {
        let s = 10; const cx = Math.cos(a), cy = Math.sin(a);
        while (s < 190 && !blocked(hx + cx * s, hy + cy * s)) s += 3;
        pts.push([hx + cx * s, hy + cy * s]);
      }
      return pts;
    }

    // --------------------------------------------- bot
    function botTip(tx, ty) {
      const Rm = R(), dx = tx - pl.x, dy = ty - pl.y, l = Math.hypot(dx, dy) || 1;
      if (CREAK[ri].size) {
        for (const k of [0, 10, 16]) {
          const ax = pl.x + dx / l * k, ay = pl.y - 2 + dy / l * k;
          if (CREAK[ri].has(Math.floor(ax / 16) + ',' + Math.floor((ay - OY) / 16))) return true;
        }
        if (sib && sib.on) return true;
      }
      if (Rm.dog && Math.hypot(pl.x - Rm.dog.x, pl.y - Rm.dog.y) < 80) return true;
      if (Rm.porch && Math.hypot(pl.x - Rm.porch.x, pl.y - Rm.porch.y) < 52) return true;
      if (ndog && Math.hypot(pl.x - Rm.ndog.x, pl.y - ndog.y) < 70) return true;
      for (const z of Rm.hazards || []) if (Math.abs(pl.x - (z.x + z.w / 2)) < 20 && Math.abs(pl.y - (z.y + z.h / 2)) < 16) return true;
      return false;
    }
    function auto() {
      if (ph !== 'play') return [];
      const Rm = R(), wp = Rm.bot[bi];
      if (!wp) return [];
      if (momS && momS.st !== 'sleep') return [];
      if (noise > 62) botRest = true;
      if (botRest) { if (noise < 20) botRest = false; else return []; }
      const [tx, ty, flag] = wp;
      const dx = tx - pl.x, dy = ty - pl.y;
      if (Math.hypot(dx, dy) < 2.5) {
        if (flag === 'grab') { if (botA === 0) { botA = 1; return ['a']; } botA = 0; bi++; return []; }
        if (flag === 'wait') { if (!(spr.ph === 'sweep' && spr.a > 0.95 && spr.a < 1.2)) return []; }
        bi++; return [];
      }
      const out = [];
      if (Math.hypot(pl.x - botLast[0], pl.y - botLast[1]) < 0.01) botStuck++; else botStuck = 0;
      botLast = [pl.x, pl.y];
      const only = botStuck > 12 ? (Math.floor(botStuck / 20) % 2 ? 'x' : 'y') : '';
      if (only !== 'y') { if (dx > 1.2) out.push('right'); else if (dx < -1.2) out.push('left'); }
      if (only !== 'x') { if (dy > 1.2) out.push('down'); else if (dy < -1.2) out.push('up'); }
      if (flag === 'tip' || botTip(tx, ty)) out.push('b');
      return out;
    }

    // --------------------------------------------- update
    function update(dt) {
      phT += dt;
      pops.update(dt); parts.update(dt);
      if (msgT > 0) msgT -= dt;
      if (ph === 'intro') { if (phT > 1.2) { ph = 'play'; phT = 0; } moved = false; return; }
      if (ph === 'caught') {
        if (phT > 1.9) { if (lives <= 0) finish(false); else startRoom(ri, true); }
        return;
      }
      if (ph === 'clear') {
        pl.y += pl.dir === 'down' ? 30 * dt : 0; pl.x += pl.dir === 'right' ? 30 * dt : 0;
        if (phT > 1.0) { if (ri + 1 >= ROOMS.length) finish(true); else startRoom(ri + 1); }
        return;
      }
      if (ph !== 'play') return;
      roomT += dt;
      // move
      const [ax, ay] = I.axis();
      tip = I.down('b');
      if (slow > 0) slow -= dt;
      const ox = pl.x, oy = pl.y;
      if (ax || ay) {
        const l = Math.hypot(ax, ay), sp = (tip ? TIP : WALK) * (slow > 0 ? 0.5 : 1);
        const vx = ax / l * sp * dt, vy = ay / l * sp * dt;
        if (free(pl.x + vx, pl.y)) pl.x += vx;
        if (free(pl.x, pl.y + vy)) pl.y += vy;
        if (Math.abs(ax) > Math.abs(ay)) pl.dir = ax < 0 ? 'left' : 'right';
        else if (Math.abs(ay) > Math.abs(ax)) pl.dir = ay < 0 ? 'up' : 'down';
        else if (!((ax < 0 && pl.dir === 'left') || (ax > 0 && pl.dir === 'right') || (ay < 0 && pl.dir === 'up') || (ay > 0 && pl.dir === 'down'))) pl.dir = ax < 0 ? 'left' : 'right';
      }
      moved = Math.hypot(pl.x - ox, pl.y - oy) > 0.05;
      if (moved) {
        stepT += dt;
        if (stepT > (tip ? 0.22 : 0.13)) { stepT = 0; stepI++; if (!tip && stepI % 2 === 0) ctx.sfx('step', 0.4); }
      } else { stepI = stepI % 2 ? stepI + 1 : stepI; stepT = 0; }
      // noise
      const nz = R().noise, mul = sib && sib.on ? 1.8 : 1;
      if (moved) addNoise((tip ? nz.tip - nz.decay * 0.5 : nz.walk * mul) * dt);
      else addNoise(-nz.decay * dt);
      if (ph !== 'play') return;
      updateHazards(dt, moved);
      if (ph !== 'play') return;
      if (I.hit('a')) grabNear();
      // locked door hint
      if (ri === 0 && !allReq() && pl.y > 150 && pl.x > 104 && pl.x < 152 && msgT <= 0) { msg = 'Not without my stuff.'; msgT = 1.6; ctx.sfx('buzz'); }
      // exit
      if (inRect(pl.x, pl.y, R().exit) && (ri !== 0 || allReq())) clearRoom();
    }

    // --------------------------------------------- draw
    function drawLights(g) {
      const Rm = R(), t = phT + roomT;
      for (const L of Rm.lights || []) { const [col, a] = LIGHT[L.k]; pool(g, L.x, L.y, L.rx, L.ry, col, a); }
      if (ri === 3) { // the TV: flickering channel light
        const f = 0.6 + 0.4 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1)), cols = ['#6ad0ff', '#a0f0ff', '#ffffff', '#8a80ff'];
        pool(g, 128, 76, 54 * (0.85 + f * 0.2), 28, cols[Math.floor(t * 3) % 4], 0.07 + f * 0.05);
      }
      if (sib) {
        const on = sib.on;
        rect(g, 66, OY + 32, 12, 1, on ? '#ffd070' : '#2a2a3a');
        if (on) pool(g, 72, OY + 38, 22, 10, '#ffb04a', 0.12);
      }
      if (porch) {
        const p = Rm.porch;
        if (porch.on > 0) pool(g, p.lx, p.ly + 26, 70, 46, '#ffc060', 0.12);
        else { pool(g, p.lx, p.ly + 2, 8, 5, '#ffc060', 0.15); g.globalAlpha = 0.18; ring(g, p.x, p.y, p.r, '#ff6040'); g.globalAlpha = 1; }
      }
    }
    function drawItems(g) {
      const t = phT + roomT;
      for (const it of R().items) {
        if (got[it.id]) { if (it.id === 'cash') { rect(g, it.x - 4, it.y - 22, 8, 9, P.ink); rect(g, it.x - 3, it.y - 21, 6, 7, '#8a6a3a'); } continue; }
        itemArt(g, it);
        if ((t * 3 + it.x) % 2 < 1.2) { const sx = it.x + 5, sy = it.y - 26 + Math.sin(t * 4 + it.x) * 2; px(g, sx, sy, P.white); px(g, sx - 1, sy, P.cream); px(g, sx + 1, sy, P.cream); px(g, sx, sy - 1, P.cream); px(g, sx, sy + 1, P.cream); }
      }
    }
    function itemArt(g, it) {
      const x = it.x, y = it.y;
      if (it.id === 'cash') { rect(g, x - 4, y - 22, 8, 9, P.ink); rect(g, x - 3, y - 21, 6, 7, '#8a6a3a'); rect(g, x - 3, y - 19, 6, 2, P.red); rect(g, x - 2, y - 24, 2, 3, P.green); rect(g, x + 1, y - 25, 2, 4, P.lime); }
      else if (it.id === 'guitar') {
        rect(g, x + 10, y - 30, 2, 12, P.ink); rect(g, x + 10, y - 30, 1, 12, P.brown3);
        ellipse(g, x + 11, y - 13, 6, 5, P.ink); ellipse(g, x + 11, y - 13, 5, 4, '#1a1a22'); rect(g, x + 9, y - 15, 4, 3, P.red); rect(g, x + 9, y - 32, 4, 3, P.ink);
      } else if (it.id === 'jacket') { g.drawImage(ICONS.jacket, x - 18, y - 10); }
      else if (it.id === 'photo') { rect(g, x - 4, y + 4, 8, 7, P.ink); rect(g, x - 3, y + 5, 6, 5, P.gold1); rect(g, x - 2, y + 6, 4, 3, '#2a3a5a'); }
      else if (it.id === 'snack') { rect(g, x - 9, y - 5, 8, 5, P.ink); rect(g, x - 8, y - 4, 6, 3, P.amber); rect(g, x - 8, y - 5, 6, 1, P.cream); }
      else if (it.id === 'remote') { rect(g, x - 6, y + 4, 10, 4, P.ink); rect(g, x - 5, y + 5, 8, 2, P.s1); px(g, x - 4, y + 5, P.red); }
      else if (it.id === 'key') { g.drawImage(ICONS.key, x - 4, y - 14); }
    }
    function drawDog(g) {
      const Rm = R(), d = Rm.dog, t = dog.z;
      const st = dog.stir;
      if (st < 45) {
        g.drawImage(DOG_SLEEP, d.x - 8, d.y - 7);
        const k = (t * 0.7) % 1; text(g, 'z', d.x + 6 + k * 6, d.y - 12 - k * 10, mix(P.s3, P.s0, k));
        if (st > 15) text(g, '?', d.x - 2, d.y - 18, P.s3);
      } else {
        g.drawImage(st > 85 ? DOG_BARK : DOG_UP, d.x - 7, d.y - 12);
        text(g, st > 80 ? '!' : '?', d.x - 2, d.y - 24, st > 80 ? P.red : P.amber, { outline: P.ink });
      }
      // stir gauge under the dog bed
      if (st > 1) { rect(g, d.x - 12, d.y + 12, 24, 3, P.ink); rect(g, d.x - 11, d.y + 13, 22 * st / 100, 1, st > 70 ? P.red : P.amber); }
    }
    function drawMom(g) {
      const Rm = R(), m = Rm.mom, s = momS;
      if (s.st === 'look' || s.st === 'warn') {
        const pts = coneRays();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = s.st === 'look' ? 0.16 : (Math.floor(s.t * 8) % 2 ? 0.07 : 0.03);
        poly(g, pts, '#ffe0a0');
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
      // couch seat is baked; Mom on it, then the backrest across her legs
      if (s.st === 'sleep') g.drawImage(mom.pose('lie'), m.x - 10, m.y - 6);
      else drawPerson(g, mom, m.x + 2, m.y + 12, s.st === 'look' ? s.dir : (s.t > 0.6 ? s.dir : 'up'), 0, { shadow: false });
      const c = Rm.furn.find(f => f.k === 'couch');
      rect(g, c.x - 1, c.y + 16, c.w + 2, 11, P.ink); rect(g, c.x, c.y + 17, c.w, 9, '#2e2e58'); rect(g, c.x, c.y + 17, c.w, 1, '#4a4a84');
      for (let k = c.x + 30; k < c.x + c.w - 4; k += 31) rect(g, k, c.y + 18, 1, 7, '#24244a');
      if (s.st === 'sleep') { const k = (phT * 0.6) % 1; text(g, 'z', m.x + 10 + k * 8, m.y - 12 - k * 10, mix(P.s3, P.s0, k)); }
      if (s.st === 'warn') text(g, '?', m.x, m.y - 26, P.amber, { outline: P.ink, scale: 1 });
      if (s.st === 'look') text(g, '!', m.x + 1, m.y - 26, P.red, { outline: P.ink });
      // the TV screen itself
      const t = roomT + phT, tc = ['#4a8ad0', '#a0f0ff', '#ffffff', '#6a60e0', '#3fd0d8'];
      rect(g, 116, OY + 27, 24, 10, tc[Math.floor(t * 3) % 5]);
      for (let y = OY + 27; y < OY + 37; y += 2) rect(g, 116, y, 24, 1, mix(tc[Math.floor(t * 3) % 5], P.ink, 0.35));
    }
    function drawYard(g) {
      const Rm = R(), p = Rm.porch, s = Rm.sprinkler, n = Rm.ndog;
      // porch lamp
      rect(g, p.lx - 3, p.ly - 4, 6, 6, P.ink); rect(g, p.lx - 2, p.ly - 3, 4, 4, porch.on > 0 ? '#fff0a0' : '#5a5040');
      // sprinkler head + water
      ellipse(g, s.x, s.y, 3, 2, P.ink); px(g, s.x, s.y - 1, P.s3);
      if (spr.ph === 'sweep') {
        const t = roomT + phT;
        for (let k = 0; k < 14; k++) {
          const f = ((k / 14) + t * 1.6) % 1, dd = 6 + f * (s.reach - 6), lift = Math.sin(f * Math.PI) * 10;
          const a = spr.a + (Math.sin(k * 7.1) * 0.06);
          const x = s.x + Math.cos(a) * dd, y = s.y + Math.sin(a) * dd - lift;
          px(g, x, y, k % 3 ? P.ice : P.white); if (k % 2) px(g, x + 1, y, P.cyan);
        }
        g.globalAlpha = 0.25; for (let k = 0; k < 5; k++) { const a = spr.a + (k - 2) * 0.06; line(g, s.x + Math.cos(a) * (s.reach - 4), s.y + Math.sin(a) * (s.reach - 4), s.x + Math.cos(a) * s.reach, s.y + Math.sin(a) * s.reach, P.ice); } g.globalAlpha = 1;
      }
      // neighbour dog
      const fr = ndog.bark > 0 ? NDOG[2] : NDOG[Math.floor(ndog.f * 6) % 2];
      g.drawImage(fr, n.x - 10, ndog.y - 11);
      if (ndog.bark > 0) text(g, 'WOOF', n.x - 30, ndog.y - 22, P.red, { outline: P.ink });
    }

    function draw(g) {
      const Rm = R();
      rect(g, 0, 0, W, H, N.void);
      g.drawImage(bakeRoom(ri), 0, OY);
      drawLights(g);
      drawItems(g);
      if (dog) drawDog(g);
      if (momS) drawMom(g);
      if (spr) drawYard(g);
      // the player
      const fl = ph === 'caught' && Math.floor(phT * 10) % 2 ? '#ff6a5e' : null;
      const bob = tip && moved && stepI % 2;
      drawPerson(g, jesus, pl.x, pl.y, pl.dir, moved ? stepI % 4 : 0, { flash: fl, bob, alpha: ph === 'clear' ? Math.max(0, 1 - phT) : 1 });
      if (tip && ph === 'play') { g.globalAlpha = 0.6; text(g, '…', pl.x - 4, pl.y - 34, P.s3); g.globalAlpha = 1; }
      parts.draw(g); pops.draw(g);
      if (msgT > 0) { const w = measure(msg) + 14; win(g, W / 2 - w / 2, OY + 6, w, 18); text(g, msg, W / 2, OY + 12, P.white, { align: 'center' }); }
      drawHud(g);
      // room banner
      const bt = ph === 'intro' ? phT : ph === 'play' && roomT < 1.6 ? 1.2 + roomT : 99;
      if (bt < 2.8) {
        const a = Math.min(1, bt * 4, (2.8 - bt) * 3);
        g.globalAlpha = a;
        const hl = wrap(Rm.hint.join(' '), 196);
        win(g, 20, 30, 216, 26 + hl.length * 11);
        text(g, Rm.roman + '.', 30, 38, P.amber, { shadow: P.ink });
        text(g, Rm.name, 30 + measure(Rm.roman + '. '), 38, P.white, { shadow: P.ink });
        hl.forEach((l, k) => text(g, l, 30, 52 + k * 11, k ? P.s3 : P.s4));
        g.globalAlpha = 1;
      }
      if (ph === 'caught') {
        g.globalAlpha = Math.min(0.5, phT); rect(g, 0, 0, W, H, P.blood); g.globalAlpha = 1;
        const k = Math.min(1, phT * 5);
        win(g, 24, 86, 208, 54, { ramp: ['#2a0610', '#5a0c18', '#7a1426', '#a81c30'] });
        if (k >= 1) {
          text(g, "WHO'S THERE?!", W / 2, 94, P.white, { align: 'center', scale: 2, shadow: P.ink });
          text(g, caughtWhy, W / 2, 114, P.cream, { align: 'center' });
          text(g, lives > 0 ? `${lives} ${lives === 1 ? 'LIFE' : 'LIVES'} LEFT. TRY THIS ROOM AGAIN.` : 'GROUNDED. FOREVER.', W / 2, 126, P.pink, { align: 'center' });
        }
      }
      if (ph === 'clear' && phT > 0.55) { g.globalAlpha = Math.min(1, (phT - 0.55) / 0.45); rect(g, 0, OY, W, 192, P.ink); g.globalAlpha = 1; }
      if (ph === 'intro' && ri > 0 && phT < 0.35) { g.globalAlpha = 1 - phT / 0.35; rect(g, 0, OY, W, 192, P.ink); g.globalAlpha = 1; }
    }
    function drawHud(g) {
      topBar(g, 'SNEAKING OUT', score, 'ROOM ' + R().roman + '/V');
      rect(g, 0, 208, W, 16, P.ink); rect(g, 0, 208, W, 1, P.s0);
      text(g, 'NOISE', 4, 213, noise > 85 && Math.floor(phT * 8) % 2 ? P.red : P.s3);
      const col = noise < 40 ? P.green : noise < 70 ? P.amber : P.red;
      rect(g, 35, 212, 82, 8, P.s0); rect(g, 36, 213, 80, 6, '#101018');
      rect(g, 36, 213, Math.round(80 * noise / 100), 6, col); rect(g, 36, 213, Math.round(80 * noise / 100), 1, mix(col, P.white, 0.4));
      rect(g, 36 + 36, 212, 1, 8, '#2a2a3a');
      hearts(g, lives, 3, 124, 212);
      if (ri === 0) {
        const icons = [['guitar', ICONS.guitar], ['jacket', ICONS.jacket], ['cash', ICONS.cash]];
        icons.forEach(([id, ic], k) => { g.globalAlpha = got[id] ? 1 : 0.25; g.drawImage(ic, 158 + k * 15, 213 - (ic.height > 8 ? 2 : 0)); g.globalAlpha = 1; });
        text(g, 'Ⓑ TIPTOE', W - 4, 213, tip ? P.white : P.s2, { align: 'right' });
      } else {
        text(g, tip ? 'TIPTOE' : 'Ⓑ TIPTOE', 160, 213, tip ? P.white : P.s2);
        const b = R().items[0];
        if (b) { g.globalAlpha = got[b.id] ? 1 : 0.35; text(g, '★', W - 12, 213, got[b.id] ? P.amber : P.s2); g.globalAlpha = 1; }
      }
    }

    const inst = { update, draw, result: null, auto, get room() { return ri; }, get noise() { return noise; },
      // dev: state peek and room skip for tests
      debug: () => ({ ri, ph, x: +pl.x.toFixed(1), y: +pl.y.toFixed(1), bi, noise: Math.round(noise), lives, mom: momS && momS.st, dog: dog && Math.round(dog.stir), spr: spr && { a: +spr.a.toFixed(2), ph: spr.ph } }), skip: i => startRoom(i) };
    return inst;
  },
};
