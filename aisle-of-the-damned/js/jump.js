// The jump: when it may start, how high the body is, and what the body does on the way (all races, all classes).
//
// It is for the eye only. The fight, the walls, the water and the ground's dangers are flat (x, z) and never ask about
// it: a hero in the air stands where his feet were going to be, is hit by what would hit him and stops at the same wall.
// Everything here is a function of t, the seconds since the key: the pose, the height and the camera cannot drift apart,
// and a picture can be taken of any moment (tools/jump-shots.mjs).
//
//   0 ........ COIL ............................... DOWN ........... END
//   knees give, | rise, knees up, legs reach down  | knees take it, he stands (or runs on)
//   arms back   |                                  |
//
// game.js owns the hero's Hop (G.hop, G.jump), main.js hands { n, t, high } to the models as userData.hop, chars.js
// poses them. No imports: the tests run this file as it is.

export const JUMP = { high: 1, coil: 0.08, air: 0.62, land: 0.34, again: 0.07, buffer: 0.15 };
export const DOWN = JUMP.coil + JUMP.air, END = DOWN + JUMP.land;
const V0 = 4 * JUMP.high / JUMP.air;                             // m/s off the ground, and down onto it
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Metres the feet are off the ground, t seconds after the key. A thrown stone: no hanging at the top. */
export const height = (t, high = 1) => { const u = (t - JUMP.coil) / JUMP.air; return u > 0 && u < 1 ? 4 * JUMP.high * high * u * (1 - u) : 0; };
/** Metres a second, + up. */
export const rising = (t, high = 1) => { const u = (t - JUMP.coil) / JUMP.air; return u > 0 && u < 1 ? V0 * high * (1 - 2 * u) : 0; };
export const inAir = t => t > JUMP.coil && t < DOWN;

/** One character's jump. n counts the jumps, 1..999 (the others see it change), t: seconds since the key, live: still in one. */
export class Hop {
  constructor(n = 0) { this.n = n; this.t = 0; this.live = false; this.wait = false; this.high = 1; }
  get y() { return this.live ? height(this.t, this.high) : 0; }
  get air() { return this.live && inAir(this.t); }
  /** The key went down. True if he jumps now; just before (or as) he lands the wish is kept for when he has. */
  press() {
    if (!this.live || this.t >= DOWN + JUMP.again) { this.start(); return true; }
    if (this.t >= DOWN - JUMP.buffer) this.wait = true;
    return false;
  }
  start() { this.n = this.n % 999 + 1; this.t = 0; this.live = true; this.wait = false; }
  /** ok(): may he still jump? (asked only for a kept wish). True on the step a kept wish becomes a jump. */
  step(dt, ok = () => true) {
    if (!this.live) return false;
    this.t += dt;
    if (this.wait && this.t >= DOWN + JUMP.again) { this.wait = false; if (ok()) { this.start(); return true; } }
    if (this.t >= END) { this.live = false; this.t = 0; }
    return false;
  }
  stop() { this.live = this.wait = false; this.t = 0; }
}

/** How far the bent knees let the hips down, in metres on a hero of the usual size. run 0..1, from: how deep he still was from the last landing. */
export function sink(t, run = 0, from = 0, high = 1) {
  if (t < JUMP.coil) { const x = t / JUMP.coil; return (0.1 - 0.05 * run) * Math.sin(Math.PI * Math.pow(x, 0.85)) + from * (1 - ss(0, 1, x)); }
  const ready = 0.022;                                            // he lands on knees already a little bent
  if (t < DOWN) return ready * ss(DOWN - 0.12, DOWN, t);
  // the knees go on at the speed he came down with, and stop it
  const s = t - DOWN, k = 0.058 - 0.02 * run;
  return (ready + V0 * Math.sqrt(high) * s * Math.exp(-s / k)) * (1 - ss(JUMP.land * 0.5, JUMP.land, s));
}

