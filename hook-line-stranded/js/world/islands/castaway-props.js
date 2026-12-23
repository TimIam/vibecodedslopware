// Castaway Cay: jetty, whalebone arch, Bev's stall, the wreck, the camp and all the small salvage.
import * as THREE from 'three';
import { V, M, hex, curve, loft, board, tube, ropeLine, wrap, coil, lathe, lump, sheet, instances, rng, clamp, lerp, TAU } from './castaway-kit.js';
import { woodMat, paintMat, ropeMat, poreMat, boneMat, netMat, thatchMat, tinMat, awningTex, signTex, signMat, share, cache } from './castaway-tex.js';
import { noise2, smooth } from '../../core/util.js';

const PI = Math.PI;
export const GREY = [1.0, 0.98, 0.95], WARM = [0.92, 0.74, 0.55], DARK = [0.5, 0.41, 0.33];
export const PAINTS = [0xe8e0cc, 0x2f8f93, 0xc8523a, 0xe2ae45, 0x3c6f9e, 0x7fb7a4, 0xd9806a].map(hex);
const vary = (c, r, a = 0.16) => { const k = 1 + (r() - 0.5) * 2 * a; return [c[0] * k, c[1] * k * (1 + (r() - 0.5) * 0.05), c[2] * k * (1 + (r() - 0.5) * 0.08)]; };
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export function mats(ctx) {
  const S = ctx.surfaces, vc = { vertexColors: true };
  return {
    wood: woodMat(), paint: paintMat(), rope: ropeMat(), pore: poreMat(), net: netMat(),
    rust: S.get('rust', vc), iron: S.get('iron', vc), brass: S.get('brass', vc), canvas: S.get('canvas', { ...vc, side: THREE.DoubleSide }), rock: S.get('rock', vc),
    glass: once('m-glass', () => share(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.55, roughness: 0.06, metalness: 0, envMapIntensity: 1.6, side: THREE.DoubleSide }))),
    gloss: once('m-gloss', () => share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }))),
    matte: once('m-matte', () => share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }))),
  };
}

