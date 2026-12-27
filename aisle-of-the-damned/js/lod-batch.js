// What fills a town (scenery-kit.js batcher: one BatchedMesh for each material): simpler shapes for what is small on the
// screen, in the same draw, and one shape for the whole of each thing's shadow, at every distance the same, in one draw for
// everything solid. The shapes come from the worker some moments after the town stands; until then all is as it was built.
//
//   refine({ group, built, models, plain, matrixOf })      batcher.build()
//     built    [{ material, cast, glow, depth, geos: Map(geometry -> number in the batch), items: [handle], mesh }]
//     models   [{ parts, handles, it }]       what add() was given, and the handles of its parts
//     plain    geometry -> the same in the layout all of a batch have
import * as THREE from 'three';
import { ask, geometryOf, groupsOf, view, sizeAt, also } from './lod.js';
import { limits, pick, errorsOf } from './lod-rules.js';
import { MATS } from './scenery-scatter.js';
import { castMat } from './lod-models.js';

const LEAST = 120, SHADOW = 0.02, live = new Set();
const trisOf = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
const known = new WeakMap();                 // geometry -> Promise of its two simpler shapes ([] = it has none): the next town wants the same ones
const simpler = (g, m) => known.get(g) || known.set(g, new Promise(res => {
  const leaf = m === MATS.leaf; if (trisOf(g) < LEAST || m.alphaTest > 0 && !leaf || m.transparent) return res([]);
  if (!g.boundingSphere) g.computeBoundingSphere(); const errors = errorsOf(g.boundingSphere.radius), [q] = groupsOf(g, [m]); q.leaf = leaf; q.tint = null;
  ask({ groups: [q], levels: [{ error: errors[0], cards: 0.6, least: 88, heart: 0.6 }, { error: errors[1], cards: 0.36, least: 72, heart: 1, flat: true }] }, r => res(!r ? [] : Object.assign(r.levels.map(l => { const o = geometryOf(l); o.clearGroups(); return o; }), { errors })));
})).get(g);
const casts = new WeakMap();                 // the parts of a model -> Promise of the shape of its shadow, or null
const castOf = (parts, solid) => casts.get(parts) || casts.set(parts, new Promise(res => {
  const groups = solid.map(p => ({ ...groupsOf(p.geometry, [p.material])[0], leaf: false, tint: null })); if (!groups.length) return res(null);
  ask({ groups, levels: [{ error: SHADOW, merge: 'one' }] }, r => { if (!r) return res(null); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.levels[0].pos, 3)); g.setIndex(new THREE.BufferAttribute(r.levels[0].idx, 1)); res(g); });
})).get(parts);
export const castsPlain = b => b.cast && !b.glow && !b.depth && !(b.material.alphaTest > 0) && !b.material.transparent;

