// Plants and rocks for every island (docs/CONTRACT.md). Builders return an Object3D standing on y = 0; the meshes are
// cached per size/seed bucket. When a location has loaded, all single plants are gathered into batches (one draw call
// per material) that swap to a cheaper model far away. Owner: flora.
//   floraTex.js painted textures · floraMat.js materials and wind · floraGeo.js mesh tools · floraTrees.js, floraRock.js shapes
// Every returned object has userData.collider = radius in metres for the island's `colliders`.
// Pass detail: 'far' to any single plant or rock to get the cheap model at once (backdrops nobody walks to).
// Put `userData.noBatch = true` on an object (or a parent) that will move.
import * as THREE from 'three';
import { rng, clamp, lerp, TAU } from '../core/util.js';
import { Geo, V, C, shade, mixc, tube } from './floraGeo.js';
import * as trees from './floraTrees.js';
import * as rocks from './floraRock.js';
import { leaves, wood, rock as rockMaterial, wind } from './floraMat.js';

const SEEDS = 5;
const bucket = (x, step, min) => Math.max(min, Math.round(x / step) * step);
const seedOf = s => { const n = Math.floor(Math.abs(+s || 0)); return n; };
const WIND = { castaway: 1, mangrove: 0.45, frostfang: 0.6, lantern: 0.55, ember: 1.15, open: 1 };

