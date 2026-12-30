// make.mjs - computes the numbers for bust.sculta (a marble bust of Abraham Lincoln).   node make.mjs
//
// All geometry is made by Sculta. This script only does arithmetic: it describes the head and the coat as a
// hand-written field (rounded masses blended together, cut and raised for each feature of the face), finds
// where rays from the axis of the bust meet that field, and writes those points as the grids of two sheet()
// calls, which Sculta thickens into shells, thins with decimate() and smooths. Nothing is loaded or scanned;
// every number below was chosen by looking at Sculta's renders of the result.
import fs from "node:fs";

// Small signed-distance toolkit. Everything here only computes numbers; Sculta makes the geometry.
const D2R = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = k - Math.abs(a - b); return h <= 0 ? (a < b ? a : b) : (a < b ? a : b) - h * h * 0.25 / k; };
const smax = (a, b, k) => -smin(-a, -b, k);

// rotation matrix from Euler degrees, applied as Rz*Ry*Rx (local -> world)
function rotM(rx, ry, rz) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R), cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R), cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
          sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
          -sy, cy * sx, cy * cx];
}
// ellipsoid (centre, radii, optional rotation)
function ell(cx, cy, cz, rx, ry, rz, rot) {
  const ix = 1 / rx, iy = 1 / ry, iz = 1 / rz, mn = Math.min(rx, ry, rz);
  const R = rot ? rotM(rot[0], rot[1], rot[2]) : null;
  return (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (R) { const qx = R[0] * px + R[3] * py + R[6] * pz, qy = R[1] * px + R[4] * py + R[7] * pz, qz = R[2] * px + R[5] * py + R[8] * pz; px = qx; py = qy; pz = qz; }
    const ax = px * ix, ay = py * iy, az = pz * iz, k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    if (k0 < 1e-6) return -mn;
    const bx = ax * ix, by = ay * iy, bz = az * iz, k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k0 * (k0 - 1) / k1;
  };
}
const sph = (cx, cy, cz, r) => (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;
// round cone between a (radius r1) and b (radius r2)
function rcone(a, r1, b, r2) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  if (a2 <= 0) { return r1 > r2 ? sph(a[0], a[1], a[2], r1) : sph(b[0], b[1], b[2], r2); }
  return (x, y, z) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
    const vx = pax * l2 - bax * yy, vy = pay * l2 - bay * yy, vz = paz * l2 - baz * yy;
    const x2 = vx * vx + vy * vy + vz * vz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}
// chain of round cones through points [[x,y,z,r],...]
function chain(pts) {
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) segs.push(rcone(pts[i], pts[i][3], pts[i + 1], pts[i + 1][3]));
  return (x, y, z) => { let d = 1e9; for (let i = 0; i < segs.length; i++) { const v = segs[i](x, y, z); if (v < d) d = v; } return d; };
}
// rounded box
function rbox(cx, cy, cz, hx, hy, hz, r, rot) {
  const R = rot ? rotM(rot[0], rot[1], rot[2]) : null;
  return (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    if (R) { const qx = R[0] * px + R[3] * py + R[6] * pz, qy = R[1] * px + R[4] * py + R[7] * pz, qz = R[2] * px + R[5] * py + R[8] * pz; px = qx; py = qy; pz = qz; }
    const dx = Math.abs(px) - hx + r, dy = Math.abs(py) - hy + r, dz = Math.abs(pz) - hz + r;
    const ox = Math.max(dx, 0), oy = Math.max(dy, 0), oz = Math.max(dz, 0);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(dx, dy, dz), 0) - r;
  };
}
// cheap smooth pseudo-noise in [-1,1]
function wob(x, y, z) {
  return (Math.sin(x * 1.31 + 1.7 * Math.sin(y * 0.93 + 0.4) + 0.3) + Math.sin(y * 1.57 + 1.9 * Math.sin(z * 1.11 + 1.3) + 2.1) + Math.sin(z * 1.43 + 1.5 * Math.sin(x * 0.87 + 2.2) + 4.0)) / 3;
}
// catmull-rom style smooth piecewise curve through (t,v) knots (monotone cubic hermite, clamped ends)
function curve(knots) {
  const n = knots.length;
  return (t) => {
    if (t <= knots[0][0]) return knots[0][1];
    if (t >= knots[n - 1][0]) return knots[n - 1][1];
    let i = 0; while (t > knots[i + 1][0]) i++;
    const t0 = knots[i][0], t1 = knots[i + 1][0], v0 = knots[i][1], v1 = knots[i + 1][1];
    const h = t1 - t0, s = (t - t0) / h;
    const m0 = i > 0 ? (v1 - knots[i - 1][1]) / (t1 - knots[i - 1][0]) : (v1 - v0) / h;
    const m1 = i + 2 < n ? (knots[i + 2][1] - v0) / (knots[i + 2][0] - t0) : (v1 - v0) / h;
    const s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * h * m1;
  };
}

// =====================================================================================
// HEAD.  Head frame, centimetres: +x = his left (viewer's right), -y = front, +z = up.
// Origin: midline, the plane of the ear canals, the level of the pupils.
// =====================================================================================
const P = (x, y, z, r) => [x, y, z, r];
const LR = [1, -1];

