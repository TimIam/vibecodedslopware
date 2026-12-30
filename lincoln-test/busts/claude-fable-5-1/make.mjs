// make.mjs — writes bust.sculta: a marble portrait bust of Abraham Lincoln.
// Claude Fable 5.1. Everything is computed here as numbers; Sculta builds all geometry.
//
// The head is a cylindrical height-field r(phi, z) around a vertical axis, written out as a
// closed `sheet` grid: a base skull profile per height, plus a stack of features (brow, deep eye
// sockets, the long nose, hollow cheeks, the wide thin mouth, the chin-curtain beard, hair) as
// displacements along the local surface normal. Ears are separate closed shells. A socle below.
//
//   node make.mjs            -> bust.sculta
//   OFF=hair,beard node ...  -> leave feature groups out (debugging)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const OFF = new Set((process.env.OFF || "").split(","));
const OUT = process.env.OUT || "bust.sculta";

// ---------- helpers ----------
const LN2 = Math.LN2;
const g = (u) => Math.exp(-u * u * LN2); // 1 at 0, 0.5 at |u|=1
const gp = (u, p) => Math.exp(-Math.pow(Math.abs(u), p) * LN2); // flatter top / crisper flanks for p > 2
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sstep = (x, a, w) => smooth((x - a + w) / (2 * w)); // 0 below a-w, 1 above a+w
const lerp = (a, b, t) => a + (b - a) * t;

// cubic interpolation through (x, y) control points (Catmull-Rom with monotone limiting)
function spline(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0]);
  return (x) => {
    const n = pts.length;
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (i < n - 2 && x > pts[i + 1][0]) i++;
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
    const h = p2[0] - p1[0];
    const t = (x - p1[0]) / h;
    let m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * h;
    let m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * h;
    const d = p2[1] - p1[1];
    if (d === 0) { m1 = 0; m2 = 0; } else {
      const a = m1 / d, b = m2 / d;
      if (a < 0) m1 = 0; if (b < 0) m2 = 0;
      const s = a * a + b * b;
      if (s > 9) { const tau = 3 / Math.sqrt(s); m1 = tau * a * d; m2 = tau * b * d; }
    }
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}

function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
  const L = vx * vx + vy * vy;
  const t = clamp(L > 0 ? (wx * vx + wy * vy) / L : 0, 0, 1);
  return [Math.hypot(px - (ax + t * vx), py - (ay + t * vy)), t];
}
// distance from a 2D point to a polyline, and the fraction along it (0..1)
function polyDist(px, py, poly) {
  let best = 1e9, bestT = 0, total = 0;
  const lens = [];
  for (let i = 0; i < poly.length - 1; i++) { const l = Math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1]); lens.push(l); total += l; }
  let acc = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const [d, t] = segDist(px, py, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
    if (d < best) { best = d; bestT = (acc + t * lens[i]) / total; }
    acc += lens[i];
  }
  return [best, bestT];
}
// distance from a 3D point to a 3D polyline, and the fraction along it
function polyDist3(P, poly) {
  let best = 1e9, bestT = 0, total = 0;
  const lens = [];
  for (let i = 0; i < poly.length - 1; i++) { lens.push(Math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1], poly[i + 1][2] - poly[i][2])); total += lens[i]; }
  let acc = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2];
    const wx = P[0] - a[0], wy = P[1] - a[1], wz = P[2] - a[2];
    const L = vx * vx + vy * vy + vz * vz;
    const t = clamp(L > 0 ? (wx * vx + wy * vy + wz * vz) / L : 0, 0, 1);
    const dd = Math.hypot(P[0] - (a[0] + t * vx), P[1] - (a[1] + t * vy), P[2] - (a[2] + t * vz));
    if (dd < best) { best = dd; bestT = (acc + t * lens[i]) / total; }
    acc += lens[i];
  }
  return [best, bestT];
}

