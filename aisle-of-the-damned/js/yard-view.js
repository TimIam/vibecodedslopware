// What the yard behind your building looks like (docs/FARMING.md; the plan of it is js/yard.js, the ground, sky and light
// are scenery.js env.yard). The fences, the house and the furniture are built here out of the surface library
// (js/surfaces.js) with a bevel on every edge; lamps, plants and trees are the outdoor kit's own.
//
//   buildYard({ scene, zone, env, plan, G })   once, when the yard is entered (js/main.js ensureZone)
//   yardTick(dt, { classic, dayNight, G })     every frame: what the camera cuts away, the washing, the farm's parts
//
// The house stands between the yard and the camera of the classic view, so from above it is cut down to knee height and
// you look into the back room; from the ground it is a whole house. Beds, plants and animals belong to js/farm-view.js and
// js/livestock-view.js: until they are there, plain soil lies in the beds.
import * as THREE from 'three';
import { partMaterial } from './scenery-kit.js';
import { keep } from './models.js';
import { seeThrough } from './scenery-scatter.js';
import { hashStr, rng } from './rng.js';
import { BED } from './farming.js';
import { FENCE_H, PEN_H, HOUSE_D } from './yard.js';

const TAU = Math.PI * 2, CUT = 1.0;
// each race's own hands: what it fences with, builds of and roofs with
const STYLE = {
  hearthfolk: { fence: 'picket', wood: '#8a623c', dark: '#5e4028', pale: '#e9dfc8', wall: ['plaster', '#e8d6ae'], plinth: ['stone_rubble', '#a89c88'], roof: ['tile_clay', '#b65f3a'], trim: ['timber', '#6b4527'], glow: '#ffb45a', lamp: 'lamp_post', tree: ['tree_oak', 'tree_apple', 'tree_birch'], low: ['bush_flower', 'bush'], hedge: 'hedge', cloth: ['#e8dfcc', '#c8553d', '#7d9bb4', '#e3b552'] },
  mosskin: { fence: 'wattle', wood: '#75614a', dark: '#4c4232', pale: '#a99a76', wall: ['planks', '#84795a'], plinth: ['stone_rubble', '#77866f'], roof: ['shingle_wood', '#5f7a4c'], trim: ['timber', '#574a36'], glow: '#9dff8a', lamp: 'lamp_post_moss', tree: ['tree_mush_teal', 'tree_mush_red', 'tree_oak_b'], low: ['fern', 'mushrooms', 'glowshrooms'], hedge: 'fern', cloth: ['#cfd3b0', '#6f8f5a', '#8a6fa8', '#c79a55'] },
  brassborn: { fence: 'pipe', wood: '#7d5a3a', dark: '#4a3a2c', pale: '#cdbd9e', wall: ['stone_block', '#c2b293'], plinth: ['stone_block', '#8d8171'], roof: ['shingle_slate', '#6a7880'], trim: ['brass', '#d2a04c'], glow: '#ffb060', lamp: 'lamp_post_brass', tree: ['tree_birch', 'tree_pine'], low: ['bush', 'hedge'], hedge: 'hedge', cloth: ['#ddd2bb', '#a5552f', '#56717d', '#c99a3e'] },
  tuskling: { fence: 'palisade', wood: '#83603d', dark: '#543a24', pale: '#e4d3ae', wall: ['hide', '#c49a63'], plinth: ['stone_rubble', '#a38d70'], roof: ['thatch', '#bfa05c'], trim: ['timber', '#6a4629'], glow: '#ffa04a', lamp: 'lamp_post_tusk', tree: ['tree_thorn', 'tree_oak_b'], low: ['bush_dry', 'grass_tall', 'bush_flower'], hedge: 'bush', cloth: ['#dcc59a', '#b1452f', '#6b7f56', '#d59b3b'] },
  glimmerfae: { fence: 'arches', wood: '#a99bb8', dark: '#6d6388', pale: '#e9e4f2', wall: ['plaster', '#dfe0ea'], plinth: ['stone_smooth', '#a9b6c4'], roof: ['shingle_wood', '#5f86b0'], trim: ['timber', '#8a7dac'], glow: '#8fe6ff', lamp: 'lamp_post_fae', tree: ['tree_willow', 'tree_birch'], low: ['bush_flower', 'flowers', 'reeds'], hedge: 'bush_flower', cloth: ['#eef0fa', '#c7a4e0', '#7fc4d6', '#f0c0cf'] },
};
export const styleOf = race => STYLE[race] || STYLE.hearthfolk;

// ---------------------------------------------------------------- a box of bricks: shapes gathered by material, joined at the end
const C = new THREE.Color(), V = new THREE.Vector3(), N = new THREE.Vector3(), M0 = new THREE.Matrix4(), E0 = new THREE.Euler(), Q0 = new THREE.Quaternion(), S0 = new THREE.Vector3(), P0 = new THREE.Vector3(), N3 = new THREE.Matrix3();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(P0.set(x, y, z), Q0.setFromEuler(E0.set(rx, ry, rz, 'YXZ')), S0.set(sx, sy, sz));
const shapes = new Map(), shape = (key, make) => { let g = shapes.get(key); if (!g) shapes.set(key, g = make()); return g; };
// a box with its edges taken off (three points to a corner), as { pos, nrm } triangles
function chamfer(w, h, d, b) {
  const pos = [], nrm = [], H = [w / 2, h / 2, d / 2], n = [0, 0, 0];
  b = Math.min(b, H[0] * 0.8, H[1] * 0.8, H[2] * 0.8);
  const p = (s, flat) => [0, 1, 2].map(i => s[i] * (H[i] - (i === flat ? 0 : b)));      // the corner's point that lies on the face `flat`
  const face = (...q) => {
    const [a, c, e] = q, u = c.map((v, i) => v - a[i]), v2 = e.map((v, i) => v - a[i]);
    n[0] = u[1] * v2[2] - u[2] * v2[1]; n[1] = u[2] * v2[0] - u[0] * v2[2]; n[2] = u[0] * v2[1] - u[1] * v2[0];
    const mid = q.reduce((m, t) => m.map((v, i) => v + t[i]), [0, 0, 0]), l = Math.hypot(...n) || 1, out = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] >= 0 ? 1 : -1;
    const tris = q.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
    for (const t of tris) for (const i of out > 0 ? t : [t[0], t[2], t[1]]) { pos.push(...q[i]); nrm.push(n[0] / l * out, n[1] / l * out, n[2] / l * out); }
  };
  const sg = [-1, 1];
  for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; for (const s of sg) { const c = (a, e) => { const v = [0, 0, 0]; v[k] = s; v[i] = a; v[j] = e; return p(v, k); }; face(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)); } }
  for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; for (const a of sg) for (const e of sg) { const c = (s, f) => { const v = [0, 0, 0]; v[k] = s; v[i] = a; v[j] = e; return p(v, f); }; face(c(-1, i), c(1, i), c(1, j), c(-1, j)); } }
  for (const a of sg) for (const b2 of sg) for (const c of sg) { const v = [a, b2, c]; face(p(v, 0), p(v, 1), p(v, 2)); }
  return { pos, nrm };
}
const flatOf = g => { const q = g.index ? g.toNonIndexed() : g; return { pos: Array.from(q.attributes.position.array), nrm: Array.from(q.attributes.normal.array) }; };
const mats = new Map();
// the one material a surface has (scenery-kit.js partMaterial: dressed, with the see-through window)
// window panes: the sky in them by day, lamplight behind them at night (yardTick)
const glass = seeThrough(new THREE.MeshStandardMaterial({ color: '#5f7f92', roughness: 0.18, metalness: 0.1, emissive: '#ffb45a', emissiveIntensity: 0.3 })); glass.name = 'yard_glass';
function material(name, glow) {
  if (name === 'glass') return glass;
  const key = name + (glow || '');
  if (!mats.has(key)) {
    const o = name.startsWith('glow_') ? { emissive: glow, emissiveIntensity: 2.2, color: '#201408', roughness: 0.6 } : { vertexColors: true, roughness: 0.88 };
    const m = new THREE.MeshStandardMaterial(o); m.name = name.startsWith('glow_') ? name : name === 'env' ? 'env' : 'srfw_' + name;
    if (/^(thatch|canvas|cloth)$/.test(name)) m.side = THREE.DoubleSide;
    mats.set(key, partMaterial(m));
  }
  return mats.get(key);
}
function bricks() {
  const bins = new Map();
  const put = (mat, sh, m, color, shade = null) => {
    let b = bins.get(mat); if (!b) bins.set(mat, b = { p: [], n: [], c: [], u: [] });
    C.set(color); N3.getNormalMatrix(m);
    for (let i = 0; i < sh.pos.length; i += 3) {
      V.set(sh.pos[i], sh.pos[i + 1], sh.pos[i + 2]).applyMatrix4(m); N.set(sh.nrm[i], sh.nrm[i + 1], sh.nrm[i + 2]).applyMatrix3(N3).normalize();
      const k = shade ? shade(V, N) : 1;
      b.p.push(V.x, V.y, V.z); b.n.push(N.x, N.y, N.z); b.c.push(C.r * k, C.g * k, C.b * k); b.u.push(V.x + V.z, V.y);
    }
  };
  const K = {
    // box: middle x, z, its foot at y
    box(mat, w, h, d, x, y, z, color, o = {}) { put(mat, shape(['b', w, h, d, o.b ?? 0.02].map(v => +v?.toFixed?.(3) || v).join(), () => chamfer(w, h, d, o.b ?? Math.min(0.02, Math.min(w, h, d) * 0.22))), at(x, y + h / 2, z, o.rx, o.ry, o.rz), color, o.shade); return K; },
    rod(mat, r0, r1, h, x, y, z, color, o = {}) { const s = o.seg || 9; put(mat, shape(['r', r0, r1, h, s].join(), () => flatOf(new THREE.CylinderGeometry(r1, r0, h, s, 1))), at(x, y + h / 2, z, o.rx, o.ry, o.rz), color, o.shade); return K; },
    ball(mat, r, x, y, z, color, o = {}) { put(mat, shape(['s', r, o.seg || 9].join(), () => flatOf(new THREE.SphereGeometry(r, o.seg || 9, Math.ceil((o.seg || 9) * 0.7)))), at(x, y, z, o.rx, o.ry, o.rz, o.sx, o.sy, o.sz), color, o.shade); return K; },
    ring(mat, R, r, x, y, z, color, o = {}) { put(mat, shape(['t', R, r, o.arc || 0, o.seg || 14].join(), () => flatOf(new THREE.TorusGeometry(R, r, 6, o.seg || 14, o.arc || TAU))), at(x, y, z, o.rx, o.ry, o.rz), color, o.shade); return K; },
    tube(mat, pts, r, color, o = {}) { put(mat, flatOf(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), o.seg || pts.length * 4, r, o.sides || 6)), M0.identity(), color, o.shade); return K; },
    shape(mat, sh, m, color, shade) { put(mat, sh, m, color, shade); return K; },
    get empty() { return !bins.size; },
    parts() { return [...bins].map(([name, b]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.computeBoundingSphere(); const [n, glow] = name.split('@'); return { geometry: g, material: material(n, glow), glow: n.startsWith('glow_') }; }); },
    mesh(parent, shared = false) { const g = new THREE.Group(); for (const p of K.parts()) { if (shared) keep(p.geometry); const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = !p.glow; m.receiveShadow = true; g.add(m); } parent?.add(g); return g; },
  };
  return K;
}
const dim = (hex, k) => '#' + C.set(hex).multiplyScalar(k).getHexString();
const foot = (y0, h, k = 0.62) => v => k + (1 - k) * Math.min(1, Math.max(0, (v.y - y0) / h));       // darker where it meets the ground
const glowOf = st => 'glow_yard' + st.glow.slice(1) + '@' + st.glow;

