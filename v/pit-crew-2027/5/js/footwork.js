import { clamp, ease, pi } from './stage.js';
import { mix } from './motion.js';

const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// A stride is defined by two successive contacts, not elapsed render time.
// Reversing a call retraces the same footprints. Only the free boot travels.
export function walk(from, to, progress) {
  const [x, z, yaw] = from;
  const dx = to[0] - x,
    dz = to[1] - z;
  const angle = delta(to[2] - yaw);
  const count = Math.max(2, 1 + Math.ceil(Math.hypot(dx, dz) / 0.41 + Math.abs(angle) / 0.84));
  const clock = clamp(progress) * count;
  const i = Math.min(count - 1, Math.floor(clock)),
    u = clock - i;
  const side = i % 2 ? 1 : -1;
  const weight = Math.sin(pi * u),
    swing = ease((u - 0.13) / 0.74);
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
  const X = x + dx * q + weight * (support[0] - x - dx * q - 0.045 * c) * 0.78;
  const Z = z + dz * q + weight * (support[1] - z - dz * q + 0.045 * s) * 0.78;
  const feet = {};
  for (const sign of [-1, 1]) {
    const [fx, fz, fa] = sign === side ? support : free;
    feet[sign] = {
      x: (fx - X) * c - (fz - Z) * s,
      z: (fx - X) * s + (fz - Z) * c,
      y: 0.106 + (sign === side ? 0 : 0.118 * Math.sin(pi * swing)),
      yaw: fa - turn,
    };
  }
  return { x: X, z: Z, yaw: turn, feet, swing: (feet[1].x - feet[-1].x) * 1.55, bob: 0.024 * weight };
}

// Wait, take a few steps, turn back and wait again. Hold this clock on a call.
export function patrol(time, seed) {
  const t = (time + seed) % 13;
  return clamp((t - 1) / 1.65) - clamp((t - 6) / 1.65);
}
