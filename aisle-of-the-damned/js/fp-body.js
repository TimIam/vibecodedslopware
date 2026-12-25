// First person: the hero's own arms and weapon.
//
// The hero's model stays where it is, animated as ever; in the world's picture it only throws its shadow (cull.js
// inWorld: any other scene, a portrait or the wardrobe, still shows it whole). What the player sees is a second set of
// meshes in the hero's own paint: his forearms as he wears them, hands with fingers (js/fp-hands.js) and whatever they hold.
// The hands go where the real animation takes them, so every swing, cast and flinch is there, for every class, race and weapon, in
// time with the fight; but each about a place of its own in the picture (HOLD), for nobody sees his hands at his hips. From
// the hand the arm is laid anew: the figure's own forearms lie level, with the elbow behind the hand and as high, which from the eye looks like an elbow
// that points up. Here the elbow is always below the hand and outside it, out of the picture (ELBOW), and the forearm is one straight piece.
// They are drawn in the nearest sliver of the depth range, so no wall ever cuts them, and as through one lens whatever the field of view is.
import * as THREE from 'three';
import { inWorld } from './cull.js';
import { fpHand } from './swim-pose.js';
import { JOINTS, WRIST, bend, unbend, shape, tube } from './fp-hands.js';

const ARM = /^(forearm|hand|finger|thumb|grip)/i;
// Where a hand rests in the picture (metres right of, above and in front of the eye; for a left hand, left of), by what it holds; up: how much higher on
// guard; WALK: how much of the figure's own swing of the arms is left to them; BLOW: where the middle of a blow is
const HOLD = {
  other: [0.40, -0.31, -0.80], free: [0.43, -0.39, -0.80], dagger: [0.40, -0.31, -0.76], shield: [0.54, -0.45, -0.98], clipboard: [0.38, -0.30, -0.76], megaphone: [0.42, -0.35, -0.86],
  staff: [0.46, -0.33, -0.92], shoulder: [0.44, -0.40, -0.98], lute: [0.36, -0.36, -0.86], lantern: [0.44, -0.30, -0.92],
}, UP = 0.05, WALK = 0.45, BLOW = { x: 0.12, y: -0.20, z: -0.84 };
// what is carried over the shoulder stands up through half the picture: at rest it is laid over about the hand that holds it
// (radians: x its head away from you, z over to the outside). A blow is seen as it is
const LAID = { x: -0.5, z: -0.45 };
// the elbow (as HOLD), and the least and the most a held thing may lean along the forearm (cosines): a fist cannot point a blade straight on from its arm
const ELBOW = { x: 0.50, y: -0.74, z: -0.30 }, ALONG = 0.62, ALONG_BLOW = 0.80, ACROSS = -0.35;
const THIN = { megaphone: 1.24, lantern: 1.2, lute: 1.1 };      // a thin handle: the fist closes farther
const LENS = Math.tan(74 * Math.PI / 360);      // the field of view they are laid out for
const DEPTH = 0.08;

