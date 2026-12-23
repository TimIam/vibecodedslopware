// The Fungal Deeps: how it looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
//
// A mushroom hall under a bog. The stone is dull and dark on purpose: colour comes only from what glows. Each room has a
// main hue and one that answers it (hues() in fungal_deeps.js), baked with the way to the boss into small maps that every
// shader here reads. So a room is one idea of colour, its light and its mushrooms agree, and light runs to the boss.
//   uFlowA  r: metres to walk to the boss room, gba: the main hue there      uFlowB  rgb: the accent, a: 1 in the boss room
//   uVein   r: metres to the great root of the way / 2.5, g: to a thin one / 1.25, b: how much a giant's lamp pools here, a: how far out in a colony of the roof (1: outside)
//   uTrail  the last steps of the hero (x, z, how fresh): small things light as you come near and dim behind you
//   uFoes   the hero and who is near it (x, z, 1): from above a great plant has a soft round hole over whoever stands behind it, and the light on the floor gives way under them
//   uGone   from the ground: the plants that are in the way of the eye (x, z, how far gone 0..1). A plant goes as one thing, down to a dark stump; the rest of this list is in inTheWay()
//   uGulf   the spore gulfs (x, z, radius, how bright their burst is now)
//   uMir    the great caps near the hero (x, height, z, radius) and uMirF their feet: standing water mirrors them (mirrors() keeps the list)
import * as THREE from 'three';
import { rng } from '../rng.js';
import { rockAt, pitAt, walkAt, gradient, segDist, roomAt, ceilingAt } from '../cave.js';
import { noise3 } from '../cave-view.js';
import { hues, TEAL, VIOLET, HOT, PINK } from './fungal_deeps.js';
import * as Geo from './fungal_deeps-geo.js';

const { clamp, lerp, smooth, place } = Geo, TAU = Math.PI * 2, TRAIL = 10, FOES = 9, MIR = 7, GONE = 10, BURST = 5.2;
// a lamp is never one pure hue, or what it lights loses all its form
const soft = (c, k = 0.16) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString();

export const U = { uFlowA: { value: null }, uFlowB: { value: null }, uVein: { value: null }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector3(0, 0, 0)) }, uFoes: { value: Array.from({ length: FOES }, () => new THREE.Vector3(0, 0, 0)) }, uBoss: { value: new THREE.Vector4() }, uHearts: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, uMir: { value: Array.from({ length: MIR }, () => new THREE.Vector4()) }, uMirF: { value: Array.from({ length: MIR }, () => new THREE.Vector2()) }, uPpm: { value: 40 }, uMs: { value: 0 }, uGone: { value: Array.from({ length: GONE }, () => new THREE.Vector3()) }, uGulf: { value: [new THREE.Vector4(), new THREE.Vector4()] } };
const PARS = /* glsl */`
  uniform sampler2D uFlowA, uFlowB, uVein; uniform vec3 uTrail[${TRAIL}], uFoes[${FOES}]; uniform vec4 uBoss; uniform vec3 uHearts[4]; uniform vec4 uMir[${MIR}]; uniform vec2 uMirF[${MIR}]; uniform float uPpm, uMs; uniform vec3 uGone[${GONE}]; uniform vec4 uGulf[2];
  vec4 fungA(vec2 p) { return texture2D(uFlowA, caveUv(p)); }
  vec4 fungB(vec2 p) { vec4 b = texture2D(uFlowB, caveUv(p)); b.a = max(b.a, 0.0); return b; }
  float fungHall(vec2 p) { return max(0.0, -texture2D(uFlowB, caveUv(p)).a); }                                       // 1 in the halls between the rooms
  float fungGone(vec2 o) { float g = 0.0; for (int i = 0; i < ${GONE}; i++) if (uGone[i].z > 0.0 && distance(o, uGone[i].xy) < 0.3) g = uGone[i].z; return g; }
  // a burst of spores in a gulf lights the rock round it for a second
  vec3 fungBurst(vec3 w) { float k = 0.0; for (int i = 0; i < 2; i++) if (uGulf[i].z > 0.0) k += uGulf[i].w * smoothstep(uGulf[i].z + 9.0, uGulf[i].z * 0.3, distance(w.xz, uGulf[i].xy)); return mix(fungB(w.xz).rgb, vec3(1.0, 0.36, 0.22), 0.45) * k * smoothstep(7.0, 0.5, w.y); }
  float fungPhase(vec2 p) { return uTimeC * 1.35 + caveNoise(p * 0.05) * 9.0; }                                      // a breath takes four and a half seconds; never two rooms at once
  float fungBreath(vec2 p) { float s = 0.5 + 0.5 * sin(fungPhase(p)); return s * s * (3.0 - 2.0 * s); }
  float fungPulse(float d) { float w = fract(d / 26.0 + uTimeC * 0.13); return smoothstep(0.0, 0.05, w) * pow(1.0 - w, 3.0) * 1.35; }      // light that runs to the boss
  float fungNear(vec2 p, float r) { float a = 0.0; for (int i = 0; i < ${TRAIL}; i++) a = max(a, uTrail[i].z * smoothstep(r, r * 0.25, distance(p, uTrail[i].xy))); return a; }
  float fungLine(vec2 p, float w) { float a = caveNoise(p), dx = caveNoise(p + vec2(0.06, 0.0)) - a, dy = caveNoise(p + vec2(0.0, 0.06)) - a, d = abs(a - 0.5) / max(0.25, length(vec2(dx, dy)) / 0.06); return smoothstep(w, w * 0.25, d) + 0.22 * exp(-d / (w * 2.6)); }
  // how far under water the ground lies: 0 the shore, + deeper, - dry; f: caveField there (POOL in the build has the same sum for what grows on the shore)
  float fungPool(vec2 p, vec3 f) { return caveNoise(p * 0.21 + 17.0) * 0.86 + caveNoise(p * 0.9 + 4.0) * 0.12 + caveNoise(p * 3.1) * 0.02 - 0.61 - 0.3 * (1.0 - smoothstep(0.35, 1.3, f.r) * smoothstep(0.3, 1.0, f.g) * (1.0 - smoothstep(-0.9, 1.1, f.b + (caveNoise(p * 0.8 + 21.0) - 0.5) * 3.0 + (caveNoise(p * 2.3) - 0.5) * 0.9))); }
  float fungWet(vec2 p, vec3 f) { return smoothstep(0.0, 0.016, fungPool(p, f)); }
  // who stands here: x the shadow round their feet, y the light that gives way round them
  vec2 fungFeet(vec2 p) { vec2 k = vec2(1.0); for (int i = 0; i < ${FOES}; i++) if (uFoes[i].z > 0.0) { float d = distance(p, uFoes[i].xy) / uFoes[i].z; if (d < 2.2) { k.x *= 1.0 - 0.80 * smoothstep(0.66, 0.16, d); k.y *= 1.0 - 0.62 * smoothstep(2.2, 0.6, d); } } return k; }
  // drops fall from the roof into it, each on its own spot: x, z in the cell, its hash
  vec3 fungDrop(vec2 ci) { float h = caveHash(ci); return vec3((vec2(h, caveHash(ci + 3.0)) - 0.5) * 0.4, h); }
  // what stands between the eye and the hero goes thin
  // how far a thing at o is from the line of sight of the camera behind the hero (far away for the other cameras), metres
  float fungPath(vec2 o) { vec2 c = cameraPosition.xz, d = uHero.xy - c; float l = dot(d, d); if (isOrthographic || l < 0.5) return 99.0; return distance(o, c + d * clamp(dot(o - c, d) / l, 0.0, 0.72)); }
  float fungVeil(vec3 w, float above, float r0, float r1) {
    vec3 h = vec3(uHero.x, 1.0, uHero.y), c = above > 0.5 ? normalize(vec3(uCam.x, uPitch, uCam.y)) * 60.0 : cameraPosition - h; float l = length(c); c /= max(l, 0.001);
    vec3 q = w - h; float t = dot(q, c); float n = above > 0.5 || l < 1.5 ? 1.0 : smoothstep(1.0, 2.1, distance(w, cameraPosition)); return t > 0.7 && l > 1.5 ? min(n, smoothstep(r0, r1, length(q - c * t))) : n; }
  float fungDither(vec2 s) { return fract(52.9829189 * fract(dot(s, vec2(0.06711056, 0.00583715)))); }`;

// what is too far to matter through the haze is not drawn: every chunk is remembered with how far it shows on the ground
const SHOW = { stud: 22, bracket: 22, mound: 20, pebbles: 14, fan: 24, tiny0: 17, tiny1: 17, pod: 18, ring: 30, bed: 30, seam: 16, pins: 20, lip: 28, brow: 27, bells: 40, puffs: 30, coral: 30, trio: 30, parcels: 30, drape: 32, hang: 32, roots: 28, cords: 36, lantern: 38, shaft: 40, shelves: 34 };
function watch(ctx) {
  if (ctx.far) return;
  const make = ctx.instances; ctx.far = []; ctx.see = (m, name) => { ctx.far.push({ m, s: m.boundingSphere || m.geometry.boundingSphere, d: SHOW[name] || 50 }); return m; };
  ctx.instances = (name, parts, items, o = {}) => { const list = make(name, parts, items, { ...o, chunk: SHOW[name] <= 26 && !/^(tiny|seam)/.test(name) ? 20 : 34 }); for (const m of list) ctx.see(m, name); return list; };
}

// ------------------------------------------------------------------ the maps
function flowMaps(ctx) {
  const { floor } = ctx, step = 2, W = Math.ceil(floor.w / step), H = Math.ceil(floor.h / step), dist = new Float32Array(W * H).fill(1e6), boss = floor.rooms.at(-1), h16 = THREE.DataUtils.toHalfFloat, T = step * floor.cell;
  const at = (f, i, j) => f[Math.min(floor.h - 1, j * step) * floor.w + Math.min(floor.w - 1, i * step)], cost = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = at(floor.rock, i, j); cost[j * W + i] = v > 0 ? 0.6 + 2.2 * Math.max(0, 0.5 + wn(i / 5, 40, j / 5) * 1.1) + Math.max(0, 1.6 - v) * 0.9 + (at(floor.pit, i, j) < 0.8 ? 1.5 : 0) : v > -7 ? 4 - v * 0.4 : 0; }
  // Dijkstra with whole-metre buckets: exact enough for light
  const buckets = [], put = (k, d) => { const b = d | 0; (buckets[b] ||= []).push(k); }, cell = (x, z) => clamp(Math.round((z - floor.oz) / T), 0, H - 1) * W + clamp(Math.round((x - floor.ox) / T), 0, W - 1);
  { const k = cell(boss.cx, boss.cz); dist[k] = 0; put(k, 0); }
  for (let b = 0; b < buckets.length; b++) for (const k of buckets[b] || []) { const d = dist[k]; if ((d | 0) !== b) continue; const x = k % W, z = (k / W) | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const X = x + p, Z = z + q; if ((!p && !q) || X < 0 || Z < 0 || X >= W || Z >= H) continue; const n = Z * W + X, c = cost[n]; if (!c) continue; const e = Math.fround(d + c * (p && q ? 1.4142 : 1)); if (e < dist[n] - 1e-4) { dist[n] = e; if (e < 1400) put(n, e); } } }
  const A = new Uint16Array(W * H * 4), B = new Uint16Array(W * H * 4), rooms = floor.rooms.map(n => ({ n, c: hues(n).map(c => new THREE.Color(c)) }));
  for (let k = 0; k < W * H; k++) {
    const x = floor.ox + (k % W) * T, z = floor.oz + ((k / W) | 0) * T; let w = 0, out = 99; const s = [0, 0, 0, 0, 0, 0, 0];
    for (const { n, c } of rooms) { const d = Math.max(0, Math.hypot(x - n.cx, z - n.cz) - n.r * 0.8), v = 1 / (1 + d * d * d * 0.05); w += v; out = Math.min(out, Math.hypot(x - n.cx, z - n.cz) - n.r); s[0] += c[0].r * v; s[1] += c[0].g * v; s[2] += c[0].b * v; s[3] += c[1].r * v; s[4] += c[1].g * v; s[5] += c[1].b * v; if (n === boss) s[6] += v; }
    A[k * 4] = h16(Math.min(1400, dist[k])); for (let m = 0; m < 3; m++) { A[k * 4 + 1 + m] = h16(s[m] / w); B[k * 4 + m] = h16(s[3 + m] / w); } B[k * 4 + 3] = h16(s[6] / w > 0.04 ? s[6] / w : -smooth(-1.5, 2, out));
  }
  const tex = (d, w, h, type) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, type); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return ctx.keep(t); };
  U.uFlowA.value = tex(A, W, H, THREE.HalfFloatType); U.uFlowB.value = tex(B, W, H, THREE.HalfFloatType); U.uBoss.value.set(boss.cx, boss.cz, boss.r, 0);
  { const hot = floor.props.filter(p => p.name === 'pillar' || p.name === 'knot'); U.uHearts.value.forEach((v, i) => hot[i] ? v.set(hot[i].x, hot[i].z, hot[i].s) : v.set(0, 0, 0)); }
  // ---- the roots of the mother: from anywhere, downhill in that map is the way to her. One great one from the door, thin ones from everywhere else that join it
  const r = rng(floor.seed + 77), seen = new Uint8Array(W * H), paths = [];
  const trace = (x, z, big, w) => { let k = cell(x, z); if (dist[k] > 9e5 || seen[k]) return; const pts = [], mine = []; for (let n = 0; n < 700; n++) { pts.push([floor.ox + (k % W) * T, floor.oz + ((k / W) | 0) * T]); if (seen[k] || dist[k] < boss.r * 0.7) break; mine.push(k); let b = k; for (const q of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (dist[k + q] < dist[b]) b = k + q; if (b === k) break; k = b; }
    for (const q of mine) seen[q] = 1; if (pts.length < 5) return; let p = pts; for (let t = 0; t < 4; t++) p = p.map((c, i) => i && i < p.length - 1 ? [(p[i - 1][0] + c[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + c[1] * 2 + p[i + 1][1]) / 4] : c);
    const ph = r() * 9, amp = big ? 0.45 : 0.6; p = p.map((c, i) => { if (!i || i === p.length - 1) return c; const a = p[i - 1], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, o = amp * (Math.sin(i * 0.42 + ph) + 0.4 * Math.sin(i * 1.1 - ph)) * Math.min(1, i / 4, (p.length - 1 - i) / 4), X = c[0] - dz / l * o, Z = c[1] + dx / l * o; return rockAt(floor, X, Z) > 0.5 ? [X, Z] : c; }); paths.push({ p, big, w }); };
  trace(...floor.start, true, 0.15); const wander = floor.rooms.filter(n => n !== boss); for (const n of wander) trace(n.cx, n.cz, false, 0.07); for (const n of wander) for (let i = 0; i < 2; i++) { const a = r() * TAU, q = n.r * (0.55 + r() * 0.3); trace(n.cx + Math.cos(a) * q, n.cz + Math.sin(a) * q, false, 0.045); }
  // under the mother: five trunks, as thick as a man where they leave her, thin as a wrist where they end, each with two branches; one goes to where the boss stands and ties itself in a ring there
  { const m = floor.props.find(p => p.name === 'mother'); if (m) { const base = Math.atan2(boss.cz - m.z, boss.cx - m.x), L = Math.hypot(boss.cx - m.x, boss.cz - m.z), R = boss.r;
    const go = (P, w, end, steps, wob = 0.34) => { const p = [], ph = r() * 9; for (let i = 0; i <= steps; i++) { const t = i / steps, q = t * (P.length - 1), k = Math.min(P.length - 2, q | 0), u = q - k, a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)], at = n => 0.5 * (2 * b[n] + (c[n] - a[n]) * u + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * u * u + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * u * u * u), dx = c[0] - b[0], dz = c[1] - b[1], l = Math.hypot(dx, dz) || 1, s = wob * (Math.sin(t * 11 + ph) + 0.4 * Math.sin(t * 23 - ph)) * Math.min(1, t * 5) * Math.min(1, (1 - t) * 5); p.push([at(0) - dz / l * s, at(1) + dx / l * s]); } paths.push({ p, big: true, w, taper: 1 - end / w, boss: true }); return p; };
    const from = a => [m.x + Math.cos(base + a) * 1.0, m.z + Math.sin(base + a) * 1.0], ring = (a, q) => [boss.cx + Math.cos(base + a) * q * R, boss.cz + Math.sin(base + a) * q * R], P0 = Math.PI, trunks = [
      go([from(0.25), [m.x + Math.cos(base + 0.35) * L * 0.5, m.z + Math.sin(base + 0.35) * L * 0.5], [boss.cx + Math.cos(base + 2.2) * 3.3, boss.cz + Math.sin(base + 2.2) * 3.3], [boss.cx + Math.cos(base + 1.3) * 2.9, boss.cz + Math.sin(base + 1.3) * 2.9], [boss.cx + Math.cos(base + 0.5) * 2.5, boss.cz + Math.sin(base + 0.5) * 2.5]], 0.60, 0.30, 34),
      go([from(0.9), ring(P0 - 0.75, 0.52), ring(1.75, 0.56), ring(1.0, 0.62), ring(0.3, 0.7)], 0.56, 0.08, 40),
      go([from(-0.7), ring(P0 + 0.8, 0.5), ring(-1.65, 0.58), ring(-0.95, 0.6), ring(-0.45, 0.82)], 0.58, 0.08, 40),
      go([from(1.6), ring(P0 - 0.95, 0.8), ring(1.7, 0.9)], 0.46, 0.08, 26), go([from(-1.5), ring(P0 + 0.95, 0.82), ring(-1.75, 0.92)], 0.44, 0.08, 26)];
    for (const [a0, a1, w] of [[1.0, -1.15, 0.40], [-0.55, -2.75, 0.44], [-2.2, -4.3, 0.36]]) { const P = []; for (let i = 0; i <= 6; i++) { const t = i / 6, a = base + lerp(a0, a1, t), q = 2.45 + 0.75 * (t - 0.5) * (w > 0.4 ? -1 : 1); P.push([boss.cx + Math.cos(a) * q, boss.cz + Math.sin(a) * q]); } go(P, w, w * 0.8, 24, 0.09); paths.at(-1).arc = true; }
    // branches leave a trunk at a sharp angle and run outward
    for (const [k, t, w] of [[0, 0.22, 0.17], [1, 0.3, 0.2], [1, 0.55, 0.15], [1, 0.78, 0.11], [2, 0.32, 0.2], [2, 0.6, 0.15], [2, 0.8, 0.11], [3, 0.5, 0.14], [4, 0.5, 0.14]]) { const p = trunks[k], i = Math.round(t * (p.length - 1)), a = p[Math.max(0, i - 1)], b = p[i], h = Math.atan2(b[1] - a[1], b[0] - a[0]), out = Math.atan2(b[1] - boss.cz, b[0] - boss.cx), turn = Math.atan2(Math.sin(out - h), Math.cos(out - h)), g = h + (k ? clamp(turn, -0.8, 0.8) : 0.8), len = 3.5 + r() * 2.5; go([b, [b[0] + Math.cos(g) * len * 0.45, b[1] + Math.sin(g) * len * 0.45], [b[0] + Math.cos(g + turn * 0.25) * len, b[1] + Math.sin(g + turn * 0.25) * len]], w, 0.03, 12); } } }
  const K = Math.min(2, 1024 / Math.max(floor.w, floor.h)), VW = Math.floor(floor.w * K), VH = Math.floor(floor.h * K), V = new Uint8Array(VW * VH * 4).fill(255), X0 = floor.ox - floor.cell / 2, Z0 = floor.oz - floor.cell / 2, sx = floor.w * floor.cell / VW, sz = floor.h * floor.cell / VH; for (let k = 2; k < V.length; k += 4) V[k] = 0;
  const near = (x0, z0, x1, z1, R, fn) => { for (let j = Math.max(0, ((z0 - R - Z0) / sz) | 0), J = Math.min(VH - 1, ((z1 + R - Z0) / sz) | 0); j <= J; j++) for (let i = Math.max(0, ((x0 - R - X0) / sx) | 0), I = Math.min(VW - 1, ((x1 + R - X0) / sx) | 0); i <= I; i++) fn((j * VW + i) * 4, X0 + (i + 0.5) * sx, Z0 + (j + 0.5) * sz); };
  for (const { p, big, w, taper } of paths) for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], R = big ? 2.5 : 1.25, c = big ? 0 : 1, wid = w * (taper ? 1 - taper * i / p.length : 1) * 0.6; near(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), R, (k, x, z) => { const v = clamp((segDist(x, z, a, b) - wid) / R) * 255; if (v < V[k + c]) V[k + c] = v; }); }
  for (const p of floor.props) if (p.name === 'giant' || p.name === 'umbrella') { const R = 4.6 * p.s, x = p.x + Math.sin(p.rot) * 0.9, z = p.z + Math.cos(p.rot) * 0.9; near(x, z, x, z, R, (k, X, Z) => { V[k + 2] = Math.max(V[k + 2], smooth(R, R * 0.2, Math.hypot(X - x, Z - z)) * 255); }); }
  U.uVein.value = tex(V, VW, VH, THREE.UnsignedByteType); ctx.paths = paths;
  ctx.colony = (x, z, R) => near(x, z, x, z, R, (k, X, Z) => { V[k + 3] = Math.min(V[k + 3], clamp(Math.hypot(X - x, Z - z) / R) * 255); });      // the picture has not gone to the card yet
}

