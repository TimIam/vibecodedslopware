// Aisle of the Damned: a character in the water (docs/SWIMMING.md). chars.js calls in here from its update; everything a
// swimming body does is in this file: the crawl, treading water, wading, fighting while afloat, floating dead, and where
// the weapons go. Pose numbers are chars.js's own (degrees per bone in P, bone axes X = left, Y = behind, Z = up).
//
//   feel(c, dt, water, fight)   the weights for this frame; null while the character is dry (and costs nothing then)
//        water: { wet, swimming } from js/swim-view.js (g.userData.swim), or c.force.swim
//        -> c.sw = { W swimming, C crawling, F fighting, D wading depth, ph the stroke, line ... }, each 0..1 and eased
//   body(c, P)        torso, legs and hips over whatever the upper body is doing; dead(c, P): afloat, face up
//   arms(c, Q)        the strokes, straight into the arm quaternions: two-bone IK, so every build reaches as far as it can
//   stow(c)           weapons and shields to the back while the arms are swimming
// The model's origin is lowered by js/swim-view.js until c.sw.line (metres above the feet, model units) is the waterline.
import * as THREE from 'three';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const B = { hips: 0, spine: 3, chest: 6, neck: 9, head: 12, ua_L: 15, fa_L: 18, ha_L: 21, ua_R: 24, fa_R: 27, ha_R: 30, th_L: 33, sh_L: 36, fo_L: 39, th_R: 42, sh_R: 45, fo_R: 48 };
const DX = 51, DY = 52, DZ = 53, SPIN = 54;

// ---- the crawl: where the hand is over one stroke, from the shoulder in arm lengths [when, out, behind, ahead (headward)],
// and which way the elbow points. It enters ahead, catches, pulls under the belly, leaves at the hip and comes over high.
const STROKE = [
  [0.00, 0.02, -0.02, 0.97, 0.7, 0.5, 0.1], [0.12, 0.02, -0.16, 0.97, 0.8, 0.4, 0.1], [0.27, 0.12, -0.62, 0.62, 0.9, 0.3, 0.3], [0.40, -0.12, -0.74, 0.10, 0.9, 0.2, 0.1],
  [0.52, 0.02, -0.46, -0.62, 0.6, 0.6, 0.0], [0.62, 0.20, 0.06, -0.80, 0.5, 0.9, 0.1], [0.74, 0.48, 0.24, -0.30, 0.5, 1.0, 0.1], [0.86, 0.42, 0.22, 0.42, 0.7, 1.0, 0.1],
];
const at = new Float32Array(6);
export function strokeAt(u) {
  u -= Math.floor(u); const n = STROKE.length; let i = n - 1; while (STROKE[i][0] > u) i--;
  const a = STROKE[(i + n - 1) % n], b = STROKE[i], c = STROKE[(i + 1) % n], d = STROKE[(i + 2) % n];
  const t1 = c[0] > b[0] ? c[0] : c[0] + 1, k = (u - b[0]) / (t1 - b[0]), k2 = k * k, k3 = k2 * k;
  for (let j = 1; j < 7; j++) at[j - 1] = 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k3);
  return at;
}
// is this hand coming over (out of the water)? js/swim-view.js splashes where it goes in, js/audio.js hears it
export const HAND_IN = 0.02;

const FRESH = c => {
  const z = i => c.bones[i]?.position.z || 0, k = c.legLen / 0.88, shoulder = c.hipRest.z + z(1) + z(2) + z(5);
  return { W: 0, C: 0, F: 0, D: 0, wet: 0, on: false, ph: Math.random(), rate: 0, turn: 0, k, fightAt: -9, stowW: 0, deadW: 0, drip: 0,
    torso: shoulder - c.hipRest.z, shoulder, line: shoulder - 0.09 * k, lift: 0, items: null, rise: 0 };
};

