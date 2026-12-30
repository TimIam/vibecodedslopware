// Writes bust.sculta: a marble portrait bust of Abraham Lincoln.
// The bust surface is computed here as a grid of points (a signed-distance sculpture sampled by rays)
// and handed to Sculta's sheet(); Sculta makes, decimates and smooths all the geometry.
// Units inside this script: centimetres, eye level at z=0, face looking toward -Y. Output in metres.
import fs from 'node:fs';

const LOW = process.argv.includes('--low');
const NU = LOW ? 128 : 256; // columns around
const NV = LOW ? 128 : 256; // rows top to bottom

// ---------- vector helpers ----------
const sq = (v) => v * v;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function smax(a, b, k) { return -smin(-a, -b, k); }
function ell(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = px - cx, y = py - cy, z = pz - cz;
  const k0 = Math.sqrt(sq(x / rx) + sq(y / ry) + sq(z / rz));
  const k1 = Math.sqrt(sq(x / (rx * rx)) + sq(y / (ry * ry)) + sq(z / (rz * rz)));
  if (k1 < 1e-9) return -Math.min(rx, ry, rz);
  return k0 * (k0 - 1) / k1;
}
// tapered capsule a->b radii ra->rb
function cap(px, py, pz, ax, ay, az, bx, by, bz, ra, rb) {
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - mix(ra, rb, h);
}
function gauss(px, py, pz, cx, cy, cz, rx, ry, rz) {
  return Math.exp(-(sq((px - cx) / rx) + sq((py - cy) / ry) + sq((pz - cz) / rz)));
}
// distance in the frontal (x,z) plane to a polyline
function dpoly2(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const bax = bx - ax, baz = bz - az;
    const h = clamp(((x - ax) * bax + (z - az) * baz) / (bax * bax + baz * baz), 0, 1);
    const d = Math.hypot(x - ax - bax * h, z - az - baz * h);
    if (d < best) best = d;
  }
  return best;
}
function groove(x, z, pts, w, depth) {
  const d = dpoly2(x, z, pts);
  if (d > 3 * w) return 0;
  return depth * Math.exp(-sq(d / w));
}
// a cheap smooth pseudo-random field
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function noise3(x, y, z) {
  return (Math.sin(x * 1.7 + Math.sin(z * 1.3) * 1.1) * Math.sin(y * 1.9 + 0.7) * Math.sin(z * 1.5 + Math.sin(x * 0.9)) +
    0.5 * Math.sin(x * 3.1 + y * 2.3 + 1.3) * Math.sin(z * 2.9 - y * 1.7)) / 1.5;
}

// ---------- asymmetry: his left side (+x) is a little smaller, left eye rides higher ----------
const side = (x) => (x > 0 ? 1 : -1);

// ---------- the head ----------
function headBase(x, y, z) {
  const ax = Math.abs(x);
  const L = x > 0;
  const sx = L ? 0.97 : 1.0; // left side of face slightly narrower
  const xs = ax / sx;
  // cranium
  let f = ell(x, y, z, 0, 1.4, 3.2, 7.35, 9.7, 9.5);
  // upright forehead
  f = smin(f, ell(x, y, z, 0, -4.2, 5.2, 6.1, 4.8, 4.6), 2.0);
  f = smin(f, ell(x, y, z, 0, -3.2, 7.6, 5.7, 5.6, 4.0), 2.2);
  f = smin(f, ell(x, y, z, 0, -5.6, 3.9, 5.0, 3.7, 2.6), 2.0); // brow-to-forehead fill
  // face mass: long and narrow
  f = smin(f, ell(xs, y, z, 0, -3.0, -3.6, 5.7, 5.9, 8.2), 2.5);
  // cheekbones, high and prominent
  f = smin(f, ell(xs, y, z, 4.45, -6.15, -1.4, 1.75, 1.55, 1.25), 1.6);
  // zygomatic arches toward the ears
  f = smin(f, cap(xs, y, z, 4.9, -5.3, -1.4, 6.7, -0.6, -1.9, 0.95, 0.8), 1.2);
  // jaw: ramus + body of mandible + chin
  f = smin(f, cap(xs, y, z, 5.5, 1.4, -3.5, 5.25, 1.2, -8.3, 1.2, 1.3), 1.6);
  f = smin(f, cap(xs, y, z, 5.15, 1.0, -8.4, 2.5, -6.2, -12.3, 1.3, 1.4), 1.8);
  f = smin(f, ell(x, y, z, 0.1, -7.1, -12.2, 2.7, 1.9, 1.75), 1.5);
  // muzzle (mouth area)
  f = smin(f, ell(x, y, z, 0, -6.8, -7.9, 3.1, 2.45, 2.7), 1.5);
  // brow ridge: heavy, slightly drooping at outer ends; his left brow a touch higher
  for (const s of [-1, 1]) {
    const lift = s > 0 ? 0.25 : 0;
    f = smin(f, cap(x, y, z, s * 0.9, -8.25, 2.05 + lift, s * 3.4, -8.15, 2.15 + lift, 0.95, 0.9), 1.1);
    f = smin(f, cap(x, y, z, s * 3.4, -8.15, 2.15 + lift, s * 5.6, -6.9, 1.45 + lift, 0.9, 0.7), 1.1);
  }
  // neck
  f = smin(f, cap(x, y, z, 0, 1.8, -6, 0, 1.2, -26, 5.0, 5.3), 1.6);
  f -= 0.18 * gauss(x, y, z, 0, -4.0, -16.5, 0.9, 1.4, 3.0); // Adam's apple, mostly under the collar
  // ears
  for (const s of [-1, 1]) {
    const cx = s * 7.15, cy = 1.7, cz = -2.1;
    // tilt: top of ear leans back
    const ry_ = y - cy, rz_ = z - cz, a = -0.26;
    const yy = ry_ * Math.cos(a) - rz_ * Math.sin(a), zz = ry_ * Math.sin(a) + rz_ * Math.cos(a);
    // ear flares outward from the skull
    const xx = (x - cx) * s - 0.32 * (yy + 1.2);
    let e = ell(xx, yy, zz, 0, 0, 0, 0.95, 2.05, 3.7);
    // concha hollow
    const c = ell(xx, yy, zz, 0.75, -0.25, -0.5, 0.75, 1.05, 1.5);
    e = smax(e, -c, 0.4);
    // scapha / helix groove
    const h = ell(xx, yy, zz, 0.9, 0.35, 0.9, 0.5, 1.1, 2.1);
    e = smax(e, -h, 0.3);
    f = smin(f, e, 0.7);
  }
  return f;
}

