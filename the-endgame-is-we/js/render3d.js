// The Endgame is We: the 3D game's renderer with a handful of edits for two bosses (tools/fork.mjs has them). Generated.
// The Endgame is 3D: a three.js scene that mirrors a game state g every frame (the 3D twin of render.js).
//
// 1 world px = 1 three unit. World x → X, world y → Z (south = +Z), height → +Y. The boss faces g.boss.face =
// atan2(dy, dx) in world space, so a model facing +X needs rotation.y = -face.
//
// This file is the renderer's shell: the WebGL renderer, the lights and sky, the camera on g.cam, the level scenery
// (built once per map by a level module, js/levels3d/<id>.js, and flushed into chunked instanced batches), the
// heroes, riders, corpses and loot, and the per-game state that lets several games be drawn through one context. The
// boss is boss3d.js, the props, critters and adds are world3d.js, the effects are fx3d.js. docs/engine-core.md is the
// manual.
//
// Every kind of thing is drawn from the model registry (assets3d.js `models`) when a GLB has filled its slot, and from
// a placeholder made of primitives when not. Each animated entity type has an animation hook in `hooks` that picks a
// clip from the entity's state; asset agents can replace a hook (import { hooks } and assign) if their clips need it.

import * as THREE from 'three';
import { sugarSky } from '/the-endgame-is-3d/js/sugar3d.js';
import { ashSky } from '/the-endgame-is-3d/js/ash3d.js';
import { style as artStyle, realm, moonrise, ashen, sugar } from '/the-endgame-is-3d/js/style3d.js';
import { moonlight, daylight } from '/the-endgame-is-3d/js/woodcut.js';
import { PAL, hash } from '/the-endgame-is-me/js/art.js';
import { W, H, CLASS, zoneFace, beamEnd, destRock, pathNearest } from '/the-endgame-is-me/js/world.js';
import { models, toon, patchWorld, addOutline, instantiate, instanceModel, SHARED, cloneMat, HERO_CLASSES, registry, loadFiles, filesReady, isPlainWorldMat } from '/the-endgame-is-3d/js/assets3d.js';
import { REAL, SURF } from '/the-endgame-is-3d/js/look3d.js';
import { createReal } from '/the-endgame-is-3d/js/real3d.js';
import { setShellDetail } from '/the-endgame-is-3d/js/fur3d.js';
import { createFx } from '/the-endgame-is-3d/js/fx3d.js';
import { view3d } from '/the-endgame-is-3d/js/hud.js';
import { createBoss3D, bossHook, BOSS_HIT, bossPortrait } from '/the-endgame-is-3d/js/boss3d.js';
import { createWorld3D } from '/the-endgame-is-we/js/world3d.js';
import { LEVELS3D, LEVEL_IDS, level3dFor, levelsReady } from '/the-endgame-is-3d/js/levels3d/index.js';
import { TIERS, TIER_MAX, parseQuality, createGovernor } from '/the-endgame-is-3d/js/quality3d.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const col = c => new THREE.Color(c);
const mod = (v, n) => ((v % n) + n) % n;

// ------------------------------------------------------------------------------------------------ animation hooks

// Each hook takes the entity, g and the entity's view state st (pace: its speed in world px a second, measured from
// the game's own clock; cycle: a count of its attacks) and says which clip should play:
//   { clip, loop, speed, alt: [fallbacks], key (a new key restarts a one-shot), at (seconds into the clip to start it),
//     sync (hold the clip at exactly this time: the boss's abilities follow b.act.t), soft (idle/walk/run: don't cut a
//     one-shot that is still playing, so an attack gets its follow-through), fade }
// The clips were made to the game's numbers (README-boss.md, README-heroes.md, README-riders.md): the hit frames below
// are where each strike lands, so a strike in 3D lands on the frame the 2D game does its damage.
export const HIT = {
  boss: BOSS_HIT,        // (boss3d.js: per ability)
  melee: 0.375,          // heroes' attack_melee: the blow lands at frame 9 of 24 fps
  ranged: 0.44,          // attack_ranged: the bolt or arrow leaves at about frame 10–11
  pet: { pet: 0.3, voidwalker: 0.33, imp: 0.43 },
  stab: 0.42,            // the horse guy's attack: the sword goes into the weak spot
};
// the pace each walk cycle was made for (world px a second at timeScale 1); faster units play their clips faster, up
// to a limit past which legs blur (the game moves people far faster than their legs would carry them)
// (the real look's heroes have knees and a longer stride: their walk covers about 6 px a cycle)
const PACE = { hero: REAL ? 6 : 3.4, run: 5, rider: 6, horse: 15, pet: 6, imp: 4, voidwalker: 6 };
const paced = (pace, nat, lo = 0.8, hi = 2.5) => clamp((pace || nat) / nat, lo, hi);

// (two bosses: whichever of them this one is after)
const foeOf = (g, u) => g.kits ? g.kits[u.tb ?? g.who].boss : g.boss;
import { dress } from '/the-endgame-is-we/js/models.js';
let dressed = -1;
export const hooks = {
  boss: bossHook,        // (boss3d.js; add and critter hooks may be put here by world3d.js)
  hero(u, g, st = {}) {
    if (u.dead) return { clip: 'death', loop: false };
    if (u.wallEntry) return { clip: 'walk', loop: true, alt: ['run'], speed: 1.55 };
    if (u.stun > 0 || u.root > 0 || u.zapT > (g?.t ?? 0)) return { clip: 'stunned', loop: true, alt: ['idle'] };
    if (u.burn || u.fear > 0 || u.state === 'flee') return { clip: 'run', loop: true, alt: ['walk'], speed: paced(st.pace, PACE.run, 1, 2.2) };
    if (u.dance) return { clip: 'heal', loop: true, alt: ['idle'], speed: 1.6 };   // the boss is down: they cheer
    const b = foeOf(g, u), c = CLASS[u.cls] || {}, dist = Math.hypot(u.x - b.x, u.y - b.y);
    if ((u.role === 'tank' || u.role === 'melee') && dist < b.r + 7 && u.atk > 0 && u.atk <= HIT.melee)
      return { clip: 'attack_melee', loop: false, key: 'm' + st.cycle, at: HIT.melee - u.atk, fade: 0.08 };
    if (u.role === 'ranged') {
      const left = (c.rate || 1) - u.cast;
      if (u.cast > 0 && left <= HIT.ranged) return { clip: 'attack_ranged', loop: false, key: 'r' + st.cycle, at: HIT.ranged - left, fade: 0.1 };
      if (u.cast > 0.3) return u.cls === 'hunter' ? { clip: 'idle', loop: true, soft: true } : { clip: 'cast', loop: true, alt: ['attack_ranged'], soft: true };
    }
    if (u.role === 'healer') {
      if (u.glow > 0) return { clip: 'heal', loop: true, alt: ['cast'] };
      if (u.cast > 0.3 && u.cast < (c.rate || 1) - 0.01) return { clip: 'cast', loop: true, alt: ['heal'], soft: true };
    }
    if (u.moving) return { clip: 'walk', loop: true, alt: ['run'], speed: paced(st.pace, PACE.hero, 1, 2.4), soft: true };
    return { clip: 'idle', loop: true, soft: true, fade: 0.25 };
  },
  pet(u, g, st = {}) {
    if (u.dead) return { clip: 'death', loop: false };
    const b = foeOf(g, u), c = CLASS[u.cls] || {}, hit = HIT.pet[u.cls] ?? 0.3;
    if (u.role === 'ranged') {
      const left = (c.rate || 1) - u.cast;
      if (u.cast > 0 && left <= hit) return { clip: 'attack', loop: false, key: 'r' + st.cycle, at: hit - left, fade: 0.08 };
    } else if (Math.hypot(u.x - b.x, u.y - b.y) < b.r + 7 && u.atk > 0 && u.atk <= hit && !u.fear && !(u.stun > 0))
      return { clip: 'attack', loop: false, key: 'm' + st.cycle, at: hit - u.atk, fade: 0.08 };
    if (u.moving || u.fear > 0) return { clip: 'walk', loop: true, speed: paced(st.pace, PACE[u.cls] || PACE.pet, 1, u.cls === 'voidwalker' ? 2 : 2.6), soft: true };
    return { clip: 'idle', loop: true, soft: true, fade: 0.25 };
  },
  rider(u, g, st = {}) {
    if (u.dead) return { clip: 'death', loop: false };
    if (u.state === 'climb') {
      // at the weak spot he waits for his next stab (u.atk) and drives the sword in on it
      const atSigil = Math.hypot(-4 - (u.lx ?? 0), u.ly ?? 0) <= 1.3;
      if (atSigil && u.atk > 0 && u.atk <= HIT.stab) return { clip: 'attack', loop: false, key: 's' + st.cycle, at: HIT.stab - u.atk, fade: 0.06 };
      return { clip: 'climb', loop: true, speed: atSigil ? 0.45 : 1.3, soft: true, fade: 0.1 };
    }
    if (u.state === 'flung' || u.state === 'stun') return { clip: 'fall', loop: false, key: 'f' + st.flings, fade: 0.05 };
    if (u.mounted) return { clip: 'ride', loop: true, speed: st.horseSpeed || 2.2 };
    if (u.moving) return { clip: 'walk', loop: true, speed: paced(st.pace, PACE.rider, 1, 2.5), alt: ['ride'], soft: true };
    return { clip: 'idle', loop: true, soft: true };
  },
  horse(h, g, st = {}) {
    if (h.dead) return { clip: 'death', loop: false };
    return h.moving ? { clip: 'gallop', loop: true, speed: st.speed || 2.2 } : { clip: 'idle', loop: true, fade: 0.3 };
  },
};

// ------------------------------------------------------------------------------------------------ placeholders

const G = {};   // shared geometries
function geo(key, make) { return G[key] ||= make(); }
const sphere = () => geo('sphere', () => new THREE.SphereGeometry(1, 20, 14));
const sphereLo = () => geo('sphereLo', () => new THREE.SphereGeometry(1, 10, 7));
const cyl = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 12));
const cone = () => geo('cone', () => new THREE.ConeGeometry(1, 1, 12));
const box = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const capsule = () => geo('capsule', () => new THREE.CapsuleGeometry(1, 1, 6, 12));

// a placeholder part: geometry, material, position, scale, rotation
function part(parent, g, mat, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
  const m = new THREE.Mesh(g, mat);
  m.position.set(...p); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); m.rotation.set(...r);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const grp = (parent, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new THREE.Group(); o.position.set(...p); o.rotation.set(...r); parent?.add(o); return o; };

// per-instance toon materials, so each one can flash and fade by itself
function matKit() {
  const mats = [];
  const M = (c, o = {}) => { const m = toon({ color: col(c), ...o }); m.userData.base = { color: m.color.clone(), emissive: m.emissive.clone(), opacity: 1 }; mats.push(m); return m; };
  return { mats, M };
}
// (the same helpers, handed to boss3d.js, world3d.js and the level modules as ctx.kit)
const KIT = { part, grp, geo, sphere, sphereLo, cyl, cone, box, capsule, matKit, col };

const HERO_SKIN = '#e8b48a', HAIR = '#3a2418', BOOT = '#3a2a20';
function heroPlaceholder(cls) {
  const c = CLASS[cls] || CLASS.warrior, main = PAL[c.col] || '#ffffff';
  const { mats, M } = matKit();
  const cloth = M(main), skin = M(HERO_SKIN), hair = M(HAIR), boot = M(BOOT), ink = M('#1c1410');
  const steel = M(PAL.steelHi), wood = M('#8a5a32'), gold = M(PAL.gold);
  const root = new THREE.Group(), body = grp(root);
  const legs = [];
  for (const s of [-1, 1]) { const l = grp(body, [0, 1.7, s * 0.75]); part(l, cyl(), boot, [0, -0.85, 0], [0.6, 1.7, 0.6]); legs.push(l); }
  part(body, capsule(), cloth, [0, 3.2, 0], [1.55, 1.1, 1.45]);
  const head = grp(body, [0.1, 6.0, 0]);
  part(head, sphere(), cls === 'warrior' ? steel : skin, [0, 0, 0], [1.75, 1.7, 1.75]);
  if (cls !== 'warrior') part(head, sphere(), hair, [-0.35, 0.55, 0], [1.6, 1.3, 1.75]);
  for (const s of [-1, 1]) part(head, sphere(), ink, [1.6, 0.05, s * 0.6], [0.2, 0.36, 0.2]);
  const arm = grp(body, [0.3, 3.6, 1.7]);       // the weapon hand (right side)
  const off = grp(body, [0.3, 3.4, -1.7]);      // the other hand
  const tip = new THREE.Object3D();
  switch (cls) {
    case 'warrior':
      part(head, box(), ink, [1.55, 0, 0], [0.3, 0.35, 1.6]);                       // visor slit
      part(off, box(), steel, [0.7, 0, -0.2], [0.5, 3.3, 2.7]);                     // big shield
      part(off, sphere(), M(PAL.red), [0.98, 0, -0.2], [0.2, 0.7, 0.7]);
      part(arm, box(), steel, [0.8, 1.2, 0], [0.25, 3, 0.5]); break;
    case 'priest':
      part(body, cone(), cloth, [0, 1.5, 0], [2.1, 3, 2.1]);                        // robe
      part(arm, cyl(), wood, [0.4, 1, 0], [0.18, 4.6, 0.18]); part(arm, sphere(), gold, [0.4, 3.4, 0], 0.55); tip.position.set(0.4, 3.4, 0); arm.add(tip); break;
    case 'druid':
      for (const s of [-1, 1]) { const a = grp(head, [-0.2, 1.3, s * 0.9], [s * 0.5, 0, 0.2]); part(a, cone(), wood, [0, 1.1, 0], [0.22, 2.4, 0.22]); part(a, cone(), wood, [0, 1.2, s * 0.5], [0.15, 1.2, 0.15], [s * 0.9, 0, 0]); }
      part(body, sphere(), M('#5e8f3a'), [-0.6, 4.3, 0], [1.4, 0.9, 1.9]);          // leafy mantle
      part(arm, cyl(), wood, [0.4, 1, 0], [0.2, 4.4, 0.2]); part(arm, sphere(), M('#7cff8a', { emissive: col('#1a5020') }), [0.4, 3.3, 0], 0.5); tip.position.set(0.4, 3.3, 0); arm.add(tip); break;
    case 'rogue':
      part(head, cone(), M('#6a5a22'), [-0.2, 1.1, 0], [1.9, 2.4, 1.9], [0, 0, 0.35]);   // hood
      part(arm, box(), steel, [0.9, 0.2, 0], [1.6, 0.2, 0.35]); part(off, box(), steel, [0.9, 0.2, 0], [1.6, 0.2, 0.35]); break;
    case 'berserker':
      for (const h of [arm, off]) { part(h, cyl(), wood, [0.3, 0.8, 0], [0.18, 3, 0.18]); part(h, box(), steel, [0.8, 2, 0], [1.1, 1.3, 0.25]); }
      part(head, sphere(), M('#c84a2a'), [-0.4, 0.8, 0], [1.4, 1.1, 1.6]); break;   // wild red hair
    case 'paladin':
      part(arm, cyl(), wood, [0.4, 1, 0], [0.2, 3.6, 0.2]); part(arm, box(), gold, [0.4, 2.9, 0], [1.4, 1.1, 1.1]);
      part(body, sphere(), gold, [0, 4.4, 0], [1.2, 0.45, 1.7]); break;              // pauldrons
    case 'mage':
      part(head, cone(), cloth, [-0.3, 2.6, 0], [1.8, 3.8, 1.8], [0, 0, 0.25]);    // pointed hat
      part(head, cyl(), cloth, [0, 0.9, 0], [2.3, 0.2, 2.3]);                       // brim
      part(body, cone(), cloth, [0, 1.5, 0], [2, 3, 2]);
      part(arm, cyl(), wood, [0.4, 1, 0], [0.18, 4.8, 0.18]); part(arm, sphere(), M(PAL.frost, { emissive: col('#2a5070') }), [0.4, 3.5, 0], 0.55); tip.position.set(0.4, 3.5, 0); arm.add(tip); break;
    case 'warlock':
      part(head, sphere(), cloth, [-0.2, 0.3, 0], [1.95, 1.9, 1.95]);              // hood
      for (const s of [-1, 1]) part(head, cone(), M('#2a1a3a'), [-0.2, 1.8, s * 1.1], [0.35, 1.6, 0.35], [s * 0.6, 0, 0]);
      part(head, sphere(), skin, [0.5, -0.1, 0], [1.3, 1.3, 1.3]);
      part(body, cone(), cloth, [0, 1.5, 0], [2, 3, 2]);
      part(arm, cyl(), M('#3a2a3a'), [0.4, 1, 0], [0.18, 4.6, 0.18]); part(arm, sphere(), M(PAL.shadow, { emissive: col('#401a60') }), [0.4, 3.4, 0], 0.55); tip.position.set(0.4, 3.4, 0); arm.add(tip); break;
    case 'hunter': {
      const bow = grp(off, [0.8, 0.8, 0]);
      part(bow, geo('bow', () => new THREE.TorusGeometry(1.9, 0.16, 6, 16, Math.PI)), wood, [0, 0, 0], [1, 1, 1], [0, Math.PI / 2, Math.PI / 2]);
      part(body, cyl(), M('#6b4528'), [-1.3, 4, 0.5], [0.6, 3, 0.6], [0.3, 0, 0]);  // quiver
      part(head, cone(), M('#3e6a2e'), [-0.1, 1.3, 0], [1.9, 1.4, 1.9]); break;     // feathered cap
    }
  }
  addOutline(root, 0.13);
  return { root, body, head, legs, arm, off, tip, mats, placeholder: true };
}

function petPlaceholder(cls) {
  const { mats, M } = matKit();
  const root = new THREE.Group(), body = grp(root), legs = [];
  const ink = M('#1c1410');
  if (cls === 'voidwalker') {
    const v = M('#2c2f7e'), v2 = M('#4a50c0'), e = M(PAL.frost, { emissive: col('#5a8aaa') });
    part(body, sphere(), v, [0, 3.4, 0], [2.2, 2.6, 2]);
    part(body, cone(), v, [0, 1.2, 0], [2.2, 2.4, 2], [Math.PI, 0, 0]);
    part(body, sphere(), v2, [0.4, 5.2, 0], [1.4, 1, 1.4]);
    for (const s of [-1, 1]) { part(body, sphere(), e, [1.8, 4.2, s * 0.7], 0.35); const a = grp(body, [0.4, 3.6, s * 2.1]); part(a, capsule(), v2, [0.6, -0.6, 0], [0.6, 1.2, 0.6], [0, 0, 0.8]); legs.push(a); }
  } else if (cls === 'imp') {
    const r = M(PAL.red), o = M(PAL.orange);
    part(body, capsule(), r, [0, 1.8, 0], [0.8, 0.8, 0.7]);
    part(body, sphere(), r, [0.1, 3.4, 0], 0.95);
    for (const s of [-1, 1]) { part(body, cone(), ink, [0, 4.4, s * 0.5], [0.22, 0.9, 0.22], [s * 0.4, 0, 0]); part(body, sphere(), M(PAL.eye), [0.85, 3.5, s * 0.35], 0.18); }
    part(body, cyl(), r, [-1, 1.4, 0], [0.15, 2, 0.15], [0, 0, 1.1]);
    const f = part(body, sphere(), M(PAL.fire3, { emissive: col('#ff8a1f') }), [0.9, 2.6, 0.9], 0.45); f.userData.flame = true;
  } else {   // the hunter's beast: a little wolfish thing
    const b = M(PAL.brown), bd = M('#5a3a22');
    part(body, sphere(), b, [0, 2.2, 0], [2.2, 1.25, 1.15]);
    const head = grp(body, [2, 2.9, 0]);
    part(head, sphere(), b, [0, 0, 0], [1.05, 0.95, 0.95]);
    part(head, cone(), bd, [0.9, -0.15, 0], [0.45, 1.2, 0.5], [0, 0, -Math.PI / 2]);
    for (const s of [-1, 1]) { part(head, cone(), bd, [-0.2, 0.9, s * 0.5], [0.3, 0.8, 0.3]); part(head, sphere(), ink, [0.75, 0.25, s * 0.45], 0.15); }
    for (const [lx, lz] of [[1.2, 0.6], [1.2, -0.6], [-1.3, 0.6], [-1.3, -0.6]]) { const l = grp(body, [lx, 1.6, lz]); part(l, cyl(), bd, [0, -0.75, 0], [0.32, 1.5, 0.32]); legs.push(l); }
    part(body, cone(), bd, [-2.3, 2.6, 0], [0.35, 1.6, 0.35], [0, 0, 1.1]);
  }
  addOutline(root, 0.12);
  return { root, body, legs, mats, placeholder: true };
}

function horsePlaceholder() {
  const { mats, M } = matKit();
  const b = M(PAL.horse), d = M(PAL.horseD), mane = M(PAL.mane);
  const root = new THREE.Group(), body = grp(root), legs = [];
  part(body, capsule(), b, [0, 4.6, 0], [1.75, 4, 1.55], [0, 0, Math.PI / 2]);
  const neck = grp(body, [2.8, 5.4, 0], [0, 0, -0.7]);
  part(neck, cyl(), b, [0, 1.4, 0], [0.9, 3.2, 0.85]);
  part(neck, box(), mane, [-0.55, 1.6, 0], [0.4, 3.2, 0.35]);
  const head = grp(neck, [0, 3.1, 0], [0, 0, -1.2]);
  part(head, box(), b, [0.9, 0, 0], [2.6, 1.1, 1]);
  for (const s of [-1, 1]) part(head, cone(), d, [-0.2, 0.75, s * 0.35], [0.2, 0.6, 0.2]);
  for (const [lx, lz] of [[2.3, 0.85], [2.3, -0.85], [-2.4, 0.85], [-2.4, -0.85]]) { const l = grp(body, [lx, 3.6, lz]); part(l, cyl(), d, [0, -1.8, 0], [0.42, 3.6, 0.42]); legs.push(l); }
  const tail = grp(body, [-3.8, 5.2, 0], [0, 0, 0.7]);
  part(tail, cone(), mane, [0, -1.4, 0], [0.5, 3, 0.5], [Math.PI, 0, 0]);
  addOutline(root, 0.14);
  return { root, body, legs, head: neck, mats, placeholder: true };
}

