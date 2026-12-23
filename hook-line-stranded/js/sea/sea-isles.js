// The five islands (and a few landmarks) as they look from a boat: real relief, real materials, their own silhouette.
import * as THREE from 'three';
import { clamp, fbm, noise2, rng, smooth } from '../core/util.js';
import { kit, mat4, instanceTree, puffTexture, softTexture } from './sea-kit.js';

const ridge = (x, y, o = 5) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += (1 - Math.abs(noise2(x, y) * 2 - 1)) * a; n += a; x = x * 2.1 + 3.1; y = y * 2.1 + 9.7; a *= 0.5; } return s / n; };
const shelf = (r, h) => r < 1 ? h : -Math.pow((r - 1) * 30, 1.4) - 0.4;

// height(x,z) in isle space (dock toward +Z). `r` is the shoreline radius.
export const PROFILES = {
  castaway: { r: 62, layers: ['sand', 'grass', 'rock', 'wet_sand'],
    h(x, z) { const w = 0.78 + fbm(x * 0.02 + 5, z * 0.02 + 9, 3) * 0.45, d = Math.hypot(x, z * 1.25) / (this.r * w); return shelf(d, 0.3 + (1 - d) * 4.6 * (0.6 + fbm(x * 0.05, z * 0.05, 4) * 0.9)); },
    splat: (h, s) => { const g = smooth(1.7, 2.7, h) * 0.75; return [1 - g - smooth(0.8, 0.1, h), g, smooth(0.6, 0.9, s), smooth(0.8, 0.1, h)]; } },
  mangrove: { r: 82, layers: ['mud', 'moss', 'soil', 'grass'],
    h(x, z) { const w = 0.62 + fbm(x * 0.03 + 25, z * 0.03 + 2, 4) * 0.7, d = Math.hypot(x, z) / (this.r * w); const creek = Math.abs(noise2(x * 0.022 + 4, z * 0.022 + 8) - 0.5) < 0.035 ? -1 : 0; return shelf(d, 0.25 + (1 - d) * 2.1 + creek); },
    splat: h => [smooth(1.1, 0.2, h), smooth(0.4, 1.3, h) * 0.8, 0.2, smooth(1.2, 2, h)] },
  frostfang: { r: 128, layers: ['granite', 'snow', 'moss', 'rock'],
    h(x, z) {
      const w = 0.8 + fbm(x * 0.013 + 45, z * 0.013 + 7, 3) * 0.4, d = Math.hypot(x, z) / (this.r * w);
      const notch = Math.exp(-Math.pow((x + z * 0.1) / 24, 2)) * smooth(-40, 25, z), ice = Math.pow(ridge(x * 0.017 + 2, z * 0.017 + 5), 1.7);
      return shelf(d, 0.6 + Math.pow(1 - d, 0.55) * (26 + 88 * ice) * (1 - notch * 0.985));
    },
    splat: (h, s, x, z) => { const n = smooth(10, 26, h + fbm(x * 0.06, z * 0.06, 3) * 24 - 12) * smooth(0.86, 0.6, s); return [0.55 * (1 - n), n * 1.4, smooth(24, 5, h) * smooth(0.75, 0.35, s) * smooth(0.42, 0.62, fbm(x * 0.05 + 7, z * 0.05, 4)) * 1.5, 0.45 * (1 - n)]; } },
  lantern: { r: 92, layers: ['rock', 'grass', 'stone_block', 'sand'],
    h(x, z) {
      const w = 0.86 + fbm(x * 0.016 + 65, z * 0.016 + 3, 3) * 0.28, d = Math.hypot(x, z) / (this.r * w);
      let h = 1.6 + smooth(0.92, 0, d) * 30 * (0.55 + fbm(x * 0.02 + 1, z * 0.02 + 1, 4) * 0.8) * smooth(60, -30, z);
      const step = 3.4, q = Math.floor(h / step), f = h / step - q; h = (q + smooth(0.62, 1, f)) * step + 1.4; // terraces
      return shelf(d, h);
    },
    splat: (h, s) => [smooth(0.45, 0.75, s), smooth(2.6, 5, h) * smooth(0.6, 0.3, s), smooth(4, 1.5, h) * 0.8, 0.05] },
  ember: { r: 134, layers: ['black_sand', 'basalt', 'moss', 'rock'],
    h(x, z) {
      const w = 0.84 + fbm(x * 0.012 + 85, z * 0.012 + 6, 3) * 0.32, d = Math.hypot(x, z) / (this.r * w), c = Math.hypot(x + 14, z + 26);
      const gully = 1 - 0.2 * ridge(Math.atan2(z + 26, x + 14) * 2.6 + 8, c * 0.012, 3), cone = 96 * Math.exp(-c / 42) * gully, rim = 62;
      return shelf(d, 0.5 + (1 - d) * 5 * fbm(x * 0.05, z * 0.05, 3) * 2 + (cone > rim ? rim - (cone - rim) * 0.75 : cone) * smooth(1, 0.72, d));
    },
    splat: (h, s, x, z) => { const g = smooth(2, 7, h) * smooth(40, 18, h) * smooth(0.45, 0.62, fbm(x * 0.05 + 3, z * 0.05, 4)); return [smooth(4.5, 1.5, h), 0.9 * smooth(1, 5, h) * (1 - g), g * 1.4, smooth(35, 60, h) * 0.5]; } },
};

