// The places on the dial, as character grids. Tile names are in tiles.js. What lives on each map
// (people, chests, exits, interference) is in story.js.
import { P } from './gfx.js';

function grid(w, h, c) {
  const g = Array.from({ length: h }, () => Array(w).fill(c));
  const m = {
    set(x, y, ch) { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = ch; return m; },
    fill(x, y, ww, hh, ch) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) m.set(x + i, y + j, ch); return m; },
    many(ch, ...pts) { for (const [x, y] of pts) m.set(x, y, ch); return m; },
    rows: () => g.map(r => r.join('')),
  };
  return m;
}

const station = {
  place: 'CHANNEL 64, 3:07 AM',
  legend: { '#': 'wallTop', '=': 'wallFace', P: 'poster', w: 'wallWin', M: 'monitor', '.': 'lino', C: 'console', c: 'console', D: 'dial', k: 'camera', R: 'rack', V: 'vending', u: 'sofa', t: 'desk2', K: 'desk2', p: 'desk2', ',': 'backdoor' },
  rows: [
    '####################',
    '#==PMM=====#==w===P#',
    '#.CCcDCC...#...V...#',
    '#..........#.......#',
    '#....k.......uu....#',
    '#..........#.......#',
    '#.R.R......#..t..K.#',
    '#..........#.......#',
    '####...#############',
    '#==....==P====w====#',
    '#..................#',
    '#..R............p..#',
    '#########,,#########',
  ],
  style: { paper: ['#2c4a54', '#264048'], night: true },
};

function town() {
  const m = grid(28, 17, '.');
  m.fill(0, 0, 28, 1, 'T').fill(0, 16, 28, 1, 'T').fill(0, 0, 1, 17, 'T').fill(27, 0, 1, 17, 'T');
  m.fill(0, 12, 28, 2, '=').fill(0, 11, 28, 1, '_').fill(0, 14, 28, 1, '_');
  for (let x = 1; x < 28; x += 2) m.set(x, 12, '-');
  m.fill(9, 1, 10, 4, 'r').fill(9, 5, 10, 2, 'S').many('G', [10, 5], [11, 5], [16, 5], [17, 5]).set(13, 6, 'D').set(14, 6, 'D');
  m.fill(13, 7, 2, 4, 'd');
  for (const x of [2, 21]) m.fill(x, 2, 5, 3, 'o').fill(x, 5, 5, 2, 's').set(x + 1, 5, 'W').set(x + 3, 5, 'W').set(x + 2, 6, 'O').fill(x + 2, 7, 1, 4, 'd');
  m.many('f', [3, 8], [5, 9], [22, 9], [24, 8], [17, 8]).many('T', [7, 8], [20, 9], [8, 2], [19, 15], [6, 15]).many('h', [9, 7], [10, 7], [17, 7], [18, 7]);
  m.set(8, 11, 'L').set(19, 11, 'L').set(12, 14, 'L').set(22, 14, 'B').set(23, 14, 'b').set(1, 10, 'm').set(25, 10, 'm');
  return {
    place: 'LOWER MULCH, STILL 3:07 AM', rows: m.rows(), tint: 'night',
    legend: { T: 'tree', '.': 'grass', '=': 'road', '-': 'dashH', _: 'sidewalk', r: 'storeRoof', S: 'storeWall', G: 'storeGlass', D: 'storeDoor', d: 'drive', o: 'roof', s: 'siding', W: 'window', O: 'door', f: 'flowers', h: 'hedge', L: 'lamp', B: 'busStop', b: 'bench', m: 'mailbox' },
    style: { lit: true, doorCol: '#1d8f8a', roofCol: ['#2c2244', '#4a3a6a', '#6a5a8c'] },
    signs: [{ text: 'CHANNEL 64', x: 14 * 16, y: 3 * 16, col: P.amber }],
  };
}
function kitchen() {
  const m = grid(22, 17, '.');
  m.fill(0, 0, 22, 1, '#').fill(0, 0, 1, 17, '#').fill(21, 0, 1, 17, '#').fill(0, 16, 22, 1, '#').fill(1, 1, 20, 1, '=');
  m.fill(1, 2, 7, 1, 'V').fill(14, 2, 7, 1, 'V');
  m.fill(1, 6, 9, 1, 's').fill(12, 6, 9, 1, 's').fill(4, 10, 14, 1, 's').fill(8, 11, 1, 3, 's').fill(13, 11, 1, 3, 's');
  m.many('p', [2, 9], [19, 9], [3, 13], [18, 13], [7, 4], [14, 4]).many('b', [5, 8], [16, 8], [1, 15], [20, 15]);
  m.fill(10, 15, 2, 1, '@');
  return { place: 'CH. 12: THE SLOW COOKER', rows: m.rows(), legend: { '#': 'wallTop', '=': 'wallFace', '.': 'check', V: 'stove', s: 'steel', p: 'pot', b: 'butter', '@': 'portal' }, style: { paper: ['#d8a060', '#c89050'] } };
}
function weather() {
  const m = grid(26, 18, '~');
  m.fill(10, 12, 6, 5, '.').fill(3, 9, 20, 4, '.').fill(2, 3, 6, 7, '.').fill(18, 3, 6, 7, '.').fill(7, 4, 4, 2, '.').fill(15, 4, 4, 2, '.').fill(10, 2, 6, 5, '.');
  m.many('*', [4, 5], [21, 11], [12, 13]).many('c', [20, 5], [5, 11], [15, 15], [9, 10], [16, 10]).many('i', [3, 8], [22, 8], [10, 3], [15, 3]).many('~', [2, 3], [23, 3], [12, 9], [13, 9], [12, 10], [13, 10]);
  m.fill(12, 16, 2, 1, '@');
  return { place: 'CH. 7: TOMORROW, PROBABLY', rows: m.rows(), legend: { '~': 'sea', '.': 'land', '*': 'sunny', c: 'cloudy', i: 'pin', '@': 'portal' },
    signs: [{ text: '61°', x: 6 * 16, y: 6 * 16 }, { text: '58°', x: 19 * 16, y: 7 * 16 }, { text: 'H', x: 8 * 16, y: 11 * 16, col: P.red }, { text: 'L', x: 18 * 16, y: 12 * 16, col: '#2838c0', shadow: P.white }] };
}
function mall() {
  const m = grid(22, 18, '.');
  m.fill(0, 0, 22, 1, '#').fill(0, 0, 1, 18, '#').fill(21, 0, 1, 18, '#').fill(0, 17, 22, 1, '#').fill(1, 1, 20, 1, 'N');
  for (const y of [6, 9, 12]) m.fill(3, y, 6, 1, 'g').fill(13, y, 6, 1, 'g');
  m.fill(1, 4, 7, 1, 'g').fill(14, 4, 7, 1, 'g').many('l', [8, 3], [13, 3], [10, 8], [11, 8], [10, 12], [11, 12], [2, 15], [19, 15]);
  m.fill(10, 16, 2, 1, '@');
  return { place: 'CH. 33: THE BUYING HOUR', rows: m.rows(), legend: { '#': 'wallTop', N: 'signage', '.': 'parquet', g: 'goods', l: 'plinth', '@': 'portal' } };
}
function zero() {
  const m = grid(16, 14, '%');
  m.fill(2, 2, 12, 5, '.').fill(6, 7, 4, 6, '.').fill(7, 12, 2, 1, '@');
  return { place: 'CH. 0', rows: m.rows(), legend: { '%': 'snow', '.': 'bars', '@': 'portal' } };
}
export const MAPS = { station, town: town(), kitchen: kitchen(), weather: weather(), mall: mall(), zero: zero() };
