// GLB models: loaded once, dressed once by surfaces.js, then shared. Nothing here is thrown away by a level's own clean-up:
// shared geometry and materials carry userData.shared = true; trim() frees what no level is using any more.
//
//   await loadProp('mailbox', { team })  -> a fresh Object3D (own transforms, shared meshes). Missing file: a plain box, and a console warning.
//   await loadChar('grandma')            -> a fresh clone of the raw character file (skinned; not dressed: the rig does that)
//   instanced('cone', [{ x, y, z, ry, s }]) -> Group at once; it fills when the file arrives (group.ready is the promise)
//   batch(level.props, level.colliders)  -> Promise of a Group holding a whole layout, one draw call per material
//   onProgress(({ loaded, total, part }) => ...) ; settled() resolves when nothing is pending
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const ROOT = new URL('../../assets/', import.meta.url).href;
const gltf = new GLTFLoader(), files = new Map(), dressed = new Map(), listeners = new Set(), pending = new Set();
const count = { loaded: 0, total: 0 };
let surfaces = null, tried = null;

const tell = () => { const p = { loaded: count.loaded, total: count.total, part: count.total ? count.loaded / count.total : 1 }; for (const f of listeners) f(p); };
export const onProgress = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const progress = () => ({ ...count, part: count.total ? count.loaded / count.total : 1 });
export const resetProgress = () => { count.loaded = 0; count.total = pending.size; tell(); };
export const settled = async () => { while (pending.size) await Promise.allSettled([...pending]); };
// Anything may add its own work to the loading bar.
export function track(promise) { count.total++; pending.add(promise); tell(); const end = () => { if (pending.delete(promise)) { count.loaded++; tell(); } }; promise.then(end, end); return promise; }

const getSurfaces = () => tried ??= import('./surfaces.js').then(m => surfaces = m).catch(e => { console.warn('[snow] surfaces.js is not there yet:', e.message); });

function file(path) {
  if (files.has(path)) return files.get(path);
  const p = track((async () => {
    let r; for (let i = 0; ; i++) {                                   // one hiccup should not cost a level its trees
      try { r = await fetch(ROOT + path); if (r.ok || r.status === 404) break; } catch (e) { if (i > 1) throw e; }
      if (i > 1) break; await new Promise(k => setTimeout(k, 400 * (i + 1)));
    }
    if (!r?.ok) throw new Error(`${r?.status ?? 'network'} ${path}`);
    const g = await gltf.parseAsync(await r.arrayBuffer(), ROOT + path.replace(/[^/]*$/, ''));
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (o.isMesh) { o.geometry.userData.shared = true; for (const m of [].concat(o.material)) m.userData.shared = true; } });
    return g;
  })());
  p.catch(e => { console.warn('[snow] model missing:', e.message); files.delete(path); });
  files.set(path, p); return p;
}

const wears = m => /^team/i.test(m.name || '');
const seeThrough = m => m.transparent || m.transmission > 0 || /^(glass$|glow_)/i.test(m.name || '');

// Two files that both say srf_snow in white mean the same thing. One shared material per meaning is what lets props share draw calls.
const canon = new Map();
function same(m) {
  if (!m.name || m.map || m.normalMap) return m;
  const k = [m.name.replace(/\.\d+$/, ''), m.color?.getHexString(), m.side, m.transparent, m.opacity, m.vertexColors, m.emissive?.getHexString(), m.emissiveIntensity, Math.round((m.roughness ?? 1) * 20), Math.round((m.metalness ?? 0) * 20)].join('|');
  if (!canon.has(k)) canon.set(k, m); return canon.get(k);
}

// The dressed original of a prop. One per team only when it wears team colours.
async function original(name, team) {
  const g = await file(`props/${name}.glb`); await getSurfaces();
  let teamed = false; g.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) teamed ||= wears(m); });
  const key = name + (teamed ? '|' + (team ?? 0) : '');
  if (dressed.has(key)) return dressed.get(key);
  const o = cloneSkinned(g.scene); o.name = name;
  o.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(same) : same(m.material); });
  o.traverse(m => { if (m.isMesh) { const clear = [].concat(m.material).every(seeThrough); m.castShadow = !clear; m.receiveShadow = !clear; } });
  if (surfaces?.dress) { try { surfaces.dress(o, { team: teamed ? team ?? 0 : undefined }); } catch (e) { console.error('[snow] dress', name, e); } }
  o.traverse(m => { if (m.isMesh) for (const x of [].concat(m.material)) { x.userData.shared = true; x.shadowSide ??= THREE.FrontSide; } });   // front faces: no light leaks under walls
  o.updateMatrixWorld(true); dressed.set(key, o); return o;
}