function buildHead() {
  // ---- bone and flesh -------------------------------------------------------------
  const cran = ell(0, 0.8, 3.4, 7.35, 9.6, 8.1);
  const frontal = ell(0, -4.65, 3.3, 5.6, 4.55, 4.9);
  const mid = ell(0, -4.3, -2.7, 5.45, 4.9, 5.0);
  const muz = ell(0, -6.4, -7.1, 2.9, 3.45, 2.8);
  const chin = ell(0, -8.0, -10.8, 2.05, 1.8, 1.7);
  const floor = ell(0, -3.6, -10.2, 3.8, 4.6, 2.0);
  const side = [];
  for (const s of LR) {
    const o = { s };
    const L = s > 0;                                             // his left side
    o.tempo = ell(s * 3.6, -1.0, 1.6, 3.5, 6.6, 5.6);
    o.jaw = chain([P(s * 5.0, -0.2, -3.2, 1.2), P(s * 4.35, -0.6, -8.55, 1.1), P(s * 1.4, -7.8, -11.05, 1.35)]);
    o.zyg = ell(s * 5.0, -5.3, -2.3, 1.25, 2.5, 1.1, [0, 0, -s * 22]);
    o.cheek = ell(s * 3.6, -5.0, -6.3, 1.7, 3.0, 3.1);
    o.masseter = ell(s * 3.95, -2.9, -6.4, 1.7, 3.0, 3.3);
    o.ex = s * 3.2; o.ey = -7.15; o.ez = L ? 0.1 : -0.04;        // his left eye sits a little higher
    o.socket = ell(s * 3.3, -10.2, o.ez + 0.3, 2.0, 2.9, 1.3, [0, 0, s * 10]);
    const bl = L ? 0.14 : 0;                                     // and that brow is raised
    o.brow = chain([P(s * 1.0, -8.7, 1.95 + bl * 0.5, 0.6), P(s * 2.6, -8.9, 2.15 + bl, 0.55), P(s * 4.2, -8.45, 2.05 + bl, 0.5), P(s * 5.5, -7.2, 1.35 + bl * 0.5, 0.42)]);
    o.hair = chain([P(s * 1.05, -9.3, 1.88 + bl * 0.5, 0.36), P(s * 2.5, -9.5, 2.1 + bl, 0.36), P(s * 4.0, -9.0, 2.02 + bl, 0.3), P(s * 5.35, -7.75, 1.45 + bl * 0.5, 0.18)]);
    o.crease = chain([P(s * 1.75, -8.35, o.ez + 0.3, 0.07), P(s * 2.6, -8.62, o.ez + 0.82, 0.08), P(s * 3.5, -8.6, o.ez + 0.9, 0.08), P(s * 4.5, -8.15, o.ez + 0.55, 0.07)]);
    o.ball = sph(o.ex, o.ey, o.ez, 1.25);
    o.lidS = sph(o.ex, o.ey, o.ez, 1.41);
    o.hood = ell(s * 4.45, -7.5, o.ez + 1.12, 1.15, 0.85, 0.36, [0, 0, s * 24]);
    o.bag = ell(s * 3.3, -7.6, o.ez - 1.1, 1.4, 0.6, 0.5, [0, 0, s * 12]);
    o.trough = chain([P(s * 1.75, -8.75, o.ez - 0.75, 0.2), P(s * 3.0, -8.75, o.ez - 1.7, 0.25), P(s * 4.6, -8.2, o.ez - 1.9, 0.2)]);
    o.iris = ell(o.ex, o.ey - 1.27, o.ez - 0.03, 0.62, 0.15, 0.62);
    o.pupil = sph(o.ex, o.ey - 1.17, o.ez - 0.03, 0.27);
    o.ala = ell(s * 1.22, -10.0, -4.68, 0.62, 0.95, 0.58, [0, 0, -s * 14]);
    o.nostril = ell(s * 0.74, -10.32, -5.3, 0.3, 0.6, 0.33, [0, 0, -s * 20]);
    o.alaGroove = chain([P(s * 1.3, -10.95, -4.08, 0.1), P(s * 1.9, -10.25, -4.22, 0.13), P(s * 2.05, -9.6, -4.88, 0.15)]);
    o.nlf = chain([P(s * 1.95, -9.5, -4.6, 0.15), P(s * 2.6, -9.2, -5.9, 0.2), P(s * 3.05, -8.8, -7.3, 0.2), P(s * 3.15, -8.5, -8.3, 0.14)]);
    o.nlb = ell(s * 3.3, -7.95, -5.4, 0.85, 0.8, 1.4, [0, 0, s * 25]);
    o.furrow = chain([P(s * 4.85, -7.2, -3.9, 0.25), P(s * 4.7, -7.1, -6.0, 0.35), P(s * 4.15, -7.0, -8.2, 0.25)]);
    o.lipU = chain([P(s * 0.4, -9.82, -7.27, 0.25), P(s * 1.5, -9.5, -7.36, 0.22), P(s * 2.7, -8.72, -7.62, 0.1)]);
    o.lipL = chain([P(s * 0.5, -9.78, -8.08, 0.44), P(s * 1.5, -9.5, -8.02, 0.33), P(s * 2.5, -8.78, -7.88, 0.13)]);
    o.seam = chain([P(0, -10.42, -7.68, 0.15), P(s * 0.9, -10.3, -7.63, 0.15), P(s * 1.9, -9.75, -7.7, 0.15), P(s * 2.75, -9.0, -7.84, 0.15), P(s * 3.1, -8.5, -8.02, 0.2)]);
    o.corner = sph(s * 3.05, -8.7, -7.97, 0.28);
    o.hollow = ell(s * 5.4, -6.95, -5.7, 0.95, 0.95, 2.1);
    o.scm = chain([P(s * 5.2, 2.6, -4, 1.1), P(s * 3.2, -0.4, -13.5, 1.1), P(s * 1.4, -2.3, -21, 1.2)]);
    side.push(o);
  }
  const glab = sph(0, -8.85, 1.85, 0.9);
  const noseB = chain([P(0, -8.25, 0.7, 0.52), P(-0.02, -9.85, -1.7, 0.6), P(-0.05, -11.12, -3.8, 0.76)]);
  const noseW = ell(0, -9.4, -3.3, 1.3, 1.6, 2.3, [-28, 0, 0]);
  const tip = sph(-0.06, -11.4, -4.35, 0.88);
  const colu = chain([P(-0.05, -11.3, -4.95, 0.4), P(0, -9.9, -5.25, 0.34)]);
  const tub = sph(0, -9.88, -7.33, 0.3);
  const lowC = ell(0, -9.76, -8.12, 1.1, 0.52, 0.52);
  const philt = chain([P(0, -10.3, -5.75, 0.22), P(0, -10.55, -6.85, 0.28)]);
  const sulcus = ell(0, -10.55, -9.3, 2.1, 0.9, 0.55);
  const mole = sph(-3.05, -8.55, -6.35, 0.27);
  const neck = chain([P(0, 1.5, -8.5, 4.7), P(0, 2.4, -15, 4.85), P(0, 3.4, -23, 5.6)]);
  const adam = ell(0, -3.2, -15.6, 0.9, 1.0, 1.3);
  const trach = chain([P(0, -2.5, -13.2, 1.5), P(0, -2.2, -21, 1.6)]);

  const seg2 = (u, w, pts) => { let b = 1e9; for (let i = 0; i + 1 < pts.length; i++) { const ax = pts[i][0], az = pts[i][1], ex = pts[i + 1][0] - ax, ez = pts[i + 1][1] - az; const t = clamp(((u - ax) * ex + (w - az) * ez) / (ex * ex + ez * ez), 0, 1); const dd = Math.hypot(u - ax - ex * t, w - az - ez * t); if (dd < b) b = dd; } return b; };
  const cut = (dist, depth, width) => depth * Math.exp(-((dist / width) ** 2));
  const FUR = [[[-4.3, 3.45], [-2.2, 3.7], [0, 3.55], [2.2, 3.75], [4.3, 3.5]], [[-4.6, 4.55], [-2.0, 4.8], [0.3, 4.65], [2.4, 4.85], [4.6, 4.6]], [[-4.2, 5.7], [-1.5, 5.9], [1.2, 5.8], [4.0, 5.85]]];
  const GLA = [[[-0.5, 1.35], [-0.62, 2.0], [-0.5, 2.75]], [[0.55, 1.4], [0.68, 2.1], [0.6, 2.7]]];
  const CHK = [[4.05, -3.5], [4.1, -5.0], [3.9, -6.6], [3.55, -8.0]];
  const CROW = [[[-7.2, 0.15], [-6.4, 0.75]], [[-7.15, -0.1], [-6.25, -0.1]], [[-7.2, -0.4], [-6.45, -1.0]]];
  function wrinkles(x, y, z) {
    let w = 0;
    if (y < -6.5 && z > 2.6 && z < 6.8) for (const f of FUR) w += cut(seg2(x, z, f), 0.055, 0.13) * sstep(5.2, 3.8, Math.abs(x));
    if (y < -8 && z > 0.9 && z < 3.2 && Math.abs(x) < 1.5) for (const f of GLA) w += cut(seg2(x, z, f), 0.04, 0.1);
    if (y < -5 && z > -9 && z < -2.6) w += cut(seg2(Math.abs(x), z, CHK), 0.045, 0.24);
    if (Math.abs(x) > 4.3 && y < -5.6 && z > -1.6 && z < 1.4) for (const f of CROW) w += cut(seg2(y, z, f), 0.045, 0.1);
    return w;
  }
  function skin(x, y, z) {
    let d = smin(cran(x, y, z), frontal(x, y, z), 1.6);
    d = smin(d, mid(x, y, z), 1.6);
    d = smin(d, muz(x, y, z), 1.9);
    d = smin(d, chin(x, y, z), 1.0);
    d = smin(d, floor(x, y, z), 1.4);
    let nk = smin(neck(x, y, z), trach(x, y, z), 1.2);
    for (const o of side) {
      d = smin(d, o.tempo(x, y, z), 1.2);
      d = smin(d, o.jaw(x, y, z), 1.2);
      d = smin(d, o.zyg(x, y, z), 1.5);
      d = smin(d, o.cheek(x, y, z), 1.5);
      d = smin(d, o.masseter(x, y, z), 1.5);
      nk = smin(nk, o.scm(x, y, z), 0.7);
    }
    nk = smin(nk, adam(x, y, z), 0.6);
    d = smin(d, nk, 1.1);
    if (y < -3 && z > -13 && z < 5) {
      for (const o of side) d = smax(d, -o.socket(x, y, z), 0.7);
      d = smin(d, glab(x, y, z), 0.9);
      for (const o of side) d = smin(d, o.brow(x, y, z), 0.8);
      // nose
      let n = smin(noseB(x, y, z), tip(x, y, z), 0.5);
      n = smin(n, colu(x, y, z), 0.3);
      for (const o of side) n = smin(n, o.ala(x, y, z), 0.5);
      d = smin(d, noseW(x, y, z), 0.8);
      d = smin(d, n, 0.5);
      for (const o of side) { d = smax(d, -o.alaGroove(x, y, z), 0.2); d = smax(d, -o.nostril(x, y, z), 0.15); }
      // eyes
      for (const o of side) {
        const u = (x - o.ex) * o.s, w = z - o.ez;
        if (u > -3 && u < 3.2 && w > -2.8 && w < 2.4) {
          const zu = 0.5 - (u < -0.2 ? 0.37 : 0.18) * (u + 0.2) * (u + 0.2) - (o.s > 0 ? 0 : 0.03);
          const zl = -0.55 + 0.155 * (u - 0.1) * (u - 0.1);
          const ls = o.lidS(x, y, z);
          const up = smax(ls, (zu - w) * 0.9, 0.06);
          const lo = smax(ls, (w - zl) * 0.9, 0.06);
          let e = o.ball(x, y, z);
          e = smax(e, -o.iris(x, y, z), 0.04);
          e = smax(e, -o.pupil(x, y, z), 0.05);
          d = smin(d, o.hood(x, y, z), 1.0);
          d = smin(d, o.bag(x, y, z), 0.75);
          d = smax(d, -o.trough(x, y, z), 0.6);
          d = smin(d, up, 0.3);
          d = smin(d, lo, 0.35);
          d = smax(d, -o.crease(x, y, z), 0.1);
          d = smin(d, e, 0.03);
        }
      }
      // mouth
      for (const o of side) { d = smin(d, o.nlb(x, y, z), 1.3); d = smax(d, -o.nlf(x, y, z), 0.45); d = smax(d, -o.hollow(x, y, z), 0.9); }
      d = smax(d, -philt(x, y, z), 0.3);
      d = smax(d, -sulcus(x, y, z), 0.6);
      let lu = tub(x, y, z), ll = lowC(x, y, z);
      for (const o of side) { lu = smin(lu, o.lipU(x, y, z), 0.3); ll = smin(ll, o.lipL(x, y, z), 0.35); }
      d = smin(d, lu, 0.45);
      d = smin(d, ll, 0.5);
      for (const o of side) { d = smax(d, -o.seam(x, y, z), 0.12); d = smax(d, -o.corner(x, y, z), 0.3); }
      d += wrinkles(x, y, z);
      d = smin(d, mole(x, y, z), 0.12);
      if (z > 0.8 && z < 3.2) for (const o of side) {
        const hb = o.hair(x, y, z) - 0.05 * Math.sin((x * o.s * 1.0 + z * 1.6) * 9.5 + 1.2 * Math.sin(x * 2.3));
        d = smin(d, hb, 0.22);
      }
    }
    return d;
  }

  // ---- ears: a relief, filled behind so the surface never doubles back ------------------
  const ears = LR.map((s) => {
    const C = [s * 7.55, 1.1, -1.85], rot = [-13, 0, -s * 26], R = rotM(...rot);
    // ear frame: lx = outward from the plate, ly = toward the back of the head, lz = up the ear
    const W = (lx, ly, lz, r) => [C[0] + R[0] * lx * s + R[1] * ly + R[2] * lz, C[1] + R[3] * lx * s + R[4] * ly + R[5] * lz, C[2] + R[6] * lx * s + R[7] * ly + R[8] * lz, r];
    const c1 = W(0, 0.15, 0.7), c2 = W(0, -0.5, -2.55), c3 = W(0.55, -0.25, -0.3), c4 = W(-0.9, 1.2, 0.2);
    const helix = [];
    for (let t = -62; t <= 172; t += 13) helix.push(W(0.32, 0.12 + 1.62 * Math.sin(t * D2R), 0.7 + 2.6 * Math.cos(t * D2R), t < 120 ? 0.3 : 0.3 - (t - 120) * 0.002));
    const scapha = [];
    for (let t = -20; t <= 150; t += 17) scapha.push(W(0.55, 0.1 + 1.1 * Math.sin(t * D2R), 0.72 + 1.95 * Math.cos(t * D2R), 0.2));
    return {
      s,
      plate: ell(c1[0], c1[1], c1[2], 0.45, 1.78, 2.65, rot),
      lobe: ell(c2[0], c2[1], c2[2], 0.45, 0.9, 1.05, rot),
      back: ell(c4[0], c4[1], c4[2], 1.2, 2.3, 3.0, rot),
      helix: chain(helix),
      scapha: chain(scapha),
      anti: chain([W(0.32, 0.25, -1.2, 0.3), W(0.38, 0.72, 0.3, 0.3), W(0.32, 0.3, 1.7, 0.24)]),
      concha: ell(c3[0], c3[1], c3[2], 0.5, 0.72, 1.0, rot),
      tragus: sph(...W(0.15, -1.45, -0.55, 0.45)),
      antitr: sph(...W(0.22, -0.35, -1.6, 0.36)),
      root: chain([W(-0.6, -1.3, 1.6, 0.9), W(-0.6, -1.2, -1.8, 0.8)]),
    };
  });
  function ear(x, y, z) {
    let d = 1e9;
    for (const e of ears) {
      if (x * e.s < 4.5) continue;
      let q = smin(e.plate(x, y, z), e.lobe(x, y, z), 0.5);
      q = smin(q, e.root(x, y, z), 0.5);
      q = smin(q, e.back(x, y, z), 0.6);
      q = smax(q, -e.concha(x, y, z), 0.3);
      q = smax(q, -e.scapha(x, y, z), 0.2);
      q = smin(q, e.helix(x, y, z), 0.18);
      q = smin(q, e.anti(x, y, z), 0.25);
      q = smin(q, e.tragus(x, y, z), 0.25);
      q = smin(q, e.antitr(x, y, z), 0.25);
      d = Math.min(d, q);
    }
    return d;
  }

  // ---- hair -----------------------------------------------------------------------
  const hcap = ell(0, 0.9, 3.5, 8.3, 10.7, 9.5);
  const hwave = ell(-1.8, -4.2, 8.2, 5.2, 5.4, 3.0, [0, 6, -10]);
  const hleft = ell(5.0, -4.0, 8.3, 2.2, 3.8, 1.7, [0, -16, 8]);
  const hback = ell(0, 7.4, -3.0, 6.5, 3.5, 6.2);
  const hside = LR.map((s) => ell(s * 6.9, 4.6, -0.6, 1.7, 2.9, 4.2));
  const htuft = LR.map((s) => ell(s * 7.1, 1.6, 3.6, 0.95, 2.8, 1.6));
  const napeFill = chain([P(0, 4.6, -3.0, 4.6), P(0, 2.9, -9.6, 4.0)]);
  const part = chain([P(3.5, -6.6, 9.9, 0.22), P(3.6, -4.5, 10.8, 0.3), P(3.2, -1.0, 11.8, 0.22)]);
  // hairline: the height at which hair starts, by azimuth from the front (degrees)
  const HL = [[0, 7.4], [15, 7.4], [30, 7.35], [40, 6.9], [47, 5.9], [52, 4.4], [57, 2.8], [62, 1.6], [70, 1.2], [84, 1.3], [96, 1.9], [108, 1.3], [112, -3], [116, -7.4], [124, -8.9], [181, -9.3]].map(([a, z]) => [a * D2R * 8, z]);
  function hairMask(x, y, z) {
    // signed distance (in the unrolled azimuth-height plane) to the hairline; positive where hair grows
    const a = Math.atan2(x, -y) / D2R, u = Math.abs(a) * D2R * 8;
    const w = z + 0.3 * Math.exp(-(((a + 24) / 22) ** 2)) - 0.2 * Math.exp(-(((a - 30) / 14) ** 2));
    let best = 1e9, above = false;
    for (let i = 0; i + 1 < HL.length; i++) {
      const ax = HL[i][0], az = HL[i][1], bx = HL[i + 1][0], bz = HL[i + 1][1];
      const ex = bx - ax, ez = bz - az, t = clamp(((u - ax) * ex + (w - az) * ez) / (ex * ex + ez * ez), 0, 1);
      const dd = Math.hypot(u - ax - ex * t, w - az - ez * t);
      best = smin(best, dd, 1.2);
      if (u >= ax && u <= bx) above = w > az + ez * (u - ax) / ex;
    }
    best = Math.max(best, 0);
    return above ? best : -best;
  }
  function hairDisp(x, y, z) {
    // top: combed from the part on his left across to his right; sides and back: falling from the crown
    const wt = sstep(4.5, 7.5, z) * sstep(4.5, -1.0, y);
    const lump = 0.2 * wob(x * 0.75 + 3, y * 0.75, z * 0.75 + 1) + 0.06 * wob(x * 1.7, y * 1.7 + 5, z * 1.7);
    const s1 = 0.66 * x + 0.75 * y + 0.5 * wob(x * 0.5, y * 0.5 + 2, z * 0.5);
    const top = Math.sin(s1 * 4.6) * 0.6 + Math.sin(s1 * 7.7 + 1.3) * 0.4;
    const psi = Math.atan2(x - 0.6, y - 4.5), rr = Math.hypot(x - 0.6, y - 4.5);
    const s2 = 0.9 * wob(x * 0.45 + 7, y * 0.45, z * 0.45) + z * 0.22;
    const u2 = rr + (11.5 - z) * 0.8;                           // distance along a falling lock
    const fall = (Math.sin(psi * 14 + 1.5 * Math.sin(u2 * 0.5 + 2 * s2)) * 0.9 + Math.sin(psi * 27 + 1.2 * Math.sin(u2 * 0.8 + 3 * s2) + 0.7) * 0.5) * sstep(1.5, 5.0, rr + (11 - z) * 0.5);
    return lump * (1 - 0.75 * wt) + (0.17 * wt * top + 0.19 * (1 - wt) * fall) * sstep(0.6, 2.2, Math.hypot(x, y - 0.8) + (12.5 - z));
  }
  function hair(x, y, z) {
    let d = hcap(x, y, z);
    d = smin(d, hwave(x, y, z), 2.2);
    d = smin(d, hleft(x, y, z), 1.4);
    d = smin(d, hback(x, y, z), 2.0);
    for (const h of hside) d = smin(d, h(x, y, z), 1.4);
    for (const h of htuft) d = smin(d, h(x, y, z), 1.0);
    d = smax(d, -part(x, y, z), 0.7);
    const m = hairMask(x, y, z);
    if (m < 7) {                                                // near the hairline the hair rises from the scalp
      let b = smin(cran(x, y, z), frontal(x, y, z), 1.6);
      for (const o of side) b = smin(b, o.tempo(x, y, z), 1.2);
      b = smin(b, neck(x, y, z), 1.1);
      if (y > 2) b = smin(b, napeFill(x, y, z), 1.0);
      const mm = Math.max(m, 0);
      d = smax(d, b - (0.05 + 0.62 * mm + 0.04 * mm * mm), 0.5);
    }
    d -= hairDisp(x, y, z) * sstep(0.0, 0.45, m);
    return smax(d, -m, 0.3);
  }

  // ---- beard: chin curtain joined to the sideburns; upper lip and cheeks shaved ---------
  const bchin = ell(0, -8.75, -12.0, 2.9, 2.3, 2.75, [-12, 0, 0]);
  const bunder = chain([P(0, -6.6, -13.2, 1.9), P(0, -3.6, -15.6, 1.2)]);
  const bside = LR.map((s) => chain([P(s * 2.6, -5.8, -12.3, 1.7), P(s * 4.0, -1.8, -10.9, 1.3), P(s * 3.6, -0.6, -13.6, 0.9)]));
  const bjaw = LR.map((s) => chain([P(s * 2.2, -7.7, -11.6, 1.75), P(s * 4.3, -3.8, -10.2, 1.4), P(s * 5.0, -1.5, -8.5, 1.15), P(s * 5.85, -1.9, -4.6, 0.7), P(s * 6.3, -2.2, -0.6, 0.5), P(s * 6.2, -2.6, 2.6, 0.45)]));
  function beardDisp(x, y, z) {
    const s = Math.atan2(x, -y) * 8.5 + 0.22 * z + 0.6 * wob(x * 0.6, y * 0.6, z * 0.6 + 4);
    const v = z + 0.3 * y;
    return 0.14 * wob(x * 0.9 + 9, y * 0.9, z * 0.9) + 0.085 * Math.sin(s * 6.0 + 0.8 * Math.sin(v * 1.9)) * (0.65 + 0.35 * Math.sin(v * 2.6 + x * 0.7));
  }
  function beard(x, y, z) {
    if (z > 4 || y > 2) return 1e9;
    let d = bchin(x, y, z);
    for (const b of bjaw) d = smin(d, b(x, y, z), 0.9);
    d = smin(d, bunder(x, y, z), 1.6);
    for (const b of bside) d = smin(d, b(x, y, z), 1.4);
    return d - beardDisp(x, y, z);
  }

  const full = (x, y, z) => {
    let d = skin(x, y, z);
    d = smin(d, beard(x, y, z), 0.35 + 1.9 * sstep(-9.5, -11.5, z) * sstep(-9.5, -7.5, y));
    d = smin(d, hair(x, y, z), 0.3 + 1.6 * sstep(-4.5, -8, z) * sstep(2, 5, y));
    d = smin(d, ear(x, y, z), 0.3);
    return d;
  };
  full.skin = skin; full.hair = hair; full.hairMask = hairMask; full.hairDisp = hairDisp; full.hcap = hcap; full.hwave = hwave;
  return full;
}