// ---------- base skull profile (life size, metres; chin bottom near z = 0) ----------
// columns: z, cy (ring centre y), a (lateral half width), f (front depth), b (back depth), nf, nb
const P = [
  [0.245, 0.012, 0.0012, 0.0012, 0.0012, 2.0, 2.0],
  [0.238, 0.012, 0.030, 0.034, 0.040, 2.0, 2.0],
  [0.228, 0.012, 0.053, 0.058, 0.066, 2.0, 2.0],
  [0.215, 0.010, 0.067, 0.077, 0.084, 2.1, 2.0],
  [0.200, 0.006, 0.074, 0.087, 0.093, 2.1, 2.0],
  [0.185, 0.002, 0.077, 0.091, 0.098, 2.2, 2.0],
  [0.170, 0.000, 0.078, 0.092, 0.100, 2.2, 2.0],
  [0.155, 0.000, 0.076, 0.093, 0.101, 2.3, 2.0],
  [0.140, 0.000, 0.075, 0.093, 0.101, 2.4, 2.0],
  [0.125, 0.000, 0.076, 0.089, 0.100, 2.4, 2.0],
  [0.110, 0.000, 0.075, 0.088, 0.097, 2.4, 2.0],
  [0.095, 0.000, 0.073, 0.088, 0.093, 2.4, 2.0],
  [0.080, 0.000, 0.069, 0.087, 0.088, 2.4, 2.0],
  [0.065, 0.000, 0.064, 0.086, 0.082, 2.3, 2.0],
  [0.050, 0.000, 0.058, 0.086, 0.076, 2.3, 2.0],
  [0.035, 0.000, 0.054, 0.086, 0.070, 2.3, 2.0],
  [0.020, 0.000, 0.050, 0.086, 0.066, 2.3, 2.0],
  [0.005, 0.002, 0.046, 0.086, 0.062, 2.3, 2.0],
  [-0.010, 0.004, 0.043, 0.084, 0.060, 2.3, 2.0],
  [-0.025, 0.006, 0.041, 0.078, 0.058, 2.3, 2.0],
  [-0.035, 0.010, 0.043, 0.064, 0.057, 2.2, 2.0],
  [-0.045, 0.013, 0.044, 0.054, 0.056, 2.1, 2.0],
  [-0.060, 0.014, 0.045, 0.050, 0.055, 2.0, 2.0],
  [-0.072, 0.014, 0.047, 0.052, 0.055, 2.0, 2.0],
  [-0.084, 0.013, 0.054, 0.056, 0.058, 2.1, 2.1],
  [-0.096, 0.012, 0.070, 0.061, 0.062, 2.4, 2.4],
  [-0.110, 0.010, 0.090, 0.066, 0.066, 2.8, 2.8],
  [-0.130, 0.008, 0.106, 0.070, 0.070, 3.2, 3.2],
  [-0.165, 0.008, 0.112, 0.072, 0.072, 3.4, 3.4],
];
const col = (k) => spline(P.map((r) => [r[0], r[k]]));
const CY = col(1), A = col(2), F = col(3), B = col(4), NF = col(5), NB = col(6);
const Z_TOP = 0.245, Z_BOT = -0.165;

// superellipse radius at angle phi (0 = front/-Y, +pi/2 = +X = Lincoln's left)
function baseR(phi, z) {
  const a = A(z);
  const front = Math.abs(phi) < Math.PI / 2;
  const d = front ? F(z) : B(z);
  const n = front ? NF(z) : NB(z);
  const c = Math.abs(Math.cos(phi)), s = Math.abs(Math.sin(phi));
  return 1 / Math.pow(Math.pow(s / a, n) + Math.pow(c / d, n), 1 / n);
}
function basePoint(phi, z) { const r0 = baseR(phi, z); return [r0 * Math.sin(phi), CY(z) - r0 * Math.cos(phi), z]; }

// ---------- features: displacement along the local normal, in (s, z) surface coordinates ----------
const RS = 0.086; // arc radius: s = phi * RS (metres of lateral surface distance from the midline)

// nose: ridge height above the face and half-width, by height
const nose_h = spline([[0.146, 0], [0.136, 0.001], [0.128, 0.004], [0.117, 0.010], [0.104, 0.017], [0.092, 0.023], [0.082, 0.028], [0.074, 0.032], [0.068, 0.033], [0.063, 0.028], [0.060, 0.016], [0.057, 0.005], [0.054, 0]]);
const nose_w = spline([[0.146, 0.0075], [0.128, 0.0065], [0.112, 0.0068], [0.095, 0.0078], [0.080, 0.0090], [0.070, 0.0105], [0.064, 0.0110], [0.058, 0.0100], [0.052, 0.0085]]);