let boxMat = null;
function standIn(name, c) {
  boxMat ??= Object.assign(new THREE.MeshStandardMaterial({ color: 0x8b7a6b, roughness: 0.85 }), { name: 'stand-in', shadowSide: THREE.FrontSide }); boxMat.userData.shared = true;
  const [w, h, d] = !c ? [0.7, 0.9, 0.7] : c.t === 'cyl' ? [c.r * 2, c.h, c.r * 2] : [c.hx * 2, c.hy * 2, c.hz * 2];
  const geo = c?.t === 'cyl' ? new THREE.CylinderGeometry(c.r, c.r, h, 20) : new THREE.BoxGeometry(w, h, d);
  geo.translate(0, h / 2, 0);
  const m = new THREE.Mesh(geo, boxMat); m.castShadow = m.receiveShadow = true;
  const g = new THREE.Group(); g.name = name; g.userData.standIn = true; g.add(m); return g;
}

export async function loadProp(name, { team, collider } = {}) {
  try { return cloneSkinned(await original(name, team)); } catch { return standIn(name, collider); }
}
export async function loadChar(id) { return cloneSkinned((await file(`chars/${id}.glb`)).scene); }
export const loadCharFile = id => file(`chars/${id}.glb`);
export const preload = names => Promise.allSettled([...new Set(names)].map(n => file(`props/${n}.glb`)));

// Quietly put files in the browser's cache, one after another, so that the next level appears at once.
export async function warm(names, go = () => true) {
  if (navigator.connection?.saveData) return;
  for (const n of new Set(names)) { if (!go()) return; if (files.has(`props/${n}.glb`)) continue; try { await (await fetch(`${ROOT}props/${n}.glb`, { priority: 'low' })).arrayBuffer(); } catch { return; } await new Promise(r => setTimeout(r, 120)); }
}

// ---- one look for all vertex data, so that anything can be merged with anything ----
function plain(geo, matrix) {
  const n = geo.attributes.position.count, out = new THREE.BufferGeometry(), read = (a, size, fill) => {
    const arr = new Float32Array(n * size); if (!a) { if (fill) arr.fill(fill); return new THREE.BufferAttribute(arr, size); }
    const get = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) arr[i * size + k] = k < a.itemSize ? a[get[k]](i) : 0;
    return new THREE.BufferAttribute(arr, size);
  };
  if (!geo.attributes.normal) { geo = geo.clone(); geo.computeVertexNormals(); }
  out.setAttribute('position', read(geo.attributes.position, 3)); out.setAttribute('normal', read(geo.attributes.normal, 3));
  out.setAttribute('uv', read(geo.attributes.uv, 2)); out.setAttribute('color', read(geo.attributes.color, 3, 1));
  if (matrix) out.applyMatrix4(matrix);
  const idx = geo.index ? geo.index.array.slice() : Uint32Array.from({ length: n }, (_, i) => i);
  if (matrix && matrix.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
function join(list) {
  let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index.count; }
  const out = new THREE.BufferGeometry(), idx = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
    const arr = new Float32Array(n * s); let at = 0; for (const g of list) { arr.set(g.attributes[k].array, at); at += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  let at = 0, base = 0; for (const g of list) { for (const i of g.index.array) idx[at++] = i + base; base += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); out.computeBoundingBox(); return out;
}
// A model as [{ material, geometry, cast }], one entry per material, node transforms applied.
const flat = new WeakMap();
function parts(o) {
  if (flat.has(o)) return flat.get(o);
  const by = new Map(), inv = o.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  o.traverse(m => {
    if (!m.isMesh || !m.visible) return;
    const mats = [].concat(m.material), whole = plain(m.geometry, m4.multiplyMatrices(inv, m.matrixWorld));
    const groups = mats.length > 1 && m.geometry.groups.length ? m.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const g of groups) {
      const mat = mats[g.materialIndex]; if (!mat) continue; let geo = whole;
      if (g.count !== Infinity) { geo = new THREE.BufferGeometry(); geo.attributes = whole.attributes; geo.setIndex(new THREE.BufferAttribute(whole.index.array.slice(g.start, g.start + g.count), 1)); }
      const e = by.get(mat.uuid) || by.set(mat.uuid, { material: mat, list: [], cast: m.castShadow, receive: m.receiveShadow }).get(mat.uuid); e.list.push(geo);
    }
  });
  const out = [...by.values()].map(e => { const geometry = join(e.list); geometry.userData.shared = true; return { material: e.material, cast: e.cast, receive: e.receive, geometry }; });
  flat.set(o, out); return out;
}