function terrain(ctx, p, mirrorLow) {
  const N = p.r > 100 ? 150 : 120, size = p.r * 2.9;
  const g = new THREE.PlaneGeometry(size, size, N, N).rotateX(-Math.PI / 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, Math.max(-60, p.h(pos.getX(i), pos.getZ(i))));
  g.computeVertexNormals();
  const splat = new Float32Array(pos.count * 4), col = new Float32Array(pos.count * 3), nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), w = p.splat(y, 1 - nor.getY(i), x, z).map(v => clamp(v, 0, 2)), t = w[0] + w[1] + w[2] + w[3] || 1;
    for (let k = 0; k < 4; k++) splat[i * 4 + k] = (t === 1 && !w[0] && !w[1] && !w[2] && !w[3] && k === 0) ? 1 : w[k] / t;
    const v = 0.86 + fbm(x * 0.045 + 31, z * 0.045 + 17, 3) * 0.28; col[i * 3] = v; col[i * 3 + 1] = v * 0.995; col[i * 3 + 2] = v * 0.98;
    uv.setXY(i, x, z);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, ctx.surfaces.terrain({ layers: p.layers })); m.castShadow = m.receiveShadow = true; return m;
}

// scatter points whose height and slope satisfy `ok`
function scatter(p, n, seed, ok) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n * 30 && out.length < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * p.r, x = Math.cos(a) * d, z = Math.sin(a) * d, y = p.h(x, z), s = Math.hypot(p.h(x + 1, z) - y, p.h(x, z + 1) - y);
    if (ok(y, s, x, z, r)) out.push({ x, y, z, r: r(), a: r() * 6.283 });
  }
  return out;
}
const grove = (proto, pts, k = 0.35, sink = 0.15) => instanceTree(proto, pts.map(q => mat4(q.x, q.y - sink, q.z, q.a, 1 - k / 2 + q.r * k)));

// Far woods: out of the reflection (lost in the waves at that range) and thinned (the scatter is random, so every place
// still has its share). Returns a function of the distance from the camera to the shore.
function woods(group) {
  const trees = [];
  group.traverse(o => { if (o.isInstancedMesh && o.parent !== group) trees.push([o, o.count]); });
  let was = 0;
  return d => {
    const now = d > (was === 2 ? 230 : 260) ? 2 : d > (was >= 1 ? 110 : 130) ? 1 : 0;
    if (now === was) return; was = now;
    for (const [o, n] of trees) { o.layers.set(now ? 1 : 0); o.count = now === 2 ? Math.ceil(n * 0.55) : n; }
  };
}

