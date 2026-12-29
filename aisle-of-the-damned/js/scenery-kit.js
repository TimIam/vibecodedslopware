// Model files drawn as instances (the dungeon kit, the city kit): which material each part of a GLB gets.
// A part names its material (docs/ART-2.md): srf_* / srfw_* come from the shared surface library (js/surfaces.js
// dress()), glow_* are shared by name and brighten at night, water is the props' water, anything else is painted
// vertex colour (MATS.env). Everything keeps the see-through window round the hero.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MATS, glowMats, loadAtlas, scatter, seeThrough } from './scenery-scatter.js';
import { dress, surfaceOf } from './surfaces.js';
import * as Warm from './warm.js';
import { refine } from './lod-batch.js';

const byName = new Map();
export function partMaterial(mat) {
  const name = mat?.name || 'env', ds = mat?.side === THREE.DoubleSide, key = name + (ds ? '|2' : '');
  if (name.startsWith('glow_')) { if (!glowMats.has(name)) { mat.userData.base = mat.emissiveIntensity; glowMats.set(name, seeThrough(mat)); } return glowMats.get(name); }
  if (name === 'water') return MATS.water;
  if (byName.has(key)) return byName.get(key);
  const use = surfaceOf(name) ? seeThrough(dress(mat)) : ds || name === 'env_ds' ? MATS.env_ds : MATS.env;
  byName.set(key, use);
  return use;
}

// The same material for a BatchedMesh. The hooks that look an instance up (wind, surfaces) read instanceMatrix; in a
// batch that is batchingMatrix. Glows are shared by name (the night brightens them) and look nothing up.
const batched = new WeakMap();
function forBatch(mat) {
  if (mat.name?.startsWith('glow_') || !(mat.isMeshStandardMaterial || mat.isMeshDepthMaterial)) return mat;
  if (!batched.has(mat)) {
    const c = mat.clone();
    c.onBeforeCompile = (s, r) => { mat.onBeforeCompile(s, r); s.vertexShader = s.vertexShader.replaceAll('USE_INSTANCING', 'USE_BATCHING').replaceAll('instanceMatrix', 'batchingMatrix'); };
    c.customProgramCacheKey = () => mat.customProgramCacheKey() + '|batch';
    batched.set(mat, c);
  }
  return batched.get(mat);
}

// A GLB as { node name -> [{ geometry, material, glow, src }] }: its top-level nodes are its models, each with its
// parts in the node's own space. src is the material as the file has it.
const files = new Map();
export function loadParts(file) {
  if (files.has(file)) return files.get(file);
  Warm.loads(1);
  const p = new Promise(res => new GLTFLoader().load(new URL(`../assets/blockout/${file}.glb`, import.meta.url).href, res, undefined, () => res(null))).then(g => {
    Warm.loads(-1);
    const out = new Map();
    if (!g) return out;
    for (const node of g.scene.children) {
      const list = [], inv = new THREE.Matrix4();
      node.position.set(0, 0, 0); node.updateMatrixWorld(true); inv.copy(node.matrixWorld).invert();
      node.traverse(m => {
        if (!m.isMesh) return;
        const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
        const same = local.equals(new THREE.Matrix4()), geometry = same ? m.geometry : m.geometry.clone().applyMatrix4(local);
        geometry.userData.shared = true;
        list.push({ geometry, material: partMaterial(m.material), glow: !!m.material.name?.startsWith('glow_'), src: m.material });
      });
      out.set(node.name, list);
    }
    return out;
  });
  files.set(file, p);
  return p;
}