// ---------- small things ----------
export function barrel(b, m, at, h = 0.85, R = 0.29, tint = WARM) {
  b.push(at); const p = [], N = 9; for (let i = 0; i <= N; i++) { const u = i / N; p.push(V(0, u * h, 0)); }
  const bulge = u => R * (0.82 + 0.18 * Math.sin(u * PI));
  b.add(m.wood, tube(p, bulge, { sides: 18, rough: 0.02, seed: 3, uvw: 4, shade: (u, a) => (0.72 + 0.28 * Math.abs(Math.sin(a * 9))) * (u < 0.05 || u > 0.95 ? 0.7 : 1), caps: false }), null, tint);
  b.add(m.wood, lathe([[0, h - 0.04], [R * 0.78, h - 0.04]], 18), M(), [tint[0] * 0.7, tint[1] * 0.7, tint[2] * 0.7]);
  for (const u of [0.1, 0.27, 0.73, 0.9]) { const r = bulge(u) + 0.004; b.add(m.rust, lathe([[r, u * h - 0.02], [r + 0.007, u * h - 0.016], [r + 0.007, u * h + 0.016], [r, u * h + 0.02]], 22), null, [0.3, 0.37, 0.42]); }
  b.pop();
}
export function crate(b, m, at, w = 0.6, h = 0.4, d = 0.42, seed = 1, tint = WARM) {
  const r = rng(seed); b.push(at); const n = Math.max(2, Math.round(h / 0.13));
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * h / n, bw = h / n - 0.012; for (const s of [-1, 1]) { b.add(m.wood, board(w, bw, 0.018, { seed: seed + i * 5 + s }), M(0, y, s * d / 2, PI / 2, 0, (r() - 0.5) * 0.03), vary(tint, r)); b.add(m.wood, board(d, bw, 0.018, { seed: seed + i * 7 + s }), M(s * w / 2, y, 0, PI / 2, PI / 2, 0), vary(tint, r)); } }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(m.wood, board(h + 0.03, 0.045, 0.045, { seed: seed + x + z * 3 }), M(x * (w / 2 - 0.03), h / 2, z * (d / 2 - 0.03), 0, 0, PI / 2), vary(tint, r));
  b.add(m.wood, board(w - 0.03, d - 0.03, 0.02, { seed }), M(0, 0.03, 0), vary(DARK, r)); b.pop();
}
export function buoy(b, m, at, c1, c2, s = 1) { // foam pot float on a stick
  b.push(at).push(M(0, 0, 0, 0, 0, 0, s));
  const p = [[0.0, -0.17], [0.05, -0.17], [0.075, -0.13], [0.08, -0.05]], q = [[0.08, -0.05], [0.082, 0.05]], w = [[0.082, 0.05], [0.074, 0.12], [0.045, 0.165], [0, 0.17]];
  b.add(m.matte, lathe(p, 14), null, c1); b.add(m.matte, lathe(q, 14), null, c2); b.add(m.matte, lathe(w, 14), null, c1);
  b.add(m.wood, tube([V(0, -0.3, 0), V(0, 0, 0), V(0, 0.27, 0)], 0.013, { sides: 6 }), null, WARM); b.pop().pop();
}
export function glassFloat(b, m, at, R = 0.12, c = 0x4fb59a) {
  b.push(at); b.add(m.glass, new THREE.SphereGeometry(R, 18, 14), null, hex(c));
  for (let k = 0; k < 3; k++) { const p = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU; p.push(V(Math.cos(a) * R * 1.03, Math.sin(a) * R * 1.03, 0)); } b.add(m.rope, tube(p, 0.006, { sides: 5, rope: true, caps: false }), M(0, 0, 0, 0, k * PI / 3, 0)); }
  const e = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU; e.push(V(Math.cos(a) * R * 1.03, 0, Math.sin(a) * R * 1.03)); } b.add(m.rope, tube(e, 0.006, { sides: 5, rope: true, caps: false })); b.pop();
}
export function bottle(b, m, at, c = 0x4f8f5a, note = false) {
  b.push(at); b.add(m.glass, lathe([[0, 0.0], [0.036, 0], [0.04, 0.012], [0.04, 0.15], [0.034, 0.185], [0.016, 0.215], [0.014, 0.27], [0.018, 0.272], [0.018, 0.285], [0.013, 0.286]], 16), null, hex(c));
  b.add(m.wood, lathe([[0.012, 0.262], [0.013, 0.305], [0, 0.307]], 10), null, WARM);
  if (note) { b.add(m.matte, tube([V(0.004, 0.02, 0), V(0, 0.1, 0.004), V(-0.004, 0.17, 0)], 0.02, { sides: 9 }), null, hex(0xf1e2ba)); b.add(m.matte, lathe([[0.0215, 0.085], [0.0215, 0.1]], 10), null, hex(0xa8342c)); }
  b.pop();
}
export function lantern(b, m, at) {
  b.push(at); b.add(m.rust, lathe([[0, 0], [0.075, 0], [0.08, 0.02], [0.07, 0.05], [0.045, 0.06], [0.045, 0.075]], 14)); b.add(m.glass, lathe([[0.045, 0.07], [0.062, 0.12], [0.055, 0.17], [0.036, 0.2]], 14), null, hex(0xf4e7c4));
  b.add(m.rust, lathe([[0.045, 0.2], [0.05, 0.215], [0.03, 0.245], [0.03, 0.26], [0, 0.262]], 14)); for (const s of [-1, 1]) b.add(m.rust, tube(curve([[s * 0.07, 0.04, 0], [s * 0.085, 0.12, 0], [s * 0.05, 0.215, 0]], 6), 0.005, { sides: 5 }));
  b.add(m.rust, tube(curve([[-0.05, 0.22, 0], [-0.05, 0.31, 0], [0, 0.35, 0], [0.05, 0.31, 0], [0.05, 0.22, 0]], 12), 0.0035, { sides: 5 })); b.pop();
}
export function crabPot(b, m, at) {
  b.push(at); const L = 0.8, W = 0.24;
  for (let i = 0; i < 4; i++) { const x = (i / 3 - 0.5) * L; b.add(m.wood, tube(curve([[x, 0, -W], [x, 0.24, -W * 0.98], [x, 0.4, 0], [x, 0.24, W * 0.98], [x, 0, W]], 14), 0.013, { sides: 6, rough: 0.1 }), null, WARM); }
  for (let i = 0; i < 9; i++) { const a = i / 8 * PI, z = -Math.cos(a) * W * 1.05, y = Math.sin(a) ** 0.8 * 0.4 + 0.015; b.add(m.wood, board(L + 0.05, 0.035, 0.012, { seed: 60 + i }), M(0, y, z, PI / 2 - a, 0, 0), GREY); }
  for (const s of [-1, 1]) b.add(m.net, sheet((u, v) => { const a = u * PI, k = 1 - v * 0.96; return V(s * L / 2 - s * v * 0.1, Math.sin(a) ** 0.8 * 0.4 * k + v * 0.12, -Math.cos(a) * W * k); }, 14, 3), null, hex(0x3d6b52));
  for (let i = 0; i < 5; i++) b.add(m.wood, board(L, 0.05, 0.012, { seed: 80 + i }), M(0, 0.01, (i / 4 - 0.5) * W * 1.8), GREY); b.pop();
}
export function starfishGeo() { // 5 arms, domed, with a fine row of bumps; ~unit radius
  const N = 50, R = 7, pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
    const a = i / N * TAU, u = j / R, arm = Math.abs(Math.cos(a * 2.5)) ** 1.5, r = u * (0.26 + 0.74 * arm), bend = 0.13 * u * u * Math.sin(Math.round(a / TAU * 5) * 2.4), x = Math.cos(a + bend) * r, z = Math.sin(a + bend) * r, e = 1 - u ** 3;
    const ridge = arm > 0.97 ? 0.03 : 0; pos.push(x, (0.17 * (1 - r * 0.72) + ridge) * e + 0.005 + (i + j) % 2 * 0.012 * e, z); uv.push(x * 1.2, z * 1.2); const c = 0.72 + 0.28 * (ridge ? 1.3 : e); col.push(c, c, c);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function scallopGeo() {
  const N = 32, R = 5, pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const a = (i / N - 0.5) * 2.5, u = j / R, r = u * (1 + 0.03 * Math.cos(a * 17.5)), x = Math.sin(a) * r, z = Math.cos(a) * r - 0.4, y = 0.34 * Math.sin(Math.min(1, u * 1.04) * PI * 0.88 + 0.25) * Math.cos(a * 0.8) + Math.cos(a * 17.5) * 0.028 * u; pos.push(x, y, z); uv.push(x, z); const c = 0.78 + 0.13 * Math.cos(a * 17.5) + 0.1 * Math.sin(u * 19); col.push(c, c * (0.93 - 0.1 * Math.sin(u * 19)), c * (0.88 - 0.13 * Math.sin(u * 19))); }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function conchGeo() { // a whorled spire with a flared lip, along X
  const n = 60, p = []; for (let i = 0; i <= n; i++) { const u = i / n, a = u * TAU * 4.2, r = 0.42 * u ** 1.7; p.push(V(-0.95 + 1.25 * u ** 0.85, Math.sin(a) * r, Math.cos(a) * r)); }
  return tube(p, u => 0.03 + 0.42 * u ** 1.6 * (u > 0.93 ? 1 + (u - 0.93) * 5 : 1), { sides: 10, rough: 0.04, shade: (u, a) => { const s = 0.82 + 0.18 * Math.sin(a * 5 + u * 40); return u > 0.95 ? [1, 0.7, 0.62] : [s, s * 0.88, s * 0.74]; } });
}
export function coconutGeo(n = 10, sides = 11) { return tube(Array.from({ length: n }, (_, i) => V(0, (i / (n - 1) - 0.5) * 1.1, 0)), u => 0.5 * Math.sin(clamp(u, 0.03, 0.97) * PI) ** 0.62, { sides, rough: 0.05, shade: (u, a) => (0.8 + 0.2 * Math.cos(a * 3)) * (0.86 + 0.14 * Math.sin(a * 31)) }); }

// ---------- jetty ----------
export const JETTY = [{ z0: 17.4, z1: 28.6, x0: 0, x1: 0.35, w: 2.1, y: 1.08 }, { z0: 28.5, z1: 38.6, x0: 0.35, x1: -0.15, w: 2.0, y: 1.0 }, { z0: 38.5, z1: 43.6, x0: -0.1, x1: -0.1, w: 4.4, y: 1.06 }].map(s => ({ ...s, yaw: Math.atan2(s.x1 - s.x0, s.z1 - s.z0), l: Math.hypot(s.x1 - s.x0, s.z1 - s.z0), x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 }));
export function buildJetty(b, m, heightAt, barnacles) {
  const r = rng(42), wet = p => { const k = smooth(0.75, 0.05, p.y), g = smooth(0.35, -0.3, p.y) * smooth(-3, -0.4, p.y); return [lerp(1, 0.42, k), lerp(1, 0.42, k) + g * 0.12, lerp(1, 0.36, k)]; };
  const feet = []; // every post standing in the jetty, so the walker cannot pass through one
  const post = (x, z, top, R, lean = 0.05, ropeTurns = 0) => {
    feet.push({ x, z, r: R });
    const gy = Math.min(heightAt(x, z), 0.8) - 0.7, lx = (r() - 0.5) * lean * 2, lz = (r() - 0.5) * lean * 2, n = 14, p = []; for (let i = 0; i <= n; i++) { const u = i / n, y = lerp(gy, top, u), k = (y - 1) * 1; p.push(V(x + lx * k + Math.sin(u * 5 + x) * 0.02, y, z + lz * k)); }
    const s = r() * 100; b.add(m.wood, tube(p, u => R * (u > 0.985 ? 0.86 : 1.06 - u * 0.1), { sides: 11, rough: 0.1, seed: s, fr: 1.2, uvw: 1 }), null, vary([0.86, 0.8, 0.72], r), wet);
    if (ropeTurns) b.add(m.rope, wrap(R * 1.02, 0, ropeTurns, 0.021, s), M(x + lx * 0.25, 1.2, z + lz * 0.25), [0.95, 0.9, 0.82]);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, y = -0.55 + r() * r() * 1.0, k = 0.012 + r() * 0.022; if (heightAt(x, z) > -0.3) break; barnacles.push({ m: M(x + lx * (y - 1) + Math.cos(a) * R * 1.03, y, z + lz * (y - 1) + Math.sin(a) * R * 1.03, 0, -a, -PI / 2, k), c: [0.62 + r() * 0.2, 0.6 + r() * 0.16, 0.52 + r() * 0.12] }); }
    return V(x + lx * (top - 1), top, z + lz * (top - 1));
  };
  const tops = [];
  JETTY.forEach((s, si) => {
    b.push(M(s.x, 0, s.z, 0, s.yaw, 0));
    for (const e of si === 2 ? [-1.7, -0.6, 0.6, 1.7] : [-0.72, 0.72]) b.add(m.wood, tube(curve([[e, s.y - 0.17, -s.l / 2 - 0.1], [e + 0.03, s.y - 0.19, 0], [e - 0.02, s.y - 0.17, s.l / 2 + 0.1]], 16), 0.075, { sides: 8, rough: 0.12, seed: si + e }), null, DARK);
    let z = -s.l / 2 + 0.02, i = 0;
    while (z < s.l / 2 - 0.05) {
      const w = 0.13 + r() * 0.1, gone = si < 2 && z > -s.l / 2 + 0.6 && r() < 0.045, half = si < 2 && !gone && r() < 0.045;
      if (!gone) {
        const over = r() * 0.24 - 0.04, L = half ? s.w * (0.55 + r() * 0.15) : s.w + over, side = half ? (r() < 0.5 ? -1 : 1) * (s.w - L) / 2 : (r() - 0.5) * 0.12, fresh = r() < 0.07, painted = r() < 0.045;
        b.add(painted ? m.paint : m.wood, board(L, w, 0.045, { seed: si * 200 + i, warp: 1.3, rag: half ? 3.5 : 1.1, n: 6 }), M(side, s.y - 0.028 + (r() - 0.5) * 0.02, z + w / 2, (r() - 0.5) * 0.05, (r() - 0.5) * 0.06, (r() - 0.5) * 0.014), painted ? PAINTS[Math.floor(r() * 7)] : vary(fresh ? [1.05, 0.8, 0.56] : lerpC(GREY, [0.78, 0.69, 0.6], r()), r, 0.2));
        for (const e of si === 2 ? [-1.7, 1.7] : [-0.72, 0.72]) if (Math.abs(e - side) < L / 2 - 0.05) for (const q of [0.3, 0.7]) b.add(m.rust, lathe([[0.009, 0], [0.007, 0.004], [0, 0.005]], 6), M(e + (r() - 0.5) * 0.03, s.y - 0.004 + 0.002, z + w * q), [0.6, 0.5, 0.45]);
      }
      z += w + 0.008 + r() * 0.022; i++;
    }
    b.pop();
  });
  const cx = z => z < 28.5 ? lerp(0, 0.35, (z - 17.4) / 11.2) : lerp(0.35, -0.15, (z - 28.5) / 10.1);
  for (let z = 19.6, i = 0; z < 38; z += 2.95 + (r() - 0.5) * 0.7, i++) for (const s of [-1, 1]) { const tall = (i + (s > 0)) % 2 === 0; tops.push({ s, p: post(cx(z) + s * 1.16, z + (r() - 0.5) * 0.3, tall ? 1.95 + r() * 0.3 : 1.22 + r() * 0.35, 0.105 + r() * 0.03, 0.06, tall ? 4 + Math.floor(r() * 4) : r() < 0.4 ? 3 : 0) }); }
  const end = [[-2.32, 38.9, 1.5], [2.12, 38.9, 1.35], [-2.34, 41.2, 1.3], [2.14, 41.4, 2.25], [-2.3, 43.55, 2.0], [2.12, 43.55, 1.55], [0, 43.75, 1.25]].map(([x, z, t]) => post(x, z, t, 0.135, 0.04, 6));
  // sagging rope handrail on the left-hand side, one side only: nobody finished the other
  const L = tops.filter(t => t.s > 0 && t.p.y > 1.7).map(t => t.p); for (let i = 0; i < L.length - 1; i++) b.add(m.rope, ropeLine(V(L[i].x, L[i].y - 0.22, L[i].z), V(L[i + 1].x, L[i + 1].y - 0.22, L[i + 1].z), 0.24, 0.02, 18));
  // the shore end: two stubs driven into the sand and a sill across them
  for (const s of [-1, 1]) { const g = heightAt(s * 0.8, 17.62); b.add(m.wood, tube([V(s * 0.8, g - 0.5, 17.62), V(s * 0.81, g + 0.2, 17.6), V(s * 0.8, 0.94, 17.62)], 0.1, { sides: 10, rough: 0.14, seed: 70 + s, fr: 1.2 }), null, [0.8, 0.72, 0.62]); }
  b.add(m.wood, tube(curve([[-1.22, 0.86, 17.62], [0, 0.85, 17.6], [1.18, 0.87, 17.63]], 8), 0.085, { sides: 9, rough: 0.13, seed: 74 }), null, DARK);
  // cross bracing under the deck
  for (const z of [27.4, 33.3]) for (const s of [-1, 1]) b.add(m.wood, board(2.9, 0.12, 0.04, { seed: z + s }), M(cx(z), 0.25, z + s * 0.12, PI / 2, 0, s * 0.52), DARK, wet);
  return { end, cx, feet };
}
export const lerpC = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
export function jettyDressing(b, m, group, end) {
  const y = 1.075; lantern(b, m, M(2.02, 1.72, 41.4)); b.add(m.rust, tube(curve([[2.14, 2.12, 41.4], [2.05, 2.16, 41.4], [2.02, 2.07, 41.4]], 6), 0.008, { sides: 5 }));
  crabPot(b, m, M(-1.65, y, 39.6, 0, 1.35, 0)); crabPot(b, m, M(-1.62, y + 0.41, 39.55, 0.02, 1.1, 0.05));
  b.add(m.rope, coil(0.2, 0.022, 5), M(1.5, y, 42.9)); b.add(m.rope, coil(0.15, 0.018, 4, 2), M(-0.78, 1.05, 26.6));
  // tin bucket
  b.push(M(1.62, y, 39.7)); b.add(m.iron, lathe([[0, 0.01], [0.11, 0], [0.12, 0.02], [0.155, 0.27], [0.165, 0.275], [0.16, 0.285], [0.148, 0.27], [0.112, 0.03], [0, 0.03]], 20)); b.add(m.iron, tube(curve([[-0.155, 0.27, 0], [-0.12, 0.2, 0.13], [0, 0.17, 0.19], [0.12, 0.2, 0.13], [0.155, 0.27, 0]], 12), 0.005, { sides: 5 })); b.pop();
  // an upturned crate to sit on while the kettle does nothing
  crate(b, m, M(-1.5, y, 42.6, 0, 0.3, 0), 0.52, 0.38, 0.42, 9);
  buoy(b, m, M(-2.42, 1.42, 43.42, 0.1, 0, 0.2), PAINTS[2], PAINTS[0], 1.15); buoy(b, m, M(-2.34, 1.28, 43.38, -0.1, 0, -0.15), PAINTS[3], PAINTS[1], 1.05); buoy(b, m, M(1.02, 1.42, 25.35, 0.1, 0, 0.15), PAINTS[1], PAINTS[0]);
  // oar leaning on the far post
  b.add(m.wood, tube([V(0, 0, 0), V(0, 0.9, 0), V(0, 1.7, 0)], 0.02, { sides: 7 }), M(1.95, y, 43.2, 0.12, 0, -0.1), WARM); b.add(m.paint, board(0.62, 0.15, 0.022, { seed: 5, taper: 0.25 }), M(2.12, y + 1.95, 43.42, 0.12, PI / 2, PI / 2 - 0.1), PAINTS[2]);
  // net heaped over the edge
  b.add(m.net, scaleUV(sheet((u, v) => { const x = lerp(-1.9, -2.55, Math.min(1, u * 1.6)), out = Math.max(0, u - 0.55); return V(x - Math.sin(v * 9) * 0.04 - out * 0.15, u < 0.55 ? y + 0.05 + 0.13 * Math.sin(u * 5) * (0.6 + 0.4 * Math.sin(v * 13)) : y + 0.05 - out * 2.4 * (0.75 + 0.25 * Math.sin(v * 7)), 40.6 + v * 2 + Math.sin(u * 8) * 0.08); }, 16, 20), 9, 14), null, hex(0x4d7f6a));
}
export const scaleUV = (g, su, sv = su) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const a = u.getX(i), c = u.getY(i); u.setXY(i, a * su + (noise2(a * 5, c * 5) - 0.5) * 1.6, c * sv + (noise2(a * 5 + 9, c * 4) - 0.5) * 1.6 - Math.sin(a * PI) * 0.6); } return g; };

