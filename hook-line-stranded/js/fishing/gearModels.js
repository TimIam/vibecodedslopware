// Rods, reels, hands and lures: everything the player holds. Owner: gear-models (docs/CONTRACT.md).
// Built in tools/sculta/gear (reels), tools/blender/gear (hands) and in code (rods, lures, all materials).
import * as THREE from 'three';
import { RODS, REELS as REEL_DATA, GEAR_BY_ID } from '../data/gear.js';
import { mat, skinMaterial, clamp } from './gearModels-mats.js';
import { buildRod } from './gearModels-rods.js';
import { REELS, buildReel } from './gearModels-reels.js';
import { loadBin, getBin } from './gearModels-bin.js';
import { buildLure } from './gearModels-lures.js';

const HANDS = ['r_stem', 'r_grip', 'l_knob', 'l_ball'];
await Promise.all([...HANDS.map(h => loadBin('hand_' + h)), ...REEL_DATA.map(r => loadBin('reel_' + r.id))]);

function hand(pose) {
  const g = new THREE.Group();
  for (const p of getBin('hand_' + pose)?.parts || []) g.add(new THREE.Mesh(p.geometry, p.mat === 'skin' ? skinMaterial() : mat('cloth', { color: 0x4d6a80 })));
  const w = getBin('hand_' + pose)?.wrist; if (pose[0] === 'l' && w) g.add(bracelet(w));
  return g;
}
// a three-strand braid of beach cord, with one shell bead: he had time to make it
let braid = null;
function bracelet(w) {
  if (!braid) braid = new Map(); const key = w.p.join(); if (braid.has(key)) return braid.get(key).clone();
  const o = new THREE.Vector3(...w.p), U = new THREE.Vector3(...w.u), S = new THREE.Vector3(...w.s), E = new THREE.Vector3(...w.e), g = new THREE.Group(), cols = [0xd8c49a, 0x3d7d86, 0xc4502c];
  for (let k = 0; k < 3; k++) {
    const pts = []; for (let i = 0; i < 132; i++) { const a = i / 132 * Math.PI * 2, b = a * 11 + k * Math.PI * 2 / 3, r = 1 + Math.sin(b * 2) * 0.03; pts.push(o.clone().addScaledVector(S, Math.cos(a) * (w.rx + 0.0012) * r).addScaledVector(U, Math.sin(a) * (w.ry + 0.0012) * r).addScaledVector(E, Math.sin(b) * 0.0024 + Math.cos(a) * 0.003)); }
    const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 264, 0.00135, 6, true), uv = t.attributes.uv, c = new Float32Array(uv.count * 3).fill(0.9); for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u * 0.24); } t.setAttribute('color', new THREE.BufferAttribute(c, 3)); t.userData.shared = true; g.add(new THREE.Mesh(t, mat('twine', { color: cols[k] })));
  }
  braid.set(key, g); return g.clone();
}

