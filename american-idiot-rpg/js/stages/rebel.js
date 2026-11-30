// SHE'S A REBEL / PAINT BOMB: Whatsername on a rooftop at night, lobbing heart-shaped paint
// grenades at the city's billboards, ad trucks and one very smug blimp. The aim arc swings by
// itself; hold A to charge (the power bar rocks up and down), let go to throw. Cover a board in
// paint and it's rebranded. Police searchlights sweep the roof: hold B to duck behind the ledge.
import { W, H, P, rect, px, line, ellipse, ring, poly, canvas, bake, mix, rng, sky, stars, skyline, drawStrip, ditherRect } from '../gfx.js';
import { text, measure } from '../font.js';
import { topBar, hearts, Pops, Particles, beatLamp } from '../hud.js';
import { person, drawPerson, GRENADE } from '../sprites.js';

const GRAV = 260;
const V0 = 110, VK = 230;            // throw speed = V0 + VK * power
const HX = 46, HY = 100;             // her throwing hand
const FEET = 126, SX = 36;           // where she stands
const ROOF = 124;                    // top of the parapet in front of her
const LIGHT = { x: 228, y: 176 };    // the police searchlight
const HALF = 0.1;                    // beam half-angle
const HEAD = { x: 38, y: 106 };      // what the beam looks for
const NEED = 3;                      // boards to rebrand for a clear

// ----------------------------------------------------------------- ads
const ADS = [
  { icon: 'eye', bg: '#e8e0c8', fg: '#1a1a22', words: ['OBEY', 'NEWS'] },
  { icon: 'suit', bg: '#5ad2ff', fg: '#0a1248', words: ['BUY', 'MORE'] },
  { icon: 'house', bg: '#a6d84d', fg: '#1f4a2a', words: ['STAY', 'HOME'] },
  { icon: 'smile', bg: '#ffc44d', fg: '#7a0e18', words: ['BE', 'HAPPY'] },
  { icon: 'suit', bg: '#e8e8ec', fg: '#2c47c0', words: ['TRUST', 'US'] },
  { icon: 'tv', bg: '#ff8fb0', fg: '#16141f', words: ['WATCH', 'TV'] },
  { icon: 'can', bg: '#4fc8e0', fg: '#0a1248', words: ['DRINK', 'FIZZ'] },
  { icon: 'smile', bg: '#f6ecd2', fg: '#e3202e', words: ["DON'T", 'ASK'] },
];
const STAMPS = ['WAKE UP', 'THINK', 'NOPE', 'RIOT', 'LOVE', 'REBEL', 'NO!', 'WHY?'];

function icon(g, kind, x, y) {
  switch (kind) {
    case 'eye':
      ellipse(g, x + 8, y + 9, 8, 5, P.white); ellipse(g, x + 8, y + 9, 4, 4, '#2c47c0'); ellipse(g, x + 8, y + 9, 2, 2, P.ink); px(g, x + 7, y + 8, P.white);
      for (const k of [2, 5, 8, 11, 14]) line(g, x + k, y + 3, x + k + (k < 8 ? -1 : 1), y + 1, P.ink);
      break;
    case 'suit':
      poly(g, [[x + 1, y + 20], [x + 15, y + 20], [x + 13, y + 13], [x + 3, y + 13]], '#24242e');
      poly(g, [[x + 7, y + 13], [x + 9, y + 13], [x + 9, y + 19], [x + 8, y + 20], [x + 7, y + 19]], P.red);
      ellipse(g, x + 8, y + 7, 5, 6, '#efc29a'); px(g, x + 6, y + 3, '#ffe3c6'); px(g, x + 7, y + 3, '#ffe3c6');
      px(g, x + 6, y + 6, P.ink); px(g, x + 10, y + 6, P.ink);
      rect(g, x + 5, y + 9, 7, 2, P.white); rect(g, x + 5, y + 10, 7, 1, '#c8c4bc'); px(g, x + 4, y + 9, P.ink); px(g, x + 12, y + 9, P.ink);
      break;
    case 'house':
      poly(g, [[x, y + 9], [x + 16, y + 9], [x + 8, y + 1]], P.red);
      rect(g, x + 2, y + 9, 12, 10, P.white); rect(g, x + 7, y + 13, 3, 6, '#7a4a2c'); rect(g, x + 3, y + 11, 3, 3, '#5ad2ff'); rect(g, x + 11, y + 11, 2, 3, '#5ad2ff');
      break;
    case 'smile':
      ellipse(g, x + 8, y + 10, 8, 8, '#ffe14a'); ellipse(g, x + 8, y + 10, 7, 7, '#ffd21e');
      rect(g, x + 5, y + 7, 2, 3, P.ink); rect(g, x + 10, y + 7, 2, 3, P.ink);
      for (let i = 0; i < 9; i++) px(g, x + 4 + i, y + 13 + (i === 0 || i === 8 ? -1 : i === 1 || i === 7 ? 0 : 1), P.ink);
      break;
    case 'tv':
      line(g, x + 5, y + 1, x + 8, y + 5, P.ink); line(g, x + 12, y + 1, x + 9, y + 5, P.ink);
      rect(g, x, y + 5, 17, 14, '#5f5f6b'); rect(g, x + 2, y + 7, 13, 10, '#bdeaf4');
      rect(g, x + 5, y + 10, 2, 2, P.ink); rect(g, x + 10, y + 10, 2, 2, P.ink); rect(g, x + 6, y + 14, 5, 1, P.ink);
      break;
    case 'can':
      rect(g, x + 3, y + 2, 11, 17, P.red); rect(g, x + 3, y + 2, 11, 2, '#c8c4bc'); rect(g, x + 5, y + 5, 2, 12, '#ff6a5e');
      rect(g, x + 4, y + 9, 9, 4, P.white); rect(g, x + 6, y + 10, 5, 2, '#4fc8e0');
      break;
  }
}