export function feel(c, dt, water, dead, still) {
  let s = c.sw;
  const wet = water ? water.wet || 0 : 0, on = !!(water && water.swimming);
  if (!s) { if (!(wet > 0) && !on) return null; s = c.sw = c.swim0 ||= FRESH(c); }
  const f = c.force;
  s.on = on; s.wet += (wet - s.wet) * Math.min(1, dt * 8);
  s.W = clamp(s.W + (on ? dt : -dt) / 0.32, 0, 1);
  if (on && s.W < 1) s.drip = 1;
  const busy = c.atk < 1 || c.castW > 0.3; if (busy) s.fightAt = c.t;
  const move = sstep(0.5, 1.6, Math.max(0, c.vF) + Math.abs(c.vS) * 0.6) * (c.vF > -0.4 ? 1 : 0);
  const fight = dead ? 0 : f?.fight ?? (busy || c.t - s.fightAt < 1.3 || (c.guardW > 0.4 && move < 0.3) ? 1 : 0);
  s.F += (fight - s.F) * Math.min(1, dt * (fight ? 14 : 5));
  s.C += (move * (1 - fight) - s.C) * Math.min(1, dt * 6);
  s.move = (s.move || 0) + (move - (s.move || 0)) * Math.min(1, dt * 7);
  s.D += ((on || dead ? 0 : sstep(0.1, 0.9, wet)) - s.D) * Math.min(1, dt * 6);
  s.rate = mix(0.55, 0.5 + 0.11 * Math.min(c.speed, 7), s.C) * mix(1, 0.92, clamp(c.weight - 1, 0, 1));
  if (f?.stroke != null) s.ph = f.stroke; else s.ph += dt * s.rate;
  s.turn += (clamp(c.yawV * 0.35, -0.6, 0.6) - s.turn) * Math.min(1, dt * 5);
  if (f?.swimW != null) { s.W = f.swimW; s.C = f.crawl ?? s.C; s.F = f.fight ?? 0; }
  s.stowW = clamp(s.stowW + ((on && s.F < 0.5) ? dt / 0.28 : -dt / 0.14), 0, 1);
  if (f?.swimW != null) s.stowW = s.W * (1 - s.F);
  s.drip = s.W > 0.5 ? 1 : Math.max(0, s.drip - dt / 3);
  if (s.W <= 0 && s.D < 0.004 && !(wet > 0) && s.stowW <= 0 && s.drip <= 0) { unstow(c); s.wet = 0; c.sw = null; return null; }
  return s;
}

// ---- torso, legs, hips
export function body(c, P) {
  const s = c.sw, k = s.k, t = c.t;
  if (s.D > 0.004) wade(c, P, s);
  const W = s.W; if (W < 0.002) return;
  const C = s.C * (1 - s.F), a = s.ph * TAU, F = s.F, w1 = 1 - W;
  // what the upper body does stays (a swing, a cast, a flinch), but nothing pushes off from a floor that is not there
  const keep = 1 - W * (1 - 0.45 * F);
  P[DX] *= w1; P[DY] *= w1; P[DZ] *= w1; P[SPIN] *= 1 - 0.8 * W;
  P[B.hips] *= keep; P[B.hips + 1] *= keep; P[B.hips + 2] *= keep; P[B.spine] *= mix(1, 0.5, W * (1 - F)); P[B.head + 2] *= 1 - 0.9 * W * C;
  const add = (i, x, y, z) => { P[i] += W * x; P[i + 1] += W * y; P[i + 2] += W * z; };
  // --- upright: treading water, or fighting while afloat, leaning into the way it goes
  const go = s.move * (1 - C), breath = Math.sin(t * 1.9), lean = 9 + 24 * go * (1 - 0.3 * F) - 14 * clamp(-c.vF * 0.5, 0, 1), side = clamp(c.vS * 5, -16, 16);
  const up = 1 - C, bob = Math.sin(a * 2) * 0.018;
  // --- level: the crawl, rolling to the arm that reaches, eyes a little ahead, a breath to the side every other stroke
  const roll = Math.sin(a) * 27, breathe = Math.pow(Math.max(0, Math.sin(a - 0.7)), 3) * (Math.floor(s.ph + 0.1) % 2 ? 1 : 0), dip = s.turn * 22;
  add(B.hips, lean * up + 83 * C, side * up, (Math.sin(a) * 4 * up + (roll * 0.75 + dip) * C));
  add(B.spine, 2 * up - 3 * C, 0, -Math.sin(a) * 3 * up + roll * 0.12 * C);
  add(B.chest, breath * 1.4 * up - 5 * C, 0, roll * 0.42 * C);
  add(B.neck, -(lean * 0.35) * up - 20 * C, 0, -roll * 0.45 * C);
  add(B.head, -(lean * 0.45 + 4) * up - 27 * C, 0, -(roll * 0.75) * C + breathe * 52 * C);
  // the hips: under the shoulders when upright, brought up level behind them for the crawl, the body's middle on the spot
  const flat = s.line - 0.075 * k * Math.sqrt(c.weight) - c.hipRest.z;
  P[DZ] += W * (up * (bob + 0.21 * k * F - 0.1 * k * go * (1 - F) + breath * 0.008) + C * (flat + Math.sin(a * 2 + 0.6) * 0.012));
  P[DY] += W * (C * s.torso * 0.72 + up * lean * D2R * s.torso * 0.8);
  // --- the legs are only ever swimming: an eggbeater under an upright body, a flutter behind a level one
  const kick = s.ph * TAU * 3, kf = t * 5.2;
  for (let n = 0; n < 2; n++) {
    const T = n ? B.th_R : B.th_L, K = n ? B.sh_R : B.sh_L, O = n ? B.fo_R : B.fo_L, sg = n ? 1 : -1, q = kick + n * Math.PI, e = kf + n * Math.PI;
    const tx = up * mix(-(38 + 13 * Math.sin(e)), 12 + 16 * Math.sin(q), go) + C * (5 + 13 * Math.sin(q));
    const ty = sg * (up * mix(17 + 9 * Math.cos(e), 5, go) + C * 3);
    const kx = up * mix(62 + 24 * Math.cos(e), 22 + 20 * Math.sin(q - 1.1), go) + C * (15 + 17 * Math.sin(q - 1.2));
    const fx = up * mix(18 + 14 * Math.sin(e), 40, go) + C * (46 + 10 * Math.sin(q - 1.9));
    P[T] += W * (tx - P[T]); P[T + 1] += W * (ty - P[T + 1]); P[T + 2] += W * (-P[T + 2]);
    P[K] += W * (kx - P[K]); P[K + 1] *= w1; P[K + 2] *= w1; P[O] += W * (fx - P[O]); P[O + 1] *= w1; P[O + 2] *= w1;
  }
}

