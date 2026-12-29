// The workshop for the siege gear: a piece (js/siege/art/gear/<id>.js) adds painted shapes, and this turns them into one mesh
// per surface. Metres; the fist is the origin, +Y runs up the haft, +Z is the front. Pieces do not import three: k.THREE has it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress } from '../../../surfaces.js';
import { simplify } from '../../../simplify.js';

const D = Math.PI / 180, built = new Map(), _c = new THREE.Color();
const v2 = p => new THREE.Vector2(p[0], p[1]), v3 = p => new THREE.Vector3(p[0], p[1], p[2]);

function workshop() {
  const bins = { body: new Map(), motion: new Map() };
  const k = {
    THREE,
    // k.add(geometry, { surface: 'iron', color: '#889' | (x,y,z,nx,ny,nz) => '#hex' or THREE.Color, at, rot (degrees, XYZ), scale, part: 'body'|'motion', glow: 0..2 })
    // color is asked in the piece's own space, after placing: use it for gradients, dirt in the corners and worn edges.
    // surface: a name from js/surface-list.js (null: smooth paint). glow: lights itself in its own colour.
    add(geo, { surface = null, color = '#ffffff', at = [0, 0, 0], rot = [0, 0, 0], scale = 1, part = 'body', glow = 0 } = {}) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      const s = Array.isArray(scale) ? scale : [scale, scale, scale];
      g.applyMatrix4(new THREE.Matrix4().compose(v3(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] * D, rot[1] * D, rot[2] * D)), v3(s)));
      if (s[0] * s[1] * s[2] < 0) for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let j = 0; j < 3; j++) { const b = a.array, x = b[(i + 1) * 3 + j]; b[(i + 1) * 3 + j] = b[(i + 2) * 3 + j]; b[(i + 2) * 3 + j] = x; }
      const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const q = typeof color === 'function' ? color(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) : color;
        (q?.isColor ? _c.copy(q) : _c.set(q)).toArray(c, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const key = (surface || '') + '|' + glow, bin = bins[part];
      if (!bin.has(key)) bin.set(key, []);
      bin.get(key).push(g);
      return k;
    },
    mix: (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, t))),
    // ---- shapes
    box: (w, h, d, bevel = 0.006) => k.plate([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, bevel),
    // a flat outline [[x, y], ...] made d thick, centred on z; bevel eats into it. holes: more outlines. curve: smooth through the points
    plate(points, d, bevel = 0.006, { holes = [], curve = false, steps = 1 } = {}) {
      const line = pts => (curve ? new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), true).getPoints(pts.length * 5).slice(0, -1).map(p => new THREE.Vector2(p.x, p.y)) : pts.map(v2));
      const s = new THREE.Shape(line(points)); for (const h of holes) s.holes.push(new THREE.Path(line(h)));
      const b = Math.min(bevel, d * 0.49), g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, steps, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 6 });
      return g.translate(0, 0, -(d - 2 * b) / 2);
    },
    turn: (profile, segs = 12) => new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(0, p[0]), p[1])), segs),       // [[radius, y], ...] from the bottom up
    rod: (r, h, segs = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, segs),
    ball: (r, a = 12, b = 8) => new THREE.SphereGeometry(r, a, b),
    ring: (r, thick, segs = 18, around = 6) => new THREE.TorusGeometry(r, thick, around, segs),       // lies in the XY plane
    gem: (r, detail = 0) => new THREE.OctahedronGeometry(r, detail),
    // a tube through points; r may be a function of 0..1 along it
    tube(points, r, segs = 20, around = 7) {
      const path = new THREE.CatmullRomCurve3(points.map(v3)), g = new THREE.TubeGeometry(path, segs, 1, around, false), p = g.attributes.position;
      for (let i = 0; i <= segs; i++) { const c = path.getPointAt(i / segs), w = typeof r === 'function' ? r(i / segs) : r; for (let j = 0; j <= around; j++) { const q = i * (around + 1) + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * w, c.y + (p.getY(q) - c.y) * w, c.z + (p.getZ(q) - c.z) * w); } }
      g.computeVertexNormals(); return g;
    },
    bend(geo, fn) { const p = geo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); return geo; },      // move every point
  };
  return { k, bins };
}