// beard edges, z as a function of |s|
const beardTop = spline([[0, 0.017], [0.020, 0.020], [0.035, 0.027], [0.050, 0.038], [0.065, 0.050], [0.080, 0.064], [0.090, 0.080], [0.100, 0.098], [0.106, 0.106]]);
const beardBot = spline([[0, -0.027], [0.025, -0.024], [0.045, -0.012], [0.065, 0.008], [0.080, 0.030], [0.090, 0.052], [0.100, 0.082], [0.106, 0.106]]);
// hairline, z as a function of |phi|
const hairline = spline([[0, 0.171], [0.25, 0.174], [0.55, 0.181], [0.80, 0.176], [1.05, 0.160], [1.25, 0.147], [1.45, 0.142], [1.65, 0.138], [1.95, 0.126], [2.40, 0.105], [2.85, 0.090], [Math.PI, 0.086]]);

const beardTopPoly = [], beardBotPoly = [], hairPoly = [];
for (let a = 0; a <= 0.106 + 1e-9; a += 0.002) { beardTopPoly.push([a, beardTop(a)]); beardBotPoly.push([a, beardBot(a)]); }
for (let p = 0; p <= Math.PI + 1e-9; p += 0.05) hairPoly.push([p * RS, hairline(p)]);

// the parting, on his right
const partingPoly = [[-0.30, 0.176], [-0.29, 0.195], [-0.27, 0.215], [-0.25, 0.232], [-0.22, 0.241]].map(([p, z]) => basePoint(p, z));

// locks of hair: ridges along paths over the skull, [path in (phi, z), amplitude, half width]
const lockPaths = [
  // swept from the parting across the forehead to his left
  [[[-0.26, 0.180], [0.00, 0.190], [0.30, 0.196], [0.60, 0.190], [0.90, 0.176], [1.10, 0.160]], 0.0040, 0.0070],
  [[[-0.27, 0.200], [0.05, 0.210], [0.45, 0.212], [0.85, 0.200], [1.20, 0.182], [1.45, 0.160]], 0.0036, 0.0070],
  [[[-0.28, 0.222], [0.20, 0.230], [0.70, 0.226], [1.20, 0.208], [1.60, 0.186], [1.90, 0.160]], 0.0034, 0.0075],
  [[[-0.20, 0.238], [0.40, 0.243], [1.00, 0.236], [1.60, 0.215], [2.10, 0.185], [2.40, 0.150]], 0.0030, 0.0080],
  // the shorter sweep to his right of the parting
  [[[-0.34, 0.180], [-0.60, 0.190], [-0.90, 0.186], [-1.20, 0.168], [-1.40, 0.150]], 0.0038, 0.0068],
  [[[-0.36, 0.200], [-0.70, 0.212], [-1.05, 0.204], [-1.40, 0.184], [-1.70, 0.160]], 0.0034, 0.0070],
  [[[-0.34, 0.222], [-0.75, 0.232], [-1.20, 0.224], [-1.65, 0.200], [-2.00, 0.170], [-2.30, 0.140]], 0.0032, 0.0075],
  [[[-0.25, 0.240], [-0.80, 0.243], [-1.40, 0.232], [-1.95, 0.208], [-2.40, 0.175], [-2.70, 0.140]], 0.0030, 0.0080],
  // down the back
  [[[2.30, 0.235], [2.45, 0.200], [2.60, 0.160], [2.70, 0.120], [2.75, 0.095]], 0.0032, 0.0075],
  [[[2.80, 0.238], [2.90, 0.200], [3.00, 0.160], [3.05, 0.120], [3.08, 0.095]], 0.0030, 0.0075],
  [[[-2.30, 0.236], [-2.45, 0.200], [-2.60, 0.160], [-2.70, 0.120], [-2.75, 0.095]], 0.0032, 0.0075],
  [[[-2.80, 0.238], [-2.90, 0.200], [-3.00, 0.160], [-3.05, 0.120], [-3.08, 0.095]], 0.0030, 0.0075],
  [[[1.95, 0.225], [2.05, 0.195], [2.20, 0.160], [2.35, 0.125], [2.45, 0.100]], 0.0032, 0.0070],
  [[[-1.95, 0.228], [-2.05, 0.195], [-2.20, 0.160], [-2.35, 0.125], [-2.45, 0.100]], 0.0032, 0.0070],
  // over the ears, down to the sideburns
  [[[1.45, 0.190], [1.55, 0.170], [1.70, 0.150], [1.85, 0.135]], 0.0030, 0.0065],
  [[[-1.45, 0.192], [-1.55, 0.170], [-1.70, 0.150], [-1.85, 0.135]], 0.0030, 0.0065],
  [[[1.15, 0.172], [1.28, 0.156], [1.36, 0.140]], 0.0028, 0.0060],
  [[[-1.15, 0.174], [-1.28, 0.158], [-1.36, 0.142]], 0.0028, 0.0060],
].map(([path, amp, w]) => [path.map(([p, z]) => basePoint(p, z)), amp * 1.5, w * 1.25]);

