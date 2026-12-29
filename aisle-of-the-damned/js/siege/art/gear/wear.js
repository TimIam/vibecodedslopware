// Armour and jewellery with their own look: rigid parts that ride on a hero's bones. A piece lists them instead of a build:
//   wear: [{ on: 'head', at: [0, 0, 0], fit: true, build(k) { ... } }, { on: 'forearm_L', ... }]
// A part is modelled in the bone's own frame turned the kit's way: +X the hero's left, +Y up, +Z the way he faces, the joint at the
// origin, at the size of the Shift Lead (BODY). It is widened or narrowed to whoever wears it. A part on a left limb is mirrored on
// the right one; single: true keeps it to the left and single: 'right' puts it, mirrored, on the right only (a ring goes to the other hand
// from the second ring slot).
import * as THREE from 'three';
import { siegeModel, farPaint, fadeAlong } from './kit.js';

// Where the bones stand on the Shift Lead, and how far the body reaches from each, in metres at build 1: [half width, front, back].
export const BODY = {
  head: { at: [0, 1.53, 0], r: [0.16, 0.18, 0.19] }, chest: { at: [0, 1.17, 0], r: [0.25, 0.21, 0.14] }, spine: { at: [0, 1, 0], r: [0.18, 0.19, 0.17] }, hips: { at: [0, 0.88, 0], r: [0.19, 0.17, 0.15] },
  upperarm_L: { at: [0.33, 1.39, 0], r: [0.1, 0.1, 0.1] }, forearm_L: { at: [0.33, 1.12, 0], r: [0.09, 0.09, 0.09] }, hand_L: { at: [0.33, 0.87, 0], r: [0.05, 0.07, 0.06] },
  thigh_L: { at: [0.11, 0.82, 0], r: [0.12, 0.12, 0.13] }, shin_L: { at: [0.11, 0.43, 0], r: [0.11, 0.12, 0.13] }, foot_L: { at: [0.11, 0.09, 0], r: [0.08, 0.25, 0.1] },
};
const UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);      // the kit's frame -> a bone's (Y behind, Z up)
const part = (piece, i) => siegeModel({ id: piece.id + '#' + i, build: piece.wear[i].build });
const SMALL = new Set(['neck', 'ring', 'trinket']);      // not drawn on one of a crowd
const LIMIT = { head: [0.95, 1.3], hips: [0.8, 1.35] };      // hair, and what hangs at a belt, are not the body
const LEG = { thigh_L: ['shin_L', 0.39], shin_L: ['foot_L', 0.34] };
const clampTo = (x, a, b) => Math.min(b, Math.max(a, x));

// How far the body reaches from each bone (nine tenths of its points: an ear or a horn is not a wider head). Once a model.
const bodies = new WeakMap();      // by the model's own geometry: every race of a class is its own model, and all its heroes share it
export function reach(inst, h) {
  let key; inst.traverse(m => { if (!key && m.isSkinnedMesh) key = m.geometry; });
  if (!key || bodies.has(key)) return bodies.get(key) || {};
  const pts = {}, v = new THREE.Vector3();
  inst.traverse(m => {
    if (!m.isSkinnedMesh || /^p_/.test(m.name)) return;
    const P = m.geometry.attributes.position, I = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, S = m.skeleton;
    for (let i = 0; i < P.count; i++) {
      let k = 0; for (let j = 1; j < 4; j++) if (W.getComponent(i, j) > W.getComponent(i, k)) k = j;
      const n = I.getComponent(i, k), name = S.bones[n].name; if (!BODY[name]) continue;
      v.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix).applyMatrix4(S.boneInverses[n]).divideScalar(h); if (name === 'hips' && v.z < -0.14) continue;      // a robe's hem is no hip
      (pts[name] ||= [[], [], []])[0].push(Math.abs(v.x)); pts[name][v.y < 0 ? 1 : 2].push(Math.abs(v.y));
    }
  });
  const out = {}; for (const n in pts) out[n] = pts[n].map(a => a.sort((x, y) => x - y)[Math.floor(a.length * 0.9)] || 0);
  if (out.hips && out.spine) out.hips[0] = Math.min(out.hips[0], out.spine[0] * 1.1);      // holsters, keys and pouches hang wider than the hips
  bodies.set(key, out); return out;
}

