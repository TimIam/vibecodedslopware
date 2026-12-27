// Every model the game shows goes through here. Models load by name from assets/blockout/<name>.glb;
// a finished model replaces a blockout by dropping a GLB of the same name in that folder (or by adding the
// name to OVERRIDES). A missing or broken file falls back to a coloured box, so the game always runs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelClone } from 'three/addons/utils/SkeletonUtils.js';
import { isChar, attachChar } from './chars.js';   // heroes, staff, customers: skinned, posed at run time
import { dressScene } from './surfaces.js';        // srf_* / srfw_* materials: the shared material library
import { dressFire } from './fire-mat.js';          // 'fire' materials: flames and hot iron that burn by their paint
import { dressGlow } from './mon-glow.js';        // 'glowv' lights and skins lit from inside (the Fungal Deeps' mushroom people)
import { dressSkins } from './boss-skins.js';         // crumpled foil, glowing brine: two bosses' own materials
import { dressEmber } from './ember-mat.js';        // 'lava' and 'jet': setting slag, gas flames
import { dressSoul } from './soul-light.js';          // the see-through ghosts and flames of the Bone Pantry
import { dress as dressLabels } from './shop-labels.js';
import { dressIce } from './mon-ice.js';           // clear ice, and light that runs through it (the Freezer Aisle's monsters)
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { watch, pace, shadowOnly } from './cull.js';       // out of the picture, out of the frame's work
import { detail, lighter } from './lod-models.js';           // simpler shapes for what is far away
import * as Warm from './warm.js';                          // shaders ready before they are drawn

const BASE = new URL('../assets/blockout/', import.meta.url).href;
// name -> { url, scale, rotY, show(meshName) } for models that live elsewhere.
// Default look (docs/boss-rig.md 1.1): option 0 of every slot, four legs; core and unknown nodes stay visible.
const BOSS_RX = /^(head|horns|neck|back|tail|limbs|legs)_(\d+)_[a-z0-9]+(?:__legs(\d+))?$/;
function bossShow(name) {
  const m = BOSS_RX.exec(name) || BOSS_RX.exec(name.replace(/_\d+$/, ''));
  if (!m) return true;
  return +m[2] === 0 && (m[3] === undefined || +m[3] === 0);
}
export const OVERRIDES = {
  // Grubb is the forest beast from The Endgame is Me (1 unit = 1 px, faces +X): scale to ~4 m, turn to face +Z like ours.
  reuse_endgame_boss: { url: new URL('../../the-endgame-is-3d/assets/boss.glb', import.meta.url).href, scale: 0.2, rotY: -Math.PI / 2, show: bossShow },
};
const FALLBACK = {
  hero: ['#c0c8d8', [0.8, 1.8, 0.6]], mon: ['#7a6a5a', [1, 1, 1]], boss: ['#6b4a2a', [3, 2.5, 4]], fix: ['#b88b4a', [2, 1.6, 0.8]],
  good: ['#e0d060', [0.35, 0.35, 0.35]], dun: ['#4a4450', [4, 0.2, 4]], town: ['#a08060', [6, 5, 6]], staff: ['#4080c0', [0.7, 1.7, 0.5]],
  customer: ['#b08050', [0.7, 1.7, 0.5]], loot: ['#a8773d', [0.8, 0.6, 0.6]], reuse: ['#6b4a2a', [3, 2.5, 4]],
};
const loader = new GLTFLoader();
const cache = new Map();   // name -> Promise<{ scene, animations, ok }>
export const status = { loaded: [], missing: [] };

// Bone numbers come as bytes, which the shader reads as floats: on Windows (ANGLE on Direct3D) every program then has its
// vertex shader built a second time at its first draw, 40 ms each. As floats they fit as they are.
function floatBones(geo) {
  const a = geo.attributes.skinIndex; if (!a || a.array instanceof Float32Array) return;
  const f = new Float32Array(a.count * 4);
  for (let i = 0; i < a.count; i++) { f[i * 4] = a.getX(i); f[i * 4 + 1] = a.getY(i); f[i * 4 + 2] = a.getZ(i); f[i * 4 + 3] = a.getW(i); }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(f, 4));
}