// Many different models, one draw a material: a BatchedMesh for each material. add() everything, then build(). Items:
// { x, y, z, rot, tilt, roll, sx, sy, sz, color }. add() returns a handle whose show(on) hides or shows that item.
// look(x, z, hw, hd, yaw) shows what the camera sees of the ground: a box round (x, z), hw to its left and right, hd up and
// down the screen, turned as the camera is (yaw: js/camrig.js), wider for a thing by its height (it shows, or throws a shadow, from outside the view). Call it when the view has moved, not every frame. (three's own
// per-object culling writes a table to the GPU for every batch in every pass.)
const euler = new THREE.Euler(), quat = new THREE.Quaternion(), vp = new THREE.Vector3(), vs = new THREE.Vector3(), mtx = new THREE.Matrix4(), tint = new THREE.Color();
const matrixOf = it => mtx.compose(vp.set(it.x, it.y || 0, it.z), quat.setFromEuler(euler.set(it.tilt || 0, it.rot || 0, it.roll || 0, 'YXZ')), vs.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1));
export function batcher(group) {
  const bins = new Map(), clean = new Map(), built = [], models = [];
  // every part in the same attribute layout: float position and uv, byte normal, short colour
  const plain = g => {
    if (clean.has(g)) return clean.get(g);
    const n = g.attributes.position.count, o = new THREE.BufferGeometry(), P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint16Array(n * 4).fill(65535), U = new Float32Array(n * 2), I = new Uint32Array(g.index ? g.index.count : n), { position: p, normal: q, color: c, uv: u } = g.attributes;
    for (let i = 0; i < n; i++) {
      P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i);
      if (q) { N[i * 4] = q.getX(i) * 127; N[i * 4 + 1] = q.getY(i) * 127; N[i * 4 + 2] = q.getZ(i) * 127; }
      if (c) { C[i * 4] = c.getX(i) * 65535; C[i * 4 + 1] = c.getY(i) * 65535; C[i * 4 + 2] = c.getZ(i) * 65535; }
      if (u) { U[i * 2] = u.getX(i); U[i * 2 + 1] = u.getY(i); }
    }
    for (let i = 0; i < I.length; i++) I[i] = g.index ? g.index.getX(i) : i;
    o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); o.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setIndex(new THREE.BufferAttribute(I, 1));
    clean.set(g, o); return o;
  };
  const set = h => { const v = h.on && h.near; if (v !== h.drawn) { h.drawn = v; h.b.news = true; h.b.mesh.setVisibleAt(h.id, v); h.b.count += v ? 1 : -1; } };
  return {
    look(x, z, hw, hd, yaw = Math.PI / 4, eye = null) {      // eye { x, z, side }: where it is seen from on the ground, and how wide (metres to a side for each ahead): small things far from there are left out, and what is not in front
      const c = Math.cos(yaw), s = Math.sin(yaw);
      // near by everything stays, seen or not: it may throw a shadow into the picture
      const ahead = (dx, dz, pad) => { const d = Math.hypot(dx, dz); return d < 26 + pad * 13 && (d < 36 + pad || Math.abs(dx * c - dz * s) < (-dx * s - dz * c) * eye.side + 20 + pad); };
      for (const b of built) { for (const h of b.items) { const dx = h.it.x - x, dz = h.it.z - z; h.near = Math.abs(dx * c - dz * s) < hw + h.pad && Math.abs(dx * s + dz * c) < hd + h.pad && (!eye || ahead(h.it.x - eye.x, h.it.z - eye.z, h.pad)); set(h); } b.mesh.visible = b.count > 0; }
    },
    add(parts, it, cast = true) {
      const ids = [];
      for (const p of parts || []) {
        const key = p.material.uuid + (cast && !p.glow ? '|s' : '');
        let b = bins.get(key); if (!b) bins.set(key, b = { material: p.material, depth: p.depth, cast: cast && !p.glow, glow: p.glow, geos: new Map(), items: [], mesh: null, count: 0 });
        const h = { b, g: p.geometry, it, id: -1, on: true, near: true, drawn: true }; b.geos.set(p.geometry, 0); b.items.push(h); ids.push(h);
      }
      if (ids.length) models.push({ parts, handles: ids, it });
      return { show(on) { for (const h of ids) { h.on = on; set(h); } } };
    },
    build() {
      for (const b of bins.values()) {
        const geos = [...b.geos.keys()].map(plain), m = b.mesh = new THREE.BatchedMesh(b.items.length, geos.reduce((n, g) => n + g.attributes.position.count, 0), geos.reduce((n, g) => n + g.index.count, 0), forBatch(b.material));
        [...b.geos.keys()].forEach((g, i) => b.geos.set(g, m.addGeometry(geos[i])));
        const tinted = !b.glow && b.items.some(h => h.it.color);
        for (const h of b.items) {
          const it = h.it, bs = h.g.boundingSphere || (h.g.computeBoundingSphere(), h.g.boundingSphere); h.pad = (bs.radius + Math.hypot(bs.center.x, bs.center.z)) * Math.max(it.sx ?? 1, it.sz ?? 1) + 1.3 * Math.max(0, bs.center.y) * (it.sy ?? 1); h.id = m.addInstance(b.geos.get(h.g));
          m.setMatrixAt(h.id, matrixOf(it));
          if (tinted) m.setColorAt(h.id, tint.set(it.color || '#fff'));
        }
        m.sortObjects = m.perObjectFrustumCulled = m.frustumCulled = false; b.count = b.items.length; built.push(b); m.castShadow = b.cast; m.receiveShadow = true; m.name = 'batch'; if (b.depth) m.customDepthMaterial = forBatch(b.depth); group.add(m); Warm.add(m);
      }
      bins.clear(); clean.clear(); refine({ group, built, models, plain, matrixOf });
    },
  };
}

// The props atlas's own models as parts, so that they can go in a batch with the rest. A prop may come as one geometry
// with a group and a material for each of its surfaces: here every material is a part of its own again.
const props = new Map();                 // the same ones for every town: their simpler shapes are known by them (lod-batch.js)
export async function propParts(names) {
  await loadAtlas();
  const split = im => {
    const g = im.geometry, base = { glow: !im.castShadow && !!im.material.name?.startsWith('glow_'), depth: im.customDepthMaterial };
    if (!Array.isArray(im.material)) return [{ ...base, geometry: g, material: im.material }];
    return g.groups.map(({ start, count, materialIndex }) => {
      const o = new THREE.BufferGeometry(), at = new Map(), idx = new Uint32Array(count);
      for (let i = 0; i < count; i++) { const v = g.index ? g.index.getX(start + i) : start + i; if (!at.has(v)) at.set(v, at.size); idx[i] = at.get(v); }
      for (const [name, b] of Object.entries(g.attributes)) { const n = b.itemSize, v = new Float32Array(at.size * n); for (const [from, to] of at) for (let c = 0; c < n; c++) v[to * n + c] = b.getComponent(from, c); o.setAttribute(name, new THREE.BufferAttribute(v, n)); }
      o.setIndex(new THREE.BufferAttribute(idx, 1)); o.userData.shared = true;
      return { ...base, geometry: o, material: im.material[materialIndex] };
    });
  };
  return new Map(names.map(n => { if (!props.has(n)) props.set(n, scatter(n, [{ x: 0, z: 0 }]).children.flatMap(im => { const list = split(im); im.dispose(); return list; })); return [n, props.get(n)]; }));
}
