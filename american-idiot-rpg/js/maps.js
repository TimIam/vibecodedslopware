// The three field maps: the family house, Jingletown (the suburb) and the city. The outdoor maps
// are stamped together in code (houses, roads, blocks) so they stay easy to rearrange. Tile names
// are in tiles.js; each map's legend maps one character to a tile.
import { P } from './gfx.js';

function grid(w, h, c) {
  const g = Array.from({ length: h }, () => Array(w).fill(c));
  const api = {
    w, h,
    set(x, y, ch) { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = ch; return api; },
    fill(x, y, ww, hh, ch) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) api.set(x + i, y + j, ch); return api; },
    row(x, y, s) { [...s].forEach((ch, i) => { if (ch !== ' ') api.set(x + i, y, ch); }); return api; },
    at: (x, y) => g[y] && g[y][x],
    rows: () => g.map(r => r.join('')),
  };
  return api;
}

// ----------------------------------------------------------------- the house
const HOME = {
  place: 'HOME SWEET HOME',
  legend: { '#': 'wallTop', '=': 'wallFace', P: 'poster', w: 'wallWin', '.': 'floor', ',': 'mat', r: 'rug', B: 'bed', d: 'desk', s: 'shelf', T: 'tv', C: 'couch', t: 'table', k: 'counter', F: 'fridge', p: 'plant', x: 'tile', D: 'exitMat' },
  rows: [
    '####################',
    '#==P=w=#===w==w==P=#',
    '#B.....#.....T.....#',
    '#B.,,..#.....r.....#',
    '#..,,.......rrr....#',
    '#d...s.#...rrrrr..p#',
    '########...CCCCC...#',
    '#==w=F#............#',
    '#xxxxx#............#',
    '#xxxxx.............#',
    '#kkxxx#.....t......#',
    '#############D######',
  ],
  style: { paper: ['#5a4a6a', '#4e3e5e'] },
  styleAt: (x, y) => (x < 7 && y < 6 ? { paper: ['#2a2a3a', '#24243a'] } : x < 6 && y > 6 ? { paper: ['#c8b890', '#b8a880'] } : null),
};

// ----------------------------------------------------------------- Jingletown
function jingletown() {
  const W = 44, H = 24, m = grid(W, H, '.');
  m.fill(0, 0, W, 1, 'T').fill(0, H - 1, W, 1, 'T').fill(0, 0, 1, H, 'T').fill(W - 1, 0, 1, H, 'T');
  // Road and sidewalks.
  m.fill(0, 9, W, 1, ':').fill(0, 10, W, 1, '=').fill(0, 11, W, 1, '-').fill(0, 12, W, 1, '=').fill(0, 13, W, 1, ':');
  for (let x = 1; x < W; x += 2) m.set(x, 11, '=');
  // Houses: roof, wall with windows and a door, a fenced front yard, walk and driveway.
  const house = (x, w, door, id) => {
    m.fill(x, 2, w, 3, 'R');
    m.fill(x, 5, w, 1, 'H');
    for (let i = x + 1; i < x + w - 1; i += 2) if (i !== door) m.set(i, 5, 'W');
    m.set(door, 5, 'D');
    m.fill(x - 1, 8, w + 2, 1, 'f').fill(x - 1, 6, 1, 3, 'f').fill(x + w, 6, 1, 3, 'f');
    m.fill(door, 6, 1, 3, ':');
    m.fill(x + w - 2, 6, 1, 3, 'd'); m.set(x + w - 2, 8, 'd');
    m.set(door - 2, 8, 'm');
    void id;
  };
  house(3, 7, 6, 'jesus');
  house(14, 7, 17, 'b');
  house(25, 6, 27, 'c');
  // STOP-N-GULP with its parking lot.
  m.fill(32, 2, 10, 3, 'Q');
  m.row(32, 5, 'SGGSEESGGS');
  m.fill(32, 6, 10, 3, 'p');
  for (const lx of [34, 37, 40]) m.fill(lx, 6, 1, 2, 'l');
  m.set(35, 7, 'c').set(36, 7, 'c');
  m.set(42, 5, 'X');
  for (let x = 31; x < 43; x++) m.set(x, 8, 'p');
  m.set(31, 6, 'h').set(31, 7, 'h').set(31, 8, 'h');
  // Lamps.
  for (const x of [11, 22, 30]) m.set(x, 9, 'L');
  for (const x of [5, 16, 27]) m.set(x, 13, 'L');
  // Bus stop at the east end.
  m.set(38, 13, 'B').set(40, 13, 'n');
  // The park and plaza south of the road.
  m.fill(1, 14, W - 2, 1, 'h');
  for (const x of [8, 9, 20, 21, 22, 34, 35]) m.set(x, 14, ':');
  m.fill(13, 16, 18, 5, ':');
  m.fill(21, 14, 1, 2, ':').fill(8, 14, 2, 3, ':').fill(8, 16, 5, 1, ':').fill(34, 14, 2, 3, ':').fill(31, 16, 4, 1, ':');
  for (const [x, y] of [[14, 16], [29, 16], [14, 20], [29, 20]]) m.set(x, y, 'n');
  m.fill(16, 18, 2, 1, ',').fill(26, 18, 2, 1, ',');
  for (const [x, y] of [[3, 16], [5, 19], [10, 20], [2, 21], [36, 18], [39, 16], [41, 20], [33, 21], [24, 22], [18, 22], [6, 17], [38, 21]]) m.set(x, y, 'T');
  for (const [x, y] of [[4, 21], [11, 18], [37, 19], [40, 18], [20, 22], [27, 22], [1, 18]]) m.set(x, y, ',');
  for (const [x, y] of [[2, 6], [10, 3], [12, 6], [22, 3], [23, 7], [30, 3], [1, 3]]) m.set(x, y, 'T');
  return {
    place: 'JINGLETOWN, USA',
    rows: m.rows(),
    legend: { '.': 'grass', ',': 'flowers', T: 'tree', h: 'hedge', f: 'fence', ':': 'sidewalk', '=': 'road', '-': 'dashH', d: 'drive', R: 'roof', H: 'siding', W: 'window', D: 'door', m: 'mailbox', L: 'lamp', S: 'storeWall', G: 'storeGlass', E: 'storeDoor', Q: 'storeRoof', p: 'park', l: 'parkLine', c: 'car', B: 'busStop', n: 'bench', X: 'dumpster' },
    styleAt(x, y) {
      if (y >= 2 && y <= 5 && x >= 3 && x <= 9) return { roofCol: ['#3a1e2a', '#5a2a3a', '#7a3a4a'], wallCol: ['#c8c0a8', '#a8a088', '#e0d8c0'], doorCol: '#7a2a24' };
      if (y >= 2 && y <= 5 && x >= 14 && x <= 20) return { roofCol: ['#1e2a4a', '#2a3a6a', '#3a5a8a'], wallCol: ['#a8b8c8', '#8898a8', '#c8d8e8'], doorCol: '#2a4a6a' };
      if (y >= 2 && y <= 5 && x >= 25 && x <= 30) return { roofCol: ['#1e3a22', '#2a5a30', '#3a7a40'], wallCol: ['#d8c8a0', '#b8a880', '#f0e0b8'], doorCol: '#5a3a1a' };
      if (x === 35 || x === 36) return { carCol: '#b03a2a' };
      if (x === 9 && y === 13) return { under: 'grass' };
      return null;
    },
    signs: [{ text: 'STOP-N-GULP', x: 37 * 16, y: 3 * 16 + 1, col: P.white, shadow: '#7a0e18' }, { text: 'OPEN 24 HRS', x: 37 * 16, y: 4 * 16 + 2, col: P.amber, shadow: P.ink }],
    block: (x, y) => x <= 0 || x >= W - 1,
    seed: 11,
  };
}

