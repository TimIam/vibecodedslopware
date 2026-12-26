// Aisle of the Damned: an ordinary tree of the scenery (one of many in an instanced wood) taken out of the wood to be felled:
// the same model on the same spot, sawn through at the height of the axe by the shader, with a cut face made to its trunk.
//
//   takeOut(tree, seed, tier) -> { tree: a group with userData.shake / fell / toward (as js/tree-models.js buildChopTree), stump } or null
//                                while its stretch of country is not built. Both stand at the origin: put them at tree.x, their y, tree.z
//   hide(tree, on)               take it out of the wood, or put it back. It stays out when its tile is built anew (js/scenery-scatter.js)
//   y(tree)                      the ground it stands on
// tree is the zone plan's own (js/solids.js); tree.shown is where the wood draws it: [[InstancedMesh, index]], tree.at the matrix it had.
import * as THREE from 'three';
import { MATS } from './scenery-scatter.js';
import { CUT, feller, ringMat } from './tree-models.js';

const NONE = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), COL = new THREE.Color();
const LEAF = { tree_pine: '#4c7c3c', tree_pine_b: '#3c6a58', tree_pine_snow: '#dfeaf0', tree_birch: '#a4bc4c', tree_willow: '#8aa84a', tree_dead: '#8a7660', tree_burnt: '#3a302c', tree_thorn: '#8a9a50' };

const placeOf = t => { if (t.at) return t.at; const s = t.shown?.[0]; if (!s) return null; s[0].getMatrixAt(s[1], M); return M; };
export const y = t => placeOf(t)?.elements[13] ?? 0;
export function hide(t, on) {
  if (!!t.down === on) return;
  if (on) { const m = placeOf(t); if (!m) return; t.at = m.clone(); }
  t.down = on;
  for (const [im, i] of t.shown || []) { im.setMatrixAt(i, on ? NONE : t.at); im.instanceMatrix.needsUpdate = true; }
  if (!on) t.at = null;
}

