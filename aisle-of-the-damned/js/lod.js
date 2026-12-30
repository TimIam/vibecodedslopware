// Scenery far away is drawn with simpler shapes (docs/LOD.md). A wood is many instanced meshes, one for each kind of thing
// in each stretch of country. While all of a stretch is near it is drawn just as it was built. As soon as some of it is
// small on the screen the stretch steps aside, and everything of its kind that is in the picture, from every stretch, is
// drawn as one instanced mesh for each level: fewer triangles, and fewer draws too. Nothing that places, hides or fells a
// tree has to know: the stretch keeps its instances, and they are read from it.
//
//   track(im, name)      scenery-scatter.js, bridges.js ...: an InstancedMesh that never moves. It is let go when it is disposed
//   update({ scene, camera, pixels, ratio, tol, shadows })      scenery.js, right before the picture. tol: gfx.js `lod`, how many
//                        pixels a shape may be off; 0: everything as it was built
//   stats                of the last frame
//
// The shapes are made in a worker from the loaded model (js/lod-shapes.js), once for each, and shared. What shape a shadow
// has does not depend on the distance, so shadows never jump. Between two levels a thing is drawn as both for a moment, each
// with the dots the other leaves out (aLod, scenery-scatter.js fadeShader).
import * as THREE from 'three';
import { sharpness, limits, pick, errorsOf, FADE } from './lod-rules.js';
import { averageOf } from './surfaces.js';
import { inLight } from './still.js';
import * as Warm from './warm.js';

export const stats = { stretches: 0, aside: 0, drawn: [0, 0, 0], fading: 0, pools: 0, shapes: 0, waiting: 0, ms: 0 };
export const view = { sharp: 1e9, tol: 0, lens: false, eye: new THREE.Vector3(), frustum: new THREE.Frustum(), sun: null };      // of the picture being made: js/lod-models.js and js/lod-batch.js go by it too
export const sizeAt = (x, y, z) => view.lens ? view.sharp / Math.max(0.1, Math.hypot(x - view.eye.x, y - view.eye.y, z - view.eye.z)) : view.sharp;
const LEAST = 200;                       // triangles: a shape with fewer is not worth it
const SHADOW = { cards: 0.35, error: 0.02 };
const NEW = 2;                           // shapes taken in a frame
let Mats = null;                         // js/lod-mats.js (it needs scenery-scatter.js, which needs this file)

// ---------------------------------------------------------------- shapes
const shapes = new Map();                // geometry.uuid -> { state: 'new' | 'wait' | 'come' | 'ready' | 'no', levels, shadow, users }
let worker = null, dead = false, nextId = 1; const jobs = new Map();
export const ask = (scenery, done) => send({ scenery }, done);
export const askShadow = (shadow, done) => send({ shadow }, done);
function send(job, done) {
  if (dead || typeof Worker === 'undefined') return done(null);
  try {
    if (!worker) {
      worker = new Worker(new URL('./simple-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { const f = jobs.get(data.id); jobs.delete(data.id); if (data.error) console.warn('simpler shape', data.error); f?.(data.r || null); };
      worker.onerror = () => { dead = true; for (const f of jobs.values()) f(null); jobs.clear(); };      // everything stays as it is
    }
    jobs.set(nextId, done); worker.postMessage({ id: nextId++, ...job });
  } catch { dead = true; done(null); }
}
const matsOf = im => Array.isArray(im.material) ? im.material : [im.material];
const trisOf = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
export function groupsOf(g, materials) {      // a geometry as js/lod-shapes.js wants it: one part for each material
  const list = g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }], a = g.attributes, all = g.index ? g.index.count : a.position.count;
  const flat = (at, size, none) => { const n = a.position.count, out = new Float32Array(n * size).fill(none); if (at) for (let i = 0; i < n; i++) for (let k = 0; k < Math.min(size, at.itemSize); k++) out[i * size + k] = at.getComponent(i, k); return out; };
  const pos = flat(a.position, 3, 0), nor = flat(a.normal, 3, 0), col = flat(a.color, 4, 1), uv = flat(a.uv, 2, 0);
  return list.map(({ start, count, materialIndex }) => { const end = Math.min(all, start + count), idx = new Uint32Array(end - start); for (let i = start; i < end; i++) idx[i - start] = g.index ? g.index.getX(i) : i; const m = materials[materialIndex || 0]; return { pos, nor, col, uv, idx, leaf: m === Mats?.leaf, tint: averageOf(m.name) }; });
}
export function geometryOf(m) {
  const g = new THREE.BufferGeometry(), few = m.pos.length / 3 < 65536;
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  g.setIndex(new THREE.BufferAttribute(few ? Uint16Array.from(m.idx) : m.idx, 1)); for (const [s, n, k] of m.groups) g.addGroup(s, n, k);
  g.computeBoundingSphere(); g.userData.shared = true; return g;
}
function request(s, im) {
  const mats = matsOf(im), g = im.geometry; if (mats.some(m => !averageOf(m.name))) return;      // its picture is still on the way
  const [e1, e2] = s.errors, tree = s.tree; s.state = 'wait';
  ask({ groups: groupsOf(g, mats), levels: [{ error: e1, cards: 0.6, least: 88, heart: 0.6, loose: tree }, { error: e2, cards: 0.36, least: 72, heart: 1, flat: true, loose: tree, merge: tree }], shadow: s.cast && SHADOW }, r => { s.got = r; s.state = r ? 'come' : 'no'; });
}
function take(s) {
  const was = trisOf(s.g), mats = s.mats, mat = s.single ? mats[0] : mats;
  s.levels = [{ g: s.g, m: mat }];
  s.got.levels.forEach((m, i) => { const now = m.idx.length / 3, before = trisOf(s.levels.at(-1).g); if (now > before * 0.8) { s.levels.push(s.levels.at(-1)); return; } const merged = i === 1 && s.tree; s.levels.push({ g: geometryOf(m), m: merged ? Mats.farTree() : mat }); });
  if (s.got.shadow) { s.shadow = geometryOf(s.got.shadow); s.dark = s.leafy ? Mats.treeShadow() : Mats.solidShadow(s.side); }
  s.now = s.levels.map(l => trisOf(l.g)); s.was = was; s.got = null; s.state = 'ready';
}

