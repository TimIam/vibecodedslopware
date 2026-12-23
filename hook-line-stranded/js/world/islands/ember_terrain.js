// Ember Atoll: the shape of the land. Volcano with a breached crater, lava channels, black beaches and a causeway of
// basalt columns that steps down from a cliff into the sea. Everything here is pure functions of x,z plus meshes.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, noise2, fbm, TAU } from '../../core/util.js';

export const CONE = { x: -8, z: -26, h: 41, r: 50, rim: 6.6, lake: 0 };
const ridged = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += (1 - Math.abs(noise2(x, y) * 2 - 1)) * a; n += a; a *= 0.5; x = x * 2.1 + 3.1; y = y * 2.1 + 7.7; } return s / n; };

export function shoreR(a) {
  const front = 1 - Math.exp(-((a / 0.42) ** 2));
  return 48.5 - 6.5 * Math.cos(a) + (noise2(Math.cos(a) * 2.6 + 40, Math.sin(a) * 2.6 + 40) - 0.5) * 11 * front + (noise2(Math.cos(a) * 8 + 9, Math.sin(a) * 8 + 9) - 0.5) * 3.4 * front;
}

// ground without lava channels
function baseHeight(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z), d = shoreR(a) - r;
  let h;
  if (d > 0) h = 1.95 * (1 - Math.exp(-d / 9)) + smooth(12, 34, d) * 0.5;
  else h = -14 * (1 - Math.exp(d * 0.0165)) - smooth(0, 3, -d) * 0.12;
  const inland = smooth(0, 10, d);
  h += (fbm(x * 0.07 + 5, z * 0.07 + 5, 4) - 0.5) * (d > 0 ? 0.3 + inland * 1.1 : 0.3 + Math.min(2.2, -d * 0.1));
  h += (noise2(x * 0.55, z * 0.55) - 0.5) * 0.1;
  // wind and swash ripples in the sand
  if (d > -14 && d < 18) h += Math.sin(d * 5.2 + noise2(x * 0.3, z * 0.3) * 9) * 0.014;
  const dx = x - CONE.x, dz = z - CONE.z, rv = Math.hypot(dx, dz);
  if (rv < CONE.r) {
    const av = Math.atan2(dx, dz), t = rv / CONE.r, land = smooth(-3.5, 2.5, d);
    const ca = Math.cos(av), sa = Math.sin(av);
    let v = CONE.h * Math.pow(1 - t, 1.5);
    const mid = smooth(0.14, 0.4, t) * (1 - smooth(0.72, 1, t));
    // barrancos: gullies that run down the cone and widen
    const g = ridged(ca * 3.4 + 20 + rv * 0.012, sa * 3.4 + 20, 3);
    v *= 1 + (g - 0.62) * 0.62 * mid;
    v += (ridged(x * 0.11 + 3, z * 0.11 + 9, 4) - 0.55) * 4.2 * mid;
    v += (fbm(x * 0.5, z * 0.5, 3) - 0.5) * 0.8 * smooth(0, 0.3, 1 - t);
    // the crater
    const rimH = CONE.h * Math.pow(1 - CONE.rim / CONE.r, 1.5) + (noise2(ca * 2 + 3, sa * 2 + 3) - 0.5) * 5 + (noise2(ca * 7 + 3, sa * 7 + 3) - 0.5) * 1.6;
    if (rv < CONE.rim + 2.5) {
      const inside = rimH - 9 * (1 - smooth(1.5, CONE.rim, rv));
      v = lerp(inside, Math.min(v, rimH), smooth(CONE.rim - 0.4, CONE.rim + 2.5, rv));
    }
    h += v * land;
  }
  return h;
}

