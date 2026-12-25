// First person: the hero's own hands and weapon.
//
// The hero's model stays where it is, animated as ever; in the world's picture it only throws its shadow (cull.js
// inWorld: any other scene, a portrait or the wardrobe, still shows it whole). What the player sees is a second set of
// meshes that share its skeleton and its paint: the triangles of the forearms and hands, and whatever the hands hold.
// So every swing, cast and flinch of the real animation is there, for every class, race and weapon, in time with the
// fight. They are drawn from the hero's own frame straight into the camera's, moved so that the weapon hand rests low on
// the right of the picture (nobody sees his hands at his hips), in the nearest sliver of the depth range so no wall ever cuts them.
import * as THREE from 'three';
import { inWorld } from './cull.js';

const ARM = /^(forearm|hand|finger|thumb|grip)/i;
// where the hands rest in the picture (metres right of, above and in front of the eye), whatever the pose of the class; how
// much of the walk's swing is left to them; and where the middle of a blow is
const REST = { x: 0.31, y: -0.35, z: -0.82 }, WALK = 0.45, BLOW = { x: 0.10, y: -0.20, z: -0.84 };
// a big weapon is held farther out, so that it does not fill the picture (metres, for one that reaches 1.4 m from the hand)
const FAR = { x: 0.06, y: -0.10, z: -0.42 };
// what is carried over the shoulder stands up through half the picture: at rest it is laid over about the hand that holds it
// (radians: x its head away from you, z over to the right) and held a little lower. A blow is seen as it is
const LAID = { x: -0.5, z: -0.45, right: 0.05, down: 0.1 };
const DEPTH = 0.08;

