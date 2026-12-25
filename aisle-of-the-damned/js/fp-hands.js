// The hands of first person (js/fp-body.js): seen from a hand's breadth away they want fingers with joints, a thumb and a palm, which
// the figure's own fists (a hundred points, made for a figure 110 px tall) have not. Shaped here by code, in the colour and the material of the
// hero's own hand or glove, and worn in its place. In the frame of the grip: what is held runs along Y (its top at -Y, where the
// thumb is), the wrist is at +Z, the back of the hand at +X for a left hand and at -X for a right one.
import * as THREE from 'three';

export const JOINTS = 14;                       // four fingers of three joints, a thumb of two
export const WRIST = 0.107;                      // how far up from the grip the wrist is (metres, for a hand of size 1)
const LEN = [[0.041, 0.028, 0.023], [0.044, 0.031, 0.025], [0.042, 0.029, 0.024], [0.036, 0.024, 0.021]], LEN3 = [LEN[0], LEN[1], LEN[3]];
const THUMB = [0.004, -0.040, 0.046], T_LEN = [0.038, 0.031], T_REST = new THREE.Vector3(-0.3, -0.55, -0.78).normalize();
const row = n => (n === 3 ? [-0.034, 0.0, 0.034] : [-0.0375, -0.0125, 0.0125, 0.0365]);
// where each joint is in the hand at rest: fingers straight on, thumb along T_REST (size 1, a left hand)
function joints(n) {
  const out = [], len = n === 3 ? LEN3 : LEN;
  for (let i = 0; i < 4; i++) { const j = Math.min(i, n - 1), y = row(n)[j], z = -0.006 - (j === 0 || j === n - 1 ? 0 : 0.004); out.push([0.031, y, z], [0.031, y, z - len[j][0]], [0.031, y, z - len[j][0] - len[j][1]]); }
  out.push(THUMB, THUMB.map((v, k) => v + T_REST.getComponent(k) * T_LEN[0])); return out;
}
// Poses: the bend of each finger's three joints and how much more the next finger bends, the spread, and where the thumb's two bones point
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const POSE = {
  grip: { bend: [0.86, 1.28, 0.92], more: 0.03, spread: 0, thumb: [V(-0.62, -0.5, -0.6), V(-0.34, 0.2, -0.92)] },
  rest: { bend: [0.36, 0.52, 0.36], more: 0.09, spread: 0.05, thumb: [V(-0.42, -0.5, -0.76), V(-0.36, -0.1, -0.92)] },
  open: { bend: [0.10, 0.24, 0.18], more: 0.05, spread: 0.17, thumb: [V(-0.22, -0.8, -0.55), V(-0.2, -0.55, -0.8)] },
};
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1), p0 = new THREE.Vector3(), fold = new THREE.Matrix4();
// bones: JOINTS of them, from `at`; fist: the frame of the hand; s: 1 left, -1 right; w: how much of grip, rest and open; t: time, for a little life; close: how much farther a fist closes
export function bend(bones, at, fist, s, k, fingers, w, t, close = 1) {
  const J = REST[fingers] ||= joints(fingers), sum = f => w[0] * f(POSE.grip) + w[1] * f(POSE.rest) + w[2] * f(POSE.open);
  for (let i = 0; i < 4; i++) {
    const life = Math.sin(t * 1.3 + i * 0.8) * 0.045 * (1 - w[0]); let up = fist;
    for (let j = 0; j < 3; j++) {
      const n = i * 3 + j, r = J[n], from = j ? J[n - 1] : null, c = sum(P => P.bend[j] + P.more * i) * (1 + (close - 1) * w[0]) + life; e.set(j ? 0 : sum(P => P.spread) * (i - 1.4) * (fingers === 3 ? 1.3 : 1), c * s, 0, 'XYZ');
      p0.set((from ? r[0] - from[0] : r[0]) * s * k, (from ? r[1] - from[1] : r[1]) * k, (from ? r[2] - from[2] : r[2]) * k); bones[at + n].matrixWorld.multiplyMatrices(up, m4.compose(p0, q.setFromEuler(e), one)); up = bones[at + n].matrixWorld;
    }
  }
  d.copy(T_REST); d.x *= s;
  for (let j = 0; j < 2; j++) {      // (each of the thumb's bones by itself in the frame of the hand)
    a.set(0, 0, 0); for (let i = 0; i < 3; i++) a.addScaledVector(POSE[['grip', 'rest', 'open'][i]].thumb[j], w[i]); a.normalize(); a.x *= s;
    if (!j) { p0.fromArray(THUMB).multiplyScalar(k); p0.x *= s; } else p0.addScaledVector(b, T_LEN[0] * k); b.copy(a);
    bones[at + 12 + j].matrixWorld.multiplyMatrices(fist, fold.compose(p0, q.setFromUnitVectors(d, a), one));
  }
}
const REST = {};
export const unbend = (fingers, s, k) => (REST[fingers] ||= joints(fingers)).map(j => new THREE.Matrix4().makeTranslation(-j[0] * s * k, -j[1] * k, -j[2] * k));