// Lava flows: control points downhill, widths; sampled finely with a height that never climbs.
const FLOWS = [
  { w0: 1.3, w1: 3.4, pts: [[-9.5, -25.5], [-14.5, -22.5], [-20, -17.5], [-25.5, -12.5], [-29, -4.5], [-34.5, 3], [-38.5, 10], [-45, 15.5], [-51, 19]], heat: [1, 0.72] },
  { w0: 0.9, w1: 2.1, pts: [[-1.5, -14], [1.4, -9.5], [0.4, -5], [4, -0.8], [5.4, 3.6], [4.4, 7.6], [5.6, 11], [4.6, 14]], heat: [0.95, 0.42] },
  { w0: 1.2, w1: 2.6, pts: [[-4.5, -26.5], [1.5, -27], [9, -30.5], [16, -31], [24, -36.5], [31, -40], [38, -46], [43, -52]], heat: [1, 0.6] },
];
export const flows = FLOWS.map((f, fi) => {
  const c = new THREE.CatmullRomCurve3(f.pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const len = c.getLength(), n = Math.ceil(len / 0.7), s = [];
  let y = 1e9;
  for (let i = 0; i <= n; i++) {
    const p = c.getPointAt(i / n), t = i / n, tan = c.getTangentAt(t);
    let sum = 0; for (let k = -2; k <= 2; k++) sum += baseHeight(p.x - tan.z * k * 0.6, p.z + tan.x * k * 0.6);
    y = Math.min(y - 0.012, sum / 5);
    s.push({ x: p.x, z: p.z, y, s: t * len, t, tx: tan.x, tz: tan.z, w: lerp(f.w0, f.w1, Math.pow(t, 0.7)) * (0.82 + noise2(t * 14, fi * 7) * 0.4) * (fi === 1 ? (1 + smooth(0.72, 0.92, t) * 0.5) * Math.max(0.12, Math.sqrt(clamp((1 - t) / 0.09))) : 1), heat: lerp(f.heat[0], f.heat[1], t) });
  }
  // smooth the long profile so the ribbon does not stair-step
  for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) s[i].y = Math.min(s[i - 1].y - 0.01, (s[i - 1].y + s[i].y * 2 + s[i + 1].y) / 4);
  return { samples: s, len, box: s.reduce((b, p) => [Math.min(b[0], p.x), Math.min(b[1], p.z), Math.max(b[2], p.x), Math.max(b[3], p.z)], [1e9, 1e9, -1e9, -1e9]) };
});
const near = { d: 1e9, y: 0, w: 1, heat: 0 };
export function nearestFlow(x, z, reach = 7) {
  near.d = 1e9;
  for (const f of flows) {
    const b = f.box; if (x < b[0] - reach || x > b[2] + reach || z < b[1] - reach || z > b[3] + reach) continue;
    for (const p of f.samples) { const d = Math.hypot(x - p.x, z - p.z) - p.w; if (d < near.d) { near.d = d; near.y = p.y; near.w = p.w; near.heat = p.heat; } }
  }
  return near;
}

// Steam vents: little sulphur mounds.
export const VENTS = [{ x: -15.5, z: 9.5, s: 1.1 }, { x: 14.5, z: 7, s: 1 }, { x: -24, z: 19, s: 0.8 }, { x: 8, z: -9, s: 1.2 }, { x: -20, z: -34, s: 1.1 }];

export function groundHeight(x, z) {
  let h = baseHeight(x, z);
  const n = nearestFlow(x, z, 5);
  if (n.d < 4) {
    const k = 1 - smooth(0, 3.2, n.d);
    h = lerp(h, n.y - 0.35 * (1 - smooth(-0.8, 0.3, n.d)), k);
    h += Math.exp(-(((n.d - 0.9) / 0.65) ** 2)) * (0.42 + noise2(x * 1.3, z * 1.3) * 0.45) * smooth(-2.5, 0.6, h);
  }
  for (const v of VENTS) { const q = (x - v.x) ** 2 + (z - v.z) ** 2; if (q < 16) { const r = Math.sqrt(q) / v.s; h += v.s * (0.75 * Math.exp(-r * r * 0.9) - 0.55 * Math.exp(-r * r * 9)); } }
  // a level, trodden place for the charter shack
  const k = 1 - smooth(4.6, 7.4, Math.hypot(x - 13.4, z - 25));
  if (k > 0) h = lerp(h, 1.75, k);
  return h;
}

