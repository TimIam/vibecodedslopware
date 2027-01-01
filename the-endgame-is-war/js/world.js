// The land. One description of it (heights, woods, fields, rivers, roads, buildings) is read by the campaign map, by
// army movement and by every battlefield, so a battle stands on the ground the map shows. No three.js here.
// Units: 1 map unit = MU battle units (a soldier is about 6.5 battle units tall). x runs east, y south.
import { hash2, rng, noise, fbm, clamp, lerp, step } from './rng.js';
export const W = 240, H = 160, RES = 4, MU = 160, RELIEF = 21;   // RELIEF: battle units per unit of map height
const RW = W * RES + 1, RH = H * RES + 1;

// id, name, kind, x, y, first owner (null = independent), what the land gives
export const PLACES = [
  ['kingsrest', 'Kingsrest', 'city', 113, 66, 'crown', 'iron'], ['millwrath', 'Millwrath', 'town', 95, 53, 'crown', 'grain'], ['ploughditch', 'Ploughditch', 'village', 126, 53, 'crown', 'grain'],
  ['hollowoak', 'Hollowoak', 'city', 45, 35, 'green', 'timber'], ['lowwood', 'Low Wood', 'town', 65, 22, 'green', 'timber'], ['fernhythe', 'Fernhythe', 'village', 33, 58, 'green', 'furs'],
  ['moorsedge', 'Moorsedge', 'city', 41, 120, 'fen', 'cattle'], ['udderby', 'Udderby', 'town', 62, 137, 'fen', 'cattle'], ['cudworth', 'Cudworth', 'village', 27, 99, 'fen', 'salt'],
  ['tallgate', 'Tallgate', 'city', 117, 133, 'guild', 'cloth'], ['ledgerport', 'Ledgerport', 'town', 145, 143, 'guild', 'wine'], ['tenpenny', 'Tenpenny', 'village', 97, 120, 'guild', 'stone'],
  ['barrowmere', 'Barrowmere', 'city', 205, 125, 'barrow', 'silver'], ['gravesend', 'Gravesend', 'town', 184, 140, 'barrow', 'stone'], ['coldhallow', 'Coldhallow', 'village', 216, 101, 'barrow', 'iron'],
  ['longsaddle', 'Longsaddle', 'city', 201, 43, 'riders', 'horses'], ['stirrup', 'Stirrup', 'town', 181, 27, 'riders', 'horses'], ['hoofprint', 'Hoofprint', 'village', 217, 65, 'riders', 'furs'],
  ['brackwater', 'Brackwater', 'town', 75, 91, null, 'salt'], ['stonebridge', 'Stonebridge', 'town', 147, 97, null, 'stone'], ['clearing', 'The Clearing', 'village', 84, 71, null, 'timber'],
  ['highpass', 'Highpass', 'village', 149, 41, null, 'silver'], ['saltwick', 'Saltwick', 'village', 73, 113, null, 'salt'], ['ashford', 'Ashford', 'town', 171, 112, null, 'iron'],
  ['cairnfold', 'Cairnfold', 'village', 174, 70, null, 'horses'], ['windle', 'Windle', 'village', 136, 118, null, 'wine'], ['northwatch', 'Northwatch', 'town', 117, 28, null, 'iron'], ['tollbar', 'Tollbar', 'village', 90, 33, null, 'furs'],
].map(([id, name, kind, x, y, owner, good]) => ({ id, name, kind, x, y, owner, good }));
const RIVERS = [
  { name: 'the Kingswater', w: 0.3, p: [[129, 12], [122, 30], [110, 44], [105, 58], [103, 74], [99, 88], [86, 101], [70, 105], [58, 116], [50, 130], [34, 136], [16, 132], [-2, 134]] },
  { name: 'the Tallow', w: 0.27, p: [[157, 62], [154, 78], [143, 90], [134, 104], [128, 118], [124, 133], [126, 148], [122, 162]] },
  { name: 'the Long Reach', w: 0.25, p: [[194, 4], [193, 24], [208, 40], [207, 58], [194, 74], [196, 92], [209, 108], [214, 124], [226, 136], [242, 139]] },
  { name: 'the Fern', w: 0.2, p: [[57, 2], [55, 20], [44, 46], [24, 50], [-2, 44]] },
];
const RIDGES = [   // [x, y] and height, a spine the noise hangs on
  [[70, 2, 7], [100, 8, 10], [132, 8, 12], [160, 10, 11], [190, 0, 8]], [[157, 12, 10], [161, 30, 9], [159, 48, 8], [163, 62, 9], [161, 80, 5]],
  [[78, 101, 3.5], [84, 112, 5], [84, 128, 6.5], [80, 146, 4]], [[176, 92, 4], [188, 98, 6.5], [200, 92, 5]], [[162, 124, 3.5], [165, 140, 5]], [[64, 48, 3], [70, 62, 4.5], [64, 76, 4]], [[224, 20, 5], [236, 40, 6], [234, 84, 4.5]],
];
const catmull = (P, n = 10) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } o.push(P[P.length - 1].slice(0, 2)); return o; };
// distance from a point to a polyline: [distance, segment, along 0..1]
export function toLine(L, x, y) { let b = 1e9, bi = 0, bt = 0; for (let i = 0; i < L.length - 1; i++) { const ax = L[i][0], ay = L[i][1], dx = L[i + 1][0] - ax, dy = L[i + 1][1] - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)), d = (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2; if (d < b) { b = d; bi = i; bt = t; } } return [Math.sqrt(b), bi, bt]; }