// ----------------------------------------------------------------- the city
function city() {
  const W = 48, H = 34, m = grid(W, H, 'Y');
  // Avenues and the cross street.
  const avenue = y => { m.fill(0, y, W, 1, '=').fill(0, y + 1, W, 1, '-').fill(0, y + 2, W, 1, '='); for (let x = 1; x < W; x += 2) m.set(x, y + 1, '='); };
  avenue(11); avenue(25);
  m.fill(22, 0, 3, H, '=');
  for (let y = 1; y < H; y += 2) m.set(23, y, '|');
  for (const y of [11, 12, 13, 25, 26, 27]) m.fill(22, y, 3, 1, '=');
  for (const y of [10, 14, 24, 28]) m.fill(22, y, 3, 1, 'z');
  for (const y of [11, 12, 13, 25, 26, 27]) { m.set(21, y, 'Z'); m.set(25, y, 'Z'); }
  // North-west: the bus station and its bay.
  m.fill(0, 1, 22, 7, 'U');
  m.fill(1, 8, 13, 2, 's'); m.set(7, 9, 'O'); m.set(6, 9, 'O');
  m.fill(14, 8, 8, 2, 'k'); m.set(15, 8, 'K').set(18, 8, 'K').set(20, 8, 'K'); m.set(16, 9, 'g').set(19, 9, 'K');
  m.fill(0, 0, W, 1, 'U');
  // North-east: apartments over a diner, the HOTEL sign, a fire escape.
  m.fill(25, 1, 23, 7, 'U');
  m.fill(25, 8, 23, 2, 'k');
  for (let x = 26; x < 47; x += 2) m.set(x, 8, 'K');
  m.set(30, 9, 'O').set(34, 9, 'A').set(35, 9, 'A').set(36, 9, 'A').set(29, 8, 'N').set(28, 8, 'N');
  m.set(41, 9, 'H').set(41, 8, 'H').set(44, 9, 'g').set(26, 9, 'g');
  // South-west: the squat at the back of a courtyard alley, graffiti all round.
  m.fill(0, 15, 22, 9, 'U');
  m.fill(1, 22, 5, 2, 'k').set(2, 22, 'K').set(4, 22, 'K').set(3, 23, 'g');
  m.fill(16, 22, 6, 2, 'k').set(17, 22, 'K').set(19, 22, 'K').set(18, 23, 'A').set(19, 23, 'A');
  m.fill(6, 17, 10, 7, 'a');
  m.fill(6, 15, 10, 2, 'U');
  m.fill(6, 17, 10, 2, 'k').set(7, 17, 'K').set(13, 17, 'K').set(10, 18, 'O').set(8, 18, 'g').set(12, 18, 'g').set(14, 18, 'g');
  m.fill(5, 17, 1, 7, 'g').fill(16, 17, 1, 5, 'g');
  m.set(6, 21, 'X').set(15, 20, 't').set(15, 21, 't').set(6, 22, 't').set(7, 20, 'p');
  m.set(16, 22, 'k').set(16, 23, 'k');
  // South-east: the office tower on East 12th St., a laundromat, another fire escape.
  m.fill(25, 15, 23, 9, 'U');
  m.fill(27, 19, 12, 5, 'o');
  m.set(32, 23, 'O').set(33, 23, 'O');
  m.fill(39, 22, 9, 2, 'k').set(40, 22, 'K').set(42, 22, 'K').set(44, 23, 'A').set(45, 23, 'A').set(46, 22, 'K').set(41, 23, 'H').set(41, 22, 'H');
  m.fill(25, 22, 2, 2, 'k').set(25, 23, 'g');
  // The boulevard's far end: a south strip of storefronts.
  m.fill(0, 29, W, 5, 'U');
  m.fill(0, 31, W, 3, 'U');
  m.fill(0, 29, W, 2, 'k');
  for (let x = 1; x < W; x += 3) m.set(x, 29, 'K');
  for (const x of [4, 12, 30, 38]) m.set(x, 30, 'g');
  for (const x of [8, 9, 26, 27, 43, 44]) m.set(x, 30, 'A');
  // Street furniture.
  for (const x of [4, 12, 30, 38, 46]) { m.set(x, 10, 'L'); m.set(x, 24, 'L'); }
  for (const x of [8, 18, 34, 44]) { m.set(x, 14, 'L'); m.set(x, 28, 'L'); }
  m.set(13, 14, 'h').set(27, 10, 'n').set(28, 10, 'n').set(19, 24, 'h').set(41, 14, 'X').set(42, 14, 't');
  for (const x of [2, 15, 32, 40]) m.set(x, 14, 'T');
  m.set(10, 10, 'B').set(11, 10, 'b');
  for (const [x, y] of [[17, 24], [36, 28], [29, 14], [14, 28]]) m.set(x, y, 'p');
  return {
    place: 'THE CITY',
    rows: m.rows(),
    legend: { Y: 'citywalk', '=': 'road', '-': 'dashH', '|': 'dashV', z: 'cross', Z: 'crossV', U: 'flatRoof', k: 'brick', K: 'brickWin', O: 'bdoor', s: 'stationWall', g: 'graffiti', N: 'neon', A: 'shop', H: 'ladder', a: 'alley', X: 'dumpster', t: 'trash', o: 'glass', L: 'lamp', h: 'hydrant', n: 'newsbox', T: 'planter', B: 'busStop', b: 'bench', p: 'puddle' },
    styleAt(x, y) {
      if (y >= 15 && y <= 23 && x >= 5 && x <= 16) return { brickCol: ['#5a4a44', '#3a2e2a', '#7a665e'], under: 'alley', litChance: 0.3 };
      if (y >= 8 && y <= 9 && x >= 25) return { brickCol: ['#6a2a24', '#3e1612', '#8a3a30'], awn: '#2f8a4a' };
      if (y >= 29) return { brickCol: ['#4a3a5a', '#2a2036', '#6a5a7a'], awn: P.red };
      if (y >= 22 && x >= 39) return { awn: '#2a5aa8' };
      return null;
    },
    signs: [
      { text: 'GREYHOUND-ISH', x: 7 * 16 + 8, y: 8 * 16 + 4, col: P.white, shadow: '#2a2a3a' },
      { text: 'EAST 12TH ST.', x: 33 * 16, y: 19 * 16 + 4, col: P.ice, shadow: P.ink },
      { text: 'DINER', x: 35 * 16 + 8, y: 9 * 16 - 7, col: P.amber, shadow: P.ink },
      { text: 'BOULEVARD →', x: 44 * 16, y: 24 * 16 + 4, col: P.amber, shadow: P.ink },
    ],
    // The HOTEL sign buzzes.
    anim(g, cx, cy, t) {
      const on = ((t * 3) | 0) % 9 !== 0;
      g.fillStyle = on ? '#ff5aa8' : '#5a2040';
      const x = 28 * 16 - cx + 3, y = 8 * 16 - cy + 4;
      g.fillRect(x - 1, y - 1, 30, 9); g.fillStyle = '#1a0a14'; g.fillRect(x, y, 28, 7);
      if (on) { g.fillStyle = '#ff9ad0'; for (let i = 0; i < 5; i++) g.fillRect(x + 2 + i * 5, y + 1, 3, 5); }
    },
    block: (x, y) => x <= 0 || x >= W - 1 || y <= 0 || y >= H - 1,
    seed: 23,
  };
}

export const MAPS = { home: HOME, jingletown: jingletown(), city: city() };
