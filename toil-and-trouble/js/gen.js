// Stage routes use the same tile alphabet as the hand-built maps in levels.js.
import { ROUTES, isChain, chasm, launchLine } from './routes.js';

function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Grid {
  constructor(w, h) { this.cannons = []; this.w = w; this.h = h; this.g = Array.from({ length: h }, () => new Array(w).fill('.')); }
  set(c, r, ch) { if (c >= 0 && r >= 0 && c < this.w && r < this.h) this.g[r][c] = ch; }
  get(c, r) { return c >= 0 && r >= 0 && c < this.w && r < this.h ? this.g[r][c] : '#'; }
  ground(c, s, to = this.h) { for (let r = s; r < to; r++) this.set(c, r, '#'); }
  // Option arrays follow the same order as parseLevel, including backwards shots.
  launches(vertical = false) {
    return this.cannons.sort((a, b) => vertical ? b.r - a.r || a.c - b.c : a.c - b.c || a.r - b.r);
  }
  rows() { return this.g.map((r) => r.join('')); }
}

export function buildLevel(spec) {
  if (spec.kind === 'boss') return buildBoss(spec);
  if (spec.kind === 'climb') return buildClimb(spec);
  if (spec.kind === 'ride') return buildRide(spec);
  return buildWalk(spec);
}

// ---------------------------------------------------------------------------------------------------------------
// Keep the original mine rails and village rooftops. Fit launchers to their gaps
// and move any pickups that would otherwise end up underneath a flight.
export function addHandRoutes(def) {
  const G = new Grid(def.rows[0].length, def.rows.length);
  G.g = def.rows.map(row => [...row]);
  if (def.id === 'mine') {
    for (const [x, y] of [[74, 8], [97, 5], [97, 3], [254, 7], [255, 3], [341, 4]]) G.set(x, y, '.');
    launchLine(G, [[54, 9], [64, 6], [73, 5], [83, 6], [92, 7], [99, 4]], [106, 9], { speed: 12 });
    G.set(96, 5, '1');
    launchLine(G, [[160, 9], [168, 5], [177, 9], [185, 5]], [196, 9], { speed: 13 });
    launchLine(G, [[244, 9], [253, 4], [262, 7]], [268, 9]);
    G.set(249, 6, 'p'); G.set(325, 6, '4'); G.set(234, 10, '*');
  } else if (def.id === 'village') {
    for (const [x, y] of [[45, 7], [264, 8], [53, 5], [72, 11], [270, 7]]) G.set(x, y, '.');
    launchLine(G, [[34, 10], [43, 5], [52, 8], [62, 4], [69, 8]], [76, 10], { speed: 12 });
    G.set(57, 6, '1');
    launchLine(G, [[236, 10], [245, 8], [254, 6], [262, 5]], [272, 6], { fork: [245, 3] });
    G.set(226, 11, '*');
    // Extend the last rooftop so walking off the exit doesn't drop straight into water.
    for (let x = 275; x <= 280; x++) G.set(x, 8, '=');
    // Stepping stones below the two tall house fronts for Pip.
    for (const x of [16, 17, 131, 132]) G.set(x, 10, '=');
  }
  return { ...def, rows: G.rows(), cannons: G.launches() };
}

