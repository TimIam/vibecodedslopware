// Every movement of every character, in code: no clips. Pure maths on flat arrays (no three.js), so a tool can run it too.
//
// One frame, in this order:
//   1 feet      a planted foot is nailed to the world; the free one swings to where the body will be. Nothing can slide.
//   2 pose      58 numbers (hips, spine turns, hand targets, elbow directions...) filled by the gait, then by the action
//   3 blending  when the action changes, the difference to the last pose is kept and dies away on a spring ("inertial")
//   4 solve     bones from the pose: spine, head that keeps looking, two-bone arms and legs, roll bones against twisting
//   5 extras    eyes, lids, brows, pom-poms and scarves on small pendulums, the snowball, snow stuck to the clothes
// Out: a small verlet rag doll takes the blow, then the character sits up, shakes it off and goes to sulk.
//
// Space: "body space" = the character's own (Y up, +Z ahead, left hand +X), metres, feet at the origin.
import { ROLL, THROW, PACK, WALL, AIM, MOVE } from '../shared/tune.js';

const S = ['L', 'R'], sgn = [1, -1];
export const CORE = ['hips', 'spine', 'chest', 'neck', 'head', 'upperarm.L', 'forearm.L', 'hand.L', 'upperarm.R', 'forearm.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'toe.L', 'thigh.R', 'shin.R', 'foot.R', 'toe.R'];
const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, ARM = [5, 8], LEG = [11, 15];
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 13, 0, 15, 16, 17];
export const REST = [[0, .86, 0], [0, .98, 0], [0, 1.16, 0], [0, 1.38, 0], [0, 1.46, 0], [.20, 1.33, 0], [.45, 1.33, 0], [.68, 1.33, 0], [-.20, 1.33, 0], [-.45, 1.33, 0], [-.68, 1.33, 0],
  [.11, .82, 0], [.11, .45, 0], [.11, .09, 0], [.11, .03, .13], [-.11, .82, 0], [-.11, .45, 0], [-.11, .09, 0], [-.11, .03, .13]];
// Our own helpers, never in the files: roll bones that spread a twist along the arm, the ball, and caps of stuck snow.
export const PRIVATE = [
  ['x_armL0', 5], ['x_armL1', 5], ['x_foreL0', 6], ['x_foreL1', 6], ['x_armR0', 8], ['x_armR1', 8], ['x_foreR0', 9], ['x_foreR1', 9],
  ['x_ball', 10], ['x_snow_head', 4], ['x_snow_chest', 2], ['x_snow_L', 5], ['x_snow_R', 8], ['x_snow_lap', 0]];
export const XB = Object.fromEntries(PRIVATE.map((p, i) => [p[0], 19 + i]));
export const N_FIXED = 19 + PRIVATE.length;
const BALL = XB.x_ball, SNOW = [XB.x_snow_head, XB.x_snow_chest, XB.x_snow_L, XB.x_snow_R, XB.x_snow_lap];
const UA = .25, FA = .23, TH = .37, SH = .36, ANKLE = .09, HOLD = [.088, -.064, .012];    // HOLD: where a ball sits in the left palm

// pose slots
const HP = 0, HR = 3, SR = 6, CR = 9, NR = 12, HANDP = [15, 24], POLE = [18, 27], WR = [21, 30], SHR = 33, SPC = 35, LOOK = 37, FT = [38, 43], FSP = 48, KN = 49, BRW = 51, LID = 53, FYAW = 54, AIMB = 56, TUCK = 57, NP = 58;

const { sin, cos, sqrt, abs, min, max, exp, PI, atan2, acos, hypot, floor } = Math, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ss = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const wrap = a => { a %= TAU; return a > PI ? a - TAU : a < -PI ? a + TAU : a; };
const pulse = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x));
// smooth path through [time, value...] keys (Catmull-Rom on uneven times)
function keys(K, t, out, at) {
  const n = K.length; if (t <= K[0][0]) t = K[0][0]; if (t >= K[n - 1][0]) t = K[n - 1][0];
  let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], p = K[i - 1] || a, q = K[i + 2] || b, h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < a.length; k++) {
    const m0 = i ? (b[k] - p[k]) / (b[0] - p[0]) * h : 0, m1 = i < n - 2 ? (q[k] - a[k]) / (q[0] - a[0]) * h : 0;
    out[at + k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1;
  }
}