// ---------------------------------------------------------------- fences: a panel two metres long, its post at the near end, in each race's way of doing it
const PANEL = 2;
function panel(race, pen, k) {
  const st = styleOf(race), b = bricks(), r = rng(911 + k * 77 + (pen ? 5 : 0)), H = pen ? PEN_H : FENCE_H, j = a => (r() - 0.5) * a, sh = foot(0, 0.5);
  const tone = (c, a = 0.16) => dim(c, 1 - a / 2 + r() * a);
  if (st.fence === 'picket') {
    b.box('timber', 0.13, H + 0.06, 0.13, 0, -0.04, 0, tone(st.wood), { shade: sh, ry: j(0.06) }); b.box('timber', 0.18, 0.05, 0.18, 0, H + 0.01, 0, tone(st.dark));
    if (pen) for (const y of [0.24, 0.55, 0.86]) b.box('timber', PANEL, 0.11, 0.05, PANEL / 2, y, 0.05, tone(st.wood), { rz: j(0.02), shade: sh });
    else {
      for (const y of [0.24, 0.74]) b.box('timber', PANEL, 0.08, 0.045, PANEL / 2, y, 0.03, tone(st.dark), { rz: j(0.012) });
      for (let i = 0; i < 9; i++) { const x = 0.18 + i * 0.205, h = 0.86 + 0.09 * Math.sin((i + 0.5) / 9 * Math.PI) + j(0.03); b.box('planks', 0.115, h, 0.026, x, 0.07, 0.068, tone(st.pale, 0.12), { shade: foot(0, 0.35, 0.7), rz: j(0.03), b: 0.008 }); b.shape('planks', shape('tip', () => flatOf(new THREE.ConeGeometry(0.078, 0.1, 4, 1).rotateY(Math.PI / 4))), at(x, h + 0.115, 0.068, 0, 0, 0, 1, 1, 0.24), tone(st.pale, 0.12)); }
    }
  } else if (st.fence === 'wattle') {
    const n = pen ? 3 : 5; for (let i = 0; i < n; i++) b.rod('bark', 0.05 - (i ? 0.014 : 0), 0.042 - (i ? 0.014 : 0), H - (i ? 0.16 : -0.1) + j(0.1), i * PANEL / n, -0.05, 0, tone(st.dark), { rz: j(0.08), rx: j(0.08), shade: sh });
    const rows = pen ? [0.3, 0.42, 0.68, 0.8] : [0.12, 0.23, 0.34, 0.45, 0.56, 0.67, 0.78, 0.89];
    rows.forEach((y, q) => b.tube('bark', Array.from({ length: 6 }, (_, i) => [i / 5 * PANEL, y + j(0.035), (i % 2 ? 1 : -1) * (q % 2 ? 1 : -1) * 0.055]), 0.03 + r() * 0.016, tone(q % 3 ? st.wood : st.pale, 0.22), { sides: 5, seg: 12, shade: sh }));
    if (k !== 1) b.ball('moss', 0.12, 0.02, H + 0.02, 0, '#6f9a4c', { sy: 0.5, sx: 1.05 });
    else { b.rod('env', 0.022, 0.016, 0.1, 0.02, H + 0.02, 0, '#e6dcc4', { seg: 6 }); b.ball('mushroom_cap', 0.095, 0.02, H + 0.12, 0, '#c2543f', { sy: 0.62 }); }
    if (!pen) for (let i = 0; i < 3; i++) b.ball('moss', 0.1 + r() * 0.05, 0.4 + i * 0.6 + j(0.2), 0.93 + j(0.03), 0, dim('#6f9a4c', 0.85 + r() * 0.3), { sy: 0.35, sx: 1.7, seg: 7 });
  } else if (st.fence === 'pipe') {
    if (!pen) { b.box('stone_block', PANEL, 0.42, 0.26, PANEL / 2, -0.03, 0, tone(st.plinth[1]), { b: 0.03, shade: sh }); b.box('stone_smooth', PANEL, 0.07, 0.32, PANEL / 2, 0.38, 0, tone('#b0a48e')); }
    const y0 = pen ? 0 : 0.42; b.rod('copper', 0.062, 0.052, H - y0, 0, y0, 0, tone('#b9744a'), { shade: sh }); b.rod('brass', 0.09, 0.09, 0.06, 0, y0 + 0.02, 0, '#d2a04c', { seg: 10 }); b.ball('brass', 0.085, 0, H + 0.04, 0, '#e0b45c');
    for (const y of pen ? [0.3, 0.6, 0.9] : [0.62, 0.92]) { b.rod('brass', 0.032, 0.032, PANEL, PANEL / 2, y - PANEL / 2, 0, tone('#c9994a'), { rz: Math.PI / 2, seg: 8 }); b.rod('copper', 0.048, 0.048, 0.09, 0.1, y - 0.045, 0, '#b9744a', { rz: Math.PI / 2, seg: 8 }); }
    if (!pen && k) { b.ring('brass', 0.12, 0.028, 1, 0.77, 0, '#d8aa55', { seg: 12 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.box('brass', 0.05, 0.05, 0.04, 1 + Math.cos(a) * 0.155, 0.745 + Math.sin(a) * 0.155, 0, '#c9994a', { rz: a, b: 0.006 }); } }
  } else if (st.fence === 'palisade') {
    b.rod('bark', 0.1, 0.085, H, 0, -0.05, 0, tone(st.dark), { shade: sh, rz: j(0.05) }); b.shape('bone', shape('tusk', () => flatOf(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.03, 0.14, 0], [0.11, 0.27, 0], [0.22, 0.34, 0]].map(p => new THREE.Vector3(...p))), 8, 0.05, 7).scale(1, 1, 1))), at(0, H - 0.07, 0, 0, k * 2.2 + j(0.5), 0), '#efe2c2', v => 0.8 + 0.2 * Math.min(1, (v.y - H) * 4));
    b.ring('leather', 0.1, 0.022, 0, H - 0.17, 0, '#8a4a2c', { rx: Math.PI / 2, seg: 10 }); b.ring('leather', 0.1, 0.022, 0, H - 0.22, 0, '#7c4026', { rx: Math.PI / 2, seg: 10 });
    if (pen) for (const y of [0.34, 0.76]) b.rod('bark', 0.055, 0.045, PANEL + 0.1, PANEL / 2, y - PANEL / 2, 0.06, tone(st.wood), { rz: Math.PI / 2 + j(0.05), shade: sh });
    else { for (let i = 0; i < 8; i++) { const h = 0.78 + r() * 0.24; b.rod('bark', 0.085, 0.07, h, 0.22 + i * 0.225, -0.04, j(0.05), tone(i % 3 ? st.wood : st.dark, 0.26), { rz: j(0.06), rx: j(0.06), seg: 7, shade: sh }); b.rod('timber', 0.071, 0.012, 0.13, 0.22 + i * 0.225, h - 0.045, 0, st.pale, { seg: 7 }); } b.rod('bark', 0.04, 0.036, PANEL, PANEL / 2, 0.6 - PANEL / 2, 0.1, tone(st.wood), { rz: Math.PI / 2 + j(0.03), seg: 7 }); }
  } else {
    b.rod('timber', 0.065, 0.045, H + 0.02, 0, -0.03, 0, tone(st.pale, 0.1), { shade: foot(0, 0.5, 0.72) }); b.ball(k ? 'crystal' : glowOf(st), 0.075, 0, H + 0.08, 0, '#bfe8ff', { sy: 1.5, seg: 7 }); b.ring('silk', 0.066, 0.016, 0, H - 0.08, 0, '#e4c777', { rx: Math.PI / 2 });
    const arcs = pen ? 2 : 3, w = PANEL / arcs; for (let i = 0; i < arcs; i++) for (const [h, t] of pen ? [[0.62, 0.03]] : [[0.84, 0.03], [0.5, 0.022]]) b.tube('timber', Array.from({ length: 7 }, (_, q) => { const a = q / 6; return [(i + a) * w, 0.03 + Math.sin(a * Math.PI) ** 0.62 * h, 0]; }), t, tone(st.pale, 0.12), { sides: 6, seg: 14, shade: foot(0, 0.4, 0.72) });
    b.box('timber', PANEL, 0.05, 0.05, PANEL / 2, pen ? 0.78 : 0.9, 0, tone(st.wood)); if (pen) b.box('timber', PANEL, 0.045, 0.045, PANEL / 2, 0.4, 0, tone(st.wood));
    if (!pen) for (let i = 0; i < 5; i++) b.ball('leaf', 0.07 + r() * 0.05, 0.2 + i * 0.4 + j(0.2), 0.9 + j(0.12), j(0.08), i % 2 ? '#8fb070' : '#d9a5cf', { seg: 6, sy: 0.7 });
  }
  return b.parts();
}
const panels = new Map();
function panelParts(race, pen, k) { const key = race + pen + k; if (!panels.has(key)) { const p = panel(race, pen, k); p.forEach(q => keep(q.geometry)); panels.set(key, p); } return panels.get(key); }
function buildFences(group, plan, y) {
  const bins = new Map(), o = new THREE.Object3D();
  const add = (parts, m) => { for (const p of parts) { let b = bins.get(p.geometry); if (!b) bins.set(p.geometry, b = { p, list: [] }); b.list.push(m); } };
  let i = 0;
  for (const f of plan.fences) {
    const len = Math.hypot(f.x1 - f.x0, f.z1 - f.z0), n = Math.max(1, Math.round(len / PANEL)), ux = (f.x1 - f.x0) / len, uz = (f.z1 - f.z0) / len;
    // the panels' good side looks into the yard
    o.rotation.set(0, Math.atan2(-uz, ux), 0); o.scale.set(len / n / PANEL, 1, 1);
    for (let q = 0; q < n; q++, i++) { const x = f.x0 + ux * len * q / n, z = f.z0 + uz * len * q / n; o.position.set(x, y(x, z), z); o.updateMatrix(); add(panelParts(plan.race, f.pen, (i * 7 + q) % 3), o.matrix.clone()); }
    ends(f.x1, f.z1, f.pen);
  }
  function ends(x, z, pen) { o.position.set(x, y(x, z), z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); add(postParts(plan.race, pen), o.matrix.clone()); }
  for (const { p, list } of bins.values()) { const im = new THREE.InstancedMesh(p.geometry, p.material, list.length); list.forEach((m, q) => im.setMatrixAt(q, m)); im.castShadow = !p.glow; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); }
}
const posts = new Map();
// a post on its own closes a run
function postParts(race, pen) {
  const key = race + pen; if (posts.has(key)) return posts.get(key);
  const st = styleOf(race), b = bricks(), H = pen ? PEN_H : FENCE_H;
  if (st.fence === 'picket') { b.box('timber', 0.13, H + 0.06, 0.13, 0, -0.04, 0, st.wood, { shade: foot(0, 0.5) }); b.box('timber', 0.18, 0.05, 0.18, 0, H + 0.01, 0, st.dark); }
  else if (st.fence === 'pipe') { b.rod('copper', 0.062, 0.052, H, 0, 0, 0, '#b9744a', { shade: foot(0, 0.5) }); b.ball('brass', 0.085, 0, H + 0.04, 0, '#e0b45c'); }
  else if (st.fence === 'arches') { b.rod('timber', 0.065, 0.045, H + 0.02, 0, -0.03, 0, st.pale, { shade: foot(0, 0.5, 0.72) }); b.ball(glowOf(st), 0.075, 0, H + 0.08, 0, '#bfe8ff', { sy: 1.5, seg: 7 }); }
  else { b.rod('bark', 0.085, 0.07, H + 0.04, 0, -0.05, 0, st.dark, { shade: foot(0, 0.5) }); b.ball(st.fence === 'wattle' ? 'moss' : 'bone', 0.1, 0, H, 0, st.fence === 'wattle' ? '#6f9a4c' : '#efe2c2', { sy: 0.6 }); }
  const parts = b.parts(); parts.forEach(p => keep(p.geometry)); posts.set(key, parts); return parts;
}

