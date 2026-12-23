// Bakes the mountains around Frostfang Fjord: shaped ridges, then rain erosion, saved as a small deflated height
// field (assets/frostfang/peaks.bin). Run: node tools/frostfang-bake.mjs   (about half a minute, deterministic)
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { noise2, fbm, rng, smooth, clamp, lerp } from '../js/core/util.js';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/frostfang');
const N = 800, S = 1900, cell = 2 * S / (N - 1), H = new Float32Array(N * N), flow = new Float32Array(N * N);
const ridged = (x, y, oct) => { let s = 0, a = 0.5, w = 1, n = 0; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise2(x, y) * 2 - 1); v *= v * w; w = clamp(v * 1.9); s += v * a; n += a; a *= 0.5; const X = x * 1.72 - y * 1.05 + 13.1; y = x * 1.05 + y * 1.72 + 7.7; x = X; } return s / n; };
// the fjord: straight past the island, then it opens toward the low morning sun (azimuth -42, see render/presets.js)
const AZ = -42 * Math.PI / 180, DX = Math.sin(AZ), DZ = Math.cos(AZ);
const seg = (x, z, ax, az, bx, bz) => { const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)); return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t); };
const PEAKS = [ // x, z, height, radius
  [430, 960, 520, 520], [-60, 1180, 430, 470], [150, 1560, 560, 620], [760, 700, 430, 460], [980, 330, 520, 560], [560, 300, 250, 330], [-420, 1640, 420, 480],
  [-760, 60, 420, 520], [-1250, 420, 470, 560], [-560, -520, 470, 520], [-980, -900, 620, 700], [120, -980, 600, 620], [-260, -1500, 660, 660], [640, -640, 500, 520],
  [1050, -300, 560, 600], [1450, 950, 620, 660], [1300, -1150, 660, 720], [-1600, -200, 600, 620], [900, 1500, 640, 640], [1650, 200, 620, 640],
];
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x0 = -S + i * cell, z0 = -S + j * cell;
  const wx = (fbm(x0 / 300 + 3, z0 / 300, 4) - 0.5) * 190, wz = (fbm(x0 / 300, z0 / 300 + 9, 4) - 0.5) * 190, x = x0 + wx, z = z0 + wz;
  const nx = x0 + wx * 0.45, nz = z0 + wz * 0.45, wob = (noise2(z0 / 130 + 4, x0 / 130) - 0.5) * 80;
  let d = Math.min(seg(nx, nz, 0, -190, 0, 90) - 215 - wob, seg(nx, nz, 0, 70, DX * 3200, DZ * 3200) - lerp(215, 260, smooth(200, 1500, Math.hypot(x0, z0))) - wob);
  if (Math.hypot(x0, z0) < 165) d = -80;
  let p = 0; for (const [px, pz, ph, pr] of PEAKS) { const t = clamp(1 - Math.hypot(x - px, z - pz) / pr); p = Math.max(p, ph * Math.pow(t, 1.45)) + 0.14 * ph * t * t; }
  const r = ridged(x / 520 + 5, z / 520 + 2, 6), rise = 1 - Math.exp(-Math.max(0, d) / 210);
  let h = rise * (60 + p * (0.62 + 0.5 * r) + 250 * r + 70 * (fbm(x / 90, z / 90, 4) - 0.5));
  h += Math.min(36, Math.max(0, d) * 0.55);                  // steep walls out of the water
  { // keep a gate open for the sun
    const rr = Math.hypot(x0, z0), da = Math.abs(Math.atan2(x0, z0) - AZ) * 57.3 + (noise2(x0 / 60, z0 / 60) - 0.5) * 5, top = rr * Math.tan((3 + Math.max(0, da - 9) * 1.15) / 57.3);
    if (da < 40 && h > top) h = top + (h - top) * 0.12;
  }
  H[j * N + i] = d <= 0 ? Math.max(-30, d * 0.5) : h;
}
{ // the Frostfang: one leaning horn that you recognise from anywhere
  const fx = 400, fz = 930;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -S + i * cell, z = -S + j * cell, dx = x - fx, dz = z - fz, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz);
    const R = 250 * (1 + 0.24 * Math.cos(3 * a + 0.6) + 0.1 * Math.cos(5 * a + 2)) * (0.86 + 0.28 * noise2(x / 45, z / 45)), t = clamp(1 - r / R);
    if (t > 0) H[j * N + i] += (300 * Math.pow(t, 1.7) + 90 * t * (1 - t) + 130 * (ridged(x / 150 + 3, z / 150 + 1, 5) - 0.45) * Math.min(1, t * 3.5) * (1 - t * 0.75));
  }
}
const SC = 420, R = rng(77);
for (let k = 0; k < H.length; k++) H[k] /= SC;
function at(px, py) { const x = px | 0, y = py | 0, u = px - x, v = py - y, o = y * N + x, a = H[o], b = H[o + 1], c = H[o + N], d = H[o + N + 1]; return [a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, (b - a) * (1 - v) + (d - c) * v, (c - a) * (1 - u) + (d - b) * u]; }
const brush = []; { let s = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const w = Math.max(0, 2.4 - Math.hypot(x, y)); if (w) { brush.push([x, y, w]); s += w; } } for (const b of brush) b[2] /= s; }
for (let n = 0; n < 420000; n++) {
  let x = 3 + R() * (N - 7), y = 3 + R() * (N - 7), dx = 0, dy = 0, sp = 1, water = 1, sed = 0;
  if (H[(y | 0) * N + (x | 0)] < 0.01) continue;
  for (let l = 0; l < 48; l++) {
    const xi = x | 0, yi = y | 0, u = x - xi, v = y - yi, o = yi * N + xi, [h, gx, gy] = at(x, y);
    dx = dx * 0.06 - gx * 0.94; dy = dy * 0.06 - gy * 0.94; const len = Math.hypot(dx, dy); if (len < 1e-9) break; dx /= len; dy /= len;
    x += dx; y += dy; if (x < 3 || y < 3 || x > N - 4 || y > N - 4) break;
    const dh = at(x, y)[0] - h, cap = Math.max(-dh, 0.0008) * sp * water * 1.5; flow[o] += water;
    if (sed > cap || dh > 0) { const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.12; sed -= dep; H[o] += dep * (1 - u) * (1 - v); H[o + 1] += dep * u * (1 - v); H[o + N] += dep * (1 - u) * v; H[o + N + 1] += dep * u * v; }
    else { const er = Math.min((cap - sed) * 0.2, -dh * 0.7, 0.004); if (H[o] < -0.02) break; for (const [bx, by, w] of brush) H[(yi + by) * N + xi + bx] -= er * w; sed += er; }
    sp = Math.sqrt(Math.max(0, sp * sp - dh * 25)); water *= 0.982; if (h < 0) break;
  }
}
{ // scree: anything steeper than rock can stand slides, which also removes erosion pits
  const M = 2.3 * cell / SC;
  for (let it = 0; it < 14; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = j * N + i; let m = o; for (const q of [o - 1, o + 1, o - N, o + N]) if (H[q] < H[m]) m = q; const e = H[o] - H[m] - M; if (e > 0) { H[o] -= e * 0.4; H[m] += e * 0.4; } }
}
let lo = 1e9, hi = -1e9; for (let k = 0; k < H.length; k++) { H[k] *= SC; if (H[k] > 0) H[k] *= 0.64; lo = Math.min(lo, H[k]); hi = Math.max(hi, H[k]); }
const Q = 0.05, out = new Uint8Array(N * N * 3); // height: delta along the row, low and high bytes apart; then flow
for (let j = 0; j < N; j++) { let prev = 0; for (let i = 0; i < N; i++) { const o = j * N + i, q = Math.round((Math.max(-30, H[o]) + 40) / Q), d = (q - prev) & 65535; prev = q; const zz = ((d << 1) ^ (d & 32768 ? 65535 : 0)) & 65535; out[o] = zz & 255; out[o + N * N] = zz >> 8; out[o + 2 * N * N] = Math.min(255, Math.round(Math.log2(1 + flow[o]) * 24)) & 0xf8; } }
const z = zlib.deflateSync(out, { level: 9 }); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'peaks.bin'), z);
console.log({ lo, hi, kb: z.length >> 10 });

if (process.argv[2]) { // hillshade preview png
  const row = N + 1, raw = Buffer.alloc(row * N); const L = [0.6, 0.55, 0.58];
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = j * N + i; if (H[o] <= 0) { raw[j * row + 1 + i] = 20; continue; } const a = (H[o - 1] - H[o + 1]) / (2 * cell), b = (H[o - N] - H[o + N]) / (2 * cell), n = Math.hypot(a, b, 1); raw[j * row + 1 + i] = 40 + 210 * Math.max(0, (a * L[0] + b * L[1] + L[2]) / n); }
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(N, 0); ih.writeUInt32BE(N, 4); ih[8] = 8;
  fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