// ---------------------------------------------------------------- stretches
const recs = new Set(); let serial = 0;
const root = new THREE.Group(); root.name = 'lod'; root.userData.grounded = root.userData.lodShades = true; root.matrixAutoUpdate = false;
export function track(im, name = '') {
  if (trisOf(im.geometry) < LEAST || !im.isInstancedMesh || matsOf(im).some(m => !m.userData.seeThrough || m.transparent)) return;
  const r = { id: ++serial, on: false, im, name, ver: -1, n: im.count, level: new Uint8Array(im.count), from: new Uint8Array(im.count), since: new Float32Array(im.count).fill(-1), at: null, seen: false, aside: false, shade: null, s: null, cast: im.castShadow, ok: undefined };
  recs.add(r); im.addEventListener('dispose', () => drop(r));
}
function drop(r) {
  if (!recs.delete(r)) return;
  if (r.shade) { r.shade.removeFromParent(); r.shade.dispose(); r.shade = null; }
  if (r.s && --r.s.users === 0) free(r.s);
}
// Nobody is left who uses it: off the graphics card. The numbers stay, they are small and the next wood wants them again.
function free(s) {
  for (const p of s.pools.values()) scrap(p); s.pools.clear();
  for (const l of s.levels || []) if (l.g !== s.g) l.g.dispose(); s.shadow?.dispose();
}
function shapeOf(r) {
  const g = r.im.geometry; let s = shapes.get(g.uuid);
  if (!s) {
    if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere, mats = matsOf(r.im), leafy = mats.includes(Mats.leaf), tree = leafy && /^tree_/.test(r.name), holes = mats.some(m => m !== Mats.leaf && m.alphaTest > 0);
    s = { name: r.im.parent?.name || r.name, g, mats, single: !Array.isArray(r.im.material), tree, side: mats.some(m => m.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.BackSide, errors: errorsOf(b.radius), radius: b.center.length() + b.radius, leafy, state: holes ? 'no' : 'new', users: 0, pools: new Map(), cast: r.cast };
    shapes.set(g.uuid, s);
  }
  s.users++; return s;
}
// where they stand, and how big: read again when somebody has changed one (a tree felled)
const eye = new THREE.Vector3(), F = new THREE.Frustum(), PV = new THREE.Matrix4(), ball = new THREE.Sphere();
function read(r) {
  const a = r.im.instanceMatrix.array, at = r.at ||= new Float32Array(r.n * 4); r.ver = r.im.instanceMatrix.version; r.top = 0;
  for (let i = 0, o = 0; i < r.n; i++, o += 16) { const s = Math.max(Math.hypot(a[o], a[o + 1], a[o + 2]), Math.hypot(a[o + 4], a[o + 5], a[o + 6])); at[i * 4] = a[o + 12]; at[i * 4 + 1] = a[o + 13]; at[i * 4 + 2] = a[o + 14]; at[i * 4 + 3] = s; r.top = Math.max(r.top, s); }
}
const still = o => { for (let p = o; p; p = p.parent) { if (p.matrixAutoUpdate) p.updateMatrix(); if (p.matrix.elements.some((v, i) => v !== (i % 5 ? 0 : 1))) return false; } return true; };
function shown(o, scene) { let p = o; for (; p.parent; p = p.parent) if (!p.visible) return false; return p === scene && p.visible; }

// ---------------------------------------------------------------- one mesh for all of a kind at a level
function scrap(p) {      // its numbers are its own, but the shape is shared: that must not be freed with it
  const g = p.mesh.geometry; for (const k of Object.keys(g.attributes)) if (k !== 'aLod') g.deleteAttribute(k); g.setIndex(null); g.dispose(); p.mesh.removeFromParent(); p.mesh.dispose();
  p.mesh.material = null;      // it may still wait in warm.js's list: compiled without normals it would turn its material flat for everybody
}
function poolOf(s, level, im, room) {
  const key = level + (im.instanceColor ? 'c' : '') + (im.receiveShadow ? 's' : ''); let p = s.pools.get(key);
  if (p && p.room >= room) return p;
  const l = s.levels[level], size = Math.max(32, 2 ** Math.ceil(Math.log2(room))), g = new THREE.BufferGeometry(), old = p;
  for (const [k, a] of Object.entries(l.g.attributes)) g.setAttribute(k, a); g.setIndex(l.g.index); for (const q of l.g.groups) g.addGroup(q.start, q.count, q.materialIndex); g.boundingSphere = l.g.boundingSphere; g.userData.shared = true;
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(size), 1); fade.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aLod', fade);
  const m = new THREE.InstancedMesh(g, l.m, size); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (im.instanceColor) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
  m.userData.lodOf = s.name; m.count = 0; m.receiveShadow = im.receiveShadow; m.castShadow = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = 'lod:' + level; m.raycast = () => {}; m.userData.noFlash = m.userData.noPortrait = true;
  p = { mesh: m, fade, room: size, n: 0, age: old ? 9 : 0, key }; s.pools.set(key, p); root.add(m); if (old) scrap(old); else Warm.add(m);
  return p;
}
const M16 = 16;
function put(p, im, i, fade, k) {
  const a = im.instanceMatrix.array, b = p.mesh.instanceMatrix.array, o = i * M16, q = p.n * M16; for (let c = 0; c < M16; c++) b[q + c] = a[o + c];
  if (k !== 1) { b[q + 1] *= k; b[q + 5] *= k; b[q + 9] *= k; b[q + 13] *= k; }
  if (p.mesh.instanceColor) { const x = p.mesh.instanceColor.array, y = im.instanceColor.array; x[p.n * 3] = y[i * 3]; x[p.n * 3 + 1] = y[i * 3 + 1]; x[p.n * 3 + 2] = y[i * 3 + 2]; }
  p.fade.array[p.n++] = fade;
}