// ---- quaternions in flat arrays: q[o..o+3] = x y z w ----
const T = new Float64Array(64);                                      // scratch
function qmul(o, i, a, j, b, k) {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
function qeuler(o, i, x, y, z) {                                       // turn y, then lean x, then tilt z
  const a = sin(x / 2), b = cos(x / 2), c = sin(y / 2), d = cos(y / 2), e = sin(z / 2), f = cos(z / 2);
  o[i] = a * d * f + b * c * e; o[i + 1] = b * c * f - a * d * e; o[i + 2] = b * d * e - a * c * f; o[i + 3] = b * d * f + a * c * e;
}
function qaxis(o, i, x, y, z, a) { const s = sin(a / 2); o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = cos(a / 2); }
function qslerp(o, i, a, j, b, k, t) {                                 // normalised lerp: plenty for these angles
  const d = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3], s = d < 0 ? -t : t, r = 1 - t;
  const x = a[j] * r + b[k] * s, y = a[j + 1] * r + b[k + 1] * s, z = a[j + 2] * r + b[k + 2] * s, w = a[j + 3] * r + b[k + 3] * s, l = 1 / (hypot(x, y, z, w) || 1);
  o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l;
}
function qrot(q, j, x, y, z, o, i) {
  const a = q[j], b = q[j + 1], c = q[j + 2], w = q[j + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx;
}
function qbasis(o, i, xx, xy, xz, yx, yy, yz, zx, zy, zz) {            // columns X, Y, Z (unit, square to each other)
  const t = xx + yy + zz; let x, y, z, w;
  if (t > 0) { const s = sqrt(t + 1) * 2; w = s / 4; x = (yz - zy) / s; y = (zx - xz) / s; z = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { const s = sqrt(1 + xx - yy - zz) * 2; w = (yz - zy) / s; x = s / 4; y = (yx + xy) / s; z = (zx + xz) / s; }
  else if (yy > zz) { const s = sqrt(1 + yy - xx - zz) * 2; w = (zx - xz) / s; x = (yx + xy) / s; y = s / 4; z = (zy + yz) / s; }
  else { const s = sqrt(1 + zz - xx - yy) * 2; w = (xy - yx) / s; x = (zx + xz) / s; y = (zy + yz) / s; z = s / 4; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w;
}
function qfromto(o, i, ax, ay, az, bx, by, bz) {                       // shortest turn between unit vectors
  let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 + ax * bx + ay * by + az * bz;
  if (w < 1e-4) { x = abs(ax) > .9 ? 0 : 0; y = abs(ax) > .9 ? 1 : 0; z = abs(ax) > .9 ? 0 : 1; w = 0; }
  const l = 1 / hypot(x, y, z, w); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l;
}

// how the legs go at a given speed: [m/s, strides a second, part of the stride a foot is down, lift, body drop, bounce]
const GAIT = [[0, 1.15, .66, .05, .010, .006], [1.3, 1.45, .58, .09, .034, .014], [2.3, 1.70, .48, .13, .060, .022], [5.2, 2.05, .27, .24, .075, .042], [6.7, 2.28, .235, .29, .090, .050], [9, 2.6, .21, .3, .1, .05]];
const g6 = new Float64Array(8);

const MIRROR = new Int8Array(NP).fill(1), SWAP = new Int16Array(NP).map((_, i) => i);
for (const o of [HP, HANDP[0], POLE[0], HANDP[1], POLE[1], FT[0], FT[1]]) MIRROR[o] = -1;
for (const o of [HR, SR, CR, NR, WR[0], WR[1]]) { MIRROR[o + 1] = MIRROR[o + 2] = -1; }
for (const w of WR) { MIRROR[w + 1] = MIRROR[w + 2] = 1; }             // wrists are already given per side
for (const f of [FYAW, FYAW + 1]) MIRROR[f] = 1;
for (const [a, b, n] of [[HANDP[0], HANDP[1], 9], [SHR, SHR + 1, 1], [SPC, SPC + 1, 1], [FT[0], FT[1], 5], [KN, KN + 1, 1], [FYAW, FYAW + 1, 1]]) for (let i = 0; i < n; i++) { SWAP[a + i] = b + i; SWAP[b + i] = a + i; }

export function createAnimator({ extras = [], seed = 1 } = {}) {
  const n = N_FIXED + extras.length, WQ = new Float64Array(n * 4), WP = new Float64Array(n * 3), SC = new Float64Array(n).fill(1);
  const P = new Float64Array(NP), M = new Float64Array(NP), last = new Float64Array(NP), prevOut = new Float64Array(NP), off = new Float64Array(NP), offV = new Float64Array(NP);
  const snapQ = new Float64Array(19 * 4), snapP = new Float64Array(19 * 3);
  let rnd = seed * 7919 % 233280 || 1; const rand = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280;
  const ex = extras.map((e, i) => ({ ...e, i: N_FIXED + i, kind: /^jig/.test(e.name) ? 'jig' : /^eye/.test(e.name) ? 'eye' : /^lid/.test(e.name) ? 'lid' : /^brow/.test(e.name) ? 'brow' : 'still', side: /R$/.test(e.name) ? 1 : 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, live: false }));
  for (const e of ex) {                                                // where a dangling bone points: at its child, else away from its parent
    const kid = ex.find(k => k.parent === e.i); let d = kid ? [kid.at[0] - e.at[0], kid.at[1] - e.at[1], kid.at[2] - e.at[2]] : null;
    if (!d) { const p = e.parent < 19 ? REST[e.parent] : ex.find(k => k.i === e.parent)?.at || [0, 0, 0]; d = e.drop > .3 ? [0, -.09, 0] : e.parent === HEAD ? [0, .07, 0] : [e.at[0] - p[0], e.at[1] - p[1], e.at[2] - p[2]]; }
    const l = hypot(...d) || 1; e.dir = d.map(v => v / l); e.len = clamp(l, .05, .16);
  }
  const A = {
    n, WQ, WP, SC, yaw: 0, x: 0, y: 0, z: 0, firstPerson: false, groundAt: null, flashT: 0, extras: ex, out: 0,
    feet: [0, 1].map(() => ({ down: true, x: 0, z: 0, yaw: 0, y: 0, sx: 0, sz: 0, syaw: 0, u: 1, dur: .2, lift: 0, pitch: 0, h: .06 })),
    eye: [0, AIM.firstY, 0], pose: last, hitWith: null,
  };
  let fresh = true, act = '', actClock = 0, phase = rand(), t = rand() * 50, spd = 0, vx = 0, vz = 0, lvx = 0, lvz = 0, ax = 0, az = 0, crouch = 0, ice = 0, lefty = 0, visY = 0, yv = 0, half = .09, turn = 0, wind = 0;
  let sprung = { p: 0, pv: 0, r: 0, rv: 0, y: 0, yv: 0 }, blink = 1.5, blinkT = 9, gx = 0, gy = 0, ngx = 0, ngy = 0, gaze = 1, emote = 0, emoteT = 0, lastEmote = 0, snow = 0, ballS = 0, rollSign = 1, rollYaw = 0, rollFrom = 0, doll = null, outT = -1, benchIn = 0, offX = 0, offZ = 0, fade = 0, fadeLen = 1, shiver = 0, sulk = 0, lastX = 0, lastZ = 0, pop = 0, hitInfo = null, wasAlive = true, aimYaw = 0, charge = 0, step = 0;

  // ================================================================== feet
  function groundUnder(x, z) { return A.groundAt ? clamp(A.groundAt(x, z) - A.y, -.35, .35) : 0; }
  function home(i, o) {                                                 // where this foot wants to stand, in the world
    const throwing = act === 'windup' || act === 'release' || act === 'follow', k = sgn[i], lead = lefty ? -k : k;
    const w = throwing ? .13 : crouch > .5 ? .15 : .112, f = throwing ? lead * .19 - .02 : crouch > .5 ? lead * .12 : lead * .035, ty = throwing ? (lead > 0 ? .1 : .75) * -(lefty ? -1 : 1) : k * .24;
    const s = sin(A.yaw), c = cos(A.yaw), bx = k * w, bz = f; o.tx = A.x + bx * c + bz * s; o.tz = A.z - bx * s + bz * c; o.tyaw = A.yaw + ty;
  }
  const H = { tx: 0, tz: 0, tyaw: 0 };
  function lift(f, dur, h) { f.down = false; f.sx = f.x; f.sz = f.z; f.syaw = f.yaw; f.u = 0; f.dur = dur; f.h = h; f.p0 = f.pitch; }
  function feet(dt, moving, legYaw, G) {
    const [fc, duty, h] = G, fwd = sin(legYaw) * vx + cos(legYaw) * vz;    // negative when running backwards
    step = 0;
    for (let i = 0; i < 2; i++) {
      const f = A.feet[i], k = sgn[i];
      if (moving) {
        const p = (phase + (i ? .5 : 0)) % 1;
        if (p < duty) {
          if (!f.down) { f.down = true; step = 1; f.x = f.tx ?? f.x; f.z = f.tz ?? f.z; f.yaw = f.tyaw ?? f.yaw; }
          if (ice) { f.x += vx * dt * .5 * ice; f.z += vz * dt * .5 * ice; }     // no grip: the planted foot goes along
          const u = p / duty; f.lift = 0; f.pitch = spd > 1 ? ss(.45, 1, u) * lerp(.35, .85, sat(spd / 5)) * (fwd < -.5 ? .5 : 1) - (1 - ss(0, .25, u)) * .16 * sat(spd / 3) * (fwd > 0 ? 1 : -.6) : 0;
          const d = hypot(f.x - A.x, f.z - A.z); if (d > .78) { f.down = false; f.sx = f.x; f.sz = f.z; f.syaw = f.yaw; f.p0 = f.pitch; }
        }
        if (p >= duty || !f.down) {
          if (f.down) { f.down = false; f.sx = f.x; f.sz = f.z; f.syaw = f.yaw; f.p0 = f.pitch; }
          const u = p < duty ? 1 : (p - duty) / (1 - duty), rest = (1 - u) * (1 - duty) / fc, stand = duty / fc;
          const w = lerp(.115, .075, sat(spd / 5)) * k, reach = stand * .46;
          f.tx = A.x + vx * (rest + reach) + w * cos(legYaw); f.tz = A.z + vz * (rest + reach) - w * sin(legYaw); f.tyaw = legYaw + k * .10;
          const e = u * u * (3 - 2 * u) * .75 + u * .25; f.x = lerp(f.sx, f.tx, e); f.z = lerp(f.sz, f.tz, e); f.yaw = f.syaw + wrap(f.tyaw - f.syaw) * ss(0, .8, u);
          const kick = fwd < -.5 ? .5 : 1; f.lift = h * kick * (sin(PI * pow(u, .72)) * .85 + sin(PI * u) * .15);
          f.pitch = lerp(f.p0 || 0, 0, ss(0, .25, u)) + pulse(0, .3, .35, .8, u) * lerp(.2, 1.0, sat(spd / 5)) * kick - pulse(.6, .92, .97, 1.05, u) * .26 * (fwd > 0 ? 1 : -1);
        }
      } else {
        home(i, H); const o = A.feet[1 - i];
        if (f.down) {
          f.lift = 0; f.pitch *= exp(-dt * 14); if (ice) { f.x += vx * dt * .8; f.z += vz * dt * .8; }
          const e = hypot(H.tx - f.x, H.tz - f.z), ey = abs(wrap(H.tyaw - f.yaw)), tol = act === 'follow' || act === 'release' ? .6 : .11;
          if ((e > tol || ey > (tol > .5 ? 2 : .55)) && (o.down || e > .4)) lift(f, clamp(.14 + e * .22, .15, .28), .05 + min(.07, e * .15));
        } else {
          f.u = min(1, f.u + dt / f.dur); const e = ss(0, 1, f.u); f.tx = H.tx; f.tz = H.tz; f.tyaw = H.tyaw; f.x = lerp(f.sx, H.tx, e); f.z = lerp(f.sz, H.tz, e); f.yaw = f.syaw + wrap(H.tyaw - f.syaw) * e;
          f.lift = sin(PI * f.u) * f.h; f.pitch = lerp(f.p0 || 0, 0, e) + sin(PI * f.u) * .18; if (f.u >= 1) { f.down = true; step = 1; }
        }
      }
      f.y = groundUnder(f.x, f.z);
    }
  }
  const pow = Math.pow;
  function plantAll() { for (let i = 0; i < 2; i++) { const f = A.feet[i]; home(i, H); f.x = H.tx; f.z = H.tz; f.yaw = H.tyaw; f.down = true; f.lift = f.pitch = 0; f.u = 1; } }

  // ================================================================== poses. All written for a right-handed thrower.
  const set3 = (o, x, y, z) => { P[o] = x; P[o + 1] = y; P[o + 2] = z; };
  const mix3 = (o, x, y, z, w) => { P[o] += (x - P[o]) * w; P[o + 1] += (y - P[o + 1]) * w; P[o + 2] += (z - P[o + 2]) * w; };
  const mix = (o, x, w) => { P[o] += (x - P[o]) * w; };
  const hand = (i, x, y, z, w = 1) => mix3(HANDP[i], x, y, z, w), pole = (i, x, y, z, w = 1) => mix3(POLE[i], x, y, z, w), wrist = (i, a, b, c, w = 1) => mix3(WR[i], a, b, c, w);
  const foot = (i, x, y, z, pitch, w = 1) => { mix3(FT[i], x, y, z, w); mix(FT[i] + 3, pitch, w); P[FT[i] + 4] = max(P[FT[i] + 4], w); };

  function base(G, moving, hipYaw) {                                    // standing, walking, running
    P.fill(0); const r = sat(spd / 5.2), w = moving ? 1 : 0, duty = G[1], a = (phase - duty / 2) * TAU, br = sin(t * 1.9), runny = ss(2.0, 4.2, spd);
    const swing = -sin(a + PI / 2) * w;                                    // +1 when the left foot is furthest ahead... the arms go the other way
    P[LOOK] = 1; P[SPC] = P[SPC + 1] = 0;
    // body
    const bob = lerp(-cos(2 * a) * -.7, -cos(2 * a), runny) * G[4] * w;
    set3(HP, cos(a) * .024 * w * (1 - .5 * runny), -G[3] + bob - .006 + br * .0035, .012 - .03 * r);
    set3(HR, .05 + .10 * r, hipYaw + swing * -.16 * (.4 + r), cos(a) * .045 * w);
    set3(SR, .03 + .07 * r + br * .010, -hipYaw * .45 + swing * .10, -cos(a) * .03 * w);
    set3(CR, .02 + .05 * r + br * .014, -hipYaw * .55 + swing * .30 * (.4 + r), -cos(a) * .02 * w);
    // arms
    for (let i = 0; i < 2; i++) {
      const k = sgn[i], s = swing * k * -1 * (.35 + .75 * r) * w;         // opposite the leg on the same side
      hand(i, k * lerp(.335, .275 - .07 * max(0, s), r * w), lerp(.955, 1.045 + .13 * s, w * (.35 + .65 * r)) + br * .004, lerp(.10, .13 + .27 * s, w));
      pole(i, k * (.75 - .1 * r), -.35, -.72); wrist(i, .25 * k * k, .28 + .1 * sin(t * 1.3 + i), 0); P[SHR + i] = .006 * br + .012 * r;
    }
    if (!moving) {                                                      // cold: shuffle the weight, shiver now and then, look about
      const q = sin(t * .43 + seed), z = sin(t * .29 + seed * 2.1); P[HP] += q * .022; P[HR + 2] += q * .035; P[SR + 2] -= q * .04; P[CR + 2] += q * .012; P[CR + 1] += z * .07; P[NR + 1] = z * .10;
    }
    if (shiver > 0) { const s = sin(t * 62) * shiver, c = shiver; P[CR + 1] += s * .035; P[SHR] += .02 * c; P[SHR + 1] += .02 * c; for (let i = 0; i < 2; i++) { hand(i, sgn[i] * .20 + s * .006, 1.10, .20, .75 * c * (moving ? 0 : 1)); } P[NR] += .08 * c; }
    if (crouch > .001) {
      const c = crouch, w2 = c * (1 - .0 * w); P[HP + 1] = lerp(P[HP + 1], -.425 + bob * .35, c); P[HP + 2] -= .13 * c; P[HR] += .42 * w2; P[SR] += .27 * w2; P[CR] += .20 * w2; P[KN] = P[KN + 1] = .28 * c;
      for (let i = 0; i < 2; i++) { const k = sgn[i]; hand(i, k * .26, 1.02 + swing * k * -.03, .30 + swing * k * -.08, c * .9); pole(i, k * .8, -.6, -.3, c); }
    }
    if (ice > 0) {                                                      // arms out, knees soft, everything a bit late
      const d = ice * sat(spd / 2.2) * .9, q = t * 5.2; P[HP + 1] -= .05 * d; P[SR + 2] += sin(q) * .12 * d; P[SR] += sin(q * .73 + 1) * .10 * d; P[KN] += .15 * d; P[KN + 1] += .15 * d;
      for (let i = 0; i < 2; i++) { const k = sgn[i]; hand(i, k * .50, 1.26 + sin(q + i * PI) * .13, .05 + cos(q * 1.1 + i * PI) * .12, d * .85); pole(i, k * .3, -1, -.3, d); wrist(i, 0, -.35, 0, d); }
    }
  }
  function carry() {                                                    // a ball in the hand: held a little ready
    const r = sat(spd / 5.2), c = 1 - ice * .6; hand(1, -.285, 1.09 + (P[HANDP[1] + 1] - 1.0) * .5, .235, c * (.75 - .35 * r) * (1 - .5 * crouch)); wrist(1, -1.25, .1, 0, c);
  }
  function tiltAim(pitch, w) {                                         // looking up or down goes through the whole spine
    P[SR] -= pitch * .16 * w; P[CR] -= pitch * .20 * w;
  }
  const KA = [                                                         // throwing arm: hand (body space), elbow direction. release 0 .. .10, then the follow-through
    [0, -.41, 1.48, -.47, -.90, -.14, -.42], [.045, -.52, 1.60, -.20, -.90, .0, -.18], [.078, -.47, 1.71, .13, -.8, -.1, .0], [.10, -.30, 1.63, .43, -.75, -.45, -.1],
    [.145, -.06, 1.34, .52, -.7, -.35, .1], [.20, .16, 1.02, .42, -.55, -.2, .55], [.29, .25, .86, .27, -.5, -.3, .7], [.44, .20, .90, .24, -.6, -.4, .5]];
  const KT = [                                                         // time, hips turn, chest turn, forward bend, side bend, hips fwd, hips up, front hand xyz
    [0, -.52, -.62, -.16, .16, -.075, -.055, .13, 1.20, .45], [.04, -.05, -.60, -.06, .20, .0, -.05, .20, 1.18, .39], [.075, .28, -.12, .12, .20, .065, -.05, .27, 1.14, .26], [.10, .38, .22, .38, .14, .10, -.055, .28, 1.05, .16],
    [.16, .44, .52, .80, .02, .09, -.085, .31, 1.00, -.02], [.27, .38, .56, .88, -.05, .07, -.10, .33, 1.02, -.12], [.44, .20, .26, .40, 0, .04, -.05, .31, .98, .04]];
  const ka = new Float64Array(8), kt = new Float64Array(12);
  function windup(c, pitch) {
    const e = 1 - (1 - c) * (1 - c), q = c >= .999 ? sin(t * 48) * .0035 : 0, w = ss(0, .16, actClock) ; keys(KA, 0, ka, 0); keys(KT, 0, kt, 0); const k = lerp(.62, 1, e);
    P[LOOK] = 1; mix3(HR, .02, kt[0] * k, .05, w); mix3(SR, kt[2] * k * .6, kt[1] * k * .45, kt[3] * k * .4, w); mix3(CR, kt[2] * k * .5, kt[1] * k * .55, kt[3] * k * .6, w);
    P[HP + 2] += (kt[4] * k - .01) * w; P[HP] += -.03 * w * k; P[HP + 1] += -.02 * w - .02 * k * w;
    P[SPC] = P[SPC + 1] = 1; const y = pitch * .30;
    const low = crouch * .30, far = crouch * .11;                       // hands go down with the shoulders, or a crouched thrower looks like he surrenders
    hand(1, ka[0] - q, ka[1] + .02 * e + q - max(0, y) * .1 - low, lerp(-.34, ka[2], e) + q - far, w); pole(1, ka[3], ka[4], ka[5], w); wrist(1, .35, -.55, .1, w);
    hand(0, lerp(.20, kt[6], e), kt[7] + y - low * .8, lerp(.36, kt[8], e) - abs(y) * .15 - far * .6, w); pole(0, .85, -.55, .1, w); wrist(0, .1, -.2, 0, w); P[SHR + 1] = .03; P[SHR] = .015;
    P[BRW] = -.35 * e; P[BRW + 1] = .9 * e; P[LID] = .12 * e; tiltAim(pitch, w); crouchUp(1 - .75 * w);
  }
  function crouchUp(k) { if (crouch > 0) { const c = crouch * (1 - k); P[HP + 1] += c * .12; } }
  function throwing(s, pitch) {                                        // s: seconds since letting go, 0 .. .44
    keys(KA, s, ka, 0); keys(KT, s, kt, 0); const back = ss(.36, .44, s) * .35, w = 1 - back;
    P[LOOK] = lerp(1, .85, pulse(.12, .2, .3, .44, s)); mix3(HR, .03 + kt[2] * .22, kt[0], 0, w); mix3(SR, kt[2] * .42, kt[1] * .42 - kt[0] * .2, kt[3] * .4, w); mix3(CR, kt[2] * .40, kt[1] * .58 - kt[0] * .3, kt[3] * .6, w);
    P[HP + 2] += kt[4] * w; P[HP + 1] += kt[5] * w; P[SPC] = P[SPC + 1] = w; const lead = ss(.05, .10, s), y = pitch * .30 * (1 - ss(.10, .22, s)), rel = pulse(.055, .098, .102, .15, s);
    const low = crouch * .30 * (1 - ss(.02, .085, s)); hand(1, ka[0], ka[1] + y * (1 - rel) - low, ka[2] - low * .36, w); pole(1, ka[3], ka[4], ka[5], w); wrist(1, lerp(.35, .15, lead), lerp(-.6, .75, ss(.07, .13, s)) * (1 - ss(.25, .44, s) * .6), 0, w);
    P[AIMB] = rel; hand(0, kt[6], kt[7], kt[8], w); pole(0, .8, -.3, -.6, w); wrist(0, .2, .3, 0, w); P[SHR + 1] = .035 * (1 - ss(.1, .3, s));
    P[BRW] = -.4 * w; P[BRW + 1] = w; P[LID] = .35 * pulse(.02, .08, .16, .3, s); tiltAim(pitch, w * (1 - ss(.12, .3, s)));
    // the back leg comes round on its toes
    const b = A.feet[lefty ? 0 : 1]; b.pitch = max(b.pitch, .75 * pulse(.03, .12, .30, .44, s));
  }
  function packing(s) {
    const w = ss(0, .14, s), g = pulse(.0, .10, .17, .29, s), m = ss(.24, .36, s), press = m * max(0, sin((s - .36) * TAU * 2.6)), hard = ss(PACK.packed, PACK.ice, s), tw = sin((s - .36) * TAU * 1.3) * m;
    P[LOOK] = lerp(1, .25, w); set3(HP, .0, lerp(P[HP + 1], -.42 - g * .06, w), lerp(0, -.03 + g * .05, w)); mix3(HR, .18 + g * .30, 0, 0, w); mix3(SR, .16 + g * .30, tw * .05, 0, w); mix3(CR, .10 + g * .20 + press * .05, tw * .08, tw * .02, w); mix3(NR, .42 + g * .1, 0, tw * .05, w);
    P[KN] = lerp(P[KN], .30, w); P[KN + 1] = lerp(P[KN + 1], .12, w);
    foot(0, .16, 0, .17, 0, w); foot(1, -.125, .0, -.30, 1.15, w); mix(FYAW, .25, w); mix(FYAW + 1, .05, w); P[SPC] = P[SPC + 1] = 1;
    // both hands into the snow, then palms together: squeeze, turn, squeeze, harder as it goes from packed to ice
    const sq = .012 * press, gap = lerp(.074, .062, hard) - sq, cy = .665 + .012 * tw - press * .008, cz = .43;
    for (let i = 0; i < 2; i++) {
      const k = sgn[i], up = i ? .035 * tw : -.035 * tw; hand(i, lerp(k * .24, k * .085, ss(.05, .2, s)), lerp(.62, .09, g), lerp(.36, .50, g), w * (1 - m)); hand(i, k * (gap + .012), cy + up, cz - .085 + up * .3, m);
      pole(i, k * .9, -.35, -.35, w); wrist(i, lerp(.4, 1.45, m), lerp(.25, .10, m), lerp(0, .32, m), w); P[SHR + i] = .012 * press + .01 * hard;
    }
    P[LID] = .15 + .15 * hard * press; P[BRW] = -.3 * hard; P[BRW + 1] = .8 * hard * m;
    if (hard > .5) { P[CR + 1] += sin(t * 55) * .012 * hard * press; }
  }
  function building(s) {
    const w = ss(0, .16, s), prog = sat(s / WALL.build), cyc = (s / .60) % 1, side = floor(s / .60) % 2 ? 1 : -1, dig = pulse(0, .22, .28, .5, cyc), put = pulse(.42, .62, .70, .88, cyc), pat = pulse(.70, .78, .80, .86, cyc) + pulse(.86, .92, .94, 1, cyc), top = lerp(.22, .92, prog);
    P[LOOK] = lerp(1, .3, w); set3(HP, side * .05 * dig * w, lerp(P[HP + 1], lerp(-.38, -.16, prog) - dig * .10, w), lerp(0, -.06 + put * .07, w)); mix3(HR, .28 + dig * .22 - prog * .1, side * dig * .30, 0, w); mix3(SR, .20 + dig * .2 - prog * .08, side * dig * .30, 0, w); mix3(CR, .16 + dig * .14, side * dig * .35, 0, w); mix3(NR, .30 - prog * .2, side * dig * .2, 0, w);
    foot(0, .20, 0, .10, 0, w); foot(1, -.20, 0, -.10, dig * .3, w); mix(FYAW, .35, w); mix(FYAW + 1, -.35, w); P[KN] = P[KN + 1] = .42 * w; P[SPC] = P[SPC + 1] = 1;
    for (let i = 0; i < 2; i++) { const k = sgn[i]; hand(i, k * .15 + side * dig * .30 + k * put * .06, lerp(lerp(top + .16, .10, dig), top + .05, put) - pat * .06, lerp(lerp(.36, .22, dig), .50, put), w); pole(i, k * .9, -.2, -.35, w); wrist(i, lerp(.2, -.1, put), lerp(.55, -.5, put), 0, w); }
    P[BRW + 1] = .5; P[LID] = .1;
  }
  function rolling(s) {                                                // a tight ball; the turn itself is done in solve()
    const k = ss(0, .10, s) * (1 - ss(ROLL.time - .10, ROLL.time + .06, s)); P[TUCK] = k; const d = pulse(0, .07, .10, .2, s), o = ss(ROLL.time - .16, ROLL.time - .02, s);
    P[LOOK] = 1 - ss(0, .06, s) * (1 - ss(ROLL.time - .12, ROLL.time, s)); set3(HP, 0, lerp(-.20, -.50, k), lerp(.05, 0, k)); set3(HR, .30, 0, 0); set3(SR, .55 + .25 * k, 0, 0); set3(CR, .45 + .25 * k, 0, 0); set3(NR, .75 * k, 0, 0); P[FSP] = 1;
    foot(0, .13, lerp(.17, .42, k) , lerp(.12, .30, k) + o * .05, .35 * k); foot(1, -.13, lerp(.15, .40, k), lerp(.02, .24, k) + o * .05, .45 * k); P[KN] = P[KN + 1] = .22;
    const bq = 1 - d; for (let i = 0; i < 2; i++) { const q = sgn[i]; hand(i, q * lerp(.17, .20, bq), lerp(1.25, .84, bq), lerp(.50, .40, bq)); pole(i, q * .95, -.1, -.3); wrist(i, lerp(0, .6, bq), lerp(-.7, .5, bq), .2); }
    P[LID] = .75 * k;
  }
  function rising(s) {                                                 // recover: out of the roll into a low run
    const e = ss(0, ROLL.recover, s); P[HP + 1] = lerp(-.36, -.14, e); P[HR] += lerp(.42, .12, e); P[SR] += lerp(.35, .1, e); P[CR] += lerp(.2, .05, e); P[KN] = P[KN + 1] = lerp(.25, .1, e);
    for (let i = 0; i < 2; i++) hand(i, sgn[i] * .33, lerp(.86, .98, e), lerp(.34, .2, e), .8);
  }
  function sitting(s, chair) {                                         // on the ground (or a bench): shake the snow off, then sulk
    const sh = chair ? 0 : pulse(.12, .25, .75, 1.0, s), w = sin(s * 34) * sh, sigh = ss(1.1, 1.5, s) * (.6 + .4 * sin(t * 1.4)), hug = chair ? 1 : ss(1.25, 1.7, s), seat = chair || .165;
    P.fill(0); P[LOOK] = 0; set3(HP, 0, seat - .86 + .0, 0); set3(HR, chair ? -.05 : -.22, 0, w * .06); set3(SR, .22 + sigh * .10, w * .05, 0); set3(CR, .20 + sigh * .14, w * .16, 0); set3(NR, .10 + .30 * sigh + sh * .1, w * .55 + (1 - sh) * sin(t * .7) * .10 * hug, w * .25);
    P[SPC] = P[SPC + 1] = 0; P[FSP] = 0;
    if (chair) { foot(0, .14, 0, .43 + sin(t * 3) * .02, max(0, sin(t * 5)) * .25); foot(1, -.14, 0, .40, 0); }
    else { foot(0, .185, .015, .60, -.55 + .1 * sin(t * 2.1)); foot(1, -.17, .015, .57, -.50 - .1 * sin(t * 2.1 + 1)); }
    mix(FYAW, .4, 1); mix(FYAW + 1, -.4, 1); P[KN] = .3; P[KN + 1] = .3;
    for (let i = 0; i < 2; i++) { const k = sgn[i]; hand(i, k * .27, 1.00 - (chair ? .06 : .16), .06); pole(i, k * .7, -.1, -.8); wrist(i, .2, .5, 0); hand(i, k * .30, 1.32, .16, sh * .7); }
    folded(hug); P[LID] = .22 + .1 * sigh; P[BRW] = -.6; P[BRW + 1] = lerp(-.6, 1, hug); P[SHR] = P[SHR + 1] = .03 * sin(max(0, s - 1.1) * 2.6) * (s < 2.3 ? 1 : 0);
  }
  function folded(w) {                                                 // arms crossed over a very thick jacket
    if (w <= 0) return; hand(0, -.055, 1.085, .285, w); hand(1, .055, 1.145, .300, w); pole(0, .8, -.65, .12, w); pole(1, -.8, -.65, .12, w); wrist(0, .9, .35, 0, w); wrist(1, .5, .35, 0, w);
  }
  function sulking(moving) {                                           // the walk to the bench, or standing about afterwards
    const g = sin(t * .8); P[LOOK] = .15; P[NR] = .42 + .06 * g; P[NR + 1] = moving ? sin(t * 1.1) * .12 : sin(t * .5) * .35; P[SR] += .16; P[CR] += .20; P[HP + 1] -= .02; P[LID] = .35; P[BRW] = -.8; P[BRW + 1] = .7;
    if (moving) for (let i = 0; i < 2; i++) { hand(i, sgn[i] * .30, .90, .10 + sin(phase * TAU + (i ? PI : 0)) * .07, .9); P[SHR + i] = -.02; } else { folded(1); const k = pulse(.0, .12, .16, .32, (t * .32 + seed * .37) % 1); foot(1, -.12, .03 * k, .02 + .30 * k, -.35 * k, k); }
  }
  function cheering(s) {
    const b = abs(sin(s * 7.2)), up = sin(s * 7.2 * 2); P[HP + 1] += b * .085 - .05; P[SPC] = P[SPC + 1] = 0; P[NR] = -.16; P[CR] -= .10; P[SR] -= .06; P[BRW] = 1; P[LID] = -.1; P[KN] = P[KN + 1] = .1;
    for (let i = 0; i < 2; i++) { const k = sgn[i], q = sin(s * 7.2 + i * 1.1); hand(i, k * (.40 + .04 * q), 1.70 + .10 * q, .10); pole(i, k * .9, -.35, .1); wrist(i, .4, -.2 + .3 * q, 0); P[SHR + i] = .045; A.feet[i].pitch = .55 * b; } P[HP + 1] += up * .004; P[AIMB] = 0;
  }
  const EMOTE_LEN = [0, 2.3, 2.8, 5.2, 5.6, 3.2];
  function emoting(e, s) {
    const L = EMOTE_LEN[e], w = ss(0, .22, s) * (1 - ss(L - .28, L, s));
    if (e === 1) {                                                     // a big stuffed-arm wave
      const q = sin(s * 11.5); hand(1, -.40 + q * .115, 1.70 - abs(q) * .02, .14, w); pole(1, -.95, -.45, -.1, w); wrist(1, 1.35, -.1, q * .45, w); P[SR + 2] += -.07 * w; P[CR + 2] += (-.08 + q * .03) * w; P[NR + 2] = .14 * w; P[NR] = -.06 * w; P[BRW] = w; P[SHR + 1] = .045 * w; P[HP] += .02 * w;
    } else if (e === 2) {                                              // thumbs in the ears, bottom out, nyah nyah
      const q = sin(s * 17), b = sin(s * 8.5); P[LOOK] = 1; P[SPC] = P[SPC + 1] = 0; set3(HP, b * .055 * w, lerp(P[HP + 1], -.15, w), -.09 * w); mix3(HR, .42, 0, b * .16, w); mix3(SR, .10, 0, -b * .10, w); mix3(CR, -.02, 0, -b * .06, w); P[NR + 2] = b * .18 * w; P[NR] = -.10 * w; P[KN] = P[KN + 1] = .3 * w; P[BRW] = w; P[LID] = .25 * w;
      for (let i = 0; i < 2; i++) { const k = sgn[i]; hand(i, k * .335, 1.52, .02, w); pole(i, k * .75, -1, .1, w); wrist(i, 1.45 + q * .2, .15 + .45 * q, -.25, w); P[SHR + i] = .04 * w; }
    } else if (e === 3) {                                              // four bars: side step and pump, then the washing machine
      const b = s * TAU * 1.05, q = sin(b), p2 = abs(sin(b)), half2 = ss(2.4, 2.7, s); P[HP] += q * .085 * w; P[HP + 1] += (-.05 - .05 * p2) * w; P[HR + 1] += q * .30 * w; P[HR + 2] += -q * .13 * w; P[SR + 2] += q * .12 * w; P[CR + 1] += -q * .42 * w; P[CR + 2] += q * .08 * w; P[NR + 2] = q * .12 * w; P[NR] = .08 * p2 * w; P[BRW] = .8 * w; P[KN] = P[KN + 1] = .12 * w;
      for (let i = 0; i < 2; i++) { const k = sgn[i], z = q * k; hand(i, k * .30, 1.17 + .22 * z, .30, w * (1 - half2)); hand(i, sin(b * 2 + (i ? PI : 0)) * .05 + k * .05, 1.16 + cos(b * 2 + (i ? PI : 0)) * .10, .36 + sin(b * 2 + (i ? PI : 0)) * .08, w * half2); pole(i, k * .9, -.45, -.1, w); wrist(i, .8, .35, 0, w); A.feet[i].pitch = max(A.feet[i].pitch, .55 * sat(-q * k) * w); }
    } else if (e === 4) {                                              // snow angel: down on the back, sweep, up again
      const d = ss(0, .55, s) * (1 - ss(L - .65, L - .05, s)), a = .5 - .5 * cos(max(0, s - .7) * 4.6), sw = pulse(.55, .8, L - .9, L - .7, s) * a; P[LOOK] = 1 - d; P[TUCK] = 0;
      set3(HP, 0, lerp(P[HP + 1], -.70, d) - .10 * pulse(0, .3, .3, .6, s), -.12 * d); mix3(HR, -PI / 2 * ss(.12, .55, s) * (1 - ss(L - .65, L - .15, s)), 0, 0, d); mix3(SR, .02, 0, 0, d); mix3(CR, 0, 0, 0, d); mix3(NR, .08, sin(s * 2.3) * .12, 0, d); P[FSP] = d > .5 ? 1 : 0; P[SPC] = P[SPC + 1] = 0;
      if (d > .5) { const w2 = ss(.5, .8, d); foot(0, .12 + .25 * sw, .02 + .03 * sw, -.03, 0, 1); foot(1, -.12 - .25 * sw, .02 + .03 * sw, -.03, 0, 1); }
      for (let i = 0; i < 2; i++) { const k = sgn[i], q = lerp(-1.05, .75, sw); hand(i, k * (.20 + cos(q) * .44), 1.33 + sin(q) * .44, -.05, d); pole(i, k * .3, -.6, -.2, d); wrist(i, 0, 0, 0, d); } P[BRW] = d; P[LID] = .5 * d; snow = max(snow, d * .7);
    } else if (e === 5) cheering(s);
  }

  // ================================================================== from pose to bones
  const V = new Float64Array(24), Q0 = new Float64Array(4), Q1 = new Float64Array(4), Q2 = new Float64Array(4);
  function child(i, p) { const r = REST[i], q = REST[p]; qrot(WQ, p * 4, r[0] - q[0], r[1] - q[1], r[2] - q[2], V, 0); WP[i * 3] = WP[p * 3] + V[0]; WP[i * 3 + 1] = WP[p * 3 + 1] + V[1]; WP[i * 3 + 2] = WP[p * 3 + 2] + V[2]; }
  // Two bones to a target. px..pz: where the joint should point. dir/len to the target; returns joint position in V[12..14]
  function bend(sx, sy, sz, tx, ty, tz, a, b, px, py, pz) {
    let dx = tx - sx, dy = ty - sy, dz = tz - sz, d = hypot(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d; d = clamp(d, abs(a - b) + .06, (a + b) * .9985);
    const c = (a * a + d * d - b * b) / (2 * a * d), h = sqrt(max(0, 1 - c * c)) * a, k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; let l = hypot(px, py, pz);
    if (l < 1e-4) { px = -dy; py = dx; pz = 0; l = hypot(px, py, pz) || 1; if (l < 1e-4) { px = 0; py = 0; pz = 1; l = 1; } } px /= l; py /= l; pz /= l;
    V[12] = sx + dx * c * a + px * h; V[13] = sy + dy * c * a + py * h; V[14] = sz + dz * c * a + pz * h; V[15] = sx + dx * d; V[16] = sy + dy * d; V[17] = sz + dz * d; V[18] = px; V[19] = py; V[20] = pz;
  }
  // Orientation of an arm bone: X along the bone (away from the body on the left), Z towards the inside of the elbow.
  function armQuat(o, i, k, dx, dy, dz, ix, iy, iz) {
    const l = 1 / (hypot(dx, dy, dz) || 1), xx = dx * l * k, xy = dy * l * k, xz = dz * l * k; let d = ix * xx + iy * xy + iz * xz, zx = ix - d * xx, zy = iy - d * xy, zz = iz - d * xz; const m = 1 / (hypot(zx, zy, zz) || 1); zx *= m; zy *= m; zz *= m;
    qbasis(o, i, xx, xy, xz, zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx, zx, zy, zz);
  }
  function legQuat(o, i, dx, dy, dz, fx, fy, fz) {                       // Y up the bone, Z to the knee side
    const l = -1 / (hypot(dx, dy, dz) || 1), yx = dx * l, yy = dy * l, yz = dz * l; const d = fx * yx + fy * yy + fz * yz; let zx = fx - d * yx, zy = fy - d * yy, zz = fz - d * yz; const m = 1 / (hypot(zx, zy, zz) || 1); zx *= m; zy *= m; zz *= m;
    qbasis(o, i, yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx, yx, yy, yz, zx, zy, zz);
  }
  function armFrom(i, tx, ty, tz, px, py, pz) {                          // shoulder, elbow, wrist and the roll bones of one arm
    const u = ARM[i], f = u + 1, h = u + 2, k = sgn[i], sx = WP[u * 3], sy = WP[u * 3 + 1], sz = WP[u * 3 + 2]; bend(sx, sy, sz, tx, ty, tz, UA, FA, px, py, pz);
    const ex = V[12], ey = V[13], ez = V[14], wx = V[15], wy = V[16], wz = V[17], ix = -V[18], iy = -V[19], iz = -V[20];
    armQuat(WQ, u * 4, k, ex - sx, ey - sy, ez - sz, ix, iy, iz); armQuat(WQ, f * 4, k, wx - ex, wy - ey, wz - ez, ix, iy, iz);
    WP[f * 3] = ex; WP[f * 3 + 1] = ey; WP[f * 3 + 2] = ez; WP[h * 3] = wx; WP[h * 3 + 1] = wy; WP[h * 3 + 2] = wz;
  }
  function armRolls(i, tw) {
    const u = ARM[i], k = sgn[i], r0 = 19 + i * 4, uo = u * 4, fo = uo + 4; qrot(WQ, uo, k, 0, 0, V, 0); qrot(WQ, CHEST * 4, k, 0, 0, V, 3);
    qfromto(Q0, 0, V[3], V[4], V[5], V[0], V[1], V[2]); qmul(WQ, r0 * 4, Q0, 0, WQ, CHEST * 4); qslerp(WQ, (r0 + 1) * 4, WQ, r0 * 4, WQ, uo, .5);
    qaxis(Q1, 0, 1, 0, 0, tw * .33); qmul(WQ, (r0 + 2) * 4, WQ, fo, Q1, 0); qaxis(Q1, 0, 1, 0, 0, tw * .75); qmul(WQ, (r0 + 3) * 4, WQ, fo, Q1, 0);
    for (let c = 0; c < 3; c++) { WP[r0 * 3 + c] = WP[r0 * 3 + 3 + c] = WP[u * 3 + c]; WP[r0 * 3 + 6 + c] = WP[r0 * 3 + 9 + c] = WP[u * 3 + 3 + c]; }
  }
  function handQuat(i, o) { const w = WR[i], k = sgn[i], f = (ARM[i] + 1) * 4, h = f + 4; qaxis(Q1, 0, 1, 0, 0, o[w]); qmul(WQ, h, WQ, f, Q1, 0); qeuler(Q1, 0, 0, o[w + 2] * -k, -o[w + 1] * k); qmul(WQ, h, WQ, h, Q1, 0); }

  function solve(o, view, legYaw, rollQ) {
    // hips
    qeuler(WQ, 0, o[HR], o[HR + 1], o[HR + 2]); if (rollQ) qmul(WQ, 0, rollQ, 0, WQ, 0);
    WP[0] = o[HP]; WP[1] = REST[0][1] + o[HP + 1]; WP[2] = o[HP + 2];
    if (P[TUCK] > 0 && rollQ) {                                          // the ball turns about the middle of the body, not the hips
      qrot(WQ, 0, 0, .19 * o[TUCK], .07 * o[TUCK], V, 0); WP[0] -= V[0]; WP[1] += .10 * o[TUCK] - V[1] + .0; WP[2] -= V[2];
    }
    qeuler(Q0, 0, o[SR], o[SR + 1], o[SR + 2]); qmul(WQ, SPINE * 4, WQ, 0, Q0, 0); child(SPINE, HIPS);
    qeuler(Q0, 0, o[CR], o[CR + 1], o[CR + 2]); qmul(WQ, CHEST * 4, WQ, SPINE * 4, Q0, 0); child(CHEST, SPINE); child(NECK, CHEST);
    // head: half following the body, half (mostly) keeping its eyes on the target
    qeuler(Q0, 0, o[NR], o[NR + 1], o[NR + 2]); qmul(Q1, 0, WQ, CHEST * 4, Q0, 0); qeuler(Q2, 0, -view.pitch * .72 + o[NR], aimYaw + o[NR + 1], o[NR + 2]); qslerp(Q2, 0, Q1, 0, Q2, 0, o[LOOK]);
    qslerp(WQ, NECK * 4, WQ, CHEST * 4, Q2, 0, .42); child(HEAD, NECK); WQ.set(Q2, HEAD * 4);
    // arms
    for (let i = 0; i < 2; i++) {
      const u = ARM[i], k = sgn[i], r = REST[u]; qrot(WQ, CHEST * 4, r[0], r[1] + o[SHR + i] - REST[CHEST][1], 0, V, 0); for (let c = 0; c < 3; c++) WP[u * 3 + c] = WP[CHEST * 3 + c] + V[c];
      let tx, ty, tz, px, py, pz; const hx = o[HANDP[i]], hy = o[HANDP[i] + 1], hz = o[HANDP[i] + 2], sp = sat(o[SPC + i]);
      qrot(WQ, CHEST * 4, hx, hy - REST[CHEST][1], hz, V, 0); tx = lerp(WP[CHEST * 3] + V[0], hx, sp); ty = lerp(WP[CHEST * 3 + 1] + V[1], hy, sp); tz = lerp(WP[CHEST * 3 + 2] + V[2], hz, sp);
      const pp = POLE[i]; qrot(WQ, CHEST * 4, o[pp], o[pp + 1], o[pp + 2], V, 0); px = lerp(V[0], o[pp], sp); py = lerp(V[1], o[pp + 1], sp); pz = lerp(V[2], o[pp + 2], sp);
      armFrom(i, tx, ty, tz, px, py, pz); handQuat(i, o);
      if (i === (lefty ? 0 : 1) && o[AIMB] > .001) {                     // the ball itself has to be where the sim lets it go
        for (let j = 0; j < 3; j++) {
          qrot(WQ, (u + 2) * 4, HOLD[0] * k, HOLD[1], HOLD[2], V, 0); const w = o[AIMB]; tx += (-k * -1 * THROW.handSide * 1 - (WP[u * 3 + 6] + V[0])) * w; ty += (THROW.handY - (WP[u * 3 + 7] + V[1])) * w; tz += (THROW.handFwd - (WP[u * 3 + 8] + V[2])) * w;
          armFrom(i, tx, ty, tz, px, py, pz); handQuat(i, o);
        }
      }
      armRolls(i, o[WR[i]]);
    }
    // legs
    const s = sin(A.yaw), c = cos(A.yaw);
    for (let i = 0; i < 2; i++) {
      const l = LEG[i], f = A.feet[i], k = sgn[i], F = FT[i]; child(l, HIPS); const w = sat(o[F + 4]);
      // the gait's foot, in body space
      const gx_ = f.x - A.x, gz_ = f.z - A.z; let fx = gx_ * c - gz_ * s, fz = gx_ * s + gz_ * c, fy = f.y - visY + f.lift, fp = f.pitch, fyaw = wrap(f.yaw - A.yaw);
      if (w < 1) sole(fx, fy, fz, fyaw, fp, Q0, 3); if (w > 0) {
        const py = o[FYAW + i] || k * .1; sole(o[F], o[F + 1], o[F + 2], py, o[F + 3], Q1, 6);
        if (o[FSP] > 0) { qrot(WQ, 0, V[6], V[7] - REST[0][1], V[8], V, 9); const q = o[FSP]; V[6] = lerp(V[6], WP[0] + V[9], q); V[7] = lerp(V[7], WP[1] + V[10], q); V[8] = lerp(V[8], WP[2] + V[11], q); qmul(Q2, 0, WQ, 0, Q1, 0); qslerp(Q1, 0, Q1, 0, Q2, 0, q); }
        if (w < 1) { for (let j = 0; j < 3; j++) V[3 + j] = lerp(V[3 + j], V[6 + j], w); qslerp(Q0, 0, Q0, 0, Q1, 0, w); } else { V[3] = V[6]; V[4] = V[7]; V[5] = V[8]; Q0.set(Q1); }
      }
      const ax_ = V[3], ay_ = V[4], az_ = V[5], hx = WP[l * 3], hy = WP[l * 3 + 1], hz = WP[l * 3 + 2];
      // knee: ahead of the hips, a little towards the toes, plus any splay
      qrot(WQ, 0, o[KN + i] * k, 0, 1, V, 0); qrot(Q0, 0, 0, .25, 1, V, 6); bend(hx, hy, hz, ax_, ay_, az_, TH, SH, V[0] * .6 + V[6] * .5, V[1] * .6 + V[7] * .5 + .02, V[2] * .6 + V[8] * .5);
      const kx = V[12], ky = V[13], kz = V[14], ex_ = V[15], ey_ = V[16], ez_ = V[17], nx = V[18], ny = V[19], nz = V[20];
      legQuat(WQ, l * 4, kx - hx, ky - hy, kz - hz, nx, ny, nz); legQuat(WQ, l * 4 + 4, ex_ - kx, ey_ - ky, ez_ - kz, nx, ny, nz);
      const a = l * 3; WP[a + 3] = kx; WP[a + 4] = ky; WP[a + 5] = kz; WP[a + 6] = ex_; WP[a + 7] = ey_; WP[a + 8] = ez_; WQ.set(Q0, l * 4 + 8);
      const tp = w > .5 ? (o[FSP] > .5 ? 0 : max(0, o[F + 3])) : f.down || f.lift < .05 ? max(0, fp) : fp * .25; qaxis(Q1, 0, 1, 0, 0, -min(tp, 1.0)); qmul(WQ, l * 4 + 12, WQ, l * 4 + 8, Q1, 0); child(l + 3, l + 2);
    }
  }
  // Ankle position (V[at..]) and foot turn for a sole at (x,y,z): heel up turns on the ball of the foot, toes up on the heel.
  function sole(x, y, z, yaw, pitch, q, at) {
    const p = pitch > 0 ? .13 : -.06, h = pitch > 0 ? .03 : 0; qeuler(q, 0, pitch, yaw, 0); const s = sin(yaw), c = cos(yaw), bx = x + s * p, bz = z + c * p; qrot(q, 0, 0, ANKLE - h, -p, V, at); V[at] += bx; V[at + 1] += y + h; V[at + 2] += bz;
  }

  // ================================================================== the tumble
  const DOLL = [[HIPS, .10, .84, 0, .14], [HIPS, -.10, .84, 0, .14], [CHEST, .17, 1.33, 0, .12], [CHEST, -.17, 1.33, 0, .12], [HEAD, 0, 1.62, .01, .17], [6, .45, 1.33, 0, .07], [9, -.45, 1.33, 0, .07], [7, .72, 1.33, 0, .055], [10, -.72, 1.33, 0, .055], [12, .11, .45, 0, .09], [16, -.11, .45, 0, .09], [13, .11, .09, 0, .075], [17, -.11, .09, 0, .075]];
  const STICKS = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2], [2, 4], [3, 4], [2, 5], [3, 6], [5, 7], [6, 8], [0, 9], [1, 10], [9, 11], [10, 12]].map(([a, b]) => [a, b, hypot(...[1, 2, 3].map(k => DOLL[a][k] - DOLL[b][k]))]);
  const KEEP = [[0, 4, .66], [1, 4, .66], [2, 7, .20], [3, 8, .20], [0, 11, .34], [1, 12, .34], [9, 10, .15], [11, 12, .13], [7, 0, .24], [8, 1, .24], [7, 8, .16], [2, 9, .34], [3, 10, .34]];
  const FOLD = [2.7, 2.7, 3.0, 3.0, 1.9, 1.2, 1.2, -.4, -.4, 1.0, 1.0, -.5, -.5], FLIP = [2.0, 2.0, 1.5, 1.5, 1.2, 1.2, 1.2, .8, .8, 2.7, 2.7, 3.1, 3.1];
  function startDoll(h) {
    const x = new Float64Array(39), v = new Float64Array(39), s = sin(A.yaw), c = cos(A.yaw);
    let dx = h?.vx ?? -s, dy = h?.vy ?? 0, dz = h?.vz ?? -c, l = hypot(dx, dz) || 1; const q = clamp(hypot(dx, dy, dz) / 20, .75, 1.25); dx /= l; dz /= l;
    const part = h?.part, low = part === 'legs' || part === 'leg' || part === 'foot', head = part === 'head', spin = (rand() - .5) * 2.4;
    for (let i = 0; i < 13; i++) {
      const [b, rx, ry, rz] = DOLL[i], r = REST[b]; qrot(WQ, b * 4, rx - r[0], ry - r[1], rz - r[2], V, 0); const px = WP[b * 3] + V[0], py = WP[b * 3 + 1] + V[1], pz = WP[b * 3 + 2] + V[2];
      x[i * 3] = A.x + px * c + pz * s; x[i * 3 + 1] = A.y + py; x[i * 3 + 2] = A.z - px * s + pz * c;
      const up = clamp((py - .55) / .8, -.6, 1);
      // in the head: over backwards. In the legs: they are taken away. Anywhere else: folded round the ball, limbs left behind
      const k = low ? -up * 1.5 - .1 : head ? up * 4.2 + .6 : FOLD[i], lift = low ? (up < 0 ? 2.8 : .8) : head ? (up < 0 ? 3.0 : 1.7) : FLIP[i];
      const ox = x[i * 3] - A.x, oz = x[i * 3 + 2] - A.z; v[i * 3] = vx * .8 + dx * k * q + oz * spin; v[i * 3 + 1] = lift * q; v[i * 3 + 2] = vz * .8 + dz * k * q - ox * spin;
      if (i >= 5 && i <= 8) { v[i * 3 + 1] += 1.6; v[i * 3] += (rand() - .5) * 2; v[i * 3 + 2] += (rand() - .5) * 2; }
    }
    doll = { x, v, t: 0, acc: 0 }; snow = 1; pop = 0;
  }
  function stepDoll(dt) {
    const { x, v } = doll; doll.acc = min(doll.acc + dt, .05); doll.t += dt; const h = 1 / 120; const p = stepDoll.p ??= new Float64Array(39);
    while (doll.acc >= h) {
      doll.acc -= h; p.set(x); for (let i = 0; i < 39; i++) { if (i % 3 === 1) v[i] -= 11.5 * h; x[i] += v[i] * h; }
      for (let it = 0; it < 7; it++) {
        for (const [a, b, L] of STICKS) { const A3 = a * 3, B3 = b * 3; let dx = x[B3] - x[A3], dy = x[B3 + 1] - x[A3 + 1], dz = x[B3 + 2] - x[A3 + 2]; const d = hypot(dx, dy, dz) || 1e-6, ma = a < 4 ? .32 : .5, mb = b < 4 ? .32 : .5, k = (d - L) / d / (ma + mb); x[A3] += dx * k * ma; x[A3 + 1] += dy * k * ma; x[A3 + 2] += dz * k * ma; x[B3] -= dx * k * mb; x[B3 + 1] -= dy * k * mb; x[B3 + 2] -= dz * k * mb; }
        for (const [a, b, L] of KEEP) { const A3 = a * 3, B3 = b * 3, dx = x[B3] - x[A3], dy = x[B3 + 1] - x[A3 + 1], dz = x[B3 + 2] - x[A3 + 2], d = hypot(dx, dy, dz) || 1e-6; if (d < L) { const k = (d - L) / d * .5; x[A3] += dx * k; x[A3 + 1] += dy * k; x[A3 + 2] += dz * k; x[B3] -= dx * k; x[B3 + 1] -= dy * k; x[B3 + 2] -= dz * k; } }
        // knees only fold one way, elbows the other
        frame3(x); for (let i = 0; i < 2; i++) { hinge(x, i, 9 + i, 11 + i, .035, 1); hinge(x, 2 + i, 5 + i, 7 + i, .02, -1); }
        for (let i = 0; i < 13; i++) { const g = A.y + (A.groundAt ? groundUnder(x[i * 3], x[i * 3 + 2]) : 0) + DOLL[i][4]; if (x[i * 3 + 1] < g) x[i * 3 + 1] = g; }
      }
      for (let i = 0; i < 13; i++) {
        const j = i * 3, g = A.y + (A.groundAt ? groundUnder(x[j], x[j + 2]) : 0) + DOLL[i][4]; for (let c = 0; c < 3; c++) v[j + c] = clamp((x[j + c] - p[j + c]) / h, -9, 9) * .9975;
        if (x[j + 1] <= g + .004) { const f = i < 4 ? .90 : .93; v[j] *= f; v[j + 2] *= f; if (v[j + 1] < 0) v[j + 1] *= -.12; }        // snow stops you quickly
      }
    }
  }
  const FR = new Float64Array(9);                                      // the torso's left, up, ahead
  function frame3(x) {
    let ux = x[6] + x[9] - x[0] - x[3], uy = x[7] + x[10] - x[1] - x[4], uz = x[8] + x[11] - x[2] - x[5], l = hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; let lx = x[0] - x[3] + x[6] - x[9], ly = x[1] - x[4] + x[7] - x[10], lz = x[2] - x[5] + x[8] - x[11]; const d = lx * ux + ly * uy + lz * uz; lx -= d * ux; ly -= d * uy; lz -= d * uz; l = hypot(lx, ly, lz) || 1; lx /= l; ly /= l; lz /= l;
    FR[0] = lx; FR[1] = ly; FR[2] = lz; FR[3] = ux; FR[4] = uy; FR[5] = uz; FR[6] = ly * uz - lz * uy; FR[7] = lz * ux - lx * uz; FR[8] = lx * uy - ly * ux;
  }
  function hinge(x, a, m, b, gap, s) { a *= 3; m *= 3; b *= 3; const e = ((x[m] - (x[a] + x[b]) / 2) * FR[6] + (x[m + 1] - (x[a + 1] + x[b + 1]) / 2) * FR[7] + (x[m + 2] - (x[a + 2] + x[b + 2]) / 2) * FR[8]) * s; if (e < gap) { const k = (gap - e) * .5 * s; for (let c = 0; c < 3; c++) { x[m + c] += FR[6 + c] * k; x[a + c] -= FR[6 + c] * k * .5; x[b + c] -= FR[6 + c] * k * .5; } } }
  function dollBones() {                                                 // particles -> bones, in body space
    const w = doll.x, s = sin(A.yaw), c = cos(A.yaw), x = dollBones.x ??= new Float64Array(39);
    for (let i = 0; i < 13; i++) { const px = w[i * 3] - A.x, pz = w[i * 3 + 2] - A.z; x[i * 3] = px * c - pz * s; x[i * 3 + 1] = w[i * 3 + 1] - A.y; x[i * 3 + 2] = px * s + pz * c; }
    frame3(x); const mx = (x[0] + x[3]) / 2, my = (x[1] + x[4]) / 2, mz = (x[2] + x[5]) / 2;
    // hips and chest take their own left-right line, so the body can twist
    const lay = (o, a, b) => { let lx = x[a * 3] - x[b * 3], ly = x[a * 3 + 1] - x[b * 3 + 1], lz = x[a * 3 + 2] - x[b * 3 + 2]; const d = lx * FR[3] + ly * FR[4] + lz * FR[5]; lx -= d * FR[3]; ly -= d * FR[4]; lz -= d * FR[5]; const l = 1 / (hypot(lx, ly, lz) || 1); lx *= l; ly *= l; lz *= l; qbasis(WQ, o * 4, lx, ly, lz, FR[3], FR[4], FR[5], ly * FR[5] - lz * FR[4], lz * FR[3] - lx * FR[5], lx * FR[4] - ly * FR[3]); };
    lay(HIPS, 0, 1); lay(CHEST, 2, 3); qslerp(WQ, SPINE * 4, WQ, 0, WQ, CHEST * 4, .5); qrot(WQ, 0, 0, .02, 0, V, 0); WP[0] = mx + V[0]; WP[1] = my + V[1]; WP[2] = mz + V[2]; child(SPINE, HIPS); child(CHEST, SPINE); child(NECK, CHEST);
    let hx = x[12] - WP[NECK * 3], hy = x[13] - WP[NECK * 3 + 1], hz = x[14] - WP[NECK * 3 + 2]; const hl = 1 / (hypot(hx, hy, hz) || 1); qrot(WQ, CHEST * 4, 0, 1, 0, V, 0); qfromto(Q0, 0, V[0], V[1], V[2], hx * hl, hy * hl, hz * hl); qmul(Q1, 0, Q0, 0, WQ, CHEST * 4); qslerp(WQ, HEAD * 4, WQ, CHEST * 4, Q1, 0, .85); qslerp(WQ, NECK * 4, WQ, CHEST * 4, WQ, HEAD * 4, .5); child(HEAD, NECK);
    for (let i = 0; i < 2; i++) {
      const u = ARM[i], r = REST[u]; qrot(WQ, CHEST * 4, r[0], r[1] - REST[CHEST][1], 0, V, 0); for (let k = 0; k < 3; k++) WP[u * 3 + k] = WP[CHEST * 3 + k] + V[k];
      const e = (5 + i) * 3, h = (7 + i) * 3; armFrom(i, x[h], x[h + 1], x[h + 2], x[e] - (x[h] + WP[u * 3]) / 2 - FR[6] * .05, x[e + 1] - (x[h + 1] + WP[u * 3 + 1]) / 2 - FR[7] * .05, x[e + 2] - (x[h + 2] + WP[u * 3 + 2]) / 2 - FR[8] * .05);
      last[WR[i]] = .2; last[WR[i] + 1] = .2; last[WR[i] + 2] = 0; handQuat(i, last); armRolls(i, .2);
      const l = LEG[i], k = (9 + i) * 3, f = (11 + i) * 3; child(l, HIPS); const a = l * 3; bend(WP[a], WP[a + 1], WP[a + 2], x[f], x[f + 1], x[f + 2], TH, SH, x[k] - (x[f] + WP[a]) / 2 + FR[6] * .06, x[k + 1] - (x[f + 1] + WP[a + 1]) / 2 + FR[7] * .06, x[k + 2] - (x[f + 2] + WP[a + 2]) / 2 + FR[8] * .06);
      const kx = V[12], ky = V[13], kz = V[14], ex_ = V[15], ey_ = V[16], ez_ = V[17], nx = V[18], ny = V[19], nz = V[20]; legQuat(WQ, l * 4, kx - WP[a], ky - WP[a + 1], kz - WP[a + 2], nx, ny, nz); legQuat(WQ, l * 4 + 4, ex_ - kx, ey_ - ky, ez_ - kz, nx, ny, nz);
      WP[a + 3] = kx; WP[a + 4] = ky; WP[a + 5] = kz; WP[a + 6] = ex_; WP[a + 7] = ey_; WP[a + 8] = ez_; qaxis(Q1, 0, 1, 0, 0, .25); qmul(WQ, l * 4 + 8, WQ, l * 4 + 4, Q1, 0); WQ.copyWithin(l * 4 + 12, l * 4 + 8, l * 4 + 12); child(l + 3, l + 2);
    }
  }

  // ================================================================== things that hang on
  function hangers(dt, view) {
    const s = sin(A.yaw), c = cos(A.yaw), h = clamp(dt, .001, .034);
    // blink: about every 3.5 seconds, sometimes twice
    blink -= dt; if (blink < 0) { blinkT = 0; blink = rand() < .18 ? .22 : 1.6 + rand() * 4; } blinkT += dt; const bl = pulse(0, .055, .075, .17, blinkT);
    gaze -= dt; if (gaze < 0) { gaze = .7 + rand() * 2.2; const w = act === 'free' && spd < 3 ? 1 : .25; ngx = (rand() - .5) * .75 * w; ngy = (rand() - .55) * .3 * w; } gx += (ngx - gx) * min(1, dt * 30); gy += (ngy - gy) * min(1, dt * 30);
    for (const e of ex) {
      const p = e.parent, i = e.i, pr = p < 19 ? REST[p] : e.pat ??= ex.find(k => k.i === p).at; qrot(WQ, p * 4, e.at[0] - pr[0], e.at[1] - pr[1], e.at[2] - pr[2], V, 0); const bx = WP[p * 3] + V[0], by = WP[p * 3 + 1] + V[1], bz = WP[p * 3 + 2] + V[2]; WP[i * 3] = bx; WP[i * 3 + 1] = by; WP[i * 3 + 2] = bz;
      if (e.kind === 'eye') { qeuler(Q0, 0, -gy, gx, 0); qmul(WQ, i * 4, WQ, p * 4, Q0, 0); }
      else if (e.kind === 'lid') { const a = lerp(clamp(last[LID], -.2, 1), 1, bl) * 1.02 + gy * -.35; qaxis(Q0, 0, 1, 0, 0, a); qmul(WQ, i * 4, WQ, p * 4, Q0, 0); }
      else if (e.kind === 'brow') { const k = sgn[e.side]; qaxis(Q0, 0, 0, 0, 1, last[BRW + 1] * .32 * k); qmul(WQ, i * 4, WQ, p * 4, Q0, 0); qrot(WQ, p * 4, 0, last[BRW] * .008 - max(0, last[BRW + 1]) * .004 - bl * .002, 0, V, 0); WP[i * 3] += V[0]; WP[i * 3 + 1] += V[1]; WP[i * 3 + 2] += V[2]; }
      else if (e.kind === 'jig') {                                       // a pendulum: the tip lags in the world and is pulled home
        qrot(WQ, p * 4, e.dir[0], e.dir[1], e.dir[2], V, 0); let dx = V[0], dy = V[1], dz = V[2]; const rx = dx, ry = dy, rz = dz; if (e.drop) { const k = e.drop; dx *= 1 - k * .8; dz *= 1 - k * .8; dy = lerp(dy, -1, k * .7); const l = 1 / hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l; }
        const L = e.len, wx = A.x + bx * c + bz * s, wy = A.y + visY + by, wz = A.z - bx * s + bz * c, tx = wx + (dx * c + dz * s) * L, ty = wy + dy * L, tz = wz + (-dx * s + dz * c) * L;
        if (!e.live || hypot(e.px - tx, e.py - ty, e.pz - tz) > L * 6) { e.live = true; e.px = tx; e.py = ty; e.pz = tz; e.vx = e.vy = e.vz = 0; }
        const K = 260 * (e.stiff ?? 1), D = 9 + 7 * (e.stiff ?? 1);
        for (let q = 0; q < 2; q++) { const hh = h / 2; e.vx += ((tx - e.px) * K - (e.vx) * D * .55) * hh; e.vy += ((ty - e.py) * K - e.vy * D * .55 - (e.drop ? 3 : 0)) * hh; e.vz += ((tz - e.pz) * K - e.vz * D * .55) * hh; e.px += e.vx * hh; e.py += e.vy * hh; e.pz += e.vz * hh; let qx = e.px - wx, qy = e.py - wy, qz = e.pz - wz; const l = L / (hypot(qx, qy, qz) || 1); e.px = wx + qx * l; e.py = wy + qy * l; e.pz = wz + qz * l; }
        const ox = (e.px - wx) / L, oy = (e.py - wy) / L, oz = (e.pz - wz) / L; let lx = ox * c - oz * s, ly = oy, lz = ox * s + oz * c;
        const cl = e.drop ? -.2 : .35, d = lx * rx + ly * ry + lz * rz; if (d < cl) { const k = cl - d; lx += rx * k * 1.2; ly += ry * k * 1.2; lz += rz * k * 1.2; }
        if (e.drop) { qrot(WQ, CHEST * 4, 0, 0, 1, V, 0); const f = lx * V[0] + ly * V[1] + lz * V[2]; if (f < .06) { const k = .06 - f; lx += V[0] * k; ly += V[1] * k; lz += V[2] * k; } }      // not through the jacket
        const l = 1 / (hypot(lx, ly, lz) || 1); qfromto(Q0, 0, rx, ry, rz, lx * l, ly * l, lz * l); qmul(WQ, i * 4, Q0, 0, WQ, p * 4);
      } else WQ.copyWithin(i * 4, p * 4, p * 4 + 4);
    }
    // the ball: in the throwing palm, or between both while packing
    const hb = ARM[lefty ? 0 : 1] + 2, k = lefty ? 1 : -1; qrot(WQ, hb * 4, HOLD[0] * k, HOLD[1], HOLD[2], V, 0); let x = WP[hb * 3] + V[0], y = WP[hb * 3 + 1] + V[1], z = WP[hb * 3 + 2] + V[2];
    const packing_ = act === 'pack', gone = act === 'follow' || view.alive === false; let want = view.ammoQ == null || gone || act === 'build' || act === 'roll' || act === 'recover' ? 0 : 1; if (emote === 4 || (emote && emote !== 1)) want = 0;
    if (packing_) { const m = 7 * 3 + 7 * 0; let mx = 0, my = 0, mz = 0; for (let i = 0; i < 2; i++) { const h2 = ARM[i] + 2; qrot(WQ, h2 * 4, .085 * sgn[i], -.045, .01, V, 0); mx += (WP[h2 * 3] + V[0]) / 2; my += (WP[h2 * 3 + 1] + V[1]) / 2; mz += (WP[h2 * 3 + 2] + V[2]) / 2; } x = mx; y = my; z = mz; want = ss(.14, .30, actClock) * lerp(1.25, .95, ss(.3, 2.2, actClock)); }
    ballS += (want - ballS) * (gone ? 1 : 1 - exp(-dt * (packing_ ? 30 : 16))); if (gone) ballS = 0;
    WP[BALL * 3] = x; WP[BALL * 3 + 1] = y; WP[BALL * 3 + 2] = z; WQ.copyWithin(BALL * 4, hb * 4, hb * 4 + 4); SC[BALL] = ballS < .02 ? 0 : ballS;
    const parts = [HEAD, CHEST, ARM[0], ARM[1], HIPS]; for (let i = 0; i < 5; i++) { const b = SNOW[i], q = parts[i], sc = sat(snow * 1.35 - i * .07); WQ.copyWithin(b * 4, q * 4, q * 4 + 4); if (q === ARM[0] || q === ARM[1]) WQ.copyWithin(b * 4, (19 + (q === ARM[0] ? 0 : 4)) * 4, (20 + (q === ARM[0] ? 0 : 4)) * 4); WP[b * 3] = WP[q * 3]; WP[b * 3 + 1] = WP[q * 3 + 1]; WP[b * 3 + 2] = WP[q * 3 + 2]; SC[b] = sc < .02 ? 0 : sc; }
  }

  // ================================================================== first person: arms that belong to the camera
  function firstPerson(o, view) {
    const e = A.eye, cp = clamp(view.pitch, -1.2, 1.2), thr = act === 'windup' || act === 'release' || act === 'follow', free = 1 - (thr ? .15 : 0);
    // sit the trunk behind and below the lens so that looking down shows a jacket, not its inside
    o[HP + 2] -= .13 + .20 * ss(.35, 1.1, -cp); o[SR] *= .4; o[CR] *= .4; o[HR] *= .5; if (act === 'roll') return;
    qaxis(FQ, 0, 1, 0, 0, -cp * .92);
    if (act === 'pack' || act === 'build') {                             // the same work, held up where the lens can see it
      const w = ss(0, .18, actClock); for (let i = 0; i < 2; i++) {
        const q = HANDP[i], up = o[q + 1], pk = act === 'pack'; qrot(FQ, 0, pk ? o[q] : o[q] * .8, pk ? -.20 + (up - .665) * .55 : -.33 + up * .22, pk ? .40 + (o[q + 2] - .345) * .3 : .30 + o[q + 2] * .35, V, 0); mix2(o, q, e[0] + V[0], e[1] + V[1], e[2] + V[2], w); mix2(o, POLE[i], sgn[i] * .8, -.65, -.1, w);
      } return;
    }
    const bobx = moveAmt * sin(phase * TAU) * .010, boby = moveAmt * -abs(cos(phase * TAU)) * .014, br = sin(t * 1.9) * .003;
    const rest = [[.265, -.275, .40], [-.250, -.245, .42]], sw = [[.62, -.75, -.1], [-.62, -.75, -.1]];
    const see = act === 'windup' ? ss(0, .1, actClock) : act === 'release' ? 1 - ss(0, .06, actClock) : 0, cc = sat(charge), e2 = 1 - (1 - cc) * (1 - cc);
    for (const q of [HR, SR, CR]) o[q + 1] *= 1 - .85 * see;             // the shoulder turned away would take the arm out of reach
    for (let i = 0; i < 2; i++) {
      const k = sgn[i], main = i === (lefty ? 0 : 1), r = rest[main ? 1 : 0], s = sin(phase * TAU + (i ? PI : 0)) * moveAmt; let hx = abs(r[0]) * k + bobx, hy = r[1] + boby + br + s * .018 + (main && view.ammoQ == null ? -.05 : 0), hz = r[2] + s * .045, w = 1;
      if (thr) { const q = HANDP[i]; if (main) { hx = lerp(hx, o[q], .8); hy = lerp(hy, o[q + 1] - AIM.firstY, .85); hz = lerp(hz, o[q + 2] + .16, .85); } else { hx = lerp(hx, o[q], .5); hy = lerp(hy, min(o[q + 1] - AIM.firstY, -.15), .6); }
        // Behind the ear is behind the lens too. While it winds up the ball stays at the edge of the view and draws back as the throw gets stronger.
        if (see) { hx = lerp(hx, k * (main ? lerp(.25, .285, e2) : .15), see); hy = lerp(hy, main ? lerp(-.15, -.05, e2) : lerp(-.25, -.215, e2), see); hz = lerp(hz, main ? lerp(.42, .33, e2) : lerp(.42, .50, e2), see); } }
      if (emote || ice > .2) { w = emote ? 0 : .4; }
      qrot(FQ, 0, hx, hy, hz, V, 0); mix2(o, HANDP[i], e[0] + V[0], e[1] + V[1], e[2] + V[2], w); o[SPC + i] = lerp(o[SPC + i], 1, w); mix2(o, POLE[i], sw[i][0], sw[i][1], sw[i][2], thr && main ? .25 : w);
      if (!thr) { o[WR[i]] = lerp(o[WR[i]], main ? (view.ammoQ == null ? .5 : -1.1) : .5, w); o[WR[i] + 1] = lerp(o[WR[i] + 1], main ? -.15 : .15, w); }
    }
  }
  const FQ = new Float64Array(4); let moveAmt = 0; const mix2 = (o, i, x, y, z, w) => { o[i] += (x - o[i]) * w; o[i + 1] += (y - o[i + 1]) * w; o[i + 2] += (z - o[i + 2]) * w; };

  // ================================================================== one frame
  const RQ = new Float64Array(4), VIEW = {};
  A.emote = k => { emote = k; emoteT = 0; half = .10; };
  A.hit = h => { hitInfo = h; };
  A.reset = () => { fresh = true; };
  A.update = (dt, view) => {
    if (!Number.isFinite(view.x + view.y + view.z + view.yaw)) return;     // one bad number would stay in the springs for good
    if (!Number.isFinite(view.pitch)) view = { ...view, pitch: 0 };
    dt = clamp(dt, 0, .1); t += dt; let v = view; const alive = v.alive !== false; let nact = alive ? v.act || 'free' : 'out'; if (v.hit) hitInfo = v.hit;
    // where: small height steps are smoothed, big jumps are taken as they are
    let px = v.x, py = v.y, pz = v.z, yaw = v.yaw; const benched = !alive && v.bench && outT > 3.3;
    if (benched) { const b = v.bench, q = ((v.slot || 0) % 8 - 3.5) * .64; px = b.x + cos(b.ry) * q; pz = b.z - sin(b.ry) * q; py = b.y; yaw = b.ry; }
    if (fresh || hypot(px - lastX, pz - lastZ) > 1.6 + dt * 12) {
      A.x = px; A.y = py; A.z = pz; visY = 0; A.yaw = yaw; vx = v.vx || 0; vz = v.vz || 0; offX = offZ = 0; plantAll(); for (const e of ex) e.live = false; if (!fresh && !alive && outT > 0) { benchIn = .0001; doll = null; snow = min(snow, .25); fade = 0; } pop = fresh ? 0 : .3; if (fresh) { act = nact; off.fill(0); offV.fill(0); } else half = .06;
    }
    lastX = px; lastZ = pz;
    if (!doll) { const dy = py - A.y; if (abs(dy) > .035 * 1 && abs(dy) > 7 * dt * .5) visY -= dy; A.x = px; A.y = py; A.z = pz; } visY = clamp(visY * exp(-dt * 14), -.5, .5);
    if (offX || offZ) { const k = exp(-dt * (hypot(v.vx || 0, v.vz || 0) > .3 ? 3 : 0)); offX *= k; offZ *= k; A.x += offX; A.z += offZ; }
    // acts
    const wasOut = act === 'out';
    if (nact !== act) {
      half = nact === 'release' ? .018 : nact === 'follow' ? .012 : nact === 'windup' ? .055 : nact === 'roll' ? .035 : nact === 'recover' ? .05 : act === 'follow' ? .075 : act === 'recover' ? .09 : .075;
      off.set(last); for (let i = 0; i < NP; i++) offV[i] = act === 'release' ? 0 : clamp(offV[i], -30, 30); swapOff = true;
      if (nact === 'roll') {                                             // face the way you go, or go over backwards if that is nearer
        const d = atan2(v.rollX || 0, v.rollZ || 0), r = wrap(d - A.yaw); rollFrom = A.yaw; if (abs(r) > 2.0) { rollSign = -1; rollYaw = A.yaw + wrap(r - PI); } else { rollSign = 1; rollYaw = A.yaw + r; }
      }
      if (nact === 'out') { startDoll(hitInfo); outT = 0; hitInfo = null; emote = 0; benchIn = 0; } else if (wasOut) { doll = null; outT = -1; snow = 0; plantAll(); benchIn = 0; }
      act = nact; actClock = 0; if (act !== 'free') emote = 0;
      if (act === 'recover') { A.yaw = rollYaw; plantAll(); for (let i = 0; i < 2; i++) { const f = A.feet[i]; f.down = true; } phase = .02; }
    }
    actClock += dt; const at = typeof v.actT === 'number' ? v.actT : actClock; if (abs(at - actClock) > .05 || at > actClock) actClock = at;      // follow the sim's clock when it gives one
    if (act === 'free' && (v.view === 2) !== !!lefty) { lefty = v.view === 2 ? 1 : 0; off.set(last); swapOff = true; half = .08; }
    // speed, acceleration, lean
    const tvx = benched ? 0 : v.vx || 0, tvz = benched ? 0 : v.vz || 0, k1 = 1 - exp(-dt * 28); vx += (tvx - vx) * k1; vz += (tvz - vz) * k1; spd = hypot(vx, vz);
    const iax = (vx - lvx) / max(dt, .004), iaz = (vz - lvz) / max(dt, .004); lvx = vx; lvz = vz; ax += (iax - ax) * (1 - exp(-dt * 12)); az += (iaz - az) * (1 - exp(-dt * 12));
    ice += ((v.surface === 'ice' && alive ? 1 : 0) - ice) * (1 - exp(-dt * 8)); if (ice < .01) ice = 0; const cr = v.crouch === true ? 1 : +v.crouch || 0; crouch += ((act === 'release' || act === 'follow' ? 0 : cr) - crouch) * (1 - exp(-dt * (act === 'release' ? 40 : 15))); if (crouch < .002) crouch = 0;
    // which way the body faces
    let turnTo = yaw, rate = 22; if (act === 'roll') { const k = ss(0, .11, actClock); A.yaw = rollFrom + wrap(rollYaw - rollFrom) * k; turnTo = null; } else if (act === 'recover') rate = 13; else if (!alive) { turnTo = benched ? yaw : outT > 1 && spd > .4 ? atan2(vx, vz) : null; rate = 6; }
    if (turnTo !== null) { const d = wrap(turnTo - A.yaw); A.yaw = wrap(A.yaw + (A.firstPerson && alive ? d : d * (1 - exp(-dt * rate)))); } aimYaw = alive ? clamp(wrap(yaw - A.yaw), -1.3, 1.3) : 0;
    const moving = spd > .35 && act !== 'roll' && act !== 'pack' && act !== 'build' && !(act === 'follow' || act === 'release') && (alive || !doll); moveAmt += ((moving ? sat(spd / 4) : 0) - moveAmt) * (1 - exp(-dt * 10));
    keys(GAIT, spd, g6, 0); if (crouch > .1 && moving) { g6[0] *= 1.12; g6[2] *= .75; } if (ice && moving) g6[0] *= 1 + .25 * ice;
    if (moving) { if (!step0) { const d0 = (A.feet[0].x - A.x) * vx + (A.feet[0].z - A.z) * vz, d1 = (A.feet[1].x - A.x) * vx + (A.feet[1].z - A.z) * vz; phase = d0 < d1 ? g6[1] : (g6[1] + .5) % 1; step0 = true; } phase = (phase + dt * g6[0]) % 1; } else step0 = false;
    // hips turn part of the way into a strafe, so nobody runs like a crab
    let want = 0; if (spd > .6 && moving) { let d = wrap(atan2(vx, vz) - A.yaw); if (abs(d) > 1.75) d = wrap(d - PI); want = clamp(d, -1.15, 1.15) * .62 * sat(spd / 2.5) * (act === 'windup' ? .3 : 1); } turn += (want - turn) * (1 - exp(-dt * 11));
    feet(dt, moving, A.yaw + turn * 1.15, [g6[0], g6[1], g6[2]]);
    shiver += ((act === 'free' && !moving && !emote && crouch < .1 && (t * .11 + seed * .31) % 1 < .16 && v.ammoQ == null ? 1 : 0) - shiver) * (1 - exp(-dt * 5));
    // emotes: a new number starts one, moving off ends it
    const em = +v.emote || 0; if (em !== lastEmote) { if (em) A.emote(em); lastEmote = em; } if (emote) { emoteT += dt; if (emoteT > (EMOTE_LEN[emote] || 0) || (alive && act !== 'free') || (spd > .8 && emoteT > .1)) { emote = 0; off.set(last); swapOff = true; half = .09; } }
    if (outT >= 0) outT += dt;

    let showDoll = false;
    if (doll && !alive) { stepDoll(dt); if (doll.t > 1.15) sitUp(); else showDoll = true; }
    const G5 = [g6[0], g6[1], g6[2], g6[3], g6[4]]; base(G5, moving, turn);
    if (!alive) {
      if (benched) { benchIn += dt; const q = (benchIn * .13 + seed * .23) % 1; if (benchIn < .7) { sulking(false); } else if (q > .62) cheering(benchIn); else if (v.seat) sitting(9, .52); else sulking(false); snow = max(0, snow - dt * .12); }
      else if (moving) { sulking(true); snow = max(0, snow - dt * .15); } else { sitting(max(0, outT - 1.15), v.seat ? .52 : 0); if (outT > 1.4) snow = max(.42, snow - dt * .9 * pulse(1.3, 1.5, 1.95, 2.2, outT)); }
    } else {
      if (snow > 0 && emote !== 4) snow = max(0, snow - dt * .6);
      if (act === 'free' && v.ammoQ != null && !emote) carry();
      if (act === 'windup') { charge = v.charge ?? sat(actClock / THROW.chargeTime); windup(charge, v.pitch); } else if (act === 'release') throwing(min(actClock, THROW.release), v.pitch); else if (act === 'follow') throwing(THROW.release + min(actClock, THROW.follow), v.pitch);
      else if (act === 'roll') rolling(actClock); else if (act === 'recover') rising(actClock); else if (act === 'pack') packing(actClock); else if (act === 'build') building(actClock); else if (act === 'free') { tiltAim(v.pitch, .8); if (emote) emoting(emote, emoteT); }
    }
    if (lefty && (alive || !doll)) { M.set(P); for (let i = 0; i < NP; i++) P[i] = M[SWAP[i]] * MIRROR[i]; }
    // body lag: lean into speeding up, away from braking, and settle like something heavy in a thick coat
    { const s = sin(A.yaw), c = cos(A.yaw), f = clamp((ax * s + az * c) / 38, -1, 1), r = clamp((ax * c - az * s) / 38, -1, 1), lim = act === 'roll' || !alive ? 0 : 1, k = 190, d = 17, h = min(dt, .033); for (let q = 0; q < 2; q++) { const hh = h / 2; sprung.pv += ((f * .30 * lim - sprung.p) * k - sprung.pv * d) * hh; sprung.p += sprung.pv * hh; sprung.rv += ((-r * .26 * lim - sprung.r) * k - sprung.rv * d) * hh; sprung.r += sprung.rv * hh; sprung.yv += (-sprung.y * 260 - sprung.yv * 16) * hh; sprung.y += sprung.yv * hh; } if (step && spd > 1) sprung.yv -= .10 + spd * .022; P[HR] += sprung.p * .45; P[SR] += sprung.p * .35; P[HR + 2] += sprung.r * .5; P[SR + 2] += sprung.r * .3; P[HP + 1] += clamp(sprung.y, -.08, .05) * lim; }
    if (A.firstPerson && alive) { const low = act === 'windup' || act === 'release' || act === 'follow' ? 0 : act === 'pack' || act === 'build' || act === 'roll' ? 1 : crouch; A.eye[1] = AIM.firstY - (AIM.y - AIM.crouchY) * low; firstPerson(P, v); }
    // inertial blending
    if (swapOff) { for (let i = 0; i < NP; i++) off[i] -= P[i]; for (const i of [FSP, FT[0] + 4, FT[1] + 4, TUCK]) { off[i] = 0; offV[i] = 0; } offV.fill(0); swapOff = false; }
    const y = 2.2 / half, e = exp(-y * dt); for (let i = 0; i < NP; i++) { const j = offV[i] + off[i] * y; off[i] = e * (off[i] + j * dt); offV[i] = e * (offV[i] - j * y * dt); prevOut[i] = last[i]; last[i] = P[i] + off[i]; }
    // pose feet fade in and out by their own weight, so the hand-over is smooth in time
    for (let i = 0; i < 2; i++) { const w = P[FT[i] + 4]; fw[i] += clamp(w - fw[i], -dt / .16, dt / (act === 'roll' ? .05 : .13)); if (w > 0) for (let q = 0; q < 4; q++) fk[i * 4 + q] = P[FT[i] + q]; else for (let q = 0; q < 4; q++) last[FT[i] + q] = fk[i * 4 + q]; if (w > 0 && fw[i] < w) for (let q = 0; q < 4; q++) last[FT[i] + q] = P[FT[i] + q]; last[FT[i] + 4] = ss(0, 1, fw[i]); }
    last[FSP] = act === 'roll' || (P[FSP] > 0) ? P[FSP] : fw[0] > 0 && prevOut[FSP] > 0 ? prevOut[FSP] : 0; last[TUCK] = P[TUCK];

    if (showDoll) { dollBones(); }
    else {
      let rq = null; if (act === 'roll') {                               // over one shoulder: the axis leans and comes back
        const u = sat(actClock / ROLL.time), a = ss(.02, .93, u) * TAU * rollSign, w = sin(PI * u) * .38 * (lefty ? -1 : 1); RQ[0] = 0; const cx = cos(w), sz = sin(w); qaxis(RQ, 0, cx, 0, sz, a); rq = RQ;
      }
      solve(last, v, turn, rq); if (P[TUCK] > 0) settle(P[TUCK]);
      if (fade > 0) { fade = max(0, fade - dt / fadeLen); const w = ss(0, 1, fade); if (w > 0) for (let i = 0; i < 19; i++) { qslerp(WQ, i * 4, WQ, i * 4, snapQ, i * 4, w); for (let c = 0; c < 3; c++) WP[i * 3 + c] = lerp(WP[i * 3 + c], snapP[i * 3 + c], w); } if (w > .0) for (let i = 0; i < 2; i++) armRolls(i, last[WR[i]] * (1 - w) + .2 * w); }
      if (visY) for (let i = 0; i < N_FIXED; i++) WP[i * 3 + 1] += visY;
    }
    hangers(dt, v); if (visY && !showDoll) A.visY = visY; fresh = false; pop = max(0, pop - dt); A.pop = pop; A.out = outT; A.step = step; A.snow = snow; A.phase = phase; A.speed = spd;
  };
  // In a roll the lowest part of the body touches the snow, whatever that is just now: no floating, no digging.
  function settle(w) {
    let low = 9; const at = (b, x, y, z, r) => { const p = REST[b]; qrot(WQ, b * 4, x - p[0], y - p[1], z - p[2], V, 0); low = min(low, WP[b * 3 + 1] + V[1] - r); };
    at(HEAD, 0, 1.62, 0, .165); at(CHEST, 0, 1.24, -.02, .175); at(CHEST, .14, 1.32, 0, .12); at(CHEST, -.14, 1.32, 0, .12); at(HIPS, 0, .84, -.02, .19); for (const l of LEG) { low = min(low, WP[l * 3 + 4] - .10); at(l + 2, l === 11 ? .11 : -.11, .07, .10, .07); at(l + 2, l === 11 ? .11 : -.11, .07, -.04, .07); }
    for (let i = 0; i < 27; i++) WP[i * 3 + 1] -= low * w;
  }
  let swapOff = false, step0 = false; const fw = [0, 0], fk = new Float64Array(8);
  function sitUp() {                                                     // from wherever the tumble ended: face along the legs, keep the bones, fade to sitting
    dollBones(); const w = doll.x, hx = (w[0] + w[3]) / 2, hz = (w[2] + w[5]) / 2, fx = (w[33] + w[36]) / 2 - hx, fz = (w[35] + w[38]) / 2 - hz, y0 = A.yaw, y1 = hypot(fx, fz) > .12 ? atan2(fx, fz) : A.yaw, d = wrap(y0 - y1), c = cos(d), s = sin(d);
    const ox = hx - A.x, oz = hz - A.z; offX = ox; offZ = oz; const c1 = cos(y1), s1 = sin(y1), bx = ox * c1 - oz * s1, bz = ox * s1 + oz * c1; qaxis(Q0, 0, 0, 1, 0, d);
    for (let i = 0; i < 19; i++) { qmul(snapQ, i * 4, Q0, 0, WQ, i * 4); const x = WP[i * 3], z = WP[i * 3 + 2]; snapP[i * 3] = x * c + z * s - bx; snapP[i * 3 + 1] = WP[i * 3 + 1]; snapP[i * 3 + 2] = -x * s + z * c - bz; }
    A.x += ox; A.z += oz; A.yaw = y1; doll = null; fade = 1; fadeLen = .42; off.fill(0); offV.fill(0); swapOff = false; plantAll(); fw[0] = fw[1] = 1;
  }
  return A;
}