// a beach stone: soft lopsided shape, dark where it sits
const rockLump = (k, seed) => { const g = lump(k, seed, { det: 4, amp: 0.4, f: 0.8, flat: 0.74 }), p = g.attributes.position, u = g.attributes.uv, c = []; for (let i = 0; i < p.count; i++) { u.setXY(i, u.getX(i) * 2.6 + seed * 0.37, u.getY(i) * 2.6); const q = lerp(0.5, 1.05, smooth(-0.5, 0.35, p.getY(i) / k)); c.push(q, q, q); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
// ---------- whale jawbone arch over the head of the jetty ----------
export function buildArch(b, m, group, heightAt, z = 16.4) {
  const y0 = heightAt(0, z), shade = (u, a) => { const k = 0.86 + 0.14 * Math.sin(a * 2 + u * 9), d = smooth(0.14, 0, u); return [k * lerp(1, 0.72, d), k * lerp(0.95, 0.62, d), k * lerp(0.84, 0.48, d)]; };
  for (const s of [-1, 1]) {
    const p = curve([[s * 1.75, -0.7, 0.05], [s * 2.0, 0.5, 0], [s * 2.02, 1.8, -0.06], [s * 1.62, 3.2, -0.05], [s * 0.86, 4.25, 0.02], [s * (s > 0 ? -0.18 : 0.05), 4.78 + s * 0.09, s * 0.12]], 44);
    b.add(boneMat(), tube(p, u => 0.215 - 0.13 * u + 0.05 * Math.exp(-(((u - 0.16) * 9) ** 2)), { sides: 14, rough: 0.13, seed: 4 + s, flat: 0.68, uvw: 3, fr: 1.4, shade }), M(0, y0, z), [1.12, 1.06, 0.95]);
  }
  const knot = []; for (let i = 0; i <= 90; i++) { const a = i / 14 * TAU; knot.push(V((i / 90 - 0.5) * 0.36, 4.71 + Math.sin(a) * (0.17 + (i % 3) * 0.004), Math.cos(a) * 0.2)); } b.add(m.rope, tube(knot, 0.022, { sides: 6, rope: true }), M(0, y0, z));
  // hung with floats, bottles and shells
  const hang = (x, y, len) => b.add(m.rope, ropeLine(V(x, y, 0), V(x + 0.01, y - len, 0), 0, 0.007, 3), M(0, y0, z));
  hang(-1.12, 3.92, 0.5); glassFloat(b, m, M(-1.11, y0 + 3.28, z), 0.15, 0x54b8a4); hang(-0.62, 4.4, 0.95); glassFloat(b, m, M(-0.61, y0 + 3.36, z), 0.1, 0xd8a24a);
  hang(1.02, 4.02, 0.4); glassFloat(b, m, M(1.03, y0 + 3.5, z), 0.125, 0x5f9fd0); hang(1.4, 3.5, 0.55); bottle(b, m, M(1.41, y0 + 2.67, z), 0x5a9a63);
  // name board
  b.push(M(0.03, y0 + 3.52, z, 0, 0, 0.035)); b.add(m.wood, board(1.5, 0.36, 0.045, { seed: 71, rag: 2.6, warp: 0.4 }), M(0, 0, 0, PI / 2, 0, 0), [0.8, 0.66, 0.5]); b.add(m.wood, board(1.05, 0.2, 0.035, { seed: 72, rag: 2 }), M(0.08, -0.31, 0, PI / 2, 0, -0.05), GREY);
  for (const s of [-1, 1]) { b.add(m.rope, ropeLine(V(s * 0.5, 0.16, 0), V(s * 0.42, 0.98 - (s > 0 ? 0 : 0.02), 0), 0, 0.011, 4)); b.add(m.rope, ropeLine(V(s * 0.38, -0.1, 0.0), V(s * 0.38, -0.24, 0), 0, 0.009, 3)); }
  b.pop();
  const sg = new THREE.Group(); sg.position.set(0.03, y0 + 3.52, z); sg.rotation.set(0, PI, 0); const t = new THREE.Group(); t.rotation.z = -0.035; sg.add(t);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.35), signMat(signTex('arch', 1024, 252, [{ t: 'CASTAWAY CAY', y: 0.52, s: 0.6 }], '#fbf3dc'))); pl.position.z = 0.038;
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.2), signMat(signTex('arch2', 512, 108, [{ t: 'population', x: 0.38, y: 0.5, s: 0.56 }, { t: '1', x: 0.75, y: 0.5, s: 0.66, strike: '#b8392a' }, { t: '2', x: 0.88, y: 0.48, s: 0.76, color: '#b8392a' }], '#2c2620'))); p2.position.set(-0.08, -0.31, 0.036); p2.rotation.z = 0.05; t.add(pl, p2); group.add(sg);
  const q = rng(61); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + q() * 0.4, d = 0.27 + q() * 0.12, k = 0.07 + q() * 0.075, x = s * 1.93 + Math.cos(a) * d, zz = z + Math.sin(a) * d; b.add(m.rock, rockLump(k, i + s * 20), M(x, heightAt(x, zz) + k * 0.16, zz, 0, q() * 6, 0), vary([0.86, 0.8, 0.7], q, 0.25)); }
  return [{ x: -1.95, z, r: 0.3 }, { x: 1.95, z, r: 0.3 }];
}