// gabled house with overhang, door, lit windows and a porch step
function house(k, m, { w = 5, d = 4, h = 2.6, pitch = 1.8, wall, roof, trim, glow, curved = false }) {
  k.at(m, () => {
    k.box(wall, w, h, d, mat4(0, h / 2, 0), 0.05);
    const s = new THREE.Shape(), hw = d / 2 + 0.55, t = 0.22; // roof profile in z,y
    if (curved) { s.moveTo(-hw - 0.35, 0.28); s.quadraticCurveTo(-hw * 0.35, 0.25, 0, pitch); s.quadraticCurveTo(hw * 0.35, 0.25, hw + 0.35, 0.28); s.lineTo(hw + 0.3, 0.02); s.quadraticCurveTo(hw * 0.3, 0, 0, pitch - t * 1.6); s.quadraticCurveTo(-hw * 0.3, 0, -hw - 0.3, 0.02); }
    else { s.moveTo(-hw, -0.25); s.lineTo(0, pitch); s.lineTo(hw, -0.25); s.lineTo(hw - 0.05, -0.25 - t); s.lineTo(0, pitch - t); s.lineTo(-hw + 0.05, -0.25 - t); }
    const L = w + 0.9, g = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -L / 2).rotateY(Math.PI / 2);
    k.add(roof, g, mat4(0, h, 0));
    const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(0, pitch - 0.25); tri.lineTo(d / 2, 0);
    k.add(wall, new THREE.ExtrudeGeometry(tri, { depth: w - 0.1, bevelEnabled: false }).translate(0, 0, -(w - 0.1) / 2).rotateY(Math.PI / 2), mat4(0, h, 0));
    k.box(trim, 0.16, 0.16, 0.16 + L * 0, mat4(0, h + pitch, 0), 0); k.box(trim, L, 0.14, 0.18, mat4(0, h + pitch + 0.02, 0), 0.03);
    k.box(trim, 0.95, 1.95, 0.1, mat4(-w * 0.12, 0.98, d / 2 + 0.03), 0.02);
    for (const x of [-w * 0.35, w * 0.16, w * 0.36]) { k.box(trim, 0.95, 0.95, 0.08, mat4(x, 1.6, d / 2 + 0.02), 0.02); k.box(glow, 0.74, 0.74, 0.1, mat4(x, 1.6, d / 2 + 0.03), 0); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(trim, 0.2, h, 0.2, mat4(sx * w / 2, h / 2, sz * d / 2), 0.03);
    k.box(trim, w * 0.7, 0.18, 1.1, mat4(0, 0.09, d / 2 + 0.55), 0.03);
  });
}
function jetty(k, x, z0, z1, wood, y = 1.1, w = 2.4) {
  const r = rng(31 + (x * 10 | 0)), n = Math.round((z1 - z0) / 0.42);
  for (let i = 0; i < n; i++) k.box(wood, w + r() * 0.25, 0.08, 0.36, mat4(x + r() * 0.08, y + r() * 0.03, z0 + (i + 0.5) * 0.42, (r() - 0.5) * 0.05), 0.012);
  for (let z = z0 + 1; z < z1; z += 3.4) for (const s of [-1, 1]) k.cyl(wood, 0.13, 0.17, 6, mat4(x + s * (w / 2 - 0.1), y - 2.3 + r() * 0.5, z, r() * 3, 1, (r() - 0.5) * 0.06, (r() - 0.5) * 0.06), 9);
}
// fishing boats and buoys tied up near the dock are left to boats.js; this is only architecture.

const glowMat = (c, i) => { const m = new THREE.MeshStandardMaterial({ color: 0x3a2a14, emissive: c, emissiveIntensity: i, roughness: 0.5 }); return m; };

