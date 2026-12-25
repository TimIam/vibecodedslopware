// The Endgame is 3D, the secret level: the fen ("The Udderly Secret Level", 2D: the-endgame-is-me/js/levels/fen.js).
// An endless night marsh, one 720 × 480 tile that wraps both ways. Nothing here is a prop: the level is its ground
// (land and shallow water straight from the rules' grid g.map.marsh, since wading is a rule), a scatter of lily
// pads, reeds, bulrushes and bog cotton at the very spots the 2D ground paints them, the dark with its pool of light
// round the boss, will-o'-the-wisps, mist, the Suicide Steers, the Minotaur, the blasts and their flooding craters.
// docs/level-fen.md is the manual.

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { REAL } from '../look3d.js';   // (the stylized-realism look: everything it changes here stands behind this)

const TAU = Math.PI * 2, MW = 720, MH = 480, CS = 4;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const wrap = (v, n) => ((v % n) + n) % n;
const fract = v => v - Math.floor(v);
const smooth = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const col = c => new THREE.Color(c);

// the rules' own test (fen.js shallowAt): 4 px cells, 1 = shallow water, wrapping both ways
const shallow = (m, x, y) => { const M = m?.marsh; return !!M && M.a[wrap(Math.floor(y / CS), M.rows) * M.cols + wrap(Math.floor(x / CS), M.cols)] === 1; };

// the 2D darkness (fen.js over): nothing out to 30 px from the boss, 0.45 at 100, 0.78 from 170; here it goes on
// deepening past the 2D window (the 3D camera sees further), so the marsh is lost in the night before it repeats
const DARK = '#04070f';
const darkAt = d => d < 30 ? 0 : d < 100 ? (d - 30) / 70 * 0.45 : d < 170 ? 0.45 + (d - 100) / 70 * 0.33 : 0.78 + 0.15 * smooth(170, 400, d);

// ------------------------------------------------------------------------------------------------ the marsh grid

// distance in cells from every cell to the nearest cell of `kind` (a chamfer sweep, run twice so it goes round the wrap)
function distTo(a, cols, rows, kind) {
  const n = cols * rows, d = new Float32Array(n).fill(99), D = 1.4142;
  for (let i = 0; i < n; i++) if (a[i] === kind) d[i] = 0;
  const at = (c, r) => d[wrap(r, rows) * cols + wrap(c, cols)];
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      d[i] = Math.min(d[i], at(c - 1, r) + 1, at(c, r - 1) + 1, at(c - 1, r - 1) + D, at(c + 1, r - 1) + D);
    }
    for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      d[i] = Math.min(d[i], at(c + 1, r) + 1, at(c, r + 1) + 1, at(c + 1, r + 1) + D, at(c - 1, r + 1) + D);
    }
  }
  return d;
}
// what the ground shader and the scatter want to know about the grid, worked out once per map
const FIELDS = new WeakMap();
function fields(m) {
  let f = FIELDS.get(m);
  if (f) return f;
  const M = m.marsh, { cols, rows, a } = M;
  const toLand = distTo(a, cols, rows, 0), toWater = distTo(a, cols, rows, 1);
  // the shore, softened: a 1-2-1 blur of the cells (its 0.5 line stays on the cells' edges; corners round off)
  const soft = new Float32Array(cols * rows), K = [1, 2, 1];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += K[i + 1] * K[j + 1] * a[wrap(r + j, rows) * cols + wrap(c + i, cols)];
    soft[r * cols + c] = s / 16;
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 7) sum = (sum * 31 + a[i] + i) % 1000003;
  FIELDS.set(m, f = { cols, rows, toLand, toWater, soft, sum });
  return f;
}

// ------------------------------------------------------------------------------------------------ small meshes

// the dark: one screen-filling sheet drawn after everything solid and before the effects (as 2D lays its gradient
// over the world and under the particles). Each pixel finds its spot on the ground and dims by how far that is from
// the boss.
function darkMesh() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, fog: false,
    uniforms: { uBoss: { value: new THREE.Vector2() }, uCol: { value: col(DARK) }, uK: { value: 1 } },
    vertexShader: /* glsl */`varying vec3 vDir;
      void main() {
        vec4 f = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vDir = (inverse(viewMatrix) * vec4(f.xyz / f.w, 0.0)).xyz;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`uniform vec2 uBoss; uniform vec3 uCol; uniform float uK; varying vec3 vDir;
      void main() {
        float a = 0.93;
        if (vDir.y < -1e-4) {
          vec3 P = cameraPosition + vDir * (-cameraPosition.y / vDir.y);
          float d = distance(P.xz, uBoss);
          a = d < 30.0 ? 0.0 : d < 100.0 ? (d - 30.0) / 70.0 * 0.45 : d < 170.0 ? 0.45 + (d - 100.0) / 70.0 * 0.33 : 0.78 + 0.15 * smoothstep(170.0, 400.0, d);
        }
        gl_FragColor = vec4(uCol, a * uK);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1.5; mesh.name = 'fen-dark';
  mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

// an instanced copy of a static model whose instances are set every frame (the craters' pools)
function liveInstances(root, cap) {
  const group = new THREE.Group(), ims = [];
  if (!root) return { group, begin() {}, set() {}, end() {} };   // (no model yet: the level is built again when its file lands)
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh || o.userData.outline) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, cap);
    im.userData.local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true;
    group.add(im); ims.push(im);
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  return {
    group,
    begin() { n = 0; },
    set(x, h, y, rot, k) {
      if (n >= cap) return;
      m4.compose(p.set(x, h, y), q.setFromAxisAngle(up, rot), s.set(k, k, k));
      for (const im of ims) { im.setMatrixAt(n, _m.multiplyMatrices(m4, im.userData.local)); }
      n++;
    },
    end() { for (const im of ims) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; } },
  };
}
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// The scatter is thousands of small plants of a dozen kinds. As instanced batches per kind, material and chunk that
// was some 190 draw calls; instead each model is baked once to plain arrays (its materials' colours into vertex
// colours) and every plant of a chunk is written into one of two meshes: the still ones, and the ones that bend in
// the wind.
const BAKES = new WeakMap();
function bakeModel(root) {
  let b = BAKES.get(root);
  if (b !== undefined) return b;
  const pos = [], nor = [], colr = [], idx = [], surf = [];   // (surf: real look only, each vertex's own surface)
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), local = new THREE.Matrix4();
  root.traverse(o => {
    if (!o.isMesh || o.userData.outline || !o.geometry?.attributes?.position) return;
    const ge = o.geometry, P = ge.attributes.position, N = ge.attributes.normal, C = ge.attributes.color;
    const mats = Array.isArray(o.material) ? o.material : [o.material], base = pos.length / 3;
    const vm = new Uint8Array(P.count);
    if (mats.length > 1) for (const gr of ge.groups) { const end = Math.min(gr.start + gr.count, ge.index ? ge.index.count : P.count); for (let i = gr.start; i < end; i++) vm[ge.index ? ge.index.getX(i) : i] = gr.materialIndex || 0; }
    local.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(local);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(local); pos.push(v.x, v.y, v.z);
      if (N) n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); else n.set(0, 1, 0);
      nor.push(n.x, n.y, n.z);
      c.copy((mats[vm[i]] || mats[0])?.color || WHITE);
      if (C) { c.r *= C.getX(i); c.g *= C.getY(i); c.b *= C.getZ(i); }
      colr.push(c.r, c.g, c.b);
      if (REAL) surf.push((mats[vm[i]] || mats[0])?.userData?.surf | 0);
    }
    if (ge.index) for (let i = 0; i < ge.index.count; i++) idx.push(base + ge.index.getX(i)); else for (let i = 0; i < P.count; i++) idx.push(base + i);
  });
  b = pos.length ? { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(colr), idx: new Uint32Array(idx), nv: pos.length / 3 } : null;
  if (b && REAL) b.surf = new Float32Array(surf);
  BAKES.set(root, b);
  return b;
}
const WHITE = new THREE.Color(1, 1, 1);
// list: [{ b (a bake), x, y, h, rot, s }] → one geometry
function mergeGeo(list) {
  let nv = 0, ni = 0;
  for (const t of list) { nv += t.b.nv; ni += t.b.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), colr = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const base = new Float32Array(nv * 2);                           // where each vertex's plant stands (see CRATER_GLSL)
  const surf = REAL ? new Float32Array(nv) : null;
  let v0 = 0, i0 = 0;
  for (const t of list) {
    const b = t.b, c = Math.cos(t.rot), s = Math.sin(t.rot), k = t.s, P = b.pos, N = b.nor, n3 = b.nv * 3, o = v0 * 3;
    // (a turn about Y as THREE's: x' = x cos + z sin, z' = -x sin + z cos)
    for (let i = 0; i < n3; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2], nx = N[i], nz = N[i + 2];
      pos[o + i] = t.x + (x * c + z * s) * k; pos[o + i + 1] = t.h + y * k; pos[o + i + 2] = t.y + (-x * s + z * c) * k;
      nor[o + i] = nx * c + nz * s; nor[o + i + 1] = N[i + 1]; nor[o + i + 2] = -nx * s + nz * c;
    }
    colr.set(b.col, o);
    if (surf && b.surf) surf.set(b.surf, v0);
    for (let i = 0, e = b.nv * 2, o2 = v0 * 2; i < e; i += 2) { base[o2 + i] = t.x; base[o2 + i + 1] = t.y; }
    const I = b.idx;
    for (let i = 0; i < I.length; i++) idx[i0 + i] = I[i] + v0;
    v0 += b.nv; i0 += I.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 2));
  if (surf) g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