function load(name) {
  if (cache.has(name)) return cache.get(name);
  const o = OVERRIDES[name];
  const url = o?.url || BASE + name + '.glb';
  const p = new Promise(res => {
    loader.load(url, g => {
      if (o?.show) g.scene.traverse(m => { if (m.isMesh) m.visible = o.show(m.name) && (!m.parent || m.parent.isScene || o.show(m.parent.name)); });
      g.scene.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } if (m.geometry) { keep(m.geometry); floatBones(m.geometry); } });   // every instance shares this geometry
      dressLabels(g.scene);                            // printed labels on goods and signs (shop-labels.js)
      dressFire(g.scene); dressGlow(g.scene); dressSkins(g.scene); dressEmber(g.scene); dressSoul(g.scene);
      if (!isChar(name)) dressIce(dressScene(g.scene));          // characters put the surface inside their own shader (chars.js, applySurface)
      status.loaded.push(name);
      res({ scene: g.scene, animations: g.animations || [], ok: true });
    }, undefined, () => { status.missing.push(name); res({ scene: null, animations: [], ok: false }); });
  });
  cache.set(name, p);
  return p;
}
export function preload(names) { return Promise.all([...new Set(names)].map(load)); }

// ---------------------------------------------------------------- freeing what leaves the scene
// Geometry that outlives a scene (the loaded models every instance shares, the tint cache, module-level pieces
// in other files) is marked with keep(); geometry.clone() copies userData, so a recoloured copy stays marked.
export const keep = geo => { if (geo) geo.userData.shared = true; return geo; };
// Call this on an object that is leaving the scene for good (a dead monster, a customer who walked out, the whole
// zone). It frees what the subtree made for itself and nothing that is shared:
//   - every skeleton's bone texture. SkeletonUtils.clone gives each instance its own skeleton, three makes a float
//     texture for each one on first draw, and only skeleton.dispose() frees it (it used to leak one per monster,
//     hero, customer and townsperson ever shown: about 270 textures per lap of the world);
//   - a light's shadow map (the shop's own key light has a 2048 px one);
//   - geometry not marked keep(): contact-shadow blobs, fallback boxes, rings, room shells.
// Materials are left alone: clones share their program, so they hold nothing on the GPU of their own.
export function release(root) {
  if (!root) return;
  root.traverse(o => {
    if (o.isSkinnedMesh) o.skeleton?.dispose();
    if (o.isLight) o.dispose?.();
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
  });
}

function fallbackBox(name, color) {
  const [c, s] = FALLBACK[name.split('_')[0]] || ['#888', [1, 1, 1]];
  const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshStandardMaterial({ color: color || c, roughness: 0.8 }));
  m.position.y = s[1] / 2; m.castShadow = true;
  return m;
}

