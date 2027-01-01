// The Endgame is We: the 3D game's world3d.js, with water that goes on past the edge of the map (tools/fork.mjs). Generated.
import { style as artStyle } from '/the-endgame-is-3d/js/style3d.js';
// The Endgame is 3D: the dynamic world. Everything on a level that the rules move, break, burn or shoot, mirrored from
// g every frame (nothing is written to g, nothing is hung on it):
//
//   props      g.props: one instanced batch per model, per-instance colour (hit flash, charring) and dither fade (tall
//              things between the camera and the boss or the aim point), fall tween, flames, the carried one in the mouth
//   scorches   g.ashes: permanent decals (world.handles has 'ashes': render3d.js skips its own discs)
//   critters   g.critters: animated actors from models.critter[kind]; the many-of-a-kind small ones (chickens, rats)
//              rigid-instanced with a hop; their corpses (g.corpses with c.critter)
//   adds       g.adds from models.add[kind] (idle / walk / attack / cast / spawn, a short-lived copy plays death)
//   units      what the demo's unit code lacks: ice block, roots, flames, zap flicker, poison motes, stun stars, the
//              king's and the guards' clips (a wrapper round render3d's hooks.hero), charred bodies' embers
//   shots      g.shots (ballistic, with ground shadows), g.stuck, b.arrows (in the hide), b.pin (through the boss)
//   water      g.water as a toon surface with soft shores; rubble-filled cells as stones
//   smoke      g.smoke.clouds;  craters  g.craters
//
//   const world = createWorld3D(ctx)      one per game state (render3d.js makes it, see docs/engine-core.md §7)
//   world.sync(g, dt, t)                  once a frame, after the boss and the units, before the hero corpses and fx.
//                                         dt: game seconds since this game's last frame (0 while paused);
//                                         t: effect time (g.t when frozen, else a wall clock)
//   world.reset(g)                        a new run or level in this state
//   world.dispose()                       frees the GPU things made here
//   world.handles                         Set of what this file draws instead of render3d.js ('ashes')
//   world.api                             what a level module's spec functions get (also ctx.world in under/over)
//   world.debug()                         { batches: { name: count }, props, culled, flames, fading }
//
// How a model is found for a prop, what a level module can override, and how to test: docs/engine-world.md.

import * as THREE from 'three';
import { PAL, coatRamp, hash } from '/the-endgame-is-me/js/art.js';
import { KINDS, CRITTERS } from '/the-endgame-is-me/js/props.js';
import { CLASS } from '/the-endgame-is-me/js/world.js';
import { addOutline, patchWorld, baseMat, registry, loadFiles } from '/the-endgame-is-3d/js/assets3d.js';
import { REAL, SURF } from '/the-endgame-is-3d/js/look3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const fract = v => v - Math.floor(v);
const smooth = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const H1 = (a, b = 0) => hash(a * 1.37 + 0.71, b * 2.11 + 0.37);
const COLS = {};
const col = hex => COLS[hex] || (COLS[hex] = new THREE.Color(hex));

// ------------------------------------------------------------------------------------------------ placeholders

const ADD_TINT = { gnasher: null, spitter: '#b8452a', necro: '#4a2a5e', skeleton: PAL.bone };
export function addPlaceholder(kind, look, kit) {
  const { part, grp, sphere, cone, capsule, matKit } = kit;
  const { mats, M } = matKit();
  const R = coatRamp(look || {});
  const root = new THREE.Group(), body = grp(root), legs = [];
  const bone = kind.startsWith('skel');
  const main = M(kind === 'gnasher' ? R[3] : ADD_TINT[kind] || (bone ? PAL.bone : '#7a6a5a'));
  if (kind === 'gnasher') {
    part(body, sphere(), main, [0, 2.4, 0], [2.4, 1.6, 1.7]);
    part(body, sphere(), main, [2.2, 2.8, 0], 1.2);
    for (const s of [-1, 1]) part(body, cone(), M(PAL.horn), [2.2, 4, s * 0.6], [0.3, 1, 0.3]);
  } else if (kind === 'spitter') {
    part(body, sphere(), main, [0, 2.5, 0], [2.4, 2.4, 2.4]);
    part(body, sphere(), M('#3a120a'), [1.9, 2.4, 0], [0.6, 0.9, 1]);
  } else {
    part(body, capsule(), main, [0, 3, 0], [1.2, 1.4, 1.1]);
    part(body, sphere(), bone ? main : M(PAL.bone), [0.1, 5.4, 0], 1.3);
  }
  addOutline(root, 0.12);
  return { root, body, legs, mats, placeholder: true };
}

// a colour for a kind nobody has modelled yet: steady per name, earthy
export function kindColor(kind) {
  let h = 0;
  for (let i = 0; i < kind.length; i++) h = (h * 31 + kind.charCodeAt(i)) >>> 0;
  return new THREE.Color().setHSL(0.05 + (h % 100) / 100 * 0.3, 0.3 + ((h >> 8) % 100) / 100 * 0.3, 0.22 + ((h >> 16) % 100) / 100 * 0.16);
}

function critterPlaceholder(c, kit) {
  const { part, grp, sphere, capsule, matKit } = kit;
  const { mats, M } = matKit();
  const root = new THREE.Group(), body = grp(root), r = c.r || 3;
  const main = M(kindColor(c.kind || c.critter || 'critter'));
  part(body, capsule(), main, [0, r * 0.8, 0], [r * 0.55, r * 0.6, r * 0.5], [0, 0, Math.PI / 2]);
  part(body, sphere(), main, [r * 0.9, r * 1.05, 0], r * 0.42);
  addOutline(root, 0.1);
  return { root, body, mats, placeholder: true };
}

// ------------------------------------------------------------------------------------------------ defaults per kind
// (what is known about a kind before any level module says anything; a level module's spec is laid over these)

const seedYaw = p => H1(p.seed % 9973, 3) * TAU;
const treeScale = p => 0.88 + H1(p.seed % 9973, 5) * 0.26;
const PROP_DEFAULTS = {
  // (burntAt: how far into its fire a standing prop swaps to its '__burnt' model. A tree stands charred to the end, as
  // in 2D: the stump is what is left when it is gone. A bush is about 7 px across in 2D; the model is about 3.5)
  pine: { fall: 'tip', yaw: seedYaw, scale: treeScale, burntAt: 2 },
  oak: { fall: 'tip', yaw: seedYaw, scale: treeScale, burntAt: 2 },
  bush: { fall: 'squash', yaw: seedYaw, scale: p => 1.6 * (1.15 + H1(p.seed % 9973, 5) * 0.3), burntAt: 2 },
  wheat: { fall: 'squash', shadow: false, fade: false },
  cabbage: { fall: 'squash', shadow: false, fade: false },
  hay: { fall: 'squash' },
  barrel: { downYaw: seedYaw }, crate: { downYaw: seedYaw },
};
const HUMAN_K = 1.15;   // (render3d draws the heroes this much over their model size; townsfolk stand beside them)
const CRITTER_DEFAULTS = {
  chicken: { rigid: true, rigidModel: 'chicken_rigid', corpse: 'corpse_chicken', hop: 1.1 },
  rat: { rigid: true, hop: 0.5 },
  cow: { corpse: 'corpse_cow', idle: (c, g) => Math.sin(g.t * 0.5 + c.seed) > 0 ? 'graze' : 'idle' },
  pig: { corpse: 'corpse_pig', idle: (c, g) => Math.sin(g.t * 0.5 + c.seed) > 0 ? 'graze' : 'idle' },
  villager: { scale: HUMAN_K }, city_folk: { scale: HUMAN_K },
  cart: { corpse: 'cart_wreck', yawRate: 5 },
};
const ADD_DEFAULTS = {
  skel_rider: { run: true },
  spitter: { still: true },
};

// ------------------------------------------------------------------------------------------------ the hero hook
// render3d.js picks a hero's clip with hooks.hero; the king, a guard at his post, someone frozen in a block of ice
// and someone away from the keyboard are cases it does not know. Wrapped once (hooks is one object for the page).
function wrapHeroHook(hooks) {
  if (!hooks?.hero || hooks.hero.__world) return;
  const base = hooks.hero;
  const h = (u, g, st = {}) => {
    if (u.dead) return base(u, g, st);
    if (u.encase > 0) return { clip: 'stunned', loop: true, alt: ['idle'], speed: 0.0001, fade: 0.05 };   // frozen stiff
    if (u.king && !(u.stun > 0)) {
      const b = g.boss, d = Math.hypot(u.x - b.x, u.y - b.y), near = d < 85 || u.fear > 0;
      if (u.moving) return { clip: near ? 'run' : 'walk', alt: ['walk'], loop: true, speed: clamp((st.pace || 10) / (near ? 9 : 5), 0.7, 2.4), soft: true };
      if (d < 115) return { clip: 'cower', alt: ['stunned', 'idle'], loop: true, soft: true, fade: 0.25 };
      return { clip: 'idle', loop: true, soft: true, fade: 0.3 };
    }
    const calm = !(u.stun > 0) && !(u.root > 0) && !u.burn && !(u.fear > 0) && !u.moving && !(u.zapT > (g?.t ?? 0)) && !u.dance;
    // a guard on the wall or at a gate: at attention, hardly breathing, until the boss comes close
    if (calm && u.state === 'post') return { clip: 'idle', loop: true, soft: true, speed: 0.35, fade: 0.3 };
    // away from the keyboard: slumped where he stands (hud.js floats the Z)
    if (calm && u.state === 'afk') return { clip: 'idle', loop: true, soft: true, speed: 0.5, fade: 0.4 };
    return base(u, g, st);
  };
  h.__world = true;
  hooks.hero = h;
}

// ------------------------------------------------------------------------------------------------ shared GPU things

// the material of every prop batch: white, vertex colours (the model's own colours are baked into them), per-instance
// colour, and a per-instance dither fade (iFade 1 = solid; below that a screen-door of that many pixels is kept)
// A model with cut-out cards (the real look's leaf cards: a material with a texture and an alpha test) keeps them when
// it is baked: its geometry carries the cards' UVs and a per-vertex flag, aCard, and its batch is drawn with a copy of
// the prop material that samples the cards' texture where the flag is set (one copy per texture), and a depth
// material that cuts the same holes into its shadow.
const PROP_MATS = new Map(), PROP_DEPTH = new Map();
function propMaterial(map = null) {
  const key = map ? map.uuid : '';
  let mat = PROP_MATS.get(key);
  if (mat) return mat;
  const m = baseMat({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide }, { vsurf: true });   // (real look: each vertex's own surface, aSurf)
  mat = patchWorld(m, {
    key: '-world-prop' + (map ? '-card' : ''),
    uniforms: map ? { uCardMap: { value: map } } : null,
    vertexHead: 'attribute float iFade; varying float vWFade;' + (map ? ' attribute float aCard; varying float vCard; varying vec2 vCardUv;' : ''),
    vertexBegin: 'vWFade = iFade;' + (map ? ' vCard = aCard; vCardUv = uv;' : ''),
    fragmentHead: 'varying float vWFade;' + (map ? ' uniform sampler2D uCardMap; varying float vCard; varying vec2 vCardUv;' : ''),
    color: `${map ? 'if (vCard > 0.5) { vec4 ct = texture2D(uCardMap, vCardUv); if (ct.a < 0.4) discard; diffuseColor.rgb *= ct.rgb; }' : ''}
    if (vWFade < 0.995) {
      vec2 dp = floor(gl_FragCoord.xy);
      float dth = fract(dp.x * 0.7548776662 + dp.y * 0.56984029);
      if (dth >= vWFade) discard;
    }`,
  });
  PROP_MATS.set(key, mat);
  return mat;
}
function propDepthMaterial(map) {
  let d = PROP_DEPTH.get(map.uuid);
  if (d) return d;
  d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4, side: THREE.DoubleSide });
  d.customProgramCacheKey = () => 'eg-prop-card-depth';
  d.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCard; varying float vCard;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCard = aCard;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCard;')
      .replace('#include <alphatest_fragment>', 'if (vCard > 0.5) {\n#include <alphatest_fragment>\n}');
  };
  PROP_DEPTH.set(map.uuid, d);
  return d;
}

