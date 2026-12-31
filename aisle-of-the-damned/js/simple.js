// A crowd: the characters nearest to you are drawn whole, everybody else as a simpler figure. A character is about
// fifteen skinned meshes (a material each, the hat, the helm, the shoulders, what is in the hands); its simpler figure is one
// mesh with one material and under a third of the triangles, hung on the very same bones, so it walks, fights and falls
// exactly as the whole one does and wears the same colours. 128 players on one screen are 2,600 fewer things to draw.
//
//   pick({ scene, camera, focus, full, keep })   main.js, once a frame right before the picture. full: how many are drawn whole
//                    (js/gfx.js `crowd`), focus: { x, z } the hero, keep: Set of objects that are always whole (the
//                    hero, the target, the group: their portraits are taken from the model in the world)
//   c.plainGear      set on whoever is whole but not among the nearest six: siege gear is then drawn simply too (chars.js, js/siege/art/gear/wear.js crowdWear)
//   stats            { full, simple, waiting, files } of the last frame
//
// The whole figure's meshes are taken off every layer instead of being made invisible: chars.js, the skills' props and the
// emotes keep switching `visible` on them, and that is where the figure reads which parts to show.
// The shapes are made in a worker from the loaded model (js/simplify.js), so there is no file that could go stale.
import * as THREE from 'three';
import { alive, simpleMat } from './chars.js';
import { isOut } from './cull.js';
import { keep as shared } from './models.js';
import * as Warm from './warm.js';

const FAR = 26;              // seen from the ground, whoever is further off than this [m] is a simpler figure in any case
const MAKE = 4;              // new ones a frame
const OPTS = { error: 0.009, ratio: 0.12 };      // half a pixel at the usual zoom on a 1080p screen
export const stats = { full: 0, simple: 0, waiting: 0, files: 0 };

