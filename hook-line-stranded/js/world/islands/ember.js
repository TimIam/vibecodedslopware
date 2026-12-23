// Ember Atoll. Black sand, a breached volcano that pours into the sea, a causeway of basalt columns, a charter pier with
// a weigh-in gantry and Captain Rua's shack under an upturned hull. Owner: island:ember (docs/CONTRACT.md).
import * as THREE from 'three';
import { ISLAND_BY_ID } from '../../data/islands.js';
import { rng, noise2, fbm, smooth, lerp, clamp } from '../../core/util.js';
import { groundHeight, buildTerrain, buildHorizon, flows, nearestFlow, shoreR, VENTS, CONE } from './ember_terrain.js';
import { heightAt, buildColumns } from './ember_columns.js';
import { createLava, createSeams, createSmoke, createSparks } from './ember_fx.js';
import { buildPier, buildShack, tideStone, PIER, SHACK } from './ember_props.js';
import { Batch, shard, splinter, matrix, pole } from './ember_kit.js';
import { createBoat } from '../../sea/boats.js';

// Plants go in one by one: flora gathers them into batches with their own level of detail once the location is up.
function plant(make, places) {
  const group = new THREE.Group();
  for (const p of places) { const c = make(p); c.position.set(p.x, p.y, p.z); c.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); c.scale.multiplyScalar(p.s || 1); group.add(c); }
  return group;
}