export function createFlora(ctx) {
  const cache = new Map(); // key -> { parts: [{ hi, lo(), material }] }
  const model = (key, make, mats) => {
    if (!cache.has(key)) {
      const hi = make(false), out = []; let low = null;
      const lowPart = k => { low ||= make(true); const g = low[k] || low; return g.build ? (low[k] = g.build()) : g; };
      if (hi.isBufferGeometry) out.push({ hi, lo: () => low ||= make(true), material: mats.rock });
      else for (const k of ['wood', 'leaf']) if (hi[k]?.count) out.push({ hi: hi[k].build(), lo: () => lowPart(k), material: mats[k] });
      cache.set(key, out);
    }
    return cache.get(key);
  };
  function object(parts, name, { scale = 1, sy = scale, collider = 0, far = 40, detail } = {}) {
    if (detail === 'far') parts = parts.map(p => p.cheap ||= { hi: p.lo(), lo: p.lo, material: p.material });
    const g = new THREE.Group(); g.name = name; g.userData.collider = collider;
    for (const p of parts) {
      const m = new THREE.Mesh(p.hi, p.material); m.castShadow = m.receiveShadow = true;
      if (p.material.userData.depth) m.customDepthMaterial = p.material.userData.depth;
      m.scale.set(scale, sy, scale); m.userData.flora = p; m.userData.far = far; g.add(m);
    }
    return g;
  }
  const tree = (kind, build, mats, step = 1, min = 2) => ({ height, seed = 1, detail } = {}) => {
    const h = height ?? 5, H = bucket(h, step, min), s = seedOf(seed), k = h / H;
    return object(model(`${kind}|${H}|${s % SEEDS}`, lo => build({ height: H, seed: s % SEEDS + 1 }, lo), mats()), kind, { scale: k, collider: 0.03 * h + 0.06, far: 13 + h * 1.4, detail });
  };

  /* ---------- scattered plants: one instanced mesh per call ---------- */
  const O = new THREE.Object3D(), col = new THREE.Color();
  function scatter(geo, material, points, seed, { tilt = 0.15, size = [0.75, 1.3], tint = null, shadow = false, name = 'scatter', lo = null, far = 14 } = {}) {
    const m = new THREE.InstancedMesh(geo, material, points.length), r = rng(seedOf(seed) * 77 + 5);
    points.forEach((p, i) => {
      const s = (p.s ?? 1) * lerp(size[0], size[1], r());
      O.position.set(p.x, p.y ?? 0, p.z); O.rotation.set((r() - 0.5) * tilt * 2, r() * TAU, (r() - 0.5) * tilt * 2, 'YXZ'); O.scale.set(s, s * (0.85 + r() * 0.3), s); O.updateMatrix(); m.setMatrixAt(i, O.matrix);
      if (tint) m.setColorAt(i, col.copy(tint(r)));
    });
    m.name = name; m.castShadow = shadow; m.receiveShadow = true; m.customDepthMaterial = material.userData.depth;
    if (points.length) m.computeBoundingSphere();
    if (name !== 'reeds') m.layers.set(ctx.LAYER_NOREFLECT ?? 0); // too small to miss in the water, and it halves their cost
    if (lo && points.length) { // a child mesh takes over the plants that are far away (see detail())
      const f = new THREE.InstancedMesh(lo, material, points.length); f.name = name + '-far'; f.count = 0; f.layers.mask = m.layers.mask; f.castShadow = shadow; f.receiveShadow = true; f.customDepthMaterial = m.customDepthMaterial;
      f.boundingSphere = m.boundingSphere; if (tint) f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(points.length * 3), 3);
      m.userData.scatter = { f, far, M: m.instanceMatrix.array.slice(), C: tint && m.instanceColor.array.slice(), low: new Uint8Array(points.length) }; m.add(f);
    }
    return m;
  }
  // a curved, tapering blade; n segments
  const bladeInto = (G, { x, z, a, h, w, lean, curl, n = 3, base, tip, sway, ph, up = 0.65 }) => {
    const f = V(Math.cos(a), 0, Math.sin(a)), s = V(-f.z, 0, f.x), p = V(x, -0.03, z), first = G.count; let e = Math.PI / 2 - lean;
    for (let i = 0; i <= n; i++) {
      const t = i / n, d = V(f.x * Math.cos(e), Math.sin(e), f.z * Math.cos(e)), nn = V().crossVectors(s, d); if (nn.y < 0) nn.negate(); nn.lerp(V(0, 1, 0), up).normalize();
      const c = shade(mixc(base, tip, t), lerp(0.26, 0.98, Math.min(1, t * 1.3))), ww = [sway * t * t, 0.012 * h * t * t * 3, ph + t, 0], half = w / 2 * Math.pow(1 - t, 0.6);
      if (i < n) { G.v(p.clone().addScaledVector(s, -half), nn, 0.1, t, c, ww); G.v(p.clone().addScaledVector(s, half), nn, 0.9, t, c, ww); } else G.v(p, nn, 0.5, 1, c, ww);
      p.addScaledVector(d, h / n); e -= curl / n;
    }
    for (let i = 0; i < n - 1; i++) { const q = first + i * 2; G.quad(q, q + 1, q + 3, q + 2); }
    const q = first + (n - 1) * 2; G.tri(q, q + 1, q + 2);
  };
  const geos = new Map(), once = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };

  const grassGeo = (H, dense, lo) => once(`grass|${H}|${dense}|${lo}`, () => {
    const G = new Geo(), r = rng(41), white = [1, 1, 1], straw = [1.25, 1.12, 0.72];
    for (let i = 0; i < dense; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.13, dry = r() < 0.14; bladeInto(G, { x: Math.cos(a) * d, z: Math.sin(a) * d, a: a + (r() - 0.5) * 1.6, h: H * (0.55 + r() * 0.65), w: (0.008 + H * 0.012) * (lo ? 2.1 : 1), n: lo ? 2 : 3, lean: 0.08 + r() * 0.42, curl: 0.35 + r() * 1.0, base: shade(dry ? straw : white, 0.8 + r() * 0.25), tip: shade(dry ? straw : [1.12, 1.06, 0.8], 0.9 + r() * 0.35), sway: 0.09 * H, ph: r() * 6 }); }
    return G.build();
  });
  const reedGeo = (v, lo) => once('reed' + v + !!lo, () => {
    const G = new Geo(), r = rng(61 + v), g0 = C('#5c6a34'), g1 = C('#9aa055'), dry = C('#b39a62'), head = C('#4a2e1c');
    for (let i = 0; i < (lo ? 9 : 17); i++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.2, dead = r() < 0.22; bladeInto(G, { x: Math.cos(a) * d, z: Math.sin(a) * d, a: a + (r() - 0.5), h: 1.1 + r() * 0.95, w: (0.017 + r() * 0.012) * (lo ? 1.8 : 1), lean: 0.03 + r() * 0.2, curl: 0.15 + r() * (dead ? 1.9 : 0.75), n: lo ? 2 : 5, base: dead ? shade(dry, 0.7) : g0, tip: dead ? dry : mixc(g1, dry, r() * 0.5), sway: 0.16, ph: r() * 6, up: 0.35 }); }
    for (let i = 0; i < 3 + v; i++) {
      const a = r() * TAU, d = r() * 0.14, h = 1.45 + r() * 0.5, lx = (r() - 0.5) * 0.25, lz = (r() - 0.5) * 0.25, at = y => V(Math.cos(a) * d + lx * (y / h) ** 2, y, Math.sin(a) * d + lz * (y / h) ** 2), win = (t, p) => [0.16 * (Math.max(0, p.y) / 1.6) ** 2, 0.004, i, 1];
      tube(G, (lo ? [-0.05, h + 0.12] : [-0.05, h * 0.5, h + 0.12]).map(y => ({ p: at(y), r: y > h ? 0.002 : 0.005 })), { sides: lo ? 3 : 4, col: () => shade(g1, 0.6), win });
      tube(G, [0, 0.03, 0.12, 0.19, 0.22].map((y, k) => ({ p: at(h - 0.2 + y), r: [0.004, 0.0135, 0.0145, 0.0135, 0.003][k] })), { sides: lo ? 3 : 7, col: (t, q) => shade(head, 0.9 + 0.3 * Math.sin(q * 7 + t * 20)), win });
    }
    return G.build();
  });
  const flowerGeo = (hex, v, lo) => once(`flower|${hex}|${v}|${!!lo}`, () => {
    const G = new Geo(), r = rng(83 + v), petal = C(hex), green = C('#5d7a35'), eye = C('#d9a62c'), up = V(0, 1, 0);
    for (let i = 0; i < (lo ? 4 : 7); i++) { const a = r() * TAU; bladeInto(G, { n: lo ? 2 : 3, x: Math.cos(a) * 0.03, z: Math.sin(a) * 0.03, a, h: 0.12 + r() * 0.12, w: 0.024 + r() * 0.014, lean: 0.4 + r() * 0.5, curl: 0.8, base: shade(green, 0.8), tip: green, sway: 0.01, ph: r() * 6 }); }
    for (let i = 0; i < 4 + v; i++) {
      const a = i * 2.4 + r(), h = 0.16 + r() * 0.2, d = 0.03 + r() * 0.1, o = V(Math.cos(a) * d, h, Math.sin(a) * d), win = [0.02, 0.006, i, 0];
      tube(G, [{ p: V(Math.cos(a) * 0.015, -0.03, Math.sin(a) * 0.015), r: 0.003 }, { p: V(o.x * 0.7, h * 0.6, o.z * 0.7), r: 0.0025 }, { p: o, r: 0.002 }], { sides: 3, col: t => shade(green, 0.6 + t * 0.4), win: t => [0.02 * t, 0.006 * t, i, 1] });
      const q = new THREE.Quaternion().setFromUnitVectors(up, V((r() - 0.5) * 1.1, 1, (r() - 0.5) * 1.1).normalize()), P = 5 + (v + i) % 3, S = 0.026 + r() * 0.014, tone = shade(mixc(petal, [1, 1, 1], r() * 0.22), 0.85 + r() * 0.25);
      for (let k = 0; k < P; k++) {
        const b = k / P * TAU, c = Math.cos(b), s = Math.sin(b), W = S * 3.0 / P, first = G.count;
        for (const [t, w, y] of lo ? [[0.1, 0.3, 0], [0.9, 1, 0.2]] : [[0.1, 0.3, 0], [0.6, 1, 0.24], [1, 0.45, 0.16]]) for (const e of [-1, 1]) { const p = V((c * t - s * e * w * W / S * 0.75) * S, (y + (t > 0.5 ? 0 : 0.05)) * S, (s * t + c * e * w * W / S * 0.75) * S).applyQuaternion(q).add(o), n = V(-c * 0.35 * t, 1, -s * 0.35 * t).normalize().applyQuaternion(q); G.v(p, n, 0.5 + e * 0.35, t, shade(tone, 0.6 + 0.45 * t), win); }
        G.quad(first, first + 1, first + 3, first + 2); if (!lo) G.quad(first + 2, first + 3, first + 5, first + 4);
      }
      if (!lo) tube(G, [[0, 0.24], [0.12, 0.28], [0.24, 0.02]].map(([y, w]) => ({ p: V(0, y * S, 0).applyQuaternion(q).add(o), r: w * S })), { sides: 6, col: () => eye, win: () => [0.02, 0.006, i, 1] });
    }
    return G.build();
  });

  /* ---------- batching and level of detail ---------- */
  let batches = [], fields = [], clock = 0;
  const eye = new THREE.Vector3(), at = new THREE.Vector3(), M = new THREE.Matrix4(), clear = () => { for (const b of batches) { b.mesh.removeFromParent(); b.mesh.dispose(); } batches = []; };
  function batch(root) {
    clear(); fields = []; if (!root) return;
    root.updateMatrixWorld(true); root.traverse(o => { if (o.userData.scatter) fields.push(o); });
    const found = new Map(), walk = (o, vis) => { if (o.userData.noBatch || !o.visible) return; if (o.userData.flora && o.isMesh && o.parent) { const k = o.material.uuid + o.castShadow; (found.get(k) || found.set(k, []).get(k)).push(o); } for (const c of o.children) walk(c); };
    walk(root);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    for (const list of found.values()) {
      if (list.length < 2) continue;
      const parts = new Set(list.map(o => o.userData.flora)); let v = 0, n = 0;
      for (const p of parts) for (const g of [p.hi, p.lo()]) { v += g.attributes.position.count; n += g.index.count; }
      const mesh = new THREE.BatchedMesh(list.length, v, n, list[0].material), ids = new Map(), items = [];
      for (const p of parts) ids.set(p, [mesh.addGeometry(p.hi), mesh.addGeometry(p.lo())]);
      const r = rng(list.length);
      for (const o of list) {
        const [hi, lo] = ids.get(o.userData.flora), id = mesh.addInstance(hi); M.multiplyMatrices(inv, o.matrixWorld); mesh.setMatrixAt(id, M);
        const k = 0.88 + r() * 0.2; mesh.setColorAt(id, col.setRGB(k * (0.96 + r() * 0.08), k, k * (0.94 + r() * 0.1)));
        items.push({ id, hi, lo, far: o.userData.far, x: o.matrixWorld.elements[12], y: o.matrixWorld.elements[13], z: o.matrixWorld.elements[14], low: false });
        o.removeFromParent();
      }
      mesh.name = 'flora-batch'; mesh.castShadow = list[0].castShadow; mesh.receiveShadow = true; mesh.customDepthMaterial = list[0].material.userData.depth;
      mesh.computeBoundingSphere(); mesh.computeBoundingBox();
      // shadows and water reflections are drawn with the far models: nobody can tell, and it saves most of the triangles
      const draw = mesh.onBeforeRender, all = low => { for (const i of items) if (!i.low) mesh.setGeometryIdAt(i.id, low ? i.lo : i.hi); };
      mesh.onBeforeRender = (r, s, cam, ...a) => { const far = cam !== ctx.camera; if (far) all(true); draw.call(mesh, r, s, cam, ...a); if (far) all(false); };
      mesh.onBeforeShadow = (r, o, cam, light, g, m) => { all(true); draw.call(mesh, r, null, light, g, m); all(false); };
      root.add(mesh); batches.push({ mesh, items });
    }
    clock = 0;
  }
  function split(m) {
    const { f, far, M, C, low } = m.userData.scatter, n = low.length; at.copy(eye); m.worldToLocal(at); let same = m.count + f.count === n && f.userData.set, a = 0, b = 0;
    for (let i = 0; i < n; i++) { const d = Math.hypot(M[i * 16 + 12] - at.x, M[i * 16 + 14] - at.z), q = d > far + (low[i] ? -1 : 1) ? 1 : 0; if (q !== low[i]) { low[i] = q; same = false; } }
    if (same) return;
    for (let i = 0; i < n; i++) { const t = low[i] ? f : m, k = low[i] ? b++ : a++; t.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), k * 16); if (C) t.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), k * 3); }
    m.count = a; f.count = b; f.userData.set = true; for (const t of [m, f]) { t.instanceMatrix.needsUpdate = true; if (C) t.instanceColor.needsUpdate = true; }
  }
  function detail() {
    ctx.camera.getWorldPosition(eye);
    for (const m of fields) split(m);
    for (const b of batches) for (const i of b.items) { const d = Math.hypot(i.x - eye.x, i.y - eye.y, i.z - eye.z), low = d > i.far * (i.low ? 0.92 : 1); if (low !== i.low) { i.low = low; b.mesh.setGeometryIdAt(i.id, low ? i.lo : i.hi); } }
  }
  ctx.events?.on('location', ({ id }) => {
    wind.uWind.value.z = WIND[id] ?? 1;
    // the frame loop has no flora step of its own: ride along with the location's update
    const loc = ctx.world?.current;
    if (loc && !loc.floraTick) { const own = loc.update; loc.floraTick = true; loc.update = (dt, t) => { api.update(dt, t); own?.call(loc, dt, t); }; }
    try { batch(loc?.group); } catch (e) { console.error('[flora] batching', e); }
  });

  const rockBuild = ({ size = 1, seed = 1, kind = 'granite', detail } = {}) => {
    if (!['granite', 'basalt', 'limestone', 'mossy'].includes(kind)) kind = 'granite';
    const steps = [0.12, 0.25, 0.5, 1, 2, 4], S = steps.reduce((a, b) => Math.abs(Math.log(b / size)) < Math.abs(Math.log(a / size)) ? b : a), s = seedOf(seed) % 8;
    return object(model(`rock|${kind}|${S}|${s}`, lo => rocks.rock({ size: S, seed: s, kind }, lo), { rock: rockMaterial(kind) }), 'rock', { scale: size / S, collider: size * 0.95, far: 9 + size * 8, detail });
  };
  const small = (kind, build, mats, base, far) => ({ size = base, seed = 1, detail } = {}) => {
    const s = seedOf(seed) % SEEDS, S = size > base * 2.9 ? base * 3.8 : size > base * 1.5 ? base * 2.1 : base;
    return object(model(`${kind}|${S}|${s}`, lo => build({ size: S, seed: s + 1 }, lo), mats()), kind, { scale: size / S, collider: size * 0.4, far: far * Math.max(1, size), detail });
  };
  const flat = (c, fallback) => new THREE.Color(c ?? fallback);

  const api = {
    // lean 0..1: how far the crown stands out toward +X (turn the object to aim it)
    palm({ height = 6, lean = 0.25, seed = 1, detail } = {}) {
      const H = bucket(height, 1, 2), L = bucket(clamp(lean, -1.2, 1.2), 0.2, -1.2), s = seedOf(seed) % SEEDS;
      return object(model(`palm|${H}|${L.toFixed(1)}|${s}`, lo => trees.palm({ height: H, lean: L, seed: s + 1 }, lo), { wood: wood('palm'), leaf: leaves.palm() }), 'palm', { scale: height / H, collider: 0.1 + height * 0.012, far: 13 + height * 1.2, detail });
    },
    pine({ height = 7, seed = 1, snow = false, detail } = {}) {
      const on = !!snow;
      return tree(on ? 'pineSnow' : 'pine', (o, lo) => trees.pine({ ...o, snow: on }, lo), () => ({ wood: wood('pine'), leaf: on ? leaves.pineSnow() : leaves.pine() }), 2, 2)({ height, seed, detail });
    },
    mangrove: tree('mangrove', trees.mangrove, () => ({ wood: wood('mangrove'), leaf: leaves.mangrove() })),
    broadleaf: tree('broadleaf', trees.broadleaf, () => ({ wood: wood('broadleaf'), leaf: leaves.broadleaf() })),
    blossom: tree('blossom', trees.blossom, () => ({ wood: wood('blossom'), leaf: leaves.blossom() })),
    deadTree: tree('deadTree', trees.deadTree, () => ({ wood: wood('dead') })),
    bush: small('bush', trees.bush, () => ({ wood: wood('broadleaf'), leaf: leaves.bush() }), 0.8, 14),
    fern: small('fern', trees.fern, () => ({ leaf: leaves.fern() }), 0.6, 9),
    rock: rockBuild,
    // extra: a cluster of basalt columns, `size` = radius
    basaltColumns({ size = 1.5, height = 2, seed = 1, detail } = {}) {
      const s = seedOf(seed) % 6;
      return object(model(`columns|${size.toFixed(1)}|${height.toFixed(1)}|${s}`, lo => rocks.columns({ size, height, seed: s }, lo), { rock: rockMaterial('basalt') }), 'basaltColumns', { collider: size, far: 26, detail });
    },
    grass({ points = [], height = 0.4, color = 0x76a843, seed = 1 } = {}) {
      const base = flat(color), hsl = base.getHSL({}), H = bucket(height, 0.1, 0.1);
      return scatter(grassGeo(H, points.length > 1500 ? 9 : 13), leaves.blade(), points, seed, { name: 'grass', lo: grassGeo(H, 5, true), size: [0.7 * height / H, 1.25 * height / H], tint: r => col.setHSL(hsl.h + (r() - 0.6) * 0.035, clamp(hsl.s * (0.8 + r() * 0.3)), clamp(hsl.l * (0.85 + r() * 0.4))) });
    },
    reeds({ points = [], seed = 1 } = {}) { return scatter(reedGeo(seedOf(seed) % 3), leaves.blade(), points, seed, { name: 'reeds', lo: reedGeo(seedOf(seed) % 3, true), far: 18, tilt: 0.08, size: [0.75, 1.2], shadow: true, tint: r => { const k = 0.8 + r() * 0.4; return col.setRGB(k * (0.95 + r() * 0.15), k, k * 0.95); } }); },
    flowers({ points = [], seed = 1, color = 0xf4d35e } = {}) { return scatter(flowerGeo('#' + flat(color).getHexString(), seedOf(seed) % 3), leaves.petal(), points, seed, { name: 'flowers', lo: flowerGeo('#' + flat(color).getHexString(), seedOf(seed) % 3, true), far: 9, size: [0.8, 1.35] }); },
    batch, // called by itself on 'location'
    get stats() { return batches.map(b => [b.items.length, b.items.filter(i => i.low).length]); },
    update(dt, t) {
      wind.uWind.value.w = t;
      if ((clock -= dt) <= 0) { clock = 0.25; detail(); }
    },
  };
  return api;
}