// The arms as they are drawn. Each point hangs on one bone of a small skeleton of their own (RIG a side): `fore` the forearm, `grip` what is held,
// `fist` the hand, and the joints of its fingers. A point is kept in the frame of its bone, so nothing here bends or tears where the figure's skin did.
const FORE = 0, GRIP = 1, FIST = 2, RIG = 3 + JOINTS, SLIM = 0.88, SLEEVE = 0.95;
const twig = new WeakMap();      // geometry -> what of it is an arm (null: nothing)
const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3(), bm = new THREE.Matrix4();
const BARE = /skin$/, NAIL = { hearthfolk: [1.25, 1.12, 1.1], mosskin: [0.5, 0.5, 0.42], tuskling: [0.2, 0.17, 0.16], glimmerfae: [1.35, 1.2, 1.5] };
const partOf = m => /^p_/.test(m.name);
// which bone of the small skeleton each point of a mesh hangs on (-1: no arm), and the frames of those bones
const sorted = new WeakMap();
function sort(m) {
  const g = m.geometry; if (sorted.has(g)) return sorted.get(g); const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let out = null;
  if (si && sw && m.skeleton) {
    const sk = m.skeleton, held = partOf(m), of = sk.bones.map(b => { let hand = false; for (let p = b; p?.isBone; p = p.parent) { if (/^(hand|finger|thumb|grip)/i.test(p.name)) hand = true; const r = /^forearm_([LR])$/.exec(p.name); if (r) return { side: r[1] === 'L' ? 0 : 1, hand }; } return null; });
    const n = si.count, at = new Int8Array(n).fill(-1), frames = [], reach = [0.25, 0.25]; let any = false;
    for (let i = 0; i < n; i++) { const w = [0, 0, 0, 0]; let all = 0; for (let k = 0; k < 4; k++) { const o = of[si.getComponent(i, k)], x = sw.getComponent(i, k); if (o) { w[o.side * 2 + (o.hand ? 1 : 0)] += x; all += x; } } if (all <= 0.5) continue; const j = w.indexOf(Math.max(...w)); at[i] = (j >> 1) * RIG + (j & 1 ? (held ? GRIP : FIST) : FORE); any = true; }
    for (let s = 0; s < 2; s++) { const f = of.findIndex(o => o && !o.hand && o.side === s), h = of.findIndex(o => o?.hand && o.side === s); for (const [b, i] of [[FORE, f], [GRIP, h], [FIST, h]]) if (i >= 0) frames[s * RIG + b] = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[i], m.bindMatrix); if (f >= 0 && h >= 0) reach[s] = v3.setFromMatrixPosition(bm.multiplyMatrices(sk.boneInverses[f], bm.copy(sk.boneInverses[h]).invert())).length(); }
    if (any) out = { at, frames, reach };
  }
  sorted.set(g, out); return out;
}
// What the hero has on at the elbow is drawn on from there, as a sleeve of its own: the figure's is a tube of a few points that stops at the elbow
// with a ragged edge. A long one is made anew from the wrist up (what is worn on it stays), a short one or an armoured one gets a turned hem
// over the forearm, and a bare arm just goes on. -> geometry -> [left, right] of what is to be added to it
function sleeves(meshes) {
  const out = new Map(), mid = (a, k = 0.5) => (a.length ? a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))] : 0);
  for (let s = 0; s < 2; s++) {
    let best = null, cuffed = 0; const all = [];
    for (const m of meshes) {
      const o = sort(m), A = m.geometry.attributes; if (!o || !o.frames[s * RIG + FORE]) continue; const L = o.reach[s], pts = [];
      for (let i = 0; i < o.at.length; i++) if (o.at[i] === s * RIG + FORE) { v3.fromBufferAttribute(A.position, i).applyMatrix4(o.frames[s * RIG + FORE]); const u = A.uv ? A.uv.getX(i) : 0; pts.push({ i, z: v3.z / L, r: Math.hypot(v3.x, v3.y) * SLIM, slot: Math.floor(u * 16), trim: A.uv ? A.uv.getY(i) < 0.5 : false }); }
      all.push(...pts.map(p => ({ ...p, m }))); const top = pts.filter(p => p.z > -0.2 && !p.trim); if (top.length < 5) continue;
      const r = mid(top.map(p => p.r)); if (!best || r > best.r) best = { m, r, top, pts, L };
    }
    if (!best) continue; const { m, L, top } = best, A = m.geometry.attributes, slot = mid(top.map(p => p.slot)), own = best.pts.filter(p => p.slot === slot && !p.trim), wrist = own.filter(p => p.z < -0.72), kind = BARE.test(m.material.name) ? 'skin' : /iron|brass|metal/.test(m.material.name) ? 'metal' : 'cloth', long = kind !== 'metal' && wrist.length > 5;
    cuffed = all.filter(p => p.z < -0.7 && (p.m !== m || p.slot !== slot || p.trim)).length > 8; const lum = p => (A.color ? A.color.getX(p.i) * 0.3 + A.color.getY(p.i) * 0.59 + A.color.getZ(p.i) * 0.11 : 1), by = (long ? own.filter(p => p.z < -0.25) : top.filter(p => p.slot === slot)).sort((a, b) => lum(a) - lum(b)), src = by[by.length >> 1].i;
    const re = mid(own.filter(p => p.z > -0.55).map(p => p.r), 0.7) || best.r, rw = long ? mid(wrist.map(p => p.r), 0.6) : re, under = mid(all.filter(p => p.z > -0.45 && p.z < -0.1 && p.r < best.r * 1.35).map(p => p.r), 0.9);
    const hem = kind === 'skin' ? false : !long || !cuffed, from = (long ? -1.0 : kind === 'skin' ? -0.12 : -0.2) * L, big = long ? re : kind === 'skin' ? mid(top.map(p => p.r), 0.5) : Math.max(re, under * 0.97), r = long ? z => (rw + (big - rw) * Math.min(1, Math.max(0, (z / L + 1) / 0.7))) * (kind === 'skin' && z < 0.05 ? 1 + 0.07 * Math.sin(Math.max(0, z / L + 0.85) * 3.3) : 1) : () => big;
    const list = out.get(m.geometry) || [null, null]; list[s] = { from, to: SLEEVE, r, kind, hem, src, slot: long ? slot : -1 }; out.set(m.geometry, list);
  }
  return out;
}
function armsOf(m, race, extra) {
  const g = m.geometry; if (twig.has(g)) return twig.get(g); const o = sort(m); let out = null;
  if (o) {
    const { at } = o, ix = g.index, count = ix ? ix.count : at.length, tris = [], hands = [0, 0], A = g.attributes, add = !partOf(m) && extra.get(g) || [null, null]; for (const b of at) if (b >= 0 && b % RIG === FIST) hands[b >= RIG ? 1 : 0]++;
    const gone = v => { const b = at[v]; if (b < 0 || b % RIG === FIST) return true; const t = b % RIG === FORE && add[b >= RIG ? 1 : 0]; return !!t && t.slot >= 0 && Math.floor(A.uv.getX(v) * 16) === t.slot && A.uv.getY(v) > 0.5; };      // (its own fists stay behind, and a sleeve that is made anew)
    for (let i = 0; i < count; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2; if (!gone(a) && !gone(b) && !gone(c)) tris.push(a, b, c); }
    if (tris.length || hands[0] > 40 || hands[1] > 40 || add[0] || add[1]) out = shaped(m, o, tris, hands, race, add);
  }
  twig.set(g, out); return out;
}
function shaped(m, { at, frames, reach }, tris, hands, race, add) {
  const g = m.geometry, A = g.attributes, bare = BARE.test(m.material.name);
  const P = [], N = [], src = [], bone = [], more = [], put = (p, n, v, b, w = null, look = null) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); src.push(v); bone.push(b); more.push(w && { w, look }); return src.length - 1; }, map = new Map();
  const local = v => { const b = at[v], f = frames[b]; v3.fromBufferAttribute(A.position, v).applyMatrix4(f); n3.fromBufferAttribute(A.normal, v).applyNormalMatrix(nm.getNormalMatrix(f)); if (b % RIG === FORE) { v3.x *= SLIM; v3.y *= SLIM; } };
  const ix = tris.map(v => { let n = map.get(v); if (n == null) { local(v); n = put(v3, n3, v, at[v]); map.set(v, n); } return n; });
  const paint = (v, S, i, lift = 1, by = null) => [0, 1, 2].map(j => Math.min(1, (A.color ? A.color.getComponent(v, j) : 1) * lift * S.shade[i * 3 + j] * (by ? by[j] : 1)));
  add.forEach((t, s) => { if (!t) return; const S = tube({ ...t, s: s ? -1 : 1 }), base = src.length; for (let i = 0; i < S.pos.length / 3; i++) { v3.fromArray(S.pos, i * 3); n3.fromArray(S.nor, i * 3); put(v3, n3, t.src, s * RIG + FORE, [0, 1, 0, 0], { c: paint(t.src, S, i) }); } for (const i of S.index) ix.push(base + i); });
  // the hand (js/fp-hands.js), in the colour of this hero's own
  const made = [];
  for (let s = 0; s < 2; s++) {
    if (hands[s] <= 40) continue; const side = s ? -1 : 1, b0 = s * RIG, L2 = reach[s]; let lo = 9, hi = -9, end = [], first = -1; const c = [0, 0, 0];
    for (let i = 0; i < at.length; i++) if (at[i] === b0 + FIST) { v3.fromBufferAttribute(A.position, i).applyMatrix4(frames[b0 + FIST]); lo = Math.min(lo, v3.y); hi = Math.max(hi, v3.y); if (first < 0) first = i; for (let k = 0; k < 3; k++) c[k] += A.color ? A.color.getComponent(i, k) / hands[s] : 0; }
    for (let i = 0; i < at.length; i++) if (at[i] === b0 + FORE) { v3.fromBufferAttribute(A.position, i).applyMatrix4(frames[b0 + FORE]); if (v3.z < -L2 + 0.04) end.push(Math.hypot(v3.x, v3.y) * SLIM); } end.sort((a, b) => a - b);
    const k = Math.max(0.74, Math.min(1.4, (hi - lo) / 0.15)), metal = /iron|brass|metal/.test(m.material.name), skin = bare || (metal && race === 'brassborn' && A.uv && A.uv.getX(first) < 0.0625), r = end.length ? end[end.length >> 1] : 0, fingers = race === 'tuskling' || race === 'mosskin' ? 3 : 4;
    const S = shape({ s: side, k, fingers, thin: race === 'tuskling' || race === 'brassborn' ? 1.08 : race === 'glimmerfae' ? 0.9 : 1, wrist: skin && bare && r ? Math.min(r * 0.97, 0.046 * k) : 0.027 * k, skin, metal, cuff: !skin, bare });
    const lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, lift = lum < 0.035 ? 1 + 1.1 * (1 - lum / 0.035) : 1, base = src.length, nail = NAIL[race] || NAIL.hearthfolk;      // (black gloves a shade lighter, or the fingers are lost in them)
    for (let i = 0; i < S.trim.length; i++) { v3.fromArray(S.pos, i * 3); n3.fromArray(S.nor, i * 3); put(v3, n3, first, b0 + FIST, [S.bone[i * 2], S.weight[i * 2], S.bone[i * 2 + 1], S.weight[i * 2 + 1]], { c: c.map((x, j) => Math.min(1, x * lift * S.shade[i * 3 + j] * (S.nail[i] ? nail[j] : 1))), trim: S.trim[i] }); }
    for (const i of S.index) ix.push(base + i); made[s] = { k, fingers };
  }
  const n = src.length, out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  for (const [name, a] of Object.entries(A)) { if (/^(position|normal|skinIndex|skinWeight)$/.test(name)) continue; const w = a.itemSize, arr = new Float32Array(n * w); for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) arr[i * w + c] = more[i]?.look && name === 'color' && c < 3 ? more[i].look.c[c] : more[i]?.look && name === 'uv' && c === 1 ? (more[i].look.trim ? 0.25 : 0.75) : a.getComponent(src[i], c); out.setAttribute(name, new THREE.BufferAttribute(arr, w)); }
  const I = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const w = more[i]?.w, b = bone[i]; I[i * 4] = w ? b + w[0] : b; W[i * 4] = w ? w[1] : 1; if (w) { I[i * 4 + 1] = b + w[2]; W[i * 4 + 1] = w[3]; } }
  out.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); out.setIndex(ix); out.userData.hands = made; return out;
}
const inHand = m => { for (let p = m.parent; p; p = p.parent) if (p.isBone && ARM.test(p.name)) return true; return false; };
const shown = (m, top) => { for (let p = m; p && p !== top; p = p.parent) if (!p.visible) return false; return true; };
function onlyShadow(f) { return f.casts === true || !inWorld() ? this.fpCull ? this.fpCull.call(this, f) : true : false; }

