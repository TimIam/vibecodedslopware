// No shader is compiled in the middle of a frame. three compiles a material the first time it is drawn and waits for
// it, 50 to 200 ms each: a new place froze for seconds and a monster never seen before cost a stutter. Here every new
// material is handed to the driver ahead of its first draw, all of them at once, and compiled on its own threads
// (KHR_parallel_shader_compile):
//   - in a new place the first picture waits until its materials are ready (the game holds still, as it did while it
//     froze, only for less long);
//   - later on, what comes in with a material never seen before is drawn a few frames later, once that is ready.
//
//   setup({ renderer, scene, camera, target, on })   scenery.js. target(): the render target the world is drawn into; on(): use it at all?
//   place(soon)      main.js: a new place has just been built. soon: you walked in and it was made ready on the way (js/crossing-view.js):
//                    hardly any wait, and none for models
//   loads(n)         models.js: a model is on its way (+1), has arrived (-1)
//   add(object)      something new is in the scene
//   flush(live)      scenery.js, right before it draws. True: do not draw yet. live false (tests that step the game by
//                    hand): never wait, never hide
//   patient(ms)      after place(): behind the loading screen (js/zone-cover.js) the first picture waits this long for everything
//   coming(), late() models still on their way; things still hidden because their shaders are not ready
//   holding()        is the first picture of a place still waiting?
//   ready(o, scene, camera, target)   for a scene of its own (the portraits): are o's materials ready there? (submits them if not; shadows: and those of its shadow)

import * as THREE from 'three';

const W = { casts: new Map(), r: null, on: () => false, list: [], late: [], all: false, hold: false, t0: 0, coming: 0, seen: new WeakMap() };
const MAX = 2500, MAX_LOADS = 1200, MAX_LATE = 2500, SOON = 80;      // ms: the longest wait for a place, for its models, for one late thing
export const stats = { submitted: 0, held: 0, late: 0 };

export function setup(o) { Object.assign(W, { r: o.renderer, scene: o.scene, camera: o.camera, target: o.target, on: o.on }); W.can = !!o.renderer.extensions?.has('KHR_parallel_shader_compile'); }
const able = () => W.can && W.on();
export const loads = n => { W.coming += n; };
export const add = o => { if (W.can) W.list.push(o); };
export const holding = () => W.hold;
export const coming = () => W.coming, late = () => W.late.length;
export const patient = ms => { W.soon = false; W.most = ms; };
const back = l => { if (l.cast) l.o.castShadow = true; else l.o.visible = true; };
export function place(soon = false) { W.soon = soon; W.most = 0; own.delete(W.scene) /* another light: other programs */; W.list.length = 0; W.mats = null; for (const l of W.late) back(l); W.late.length = 0; W.seen = new WeakMap(); W.casts.clear(); W.all = W.hold = able(); W.t0 = performance.now(); }

// what makes three choose another program for the same material
const kindOf = m => { const g = m.geometry, a = g?.attributes || {}; return (m.isSkinnedMesh ? 1 : 0) | (m.isInstancedMesh ? 2 : 0) | (m.isBatchedMesh ? 4 : 0) | (m.instanceColor ? 8 : 0) | (m.receiveShadow ? 16 : 0) | (a.color ? 32 : 0) | (a.uv ? 64 : 0) | (a.tangent ? 128 : 0) | (g?.morphAttributes?.position ? 256 : 0) | (m._colorsTexture ? 512 : 0) | (a.color?.itemSize === 4 ? 1024 : 0) | (a.normal ? 2048 : 0); };
function fresh(seen, m) {      // drawn before in this light, as this kind of mesh?
  if (!m.material || m.name === 'shadow' || (!m.visible && /^p_/.test(m.name))) return false;      // (shadow-only meshes; gear nobody wears)
  const k = kindOf(m); let any = false;
  for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { let s = seen.get(mat); if (!s) seen.set(mat, s = new Set()); if (!s.has(k)) { s.add(k); any = true; } }
  return any;
}
// The shadow pass draws everything with materials of its own, one program for each kind of mesh. A stand-in for each
// (also of those that cast none now: that can change later).
const FACE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }, depths = new Map(), DOT = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
function shadowOf(m, made = false) {      // made: the one that has been handed in for it already
  const t = m.material; if (!m.isMesh || !t || Array.isArray(t) ) return null;
  let d = m.customDepthMaterial; const holes = !d && t.alphaTest > 0, side = t.shadowSide ?? FACE[t.side], k = (kindOf(m) & 15) + '|' + (kindOf(m) & 2560) /* (merged shadow shapes have no normals: another program) */ + '|' + (d ? d.uuid : side) + (holes ? '|' + !!t.map + !!t.alphaMap : '');
  if (made) return W.casts.get(k) || null;
  if (W.casts.has(k)) return null;
  if (!d) { d = depths.get(k); if (!d) { depths.set(k, d = new THREE.MeshDepthMaterial()); d.side = side; if (holes) { if (t.map) d.map = DOT; if (t.alphaMap) d.alphaMap = DOT; d.alphaTest = t.alphaTest; } } }
  W.casts.set(k, d); return Object.create(m, { material: { value: d } });
}
const gloom = { traverseVisible: fn => W.scene.traverseVisible(fn) };      // the shadow pass knows the lights, but no sky and no haze
const drawn = m => m.isMesh || m.isPoints || m.isLine || m.isSprite;
const batch = { traverse(fn) { for (const m of W.meshes) fn(m); }, traverseVisible() {} };      // a list that compile() takes for a scene
function submit(meshes, scene, camera, target) {
  const r = W.r, old = r.getRenderTarget(); let mats;
  W.meshes = meshes; stats.submitted += meshes.length;
  try { r.setRenderTarget(target); mats = r.compile(batch, camera, scene); } catch (e) { console.warn('shader warm-up', e); } finally { r.setRenderTarget(old); W.meshes = null; }
  return mats ? [...mats] : [];
}
const done = mats => mats.every(m => { const ps = W.r.properties.get(m).programs; if (ps) for (const p of ps.values()) if (!p.isReady()) return false; return true; });

