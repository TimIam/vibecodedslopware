// What is laid into the middle of a town square: one emblem per people, and the lanes worn from its gates to the middle.
// Each is drawn once, in metres, on a small canvas that the paving shader (scenery-detail.js paveSurface) reads as a mask:
// red = the first inlay, green = the second, blue = how worn the stone is. The colours and stones come from the table.
// Nothing is downloaded and only one square's canvas is kept. Up on the canvas is up on the screen (turned an eighth).
import { rng } from './rng.js';
const A = '#f00', B = '#0f0', CUT = '#000', TAU = Math.PI * 2;

const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const ring = (g, r, w, c, x = 0, y = 0) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
const line = (g, pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const poly = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
const at = (g, x, y, a, f) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
const leaf = (g, len, wid, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -wid, len, 0); g.quadraticCurveTo(len * 0.45, wid, 0, 0); g.fill(); };
function gear(g, r, teeth, c, spokes, hub) {
  const pts = [], d = Math.min(0.8, r * 0.16); for (let i = 0; i < teeth; i++) for (const [o, rr] of [[-0.3, r - d], [-0.19, r], [0.19, r], [0.3, r - d]]) { const a = (i + o) / teeth * TAU; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  poly(g, pts, c); disc(g, 0, 0, r * 0.7, CUT);
  for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU; line(g, [[0, 0], [Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74]], r * 0.13, c); }
  disc(g, 0, 0, hub, c); disc(g, 0, 0, hub * 0.45, CUT);
}