// ---------- Barnacle Bev's stall (local space: customers stand at +Z) ----------
export function buildStall(b, m, group, at, seedGround = () => 0) {
  const r = rng(9), root = new THREE.Group(); root.applyMatrix4(at); group.add(root); b.push(at);
  const G = (x, z) => seedGround(x, z);
  const posts = [[-1.85, 1.02, 2.72], [1.82, 1.05, 2.62], [-1.8, -1.05, 2.25], [1.85, -1.0, 2.32]];
  posts.forEach(([x, z, h], i) => { b.add(m.wood, tube(curve([[x, -0.6, z], [x + 0.05, h * 0.35, z - 0.04], [x - 0.04, h * 0.7, z + 0.03], [x, h + 0.16, z]], 18), u => 0.085 - u * 0.022, { sides: 9, rough: 0.2, seed: 20 + i }), null, GREY, p => 1); b.add(m.rope, wrap(0.07, h - 0.13, 5, 0.014, i), M(x, 0, z)); });
  const beam = (a, c, R = 0.05, s = 1) => b.add(m.wood, tube(curve([a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + 0.05, (a[2] + c[2]) / 2 + 0.03], c], 12), R, { sides: 8, rough: 0.22, seed: s }), null, GREY);
  beam([-2.2, 2.7, 1.04], [2.2, 2.6, 1.06], 0.055, 31); beam([-2.15, 2.24, -1.04], [2.15, 2.3, -1.0], 0.05, 32); beam([-1.85, 2.76, 1.3], [-1.82, 2.2, -1.3], 0.045, 33); beam([1.84, 2.66, 1.3], [1.86, 2.27, -1.3], 0.045, 34); beam([0, 2.7, 1.3], [0.05, 2.26, -1.3], 0.04, 35);
  // awning: sags between the beams, droops over the front in tatty scallops
  const aw = new THREE.MeshStandardMaterial({ map: awningTex('bev', '#e9dfc6', '#3f9698'), side: THREE.DoubleSide, roughness: 0.95 });
  aw.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (gl_FrontFacing ? 0.0 : 0.30);'); }; aw.customProgramCacheKey = () => 'castaway-awning';
  const awn = new THREE.Mesh(sheet((u, v) => { const x = (u - 0.5) * 4.6, k = Math.min(1, v / 0.84), z = lerp(-1.45, 1.5, k), side = Math.min(Math.abs(x + 1.84), Math.abs(x), Math.abs(x - 1.84)), sag = 0.13 * Math.sin(Math.min(1, side / 0.92) * PI / 2) * Math.sin(k * PI) + 0.02 * Math.sin(u * 31 + k * 5); let y = lerp(2.27, 2.79, k) - sag, zz = z; if (v > 0.84) { const d = (v - 0.84) / 0.16, sc = 0.62 + 0.38 * Math.abs(Math.sin(u * 11 * PI)); y -= d * 0.3 * sc; zz += 0.09 * Math.sin(d * 2) + 0.035 * Math.sin(u * 40) * d; } return V(x + 0.03 * Math.sin(v * 9), y, zz); }, 88, 30), aw); awn.castShadow = awn.receiveShadow = true; root.add(awn);
  // back wall: whatever washed up
  for (let i = 0, x = -1.75; x < 1.7; i++) { const w = 0.14 + r() * 0.13, h = 1.5 + r() * 0.55, pa = r() < 0.62; if (r() > 0.06) b.add(pa ? m.paint : m.wood, board(h, w, 0.026, { seed: 300 + i, rag: 1.6 }), M(x + w / 2, h / 2 + 0.02, -1.1 + (r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.06, PI / 2 + (r() - 0.5) * 0.035).multiply(M(0, 0, 0, PI / 2, 0, 0)), pa ? vary(PAINTS[Math.floor(r() * 7)], r) : vary(GREY, r)); x += w + 0.012; }
  for (const y of [0.98, 1.5]) { b.add(m.wood, board(3.3, 0.27, 0.035, { seed: y * 100 }), M(0, y, -0.93, 0, 0, (r() - 0.5) * 0.02), WARM); for (const x of [-1.2, 1.2]) b.add(m.wood, board(0.24, 0.04, 0.04, { seed: x * 9 }), M(x, y - 0.08, -0.95, 0.7, PI / 2, 0), DARK); }
  // shelf goods
  const jar = (x, y, z, c, s = 1) => { b.add(m.glass, lathe([[0, 0], [0.05, 0], [0.055, 0.01], [0.055, 0.12], [0.042, 0.14], [0.042, 0.15]], 14), M(x, y, z, 0, 0, 0, s), hex(0xd8efe6)); b.add(m.matte, lathe([[0, 0.006], [0.047, 0.006], [0.047, 0.03 + r() * 0.07], [0.02, 0.09], [0, 0.085]], 10), M(x, y, z, 0, 0, 0, s), hex(c)); b.add(m.rust, lathe([[0.046, 0.146], [0.048, 0.165], [0, 0.168]], 14), M(x, y, z, 0, 0, 0, s)); };
  [[-1.4, 0xb5483a], [-1.22, 0x6b4a2e], [-1.05, 0xd98f3c], [0.75, 0x7a8f3c], [0.95, 0xc06a80]].forEach(([x, c]) => jar(x, 1.0, -0.92 + r() * 0.06, c, 1 + r() * 0.3));
  for (let i = 0; i < 5; i++) bottle(b, m, M(-0.75 + i * 0.12, 1.0, -0.93 + r() * 0.05, 0, 0, 0, 0.8 + r() * 0.35), [0x4f8f5a, 0x8a5a2a, 0x6fb0b8, 0x3f7f86, 0xb9c9a0][i]);
  crate(b, m, M(0.3, 1.0, -0.93), 0.4, 0.16, 0.22, 44); for (let i = 0; i < 6; i++) b.add(m.gloss, new THREE.SphereGeometry(0.035, 10, 8), M(0.16 + i * 0.056, 1.15 + (i % 2) * 0.03, -0.93 + (i % 3 - 1) * 0.04), PAINTS[i]);
  for (let i = 0; i < 6; i++) { // labelled tins, two of them stacked
    const up = i > 3, k = i % 4, R = 0.052, at = M(up ? 0.64 + (i - 4) * 0.34 : 0.5 + i * 0.14 + (i > 1) * 0.06, 1.522 + up * 0.137, -0.92 + (r() - 0.5) * 0.05, 0, 2.6 + r() * 1.1, up ? 0.02 : 0);
    for (const h of [0, PI]) { const g = new THREE.LatheGeometry([new THREE.Vector2(R, 0.012), new THREE.Vector2(R, 0.124)], 9, h, PI), u = g.attributes.uv; for (let q = 0; q < u.count; q++) u.setXY(q, (k + u.getX(q)) / 4, u.getY(q)); b.add(tinMat(), g, at, [0.95, 0.93, 0.9]); }
    b.add(m.iron, lathe([[0, 0.004], [R + 0.003, 0], [R + 0.004, 0.006], [R, 0.013]], 18), at, [0.7, 0.68, 0.66]); b.add(m.iron, lathe([[R, 0.123], [R + 0.004, 0.13], [R + 0.002, 0.135], [R - 0.005, 0.131], [0.02, 0.128], [0, 0.129]], 18), at, [0.7, 0.68, 0.66]);
  }
  conchs(b, m, [[-0.35, 1.6, -0.9, 0.13], [-1.0, 1.58, -0.92, 0.1]]); glassFloat(b, m, M(-1.42, 1.63, -0.92), 0.115, 0x4fae9a); glassFloat(b, m, M(-0.7, 1.6, -0.9), 0.08, 0xcf8a3a);
  // counter: a hatch cover on two barrels, skirt of salvaged planking
  barrel(b, m, M(-1.18, -0.02, 0.72, 0, 0.5, 0), 0.9, 0.32); barrel(b, m, M(1.2, -0.02, 0.7, 0, 1.5, 0), 0.9, 0.32);
  for (let i = 0; i < 4; i++) b.add(m.wood, board(3.3 + r() * 0.25, 0.175, 0.055, { seed: 400 + i, warp: 0.5, rag: 1.5 }), M((r() - 0.5) * 0.1, 0.925 + r() * 0.008, 0.44 + i * 0.185), vary(WARM, r));
  for (let i = 0, x = -0.82; x < 0.78; i++) { const w = 0.15 + r() * 0.08, h = 0.76 + r() * 0.1; b.add(m.paint, board(h, w, 0.024, { seed: 420 + i, rag: 1.6 }), M(x + w / 2, 0.9 - h / 2, 0.93 + r() * 0.012, 0, 0, PI / 2 + (r() - 0.5) * 0.05).multiply(M(0, 0, 0, PI / 2, 0, 0)), vary(PAINTS[[1, 0, 1, 5, 0, 4, 1, 2, 0][i % 9]], r)); x += w + 0.012; }
  // on the counter: scale, lure tray, bell, conch
  b.push(M(-1.05, 0.955, 0.68)); b.add(m.brass, lathe([[0, 0], [0.1, 0], [0.1, 0.02], [0.03, 0.035], [0.022, 0.05], [0.018, 0.3], [0.03, 0.32], [0, 0.35]], 16)); b.add(m.brass, tube(curve([[-0.24, 0.3, 0], [0, 0.325, 0], [0.24, 0.27, 0]], 8), 0.009, { sides: 6 }));
  for (const [s, y] of [[-1, 0.3], [1, 0.27]]) { b.add(m.brass, lathe([[0, y - 0.22], [0.06, y - 0.215], [0.1, y - 0.19], [0.104, y - 0.188]], 18), M(s * 0.24, 0, 0)); for (let k = 0; k < 3; k++) { const a = k * TAU / 3; b.add(m.brass, tube([V(s * 0.24, y, 0), V(s * 0.24 + Math.cos(a) * 0.1, y - 0.19, Math.sin(a) * 0.1)], 0.0025, { sides: 4 })); } } b.pop();
  crate(b, m, M(0.62, 0.955, 0.7, 0, -0.12, 0), 0.62, 0.07, 0.34, 51); for (let i = 0; i < 15; i++) { const x = 0.38 + (i % 5) * 0.12, z = 0.6 + Math.floor(i / 5) * 0.095, c = PAINTS[(i * 3 + 1) % 7]; b.add(m.gloss, lathe([[0, -0.045], [0.012, -0.03], [0.017, 0], [0.01, 0.03], [0, 0.04]], 9), M(x, 1.0, z, PI / 2, r() * 3, 0), c); b.add(m.gloss, new THREE.SphereGeometry(0.0125, 7, 6), M(x + 0.01, 1.005, z + 0.02), [1, 1, 1]); }
  conchs(b, m, [[1.38, 1.03, 0.62, 0.15]]); b.add(m.brass, lathe([[0.06, 0], [0.055, 0.015], [0.035, 0.05], [0.02, 0.062], [0.008, 0.066], [0.01, 0.08], [0, 0.085]], 16), M(-0.42, 0.957, 0.82));
  // hanging from the front beam
  for (const [x, c, d, l] of [[-1.5, 2, 0, 0.34], [-1.32, 3, 1, 0.22], [1.36, 1, 0, 0.26], [1.52, 0, 2, 0.42]]) { b.add(m.rope, ropeLine(V(x, 2.62, 1.1), V(x, 2.62 - l + 0.26, 1.12), 0, 0.007, 3)); buoy(b, m, M(x, 2.62 - l, 1.12, 0.03, 0, 0.05), PAINTS[c], PAINTS[d]); }
  lantern(b, m, M(0.95, 2.18, 1.02));
  // net with floats draped down the left side
  b.add(m.net, scaleUV(sheet((u, v) => V(-1.98 - 0.12 * Math.sin(v * 3) - 0.05 * Math.sin(u * 11), lerp(2.4 + u * 0.3, 0.55 + 0.3 * Math.sin(u * 5), v), lerp(-1.1, 1.0, u) + 0.07 * Math.sin(v * 8)), 22, 22), 13, 12), null, hex(0x7d7552));
  glassFloat(b, m, M(-2.12, 1.55, 0.25), 0.13, 0x59b7b0); glassFloat(b, m, M(-2.1, 1.12, -0.35), 0.1, 0xd29a46); glassFloat(b, m, M(-2.1, 0.98, 0.55), 0.115, 0x6da7cf);
  // rods in a barrel, ship's wheel, ring buoy, pots
  barrel(b, m, M(2.32, 0, 0.75), 0.62, 0.23, DARK); for (let i = 0; i < 6; i++) { const a = i * 1.1, L = 1.9 + r() * 0.7; b.add(m.wood, tube([V(0, 0.1, 0), V(Math.cos(a) * 0.12, L * 0.5, Math.sin(a) * 0.12), V(Math.cos(a) * 0.3, L, Math.sin(a) * 0.3)], u => 0.013 - u * 0.009, { sides: 6 }), M(2.32, 0, 0.75), vary([0.85, 0.55, 0.3], r, 0.3)); b.add(m.matte, tube([V(0, 0.55, 0), V(Math.cos(a) * 0.05, 0.86, Math.sin(a) * 0.05)], 0.018, { sides: 7 }), M(2.32, 0, 0.75), PAINTS[i]); }
  b.push(M(2.05, 1.55, 0.02, 0, PI / 2, 0.2)); const rim = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU; rim.push(V(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0)); } b.add(m.wood, tube(rim, 0.03, { sides: 8, caps: false }), null, [0.75, 0.45, 0.26]); b.add(m.brass, lathe([[0, -0.03], [0.06, -0.03], [0.06, 0.03], [0, 0.04]], 14), M(0, 0, 0, PI / 2, 0, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = Math.cos(a), s = Math.sin(a); b.add(m.wood, tube([V(c * 0.05, s * 0.05, 0), V(c * 0.2, s * 0.2, 0), V(c * 0.33, s * 0.33, 0), V(c * 0.4, s * 0.4, 0), V(c * 0.45, s * 0.45, 0)], u => 0.013 + 0.008 * Math.sin(u * 12), { sides: 7 }), null, [0.8, 0.5, 0.3]); } b.pop();
  crabPot(b, m, M(-2.6, 0, 0.5, 0, 0.35, 0)); crabPot(b, m, M(-2.62, 0.4, 0.46, 0, 0.2, 0.02)); crabPot(b, m, M(-2.55, 0, -0.35, 0, -0.1, 0));
  crate(b, m, M(1.75, 0, 1.75, 0, -0.5, 0), 0.62, 0.32, 0.45, 77);
  // sign, hung from the front edge of the awning
  b.push(M(-0.05, 2.62, 1.66, -0.05, 0, -0.03)); b.add(m.wood, board(2.3, 0.47, 0.05, { seed: 500, rag: 3, warp: 0.4 }), M(0, 0, 0, PI / 2, 0, 0), [0.62, 0.46, 0.33]); b.add(m.wood, board(1.35, 0.19, 0.03, { seed: 501, rag: 2 }), M(0.2, -0.35, 0, PI / 2, 0, 0.03), GREY); for (const s of [-1, 1]) { b.add(m.rope, ropeLine(V(s * 0.85, 0.2, 0), V(s * 0.85, 0.3, -0.45), 0, 0.012, 3)); b.add(m.rope, ropeLine(V(0.2 + s * 0.5, -0.12, 0), V(0.2 + s * 0.5, -0.32, 0), 0, 0.008, 3)); } b.pop();
  const s1 = new THREE.Group(); s1.position.set(-0.05, 2.62, 1.66); s1.rotation.set(-0.05, 0, -0.03, 'YXZ'); root.add(s1);
  const a1 = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.46), signMat(signTex('bev', 1024, 220, [{ t: 'BARNACLE BEV', y: 0.52, s: 0.66 }], '#ffe9b8'))); a1.position.z = 0.042; const a2 = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.18), signMat(signTex('bev2', 768, 112, [{ t: 'tackle · bait · advice', y: 0.5, s: 0.6 }], '#2a3f46'))); a2.position.set(0.2, -0.35, 0.034); a2.rotation.z = 0.03; s1.add(a1, a2);
  // string of paper-thin flags out to a palm
  b.pop(); return root;
}
const conchs = (b, m, l) => l.forEach(([x, y, z, s], i) => b.add(m.pore, conchGeo(), M(x, y - s * 0.12, z, 0.2, i * 2 + 0.6, 0.1, s), [1, 0.86, 0.74]));

