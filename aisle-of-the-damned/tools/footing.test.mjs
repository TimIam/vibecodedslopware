// Nobody walks on the water or in the boards of a dock (js/footing.js).   node --test tools/footing.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import fs from 'node:fs';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : s.startsWith('three/addons/') ? { url: three.replace('build/three.module.js', 'examples/jsm/' + s.slice(13)), shortCircuit: true } : next(s, c)) });
const { footAt, lieAt, DOCK, WATER_Y } = await import('../js/footing.js'), G3 = await import('../js/scenery-ground.js'), { buildZone } = await import('../js/zone.js'), { fieldSurface } = await import('../js/game.js'), { THEMES } = await import('../js/scenery-themes.js'), { hashStr } = await import('../js/rng.js');
const plainOf = z => G3.makeHeight({ half: z.half, seed: hashStr(z.id) % 100000, roads: z.roads, ponds: z.ponds, bays: z.bays, water: z.water && { rivers: z.water.rivers, lakes: z.water.lakes }, coasts: z.coasts, border: THEMES[z.theme].border }).plain;

test('the water is where the ground says', () => assert.equal(WATER_Y, G3.WATER_Y));
test('at the coast and in the shallows of a pond he stands on the bed, on dry land at 0', () => {
  const z = buildZone('furrowfield'), plain = plainOf(z), free = fieldSurface(z); let wet = 0, dry = 0;
  for (let t = -600; t < 600; t += 7) { const q = z.half - 1.5; if (free(t, q)) { const y = footAt(z, plain, t, q); if (plain(t, q) < -0.35) { wet++; assert.ok(y < WATER_Y + 0.08, `on the water at ${t},${q}: ${y}`); } } }
  for (const p of z.ponds) for (let a = 0; a < 6.28; a += 0.1) for (let d = p.r * 0.8; d < p.r * 1.3; d += 0.3) { const x = p.x + Math.cos(a) * d, y = p.z + Math.sin(a) * d; if (!free(x, y) || plain(x, y) > -0.4) continue; wet++; assert.ok(Math.abs(footAt(z, plain, x, y) - plain(x, y)) < 0.15); }
  for (const c of z.camps) for (const m of c.members.slice(0, 2)) if (plain(m.x, m.z) > -0.01) { dry++; assert.equal(footAt(z, plain, m.x, m.z), 0); }
  assert.ok(wet > 60 && dry > 200, `${wet} wet, ${dry} dry`);
});
test('on a bridge he stands on the deck, beneath it in the water; what is dropped in deep water floats', () => {
  const z = buildZone('furrowfield'), plain = plainOf(z); for (const b of z.water.bridges) { assert.equal(footAt(z, plain, b.x, b.z), 0); assert.ok(footAt(z, plain, b.x, b.z, true) < -1); }
  const [x, y] = z.water.rivers[0].pts.find(p => !z.water.bridges.some(b => Math.hypot(b.x - p[0], b.z - p[1]) < 20)); assert.ok(plain(x, y) < -1); assert.ok(Math.abs(lieAt(z, plain, x, y) - WATER_Y) < 0.1);
});
test('on a ferry\'s dock he stands on its boards, and the step up is no wall', () => {
  let n = 0; for (const id of ['middling_wood', 'tidewick_reef', 'moonpetal_isle', 'dewdrop_isle']) { const z = buildZone(id), plain = plainOf(z); for (const e of z.exits) if (e.kind === 'ferry') { n++; const at = d => footAt(z, plain, e.x + e.out[0] * d, e.z + e.out[1] * d); for (let d = 1.4; d < 7; d += 0.2) assert.ok(Math.abs(at(d) - DOCK.top) < 1e-6, `${id} ${d}`); assert.ok(at(0.4) < 0.01); } } assert.ok(n > 6);
});
test('the boards are where the model has them', () => {
  const b = fs.readFileSync(new URL('../assets/blockout/bld_ferry_dock.glb', import.meta.url)), l = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + l)), bin = b.subarray(28 + l), ys = new Map();
  for (const m of g.meshes) for (const p of m.primitives) { const a = g.accessors[p.attributes.POSITION], v = g.bufferViews[a.bufferView], o = (v.byteOffset || 0) + (a.byteOffset || 0), s = v.byteStride || 12; for (let i = 0; i < a.count; i++) { const [x, y, z] = [0, 4, 8].map(k => bin.readFloatLE(o + i * s + k)); if (y > 0.65 && y < 0.72 && x > DOCK.side[0] - 0.2 && x < DOCK.side[1] + 0.2 && Math.abs(z) < 3.05) { const k = Math.round(z * 2); ys.set(k, Math.max(ys.get(k) || 0, y)); } } }
  assert.ok(ys.size > 8); for (const y of ys.values()) assert.ok(Math.abs(y - 0.4 - DOCK.top) < 0.04, y);
});
test('a house on a hill is built at its height and not lifted by it again', async () => {
  const THREE = await import('three'), { createLandView } = await import('../js/land-view.js'), z = buildZone('scarecrow_ridge'), l = z.landmarks.find(q => z.land.at(q.x, q.z) > 1), up = z.land.at(l.x, l.z), scene = new THREE.Scene(), zone = new THREE.Group(); scene.add(zone);
  const put = (y, grounded) => { const o = new THREE.Group(); o.position.set(l.x, y, l.z); o.userData.grounded = grounded; zone.add(o); return o; }, built = put(up, true), placed = put(0, undefined), V = createLandView({ scene, G: { mode: 'field', zone: z }, roots: () => [zone] });
  V.up({ x: l.x, z: l.z }); assert.equal(built.position.y, up); assert.equal(placed.position.y, up); V.down(); assert.equal(placed.position.y, 0);
  // whatever js/scenery.js puts at the height of the land says so
  const src = fs.readFileSync(new URL('../js/scenery.js', import.meta.url), 'utf8'), at = src.split('\n').filter(s => /\bput\(landmarkModel\(l,/.test(s)); assert.equal(at.length, 1); assert.match(at[0], /, up\)\.userData\.grounded = true/);
});
test('a lead reaches the hand and the cow on a hill as well', async () => {      // (its points are in the world's metres: nothing lifts it but itself)
  const THREE = await import('three'), { createLandView } = await import('../js/land-view.js'), { riseOf } = await import('../js/footing.js'), z = buildZone('furrowfield'), m = z.land.mesas.find(q => z.land.at(q.x, q.z) > 5), scene = new THREE.Scene(), V = createLandView({ scene, G: { mode: 'field', zone: z }, roots: () => [] });
  for (const over of [0, 1.5]) { const o = new THREE.Group(); o.position.set(m.x, 0.2, m.z); o.userData.over = over; scene.add(o); const rise = riseOf(z.land.at, o); assert.ok(rise > 5); V.up({ x: m.x, z: m.z }); assert.ok(Math.abs(o.position.y - 0.2 - rise) < 1e-9); V.down(); }
  assert.match(fs.readFileSync(new URL('../js/livestock-view.js', import.meta.url), 'utf8'), /hand\.y \+= high; nose\.y \+= low;/);
});
test('the ground over a cliff has no pit in it, however coarse its mesh', async () => {
  const { WIDE } = await import('../js/scenery-cliffs.js'), src = fs.readFileSync(new URL('../js/gfx.js', import.meta.url), 'utf8'), all = [...src.matchAll(/cells: (\d+)/g)].map(m => +m[1]); assert.ok(all.length >= 3);
  for (const cells of all) { const step = 128 / G3.tileRes({ cells }, 0).cells, lip = Math.min(2.7, step * 1.42 + 1); assert.ok(WIDE >= lip + step * Math.SQRT2 - 0.01, `${cells}: the step reaches ${(lip + step * Math.SQRT2).toFixed(2)} m back`); }
});
