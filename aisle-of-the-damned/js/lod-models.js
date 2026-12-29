// Houses and monsters far away: simpler shapes, and everything on them that is one of the library's surfaces in one draw
// (js/surfaces.js dressMany), with the same pictures, bumps and shine. People have figures of their own (js/simple.js).
//
//   detail(g, inst, file, tint)    models.js, for each new one. tint(geometry) -> the same in another colour
//   whole(set)                     main.js: who is always drawn whole (the target, the group ...). Returns the set
//   lighter(geometry)              models.js: a merged shape that only casts a shadow gets fewer triangles, at every distance the same
//
// Which level shows is decided where js/cull.js asks whether a model can be seen at all; any other scene (a portrait) gets it whole.
import * as THREE from 'three';
import { ask, askShadow, geometryOf, groupsOf, view, sizeAt, also } from './lod.js';
import { limits, pick, errorsOf } from './lod-rules.js';
import { surfaceOf, numbersOf, dress, dressMany } from './surfaces.js';
import * as Warm from './warm.js';

const plans = new Map();                 // model file -> { state, bins: [{ of: [mesh numbers], projected, side, mat, levels }] }
let kept = new Set();
export const stats = () => ({ plans: plans.size, ready: [...plans.values()].filter(p => p.state === 'ready').length, thin: thin.size });
export const whole = set => (kept = set || new Set());

// One of the library's surfaces and nothing else: what a file has done to it besides (light from inside, cracks ...) stays its own.
const pure = new Map();
function plainSurface(m) {
  if (!m?.isMeshStandardMaterial || !surfaceOf(m.name) || !m.vertexColors || m.map || m.transparent || m.alphaTest > 0 || m.emissive.getHex() || m.flatShading) return false;
  if (!pure.has(m.name)) { const q = new THREE.MeshStandardMaterial(); q.name = m.name; pure.set(m.name, [true, false].map(projected => { const c = new THREE.MeshStandardMaterial(); c.name = m.name; return dress(c, { projected }).customProgramCacheKey(); })); }
  return pure.get(m.name).includes(m.customProgramCacheKey());
}
const mats = new Map();
function together(projected, side) {
  const k = projected + '|' + side; if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, side }); m.name = 'many' + (projected ? 'w' : ''); mats.set(k, dressMany(m, projected)); } return mats.get(k);
}
const shades = new Map(); export const castMat = side => shades.get(side) || shades.set(side, new THREE.MeshBasicMaterial({ side, shadowSide: side })).get(side);      // js/lod-batch.js
const meshes = inst => { const out = []; inst.traverse(m => { if (m.isMesh && !m.userData.detail) out.push(m); }); return out; };
function planOf(file, inst) {
  let p = plans.get(file); if (p) return p;
  plans.set(file, p = { state: 'no', bins: [] }); const bins = new Map(), par = new Map(), id = o => par.get(o) ?? par.set(o, par.size).get(o); let radius = 0;
  meshes(inst).forEach((m, i) => {
    const g = m.geometry; if (m.name === 'shadow' || Array.isArray(m.material) || !m.visible || /^p_/.test(m.name) || /^p_/.test(m.parent.name) || g.groups.length || Object.keys(g.morphAttributes).length || !g.attributes.normal || !plainSurface(m.material)) return;
    const projected = !g.attributes.uv || surfaceOf(m.material.name).projected, k = [id(m.parent), m.isSkinnedMesh ? id(m.skeleton) : '-', m.material.side, projected, m.receiveShadow, m.position.toArray(), m.quaternion.toArray(), m.scale.toArray(), m.bindMatrix?.elements.join()].join('|');
    (bins.get(k) || bins.set(k, { of: [], ms: [], projected, side: m.material.side, levels: null }).get(k)).of.push(i); bins.get(k).ms.push(m); if (!g.boundingSphere) g.computeBoundingSphere(); radius = Math.max(radius, g.boundingSphere.radius);
  });
  p.bins = [...bins.values()]; p.errors = errorsOf(radius); let wait = p.bins.length; if (!wait) return p;
  p.state = 'wait';
  for (const b of p.bins) {
    const groups = b.ms.map(m => {
      const a = m.geometry.attributes, [q] = groupsOf(m.geometry, [m.material]), c = m.material.color, n = a.position.count; q.leaf = false; q.tint = null; if (c.r !== 1 || c.g !== 1 || c.b !== 1) for (let i = 0; i < n; i++) { q.col[i * 4] *= c.r; q.col[i * 4 + 1] *= c.g; q.col[i * 4 + 2] *= c.b; }
      const each = {}; for (const [name, size] of [['skinIndex', 4], ['skinWeight', 4], ['_tint', 1]]) if (a[name] || name === '_tint' && b.ms.some(o => o.geometry.attributes._tint)) { const v = new Float32Array(n * size).fill(1); if (a[name]) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) v[i * size + k] = a[name].getComponent(i, k); each[name] = { n: size, a: v }; }
      return { ...q, si: each.skinIndex?.a, sw: each.skinWeight?.a, fix: numbersOf(m.material.name), each };
    });
    b.ms = null;
    ask({ groups, levels: p.errors.map(error => ({ error, merge: 'one' })) }, r => {
      if (r) b.levels = r.levels.map(l => { const g = geometryOf(l); g.clearGroups(); for (const [k, v] of Object.entries(l.more)) g.setAttribute(k, new THREE.BufferAttribute(v.a, v.n)); return g; });
      if (--wait === 0) { p.bins = p.bins.filter(q => q.levels); p.state = p.bins.length ? 'ready' : 'no'; }
    });
  }
  return p;
}

