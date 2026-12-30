// Writes bust.sculta: a marble Abraham Lincoln.  node make.mjs [quality; below 1 is a quick draft]
// The head, coat, ears and tie are described here as implicit forms (muscle, bone, locks of hair);
// this script measures where their surfaces lie, ring by ring, and hands the rings to Sculta's loft().
// Units: cm. Z up, face toward -Y, his left is +X. z=0 is the eye line, y=0 the ear canal.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const Q = +(process.argv[2] || 1), HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------- small maths ----------
const { sqrt, abs, min, max, sin, cos, exp, PI, hypot, floor, atan2 } = Math;
let seed = 1865; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixf = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const norm = v => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ell = (x, y, z, cx, cy, cz, a, b, c) => {
  const X = x - cx, Y = y - cy, Z = z - cz, k0 = sqrt(X * X / (a * a) + Y * Y / (b * b) + Z * Z / (c * c));
  const k1 = sqrt(X * X / (a * a * a * a) + Y * Y / (b * b * b * b) + Z * Z / (c * c * c * c));
  return k1 < 1e-6 ? -min(a, b, c) : k0 * (k0 - 1) / k1;
};
// tapered capsule chain; pts [x,y,z,r]
const chain = (x, y, z, P) => {
  let d = 1e9;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz));
    const e = hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (a[3] + (b[3] - a[3]) * t);
    if (e < d) d = e;
  }
  return d;
};
// Catmull-Rom refinement so that wrinkles and lips are curves, not elbows
const curve = (P, n = 5) => {
  const o = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n; o.push(p1.map((_, c) => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t))); }
  }
  o.push(P[P.length - 1]); return o;
};
const hash3 = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = mixf, h = (a, b, c) => hash3(i + a, j + b, k + c);
  return 2 * L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w) - 1;
};

// ---------- the face ----------
const both = P => P.map(p => [-p[0], ...p.slice(1)]);
// carved lines: [curve, width, depth] (negative depth = raised)
const lines = [];
const todo = [], line = (...a) => todo.push(a);
const engrave = (P, w, d) => { const c = curve(P.map(p => p.length < 4 ? [...p, 0] : p)); for (const p of c) { let y = -15; for (let i = 0; i < 400 && y < -3; i++) { const d = skin(p[0], y, p[2]); if (d < .01) break; y += max(.01, min(.4, d * .6)); } p[1] = y; } const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of c) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k] - w * 2.4); hi[k] = max(hi[k], p[k] + w * 2.4); } lines.push({ c, w, d, lo, hi }); };
const pair = (P, w, d, wR = w, dR = d) => { line(P, w, d); line(both(P), wR, dR); };
// nasolabial folds: deep, the right one longer
line([[1.75, -10.3, -4.0], [2.7, -9.9, -5.2], [3.45, -9.2, -6.6], [3.85, -8.4, -8.0], [3.8, -8.0, -9.0]], .34, .34);
line([[-1.75, -10.3, -4.0], [-2.75, -9.9, -5.2], [-3.55, -9.1, -6.6], [-4.05, -8.2, -8.2], [-3.95, -7.8, -9.5]], .36, .40);
// second crease down the hollow of the cheek
pair([[4.7, -8.0, -4.4], [5.1, -7.4, -5.8], [5.1, -7.0, -7.4]], .42, .17, .42, .22);
// under-eye furrows, and the tear trough
pair([[1.55, -8.9, -.75], [2.3, -9.1, -1.75], [3.5, -8.8, -2.15], [4.7, -7.9, -1.75]], .26, .20, .28, .22);
pair([[1.75, -8.8, -.5], [2.6, -8.9, -1.12], [3.5, -8.75, -1.3], [4.4, -8.1, -1.05]], .15, .09);
// crow's feet
pair([[5.0, -7.7, -.45], [5.8, -6.9, -.65], [6.4, -6.0, -.7]], .14, .06);
pair([[4.9, -7.7, -.8], [5.6, -7.1, -1.25], [6.1, -6.4, -1.6]], .13, .05);
// brow furrows
line([[-4.6, -8.2, 4.1], [-2.6, -9.3, 4.55], [-.6, -9.7, 4.05], [1.2, -9.6, 4.15], [3.0, -9.1, 4.75], [4.9, -8.0, 4.3]], .2, .15);
line([[-4.4, -8.2, 5.35], [-2.2, -9.2, 5.75], [0, -9.5, 5.3], [2.2, -9.2, 5.85], [4.3, -8.2, 5.5]], .22, .14);
line([[-3.4, -8.5, 6.6], [-1.2, -9.1, 6.85], [1.1, -9.1, 6.6], [3.2, -8.5, 6.9]], .22, .10);
// the two upright lines between the brows, uneven, and the fold across the root of the nose
line([[.62, -10.0, 1.5], [.72, -10.0, 2.4], [.95, -9.8, 3.3]], .17, .2);
line([[-.55, -10.0, 1.5], [-.7, -10.0, 2.5], [-.75, -9.8, 3.7]], .18, .24);
line([[-.9, -9.5, .85], [0, -10.0, .75], [.9, -9.5, .85]], .17, .12);
// corners of the mouth
pair([[2.75, -9.4, -7.75], [3.25, -8.9, -8.1], [3.4, -8.5, -8.8]], .22, .16, .22, .2);
// philtrum and its ridges
line([[0, -11.0, -5.5], [0, -11.0, -6.9]], .26, .13);
pair([[.42, -11.0, -5.5], [.5, -11.0, -6.95]], .16, -.05);
// alar groove
pair([[1.2, -11.4, -3.75], [1.85, -10.7, -3.75], [2.25, -10.1, -4.4], [2.1, -10.0, -5.1]], .25, .07);