function make(piece) {
  const { k, bins } = workshop(), rig = piece.build(k) || {}, meshes = { body: [], motion: [] };
  let tris = 0;
  for (const part of ['body', 'motion']) for (const [key, list] of bins[part]) {
    const [surface, glow] = key.split('|'), geo = mergeGeometries(list);
    geo.userData.shared = true; tris += geo.attributes.position.count / 3;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
    if (surface) mat.name = 'srfw_' + surface;
    if (+glow) { mat.userData.glow = +glow; mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;'); }; mat.customProgramCacheKey = () => 'siegeglow'; mat.emissive.set('#ffffff'); mat.emissiveIntensity = +glow; }
    meshes[part].push([geo, dress(mat, { projected: true })]);
  }
  return { rig, meshes, tris };
}

// Worn by one of a crowd (js/simple.js) a piece is one small mesh in its own paint, without tiles: made from the whole one the first time
// somebody that far off wears it, one piece at a time so that no frame waits for a dozen.
const far = new Map(); let farAt = 0;
function farShape(id) {
  if (far.has(id)) return far.get(id);
  if (performance.now() - farAt < 40) return null;
  const { meshes } = built.get(id), pos = [], nor = [], col = [];
  for (const [g, m] of [...meshes.body, ...meshes.motion]) {
    const lit = m.userData.glow ? 1 + 0.5 * Math.min(1, m.userData.glow) : 1, a = g.attributes;
    for (let i = 0; i < a.position.count; i++) { pos.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); nor.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); col.push(Math.min(1, a.color.getX(i) * lit), Math.min(1, a.color.getY(i) * lit), Math.min(1, a.color.getZ(i) * lit), 1); }
  }
  const n = pos.length / 3, none = size => new Float32Array(n * size), sw = none(4); for (let i = 0; i < n; i++) sw[i * 4] = 1;
  const idx = simplify({ pos, nor, col, uv: none(2), si: none(4), sw, mat: none(4), idx: Uint32Array.from({ length: n }, (_, i) => i) }, { error: 0.012, ratio: 0.18 });
  const g = new THREE.BufferGeometry(), take = (from, size, out) => { const o = new Float32Array(idx.length * out); idx.forEach((v, i) => { for (let k = 0; k < out; k++) o[i * out + k] = from[v * size + k]; }); return new THREE.BufferAttribute(o, out); };
  g.setAttribute('position', take(pos, 3, 3)); g.setAttribute('normal', take(nor, 3, 3)); g.setAttribute('color', take(col, 4, 3)); g.userData.shared = true;
  far.set(id, g); farAt = performance.now(); return g;
}

export const farPaint = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
export function fadeAlong(to, from) { to.opacity = from.opacity; to.emissive.copy(from.userData.glow ? to.emissive : from.emissive); if (to.transparent !== from.transparent) { to.transparent = from.transparent; to.needsUpdate = true; } }

/** -> { node, animate(t, walk, attack, cast), tris }, as js/legend-models.js gives for the story's own. */
export function siegeModel(piece) {
  if (!built.has(piece.id)) built.set(piece.id, make(piece));
  const { rig, meshes, tris } = built.get(piece.id), node = new THREE.Group(), body = new THREE.Group(), pivot = new THREE.Group(), glows = [];
  node.name = piece.id;
  const fill = (list, into, off) => { for (const [g, m] of list) { const mat = m.clone(); if (m.userData.glow) { mat.onBeforeCompile = m.onBeforeCompile; mat.customProgramCacheKey = m.customProgramCacheKey; glows.push(mat); } const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; if (off) mesh.position.fromArray(off).negate(); into.add(mesh); } };
  fill(meshes.body, body); fill(meshes.motion, pivot, rig.pivot || [0, 0, 0]);
  const home = rig.pivot || [0, 0, 0]; pivot.position.fromArray(home);
  node.add(body, pivot);
  function animate(t, walk = 0, attack = 1, cast = 0) {
    const hit = Math.max(0, 1 - Math.abs(attack - 0.43) * 3), power = Math.max(hit, cast);
    for (const m of glows) m.emissiveIntensity = m.userData.glow * (0.85 + 0.15 * Math.sin(t * 3) + power * 0.6);
    pivot.position.fromArray(home); rig.animate?.({ t, walk, hit, cast, power, pivot, home });
  }
  animate(0);
  // on: the simple mesh instead, for what is held (what is worn goes into one mesh: wear.js crowdWear). Called every frame while it is on, to
  // fade along. A piece that finds its own place in animate (still: false) stays as it is.
  let simple = null;
  function lod(on) {
    if (on && !simple) {
      const g = piece.still === false || /^(lute|horn|drum|thrown)$/.test(piece.base) ? null : farShape(piece.id); if (!g) return;
      simple = new THREE.Mesh(g, farPaint()); simple.name = 'simple'; node.add(simple);
    }
    if (!simple) return;
    body.visible = pivot.visible = !on; simple.visible = on; if (on) fadeAlong(simple.material, (body.children[0] || pivot.children[0]).material);
  }
  return { node, animate, tris, lod, far: () => farShape(piece.id), paint: () => (body.children[0] || pivot.children[0]).material };
}
