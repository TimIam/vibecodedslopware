// The Cart Golem on wheels that work. fix_cart.glb is one solid piece (the shops stand it about as furniture), so this
// takes its painted-on wheels off, sets the body on four real ones and rolls them: two fixed at the back, under the
// handle, two on swivelling forks at the front. How it moves is js/cart-roll.js; nothing here changes the fight.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { keep } from './models.js';
import { CART, createRoll } from './cart-roll.js';

const LIFT = 0.045;          // the body sits a little higher: these wheels are bigger than the furniture's, to be seen turning
const CUT = 0.138;           // everything of the model below this is wheel and hub

const paint = (g, hex) => {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w, h, d, x, y, z, hex, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), hex);
const drum = (r, w, seg, hex, x = 0) => paint(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2).translate(x, 0, 0), hex);

let parts = null;
function geometries() {
  if (parts) return parts;
  const r = CART.r, spokes = [];
  for (let i = 0; i < 5; i++) spokes.push(box(0.05, r * 0.52, 0.017, 0, Math.cos(i * 1.2566) * r * 0.36, Math.sin(i * 1.2566) * r * 0.36, '#e8edf2', i * 1.2566));
  // the axle is the origin, along x
  const wheel = mergeGeometries([drum(r, 0.036, 20, '#26242c'), drum(r * 0.7, 0.04, 16, '#565c68'), ...spokes, drum(r * 0.2, 0.06, 8, '#c63f2e')]);
  const cheeks = (z, lean) => [-1, 1].map(sx => box(0.008, 0.115, 0.034, sx * 0.034, r + 0.043, z, '#aab4c0', lean));
  // the caster's fork: the origin is its pivot, on the floor; the axle is CART.trail behind it
  const fork = mergeGeometries([...cheeks(-CART.trail * 0.55, 0.42), box(0.078, 0.012, 0.062, 0, r + 0.1, -0.012, '#aab4c0'), paint(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8).translate(0, r + 0.114, 0), '#6a7482')]);
  const bracket = mergeGeometries([-1, 1].flatMap(side => [...cheeks(CART.rearZ, 0), box(0.078, 0.012, 0.05, 0, r + 0.1, CART.rearZ, '#aab4c0')].map(g => g.translate(side * CART.half, 0, 0))));
  parts = { wheel: keep(wheel), fork: keep(fork), bracket: keep(bracket), bodies: new Map() };
  return parts;
}
// The model without its wheels: the same buffers, fewer triangles. One copy for every golem.
function bodyOf(geo) {
  const { bodies } = geometries();
  if (bodies.has(geo)) return bodies.get(geo);
  const pos = geo.attributes.position, idx = geo.index, out = [], n = idx ? idx.count : pos.count, at = i => (idx ? idx.getX(i) : i);
  for (let i = 0; i < n; i += 3) { const t = [at(i), at(i + 1), at(i + 2)]; if (t.some(v => pos.getY(v) > CUT)) out.push(...t); }
  let g = null;
  if (out.length) { g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(out); keep(g); }
  bodies.set(geo, g);
  return g;
}

function build(o) {
  const inst = o.children[0]?.children[0];
  if (!inst || o.userData.fallback) return null;
  const { wheel, fork, bracket } = geometries(), meshes = [];
  inst.traverse(m => { if (m.isMesh) meshes.push(m); });
  const metal = (meshes.find(m => m.material?.name === 'vc_shiny') || meshes[0]).material, matt = (meshes.find(m => m.material?.name === 'vc') || meshes[0]).material;
  for (const m of meshes) { const g = bodyOf(m.geometry); if (g) m.geometry = g; else m.visible = false; }
  inst.position.y += LIFT;
  const holder = o.children[0], add = (geo, mat, to = holder) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  add(bracket, metal);
  const rear = [-1, 1].map(side => { const w = add(wheel, matt); w.position.set(side * CART.half, CART.r, CART.rearZ); return w; });
  const front = [-1, 1].map(side => {
    const g = new THREE.Group(); g.position.set(side * CART.half, 0, CART.frontZ); holder.add(g); add(fork, metal, g);
    const w = add(wheel, matt, g); w.position.set(0, CART.r, -CART.trail); return { g, w };
  });
  return { rear, front };
}

/** Is this fighter the cart (and not the crate turret)? */
export const isCart = e => e?.kind === 'pet' && e.model === 'fix_cart';

/** Every frame: put the golem's model o where the cart would be, and turn its wheels. foe: who it is fighting, or null. */
export function rollCart(o, e, dt, foe, owner) {
  const u = o.userData;
  const roll = u.roll ||= createRoll(e.x, e.z, owner ? Math.atan2(owner.x - e.x, owner.z - e.z) : e.face || 0);
  if (!e.dead) roll.step(dt, e.x, e.z, foe);
  e.face = roll.face;
  o.position.x = roll.x; o.position.z = roll.z; o.rotation.y = roll.face;
  const rig = u.cart ||= build(o);
  if (!rig) return;
  // one wheel has always had a mind of its own: it shimmies when the cart gets going
  const shimmy = Math.sin(roll.casters[1].roll * 0.9) * 0.22 * Math.min(1, Math.abs(roll.v) / 5);
  rig.rear.forEach((w, i) => { w.rotation.x = roll.rear[i] % (Math.PI * 2); });
  rig.front.forEach((c, i) => { c.g.rotation.y = roll.casters[i].swivel + (i ? shimmy : 0); c.w.rotation.x = roll.casters[i].roll % (Math.PI * 2); });
}