// A blast clears the ground (2D paints the crater over the reeds and pads): a plant whose foot stands inside one of
// the craters nearest the boss is folded away to a point under the ground. uCr: x, y, radius.
const N_CR = 40;
const CRATER_HEAD = `attribute vec2 aBase; uniform vec3 uCr[${N_CR}]; uniform int uCrN;`;
const CRATER_GLSL = /* glsl */`if (uCrN > 0) {
      vec2 bw = (modelMatrix * vec4(aBase.x, 0.0, aBase.y, 1.0)).xz;
      for (int i = 0; i < ${N_CR}; i++) {
        if (i >= uCrN) break;
        vec2 dd = bw - uCr[i].xy;
        if (dot(dd, dd) < uCr[i].z * uCr[i].z) { transformed = vec3(aBase.x, -3.0, aBase.y); break; }
      }
    }`;
// the plants' two materials, one pair per built level (dropped with it)
function scatterMats(ctx) {
  // (real look: the real models carry both faces of every blade with one normal for the two, as Level 1's grass does,
  // and each vertex its material's surface: wet pads, straw reeds, bark)
  const O = REAL ? { color: col('#ffffff'), vertexColors: true, side: THREE.FrontSide, vsurf: true } : { color: col('#ffffff'), vertexColors: true, side: THREE.DoubleSide };
  const still = ctx.toon({ ...O });
  const sway = ctx.toon({ ...O });
  const craters = { uCr: { value: Array.from({ length: N_CR }, () => new THREE.Vector3()) }, uCrN: { value: 0 } };
  ctx.patchWorld(still, { key: 'fen-still', uniforms: craters, vertexHead: CRATER_HEAD, vertexBegin: `{ ${CRATER_GLSL} }` });
  // (as the engine's grass bends, with the phase taken from where the plant stands in the tile)
  ctx.patchWorld(sway, {
    key: 'fen-sway', uniforms: craters,
    vertexHead: 'uniform float uTime; uniform vec2 uWind; ' + CRATER_HEAD,
    vertexBegin: /* glsl */`{
      float hk = clamp(position.y / 5.5, 0.0, 1.5); hk *= hk;
      float ph = uTime * 1.7 + position.x * 0.09 + position.z * 0.13;
      float gust = 0.6 + 0.4 * sin(uTime * 0.5 + position.x * 0.02);
      vec2 wd = normalize(uWind + vec2(0.001));
      float sw = (sin(ph) * 0.55 + 0.45) * gust * hk * 0.8;
      transformed.x += wd.x * sw; transformed.z += wd.y * sw;
      ${CRATER_GLSL}
    }`,
  });
  return { still, sway, craters };
}

// the Minotaur's health bar (2D: 24 × 2 px of red on ink over his head), a card that faces the camera
function healthBar() {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1);
  const mk = (c, order) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col(c), depthTest: false, depthWrite: false, transparent: true, fog: false })); m.renderOrder = order; m.frustumCulled = false; g.add(m); return m; };
  const back = mk('#14100c', 9.1), fill = mk('#e8402a', 9.2);
  back.scale.set(26, 3.6, 1);
  g.visible = false; g.name = 'fen-mino-bar';
  return { g, back, fill };
}

// where a patch of a rigged model's material sits against one of its bones at rest (the steer's fuse spark against
// its body, the Minotaur's eyes against his head), so a light can ride on the animated bone
const SOCKETS = new WeakMap();
function sockets(rec, role, boneName, split) {
  let all = SOCKETS.get(rec);
  if (!all) SOCKETS.set(rec, all = {});
  if (all[role] !== undefined) return all[role];
  let out = null;
  try {
    rec.scene.updateMatrixWorld(true);
    const bone = rec.scene.getObjectByName(boneName), pts = [];
    rec.scene.traverse(o => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material], P = o.geometry.attributes.position, ix = o.geometry.index;
      const want = mi => { const mt = mats[mi] || mats[0]; return (mt?.userData?.role || mt?.name || '').toLowerCase() === role; };
      const groups = o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: ix ? ix.count : P.count, materialIndex: 0 }];
      for (const gr of groups) {
        if (!want(gr.materialIndex || 0)) continue;
        const end = Math.min(gr.start + gr.count, ix ? ix.count : P.count);
        for (let i = gr.start; i < end; i++) pts.push(new THREE.Vector3().fromBufferAttribute(P, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld));
      }
    });
    if (bone && pts.length) {
      const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
      const mean = l => l.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / l.length).applyMatrix4(inv);
      if (split) {
        // (two eyes: one each side of the model's length; it faces +X, so its sides are ±Z)
        const c = pts.reduce((s, p) => s + p.z, 0) / pts.length, L = pts.filter(p => p.z < c), R = pts.filter(p => p.z >= c);
        out = { bone: boneName, at: [L, R].filter(l => l.length).map(mean) };
      } else out = { bone: boneName, at: [mean(pts)] };
    }
  } catch { out = null; }
  return all[role] = out;
}