function buildWalk(spec) {
  const R = rng(spec.seed), pick = (a) => a[Math.floor(R() * a.length)], chance = (p) => R() < p;
  const route = ROUTES[spec.id].split(' '), d = spec.diff ?? 0.3;
  const G = new Grid(route.length * 56 + 32, 15);
  const foes = (spec.foes || 'yhk').split('');
  const walkers = foes.filter((f) => 'ydhsbt'.includes(f)), fliers = foes.filter((f) => 'kKwW'.includes(f));
  const out = { movers: [], bonus: [], rooms: [] };
  let c = 0, s = 12;
  const top = spec.indoor ? 2 : 0;
  const minS = spec.indoor ? 8 : 7, maxS = 13;
  if (spec.indoor) for (let x = 0; x < G.w; x++) { G.set(x, 0, '#'); G.set(x, 1, '#'); }
  const cards = (c0, r, n, arc = true) => { for (let i = 0; i < n; i++) { const rr = r - (arc ? Math.round(Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 2) : 0); if (G.get(c0 + i * 2, rr) === '.') G.set(c0 + i * 2, rr, 'o'); } };
  const lastEnemy = { c: -99 };
  const foe = (cc, r) => { if (cc - lastEnemy.c < 5 || !walkers.length) return; G.set(cc, r, pick(walkers)); lastEnemy.c = cc; };
  const flat = (n, rollEvery = 0) => {
    for (let i = 0; i < n; i++) {
      if (rollEvery && i > 0 && i % rollEvery === 0 && i < n - 2) { const ns = s + pick([-1, 1]); if (ns >= minS && ns <= maxS) s = ns; }
      G.ground(c, s); c++;
    }
  };
  flat(7); G.set(2, s - 1, 'S');
  let catDone = false;
  for (const kind of route) {
    if (isChain(kind)) {
      while (s < 11) { s++; flat(2); }
      flat(4);
      const start = c;
      const { end, landing } = chasm(G, kind, start, s);
      // A high shortcut over a ground encounter. The other entries catch a running witch.
      if (kind === 'vault') {
        flat(end - start);
        G.set(start + 1, s - 1, 'i');
        foe(start + 7, s - 1); foe(start + 13, s - 1);
      } else { flat(2); c = end; }
      s = landing; flat(10);
      continue;
    }
    switch (kind) {
      case '*': flat(4); G.set(c - 1, s - 1, '*'); flat(3); G.set(c - 1, s - 1, '+'); flat(2); break;
      case 'bonus': bonusAlcove(); break;
      case 'rack': flat(3); G.set(c - 1, s - 1, 'B'); flat(3); break;
      case 'stairs': case 'steps': {
        // Staircase with a second path of one-way shelves over the steps.
        const n = kind === 'stairs' ? 4 : 3;
        flat(3);
        for (let i = 0; i < n; i++) {
          s = Math.max(minS, Math.min(maxS, s + (i < 2 ? -2 : 2)));
          const x = c; flat(4);
          if (i % 2) { G.set(x, s - 3, '='); G.set(x + 1, s - 3, '='); }
          cards(x, s - (i % 2 ? 4 : 2), 2, false);
        }
        break;
      }
      case 'salvo': {
        const x = c; flat(22);
        G.set(x + 2, s - 1, 'i');
        for (let i = 0; i < 3; i++) { foe(x + 8 + i * 5, s - 1); cards(x + 7 + i * 5, s - 4, 2, false); }
        break;
      }
      case 'skip': case 'spikeWalk': {
        flat(4);
        for (let i = 0; i < 3; i++) {
          const y = s - (i === 1 ? 3 : kind === 'skip' ? 0 : 2);
          for (let j = 0; j < 5; j++) {
            if (kind === 'spikeWalk') { G.ground(c, s + 1); G.set(c, s, '^'); }
            if (j >= 1) G.set(c, y, '=');
            if (j === 2) G.set(c, y - 1, 'o');
            c++;
          }
        }
        flat(4); break;
      }
      case 'bounce': {
        flat(4);
        for (let i = 0; i < 3; i++) {
          G.set(c, s - 1, 'm');
          cards(c + 1, Math.max(top + 2, s - 6), 3, false);
          flat(7);
        }
        break;
      }
      case 'glide': {
        // High deck trail, with a descending bridge to catch shorter jumps.
        flat(3); s = Math.max(8, s - 3); flat(5);
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 4; j++) G.set(c + j + 1, s + i, i === 1 ? 'f' : '=');
          cards(c + 1, Math.max(top + 1, s - 5 + i), 2, false);
          c += 5;
        }
        G.set(c, s - 2, '%'); s = Math.min(maxS, s + 3); flat(6);
        break;
      }
      case 'run': {
        const n = 8 + Math.floor(R() * 8);
        const c0 = c; flat(n, 3 + Math.floor(R() * 3));
        cards(c0 + 2, s - 3, Math.min(4, (n - 2) >> 1));
        if (chance(0.7)) foe(c0 + n - 3, s - 1);
        break;
      }
      case 'pit': {
        const wdt = 2 + Math.floor(R() * (2 + d * 2));
        flat(3);
        const edge = s;
        if (wdt >= 5) { // a stepping stone, half hidden: a little ledge
          G.set(c + 2, edge - 2, '='); G.set(c + 3, edge - 2, '=');
        }
        cards(c, edge - 4, Math.max(2, wdt >> 1));
        c += wdt;
        s = Math.max(minS, Math.min(maxS, s + pick([-1, 0, 0, 1])));
        flat(3);
        break;
      }
      case 'ledges': {
        const c0 = c; flat(12, 4);
        const lr = s - 3, lc = c0 + 3 + Math.floor(R() * 3), lw = 2 + Math.floor(R() * 2);
        for (let i = 0; i < lw; i++) G.set(lc + i, lr, '=');
        cards(lc, lr - 1, lw, false);
        if (chance(0.5) && lr - 3 > top + 1) { const l2 = lc + lw + 1; for (let i = 0; i < 2; i++) G.set(l2 + i, lr - 3, '='); G.set(l2, lr - 4, (catDone ? 'o' : '@')); catDone = true; }
        foe(c0 + 9, s - 1);
        break;
      }
      case 'plateau': {
        flat(3);
        const up = 2 + (chance(d) ? 1 : 0);
        const ns = Math.max(minS, s - up);
        if (ns === s) { flat(4); break; }
        s = ns; const c0 = c; flat(8 + Math.floor(R() * 6), 4);
        cards(c0 + 1, s - 2, 3, false);
        foe(c0 + 5, s - 1);
        // step back down
        s = Math.min(maxS, s + 2); flat(2);
        break;
      }
      case 'valley': {
        s = Math.min(maxS, s + 1); const c0 = c; flat(6, 0); s = Math.max(minS, s - 2); flat(6, 3);
        cards(c0 + 1, s - 2, 4);
        break;
      }
      case 'pots': {
        const c0 = c; flat(14, 0);
        G.set(c0 + 1, s - 1, chance(0.75) ? 'c' : 'x');
        foe(c0 + 7, s - 1); lastEnemy.c = -99; foe(c0 + 11, s - 1);
        if (chance(0.35)) G.set(c0 + 13, s - 1, '+');
        break;
      }
      case 'hogs': {
        const c0 = c; flat(12, 4);
        if (foes.includes('h')) { G.set(c0 + 5, s - 1, 'h'); G.set(c0 + 10, s - 1, 'h'); } else foe(c0 + 6, s - 1);
        cards(c0 + 3, s - 3, 4);
        break;
      }
      case 'shroom': {
        const c0 = c; flat(10, 0);
        G.set(c0 + 3, s - 1, 'm');
        const hr = Math.max(top + 1, s - 8);
        for (let i = 0; i < 3; i++) G.set(c0 + 5 + i, hr + 1, '=');
        G.set(c0 + 6, hr, (catDone ? '%' : '@')); catDone = true;
        cards(c0 + 3, s - 5, 3, false);
        break;
      }
      case 'movers': {
        flat(3);
        const span = 8 + Math.floor(R() * 3 + d * 2);
        G.set(c + 1, s - 1, 'M'); G.set(c + 2, s - 1, 'M'); G.set(c + 3, s - 1, 'M');
        out.movers.push({ dx: span - 4, period: 3.6 + R() * 1.2 });
        cards(c + 2, s - 4, (span >> 1) - 1);
        c += span; flat(4);
        break;
      }
      case 'fallers': {
        flat(3);
        const n = 2 + Math.floor(R() * 2 + d);
        for (let k = 0; k < n; k++) { const fc = c + 1 + k * 4; for (let i = 0; i < 3; i++) G.set(fc + i, s, 'f'); G.set(fc + 1, s - 2, 'o'); }
        c += 1 + n * 4 + 1; flat(4);
        break;
      }
      case 'spikes': {
        flat(3);
        const n = 6 + Math.floor(R() * 4);
        for (let i = 0; i < n; i++) { G.ground(c + i, s + 1); G.set(c + i, s, '^'); }
        const lr = s - 3;
        for (let i = 1; i < n - 1; i++) G.set(c + i, lr, '=');
        cards(c + 2, lr - 1, (n - 2) >> 1, false);
        c += n; flat(4);
        break;
      }
      case 'flyers': {
        const c0 = c; flat(12, 4);
        const fl = fliers.length ? pick(fliers) : 'k';
        G.set(c0 + 6, s - (fl === 'w' || fl === 'W' ? 3 : 4), fl);
        cards(c0 + 3, s - 3, 4);
        break;
      }
      default: throw new Error('Unknown walk piece ' + kind);
    }
  }
  flat(6); G.set(c, s - 1, 'G'); flat(14);
  return { ...meta(spec), ...out, ...finishCourse(G, c) };

  function bonusAlcove() {
    // a raised hut with a cracked wall hiding a bonus cauldron; a cauldron to throw sits in front
    flat(2);
    G.set(c, s - 1, 'c'); flat(3);
    const c0 = c;
    for (let i = 0; i < 8; i++) { G.ground(c0 + i, s); G.set(c0 + i, s - 3, '#'); }
    G.set(c0, s - 1, 'H'); G.set(c0, s - 2, 'H'); G.set(c0 + 7, s - 1, '#'); G.set(c0 + 7, s - 2, '#');
    G.set(c0 + 4, s - 1, '?');
    c = c0 + 8;
    cards(c0 + 1, s - 5, 3, false);
    out.bonus.push({ room: out.rooms.length, ret: [c + 1, s - 1] });
    out.rooms.push(bonusRoom(spec, R, out.rooms.length));
    flat(4);
  }
}