// --- the ground mesh ------------------------------------------------------------------------------------------------
export function buildTerrain(ctx) {
  const axis = []; for (let v = -64; v <= 64.01; v += 0.66) axis.push(v);
  let step = 0.7, e = 64; const out = []; while (e < 640) { e += step; step *= 1.14; out.push(e); }
  const xs = [...out.map(v => -v).reverse(), ...axis, ...out], n = xs.length, N = n * n;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), splat = new Float32Array(N * 4), uv = new Float32Array(N * 2), H = new Float32Array(N), seam = new Float32Array(N);
  for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) { const x = xs[i], z = xs[j]; H[q] = groundHeight(x, z); pos.set([x, H[q], z], q * 3); uv.set([x, z], q * 2); }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  for (let j = 0, k = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if ((i + j) & 1) { idx.set([a, c, b, b, c, d], k); } else idx.set([a, c, d, a, d, b], k); k += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const nrm = g.attributes.normal.array;
  for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q++) {
    const x = xs[i], z = xs[j], h = H[q], ny = nrm[q * 3 + 1], slope = 1 - ny;
    const rv = Math.hypot(x - CONE.x, z - CONE.z), up = smooth(30, 10, rv), n1 = fbm(x * 0.13 + 30, z * 0.13 + 8, 4), n2 = noise2(x * 0.7, z * 0.7);
    // hollows are darker, crests lighter
    let ao = 1;
    if (i > 5 && j > 5 && i < n - 6 && j < n - 6) { const avg = (H[q - 4] + H[q + 4] + H[q - 4 * n] + H[q + 4 * n]) / 4, avg2 = (H[q - 2] + H[q + 2] + H[q - 2 * n] + H[q + 2 * n]) / 4; ao = clamp(1 - (avg - h) * 0.34 - (avg2 - h) * 0.45, 0.45, 1.25); }
    const f = nearestFlow(x, z, 7), fd = f.d;
    // splat: sand, bare rock, green, cinder
    let rock = smooth(0.13, 0.3, slope + (n1 - 0.5) * 0.12) + smooth(2.6, 0.4, fd) * 1.4;
    let green = smooth(1.55, 2.3, h + (n1 - 0.5) * 1.6) * smooth(0.46, 0.2, slope) * smooth(21, 11, h + (n1 - 0.5) * 14) * smooth(2.2, 5, fd) * smooth(0.4, 0.62, n1 + (n2 - 0.5) * 0.22);
    let cinder = smooth(0.25, 0.9, up) * (0.55 + n1 * 0.7) + smooth(0.5, 0.62, n2 * 0.4 + n1 * 0.6) * 0.35 * smooth(2, 3, h);
    // trodden path from the spawn to the pier and the shack
    const path = Math.max(smooth(2.3, 0.4, Math.abs(x + Math.sin(z * 0.3) * 0.5) + (n1 - 0.5) * 3 + (n2 - 0.5) * 0.7) * smooth(10, 14, z) * smooth(38, 34, z), smooth(6.6, 4.2, Math.hypot(x - 11.2, z - 26) + (n1 - 0.5) * 4 + (n2 - 0.5)));
    green *= 1 - path; if (h < 1.2) rock *= 0.35 + smooth(0.3, 0.5, n1) * 0.65;
    for (const v of VENTS) { const d = Math.hypot(x - v.x, z - v.z) / v.s; green *= smooth(1.6, 3.2, d); cinder += smooth(2.4, 0.8, d); }
    let sand = Math.max(0.02, 1 - rock - green - cinder); const s = sand + rock + green + cinder;
    splat.set([sand / s, rock / s, green / s, cinder / s], q * 4);
    // paint
    let r = ao, gg = ao, b = ao; const tone = 0.86 + n1 * 0.3; r *= tone; gg *= tone; b *= tone;
    const rust = smooth(0.35, 0.95, up) * smooth(0.36, 0.62, fbm(x * 0.2, z * 0.2 + h * 0.12, 3)) * smooth(-0.5, 2.5, fd);
    r *= lerp(1, 1.75, rust); gg *= lerp(1, 0.96, rust); b *= lerp(1, 0.8, rust);
    const char = smooth(2.2, 0, fd) * 0.55; r *= 1 - char * 0.8; gg *= 1 - char; b *= 1 - char;
    for (const v of VENTS) { const d = Math.hypot(x - v.x, z - v.z) / v.s + (n2 - 0.5) * 0.8, k = smooth(2.1, 0.5, d); r *= lerp(1, 4.6, k); gg *= lerp(1, 4.1, k); b *= lerp(1, 1.3, k); }
    const beach = smooth(-0.1, 0.9, h) * smooth(2, 1, h); if (path > 0) { const k = path * 0.25; r *= 1 + k; gg *= 1 + k * 0.9; b *= 1 + k * 0.75; }
    // olivine and shell glints gather in bands along the beach
    const band = beach * smooth(0.55, 0.75, noise2(x * 0.18, h * 7)) * 0.5; r *= 1 + band * 0.7; gg *= 1 + band * 0.85; b *= 1 + band * 0.5;
    col.set([r, gg, b], q * 3);
    // where the mountain glows through its skin
    seam[q] = Math.max(smooth(2.6, 0.1, fd) * f.heat * 0.9 * smooth(-1.1, 0.4, fd), smooth(8.6, 5.2, rv) * 0.95 * smooth(1.5, 4, rv), smooth(0.66, 0.8, ridged(x * 0.075 + 14, z * 0.075 + 2, 3)) * smooth(0.12, 0.6, up) * 0.62 * smooth(3, 6, h));
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  const mat = ctx.surfaces.terrain({ layers: ['black_sand', 'basalt', 'moss', 'rock'], tints: [0xffffff, 0xffffff, 0xe0d6a4, 0x7d5748], scale: [1, 1, 0.62, 1], vertexColors: true });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'ember-ground';
  // triangles that glow, as their own small skin
  const si = []; for (let k = 0; k < idx.length; k += 3) if (seam[idx[k]] > 0.02 || seam[idx[k + 1]] > 0.02 || seam[idx[k + 2]] > 0.02) si.push(idx[k], idx[k + 1], idx[k + 2]);
  const map = new Map(), sp = [], ss = [], sc = [], sidx = si.map(v => { let m = map.get(v); if (m === undefined) { m = sp.length / 3; map.set(v, m); sp.push(pos[v * 3] + nrm[v * 3] * 0.03, pos[v * 3 + 1] + nrm[v * 3 + 1] * 0.03, pos[v * 3 + 2] + nrm[v * 3 + 2] * 0.03); ss.push(seam[v]); const dx = pos[v * 3] - CONE.x, dz = pos[v * 3 + 2] - CONE.z; sc.push(Math.atan2(dx, dz) * 13, pos[v * 3 + 1] * 1.05 + Math.hypot(dx, dz) * 0.35); } return m; });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('seam', new THREE.Float32BufferAttribute(ss, 1)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(sc, 2)); sg.setIndex(sidx);
  return { mesh, seamGeometry: sg };
}