const EYE = { L: [3.25, -7.62, -.12], R: [-3.2, -7.60, .02] };
const nose = curve([[0, -9.05, 1.5, .72], [.03, -9.65, .2, .62], [.06, -10.5, -1.4, .74], [.05, -11.15, -2.9, .80], [0, -11.7, -4.15, .95]]);
const upLip = curve([[-3.0, -8.8, -7.8, .06], [-1.9, -9.95, -7.5, .28], [-.65, -10.5, -7.2, .36], [0, -10.52, -7.3, .32], [.65, -10.5, -7.2, .36], [1.9, -9.95, -7.45, .28], [3.0, -8.8, -7.7, .06]]);
const loLip = curve([[-2.9, -8.8, -7.95, .05], [-1.7, -9.85, -8.22, .38], [0, -10.35, -8.38, .54], [1.7, -9.85, -8.17, .38], [2.9, -8.8, -7.85, .05]]);
const mouth = curve([[-3.25, -9.2, -7.86, 0], [-1.9, -10.6, -7.78, 0], [-.6, -11.2, -7.68, 0], [0, -11.25, -7.76, 0], [.6, -11.2, -7.68, 0], [1.9, -10.6, -7.72, 0], [3.25, -9.2, -7.74, 0]]);
const [browL, browR] = [0, .13].map(u => curve([[.55, -9.05, 1.75, .72], [2.5, -8.95, 2.05 + u, .80], [4.4, -7.95, 2.0 + u, .70], [5.6, -6.1, 1.4 + u, .45], [6.1, -4.2, 1.0, .2]], 3));
const [hoodL, hoodR] = [-.07, .05].map(u => curve([[1.9, -8.45, 1.35, .2], [3.4, -8.62, 1.32 + u, .36], [4.6, -7.65, .85 + u, .36], [5.2, -6.5, .6, .2], [5.6, -5.0, .5, .05]], 3));
const bag = curve([[1.8, -8.2, -.85, .12], [2.4, -8.4, -1.28, .24], [3.3, -8.4, -1.5, .3], [4.3, -7.8, -1.3, .22], [4.9, -7.1, -.95, .1]], 3);