// a soft ragged blotch, for scorches, pools, shadows under shots, puddles
let SPLAT_TEX = null;
function splatTexture() {
  if (SPLAT_TEX) return SPLAT_TEX;
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), im = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N * 2 - 1, v = (j + 0.5) / N * 2 - 1, d = Math.hypot(u, v), a = Math.atan2(v, u);
    const rag = 0.5 * Math.sin(a * 3 + 1.3) + 0.3 * Math.sin(a * 7 + 0.4) + 0.2 * Math.sin(a * 13 + 2.2);
    const n = H1(i >> 1, j >> 1), k = d + rag * 0.09 + (n - 0.5) * 0.16;
    const al = 1 - smooth(0.62, 0.98, k), sh = 0.78 + 0.22 * H1(i >> 2, (j >> 2) + 31) + (H1(i, j + 77) > 0.93 ? 0.5 : 0);
    const o = (j * N + i) * 4;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.min(255, sh * 200); im.data[o + 3] = al * 255;
  }
  x.putImageData(im, 0, 0);
  SPLAT_TEX = new THREE.CanvasTexture(c);
  SPLAT_TEX.colorSpace = THREE.SRGBColorSpace;
  return SPLAT_TEX;
}

// bakes a model (a record of the registry) into one geometry: every mesh in it, in the model's own space, with the
// material colours multiplied into the vertex colours. One draw call per model however many materials it had.
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _nm = new THREE.Matrix3();
function bakeRecord(rec) {
  const scene = rec.scene;
  scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert(), local = new THREE.Matrix4();
  const pos = [], nor = [], colr = [], idx = [], surf = [], uvs = [], card = [];
  let emissive = false, cardMap = null;
  scene.traverse(o => {
    if (!o.isMesh || o.userData.outline) return;
    const ge = o.geometry, P = ge.attributes.position, N = ge.attributes.normal, C = ge.attributes.color, U = ge.attributes.uv;
    if (!P) return;
    local.multiplyMatrices(inv, o.matrixWorld); _nm.getNormalMatrix(local);
    const base = pos.length / 3, mats = Array.isArray(o.material) ? o.material : [o.material];
    // which material paints each vertex (a merged mesh keeps its materials as groups)
    const vm = new Uint8Array(P.count);
    if (mats.length > 1 && ge.groups.length) {
      for (const gr of ge.groups) {
        const end = Math.min(gr.start + gr.count, ge.index ? ge.index.count : P.count);
        for (let i = gr.start; i < end; i++) vm[ge.index ? ge.index.getX(i) : i] = gr.materialIndex || 0;
      }
    }
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(local); pos.push(_v.x, _v.y, _v.z);
      if (N) _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); else _n.set(0, 1, 0);
      nor.push(_n.x, _n.y, _n.z);
      const m = mats[vm[i]] || mats[0];
      _c.copy(m?.color || col('#ffffff'));
      if (m?.emissive && m.emissive.getHex()) { _c.lerp(m.emissive, 0.6); emissive = true; }
      if (C) { _c.r *= C.getX(i); _c.g *= C.getY(i); _c.b *= C.getZ(i); }
      colr.push(_c.r, _c.g, _c.b);
      surf.push(m?.userData?.surf | 0);
      // (a cut-out card: its texture and UVs come along; one texture per model)
      const isCard = !!(m?.map && m.alphaTest > 0 && U && (!cardMap || cardMap === m.map || cardMap.source === m.map.source));
      if (isCard && !cardMap) cardMap = m.map;
      card.push(isCard ? 1 : 0); uvs.push(isCard ? U.getX(i) : 0, isCard ? U.getY(i) : 0);
    }
    if (ge.index) for (let i = 0; i < ge.index.count; i++) idx.push(base + ge.index.getX(i));
    else for (let i = 0; i < P.count; i++) idx.push(base + i);
  });
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  if (REAL) geo.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 1));
  if (cardMap) { geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setAttribute('aCard', new THREE.Float32BufferAttribute(card, 1)); geo.userData.cardMap = cardMap; }
  geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  return { geo, rec, h: bb.max.y, sx: bb.max.x - bb.min.x, sz: bb.max.z - bb.min.z, x0: bb.min.x, x1: bb.max.x, r: Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z), tris: idx.length / 3, emissive };
}
// The baked vertices include the scenery colours. Reuse them on return to a style.
const bakedByStyle = { brass: new WeakMap(), dust: new WeakMap(), storm: new WeakMap(), choir: new WeakMap(), sugar: new WeakMap(), ashen: new WeakMap(), moonrise: new WeakMap(), storybook: new WeakMap() };
function bakeOf(rec) {
  const cache = bakedByStyle[artStyle];
  if (!cache.has(rec)) cache.set(rec, bakeRecord(rec));
  return cache.get(rec);
}