// numbers to steer by: the midline profile and the half-widths, without rendering anything
function diagHead(f) {
  const rows = [];
  for (const z of [11, 9, 7.5, 6, 4, 2.5, 1.7, 0.7, -1, -2.5, -3.8, -4.4, -5.3, -6.3, -7.1, -7.6, -8.2, -9.3, -10.8, -12, -13.5]) {
    const yf = -hit(f, 0, 0, z, 0, -1, 0, 16), ys = -hit(f.skin, 0, 0, z, 0, -1, 0, 16);
    const w = [0, -3, -5.5, -7].map((y) => hit((x, yy, zz) => f(x, yy, zz), 0, y, z, 1, 0, 0, 14).toFixed(1));
    const ws = [0, -3, -5.5, -7].map((y) => hit(f.skin, 0, y, z, 1, 0, 0, 14).toFixed(1));
    rows.push(`z ${String(z).padStart(5)}  front ${yf.toFixed(2)} skin ${ys.toFixed(2)}   halfwidth@y0,-3,-5.5,-7: ${w.join(" ")}   skin: ${ws.join(" ")}`);
  }
  console.error(rows.join("\n"));
}
// =====================================================================================
// MESHER: cast rays inward onto the field, giving a wrapped grid of surface points.
// =====================================================================================
function hit(f, ox, oy, oz, dx, dy, dz, tmax) {
  let t = tmax, fv = f(ox + dx * t, oy + dy * t, oz + dz * t), tp = t;
  for (let n = 0; n < 600; n++) {
    const st = Math.min(Math.max(fv * 0.55, 0.012), 0.3);
    tp = t; t -= st;
    if (t <= 0.03) return 0.03;
    fv = f(ox + dx * t, oy + dy * t, oz + dz * t);
    if (fv <= 0) {
      let a = t, b = tp;
      for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (f(ox + dx * m, oy + dy * m, oz + dz * m) <= 0) a = m; else b = m; }
      return (a + b) / 2;
    }
  }
  return 0.03;
}
// inverse CDF sampler: n values of x in [x0,x1] distributed with density rho(x)
function distribute(rho, x0, x1, n, closed) {
  const K = 4000, cdf = new Float64Array(K + 1);
  for (let i = 0; i < K; i++) cdf[i + 1] = cdf[i] + rho(x0 + (x1 - x0) * (i + 0.5) / K);
  const out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const target = cdf[K] * (closed ? i / n : i / (n - 1));
    while (k < K - 1 && cdf[k + 1] < target) k++;
    const fr = cdf[k + 1] > cdf[k] ? (target - cdf[k]) / (cdf[k + 1] - cdf[k]) : 0;
    out.push(x0 + (x1 - x0) * (k + clamp(fr, 0, 1)) / K);
  }
  return out;
}
// vertex normals the way Sculta's sheet() makes them (sum of the adjacent quad normals)
function gridNormals(G, closed) {
  const NR = G.length, NC = G[0].length, N = [];
  for (let j = 0; j < NR; j++) {
    const row = [];
    for (let i = 0; i < NC; i++) {
      let nx = 0, ny = 0, nz = 0;
      for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        let i0 = i + di, j0 = j + dj;
        if (j0 < 0 || j0 + 1 >= NR) continue;
        if (closed) i0 = (i0 + NC) % NC; else if (i0 < 0 || i0 + 1 >= NC) continue;
        const i1 = closed ? (i0 + 1) % NC : i0 + 1;
        const a = G[j0][i0], b = G[j0][i1], c = G[j0 + 1][i1], d = G[j0 + 1][i0];
        const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
        nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx;
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      row.push([nx / l, ny / l, nz / l]);
    }
    N.push(row);
  }
  return N;
}
// Sharp folds (a vertex whose normal lies along one of its own faces) cannot be thickened into a shell.
// Relax such vertices toward their neighbours until every vertex normal agrees with all the faces around it.
function unfold(G, closed, minDot = 0.25, maxIt = 60) {
  const NR = G.length, NC = G[0].length;
  const at = (j, i) => (j < 0 || j >= NR ? null : closed ? G[j][(i + NC) % NC] : i < 0 || i >= NC ? null : G[j][i]);
  let total = 0;
  for (let it = 0; it < maxIt; it++) {
    const N = gridNormals(G, closed), bad = [];
    for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) {
      const n = N[j][i]; let worst = 1;
      for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const a = at(j + dj, i + di), b = at(j + dj, i + di + 1), c = at(j + dj + 1, i + di + 1), d = at(j + dj + 1, i + di);
        if (!a || !b || !c || !d) continue;
        for (const [p, q, r] of [[a, b, c], [a, c, d], [a, b, d], [b, c, d]]) {
          const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
          const tx = uy * vz - uz * vy, ty = uz * vx - ux * vz, tz = ux * vy - uy * vx, l = Math.hypot(tx, ty, tz);
          if (l < 1e-12) continue;
          const dot = (tx * n[0] + ty * n[1] + tz * n[2]) / l;
          if (dot < worst) worst = dot;
        }
      }
      if (worst < minDot) bad.push([j, i]);
    }
    if (!bad.length) break;
    total = Math.max(total, bad.length);
    const upd = [];
    for (const [j, i] of bad) for (const [dj, di] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const jj = j + dj, ii = closed ? (i + di + NC) % NC : i + di;
      if (jj < 1 || jj >= NR - 1 || ii < 0 || ii >= NC) continue;
      let sx = 0, sy = 0, sz = 0, k = 0;
      for (const [ej, ei] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(jj + ej, ii + ei); if (q) { sx += q[0]; sy += q[1]; sz += q[2]; k++; } }
      const p = G[jj][ii];
      upd.push([jj, ii, [mix(p[0], sx / k, 0.5), mix(p[1], sy / k, 0.5), mix(p[2], sz / k, 0.5)]]);
    }
    for (const [j, i, p] of upd) G[j][i] = p;
    if (it === maxIt - 1) console.error("unfold: still " + bad.length + " bad vertices e.g. " + bad.slice(0, 400).filter((_, k) => k % 25 === 0).map(([j, i]) => G[j][i].map((v) => v.toFixed(1)).join(",")).join(" | "));
  }
  return total;
}
// Sculta thickens a sheet along its vertex normals and splits each quad along one diagonal. Where a cell is
// twisted by more than the wall is thick, the outer and inner skins can pass through each other, which the
// strict check refuses. Find such cells (trying both diagonals) and relax them until none is left.
function segTri(p, q, a, b, c) {
  const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
  const dp = (p[0] - a[0]) * nx + (p[1] - a[1]) * ny + (p[2] - a[2]) * nz, dq = (q[0] - a[0]) * nx + (q[1] - a[1]) * ny + (q[2] - a[2]) * nz;
  if (dp * dq > 0) return false;
  if (dp === dq) return false;
  const t = dp / (dp - dq), x = p[0] + (q[0] - p[0]) * t - a[0], y = p[1] + (q[1] - p[1]) * t - a[1], z = p[2] + (q[2] - p[2]) * t - a[2];
  const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z, d22 = e2x * e2x + e2y * e2y + e2z * e2z;
  const b1 = x * e1x + y * e1y + z * e1z, b2 = x * e2x + y * e2y + z * e2z, det = d11 * d22 - d12 * d12;
  if (det <= 0) return false;
  const u = (b1 * d22 - b2 * d12) / det, v = (b2 * d11 - b1 * d12) / det, m = -0.02;
  return u > m && v > m && u + v < 1 - m;
}
function triTri(A, B) {
  for (let k = 0; k < 3; k++) { if (segTri(A[k], A[(k + 1) % 3], B[0], B[1], B[2])) return true; if (segTri(B[k], B[(k + 1) % 3], A[0], A[1], A[2])) return true; }
  return false;
}
function untangle(G, t, closed, maxIt = 80) {
  const NR = G.length, NC = G[0].length, CI = closed ? NC : NC - 1;
  let first = -1;
  for (let it = 0; it < maxIt; it++) {
    const M = midSurface(G, t, closed), N = gridNormals(M, closed);
    const F = M.map((r, j) => r.map((p, i) => [p[0] + N[j][i][0] * t / 2, p[1] + N[j][i][1] * t / 2, p[2] + N[j][i][2] * t / 2]));
    const B = M.map((r, j) => r.map((p, i) => [p[0] - N[j][i][0] * t / 2, p[1] - N[j][i][1] * t / 2, p[2] - N[j][i][2] * t / 2]));
    const quad = (S, j, i) => { const i1 = (i + 1) % NC; return [S[j][i], S[j][i1], S[j + 1][i1], S[j + 1][i]]; };
    const tris = (q) => [[q[0], q[1], q[2]], [q[0], q[2], q[3]], [q[0], q[1], q[3]], [q[1], q[2], q[3]]];
    const bad = new Set();
    for (let j = 0; j + 1 < NR; j++) for (let i = 0; i < CI; i++) {
      const fq = quad(F, j, i), ft = tris(fq);
      let fx0 = 1e9, fx1 = -1e9, fy0 = 1e9, fy1 = -1e9, fz0 = 1e9, fz1 = -1e9;
      for (const p of fq) { if (p[0] < fx0) fx0 = p[0]; if (p[0] > fx1) fx1 = p[0]; if (p[1] < fy0) fy0 = p[1]; if (p[1] > fy1) fy1 = p[1]; if (p[2] < fz0) fz0 = p[2]; if (p[2] > fz1) fz1 = p[2]; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const jj = j + dj; let ii = i + di;
        if (jj < 0 || jj + 1 >= NR) continue;
        if (closed) ii = (ii + NC) % NC; else if (ii < 0 || ii >= CI) continue;
        const bq = quad(B, jj, ii);
        let out = false, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (const p of bq) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
        if (x0 > fx1 || x1 < fx0 || y0 > fy1 || y1 < fy0 || z0 > fz1 || z1 < fz0) continue;
        const bt = tris(bq);
        for (const a of ft) { for (const b of bt) if (triTri(a, b)) { out = true; break; } if (out) break; }
        if (out) { bad.add(j * NC + i); bad.add(jj * NC + ii); }
      }
      // the inner skin against itself: where the surface turns sharply, its offset copy can fold over
      const bq0 = quad(B, j, i), bt0 = tris(bq0);
      let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9, bz0 = 1e9, bz1 = -1e9;
      for (const p of bq0) { if (p[0] < bx0) bx0 = p[0]; if (p[0] > bx1) bx1 = p[0]; if (p[1] < by0) by0 = p[1]; if (p[1] > by1) by1 = p[1]; if (p[2] < bz0) bz0 = p[2]; if (p[2] > bz1) bz1 = p[2]; }
      for (let dj = 0; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        if (dj === 0 && di <= 0) continue;
        const jj = j + dj; let ii = i + di;
        if (jj + 1 >= NR) continue;
        if (closed) ii = (ii + NC) % NC; else if (ii < 0 || ii >= CI) continue;
        const bq = quad(B, jj, ii);
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (const p of bq) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
        if (x0 > bx1 || x1 < bx0 || y0 > by1 || y1 < by0 || z0 > bz1 || z1 < bz0) continue;
        let out = false;
        for (const a of bt0) { for (const b of tris(bq)) {
          let sh = 0; for (const p of a) if (b.includes(p)) sh++;
          if (sh >= 2) continue;
          if (sh === 0) { if (triTri(a, b)) { out = true; break; } continue; }
          const sv = a.find((p) => b.includes(p)), ea = a.filter((p) => p !== sv), eb = b.filter((p) => p !== sv);
          if (segTri(ea[0], ea[1], b[0], b[1], b[2]) || segTri(eb[0], eb[1], a[0], a[1], a[2])) { out = true; break; }
        } if (out) break; }
        if (out) { bad.add(j * NC + i); bad.add(jj * NC + ii); }
      }
    }
    if (first < 0) first = bad.size;
    if (!bad.size) return first;
    let verts = new Set();
    for (const c of bad) { const j = Math.floor(c / NC), i = c % NC; for (const [dj, di] of [[0, 0], [0, 1], [1, 0], [1, 1]]) verts.add((j + dj) * NC + ((i + di) % NC)); }
    for (let g = 0; g < Math.floor(it / 6); g++) {              // stubborn spots: widen the patch being relaxed
      const more = new Set(verts);
      for (const v of verts) { const j = Math.floor(v / NC), i = v % NC; for (const [dj, di] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const jj = j + dj; if (jj < 0 || jj >= NR) continue; let ii = i + di; if (closed) ii = (ii + NC) % NC; else if (ii < 0 || ii >= NC) continue; more.add(jj * NC + ii); } }
      verts = more;
    }
    const upd = [];
    for (const v of verts) {
      const j = Math.floor(v / NC), i = v % NC;
      if (j < 1 || j >= NR - 1) continue;
      let sx = 0, sy = 0, sz = 0, k = 0;
      for (const [ej, ei] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let ii = i + ei; if (closed) ii = (ii + NC) % NC; else if (ii < 0 || ii >= NC) continue;
        const q = G[j + ej][ii]; sx += q[0]; sy += q[1]; sz += q[2]; k++;
      }
      const p = G[j][i];
      upd.push([j, i, [mix(p[0], sx / k, 0.5), mix(p[1], sy / k, 0.5), mix(p[2], sz / k, 0.5)]]);
    }
    for (const [j, i, p] of upd) G[j][i] = p;
    if (it === maxIt - 1) console.error("untangle: " + bad.size + " cells still cross, e.g. " + [...bad].filter((_, k) => k % Math.ceil(bad.size / 14) === 0).map((c) => G[Math.floor(c / NC)][c % NC].map((v) => v.toFixed(1)).join(",")).join(" | "));
  }
  return first;
}
// mid-surface M so that Sculta's sheet (which thickens by +-t/2 along its normals) puts its front face on G
function midSurface(G, t, closed) {
  let M = G.map((r) => r.map((p) => p.slice()));
  for (let it = 0; it < 3; it++) {
    const N = gridNormals(M, closed);
    M = G.map((r, j) => r.map((p, i) => [p[0] - N[j][i][0] * t / 2, p[1] - N[j][i][1] * t / 2, p[2] - N[j][i][2] * t / 2]));
  }
  return M;
}
const num = (v) => { let s = v.toFixed(3); if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, ""); return s === "-0" ? "0" : s; };
const sheetSrc = (G, t, closed) => "sheet([" + G.map((r) => "[" + r.map((p) => `(${num(p[0])},${num(p[1])},${num(p[2])})`).join(",") + "]").join(",\n") + `],t=${t},closed=${closed ? "true" : "false"})`;