// Wading: knees up out of it, the body pushed forward and swaying against the drag, elbows high. (The arms: arms().)
function wade(c, P, s) {
  const D = s.D, w = D * c.walk, ph = c.phase, S = Math.sin(ph), Co = Math.cos(ph), hi = x => Math.pow(Math.max(0, x), 1.3);
  P[B.th_L] -= 17 * hi(Co) * w; P[B.th_R] -= 17 * hi(-Co) * w; P[B.sh_L] += 24 * hi(Co) * w; P[B.sh_R] += 24 * hi(-Co) * w;
  P[B.hips] += 4 * w; P[B.chest] += 4 * w; P[B.hips + 1] += 4.5 * S * w; P[B.chest + 1] -= 3 * S * w; P[B.hips + 2] += 5 * S * w; P[B.chest + 2] -= 5 * S * w; P[B.head] -= 5 * w;
  P[B.ua_L] -= 8 * D; P[B.ua_R] -= 8 * D; P[B.ua_L + 1] -= 17 * D; P[B.ua_R + 1] += 17 * D; P[B.fa_L] -= 12 * D; P[B.fa_R] -= 12 * D;
}

// Dead in the water: it goes slack, tips onto its back and rides there, arms wide, turning a little.
export function dead(c, P) {
  const s = c.sw, w = Math.min(s.W, c.deadW); if (w < 0.01) return;
  const T = c.deadT, k = sstep(0, 1.1, T), t = c.t, slow = Math.sin(t * 0.9), A = c.A;
  A.fill(0);
  A[B.hips] = -83 * k + slow * 1.5; A[B.hips + 1] = Math.sin(t * 0.6) * 4 * k; A[B.spine] = -4 * k; A[B.chest] = -5 * k; A[B.head] = -10 * k + 24 * (1 - k); A[B.head + 2] = 12 * Math.sin(t * 0.4) * k; A[B.neck] = 4 * k;
  for (let n = 0; n < 2; n++) {
    const sg = n ? 1 : -1, ua = n ? B.ua_R : B.ua_L, th = n ? B.th_R : B.th_L, d = Math.sin(t * 0.8 + n * 1.7);
    A[ua] = 4 - 10 * (1 - k); A[ua + 1] = sg * (30 + 52 * k + 5 * d); A[ua + 3] = -(24 + 6 * d); A[ua + 6] = -10;
    A[th] = -(9 + 5 * d) + 6 * (1 - k); A[th + 1] = sg * (9 + 4 * k); A[th + 3] = 16 + 6 * d; A[th + 6] = 34;
  }
  A[DY] = -s.torso * 0.5 * k; A[DZ] = (s.line - 0.06 * s.k - c.hipRest.z) * k + slow * 0.012 - 0.14 * s.k * Math.sin(Math.PI * Math.min(1, T / 0.9));
  for (let i = 0; i <= SPIN; i++) P[i] += w * (A[i] - P[i]);
}