// far neighbours of the atoll, drawn once, hazed by the fog
export function buildHorizon(ctx) {
  const list = [{ a: 0.42, d: 760, r: 150, h: 92, s: 3 }, { a: -0.52, d: 1050, r: 230, h: 150, s: 8, crater: 1 }, { a: -0.95, d: 640, r: 90, h: 34, s: 12 }, { a: 1.25, d: 900, r: 170, h: 70, s: 17 }, { a: 2.5, d: 820, r: 190, h: 110, s: 21 }, { a: -2.3, d: 980, r: 210, h: 84, s: 27 }, { a: 0.18, d: 1500, r: 170, h: 60, s: 31 }];
  const pos = [], col = [], idx = []; const N = 44;
  for (const L of list) {
    const cx = Math.sin(L.a) * L.d, cz = Math.cos(L.a) * L.d, base = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = (i / N * 2 - 1), v = (j / N * 2 - 1), rr = Math.hypot(u * (0.8 + noise2(L.s, 1) * 0.5), v), q = ridged(u * 2.2 + L.s, v * 2.2 + L.s, 5);
      let h = L.h * (Math.pow(clamp(1 - rr), 1.35) * (0.45 + q * 0.85)) - 6; if (L.crater && rr < 0.09) h -= (0.09 - rr) * L.h * 2.4;
      pos.push(cx + u * L.r, h, cz + v * L.r); const g = smooth(0.62, 0.4, q) * smooth(L.h * 0.6, 5, h); const k = 0.035 + q * 0.03; col.push(lerp(k * 1.15, 0.045, g), lerp(k, 0.075, g), lerp(k * 0.95, 0.03, g));
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) > -3) idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.name = 'ember-horizon';
  const far = list[1]; return { mesh: m, smoke: { x: Math.sin(far.a) * far.d, y: 95, z: Math.cos(far.a) * far.d } };
}