export function refine({ group, built, models, plain, matrixOf }) {
  const T = { group, seen: false, gone: false, todo: [], items: [], shades: [], on: null, key: '' }; live.add(T);
  for (const b of built) {
    const list = [...b.geos.keys()];
    if (!b.glow) Promise.all(list.map(g => simpler(g, b.material))).then(got => {
      if (T.gone || !got.some(s => s.length)) return;
      T.todo.push(() => {
        const add = got.map((s, i) => { const before = trisOf(list[i]); return s.length && trisOf(s[1]) < before * 0.8 ? s.map(plain) : null; }), few = add.filter(Boolean).flat(); if (!few.length) return;
        const m = b.mesh; m.setGeometrySize(m._maxVertexCount + few.reduce((n, g) => n + g.attributes.position.count, 0), m._maxIndexCount + few.reduce((n, g) => n + g.index.count, 0));
        const ids = new Map(); add.forEach((s, i) => { if (s) ids.set(list[i], { ids: [b.geos.get(list[i]), ...s.map(g => m.addGeometry(g))], errors: got[i].errors }); });
        for (const h of b.items) { const s = ids.get(h.g); if (s) T.items.push({ h, m, ids: s.ids, errors: s.errors, lims: null, level: 0, drawn: false, x: h.it.x, z: h.it.z, size: Math.max(h.it.sx ?? 1, h.it.sy ?? 1, h.it.sz ?? 1), y: (h.it.y || 0) + h.g.boundingSphere.center.y }); }
        T.key = '';
      });
    });
  }
  // ---- shadows: each thing's solid parts are one shape
  const all = models.map(q => ({ q, solid: q.parts.map((p, i) => [p, q.handles[i]]).filter(([, h]) => castsPlain(h.b)) })).filter(q => q.solid.length), kinds = [...new Set(all.map(t => t.q.parts))];
  if (all.length) Promise.all(kinds.map(parts => castOf(parts, all.find(t => t.q.parts === parts).solid.map(s => s[0])))).then(shapes => {
    if (T.gone || shapes.some(s => !s)) return;
    T.todo.push(() => {      // (which faces three draws into a shadow map: the far ones, of cloth both)
      for (const side of [THREE.BackSide, THREE.DoubleSide]) {
        const list = all.filter(t => (t.solid.some(([p]) => p.material.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.BackSide) === side); if (!list.length) continue;
        const use = kinds.map((k, i) => [k, shapes[i]]).filter(([k]) => list.some(t => t.q.parts === k)), m = new THREE.BatchedMesh(list.length, use.reduce((n, [, g]) => n + g.attributes.position.count, 0), use.reduce((n, [, g]) => n + g.index.count, 0), castMat(side)), ids = new Map(use.map(([k, g]) => [k, m.addGeometry(g)]));
        for (const t of list) { t.h = t.solid[0][1]; t.m = m; t.id = m.addInstance(ids.get(t.q.parts)); m.setMatrixAt(t.id, matrixOf(t.q.it)); t.on = true; }
        m.sortObjects = m.perObjectFrustumCulled = false; m.frustumCulled = true; m.intersectsFrustum = f => f.casts === true; m.castShadow = true; m.receiveShadow = false; m.name = 'shadow'; m.raycast = () => {}; m.userData.noFlash = m.userData.noPortrait = true; m.userData.lodOf = 'batch'; group.add(m); T.shades.push(m);
      }
      T.throwers = all; T.plain = built.filter(castsPlain); T.on = null;
    });
  });
}
function frame(T, scene) {
  let top = T.group; while (top.parent) top = top.parent;
  if (top !== scene) { if (T.seen) { T.gone = true; live.delete(T); } return; }      // (scenery.js begin() frees what the group holds)
  T.seen = true; if (T.todo.length) T.todo.shift()();      // one batch a frame grows: it goes up to the card again as a whole
  const on = view.tol > 0;
  if (T.shades.length) { if (on !== T.on) { T.on = on; for (const m of T.shades) m.castShadow = on; for (const b of T.plain) b.mesh.castShadow = !on; } if (on) for (const t of T.throwers) if (t.on !== t.h.drawn) t.m.setVisibleAt(t.id, t.on = t.h.drawn); }
  const key = view.tol + ',' + view.sharp.toFixed(1) + (view.lens ? ',' + view.eye.x.toFixed(1) + ',' + view.eye.y.toFixed(1) + ',' + view.eye.z.toFixed(1) : ''); const moved = key !== T.key, tol = view.tol !== T.tol; T.key = key; T.tol = view.tol;
  for (const q of T.items) {
    const d = q.h.drawn; if (!moved && d === q.drawn) continue; q.drawn = d; if (!d) continue;
    if (tol) q.lims = null; const l = on ? pick(q.level, sizeAt(q.x, q.y, q.z) * q.size, q.lims ||= limits(q.errors, view.tol)) : 0; if (l !== q.level) q.m.setGeometryIdAt(q.h.id, q.ids[q.level = l]);
  }
}
also(scene => { for (const T of live) frame(T, scene); });
export const stats = () => ({ towns: live.size, items: [...live].reduce((n, T) => n + T.items.length, 0), simple: [...live].reduce((n, T) => n + T.items.filter(q => q.level).length, 0) });
