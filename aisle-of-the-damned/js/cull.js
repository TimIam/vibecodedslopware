// What is out of the picture costs nothing. Every model from models.js gets watch(): once a frame, while three works
// out the matrices, the model asks whether any of it, or any of the shadow it throws, can be on the screen. If not, its
// parts are hidden for this frame and nobody walks its bones, meshes or matrices; js/chars.js and models.js then pose
// it only a few times a second. The test is a sphere round the whole model with room to spare, so what it leaves out
// could not have changed a pixel.
//
// (From above that is a flat box; through a lens, the planes of what it sees, and nothing beyond the haze.)
//   aim(camera, sunDir, shadows, far)   scenery.js, right before it draws the world, and aim(null) right after: any other scene (the live
//                         portraits, the wardrobe) shows a model whole. sunDir: from the ground to the sun; null: hide nothing
//   watch(g, node, ...)   models.js: g is the model's group, node the child that holds the parts
//   solidOrder            for renderer.setOpaqueSort
//   castersOf(light)      marks a light whose shadow pass draws the shadow-only meshes (see shadowOnly)
import * as THREE from 'three';

const FLOOR = -10;          // no ground lies lower than this: how far down a shadow has to be followed
const V = { on: false, lens: false, far: 1e9, eye: new THREE.Vector3(), fall: new THREE.Vector3(), m: new THREE.Matrix4(), l: 0, r: 0, b: 0, t: 0, dx: 0, dy: 0, sy: 1, shadows: true };
const c = new THREE.Vector3(), d = new THREE.Vector3();

const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), SHADE = 34;      // SHADE: a shadow this far from what throws it is out of the light's box or lost in the haze
export function aim(camera, sunDir, shadows, far = 1e9) {
  V.on = !!camera && !!sunDir;
  if (camera) V.shadows = shadows;
  if (!V.on) return;
  camera.updateMatrixWorld();
  V.m.copy(camera.matrixWorldInverse);
  V.lens = !camera.isOrthographicCamera;
  if (V.lens) { V.far = far; V.eye.setFromMatrixPosition(camera.matrixWorld); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, V.m), camera.coordinateSystem); V.fall.copy(sunDir).negate(); V.sy = Math.max(0.04, sunDir.y); return; }
  const z = camera.zoom || 1, cx = (camera.right + camera.left) / 2, cy = (camera.top + camera.bottom) / 2, hw = (camera.right - camera.left) / 2 / z, hh = (camera.top - camera.bottom) / 2 / z;
  V.l = cx - hw; V.r = cx + hw; V.b = cy - hh; V.t = cy + hh;
  d.copy(sunDir).transformDirection(V.m); V.dx = -d.x; V.dy = -d.y; V.sy = Math.max(0.04, sunDir.y);      // the way a shadow falls, on the screen
}
// can a sphere, or the shadow it throws, be seen?
function seen(p, r, small) {
  if (V.lens) {
    const off = p.distanceTo(V.eye) - r; if (off > V.far || small && off > 40 + 20 * r) return false;      // a monster is a dozen pixels by then: a rat at 85 m, a bear at 110, a giant much later
    const s = V.shadows ? Math.min(SHADE, Math.max(0, (p.y + r + 0.5) / V.sy)) : 0, f = V.fall;
    for (let i = 0; i < 5; i++) { const q = frustum.planes[i], n = q.normal, a = n.dot(p) + q.constant; if (Math.max(a, a + n.dot(f) * s) < -r) return false; }      // (the far plane is the haze's)
    return true;
  }
  const y = p.y; c.copy(p).applyMatrix4(V.m);
  const s = Math.max(0, (y + r - FLOOR) / V.sy), x2 = c.x + V.dx * s, y2 = c.y + V.dy * s;
  return Math.max(c.x, x2) + r > V.l && Math.min(c.x, x2) - r < V.r && Math.max(c.y, y2) + r > V.b && Math.min(c.y, y2) - r < V.t;
}

const same = (a, o) => { const p = o.position, q = o.quaternion, s = o.scale; return a[0] === p.x && a[1] === p.y && a[2] === p.z && a[3] === q.x && a[4] === q.y && a[5] === q.z && a[6] === q.w && a[7] === s.x && a[8] === s.y && a[9] === s.z; };
const note = (a, o) => { const p = o.position, q = o.quaternion, s = o.scale; a[0] = p.x; a[1] = p.y; a[2] = p.z; a[3] = q.x; a[4] = q.y; a[5] = q.z; a[6] = q.w; a[7] = s.x; a[8] = s.y; a[9] = s.z; };