// Space the four letters along actual pickup trails, including mid-flight.
function finishCourse(G, cols) {
  const cards = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < G.h; r++) if (G.get(c, r) === 'o') cards.push([c, r]);
  [0.14, 0.38, 0.63, 0.86].forEach((f, i) => {
    const d = ([x]) => Math.abs(x - f * (cols - 14));
    const pt = cards.reduce((best, p) => d(p) < d(best) ? p : best);
    G.set(...pt, String(i + 1));
    cards.splice(cards.indexOf(pt), 1);
  });
  return { rows: G.rows().map(row => row.slice(0, cols)), cannons: G.launches() };
}

function bonusRoom(spec, R, i) {
  const kinds = ['collect', 'stomp', 'reach'];
  const kind = kinds[(spec.seed + i) % 3];
  const rows = {
    collect: ['########################', '#......................#', '#..o.o.o..o.o..o.o.o...#', '#..=====........=====..#', '#......................#', '#.......o.o..o.o.......#', '#......=========.......#', '#..o...............o...#', '#.===.......p.......===#', '#......................#', '#..o.o.....m.....o.o...#', '#......................#', '#.S..o.o.o....o.o.o....#', '########################'],
    stomp: ['########################', '#......................#', '#......................#', '#...k..............k...#', '#......................#', '#..=====........=====..#', '#......................#', '#..........p...........#', '#.......========.......#', '#......................#', '#......................#', '#.S...y.....s....y.....#', '########################', '########################'],
    reach: ['########################', '#.........p............#', '#......=======.........#', '#......................#', '#..===..........===....#', '#......................#', '#.........====.........#', '#....m.................#', '#===..............====.#', '#......................#', '#........=====.........#', '#......................#', '#.S.......o.o.o.....m..#', '########################'],
  }[kind];
  return { bonusKind: kind, time: kind === 'reach' ? 12 : kind === 'stomp' ? 16 : 14, theme: 'bonus', music: 'bonus', rows };
}