// tufts in the beard: [s, z, size, amplitude], scattered by a hash
const tufts = [];
{
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 70; i++) {
    const ts = (rnd() * 2 - 1) * 0.11;
    const tz = -0.03 + rnd() * 0.17;
    tufts.push([ts, tz, 0.0045 + rnd() * 0.004, (rnd() - 0.35) * 0.0040]);
  }
}
function features(phi, z) {
  if (OFF.has("all")) return 0;
  const P0 = basePoint(phi, z);
  const s = phi * RS;
  const as = Math.abs(s);
  const side = s < 0 ? -1 : 1; // -1 = Lincoln's right (x<0), +1 = his left
  let d = 0;

  if (!OFF.has("brow")) {
    // --- forehead and brow ---
    d += 0.0035 * g((as - 0.030) / 0.025) * g((z - 0.162) / 0.022); // frontal eminences
    d += 0.0025 * g(as / 0.016) * g((z - 0.150) / 0.030); // central forehead fullness
    // brow ridge (supraorbital), strongest over the eyes, with the glabella
    d += 0.0055 * g((as - 0.030) / 0.028) * g((z - 0.140) / 0.010) * (1 - sstep(as, 0.062, 0.010));
    d += 0.0040 * g(as / 0.010) * g((z - 0.135) / 0.010); // glabella
    // eyebrows: thick ridges, sloping down toward the temples
    {
      const zb = 0.1330 - 0.0045 * clamp((as - 0.018) / 0.030, 0, 1) + (side > 0 ? 0.0015 : 0);
      d += 0.0036 * g((z - zb) / 0.0034) * sstep(as, 0.010, 0.006) * (1 - sstep(as, 0.052, 0.008));
    }
    // frown furrows between the brows
    d -= 0.0020 * g((as - 0.0055) / 0.0022) * g((z - 0.135) / 0.009);
    // forehead furrows: soft folds that follow the arch of the brow
    for (const [zf, k] of [[0.151, 0], [0.160, 1]]) { const zz = zf - 0.004 * Math.pow(as / 0.045, 2) + 0.0012 * Math.sin(s * 110 + k * 2); d -= 0.0014 * g((z - zz) / 0.0024) * g(as / 0.036) * (0.7 + 0.3 * Math.cos(s * 160 + k)); }
    // temples
    d -= 0.0045 * g((as - 0.078) / 0.018) * g((z - 0.140) / 0.024);
  }

  if (!OFF.has("eyes")) {
    // --- eyes: deep set, hooded, the outer corners drooping; his left eye sits a little higher ---
    for (const sd of [-1, 1]) {
      const ex = sd * 0.0305;
      const ez = 0.1185 + (sd > 0 ? 0.0022 : 0);
      const u = s - ex;
      const w = z - ez - 0.10 * (u * sd); // tilt: outer corner lower
      d -= 0.0105 * g(u / 0.023) * g((w - 0.001) / 0.015); // socket: a broad basin
      d += 0.0080 * g(Math.hypot(u, w * 1.3) / 0.0150); // eyeball: a wide, shallow dome
      const al = Math.sqrt(Math.max(0, 1 - Math.pow(u / 0.0135, 2))); // almond
      const zu = 0.0052 * al, zl = -0.0040 * al; // lid edges
      const inside = sstep(w, zl, 0.0013) * (1 - sstep(w, zu, 0.0013)) * sstep(al, 0.15, 0.1);
      d -= 0.0014 * inside; // the ball sits back under the lids
      d += 0.0028 * g((w - zu - 0.0018) / 0.0020) * sstep(al, 0.05, 0.05) * (1 - sstep(Math.abs(u), 0.0165, 0.003)); // upper lid, heavy
      d += 0.0022 * g((w - zu - 0.0062) / 0.0032) * g(u / 0.015); // the fold above the lid
      d += 0.0012 * g((w - zl + 0.0013) / 0.0013) * sstep(al, 0.05, 0.05); // lower lid
      d += 0.0030 * g(u / 0.015) * g((w + 0.0115) / 0.0045); // bag under the eye
      d -= 0.0018 * g(u / 0.016) * g((w + 0.018) / 0.0030); // groove beneath the bag
      d -= 0.0012 * g(Math.hypot(u, w + 0.0005) / 0.0042) * inside; // iris
      d -= 0.0012 * g(Math.hypot(u, w + 0.0005) / 0.0018) * inside; // pupil
      d -= 0.0010 * g((u - sd * 0.0215) / 0.0035) * g((w + 0.001) / 0.006); // outer corner line
    }
  }

  if (!OFF.has("nose")) {
    const h = nose_h(z), w = nose_w(z);
    d += h * gp(s / w, 2.4);
    for (const sd of [-1, 1]) {
      d += 0.0090 * g((s - sd * 0.0145) / 0.0080) * g((z - 0.0650) / 0.0066); // alae
      d -= 0.0030 * g((s - sd * 0.0230) / 0.0040) * g((z - 0.0615) / 0.0070); // alar crease
    }
  }

  if (!OFF.has("cheeks")) for (const sd of [-1, 1]) {
    const shrink = sd > 0 ? 0.93 : 1.0; // his left side slightly smaller
    d += 0.0062 * g((s - sd * 0.057 * shrink) / 0.021) * g((z - 0.099) / 0.017); // cheekbone
    d -= 0.0090 * g((s - sd * 0.055 * shrink) / 0.020) * g((z - 0.063) / 0.021); // hollow
    { const [dd] = polyDist(s, z, [[sd * 0.018, 0.058], [sd * 0.027, 0.044], [sd * 0.034, 0.030]]); d -= 0.0028 * g(dd / 0.0058); } // nasolabial fold
    { const [dd] = polyDist(s, z, [[sd * 0.050, 0.086], [sd * 0.048, 0.065], [sd * 0.045, 0.045], [sd * 0.043, 0.034]]); d -= 0.0022 * g(dd / 0.0065); } // the long cheek crease
  }
  // mole on his right cheek, below the corner of the mouth
  d += 0.0020 * g((s + 0.041) / 0.0028) * g((z - 0.028) / 0.0028);

  if (!OFF.has("mouth")) {
    const corner = clamp(as / 0.031, 0, 1);
    const zl = 0.0330 - 0.0030 * corner * corner + (s > 0 ? -0.0010 * corner : 0); // mouth line
    d -= 0.0028 * g((z - zl) / 0.0022) * (1 - sstep(as, 0.031, 0.004)) * (0.9 + 0.3 * corner);
    d += 0.0016 * g((as - 0.036) / 0.006) * g((z - zl + 0.001) / 0.006); // pads beside the corners of the mouth
    d += 0.0026 * g((z - zl - 0.0036) / 0.0030) * (1 - sstep(as, 0.027, 0.006)); // upper lip
    d += 0.0052 * g((z - zl + 0.0050) / (0.0030 + 0.0020 * g(as / 0.012))) * g(as / 0.024); // lower lip, full in the middle
    d -= 0.0030 * g((z - 0.0185) / 0.0038) * g(as / 0.019); // mentolabial sulcus
    d += 0.0010 * g((as - 0.0055) / 0.0022) * g((z - 0.046) / 0.009); // philtrum ridges
    d -= 0.0008 * g(as / 0.0025) * g((z - 0.046) / 0.009);
  }
  d += 0.0060 * g(as / 0.019) * g((z - 0.006) / 0.013); // chin

  if (!OFF.has("beard")) {
    // mask from the signed distance to the beard's edges, measured in the surface plane
    const [dt] = polyDist(as, z, beardTopPoly), [db] = polyDist(as, z, beardBotPoly);
    const inside = as < 0.106 && z > beardBot(as) && z < beardTop(as);
    const sd = (inside ? 1 : -1) * Math.min(dt, db) + 0.0025 * Math.sin(as * 260 + 1.0) * (db < dt ? 1 : 0.3); // a ragged lower edge
    const m = smooth((sd + 0.006) / 0.012);
    if (m > 0) {
      let amp = 0.0065 + 0.0040 * g(as / 0.035); // fuller at the chin
      // locks fanning down from the corners of the mouth, carved as broad soft ridges
      const fan = s * (1 + 0.6 * clamp((0.05 - z) / 0.08, 0, 1)); // strands spread a little as they hang lower
      amp += 0.0009 * Math.cos(fan * 420 + 1.2 * Math.sin(z * 70 + s * 30));
      for (const [ts, tz, tw, ta] of tufts) amp += ta * g(Math.hypot(s - ts, (z - tz) * 0.8) / tw);
      d += amp * m;
    }
  }

  if (!OFF.has("hair")) {
    const ap = Math.abs(phi);
    const hl = hairline(ap);
    const [dh] = polyDist(ap * RS, z, hairPoly);
    const sd = (z > hl ? 1 : -1) * dh;
    const m = smooth((sd + 0.006) / 0.012);
    if (m > 0) {
      const base = 0.0105;
      // thinner right at the hairline, full a couple of centimetres in; a little less at the nape
      let amp = base - 0.0060 * (1 - smooth(sd / 0.024)) - 0.0020 * clamp((ap - 1.6) / 1.5, 0, 1);
      { const [dp] = polyDist3(P0, partingPoly); amp -= 0.0060 * g(dp / 0.0070) * smooth((z - hl - 0.004) / 0.012); } // the parting
      for (const [path, la, lw] of lockPaths) { const [dd, t] = polyDist3(P0, path); amp += la * g(dd / lw) * (0.6 + 0.4 * Math.sin(t * 9.0 + la * 1000)); }
      amp += 0.0006 * Math.sin(P0[0] * 430 + P0[2] * 150) * Math.sin(P0[1] * 310 - P0[2] * 90); // a little unevenness
      amp += 0.0030 * Math.sin(P0[0] * 95 + 0.7) * Math.sin(P0[1] * 80 + P0[2] * 60); // broad unevenness
      amp += 0.0050 * g(Math.hypot(P0[0] + 0.012, P0[1] - 0.045, P0[2] - 0.232) / 0.016); // a tuft standing up at the back of the crown
      // the rings shrink to a point at the crown: everything there must be uniform
      const polefade = smooth((0.239 - z) / 0.014);
      amp = base + (amp - base) * polefade;
      d += amp * m;
    }
    // sideburns down in front of the ears, joining the beard
    d += 0.0045 * g((ap - 1.30) / 0.16) * sstep(z, 0.072, 0.012) * (1 - sstep(z, 0.150, 0.010));
  }

  // --- neck ---
  d += 0.0050 * g(s / 0.011) * g((z + 0.062) / 0.011); // Adam's apple
  d += 0.0020 * g((z + 0.075) / 0.028) * g((as - 0.028) / 0.012); // sternocleidomastoids
  d -= 0.0022 * g((z + 0.100) / 0.006) * g(as / 0.025); // pit of the neck

  return d;
}