// stands in for g.updateMatrixWorld, which three calls on everything in the scene before it draws it
function update(force) {
  const w = this.userData.cull, n = w.node;
  let moved = force || w.stale || !w.still;
  if (w.still && (!same(w.a, this) || !same(w.b, n) || w.n !== n.children.length)) { note(w.a, this); note(w.b, n); w.n = n.children.length; moved = true; }      // furniture of the world: nothing in it moves but the whole
  if (moved) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldAutoUpdate) { if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix); }
    this.matrixWorldNeedsUpdate = false;
    w.p.copy(w.c).applyMatrix4(this.matrixWorld); w.pr = w.r * this.matrixWorld.getMaxScaleOnAxis();
  }
  const on = !V.on || w.r === Infinity || seen(w.p, w.pr, w.small);
  n.visible = on; w.out = !on; if (w.detail && on) w.detail(w, V.on);      // js/lod-models.js: how much of it there is to see from here
  if (!on) w.stale = w.stale || moved;
  else if (moved) { n.updateMatrixWorld(true); w.stale = false; }
  const k = this.children;      // whatever else hangs on the group (a marker, something held)
  if (k.length > 1) for (let i = 0; i < k.length; i++) if (k[i] !== n) k[i].updateMatrixWorld(moved);
}

// still: nothing inside the model ever moves (a building), so it is looked at again only when the whole of it moves.
export function watch(g, node, centre, radius, still = false) {
  g.userData.cull = { node, c: centre, r: radius, p: new THREE.Vector3(), pr: 0, still, small: /^mon_/.test(g.userData.model), out: false, stale: true, a: new Float64Array(10), b: new Float64Array(10), n: -1 };
  node.traverse(m => { if (m.intersectsFrustum === inShadowPass) m.room = g.userData.cull; });
  g.updateMatrixWorld = update;
}
// Small things far off, seen from the ground: a patch of grass or pebbles is not drawn beyond `metres`, and rises out of the
// ground over the last few of them, so it never pops. From above nothing is ever that far.
function inReach(f) {
  const o = this, e = o.matrixWorld.elements; let k = 1;
  if (V.on && V.lens && f.casts !== true) { const s = o.boundingSphere, d = s.center.distanceTo(V.eye) - s.radius; if (d > o.reach) return false; k = Math.min(1, Math.max(0.02, (o.reach - d) / RISE)); }
  if (e[5] !== k) e[5] = k;
  return Object.getPrototypeOf(o).intersectsFrustum.call(o, f);
}
const RISE = 14;
export function reach(im, metres) { im.reach = metres; im.intersectsFrustum = inReach; }
/** How far off a thing at p is, seen from the ground (0 from above). */
export const farOff = p => (V.on && V.lens ? p.distanceTo(V.eye) : 0);
export const inWorld = () => V.on;                           // is it the world that is being drawn just now, and not a portrait or the wardrobe?
/** How often a model needs to move [seconds]: one far off, seen from the ground, takes fewer and longer steps. */
export const pace = g => { const w = g.userData.cull; if (!w) return 0; if (w.out) return 0.1; const d = V.lens ? w.p.distanceTo(V.eye) : 0; return d > 70 ? 0.09 : d > 38 ? 0.045 : 0; };
export const isOut = g => g.userData.cull?.out === true;      // was it out of the picture when the last frame was drawn?

export const shadowsOn = () => V.shadows;                    // are there real shadows, or blobs?

// ---------------------------------------------------------------- the order solid things are drawn in
// three's own order (material, then front to back), with one thing more: meshes of one material that need different
// programs (tinted instances or not, colours with alpha or not) stay together. Mixed by distance, three worked the
// program out again at every change, 180 times a frame in a dungeon.
const kindOf = o => (o.isSkinnedMesh ? 1 : 0) + (o.isInstancedMesh ? 2 : 0) + (o.isBatchedMesh ? 4 : 0) + (o.instanceColor || o._colorsTexture ? 8 : 0) + (o.morphTexture ? 16 : 0) + (o.geometry.attributes.color?.itemSize === 4 ? 32 : 0);
export const solidOrder = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.material.id - b.material.id || (a.object === b.object ? 0 : kindOf(a.object) - kindOf(b.object)) || a.z - b.z || a.id - b.id;

// ---------------------------------------------------------------- one mesh for the whole of a model's shadow
// A model is several meshes because it is several materials; its shadow is one shape. shadowOnly() makes a mesh that
// only the shadow pass draws, in place of the meshes it was merged from.
export function castersOf(light) { const f = light.shadow?.getFrustum?.(); if (f) f.casts = true; return light; }
const ball = new THREE.Sphere();
function inShadowPass(f) { const w = this.room; return f.casts === true && (!w || (ball.center.copy(w.p), ball.radius = w.pr, f.intersectsSphere(ball))); }      // and inside the light's box, as three itself would ask
export function shadowOnly(mesh) {
  mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = true; mesh.intersectsFrustum = inShadowPass;
  mesh.raycast = () => {}; mesh.userData.noFlash = mesh.userData.noPortrait = true; mesh.name = 'shadow';
  return mesh;
}