function makeBoard(w, h, ad) {
  const [c, g] = canvas(w, h);
  rect(g, 0, 0, w, h, ad.bg);
  for (let y = 0; y < h; y += 3) rect(g, 0, y, w, 1, mix(ad.bg, '#000000', 0.05));
  icon(g, ad.icon, 2, Math.round((h - 20) / 2));
  const tx = 20 + (w - 20) / 2;
  const lines = ad.words, lh = 9, ty = Math.round(h / 2 - (lines.length * lh) / 2) + 1;
  lines.forEach((s, i) => text(g, s, tx, ty + i * lh, ad.fg, { align: 'center' }));
  const gw = Math.ceil(w / 4), gh = Math.ceil(h / 4);
  return { c, g, w, h, ad, cells: new Uint8Array(gw * gh), gw, gh, cov: 0, done: false, hits: 0 };
}

// A paint splat: a fat blob, satellites, drips. Pinks and reds with a white highlight.
function splat(g, x, y, r, R, big = false) {
  const col = [P.red, P.pink, '#ff3a6a', P.magenta][(R() * 4) | 0];
  ellipse(g, x, y, r, r * 0.85, col);
  for (let i = 0; i < 6; i++) { const a = R() * 6.283, d = r * (0.8 + R() * 0.6); ellipse(g, x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + R() * r * 0.35, 1 + R() * r * 0.3, col); }
  for (let i = 0; i < 2 + (big ? 2 : 0); i++) { const dx = (R() - 0.5) * r * 1.4, L = 3 + R() * 8; rect(g, x + dx, y, 1 + (R() < 0.4 ? 1 : 0), r * 0.6 + L, col); ellipse(g, x + dx + 0.5, y + r * 0.6 + L, 1.2, 1.4, col); }
  px(g, x - r * 0.35, y - r * 0.35, '#ffd0e0'); px(g, x - r * 0.35 + 1, y - r * 0.35, '#ffd0e0');
}

// ----------------------------------------------------------------- backdrop
const BG = () => bake('rebel:bg', W, H, g => {
  sky(g, 13, 130, [P.ink, '#0e0e24', P.navy, '#2c1e4a', '#4a2a4a']);
  stars(g, 0, { n: 60, seed: 8, y0: 14, y1: 90 });
  ellipse(g, 74, 32, 8, 8, '#f6ecd2'); ellipse(g, 77, 30, 7, 7, '#16143a');
  drawStrip(g, skyline(31, 70, '#1a1830', '#ffc44d', { tall: 1 }), 40, 74);
  drawStrip(g, skyline(32, 50, '#121022', '#ff8fb0', { spires: false }), 200, 104);
  // Building A (the tall one with the rooftop sign).
  const brick = (x0, y0, w, h, c1, c2, lit, seed) => {
    const r = rng(seed);
    rect(g, x0, y0, w, h, c1);
    for (let y = y0 + 2; y < y0 + h; y += 3) for (let x = x0 + ((y >> 1) % 2 ? 0 : 3); x < x0 + w; x += 6) rect(g, x, y, 1, 1, c2);
    for (let y = y0 + 6; y < y0 + h - 8; y += 12) for (let x = x0 + 4; x < x0 + w - 6; x += 10) {
      const on = r() < 0.45;
      rect(g, x, y, 6, 7, on ? lit : '#14121e'); if (on) { rect(g, x, y, 6, 1, mix(lit, P.white, 0.4)); rect(g, x + 3, y, 1, 7, mix(lit, '#000000', 0.3)); }
      rect(g, x - 1, y + 7, 8, 1, '#0a0a10');
    }
  };
  brick(138, 80, 80, 110, '#3a2230', '#2a1622', '#ffc44d', 4);
  rect(g, 136, 78, 84, 3, '#24141e');
  brick(186, 132, 70, 58, '#40283a', '#2e1a28', '#ffb04a', 5);
  rect(g, 184, 130, 74, 3, '#24141e');
  brick(84, 140, 56, 50, '#2e2a3a', '#22202c', '#bdeaf4', 6);
  rect(g, 82, 138, 60, 3, '#1a1822');
  // Sign posts on A's roof and the frame on B's face.
  rect(g, 158, 74, 2, 6, '#5f5f6b'); rect(g, 198, 74, 2, 6, '#5f5f6b');
  // Street.
  rect(g, 66, 186, W - 66, 6, '#6a6a74'); rect(g, 66, 186, W - 66, 1, '#9a98a0'); rect(g, 66, 192, W - 66, 2, '#3a3a44');
  rect(g, 66, 194, W - 66, 30, P.asph1);
  for (let x = 70; x < W; x += 20) rect(g, x, 210, 10, 1, '#8a8470');
  for (let i = 0; i < 40; i++) { const r = rng(90 + i); px(g, 66 + r() * 190, 196 + r() * 26, P.asph2); }
  // Her building: brick facade, a fire escape, the roof she stands on.
  rect(g, 0, 118, 68, H - 118, '#5a2e24');
  for (let y = 132; y < H; y += 3) for (let x = ((y >> 1) % 2 ? 0 : 3); x < 68; x += 6) px(g, x, y, '#3e1e18');
  for (let y = 142; y < H; y += 26) for (const x of [8, 28, 48]) { rect(g, x, y, 10, 14, '#14121e'); rect(g, x, y + 14, 10, 1, '#2b1710'); if ((x + y) % 3 === 0) { rect(g, x + 1, y + 1, 8, 12, '#ffb04a'); rect(g, x + 1, y + 1, 8, 2, '#ffd890'); } }
  for (let y = 156; y < H; y += 26) { rect(g, 4, y, 60, 1, '#1a1a22'); for (let x = 4; x < 64; x += 4) rect(g, x, y - 5, 1, 5, '#1a1a22'); }
  rect(g, 0, 117, 68, 1, '#2a1410');
});