// ---------------------------------------------------------------- a shadow of one shape
const inShadow = function (f) { return f.casts === true && THREE.InstancedMesh.prototype.intersectsFrustum.call(this, f); };      // (cull.js castersOf)
function shade(r, on) {
  if (on && !r.shade && r.s.shadow) {
    const m = r.shade = new THREE.InstancedMesh(r.s.shadow, r.s.dark, r.n); m.instanceMatrix = r.im.instanceMatrix; m.name = 'shadow'; m.castShadow = true; m.receiveShadow = false; m.matrixAutoUpdate = false; m.raycast = () => {}; if (r.s.leafy) m.customDepthMaterial = r.s.dark;
    m.boundingSphere = r.im.boundingSphere; m.intersectsFrustum = inShadow; m.userData.noFlash = m.userData.noPortrait = true; r.shade.userData.lodOf = r.s.name; r.shadeAge = 0; root.add(m); Warm.add(m);
  }
  if (!r.shade) { r.im.castShadow = r.cast; return; }
  if (on && r.shade.parent !== root) root.add(r.shade);
  const ready = on && (r.shadeAge >= 3 || r.shade.visible && ++r.shadeAge >= 3);      // its shader first (warm.js hides it till then)
  r.shade.castShadow = ready; r.shade.layers.mask = ready ? 1 : 0; r.im.castShadow = r.cast && !ready;
}
const whole = r => { r.level.fill(0); r.since.fill(-1); r.seen = true; };      // it is on the screen as it was built: what comes next has to fade in
const aside = (r, on) => { if (r.aside !== on) { r.aside = on; r.im.layers.mask = on ? 0 : 1; } };