const DRAW = {
  // two bent sheaves of wheat round a millstone
  wheat(g) {
    for (const s of [-1, 1]) {
      const R = 7.7, spine = []; for (let i = 0; i <= 40; i++) { const a = Math.PI / 2 - s * (0.12 + i / 40 * 2.72); spine.push([Math.cos(a) * R, Math.sin(a) * R]); }
      line(g, spine, 0.2, A);
      for (let i = 5; i < 38; i += 2) { const [x, y] = spine[i], [u, v] = spine[i + 1], dir = Math.atan2(v - y, u - x); for (const k of [-1, 1]) at(g, x, y, dir + k * 0.62, () => leaf(g, 1.55, 0.52, A)); }
      const [ex, ey] = spine[39], [px, py] = spine[37]; at(g, ex, ey, Math.atan2(ey - py, ex - px), () => leaf(g, 1.5, 0.5, A));
    }
    poly(g, [[-0.9, 7.2], [0.9, 7.2], [0.5, 7.8], [0.9, 8.4], [-0.9, 8.4], [-0.5, 7.8]], B);
    disc(g, 0, 0, 3.7, B); ring(g, 3.35, 0.16, CUT);
    for (let i = 0; i < 8; i++) at(g, 0, 0, i / 8 * TAU, () => { line(g, [[1.1, 0], [3.3, 0]], 0.16, CUT); line(g, [[1.9, 0], [3.0, 0.95]], 0.13, CUT); line(g, [[2.6, 0], [3.2, 0.5]], 0.13, CUT); });
    disc(g, 0, 0, 0.75, CUT); disc(g, 0, 0, 0.5, A);
  },
  // one great wheel of brass, four of iron that run on it, and strips of brass between the stones
  gears(g, o) {
    gear(g, 6.4, 20, A, 6, 1.5); ring(g, 4.0, 0.3, B);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; at(g, Math.cos(a) * 8.45, Math.sin(a) * 8.45, a + TAU / 20, () => gear(g, 2.35, 9, B, 3, 0.62)); }
    for (const r of [o.r2 - 0.42, o.r2 + 0.42, o.r1 - 0.42, o.r1 + 0.42]) ring(g, r, 0.17, A);
    for (let i = 0; i < o.n * 2; i++) { const a = (i + 0.5) / (o.n * 2) * TAU; line(g, [[Math.cos(a) * (o.r1 + 0.5), Math.sin(a) * (o.r1 + 0.5)], [Math.cos(a) * (o.r0 - 0.4), Math.sin(a) * (o.r0 - 0.4)]], 0.17, A); }
  },
  // a plait of timbers let into the trodden earth, and in the middle a boar's tusks, two pairs, one above the other
  tusks(g) {
    const N = 11, R = 8.4, amp = 0.95, pt = (t, s) => { const r = R + s * amp * Math.cos(t * N); return [Math.cos(t) * r, Math.sin(t) * r]; };
    const run = (t0, t1, s) => { const p = []; for (let i = 0; i <= 14; i++) p.push(pt(t0 + (t1 - t0) * i / 14, s)); g.lineCap = 'butt'; line(g, p, 1.1, CUT); line(g, p, 0.72, A); };
    const step = Math.PI / N; for (const s of [1, -1]) run(0, TAU, s);
    for (let i = 0; i < N * 2; i++) { const c = (i + 0.5) * step; run(c - step * 0.36, c + step * 0.36, i % 2 ? 1 : -1); }      // over, under, over
    const tusk = (s, k) => { g.save(); g.scale(s, 1); g.fillStyle = B; g.beginPath(); g.moveTo(0.35, 0.5); g.bezierCurveTo(2.2 * k, 1.5 * k, 5.4 * k, 0.4 * k, 4.7 * k, -4.2 * k); g.bezierCurveTo(4.0 * k, -1.7 * k, 2.4 * k, -0.9 * k, 0.35, -0.75); g.closePath(); g.fill(); for (const u of [1.35, 1.8]) line(g, [[u, -1.1], [u + 0.1, 1.3]], 0.16, CUT); g.restore(); };
    for (const [y, k] of [[2.6, 1.12], [-0.4, 0.66]]) at(g, 0, y, 0, () => { tusk(1, k); tusk(-1, k); disc(g, 0, -0.1, 0.8, CUT); disc(g, 0, -0.1, 0.66, A); });
  },
  // the square grew over: roots from an old stump push the slabs apart, with moss in their lee
  roots(g, o) {
    const r = rng(41);
    const root = (x, y, a, w, len, c) => {
      const p = [[x, y, w]]; let d = a; for (let s = 0; s < len; s += 0.45) { d += (r() - 0.5) * 0.62 + Math.sin(s * 0.8 + a * 5) * 0.09; const ww = w * Math.pow(1 - s / len, 0.7) + 0.13; x += Math.cos(d) * 0.45; y += Math.sin(d) * 0.45; p.push([x, y, ww]); if (c && w > 0.24 && r() < 0.12) root(x, y, d + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), ww * 0.62, len * 0.42 * (1 - s / len * 0.6), c - 1); }
      for (let i = 1; i < p.length; i++) line(g, [[p[i - 1][0], p[i - 1][1]], [p[i][0], p[i][1]]], p[i][2], A);
    };
    const pads = (n, R0, R1) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = R0 + r() * (R1 - R0), x = Math.cos(a) * d, y = Math.sin(a) * d, s = 0.35 + r() * r() * 1.3; for (let q = 0; q < 6; q++) disc(g, x + (r() - 0.5) * s * 1.7, y + (r() - 0.5) * s * 1.2, s * (0.35 + r() * 0.4), B); } };
    pads(46, 1.5, o.r0); for (let i = 0; i < 8; i++) root(0, 0, i / 8 * TAU + r() * 0.35, 0.62, 8 + r() * 11, 1);
    disc(g, 0, 0, 1.45, A); for (const q of [1.15, 0.8, 0.42]) ring(g, q, 0.1, CUT);
  },
  // a scallop in the deck, and a ring of little shells and panes of sea glass
  shells(g) {
    const shell = (s, n) => {                                    // ribs fanned out from a hinge, a dark groove between each two
      const y0 = s * 0.8, fan = 2.3, L = i => s * (1.72 - 0.34 * Math.pow(Math.abs(i / n - 0.5) * 2, 2)), dir = i => -Math.PI / 2 + (i / n - 0.5) * fan, P = (i, l) => [Math.cos(dir(i)) * l, y0 + Math.sin(dir(i)) * l];
      for (let i = 0; i < n; i++) { const w = fan / n * L(i + 0.5) * 0.5, [x, y] = P(i + 0.5, L(i + 0.5) - w); poly(g, [[0, y0], P(i, L(i + 0.5) - w), P(i + 1, L(i + 0.5) - w)], A); disc(g, x, y, w * 1.02, A); }
      for (let i = 1; i < n; i++) line(g, [P(i, s * 0.32), P(i, L(i) - s * 0.05)], s * 0.055, CUT);
      poly(g, [[-s * 0.42, y0 + s * 0.2], [-s * 0.3, y0 - s * 0.12], [s * 0.3, y0 - s * 0.12], [s * 0.42, y0 + s * 0.2]], A); line(g, [[-s * 0.34, y0 - s * 0.14], [s * 0.34, y0 - s * 0.14]], s * 0.05, CUT);
    };
    disc(g, 0, 0, 5.6, B); ring(g, 5.15, 0.16, CUT); for (let i = 0; i < 24; i++) at(g, 0, 0, i / 24 * TAU, () => line(g, [[5.1, 0], [5.7, 0]], 0.12, CUT));
    disc(g, 0, 0, 4.75, CUT); at(g, 0, 0.5, 0, () => shell(3.3, 9));
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = Math.cos(a) * 8.1, y = Math.sin(a) * 8.1; at(g, x, y, a + Math.PI / 2, () => i % 2 ? shell(0.8, 5) : poly(g, [[0, -1.05], [0.62, 0], [0, 1.05], [-0.62, 0]], B)); }
  },
  // round the fountain: coins, and receipts that never end
  receipts(g) {
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4, x = Math.cos(a) * 12.6, y = Math.sin(a) * 12.6;
      at(g, x, y, 0, () => { disc(g, 0, 0, 3.1, B); ring(g, 2.55, 0.17, CUT); for (let k = 0; k < 28; k++) at(g, 0, 0, k / 28 * TAU, () => line(g, [[2.82, 0], [3.2, 0]], 0.13, CUT));
        line(g, [[-1.7, -1.0], [-1.15, -1.0], [-0.6, 0.7], [1.15, 0.7]], 0.26, CUT); poly(g, [[-0.95, -0.7], [1.5, -0.7], [1.1, 0.32], [-0.62, 0.32]], CUT); disc(g, -0.35, 1.25, 0.3, CUT); disc(g, 0.9, 1.25, 0.3, CUT); });
      const b = a + TAU / 8, X = Math.cos(b) * 13.4, Y = Math.sin(b) * 13.4;
      at(g, X, Y, (i % 2 ? -1 : 1) * 0.16, () => {
        const w = 1.75, h = 4.1, z = 7, L = [], R = [], bend = v => 0.32 * Math.sin(v * 0.95); for (let k = 0; k <= 16; k++) { const v = -h + k / 16 * 2 * h; L.push([-w + bend(v), v]); R.unshift([w + bend(v), v]); }
        const zig = (v, s) => { const o = []; for (let k = 1; k < z * 2; k++) o.push([s * (-w + k / (z * 2) * 2 * w) + bend(v), v + (k % 2 ? Math.sign(v) * 0.36 : 0)]); return o; };
        poly(g, [...L, ...zig(h, 1), ...R, ...zig(-h, -1)], A);
        for (let k = 0; k < 7; k++) { const v = -3.1 + k * 0.82; if (k === 0) { line(g, [[-0.9 + bend(v), v], [0.9 + bend(v), v]], 0.3, CUT); continue; } line(g, [[-1.2 + bend(v), v], [-1.2 + bend(v) + 0.8 + (k * 7 % 5) * 0.17, v]], 0.17, CUT); line(g, [[0.72 + bend(v), v], [1.2 + bend(v), v]], 0.17, CUT); }
        line(g, [[-1.2 + bend(2.7), 2.7], [1.2 + bend(2.7), 2.7]], 0.12, CUT); line(g, [[0.2 + bend(3.3), 3.3], [1.2 + bend(3.3), 3.3]], 0.32, CUT);
      });
    }
  },
  // a wayside hub: a small rose, one of three
  rose(g, o) {
    const k = o.seed % 3, n = [8, 6, 12][k];
    for (let i = 0; i < n; i++) at(g, 0, 0, i / n * TAU, () => k === 0 ? (at(g, 1.3, 0, 0, () => leaf(g, 2.9, i % 2 ? 0.55 : 0.85, i % 2 ? B : A))) : k === 1 ? poly(g, [[1.5, 0], [2.7, -0.75], [3.9, 0], [2.7, 0.75]], i % 2 ? A : B) : line(g, [[1.6, 0], [i % 3 ? 2.6 : 3.8, 0]], 0.42, i % 3 ? B : A));
    disc(g, 0, 0, 0.8, A);
  },
};

