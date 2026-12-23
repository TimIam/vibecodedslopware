// Castaway Cay: the garden under the water. Six coral shapes and a sponge, instanced.
import * as THREE from 'three';
import { V, M, hex, curve, tube, lump, nearInstances, rng, TAU, lerp } from './castaway-kit.js';
import { noise2 } from '../../core/util.js';
import { poreMat } from './castaway-tex.js';

function merge(list) { // same layout: position normal uv color, indexed
  const a = { position: [], normal: [], uv: [], color: [] }, idx = []; let n = 0;
  for (const g of list) { for (const k in a) { const s = g.attributes[k]; if (s) for (const x of s.array) a[k].push(x); else for (let i = 0; i < g.attributes.position.count * 3; i++) a[k].push(1); } for (const i of g.index.array) idx.push(i + n); n += g.attributes.position.count; g.dispose(); }
  const o = new THREE.BufferGeometry(); for (const k in a) o.setAttribute(k, new THREE.Float32BufferAttribute(a[k], k === 'uv' ? 2 : 3)); o.setIndex(idx); return o;
}
const paint = (g, f) => { const p = g.attributes.position, c = [], v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.push(...f(v)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
function brain(seed, det = 9) {
  const g = lump(1, seed, { det, amp: 0.13, f: 1.1, flat: 0.72 }), p = g.attributes.position, v = V(), c = [];
  const groove = v => { const w = noise2(v.x * 3 + seed, v.z * 3 + v.y * 2) * 3; return Math.abs(Math.sin((noise2(v.x * 3.1 + seed + w * 0.4, v.y * 3.1 + v.z * 2.3 + 40) * 5 + w) * 6)); };
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = groove(v); v.multiplyScalar(1 + k * 0.035); p.setXYZ(i, v.x, v.y, v.z); const s = (0.5 + 0.5 * k) * lerp(0.55, 1, Math.min(1, v.y + 0.5)); c.push(s, s * (0.92 + 0.08 * k), s * 0.85); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
function staghorn(seed, sides = 5) {
  const r = rng(seed), L = []; const grow = (p, d, len, R, dep) => {
    const e = p.clone().addScaledVector(d, len), mid = p.clone().lerp(e, 0.5).add(V((r() - .5) * .1, 0.03, (r() - .5) * .1)); L.push(tube([p, mid, e], u => R * (1 - u * 0.35), { sides, caps: dep >= 1, rough: 0.12, seed: r() * 90, shade: u => { const t = dep >= 2 ? u : 0; return [0.62 + t * 0.55, 0.6 + t * 0.6, 0.55 + t * 0.7]; } }));
    if (dep < 2) for (let i = 0, n = 3; i < n; i++) grow(p.clone().lerp(e, 0.55 + r() * 0.42), d.clone().multiplyScalar(0.8).add(V((r() - .5) * 1.5, 0.35 + r() * .4, (r() - .5) * 1.5)).normalize(), len * (0.6 + r() * .25), R * 0.72, dep + 1);
  };
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r(); grow(V(Math.cos(a) * 0.18, -0.1, Math.sin(a) * 0.18), V(Math.cos(a) * 0.8, 0.9 + r() * 0.5, Math.sin(a) * 0.8).normalize(), 0.42, 0.055, 0); } return merge(L);
}
function table(seed) {
  const r = rng(seed), L = [tube(curve([[0, -0.2, 0], [0.03, 0.2, 0], [0, 0.46, 0.02]], 5), u => 0.13 + u * u * 0.22, { sides: 9, rough: 0.2, shade: () => 0.5 })], N = 34, R = 4, pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const a = (i % N) / N * TAU, u = j / R, e = 0.85 + 0.28 * noise2(Math.cos(a) * 2 + seed, Math.sin(a) * 2) + (u > 0.9 ? 0.05 * Math.sin(a * 17) : 0), x = Math.cos(a) * u * e, z = Math.sin(a) * u * e; pos.push(x, 0.44 + u * u * 0.12 + 0.03 * noise2(x * 9, z * 9), z); uv.push(x * 2.5, z * 2.5); const c = 0.6 + 0.5 * u ** 4 + 0.12 * noise2(x * 12, z * 12); col.push(c, c, c); }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); L.push(g);
  for (let i = 0; i < 42; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.86, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.44 + d * d * 0.12; L.push(tube([V(x, y, z), V(x + (r() - .5) * .03, y + 0.07 + r() * 0.05, z + (r() - .5) * .03)], u => 0.022 - u * 0.01, { sides: 4, caps: false, shade: u => 0.75 + u * 0.4 })); } return merge(L);
}
function fan(seed) {
  const r = rng(seed), L = [], grow = (x, y, a, len, R, d) => { const p = [V(x, y, 0)]; for (let i = 0; i < 4; i++) { a += (r() - .5) * .3; x += Math.sin(a) * len / 4; y += Math.cos(a) * len / 4; p.push(V(x, y, Math.sin(x * 4 + seed) * 0.07)); } L.push(tube(d > 2 ? [p[0], p[2], p[4]] : p, R, { sides: 3, caps: false, shade: () => 0.7 + d * 0.09 })); if (d < 5) { grow(x, y, a - 0.28 - r() * .25, len * .82, R * .72, d + 1); grow(x, y, a + 0.28 + r() * .25, len * .82, R * .72, d + 1); if (d < 3) grow(p[2].x, p[2].y, a + (r() < .5 ? -0.7 : 0.7), len * .7, R * .6, d + 2); } };
  grow(0, -0.05, 0, 0.27, 0.026, 0); return merge(L);
}
function sponge(seed, sides = 10) {
  const r = rng(seed), L = []; for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * 0.25, h = 0.5 + r() * 0.6, x = Math.cos(a) * d, z = Math.sin(a) * d, lx = Math.cos(a) * 0.25, p = [V(x, -0.1, z), V(x + lx * .3, h * .4, z), V(x + lx * .8, h * .85, z), V(x + lx, h, z), V(x + lx, h - 0.04, z), V(x + lx * .7, h * .55, z)]; L.push(tube(p, u => u > 0.7 ? 0.045 : 0.06 + u * 0.05, { sides, rough: 0.12, seed: i, caps: false, shade: u => u > 0.7 ? 0.25 : 0.7 + u * 0.4 })); } return merge(L);
}
const boulder = (s, det = 4) => paint(lump(1, s, { det, amp: 0.4, f: 1.6, flat: 0.62 }), v => { const k = 0.62 + 0.38 * noise2(v.x * 5 + 3, v.z * 5 + v.y * 4); return [k, k * 0.94, k * 0.82]; });

