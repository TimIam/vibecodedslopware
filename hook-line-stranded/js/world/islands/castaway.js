// Castaway Cay: a tiny white-sand cay at noon. A whale-jaw arch frames the crooked jetty, Barnacle Bev sells tackle
// out of salvage, and your boat "Probably Fine" is on the beach where the storm left it.
import * as THREE from 'three';
import { fbm, noise2, smooth, lerp, clamp, rng, TAU } from '../../core/util.js';
import { V, M, hex, Batch, instances, nearInstances, curve, tube, lump, ropeLine } from './castaway-kit.js';
import { mats, JETTY, GREY, WARM, PAINTS, buildJetty, jettyDressing, buildArch, buildStall, buildWreck, buildCamp, starfishGeo, scallopGeo, conchGeo, coconutGeo, bottle, buoy, glassFloat } from './castaway-props.js';
import { poreMat, footTex, share } from './castaway-tex.js';
import { buildReef } from './castaway-reef.js';
import { createVendor } from '../../characters/vendors.js';
import { createBoat } from '../../sea/boats.js';

const PI = Math.PI;
const STALL = { x: 8.4, z: 16.2, yaw: -2.42 }, CAMP = { x: -8.6, z: 7.4, yaw: 1.05 }, FIRE = { x: -5.6, z: 9.6 }, WRECK = { x: -8.6, z: 20.2 };
const TAUc = a => Math.atan2(Math.sin(a), Math.cos(a));
// shoreline radius by compass angle (0 = +Z, toward the jetty)
export function shoreR(a) {
  return 23.6 + 2.3 * Math.sin(2 * a + 0.9) - 2.3 * Math.sin(0.9) + 1.5 * Math.sin(3 * a - 0.7) + 1.5 * Math.sin(0.7) + 0.6 * Math.sin(5 * a) + 3.4 * Math.exp(-((TAUc(a + 1.9) / 0.34) ** 2)) + 0.35 * Math.sin(11 * a + 1);
}
const ISLETS = [[-86, 52, 15, 1.7, 21], [92, -34, 13, 1.6, 5], [-60, -78, 12, 1.5, 9]];
const flat = (h, x, z, cx, cz, r, y) => lerp(y, h, smooth(r * 0.55, r, Math.hypot(x - cx, z - cz)));
export function heightAt(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z), s = shoreR(a) - r;
  let y;
  if (s > 0) {
    y = 1.75 * (1 - Math.exp(-s * 0.08)) + smooth(5, 13, s) * (fbm(x * 0.13 + 7, z * 0.13 + 3, 3) - 0.42) * 1.5;
    y += 1.5 * Math.exp(-((x - 2) ** 2 + (z + 8) ** 2) / 60) + 0.05 * (noise2(x * 0.9, z * 0.9) - 0.5) * smooth(2, 5, s);
    y += 0.075 * Math.exp(-(((s - 3.1 - noise2(a * 9, 2) * 1.2) / 0.55) ** 2)); // berm left by the last high tide
    y = flat(y, x, z, STALL.x, STALL.z, 4.6, 0.78); y = flat(y, x, z, CAMP.x, CAMP.z, 4, 1.2); y = flat(y, x, z, FIRE.x, FIRE.z, 2.4, 1.18);
  } else {
    const d = -s, open = Math.exp(-((a / 0.62) ** 2)), k = lerp(0.0032, 0.0098, open);
    const raw = 0.95 * (1 - Math.exp(-d * 0.135)) + k * d * d + smooth(3, 9, d) * smooth(60, 25, d) * (fbm(x * 0.11 + 30, z * 0.11, 3) - 0.5) * 1.5 * (1 - open * 0.6);
    y = -15 * (1 - Math.exp(-raw / 15));
    for (const [ix, iz, ir, ih] of ISLETS) { const q = Math.hypot((x - ix) * .8, z - iz) / ir * (.86 + noise2(x * .12, z * .12) * .3); if (q < 4) { const o = Math.max(0, q - .55) * ir, p = ih * (1 - smooth(.05, .72, q)) + .3 * (noise2(x * .5, z * .5) - .5) * smooth(.6, .3, q) - .12 * o - .013 * o * o, k = clamp(.5 + (p - y) / 4); y = lerp(y, p, k) + 2 * k * (1 - k) * .5; } }
  }
  // wave ripples pressed into the sand where the water shoals
  const band = smooth(-2.6, -0.9, y) * smooth(0.12, -0.06, y);
  if (band > 0 && r < 60) y += band * 0.022 * Math.sin(s * 8.4 + fbm(x * 0.35, z * 0.35, 3) * 13) * (0.45 + noise2(x * 0.22 + 5, z * 0.22));
  return y;
}