// a smooth line through [x, v] pairs
function line(x, K) {
  const n = K.length; if (x <= K[0][0]) return K[0][1]; if (x >= K[n - 1][0]) return K[n - 1][1];
  let i = 0; while (x > K[i + 1][0]) i++;
  const slope = j => (j <= 0 || j >= n - 1 ? 0 : (K[j + 1][1] - K[j - 1][1]) / (K[j + 1][0] - K[j - 1][0]));
  const [x0, a] = K[i], [x1, b] = K[i + 1], h = x1 - x0, s = (x - x0) / h, s2 = s * s, s3 = s2 * s;
  return a * (2 * s3 - 3 * s2 + 1) + slope(i) * h * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + slope(i + 1) * h * (s3 - s2);
}
// Legs in the air, over u = 0 (off the ground) .. 1 (on it): [forward, knee, toes down] in degrees, for the one that leads and the other.
const LEGS = {
  stand: {
    lead: [[[0, -4], [0.2, 34], [0.45, 74], [0.72, 42], [1, 14]], [[0, 6], [0.2, 56], [0.45, 108], [0.72, 48], [1, 26]], [[0, 34], [0.45, 16], [0.8, 4], [1, -12]]],
    rear: [[[0, -6], [0.2, 14], [0.45, 48], [0.72, 27], [1, 12]], [[0, 4], [0.2, 48], [0.45, 100], [0.72, 40], [1, 24]], [[0, 38], [0.45, 26], [0.8, 8], [1, -12]]],
  },
  run: {      // a leap: off the back foot, the front knee drives up, and the front foot comes down first
    lead: [[[0, 44], [0.35, 74], [0.7, 58], [1, 44]], [[0, 60], [0.35, 62], [0.7, 22], [1, 8]], [[0, 8], [0.4, 4], [1, -10]]],
    rear: [[[0, -30], [0.35, -34], [0.7, -24], [1, -30]], [[0, 8], [0.35, 48], [0.7, 66], [1, 24]], [[0, 34], [0.4, 30], [1, 16]]],
  },
};
// Arms over seconds: [forward, out, elbow] added to how the arm hangs or holds
const C = JUMP.coil, A = JUMP.air, at = u => C + A * u;
const ARMS = {
  stand: [[[0, 0], [C * 0.6, -38], [at(0.14), 44], [at(0.45), 26], [at(0.8), 2], [DOWN + 0.05, -16], [END, 0]],
    [[0, 0], [C * 0.6, 6], [at(0.14), 12], [at(0.5), 34], [at(0.85), 36], [DOWN + 0.07, 16], [END, 0]],
    [[0, 0], [C * 0.6, 14], [at(0.14), 30], [at(0.5), 26], [at(0.85), 22], [DOWN + 0.07, 34], [END, 0]]],
  // (the arm across from the leading leg goes forward with it, the other back)
  runFwd: [[[0, 0], [C * 0.6, -16], [at(0.25), 34], [at(0.6), 26], [DOWN + 0.05, 4], [END, 0]], [[0, 0], [at(0.4), 16], [at(0.85), 20], [END, 0]], [[0, 0], [at(0.25), 16], [at(0.8), 10], [DOWN + 0.06, 16], [END, 0]]],
  runBack: [[[0, 0], [C * 0.6, -10], [at(0.25), -26], [at(0.6), -14], [DOWN + 0.05, -8], [END, 0]], [[0, 0], [at(0.4), 26], [at(0.85), 28], [END, 0]], [[0, 0], [at(0.25), 6], [at(0.8), 10], [DOWN + 0.06, 16], [END, 0]]],
};
const mix = (a, b, w) => a + (b - a) * w;

/**
 * The pose at t for somebody who was standing (run 0) or running (run 1) when he jumped.
 *   legs: how much the legs are the jump's own (0 = the stance or the stride under it), lead / rear: [forward, knee, toes down]
 *   down: metres the bent knees let him down (added to the stance), toes: degrees he is up on his toes as he pushes off
 *   grip: 1 while the feet are on the ground, 0 while the hips fly and the feet follow them
 *   fwd / back: [forward, out, elbow] for the arm that goes with the leap and the other, lean: how far the back bends over
 */
export function pose(t, run = 0, from = 0, high = 1) {
  const u = clamp((t - C) / A), air = inAir(t), L = who => [0, 1, 2].map(i => mix(line(u, LEGS.stand[who][i]), line(u, LEGS.run[who][i]), run));
  const S = ARMS.stand.map(k => line(t, k)), arms = K => K.map((k, i) => mix(S[i], line(t, k), run));
  return {
    legs: air ? ss(0, 0.13, u) * (1 - ss(0.84, 1, u)) : 0, lead: L('lead'), rear: L('rear'),
    down: sink(t, run, from, high), toes: 24 * ss(0.5, 1.5, t / C) * (1 - ss(0.05, 0.25, u)),
    grip: air ? 1 - ss(0, 0.3, u) * (1 - ss(0.82, 1, u)) : 1,
    fwd: arms(ARMS.runFwd), back: arms(ARMS.runBack),
    lean: line(t, [[0, 0], [at(0.08), -7], [at(0.42), mix(11, 7, run)], [at(0.85), 5], [END, 0]]),
  };
}

/** Where the stride waits in the air: the next moment a front foot meets the ground (phase, radians), not too soon. */
export const nextContact = ph => { const k = Math.ceil((ph + 0.7 - Math.PI / 2) / Math.PI); return Math.PI / 2 + k * Math.PI; };
export const strideAt = (t, from, to) => from + (to - from) * Math.min(1, t / (C + 0.1));

/** How the eye moves in first person: with most of the body's rise, and a small dip as the knees give. Metres. */
export const eyeSway = (t, high = 1) => 0.72 * height(t, high) - 0.55 * sink(t, 0.4, 0, high);
