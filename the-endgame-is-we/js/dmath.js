// The Endgame is We: sums that come out the same everywhere. Browsers are free to round Math.sin and friends their own
// way, and two worlds that differ in the last digit are soon two different worlds. These use nothing but + - * / and
// sqrt, which IEEE 754 pins down exactly. They stand in for the browser's only while the rules are running.
const PI = Math.PI, TAU = PI * 2, HALF = PI / 2, sqrt = Math.sqrt, floor = Math.floor;
function sin(x) {
  if (!(x > -1e9 && x < 1e9)) return NaN;
  x -= TAU * floor(x / TAU + 0.5);
  if (x > HALF) x = PI - x; else if (x < -HALF) x = -PI - x;
  const s = x * x;
  return x * (1 + s * (-1 / 6 + s * (1 / 120 + s * (-1 / 5040 + s * (1 / 362880 + s * (-1 / 39916800 + s * (1 / 6227020800 - s / 1307674368000)))))));
}
const cos = x => sin(x + HALF);
function atan(x) {
  if (x < 0) return -atan(-x);
  if (x > 1) return HALF - atan(1 / x);
  let k = 1;
  for (let i = 0; i < 3; i++) { x = x / (1 + sqrt(1 + x * x)); k *= 2; }
  const s = x * x;
  return k * x * (1 - s * (1 / 3 - s * (1 / 5 - s * (1 / 7 - s * (1 / 9 - s * (1 / 11 - s / 13))))));
}
function atan2(y, x) {
  if (x !== x || y !== y) return NaN;
  if (x > 0) return atan(y / x);
  if (x < 0) return y >= 0 ? atan(y / x) + PI : atan(y / x) - PI;
  return y > 0 ? HALF : y < 0 ? -HALF : 0;
}
const LN2 = 0.6931471805599453;
function exp(x) {
  if (x < -700) return 0; if (x > 700) return Infinity;
  const k = floor(x / LN2 + 0.5), r = x - k * LN2;
  let t = 1, s = 1; for (let i = 1; i < 16; i++) { t *= r / i; s += t; }
  let p = 1; const b = k < 0 ? 0.5 : 2; for (let i = k < 0 ? -k : k; i > 0; i--) p *= b;
  return s * p;
}
const hypot = (a, b = 0, c = 0) => sqrt(a * a + b * b + c * c);
const OURS = { sin, cos, atan, atan2, exp, hypot }, THEIRS = {};
for (const k in OURS) THEIRS[k] = Math[k];
let deep = 0;
// runs f with our sums in place of the browser's
export function exactly(f) {
  if (!deep++) for (const k in OURS) Math[k] = OURS[k];
  try { return f(); } finally { if (!--deep) for (const k in THEIRS) Math[k] = THEIRS[k]; }
}
export const TEST = OURS;