// ---- the arms: hand and elbow where the stroke wants them, in the chest's frame
const _t = new THREE.Vector3(), _h = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
function reach(c, Q, n, w) {      // _t: the hand from the shoulder (metres), _h: where the elbow points
  const ua = (n ? B.ua_R : B.ua_L) / 3, fb = c.bones[ua + 1], hb = c.bones[ua + 2]; if (!fb || !hb) return;
  const a = fb.position.length(), b = hb.position.length() || a, L = clamp(_t.length(), Math.abs(a - b) + 0.03, (a + b) * 0.995);
  _d.copy(_t).normalize(); const ca = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sa = Math.sqrt(1 - ca * ca), cb = clamp((a * a + b * b - L * L) / (2 * a * b), -1, 1);
  _h.addScaledVector(_d, -_h.dot(_d)); if (_h.lengthSq() < 1e-6) _h.set(n ? -1 : 1, 0, 0).addScaledVector(_d, n ? _d.x : -_d.x); _h.normalize();
  _u.copy(_d).multiplyScalar(ca).addScaledVector(_h, sa);                       // shoulder to elbow
  _z.copy(_u).negate(); _y.copy(_h).addScaledVector(_u, -_h.dot(_u)); if (_y.lengthSq() < 1e-6) _y.copy(_d).addScaledVector(_u, -_d.dot(_u)).negate(); _y.normalize();   // the forearm folds away from where the elbow points
  _x.crossVectors(_y, _z); _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  Q[ua].slerp(_q, w); Q[ua + 1].slerp(_q.setFromAxisAngle(X, Math.acos(cb) - Math.PI), w);
}
export function arms(c, Q, P) {
  const s = c.sw, W = s.W * (1 - c.deadW); if (W < 0.01) return;
  const C = s.C * (1 - s.F), free = 1 - s.F, len = c.armLen ||= (c.bones[6]?.position.length() || 0.27) + (c.bones[7]?.position.length() || 0.25), e = c.t * 2.3;
  if (free < 0.01) return;
  for (let n = 0; n < 2; n++) {
    const sg = n ? -1 : 1, q = strokeAt(s.ph + (n ? 0.5 : 0) + 0.25), d = Math.cos(e + n * 0.5), r = Math.sin(e + n * 0.5), g = s.move * (1 - C);
    // treading: the hands sweep out and in on top of the water, palms down
    const tx = 0.58 + 0.24 * d, ty = -0.46 + 0.16 * d + 0.1 * g, tz = -0.13 + 0.06 * r;
    _t.set(sg * mix(tx, q[0], C), mix(ty, q[1], C), mix(tz, q[2], C)).multiplyScalar(len);
    _h.set(sg * mix(0.7, q[3], C), mix(0.75, q[4], C), mix(-0.35, q[5], C));
    reach(c, Q, n, W * free);
    const ha = (n ? B.ha_R : B.ha_L) / 3; _q2.setFromAxisAngle(X, (mix(-12 - 14 * r, -8 + 22 * Math.max(0, q[1] * 3), C)) * D2R); Q[ha].slerp(_q2, W * free);
  }
}