const faceBase = (x, y, z) => {
  const s = x >= 0 ? 1 : -1, ax = abs(x), L = x >= 0;
  // skull
  let d = ell(x, y, z, 0, .7, 3.7, 7.45, 9.9, 8.5);
  d = smin(d, ell(ax, y, z, 2.4, .5, 6.2, 5.0, 7.6, 5.6), 1.5);
  d = smin(d, ell(x, y, z, 0, -4.3, 5.0, 6.2, 5.2, 5.2), 1.5);               // tall frontal bone
  d = smin(d, ell(x, y, z, 0, -2.4, -4.6, 5.7, 6.9, 7.6), 2.2);              // face block
  // cheekbones
  d = smin(d, ell(ax, y, z, 4.6, -5.95, -2.6, 1.85, 2.0, 1.5), 1.7);
  d = smin(d, chain(ax, y, z, [[5.2, -5.4, -2.3, .9], [6.2, -2.6, -1.8, .6], [6.4, 0, -1.3, .7]]), 1.7);
  // jaw, chin, muzzle
  d = smin(d, chain(ax, y, z, [[5.35, .2, -5.5, 1.3], [5.1, -1.2, -8.6, 1.5], [2.4, -7.3, -11.4, 1.5], [0, -8.35, -11.5, 1.7]]), 1.2);
  d = smin(d, ell(x, y, z, 0, -7.35, -7.2, 3.5, 3.15, 3.2), 1.3);
  // hollows: cheek and temple
  d = smax(d, -ell(ax, y, z, 7.1, -7.0, -6.2, 2.05, 2.9, 3.0), 2.2);
  d = smax(d, -ell(ax, y, z, 9.0, -6.2, 3.2, 2.5, 2.6, 3.0), 1.5);
  // orbits, then the great shelf of the brow
  d = smax(d, -ell(ax, y, z, 3.15, -9.95, -.2, 1.95, 1.75, 1.35), .9);
  d = smax(d, -ell(ax, y, z, 1.75, -9.7, .1, .7, .9, 1.0), .6);
  d = smin(d, chain(ax, y, z, L ? browL : browR), 1.0);
  d = smin(d, chain(ax, y, z, [[5.1, -6.65, 1.5, .6], [5.45, -6.1, .1, .72], [5.0, -6.4, -2.0, .6]]), 1.0);   // outer rim of the orbit
  // nose
  d = smin(d, chain(x, y, z, nose), .7);
  d = smin(d, ell(ax, y, z, .85, -9.5, -2.8, 1.05, 1.35, 2.3), .8);
  d = smin(d, ell(ax, y, z, .42, -11.75, -4.3, .74, .85, .75), .5);
  d = smin(d, chain(ax, y, z, [[1.0, -9.7, -2.2, .5], [1.38, -10.3, -4.3, .66]]), .6);
  d = smin(d, ell(ax, y, z, 1.42, -10.55, -4.6, .72, 1.1, .74), .38);
  d = smin(d, ell(x, y, z, 0, -11.05, -4.95, .42, 1.25, .5), .3);
  d = smax(d, -ell(ax, y, z, .84, -10.95, -5.35, .38, .7, .5), .22);
  // flesh beside the nose and the fold it hangs in
  d = smin(d, ell(ax, y, z, 3.5, -8.0, -4.3, 1.25, 1.2, 1.8), 1.3);
  d = smin(d, ell(ax, y, z, 4.1, -6.9, -7.4, .7, 1.0, 1.9), 1.7);
  // lips
  d = smin(d, chain(x, y, z, upLip), .38);
  d = smin(d, chain(x, y, z, loLip), .5);
  d = smin(d, ell(x, y, z, 0, -8.6, -9.3, 2.2, 1.5, 1.2), .7);
  // neck with its cords
  let n = chain(x, y, z, [[0, 2.9, -22, 5.2], [0, 1.9, -14, 5.0], [0, 1.2, -6, 5.2]]);
  n = smin(n, chain(ax, y, z, [[5.6, 2.0, -4, .9], [3.6, -1.2, -13, 1.0], [1.5, -2.8, -19, 1.0]]), .8);
  d = smin(d, n, 1.4);
  return d;
};
const eyes = (x, y, z, d) => {
  const L = x >= 0, e = L ? EYE.L : EYE.R, s = L ? 1 : -1;
  const X = (x - e[0]) * s, Y = y - e[1], Z = z - e[2], r = hypot(X, Y, Z);
  if (r > 5) return d;
  const u = X + .02, tl = Z - u * -.06;                                       // outer corners droop
  // lid margins; the left eye is a little more closed
  const w = clamp(1 - (u / 1.5) ** 2, -1, 1);
  const up = (L ? .42 : .49) * (w > 0 ? Math.pow(w, .65) : w) + .02 - .05 * u, lo = -.46 * (w > 0 ? Math.pow(w, .8) : w) - .03;
  const open = min(up - tl, tl - lo);                                         // >0 inside the opening
  const lid = ss(.05, -.05, open);
  let R = 1.30;
  // iris rim and drilled pupil; the gaze goes slightly down and to his right
  const ix = (x - e[0]) + .10, iz = Z + .02, q = hypot(ix, iz);
  R -= .05 * ss(.66, .58, q) ;
  R -= .24 * ss(.34, .24, q) * (1 - ss(.24, .12, hypot(ix + .13, iz - .16)));
  R = mixf(R, 1.30 + (tl > 0 ? .17 : .13) + .05 * exp(-((open + .13) ** 2) / .012), lid);
  let g = r - R;
  g += .13 * exp(-((tl - up - .52) ** 2) / .018) * ss(1.7, 1.2, abs(u));      // fold of the upper lid
  if (Y > .3) g = max(g, Y);
  d = smin(d, g, mixf(.05, .28, ss(-.1, -.5, open)));
  // the hooded skin that hangs from the brow over the outer corner
  d = smin(d, chain(x * s, y, z, L ? hoodL : hoodR), .6);
  // bags
  d = smin(d, chain(x * s, y, z, bag), .4);
  return d;
};
const carve = (x, y, z, d) => {
  if (d > .8) return d;
  let add = 0;
  for (const l of lines) {
    if (x < l.lo[0] || x > l.hi[0] || y < l.lo[1] - .5 || y > l.hi[1] + .5 || z < l.lo[2] || z > l.hi[2]) continue;
    // distance to the line, measured mostly along the surface
    let best = 1e9, bt = 0; const c = l.c;
    for (let i = 0; i < c.length - 1; i++) {
      const a = c[i], b = c[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = clamp(((x - a[0]) * bx + .3 * (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + .3 * by * by + bz * bz + 1e-9));
      const e = (x - a[0] - bx * t) ** 2 + .3 * (y - a[1] - by * t) ** 2 + (z - a[2] - bz * t) ** 2; if (e < best) { best = e; bt = (i + t) / (c.length - 1); }
    }
    add += .85 * l.d * (.8 + .5 * noise(x * .9, 3, z * .9)) * exp(-best / (l.w * l.w)) * min(1, 4 * bt + .15, 4 * (1 - bt) + .15);
  }
  // the parting of the lips
  if (z < -7 && z > -8.6 && y < -8.5 && abs(x) < 3.4) { const m = chain(x, y, z, mouth.map(p => [p[0], p[1] + .45, p[2], 0])); add += .3 * exp(-m * m / .03) * ss(3.4, 2.6, abs(x)) }
  // the mole on his right cheek
  { const q = (x + 3.62) ** 2 + (z + 6.35) ** 2; if (y < -5) add -= .23 * exp(-((q / .062) ** 1.5)); }
  // weathering of the skin
  add += .035 * noise(x * 1.3, y * 1.3, z * 1.3) + .012 * noise(x * 3.7, y * 3.7, z * 3.7);
  return d + add;
};

// ---------- hair and beard masses ----------
// hairline: >0 where hair grows (cm inside the line)
const hairIn = (x, y, z) => {
  const ax = abs(x), L = x >= 0;
  // front line as height depending on x: higher at the recessed corners
  const top = 8.35 + 1.0 * exp(-(((ax - 4.2) / 1.5) ** 2)) - (L ? 0 : .35) * exp(-(((x + 1.5) / 1.8) ** 2));
  const a = (z - top) + .55 * (y + 7.4) + 20 * ss(-2, 3, y);
  // side: temple line running down to the sideburn in front of the ear
  const yl = z > 4 ? mixf(-3.6, -5.0, ss(4, 9, z)) : z > 0 ? mixf(-3.3, -3.6, ss(0, 4, z)) : -3.0;
  const b = y - yl;
  const side = ss(4.2, 6.2, ax);
  let h = mixf(a, min(b, 3), side);
  // nape
  h = min(h, (z + 8.4) - 1.1 * max(0, 6.3 - y));
  // clear the ear
  const e = hypot((y - .6) / 1.0, (z + 2.0) / 1.25) - 2.3; if (ax > 4) h = min(h, z < 2 ? max(e, -y - .6 - 0) : max(e, .2));
  return h;
};
const beardAxis = [[6.6, -2.2, 1.2, .7], [6.35, -1.9, -4.2, 1.0], [5.55, -2.7, -8.3, 1.25], [4.1, -5.4, -11.3, 1.55], [1.9, -8.0, -12.9, 1.75], [0, -8.95, -13.3, 1.85]];
const mass = (x, y, z, d) => {
  const h = hairIn(x, y, z), ax = abs(x), L = x >= 0;
  let T = ss(-.25, 1.6, h) * .95;
  if (T > 0) {
    // volume: a high wave to his right of the parting, a flatter side on the left
    const px = partX(y);
    T += ss(0, 2, h) * (.95 * exp(-(((x - px + 3.3) / 3.2) ** 2)) * ss(5, 9.5, z) + .55 * ss(4.5, 7.0, abs(x)) * ss(-2.5, 6, z) * ss(11, 7, z) + .35 * ss(3, 8, y) * ss(9, 2, z));
    T -= .5 * exp(-(((x - px) / .33) ** 2)) * ss(7, 9, z) * ss(3.5, 0, y);
    d -= T * ss(-1.6, .2, d + 1.6);
  }
  d = smin(d, chain(ax, y, z, [[1.6, 6.0, 0, 4.2], [1.3, 4.7, -6.8, 3.7]]), 1.6);                // hair gathered at the nape
  // beard: chin curtain, no moustache
  let b = chain(abs(x), y, z, beardAxis);
  b = smin(b, ell(x, y, z, .1, -9.2, -12.8, 2.4, 1.75, 2.25), .8);
  b = smax(b, y - .2, .8);
  const upper = beardIn(x, y, z);
  b = smax(b, -upper, 1.6);
  return smin(d, b, .35);
};
const partX = y => 3.5 + .06 * (y + 7);
// >0 below the shaved line
const beardIn = (x, y, z) => { const ax = abs(x); const line = ax < 1.5 ? -10.15 : ax < 3.9 ? mixf(-10.15, -9.2, (ax - 1.5) / 2.4) : ax < 4.9 ? mixf(-9.2, -5.4, (ax - 3.9)) : mixf(-5.4, 4, clamp((ax - 4.9) / 1.0)); return max(line - z, y + 3.4 > 0 && ax > 4 ? min(1, y + 3.4) : -9); };

const skin = (x, y, z) => { let d = faceBase(x, y, z); if (d > 3) return d; d = eyes(x, y, z, d); return d; };
for (const a of todo) engrave(...a);
const body = (x, y, z) => { let d = skin(x, y, z); d = mass(x, y, z, d); return d; };
const grad = (f, p, e = .06) => { const [x, y, z] = p; return norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]); };
const project = (f, p) => { for (let i = 0; i < 6; i++) { const d = f(...p), n = grad(f, p); p = [p[0] - n[0] * d * .8, p[1] - n[1] * d * .8, p[2] - n[2] * d * .8]; } return p; };