// ------------------------------------------------------------------------------------------------ the critters

// a rigged critter drawn here instead of by world3d's default (which would face a steer east or west and has no
// place for the Minotaur's own clips): the view comes from the same pool world3d uses
function actor(c, g, api, kind, outline, tint) {
  const rec = api.models.critter?.[kind];
  if (!rec) return null;
  const v = api.view(c, 'critter:' + kind, () => api.fromModel(rec, { outline, tint }, null, 1));
  if (!v.inst) return null;
  return v;
}
const lightOn = (v, sk, i, out) => {
  const bone = (v.bones ||= {})[sk.bone] ||= v.inst.scene.getObjectByName(sk.bone);
  if (!bone) return null;
  return out.copy(sk.at[i]).applyMatrix4(bone.matrixWorld);
};

const AGE = new WeakMap();                 // seconds each steer has been in the world, as the renderer saw it
function steerSync(c, g, api, dt, t) {
  const v = actor(c, g, api, 'fen_steer', 0.1);
  if (!v) return false;                    // (no model yet: world3d's blob)
  const age = (AGE.get(c) ?? (g.t < 0.5 ? 9 : 0)) + dt;
  AGE.set(c, age);
  if (!api.seenBox(c.x, c.y, 40)) { v.root.visible = false; return true; }
  const st = api.track(v, c.x, c.y, g), b = g.boss, m = g.map;
  const dx = b.x - c.x, dy = b.y - c.y, d = Math.hypot(dx, dy) || 1;
  const far = d > (v.fenFar ? 165 : 180), lean = (far ? 1 : 0) + (far || age < 0.9 ? 2 : 0);
  if (v.fenLean !== lean) {
    v.fenFar = far; v.fenLean = lean;
    v.inst.scene.traverse(o => { if (o.userData.outline) o.visible = !(lean & 2); else if (o.isMesh) o.castShadow = !far; });
  }
  // which way it looks: the way the rules walk it (at the boss, weaving); a dancer faces its partner, east or west
  const want = c.dance ? (c.fx < 0 ? Math.PI : 0)
    : Math.atan2(dy / d + Math.cos(g.t * 1.1 + c.seed) * 0.35, dx / d + Math.sin(g.t * 1.3 + c.seed) * 0.35);
  st.yaw = st.yaw == null || c.dance ? want : st.yaw + angD(want, st.yaw) * Math.min(1, dt * 7);
  // wading: up to its hocks where the rules say shallow water
  const wade = shallow(m, c.x, c.y) ? -1.1 : 0;
  st.h = st.h == null ? wade : st.h + (wade - st.h) * Math.min(1, dt * 5);
  v.root.position.set(c.x, st.h, c.y);
  v.root.rotation.set(0, -st.yaw, 0);
  let clip;
  if (c.dance) {
    const pair = c.dance.partner != null && g.critters.some(o => o.id === c.dance.partner && !o.dead);
    const name = pair ? 'dance_pair' : 'dance_solo', dur = v.inst.byName?.get(name)?.duration || 1;
    clip = { clip: name, alt: ['dance_solo', 'idle'], loop: true, sync: fract(c.dance.t / dur) * dur, fade: 0.25 };
  } else if (c.moving) clip = { clip: 'walk', loop: true, speed: clamp((st.pace || 10) / 9, 0.6, 2.4), fade: 0.12 };
  else clip = { clip: 'idle', loop: true, fade: 0.3 };
  api.animate(v, clip, dt);
  api.tintView(v, { flash: c.hitT > 0 ? 0.55 : 0, alpha: age < 0.9 ? Math.max(0.1, Math.round(age / 0.9 * 10) / 10) : 1 });
  // the lit fuse: a spark that rides on the keg, burning faster and brighter the nearer it gets to going off
  const sk = sockets(api.models.critter.fen_steer, 'spark', 'body');
  const near = c.dance ? 0 : sat(1 - (d - (b.r + 8)) / 46);
  const fl = 0.55 + 0.45 * Math.sin(t * (9 + near * 22) + c.seed * 7.1);
  let px = c.x, ph = 8.4 + st.h, py = c.y;
  if (sk) { v.root.updateMatrixWorld(true); if (lightOn(v, sk, 0, _v)) { px = _v.x; ph = _v.y; py = _v.z; } }
  api.glow.add(px, ph + 0.2, py, near > 0.5 && fl > 0.6 ? '#fff0b0' : '#ffb02a', (0.55 + 0.45 * fl) * (c.dance ? 0.5 : 1), 1.3 + near * 1.3 * fl);
  api.glow.add(px, ph + 0.2, py, '#ff7a20', 0.16 + 0.2 * near * fl, 4 + near * 4);
  return true;
}