function headDetail(x, y, z, f) {
  const ax = Math.abs(x);
  const front = sstep(-3.0, -6.5, y); // 1 on the face, 0 behind
  // temples hollow
  f += 0.55 * gauss(ax, y, z, 6.4, -4.6, 3.4, 1.6, 2.2, 2.2);
  // hollow cheeks under the cheekbones
  for (const s of [-1, 1]) {
    const k = s > 0 ? 0.95 : 1.0;
    f += 0.85 * k * gauss(x, y, z, s * 4.6, -6.0, -6.0, 1.7, 2.6, 2.1);
    f -= 0.25 * gauss(x, y, z, s * 3.2, -8.0, -9.0, 1.1, 1.3, 1.2); // mouth-corner pillars
  }
  // eye sockets
  for (const s of [-1, 1]) {
    const lift = s > 0 ? 0.3 : 0;
    const ex = s * 3.2, ez = 0.15 + lift;
    // socket carve
    f = smax(f, -ell(x, y, z, ex, -9.25, ez + 0.2, 1.7, 2.0, 1.25), 1.2);
    // eyeball
    const eb = Math.hypot(x - ex, y + 6.55, z - ez) - 1.25;
    // eyelids: shells around the eyeball, upper heavy and hooded, drooping at outer corner
    const dz = z - ez;
    const outer = (x - ex) * s; // + toward outer corner
    const u = clamp(outer / 1.5, -1, 1);
    const upperLine = 0.1 + 0.4 * (1 - u * u) - 0.14 * Math.max(u, 0); // droops toward the outer corner
    const lowerLine = 0.02 - 0.46 * (1 - u * u);
    const shell = Math.hypot(x - ex, y + 6.55, z - ez) - 1.5;
    const up = smax(shell, upperLine - dz, 0.3);
    const lo = smax(shell + 0.08, dz - lowerLine, 0.3);
    let eye = smin(eb, up, 0.2);
    eye = smin(eye, lo, 0.2);
    // heavy fold over the upper lid
    eye = smin(eye, ell(x, y, z, ex + s * 0.3, -7.35, ez + 1.15, 1.5, 0.55, 0.36), 0.4);
    f = smin(f, eye, 0.3);
    // iris ring and drilled pupil, looking slightly down and ahead
    const ix = x - ex, iz = z - (ez - 0.08);
    const ir = Math.hypot(ix, iz);
    const onBall = sstep(0.16, 0.03, eb) * sstep(-6.8, -7.4, y);
    f += onBall * (0.07 * Math.exp(-sq((ir - 0.55) / 0.12)) + 0.17 * Math.exp(-sq(ir / 0.23)));
    // under-eye bags
    f -= 0.15 * gauss(x, y, z, ex + s * 0.1, -7.95, ez - 1.25, 1.3, 0.8, 0.38);
    f += 0.1 * gauss(x, y, z, ex + s * 0.2, -8.1, ez - 1.75, 1.4, 1.0, 0.25);
  }
  // ---------- nose: long, large, fleshy tip leaning a hair to his left ----------
  {
    let n = cap(x * 0.78, y, z, 0, -8.85, 0.9, 0.1, -10.95, -3.6, 0.6, 0.8);
    n = smin(n, Math.hypot(x - 0.15, y + 10.65, z + 4.0) - 0.98, 0.7);
    for (const s of [-1, 1]) {
      n = smin(n, ell(x, y, z, s * 1.12 + 0.08, -9.75, -4.55, 0.62, 0.8, 0.56), 0.7);
    }
    // columella / under-tip
    n = smin(n, cap(x, y, z, 0.12, -10.6, -4.85, 0.05, -9.5, -5.3, 0.42, 0.4), 0.3);
    f = smin(f, n, 0.85);
    // nostrils
    for (const s of [-1, 1]) {
      f = smax(f, -ell(x, y, z, s * 0.64 + 0.08, -9.6, -5.34, 0.32, 0.45, 0.2), 0.22);
      // alar crease
      f += 0.14 * Math.exp(-sq((Math.hypot((x - s * 1.25) / 1.0, (z + 4.5) / 0.85) - 1.0) / 0.2)) * sstep(-8, -9.5, y);
    }
    // nasion dip
    f += 0.25 * gauss(x, y, z, 0, -8.7, 1.25, 0.8, 1.0, 0.5);
  }
  // ---------- mouth: wide, thin upper lip, full projecting lower lip, corners turned down ----------
  {
    const mz = -8.45;
    const mw = 2.55;
    // philtrum columns and groove
    f += 0.1 * gauss(x, y, z, 0, -9.0, -6.5, 0.35, 1.0, 0.9);
    for (const s of [-1, 1]) f -= 0.07 * gauss(x, y, z, s * 0.45, -9.0, -6.6, 0.25, 1.0, 0.9);
    // upper lip
    const t = clamp(x / mw, -1, 1);
    const curveDown = 0.45 * t * t; // corners pull down
    const arch = 0.21 * x * x; // the mouth wraps round the face
    // upper lip: thin, with a soft cupid's bow
    const bow = 0.08 * Math.exp(-sq(x / 0.45));
    let lip = ell(x, y - arch, z, 0, -8.75, mz + 0.3 - curveDown * 0.5 + bow, mw * 0.95, 0.55, 0.36);
    f = smin(f, lip, 0.35);
    // lower lip, fuller and pushed forward, Lincoln's most projecting feature of the mouth
    lip = ell(x, y - arch, z, 0, -8.8, mz - 0.5 - curveDown * 0.6, mw * 0.78, 0.7, 0.52);
    f = smin(f, lip, 0.4);
    // mouth line
    const lineZ = mz - curveDown * 0.85 + 0.03 * Math.sin(x * 2.0);
    if (Math.abs(x) < mw + 0.4 && y < -6.5) {
      const w = 0.17 + 0.03 * (1 - t * t);
      f += 0.17 * Math.exp(-sq((z - lineZ) / w)) * sstep(mw + 0.35, mw - 0.4, Math.abs(x));
    }
    // fold under the lower lip
    f += 0.14 * gauss(x, y, z, 0, -8.9, mz - 1.45, 1.7, 1.2, 0.45);
  }
  // ---------- lines of the face ----------
  if (front > 0) {
    let g = 0;
    for (const s of [-1, 1]) {
      const k = s > 0 ? 0.92 : 1.0;
      // nasolabial folds: deep, from the nostril wing round the mouth corner and down
      g += k * groove(x, z, [[s * 1.85, -4.6], [s * 2.6, -5.9], [s * 3.15, -7.4], [s * 3.4, -8.9], [s * 3.35, -10.3]], 0.28, 0.32);
      // second, softer cheek line outside it
      g += k * groove(x, z, [[s * 3.4, -3.2], [s * 4.2, -5.2], [s * 4.6, -7.4]], 0.3, 0.16);
      // crow's feet
      for (let i = 0; i < 3; i++) {
        const z0 = 0.2 + (s > 0 ? 0.3 : 0) + (i - 1) * 0.42;
        g += groove(x, z, [[s * 4.55, z0], [s * 5.5, z0 + (i - 1) * 0.3 - 0.05]], 0.13, 0.08);
      }
      // line under the eye bags
      { const l = s > 0 ? 0.3 : 0; g += groove(x, z, [[s * 2.0, -1.0 + l], [s * 2.6, -1.45 + l], [s * 3.3, -1.62 + l], [s * 4.0, -1.5 + l], [s * 4.6, -1.2 + l]], 0.17, 0.06); }
      // vertical frown lines between the brows
      g += groove(x, z, [[s * 0.55, 1.6], [s * 0.7, 3.4]], 0.17, 0.16);
      // mouth-corner furrow down into the beard
      g += groove(x, z, [[s * 2.75, -8.9], [s * 2.6, -10.2]], 0.16, 0.15);
    }
    // forehead furrows, irregular
    const fw = [[5.0, 0.0, 0.2, 0.17], [6.05, 0.25, -0.2, 0.14], [7.1, -0.1, 0.15, 0.1], [4.05, 0.0, 0.0, 0.08]];
    for (const [z0, tilt, wob, d] of fw) {
      const zc = z0 + tilt * x / 4 + 0.35 * (x / 4.5) ** 2 + wob * Math.sin(x * 1.1 + z0);
      const reach = 4.6 + 0.4 * Math.sin(z0 * 3);
      g += d * Math.exp(-sq((z - zc) / 0.16)) * sstep(reach, reach - 1.5, Math.abs(x + 0.3 * Math.sin(z0)));
    }
    f += g * front;
    // the mole on his right cheek, above the corner of the mouth
    f -= 0.3 * gauss(x, y, z, -2.35, -9.0, -6.45, 0.33, 1.2, 0.33);
  }
  return f;
}