function dress(ctx, id, p, group) {
  const S = (n, o) => ctx.surfaces.get(n, o), F = ctx.flora, night = () => ctx.sky?.preset?.night ?? 0, up = [];
  const k = kit(), trees = (fn, pts, a, b) => { if (pts.length) group.add(grove(fn, pts, a, b)); };
  if (id === 'castaway') {
    const spots = scatter(p, 34, 3, (y, s) => y > 1.5 && s < 0.5);
    [[6.5, 0.24], [7.8, 0.42], [5.4, 0.12]].forEach(([height, lean], i) => trees(F.palm({ height, lean, seed: i + 1 }), spots.filter((_, j) => j % 3 === i)));
    trees(F.bush({ size: 1, seed: 3 }), scatter(p, 26, 8, (y, s) => y > 1.4 && s < 0.6), 0.8, 0.1);
    trees(F.rock({ size: 1.8, seed: 4, kind: 'limestone' }), scatter(p, 12, 5, y => y > -1.2 && y < 0.7), 1.1, 0.5);
    const z = shoreZ(p); jetty(k, 0, z - 7, z + 17, S('old_planks'));
    house(k, mat4(10, p.h(10, z - 19), z - 19, -0.25), { w: 5, d: 3.6, h: 2.3, pitch: 1.7, wall: S('old_planks'), roof: S('thatch'), trim: S('planks'), glow: glowMat(0xffc070, 0.7) });
  }
  if (id === 'mangrove') {
    [[7, 1], [9, 2], [5.6, 3]].forEach(([height, seed]) => trees(F.mangrove({ height, seed }), scatter(p, 34, seed * 7, (y, s, x, z) => y > -1.1 && y < 1.4 && !(Math.abs(x) < 15 && z > 20)), 0.6, 0.3));
    trees(F.deadTree({ height: 9, seed: 5 }), scatter(p, 9, 77, y => y > -1 && y < 1), 0.5);
    trees(F.bush({ size: 1.4, seed: 9 }), scatter(p, 40, 78, y => y > 0.4), 0.9);
    const wood = S('old_planks'), glow = glowMat(0xffb45a, 2.2), z = shoreZ(p);
    jetty(k, 0, z - 8, z + 18, wood);
    for (const [x, dz, a] of [[-14, 2, 0.35], [13, -2, -0.3], [-29, -8, 0.6], [27, 5, -0.7]]) {
      const zz = z + dz; k.box(wood, 7.4, 0.22, 6.4, mat4(x, 2.1, zz, a)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(wood, 0.14, 0.18, 7, mat4(x + sx * 3, -1.3, zz + sz * 2.5, 0, 1, 0.03 * sz, 0.04 * sx), 8);
      house(k, mat4(x, 2.2, zz - 0.4, a), { w: 5, d: 4, h: 2.3, pitch: 1.5, wall: wood, roof: S('rust'), trim: S('planks'), glow });
    }
  }
  if (id === 'frostfang') {
    [[9, 1], [12, 2], [7, 3]].forEach(([height, seed]) => trees(F.pine({ height, seed, snow: true }), scatter(p, 70, seed * 11, (y, s) => y > 1.6 && y < 30 && s < 0.95), 0.6, 0.4));
    trees(F.rock({ size: 3, seed: 8, kind: 'granite' }), scatter(p, 22, 21, y => y > -2 && y < 1.5), 1.3, 0.8);
    const z = shoreZ(p), glow = glowMat(0xffc27a, 2), red = S('painted_wood', { tint: 0x9c2f24 }), wall = S('painted_wood', { tint: 0xc08a2e });
    jetty(k, 0, z - 6, z + 20, S('planks'));
    [[-9, -6, 0.2, red], [9, -8, -0.2, wall], [-20, -9, 0.45, red], [20, -14, -0.4, red], [2, -22, 0, wall]].forEach(([x, dz, a, w]) => house(k, mat4(x, Math.max(0.8, p.h(x, z + dz)), z + dz, a), { w: 6, d: 4.6, h: 3, pitch: 2.9, wall: w, roof: S('snow'), trim: S('painted_wood', { tint: 0xe8e4d8 }), glow }));
  }
  if (id === 'lantern') {
    const z = shoreZ(p), roof = S('roof_tile'), wall = S('plaster'), trim = S('planks', { tint: 0x5a3324 }), glow = glowMat(0xffb060, 2.6), stone = S('stone_block'), lamp = glowMat(0xff6a30, 4);
    k.box(stone, 64, 4.4, 9, mat4(0, -0.6, z - 1), 0.12); k.box(stone, 5, 4.2, 30, mat4(0, -0.75, z + 15), 0.12); k.box(stone, 24, 4.2, 5, mat4(-9.5, -0.75, z + 32), 0.12);
    const r = rng(6);
    for (let i = 0; i < 30; i++) {
      const row = Math.floor(i / 9), x = (i % 9 - 4) * 8.3 + r() * 2 - 1 + (row % 2) * 3, zz = z - 9 - row * 10 - r() * 2, y = p.h(x, zz);
      if (y < 0.8) continue;
      house(k, mat4(x, y - 0.1, zz, (r() - 0.5) * 0.25), { w: 4.6 + r() * 2, d: 4.2, h: 2.6 + (r() > 0.6 ? 2.3 : 0), pitch: 1.7, wall, roof, trim, glow, curved: true });
    }
    // the pagoda on the hill: the landmark you steer by
    const px = 6, pz = -22, py = p.h(px, pz);
    k.box(stone, 13, 5, 13, mat4(px, py - 1.4, pz), 0.2);
    for (let i = 0; i < 5; i++) {
      const w = 8.4 - i * 1.15, y = py + 1.1 + i * 3.9;
      k.box(trim, w, 2.9, w, mat4(px, y + 1.45, pz), 0.08); k.box(glow, w + 0.05, 1, w * 0.7, mat4(px, y + 1.5, pz), 0); k.box(glow, w * 0.7, 1, w + 0.05, mat4(px, y + 1.5, pz), 0);
      const pts = []; for (let j = 0; j <= 8; j++) { const t = j / 8; pts.push(new THREE.Vector2(w * 0.35 + t * (w * 0.62), 1.55 * Math.pow(1 - t, 2.1) + 0.28 * Math.pow(t, 6))); } pts.push(new THREE.Vector2(w * 0.9, 0), new THREE.Vector2(w * 0.3, 0));
      const g = new THREE.LatheGeometry(pts, 4, Math.PI / 4).scale(1.04, 1, 1.04); g.computeVertexNormals(); k.add(roof, g.toNonIndexed(), mat4(px, y + 2.8, pz));
    }
    k.cyl(S('brass'), 0.05, 0.22, 5, mat4(px, py + 23, pz)); for (let i = 0; i < 5; i++) k.add(S('brass'), new THREE.TorusGeometry(0.62 - i * 0.08, 0.07, 6, 16).rotateX(Math.PI / 2), mat4(px, py + 21.4 + i * 0.55, pz));
    const ball = new THREE.SphereGeometry(0.34, 10, 8).scale(1, 1.15, 1);
    for (let i = 0; i < 46; i++) { const t = i / 45, seg = t * 6 % 1; k.add(lamp, ball, mat4(-30 + t * 60, 4.4 - Math.sin(seg * Math.PI) * 0.9, z + 2.6)); }
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { k.cyl(trim, 0.07, 0.09, 2.6, mat4(s * 2.1, 2.6, z + 4 + i * 3.1), 7); k.add(lamp, ball, mat4(s * 2.1, 3.9, z + 4 + i * 3.1)); }
    trees(F.blossom({ height: 6, seed: 2 }), scatter(p, 30, 14, (y, s) => y > 5 && s < 0.6), 0.6);
    trees(F.pine({ height: 9, seed: 4 }), scatter(p, 26, 15, (y, s, x, zz) => y > 9 && Math.hypot(x - px, zz - pz) > 10), 0.6);
    trees(F.rock({ size: 2.6, seed: 5, kind: 'mossy' }), scatter(p, 26, 16, y => y > -2 && y < 1.4), 1.2, 0.8);
    up.push(() => { glow.emissiveIntensity = 0.9 + night() * 2.4; lamp.emissiveIntensity = 1.6 + night() * 4; });
  }
  if (id === 'ember') {
    trees(F.palm({ height: 8, lean: 0.3, seed: 6 }), scatter(p, 34, 31, (y, s) => y > 1.6 && y < 9 && s < 0.5));
    trees(F.palm({ height: 6, lean: 0.15, seed: 7 }), scatter(p, 26, 32, (y, s) => y > 1.6 && y < 12 && s < 0.6));
    trees(F.rock({ size: 3, seed: 6, kind: 'basalt' }), scatter(p, 46, 33, y => y > -2.5 && y < 3), 1.4, 0.7);
    const z = shoreZ(p); jetty(k, 0, z - 7, z + 20, S('planks'));
    const glow = glowMat(0xff9a4a, 1.6);
    [[12, -10, -0.3], [-12, -9, 0.3], [23, -14, -0.5]].forEach(([x, dz, a]) => house(k, mat4(x, p.h(x, z + dz), z + dz, a), { w: 6, d: 4.4, h: 2.5, pitch: 2.6, wall: S('planks', { tint: 0x8a5a3a }), roof: S('thatch'), trim: S('planks'), glow }));
    // crater: molten pool, glow on the smoke, rivulets
    const cy = p.h(-14, -26), lava = new THREE.MeshStandardMaterial({ color: 0x200500, emissive: 0xff4a10, emissiveIntensity: 5, roughness: 1 });
    // the gullies make the rim uneven: keep the pool under its lowest point and end each edge at the crater wall
    const spoke = (a, d) => p.h(-14 + Math.cos(a) * d, -26 - Math.sin(a) * d);
    const disc = new THREE.CircleGeometry(17, 40), v = disc.attributes.position;
    const lip = Math.min(...Array.from({ length: 40 }, (_, i) => Math.max(...Array.from({ length: 31 }, (_, d) => spoke(i / 40 * 6.283, d)))));
    const py = Math.min(cy + 9, lip - 3);
    for (let i = 1; i < v.count; i++) { const a = Math.atan2(v.getY(i), v.getX(i)); let d = 0; while (d < 17 && spoke(a, d) < py) d += 0.5; v.setXY(i, Math.cos(a) * d, Math.sin(a) * d); }
    const pool = new THREE.Mesh(disc.rotateX(-Math.PI / 2), lava); pool.position.set(-14, py, -26); group.add(pool);
    const N = 26, tex = puffTexture(), puffs = [];
    for (let i = 0; i < N; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: 0x57504e })); m.userData.a = i / N; m.renderOrder = 5; group.add(m); puffs.push(m); }
    const hot = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: 0xff5a1c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 })); hot.position.set(-14, cy + 30, -26); hot.scale.setScalar(80); group.add(hot);
    const c0 = new THREE.Color(0xb0552c), c1 = new THREE.Color(0x4b4746);
    up.push((dt, t) => {
      lava.emissiveIntensity = 4.4 + Math.sin(t * 1.7) * 0.9 + Math.sin(t * 5.3) * 0.4; hot.material.opacity = 0.34 + night() * 0.25 + Math.sin(t * 2.1) * 0.05;
      for (const m of puffs) { const a = (m.userData.a + t * 0.009) % 1, s = 26 + a * 120; m.position.set(-14 + a * a * 150 + Math.sin(a * 21 + m.userData.a * 40) * 7, cy + 16 + a * 135, -26 + Math.cos(a * 17 + m.userData.a * 30) * 8 + a * 34); m.scale.set(s, s * 0.85, 1); m.material.rotation = m.userData.a * 6 + a * 1.4; m.material.opacity = smooth(0, 0.08, a) * smooth(1, 0.35, a) * 0.8; m.material.color.lerpColors(c0, c1, smooth(0, 0.22, a)); }
    });
  }
  group.add(k.done());
  return up;
}
function shoreZ(p) { for (let z = p.r * 1.15; z > 0; z -= 0.5) if (p.h(0, z) > 0.1) return z; return p.r * 0.8; }