let BOX_GEO = null;
function boxGeo() {
  if (BOX_GEO) return BOX_GEO;
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  if (REAL) g.setAttribute('aSurf', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  return BOX_GEO = g;
}

// ------------------------------------------------------------------------------------------------ the world

const WANTED = new Set();   // model files asked for by kind (once per page)

export function createWorld3D(ctx) {
  const { models, kit, effects, glow, count, hooks, view, fromModel, tintView, animate, track, heading, quality } = ctx;
  const hi = quality !== 'low';
  wrapHeroHook(hooks);

  const root = new THREE.Group(); root.name = 'world3d'; effects.add(root);
  // a critter or an add whose model is not loaded (its level module did not list the file, or is still a stub): the
  // file is asked for once; when it lands the registry's epoch moves and render3d makes every view again
  const need = (table, kind) => {
    if (models[table]?.[kind] || WANTED.has(table + kind)) return;
    WANTED.add(table + kind);
    try { loadFiles?.([`${table}_${kind}.glb`]); } catch { /* a placeholder it stays */ }
  };
  const hasModel = name => !!(models.env?.[name] || models.props?.[name]);
  const recOf = name => models.env?.[name] || models.props?.[name] || null;
  const baked = name => { const r = recOf(name); return r ? bakeOf(r) : null; };

  // ---------------------------------------------------------------------------------------------- instanced batches

  // one InstancedMesh per model name: begin() empties it, push() adds an instance, end() uploads what was pushed
  const batches = new Map();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const UP = new THREE.Vector3(0, 1, 0), XAXIS = new THREE.Vector3(1, 0, 0), _ax = new THREE.Vector3(), _d = new THREE.Vector3();
  function makeBatch(name, geo, { shadow = true } = {}) {
    const B = { name, n: 0, cap: 0, mesh: null, fade: null, used: 0 };
    const build = cap => {
      const old = B.mesh;
      const g = new THREE.BufferGeometry();
      g.setIndex(geo.index); for (const k of ['position', 'normal', 'color', 'aSurf', 'uv', 'aCard']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
      const cardMap = geo.userData?.cardMap || null;
      const fade = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1); fade.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iFade', fade);
      const mesh = new THREE.InstancedMesh(g, propMaterial(cardMap), cap);
      if (cardMap) mesh.customDepthMaterial = propDepthMaterial(cardMap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'batch:' + name;
      if (old) {
        mesh.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, B.n * 16));
        mesh.instanceColor.array.set(old.instanceColor.array.subarray(0, B.n * 3));
        fade.array.set(B.fade.array.subarray(0, B.n));
        root.remove(old); old.geometry.dispose(); old.dispose();
      }
      root.add(mesh);
      B.mesh = mesh; B.fade = fade; B.cap = cap;
    };
    build(16);
    B.push = (m4, c, fade = 1) => {
      if (B.n >= B.cap) build(B.cap * 2);
      const i = B.n++;
      m4.toArray(B.mesh.instanceMatrix.array, i * 16);
      const ca = B.mesh.instanceColor.array;
      if (c) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; } else { ca[i * 3] = ca[i * 3 + 1] = ca[i * 3 + 2] = 1; }
      B.fade.array[i] = fade;
    };
    B.end = () => {
      const mesh = B.mesh;
      mesh.count = B.n; mesh.visible = B.n > 0;
      if (!B.n) return;
      for (const [at, sz] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3], [B.fade, 1]]) { at.clearUpdateRanges?.(); at.addUpdateRange?.(0, B.n * sz); at.needsUpdate = true; }
    };
    B.dispose = () => { root.remove(B.mesh); B.mesh.geometry.dispose(); B.mesh.dispose(); };
    return B;
  }
  // the batch for a model name ('#box' is the placeholder box); null when there is no such model
  function batchOf(name, opts) {
    let B = batches.get(name);
    if (B && B.epoch === registry.epoch) return B;
    if (B) { B.dispose(); batches.delete(name); }
    if (name === '#box') B = makeBatch(name, boxGeo(), opts);
    else {
      const bk = name[0] === '@' ? rigidOf(name.slice(1)) : baked(name);
      if (!bk) return null;
      B = makeBatch(name, bk.geo, opts);
      B.bk = bk;
    }
    B.epoch = registry.epoch;
    batches.set(name, B);
    return B;
  }
  // a skinned critter in its rest pose as one rigid model (for the instanced hoppers): '@<kind>' as a batch name
  const rigidOf = kind => { const r = models.critter?.[kind]; return r ? bakeOf(r) : null; };

  // puts one instance of a model: t = { x, y, h, rot (about Y), s | sx, sy, sz, color (THREE.Color), fade 0..1 }
  function put(name, t, opts) {
    const B = batchOf(name, opts);
    if (!B) return false;
    const s = t.s ?? 1;
    _m.compose(_p.set(t.x, t.h || 0, t.y), t.q || _q.setFromAxisAngle(UP, t.rot || 0), _s.set(t.sx ?? s, t.sy ?? s, t.sz ?? s));
    B.push(_m, t.color || null, t.fade ?? 1);
    return true;
  }

  // ---------------------------------------------------------------------------------------------- splats (ground decals)

  const SPLAT_CAP = hi ? 900 : 500;
  const splatGeo = new THREE.PlaneGeometry(2, 2);
  const splatA = new THREE.InstancedBufferAttribute(new Float32Array(SPLAT_CAP), 1); splatA.setUsage(THREE.DynamicDrawUsage);
  splatGeo.setAttribute('iAlpha', splatA);
  const splatMat = new THREE.MeshBasicMaterial({ color: '#ffffff', map: splatTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  splatMat.customProgramCacheKey = () => 'eg-world-splat';
  splatMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float iAlpha; varying float vIA;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIA = iAlpha;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIA;')
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vIA;');
  };
  const splats = new THREE.InstancedMesh(splatGeo, splatMat, SPLAT_CAP);
  splats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splats.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SPLAT_CAP * 3).fill(1), 3);
  splats.instanceColor.setUsage(THREE.DynamicDrawUsage);
  splats.count = 0; splats.frustumCulled = false; splats.castShadow = splats.receiveShadow = false; splats.renderOrder = 1;
  root.add(splats);
  let nSplat = 0;
  // a blotch on the ground: centre, half-sizes, rotation, colour, alpha (h: a little height to sort overlapping ones)
  function splat(x, y, rx, ry, rot, hex, alpha, h = 0.07) {
    if (nSplat >= SPLAT_CAP || alpha <= 0.004) return;
    _e.set(-Math.PI / 2, rot || 0, 0);
    _m.compose(_p.set(x, h, y), _q.setFromEuler(_e), _s.set(rx, ry, 1));
    _m.toArray(splats.instanceMatrix.array, nSplat * 16);
    const c = hex.isColor ? hex : col(hex), ca = splats.instanceColor.array;
    ca[nSplat * 3] = c.r; ca[nSplat * 3 + 1] = c.g; ca[nSplat * 3 + 2] = c.b;
    splatA.array[nSplat] = alpha > 1 ? 1 : alpha;
    nSplat++;
  }

  // ---------------------------------------------------------------------------------------------- frame state

  let F = null;   // this frame: { g, dt, t, L3, lctx, layers, seen, cam, wdt }
  let lastNow = performance.now();
  const seenBox = (x, y, m) => !F.seen || (x > F.seen.x0 - m && x < F.seen.x1 + m && y > F.seen.y0 - m && y < F.seen.y1 + m);
  const dbg = { props: 0, culled: 0, flames: 0, fading: 0 };

  // what a level module's spec functions are handed (third argument), and ctx.world in a level's under() / over()
  const api = {
    THREE, models, put, splat, has: hasModel, baked, kindColor,
    view, fromModel, tintView, animate, track, heading, glow,
    get g() { return F?.g; }, get dt() { return F?.dt || 0; }, get t() { return F?.t || 0; }, get layers() { return F?.layers || null; }, get seen() { return F?.seen || null; },
    flame, seenBox: (x, y, m = 40) => seenBox(x, y, m),
    propName: p => resolveProp(p, F?.g, specOf('props', PROP_DEFAULTS, p.kind)),
    C: col,
  };

  const specCache = new Map();   // 'props|kind' → merged spec (per level module)
  let specL3 = null;
  function specOf(table, defaults, kind) {
    const L3 = F?.L3 || null;
    if (specL3 !== L3) { specCache.clear(); specL3 = L3; }
    const key = table + '|' + kind;
    let s = specCache.get(key);
    if (s === undefined) {
      const lv = L3?.[table]?.[kind];
      s = lv === false ? { hide: true } : { ...(defaults[kind] || {}), ...(lv || {}) };
      specCache.set(key, s);
    }
    return s;
  }
  const val = (v, ...a) => typeof v === 'function' ? v(...a) : v;

  // ---------------------------------------------------------------------------------------------- props

  // how many look variants a kind has in a state: names '<kind>_<i><suffix>' for i = 1.. (per asset epoch)
  const variantCache = new Map();
  let variantEpoch = -1;
  function countNames(fn) { let n = 0; while (n < 32 && hasModel(fn(n + 1))) n++; return n; }
  function variants(key, fn) {
    if (variantEpoch !== registry.epoch) { variantCache.clear(); variantEpoch = registry.epoch; }
    let n = variantCache.get(key);
    if (n === undefined) variantCache.set(key, n = countNames(fn));
    return n;
  }
  // '<kind>[_<variant>]__<state>' or '<kind>__<state>[_<variant>]', whichever exists (variant by p.seed)
  function stateName(kind, seed, state) {
    const sfx = '__' + state;
    let n = variants(kind + sfx + '|a', i => `${kind}_${i}${sfx}`);
    if (n) return `${kind}_${seed % n + 1}${sfx}`;
    n = variants(kind + sfx + '|b', i => `${kind}${sfx}_${i}`);
    if (n) return `${kind}${sfx}_${seed % n + 1}`;
    return hasModel(kind + sfx) ? kind + sfx : null;
  }
  function intactName(kind, seed) {
    const n = variants(kind + '|v', i => `${kind}_${i}`);
    if (n) return `${kind}_${seed % n + 1}`;
    return hasModel(kind) ? kind : null;
  }
  // the model name for a prop as it is now; null: nothing modelled (a box is drawn)
  function resolveProp(p, g, spec) {
    const st = p.state === 'carried' ? (KINDS[p.kind]?.push ? 'down' : 'up') : p.state;
    if (spec.model) { const n = val(spec.model, p, g, api); if (n) return n; if (n === false) return false; }
    const forced = spec.states?.[st];
    if (forced) { const n = val(forced, p, g, api); if (n) return n; }
    const kind = spec.as || p.kind, seed = spec.variant ? val(spec.variant, p, g) - 1 : (p.seed || 0);
    if (st === 'gone') return p.ash ? stateName(kind, seed, 'burnt') : null;
    const up = intactName(kind, seed);
    if (st === 'down') return stateName(kind, seed, 'down') || stateName(kind, seed, 'ruin') || stateName(kind, seed, 'rubble') || up;
    // standing: damage stages by how much health is gone (stage 1 = lightly damaged), a burnt look late in a fire
    if (p.burning) { const D = KINDS[p.kind]; if (D && p.burnT > D.burnTime * (spec.burntAt ?? 0.55)) { const b = stateName(kind, seed, 'burnt'); if (b) return b; } }
    if (up && p.maxhp > 0 && p.hp < p.maxhp) {
      const base = hasModel(up + '__stage1') ? up : hasModel(kind + '__stage1') ? kind : null;
      if (base) {
        const n = variants(base + '|stages', i => `${base}__stage${i}`);
        const k = Math.min(n, Math.floor((1 - Math.max(0, p.hp) / p.maxhp) * (n + 1)));
        if (k > 0) return `${base}__stage${k}`;
      }
    }
    return up;
  }

  const propSt = new WeakMap();   // prop → { state, fall (0..1 or -1), fade, name, sig, tip }
  const CHAR = col('#1a1410'), _pc = new THREE.Color(), _wc = new THREE.Color();
  const burning = [];
  const FALL_T = 0.34;

  // does the sight line from the camera to (tx, th, ty) pass through this box (inflated by pad)?
  function blocks(cx, cy, cz, tx, th, ty, x0, x1, y1, z0, z1) {
    const dx = tx - cx, dy = th - cy, dz = ty - cz;
    let t0 = 0, t1 = 0.97;
    for (const [o, d, lo, hi2] of [[cx, dx, x0, x1], [cy, dy, 0, y1], [cz, dz, z0, z1]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi2) return false; continue; }
      let a = (lo - o) / d, b = (hi2 - o) / d;
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a; if (b < t1) t1 = b;
      if (t0 > t1) return false;
    }
    return true;
  }

  function syncProps(g, dt, t) {
    const props = g.props || [], b = g.boss, cam = ctx.camera?.position, vw = F.lctx?.view;
    burning.length = 0;
    dbg.props = 0; dbg.culled = 0; dbg.fading = 0;
    const aim = vw && vw.cursor && !vw.bare && vw.mx != null ? vw : null;
    let any = false;
    for (const p of props) {
      let ps = propSt.get(p);
      if (!ps) propSt.set(p, ps = { state: p.state, fall: -1, fade: 1, sig: '', name: null });
      // the fall: seen standing a frame ago, down now
      if (ps.state !== p.state) { if (ps.state === 'up' && p.state === 'down') ps.fall = 0; ps.state = p.state; }
      if (p.state === 'gone' && !p.ash) continue;
      if (p.state === 'carried' || b.carry === p) { drawCarried(g, p); any = true; continue; }
      const spec = specOf('props', PROP_DEFAULTS, p.kind);
      if (spec.hide) continue;
      const w = p.w || p.r * 2, d = p.h || p.r * 2;
      if (!seenBox(p.x, p.y, 46 + Math.max(w, d))) { dbg.culled++; if (ps.fall >= 0) ps.fall = -1; continue; }
      if (spec.draw && val(spec.draw, p, g, api) === true) { any = true; dbg.props++; continue; }
      const D = KINDS[p.kind] || {};
      const falling = ps.fall >= 0 && ps.fall < 1;
      if (falling) ps.fall = Math.min(1, ps.fall + dt / FALL_T);
      // (third argument of a spec's scale(): 'falling' while the standing model tips or sinks, else the rules' state)
      const phase = falling ? 'falling' : p.state;
      // which model: while it falls, still the standing one
      const sig = (falling ? 'up' : p.state) + '|' + (p.maxhp > 0 ? Math.ceil(sat(p.hp / p.maxhp) * 12) : 0) + '|' + (p.burning ? (p.burnT > (D.burnTime || 6) * (spec.burntAt ?? 0.55) ? 2 : 1) : 0) + '|' + registry.epoch;
      if (ps.sig !== sig) {
        ps.sig = sig;
        ps.name = falling ? resolveProp({ ...p, state: 'up', hp: p.maxhp, burning: false }, g, spec) : resolveProp(p, g, spec);
        ps.downless = p.state === 'down' && !D.push && ps.name && !/__(down|ruin|rubble)/.test(ps.name) && !spec.model && !spec.states?.down;
      }
      if (ps.name === false) continue;
      const B = ps.name ? batchOf(ps.name, { shadow: spec.shadow !== false }) : null;
      if (p.state === 'gone' && !B) continue;
      const bk = B?.bk;
      const tall = spec.tall ?? (bk ? bk.h : Math.min(16, Math.max(3, Math.sqrt(w * d) * 0.8)));
      // colour: the kind's tint, charring by how far the fire has got, a bright flash when hit
      _pc.setRGB(1, 1, 1);
      if (spec.tint) { const tn = val(spec.tint, p, g); if (tn) _pc.copy(tn.isColor ? tn : col(tn)); }
      if (!B) _pc.multiply(kindCol(p.kind));
      const burnK = p.burning ? sat(p.burnT / (D.burnTime || 6)) : 0;
      if (burnK > 0 && spec.char !== false) _pc.lerp(CHAR, Math.min(0.85, burnK * 0.9));
      if (p.hitT > 0) _pc.multiplyScalar(1.9);
      // dither-fade what stands between the camera and the boss (or where the mouse aims)
      let fadeTo = 1;
      const standing = p.state === 'up' || falling;
      if (cam && standing && tall >= 8 && spec.fade !== false && p.y > b.y - 30) {
        const fs = val(spec.scale ?? 1, p, g, phase), hw = w / 2, hd = d / 2, top = tall * (Array.isArray(fs) ? +fs[1] || 1 : fs);
        if ((blocks(cam.x, cam.y, cam.z, b.x, 2.5, b.y, p.x - hw - 8, p.x + hw + 8, top, p.y - hd - 2, p.y + hd + 2) || blocks(cam.x, cam.y, cam.z, b.x, 9, b.y, p.x - hw - 8, p.x + hw + 8, top, p.y - hd - 2, p.y + hd + 2)) && Math.hypot(p.x - b.x, p.y - b.y) > 3) fadeTo = 0.3;
        else if (aim && blocks(cam.x, cam.y, cam.z, aim.mx, 1, aim.my, p.x - hw - 3, p.x + hw + 3, top, p.y - hd - 1, p.y + hd + 1)) fadeTo = 0.45;
      }
      // (a level module may fade a standing prop for reasons of its own, e.g. heroes hidden behind a house:
      // props[kind].fadeFor(p, g, api) → 0..1, the lower of the two wins)
      if (spec.fadeFor && standing) { const ff = val(spec.fadeFor, p, g, api); if (ff < fadeTo) fadeTo = ff; }
      ps.fade += (fadeTo - ps.fade) * Math.min(1, F.wdt * 9);
      if (ps.fade > 0.99 && fadeTo === 1) ps.fade = 1;
      if (ps.fade < 0.99) dbg.fading++;
      // where and how it stands
      let rot = val(spec.yaw, p, g) || 0, sy = 1, sxz = 1, tipQ = null;
      const sc = val(spec.scale ?? 1, p, g, phase);
      if (bk && p.w && p.h && spec.yaw == null) {
        // (a rectangle whose long side disagrees with the model's: a fence running north-south)
        if ((p.h > p.w * 1.3 && bk.sx > bk.sz * 1.3) || (p.w > p.h * 1.3 && bk.sz > bk.sx * 1.3)) rot = Math.PI / 2;
      }
      const isDownModel = p.state === 'down' && !falling;
      if (isDownModel && !ps.downless) {
        // (fallen things lie along their +X: turned to the way they fell, unless the footprint is a rectangle)
        if (spec.downYaw != null) rot = val(spec.downYaw, p, g) || 0;
        else if (!p.w && !D.push && spec.yaw == null || spec.fall === 'tip') rot = -(p.fallA || 0);
        else if (D.push && spec.yaw == null) rot = seedYaw(p);
      }
      const mode = spec.fall || (bk && !p.w && tall > Math.max(6, w * 1.6) ? 'tip' : 'squash');
      if (falling || (isDownModel && ps.downless)) {
        const k = falling ? ps.fall : 1, e = k * k;
        if (mode === 'tip') {
          const a = p.fallA || 0;
          tipQ = _q2.setFromAxisAngle(_ax.set(Math.sin(a), 0, -Math.cos(a)), e * 1.5);
        } else if (mode !== false) { sy = 1 - 0.86 * e; sxz = 1 + 0.1 * e; }
      }
      if (B) {
        _q.setFromAxisAngle(UP, rot);
        if (tipQ) _q.premultiply(tipQ);
        const s3 = Array.isArray(sc) ? sc : [sc, sc, sc];
        _m.compose(_p.set(p.x, val(spec.h, p, g) || 0, p.y), _q, _s.set(s3[0] * sxz, s3[1] * sy, s3[2] * sxz));
        B.push(_m, _pc, p.state === 'gone' ? 1 : ps.fade);
      } else {
        const bx = spec.box, down = p.state === 'down' && !falling;
        _q.setFromAxisAngle(UP, 0); if (tipQ) _q.premultiply(tipQ);
        _m.compose(_p.set(p.x, 0, p.y), _q, _s.set(bx ? bx[0] : w, (bx ? bx[1] : tall) * (down ? 0.12 : sy), bx ? bx[2] : d));
        batchOf('#box').push(_m, _pc, ps.fade);
      }
      dbg.props++; any = true;
      if (p.burning) {
        // (how big the fire is: a tree burns over its crown, not its trunk's footprint; a building along its roof)
        const k1 = Array.isArray(sc) ? sc[1] : sc, kx = Array.isArray(sc) ? sc[0] : sc;
        const plain = spec.fire === 'plain', crown = !plain && standing && bk && !p.w && mode === 'tip' ? Math.max(w, Math.min(bk.sx, bk.sz) * kx * 0.62) : 0;
        burning.push({ p, top: standing ? tall * k1 * sy : Math.min(tall, 2.5), fw: crown || w, fd: crown || d, crown: crown > 0, roof: !plain && standing && !!bk && !!p.w && tall * k1 >= 8 });
      }
    }
    if (any) count('prop');
    syncFlames(g, t);
  }
  const kindCols = new Map();
  const kindCol = k => { let c = kindCols.get(k); if (!c) kindCols.set(k, c = kindColor(k)); return c; };

  // the rubble in the boss's mouth
  function drawCarried(g, p) {
    const spec = specOf('props', PROP_DEFAULTS, p.kind), b = g.boss;
    const name = resolveProp(p, g, spec);
    let mp = null;
    try { mp = ctx.boss?.mouth?.(g); } catch { mp = null; }
    const x = mp ? mp.x : b.x + Math.cos(b.face) * 11, y = mp ? mp.z : b.y + Math.sin(b.face) * 11, h = mp ? Math.max(0.5, mp.y - 2.2) : 5;
    if (name && put(name, { x, y, h, rot: -b.face })) return;
    _m.compose(_p.set(x, h, y), _q.setFromAxisAngle(UP, -b.face), _s.set(p.r * 2, p.r * 1.4, p.r * 2));
    batchOf('#box').push(_m, kindCol(p.kind), 1);
  }

  // one flame tongue through fx3d's layer (base: the height it stands at), with nothing drawn if fx is not there
  function flame(x, y, base, h, w, seed, a = 0.95) {
    const L = F?.layers;
    if (!L?.FLAMES) { glow.add(x, base + h * 0.5, y, PAL.fire2, a, w * 1.4); return; }
    const wind = F.g.map?.wind;
    L.FLAMES.add(x, y, h, w, seed, a, (wind?.x || 0) * 0.004, base);
  }
  const FLAME_BUDGET = hi ? 130 : 64;
  const order = [];
  function syncFlames(g, t) {
    dbg.flames = 0;
    if (!burning.length) return;
    const b = g.boss, L = F.layers, wind = g.map?.wind || { x: 6, y: -3 };
    order.length = 0;
    // (nearest the middle of the picture first, a big thing before a small one: the budget runs out at the edges, on
    // the cabbages, where nobody is looking)
    const cx = F.cam ? F.cam.x : b.x, cy = F.cam ? F.cam.z : b.y;
    for (const q of burning) { q.key = Math.hypot(q.p.x - cx, q.p.y - cy) - Math.sqrt(q.fw * q.fd) * 5; order.push(q); }
    if (order.length > 12) order.sort((a, c) => a.key - c.key);
    let left = FLAME_BUDGET, smokes = hi ? 26 : 12, lights = 10;
    for (const q of order) {
      if (left <= 0) break;
      const p = q.p, top = q.top, D = KINDS[p.kind] || {};
      const w = q.fw, d = q.fd, sd = p.seed % 997, k = sat(p.burnT / (D.burnTime || 6));
      const grow = sat(p.burnT / 0.6), die = k > 0.85 ? (1 - k) / 0.15 : 1, pow = grow * (0.35 + 0.65 * die);
      const size = Math.sqrt(w * d);
      const n = Math.min(left, clamp(Math.round(size / 3.2), 1, 7));
      // (a roofed thing: half the tongues stand along the middle of its long side near the top, where the camera sees
      // them over the roof; the rest lick up the south wall. Anything inside the walls would be hidden)
      const along = q.roof && d > w * 1.15 ? 1 : 0;
      for (let j = 0; j < n; j++) {
        let fx, fy, base;
        if (q.roof && j % 2 === 0) {
          const u = (H1(sd, j) - 0.5) * 0.8;
          fx = p.x + (along ? 0 : u * w); fy = p.y + (along ? u * d : 0) + 0.6;
          base = top * (0.74 + 0.14 * H1(sd + 3, j));
        } else if (q.roof) {
          fx = p.x + (H1(sd, j) - 0.5) * w * 0.85; fy = p.y + d * 0.5 + 0.4;
          base = top * (0.1 + 0.35 * H1(sd + 3, j));
        } else if (q.crown) {
          const a = H1(sd, j) * TAU, rr = w * 0.5 * (0.3 + 0.7 * H1(sd + 7, j));
          fx = p.x + Math.cos(a) * rr; fy = p.y + Math.abs(Math.sin(a)) * rr * 0.6 + 0.4;
          base = top * (0.36 + 0.5 * (j + H1(sd + 3, j)) / n);
        } else {
          fx = p.x + (H1(sd, j) - 0.5) * w * 0.85; fy = p.y + (H1(sd + 7, j) - 0.2) * d * 0.5;
          base = top * (j === 0 ? 0.55 : 0.15 + 0.6 * H1(sd + 3, j));
        }
        const fl = 0.8 + 0.25 * Math.sin(t * (7 + j) + j * 2.1 + sd);
        const fh = (3.2 + Math.min(7, size * 0.45) * (0.6 + 0.6 * H1(sd + 5, j))) * fl * pow;
        flame(fx, fy, base, fh, 1.8 + Math.min(4.5, w * 0.28) * (0.6 + 0.5 * H1(sd + 9, j)), H1(sd, j + 20), 0.95 * Math.min(1, pow * 1.6));
        left--; dbg.flames++;
      }
      if (L) {
        if (lights-- > 0) L.ADD.add(p.x, top * 0.6 + 2, p.y, L.C(PAL.fire2), 0.2 * pow, Math.max(w, d) * 1.4 + 6, L.cells.SOFT);
        // embers, and a puff of grey going up with the wind (the big smoke is g.smoke's clouds)
        const s = fract(t / 1.3 + H1(sd, 91));
        L.ADD.add(p.x + (H1(sd, 4) - 0.5) * w + wind.x * s * 0.25, top * 0.7 + s * 14, p.y + wind.y * s * 0.25, L.C(s > 0.5 ? PAL.ember : PAL.fire3), (1 - s) * pow, 0.6, L.cells.DOT);
        if (smokes-- > 0) { const s2 = fract(t / 2.6 + H1(sd, 17)); L.NORM.add(p.x + wind.x * s2 * 1.2, top + 2 + s2 * 20, p.y + wind.y * s2 * 1.2, L.C('#6d655e'), 0.28 * (1 - s2) * pow, 4 + s2 * 10 + w * 0.15, L.cells.PUFF, sd + s2); }
      } else glow.add(p.x, top + 1, p.y, PAL.fire2, 0.8 * pow, 3);
    }
  }

  // ---------------------------------------------------------------------------------------------- scorches, craters

  const ashSeen = new WeakMap();   // ash → g.t when first seen (the fresh ones glow for a while)
  function syncAshes(g, t) {
    const list = g.ashes || [], L = F.layers;
    for (const s of list) {
      const rx = s.w ? s.w / 2 + 2.5 : s.r || 6, ry = s.h ? s.h / 2 + 2.5 : s.r || 6;
      if (!seenBox(s.x, s.y, Math.max(rx, ry) + 10)) continue;
      let t0 = ashSeen.get(s);
      if (t0 === undefined) ashSeen.set(s, t0 = F.fresh ? g.t - 99 : g.t);
      const sd = (s.seed || 0) % 997, rot = s.w ? (H1(sd, 1) - 0.5) * 0.12 : H1(sd, 1) * TAU;
      splat(s.x, s.y, rx * 1.22, ry * 1.22, rot, '#33291f', 0.62, 0.05);
      splat(s.x + (H1(sd, 2) - 0.5) * rx * 0.3, s.y + (H1(sd, 3) - 0.5) * ry * 0.3, rx * 0.74, ry * 0.74, rot + 1.9, '#17120e', 0.55, 0.06);
      const age = g.t - t0;
      if (age < 7 && age >= 0 && L) {
        // still warm: embers winking in the ash for a few seconds
        const k = 1 - age / 7;
        for (let j = 0; j < 3; j++) if (H1(sd + j, Math.floor(t * 3 + j * 1.7)) > 0.45)
          L.ADD.add(s.x + (H1(sd, j + 5) - 0.5) * rx * 1.3, 0.5, s.y + (H1(sd, j + 9) - 0.5) * ry * 1.3, L.C(PAL.fire1), 0.9 * k, 0.9, L.cells.DOT);
      }
    }
  }

  function syncCraters(g, t) {
    const list = g.craters || [];
    if (!list.length || F.L3?.craters === false) return;
    const n = variants('crater|v', i => `crater_${i}`);
    for (const c of list) {
      const r = c.r || 8;
      if (!seenBox(c.x, c.y, r + 20)) continue;
      count('crater');
      const sd = (c.seed || 0) % 997;
      splat(c.x, c.y, r * 1.5, r * 1.5, H1(sd, 1) * TAU, '#1c1712', 0.6, 0.045);
      const name = n ? `crater_${sd % n + 1}` : null, bk = name ? baked(name) : null;
      if (bk) put(name, { x: c.x, y: c.y, h: 0.02, rot: H1(sd, 2) * TAU, s: r / Math.max(4, bk.r * 0.9) }, { shadow: false });
      else splat(c.x, c.y, r * 0.9, r * 0.9, H1(sd, 3) * TAU, '#0c0a08', 0.85, 0.06);
      // a new one smokes and glows for a moment
      if (c.t != null && c.t < 1.5 && F.layers) {
        const L = F.layers, k = 1 - c.t / 1.5;
        L.ADD.add(c.x, 1, c.y, L.C(PAL.fire2), 0.4 * k, r * 2.2, L.cells.SOFT);
        L.NORM.add(c.x, 3 + c.t * 9, c.y, L.C('#5d564f'), 0.4 * k, r * (1 + c.t), L.cells.PUFF, sd);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- critters

  const critSt = new WeakMap();   // rigid critters: critter → { yaw, px, py }
  const WHITE = new THREE.Color(1, 1, 1), FLASH = new THREE.Color(2.4, 2.4, 2.4), ZAPW = new THREE.Color(3, 3, 3.2), ZAPB = new THREE.Color(0.06, 0.05, 0.05);
  const zapOn = (o, g) => o.zapT > g.t;
  function critterClip(c, g, st, spec, v) {
    if (zapOn(c, g)) return { clip: 'idle', loop: true, speed: 6, fade: 0.05 };   // rattling on the spot
    if (c.moving) {
      const run = c.scared > 0 || c.bolting, name = run ? 'run' : 'walk';
      // (the walk cycles are driven by the rules' own walk phase, one loop per `stride` of c.walk, as the 2D frames are)
      const dur = v.inst?.byName?.get(v.inst.has?.(name) ? name : 'walk')?.duration;
      const stride = spec.stride || (run ? 2.8 : 2);
      return dur ? { clip: name, alt: ['walk', 'idle'], loop: true, sync: fract((c.walk || 0) / stride) * dur, fade: 0.12 } : { clip: name, alt: ['walk', 'idle'], loop: true };
    }
    const idle = spec.idle ? val(spec.idle, c, g) : 'idle';
    return { clip: idle || 'idle', alt: ['idle'], loop: true, soft: true, fade: 0.3 };
  }
  // A skinned critter is a clone of its model, made on first sight: a village's hundred at once is a visible hitch.
  // In a running game no more are made in one frame than fit in MAKE_MS (the rest appear over the next frames; spare
  // views from an earlier level cost nothing). A frozen game (tools, a paused picture) gets them all at once.
  const MAKE_MS = 5, MAKE_MIN = 3;
  const critDrawn = new WeakMap();   // critter → the frame it was last drawn in
  let frameNo = 0, looks = [], looksPrev = [];
  const corpseLook = new WeakMap();  // critter corpse → { key, tint } of the one that died there (or null)
  function syncCritters(g, dt, t) {
    let any = false, made = 0;
    const t0 = performance.now(), paced = !F.lctx?.view?.frozen && !F.fresh;
    frameNo++;
    const lp = looksPrev; looksPrev = looks; looks = lp; looks.length = 0;
    for (const c of g.critters || []) {
      if (c.gone || c.dead) continue;
      const spec = specOf('critters', CRITTER_DEFAULTS, c.kind);
      if (spec.hide) continue;
      any = true;
      need('critter', spec.model || c.kind);
      if (spec.sync && val(spec.sync, c, g, api, dt, t) === true) continue;
      if (!seenBox(c.x, c.y, 40)) continue;
      const zap = zapOn(c, g), zf = zap ? Math.floor(t * 18) % 2 : 0;
      const h = val(spec.h, c, g) || 0, sc = val(spec.scale ?? 1, c, g);
      // the small and many: one instanced rigid body each, hopping along
      if (spec.rigid) {
        const name = spec.rigidModel && hasModel(spec.rigidModel) ? spec.rigidModel : models.critter?.[spec.model || c.kind] ? '@' + (spec.model || c.kind) : null;
        if (name) {
          let cs = critSt.get(c);
          if (!cs) critSt.set(c, cs = { yaw: c.face ?? ((c.fx || 1) > 0 ? 0 : Math.PI), px: c.x, py: c.y });
          const dx = c.x - cs.px, dy = c.y - cs.py, far = dx * dx + dy * dy;
          let want = cs.yaw;
          if (far > 0.0004 && far < 40000) want = Math.atan2(dy, dx); else if (!c.moving) want = Math.abs(angD(cs.yaw, (c.fx || 1) > 0 ? 0 : Math.PI)) > 1.7 ? ((c.fx || 1) > 0 ? 0 : Math.PI) : cs.yaw;
          cs.yaw += angD(want, cs.yaw) * Math.min(1, dt * 10); cs.px = c.x; cs.py = c.y;
          const hopH = spec.hop ?? 0.8, ph = (c.walk || 0) * 2.4;
          const hop = zap ? Math.abs(Math.sin(t * 40 + c.id)) * 0.5 : c.moving ? Math.abs(Math.sin(ph)) * hopH * (c.scared > 0 ? 1.5 : 1) : 0;
          // (standing: a peck now and then, as the 2D hen's head goes down)
          const peck = !c.moving && !zap && Math.sin(g.t * 3 + c.seed) > 0.4 ? -0.35 * Math.abs(Math.sin(g.t * 9 + c.seed)) : 0;
          _e.set(0, -cs.yaw, peck + (c.moving ? Math.sin(ph) * 0.12 : 0), 'YXZ');
          put(name, { x: c.x, y: c.y, h: h + hop, q: _q.setFromEuler(_e), s: sc, color: zap ? (zf ? ZAPW : ZAPB) : c.hitT > 0 ? FLASH : null });
          _e.order = 'YXZ';
          continue;
        }
      }
      const key = spec.variantKey ? val(spec.variantKey, c, g) : '';
      // (remembered a frame, so its body can lie in its own colours: the rules' corpse does not say whose it was)
      if (key && spec.tintRoles) looks.push({ kind: c.kind, x: c.x, y: c.y, key, tint: val(spec.tintRoles, c, g) });
      if (paced && critDrawn.get(c) !== frameNo - 1 && made >= MAKE_MIN && performance.now() - t0 > MAKE_MS) continue;
      critDrawn.set(c, frameNo);
      const v = view(c, 'critter:' + c.kind + (key ? ':' + key : ''), () => {
        made++;
        const nv = fromModel(models.critter?.[spec.model || c.kind], { outline: spec.outline ?? 0.1, tint: spec.tintRoles ? val(spec.tintRoles, c, g) : null, bakedTint: true }, () => critterPlaceholder(c, kit), Array.isArray(sc) ? 1 : sc);
        return nv;
      });
      const yaw = c.face != null && spec.yaw !== 'fx'
        ? ((v.st ||= {}).yaw = (v.st.yaw ?? c.face) + angD(c.face, v.st.yaw ?? c.face) * Math.min(1, dt * (spec.yawRate || 8)))
        : heading(v, c.x, c.y, c.x + (c.fx || 1), c.y, dt, spec.yawRate || 10);
      v.root.position.set(c.x, h, c.y);
      v.root.rotation.set(0, -yaw, 0);
      if (v.placeholder) v.body.position.y = c.moving ? Math.abs(Math.sin((c.walk || 0) * 2)) * 0.4 : 0;
      else {
        const st = track(v, c.x, c.y, g);
        const want = spec.clip ? val(spec.clip, c, g, st, v) : hooks.critter ? hooks.critter(c, g, st) : null;
        animate(v, want || critterClip(c, g, st, spec, v), dt);
      }
      if (zap) tintView(v, zf ? { flash: 0.9 } : { tint: '#14100c', tintK: 0.9 });
      else tintView(v, { flash: c.hitT > 0 ? 0.4 : 0 });
      if (zap && F.layers) F.layers.ADD.add(c.x + (H1(c.id, Math.floor(t * 20)) - 0.5) * 4, 2 + H1(c.id + 3, Math.floor(t * 20)) * 4, c.y, F.layers.C(PAL.spark || '#fff07a'), 0.9, 1.4, F.layers.cells.STAR, t * 9);
    }
    if (any) count('critter');
  }

  // their bodies: the death clip plays out on the corpse's own clock and holds; or a rigid corpse model; squashed
  // ones lie flat in a pool, charred ones are black, smoke and wink with embers for a while
  function syncCritterCorpses(g, t) {
    const L = F.layers;
    for (const c of g.corpses || []) {
      const a = c.t > 30 ? Math.max(0, (40 - c.t) / 10) : 1;
      if (c.charred && a > 0 && seenBox(c.x, c.y, 20)) charFx(c, g, t);
      if (!c.critter) continue;
      const spec = specOf('corpses', {}, c.critter), cspec = specOf('critters', CRITTER_DEFAULTS, c.critter);
      if (spec.hide || !seenBox(c.x, c.y, 30)) continue;
      count('critterCorpse');
      if (spec.sync && val(spec.sync, c, g, api) === true) continue;
      const rigidName = val(spec.model, c, g) || cspec.corpse, rec = models.critter?.[cspec.model || c.critter];
      const sc = val(spec.scale ?? cspec.scale ?? 1, c, g);
      const sd = Math.round(c.x * 7 + c.y * 13) & 1023;
      const rot = ((c.fx || 1) > 0 ? 0 : Math.PI) + (H1(sd, 1) - 0.5) * 1.1;
      const sqx = c.squish ? 1.4 : 1, sqy = c.squish ? 0.3 : 1;
      _wc.setRGB(1, 1, 1);
      if (c.charred) _wc.setRGB(0.17, 0.14, 0.12); else _wc.multiplyScalar(0.82);
      const useRigid = rigidName && hasModel(rigidName) && (!rec || !rec.clips?.some(k => /death/i.test(k.name)) || c.t > 1.2 || c.squish || cspec.rigid);
      if (useRigid) {
        put(rigidName, { x: c.x, y: c.y, h: -0.05, rot, sx: sc * sqx, sy: sc * sqy, sz: sc * sqx, color: _wc, fade: a }, { shadow: false });
      } else if (rec && !cspec.rigid) {
        let look = corpseLook.get(c);
        if (look === undefined) {
          look = null;
          let best = 64;
          for (const l of looksPrev) { if (l.kind !== c.critter) continue; const d2 = (l.x - c.x) ** 2 + (l.y - c.y) ** 2; if (d2 < best) { best = d2; look = l; } }
          corpseLook.set(c, look && { key: look.key, tint: look.tint });
        }
        const v = view(c, 'ccorpse:' + c.critter + (look ? ':' + look.key : ''), () => {
          const nv = fromModel(rec, look ? { tint: look.tint, bakedTint: true } : {}, null, sc);
          nv.inst.scene.traverse(o => { if (o.isMesh) o.castShadow = false; });
          return nv;
        });
        if (v.fresh) { v.fresh = false; v.deathT = -1; }
        if (v.inst?.mixer) {
          if (!v.inst.cur || v.inst.curName !== 'death') v.inst.play('death', { loop: false, fade: 0, alt: ['idle'] });
          const cur = v.inst.cur, dur = cur?.getClip().duration || 0, at = Math.min(c.t, dur - 0.001);
          if (cur && v.deathT !== at) { v.deathT = at; cur.time = Math.max(0, at); cur.paused = false; cur.enabled = true; v.inst.mixer.update(0); }
        }
        v.root.position.set(c.x, -0.1, c.y);
        v.root.rotation.set(0, rot, 0);
        v.root.scale.set(sqx, sqy, sqx);
        tintView(v, { char: c.charred ? 0.88 : 0, alpha: Math.min(0.9, a), dead: true });
      } else if (rec && cspec.rigid) {
        // (a hen: its rest pose on its side)
        _e.set(Math.PI / 2 * 0.92, rot, 0, 'YXZ');
        put('@' + (cspec.model || c.critter), { x: c.x, y: c.y, h: 0.9 * sc, q: _q.setFromEuler(_e), sx: sc * sqx, sy: sc, sz: sc * sqy, color: _wc, fade: a }, { shadow: false });
      } else {
        const r = CRITTERS[c.critter]?.r || 2.5;
        _m.compose(_p.set(c.x, 0, c.y), _q.setFromAxisAngle(UP, rot), _s.set(r * 2.2 * sqx, r * 0.7 * sqy, r * 1.2 * sqx));
        batchOf('#box').push(_m, c.charred ? CHAR : kindCol(c.critter), a);
      }
      if (!c.charred && a > 0) {
        const grow = Math.min(1, 0.35 + c.t * 0.9), r = (CRITTERS[c.critter]?.r || 2.5) * (c.squish ? 1.7 : 0.9) * grow;
        splat(c.x, c.y + 0.3, r * 1.25, r, rot, '#8f1e19', (c.squish ? 0.85 : 0.6) * a, 0.08);
      }
    }
  }
  // a charred body (hero or animal): embers for 6 s, a thread of smoke for 9, grey flecks of ash
  function charFx(c, g, t) {
    const L = F.layers;
    if (!L) return;
    const age = c.t - (c.charAt || 0), sd = Math.round(c.x * 7 + c.y * 13) & 1023;
    if (age < 6) for (let j = 0; j < 3; j++) if (Math.floor(t * 3 + j * 0.37 + sd) % 3 === j % 3)
      L.ADD.add(c.x + (H1(sd, j) - 0.5) * 4, 0.9 + H1(sd, j + 4) * 1.2, c.y + (H1(sd, j + 8) - 0.5) * 2.4, L.C(PAL.fire1), 0.95 * (1 - age / 6), 0.85, L.cells.DOT);
    if (age < 9) {
      const wind = g.map?.wind || { x: 6, y: -3 }, k = 1 - age / 9;
      for (let j = 0; j < 2; j++) { const s = fract(t / 2.2 + j * 0.5 + H1(sd, 31)); L.NORM.add(c.x + wind.x * s * 0.7 + Math.sin(t * 2 + j) * 0.6, 1.5 + s * 13, c.y + wind.y * s * 0.7, L.C('#4d4741'), 0.3 * (1 - s) * k, 2 + s * 4.5, L.cells.PUFF, sd + j + s); }
    }
    for (let j = 0; j < 2; j++) splat(c.x + (H1(sd, j + 12) - 0.5) * 5, c.y + (H1(sd, j + 15) - 0.5) * 3, 1.1, 0.8, j, '#5a554c', 0.5, 0.09);
    splat(c.x, c.y, 4.2, 3.2, H1(sd, 2) * TAU, '#17120e', 0.6, 0.05);
  }

  // ---------------------------------------------------------------------------------------------- adds

  const CASTERS = new Set(['necro', 'skel_caster', 'skel_healer', 'spitter']);
  const addSt = new WeakMap();    // add → { sw, n, clip, leaps, mode, x, y, yaw, kind, hp }
  let dying = [], lastAdds = new Set(), lastMap = null, lastGT = 0;
  const lookKey = g => (g.look?.cow ? 'cow' : String(g.look?.fur ?? ''));
  function addView(a, g, kind = a.kind) {
    const spec = specOf('adds', ADD_DEFAULTS, kind);
    const gn = kind === 'gnasher';
    return view(a, 'add:' + kind + (gn ? ':' + lookKey(g) : ''), () => {
      let tint = spec.tintRoles ? val(spec.tintRoles, a, g) : null;
      if (gn) { const R = coatRamp(g.look || {}); tint = { fur: R[3], fur_belly: R[2] || R[3], fur_dark: R[1] || R[2], ...(tint || {}) }; }
      const nv = fromModel(models.add?.[spec.model || kind] || models.extra?.['add_' + kind], { outline: spec.outline ?? 0.1, tint, bakedTint: true }, () => addPlaceholder(kind, g.look, kit), val(spec.scale ?? 1, a, g));
      nv.pips = nv.inst ? [nv.inst.scene.getObjectByName('pip_1'), nv.inst.scene.getObjectByName('pip_2')] : null;
      nv.tipO = nv.inst?.scene.getObjectByName('tip') || null;
      return nv;
    });
  }
  const _wp = new THREE.Vector3();
  function addClip(a, g, st, as, v) {
    const has = n => v.inst?.has?.(n);
    if (a.t < 0.8 && has('spawn') && !(a.swing > 0)) return { clip: 'spawn', loop: false, key: 'spawn', sync: Math.max(0, a.t), fade: 0 };
    if (a.kind === 'skel_rider') {
      if (a.mode === 'leap') return { clip: 'leap', alt: ['attack', 'run'], loop: false, key: 'leap' + as.leaps, sync: (a.modeT || 0) / 0.22 * 0.25, fade: 0.04 };
      if (a.mode === 'run') return { clip: 'run', alt: ['walk'], loop: true, speed: clamp((a.v || 40) / 50, 0.7, 2.6), fade: 0.1 };
    }
    if (a.swing > 0) {
      // (the rules deal the blow as they set a.swing: the clip starts a little way in, so the hit pose is there at once)
      const cast = a.kind === 'necro' ? as.cast : CASTERS.has(a.kind);
      return { clip: cast ? 'cast' : 'attack', alt: ['attack', 'cast'], loop: false, key: 'a' + as.n, at: 0.07, fade: 0.04 };
    }
    if (a.moving) return { clip: 'walk', loop: true, speed: clamp((st.pace || 26) / (a.kind === 'gnasher' || a.kind === 'skel_pig' ? 36 : 27), 0.6, 2.4), soft: true, fade: 0.12 };
    return { clip: 'idle', loop: true, soft: true, fade: 0.2 };
  }
  function syncAdds(g, dt, t) {
    const now = new Set();
    // (a new level or a loaded save: nobody "died", the lists were simply emptied)
    const cut = lastMap !== g.map || g.t < lastGT - 0.001 || g.t > lastGT + 2;
    if (cut) { dying.length = 0; lastAdds = new Set(); }
    lastMap = g.map; lastGT = g.t;
    for (const a of g.adds || []) {
      now.add(a);
      const spec = specOf('adds', ADD_DEFAULTS, a.kind);
      need('add', spec.model || a.kind);
      count('add');
      let as = addSt.get(a);
      if (!as) addSt.set(a, as = { sw: 0, n: 0, leaps: 0, mode: a.mode, cast: false });
      if ((a.swing || 0) > as.sw + 1e-4) { as.n++; as.cast = a.kind === 'necro' && a.swing < 0.39; }
      as.sw = a.swing || 0;
      if (a.mode !== as.mode) { if (a.mode === 'leap') as.leaps++; as.mode = a.mode; }
      as.x = a.x; as.y = a.y; as.kind = a.kind; as.hp = a.hp;
      if (spec.hide) continue;
      if (spec.sync && val(spec.sync, a, g, api, dt, t) === true) continue;
      const v = addView(a, g);
      // which way it looks: the way it goes; standing, toward what it is fighting (the boss's foes), else its side
      let tx = a.x + (a.fx || 1) * 10, ty = a.y;
      if (a.kind === 'skel_rider' && a.dir != null && (a.mode === 'run' || a.mode === 'leap')) { tx = a.x + Math.cos(a.dir) * 10; ty = a.y + Math.sin(a.dir) * 10; }
      const yaw = heading(v, a.x, a.y, tx, ty, dt, 12);
      as.yaw = yaw;
      const z = a.z || 0;
      v.root.position.set(a.x, z + (a.swing > 0 && a.kind === 'gnasher' && v.placeholder ? 1 : 0), a.y);
      v.root.rotation.set(0, -yaw, 0);
      if (v.placeholder) v.body.position.y = a.moving ? Math.abs(Math.sin((a.walk || 0) * 2)) * 0.5 : 0;
      else {
        const st = track(v, a.x, a.y, g, a.atk);
        const want = spec.clip ? val(spec.clip, a, g, st, v) : hooks.add ? hooks.add(a, g, st) : null;
        animate(v, want || addClip(a, g, st, as, v), dt);
      }
      tintView(v, { flash: a.hit > 0 ? 0.4 : 0 });
      // the leap: its shadow stays on the ground under it
      if (z > 0.3) splat(a.x, a.y, 2.2, 1.6, 0, '#05080a', 0.3, 0.09);
      if (a.kind === 'necro') {
        // two pips over the hood: lit when a raise is ready
        for (let i = 0; i < 2; i++) {
          const o = v.pips?.[i];
          if (o) { v.root.updateMatrixWorld(true); o.getWorldPosition(_wp); } else _wp.set(a.x - 1 + i * 2, v.placeholder ? 8.5 : 9.4, a.y);
          const on = (a.charges || 0) > i;
          glow.add(_wp.x, _wp.y, _wp.z, on ? PAL.heal : '#2e1a3c', 1, on ? 1.7 + 0.25 * Math.sin(t * 6 + i) : 1.2);
        }
        if (a.swing > 0 && v.tipO) { v.tipO.getWorldPosition(_wp); glow.add(_wp.x, _wp.y, _wp.z, PAL.heal, 0.95, 3.2); }
      }
      if ((a.kind === 'skel_caster' || a.kind === 'skel_healer') && a.swing > 0) {
        // (the real look's skeletons are taller and their `tip` socket sits on the staff's light: the flash goes there)
        if (REAL && v.tipO) { v.tipO.getWorldPosition(_wp); glow.add(_wp.x, _wp.y, _wp.z, a.kind === 'skel_healer' ? PAL.heal : '#ffffff', 0.9, 2.4); }
        else glow.add(a.x + Math.cos(yaw) * 1.5, 5.6, a.y + Math.sin(yaw) * 1.5, a.kind === 'skel_healer' ? PAL.heal : '#ffffff', 0.9, 2.4);
      }
    }
    // one that was here a frame ago and is not now has died: a copy plays its death where it stood
    if (!cut) for (const a of lastAdds) if (!now.has(a)) {
      const as = addSt.get(a);
      if (as && as.x != null && dying.length < 24 && seenBox(as.x, as.y, 30)) dying.push({ kind: as.kind, x: as.x, y: as.y, yaw: as.yaw || 0, t: 0 });
    }
    lastAdds = now;
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i];
      d.t += dt;
      if (d.t > 2.4) { dying.splice(i, 1); continue; }
      const v = addView(d, g, d.kind);
      v.root.position.set(d.x, 0, d.y);
      v.root.rotation.set(0, -d.yaw, 0);
      if (v.placeholder) { v.root.scale.setScalar(Math.max(0.01, 1 - d.t / 0.5)); if (d.t > 0.5) v.root.visible = false; continue; }
      animate(v, { clip: 'death', alt: [], loop: false, key: d, sync: d.t, fade: 0.03 }, dt);
      if (!v.inst?.has?.('death')) { v.root.visible = false; continue; }
      tintView(v, { alpha: d.t > 1.5 ? Math.max(0, 1 - (d.t - 1.5) / 0.9) : 1 });
    }
  }

  // ---------------------------------------------------------------------------------------------- unit states

  // blocks of ice: one instanced translucent box each
  const ICE_CAP = 96;
  const iceMat = baseMat({ color: PAL.ice1, transparent: true, opacity: 0.56, depthWrite: false, emissive: new THREE.Color(PAL.ice2), emissiveIntensity: 0.35 }, { surf: SURF.gloss });
  const iceGeo = (() => {
    // a block with a chipped top: a box whose upper corners are pulled in
    const g2 = new THREE.BoxGeometry(1, 1, 1, 1, 2, 1).translate(0, 0.5, 0), P = g2.attributes.position;
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 0.9) { P.setX(i, P.getX(i) * 0.78); P.setZ(i, P.getZ(i) * 0.78); }
    g2.computeVertexNormals();
    return g2;
  })();
  const ices = new THREE.InstancedMesh(iceGeo, iceMat, ICE_CAP);
  ices.instanceMatrix.setUsage(THREE.DynamicDrawUsage); ices.count = 0; ices.frustumCulled = false; ices.castShadow = true; ices.renderOrder = 4;
  root.add(ices);
  let nIce = 0;

  function unitView(u) {
    const kind = u.role === 'rider' ? 'rider' : CLASS[u.cls]?.pet ? 'pet:' + u.cls : 'hero:' + u.cls;
    try { return view(u, kind, () => null); } catch { return null; }
  }
  function syncUnits(g, dt, t) {
    const L = F.layers, wind = g.map?.wind || { x: 6, y: -3 };
    nIce = 0;
    for (const u of g.units || []) {
      if (u.gone || u.dead) continue;
      const enc = u.encase > 0, zap = u.zapT > g.t, pois = u.poison && u.poison.t > 0, burn = !!u.burn;
      if (!enc && !zap && !pois && !burn && !(u.root > 0) && !(u.stun > 0)) continue;
      if (!seenBox(u.x, u.y, 30)) continue;
      const small = !!CLASS[u.cls]?.pet, head = small ? 5 : 7.6, id = u.id || 0;
      const mounted = u.role === 'rider' && u.mounted;
      if (enc) {
        // frozen in a block that melts as the moment passes (2D: 7 wide, up to 9 tall), a puddle growing under it
        const k = sat(u.encase / (u.encaseMax || u.encase || 1)), hh = Math.max(2.4, (head + 2.6) * (0.4 + 0.6 * k)), wd = (small ? 4.6 : 5.8) * (0.86 + 0.14 * k);
        if (nIce < ICE_CAP) { _m.compose(_p.set(u.x, 0, u.y), _q.setFromAxisAngle(UP, H1(id, 3) * 0.8), _s.set(wd, hh, wd)); ices.setMatrixAt(nIce++, _m); }
        splat(u.x, u.y, wd * (0.75 + 0.6 * (1 - k)), wd * (0.6 + 0.5 * (1 - k)), id, PAL.ice2, 0.55, 0.08);
        const v = unitView(u);
        if (v) tintView(v, { tint: PAL.ice0, tintK: 0.55 });
        if (L) {
          for (let j = 0; j < 2; j++) if (Math.floor(t * 4 + j * 1.3 + id) % 3 === 0) L.ADD.add(u.x + (H1(id, j + Math.floor(t * 4)) - 0.5) * wd * 0.8, hh * (0.4 + 0.6 * H1(id + 2, j + Math.floor(t * 4))), u.y + wd * 0.5, L.C('#ffffff'), 0.9, 1.5, L.cells.STAR, j);
          if (k < 0.8) { const s = fract(t * 1.5 + id * 0.37); L.NORM.add(u.x + (H1(id, 7) - 0.5) * wd, hh * 0.7 * (1 - s), u.y + wd * 0.5, L.C(PAL.ice1), 0.8 * (1 - s), 0.8, L.cells.DROP); }
        }
        continue;
      }
      if (zap) {
        // held by the beam: flickering white and black at 18 Hz, sparks jumping off
        const v = unitView(u), fl = Math.floor(t * 18) % 2;
        if (v) tintView(v, fl ? { flash: 0.95 } : { tint: '#14100c', tintK: 0.92 });
        if (L) for (let j = 0; j < 2; j++) { const q = Math.floor(t * 18) + j * 7; L.ADD.add(u.x + (H1(id, q) - 0.5) * 5, 1 + H1(id + 1, q) * head, u.y + (H1(id + 2, q) - 0.5) * 3, L.C(j ? '#ffffff' : (PAL.spark || '#fff07a')), 0.95, 1.6, L.cells.STAR, q); }
        else glow.add(u.x, head * 0.6, u.y, '#ffffff', fl ? 0.9 : 0.2, 4);
      }
      if (burn && L) {
        // alight: flames climbing him as he chars, smoke trailing behind
        const k = sat(u.burn.t / 3.2), bh = mounted ? 6 : 1.2;
        for (let j = 0; j < 3; j++) flame(u.x + Math.sin(id + j * 2.1) * 0.9, u.y + 0.4 + Math.cos(id + j * 1.7) * 0.6, bh + j * 1.6, (3 + 2.2 * k) * (0.8 + 0.25 * Math.sin(t * 11 + j * 2 + id)), 2.2 + k, H1(id, j), 0.92);
        L.ADD.add(u.x, head * 0.6, u.y, L.C(PAL.fire2), 0.22, 9, L.cells.SOFT);
        for (let j = 0; j < 2; j++) { const s = fract(t * 1.6 + j * 0.5 + id * 0.13); L.NORM.add(u.x + wind.x * s * 0.5, head + s * 9, u.y + wind.y * s * 0.5, L.C('#4d4741'), 0.32 * (1 - s), 2 + s * 4, L.cells.PUFF, id + j + s); }
      }
      if (pois) {
        // poisoned: green motes rising off him, a sickly tinge
        if (!zap && !burn) { const v = unitView(u); if (v) tintView(v, { flash: u.hit > 0 ? 0.4 : 0, tint: '#9ae03a', tintK: 0.28 }); }
        if (L) for (let j = 0; j < 4; j++) {
          const s = fract(t * 0.9 + j / 4 + id * 0.29);
          L.ADD.add(u.x + Math.sin(j * 2.4 + id + s * 3) * 1.8, 1 + s * (head + 2), u.y + Math.cos(j * 1.9 + id) * 1.2, L.C(j % 2 ? '#9ae03a' : '#4a8a1a'), Math.sin(s * Math.PI) * 0.9, 1.0 + 0.5 * (1 - s), L.cells.DOT);
        }
        else glow.add(u.x, head, u.y, '#9ae03a', 0.6, 1.6);
      }
      if (u.root > 0) {
        // rooted: frost gripping the feet
        splat(u.x, u.y, 3.1, 2.4, id, '#eaf8ff', 0.6, 0.08);
        if (L) for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + id; L.NORM.add(u.x + Math.cos(a) * 1.7, 0.9 + 0.5 * H1(id, j), u.y + Math.sin(a) * 1.2, L.C(j % 2 ? '#ffffff' : PAL.ice1), 0.95, 2.1, L.cells.FLAKE, a + Math.sin(t * 2) * 0.1); }
      }
      if (u.stun > 0 && L && u.role !== 'rider') {
        // roar-stunned: stars circling the head (render3d adds two gold lights; these are the stars themselves)
        const a = t * 6 + id;
        for (let j = 0; j < 3; j++) L.ADD.add(u.x + Math.cos(a + j * TAU / 3) * 2.5, head + 1.3 + Math.sin(a * 0.7 + j) * 0.25, u.y + Math.sin(a + j * TAU / 3) * 1.4, L.C(PAL.gold), 1, 1.9, L.cells.STAR, a + j);
      }
    }
    ices.count = nIce; ices.visible = nIce > 0;
    if (nIce) ices.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------------------------- shots

  const SHOT_K = { arrow: 1.7, bolt: 1.55 }, SHOT_MODEL = { arrow: 'arrow', bolt: 'ballista_bolt' };
  const SHOT_BOX = { arrow: [4, 0.3, 0.3, '#8a5a36'], bolt: [11, 0.8, 0.8, '#7a5232'] };
  // a shaft with its middle at (x, h, y), pointing along dir (unit), solid or dither-faded
  function shaft(kind, x, h, y, dir, k, fade = 1, color = null) {
    _q.setFromUnitVectors(XAXIS, dir);
    const name = SHOT_MODEL[kind], B = hasModel(name) ? batchOf(name, { shadow: kind === 'bolt' }) : null;
    if (B) { _m.compose(_p.set(x, h, y), _q, _s.set(k, k, k)); B.push(_m, color, fade); return B.bk; }
    const bx = SHOT_BOX[kind];
    // (the box stands on its base: lift it back by half its thickness)
    _m.compose(_p.set(x, h, y), _q, _s.set(bx[0] * k * 0.4, bx[1] * k, bx[2] * k));
    batchOf('#box').push(_m, col(bx[3]), fade);
    return null;
  }
  const halfLen = (kind, k) => { const bk = baked(SHOT_MODEL[kind]); return (bk ? bk.x1 : SHOT_BOX[kind][0] * 0.2) * k; };
  const _bp = new THREE.Vector3(), _bq = new THREE.Quaternion(), _pitchQ = new THREE.Quaternion();
  function syncShots(g, t) {
    const b = g.boss;
    for (const o of g.shots || []) {
      count('shot');
      const k = SHOT_K[o.kind] || 1.5, sp = Math.hypot(o.vx, o.vy) || 1;
      _d.set(o.vx, o.vz, o.vy).normalize();
      shaft(o.kind, o.x, Math.max(0.3, o.z), o.y, _d, k);
      // its shadow on the ground under it, fainter the higher it flies
      const hl = o.kind === 'bolt' ? 5 : 2.6;
      splat(o.x - o.vx / sp * hl * 0.4, o.y - o.vy / sp * hl * 0.4, hl, o.kind === 'bolt' ? 1 : 0.55, -Math.atan2(o.vy, o.vx), '#05080a', clamp(0.42 - o.z / 160, 0.12, 0.42), 0.1);
      if (o.kind === 'bolt' && F.layers) F.layers.NORM.add(o.x - o.vx / sp * 6, o.z, o.y - o.vy / sp * 6, F.layers.C('#e8e0cc'), 0.25, 1.6, F.layers.cells.SOFT);
    }
    for (const o of g.stuck || []) {
      if (!seenBox(o.x, o.y, 20)) continue;
      count('stuck');
      const kind = o.kind || 'arrow', k = SHOT_K[kind] || 1.5, fade = o.t > o.life - 1 ? sat(o.life - o.t) : 1, hl = halfLen(kind, k);
      if (o.flat) {
        const a = o.a + (o.spin || 0);
        _d.set(Math.cos(a), 0, Math.sin(a));
        shaft(kind, o.x, 0.25, o.y, _d, k, fade);
      } else {
        // stuck in the ground at the angle it came down, its head buried (a bolt a third of the way in)
        const cp = Math.cos(o.pitch || 0.6), sn = Math.sin(o.pitch || 0.6);
        _d.set(Math.cos(o.a) * cp, -sn, Math.sin(o.a) * cp).normalize();
        const back = hl - (kind === 'bolt' ? 3.6 : 1.1);
        shaft(kind, o.x - _d.x * back, -_d.y * back, o.y - _d.z * back, _d, k, fade);
        splat(o.x - Math.cos(o.a) * hl * 0.6, o.y - Math.sin(o.a) * hl * 0.6, hl * 0.8, 0.5, -o.a, '#05080a', 0.28 * fade, 0.09);
        if (kind === 'bolt') splat(o.x, o.y, 2.6, 2, o.a, '#3a2a1a', 0.8 * fade, 0.08);
      }
    }
    // arrows in the hide: where they went in, in the boss's own frame, sticking out the way they came
    const bv = ctx.boss?.view?.();
    const arrows = b.arrows || [];
    if (arrows.length || b.pin) {
      const cf = Math.cos(b.face), sf = Math.sin(b.face), lift = b.z || 0, top = (ctx.boss?.backTop?.() ?? 12);
      for (const a of arrows) {
        count('hideArrow');
        const k = SHOT_K.arrow, hl = halfLen('arrow', k), fade = a.life - a.t < 0.5 ? sat((a.life - a.t) / 0.5) : 1;
        let done = false;
        if (bv && !bv.placeholder) {
          try {
            ctx.boss.onBack(a.lx, a.ly, a.a, 0.6, _bp, _bq);
            // (nose down into the fur: pitched about the shaft's own sideways axis)
            _bq.multiply(_pitchQ.setFromAxisAngle(_ax.set(0, 0, 1), -0.85));
            _d.set(1, 0, 0).applyQuaternion(_bq);
            if (Number.isFinite(_bp.x + _d.x)) { shaft('arrow', _bp.x - _d.x * (hl - 0.9), _bp.y - _d.y * (hl - 0.9), _bp.z - _d.z * (hl - 0.9), _d, k, fade); done = true; }
          } catch { done = false; }
        }
        if (!done) {
          const wx = b.x + a.lx * cf - a.ly * sf, wy = b.y + a.lx * sf + a.ly * cf, ang = a.a + b.face;
          _d.set(Math.cos(ang) * 0.65, -0.76, Math.sin(ang) * 0.65).normalize();
          shaft('arrow', wx - _d.x * (hl - 0.9), top * 0.8 + lift - _d.y * (hl - 0.9), wy - _d.z * (hl - 0.9), _d, k, fade);
        }
      }
      if (b.pin && (b.pinned > 0 || b.pin.t == null)) {
        // the ballista bolt: through the boss and into the ground, its tail standing up over the back
        count('pin');
        const k = 2.1, hl = halfLen('bolt', k), ang = b.pin.a + b.face, pt = 0.95;
        const wx = b.x + b.pin.lx * cf - b.pin.ly * sf, wy = b.y + b.pin.lx * sf + b.pin.ly * cf;
        _d.set(Math.cos(ang) * Math.cos(pt), -Math.sin(pt), Math.sin(ang) * Math.cos(pt)).normalize();
        // the shaft passes through the back above (wx, wy) and its head is in the ground beyond
        const thru = top * 0.7, run = thru / Math.sin(pt), gx = wx + _d.x * run, gy = wy + _d.z * run, back = hl - 2.5;
        shaft('bolt', gx - _d.x * back, -_d.y * back, gy - _d.z * back, _d, k);
        splat(gx, gy, 3, 2.4, ang, '#3a2a1a', 0.8, 0.08);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- water

  let water = null;   // { mesh, tex, data, grid, sum, checked }
  const waterU = {
    uWater: { value: null }, uWGrid: { value: new THREE.Vector4(1, 1, 0, 6) },
    uWShallow: { value: new THREE.Color('#5a9db4') }, uWDeep: { value: new THREE.Color('#2f6a86') }, uWFoam: { value: new THREE.Color('#e4f4f2') },
  };
  function waterMaterial() {
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    return patchWorld(m, {
      key: '-world-water', uniforms: waterU,
      fragmentHead: 'uniform sampler2D uWater; uniform vec4 uWGrid; uniform vec3 uWShallow, uWDeep, uWFoam;',
      color: /* glsl */`
        vec2 wuv = vEgWorld.xz / uWGrid.xy;
        wuv = clamp(wuv, 0.5 * uWGrid.w / uWGrid.xy, 1.0 - 0.5 * uWGrid.w / uWGrid.xy);
        // (half a cell: texel centres sit on cell centres)
        vec4 wm = texture2D(uWater, wuv);
        float wn = eg_noise(vEgWorld.xz * 0.3 + vec2(uTime * 0.12, -uTime * 0.07));
        float wk = wm.r + wm.g + (wn - 0.5) * 0.3;
        if (wk < 0.5) discard;
        float wsh = smoothstep(0.5, 0.62, wk);
        // open water: a shallow band along the shore, deep in the middle, slow ripples and glints sliding over it
        float wdep = wm.r + (wn - 0.5) * 0.35;
        vec3 wc = mix(uWShallow, uWDeep, smoothstep(0.82, 0.9, wdep));
        float wr = eg_noise(vec2(vEgWorld.x * 0.22 + uTime * 0.35, vEgWorld.z * 0.8 - uTime * 0.16));
        wc = mix(wc, uWShallow * 1.08, smoothstep(0.66, 0.72, wr) * 0.3);
        float wg = eg_noise(vec2(vEgWorld.x * 0.5 - uTime * 0.5, vEgWorld.z * 1.9 + uTime * 0.21));
        wc = mix(wc, uWFoam, smoothstep(0.86, 0.88, wg) * 0.4);
        // the shore: a foam line that breathes
        wc = mix(uWFoam, wc, smoothstep(0.0, 1.0, wsh) * (0.75 + 0.25 * smoothstep(0.62, 0.74 + 0.05 * sin(uTime * 1.3 + vEgWorld.x * 0.2), wk)));
        float wa = 0.9;
        // filled with rubble: tumbled stones, just awash
        if (wm.g > 0.5 * (wm.r + wm.g) && wm.g > 0.25) {
          vec2 sc = vEgWorld.xz / 2.3, si = floor(sc), sf = fract(sc) - 0.5;
          vec2 so = vec2(eg_hash(si), eg_hash(si + 7.3)) - 0.5;
          float sd = length(sf - so * 0.45), sh = eg_hash(si + 3.1);
          vec3 stone = mix(vec3(0.33, 0.34, 0.31), vec3(0.62, 0.61, 0.56), sh);
          if (sh > 0.78) stone = vec3(0.47, 0.34, 0.22);
          stone *= 1.0 - 0.45 * smoothstep(0.25, 0.48, sd);
          wc = mix(stone, uWDeep * 0.8, smoothstep(0.36, 0.5, sd) * 0.75);
          wa = 1.0;
        }
        diffuseColor.rgb = wc; diffuseColor.a = wa * smoothstep(0.5, 0.54, wk);`,
    });
  }
  function dropWater() {
    if (!water) return;
    root.remove(water.mesh); water.mesh.geometry.dispose(); water.mesh.material.dispose(); water.tex.dispose();
    water = null;
  }
  function syncWater(g, t) {
    const wt = g.water, wspec = F.L3?.water;
    if (!wt || wspec === false || wspec?.hide) { if (water) water.mesh.visible = false; return; }
    if (!water || water.grid !== wt || water.cols !== wt.cols || water.rows !== wt.rows) {
      dropWater();
      const data = new Uint8Array(wt.cols * wt.rows * 4);
      const tex = new THREE.DataTexture(data, wt.cols, wt.rows, THREE.RGBAFormat);
      tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = wt.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
      const geo2 = new THREE.PlaneGeometry(1, 1); geo2.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo2, waterMaterial());
      mesh.frustumCulled = false; mesh.renderOrder = 0; mesh.receiveShadow = false; mesh.name = 'water';
      root.add(mesh);
      water = { mesh, tex, data, grid: wt, cols: wt.cols, rows: wt.rows, sum: -1, tick: 0, spec: null };
    }
    // the cells changed (rubble shoved in)? a cheap sum, looked at a few times a second
    if (water.tick-- <= 0 || water.spec !== wspec) {
      water.tick = 5; water.spec = wspec;
      let sum = 0; const a = wt.a;
      for (let i = 0; i < a.length; i++) sum = (sum + a[i] * (i % 251 + 1)) | 0;
      if (sum !== water.sum) {
        water.sum = sum;
        const d = water.data, cell = wspec?.cell;
        for (let j = 0; j < wt.rows; j++) for (let i = 0; i < wt.cols; i++) {
          let v = a[j * wt.cols + i];
          // (a level module may say what a cell is: 0 land / hidden (a drawbridge it draws itself), 1 water, 2 rubble)
          if (cell) { const r = cell(g, i, j, v); if (r != null) v = r; }
          const o = (j * wt.cols + i) * 4;
          d[o] = v === 1 ? 255 : 0; d[o + 1] = v === 2 ? 255 : 0; d[o + 2] = 0; d[o + 3] = 255;
        }
        water.tex.needsUpdate = true;
      }
    }
    const m = water.mesh, s = F.seen;
    m.visible = true;
    waterU.uWater.value = water.tex;
    waterU.uWGrid.value.set(wt.cols * wt.cs, wt.rows * wt.cs, wt.wrap ? 1 : 0, wt.cs);
    if (wspec?.shallow) waterU.uWShallow.value.set(wspec.shallow); else waterU.uWShallow.value.set('#5a9db4');
    if (wspec?.deep) waterU.uWDeep.value.set(wspec.deep); else waterU.uWDeep.value.set('#2f6a86');
    if (wspec?.foam) waterU.uWFoam.value.set(wspec.foam); else waterU.uWFoam.value.set('#e4f4f2');
    // the sheet lies wherever the camera can see (the shader cuts it to the cells)
    const x0 = -700, x1 = g.map.w + 700, y0 = -600, y1 = g.map.h + 200;
    m.position.set((x0 + x1) / 2, wspec?.h ?? 0.11, (y0 + y1) / 2);
    m.scale.set(Math.max(1, x1 - x0), 1, Math.max(1, y1 - y0));
    // splashes: a ring spreading on the water wherever spray has just gone up
    const L = F.layers;
    if (L) for (const p of g.parts || []) {
      if (p.kind !== 'splash' || p.t > 0.3 || !(p.life > 0)) continue;
      const k = p.t / 0.3, sd = Math.round(p.x * 3 + p.y * 5) & 63;
      if (sd % 3 === 0) L.DEC.add(p.x - (p.vx || 0) * p.t, p.y - (p.vy || 0) * p.t, 3 + k * 6, L.decals.D_RING, sd, 0.7 * (1 - k), 2 + k * 5, 1.1, 0.15, 0, L.C('#f2fbfa'), L.C('#bfe3ea'));
    }
  }

  // ---------------------------------------------------------------------------------------------- smoke

  const SMOKE = ['#3a3733', '#57534d', '#7d776e', '#a39d92', '#c9c4b6'];
  function syncSmoke(g, t) {
    const L = F.layers, clouds = g.smoke?.clouds;
    if (!L || !clouds?.length || F.L3?.smoke === false) return;
    let n = 0;
    for (const c of clouds) {
      if (!seenBox(c.x, c.y, c.r + 40)) continue;
      const d = Math.min(1, c.m / (c.r * c.r)), a = Math.min(0.9, 0.28 + 0.64 * Math.pow(d, 1.3)) * 0.8;
      if (a < 0.03) continue;
      n++;
      // (2D shades a cloud by its v, dark and thick when young; here by density and age, lighter as it thins)
      const shade = clamp(Math.round(1 + (1 - d) * 2 + Math.min(1, (c.age || 0) / 8) + (c.v || 0) * 0.5 - 0.5), 0, 4), sd = Math.round((c.r * 13.7 + (c.m || 0)) * 7) & 255;
      const rise = 5 + Math.min(c.age || 0, 6) * 2.2 + c.r * 0.35;
      const k = hi ? 4 : 3;
      for (let j = 0; j < k; j++) {
        const ang = H1(sd, j) * TAU + t * 0.12 * (j % 2 ? 1 : -1), rr = c.r * 0.38 * (j ? 1 : 0);
        L.NORM.add(c.x + Math.cos(ang) * rr, rise + j * c.r * 0.22, c.y + Math.sin(ang) * rr * 0.6, L.C(SMOKE[clamp(shade + (j === 2 ? 1 : 0), 0, 4)]), a * (j ? 0.75 : 1), c.r * (j ? 1.5 : 2.1), L.cells.PUFF, sd + j * 1.7 + t * 0.07);
      }
    }
    if (n) count('smoke');
  }

  // ---------------------------------------------------------------------------------------------- the frame

  function begin() {
    for (const B of batches.values()) B.n = 0;
    nSplat = 0;
  }
  function end() {
    for (const B of batches.values()) B.end();
    splats.count = nSplat; splats.visible = nSplat > 0;
    if (nSplat) { splats.instanceMatrix.needsUpdate = true; splats.instanceColor.needsUpdate = true; splatA.needsUpdate = true; }
  }
  const part = (name, fn) => { try { fn(); } catch (e) { if (!part.warned[name]) { part.warned[name] = true; console.warn('[world3d] ' + name + ' failed', e); } } };
  part.warned = {};
  let freshFrames = 2;

  const W3 = {
    handles: new Set(['ashes']),
    api,
    sync(g, dt, t) {
      const now = performance.now(), lctx = ctx.levelCtx?.() || null;
      F = { g, dt, t, L3: ctx.level?.() || null, lctx, layers: ctx.fx?.() || null, seen: lctx?.seen || null, cam: null, wdt: Math.min(0.1, (now - lastNow) / 1000), fresh: freshFrames > 0 };
      lastNow = now;
      if (local) window.__w3d = W3;
      if (freshFrames > 0) freshFrames--;
      // the middle of what the camera sees on the ground (the flame budget is spent nearest it)
      if (F.seen) F.cam = { x: (F.seen.x0 + F.seen.x1) / 2, z: g.cam ? g.cam.y + 90 : (F.seen.y0 + F.seen.y1) / 2 };
      begin();
      part('water', () => syncWater(g, t));
      part('ashes', () => syncAshes(g, t));
      part('craters', () => syncCraters(g, t));
      part('props', () => syncProps(g, dt, t));
      // (a level module's own instances: put() only counts between begin() and end(), so under()/over() are too early/late)
      if (F.L3?.worldSync) part('level', () => F.L3.worldSync(g, api, dt, t));
      part('critters', () => syncCritters(g, dt, t));
      part('corpses', () => syncCritterCorpses(g, t));
      part('adds', () => syncAdds(g, dt, t));
      part('units', () => syncUnits(g, dt, t));
      part('shots', () => syncShots(g, t));
      part('smoke', () => syncSmoke(g, t));
      end();
    },
    reset() {
      dying.length = 0; lastAdds = new Set(); lastMap = null; freshFrames = 2;
      begin(); end();
      ices.count = 0;
      if (water) water.mesh.visible = false;
    },
    dispose() {
      for (const B of batches.values()) B.dispose();
      batches.clear();
      dropWater();
      effects.remove(root);
      splats.dispose(); splatGeo.dispose(); ices.dispose();
    },
    debug() {
      const o = {};
      let calls = 0, tris = 0;
      for (const [k, B] of batches) if (B.n) { o[k] = B.n; calls += B.mesh.castShadow ? 2 : 1; tris += B.n * (B.bk ? B.bk.tris : 12) * (B.mesh.castShadow ? 2 : 1); }
      // (calls and tris: what the batches cost this frame, the shadow pass counted too)
      return { batches: o, splats: nSplat, calls, tris, ...dbg };
    },
  };
  api.debug = W3.debug;
  // (tests on localhost: window.__w3d is the world of the game drawn last)
  let local = false;
  try { local = /^(localhost|127.|[::1])/.test(location.hostname); } catch { /* no window */ }
  return W3;
}