// beard and hair as thickness laid over the skin
// jaw skeleton the beard grows round: sideburn top, jaw angle, along the mandible, chin centre
const JAW = [[6.35, -1.0, 0.8, 1.0, 0.16], [6.2, -0.6, -4.2, 1.6, 0.3], [5.3, 1.1, -8.4, 2.4, 0.38], [3.9, -2.5, -10.6, 2.5, 0.5], [2.5, -6.1, -12.2, 2.8, 0.85], [0.0, -7.2, -12.6, 3.15, 1.05]];
const JAWL = (() => { const L = [0]; for (let k = 1; k < JAW.length; k++) L.push(L[k - 1] + Math.hypot(JAW[k][0] - JAW[k - 1][0], JAW[k][1] - JAW[k - 1][1], JAW[k][2] - JAW[k - 1][2])); return L; })();
function beardT(x, y, z) {
  const ax = Math.abs(x);
  // nearest point on the jaw skeleton
  let best = 1e9, R = 0, T = 0, along = 0;
  for (let k = 0; k < JAW.length - 1; k++) {
    const a = JAW[k], b = JAW[k + 1];
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const h = clamp(((ax - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    const d = Math.hypot(ax - a[0] - bx * h, y - a[1] - by * h, z - a[2] - bz * h);
    if (d < best) { best = d; R = mix(a[3], b[3], h); T = mix(a[4], b[4], h); along = mix(JAWL[k], JAWL[k + 1], h); }
  }
  const zone = sstep(R + 0.6, R - 0.45, best);
  if (zone <= 0) return 0;
  // keep the lips and the upper lip clear
  const lipClear = 1 - Math.exp(-Math.pow(sq(ax / 3.2) + sq((z + 8.6) / 1.6), 1.6)) * sstep(-6, -8, y);
  // a fuller, slightly pointed tuft under the chin
  let t = T + 0.4 * gauss(x, y, z, 0, -8.6, -13.9, 2.0, 1.8, 1.2);
  // locks hang downward: grooves run across the jaw line
  const sideSign = x >= 0 ? 1 : -1;
  const u = (JAWL[JAWL.length - 1] - along) * sideSign; // continuous across the chin
  const wave = Math.sin(u * 4.6 + 0.9 * Math.sin(z * 1.3 + u * 0.8));
  t += (0.17 * wave * wave - 0.085 + 0.05 * noise3(x * 1.4, y * 1.4, z * 1.4)) * sstep(0.15, 0.5, T);
  t *= sstep(R + 0.5, R - 1.5, best); // locks thin out toward the edges and melt into the skin
  return Math.max(0, t) * zone * lipClear;
}

// hair: whorl at the crown on his left, part runs forward on his left, locks swept to his right and down
const C0 = [0, 1.4, 3.2];
const WH = (() => { const v = [0.3, 0.42, 0.86]; const l = Math.hypot(...v); return v.map((a) => a / l); })();
function hairT(x, y, z) {
  const ux = x - C0[0], uy = y - C0[1], uz = z - C0[2];
  const ang = Math.atan2(x, -(y - 1.2)); // 0 front, +pi/2 his left, -pi/2 his right, pi back
  const deg = ang * 180 / Math.PI;
  const ad = Math.abs(deg);
  // hairline height (z) around the head
  let line;
  if (ad < 22) line = 8.4 + 0.4 * Math.cos(ang * 6) - 0.25 * sstep(0, -3, x);
  else if (ad < 48) line = mix(8.2, 5.6, sstep(22, 48, ad));
  else if (ad < 75) line = mix(5.6, 2.6, sstep(48, 75, ad));
  else if (ad < 100) line = mix(2.6, 2.2, sstep(75, 100, ad)); // just over the ear tops
  else line = mix(2.2, -9.5, sstep(100, 165, ad));
  const zw = mix(1.7, 3.4, sstep(20, 45, ad));
  const zone = sstep(line - 0.35, line - 0.35 + zw, z);
  if (zone <= 0) return 0;
  // volume: bushy at the sides, thick on top, his right side puffs out
  let t = 1.4 + 0.4 * sstep(40, 85, ad) * sstep(-4, 5, z) + 0.6 * sstep(9, 13, z) * sstep(2, -6, y);
  t += 0.55 * sstep(-2.5, -6.5, x) * sstep(-2, 6, z) * sstep(4, -1, y);
  t += 0.7 * gauss(x, y, z, -2.8, -6.5, 10.2, 3.2, 3.0, 2.2) + 0.45 * gauss(x, y, z, 2.0, -3.0, 12.6, 3.5, 3.5, 2.0);
  t *= mix(0.4, 1, sstep(line, line + 2.8, z)); // thinner at the edge
  // locks flowing away from the whorl
  const l = Math.hypot(ux, uy, uz) || 1;
  const d = [ux / l, uy / l, uz / l];
  const cosw = clamp(d[0] * WH[0] + d[1] * WH[1] + d[2] * WH[2], -1, 1);
  const polar = Math.acos(cosw); // distance from whorl
  // azimuth around whorl axis
  const ref = [0, -1, 0];
  const rr = ref[0] * WH[0] + ref[1] * WH[1] + ref[2] * WH[2];
  const e1 = [ref[0] - rr * WH[0], ref[1] - rr * WH[1], ref[2] - rr * WH[2]];
  const e1l = Math.hypot(...e1); e1[0] /= e1l; e1[1] /= e1l; e1[2] /= e1l;
  const e2 = [WH[1] * e1[2] - WH[2] * e1[1], WH[2] * e1[0] - WH[0] * e1[2], WH[0] * e1[1] - WH[1] * e1[0]];
  let az = Math.atan2(d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2], d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2]);
  // swirl: locks curve as they leave the whorl
  az += 0.3 * polar + 0.2 * Math.sin(polar * 4.0);
  const nLocks = 22;
  const s = az / (2 * Math.PI) * nLocks;
  const idx0 = Math.floor(s + 1000) - 1000;
  const idx = ((idx0 % nLocks) + nLocks) % nLocks; // periodic round the whorl
  const frac = s - idx;
  const amp = 0.7 + 0.5 * hash(idx);
  const lumpy = 0.85 + 0.2 * Math.sin(polar * (5 + 3 * hash(idx + 7)) + hash(idx + 3) * 6);
  const prof = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac); // rounded lock cross-section
  const lock = 0.5 * sstep(0.08, 0.4, polar) * (amp * lumpy * (Math.sqrt(prof * prof + 0.02) - 0.1414) - 0.45);
  // finer strand lines inside each lock
  const strands = 0.05 * sstep(0.25, 0.6, polar) * Math.sin(s * Math.PI * 6 + polar * 2);
  // part line on his left, from the whorl forward
  let partG = 0;
  if (x > 0) {
    const dpx = x - 3.6 - 0.2 * (y + 4) / 8;
    partG = 0.5 * Math.exp(-sq(dpx / 0.45)) * sstep(8, 10.5, z) * sstep(5.5, 3, y);
  }
  const poleFade = sstep(1.0, 5.0, Math.hypot(x - 0, y - 1.5));
  t += (lock + strands + 0.18 * noise3(x * 0.6, y * 0.6, z * 0.6)) * poleFade;
  t -= partG;
  return Math.max(0, t) * zone;
}