export function detail(g, inst, file, tint) {
  const w = g.userData.cull; if (!w) return; const plan = planOf(file, inst); if (plan.state === 'no') return;
  let made = null, level = 0, age = 0, lims = null;
  const show = l => {
    if (l === level) return; level = l;
    for (const { of, mesh, geos } of made || []) { mesh.layers.mask = l ? 1 : 0; if (l) mesh.geometry = geos[l - 1]; for (const m of of) m.layers.mask = l ? 0 : 1; }
  };
  const make = () => {
    const ms = meshes(inst); made = [];
    for (const b of plan.bins) {
      const of = b.of.map(i => ms[i]), a = of[0]; if (of.some(m => !m)) continue; const geos = tint ? b.levels.map(tint) : b.levels, mat = together(b.projected, b.side), mesh = a.isSkinnedMesh ? new THREE.SkinnedMesh(geos[0], mat) : new THREE.Mesh(geos[0], mat);
      mesh.position.copy(a.position); mesh.quaternion.copy(a.quaternion); mesh.scale.copy(a.scale); if (a.isSkinnedMesh) { mesh.bindMode = a.bindMode; mesh.bind(a.skeleton, a.bindMatrix); mesh.boundingSphere = a.boundingSphere?.clone() || new THREE.Sphere(); mesh.frustumCulled = false; }
      mesh.name = 'simple'; mesh.receiveShadow = a.receiveShadow; mesh.castShadow = of.some(m => m.castShadow); mesh.layers.mask = 0; mesh.raycast = () => {}; mesh.userData.detail = mesh.userData.noPortrait = true; a.parent.add(mesh); made.push({ of, mesh, geos }); Warm.add(mesh);
    }
    const mark = new THREE.Group(); mark.name = 'detail'; w.node.add(mark);      // js/vfx.js looks a model over again when this changes: the new meshes light up under a blow, too
    w.stale = true;
  };
  w.detail = (w, world) => {
    if (!world || !view.tol || plan.state !== 'ready' || kept.has(g)) { if (level) show(0); return; }
    if (lims?.tol !== view.tol) lims = Object.assign(limits(plan.errors, view.tol), { tol: view.tol });
    const scale = w.r ? w.pr / w.r : 1, l = pick(level, sizeAt(w.p.x, w.p.y, w.p.z) * scale, lims);
    if (l && !made) { make(); return; }
    if (l && (age < 3 && age++ < 3 || made.some(({ of, mesh }) => !mesh.visible || of.some(m => !m.visible)))) { show(0); return; }      // its shaders first (warm.js); and something is off it that belongs on it
    show(l);
  };
}

// ---------------------------------------------------------------- what only a shadow is seen of
const thin = new Set(); let light = null;      // [{ geo, full, few }]
const SHADOW = 0.016;                    // metres: half a dot of the finest usual shadow map
export function lighter(geo) {
  const a = geo.attributes, n = a.position.count; if (!geo.index || geo.index.count < 900) return;
  const read = (at, size) => { const out = new Float32Array(n * size); if (at) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = at.getComponent(i, k); return out; };
  const part = { pos: read(a.position, 3), nor: new Float32Array(n * 3), col: new Float32Array(n * 4), uv: new Float32Array(n * 2), si: read(a.skinIndex, 4), sw: read(a.skinWeight, 4), idx: Uint32Array.from(geo.index.array) };
  askShadow({ part, error: SHADOW }, r => { if (!r || r.length > geo.index.count * 0.85) return; const t = { geo, full: geo.index, few: new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(r) : r, 1) }; thin.add(t); if (light) swap(t); });
}
function swap(t) { t.geo.dispose(); t.geo.setIndex(light ? t.few : t.full); }
also(() => { const on = view.tol > 0; if (on !== light) { light = on; for (const t of thin) if (t.geo.index !== (on ? t.few : t.full)) swap(t); } });