// ---------- head grid ----------
function phiSamples(nCentre, nSide, nBack) {
  // densest across the features (|phi| < 0.62), medium to the ears (1.35), sparse round the back
  const out = [];
  const c = 0.62, lim = 1.35;
  for (let i = 0; i < nCentre; i++) out.push(-c + (2 * c) * (i + 0.5) / nCentre);
  for (let i = 0; i < nSide; i++) { const t = (i + 0.5) / nSide; out.push(c + (lim - c) * t); out.push(-c - (lim - c) * t); }
  const backSpan = 2 * Math.PI - 2 * lim;
  for (let i = 0; i < nBack; i++) out.push(lim + backSpan * (i + 0.5) / nBack);
  return out.map((p) => (p > Math.PI ? p - 2 * Math.PI : p)).sort((a, b) => a - b);
}
function zSamples() {
  const segs = [[Z_BOT, -0.045, 14], [-0.045, 0.020, 30], [0.020, 0.150, 90], [0.150, 0.190, 22], [0.190, Z_TOP, 24]];
  const out = [];
  for (const [z0, z1, n] of segs) for (let i = 0; i < n; i++) out.push(z0 + (z1 - z0) * i / n);
  out.push(Z_TOP);
  return out;
}
const PHI = phiSamples(66, 19, 64);
const ZS = zSamples();