// the small opening left at the crown of the wrapped grid is closed by its own little patch
function crownGrid(f, n) {
  const G = [];
  for (let j = 0; j < n; j++) {
    const row = [];
    for (let i = 0; i < n; i++) {
      const x = -1.35 + 2.7 * i / (n - 1), y = 0.8 + 1.35 - 2.7 * j / (n - 1);
      row.push([x, y, 8 + hit(f, x, y, 8, 0, 0, 1, 8) - 0.006 - 0.5 * sstep(0.32, 0.9, Math.hypot(x, y - 0.8))]);
    }
    G.push(row);
  }
  return G;
}
// =====================================================================================
// HEAD GRID
// =====================================================================================
function headGrid(f, NC, NR) {
  const ZD = 5.5, LD = 11.2, SB = -19.5, ST = ZD + LD;           // dome starts at ZD, arc parameter above it
  const g4 = (t) => Math.exp(-(t * t) * (t * t));
  // columns: azimuth a (radians from the front, + toward his left); face-weighted and plain versions
  const rhoA = (a) => { const d = Math.abs(a) / D2R; return 0.5 + 0.4 * sstep(118, 104, d) + 0.35 * sstep(80, 68, d) + 0.5 * sstep(62, 48, d); };
  const Aface = distribute(rhoA, -Math.PI, Math.PI, NC, true);
  const Auni = distribute(() => 1, -Math.PI, Math.PI, NC, true);
  // rows: s = height below the dome, arc length above it
  const rhoS = (s) => 2.3 + 2.7 * sstep(-15, -13, s) + 1.2 * sstep(5, 6.5, s) * sstep(14, 11, s) + 4.5 * sstep(-10, -8.6, s) * sstep(3.2, 2.2, s) + 5.2 * sstep(-1.9, -1.1, s) * sstep(2.7, 1.9, s)
    + 3.2 * sstep(1.9, 2.7, s) * sstep(7.2, 6.2, s) + 0.6 * sstep(6, 8, s);
  const Sface = distribute(rhoS, SB, ST, NR, false);
  const Suni = distribute((s) => (s < -12 ? 0.8 : 1), SB, ST, NR, false);
  const yc = curve([[-23, 3.4], [-15, 2.2], [-11, 1.2], [-8, 0.8], [30, 0.8]]);
  const G = [];
  for (let j = 0; j < NR; j++) {
    const sm = 0.5 * (Sface[j] + Suni[j]);
    const lam = 0;                              // crown: even columns
    const row = [];
    for (let i = 0; i < NC; i++) {
      const am = 0.5 * (Aface[i] + Auni[i]);
      const mu = 0;       // back of the head: even rows
      const a = mix(Aface[i], Auni[i], lam), s = mix(Sface[j], Suni[j], mu);
      const zo = Math.min(s, ZD), phi = s > ZD ? ((s - ZD) / LD) * (Math.PI / 2 - 0.04) : 0;
      const oy = yc(zo), dx = Math.cos(phi) * Math.sin(a), dy = -Math.cos(phi) * Math.cos(a), dz = Math.sin(phi);
      const t = hit(f, 0, oy, zo, dx, dy, dz, 16);
      row.push([dx * t, oy + dy * t, zo + dz * t]);
    }
    G.push(row);
  }
  return G;
}