// ---------------------------------------------------------------- the house: whole from the ground, cut to knee height from above
function gable(w, h, d) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); return flatOf(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2)); }
function window_(b, st, x, y, z, w, h, o = {}) {      // looks toward -z; o.box: a flower box under it
  const [tm, tc] = st.trim;
  b.box('glass', w, h, 0.03, x, y, z - 0.015, '#ffffff', { b: 0.004 });
  for (const s of [-1, 1]) b.box(tm, 0.1, h + 0.16, 0.12, x + s * (w / 2 + 0.04), y - 0.08, z - 0.05, tc);
  b.box(tm, w + 0.36, 0.12, 0.16, x, y + h, z - 0.06, tc); b.box(tm, w + 0.4, 0.08, 0.24, x, y - 0.12, z - 0.09, dim(tc, 1.15));
  b.box(tm, 0.045, h, 0.05, x, y, z - 0.045, tc); b.box(tm, w, 0.045, 0.05, x, y + h * 0.58, z - 0.045, tc);
  if (o.shut) for (const s of [-1, 1]) { const sx = x + s * (w / 2 + 0.33); b.box('planks', 0.42, h + 0.04, 0.05, sx, y - 0.02, z - 0.05, o.shut); for (const q of [0.18, 0.76]) b.box('planks', 0.42, 0.07, 0.03, sx, y + h * q, z - 0.085, dim(o.shut, 0.72)); }
  if (o.box) {
    b.box('planks', w + 0.3, 0.2, 0.26, x, y - 0.34, z - 0.18, st.wood, { shade: foot(y - 0.34, 0.2, 0.75) });
    for (let i = 0, n = Math.round(w / 0.16); i <= n; i++) { const fx = x - w / 2 + i * w / n, q = (i * 7919) % 5; b.ball('leaf', 0.1, fx, y - 0.09 + q * 0.012, z - 0.2 + (q % 3 - 1) * 0.05, q % 2 ? '#5f9446' : '#77a852', { seg: 6 }); if (i % 2) b.ball('leaf', 0.055, fx + 0.02, y + 0.02 + q * 0.014, z - 0.25, st.cloth[1 + q % 3], { seg: 6 }); }
  }
}
export const storeys = grid => (grid[0] * grid[1] >= 850 ? 2 : 1);
function house(plan, cut) {
  const st = styleOf(plan.race), b = bricks(), H = plan.house, z0 = H.face + 0.05, z1 = z0 + HOUSE_D - 0.1, w = H.x1 - H.x0, zm = (z0 + z1) / 2, dz = z1 - z0, up = storeys(plan.grid), full = up * 2.75 + 0.35, T = 0.26;
  const [wm, wc] = st.wall, [pm, pc] = st.plinth, [tm, tc] = st.trim, [rm, rc] = st.roof, r = rng(77 + plan.grid[0]), DW = 0.62, DH = 2.15, top = cut ? CUT : full, sh = foot(0, 1.4, 0.74);
  // walls: a stone foot, then what the race builds with; the front one is open for the door
  const walls = [[H.x0 + (H.door - DW - H.x0) / 2, z0 + T / 2, H.door - DW - H.x0, T], [H.x1 - (H.x1 - H.door - DW) / 2, z0 + T / 2, H.x1 - H.door - DW, T], [H.x, z1 - T / 2, w, T], [H.x0 + T / 2, zm, T, dz], [H.x1 - T / 2, zm, T, dz]];
  for (const [x, z, ww, dd] of walls) {
    b.box(pm, ww + 0.1, 0.5, dd + 0.12, x, -0.1, z, pc, { b: 0.04, shade: foot(0, 0.4, 0.7) }); b.box(wm, ww, top - 0.4, dd, x, 0.4, z, wc, { shade: sh });
    if (cut) b.box(tm, ww + 0.06, 0.09, dd + 0.1, x, CUT, z, tc);
  }
  if (!cut) b.box(wm, DW * 2, top - DH, T, H.door, DH, z0 + T / 2, wc);
  // the door: frame, step, a lantern beside it
  for (const s of [-1, 1]) b.box(tm, 0.16, DH + 0.1, T + 0.14, H.door + s * (DW + 0.02), 0, z0 + T / 2, tc, { shade: foot(0, 0.5) });
  b.box(tm, DW * 2 + 0.4, 0.2, T + 0.18, H.door, DH, z0 + T / 2, tc); b.box('stone_smooth', 1.7, 0.12, 0.62, H.door, -0.02, z0 - 0.26, '#b3a892', { b: 0.04 });
  if (cut) { for (let i = 0; i < 4; i++) b.box('planks', 0.29, DH - 0.12, 0.06, H.door + DW + 0.06, 0.08, z0 + T + 0.2 + i * 0.29, dim(st.wood, 0.9 + (i % 2) * 0.14)); }      // the leaf stands open, inward
  else {
    for (let i = 0; i < 4; i++) b.box('planks', 0.3, DH - 0.02, 0.07, H.door - 0.46 + i * 0.307, 0.02, z0 + 0.1, dim(st.wood, 0.92 + (i % 2) * 0.16), { shade: foot(0, 0.5, 0.75) });
    for (const y of [0.35, 1.65]) b.box('iron', 1.0, 0.08, 0.03, H.door - 0.06, y, z0 + 0.05, '#4a4440'); b.ball('brass', 0.05, H.door + 0.42, 1.05, z0 + 0.03, '#d9ab55');
    b.box('glass', 0.42, 0.36, 0.03, H.door, 1.42 + 0.02, z0 + 0.055, '#ffffff', { b: 0.004 }); b.box(tm, 0.04, 0.4, 0.04, H.door, 1.42, z0 + 0.04, tc); b.box(tm, 0.52, 0.05, 0.05, H.door, 1.39, z0 + 0.04, tc); b.box(tm, 0.52, 0.05, 0.05, H.door, 1.8, z0 + 0.04, tc);
  }
  const lx = H.door - DW - 0.42; b.box('iron', 0.05, 0.05, 0.3, lx, 1.98, z0 - 0.14, '#3c3836'); b.box(glowOf(st), 0.13, 0.2, 0.13, lx, 1.68, z0 - 0.25, '#ffffff'); b.box('iron', 0.19, 0.05, 0.19, lx, 1.88, z0 - 0.25, '#3c3836'); b.box('iron', 0.17, 0.04, 0.17, lx, 1.65, z0 - 0.25, '#3c3836'); if (cut) b.box(tm, 0.12, 2.0, 0.12, lx, 0, z0 + 0.02, tc);
  if (cut) {      // the back room you came through: boards, a rug, what the shop has no shelf for
    b.box('planks', w - 0.2, 0.06, dz - 0.2, H.x, -0.01, zm, dim(st.wood, 1.12)); b.box('cloth', 1.5, 0.02, 2.9, H.door, 0.05, z0 + 2.3, dim(st.cloth[1], 0.42)); b.box('cloth', 1.26, 0.03, 2.66, H.door, 0.05, z0 + 2.3, dim(st.cloth[3], 0.5)); b.box('cloth', 1.1, 0.04, 2.5, H.door, 0.05, z0 + 2.3, dim(st.cloth[1], 0.34));
    const spot = [];
    for (let x = H.x0 + 0.85; x < H.x1 - 0.7; x += 1.35) if (Math.abs(x - H.door) > 1.7) spot.push([x, z0 + 0.95 + r() * 0.2], [x + 0.2, z1 - 0.95]);
    for (const [x, z] of spot) { const q = r(); if (q < 0.3) crate(b, st, x, z, r, 0.55 + r() * 0.2); else if (q < 0.42) { crate(b, st, x, z, r, 0.7); crate(b, st, x + 0.05, z, r, 0.45, 0.63); } else if (q < 0.6) cask(b, st, x, z, r, 0.85 + r() * 0.3); else if (q < 0.76) { sack(b, st, x - 0.2, z, r); sack(b, st, x + 0.28, z + 0.12, r); } }
    return b;
  }
  // timbers, windows between them, flowers under the windows
  const n = Math.max(2, Math.round(w / 2.5)), at_ = i => H.x0 + w * i / n;
  for (let i = 0; i <= n; i++) { const x = Math.max(H.x0 + 0.1, Math.min(H.x1 - 0.1, at_(i))); if (Math.abs(x - H.door) > DW + 0.3) b.box(tm, 0.18, top - 0.36, 0.08, x, 0.36, z0 - 0.02, tc, { shade: foot(0.3, 1.2, 0.8) }); b.box(tm, 0.18, top - 0.36, 0.08, x, 0.36, z1 + 0.02, tc); }
  for (const y of [...(up > 1 ? [2.82] : []), top - 0.18]) for (const z of [z0 - 0.03, z1 + 0.03]) b.box(tm, w + 0.1, 0.2, 0.1, H.x, y, z, tc);
  for (let f = 0; f < up; f++) for (let i = 0; i < n; i++) {
    const x = (at_(i) + at_(i + 1)) / 2; if (!f && Math.abs(x - H.door) < DW + 1.15) continue;
    window_(b, st, x, 1.12 + f * 2.65, z0, 0.92, 1.05, { shut: w / n > 2.2 ? st.cloth[1 + (plan.race.length % 3)] : null, box: true });
  }
  for (const s of [-1, 1]) for (let f = 0; f < up; f++) for (const q of [0.3, 0.7]) { const x = s > 0 ? H.x1 : H.x0; b.box('glass', 0.03, 1, 0.85, x + s * 0.01, 1.15 + f * 2.65, z0 + dz * q, '#fff', { b: 0.004 }); b.box(tm, 0.12, 0.12, 1.15, x + s * 0.03, 2.13 + f * 2.65, z0 + dz * q, tc); b.box(tm, 0.18, 0.08, 1.15, x + s * 0.05, 1.05 + f * 2.65, z0 + dz * q, tc); b.box(tm, 0.06, 1, 0.05, x + s * 0.03, 1.15 + f * 2.65, z0 + dz * q, tc); }
  // the roof: courses laid from the eaves up, a ridge, gables, a chimney
  const over = 0.55, half = dz / 2 + over, rise = { hearthfolk: 2.9, mosskin: 3.3, brassborn: 2.3, tuskling: 3.1, glimmerfae: 3.9 }[plan.race] ?? 2.9, ang = Math.atan2(rise, half), run = Math.hypot(half, rise), rows = Math.round(run / 0.42), thick = rm === 'thatch' ? 0.24 : 0.09;
  for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
    const q = (i + 0.5) / rows, z = zm + s * half * (1 - q), y = top - 0.02 - (over / half) * rise * 0 + rise * q;
    const parts = Math.max(3, Math.round(w / 1.6)), W2 = w + 0.9;
    for (let p = 0; p < parts; p++) b.box(rm, W2 / parts + 0.02, thick, run / rows + 0.14, H.x - W2 / 2 + (p + 0.5) * W2 / parts, y - thick / 2 + (r() - 0.5) * 0.025, z, dim(rc, 0.84 + r() * 0.3), { rx: s * (ang - 0.07), b: thick * 0.35 });
  }
  b.rod(rm === 'thatch' ? 'thatch' : tm, 0.13, 0.13, w + 1, H.x, top + rise + 0.02 - (w + 1) / 2, zm, rm === 'thatch' ? dim(rc, 0.8) : dim(rc, 0.75), { rz: Math.PI / 2 });
  for (const s of [-1, 1]) { b.shape(wm, gable(dz, rise * dz / 2 / half + 0.1, 0.2), at(s > 0 ? H.x1 - 0.12 : H.x0 + 0.12, top - 0.05, zm, 0, Math.PI / 2, 0), wc); for (const q of [-1, 1]) b.box(tm, 0.12, 0.24, run + 0.1, H.x + s * (w / 2 + 0.47), top + rise / 2 - 0.2, zm + q * half / 2, tc, { rx: q * ang }); }
  const cx = H.x + w * 0.28; b.box(pm, 0.8, rise + 1.1, 0.8, cx, top + 0.3, zm + 0.9, pc, { b: 0.05 }); b.box(pm, 1.0, 0.16, 1.0, cx, top + rise + 1.35, zm + 0.9, dim(pc, 0.85)); for (const s of [-1, 1]) b.rod('tile_clay', 0.14, 0.12, 0.36, cx + s * 0.2, top + rise + 1.5, zm + 0.9, '#b5694a');
  // a rose that has been here longer than the building, up one side and along under the eaves
  const vine = [[H.x1 - 0.35, 0], [H.x1 - 0.25, 1.1], [H.x1 - 0.5, 2.1], [H.x1 - 1.1, 2.62], [H.x1 - 2.2, 2.7], [H.x1 - Math.min(4.6, w * 0.42), 2.62]];
  b.tube('bark', vine.map(([x, y], i) => [x, y, z0 - 0.09 - (i % 2) * 0.04]), 0.035, '#6a5138');
  for (let i = 0; i < 95; i++) { const q = r() * (vine.length - 1.001), k = Math.floor(q), t = q - k, [ax, ay] = vine[k], [ex, ey] = vine[k + 1], x = ax + (ex - ax) * t + (r() - 0.5) * 0.42, y = Math.max(0.12, ay + (ey - ay) * t + (r() - 0.5) * 0.44); if (i % 4) b.ball('leaf', 0.09 + r() * 0.08, x, y, z0 - 0.12 - r() * 0.07, i % 3 ? '#5b8c42' : '#7aa850', { seg: 6, sy: 0.8 }); else b.ball('leaf', 0.07 + r() * 0.025, x, y, z0 - 0.22, st.cloth[1 + (plan.race.length + 1) % 3], { seg: 7 }); }
  // a little roof over the door
  for (const s of [-1, 1]) { b.box(tm, 0.09, 0.09, 1.1, H.door + s * 0.86, 2.42, z0 - 0.5, tc); b.box(tm, 0.08, 0.95, 0.08, H.door + s * 0.86, 1.72, z0 - 0.42, tc, { rx: 0.72 }); }
  for (let i = 0; i < 3; i++) b.box(rm, 2.15, thick, 0.5, H.door, 2.52 + i * 0.13, z0 - 0.98 + i * 0.4, dim(rc, 0.9 + r() * 0.2), { rx: -0.26 });
  if (plan.race === 'mosskin') for (let i = 0; i < 14; i++) { const q = r(); b.ball('moss', 0.2 + r() * 0.25, H.x + (r() - 0.5) * w, top + rise * q + 0.05, zm - half * (1 - q), dim('#6f9a4c', 0.8 + r() * 0.4), { sy: 0.35, seg: 7 }); }
  if (plan.race === 'brassborn') { b.tube('copper', [[H.x0 + 0.5, 0.2, z0 - 0.16], [H.x0 + 0.5, top - 0.5, z0 - 0.16], [H.x0 + 0.8, top - 0.2, z0 - 0.2]], 0.07, '#b9744a'); b.ring('brass', 0.45, 0.08, H.x, top + rise * 0.45, z0 - 0.02, '#d2a04c', { seg: 18 }); }
  if (plan.race === 'tuskling') for (const s of [-1, 1]) b.tube('bone', [[H.x + s * (w / 2 + 0.4), top + rise, zm], [H.x + s * (w / 2 + 0.7), top + rise + 0.6, zm], [H.x + s * (w / 2 + 0.5), top + rise + 1.2, zm]], 0.1, '#efe2c2', { sides: 7 });
  if (plan.race === 'glimmerfae') b.ball(glowOf(st), 0.18, H.x, top + rise + 0.5, zm, '#fff', { sy: 1.6, seg: 8 });
  return b;
}