// The parapet she hides behind (drawn in front of her).
const LEDGE = () => bake('rebel:ledge', 70, 14, g => {
  rect(g, 0, 2, 68, 12, '#6a3428');
  for (let y = 4; y < 14; y += 3) for (let x = ((y >> 1) % 2 ? 0 : 3); x < 68; x += 6) px(g, x, y, '#4a2018');
  rect(g, 0, 0, 70, 3, '#9a9aa4'); rect(g, 0, 0, 70, 1, '#c4c2c4'); rect(g, 0, 3, 68, 1, '#2a1410');
});

const BLIMP = () => bake('rebel:blimp', 82, 30, g => {
  ellipse(g, 41, 12, 38, 11, '#8a8a96'); ellipse(g, 41, 10, 36, 8, '#a8a8b4'); ellipse(g, 36, 7, 22, 4, '#c8c8d0');
  poly(g, [[74, 12], [81, 3], [81, 21]], '#6a6a74');
  rect(g, 34, 21, 12, 5, '#5f5f6b'); rect(g, 36, 22, 2, 2, '#ffc44d'); rect(g, 40, 22, 2, 2, '#ffc44d');
});

const TRUCK = (dir) => bake('rebel:truck' + dir, 72, 30, g => {
  // Faces left (cab on the left); mirrored for the other way.
  const cab = dir < 0 ? 0 : 56;
  rect(g, cab, 12, 16, 14, '#e3202e'); rect(g, cab + (dir < 0 ? 2 : 6), 14, 8, 6, '#bdeaf4'); rect(g, cab + (dir < 0 ? 0 : 14), 22, 2, 2, '#ffe9a0');
  rect(g, dir < 0 ? 15 : 3, 2, 54, 24, '#d8d8dc'); rect(g, dir < 0 ? 15 : 3, 25, 54, 1, '#6a6a74');
  for (const wx of [dir < 0 ? 8 : 62, dir < 0 ? 30 : 40, dir < 0 ? 58 : 12]) { ellipse(g, wx, 26, 4, 4, '#14141a'); ellipse(g, wx, 26, 2, 2, '#6a6a74'); }
});

const COPCAR = () => bake('rebel:cop', 36, 18, g => {
  rect(g, 2, 8, 32, 7, '#f0f0f4'); rect(g, 8, 3, 18, 6, '#16141f'); rect(g, 10, 4, 6, 4, '#4a6ae0'); rect(g, 18, 4, 6, 4, '#4a6ae0');
  rect(g, 2, 10, 32, 2, '#1b2858'); text(g, 'POLICE', 18, 12, '#1b2858', { align: 'center' });
  for (const wx of [8, 28]) { ellipse(g, wx, 15, 3, 3, '#14141a'); px(g, wx, 15, '#6a6a74'); }
});

