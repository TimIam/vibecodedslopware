// make.mjs — writes bust.sculta: a marble portrait bust of Abraham Lincoln for Sculta.
// Signed: Claude Mythos 5.1
//
// Units: 1.0 = height of the head from the bottom of the chin (z=0) to the crown of the skull (z=1).
// Z is up, the face looks toward -Y. His right is -X, his left is +X.
//
// The head and neck are one closed sheet of horizontal rings. Each ring is a polar curve
// r(theta) built from a smooth union of three bodies (cranium, mandible, neck) with the
// anatomy added as radial displacements. theta = 0 is the front, theta = +-pi the back.
// The crown of the hair is a capped loft that takes over from the sheet at z = 0.93.
// The ears are height-field sheets that sit on the skull. The chest is a loft, the socle a
// revolve, the plinth a box, and the signature a text3d on the plinth's back.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "bust.sculta");

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (v) => (Math.abs(v) < 1e-6 ? "0" : v.toFixed(4));
const deg = (d) => d * Math.PI / 180;

// Monotone cubic (Fritsch-Carlson) interpolation through [[x,y],...] (any order). Clamps outside.
function pchip(points) {
  const pts = [...points].sort((p, q) => p[0] - q[0]);
  const n = pts.length;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const h = [], d = [];
  for (let i = 0; i < n - 1; i++) { h.push(xs[i + 1] - xs[i]); d.push((ys[i + 1] - ys[i]) / h[i]); }
  const m = new Array(n).fill(0);
  if (n === 2) { m[0] = m[1] = d[0]; }
  else {
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
// periodic smooth interpolation over angle in degrees: pts [[deg, v], ...] covering 0..360
function periodic(pts) {
  const ext = [];
  for (const [a, v] of pts) { ext.push([a - 360, v]); ext.push([a, v]); ext.push([a + 360, v]); }
  const f = pchip(ext);
  return (a) => { a = ((a % 360) + 360) % 360; return f(a); };
}
// smooth maximum (polynomial), k = blend radius
function smax(a, b, k) {
  const h = clamp(0.5 + 0.5 * (a - b) / k, 0, 1);
  return lerp(b, a, h) + k * h * (1 - h);
}
// bump shape: 1 at u=0, 0 at |u|>=1, smooth at the edge
const bump = (u, p = 2) => { const q = 1 - u * u; return q <= 0 ? 0 : Math.pow(q, p); };

// ---------------------------------------------------------------- bodies
// Each body: centre offset cy (along +Y) and profiles W (half width, x), F (front, -y), B (back, +y), n (squareness).
// Returns the distance along the ray from the z axis at angle theta to where the ray finally leaves the body.
function body(def) {
  const W = pchip(def.W), F = pchip(def.F), B = pchip(def.B), N = pchip(def.n);
  const zs = def.W.map(p => p[0]);
  const zmin = Math.min(...zs), zmax = Math.max(...zs);
  return (th, z) => {
    if (z < zmin || z > zmax) return 0;
    const w = W(z), f = F(z), b = B(z), n = N(z);
    if (w <= 1e-4 || f <= 1e-4 || b <= 1e-4) return 0;
    const sx = Math.sin(th), cy = -Math.cos(th);
    const inside = (t) => {
      const px = t * sx, py = t * cy - def.cy;
      const d = py < 0 ? f : b;
      return Math.pow(Math.abs(px) / w, n) + Math.pow(Math.abs(py) / d, n) <= 1;
    };
    const STEPS = 64, TMAX = 1.6;
    let last = -1;
    for (let i = 0; i <= STEPS; i++) if (inside(TMAX * i / STEPS)) last = i;
    if (last < 0) return 0;
    let lo = TMAX * last / STEPS, hi = TMAX * (last + 1) / STEPS;
    for (let i = 0; i < 22; i++) { const mid = 0.5 * (lo + hi); if (inside(mid)) lo = mid; else hi = mid; }
    return lo;
  };
}

const cranium = body({
  cy: 0.0,
  W: [[0.10, 0.00], [0.14, 0.10], [0.20, 0.20], [0.26, 0.25], [0.32, 0.27], [0.38, 0.285], [0.44, 0.30], [0.50, 0.31], [0.56, 0.31], [0.62, 0.31], [0.68, 0.31], [0.75, 0.305], [0.82, 0.295], [0.88, 0.27], [0.93, 0.22], [0.97, 0.135], [1.00, 0.03]],
  F: [[0.10, 0.00], [0.14, 0.20], [0.20, 0.31], [0.26, 0.365], [0.32, 0.378], [0.38, 0.39], [0.44, 0.395], [0.50, 0.395], [0.56, 0.40], [0.62, 0.412], [0.68, 0.414], [0.75, 0.41], [0.82, 0.40], [0.88, 0.36], [0.93, 0.28], [0.97, 0.16], [1.00, 0.03]],
  B: [[0.10, 0.00], [0.14, 0.25], [0.20, 0.30], [0.26, 0.33], [0.32, 0.35], [0.38, 0.37], [0.44, 0.39], [0.50, 0.41], [0.56, 0.42], [0.62, 0.425], [0.68, 0.425], [0.75, 0.415], [0.82, 0.385], [0.88, 0.335], [0.93, 0.255], [0.97, 0.155], [1.00, 0.03]],
  n: [[0.10, 2.2], [0.20, 2.3], [0.26, 2.4], [0.32, 2.5], [0.38, 2.6], [0.44, 2.7], [0.50, 2.8], [0.56, 2.8], [0.62, 2.6], [0.68, 2.5], [0.75, 2.4], [0.82, 2.3], [0.88, 2.2], [0.93, 2.1], [1.00, 2.0]],
});

const mandible = body({
  cy: -0.06,
  W: [[-0.07, 0.00], [-0.05, 0.06], [-0.02, 0.11], [0.00, 0.135], [0.03, 0.16], [0.08, 0.19], [0.14, 0.215], [0.20, 0.235], [0.26, 0.245], [0.32, 0.25], [0.40, 0.255], [0.50, 0.20]],
  F: [[-0.07, 0.00], [-0.05, 0.14], [-0.02, 0.245], [0.00, 0.30], [0.03, 0.33], [0.08, 0.34], [0.14, 0.325], [0.20, 0.315], [0.26, 0.315], [0.32, 0.318], [0.40, 0.325], [0.50, 0.30]],
  B: [[-0.07, 0.00], [-0.05, 0.04], [-0.02, 0.06], [0.00, 0.07], [0.03, 0.08], [0.08, 0.09], [0.14, 0.11], [0.20, 0.14], [0.26, 0.18], [0.32, 0.22], [0.40, 0.26], [0.50, 0.20]],
  n: [[-0.07, 2.0], [0.00, 2.2], [0.08, 2.4], [0.14, 2.5], [0.20, 2.6], [0.50, 2.6]],
});

const neck = body({
  cy: 0.04,
  W: [[-0.50, 0.235], [-0.40, 0.215], [-0.30, 0.205], [-0.15, 0.20], [0.00, 0.20], [0.10, 0.20], [0.30, 0.20]],
  F: [[-0.50, 0.20], [-0.40, 0.185], [-0.30, 0.175], [-0.15, 0.17], [0.00, 0.17], [0.10, 0.17], [0.30, 0.17]],
  B: [[-0.50, 0.265], [-0.40, 0.25], [-0.30, 0.245], [-0.15, 0.24], [0.00, 0.24], [0.10, 0.24], [0.30, 0.235]],
  n: [[-0.50, 2.2], [0.30, 2.1]],
});

function baseRadius(th, z) {
  const a = cranium(th, z), b = mandible(th, z), c = neck(th, z);
  return smax(smax(a, b, 0.04), c, 0.05);
}

// ---------------------------------------------------------------- features
// Features work in (u, z) where u = theta * RF is roughly lateral distance on the face.
const RF = 0.40;
const feats = [];

function spot(u0, z0, su, sz, A, p = 2, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  feats.push((u, z) => {
    const du = u - u0, dz = z - z0;
    if (Math.abs(du) > su + sz || Math.abs(dz) > su + sz) return 0;
    const a = (du * c + dz * s) / su, b = (-du * s + dz * c) / sz;
    return A * bump(Math.sqrt(a * a + b * b), p);
  });
}
// mirrored pair (his left = +u, his right = -u); the left copy may differ in amplitude and height
function spot2(u0, z0, su, sz, A, p = 2, rot = 0, AL = A, dzL = 0) {
  spot(-u0, z0, su, sz, A, p, -rot);
  spot(u0, z0 + dzL, su, sz, AL, p, rot);
}
// ridge along a polyline of (u,z) points, half width w, amplitude A (number or function of s in [0,1])
function ridge(pts, w, A, p = 2) {
  const seg = [];
  let L = 0;
  for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1]; const l = Math.hypot(dx, dz); seg.push({ ax: pts[i][0], az: pts[i][1], dx, dz, l, s0: L }); L += l; }
  const ampAt = typeof A === "function" ? A : () => A;
  const minu = Math.min(...pts.map(p => p[0])) - w, maxu = Math.max(...pts.map(p => p[0])) + w;
  const minz = Math.min(...pts.map(p => p[1])) - w, maxz = Math.max(...pts.map(p => p[1])) + w;
  feats.push((u, z) => {
    if (u < minu || u > maxu || z < minz || z > maxz) return 0;
    let best = Infinity, bs = 0;
    for (const sg of seg) {
      const t = clamp(((u - sg.ax) * sg.dx + (z - sg.az) * sg.dz) / (sg.l * sg.l), 0, 1);
      const px = sg.ax + sg.dx * t, pz = sg.az + sg.dz * t;
      const d = Math.hypot(u - px, z - pz);
      if (d < best) { best = d; bs = (sg.s0 + sg.l * t) / L; }
    }
    return ampAt(bs) * bump(best / w, p);
  });
}
const mirrorPts = (pts) => pts.map(([u, z]) => [-u, z]);
function ridge2(pts, w, A, p = 2) { ridge(pts, w, A, p); ridge(mirrorPts(pts), w, A, p); }
const taper = (A, a = 0.15, b = 0.15) => (s) => A * smoothstep(0, a, s) * smoothstep(1, 1 - b, s);
const up = (pts, d) => pts.map(([u, z]) => [u, z + d]);