// Third person with no room for the camera: the hero is drawn see-through. His materials belong to others too and a transparent twin of
// each would be a new program to wait for, so it is only the way his pixels are laid on: first his depth alone (by a ghost of each part,
// or his far side would show through his near one), then his colours over what is there already, by one constant.
function createFade({ scene, renderer }) {
  const gl = renderer.getContext(), st = renderer.state, ghosts = new THREE.Group(), parts = new Map(); ghosts.name = 'ghosts'; ghosts.matrixAutoUpdate = false; scene.add(ghosts); let alpha = 1, who = null;
  const dark = () => gl.colorMask(false, false, false, false), light = () => gl.colorMask(true, true, true, true);
  const thin = () => { st.setBlending(THREE.NoBlending); if (!inWorld()) return; gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendColor(0, 0, 0, alpha); gl.blendFuncSeparate(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.ZERO, gl.ONE); };
  const solid = () => { gl.disable(gl.BLEND); st.setBlending(THREE.AdditiveBlending); st.setBlending(THREE.NormalBlending); st.setBlending(THREE.NoBlending); };      // (three remembers what it set last: two changes, and it is so again)
  function free(m, k) { m.onBeforeRender = k.before; m.onAfterRender = k.after; m.renderOrder = k.order; k.ghost.removeFromParent(); parts.delete(m); }
  const drop = () => { for (const [m, k] of parts) free(m, k); };
  return {
    get alpha() { return alpha; }, count: () => parts.size,
    set(o, a) {
      if (o !== who) { drop(); who = o; } alpha = a; if (!o || a > 0.995) { alpha = 1; if (parts.size) drop(); return; }
      o.traverse(m => {
        if (!m.isMesh || m.name === 'shadow' || !m.material || Array.isArray(m.material) || m.material.transparent) return; let k = parts.get(m);
        if (k && k.ghost.geometry !== m.geometry) { free(m, k); k = null; }
        if (!k) {
          const g = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, m.material) : new THREE.Mesh(m.geometry, m.material); if (m.isSkinnedMesh) { g.bind(m.skeleton, m.bindMatrix); g.bindMatrixInverse = m.bindMatrixInverse; }
          g.matrixAutoUpdate = g.matrixWorldAutoUpdate = false; g.matrixWorld = m.matrixWorld; g.updateMatrixWorld = () => {}; g.frustumCulled = false; g.raycast = () => {}; g.name = 'ghost'; g.userData.noFlash = true; g.renderOrder = 900; g.onBeforeRender = dark; g.onAfterRender = light; ghosts.add(g);
          k = { ghost: g, before: m.onBeforeRender, after: m.onAfterRender, order: m.renderOrder }; parts.set(m, k); m.onBeforeRender = thin; m.onAfterRender = solid; m.renderOrder = 901;
        }
        k.ghost.material = m.material; k.ghost.visible = shown(m, null);
      });
      for (const [m, k] of parts) if (!m.parent) free(m, k);
    },
  };
}

