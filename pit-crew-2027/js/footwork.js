import { clamp, ease, pi } from './stage.js';
import { mix } from './motion.js';

const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// A stride is defined by two successive contacts, not elapsed render time.
// Reversing a call retraces the same footprints. Only the free boot travels.
export function walk(from, to, progress, stride = 0.41, casual = false) {
  const [x, z, yaw] = from;
  const dx = to[0] - x,
    dz = to[1] - z;
  const angle = delta(to[2] - yaw);
  const count = Math.max(2, 1 + Math.ceil(Math.hypot(dx, dz) / stride + Math.abs(angle) / 0.84));
  const clock = clamp(progress) * count;
  const i = Math.min(count - 1, Math.floor(clock)),
    u = clock - i;
  const side = i % 2 ? 1 : -1;
  const weight = Math.sin(pi * u),
    phase = clamp((u - 0.09) / 0.82);
  const swing = 0.5 - 0.5 * Math.cos(pi * phase);
  const lift = Math.sin(pi * phase) ** 1.35 * (casual ? 0.042 : 0.068 + 0.048 * clamp(Math.hypot(dx, dz) / 0.7));
  const step = (j) => clamp(j / (count - 1));
  const footprint = (j, s) => {
    const q = step(j),
      a = yaw + angle * q;
    return [
      x + q * dx + 0.045 * Math.cos(a) + s * 0.147 * Math.sin(a),
      z + q * dz - 0.045 * Math.sin(a) + s * 0.147 * Math.cos(a),
      a,
    ];
  };
  const support = footprint(i, side);
  const a = footprint(i - 1, -side),
    b = footprint(i + 1, -side);
  const free = a.map((v, k) => mix(v, b[k], swing));
  // Transfer the pelvis over the loaded boot during single support.
  const q = mix((step(i - 1) + step(i)) / 2, (step(i + 1) + step(i)) / 2, u);
  const turn = yaw + angle * q,
    c = Math.cos(turn),
    s = Math.sin(turn);
  const shift = casual ? 0.55 : 0.78;
  const X = x + dx * q + weight * (support[0] - x - dx * q - 0.045 * c) * shift;
  const Z = z + dz * q + weight * (support[1] - z - dz * q + 0.045 * s) * shift;
  const feet = {};
  for (const sign of [-1, 1]) {
    const [fx, fz, fa] = sign === side ? support : free;
    feet[sign] = {
      x: (fx - X) * c - (fz - Z) * s,
      z: (fx - X) * s + (fz - Z) * c,
      y: 0.106 + (sign === side ? 0 : lift),
      yaw: fa - turn,
      pitch: sign === side ? 0 : -0.28 * Math.sin(2 * pi * phase) * Math.sin(pi * phase),
    };
  }
  return {
    x: X,
    z: Z,
    yaw: turn,
    feet,
    swing: (feet[1].x - feet[-1].x) * 1.55,
    bob: 0.016 * Math.sin(2 * pi * u) * weight - 0.008 * weight,
  };
}

const hash = (n) => {
  const x = Math.sin(n * 71.64) * 13591.12;
  return x - Math.floor(x);
};
// Step around to face the path before moving. No sideways or reverse shuffle.
export function stroll(a, b, t, stride = 0.32, casual = false) {
  const yaw = Math.atan2(a[1] - b[1], b[0] - a[0]);
  const start = [a[0], a[1], yaw],
    end = [b[0], b[1], yaw];
  const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (distance < 0.09) return walk(a, b, t, stride, casual);
  const turn1 = 0.13 + Math.abs(delta(yaw - a[2])) * 0.19;
  const turn2 = 0.13 + Math.abs(delta(yaw - b[2])) * 0.19;
  const duration = 0.34 + distance / 0.95,
    elapsed = t * (turn1 + duration + turn2);
  if (elapsed < turn1) return walk(a, start, elapsed / turn1, stride, casual);
  if (elapsed < turn1 + duration) return walk(start, end, (elapsed - turn1) / duration, stride, casual);
  return walk(end, b, (elapsed - duration - turn1) / turn2, stride, casual);
}
export function wander(form, home, radius = 0.39, convert = (...a) => a) {
  const [x, z] = home,
    seed = (form.seed || 0) + x * 19.72 + z * 11.06;
  const time = form.idleTime || 0;
  const period = 13 + 10 * hash(seed),
    beat = time / period + hash(seed + 11);
  const i = Math.floor(beat);
  function mark(j) {
    const k = seed + j * 31.6;
    const entry = hash(k + 3) > 0.63;
    const target = entry ? 2.91 : 1.53 + 0.69 * (hash(k + 5) - 0.5);
    let best = -Infinity,
      goal;
    // Sample sightlines through both rows of helmets, preferring open gaps.
    for (let l = 0; l < 7; l++) {
      const a = hash(k + l * 3) * pi * 2,
        r = radius * Math.sqrt(hash(k + l + 7));
      const X = x + r * Math.cos(a),
        Z = z + r * Math.sin(a);
      let score = hash(k + 14 + l) * 0.4;
      for (const hx of [-4.85, -3.83, -2.35, -1.14, 0.07, 1.08, 2.16, 3.63, 4.85]) {
        for (const hz of [1.46, 3.19]) {
          if (Math.abs(hx - x) < 0.4 && Math.abs(hz - z) < 0.56) continue;
          const dx = hx - X,
            dz = hz - Z;
          const along = dx * Math.cos(target) - dz * Math.sin(target);
          const across = Math.abs(dx * Math.sin(target) + dz * Math.cos(target));
          if (along > 0 && along < 4) score -= Math.max(0, 0.51 - across) * 3;
          score -= Math.max(0, 0.83 - Math.hypot(dx, dz)) * 7;
        }
      }
      if (score > best) {
        best = score;
        goal = convert(X, Z, target);
      }
    }
    return goal;
  }
  // Let the crew settle between short walks. Fold arms only once both feet are down.
  const elapsed = (beat - i) * period;
  const travel = 4.6 + hash(seed + 19) * 1.4;
  const pose = stroll(mark(i), mark(i + 1), clamp(elapsed / travel), 0.235, true);
  pose.fold = ease((elapsed - travel) / 0.94) * ease((period - elapsed) / 0.94);
  // Look up pit road when an arrival is imminent, leaving the boots planted.
  const target = convert(x, z, 2.95)[2];
  pose.look = (form.expect || 0) * Math.max(-1.12, Math.min(1.12, delta(target - pose.yaw)));
  return pose;
}