function surfacePoint(phi, z) {
  const r0 = baseR(phi, z);
  // displacement direction: radial over the face and neck, tilting up toward the crown so the
  // hair on top rises instead of widening (a tilted normal on steep slopes would let rows cross)
  const beta = smooth((z - 0.198) / (Z_TOP - 0.198)) * (Math.PI / 2);
  const nr = Math.cos(beta), nz = Math.sin(beta);
  const d = features(phi, z);
  const r = r0 + d * nr;
  const zz = z + d * nz;
  const cy = CY(z);
  return [r * Math.sin(phi), cy - r * Math.cos(phi), zz];
}

const fmt = (v) => (Math.abs(v) < 5e-6 ? "0" : v.toFixed(5).replace(/\.?0+$/, ""));
const lines = [];
lines.push("# Abraham Lincoln, marble portrait bust. Written by make.mjs. Z up, face toward -Y.");
lines.push("units(\"m\")");
{
  const rows = [];
  for (const z of ZS) {
    const pts = PHI.map((phi) => { const [x, y, zz] = surfacePoint(phi, z); return `(${fmt(x)},${fmt(y)},${fmt(zz)})`; });
    rows.push(`[${pts.join(",")}]`);
  }
  lines.push(`head = sheet([${rows.join(",\n")}], t=0.0006, closed=true) | smooth(angle=50)`);
}