// --- brow and forehead: a heavy, low, nearly straight brow
spot(0, 0.60, 0.27, 0.05, 0.016, 2.5);                   // supraorbital bar
spot(0, 0.598, 0.07, 0.05, 0.010, 2);                    // glabella
ridge2([[0.035, 0.592], [0.09, 0.600], [0.15, 0.604], [0.21, 0.600], [0.27, 0.588]], 0.03, taper(0.016, 0.1, 0.3), 1.5); // eyebrows: thick, low, nearly straight
spot2(0.028, 0.598, 0.012, 0.035, -0.008, 1.5);          // glabellar furrows
for (const [zz, A, w] of [[0.70, -0.0035, 0.20], [0.742, -0.0045, 0.23], [0.782, -0.003, 0.18]]) ridge([[-w, zz - 0.010], [-0.1, zz], [0.1, zz], [w, zz - 0.010]], 0.012, taper(A, 0.15, 0.15), 1.5); // forehead lines
spot2(0.46, 0.67, 0.14, 0.10, -0.014, 2.5);              // temples

// --- orbits and eyes (his left eye sits a touch higher)
const EZ = 0.538;
spot2(0.135, EZ + 0.016, 0.12, 0.062, -0.04, 1.6, 0, -0.04, 0.012);     // orbital hollow
spot2(0.135, EZ - 0.004, 0.05, 0.042, 0.036, 1.1, 0, 0.036, 0.012);     // eyeball
// lids: his left eye (+u) sits higher and its upper lid droops a little
function eyeLids(sign, dz, droop) {
  const U = (pts) => pts.map(([u, z]) => [sign * u, z + dz]);
  const lidUp = [[0.078, EZ - 0.008], [0.105, EZ + 0.007 - droop], [0.135, EZ + 0.012 - droop], [0.165, EZ + 0.008 - droop], [0.192, EZ - 0.004]];
  const lidLo = [[0.078, EZ - 0.008], [0.105, EZ - 0.015], [0.135, EZ - 0.018], [0.165, EZ - 0.015], [0.192, EZ - 0.004]];
  ridge(U(up(lidUp, 0.014)), 0.028, taper(0.017, 0.3, 0.3), 1.5);   // upper lid fold, heavy and hooded, overlapping the top of the iris
  ridge(U(up(lidUp, 0.0)), 0.006, -0.004, 1.5);           // lid margin
  ridge(U(up(lidLo, -0.007)), 0.012, 0.003, 1.5);         // lower lid, soft
  ridge(U(up(lidUp, 0.048)), 0.012, taper(-0.006, 0.25, 0.25), 1.5);   // lid crease
}
eyeLids(-1, 0, 0);
eyeLids(1, 0.012, 0.005);
spot2(0.14, EZ - 0.056, 0.07, 0.022, 0.010, 2);           // pouch under the eye
spot2(0.137, EZ - 0.004, 0.021, 0.019, -0.007, 1.2);      // iris: a shallow dish
spot2(0.137, EZ - 0.004, 0.0085, 0.0085, -0.010, 1.0);    // pupil
spot(0, 0.556, 0.03, 0.025, -0.010, 2);                   // nasion