export const world = { height: null, forest: null, farm: null, wet: null, road: null, water: null, rivers: [], roads: [], bridges: [], places: PLACES, region: null, cost: null, near: {}, farmsteads: [], ready: false };
const at = (x, y) => y * RW + x;
function sampler(key) { return (x, y) => { const A = world[key], u = clamp(x * RES, 0, RW - 1.001), v = clamp(y * RES, 0, RH - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = at(i, j); return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + RW] * (1 - f) + A[k + RW + 1] * f) * g; }; }
export const heightAt = sampler('height'), forestAt = sampler('forest'), farmAt = sampler('farm'), wetAt = sampler('wet'), roadAt = sampler('road'), waterAt = sampler('water');
// smooth (Catmull–Rom) height, for battlefields, where one raster cell is 40 battle units
export function heightSmooth(x, y) {
  const A = world.height, u = clamp(x * RES, 1, RW - 3), v = clamp(y * RES, 1, RH - 3), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
  const c = (a, b, d, e, t) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))), r = [0, 0, 0, 0];
  for (let q = 0; q < 4; q++) { const k = at(i - 1, j - 1 + q); r[q] = c(A[k], A[k + 1], A[k + 2], A[k + 3], f); } return c(r[0], r[1], r[2], r[3], g);
}
// what kind of country it is: 'fen', 'steppe', 'ash', 'wood', 'vale' as weights
export function biome(x, y) {
  const n = (fbm(x / 22, y / 22, 3, 91) - 0.5) * 26;
  const fen = step(34, 14, Math.hypot((x - 40) * 0.8, (y - 122) * 1.15) + n), ash = step(38, 16, Math.hypot((x - 204) * 0.8, (y - 126) * 1.1) + n), steppe = step(46, 20, Math.hypot((x - 204) * 0.85, y - 44) + n);
  return { fen, ash, steppe };
}
// farmland is cut into strips: a turned, jittered grid. Returns the strip under a point.
export function parcel(x, y) {
  const gx = Math.floor(x / 7), gy = Math.floor(y / 7), a = hash2(gx, gy, 5) * 1.2 - 0.6, c = Math.cos(a), s = Math.sin(a), ox = x - (gx + 0.5) * 7, oy = y - (gy + 0.5) * 7, u = ox * c + oy * s, v = -ox * s + oy * c, sw = 1.25, sh = 0.72;
  const i = Math.floor(u / sw), j = Math.floor(v / sh), r = hash2(i + gx * 31, j + gy * 57, 9), fu = (u / sw - i), fv = (v / sh - j);
  const kind = r < 0.36 ? 'wheat' : r < 0.5 ? 'cabbage' : r < 0.68 ? 'plough' : r < 0.84 ? 'pasture' : 'fallow';
  return { kind, r, a, edge: Math.min(Math.min(fu, 1 - fu) * sw, Math.min(fv, 1 - fv) * sh), v: fv * sh, u: fu * sw, id: (i + gx * 31) * 73 + (j + gy * 57) };
}