// =====================================================================================
// TORSO: shoulders and chest in a frock coat, shirt collar and bow tie, cut as a classical bust.
// Same frame as the head.
// =====================================================================================
function buildTorso() {
  const CY = 3.5;
  const rib = ell(0, CY, -37, 17.0, 9.4, 18);
  const shoulder = LR.map((s) => chain([P(s * 3.5, 3.9, -24.6, 5.0), P(s * 14.6, 4.2, -27.6, 4.8), P(s * 15.4, 4.4, -46, 4.7)]));
  const lens = ell(0, CY, -24.5, 30, 14.2, 30);
  const trap = chain([P(0, 3.2, -18.2, 5.9), P(0, 3.5, -24.5, 9.6)]);
  const post = chain([P(0, CY, -37, 5.4), P(0, CY, -46, 5.4)]);
  const neckCore = chain([P(0, 1.5, -8.5, 4.25), P(0, 2.4, -15, 4.4), P(0, 3.4, -23, 5.15)]);
  const neckAx = curve([[-23, 3.4], [-15, 2.4], [-8.5, 1.5]]), neckR = curve([[-23, 5.6], [-15, 4.85], [-8.5, 4.7]]);
  // coat collar: a roll round the neck, high at the back, falling to the lapels in front
  const roll = [];
  for (let t = 0; t <= 360; t += 15) { const c = Math.cos(t * D2R), s = Math.sin(t * D2R); roll.push(P(7.3 * s, 3.4 - 6.9 * c, -20.6 - 1.9 * c, 1.25)); }
  const collar = chain(roll);
  // bow tie
  const knot = rbox(0, -4.6, -19.9, 0.95, 0.7, 0.85, 0.4);
  const wing = LR.map((s) => ell(s * 2.55, -4.25, -19.9 + (s > 0 ? 0.12 : -0.1), 1.9, 0.62, 1.25, [0, s * 6, s * 14]));
  const pinch = LR.map((s) => ell(s * 1.25, -5.3, -19.9, 0.5, 0.5, 1.6));
  const fold = LR.map((s) => chain([P(s * 1.3, -4.95, -19.9, 0.12), P(s * 3.9, -4.3, -19.7, 0.1)]));

  function cloth(x, z) {
    // relief of the coat front, as a height over the body, in the plane of the chest
    const ax = Math.abs(x);
    const vx = 0.31 * (z + 36.6);                               // half-width of the coat opening
    let h = 0;
    const inV = sstep(0.55, -0.55, ax - vx);                    // 1 inside the opening
    h -= 0.7 * inV;
    const vv = 0.22 * (z + 29.5);                               // the waistcoat's own opening, showing the shirt
    h -= 0.3 * sstep(0.45, -0.45, ax - vv) * sstep(-30.5, -29, z);
    const wl = 4.0 * sstep(-37.5, -32, z);                      // lapel width
    const u = (ax - vx) / Math.max(wl, 0.01);
    h += 0.5 * sstep(-0.12, 0.12, u) * sstep(1.0, 0.7, u) * (1 - inV) * (0.75 + 0.25 * Math.cos(clamp(u, 0, 1) * 3.0));
    // the notch between collar and lapel
    const nd = Math.abs((z + 25.6) + 0.38 * (ax - vx - 4.0));
    h -= 0.3 * sstep(0.4, 0.0, nd) * sstep(1.5, 2.3, ax - vx) * sstep(4.4, 3.9, ax - vx);
    // waistcoat buttons
    for (const bz of [-31.2, -33.8]) h += 0.22 * sstep(0.55, 0.25, Math.hypot(x - 0.35, z - bz)) * sstep(-0.2, 0.2, vx - ax);
    return h;
  }
  return (x, y, z) => {
    let d = smin(rib(x, y, z), Math.min(shoulder[0](x, y, z), shoulder[1](x, y, z)), 4.0);
    d = smin(d, trap(x, y, z), 3.2);
    d = smax(d, lens(x, y, z), 1.6);
    d = smax(d, Math.abs(x) - 17.4, 0.5);                        // the arms are cut off flat
    d = smax(d, -(z + 38.6), 0.9);                                // and the chest ends in a level cut
    d = smin(d, post(x, y, z), 0.6);
    if (z > -39.6 && y < CY + 1) d -= cloth(x, z) * sstep(CY + 1, CY - 2.5, y) * sstep(-39.2, -38.2, z);
    if (z > -26 && z < -15) {
      d = smin(d, collar(x, y, z), 0.6);
      // shirt collar: a band standing round the neck, open in front where the tie sits
      const cy = neckAx(z), rr = Math.hypot(x, y - cy), a = Math.atan2(x, -(y - cy)) / D2R;
      const top = -16.5 - 2.4 * Math.exp(-((a / 13) ** 2)) + 0.5 * Math.exp(-(((Math.abs(a) - 32) / 16) ** 2));
      const band = smax(Math.abs(rr - neckR(z) - 0.45) - 0.36, z - top, 0.2);
      d = smin(d, band, 0.15);
      let tie = smin(knot(x, y, z), Math.min(wing[0](x, y, z), wing[1](x, y, z)), 0.3);
      for (const p of pinch) tie = smax(tie, -p(x, y, z), 0.3);
      for (const f of fold) tie = smax(tie, -f(x, y, z), 0.12);
      d = smin(d, tie, 0.12);
    }
    d = smin(d, neckCore(x, y, z), 0.5);
    return d;
  };
}
function torsoGrid(f, NC, NR) {
  const g4 = (t) => Math.exp(-(t * t) * (t * t));
  const A = distribute((a) => 0.7 + 1.5 * g4(a / (62 * D2R)), -Math.PI, Math.PI, NC, true);
  const Z = distribute((z) => 0.55 + 1.5 * sstep(-23.5, -22, z) * sstep(-15.2, -16.2, z) + 0.5 * sstep(-30, -24, z) * sstep(-15, -16, z), -40.2, -13.6, NR, false);
  const G = [];
  for (let j = 0; j < NR; j++) {
    const row = [], z = Z[j];
    for (let i = 0; i < NC; i++) {
      const dx = Math.sin(A[i]), dy = -Math.cos(A[i]);
      const t = hit(f, 0, 3.5, z, dx, dy, 0, 28);
      row.push([dx * t, 3.5 + dy * t, z]);
    }
    G.push(row);
  }
  return G;
}
// =====================================================================================
// BUILD
// =====================================================================================
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const RES = +arg("res", 1), OUT = arg("out", "bust.sculta"), ONLY = arg("only", "");
const T0 = Date.now();
const headF = buildHead();
if (argv.includes("--diag")) { diagHead(headF); process.exit(0); }
const TH = +arg("th", 0.06);                                     // wall of the marble shell, cm
const SMOOTH = arg("smooth", 60);
const TT = +arg("tt", 0.15);                                     // the torso's shell can be thicker: its forms are broader
const NAME = "Claude Mythos 5.2";
const ZUP = 51.7, YOFF = -3.5;                                   // head frame -> base frame
const place = (G) => G.map((r) => r.map((p) => [p[0], p[1] + YOFF, p[2] + ZUP]));
// the head is turned a little to his left and bowed a little, about a point in the neck
const POSE = rotM(+arg("nod", 3), +arg("roll", -1.2), +arg("turn", 6)), PIV = [0, 2.2, -14];
const pose = (G) => G.map((r) => r.map((p) => { const x = p[0] - PIV[0], y = p[1] - PIV[1], z = p[2] - PIV[2]; return [PIV[0] + POSE[0] * x + POSE[1] * y + POSE[2] * z, PIV[1] + POSE[3] * x + POSE[4] * y + POSE[5] * z, PIV[2] + POSE[6] * x + POSE[7] * y + POSE[8] * z]; }));
let src = "";
const want = (k) => !ONLY || ONLY.split(",").includes(k);
if (ONLY === "face") {                                           // a window on the face, for close study
  const NC = Math.round(300 * RES), NR = Math.round(216 * RES);
  const HG = headGrid(headF, NC, NR); unfold(HG, true);
  const keepJ = [], keepI = [];
  for (let j = 0; j < NR; j++) { const p = HG[j][Math.floor(NC / 2)]; if (p[2] > +arg("z0", -13) && p[2] < +arg("z1", 9)) keepJ.push(j); }
  for (let i = 0; i < NC; i++) { const p = HG[Math.floor(NR * 0.6)][i]; const a = Math.atan2(p[0], -(p[1] - 0.8)) / D2R; if (Math.abs(a - +arg("a0", 0)) < +arg("aw", 60)) keepI.push(i); }
  const G = keepJ.map((j) => keepI.map((i) => HG[j][i]));
  src += "head = " + sheetSrc(midSurface(G, TH, false), TH, false) + ` | smooth(angle=${SMOOTH})\n`;
} else {
  const HTRI = +arg("htri", 104000), TTRI = +arg("ttri", 36000);          // triangle targets (0 = keep the grid as it is)
  if (want("head")) {
    const NC = Math.round(300 * RES), NR = Math.round(216 * RES);
    const HG = headGrid(headF, NC, NR);
    console.error(`head grid ${NC}x${NR} in ${Date.now() - T0} ms, folds: ${unfold(HG, true)} crossings: ${untangle(HG, TH, true)}`);
    src += "_head = " + sheetSrc(midSurface(place(pose(HG)), TH, true), TH, true) + "\n";
    const CG = crownGrid(headF, 15); untangle(CG, TH, false);
    src += "crown = " + sheetSrc(midSurface(place(pose(CG)), TH, false), TH, false) + ` | smooth(angle=${SMOOTH})\n`;
    src += `head = _head${HTRI ? ` | decimate(faces=${HTRI})` : ""} | smooth(angle=${SMOOTH})\n`;
  }
  if (want("torso")) {
    const torsoF = buildTorso();
    const NC = Math.round(216 * RES), NR = Math.round(144 * RES);
    const TG = torsoGrid(torsoF, NC, NR);
    console.error(`torso grid ${NC}x${NR} at ${Date.now() - T0} ms, folds: ${unfold(TG, true)} crossings: ${untangle(TG, TT, true)}`);
    src += "_torso = " + sheetSrc(midSurface(place(TG), TT, true), TT, true) + "\n";
    src += `torso = _torso${TTRI ? ` | decimate(faces=${TTRI})` : ""} | smooth(angle=${SMOOTH})\n`;
  }
  if (want("base")) {
    // turned socle on a square plinth; the bust's post runs down into the socle
    src += `socle = revolve([(0,3.3),(8.6,3.3),(8.9,3.6),(8.9,4.3),(8.6,4.7),(7.9,4.9),(7.5,5.3),(6.6,5.6),(5.6,6.3),(5.0,7.6),(4.9,9.2),(5.3,10.6),(6.2,11.5),(6.9,11.9),(7.1,12.4),(6.9,12.9),(6.2,13.2),(0,13.2)],segs=60) | smooth(angle=40)\n`;
    src += `plinth = box(21,18,3.4) | align_z0(0) | bevel(top_rim,0.25) | flat()\n`;
    src += `signature = text3d("${NAME}", height=1.15, depth=0.16) | rot(90,0,0) | rot(0,0,180) | move(0,8.97,1.15)\n`;
  }
}
fs.writeFileSync(OUT, src);
console.error(`wrote ${OUT} ${(src.length / 1024).toFixed(0)} KB in ${Date.now() - T0} ms`);