// (his coat a shade lighter than the model's: he is met in the half dark, and must not be a black shape in it)
const MINO_TINT = { fur: '#8a5a3a', fur_dark: '#553424', skin: '#c48c62', cloth: '#a23c2c', leather: '#6a4428' };
function minoClip(c, st) {
  const m = c.mino || {};
  if (m.atk != null) return { clip: 'swing', loop: false, sync: m.atk, fade: 0.05 };
  switch (m.state) {
    case 'roar': return { clip: 'roar', loop: false, sync: m.t || 0, fade: 0.1 };
    case 'wind': return { clip: 'wind', loop: true, fade: 0.1 };
    case 'charge': return { clip: 'charge', alt: ['run', 'walk'], loop: true, fade: 0.06 };
    case 'gloat': return { clip: 'laugh', alt: ['idle'], loop: true, fade: 0.25 };
  }
  // (walk: made for 17 px a second)
  if (c.moving) return { clip: 'walk', loop: true, speed: clamp((st.pace || 17) / 17, 0.5, 2), fade: 0.15 };
  return { clip: 'idle', loop: true, fade: 0.25 };
}
function minoSync(c, g, api, dt, t) {
  const v = actor(c, g, api, 'fen_mino', 0.12, MINO_TINT);
  if (!v) return false;
  if (!api.seenBox(c.x, c.y, 60)) { v.root.visible = false; return true; }
  const st = api.track(v, c.x, c.y, g), m = c.mino || {};
  const face = c.face ?? (c.fx < 0 ? Math.PI : 0);
  st.yaw = st.yaw == null ? face : st.yaw + angD(face, st.yaw) * Math.min(1, dt * (m.state === 'charge' ? 20 : 9));
  const wade = shallow(g.map, c.x, c.y) ? -1.4 : 0;
  st.h = st.h == null ? wade : st.h + (wade - st.h) * Math.min(1, dt * 5);
  // (winding up to charge he shudders on the spot, as the 2D sprite jitters a pixel)
  const jit = m.state === 'wind' ? (Math.floor(g.t * 12) % 2) * 0.5 : 0;
  v.root.position.set(c.x + Math.cos(st.yaw) * jit, st.h, c.y + Math.sin(st.yaw) * jit);
  v.root.rotation.set(0, -st.yaw, 0);
  api.animate(v, minoClip(c, st), dt);
  // the red pulse while he winds up a charge or a roar (2D: #ff3a1a at 0.3 + 0.3 sin 20t); white when hit
  // In the dark his coat is given a little light of its own, more the further he is from the boss's light: toon
  // shading under the night's moon would leave him a black shape under the dark sheet, where 2D shows a dim figure
  const hot = m.state === 'wind' || m.state === 'roar';
  const dk = Math.round(darkAt(Math.hypot(c.x - g.boss.x, c.y - g.boss.y)) * 0.62 * 20) / 20;
  if (c.hitT > 0) api.tintView(v, { flash: 0.5 });
  else if (hot) api.tintView(v, { tint: '#ff3a1a', tintK: Math.round((0.3 + 0.3 * Math.sin(g.t * 20)) * 10) / 10, glow: { c: '#ff3a1a', k: Math.max(0.25, dk) } });
  else api.tintView(v, dk > 0 ? { glow: { c: '#c98a5c', k: dk } } : {});
  // his eyes burn in the dark
  const sk = sockets(api.models.critter.fen_mino, 'glow', 'head', true);
  if (sk) {
    v.root.updateMatrixWorld(true);
    for (let i = 0; i < sk.at.length; i++) if (lightOn(v, sk, i, _v)) {
      api.glow.add(_v.x, _v.y, _v.z, '#ff5a30', 1, (hot ? 1.7 : 1.25) + dk);
      api.glow.add(_v.x, _v.y, _v.z, '#ff3a1a', (hot ? 0.34 : 0.2) + dk * 0.3, (hot ? 6 : 4) + dk * 5);
    }
  }
  // charging through the shallows he throws up spray (the rules' own splash parts are drawn by fx)
  return true;
}

// ------------------------------------------------------------------------------------------------ the module

const LAND = {
  storybook: ['#232c1a', '#33421f', '#465a28', '#5f7634'],
  moonrise: ['#13122a', '#262644', '#37455c', '#667c6d'],
  ashen: ['#211926', '#41283a', '#653142', '#935748'],
  sugar: ['#464179', '#555591', '#6974a6', '#8b98bd'],
  storm: ['#142b37', '#1e4241', '#225847', '#468254'],
  choir: ['#19151d', '#242522', '#40412d', '#545539'],
  brass: ['#15191d', '#252c30', '#3d4543', '#5a5a48'],
  dust: ['#241f19', '#30322a', '#4c4c31', '#62623e'],
};       // peat-dark moss up to pale sedge
const WATER = {
  storybook: ['#0c2831', '#143c47', '#1f5560', '#33777c'],
  moonrise: ['#091635', '#112952', '#125769', '#278f86'],
  ashen: ['#140f21', '#351d38', '#7b2230', '#c04729'],
  sugar: ['#27225f', '#483179', '#7161b8', '#3fbfce'],
  storm: ['#0e2341', '#163969', '#1d7089', '#4c9f9f'],
  choir: ['#142014', '#223718', '#365816', '#5f7b31'],
  brass: ['#0c1c22', '#153a40', '#1f6863', '#d08a3a'],
  dust: ['#152714', '#3c561e', '#658c25', '#add733'],
};      // deep to shallow
const REAL_LIGHT = { env: 1.0, hemiReal: 0.8, sunReal: 1.5, exposure: 1.2 };
const N_WISP = 40;
// Real look: the water is the ground's own plane (the rules' grid is its mask), so its wetness is added by hand after
// the ground has been lit as earth: the diffuse is taken down, the night sky is mirrored in it (more at a grazing
// angle) and the moon glitters on small wind ripples, which fade into a sheen where they are smaller than a pixel.
const WATER_LIGHT = /* glsl */`
      if (gFenWet > 0.01) {
        vec2 fq = vEgWorld.xz;
        vec2 f1 = fq * vec2(0.5, 1.0) + vec2(uTime * 0.33, uTime * 0.21);
        vec2 f2 = fq * vec2(2.1, 1.3) - vec2(uTime * 0.27, -uTime * 0.3);
        float fe = 0.14;
        float fh0 = eg_noise(f1) * 0.62 + eg_noise(f2) * 0.38;
        float fhx = eg_noise(f1 + vec2(fe * 0.5, 0.0)) * 0.62 + eg_noise(f2 + vec2(fe * 2.1, 0.0)) * 0.38;
        float fhz = eg_noise(f1 + vec2(0.0, fe)) * 0.62 + eg_noise(f2 + vec2(0.0, fe * 1.3)) * 0.38;
        vec3 fnW = normalize(vec3(-(fhx - fh0) / fe * 0.42, 1.0, -(fhz - fh0) / fe * 0.42));
        vec3 fnV = normalize((viewMatrix * vec4(fnW, 0.0)).xyz);
        vec3 fV = normalize(vViewPosition);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(fnV, fV), 0.0), 5.0);
        vec3 fadd = vec3(0.0);
        #ifdef USE_ENVMAP
          fadd += min(getIBLRadiance(fV, fnV, 0.3), vec3(0.6)) * fres;
        #endif
        #if NUM_DIR_LIGHTS > 0
        {
          float fnear = 1.0 - smoothstep(0.5, 1.7, length(fwidth(fq)));
          // (it comes in patches, where a breath of wind roughens the water, and is lost in the dark with everything else)
          fnear *= smoothstep(0.38, 0.66, eg_noise(fq / 21.0 + vec2(uTime * 0.045, 7.0))) * (1.0 - smoothstep(50.0, 220.0, distance(fq, uFenBoss)));
          float fsp = pow(max(dot(fnV, normalize(directionalLights[0].direction + fV)), 0.0), 520.0);
          fadd += directionalLights[0].color * (min(fsp, 1.0) * fnear * 0.5 + 0.004 * (1.0 - fnear));
        }
        #endif
        outgoingLight = outgoingLight * (1.0 - 0.38 * gFenWet) + fadd * gFenWet;
      }`;