function meta(spec) {
  return {
    id: spec.id, name: spec.name, theme: spec.theme, music: spec.music, blurb: spec.blurb || '', world: spec.world,
    rail: spec.kind === 'ride', railSpeed: spec.kind === 'ride' ? 3.2 + (spec.diff || 0) * 0.4 : undefined,
    order: spec.kind === 'climb' ? 'y' : undefined, boss: spec.boss, generated: true,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// cauldron ride: the overflowing cauldron slides along rolling ground on its own spill. Gaps to jump, piles that
// stop you cold, low beams you must NOT jump into, bells that open the gates further on, riders coming the other way.
function buildRide(spec) {
  const R = rng(spec.seed), pick = (a) => a[Math.floor(R() * a.length)];
  const route = ROUTES[spec.id].split(' '), d = spec.diff ?? 0.3;
  const G = new Grid(route.length * 56 + 40, 15);
  const indoor = spec.indoor;
  if (indoor) for (let x = 0; x < G.w; x++) { G.set(x, 0, '#'); G.set(x, 1, '#'); }
  let c = 0, s = 12;
  const flat = (n, roll = 0) => { for (let i = 0; i < n; i++) { if (roll && i && i % roll === 0 && i < n - 3) s = Math.max(10, Math.min(12, s + pick([-1, 1]))); G.ground(c, s); c++; } };
  flat(10); G.set(2, s - 1, 'S');
  for (const k of route) {
    if (k === '*') { flat(4); G.set(c - 2, s - 1, '*'); flat(7); continue; }
    if (isChain(k)) {
      flat(5);
      const { end, landing } = chasm(G, k, c, s);
      flat(2); c = end; s = landing; flat(11);
      continue;
    }
    switch (k) {
      case 'run': { const c0 = c; flat(10, 4); for (let i = 0; i < 4; i++) G.set(c0 + 2 + i * 2, s - 2, 'o'); break; }
      case 'gap': case 'gap2': {
        flat(4);
        const w = k === 'gap2' ? 5 + Math.floor(R() * 2) : 3 + Math.floor(R() * (2 + d));
        for (let i = 0; i < w; i += 1) G.set(c + i, s - 3 - Math.round(Math.sin((i / Math.max(1, w - 1)) * Math.PI) * 2), i % 2 ? '.' : 'o');
        c += w; s = Math.max(10, Math.min(12, s + pick([-1, 0, 1]))); flat(4);
        break;
      }
      case 'block': flat(6); G.set(c, s - 1, 'Z'); flat(8); break;
      case 'beam': flat(6); G.set(c + 1, s - 5, 'L'); flat(12, 0); break;
      case 'gate': {
        flat(5); G.set(c, s - 5, 'Q'); for (let i = 0; i < 3; i++) G.set(c + i * 2 - 2, s - 2, 'o');
        flat(12); G.set(c, s - 1, 'V'); flat(6);
        break;
      }
      case 'rider': flat(6); G.set(c + 8, s - 1, 'u'); flat(14); break;
      default: throw new Error('Unknown ride piece ' + k);
    }
  }
  flat(6); G.set(c, s - 1, 'G'); flat(16);
  return { ...meta(spec), ...finishCourse(G, c), movers: [], bonus: [], rooms: [] };
}

// The launch gantry alternates switchbacks on foot with two vertical firework rides.
function buildClimb(spec) {
  const G = new Grid(26, 76);
  for (let r = 0; r < G.h; r++) { G.set(0, r, '#'); G.set(25, r, '#'); }
  function shelf(c, r, w, item, tile = '=') {
    for (let x = c; x < c + w; x++) G.set(x, r, tile);
    if (item) G.set(c + (w >> 1), r - 1, item);
  }
  shelf(0, 75, 26, null, '#'); G.set(3, 74, 'S');
  shelf(5, 72, 5, 'o'); shelf(11, 69, 5, '1'); shelf(16, 66, 7);
  launchLine(G, [[20, 64], [14, 58], [20, 52]], [13, 47]);
  shelf(8, 49, 11, '*'); shelf(4, 46, 5, '2'); shelf(2, 43, 4, 'm');
  shelf(7, 40, 5, 'o'); shelf(3, 37, 6, 'o'); shelf(8, 34, 7, '3'); shelf(14, 31, 10);
  launchLine(G, [[20, 29], [12, 26], [5, 21], [14, 16]], [8, 12], { speed: 12 });
  shelf(3, 14, 10, '4'); shelf(12, 11, 5, 'o'); shelf(16, 8, 8, 'G');
  return { ...meta(spec), rows: G.rows(), cannons: G.launches(true), movers: [], bonus: [], rooms: [] };
}

function buildBoss(spec) {
  const G = new Grid(24, 14);
  for (let r = 0; r < G.h; r++) {
    G.set(0, r, '#'); G.set(23, r, '#');
  }
  for (let x = 0; x < G.w; x++) { G.set(x, 0, '#'); G.ground(x, 12); }
  G.set(9, 2, 'D'); G.set(14, 2, 'D');
  G.set(2, 11, 'S'); G.set(5, 11, 'c'); G.set(17, 11, 'X');

  // Climb either flank, then rebound off a ceiling launcher into the boss.
  // Keep the centre aisle clear for players who prefer throwing pots.
  const cross = ['goldgrip', 'cupid', 'sleigh'].includes(spec.boss);
  const moving = ['kaboom', 'egg', 'gobble'].includes(spec.boss);
  const move = moving ? { dx: spec.boss === 'egg' ? -4 : 4, period: spec.boss === 'gobble' ? 2 : 3 } : null;
  const targets = cross ? [[7, 3], [16, 3]] : [[spec.boss === 'egg' ? 14 : moving ? 9 : 11, 3]];
  for (const [c, r] of targets) {
    G.set(c, r, 'O');
    G.cannons.push({ c, r, dir: 90, track: true, speed: 12, auto: true, delay: 9, move, mount: moving ? 'magic' : 'chains' });
  }
  for (const side of [-1, 1]) {
    const c = side < 0 ? 3 : 20, r = 6;
    const aim = targets[cross && side < 0 ? 1 : 0];
    for (let i = -1; i <= 2; i++) G.set(c - side * i, r + 2, '=');
    G.set(c, r, 'O');
    G.cannons.push({ c, r, dir: side < 0 ? -20 : -160, aim, speed: cross ? 13 : 11, mount: 'magic', auto: true, delay: 5 });
  }
  return { ...meta(spec), blurb: 'Throw pots or jump into a glowing side cannon.',
    rows: G.rows(), cannons: G.launches(), movers: [], bonus: [], rooms: [], rolling: 0.4 };
}