const arms = new WeakMap();      // geometry -> its arms alone (the same vertices, fewer triangles), or null
function armsOf(m) {
  const g = m.geometry; if (arms.has(g)) return arms.get(g);
  let out = null; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  if (si && sw && m.skeleton) {
    const ok = m.skeleton.bones.map(b => { for (let p = b; p?.isBone; p = p.parent) if (ARM.test(p.name)) return true; return false; });
    const at = new Uint8Array(si.count); for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (ok[si.getComponent(i, k)]) w += sw.getComponent(i, k); at[i] = w > 0.5 ? 1 : 0; }
    const ix = g.index, n = ix ? ix.count : si.count, keep = [];
    for (let i = 0; i < n; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2; if (at[a] && at[b] && at[c]) keep.push(a, b, c); }
    if (keep.length) out = sleeved(m, keep);
  }
  arms.set(g, out); return out;
}
// The arms end at the elbow, and from the eye you would look into the open sleeve: the rim there is drawn on,
// down out of the picture, hung on two bones of its own (ELBOW: where they are from the elbow, as the camera sees it).
const ELBOW = { x: 0.16, y: -1.05, z: 0.26 };
function sleeved(m, tris) {
  const g = m.geometry, map = new Map(), src = [], ix = tris.map(v => { let n = map.get(v); if (n == null) { n = src.length; map.set(v, n); src.push(v); } return n; });
  const pos = g.attributes.position, P = src.map(v => new THREE.Vector3().fromBufferAttribute(pos, v)), back = m.bindMatrix.clone().invert();
  const key = P.map(p => Math.round(p.x * 4e3) + ',' + Math.round(p.y * 4e3) + ',' + Math.round(p.z * 4e3)), edges = new Map();
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = ix[i + k], b = ix[i + (k + 1) % 3], id = key[a] < key[b] ? key[a] + '|' + key[b] : key[b] + '|' + key[a], e = edges.get(id); if (e) e.n++; else edges.set(id, { n: 1, a, b }); }
  const sides = ['L', 'R'].map(s => { const at = n => { const i = m.skeleton.bones.findIndex(b => b.name === n + '_' + s); return i < 0 ? null : [i, new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert()).applyMatrix4(back)]; }, e = at('forearm'), h = at('hand'); return e && h ? { bone: m.skeleton.bones.length + (s === 'L' ? 0 : 1), from: e[1], way: e[1].clone().sub(h[1]) } : null; }).filter(Boolean);
  const more = new Map(), add = (v, s) => { const id = v + '/' + s.bone; let n = more.get(id); if (!n) { n = { v, s, at: src.length + more.size }; more.set(id, n); } return n.at; };
  for (const e of edges.values()) {
    if (e.n !== 1) continue; const mid = P[e.a].clone().add(P[e.b]).multiplyScalar(0.5);
    for (const s of sides) { const l2 = s.way.lengthSq(), t = mid.clone().sub(s.from).dot(s.way) / l2; if (t < -0.45 || mid.distanceToSquared(s.from) > l2) continue; const a2 = add(e.a, s), b2 = add(e.b, s); ix.push(e.b, e.a, a2, e.b, a2, b2); break; }
  }
  const out = new THREE.BufferGeometry(), extra = [...more.values()], n = src.length + extra.length;
  for (const [k, a] of Object.entries(g.attributes)) {
    const w = a.itemSize, arr = k === 'skinIndex' ? new Uint16Array(n * w) : new Float32Array(n * w);
    const put = (to, v) => { for (let c = 0; c < w; c++) arr[to * w + c] = a.getComponent(v, c); }; src.forEach((v, i) => put(i, v)); for (const x of extra) put(x.at, src[x.v]);
    if (k === 'skinIndex') for (const x of extra) arr[x.at * w] = x.s.bone;
    if (k === 'skinWeight') for (const x of extra) for (let c = 0; c < w; c++) arr[x.at * w + c] = c ? 0 : 1;
    out.setAttribute(k, new THREE.BufferAttribute(arr, w));
  }
  out.setIndex(ix); return out;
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
  const twins = new Map(), bones = new WeakMap(), long = new Map(), hidden = new Set(), frame = new THREE.Matrix4(), inv = new THREE.Matrix4(), rot = new THREE.Matrix4().makeRotationY(Math.PI), T = new THREE.Matrix4(), m4 = new THREE.Matrix4(), lay = new THREE.Matrix4(), back = new THREE.Matrix4(), m5 = new THREE.Matrix4(), grip = new THREE.Vector3(), tilt = new THREE.Euler();
  const p = new THREE.Vector3(), p2 = new THREE.Vector3(), rest = new THREE.Vector3(), off = new THREE.Vector3(); let settled = false, big = 0, reach = 0;
  let hero = null, act = 0, sway = 0, bob = 0, last = null, lagX = 0, lagY = 0, yaw0 = 0, pitch0 = 0;
  const gl = renderer.getContext(), fade = createFade({ scene, renderer }); let thin = 1;
  const before = () => gl.depthRange(0, DEPTH), after = () => gl.depthRange(0, 1);
  function longer(sk) {
    let l = long.get(sk); if (l) return l;
    const ends = ['L', 'R'].map(s => { const i = sk.bones.findIndex(b => b.name === 'forearm_' + s), b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; b.name = 'end_' + s; return { b, of: sk.bones[i], inv: sk.boneInverses[i] || new THREE.Matrix4(), side: s === 'L' ? -1 : 1 }; });
    // the arms by copies of their bones: the one that carries nothing stays where it was when the other is laid over
    const arms = [], own = sk.bones.map(b => { let s = 0; for (let p = b; p?.isBone; p = p.parent) if (/^forearm_[LR]$/.test(p.name)) { s = p.name.endsWith('L') ? -1 : 1; break; } if (!s) return b; const c = new THREE.Bone(); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.name = b.name; arms.push({ b: c, of: b, side: s }); return c; });
    l = new THREE.Skeleton([...own, ends[0].b, ends[1].b], [...sk.boneInverses, ends[0].inv, ends[1].inv]); l.ends = ends; l.arms = arms; long.set(sk, l); return l;
  }
  function twin(m) {
    let t = twins.get(m); const geo = m.isSkinnedMesh ? armsOf(m) : m.geometry; if (!geo) return null;
    if (t && t.geometry !== geo) { t.removeFromParent(); t = null; }
    if (!t) {
      if (m.isSkinnedMesh) { t = new THREE.SkinnedMesh(geo, m.material); t.bindMode = THREE.DetachedBindMode; t.bind(longer(m.skeleton), m.bindMatrix); t.bindMatrixInverse.identity(); t.boundingSphere = new THREE.Sphere(); }      // the bones are in the world already: only `frame` is left to apply
      else t = new THREE.Mesh(geo, m.material);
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
  const drop = () => { for (const t of twins.values()) t.removeFromParent(); twins.clear(); for (const l of long.values()) l.dispose(); long.clear(); hands.visible = false; };

  return {
    group: hands, get alpha() { return fade.alpha; }, get on() { return hands.visible; }, get hiding() { return hidden.size > 0; }, count: () => { let n = 0; for (const t of twins.values()) if (t.visible) n++; return n; },
    // o: the hero's model; gone: leave its body out of the picture; show: draw its hands; alpha: how solid the body is
    update(dt, o, { gone = false, show = false, moving = false, look = null, alpha = 1, snap = false } = {}) {
      thin = snap || o !== hero ? alpha : thin + (alpha - thin) * (1 - Math.exp(-dt * 12)); if (gone) thin = 0; fade.set(o, gone ? 1 : thin > 0.98 && alpha === 1 ? 1 : thin);
      if (o !== hero || !gone) { restore(); if (o !== hero || !show) drop(); hero = o; settled = false; }
      if (!o || !gone) return;
      hide(o);
      const c = o.userData.char; if (!show || !c?.hips) { hands.visible = false; return; }
      hands.visible = true; const S = o.scale.x || 1;
      // hands lag a little behind a turn, breathe, and come down into the picture when they strike
      const e = o.userData.ent, busy = (c.atk < 1 ? 1 : 0) || (e?.casting ? 0.6 : 0); act += (busy - act) * Math.min(1, dt * (busy > act ? 16 : 7));
      if (look && dt > 0) { const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), k = Math.min(1, dt * 10); lagX += (Math.max(-0.05, Math.min(0.05, wrap(look[0] - yaw0) / dt * 0.012)) - lagX) * k; lagY += (Math.max(-0.04, Math.min(0.04, (look[1] - pitch0) / dt * 0.012)) - lagY) * k; }
      if (look) [yaw0, pitch0] = look;
      sway += dt; bob += ((moving ? 1 : 0) - bob) * Math.min(1, dt * 6);
      o.updateMatrix(); o.updateMatrixWorld(true); camera.updateMatrixWorld();
      inv.copy(o.matrixWorld).invert(); inv.elements[13] -= (c.lift || 0) / S; m4.makeScale(S, S, S);
      // the weapon hand seen from the hero, as the camera would have it; its rest is what it keeps coming back to
      const hand = c.style?.R === 'free' && c.style.L && c.style.L !== 'free' ? 'L' : 'R', bone = (bones.get(o) || bones.set(o, { R: o.getObjectByName('hand_R'), L: o.getObjectByName('hand_L') }).get(o))[hand];
      if (bone) {
        p.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inv).multiplyScalar(S).applyMatrix4(rot); grip.copy(p);
        if (!settled) { rest.copy(p); settled = true; } else if (!busy) rest.lerp(p, Math.min(1, dt * 2.2));
        const s = hand === 'L' ? -1 : 1, k = act, w = (1 - WALK) * (1 - k); big += (Math.max(0, Math.min(1, (reach - 0.55) / 0.85)) - big) * Math.min(1, dt * 6 || 1);
        off.set((REST.x + (BLOW.x - REST.x) * k) * s, (REST.y - (c.style?.L === 'shield' ? 0.07 : 0)) * (1 - k) + BLOW.y * k, REST.z + (BLOW.z - REST.z) * k).add(p2.set(FAR.x * s * (1 - k), FAR.y * (1 - k * 0.5), FAR.z * (1 - k * 0.35)).multiplyScalar(big)).sub(rest).addScaledVector(p.sub(rest), -w);
        const l = c.style?.[hand] === 'shoulder' ? 1 - k : 0; off.x += LAID.right * s * l; off.y -= LAID.down * l; grip.add(off); lay.makeRotationFromEuler(tilt.set(LAID.x * l, 0, LAID.z * s * l)); lay.setPosition(p2.copy(grip).applyMatrix4(lay).negate().add(grip));
      } else lay.identity();
      T.makeTranslation(off.x + lagX, off.y + lagY + Math.sin(sway * 1.6) * 0.004, off.z).premultiply(lay).multiply(rot);
      frame.copy(camera.matrixWorld).multiply(T).multiply(m4).multiply(inv);
      // (off the laid frame and onto the plain one: frame = camera * lay * F, so what must not lie goes by frame^-1 * camera * F)
      back.copy(camera.matrixWorld).multiply(m5.copy(lay).invert()).multiply(m5.copy(camera.matrixWorld).invert()).multiply(frame).premultiply(m5.copy(frame).invert()); const load = c.style?.L === 'shoulder' ? -1 : 1;
      const seen = new Set(); reach = 0;
      o.traverse(m => {
        if (!m.isMesh || m.name === 'shadow' || !m.material || Array.isArray(m.material) || !shown(m, o)) return;
        if (!m.isSkinnedMesh && !inHand(m)) return;
        const t = twin(m); if (!t) return;
        seen.add(m); t.material = m.material; t.visible = true;
        if (m.isSkinnedMesh) t.matrixWorld.copy(frame); else { t.matrixWorld.multiplyMatrices(frame, m.matrixWorld); if (bone) { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); reach = Math.max(reach, p.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld).distanceTo(p2.setFromMatrixPosition(bone.matrixWorld)) + g.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis()); } }
      });
      for (const l of long.values()) for (const a of l.arms) { a.b.matrixWorld.copy(a.of.matrixWorld); if (a.side !== load) a.b.matrixWorld.premultiply(back); }
      for (const l of long.values()) for (const e of l.ends) if (e.of) { p.set(-ELBOW.x * e.side, ELBOW.y, -ELBOW.z).transformDirection(o.matrixWorld).multiplyScalar(Math.hypot(ELBOW.x, ELBOW.y, ELBOW.z)); e.b.matrixWorld.copy(e.of.matrixWorld); e.b.matrixWorld.elements[12] += p.x; e.b.matrixWorld.elements[13] += p.y; e.b.matrixWorld.elements[14] += p.z; if (e.side !== load) e.b.matrixWorld.premultiply(back); }
      for (const [m, t] of twins) if (!seen.has(m)) { if (m.parent) t.visible = false; else { t.removeFromParent(); twins.delete(m); } }
    },
  };
}
