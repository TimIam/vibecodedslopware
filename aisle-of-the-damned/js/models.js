// Every model the game shows goes through here. Models load by name from assets/blockout/<name>.glb;
// a finished model replaces a blockout by dropping a GLB of the same name in that folder (or by adding the
// name to OVERRIDES). A missing or broken file falls back to a coloured box, so the game always runs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skelClone } from 'three/addons/utils/SkeletonUtils.js';
import { isChar, attachChar } from './chars.js';   // heroes, staff, customers: skinned, posed at run time
import { dressScene } from './surfaces.js';        // srf_* / srfw_* materials: the shared material library
import { dress as dressLabels } from './shop-labels.js';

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

function load(name) {
  if (cache.has(name)) return cache.get(name);
  const o = OVERRIDES[name];
  const url = o?.url || BASE + name + '.glb';
  const p = new Promise(res => {
    loader.load(url, g => {
      if (o?.show) g.scene.traverse(m => { if (m.isMesh) m.visible = o.show(m.name) && (!m.parent || m.parent.isScene || o.show(m.parent.name)); });
      g.scene.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } if (m.geometry) keep(m.geometry); });   // every instance shares this geometry
      dressLabels(g.scene);                            // printed labels on goods and signs (shop-labels.js)
      if (!isChar(name)) dressScene(g.scene);          // characters put the surface inside their own shader (chars.js, applySurface)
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
const ONCE = new Set(['attack', 'hit', 'death']);   // clips that play through once and hold their last frame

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
  g.userData.update = dt => mixer?.update(dt);
  const file = heroFile(name, opts.race);
  load(file).then(({ scene, animations, ok }) => {
    if (!ok) { holder.add(fallbackBox(name, opts.color)); g.userData.fallback = true; opts.onLoad?.(null); return; }
    const o = OVERRIDES[name];
    const inst = animations.length || o || isChar(name) ? skelClone(scene) : scene.clone(true);
    if (o) { inst.scale.setScalar(o.scale || 1); inst.rotation.y = o.rotY || 0; }
    if (opts.tint && !name.startsWith('hero_')) inst.traverse(m => {   // a hero's race tint colours its skin only (chars.js)
      if (!m.isMesh) return;
      if (m.geometry.attributes.color) { if (m.material.emissive?.getHex()) m.material = tintGlow(m.material, opts.tint); else m.geometry = tintGeo(m.geometry, opts.tint); }
      else { m.material = m.material.clone(); m.material.color?.lerp(new THREE.Color(opts.tint), 0.45); }
    });
    holder.add(inst);
    if (isChar(name)) attachChar(g, inst, name, file === name ? opts : { ...opts, raced: true });   // raced: its skin is painted in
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