// ----------------------------------------------------------------- the stage
export default {
  id: 'rebel', track: 8, name: "She's a Rebel", title: 'Paint Bomb',
  blurb: 'Whatsername takes the roof. Every billboard in the city is telling someone what to want. She has a bag of heart-shaped paint grenades and opinions.',
  how: ['HOLD Ⓐ CHARGE', 'LET GO TO THROW', 'HOLD Ⓑ DUCK', 'PAINT 3 BOARDS'],
  par: [2000, 5000, 9000, 14000], exp: 150, restartSong: true,
  music: {
    title: 'Paint Bomb', bpm: 180, key: 'A', mode: 'major',
    ins: { lead: 'sqLead', lead2: 'voxBlip', bass: 'bassP' }, oct: { lead: 4, lead2: 5, bass: 2, gtr: 2 }, vol: { lead2: 0.9, lead: 0.95 },
    parts: {
      in: { chords: '1 5', gtr: 'X-------m.m.m.m.', bass: 'R.......R.R.R.R.', drums: { B: 'x.......x.......', S: '....x.......xxxx', y: 'x...............' } },
      A: {
        chords: '1 4 1 5 | 1 4 5 5', bars: 8, gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.',
        drums: { B: 'x.......x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: '....x.......x...' },
        lead: "5 . 5 . 6 . 5 . 3 - - - . . . . | 4 . 4 . 3 . 2 . 1 - - - . . . . | 5 . 5 . 6 . 1' . 7 - 6 - 5 - - - | 4 - 3 - 2 - 3 - 2 - - - . . . . | 5 . 5 . 6 . 5 . 3 - - - 5 - 6 - | 1' - - - 7 - 6 - 4 - - - . . . . | 5 . 5 . 4 . 3 . 2 - - - 3 - 4 - | 5 - - - - - - - . . . . . . . .",
      },
      B: {
        chords: '4 5 1 6 | 4 5 1 1', bars: 8, gtr: 'X.x.x.x.X.x.x.x.', bass: 'R.R.R.R.R.R.R.R.',
        drums: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', c: '....x.......x...', y: 'x...............' },
        lead: "1' - - - 7 - 6 - 5 - - - 3 - 5 - | 6 - - - 5 - 4 - 3 - - - . . . . | 1' - - - 7 - 6 - 5 - - - 3 - 5 - | 6 - - - 7 - 1' - 2' - - - . . . . | 1' - - - 7 - 6 - 5 - - - 3 - 5 - | 6 - - - 5 - 4 - 3 - - - 2 - 3 - | 1 - - - - - - - 3 - - - 5 - - - | 1' - - - - - - - . . . . . . . .",
        lead2: '. . . . . . . . . . . . 5 . 5 . | . . . . . . . . . . . . . . . .',
      },
      C: {
        chords: '1 1 4 5', gtr: 'm.m.m.m.m.m.m.m.', bass: 'R.R.R.R.R.R.R.R.',
        drums: { B: 'x.......x.......', c: 'x..x..x.x..x..x.', h: '..x...x...x...x.' },
        lead2: '5 . . . 5 . . . . . . . 5 . 5 .',
      },
      end: { chords: '1 1', gtr: 'X---------------', bass: 'R---------------', drums: { B: 'x...............', S: 'x...............', y: 'x...............' } },
    },
    order: ['in', 'A', 'B', 'A', 'C', 'B', 'A', 'B', 'end'], loop: 0,
  },

  make(ctx) {
    const song = ctx.song, R = ctx.rng;
    const total = song.steps / 4;
    const secs = song.marks.map(m => ({ name: m.name, b0: m.step / 4, b1: (m.step + m.len) / 4 }));
    const secAt = b => secs.find(s => b >= s.b0 && b < s.b1) || secs[secs.length - 1];
    const secIndex = b => secs.indexOf(secAt(b));
    const her = person('whatsername');
    const [paint, pg] = canvas(W, H);         // misses land on the city itself
    const pops = Pops(), parts = Particles();
    let adI = (R() * ADS.length) | 0, stampI = (R() * STAMPS.length) | 0;
    const nextAd = () => ADS[(adI++) % ADS.length];
    // Two billboard slots on the buildings; trucks; the blimp.
    const slots = [
      { x: 146, y: 44, w: 58, h: 30, b: makeBoard(58, 30, nextAd()), st: 'in', t: 0, kind: 'board' },
      { x: 196, y: 140, w: 52, h: 28, b: makeBoard(52, 28, nextAd()), st: 'in', t: -0.4, kind: 'board' },
    ];
    const trucks = [];
    let truckT = 4, blimp = null, blimpDone = false;

    let t = 0, hp = 3, score = 0, combo = 0, bestCombo = 0, throws = 0, hits = 0, rebranded = 0;
    let charging = false, power = 0, pdir = 1, cool = 0, ducked = false, hurtT = 0, throwT = 0, inv = 0;
    let beamA = -1.6, beamOn = false, beamMode = 'sky', beamT = 0, beamGo = -1.9, beamPhase = 0, warnT = 0, expo = 0;
    const nades = [];
    let botTarget = null;

    const aim = b => (40 + 30 * Math.sin(b * Math.PI / 4)) * Math.PI / 180;    // one swing every 8 beats
    const speedOf = p => V0 + VK * p;
    // Everything she can hit right now, with its screen rect.
    function targets() {
      const out = [];
      for (const s of slots) if (s.st === 'live') out.push({ x: s.x, y: s.y, w: s.w, h: s.h, b: s.b, src: s, vx: 0 });
      for (const tr of trucks) if (!tr.b.done && tr.x + (tr.dir < 0 ? 15 : 3) > 64) out.push({ x: tr.x + (tr.dir < 0 ? 15 : 3), y: tr.y + 2, w: 54, h: 24, b: tr.b, src: tr, vx: tr.vx });
      if (blimp && !blimp.b.done) out.push({ x: blimp.x + 10, y: blimp.y + 5, w: 60, h: 14, b: blimp.b, src: blimp, vx: blimp.vx });
      return out;
    }
    function hitBoard(tg, x, y) {
      const b = tg.b, lx = x - tg.x, ly = y - tg.y;
      const r = 8 + R() * 3;
      b.g.globalCompositeOperation = 'source-atop';
      splat(b.g, lx, ly, r, R);
      b.g.globalCompositeOperation = 'source-over';
      let n = 0;
      for (let j = 0; j < b.gh; j++) for (let i = 0; i < b.gw; i++) {
        const cx = i * 4 + 2, cy = j * 4 + 2;
        if ((cx - lx) ** 2 + (cy - ly) ** 2 < (r * 1.3) ** 2) b.cells[j * b.gw + i] = 1;
        n += b.cells[j * b.gw + i];
      }
      b.cov = n / b.cells.length; b.hits++;
      hits++; combo++; bestCombo = Math.max(bestCombo, combo);
      const pts = 40 * (1 + Math.floor(combo / 3));
      score += pts;
      pops.add('+' + pts, x, y - 6, combo >= 6 ? P.amber : P.cream, 0.6);
      parts.burst(x, y, 10, [P.red, P.pink, '#ff3a6a', P.white], 70, 0.5, 200);
      ctx.sfx('hit', 0.8);
      if (b.cov >= 0.6 && !b.done) {
        b.done = true; rebranded++;
        const word = STAMPS[(stampI++) % STAMPS.length];
        b.g.globalCompositeOperation = 'source-over';
        text(b.g, word, b.w / 2, b.h / 2 - 3, P.white, { align: 'center', outline: P.ink });
        const bonus = tg.src === blimp ? 1200 : tg.src.kind === 'board' ? 400 : 600;
        score += bonus;
        pops.add('REBRANDED! +' + bonus, Math.min(W - 50, Math.max(50, tg.x + tg.w / 2)), tg.y - 4, P.amber, 1.2);
        parts.burst(tg.x + tg.w / 2, tg.y + tg.h / 2, 26, [P.red, P.pink, P.amber, P.white], 110, 0.9, 140);
        ctx.sfx('chord', 1.5); ctx.sfx('crowd', 0.7); ctx.flash(0.25);
        if (tg.src.kind === 'board') { tg.src.st = 'done'; tg.src.t = 0; }
        else if (tg.src === blimp) { blimp.vx *= 2.5; }
        else { tg.src.vx *= 3; ctx.sfx('buzz'); }
      }
    }
    function miss(x, y, ground) {
      combo = 0;
      splat(pg, x, ground ? Math.min(y, 214) : y, 4 + R() * 3, R);
      ctx.sfx('miss', 0.6);
    }

    const st = {
      result: null,
      update(dt) {
        if (st.result) return;
        t += dt;
        const b = ctx.beat(), sec = secAt(b), si = secIndex(b), prog = Math.min(1, b / total);
        const I = ctx.I;
        // ---- searchlight schedule: off for the first verse, the break and the end
        const wantBeam = sec.name === 'B' || (sec.name === 'A' && si > 1);
        if (wantBeam && !beamOn) { beamOn = true; beamMode = 'sky'; beamT = 1.5; ctx.sfx('alarm', 0.4); pops.add('COPS!', 228, 170, P.cyan, 1); }
        if (!wantBeam && beamOn) { beamOn = false; }
        // The beam idles over the sky, then makes a search pass across the roof and back,
        // slowing down as it nears her.
        const herA = Math.atan2(HEAD.y - LIGHT.y, HEAD.x - LIGHT.x);
        let dA = Math.abs(beamA - herA);
        if (!beamOn) beamGo = -1.6;
        else if (beamMode === 'sky') {
          beamPhase += dt * 1.3; beamGo = -1.85 + 0.25 * Math.sin(beamPhase);
          beamT -= dt;
          if (beamT <= 0) { beamMode = 'out'; beamGo = -3.02; }
        } else if (beamMode === 'out' && Math.abs(beamA - beamGo) < 0.02) { beamMode = 'back'; beamGo = -1.85; }
        else if (beamMode === 'back' && Math.abs(beamA - beamGo) < 0.02) { beamMode = 'sky'; beamT = Math.max(1.2, 3.6 - 2.2 * prog) + R() * 1.5; }
        const w = (beamMode === 'sky' ? 1.2 : 0.55 + 0.4 * prog) * (beamMode === 'sky' ? 1 : 0.45 + 0.55 * Math.min(1, dA / 0.45));
        beamA += Math.max(-w * dt, Math.min(w * dt, beamGo - beamA));
        dA = Math.abs(beamA - herA);
        const lit = beamOn && dA < HALF + 0.02;
        warnT = beamOn && dA < 0.5 && dA >= HALF ? warnT + dt : 0;
        // ---- duck / charge / throw
        ducked = I.down('b');
        if (ducked) { charging = false; }
        cool -= dt; inv -= dt; hurtT -= dt; throwT -= dt;
        if (!ducked && cool <= 0 && nades.length < 2) {
          if (I.down('a')) {
            if (!charging) { charging = true; power = 0; pdir = 1; ctx.sfx('tick', 0.5); }
            power += pdir * dt / 0.8;
            if (power >= 1) { power = 1; pdir = -1; } else if (power <= 0) { power = 0; pdir = 1; }
          } else if (charging) {
            charging = false;
            const th = aim(b), v = speedOf(power);
            nades.push({ x: HX, y: HY, vx: v * Math.cos(th), vy: -v * Math.sin(th), t: 0 });
            throws++; cool = 0.22; throwT = 0.18;
            ctx.sfx('whoosh', 0.7);
          }
        } else if (!I.down('a')) charging = false;
        expo = lit && !ducked && inv <= 0 ? expo + dt : Math.max(0, expo - dt * 2);
        if (expo >= 0.3) {
          expo = 0; hp--; inv = 2.2; hurtT = 0.5; combo = 0; charging = false;
          ctx.sfx('hurt'); ctx.shake(4); ctx.flash(0.5);
          pops.add('SPOTTED!', 40, 86, P.cyan, 1);
        }
        // ---- grenades
        for (const n of nades) {
          n.t += dt; n.x += n.vx * dt; n.y += n.vy * dt; n.vy += GRAV * dt;
          if (n.dead) continue;
          // A sign faces us, so a grenade lands halfway along the stretch of its arc that crosses
          // the sign, not on the edge it first touches.
          if (n.tg) {
            if (n.t >= n.impactT) {
              const tg = targets().find(t2 => t2.b === n.tg);
              if (tg && n.x >= tg.x - 2 && n.x < tg.x + tg.w + 2 && n.y >= tg.y - 2 && n.y < tg.y + tg.h + 2) { hitBoard(tg, Math.max(tg.x + 1, Math.min(tg.x + tg.w - 2, n.x)), Math.max(tg.y + 1, Math.min(tg.y + tg.h - 2, n.y))); n.dead = true; continue; }
              n.tg = null;
            } else continue;
          }
          for (const tg of targets()) if (n.x >= tg.x && n.x < tg.x + tg.w && n.y >= tg.y && n.y < tg.y + tg.h) {
            let x = n.x, y = n.y, vx = n.vx, vy = n.vy, rx = tg.x, s2 = 0;
            const h2 = 1 / 240;
            while (s2 < 0.6 && x >= rx && x < rx + tg.w && y >= tg.y && y < tg.y + tg.h) { x += vx * h2; y += vy * h2; vy += GRAV * h2; rx += tg.vx * h2; s2 += h2; }
            n.tg = tg.b; n.impactT = n.t + s2 / 2;
            break;
          }
          if (n.tg) continue;
          // Misses fly on (the buildings are far behind the signs) and come down in the street.
          if (n.y >= 198 && n.x > 66) { miss(n.x, n.y, true); n.dead = true; continue; }
          if (n.x > W + 8 || n.x < -8 || n.y > H + 8) { combo = 0; n.dead = true; }
        }
        for (let i = nades.length - 1; i >= 0; i--) if (nades[i].dead) nades.splice(i, 1);
        // ---- billboard slots: slide in, live, rebranded, slide out, empty
        for (const s of slots) {
          s.t += dt;
          if (s.st === 'in' && s.t > 0.6) { s.st = 'live'; s.t = 0; }
          else if (s.st === 'done' && s.t > 1.6) { s.st = 'out'; s.t = 0; ctx.sfx('door', 0.6); }
          else if (s.st === 'out' && s.t > 0.6) { s.st = 'empty'; s.t = 0; }
          else if (s.st === 'empty' && s.t > 0.7) { s.b = makeBoard(s.w, s.h, nextAd()); s.st = 'in'; s.t = 0; }
        }
        // ---- trucks roll through on the street
        truckT -= dt;
        const maxTrucks = prog > 0.45 ? 2 : 1;
        if (truckT <= 0 && trucks.length < maxTrucks && b > 6) {
          let dir = R() < 0.5 ? -1 : 1;
          if (trucks.some(tr => tr.dir === dir)) dir = -dir;
          trucks.push({ dir, y: dir < 0 ? 176 : 184, x: dir < 0 ? W + 4 : 60 - 72, vx: dir * (26 + R() * 18 + prog * 16), b: makeBoard(54, 24, nextAd()) });
          truckT = 3 + R() * 3;
        }
        for (const tr of trucks) tr.x += tr.vx * dt;
        for (let i = trucks.length - 1; i >= 0; i--) { const tr = trucks[i]; if (tr.x < -80 || tr.x > W + 10) trucks.splice(i, 1); }
        // ---- the blimp floats over during the break
        if (!blimp && !blimpDone && sec.name === 'C') blimp = { x: W + 4, y: 16, vx: -22, b: makeBoard(60, 14, { icon: '', bg: '#f6ecd2', fg: '#e3202e', words: [] }) };
        if (blimp) {
          if (!blimp.inked) { blimp.inked = true; rect(blimp.b.g, 0, 0, 60, 14, '#f6ecd2'); text(blimp.b.g, 'CONSUME!', 30, 4, '#e3202e', { align: 'center' }); }
          blimp.x += blimp.vx * dt; blimp.y = 16 + Math.sin(t * 0.8) * 2;
          if (blimp.x < -90) { blimp = null; blimpDone = true; }
        }
        pops.update(dt); parts.update(dt);
        // ---- the end
        if (hp <= 0) {
          st.result = { win: false, score, lines: ['THE COPS GOT A GOOD LOOK.', `BOARDS REBRANDED ${rebranded}`, `THROWS ${throws}  HITS ${hits}`] };
          return;
        }
        if (b >= total - 0.5) {
          const acc = throws ? hits / throws : 0;
          const win = rebranded >= NEED;
          if (win) score += Math.round(acc * 1500) + hp * 400;
          st.result = {
            win, score,
            lines: win ? [`BOARDS REBRANDED ${rebranded}`, `THROWS ${throws}  HITS ${hits} (${Math.round(acc * 100)}%)`, `BEST COMBO ${bestCombo}`, `HEARTS LEFT ${hp}`]
              : ['NOT ENOUGH PAINT ON THE CITY.', `BOARDS REBRANDED ${rebranded}/${NEED}`, `THROWS ${throws}  HITS ${hits}`],
          };
        }
      },
      endUpdate(dt) { pops.update(dt); parts.update(dt); for (const tr of trucks) tr.x += tr.vx * dt; },
      draw(g) {
        const b = ctx.beat(), sec = secAt(b);
        g.drawImage(BG(), 0, 0);
        g.drawImage(paint, 0, 0);
        // Blimp and its banner.
        if (blimp) {
          g.drawImage(BLIMP(), Math.round(blimp.x), Math.round(blimp.y));
          g.drawImage(blimp.b.c, Math.round(blimp.x + 10), Math.round(blimp.y + 5));
          rect(g, blimp.x + 10, blimp.y + 4, 60, 1, '#6a6a74'); rect(g, blimp.x + 10, blimp.y + 19, 60, 1, '#6a6a74');
        }
        // Billboard slots: a metal frame, the ad rolls in and out of it.
        for (const s of slots) {
          rect(g, s.x - 2, s.y - 2, s.w + 4, s.h + 4, '#24242e'); rect(g, s.x - 2, s.y - 2, s.w + 4, 1, '#6a6a74');
          rect(g, s.x, s.y, s.w, s.h, '#16141f');
          let off = 0;
          if (s.st === 'in') off = (1 - Math.min(1, s.t / 0.6)) * s.h;
          else if (s.st === 'out') off = Math.min(1, s.t / 0.6) * s.h;
          if (s.st !== 'empty') { g.save(); g.beginPath(); g.rect(s.x, s.y, s.w, s.h); g.clip(); g.drawImage(s.b.c, s.x, Math.round(s.y + off)); g.restore(); }
          // Lamps over the board.
          for (const lx of [s.x + 8, s.x + s.w - 10]) { rect(g, lx, s.y - 5, 3, 2, '#3a3a44'); g.globalAlpha = 0.12; poly(g, [[lx, s.y - 3], [lx + 3, s.y - 3], [lx + 10, s.y + s.h], [lx - 7, s.y + s.h]], '#ffe9a0'); g.globalAlpha = 1; }
          if (s.st === 'live' && s.b.cov > 0) { rect(g, s.x, s.y + s.h + 3, s.w, 2, P.ink); rect(g, s.x, s.y + s.h + 3, Math.round(s.w * Math.min(1, s.b.cov / 0.6)), 2, P.pink); }
        }
        // The searchlight.
        if (beamOn || Math.abs(beamA + 1.6) > 0.05) {
          const L = 330, a0 = beamA - HALF, a1 = beamA + HALF;
          g.globalAlpha = 0.16;
          poly(g, [[LIGHT.x, LIGHT.y], [LIGHT.x + Math.cos(a0) * L, LIGHT.y + Math.sin(a0) * L], [LIGHT.x + Math.cos(a1) * L, LIGHT.y + Math.sin(a1) * L]], '#fff6c0');
          g.globalAlpha = 0.14;
          poly(g, [[LIGHT.x, LIGHT.y], [LIGHT.x + Math.cos(beamA - HALF * 0.4) * L, LIGHT.y + Math.sin(beamA - HALF * 0.4) * L], [LIGHT.x + Math.cos(beamA + HALF * 0.4) * L, LIGHT.y + Math.sin(beamA + HALF * 0.4) * L]], '#ffffff');
          g.globalAlpha = 1;
        }
        // Police car, light bar flashing on the beat.
        g.drawImage(COPCAR(), LIGHT.x - 18, LIGHT.y - 2);
        const on = Math.floor(b * 2) % 2;
        rect(g, LIGHT.x - 6, LIGHT.y - 4, 5, 2, on ? P.red : '#4a0a10'); rect(g, LIGHT.x + 1, LIGHT.y - 4, 5, 2, on ? '#2a3a8a' : '#5ad2ff');
        if (beamOn) { ellipse(g, LIGHT.x, LIGHT.y - 5, 2, 2, '#fff6c0'); }
        // Trucks (they pass behind her building on the left).
        g.save(); g.beginPath(); g.rect(68, 0, W - 68, H); g.clip();
        for (const tr of [...trucks].sort((p, q) => p.y - q.y)) {
          const x = Math.round(tr.x), y = tr.y;
          g.drawImage(TRUCK(tr.dir), x, y);
          g.drawImage(tr.b.c, x + (tr.dir < 0 ? 15 : 3), y + 2);
          if (!tr.b.done && tr.b.cov > 0) { rect(g, x + (tr.dir < 0 ? 15 : 3), y - 2, 54, 2, P.ink); rect(g, x + (tr.dir < 0 ? 15 : 3), y - 2, Math.round(54 * Math.min(1, tr.b.cov / 0.6)), 2, P.pink); }
        }
        g.restore();
        // Whatsername behind the parapet.
        const x = SX, dy = ducked ? 11 : 0;
        const flash = inv > 0 && (t * 16 | 0) % 2 ? P.white : null;
        if (ducked) drawPerson(g, her, x, FEET + dy, 'right', 0, { pose: 'sit', shadow: false, flash });
        else if (hurtT > 0) drawPerson(g, her, x, FEET, 'down', 0, { pose: 'hurt', shadow: false, flash });
        else drawPerson(g, her, x, FEET, 'right', throwT > 0 ? 1 : 0, { shadow: false, flash });
        if (charging && !ducked) { const k = power; g.drawImage(GRENADE, Math.round(HX - 8 - k * 4), Math.round(HY - 8 - k * 2)); }
        g.drawImage(LEDGE(), 0, ROOF - 2);
        // Danger: the beam is coming.
        if ((warnT > 0 || expo > 0) && !ducked && (t * 8 | 0) % 2) text(g, '!', x, 84, expo > 0 ? P.red : P.cyan, { scale: 2, shadow: P.ink, align: 'center' });
        // Grenades in flight.
        for (const n of nades) g.drawImage(GRENADE, Math.round(n.x - 6), Math.round(n.y - 6));
        parts.draw(g);
        // The aim arc: a dotted path that swings on its own.
        if (!ducked) {
          const th = aim(b), v = speedOf(charging ? power : 0.5);
          const march = (t * 3) % 1;
          for (let i = 0; i < 9; i++) {
            const tt = (i + march + 0.6) * 0.06, ax = Math.round(HX + v * Math.cos(th) * tt), ay = Math.round(HY - v * Math.sin(th) * tt + 0.5 * GRAV * tt * tt);
            g.globalAlpha = (charging ? 1 : 0.6) * Math.min(1, (9.5 - i - march) / 4);
            rect(g, ax - 2, ay - 2, 5, 5, P.ink);
            rect(g, ax - 1, ay - 1, 3, 3, charging ? P.white : P.pink);
            if (charging) px(g, ax, ay, P.red);
            g.globalAlpha = 1;
          }
        }
        // Power meter beside her.
        if (charging) {
          rect(g, 10, 74, 6, 34, P.ink); rect(g, 11, 75, 4, 32, '#2a1622');
          const hgt = Math.round(32 * power);
          rect(g, 11, 107 - hgt, 4, hgt, mix(P.pink, P.red, power)); rect(g, 11, 107 - hgt, 4, 1, P.white);
        }
        pops.draw(g);
        // HUD.
        topBar(g, 'PAINT BOMB', String(score).padStart(6, '0'), rebranded >= NEED ? `BOARDS ${rebranded} ★` : `BOARDS ${rebranded}/${NEED}`);
        hearts(g, hp, 3, 4, 16);
        beatLamp(g, 246, 22, b, P.pink);
        if (combo >= 2) text(g, `COMBO ${combo}`, 4, 30, combo >= 6 ? P.amber : P.cream, { shadow: P.ink });
        if (t < 3 && !st.result) {
          g.globalAlpha = Math.min(1, (3 - t) * 2);
          rect(g, 40, 196, 176, 24, P.ink); rect(g, 40, 196, 176, 1, P.pink);
          text(g, 'HOLD Ⓐ, LET GO TO THROW', W / 2, 200, P.white, { align: 'center' });
          text(g, 'HOLD Ⓑ WHEN THE LIGHT COMES', W / 2, 210, P.cyan, { align: 'center' });
          g.globalAlpha = 1;
        }
        if (sec.name === 'C' && b - secAt(b).b0 < 4) text(g, 'BLIMP INCOMING!', W / 2, 60, P.amber, { align: 'center', shadow: P.ink });
      },
      // Test bot: duck when the beam is near, otherwise charge and release when the power
      // matches what the current arc needs to reach the chosen target.
      auto() {
        const b = ctx.beat();
        const herA = Math.atan2(HEAD.y - LIGHT.y, HEAD.x - LIGHT.x);
        if (beamOn && Math.abs(beamA - herA) < 0.3) return ['b'];
        const tgs = targets().filter(tg => !tg.b.done);
        if (!tgs.length) { botTarget = null; return []; }
        if (!botTarget || !tgs.find(tg => tg.b === botTarget)) {
          tgs.sort((p, q) => (q.b.cov - p.b.cov) || (Math.abs(p.vx) - Math.abs(q.vx)));
          botTarget = tgs[0].b;
        }
        const tg = tgs.find(t2 => t2.b === botTarget);
        const th = aim(b);
        // Aim at a spot the board hasn't got paint on yet.
        let ax = tg.x + tg.w / 2, ay = tg.y + tg.h / 2;
        const bd = tg.b;
        for (let j = 0, best = -1; j < bd.gh; j++) for (let i = 0; i < bd.gw; i++) if (!bd.cells[j * bd.gw + i]) {
          const sc = -Math.abs(i - bd.gw / 2) - Math.abs(j - bd.gh / 2) * 1.5;
          if (best === -1 || sc > best) { best = sc; ax = tg.x + i * 4 + 2; ay = tg.y + j * 4 + 2; }
        }
        let need = null;
        for (let k = 0; k < 2; k++) {
          const tf = need == null ? 0.7 : (ax - HX) / (speedOf(need) * Math.cos(th));
          const px2 = ax + tg.vx * tf, dx = px2 - HX, dy = ay - HY, den = 2 * Math.cos(th) ** 2 * (dy + dx * Math.tan(th));
          if (den <= 0) { need = null; break; }
          const v = Math.sqrt(GRAV * dx * dx / den);
          need = (v - V0) / VK;
        }
        if (need == null || need < 0.03 || need > 0.97) return charging ? ['a'] : [];
        if (!charging) return cool <= 0 && nades.length < 2 ? ['a'] : [];
        return Math.abs(power - need) < 0.02 ? [] : ['a'];
      },
    };
    return st;
  },
};