function terrain(ctx, group) {
  const seg = 340, rings = []; // rings hug the shoreline: inland as a fraction, then metres from the water's edge
  for (let i = 0; i <= 30; i++) rings.push([i / 30, -7]);
  for (let d = -6.8; d < 2.0; d += 0.17) rings.push([1, d]); for (let d = 2.0; d < 11; d += 0.19) rings.push([1, d]);
  for (let d = 11, st = 0.3; d < 420; d += st, st = Math.min(d < 110 ? 2.4 : 60, st * 1.11)) rings.push([1, d]);
  const n = rings.length, pos = new Float32Array(n * (seg + 1) * 3), col = new Float32Array(pos.length), spl = new Float32Array(n * (seg + 1) * 4), uv = new Float32Array(n * (seg + 1) * 2), idx = [];
  for (let j = 0, v = 0; j < n; j++) for (let i = 0; i <= seg; i++, v++) {
    const a = (i % seg) / seg * TAU, R = shoreR(a), r = (R + (rings[j][0] < 1 || j <= 30 ? -7 : rings[j][1])) * (j <= 30 ? rings[j][0] : 1), x = Math.sin(a) * r, z = Math.cos(a) * r, y = heightAt(x, z), s = R - r;
    pos.set([x, y, z], v * 3); uv.set([x, z], v * 2);
    const m = fbm(x * 0.21 + 3, z * 0.21, 4), f = noise2(x * 1.3, z * 1.3);
    let c = [1.0, 0.985, 0.95], wet = smooth(0.34 + f * 0.1, 0.04, y) * smooth(-0.5, -0.12, y) * .85, grass = 0;
    if (y > 0.9) { grass = smooth(0.5, 0.7, m) * smooth(8, 13, s) * (0.12 + 0.5 * smooth(0.42, 0.66, fbm(x * 1.1 + 9, z * 1.1 + 4, 3))); c = [1.0, 0.98, 0.94]; }
    const k = 0.93 + 0.12 * m + 0.05 * f; c = c.map(q => q * k);
    const wr = smooth(0.4, 0.1, Math.abs(s - 3.3 - noise2(a * 9, 2) * 1.2)) * smooth(0.35, 0.7, noise2(x * 2.3, z * 2.3)); c = c.map((q, i2) => q * (1 - wr * [0.24, 0.3, 0.38][i2]));
    if (y < -0.7 && r < 130) { const gp = smooth(0.56, 0.64, fbm(x * 0.075 + 50, z * 0.075 + 20, 4)) * smooth(-0.9, -1.8, y) * 0.8; c = [lerp(c[0], 0.24, gp), lerp(c[1], 0.36, gp), lerp(c[2], 0.2, gp)]; }
    col.set(c, v * 3); spl.set([Math.max(0, 1 - wet - grass), wet, grass, 0], v * 4);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; if (j) idx.push(a, b, a + 1); idx.push(a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('splat', new THREE.BufferAttribute(spl, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const nn = g.attributes.normal; for (let j = 0; j < n; j++) { const p = j * (seg + 1), q = p + seg; const v = V(nn.getX(p) + nn.getX(q), nn.getY(p) + nn.getY(q), nn.getZ(p) + nn.getZ(q)).normalize(); nn.setXYZ(p, v.x, v.y, v.z); nn.setXYZ(q, v.x, v.y, v.z); }
  const mesh = new THREE.Mesh(g, ctx.surfaces.terrain({ layers: ['sand', 'wet_sand', 'grass', 'rock'], vertexColors: true, macro: .3, tints: [new THREE.Color(1.2, 1.27, 1.42), new THREE.Color(1.75, 1.95, 2.3), new THREE.Color(1.5, 1.22, .92), 0xffffff] })); mesh.receiveShadow = true; mesh.name = 'terrain'; group.add(mesh); return mesh;
}

export async function build(ctx) {
  const near = [], group = new THREE.Group(), b = new Batch(), m = mats(ctx), r = rng(2024), F = ctx.flora, colliders = [], H = heightAt, dyn = [];
  const at = (x, z, dy = 0) => V(x, H(x, z) + dy, z);
  terrain(ctx, group);

  // --- jetty, arch, stall, wreck, camp
  const barn = [], { end, feet } = buildJetty(b, m, H, barn); jettyDressing(b, m, group, end);
  colliders.push(...feet);
  // what stands on the boards: stacked crab pots, the sitting crate, the tin bucket, a buoy
  for (const [x, z, q] of [[-1.65, 39.45, .34], [-1.65, 39.85, .34], [-1.5, 42.6, .3], [1.62, 39.7, .17], [1.02, 25.35, .14]]) colliders.push({ x, z, r: q });
  const bg = tube([V(0, 0, 0), V(0, 0.55, 0), V(0, 1, 0), V(0, 0.82, 0)], u => u < 0.4 ? 1 - u : u < 0.8 ? 0.55 : 0.32, { sides: 5, caps: false, shade: u => u > 0.8 ? 0.25 : 1 }); near.push(nearInstances(group, bg, poreMat(), barn, { cast: false, far: 13 }));
  colliders.push(...buildArch(b, m, group, H));
  const sY = 0.78, stallAt = M(STALL.x, sY, STALL.z, 0, STALL.yaw, 0), stall = buildStall(b, m, group, stallAt);
  const L = (x, z) => { const v = V(x, 0, z).applyMatrix4(stallAt); return v; };
  for (const [x, z, q] of [[-1.35, .7, .45], [-.7, .7, .4], [0, .7, .4], [.7, .7, .4], [1.35, .7, .45], [2.32, .75, .3], [-2.55, .4, .45], [-2.5, -.35, .4], [-1.6, -1.1, .3], [-.8, -1.1, .3], [0, -1.1, .3], [.8, -1.1, .3], [1.6, -1.1, .3], [1.9, 0, .3], [-1.95, 0, .3], [1.75, 1.75, .34]]) { const p = L(x, z); colliders.push({ x: p.x, z: p.z, r: q }); }
  const vendor = createVendor(ctx, 'castaway'); vendor.object.position.copy(L(0, -0.15)); vendor.object.position.y = sY; vendor.object.rotation.y = STALL.yaw; group.add(vendor.object); dyn.push((dt, t) => vendor.update(dt, t));
  const wy = H(WRECK.x, WRECK.z); buildWreck(b, m, group, M(WRECK.x, wy - 0.16, WRECK.z, -0.05, 2.35, -0.33));
  for (const q of [-2, -1.2, -.4, .4, 1.2, 2]) colliders.push({ x: WRECK.x + Math.sin(2.35) * q, z: WRECK.z + Math.cos(2.35) * q, r: 0.72 });
  const fireAt = at(FIRE.x, FIRE.z);
  buildCamp(b, m, group, ctx, M(CAMP.x, H(CAMP.x, CAMP.z), CAMP.z, 0, CAMP.yaw, 0), M(fireAt.x, fireAt.y, fireAt.z, 0, 0.5, 0));
  colliders.push({ x: FIRE.x, z: FIRE.z, r: 0.75 }, { x: CAMP.x - .6, z: CAMP.z - .3, r: 1.1 }, { x: CAMP.x + .1, z: CAMP.z + 1.0, r: .5 }, { x: CAMP.x + .3, z: CAMP.z - 1.2, r: .6 });

  // the lean-to's posts, and the low back of its roof, which would otherwise be walked through
  { const c = Math.cos(CAMP.yaw), s = Math.sin(CAMP.yaw), put = (x, z, q) => colliders.push({ x: CAMP.x + x * c + z * s, z: CAMP.z - x * s + z * c, r: q });
    for (const x of [-1.3, 1.3]) put(x, .6, .12);
    for (const z of [-.25, -1.05]) for (const x of [-1.35, -.65, .05, .75, 1.4]) put(x, z, .32); }

  // --- driftwood
  const drift = (x, z, len, R, yaw, seed, roots) => {
    const p = [], c = Math.cos(yaw), s = Math.sin(yaw); for (let i = 0; i <= 14; i++) { const u = i / 14 - 0.5, q = u * len, w = Math.sin(u * 5 + seed) * len * 0.05, px = x + c * q - s * w, pz = z + s * q + c * w; p.push(V(px, H(px, pz) + R * 0.42 + Math.max(0, u) * len * 0.05, pz)); }
    b.add(m.wood, tube(p, u => R * (1 - u * 0.6) * (u < 0.03 ? 0.8 : 1), { sides: 11, rough: 0.28, seed, fr: 1.6 }), null, GREY);
    for (let i = 0; i < 3; i++) { const o = p[5 + i * 3], a = yaw + (i % 2 ? 1 : -1) * 0.9, l = len * (0.14 + r() * .12); b.add(m.wood, tube(curve([o, [o.x + Math.cos(a) * l * .5, o.y + l * .3, o.z + Math.sin(a) * l * .5], [o.x + Math.cos(a) * l, o.y + l * (.35 + r() * .4), o.z + Math.sin(a) * l]], 8), u => R * 0.42 * (1 - u * .75), { sides: 7, rough: 0.25, seed: seed + i }), null, GREY); }
    if (roots) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, e = p[0], k = R * (2 + r() * 1.6); b.add(m.wood, tube(curve([e, [e.x - c * R + -s * Math.cos(a) * k * .5, e.y + Math.sin(a) * k * .5, e.z - s * R + c * Math.cos(a) * k * .5], [e.x - c * R * 2.4 - s * Math.cos(a) * k, Math.max(e.y - R, e.y + Math.sin(a) * k), e.z - s * R * 2.4 + c * Math.cos(a) * k]], 8), u => R * .4 * (1 - u * .8), { sides: 6, rough: .3, seed: i }), null, GREY); }
  };
  drift(4.9, 20.6, 3.4, 0.17, 0.35, 3, true); drift(-3.7, 11.6, 1.9, 0.18, 1.0, 5); drift(-6.9, 11.5, 1.6, 0.16, -0.6, 8); drift(15.5, 13.2, 4.2, 0.2, -0.9, 11, true); drift(-19, 9.5, 3.8, 0.19, 1.9, 14, true); drift(-14, -17, 3.6, 0.2, 0.7, 17, true); drift(17, -11, 3, 0.16, 2.2, 19);
  for (const [x, z] of [[4.2, 20.4], [5.6, 20.9], [-3.7, 11.6], [-6.9, 11.5]]) colliders.push({ x, z, r: .32, top: 1.6 });

  // --- HELP (WANTED), in stones and coconuts, on the beach
  const vary = (c, a) => { const k = 1 + (r() - .5) * 2 * a; return c.map(q => q * k); };
  const shade = (k, w) => [k * (1 + .05 * w), k, k * (1 - .13 * w)]; // stone: one value, a little warmer or cooler
  const G = { H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, .5, 1, .5]], E: [[0, 0, 0, 1], [0, 0, 1, 0], [0, .5, .8, .5], [0, 1, 1, 1]], L: [[0, 0, 0, 1], [0, 0, 1, 0]], P: [[0, 0, 0, 1], [0, 1, 1, .95], [1, .95, 1, .5], [1, .5, 0, .48]], W: [[0, 1, .2, 0], [.2, 0, .5, .6], [.5, .6, .8, 0], [.8, 0, 1, 1]], A: [[0, 0, .5, 1], [.5, 1, 1, 0], [.25, .42, .75, .42]], N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], T: [[.5, 0, .5, 1], [0, 1, 1, 1]], D: [[0, 0, 0, 1], [0, 1, .8, .8], [.8, .8, .8, .2], [.8, .2, 0, 0]] };
  const stones = [], pebbles = [], nuts = [], write = (word, cx, cz, yaw, w, h, gap, step, put) => [...word].forEach((ch, i) => { const ox = (i - (word.length - 1) / 2) * (w + gap) - w / 2; for (const [x0, y0, x1, y1] of G[ch]) { const l = Math.hypot((x1 - x0) * w, (y1 - y0) * h), n = Math.max(1, Math.round(l / step)); for (let k = 0; k <= n; k++) { const u = ox + lerp(x0, x1, k / n) * w + (r() - .5) * .07, v = -lerp(y0, y1, k / n) * h + (r() - .5) * .07; put(cx + Math.cos(yaw) * u + Math.sin(yaw) * v, cz - Math.sin(yaw) * u + Math.cos(yaw) * v); } } });
  write('HELP', 15.4, 4.6, 1.27, 1.35, 2.5, 0.6, 0.3, (x, z) => stones.push({ m: M(x, H(x, z) + .02, z, r() - .5, r() * 6, r() - .5, [.15 + r() * .08, .12 + r() * .06, .15 + r() * .07]), c: shade(.2 + r() * r() * .26, r() * .8) }));
  write('WANTED', 17.6, 3.9, 1.27, 0.62, 0.85, 0.3, 0.2, (x, z) => nuts.push({ m: M(x, H(x, z) + .03, z, r() * 6, r() * 6, 0, .15 + r() * .03), c: vary([.34, .22, .125], .3) }));
  const stoneOf = (seed, det) => { const g = lump(1, seed, { det, amp: .42, f: .9, flat: .72 }), p = g.attributes.position, u = g.attributes.uv, c = []; for (let i = 0; i < p.count; i++) { const k = lerp(.5, 1, smooth(-.45, .25, p.getY(i))) * (.86 + .28 * noise2(p.getX(i) * 2.2 + 7, p.getZ(i) * 2.2 + p.getY(i))); c.push(k, k, k); u.setXY(i, u.getX(i) * .3 + seed, u.getY(i) * .3); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  for (let i = 0; i < 90; i++) { const a = r() * TAU, d = shoreR(a) - 1 - r() * 7, x = Math.sin(a) * d, z = Math.cos(a) * d, s = .02 + r() * r() * .09; pebbles.push({ m: M(x, H(x, z), z, r(), r() * 6, r(), s), c: shade(.42 + r() * .5, r()) }); }
  for (let i = 0; i < 3; i++) near.push(nearInstances(group, stoneOf(3 + i * 4, 4), m.rock, stones.filter((_, k) => k % 3 === i), { low: stoneOf(3 + i * 4, 2), near: 7, far: 70 }));
  near.push(nearInstances(group, stoneOf(9, 2), m.rock, pebbles, { cast: false, far: 20 }));

  // --- palms. dir = compass heading of the lean
  const palm = (x, z, height, lean, dir, seed) => { const p = F.palm({ height, lean, seed }); p.position.copy(at(x, z, -.12)); p.rotation.y = dir - PI / 2; group.add(p); colliders.push({ x, z, r: .24 }); for (let i = 0, n = r() * 3; i < n; i++) { const nx = x + (r() - .5) * 3, nz = z + (r() - .5) * 3; nuts.push({ m: M(nx, H(nx, nz) + .07, nz, r() * 6, r() * 6, 0, .2 + r() * .04), c: r() < .4 ? vary([.44, .46, .2], .2) : vary([.4, .27, .155], .3) }); } };
  palm(-4.6, 14.9, 7.6, .55, -.35, 1); palm(-5.7, 14.0, 6.0, .4, -1.3, 2); palm(4.4, 19.0, 8.0, .4, .35, 3); palm(11.7, 14.2, 7.0, .5, .9, 4); palm(12.3, 12.6, 5.6, .3, 1.7, 5); palm(-15.5, 11.5, 6.8, .7, -1.0, 6);
  palm(-12, 4, 7.4, .35, -1.9, 7); palm(-11, 2.4, 5.8, .25, -.6, 8); palm(1.5, -5, 8.6, .22, 2.6, 9); palm(3.4, -6.5, 7.2, .3, 1.5, 10); palm(-1.6, -7, 7.9, .3, -2.2, 11); palm(9, -9, 7.0, .45, 2.4, 12); palm(-8, -13, 7.4, .5, -2.7, 13); palm(-9.6, -11.8, 5.6, .4, -1.9, 14); palm(16.3, -3, 6.4, .7, 1.7, 15); palm(3, -17, 6.6, .6, 3.0, 16);
  near.push(nearInstances(group, coconutGeo(), poreMat(), nuts, { low: coconutGeo(6, 7), near: 8, far: 60 }));

  // --- undergrowth
  const pts = (n, f, clump) => { const o = []; for (let i = 0; i < n * 9 && o.length < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 20, x = Math.sin(a) * d, z = Math.cos(a) * d, y = H(x, z); if (y < .85 || !f(x, z, y)) continue; o.push({ x, y: y - .02, z, s: .7 + r() * .7 }); } return o; };
  const clear = (x, z) => Math.hypot(x - STALL.x, z - STALL.z) > 3.6 && Math.hypot(x - CAMP.x, z - CAMP.z) > 2.6 && Math.hypot(x - FIRE.x, z - FIRE.z) > 2 && !(Math.abs(x) < 2.3 && z > 1) && !(x > 11.5 && z > -1 && z < 11);
  const dune = (x, z) => clear(x, z) && fbm(x * .21 + 3, z * .21, 4) > .5 + r() * .12;
  group.add(F.grass({ points: pts(1500, dune), height: .5, color: 0x9fae62, seed: 3 })); group.add(F.grass({ points: pts(420, dune), height: .68, color: 0xb9b577, seed: 8 }));
  group.add(F.flowers({ points: pts(130, dune), seed: 4, color: 0xd977b0 }));
  for (const [x, z, s] of [[-13.6, 6.2, 1.1], [-10.9, 5, .8], [-3.4, -4.5, 1.2], [5.5, -4.2, 1.1], [7.8, -7, .9], [-6.4, -11, 1.2], [12.9, 13.6, .9], [11, 11.6, .75], [-.4, -9.5, 1.3], [4.6, -10, 1], [-12.6, -5, 1.2], [-15, -3.2, .8], [10.5, -4, 1.0], [-6.2, 3.4, .8], [10.2, 8.6, .7]]) { const o = F.bush({ size: s, seed: Math.floor(s * 100 + x) }); o.position.copy(at(x, z, -.05)); o.rotation.y = r() * 6; group.add(o); if (s > .85) colliders.push({ x, z, r: s * .55 }); }
  for (let i = 0; i < 12; i++) { const [p] = pts(1, (x, z) => clear(x, z) && Math.hypot(x, z) < 15); if (!p) continue; const o = F.fern({ size: .45 + r() * .3, seed: i % 4 }); o.position.set(p.x, p.y, p.z); group.add(o); }
  { // beach morning glory: runners creeping down the dune, paired leaves standing off them
    const leaves = [], sp = new Batch(), sm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide });
    for (let i = 0, made = 0; i < 200 && made < 13; i++) { // each plant sends out a handful of runners
      const a0 = r() * TAU, d0 = shoreR(a0) - 6.4 - r() * 4, X0 = Math.sin(a0) * d0, Z0 = Math.cos(a0) * d0; if (!clear(X0, Z0) || H(X0, Z0) < .8) continue; made++;
      for (let q = 0, m0 = 4 + Math.floor(r() * 4); q < m0; q++) {
        let x = X0 + (r() - .5) * .3, z = Z0 + (r() - .5) * .3, h = q / m0 * TAU + r() * .7; const p = [], L = .075, n = 12 + Math.floor(r() * 22), bend = (r() - .5) * .12, g = .8 + r() * .5;
        for (let j = 0; j <= n; j++) {
          p.push(V(x, H(x, z) + .012, z));
          if (j) { const s = .044 + r() * .026 - j / n * .018, side = j % 2 ? 1 : -1, w = h + side * (.7 + r() * .6), f = g * (.75 + r() * .5); leaves.push({ m: M(x + Math.sin(w) * .02, H(x, z) + .024 + r() * .03, z + Math.cos(w) * .02, (r() - .6) * .5, w, (r() - .5) * .6, s), c: j === n ? [.3, .42, .1] : r() < .06 ? [.42, .33, .1] : [.105 * f, .23 * f, .05 * f] }); }
          h += bend + (r() - .5) * .35; x += Math.sin(h) * L; z += Math.cos(h) * L; if (!clear(x, z)) break;
        }
        if (p.length > 3) sp.add(sm, tube(p.filter((_, j) => j % 2 === 0 || j === p.length - 1), .0045, { sides: 3, caps: false }), null, [.2, .13, .07]);
      }
    }
    sp.build(group, { cast: false });
    const pos = [0, 0, 0, 0, -.16, 1.5], out = [[-.55, .05, .15], [-1.02, .22, .85], [-.72, .2, 1.65], [-.3, .08, 1.95]], col = [.8, .8, .8, 1.1, 1.1, 1], idx = []; for (const s of [-1, 1]) { const o = pos.length / 3; for (const [x, y, z] of out) { pos.push(x * -s, y, z); col.push(1, 1, 1); } const F2 = [0, o, o + 1, 0, o + 1, 1, 1, o + 1, o + 2, 1, o + 2, o + 3]; for (let i = 0; i < 12; i += 3) idx.push(F2[i], s > 0 ? F2[i + 2] : F2[i + 1], s > 0 ? F2[i + 1] : F2[i + 2]); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); lg.setIndex(idx); lg.computeVertexNormals(); near.push(nearInstances(group, lg, sm, leaves, { far: 32, name: 'vines' }));
  }
  // weathered limestone at the windward end
  for (const [x, z, s, q] of [[-18.6, -7.5, 1.9, 1], [-20.6, -5.4, 1.2, 2], [-17.4, -10.4, 1.4, 3], [-21.8, -8.2, 1.0, 4], [-19.6, -12.5, .8, 5], [19.2, 8.6, .8, 6], [20.4, 6.6, .55, 7], [-14.7, 16.6, .55, 8], [9.8, 21.6, .5, 9], [10.9, 21.9, .8, 10], [12.2, 21.0, .45, 11], [-25, 2, 1.1, 12], [-16.2, -8, .7, 13]]) { const o = F.rock({ size: s, seed: q, kind: 'limestone' }); o.position.copy(at(x, z, -s * .12)); o.rotation.y = q * 1.7; group.add(o); colliders.push({ x, z, r: s * .85 }); }

  // --- tideline: shells, starfish, weed
  const stars = [], shells = [], cones = [], tide = (n, lo, hi, f) => { for (let i = 0; i < n; i++) { const a = i < n * .45 ? (r() - .5) * 1.5 : r() * TAU, d = shoreR(a) - lo - r() * (hi - lo), x = Math.sin(a) * d, z = Math.cos(a) * d; f(x, z, H(x, z)); } };
  const SC = [0xcf7a4a, 0xb95245, 0xd9a566, 0x9c5a63, 0x5f82a3].map(hex);
  tide(34, -7, 1.6, (x, z, y) => { const s = .09 + r() * .1; stars.push({ m: M(x, y + .004, z, 0, r() * 6, 0, s), c: SC[Math.floor(r() * 5)] }); });
  for (const [x, z, s] of [[-1.9, 20.4, .16], [2.2, 19.6, .13], [1.7, 21.2, .15]]) stars.push({ m: M(x, H(x, z) + .004, z, 0, r() * 6, 0, s), c: SC[Math.floor(r() * 3)] });
  tide(230, .2, 5.4, (x, z, y) => shells.push({ m: M(x, y + .002, z, (r() - .5) * .6 + (r() < .4 ? PI : 0), r() * 6, (r() - .5) * .5, .025 + r() * .035), c: [[1, .93, .85], [1, .72, .6], [.86, .74, .66], [.95, .86, .62], [.78, .7, .8]][Math.floor(r() * 5)] }));
  tide(30, .5, 5, (x, z, y) => cones.push({ m: M(x, y + .025, z, r() * .5, r() * 6, r() * .5, .06 + r() * .09), c: [1, .86 + r() * .14, .76 + r() * .2] }));
  const sg = starfishGeo(), shell = scallopGeo(), cg = conchGeo(); near.push(nearInstances(group, sg, poreMat(), stars, { cast: false, far: 24 }), nearInstances(group, shell, poreMat(), shells, { cast: false, far: 15 }), nearInstances(group, cg, poreMat(), cones, { far: 20 }));
  const wg = []; { // wrack line: curled ribbons of dried weed
    const pos = [], col = [], idx = [], uv = []; for (let i = 0; i < 3400; i++) { const a = r() * TAU, d = shoreR(a) - 3.3 - noise2(a * 9, 2) * 1.2 + (r() - .5) * .7, x = Math.sin(a) * d, z = Math.cos(a) * d; if (noise2(x * 1.4, z * 1.4) < .6) continue; let h = r() * TAU, px = x, pz = z; const w = .003 + r() * r() * .009, L = .016 + r() * .022, tw = (r() - .5) * .55, wob = r() * 6, k = .4 + r() * .7, base = pos.length / 3, br = r() < .6; for (let j = 0; j <= 10; j++) { const y = H(px, pz) + .007 + .016 * (.5 + .5 * Math.sin(j * .7 + i)), e = w * (j === 0 || j === 10 ? .25 : .8 + .3 * Math.sin(j * 2.1 + wob)); pos.push(px - Math.sin(h) * e, y, pz + Math.cos(h) * e, px + Math.sin(h) * e, y + e * .7, pz - Math.cos(h) * e); uv.push(0, j, 1, j); for (let q = 0; q < 2; q++) col.push(...(br ? [.2 * k, .12 * k, .055 * k] : [.2 * k, .19 * k, .07 * k])); if (j < 10) idx.push(base + j * 2, base + j * 2 + 1, base + j * 2 + 2, base + j * 2 + 1, base + j * 2 + 3, base + j * 2 + 2); h += tw + .3 * Math.sin(j * .8 + wob); px += Math.cos(h) * L; pz += Math.sin(h) * L; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 })); o.receiveShadow = true; group.add(o);
  }

  // --- footprints: out of the wreck, to the fire, to where you stand
  { const path = curve([[-7.2, 0, 18.7], [-5.2, 0, 17.0], [-3.2, 0, 14.4], [-3.0, 0, 11.4], [-1.6, 0, 8.4], [0, 0, 7.2]], 120), list = [], n = V(), q = new THREE.Quaternion(), up = V(0, 1, 0); let acc = 0, side = 1;
    for (let i = 1; i < path.length - 1; i++) { acc += path[i].distanceTo(path[i - 1]); if (acc < .56) continue; acc = 0; side = -side; const dx = path[i + 1].x - path[i].x, dz = path[i + 1].z - path[i].z, l = Math.hypot(dx, dz), x = path[i].x + dz / l * .11 * side, z = path[i].z - dx / l * .11 * side; n.set(H(x - .1, z) - H(x + .1, z), .2, H(x, z - .1) - H(x, z + .1)).normalize(); q.setFromUnitVectors(up, n); const mm = new THREE.Matrix4().compose(V(x, H(x, z) + .012, z), q, V(1, 1, 1)).multiply(M(0, 0, 0, 0, Math.atan2(dx, dz) + side * -.1, 0, [side, 1, 1])); list.push({ m: mm }); }
    const ft = footTex(), fm = new THREE.MeshStandardMaterial({ map: ft.map, normalMap: ft.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), color: 0xcdb48a, transparent: true, opacity: .85, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), g = new THREE.PlaneGeometry(.17, .34).rotateX(-PI / 2).rotateY(PI); const o = instances(g, fm, list, { cast: false }); o.frustumCulled = false; group.add(o); }

  // --- messages in bottles
  const NOTES = [[-2.6, 20.1, 'The note reads: "If found, please send sandwiches."'], [-14.6, 14.8, 'The note reads: "Day 1. Threw a bottle in the sea. Day 2. It came back."'], [18.6, -8.6, 'The note reads: "The boot is still out there. It remembers."']], bottles = [];
  for (const [x, z, text] of NOTES) { const p = at(x, z), h = r() * 6; b.push(M(p.x, p.y + .025, p.z, 0, h, 0)).push(M(0, 0, 0, 1.32, 0, 0)); bottle(b, m, M(0, -.1, 0), 0x79b58c, true); b.pop().pop(); bottles.push({ id: 'bottle', pos: p, radius: 1.6, label: 'Read the message', action: () => { ctx.events.emit('toast', { text }); ctx.events.emit('sfx', { name: 'ui_open' }); } }); }
  // odds and ends washed up
  buoy(b, m, M(3.1, H(3.1, 21.4) + .07, 21.4, 1.5, .6, 0), PAINTS[2], PAINTS[0], 1.2); glassFloat(b, m, M(-5.2, H(-5.2, 20.9) + .1, 20.9), .15, 0x4fae98); glassFloat(b, m, M(13.4, H(13.4, 17) + .08, 17), .12, 0x5b9ec8);
  b.build(group);

  for (const o of group.children) if (o.isInstancedMesh) o.name ||= 'set-dressing';
  // --- life of the camp: flame, embers' light, a thread of smoke seen from out at sea
  const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; vec3 c=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); gl_Position=projectionMatrix*vec4(c+vec3(1.,0.,0.)*position.x+up*position.y,1.); }',
    fragmentShader: `varying vec2 u; uniform float t; float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 p=vec2(u.x*2.-1.,u.y); float q=n(vec2(p.x*3.,p.y*3.5-t*3.2))*.6+n(vec2(p.x*7.,p.y*7.-t*5.5))*.4; p.x+=(q-.5)*.75*p.y; float w=.62*pow(max(0.,1.-p.y),.75)*smoothstep(0.,.12,p.y+.05); float a=smoothstep(w,w*.25,abs(p.x))*smoothstep(1.,.35,p.y+q*.55-.2); vec3 c=mix(vec3(1.,.17,.02),vec3(1.,.72,.22),a*a); gl_FragColor=vec4(c*a*2.6,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(.75, .8).translate(0, .4, 0), flameMat); flame.position.copy(fireAt); flame.position.y += .04; group.add(flame);
  const N = 26, sm = new THREE.InstancedBufferGeometry(); sm.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); sm.setIndex([0, 1, 2, 0, 2, 3]); sm.setAttribute('k', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i / N), 1)); sm.instanceCount = N;
  const smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'attribute float k; uniform float t; varying vec2 u; varying float a; void main(){ u=position.xy; float l=fract(k+t*.045); a=l; vec3 w=(modelMatrix*vec4(0.,0.,0.,1.)).xyz+vec3(l*l*2.6+sin(l*7.+k*40.)*.22*l, .6+l*7.5, l*l*1.1+cos(l*6.+k*23.)*.2*l); vec4 v=viewMatrix*vec4(w,1.); float s=.1+l*.85, r=k*50.+l*2.; v.xy+=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy*s; gl_Position=projectionMatrix*v; }',
    fragmentShader: `varying vec2 u; varying float a; void main(){ float d=dot(u,u); if(d>1.) discard; float n=.5+.5*sin(u.x*4.+a*9.)*sin(u.y*5.+a*5.); gl_FragColor=vec4(vec3(.72,.72,.74), pow(1.-d,1.6)*(.55+.45*n)*.2*smoothstep(0.,.08,a)*(1.-a));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const smoke = new THREE.Mesh(sm, smokeMat); smoke.position.copy(fireAt); smoke.frustumCulled = false; group.add(smoke);
  dyn.push((dt, t) => { flameMat.uniforms.t.value = smokeMat.uniforms.t.value = t; });

  // --- reef, far islets, the boat you are saving for
  near.push(buildReef(group, H, shoreR));
  farIslets(group, ctx, r);
  for (const [x, z, , , s] of ISLETS) for (let i = 0; i < 3; i++) { const px = x + (r() - .5) * 7, pz = z + (r() - .5) * 5, p = F.palm({ height: 5.5 + i, lean: .4, seed: 1 + (s + i) % 6 }); p.position.copy(at(px, pz, -.1)); p.rotation.y = r() * 6; group.add(p); }
  for (const [x, z, ir, , s] of ISLETS) { // scrub on the crown, rocks at the waterline, a stranded trunk
    for (let i = 0; i < 4; i++) { const o = F.bush({ size: .9 + r() * .7, seed: 20 + i }); o.position.copy(at(x + (r() - .5) * 8, z + (r() - .5) * 5, -.15)); o.rotation.y = r() * 6; group.add(o); }
    for (let i = 0; i < 4; i++) { const a = s + i * 1.7 + r(), d = ir * (.5 + r() * .25), k = .5 + r() * .9, o = F.rock({ size: k, seed: 1 + (s + i) % 8, kind: 'limestone' }); o.position.copy(at(x + Math.cos(a) * d * 1.2, z + Math.sin(a) * d, -k * .15)); o.rotation.y = r() * 6; group.add(o); }
  }
  const mooring = { x: 3.75, z: 40.6, yaw: 0.06 }, boat = createBoat(ctx, 'dinghy'); boat.object.position.set(mooring.x, 0, mooring.z); boat.object.rotation.y = mooring.yaw; group.add(boat.object);
  dyn.push((dt, t) => { const o = boat.object, w = ctx.water, h = w?.heightAt?.(mooring.x, mooring.z) || 0, hf = w?.heightAt?.(mooring.x, mooring.z + 1.6) || 0, hs = w?.heightAt?.(mooring.x + .8, mooring.z) || 0; o.position.y = lerp(o.position.y, h, Math.min(1, dt * 4)); o.rotation.x = lerp(o.rotation.x, (h - hf) / 1.6, Math.min(1, dt * 2)); o.rotation.z = lerp(o.rotation.z, (hs - h) / .8 * .6, Math.min(1, dt * 2)); o.position.x = mooring.x + Math.sin(t * .4) * .06; boat.update?.(dt, t); });
  { const lb = new Batch(); lb.add(m.rope, ropeLine(end[3].clone().setY(1.5), V(mooring.x - .3, .55, mooring.z + 1.5), .22, .016, 16)); lb.build(group); }

  const cf = L(0, 1.7);
  return {
    group, heightAt: H, colliders,
    decks: JETTY.map(s => ({ x: s.x, z: s.z, w: s.w + (s.w > 4 ? 0 : .06), l: s.l, yaw: s.yaw, y: s.y, surface: 'wood' })),
    spawn: { x: 0, z: 6.6, yaw: PI }, vendor: { x: STALL.x, z: STALL.z, yaw: STALL.yaw }, mooring,
    interactables: [
      { id: 'vendor', pos: V(lerp(cf.x, STALL.x, .5), sY, lerp(cf.z, STALL.z, .5)), radius: 3.4, label: 'Talk to Barnacle Bev', action: () => ctx.events.emit('vendor:open') },
      { id: 'boat', pos: V(1.9, 1.06, 41.2), radius: 3.6, label: 'Look at the Patched Dinghy', action: () => ctx.events.emit('passage:open') },
      ...bottles,
    ],
    update(dt, t) { for (const f of dyn) f(dt, t); for (const f of near) f(ctx.camera); },
    dispose() { boat.dispose?.(); },
  };
}