export function buildReef(group, heightAt, shoreR) {
  const r = rng(808), G = { b1: brain(1), b2: brain(7), s1: staghorn(3), s2: staghorn(12), t1: table(5), f1: fan(6), f2: fan(9), sp: sponge(4), r1: boulder(2), r2: boulder(5) };
  // the ring round the cay is only ever seen through metres of water: simpler shapes, in two halves so that the one
  // behind you is not drawn
  const low = { b1: brain(1, 4), b2: brain(7, 4), s1: staghorn(3, 3), s2: staghorn(12, 3), sp: sponge(4, 6), r1: boulder(2, 2), r2: boulder(5, 2) }, out = {};
  for (const k in G) out[k] = [];
  let ring = false;
  const C = { b: [0xc9a24e, 0x9fae5a, 0xc58a5a, 0x8f9a72], s: [0xd9a05a, 0x6f8fd0, 0xe0c08a, 0xb98ad0], t: [0x8fae7a, 0xc79a6a, 0xa88ab8], f: [0x9a4fa8, 0xc8487a, 0xd8883a], p: [0xe0863a, 0xd9c23e, 0xb55aa8], r: [0xb9ab90, 0x9d9680, 0xcab99a] }, pick = a => hex(a[Math.floor(r() * a.length)]).map(x => x * (0.5 + r() * 0.3));
  const put = (k, c, x, z, s, sink = 0.12, tilt = 0.25) => { const y = heightAt(x, z), top = y + s * 0.9; if (y > -0.55) return; if (top > -0.18) s *= Math.max(0.3, (-0.18 - y) / (s * 0.9)); const key = ring ? k + (z > 4 ? '-n' : '-s') : k; (out[key] ||= []).push({ m: M(x, y - s * sink, z, (r() - .5) * tilt, r() * TAU, (r() - .5) * tilt, [s, s * (0.85 + r() * .3), s]), c }); };
  const head = (x, z, R) => { // one bommie: a rock core crowded with growth
    for (let i = 0; i < 4 * R; i++) { const a = r() * TAU, d = r() * R * 0.6; put(r() < .5 ? 'r1' : 'r2', pick(C.r), x + Math.cos(a) * d, z + Math.sin(a) * d, 0.35 + r() * 0.5, 0.2, 0.5); }
    for (let i = 0; i < 9 * R; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, q = r(), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (q < .3) put(r() < .5 ? 'b1' : 'b2', pick(C.b), px, pz, 0.18 + r() * r() * 0.6); else if (q < .56) put(r() < .5 ? 's1' : 's2', pick(C.s), px, pz, 0.4 + r() * 0.5, 0.02); else if (q < .7) put('t1', pick(C.t), px, pz, 0.4 + r() * 0.5, 0); else if (q < .87) put(r() < .5 ? 'f1' : 'f2', pick(C.f), px, pz, 0.35 + r() * 0.35, 0, 0.15); else put('sp', pick(C.p), px, pz, 0.4 + r() * 0.35, 0); }
  };
  // two gardens you look down on from the jetty, then a broken ring round the cay
  for (const [x, z, R] of [[3.7, 30.6, 1.7], [-3.9, 33.5, 2.1], [4.6, 36.6, 1.8], [-4.3, 39.6, 1.6], [3.4, 27.4, 1.0], [-3.1, 28.6, 0.9]]) head(x, z, R);
  ring = true;
  for (let i = 0; i < 18; i++) { const a = 0.42 + i / 18 * (TAU - 0.84) + (r() - .5) * .16, d = shoreR(a) + 7 + r() * 13; head(Math.sin(a) * d, Math.cos(a) * d, 0.9 + r() * 1.7); }
  for (let i = 0; i < 90; i++) { const a = r() * TAU, d = shoreR(a) + 4 + r() * 18; put(r() < .5 ? 'r1' : 'r2', pick(C.r), Math.sin(a) * d, Math.cos(a) * d, 0.08 + r() * r() * 0.35, 0.3, 0.8); }
  const mat = poreMat(), pick2 = []; for (const k in out) if (out[k].length) { const [shape, half] = k.split('-'); pick2.push(nearInstances(group, (half && low[shape]) || G[shape], mat, out[k], { cast: false, layer: 1, name: 'reef-' + k, low: half ? null : low[shape], near: 13, far: shape[0] === 'r' ? 42 : 34 })); }
  return cam => { for (const f of pick2) f(cam); };
}