// ink: the ring and border courses. a, b: the two inlays [colour, tile, metres per metre (finer = more), roughness].
// field: what the square is laid with if not its own paving. alt: the hue of every other sector. straw, moss: how much.
export const SQUARES = {
  hearthfolk: { draw: 'wheat', n: 8, ink: '#80523c', a: ['#a5824a', 'pave_cobble', 2.1, 0.75], b: ['#6c6b68', 'pave_cobble', 1.5, 0.75], alt: '#a07c58', straw: 1, moss: 0.35 },
  brassborn: { draw: 'gears', n: 12, ink: '#4c5056', a: ['#9c7640', 'brass', 0.8, 0.34], b: ['#5b5f66', 'iron', 0.8, 0.5], alt: '#7f7f86', straw: 0, moss: 0.15 },
  tuskling: { draw: 'tusks', n: 0, ink: '#6a4a30', a: ['#74502f', 'pave_plank', 1.1, 0.85], b: ['#ab9d7e', 'bone', 0.7, 0.6], field: ['#7d6345', 'gnd_earth'], alt: '#7d6345', straw: 0.8, moss: 0 },
  mosskin: { draw: 'roots', n: 0, ink: '#4d5844', a: ['#6b543c', 'bark', 1, 0.9], b: ['#5a7038', 'gnd_moss', 1.6, 0.95], alt: '#66705c', straw: 0, moss: 1 },
  glimmerfae: { draw: 'shells', n: 0, ink: '#a89a84', a: ['#b9a898', 'pave_cobble', 2.6, 0.5], b: ['#5c8482', 'glass', 0.9, 0.16], alt: '#94704a', straw: 0, moss: 0.2 },
  market: { draw: 'receipts', n: 8, ink: '#765044', a: ['#aea489', 'pave_cobble', 2.1, 0.7], b: ['#9c7a3e', 'pave_cobble', 2.4, 0.45], alt: '#8a8078', straw: 0.6, moss: 0.3 },
  hub: { draw: 'rose', n: 0, ink: '#5e5c58', a: ['#8d6a4a', 'pave_cobble', 2, 0.75], b: ['#6b7074', 'pave_cobble', 2, 0.75], alt: '#8a8070', straw: 0.3, moss: 0.5 },
};
// o: { style, R (the square's half size), lanes [[x, z], ...] (where the streets come in), seed } -> { canvas, half, r0, r1, r2, n }
export function drawSquare(o) {
  const S = SQUARES[o.style], half = o.R + 2, px = o.R > 30 ? 1024 : 768, r0 = o.R - 0.95, r1 = r0 * 0.76, r2 = o.style === 'hub' ? Math.min(5.4, r0 * 0.4) : o.R > 30 ? 20 : 11.6;
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), out = { canvas: c, half, r0, r1, r2, n: S.n };
  g.fillStyle = CUT; g.fillRect(0, 0, px, px); g.translate(px / 2, px / 2); g.scale(px / 2 / half, px / 2 / half);
  at(g, 0, 0, -Math.PI / 4, () => DRAW[S.draw](g, { ...out, seed: o.seed || 0 }));
  // feet: from where each street comes in to the middle, bending a little, and from each street to the next
  g.globalCompositeOperation = 'lighter'; const L = o.lanes || [];
  const walk = (p, m, q) => { for (let k = 0; k < 7; k++) { g.strokeStyle = 'rgb(0,0,30)'; g.lineWidth = 1.1 + k * 0.62; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(m[0], m[1], q[0], q[1]); g.stroke(); } };
  L.forEach(([x, z], i) => { const l = Math.hypot(x, z) || 1, e = [x / l * half * 1.1, z / l * half * 1.1], s = i % 2 ? 1 : -1; walk(e, [x / l * o.R * 0.5 - z / l * 2.2 * s, z / l * o.R * 0.5 + x / l * 2.2 * s], [x / l * 2.5, z / l * 2.5]);
    if (L.length > 2) { const [u, v] = L[(i + 1) % L.length], m = Math.hypot(u, v) || 1; walk(e, [(x / l + u / m) * o.R * 0.3, (z / l + v / m) * o.R * 0.3], [u / m * half, v / m * half]); } });
  return out;
}
