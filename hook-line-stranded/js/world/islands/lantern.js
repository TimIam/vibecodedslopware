// Lantern Harbor: a stone harbour town climbing a hill at dusk. Quay plaza and canal below, three terraces of tiled
// houses above, a red gate and a bell pavilion on top; a stone-and-timber pier into the bay, a breakwater with a
// lighthouse whose lamp is one giant paper lantern, and Mei Tanabe's night-market stall under a lit koi.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, lerp, smooth, fbm, noise2 } from '../../core/util.js';
import { ISLAND_BY_ID } from '../../data/islands.js';
import { createVendor } from '../../characters/vendors.js';
import { createBoat } from '../../sea/boats.js';
import { createKit, windowTexture, clothTexture, shopTexture, glazeTexture, bannerTexture } from './lantern_kit.js';
import { house, gate, pavilion, lighthouse, slope, ridge, win, TIMBER, RED, STONE, TILE, AMBER, GOLD, EMBER, CREAM, JADE } from './lantern_houses.js';
import { createLanterns, lampPost, stoneLantern, crate, barrel, jar, basket, coil, netPile, dryRack, bench, bollard, meiStall, canopyTexture, koiLantern, koiTexture, sampan, fishTexture, banner, parasol, strawCask, cart } from './lantern_props.js';

const QY = 1.35, T1 = 4.65, T2 = 8.2, T3 = 10.9, PY = 1.2, MY = 1.6;
const LH = { x: 27.5, z: 51 };                    // lighthouse
const SX = 0.82, SY = 0.93; // the stall is drawn a little large and scaled to Mei
const STALL = { x: -10.6, z: 29.2, yaw: 2.02 };   // Mei
const moleLine = [[31, 31], [34.2, 37], [33.8, 43], [31, 48], [LH.x, LH.z]];
function offsetPath(line, w, endR) { // closed polygon around a path, round at its far end
  const c = new THREE.CatmullRomCurve3(line.map(p => new THREE.Vector3(p[0], 0, p[1]))), n = 12, L = [], Rr = [];
  for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), t = c.getTangent(i / n); L.push([p.x + t.z * w, p.z - t.x * w]); Rr.push([p.x - t.z * w, p.z + t.x * w]); }
  const e = line[line.length - 1], end = [], a0 = Math.atan2(L[n - 1][1] - e[1], L[n - 1][0] - e[0]), a1 = Math.atan2(Rr[n - 1][1] - e[1], Rr[n - 1][0] - e[0]);
  let d = a1 - a0; while (d <= 0) d += Math.PI * 2; for (let i = 0; i <= 14; i++) { const a = a0 + 0.35 + (d - 0.7) * i / 14; end.push([e[0] + Math.cos(a) * endR, e[1] + Math.sin(a) * endR]); }
  return [...L.slice(0, n - 1), ...end, ...Rr.slice(0, n - 1).reverse()];
}
const PLATFORMS = [
  { y: QY, bottom: -3.6, kind: 'cobble', poly: [[-37, 3], [-38.5, 14], [-37, 26], [-31, 33], [-17, 36], [-3, 37.6], [3, 37.6], [9, 36.6], [13, 33], [13, 2], [0, -2]] },
  { y: QY, bottom: -3.6, kind: 'cobble', poly: [[19, 2], [19, 32], [23, 35], [30, 34.6], [37, 28], [40, 17], [38, 5], [32, 0]] },
  { y: MY, bottom: -4.2, kind: 'slab', poly: offsetPath(moleLine, 2.1, 4.4) },
  { y: T1, bottom: 0.5, kind: 'slab', poly: [[-33, 1], [-29, 4], [30, 4], [34, 0], [33, -10], [22, -15], [-24, -15], [-33, -9]] },
  { y: T2, bottom: 3.5, kind: 'slab', poly: [[-21, -12], [20, -12], [22, -18], [19, -27], [-18, -28], [-22, -19]] },
  { y: T3, bottom: 6, kind: 'slab', poly: [[-9, -25], [9, -25], [11.5, -31], [7, -38], [-6, -38.5], [-11, -32]] },
];
// ramps rise along their local -Z... stored as start (bottom) and end (top) points
const RAMPS = [
  { a: [0, 10.4], b: [0, 4], w: 5, y0: QY, y1: T1 }, { a: [0, -5.4], b: [0, -12], w: 4.2, y0: T1, y1: T2 }, { a: [0, -19.8], b: [0, -25], w: 3.4, y0: T2, y1: T3 },
  { a: [-24.6, 36.05], b: [-19, 36.9], w: 2, y0: -0.75, y1: QY }, { a: [31.4, 33.4], b: [31.7, 34.2], w: 4.1, y0: QY, y1: MY },
];
for (const r of RAMPS) { r.l = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]); r.dx = (r.b[0] - r.a[0]) / r.l; r.dz = (r.b[1] - r.a[1]) / r.l; r.yaw = Math.atan2(r.dx, r.dz); }
for (const p of PLATFORMS) { let A = 0; p.poly.forEach((a, i) => { const b = p.poly[(i + 1) % p.poly.length]; A += a[0] * b[1] - b[0] * a[1]; }); p.sign = Math.sign(A); p.bb = [Math.min(...p.poly.map(a => a[0])), Math.min(...p.poly.map(a => a[1])), Math.max(...p.poly.map(a => a[0])), Math.max(...p.poly.map(a => a[1]))]; }
const inside = (p, x, z) => { if (x < p.bb[0] || x > p.bb[2] || z < p.bb[1] || z > p.bb[3]) return false; let c = false; const q = p.poly; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
const edgeDist = (p, x, z) => { let m = 1e9; const q = p.poly; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)); m = Math.min(m, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)); } return m; };

function bedAt(x, z) {
  const r = Math.hypot(x, z), n = fbm(x * 0.07 + 3, z * 0.07, 3) - 0.5;
  return lerp(-2.9, -5.2, smooth(40, 66, r)) - 9 * smooth(66, 150, r) + n * 1.5 + (noise2(x * 0.5, z * 0.5) - 0.5) * 0.2;
}
function natural(x, z) { // the hill itself, without the town
  const bed = bedAt(x, z); if (x > 11 && x < 21 && z > 2) return Math.min(bed, -2.2);
  const wob = (fbm(x * 0.06 + 40, z * 0.06, 4) - 0.5) * 0.42, d = Math.hypot(x / 43, (z + 19) / 27) + wob; if (d > 1.25) return bed;
  const top = 3.6 + 7.2 * (1 - smooth(0.15, 0.95, d)) + (fbm(x * 0.13, z * 0.13 + 9, 4) - 0.5) * 3.4 + 1.6 * Math.max(0, fbm(x * 0.4, z * 0.4, 3) - 0.5);
  return lerp(top, bed, smooth(0.9, 1.12, d));
}
function groundAt(x, z) { // terrain and masonry, no buildings
  let h = natural(x, z);
  for (const p of PLATFORMS) if (inside(p, x, z)) h = h > p.y && h < p.y + 4 && p.y < T1 ? h : Math.max(p.y, h > p.y ? p.y : h);
  let m = -99; for (const p of PLATFORMS) if (p.y > m && inside(p, x, z)) m = p.y;
  if (m > -99) h = m;
  for (const r of RAMPS) { const dx = x - r.a[0], dz = z - r.a[1], t = (dx * r.dx + dz * r.dz) / r.l, s = Math.abs(dx * r.dz - dz * r.dx); if (t >= 0 && t <= 1.02 && s <= r.w / 2) h = Math.max(h, lerp(r.y0, r.y1, Math.min(1, t))); }
  return h;
}