// ---------- locks ----------
const CELL = .7, cells = new Map(), key = (i, j, k) => (i + 60) * 14641 + (j + 60) * 121 * 1.0 + (k + 60) + (i + 60) * 1e6;
const segs = [];
const addLock = (P, N, W, flat, groove, ngr) => {
  let len = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l < 1e-4) continue;
    const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n0 = N[i], n1 = N[i + 1], bi = norm(cross(t, n0)), n = cross(bi, t);
    const b2 = norm(cross(t, n1)), m2 = cross(b2, t);
    const s = { m2, b2, a, d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2: l * l, n, bi, r0: W[i], r1: W[i + 1], flat, groove, ngr, ph: len, wob: P.wob || 0 }; len += l;
    const id = segs.push(s) - 1, m = max(W[i], W[i + 1]) + .55;
    const lo = [0, 1, 2].map(k => floor((min(a[k], b[k]) - m) / CELL)), hi = [0, 1, 2].map(k => floor((max(a[k], b[k]) + m) / CELL));
    for (let i2 = lo[0]; i2 <= hi[0]; i2++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = key(i2, j, k); let c = cells.get(q); if (!c) cells.set(q, c = []); c.push(id); }
  }
};
const lockField = (x, y, z) => {
  const c = cells.get(key(floor(x / CELL), floor(y / CELL), floor(z / CELL))); if (!c) return 9;
  let d = 9;
  for (const id of c) {
    const s = segs[id], X = x - s.a[0], Y = y - s.a[1], Z = z - s.a[2];
    const t = clamp((X * s.d[0] + Y * s.d[1] + Z * s.d[2]) / s.l2), dx = X - s.d[0] * t, dy = Y - s.d[1] * t, dz = Z - s.d[2] * t;
    const r = s.r0 + (s.r1 - s.r0) * t, u = 1 - t, dn = dx * (s.n[0] * u + s.m2[0] * t) + dy * (s.n[1] * u + s.m2[1] * t) + dz * (s.n[2] * u + s.m2[2] * t), db = dx * (s.bi[0] * u + s.b2[0] * t) + dy * (s.bi[1] * u + s.b2[1] * t) + dz * (s.bi[2] * u + s.b2[2] * t), da2 = max(0, dx * dx + dy * dy + dz * dz - dn * dn - db * db);
    let e = (sqrt(dn * dn * s.flat * s.flat + db * db + da2) - r) / (1 + (s.flat - 1) * min(1, abs(dn) / (abs(db) + abs(dn) + 1e-6)));
    if (e < .4) e += s.groove * min(1, r * 3) * (.5 - .5 * cos(db / (r + .05) * PI * s.ngr + s.wob)) * ss(0, .1, dn);
    d = d > 8 ? e : smin(d, e, .03 + .16 * r);
  }
  return d;
};
// grow a lock along a direction field, hugging a surface
const grow = (surf, p, dir, { len, w, lift = .15, curl = 0, freq = 1, flat = 1.7, groove = .1, ngr = 2, steps = 9, tip = .12, start = .55, stop }) => {
  const P = [], N = [], W = [], ph = rr(0, 6.28); p = project(surf, p);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, n = grad(surf, p); if (stop && i > 2 && stop(p)) break;
    const h = lift * (.35 + sin(min(1, t * 1.15) * PI) * .9);
    P.push([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h]); N.push(n);
    W.push(w * (t < .3 ? mixf(start, 1, t / .3) : mixf(1, tip, ((t - .3) / .7) ** 1.7)));
    let g = dir(p, t); const k = g[0] * n[0] + g[1] * n[1] + g[2] * n[2]; g = norm([g[0] - k * n[0], g[1] - k * n[1], g[2] - k * n[2]]);
    const sd = cross(n, g), c = curl * cos(ph + t * freq * 6.28), st = len / steps;
    p = project(surf, [p[0] + (g[0] + sd[0] * c) * st, p[1] + (g[1] + sd[1] * c) * st, p[2] + (g[2] + sd[2] * c) * st]);
  }
  P.wob = rr(0, 6); if (P.length > 2) { W[W.length - 1] = min(W[W.length - 1], w * .3); addLock(P, N, W, flat, groove, ngr); }
};
const hairDir = p => {
  const [x, y, z] = p, px = partX(y), nx = .45 * noise(x * .33 + 9, y * .33, z * .33), nz = .4 * noise(x * .3, y * .3 + 20, z * .3);
  const back = ss(2, 7, y), low = ss(6, 1, z);
  let g;
  if (x > px) g = [.8, .55, -1.0]; else g = mixv([-1, .30, .12], [-.35, .55, -1], ss(-3.5, -6.8, x));
  g = mixv(g, [x > 0 ? .12 : -.12, .15, -1], back * ss(11, 7, z));
  if (abs(x) > 5) g = mixv(g, [0, 1.15, -.75], low * (1 - back) * ss(-3, 1, y + 2));
  return [g[0] + nx, g[1] + nx * .5, g[2] + nz];
};
const mixv = (a, b, t) => [mixf(a[0], b[0], t), mixf(a[1], b[1], t), mixf(a[2], b[2], t)];
const buildLocks = () => {
  const nogo = p => hairIn(...p) < (p[2] < 0 ? .05 : -.35);
  // scalp, evenly scattered
  const roots = []; let guard = 0;
  while (roots.length < 520 && guard++ < 30000) {
    const u = rr(-1, 1), a = rr(0, 2 * PI), q = sqrt(1 - u * u); let p = [q * cos(a) * 9, q * sin(a) * 11 + .7, u * 10 + 3.6];
    p = project(body, p); if (hairIn(...p) < .15) continue; if (p[2] > 8 && p[1] < 3 && abs(p[0] - partX(p[1])) < .3) continue;
    if (roots.some(o => hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < .82)) continue; roots.push(p);
  }
  for (const p of roots) { const back = ss(3, 7, p[1]); grow(body, p, hairDir, { len: rr(4.5, 7.5) * (1 - .25 * back), w: rr(.42, .78), lift: (.06 + .46 * rnd() ** 2) * (p[2] > 9.5 ? .5 : 1), curl: rr(.15, .5), freq: rr(.5, 1.0), flat: 1.6, groove: .13, ngr: rnd() < .45 ? 2 : 1, steps: 12, stop: nogo }); }
  // forelocks: the front edge, swept from the parting to his right and up
  for (let i = 0; i < 15; i++) { const x = mixf(3.0, -5.0, i / 14); grow(body, [x, -8.0 + .09 * x * x * .6, 9.0], p => [-1, .55 + .25 * sin(i * 2.1), .55 - .5 * ss(-2, -6, p[0])], { len: rr(4.2, 6), w: rr(.55, .8), lift: rr(.25, .45), curl: rr(.2, .5), freq: .7, groove: .13, ngr: 2, start: .4, stop: p => hairIn(...p) < -.2 }); }
  for (let i = 0; i < 7; i++) grow(body, [4.0 + i * .33, -7.0 + i * .55, 9.6 - i * .45], () => [.9, .75, -.55], { len: rr(3.5, 5), w: rr(.45, .65), lift: rr(.15, .35), curl: .3, freq: .7, groove: .12, ngr: 1, start: .4 });
  // beard
  const br = []; guard = 0;
  while (br.length < 430 && guard++ < 60000) {
    const t = rnd() * 5, i = min(4, floor(t)), f = t - i, A = beardAxis[i], B = beardAxis[i + 1], s = rnd() < .5 ? 1 : -1; const a = [0, 1, 2].map(k => mixf(A[k], B[k], f));
    const o = norm([rr(-1, 1), rr(-1, 1), rr(-1, 1)]); let p = [s * (a[0] + o[0] * 2.2), a[1] + o[1] * 2.4, a[2] + o[2] * 2.6]; p = project(body, p);
    if (abs(p[0]) > 5 && p[1] > .2) continue; if (beardIn(...p) < -.2 || p[2] < -15.4 || chain(abs(p[0]), p[1], p[2], beardAxis) > .8) continue;
    if (br.some(o => hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < .60)) continue; br.push(p);
  }
  const beardDir = p => { const ax = abs(p[0]), s = Math.sign(p[0]) || 1, c = ss(4.5, 1, ax); return [s * mixf(.05, -.22, ss(5, 2, ax)) + .4 * noise(p[0] * .8, p[1] * .8, p[2] * .8), mixf(-.35, -.25, c), -1]; };
  for (const p of br) grow(body, p, beardDir, { len: rr(2.2, 3.8), w: rr(.24, .42), lift: rr(.06, .24), curl: rr(.4, 1.0), freq: rr(.6, 1.2), flat: 1.35, groove: .05, ngr: 1, steps: 9, tip: .15, stop: p => chain(abs(p[0]), p[1], p[2], beardAxis) > .75 });
  // eyebrows: coarse, ragged
  for (const s of [1, -1]) for (let i = 0; i < 26; i++) {
    const t = (i + rnd() * .7) / 26, x = mixf(.95, 5.0, t), zb = 1.7 + .75 * sin(min(1, t * 1.25) * 2.4) - .4 * t * t + (s < 0 ? .12 : -.02) + rr(-.22, .22), yb = -9.9 + .115 * x * x;
    grow(skin, [s * x, yb, zb], () => [s * 1, .1, mixf(.75, -.55, ss(0, .75, t)) + rr(-.2, .2)], { len: rr(.75, 1.2), w: rr(.12, .19), lift: rr(.0, .12), curl: .15, flat: 1.2, groove: 0, ngr: 1, steps: 4, tip: .3 });
  }
};
const head = (x, y, z) => { let d = body(x, y, z); if (d > 1.6) return d; d = carve(x, y, z, d); return smin(d, lockField(x, y, z), .12); };