// Low green cays and one tall blue island along the horizon, softened by the air.
function farIslets(group, ctx, r) {
  const pos = [], col = [], idx = [];
  const islet = (dist, a, w, h, kind) => {
    const cx = Math.sin(a) * dist, cz = Math.cos(a) * dist, NX = kind ? 110 : 56, NY = kind ? 14 : 9, base = pos.length / 3, tx = Math.cos(a), tz = -Math.sin(a);
    const top = (u, v) => { const e = Math.max(0, 1 - (u * u + v * v)), n = fbm(u * 3 + dist, v * 3 + a * 9, 4), g = kind ? Math.abs(fbm(u * 9 + dist, v * 4 + a * 5, 4) - .5) * 2 : 0; return [(Math.pow(e, kind ? 1.35 : .6) * (kind ? .35 + n * 1.25 - g * .3 : .5 + n) * h) - .8, g]; };
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const u = i / NX * 2 - 1, v = j / NY * 2 - 1, [y, gul] = top(u, v);
      pos.push(cx + tx * u * w - Math.sin(a) * v * w * .5, y, cz + tz * u * w - Math.cos(a) * v * w * .5);
      const s = smooth(kind ? 3.2 : 2.1, .4, y), g = (.5 + fbm(u * 26 + a, v * 12 + dist, 3) * .85) * (kind ? .55 + gul * 1.5 : 1), rk = kind ? smooth(.36, .6, gul) * smooth(h * .25, h * .6, y) * .6 : 0;
      col.push(lerp(lerp(.12 * g, .3, rk), .82, s), lerp(lerp(.2 * g, .27, rk), .76, s), lerp(lerp(.09 * g, .2, rk), .6, s));
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const p = base + j * (NX + 1) + i, q = p + NX + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    if (kind) return;
    const P = (x, y, z, sh) => { pos.push(x, y, z); col.push(.075 * sh, .14 * sh, .05 * sh); };
    // scrub along the crest, two ragged rows of it, so that the palms stand in something
    for (const row of [-.12, .16]) { const n = 200, b0 = pos.length / 3; for (let i = 0; i <= n; i++) { const u = (i / n - .5) * 1.72, x = cx + tx * u * w - Math.sin(a) * row * w * .5, z = cz + tz * u * w - Math.cos(a) * row * w * .5, y = top(u, row)[0], k = smooth(.86, .5, Math.abs(u)) * smooth(.34, .56, fbm(u * 7 + dist + row * 9, 3, 3)); P(x, y - .6, z, .6); P(x, y + k * (1.2 + 5.5 * fbm(u * 38 + dist, row * 9, 3) + r() * .8) - .5, z, 1.1 + r() * .7); if (i < n) { const c = b0 + i * 2; idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); } } }
    for (let k = 0; k < 34; k++) { // palms in clumps, trunks that curve, thin arching leaves
      const cl = noise2(Math.floor(k / 5) * 7.3 + dist, 1) * 1.4 - .7, u = clamp(cl + (r() - .5) * .2, -.78, .78), H0 = 6 + r() * 7, lean = (r() - .5) * 5, x = cx + tx * u * w, z = cz + tz * u * w, y0 = top(u, 0)[0] - .5, sh = .8 + r() * .5, Q = (dx, y, s) => P(x + tx * dx, y, z + tz * dx, s * sh), t0 = pos.length / 3;
      for (const [f, wd] of [[0, .42], [.55, .3], [1, .24]]) { const dx = lean * f * f, y = y0 + H0 * f; Q(dx - wd, y, 1.5); Q(dx + wd, y, 1.5); }
      for (const o of [0, 2]) idx.push(t0 + o, t0 + o + 1, t0 + o + 2, t0 + o + 1, t0 + o + 3, t0 + o + 2);
      for (let f = 0; f < 11; f++) { const t = f / 10 * PI * 1.24 - .38 + (r() - .5) * .16, L = 3.3 + r() * 1.3, c = pos.length / 3, ox = Math.cos(t), oy = Math.sin(t), cy = y0 + H0; Q(lean, cy, .9); Q(lean + ox * L * .5, cy + oy * L * .5 + .75, 1.9); Q(lean + ox * L * .52, cy + oy * L * .5 - .05, .9); Q(lean + ox * L, cy + oy * L * .55 - 1.5, 1.3); idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); }
    }
  };
  islet(520, .52, 70, 9, 0); islet(690, -.42, 95, 10, 0); islet(1500, -.12, 330, 150, 1); islet(1750, .2, 210, 80, 1); islet(620, 1.6, 60, 8, 0); islet(1400, 2.3, 260, 110, 1); islet(560, -1.7, 80, 9, 0); islet(1600, -2.5, 300, 130, 1); islet(740, 3.0, 90, 9, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); o.name = 'horizon'; group.add(o);
}