export function flush(live) {
  if (!able()) { W.list.length = 0; W.hold = W.all = false; return false; }
  const now = performance.now();
  if (W.all) {      // a new place: everything in it, again each frame while more of it comes in
    const ms = [], ds = [], dark = W.r.shadowMap.enabled; W.scene.traverse(m => { if (!drawn(m)) return; if (fresh(W.seen, m)) ms.push(m); const s = dark && shadowOf(m); if (s) ds.push(s); });
    if (ds.length) W.mats = [...(W.mats || []), ...submit(ds, gloom, W.camera, W.target())];
    if (ms.length) W.mats = [...(W.mats || []), ...submit(ms, W.scene, W.camera, W.target())];
    W.list.length = 0;
    const t = now - W.t0;
    if (live && t < (W.soon ? SOON : W.most || MAX) && (!done(W.mats || []) || (!W.soon && W.coming > 0 && t < (W.most || MAX_LOADS)))) { stats.held++; return true; }
    if (live && W.soon) rest(now);
    W.all = W.hold = false; W.mats = null;
    return false;
  }
  if (W.list.length) {
    for (const o of W.list) {
      const ms = [], ds = [], dark = W.r.shadowMap.enabled; o.traverse(m => { if (!drawn(m)) return; if (fresh(W.seen, m)) ms.push(m); const s = dark && shadowOf(m); if (s) ds.push(s); });
      if (!ms.length && !ds.length) continue;
      const mats = [...(ds.length ? submit(ds, gloom, W.camera, W.target()) : []), ...(ms.length ? submit(ms, W.scene, W.camera, W.target()) : [])];
      if (live && o.visible && !done(mats)) { o.visible = false; W.late.push({ o, mats, t: now }); stats.late++; }
    }
    W.list.length = 0;
  }
  if (W.late.length) W.late = W.late.filter(l => { if (live && now - l.t < MAX_LATE && !done(l.mats)) return true; back(l); return false; });
  return false;
}
// You walked in and part of it is not ready: that part comes in a few frames later, and its shadow, instead of a wait.
function rest(now) {
  const ok = new Map(), is = m => { let r = ok.get(m); if (r === undefined) ok.set(m, r = done([m])); return r; };
  W.scene.traverse(m => {
    if (!drawn(m) || !m.visible || !m.material) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).filter(k => W.r.properties.get(k).programs && !is(k)), d = m.castShadow && W.r.shadowMap.enabled ? shadowOf(m, true) : null;
    if (mats.length) { m.visible = false; W.late.push({ o: m, mats, t: now }); stats.late++; }
    if (d && W.r.properties.get(d).programs && !is(d)) { m.castShadow = false; W.late.push({ o: m, mats: [d], t: now, cast: true }); }
  });
}
const own = new WeakMap();      // scene -> what has been submitted for it
export function ready(o, scene, camera, target, shadows = false) {
  if (!able()) return true;
  for (const l of W.late) for (let k = l.o; k; k = k.parent) if (k === o) return false;      // still hidden for the world's own sake: nothing to see yet
  let s = own.get(scene); if (!s) own.set(scene, s = { seen: new WeakMap(), wait: [], t: 0 });
  const ms = [], ds = []; o.traverse(m => { if (drawn(m) && m.visible && fresh(s.seen, m)) ms.push(m); if (shadows && m.castShadow) { const d = shadowOf(m); if (d) ds.push(d); } });
  if (ds.length) { s.wait.push(...submit(ds, gloom, camera, target)); s.t = performance.now(); }
  if (ms.length) { s.wait.push(...submit(ms, scene, camera, target)); s.t = performance.now(); }
  if (s.wait.length && !done(s.wait) && performance.now() - s.t < 10000) return false;
  // the first use of a program asks the driver for its inputs and waits for the answer: one at a time, here
  while (s.wait.length) { const t = performance.now(); for (const p of W.r.properties.get(s.wait.pop()).programs?.values() || []) { p.getUniforms(); p.getAttributes(); } if (performance.now() - t > 1) return !s.wait.length; }
  return true;
}