// createRod(rodId, reelId, { hands = true }) -> { object, tip, setBend, spinReel, update, dispose, reelCenter }
//   setBend(amount 0..1, dirX -1..1)  the load on the rod; it eases there and springs back by itself
//   spinReel(speed)                   crank speed: 1 = steady reeling, 2 = flat out, negative = line running out
export function createRod(rodId, reelId, { hands = true } = {}) {
  const object = new THREE.Group(), reel = buildReel(reelId), S = reel.spec, { parts, joints, info } = buildRod(rodId, S.side, S.stem, S.exit, S.line);
  const bones = joints.map((z, i) => { const b = new THREE.Bone(); b.position.z = i ? z - joints[i - 1] : z; return b; });
  for (let i = 1; i < bones.length; i++) bones[i - 1].add(bones[i]);
  object.add(bones[0]); object.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones), id = new THREE.Matrix4();
  // bind in the rod's own space whatever the object's transform is later
  for (const [g, m] of parts) { const s = new THREE.SkinnedMesh(g, m); object.add(s); s.bind(skel, id); s.frustumCulled = false; }
  const tip = new THREE.Object3D(), end = info.line[info.line.length - 1]; tip.position.set(end[2] || 0, end[0], end[1] - joints[joints.length - 1] - 0.004); bones[bones.length - 1].add(tip);
  reel.group.position.z = info.seatZ; object.add(reel.group);
  const right = hands && hand(S.stem ? 'r_stem' : 'r_grip'), left = hands && hand(S.hand); if (hands) object.add(right, left);
  object.traverse(o => { o.layers.set(1); if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.renderOrder = 1; } });

  // how the bend is shared out: most of it in the thin end, more evenly as the load grows
  const n = bones.length, L = joints[0] - joints[n - 1];
  let want = 0, wantX = 0, b = 0, vb = 0, bx = 0, vx = 0, speed = 0, sp = 0, clock = 0;
  const pose = () => {
    const total = 1.95 * b * (0.55 + 0.5 * info.whip), side = bx, p = 2.6 - 1.5 * clamp(Math.abs(b));
    let sum = 0; for (let i = 0; i < n - 1; i++) sum += ((i + 0.6) / n) ** p;
    for (let i = 0; i < n - 1; i++) { const w = ((i + 0.6) / n) ** p / sum; bones[i].rotation.set(-total * w * Math.cos(side * 0.9), total * w * -Math.sin(side * 1.1), 0); }
  };
  // on a direct-drive reel the crank spins when a fish runs: get the hand out of the way
  let clear = 0; const away = S.pivot && new THREE.Vector3(S.pivot[0] + S.crank[0] - 0.045, S.pivot[1] - S.crank[1] - 0.02, S.pivot[2] + 0.03), hp = new THREE.Vector3();
  const follow = () => { if (!left) return; hp.copy(reel.knobAt); if (away && clear > 0.001) hp.lerp(away, clear); left.position.set(hp.x, hp.y, hp.z + info.seatZ); };
  pose(); follow();
  return {
    object, tip, length: L, reelId, rodId, hands: { right, left }, reelCenter: [0, S.c ? S.c[1] : -0.03, info.seatZ + (S.c ? S.c[2] : 0)],
    setBend(amount = 0, dirX = 0) { want = clamp(amount, -0.4, 1.15); wantX = clamp(dirX, -1, 1); },
    spinReel(v = 0) { speed = v; },
    update(dt = 1 / 60) {
      dt = Math.min(dt, 0.05); clock += dt; const h = dt / 3, k = 260 / info.whip, c = 13;
      for (let i = 0; i < 3; i++) { vb += ((want - b) * k - vb * c) * h; b += vb * h; vx += ((wantX - bx) * 60 - vx * 12) * h; bx += vx * h; }
      sp += (speed - sp) * (1 - Math.exp(-dt * 9)); if (S.gear === 1) clear += ((sp < -0.08 ? 1 : 0) - clear) * (1 - Math.exp(-dt * 12)); if (Math.abs(sp) > 0.002 || clear > 0.001) { reel.advance(sp * dt * 8.5); follow(); }
      if (right) { const q = Math.sin(clock * 1.3) * 0.0012; right.rotation.z = q * 2; if (left) left.rotation.z = Math.sin(reel.angle()) * 0.05; }
      pose();
    },
    dispose() { reel.dispose(); skel.dispose(); object.removeFromParent(); },
  };
}

// createLure(baitId) -> { object, update, dispose }: float and lure. Origin = the float's waterline.
export function createLure(baitId) { return buildLure(baitId); }

// gearIcon(ctx, gearId, { w, h }) -> dataURL: a studio render for the shop (transparent background, cached)
const icons = new Map();
export async function gearIcon(ctx, gearId, { w = 384, h = 288 } = {}) {
  const key = gearId + w + 'x' + h; if (icons.has(key)) return icons.get(key);
  const { renderIcon } = await import('./gearModels-icon.js'); const u = renderIcon(ctx, GEAR_BY_ID[gearId], w, h, { createRod, createLure, buildReel }); icons.set(key, u); return u;
}
export const ROD_IDS = RODS.map(r => r.id);