// The wood's own material, but only what is above the cut (the log) or under it (the stump)
const sawn = new Map(), GONE = new THREE.MeshBasicMaterial({ visible: false });
function saw(mat, low) {
  const k = mat.uuid + low; if (sawn.has(k)) return sawn.get(k);
  const keep = mat.userData; mat.userData = {}; const m = mat.clone(); mat.userData = keep;
  m.onBeforeCompile = (s, r) => {
    mat.onBeforeCompile.call(mat, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSawY;').replace('#include <project_vertex>', '#include <project_vertex>\n  vSawY = position.y * length(instanceMatrix[1].xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSawY;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (vSawY ${low ? '>' : '<'} ${CUT.toFixed(3)}) discard;`);
  };
  m.customProgramCacheKey = () => mat.customProgramCacheKey.call(mat) + '|saw' + low;
  sawn.set(k, m); return m;
}

// Where the trunk is sawn: its middle and how far it reaches, 20 ways round, from every edge that crosses the cut
const WAYS = 20;
function section(shown, at) {
  const pts = [], s = A.setFromMatrixColumn(at, 1).length(), h = CUT / s, rot = new THREE.Matrix4().copy(at).setPosition(0, 0, 0);
  for (const [im] of shown) {
    const g = im.geometry, p = g.attributes.position, ix = g.index, mats = [].concat(im.material), parts = g.groups.length ? g.groups : [{ start: 0, count: ix ? ix.count : p.count, materialIndex: 0 }];
    for (const part of parts) {
      const m = mats[part.materialIndex || 0]; if (m === MATS.leaf || /^glow_/.test(m.name)) continue;
      for (let i = part.start, end = Math.min(part.start + part.count, ix ? ix.count : p.count); i < end; i += 3) for (let e = 0; e < 3; e++) {
        const a = ix ? ix.getX(i + e) : i + e, b = ix ? ix.getX(i + (e + 1) % 3) : i + (e + 1) % 3, ya = p.getY(a), yb = p.getY(b);
        if ((ya < h) === (yb < h)) continue;
        pts.push(B.fromBufferAttribute(p, a).lerp(C.fromBufferAttribute(p, b), (h - ya) / (yb - ya)).applyMatrix4(rot).clone());
      }
    }
  }
  const stem = pts.filter(p => Math.hypot(p.x, p.z) < 0.75 * Math.max(1, s)), r = new Array(WAYS).fill(0); let cx = 0, cz = 0;
  for (const p of stem) { cx += p.x / stem.length; cz += p.z / stem.length; }
  for (const p of stem) { const k = Math.round((Math.atan2(p.z - cz, p.x - cx) / (Math.PI * 2) + 1) * WAYS) % WAYS; r[k] = Math.max(r[k], Math.hypot(p.x - cx, p.z - cz)); }
  const known = r.filter(Boolean), mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0.2;
  for (let k = 0; k < WAYS; k++) if (!r[k]) { let a = 1, b = 1; while (a < WAYS && !r[(k + WAYS - a) % WAYS]) a++; while (b < WAYS && !r[(k + b) % WAYS]) b++; r[k] = -((r[(k + WAYS - a) % WAYS] || mean) * b + (r[(k + b) % WAYS] || mean) * a) / (a + b); }      // (kept below nought until all are filled, so a guess is never built on a guess)
  return { cx, cz, r: r.map(Math.abs), mean };
}
function face(S, dir) {
  const p = [S.cx, CUT + 0.004 * dir, S.cz], n = [0, dir, 0], uv = [0.5, 0.5], ix = [];
  for (let k = 0; k < WAYS; k++) { const a = k / WAYS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(S.cx + c * S.r[k], CUT + 0.004 * dir, S.cz + s * S.r[k]); n.push(0, dir, 0); uv.push(0.5 + c * 0.48, 0.5 + s * 0.48); const x = 1 + k, y = 1 + (k + 1) % WAYS; ix.push(0, ...(dir > 0 ? [y, x] : [x, y])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}

export function takeOut(t, seed, tier) {
  const at = placeOf(t)?.clone(), shown = t.shown; if (!at || !shown?.length) return null;
  const S = section(shown, at), g = new THREE.Group(), pivot = new THREE.Group(), stump = new THREE.Group(), own = []; g.name = 'felling'; stump.name = 'stump'; g.add(pivot);
  const [x, y0, z] = [at.elements[12], at.elements[13], at.elements[14]]; let top = 0, wide = 0;
  // the copies keep their place in the world in the instance, so wind and bark fall on them as they did in the wood
  const copy = (to, im, i, low) => {
    const mats = [].concat(im.material).map(m => m === MATS.leaf || /^glow_/.test(m.name) ? (low ? GONE : m) : saw(m, low)); if (low && mats.every(m => m === GONE)) return;
    const o = new THREE.InstancedMesh(im.geometry, Array.isArray(im.material) ? mats : mats[0], 1); o.setMatrixAt(0, at);
    if (im.instanceColor) { im.getColorAt(i, COL); o.setColorAt(0, COL); }
    o.position.set(-x, -y0, -z); o.castShadow = im.castShadow && !low; o.receiveShadow = true; if (im.customDepthMaterial) o.customDepthMaterial = im.customDepthMaterial;
    to.add(o); own.push(o);
  };
  const s = A.setFromMatrixColumn(at, 1).length();
  for (const [im, i] of shown) { copy(pivot, im, i, false); copy(g, im, i, true); copy(stump, im, i, true); const q = im.geometry; if (!q.boundingBox) q.computeBoundingBox(); top = Math.max(top, q.boundingBox.max.y * s); wide = Math.max(wide, (q.boundingBox.max.x - q.boundingBox.min.x) * s / 2); }
  const up = face(S, 1), dn = face(S, -1), ring = ringMat(tier), cap = (to, geo) => { const o = new THREE.Mesh(geo, ring); o.receiveShadow = true; to.add(o); return o; };
  const on = cap(g, up), butt = cap(pivot, dn); cap(stump, up); on.visible = butt.visible = false;
  const bits = feller(g, pivot, { cut: new THREE.Vector3(S.cx, CUT, S.cz), rc: S.mean, len: top - CUT, sup: Math.min(1.1, Math.max(S.mean, wide * 0.45)), top }, { seed, tier, leaf: LEAF[t.name] || '#5f8f3c', down: v => { on.visible = butt.visible = v; } });
  own.push(bits);
  return { tree: g, stump, free() { for (const o of own) o.dispose(); up.dispose(); dn.dispose(); } };
}