// ---------- the wreck ----------
const Lh = 5.4, bt = t => t < 0.45 ? lerp(0.7, 0.98, smooth(-0.1, 0.45, t)) : 0.98 * Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.555) ** 2.3)), sheer = t => 0.76 + 0.62 * (t - 0.38) ** 2, keel = t => t > 0.78 ? (t - 0.78) ** 2 * 7 : 0;
const hull = (t, u, s, off = 0) => { const a = u * PI / 2, h = sheer(t) - keel(t), x = (bt(t) * Math.sin(a) ** 0.72 + off * Math.sin(a)) * s, y = keel(t) + h * (1 - Math.cos(a)) ** 0.82 - off * Math.cos(a); return V(x, y, (t - 0.5) * Lh + (t > 0.75 ? (t - 0.75) * u * 0.7 : 0)); };
export function buildWreck(b, m, group, at) {
  const r = rng(1234), NS = 7; b.push(at);
  const strake = (s, i, t0, t1, rag) => {
    const n = Math.max(4, Math.ceil((t1 - t0) * 26)), sec = [], u0 = i / NS - 0.012, u1 = (i + 1) / NS + 0.02, jag = [0, 1, 2, 3].map(() => (r() - 0.5) * 0.05 * rag), jag2 = [0, 1, 2, 3].map(() => (r() - 0.5) * 0.05 * rag);
    for (let k = 0; k <= n; k++) { const t = lerp(t0, t1, k / n), e = q => k === 0 && t0 > 0.02 ? jag[q] : k === n && t1 < 0.98 ? jag2[q] : 0, uu = Math.max(0.0, u0); sec.push([hull(t + e(0), uu, s, 0.03), hull(t + e(1), u1, s, 0.008), hull(t + e(2), u1, s, -0.014), hull(t + e(3), uu, s, 0.008)]); }
    const top = i >= 5, c = i === 6 ? PAINTS[2] : top ? PAINTS[0] : i >= 3 ? PAINTS[1] : hex(0x7d3b2c); b.add(m.paint, loft(sec, { uv0: [i * 0.7 + s, i * 1.3], shade: (u, q) => q === 0 || q === 1 ? 1 : 0.5 }), null, vary(c, r, 0.1), p => 1);
  };
  for (const s of [-1, 1]) for (let i = 0; i < NS; i++) {
    if (s > 0 && i >= 1 && i <= 4) { const a = 0.36 + r() * 0.07 - (i === 2) * 0.05, e = 0.56 + r() * 0.08 + (i === 3) * 0.06; strake(s, i, 0, a, 3); strake(s, i, e, 1, 3); }
    else if (s > 0 && i === 6) strake(s, i, 0, 0.7, 3); else if (s < 0 && i === 5) { strake(s, i, 0, 0.6, 2); strake(s, i, 0.67, 1, 2); } else strake(s, i, 0, 1, 1);
  }
  for (let k = 0; k < 11; k++) { const t = 0.08 + k * 0.078; for (const s of [-1, 1]) { const p = [], e = s > 0 && k > 3 && k < 7 ? 0.62 + r() * 0.3 : 1.0; for (let i = 0; i <= 10; i++) p.push(hull(t, i / 10 * e, s, -0.045)); b.add(m.wood, tube(p, 0.024, { sides: 6, rough: 0.12, seed: k }), null, [0.7, 0.58, 0.46]); } }
  { const p = []; for (let i = 0; i <= 26; i++) { const t = i / 26; p.push(V(0, keel(t) - 0.05, (t - 0.5) * Lh)); } const e = p.at(-1); p.push(V(0, e.y + 0.3, e.z + 0.1), V(0, sheer(1) + 0.22, e.z + 0.2)); b.add(m.wood, tube(p, 0.055, { sides: 8, rough: 0.1 }), null, [0.75, 0.6, 0.46]); }
  for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 24; i++) p.push(hull(i / 24 * (s > 0 ? 0.71 : 1), 1, s, 0.012).add(V(0, 0.015, 0))); b.add(m.wood, tube(p, 0.034, { sides: 7, rough: 0.12, seed: s }), null, [0.95, 0.78, 0.58]); }
  // transom with her name on it
  for (let i = 0; i < 5; i++) { const y0 = i * 0.165, w = u => { let x = 0; for (let q = 0; q <= 24; q++) { const h = hull(0, q / 24, 1); if (h.y <= u + 0.01) x = h.x; } return x; }, W = Math.max(0.2, w(y0 + 0.1)); b.add(m.paint, board(W * 2, 0.16, 0.035, { seed: 600 + i, rag: 0.4, warp: 0.2 }), M(0, y0 + 0.09, -Lh / 2 - 0.005, PI / 2, 0, 0), vary(i > 2 ? PAINTS[0] : PAINTS[1], r, 0.08)); }
  for (const [t, y] of [[0.2, 0.5], [0.72, 0.56]]) { const w = hull(t, 0.72, 1).x; b.add(m.wood, board(w * 2, 0.25, 0.035, { seed: t * 100 }), M(0, y, (t - 0.5) * Lh), WARM); }
  // stump of the mast and what is left of it, sail still tied on
  b.add(m.wood, tube([V(0, 0.05, 0.95), V(0.01, 0.8, 0.95), V(0.03, 1.5, 0.96), V(0.09, 1.72, 0.95)], u => u > 0.95 ? 0.02 : 0.06, { sides: 9, rough: 0.12 }), null, [1, 0.78, 0.55]);
  const mast = curve([[0.12, 1.42, 0.95], [1.15, 0.98, 0.4], [2.7, 0.3, -0.55], [3.5, 0.02, -1.05]], 16); b.add(m.wood, tube(mast, u => 0.055 - u * 0.018, { sides: 9, rough: 0.1 }), null, [1, 0.8, 0.58]);
  const boom = V(0, 0, 0), sail = sheet((u, v) => { const i = Math.min(15.99, (0.08 + u * 0.88) * 16), a = mast[Math.floor(i)].clone().lerp(mast[Math.floor(i) + 1], i % 1), d = v * (2.0 - u * 1.15), g = 0.05 + 0.06 * Math.sin(u * 14) * Math.sin(v * 7); a.y -= 0.05; const y = Math.max(a.y - d * 1.05 + 0.02 * Math.sin(u * 30), g + 0.02), fl = Math.max(0, d - Math.max(0, a.y) * 0.95); a.x += -0.05 * v + fl * 0.35 + 0.05 * Math.sin(u * 17 + v * 3) * v; a.z += -fl * 0.85 + 0.09 * Math.sin(u * 13) * v; a.y = y; return a; }, 40, 26);
  const sm = new THREE.Mesh(sail, new THREE.MeshStandardMaterial({ map: awningTex('sail', '#efe6cf', '#e8dcc0'), side: THREE.DoubleSide, roughness: 1 })); sm.castShadow = sm.receiveShadow = true; const sg = new THREE.Group(); sg.applyMatrix4(at); sg.add(sm); group.add(sg);
  b.add(m.rope, tube(curve([[0.06, 1.6, 0.95], [0.5, 0.9, 1.5], [0.35, 0.62, 2.2], [0, 0.9, 2.85]], 20), 0.013, { sides: 6, rope: true })); b.add(m.rope, coil(0.17, 0.018, 4, 3), M(0.1, 0.14, -0.9));
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.3), signMat(signTex('wreck', 768, 176, [{ t: 'Probably Fine', y: 0.5, s: 0.62 }], '#23393f'))); nm.position.set(0, 0.63, -Lh / 2 - 0.028); nm.rotation.y = PI; sg.add(nm); b.pop();
}