export function createIsle(ctx, id, { x = 0, z = 0, yaw = 0 } = {}) {
  const p = PROFILES[id], group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = yaw;
  group.add(terrain(ctx, p)); const up = dress(ctx, id, p, group), far = woods(group);
  up.push(() => far(Math.hypot(ctx.camera.position.x - x, ctx.camera.position.z - z) - p.r));
  const c = Math.cos(yaw), s = Math.sin(yaw), R = p.r * 1.42;
  return { id, x, z, yaw, r: p.r, group, update: (dt, t) => up.forEach(f => f(dt, t)),
    heightAt(wx, wz) { const dx = wx - x, dz = wz - z; if (dx * dx + dz * dz > R * R) return -40; return Math.max(-40, p.h(dx * c - dz * s, dx * s + dz * c)); } };
}

// --- landmarks out in the open -------------------------------------------------------------------------------
export function createLandmark(ctx, kind, { x, z, yaw = 0 }) {
  const S = (n, o) => ctx.surfaces.get(n, o), F = ctx.flora, group = new THREE.Group(), k = kit(), r = rng(kind.length * 97), up = []; let radius = 12;
  group.position.set(x, 0, z); group.rotation.y = yaw;
  const rocks = (n, R, size, kindOf, y = -0.6) => { const pts = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R; pts.push(mat4(Math.cos(a) * d, y - r() * size * 0.3, Math.sin(a) * d, r() * 6, 0.5 + r() * 0.9)); } group.add(instanceTree(F.rock({ size, seed: n, kind: kindOf }), pts)); };
  if (kind === 'wreck') {
    // a tall ship on its side: ribs, planking that has let go, two broken masts
    radius = 21; const old = S('old_planks', { wet: 0.5 }), iron = S('rust');
    k.at(mat4(0, -2, 0, 0, 1.45, 0.13, 0.46), () => {
      const L = 27, half = t => 4.3 * Math.pow(Math.sin(Math.PI * clamp(0.1 + t * 0.86)), 0.55), keel = t => 1.6 * Math.pow(Math.abs(t * 2 - 1), 3);
      for (let i = 0; i < 21; i++) { const t = i / 20, zc = (t - 0.5) * L, w = half(t); for (const s of [-1, 1]) { if (r() < 0.12) continue; const pts = [], top = 5.6 + keel(t) - (r() < 0.4 ? r() * 2.4 : 0); for (let j = 0; j <= 7; j++) { const a = j / 7; pts.push(new THREE.Vector3(s * w * Math.pow(Math.sin(a * Math.PI / 2), 0.7), keel(t) + Math.pow(a, 1.7) * (top - keel(t)), zc)); } k.add(old, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.17, 6)); } }
      for (const s of [-1, 1]) for (let j = 1; j < 11; j++) { const a = j / 11; let t = 0; while (t < 1) { const len = 0.12 + r() * 0.25, t1 = Math.min(1, t + len); if (r() > 0.08 + a * 0.3 * (s > 0 ? 1.25 : 0.6)) { const pts = []; for (let q = 0; q <= 5; q++) { const tt = t + (t1 - t) * q / 5; pts.push(new THREE.Vector3(s * (half(tt) + 0.17) * Math.pow(Math.sin(a * Math.PI / 2), 0.7), keel(tt) + Math.pow(a, 1.7) * 5.6, (tt - 0.5) * L)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 7, 0.31, 5); k.add(old, g); } t = t1 + 0.01; } }
      k.box(old, 0.5, 0.6, L + 1, mat4(0, 0, 0));
      for (let i = 0; i < 26; i++) if (r() > 0.35) k.box(old, half(i / 26) * 1.8, 0.1, 0.5, mat4(0, 4.1 + keel(i / 26) * 0.8, (i / 26 - 0.5) * L, (r() - 0.5) * 0.12), 0.02);
      for (const [zz, h] of [[-4.5, 15], [5.5, 9]]) { k.cyl(old, 0.18, 0.36, h, mat4(0, 3 + h / 2, zz, 0, 1, (r() - 0.5) * 0.1, 0.05), 10); k.cyl(old, 0.09, 0.14, 8, mat4(0, h * 0.72 + 2, zz, 0.2, 1, 0.15, Math.PI / 2 - 0.2), 8); }
      const sail = new THREE.PlaneGeometry(6.4, 5, 16, 12), q = sail.attributes.position; for (let i = 0; i < q.count; i++) { const u = q.getX(i), v = q.getY(i); q.setZ(i, Math.sin(u * 1.3) * 0.35 + Math.sin(v * 1.7 + u) * 0.4); q.setY(i, v + (v < 0 ? noise2(u * 2.2, 3) * 2.6 * -v / 2.5 : 0)); } sail.computeVertexNormals();
      k.add(S('canvas', { side: THREE.DoubleSide, tint: 0xb8ab90 }), sail, mat4(0.4, 9.4, -4.4, 0.2, 1, 0.15, -0.2)); k.add(iron, new THREE.TorusGeometry(0.7, 0.13, 8, 18), mat4(2.6, 3, 11.4, 1.2));
    });
    rocks(9, 19, 2.6, 'mossy', -1.7);
  } else if (kind === 'arch') {
    radius = 20; const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-15, -8, 0], [-13.5, 5, 0.6], [-8, 15, 1], [1, 18.5, 0], [9, 14, -1], [12.5, 4, -0.6], [13.5, -8, 0]].map(a => new THREE.Vector3(...a))), 110, 4.6, 40), p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), strata = Math.sin(Y * 1.5 + noise2(X * 0.2, Z * 0.2) * 4) * 0.3, e = (fbm(X * 0.16 + Z * 0.21 + 9, Y * 0.17 + Z * 0.13, 5) - 0.45) * 9 + strata + (noise2(X * 0.09 + 3, Y * 0.09) - 0.5) * 3.4 + smooth(12, -6, Y) * 1.6 - smooth(3, 0, Math.abs(Y - 0.6)) * 1.1; p.setXYZ(i, X + n.getX(i) * e, Y + n.getY(i) * e * 0.8, Z + n.getZ(i) * e); }
    geo.computeVertexNormals(); const N = geo.attributes.normal, sp = new Float32Array(p.count * 4), co = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const up3 = smooth(0.35, 0.75, N.getY(i) + (noise2(p.getX(i) * 0.5, p.getZ(i) * 0.5 + p.getY(i) * 0.3) - 0.5) * 0.5) * smooth(4, 9, p.getY(i)), low = smooth(3.2, 1, p.getY(i)); sp.set([(1 - up3) * (1 - low), up3, low * 0.8, low * 0.2], i * 4); const v = 1.05 - low * 0.45 + Math.sin(p.getY(i) * 2.1 + noise2(p.getX(i) * 0.3, p.getZ(i) * 0.3) * 3) * 0.09; co.set([v * 1.03, v, v * 0.95], i * 3); }
    geo.setAttribute('splat', new THREE.BufferAttribute(sp, 4)); geo.setAttribute('color', new THREE.BufferAttribute(co, 3));
    const m = new THREE.Mesh(geo, ctx.surfaces.terrain({ layers: ['cliff', 'grass', 'rock', 'moss'] })); m.castShadow = m.receiveShadow = true; group.add(m);
    const tops = []; for (let i = 0; i < 26; i++) tops.push(mat4(-9 + r() * 18, 17.6 + r() * 1.6 - Math.abs(i - 13) * 0.12, r() * 5 - 2.5, r() * 6, 0.7 + r() * 0.8)); group.add(instanceTree(F.bush({ size: 1, seed: 12 }), tops));
    rocks(20, 22, 3.4, 'limestone', -1.6);
  } else if (kind === 'lighthouse') {
    radius = 17; rocks(30, 15, 5.5, 'granite', -0.4); rocks(12, 6, 6, 'granite', 1);
    const white = S('plaster'), red = S('painted_wood', { tint: 0x9c2b22 }), iron = S('iron'), glass = glowMat(0xffe2a0, 3);
    const prof = [[4.4, 0], [4.2, 0.6], [3.3, 1], [2.9, 6], [2.55, 12], [2.35, 17], [2.9, 17.6], [3.1, 18.2], [3.1, 18.5], [0, 18.5]];
    const lathe = (a, seg = 28) => { const g = new THREE.LatheGeometry(a.map(v => new THREE.Vector2(v[0], v[1])), seg), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 18); return g; };
    k.add(white, lathe(prof), mat4(0, 2, 0)); k.add(red, lathe([[2.93, 6], [2.96, 6.05], [2.72, 10], [2.68, 10]]), mat4(0, 2, 0)); k.add(red, lathe([[2.48, 14], [2.5, 14.05], [2.4, 16.9], [2.36, 17]]), mat4(0, 2, 0));
    k.cyl(glass, 1.25, 1.25, 2, mat4(0, 21.6, 0), 12); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; k.box(iron, 0.09, 2.3, 0.09, mat4(Math.cos(a) * 1.7, 21.6, Math.sin(a) * 1.7), 0); k.box(iron, 0.06, 1.1, 0.06, mat4(Math.cos(a) * 2.95, 21, Math.sin(a) * 2.95), 0); }
    for (const y of [21, 21.55]) k.add(iron, new THREE.TorusGeometry(2.95, 0.04, 6, 36).rotateX(Math.PI / 2), mat4(0, y, 0));
    k.add(red, lathe([[0, 2.2], [0.25, 1.9], [0.35, 1.5], [1.2, 0.8], [2.05, 0.15], [2, 0]], 20), mat4(0, 22.7, 0)); k.box(red, 1.2, 2.2, 0.2, mat4(0, 4.1, 3.2), 0.03);
    house(k, mat4(-7.5, 2.4, 1.5, 0.4), { w: 6, d: 4.4, h: 2.6, pitch: 1.9, wall: white, roof: S('roof_tile'), trim: red, glow: glowMat(0xffc27a, 1.4) });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(9, 120, 24, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 60), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0.1 } }, vertexShader: 'varying float d;void main(){d=position.z/120.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float d;uniform float k;void main(){gl_FragColor=vec4(1.,.9,.65,k*pow(1.-clamp(d,0.,1.),2.));}' }));
    beam.position.y = 21.6; beam.layers.set(1); group.add(beam); up.push((dt, t) => { beam.rotation.y = t * 0.6; beam.material.uniforms.k.value = 0.04 + (ctx.sky?.preset?.night ?? 0) * 0.22; });
  }
  group.add(k.done());
  return { kind, x, z, r: radius, group, update: (dt, t) => up.forEach(f => f(dt, t)), heightAt: (wx, wz) => { const d = Math.hypot(wx - x, wz - z) / radius; return d < 1.6 ? 1.5 - d * d * 7 : -40; } };
}