// Monster models carry painted vertex colours, so a tint recolours those instead of the material: each vertex
// goes most of the way to the tint at its own brightness (shading and dark paint survive), and near-white paint (eyes,
// teeth, bone) is left alone. Glowing parts shift their glow toward the tint. One recoloured geometry and
// material per model and tint, shared by every instance. Models built by tools/art/monlib.py carry a per-vertex
// tint mask (the _TINT attribute, three names it _tint): 1 = recolour (fur, hide, cloth), 0 = keep as painted
// (skin, eyes, metal, props), so a faction variant changes its uniform and not its face or its loot.
const tinted = new Map();
function tintGeo(geo, tint) {
  const key = geo.uuid + tint;
  let g = tinted.get(key);
  if (!g) {
    g = geo.clone();
    const c = g.attributes.color, t = new THREE.Color(tint), mk = g.attributes._tint;
    for (let i = 0; i < c.count; i++) {
      const r = c.getX(i), gr = c.getY(i), b = c.getZ(i);
      const k = Math.min(1.6, Math.max(0.25, (0.2126 * r + 0.7152 * gr + 0.0722 * b) / 0.3));
      const w = Math.min(1, Math.max(0, (Math.min(r, gr, b) - 0.5) / 0.3)), s = 0.74 * (1 - w * w * (3 - 2 * w)) * (mk ? mk.getX(i) : 1);
      c.setXYZ(i, Math.min(1, r + (t.r * k - r) * s), Math.min(1, gr + (t.g * k - gr) * s), Math.min(1, b + (t.b * k - b) * s));   // 16-bit paint wraps round past 1
    }
    tinted.set(key, g);
  }
  return g;
}
function tintGlow(mat, tint) {
  const key = mat.uuid + tint;
  let m = tinted.get(key);
  if (!m) { m = mat.clone(); m.emissive.lerp(new THREE.Color(tint), 0.4); tinted.set(key, m); }
  return m;
}
// ---------------------------------------------------------------- lighter to draw, the same to look at
// A glTF mesh with six materials is six skinned meshes, and SkeletonUtils.clone gives each its own skeleton: the same
// bones worked out and sent to the GPU six times a frame. One is enough.
function oneSkeleton(inst) {
  const have = [];
  inst.traverse(m => {
    if (!m.isSkinnedMesh || !m.skeleton) return;
    const s = m.skeleton, twin = have.find(t => t.bones.length === s.bones.length && t.bones.every((b, i) => b === s.bones[i]) && (t.boneInverses === s.boneInverses || t.boneInverses.every((x, i) => x.equals(s.boneInverses[i]))));
    if (twin) m.skeleton = twin; else have.push(s);
  });
}
// The shadow of a model is one shape however many materials it has: the meshes that are always there (same parent, same
// skeleton, nothing see-through by its texture) are merged, position only, into one that only the shadow pass draws.
// Parts that come and go (a hero's p_* parts) keep casting their own.
const shapes = new Map();      // model file -> [{ of: [mesh numbers], geo, side }]
const castMats = new Map();
const castMat = side => castMats.get(side) || castMats.set(side, new THREE.MeshBasicMaterial({ side, shadowSide: side })).get(side);
const FACE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };      // which faces three draws into a shadow map unless told
function oneShadow(file, inst) {
  const ms = []; inst.traverse(m => { if (m.isMesh) ms.push(m); });
  let plan = shapes.get(file);
  if (!plan) {
    const bins = new Map(), par = new Map(), id = o => par.get(o) ?? par.set(o, par.size).get(o);
    ms.forEach((m, i) => {
      const t = m.material, g = m.geometry;
      if (!m.castShadow || !m.visible || !t || Array.isArray(t) || !t.visible || t.alphaTest > 0 || t.alphaToCoverage || t.displacementMap || m.customDepthMaterial || /^p_/.test(m.name) || /^p_/.test(m.parent.name) || g.groups.length || Object.keys(g.morphAttributes).length) return;
      const side = t.shadowSide ?? FACE[t.side], k = [id(m.parent), m.isSkinnedMesh ? id(m.skeleton) : '-', side, m.position.toArray(), m.quaternion.toArray(), m.scale.toArray(), m.bindMatrix?.elements.join()].join('|');
      (bins.get(k) || bins.set(k, { of: [], side, skin: !!m.isSkinnedMesh }).get(k)).of.push(i);
    });
    plan = [];
    for (const b of bins.values()) if (b.of.length > 1) {
      const geo = mergeGeometries(b.of.map(i => {
        const g = ms[i].geometry, o = new THREE.BufferGeometry(), n = g.attributes.position.count;
        for (const a of b.skin ? ['position', 'skinIndex', 'skinWeight'] : ['position']) o.setAttribute(a, g.attributes[a]);
        o.setIndex(g.index || Array.from({ length: n }, (_, k) => k)); return o;
      }));
      if (geo) { plan.push({ of: b.of, side: b.side, geo: keep(geo) }); lighter(geo); }
    }
    shapes.set(file, plan);
  }
  for (const { of, side, geo } of plan) {
    const a = ms[of[0]], m = a.isSkinnedMesh ? new THREE.SkinnedMesh(geo, castMat(side)) : new THREE.Mesh(geo, castMat(side));
    m.position.copy(a.position); m.quaternion.copy(a.quaternion); m.scale.copy(a.scale);
    if (a.isSkinnedMesh) { m.bindMode = a.bindMode; m.bind(a.skeleton, a.bindMatrix); m.boundingBox = new THREE.Box3(); m.boundingSphere = new THREE.Sphere(); }
    for (const i of of) ms[i].castShadow = false;
    a.parent.add(shadowOnly(m));
  }
}
// How much room a model takes, for js/cull.js: a sphere in the group's own space. What bends, swings or leaps gets half
// as much again and a step beyond that.
const STILL = /^(town|bld|node|good)_/;
function giveRoom(g, holder, inst, name, lively) {
  const box = new THREE.Box3(), b = new THREE.Box3(), inv = new THREE.Matrix4();
  g.updateWorldMatrix(true, true); inv.copy(g.matrixWorld).invert();
  inst.traverse(m => {
    if (!m.isMesh || m.name === 'shadow') return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    b.copy(m.geometry.boundingBox).applyMatrix4(m.isSkinnedMesh ? holder.matrixWorld : m.matrixWorld).applyMatrix4(inv); box.union(b);
    // the renderer sorts skinned meshes by a sphere it would find by bending every vertex on the first frame: the shape at rest will do
    if (m.isSkinnedMesh) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); m.boundingSphere = m.geometry.boundingSphere.clone(); m.frustumCulled = false; }
  });
  if (box.isEmpty()) return;
  const r = box.min.distanceTo(box.max) / 2;
  watch(g, holder, box.getCenter(new THREE.Vector3()), OVERRIDES[name] ? Infinity : lively ? r * 1.5 + 1.5 : r + 0.8, !lively && STILL.test(name));
}
const ONCE = new Set(['attack', 'hit', 'death', 'drop']);   // clips that play through once and hold their last frame