// ------------------------------------------------------------------ the flesh every growing thing is made of
// opts: wall (it stands with its back to a wall: it sinks away when that wall is cut down), veil, tiny (lights when you come near), lamp (its own colour),
// tall (gone above that height from above), body (a great plant: goes as a whole when it is in the way, opens a hole from above), stand (one walks on it), cord (a root: light runs in it), heart (it burns)
function flesh(ctx, opts = {}) {
  const key = 'fung' + JSON.stringify(opts); if (ctx.parts[key]) return ctx.parts[key]; const n = v => Number(v).toFixed(3);
  const vertex = /* glsl */`
    vG = aG; vec2 fo = vec2(0.0); float fs = 1.0; ${opts.moss ? 'vSt = aC.xy;' : ''}
    #ifdef USE_INSTANCING
      fo = instanceMatrix[3].xz; fs = length(instanceMatrix[1].xyz); vec2 fn = normalize(instanceMatrix[2].xz);
    #else
      vec2 fn = ${opts.cut ? 'aN' : 'vec2(0.0, 1.0)'}; fo = position.xz;
    #endif
    vFo = fo; { vec4 a = fungA(fo), b = fungB(fo); vHueA = a.gba; vHueB = b.rgb; ${opts.cord ? 'vNear = 0.0; vBig = b.a;' : ''} ${opts.mixed ? 'if (caveHash(fo) < 0.24) { vHueA = b.rgb; vHueB = a.gba; }' : ''} ${opts.other ? 'vHueA = vHueB;' : 'if (vHueB.g > vHueB.r) vHueB = mix(vHueB, vec3(1.0, 0.60, 0.30), 0.85);'}      // (its spots are always warm: cold ones are what the monsters wear)
      vNear = fungNear(fo, ${opts.tiny ? '3.4' : '4.5'}); vBr = fungBreath(fo); vDist = a.r; }
    // what grows near a pack is quieter than the pack
    vCalm = 1.0; ${opts.cord || opts.tiny ? '' : `for (int i = 1; i < ${FOES}; i++) if (uFoes[i].z > 0.0) vCalm = min(vCalm, smoothstep(2.5, 6.0, distance(fo, uFoes[i].xy)));`}
    vGone = ${opts.body ? 'fungGone(fo)' : '0.0'};
    // the cap swells and lets its rim down, and draws in again
    if (aC.w > 0.0) { vec3 cq = transformed - aC.xyz; float ck = vBr * 2.0 - 1.0; transformed = aC.xyz + cq * vec3(1.0 + 0.04 * ck, 1.0 + 0.03 * ck, 1.0 + 0.04 * ck); transformed.y -= 0.085 * aC.w * vBr * min(1.0, dot(cq.xz, cq.xz) / (aC.w * aC.w)); }
    vCapU = aC.w > 0.0 ? length(position - aC.xyz) / aC.w : 9.0;
    ${opts.cord ? '' : 'vBig = 1.0;'} ${opts.frill ? 'if (isOrthographic) vBig = 1.0 - smoothstep(4.3, 5.2, length(position.xz));      // from above, the end that leans over the hall would hang in the air\n' : ''} ${opts.whole ? /* glsl */`if (!isOrthographic) { vec2 bd = cameraPosition.xz - uHero.xy; float bl = length(bd), bR = ${n(opts.whole)} * fs; vBig = smoothstep(bR + 0.95, bR + 1.1, distance(cameraPosition.xz, fo)); if (bl > 1.5) { vBig = smoothstep(bR + 2.2, bR + 2.4, distance(cameraPosition.xz, fo)); vBig = min(vBig, smoothstep(bR * 0.92, bR * 1.1, distance(fo, uHero.xy + bd * clamp(dot(fo - uHero.xy, bd) / (bl * bl), 0.0, 1.0)))); } }` : ''}
    float sw = transformed.y; transformed.x += sin(uTimeC * 0.9 + fo.x + sw * 0.6) * 0.008 * sw * ${opts.hang ? 'sw * 1.6' : 'sw'}; transformed.z += cos(uTimeC * 0.7 + fo.y + sw * 0.5) * 0.007 * sw * sw;
    ${opts.tiny ? 'transformed *= 0.82 + 0.3 * vNear;' : ''}
    ${opts.wall ? `transformed *= mix(1.0, ${n(opts.wall)}, ${opts.free ? 'uCut * smoothstep(0.32, -0.05, dot(fn, uCam))' : '1.0 - smoothstep(0.45, 0.95, caveCut(fn, fo))'});` : ''}
    ${opts.trim ? 'vCutH = isOrthographic ? caveCut(fn, fo) * uWallH - 0.1 : 99.0; if (vCutH > uWallH - 0.3) vCutH = 99.0;' : ''} ${opts.moss ? 'vBig = step(0.98, caveCut(fn, fo));' : ''} ${opts.roof ? 'if (!isOrthographic) transformed *= smoothstep(2.1, 3.2, distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz)) * smoothstep(0.9, 1.3, fungPath(fo));' : ''} ${opts.small ? 'transformed *= smoothstep(1.10, 1.25, fungPath(fo)); if (!isOrthographic && distance(cameraPosition.xz, uHero.xy) > 0.7) transformed *= smoothstep(2.5, 2.7, distance(cameraPosition.xz, fo));' : ''}
    ${opts.edge ? 'transformed *= smoothstep(0.34, 0.24, caveCut(fn, fo));' : ''}
    ${opts.high ? 'transformed *= step(0.98, caveCut(fn, fo)); if (!isOrthographic && distance(cameraPosition.xz, uHero.xy) > 0.7) transformed *= smoothstep(2.7, 3.3, distance(cameraPosition.xz, fo));' : ''}`;
  const m = ctx.material({ surface: opts.surface || 'srfw_mushroom_cap', key, cut: !!opts.cut, uniforms: U, vertex,
    pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG; attribute vec4 aC;\n#endif\n varying vec3 vG, vHueA, vHueB; varying vec2 vFo; varying float vNear, vBr, vDist, vBig, vCapU, vCutH, vCalm, vGone;${opts.moss ? '\n varying vec2 vSt;' : ''}`,
    fragment: `float fEdge = 0.0, fOff = 0.0; ${opts.moss ? 'float fTip = 0.0; vec3 fMs = vec3(0.0);' : ''}      // fOff: near where it is cut away it has no light of its own
${opts.trim ? 'if (vCave.y > vCutH) discard; fOff = 0.7 * smoothstep(0.12, 0.0, vCutH - vCave.y);' : ''}
${opts.body ? /* glsl */`float fAl = 1.0; if (uCut < 0.5) { if (vGone > 0.0) { float top = 0.26 + 0.12 * caveNoise(vCave.xz * 7.0); if (vCave.y > top) fAl = 1.0 - vGone; fOff = gl_FrontFacing ? vGone * smoothstep(top - 0.24, top - 0.02, vCave.y) : vGone; } }
      else { vec3 d = normalize(vec3(uCam.x, uPitch, uCam.y)); float o = 0.0; for (int i = 0; i < ${FOES}; i++) if (uFoes[i].z > 0.0) { vec3 q = vCave - vec3(uFoes[i].x, i == 0 ? 1.05 : 0.8, uFoes[i].y); float t = dot(q, d); if (t < 0.9) continue; float R = i == 0 ? 1.30 : 0.80 * uFoes[i].z, l = length(q - d * t); o = max(o, smoothstep(R + 0.12, R - 0.30, l)); fOff = max(fOff, 0.8 * smoothstep(R + 0.8, R, l)); } ${opts.tall ? `o = max(o, smoothstep(${n(opts.tall - 1.3)}, ${n(opts.tall)}, vCave.y)); fOff = max(fOff, smoothstep(${n(opts.tall - 2.2)}, ${n(opts.tall - 0.6)}, vCave.y));` : ''} fAl = 1.0 - o; if (vGone > 0.0) { fAl = min(fAl, mix(1.0, vCapU > 8.0 ? 0.42 : max(0.10, 0.85 * smoothstep(0.955, 0.995, vCapU)), vGone)); fOff = max(fOff, 0.55 * vGone); } }      // (a pack under one cap: the cap goes to its rim as a whole)
      if (fAl < 0.995) { float fd = fungDither(gl_FragCoord.xy); if (uMs > 1.5) { fAl += (fd - 0.5) / uMs; if (fAl < 0.06) discard; } else { if (fAl <= fd) discard; fAl = 1.0; } } diffuseColor.a = clamp(fAl, 0.0, 1.0);` : ''}
${opts.veil ? `{ float ab = step(0.5, uCut), v = fungVeil(vCave, ab, mix(${n(opts.near ? 1.5 : 0.3)}, ${n(opts.veil)}, ab), mix(${n(opts.near ? 2.3 : 0.85)}, ${n(opts.veil + 1)}, ab))${opts.near ? '; if (ab > 0.5) v = 1.0' : ''}; ${opts.tall ? `v = min(v, 1.0 - uCut * smoothstep(${n(opts.tall)}, ${n(opts.tall + 1)}, vCave.y));` : ''} ${opts.whole ? 'if (ab < 0.5) v = vBig;' : ''} ${opts.frill ? 'v = min(v, vBig);' : ''} if (v < 0.5) discard; ${opts.near ? '' : 'fOff = max(fOff, 0.8 * smoothstep(0.85, 0.5, v));'} }` : ''}
      ${opts.moss ? /* glsl */`if (vSt.y > 0.0) { // moss is all strands: it hangs in them, is lit in them and ends in them
        float a = caveNoise(vec2(vSt.x * 17.0, vSt.y * 1.6)), b = caveNoise(vec2(vSt.x * 57.0 + 9.0, vSt.y * 2.5)), c = caveNoise(vec2(vSt.x * 130.0, vSt.y * 3.0)), st = a * 0.42 + b * 0.36 + c * 0.22;
        float eye = isOrthographic ? 1.0 : smoothstep(0.0, 0.9, distance(cameraPosition, vCave) - (distance(cameraPosition.xz, uHero.xy) > 0.7 ? 1.2 : 0.8)); if (vBig < 0.5 || st < smoothstep(0.16, 0.98, vSt.y + 0.5 * (1.0 - vG.y)) * 0.86 + 1.1 * (1.0 - eye) || vG.y < 0.02) discard;
        fTip = smoothstep(0.5, 1.0, vSt.y); vec3 mt = max(srfCol.rgb, vec3(0.05)); diffuseColor.rgb *= vec3(0.55) / mt * (0.16 + 2.0 * st * st) * mix(0.6, 1.0, smoothstep(0.0, 0.5, vSt.y)); fMs = diffuseColor.rgb * mix(vec3(0.24, 0.95, 0.80), vHueA, 0.30 + 0.35 * fTip) * (0.42 + 0.7 * fTip); }` : ''}
      ${opts.thin ? 'float fThin = vG.x * vG.x * 1.5;' : ''} ${opts.stand ? 'diffuseColor.rgb *= fungFeet(vCave.xz).x;' : ''}
      vec3 fHue = mix(vHueA, vHueB, vG.y), fSkin = mix(vHueA, vHueB, vG.y * 0.55); ${opts.lamp || opts.moss ? '' : 'diffuseColor.rgb *= mix(vec3(1.0), 0.34 + fSkin * 1.25, vG.z);'}
      { float gr = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)); diffuseColor.rgb = mix(vec3(gr) * 0.72, diffuseColor.rgb, mix(0.62, 1.0, vCalm)) * mix(0.66, 1.0, vCalm) * (1.0 - 0.8 * fOff); }`,
    rough: (opts.cord || opts.moss ? 'roughnessFactor = 0.96;' : 'roughnessFactor = min(roughnessFactor, 0.6);') + (opts.heart ? ' roughnessFactor = mix(0.95, roughnessFactor, smoothstep(1.0, 3.6, vCave.y));' : ''),
    emissive: 'vec3 fLit = vec3(0.0);\n' + (opts.moss ? 'totalEmissiveRadiance += fMs;' : '') + (opts.cord ? '{ vec3 tx = max(srfCol.rgb, vec3(0.04)); diffuseColor.rgb *= mix(tx, vec3(0.42), 0.25) / tx * 1.25; }\n' : '') + (opts.lamp ? 'fLit += diffuseColor.rgb * vG.x * (1.2 + 0.7 * vBr);'
      : opts.tiny ? 'fLit += fHue * vG.x * (0.06 + 0.10 * vBr + 1.7 * vNear);'
      : opts.cord ? 'float fSeam = vG.x * vG.x * vG.x; fLit += fHue * fSeam * (0.16 + 3.0 * fungPulse(vDist) + 0.5 * vNear + vBig * (0.35 + 3.2 * fungPulse(vDist * 2.0 + 9.0)));'
      : 'fLit += fHue * ' + (opts.thin ? 'fThin' : 'vG.x') + ' * (0.38 + 1.0 * vBr + 0.4 * vNear + 0.3 * fungPulse(vDist));')
      // it burns from inside: fire in the folds and in fine cracks that open toward the foot, nothing larger than a hand
      + (opts.heart ? /* glsl */` if (vCapU > 8.0 && vG.y > 0.001) { vec2 hd = normalize(vCave.xz - vFo + 1e-4); float y = max(vCave.y, 0.0), low = smoothstep(3.6, 0.0, y), n1 = caveNoise(hd * 3.4 + vec2(y * 1.1, -y * 0.8)), n2 = caveNoise(hd * 8.0 + vec2(-y * 2.6, y * 2.2) + n1 * 2.0), cr = smoothstep(mix(0.015, 0.075, low), 0.0, abs(n2 - 0.5)) * smoothstep(0.25, 0.6, n1 + low * 0.3), fl = 0.65 + 0.7 * caveNoise(vec2(y * 2.0 - uTimeC * 0.9, hd.x * 3.0 + hd.y * 5.0)), fold = pow(clamp(vG.x, 0.0, 1.0), 2.6);
        fLit = mix(fLit, (vec3(1.0, 0.21, 0.05) * (1.5 * fold + 0.85 * cr) + vec3(1.0, 0.62, 0.22) * (1.3 * pow(fold, 3.0) + 0.7 * cr * cr) * low) * fl * (0.7 + 0.6 * vBr) * smoothstep(0.0, 0.25, low), smoothstep(0.0, 0.15, vG.y)); }` : '')
      + ' totalEmissiveRadiance += fLit * mix(0.62, 1.0, vCalm) * (1.0 - 0.9 * fOff) * (gl_FrontFacing || vCapU > 8.0 ? 1.0 : 0.8);',
    // thin flesh lets the light under it through, and its edge catches what glows behind
    light: 'vec3 fV = normalize(vViewPosition); float fr = pow(1.0 - clamp(abs(dot(fV, normal)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse += (caveLight(vCave, -caveN) * 0.35 + mix(fHue, vec3(0.6, 0.75, 1.0), 0.35) * fr * ' + (opts.cord ? '0.05' : '0.20') + ') * diffuseColor.rgb;' + (opts.heart ? ' reflectedLight.indirectDiffuse *= mix(0.55, 1.0, smoothstep(0.3, 3.4, vCave.y));' : '')
      + (opts.moss ? ' { vec3 w = vec3(0.4, 0.4, 0.2), mg = vec3(0.50, 1.15, 1.0); float k = 0.85 - 0.5 * fTip; reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, dot(reflectedLight.indirectDiffuse, w) * mg, k); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, dot(reflectedLight.directDiffuse, w) * mg, k); }' : ''),      // (moss stays green under a red lamp: only its fringe takes the colour)
      solid: !!opts.body }, { side: THREE.DoubleSide, roughness: 0.6, alphaToCoverage: !!opts.body });
  return (ctx.parts[key] = m);
}
// (a shape is made once and kept: leaving the dungeon frees it on the card, coming back sends it up again)
const SHAPES = new Map(), shape = (ctx, name, make) => { if (ctx.low) name += ' low'; let g = SHAPES.get(name); if (!g) { Geo.detail(ctx.low ? 0.6 : 1); const s = make(); Geo.detail(1); SHAPES.set(name, g = s.geometry()); g.userData.beads = s.beads; } return ctx.keep(g); };
const grow = (ctx, make, opts, more = {}) => [{ geometry: shape(ctx, make.name, () => make(rng(11))), material: flesh(ctx, opts), ...more }];

// ------------------------------------------------------------------ ground, rock and roof
const GROUND = /* glsl */`
  vec2 fp = vCave.xz; vec4 fA = fungA(fp), fB = fungB(fp), fT = texture2D(uVein, caveUv(fp)); float fn1 = caveNoise(fp * 0.33), fn2 = caveNoise(fp * 1.9 + 4.0), fBr = fungBreath(fp);
  float fMoss = smoothstep(0.42, 0.78, fn1 * 0.75 + fn2 * 0.3 + smoothstep(1.8, 0.0, cf.r) * 0.35);
  float fPool = fungPool(fp, cf), fWet = smoothstep(0.0, 0.016, fPool), fDamp = smoothstep(-0.055, -0.012, fPool), fSp = smoothstep(-0.15, 0.55, cf.b + (fn2 - 0.5) * 0.8), fShore = smoothstep(0.012, 0.0, abs(fPool - 0.004)); vec2 fFeet = fungFeet(fp);
  // silt lies over the stones in great patches, combed by water that has gone
  float fSilt = smoothstep(0.46, 0.60, caveNoise(fp * 0.2 + 60.0) * 0.8 + fn2 * 0.2) * (1.0 - fWet), fComb = caveNoise(vec2(dot(fp, vec2(0.8, 0.6)) * 0.7 + fn1 * 2.0, dot(fp, vec2(-0.6, 0.8)) * 5.0 + fn1 * 9.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.066, 0.088) * (0.55 + 0.75 * fComb), fSilt * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 1.12, 0.92), fMoss * 0.8);
  diffuseColor.rgb *= mix(1.0, 0.16, fWet) * (1.0 - 0.5 * fDamp * (1.0 - fWet)) * fFeet.x;
  // the roots lie in furrows of their own
  float fR = fT.r * 2.5, fr = fT.g * 1.25, fPit = smoothstep(0.2, 0.7, cf.g); diffuseColor.rgb *= 1.0 - (0.62 * smoothstep(0.55, 0.05, fR) + 0.35 * smoothstep(0.22, 0.0, fr)) * fPit;
  float fPl = fungPulse(fA.r + fn1 * 3.0), fN = fungNear(fp, 2.6);
  // the spore beds: a pale felt of threads, set with little lamps
  vec2 fPod = vec2(9.0, 0.0);
  if (fSp > 0.01) { vec2 q = fp * 2.3, i0 = floor(q); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = i0 + vec2(float(x), float(y)), o = i + 0.5 + (vec2(caveHash(i), caveHash(i + 5.3)) - 0.5) * 0.75; float h = caveHash(i + 11.0) * step(0.28, caveHash(i + 2.0)), d = length(q - o) / (0.05 + 0.26 * h * h); if (d < fPod.x) fPod = vec2(d, h); } diffuseColor.rgb = mix(diffuseColor.rgb, (vec3(0.05, 0.035, 0.065) + fB.rgb * 0.03) * (0.6 + 0.8 * fn2), fSp * 0.85); }`;
// The relief of the rock, metres out of its face at (metres along, metres up): folds that hang like cloth, finer ones in them, hollows. The light falls on it (tilt), its hollows are dark.
const RELIEF = /* glsl */`
  varying vec2 vAl; varying vec3 vWN;
  float rockH(vec2 q) { float w = caveNoise(q * vec2(0.33, 0.42) + 3.0), a = abs(2.0 * caveNoise(vec2(q.x * 0.95 + w * 2.6, q.y * 0.26 + w * 1.5)) - 1.0), b = abs(2.0 * caveNoise(vec2(q.x * 2.3 - w * 3.0, q.y * 0.75 + 9.0)) - 1.0); return 0.46 * sqrt(a + 0.004) + 0.15 * sqrt(b + 0.01) - 0.36 * smoothstep(0.56, 0.86, caveNoise(q * vec2(0.62, 0.85) + 30.0)) + 0.05 * caveNoise(q * vec2(5.0, 3.4)); }
  float veinY(float x) { return 1.85 + (caveNoise(vec2(x * 0.15, 3.0)) - 0.5) * 1.5 + (caveNoise(vec2(x * 0.75, 9.0)) - 0.5) * 1.1 + (caveNoise(vec2(x * 2.7, 5.0)) - 0.5) * 0.22; }
  float vaultH(vec2 q) { float w = caveNoise(q * 0.3 + 3.0), a = abs(2.0 * caveNoise(q * vec2(0.62, 0.50) + w * 2.2) - 1.0), b = abs(2.0 * caveNoise(q * 1.7 - w * 2.0 + 9.0) - 1.0); return 0.60 * sqrt(a + 0.004) + 0.18 * sqrt(b + 0.01) + 0.05 * caveNoise(q * 4.6); }`;