// A trinket hangs in front of the siege belt or skirt worn over the same hips, however far that stands out: measured with a few rays
// from the front, once, on the first frame the hero is really drawn (a dress() makes new parts, so new gear is measured anew).
function hangOver(holder, bone, h, animate) {
  let done = false; const ray = new THREE.Raycaster(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return (...args) => {
    if (!done) {
      bone.updateWorldMatrix(true, true);
      if (Math.abs(holder.matrixWorld.determinant()) > 1e-12) {
        done = true; const over = bone.children.filter(c => c !== holder && c.userData.siege), at = holder.position;
        const front = () => {
          let far = -Infinity;
          for (const dx of [-0.07, 0, 0.07]) for (const dz of [-0.09, -0.03, 0.03, 0.08]) {
            bone.localToWorld(a.set(at.x + dx * h, -0.9 * h, at.z + dz * h)); bone.localToWorld(b.set(at.x + dx * h, 0, at.z + dz * h));
            ray.set(a, b.sub(a).normalize()); const hit = ray.intersectObjects(over, true)[0]; if (hit) far = Math.max(far, -bone.worldToLocal(hit.point.clone()).y);
          }
          return far;
        };
        if (over.length) {
          let f = front(); if (f > -at.y + 0.08 * h) { at.x += 0.1 * h; f = front(); }      // something as big as a boar's head: beside it, not on its nose
          if (f > -at.y - 0.02 * h) at.y = -Math.min(f + 0.02 * h, -at.y + 0.22 * h);
        }
      }
    }
    animate(...args);
  };
}

/** Puts a piece on. -> [{ node, animate }], each already under its bone. */
export function wearSiege(inst, piece, { h, slot }) {
  const body = reach(inst, h), out = [];
  piece.wear.forEach((w, i) => {
    const left = /_L$/.test(w.on), sides = !left ? [w.on] : w.single ? [w.single === 'right' || slot === 'ring_2' ? w.on.replace('_L', '_R') : w.on] : [w.on, w.on.replace('_L', '_R')];
    for (const on of sides) {
      const bone = inst.getObjectByName(on); if (!bone) continue;
      const m = part(piece, i), side = /_R$/.test(on) ? -1 : 1, r = BODY[w.on].r, b = body[w.on] || r;
      let sx = 1, sy = 1, sz = 1, front = 0;
      if (w.fit !== false && LEG[w.on]) { const [next, long] = LEG[w.on]; sy = clampTo(Math.abs(inst.getObjectByName(next)?.position.z || long * h) / (long * h), 0.6, 1.1); }      // a brassborn's legs are short
      if (w.fit !== false) { const [lo, hi] = LIMIT[w.on] || [0.7, 1.45]; sx = clampTo(b[0] / r[0], lo, hi); sz = clampTo((b[1] + b[2]) / (r[1] + r[2]), lo, hi); front = b[1] - r[1] * sz; }
      const holder = new THREE.Group(), [x, y, z] = w.at || [0, 0, 0]; holder.add(m.node);
      holder.quaternion.copy(UP); holder.scale.set(side * sx * h, sy * h, sz * h);
      holder.position.set(side * x * sx * h, -(z * sz + front) * h, y * sy * h);
      bone.add(holder); holder.userData.siege = true;
      out.push({ node: holder, animate: piece.slot === 'trinket' ? hangOver(holder, bone, h, m.animate) : m.animate, far: SMALL.has(piece.slot) ? null : m.far, paint: m.paint, inner: m.node });
    }
  });
  return out;
}

/** All of it as one simple mesh on the hero's own bones, for one of a crowd (js/simple.js), or null until every shape is made.
 *  worn: what wearSiege gave. -> { mesh, follow() }; the caller hides the parts themselves. */
export function crowdWear(inst, worn) {
  const parts = worn.filter(w => w.far && w.node.parent), shapes = parts.map(w => w.far()); if (!parts.length || shapes.some(g => !g)) return null;
  let skin; inst.traverse(m => { if (!skin && m.isSkinnedMesh) skin = m; }); if (!skin) return null;
  const { skeleton, bindMatrix } = skin, undo = bindMatrix.clone().invert(), n = shapes.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(); let o = 0;
  parts.forEach((w, k) => {
    const g = shapes[k], b = skeleton.bones.indexOf(w.node.parent); if (b < 0) return;
    w.node.updateMatrix(); w.inner.updateMatrix();
    M.copy(undo).multiply(skeleton.boneInverses[b].clone().invert()).multiply(w.node.matrix).multiply(w.inner.matrix); N.getNormalMatrix(M);
    const flip = M.determinant() < 0, P = g.attributes.position, Q = g.attributes.normal, C = g.attributes.color;
    for (let i = 0; i < P.count; i++) {
      const j = flip ? i - i % 3 + [0, 2, 1][i % 3] : i;      // the mirrored side is turned the right way out again
      v.fromBufferAttribute(P, j).applyMatrix4(M).toArray(pos, o * 3); v.fromBufferAttribute(Q, j).applyMatrix3(N).normalize().toArray(nor, o * 3); v.fromBufferAttribute(C, j).toArray(col, o * 3); si[o * 4] = b; sw[o * 4] = 1; o++;
    }
  });
  const geo = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['skinIndex', si, 4], ['skinWeight', sw, 4]]) geo.setAttribute(name, new THREE.BufferAttribute(a, size));
  geo.setDrawRange(0, o); const mesh = new THREE.SkinnedMesh(geo, farPaint()); mesh.bind(skeleton, bindMatrix); mesh.name = 'simple'; mesh.castShadow = true; mesh.frustumCulled = false; mesh.raycast = () => { }; mesh.userData.noFlash = mesh.userData.noPortrait = true;
  (skin.parent || inst).add(mesh);
  return { mesh, follow: () => fadeAlong(mesh.material, parts[0].paint()), drop() { mesh.parent?.remove(mesh); geo.dispose(); mesh.material.dispose(); } };
}

/** The whole piece standing by itself, for pictures: every part where it sits on the Shift Lead. */
export function standModel(piece) {
  const node = new THREE.Group(), all = []; let tris = 0;
  piece.wear.forEach((w, i) => { for (const side of /_L$/.test(w.on) ? w.single === 'right' ? [-1] : w.single ? [1] : [1, -1] : [1]) {
    const m = part(piece, i), at = BODY[w.on].at, [x, y, z] = w.at || [0, 0, 0]; m.node.scale.x = side; m.node.position.set(side * (at[0] + x), at[1] + y, at[2] + z);
    if (piece.wear.length === 1) m.node.position.x = side * Math.min(at[0] + x, BODY[w.on].r[0] * 1.5);      // a pair stands close together
    node.add(m.node); all.push(m); tris += m.tris;
  } });
  if (piece.wear.every(w => /_L$/.test(w.on) && !w.single)) {      // wide pairs (boots, mitts) stand beside each other, not in each other
    const left = new THREE.Box3(); node.children.forEach(n => { if (n.scale.x > 0) left.expandByObject(n); });
    if (left.min.x < 0.02) node.children.forEach(n => { n.position.x += n.scale.x * (0.02 - left.min.x); });
  }
  return { node, tris, animate(...a) { for (const m of all) m.animate(...a); } };
}