// ---------- the camp ----------
// Courses of dried fronds, lowest first, each lying on the one below, bent over the ridge and held down with poles.
function thatchRoof(b, m, root, r) {
  const pos = [], uv = [], col = [], idx = [], TOP = V(0, 2.03, 0.74), D = V(0, -0.69, -0.724), N = V(0, 0.724, -0.69), P = V();
  const course = (o, along, down, out, w, l, { nu = 26, nv = 4, lift = 0.085, tint = 1, flip = 1, droop = 0 } = {}) => {
    const base = pos.length / 3, u0 = r() * 9, s0 = r() * 50;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, x = (u - 0.5) * w, wave = noise2(s0 + u * w * 2.6, v * 1.4) - 0.5, tuft = noise2(s0 + 30 + u * w * 5.5, 2) - 0.5;
      P.copy(o).addScaledVector(along, x).addScaledVector(down, v * l * (1 + tuft * 0.34) - 0.04).addScaledVector(out, 0.02 + v * lift + wave * 0.055 * (0.4 + v) + tuft * 0.05 * v * v); P.y -= droop * v * v + Math.abs(u - 0.5) ** 3 * 0.16;
      pos.push(P.x, P.y, P.z); uv.push(u0 + flip * x / 1.15, 1 - v);
      const k = tint * lerp(0.62, 1.34, smooth(0.05, 0.75, v)) * (0.96 + 0.5 * wave); col.push(k, k * 0.985, k * 0.96);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, c = a + nu + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  };
  const X = V(1, 0, 0), at = s => TOP.clone().addScaledVector(D, s);
  for (let i = 8; i >= 0; i--) course(at(0.02 + i * 0.285), X, D, N, 3.55 + (r() - 0.5) * 0.16, 0.8, { flip: i % 2 ? 1 : -1, tint: 0.88 + r() * 0.2 });
  // stray fronds splayed past the two edges, so that the roof does not end in a ruled line
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const a = -s * (0.06 + r() * 0.24), al = X.clone().applyAxisAngle(N, a), dn = D.clone().applyAxisAngle(N, a); course(at(0.04 + i * 0.2).add(V(s * (1.6 + r() * 0.1), 0, 0)), al, dn, N, 0.24 + r() * 0.14, 0.5 + r() * 0.24, { nu: 3, nv: 3, lift: 0.04 + r() * 0.05, tint: 0.8 + r() * 0.3, droop: 0.06 }); }
  // the ridge: a last course folded forward over the pole
  course(TOP.clone().add(V(0, 0.05, -0.05)), X, V(0, -0.86, 0.5).normalize(), V(0, 0.5, 0.86).normalize(), 3.6, 0.5, { flip: -1, tint: 1.02, droop: 0.05 });
  course(TOP.clone().add(V(0, 0.06, 0.0)), X, D, N, 3.6, 0.62, { tint: 1.06 });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Mesh(g, thatchMat()); o.castShadow = o.receiveShadow = true; o.name = 'thatch'; root.add(o);
  for (const [s, e] of [[0.34, 0.03], [1.28, -0.04], [2.2, 0.05]]) { // poles across, lashed through to the rafters
    const p = at(s).addScaledVector(N, 0.13), pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8 - 0.5; pts.push(p.clone().add(V(u * 3.7, e * u * 2 + Math.sin(i * 1.7 + s) * 0.012, 0))); }
    b.add(m.wood, tube(pts, u => 0.026 - u * 0.008, { sides: 7, rough: 0.2, seed: s * 9 }), null, vary(GREY, r));
    for (const x of [-1.2, -0.05, 1.1]) b.add(m.rope, wrap(0.03, -0.035, 4, 0.009, x * 7), M(p.x + x, p.y + e * x / 1.85, p.z, 0, 0, PI / 2), [0.95, 0.88, 0.76]);
  }
}
export function buildCamp(b, m, group, ctx, at, fireAt) {
  const r = rng(55); b.push(at); const root = new THREE.Group(); root.applyMatrix4(at); group.add(root);
  // lean-to (opens toward +Z)
  for (const s of [-1, 1]) { b.add(m.wood, tube(curve([[s * 1.35, -0.4, 0.62], [s * 1.3, 0.9, 0.6], [s * 1.24, 2.0, 0.55]], 12), 0.055, { sides: 8, rough: 0.25, seed: 5 + s }), null, GREY); b.add(m.rope, wrap(0.055, 1.72, 5, 0.013), M(s * 1.26, 0, 0.56)); }
  b.add(m.wood, tube(curve([[-1.75, 1.8, 0.56], [0, 1.9, 0.58], [1.75, 1.84, 0.54]], 14), 0.05, { sides: 8, rough: 0.25, seed: 8 }), null, GREY);
  for (let i = 0; i < 8; i++) { const x = -1.5 + i * 0.43 + (r() - 0.5) * 0.1; b.add(m.wood, tube(curve([[x, 2.02 + r() * 0.08, 0.76], [x + 0.03, 0.83, -0.45], [x + (r() - 0.5) * 0.2, -0.22, -1.55]], 10), 0.03 + r() * 0.012, { sides: 7, rough: 0.25, seed: 10 + i }), null, vary(WARM, r)); }
  thatchRoof(b, m, root, r);
  // bed: folded sail on a drift of leaves, tally marks on a plank, chest
  const bed = new THREE.Mesh(sheet((u, v) => V((u - 0.5) * 1.9 + 0.03 * Math.sin(v * 9), 0.12 + 0.05 * Math.sin(u * 9 + v * 4) * Math.sin(v * PI) + (u > 0.82 ? 0.12 * Math.sin((u - 0.82) / 0.18 * PI) : 0) - 0.14 * (Math.abs(v - 0.5) * 2) ** 6, -0.45 + (v - 0.5) * 0.85 + 0.03 * Math.sin(u * 12)), 34, 18), new THREE.MeshStandardMaterial({ map: awningTex('bed', '#c9b48a', '#a4553f'), roughness: 1, side: THREE.DoubleSide })); bed.receiveShadow = true; root.add(bed);
  crate(b, m, M(1.05, 0, 0.1, 0, 0.3, 0), 0.5, 0.34, 0.38, 5); lantern(b, m, M(1.02, 0.36, 0.1)); bottle(b, m, M(1.2, 0.35, 0.16), 0x6fae9a);
  b.push(M(-1.12, 1.2, 0.68, 0, 0.1, 0.05)); b.add(m.wood, board(0.8, 0.34, 0.03, { seed: 88, rag: 2 }), M(0, 0, 0, PI / 2, 0, 0), GREY); b.pop();
  const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.31), signMat(signTex('tally', 512, 220, [{ t: 'IIII IIII II', y: 0.34, s: 0.34 }, { t: 'days (lost count)', y: 0.75, s: 0.22 }], '#2b231c'))); tl.position.set(-1.12, 1.2, 0.705); tl.rotation.set(0, 0.1, 0.05); root.add(tl); b.pop();
  // fire
  b.push(fireAt); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + r() * 0.2, s = 0.13 + r() * 0.06; b.add(m.rock, rockLump(s, i + 3), M(Math.cos(a) * 0.52, 0.05, Math.sin(a) * 0.52, 0, r() * 6, 0), vary([0.82, 0.78, 0.72], r), null); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, L = 0.42; b.add(m.wood, tube(curve([[Math.cos(a) * L, 0.03, Math.sin(a) * L], [Math.cos(a) * L * 0.5, 0.13, Math.sin(a) * L * 0.5], [Math.cos(a + 0.3) * 0.05, 0.3 + r() * 0.08, Math.sin(a + 0.3) * 0.05]], 8), 0.042, { sides: 8, rough: 0.25, seed: i + 40, shade: u => lerp(0.75, 0.05, smooth(0.15, 0.6, u)) }), null, WARM); }
  b.add(m.matte, lathe([[0.46, 0.0], [0.36, 0.025], [0.15, 0.05], [0, 0.055]].reverse(), 24), M(), hex(0x4a4540));
  // spit with a kettle
  for (const s of [-1, 1]) { b.add(m.wood, tube(curve([[s * 0.8, -0.2, 0], [s * 0.78, 0.5, 0], [s * 0.76, 0.98, 0]], 8), 0.028, { sides: 7, rough: 0.2 }), null, GREY); b.add(m.wood, tube([V(s * 0.77, 0.82, 0), V(s * 0.82, 0.95, 0.03), V(s * 0.88, 1.06, 0.05)], 0.02, { sides: 6 }), null, GREY); } b.add(m.wood, tube([V(-1.0, 0.94, 0), V(0, 0.92, 0.01), V(1.0, 0.95, 0)], 0.022, { sides: 7, rough: 0.15 }), null, WARM);
  b.push(M(0.05, 0.5, 0)); b.add(m.iron, lathe([[0, 0], [0.085, 0], [0.108, 0.01], [0.122, 0.034], [0.127, 0.066], [0.122, 0.1], [0.106, 0.13], [0.08, 0.152], [0.054, 0.163], [0.055, 0.17], [0.035, 0.178], [0.013, 0.183], [0.011, 0.191], [0.019, 0.2], [0.015, 0.21], [0, 0.213]], 26), null, [0.35, 0.33, 0.32]); b.add(m.iron, tube(curve([[0.11, 0.06, 0], [0.17, 0.1, 0], [0.2, 0.16, 0]], 6), u => 0.02 - u * 0.009, { sides: 7 }), null, [0.35, 0.33, 0.32]); b.add(m.rust, tube(curve([[-0.09, 0.13, 0], [-0.07, 0.3, 0], [0, 0.42, 0], [0.07, 0.3, 0], [0.09, 0.13, 0]], 12), 0.005, { sides: 5 })); b.pop(); b.pop();
  // log seats
}