const files = new Map();     // a model (its first geometry) -> { state: 'wait' | 'ready' | 'no', attrs, lists, cuts: Map(which parts -> geometry) }
let worker = null, dead = false, jobs = new Map(), nextId = 1;
function ask(parts, done) {
  if (dead || typeof Worker === 'undefined') return done(null);
  try {
    if (!worker) {
      worker = new Worker(new URL('./simple-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => { const f = jobs.get(data.id); jobs.delete(data.id); if (data.error) console.warn('simpler figure', data.error); f?.(data.r || null); };
      worker.onerror = () => { dead = true; for (const f of jobs.values()) f(null); jobs.clear(); };      // everybody stays whole
    }
    jobs.set(nextId, done); worker.postMessage({ id: nextId++, parts, opts: OPTS });
  } catch { dead = true; done(null); }
}

const seeThrough = m => m.userData.baseT ?? m.transparent;      // by nature, not because it is sneaking just now (main.js)
// the meshes of a character that go into its figure: [mesh, part]; null if they do not hang on the same bones. (Not its siege armour's own simple mesh, wear.js.)
function pieces(c) {
  const partOf = new Map(); for (const [p, ms] of Object.entries(c.parts)) for (const m of ms) partOf.set(m, p);
  const out = []; let bones = null, bind = null, ok = true;
  c.inst.traverse(m => {
    if (!m.isSkinnedMesh || m.name === 'shadow' || m.name === 'simple' || Array.isArray(m.material) || seeThrough(m.material) || !m.geometry.attributes.color) return;
    if (!bones) { bones = m.skeleton; bind = m.bindMatrix; } else if (m.skeleton !== bones || !m.bindMatrix.equals(bind)) ok = false;
    out.push([m, partOf.get(m) || 'body']);
  });
  return ok && out.length > 1 ? out : null;
}
const flat = (a, size) => { const out = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = k < a.itemSize ? a.getComponent(i, k) : 1; return out; };
function request(file, list, dyed) {
  const by = new Map();
  for (const [m, key] of list) (by.get(key) || by.set(key, []).get(key)).push(m);
  const parts = [...by].map(([key, ms]) => {
    const got = { pos: [], nor: [], col: [], uv: [], si: [], sw: [], mat: [] }, idx = []; let n = 0;
    for (const m of ms) {
      const g = m.geometry, a = g.attributes, count = a.position.count, name = m.material.name, uv = flat(a.uv, 2);
      const metal = /iron$|brass$/.test(name) ? 1 : 0, stuff = new Float32Array(count * 4); for (let i = 0; i < count; i++) stuff.set([m.material.roughness, metal ? m.material.metalness : 0, /skin$/.test(name) ? 1 : 0, 0], i * 4);
      // townsfolk's dyes go on cloth and hair only (chars.js dyeLot): the rest of what they have on gets a slot nobody dyes
      if (dyed) for (let i = 0; i < count; i++) { const slot = Math.floor(uv[i * 2] * 16); if (/fur$/.test(name)) uv[i * 2] = 13.5 / 16; else if (!/cloth$/.test(name) && slot !== 12) uv[i * 2] = 14.5 / 16; }
      for (const [k, v] of [['pos', flat(a.position, 3)], ['nor', flat(a.normal, 3)], ['col', flat(a.color, 4)], ['uv', uv], ['si', flat(a.skinIndex, 4)], ['sw', flat(a.skinWeight, 4)], ['mat', stuff]]) got[k].push(v);
      const ix = g.index; for (let i = 0; i < (ix ? ix.count : count); i++) idx.push((ix ? ix.getX(i) : i) + n);
      n += count;
    }
    const join = l => { const out = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let o = 0; for (const a of l) { out.set(a, o); o += a.length; } return out; };
    return { key, idx: Uint32Array.from(idx), ...Object.fromEntries(Object.entries(got).map(([k, l]) => [k, join(l)])) };
  });
  ask(parts, r => {
    if (!r) { file.state = 'no'; return; }
    const at = (a, n) => new THREE.BufferAttribute(a, n);
    file.attrs = { position: at(r.pos, 3), normal: at(r.nor, 3), color: at(r.col, 4), uv: at(r.uv, 2), skinIndex: at(r.si, 4), skinWeight: at(r.sw, 4), stuff: at(r.mat, 4) };
    file.lists = r.lists; file.was = r.was; file.now = r.now; file.state = 'ready';
  });
}
// the figure with just these parts on: the same corners, another list of triangles
function cut(file, on) {
  const key = on.join();
  let g = file.cuts.get(key);
  if (!g) {
    g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(file.attrs)) g.setAttribute(k, a);
    const ls = on.map(k => file.lists[k]).filter(Boolean), out = new Uint32Array(ls.reduce((s, l) => s + l.length, 0)); let o = 0; for (const l of ls) { out.set(l, o); o += l.length; }
    g.setIndex(new THREE.BufferAttribute(file.attrs.position.count < 65536 ? Uint16Array.from(out) : out, 1)); g.computeBoundingSphere(); shared(g); file.cuts.set(key, g);
  }
  return g;
}
const worn = s => { const on = ['body']; for (const [p, m] of s.parts) if (m.visible) on.push(p); return on; };

function make(c) {
  const list = pieces(c); if (!list) return null;
  const id = list[0][0].geometry.uuid; let file = files.get(id);
  if (!file) { files.set(id, file = { state: 'wait', cuts: new Map() }); request(file, list, c.dyed); }
  const parts = []; for (const [m, p] of list) if (p !== 'body' && !parts.some(q => q[0] === p)) parts.push([p, m]);
  return { file, list: list.map(l => l[0]), parts, ref: list[0][0], skin: list.find(([m]) => /skin$/.test(m.material.name))?.[0] || null, on: false, age: 0, sig: '', node: null };
}
function build(c, s) {
  const first = s.ref, on = worn(s); s.sig = on.join();
  s.mat = simpleMat(c, s.skin?.material.color);
  const m = s.mesh = new THREE.SkinnedMesh(cut(s.file, on), s.mat);
  m.bind(first.skeleton, first.bindMatrix); m.name = 'simple'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.boundingSphere = first.boundingSphere?.clone() || new THREE.Sphere(); m.raycast = () => { };
  m.userData.noFlash = m.userData.noPortrait = true;
  s.node = new THREE.Group(); s.node.name = 'simple'; s.node.visible = false; s.node.add(m); c.inst.add(s.node); Warm.add(m);      // (warm.js switches the mesh itself off while its shader is made, this file the node round it)
  s.shadow = []; c.inst.traverse(o => { if (o.isMesh && o.name === 'shadow') s.shadow.push(o); });
}
const rest = () => { };
function turn(c, s, on) {
  if (s.on === on) return;
  s.on = on; s.node.visible = on;
  for (const m of [...s.list, ...s.shadow]) if (on) { m.layers.mask = 0; m.updateMatrixWorld = rest; } else { m.layers.mask = 1; delete m.updateMatrixWorld; }
  if (!on && c.g.userData.cull) c.g.userData.cull.stale = true;      // where they stand was not kept up
}
function follow(c, s) {
  const sig = worn(s); if (sig.join() !== s.sig) { s.sig = sig.join(); s.mesh.geometry = cut(s.file, sig); }
  const r = s.ref.material, m = s.mat;      // a blow lights it up, sneaking fades it (vfx.js, main.js)
  m.emissive.copy(r.emissive); m.emissiveIntensity = r.emissiveIntensity; m.opacity = r.opacity; m.transparent = r.transparent;
  m.userData.dye?.(c.outfit);
}

const list = [];
const inScene = (o, scene) => { while (o.parent) o = o.parent; return o === scene; };
export function pick({ scene, camera, focus, full = 16, keep = null }) {
  const lens = !camera.isOrthographicCamera, eye = camera.position;
  list.length = 0; let whole = 0, simple = 0, waiting = 0, made = 0;
  for (const c of alive) {
    if (c.orphan || !c.hips) continue;
    const s = c.simple; if (isOut(c.g)) continue;                             // out of the picture: it takes nobody's place
    if (c.force || c.sw || keep?.has(c.g) || !inScene(c.g, scene)) { c.plainGear = false; if (s?.on) turn(c, s, false); if (keep?.has(c.g)) whole++; continue; }      // (in the water its things hang on other bones)
    const p = c.g.position, off = lens ? p.distanceTo(eye) : 0;
    let d = off || Math.hypot(p.x - (focus?.x || 0), p.z - (focus?.z || 0)); if (s?.on) d = d * 1.08 + 0.5;      // no flicker at the border
    list.push({ c, d, far: full < 1e9 && off > (s?.on ? FAR - 2 : FAR) });
  }
  list.sort((a, b) => a.d - b.d);
  for (const { c, far } of list) {
    if (!far && whole < full) { whole++; c.plainGear = whole > 6 && full < 1e9; if (c.simple?.on) turn(c, c.simple, false); continue; }
    const s = c.simple === undefined ? c.simple = make(c) : c.simple;
    if (!s || s.file.state !== 'ready') { if (s?.file.state === 'wait') waiting++; whole++; continue; }
    if (!s.node) { if (made < MAKE) { made++; build(c, s); } waiting++; continue; }
    if (!s.on && (s.age++ < 2 || !s.mesh.visible)) { waiting++; continue; }
    turn(c, s, true); follow(c, s); simple++;
  }
  Object.assign(stats, { full: whole, simple, waiting, files: files.size });
}
/** For the checks: is this one drawn as its simpler figure, and what did simplifying do to its model? */
export const state = g => { const s = g?.userData.char?.simple; return s ? { on: s.on, was: s.file.was, now: s.file.now } : null; };