const ROCK = /* glsl */`
  diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.05, 0.75, vCave.y)); float third = !isOrthographic && distance(cameraPosition.xz, uHero.xy) > 0.7 ? 1.0 : 0.0, fNear = 1.0;
  if (third > 0.5) { float wd = distance(cameraPosition, vCave); if (wd < 0.42) discard; fNear = 0.30 + 0.70 * smoothstep(0.5, 2.4, wd); }      // (the eye is kept on this side of the rock: free() in the build)
  vec4 fA = fungA(vCave.xz), fB = fungB(vCave.xz); vec2 fq = vec2(vAl.x, uCut > 0.5 ? vCave.y : vAl.y); float fHl = fungHall(vCave.xz), h0 = rockH(fq), px = fwidth(fq.x) + fwidth(fq.y), fRel = smoothstep(0.35, 0.06, px); vec2 fSl = vec2(rockH(fq + vec2(0.07, 0.0)) - h0, rockH(fq + vec2(0.0, 0.07)) - h0) / 0.07 * fRel, fKs = vec2(0.0);
  // where the wall is cut down to a kerb there is no wall to see, only the broken top of the rock: its relief lies flat, and runs over the edge
  float fKerb = uCut * smoothstep(0.55, 0.28, vCk); if (fKerb > 0.0) { vec2 kq = vCave.xz * 1.15, kd = vec2(0.08, 0.0); float k0 = vaultH(kq); h0 = mix(h0, k0, fKerb); fSl = mix(fSl, vec2(0.0), fKerb); fKs = vec2(vaultH(kq + kd) - k0, vaultH(kq + kd.yx) - k0) / 0.08 * fKerb; fq = mix(fq, vCave.xz * 0.8, step(0.5, fKerb)); }
  float fn1 = caveNoise(fq * vec2(0.22, 0.5) + 3.0), fn2 = caveNoise(fq * 1.8);
  // bare stone, moss that lies on whatever leans back, and wet furrows with water in them
  float fMoss = smoothstep(0.46, 0.62, fn1 * 0.6 + fn2 * 0.22 + 0.45 * vWN.y + smoothstep(1.0, 0.0, vCave.y) * 0.26 - fSl.y * 0.10), fRun = smoothstep(0.60, 0.72, caveNoise(vec2(fq.x * 9.0 + fn1 * 5.0, vCave.y * 0.35))) * smoothstep(0.42, 0.56, caveNoise(fq * vec2(0.3, 0.12) + 40.0)) * (1.0 - fMoss);
  diffuseColor.rgb *= mix(0.42, 1.55, smoothstep(-0.05, 0.52, h0)) * (0.82 + 0.36 * fn2);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.086, 0.078) * (0.45 + 1.2 * fn2) * mix(0.5, 1.1, smoothstep(0.0, 0.5, h0)), fMoss * 0.85); diffuseColor.rgb *= mix(1.0, 0.48, fRun) * fNear;
  // the vein: in the halls one thick one runs along either wall toward the boss, with twigs; in the rooms there are only pieces of a net
  float vy = veinY(fq.x), vs = (veinY(fq.x + 0.06) - vy) / 0.06, vd = abs(fq.y - vy) / sqrt(1.0 + vs * vs), vw = max(0.022 + 0.026 * caveNoise(vec2(fq.x * 0.9, 1.0)), px * 0.7), fCore = smoothstep(vw * 0.75, vw * 0.1, vd) * fHl; vec2 vq = fq * vec2(0.42, 0.55) + (vec2(caveNoise(fq * 1.3), caveNoise(fq * 1.3 + 31.0)) - 0.5) * 0.5;
  float fV = (1.0 - fKerb) * max((smoothstep(vw, vw * 0.2, vd) + 0.50 * exp(-vd / vw * 0.7) + 0.16 * exp(-vd * 4.0) + 0.6 * fungLine(vq, 0.010) * exp(-vd * 0.9) + 0.45 * fungLine(vq * 2.6 + 5.0, 0.020) * exp(-vd * 2.4)) * fHl, fungLine(vq * vec2(0.72, 0.78), 0.010) * smoothstep(0.58, 0.7, caveNoise(fq * vec2(0.13, 0.3) + 80.0)) * (1.0 - fHl));`;
const TILT = (T, B, s) => `{ vec3 tx = max(srfCol.rgb, vec3(0.04)); diffuseColor.rgb *= mix(tx, vec3(0.5), 0.6) / tx; vec3 g = ${T} * ${s}.x + ${B} * ${s}.y; normal = normalize(mix(normal, nonPerturbedNormal, 0.55) - mat3(viewMatrix) * g * 0.72); }\n`;

// How far the rock stands out (+) or draws back (-), metres: buttresses every five to eight metres with hollows between
// them, a foot that spreads, a brow that hangs over. Calm where something is fixed to the wall, or it would hang in the air.
const wn = noise3(404), CALM = new Map(), calmKey = (x, z) => Math.round(x) * 4096 + Math.round(z), calmAt = (x, z) => CALM.get(calmKey(x, z)) ?? 1;
const fold = (x, y, z) => {
  const n = (k, s, v = 1) => wn(x / k + s, y * v, z / k), c = calmAt(x, z), mid = Math.sin(Math.min(1, y * 1.06) * Math.PI), b = clamp(n(3.6, 5, 0.6) * 1.9, -1, 1) * c, up = clamp((y - 0.45) / 0.55);
  const big = b > 0 ? b * (0.5 + 0.9 * up) : b * 1.5 * mid, folds = (0.42 - Math.abs(n(1.25, 0, 0.7)) * 1.5) * 0.34 * (0.35 + 0.65 * mid), foot = 0.34 * Math.pow(1 - y, 5), brow = (0.3 + 0.85 * Math.max(0, n(2.9, 21, 0.2) + 0.25)) * smooth(0.55, 1, y), shelf = 0.2 * Math.max(0, Math.sin(y * 11 + n(4, 33, 0) * 6)) * mid;
  return Math.min(y < 0.5 ? 0.36 : y < 0.74 ? 0.36 + (y - 0.5) * 0.8 : 0.55 + (y - 0.74) * 3.3, -0.08 + big + folds + foot + brow + shelf + n(0.7, 9, 3) * 0.09);
};
const view = {
  look: {
    theme: { hemi: ['#56648c', '#26323c', 0.8], key: ['#93a6dc', 0.55], sunEl: 62, exposure: 1.06, sat: 1.06, contrast: 1.08, vignette: 0.34, bloom: 0.7, bg: '#03050a', fog: '#0c1826', fogTop: 0.6, fogNear: 7, fogFar: 46, haze: null, shade: '#22264e', glow: '#b8fff0', mist: 0.2, mistH: 0.5, mistColor: '#1f4a5c', weather: [] },
    hero: ['#ffe2c0', 3.6],
    light: { power: 0.7, reach: 8, ambient: '#1a2334', bounce: 0.42, bounceColor: '#8a90a0', real: 10, realReach: 11, steady: true, rim: ['#ffe6c8', 4.6], shafts: false },
  },
  surfaces: {
    floor: { surface: 'moss', color: '#4b5058', color2: '#343a42', uniforms: U, pars: PARS, fragment: GROUND,
      rough: 'roughnessFactor = mix(mix(mix(roughnessFactor, 0.62, 0.4), 0.34, fDamp), 0.12, fWet);',
      emissive: `{ float soft = max(mix(0.45, 1.0, fWet), fSilt * 0.9); vec3 tx = max(srfCol.rgb, vec3(0.04)); diffuseColor.rgb *= mix(tx, vec3(1.0), soft) / tx; srfNrm.w = mix(srfNrm.w, 1.0, soft); normal = normalize(mix(normal, nonPerturbedNormal, soft * 0.9)); }      // moss, but not so rough; none of it under water
        totalEmissiveRadiance += fA.gba * fPit * (exp(-fR * 2.6) * (0.030 + fPl * 0.42 + fN * 0.10 + fB.a * (0.05 + 0.4 * fungPulse(fA.r * 2.0 + 9.0))) + exp(-fr * 7.0) * (0.03 + fPl * 0.35 + fN * 0.25));
        // the lair's pillars burn in their roots: embers in the cracks, and the ground round them hot
        for (int i = 0; i < 4; i++) if (uHearts[i].z > 0.0) { float hd = distance(fp, uHearts[i].xy) - 0.8 * uHearts[i].z; if (hd < 9.0) { float hb = 0.55 + 0.6 * fungBreath(uHearts[i].xy), cr = smoothstep(0.10, 0.0, abs(caveNoise(fp * 1.3 + 7.0) - 0.5)); totalEmissiveRadiance += (vec3(1.0, 0.20, 0.07) * (0.26 * exp(-max(hd, 0.0) * 0.5) + 0.95 * cr * exp(-max(hd, 0.0) * 0.45)) + vec3(0.9, 0.08, 0.22) * 0.07 * smoothstep(9.0, 1.0, hd)) * hb * (0.45 + 0.9 * fn2) * smoothstep(9.0, 4.0, hd) * (1.0 - 0.6 * fWet); } }
        if (fSp > 0.01) { float pod = smoothstep(1.0, 0.2, fPod.x) * smoothstep(-0.3, 0.8, fPod.x + 0.25), halo = exp(-fPod.x * 1.1); totalEmissiveRadiance += fB.rgb * fSp * (pod * (0.10 + 0.35 * fungBreath(fp + fPod.y * 90.0) + 1.1 * fN) * (0.35 + fPod.y) + halo * 0.07 + 0.008); }
        float fE = smoothstep(1.1, 0.0, cf.g); totalEmissiveRadiance += mix(fB.rgb, vec3(1.0, 0.25, 0.10), 0.5) * fE * fE * (0.12 + 0.28 * fn2);
        // the knot of roots under the boss, and rings of light that run out from it over the hall
        if (fB.a > 0.4) { float kd = distance(fp, uBoss.xy); totalEmissiveRadiance += (fA.gba * (0.42 * exp(-abs(kd - 2.25) * 1.9) * (0.6 + 0.8 * fBr) + 0.10 * exp(-fR * 1.4) * pow(max(0.0, sin(kd * 0.55 - uTimeC * 0.9)), 6.0))) * smoothstep(0.4, 0.8, fB.a); }
        totalEmissiveRadiance *= fFeet.x * fFeet.y * mix(1.0, 0.45, fWet);`,
      light: /* glsl */`{ vec3 V = isOrthographic ? normalize(vec3(uCam.x, uPitch, uCam.y)) : normalize(cameraPosition - vCave);
        { float fh = fungHall(fp); if (fh > 0.05) { float s = pow(0.5 + 0.5 * sin(fA.r * 0.72), 3.0) * (0.55 + 0.6 * fn2); reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(fA.gba, vec3(1.0), 0.22) * (0.35 + 2.6 * s) * smoothstep(2.6, 0.2, fR) * fh; } }
        // the pool under a giant swells and sinks with it
        reflectedLight.indirectDiffuse *= mix(0.94 + 0.12 * fBr, 0.62 + 0.72 * fBr, fT.b);
        // under the mother: the light of her gills falls over the whole floor in slow curved bands, and her hot rim lights the edge of the hall
        // Her gills lie on the ground as a great wheel of light that turns: wherever one stands one is inside it. A hot scalloped line where the cap ends
        if (fB.a > 0.4) { vec2 q = vCave.xz - uBoss.xy; float d = length(q) / uBoss.z; if (d < 1.3) { float a = atan(q.y, q.x) + uTimeC * 0.035 + 0.55 * d + (caveNoise(q * 0.16 + 5.0) - 0.5) * 0.30, on = smoothstep(0.4, 0.8, fB.a), p1 = 0.5 + 0.5 * sin(a * 18.0), p2 = 0.5 + 0.5 * sin(a * 36.0 + 1.57), g = mix(smoothstep(0.22, 0.80, p1), smoothstep(0.25, 0.75, p1 * 0.62 + p2 * 0.38), smoothstep(0.45, 0.75, d)) * smoothstep(0.10, 0.30, d);
          float wv = 0.75 + 0.55 * pow(0.5 + 0.5 * sin(length(q) * 0.5 - uTimeC * 1.1), 2.0); reflectedLight.indirectDiffuse *= mix(1.0, 0.42 + 0.8 * g, on * smoothstep(0.10, 0.3, d));
          reflectedLight.indirectDiffuse += diffuseColor.rgb * on * mix(fA.gba * vec3(0.7, 1.35, 1.0) + vec3(0.0, 0.10, 0.08), vec3(0.40, 0.16, 1.0), smoothstep(0.25, 0.72, d)) * (0.18 + g) * wv * 3.6;
          float e = cf.r - 1.75 - 0.30 * abs(sin(a * 9.0)), ln = exp(-abs(e) * 5.0) + 0.35 * exp(-abs(e - 0.5) * 7.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * on * vec3(1.0, 0.20, 0.42) * (ln * 5.0 + 0.9 * smoothstep(5.0, 0.8, cf.r)) * (0.75 + 0.4 * fBr); totalEmissiveRadiance += vec3(1.0, 0.16, 0.40) * ln * 0.05 * on; } }
        // standing water: what glows behind it lies in it, long and shaking
        float rn = caveNoise(vCave.xz * 1.6 + vec2(uTimeC * 0.22, -uTimeC * 0.17)) - 0.5, rm = caveNoise(vCave.xz * 5.0 - uTimeC * 0.3) - 0.5; vec2 rp = vec2(rn, rm) * 0.05;
        vec2 ci = floor(vCave.xz * 0.7), cq = fract(vCave.xz * 0.7) - 0.5; vec3 dr = fungDrop(ci); float rt = fract(uTimeC * 0.35 + dr.z * 7.0), rd = length(cq - dr.xy), ring = sin((rd - rt * 0.5) * 60.0) * smoothstep(0.07, 0.0, abs(rd - rt * 0.42)) * (1.0 - rt) * step(0.55, dr.z); rp += normalize(cq - dr.xy + 0.001) * ring * 0.22 * fWet;
        vec3 N = normalize(vec3(rp.x, 1.0, rp.y) + (caveN - vec3(0.0, 1.0, 0.0)) * 0.3 * (1.0 - fWet)), R = reflect(-V, N); vec2 rh = normalize(R.xz + 1e-4) * min(3.2, length(R.xz) / max(R.y, 0.12)); float F = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 rc = vec3(0.0); for (int i = 0; i < 4; i++) { float t = 0.5 + float(i) * 0.95; vec3 c = texture2D(uLightC, (vCave.xz + rh * t - uBoxL.xy) * uBoxL.zw).rgb; rc += c * c / (0.5 + c) * (0.42 - 0.07 * float(i)); }
        float rl = max(rc.r, max(rc.g, rc.b)); rc *= 0.8 / (1.0 + rl * 0.8);
        if (uBoss.z > 0.0 && fB.a > 0.5) { vec3 R0 = reflect(-V, vec3(0.0, 1.0, 0.0)); vec2 mq = vCave.xz + normalize(R0.xz + 1e-4) * min(16.0, 7.5 * length(R0.xz) / max(R0.y, 0.1)) + rp * 5.0 - uBoss.xy; float mu = length(mq) / uBoss.z, ma = atan(mq.y, mq.x), mg = 0.5 + 0.5 * sin(ma * 64.0 + 3.2 * mu), mw = pow(0.5 + 0.5 * sin(length(mq) * 0.62 - uTimeC * 1.35), 3.0); rc += (mix(fA.gba * vec3(0.9, 1.45, 1.0) + vec3(0.0, 0.1, 0.06), vec3(0.42, 0.12, 0.95), smoothstep(0.15, 0.85, mu)) * (0.10 + 0.9 * mg * mg) * (0.25 + 0.75 * mw)) * smoothstep(1.05, 0.9, mu) * smoothstep(0.05, 0.2, mu) * 0.8 * smoothstep(0.5, 0.9, fB.a); }
        // the great caps lie in it upside down: the eye's ray goes up off the water into the disc of their gills, or past it to the stalk
        vec3 mir = vec3(0.0); if (fWet > 0.01) { vec3 Rm = reflect(-V, normalize(vec3(rn * 0.022 + rp.x * 0.12, 1.0, rm * 0.012 + rp.y * 0.12))); float rl2 = max(length(Rm.xz), 1e-3), ry = max(Rm.y, 0.04); vec2 rd2 = Rm.xz / rl2;
          for (int i = 0; i < ${MIR}; i++) if (uMir[i].w > 0.0) { vec4 c = uMir[i]; float t = c.y / ry, far = smoothstep(19.0, 9.0, t * rl2), bl = 0.05 + 0.016 * t; vec2 e = (vCave.xz + Rm.xz * t - c.xz) / c.w; float d = length(e), ph = atan(e.y, e.x) * 44.0, g = mix(0.55 + 0.45 * sin(ph), 0.55, max(smoothstep(6.0, 13.0, t), smoothstep(0.7, 1.8, fwidth(e.x) * 44.0 / max(d, 0.05)))); vec3 h = fungA(uMirF[i]).gba; float b = 0.45 + 0.75 * fungBreath(uMirF[i]), disc = smoothstep(1.0 + bl, 1.0 - bl, d);
            mir += h * disc * (0.25 + 0.75 * g) * b * mix(0.75, 1.15, d) * far; mir += h * 0.9 * smoothstep(0.10, 0.02, abs(d - 0.99)) * far * b;
            vec2 rf = mix(uMirF[i], c.xz, 0.4) - vCave.xz; float s = dot(rf, rd2), lat = abs(rf.x * rd2.y - rf.y * rd2.x), hh = s * ry / rl2; mir += h * 0.16 * step(0.0, s) * smoothstep(c.y, c.y - 0.6, hh) * smoothstep(0.22 * c.w, 0.10 * c.w, lat) * (1.0 - disc) * far; } }
        reflectedLight.indirectDiffuse *= 1.0 - 0.62 * fWet; vec2 sv = isOrthographic ? uCam : normalize(cameraPosition.xz - uHero.xy + 1e-3), sw = vec2(dot(vCave.xz, vec2(-sv.y, sv.x)) + rp.x * 4.0, dot(vCave.xz, sv)); float smear = caveNoise(vec2(sw.x * 2.6, sw.y * 0.45 - uTimeC * 0.10)) * 0.6 + caveNoise(vec2(sw.x * 7.0, sw.y * 0.9 + uTimeC * 0.16)) * 0.4; rc *= mix(1.0, isOrthographic ? 0.22 + 0.9 * smear * smear : 0.10 + 2.0 * smear * smear * smear, fWet) * mix(1.0, 0.45, smoothstep(0.01, 0.10, fPool)) * mix(1.0, 0.35, smoothstep(0.35, 0.0, length(mir)) * 0.0);      // drawn out toward the eye
        float Fw = isOrthographic ? 0.55 : 0.10 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 2.2); reflectedLight.indirectSpecular += (rc * (fWet * (isOrthographic ? 0.30 : 0.06 + F * 0.9) + 0.05 * F + 0.10 * fDamp * (1.0 - fWet)) + mir * fWet * Fw * 0.85) * fFeet.x + mix(fA.gba, vec3(1.0), 0.4) * max(0.0, ring) * fWet * 0.12; reflectedLight.directSpecular *= 0.25; reflectedLight.indirectSpecular += min(texture2D(uLightC, (vCave.xz - uBoxL.xy) * uBoxL.zw).rgb, vec3(1.5)) * fShore * (0.10 + 0.35 * smoothstep(0.35, 0.75, fn2)) * 0.45; }` },
    wall: { profile: fold, rows: 17, surface: 'stone_smooth', color: '#74768f', low: '#444b58', skirt: 0.55, material: ctx => ctx.material({ surface: 'srfw_stone_smooth', cut: true, key: 'fwall', uniforms: U, pars: PARS + RELIEF + '\n varying float vCk;', vertex: 'vAl = uv; vWN = normal; vCk = abs(position.y) > 0.001 ? transformed.y / position.y : 1.0;', fragment: ROCK,
      rough: 'roughnessFactor = mix(mix(roughnessFactor, 0.6, 0.4), 0.10, fRun);',
      emissive: TILT('vec3(vCaveN.y, 0.0, -vCaveN.x)', 'vec3(0.0, 1.0, 0.0)', 'fSl') + `normal = normalize(mix(normal, normalize((viewMatrix * vec4(-fKs.x * 0.8, 1.0, -fKs.y * 0.8, 0.0)).xyz), fKerb * (0.35 + 0.6 * smoothstep(0.02, 0.45, vCave.y))));
 totalEmissiveRadiance += mix(fA.gba, vec3(1.0), 0.75 * fCore) * fV * mix(0.10 + fungPulse(fA.r + fn1 * 3.0) * 0.8, 0.22 + fungPulse(fA.r) * 1.5, fHl) * smoothstep(5.0, 3.0, vCave.y) * fNear;`,
      light: 'reflectedLight.indirectDiffuse *= 0.86 + 0.28 * fungBreath(vCave.xz); reflectedLight.indirectDiffuse += diffuseColor.rgb * (fA.gba * smoothstep(1.5, 4.5, vCave.y) * 0.12 + fungBurst(vCave) * mix(1.5, 0.45, uCut)); reflectedLight.directSpecular *= 0.5; { float dr = smoothstep(0.55, 0.9, caveNoise(vec2(fq.x * 26.0 + fn1 * 8.0, vCave.y * 1.7 + uTimeC * 0.9))); reflectedLight.indirectSpecular += (min(cLamp, vec3(1.0)) * 0.20 + fA.gba * 0.07) * fRun * dr * dr * fNear; }' }, { side: THREE.DoubleSide }) },
    cap: { surface: 'moss', color: '#26303a', dark: '#04060b', rough: 0.4, params: {}, fragment: '' },
    ceiling: { surface: 'stone_smooth', color: '#565a78', light: '' },
    pit: { depth: 3.6, top: '#4a4a66', deep: '#6a2a50', surface: 'stone_smooth', glow: '#ff4a50', mist: false },
  },
  models: {
    giant: ctx => grow(ctx, Geo.giant, { wall: 0.3, free: 1, body: 1 }),
    umbrella: ctx => grow(ctx, Geo.umbrella, { body: 1 }),
    trio: ctx => grow(ctx, Geo.trio, { wall: 0.6, free: 1, mixed: 1, body: 1 }, { cast: false }),
    shelves: ctx => grow(ctx, Geo.shelves, { trim: 1, body: 1 }, { cast: false }),
    coral: ctx => grow(ctx, Geo.coral, { wall: 0.7, body: 1 }, { cast: false }),
    puffs: ctx => grow(ctx, Geo.puffs, {}, { cast: false }),
    lantern: ctx => grow(ctx, Geo.lantern, { lamp: 1, wall: 0.45, body: 1 }, { cast: false }),
    pillar: ctx => grow(ctx, Geo.pillar, { tall: 5.6, body: 1, heart: 1 }),
    knot: ctx => grow(ctx, Geo.knot, { heart: 1 }),
    fallen: ctx => grow(ctx, Geo.fallen, { wall: 0.35, free: 1, body: 1 }),
    stair: ctx => grow(ctx, Geo.stair, { trim: 1, body: 1 }),
    grove: ctx => grow(ctx, Geo.grove, { wall: 0.6, body: 1 }, { cast: false }),
    mother: ctx => { const n = ctx.floor.rooms.at(-1), p = ctx.floor.props.find(p => p.name === 'mother'), len = Math.hypot(n.cx - p.x, n.cz - p.z); p.rot = Math.atan2(n.cx - p.x, n.cz - p.z); return [{ geometry: Geo.motherStem(rng(5), len, 10.4).geometry(ctx.keep), material: flesh(ctx, { veil: 2.2, tall: 7.2, wall: 0.02, frill: 1 }) }]; },
    parcels: ctx => { const [box, g] = Geo.parcels(rng(77)); return [{ geometry: box.geometry(ctx.keep), material: paper(ctx) }, { geometry: g.geometry(ctx.keep), material: flesh(ctx, {}), cast: false }]; },
    desk: ctx => { const [w, p, g] = Geo.desk(rng(99)); return [{ geometry: w.geometry(ctx.keep), material: ctx.parts.fwood ||= ctx.material({ surface: 'srfw_timber', key: 'fwood' }, { side: THREE.DoubleSide }) }, { geometry: p.geometry(ctx.keep), material: paper(ctx) }, { geometry: g.geometry(ctx.keep), material: flesh(ctx, {}), cast: false }, sign(ctx)]; },
  },
  bridge,
  extraLights(floor, r) {
    const out = [], c = (n, k) => soft(hues(n)[k]); for (const l of floor.lights) l.color = soft(l.color, 0.1);
    // what hangs on a wall wants it calm (fold() is asked for the wall's shape after this)
    CALM.clear(); for (const p of [...floor.lights.map(l => [l, 1.7]), ...floor.props.filter(p => /shelves|desk|mother|giant|stair|fallen/.test(p.name)).map(p => [p, p.name === 'mother' ? 4.5 : p.name === 'shelves' ? 2.2 : p.name === 'stair' ? 3.4 : p.name === 'fallen' ? 2.8 : 1.8])]) { const [o, R] = p, q = Math.ceil(R + 1.5); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const x = Math.round(o.x) + i, z = Math.round(o.z) + j, v = smooth(R, R + 1.5, Math.hypot(x - o.x, z - o.z)), k = calmKey(x, z); if (v < (CALM.get(k) ?? 1)) CALM.set(k, v); } }
    // one great pool a room under its giant; the rest is there to be seen, not to light
    for (const p of floor.props) { const n = roomAt(floor, p.x, p.z), fx = Math.sin(p.rot), fz = Math.cos(p.rot), add = (d, y, color, power, reach, more) => out.push({ x: p.x + fx * d, z: p.z + fz * d, y, color, power, reach, steady: true, ...more });
      if (p.name === 'giant') p.key ? add(1.9, 3.2, c(n, 0), n.type === 'lair' ? 2.5 : 3.1, n.type === 'lair' ? 9.5 : 11.5) : add(1.3, 3.3 * p.s, c(n, 0), 0.55, 6);
      else if (p.name === 'umbrella') out.push({ x: p.x + 0.6, z: p.z, y: 3.4, color: c(n, 0), power: 0.95, reach: 7, steady: true });
      else if (p.name === 'coral') add(0.5, 0.8, c(n, 1), 0.55, 5.5);
      else if (p.name === 'puffs') out.push({ x: p.x, z: p.z, y: 0.7, color: c(n, 1), power: 0.18, reach: 3.5, steady: true, real: false });
      else if (p.name === 'pillar') { for (const a of [0.8, 3.9]) out.push({ x: p.x + Math.cos(a) * 1.8, z: p.z + Math.sin(a) * 1.8, y: 1.6, color: c(n, 1), power: 4.6, reach: 11, steady: true }); }
      else if (p.name === 'fallen') { add(1.9, 1.5, c(n, 0), 3.0, 10.5); add(4.2, 0.9, c(n, 1), 0.7, 6); }
      else if (p.name === 'stair') add(1.9, 0.8, c(n, 0), 2.2, 10);
      else if (p.name === 'grove') add(1.3, 1.5, c(n, 1), 2.8, 10);
      else if (p.name === 'desk') add(1.4, 2.4, '#ffb070', 1.1, 7);
      else if (p.name === 'mother') { add(3.4, 3, c(n, 0), 2.6, 13); }
    }
    // the pits light the rock above them
    for (const k of nooks(floor)) out.push({ x: k.x, z: k.z, y: k.bed ? 2.8 : 1.5, color: soft(c(k.n, 1)), power: k.bed ? 7.5 : 4.0, reach: k.bed ? 15 : 9, steady: true });
    const got = []; for (let j = 4; j < floor.h - 4; j += 3) for (let i = 4; i < floor.w - 4; i += 3) { const k = j * floor.w + i, x = floor.ox + i * floor.cell, z = floor.oz + j * floor.cell; if (floor.pit[k] > -0.7 || floor.rock[k] < 0.6 || got.some(g => Math.hypot(g.x - x, g.z - z) < 4.6)) continue; got.push({ x, z }); out.push({ x, z, y: -0.6, color: got.length % 2 ? '#ff6a4a' : '#ff5a86', power: 0.6, reach: 7, steady: true }); }
    // her cap: cold in the middle, and three hot lamps out under the rim
    const b = floor.rooms.at(-1), m = floor.props.find(p => p.name === 'mother'), a0 = m ? Math.atan2(m.z - b.cz, m.x - b.cx) : 0; out.push({ x: b.cx, z: b.cz, y: 7, color: '#7cd0ff', power: 0.95, reach: 12, steady: true });
    for (const [a, col, pw] of [[2.1, PINK, 1.5], [-2.1, HOT, 1.5], [Math.PI, VIOLET, 0.9], [1.05, VIOLET, 0.7], [-1.05, TEAL, 0.7]]) for (let q = 0.78; q > 0.3; q -= 0.1) { const x = b.cx + Math.cos(a0 + a) * b.r * q, z = b.cz + Math.sin(a0 + a) * b.r * q; if (rockAt(floor, x, z) > 1) { out.push({ x, z, y: 4, color: soft(col), power: pw, reach: 9, steady: true }); break; } }
    return out;
  },
  build,
};
export default view;