function riderPlaceholder() {
  const { mats, M } = matKit();
  const tan = M(PAL.tan), skin = M(HERO_SKIN), hair = M(PAL.hair), steel = M(PAL.steelHi), boot = M(BOOT), ink = M('#1c1410');
  const root = new THREE.Group(), body = grp(root), legs = [];
  for (const s of [-1, 1]) { const l = grp(body, [0, 1.7, s * 0.75]); part(l, cyl(), boot, [0, -0.85, 0], [0.6, 1.7, 0.6]); legs.push(l); }
  part(body, capsule(), tan, [0, 3.2, 0], [1.45, 1.1, 1.35]);
  const head = grp(body, [0.1, 5.9, 0]);
  part(head, sphere(), skin, [0, 0, 0], [1.6, 1.6, 1.6]);
  part(head, cyl(), M('#6e5a3a'), [0, 1.05, 0], [2.5, 0.22, 2.5]);   // the quiet man's hat
  part(head, cyl(), M('#6e5a3a'), [-0.1, 1.7, 0], [1.3, 1.3, 1.3]);
  part(head, sphere(), hair, [-0.6, 0.2, 0], [1.2, 1.1, 1.5]);
  for (const s of [-1, 1]) part(head, sphere(), ink, [1.45, 0.05, s * 0.55], [0.18, 0.3, 0.18]);
  const arm = grp(body, [0.3, 3.6, 1.6]);
  part(arm, box(), steel, [1, 1, 0], [0.25, 3.2, 0.45], [0, 0, -0.5]);
  addOutline(root, 0.13);
  return { root, body, head, legs, arm, mats, placeholder: true };
}

// a blood splat's alpha: a lumpy soft-edged blot with a couple of drops, white on clear (the colour is the material's)
let splatTex = null;
// a soft round shade, for the spot under someone whose real shadow is not drawn
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 2, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}
function splatTexture() {
  if (splatTex) return splatTex;
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), img = x.createImageData(n, n);
  const blobs = [[0, 0, 0.62], [0.28, 0.12, 0.42], [-0.3, -0.1, 0.4], [0.1, -0.3, 0.3], [-0.12, 0.32, 0.3], [0.7, -0.25, 0.1], [-0.72, 0.3, 0.08]];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n * 2 - 1, v = (j + 0.5) / n * 2 - 1;
    let f = 0;
    for (const [bx, by, r] of blobs) f += r * r / ((u - bx) ** 2 + (v - by) ** 2 + 1e-4);
    f += (hash(i >> 2, j >> 2) - 0.5) * 0.5;
    const a = clamp((f - 1.1) / 0.9, 0, 1);
    img.data.set([255, 255, 255, Math.round(255 * a * (0.8 + 0.2 * hash(i, j)))], (j * n + i) * 4);
  }
  x.putImageData(img, 0, 0);
  splatTex = new THREE.CanvasTexture(c);
  return splatTex;
}

// A body: its eyes shut and the colour drained out of it. Every model of a class shares its geometry, so the dead copy
// is made once per source geometry. Eyes: each eye squashed to a thin ink slit about its own centre, the catch-lights
// folded away to nothing. Colour: the characters that come by the dozen are merged into one mesh whose vertex colours
// carry the material colours (assets3d mergeSkinnedParts, which notes which vertices came from which material), so
// those are tinted here, in display space, 45% toward a dull earth brown and 40% less saturated; the material colours
// of anything else are drained by tintView's dead option.
const EYE_ROLES = new Set(['eye', 'glow']), EYE_HIDE = new Set(['eye_hi', 'glint']), EYE_INK = new Set(['eye', 'eye_hi', 'glow', 'glint', 'sclera']);
const DEAD_TO = new THREE.Color('#5a4a3a').convertLinearToSRGB(), DEAD_INK = new THREE.Color('#1a1410');
function deadColor(c) {
  c.convertLinearToSRGB().lerp(DEAD_TO, 0.45);
  const l = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
  return c.lerp(new THREE.Color(l, l, l), 0.4).convertSRGBToLinear();
}
function shutEyes(p, start, count) {
  // (the models face +X, so the two eyes sit apart along Z: one centre per side)
  let zc = 0;
  for (let i = start; i < start + count; i++) zc += p.getZ(i);
  zc /= count || 1;
  const sum = [[0, 0], [0, 0]];
  for (let i = start; i < start + count; i++) { const s = p.getZ(i) < zc ? 0 : 1; sum[s][0] += p.getY(i); sum[s][1]++; }
  const yc = sum.map(([y, n]) => n ? y / n : 0);
  for (let i = start; i < start + count; i++) { const s = p.getZ(i) < zc ? 0 : 1; p.setY(i, yc[s] + (p.getY(i) - yc[s]) * 0.16); }
}
function foldAway(p, start, count) {
  let x = 0, y = 0, z = 0;
  for (let i = start; i < start + count; i++) { x += p.getX(i); y += p.getY(i); z += p.getZ(i); }
  for (let i = start; i < start + count; i++) p.setXYZ(i, x / count, y / count, z / count);
}
const deadGeo = new WeakMap();
function deadGeometry(geo, role) {
  if (deadGeo.has(geo)) return deadGeo.get(geo);
  const ranges = geo.userData.roleRanges || (role ? [{ role, start: 0, count: geo.attributes.position.count, baked: false }] : []);
  let g = geo;
  if (ranges.some(r => r.baked || EYE_ROLES.has(r.role) || EYE_HIDE.has(r.role))) {
    g = geo.clone();
    const p = g.attributes.position, c = g.attributes.color, tmp = new THREE.Color();
    for (const r of ranges) {
      if (EYE_ROLES.has(r.role)) shutEyes(p, r.start, r.count);
      else if (EYE_HIDE.has(r.role)) foldAway(p, r.start, r.count);
      if (r.baked && c) for (let i = r.start; i < r.start + r.count; i++) {
        if (EYE_INK.has(r.role)) tmp.copy(DEAD_INK); else deadColor(tmp.setRGB(c.getX(i), c.getY(i), c.getZ(i)));
        c.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
    }
    p.needsUpdate = true; if (c) c.needsUpdate = true;
    g.userData = { ...geo.userData, dead: true };
  }
  deadGeo.set(geo, g);
  return g;
}
function closeEyes(scene) {
  scene.traverse(o => {
    if (!o.isMesh || o.userData.outline) return;
    const r = o.material?.userData?.role;
    if (!Array.isArray(o.material) && EYE_HIDE.has(r)) o.visible = false;
    else o.geometry = deadGeometry(o.geometry, Array.isArray(o.material) ? null : r);
  });
}

function corpsePlaceholder(cls) {
  const { mats, M } = matKit();
  const c = CLASS[cls] || CLASS.warrior, small = c.pet || cls === 'pet';
  const root = new THREE.Group(), body = grp(root);
  part(body, capsule(), M(PAL[c.col] || PAL.brown), [0, 0.9, 0], small ? [0.8, 1.2, 0.7] : [1.3, 1.8, 1.2], [0, 0, Math.PI / 2]);
  part(body, sphere(), M(small ? PAL.brown : HERO_SKIN), [small ? 1.6 : 2.8, 0.9, 0], small ? 0.8 : 1.3);
  // (its pool of blood is drawn with every other body's, in one instanced draw: see syncCorpses)
  return { root, body, mats, placeholder: true };
}

// ------------------------------------------------------------------------------------------------ scenery placeholders

const ENV_COL = {
  stone: '#b8b09a', stoneD: '#8a8574', moss: '#6f8f3c', bark: '#6b4a2e', barkD: '#4e3622',
  pine: ['#2d5a3c', '#3c7448', '#4f8a50'], oak: ['#4f772d', '#6a9a45', '#7fb069', '#a7c957'],
  bush: ['#3f6a34', '#557f3a'], flower: ['#fffaf0', '#fff1a8', '#f7c6d4'],
};
const envMats = {};
const envMat = c => envMats[c] ||= toon({ color: col(c) });

// rough, smooth-shaded blob (rocks, cairn stones, canopy lumps)
function blobGeo(seed, detail = 1, amt = 0.22) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + (hash(Math.round(v.x * 7 + seed * 13), Math.round(v.y * 7 + v.z * 5 + seed)) - 0.5) * 2 * amt;
    v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // (icosahedron faces are not indexed, so smooth the normals by merging)
  return mergeNormals(g);
}
function mergeNormals(g) {
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const a = map.get(k) || [0, 0, 0, []]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i); map.set(k, a);
  }
  for (const [, a] of map) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  return g;
}

const envPH = {};
function envPlaceholder(name) {
  if (name in envPH) return envPH[name];
  const root = new THREE.Group();
  const m = /^(\w+?)_?(\d)?$/.exec(name), base = m ? m[1] : name, v = +(m?.[2] || 1);
  if (name === 'rockA' || name === 'rockB') {
    const B = name === 'rockB';
    part(root, blobGeo(B ? 7 : 3, 2, 0.16), envMat(ENV_COL.stone), [0, 2.4, 0], B ? [4.6, 3.6, 4.2] : [5, 4.2, 4.4]);
    part(root, blobGeo(B ? 9 : 5, 1, 0.2), envMat(ENV_COL.stoneD), [B ? -2.6 : 2.8, 1.2, B ? 2.4 : 1.6], [2.2, 1.8, 2]);
    if (B) part(root, blobGeo(11, 1, 0.3), envMat(ENV_COL.moss), [0.6, 5.2, -0.6], [3.4, 1.1, 2.8]);
  } else if (name.startsWith('stone')) {
    const tall = name === 'stone_tall', h = tall ? 6.4 : 4.4;
    part(root, geo('stoneGeo', () => mergeNormals(new THREE.CylinderGeometry(0.75, 1.25, 1, 6, 2))), envMat(ENV_COL.stone), [0, h / 2, 0], [1, h, 0.75], [0, 0.3, 0.05]);
    part(root, blobGeo(4, 1, 0.3), envMat(ENV_COL.moss), [0.2, h * 0.92, 0], [0.9, 0.45, 0.7]);
  } else if (base === 'cairn') {
    const s = [[0, 0.8, 0, 1.7], [0.3, 2.3, 0.2, 1.3], [-0.1, 3.5, 0, 0.95], [0.1, 4.35, 0, 0.6]];
    s.forEach(([x, y, z, r], i) => part(root, blobGeo(20 + i, 1, 0.18), envMat(i % 2 ? ENV_COL.stoneD : ENV_COL.stone), [x, y, z], [r, r * 0.75, r]));
  } else if (base === 'pine') {
    const h = [26, 31, 23][v - 1] || 26, P = ENV_COL.pine;
    part(root, cyl(), envMat(ENV_COL.bark), [0, h * 0.18, 0], [1, h * 0.36, 1]);
    for (let i = 0; i < 4; i++) {
      const y0 = h * (0.2 + i * 0.19), r = (4.8 - i * 0.95) * (h / 26);
      part(root, geo('pineCone', () => new THREE.ConeGeometry(1, 1, 9)), envMat(P[Math.min(2, i)]), [0, y0 + h * 0.15, 0], [r, h * 0.3, r], [0, i * 0.7, 0]);
    }
  } else if (base === 'oak') {
    const h = [21, 25, 18][v - 1] || 21, O = ENV_COL.oak, k = h / 21;
    part(root, cyl(), envMat(ENV_COL.barkD), [0, 4 * k, 0], [1.5 * k, 8 * k, 1.5 * k]);
    part(root, cyl(), envMat(ENV_COL.barkD), [1.4 * k, 8.5 * k, 0], [0.7 * k, 4 * k, 0.7 * k], [0, 0, -0.6]);
    const lumps = [[0, 14, 0, 7.2, 1], [-4.4, 12.6, 1.6, 5.2, 0], [4.2, 12.4, -1.4, 5.4, 1], [0.8, 12, 4.2, 4.8, 0], [-0.8, 17.6, -0.6, 4.6, 2], [2.8, 16, 2, 3.6, 3]];
    lumps.forEach(([x, y, z, r, c], i) => part(root, blobGeo(30 + i + v * 7, 1, 0.12), envMat(O[c]), [x * k, y * k, z * k], [r * k, r * 0.85 * k, r * k]));
  } else if (base === 'bush') {
    const B = ENV_COL.bush;
    [[0, 1.6, 0, 2.6], [1.9, 1.2, 0.8, 1.8], [-1.6, 1.1, -0.6, 1.7]].forEach(([x, y, z, r], i) => part(root, blobGeo(50 + i + v, 1, 0.12), envMat(B[(i + v) % 2]), [x, y, z], [r, r * 0.8, r]));
  } else if (base === 'flowers') {
    const F = ENV_COL.flower[(v - 1) % 3];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + v, r = 0.4 + (i % 3) * 0.8;
      part(root, cyl(), envMat('#5e8f3a'), [Math.cos(a) * r, 0.5, Math.sin(a) * r], [0.08, 1, 0.08]);
      part(root, sphereLo(), envMat(F), [Math.cos(a) * r, 1.05, Math.sin(a) * r], [0.38, 0.22, 0.38]);
    }
  } else if (base === 'grass_tuft') {
    for (let i = 0; i < 5; i++) part(root, cone(), envMat(i % 2 ? '#7fb069' : '#a7c957'), [(i - 2) * 0.25, 0.8, (i % 2) * 0.3], [0.18, 1.8 + (i % 3) * 0.4, 0.18], [(i - 2) * 0.15, 0, (i - 2) * 0.18]);
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // (a name nobody knows has no placeholder: null)
  envPH[name] = root.children.length ? root : null;
  return envPH[name];
}

// ------------------------------------------------------------------------------------------------ grass, sky

// swaying grass tufts: an instanced clump of blades, bent by the map's wind (the tips move, the roots stay)
function grassMaterial() { return sway(toon({ color: col('#ffffff'), vertexColors: true, side: THREE.DoubleSide, surf: SURF.leaf }), 2.6); }
// patches a material so its tips bend with the wind (height: where the bend is full)
function sway(mat, height = 2.6) {
  patchWorld(mat, {
    key: 'sway' + height.toFixed(2),
    vertexHead: 'uniform float uTime; uniform vec2 uWind;',
    vertexBegin: /* glsl */`{
      float hk = clamp(position.y / ${height.toFixed(2)}, 0.0, 1.5); hk *= hk;
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float ph = uTime * 1.9 + ip.x * 0.09 + ip.z * 0.13;
      float gust = 0.6 + 0.4 * sin(uTime * 0.5 + ip.x * 0.02);
      vec2 wd = normalize(uWind + vec2(0.001));
      float sway = (sin(ph) * 0.55 + 0.45) * gust * hk * 0.9;
      transformed.x += wd.x * sway; transformed.z += wd.y * sway;
    }`,
  });
  mat.userData.swayed = true;
  return mat;
}
function grassGeo() {
  const blades = [];
  const c0 = col(realm ? realm.grass[0] : sugar ? '#59bd89' : ashen ? '#2d1d23' : moonrise ? '#112440' : '#3f6a2a'), c1 = col(realm ? realm.grass[1] : sugar ? '#e5fa8d' : ashen ? '#ac6846' : moonrise ? '#54aba3' : '#a7c957');
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.4, r = 0.35, h = 1.8 + (i % 3) * 0.5;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, tx = bx + Math.cos(a) * 0.6, tz = bz + Math.sin(a) * 0.6;
    const px = -Math.sin(a) * 0.22, pz = Math.cos(a) * 0.22;
    blades.push([bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx, h, tz]);
  }
  const pos = new Float32Array(blades.flat()), cols = [];
  for (let i = 0; i < pos.length / 3; i++) { const t = pos[i * 3 + 1] > 0.5 ? c1 : c0; cols.push(t.r, t.g, t.b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  // (point the normals up, so a blade is lit like the meadow under it)
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

function skyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { dust: { value:false }, brass: { value:false }, uTime: SHARED.uTime, top: { value: col('#6aa6d8') }, mid: { value: col('#9ec9e2') }, hor: { value: col('#e9f0e2') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform bool dust, brass; uniform float uTime; uniform vec3 top, mid, hor; varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.02, 0.12, h)); c = mix(c, top, smoothstep(0.12, 0.6, h));
      if (dust) {
        vec3 dir = normalize(vP);
        float angle = atan(dir.z, dir.x);
        float block = floor(angle * 38.);
        float tower = fract(sin(block*51.74)*15971.32);
        float ruin = .032 + .104*pow(tower, 3.);
        float ridge = .024+.014*sin(angle*13.)+.017*cos(angle*29.);
        float skyline = max(ridge,ruin+.005*sin(angle*409.));
        float sunDist = distance(dir,normalize(vec3(.9,.23,-.39)));
        float cloud = .42 + .12*sin(23.*angle+h*16.) + .08*sin(9.*angle-h*43.);
        c *= .73+.48*cloud;
        c += vec3(.67,.48,.23)*exp(-6.7*sunDist);
        c = mix(c,vec3(1.,.93,.59),1.-smoothstep(.063,.066,sunDist));
        c = mix(c,vec3(.36,.29,.15),.74*(1.-smoothstep(skyline-.002,skyline+.001,h)));
        c = mix(vec3(.56,.46,.233),c,smoothstep(-.02,.05,h));
      }
      if (brass) {
        // Brasswick: banked coal smoke, a low sun, two rows of chimneys with lit windows, and the airship mail
        vec3 dir = normalize(vP);
        float angle = atan(dir.z, dir.x), t = uTime*.004;
        float smog = .5+.22*sin(angle*5.+h*9.+t*7.)+.16*sin(angle*11.-h*23.-t*9.)+.1*sin(angle*27.+h*41.);
        c *= .72+.46*smog;
        float sunDist = distance(dir,normalize(vec3(-.55,.16,-.8)));
        c += vec3(.95,.48,.14)*exp(-5.2*sunDist);
        c = mix(c,vec3(1.,.83,.5),1.-smoothstep(.052,.056,sunDist));
        for (int i=0;i<3;i++) {
          float f = float(i), a0 = mod(f*2.2+1.2+t*(1.4+.5*f)+3.14159,6.28318)-3.14159;
          vec2 q = vec2(mod(angle-a0+3.14159,6.28318)-3.14159, h-.17-.055*f)*(1.+.4*f);
          float hull = length(q/vec2(.105,.026)), fin = max(abs(q.x+.098)/.018,abs(q.y)/.03), car = max(abs(q.x)/.03,abs(q.y+.03)/.007);
          float ship = 1.-smoothstep(.95,1.04,min(hull,min(fin,car)));
          vec3 skin = mix(vec3(.16,.09,.06),vec3(.72,.4,.2),smoothstep(-.012,.026,q.y))*(.8+.2*step(.3,fract(q.x*60.)));
          c = mix(c,mix(skin,c,.18*f),ship);
        }
        for (int i=0;i<2;i++) {
          float f = float(i), n = 13.+6.*f, b = floor(angle*n+f*.5), u = fract(angle*n+f*.5);
          float r = fract(sin(b*51.74+f*7.)*15971.32), r2 = fract(r*91.7);
          float roof = .018+.034*r+.014*(1.-f)+.012*step(.5,fract(u*3.+r));
          float tall = step(.45,r2)*step(abs(u-.2-.6*r),.07-.022*smoothstep(0.,.14,h))*(.07+.085*fract(r*37.));
          float line = max(roof,tall);
          vec3 wall = mix(vec3(.2,.19,.2),vec3(.075,.08,.095),f);
          wall += vec3(1.,.55,.16)*step(.8,fract(sin(floor(u*11.)*12.9+floor(h*120.)*78.2+b)*437.5))*step(.45,fract(u*11.))*step(.45,fract(h*120.))*step(h,roof-.004)*.5;
          c = mix(c,wall,1.-smoothstep(line-.001,line+.0015,h));
        }
        c = mix(vec3(.5,.4,.27),c,smoothstep(-.02,.06,h));
      }
      gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), mat);
  m.renderOrder = -10;
  return m;
}

// big soft cumulus: clumps of white balls, lit flat and warm, drifting with the wind (seen on the title shot)
function cloudGroup(seed) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: col('#dde8f2'), emissiveIntensity: 0.7, fog: false });
  for (let i = 0; i < 9; i++) {
    const r = 30 + hash(seed, i) * 34;
    const m = new THREE.Mesh(sphere(), mat);
    m.position.set((i - 4) * 26 + hash(i, seed) * 20, r * 0.35 + hash(seed + 5, i) * 14, hash(i + 9, seed) * 30);
    m.scale.set(r * 1.2, r * 0.8, r);
    g.add(m);
  }
  return g;
}

// ------------------------------------------------------------------------------------------------ effect materials

const fireMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: SHARED.uTime, uFade: { value: 1 }, uSeed: { value: 0 }, c0: { value: col(PAL.fire0) }, c1: { value: col(PAL.fire1) }, c2: { value: col(PAL.fire2) }, c3: { value: col(PAL.fire3) } },
  vertexShader: 'varying vec2 vL; void main(){ vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */`
    uniform float uTime, uFade, uSeed; uniform vec3 c0, c1, c2, c3; varying vec2 vL;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
    void main(){
      float d = length(vL);
      if (d > 1.0) discard;
      float k = n(vL * 3.5 + vec2(uSeed, uTime * 2.6)) * 0.6 + n(vL * 7.0 - vec2(uTime * 3.1, uSeed)) * 0.4;
      float a = smoothstep(1.0, 0.3, d) * smoothstep(0.15 + d * 0.45 * (2.0 - uFade), 0.9, k + 0.25);
      vec3 c = d < 0.35 && k > 0.55 ? c3 : d < 0.6 ? c2 : k > 0.6 ? c1 : c0;
      gl_FragColor = vec4(c * a * uFade * 0.85, 1.0);
      #include <colorspace_fragment>
    }`,
});

function teleMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4,
    uniforms: { uR: { value: 30 }, uHalf: { value: 1 }, uFace: { value: 0 }, uProg: { value: 0 }, uChannel: { value: 0 }, uBlink: { value: 0 },
      uLane: { value: 0 }, uWidth: { value: 5 }, uDim: { value: 1 }, uCol: { value: col(PAL.tele) }, uTime: SHARED.uTime },
    vertexShader: 'varying vec2 vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vL = w.xz - modelMatrix[3].xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform float uR, uHalf, uFace, uProg, uChannel, uBlink, uLane, uWidth, uDim, uTime; uniform vec3 uCol; varying vec2 vL;
      float angD(float a, float b){ float d = mod(a - b + 3.14159265, 6.2831853) - 3.14159265; return d; }
      void main(){
        float dist = length(vL), al = 0.0;
        float stripe = step(0.5, fract((vL.x + vL.y) * 0.25 + uBlink * 0.5));
        if (uLane > 0.5) {
          float c = cos(uFace), s = sin(uFace);
          float lx = vL.x * c + vL.y * s, ly = -vL.x * s + vL.y * c;
          if (lx < 8.0 || lx > uR || abs(ly) > uWidth) discard;
          bool edge = lx > uR - 1.0 || abs(ly) > uWidth - 1.0;
          al = edge ? 0.85 : lx < 8.0 + (uR - 8.0) * uProg ? mix(0.16, 0.42, stripe) : 0.08;
        } else {
          if (dist > uR || dist < 8.0) discard;
          bool edge = dist > uR - 1.0;
          if (uHalf < 3.1) {
            float ad = abs(angD(atan(vL.y, vL.x), uFace));
            if (ad > uHalf) discard;
            if ((uHalf - ad) * dist < 1.0) edge = true;
          }
          if (edge) al = uChannel > 0.5 ? 0.35 : 0.85;
          else if (dist < 8.0 + (uR - 8.0) * uProg) al = uChannel > 0.5 ? mix(0.04, 0.12, stripe) : mix(0.16, 0.42, stripe);
          else al = 0.08;
        }
        gl_FragColor = vec4(uCol, al * uDim);
        #include <colorspace_fragment>
      }`,
  });
}

function slashMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uFace: { value: 0 }, uDir: { value: 1 }, uSweep: { value: 1.9 }, uK: { value: 0 }, uCol: { value: col('#ffffff') } },
    vertexShader: 'varying vec2 vL; void main(){ vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform float uFace, uDir, uSweep, uK; uniform vec3 uCol; varying vec2 vL;
      void main(){
        float a = atan(vL.y, vL.x);
        float rel = mod(a - uFace + 3.14159265, 6.2831853) - 3.14159265;
        float f = (rel * uDir + uSweep * 0.5) / uSweep;
        if (f < 0.0 || f > uK * 1.6 + 0.2) discard;
        float head = smoothstep(uK * 1.6 + 0.2 - 0.25, uK * 1.6 + 0.2, f);
        gl_FragColor = vec4(uCol * (1.0 - uK) * (1.0 + head), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// soft round glowing points (particles, sparkles, stars, drains, tethers), one buffer for all of them
function glowPoints(cap) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(cap * 3), colA = new Float32Array(cap * 4), size = new Float32Array(cap);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aCol', new THREE.BufferAttribute(colA, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 400 } },
    vertexShader: /* glsl */`attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vC;
      void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`varying vec4 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard;
      float core = smoothstep(1.0, 0.25, d); gl_FragColor = vec4(vC.rgb, vC.a * core);
      #include <colorspace_fragment>
    }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  let n = 0;
  const c = new THREE.Color();
  return {
    obj: pts, mat,
    begin() { n = 0; },
    add(x, h, y, hex, a = 1, s = 1) {
      if (n >= cap) return;
      pos[n * 3] = x; pos[n * 3 + 1] = h; pos[n * 3 + 2] = y;
      c.set(hex);
      colA[n * 4] = c.r; colA[n * 4 + 1] = c.g; colA[n * 4 + 2] = c.b; colA[n * 4 + 3] = a;
      size[n] = s; n++;
    },
    end() {
      g.setDrawRange(0, n);
      for (const k of ['position', 'aCol', 'aSize']) g.attributes[k].needsUpdate = true;
    },
    get count() { return n; },
  };
}

// ------------------------------------------------------------------------------------------------ the renderer

// what a level's palette may set (js/levels3d/<id>.js `palette`); anything left out keeps the value here
const DAY = {
  background: '#cfe0e6', fog: '#d6e6e0', sky: ['#6aa6d8', '#9ec9e2', '#e9f0e2'],
  ...daylight,
  beyond: '#2d4a3e', hills: true, clouds: true, cloudShadows: 1,
};
const NIGHT = {
  background: '#102040', fog: '#284367', sky: ['#090f28', '#163560', '#df9064'],
  ...moonlight,
  beyond: '#0e1830', hills: true, clouds: false, cloudShadows: 1,
};
const PITCH = 52 * Math.PI / 180, FOV = 30;
const REAL_GRASS = 4;   // (real look: how many tufts stand where a level placed one)
// where the 2D window must sit on the screen (NDC): under the HUD's top lines, over its ability bar
const BAND_PLAY = { key: 'play', top: 0.70, bot: -0.76, side: 0.99, head: 8 };
const BAND_CROP = { key: 'crop', top: 1, bot: -1, side: 1, head: 0 };
const MAX_STATES = 4, MAX_LEVELS = 4;
// further than anything walks in a frame: a thing that moved this far was put there (a wrapping map's lap)
const WRAP_JUMP = 200;

// ------------------------------------------------------------------------------------------------ views of actors
// How a hero, a pet, a horse, the rider or a body is built from the model registry, tinted, animated and turned. No
// state of their own, so they live out here: every game state uses them, and so does the Humanstiary's portrait
// stage (js/portrait3d.js), which must show exactly the models the game shows. Exported as `actorKit` below.

// a view built from a GLB record when the slot is filled, else from a placeholder (k: a size for the model)
function fromModel(rec, opts, fallback, k = 1) {
  if (!rec) return fallback();
  const inst = instantiate(rec, opts);
  if (k !== 1) inst.scene.scale.multiplyScalar(k);
  if (opts?.outline) inst.scene.traverse(o => { if (o.userData.outline) o.layers.set(1); });
  const root = new THREE.Group(); root.add(inst.scene);
  return { root, inst, mats: inst.mats, mouthTip: inst.mouth, k };
}
// Sizes against the 2D game's distances: melee heroes stand ~17 px from the boss's centre, so the heroes are drawn a
// little larger, so their silhouettes read from the game camera (and the boss a little smaller: boss3d.js BOSS_K)
const HERO_K = 1.15, CLIMB_K = 1.25;
const classTint = cls => ({ cloth_main: PAL[CLASS[cls]?.col] || '#ffffff' });
const makers = {
  hero: cls => () => {
    const rec = models.hero[cls] || models.heroBase;
    return fromModel(rec, { outline: 0.12, tint: classTint(cls), only: rec === models.heroBase ? { others: HERO_CLASSES.filter(c => c !== cls) } : null }, () => heroPlaceholder(cls), HERO_K);
  },
  pet: cls => () => fromModel(models.pet[cls], { outline: 0.1, prefix: cls }, () => petPlaceholder(cls), HERO_K),
  horse: () => () => fromModel(models.horse, { outline: 0.12 }, horsePlaceholder, HERO_K),
  rider: () => () => fromModel(models.rider, { outline: 0.12 }, riderPlaceholder, HERO_K),
  // a body: the hero's own model held on the last frame of its death clip (no outline: there can be dozens),
  // or the placeholder lump; either way with a pool of blood under it
  corpse: cls => () => {
    const ph = corpsePlaceholder(cls);
    const rec = CLASS[cls]?.pet ? models.pet[cls] : cls === 'rider' ? models.rider : models.hero[cls] || models.heroBase;
    if (!rec) return ph;
    const inst = instantiate(rec, { prefix: cls, only: rec === models.heroBase ? { others: HERO_CLASSES.filter(c => c !== cls) } : null });
    if (!inst.has('death')) return ph;
    inst.play('death', { loop: false, fade: 0 });
    inst.mixer.update(0);
    inst.scene.traverse(o => { if (o.isMesh) o.castShadow = false; });
    closeEyes(inst.scene);
    inst.scene.scale.multiplyScalar(HERO_K);
    const root = new THREE.Group(), body = grp(root);
    body.add(inst.scene);
    return { root, body, mats: inst.mats, inst };
  },
};

// flash white, scorch toward black, fade out: per-instance material state
const CHAR = col('#1a1410'), WHITE = col('#ffffff'), INK = col('#1a1410');
const _fc = new THREE.Color();
// (dead: the colour drains out of a body, 45% toward a dull earth brown and 40% less saturated, and its eyes and
// glows go to ink, so a pile of bodies never reads as a party napping)
const DEAD_EYES = new Set(['eye', 'eye_hi', 'glow', 'glint', 'sclera']);
function tintView(v, { flash = 0, char = 0, alpha = 1, tint = null, tintK = 0, glow = null, dead = false } = {}) {
  const key = `${flash.toFixed(2)}|${char.toFixed(2)}|${alpha.toFixed(2)}|${tint}|${tintK.toFixed(2)}|${glow ? glow.c + glow.k.toFixed(2) : ''}|${dead}`;
  if (v.tintKey === key) return;
  v.tintKey = key;
  for (const m of v.mats) {
    const b = m.userData.base;
    if (!b) continue;
    m.color.copy(b.color);
    // (in display space, where the eye judges it: in linear space a class colour would stay nearly as vivid. The
    // merged 'body' of a hero is white: its vertex colours were drained by deadGeometry)
    if (dead && m.userData.role !== 'body') {
      if (DEAD_EYES.has(m.userData.role)) m.color.copy(INK);
      else deadColor(m.color);
    }
    if (char > 0) m.color.lerp(CHAR, char);
    if (tint && tintK > 0) m.color.lerp(col(tint), tintK);
    // (a hit lights the body up in its own colour, times the vertex colours too, with only a little white added
    // below: a dark coat or a class colour stays readable while it flashes, instead of going to a white blob)
    if (flash > 0) m.color.multiplyScalar(1 + flash * 3);
    if (m.emissive) {
      m.emissive.copy(b.emissive || new THREE.Color(0));
      if (dead) m.emissive.multiplyScalar(DEAD_EYES.has(m.userData.role) ? 0 : 0.15);
      if (flash > 0) m.emissive.add(_fc.copy(WHITE).multiplyScalar(flash * 0.12));
      else if (glow) m.emissive.lerp(col(glow.c), glow.k);
    }
    const tr = alpha < 0.999 || b.transparent;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.opacity = alpha * (b.opacity ?? 1);
    m.depthWrite = alpha > 0.6;
  }
}

// plays the hook's clip on a GLB view (see hooks for what `want` holds)
function animate(v, want, dt) {
  const inst = v.inst;
  if (!inst?.mixer || !want) return;
  // a one-shot still playing (an attack's follow-through, a flinch) is not cut by idling or walking
  if (want.soft && v.oneShot && inst.cur?.isRunning()) { inst.mixer.update(dt); return; }
  const restart = want.key !== undefined && v.lastKey !== want.key;
  if (want.key !== undefined) v.lastKey = want.key;
  const loop = want.loop !== false;
  inst.play(want.clip, { loop, speed: want.speed ?? 1, alt: want.alt || ['idle'], restart: restart && !loop, fade: want.fade ?? 0.15 });
  const cur = inst.cur, dur = cur?.getClip().duration || 0;
  v.oneShot = !loop;
  if (restart && want.at && cur) cur.time = Math.min(want.at, dur - 0.001);
  if (want.sync != null && cur) {
    // the boss's abilities: the clip is pinned to the ability's own clock
    // (the mixer still runs, so crossfades go on; then the clip is put back on the ability's clock)
    inst.mixer.update(dt);
    cur.time = Math.min(want.sync, dur - 0.001); cur.paused = false;
    inst.mixer.update(0);
    return;
  }
  inst.mixer.update(dt);
}

// speed (world px per second of game time) and an attack counter, kept on a view's state
function track(v, x, y, g, atk) {
  const st = v.st ||= {};
  if (st.gt == null) { st.gt = g.t; st.qx = x; st.qy = y; st.pace = 0; st.cycle = 0; st.atk = atk; }
  const gdt = g.t - st.gt;
  if (gdt > 0.0001) {
    const far = Math.hypot(x - st.qx, y - st.qy), sp = far / gdt;
    // (a jump of a whole lap on a wrapping map is not walking: the pace is left alone)
    if (far < WRAP_JUMP) st.pace += (Math.min(sp, 400) - st.pace) * Math.min(1, gdt * 8);
    st.gt = g.t; st.qx = x; st.qy = y;
  }
  // (an attack timer that jumps back up has just fired: the next swing is a new one)
  if (atk != null) { if (atk > st.atk + 1e-4) st.cycle++; st.atk = atk; }
  return st;
}

// a smoothed heading for things that only say which way they walk (2D heroes face left or right)
function heading(v, x, y, tx, ty, dt, rate = 10) {
  const st = v.st ||= {};
  if (st.yaw == null) { st.px = x; st.py = y; st.yaw = tx != null ? Math.atan2(ty - y, tx - x) : 0; }
  const dx = x - st.px, dy = y - st.py;
  let want = st.yaw;
  // (…nor is it a turn: wrapping maps move everything by a lap now and then)
  if (dx * dx + dy * dy > 0.0004 && dx * dx + dy * dy < WRAP_JUMP * WRAP_JUMP) want = Math.atan2(dy, dx);
  else if (tx != null) want = Math.atan2(ty - y, tx - x);
  st.yaw += angD(want, st.yaw) * Math.min(1, dt * rate);
  st.px = x; st.py = y;
  return st.yaw;
}

// (for js/portrait3d.js: the same builders, so a portrait is the model the game draws)
export const actorKit = { fromModel, makers, tintView, animate, track, heading, HERO_K, kit: KIT };