// --- nose: long, a slight hump, a full rounded tip that droops a little
const noseH = pchip([[0.60, 0], [0.558, 0.004], [0.52, 0.03], [0.49, 0.06], [0.46, 0.08], [0.43, 0.095], [0.40, 0.11], [0.38, 0.125], [0.365, 0.128], [0.35, 0.115], [0.338, 0.075], [0.328, 0.03], [0.318, 0]]);
const noseW = pchip([[0.60, 0.05], [0.558, 0.045], [0.50, 0.045], [0.45, 0.05], [0.40, 0.058], [0.37, 0.066], [0.35, 0.068], [0.335, 0.055], [0.318, 0.04]]);
feats.push((u, z) => (z < 0.318 || z > 0.60) ? 0 : noseH(z) * bump(u / noseW(z), 1.3));
spot2(0.068, 0.352, 0.045, 0.032, 0.026, 1.6);           // alae
spot2(0.03, 0.33, 0.016, 0.012, -0.010, 1.5);            // nostrils

// --- mouth: wide and thin, the lower lip fuller, corners turned down
spot2(0.022, 0.30, 0.014, 0.03, 0.006, 2);               // philtrum columns
spot(0, 0.298, 0.012, 0.03, -0.004, 2);                  // philtrum groove
ridge([[-0.15, 0.228], [-0.09, 0.243], [-0.03, 0.247], [0, 0.246], [0.03, 0.247], [0.09, 0.243], [0.15, 0.226]], 0.012, taper(-0.015, 0.05, 0.05), 1.5); // mouth line
ridge([[-0.14, 0.243], [-0.07, 0.259], [-0.02, 0.265], [0.02, 0.265], [0.07, 0.259], [0.14, 0.243]], 0.02, taper(0.009, 0.1, 0.1), 1.6); // upper lip, thin
ridge([[-0.13, 0.231], [-0.065, 0.22], [0, 0.215], [0.065, 0.22], [0.13, 0.231]], 0.026, taper(0.017, 0.12, 0.12), 1.6);  // lower lip
spot2(0.16, 0.222, 0.026, 0.02, -0.011, 1.5);            // mouth corners
spot(0, 0.165, 0.14, 0.035, -0.02, 2);                   // mentolabial sulcus
spot(0, 0.085, 0.13, 0.07, 0.016, 1.6);                  // chin