// ---------------------------------------------------------------- every frame
const cam = new Float64Array(32); let last = 0, busy = true, used = new Set(), off = true;
const RISE = 14;                         // js/cull.js reach(): small things sink into the ground over the last metres
const others = []; export const also = f => others.push(f);      // f(scene), every frame, once `view` is known
export function update({ scene, camera, pixels, ratio = 1, tol = 1, shadows = true, sun = null, now = performance.now() / 1000 }) {
  const lens = !camera.isOrthographicCamera, z = camera.zoom || 1, sharp = sharpness({ lens, pixels, ratio, fov: lens ? 2 * Math.atan(1 / camera.projectionMatrix.elements[5]) * 180 / Math.PI : 0, tall: lens ? 0 : (camera.top - camera.bottom) / z });
  camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); Object.assign(view, { sharp, tol, lens, sun }); view.eye.copy(eye);
  F.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem); view.frustum = F; for (const f of others) f(scene);
  if (tol <= 0) { if (!off) { off = true; for (const r of recs) { aside(r, false); shade(r, false); r.im.castShadow = r.cast; r.level.fill(0); r.since.fill(-1); r.seen = false; } for (const p of used) p.mesh.count = p.n = 0; used.clear(); root.removeFromParent(); last = 0; busy = true; } return; }
  if (!Mats) { if (Mats === null) { Mats = undefined; import('./lod-mats.js').then(async m => { const { MATS } = await import('./scenery-scatter.js'); Mats = { ...m, leaf: MATS.leaf }; }); } return; }
  const t0 = performance.now(); off = false; if (root.parent !== scene) scene.add(root);
  // nothing has moved, come or gone since the last picture: it is all there already
  let sig = recs.size * 7 + tol + pixels + (shadows ? 0.5 : 0) + (sun ? Math.round(sun.at.x) * 3.1 + Math.round(sun.at.z) * 7.7 + Math.round(sun.dir.y * 50) : 0), idle = !busy, n = 0; for (const e of [camera.matrixWorld.elements, camera.projectionMatrix.elements]) for (let i = 0; i < 16; i++) { if (Math.abs(cam[n + i] - e[i]) > (i > 11 && i < 15 ? 0.01 : 3e-4)) idle = false; n += 16; }
  for (const r of recs) { r.on = shown(r.im, scene); if (r.on) sig += r.id * (1 + r.im.instanceMatrix.version); }
  if (sig !== last) { last = sig; idle = false; } if (idle) { stats.ms = performance.now() - t0; return; }
  cam.set(camera.matrixWorld.elements); cam.set(camera.projectionMatrix.elements, 16);      // (measured from the last picture that was worked out, so small steps add up)
  let taken = 0, warming = false; stats.stretches = stats.aside = stats.fading = stats.waiting = 0; stats.drawn[0] = stats.drawn[1] = stats.drawn[2] = 0;
  for (const p of used) p.n = 0;
  const was = used; used = new Set();
  for (const r of recs) {
    const im = r.im; if (!r.on) { r.shade?.removeFromParent(); r.seen = false; continue; }
    if (r.ok === undefined) r.ok = still(im); if (!r.ok) continue;
    stats.stretches++; const s = r.s ||= shapeOf(r);
    if (s.state === 'new') request(s, im);
    if (s.state === 'come' && taken < NEW) { taken++; take(s); }
    if (s.state !== 'ready') { if (s.state !== 'no') stats.waiting++; whole(r); continue; }
    if (r.ver !== im.instanceMatrix.version) read(r);
    const b = im.boundingSphere, far = eye.distanceTo(b.center), lit = shadows && r.cast && (!sun || inLight(sun, b.center.x, b.center.y, b.center.z, b.radius));
    if (lit || !r.shade) shade(r, lit); else { r.shade.removeFromParent(); im.castShadow = false; }      // (out of the light's box it would throw none: not in the scene, not walked over)
    if (r.shade && r.shadeAge < 3) warming = true;
    let k = 1; if (im.reach && lens) { const d = far - b.radius; if (d > im.reach) { aside(r, false); r.seen = false; continue; } k = Math.min(1, Math.max(0.02, (im.reach - d) / RISE)); }
    if (!F.intersectsSphere(b)) { r.seen = false; aside(r, false); continue; }      // its own mesh, which is out of the picture too: no draw
    const lims = s.lims?.tol === tol ? s.lims : (s.lims = Object.assign(limits(s.errors, tol), { tol })), jump = !r.seen; let near = true, moving = false; r.seen = true;
    // all of it near? then there is nothing to choose
    if ((lens ? sharp / Math.max(0.1, far - b.radius) : sharp) * r.top > 0 && (lens ? sharp / (far + b.radius) : sharp) * r.top * 0.5 > lims[0] * 1.2) { r.level.fill(0); r.since.fill(-1); }
    else for (let i = 0; i < r.n; i++) {
      const o = i * 4, size = r.at[o + 3]; if (!size) continue;
      const d = lens ? Math.hypot(r.at[o] - eye.x, r.at[o + 1] - eye.y, r.at[o + 2] - eye.z) : 1, was = r.level[i], l = pick(was, sharp / Math.max(0.1, d) * size, lims);
      if (l !== was) { r.level[i] = l; if (jump || s.levels[l] === s.levels[was]) r.since[i] = -1; else { r.from[i] = was; r.since[i] = now; } } else if (jump) r.since[i] = -1;
      if (r.since[i] >= 0) { if (now - r.since[i] >= FADE || now < r.since[i]) r.since[i] = -1; else moving = true; }
      if (l) near = false;
    }
    if (near && !moving) { aside(r, false); stats.drawn[0] += r.n; continue; }
    // its place is in the meshes that all stretches share
    const pools = []; let ready = true;
    for (let l = 0; l < 3; l++) { const pl = s.levels.indexOf(s.levels[l]), key = pl + (im.instanceColor ? 'c' : '') + (im.receiveShadow ? 's' : ''), have = s.pools.get(key); if (have && !used.has(have)) have.n = 0; const p = pools[l] = poolOf(s, pl, im, Math.max(have?.n || 0, 0) + r.n * 2); if (have && p !== have) copy(have, p); if (!used.has(p)) { used.add(p); p.age++; } if (p.age < 3 || !p.mesh.visible) ready = false; }
    if (!ready) { whole(r); aside(r, false); stats.waiting++; continue; }      // the shaders first (warm.js)
    aside(r, true); stats.aside++;
    for (let i = 0; i < r.n; i++) {
      const o = i * 4, size = r.at[o + 3]; if (!size) continue;
      ball.center.set(r.at[o], r.at[o + 1], r.at[o + 2]); ball.radius = s.radius * size + 0.6; if (!F.intersectsSphere(ball)) continue;
      const l = r.level[i]; stats.drawn[l]++;
      if (r.since[i] >= 0) { const a = Math.min(0.999, Math.max(0.001, (now - r.since[i]) / FADE)); put(pools[l], im, i, a, k); put(pools[r.from[i]], im, i, -a, k); stats.fading++; } else put(pools[l], im, i, 0, k);
    }
  }
  for (const p of new Set([...was, ...used])) {
    const m = p.mesh; m.count = p.n; if (!p.n) continue;
    for (const [a, n] of [[m.instanceMatrix, 16], [p.fade, 1], [m.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * n); a.needsUpdate = true; }
  }
  busy = stats.waiting > 0 || stats.fading > 0 || warming; stats.pools = used.size; stats.shapes = shapes.size; stats.ms = performance.now() - t0;
}
// a bigger one takes over in the middle of a frame
function copy(a, b) { b.n = a.n; b.mesh.instanceMatrix.array.set(a.mesh.instanceMatrix.array.subarray(0, a.n * 16)); b.fade.array.set(a.fade.array.subarray(0, a.n)); if (b.mesh.instanceColor) b.mesh.instanceColor.array.set(a.mesh.instanceColor.array.subarray(0, a.n * 3)); used.delete(a); }
/** How many stretches, shapes and shared meshes there are now (tools: does it all go when a zone is left?). */
export const count = () => ({ stretches: recs.size, shapes: shapes.size, inUse: [...shapes.values()].filter(s => s.users > 0).length, inPools: [...used].reduce((n, p) => n + p.mesh.count, 0), pools: [...shapes.values()].reduce((n, s) => n + s.pools.size, 0), root: root.children.length });
export const table = () => [...shapes.values()].filter(s => s.now).map(s => ({ tris: s.now, errors: s.errors, tree: s.tree }));