export function buildWorld() {
  if (world.ready) return world;
  const N = RW * RH, h = world.height = new Float32Array(N), fo = world.forest = new Float32Array(N), fa = world.farm = new Float32Array(N), we = world.wet = new Float32Array(N), ro = world.road = new Float32Array(N), wa = world.water = new Float32Array(N);
  world.rivers = RIVERS.map(r => ({ ...r, p: catmull(r.p, 12).map(([x, y], i) => { const k = 1.9; return [x + (noise(i * 0.16, r.w * 90, 3) - 0.5) * k * 2, y + (noise(i * 0.16, r.w * 90, 4) - 0.5) * k * 2]; }) }));
  // ---- the lie of the land
  const ridges = RIDGES.map(p => p.map(q => q.slice()));
  for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
    const x = i / RES, y = j / RES, k = at(i, j);
    const coast = Math.min(x - 5 + (fbm(x / 14, y / 14, 4, 2) - 0.5) * 18, (H - 7 - y) + (fbm(x / 13, y / 13, 4, 3) - 0.5) * 16);
    let z = 1.1 + (fbm(x / 20, y / 20, 4, 11) - 0.35) * 3.0, m = 0;
    for (const R of ridges) { const [d, s, t] = toLine(R, x, y), hh = lerp(R[s][2], R[s + 1][2], t), wd = 4.5 + hh * 0.75, q = Math.max(0, 1 - d / wd); if (q > 0) m = Math.max(m, hh * q * q * (0.55 + 0.9 * (1 - Math.abs(fbm(x / 7, y / 7, 4, 21) * 2 - 1)))); }
    const b = biome(x, y); z = lerp(z, 0.5 + (z - 1.1) * 0.12, b.fen * 0.95); z = lerp(z, 1.2 + (z - 1.1) * 0.5, b.steppe * 0.7); z += m;
    z = lerp(-1.6, z, step(-4, 5, coast)); h[k] = z; we[k] = b.fen;
  }
  // towns stand on level ground
  for (const p of PLACES) { const R = p.kind === 'city' ? 3.4 : p.kind === 'town' ? 2.4 : 1.7; const z0 = Math.max(0.8, Math.min(heightAt(p.x, p.y), 3.2)); stamp(p.x, p.y, R * 2.2, (k, d) => { h[k] = lerp(h[k], z0, step(R * 2.2, R * 0.9, d)); }); p.z = z0; }
  // rivers cut their beds, and always run downhill enough to look it
  for (const r of world.rivers) { let z = heightAt(...r.p[0]); r.z = r.p.map(([x, y]) => z = Math.min(z, Math.max(0.05, heightAt(x, y) - 0.2)));
    const D = new Map(); along(r.p, 0.25, (x, y, s, t) => { const zz = lerp(r.z[s], r.z[Math.min(r.z.length - 1, s + 1)], t); stamp(x, y, 4.2, (k, d) => { const o = D.get(k); if (!o || d < o[0]) D.set(k, [d, zz]); }); });
    for (const [k, [d, zz]] of D) { const t = step(4.2, r.w * 0.9, d); h[k] = Math.min(h[k], lerp(h[k], zz, t * t * 0.96)); if (d < r.w) h[k] = Math.min(h[k], zz - 0.22 * (1 - (d / r.w) ** 2)); wa[k] = Math.max(wa[k], step(r.w * 1.25, r.w * 0.8, d)); } }
  for (let k = 0; k < N; k++) if (h[k] < 0) wa[k] = 1;
  // ---- woods and farmland
  for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
    const x = i / RES, y = j / RES, k = at(i, j); if (wa[k] > 0.5) continue; const b = biome(x, y);
    const green = step(40, 12, Math.hypot(x - 46, (y - 34) * 1.1)), edge = (Math.min(1, h[k] > 5.2 ? (7.5 - h[k]) / 2.3 : 1));
    let f = fbm(x / 11, y / 11, 4, 31) * 1.05 + green * 0.24 - b.steppe * 0.3 - b.ash * 0.13 - b.fen * 0.12 + step(2.2, 4.2, h[k]) * 0.13; f = step(0.55, 0.66, f) * clamp(edge);
    let fm = 0; for (const p of PLACES) { const d = Math.hypot(p.x - x, p.y - y), R = { city: 3.2, town: 2.1, village: 1.4 }[p.kind]; if (d > 16) continue; f *= step(R * 1.15, R * 2.1, d); fm = Math.max(fm, step(R * 3.6 + 2.6, R * 1.5, d + (noise(x / 3, y / 3, 41) - 0.5) * 5)); }
    const s = Math.abs(h[Math.min(N - 1, k + 1)] - h[k]) + Math.abs(h[Math.min(N - 1, k + RW)] - h[k]);
    fm *= (1 - f) * step(0.3, 0.14, s) * (1 - b.fen * 0.55) * (1 - b.ash * 0.4) * step(0.15, 0.5, h[k]); fo[k] = f; fa[k] = fm;
  }
  // ---- what it costs to march
  const C = world.cost = new Float32Array(W * H), steepAt = (x, y) => { const q = 0.5; return Math.hypot(heightAt(x + q, y) - heightAt(x - q, y), heightAt(x, y + q) - heightAt(x, y - q)); };
  const costs = () => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const cx = x + 0.5, cy = y + 0.5, z = heightAt(cx, cy), st = steepAt(cx, cy), w = Math.max(waterAt(cx, cy), waterAt(cx + 0.3, cy), waterAt(cx, cy + 0.3), waterAt(cx - 0.3, cy), waterAt(cx, cy - 0.3)), rd = roadAt(cx, cy); let c = 1 + forestAt(cx, cy) * 0.8 + wetAt(cx, cy) * 0.45 + st * 0.55; if (z > 6.2 || st > 3.4) c = 40; if (w > 0.5) c = z < -0.35 && !nearRiver(cx, cy) ? Infinity : 5; if (rd > 0.35) c = 0.55; C[y * W + x] = c; } };
  const nearRiver = (x, y) => world.rivers.some(r => toLine(r.p, x, y)[0] < 1);
  costs();
  // ---- roads: each place to its neighbours, by the easiest way, sharing what is already built
  const pairs = [], key = (a, b) => a < b ? a + b * 99 : b + a * 99, seen = new Set();
  PLACES.forEach((p, i) => PLACES.map((q, j) => [Math.hypot(p.x - q.x, p.y - q.y), j]).filter(q => q[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([d, j]) => { if (d < 48 && !seen.has(key(i, j))) { seen.add(key(i, j)); pairs.push([d, i, j]); } }));
  for (const [a, b] of [['highpass', 'stirrup'], ['cairnfold', 'longsaddle'], ['ashford', 'barrowmere'], ['brackwater', 'kingsrest'], ['stonebridge', 'kingsrest'], ['cairnfold', 'kingsrest'], ['tenpenny', 'udderby'], ['fernhythe', 'cudworth'], ['clearing', 'fernhythe'], ['hoofprint', 'coldhallow'], ['brackwater', 'cudworth']]) { const i = PLACES.findIndex(p => p.id === a), j = PLACES.findIndex(p => p.id === b); if (!seen.has(key(i, j))) { seen.add(key(i, j)); pairs.push([Math.hypot(PLACES[i].x - PLACES[j].x, PLACES[i].y - PLACES[j].y), i, j]); } }
  pairs.sort((a, b) => a[0] - b[0]);
  for (const [, i, j] of pairs) {
    const A = PLACES[i], B = PLACES[j], path = findPath(A.x, A.y, B.x, B.y); if (!path) continue;
    for (const [x, y] of path) { const k = Math.floor(y) * W + Math.floor(x); C[k] = Math.min(C[k], 0.42); }
    let P = path.map(p => p.slice()); P[0] = [A.x, A.y]; P[P.length - 1] = [B.x, B.y]; P = P.filter((_, q) => q % 3 === 0 || q === P.length - 1); if (Math.hypot(P.at(-1)[0] - P.at(-2)[0], P.at(-1)[1] - P.at(-2)[1]) < 1.5 && P.length > 2) P.splice(-2, 1);
    for (let it = 0; it < 2; it++) for (let q = 1; q < P.length - 1; q++) P[q] = [0, 1].map(e => P[q][e] * 0.5 + (P[q - 1][e] + P[q + 1][e]) * 0.25);
    const line = catmull(P, 6); let len = 0; for (let q = 1; q < line.length; q++) len += Math.hypot(line[q][0] - line[q - 1][0], line[q][1] - line[q - 1][1]);
    world.roads.push({ a: A.id, b: B.id, p: line, len }); (world.near[A.id] ||= []).push(B.id); (world.near[B.id] ||= []).push(A.id);
  }
  // roads smooth the ground under them, clear the trees, and bridge the rivers
  for (const r of world.roads) {
    const zs = r.p.map(([x, y]) => heightAt(x, y)); for (let it = 0; it < 14; it++) for (let q = 1; q < zs.length - 1; q++) zs[q] = zs[q] * 0.5 + (zs[q - 1] + zs[q + 1]) * 0.25;
    along(r.p, 0.25, (x, y, s, t) => { const z = lerp(zs[s], zs[Math.min(zs.length - 1, s + 1)], t); stamp(x, y, 1.9, (k, d) => { if (wa[k] < 0.3) h[k] = lerp(h[k], Math.max(0.25, z), step(1.9, 0.35, d) * 0.55); ro[k] = Math.max(ro[k], step(0.42, 0.12, d)); fo[k] *= step(0.12, 0.6, d); }); });
    for (const v of world.rivers) for (let q = 0; q < r.p.length - 1; q++) { const a = r.p[q], b = r.p[q + 1]; for (let e = 0; e < v.p.length - 1; e++) { const c = v.p[e], d = v.p[e + 1], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-9) continue; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t); if (!world.bridges.some(g => Math.hypot(g.x - x, g.y - y) < 0.8)) world.bridges.push({ x, y, a: Math.atan2(b[1] - a[1], b[0] - a[0]), z: v.z[e], w: v.w, river: v.name }); } }
  }
  costs();
  // ---- whose land is whose: every cell belongs to the town it is easiest to reach
  const reg = world.region = new Int8Array(W * H).fill(-1), D = new Float32Array(W * H).fill(Infinity), Q = new Heap(); PLACES.forEach((p, i) => { const k = Math.floor(p.y) * W + Math.floor(p.x); D[k] = 0; reg[k] = i; Q.push(0, k); });
  while (Q.n) { const [d, k] = Q.pop(); if (d > D[k]) continue; const x = k % W, y = (k / W) | 0; for (const [dx, dy, l] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (C[n] === Infinity) continue; const e = d + l * Math.min(6, Math.max(0.9, C[n])); if (e < D[n]) { D[n] = e; reg[n] = reg[k]; Q.push(e, n); } } }
  // ---- lone farms by the roads, between the towns
  const R = rng(77); for (const r of world.roads) for (let q = 8; q < r.p.length - 8; q += 5) { if (R() > 0.42) continue; const [x, y] = r.p[q], n = r.p[q + 1], a = Math.atan2(n[1] - y, n[0] - x), s = R() < 0.5 ? 1 : -1, o = 0.55 + R() * 0.8, fx = x - Math.sin(a) * s * o, fy = y + Math.cos(a) * s * o; if (forestAt(fx, fy) > 0.2 || waterAt(fx, fy) > 0.1 || heightAt(fx, fy) > 4 || PLACES.some(p => Math.hypot(p.x - fx, p.y - fy) < 6) || world.farmsteads.some(f => Math.hypot(f.x - fx, f.y - fy) < 3.2)) continue; world.farmsteads.push({ x: fx, y: fy, a: a + (s > 0 ? Math.PI : 0), seed: R.int(1, 1e6) }); stamp(fx, fy, 2.6, (k, d) => { fa[k] = Math.max(fa[k], step(2.6, 1.2, d) * (1 - fo[k])); fo[k] *= step(0.4, 1.4, d); }); }
  world.ready = true; return world;
  function stamp(x, y, r, f) { const x0 = Math.max(0, Math.ceil((x - r) * RES)), x1 = Math.min(RW - 1, Math.floor((x + r) * RES)), y0 = Math.max(0, Math.ceil((y - r) * RES)), y1 = Math.min(RH - 1, Math.floor((y + r) * RES)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i / RES - x, j / RES - y); if (d <= r) f(at(i, j), d); } }
  function along(L, st, f) { for (let i = 0; i < L.length - 1; i++) { const d = Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]), n = Math.max(1, Math.ceil(d / st)); for (let k = 0; k < n; k++) f(lerp(L[i][0], L[i + 1][0], k / n), lerp(L[i][1], L[i + 1][1], k / n), i, k / n); } }
}
// ------------------------------------------------------------------ finding the way
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
export class Heap { constructor() { this.k = []; this.v = []; } get n() { return this.k.length; } push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; } pop() { const K = this.k, V = this.v, r = [K[0], V[0]], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; } }
// blocked(cell) may close cells (enemy ground). Returns cells' centres with the cost so far in [2].
export function findPath(x0, y0, x1, y1, { blocked = null, max = 1e9, cost = world.cost } = {}) {
  const C = cost, s = Math.floor(y0) * W + Math.floor(x0), t = Math.floor(y1) * W + Math.floor(x1); if (s === t) return [[x0, y0, 0], [x1, y1, 0]];
  const G = new Map([[s, 0]]), P = new Map(), Q = new Heap(), tx = t % W, ty = (t / W) | 0, hx = k => Math.hypot(k % W - tx, ((k / W) | 0) - ty) * 0.42; Q.push(hx(s), s); const done = new Set();
  while (Q.n) { const [, k] = Q.pop(); if (done.has(k)) continue; done.add(k); if (k === t) { const o = []; let q = t; while (q !== undefined) { o.push([q % W + 0.5, ((q / W) | 0) + 0.5, G.get(q)]); q = P.get(q); } return o.reverse(); } const x = k % W, y = (k / W) | 0, g = G.get(k); for (const [dx, dy, l] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (C[n] === Infinity || (n !== t && blocked?.(n))) continue; const e = g + l * (C[n] + C[k]) * 0.5; if (e < (G.get(n) ?? Infinity) && e <= max) { G.set(n, e); P.set(n, k); Q.push(e + hx(n), n); } } }
  return null;
}
// every cell an army could reach: Map cell -> cost
export function reach(x0, y0, max, blocked = null, cost = world.cost) { const C = cost, s = Math.floor(y0) * W + Math.floor(x0), G = new Map([[s, 0]]), Q = new Heap(); Q.push(0, s); while (Q.n) { const [g, k] = Q.pop(); if (g > G.get(k)) continue; if (k !== s && blocked?.(k)) continue; const x = k % W, y = (k / W) | 0; for (const [dx, dy, l] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (C[n] === Infinity) continue; const e = g + l * (C[n] + C[k]) * 0.5; if (e <= max && e < (G.get(n) ?? Infinity)) { G.set(n, e); Q.push(e, n); } } } return G; }