// --- cheeks
spot2(0.25, 0.49, 0.12, 0.065, 0.024, 1.8);              // cheekbones (malar)
spot2(0.30, 0.345, 0.14, 0.12, -0.02, 3);                // hollow cheeks
ridge2([[0.078, 0.343], [0.11, 0.30], [0.145, 0.25], [0.17, 0.205]], 0.013, taper(-0.012, 0.15, 0.3), 1.5); // nasolabial fold
ridge2([[0.098, 0.343], [0.13, 0.30], [0.165, 0.25], [0.19, 0.21]], 0.03, taper(0.008, 0.15, 0.3), 2);     // cheek side of the fold
spot(-0.195, 0.234, 0.014, 0.014, 0.012, 1.2);           // the mole on his right cheek

// --- neck
spot(0, -0.12, 0.045, 0.045, 0.016, 1.8);                // Adam's apple

// --- beard: a chin curtain along the jaw, no moustache
const beardZc = pchip([[0, 0.05], [0.5, 0.07], [0.9, 0.13], [1.2, 0.22], [1.45, 0.33], [1.6, 0.40]]);
const beardHalf = pchip([[0, 0.12], [0.5, 0.115], [0.9, 0.10], [1.2, 0.085], [1.45, 0.065], [1.6, 0.05]]);
const beardThick = pchip([[0, 0.028], [0.5, 0.027], [0.9, 0.024], [1.2, 0.016], [1.45, 0.010], [1.6, 0.007]]);
function beard(th, z) {
  const a = Math.abs(th);
  if (a > 1.6) return 0;
  const dz = (z - beardZc(a)) / beardHalf(a);
  if (Math.abs(dz) >= 1) return 0;
  const bare = (a < 0.33) ? smoothstep(0.17, 0.125, z) : 1;   // bare just under the lower lip
  const edge = bump(dz, 1.2);
  let w = 0;                                                  // wisps running down the beard
  for (let i = -6; i <= 6; i++) {
    const c = i * 0.23 + 0.07 * Math.sin(i * 2.1);
    w += bump((th - c) / 0.09, 2) * (0.5 + 0.5 * Math.cos(i * 1.7));
  }
  return beardThick(a) * edge * bare * (0.75 + 0.5 * w);
}