export function createFpBody({ scene, camera, renderer }) {
  const hands = new THREE.Group(); hands.name = 'hands'; hands.matrixAutoUpdate = false; scene.add(hands);
  const twins = new Map(), hidden = new Set(), lens = new THREE.Matrix4(), K = new THREE.Matrix4(), HALF = new THREE.Matrix4().makeRotationY(Math.PI), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), tilt = new THREE.Euler();
  const turned = new THREE.Matrix4(); const p = new THREE.Vector3(), p2 = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // a side: 0 left, 1 right. rest: what its hand keeps coming back to; at: where it is in the picture; move: from the hero to there
  const sides = ['L', 'R'].map((name, i) => ({ name, i, s: i ? 1 : -1, bone: null, fore: null, rest: new THREE.Vector3(), delta: new THREE.Vector3(), base: new THREE.Vector3(), move: new THREE.Matrix4(), hand: new THREE.Vector3(), wrist: new THREE.Vector3(), elbow: new THREE.Vector3(), w: [1, 0, 0], k: 1, fingers: 4, on: false }));
  let settled = false, hero = null, act = 0, sway = 0, bob = 0, lagX = 0, lagY = 0, yaw0 = 0, pitch0 = 0, rig = null, worn = null;
  const gl = renderer.getContext(), fade = createFade({ scene, renderer }); let thin = 1;
  const before = () => gl.depthRange(0, DEPTH), after = () => gl.depthRange(0, 1);
  // the skeleton of the arms, in the camera's frame
  function rigged() {
    if (rig) return rig; const bones = [], inv = [];
    for (const S of sides) for (let i = 0; i < RIG; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.matrixWorld.makeScale(0, 0, 0); bones.push(b); inv.push(new THREE.Matrix4()); }
    return rig = new THREE.Skeleton(bones, inv);
  }
  function twin(m, race, extra) {
    let t = twins.get(m); const geo = m.isSkinnedMesh ? armsOf(m, race, extra) : m.geometry; if (!geo) return null;
    if (t && t.geometry !== geo) { t.removeFromParent(); t = null; }
    if (!t) {
      if (m.isSkinnedMesh) {
        t = new THREE.SkinnedMesh(geo, m.material); t.bindMode = THREE.DetachedBindMode; t.bind(rigged(), new THREE.Matrix4()); t.boundingSphere = new THREE.Sphere();
        geo.userData.hands?.forEach((h, i) => { const S = sides[i]; S.k = h.k; S.fingers = h.fingers; unbend(h.fingers, -S.s, h.k).forEach((u, j) => rig.boneInverses[i * RIG + FIST + 1 + j].copy(u)); });
      } else { t = new THREE.Mesh(geo, m.material); for (let b = m.parent; b; b = b.parent) { const r = b.isBone && /_([LR])$/.exec(b.name); if (r && ARM.test(b.name)) { t.userData.side = r[1] === 'L' ? 0 : 1; break; } } }
      t.matrixAutoUpdate = t.matrixWorldAutoUpdate = false; t.frustumCulled = false; t.castShadow = false; t.receiveShadow = false; t.renderOrder = m.renderOrder; t.raycast = () => {}; t.name = 'hand'; t.userData.noFlash = true;
      t.onBeforeRender = before; t.onAfterRender = after; twins.set(m, t); hands.add(t);
    }
    return t;
  }
  function restore() { for (const m of hidden) { m.intersectsFrustum = m.fpOwn; m.frustumCulled = m.fpCulled; delete m.fpOwn; delete m.fpCull; delete m.fpCulled; } hidden.clear(); }
  function hide(o) {
    o.traverse(m => {
      if (!(m.isMesh || m.isSprite || m.isPoints || m.isLine) || hidden.has(m) || m.name === 'shadow') return;
      m.fpOwn = m.intersectsFrustum; m.fpCulled = m.frustumCulled; m.fpCull = m.frustumCulled ? m.fpOwn : null; m.frustumCulled = true; m.intersectsFrustum = onlyShadow; hidden.add(m);
    });
    // a part that was taken off since (a new helmet, a loaded weapon) is not ours to keep
    for (const m of hidden) if (!m.parent) hidden.delete(m);
  }
  const drop = () => { for (const t of twins.values()) t.removeFromParent(); twins.clear(); rig?.dispose(); rig = null; hands.visible = false; };

  // one arm: the hand where the animation has it, about its own place; what it holds with it; and from there down to the elbow
  function lay(S, c, first) {
    const { bone, s } = S, st = c.sw?.stowW > 0.5 ? 'free' : c.style?.[S.name] || 'free', free = st === 'free', b0 = S.i * RIG, B = rigged().bones, slow = Math.min(1, first ? 1 : S.dt * 6);
    m4.multiplyMatrices(K, bone.matrixWorld); const sc = Math.hypot(m4.elements[0], m4.elements[1], m4.elements[2]) || 1;
    p.set(0, 0, -0.05 * c.h).applyMatrix4(m4); const h = HOLD[st] || HOLD.other; X.set(h[0] * s, h[1] + UP * c.guardW, h[2]);
    if (first) { S.rest.copy(p); S.base.copy(X); } else { S.base.lerp(X, slow); if (!S.busy) S.rest.lerp(p, Math.min(1, S.dt * 2.2)); }
    S.delta.copy(p).sub(S.rest); const far = S.far = S.delta.length(), other = sides[1 - S.i].far || 0, cast = c.castW || 0, k = act * Math.min(1, far / 0.16) * Math.min(1, (far / Math.max(far, other, 1e-3)) ** 2 * 1.15) * (c.atk < 1 ? 1 : 0.55);      // (a blow is the matter of the hand that moves; the other keeps its place)
    if (far > 0.6) S.delta.multiplyScalar(0.6 / far);
    // about its place (in a blow, about the middle of the picture), with the breath, the step and the lag of a turn
    const walk = bob * (1 - k), ph = c.phase || 0; Z.set(BLOW.x * s, BLOW.y, S.base.z).sub(S.base).multiplyScalar(k);
    S.hand.copy(S.base).add(Z).addScaledVector(S.delta, WALK + (1 - WALK) * k);
    // (never in the player's face: a raised hand is held farther off and to its own side, and the hand that does not strike stays out of the blow's way)
    const still = act * (1 - k); S.hand.y = Math.max(-0.52 + 0.08 * still, Math.min(free ? -0.06 : 0.16, S.hand.y - (st === 'shield' ? 0.10 * still : 0))); const high = Math.max(0, S.hand.y + 0.2);
    S.hand.z = Math.max(-1.35, Math.min(-0.62 - 0.75 * high, S.hand.z)); S.hand.x = s * Math.min(0.75, Math.max((st === 'shield' ? 0.5 : 0.36) * (1 - k), high * 0.75, S.hand.x * s));
    S.hand.x += lagX + Math.sin(ph) * 0.010 * walk; S.hand.y += lagY + Math.sin(sway * 1.6 + S.i * 0.7) * 0.004 - Math.abs(Math.cos(ph)) * 0.014 * walk; S.hand.x *= Math.min(1, camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[0] / 1.35);
    if (c.sw) fpHand(c, S.i, S.hand);      // swimming: the stroke has the hands
    // the elbow, and the way from the hand to it
    X.set(s * Math.max(ELBOW.x + (S.hand.x - S.base.x) * s * 0.35, S.hand.x * s + 0.03), Math.min(ELBOW.y, S.hand.y - 0.32), Math.min(S.hand.z + 0.58, Math.max(ELBOW.z, S.hand.z + 0.24))); d.copy(X).sub(S.hand).normalize();
    // how the thing in it stands: over the shoulder it is laid down, and it never lies along the arm
    q.setFromRotationMatrix(m5.extractRotation(m4)); const l = st === 'shoulder' ? 1 - k : 0; if (l > 0) q.premultiply(q2.setFromEuler(tilt.set(LAID.x * l, 0, LAID.z * s * l)));
    if (!free) { up.set(0, -1, 0).applyQuaternion(q); const t = Math.min(1, Math.max(0, up.z / 0.5, Math.max(Math.min(1, high * 6), k * Math.min(1, Math.max(0, (up.z + 0.65) * 3))) * Math.min(1, Math.max(0, (0.6 - up.y) * 2)))); if (t > 0) { X.set(up.x + (Math.max(up.x * s, 0.05) * s - up.x) * t, up.y + (Math.max(up.y, 0.75) - up.y) * t, Math.min(up.z, 0.35)).normalize(); q.premultiply(q2.setFromUnitVectors(up, X)); } }      // (a blow is drawn back over the shoulder, not through the eye)
    if (!free) { up.set(0, -1, 0).applyQuaternion(q); const e = up.dot(d), lo = -(ALONG + (ALONG_BLOW - ALONG) * k), hi = -ACROSS, to = Math.max(lo, Math.min(hi, e)); if (to !== e) { Y.crossVectors(up, d); if (Y.lengthSq() > 1e-6) q.premultiply(q2.setFromAxisAngle(Y.normalize(), Math.acos(Math.max(-1, Math.min(1, e))) - Math.acos(to))); } }
    // (what is held turns about the middle of the grip: hero -> picture)
    m5.compose(p2.set(0, 0, 0.05 * c.h * sc).applyQuaternion(q).add(S.hand), q, one).scale(X.set(sc, sc, sc)); B[b0 + GRIP].matrixWorld.copy(m5); S.move.copy(m5).multiply(m4.copy(bone.matrixWorld).invert());
    // the fist: round the grip to where the arm comes from; with nothing in it, loose, its back up and out
    if (free) { Z.copy(d); Z.y += 0.34; Z.normalize(); X.set(0.42 * s, 0.86, 0.12); X.addScaledVector(Z, -X.dot(Z)).normalize().multiplyScalar(-s); Y.crossVectors(Z, X); q.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); }
    else { X.set(1, 0, 0).applyQuaternion(q); Z.set(0, 0, 1).applyQuaternion(q); q.multiply(q2.setFromAxisAngle(up.set(0, 1, 0), Math.atan2(d.dot(X), d.dot(Z)))); }
    const F = B[b0 + FIST].matrixWorld.compose(S.hand, q, X.set(sc, sc, sc)), tg = free ? [0, 1 - cast, cast] : [1, 0, 0], fist = free ? (1 - cast) * 0.35 * c.guardW : 0; tg[0] += fist; tg[1] -= fist;
    for (let i = 0; i < 3; i++) S.w[i] += (tg[i] - S.w[i]) * Math.min(1, first ? 1 : S.dt * 11); bend(B, b0 + FIST + 1, F, -s, S.k, S.fingers, S.w, sway, THIN[st]);
    // the forearm: from the wrist straight to the elbow, turned no more than the hand is
    S.wrist.set(0, 0, WRIST * S.k).applyMatrix4(F); const L = (S.fore ? S.fore.length : 0.25) * sc; Z.set(0, 0, 1).applyQuaternion(q); q.premultiply(q2.setFromUnitVectors(Z, d)); S.elbow.copy(S.wrist).addScaledVector(d, L); B[b0 + FORE].matrixWorld.compose(S.elbow, q, X.set(sc, sc, sc));
  }

  return {
    group: hands, get alpha() { return fade.alpha; }, get on() { return hands.visible; }, get hiding() { return hidden.size > 0; }, count: () => { let n = 0; for (const t of twins.values()) if (t.visible) n++; return n; },
    // where the arms are, as the camera sees them (tools/fp-check.mjs)
    get arms() { return sides.map(S => ({ side: S.name, hand: S.hand.toArray(), wrist: S.wrist.toArray(), elbow: S.elbow.toArray() })); },
    // o: the hero's model; gone: leave its body out of the picture; show: draw its hands; alpha: how solid the body is
    update(dt, o, { gone = false, show = false, moving = false, look = null, alpha = 1, snap = false } = {}) {
      thin = snap || o !== hero ? alpha : thin + (alpha - thin) * (1 - Math.exp(-dt * 12)); if (gone) thin = 0; fade.set(o, gone ? 1 : thin > 0.98 && alpha === 1 ? 1 : thin);
      if (o !== hero || !gone) { restore(); if (o !== hero || !show) drop(); if (o !== hero) for (const S of sides) S.bone = null; if (o !== hero) worn = null; hero = o; settled = false; }
      if (!o || !gone) return;
      hide(o);
      const c = o.userData.char; if (!show || !c?.hips) { hands.visible = false; return; }
      hands.visible = true; const S0 = o.scale.x || 1, e = o.userData.ent;
      // hands lag a little behind a turn, breathe, and come into the middle of the picture when they strike
      const busy = c.atk < 1 ? 1 : c.castW > 0.2 ? 0.45 : 0; act += (busy - act) * Math.min(1, dt * (busy > act ? 16 : 7));
      if (look && dt > 0) { const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), k = Math.min(1, dt * 10); lagX += (Math.max(-0.05, Math.min(0.05, wrap(look[0] - yaw0) / dt * 0.012)) - lagX) * k; lagY += (Math.max(-0.04, Math.min(0.04, (look[1] - pitch0) / dt * 0.012)) - lagY) * k; }
      if (look) [yaw0, pitch0] = look;
      sway += dt; bob += ((moving ? 1 : 0) - bob) * Math.min(1, dt * 6);
      o.updateMatrix(); o.updateMatrixWorld(true); camera.updateMatrixWorld();
      K.copy(o.matrixWorld).invert(); K.elements[13] -= (c.lift || 0) / S0; if (c.stf?.on) K.premultiply(turned.makeRotationY(-c.twist)); K.premultiply(m4.makeScale(S0, S0, S0)).premultiply(HALF);      // the hero as the camera would have him, his feet where the eye is
      const wide = Math.tan(camera.fov * Math.PI / 360) / LENS; lens.copy(camera.matrixWorld).multiply(m4.makeScale(wide, wide, 1));
      const race = e?.race || 'hearthfolk', seen = new Set();
      if (!worn) { const body = []; o.traverse(m => { if (m.isSkinnedMesh && m.name !== 'shadow' && m.material && !Array.isArray(m.material) && !partOf(m)) body.push(m); }); worn = sleeves(body); } const extra = worn;
      o.traverse(m => {
        if (!m.isMesh || m.name === 'shadow' || !m.material || Array.isArray(m.material) || m.userData.stowed || !shown(m, o)) return;
        if (!m.isSkinnedMesh && !inHand(m)) return;
        const t = twin(m, race, extra); if (!t) return; seen.add(m); t.material = m.material; t.visible = true;
      });
      for (const S of sides) { if (!S.bone) { S.bone = o.getObjectByName('hand_' + S.name) || null; S.fore = S.bone && { length: S.bone.position.length() }; } S.dt = dt; S.busy = busy; if (S.bone) lay(S, c, !settled); }
      settled = true;
      for (const [m, t] of twins) if (!seen.has(m)) { if (m.parent) t.visible = false; else { t.removeFromParent(); twins.delete(m); } } else if (t.isSkinnedMesh) t.matrixWorld.copy(lens); else t.matrixWorld.multiplyMatrices(lens, sides[t.userData.side ?? 1].move).multiply(m.matrixWorld);
    },
  };
}