export default {
  id: 'fen',
  assets: ['env_fen.glb', 'critter_fen_steer.glb', 'critter_fen_mino.glb'],
  get palette() { return style === 'sugar' ? {
    background:'#312456', fog:'#543d83', sky:['#212555','#653d95','#ff8fbc'], hills:false, clouds:false, cloudShadows:0,
    hemi:['#ddd7ff','#9886d1',1.37], sun:['#fadaff',2.1], fill:['#77c1fd',.73], beyond:'#382751',
  } : {
    // night: a cold moon for a sun, almost no sky; the boss stands in a pool of light, everything else sinks into
    // the dark (the sheet in darkMesh). No hills, no clouds: none could be seen
    background: DARK, fog: style==='brass' ? '#1d2526' : style==='dust' ? '#342f14' : style==='choir' ? '#151d0e' : style==='storm' ? '#0c2432' : '#060b14', sky: ['#02040a', '#050912', '#0a1320'],
    hemi: ['#9fc4d6', '#2c3a2a', 1.05], sun: ['#d4e6ff', 1.9], fill: ['#3d7a8a', 0.5],
    // (real look only: the night sky gives its environment map almost nothing, so the moon and the sky light carry
    // the marsh; see docs/real-look.md)
    ...(REAL ? REAL_LIGHT : {}),
    beyond: '#0a1210', hills: false, clouds: false, cloudShadows: 0,
    // effects: wet peat and marsh water (fx3d's own fen set is kept for what is left out here)
    dust: ['#3a3426', '#5c5a40', '#8a8c6c'], foot: '#8fa894', clod: '#3a2a1a', crack: ['#1c1a12', '#3a3424'],
    leaves: ['#5a7a3a', '#7a8a4a', '#3d5f2a', '#86a548', '#9aa86a'],
  }; },
  // (world3d draws the craters' mud rims from crater_1/2; the pools that seep in are drawn here)

  cacheKey(m) { return m.marsh ? `fen|${m.seed}|${fields(m).sum}` : undefined; },

  // ---- the ground: land or water from the rules' grid, painted soft
  ground(m, ctx) {
    if (!m.marsh) return null;
    const F = fields(m), { cols, rows } = F;
    // r: the softened shore (0.5 is the bank), g: how far out into the water, b: how far in from the bank, a: a
    // random per cell (all in cells of 4 px; the texture repeats with the tile)
    const mask = ctx.mask((x, y) => {
      const i = wrap(Math.floor(y / CS), rows) * cols + wrap(Math.floor(x / CS), cols);
      return [F.soft[i], F.toLand[i] / 8, F.toWater[i] / 8, hash(i, 5)];
    }, { cell: CS });
    return {
      key: 'fen',
      uniforms: {
        uMask: { value: mask }, uSeed: { value: ((m.seed || 0) % 1000) / 37 },
        uLand: { value: LAND[style].map(col) }, uWat: { value: WATER[style].map(col) },
        uMud: { value: col('#2e2417') }, uPeat: { value: col('#15120c') }, uGlint: { value: col('#a9e6e0') },
        ...(REAL ? { uFenBoss: (ctx.state.uBoss = { value: new THREE.Vector2(1e5, 1e5) }) } : {}),
      },
      fragmentHead: /* glsl */`uniform sampler2D uMask; uniform float uSeed; uniform vec3 uLand[4]; uniform vec3 uWat[4];
        uniform vec3 uMud; uniform vec3 uPeat; uniform vec3 uGlint;${REAL ? '\n        uniform vec2 uFenBoss; float gFenWet = 0.0;' : ''}`,
      light: REAL ? WATER_LIGHT : undefined,
      color: /* glsl */`
      vec2 uv = p / uEgMap.xy;
      vec4 mk = texture2D(uMask, uv);
      // the bank: the grid's own line, its corners rounded and its edge gently hand-wobbled (under 2 px)
      float wob = (eg_noise(p / 4.5 + 3.0) - 0.5) * 0.2 + (eg_noise(p / 1.7 + 11.0) - 0.5) * 0.08;
      float sh = mk.r + wob;
      float wet = smoothstep(0.46, 0.54, sh);
      // which way the bank faces, for a lit lip and a shaded one (the moon is in the north-west)
      vec2 e = 2.0 / uEgMap.xy;
      vec2 gr = vec2(texture2D(uMask, uv + vec2(e.x, 0.0)).r - texture2D(uMask, uv - vec2(e.x, 0.0)).r,
                     texture2D(uMask, uv + vec2(0.0, e.y)).r - texture2D(uMask, uv - vec2(0.0, e.y)).r);
      float faceL = clamp(dot(gr, vec2(-0.78, -0.62)) * 3.0, -1.0, 1.0);

      // ---- land: moss and sedge in broad soft patches, peat showing through, wet mud toward the water
      float n = eg_fbm(p / 42.0 + uSeed) * 0.7 + eg_noise(p / 10.0 + 20.0) * 0.3;
      vec3 land = mix(uLand[0], uLand[1], smoothstep(0.18, 0.4, n));
      land = mix(land, uLand[2], smoothstep(0.4, 0.58, n));
      land = mix(land, uLand[3], smoothstep(0.6, 0.8, n) * 0.8);
      float big = eg_fbm(p / 120.0 + uSeed * 0.31 + 9.0);
      land = mix(land, uLand[0] * 0.85, smoothstep(0.5, 0.3, big) * 0.5);
      land = mix(land, uLand[3] * vec3(1.1, 1.05, 0.8), smoothstep(0.56, 0.74, big) * 0.3);
      float st = eg_noise(vec2(p.x * 0.11 + p.y * 0.04, p.y * 0.55 - p.x * 0.08));
      land *= 0.9 + st * 0.18;
      // tussock dabs
      float tus = smoothstep(0.62, 0.8, eg_noise(p / 3.2 + 50.0)) * smoothstep(0.35, 0.6, n);
      land = mix(land, uLand[3] * 1.12, tus * 0.35);
      float inl = mk.b * 8.0;                                   // cells in from the water
      float mud = 1.0 - smoothstep(0.6, 2.6, inl + (eg_noise(p / 6.0 + 7.0) - 0.5) * 1.6);
      land = mix(land, uMud, mud * 0.7);
      // the lip of the bank: dark peat where it turns from the moon, a pale edge where it catches it
      float lip = smoothstep(0.26, 0.46, sh);
      land = mix(land, uPeat, lip * (0.55 - 0.3 * faceL));
      land = mix(land, uLand[3] * 1.25, lip * max(faceL, 0.0) * 0.3);

      // ---- water: shallow and green at the bank, deep and dark further out; slow glints drifting across it
      float out_ = max(mk.g * 8.0 - 0.6, 0.0);                  // cells out from the bank
      float deep = smoothstep(0.0, 5.0, out_ + (eg_noise(p / 14.0 + 31.0) - 0.5) * 1.5);
      vec3 water = mix(uWat[3], uWat[2], smoothstep(0.0, 0.3, deep));
      water = mix(water, uWat[1], smoothstep(0.25, 0.65, deep));
      water = mix(water, uWat[0], smoothstep(0.6, 1.0, deep));
      water *= 0.88 + 0.24 * eg_fbm(p / 55.0 + uTime * 0.015 + 4.0);
      vec2 rp = vec2(p.x * 0.13 + uTime * 0.11, p.y * 0.46 - uTime * 0.07);
      float rip = eg_noise(rp) * 0.65 + eg_noise(rp * 2.3 + 5.0) * 0.35;
      ${REAL ? '// (real look: the glints are the moon on the ripples, see WATER_LIGHT)' : 'water += uGlint * smoothstep(0.66, 0.74, rip) * (1.0 - smoothstep(0.74, 0.8, rip)) * (0.1 + 0.16 * deep);'}
      // weed and duckweed in the stillest shallows
      float weed = smoothstep(0.6, 0.78, eg_noise(p / 7.0 + 71.0)) * (1.0 - smoothstep(0.1, 0.5, deep));
      water = mix(water, uLand[1] * 0.9, weed * 0.35);
      // the waterline: a thin bright rim where the moon is on it, the bank's shadow where it is not
      float rim = smoothstep(0.54, 0.6, sh) * (1.0 - smoothstep(0.6, 0.76, sh));
      water = mix(water, uWat[3] * 1.35, rim * (0.25 + 0.3 * max(faceL, 0.0)));
      water *= 1.0 - (1.0 - smoothstep(0.54, 0.9, sh)) * max(-faceL, 0.0) * 0.45;

      c = mix(land, water, wet);${REAL ? '\n      gFenWet = wet;' : ''}`,
    };
  },

  // ---- the scatter, where the 2D ground paints it (fen.js ground(): the same loop over the same hash, so the pads
  // lie on the same water and the reeds stand on the same land), plus a few hummocks, stumps and logs of our own
  decorate(m, ctx) {
    const st = ctx.state;
    // the dark, the craters' pools and the Minotaur's health bar are not scenery of the tile: one of each
    st.dark = ctx.add(darkMesh(), { tiled: false });
    st.pools = liveInstances(ctx.has('crater_pool') ? ctx.model('crater_pool') : null, 90);
    st.pools.group.renderOrder = 0;
    ctx.add(st.pools.group, { tiled: false });
    st.bar = healthBar();
    ctx.add(st.bar.g, { tiled: false });
    if (!m.marsh) return;
    const F = fields(m), wetAt = (x, y) => shallow(m, x, y);
    const cellI = (x, y) => wrap(Math.floor(y / CS), F.rows) * F.cols + wrap(Math.floor(x / CS), F.cols);
    // (reeds and sedge bend in the wind as the grass does; pads, stumps and logs keep still)
    const CH = 240, cw = Math.ceil(m.w / CH), lists = new Map(), bakes = {};
    const put = (name, t, sway) => {
      const b = bakes[name] ??= (ctx.has(name) ? bakeModel(ctx.model(name)) : null);
      if (!b) return;
      const k = (sway ? 's' : 'f') + (Math.floor(t.y / CH) * cw + Math.floor(t.x / CH));
      let l = lists.get(k);
      if (!l) lists.set(k, l = []);
      l.push({ b, x: t.x, y: t.y, h: t.h || 0, rot: t.rot || 0, s: t.s ?? 1 });
    };
    const place = (name, t, sway) => put(name, t, sway !== false);
    const reedO = true, rushO = true, lowO = true, flat = false;   // (true: it sways)
    const N = Math.floor(m.w * m.h / 60);
    for (let i = 0; i < N; i++) {
      const x = Math.floor(hash(i, 3) * m.w), y = Math.floor(hash(i, 7) * m.h);
      const wet = wetAt(x, y), t = hash(i, 11), rot = hash(i, 29) * TAU;
      const X = x + 0.5, Y = y + 0.5;
      if (wet && t < 0.25) {
        // a lily pad, small or big as 2D's radius 1 or 2; 15% carry a flower
        const big = hash(i, 13) >= 0.5, s = 0.9 + hash(i, 31) * 0.3;
        place(hash(i, 17) < 0.15 ? 'lily_pad_flower' : big ? 'lily_pad_2' : 'lily_pad_1', { x: X, y: Y, h: 0.06, rot, s }, flat);
      } else if (!wet && t < 0.5) {
        // a reed clump, 2 to 5 px tall in 2D; one in five is a bulrush
        const L = 2 + Math.floor(hash(i, 19) * 4), s = 0.85 + hash(i, 33) * 0.3;
        if (hash(i, 23) < 0.2) place(L > 3 ? 'bulrush_2' : 'bulrush_1', { x: X, y: Y, rot, s }, rushO);
        else place(L <= 2 ? 'reed_2' : L >= 5 ? 'reed_3' : 'reed_1', { x: X, y: Y, rot, s }, L <= 2 ? lowO : reedO);
      } else if (!wet && t < 0.56) place('bog_cotton', { x: X, y: Y, rot, s: 0.9 + hash(i, 35) * 0.4 }, lowO);
      // ours, not in 2D: a little relief on the open land, kept clear of where the boss lands
      else if (!wet && t < 0.6 && Math.hypot(X - m.start.x, Y - m.start.y) > 30) {
        const inl = F.toWater[cellI(x, y)];
        if (t < 0.585) place('sedge_tussock', { x: X, y: Y, rot, s: 0.8 + hash(i, 37) * 0.5 }, lowO);
        else if (t < 0.594) place('fen_stump', { x: X, y: Y, rot, s: 0.8 + hash(i, 39) * 0.4 }, false);
        else if (inl <= 2) place('fen_log', { x: X, y: Y, rot, s: 0.9 + hash(i, 41) * 0.3 }, false);
      }
    }
    // reeds crowd the banks: a fringe on the land cells that touch water (2D only hints at it)
    for (let i = 0; i < 2600; i++) {
      const x = hash(i, 51) * m.w, y = hash(i, 53) * m.h;
      if (wetAt(x, y) || F.toWater[cellI(x, y)] > 1.01 || Math.hypot(x - m.start.x, y - m.start.y) < 24) continue;
      const t = hash(i, 57), rot = hash(i, 59) * TAU, s = 0.8 + hash(i, 61) * 0.5;
      if (t < 0.16) place(t < 0.08 ? 'bulrush_1' : 'bulrush_2', { x, y, rot, s }, rushO);
      else if (t < 0.6) place(t < 0.3 ? 'reed_3' : t < 0.45 ? 'reed_1' : 'reed_2', { x, y, rot, s }, t < 0.45 ? reedO : lowO);
    }
    const mats = st.mats = scatterMats(ctx);
    st.geos = [];
    for (const [k, l] of lists) {
      const geo = mergeGeo(l), mesh = new THREE.Mesh(geo, k[0] === 's' ? mats.sway : mats.still);
      mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'fen-scatter-' + k;
      st.geos.push(geo);
      ctx.add(mesh);
    }
    st.planted = [...lists.values()].reduce((n, l) => n + l.length, 0);
    // where the will-o'-the-wisps hang: over the water when they can
    st.wisps = [];
    for (let i = 0; i < N_WISP; i++) {
      let x = 0, y = 0;
      for (let k = 0; k < 5; k++) { x = hash(i, 101 + k * 2) * m.w; y = hash(i, 102 + k * 2) * m.h; if (wetAt(x, y)) break; }
      st.wisps.push({ x, y });
    }
  },

  critters: {
    fen_steer: { sync: steerSync },
    fen_mino: { sync: minoSync },
  },

  // ---- every frame, under the actors: the dark, the pools in the craters, the wisps, the mist, the wading rings
  under(g, ctx, dt, t) {
    const st = ctx.state, b = g.boss, m = g.map, L = ctx.fx, C = L?.C;
    if (st.dark) {
      st.dark.material.uniforms.uBoss.value.set(b.x, b.y);
      // Shallow sightlines meet the ground far beyond the local pool of moonlight.
      st.dark.material.uniforms.uK.value = ctx.view?.perspective ? .62 : 1;
    }
    if (REAL && st.uBoss) st.uBoss.value.set(b.x, b.y);
    const cx = g.cam.x + 160, cy = g.cam.y + 90;
    const lit = (x, y) => 1 - darkAt(Math.hypot(x - b.x, y - b.y));

    // the craters: swamp water seeping into each one over its first two seconds (2D: from 10% to 70% of its radius)
    if (st.pools) {
      st.pools.begin();
      for (const k of g.craters || []) {
        const fill = Math.min(1, (k.t || 0) / 2), sd = (k.seed || 0) % 997;
        st.pools.set(k.x, 0.12, k.y, hash(sd, 4) * TAU, (k.r / 8) * (0.1 + 0.6 * fill) / 0.7);
      }
      st.pools.end();
    }
    // ... and clearing the reeds and pads that stood there (the nearest N_CR craters to the boss; the rest are lost in
    // the dark). The cleared patch opens with the blast
    const U = st.mats?.craters;
    if (U) {
      let list = g.craters || [];
      if (list.length > N_CR) list = [...list].sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
      const n = Math.min(N_CR, list.length);
      for (let i = 0; i < n; i++) { const k = list[i]; U.uCr.value[i].set(k.x, k.y, (k.r + 1.5) * sat((k.t || 0) / 0.12 + 0.3)); }
      U.uCrN.value = n;
    }
    if (!L) return;
    const { SOFT } = L.cells, { D_DISC, D_RING } = L.decals;

    // will-o'-the-wisps: 2D has seven drifting over the screen; here they hang over the marsh itself, each a pale
    // green flame with a pool of its own light on the water
    const cw = st.cw ||= C('#a8ffd8'), cg = st.cg ||= C('#3fae8c');
    for (let i = 0; i < (st.wisps?.length || 0); i++) {
      const w = st.wisps[i];
      let x = w.x + Math.sin(t * 0.4 + i) * 30, y = w.y + Math.cos(t * 0.6 + i * 2) * 10;
      x += Math.round((cx - x) / MW) * MW; y += Math.round((cy - y) / MH) * MH;
      if (Math.abs(x - cx) > 330 || y - cy > 190 || y - cy < -300) continue;
      const a = 0.4 + 0.35 * Math.sin(t * 3 + i), h = 5 + Math.sin(t * 0.9 + i * 1.7) * 1.6;
      ctx.glow.add(x, h, y, '#e6fff2', a, 1.1);
      ctx.glow.add(x, h, y, '#a8ffd8', a * 0.55, 3.4);
      L.ADD.add(x, h, y, cw, a * 0.22, 11, SOFT);
      L.DECA.add(x, y, 15, D_DISC, i, a * 0.2, 0.2, 0, 0, 0, cg);
    }

    // mist lying on the water, thin, drifting; lit where the boss's light reaches. Pools of it flat on the ground, not
    // puffs: a point sprite has one depth, so a big one hung low is cut straight across where the ground comes nearer
    // than its middle (a hard line over the water)
    const cm = st.cm ||= C('#86aeb0'), G = 52, s = ctx.seen;
    const x0 = Math.floor((s.x0 - 30) / G), x1 = Math.floor((s.x1 + 30) / G), y0 = Math.floor((s.y0 - 30) / G), y1 = Math.floor((s.y1 + 30) / G);
    if ((x1 - x0) * (y1 - y0) < 400) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const hh = hash(i * 3 + 1, j * 5 + 2);
      if (hh > 0.5) continue;
      const x = (i + hash(i, j + 40)) * G + Math.sin(t * 0.11 + hh * 40) * 14 + t * 1.2 % G, y = (j + hash(i + 40, j)) * G + Math.cos(t * 0.07 + hh * 31) * 6;
      const k = lit(x, y) * (shallow(m, x, y) ? 1 : 0.45);
      L.DEC.add(x, y, 34 + hh * 36, D_DISC, 0, (0.1 + 0.16 * hh) * (0.2 + 0.8 * k), 0, 0, 0, 0, cm);
    }

    // wading: rings running out from whoever stands in the shallows
    const cr = st.cr ||= C('#9fd0d8');
    const rings = (x, y, r, n, sp, al, seed) => {
      for (let j = 0; j < n; j++) {
        const q = fract(t * sp + j / n + seed), R = r + q * r * 1.5;
        L.DEC.add(x, y, R + 1.5, D_RING, 3, al * (1 - q) * (1 - q), R, 0.55, 0, 0, cr, cr);
      }
    };
    if (!b.dead && !(b.z > 1) && shallow(m, b.x, b.y)) rings(b.x, b.y, (b.r || 8) * 0.75, 3, b.moving === false ? 0.35 : 0.6, 0.4, 0);
    for (const c of g.critters || []) {
      if (c.dead || c.gone || c.dance || !shallow(m, c.x, c.y)) continue;
      if (Math.abs(c.x - cx) > 300 || Math.abs(c.y - cy) > 260) continue;
      const mino = c.kind === 'fen_mino';
      rings(c.x, c.y, mino ? 4.5 : 2.6, mino ? 3 : 2, 0.7, (mino ? 0.4 : 0.3) * (0.3 + 0.7 * lit(c.x, c.y)), (c.seed || 0) * 0.37);
    }
  },

  // ---- over the actors: the fuses and the blasts, the Minotaur's bar, the Minotaur sinking into the swamp
  over(g, ctx, dt, t) {
    const st = ctx.state, L = ctx.fx, C = L?.C;
    if (L) {
      const { SOFT, PUFF, FLAME, STAR } = L.cells, { D_DISC } = L.decals;
      const hot = st.c0 ||= C('#fff4c8'), fire = st.c1 ||= C('#ffa22b'), red = st.c2 ||= C('#d64a18'), smoke = st.c3 ||= C('#2a2622');
      const ember = st.c4 ||= C('#5a1d0c'), fireQ = st.c5 ||= C('#ffa22b'), redQ = st.c6 ||= C('#d64a18');
      // a steer that has been killed swells white-hot for the length of its fuse (0.12 s) before it goes
      for (const k of g.fen?.booms || []) {
        const q = sat(1 - k.t / 0.12);
        L.ADD.add(k.x, 6 + q * 3, k.y, hot, 0.95, 5 + q * 9, SOFT);
        L.DECA.add(k.x, k.y, 14 + q * 10, D_DISC, 1, 0.5, 0.25, 0, 0, 0, fire);
      }
      // the blast (2D: a ring, flame and dust pixels, a shake): a flash that lights the marsh, a ball of fire rolling
      // up out of it, black smoke after. Each crater is a blast that has just happened (k.t counts up from it)
      for (const k of g.craters || []) {
        const kt = k.t || 0;
        if (kt > 2.2) continue;
        const sd = (k.seed || 0) % 997;
        if (kt < 0.35) {
          const q = kt / 0.35;
          // (lifted as it swells, so the ground never cuts the sprite across its middle; the disc is its light on the marsh)
          L.ADD.add(k.x, 14 + q * 16, k.y, hot, (1 - q) * (1 - q), 44 + q * 50, SOFT);
          L.DECA.add(k.x, k.y, 60 + q * 40, D_DISC, sd, 0.85 * (1 - q), 0.2, 0, 0, 0, fire);
        }
        if (kt < 0.8) {
          // (painted lobes of fire, not light: orange with a red skin, a pale heart, rolling up and apart)
          const q = kt / 0.8, e = 1 - (1 - q) * (1 - q), al = q < 0.45 ? 1 : 1 - (q - 0.45) / 0.55, cool = smooth(0.3, 0.95, q);
          fireQ.copy(fire).lerp(red, cool * 0.8); redQ.copy(red).lerp(ember, cool);
          for (let i = 0; i < 9; i++) {
            const a = i * 2.399 + sd, r = (1.5 + (i % 3) * 3.4) * (0.5 + e * 1.3), up = 4 + e * (9 + (i % 4) * 5), sz = (11 + (i % 3) * 4) * (0.55 + e * 0.75);
            const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r * 0.7;
            L.NORM.add(x, up, y, redQ, al * 0.95, sz * 1.18 * (1 - cool * 0.15), PUFF, a + q);
            L.NORM.add(x, up + 0.4, y - 0.1, fireQ, al * (1 - cool * 0.5), sz * (1 - cool * 0.35), PUFF, a + q + 1.0);
            if (i % 2 === 0) L.ADD.add(x, up + 0.8, y - 0.2, hot, al * (1 - q) * 0.9, sz * 0.6, SOFT);
          }
          for (let i = 0; i < 7; i++) { const a = i * 0.898 + sd * 0.3, r = 8 + e * 34; L.ADD.add(k.x + Math.cos(a) * r, 2 + Math.sin(q * Math.PI) * (8 + i % 3 * 4), k.y + Math.sin(a) * r * 0.8, hot, (1 - q), 1.8, STAR, a); }
        }
        if (kt > 0.15) {
          const q = (kt - 0.15) / 2.05, wind = g.map.wind || { x: 5, y: -2 };
          for (let i = 0; i < 4; i++) {
            const a = i * 1.9 + sd, r = 3 + i * 1.2 + q * 5;
            L.NORM.add(k.x + Math.cos(a) * r + wind.x * q * 1.5, 5 + q * (22 + i * 5), k.y + Math.sin(a) * r * 0.6 + wind.y * q * 1.5, smoke, 0.5 * (1 - q) * Math.min(1, q * 6), 11 + q * 16 + i * 2, PUFF, a + q * 2);
          }
        }
      }
    }

    // the Minotaur's health over his head
    const bar = st.bar;
    if (bar) {
      const mino = (g.critters || []).find(c => c.kind === 'fen_mino' && !c.dead);
      bar.g.visible = !!mino && !g.scene;
      if (mino) {
        const k = clamp(mino.hp / (mino.maxhp || mino.hp || 1), 0, 1);
        bar.g.position.set(mino.x, 31.5, mino.y);
        bar.g.quaternion.copy(ctx.camera.quaternion);
        bar.fill.scale.set(Math.max(1, 24 * k), 2, 1);
        bar.fill.position.set(-12 + Math.max(1, 24 * k) / 2, 0, 0);
      }
    }

    // the 'mino' cutscene: the swamp takes him. He is no longer a critter (the rules removed him): he is drawn from
    // g.scene, facing south, falling to his knees as he sinks through the mire in a wash of purple light (2D: cut
    // off from the bottom to 20%, fading out, tinted #b04aff, over 2.2 s). fx3d draws the puddle, the pit and the motes
    const sc = g.scene, W3 = ctx.world;
    if (sc?.kind === 'mino' && W3?.models?.critter?.fen_mino && (sc.t || 0) < 2.3) {
      const k = sat((sc.t || 0) / 2.2);
      const v = W3.view(sc, 'fen:mino-melt', () => {
        const nv = W3.fromModel(W3.models.critter.fen_mino, { tint: MINO_TINT }, null, 1);
        nv.inst.scene.traverse(o => { if (o.isMesh) o.castShadow = false; });
        return nv;
      });
      if (v.inst) {
        v.root.position.set(sc.x, -25.5 * 0.8 * k * k, sc.y);
        v.root.rotation.set(0, -Math.PI / 2, 0);
        W3.animate(v, { clip: 'death', alt: ['idle'], loop: false, sync: Math.min(1.19, (sc.t || 0) * 0.8), fade: 0 }, dt);
        W3.tintView(v, { tint: '#b04aff', tintK: Math.round(0.7 * k * 20) / 20, alpha: Math.round((1 - k) * 20) / 20, glow: { c: '#b04aff', k: 0.5 * k } });
        v.root.visible = k < 0.98;
      }
    }
  },

  // ---- the camera is the engine's (the 2D window on g.cam, which follows the boss with no clamps); only the fog
  // is drawn in closer, so the far marsh is night before the tile comes round again
  camera(g, cam, ctx) {
    if (cam.crop) return;
    cam.fogNear = cam.dist * 0.98; cam.fogFar = cam.dist * 2.3;
  },

  dispose(ctx) {
    const st = ctx.state;
    st.dark?.material.dispose(); st.dark?.geometry.dispose();
    for (const o of st.pools?.group.children || []) o.dispose?.();
    for (const ge of st.geos || []) ge.dispose();
    st.mats?.still.dispose(); st.mats?.sway.dispose();
    if (st.bar) { st.bar.back.geometry.dispose(); st.bar.back.material.dispose(); st.bar.fill.material.dispose(); }
  },
};