// ---------- ears ----------
function earRelief(rho, a, v) {
  // relief on the outer face of the ear: rho 0..1 across the plate, a: 0 = front, pi/2 = up
  const ca = Math.cos(a), sa = Math.sin(a);
  let h = 0;
  const lobe = smooth((-v - 0.45) / 0.3); // the lobe below: soft, no rim
  const back = smooth((-ca + 0.1) / 0.5); // back half
  h += 0.0050 * g((rho - 0.86) / 0.12) * (1 - lobe) * (ca > 0 ? smooth((sa - 0.05) / 0.4) : 1); // helix: rolled rim over the top and down the back
  h -= 0.0018 * g((rho - 0.66) / 0.09) * (1 - lobe) * (ca > 0 ? smooth((sa - 0.1) / 0.4) : 1); // scaphoid groove inside the rim
  h += 0.0036 * g((rho - 0.50) / 0.11) * back * (1 - lobe); // antihelix ridge
  h -= 0.0040 * (1 - sstep(rho, 0.36, 0.16)) * (1 - lobe); // concha bowl
  h += 0.0042 * g((rho - 0.46) / 0.16) * g(a / 0.45) * smooth(ca / 0.3) * (1 - lobe); // tragus, the knob at the front
  h += 0.0020 * lobe * (1 - rho * rho); // lobe fullness
  return h;
}
function earGrid(sideSign) {
  // the ear is a closed flattened shell: rings stacked up its own axis, relief pressed into the outer face
  const nA = 36, nV = 44;
  const W = 0.0190, H = 0.0340, T = 0.0046; // half width (front-back), half height, half thickness
  // front and back edges of the silhouette, as multiples of the ellipse width, by height v
  const frontEdge = spline([[-1, 0.70], [-0.6, 0.80], [-0.2, 0.95], [0.3, 1.0], [0.7, 0.95], [1, 0.85]]);
  const backEdge = spline([[-1, 0.75], [-0.6, 0.85], [-0.2, 0.98], [0.3, 1.08], [0.7, 1.08], [1, 0.95]]);
  // distance from the relief centre to the plate edge in that direction (normalised plate coordinates)
  const outlineR = (px, pz) => { const L = Math.hypot(px, pz); if (L < 1e-9) return 1; const ux = px / L, uz = pz / L; const cx0 = -0.12, cz0 = -0.06; // walk out until outside the unit disk
    let lo = 0, hi = 2.5; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; const x = cx0 + ux * m, z = cz0 + uz * m; if (x * x + z * z < 1) lo = m; else hi = m; } return lo; };
  const rows = [];
  for (let j = 0; j < nV; j++) {
    const v = -1 + 2 * j / (nV - 1);
    const Z = v * H;
    const prof = Math.sqrt(Math.max(0, 1 - v * v));
    const yf = -W * prof * frontEdge(v), yb = W * prof * backEdge(v);
    const yc = (yf + yb) / 2, wy = Math.max(0.0006, (yb - yf) / 2);
    const tx = Math.max(0.0007, T * Math.sqrt(prof));
    const pts = [];
    for (let i = 0; i < nA; i++) {
      const psi = (i / nA) * 2 * Math.PI; // 0 = outward (lateral)
      const cp = Math.cos(psi), sp = Math.sin(psi);
      let X = tx * cp;
      const Y = yc - wy * sp; // psi = pi/2 -> front (-Y)
      const eta = (Y - yc) / wy; // -1 back .. 1 front, hmm: sp=1 -> eta=-1 -> Y front
      const px = -eta * prof - 0.12, pz = v + 0.06; // relief centred a little toward the front and down
      const rho = Math.min(1, Math.hypot(px, pz) / outlineR(px, pz));
      const a = Math.atan2(pz, px); // 0 = front, pi/2 = up
      const fade = Math.pow(Math.max(0, cp), 1.2) * smooth((0.96 - Math.abs(v)) / 0.10); // outer face only, none at the poles
      X += earRelief(rho, a, v) * fade;
      pts.push([X, Y, Z]);
    }
    rows.push(pts);
  }
  // place against the side of the skull: local X = lateral (outward), Y = front/back, Z = up.
  // The back of the ear stands off the head; the top leans back.
  const tiltOut = (-14 * Math.PI) / 180, leanBack = (15 * Math.PI) / 180;
  const cy = 0.017, cz = 0.100;
  const phiEar = Math.PI / 2 + Math.atan2(cy, 0.075);
  const cx = sideSign * (baseR(phiEar, cz) * Math.sin(phiEar) + 0.0050);
  const out = rows.map((pts) => pts.map(([x0, y0, z0]) => {
    let x = x0, y = y0, z = z0;
    const y1 = y * Math.cos(leanBack) + z * Math.sin(leanBack);
    const z1 = z * Math.cos(leanBack) - y * Math.sin(leanBack);
    y = y1; z = z1;
    const x2 = x * Math.cos(tiltOut) - y * Math.sin(tiltOut);
    const y2 = y * Math.cos(tiltOut) + x * Math.sin(tiltOut);
    x = x2; y = y2;
    return `(${fmt(cx + sideSign * x)},${fmt(cy + y)},${fmt(cz + z)})`;
  }));
  return `sheet([${out.map((r) => `[${r.join(",")}]`).join(",\n")}], t=0.0004, closed=true) | smooth(angle=50)`;
}
{ const top = surfacePoint(0, Z_TOP); lines.push(`crown = sphere(0.006) | move(${fmt(top[0])}, ${fmt(top[1])}, ${fmt(top[2] - 0.0055)})`); } // caps the pin-hole where the grid closes
lines.push(`ear_left = ${earGrid(1)}`);
lines.push(`ear_right = ${earGrid(-1)}`);

// ---------- socle ----------
const SOC_TOP = -0.150, SOC_BOT = -0.275;
const socW = 0.230, socD = 0.180, socCy = 0.004;
lines.push(`socle = box(${socW}, ${socD}, ${(SOC_TOP - SOC_BOT).toFixed(4)}) | bevel(all, 0.006) | move(0, ${socCy}, ${((SOC_TOP + SOC_BOT) / 2).toFixed(4)})`);
lines.push(`plinth = box(0.260, 0.208, 0.022) | bevel(top_rim, 0.004, segs=2) | move(0, ${socCy}, ${(SOC_BOT - 0.009).toFixed(4)})`);

// ---------- signature: raised letters on the back of the socle, readable from behind ----------
const backY = socCy + socD / 2;
lines.push(`signature = text3d("Claude Fable 5.1", height=0.0125, depth=0.004) | rot(90,0,0) | rot(0,0,180) | move(0, ${(backY - 0.0012).toFixed(4)}, ${(SOC_BOT + 0.052).toFixed(4)})`);

writeFileSync(join(here, OUT), lines.join("\n") + "\n");
console.log(`wrote ${OUT}: head grid ${PHI.length} x ${ZS.length}`);