function paper(ctx) { return ctx.parts.fpaper ||= ctx.material({ surface: 'srfw_paper', key: 'fpaper', uniforms: U, pars: PARS, fragment: 'diffuseColor.rgb *= mix(vec3(0.42, 0.62, 0.6), vec3(1.0), smoothstep(0.0, 0.8, vCave.y + (caveNoise(vCave.xz * 6.0) - 0.5) * 0.7));' }, { side: THREE.DoubleSide, roughness: 0.9 }); }
function sign(ctx) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#20362f'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#7ab89a'; g.lineWidth = 6; g.strokeRect(9, 9, 494, 110);
  g.fillStyle = '#d8ffe8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 74px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('RETURNS', 256, 58); g.font = '600 22px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillStyle = '#8fd0b0'; g.fillText('PLEASE TAKE A SPORE AND WAIT', 256, 103);
  const r = rng(4); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${18 + r() * 20 | 0},${34 + r() * 30 | 0},${40 + r() * 20 | 0},${0.25 + r() * 0.5})`; const e = r(); g.beginPath(); g.arc(e < 0.5 ? r() * 512 : (r() < 0.5 ? r() ** 2 * 90 : 512 - r() ** 2 * 90), e < 0.5 ? (r() < 0.5 ? r() ** 2 * 26 : 128 - r() ** 2 * 26) : r() * 128, 2 + r() * 7, 0, TAU); g.fill(); }
  const t = ctx.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.7 }), { key: 'fsign' }));
  return { geometry: ctx.keep(new THREE.PlaneGeometry(2.42, 0.6).applyMatrix4(place(0, 2.84, -0.14, 0.06, 0, 0.035))), material: m, cast: false };
}

// ------------------------------------------------------------------ bridges: a row of caps grown up out of the pit, or a plait of living rope
function bridge(ctx, b) {
  const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), r = rng((b.a[0] * 31 + b.a[1] * 17) | 0), S = new Geo.Shape(), caps = ctx.floor.bridges.indexOf(b) % 2 === 0, ux = (b.b[0] - b.a[0]) / L, uz = (b.b[1] - b.a[1]) / L;
  if (caps) {
    const n = Math.round((L - 0.4) / 1.55); for (let k = 0; k <= n; k++) { const z = -L / 2 + 0.2 + k / n * (L - 0.4), R = 1.3 + r() * 0.14, x = (r() - 0.5) * 0.12, y = -0.075 + (k % 2) * 0.035;
      S.at(place(x, y - 0.26, z)).cap({ R, H: 0.28, droop: 0.12, rs: 0.3, seg: 30, rows: 8, power: 7, blades: 40, spots: 0, r, deep: 0.16, wave: 0.02, top: '#4c4380', rim: '#b0a4dc', skinGlow: 0.03, rimGlow: 0.9 });
      S.at(place(x, 0, z)).tube(6, 10, t => ({ x: Math.sin(t * 2) * 0.2, y: -0.4 - t * 5, r: 0.26 + t * t * 0.35 }), () => [0.3, 0.27, 0.45], t => [0.25 * (1 - t), 0, 0.7], { flip: false }); }
  } else {
    // a stalk that fell across: flat and mossy where feet go, shelves and threads down its sides
    const NZ = 26, NA = 20, b0 = S.n; for (let q = 0; q <= NZ; q++) for (let k = 0; k <= NA; k++) { const t = q / NZ, a = (k % NA) / NA * TAU, end = 1 + 0.16 * Math.pow(Math.abs(t * 2 - 1), 4), rib = 1 + 0.045 * Math.sin(a * 9 + t * 7) + 0.03 * Math.sin(a * 4 - t * 13), x = Math.sin(a) * 1.34 * end * rib, up = Math.cos(a), y = Math.min(-0.015 - 0.05 * Math.abs(Math.sin(a * 9 + t * 7)) * (up > 0.6 ? 1 : 0), -0.78 + up * 1.0 * rib), top = smooth(-0.35, -0.05, y) * (0.55 + 0.45 * Math.sin(t * 17 + a * 3)); S.vert(x, y, (t - 0.5) * (L + 1.6), [lerp(0.13, 0.045, top), lerp(0.10, 0.12, top), lerp(0.22, 0.10, top)], [0.16 * Math.pow(0.5 + 0.5 * Math.sin(a * 9 + t * 7 + 1.2), 8), 0, 0.35]); }
    for (let q = 0; q < NZ; q++) for (let k = 0; k < NA; k++) { const c = b0 + q * (NA + 1) + k; S.quad(c, c + 1, c + NA + 2, c + NA + 1); }
    for (let k = 0; k < 16; k++) { const side = k % 2 ? 1 : -1, t = (k + r() * 0.8) / 16; S.at(place(side * 1.22, -0.42 - r() * 0.5, (t - 0.5) * L, 0, 0, side * -0.12)).cap({ R: 0.3 + r() * 0.3, H: 0.13, droop: 0.03, rs: 0.06, seg: 14, rows: 4, blades: 14, r, rimGlow: 0.9, accent: k % 5 === 0 ? 1 : 0, power: 1.8 }); }
    const V = Geo.threads(r, 22, L - 1, 2.2, 0.1); S.at(null); for (const s of [-1.22, 1.22]) { const o = S.n; for (let i = 0; i < V.n; i++) { S.p.push(s + V.p[i * 3 + 2], V.p[i * 3 + 1] - 0.3, V.p[i * 3]); S.c.push(V.c[i * 3], V.c[i * 3 + 1], V.c[i * 3 + 2]); S.g.push(V.g[i * 3], V.g[i * 3 + 1], V.g[i * 3 + 2]); } for (const i of V.i) S.i.push(o + i); }
  }
  const im = new THREE.InstancedMesh(S.geometry(ctx.keep), flesh(ctx, { stand: 1 }), 1); im.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.atan2(ux, uz)).setPosition((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2)); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.name = 'cave-bridge'; return im;
}

// ------------------------------------------------------------------ lights that are only a dot with a halo: drops on threads, spores breathed out, drips
const GL = ctx => `#define CAVE_STEPS 0\n#define CAVE_CUT 4\n${ctx.GLSL}\n${PARS}\n float fungPx(vec4 v, float m) { return uPpm * m / (isOrthographic ? 1.0 : max(0.4, -v.z)); }`;
function dots(ctx, name, n, attrs, vertex, fragment = 'float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(mix(vC, vec3(1.0), 0.6 * smoothstep(0.55, 1.0, a)) * (a * a * 0.45 + smoothstep(0.62, 0.86, a) * 1.6) * vA, 1.0);') {
  if (!n) return null; const g = ctx.keep(new THREE.BufferGeometry()); for (const [k, [a, w]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w));
  const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...ctx.U, ...U }, vertexShader: `${GL(ctx)}\n${vertex}`, fragmentShader: `varying vec3 vC; varying float vA; void main() { ${fragment} }` }));
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.name = 'cave:' + name; ctx.add(o); return o;
}
// the drops of every veil, put where its threads ended up
function beads(ctx, name, geo, items, high) {
  const P = [], S = [], N = []; for (const it of items) { const c = Math.cos(it.rot || 0), s = Math.sin(it.rot || 0), k = it.s ?? 1; for (const [i, [x, y, z, sz, hot]] of (geo.userData.beads || []).entries()) { const own = geo.userData.own?.[i]; if (own) { const c = Math.cos(own.rot), s = Math.sin(own.rot); P.push(own.x + x * c + z * s, y, own.z + z * c - x * s); S.push(sz, hot, 0); N.push(s, c, own.x, own.z); continue; } P.push(it.x + (x * c + z * s) * k, it.y + y * k, it.z + (z * c - x * s) * k); S.push(sz, hot, y * k); N.push(s, c, it.x, it.z); } }
  return dots(ctx, name, P.length / 3, { position: [P, 3], aS: [S, 3], aF: [N, 4] }, /* glsl */`attribute vec3 aS; attribute vec4 aF; varying vec3 vC; varying float vA; void main() {
    vec3 p = position; p.x += sin(uTimeC * 0.9 + aF.z + aS.z * 0.6) * 0.012 * aS.z * aS.z; p.z += cos(uTimeC * 0.7 + aF.w + aS.z * 0.5) * 0.011 * aS.z * aS.z;
    vC = mix(fungA(aF.zw).gba, fungB(aF.zw).rgb, aS.y); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; vA = (0.55 + 0.45 * sin(uTimeC * 1.3 + p.x * 3.0 + p.y * 2.0)) * (isOrthographic ? 1.0 : smoothstep(30.0, 16.0, -v.z) * smoothstep(0.6, 1.6, -v.z)) ${high ? '* step(0.98, caveCut(aF.xy, aF.zw))' : ''}; if (!isOrthographic) { vec2 bd = cameraPosition.xz - uHero.xy; float bl = length(bd); if (bl > 1.5) vA *= smoothstep(2.7, 3.3, distance(cameraPosition.xz, aF.zw)) * smoothstep(0.6, 1.2, distance(p.xz, uHero.xy + bd * clamp(dot(p.xz - uHero.xy, bd) / (bl * bl), 0.0, 1.0))); }      // (gone with their threads)
    if (vA < 0.01) gl_Position.z = 9.0 * gl_Position.w; gl_PointSize = min(90.0, fungPx(v, 0.24 * aS.x)); }`);
}

// caveNoise and the sum of fungPool once more, so that what grows on a shore stands on the shore
const fr = v => v - Math.floor(v), hash2 = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
const noise2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v); };
const POOL = (floor, x, z) => noise2(x * 0.21 + 17, z * 0.21 + 17) * 0.86 + noise2(x * 0.9 + 4, z * 0.9 + 4) * 0.12 + 0.01 - 0.61 - 0.3 * (1 - smooth(0.35, 1.3, rockAt(floor, x, z)) * smooth(0.3, 1, pitAt(floor, x, z)));

// The far side of a room from its great thing: a ring of little lamps in a side room, a bed of coral in a den, in the hue that answers it.
// Nothing there is higher than a knee, so it stops nobody.
function nooks(floor) {
  const out = []; for (const n of floor.rooms) { if (n.type !== 'side' && n.type !== 'den') continue; const k = n.key || [n.cx, n.cz], bed = n.type === 'den'; let best = null, bs = -1e9;
    for (let a = 0; a < 32; a++) for (let q = 0.2; q < 0.95; q += 0.15) { const x = n.cx + Math.cos(a / 32 * TAU) * n.r * q, z = n.cz + Math.sin(a / 32 * TAU) * n.r * q, d = rockAt(floor, x, z); if (d < 1.7 || pitAt(floor, x, z) < 2.4 || floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < (b[2] || 0.5) * 0.7 + 1.1)) continue; const s = Math.min(9, Math.hypot(x - k[0], z - k[1])) - Math.abs(d - 2.2) * 0.6; if (s > bs) { bs = s; best = { n, x, z, bed }; } }
    if (best) out.push(best); }
  return out;
}