// ---------- clothing and torso ----------
const neckAxis = (z) => [0, mix(1.8, 1.0, clamp((-6 - z) / 20, 0, 1))];
function torso(x, y, z) {
  const ax = Math.abs(x);
  // chest, back, sloping shoulders
  let f = ell(x, y, z, 0, 0.2, -33.5, 13.6, 8.6, 11.5);
  f = smin(f, ell(x, y, z, 0, 3.4, -31.5, 13.2, 7.4, 11.0), 3);
  f = smin(f, cap(ax, y, z, 6.0, 1.8, -23.0, 15.0, 2.2, -27.4, 5.0, 5.2), 4.0);
  f = smin(f, cap(x, y, z, 0, 1.2, -24.5, 0, 1.0, -28, 6.2, 7.0), 3.0); // neck root / trapezius
  // classic rounded truncation of the bust
  // one elliptical sweep from the shoulders round under the chest
  const ux = x / 19.0, uz = (z + 22.0) / 19.0;
  let cut;
  if (z < -22.0) cut = (Math.hypot(ux, uz) - 1) * 17.0;
  else cut = (Math.abs(ux) - 1) * 19.0;
  f = smax(f, cut, 0.7);
  f = smax(f, -40.0 - z, 0.5);
  return f;
}

function clothes(x, y, z, f) {
  const ax = Math.abs(x);
  const [nx, ny] = neckAxis(z);
  const rn = Math.hypot(x - nx, y - ny);
  const angN = Math.atan2(x - nx, -(y - ny)); // 0 at front
  const adeg = Math.abs(angN) * 180 / Math.PI;
  // front of the coat: lapels, waistcoat, shirt front
  if (y < -2 && z < -16.5) {
    const open = (zz) => clamp(5.6 * (zz + 37) / 18, 0, 8); // half-width of the coat opening
    const w = open(z);
    const inside = sstep(w + 0.35, w - 0.35, ax) * sstep(-16.5, -19.5, z);
    f += 0.6 * inside * sstep(0.3, 2.5, w);
    // lapel: raised band outside the opening, with a notch
    const lw = 4.4 - 0.12 * (z + 20);
    const lap = sstep(w - 0.35, w + 0.35, ax) * sstep(w + lw + 0.4, w + lw - 0.4, ax) * sstep(-34.5, -32.5, z) * sstep(-17.5, -19.5, z);
    const notch = Math.exp(-sq((z + 21.7 - 0.25 * (ax - w)) / 0.18)) * sstep(w + 1.0, w + 2.4, ax) * sstep(w + lw, w + lw - 0.8, ax);
    f -= 0.38 * lap;
    f += 0.35 * notch;
    // waistcoat opening with the shirt front, and buttons
    const ws = clamp(2.6 * (z + 28.5) / 9.5, 0, 6);
    const inShirt = sstep(ws + 0.3, ws - 0.3, ax) * inside;
    f += 0.45 * inShirt;
    for (const bz of [-29.6, -32.4, -35.0]) {
      f -= 0.3 * Math.exp(-(sq(x / 0.38) + sq((z - bz) / 0.38))) * inside;
    }
    // shirt studs
    for (const bz of [-21.2, -23.8]) f -= 0.12 * Math.exp(-(sq(x / 0.22) + sq((z - bz) / 0.22))) * inShirt;
    // cloth folds
    f += 0.12 * Math.sin(x * 0.9 + z * 0.35) * sstep(w + lw, w + lw + 2, ax) * sstep(-21, -26, z);
  }
  // folds and seams on shoulders and back
  f += 0.08 * Math.sin(z * 0.8 + x * 0.25) * sstep(8, 14, ax);
  // coat collar: stands up behind the neck, folds down into the lapels at the front
  const ctop = mix(-26, -13.6, sstep(20, 140, adeg));
  const collarCoat = Math.max(Math.abs(rn - 6.6) - 0.75, Math.max(z - ctop, -24 - z));
  f = smin(f, collarCoat - 0.0, 0.6);
  // shirt collar band with turned-down points at the front
  const shirtTop = mix(-16.9, -15.2, sstep(30, 150, adeg));
  const shirt = Math.max(Math.abs(rn - 5.7) - 0.55, Math.max(z - shirtTop, -21 - z));
  f = smin(f, shirt, 0.3);
  for (const s of [-1, 1]) {
    const tip = ell(x, y, z, s * 2.3, -5.75, -19.0, 1.7, 0.45, 1.35);
    f = smin(f, tip, 0.3);
  }
  // bow tie, a little askew
  {
    const rot = 0.08;
    const xr = x * Math.cos(rot) - (z + 18.4) * Math.sin(rot);
    const zr = x * Math.sin(rot) + (z + 18.4) * Math.cos(rot);
    let b = ell(xr, y, zr, 0, -6.45, 0, 0.75, 0.65, 0.72);
    for (const s of [-1, 1]) {
      const wing = ell(xr, y, zr, s * 2.0, -6.0, 0.0, 1.75, 0.6, 0.95 + 0.18 * Math.abs(xr - s * 1.0));
      b = smin(b, wing, 0.35);
      // tails hanging below
      b = smin(b, ell(xr, y, zr, s * 0.9, -6.1, -1.5, 0.55, 0.4, 1.0), 0.3);
    }
    // pinch grooves on the wings
    b += 0.12 * Math.exp(-sq((Math.abs(xr) - 1.9) / 0.15)) * (y < -5 ? 1 : 0);
    f = smin(f, b, 0.25);
  }
  return f;
}