// --- hair: thick and unruly, swept toward his right, parted on his left
const hairlineF = pchip([[0, 0.83], [0.2, 0.835], [0.4, 0.845], [0.6, 0.845], [0.8, 0.82], [1.0, 0.76], [1.15, 0.70], [1.3, 0.64], [1.45, 0.60], [1.6, 0.56], [1.8, 0.50], [2.2, 0.45], [2.6, 0.41], [2.9, 0.38], [Math.PI, 0.37]]);
const hairline = (th) => hairlineF(Math.abs(th)) + 0.012 * Math.sin(th * 5.0 + 0.7) * smoothstep(1.4, 2.2, Math.abs(th))
  - 0.025 * bump((th + 0.45) / 0.45, 2) + 0.004 * Math.sin(th * 7.0 + 1.0) * smoothstep(1.2, 0.8, Math.abs(th));   // a mass of hair falls onto his right side of the forehead
const locks = [
  [[-0.75, 0.775], [-0.45, 0.795], [-0.15, 0.835]],
  [[-0.3, 0.80], [0.05, 0.835], [0.35, 0.86]],
  [[-1.0, 0.72], [-0.65, 0.81], [-0.25, 0.88], [0.15, 0.925]],
  [[-0.8, 0.66], [-0.4, 0.75], [0.0, 0.81]],
  [[0.35, 0.88], [0.75, 0.82], [1.05, 0.72]],
  [[0.5, 0.97], [0.95, 0.92], [1.3, 0.80]],
  [[-0.5, 0.97], [-0.15, 1.01], [0.3, 1.0]],
  [[-1.1, 0.90], [-0.75, 0.97], [-0.3, 1.0]],
  [[1.1, 0.90], [1.5, 0.80], [1.7, 0.64]],
  [[-1.3, 0.82], [-1.6, 0.72], [-1.75, 0.60]],
  [[2.0, 0.87], [2.4, 0.72], [2.6, 0.52]],
  [[-2.0, 0.87], [-2.4, 0.72], [-2.6, 0.52]],
  [[2.9, 0.92], [3.1, 0.72], [3.1, 0.52]],
  [[-2.9, 0.92], [-3.1, 0.72], [-3.1, 0.52]],
  [[-0.2, 0.93], [0.4, 0.96], [0.9, 0.93], [1.3, 0.86]],
  [[-1.5, 0.86], [-1.2, 0.95], [-0.7, 1.0], [-0.2, 1.02]],
  [[1.6, 0.72], [1.9, 0.82], [2.3, 0.86]],
];
function lockDist(th, z, L) {
  let best = Infinity;
  for (let i = 0; i < L.length - 1; i++) {
    const ax = L[i][0] * 0.3, az = L[i][1], dx = L[i + 1][0] * 0.3 - ax, dz = L[i + 1][1] - az;
    const t = clamp(((th * 0.3 - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(th * 0.3 - ax - dx * t, z - az - dz * t));
  }
  return best;
}
function hairLumps(th, z) {
  let h = 0;
  for (const L of locks) h += 0.02 * bump(lockDist(th, z, L) / 0.075, 1.5);
  {   // the parting on his left
    const pu = th * 0.3, ax = 0.3 * 0.3, az = 0.85, dx = 0.62 * 0.3 - ax, dz = 0.99 - az;
    const t = clamp(((pu - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    h -= 0.012 * bump(Math.hypot(pu - ax - dx * t, z - az - dz * t) / 0.03, 1.5);
  }
  return h * smoothstep(1.058, 1.03, z);
}
function hairMask(th, z) {
  const hl = hairline(th);
  const band = 0.07 + 0.04 * smoothstep(1.6, 2.6, Math.abs(th));      // the nape edge tapers over a longer band
  return smoothstep(hl - 0.02, hl + band, z);
}
function hair(th, z) {
  const a = Math.abs(th);
  const sb = 0.010 * smoothstep(0.30, 0.40, z) * smoothstep(0.64, 0.56, z) * bump((a - 1.38) / 0.22, 2);   // sideburn
  const m = hairMask(th, z);
  if (m <= 0) return sb;
  let h = 0.045;
  h += 0.012 * smoothstep(0.60, 0.92, z) * (1 - 0.7 * smoothstep(1.2, 2.4, a));   // a little more on top and in front
  h += 0.02 * bump((a - 1.25) / 0.6, 2) * bump((z - 0.72) / 0.17, 2);             // bushy over the ears
  return m * h * smoothstep(1.0, 0.94, z) + sb;   // the dome takes over at the crown
}
// The crown of the hair is an ellipsoidal cap: the radial hair thickness alone would leave the top flat.
// Its horizontal semi-axis is fitted per direction so the cap meets the hair surface at Z_J and rises to the apex.
const DOME = { zc: 0.78, B: 0.29, zj: 0.90 };
function hairDome(th, z, rj) {
  const dz = z - DOME.zc;
  if (Math.abs(dz) >= DOME.B) return 0;
  const A = rj / Math.sqrt(1 - Math.pow((DOME.zj - DOME.zc) / DOME.B, 2)) * (1 + 0.02 * bump((th + 0.7) / 0.9, 2));
  return A * Math.sqrt(1 - (dz * dz) / (DOME.B * DOME.B)) * smoothstep(0.84, DOME.zj, z);
}

// --- the collar of the coat sits on the neck part
function collar(th, z) {
  const a = Math.abs(th);
  const coat = 0.03 * smoothstep(-0.46, -0.41, z) * smoothstep(-0.27, -0.32, z) * smoothstep(0.55, 0.95, a);
  const shirt = 0.016 * smoothstep(-0.36, -0.33, z) * smoothstep(-0.23, -0.27, z) * smoothstep(0.15, 0.4, a);
  return coat + shirt;
}

function skin(th, z) {          // the head without the crown cap and the hair lumps
  let r = baseRadius(th, z);
  const u = th * RF;
  for (const f of feats) r += f(u, z);
  r += beard(th, z);
  r += hair(th, z);
  r += collar(th, z);
  return r;
}
function radius(th, z) {
  let r = skin(th, z);
  if (z > 0.80) r = smax(r, hairDome(th, z, skin(th, DOME.zj)), 0.02);
  r += hairLumps(th, z) * hairMask(th, z);
  return r;
}

// ---------------------------------------------------------------- head + neck sheet, crown loft
const HEAD_N = Number(process.env.HEAD_N || 232);   // points around
const HEAD_M = Number(process.env.HEAD_M || 108);   // rings
const SPLIT = 0.93;                                 // where the crown loft takes over

function zRings(M) {
  const spans = [[-0.46, -0.30, 1.0], [-0.30, -0.10, 0.6], [-0.10, 0.30, 1.6], [0.30, 0.66, 2.5], [0.66, 0.76, 1.2], [0.76, 0.90, 2.4], [0.90, SPLIT, 4.0]];
  const tot = spans.reduce((a, [p, q, d]) => a + (q - p) * d, 0);
  const zs = [];
  for (const [p, q, d] of spans) {
    const n = Math.max(1, Math.round((M - 1) * (q - p) * d / tot));
    for (let i = 0; i < n; i++) zs.push(p + (q - p) * i / n);
  }
  zs.push(SPLIT);
  return zs;
}
function headSheet() {
  const rows = [];
  for (const z of zRings(HEAD_M)) {
    const pts = [];
    for (let i = 0; i < HEAD_N; i++) {
      const th = -Math.PI + 2 * Math.PI * i / HEAD_N;
      const r = Math.max(0.012, radius(th, z));
      pts.push(`(${fmt(r * Math.sin(th))},${fmt(-r * Math.cos(th))},${fmt(z)})`);
    }
    rows.push(`[${pts.join(",")}]`);
  }
  return `head = sheet([${rows.join(",\n  ")}], t=0.006, closed=true) | smooth(angle=60)`;
}
function crownLoft() {
  const apex = DOME.zc + DOME.B;
  const zs = [];
  for (const d of [0.032, 0.026, 0.020, 0.016, 0.012, 0.006]) zs.push(SPLIT - d);
  for (let z = SPLIT; z < apex - 0.03; z += 0.009) zs.push(z);
  for (const d of [0.03, 0.022, 0.015, 0.009, 0.005, 0.002, 0.0006]) zs.push(apex - d);
  const secs = [];
  for (const z of zs) {
    // The sheet's skin is offset t/2 along the normal, which on a slope is more than t/2 measured radially.
    // The crown follows that skin, a hair proud of it so the sheet's top edge is buried; below the seam
    // the crown is sunk inside the sheet.
    const sink = 0.012 * smoothstep(SPLIT - 0.016, SPLIT - 0.024, z);
    const pts = [];
    for (let i = 0; i < 256; i++) {
      const th = -Math.PI + 2 * Math.PI * i / 256;
      const slope = (radius(th, z + 0.002) - radius(th, z - 0.002)) / 0.004;
      const off = 0.0036 * Math.sqrt(1 + slope * slope);
      const r = Math.max(0.01, radius(th, z) + Math.min(off, 0.012) - sink);
      pts.push(`(${fmt(r * Math.sin(th))},${fmt(-r * Math.cos(th))})`);
    }
    secs.push(`(${fmt(z)},[${pts.join(",")}])`);
  }
  return `crown = loft([${secs.join(",\n  ")}], segs=128) | smooth(angle=45)`;
}

// ---------------------------------------------------------------- ears
// Height field on a rectangular grid in the ear's plane, embedded under the skin of the head.
// a = toward the back (+Y), b = up (+Z). The ear's outline is a polar curve round the ear centre.
const EAR = { cy: 0.035, cz: 0.49, a0: -0.08, a1: 0.09, b0: -0.15, b1: 0.154, step: 0.0046 };
const earOutline = periodic([[0, 0.068], [30, 0.084], [60, 0.115], [90, 0.132], [120, 0.122], [150, 0.088], [180, 0.058], [210, 0.07], [240, 0.098], [270, 0.122], [300, 0.112], [330, 0.086]]);
const UNDER = -0.012;
// Relief is kept gentle (slopes near 45 degrees): a marble ear is simplified, and the shell check rejects steeper corrugation.
function earHeight(a, b) {
  const rho = Math.hypot(a, b);
  const phi = ((Math.atan2(b, a) * 180 / Math.PI) % 360 + 360) % 360;
  const ro = earOutline(phi);
  const rn = rho / ro, dOut = ro - rho;                     // dOut < 0 outside the ear
  if (dOut < -0.002) return UNDER;
  const ctr = smoothstep(0.0, 0.45, rn);                     // angular things fade out toward the centre
  let h = 0.016 * (1 - rn * rn) + 0.18 * a;                  // dome; the back edge stands out more than the front
  const helix = (phi <= 120 || phi >= 300) ? 1 : (phi <= 170) ? smoothstep(170, 120, phi) : (phi >= 250) ? smoothstep(250, 300, phi) : 0;   // rim: back and top only, none where the ear joins the cheek
  h += 0.014 * bump((dOut - 0.024) / 0.020, 2) * helix * ctr;                   // helix rim
  h -= 0.006 * bump((dOut - 0.042) / 0.016, 2) * helix * ctr;                   // scapha
  const anti = (phi >= 300 || phi <= 120) ? 1 : (phi <= 160) ? smoothstep(160, 120, phi) : (phi >= 260) ? smoothstep(260, 300, phi) : 0;
  h += 0.010 * bump((dOut - 0.060) / 0.020, 2) * anti * ctr;                    // antihelix
  h -= 0.022 * bump(Math.hypot((a + 0.006) / 0.034, b / 0.05), 1.5);            // concha bowl
  h += 0.008 * bump(Math.hypot((a + 0.038) / 0.014, (b - 0.002) / 0.02), 1.5);   // tragus
  h += 0.006 * bump(Math.hypot((a - 0.016) / 0.016, (b + 0.052) / 0.014), 1.5); // antitragus
  h += 0.006 * smoothstep(-0.055, -0.085, b) * ctr;                             // lobe, soft and full
  h = lerp(h, UNDER, smoothstep(0.03, 0.0, dOut));                              // ease under the skin at the outline
  return h;
}
function skinX(y, z) {                  // x of the head surface at (y, z) on the +x side
  let th = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const r = radius(th, z); th = Math.atan2(Math.sqrt(Math.max(1e-6, r * r - y * y)), -y); }
  return radius(th, z) * Math.sin(th);
}
function earSheet(name, side) {
  const rows = [];
  const na = Math.round((EAR.a1 - EAR.a0) / EAR.step), nb = Math.round((EAR.b1 - EAR.b0) / EAR.step);
  for (let j = 0; j <= nb; j++) {
    const b = EAR.b0 + (EAR.b1 - EAR.b0) * j / nb;
    const pts = [];
    for (let i = 0; i <= na; i++) {
      const a = EAR.a0 + (EAR.a1 - EAR.a0) * i / na;
      const y = EAR.cy + a, z = EAR.cz + b;
      const x = skinX(y, z) + earHeight(a, b);
      pts.push(`(${fmt(side * x)},${fmt(y)},${fmt(z)})`);
    }
    rows.push(`[${pts.join(",")}]`);
  }
  return `${name} = sheet([${rows.join(",\n  ")}], t=0.003, closed=false) | smooth(angle=80)`;
}

// ---------------------------------------------------------------- chest
const CHEST = { z0: -0.95, z1: -0.28 };
const chestBody = body({
  cy: 0.04,
  W: [[-0.95, 0.44], [-0.85, 0.56], [-0.75, 0.68], [-0.65, 0.74], [-0.58, 0.72], [-0.50, 0.60], [-0.42, 0.40], [-0.35, 0.27], [-0.28, 0.21]],
  F: [[-0.95, 0.26], [-0.85, 0.29], [-0.75, 0.31], [-0.65, 0.31], [-0.58, 0.30], [-0.50, 0.285], [-0.42, 0.255], [-0.35, 0.22], [-0.28, 0.19]],
  B: [[-0.95, 0.30], [-0.85, 0.33], [-0.75, 0.345], [-0.65, 0.345], [-0.58, 0.34], [-0.50, 0.325], [-0.42, 0.295], [-0.35, 0.27], [-0.28, 0.25]],
  n: [[-0.95, 2.3], [-0.75, 2.5], [-0.65, 2.6], [-0.50, 2.3], [-0.28, 2.1]],
});
const lapelEdge = pchip([[-0.92, 0.06], [-0.80, 0.10], [-0.65, 0.17], [-0.50, 0.23], [-0.35, 0.27], [-0.28, 0.29]]);
function chestRadius(th, z) {
  let r = chestBody(th, z);
  const x = r * Math.sin(th), front = Math.cos(th);   // 1 at the front, -1 at the back
  if (front > 0.15) {
    const xl = lapelEdge(z);
    const on = smoothstep(-0.95, -0.90, z) * smoothstep(-0.29, -0.34, z);
    for (const s of [-1, 1]) {
      const d = (x - s * xl) * s;                                   // distance outward from the lapel's inner edge
      r += 0.034 * on * smoothstep(-0.014, 0.004, d) * smoothstep(0.14, 0.09, d) * front;
    }
    r -= 0.010 * smoothstep(xl, xl - 0.03, Math.abs(x)) * front;    // the shirt and waistcoat sit a little lower
  }
  return r;
}
function chestLoft() {
  const secs = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const z = CHEST.z0 + (CHEST.z1 - CHEST.z0) * i / n;
    const pts = [];
    for (let k = 0; k < 360; k++) {
      const th = -Math.PI + 2 * Math.PI * k / 360;
      const r = chestRadius(th, z);
      pts.push(`(${fmt(r * Math.sin(th))},${fmt(0.04 - r * Math.cos(th))})`);
    }
    secs.push(`(${fmt(z)},[${pts.join(",")}])`);
  }
  return `chest = loft([${secs.join(",\n  ")}], segs=128) | smooth(angle=70)`;
}

// ---------------------------------------------------------------- base, tie, signature
function baseParts() {
  const out = [];
  const prof = [[0.42, -1.22], [0.42, -1.18], [0.40, -1.16], [0.37, -1.14], [0.36, -1.03], [0.38, -0.99], [0.41, -0.97], [0.42, -0.955], [0.42, -0.94]];
  out.push(`socle = revolve([${prof.map(([r, z]) => `(${fmt(r)},${fmt(z)})`).join(",")}], segs=96) | move(0,0.04,0) | smooth(angle=40)`);
  out.push(`plinth = box(1.16,0.86,0.10) | bevel(top_rim,0.012) | align(z,min,-1.32) | move(0,0.04,0) | smooth(angle=40)`);
  out.push(`_lobe = sphere(1) | scale(0.075,0.028,0.038)`);
  out.push(`tie = box(0.05,0.035,0.045) | bevel(all,0.008) | add(_lobe, at=(0.085,0,0)) | add(_lobe, at=(-0.085,0,0)) | move(0,-0.152,-0.275) | smooth(angle=60)`);
  out.push(`_btn = sphere(0.014) | scale(1,0.6,1)`);
  out.push(`buttons = _btn | move(0,-0.262,-0.52) | add(_btn, at=(0,-0.272,-0.62)) | add(_btn, at=(0,-0.276,-0.72)) | smooth(angle=60)`);
  out.push(`signature = text3d("Claude Mythos 5.1", height=0.062, depth=0.02) | rot(90,0,180) | align(x,center,0) | align(y,min,0.47) | align(z,min,-1.305)`);
  return out;
}

// ---------------------------------------------------------------- write
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lines = [];
  lines.push("# Abraham Lincoln, portrait bust in marble. Generated by make.mjs.");
  lines.push(headSheet());
  lines.push(crownLoft());
  lines.push(earSheet("ear_left", 1));
  lines.push(earSheet("ear_right", -1));
  lines.push(chestLoft());
  lines.push(...baseParts());
  fs.writeFileSync(OUT, lines.join("\n") + "\n");
  console.log("wrote", OUT, "rings", zRings(HEAD_M).length, "x", HEAD_N);
}
export { radius, baseRadius, hair, beard };