export async function build(ctx) {
  const info = ISLAND_BY_ID.lantern, group = new THREE.Group(), clock = { value: 0 }, R = rng(2024), S = ctx.surfaces, F = ctx.flora;
  const kit = createKit(ctx), L = createLanterns(kit, clock), blocks = [], colliders = [], decks = [], occ = [];
  const block = (x, z, w, l, yaw = 0, h = 3, pad = 0.25) => { const b = { x, z, w: w / 2 + pad, l: l / 2 + pad, c: Math.cos(yaw), s: Math.sin(yaw), y: groundAt(x, z) + h };
    // a house dug into a terrace would otherwise sit level with the street above it, and be walked into from there
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const u = i * (b.w + 0.5), v = j * (b.l + 0.5); b.y = Math.max(b.y, groundAt(x + u * b.c + v * b.s, z - u * b.s + v * b.c) + 0.9); }
    blocks.push(b); occ.push({ ...b, w: w / 2, l: l / 2 }); };
  const near = (b, x, z) => { const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.w, lz = Math.abs(dx * b.s + dz * b.c) - b.l; return Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(0, Math.max(lx, lz)); };
  let hill = null; // height of the drawn hillside mesh, once it exists: off the masonry the player stands on what he sees
  const onStone = (x, z) => PLATFORMS.some(p => inside(p, x, z)) || RAMPS.some(r => { const dx = x - r.a[0], dz = z - r.a[1], t = (dx * r.dx + dz * r.dz) / r.l; return t >= 0 && t <= 1.02 && Math.abs(dx * r.dz - dz * r.dx) <= r.w / 2; });
  const heightAt = (x, z) => { let h = hill && !onStone(x, z) ? hill(x, z) : groundAt(x, z); for (const b of blocks) if (b.y > h && near(b, x, z) <= 0) h = b.y; return h; };

  // ---- town -----------------------------------------------------------------------------------------------------------
  const put = (x, z, yaw, o) => { const y = groundAt(x, z); kit.push({ x, y, z, ry: yaw }); const h = house(kit, o);
    if (o.lamps !== 0) for (const s of [-1, 1]) L.hang(s * (h.w / 2 - 0.15), 2.55, h.d / 2 + 0.95, { kind: o.kind || (o.seed % 3 ? 'long' : 'round'), color: o.color || [AMBER, EMBER, GOLD][o.seed % 3], power: 1.3, size: 1.15 });
    kit.pop(); block(x, z, o.w || 5, o.d || 6, yaw, 3.2, 0.32); };
  const H = Math.PI / 2;
  put(-7.6, 7.3, 0, { seed: 1, w: 5.2, d: 5.2, floors: 3, shop: true, cloth: 0, plaster: [0.98, 0.9, 0.76] });
  put(-13.6, 7.2, 0, { seed: 2, w: 5.4, d: 5, floors: 2, shop: true, cloth: 2, color: GOLD });
  put(-19.6, 7.4, 0, { seed: 3, w: 5.2, d: 5.2, floors: 3, balcony: true });
  put(-25.6, 7.3, 0, { seed: 4, w: 5.4, d: 5, floors: 2, shop: true, cloth: 1 });
  put(7.4, 7.3, 0, { seed: 5, w: 5.4, d: 5.2, floors: 2, shop: true, cloth: 3, plaster: [0.62, 0.68, 0.7] });
  put(-33.0, 13.4, H, { seed: 6, w: 5.4, d: 5, floors: 2, shop: true, cloth: 0 }); put(-33.2, 19.6, H, { seed: 7, w: 5.6, d: 5, floors: 3, balcony: true }); put(-32.0, 25.8, H + 0.12, { seed: 8, w: 5.2, d: 4.8, floors: 2, shop: true, cloth: 2 });
  put(32.4, 7.2, -H, { seed: 9, w: 5.4, d: 5.2, floors: 2, shop: true, cloth: 1 }); put(33.2, 13.4, -H, { seed: 10, w: 5.6, d: 5.4, floors: 3 }); put(33.4, 19.6, -H, { seed: 11, w: 5.4, d: 5.2, floors: 2, balcony: true }); put(24.4, 4.9, 0, { seed: 27, w: 5.4, d: 4.6, floors: 2, plaster: [0.78, 0.5, 0.36] });
  [[-26.5, -2.6, 2], [-20.4, -2.9, 2], [-14.4, -2.6, 3], [-8.2, -2.8, 2], [8.4, -2.7, 3], [14.6, -2.8, 2], [20.8, -2.6, 2], [27, -2.9, 2]].forEach(([x, z, f], i) => put(x, z, 0, { seed: 12 + i, w: 5 + (i % 3) * 0.3, d: 5.4, floors: f }));
  [[-15.6, -18, 2], [-9, -17.8, 2], [9.2, -17.9, 2], [15.4, -18.1, 2]].forEach(([x, z, f], i) => put(x, z, 0, { seed: 20 + i, w: 5.3, d: 5.4, floors: f }));
  kit.push({ x: 0, y: T1, z: 2.6 }); gate(kit, 4.9, 4.3); L.hang(0, 3.5, 0, { size: 2.3, color: EMBER, power: 1.4, art: 1 }); for (const s of [-1, 1]) L.hang(s * 1.5, 3.5, 0, { kind: 'long', size: 1.2, power: 1 }); kit.pop();
  for (const s of [-1, 1]) colliders.push({ x: s * 2.45, z: 2.6, r: 0.3 });
  kit.push({ x: 0, y: T3, z: -31 }); pavilion(kit); for (let i = 0; i < 4; i++) { const a = i * H + H / 2; L.hang(Math.sin(a) * 3.2, 2.95, Math.cos(a) * 3.2, { kind: 'round', size: 1.5, color: i % 2 ? AMBER : EMBER, power: 1.3 }); } kit.lamp(0, 2.2, 0, GOLD, 5, 8); kit.pop();
  colliders.push({ x: 0, z: -31, r: 0.6 }); for (const x of [-1.7, 1.7]) for (const z of [-32.7, -29.3]) colliders.push({ x, z, r: 0.22 });

  // ---- masonry ----------------------------------------------------------------------------------------------------------
  const wallC = [[0.88, 0.9, 0.9], [0.74, 0.79, 0.84], [0.84, 0.81, 0.74], [0.66, 0.7, 0.74]];
  for (const p of PLATFORMS) {
    const q = p.poly, hi = p.y >= T1;
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
      const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, nx = uz * p.sign, nz = -ux * p.sign, yaw = Math.atan2(nx, nz);
      let y = p.y - 0.2, row = 0;
      // coping
      for (let s = 0; s < len - 0.02;) { const l = Math.min(len - s, 0.9 + R() * 0.8), m = s + l / 2, x = a[0] + ux * m, z = a[1] + uz * m; s += l; if (groundAt(x + nx * 0.5, z + nz * 0.5) > p.y - 0.25) continue; kit.box('stone', l - 0.012, 0.24, 0.62, { x: x - nx * 0.2, y: p.y - 0.1 + (R() - 0.5) * 0.012, z: z - nz * 0.2, ry: yaw }, kit.tint([1.05, 1.04, 1], 0.14), 0.035, 0.006, '-y'); }
      while (y > p.bottom) { // random coursed ashlar with a slight batter
        const h = Math.min(0.62, 0.36 + R() * 0.24), out = (p.y - y) * 0.055;
        for (let s = -R() * 0.4; s < len;) {
          const l = 0.55 + R() * 0.8, s0 = Math.max(s, 0), s1 = Math.min(s + l, len + out * 0.6), m = (s0 + s1) / 2; s += l; if (s1 - s0 < 0.08) continue;
          const x = a[0] + ux * m, z = a[1] + uz * m, g = groundAt(x + nx * 0.45, z + nz * 0.45); if (g > y + 0.05) continue;
          const wet = smooth(0.55, 0.05, y - h / 2), weed = smooth(0.35, -0.2, y - h / 2), c = kit.tint(wallC[Math.floor(R() * 4)], 0.16), k = lerp(1, 0.55, wet);
          kit.box('stone', s1 - s0 - 0.014, h - 0.014, 0.5, { x: x + nx * (out - 0.23 + (R() - 0.5) * 0.05), y: y - h / 2, z: z + nz * (out - 0.23), ry: yaw }, [c[0] * k * lerp(1, 0.72, weed), c[1] * k, c[2] * k * lerp(1, 0.62, weed)], 0.045 + R() * 0.02, 0.012, '-z');
        }
        y -= h; row++;
      }
      if (hi) { // red railing on the terrace edge
        const n = Math.max(1, Math.round(len / 1.7)); for (let k = 0; k <= n; k++) { const m = k / n * len, x = a[0] + ux * m - nx * 0.22, z = a[1] + uz * m - nz * 0.22; if (groundAt(x + nx * 0.7, z + nz * 0.7) > p.y - 1 || Math.abs(x) < (p.y === T1 ? 2.65 : 2.1) && z > -26) continue; kit.box('red', 0.1, 0.95, 0.1, { x, y: p.y + 0.46, z, ry: yaw }, RED, 0.015); kit.box('metal', 0.13, 0.05, 0.13, { x, y: p.y + 0.96, z, ry: yaw }, [0.6, 0.48, 0.3]);
          if (k < n) { const xm = x + ux * len / n / 2, zm = z + uz * len / n / 2; if (groundAt(xm + nx * 0.7, zm + nz * 0.7) < p.y - 1 && !(Math.abs(xm) < 2.6 && z > -26)) for (const h of [0.42, 0.82]) kit.box('red', len / n, 0.06, 0.06, { x: xm, y: p.y + h, z: zm, ry: yaw }, RED); } }
      }
    }
  }
  // paving: platform polygons cut on a grid so the baked light has vertices to live on
  function pave(p) {
    const C = 0.62, P = [], N = [], U = [], CO = [], I = []; const higher = PLATFORMS.filter(o => o.y > p.y);
    const clip = (poly, ax, v, keepLess) => { const o = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], ia = keepLess ? a[ax] <= v : a[ax] >= v, ib = keepLess ? b[ax] <= v : b[ax] >= v; if (ia) o.push(a); if (ia !== ib) { const t = (v - a[ax]) / (b[ax] - a[ax]); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
    for (let x = p.bb[0]; x < p.bb[2]; x += C) { const strip = clip(clip(p.poly, 0, x, false), 0, x + C, true); if (strip.length < 3) continue;
      for (let z = p.bb[1]; z < p.bb[3]; z += C) { const mx = x + C / 2, mz = z + C / 2; if (higher.some(o => inside(o, mx, mz) && edgeDist(o, mx, mz) > 1)) continue;
        const full = inside(p, x, z) && inside(p, x + C, z) && inside(p, x, z + C) && inside(p, x + C, z + C); const c = full ? [[x, z], [x + C, z], [x + C, z + C], [x, z + C]] : clip(clip(strip, 1, z, false), 1, z + C, true); if (c.length < 3) continue;
        const b = P.length / 3; let ar = 0; for (let i = 0; i < c.length; i++) { const q = c[(i + 1) % c.length]; ar += c[i][0] * q[1] - q[0] * c[i][1]; const [px, pz] = c[i]; P.push(px, p.y + (fbm(px * 0.35, pz * 0.35, 2) - 0.5) * 0.035 - 0.012, pz); N.push(0, 1, 0); U.push(px, pz);
          let ao = 1; for (const o of occ) { if (Math.abs(o.x - px) > 7 || Math.abs(o.z - pz) > 7) continue; ao *= 0.45 + 0.55 * smooth(-0.1, 1.1, near(o, px, pz)); } for (const o of colliders) { const dx = o.x - px, dz = o.z - pz; if (dx > -2.5 && dx < 2.5 && dz > -2.5 && dz < 2.5) ao *= 0.6 + 0.4 * smooth(o.r * 0.6, o.r + 0.65, Math.hypot(dx, dz)); }
          const pat = fbm(px * 0.22 + 7, pz * 0.22, 4), k = ao * (0.72 + 0.5 * pat), warm = 0.05 * (noise2(px * 0.6, pz * 0.6) - 0.5); CO.push(k * (1 + warm), k, k * (1 - warm)); }
        for (let i = 1; i < c.length - 1; i++) ar > 0 ? I.push(b, b + i + 1, b + i) : I.push(b, b + i, b + i + 1); } }
    kit.raw(p.kind === 'cobble' ? 'cobble' : 'flag', P, N, U, I, null, [1, 1, 1]); const s = kit.sets.get(p.kind === 'cobble' ? 'cobble' : 'flag'); s.c.a.set(CO, s.c.n - CO.length);
  }
  // raised slab walk along the axis and along the quay edge
  for (let z = 10.6, i = 0; z < 37; i++) { const l = 0.7 + R() * 0.5; for (const [x, w] of (i % 2 ? [[-1.05, 0.98], [-0.05, 0.98], [0.98, 1.02]] : [[-0.8, 1.5], [0.76, 1.55]])) kit.box('stone', w - 0.02, 0.12, l - 0.02, { x, y: QY - 0.028 + (R() - 0.5) * 0.012, z: z + l / 2 }, kit.tint([0.74, 0.77, 0.8], 0.2), 0.03, 0.006, '-y'); z += l; }
  // stairs
  for (const r of RAMPS) {
    const rise = r.y1 - r.y0, n = Math.max(1, Math.round(rise / 0.172)), run = r.l / n; kit.push({ x: r.a[0], z: r.a[1], ry: r.yaw });
    for (let i = 0; i < n; i++) { const top = r.y0 + rise * (i + 1) / n; let x = -r.w / 2; while (x < r.w / 2 - 0.05) { const w = Math.min(r.w / 2 - x, 1.1 + R() * 0.9); kit.box('stone', w - 0.012, 0.3, run + 0.22, { x: x + w / 2, y: top - 0.15, z: (i + 0.5) * run + 0.08 }, kit.tint([0.78, 0.8, 0.82].map(c => c * lerp(0.6, 1, smooth(-0.1, 0.7, top))), 0.13), 0.03, 0.005, '-y+z'); x += w; } }
    if (r.y0 < 0) for (let i = 0; i < 7; i++) kit.box('stone', r.w, r.y0 + 3.6 + rise * i / 7, r.l / 7 + 0.02, { z: (i + 0.5) * r.l / 7, y: (r.y0 + rise * i / 7 - 3.6) / 2 - 0.05 }, [0.5, 0.55, 0.45], 0.05);
    if (r.w > 3 && rise > 1) for (const s of [-1, 1]) { const m = Math.ceil(r.l / 0.9); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, y = lerp(r.y0, r.y1, t); kit.box('stone', 0.44, 0.3, r.l / m / Math.cos(Math.atan2(rise, r.l)) + 0.01, { x: s * (r.w / 2 + 0.22), y: y + 0.42, z: t * r.l, rx: -Math.atan2(rise, r.l) }, kit.tint([1, 0.99, 0.95], 0.12), 0.04); } for (let i = 0; i < m * 2; i++) { const t = (i + 0.5) / m / 2, y = lerp(r.y0, r.y1, t) + 0.38; let b = r.y0 - 0.1; while (b < y - 0.03) { const h = Math.min(0.5, y - b); kit.box('stone', 0.4, h - 0.01, r.l / m / 2 - 0.004, { x: s * (r.w / 2 + 0.22), y: b + h / 2, z: t * r.l }, kit.tint([0.72, 0.75, 0.78], 0.14), 0.02); b += h; } }
      kit.pop(); const o = { x: r.a[0] + s * (r.w / 2 + 0.25), z: r.a[1] + 0.35 }; if (r.y0 < 2) stoneLantern(kit, o.x, r.y0, o.z, 1.15); else lampPost(kit, L, o.x, r.y0, o.z, s * H, { h: 2.4 }); colliders.push({ x: o.x, z: o.z, r: 0.45 }); kit.push({ x: r.a[0], z: r.a[1], ry: r.yaw }); }
    kit.pop();
    if (r.w > 3 && rise > 1) for (const s of [-1, 1]) block(r.a[0] + s * (r.w / 2 + 0.22), (r.a[1] + r.b[1]) / 2, 0.44, r.l, 0, r.y1 - r.y0 + 0.6, 0.02);
  }
  // canal head: an arched culvert in the terrace wall
  kit.push({ x: 16, y: 0, z: 4.1 }); kit.grid('stone', 16, 1, (u, v) => { const a = Math.PI * u; return [-Math.cos(a) * 1.35, Math.sin(a) * 1.5 - 0.3, v * 0.12]; }, { col: [0.05, 0.05, 0.06], both: true }); kit.grid('void', 16, 1, (u, v) => { const a = Math.PI * u; return [-Math.cos(a) * 1.35, v * (Math.sin(a) * 1.5 + 0.6) - 0.9, 0.16]; }, { col: [0.02, 0.025, 0.03] });
  for (let i = 0; i < 11; i++) { const a = Math.PI * (i + 0.5) / 11; kit.box('stone', 0.42, 0.45, 0.62, { x: -Math.cos(a) * 1.56, y: Math.sin(a) * 1.7 - 0.3, z: 0.12, rz: H - a }, kit.tint([1, 0.98, 0.94], 0.15), 0.04); } kit.pop();

  // ---- red bridge over the canal -------------------------------------------------------------------------------------------
  const BZ = 24, arch = x => QY + 1.25 * Math.cos((x - 16) / 4.6 * H) ** 1.2 * (Math.abs(x - 16) < 4.6 ? 1 : 0), bw = 3;
  for (let i = 0; i < 46; i++) { const x = 11.5 + (i + 0.5) * 9 / 46, s = (arch(x + 0.1) - arch(x - 0.1)) / 0.2; if (i % 2 === 0) decks.push({ x: x + 0.1, z: BZ, w: 0.44, l: bw, yaw: 0, y: arch(x + 0.1), surface: 'wood' }); kit.box('timber', 0.188, 0.07, bw + (R() - 0.5) * 0.06, { x, y: arch(x) - 0.035, z: BZ, rz: Math.atan(s) }, kit.tint([0.85, 0.6, 0.45], 0.2), 0.014); }
  for (const q of [-1, 1]) {
    const line = (h, r, name = 'red', d = 0) => kit.tube(name, Array.from({ length: 25 }, (_, i) => { const x = 11.6 + i / 24 * 8.8; return new THREE.Vector3(x, arch(x) + h, BZ + q * (bw / 2 - 0.02 + d)); }), r, 8, { col: RED });
    line(-0.22, 0.15, 'red', 0.02); line(0.95, 0.065); line(0.5, 0.04);
    for (let i = 0; i <= 8; i++) { const x = 11.6 + i * 1.1; kit.cyl('red', 0.07, 0.07, i % 4 ? 1.0 : 1.28, 10, { x, y: arch(x) - 0.05, z: BZ + q * (bw / 2) }, RED); if (i % 4 === 0) kit.lathe('metal', [[0, 0], [0.09, 0], [0.1, 0.05], [0.06, 0.09], [0.095, 0.17], [0.06, 0.25], [0, 0.31]], 10, { at: { x, y: arch(x) + 1.22, z: BZ + q * bw / 2 }, col: [0.9, 0.68, 0.35] }); colliders.push({ x, z: BZ + q * (bw / 2 + 0.1), r: 0.16 }); }
    for (const x of [14.2, 17.8]) kit.cyl('red', 0.15, 0.13, 5.2, 10, { x, y: -3.2, z: BZ + q * 1.15 }, RED); for (const x of [13.2, 16, 18.8]) L.hang(x, arch(x) - 0.3, BZ + q * (bw / 2 + 0.22), { kind: 'round', size: 0.95, color: q > 0 ? AMBER : EMBER, power: 1 });
  }

  // ---- the pier ------------------------------------------------------------------------------------------------------------
  const Z0 = 37.2, Z1 = 47.4, Z2 = 60, Z3 = 65, W1 = 4.4, W2 = 3.3, WT = 9.4;
  decks.push({ x: 0, z: (Z0 + Z1) / 2 - 0.2, w: W1, l: Z1 - Z0 + 0.6, yaw: 0, y: QY, surface: 'stone' }, { x: 0, z: (Z1 + Z2) / 2, w: W2, l: Z2 - Z1 + 0.2, yaw: 0, y: PY, surface: 'wood' }, { x: 0, z: (Z2 + Z3) / 2, w: WT, l: Z3 - Z2, yaw: 0, y: PY, surface: 'wood' });
  { // stone half: two shallow arches on cutwater piers
    const piers = [37.9, 42.3, 46.7], half = 1.65, soff = z => { let m = 9; for (const p of piers) m = Math.min(m, Math.abs(z - p)); const t = clamp((m - 0.55) / half); return t <= 0 ? -5 : -0.35 + 1.15 * Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)); };
    for (let z = Z0; z < Z1 - 0.1;) { const l = Math.min(0.75 + R() * 0.45, Z1 - z); for (const [x, w] of [[-1.5, 1.38], [-0.05, 1.5], [1.45, 1.46]]) kit.box('stone', w - 0.02, 0.26, l - 0.018, { x, y: QY - 0.13 + (R() - 0.5) * 0.01, z: z + l / 2 }, kit.tint([0.86, 0.87, 0.88], 0.26), 0.035, 0.008, '-y'); z += l; }
    for (const s of [-1, 1]) { for (let z = Z0; z < Z1;) { const l = 0.9 + R() * 0.6; kit.box('stone', 0.42, 0.3, Math.min(l, Z1 - z) - 0.015, { x: s * (W1 / 2 - 0.02), y: QY + 0.02, z: z + l / 2 }, kit.tint([1.05, 1.03, 0.98], 0.15), 0.045, 0.01); z += l; }
      for (let z = Z0; z < Z1; z += 0.42) { let y = QY - 0.14; const bot = Math.max(-4.8, soff(z + 0.21)); while (y > bot + 0.04) { const h = Math.min(0.38, y - bot), wet = smooth(0.6, 0, y - h); kit.box('stone', 0.4, h - 0.012, 0.408, { x: s * (W1 / 2 - 0.22 + (bot < -2 ? 0.05 : 0)), y: y - h / 2, z: z + 0.21 }, kit.tint([0.9, 0.89, 0.86].map(c => c * lerp(1, 0.5, wet)), 0.16), 0.035, 0.008); y -= h; } } }
    kit.grid('stone', 2, 60, (u, v) => { const z = lerp(Z0, Z1, v); return [(u - 0.5) * (W1 - 0.4), Math.max(-4.8, soff(z)) + 0.02, z]; }, { uv: [4, 10], flip: false, col: [0.5, 0.5, 0.5] });
    for (const z of piers) for (const s of [-1, 1]) kit.lathe('stone', [[0.62, -5], [0.6, -0.1], [0.5, 0.25], [0, 0.6]], 8, { at: { x: s * (W1 / 2), z }, col: [0.55, 0.56, 0.52] });
  }
  const plankRun = (z0, z1, w, x0 = 0) => { for (let z = z0; z < z1;) { const l = Math.min(0.17 + R() * 0.09, z1 - z), e = (R() - 0.5) * 0.12; kit.box('deck', w + e, 0.055, l - 0.016, { x: x0 + (R() - 0.5) * 0.05, y: PY - 0.028 + (R() - 0.5) * 0.007, z: z + l / 2, ry: (R() - 0.5) * 0.008, rz: (R() - 0.5) * 0.003 }, kit.tint([0.78, 0.73, 0.68], 0.34), 0.014); z += l; } };
  plankRun(Z1 - 0.1, Z2, W2); plankRun(Z2, Z3, WT);
  const pile = (x, z, up = 0) => { const r = 0.13 + R() * 0.04, lean = (R() - 0.5) * 0.04; kit.tube('timber', [kit.world(x + lean * 3, -5.8, z), kit.world(x + lean, -1.5, z + lean), kit.world(x, 0.2, z), kit.world(x, PY + up, z)], r, 10, { col: kit.tint([0.6, 0.5, 0.42], 0.2) }); kit.lathe('timber', [[r * 1.18, -0.5], [r * 1.25, -0.1], [r * 1.16, 0.22], [r * 1.02, 0.42]], 10, { at: { x, z }, col: [0.32, 0.36, 0.26] }); if (up) kit.lathe('metal', [[r + 0.012, 0], [r + 0.02, 0.05], [0, 0.09]], 10, { at: { x, y: PY + up - 0.03, z }, col: [0.4, 0.38, 0.36] }); };
  for (let z = Z1 + 0.5; z < Z2 + 0.2; z += 2.45) { for (const s of [-1, 1]) pile(s * (W2 / 2 + 0.06), z); kit.box('timber', W2 + 0.6, 0.2, 0.2, { y: PY - 0.28, z }, TIMBER); kit.box('timber', 0.1, 3.4, 0.12, { y: -0.3, z: z + 0.12, rz: 1.1 }, TIMBER); }
  for (const x of [-4.5, -1.6, 1.6, 4.5]) for (const z of [Z2 + 0.4, Z3 - 0.25]) pile(x, z, Math.abs(x) > 3 && z > 63 ? 0.62 : 0); for (const z of [Z2 + 0.4, Z3 - 0.25]) kit.box('timber', WT, 0.2, 0.2, { y: PY - 0.28, z }, TIMBER);
  for (const x of [-1.2, 0, 1.2]) kit.box('timber', 0.14, 0.18, Z2 - Z1, { x, y: PY - 0.15, z: (Z1 + Z2) / 2 }, TIMBER); for (const x of [-4.4, 4.4]) kit.box('timber', 0.14, 0.18, Z3 - Z2, { x, y: PY - 0.15, z: (Z2 + Z3) / 2 }, TIMBER);
  for (const s of [-1, 1]) { kit.box('timber', 0.14, 0.11, Z2 - Z1 - 0.2, { x: s * (W2 / 2 - 0.08), y: PY + 0.055, z: (Z1 + Z2) / 2 }, [0.62, 0.46, 0.35], 0.03); kit.box('timber', (WT - W2) / 2, 0.11, 0.14, { x: s * (W2 / 2 + WT / 2) / 2, y: PY + 0.055, z: Z2 + 0.08 }, [0.62, 0.46, 0.35], 0.03); kit.box('timber', 0.14, 0.11, Z3 - Z2, { x: s * (WT / 2 - 0.08), y: PY + 0.055, z: (Z2 + Z3) / 2 }, [0.62, 0.46, 0.35], 0.03); }
  kit.box('timber', WT, 0.09, 0.13, { y: PY + 0.045, z: Z3 - 0.07 }, [0.62, 0.46, 0.35], 0.03);
  // lantern posts down the pier, strung together
  const pz = [38.6, 42.6, 46.6, 50.9, 55.2, 59.4]; for (const s of [-1, 1]) pz.forEach((z, i) => { const st = z < 47, x = s * (st ? W1 / 2 - 0.12 : W2 / 2 + 0.06), y = st ? QY : PY; kit.box('timber', 0.13, 3.05, 0.13, { x, y: y + 1.5, z }, TIMBER, 0.02); if (st) kit.box('stone', 0.4, 0.42, 0.4, { x, y: y + 0.2, z }, STONE, 0.05); kit.box('timber', 0.09, 0.09, 0.7, { x: x + s * 0.18, y: y + 2.86, z, ry: H }, TIMBER); L.hang(x + s * 0.44, y + 2.83, z, { kind: 'long', size: 1.2, color: i % 2 ? EMBER : AMBER, power: 1.5 }); colliders.push({ x: x + s * 0.05, z, r: 0.1 });
    if (i) { const y0 = pz[i - 1] < 47 ? QY : PY, x0 = s * (pz[i - 1] < 47 ? W1 / 2 - 0.12 : W2 / 2 + 0.06); L.string([x0, y0 + 3, pz[i - 1]], [x, y + 3, z], 3, 0.45, { size: 0.78, power: 0.7, shift: i + (s > 0 ? 1 : 0) }); } });
  // roofed water gate where stone meets timber
  kit.push({ x: 0, y: QY, z: 46.6 }); kit.push({ ry: 0 }); for (const s of [-1, 1]) { kit.box('red', 0.17, 3.7, 0.17, { x: s * 2.08, y: 1.85, z: 0.35 }, RED, 0.025); kit.box('red', 0.17, 3.7, 0.17, { x: s * 2.08, y: 1.85, z: -0.45 }, RED, 0.025); } kit.box('red', 5.1, 0.2, 0.15, { y: 3.3, z: 0.35 }, RED); kit.box('red', 5.1, 0.2, 0.15, { y: 3.3, z: -0.45 }, RED); for (const s of [1, -1]) slope(kit, { W: 5.6, run: 1.25, rise: 0.72, y: 3.45, s, z0: -0.05, lift: 0.28, verge: true }); kit.push({ z: -0.05 }); ridge(kit, 5.6, 4.15, 0.9); kit.pop(); L.hang(0, 3.2, 0.35, { size: 1.7, color: EMBER, power: 1.2, art: 1 }); kit.pop(); kit.pop();
  for (const s of [-1, 1]) colliders.push({ x: s * 2.12, z: 46.5, r: 0.12 });
  for (const s of [-1, 1]) { lampPost(kit, L, s * 4.35, PY - 0.25, Z2 + 0.45, s * H, { h: 3, color: s > 0 ? AMBER : GOLD, power: 2 }); colliders.push({ x: s * 4.35, z: Z2 + 0.45, r: 0.2 }); }
  crate(kit, 3.7, PY, 61.7, 0.3); crate(kit, 3.62, PY + 0.4, 61.75, 0.05, 0.5, 'fish'); barrel(kit, 3.9, PY, 62.7, 0.95); coil(kit, -3.7, PY, 64, 0.3, 4); netPile(kit, 2.9, PY, 60.85, 0.6); bench(kit, -3.75, PY, 61.4, H, 1.5); bollard(kit, -4.35, PY, 62.9); bollard(kit, 4.35, PY, 64.2); basket(kit, 3.3, PY, 62.4, 0.9); stoneLantern(kit, -2.9, QY, 36.4, 1.35); stoneLantern(kit, 2.9, QY, 36.4, 1.35);
  colliders.push({ x: 3.7, z: 61.7, r: 0.45 }, { x: 3.9, z: 62.7, r: 0.32 }, { x: -3.75, z: 61, r: 0.3 }, { x: -3.75, z: 61.8, r: 0.3 }, { x: -2.9, z: 36.4, r: 0.5 }, { x: 2.9, z: 36.4, r: 0.5 }, { x: 2.9, z: 60.9, r: 0.45 });
  for (let i = 0; i < 6; i++) kit.box('timber', 0.5, 0.06, 0.05, { x: 4.72, y: PY - 0.15 - i * 0.32, z: 61.6, ry: H }, TIMBER); for (const s of [-1, 1]) kit.box('timber', 0.06, 2.6, 0.06, { x: 4.75, y: PY - 0.9, z: 61.6 + s * 0.25 }, TIMBER);

  // ---- lighthouse and breakwater ----------------------------------------------------------------------------------------------
  kit.push({ x: LH.x, y: MY, z: LH.z, ry: 0.3 }); lighthouse(kit); kit.pop(); colliders.push({ x: LH.x, z: LH.z, r: 2.55 });
  for (const [x, z] of [[33.2, 35], [36, 40.2], [34.4, 45.2]]) { lampPost(kit, L, x, MY, z, -H, { h: 2.5, color: GOLD, power: 1.8 }); colliders.push({ x, z, r: 0.25 }); }
  crate(kit, 31.2, MY, 46.8, 0.7); netPile(kit, 32.6, MY, 38.6, 0.7); colliders.push({ x: 31.2, z: 46.8, r: 0.5 }, { x: 32.6, z: 38.6, r: 0.6 });

  // ---- night market --------------------------------------------------------------------------------------------------------------
  kit.push({ x: STALL.x, y: QY, z: STALL.z, ry: STALL.yaw }).push(new THREE.Matrix4().makeScale(SX, SY, SX)); meiStall(kit, L); koiLantern(kit, 0.1, 4.15, 0.35, 3.3, 0.12); for (const x of [-1.6, 1.6]) kit.box('red', 0.09, 2.6, 0.09, { x, y: 4.1, z: 0.35 }, RED); kit.box('red', 3.8, 0.09, 0.09, { y: 5.25, z: 0.35 }, RED); kit.pop().pop();
  const sl = (x, z) => { x *= SX; z *= SX; const c = Math.cos(STALL.yaw), s = Math.sin(STALL.yaw); return [STALL.x + x * c + z * s, STALL.z - x * s + z * c]; };
  { const [x, z] = sl(0, -0.05); block(x, z, 4.1, 2.05, STALL.yaw, 1.2, 0.12); for (const [a, b, r] of [[-2.78, 0.2, 0.75], [2.75, 0.2, 0.5], [-0.9, 1.75, 0.18], [0.3, 1.75, 0.18], [1.4, 1.75, 0.18], [1.65, -1.75, 0.6], [-1.6, -1.65, 0.5]]) { const q = sl(a, b); colliders.push({ x: q[0], z: q[1], r: r * 0.85 }); } }
  // festival strings across the plaza from tall poles
  const poles = [[-20.5, 15.5], [-20, 25], [-4.4, 14.2], [-4.2, 32.6], [5.4, 14.6], [6, 23], [-13, 33.4], [7.6, 33.2]];
  for (const [x, z] of poles) { const y = QY; kit.box('stone', 0.5, 0.4, 0.5, { x, y: y + 0.15, z }, STONE, 0.06); kit.tube('timber', [kit.world(x, y, z), kit.world(x + 0.03, y + 2.6, z), kit.world(x, y + 5.1, z)], 0.085, 8, { col: TIMBER, rf: v => 0.1 - 0.035 * v }); kit.lathe('metal', [[0, 0], [0.07, 0], [0.09, 0.06], [0.03, 0.14], [0, 0.25]], 8, { at: { x, y: y + 5.08, z }, col: [0.9, 0.7, 0.35] }); colliders.push({ x, z, r: 0.26 }); }
  const T = (i, h = 5) => [poles[i][0], QY + h, poles[i][1]]; const ks = { kinds: ['round', 'long', 'round', 'gourd'] };
  [[0, 2, 9], [1, 3, 9], [2, 4, 5], [3, 5, 6], [2, 3, 6], [4, 5, 5], [0, 1, 5], [6, 3, 6], [5, 7, 5]].forEach(([a, b, n], i) => L.string(T(a), T(b), n, 0.75, { ...ks, shift: i * 3, power: 0.95, size: 1.05 }));
  L.string(T(0, 4.9), [-29.9, 5.1, 16.4], 5, 0.5, ks); L.string(T(1, 4.9), [-29.7, 5.0, 22.8], 5, 0.5, ks); L.string([20.6, 5.2, 20], [30.3, 5.2, 16.6], 5, 0.6, ks); L.string([20.6, 5.2, 12], [29.6, 5.0, 10.2], 5, 0.6, ks); L.string([12.3, 5.4, 12], [20.6, 5.2, 12], 5, 0.55, ks); L.string([12.3, 5.4, 18], [20.6, 5.2, 20], 5, 0.55, ks);
  for (const [x, z] of [[20.6, 20], [20.6, 12], [12.3, 12], [12.3, 18]]) { kit.tube('timber', [kit.world(x, QY, z), kit.world(x, QY + 4.1, z)], 0.075, 8, { col: TIMBER }); kit.box('stone', 0.42, 0.3, 0.42, { x, y: QY + 0.1, z }, STONE, 0.05); colliders.push({ x, z, r: 0.2 }); }
  for (const x of [-24, -11.5, 11.5, 23.5]) lampPost(kit, L, x, T1, 3.2, H * 2, { h: 2.3, color: x > 0 ? AMBER : GOLD, kind: 'round' }); for (const x of [-12, 12]) lampPost(kit, L, x, T2, -12.9, H * 2, { h: 2.3 });
  for (const [x, z] of [[-27, 33.1], [-37, 9], [25, 33.6], [38, 12.5]]) { lampPost(kit, L, x, QY, z, x < 0 ? 0 : 0.4, { h: 2.6, color: EMBER, power: 1.8 }); colliders.push({ x, z, r: 0.22 }); }
  // banners, parasols, two supper carts, casks: things with height out on the open cobbles
  for (const [x, z, yaw, k] of [[-3.4, 12.6, 0.25, 0], [3.4, 12.6, 0.1, 1], [-22.6, 18.6, 0.6, 2], [-15.9, 33.9, -0.3, 3], [10.9, 21.6, 0.5, 2], [28.6, 27.6, -0.4, 0], [22.2, 14.6, 0.3, 1], [4.9, 35.4, 0.2, 3]]) { banner(kit, x, QY, z, yaw, k); colliders.push({ x, z, r: 0.24 }); }
  parasol(kit, -7.6, QY, 21.0, 1); parasol(kit, 9.6, QY, 18.9, 0.95, [0.13, 0.17, 0.26], -0.07); parasol(kit, 26.4, QY, 27.2, 1, [0.42, 0.1, 0.07], 0.05); colliders.push({ x: -7.6, z: 21, r: 0.26 }, { x: 9.6, z: 18.9, r: 0.26 }, { x: 26.4, z: 27.2, r: 0.26 }); bench(kit, 26.6, QY, 26.2, 0.2, 1.6); block(26.6, 26.2, 1.6, 0.45, 0.2, 1, 0.05);
  cart(kit, L, -17.2, QY, 20.2, 2.1, 0); block(-17.2, 20.2, 2.5, 1.2, 2.1, 1.6, 0.1); cart(kit, L, 27.2, QY, 15.6, -1.9, 1); block(27.2, 15.6, 2.5, 1.2, -1.9, 1.6, 0.1);
  { const X = 11.35, Z = 9.2; for (let i = 0; i < 3; i++) for (const q of [0, 1]) strawCask(kit, X + q * 0.62, QY, Z + i * 0.64, i); for (let i = 0; i < 2; i++) for (const q of [0, 1]) if (i + q < 2) strawCask(kit, X + 0.1 + q * 0.6, QY + 0.59, Z + 0.33 + i * 0.63, i + 2); block(X + 0.3, Z + 0.64, 1.3, 1.95, 0, 1.2, 0.05); }
  // kerb of long slabs with an open drain, running past the shopfronts and round the plaza
  const kerb = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, ry = Math.atan2(ux, uz); for (let s = 0; s < l - 0.2;) { const n = Math.min(0.9 + R() * 0.7, l - s), m = s + n / 2; for (const [o, w] of [[-0.24, 0.36], [0.24, 0.36]]) kit.box('stone', w, 0.12, n - 0.02, { x: x0 + ux * m + uz * o, y: QY - 0.03 + (R() - 0.5) * 0.012, z: z0 + uz * m - ux * o, ry }, kit.tint([0.6, 0.63, 0.66], 0.22), 0.03, 0.006, '-y'); s += n; } kit.box('void', 0.13, 0.02, l, { x: (x0 + x1) / 2, y: QY + 0.004, z: (z0 + z1) / 2, ry }, [1, 1, 1], 0); };
  kerb(-28.2, 11.6, -1.75, 11.6); kerb(1.75, 11.6, 11.7, 11.6); kerb(-28.6, 11.3, -28.6, 28.4); kerb(28.9, 9.4, 28.9, 24);
  // working harbour clutter
  const pile3 = (x, z, yaw, f) => { crate(kit, x, QY, z, yaw, 0.66); crate(kit, x + 0.9 * Math.cos(yaw), QY, z - 0.9 * Math.sin(yaw), yaw + 0.1, 0.66, f); crate(kit, x + 0.4 * Math.cos(yaw), QY + 0.42, z - 0.4 * Math.sin(yaw), yaw - 0.15, 0.62, f ? null : 'fish'); block(x + 0.4 * Math.cos(yaw), z - 0.4 * Math.sin(yaw), 1.9, 0.75, yaw, 1); };
  pile3(9.4, 30.6, 0.5, 'fish'); pile3(-22.6, 32.2, -0.2); pile3(21, 28.6, 1.4, 'fish'); pile3(-29.2, 29.6, 0.7); pile3(10.6, 13.6, 1.6);
  for (const [x, z, s] of [[8.4, 32.2, 1], [-24.2, 31.7, 1.05], [-3.7, 10.6, 1], [-28.8, 10.2, 1.1], [27.6, 10.4, 1], [21, 26.9, 0.95], [28.8, 24.4, 1.05]]) { barrel(kit, x, QY, z, s); colliders.push({ x, z, r: 0.34 }); }
  for (const [x, z, s] of [[-10.5, 10.6, 1], [-11.1, 10.9, 0.7], [-16.6, 10.5, 0.9], [4.2, 10.4, 0.95], [-29.3, 16.5, 1], [29.4, 16.6, 0.9], [-29.6, 22.8, 0.8]]) { jar(kit, x, QY, z, s, R() < 0.5 ? [0.33, 0.21, 0.15] : [0.17, 0.25, 0.24]); colliders.push({ x, z, r: 0.34 * s }); }
  dryRack(kit, L, -19.6, QY, 33.2, 0.15, 3); block(-19.6, 33.2, 3.2, 0.7, 0.15, 2); dryRack(kit, L, 26.5, QY, 31.6, 0.1, 2.8); block(26.5, 31.6, 3, 0.7, 0.1, 2);
  for (const [x, z] of [[-6, 34.3], [-14, 34.9], [11.8, 32], [20.2, 30.8], [-34.2, 28.2]]) { bollard(kit, x, QY, z); colliders.push({ x, z, r: 0.26 }); }
  netPile(kit, 6.4, QY, 34.6, 0.8); colliders.push({ x: 6.4, z: 34.6, r: 0.7 }); coil(kit, -7, QY, 33.8, 0.34, 5); coil(kit, 11, QY, 31, 0.3, 4); basket(kit, 5.3, QY, 34.2, 1); bench(kit, 8.9, QY, 20.4, -H, 1.8); bench(kit, -6.9, QY, 19.4, H, 1.8); block(8.9, 20.4, 0.45, 1.8, 0, 1, 0.05); block(-6.9, 19.4, 0.45, 1.8, 0, 1, 0.05);

  // ---- planted things ---------------------------------------------------------------------------------------------------------------
  const plants = [], place = (o, x, y, z, yaw = 0) => { o.position.set(x, y, z); o.rotation.y = yaw; group.add(o); return o; };
  const ring = (x, y, z, r = 1.15) => { const n = Math.round(r * 9); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; kit.box('stone', 2 * Math.PI * r / n - 0.02, 0.42, 0.3, { x: x + Math.sin(a) * r, y: y + 0.15, z: z + Math.cos(a) * r, ry: a }, kit.tint([0.95, 0.94, 0.9], 0.18), 0.05, 0.01); } kit.lathe('soil', [[r, 0.24], [r * 0.5, 0.31], [0, 0.36]], 16, { at: { x, y, z }, col: [0.34, 0.36, 0.3] }); };
  const trees = [[8.8, 25.4, QY, 5.4, 11], [-8.4, 16.4, QY, 5, 12], [-24.5, 24, QY, 5.6, 13], [24.8, 22.8, QY, 5.2, 11], [-5.2, -8.6, T1, 4.6, 12], [5.4, -8.9, T1, 4.8, 13], [6.6, -29, T3, 5.6, 11], [-6.8, -31.6, T3, 5.2, 13]];
  for (const [x, z, y, h, seed] of trees) { ring(x, y, z); place(F.blossom({ height: h, seed }), x, y + 0.25, z, seed * 1.7 + x); colliders.push({ x, z, r: 1.25 }); kit.lamp(x + 0.8, y + 1.1, z + 0.7, GOLD, 1.0, 5); }
  // the blossoms catch the lantern light: they are lit by hundreds of baked lamps they cannot see
  const lifted = []; { const o = F.blossom({ height: 5, seed: 11 }); o.traverse(m => { if (m.isMesh && m.material.side === THREE.DoubleSide && !m.material.emissiveMap && m.material.map) { const M = m.material, was = [M.onBeforeCompile, M.customProgramCacheKey]; M.emissive.setRGB(0.27, 0.125, 0.085); M.emissiveMap = M.map; lifted.push([M, ...was]);
    // light comes from below and from the open side: the heart and the crown of the tree stay dark
    M.onBeforeCompile = (sh, r) => { was[0]?.call(M, sh, r); sh.vertexShader = 'varying float vLift;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLift = 0.25 + 1.15 * smoothstep(5.4, 1.6, position.y);'); sh.fragmentShader = 'varying float vLift;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vLift * vColor.rgb * vColor.rgb;'); };
    M.customProgramCacheKey = () => (was[1]?.call(M) || '') + '|lit-below'; M.needsUpdate = true; } }); }
  const onHill = []; // planted on the hill's formula, then set down on the mesh that is actually drawn (see below)
  const wild = (n, fn) => { for (let i = 0, t = 0; i < n && t < 900; t++) { const a = R() * Math.PI * 2, r = 0.2 + R() * 0.75, x = Math.cos(a) * 42 * r, z = -19 + Math.sin(a) * 27 * r, y = natural(x, z); if (y < 2.2 || PLATFORMS.some(p => inside(p, x, z) || edgeDist(p, x, z) < 1.6)) continue; fn(x, y, z, i); i++; } };
  const sow = (o, x, y, z, sink) => onHill.push({ o: place(o, x, y - sink, z, R() * 6), sink });
  wild(15, (x, y, z, i) => sow(F.pine({ height: 6 + R() * 4, seed: i % 3 }), x, y, z, 0.15)); wild(6, (x, y, z, i) => sow(F.broadleaf({ height: 4 + R() * 2, seed: i % 2 }), x, y, z, 0.1)); wild(12, (x, y, z, i) => sow(F.bush({ size: 0.7 + R() * 0.6, seed: i % 3 }), x, y, z, 0.05));
  const gp = [], slopeGrass = []; for (const [x, z, y] of trees) for (let i = 0; i < 16; i++) { const a = R() * 6.3, r = 0.25 + Math.sqrt(R()) * 0.75; gp.push({ x: x + Math.cos(a) * r, y: y + 0.24, z: z + Math.sin(a) * r, s: 0.35 + R() * 0.4 }); } for (let i = 0; i < 9000 && gp.length < 1500; i++) { const x = (R() - 0.5) * 84, z = -46 + R() * 50, y = natural(x, z); if (y > 3 && !PLATFORMS.some(p => inside(p, x, z))) { const q = { x, y: y - 0.03, z, s: 0.7 + R() * 0.7 }; gp.push(q); slopeGrass.push(q); } }
  const rubble = [];
  for (let i = 0; i < 34; i++) { // rubble armour on the breakwater's sea side and boulders at the wall feet
    const t = i / 34, a = i < 24 ? 0 : 1; let x, z; if (!a) { const an = -1.15 + t * 34 / 24 * 3.0, k = t * 34 / 24; x = k < 0.6 ? lerp(37.2, 33.6, k / 0.6) + Math.sin(k * 5) * 1.3 : LH.x + Math.cos((k - 0.6) * 5.2 + 0.4) * 5.6; z = k < 0.6 ? lerp(35, 50, k / 0.6) : LH.z + Math.sin((k - 0.6) * 5.2 + 0.4) * 5.6; } else { const an = R() * Math.PI + Math.PI; x = Math.cos(an) * 45; z = -18 + Math.sin(an) * 30; }
    const s = 1 + R() * 0.9, o = place(F.rock({ size: s, seed: i % 5, kind: 'granite' }), x + (R() - 0.5), -0.75 + R() * 0.5, z + (R() - 0.5), R() * 6); rubble.push({ o, s, seed: i % 5, shore: a }); }
  for (let i = 0; i < 22; i++) { const x = -34 + R() * 68, z = 39 + R() * 24; if (Math.abs(x) < 6 || Math.hypot(x - LH.x, z - LH.z) < 6) continue; place(F.rock({ size: 0.5 + R() * 0.8, seed: i % 5, kind: 'mossy' }), x, bedAt(x, z), z, R() * 6); }
  // sunken things seen through the water beside the pier
  for (const [x, z, s] of [[4.8, 52, 1.2], [5.6, 53, 0.9], [-4.6, 49.5, 1.1], [6.4, 44, 1.3], [-5.5, 56, 1]]) { kit.push({ x, y: bedAt(x, z) + 0.12, z, rx: 1.2, rz: x }); jar(kit, 0, 0, 0, s, [0.4, 0.42, 0.36]); kit.pop(); }
  for (let i = 0; i < 4; i++) { const x = 7 + i * 1.7, z = 48 + i * 0.7; kit.push({ x, y: bedAt(x, z) + 0.25, z, rx: H, rz: 0.4 + i * 0.5 }); kit.lathe('stone', [[0, 0], [0.34, 0], [0.36, 0.2], [0.3, 0.3], [0.28, 1.6], [0, 1.6]], 12, { col: [0.55, 0.6, 0.52] }); kit.pop(); }

  { const beds = []; for (let i = 0; i < 4000 && beds.length < 700; i++) { const x = (R() - 0.5) * 62, z = 36 + R() * 34, y = bedAt(x, z); if (noise2(x * 0.22 + 5, z * 0.22) > 0.5 && y < -2.2 && groundAt(x, z) < -2) beds.push({ x, y: y - 0.05, z, s: 0.7 + R() * 0.8 }); } if (beds.length) group.add(F.grass({ points: beds, height: 0.95, color: 0x3f5a34, seed: 8 })); }

  PLATFORMS.forEach(pave); // last, so every prop has already told the paving where it stands

  // ---- materials -------------------------------------------------------------------------------------------------------------------------
  const g = (n, o) => kit.lit(S.get(n, { vertexColors: true, ...o })), M = {};
  const wetg = (n, o, p) => kit.lit(S.get(n, { vertexColors: true, ...o }), {}, false, p);
  M.stone = g('granite', { roughness: 0.82, triplanar: true, repeat: 1.7, macro: 0.5 }); M.flag = wetg('stone_block', { roughness: 0.66, macro: 0.6 }, 0.8); M.cobble = wetg('cobble', { roughness: 0.62, macro: 0.65 }, 1); M.timber = g('old_wood', { roughness: 0.85, rotate: true }); M.deck = g('old_wood', { roughness: 0.72, rotate: true, macro: 0.5 }); M.red = g('painted', { roughness: 0.75, rotate: true, macro: 0.5 });
  M.plaster = g('plaster'); M.tile = g('basalt', { color: 0x8e98a6, roughness: 0.5 }); M.straw = g('thatch', { roughness: 0.9 }); M.rope = g('rope'); M.metal = g('iron', { roughness: 0.42, metalness: 0.75, color: 0xc9b48e }); M.soil = g('moss');
  const std = o => kit.lit(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  M.ceramic = std({ map: glazeTexture(), roughness: 0.36 }); M.banner = std({ map: bannerTexture(), roughness: 0.92 }); M.paperred = g('paper', { roughness: 0.6, emissive: 0x6a1408, emissiveIntensity: 0.12 }); M.fishskin = std({ map: fishTexture(), roughness: 0.3, metalness: 0.15 }); M.ice = std({ color: 0xcfe6f2, roughness: 0.18 }); M.cloth = std({ map: clothTexture(), roughness: 0.92 }); M.canopy = std({ map: canopyTexture(), roughness: 0.9, emissive: 0xff7a30, emissiveIntensity: 0.05 }); M.void = new THREE.MeshBasicMaterial({ color: 0x030405 });
  const glow = (map, k, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: 0x0c0a08, vertexColors: true, roughness: 0.45, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, ...o }); m.userData.noCast = true; m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); }; m.customProgramCacheKey = () => 'lantern-glow'; return m; };
  M.window = glow(windowTexture(), 1.15); M.shop = glow(shopTexture(), 1.5, { roughness: 0.9 }); M.koi = glow(koiTexture(), 1.5, { side: THREE.DoubleSide }); M.beacon = glow(null, 6, { emissive: 0xffc26a }); M.lamp = glow(null, 2.4);

  for (const n of ['ceramic', 'fishskin', 'ice', 'rope', 'void', 'soil', 'cobble', 'flag']) M[n].userData.noCast = true;
  // floor under everything: the hill and the seabed
  {
    const n = 170, map = s => Math.sign(s) * (Math.abs(s) * 62 + Math.pow(Math.abs(s), 4) * 230), P = [], C = [], SP = [], U = [], I = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = map(i / n * 2 - 1), z = map(j / n * 2 - 1); let h = natural(x, z); for (const p of PLATFORMS) if (inside(p, x, z)) { const e = edgeDist(p, x, z); if (e < 1.2) h = Math.min(h, p.y - 0.5); else h = Math.min(h, p.y - 0.8); } P.push(x, h, z); U.push(x, z);
      const e = 0.7, sl = Math.hypot(natural(x + e, z) - natural(x - e, z), natural(x, z + e) - natural(x, z - e)) / (2 * e), nz = fbm(x * 0.15, z * 0.15 + 3, 3), cl = h > -1.5 ? smooth(0.55, 1.1, sl + (nz - 0.5) * 0.6) : smooth(1, 2, sl), gr = h > 1.8 ? 1 - cl : 0, mo = (h > -1.2 ? smooth(0.45, 0.62, nz) * 0.6 : smooth(0.5, 0.66, nz) * 0.45), sa = h <= 1.8 ? 1 - cl : 0; const w = [sa * (1 - mo), cl * (1 - mo * 0.6), gr * (1 - mo), mo], t = w[0] + w[1] + w[2] + w[3] || 1; SP.push(...w.map(a => a / t)); const k = 0.8 + nz * 0.4; C.push(k, k, k); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const inv = v => { const a = Math.min(Math.abs(v), 291); let s = Math.min(1, a / 62); for (let k = 0; k < 7; k++) s = clamp(s - (s * 62 + s ** 4 * 230 - a) / (62 + 920 * s ** 3)); return (Math.sign(v) * s + 1) / 2 * n; };
    hill = (x, z) => { const u = inv(x), v = inv(z), i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, Math.floor(v)), H = (a, b) => P[((j + b) * (n + 1) + i + a) * 3 + 1], c = (a, b) => P[((j + b) * (n + 1) + i + a) * 3 + (a ? 0 : 2)], x0 = P[(j * (n + 1) + i) * 3], z0 = c(0, 0), f = clamp((x - x0) / (c(1, 0) - x0)), g = clamp((z - z0) / (c(0, 1) - z0));
      return f + g <= 1 ? H(0, 0) + (H(1, 0) - H(0, 0)) * f + (H(0, 1) - H(0, 0)) * g : H(1, 1) + (H(0, 1) - H(1, 1)) * (1 - f) + (H(1, 0) - H(1, 1)) * (1 - g); };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('splat', new THREE.Float32BufferAttribute(SP, 4)); geo.setIndex(I); geo.computeVertexNormals(); kit.bake(geo);
    const m = new THREE.Mesh(geo, kit.lit(S.terrain({ layers: ['sand', 'cliff', 'grass', 'moss'], vertexColors: true }), {}, true)); m.receiveShadow = m.castShadow = true; m.name = 'terrain'; group.add(m);
  }
  kit.build(M, group);
  L.build(group);

  // nothing hangs in the air: plants go down onto the drawn hillside, back-shore boulders in to the foot of the slope,
  // and the armour round the breakwater (where the bed is far below) gets a footing under it
  for (const { o, sink } of onHill) { const p = o.position; p.y = hill(p.x, p.z) - sink;
    if (Math.abs(p.x) < 13 && p.z < -39 && p.y + 3 < T3) o.removeFromParent(); // behind the top terrace only a treetop shows over the lip, and it reads as floating on the sea
  }
  for (const q of slopeGrass) q.y = hill(q.x, q.z) - 0.03;
  if (gp.length) group.add(F.grass({ points: gp, height: 0.42, color: 0x50663a, seed: 4 }));
  for (const { o, s, seed, shore } of rubble) {
    const p = o.position;
    if (shore) { for (let k = 0; k < 60 && hill(p.x, p.z) < -1.3; k++) { const d = Math.hypot(p.x, p.z + 18); p.x -= p.x / d * 0.25; p.z -= (p.z + 18) / d * 0.25; } continue; }
    const bed = hill(p.x, p.z), gap = p.y - bed; if (gap < 1) continue;
    const foot = place(F.rock({ size: s, seed: (seed + 2) % 5, kind: 'granite', detail: 'far' }), p.x, 0, p.z, seed * 1.3), k = (gap + 0.35) / (1.35 * s);
    foot.scale.set(foot.scale.x * 1.15, foot.scale.y * k, foot.scale.z * 1.15); foot.position.y = bed - 0.25 + 0.5 * s * k;
  }

  // ---- boats ---------------------------------------------------------------------------------------------------------------------------------
  const boats = [], protos = [{ canopy: true, color: AMBER }, { canopy: true, color: EMBER, col: [0.4, 0.42, 0.44], trim: [0.35, 0.75, 0.65] }, { canopy: false, color: GOLD, col: [0.72, 0.52, 0.36] }].map(o => {
    const k = createKit(ctx); k.glowUniform = kit.glowUniform; const s = sampan(k, null, o), G = new THREE.Group(); const [x, y, z] = s.lantern;
    k.lathe('lamp', Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [0.15 * (0.4 + 0.6 * Math.pow(Math.sin(Math.PI * t), 0.55)) * (i % 2 ? 1 : 0.94), y - 0.4 + t * 0.32]; }), 14, { at: { x, z }, col: o.color }); k.build(M, G); return G; });
  const moor = (i, x, z, yaw) => { const o = protos[i].clone(); o.position.set(x, 0, z); o.rotation.y = yaw; group.add(o); boats.push({ o, x, z, yaw, ph: R() * 6 }); };
  moor(0, 6.2, 41.2, 0.25); moor(2, 8.9, 42.6, 0.5); moor(1, 14.6, 12, 0.05); moor(2, 17.6, 17.4, 3.05); moor(1, 14.5, 30.4, 0.1); moor(0, -10, 38.6, 1.45); moor(2, -27.5, 37.6, 2.2); moor(1, 21.5, 38.4, 1.9); moor(0, 19.6, 47, 2.6);
  // the boat Mei sells, tied to the pier head
  let ship = null; const mooring = { x: -7.6, z: 58.5, yaw: 0 };
  try { ship = await createBoat(ctx, 'trawler', {}); mooring.x = -(WT / 2 + 0.45 + (ship.width || 3) / 2); mooring.z = Math.min(60, Z3 - 1 - (ship.length || 8) * 0.35); ship.object.position.set(mooring.x, 0, mooring.z); group.add(ship.object); } catch (e) { console.warn('lantern: no trawler', e); }

  // ---- Mei ---------------------------------------------------------------------------------------------------------------------------------------
  const vp = sl(0.15, -0.22); let mei = null;
  try { mei = await createVendor(ctx, 'lantern'); mei.object.position.set(vp[0], QY + 0.085, vp[1]); mei.object.rotation.y = STALL.yaw; group.add(mei.object); } catch (e) { console.warn('lantern: vendor', e); }
  const lights = [[sl(0.2, 1.3), QY + 2.2, 0xffbe88, 7, 7], [[3.6, 22.2], QY + 3.3, 0xff9a4e, 20, 13], [[0, 58.6], PY + 3.0, 0xff9a4e, 20, 12]].map(([p, y, c, i, d]) => { const l = new THREE.PointLight(c, i, d, 2); l.position.set(p[0], y, p[1]); group.add(l); return { l, i }; });

  // ---- lanterns set adrift on the water, sky lanterns far out, petals -------------------------------------------------------------------------------
  const tmp = new THREE.Object3D(), col = new THREE.Color();
  const driftG = mergeVertices(new THREE.CylinderGeometry(0.15, 0.13, 0.24, 6, 3)); const driftM = new THREE.MeshStandardMaterial({ color: 0x20140c, emissive: 0xffffff, emissiveIntensity: 1.35, roughness: 0.8 });
  driftM.onBeforeCompile = sh => { sh.vertexShader = 'varying float vY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vY = position.y * 4.0 + 0.5;'); sh.fragmentShader = 'varying float vY;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= pow(vColor.rgb, vec3(1.5)) * mix(1.25, 0.3, clamp(vY, 0.0, 1.0));'); }; driftM.customProgramCacheKey = () => 'lantern-drift';
  const drift = []; for (let i = 0; i < 70 && drift.length < 52; i++) { const a = R(); const x = a < 0.55 ? 6 + R() * 19 : a < 0.8 ? -8 - R() * 24 : 14 + R() * 4, z = a < 0.55 ? 40 + R() * 24 : a < 0.8 ? 40 + R() * 18 : 6 + R() * 26; if (groundAt(x, z) > -1 || boats.some(b => Math.hypot(b.x - x, b.z - z) < 2.6) || Math.hypot(x - LH.x, z - LH.z) < 6.5) continue; drift.push({ x, z, s: 0.8 + R() * 0.5, ph: R() * 6.3, c: [AMBER, GOLD, EMBER, CREAM][Math.floor(R() * 4)] }); }
  const D = new THREE.InstancedMesh(driftG, driftM, drift.length); drift.forEach((d, i) => D.setColorAt(i, col.setRGB(...d.c))); D.frustumCulled = false; group.add(D);
  const skyN = 34, sky = Array.from({ length: skyN }, () => ({ x: (R() - 0.5) * 420, z: 130 + R() * 260, y: R() * 110, v: 0.5 + R() * 0.6, s: 2.2 + R() * 1.2, ph: R() * 6 })), SKY = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.28, 0.9, 8, 3), driftM, skyN); sky.forEach((d, i) => SKY.setColorAt(i, col.setRGB(1, 0.5 + 0.12 * (i % 3), 0.16))); SKY.frustumCulled = false; group.add(SKY);
  const petals = 260, PG = new THREE.PlaneGeometry(0.036, 0.028, 2, 1); { const p = PG.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.abs(p.getX(i)); if (a > 0.001) p.setY(i, p.getY(i) * (p.getX(i) > 0 ? 0.55 : 0.12)); p.setZ(i, a * 0.45); } PG.computeVertexNormals(); }
  const PM = new THREE.MeshStandardMaterial({ color: 0xf3c6cc, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x5a2c1c, emissiveIntensity: 0.3 }); PM.onBeforeCompile = sh => { sh.uniforms.uTime = clock; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float ph = instanceMatrix[0].x * 91.0 + instanceMatrix[3].x * 3.1, sp = 0.32 + fract(ph) * 0.25, f = fract(uTime * sp / 5.0 + fract(ph * 1.7)); float a = uTime * (1.4 + fract(ph * 3.0) * 2.0) + ph, ca = cos(a), sa = sin(a);
      transformed.yz = mat2(ca, sa, -sa, ca) * transformed.yz; transformed.xz = mat2(cos(ph), sin(ph), -sin(ph), cos(ph)) * transformed.xz; vec3 off = vec3(sin(uTime * 0.7 + ph) * 0.5 + f * 1.8, -f * 4.6, cos(uTime * 0.55 + ph * 2.0) * 0.5 + f * 0.7); transformed += off; }`).replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz + transformed, 1.0); gl_Position = projectionMatrix * mvPosition;'); }; PM.customProgramCacheKey = () => 'lantern-petal';
  const PT = new THREE.InstancedMesh(PG, PM, petals), fallen = new THREE.InstancedMesh(PG, new THREE.MeshStandardMaterial({ color: 0xf2b3c4, roughness: 0.8, side: THREE.DoubleSide }), 900); PT.frustumCulled = fallen.frustumCulled = false; PT.layers.set(ctx.LAYER_NOREFLECT);
  for (let i = 0; i < petals; i++) { const t = trees[i % 4 + (i % 9 === 0 ? 4 : 0)] || trees[0], a = R() * 6.3, r = Math.sqrt(R()) * 2.6; tmp.position.set(t[0] + Math.cos(a) * r, t[2] + 4.6, t[1] + Math.sin(a) * r); tmp.rotation.set(0, R() * 6, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); PT.setMatrixAt(i, tmp.matrix); }
  for (let i = 0; i < 900; i++) { const t = trees[i % trees.length], a = R() * 6.3, r = 1.2 + Math.abs(R() + R() + R() - 1.5) * 3.4, x = t[0] + Math.cos(a) * r + 0.5, z = t[1] + Math.sin(a) * r, y = groundAt(x, z); tmp.position.set(x, Math.abs(y - t[2]) < 0.1 ? y + 0.03 : -30, z); tmp.rotation.set((R() - 0.5) * 0.5 - H, 0, R() * 6); tmp.scale.setScalar(0.9 + R() * 0.7); tmp.updateMatrix(); fallen.setMatrixAt(i, tmp.matrix); } group.add(PT, fallen);

  // ---- the lamp's beam ---------------------------------------------------------------------------------------------------------------------------------
  const beamM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0.05 } }, vertexShader: 'varying vec3 vN, vV; varying float vL; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; vL = uv.x; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec3 vN, vV; varying float vL; uniform float k; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.2) * pow(1.0 - vL, 2.0) * smoothstep(0.0, 0.03, vL) * k; gl_FragColor = vec4(vec3(1.0, 0.72, 0.36) * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const beam = new THREE.Group(); { const n = 28, P = [], N = [], U = [], I = []; for (let j = 0; j <= 12; j++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = 0.8 + j / 12 * 3.4, l = 1 + Math.pow(j / 12, 1.4) * 95; P.push(l, Math.cos(a) * r, Math.sin(a) * r); N.push(0, Math.cos(a), Math.sin(a)); U.push(j / 12, i / n); } for (let j = 0; j < 12; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); bg.setIndex(I); for (const s of [0, Math.PI]) { const m = new THREE.Mesh(bg, beamM); m.rotation.y = s; m.frustumCulled = false; m.renderOrder = 5; beam.add(m); } } beam.position.set(LH.x, MY + 11.7, LH.z); beam.layers.enable(0); group.add(beam);

  // ---- far away: ridgelines and lit islets ----------------------------------------------------------------------------------------------------------------
  { const P = [], C = [], I = [], pts = []; const ridgeAt = (cx, cz, wide, high, seed, sh) => { const warm = Math.max(0, cz / Math.hypot(cx, cz)), dim = 0.3 + 0.7 * warm, shade = [sh[0] * dim * (1 + warm * 0.75), sh[1] * dim * (1 + warm * 0.12), sh[2] * dim], n = 260, b = P.length / 3, ang = Math.atan2(cx, cz), tx = Math.cos(ang), tz = -Math.sin(ang); for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, e = Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.2), 0.8), h = high * e * (0.45 + 0.75 * fbm(u * 3.2 + seed, seed * 1.3, 5)) + Math.min(6, high * 0.05) * e * (noise2(u * 130 + seed, 3) + 0.7 * noise2(u * 300, seed) - 0.6), x = cx + tx * u * wide, z = cz + tz * u * wide; for (let j = 0; j < 4; j++) { const f = [0, 0.3, 0.72, 1][j], back = high * 0.4 * f, spur = 0.86 + 0.28 * fbm(u * 9 + f * 1.7 + seed, f * 2.3 + seed, 3), k = [1.6, 1.28, 1.0, 0.84][j] * (j ? spur : 1); P.push(x + Math.sin(ang) * back, j ? -6 + (h + 6) * f : -6, z + Math.cos(ang) * back); C.push(shade[0] * k, shade[1] * k, shade[2] * k * (j ? 1 : 1.08)); } if (i < n) for (let j = 0; j < 3; j++) { const o = b + i * 4 + j; I.push(o, o + 1, o + 4, o + 1, o + 5, o + 4); } } for (let i = 0; i < wide / 22; i++) { const u = (fbm(i * 3.3, seed, 2) * 2 - 1) * 0.8; pts.push(cx + tx * u * wide - Math.sin(ang) * 6, 2 + 9 * noise2(i, seed), cz + tz * u * wide - Math.cos(ang) * 6); } };
    ridgeAt(-420, 760, 260, 95, 3, [0.03, 0.026, 0.055]); ridgeAt(520, 900, 340, 120, 7, [0.036, 0.03, 0.065]); ridgeAt(60, 1700, 900, 240, 11, [0.055, 0.042, 0.095]); ridgeAt(-1500, 900, 800, 300, 15, [0.055, 0.042, 0.095]); ridgeAt(1500, 200, 800, 260, 19, [0.055, 0.042, 0.095]); ridgeAt(-300, -1400, 900, 280, 23, [0.055, 0.042, 0.095]); ridgeAt(-700, -200, 180, 70, 27, [0.036, 0.03, 0.065]); ridgeAt(230, 470, 60, 34, 31, [0.016, 0.017, 0.035]); ridgeAt(-190, 540, 46, 26, 37, [0.016, 0.017, 0.035]);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); fg.setIndex(I); const fm = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); fm.name = 'far'; group.add(fm);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); group.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(2.4, 1.3, 0.5), size: 2.2, sizeAttenuation: false, fog: false }))); }

  // -----------------------------------------------------------------------------------------------------------------------------------------------------------
  const up = new THREE.Vector3(); const wh = (x, z, t) => { const h = ctx.water?.heightAt?.(x, z, t); return Number.isFinite(h) ? h : 0; };
  function update(dt, t) {
    clock.value = t; beam.rotation.y = t * 0.28; mei?.update?.(dt, t);
    for (const { l, i } of lights) l.intensity = i * (0.94 + 0.04 * Math.sin(t * 7.3 + l.position.x) + 0.03 * Math.sin(t * 13.1));
    for (const b of boats) { const dx = Math.sin(b.yaw), dz = Math.cos(b.yaw), f = wh(b.x + dx * 2, b.z + dz * 2, t), k = wh(b.x - dx * 2, b.z - dz * 2, t), l = wh(b.x + dz * 0.7, b.z - dx * 0.7, t), r = wh(b.x - dz * 0.7, b.z + dx * 0.7, t); b.o.position.y = (f + k + l + r) / 4 + 0.02 * Math.sin(t * 0.9 + b.ph); b.o.rotation.set((k - f) / 4 * 0.8 + 0.008 * Math.sin(t * 0.8 + b.ph), b.yaw + 0.03 * Math.sin(t * 0.21 + b.ph), (l - r) / 1.4 * 0.5 + 0.02 * Math.sin(t * 0.7 + b.ph * 2), 'YXZ'); }
    if (ship) { const { x, z } = mooring; ship.object.position.y = (wh(x, z + 3, t) + wh(x, z - 3, t)) / 2; ship.object.rotation.set((wh(x, z - 3, t) - wh(x, z + 3, t)) / 6 * 0.6, mooring.yaw, 0.012 * Math.sin(t * 0.6), 'YXZ'); ship.update?.(dt, t); }
    drift.forEach((d, i) => { const x = d.x + Math.sin(t * 0.05 + d.ph) * 0.9 + Math.sin(t * 0.13 + d.ph * 3) * 0.25, z = d.z + Math.cos(t * 0.043 + d.ph * 2) * 0.9; tmp.position.set(x, wh(x, z, t) + 0.1 * d.s, z); tmp.rotation.set(Math.sin(t * 1.1 + d.ph) * 0.06, d.ph + t * 0.05, Math.cos(t * 0.9 + d.ph) * 0.06); tmp.scale.setScalar(d.s); tmp.updateMatrix(); D.setMatrixAt(i, tmp.matrix); }); D.instanceMatrix.needsUpdate = true;
    sky.forEach((d, i) => { const y = (d.y + t * d.v) % 130; tmp.position.set(d.x + Math.sin(t * 0.1 + d.ph) * 4 + y * 0.35, y + 3, d.z + y * 0.3); tmp.rotation.set(0, d.ph, 0); tmp.scale.setScalar(d.s * Math.min(1, y / 6, (130 - y) / 25)); tmp.updateMatrix(); SKY.setMatrixAt(i, tmp.matrix); }); SKY.instanceMatrix.needsUpdate = true;
  }
  update(0, ctx.time.t);
  const perches = [...poles.map(([x, z]) => ({ x, y: QY + 5.32, z })), ...[-4.5, 4.5].flatMap(x => [Z2 + 0.4, Z3 - 0.25].slice(1).map(z => ({ x, y: PY + 0.68, z }))), ...pz.flatMap(z => [-1, 1].map(s => ({ x: s * (z < 47 ? W1 / 2 - 0.12 : W2 / 2 + 0.06), y: (z < 47 ? QY : PY) + 3.03, z }))), { x: -4.35, y: PY + 0.55, z: 62.9 }, { x: 4.35, y: PY + 0.55, z: 64.2 }, { x: -6, y: QY + 0.55, z: 34.3 }, { x: 11.8, y: QY + 0.55, z: 32 }];
  return {
    group, life: { perches }, heightAt, decks, colliders, spawn: { x: info.spawn.x, z: info.spawn.z, yaw: Math.PI }, vendor: { x: vp[0], z: vp[1], yaw: STALL.yaw }, mooring,
    interactables: [
      { id: 'vendor', pos: new THREE.Vector3(STALL.x + Math.sin(STALL.yaw) * 0.7, 0, STALL.z + Math.cos(STALL.yaw) * 0.7), radius: 3.6, label: `Talk to ${info.vendorName}`, action: () => ctx.events.emit('vendor:open') },
      { id: 'boat', pos: new THREE.Vector3(-3.9, 0, 62.6), radius: 3, label: 'Boat passage', action: () => ctx.events.emit('passage:open') },
    ],
    update, dispose() { for (const [m, obc, key] of lifted) { m.emissive.setRGB(0, 0, 0); m.emissiveMap = null; m.onBeforeCompile = obc; m.customProgramCacheKey = key; m.needsUpdate = true; } ship?.dispose?.(); mei?.dispose?.(); },
  };
}