// ------------------------------------------------------------------ all the rest: roof, mother's cap, veils, pit, tinies, spores
function build(ctx) {
  watch(ctx); let cap = null, kerbs = [], pebbles = [], seams = []; const { floor, r, low, add, own, keep } = ctx, ground = [], boss = floor.rooms.at(-1);         // ground: what is only there for the cameras on the ground
  const cells = (step, fn) => { for (let j = 2; j < floor.h - 2; j += step) for (let i = 2; i < floor.w - 2; i += step) fn(floor.ox + (i + (r() - 0.5) * step) * floor.cell, floor.oz + (j + (r() - 0.5) * step) * floor.cell, j * floor.w + i); };
  const hide = list => { ground.push(...[list].flat().filter(Boolean)); return list; }, inBoss = (x, z, k = 1.05) => Math.hypot(x - boss.cx, z - boss.cz) < boss.r * k;
  const onWall = (x, z) => { const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6), d = rockAt(floor, x, z); return [x - gx * d, z - gz * d, gx, gz]; };

  const roof = new Float32Array(floor.w * floor.h), roofAt = (x, z) => { const i = clamp(Math.round((x - floor.ox) / floor.cell), 0, floor.w - 1), j = clamp(Math.round((z - floor.oz) / floor.cell), 0, floor.h - 1); return roof[j * floor.w + i] || ceilingAt(floor, x, z); };
  // ---- the roof comes down to meet the walls, and hangs in great bellies between them
  { const g = ctx.parts.ceiling.geometry, P = g.attributes.position, A = P.array; for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2], d = Math.max(0, rockAt(floor, x, z)), e = smooth(3.6, 0, d), b = inBoss(x, z, 1.25) ? 0 : 1; A[i + 1] = !b ? Math.max(A[i + 1], 6.4 + 5.4 * (1 - Math.pow(Math.min(1, Math.hypot(x - boss.cx, z - boss.cz) / boss.r), 2.2)) - 2.4 * smooth(1.2, 0, d)) : Math.max(lerp(3.3, Math.min(ceilingAt(floor, x, z) - 0.25, 4.6), smooth(0.2, 1.1, d)), A[i + 1] - e * (0.12 + 1.25 * clamp(0.5 + wn(x / 2.3, 3, z / 2.3) * 1.2)) - b * Math.max(0, wn(x / 3.4, 11, z / 3.4) - 0.05) * 3.2 * smooth(0.8, 3, d)); if (b) { const m = 3.05 + 1.05 * smooth(-0.24, 0.24, wn(x / 2.3, 71, z / 2.3)); A[i + 1] = Math.min(A[i + 1], m + 0.9 * Math.max(0, d - Math.max(0.5, 0.55 + (m / 4.2 - 0.74) * 3.3))); } }      // (by the walls it rises slower than they lean in: the two meet in one line)
    P.needsUpdate = true; Geo.normals(g);
    for (let i = 0; i < A.length; i += 3) { const x = (A[i] - floor.ox) / floor.cell, z = (A[i + 2] - floor.oz) / floor.cell; if (Math.abs(x - Math.round(x)) + Math.abs(z - Math.round(z)) < 0.01) roof[Math.round(z) * floor.w + Math.round(x)] = A[i + 1]; } }
  // ---- where the wall meets the roof there is no edge: a band of rock comes out of the one and goes over into the other
  { const P = [], I = [], C = [], A = [], T = [], c0 = new THREE.Color('#7e809a'), c1 = new THREE.Color('#5c607e'), O = ctx.wallRuns.O, NQ = low ? 4 : 7, over = (x, z) => { const i = (x - floor.ox) / floor.cell, j = (z - floor.oz) / floor.cell, a = Math.floor(i), b = Math.floor(j), g = (p, q) => roof[clamp(q, 0, floor.h - 1) * floor.w + clamp(p, 0, floor.w - 1)] || ceilingAt(floor, x, z); return lerp(lerp(g(a, b), g(a + 1, b), i - a), lerp(g(a, b + 1), g(a + 1, b + 1), i - a), j - b); };
    for (const run of ctx.wallRuns.runs) { const n = run.v.length, H = []; for (let i = 0; i < n; i++) { const x = O[run.v[i] * 2], z = O[run.v[i] * 2 + 1], [gx, gz] = run.g[i]; if (inBoss(x, z, 1.2) || ctx.gates.doors.some(d => Math.hypot(d.x - x, d.z - z) < 2.6)) { H.push(null); continue; } let y = 2.5, d = 0; for (; y < 4.5; y += 0.12) { d = fold(x, clamp(y / 4.2), z); if (over(x + gx * d, z + gz * d) <= y) break; } H.push([y, d]); }
      const w = (i, m) => { let s = 0, q = 0; for (let e = -4; e <= 4; e++) { const h = H[run.closed ? (i + e + n) % n : clamp(i + e, 0, n - 1)]; if (h) { s += h[m]; q++; } } return s / q; }; let last = -1; const turn = i => { let a = 0, b = 0; for (let e = -3; e <= 3; e++) { const g = run.g[run.closed ? (i + e + n) % n : clamp(i + e, 0, n - 1)]; a += g[0] * (4 - Math.abs(e)); b += g[1] * (4 - Math.abs(e)); } const l = Math.hypot(a, b); return l > 4 ? [a / l, b / l] : run.g[i]; };
      for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = i % n; if (!H[v]) { last = -1; continue; } const x = O[run.v[v] * 2], z = O[run.v[v] * 2 + 1], [gx, gz] = turn(v), yj = Math.min(H[v][0], w(v, 0)) - 0.02, dj = Math.min(H[v][1] + 0.35, Math.max(H[v][1], w(v, 1))), low1 = 0.5 + 0.7 * clamp(0.5 + wn(x / 1.9, 51, z / 1.9) * 1.4), out = 0.75 + 0.9 * clamp(0.5 + wn(x / 1.7, 52, z / 1.7) * 1.4), ys = yj - low1, ds = fold(x, clamp(ys / 4.2), z) - 0.10, de = Math.min(dj + out, Math.max(dj + 0.2, rockAt(floor, x + gx * (dj + out), z + gz * (dj + out)))), ye = over(x + gx * de, z + gz * de) + 0.10, base = P.length / 3; let len = 0, px = ds, py = ys;
        for (let q = 0; q <= NQ; q++) { const t = q / NQ, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t, rag = wn(x / 0.8, 53 + t * 3, z / 0.8) * 0.16 * Math.sin(t * Math.PI), d = a * ds + b * dj + c * de + rag, y = a * ys + b * yj + c * ye - Math.abs(rag) * 0.6; len += Math.hypot(d - px, y - py); px = d; py = y; P.push(x + gx * d, y, z + gz * d); A.push(gx, gz); T.push(run.at[i] ?? run.at[v], ys + len); const e = c0.clone().lerp(c1, t); C.push(e.r, e.g, e.b); }
        if (last >= 0) for (let q = 0; q < NQ; q++) I.push(last + q, last + q + 1, base + q, base + q, last + q + 1, base + q + 1); last = base; } }
    if (I.length) hide(ctx.mesh(P, I, C, { aN: [A, 2], uv: [T, 2] }, ctx.parts.wall.material, { name: 'cave:cove', chunk: 34, receive: false })); }
  // ---- colonies up there: three to five round growths a room, over the giants first, each a rosette in the stone set with little caps that hang
  { const at = [], studs = [], slope = (x, z) => Math.hypot(roofAt(x + 0.8, z) - roofAt(x - 0.8, z), roofAt(x, z + 0.8) - roofAt(x, z - 0.8)) / 1.6;
    for (const n of floor.rooms) if (n !== boss) { const want = Math.round(clamp(n.r / 2.6, 2, 5)), k = n.key; let got = 0; for (let t = 0; t < 70 && got < want; t++) { const a = r() * TAU, near = k && got < 2 && t < 35, q = near ? 1.5 + r() * 3 : n.r * Math.sqrt(r()) * 0.8, x = (near ? k[0] : n.cx) + Math.cos(a) * q, z = (near ? k[1] : n.cz) + Math.sin(a) * q, R = 1.1 + r() * 0.9; if (rockAt(floor, x, z) < R * 0.7 || roofAt(x, z) < 3.2 || slope(x, z) > (t < 50 ? 0.4 : 0.7) || at.some(p => Math.hypot(p[0] - x, p[1] - z) < p[2] + R + 1)) continue; got++; at.push([x, z, R]); ctx.colony(x, z, R); const m = low ? 6 : 12; for (let i = 0; i < m; i++) { const b = i * 2.4 + r() * 0.5, d = R * (i < m * 0.6 ? 0.78 + r() * 0.2 : 0.15 + r() * 0.5), X = x + Math.cos(b) * d, Z = z + Math.sin(b) * d; if (rockAt(floor, X, Z) > 0.5) studs.push({ x: X, z: Z, y: roofAt(X, Z), rot: r() * TAU, s: 0.6 + r() * 0.9 }); } } }
    hide(ctx.instances('stud', [{ geometry: shape(ctx, 'stud', () => Geo.stud(rng(51))), material: flesh(ctx, { mixed: 1, roof: 1 }) }], studs, { cast: false })); }
  // ---- along the top of the walls: rolls of moss and roots that hang over the line where rock meets roof, with veils of threads between them
  { const later = [], mix3s = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), drape = [], hang = [], brows = [], bell = [], head = (X, Z, gx, gz) => Math.min(roofAt(X + gx * 0.5, Z + gz * 0.5), roofAt(X + gx * 1.1, Z + gz * 1.1), roofAt(X + gx * 0.8 - gz, Z + gz * 0.8 + gx), roofAt(X + gx * 0.8 + gz, Z + gz * 0.8 - gx));
    cells(3, (x, z, k) => { const v = floor.rock[k]; if (v < 0 || v > 1.4) return; const [X, Z, gx, gz] = onWall(x, z); if ((!gx && !gz) || inBoss(X, Z, 1.15)) return;
      if (!brows.some(b => Math.hypot(b.x - X, b.z - Z) < (roomAt(floor, X, Z).type === 'side' ? 5.5 : low ? 5 : 3.4)) && wn(X / 5, 60, Z / 5) > -0.16 && !floor.lights.some(l => Math.hypot(l.x - X, l.z - Z) < 1.5)) { brows.push({ x: X, z: Z, gx, gz, top: head(X, Z, gx, gz) - 0.35 }); }
      else if (r() < (low ? 0.1 : 0.22) && !floor.lights.some(l => Math.hypot(l.x - X, l.z - Z) < 1.6) && !drape.some(b => Math.hypot(b.x - X, b.z - Z) < 2.4)) { const d = fold(X, 0.95, Z) + 0.12; drape.push({ x: X + gx * d, z: Z + gz * d, y: Math.min(4.5, 0.25 + Math.max(...[-0.8, 0, 0.8].map(q => roofAt(X + gx * d - gz * q, Z + gz * d + gx * q)))), rot: Math.atan2(gx, gz), s: 0.8 + r() * 0.5 }); } });
    cells(4, (x, z, k) => { const v = floor.rock[k]; if (v < 1 || inBoss(x, z, 1)) return; const top = roofAt(x, z), s = Math.min(1.7, (top - 2.5) / 2.5); if (s < 0.4) return;
      if (v > 1.5 && top > 5.6 && r() < 0.06 && !bell.some(b => Math.hypot(b.x - x, b.z - z) < 7) && !floor.props.some(p => /giant|umbrella|pillar/.test(p.name) && Math.hypot(p.x - x, p.z - z) < 4)) return bell.push({ x, z, y: top - 0.15, rot: r() * TAU, s: Math.min(1.25, (top - 2.9) / 2.7) * (0.9 + r() * 0.2) }); if (r() < (low ? 0.04 : 0.08)) hang.push({ x, z, y: top + 0.25, rot: r() * TAU, s }); });
    const th = (name, ...a) => shape(ctx, name + low, () => Geo.threads(...a)), g = th('drape', rng(21), low ? 7 : 12, 2.0, 2.3), h = th('hang', rng(22), low ? 6 : 10, 1.5, 2.4, 0.9), wax = { hang: 1, veil: 0.4, surface: 'srfw_wax' };
    ctx.instances('drape', [{ geometry: g, material: flesh(ctx, { ...wax, high: 1 }) }], drape, { cast: false }); hide(ctx.instances('hang', [{ geometry: h, material: flesh(ctx, { ...wax, whole: 0.9 }) }], hang, { cast: false }));
    // moss: every sheet is laid along the wall it hangs on, out of the rock at a ragged height, down over its folds, to strands
    { const cells = new Map(), drops = []; for (const b of brows) { const key = Math.floor(b.x / 28) + ',' + Math.floor(b.z / 28); if (!cells.has(key)) cells.set(key, Object.assign(new Geo.Shape(), { a: [] })); const S = cells.get(key), W = 2.3 + r() * 1.5, NU = low ? 12 : 22, NV = low ? 6 : 9, ph = r() * 9, L0 = r() < 0.6 ? 1.5 : 0.95, y0 = Math.min(3.1 + r() * 1.2, b.top), cols = [];
        for (let i = 0; i <= NU; i++) { const u = i / NU, q = (u - 0.5) * W; let [x, z, gx, gz] = onWall(b.x - b.gz * q, b.z + b.gx * q); if (Math.hypot(x - b.x, z - b.z) > Math.abs(q) + 0.8 || gx * b.gx + gz * b.gz < 0.3) { cols.push(null); continue; } cols.push([x, z, gx, gz]); }
        for (let t = 0; t < 2; t++) { const o = cols.map(c => c && [...c]); for (let i = 1; i < NU; i++) if (o[i - 1] && o[i] && o[i + 1]) for (let m = 0; m < 4; m++) cols[i][m] = (o[i - 1][m] + 2 * o[i][m] + o[i + 1][m]) / 4; }
        const rows = cols.map((c, i) => { if (!c) return -1; const u = i / NU, [x, z, gx, gz] = c, e = Math.pow(Math.sin(Math.PI * clamp(u, 0.001, 0.999)), 0.8), yt = y0 + 0.32 * Math.sin(u * 7 + ph) * e + 0.18 * Math.sin(u * 19 + ph * 2) - 0.35 * (1 - e), l = (0.25 + L0 * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(u * 9 + ph), 1.4)) + 0.3 * Math.sin(u * 23 + ph)) * (0.35 + 0.65 * e), base = S.n; let was = 0, end = null;
          for (let v = 0; v <= NV; v++) { const t = v / NV, y = v ? yt - l * (t - 0.12) : yt + 0.16, on = fold(x, clamp(y / 4.2), z), bulge = (0.05 + 0.13 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2) * e) * (0.75 + 0.35 * Math.sin(u * 31 + ph)), d = v ? Math.max(on + bulge, was - 0.05) : on - 0.30; was = v ? d : 0; S.cap3 = [u * W + ph, Math.max(0.001, t), 0, 0]; S.vert(x + gx * d, y, z + gz * d, mix3s([0.10, 0.24, 0.21], [0.20, 0.44, 0.36], t), [0, e, 0.3]); S.a.push(gx, gz); if (v === NV - 2) end = [x + gx * d, y, z + gz * d]; }
          S.cap3 = [0, 0, 0, 0]; if (!low && i % 2 && e > 0.4) { const L = 0.25 + r() * r() * 1.0, p = [], hot = i % 7 === 3 ? 1 : 0; for (let q = 0; q <= 7; q++) { const t = q / 7; p.push([end[0] + 0.04 * Math.sin(t * 5 + i), end[1] - (L + l * 0.2) * t, end[2] + 0.03 * Math.sin(t * 4 + i * 2)]); } later.push([S, p, hot, gx, gz]); const c = Math.cos(b.rot = Math.atan2(b.gx, b.gz)), s = Math.sin(b.rot), X = p[7][0] - b.x, Z = p[7][2] - b.z; if (r() < 0.6) (b.beads ||= []).push([X * c - Z * s, p[7][1], X * s + Z * c, 0.8, hot]); }
          return base; });
        for (let i = 0; i < NU; i++) if (rows[i] >= 0 && rows[i + 1] >= 0) for (let v = 0; v < NV; v++) { const p = rows[i] + v, q = rows[i + 1] + v; S.quad(p, p + 1, q + 1, q); } if (b.beads) drops.push(b); }
      for (const [S, p, hot, gx, gz] of later) { S.strand(p, t => 0.016 * (1 - 0.8 * t), '#4a7a70', t => [0.10 + 0.5 * t * t * t, hot, 0.8]); while (S.a.length < S.n * 2) S.a.push(gx, gz); }
      const mm = flesh(ctx, { moss: 1, cut: 1, surface: 'srfw_moss' }); for (const S of cells.values()) { const g = S.geometry(keep, false); g.setAttribute('aN', new THREE.Float32BufferAttribute(S.a, 2)); const m = new THREE.Mesh(g, mm); m.receiveShadow = true; m.name = 'cave:brow'; add(m); ctx.see(m, 'brow'); }
      const P = [], Q = []; for (const b of drops) for (const d of b.beads) { P.push(d); Q.push(b); } if (P.length) beads(ctx, 'beads6', { userData: { beads: P, own: Q } }, [{ x: 0, z: 0 }], true); }
    const bg = shape(ctx, 'bells', () => Geo.bells(rng(33))), mb = flesh(ctx, { hang: 1, whole: 1.2, veil: 0.5 }); hide(ctx.instances('bells', [{ geometry: bg, material: mb }], bell, { cast: false }));
    // over a gulf two more groups come down low, where the eye looks across it
    const deep = [], bl = shape(ctx, 'bellslow', () => Geo.bells(rng(34), 1.7)); for (const n of floor.rooms) if (n.type === 'gulf') cells(4, (x, z, k) => { if (deep.filter(d => d.n === n).length > 1 || floor.pit[k] > -1.3 || floor.rock[k] < 1.6 || Math.hypot(x - n.cx, z - n.cz) > n.r || roofAt(x, z) < 5.2 || floor.bridges.some(b => segDist(x, z, b.a, b.b) < 2.6) || [...deep, ...bell].some(b => Math.hypot(b.x - x, b.z - z) < 5)) return; deep.push({ n, x, z, y: Math.min(roofAt(x, z) - 0.15, 6.4), rot: r() * TAU, s: 1.05 }); });
    if (deep.length) { hide(ctx.instances('bells', [{ geometry: bl, material: mb }], deep, { cast: false })); hide(beads(ctx, 'beads5', bl, deep)); }
    beads(ctx, 'beads', g, drape, true); hide(beads(ctx, 'beads2', h, hang)); hide(beads(ctx, 'beads3', bg, bell));
  }
  // ---- the mother's cap: it is the roof of her hall. One closed skin with the gills set on it, and a fat rim that rolls down in front of the walls
  { const S = new Geo.Shape(), NA = low ? 96 : 192, NR = 22, ray = new Float32Array(NA), put = (x, y, z, c, g, u) => { S.cap3 = [u, 0, 0, 0]; return S.vert(x, y, z, c, g); };
    for (let s = 0; s < NA; s++) { const a = s / NA * TAU; let d = 2; while (d < boss.r * 1.45 && rockAt(floor, boss.cx + Math.sin(a) * (d + 0.8), boss.cz + Math.cos(a) * (d + 0.8)) > 0) d += 0.25; ray[s] = d; } { const f = ray.slice(), w = NA / 5 | 0; for (let s = 0; s < NA; s++) { const v = []; for (let q = -w >> 1; q <= w >> 1; q++) v.push(f[(s + q + NA) % NA]); v.sort((a, b) => a - b); ray[s] = Math.min(f[s], v[v.length >> 1] * 1.04); } }      // (it does not run out into the halls)
    let R0 = ray.slice(); for (let t = 0; t < 10; t++) R0 = R0.map((v, i) => Math.min(ray[i] + 0.35, (R0[(i + NA - 1) % NA] + v * 2 + R0[(i + 1) % NA]) / 4));
    const Ra = a => { const q = ((a / TAU % 1) + 1) % 1 * NA, i = q | 0; return lerp(R0[i % NA], R0[(i + 1) % NA], q - i); }, roof = u => 5.35 + 5.4 * (1 - Math.pow(u, 2.2));
    const at = (a, u, y) => { const R = Ra(a) * u; return [boss.cx + Math.sin(a) * R, y, boss.cz + Math.cos(a) * R]; };
    for (let q = 0; q <= NR; q++) for (let s = 0; s <= NA; s++) { const u = q / NR, a = s / NA * TAU; put(...at(a, Math.max(0.004, u), roof(u)), [0.3, 0.28, 0.42], [0, 0, 1], u); }
    for (let q = 0; q < NR; q++) for (let s = 0; s < NA; s++) { const k = q * (NA + 1) + s; S.quad(k, k + NA + 1, k + NA + 2, k + 1); }
    // the rim: round under, up the outside and back over the top to the roof of the cave
    const b0 = S.n, NQ = 12; for (let q = 0; q <= NQ; q++) for (let s = 0; s <= NA; s++) { const a = s / NA * TAU, f = q / NQ * Math.PI * 1.25, lob = 1 + 0.10 * Math.sin(a * 23) + 0.08 * Math.sin(a * 9 + 1), e = 0.62 * lob, y = roof(1) - Math.sin(f) * e * 1.35 + (q === NQ ? 1.2 : 0), R = Ra(a) + 0.42 - Math.cos(f) * 0.42; put(boss.cx + Math.sin(a) * R, y, boss.cz + Math.cos(a) * R, [0.55, 0.42, 0.62], [Math.pow(Math.max(0, Math.sin(f)), 3), 2, 1], 1 + q / NQ * 0.1); }
    for (let q = 0; q < NQ; q++) for (let s = 0; s < NA; s++) { const k = b0 + q * (NA + 1) + s; S.quad(k, k + NA + 1, k + NA + 2, k + 1); }
    // gills: four lengths, the finer ones between, no deeper than half a metre and running out to nothing at both ends
    const blades = low ? 256 : 512; for (let k = 0; k < blades; k++) { const a = (k + 0.5) / blades * TAU, lvl = k % 8 === 0 ? 0 : k % 4 === 0 ? 1 : k % 2 === 0 ? 2 : 3, from = [0.16, 0.24, 0.42, 0.66][lvl], N = [18, 16, 13, 9][lvl], b = S.n, wob = r() * TAU, deep = [0.62, 0.55, 0.46, 0.36][lvl]; for (let m = 0; m <= N; m++) { const t = m / N, u = lerp(from, 1.0, t), A = a + 0.012 * Math.sin(u * 9 + wob) + 0.05 * Math.sin(u * 3.2), y = roof(u), d = deep * Math.pow(Math.sin(Math.PI * clamp(t * 0.96 + 0.02)), 0.55) * smooth(0, 0.16, t); put(...at(A, u, y + 0.03), [0.35, 0.33, 0.5], [0.05, 1, 1], u); put(...at(A, u, y - d), [0.7, 0.68, 0.85], [0.8 + 0.2 * Math.sin(k * 2.4), 1, 1], u); } for (let m = 0; m < N; m++) S.quad(b + m * 2, b + m * 2 + 1, b + m * 2 + 3, b + m * 2 + 2); }
    const m = new THREE.Mesh(S.geometry(keep, false), gills(ctx)); m.name = 'cave:mothercap'; m.castShadow = false; m.receiveShadow = false; add(m); cap = m;
    // long threads let down from the outer gills
    const it = []; for (let k = 0; k < (low ? 12 : 26); k++) { const a = k / (low ? 12 : 26) * TAU + r() * 0.12, u = 0.62 + r() * 0.26, [x, , z] = at(a, u, 0); if (rockAt(floor, x, z) > 0.8) it.push({ x, z, y: roof(u) - 0.3, rot: a, s: 1.0 + r() * 0.55 }); }
    const g = shape(ctx, 'rain', () => Geo.threads(rng(23), 11, 1.7, 2.5, 0.4)); hide(ctx.instances('rain', [{ geometry: g, material: flesh(ctx, { hang: 1, veil: 0.4, surface: 'srfw_wax' }) }], it, { cast: false })); hide(beads(ctx, 'beads4', g, it));
  }
  // ---- the pit: caps that come up out of the glow, and the glow itself
  if (floor.pitKind) {
    const it = []; cells(3, (x, z) => { const d = pitAt(floor, x, z); if (d > -0.9 || rockAt(floor, x, z) < 0.6 || r() > 0.5) return; const s = 0.55 + r() * 0.75; if (d > -1.7 * s || it.some(p => Math.hypot(p.x - x, p.z - z) < 1.7 * (p.s + s) * 0.72) || floor.bridges.some(b => segDist(x, z, b.a, b.b) < 1.35 + 1.5 * s)) return; it.push({ x, z, y: -4.7 * s - 0.55 - r() * (pitDeep(floor, x, z) > 3 ? 1.6 : 0.5), rot: r() * TAU, s }); });
    // the glow reaches under the lip, and rock goes on down where a pit runs into a wall
    { const f = ctx.fill(k => Math.min(1.7 - floor.pit[k], floor.rock[k] + 1.6)), P = []; for (let i = 0; i < f.pos.length; i += 2) P.push(f.pos[i], -pitDeep(floor, f.pos[i], f.pos[i + 1]), f.pos[i + 1]); const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(f.tri); g.computeVertexNormals(); g.computeBoundingSphere(); ctx.parts.fluid.geometry = g;
      const o = ctx.fill(k => floor.rock[k]), S = new Geo.Shape(), c = new THREE.Color('#4a4a66').multiplyScalar(0.8).toArray(), e = new THREE.Color('#6a2a50').toArray(); for (const run of ctx.runs(o)) { let last = -1; for (let i = 0; i <= run.v.length; i++) { if (i === run.v.length && !run.closed) break; const v = run.v[i % run.v.length], x = o.pos[v * 2], z = o.pos[v * 2 + 1]; if (pitAt(floor, x, z) > 1.8) { last = -1; continue; } const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6), d = Math.max(-0.05, fold(x, 0, z)), b = S.n; for (let q = 0; q <= 5; q++) { const t = q / 5, D = d - 0.45 * Math.sin(t * 3) + wn(x / 1.7, t * 4, z / 1.7) * 0.35 * Math.min(1, t * 3); S.vert(x + gx * D, 0.02 - t * (pitDeep(floor, x, z) + 0.25), z + gz * D, c.map((v, m) => lerp(v, e[m], Math.pow(t, 0.8))), [t, 0, 0]); } if (last >= 0) for (let q = 0; q < 5; q++) S.quad(last + q, last + q + 1, b + q + 1, b + q); last = b; } }
      if (S.n) { const m = new THREE.Mesh(S.geometry(keep), pitWall(ctx, true)); m.name = 'cave:pitfoot'; add(m); } }
    // the pit's own sides: the outline drawn smooth, a step every quarter metre, a rolled lip, beds of stone that lean back under the floor
    { const hole = (x, z) => Math.min(-pitAt(floor, x, z), rockAt(floor, x, z) + 0.2), f = ctx.fill(k => Math.min(-floor.pit[k], floor.rock[k] + 0.2)), S = new Geo.Shape(), NQ = low ? 8 : 14, c = [0.105, 0.09, 0.15], e = [0.13, 0.03, 0.075];
      for (const run of ctx.runs(f)) { let q = run.v.map(v => [f.pos[v * 2], f.pos[v * 2 + 1]]); const C = run.closed, w = (a, i) => a[C ? (i + a.length) % a.length : clamp(i, 0, a.length - 1)];
        for (let t = 0; t < 3; t++) q = q.map((p, i) => !C && (!i || i === q.length - 1) ? p : [0, 1].map(m => (w(q, i - 1)[m] + p[m] * 2 + w(q, i + 1)[m]) / 4));
        { const o = []; q.forEach((p, i) => { o.push(p); if (C || i < q.length - 1) o.push([0, 1].map(m => (-w(q, i - 1)[m] + 9 * p[m] + 9 * w(q, i + 1)[m] - w(q, i + 2)[m]) / 16)); }); q = o; }
        const n = q.length; let last = -1, first = -1; q.forEach(([x, z], i) => { const a = w(q, i - 1), b = w(q, i + 1); let gx = b[1] - a[1], gz = a[0] - b[0]; const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l; if (hole(x + gx * 0.4, z + gz * 0.4) < hole(x - gx * 0.4, z - gz * 0.4)) { gx = -gx; gz = -gz; }
          const D = pitDeep(floor, x, z), wide = clamp((hole(x + gx * 2.2, z + gz * 2.2) - 0.7) / 1.5, 0.15, 1), base = S.n;
          for (let k = 0; k <= NQ; k++) { const t = Math.max(0, (k - 2) / (NQ - 2)), bed = Math.sin(t * D * 5.2 + wn(x / 3, 1, z / 3) * 4), y = k === 0 ? -0.02 : k === 1 ? 0.035 : 0.01 - Math.pow(t, 0.9) * (D + 0.2), o = k === 0 ? 0.20 : k === 1 ? 0.07 : -0.06 + (t * 1.25 + wn(x / 1.6, t * 3, z / 1.6) * 0.5 * Math.min(1, t * 4) + bed * 0.09 * Math.min(1, t * 6)) * wide, m = (0.7 + 0.45 * bed * 0.6 + wn(x / 0.9, t * 6, z / 0.9) * 0.4); S.vert(x - gx * o, y, z - gz * o, k < 2 ? [0.2, 0.15, 0.19] : c.map((v, j) => lerp(v, e[j], t) * m), [t, 0, 0]); }
          const link = (A, B) => { for (let k = 0; k < NQ; k++) S.quad(A + k, A + k + 1, B + k + 1, B + k); }; if (last >= 0) link(last, base); else first = base; last = base; if (C && i === n - 1) link(base, first); }); }
      if (S.n) { const m = new THREE.Mesh(S.geometry(keep), pitWall(ctx)); m.name = 'cave:pitside'; m.receiveShadow = true; add(m); } }
    ctx.instances('pitcap', [{ geometry: shape(ctx, 'pitcap', () => Geo.pitcap(rng(11))), material: flesh(ctx, { deep: 1 }) }], it, { cast: false });
    // its lip: lumps of stone and moss that lean out over it, with gaps, never where a bridge lands
    { const f = ctx.fill(k => Math.min(-floor.pit[k], floor.rock[k] + 0.2)), it = []; for (const run of ctx.runs(f)) { let left = 0.4, px, pz; for (const v of run.v) { const x = f.pos[v * 2], z = f.pos[v * 2 + 1]; if (px !== undefined) left -= Math.hypot(x - px, z - pz); px = x; pz = z; if (left > 0) continue; left = 0.85 + r() * 0.6 + (r() < 0.24 ? 1.4 : 0); if (rockAt(floor, x, z) < 0.5 || floor.bridges.some(b => segDist(x, z, b.a, b.b) < b.w / 2 + 0.9)) continue; const [gx, gz] = gradient(floor, floor.pit, x, z, 0.6); if (gx || gz) it.push({ x: x + gx * 0.10, z: z + gz * 0.10, rot: Math.atan2(-gx, -gz) + (r() - 0.5) * 0.5, s: 0.75 + r() * 0.55 }); } }
      ctx.instances('lip', [{ geometry: shape(ctx, 'lip', () => Geo.lip(rng(71))), material: flesh(ctx, { surface: 'srfw_stone_smooth' }) }], it, { cast: false }); }
    // spores rise out of it all the time, soft and slow; every five seconds a gulf breathes out a burst of them (update() counts the same time)
    { const at = [], P = [], S = []; cells(2, (x, z, k) => { if (floor.pit[k] < -0.4 && floor.rock[k] > 0.4) at.push([x, z, roomAt(floor, x, z).type === 'gulf' ? 1 : 0]); }); const n = Math.min(low ? 160 : 620, at.length * 5); for (let i = 0; i < n; i++) { const a = at[r() * at.length | 0]; P.push(a[0] + r() - 0.5, r(), a[1] + r() - 0.5); S.push(r(), r(), a[2] && r() < 0.55 ? 1 : 0); }
      dots(ctx, 'rise', n, { position: [P, 3], aS: [S, 3] }, /* glsl */`attribute vec3 aS; varying vec3 vC; varying float vA; void main() { float big = step(aS.x, 0.22) * (1.0 - aS.z), life = aS.z > 0.5 ? clamp(fract(uTimeC / ${BURST.toFixed(1)}) * 1.5 - aS.x * 0.25, 0.0, 1.0) : fract(uTimeC * (0.10 + 0.08 * aS.x) + aS.y), up = aS.z > 0.5 ? 1.0 - pow(1.0 - life, 2.2) : life;
        vec3 p = position; p.y = -1.6 + up * (aS.z > 0.5 ? 4.0 + 4.5 * aS.y : 2.2 + 1.8 * aS.y); p.xz += vec2(sin(life * 5.0 + aS.y * 30.0), cos(life * 4.0 + aS.x * 30.0)) * (0.35 + 0.5 * aS.z); vC = mix(mix(fungB(position.xz).rgb, vec3(1.0, 0.28, 0.12), 0.55), vec3(1.0, 0.75, 0.5), aS.z * 0.35 * (1.0 - life));
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; vA = smoothstep(0.0, 0.10, life) * smoothstep(1.0, 0.45, life) * mix(0.8, 0.11, big) * (isOrthographic ? 1.0 : smoothstep(34.0, 18.0, -v.z) * smoothstep(0.8, 2.2, -v.z)); gl_PointSize = min(150.0, fungPx(v, mix(0.10 + 0.10 * aS.y, 0.9 + 0.6 * aS.y, big))); }`, 'float a = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vC * a * a * vA, 1.0);'); }
  }
  // ---- the little ones, thick along the walls and round every big thing
  { const kinds = [[], []], big = floor.props.filter(p => p.r > 0.3); let n = 0, max = low ? 400 : 1100;
    const put = (x, z, s) => { if (n >= max || pitAt(floor, x, z) < 0.25 || rockAt(floor, x, z) < 0.12 || Math.hypot(x - floor.start[0], z - floor.start[1]) < 1.5) return; n++; kinds[r() < 0.6 ? 0 : 1].push({ x, z, rot: r() * TAU, s }); };
    for (const p of big) { const m = low ? 2 : 4 + (r() * 4 | 0); for (let i = 0; i < m; i++) { const a = r() * TAU, d = p.r + 0.15 + r() * 0.7; put(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.6 + r() * 0.8); } }
    cells(2, (x, z, k) => { const v = floor.rock[k]; if (v < 0) return; const e = Math.min(v, floor.pit[k]), p = e < 1.2 ? 0.17 : 0.022; if (r() > p * (low ? 0.4 : 1)) return; const m = 1 + (r() * 4 | 0); for (let i = 0; i < m; i++) put(x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9, 0.55 + r() * 0.9); });
    kinds.forEach((it, k) => ctx.instances('tiny' + k, [{ geometry: shape(ctx, 'tiny' + k, () => Geo.tiny(rng(41 + k), k)), material: flesh(ctx, { tiny: 1 }) }], it, { cast: false }));
    // the spore beds have their own: cups on stalks
    if (floor.surf) { const pods = []; cells(2, (x, z, k) => { if (floor.surf[k] < 0.3 || floor.rock[k] < 0.3 || r() > (low ? 0.12 : 0.3)) return; const m = 1 + (r() * 3 | 0); for (let i = 0; i < m; i++) { const X = x + (r() - 0.5) * 0.7, Z = z + (r() - 0.5) * 0.7; if (pitAt(floor, X, Z) > 0.3) pods.push({ x: X, z: Z, rot: r() * TAU, s: 0.6 + r() * 0.9 }); } }); ctx.instances('pod', [{ geometry: shape(ctx, 'pod', () => Geo.pod(rng(47))), material: flesh(ctx, { tiny: 1 }) }], pods, { cast: false }); }
    // the ring of a side room, the hot bed of a den
    { const ring = [], bed = []; for (const k of nooks(floor)) if (k.bed) for (let i = 0; i < (low ? 9 : 20); i++) { const a = i * 2.4, d = 0.42 * Math.sqrt(i) * (0.85 + r() * 0.3), x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d; if (rockAt(floor, x, z) > 0.4 && pitAt(floor, x, z) > 0.6) bed.push({ x, z, y: -0.03, rot: r() * TAU, s: lerp(0.62, 0.3, d / 2) * (0.8 + r() * 0.4) }); } else for (let i = 0; i < (low ? 12 : 22); i++) { const a = i / (low ? 12 : 22) * TAU + r() * 0.16, d = 1.3 + (r() - 0.5) * 0.3, x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d; if (rockAt(floor, x, z) > 0.4 && pitAt(floor, x, z) > 0.6) ring.push({ x, z, rot: r() * TAU, s: 0.9 + r() * r() * 1.1 }); }
      const m = flesh(ctx, { other: 1 }); ctx.instances('ring', [{ geometry: shape(ctx, 'tiny0', () => Geo.tiny(rng(41), 0)), material: m }], ring, { cast: false }); ctx.instances('bed', [{ geometry: shape(ctx, 'coralling', () => Geo.coralling(rng(12))), material: m }], bed, { cast: false }); }
    // roots down the walls, and the roots of the mother along the floor: in squares, each one mesh
    const chunks = new Map(), bin = (kind, X, Z) => { const key = kind + Math.floor(X / 26) + ',' + Math.floor(Z / 26); if (!chunks.has(key)) chunks.set(key, Object.assign(new Geo.Shape(), { a: [], kind })); return chunks.get(key); };
    { const at = []; cells(3, (x, z, k) => { const v = floor.rock[k]; if (v < 0 || v > 1.4 || r() > (low ? 0.25 : 0.5)) return; const [X, Z, gx, gz] = onWall(x, z); if ((gx || gz) && pitAt(floor, X, Z) > 0.6 && !at.some(p => Math.hypot(p[0] - X, p[1] - Z) < 2.4)) at.push([X, Z, gx, gz]); });
      for (const [X, Z, gx, gz] of at) { const S = bin('roots', X, Z);
        for (let k = 0, n = low ? 2 : 4; k < n; k++) { const s0 = (r() - 0.5) * 1.9, top = k < 2 ? 4.3 : 1.5 + r() * 2.4, fat = k ? 0.045 + r() * 0.05 : 0.16, ph = r() * 9, run = 0.2 + r() * 0.6, [ax, az, hx, hz] = onWall(X - gz * s0, Z + gx * s0), pts = []; if (Math.hypot(ax - X, az - Z) > 2.2) continue; const head = roofAt(ax + hx * 0.6, az + hz * 0.6);
          for (let i = 0; i <= 12; i++) { const t = i / 12, y = Math.min(top, head - 0.1) * Math.pow(1 - t, 0.85), out = smooth(0.78, 1, t), w = 0.2 * Math.sin(t * 6 + ph) + 0.06 * Math.sin(t * 17 + ph), d = fold(ax, clamp(y / 4.2), az) + fat * 0.35 + out * run - 0.6 * smooth(0.16, 0, t); pts.push([ax + hx * d - hz * w, i === 12 ? -0.05 : y + 0.03, az + hz * d + hx * w]); }
          for (let q = 0; q < 2; q++) { const o = pts.map(p => [...p]); for (let i = 1; i < 12; i++) for (const m of [0, 2]) pts[i][m] = (o[i - 1][m] + 2 * o[i][m] + o[i + 1][m]) / 4; } pts[0][0] -= hx * 0.55; pts[0][2] -= hz * 0.55; pts[1][0] -= hx * 0.12; pts[1][2] -= hz * 0.12;      // (it comes out of the rock)
          S.limb(Geo.spline(pts, 0.3), t => fat * (1 + 0.14 * Math.sin(t * 19 + ph)) * Math.min(1, 0.25 + t * 5) * (t > 0.8 ? 0.1 + (1 - t) * 4.5 : 1), 0, k % 2 ? '#575066' : '#453e58', (t, s) => [s === 2 && k % 3 !== 2 ? 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 11 + ph), 3) : 0.008, 0, 0.25], fat > 0.1 ? 11 : 7, '#2a2636'); while (S.a.length < S.n * 2) S.a.push(hx, hz); } } }
    // (a root ends where the ground does, and goes on on the far side.) One trunk sunk a third into the ground, dark bark with one lit seam; the way's own has a thin one winding along it
    for (const { p: p0, big: B, w, taper, boss: near, arc } of ctx.paths) { const p = Geo.spline(p0, near ? 0.32 : 0.5), N = p.length, ok = p.map(c => rockAt(floor, ...c) > 0.35 && pitAt(floor, ...c) > 0.45), step = near ? 34 : 28;
      if (near) { const gap = ok.lastIndexOf(false); if (gap > 0 && N - gap < N * 0.4) for (let k = gap; k < N; k++) ok[k] = false; }      // (a trunk that a pit cuts off ends there: no orphan of it on the far side)
      for (let from = 0; from < N;) { if (!ok[from]) { from++; continue; } let to = from; while (to + 1 < N && ok[to + 1] && to - from < step) to++; if (to - from < 3) { from = to + 1; continue; } const S = bin('cords', ...p[from]), beg = !from || !ok[from - 1], end = to === N - 1 || !ok[to + 1], thin = g => w * (taper ? Math.pow(1 - g / N, 0.8) * taper + 1 - taper : 1), seg = near ? w > 0.3 ? 16 : 10 : B ? 10 : 6;
        for (let k = 0; k < (B && !near ? 2 : 1); k++) { const pts = []; for (let g = from; g <= to; g++) { const c = p[Math.max(0, g - 1)], d = p[Math.min(N - 1, g + 1)], dx = d[0] - c[0], dz = d[1] - c[1], l = Math.hypot(dx, dz) || 1, R = thin(g), f = g * 0.36, o = k ? R * 1.15 * Math.sin(f) : 0; pts.push([p[g][0] - dz / l * o, k ? R * (0.15 + 0.62 * Math.max(-0.4, Math.cos(f))) : R * 0.22 + (near ? (arc ? R * 0.35 * Math.sin((g - from) / (to - from) * Math.PI) : 0) - R * 1.5 * (smooth(3.5, 0, to - g) * (end ? 1 : 0) + smooth(3.5, 0, g - from) * (arc ? 1 : 0)) : 0), p[g][1] + dx / l * o]); }
          S.limb(pts, t => { const g = lerp(from, to, t); return thin(g) * (k ? 0.42 : 1 + 0.10 * Math.sin(g * 0.9) + 0.06 * Math.sin(g * 2.1 + 1)) * Math.min(1, beg ? (arc ? 0.7 : 0.15) + t * 5 : 1, end ? (near ? 0.55 : 0.06) + (1 - t) * 5 : 1); }, 0, near ? '#332c40' : '#3a3348', (t, s) => [s === (k ? 2 : near ? 3 : 2) ? 0.55 + 0.45 * Math.sin(lerp(from, to, t) * 0.55 + k * 2) ** 2 : 0, 0, 0.12], seg, null, 0.72, seg > 8 ? 0.13 : 0); }
        // rootlets leave it left and right and go into the ground
        for (let g = from + 4; g < to - 3; g += low ? 14 : 5 + (r() * 5 | 0)) { const c = p[g - 1], d = p[g + 1], R = thin(g); if (R < 0.05) break; const a = Math.atan2(d[1] - c[1], d[0] - c[0]) + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), l = (0.5 + r() * 0.9) * (0.6 + R * 2), bend = (r() - 0.5) * 1.4, q = [[p[g][0], R * 0.2, p[g][1]]]; for (let i = 1; i <= 5; i++) { const t = i / 5, A = a + bend * t; q.push([q[i - 1][0] + Math.cos(A) * l / 5, R * 0.2 * (1 - t * t) - 0.014 * t, q[i - 1][2] + Math.sin(A) * l / 5]); } S.limb(q, t => R * 0.42 * Math.pow(1 - t, 0.75) + 0.006, 0, '#332c40', (t, s) => [s === 2 ? 0.7 * (1 - t) : 0, 0, 0.12], 5, null, 0.8); }
        from = end ? to + 1 : to; } }
    const mr = flesh(ctx, { cut: 1, veil: 1, near: 1, thin: 1, surface: 'srfw_bark' }), mc = flesh(ctx, { cord: 1, surface: 'srfw_bark' }); for (const S of chunks.values()) { const g = S.geometry(keep, false); if (S.kind === 'roots') g.setAttribute('aN', new THREE.Float32BufferAttribute(S.a, 2)); const m = new THREE.Mesh(g, S.kind === 'roots' ? mr : mc); m.receiveShadow = true; m.name = 'cave:' + S.kind; add(m); ctx.see(m, S.kind); }
    // cushions of moss out on the floor, pebbles along the water, little shelves on the bare walls, and white threads that spread from every trunk
    const mounds = [], shore = [], shelf = []; cells(3, (x, z, k) => { const v = floor.rock[k]; if (v < 0.9 || floor.pit[k] < 1.4) return; const p = POOL(floor, x, z); if (p > -0.05 && p < -0.01) { shore.push({ x, z, rot: r() * TAU, s: 0.7 + r() * 0.9 }); if (r() < 0.35) put(x + r() - 0.5, z + r() - 0.5, 0.6 + r()); } else if (p < -0.07 && r() < (v < 3 ? 0.07 : 0.02) * (low ? 0.5 : 1) && !floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < 1.4)) { const s = 0.6 + r() * 0.7; mounds.push({ x, z, rot: r() * TAU, s, sy: 0.9 / Math.max(1, s) }); for (let i = 0; i < 5; i++) { const a = r() * TAU, d = 0.4 + r() * 0.8; put(x + Math.cos(a) * d * s, z + Math.sin(a) * d * s, 0.6 + r() * 0.9); } } });
    const pin = []; for (const run of ctx.wallRuns.runs) { let next = 1 + r() * 2; const O = ctx.wallRuns.O; run.v.forEach((v, i) => { if (run.at[i] < next) return; const X = O[v * 2], Z = O[v * 2 + 1], [gx, gz] = run.g[i], n = roomAt(floor, X, Z), hall = Math.hypot(X - n.cx, Z - n.cz) > n.r * 1.25; next = run.at[i] + (n.type === 'side' || hall ? 2.4 : 3.6) * (low ? 2 : 1) * (0.8 + r() * 0.5);
      if (floor.props.some(p => /shelves|stair|fallen|desk|mother/.test(p.name) && Math.hypot(p.x - X, p.z - Z) < 2.2) || Math.hypot(X - floor.start[0], Z - floor.start[1]) < 2) return; const y = 0.7 + r() * 2.0, d = Math.min(...[-0.6, 0, 0.6].map(q => fold(X - gz * q, y / 4.2, Z + gx * q))); (r() < 0.5 ? shelf : pin).push({ x: X + gx * (d - 0.06), z: Z + gz * (d - 0.06), y, rot: Math.atan2(gx, gz) + (r() - 0.5) * 0.3, s: 0.75 + r() * 0.5 }); }); }
    ctx.instances('mound', [{ geometry: shape(ctx, 'mound', () => Geo.mound(rng(61))), material: flesh(ctx, { surface: 'srfw_moss', stand: 1 }) }], mounds, { cast: false });
    pebbles = ctx.instances('pebbles', [{ geometry: shape(ctx, 'pebbles', () => Geo.pebbles(rng(62))), material: flesh(ctx, { surface: 'srfw_stone_smooth' }) }], shore, { cast: false });
    ctx.instances('bracket', [{ geometry: shape(ctx, 'bracket', () => Geo.bracket(rng(63))), material: flesh(ctx, { trim: 1, mixed: 1, small: 1 }) }], shelf, { cast: false });      // (small: what sits on a wall that is opened for the camera goes with it)
    ctx.instances('pins', [{ geometry: shape(ctx, 'pins', () => Geo.pins(rng(64))), material: flesh(ctx, { trim: 1, mixed: 1, small: 1 }) }], pin, { cast: false });
    ctx.instances('fan', [{ geometry: fanGeo(ctx), material: fans(ctx), receive: false, order: 1 }], floor.props.filter(p => /giant|umbrella|pillar|mother|fallen|stair|grove|knot/.test(p.name)).map(p => ({ x: p.x, z: p.z, y: 0.013, rot: r() * TAU, s: p.name === 'mother' ? 6.5 : p.name === 'giant' ? 3.4 * p.s : 2.9 })), { cast: false });
    { const it = [], O = ctx.wallRuns.O; for (const run of ctx.wallRuns.runs) { let next = 0.5 + r(); run.v.forEach((v, i) => { if (run.at[i] < next) return; const X = O[v * 2], Z = O[v * 2 + 1], [gx, gz] = run.g[i]; next = run.at[i] + (low ? 3 : 1.6 + r() * 0.9); if (gx * 0.7071 + gz * 0.7071 > 0.25) return; const d = fold(X, 0.15, Z); it.push({ x: X + gx * d, z: Z + gz * d, y: 0.60, rot: Math.atan2(gx, gz) + (r() - 0.5) * 0.4, s: 0.8 + r() * 0.5 }); }); }
      kerbs = ctx.instances('kerb', [{ geometry: shape(ctx, 'kerb', () => Geo.kerb(rng(81))), material: flesh(ctx, { edge: 1, surface: 'srfw_moss' }) }], it, { cast: false }); }
    // moss cushions and pebbles where the wall meets the floor
    const seam = []; cells(2, (x, z, k) => { const v = floor.rock[k]; if (v < 0 || v > 0.9 || r() > (low ? 0.2 : 0.42)) return; const [gx, gz] = gradient(floor, floor.rock, x, z), d = rockAt(floor, x, z), X = x + gx * (0.12 - d), Z = z + gz * (0.12 - d); if (pitAt(floor, X, Z) > 0.5) seam.push({ x: X, z: Z, rot: Math.atan2(gx, gz) + (r() - 0.5) * 0.5, s: 0.7 + r() * 0.8 }); });
    seams = ctx.instances('seam', [{ geometry: shape(ctx, 'seam', () => { const S = new Geo.Shape(), q = rng(8); for (let i = 0; i < 5; i++) S.drop((q() - 0.5) * 1.5, -0.03, (q() - 0.5) * 0.5, 0.14 + q() * 0.26, 0.5 + q() * 0.3, i % 3 ? '#24352f' : '#35363f', [0.008, 0, 0.2], 8, 3); return S; }), material: flesh(ctx, { surface: 'srfw_moss' }) }], seam, { cast: false });
  }
  // ---- light standing under the great caps, and what they breathe out
  { const it = []; for (const p of floor.props) if (p.name === 'giant') it.push({ x: p.x + Math.sin(p.rot) * 0.8 * p.s, z: p.z + Math.cos(p.rot) * 0.8 * p.s, rot: p.rot, s: p.s, y: 0 }); else if (p.name === 'umbrella') it.push({ x: p.x + 0.3, z: p.z - 0.2, rot: p.rot, s: p.s * 1.1, y: 0 });
    const g = keep(new THREE.CylinderGeometry(1.55, 2.5, 3.3, 26, 1, true).translate(0, 1.7, 0));
    const m = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...ctx.U, ...U },
      vertexShader: `${GL(ctx)}\n varying vec3 vH, vN, vV; varying float vY, vB, vFar; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec2 o = instanceMatrix[3].xz, fn = normalize(instanceMatrix[2].xz); vH = fungA(o).gba; vB = fungBreath(o); vFar = isOrthographic ? 1.0 : smoothstep(2.6, 5.5, distance(cameraPosition.xz, o)) * (1.0 - fungGone(o)); vY = uv.y * smoothstep(0.45, 0.95, caveCut(fn, o)); vec4 v = viewMatrix * w; vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); vV = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-v.xyz); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'varying vec3 vH, vN, vV; varying float vY, vB, vFar; void main() { float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.7); gl_FragColor = vec4(vH * e * vY * vY * smoothstep(1.0, 0.62, vY) * 1.5 * vFar * (0.05 + 0.15 * vB), 1.0); }' }));
    ctx.instances('shaft', [{ geometry: g, material: m, order: 4, receive: false }], it, { cast: false });
    const P = [], S = [], n = low ? 9 : 26; for (const p of it) for (let i = 0; i < n; i++) { P.push(p.x, p.s, p.z); S.push(r(), r(), r()); }
    dots(ctx, 'puffs', P.length / 3, { position: [P, 3], aS: [S, 3] }, /* glsl */`attribute vec3 aS; varying vec3 vC; varying float vA; void main() {
      vec2 o = position.xz; float s = position.y, life = fract(fungPhase(o) / 6.28318 - 0.18 - aS.x * 0.12), a = aS.y * 6.28318, d = sqrt(aS.z) * 1.5 * s * (0.75 + 0.6 * life); vec3 p = vec3(o.x + cos(a + life * 1.5) * d, (3.35 - pow(life, 0.8) * (1.7 + 1.6 * aS.x)) * s, o.y + sin(a + life * 1.5) * d);
      vC = mix(fungA(o).gba, vec3(1.0), 0.15); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; vA = smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.5, life) * 0.75 * (isOrthographic ? 1.0 : smoothstep(30.0, 16.0, -v.z) * smoothstep(1.0, 2.4, -v.z)); gl_PointSize = min(70.0, fungPx(v, 0.10 + 0.13 * aS.y)); }`, 'float a = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vC * a * a * vA, 1.0);');
  }
  // ---- drops that fall out of the roof into the standing water: the rings in the floor's shader open where and when they land
  { const n = low ? 12 : 22, P = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.push(i - n / 2, 0, j - n / 2);
    dots(ctx, 'drips', P.length / 3, { position: [P, 3] }, /* glsl */`varying vec3 vC; varying float vA; void main() { vec2 ci = floor((isOrthographic ? uHero.xy : cameraPosition.xz * 0.4 + uHero.xy * 0.6) * 0.7) + position.xz; vec3 dr = fungDrop(ci); vec2 p = (ci + 0.5 + dr.xy) / 0.7; float f = (fract(uTimeC * 0.35 + dr.z * 7.0) - 0.82) / 0.18; vec3 cf = caveField(p);
      vA = step(0.55, dr.z) * step(0.0, f) * smoothstep(0.4, 0.8, fungWet(p, cf)) * 0.9; vC = mix(fungA(p).gba, vec3(1.0), 0.4); vec4 v = viewMatrix * vec4(p.x, 5.5 * (1.0 - f * f) + 0.05, p.y, 1.0); gl_Position = projectionMatrix * v; if (vA < 0.02) gl_Position.z = 9.0 * gl_Position.w; gl_PointSize = min(60.0, fungPx(v, 0.42)); }`, 'vec2 q = (gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, abs(q.x) * 14.0) * smoothstep(1.0, 0.2, abs(q.y)); gl_FragColor = vec4(vC * a * vA, 1.0);');
  }
  // under the black between the rooms: no pit shows through from below
  { const P = [], I = [], q = 4, c = floor.cell * q; for (let j = 0; j + q < floor.h; j += q) for (let i = 0; i + q < floor.w; i += q) { if (![0, q].some(b => [0, q].some(a => floor.rock[(j + b) * floor.w + i + a] < -5.8))) continue; const x = floor.ox + i * floor.cell, z = floor.oz + j * floor.cell, n = P.length / 3; P.push(x, 0.7, z, x + c, 0.7, z, x + c, 0.7, z + c, x, 0.7, z + c); I.push(n, n + 2, n + 1, n, n + 3, n + 2); }
    const mt = keep(new THREE.MeshBasicMaterial({ color: '#010205', fog: false })); if (P.length) ctx.mesh(P, I, null, null, mt, { receive: false, name: 'cave:dark' }); const m = own(new THREE.Mesh(keep(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2)), mt)); m.position.y = -7; m.name = 'cave:abyss'; add(m); }
  // where a wall is cut open for the camera behind the hero, haze in the room's colour with dim rock in it, never plain black
  { const m = own(new THREE.Mesh(keep(new THREE.SphereGeometry(30, 24, 16)), keep(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...ctx.U, ...U }, vertexShader: `${GL(ctx)}\n varying vec3 vD; void main() { vD = position; vec4 v = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(v.xy, v.w * 0.99999, v.w); }`,
      fragmentShader: `${GL(ctx)}\n varying vec3 vD; void main() { vec3 d = normalize(vD); vec2 q = vec2(atan(d.z, d.x) * 3.0, d.y * 5.0); float n = caveNoise(q * 1.3) * 0.6 + caveNoise(q * vec2(4.0, 2.0)) * 0.4; gl_FragColor = vec4((vec3(0.012, 0.022, 0.038) + fungA(uHero.xy).gba * 0.028) * (0.45 + 0.9 * n) * smoothstep(-0.7, 0.3, d.y + 0.35), 1.0); }` })))); m.frustumCulled = false; m.renderOrder = -5; m.name = 'cave:void'; add(m); ground.push(m); }
  const air = spores(ctx); air.o.onBeforeRender = gl => { U.uMs.value = gl.getRenderTarget()?.samples || 0; };
  // ---- every frame
  const caps = []; for (const p of floor.props) { const c = Math.cos(p.rot), s = Math.sin(p.rot), add = (x, y, z, R) => caps.push({ x: p.x + (x * c + z * s) * p.s, y: y * p.s, z: p.z + (z * c - x * s) * p.s, R: R * p.s, fx: p.x, fz: p.z }); if (p.name === 'giant') add(0.35, 3.45, 0.75, 1.9); else if (p.name === 'umbrella') add(0.4, 3.9, -0.25, 2.2); }
  const way = inTheWay(floor), gulfs = floor.rooms.filter(n => n.type === 'gulf').slice(0, 2); U.uGulf.value.forEach((v, i) => gulfs[i] ? v.set(gulfs[i].cx, gulfs[i].cz, gulfs[i].r, 0) : v.set(0, 0, 0, 0));
  const trail = U.uTrail.value, foes = U.uFoes.value; let lx = 1e9, lz = 0, head = 0, scan = 0, root = null; const crowd = []; for (const t of trail) t.set(0, 0, 0);
  return {
    // the eye behind the hero stays in the room as it is drawn: the rock leans over the way by up to a metre and a half
    free(x, y, z) { const d = rockAt(floor, x, z), f = roofAt(x, z) - y; if (d > 2.2) return f; const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6); return Math.min(f, d - Math.max(0, fold(x - gx * d, clamp(y / 4.2), z - gz * d))); },
    update(dt, { hero, camera, time, above }) {
      const X = hero ? hero.x : 0, Z = hero ? hero.z : 0; for (const { m, s, d } of ctx.far) m.visible = above || Math.hypot(s.center.x - X, s.center.z - Z) - s.radius < d;
      for (const m of ground) if (above || m.isPoints || m.chunks) m.visible = !above; for (const m of kerbs) if (!above) m.visible = false; if (above) for (const l of [pebbles, seams]) for (const m of l) m.visible = false;      // (specks from up there)
      cap.visible = Math.hypot(boss.cx - X, boss.cz - Z) < boss.r + 46;
      U.uPpm.value = innerHeight * Math.min(2, globalThis.devicePixelRatio || 1) / (above ? camera.top - camera.bottom : 2 * Math.tan((camera.fov || 58) * Math.PI / 360));
      for (const t of trail) t.z = Math.max(0, t.z - dt / 3.2);
      if (hero) { if (Math.hypot(hero.x - lx, hero.z - lz) > 1.1) { head = (head + 1) % TRAIL; lx = hero.x; lz = hero.z; } trail[head].set(hero.x, hero.z, Math.min(1, trail[head].z + dt * 3 + dt / 3.2)); }
      // who could be hidden under a cap: the hero, and the living nearest to it (their bodies are in the scene, each with its fighter)
      {
        if (!root) { root = cap; while (root.parent) root = root.parent; }
        if (--scan < 0) { scan = 12; crowd.length = 0; for (const o of root.children) { const e = o.userData.ent; if (e && e !== hero && e.alive && e.kind === 'monster' && Math.hypot(e.x - X, e.z - Z) < 24) crowd.push(e); } crowd.sort((a, b) => Math.hypot(a.x - X, a.z - Z) - Math.hypot(b.x - X, b.z - Z)); }
        foes[0].set(X, Z, 1); for (let i = 1; i < FOES; i++) { const e = crowd[i - 1]; foes[i].set(e ? e.x : 0, e ? e.z : 0, e ? clamp((e.radius || e.r || 0.5) * 2, 1, 2.2) : 0); }
        if (scan === 12) { caps.sort((a, b) => Math.hypot(a.x - X, a.z - Z) - Math.hypot(b.x - X, b.z - Z)); U.uMir.value.forEach((v, i) => { const c = caps[i]; if (c) { v.set(c.x, c.y, c.z, c.R); U.uMirF.value[i].set(c.fx, c.fz); } else v.set(0, 0, 0, 0); }); }
      }
      way.update(dt, hero, camera, above);
      { const p = time / BURST % 1 * 1.5, k = smooth(0.02, 0.16, p) * Math.pow(1 - clamp((p - 0.16) / 0.8), 2); for (const v of U.uGulf.value) v.w = k; }
      ctx.U.uGlow.value = 1 + 0.05 * Math.sin(time * 1.35); air.update(dt, hero, camera, above);
    },
    dispose() { ctx.U.uGlow.value = 1; },
  };
}
// Which great plants stand between the eye behind the hero and the hero, or right before the eye: each goes as one thing within a
// quarter of a second and comes back the same way. Every one is a stalk (a line from the ground to its cap) and a cap (a flattened ball).
const BODY = {      // cap: middle x, y, z, radius, half its height; stalk: how thick, how high it goes
  giant: [0.35, 3.75, 0.75, 1.95, 0.85, 0.42, 3.6], umbrella: [0.4, 4.15, -0.25, 2.25, 0.5, 0.34, 4], pillar: [0, 4, 0, 0, 0, 1.15, 8], fallen: [0.05, 1.75, 0.8, 1.9, 1.7, 0, 0], grove: [0, 0.95, 0.1, 1.9, 1.1, 0, 0], trio: [0.05, 1.15, 0.1, 0.68, 1.0, 0, 0], coral: [0, 0.6, 0, 0.55, 0.7, 0, 0], shelves: [0, 1.4, -0.1, 0.95, 1.4, 0, 0], stair: [0, 1.7, -0.2, 1.7, 1.8, 0, 0], lantern: [0, 2.3, 0.2, 0.42, 0.6, 0.12, 2],
};
const YOUNG = { giant: [[-0.84, 1.2, 0.52, 0.46], [0.78, 0.74, 0.6, 0.34]], umbrella: [[0.52, 0.9, 0.4, 0.4]] };      // the young ones at the foot of the great: middle and radius
export function inTheWay(floor) {
  const list = []; for (const p of [...floor.props, ...floor.lights]) { const b = BODY[p.name]; if (!b) continue; const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), k = p.s ?? 1; list.push({ x: p.x, z: p.z, cx: p.x + (b[0] * c + b[2] * s) * k, cy: b[1] * k, cz: p.z + (b[2] * c - b[0] * s) * k, R: b[3] * k, H: b[4] * k, r: b[5] * k, top: b[6] * k, gone: 0, d: 0, young: (YOUNG[p.name] || []).map(y => ({ cx: p.x + (y[0] * c + y[2] * s) * k, cy: y[1] * k, cz: p.z + (y[2] * c - y[0] * s) * k, R: y[3] * k, H: y[3] * k * 0.8 })) }); }
  const gone = U.uGone.value, was = new THREE.Vector3(1e9, 0, 0);
  // the shortest way between the stalk and the line a..b, metres
  const gap = (o, ax, ay, az, bx, by, bz) => { let best = 1e9; for (let i = 0; i <= 10; i++) { const t = i / 10, x = lerp(ax, bx, t), y = lerp(ay, by, t), z = lerp(az, bz, t), h = clamp(y / o.top); if (y > o.top) continue; best = Math.min(best, Math.hypot(x - lerp(o.x, o.cx, h * h), z - lerp(o.z, o.cz, h * h))); } return best; };
  const inCap = (o, pad, ax, ay, az, bx, by, bz) => { if (!o.R) return false; const X = o.R + pad, Y = o.H + pad, px = (ax - o.cx) / X, py = (ay - o.cy) / Y, pz = (az - o.cz) / X, dx = (bx - ax) / X, dy = (by - ay) / Y, dz = (bz - az) / X, t = clamp(-(px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1)); return Math.hypot(px + dx * t, py + dy * t, pz + dz * t) < 1; };
  const hides = (o, C, x, z, behind, more) => {
    if (!behind) return inCap(o, 0.12 + more, C.x, C.y, C.z, C.x, C.y, C.z);
    if (o.r && C.y < o.top + 0.5 && Math.hypot(C.x - lerp(o.x, o.cx, 0.5), C.z - lerp(o.z, o.cz, 0.5)) < o.r + 1.9 + more) return true; if (inCap(o, (C.y > o.cy - o.H * 0.4 ? 2.1 : 0.8) + more, C.x, C.y, C.z, C.x, C.y, C.z)) return true;
    for (const y of [1.0, 1.75]) { const dx = C.x - x, dy = C.y - y, dz = C.z - z, l = Math.hypot(dx, dy, dz) || 1, k = Math.min(0.45, l * 0.5) / l, ax = x + dx * k, ay = y + dy * k, az = z + dz * k; if (inCap(o, 0.22 + more, ax, ay, az, C.x, C.y, C.z) || o.young.some(w => inCap(w, 0.2 + more, ax, ay, az, C.x, C.y, C.z)) || (o.r && gap(o, ax, ay, az, C.x, C.y, C.z) < o.r + 0.45 + more)) return true; }
    return false;
  };
  return { list, update(dt, hero, camera, above) {
    const C = camera.position; if (above || !hero) {
      if (was.x < 1e8) { for (const o of list) o.gone = 0; was.x = 1e9; } let n = 0; const e = camera.matrixWorld.elements;      // from above: the hero or two others under one cap, and the whole cap goes thin
      if (hero) for (const o of list) { if (o.R < 1.5 || !o.r) continue; let k = 0; if (Math.hypot(o.cx - hero.x, o.cz - hero.z) < 26) for (const f of U.uFoes.value) if (f.z > 0 && Math.hypot(f.x - o.cx, f.y - o.cz) < 9 && inCap(o, 0.25, f.x, 0.9, f.y, f.x + e[8] * 14, 0.9 + e[9] * 14, f.y + e[10] * 14)) k += f === U.uFoes.value[0] ? 2 : 1; const want = k > (o.gone > 0 ? 0.5 : 1.5) ? 1 : 0; o.gone = dt === 0 || dt > 0.3 ? want : clamp(o.gone + clamp(want - o.gone, -dt * 4, dt * 4)); if (o.gone > 0 && n < GONE) gone[n++].set(o.x, o.z, o.gone); }
      for (; n < GONE; n++) gone[n].z = 0; return; }
    const jump = dt === 0 || Math.hypot(C.x - was.x, C.y - was.y, C.z - was.z) > 2.5, behind = Math.hypot(C.x - hero.x, C.z - hero.z) > 0.7; was.copy(C); let n = 0;
    for (const o of list) { o.d = Math.hypot(o.cx - C.x, o.cz - C.z); const want = o.d < 14 && hides(o, C, hero.x, hero.z, behind, o.gone > 0.5 ? 0.2 : 0) ? 1 : 0; o.gone = jump ? want : clamp(o.gone + clamp(want - o.gone, -dt * 4, dt * 4)); if (o.gone > 0) { if (n < GONE) gone[n++].set(o.x, o.z, o.gone); } }
    for (; n < GONE; n++) gone[n].z = 0;
  } };
}
// How deep a pit is: the gulf's goes right down, a pool's is shallow, so that its fire shows from anywhere beside it.
function pitDeep(floor, x, z) { return roomAt(floor, x, z).type === 'gulf' ? 3.6 : 1.9; }
// The gills overhead: waves of light run out from the stalk. aG: how bright, what it is (0 the skin between, 1 a gill, 2 the rim); aC.x: how far out, 0..1.
// From above only the far side of the rim is there, hanging over the back wall.
function gills(ctx) {
  return ctx.material({ key: 'fgills', uniforms: U, pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG; attribute vec4 aC;\n#endif\n varying vec3 vG; varying float vU;`, vertex: 'vG = aG; vU = aC.x; transformed.y += (fungBreath(uBoss.xy) - 0.95) * 0.34 * vU * vU;',
    fragment: `{ float gv = smoothstep(1.2, 3.0, distance(cameraPosition, vCave)); if (uCut < 0.5) { if (gv < 0.98 && gv <= fungDither(gl_FragCoord.xy)) discard; } else { float back = dot(normalize(vCave.xz - uBoss.xy), -uCam), ga = smoothstep(0.1, 0.45, back) * smoothstep(0.76, 0.93, vU); if (ga < 0.98 && ga <= fungDither(gl_FragCoord.xy)) discard; } }`,      // (a blade at the eye would fill the picture)
    emissive: /* glsl */`vec2 gq = vCave.xz - uBoss.xy; float gd = length(gq), ga2 = atan(gq.y, gq.x), gb = fungBreath(uBoss.xy); vec3 gm = fungA(uBoss.xy).gba, cold = gm * vec3(0.9, 1.45, 1.0) + vec3(0.0, 0.10, 0.06), vio = vec3(0.30, 0.09, 0.95), hot = vec3(1.0, 0.16, 0.42);
      float gw = pow(0.5 + 0.5 * sin(gd * 0.62 - uTimeC * 1.35 + 0.6 * sin(ga2 * 3.0)), 3.0), rib2 = caveNoise(vec2(ga2 * 40.0, gd * 0.35)); vec3 gc = mix(cold, vio, smoothstep(0.12, 0.80, vU)); gc = mix(gc, hot, smoothstep(0.86, 1.0, vU) * 0.75);
      float lum = vG.y < 0.5 ? (0.035 + 0.75 * pow(max(0.0, 1.0 - vU), 3.0)) * (0.55 + 0.45 * rib2) * (0.7 + 0.5 * gw) : vG.y < 1.5 ? vG.x * vG.x * (0.16 + 0.34 * gb + 0.85 * gw) * mix(1.25, 0.85, vU) : 0.05 + vG.x * (0.34 + 0.3 * gb);
      if (vG.y > 1.5) { float rl = ga2 * 128.0, rk = smoothstep(1.4, 0.5, fwidth(rl)); gc = mix(vio * 0.6, hot, vG.x); lum *= mix(1.0, 0.25 + 1.5 * pow(0.5 + 0.5 * sin(rl), 2.0), rk) * (0.75 + 0.5 * caveNoise(vec2(ga2 * 30.0, vCave.y * 1.5))); } float haze = isOrthographic ? 0.0 : 1.0 - exp(-distance(cameraPosition, vCave) * 0.012); totalEmissiveRadiance += mix(gc * lum, vec3(0.03, 0.05, 0.13), haze); diffuseColor.rgb *= (1.0 - haze) * 0.55;` }, { side: THREE.DoubleSide, roughness: 0.55, fog: false });
}
// White threads that run out over the ground from the foot of every trunk, forking as they go; light creeps along them.
function fanGeo(ctx) { const g = ctx.keep(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; }
function fans(ctx) {
  return ctx.material({ key: 'ffan', uniforms: U, pars: `${PARS}\n varying vec4 vL; varying vec3 vHueA;`, vertex: 'vL = vec4(position.xz, 0.0, 1.0);\n#ifdef USE_INSTANCING\n vL.zw = vec2(caveHash(instanceMatrix[3].xz) * 40.0, length(instanceMatrix[0].xyz)); vHueA = fungA(instanceMatrix[3].xz).gba;\n#else\n vHueA = vec3(1.0);\n#endif\n',
    fragment: /* glsl */`float r = length(vL.xy), an = atan(vL.y, vL.x), w = caveNoise(vL.xy * 3.0 + vL.z) * 1.3 + caveNoise(vL.xy * 9.0 + vL.z) * 0.35, px = vL.w * r, ln = 0.0; vec3 fc = caveField(vCave.xz);
      { float d0 = abs(sin(an * 5.0 + w * 2.0 + vL.z)) / 5.0 * px, d1 = abs(sin(an * 11.0 + w * 3.4 + r * 2.0)) / 11.0 * px, d2 = abs(sin(an * 23.0 - w * 5.0 + r * 3.0)) / 23.0 * px, fw = max(0.004, fwidth(vCave.x) + fwidth(vCave.z));
        ln = max(max(smoothstep(0.030 + fw, 0.006, d0), smoothstep(0.022 + fw, 0.004, d1) * smoothstep(0.22, 0.4, r) * 0.8), smoothstep(0.016 + fw, 0.003, d2) * smoothstep(0.45, 0.65, r) * 0.6); }
      float fall = smoothstep(1.0, 0.35, r + (caveNoise(vL.xy * 4.0 + vL.z + 9.0) - 0.5) * 0.7), fan = ln * fall * smoothstep(0.1, 0.4, fc.r) * smoothstep(0.1, 0.5, fc.g) * (1.0 - 0.85 * fungWet(vCave.xz, fc)), fw2 = 0.18 * fall * fall; diffuseColor = vec4(mix(vec3(0.42, 0.44, 0.5), vHueA, 0.25), clamp(fan * 0.85, 0.0, 1.0)); if (diffuseColor.a < 0.01) discard;`,
    emissive: 'totalEmissiveRadiance += vHueA * (0.10 + 0.9 * pow(max(0.0, sin(r * 5.0 - uTimeC * 1.35)), 8.0) + 0.7 * fungNear(vCave.xz, 2.6)) * fungFeet(vCave.xz).x;' }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.8 });
}
// ------------------------------------------------------------------ spores: a cloud that wraps round the eye, turns away from the hero and rises out of the pits
function spores(ctx) {
  const n = ctx.low ? 500 : 1500, B = [30, 7, 30], P = new Float32Array(n * 3), S = new Float32Array(n * 2), r = rng(ctx.floor.seed + 5); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = r() * B[k]; S[i * 2] = r(); S[i * 2 + 1] = r(); }
  const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); const u = { ...ctx.U, ...U, uC: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(...B) }, uPx: { value: 1 }, uWake: { value: 0 } };
  const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `${GL(ctx)}\n attribute vec2 aS; uniform vec3 uC, uB; uniform float uPx, uWake; varying vec3 vC; varying float vA; void main() {
      float t = uTimeC; vec3 p = position + vec3(sin(t * 0.21 + aS.x * 40.0) * 0.9, t * (0.10 + 0.16 * aS.y), cos(t * 0.17 + aS.y * 40.0) * 0.9) + vec3(t * 0.05, 0.0, t * 0.03); vec3 o = uC - uB * 0.5; o.y = -2.5; p = o + mod(p - o, uB);
      vec3 f = caveField(p.xz); vA = smoothstep(0.0, 0.5, f.r) * mix(1.0, smoothstep(0.2, -0.3, f.g), step(p.y, 0.05)); float pitb = smoothstep(0.8, -0.8, f.g);
      vec2 d = p.xz - uHero.xy; float l = length(d) + 0.001, k = exp(-l * l * 0.55) * smoothstep(3.2, 1.5, p.y); p.xz += (d / l * 1.25 + vec2(-d.y, d.x) / l * (0.9 + 0.8 * uWake)) * k; p.y += k * 0.5 * aS.y;
      vA *= smoothstep(-2.5, -1.4, p.y) * smoothstep(4.5, 3.3, p.y) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * (0.6 + aS.x) + aS.y * 30.0), 2.0)) * (1.0 + pitb * 1.6 + k * 1.5) * step(aS.x, 0.42 + pitb * 0.6 + 0.35 * fungB(p.xz).a);
      vC = mix(fungA(p.xz).gba, fungB(p.xz).rgb, max(step(0.72, aS.y), pitb * 0.8)); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float dd = isOrthographic ? 15.0 : max(0.8, -v.z); if (!isOrthographic) vA *= smoothstep(0.5, 2.0, -v.z) * smoothstep(26.0, 12.0, -v.z);
      gl_PointSize = uPx * (0.035 + 0.05 * aS.x * aS.x) / dd * 15.0; }`,
    fragmentShader: 'varying vec3 vC; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(mix(vC, vec3(1.0), 0.25 * a) * (a * a * 1.1 + smoothstep(0.35, 0.0, d)) * vA * 0.8, 1.0); }' }));
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.name = 'cave:spores'; ctx.add(o); let px = 0, pz = 0;
  return { o, update(dt, hero, camera, above) {
    const e = camera.matrixWorld.elements, h = innerHeight * Math.min(2, devicePixelRatio || 1); if (hero) { const v = Math.hypot(hero.x - px, hero.z - pz) / Math.max(dt, 1e-3); px = hero.x; pz = hero.z; u.uWake.value += (clamp(v / 6) - u.uWake.value) * Math.min(1, dt * 4); u.uC.value.set(hero.x - (above ? 0 : e[8] * 9), 0, hero.z - (above ? 0 : e[10] * 9)); }
    u.uPx.value = above ? h / (camera.top - camera.bottom) * 1.25 : h / (2 * Math.tan((camera.fov || 58) * Math.PI / 360) * 15) * 1.1;
  } };
}
for (const [k, f] of Object.entries(view.models)) view.models[k] = ctx => { watch(ctx); return f(ctx); };
// ------------------------------------------------------------------ the parts whose GLSL is long: roof, tops of the rock, the pit
Object.assign(view.surfaces.ceiling, { material: ctx => { flowMaps(ctx); return ctx.material({ surface: 'srfw_stone_smooth', key: 'fceil', uniforms: U, pars: PARS + RELIEF, vertex: 'vWN = normal; vAl = position.xz;',
  // colonies: rosettes of old growth, a few paces across, ring in ring, dimly alight; between them bare vault in folds that catch what comes up from below; in the halls the vein of the way goes along it and forks
  fragment: /* glsl */`float fNear = 1.0; if (!isOrthographic && distance(cameraPosition.xz, uHero.xy) > 0.7) { float wd = distance(cameraPosition, vCave); if (wd < 0.42) discard; fNear = 0.30 + 0.70 * smoothstep(0.5, 3.0, wd); }
    vec2 fq = vCave.xz; float h0 = vaultH(fq), fRel = smoothstep(0.35, 0.06, fwidth(fq.x) + fwidth(fq.y)); vec2 fSl = vec2(vaultH(fq + vec2(0.08, 0.0)) - h0, vaultH(fq + vec2(0.0, 0.08)) - h0) / 0.08 * fRel;
    float cn = caveNoise(fq * 0.6), cm = caveNoise(fq * 2.3 + 8.0); vec4 cv = texture2D(uVein, caveUv(fq)); float cb = cv.a; cb += ((caveNoise(fq * 1.3 + 5.0) - 0.5) * 0.10 + (caveNoise(fq.yx * 3.7) - 0.5) * 0.08) * step(cb, 0.99);
    float colony = smoothstep(0.98, 0.62, cb), cring = pow(0.5 + 0.5 * sin(cb * 20.0 + cm * 1.2), 2.0); diffuseColor.rgb *= (0.6 + 0.6 * cn) * mix(0.16, 0.95, smoothstep(0.0, 0.62, h0)) * mix(0.72, 1.0, smoothstep(0.4, 2.8, caveField(fq).r)) * fNear; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.075, 0.13) * (0.5 + 1.2 * cring), colony * 0.8);
    float cHl = fungHall(fq), cw = (caveNoise(fq * 0.7 + 50.0) - 0.5) * 1.5 + (caveNoise(fq * 2.1) - 0.5) * 0.35, cd = abs(cv.r * 2.5 - 0.3 + cw * 0.8), cw2 = max(0.026, fwidth(fq.x) + fwidth(fq.y)), cCore = smoothstep(cw2, 0.0, cd) * cHl, cLine = (smoothstep(cw2 * 1.4, cw2 * 0.3, cd) + 0.45 * exp(-cd / cw2 * 0.6) + 0.14 * exp(-cd * 4.0) + 0.7 * fungLine(fq * 0.5 + vec2(cw, -cw) * 0.3, 0.013) * smoothstep(2.4, 0.4, cv.r * 2.5)) * cHl;
    // little caps up there like stars, thickest over what is lit
    vec3 cLit = texture2D(uLightC, (fq - uBoxL.xy) * uBoxL.zw).rgb; float cSt = 0.0, cL = max(cLit.r, max(cLit.g, cLit.b)); if (!isOrthographic) { vec2 sq = fq * 1.7, si = floor(sq); float sh = caveHash(si); if (sh > 0.86 - 0.42 * smoothstep(0.2, 1.6, cL)) { float sd = length(fract(sq) - 0.5 - (vec2(caveHash(si + 3.0), caveHash(si + 7.0)) - 0.5) * 0.7) / (0.5 + 0.9 * caveHash(si + 11.0)); cSt = (smoothstep(0.075, 0.03, sd) + 0.16 * exp(-sd * 9.0)) * (0.35 + 0.65 * fungBreath(fq + sh * 40.0)); } }`,
  emissive: TILT('vec3(1.0, 0.0, 0.0)', 'vec3(0.0, 0.0, 1.0)', 'fSl') + 'vec4 cA = fungA(vCave.xz); vec3 cB = fungB(vCave.xz).rgb, cc = mix(cA.gba, cB, smoothstep(0.35, 0.05, cb) * 0.8); float cbr = fungBreath(vCave.xz); totalEmissiveRadiance += (cc * colony * (0.03 + 0.20 * cring * smoothstep(1.0, 0.2, cb) + 0.10 * smoothstep(0.26, 0.0, abs(cb - 0.76)) * (0.3 + 0.7 * cm) + 0.35 * smoothstep(0.22, 0.0, cb)) * (0.45 + 0.65 * cbr) + mix(cA.gba, vec3(1.0), 0.7 * cCore) * cLine * (0.16 + 1.3 * fungPulse(cA.r)) + mix(cA.gba, vec3(1.0), 0.3) * cSt * 0.9) * fNear;',
  light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (texture2D(uLightC, (vCave.xz - uBoxL.xy) * uBoxL.zw).rgb * mix(0.62, 0.38, smoothstep(4.6, 6.5, vCave.y)) + fungA(vCave.xz).gba * 0.15 + fungBurst(vCave) * 1.6);' }); } });
// the tops of the rock from above: moss in soft relief and a few lights in it for some four metres, then nothing
Object.assign(view.surfaces.cap, { material: ctx => ctx.material({ surface: 'srfw_moss', cut: true, cap: true, key: 'fcap', uniforms: U, pars: PARS + RELIEF, fragment: 'float cr = caveField(vCave.xz).r, cd = smoothstep(-4.8, -0.6, cr), ch = vaultH(vCave.xz * 1.15), ce = (vaultH(vCave.xz * 1.15 + uCam * 0.10) - ch) * 6.0; diffuseColor.rgb *= (cd * 0.95 + 0.05) * mix(0.35, 1.25, smoothstep(0.05, 0.6, ch));',
  emissive: 'vec3 cA = fungA(vCave.xz).gba; totalEmissiveRadiance += (vec3(0.016, 0.026, 0.044) + cA * 0.013) * cd * (0.25 + 1.1 * smoothstep(0.05, 0.6, ch)) * clamp(0.7 + ce, 0.15, 2.2); { vec2 q = vCave.xz * 0.9, i = floor(q); float h = caveHash(i), d = length(fract(q) - 0.5 - (vec2(caveHash(i + 3.0), caveHash(i + 7.0)) - 0.5) * 0.7); totalEmissiveRadiance += mix(cA, vec3(1.0), 0.15) * step(0.80, h) * (smoothstep(0.075, 0.02, d) * 0.9 + 0.07 * exp(-d * 9.0)) * smoothstep(-4.4, -1.2, cr) * (0.35 + 0.65 * fungBreath(vCave.xz + h * 40.0)); } { vec2 q = vCave.xz * 0.30 + (vec2(caveNoise(vCave.xz * 0.5), caveNoise(vCave.xz * 0.5 + 30.0)) - 0.5) * 0.7; totalEmissiveRadiance += cA * (fungLine(q, 0.010) * 0.45 + 0.18 * fungLine(q * 2.7 + 8.0, 0.02)) * smoothstep(-5.6, -1.6, cr) * smoothstep(0.1, -0.8, cr) * smoothstep(0.48, 0.70, caveNoise(vCave.xz * 0.16 + 70.0)) * (0.14 + 0.9 * fungPulse(fungA(vCave.xz).r)); }',
  light: '{ reflectedLight.indirectDiffuse *= cd; reflectedLight.directDiffuse *= cd; reflectedLight.directSpecular *= cd; reflectedLight.indirectSpecular *= cd; }' }) });
Object.assign(view.surfaces.pit, { fluid: ctx => ctx.material({ key: 'fpit', uniforms: U, pars: PARS, fragment: 'diffuseColor.rgb = vec3(0.02);',
  emissive: `vec2 q = vCave.xz * 0.5; float t = uTimeC * 0.10; vec2 w = vec2(caveNoise(q + t), caveNoise(q + 20.0 - t)), w2 = vec2(caveNoise(q * 2.3 + w * 3.0 - t), caveNoise(q * 2.3 + 40.0 - w * 3.0 + t)); float n = caveNoise(q * 1.6 + w2 * 2.4), rg = pow(1.0 - abs(2.0 * n - 1.0), 5.0), fine = caveNoise(q * 9.0 + w2 * 4.0);
    vec3 pB = mix(fungB(vCave.xz).rgb, vec3(1.0, 0.12, 0.38), 0.7), hot = vec3(1.0, 0.30, 0.09); float lip = smoothstep(1.2, -0.6, caveField(vCave.xz).g);
    totalEmissiveRadiance += (mix(pB * vec3(0.4, 0.2, 0.7), hot, w2.x) * (0.10 + 0.26 * w2.x * w2.x) + hot * rg * (0.25 + 0.7 * fine * w.y) + fungA(vCave.xz).gba * pow(w.x * w2.y, 4.0) * 1.6 + hot * step(0.93, fine) * 0.5) * (0.55 + 0.6 * lip) * (0.8 + 0.4 * fungBreath(vCave.xz));` }, { vertexColors: false }) });
view.surfaces.pit.material = ctx => ctx.keep(new THREE.MeshBasicMaterial({ visible: false }));      // the build makes smoother ones
// (foot: the rock under a wall, always there; a pit's own side shows only from inside the pit, or its back would glow through the black between rooms)
function pitWall(ctx, foot = false) { return ctx.material({ surface: 'srfw_stone_smooth', key: 'fpitw' + foot, uniforms: U, pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG;\n#endif\n varying float vPd;`, vertex: 'vPd = aG.x;', fragment: (foot ? 'vec2 pe = vec2(0.6, 0.0), pg = vec2(caveField(vCave.xz + pe).r - caveField(vCave.xz - pe).r, caveField(vCave.xz + pe.yx).r - caveField(vCave.xz - pe.yx).r); if (dot(uCut > 0.5 ? uCam : cameraPosition.xz - vCave.xz, pg) < -0.02) discard;\n' : 'vec2 pe = vec2(0.6, 0.0), pg = vec2(caveField(vCave.xz + pe).g - caveField(vCave.xz - pe).g, caveField(vCave.xz + pe.yx).g - caveField(vCave.xz - pe.yx).g); if (caveField(vCave.xz).g > 2.2 || vCave.y < -0.05 && dot(uCut > 0.5 ? uCam : normalize(cameraPosition.xz - vCave.xz), normalize(pg + 1e-4)) > 0.6) discard;\n') + 'float ps = caveNoise(vec2((vCave.x + vCave.z) * 3.0, vCave.y * 1.1)), pt = caveNoise(vec2((vCave.x - vCave.z) * 2.3 + 7.0, vCave.y * 2.6)); diffuseColor.rgb *= 0.4 + 1.0 * smoothstep(0.2, 0.8, ps * 0.5 + pt * 0.5);', light: 'reflectedLight.indirectDiffuse *= 1.0 - 0.9 * vPd; { float dn = clamp(vPd, 0.0, 1.0), pn = caveNoise(vec2(vCave.x + vCave.z, vCave.y * 0.6 - uTimeC * 0.35) * 1.4); reflectedLight.indirectDiffuse += mix(mix(fungB(vCave.xz).rgb, vec3(1.0, 0.16, 0.34), 0.6), vec3(1.0, 0.28, 0.08), dn) * (0.35 + 1.1 * ps * pt) * (dn * dn * (0.55 + 0.8 * pn) + dn * 0.30 + 0.05); reflectedLight.indirectDiffuse += mix(fungB(vCave.xz).rgb, vec3(1.0, 0.24, 0.12), 0.65) * 0.11 * smoothstep(-0.10, 0.0, vCave.y); }' }, { side: THREE.DoubleSide }); }