// Make an instance. Returns a Group right away; the model fills in when loaded.
// opts: { color, scale, tint, race }. group.userData.play(clipName) plays a clip on animated models.
// A hero of another race is its own model, hero_<class>__<race>.glb (tools/art/characters.py builds all five).
// So are the staff and the customers (staff_guard__tuskling.glb ...); the thing in the trench coat has no race.
const RACE_MODELS = new Set(['mosskin', 'brassborn', 'tuskling', 'glimmerfae']);
export const heroFile = (name, race) => isChar(name) && name !== 'customer_disguised' && RACE_MODELS.has(race) ? `${name}__${race}` : name;
export function spawn(name, opts = {}) {
  const g = new THREE.Group();
  g.name = name;
  g.userData.model = name;
  const holder = new THREE.Group();
  g.add(holder);
  if (opts.scale) holder.scale.setScalar(opts.scale);
  let mixer = null, actions = {}, current = null, wanted = null;
  g.userData.play = (clip, restart) => {
    wanted = clip;
    if (!mixer || (current === clip && !restart)) return;
    const a = actions[clip] || actions[Object.keys(actions).find(k => k.toLowerCase().includes(clip))];
    if (!a) return;
    if (current && actions[current] && actions[current] !== a) actions[current].fadeOut(0.2);
    a.reset().fadeIn(current === clip ? 0 : 0.2).play();
    current = clip;
  };
  let owed = 0;      // out of the picture it moves ten times a second instead of every frame, and far off not many more (cull.js pace)
  g.userData.update = dt => { if (!mixer) return; owed += dt; if (owed < pace(g)) return; mixer.update(owed); owed = 0; };
  const file = heroFile(name, opts.race);
  Warm.loads(1);
  load(file).then(({ scene, animations, ok }) => {
    Warm.loads(-1);
    if (!ok) { holder.add(fallbackBox(name, opts.color)); g.userData.fallback = true; opts.onLoad?.(null); return; }
    const o = OVERRIDES[name];
    const inst = animations.length || o || isChar(name) ? skelClone(scene) : scene.clone(true);
    if (o) { inst.scale.setScalar(o.scale || 1); inst.rotation.y = o.rotY || 0; }
    if (opts.tint && !name.startsWith('hero_')) inst.traverse(m => {   // a hero's race tint colours its skin only (chars.js)
      if (!m.isMesh) return;
      if (m.geometry.attributes.color) { if (m.material.emissive?.getHex()) m.material = tintGlow(m.material, opts.tint); else m.geometry = tintGeo(m.geometry, opts.tint); }
      else { m.material = m.material.clone(); m.material.color?.lerp(new THREE.Color(opts.tint), 0.45); }
    });
    oneSkeleton(inst);
    if (!o && name !== 'fix_cart') oneShadow(file, inst);      // (the Cart Golem's body is cut about by js/cart-rig.js)
    holder.add(inst);
    giveRoom(g, holder, inst, name, animations.length > 0 || isChar(name));
    if (!o && /^(mon|bld|town|node)_/.test(name)) detail(g, inst, file, opts.tint && (geo => tintGeo(geo, opts.tint)));
    if (isChar(name)) attachChar(g, inst, name, file === name ? opts : { ...opts, raced: true });   // raced: its skin is painted in
    Warm.add(inst);
    opts.onLoad?.(inst);
    if (animations.length) {
      mixer = new THREE.AnimationMixer(inst);
      for (const clip of animations) { const a = actions[clip.name] = mixer.clipAction(clip); if (ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
      g.userData.clips = actions;
      if (wanted) { const w = wanted; wanted = null; g.userData.play(w); }
    }
  });
  return g;
}
