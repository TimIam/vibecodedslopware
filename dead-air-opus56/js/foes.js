// Everything that fights you, and how it looks. draw(g, x, y, t, f) paints with the feet at (x, y);
// f is the live foe (f.phase, f.hurt). Groups are what a field encounter or a boss script starts.
import { P, rect, px, line, ellipse, ring, poly, ball, mix, RAMP } from './gfx.js';
import { text } from './font.js';

const eye = (g, x, y, r = 2) => { ellipse(g, x, y, r + 1, r + 1, P.ink); ellipse(g, x, y, r, r, P.white); rect(g, x, y, 1, 1, P.ink); };
const HAM = ['#4a1420', '#8a2c3a', '#c85a5e', '#eb9088', '#ffd0c0'];
const EGG = ['#6a4418', '#a87428', '#dca848', '#f8d888', '#fff6d8'];
const ICE = ['#1a2c5a', '#3a62a0', '#70a8d8', '#b8e0f0', '#ffffff'];

export const FOES = {
  bunny: { name: 'DUST BUNNY', hp: 26, atk: 8, exp: 9, cash: 5, moves: [['SNEEZE', 1], ['CLING', 0.8]], h: 26,
    draw(g, x, y, t) { const b = Math.round(Math.abs(Math.sin(t * 4)) * 3); ellipse(g, x - 5, y - 24 - b, 3, 8, P.s1); ellipse(g, x + 5, y - 25 - b, 3, 8, P.s1); ball(g, x, y - 11 - b, 14, 11, [P.s0, P.s1, P.s2, P.s3, P.s4]); for (let i = 0; i < 12; i++) { const a = i * 0.52; px(g, x + Math.cos(a) * 15, y - 11 - b + Math.sin(a) * 12, P.s3); } eye(g, x - 4, y - 13 - b); eye(g, x + 5, y - 13 - b); } },
  cable: { name: 'LOOSE CABLE', hp: 32, atk: 10, exp: 11, cash: 7, moves: [['SHORT OUT', 1.1], ['TRIP HAZARD', 0.9]], h: 40,
    draw(g, x, y, t) { let ox = x - 14, oy = y - 2; for (let i = 0; i <= 22; i++) { const k = i / 22, nx = x - 14 + Math.sin(k * 7 + t * 3) * 9 + k * 16, ny = y - 2 - k * 34; ellipse(g, nx, ny, 3, 3, P.ink); ellipse(g, nx - 1, ny, 2, 2, i % 4 ? '#3a3a48' : P.orange); ox = nx; oy = ny; } rect(g, ox - 5, oy - 8, 11, 8, P.ink); rect(g, ox - 4, oy - 7, 9, 6, P.gold2); rect(g, ox - 3, oy - 12, 2, 5, P.s4); rect(g, ox + 2, oy - 12, 2, 5, P.s4); if ((t * 6 | 0) % 3 === 0) { line(g, ox - 2, oy - 13, ox + 1, oy - 17, P.white); line(g, ox + 1, oy - 17, ox + 3, oy - 13, P.cyan); } } },
  ham: { name: 'PINK HAM', hp: 48, atk: 13, exp: 16, cash: 9, moves: [['GLAZE', 1], ['PINK IN THE MIDDLE', 1.2]], h: 34,
    draw(g, x, y, t) { const b = Math.sin(t * 3); ball(g, x, y - 14 + b, 18, 14, HAM); rect(g, x + 15, y - 25 + b, 10, 4, P.cream); ellipse(g, x + 25, y - 26 + b, 3, 3, P.white); ellipse(g, x + 25, y - 21 + b, 3, 3, P.white); for (let i = -1; i < 2; i++) line(g, x - 8 + i * 7, y - 24 + b, x + i * 7, y - 5 + b, HAM[1]); eye(g, x - 8, y - 16 + b); eye(g, x + 1, y - 16 + b); rect(g, x - 7, y - 9 + b, 8, 1, P.ink); } },
  souffle: { name: 'SHY SOUFFLE', hp: 40, atk: 11, exp: 15, cash: 8, moves: [['COLLAPSE', 1.3], ['HOT AIR', 0.8]], h: 36,
    draw(g, x, y, t) { const p = Math.round(Math.sin(t * 5) * 2); ball(g, x, y - 20 - p, 17, 12 + p, EGG); rect(g, x - 15, y - 18, 30, 18, P.ink); rect(g, x - 14, y - 17, 28, 16, P.cream); for (let i = -12; i < 14; i += 4) rect(g, x + i, y - 17, 1, 16, P.s3); eye(g, x - 5, y - 23 - p, 1); eye(g, x + 5, y - 23 - p, 1); ellipse(g, x, y - 18 - p, 2, 2, P.brown1); } },
  gust: { name: 'STRAY GUST', hp: 46, atk: 14, exp: 18, cash: 9, moves: [['HAT THEFT', 1], ['BLUSTER', 1.1]], h: 40,
    draw(g, x, y, t) { for (let i = 0; i < 9; i++) { const w = 4 + i * 2, o = Math.sin(t * 6 + i) * 3; ellipse(g, x + o, y - 3 - i * 4, w, 2, i % 2 ? ICE[2] : ICE[3]); rect(g, x + o - w + 2, y - 3 - i * 4, 4, 1, P.white); } eye(g, x - 5, y - 27); eye(g, x + 5, y - 27); } },
  hail: { name: 'HAILSTONE', hp: 54, atk: 13, exp: 19, cash: 10, moves: [['BONK', 1], ['DENT THE CAR', 1.2]], h: 30,
    draw(g, x, y, t) { const b = Math.round(Math.abs(Math.sin(t * 5)) * 5); ball(g, x, y - 14 - b, 14, 14, ICE); line(g, x - 9, y - 22 - b, x - 2, y - 19 - b, P.ink); line(g, x + 2, y - 19 - b, x + 9, y - 22 - b, P.ink); eye(g, x - 5, y - 15 - b); eye(g, x + 5, y - 15 - b); rect(g, x - 4, y - 7 - b, 9, 2, P.ink); } },
  coupon: { name: 'EXPIRED COUPON', hp: 44, atk: 14, exp: 19, cash: 14, moves: [['PAPER CUT', 1.2], ['FINE PRINT', 0.9]], h: 40,
    draw(g, x, y, t) { const s = Math.round(Math.sin(t * 3) * 3); poly(g, [[x - 20, y - 32 + s], [x + 18, y - 36 - s], [x + 20, y - 8 - s], [x - 18, y - 4 + s]], P.ink); poly(g, [[x - 18, y - 30 + s], [x + 16, y - 34 - s], [x + 18, y - 10 - s], [x - 16, y - 6 + s]], '#f0d060'); text(g, '50%', x, y - 18, P.red, { align: 'center' }); eye(g, x - 7, y - 25, 1); eye(g, x + 6, y - 26, 1); for (let i = 0; i < 7; i++) rect(g, x - 15 + i * 5, y - 8 + Math.round(s * (0.5 - i / 7)), 2, 1, P.ink); } },
  manne: { name: 'MANNEQUIN', hp: 62, atk: 15, exp: 22, cash: 14, moves: [['POSE', 0.9], ['DETACH ARM', 1.3]], h: 58,
    draw(g, x, y, t) { const a = (t | 0) % 2; rect(g, x - 9, y - 3, 18, 3, P.s1); rect(g, x - 1, y - 18, 3, 16, P.s2); poly(g, [[x - 10, y - 42], [x + 10, y - 42], [x + 5, y - 26], [x + 8, y - 16], [x - 8, y - 16], [x - 5, y - 26]], '#e0d0c0'); rect(g, x - 9, y - 40, 18, 12, P.magenta); ball(g, x, y - 50, 6, 8, ['#8a7a6a', '#b8a898', '#e0d0c0', '#f4e8dc', '#ffffff']); line(g, x + 10, y - 40, x + 18, y - (a ? 54 : 30), '#e0d0c0'); line(g, x + 11, y - 40, x + 19, y - (a ? 54 : 30), '#b8a898'); line(g, x - 10, y - 40, x - 17, y - (a ? 28 : 50), '#e0d0c0'); rect(g, x - 8, y - 24, 9, 6, P.white); text(g, '$9', x - 7, y - 25, P.red); } },
  // ------------------------------------------------------------------ bosses
  casserole: { name: 'THE CASSEROLE', boss: true, hp: 300, atk: 15, exp: 110, cash: 60, h: 70, moves: [['CRUST', 1], ['STEAM VENT', 0.75, 'all'], ['MYSTERY LAYER', 1.35]], lines: { half: 'It is STILL frozen in the middle!' },
    draw(g, x, y, t, f) { const w = 40; for (let i = 0; i < 5; i++) { const k = (t * 0.5 + i / 5) % 1; g.globalAlpha = 1 - k; ellipse(g, x - 26 + i * 13 + Math.sin(t * 2 + i) * 4, y - 46 - k * 26, 3 + k * 4, 3 + k * 3, P.s4); g.globalAlpha = 1; } ball(g, x, y - 34, w - 2, 14, EGG); for (let i = 0; i < 16; i++) rect(g, x - 32 + (i * 23) % 62, y - 44 + (i * 7) % 12, 3, 2, i % 3 ? '#a85a28' : P.green); rect(g, x - w - 1, y - 33, w * 2 + 2, 32, P.ink); rect(g, x - w, y - 32, w * 2, 30, '#b05038'); rect(g, x - w, y - 32, w * 2, 3, '#e08860'); for (let i = -36; i < 38; i += 12) { ellipse(g, x + i + 2, y - 9, 3, 3, P.cream); } rect(g, x - w - 9, y - 28, 9, 6, '#803020'); rect(g, x + w, y - 28, 9, 6, '#803020'); for (const s of [-1, 1]) { ellipse(g, x + s * 15, y - 39, 8, 7, P.ink); ellipse(g, x + s * 15, y - 39, 7, 6, P.lime); ellipse(g, x + s * 15 + 1, y - 38, 2, 3, P.ink); } rect(g, x - 18, y - 24, 36, 9, P.ink); for (let i = 0; i < 8; i++) rect(g, x - 16 + i * 4, y - 24 + (i % 2 ? 4 : 0), 3, 5, P.cream); } },
  front: { name: 'THE COLD FRONT', boss: true, hp: 430, atk: 18, exp: 170, cash: 80, h: 84, moves: [['WIND CHILL', 0.8, 'all'], ['ICICLE', 1.2], ['SCHOOL CLOSURE', 1]], lines: { half: 'Expected accumulation: ALL OF IT.' },
    draw(g, x, y, t) { for (let i = 0; i < 6; i++) ball(g, x - 34 + i * 13, y - 58 + Math.sin(i * 2 + t) * 4, 17, 14, ['#1a2444', '#34507c', '#6888b0', '#a8c0d8', '#e8f0f8']); rect(g, x - 40, y - 48, 80, 4, '#2a5ad0'); for (let i = 0; i < 6; i++) poly(g, [[x - 40 + i * 14, y - 44], [x - 28 + i * 14, y - 44], [x - 34 + i * 14, y - 32 + Math.sin(t * 5 + i) * 2]], '#2a5ad0'); line(g, x - 22, y - 70, x - 8, y - 64, P.ink); line(g, x + 8, y - 64, x + 22, y - 70, P.ink); eye(g, x - 14, y - 60, 4); eye(g, x + 14, y - 60, 4); for (let i = 0; i < 18; i++) { const k = (t * 0.7 + i * 0.37) % 1; px(g, x - 38 + (i * 29) % 78, y - 32 + k * 32, P.white); px(g, x - 37 + (i * 29) % 78, y - 32 + k * 32, P.ice); } } },
  butwait: { name: 'BUT WAIT', boss: true, hp: 270, atk: 17, exp: 120, cash: 70, h: 66, moves: [['ACT NOW', 1.1], ['LIMITED TIME', 0.7, 'all']],
    draw(g, x, y, t) { host(g, x, y, t, '#c03a6a', '#7a1c40', '!'); } },
  theresmore: { name: 'THERE\'S MORE', boss: true, hp: 270, atk: 16, exp: 120, cash: 70, h: 66, moves: [['FREE GIFT', 1.2], ['RESTOCK', 0, 'mend']],
    draw(g, x, y, t) { host(g, x, y, t + 1.5, '#2a7ab0', '#174a70', '$'); } },
  sponsor: { name: 'THE SPONSOR', boss: true, hp: 760, atk: 20, exp: 0, cash: 0, h: 100, moves: [['A WORD FROM ME', 1.1], ['JINGLE', 0.75, 'all'], ['BRAND SYNERGY', 0, 'mend'], ['SKIP IN FIVE', 1.4]], lines: { half: 'We value your feedback! We value it at FOUR DOLLARS!' },
    // A test card with a smile: colour bars for a body, and one long friendly ribbon of an arm each side.
    draw(g, x, y, t, f) {
      const mad = f && f.hp < f.max / 2, b = Math.round(Math.sin(t * 2) * 3), cols = ['#d8d8d8', '#d8d020', '#20c8c8', '#20b830', '#c828b8', '#d03028', '#2838c0'];
      for (const s of [-1, 1]) for (let i = 0; i < 22; i++) { const ax = x + s * (38 + i * 1.3 + Math.sin(t * 3 + i * 0.4) * 3), ay = y - 60 + b + i * 2.6; rect(g, ax - 3, ay, 7, 3, P.ink); rect(g, ax - 2, ay, 5, 3, cols[i % 7]); }
      rect(g, x - 39, y - 97 + b, 78, 84, P.ink); for (let i = 0; i < 7; i++) rect(g, x - 38 + i * 11 - (i > 6 ? 1 : 0), y - 96 + b, 11, 62, mad && (t * 12 + i | 0) % 5 === 0 ? P.white : cols[i]);
      for (let i = 0; i < 7; i++) rect(g, x - 38 + i * 11, y - 34 + b, 11, 20, i % 2 ? P.ink : cols[6 - i]);
      ellipse(g, x, y - 62 + b, 27, 25, P.ink); ellipse(g, x, y - 62 + b, 25, 23, P.cream);
      for (const s of [-1, 1]) { if (mad) { rect(g, x + s * 10 - 4, y - 72 + b, 8, 10, P.ink); rect(g, x + s * 10 - 2, y - 70 + b, 4, 4, P.red); } else { ellipse(g, x + s * 10, y - 68 + b, 3, 5, P.ink); px(g, x + s * 10 + 1, y - 71 + b, P.white); } }
      const mw = mad ? 17 : 13; for (let i = -mw; i <= mw; i++) { const d = Math.round((1 - (i / mw) ** 2) * (mad ? 11 : 8)); rect(g, x + i, y - 57 + b, 1, d + 1, P.ink); if (d > 2) rect(g, x + i, y - 56 + b, 1, d - 1, i % 4 ? P.white : P.s3); }
      rect(g, x - 20, y - 14 + b, 5, 14 - b, P.ink); rect(g, x + 16, y - 14 + b, 5, 14 - b, P.ink);
    } },
};
// The shopping hosts: matching suits, matching teeth.
function host(g, x, y, t, c, d, tie) {
  const b = Math.round(Math.sin(t * 4)); rect(g, x - 9, y - 16, 7, 16, P.s1); rect(g, x + 3, y - 16, 7, 16, P.s1); rect(g, x - 11, y - 2, 9, 3, P.ink); rect(g, x + 3, y - 2, 9, 3, P.ink);
  poly(g, [[x - 15, y - 42 + b], [x + 15, y - 42 + b], [x + 12, y - 14], [x - 12, y - 14]], c); rect(g, x - 1, y - 40 + b, 3, 26, d); poly(g, [[x - 6, y - 42 + b], [x + 7, y - 42 + b], [x, y - 28 + b]], P.white); text(g, tie, x + 1, y - 40 + b, P.red, { align: 'center' });
  const up = Math.sin(t * 3) > 0; for (const s of [-1, 1]) { const hy = (s > 0) === up ? y - 58 : y - 26; for (let i = 0; i < 5; i++) rect(g, x + s * (14 + i * 2) - 2, y - 40 + (hy - y + 40) * i / 5, 5, 6, i % 2 ? c : d); ellipse(g, x + s * 24, hy, 3, 3, RAMP.skinL[3]); }
  ball(g, x, y - 52 + b, 11, 12, RAMP.skinL); ellipse(g, x, y - 62 + b, 12, 5, d); rect(g, x - 12, y - 62 + b, 3, 9, d); eye(g, x - 4, y - 55 + b, 1); eye(g, x + 5, y - 55 + b, 1); rect(g, x - 7, y - 49 + b, 15, 5, P.ink); rect(g, x - 6, y - 48 + b, 13, 3, P.white);
}
export const GROUPS = {
  hall1: { foes: ['bunny'], bg: 'station' }, hall2: { foes: ['bunny', 'cable'], bg: 'station' },
  k1: { foes: ['ham'], bg: 'kitchen' }, k2: { foes: ['souffle', 'souffle'], bg: 'kitchen' }, k3: { foes: ['ham', 'souffle'], bg: 'kitchen' },
  w1: { foes: ['gust', 'gust'], bg: 'weather' }, w2: { foes: ['hail', 'gust'], bg: 'weather' }, w3: { foes: ['hail', 'hail'], bg: 'weather' },
  m1: { foes: ['coupon', 'coupon'], bg: 'mall' }, m2: { foes: ['manne', 'coupon'], bg: 'mall' }, m3: { foes: ['manne', 'manne'], bg: 'mall' },
  casserole: { foes: ['casserole'], bg: 'kitchen', boss: true, intro: 'THE CASSEROLE has been in there since the pilot.' },
  front: { foes: ['front'], bg: 'weather', boss: true, intro: 'THE COLD FRONT moves in from the left.' },
  hosts: { foes: ['butwait', 'theresmore'], bg: 'mall', boss: true, intro: 'BUT WAIT and THERE\'S MORE go live!' },
  sponsor: { foes: ['sponsor'], bg: 'zero', boss: true, final: true, intro: 'THE SPONSOR would like a moment of your time. All of it.' },
};
