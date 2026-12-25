#!/usr/bin/env node
// The swimming body without a browser: the stroke has no jumps, the weights ease, the reach fits every build, weapons go
// to the back and come home. node tools/swim-pose.test.mjs
import { registerHooks } from 'node:module'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: pathToFileURL(path.join(root, 'the-endgame-is-3d/vendor/three/build/three.module.js')).href, shortCircuit: true } : next(s, c) });
const THREE = await import('three'), Swim = await import('../js/swim-pose.js');
let bad = 0, n = 0; const ok = (v, what) => { n++; if (!v) { bad++; console.log('FAIL', what); } };

// the stroke: closed, smooth, never farther than an arm is long, over the water only on the way forward
let last = null, over = 0;
for (let i = 0; i <= 400; i++) { const q = [...Swim.strokeAt(i / 400)]; if (last) ok(Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) < 0.045, 'a jump in the stroke at ' + i / 400); ok(Math.hypot(q[0], q[1], q[2]) < 1.08, 'longer than the arm at ' + i / 400); if (q[1] > 0.1) over++; last = q; }
ok(over > 60 && over < 180, 'the recovery is ' + over / 4 + ' % of the stroke');

// a body on the humanoid rig, small to large
const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'upperarm_L', 'forearm_L', 'hand_L', 'upperarm_R', 'forearm_R', 'hand_R', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R'];
const AT = { hips: [0, 0, 0.88], spine: [0, 0, 0.12], chest: [0, 0, 0.16], neck: [0, 0, 0.24], head: [0, 0, 0.08], upperarm_L: [0.2, 0, 0.2], forearm_L: [0, 0, -0.27], hand_L: [0, 0, -0.25], upperarm_R: [-0.2, 0, 0.2], forearm_R: [0, 0, -0.27], hand_R: [0, 0, -0.25], thigh_L: [0.1, 0, -0.04], shin_L: [0, 0, -0.39], foot_L: [0, 0, -0.37], thigh_R: [-0.1, 0, -0.04], shin_R: [0, 0, -0.39], foot_R: [0, 0, -0.37] };
const UNDER = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', upperarm_L: 'chest', forearm_L: 'upperarm_L', hand_L: 'forearm_L', upperarm_R: 'chest', forearm_R: 'upperarm_R', hand_R: 'forearm_R', thigh_L: 'hips', shin_L: 'thigh_L', foot_L: 'shin_L', thigh_R: 'hips', shin_R: 'thigh_R', foot_R: 'shin_R' };
function make(k) {
  const by = {}, bones = NAMES.map(b => { const o = by[b] = new THREE.Bone(); o.name = b; o.position.fromArray(AT[b]).multiplyScalar(k); return o; }); for (const b in UNDER) by[UNDER[b]].add(by[b]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([10, 0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0], 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const sword = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial()); by.hips.updateMatrixWorld(true); sword.bind(new THREE.Skeleton(bones));
  const shield = new THREE.Group(); by.hand_L.add(shield);
  return { bones, by, sword, shield, hipRest: by.hips.position.clone(), legLen: 0.88 * k, h: k, weight: 1, t: 1, atk: 1, castW: 0, guardW: 0, vF: 0, vS: 0, yawV: 0, speed: 0, walk: 0, phase: 0, deadW: 0, deadT: 0, force: null, cls: 'bouncer', style: { R: 'weapon', L: 'shield' }, parts: { p_prop_main: [sword] }, kitOn: { off_hand: { node: shield } }, P: new Float32Array(55), A: new Float32Array(55), sw: null };
}
const D = Math.PI / 180, pose = c => { const Q = NAMES.map((_, i) => new THREE.Quaternion().setFromEuler(new THREE.Euler(c.P[i * 3] * D, c.P[i * 3 + 1] * D, c.P[i * 3 + 2] * D))); if (c.sw) Swim.arms(c, Q); c.bones.forEach((b, i) => b.quaternion.copy(Q[i])); c.by.hips.position.set(c.hipRest.x + c.P[51], c.hipRest.y + c.P[52], c.hipRest.z + c.P[53]); c.by.hips.updateMatrixWorld(true); }, v = new THREE.Vector3(), z = b => b.getWorldPosition(v).z;
const frame = (c, water, dt = 1 / 60) => { c.t += dt; c.P.fill(0); Swim.feel(c, dt, water, c.deadW > 0); if (c.sw) { Swim.body(c, c.P); if (c.deadW) { c.deadT += dt; Swim.dead(c, c.P); } } pose(c); if (c.sw) Swim.stow(c); };
for (const k of [0.72, 1, 1.25]) {
  const c = make(k), W = { wet: 3, swimming: true }; frame(c, null); ok(c.sw === null, 'dry and it costs nothing');
  frame(c, W); ok(c.sw && c.sw.W < 0.1, 'it eases in'); for (let i = 0; i < 24; i++) frame(c, W); ok(c.sw.W === 1, 'in the water within 0.4 s');
  for (let i = 0; i < 90; i++) frame(c, W); const line = c.sw.line; ok(z(c.by.head) > line + 0.1 * k, `treading, the head is out (${k})`); ok(z(c.by.foot_L) < line - 0.5 * k, 'and the feet are down');
  ok(c.sword.skeleton.bones[10] !== c.by.hand_R && c.shield.parent !== c.by.hand_L, 'weapons on the back');
  ok(c.sword.skeleton.bones[10].getWorldPosition(v).y > 0.08 * k, 'behind it, not through it');
  c.vF = c.speed = 3.6; let low = 9, high = -9, prev = null, worst = 0;
  for (let i = 0; i < 240; i++) { frame(c, W); if (i < 90) continue; const zh = z(c.by.hand_R); low = Math.min(low, zh); high = Math.max(high, zh); const q = c.by.upperarm_R.quaternion; if (prev) worst = Math.max(worst, prev.angleTo(q)); prev = q.clone(); }
  ok(high > line + 0.05 * k && low < line - 0.2 * k, `the hand comes over the water and pulls under it (${k}: ${(high - line).toFixed(2)}, ${(low - line).toFixed(2)})`); ok(worst < 0.5, `no arm snaps round (${k}: ${worst.toFixed(2)} rad a frame)`);
  ok(Math.abs(z(c.by.hips) - line) < 0.2 * k && Math.abs(z(c.by.foot_L) - line) < 0.4 * k && z(c.by.head) > line - 0.06 * k, `the crawl lies level at the surface (${k})`);
  c.atk = 0.3; for (let i = 0; i < 20; i++) frame(c, W); ok(c.sword.skeleton.bones[10] === c.by.hand_R && c.shield.parent === c.by.hand_L, 'a fight brings the weapons out'); c.atk = 1;
  for (let i = 0; i < 240; i++) frame(c, W); c.deadW = 1; for (let i = 0; i < 120; i++) frame(c, W); c.by.chest.getWorldQuaternion(new THREE.Quaternion()); const up = new THREE.Vector3(0, -1, 0).applyQuaternion(c.by.chest.getWorldQuaternion(new THREE.Quaternion())); ok(up.z > 0.9 && Math.abs(z(c.by.chest) - line) < 0.2 * k, `dead, it floats face up (${k})`);
  c.deadW = 0; c.vF = c.speed = 0; for (let i = 0; i < 400; i++) frame(c, { wet: 0, swimming: false }); ok(c.sw === null && c.shield.parent === c.by.hand_L && c.sword.skeleton.bones[10] === c.by.hand_R && !c.by.chest.children.some(b => /^stow/.test(b.name)), 'out again, everything is where it was');
}
console.log(bad ? `${bad} of ${n} failed` : `swim pose: ${n} checks ok`); process.exit(bad ? 1 : 0);