// ---------- measuring surfaces ----------
const trace = (f, ox, oy, dx, dy, R, map) => { // from outside inwards along a ray in the ring's plane
  let t = R, prev = R;
  for (let i = 0; i < 260 && t > .02; i++) { const d = f(...map(ox + dx * t, oy + dy * t)); if (d < .003) { if (d < -.004) { let a = t, b = prev; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; f(...map(ox + dx * m, oy + dy * m)) < 0 ? a = m : b = m; } return (a + b) / 2; } return t; } prev = t; t -= max(.012, min(.6 * d, .45)); }
  return max(t, .02);
};
const spread = (n, w) => { const M = 2000, c = [0]; for (let i = 0; i < M; i++) c.push(c[i] + w((i + .5) / M)); const o = []; let k = 0; for (let i = 0; i < n; i++) { const g = c[M] * i / n; while (c[k + 1] < g) k++; o.push((k + (g - c[k]) / (c[k + 1] - c[k])) / M); } return o; };
const fx = v => { const s = v.toFixed(3); return s.replace(/\.?0+$/, '') || '0'; };
// loft() spaces its points evenly along each ring. To put a point exactly where the form needs it, each gap is
// given the same length by a small detour between neighbours; the detours, left and right by turns, are never sampled.
const f5 = v => v.toFixed(5).replace(/\.?0+$/, '') || '0';
const pad = P => {
  const n = P.length, c = P.map((p, k) => { const q = P[(k + 1) % n]; return hypot(q[0] - p[0], q[1] - p[1]); }), l = max(...c) * 1.02, o = [];
  P.forEach((a, k) => { const b = P[(k + 1) % n], h = (k & 1 ? -1 : 1) * sqrt(l * l - c[k] * c[k]) / 2, nx = c[k] > 1e-9 ? (a[1] - b[1]) / c[k] : 1, ny = c[k] > 1e-9 ? (b[0] - a[0]) / c[k] : 0; o.push(a, [(a[0] + b[0]) / 2 - nx * h, (a[1] + b[1]) / 2 - ny * h]); });
  return o;
};
const loft = rings => `loft([${rings.map(([z, r]) => `(${fx(z)},[${pad(r).map(p => `(${f5(p[0])},${f5(p[1])})`)}])`).join(',\n')}],segs=${rings[0][1].length},align=false)`;
// rows spread by distance travelled over the surface, times importance
const rows = (n, z0, z1, prof, imp) => { const M = 160, c = [0]; let pr = prof(z0); for (let i = 1; i <= M; i++) { const z = mixf(z0, z1, i / M), q = prof(z), dz = (z1 - z0) / M; let s = 0; q.forEach((r, k) => s += min(2.6 * abs(dz), hypot(dz, r - pr[k]))); c.push(c[i - 1] + s / q.length * imp(z)); pr = q; } const o = []; let k = 0; for (let i = 0; i < n; i++) { const g = c[M] * i / (n - 1); while (k < M - 1 && c[k + 1] < g) k++; o.push(mixf(z0, z1, (k + (g - c[k]) / (c[k + 1] - c[k])) / M)); } return o; };