const shardSet = () => [0, 1, 2, 3].map(k => shard(400 + k, 13, [1, 0.72, 0.86], 3));
function rubble(geo, mat, places, r) {
  const m = new THREE.InstancedMesh(geo, mat, places.length), o = new THREE.Object3D();
  places.forEach((p, i) => { o.position.set(p.x, p.y + p.s * 0.2, p.z); o.rotation.set((r() - 0.5) * 0.8, p.ry, (r() - 0.5) * 0.8); o.scale.setScalar(p.s * 1.25); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true; m.name = 'ember-rubble'; return m;
}

// volcanic glass: black and slick, rippled where it broke, with a dull weathered rind in places
function obsidian() {
  const m = new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: 0.13, metalness: 0, vertexColors: true, envMapIntensity: 1.25 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOb; float oH(vec3 p){ p=fract(p*vec3(.1031,.1137,.0973)); p+=dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
float oN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.); return mix(mix(mix(oH(i),oH(i+e.yxx),f.x),mix(oH(i+e.xyx),oH(i+e.yyx),f.x),f.y),mix(mix(oH(i+e.xxy),oH(i+e.yxy),f.x),mix(oH(i+e.xyy),oH(i+e.yyy),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float oR=smoothstep(.5,.68,oN(vOb*2.6)*.7+oN(vOb*11.)*.3+(.25-fract(vOb.y))*.0); diffuseColor.rgb=mix(diffuseColor.rgb*(1.+oN(vOb*vec3(5.,40.,5.))*.8),vec3(.052,.044,.04)*(.6+oN(vOb*38.)*.8),oR);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness+oN(vOb*7.)*.12,.85,oR);')
      .replace('#include <normal_fragment_maps>', `{ vec3 c=(floor(vOb*1.6)+.5)/1.6+vec3(.21,-.3,.17); float w=length(vOb-c)*46.+oN(vOb*6.)*3.; float h=(sin(w)*.0022+oN(vOb*9.)*.02)*(1.-oR)+oN(vOb*42.)*.008*oR; vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal+sign(det)*(dFdx(h)*r1+dFdy(h)*r2)); }`);
  };
  m.customProgramCacheKey = () => 'ember-obsidian'; return m;
}

export async function build(ctx) {
  const info = ISLAND_BY_ID.ember, group = new THREE.Group(), r = rng(2024), out = { decks: [], colliders: [] }, tick = [];
  const add = o => { if (o) group.add(o); return o; };
  const { mesh, seamGeometry } = buildTerrain(ctx); add(mesh);

  add(buildColumns(ctx, out.colliders));
  const lava = createLava(ctx); add(lava.group); add(createSeams(seamGeometry, lava.time));
  const far = buildHorizon(ctx); add(far.mesh);

  const wind = [16, -9], plumes = [
    { x: CONE.x, y: CONE.lake + 1, z: CONE.z, n: 64, rise: 58, life: 34, s0: 6, s1: 34, wind: [46, -20], color: [0.62, 0.55, 0.55], alpha: 0.62, glow: 1.1, spread: 4 },
    { x: far.smoke.x, y: far.smoke.y, z: far.smoke.z, n: 16, rise: 150, life: 80, s0: 26, s1: 110, wind: [150, -40], color: [0.55, 0.5, 0.52], alpha: 0.5 }];
  for (const f of [flows[0], flows[2]]) { let e = f.samples.find(p => p.y < 0.05) || f.samples.at(-1); plumes.push({ x: e.x + e.tx * 1.5, y: 0.1, z: e.z + e.tz * 1.5, n: 34, rise: 15, life: 9, s0: 2.2, s1: 11, wind: [8, -5], color: [1.15, 1.08, 1.05], alpha: 0.6, glow: 0.45, spread: 4 }); f.entry = e; }
  for (const v of VENTS) plumes.push({ x: v.x, y: groundHeight(v.x, v.z) + 0.1, z: v.z, n: 14, rise: 4.6 * v.s, life: 5.5, s0: 0.35, s1: 2.6, wind: [2.2, -1.3], color: [1.1, 1.06, 1.0], alpha: 0.5, spread: 0.2 });
  const smoke = add(createSmoke(ctx, plumes, lava.time)); void wind;
  const e0 = flows[0].entry; add(createSparks([{ x: CONE.x, y: CONE.lake + 0.5, z: CONE.z, n: 90, up: 15, spread: 2.6, size: 0.5 }, { x: e0.x, y: 0.5, z: e0.z, n: 30, up: 4.5, spread: 1.6, size: 0.12 }], lava.time));
  const glow = (x, y, z, i, d) => { const l = new THREE.PointLight(0xff5a1c, i, d, 1.7); l.position.set(x, y, z); add(l); return l; };
  const g0 = glow(e0.x + 2, 3, e0.z - 3, 34, 24), g1 = glow(5, 3.6, 13, 20, 14), g2 = glow(CONE.x, CONE.lake + 5, CONE.z, 90, 30);
  tick.push((dt, t) => { const f = 0.88 + 0.12 * Math.sin(t * 2.3) * Math.sin(t * 5.1 + 1); g0.intensity = 34 * f; g1.intensity = 20 * (0.9 + 0.1 * Math.sin(t * 3)); g2.intensity = 90 * f; });

  const pier = buildPier(ctx, out); add(pier.group); tick.push(pier.update);
  const shack = buildShack(ctx, out); add(shack.group); tick.push(shack.update);

  // tide stones: a pair at the head of the pier, three up the slope
  const stones = new Batch(ctx, undefined, 3);
  for (const [x, z, h, ry, k] of [[-2.75, 30.6, 2.9, Math.PI - 0.22, 1], [2.85, 30.9, 2.55, Math.PI + 0.25, 2], [-9.5, 15.5, 3.3, 0.45, 3], [9.4, 14.2, 2.7, -0.5, 4], [-3.2, 12.6, 2.2, 0.12, 5]]) { const st = add(tideStone(ctx, k, h, h * 0.42, h * 0.2)), low = Math.min(...[-1, 1].flatMap(a => [-1, 1].map(b => groundHeight(x + Math.cos(ry) * a * h * 0.2 + Math.sin(ry) * b * h * 0.1, z - Math.sin(ry) * a * h * 0.2 + Math.cos(ry) * b * h * 0.1)))); st.position.set(x, Math.max(low + 0.05, groundHeight(x, z) - 0.6), z); st.rotation.set((r() - 0.5) * 0.06, ry, (r() - 0.5) * 0.08); out.colliders.push({ x, z, r: h * 0.2 }); }

  // obsidian: where the lava chilled fast. Glassy lumps half sunk in the ground, and the flakes that came off them
  const obs = obsidian(), lumps = [0, 1, 2, 3, 4].map(k => shard(720 + k, 8, [1, 0.66, 0.8], 6));
  const cluster = (x, z, s, n) => { for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i ? s * (0.35 + Math.pow(r(), 1.6) * 1.5) : 0, big = i < 4, q = s * (i ? (big ? 0.24 + r() * 0.26 : 0.07 + r() * 0.1) : 0.62), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, g = groundHeight(px, pz); if (g < -0.6) continue;
    stones.add(big ? lumps[Math.floor(r() * 5)] : splinter(Math.floor(r() * 1e6)), obs, { p: [px, g + q * (big ? 0.12 : 0.2), pz], r: big ? [(r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.9] : [1.35 + (r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.6], s: big ? q : [q * 0.8, q, q * 0.45], vary: 0 }); }
    if (s > 0.6) out.colliders.push({ x, z, r: s * 0.55 }); };
  cluster(-6.8, 24.6, 0.8, 11); cluster(8.6, 11.6, 1.0, 12); cluster(-0.6, 9.4, 0.8, 9); cluster(-36, 17.5, 1.5, 16); cluster(-18, 30, 0.6, 9); cluster(6.6, 33.8, 0.5, 8); cluster(-33, 22, 1.1, 12); cluster(-26, -3, 1.4, 9);
  add(stones.build());

  // --- plants -------------------------------------------------------------------------------------------------------
  const lush = (x, z) => fbm(x * 0.13 + 30, z * 0.13 + 8, 4);
  const F = ctx.flora, onCol = (x, z) => heightAt(x, z) > groundHeight(x, z) + 0.05;
  const clear = (x, z, pad = 0) => Math.hypot(x - SHACK.x, z - SHACK.z) > 5.6 + pad && !(Math.abs(x) < 2.6 + pad && z > 8) && nearestFlow(x, z, 7).d > 2.2 + pad * 0.5 && !onCol(x, z) && VENTS.every(v => Math.hypot(x - v.x, z - v.z) > 2.4);
  const STONES = [[-2.75, 30.6], [2.85, 30.9], [-9.5, 15.5], [9.4, 14.2], [-3.2, 12.6]], open = (x, z, d = 3) => STONES.every(s => Math.hypot(x - s[0], z - s[1]) > d);
  const slope = (x, z) => Math.hypot(groundHeight(x + 0.7, z) - groundHeight(x - 0.7, z), groundHeight(x, z + 0.7) - groundHeight(x, z - 0.7)) / 1.4;
  const scatter = (n, test, pad, gap = 0) => { const a = []; for (let k = 0; k < n * 60 && a.length < n; k++) { const x = (r() - 0.5) * 116, z = (r() - 0.5) * 116; if (x * x + z * z > 3400 || lush(x, z) < 0.4 || !clear(x, z, pad)) continue; const y = groundHeight(x, z); if (!test(x, y, z)) continue; if (gap && a.some(p => Math.hypot(p.x - x, p.z - z) < gap)) continue; a.push({ x, y, z }); } return a; };
  const view = (x, z) => !(x > -13 && x < 8 && z > -12 && z < 21) && !(Math.abs(x) < 7 && z > 20); // keep the mountain in sight from the landing
  const palms = [[-7.4, 27.5, 7.6], [-9.8, 24.4, 6], [-12.6, 28.4, 8.4], [18.6, 21, 8.8], [20.2, 26, 7.4], [17.6, 30.4, 6.2], [10.4, 32.6, 5.6], [-17.5, 25.5, 7.2], [-15, 20, 8.6], [21, 16.6, 8], [16.5, 14.6, 7], [6.6, 18.4, 6.4]].map(([x, z, h]) => ({ x, z, y: groundHeight(x, z), h }));
  for (const p of scatter(26, (x, y, z) => view(x, z) && y > 1.2 && y < 11 && slope(x, z) < 0.75 && lush(x, z) > 0.45, 0.5, 2.6)) palms.push({ ...p, h: 5 + r() * 4 });
  const B = 5; for (let k = 0; k < B; k++) { const list = palms.filter((_, i) => i % B === k); if (!list.length) continue; const H = 5.4 + k * 0.9; add(plant(() => F.palm({ height: H, lean: 0.12 + k * 0.07, seed: 11 + k }), list.map(p => ({ x: p.x, y: p.y - 0.12, z: p.z, ry: r() * 6.28, s: p.h / H })))); }
  for (const p of palms) out.colliders.push({ x: p.x, z: p.z, r: 0.24 });
  const green = (lo, hi) => (x, y, z) => y > lo && y < hi && slope(x, z) < 0.95 && lush(x, z) > 0.4;
  const ferns = scatter(210, (x, y, z) => open(x, z, 1.9) && green(1.5, 15)(x, y, z), -0.6, 0.6);
  // a planted skirt round the shack and the stones
  for (const [cx, cz, R, n] of [[18, 22.5, 2.6, 12], [16.6, 28.6, 1.8, 6], [-9, 26, 2.6, 9], [-10, 14, 2, 6], [9.8, 13.2, 1.8, 5], [22.6, 20, 2.6, 9]]) for (let i = 0; i < n; i++) { const a = r() * 6.28, d = R * Math.sqrt(r()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!onCol(x, z) && open(x, z, 1.7) && Math.hypot(x - SHACK.x, z - SHACK.z) > 4.6) ferns.push({ x, z, y: groundHeight(x, z) }); }
  for (let k = 0; k < 4; k++) add(plant(() => F.fern({ size: 0.75 + k * 0.18, seed: 3 + k }), ferns.filter((_, i) => i % 4 === k).map(p => ({ ...p, y: p.y - 0.03, ry: r() * 6.28, s: 0.7 + r() * 0.8 }))));
  const bushes = scatter(46, (x, y, z) => open(x, z, 3.4) && green(1.6, 13)(x, y, z), 0.2, 1.8); for (let k = 0; k < 3; k++) add(plant(() => F.bush({ size: 0.8 + k * 0.25, seed: 7 + k }), bushes.filter((_, i) => i % 3 === k).map(p => ({ ...p, y: p.y - 0.05, ry: r() * 6.28, s: 0.7 + r() * 0.7 }))));
  const trees = scatter(9, (x, y, z) => view(x, z) && y > 2 && y < 9 && slope(x, z) < 0.6 && lush(x, z) > 0.5 && z < 18, 1, 5); for (let k = 0; k < 2; k++) { const l = trees.filter((_, i) => i % 2 === k); if (l.length) add(plant(() => F.broadleaf({ height: 5 + k, seed: 21 + k }), l.map(p => ({ ...p, y: p.y - 0.1, ry: r() * 6.28, s: 0.8 + r() * 0.4 })))); } for (const p of trees) out.colliders.push({ x: p.x, z: p.z, r: 0.3 });
  const grass = scatter(2600, green(1.45, 14), -0.9).map(p => ({ ...p, s: 0.7 + r() * 0.7 })); if (grass.length) add(F.grass({ points: grass, height: 0.42, color: 0x6f8f3a, seed: 5 }));
  const fl = scatter(90, green(1.6, 7), -0.5); if (fl.length) add(F.flowers({ points: fl, seed: 9, color: 0xe0532c }));

  // boulders ashore, in the shallows and round the piles
  const rocks = [];
  for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = shoreR(a) - 5 + Math.pow(r(), 0.8) * 24, x = Math.sin(a) * d, z = Math.cos(a) * d; if (Math.abs(x) < 3.2 && z > 0 || (x > 2 && x < 9 && z > 45) || Math.hypot(x + 1, z - 76) < 9 || onCol(x, z) || Math.hypot(x - SHACK.x, z - SHACK.z) < 7) continue; const front = Math.abs(a) < 0.5 || a > 5.8; const s = 0.25 + Math.pow(r(), 3) * (front ? 0.9 : 1.9); rocks.push({ x, z, y: groundHeight(x, z) - s * 0.12, s, ry: r() * 6.28, rx: (r() - 0.5) * 0.5 }); }
  for (let i = 0; i < 40; i++) { const f = flows[i % 3], q = f.samples[Math.floor(r() * f.samples.length)], s = r() < 0.5 ? -1 : 1, d = q.w + 0.8 + r() * 2.4, x = q.x - q.tz * s * d, z = q.z + q.tx * s * d, k = 0.2 + r() * r() * 0.9; if (groundHeight(x, z) > -1) rocks.push({ x, z, y: groundHeight(x, z) - k * 0.15, s: k, ry: r() * 6.28 }); }
  for (let k = 0; k < 4; k++) add(plant(() => F.rock({ size: 1, seed: 31 + k, kind: 'basalt' }), rocks.filter((p, i) => p.s > 0.6 && i % 4 === k)));
  const rub = shardSet(); for (let k = 0; k < 4; k++) add(rubble(rub[k], ctx.surfaces.get('basalt', { triplanar: true }), rocks.filter((p, i) => p.s <= 0.6 && i % 4 === k), r));
  for (const p of rocks) if (p.s > 0.45 && p.y > -1) out.colliders.push({ x: p.x, z: p.z, r: p.s * 0.85, top: p.y + p.s });

  // what the sea and the palms leave behind: driftwood, pumice along the swash line, coconuts, a net float, a boat hauled up
  const drift = new Batch(ctx, undefined, 12), lay = (x, z, len, rad, ry, col, tilt = 0) => { const g = (groundHeight(x + Math.sin(ry) * len * 0.35, z + Math.cos(ry) * len * 0.35) + groundHeight(x - Math.sin(ry) * len * 0.35, z - Math.cos(ry) * len * 0.35)) / 2, b = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2 + tilt, ry, 0, 'YXZ')).setPosition(x, g + rad * 0.55, z); const log = pole(len, rad, rad * 0.55, { sides: 9, seg: 12, crook: rad * 0.9 }).translate(0, -len / 2, 0), P = log.attributes.position; // sea-worn: both ends rubbed to a blunt splintered point
    for (let i = 0; i < P.count; i++) { const e = 0.5 - Math.abs(P.getY(i) / len), k = Math.pow(clamp(e / 0.14), 0.55) * 0.9 + 0.1, a = Math.atan2(P.getZ(i), P.getX(i)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); if (e < 0.02) P.setY(i, P.getY(i) * (1 + (noise2(a * 2 + x, z) - 0.5) * 0.16)); } log.computeVertexNormals();
    drift.add(log, 'old_wood', { m: b, color: col }); return b; };
  for (const [x, z, len, rad, ry, lims] of [[10.6, 39.2, 3.1, 0.1, 1.2, 3], [16.4, 36.6, 2.1, 0.09, 0.5, 1], [-13.6, 37.4, 3.8, 0.115, 1.9, 4], [-23.4, 31.4, 2.4, 0.1, 0.9, 2], [21.6, 37.6, 1.5, 0.06, 2.3, 0], [-7.4, 38.8, 1.3, 0.05, 1.1, 0]]) {
    const b = lay(x, z, len, rad, ry, 0xd9cdbd); for (let i = 0; i < lims; i++) { const l = 0.35 + r() * 0.7; drift.add(pole(l, rad * 0.42, rad * 0.12, { sides: 6, seg: 4, crook: 0.05 }), 'old_wood', { m: b.clone().multiply(matrix({ p: [0, (r() - 0.3) * len * 0.55, 0], r: [0, r() * 6.28, 0.7 + r() * 0.5] })), color: 0xd2c4b2 }); }
    if (rad >= 0.1) for (let i = -1; i < 2; i++) out.colliders.push({ x: x + Math.sin(ry) * i * len * 0.33, z: z + Math.cos(ry) * i * len * 0.33, r: rad + 0.05, top: groundHeight(x, z) + rad * 1.6 });
  }
  const nut = new THREE.SphereGeometry(0.12, 12, 9).scale(1, 0.86, 0.92);
  for (const p of palms.slice(0, 12)) for (let i = 0; i < 2; i++) { const a = r() * 6.28, d = 0.6 + r() * 1.5, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.hypot(x - SHACK.x, z - SHACK.z) > 5.4) drift.add(nut, 'palm_bark', { p: [x, groundHeight(x, z) + 0.07, z], r: [r() * 3, r() * 6, 0], color: r() < 0.4 ? 0x8f9a58 : 0x6d5442, vary: 0.3 }); }
  add(drift.build());
  const pumice = []; for (let k = 0; k < 900 && pumice.length < 260; k++) { const a = (r() - 0.5) * 2.5, d = shoreR(a) - 1.4 - Math.pow(r(), 2) * 3.2 + (r() - 0.5) * 0.6, x = Math.sin(a) * d, z = Math.cos(a) * d; if (Math.abs(x) < 2.2 || heightAt(x, z) > groundHeight(x, z) + 0.05 || noise2(x * 0.5, z * 0.5) < 0.42) continue; const s = 0.018 + Math.pow(r(), 3) * 0.075; pumice.push({ x, y: groundHeight(x, z) - s * 0.05, z, s, ry: r() * 6.28 }); }
  const pum = rubble(shard(433, 16, [1, 0.7, 0.85], 1), ctx.surfaces.get('rock', { triplanar: true, tint: 0xd8cec0 }), pumice, r); pum.castShadow = false; add(pum);
  try { const b = createBoat(ctx, 'rowboat', { noMask: true }), x = 7.6, z = 36.4, yaw = 2.5; const f = groundHeight(x + Math.sin(yaw) * 1.4, z + Math.cos(yaw) * 1.4), a = groundHeight(x - Math.sin(yaw) * 1.4, z - Math.cos(yaw) * 1.4); b.object.position.set(x, (f + a) / 2 + 0.2, z); b.object.rotation.set(-Math.atan2(f - a, 2.8), yaw, 0.2, 'YXZ'); add(b.object); for (let i = -1; i < 2; i++) out.colliders.push({ x: x + Math.sin(yaw) * i * 1.1, z: z + Math.cos(yaw) * i * 1.1, r: 0.6 }); } catch (e) { console.warn('ember rowboat', e); }

  // lava is not for walking on
  for (const f of flows) for (let i = 0; i < f.samples.length; i += 2) { const p = f.samples[i]; if (p.y > -1) out.colliders.push({ x: p.x, z: p.z, r: p.w + 0.5 }); }
  for (let i = 0; i < 12; i++) out.colliders.push({ x: CONE.x + Math.sin(i / 12 * 6.283) * 4.4, z: CONE.z + Math.cos(i / 12 * 6.283) * 4.4, r: 1.3 });

  const boatPos = new THREE.Vector3(PIER.head.x + PIER.head.w / 2 - 0.9, PIER.y, 76.2);
  return {
    group, heightAt, decks: out.decks, colliders: out.colliders,
    spawn: { x: info.spawn.x, z: info.spawn.z, yaw: Math.PI }, vendor: out.vendor, mooring: out.mooring,
    interactables: [
      { id: 'vendor', pos: out.counter, radius: 3.2, label: `Talk to ${info.vendorName}`, action: () => ctx.events.emit('vendor:open') },
      { id: 'boat', pos: boatPos, radius: 3, label: 'Boat passage', action: () => ctx.events.emit('passage:open') },
    ],
    update(dt, t) { lava.time.value = t; for (const f of tick) f(dt, t); if (ctx.sky?.sunColor) smoke.material.uniforms.sunCol.value.copy(ctx.sky.sunColor).multiplyScalar(1.5); },
    dispose() { smoke.material.uniforms.map.value.dispose(); }, // a uniform's texture: disposeTree does not see it
  };
}