const place = (t, m) => t.isMatrix4 ? m.copy(t) : m.compose(new THREE.Vector3(t.x || 0, t.y || 0, t.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ')),
  t.s?.isVector3 ? t.s : Array.isArray(t.s) ? new THREE.Vector3(...t.s) : new THREE.Vector3(t.s ?? 1, t.s ?? 1, t.s ?? 1));

export function instanced(name, transforms, opt = {}) {
  const group = new THREE.Group(); group.name = 'inst:' + name; const m = new THREE.Matrix4();
  group.ready = (async () => {
    let o; try { o = await original(name, opt.team); } catch { o = standIn(name, opt.collider); o.updateMatrixWorld(true); }
    if (group.userData.dead) return group;
    for (const p of parts(o)) {
      const mesh = transforms.length === 1 ? new THREE.Mesh(p.geometry, p.material) : new THREE.InstancedMesh(p.geometry, p.material, transforms.length);
      if (mesh.isInstancedMesh) { transforms.forEach((t, i) => mesh.setMatrixAt(i, place(t, m))); mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); }
      else { place(transforms[0], mesh.matrix); mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale); }
      mesh.name = name; mesh.castShadow = opt.cast ?? p.cast; mesh.receiveShadow = opt.receive ?? p.receive; group.add(mesh);
    }
    group.updateMatrixWorld(true); return group;
  })();
  return group;
}

// A whole layout in a handful of draw calls: one BatchedMesh per material. Each prop is still culled by itself, for the eye and for
// the sun, keeps its own axes (so wood grain and knit run the right way), and a repeated model is stored once.
export async function batch(props, colliders = []) {
  const group = new THREE.Group(); group.name = 'props'; group.userData.missing = [];
  const byId = new Map(colliders.map(c => [c.id, c])), uses = new Map();
  for (const p of props) { const k = p.m + '|' + (p.z < 0 ? 0 : 1); (uses.get(k) || uses.set(k, []).get(k)).push(p); }
  const found = await Promise.all([...uses].map(async ([k, list]) => { const [name, team] = k.split('|'); try { return [await original(name, +team), list]; } catch { group.userData.missing.push(name); return [null, list, name]; } }));
  const by = new Map(), add = (p, matrix) => { const k = [p.material.uuid, p.cast, p.receive].join(); const e = by.get(k) || by.set(k, { p, items: [] }).get(k); e.items.push([p.geometry, matrix]); };
  for (const [o, list, name] of found) for (const t of list) {
    if (o) { const m = place(t, new THREE.Matrix4()); for (const p of parts(o)) add(p, m); }
    else { const s = standIn(name, byId.get(t.c)); s.updateMatrixWorld(true); const m = place(t, new THREE.Matrix4()); for (const p of parts(s)) add(p, m); }
  }
  for (const { p, items } of by.values()) {
    const shapes = new Set(items.map(i => i[0])); let nv = 0, ni = 0; for (const g of shapes) { nv += g.attributes.position.count; ni += g.index.count; }
    const mesh = new THREE.BatchedMesh(items.length, nv, ni, p.material), ids = new Map();
    for (const g of shapes) ids.set(g, mesh.addGeometry(g));
    for (const [g, m] of items) mesh.setMatrixAt(mesh.addInstance(ids.get(g)), m);
    mesh.sortObjects = !!p.material.transparent; mesh.name = 'batch:' + p.material.name; mesh.castShadow = p.cast; mesh.receiveShadow = p.receive;
    mesh.matrixAutoUpdate = false; mesh.computeBoundingSphere(); mesh.computeBoundingBox(); group.add(mesh);
  }
  return group;
}

// Free a tree a level built. Shared things stay.
export function disposeTree(root) {
  root.traverse(o => {
    o.userData.dead = true;
    if (o.isInstancedMesh || o.isBatchedMesh) o.dispose();
    if (o.geometry && !o.isBatchedMesh && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.skeleton?.boneTexture) o.skeleton.dispose();
    for (const m of [].concat(o.material || [])) if (!m.userData.shared) {
      for (const k in m) if (m[k]?.isTexture && !m[k].userData?.shared) m[k].dispose();
      m.dispose();
    }
    if (o.isLight && o.shadow?.map) { o.shadow.map.dispose(); o.shadow.map = null; }
  });
  root.removeFromParent();
}
// Drop prop models that are not in `keep` (names). Characters stay.
export function trim(keep = []) {
  const want = new Set(keep);
  for (const [k, o] of dressed) if (!want.has(k.split('|')[0])) { for (const p of flat.get(o) || []) p.geometry.dispose(); flat.delete(o); dressed.delete(k); }
  for (const [k, p] of files) { const n = /^props\/(.*)\.glb$/.exec(k)?.[1]; if (n && !want.has(n)) { files.delete(k); p.then(g => g.scene.traverse(o => { if (o.isMesh) o.geometry.dispose(); }), () => { }); } }
}
export const cached = () => ({ files: files.size, dressed: dressed.size });