// ------------------------------------------------------------------ the buildings of a place, in battle units from its centre
// { m: model, x, z, r: turn, w, d: footprint, [keep] } plus walls and gates. walls: 0 none, 1 palisade, 2 stone
const memo = new Map();
export const WALL_HALF = { city: 300, town: 220, village: 0 };
export function layout(p, walls = p.kind === 'city' ? 2 : 0) {
  const k = p.id + walls; if (memo.has(k)) return memo.get(k);
  const R = rng(hash2(p.x, p.y, 7) * 1e9), B = [], L = WALL_HALF[p.kind], roads = world.roads.filter(r => r.a === p.id || r.b === p.id).map(r => { const q = r.a === p.id ? r.p : [...r.p].reverse(); return q.map(([x, y]) => [(x - p.x) * MU, (y - p.y) * MU]); });
  const free = (x, z, w, d, pad = 4) => !B.some(b => Math.abs(b.x - x) < (Math.max(b.w, b.d) + Math.max(w, d)) / 2 + pad && Math.abs(b.z - z) < (Math.max(b.w, b.d) + Math.max(w, d)) / 2 + pad && Math.hypot(b.x - x, b.z - z) < (Math.hypot(b.w, b.d) + Math.hypot(w, d)) / 2 * 0.86 + pad);
  const put = (m, x, z, r, w, d, o = {}) => B.push({ m, x, z, r, w, d, ...o });
  // where each road comes through: the wall's side, snapped to a 40-unit panel
  const gates = []; let lanes = [];
  for (const q of roads) { let i = 1; while (i < q.length - 1 && Math.max(Math.abs(q[i][0]), Math.abs(q[i][1])) < L) i++; const [x, z] = q[i], s = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)], along = s[0] ? z / Math.abs(x) * L : x / Math.abs(z) * L, snap = clamp(Math.round(along / 40) * 40, -L + 80, L - 80); if (!L) { lanes.push([[0, 0], ...q.slice(1, 14)]); continue; } let g = gates.find(e => e.s[0] === s[0] && e.s[1] === s[1]); if (!g) gates.push(g = { s, x: s[0] ? s[0] * L : snap, z: s[1] ? s[1] * L : snap, r: s[0] ? (s[0] > 0 ? Math.PI / 2 : -Math.PI / 2) : s[1] > 0 ? 0 : Math.PI }); lanes.push([[0, 0], [g.x * (s[0] ? 0.5 : 1), g.z * (s[1] ? 0.5 : 1)], [g.x, g.z], [g.x + s[0] * 70, g.z + s[1] * 70], ...q.filter(e => Math.max(Math.abs(e[0]), Math.abs(e[1])) > L + 130).slice(0, 14)]); }
  const laneD = (x, z) => lanes.reduce((m, l) => Math.min(m, toLine(l, x, z)[0]), 1e9);
  const city = ['city_house_n_1', 'city_house_n_2', 'city_house_n_3', 'city_shop_n_1', 'city_shop_n_3', 'city_pub_n'], wide = ['city_house_w_1', 'city_house_w_2', 'city_house_w_3', 'city_shop_w_2'], cot = ['cottage_1', 'cottage_2', 'cottage_4', 'wl_cottage_1', 'wl_cottage_2', 'wl_house_1', 'wl_house_3'], dry = world.ready && biome(p.x, p.y);
  if (p.kind === 'city') {
    put('city_fountain', 0, 0, 0, 20, 20, { soft: true }); put('city_keep', 0, -196, 0, 46, 32, { keep: true }); put('city_chapel', -150, 96, 0, 42, 48); put('city_inn', 150, 92, 0, 40, 46); put('city_spire', 86, -160, 0, 12, 12); put('castle_tower_flat', -120, -170, 0, 32, 32);
    for (const [x, z] of [[-40, 30], [40, 34], [-44, -26], [42, -28], [-20, 52], [22, 54]]) put(R() < 0.5 ? 'city_tent_1' : 'city_tent_3', x, z, 0, 15, 11, { soft: true });
    for (let z = -250; z <= 250; z += 50) for (let x = -256; x <= 256; x += 32) { if (Math.hypot(x, z) < 88 || laneD(x, z) < 27 || R() < 0.09) continue; const w = R() < 0.3 ? 40 : 22, xx = x + (w - 22) / 2; if (Math.abs(xx) + w / 2 > 272 || !free(xx, z, w, 22, 1.5)) continue; put(w === 40 ? R.pick(wide) : R.pick(city), xx, z, ((z + 250) / 50) % 2 ? 0 : Math.PI, w, 22); }
  } else if (p.kind === 'town') {
    put('well', 0, 0, 0, 8, 8, { soft: true }); put('inn_1', 62, -40, 0, 32, 18); put('city_chapel', -84, -92, 0, 42, 48); put('inn_3', -66, 48, 0, 32, 18); put('stall_1', 24, 22, 0, 14, 7, { soft: true }); put('stall_2', -22, 26, 0, 14, 7, { soft: true });
    for (let z = -184; z <= 184; z += 41) for (let x = -190; x <= 190; x += 31) { const e = Math.hypot(x, z); if (e < 62 || e > 205 || laneD(x, z) < 23 || R() < 0.24) continue; const xx = x + R.range(-4, 4), zz = z + R.range(-4, 4); if (free(xx, zz, 20, 13, 1)) put(R.pick(cot), xx, zz, R() < 0.5 ? 0 : Math.PI, 20, 13); }
  } else {
    put('well', 0, 0, 0, 8, 8, { soft: true }); put('inn_1', 52, -34, 0, 32, 18); const pool = dry?.fen > 0.4 || dry?.steppe > 0.5 ? ['hut_1', 'hut_2', 'wl_cottage_1', 'hut_1'] : ['cottage_1', 'cottage_2', 'hut_1', 'wl_cottage_2', 'cottage_4'];
    for (let i = 0; i < 70 && B.length < 22; i++) { const a = R() * 6.283, d = 48 + R() * 110, x = Math.cos(a) * d, z = Math.sin(a) * d; if (laneD(x, z) < 21 || !free(x, z, 20, 16, 5)) continue; put(R.pick(pool), x, z, -a + Math.PI * 1.5, 20, 16); }
    put('wl_barn_1', -128, 70, 0.4, 30, 18);
  }
  // the suburbs: houses strung along every road out, thinning into farms
  const out = { city: [L + 50, 860], town: [215, 620], village: [130, 400] }[p.kind];
  for (const l of lanes) { let d = 0; for (let i = 0; i < l.length - 1; i++) { const dx = l[i + 1][0] - l[i][0], dz = l[i + 1][1] - l[i][1], n = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx); for (let t = 0; t < n; t += 27) { const x = l[i][0] + dx * t / n, z = l[i][1] + dz * t / n, e = Math.max(Math.abs(x), Math.abs(z)); if (e < out[0] || e > out[1]) continue; for (const s of [-1, 1]) { const f = (e - out[0]) / (out[1] - out[0]); if (R() > 0.78 - f * 0.66) continue; const far = f > 0.45 && R() < 0.5, o = (far ? 34 : 22) + R() * 9, xx = x - Math.sin(a) * s * o, zz = z + Math.cos(a) * s * o, mx = p.x + xx / MU, mz = p.y + zz / MU; const w = far ? 32 : 20, dd = far ? 19 : 14; if (laneD(xx, zz) < 15 + dd / 2 || !free(xx, zz, w, dd, 4)) continue; if (world.ready && (waterAt(mx, mz) > 0.05 || world.rivers.some(r => toLine(r.p, mx, mz)[0] < r.w + 0.14))) continue; put(far ? R.pick(['barn_1', 'barn_3', 'wl_barn_1', 'hut_1']) : p.kind === 'city' && f < 0.3 ? R.pick([...city, ...cot]) : R.pick(cot), xx, zz, -a + (s > 0 ? Math.PI : 0), w, dd, { suburb: true }); } } d += n; } }
  if (p.kind !== 'city' || true) { const a = R() * 6.28, d = out[0] + 130; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (laneD(x, z) > 30 && free(x, z, 20, 20, 10)) put('windmill', x, z, R() * 6, 15, 15, { suburb: true, mill: true }); }
  // the wall: 40-unit panels between corner towers; the panel on a road is a gate
  const W2 = []; if (walls && L) for (const s of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let q = -L + 20; q < L; q += 40) { const c = q; const x = s[0] ? s[0] * L : c, z = s[1] ? s[1] * L : c, r = s[0] ? (s[0] > 0 ? Math.PI / 2 : -Math.PI / 2) : s[1] > 0 ? 0 : Math.PI; const g = gates.find(e => e.s[0] === s[0] && e.s[1] === s[1] && Math.abs((s[0] ? e.z : e.x) - c) <= 20 && !e.done); if (g) { g.done = true; if (s[0]) g.z = c; else g.x = c; W2.push({ x, z, r, gate: true, s }); } else W2.push({ x, z, r, s }); }
  const towers = []; if (walls && L) { for (const x of [-L, L]) for (const z of [-L, L]) towers.push({ x, z }); if (walls > 1) for (const s of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const q of [-120, 120]) { const x = s[0] ? s[0] * L : q, z = s[1] ? s[1] * L : q; if (!gates.some(g => Math.hypot(g.x - x, g.z - z) < 46)) towers.push({ x, z }); } }
  const res = { b: B, walls: W2, towers, gates, lanes, L: walls ? L : 0, stone: walls > 1 }; memo.set(k, res); return res;
}
export function farmstead(f) { const R = rng(f.seed), b = [{ m: R.pick(['barn_1', 'barn_3', 'wl_barn_1']), x: 0, z: 0, r: -f.a, w: 34, d: 19, suburb: true }], c = Math.cos(f.a), s = Math.sin(f.a), o = (x, z) => [x * c - z * s, x * s + z * c]; let q = o(-34, 14); b.push({ m: R.pick(['cottage_1', 'hut_1', 'hut_2', 'wl_cottage_1']), x: q[0], z: q[1], r: -f.a, w: 20, d: 14, suburb: true }); if (R() < 0.3) { q = o(30, 40); b.push({ m: 'windmill', x: q[0], z: q[1], r: 0, w: 15, d: 15, mill: true, suburb: true }); } q = o(26, -18); b.push({ m: 'hay_1', x: q[0], z: q[1], r: 0, w: 9, d: 9, soft: true }); return b; }