// ---- weapons: whatever a hand holds rides over to the back (and returns) on a node under the chest. Kit pieces are
// nodes and simply move; the class's own piece is skinned to the hand bone, so its skeleton gets the node for a hand.
const hang = { L: null, R: null };
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m2 = new THREE.Matrix4(), _pb = new THREE.Vector3(), _qb = new THREE.Quaternion();
const PARTS = [['p_prop_main', 'main_hand'], ['p_prop_off', 'off_hand'], ['p_prop_ranged', 'ranged'], ['p_prop_instrument', 'instrument']];
function sideOf(mesh, c) {      // which hand is this mesh skinned to?
  const at = mesh.geometry.attributes.skinIndex; if (!at) return null;
  const b = mesh.skeleton?.bones[at.getX(0)]; return b === c.bones[7] ? 'L' : b === c.bones[10] ? 'R' : null;
}
function restOf(c, side, hold, slot) {      // where it hangs, in the chest's frame: _pb, _qb
  const sg = side === 'R' ? 1 : -1, h = c.h, back = (0.155 + 0.05 * clamp(c.weight - 1, 0, 0.6)) * h;
  if (hold === 'shield' || hold === 'clipboard' || hold === 'basket') { _pb.set(0, back + 0.01 * h, 0.07 * h); _qb.setFromRotationMatrix(_m.makeBasis(_x.set(-1, 0, 0), _y.set(0, 0, -1), _z.set(0, -1, 0))); return; }
  const long = hold === 'staff' || hold === 'bow' || hold === 'lute', small = !long && hold !== 'weapon' && hold !== 'shoulder';
  _d.set(sg * (long ? 0.5 : small ? 0.12 : 0.42), 0, long ? 0.87 : -0.9).normalize();      // the way its length goes; its flat side on the back
  _pb.set(-sg * (long ? 0.06 : small ? 0.13 : 0.17) * h, back + (long ? 0.03 : 0.0) * h, (long ? -0.02 : small ? 0.1 : 0.3) * h);
  if (long) _d.x *= -1;
  _y.copy(_d).negate(); _x.set(0, 1, 0); _z.crossVectors(_x, _y); _qb.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
export function stow(c) {
  const s = c.sw, chest = c.bones[2]; if (!chest || !c.cls) return;
  if (s.stowW <= 0) { if (s.items) unstow(c); return; }
  const items = s.items ||= { L: new THREE.Bone(), R: new THREE.Bone(), skins: null };
  if (items.L.parent !== chest) { items.L.name = 'stow_L'; items.R.name = 'stow_R'; chest.add(items.L, items.R); }
  if (!items.skins) {
    items.skins = [];
    for (const [part] of PARTS) for (const m of c.parts[part] || []) {
      const side = sideOf(m, c); if (!side) continue;
      const was = m.skeleton, bones = was.bones.slice(); for (let i = 0; i < bones.length; i++) if (bones[i] === c.bones[side === 'L' ? 7 : 10]) bones[i] = items[side];
      items.skins.push({ m, was, now: new THREE.Skeleton(bones, was.boneInverses) });
    }
  }
  for (const k of items.skins) { if (k.m.skeleton !== k.now) k.m.skeleton = k.now; k.m.userData.stowed = s.stowW > 0.5; }
  for (const slot in c.kitOn) { const nd = c.kitOn[slot].node; if (nd.parent === c.bones[7]) items.L.add(nd); else if (nd.parent === c.bones[10]) items.R.add(nd); }
  const w = sstep(0, 1, s.stowW);
  for (const side of ['L', 'R']) {
    const n = side === 'L' ? 5 : 8, b = items[side]; _m.identity(); for (let i = n; i < n + 3; i++) _m.multiply(_m2.compose(c.bones[i].position, c.bones[i].quaternion, _s));
    _m.decompose(_p, _q, _t); restOf(c, side, c.style[side]);
    b.position.copy(_p).lerp(_pb, w); b.position.y += Math.sin(Math.PI * w) * 0.14 * c.h; b.quaternion.copy(_q).slerp(_qb, w);
  }
}
export function unstow(c) {
  const s = c.sw, it = s?.items; if (!it) return;
  for (const k of it.skins || []) { k.m.skeleton = k.was; k.m.userData.stowed = false; k.now.dispose(); }
  for (const side of ['L', 'R']) { const hand = c.bones[side === 'L' ? 7 : 10]; while (it[side].children.length) hand.add(it[side].children[0]); it[side].parent?.remove(it[side]); }
  s.items = null;
}

// ---- through the hero's own eyes (js/fp-body.js): the hand, in metres right of, above and in front of the eye. The crawl
// reaches into the middle of the picture from the side and pulls down out of it; treading, both hands sweep on the water.
export function fpHand(c, side, hand) {
  const s = c.sw, w = s.W * (1 - s.F) * (1 - c.deadW); if (w < 0.01) return;
  const sg = side ? 1 : -1, C = s.C * (1 - s.F), q = strokeAt(s.ph + (side ? 0.5 : 0) + 0.25), d = Math.cos(c.t * 2.3 + (side ? 0 : 0.5)), r = Math.sin(c.t * 2.3 + (side ? 0 : 0.5));
  const x = mix(0.36 + 0.15 * d, 0.2 + 0.75 * Math.max(0, q[0]), C), y = mix(-0.36 + 0.02 * r, -0.27 + (q[1] > 0 ? q[1] * 0.5 : q[1] * 0.62) - 0.5 * Math.max(0, 0.3 - q[2]), C), z = mix(-0.74 - 0.08 * d, -0.42 - 0.62 * Math.max(0, q[2]), C);
  hand.x += w * (sg * x - hand.x); hand.y += w * (y - hand.y); hand.z += w * (z - hand.z);
}