// The shape. s, k, fingers as above; thin: of the fingers; wrist: its radius (metres); skin: bare, with nails; metal: jointed plates; cuff: the hem of a glove
// -> { pos, nor, col (a shade for the hand's own colour, 3 a point), trim (is it a hem), nail, bone, weight, index }; bone 0 = the hand, 1.. = its joints
export function shape({ s, k, fingers, thin = 1, wrist = 0.034, skin = false, metal = false, cuff = false, bare = false }) {
  const pos = [], shade = [], trim = [], nail = [], bone = [], weight = [], index = [], J = REST[fingers] ||= joints(fingers), warm = skin ? [1.02, 0.86, 0.82] : [0.8, 0.8, 0.84];
  // a skin over rings; ring: { c centre, r [along U, along V], b [bone, weight, bone, weight], f(angle) -> shade, sq squareness }
  function skinOver(rings, U, W, n, close = 3, extra = {}) {
    const at = pos.length / 3;
    const put = (x, y, z, r, f) => { pos.push(x * s * k, y * k, z * k); const l = f.length ? f : [f, f, f]; shade.push(...l); trim.push(extra.trim ? 1 : 0); nail.push(extra.nail ? 1 : 0); bone.push(r.b[0], r.b[2] ?? 0); weight.push(r.b[1], r.b[3] ?? 0); };
    for (const r of rings) for (let i = 0; i < n; i++) {
      const t = i / n * Math.PI * 2, p = 2 / (r.sq || 2), cu = Math.cos(t), cv = Math.sin(t), u = Math.sign(cu) * Math.abs(cu) ** p * r.r[0], v = Math.sign(cv) * Math.abs(cv) ** p * r.r[1];
      put(r.c[0] + U[0] * u + W[0] * v, r.c[1] + U[1] * u + W[1] * v, r.c[2] + U[2] * u + W[2] * v, r, r.f ? r.f(cu, cv) : 1);
    }
    // which way round: outwards, for this order of rings and this side
    const c0 = rings[0].c, c1 = rings.at(-1).c, ax = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], cr = [U[1] * W[2] - U[2] * W[1], U[2] * W[0] - U[0] * W[2], U[0] * W[1] - U[1] * W[0]], flip = (cr[0] * ax[0] + cr[1] * ax[1] + cr[2] * ax[2] > 0 ? 1 : -1) * s < 0;
    const tri = (x, y, z) => (flip ? index.push(x, z, y) : index.push(x, y, z));
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { const x = at + j * n + i, y = at + j * n + (i + 1) % n; tri(x, y, y + n); tri(x, y + n, x + n); }
    const cap = (r, j, tip, first) => { const c = pos.length / 3; put(...(tip || r.c), r, r.f ? r.f(0, 0) : 1); for (let i = 0; i < n; i++) { const x = at + j * n + i, y = at + j * n + (i + 1) % n; first ? tri(c, y, x) : tri(c, x, y); } };
    if (close & 1) cap(rings[0], 0, extra.tail, true); if (close & 2) cap(rings.at(-1), rings.length - 1, extra.tip, false);
  }
  const X = [1, 0, 0], Y = [0, 1, 0], tint = (f, w) => [f * (1 + (warm[0] - 1) * w), f * (1 + (warm[1] - 1) * w), f * (1 + (warm[2] - 1) * w)];
  // the palm: from inside the sleeve to the knuckles
  const wr = wrist / k, back = (cu, cv, f) => f * (cu < -0.2 ? 0.86 : 1) * (1 - 0.12 * Math.abs(cv) ** 4), H = [0, 1];
  skinOver([[bare ? 0.152 : 0.131, 0.014, wr * (bare ? 0.94 : 0.6), wr * (bare ? 1 : 0.6)], [0.122, 0.014, wr * 0.94, wr * 1.0], [0.097, 0.015, wr * 0.8 + 0.003, wr * 0.65 + 0.011, 0.92], [0.068, 0.018, 0.0245, 0.037], [0.042, 0.023, 0.0245, 0.0455], [0.016, 0.027, 0.0215, 0.0485], [-0.004, 0.030, 0.0175, 0.048], [-0.014, 0.0305, 0.0125, 0.044]]
    .map(([z, x, rx, ry, f = 1], i) => ({ c: [x, 0, z], r: [rx, ry], b: H, sq: i < 3 ? 2.1 : 2.6, f: (cu, cv) => (i === 6 && cu > 0.3 ? tint(1.08, skin ? 0.7 : 0) : back(cu, cv, f)) })), X, Y, 16, 3, { tail: [0.014, 0, bare ? 0.16 : 0.135] });
  // the fingers
  const len = fingers === 3 ? LEN3 : LEN, wide = (fingers === 3 ? 0.0158 : 0.0121) * thin;
  for (let i = 0; i < fingers; i++) {
    const [x, y, z] = J[i * 3], [A, B, C] = len[i], g = wide * (i === fingers - 1 ? 0.9 : i === 1 ? 1.04 : 1), b1 = 1 + i * 3, crease = metal ? 0.42 : 0.74, bulge = metal ? 1.1 : 1.05;
    const ring = (t, r, bw, f = 1, w = 0, flat = 1) => ({ c: [x + (t > A + B ? -0.0012 : 0), y, z - t], r: [g * r * flat, g * r], b: bw, sq: metal ? 2.5 : 2.15, f: (cu, cv) => tint(f * (cu < -0.4 ? 0.88 : 1) * (t < A * 0.7 ? 1 - 0.3 * Math.abs(cv) ** 3 : 1), cu > 0.2 ? w : w * 0.4) });
    skinOver([ring(-0.016, 0.95, H), ring(-0.003, 1.08, [0, 0.55, b1, 0.45], 1.1, 0.9), ring(A * 0.28, 1.02, [b1, 1]), ring(A * 0.7, 0.97, [b1, 1]), ring(A - 0.004, bulge, [b1, 0.7, b1 + 1, 0.3], 1.08, 0.7), ring(A + 0.0035, bulge * 0.99, [b1, 0.3, b1 + 1, 0.7], crease, 0.8), ring(A + B * 0.5, 0.94, [b1 + 1, 1]), ring(A + B - 0.003, 0.97, [b1 + 1, 0.7, b1 + 2, 0.3], 1.05, 0.5),
      ring(A + B + 0.003, 0.95, [b1 + 1, 0.3, b1 + 2, 0.7], crease * 1.05, 0.7), ring(A + B + C * 0.45, 0.92, [b1 + 2, 1], 1, 0.3), ring(A + B + C * 0.76, 0.78, [b1 + 2, 1], 1, 0.6, 0.92), ring(A + B + C * 0.94, 0.46, [b1 + 2, 1], 1, 0.7, 0.9)], X, Y, 9, 2, { tip: [x - 0.001, y, z - A - B - C] });
    if (skin && !metal) { const zc = z - A - B - C * 0.62, n = (t, r) => ({ c: [x + g * t, y, zc], r: [C * 0.34 * r, g * 0.62 * r], b: [b1 + 2, 1], sq: 2.6 }); skinOver([n(0.62, 1), n(0.86, 0.96), n(0.95, 0.72)], [0, 0, 1], Y, 8, 2, { nail: true }); }
  }
  // the thumb, from the ball of it in the palm
  {
    const D = T_REST, U = V(1, 0, 0).addScaledVector(D, -D.x).normalize(), W = new THREE.Vector3().crossVectors(D, U), g = 0.0142 * (0.4 + 0.6 * thin) * (fingers === 3 ? 1.12 : 1), [A, B] = T_LEN, at = (t, side = 0) => THUMB.map((v, i) => v + D.getComponent(i) * t + U.getComponent(i) * side), u = U.toArray(), w = W.toArray();
    const ring = (t, r, bw, f = 1, ww = 0, flat = 1) => ({ c: at(t), r: [g * r * flat, g * r], b: bw, sq: 2.1, f: cu => tint(f * (cu < -0.4 ? 0.9 : 1), ww) });
    skinOver([{ ...ring(-0.03, 1.0, H), c: [0.012, -0.012, 0.074] }, { ...ring(-0.012, 1.42, H), c: [0.009, -0.026, 0.058] }, ring(-0.001, 1.34, [0, 0.6, 13, 0.4]), ring(A * 0.35, 1.12, [13, 1]), ring(A * 0.75, 0.98, [13, 1]), ring(A - 0.004, 1.05, [13, 0.7, 14, 0.3], 1.07, 0.6), ring(A + 0.004, 1.03, [13, 0.3, 14, 0.7], metal ? 0.45 : 0.8, 0.7), ring(A + B * 0.45, 1.04, [14, 1], 1, 0.2), ring(A + B * 0.78, 0.84, [14, 1], 1, 0.6, 0.88), ring(A + B * 0.95, 0.46, [14, 1], 1, 0.7, 0.85)], u, w, 10, 3, { tip: at(A + B) });
    if (skin && !metal) { const n = (o, r) => ({ c: at(A + B * 0.66, g * o), r: [B * 0.3 * r, g * 0.62 * r], b: [14, 1], sq: 2.6 }); skinOver([n(0.6, 1), n(0.9, 0.95), n(0.98, 0.7)], D.toArray(), w, 8, 2, { nail: true }); }
  }
  // a glove ends in a hem that stands out over the sleeve
  if (cuff) { const o = wr + 0.004, hem = (z, r, f) => ({ c: [0.014, 0, z], r: [(o + r) * 0.96, o + r], b: H, f: () => f }); skinOver([hem(0.088, -0.004, 0.7), hem(0.091, 0.0035, 1.1), hem(0.098, 0.0055, 1.45), hem(0.113, 0.0075, 1.4), hem(0.120, 0.0055, 1.2), hem(0.1205, -0.002, 0.45)], X, Y, 16, 0, { trim: true }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return { pos, nor: g.attributes.normal.array, shade, trim, nail, bone, weight, index };
}

// A sleeve, or a bare arm, in the frame of the forearm (the wrist at -Z, the elbow at 0 and on past it, straight, out of the picture).
// from, to: along Z; r: its radius at a place; kind: cloth (it folds), skin, metal (plates over each other); hem: a turned edge at its beginning; s: which arm
export function tube({ from, to, r, kind, hem, s }) {
  const N = 18, pos = [], shade = [], index = [], rows = []; const row = (z, k, f, soft = 0) => rows.push([z, k, f, soft]);
  if (hem) { row(from + 0.012, 0.80, 0.45); row(from + 0.001, 0.90, 0.6); row(from, 1.06, 1.05); row(from + 0.005, 1.13, 1.22); row(from + 0.024, 1.14, 1.2); row(from + 0.030, 1.09, 0.95); row(from + 0.034, 1.0, 0.62, 0.3); } else { row(from + (kind === 'cloth' ? 0.02 : 0), 0.82, 0.5); row(from, 0.93, 0.8); }
  for (let z = from + (hem ? 0.05 : 0.014), i = 0; z < 0.24; z += kind === 'cloth' ? 0.0155 : 0.064, i++) { if (kind === 'metal') { row(z, 0.99, 0.72); row(z + 0.004, 1.06, 1.15); row(z + 0.012, 1.07, 1.05); row(z + 0.058, 1.01, 0.95); } else row(z, 1, 1, 1); }
  row(0.34, 1.02, 1); row(to, 1.1, 1);
  for (const [z, k, f, soft] of rows) for (let i = 0; i < N; i++) {
    const t = i / N * Math.PI * 2, x = Math.cos(t), y = Math.sin(t); let h = 0;
    if (kind === 'cloth' && soft) { const a = Math.sin(z * 118 + 2.1 * Math.cos(t - 0.5) + 0.9 * Math.sin(2 * t + 1)), b = Math.sin(z * 67 - 1.7 * Math.sin(t + 0.8) + 1.3 * s); h = soft * (0.62 * (1 - 2 * Math.abs(a)) * -1 + 0.5 * b) * (0.55 + 0.45 * Math.sin(t * 1 + z * 9 + s)); }
    const q = r(z) * k * (1 + h * 0.105); pos.push(x * q * s, y * q, z); const c = f * (1 + h * 0.3); shade.push(c, c, c * (1 + (1 - c) * 0.12));
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; s > 0 ? index.push(a, b, b + N, a, b + N, a + N) : index.push(a, b + N, b, a, a + N, b + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return { pos, nor: g.attributes.normal.array, shade, index };
}