const out = ['# Abraham Lincoln, portrait bust in marble. Generated by make.mjs. cm, Z up, face toward -Y.'];
buildLocks();
// HEAD: rings tilted 30 degrees, front low, so that nose, lips, brow and chin have no hidden shelves
{
  const A = 30, ca = cos(A * PI / 180), sa = sin(A * PI / 180), ZB = -14.5; const e2 = p => -p[1] * sa + p[2] * ca, e1 = p => p[1] * ca + p[2] * sa;
  let top = [0, 0, 0]; for (let a = -4; a <= 4; a += .1) for (let b = -9; b <= 5; b += .1) { const m = (x, z) => [x, b * ca - z * sa, b * sa + z * ca]; let z = 17; while (z > max(9, e2(top))) { const d = head(...m(a, z)); if (d < .01) break; z -= max(.02, min(d * .6, .4)); } if (z > e2(top) + .001) top = m(a, z); }
  const ZT = e2(top), xT = top[0], yT = e1(top);
  const yc = Z => Z > 2 ? mixf(1.0, yT, ss(3, ZT - 1.6, Z)) : mixf(1.0, -6.4, clamp((2 - Z) / 15.5)), xc = Z => xT * ss(3, ZT - 1.6, Z);
  const at = Z => { const X = xc(Z); return (x, Y) => [x + X, Y * ca - Z * sa, Y * sa + Z * ca]; };
  // loft() takes at most 128 points a ring, so the head is three solids that meet at the axis: the face and two sides.
  // Neighbours share two columns of points; the outermost column of each dives under the other.
  // loft() takes at most 128 points a ring, so the head is three solids that meet inside: the face and two sides.
  // Each runs a few columns past the join, sinking a hair's breadth and then diving under its neighbour.
  const k = Q < 1 ? .72 : 1, n = Math.round(127 * k), E = 40 * PI / 180, F = -PI / 2;
  // the face is measured from an axis further forward, which sees the walls of the nose and the lids better
  const yf = Z => yc(Z) - 5.0 * ss(-11.5, -7.5, Z) * ss(10, 4, Z);
  const even = Array.from({ length: n - 6 }, (_, i) => i / (n - 7)), dense = [...spread(n - 7, u => 1.25 - .5 * abs(2 * u - 1)), 1];
  const span = (us, a0, a1) => { const e0 = us[1] * (a1 - a0), e1 = (1 - us[us.length - 2]) * (a1 - a0); return [a0 - 3 * e0, a0 - 2 * e0, a0 - e0, ...us.map(u => a0 + (a1 - a0) * u), a1 + e1, a1 + 2 * e1, a1 + 3 * e1]; };
  const SINK = [.12, .016, .004];
  const parts = [['face', dense, 0, 0, 330, 54000], ['side_left', even, F + E, F + PI, 270, 28500], ['side_right', even, F + PI, F + 2 * PI - E, 270, 28500]];
  const prof = Z => { const m = at(Z); return [-90, -60, -120, -30, 0, 180, 90, 45, 135].map(a => trace(head, 0, yc(Z), cos(a * PI / 180), sin(a * PI / 180), 17, m)); };
  for (const [name, us, a0, a1, nZ, tris] of parts) {
    const zs = rows(Math.round(nZ * k), ZB, ZT - .02, prof, Z => Z < -9.5 ? .4 : Z < 6.5 ? (name === 'face' ? 1.7 : 1.2) : .85);
    // where the face ends, seen from its own axis, eased from row to row so that the columns run smoothly
    const isFace = name === 'face', G = 47 * PI / 180, w = Math.round(20 * k);
    const raw = isFace ? zs.map(Z => [F - G, F + G].map((a, i) => { const q = trace(head, 0, yc(Z), cos(a), sin(a), 18, at(Z)), b = atan2(yc(Z) + q * sin(a) - yf(Z), q * cos(a)); return i ? b : b > 0 ? b - 2 * PI : b; })) : 0;
    const wide = isFace ? raw.map((_, r) => [0, 1].map(e => { let v = raw[r][e]; for (let q = -w; q <= w; q++) { const o = raw[r + q]; if (o) v = e ? max(v, o[1]) : min(v, o[0]); } return v; })) : 0;
    const ease = (r, e) => { let t = 0, g = 0; for (let q = -w; q <= w; q++) { const o = wide[r + q]; if (!o) continue; const u = 1 - abs(q) / (w + 1); t += u * o[e]; g += u; } return t / g; };
    const sink = isFace ? [.14, .045, .034, .026, .019, .013, .008, .004, .002] : SINK;
    const rings = zs.map((Z, row) => {
      const m = at(Z), c = isFace ? yf(Z) : yc(Z), th = span(us, isFace ? ease(row, 0) : a0, isFace ? ease(row, 1) : a1);
      const r = th.map((a, i) => { let q = trace(head, 0, c, cos(a), sin(a), 18, m); q -= min(sink[min(i, th.length - 1 - i)] || 0, q * .3); return [xc(Z) + q * cos(a), c + q * sin(a)]; });
      r.push([xc(Z), c]); return [Z, r];
    });
    out.push(`${name} = ${loft(rings)} | rot(${A},0,0) | scale(0.96,1,1)${Q < 1 ? '' : ` | decimate(faces=${tris})`} | smooth(angle=75)`);
  }
}
// EARS: a front and a back height over the ear's own outline
for (const s of [1, -1]) {
  const H = 3.75, nz = Math.round(62 * sqrt(Q)), nu = Math.round(34 * sqrt(Q)), rings = [];
  // outline in (u: front to back, v: up), a large long ear
  const ext = v => { const t = v / H; const f = -1.5 - .25 * t + .55 * ss(-.2, -1, t) + 0, b = 1.55 + .75 * ss(-1, .5, t) - .1 * t; const e = sqrt(max(0, 1 - abs(t) ** 2.6)); const c = mixf(-.55, .35, ss(-1, 1, t)); return [c + (f - c) * e, c + (b - c) * e]; };
  const inset = (u, v) => { const [a, b] = ext(v); const e = min(u - a, b - u), t = 1 - abs(v) / H; return min(e, t * H * .9); };
  const lat = (u, v) => {
    const e = inset(u, v), front = ss(-.6, -1.3, u), lobe = ss(-1.9, -2.8, v);
    let h = .55 + .36 * (u + 1.4) ;                                             // stands off the head toward the back
    h += .42 * exp(-(((e - .30) / .26) ** 2)) * (1 - .8 * front) * (1 - .55 * lobe);  // helix
    h -= .22 * exp(-(((e - .78) / .24) ** 2)) * (1 - lobe) * (1 - front);       // scapha
    const ah = hypot((u + .25) / 1.15, (v - .15) / 2.0);
    h += .32 * exp(-(((ah - 1.05) / .17) ** 2)) * ss(-1.1, -.3, u) * (1 - .4 * lobe);  // antihelix
    h -= 1.0 * ss(1.0, .55, hypot((u + .35) / 1.0, (v + .45) / 1.35));          // concha
    h -= .3 * exp(-(((u + .1) / .55) ** 2 + ((v - 1.75) / .45) ** 2));           // triangular fossa
    h += .28 * exp(-(((v - .55 + .35 * (u + 1)) / .2) ** 2)) * ss(.3, -.6, u) * ss(-1.7, -1.2, u);  // crus of helix
    h += .75 * exp(-(((u + 1.25) / .34) ** 2 + ((v + .55) / .55) ** 2));         // tragus
    h += .4 * exp(-(((u - .2) / .4) ** 2 + ((v + 1.75) / .35) ** 2));            // antitragus
    h += .16 * lobe;
    return h * 1 - .5 * (1 - ss(0, .28, e)) ** 2;
  };
  const med = (u, v) => { const e = inset(u, v); return .36 * (u + 1.4) - .02 - 1.1 * ss(.9, -.4, u) + .25 * (1 - ss(0, .3, e)); };
  const thin = (u, v) => { const l = lat(u, v), m = min(med(u, v), l - .12), t = min(1, sqrt((H - abs(v)) / .8)), c = (l + m) / 2; return [c + (l - c) * t, c + (m - c) * t]; };
  for (let i = 0; i < nz; i++) {
    const v = -H * cos(PI * (.012 + .976 * i / (nz - 1))) * .999, [a, b] = ext(v), r = [];
    for (let k = 0; k < nu; k++) { const u = mixf(a, b, .5 - .5 * cos(PI * (.04 + .92 * k / (nu - 1)))); r.push([u, thin(u, v)[0]]); }
    for (let k = nu - 1; k >= 0; k -= 2) { const u = mixf(a, b, .5 - .5 * cos(PI * (.04 + .92 * k / (nu - 1)))); r.push([u, thin(u, v)[1]]); }
    rings.push([v, r.map(([u, h]) => { const Y = u, X = (7.0 + h) * s; return [X, Y]; })]);
    if (s > 0) rings[rings.length - 1][1].reverse();
  }
  out.push(`ear_${s > 0 ? 'left' : 'right'} = ${loft(rings)} | rot(-9,0,0) | move(${s > 0 ? -.05 : -.1},.75,${s > 0 ? -2.1 : -1.95}) | scale(0.96,1,1)${Q < 1 ? '' : ' | decimate(faces=3600)'} | smooth(angle=70)`);
}
// ---------- shirt, coat, tie, socle ----------
const CY = 1.6; // axis of the socle
const coat = (x, y, z) => {
  const ax = abs(x), L = x >= 0;
  z -= 1.5;
  let d = chain(ax, y, z, [[0, 2.5, -19.3, 4.7], [6.5, 3.1, -21.6, 4.4], [12.6, 3.0, -25.2, 4.7], [14.6, 2.4, -31, 4.6]]);
  d = smin(d, ell(x, y, z, 0, 1.4, -29.5, 14.4, 10, 14.5), 3.2);
  d = smin(d, ell(ax, y, z, 5.6, -3.4, -27.5, 5.5, 4.0, 6), 2.0);
  if (d > 3) return d;
  const front = ss(1.5, -.5, y), px = x + .35 * ss(-26, -34, z);
  const v = clamp((-18 - z) / 17), edge = mixf(5.4, -.6, v ** .85) + .12 * sin(z * .9);                         // the coat's opening
  const soft = 1.0 * ss(-19.3, -17.2, z);
  const lapel = z > -23.9 ? mixf(7.2, 9.6, clamp((-19 - z) / 4.9)) : mixf(9.0, .9, clamp((-23.9 - z) / 10.6) ** .8); // its outer line, with the notch
  const inCoat = max(ss(edge - .27 - soft, edge + .27 + soft, abs(px)), 1 - front);
  let t = .75 * inCoat;
  const lp = ss(lapel + .3, lapel - .3, abs(px)) * inCoat * front; t += .38 * lp * (1 - .35 * ss(edge + 2.5, edge, abs(px)));
  t -= .24 * exp(-(((z + 23.9 - .22 * (abs(px) - 7)) / .24) ** 2)) * lp * ss(6.0, 6.6, abs(px));                      // seam of the notch
  const rho = hypot(x, y - 2.4 - .15 * (z + 18)); t += .7 * ss(8.5, 8.1, rho) * (1 - front) ;                    // collar behind the neck
  // waistcoat over the shirt
  const we = mixf(3.7, -.1, clamp((-19 - z) / 8.5)); const wc = ss(we - .24, we + .24, abs(px)) * (1 - inCoat); t += .32 * wc;
  t += .12 * wc * ss(we + .95, we + .65, abs(px));
  for (const bz of [-28.4, -31.0, -33.4]) { const q = hypot(px - .1, z - bz); t += .26 * ss(.40, .28, q) * (1 - inCoat) - .1 * exp(-((q / .13) ** 2)) * (1 - inCoat); }
  if (!wc && abs(px) < 3.6) t += .07 * cos(px * 7.2) * ss(.5, .8, abs(px)) * (1 - inCoat) * front + .16 * ss(.21, .13, hypot(px, z + 22.6)) + .1 * ss(.42, .36, abs(px)) * (1 - inCoat);
  // cloth: pulls from the button, drag at the arm, the sleeve seam
  const c = inCoat * (1 - lp);
  t += c * (.24 * noise(x * .22 + 3, y * .3, z * .2 + .12 * x * (L ? 1 : -1)) + .10 * noise(x * .55, y * .6 + 7, z * .45));
  t -= c * .17 * exp(-(((ax - 12.6 - .10 * (y - 2) - .06 * (z + 26)) / .36) ** 2));
  t += c * front * .22 * sin(1.15 * (z + .55 * ax) + 1.2 * noise(x * .3, 4, z * .3)) * exp(-(((ax - 10.6) / 2.2) ** 2 + ((z + 29) / 4.2) ** 2));
  d -= t;
  // the block is cut away below in one long curve
  const cut = ell(x, y, z, 0, CY, -22.0, 17.4, 14.5, 19.6);
  d = smax(d, z + 15.2 - .25 * (y - 2), .5);                                   // slopes up behind the neck
  return smax(d, cut, .35);
};
{
  const k = Q < 1 ? .7 : 1, ZB = -39.6, ZT = -12.35, id = (x, y, z) => [x, y, z], F = -PI / 2, E = 54 * PI / 180;
  const yc = z => mixf(2.4, CY, ss(-17, -24, z)), at = z => (x, y) => [x, y, z];
  const prof = z => [-90, -60, -120, 0, 180, 90, 45, 135].map(a => trace(coat, 0, yc(z), cos(a * PI / 180), sin(a * PI / 180), 24, at(z)));
  for (const [name, a0, a1, nc, nz, tris] of [['coat', F - E, F + E, 127, 160, 14000], ['coat_back', F + E, F + 2 * PI - E, 84, 90, 6000]]) {
    const th = Array.from({ length: Math.round(nc * k) }, (_, i, m = Math.round(nc * k)) => a0 + (a1 - a0) * (i - 3) / (m - 7));
    const rings = rows(Math.round(nz * k), ZB, ZT, prof, () => 1).map(z => { const c = yc(z), r = th.map((a, i) => { const q = max(.05, trace(coat, 0, c, cos(a), sin(a), 24, at(z)) - ([.15, .02, .005][min(i, th.length - 1 - i)] || 0)); return [q * cos(a), c + q * sin(a)]; }); r.push([0, c]); return [z, r]; });
    out.push(`${name} = ${loft(rings)}${Q < 1 ? '' : ` | decimate(faces=${tris})`} | smooth(angle=50)`);
  }
}
// SHIRT COLLAR: up the outside, over the fold, down the inside; the points part under the tie
{
  const n = 72, prof = [[-3.2, .0], [-2.6, .42], [-1.2, .36], [.4, .28], [1.5, .18], [1.8, .04], [1.83, -.12], [1.7, -.26], [.6, -.32], [-2.2, -.34]];
  const rings = prof.map(([z, o]) => [z, Array.from({ length: n }, (_, i) => { const a = PI / 2 + 2 * PI * i / n, f = abs(((a + PI / 2 + PI) % (2 * PI)) - PI), gap = ss(.34 - .10 * z, .24 - .10 * z, f), r = 1 + .015 * sin(3 * a + 1); const q = o > 0 ? mixf(o, -.02, gap) : o; return [(5.5 * r + q) * cos(a), (5.75 * r + q) * sin(a)]; })]);
  out.push(`collar = ${loft(rings)} | rot(21,0,0) | move(0,1.9,-14.7) | smooth(angle=60)`);
}
// BOW TIE, tied in a hurry
{
  const tie = (x, y, z) => {
    const s = x >= 0 ? 1 : -1, ax = abs(x), dz = z + (s > 0 ? .10 : .20) * ax * .9, u = clamp((ax - .6) / 3.2);
    let k = ell(x, y, z, 0, -.25, 0, .85, .8, .95); k += .07 * cos(x * 7 + z * 1.2);
    const h = mixf(.6, s > 0 ? 1.45 : 1.6, u ** .6), th = .42 + .16 * sin(u * PI);
    let w = max(sqrt((dz / h) ** 4 + ((y - .1 - .10 * ax) / th) ** 4) ** .5 - 1, 0) ; w = (sqrt(sqrt((dz / h) ** 4 + ((y - .1 - .1 * ax) / th) ** 4)) - 1) * th;
    w += .13 * exp(-((dz / (.10 + .10 * u) - 1.2 * (s > 0 ? 1 : -.6)) ** 2)) * (1 - .5 * u) + .06 * sin(dz * 5 / h + s) * (1 - u) + .05 * noise(x * 1.2, y, z * 1.4);
    return smin(k, smax(w, ax - (s > 0 ? 3.7 : 3.9) - .18 * dz, .15), .12);
  };
  const xs = Array.from({ length: 56 }, (_, i) => -4.02 + 7.9 * i / 55), n = 44, rings = [];
  for (const x of xs) { const c = [.1 + .1 * abs(x), -(x >= 0 ? .10 : .20) * abs(x) * .9]; if (tie(x, ...c) > -.03) continue; rings.push([x, Array.from({ length: n }, (_, i) => { const a = 2 * PI * i / n, sy = sin(a) * .35, sx = cos(a), q = trace(tie, 0, 0, sx, sy, 3, (p, r) => [x, c[0] + r, c[1] - p]); return [-c[1] + q * sx, c[0] + q * sy]; })]); }
  out.push(`tie = ${loft(rings)} | rot(0,90,0) | rot(14,0,0) | rot(0,-3,0) | move(0.1,-6.1,-17.1) | decimate(faces=2800) | smooth(angle=60)`);
}
// SOCLE AND PLINTH
out.push(`socle = revolve([(0,-39.9),(6.9,-39.9),(6.9,-39.3),(6.5,-38.9),(5.5,-38.6),(4.6,-38.0),(4.15,-37.2),(4.0,-36.3),(4.0,-35),(0,-35)],segs=72) | move(0,${CY},-3.6) | smooth(angle=30)`.replace(/,-(\d\d(\.\d)?)\)/g, (m, z) => `,${fx(-z)})`));
out.push(`plinth = box(16.5,16.5,3.2,at=(0,${CY},-45.0)) | bevel(top_rim,0.25,segs=3)`);
out.push(`signature = text3d("Claude Opus 5.6",height=1.15,depth=0.22) | rot(90,0,180) | move(0,${fx(CY + 8.25)},-45)`);
fs.writeFileSync(path.join(HERE, 'bust.sculta'), out.join('\n') + '\n');