const NECK_END = -23.0; // the neck runs down inside the coat and ends here, hidden
function sdfHead(x, y, z) {
  let h = headBase(x, y, z);
  if (h < 4) h = headDetail(x, y, z, h);
  if (h < 3.5) h -= Math.max(beardT(x, y, z), hairT(x, y, z));
  return smax(h, NECK_END - z, 0.5);
}
const DZ = 2.6; // the coat sits this much higher on the neck than first drafted
function sdfTorso(x, y, zw) {
  const z = zw - DZ;
  let t = torso(x, y, z);
  if (t < 12) t = clothes(x, y, z, t);
  const [nx, ny] = neckAxis(z);
  const adeg = Math.abs(Math.atan2(x - nx, -(y - ny))) * 180 / Math.PI;
  const topZ = Math.min(-15.3, Math.max(mix(-16.9, -15.2, sstep(30, 150, adeg)), mix(-26, -13.6, sstep(20, 140, adeg))) + 0.05);
  return smax(t, z - topZ, 0.25);
}

// ---------- sampling ----------
const ZB = -40.0 + DZ; // bust bottom
const AX = [0, 1.5]; // torso axis
const SH = [0, 1.6, -0.5]; // star centre for the head rays; it rises for the upper rows

function march(fn, o, d, tmax) {
  let t = tmax, fp = fn(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t), tp = t;
  let it = 0;
  while (it++ < 800) {
    const step = fp > 1.5 ? fp * 0.6 : Math.max(Math.min(fp * 0.5, 0.2), 0.004);
    tp = t; t -= step;
    if (t <= 0) return 0;
    const f = fn(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    if (f < 0) {
      let a = t, b = tp;
      for (let k = 0; k < 30; k++) {
        const m = 0.5 * (a + b);
        if (fn(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) a = m; else b = m;
      }
      return 0.5 * (a + b);
    }
    fp = f;
  }
  return t;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// column angles from the front (-Y), positive toward +X; denser at the front
function makeCols(n, c) {
  const out = [];
  for (let i = 0; i < n; i++) { const u = -1 + 2 * i / n; out.push(Math.PI * ((1 - c) * u + c * u * u * u)); }
  return out;
}

// a sampled sheet: grid of rays (origin, dir, length); rows [r0,r1) may be smoothed/repaired
function makeSheet(nu, nv) {
  const S = { nu, nv, O: [], D: [], R: [], P: [], fixed: [] };
  for (let j = 0; j < nv; j++) { S.O.push(new Array(nu)); S.D.push(new Array(nu)); S.R.push(new Array(nu)); S.P.push(new Array(nu)); S.fixed.push(false); }
  return S;
}
function upd(S, j, i) { const O = S.O[j][i], d = S.D[j][i], r = S.R[j][i]; S.P[j][i] = [O[0] + d[0] * r, O[1] + d[1] * r, O[2] + d[2] * r]; }
function smoothPass(S, w, mask) {
  const nr = S.R.map((row) => row.slice());
  for (let j = 1; j < S.nv - 1; j++) {
    if (S.fixed[j] || S.fixed[j - 1] || S.fixed[j + 1]) continue;
    for (let i = 0; i < S.nu; i++) {
      if (mask && !mask[j][i]) continue;
      const avg = (S.R[j - 1][i] + S.R[j + 1][i] + S.R[j][(i + 1) % S.nu] + S.R[j][(i - 1 + S.nu) % S.nu]) / 4;
      nr[j][i] = mix(S.R[j][i], avg, w);
    }
  }
  for (let j = 0; j < S.nv; j++) for (let i = 0; i < S.nu; i++) { S.R[j][i] = nr[j][i]; upd(S, j, i); }
}
function repair(S, label) {
  const g = (j, i) => S.P[clamp(j, 0, S.nv - 1)][(i + S.nu) % S.nu];
  let it = 0, nbad = 0;
  do {
    const mask = S.R.map((row) => row.map(() => false));
    nbad = 0;
    for (let j = 1; j < S.nv - 2; j++) for (let i = 0; i < S.nu; i++) {
      const a = g(j, i), b = g(j, i + 1), c = g(j + 1, i), d = g(j + 1, i + 1);
      const ref = nrm(cr(sub(g(j + 2, i), g(j - 1, i)), sub(g(j, i + 2), g(j, i - 1))));
      let worst = 1;
      for (const [p, q, r] of [[a, c, b], [b, c, d], [a, c, d], [a, d, b]]) worst = Math.min(worst, dt(nrm(cr(sub(q, p), sub(r, p))), ref));
      // sharp creases: consecutive segments along a row or a column turning back on themselves
      const t1 = nrm(sub(a, g(j - 1, i))), t2 = nrm(sub(c, a));
      const u1 = nrm(sub(a, g(j, i - 1))), u2 = nrm(sub(b, a));
      worst = Math.min(worst, dt(t1, t2) + 0.25, dt(u1, u2) + 0.25);
      if (worst < 0.3) {
        nbad++;
        if (it === 79 && nbad < 30) console.log('  bad', j, i, worst.toFixed(2), a.map((v) => v.toFixed(1)).join(','));
        if (process.env.RDBG && it === 0 && label === 'head') console.log('  first', j, i, worst.toFixed(2), a.map((v) => v.toFixed(1)).join(','));
        for (let dj = -1; dj <= 2; dj++) for (let di = -1; di <= 2; di++) {
          const jj = j + dj; if (jj >= 1 && jj < S.nv - 1) mask[jj][(i + di + S.nu) % S.nu] = true;
        }
      }
    }
    if (nbad) smoothPass(S, 0.6, mask);
  } while (nbad && ++it < 80);
  console.log(label, 'repair passes', it, 'remaining', nbad);
}
function roundPole(S, j0, j1, dir) {
  // rows near a pole relax toward a circle (dir: +1 counting from j0 downward)
  const K = Math.abs(j1 - j0);
  for (let k = 0; k < K; k++) {
    const j = j0 + dir * k;
    const mean = S.R[j].reduce((u, v) => u + v, 0) / S.nu;
    const w = Math.pow(1 - k / K, 1.5);
    for (let i = 0; i < S.nu; i++) { S.R[j][i] = mix(S.R[j][i], mean, w); upd(S, j, i); }
  }
}

// origin height of the head rays as a function of ray elevation: low for the mouth (to see the lip tops),
// level with the eyes for the lids, high for the hair. It only ever rises with phi, so rays never cross.
const OZT = [[-1.6, -4.5], [-0.45, -4.5], [-0.25, -2.5], [-0.06, -0.1], [0.06, 0.35], [0.25, 1.4], [0.6, 4.0], [1.25, 6.5], [1.6, 6.5]];
function originZ(phi) {
  for (let k = 0; k < OZT.length - 1; k++) if (phi <= OZT[k + 1][0]) { const t = sstep(OZT[k][0], OZT[k + 1][0], phi); return mix(OZT[k][1], OZT[k + 1][1], t); }
  return OZT[OZT.length - 1][1];
}
// ----- head sheet: rays from a centre inside the head, crown pole to a pole inside the neck end -----
const HU = LOW ? 128 : +(process.env.HU || 240), HV = LOW ? 110 : +(process.env.HV || 210);
const head = makeSheet(HU, HV);
{
  const cols = makeCols(HU, 0.45);
  const phiTop = Math.PI / 2 - 0.022, phiBot = -Math.PI / 2 + 0.05;
  // row elevations: even, weighted arc length down the front and back profiles, so the face gets dense rows
  const NF = 3000, phis = [], cum = [0];
  let prevF = null, prevB = null;
  for (let k = 0; k < NF; k++) {
    const phi = mix(phiTop, phiBot, k / (NF - 1));
    phis.push(phi);
    const O = [SH[0], SH[1], originZ(phi)];
    const dF = [0, -Math.cos(phi), Math.sin(phi)], dB = [0, Math.cos(phi), Math.sin(phi)];
    const rF = march(sdfHead, O, dF, 45), rB = march(sdfHead, O, dB, 45);
    const pF = [O[1] + dF[1] * rF, O[2] + dF[2] * rF], pB = [O[1] + dB[1] * rB, O[2] + dB[2] * rB];
    if (k > 0) {
      const wF = pF[1] > -15 && pF[1] < 7 ? 2.2 : 1.0; // face band
      const wB = pB[1] < -12 ? 0.4 : 1.0; // hidden neck end
      cum.push(cum[k - 1] + wF * Math.hypot(pF[0] - prevF[0], pF[1] - prevF[1]) * 0.6 + wB * Math.hypot(pB[0] - prevB[0], pB[1] - prevB[1]) * 0.4 + 0.02);
    }
    prevF = pF; prevB = pB;
  }
  const rowPhi = [];
  for (let j = 0, k = 0; j < HV; j++) {
    const target = cum[NF - 1] * j / (HV - 1);
    while (k < NF - 2 && cum[k + 1] < target) k++;
    const t = (target - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]);
    rowPhi.push(mix(phis[k], phis[k + 1], clamp(t, 0, 1)));
  }
  for (let j = 0; j < HV; j++) {
    const phi = rowPhi[j];
    for (let i = 0; i < HU; i++) {
      const th = cols[i];
      const d = [Math.cos(phi) * Math.sin(th), -Math.cos(phi) * Math.cos(th), Math.sin(phi)];
      const O = [SH[0], SH[1], originZ(phi)];
      head.O[j][i] = O; head.D[j][i] = d; head.R[j][i] = march(sdfHead, O, d, 45); upd(head, j, i);
    }
  }
  smoothPass(head, +(process.env.GS ?? 0.3));
  roundPole(head, 0, Math.round(HV * 0.06), 1);
  roundPole(head, HV - 1, HV - 1 - Math.round(HV * 0.05), -1);
  repair(head, 'head');
}

// ----- torso sheet: horizontal rays from the vertical axis; flat cap at the collar top, flat bottom -----
const TU = LOW ? 128 : +(process.env.TU || 200), TV = LOW ? 70 : +(process.env.TV || 110);
const torsoS = makeSheet(TU, TV);
{
  const cols = makeCols(TU, 0.3);
  const NCAP = Math.round(TV * 0.08), NBOT = Math.round(TV * 0.06), NRAY = TV - NCAP - NBOT;
  for (let i = 0; i < TU; i++) {
    const th = cols[i];
    const dx = Math.sin(th), dy = -Math.cos(th);
    // highest z with material in this direction (top of the collar)
    let lo = -28, hi = -6;
    for (let k = 0; k < 40; k++) {
      const m = 0.5 * (lo + hi);
      if (march(sdfTorso, [AX[0], AX[1], m], [dx, dy, 0], 40) > 0.5) lo = m; else hi = m;
    }
    const ztop = lo - 0.25;
    for (let j = 0; j < NRAY; j++) {
      const s = j / (NRAY - 1);
      const z = mix(ztop, ZB + 0.05, Math.pow(s, 1.25));
      const O = [AX[0], AX[1], z], d = [dx, dy, 0];
      torsoS.O[NCAP + j][i] = O; torsoS.D[NCAP + j][i] = d; torsoS.R[NCAP + j][i] = march(sdfTorso, O, d, 45);
      upd(torsoS, NCAP + j, i);
    }
    const R0 = 3.0;
    const top = torsoS.R[NCAP][i];
    for (let j = 0; j < NCAP; j++) {
      const s = 0.25 + 0.75 * (j / NCAP); // pole ring near the axis, outward to the collar edge
      const w = 1 - j / NCAP;
      torsoS.O[j][i] = [AX[0], AX[1], mix(-17.5 + DZ, ztop, (j / NCAP) ** 2 * (3 - 2 * j / NCAP))]; torsoS.D[j][i] = [dx, dy, 0]; torsoS.R[j][i] = mix(top, R0, w) * s;
      upd(torsoS, j, i);
    }
    const bot = torsoS.R[NCAP + NRAY - 1][i];
    for (let j = 0; j < NBOT; j++) {
      const s = 1 - (j + 1) / NBOT * 0.85;
      const w = (j + 1) / NBOT;
      torsoS.O[NCAP + NRAY + j][i] = [AX[0], AX[1], ZB]; torsoS.D[NCAP + NRAY + j][i] = [dx, dy, 0];
      torsoS.R[NCAP + NRAY + j][i] = mix(bot, 8.0, w) * s;
      upd(torsoS, NCAP + NRAY + j, i);
    }
  }
  for (let j = 0; j < NCAP - 1; j++) torsoS.fixed[j] = true;
  for (let j = NCAP + NRAY + 1; j < TV; j++) torsoS.fixed[j] = true;
  smoothPass(torsoS, 0.25);
  repair(torsoS, 'torso');
}

if (process.env.SELFX2) {
  const { selfx2 } = await import('./selfx2.mjs'); // debugging helper, not shipped
  for (const [nm, S] of [['head', head], ['torso', torsoS]]) for (const dg of [0, 1]) {
    const o = selfx2(S.P, S.nu, S.nv, dg); console.log(nm, 'selfx2 diag', dg, o.length); for (const r of o.slice(0, 10)) console.log(r);
  }
}

// ---------- write the Sculta file ----------
const SC = 0.01;
const f5 = (v) => (v * SC).toFixed(5).replace(/0+$/, '').replace(/\.$/, '').replace(/^-0$/, '0');
const sheetText = (S) => S.P.map((row) => '[' + row.map((p) => `(${f5(p[0])},${f5(p[1])},${f5(p[2])})`).join(',') + ']').join(',\n');
const T = process.env.THK || '0.0005';
const DEC = LOW ? 0 : +(process.env.DEC ?? 0.3); // torso decimation
const HDEC = +(process.env.HDEC ?? 0.56); // head decimation
const out = [];
out.push('# The Lincoln Test: marble portrait bust of Abraham Lincoln');
out.push('# Surfaces are ray-sampled from a sculpted distance field in make.mjs and built by Sculta.');
out.push(`head = sheet([\n${sheetText(head)}\n], t=${T}, closed=true)` + (DEC ? ` | decimate(ratio=${HDEC})` : '') + ' | smooth(angle=75)');
out.push(`torso = sheet([\n${sheetText(torsoS)}\n], t=${T}, closed=true)` + (DEC ? ` | decimate(ratio=${DEC})` : '') + ' | smooth(angle=75)');
{
  const top = head.P[0].reduce((u, p) => [u[0] + p[0] / HU, u[1] + p[1] / HU, u[2] + p[2] / HU], [0, 0, 0]);
  out.push(`crown = sphere(${(0.45 * SC).toFixed(4)}) | scale(1,1,0.4) | move(${(top[0] * SC).toFixed(4)},${(top[1] * SC).toFixed(4)},${((top[2] - 0.08) * SC).toFixed(4)}) | smooth(angle=80)`);
}
const zb = ZB * SC;
const P = (r, z) => `(${r.toFixed(4)},${(zb + z).toFixed(4)})`;
out.push(`socle = revolve([${[P(0, 0.002), P(0.074, 0.002), P(0.08, -0.004), P(0.077, -0.011), P(0.061, -0.019), P(0.054, -0.034), P(0.055, -0.058), P(0.065, -0.073), P(0.089, -0.083), P(0.097, -0.093), P(0.097, -0.105), P(0, -0.105)].join(',')}], segs=96) | smooth(angle=50)`);
out.push(`plinth = box(0.25,0.25,0.06) | move(0,0.015,${(zb - 0.135).toFixed(4)}) | bevel(all, 0.004, segs=2) | smooth(angle=40)`);
const plinthBackY = 0.015 + 0.125;
out.push(`signature = text3d("Claude Opus 5.5", height=0.016, depth=0.0025) | rot(90,0,180) | move(0,${plinthBackY.toFixed(4)},${(zb - 0.135).toFixed(4)})`);
fs.writeFileSync(LOW ? 'low.sculta' : 'bust.sculta', out.join('\n') + '\n');
console.log('wrote', LOW ? 'low.sculta' : 'bust.sculta', 'head', HU, 'x', HV, 'torso', TU, 'x', TV);