// ---------------------------------------------------------------- the furniture, each at 0, 0 of its own bricks
function crate(b, st, x, z, r, s = 0.62, y = 0) { const c = dim(st.wood, 0.95 + r() * 0.3), ry = (r() - 0.5) * 0.4; b.box('planks', s, s * 0.9, s, x, y, z, c, { ry, shade: foot(y, 0.3, 0.75) }); for (const q of [0.03, s * 0.9 - 0.11]) b.box('timber', s + 0.05, 0.08, s + 0.05, x, y + q, z, st.dark, { ry }); }
function cask(b, st, x, z, r, s = 1) { b.rod('planks', 0.27 * s, 0.33 * s, 0.42 * s, x, 0, z, st.wood, { seg: 14, shade: foot(0, 0.4, 0.7) }); b.rod('planks', 0.33 * s, 0.27 * s, 0.42 * s, x, 0.42 * s, z, st.wood, { seg: 14 }); for (const y of [0.1, 0.36, 0.5, 0.74]) b.ring('iron', (y === 0.1 || y === 0.74 ? 0.285 : 0.328) * s, 0.017, x, y * s, z, '#5b544e', { rx: Math.PI / 2, seg: 16 }); }
function sack(b, st, x, z, r) { const c = dim('#c9ac7c', 0.85 + r() * 0.25); b.ball('canvas', 0.3, x, 0.26, z, c, { sy: 1.05, seg: 10, shade: foot(0, 0.3, 0.7) }); b.ball('canvas', 0.13, x, 0.58, z, c, { sy: 0.9, seg: 8 }); b.ring('leather', 0.09, 0.02, x, 0.53, z, '#7a5636', { rx: Math.PI / 2, seg: 8 }); }
function hay(b, x, y, z, w, h, d, r) { for (let i = 0; i < Math.round(w * d * 16); i++) b.ball('thatch', 0.16 + r() * 0.1, x + (r() - 0.5) * w, y + r() * h * (1 - 0.5 * r()), z + (r() - 0.5) * d, dim('#dcb95c', 0.8 + r() * 0.35), { sy: 0.55, seg: 6, ry: r() * 6 }); }
const PIECE = {
  arbor(b, st, it, r) {
    for (const x of [-1, 1]) { for (const z of [-1, 1]) b.box('timber', 0.13, 2.35, 0.13, x * 1.28, -0.04, z * 0.95, st.wood, { shade: foot(0, 0.7) }); for (let i = 0; i < 4; i++) b.box('timber', 0.04, 0.05, 1.9, x * 1.28, 0.5 + i * 0.45, 0, st.wood); b.box('timber', 0.1, 0.14, 2.6, x * 1.28, 2.3, 0, st.dark); }
    for (let i = 0; i < 6; i++) b.box('timber', 3.2, 0.11, 0.08, 0, 2.42, -1.1 + i * 0.44, st.wood);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube('bark', [[x * 1.36, 0, z * 0.95], [x * 1.2, 0.8, z * 0.85], [x * 1.38, 1.6, z * 0.98], [x * 1.1, 2.4, z * 0.7], [x * 0.3, 2.56, z * 0.4]], 0.03, '#6a5138');
    for (let i = 0; i < 230; i++) { const s = r() < 0.5 ? -1 : 1, top = r() < 0.55, x = top ? (r() - 0.5) * 3 : s * (1.28 + (r() - 0.5) * 0.24), y = top ? 2.55 + r() * 0.16 : 0.25 + r() * 2.2, z = (r() - 0.5) * 2.3; if (!top && r() < 0.4 - y * 0.15) continue; if (i % 4) b.ball('leaf', 0.1 + r() * 0.08, x, y, z, i % 3 ? '#5b8c42' : '#7aa850', { seg: 5, sy: 0.7 }); else b.ball('leaf', 0.075 + r() * 0.03, x + (top ? 0 : -s * 0.05), y + 0.05, z, st.cloth[1 + (i >> 2) % 3], { seg: 6 }); }
  },
  trough(b, st, it, r) {
    for (const s of [-1, 1]) { b.box('planks', 1.7, 0.36, 0.07, 0, 0.18, s * 0.27, st.wood, { rx: s * -0.12, shade: foot(0.1, 0.4) }); b.box('planks', 0.07, 0.36, 0.5, s * 0.8, 0.18, 0, st.dark); for (const q of [-1, 1]) b.box('timber', 0.1, 0.3, 0.1, s * 0.62, -0.03, q * 0.2, st.dark); }
    b.box('planks', 1.6, 0.05, 0.5, 0, 0.18, 0, st.dark); b.box('water', 1.54, 0.03, 0.48, 0, 0.44, 0, '#ffffff', { b: 0.004 });
    b.rod('timber', 0.035, 0.03, 0.02, 0, 0.55, 0, st.dark);
  },
  shelter(b, st, it, r) {
    const { w, d } = it, h0 = 1.75, h1 = 2.25;
    for (const x of [-1, 1]) { b.box('timber', 0.15, h1, 0.15, x * (w / 2 - 0.08), -0.03, d / 2 - 0.08, st.dark, { shade: foot(0, 0.6) }); b.box('timber', 0.15, h0, 0.15, x * (w / 2 - 0.08), -0.03, -d / 2 + 0.08, st.dark); }
    const n = Math.round(w / 0.24); for (let i = 0; i < n; i++) b.box('planks', w / n - 0.012, h0 - 0.1 + (r() - 0.5) * 0.05, 0.045, -w / 2 + (i + 0.5) * w / n, 0.04, -d / 2 + 0.04, dim(st.wood, 0.85 + r() * 0.3), { shade: foot(0, 0.7, 0.65) });
    for (const x of [-1, 1]) for (let i = 0; i < 3; i++) b.box('planks', 0.045, 0.2, d - 0.2, x * (w / 2 - 0.06), 0.25 + i * 0.36, 0, dim(st.wood, 0.85 + r() * 0.3));
    b.box('timber', w + 0.1, 0.13, 0.13, 0, h1 - 0.02, d / 2 - 0.08, st.dark);
    hay(b, 0, 0.06, -d / 2 + 0.42, w - 0.5, 0.42, 0.55, r);
  },
  canopy(b, st, it, r) {      // the shelter's roof, on its own: from above it goes while you stand under it
    const { w, d } = it, h0 = 1.75, h1 = 2.25, [rm, rc] = st.roof;
    const ang = Math.atan2(h1 - h0, d), rows = 4; for (let i = 0; i < rows; i++) for (let p = 0, m = Math.max(2, Math.round(w / 0.9)); p < m; p++) b.box(rm, (w + 0.5) / m + 0.01, rm === 'thatch' ? 0.2 : 0.08, (d + 0.6) / rows + 0.12, -(w + 0.5) / 2 + (p + 0.5) * (w + 0.5) / m, h0 + 0.1 + (h1 - h0) * (i + 0.5) / rows, -(d + 0.6) / 2 + (i + 0.5) * (d + 0.6) / rows, dim(rc, 0.85 + r() * 0.28), { rx: -ang + 0.08 });
  },
  pump(b, st) {
    const metal = st.fence === 'pipe' ? ['brass', '#d2a04c'] : ['iron', '#5c6a66'];
    b.rod('stone_block', 0.44, 0.42, 0.14, 0, -0.03, 0, st.plinth[1], { seg: 14 }); b.rod(...['iron'], 0.1, 0.085, 1.0, 0, 0.1, 0, metal[1], { seg: 12 }); b.rod(metal[0], 0.13, 0.13, 0.1, 0, 0.12, 0, metal[1], { seg: 12 }); b.rod(metal[0], 0.14, 0.14, 0.24, 0, 0.92, 0, metal[1], { seg: 12 }); b.ball(metal[0], 0.13, 0, 1.18, 0, metal[1], { sy: 0.7 });
    b.tube('iron', [[0, 1.0, -0.05], [0, 1.02, -0.26], [0, 0.95, -0.36], [0, 0.84, -0.37]], 0.05, metal[1]); b.tube('iron', [[0, 1.2, 0.05], [0.05, 1.42, 0.24], [0.1, 1.2, 0.42], [0.12, 0.86, 0.5]], 0.028, '#4a4642'); b.ball('timber', 0.05, 0.12, 0.84, 0.5, st.wood);
    b.rod('planks', 0.13, 0.17, 0.27, 0, 0.1, -0.36, st.wood, { seg: 12 }); b.ring('iron', 0.165, 0.014, 0, 0.32, -0.36, '#5b544e', { rx: Math.PI / 2 }); b.rod('water', 0.145, 0.145, 0.015, 0, 0.31, -0.36, '#fff', { seg: 12 });
  },
  bench(b, st, it, r) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('timber', 0.1, 0.85, 0.1, x * 0.82, -0.02, z * 0.3, st.dark, { shade: foot(0, 0.5) });
    for (let i = 0; i < 4; i++) b.box('planks', 1.9, 0.06, 0.2, 0, 0.82, -0.31 + i * 0.207, dim(st.wood, 0.95 + r() * 0.25)); b.box('planks', 1.7, 0.05, 0.6, 0, 0.26, 0, st.wood);
    for (const x of [-1, 1]) b.box('timber', 0.08, 0.75, 0.08, x * 0.86, 0.86, -0.34, st.dark); b.box('planks', 1.86, 0.05, 0.24, 0, 1.36, -0.28, st.wood);
    const pot = (x, y, z, s, g) => { b.rod('tile_clay', 0.075 * s, 0.11 * s, 0.17 * s, x, y, z, dim('#c4714a', 0.85 + r() * 0.3), { seg: 11 }); b.ring('tile_clay', 0.11 * s, 0.018 * s, x, y + 0.165 * s, z, '#b8653f', { rx: Math.PI / 2, seg: 12 }); if (g) for (let i = 0; i < 6; i++) b.ball('leaf', 0.055 * s, x + Math.cos(i) * 0.07 * s, y + 0.22 * s + (i % 3) * 0.035, z + Math.sin(i * 1.7) * 0.06 * s, i % 3 ? '#6da04c' : g, { seg: 6 }); };
    pot(-0.75, 0.88, -0.15, 1, '#e5a13f'); pot(-0.46, 0.88, -0.18, 1.15, '#cf5a78'); pot(-0.2, 0.88, -0.12, 0.9); pot(-0.66, 1.41, -0.28, 0.9, '#8d6fc0'); pot(-0.3, 1.41, -0.28, 0.8); pot(0.08, 1.41, -0.28, 0.85, '#dfe7c8'); pot(0.5, 1.41, -0.28, 0.9); pot(-0.55, 0.31, 0, 1.6); pot(-0.05, 0.31, 0.02, 1.4);
    b.box('planks', 0.5, 0.14, 0.34, 0.5, 0.88, 0, st.wood); b.box('env', 0.44, 0.03, 0.28, 0.5, 1.0, 0, '#4a3324'); b.box('iron', 0.09, 0.02, 0.2, 0.08, 0.89, 0.1, '#8c8f92', { ry: 0.5 }); b.rod('timber', 0.02, 0.02, 0.14, 0.02, 0.87, 0.23, st.wood, { rx: Math.PI / 2, ry: 0.5 });
    b.ball('canvas', 0.17, 0.55, 0.45, 0, '#c9ac7c', { sy: 1.0 });
  },
  compost(b, st, it, r) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('timber', 0.11, 0.86, 0.11, x * 0.72, -0.03, z * 0.62, st.dark, { shade: foot(0, 0.5) });
    for (let i = 0; i < 4; i++) { const y = 0.05 + i * 0.2; b.box('planks', 1.5, 0.15, 0.05, 0, y, 0.62, dim(st.wood, 0.75 + r() * 0.35)); for (const x of [-1, 1]) b.box('planks', 0.05, 0.15, 1.24, x * 0.72, y, 0, dim(st.wood, 0.75 + r() * 0.35)); if (i < 2) b.box('planks', 1.5, 0.15, 0.05, 0, y, -0.62, dim(st.wood, 0.75 + r() * 0.35)); }
    for (let i = 0; i < 34; i++) { const a = r() * TAU, q = Math.sqrt(r()); b.ball('env', 0.14 + r() * 0.1, Math.cos(a) * q * 0.56, 0.12 + (1 - q) * 0.6, Math.sin(a) * q * 0.46, dim(i % 4 ? '#4b3626' : '#6a5136', 0.8 + r() * 0.5), { seg: 6, sy: 0.7 }); }
    for (let i = 0; i < 16; i++) { const a = r() * TAU, q = 0.2 + r() * 0.7; b.ball('leaf', 0.06 + r() * 0.05, Math.cos(a) * q * 0.55, 0.3 + (1 - q) * 0.58, Math.sin(a) * q * 0.45, ['#8aa84a', '#c98a3a', '#d9c25a', '#a04a32'][i % 4], { seg: 6, sy: 0.4 }); }
    b.rod('timber', 0.022, 0.022, 1.35, 0.15, 0.35, 0.1, st.wood, { rx: 0.28, rz: -0.2, seg: 7 }); 
  },
  crates(b, st, it, r) { crate(b, st, -0.26, 0, r, 0.62); crate(b, st, 0.38, 0.05, r, 0.5); crate(b, st, -0.2, 0, r, 0.46, 0.56); for (let i = 0; i < 7; i++) b.ball('env', 0.075, 0.26 + (i % 3) * 0.12, 0.47, -0.08 + Math.floor(i / 3) * 0.12, ['#d2452f', '#c9b04a', '#d86a3a'][i % 3], { seg: 8 }); },
  barrel(b, st) { cask(b, st, 0, 0, null, 1.12); b.rod('water', 0.28, 0.28, 0.02, 0, 0.88, 0, '#fff', { seg: 14 }); },
  seat(b, st, it, r) { for (const x of [-1, 1]) { b.box('timber', 0.1, 0.44, 0.42, x * 0.62, -0.02, 0, st.dark); b.box('timber', 0.08, 0.5, 0.08, x * 0.62, 0.42, -0.2, st.dark, { rx: -0.14 }); } for (let i = 0; i < 2; i++) { b.box('planks', 1.55, 0.05, 0.19, 0, 0.42, -0.1 + i * 0.21, dim(st.wood, 1 + r() * 0.2)); b.box('planks', 1.55, 0.14, 0.04, 0, 0.58 + i * 0.19, -0.22 - i * 0.03, dim(st.wood, 1 + r() * 0.2), { rx: -0.14 }); } b.box('cloth', 0.42, 0.1, 0.36, -0.4, 0.47, 0, st.cloth[1], { b: 0.04, ry: 0.1 }); b.rod('tile_clay', 0.045, 0.05, 0.1, 0.45, 0.47, 0, '#e6d8bc'); },
  line(b, st, it) {
    for (const x of [0, it.len]) { b.box('timber', 0.11, 2.05, 0.11, x, -0.04, 0, st.wood, { shade: foot(0, 0.6) }); b.box('timber', 0.08, 0.08, 0.8, x, 1.86, 0, st.dark); }
    for (const z of [-0.32, 0.32]) b.tube('env', [[0, 1.93, z], [it.len / 2, 1.83, z], [it.len, 1.93, z]], 0.011, '#d9cdb0', { sides: 4, seg: 14 });
    b.rod('planks', 0.24, 0.3, 0.24, it.len / 2, 0, 0.75, '#c9a066', { seg: 12 }); b.ball('cloth', 0.2, it.len / 2, 0.25, 0.75, st.cloth[0], { sy: 0.55 });
  },
};
// The washing hangs by its top edge and swings: one mesh a piece.
function washing(group, st, it, y0) {
  const out = [], n = Math.max(2, Math.floor((it.len - 0.7) / 0.95));
  for (let i = 0; i < n; i++) {
    const w = 0.62 + (i % 3) * 0.1, h = 0.6 + (i * 5 % 3) * 0.17, g = new THREE.PlaneGeometry(w, h, 6, 5), p = g.attributes.position, c = new Float32Array(p.count * 3), side = i % 2 ? 0.32 : -0.32, u = (i + 0.5) / n, x = 0.35 + u * (it.len - 0.7);
    C.set(st.cloth[i % st.cloth.length]); if (i % 3 === 1) for (let q = 0; q < p.count; q++) if (p.getY(q) > 0 && Math.abs(p.getX(q)) > w * 0.45) p.setX(q, p.getX(q) * 1.4);      // a shirt has sleeves
    for (let q = 0; q < p.count; q++) { const v = 0.86 + 0.14 * Math.sin(p.getX(q) * 17 + i); p.setZ(q, Math.sin(p.getX(q) * 11 + i) * 0.035 * (0.5 - p.getY(q) / h)); c.set([C.r * v, C.g * v, C.b * v], q * 3); }
    g.translate(0, -h / 2, 0); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material('cloth')); m.position.set(it.x + x, y0 + 1.92 - 0.1 * Math.sin(u * Math.PI), it.z + side); m.castShadow = m.receiveShadow = true; m.userData.ph = i * 1.7; group.add(m); out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------- what stands round it, for env.yard (js/scenery.js)
export function backdrop(plan) {
  const [W, D] = plan.half, st = styleOf(plan.race), nb = styleOf(plan.style), seed = 1 + hashStr([plan.city, plan.grid.join('x')].join()) % 9973, r = rng(seed), H = plan.house, L = plan.layout, half = [W + 15, D + 17];
  const keep = [], props = [], houses = [], pools = [];
  for (let x = -W - 1; x <= W + 1; x += 2) for (let z = -D - 1; z <= D + 1; z += 2) keep.push({ x, z, r: 1.7 });
  for (let x = H.x0 - 1; x <= H.x1 + 1; x += 2) for (let z = D; z <= D + HOUSE_D + 1; z += 2) keep.push({ x, z, r: 1.8 });
  const lane = D + HOUSE_D + 3.2, free = (x, z, q) => !keep.some(k => Math.hypot(x - k.x, z - k.z) < k.r + q) && Math.abs(z - lane) > 1.6 + q;
  const model = i => `bld_${i % 3 ? 'house' : 'store'}_${plan.style}`;
  // the neighbours: a row of backs beyond the far fence, two along the left; nothing tall close by on the two sides the
  // classic camera looks from, only roofs further off
  const home = (x, z, rot, i) => { const k = 0.94 + r() * 0.12; houses.push({ model: model(i), x, z, rot, s: k }); for (const [a, b] of [[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]]) keep.push({ x: x + a, z: z + b, r: 2.8 }); pools.push({ x: x + Math.sin(rot) * 4.6, z: z + Math.cos(rot) * 4.6, r: 4, color: '#ffc070' }); };
  const nx = Math.max(2, Math.round((2 * W + 10) / 15)); for (let i = 0; i < nx; i++) home(-W - 2 + (i + 0.5) * (2 * W + 8) / nx + (r() - 0.5) * 2, -D - 10.5 - r() * 2.5, (r() - 0.5) * 0.24, i + 1);
  for (let z = -D + 5, i = 2; z < D + 2; z += 14, i++) home(-W - 10.5 - r() * 1.5, z + r() * 2, Math.PI / 2 + (r() - 0.5) * 0.2, i);
  for (let z = -D + 8, i = 1; z < D; z += 16, i++) home(W + 17 + r() * 2, z, -Math.PI / 2, i);
  for (let x = -W, i = 1; x < W + 8; x += 13, i++) home(x + r() * 2, lane + 8.5, Math.PI, i);
  // trees and bushes behind the fences, thick at the back
  const tree = (x, z, s) => { const n = r.pick(nb.tree); if (free(x, z, 1.1)) { props.push({ name: n, x, z, rot: r() * TAU, s }); keep.push({ x, z, r: 1.3 }); } };
  for (let i = 0; i < 26 + W; i++) tree(-W - 14 + r() * (2 * W + 28), -D - 3.4 - r() * 13, 0.85 + r() * 0.45);
  for (let i = 0; i < 14 + D / 2; i++) tree(-W - 3.4 - r() * 11, -D + r() * (2 * D + 12), 0.8 + r() * 0.45);
  for (let i = 0; i < 12; i++) tree(W + 9.5 + r() * 5, -D + r() * (2 * D), 0.75 + r() * 0.3);
  for (const side of [0, 1, 2]) for (let a = 0; a < 1; a += 1.5 / (side ? 2 * D : 2 * W)) { const x = side ? (side > 1 ? W + 1.15 : -W - 1.15) : -W + a * 2 * W, z = side ? -D + a * 2 * D : -D - 1.15; if (r() < 0.72) props.push({ name: r() < 0.55 ? r.pick(nb.low) : nb.hedge === 'hedge' ? 'bush' : nb.hedge, x: x + (r() - 0.5) * 0.3, z: z + (r() - 0.5) * 0.3, rot: r() * TAU, s: 0.7 + r() * 0.4 }); }
  // inside: flowers along the fences and round the trees, pebbles by the ways, where nothing is dug and nobody walks
  const open = (x, z, q) => !L.beds.some(b => Math.abs(x - b.x) < BED.w / 2 + q && Math.abs(z - b.z) < BED.d / 2 + q) && !plan.boxes.some(b => Math.abs(x - b.x) < b.hw + q && Math.abs(z - b.z) < b.hd + q) && !plan.blockers.some(b => Math.hypot(x - b.x, z - b.z) < b.r + q)
    && !(Math.abs(x - L.pasture.x) < L.pasture.hw && Math.abs(z - L.pasture.z) < L.pasture.hd) && !plan.paths.some(p => p.pts.some((a, i) => { const b = p.pts[i + 1]; if (!b) return false; const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < p.w / 2 + q * 0.6; }));
  const petals = nb.fence === 'wattle' ? ['#8afff0', '#c8a8ff', '#ffffff'] : ['#ffffff', '#ffe27a', '#ff9a8a', '#d8b0ff', '#ffb8d0'];
  for (let i = 0; i < 60 + W * D * 0.35; i++) { const edge = r() < 0.62, s = Math.floor(r() * 3), x = edge && s ? (s > 1 ? 1 : -1) * (W - 0.15 - r() * 0.5) : (r() * 2 - 1) * (W - 0.3), z = edge && !s ? -D + 0.15 + r() * 0.5 : (r() * 2 - 1) * (D - 0.3); if (open(x, z, 0.32)) props.push({ name: 'flowers', x, z, rot: r() * TAU, s: 0.65 + r() * 0.5, color: new THREE.Color(r.pick(petals)) }); }
  for (let i = 0; i < 26; i++) { const x = (r() * 2 - 1) * W, z = (r() * 2 - 1) * D; if (open(x, z, 0.2)) props.push({ name: 'pebbles', x, z, rot: r() * TAU, s: 0.6 + r() * 0.4 }); }
  for (const l of plan.lamps) props.push({ name: st.lamp, x: l.x, z: l.z, rot: 0, s: 0.92 });
  pools.push({ x: H.door, z: D - 1.1, r: 4.4, color: st.glow }); for (const s of [-1, 1]) if (H.hw > 3) pools.push({ x: H.door + s * H.hw * 0.6, z: D - 0.9, r: 3, color: '#ffc070' });
  const soil = nb.fence === 'wattle' ? '#4a3b30' : nb.fence === 'palisade' ? '#7a5638' : '#5d4431';
  const rects = L.beds.map(b => ({ x: b.x, z: b.z, w: BED.w, d: BED.d, color: soil, a: 0.9 })), P = L.pasture; rects.push({ x: H.x, z: H.z, w: H.hw * 2, d: HOUSE_D, color: soil, a: 0.7 });
  const patches = [...L.trees.map(t => ({ x: t.x, z: t.z, r: 0.95, color: soil, a: 0.8 })), { x: L.gate[0] + 0.8, z: L.gate[1], r: 1.3, a: 0.6 }, { x: L.trough[0], z: L.trough[1] + 0.8, r: 1.2, a: 0.7 }, { x: P.x, z: P.z, r: 1.4, a: 0.22 }, { x: L.pump[0], z: L.pump[1], r: 1, a: 0.6 }];
  const roads = [...plan.paths.map(p => ({ kind: 'path', w: p.w, pts: p.pts })), { kind: 'path', w: 2.8, pts: [[-half[0] - 30, lane], [0, lane + 0.4], [half[0] + 30, lane]] }];
  return { id: [plan.city, plan.race, plan.grid.join('x')].join(), theme: plan.theme, seed, half, look: { border: 'hills', borderTrees: 0.85, borderRocks: 0.25, bushN: 70, dressing: [], coasts: null, ...(nb.fence === 'arches' || nb.fence === 'pipe' ? { borderTreesList: nb.tree.map(t => [t, 1]) } : {}) }, keep, props, houses, pools, roads, rects, patches };
}

// ---------------------------------------------------------------- the whole of it
let Y = null;
const made = new Map();      // furniture that is the same in every yard of a race
export function buildYard({ zone, env, plan, G = null }) {
  const ground = env.yard(backdrop(plan)), y = (x, z) => Math.max(0, ground.heightAt(x, z)), st = styleOf(plan.race), root = new THREE.Group(); root.name = 'yard'; root.userData.own = true; zone.add(root);
  buildFences(root, plan, y);
  const whole = house(plan, false).mesh(root), low = house(plan, true).mesh(root); low.visible = false;
  let cloths = [], roof = null;
  const rest = bricks();
  for (const it of plan.items.flatMap(it => (it.kind === 'shelter' ? [it, { ...it, kind: 'canopy' }] : [it]))) {
    const key = [it.kind, plan.race, it.w, it.d, it.len].join(), r = rng(hashStr(key));
    let parts = made.get(key); if (!parts) { const b = bricks(); PIECE[it.kind](b, st, it, r); parts = b.parts(); parts.forEach(p => keep(p.geometry)); made.set(key, parts); }
    const g = new THREE.Group(); g.position.set(it.x, y(it.x, it.z), it.z); g.rotation.y = it.rot; for (const p of parts) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = !p.glow; m.receiveShadow = true; g.add(m); } root.add(g);
    if (it.kind === 'canopy') roof = { g, x0: it.x - it.w / 2 - 1.7, x1: it.x + it.w / 2 + 0.3, z0: it.z - it.d / 2 - 1.7, z1: it.z + it.d / 2 + 0.3 };      // the ground it hides, seen from the classic camera
    if (it.kind === 'line') cloths = washing(root, st, it, g.position.y);
  }
  // stepping stones up the middle way
  const r = rng(5), way = new THREE.CatmullRomCurve3(plan.paths[0].pts.slice(1).map(([x, z]) => new THREE.Vector3(x, 0, z))), n = Math.floor(way.getLength() / 0.78);
  for (let i = -5; i <= n; i++) { const p = i < 0 ? { x: plan.house.door + 0.05, z: plan.house.face - 0.9 - (5 + i) * 0.78 } : way.getPointAt(i / n); rest.rod('stone_smooth', 0.33, 0.29, 0.07, p.x + (i % 2 ? 0.17 : -0.17) + (r() - 0.5) * 0.1, -0.025, p.z, dim(st.plinth[1], 0.9 + r() * 0.3), { seg: 7 + (i & 1), ry: r() * 6 }); }
  // plain soil in the beds and round the trees until js/farm-view.js draws them (it does as soon as js/farm-play.js is attached)
  if (!G?.farmThings) {
    for (const b of plan.layout.beds) { rest.box('env', BED.w - 0.1, 0.14, BED.d - 0.1, b.x, -0.02, b.z, '#5a4030', { b: 0.05 }); for (const s of [-1, 1]) { rest.box('timber', BED.w, 0.2, 0.09, b.x, -0.02, b.z + s * (BED.d / 2 - 0.05), st.wood); rest.box('timber', 0.09, 0.2, BED.d, b.x + s * (BED.w / 2 - 0.05), -0.02, b.z, st.wood); } }
    for (const t of plan.layout.trees) rest.rod('env', 0.62, 0.45, 0.09, t.x, -0.02, t.z, '#5a4030', { seg: 14 });
  }
  rest.mesh(root);
  Y = { root, whole, low, cloths, roof, classic: null, t: 0, light: null };
  return root;
}
/** Every frame in the yard. classic: seen from above, so the house is cut down to look into. */
export function yardTick(dt, { classic, night = 0, hero = null }) {
  if (!Y?.root.parent) { Y = null; return; }
  glass.emissiveIntensity = 0.28 + Math.min(1, night * 1.4) * 2.1;
  if (classic !== Y.classic) { Y.classic = classic; Y.whole.visible = !classic; Y.low.visible = classic; }
  const R = Y.roof; if (R) R.g.visible = !(classic && hero && hero.x > R.x0 && hero.x < R.x1 && hero.z > R.z0 && hero.z < R.z1);
  Y.t += dt; for (const m of Y.cloths) m.rotation.x = Math.sin(Y.t * 1.3 + m.userData.ph) * 0.13 + Math.sin(Y.t * 2.9 + m.userData.ph * 2) * 0.05 - 0.04;
}