export function createRenderer3D(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // software GL (headless tests, old machines): fewer pixels, smaller shadows, less grass
  const glInfo = (() => { try { const gl = renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } })();
  // Quality (js/quality3d.js, docs/perf.md): five tiers the renderer moves between while the game runs, by its real
  // frame time (auto), or one fixed tier. opts.quality (the page's ?q=) or the saved setting: 'auto', a tier's name
  // (floor, lean, low, medium, high) or number. Software GL stays fixed at 'low' unless told otherwise, so the test
  // tools' pictures do not change under them. Auto starts where the last visit settled (else high; low on a phone).
  const soft = /swiftshader|llvmpipe|software/i.test(glInfo);
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} } };
  const mobile = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820));
  const asked = opts.quality ?? store.get('endgame3d.q');
  const want = parseQuality(asked);
  const Q = { auto: want.auto && (!soft || asked === 'auto'), tier: 0, T: null, size: null, shadowTick: 0, shadowDirty: true, lastAt: 0, levelId: null };
  {
    const kept = Number(store.get('endgame3d.tier') ?? NaN);
    Q.tier = want.tier ?? (soft ? 2 : Q.auto && Number.isFinite(kept) ? clamp(Math.round(kept), 0, TIER_MAX) : mobile ? 2 : TIER_MAX);
    Q.T = TIERS[Q.tier];
  }
  const gov = createGovernor({ tier: Q.tier });
  gov.hold(3000);   // (the first seconds are shader compiles)
  // what is decided once, when things are built (grass scattered, effect caps, a level's own density): 'low' | 'high'
  const quality = Q.tier >= 3 ? 'high' : 'low';
  const GRASS_BUILT = quality === 'low' ? 0.5 : 1;

  const scene = new THREE.Scene();
  const PALETTE0 = realm ? realm.sky : sugar ? sugarSky : ashen ? ashSky : moonrise ? NIGHT : DAY;
  scene.background = col(PALETTE0.background);
  scene.fog = new THREE.Fog(col(PALETTE0.fog), 380, 1500);

  // Moonlight on the upper edges, cold sky fill and plum in the shadows.
  const hemi = new THREE.HemisphereLight(...PALETTE0.hemi);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(...PALETTE0.sun);
  sun.position.set(160 - 150, 230, 98 - 120);
  sun.target.position.set(160, 0, 98);
  sun.castShadow = true;
  let SHADOW = Q.T.shadow;
  sun.shadow.mapSize.set(SHADOW, SHADOW);
  Object.assign(sun.shadow.camera, { left: -250, right: 250, top: 190, bottom: -190, near: 10, far: 700 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(...PALETTE0.fill);
  fill.position.set(400, 120, 300);
  scene.add(fill);
  // the real look (look3d.js): the sky as an environment map, softer and finer shadows, and the post chain
  const real = REAL ? createReal(renderer, scene, { hemi, sun, fill }) : null;
  if (real) { sun.shadow.radius = 4.5; sun.shadow.normalBias = 0.35; }
  const shadowSide = n => real ? Math.min(4096, n * 2) : n;
  SHADOW = shadowSide(SHADOW); sun.shadow.mapSize.set(SHADOW, SHADOW);

  // the sky, the clouds and the far hills ride with the camera's anchor (made round the Level 1 field, 160, 98)
  const backdrop = new THREE.Group(); scene.add(backdrop);
  const sky = skyDome(); backdrop.add(sky);
  const clouds = [], hills = new THREE.Group(), cloudsG = new THREE.Group();
  backdrop.add(hills, cloudsG);
  for (let i = 0; i < 7; i++) { const c = cloudGroup(i * 17 + 3); c.position.set(-1100 + i * 420, 85 + hash(i, 4) * 60, -1000 - hash(i, 7) * 400); c.scale.setScalar(0.8 + hash(i, 9) * 0.5); cloudsG.add(c); clouds.push(c); }
  // far hills, layered and hazy behind the forest (seen on the title shot)
  const dayHills = ['#5d8a3e', '#4f772d', '#3f6a44', '#2d4a3e'];
  const nightHills = ['#23426b', '#1f3757', '#172746', '#12203b'];
  for (let i = 0; i < 26; i++) {
    const a = Math.PI + (i / 25) * Math.PI + (hash(i, 1) - 0.5) * 0.2, R = 820 + (i % 3) * 200 + hash(i, 2) * 120, r = 190 + hash(i, 3) * 170;
    const m = new THREE.Mesh(sphere(), toon({ color: 0xffffff }));
    m.position.set(160 + Math.cos(a) * R * 1.4, -r * 0.1, 98 + Math.sin(a) * R);
    m.scale.set(r * 1.6, r * (0.2 + hash(i, 4) * 0.14), r);
    hills.add(m);
  }

  let palNow, lastStyle;
  function applyPalette(p) {
    if (palNow === p && lastStyle === artStyle) return;
    if (lastStyle !== artStyle) {
      const cols = realm ? realm.hills : sugar ? ['#7db5de','#9698e7','#c19fe6','#80d7a1'] : ashen ? ['#38282b','#3c2527','#472b26','#654039'] : moonrise ? nightHills : dayHills;
      hills.children.forEach((hill, i) => hill.material.color.set(cols[(i * 3 + 1) % 4]));
      lastStyle = artStyle;
    }
    palNow = p;
    const P = { ...(realm ? realm.sky : sugar ? sugarSky : ashen ? ashSky : moonrise ? NIGHT : DAY), ...(p || {}) };
    scene.background.set(P.background); scene.fog.color.set(P.fog);
    const su = sky.material.uniforms; su.dust.value = artStyle === 'dust' && P.hills !== false; su.brass.value = artStyle === 'brass' && P.hills !== false; su.top.value.set(P.sky[0]); su.mid.value.set(P.sky[1]); su.hor.value.set(P.sky[2]);
    hemi.color.set(P.hemi[0]); hemi.groundColor.set(P.hemi[1]); hemi.intensity = P.hemi[2];
    sun.color.set(P.sun[0]); sun.intensity = P.sun[1];
    fill.color.set(P.fill[0]); fill.intensity = P.fill[1];
    if (real) real.applyPalette(P, SUN_OFF);
    hills.visible = P.hills !== false; cloudsG.visible = P.clouds !== false;
    SHARED.uCloud.value = P.cloudShadows ?? 1;
  }

  // a level module's hook, called so that a mistake in it costs a warning, not the game (it is not called again)
  const broken = new Set();
  function safe(L3, hook, ...args) {
    const fn = L3?.[hook];
    if (typeof fn !== 'function') return undefined;
    const k = (L3.id || '?') + '.' + hook;
    if (broken.has(k)) return undefined;
    try { return fn.apply(L3, args); }
    catch (e) { broken.add(k); console.warn(`[endgame3d] levels3d/${L3.id}.js ${hook}() threw; skipping it from now on:`, e); return undefined; }
  }

  // ---------------------------------------------------------------------------------------------- level scenery

  // Built once per map by its level module and kept (a few of them) so going back to a level costs nothing:
  // entry = { key, m, L3, group (everything), tile (the chunked static scenery, drawn once per wrap lap in view),
  // tiles [tile, copies…], ground, ctx, epoch, used }
  const levelsG = new THREE.Group(); scene.add(levelsG);
  const levelCache = new Map(), mapIds = new WeakMap();
  let mapSeq = 0, useTick = 0;
  const tallOf = new WeakMap(), cardSway = new Map();   // (real look: leaf-card materials → their swaying copies)
  const swayByStyle = { brass: new Map(), dust: new Map(), storm: new Map(), choir: new Map(), sugar: new Map(), ashen: new Map(), moonrise: new Map(), storybook: new Map() };      // a model's material → its copy that bends in the wind
  const tuftGeo = {};
  let tuftMat = null;
  const levelKey = (m, L3) => {
    const own = L3.cacheKey ? safe(L3, 'cacheKey', m) : null;
    if (own != null) return L3.id + '|' + own;
    // (a patrol map is made from its seed alone; any other map was built by the rules for one game: it is itself)
    if (m.mode === 'patrol' && m.seed != null) return `${L3.id}|${m.n}|${m.seed}|${m.plain ? 1 : 0}`;
    let id = mapIds.get(m);
    if (!id) mapIds.set(m, id = ++mapSeq);
    return L3.id + '|#' + id;
  };

  function acquireLevel(m, g = null) {
    const L3 = level3dFor(m), key = levelKey(m, L3);
    let e = levelCache.get(key);
    if (e && (e.epoch !== registry.epoch || e.L3 !== L3)) { dropLevel(e); e = null; }
    if (!e) {
      e = buildLevel(m, L3, key, g);
      levelCache.set(key, e);
      // (the least recently shown goes when there are too many)
      while (levelCache.size > MAX_LEVELS) {
        let old = null;
        for (const o of levelCache.values()) if (o !== e && !slots.some(S => S.level === o) && (!old || o.used < old.used)) old = o;
        if (!old) break;
        dropLevel(old);
      }
    }
    e.used = ++useTick;
    return e;
  }
  function dropLevel(e) {
    levelCache.delete(e.key);
    levelsG.remove(e.group);
    safe(e.L3, 'dispose', e.ctx);
    e.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    // (the ground's material is NOT disposed: that would throw its shader program away, and the next map of this
    // level would compile it again, a long stall at every attract cut. Its textures are.)
    if (e.ground) e.ground.geometry.dispose();
    for (const t of e.textures) t.dispose();
    for (const S of slots) if (S.level === e) { S.level = null; S.levelFor = null; }
  }

  // the model a scenery name stands for: env or props GLB object, else a placeholder, else a box of the given size
  const phBoxes = new Map();
  const flatOf = new WeakMap(), _box = new THREE.Box3(), FLAT = 1.6;

  // Static scenery, one draw a model: a GLB object comes as one mesh per material (a tree is bark and leaves, a house
  // five to eleven of them), and each would be its own instanced draw in every chunk, in the picture and again in the
  // shadow pass. The plain ones (the shared toon material: no texture, no glow, opaque) are folded into a single
  // geometry whose vertex colours carry the material colours (times COLOR_0), drawn with one white toon material:
  // the same picture. Anything else (a lit window, a material a level has changed) stays a mesh of its own. Not used
  // for a batch whose placements map materials (opts.material: swaying leaves, tinted rows): those keep their meshes.
  // A heavy batch is cut up by where its copies stand. Level modules like big chunks (every chunk costs each of its
  // models a draw), but then a whole wood or a whole town is one draw that is never off screen: half a million
  // triangles a frame, and again in the shadow pass. So a batch of more than SPLIT_TRIS triangles is halved along its
  // longer side until its pieces are under that (or down to a few copies); each piece has its own bounds and is
  // dropped when it is out of the picture, or out of the shadow box. Light batches stay whole: no draw is added
  // for them.
  const SPLIT_TRIS = 36000, SPLIT_MIN = 4;
  const trisOf = new WeakMap();
  const modelTris = root => {
    let n = trisOf.get(root);
    if (n === undefined) { n = 0; root.traverse(o => { if (o.isMesh && !o.userData.outline) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); trisOf.set(root, n); }
    return n;
  };
  function splitList(list, tris, out = []) {
    if (list.length * tris <= SPLIT_TRIS || list.length < SPLIT_MIN * 2) { out.push(list); return out; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const t of list) { if (t.x < x0) x0 = t.x; if (t.x > x1) x1 = t.x; if (t.y < y0) y0 = t.y; if (t.y > y1) y1 = t.y; }
    const ax = x1 - x0 >= y1 - y0 ? 'x' : 'y', sorted = [...list].sort((a, b) => a[ax] - b[ax]), h = sorted.length >> 1;
    splitList(sorted.slice(0, h), tris, out); splitList(sorted.slice(h), tris, out);
    return out;
  }
  const bakedByStyle = { brass: new WeakMap(), dust: new WeakMap(), storm: new WeakMap(), choir: new WeakMap(), sugar: new WeakMap(), ashen: new WeakMap(), moonrise: new WeakMap(), storybook: new WeakMap() }, bakedMats = new Map();
  const _m4 = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v3 = new THREE.Vector3();
  function bakedScenery(root) {
    const bakedOf = bakedByStyle[artStyle];
    let out = bakedOf.get(root);
    if (out !== undefined) return out;
    out = root;
    try {
      root.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const plain = new Map(), rest = [];
      let total = 0;
      root.traverse(o => {
        if (!o.isMesh || o.userData.outline) return;
        total++;
        const m = o.material, ga = o.geometry?.attributes;
        const ok = m && !Array.isArray(m) && isPlainWorldMat(m) && !m.map && !m.transparent && !m.alphaTest && m.opacity >= 1 && !(m.emissive && m.emissive.getHex())
          && ga?.position && ga.normal && !o.isSkinnedMesh && !o.isInstancedMesh && !o.morphTargetInfluences?.length;
        if (!ok) { rest.push(o); return; }
        let l = plain.get(m.side); if (!l) plain.set(m.side, l = []); l.push(o);
      });
      let folded = 0;
      for (const l of plain.values()) if (l.length > 1) folded += l.length;
      if (folded) {
        out = new THREE.Group(); out.name = root.name;
        const copy = o => { const c = new THREE.Mesh(o.geometry, o.material); _m4.multiplyMatrices(inv, o.matrixWorld).decompose(c.position, c.quaternion, c.scale); c.name = o.name; c.userData = o.userData; out.add(c); };
        for (const o of rest) copy(o);
        for (const [side, l] of plain) {
          if (l.length < 2) { copy(l[0]); continue; }
          const geos = l.map(o => {
            const src = o.geometry, sp = src.attributes.position, sn = src.attributes.normal, sc = src.attributes.color, n = sp.count, mc = o.material.color;
            _m4.multiplyMatrices(inv, o.matrixWorld); _n3.getNormalMatrix(_m4);
            const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colr = new Float32Array(n * 3);
            for (let i = 0; i < n; i++) {
              _v3.fromBufferAttribute(sp, i).applyMatrix4(_m4); pos[i * 3] = _v3.x; pos[i * 3 + 1] = _v3.y; pos[i * 3 + 2] = _v3.z;
              _v3.fromBufferAttribute(sn, i).applyMatrix3(_n3).normalize(); nor[i * 3] = _v3.x; nor[i * 3 + 1] = _v3.y; nor[i * 3 + 2] = _v3.z;
              const vc = sc && o.material.vertexColors;
              colr[i * 3] = (vc ? sc.getX(i) : 1) * mc.r; colr[i * 3 + 1] = (vc ? sc.getY(i) : 1) * mc.g; colr[i * 3 + 2] = (vc ? sc.getZ(i) : 1) * mc.b;
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
            g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
            if (REAL) g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(n).fill(o.material.userData.surf | 0), 1));
            const idx = src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i);
            g.setIndex(idx);
            return g;
          });
          const geo = mergeGeometries(geos, false);
          if (!geo) throw new Error('merge failed');
          for (const g of geos) g.dispose();
          let mat = bakedMats.get(side);
          if (!mat) bakedMats.set(side, mat = toon({ color: col('#ffffff'), vertexColors: true, side, vsurf: true }));
          const mesh = new THREE.Mesh(geo, mat); mesh.name = (root.name || 'model') + ':baked';
          out.add(mesh);
        }
        out.updateMatrixWorld(true);
      }
    } catch (e) { console.warn('[endgame3d] could not fold a scenery model; drawing it as it is', root.name, e?.message || e); out = root; }
    bakedOf.set(root, out);
    return out;
  }
  function sceneryModel(name, ph) {
    const got = models.env[name]?.scene || models.props[name]?.scene || envPlaceholder(name);
    if (got || !ph) return got;
    const k = name + '|' + ph.join(',');
    if (!phBoxes.has(k)) {
      const root = new THREE.Group(), [w, h, d, c] = ph;
      part(root, box(), toon({ color: col(c || '#9a8f7a') }), [0, h / 2, 0], [w, h, d]);
      phBoxes.set(k, root);
    }
    return phBoxes.get(k);
  }

  function buildLevel(m, L3, key, g0 = null) {
    const t0 = performance.now();
    gov.hold(1200);   // (a level being built, and its first frame's compiles, are not the frame rate)
    const group = new THREE.Group(), tile = new THREE.Group();
    group.add(tile);
    const e = { key, m, L3, group, tile, tiles: [tile], ground: null, ctx: null, epoch: registry.epoch, used: 0, wrapW: m.wrapW || 0, wrapH: m.wrapH || 0, textures: [] };
    const CH = L3.chunk || 256;
    const batches = new Map(), tufts = [], groupMats = new Map(), groupMap = new Map(), per = new WeakMap();
    const PLACE0 = {}, NONE = [];
    const ctx = e.ctx = {
      // what a module may need without importing the engine
      THREE, models, toon, patchWorld, cloneMat, sway, instanceModel, hash, PAL, quality, SHARED, W, H,
      kit: KIT,
      m, group, tile, state: {},
      has: name => !!(models.env[name] || models.props[name]),
      model: (name, ph) => sceneryModel(name, ph),
      // static scenery: one more copy of a model (flushed into chunked instanced batches after decorate)
      place(name, t, o = PLACE0) {
        const k = name + '|' + (o.group || '') + '|' + (o.shadows === false ? 0 : 1) + '|' + (o.key || '');
        let b = batches.get(k);
        if (!b) batches.set(k, b = { name, o, list: [] });
        b.list.push(t);
      },
      // an object of the module's own (tiled: it repeats with the wrap, like placed scenery)
      add(obj, o = {}) { (o.tiled === false ? group : tile).add(obj); return obj; },
      // grass
      tuft(t) { tufts.push(t); },
      scatterGrass(density, o = {}) {
        const rate = (o.rate ?? 0.037) * (quality === 'low' ? 0.5 : 1), cell = 1 / Math.sqrt(rate);
        const x0 = e.wrapW ? 0 : -(o.side ?? 70), x1 = e.wrapW || m.w + (o.side ?? 70);
        const y0 = e.wrapH ? 0 : -(o.top ?? 140), y1 = e.wrapH || m.h + (o.bottom ?? 70);
        for (let cy = Math.floor(y0 / cell); cy * cell < y1; cy++) for (let cx = Math.floor(x0 / cell); cx * cell < x1; cx++) {
          const x = (cx + hash(cx, cy * 7 + 1)) * cell, y = (cy + hash(cx + 31, cy)) * cell;
          if (x < x0 || x >= x1 || y < y0 || y >= y1) continue;
          const d = density(x, y, m);
          if (!(d > 0) || hash(cx * 3 + 7, cy * 5 + 3) >= d) continue;
          tufts.push({ x, y, rot: hash(cx, cy + 99) * TAU, s: (o.size ?? 1) * (0.7 + hash(cx + 57, cy) * 0.7) });
        }
      },
      // the materials made by place(..., { group, material }) for a group (to animate them in under())
      materials: g => groupMats.get(g) || NONE,
      // a scratch object per game, for a module's per-game state (camera easing and the like)
      per(g) { let o = per.get(g); if (!o) per.set(g, o = {}); return o; },
      // a texture baked from a function of world px, for a ground shader: fn(x, y) → [r, g, b, a] in 0..1
      mask(fn, o = {}) {
        const cell = o.cell || 2, w = Math.ceil((o.w || m.w) / cell), h = Math.ceil((o.h || m.h) / cell), data = new Uint8Array(w * h * 4);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const v = fn((i + 0.5) * cell, (j + 0.5) * cell) || NONE;
          for (let k = 0; k < 4; k++) data[(j * w + i) * 4 + k] = clamp(Math.round((v[k] ?? 0) * 255), 0, 255);
        }
        const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
        tex.magFilter = tex.minFilter = THREE.LinearFilter;
        tex.wrapS = e.wrapW ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; tex.wrapT = e.wrapH ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        e.textures.push(tex);
        return tex;
      },
      // set every frame before under(), over() and camera(): the game, the view options, a wall clock, the glow
      // point adder, the effect layers, the camera, world → overlay px, the ground the camera sees
      // (g is also there while the level is built: the game that first showed this map, so ground(), decorate() and
      // grass() can read g.props and the like. A built level may be shared by another game on the same map.)
      g: g0, view: null, clock: 0, glow: null, fx: null, camera: null, project: null, seen: { x0: 0, y0: 0, x1: 0, y1: 0 },
    };

    // the ground: one plane under the whole map and well beyond it, painted by the module's shader block
    {
      const spec = safe(L3, 'ground', m, ctx) || safe(level3dFor('generic'), 'ground', m, ctx);
      let mat;
      if (spec?.isMaterial) mat = spec;
      else {
        const P = { ...(realm ? realm.sky : sugar ? sugarSky : ashen ? ashSky : moonrise ? NIGHT : DAY), ...(L3.palette || {}) };
        mat = toon({ color: col('#ffffff'), surf: SURF.ground });
        patchWorld(mat, {
          ground: true,
          // (programKey: for a shader text shared by several levels, so it is compiled once for all of them)
          key: (spec?.programKey || 'ground-' + L3.id + '-' + (spec?.key || '')) + (spec?.fade === false ? '-nofade' : ''),
          paving: ({ fen: 0, forest: .23, clearing: .94 })[L3.id],
          setts: ({ fen: 0, forest: .3, farms: .28, village: .56, wall: .66, clearing: .86, castle: .86, city: 1 })[L3.id],
          uniforms: { ...(spec?.uniforms || {}), uEgMap: { value: new THREE.Vector4(m.w, m.h, e.wrapW ? 0 : 1, e.wrapH ? 0 : 1) }, uEgBeyond: { value: col(P.beyond) } },
          vertexHead: spec?.vertexHead, vertexBegin: spec?.vertexBegin, light: spec?.light,
          fragmentHead: `uniform vec4 uEgMap; uniform vec3 uEgBeyond;\n${spec?.fragmentHead || ''}`,
          color: /* glsl */`{
            vec2 p = vEgWorld.xz;
            vec3 c = diffuseColor.rgb;
            ${spec?.color || ''}
            // past the map the ground sinks into forest floor (not along an axis that wraps: there is no edge).
            // A block that paints its own country past the edges returns fade: false.
            ${spec?.fade === false ? '' : `float egOut = max(uEgMap.z > 0.5 ? max(-p.x - 4.0, p.x - uEgMap.x - 4.0) : -1e4, uEgMap.w > 0.5 ? max(-p.y - 4.0, p.y - uEgMap.y - 4.0) : -1e4);
            c = mix(c, uEgBeyond, smoothstep(0.0, 70.0, egOut) * 0.85);`}
            diffuseColor.rgb = c;
          }`,
        });
      }
      const ground = e.ground = new THREE.Mesh(new THREE.PlaneGeometry(m.w + 3200, m.h + 2600, 1, 1), mat);
      ground.rotation.x = -Math.PI / 2; ground.position.set(m.w / 2, 0, m.h / 2);
      ground.receiveShadow = true; ground.frustumCulled = false;
      group.add(ground);
    }

    safe(L3, 'decorate', m, ctx);
    safe(L3, 'grass', m, ctx);
    // the real look's sward: each tuft a level asked for becomes a small stand of them (thinner, closer, of uneven
    // height), so the ground reads as grass and not as tufts on paint
    if (REAL && tufts.length) {
      const more = [];
      for (let i = 0; i < tufts.length; i++) {
        const t = tufts[i];
        for (let k = 1; k < REAL_GRASS; k++) {
          const a = hash(i * 7 + k, 13) * TAU, r = 0.8 + hash(i * 3 + k, 29) * 2.6;
          more.push({ x: t.x + Math.cos(a) * r, y: t.y + Math.sin(a) * r, rot: hash(i + k * 11, 5) * TAU, s: (t.s ?? 1) * (0.55 + hash(i * 5 + k, 41) * 0.55) });
        }
      }
      for (const t of more) tufts.push(t);
    }

    // ---- flush: every placement into an InstancedMesh per chunk and per mesh of its model, each with its own
    // bounds, so the renderer's frustum test drops whole chunks that are off screen (and out of the shadow box)
    const chunks = new Map();
    const chunkOf = (x, y) => {
      const k = Math.floor(x / CH + 0.5) + ',' + Math.floor(y / CH + 0.5);   // (chunk 0,0 is centred on the origin)
      let c = chunks.get(k);
      if (!c) { c = new THREE.Group(); c.name = 'chunk ' + k; chunks.set(k, c); tile.add(c); }
      return c;
    };
    const wrapT = t => (e.wrapW || e.wrapH) ? { ...t, x: e.wrapW ? mod(t.x, e.wrapW) : t.x, y: e.wrapH ? mod(t.y, e.wrapH) : t.y } : t;
    const bucket = list => {
      const by = new Map();
      for (const t0 of list) { const t = wrapT(t0), c = chunkOf(t.x, t.y); let l = by.get(c); if (!l) by.set(c, l = []); l.push(t); }
      return by;
    };
    const missing = new Set();
    let flats = 0, pieces = 0;
    for (const b of batches.values()) {
      const root = sceneryModel(b.name, b.o.ph);
      if (!root) { missing.add(b.name); continue; }
      const gk = b.o.group || b;
      let remap = groupMap.get(gk);
      if (!remap) groupMap.set(gk, remap = new Map());
      const mapMat = src => {
        if (!b.o.material) return src;
        let mt = remap.get(src);
        if (!mt) {
          remap.set(src, mt = b.o.material(src) || src);
          if (b.o.group) { let l = groupMats.get(b.o.group); if (!l) groupMats.set(b.o.group, l = []); l.push(mt); }
        }
        return mt;
      };
      // (a thing that lies flat on the ground, a flower bed, a flagstone, a rug of leaves, throws no shadow worth a
      // second draw: under FLAT px tall at its biggest, it does not go in the shadow pass)
      let casts = b.o.shadows !== false;
      if (casts) {
        let top = flatOf.get(root);
        if (top === undefined) { _box.setFromObject(root); flatOf.set(root, top = _box.isEmpty() ? 0 : _box.max.y); }
        let k = 0;
        for (const t of b.list) k = Math.max(k, t.sy ?? t.s ?? 1);
        if (top * k < FLAT) { casts = false; flats++; }
      }
      const drawn = b.o.material ? root : bakedScenery(root);
      const each = modelTris(drawn);
      for (const [chunk, whole] of bucket(b.list)) for (const list of splitList(whole, each)) {
        pieces++;
        const g3 = instanceModel(drawn, list, { shadows: casts });
        const ims = [...g3.children];
        for (const im of ims) {
          if (b.o.material) im.material = Array.isArray(im.material) ? im.material.map(mapMat) : mapMat(im.material);
          // (the real look: crowns built of leaf cards move in the wind in every level, the top of the tree the most)
          if (REAL && !Array.isArray(im.material) && !im.material.userData?.swayed && /^leaf_card/.test(im.material.userData?.role || im.material.name || '')) {
            let top = tallOf.get(root);
            if (top === undefined) { _box.setFromObject(root); tallOf.set(root, top = _box.isEmpty() ? 4 : _box.max.y); }
            const hgt = Math.max(4, Math.round(top / 4) * 4), key = im.material.uuid + ':' + hgt;
            let sm = cardSway.get(key);
            if (!sm) cardSway.set(key, sm = sway(cloneMat(im.material), hgt));
            im.material = sm;
          }
          if (b.o.outline && !REAL) {
            const ol = new THREE.InstancedMesh(im.geometry, b.o.outline, im.count);
            ol.instanceMatrix = im.instanceMatrix; ol.boundingSphere = im.boundingSphere;
            ol.userData.outline = true; ol.castShadow = false; ol.receiveShadow = false;
            g3.add(ol);
          }
        }
        chunk.add(g3);
      }
    }
    // (a level shown before its files have landed is built again when they do: nothing to report yet)
    if (missing.size && filesReady(L3.assets || [])) console.warn(`[endgame3d] levels3d/${L3.id}.js placed models that are not loaded (nothing drawn for them):`, [...missing].join(', '));
    // grass: the env tufts (three shapes, by turns), bent by the wind; a five-blade stand-in without env.glb
    if (tufts.length) {
      tufts.forEach((t, i) => { t.i = i; });
      for (const [chunk, whole] of bucket(tufts)) for (const list0 of splitList(whole, 67)) {
        // (in a scattered order, so drawing only the first n of a batch thins the grass evenly: see thinGrass)
        const list = list0.map(t => [hash(Math.round(t.x * 7.3) + 11, Math.round(t.y * 5.1) + 3), t]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
        if (!models.env.grass_tuft_1) {
          const im = new THREE.InstancedMesh(tuftGeo[artStyle] ||= grassGeo(), tuftMat ||= grassMaterial(), list.length);
          const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
          list.forEach((t, i) => { q.setFromAxisAngle(up, t.rot); m4.compose(new THREE.Vector3(t.x, 0, t.y), q, new THREE.Vector3(t.s, t.s, t.s)); im.setMatrixAt(i, m4); });
          im.receiveShadow = true;
          im.userData = { full: list.length };
          chunk.add(im);
          continue;
        }
        for (let v = 1; v <= 3; v++) {
          const rec = models.env['grass_tuft_' + v];
          const sub = rec && list.filter(t => t.i % 3 === v - 1);
          if (!sub?.length) continue;
          const g3 = instanceModel(rec.scene, sub, { shadows: false });
          const swayed = swayByStyle[artStyle];
          g3.traverse(o => { if (o.isMesh) { if (!swayed.has(o.material)) swayed.set(o.material, sway(cloneMat(o.material), 2.2)); o.material = swayed.get(o.material); o.userData = { full: o.count }; } });
          chunk.add(g3);
        }
      }
    }
    e.counts = { chunks: chunks.size, batches: batches.size, placed: [...batches.values()].reduce((n, b) => n + b.list.length, 0), tufts: tufts.length, flat: flats, pieces, buildMs: Math.round(performance.now() - t0) };
    thinGrass(e);
    levelsG.add(group);
    return e;
  }
  // the share of the scattered grass that is drawn at the tier in force (of what this build scattered)
  function thinGrass(e) {
    const k = Math.min(1, Q.T.grass / GRASS_BUILT);
    e.group.traverse(o => { if (o.isInstancedMesh && o.userData.full) o.count = Math.max(1, Math.ceil(o.userData.full * k)); });
  }

  // a second (third…) drawing of the chunked scenery for a wrapping map: the same instance buffers at another lap
  function cloneTile(node) {
    let c;
    if (node.isInstancedMesh) {
      c = new THREE.InstancedMesh(node.geometry, node.material, 1);
      c.instanceMatrix = node.instanceMatrix; c.instanceColor = node.instanceColor; c.count = node.count;
      if (!node.boundingSphere) node.computeBoundingSphere();
      c.boundingSphere = node.boundingSphere; c.boundingBox = node.boundingBox;
    } else if (node.isMesh) c = new THREE.Mesh(node.geometry, node.material);
    else c = new THREE.Group();
    c.name = node.name; c.position.copy(node.position); c.quaternion.copy(node.quaternion); c.scale.copy(node.scale);
    c.castShadow = node.castShadow; c.receiveShadow = node.receiveShadow; c.frustumCulled = node.frustumCulled;
    c.renderOrder = node.renderOrder; c.visible = node.visible; c.userData = node.userData;
    for (const ch of node.children) c.add(cloneTile(ch));
    return c;
  }
  // puts the level under the camera: the ground follows along a wrapping axis, the scenery is drawn at every lap the
  // camera can see
  function placeLevel(e, cam, seen) {
    e.ground.position.set(e.wrapW ? cam.x : e.m.w / 2, 0, e.wrapH ? cam.z : e.m.h / 2);
    if (!e.wrapW && !e.wrapH) return;
    const pad = 80;
    const range = (a, b, wrap, at) => {
      if (!wrap) return [0, 0];
      // (never more than three laps an axis, the ones round the camera)
      const kc = Math.floor(at / wrap);
      return [Math.max(Math.floor((a - pad) / wrap), kc - 1), Math.min(Math.floor((b + pad) / wrap), kc + 1)];
    };
    const [x0, x1] = range(seen.x0, seen.x1, e.wrapW, cam.x), [y0, y1] = range(seen.y0, seen.y1, e.wrapH, cam.z);
    let n = 0;
    for (let ky = y0; ky <= y1; ky++) for (let kx = x0; kx <= x1; kx++) {
      if (!e.tiles[n]) { e.tiles[n] = cloneTile(e.tile); e.group.add(e.tiles[n]); }
      const tl = e.tiles[n++];
      tl.visible = true; tl.position.set(kx * e.wrapW, 0, ky * e.wrapH);
    }
    for (let i = n; i < e.tiles.length; i++) e.tiles[i].visible = false;
  }

  // ---------------------------------------------------------------------------------------------- frozen bodies

  // A body is a skinned copy of its hero for as long as its death clip runs; after that it never moves again, and
  // a raid leaves dozens. So the last frame of each class's death is baked once into a plain geometry (skinned on
  // the CPU, eyes shut, colours drained as tintView's dead option would: vertex colours carry it all), and every
  // body of that class that has finished falling is one instance of it: no skeleton, no mixer, one draw a class.
  // corpsePose(cls, k) → { geo, dur } or null (no model, no death clip, or the shared hero.glb body).
  //
  // The same for the living who are doing nothing: a guard far from the fight, standing at his post in a crowd, is an
  // instance of the first frame of his class's idle clip (corpsePose(cls, k, tint): in his own colours, eyes open)
  // until he moves, is hit or the boss comes near (syncUnits). A garrison of a hundred is then ten draws.
  const poses = new Map();
  let corpseMat = null, stillMat = null;
  function corpsePose(cls, k, alive = null) {
    const pk = (alive ? 'still:' : '') + cls;
    let e = poses.get(pk);
    if (e && e.epoch === registry.epoch) return e.pose;
    let pose = null;
    try {
      const rec = CLASS[cls]?.pet ? models.pet[cls] : cls === 'rider' ? models.rider : models.hero[cls];
      const clip = alive ? 'idle' : 'death';
      const inst = rec && instantiate(rec, alive ? { tint: alive } : { prefix: cls });
      if (inst?.has(clip)) {
        inst.play(clip, { loop: false, fade: 0 });
        const dur = inst.cur.getClip().duration;
        inst.cur.time = alive ? 0 : dur - 0.001; inst.mixer.update(0);
        if (!alive) closeEyes(inst.scene);
        inst.scene.scale.multiplyScalar(k);
        inst.scene.updateMatrixWorld(true);
        const geos = [], DEADEYE = new Set(['eye', 'eye_hi', 'glow', 'glint', 'sclera']), INK = col('#1a1410');
        const p = new THREE.Vector3(), q = new THREE.Vector3(), acc = new THREE.Vector3(), nacc = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Matrix4();
        inst.scene.traverse(o => {
          if (!o.isSkinnedMesh || o.userData.outline || !o.visible) return;
          o.skeleton.update();
          const src = o.geometry, sp = src.attributes.position, sn = src.attributes.normal, sc = src.attributes.color, si = src.attributes.skinIndex, sw = src.attributes.skinWeight;
          const n = sp.count, bm = o.skeleton.boneMatrices;
          X.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse);
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colr = new Float32Array(n * 3).fill(1);
          // each vertex's material colour, drained as a body's is
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          const idx = src.index ? src.index.array : null, cnt = idx ? idx.length : n;
          const groups = src.groups.length ? src.groups : [{ start: 0, count: cnt, materialIndex: 0 }];
          for (const gr of groups) {
            const m = mats[gr.materialIndex] || mats[0], role = m.userData.role, c = m.color.clone();
            if (role !== 'body' && !alive) { if (DEADEYE.has(role)) c.copy(INK); else deadColor(c); }
            for (let j = gr.start; j < Math.min(cnt, gr.start + gr.count); j++) { const v = idx ? idx[j] : j; colr[v * 3] = c.r; colr[v * 3 + 1] = c.g; colr[v * 3 + 2] = c.b; }
          }
          for (let i = 0; i < n; i++) {
            p.fromBufferAttribute(sp, i).applyMatrix4(o.bindMatrix); q.fromBufferAttribute(sn, i).transformDirection(o.bindMatrix);
            acc.set(0, 0, 0); nacc.set(0, 0, 0);
            for (let j = 0; j < 4; j++) {
              const w = sw.getComponent(i, j);
              if (!w) continue;
              M.fromArray(bm, si.getComponent(i, j) * 16);
              acc.addScaledVector(_v3.copy(p).applyMatrix4(M), w); nacc.addScaledVector(_v3.copy(q).transformDirection(M), w);
            }
            acc.applyMatrix4(X); nacc.transformDirection(X);
            pos[i * 3] = acc.x; pos[i * 3 + 1] = acc.y; pos[i * 3 + 2] = acc.z;
            nor[i * 3] = nacc.x; nor[i * 3 + 1] = nacc.y; nor[i * 3 + 2] = nacc.z;
            if (sc) { colr[i * 3] *= sc.getX(i); colr[i * 3 + 1] *= sc.getY(i); colr[i * 3 + 2] *= sc.getZ(i); }
          }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
          g.setIndex(idx ? Array.from(idx) : Array.from({ length: n }, (_, i) => i));
          geos.push(g);
        });
        const geo = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
        if (geo) pose = { geo, dur };
      }
    } catch (e2) { console.warn('[endgame3d] could not freeze the body of', cls, e2?.message || e2); pose = null; }
    poses.set(pk, { epoch: registry.epoch, pose });
    return pose;
  }
  const stillMaterial = () => stillMat ||= toon({ color: col('#ffffff'), vertexColors: true, side: THREE.DoubleSide });
  // (bodies are a little see-through, as the skinned ones are; iAlpha is each one's own fade)
  function corpseMaterial() {
    // (forceSinglePass: a see-through two-sided material is otherwise drawn twice, backs then fronts)
    return corpseMat ||= patchWorld(toon({ color: col('#ffffff'), vertexColors: true, side: THREE.DoubleSide, transparent: true, forceSinglePass: true }), {
      key: '-corpse', vertexHead: 'attribute float iAlpha; varying float vIA;', vertexBegin: 'vIA = iAlpha;', fragmentHead: 'varying float vIA;', color: 'diffuseColor.a *= vIA;',
    });
  }

  // ---------------------------------------------------------------------------------------------- game states

  // Everything the renderer keeps for one game (its views of units, its boss, its effects, its camera, which level
  // it stands in) is a state, found by the game object. A few are kept; a new game takes the one least recently drawn.
  const states = new WeakMap(), slots = [];
  // views nobody is using, by kind, shared by all states: a new game's heroes are the last game's, re-dressed
  const freeViews = new Map();
  let freeEpoch = 0;
  const freeOf = kind => { let l = freeViews.get(kind); if (!l) freeViews.set(kind, l = []); return l; };
  let viewportH = 1;      // the height in device px of what is being drawn (the canvas, or a renderTo viewport)
  // (fx3d sizes its points from renderer.domElement.height: it is given this stand-in, which answers for the viewport)
  const fxRenderer = Object.create(renderer, { domElement: { get: () => ({ height: viewportH, width: renderer.domElement.width }) } });

  function makeState() {
    const root = new THREE.Group(); scene.add(root);
    const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 5, 6000);
    camera.layers.enable(1);   // (layer 1: the outlines of everyone but the boss; off at the lowest tier)
    // layers: actors and effects (synced per frame)
    const actors = new THREE.Group(); root.add(actors);
    const effects = new THREE.Group(); root.add(effects);
    const glow = glowPoints(2400); effects.add(glow.obj);
    // every body's pool of blood in one instanced draw, each with its own alpha (there can be dozens of bodies)
    const BLOOD_CAP = 256;
    const bloodGeo = new THREE.PlaneGeometry(2, 2);
    const bloodA = new THREE.InstancedBufferAttribute(new Float32Array(BLOOD_CAP), 1);
    bloodA.setUsage(THREE.DynamicDrawUsage); bloodGeo.setAttribute('iAlpha', bloodA);
    const bloodMat = new THREE.MeshBasicMaterial({ color: '#8f1e19', map: splatTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    bloodMat.customProgramCacheKey = () => 'eg-blood';
    bloodMat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float iAlpha; varying float vIA;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIA = iAlpha;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIA;')
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vIA;');
    };
    const bloods = new THREE.InstancedMesh(bloodGeo, bloodMat, BLOOD_CAP);
    bloods.count = 0; bloods.frustumCulled = false; bloods.castShadow = bloods.receiveShadow = false;
    bloods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    effects.add(bloods);
    const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _be = new THREE.Euler(0, 0, 0, 'YXZ'), _bp = new THREE.Vector3(), _bs = new THREE.Vector3();
    // a soft dark spot under everyone whose real shadow the crowd rule has taken away: all of them in one draw
    const BLOB_CAP = 200;
    const blobs = new THREE.InstancedMesh(geo('blobDisc', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
      new THREE.MeshBasicMaterial({ color: '#10160c', map: blobTexture(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), BLOB_CAP);
    blobs.count = 0; blobs.frustumCulled = false; blobs.castShadow = blobs.receiveShadow = false; blobs.renderOrder = 1;
    blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    effects.add(blobs);
    let nBlob = 0;

    // ---------------------------------------------------------------------------------------------- views of things

    // a pool per kind of thing: obj → view, made on first sight, dropped when it leaves the state
    const pools = new Map();
    let frame = 0;
    function view(obj, kind, make) {
      let p = pools.get(kind);
      if (!p) pools.set(kind, p = { map: new Map(), free: freeOf(kind) });
      let v = p.map.get(obj);
      if (!v) {
        v = p.free.pop() || make();
        v.fresh = true;
        p.map.set(obj, v);
        actors.add(v.root);
      }
      v.f = frame;
      v.root.visible = true;
      return v;
    }
    function sweep() {
      for (const [, p] of pools) for (const [o, v] of p.map) if (v.f !== frame) { actors.remove(v.root); p.map.delete(o); v.st = null; if (p.free.length < 120) p.free.push(v); }
    }
    function clearViews() {
      for (const [, p] of pools) for (const [, v] of p.map) actors.remove(v.root);
      pools.clear();
      boss.reset();
    }

    // ---------------------------------------------------------------------------------------------- per-frame sync

    let telegraphV = null, roarRing = null, markerRing = null, beamV = null, curG = null;
    const stats = {};
    const count = k => { stats[k] = (stats[k] || 0) + 1; };
    const tmp = new THREE.Vector3();
    const boss = createBoss3D({ THREE, models, PAL, kit: KIT, actors, glow, count, hooks, fromModel, tintView, animate, track });

    // A hero is three draws: body, outline, shadow. A garrison of a hundred (the Castle) is far over what the frame
    // can carry, so: whoever stands outside what the camera sees is not drawn at all (nor animated); in a crowd (over
    // LOD_CROWD on the map) those further than LOD_NEAR px from the boss lose their outline, and in a big crowd those
    // further than LOD_FAR their cast shadow too (posted guards at 0.6 of both). Up close, where the fight is, nothing changes.
    const LOD_CROWD = 36, LOD_BIG = 60, LOD_NEAR = 120, LOD_FAR = 190;
    const _dist = new Float32Array(512);
    function lod(v, outline, shadow) {
      if (v.placeholder || !v.inst) return;
      const key = (outline ? 1 : 0) + (shadow ? 2 : 0);
      if ((v.lodKey ?? 3) === key) return;
      v.lodKey = key;
      v.inst.scene.traverse(o => { if (!o.isMesh) return; if (o.userData.outline) o.visible = outline; else o.castShadow = shadow; });
    }
    // The rules drop whoever runs from the fight, the quiet man too, a few steps outside the 2D window. Here they can
    // be seen further than that, so the picture keeps them running the way they were going, and they fade with their
    // distance from the camera. Only looks: the rules know nothing of them (each is a copy of the one who left).
    const runners = new Map(), goers = new Map(), RUN_CAP = 48;
    let runMap = null, runT = 0;
    const hand = (kind, from, to) => { const p = pools.get(kind), v = p?.map.get(from); if (v) { p.map.delete(from); p.map.set(to, v); } };
    function syncRunners(g) {
      const d = clamp((g.t || 0) - runT, 0, 0.25);
      runT = g.t || 0;
      if (runMap !== g.map) { runMap = g.map; runners.clear(); goers.clear(); }
      const on = new Set(g.units);
      for (const [u, w] of goers) {
        if (on.has(u) && !u.gone) continue;
        goers.delete(u);
        if (u.dead || !u.gone || runners.size >= RUN_CAP || g.map.wrapW || g.map.wrapH) continue;
        const pace = clamp(Math.hypot(w.vx, w.vy), 14, 80), a = Math.hypot(w.vx, w.vy) > 1 ? Math.atan2(w.vy, w.vx) : Math.atan2(u.y - g.boss.y, u.x - g.boss.x);
        const r = { ...u, gone: false, moving: true, hit: 0, stun: 0, root: 0, fear: 0, burn: null, cast: 0, run: { vx: Math.cos(a) * pace, vy: Math.sin(a) * pace, a: 1 } };
        if (u.role === 'rider') {
          if (!u.horse) continue;
          r.horse = { ...u.horse, face: a }; r.mounted = true;
          hand('rider', u, r); hand('horse', u.horse, r.horse);
        } else hand((CLASS[u.cls]?.pet ? 'pet:' : 'hero:') + u.cls, u, r);
        runners.set(u, r);
      }
      for (const u of g.units) {
        if (u.gone || u.dead || (u.state !== 'flee' && u.state !== 'leave')) { if (goers.has(u)) goers.delete(u); continue; }
        const w = goers.get(u);
        if (!w) goers.set(u, { x: u.x, y: u.y, vx: 0, vy: 0 });
        else if (d > 0) { const k = Math.min(1, d * 12); w.vx += ((u.x - w.x) / d - w.vx) * k; w.vy += ((u.y - w.y) / d - w.vy) * k; w.x = u.x; w.y = u.y; }
      }
      // (from above, distance counts from the middle of the picture: the camera itself hangs far off. Whoever has run out
      // of the picture there is dropped; in first and third person the boss may turn round and see them still)
      const pv = S.persp, b = g.boss, c = camera.position, base = pv ? 0 : Math.hypot(c.x - b.x, c.y, c.z - b.y), sn = S.seen;
      for (const [u, r] of runners) {
        r.x += r.run.vx * d; r.y += r.run.vy * d; r.walk = (r.walk || 0) + Math.hypot(r.run.vx, r.run.vy) * d;
        if (r.horse) { r.horse.x = r.x; r.horse.y = r.y; r.horse.walk = (r.horse.walk || 0) + Math.hypot(r.run.vx, r.run.vy) * d; }
        const far = Math.hypot(c.x - r.x, c.y, c.z - r.y) - base;
        r.run.a = 1 - clamp((far - (pv ? 190 : 130)) / 90, 0, 1);
        if (r.run.a < 0.02 || (!pv && sn && sn.x1 > sn.x0 && (r.x < sn.x0 - 12 || r.x > sn.x1 + 12 || r.y < sn.y0 - 12 || r.y > sn.y1 + 20))) runners.delete(u);
      }
      return runners;
    }
    function syncUnits(g, dt, t) {
      // (not on a map that wraps: there the rules may hold someone a lap away from where he is seen)
      const b = g.boss, sn = g.map.wrapW || g.map.wrapH ? null : S.seen;
      let crowd = 0;
      for (const u of g.units) if (!u.gone) crowd++;
      // (a lower tier applies the crowd rule to any party, at shorter distances; the lowest draws no hero outlines)
      const T = Q.T, tight = T.crowd < 1;
      nBlob = 0;
      for (const B of stills.values()) B.n = 0;
      // (and a budget, so a garrison costs no more than a raid: only the T.cast nearest the boss cast a real shadow
      // and the T.ink nearest keep their outline; a 40-man raid is under both at 'low' and above)
      let castR = 1e9, inkR = 1e9;
      if (crowd > Math.min(T.cast, T.ink)) {
        let n = 0;
        for (const u of g.units) if (!u.gone && u.role !== 'rider' && n < _dist.length) _dist[n++] = Math.min(...g.kits.map(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y)));
        const d = _dist.subarray(0, n).sort();
        if (n > T.cast) castR = d[T.cast - 1] ?? 0;
        if (n > T.ink) inkR = T.ink ? d[T.ink - 1] : -1;
      }
      const ran = syncRunners(g);
      for (const u of ran.size ? [...g.units, ...ran.values()] : g.units) {
        if (u.gone) continue;
        if (u.role === 'rider') { syncRider(g, u, dt, t); continue; }
        const pet = CLASS[u.cls]?.pet, run = u.run;
        if (run) count('runner'); else { count(pet ? 'pet' : 'hero'); count((pet ? 'pet:' : 'hero:') + u.cls); }
        // (out of sight, with room for a shadow falling into the picture: no view is made or kept for it)
        if (sn && sn.x1 > sn.x0 && (u.x < sn.x0 - 40 || u.x > sn.x1 + 40 || u.y < sn.y0 - 40 || u.y > sn.y1 + 40)) continue;
        const dist = castR < 1e9 || inkR < 1e9 ? Math.min(...g.kits.map(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y))) : 0;
        const far = crowd > LOD_CROWD || tight ? dist || Math.min(...g.kits.map(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y))) : 0;
        // (a guard still at his post, standing in his rank, gives them up sooner than someone in the fight)
        const post = (u.state === 'post' ? 0.6 : 1) * T.crowd;
        // one of a crowd, at his post beyond where outlines are drawn, doing nothing: an instance of his class's idle
        // pose (no view, no skeleton), turned to the boss as his view would be
        if (!pet && u.state === 'post' && far >= LOD_NEAR * post && !u.moving && !(u.hit > 0) && !u.burn && !(u.encase > 0) && !(u.glow > 0) && !(u.cast > 0.3) && !u.inFire
          && hooks.hero(u, g, IDLE_ST)?.clip === 'idle') {
          const SB = stillBatch(u.cls);
          if (SB && SB.n < STILL_CAP) {
            _be.set(0, -Math.atan2(foeOf(g, u).y - u.y, foeOf(g, u).x - u.x), 0);
            SB.mesh.setMatrixAt(SB.n++, _bm.compose(_bp.set(u.x, 0, u.y), _bq.setFromEuler(_be), _bs.set(1, 1, 1)));
            if (nBlob < BLOB_CAP) blobs.setMatrixAt(nBlob++, _bm.makeScale(2.3, 1, 2.3).setPosition(u.x + 0.5, 0.07, u.y + 0.4));
            continue;
          }
        }
        const v = pet ? view(u, 'pet:' + u.cls, makers.pet(u.cls)) : view(u, 'hero:' + u.cls, makers.hero(u.cls));
        const shade = !((crowd > LOD_BIG || tight) && far > LOD_FAR * post) && dist <= castR;
        lod(v, T.outline > 0 && far < LOD_NEAR * post && dist <= inkR && !(run?.a < 0.97), shade && !(run?.a < 0.6));
        if (!shade && nBlob < BLOB_CAP && !v.placeholder && !u.dead) { const r = pet ? 1.7 : 2.3; blobs.setMatrixAt(nBlob++, _bm.makeScale(r, 1, r).setPosition(u.x + 0.5, 0.07, u.y + 0.4)); }
        const entry = u.wallEntry;
        const yaw = entry ? (entry.dir > 0 ? 0 : Math.PI) : heading(v, u.x, u.y, foeOf(g, u).x, foeOf(g, u).y, dt);
        const hop = u.dance ? Math.abs(Math.sin(u.dance * 22)) * 1.2 : 0;
        v.root.position.set(u.x, entry?.z ?? hop, u.y);
        v.root.rotation.set(0, -yaw, entry?.z > 0 ? -0.14 : 0);
        const st = v.st;
        if (v.placeholder) {
          const ph = (u.walk || 0) * 1.6, mv = u.moving ? 1 : 0, fast = u.fear > 0 || u.state === 'flee' ? 1.5 : 1;
          v.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph * fast + i * Math.PI) * 0.7 * mv; });
          v.body.position.y = Math.abs(Math.sin(ph * fast)) * 0.35 * mv;
          v.body.rotation.set(0, 0, mv ? -0.08 * fast : 0);
          if (v.arm) {
            const sw = u.swing > 0 ? Math.sin(clamp(u.swing / 0.25, 0, 1) * Math.PI) : 0;
            v.arm.rotation.z = -sw * 1.6 + (u.role === 'ranged' && u.cast > 0.3 ? 0.9 : 0) + (u.role === 'healer' && (u.glow > 0 || u.cast > 0.3) ? 1.1 : 0);
          }
          if (u.stun > 0) v.body.rotation.x = Math.sin(t * 8) * 0.12;
        } else {
          const st = track(v, u.x, u.y, g, u.role === 'ranged' || u.role === 'healer' ? -u.cast : u.atk);
          // Restore the last unmodified mixer pose even on a paused frame.
          if (v.grip) for (const hand of v.grip) hand.arm.quaternion.copy(hand.base);
          animate(v, (pet ? hooks.pet : hooks.hero)(u, g, st), dt);
          if (!pet && entry?.t > 0 && entry.t < 1.24) {
            // Alternate hands up the stonework while the legs keep stepping.
            v.grip ||= ['arm_L', 'arm_R'].map(name => v.inst.scene.getObjectByName(name)).filter(Boolean)
              .map(arm => ({ arm, base: arm.quaternion.clone(), turn: new THREE.Quaternion() }));
            const reach = Math.min(1, entry.t * 6, (1.24 - entry.t) / 0.4);
            for (const [i, hand] of v.grip.entries()) {
              hand.base.copy(hand.arm.quaternion);
              const angle = reach * (1.45 + 0.54 * Math.cos(entry.t * TAU / 0.42 + i * Math.PI));
              hand.arm.quaternion.premultiply(hand.turn.set(0, 0, Math.sin(angle / 2), Math.cos(angle / 2)));
            }
          } else v.grip = null;
        }
        const ch = u.burn ? Math.min(1, u.burn.t / 3.2) * 0.9 : 0;
        tintView(v, { flash: u.hit > 0 && !ch ? 0.4 : 0, char: ch, alpha: run ? run.a : 1 });
        // (the imp's flame shows only while it throws, as in 2D)
        if (!v.placeholder && u.cls === 'imp') for (const m of v.mats) if (m.userData.role === 'flame') m.visible = u.cast > 0.3;
        // flames on the burning, stars round the stunned, a light over a healer at work, the cast in a caster's staff
        const head = pet ? 5 : 7.6;
        if (u.burn) for (let i = 0; i < 3; i++) { const f = t * 14 + u.id + i * 2.1; glow.add(u.x + Math.sin(f) * 0.9, head - 1 + (f % 1) * 3, u.y + Math.cos(f * 1.3) * 0.9, i % 2 ? PAL.fire3 : PAL.fire2, 0.9, 2.2); }
        if (u.stun > 0) { const a = t * 6 + u.id; for (const s of [0, Math.PI]) glow.add(u.x + Math.cos(a + s) * 2.4, head + 1.2, u.y + Math.sin(a + s) * 2.4, PAL.gold, 1, 1.6); }
        if (u.root > 0) for (const s of [-1, 0, 1]) glow.add(u.x + s, 0.4, u.y + 0.8, s ? '#ffffff' : PAL.ice1, 0.9, 1.4);
        if (u.role === 'healer' && u.glow > 0) for (let i = 0; i < 3; i++) glow.add(u.x + (i - 1) * 1.2, head + 2 + (i === 1 ? 0.8 : 0), u.y, PAL.heal, 0.9, 1.6);
        if (u.role === 'ranged' && u.cast > 0.3 && v.tip) {
          v.root.updateMatrixWorld(true); v.tip.getWorldPosition(tmp);
          glow.add(tmp.x, tmp.y, tmp.z, (Math.floor(t * 10) % 2) ? '#ffffff' : u.cls === 'mage' ? PAL.frost : PAL.shadow, 0.95, 2.4);
        }
        if (u.cls === 'imp' && u.cast > 0.3) glow.add(u.x + Math.cos(yaw), 2.8, u.y + Math.sin(yaw), (Math.floor(t * 10) % 2) ? PAL.fire3 : PAL.fire2, 1, 2);
        if (u.inFire && u.fireOk) glow.add(u.x, head + 1.5, u.y, PAL.fire2, 0.8, 1.2);
        if (u.encase > 0) glow.add(u.x, 3, u.y, PAL.ice1, 0.5, 9);
      }
      blobs.count = nBlob;
      if (nBlob) blobs.instanceMatrix.needsUpdate = true;
      for (const B of stills.values()) { B.mesh.count = B.n; if (B.n) B.mesh.instanceMatrix.needsUpdate = true; }
    }

    function syncRider(g, u, dt, t) {
      const b = g.boss;
      count(u.run ? 'runner' : 'rider');
      const hv = u.horse ? syncHorse(u.horse, u.horse.x, u.horse.y, u.horse.face, u.horse.walk, dt, t, u, u.mounted) : null;
      const v = view(u, 'rider', makers.rider());
      const real = !v.placeholder;
      const st = track(v, u.x, u.y, g, u.state === 'climb' ? u.atk : null);
      if (u.state === 'flung' && st.state !== 'flung') { st.flings = (st.flings || 0) + 1; st.flungYaw = Math.atan2(b.y - u.y, b.x - u.x); }
      st.state = u.state;
      let h = 0, yaw, pitch = 0, roll = 0, x = u.x, y = u.y, placed = false;
      if (u.mounted) {
        yaw = u.horse.face; h = (real ? 4.81 : 5.6) + (u.wallEntry?.z || 0);
        // (the real horse has a seat empty on its saddle: he sits in it and rides its bob and pitch)
        const seat = hv?.inst?.scene.getObjectByName('seat');
        if (real && seat) {
          hv.root.updateMatrixWorld(true);
          seat.getWorldPosition(v.root.position); seat.getWorldQuaternion(v.root.quaternion);
          placed = true;
        }
      } else if (u.state === 'climb') {
        // up in the fur, clinging on: crawling toward the weak spot, then facing the head to stab down into it
        const dx = -4 - (u.lx ?? 0), dy = -(u.ly ?? 0), far = Math.hypot(dx, dy) > 1.3;
        const want = far ? Math.atan2(dy, dx) : 0;
        st.backYaw = st.backYaw == null ? want : st.backYaw + angD(want, st.backYaw) * Math.min(1, dt * 6);
        if (real && boss.view()) {
          boss.onBack(u.lx ?? 0, u.ly ?? 0, st.backYaw, 0.4, v.root.position, v.root.quaternion);
          placed = true;
        } else { h = boss.backTop() - 0.6 + (b.act?.kind === 'shake' ? Math.abs(Math.sin(t * 40)) * 1.2 : 0); yaw = b.face + Math.PI / 2 + Math.sin(t * 6) * 0.2; pitch = 0.5; }
      } else if (u.state === 'flung' || u.state === 'stun') {
        // (the fall clip tumbles him backwards and lays him down: he faces the boss that threw him)
        yaw = real ? st.flungYaw ?? heading(v, u.x, u.y, foeOf(g, u).x, foeOf(g, u).y, dt) : heading(v, u.x, u.y, foeOf(g, u).x, foeOf(g, u).y, dt);
        if (!real) { h = u.state === 'flung' ? Math.sin(Math.PI * (1 - Math.max(0, u.flungT) / 0.4)) * 9 + 0.6 : 0.6; roll = Math.PI / 2; }
      } else yaw = heading(v, u.x, u.y, foeOf(g, u).x, foeOf(g, u).y, dt);
      if (!placed) { v.root.position.set(x, h, y); v.root.rotation.set(roll, -yaw, pitch); }
      if (v.placeholder) {
        const ph = (u.walk || 0) * 1.6, mv = u.moving && !u.mounted ? 1 : 0;
        v.legs.forEach((l, i) => { l.rotation.z = u.mounted ? -1.2 : Math.sin(ph + i * Math.PI) * 0.7 * mv; l.rotation.x = u.mounted ? (i ? 0.5 : -0.5) : 0; });
        v.arm.rotation.z = u.stab > 0 ? -1.8 : u.swing > 0 ? -Math.sin(clamp(u.swing / 0.25, 0, 1) * Math.PI) * 1.6 : u.state === 'climb' ? 1.2 + Math.sin(t * 9) * 0.4 : 0;
      } else {
        st.horseSpeed = hv?.st?.speed;
        animate(v, hooks.rider(u, g, st), dt);
      }
      // up in the fur he is the one thing to react to: a touch bigger, lifted off the fur, and lit warm so he stands
      // out against the dark coat
      const climbing = u.state === 'climb' && real;
      if (v.inst) v.inst.scene.scale.setScalar(climbing ? CLIMB_K : v.k || 1);
      if (climbing) v.root.position.y += 0.5;
      tintView(v, { flash: u.hit > 0 ? 0.4 : 0, alpha: u.run ? u.run.a : 1, glow: climbing ? { c: '#fff3d6', k: 0.28 } : null });
      const rp = v.root.position;
      if (u.state === 'stun') { const a = t * 6; for (const s of [0, Math.PI]) glow.add(u.x + Math.cos(a + s) * 2.6, 3.2, u.y + Math.sin(a + s) * 2.6, PAL.gold, 1, 1.6); }
      if (u.mounted && Math.floor(t * 3) % 4 === 0) glow.add(rp.x + Math.cos(u.horse.face) * 2, rp.y + 5, rp.z + Math.sin(u.horse.face) * 2, '#ffffff', 0.8, 1.4);
      if (u.stab > 0) glow.add(rp.x, rp.y + 1, rp.z, PAL.sigil, 1, 3);
    }

    // a horse: the rider's (ridden or waiting for him), or a loose one bolting off after he fell
    function syncHorse(key, x, y, face, walk, dt, t, owner, ridden) {
      const v = view(key, 'horse', makers.horse());
      if (!owner?.run) count('horse');
      const st = track(v, x, y, curG);
      const moving = st.pace > 3;
      st.speed = paced(st.pace, PACE.horse, 0.8, 2.5);
      v.root.position.set(x, owner?.wallEntry?.z || 0, y);
      v.root.rotation.set(0, -face, 0);
      if (v.placeholder) {
        const ph = (walk || 0) / 1.6 * (TAU / 4);
        v.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * 0.6 * (moving ? 1 : 0); });
        v.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.6 : 0;
        v.head.rotation.z = -0.7 + Math.sin(ph) * 0.08;
      } else animate(v, hooks.horse({ moving, dead: false }, curG, st), dt);
      tintView(v, { flash: owner?.hit > 0 && ridden ? 0.3 : 0, alpha: owner?.run ? owner.run.a : 1 });
      return v;
    }

    // the frozen bodies of this state: class → { mesh, alpha, n, pose } (see corpsePose)
    const FROZEN_CAP = 96, frozen = new Map(), corpseRot = new WeakMap(), _fc2 = new THREE.Color();
    function frozenBatch(cls) {
      const pose = corpsePose(cls, HERO_K);
      if (!pose) return null;
      let B = frozen.get(cls);
      if (B && B.pose !== pose) { effects.remove(B.mesh); B.mesh.geometry.dispose(); B.mesh.dispose(); B = null; }
      if (!B) {
        const geo = new THREE.BufferGeometry();
        for (const k in pose.geo.attributes) geo.setAttribute(k, pose.geo.attributes[k]);
        geo.setIndex(pose.geo.index);
        const alpha = new THREE.InstancedBufferAttribute(new Float32Array(FROZEN_CAP).fill(1), 1);
        alpha.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iAlpha', alpha);
        const mesh = new THREE.InstancedMesh(geo, corpseMaterial(), FROZEN_CAP);
        mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'bodies:' + cls;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.setColorAt(0, WHITE);
        effects.add(mesh);
        frozen.set(cls, B = { mesh, alpha, n: 0, pose });
      }
      return B;
    }
    // those standing still far from the fight: class → { mesh, n, pose } (a soft spot under each, as under anyone
    // whose shadow the crowd rule has taken: a real one would put every one of them in the shadow pass again)
    const STILL_CAP = 200, stills = new Map(), IDLE_ST = {};
    function stillBatch(cls) {
      const pose = corpsePose(cls, HERO_K, classTint(cls));
      if (!pose) return null;
      let B = stills.get(cls);
      if (B && B.pose !== pose) { effects.remove(B.mesh); B.mesh.dispose(); B = null; }
      if (!B) {
        const mesh = new THREE.InstancedMesh(pose.geo, stillMaterial(), STILL_CAP);
        mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'still:' + cls;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        effects.add(mesh);
        stills.set(cls, B = { mesh, n: 0, pose });
      }
      return B;
    }
    function syncCorpses(g) {
      let nb = 0;
      for (const B of frozen.values()) B.n = 0;
      for (const c of g.corpses) {
        if (c.critter) continue;
        count('corpse');
        const a = c.t > 30 ? Math.max(0, (40 - c.t) / 10) : 1;
        // (it falls the way the living one was facing: away from the boss that killed it)
        let rot = corpseRot.get(c);
        if (rot === undefined) {
          const was = pools.get((CLASS[c.cls]?.pet ? 'pet:' : c.cls === 'rider' ? '' : 'hero:') + c.cls)?.map.get(c.u)
            || (c.cls === 'rider' ? pools.get('rider')?.map.get(c.u) : null);
          rot = was?.st?.yaw != null ? -was.st.yaw : (c.fx || 1) > 0 ? 0 : Math.PI;
          if (was?.st?.yaw == null) rot += (hash(Math.round(c.x), Math.round(c.y)) - 0.5) * 1.2;
          corpseRot.set(c, rot);
        }
        // once it has finished falling it is an instance of its class's frozen pose: no skeleton, no view
        const FB = frozenBatch(c.cls);
        const still = FB && c.t >= FB.pose.dur && FB.n < FROZEN_CAP;
        const v = still ? { rot } : view(c, 'corpse:' + c.cls, makers.corpse(c.cls));
        if (still) {
          const k = 0.9, i = FB.n++;
          _be.set(0, rot, 0);
          FB.mesh.setMatrixAt(i, _bm.compose(_bp.set(c.x, -0.3, c.y), _bq.setFromEuler(_be), _bs.set(k * (c.squish ? 1.45 : 1), k * (c.squish ? 0.35 : 1), k * (c.squish ? 1.45 : 1))));
          FB.mesh.setColorAt(i, c.charred ? _fc2.setRGB(0.16, 0.15, 0.14) : WHITE);
          FB.alpha.array[i] = Math.min(0.8, a * 0.95);
        } else { v.fresh = false; v.rot = rot; }
        // the death clip plays out on the corpse's own clock, then holds its last frame
        if (v.inst?.cur) {
          const dur = v.inst.cur.getClip().duration;
          if (v.deathT !== Math.min(c.t, dur)) {
            v.deathT = Math.min(c.t, dur);
            v.inst.cur.time = Math.min(c.t, dur - 0.001); v.inst.cur.paused = false; v.inst.cur.enabled = true;
            v.inst.mixer.update(0);
          }
        }
        // (a body sinks a little into the grass and lies a little smaller than the living)
        if (!still) {
          v.root.position.set(c.x, -0.3, c.y);
          v.root.rotation.set(0, v.rot, 0);
          const k = 0.9;
          v.body.scale.set(k * (c.squish ? 1.45 : 1), k * (c.squish ? 0.35 : 1), k * (c.squish ? 1.45 : 1));
        }
        // (2D: a ~7×3 pool under the squished, a small pool under anyone else; none under the charred. Here the pool
        // spreads out from under the torso, wide enough to show round the body from the game camera)
        if (!c.charred && a > 0 && nb < BLOOD_CAP) {
          const small = CLASS[c.cls]?.pet || c.cls === 'pet';
          _be.set(-Math.PI / 2, v.rot, 0);
          const sz = c.squish ? 1 : small ? 0.5 : 1;
          // (the death clip lays a hero on its back, feet toward +X, head toward -X: the pool sits under the chest)
          const off = c.squish ? 0 : small ? -1.4 : -3.1;
          _bm.compose(_bp.set(c.x + Math.cos(v.rot) * off, 0.06, c.y - Math.sin(v.rot) * off), _bq.setFromEuler(_be),
            c.squish ? _bs.set(4.6, 2.6, 1) : _bs.set(4.6 * sz, 3.8 * sz, 1));
          // (it spreads over the first second, as the 2D pool grows under the body)
          const grow = Math.min(1, 0.35 + c.t * 0.9);
          _bs.set(grow, grow, 1); _bm.scale(_bs);
          bloods.setMatrixAt(nb, _bm); bloodA.array[nb] = (c.squish ? 0.85 : 0.75) * a; nb++;
        }
        if (!still) tintView(v, { char: c.charred ? 0.85 : 0, alpha: Math.min(0.8, a * 0.95), dead: true });
      }
      for (const B of frozen.values()) {
        B.mesh.count = B.n;
        if (B.n) { B.mesh.instanceMatrix.needsUpdate = true; B.mesh.instanceColor.needsUpdate = true; B.alpha.needsUpdate = true; }
      }
      bloods.count = nb;
      if (nb) { bloods.instanceMatrix.needsUpdate = true; bloodA.needsUpdate = true; }
    }

    const ghostMat = new THREE.MeshBasicMaterial({ color: PAL.ghost, transparent: true, depthWrite: false });
    function syncGhosts(g) {
      for (const o of g.ghosts) {
        const v = view(o, 'ghost', () => {
          const root = new THREE.Group(), m = ghostMat.clone();
          part(root, sphere(), m, [0, 2, 0], [1.2, 1.3, 1.2]).castShadow = false;
          part(root, cone(), m, [0, 0.6, 0], [1.1, 2.2, 1.1], [Math.PI, 0, 0]).castShadow = false;
          return { root, m, mats: [] };
        });
        count('ghost');
        const y0 = o.y + 7 * o.t;
        v.root.position.set(o.x + Math.sin(o.t * 4) * 1.2, 2 + 7 * o.t, y0);
        v.m.opacity = (1 - o.t / 3.5) * 0.7;
      }
    }

    const LOOT_C = { m: '#c9ccd4', d: '#6d7280', g: '#ffd75a', w: '#8a5a32', l: '#6b4528', r: '#b8332a' };
    function lootPlaceholder(kind) {
      const { mats, M } = matKit();
      const root = new THREE.Group(), body = grp(root);
      const m = M(LOOT_C.m), g = M(LOOT_C.g, { emissive: col('#4a3a00') }), w = M(LOOT_C.w), l = M(LOOT_C.l), r = M(LOOT_C.r), d = M(LOOT_C.d);
      switch (kind) {
        case 'coin': part(body, cyl(), g, [0, 0, 0], [0.75, 0.2, 0.75]); break;
        case 'sword': part(body, box(), m, [0, 0, 1.2], [0.25, 0.12, 3]); part(body, box(), g, [0, 0, -0.4], [1.4, 0.2, 0.25]); part(body, box(), w, [0, 0, -1.1], [0.3, 0.3, 1]); break;
        case 'axe': part(body, cyl(), w, [0, 0, 0], [0.18, 3.2, 0.18], [Math.PI / 2, 0, 0]); part(body, box(), m, [0.6, 0, 1.2], [1.2, 0.2, 1]); break;
        case 'helm': part(body, sphere(), m, [0, 0, 0], [1.1, 0.9, 1.1]); part(body, box(), d, [0, -0.1, 0.9], [0.9, 0.2, 0.2]); break;
        case 'shield': part(body, cyl(), r, [0, 0, 0], [1.3, 0.25, 1.3]); part(body, sphere(), g, [0, 0.15, 0], 0.4); break;
        case 'chest': part(body, box(), m, [0, 0, 0], [1.8, 0.8, 1.4]); part(body, box(), d, [0, 0.45, 0], [1.4, 0.1, 1]); break;
        case 'staff': part(body, cyl(), w, [0, 0, 0], [0.16, 4, 0.16], [Math.PI / 2, 0, 0.3]); part(body, sphere(), g, [0.6, 0, 2], 0.45); break;
        case 'boots': for (const s of [-1, 1]) { part(body, box(), l, [s * 0.6, 0.4, 0], [0.5, 0.9, 0.6]); part(body, box(), l, [s * 0.6, 0, 0.35], [0.5, 0.35, 1]); } break;
        default: part(body, box(), g, [0, 0, 0], 0.8);
      }
      return { root, body, mats, placeholder: true };
    }
    function syncLoot(g, t) {
      for (const l of g.loot || []) {
        const rec = models.props[l.kind];
        const v = view(l, 'loot:' + l.kind, () => rec ? fromModel(rec, {}, null) : lootPlaceholder(l.kind));
        count('loot');
        const coin = l.kind === 'coin';
        // (coins are drawn 1.6x and lit from within, so the spray reads as gold against the meadow's yellow flowers)
        if (coin && !v.goldLit) {
          v.goldLit = true; v.root.scale.setScalar(1.6);
          const lit = mt => { if (!mt?.emissive) return; mt.emissive.set('#7a5a00'); if (mt.userData.base) mt.userData.base.emissive = mt.emissive.clone(); };
          for (const mt of v.mats || []) lit(mt);
          v.root.traverse(o => { if (o.isMesh) lit(o.material); });
        }
        v.root.position.set(l.x, l.z > 0 ? l.z + (coin ? 1.2 : 0.3) : coin ? 0.2 : 0.3, l.y);
        if (l.z > 0) glow.add(l.x, l.z + 1.4, l.y, coin ? '#ffe27a' : '#fff4c8', coin ? 0.55 : 0.4, coin ? 2.6 : 3.2);
        // (a coin tumbles end over end in the air, edge-on half the time as in 2D, and lands flat, face up to the camera)
        if (coin) v.root.rotation.set(l.z > 0 ? l.rot || 0 : 0, l.seed * TAU, 0);
        else v.root.rotation.set(l.z > 0 ? (l.rot || 0) : 0, l.seed * TAU, 0);
        if (l.z <= 0 && ((t * 0.6 + l.seed * 7) % 3.5) < 0.12) glow.add(l.x, 1.6, l.y, '#fff8d0', 1, 2.2);
      }
    }

    const BOLT_C = { frost: PAL.frost, shadow: PAL.shadow, arrow: PAL.arrow, fireball: PAL.fireball, spit: '#9ae03a', ghost: PAL.ghost };
    function syncBolts(g) {
      for (const o of g.bolts) {
        count('bolt');
        const c = BOLT_C[o.kind] || PAL[o.kind] || '#ffffff';
        const l = Math.hypot(o.vx || 0, o.vy || 0) || 1, ux = (o.vx || 0) / l, uy = (o.vy || 0) / l;
        const h = 4.5;
        if (o.kind === 'arrow') {
          const v = view(o, 'arrow', () => {
            const rec = models.props.arrow;
            if (rec) return fromModel(rec, {}, null);
            const root = new THREE.Group();
            part(root, box(), new THREE.MeshBasicMaterial({ color: '#8a5a36' }), [0, 0, 0], [3.2, 0.18, 0.18]);
            part(root, cone(), new THREE.MeshBasicMaterial({ color: '#c8ccd4' }), [1.7, 0, 0], [0.3, 0.6, 0.3], [0, 0, -Math.PI / 2]);
            part(root, box(), new THREE.MeshBasicMaterial({ color: '#e8e0cc' }), [-1.5, 0, 0], [0.7, 0.05, 0.6]);
            return { root, mats: [] };
          });
          v.root.position.set(o.x, h, o.y + 3);
          v.root.rotation.set(0, -Math.atan2(uy, ux), 0);
        } else {
          glow.add(o.x, h, o.y + 3, c, 1, o.kind === 'fireball' ? 3.2 : 2.6);
          glow.add(o.x, h, o.y + 3, '#ffffff', 0.8, 1.1);
          for (let i = 1; i < 4; i++) glow.add(o.x - ux * i * 1.3, h, o.y + 3 - uy * i * 1.3, c, 0.6 / i, 2.2 - i * 0.4);
        }
      }
    }

    function syncFires(g, t) {
      for (const f of g.fires) {
        count('fire');
        const v = view(f, 'fire', () => {
          const root = new THREE.Group();
          const m = fireMat();
          const disc = new THREE.Mesh(geo('discHi', () => new THREE.CircleGeometry(1, 32)), m);
          disc.rotation.x = Math.PI / 2; disc.position.y = 0.15; root.add(disc);
          const tongues = [];
          for (let i = 0; i < 4; i++) {
            const tm = new THREE.MeshBasicMaterial({ color: i % 2 ? PAL.fire2 : PAL.fire1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
            const tg = part(root, cone(), tm, [0, 0, 0], 1); tg.castShadow = false; tongues.push(tg);
          }
          return { root, m, disc, tongues, mats: [] };
        });
        const fade = f.t < 0.25 ? f.t / 0.25 : f.t > f.life - 1.2 ? Math.max(0, (f.life - f.t) / 1.2) : 1;
        if (v.fresh) { v.fresh = false; v.m.uniforms.uSeed.value = Math.random() * 50; }
        v.root.position.set(f.x, 0, f.y);
        v.disc.scale.setScalar(f.r);
        v.m.uniforms.uFade.value = fade;
        v.tongues.forEach((tg, i) => {
          const a = i * 1.9 + f.x, r = f.r * (0.15 + 0.4 * ((i * 0.37) % 1)), fl = 0.7 + 0.3 * Math.sin(t * 13 + i * 2.3 + f.y);
          tg.position.set(Math.cos(a) * r, f.r * 0.45 * fl * fade, Math.sin(a) * r);
          tg.scale.set(f.r * 0.22, f.r * 0.9 * fl * fade + 0.01, f.r * 0.22);
          tg.material.opacity = 0.35 * fade;
        });
        if (Math.random() < 0.3 * fade) glow.add(f.x + (Math.random() - 0.5) * f.r, 1 + Math.random() * f.r, f.y + (Math.random() - 0.5) * f.r, PAL.ember, 0.9, 1.2);
      }
    }

    const RING_COLS = { dust: [PAL.dust, PAL.dirt3, 0.9, 0.5], poison: ['#9ae03a', '#4a8a1a', 0.8, 0.5], ice: ['#ffffff', PAL.ice0, 0.9, 0.6] };
    function syncRings(g) {
      for (const r of g.rings) {
        if (r.col === 'slash') { syncSlash(r); continue; }
        count('ring');
        const v = view(r, 'ring', () => {
          const root = new THREE.Group(), rings = [];
          for (let i = 0; i < 2; i++) {
            const m = new THREE.Mesh(geo('ringGeo', () => new THREE.RingGeometry(0.93, 1, 72)), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
            m.rotation.x = Math.PI / 2; m.position.y = 0.3 + i * 0.05; root.add(m); rings.push(m);
          }
          return { root, rings, mats: [] };
        });
        const k = r.t / 0.45, rr = r.r + (r.max - r.r) * (1 - (1 - k) * (1 - k));
        const [c0, c1, a0, a1] = RING_COLS[r.col] || [PAL.cream, PAL.cream, 0.8, 0.45];
        v.root.position.set(r.x, 0, r.y);
        v.rings[0].scale.setScalar(Math.max(0.1, rr)); v.rings[1].scale.setScalar(Math.max(0.1, rr * (r.col === 'ice' ? 0.85 : r.col === 'poison' ? 0.7 : r.col === 'dust' ? 0.8 : 0.7)));
        v.rings[0].material.color.set(c0); v.rings[1].material.color.set(c1);
        v.rings[0].material.opacity = Math.max(0, 1 - k) * a0; v.rings[1].material.opacity = Math.max(0, 1 - k) * a1;
        // (a roar's ring stands up a little, like a shout)
        v.rings.forEach((m, i) => { m.position.y = r.col === 'roar' || !r.col ? 2 + i * 1.5 : 0.3 + i * 0.05; });
      }
    }
    function syncSlash(r) {
      count('slash');
      const v = view(r, 'slash', () => {
        const root = new THREE.Group(), arcs = [], m = slashMat();
        for (let j = 0; j < 3; j++) { const a = new THREE.Mesh(new THREE.RingGeometry(1, 1.06, 48), m); a.rotation.x = Math.PI / 2; root.add(a); arcs.push(a); }
        return { root, arcs, m, mats: [] };
      });
      const k = r.t / 0.18, far = r.big && r.reach ? r.reach : 0;
      v.root.position.set(r.x, 6, r.y);
      v.arcs.forEach((a, j) => {
        const rad = far ? far * (0.55 + j * 0.2) : (r.big ? 16 : 17) + j * (r.big ? 5 : 4);
        a.scale.setScalar(rad); a.position.y = -j * 1.1;
      });
      const u = v.m.uniforms;
      u.uFace.value = r.face; u.uDir.value = r.flip ? -1 : 1; u.uSweep.value = r.big ? 2.2 : 1.9; u.uK.value = clamp(k, 0, 1);
      u.uCol.value.set(k < 0.5 ? '#ffffff' : PAL.cream);
    }

    function syncTelegraph(g, t) {
      const b = g.boss, a = b.act;
      if (!telegraphV) {
        const m = teleMat();
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
        mesh.rotation.x = Math.PI / 2; mesh.renderOrder = 2;
        const side = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), teleMat());
        side.rotation.x = Math.PI / 2; side.renderOrder = 2;
        telegraphV = { mesh, m, side };
        effects.add(mesh, side);
        roarRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: PAL.cream, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
        roarRing.rotation.x = Math.PI / 2; effects.add(roarRing);
      }
      const T = telegraphV;
      T.mesh.visible = false; T.side.visible = false; roarRing.visible = false;
      if (!a || b.dead) return;
      const k = a.kind, d = g.abil[k];
      if (k === 'shake' || k === 'summon' || k === 'ice' || k === 'haste') return;
      const blink = Math.floor(t * 10) % 2;
      const set = (mesh, o) => { mesh.visible = true; mesh.position.set(b.x, 0.12, b.y); const R = o.R + 2; mesh.scale.set(R, R, 1); Object.entries(o.u).forEach(([n, val]) => { mesh.material.uniforms[n].value = val; }); };
      if (k === 'roar') {
        if (a.fired) return;
        const rr = 6 + a.t / d.wind * 8;
        roarRing.visible = true; roarRing.position.set(b.x, 0.3, b.y); roarRing.scale.setScalar(rr);
        count('telegraph');
        return;
      }
      if (k === 'charge' || k === 'beam') {
        if (a.fired) return;
        const len = k === 'beam' ? beamEnd(g).len : d.range, prog = a.t / d.wind;
        const fast = prog > 0.6 ? Math.floor(t * 24) % 2 : blink;
        set(T.mesh, { R: len + 4, u: { uR: len, uLane: 1, uWidth: d.width, uFace: b.face, uProg: prog, uBlink: fast, uDim: 1, uChannel: 0 } });
        if (k === 'beam' && d.side) set(T.side, { R: len + 4, u: { uR: len, uLane: 1, uWidth: d.width * 3, uFace: b.face, uProg: prog, uBlink: fast, uDim: 0.5, uChannel: 0 } });
        count('telegraph');
        return;
      }
      if (a.fired && k !== 'breath') return;
      const prog = a.fired ? 1 : a.t / d.wind;
      const fast = prog > 0.6 ? Math.floor(t * 24) % 2 : blink;
      set(T.mesh, { R: d.range, u: { uR: d.range, uLane: 0, uHalf: k === 'stomp' ? 4 : d.arc / 2, uFace: zoneFace(g, k), uProg: prog, uChannel: a.fired ? 1 : 0, uBlink: fast, uDim: 1 } });
      count('telegraph');
    }

    // the boss's own fire: flames pouring from the mouth along the cone while it breathes
    function syncBreath(g, t) {
      const b = g.boss, a = b.act;
      if (!a || a.kind !== 'breath' || b.dead) return;
      const d = g.abil.breath, m = boss.mouth(g);
      const k = a.fired ? 1 : clamp(a.t / d.wind, 0, 1);
      const n = a.fired ? 26 : Math.round(6 * k);
      for (let i = 0; i < n; i++) {
        const s = ((t * 1.7 + i / n) % 1), reach = a.fired ? d.range * 0.9 : 6 * k;
        const ang = b.face + (hash(i, Math.floor(t * 9)) - 0.5) * d.arc * s;
        const dist = 2 + s * reach;
        const x = m.x + Math.cos(ang) * dist, y = m.z + Math.sin(ang) * dist, hgt = lerp(m.y, 1.5, Math.min(1, s * 1.4));
        glow.add(x, hgt, y, s < 0.25 ? PAL.fire3 : s < 0.6 ? PAL.fire2 : PAL.fire1, 0.9 * (1 - s * 0.6), 2.5 + s * 6);
      }
    }

    const PART_H = { flame: 3, heal: 4, ember: 3, spark: 4 };
    function syncParts(g, dt) {
      const b = g.boss;
      for (const p of g.parts) {
        if (p.horse) { syncHorse(p, p.x, p.y, p.face, p.walk, dt, 0); continue; }
        count('part');
        const k = p.t / p.life;
        let c = PAL[p.kind] || p.kind;
        if (p.kind === 'flame') c = k < 0.3 ? PAL.fire3 : k < 0.6 ? PAL.fire2 : PAL.fire1;
        const a = p.kind === 'heal' || p.kind === 'dust' ? 1 - k : 1;
        let h = PART_H[p.kind] ?? 2;
        if (p.kind === 'flame') { const d = Math.hypot(p.x - b.x, p.y - b.y); h = lerp(10, 1.5, clamp((d - 12) / 50, 0, 1)); }
        if (p.kind === 'heal') h += k * 4;
        glow.add(p.x, h, p.y, c, a, p.kind === 'flame' ? 3 : 1.4);
      }
    }

    function syncDrains(g, t) {
      const b = g.boss;
      for (const d of g.drains || []) {
        count('drain');
        const u = d.u, x0 = u.x, y0 = u.y, n = 26;
        const k = d.t / d.life, a = k < 0.2 ? k / 0.2 : k > 0.7 ? (1 - k) / 0.3 : 1;
        const dx = b.x - x0, dy = b.y - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        for (let i = 0; i <= n; i++) {
          const s = i / n, w = Math.sin(s * 9 + t * 30 + d.seed) * 1.2 * Math.sin(s * Math.PI);
          glow.add(x0 + dx * s + nx * w, lerp(4.5, 11, s) + Math.sin(s * 7 + t * 20) * 0.5, y0 + dy * s + ny * w, (i + Math.floor(t * 40)) % 4 ? '#8a3ad0' : '#e0a0ff', a * 0.9, 1.6);
        }
      }
    }

    // the marker over the rock you are walking to, in the style picked in the 2D game's Phenotype screen
    function syncMarker(g, t) {
      const m = g.map, patrol = m.mode === 'patrol' && !m.plain;
      if (!markerRing) {
        markerRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 48), new THREE.MeshBasicMaterial({ color: PAL.gold, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        markerRing.rotation.x = Math.PI / 2; effects.add(markerRing);
      }
      markerRing.visible = false;
      view3d.markerLabel = null;
      if (!patrol || g.clear) return;
      count('marker');
      const R = destRock(g), style = g.look?.marker || 0, x = R.x, y = R.y;
      if (style === 1) {
        for (let i = 0; i < 28; i++) { const a = t * (2.4 - (i % 3) * 0.4) + i * 0.7, rr = 5.5 + (i % 3) * 1.4; glow.add(x + Math.cos(a) * rr, 16 + Math.sin(a * 0.5), y + Math.sin(a) * rr, i % 4 === 0 ? '#ffffff' : i % 2 ? PAL.orange : PAL.purple, 1, 1.4); }
        glow.add(x, 16, y, '#000000', 1, 7);
        return;
      }
      if (style === 2) {
        const by = 18 + Math.sin(t * 4) * 1.5;
        for (let i = 0; i < 4; i++) for (let j = -3 + i; j <= 3 - i; j++) glow.add(x + j * 0.9, by - i * 0.9, y, i === 0 ? '#ffffff' : '#3a7bff', 1, 1.6);
        const b = g.boss, here = pathNearest(m, b.x, b.y), left = Math.max(0, Math.round(R === m.B ? m.len - here.s : here.s));
        view3d.markerLabel = { x, y, s: left < 20 ? 'ARRIVE' : `${left} M` };
        return;
      }
      if (style === 4) {
        const cols = [PAL.pink, PAL.blue, PAL.gold, PAL.green, PAL.purple];
        glow.add(x, 20, y, (Math.floor(t * 8) % 3) ? PAL.rock3 : '#ffffff', 1, 4);
        for (let i = 0; i < 14; i++) { const a = t * 1.3 + i * 2.1, rr = 6 + (i * 7 % 13); glow.add(x + Math.cos(a) * rr, 0.6, y + Math.sin(a) * rr, cols[i % cols.length], 0.8, 2.2); }
        return;
      }
      // (0, and the cross, which keeps the sparkles in 3D): twinkling sparkles circling the rock, a gold ring under them
      for (let i = 0; i < 6; i++) {
        const a = t * 0.8 + i * TAU / 6, rr = 9 + Math.sin(t * 2 + i) * 2;
        const tw = (Math.sin(t * 6 + i * 1.7) + 1) / 2;
        glow.add(x + Math.cos(a) * rr, 4 + Math.sin(t * 2.3 + i) * 1.5, y + Math.sin(a) * rr, tw > 0.7 ? '#ffffff' : PAL.gold, 0.4 + tw * 0.6, 1.4 + tw * 1.8);
      }
      markerRing.visible = true;
      markerRing.position.set(x, 0.25, y); markerRing.scale.setScalar(7);
      markerRing.material.opacity = 0.35 + 0.25 * Math.sin(t * 3);
    }

    // the rarer things: the last Fire Breath's fireballs, ice floors, the Lightning Beam, scorch marks
    // (fx3d.js draws the fireballs, the Ice Floor and the beam: fx.handles has 'balls', 'ice', 'beam'. These plain
    // versions are the fallback for an fx module without them.)
    function syncRare(g, t) {
      if (!H_('balls')) for (const o of g.balls || []) { count('ball'); glow.add(o.x, 2.5, o.y, PAL.fireball, 1, 5); glow.add(o.x, 2.5, o.y, PAL.fire3, 1, 2.4); }
      if (!H_('ice')) for (const i of g.ice || []) {
        count('ice');
        const v = view(i, 'ice', () => {
          const root = new THREE.Group();
          const m = new THREE.Mesh(geo('discHi', () => new THREE.CircleGeometry(1, 32)), new THREE.MeshBasicMaterial({ color: PAL.ice0, transparent: true, opacity: 0.5, depthWrite: false }));
          m.rotation.x = -Math.PI / 2; m.position.y = 0.1; root.add(m);
          return { root, m, mats: [] };
        });
        v.root.position.set(i.x, 0, i.y); v.m.scale.setScalar(i.r || 30);
        v.m.material.opacity = 0.45 * Math.min(1, ((i.life ?? 7) - (i.t ?? 0)) / 1);
      }
      const b = g.boss, a = b.act;
      if (beamV) beamV.visible = false;
      if (!H_('beam') && a?.kind === 'beam' && a.fired && !b.dead) {
        if (!beamV) {
          beamV = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: PAL.beam, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
          effects.add(beamV);
        }
        count('beam');
        const e = beamEnd(g), w = g.abil.beam.width, fade = Math.min(1, (g.abil.beam.wind + g.abil.beam.dur - a.t) / 0.25);
        beamV.visible = true;
        beamV.position.set(b.x + Math.cos(b.face) * (10 + (e.len - 10) / 2), 8, b.y + Math.sin(b.face) * (10 + (e.len - 10) / 2));
        beamV.scale.set(w * 0.8, e.len - 10, w * 0.8);
        beamV.rotation.set(0, -b.face, -Math.PI / 2);
        beamV.material.opacity = fade * (0.7 + 0.3 * Math.sin(t * 60));
      }
      for (const s of (S.world?.handles?.has("ashes") ? [] : g.ashes || [])) {   // (world3d.js draws the scorches)
        const v = view(s, 'ash', () => {
          const root = new THREE.Group();
          const m = new THREE.Mesh(geo('discHi', () => new THREE.CircleGeometry(1, 32)), new THREE.MeshBasicMaterial({ color: '#1a1410', transparent: true, opacity: 0.55, depthWrite: false }));
          m.rotation.x = -Math.PI / 2; m.position.y = 0.05; root.add(m);
          return { root, m, mats: [] };
        });
        v.root.position.set(s.x, 0, s.y); v.m.scale.setScalar(s.r || 8);
      }
    }

    // ---------------------------------------------------------------------------------------------- the frame

    const S = {
      root, camera, actors, effects, glow, boss, pools, stats,
      game: null, level: null, levelFor: null, epoch: registry.epoch, used: 0,
      clock: 0, lastNow: performance.now(), lastGT: 0, lastGame: null,
      cam: { x: 160, z: 98, dist: 300, pitch: PITCH, lookH: 0, yaw: 0, fov: FOV, aspect: 16 / 9, dt: 0, t: 0, view: null, crop: null, anchorX: 160, anchorZ: 98, fogNear: null, fogFar: null, win: { x: 0, y: 0, w: W, h: H } },
      seen: { x0: 0, y0: 0, x1: W, y1: H },
    };
    const fx = S.fx = createFx(root, {
      THREE, toon, SHARED, PAL, camera, renderer: fxRenderer, quality,
      at: (x, h, y) => new THREE.Vector3(x, h, y),
      mouth: g => boss.mouth(g),
      bossObject: () => boss.object(),
      stacks: () => boss.stacks(),
    });
    const H_ = name => fx.handles?.has?.(name);
    const world3d = S.world = createWorld3D({
      THREE, models, PAL, quality, kit: KIT, actors, effects, glow, count, hooks, view, fromModel, tintView, animate, track, heading,
      boss, camera, level: () => S.level?.L3 || null, levelCtx: () => S.level?.ctx || null, fx: () => S.layers || null, fxApi: () => fx,
    });

    // (the two batches' shaders, before anybody has died or stood still: see warm)
    S.batches = () => { frozenBatch(HERO_CLASSES[0]); stillBatch(HERO_CLASSES[0]); };
    S.clearViews = clearViews;
    // hands every view back to the shared spare lists (a game that is no longer being drawn)
    S.releaseViews = () => { frame++; sweep(); };
    S.viewCount = () => { let n = 0; for (const [, p] of pools) n += p.map.size; return n; };
    // a new run in this state (or the state handed to another game): nothing of the old one is kept
    S.reset = g => { clearViews(); fx.reset?.(); world3d.reset?.(g); };
    S.views = kind => [...(pools.get(kind)?.map.values() || [])];

    // mirrors g into this state's actors and effects (the camera is already placed)
    S.frame = function (g, view, dt, adt, t) {
      curG = g; S.persp = !!view?.perspective;
      frame++;
      for (const k in stats) delete stats[k];
      const e = S.level, L3 = e.L3, ctx = e.ctx;
      // (fx.begin: the effect layers are opened here, so the level and world3d can add to them before fx.update)
      const layers = fx.begin && fx.layers ? (fx.begin(), fx.layers) : null;
      S.layers = layers;
      Object.assign(ctx, { g, view, clock: S.clock, glow, fx: layers, camera, project: S.project, seen: S.seen, world: S.world?.api || null });
      glow.begin();
      // (api.prof = {}: tools get the ms each part of the sync took this frame, as prof.under, prof.boss, …)
      const P = api.prof;
      let p0 = P ? performance.now() : 0;
      const lap = k => { if (P) { const n = performance.now(); P[k] = n - p0; p0 = n; } };
      safe(L3, 'under', g, ctx, adt, t); lap('under');
      boss.sync(g, adt, t); lap('boss');
      syncUnits(g, adt, t); lap('units');
      world3d.sync(g, adt, t); lap('world');
      syncCorpses(g);
      if (!H_('ghosts')) syncGhosts(g);
      if (!H_('loot')) syncLoot(g, t);
      if (!H_('bolts')) syncBolts(g);
      if (!H_('fires')) syncFires(g, t);
      if (!H_('rings')) syncRings(g); else for (const r of g.rings) if (r.col === 'slash' && !H_('slash')) syncSlash(r);
      if (!H_('telegraph')) syncTelegraph(g, t);
      if (!H_('breath')) syncBreath(g, t);
      if (!H_('parts')) syncParts(g, adt); else for (const p of g.parts) if (p.horse) syncHorse(p, p.x, p.y, p.face, p.walk, adt, t);
      if (!H_('drains')) syncDrains(g, t);
      if (!H_('marker')) syncMarker(g, t);
      syncRare(g, t);
      lap('rest');
      safe(L3, 'over', g, ctx, adt, t); lap('over');
      // the aim point, a soft ring on the ground where the mouse is
      if (view.cursor && !view.bare && view.mx != null) { glow.add(view.mx, 0.5, view.my, g.boss.act ? PAL.gold : PAL.cream, 0.35, 3); }
      glow.end();
      sweep();
      fx.update(g, dt, { t, calm: view.calm, mx: view.mx, my: view.my }); lap('fx');
      glow.mat.uniforms.uScale.value = viewportH / (2 * Math.tan(camera.fov * Math.PI / 360));
    };
    // world (x, height, y) → overlay px on the 320×180 HUD canvas
    const _pv = new THREE.Vector3();
    S.project = (x, h, y) => { _pv.set(x, h, y).project(camera); return { x: (_pv.x + 1) / 2 * W, y: (1 - _pv.y) / 2 * H, z: _pv.z }; };
    return S;
  }

  function stateFor(g) {
    let S = states.get(g);
    if (!S) {
      if (slots.length < MAX_STATES) { S = makeState(); slots.push(S); }
      else {
        // (the one drawn longest ago; never the one on the main canvas)
        S = slots.filter(o => o !== mainS).reduce((a, b) => a.used <= b.used ? a : b);
        if (S.game) states.delete(S.game);
        S.releaseViews();
        S.world.reset?.(g);
      }
      S.game = g; S.levelFor = null; S.level = null;
      states.set(g, S);
    }
    S.used = ++useTick;
    return S;
  }

  // ---------------------------------------------------------------------------------------------- camera

  // The camera frames the 2D game's screen: the 320×180 window whose top-left is g.cam (or view.crop, any world
  // rectangle), seen from the south at 52°, as far back as it takes for the whole rectangle to be on screen between
  // the HUD's bands. A level module's camera() may change any of it; R.debugCam overrides everything.
  const fits = new Map();
  let fitCam = null;
  function fitRect(aspect, rw, rh, band) {
    const key = `${aspect.toFixed(3)}|${rw}|${rh}|${band.key}`;
    if (fits.has(key)) return fits.get(key);
    const c = fitCam ||= new THREE.PerspectiveCamera(FOV, aspect, 5, 6000);
    c.fov = FOV; c.aspect = aspect; c.updateProjectionMatrix();
    const pts = [], v = new THREE.Vector3();
    for (const x of [-rw / 2, 0, rw / 2]) for (const z of [-rh / 2, 0, rh / 2]) { pts.push([x, 0, z]); if (band.head) pts.push([x, band.head, z]); }
    const project = (D, tz) => {
      c.position.set(0, Math.sin(PITCH) * D, tz + Math.cos(PITCH) * D); c.lookAt(0, 0, tz); c.updateMatrixWorld();
      let x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { v.set(p[0], p[1], p[2]).project(c); x1 = Math.max(x1, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      return { x1, y0, y1 };
    };
    const center = D => { let tz = 0; for (let i = 0; i < 12; i++) { const r = project(D, tz); tz -= ((r.y0 + r.y1) / 2 - (band.top + band.bot) / 2) * D * 0.35; } return tz; };
    let lo = 40, hi = 4000;
    for (let i = 0; i < 26; i++) {
      const D = (lo + hi) / 2, r = project(D, center(D));
      if (r.x1 <= band.side && r.y1 - r.y0 <= band.top - band.bot) hi = D; else lo = D;
    }
    const out = { dist: hi, dz: center(hi) };
    fits.set(key, out);
    return out;
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  // the ground the camera can see, as a box in world px (far rays that miss the ground stop at 2600)
  function seenGround(camera, out) {
    out.x0 = out.y0 = 1e9; out.x1 = out.y1 = -1e9;
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) {
      ray.setFromCamera(ndc.set(nx, ny), camera);
      const d = ray.ray.distanceToPlane(plane);
      ray.ray.at(d == null || d > 2600 ? 2600 : d, hit);
      out.x0 = Math.min(out.x0, hit.x); out.x1 = Math.max(out.x1, hit.x); out.y0 = Math.min(out.y0, hit.z); out.y1 = Math.max(out.y1, hit.z);
    }
    return out;
  }

  const _z = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), SUN_OFF = new THREE.Vector3(-150, 230, -120);
  function placeCamera(S, g, view, aspect, dt) {
    const cam = S.cam, camera = S.camera, e = S.level;
    const crop = view.crop || null, gc = g.cam || { x: 0, y: 0 };
    const win = crop || { x: gc.x, y: gc.y, w: W, h: H };
    const f = fitRect(aspect, win.w, win.h, crop ? BAND_CROP : BAND_PLAY);
    Object.assign(cam, {
      x: win.x + win.w / 2, z: win.y + win.h / 2 + f.dz, dist: f.dist, pitch: PITCH, lookH: 0, yaw: 0, fov: FOV,
      aspect, dt, t: S.clock, view, crop, win,
      anchorX: win.x + win.w / 2, anchorZ: win.y + win.h / 2, fogNear: null, fogFar: null,
    });
    e.ctx.g = g; e.ctx.view = view; e.ctx.clock = S.clock;
    safe(e.L3, 'camera', g, cam, e.ctx);
    scene.fog.near = cam.fogNear ?? cam.dist * 1.04; scene.fog.far = cam.fogFar ?? cam.dist * 4.1;
    if (REAL) scene.fog.far *= 1.6;   // (clearer air: the haze is for the distance, not the field)
    let { x, z, dist, pitch, lookH, yaw } = cam;
    // (tests: R.debugCam = { x, y, dist, pitch, h, yaw } puts the camera anywhere; yaw swings it round its target:
    // 0 looks from the south, as the game does)
    const dc = api.debugCam;
    if (dc) { x = dc.x; z = dc.y; dist = dc.dist ?? 80; pitch = dc.pitch ?? 0.6; lookH = dc.h ?? 4; yaw = dc.yaw || 0; }
    const pv = !dc && view.perspective;
    // Cut past nearby scenery behind the player, leaving room for the full tail and wings.
    const near = pv ? (pv.first ? 2 : 29) : 5;
    if (pv) {
      const b = g.boss, dx = Math.cos(b.face), dz = Math.sin(b.face);
      x = cam.anchorX = b.x; z = cam.anchorZ = b.y;
      cam.fov = pv.first ? 72 : 62;
      scene.fog.near = 95; scene.fog.far = 325;
      const offset = pv.first ? 6 : -54;
      const lift = (b.z || 0) + (b.act?.kind === 'charge' ? b.act.z || 0 : 0);
      const bob = !view.calm && b.moving ? .18 * Math.sin(b.walk * 2) : 0;
      const height = pv.first ? 10.5 + bob : 21 + 54 * Math.tan(pv.pitch);
      const pos = camera.position.set(x + offset * dx, height + lift, z + offset * dz);
      camera.lookAt(pos.x + dx, pos.y - Math.tan(pv.pitch), pos.z + dz);
    } else {
      camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.lookAt(x, lookH, z);
    }
    if (camera.aspect !== aspect || camera.fov !== cam.fov || camera.near !== near) {
      camera.aspect = aspect; camera.fov = cam.fov; camera.near = near; camera.updateProjectionMatrix();
    }
    // screen shake (Settings: calm turns it off)
    const s = g.shake > 0 && !view.calm ? Math.ceil(g.shake * 4) * (pv ? .1 : 1) : 0;
    if (s) {
      const ox = (Math.floor(g.t * 40) % 2) ? s : -s, oy = ((Math.floor(g.t * 33) % 2) ? s : -s) * 0.6;
      camera.position.x += ox * 0.6; camera.position.y += oy * 0.6;
    }
    camera.updateMatrixWorld();
    if (pv) Object.assign(S.seen, { x0: x - 335, x1: x + 335, y0: z - 335, y1: z + 335 });
    else seenGround(camera, S.seen);

    // the sky, hills and clouds, and the sun with its shadow box, stand round the anchor (the middle of the window,
    // unless the level says otherwise). The shadow box moves in whole shadow texels, so shadows do not swim.
    backdrop.position.set(cam.anchorX - 160, 0, cam.anchorZ - 98);
    _z.copy(SUN_OFF).normalize(); _r.set(0, 1, 0).cross(_z).normalize(); _u.copy(_z).cross(_r);
    const tx = 500 / SHADOW, ty = 380 / SHADOW;
    hit.set(cam.anchorX, 0, cam.anchorZ);
    const du = Math.round(hit.dot(_r) / tx) * tx - hit.dot(_r), dv = Math.round(hit.dot(_u) / ty) * ty - hit.dot(_u);
    hit.addScaledVector(_r, du).addScaledVector(_u, dv);
    sun.target.position.copy(hit); sun.position.copy(hit).add(SUN_OFF);
    sun.target.updateMatrixWorld();
    placeLevel(e, { x, z }, S.seen);
  }

  // ---------------------------------------------------------------------------------------------- drawing

  let mainS = null, mainArgs = null, lastCloud = performance.now();
  const pendingLevels = new Set();
  const _size = new THREE.Vector2();

  // draws game g through its state; vp: null for the whole canvas, or { w, h } device px of a viewport already set
  // (compile: everything but the drawing itself, with compile(camera) called in its place: see warm)
  function drawState(S, g, view, vp, compile = null) {
    const now = performance.now(), dt = Math.min(0.1, (now - S.lastNow) / 1000);
    S.lastNow = now; S.clock += dt;
    const t = view.frozen ? g.t : S.clock;
    // the characters animate on the game's own clock, so a pause or a test's frozen step holds or jumps them exactly
    // as the rules do; the title (where no time passes in g) breathes on the wall clock
    let gdt = g.t - S.lastGT;
    if (g !== S.lastGame) {
      // (another game in this state: its people are not the last one's, and its boss has not been walking)
      gdt = 0; S.lastGame = g;
      const bv = S.boss.view(); if (bv) bv.st = null;
    }
    S.lastGT = g.t;
    const adt = view.live ? dt : clamp(gdt, 0, 30);
    // new models arrived: every view is made again from the registry
    if (dressed !== registry.epoch) { dressed = registry.epoch; dress(); }   // (new files: this game's own models go back in)
    if (freeEpoch !== registry.epoch) { freeEpoch = registry.epoch; for (const l of freeViews.values()) l.length = 0; }
    if (S.epoch !== registry.epoch) { S.epoch = registry.epoch; S.clearViews(); S.levelFor = null; gov.hold(1500); }
    // a game that has not been drawn for a while gives its views up (it gets others if it is ever drawn again)
    for (const o of slots) if (o !== S && o !== mainS && now - o.lastNow > 1500 && o.viewCount()) o.releaseViews();
    if (S.levelFor !== g.map || !S.level) {
      S.level = acquireLevel(g.map, g); S.levelFor = g.map;
      // (its models may not be here yet: fetch them; the level is built again when they land)
      const id = g.map.level?.id;
      if (id && !api.levelReady(id) && !pendingLevels.has(id)) { pendingLevels.add(id); api.ensureLevel(id).finally(() => pendingLevels.delete(id)); }
    }
    const e = S.level;
    e.used = ++useTick;
    for (const o of slots) o.root.visible = o === S;
    for (const o of levelCache.values()) o.group.visible = o === e;
    applyPalette(e.L3.palette);
    const w = g.map.wind;
    if (w) SHARED.uWind.value.set(w.x || 0, w.y || 0); else SHARED.uWind.value.set(6, -3);
    SHARED.uTime.value = S.clock;
    renderer.getDrawingBufferSize(_size);
    const pw = vp ? vp.w : _size.x, ph = vp ? vp.h : _size.y;
    viewportH = ph;
    placeCamera(S, g, { ...view }, pw / Math.max(1, ph), dt);
    const cdt = Math.min(0.1, (now - lastCloud) / 1000); lastCloud = now;
    for (const c of clouds) { c.position.x += (SHARED.uWind.value.x || 4) * cdt * 2; if (c.position.x > 1800) c.position.x -= 2900; }
    const t1 = performance.now();
    S.frame(g, view, dt, adt, t);
    const t2 = performance.now();
    // the tier in force: the small folk's outlines, and how often the shadow map is drawn again
    if (Q.T.outline > 0) S.camera.layers.enable(1); else S.camera.layers.disable(1);
    if (Q.T.shadowEvery > 1) {
      renderer.shadowMap.autoUpdate = false;
      // (a picture drawn for another canvas has its own casters: it draws the map, and so does the frame after it)
      if (vp || Q.shadowDirty || ++Q.shadowTick % Q.T.shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
      Q.shadowDirty = !!vp;
    }
    // (the real look's main picture goes through its post chain; a picture for another canvas and the two lowest
    // tiers are drawn straight, with the same light and the renderer's own tone mapping)
    if (real) {
      renderer.info.reset();
      // the boss's coat: every layer at the top tier, every other one below it, none at the two lowest
      const bv = S.boss.view(), step = Q.tier >= 4 ? 1 : Q.tier >= 2 ? 2 : 0;
      if (bv?.shells?.length && bv.shellStep !== step) { setShellDetail(bv.shells, step); bv.shellStep = step; }
    }
    if (compile) { compile(S.camera); return; }
    const draw = () => { if (real && !vp && Q.tier >= 2 && api.post !== false) real.render(S.camera); else renderer.render(scene, S.camera); };
    const hidden = !api.debugCam && view.perspective?.first && S.boss.object();
    if (hidden?.visible) {
      hidden.visible = false;
      try { draw(); } finally { hidden.visible = true; }
    } else draw();
    // (tests: where this frame's time went, in ms: before the sync, the sync of g into views, the draw)
    const t3 = performance.now();
    S.ms = [Math.round(t1 - now), Math.round(t2 - t1), Math.round(t3 - t2)];
    if (api.prof) { api.prof.pre = t1 - now; api.prof.sync = t2 - t1; api.prof.draw = t3 - t2; }
  }

  function render(g, view = {}) {
    // the governor: every real frame's length; it answers with a tier now and then
    const now = performance.now();
    if (Q.auto && Q.lastAt && !(typeof document !== 'undefined' && document.hidden)) { const to = gov.frame(now - Q.lastAt); if (to != null) setTier(to); }
    Q.lastAt = now;
    if (jobs.length) flushJobs();
    const S = stateFor(g);
    mainS = S; mainArgs = [g, view];
    drawState(S, g, view, null);
    // (a run that has moved to another level: what was too much for the last one may be fine here)
    const id = !view.bare && S.level?.L3.id;
    if (id && id !== Q.levelId) { Q.levelId = id; gov.relax(); noteKnown(id); }   // (and this browser has now been there)
  }

  // Gets a game's first picture ready without drawing it: its level is built and every shader it needs is handed to the
  // driver, which compiles them on its own threads while the page goes on animating. Drawn cold instead, the first
  // picture waits for all of them inside one frame: seconds, on Windows. Resolves when they are done (or after
  // WARM_MAX: the picture is then drawn anyway and waits for what is left).
  const WARM_MAX = 20000;
  // Whoever can turn up later (heroes, adds, the level's critters) is not in the scene yet, and would stop the game
  // for its shaders when it did: the fen's first wave of steers was half a second on a fast PC. Two copies of each
  // model are kept here, never drawn, which also keeps their programs alive.
  const casts = new WeakMap();
  function cast() {
    const recs = [models.boss, models.bareBoss, models.heroBase, models.rider, models.horse, ...['hero', 'pet', 'critter', 'add', 'extra'].flatMap(k => Object.values(models[k] || {}))];
    const shots = ['arrow', 'frost_bolt', 'shadow_bolt'].map(k => models.props?.[k]?.scene).filter(Boolean);   // (fx3d's)
    return shots.concat(recs.filter(r => r?.scene && r.clips).flatMap(r => {
      if (!casts.has(r)) {
        // (solid, and see-through: whoever is fading in or out is drawn with a shader of its own)
        const solid = instantiate(r, { outline: 0.1 }), faded = instantiate(r, {});
        for (const m of faded.mats) m.transparent = true;
        casts.set(r, [solid.scene, faded.scene]);
      }
      return casts.get(r);
    }));
  }
  // the boss as it stands, see-through (its coat and its parts are put together at run time, so no model has them)
  function ghostBoss(S) {
    const b = S.boss.object();
    if (!b) return [];
    if (!casts.has(b)) {
      const copy = b.clone(true), seen = new Map();
      const one = m => { if (!seen.has(m)) { const c = cloneMat(m); c.transparent = true; seen.set(m, c); } return seen.get(m); };
      copy.traverse(o => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
      casts.set(b, [copy]);
    }
    return casts.get(b);
  }
  async function warm(g, view = {}) {
    const S = stateFor(g);
    let ready = null;
    gov.hold(1500);
    try { S.batches(); } catch (e) { console.warn('[endgame3d] warm', e); }
    drawState(S, g, view, null, cam => {
      const extra = [...cast(), ...ghostBoss(S)];
      ready = real && Q.tier >= 2 && api.post !== false ? real.compile(cam, extra) : Promise.all([scene, ...extra].map(o => renderer.compileAsync(o, cam, scene)));
    });
    await Promise.race([ready, new Promise(r => setTimeout(r, WARM_MAX))]);
    gov.hold(1500);
  }

  // puts tier n in force: pixels, shadow map, grass. Nothing is rebuilt and no shader is compiled.
  function applyTier() {
    const T = Q.T;
    if (Q.size) { const pr = Math.min(Q.size.dpr || 1, T.pr); if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr); }
    if (SHADOW !== shadowSide(T.shadow)) {
      SHADOW = shadowSide(T.shadow);
      sun.shadow.mapSize.set(SHADOW, SHADOW);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    if (T.shadowEvery <= 1) renderer.shadowMap.autoUpdate = true;
    Q.shadowDirty = true;
    for (const e of levelCache.values()) thinGrass(e);
  }
  function setTier(n) {
    n = clamp(Math.round(n), 0, TIER_MAX);
    if (n === Q.tier) return;
    Q.tier = n; Q.T = TIERS[n];
    applyTier();
    if (Q.auto) store.set('endgame3d.tier', String(n));
  }

  // ---------------------------------------------------------------------------------------------- loading

  // What a level needs beside its module's own list: the King's model only stands in the Castle.
  const lateFor = id => id === 'castle' ? ['hero_king.glb'] : [];
  const filesFor = id => [...(level3dFor(String(id)).assets || []), ...lateFor(String(id))];
  // the levels this browser has entered before (their files are in its cache: the title may show them again)
  const known = () => { try { const a = JSON.parse(store.get('endgame3d.levels') || '[]'); return Array.isArray(a) ? a.filter(id => LEVEL_IDS.includes(id)) : []; } catch { return []; } };
  const noteKnown = id => { const a = known(); if (LEVEL_IDS.includes(id) && !a.includes(id)) { a.push(id); store.set('endgame3d.levels', JSON.stringify(a)); } };

  // Another game drawn into a 2D canvas (the Hoard's ability preview, a thumbnail): its own state, the same GL
  // context. It is drawn into a corner of the main canvas and copied out just before the next render() paints over
  // it, so it costs no second pass of the main view and looks exactly the same (same shaders, same colours).
  // view.crop = { x, y, w, h } frames that world rectangle; view.sync copies now (and paints the main view again).
  const jobs = [];
  let jobRaf = 0;
  function renderTo(canvas2d, g, view = {}) {
    const i = jobs.findIndex(j => j.canvas === canvas2d), job = { canvas: canvas2d, g, view };
    if (i >= 0) jobs[i] = job; else jobs.push(job);
    if (view.sync) { flushJobs(); repaintMain(); return; }
    // (nobody called render() this frame: copy out anyway on the next one)
    if (!jobRaf) jobRaf = requestAnimationFrame(() => { jobRaf = 0; if (jobs.length) { flushJobs(); repaintMain(); } });
  }
  function repaintMain() { if (mainArgs) drawState(stateFor(mainArgs[0]), mainArgs[0], mainArgs[1], null); }
  function flushJobs() {
    for (const j of jobs.splice(0)) {
      const cw = j.canvas.width, ch = j.canvas.height;
      if (!cw || !ch) continue;
      renderer.getDrawingBufferSize(_size);
      const k = Math.min(1, _size.x / cw, _size.y / ch), w = Math.max(1, Math.floor(cw * k)), h = Math.max(1, Math.floor(ch * k));
      const pr = renderer.getPixelRatio();
      renderer.setViewport(0, 0, w / pr, h / pr); renderer.setScissor(0, 0, w / pr, h / pr); renderer.setScissorTest(true);
      try { drawState(stateFor(j.g), j.g, j.view, { w, h }); }
      finally { renderer.setScissorTest(false); renderer.setViewport(0, 0, _size.x / pr, _size.y / pr); }
      const c2 = j.canvas.getContext('2d');
      c2.imageSmoothingEnabled = true;
      c2.drawImage(renderer.domElement, 0, _size.y - h, w, h, 0, 0, cw, ch);
      // (view.after(ctx2d): the caller's own drawing over the copied picture, e.g. the Hoard preview's floating texts;
      // R.project(x, h, y, g) gives that game's overlay px)
      if (typeof j.view.after === 'function') { try { j.view.after(c2); } catch (e) { console.warn('[endgame3d] renderTo after', e); } }
    }
  }

  // ---------------------------------------------------------------------------------------------- public

  let levelsSettled = false;
  levelsReady.then(() => { levelsSettled = true; });
  const tmp = new THREE.Vector3();
  const api = {
    debugCam: null,
    prof: null,
    look: REAL ? 'real' : 'toon', real, post: true,   // (post = false: the real look without its post chain, for tests)
    renderer, scene, quality, glInfo,
    get camera() { return (mainS || slots[0])?.camera || null; },
    get fx() { return (mainS || slots[0])?.fx || null; },
    render, renderTo, warm,
    // a new run: forget every view of the game on the main canvas (or of game g)
    reset(g) { const S = g ? states.get(g) : mainS; S?.reset(S.game); },
    // after assets arrive: rebuild everything from the registry
    rebuild() { registry.epoch++; for (const k in envPH) delete envPH[k]; phBoxes.clear(); },
    setSize(w, h, dpr) {
      Q.size = { w, h, dpr: dpr || 1 };
      renderer.setPixelRatio(Math.min(dpr || 1, Q.T.pr));
      renderer.setSize(w, h, false);
    },
    // Quality. setQuality('auto' | a tier's name | 0..4, { save }): auto follows the frame rate, anything else holds
    // that tier; save keeps it for the next visit (localStorage endgame3d.q). qualityInfo(): what is in force.
    setQuality(q, o = {}) {
      const p = parseQuality(q);
      Q.auto = p.auto;
      if (p.tier != null) setTier(p.tier);
      gov.set(Q.tier);
      if (o.save) store.set('endgame3d.q', p.auto ? null : String(q));
      return api.qualityInfo();
    },
    qualityInfo: () => ({ auto: Q.auto, tier: Q.tier, ...Q.T, build: quality, pixelRatio: renderer.getPixelRatio(), shadowMap: SHADOW, frameMs: +gov.mean.toFixed(2), ceiling: gov.ceiling, upWait: gov.upWait, log: gov.log.slice() }),
    tiers: TIERS,
    // (tests: a frame of this length, as if it had been measured; the tier it moved to, or null)
    feedFrame(ms) { const to = gov.frame(ms); if (to != null) setTier(to); return to; },
    // screen (CSS px inside the canvas) → world { x, y } on the ground, through the main view's camera
    pick(cx, cy) {
      if (!mainS) return null;
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, mainS.camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      return { x: hit.x, y: hit.z };
    },
    // world (x, height, y) → overlay px on the 320×180 HUD canvas (z > 1: behind the camera)
    // (g: through the camera of that game's own state, e.g. the Hoard preview drawn with renderTo: px of a 320×180
    // overlay laid over its picture)
    project(x, h, y, g) {
      const S = g ? states.get(g) : mainS;
      if (!S) return { x: 0, y: 0, z: 2 };
      tmp.set(x, h, y).project(S.camera);
      return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, z: tmp.z };
    },
    // a level's own models (LEVELS3D[id].assets): fetched if they are not here yet. Resolves with the files loaded now.
    ensureLevel: id => levelsReady.then(() => loadFiles(filesFor(id))),
    levelReady: id => levelsSettled && filesReady(filesFor(id)),
    // the same in the background, for a level that is about to be entered (the Hoard is open): never awaited
    preloadLevel(id) { if (id && LEVEL_IDS.includes(String(id))) levelsReady.then(() => loadFiles(filesFor(id))).catch(() => {}); },
    // the level after the one game g is on (none after the Castle)
    preloadNext(g) { const n = g?.map?.n; if (n >= 1 && n < 7) api.preloadLevel(LEVEL_IDS[n]); },
    // behind the title: the levels this browser has played before (from its cache, as a rule), so the title's fights
    // can be on them and Continue does not wait; and the Low Wood, which a new run needs next (one small file)
    preloadKnown() { const ids = [...new Set(['forest', ...known()])]; if (ids.length) levelsReady.then(() => loadFiles(ids.flatMap(filesFor))).catch(() => {}); return ids; },
    knownLevels: known,
    levelIdOf: n => LEVEL_IDS[n - 1] || null,
    levels: LEVELS3D,
    // (fx.counts: what fx3d.js drew this frame, for the kinds it took over; added by the effects agent)
    // (tests: the boss's view, and the views of one kind of thing: views('hero:mage'); both of the main game, or of g)
    // the boss alone on a transparent 2D canvas, for the Phenotype screen (boss3d.js; false when it cannot be drawn)
    bossPortrait: (canvas2d, look, yaw, o) => bossPortrait(canvas2d, look, yaw, o),
    bossView: g => (g ? states.get(g) : mainS)?.boss.view() || null,
    views: (kind, g) => (g ? states.get(g) : mainS)?.views(kind) || [],
    stats: g => { const S = g ? states.get(g) : mainS; return { ...(S?.stats || {}), ...(S?.fx.counts || {}), glow: S?.glow.count || 0, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
    // (tests and tools: what is built and kept)
    debug: () => ({
      states: slots.length, levels: [...levelCache.values()].map(e => ({ key: e.key, ...e.counts, tiles: e.tiles.filter(t => t.visible).length })),
      cam: mainS ? { ...mainS.cam, view: undefined } : null, seen: mainS?.seen, epoch: registry.epoch,
      ms: slots.map(o => o.ms), views: slots.map(o => o.viewCount()),
    }),
  };
  return api;
}
