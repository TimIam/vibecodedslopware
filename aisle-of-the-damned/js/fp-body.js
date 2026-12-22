// First person: the hero's own hands and weapon.
//
// The hero's model stays where it is, animated as ever; in the world's picture it only throws its shadow (cull.js
// inWorld: any other scene, a portrait or the wardrobe, still shows it whole). What the player sees is a second set of
// meshes that share its skeleton and its paint: the triangles of the forearms and hands, and whatever the hands hold.
// So every swing, cast and flinch of the real animation is there, for every class, race and weapon, in time with the
// fight. They are drawn from the hero's own frame straight into the camera's, a little up and forward of where they
// are (nobody sees his hands at his hips), in the nearest sliver of the depth range so no wall ever cuts them.
import * as THREE from 'three';
import { inWorld } from './cull.js';

const ARM = /^(forearm|hand|finger|thumb|grip)/i;
const HOLD = { lift: 0.42, out: 0.24, swingLift: -0.24, swingOut: 0.16, size: 0.92 };      // metres for a hero 1.8 m tall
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
    if (keep.length) { out = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) out.setAttribute(k, v); out.setIndex(keep); }
  }
  arms.set(g, out); return out;
}
const inHand = m => { for (let p = m.parent; p; p = p.parent) if (p.isBone && ARM.test(p.name)) return true; return false; };
const shown = (m, top) => { for (let p = m; p && p !== top; p = p.parent) if (!p.visible) return false; return true; };
function onlyShadow(f) { return f.casts === true || !inWorld() ? this.fpCull ? this.fpCull.call(this, f) : true : false; }

export function createFpBody({ scene, camera, renderer }) {
  const hands = new THREE.Group(); hands.name = 'hands'; hands.matrixAutoUpdate = false; scene.add(hands);
  const twins = new Map(), hidden = new Set(), frame = new THREE.Matrix4(), inv = new THREE.Matrix4(), rot = new THREE.Matrix4().makeRotationY(Math.PI), T = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  let hero = null, act = 0, sway = 0, bob = 0, last = null, lagX = 0, lagY = 0, yaw0 = 0, pitch0 = 0;
  const gl = renderer.getContext();
  const before = () => gl.depthRange(0, DEPTH), after = () => gl.depthRange(0, 1);
  function twin(m) {
    let t = twins.get(m); const geo = m.isSkinnedMesh ? armsOf(m) : m.geometry; if (!geo) return null;
    if (t && t.geometry !== geo) { t.removeFromParent(); t = null; }
    if (!t) {
      if (m.isSkinnedMesh) { t = new THREE.SkinnedMesh(geo, m.material); t.bindMode = THREE.DetachedBindMode; t.bind(m.skeleton, m.bindMatrix); t.bindMatrixInverse.identity(); t.boundingSphere = new THREE.Sphere(); }      // the bones are in the world already: only `frame` is left to apply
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
  const drop = () => { for (const t of twins.values()) t.removeFromParent(); twins.clear(); hands.visible = false; };

  return {
    group: hands, get on() { return hands.visible; }, get hiding() { return hidden.size > 0; }, count: () => { let n = 0; for (const t of twins.values()) if (t.visible) n++; return n; },
    // o: the hero's model; gone: leave its body out of the picture; show: draw its hands; eye: how high the camera stands
    update(dt, o, { gone = false, show = false, eye = 1.62, moving = false, look = null } = {}) {
      if (o !== hero || !gone) { restore(); if (o !== hero || !show) drop(); hero = o; }
      if (!o || !gone) return;
      hide(o);
      const c = o.userData.char; if (!show || !c?.hips) { hands.visible = false; return; }
      hands.visible = true; const h = c.h || 1, S = o.scale.x || 1;
      // hands lag a little behind a turn, breathe, and come down into the picture when they strike
      const e = o.userData.ent, busy = (c.atk < 1 ? 1 : 0) || (e?.casting ? 0.6 : 0); act += (busy - act) * Math.min(1, dt * (busy > act ? 16 : 7));
      if (look && dt > 0) { const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), k = Math.min(1, dt * 10); lagX += (Math.max(-0.05, Math.min(0.05, wrap(look[0] - yaw0) / dt * 0.012)) - lagX) * k; lagY += (Math.max(-0.04, Math.min(0.04, (look[1] - pitch0) / dt * 0.012)) - lagY) * k; }
      if (look) [yaw0, pitch0] = look;
      sway += dt; bob += ((moving ? 1 : 0) - bob) * Math.min(1, dt * 6);
      o.updateMatrix(); o.updateMatrixWorld(true); camera.updateMatrixWorld();
      T.makeTranslation(lagX, -eye + (HOLD.lift + HOLD.swingLift * act) * h * S + lagY + Math.sin(sway * 1.6) * 0.004, -(HOLD.out + HOLD.swingOut * act) * h * S).multiply(rot);
      inv.copy(o.matrixWorld).invert(); m4.makeScale(S, S, S);
      frame.copy(camera.matrixWorld).multiply(T).multiply(m4).multiply(inv);
      const seen = new Set();
      o.traverse(m => {
        if (!m.isMesh || m.name === 'shadow' || !m.material || Array.isArray(m.material) || !shown(m, o)) return;
        if (!m.isSkinnedMesh && !inHand(m)) return;
        const t = twin(m); if (!t) return;
        seen.add(m); t.material = m.material; t.visible = true;
        if (m.isSkinnedMesh) t.matrixWorld.copy(frame); else t.matrixWorld.multiplyMatrices(frame, m.matrixWorld);
      });
      for (const [m, t] of twins) if (!seen.has(m)) { if (m.parent) t.visible = false; else { t.removeFromParent(); twins.delete(m); } }
    },
  };
}
