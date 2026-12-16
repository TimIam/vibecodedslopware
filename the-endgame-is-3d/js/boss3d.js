// The Endgame is 3D: the boss. Its view (boss.glb put together for one look, or a placeholder made of primitives), the
// tint of its coat, which clip plays for what it is doing, where its mouth is, where a point on its back is (the
// horse guy climbs it, the sigil glows on it), and a portrait of it alone for the Phenotype screen. render3d.js makes
// one createBoss3D per game it draws and only talks to it through the interface below. docs/engine-boss.md has the
// long version.
//
//   const boss = createBoss3D(ctx)
//   boss.sync(g, dt, t)      once a frame, before the units: makes or remakes the view when the look changes (keyed on
//                            the 2D bossKey: every part, the fur colour, cow skin), places it at g.boss, plays the
//                            hook's clip, tints it (hit flash, evade flicker, dead, beam and summon glow, the vortex),
//                            and adds the sigil and taunt tether to ctx.glow
//   boss.view()              the current view or null: { root, inst?, mats, placeholder?, mouthTip?, st, k, info? }
//   boss.object()            the view's root Object3D or null (fx3d reads it)
//   boss.mouth(g)            THREE.Vector3, the mouth tip of the head it wears, in the world (fire, the beam and
//                            carried things start here)
//   boss.onBack(lx, ly, localYaw, sink, outP, outQ)
//                            world position and rotation of a point on the back, given boss-local px as world.js keeps
//                            u.lx, u.ly (lx toward the head, ly to its right); localYaw 0 faces the head; sink lowers
//                            it into the fur. The height is the top of the parts this look shows (shell, plates,
//                            mushrooms…), and the point follows the body and spine bones through every clip.
//   boss.backTop()           height of the top of the back above the ground (placeholder riders)
//   boss.reset()             drop the view (a new run, new assets); the next sync makes it again
//
//   bossPortrait(canvas2d, look, yaw)   (exported; render3d.js offers it as R.bossPortrait)
//                            the boss alone, lit, walking on the spot, turned by yaw (radians, as g.boss.face), on a
//                            transparent background. Returns false when it cannot be drawn (no model, no WebGL).
//
// ctx (from render3d.js, one per game state):
//   THREE, models, PAL, kit ({ part, grp, sphere, cyl, cone, box, matKit, col }), actors (Group the view is added
//   to), glow ({ add(x, h, y, hex, alpha, size) }), count(kind), hooks (hooks.boss picks the clip), fromModel(rec,
//   opts, fallback, k), tintView(view, opts), animate(view, want, dt), track(view, x, y, g)
//
// The clip hook is bossHook below (exported, and installed as render3d's hooks.boss, where it can still be
// replaced). BOSS_CLIP maps an ability to its clip; BOSS_HIT says where in that clip the blow lands.

import * as THREE from 'three';
import { realm, sugar, moonrise, style as artStyle } from './style3d.js';
import { lightPortrait } from './woodcut.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL, coatRamp, bossKey } from '/the-endgame-is-me/js/art.js';
import { sigilGlow, mouthAt } from '/the-endgame-is-me/js/world.js';
import { patchWorld, addOutline, instantiate, models, SHARED } from './assets3d.js';
import { REAL } from './look3d.js';
import { addShells, ensureFurUv } from './fur3d.js';
import { realStudio } from './real3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

// Sizes against the 2D game's distances: melee heroes stand ~17 px from the boss's centre, so the boss model is drawn
// a little smaller (its snout and horns would otherwise swallow them)
export const BOSS_K = 0.84;
// where each ability's strike lands in its clip (seconds: README-boss.md), and which clip an ability starts with
export const BOSS_HIT = { swipe: 0.22, stomp: 0.85, breath: 0.45, roar: 0.35, tail: 0.30, summon: 0.50, beam: 0.90, ice: 0.30, charge: 0.333 };
export const BOSS_CLIP = { swipe: 'swipe', stomp: 'stomp', breath: 'breath', roar: 'roar', shake: 'shake', tail: 'tail', summon: 'summon', beam: 'beam_wind', ice: 'ice', charge: 'charge_wind', haste: 'haste' };
// the pace each loop was made for (world px a second at timeScale 1)
export const BOSS_PACE = { boss: 23, evade: 25.3, charge: 150 };
const paced = (pace, nat, lo = 0.8, hi = 2.5) => clamp((pace || nat) / nat, lo, hi);
// the last level's leap home (world.js LEAP, not exported): its time is the distance at 220 px/s, 0.25 s at least
const LEAP_SPEED = 220, LEAP_MIN = 0.25;
// how long the touchdown holds the boss (the land clip is at rest by 0.55; a boss that walks off cuts it sooner)
const LAND_LEN = 0.55, LAND_WALK = 0.26;

// Which clip the boss plays: see render3d.js `hooks` for what the result holds. st is the view's own state: pace
// (px/s), hitAge / hits (flinches), landAge / lands (touchdowns), all kept by sync() below.
export function bossHook(b, g, st = {}) {
  if (b.dead) return { clip: 'death', loop: false, fade: 0.3 };
  const a = b.act;
  // dropping in from the sky, or pulled down a cutscene's vortex: paddling in the air
  if ((b.z > 0 && !(b.hopT && a)) || (b.scale ?? 1) < 0.999) return { clip: 'fall', loop: true, alt: ['idle'], fade: 0.1 };
  if (a) {
    const k = a.kind, d = g?.abil?.[k] || {};
    // (an upgraded ability with a shorter wind-up plays its clip faster, so the strike still lands on time)
    const sp = BOSS_HIT[k] && d.wind ? BOSS_HIT[k] / d.wind : 1, n = a.n | 0;
    switch (k) {
      // (the same b.act lives through every strike: a.t rewinds and a.n counts. The clip is pinned to a.t, so it
      // rewinds with it; odd strikes play a twin of the clip, so the rewind is a short crossfade, not a pop)
      case 'swipe': case 'stomp':
        return { clip: n % 2 ? k + '_2' : k, alt: [k], loop: false, key: a, sync: a.t * sp, fade: 0.07 };
      // (the tail comes back the other way on odd strikes, as the slash ring's flip does: tail(0.46) = tail_b(0.15))
      case 'tail':
        return { clip: n % 2 ? 'tail_b' : 'tail', alt: ['tail', 'swipe'], loop: false, key: a, sync: a.t * sp, fade: 0.06 };
      case 'breath': case 'roar': case 'summon': case 'ice':
        return { clip: k, alt: [k === 'ice' ? 'stomp' : 'roar'], loop: false, key: a, sync: a.t * sp, fade: 0.08 };
      case 'shake':
        // the ending: at each rock the Shake is a fond pat (the forepaw lifts and comes down on it, the head dips)
        if (g?.end) return { clip: 'ice', alt: ['shake'], loop: false, key: a, speed: 1.7, fade: 0.06 };
        return { clip: 'shake', loop: false, key: a, sync: a.t, fade: 0.08 };
      case 'beam':
        if (a.fired) return { clip: 'beam_hold', alt: ['roar'], loop: true, fade: 0.05 };
        return { clip: 'beam_wind', alt: ['roar'], loop: false, key: a, sync: a.t * sp, fade: 0.08 };
      case 'charge': {
        if (!a.fired) return { clip: 'charge_wind', alt: ['evade_run', 'walk'], loop: false, key: a, sync: a.t * sp, fade: 0.08 };
        if (a.from && a.start) {
          const T = Math.max(LEAP_MIN, Math.hypot(a.start.x - a.from.x, a.start.y - a.from.y) / LEAP_SPEED);
          return { clip: 'charge_leap', alt: ['evade_run', 'walk'], loop: false, key: 'leap', sync: 0.5 * clamp((a.jt || 0) / T, 0, 1), fade: 0.06 };
        }
        // the skid at the far end (0.15 s): back on its haunches while it comes about
        if (a.back && a.pause > 0) return { clip: 'charge_wind', alt: ['evade_run', 'walk'], loop: false, key: 'skid', sync: 0.3, fade: 0.1 };
        return { clip: 'charge_run', alt: ['evade_run', 'walk'], loop: true, speed: a.back ? 0.85 : 1, fade: 0.07 };
      }
      case 'haste':
        return { clip: 'haste', alt: ['shake'], loop: false, key: a, fade: 0.06 };
    }
  }
  if (b.stunT > 0) return { clip: 'stunned', loop: true, alt: ['idle'], fade: 0.12 };
  if (b.pinned > 0) return { clip: 'pinned', loop: true, alt: ['idle'], fade: 0.12 };
  if (st.landAge < (b.moving ? LAND_WALK : LAND_LEN)) return { clip: 'land', loop: false, alt: ['idle'], key: 'land' + st.lands, fade: 0.04 };
  if (b.evade) return { clip: 'evade_run', loop: true, alt: ['walk'], speed: paced(st.pace, BOSS_PACE.evade, 0.6, 2.2), soft: true };
  if (b.moving) {
    // zoomies: the bounding gallop; carrying: the head-high walk; slowed (the Minotaur's roar): the walk at its pace
    if (b.haste > 0 && st.pace > 34 && !b.carry) return { clip: 'evade_run', loop: true, alt: ['walk'], speed: paced(st.pace, BOSS_PACE.evade, 1, 2.3), soft: true, fade: 0.15 };
    return { clip: b.carry ? 'carry' : 'walk', alt: ['walk'], loop: true, speed: paced(st.pace, BOSS_PACE.boss, b.slowT > 0 ? 0.3 : 0.5, 2.4), soft: true, fade: 0.2 };
  }
  if (st.hitAge < 0.3 && !b.carry) return { clip: 'hit', loop: false, alt: ['idle'], key: 'hit' + st.hits, soft: true, fade: 0.05 };
  return { clip: b.carry ? 'carry_idle' : 'idle', alt: ['idle'], loop: true, soft: true, fade: 0.3 };
}

// the stand-in made of primitives, used while boss.glb is missing
export function bossPlaceholder(look, kit) {
  const { part, grp, sphere, cyl, cone, box, matKit, col } = kit;
  const R = coatRamp(look || {});
  const { mats, M } = matKit();
  const fur = M(R[3]), furD = M(R[1]), furM = M(R[2]), furL = M(R[4]);
  const horn = M(PAL.horn), hornD = M(PAL.hornD), eye = M(PAL.eye, { emissive: col('#4a3800') }), ink = M('#1c1410'), snout = M(PAL.snout), mouth = M(PAL.mouth);
  const root = new THREE.Group(), body = grp(root);
  part(body, sphere(), fur, [0, 11, 0], [11, 6.6, 6.8]);                 // the barrel of a body
  part(body, sphere(), furL, [1.5, 8.6, 0], [8.4, 3.6, 5.4]);            // a paler belly
  part(body, sphere(), furD, [-1.5, 14.2, 0], [9.2, 4.6, 6]);            // the shaggy back
  for (let i = 0; i < 6; i++) part(body, cone(), furD, [-8 + i * 3, 18 - Math.abs(i - 2.5) * 0.7, (i % 2 ? 1 : -1) * 0.8], [1.6, 3.4, 1.6], [0, 0, 0.5 - i * 0.05]);   // tufts
  const head = grp(body, [9.5, 13.5, 0]);
  part(head, sphere(), fur, [0, 0, 0], [4.6, 4.2, 4.4]);
  part(head, sphere(), furD, [-1.4, 1.6, 0], [3.4, 3, 4.2]);               // brow ridge of fur
  part(head, cyl(), snout, [4.6, -1.2, 0], [2.3, 5.4, 2.6], [0, 0, -Math.PI / 2]);   // the long snout
  part(head, sphere(), ink, [7.4, -0.8, 0], [1.1, 0.9, 1.5]);              // nose
  const jaw = grp(head, [2.2, -2.8, 0]);
  part(jaw, box(), snout, [2.6, 0, 0], [5.6, 1.1, 3.6]);
  part(jaw, box(), mouth, [2.6, 0.6, 0], [4.8, 0.3, 2.8]);
  for (const s of [-1, 1]) {
    part(head, sphere(), eye, [2.6, 1.3, s * 2.5], [0.95, 0.95, 0.95]);
    part(head, sphere(), ink, [3.3, 1.4, s * 2.75], [0.45, 0.55, 0.45]);
    // bull horns: out to the side, then sweeping up
    const hb = grp(head, [0.2, 2.8, s * 3.4], [s * 0.9, 0, 0]);
    part(hb, cone(), horn, [0, 2.4, 0], [1.1, 5, 1.1]);
    const tip = grp(hb, [0, 4.6, 0], [s * -1.1, 0, 0]);
    part(tip, cone(), hornD, [0, 1.4, 0], [0.7, 3, 0.7]);
  }
  const mouthTip = new THREE.Object3D(); mouthTip.position.set(8.4, -2.4, 0); head.add(mouthTip);
  const legs = [];
  for (const [lx, lz] of [[6.2, 4.2], [6.2, -4.2], [-6.2, 4.2], [-6.2, -4.2]]) {
    const hip = grp(body, [lx, 9.5, lz]);
    part(hip, cyl(), furM, [0, -4.4, 0], [2.1, 9, 2.1]);
    part(hip, sphere(), furD, [0.6, -8.7, 0], [2.6, 1.1, 2.3]);
    for (const c of [-1, 0, 1]) part(hip, cone(), horn, [2.9, -9.1, c * 1], [0.4, 1.4, 0.4], [0, 0, -Math.PI / 2]);
    legs.push(hip);
  }
  const tail = grp(body, [-10.5, 12.5, 0], [0, 0, 0.9]);
  part(tail, cyl(), fur, [0, -4, 0], [1, 8, 1]);
  part(tail, sphere(), furD, [0, -8.6, 0], [2.1, 2.6, 2.1]);
  addOutline(root, 0.3);
  return { root, body, head, jaw, legs, tail, mats, mouthTip, placeholder: true };
}

// ------------------------------------------------------------------------------------------------ the look

// boss.glb holds every look option as its own skinned mesh node on one armature: `core`, `<slot>_<index>_<name>`,
// and `limbs_<index>_<name>__legs<j>` (one per leg count). docs/boss-rig.md §1 is the contract.
const SLOT = /^(head|horns|neck|back|tail|limbs|legs)_(\d+)_[A-Za-z0-9]+(?:__legs(\d+))?$/;
const PARTS = ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs'];
const partsKey = look => PARTS.map(p => look?.[p] | 0).join('.');
// the part nodes of a boss scene (a clone or the loaded one) that this look does not show
function hiddenParts(scene, look) {
  const off = [], legs = [];
  let hideLegs = false;
  scene.traverse(o => {
    const m = SLOT.exec(o.name || '');
    if (!m) return;                                   // core, bones, primitives of a node, anything unknown
    let vis = +m[2] === (look?.[m[1]] | 0);
    if (vis && m[3] !== undefined) vis = +m[3] === (look?.legs | 0);
    if (!vis) off.push(o);
    else if (o.userData?.hide_legs) hideLegs = true;  // (tentacles are the whole leg)
    if (vis && m[1] === 'legs') legs.push(o);
  });
  return hideLegs ? off.concat(legs) : off;
}

// Cow Skin (art.js): a white coat with patches of the picked fur colour, or near black over the natural brown
const COW_PATCH = '#46352a';   // (art.js COW_DARK's light end; COLOR_0 shades it down to near black)
function coatTint(look) {
  // Give each variant the same material language as its default body.
  const trim = moonrise ? {
    skin:'#d97a50', nose:'#271627', horn:'#ffe3a1', claw:'#ffddb2',
    plate:'#216274', plate_light:'#ffd17b', shell:'#196678', shell_seam:'#ffd16b',
    cap:'#ee432a', cap_dot:'#ffe791', stem:'#eac38c', wing:'#17395b', wing_bone:'#eab367',
    beak:'#ef7338', beak_yellow:'#ffcc64', hoof:'#2e1c33', talon:'#ffba64', tentacle:'#bf3742',
    frill:'#b82d2a', frill_stripe:'#ffba55', club:'#272139', sting:'#ffa73e', tail_tip:'#ffc05b',
    leather:'#47263a', metal:'#ffb94e', spike:'#ffe4b0', sclera:'#ffebbc', eye:'#09baba',
  } : {};
  if (look?.cow) return { ...trim, fur: coatRamp(look)[4], fur_spot: look.fur ? coatRamp({ fur: look.fur })[4] : COW_PATCH };
  if (look?.fur) { const c = coatRamp(look)[4]; return { ...trim, fur: c, fur_spot: c }; }
  return moonrise ? { ...trim, fur:'#ff562b', fur_spot:'#fdb849' } : null;
}

// What is known about one set of parts of one boss model, made once: the top of what shows in the bind pose on a
// 1 px grid of boss-local x, z (for the rider and the sigil), how far it reaches (for the portrait), and the merged
// geometry of each material (one draw each).
const infos = new WeakMap();          // record -> Map(partsKey -> info)
const NO_SEAT = /^(leaf|wing|wing_bone|glint)$/;   // (nobody sits on the sprout's leaves or a wing's membrane)
const SEAT_MAX = 15.6;                // (model units: a plate's or a mushroom's top; antlers and tall tails are not seats)
function infoOf(rec, look, scene) {
  let byKey = infos.get(rec);
  if (!byKey) infos.set(rec, byKey = new Map());
  const key = partsKey(look) + (realm && look.cow ? '|bare' : '');
  let info = byKey.get(key);
  if (info) { byKey.delete(key); byKey.set(key, info); return info; }
  info = { key, grid: new Map(), reach: 0, top: 0, geo: new Map() };
  const p = new THREE.Vector3();
  info.belfry = artStyle === 'choir' && !look.cow && !look.back;
  info.boiler = artStyle === 'brass' && !look.cow && !look.back;   // (Brasswick's back: a boiler to climb, and stacks that smoke)
  const longNeck = (look?.neck | 0) === 3;
  scene.traverse(o => {
    if (!o.isSkinnedMesh || o.userData.outline) return;
    const role = (o.material?.name || '').toLowerCase();
    const node = SLOT.exec(o.name || '') || SLOT.exec(o.parent?.name || '');
    const slot = node ? node[1] : 'core';
    const seat = !NO_SEAT.test(role) && slot !== 'tail' && slot !== 'horns' && slot !== 'head';
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
      // (the Long neck carries the head and horns 3.6 forward and 2.2 up once the bone is moved)
      const far = Math.hypot(p.x, p.z) + (longNeck && (slot === 'head' || slot === 'horns') ? 3.6 : 0);
      if (far > info.reach) info.reach = far;
      if (p.y > info.top) info.top = p.y;
      if (!seat) continue;
      const k = Math.round(p.x) + ',' + Math.round(p.z);
      if (!(info.grid.get(k) >= p.y)) info.grid.set(k, p.y);
    }
  });
  if (longNeck) info.top += 2.2;
  byKey.set(key, info);
  // (a session in the Phenotype screen can try many looks: the oldest ones' merged geometry is let go)
  while (byKey.size > 24) { const [k0, old] = byKey.entries().next().value; for (const g of old.geo.values()) g.dispose(); byKey.delete(k0); }
  return info;
}

// A view of boss.glb wearing one look: the parts the look does not show are taken out of the clone, the head bone is
// moved for the Long neck, what is left is folded into one skinned mesh per material on one skeleton (13 draws for
// the default look instead of 26), the coat is tinted, and the hull outline is put on. null if there is no model.
function buildBoss(look = {}, { outline = 0.3 } = {}) {
  const bare = look.cow && models.bareBoss;
  const rec = bare || models.boss;
  if (!rec) return null;
  const inst = instantiate(rec, { outline: 0, tint: coatTint(look) });
  if (bare) for (const mat of inst.mats) patchWorld(mat, { key: '-bare', fur: true });
  const scene = inst.scene;
  for (const o of hiddenParts(scene, look)) o.parent?.remove(o);
  // (boss-rig.md 1.2: no clip moves the head bone, so once is enough)
  if ((look.neck | 0) === 3) {
    const head = scene.getObjectByName('head'), to = scene.getObjectByName('head_long');
    if (head && to) head.position.copy(to.position);
  }
  // Strip equipment before computing bounds and merging. Cow Skin keeps the
  // selected head, horns, back, tail and limbs on the very same skeleton.
  if (realm && look.cow) {
    const gear = [];
    scene.traverse(o => { if (o.material?.userData?.role?.startsWith('gear_')) gear.push(o); });
    for (const o of gear) o.removeFromParent();
  }
  const info = infoOf(rec, look, scene);
  // fold the parts together, material by material
  const byMat = new Map();
  scene.traverse(o => { if (o.isSkinnedMesh && !Array.isArray(o.material)) { const l = byMat.get(o.material) || []; l.push(o); byMat.set(o.material, l); } });
  const all = [...byMat.values()].flat(), first = all[0];
  const same = first && all.every(o => o.bindMatrix.equals(first.bindMatrix) && o.matrixWorld.equals(first.matrixWorld) && o.skeleton.bones.length === first.skeleton.bones.length);
  const shells = [];
  let coat = 0;   // (how far the shell fur stands off the back: what rides the back is lifted by it)
  if (same) {
    const home = scene.getObjectByName('Boss') || scene;
    let i = 0;
    const merged = [];
    for (const [mat, parts] of byMat) {
      const gk = (mat.name || 'mat') + '#' + i++;
      let geo = info.geo.get(gk);
      if (!geo) {
        // (real look: a part with no UV map joins the furred ones bare, so they still fold into one mesh)
        if (REAL && parts.some(o => o.geometry.attributes.uv) && !parts.every(o => o.geometry.attributes.uv)) for (const o of parts) ensureFurUv(o.geometry);
        geo = parts.length > 1 ? mergeGeometries(parts.map(o => o.geometry), false) : parts[0].geometry;
        if (!geo) continue;                                   // (parts that do not fit together stay as they are)
        info.geo.set(gk, geo);
      }
      const mesh = new THREE.SkinnedMesh(geo, mat);
      mesh.name = 'boss_' + (mat.name || 'mat');
      mesh.bind(first.skeleton, first.bindMatrix);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.frustumCulled = false;                             // (the bind-pose bounds do not follow a rear or a fall)
      // (the sprout's thin leaves and the eye glints get a heavy rim from the hull outline: they go without)
      if (/^(leaf|glint)/.test(mat.userData.role || mat.name || '') || (sugar && /^(ink|eye|mint|blush|honey|cherry)$/.test(mat.userData.role))) mesh.userData.noOutline = true;
      for (const o of parts) o.parent?.remove(o);
      home.add(mesh);                                         // (on the armature, where the parts hung)
      merged.push(mesh);
    }
    // the real look's coat: shell fur on every mesh whose material asks for it (fur3d.js)
    if (REAL) for (const mesh of merged) { const got = addShells(mesh, inst); if (got.length) coat = Math.max(coat, (+got[0].material.userData.uniforms.uFurLen.value || 0) * 0.35); shells.push(...got); }
  }
  if (outline) addOutline(scene, outline);
  // the twins of the clips that strike twice in one cast (see bossHook)
  for (const n of ['swipe', 'stomp']) { const c = inst.byName.get(n); if (c && !inst.byName.has(n + '_2')) { const c2 = c.clone(); c2.name = n + '_2'; inst.byName.set(n + '_2', c2); } }
  scene.scale.multiplyScalar(BOSS_K);
  const root = new THREE.Group(); root.add(scene);
  // which mouth: mouth_<head>, the tip of the head it wears (boss-rig.md 1.3)
  const mouthTip = scene.getObjectByName('mouth_' + (look.head | 0)) || inst.mouth;
  if (sugar && mouthTip) {
    // The pony carries her muzzle a little higher. Translate the attachment
    // in bind space so breath, beams and carried units follow the new jaw.
    scene.updateMatrixWorld(true);
    const tip = mouthTip.getWorldPosition(new THREE.Vector3());
    tip.y += 2;
    mouthTip.position.copy(mouthTip.parent.worldToLocal(tip));
  }
  // Brasswick's mammoth breathes out of its trunk: the end of the nozzle tools/brass.mjs sculpts, in bind space.
  if (artStyle === 'brass' && mouthTip && !(look.head | 0)) {
    const hb = scene.getObjectByName('head');
    if (hb) {
      scene.updateMatrixWorld(true);
      let sk = null; scene.traverse(o => { if (o.isSkinnedMesh && !sk) sk = o; });
      const ix = sk ? sk.skeleton.bones.indexOf(hb) : -1;
      if (ix >= 0) { hb.add(mouthTip); mouthTip.rotation.set(0, 0, 0); mouthTip.scale.setScalar(1); mouthTip.position.set(23.4, 7.4, 0).applyMatrix4(sk.skeleton.boneInverses[ix]); }
    }
  }
  const bone = n => scene.getObjectByName(n) || null;
  return { root, inst, mats: inst.mats, mouthTip, k: BOSS_K, info, shells, coat, bones: { body: bone('body'), spine: bone('spine'), neck: bone('neck'), head: bone('head') } };
}

// what a view is keyed on: the 2D game's own key for a look (every part, the fur colour, cow skin)
const lookKey = look => artStyle + '|' + bossKey(look || {}) + (models.boss ? '|glb' : '|ph');

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ax = new THREE.Vector3();
// Leans a bone by `ang` about the boss's own sideways axis (positive: nose down), on top of what the clip gave it.
// Called after the mixer, which writes the bone afresh every frame.
function nod(v, bone, ang) {
  if (!bone?.parent || !ang) return;
  bone.parent.getWorldQuaternion(_qa);                               // (last frame's: near enough)
  v.root.getWorldQuaternion(_qb);
  _ax.set(0, 0, 1).applyQuaternion(_qb);
  _qb.setFromAxisAngle(_ax, -ang);
  bone.quaternion.premultiply(_qa).premultiply(_qb).premultiply(_qa.invert());
}

export function createBoss3D(ctx) {
  const { kit, actors, glow, count, hooks, tintView, animate, track } = ctx;

  let bossV = null, bossKeyNow = '';
  const tmp = new THREE.Vector3();

  const make = look => buildBoss(look) || bossPlaceholder(look, kit);

  function sync(g, dt, t) {
    const b = g.boss, look = g.look || {};
    const key = lookKey(look);
    if (!bossV || key !== bossKeyNow) {
      // (a new look mid-game: the new view takes up the old one's clocks, so nothing restarts)
      const st = bossV?.st;
      if (bossV) actors.remove(bossV.root);
      bossV = make(look); bossKeyNow = key;
      if (st) bossV.st = st;
      actors.add(bossV.root);
    }
    const v = bossV, a = b.act;
    const sc = b.scale ?? 1, sucked = sc < 0.999;
    v.root.visible = sc > 0.02;
    count('boss');
    let lift = b.z > 0 ? b.z : 0, jx = 0, jz = 0, yaw = b.face;
    // (the 2D sprite hops 3 px winding a stomp; the model rears up in its clip instead)
    if (a?.kind === 'stomp' && !a.fired && v.placeholder) lift += a.t / g.abil.stomp.wind * 3;
    if (a?.kind === 'charge' && a.z > 0) lift += a.z;
    if (v.placeholder) {
      if (a?.kind === 'shake') jx = Math.sin(a.t * 60) * 0.8;
      if (b.stunT > 0 || b.pinned > 0) jx = Math.sin(t * 40) * 0.6;
    }
    // sucked down a cutscene's vortex: spinning through the 2D sprite's headings, 12 of 32 a second
    if (sucked) yaw += g.t * 12 / 32 * TAU;
    const st = v.placeholder ? (v.st ||= {}) : track(v, b.x, b.y, g);
    // The charge runs out and comes home with its facing locked: the 2D sprite slides home backwards. The model
    // comes about in the skid instead, gallops (or leaps) home head first, and turns back when it is there.
    const homing = a?.kind === 'charge' && a.fired && a.back;
    st.turn = st.turn || 0;
    st.turn = homing ? Math.min(Math.PI, st.turn + dt * 22) : Math.max(0, st.turn - dt * 13);
    yaw += st.turn;
    // wading (the fen's shallows and flooded craters: wherever the level's own bossSlow() says the going is slow), the
    // boss stands 1.5 px deep in it, as the steers and the Minotaur do
    let slow = 1;
    if (!(lift > 0) && !sucked) { try { slow = g.map.level?.bossSlow?.(g, b.x, b.y) ?? 1; } catch { slow = 1; } }
    st.wade = (st.wade || 0) + ((slow < 1 ? 1.5 : 0) - (st.wade || 0)) * Math.min(1, (dt || 0.016) * 6);
    lift -= st.wade;
    v.root.position.set(b.x + jx, lift, b.y + jz);
    v.root.rotation.set(0, -yaw, 0);
    v.root.scale.setScalar(sc);
    // touchdowns: the drop into a level, and the leap home
    const air = b.z > 0 || (a?.kind === 'charge' && a.z > 0);
    if (st.air && !air && !b.dead) { st.lands = (st.lands || 0) + 1; st.landAge = 0; }
    st.air = air; st.landAge = (st.landAge ?? 9) + dt;
    // (an ability, a stun or a pin straight after a touchdown ends it: the land clip must not start again after them)
    if (a || b.stunT > 0 || b.pinned > 0) st.landAge = 9;
    // the placeholder's own animation
    if (v.placeholder) {
      const ph = b.walk / 8.8 * TAU;
      const mv = b.moving ? 1 : 0;
      v.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45 * mv; l.rotation.x = 0; });
      v.body.position.y = Math.abs(Math.sin(ph)) * 0.6 * mv;
      v.body.rotation.set(0, 0, 0);
      v.head.rotation.set(0, 0, Math.sin(t * 1.4) * 0.04);
      v.jaw.rotation.z = 0;
      v.tail.rotation.set(Math.sin(t * 2.2) * 0.3, 0, 0.9 + Math.sin(t * 1.7) * 0.1);
      if (a) {
        const k = a.kind, d = g.abil[k] || {}, prog = d.wind ? clamp(a.t / d.wind, 0, 1) : 1;
        if (k === 'breath') { v.jaw.rotation.z = -0.55; v.head.rotation.z = a.fired ? -0.18 : 0.15 * prog; }
        if (k === 'roar' || k === 'summon' || k === 'beam') { v.jaw.rotation.z = -0.7 * (a.fired ? 1 : prog); v.head.rotation.z = 0.4 * (a.fired ? 1 : prog); v.body.rotation.z = 0.08 * prog; }
        if (k === 'stomp' || k === 'ice') {
          const up = a.fired ? 0 : prog;
          v.body.rotation.z = 0.22 * up; v.legs[0].rotation.z = 0.7 * up; v.legs[1].rotation.z = 0.7 * up;
        }
        if (k === 'swipe' || k === 'tail') {
          const s = a.fired ? clamp((a.t - d.wind) / (d.dur || 0.14), 0, 1) : 0;
          const leg = (a.n || 0) % 2 ? v.legs[1] : v.legs[0], side = (a.n || 0) % 2 ? -1 : 1;
          leg.rotation.z = a.fired ? 1.1 - s * 1.6 : 1.1 * prog;
          leg.rotation.x = side * (a.fired ? -0.5 + s * 1.2 : -0.5 * prog);
          v.body.rotation.y = side * (a.fired ? 0.25 - s * 0.5 : 0.25 * prog);
          if (k === 'tail') v.body.rotation.y = (a.fired ? Math.PI * 0.35 * Math.sin(s * Math.PI) : -0.2 * prog);
        }
        if (k === 'shake') { v.body.rotation.x = Math.sin(a.t * 50) * 0.18; v.body.rotation.z = Math.sin(a.t * 37) * 0.06; }
        if (k === 'charge' && !a.fired) v.body.rotation.z = -0.15 * prog;
      }
      if (b.dead) {
        const k = Math.min(1, b.deadT * 1.6);
        v.body.rotation.x = k * Math.PI / 2 * 0.92; v.body.position.y = -k * 3;
        v.legs.forEach(l => { l.rotation.z = 0.3; });
      }
    } else {
      // a new hit (the flash jumps up) makes it flinch, when it has nothing better to do
      if (b.flash > (st.flash ?? 0) + 0.01) { st.hits = (st.hits || 0) + 1; st.hitAge = 0; }
      st.flash = b.flash; st.hitAge = (st.hitAge ?? 9) + dt;
      animate(v, hooks.boss(b, g, st), dt);
      // slowed by the Minotaur's roar: it trudges, head hung low
      st.droop = (st.droop || 0) + ((b.slowT > 0 && !b.dead && !a ? 1 : 0) - (st.droop || 0)) * Math.min(1, dt * 5);
      if (st.droop > 0.01) { nod(v, v.bones.neck, 0.2 * st.droop); nod(v, v.bones.head, 0.1 * st.droop); }
    }
    // (the 2D tints are a flat wash over the sprite; as light from within they need less to read the same)
    const GLOW_K = 0.6;
    // flash when hit, flicker while evading, darken toward stone when dead, the Lightning Beam's wind-up glow, the
    // vortex's colour as it is pulled in
    let alpha = 1;
    if (b.evade) alpha = (Math.floor(t * 12) % 2) ? 0.55 : 0.85;
    const deadK = b.dead ? Math.min(0.6, b.deadT * 0.4) : 0;
    const glowC = a?.kind === 'beam' ? { c: PAL.beam, k: GLOW_K * (a.fired ? 0.35 : Math.min(0.6, a.t / g.abil.beam.wind * 0.6) * (0.6 + 0.4 * Math.sin(g.t * 40))) } : a?.kind === 'summon' ? { c: PAL.shadow, k: GLOW_K * 0.3 } : null;
    const tint = b.dead ? PAL.rock0 : sucked ? (g.scene?.kind === 'mino' ? '#b04aff' : '#2a4aff') : null;
    tintView(v, { flash: !b.dead && b.flash > 0 ? 0.25 : 0, alpha, tint, tintK: b.dead ? deadK : sucked ? 0.5 * (1 - sc) : 0, glow: glowC });
    // the sigil: the weak spot on the back, there while the horse guy is about
    const gl = b.dead ? 0 : sigilGlow(g);
    if (gl > 0) {
      const climbed = gl >= 1 && g.units.some(u => u.role === 'rider' && u.state === 'climb');
      const pulse = climbed ? (Math.floor(t * 8) % 2) : (Math.sin(t * (2 + gl * 3)) > 0.2 ? 1 : 0);
      const sp = tmp;
      if (v.placeholder) sp.set(b.x - 4 * Math.cos(b.face), backTop() + 0.6 + lift, b.y - 4 * Math.sin(b.face));
      else onBack(-4, 0, 0, -0.5, sp, _qS);
      glow.add(sp.x, sp.y, sp.z, PAL.sigil, (climbed ? 0.95 : 0.6 + pulse * 0.3) * gl, pulse ? 3.4 : 2.2);
    }
    // the taunt tether to the tank who did it
    if (b.taunt && !b.dead) {
      const u = b.taunt.u, n = Math.ceil(Math.hypot(u.x - b.x, u.y - b.y) / 2);
      for (let i = 1; i < n; i++) if ((i + Math.floor(t * 20)) % 3) glow.add(lerp(b.x, u.x, i / n), lerp(10, 4, i / n), lerp(b.y, u.y, i / n), PAL.red, 0.9, 0.9);
    }
    // (the haste afterimage is fx3d.js's: doHaste / afterimage)
  }

  // where the mouth is in the world (for the fire, the beam, what it carries, and for fx3d)
  function mouth(g) {
    const b = g.boss;
    if (bossV?.mouthTip) { bossV.root.updateMatrixWorld(true); return bossV.mouthTip.getWorldPosition(new THREE.Vector3()); }
    const m = mouthAt(b);
    return new THREE.Vector3(m.x, 11, m.y);
  }

  // ---- the boss's back, where the horse guy climbs: a point given in boss-local px (lx toward the head, ly to its
  // right, as world.js keeps u.lx, u.ly) is found on the top of what this look wears there in the bind pose (fur,
  // shell, plates, mushrooms), then carried by the body and spine bones as the boss walks, rears, shakes and dies
  function backHeight(lx, ly) {
    const grid = bossV?.info?.grid;
    let h = 0;
    if (grid) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) h = Math.max(h, grid.get(Math.round(lx) + dx + ',' + (Math.round(ly) + dz)) || 0);
    const coat = Math.min(h || 12.8, SEAT_MAX);
    if (bossV?.info?.boiler) {
      // up over the side of the boiler, and along the top of it
      const off = Math.hypot(Math.max(0, Math.abs(lx + 2.75) - 4.3), Math.max(0, Math.abs(ly) - 1));
      return coat + (17.7 - coat) * clamp((3 - off) / 2.2, 0, 1);
    }
    if (!bossV?.info?.belfry) return coat;
    // Ease the rider up to the platform as he scrambles over the flank.
    const d = Math.hypot(lx+3.2,ly);
    return coat + (21.52-coat) * clamp((5.1-d)/2.6,0,1);
  }
  // how high the top of the boss's back is (where the horse guy clings and the sigil glows)
  const backTop = () => bossV && !bossV.placeholder ? backHeight(-4, 0) * BOSS_K : 17.6;

  const _mA = new THREE.Matrix4(), _mB = new THREE.Matrix4(), _p = new THREE.Vector3(), _pB = new THREE.Vector3();
  const _qS = new THREE.Quaternion(), _q = new THREE.Quaternion(), _qB = new THREE.Quaternion(), _s = new THREE.Vector3(), _qy = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
  function backBones() {
    if (!bossV?.inst) return null;
    if (bossV.back) return bossV.back;
    let mesh = null;
    bossV.inst.scene.traverse(o => { if (o.isSkinnedMesh && !o.userData.outline && !mesh) mesh = o; });
    if (!mesh) return null;
    const sk = mesh.skeleton, ix = n => sk.bones.findIndex(bn => bn.name === n);
    const body = ix('body'), spine = ix('spine');
    if (body < 0 || spine < 0) return null;
    return (bossV.back = { sk, body, spine });
  }
  // world position and rotation of a point on the boss's back (lx, ly boss-local), facing localYaw (0 = toward the head)
  function onBack(lx, ly, localYaw, sink, outP, outQ) {
    if (!bossV) return;
    const bb = backBones();
    const b0 = bossV.root;
    if (!bb) {
      b0.updateMatrixWorld(true);
      outP.set(lx, backTop() - sink, ly).applyMatrix4(b0.matrixWorld);
      outQ.setFromRotationMatrix(b0.matrixWorld).multiply(_qy.setFromAxisAngle(_up, -localYaw));
      return;
    }
    b0.updateMatrixWorld(true);
    const { sk, body, spine } = bb;
    _p.set(lx, backHeight(lx, ly) - sink + (bossV.coat || 0), ly);
    _mA.multiplyMatrices(sk.bones[body].matrixWorld, sk.boneInverses[body]);
    _mB.multiplyMatrices(sk.bones[spine].matrixWorld, sk.boneInverses[spine]);
    const k = clamp((lx + 3) / 7, 0, 1);   // behind the haunches it rides the body bone, toward the shoulders the spine
    outP.copy(_p).applyMatrix4(_mA); _pB.copy(_p).applyMatrix4(_mB); outP.lerp(_pB, k);
    _mA.decompose(_s, _q, _s); _mB.decompose(_s, _qB, _s);
    outQ.copy(_q).slerp(_qB, k).multiply(_qy.setFromAxisAngle(_up, -localYaw));
  }

  // the tops of the boiler's two smokestacks in the world (Brasswick; fx3d puffs steam out of them), or null
  const _st = [new THREE.Vector3(), new THREE.Vector3()];
  function stacks() {
    const bb = bossV?.info?.boiler ? backBones() : null;
    if (!bb) return null;
    _mA.multiplyMatrices(bb.sk.bones[bb.body].matrixWorld, bb.sk.boneInverses[bb.body]);
    _st.forEach((p, i) => p.set(-6.5, 22.6, (i ? 1 : -1) * 1.85).applyMatrix4(_mA));
    return _st;
  }

  function reset() {
    if (bossV) actors.remove(bossV.root);
    bossV = null; bossKeyNow = '';
  }

  return { sync, view: () => bossV, object: () => bossV?.root || null, mouth, onBack, backTop, stacks, reset };
}

// ------------------------------------------------------------------------------------------------ the portrait

// The boss alone for the Phenotype screen: its own little WebGL canvas, scene and lights (so nothing of the game's
// view is touched), drawn and then copied onto the 2D canvas it was asked for. The model is the same view the game
// builds for that look, walking on the spot as the 2D preview's sprite does, turned by yaw.
let stage = null, stageBroken = false;
function portraitStage() {
  if (stage || stageBroken) return stage;
  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    // the game's light: warm key from the upper left, cool sky, a warm bounce from below
    const hemi = new THREE.HemisphereLight(); scene.add(hemi);
    const sun = new THREE.DirectionalLight(); sun.position.set(-60, 110, 70); scene.add(sun);
    const fill = new THREE.DirectionalLight();
    lightPortrait(hemi, sun, fill); fill.position.set(80, 40, -30); scene.add(fill);
    const camera = new THREE.PerspectiveCamera(22, 1, 1, 2000);
    const turn = new THREE.Group(); scene.add(turn);
    if (REAL) realStudio(renderer, scene);
    stage = { canvas, renderer, scene, camera, turn, view: null, key: '', last: 0, w: 0, h: 0 };
  } catch (e) { stageBroken = true; console.warn('[endgame3d] bossPortrait: no WebGL for it', e); }
  return stage;
}
const PORTRAIT_PITCH = 0.56, PORTRAIT_MIN = 18.5;   // (radians down from level; the reach every usual look fits in)
export function bossPortrait(canvas2d, look = {}, yaw = 0, opts = {}) {
  if (!models.boss || !canvas2d?.getContext) return false;
  const S = portraitStage();
  if (!S) return false;
  const w = canvas2d.width | 0, h = canvas2d.height | 0;
  if (!w || !h) return false;
  const key = lookKey(look) + '|' + models.boss.file + '|' + (models.boss.scene.uuid);
  if (S.key !== key) {
    if (S.view) S.turn.remove(S.view.root);
    S.view = buildBoss(look); S.key = key;
    if (!S.view) return false;
    S.turn.add(S.view.root);
    S.view.inst.play(opts.clip || 'walk', { loop: true, speed: 0.8, alt: ['idle'], fade: 0 });
  }
  if (S.w !== w || S.h !== h) { S.renderer.setPixelRatio(1); S.renderer.setSize(w, h, false); S.w = w; S.h = h; }
  const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (S.last || now)) / 1000));
  S.last = now;
  S.view.inst.mixer?.update(opts.frozen ? 0 : dt);
  S.turn.rotation.y = -yaw;
  // the camera: far enough that the whole look, turning, stays inside the picture
  const info = S.view.info, k = BOSS_K;
  const reach = Math.max(PORTRAIT_MIN, info.reach + 0.8) * k, top = Math.max(17, info.top) * k;
  const cam = S.camera, half = cam.fov * Math.PI / 360, aspect = w / h;
  const r = Math.hypot(reach, top / 2) * 0.93;
  const dist = r / Math.sin(Math.atan(Math.tan(half) * Math.min(1, aspect)));
  const cy = top * 0.46;
  cam.aspect = aspect;
  if (opts.bust) {
    const headX=(look.neck===3?13.6:10)*k, reach=(look.head===4?12.8:10.94)*k;
    const x=headX*Math.cos(yaw), y=(look.neck===3?13:11)*k, z=headX*Math.sin(yaw);
    cam.position.set(x,y+reach*.89,z+reach/Math.tan(half));
    cam.lookAt(x,y,z);
  } else {
    cam.position.set(0, cy + Math.sin(PORTRAIT_PITCH) * dist, Math.cos(PORTRAIT_PITCH) * dist);
    cam.lookAt(0, cy, 0);
  }
  cam.updateProjectionMatrix();
  // (no cloud shadow slides over a portrait: the game's own value is put back at once)
  const cloud = SHARED.uCloud.value;
  SHARED.uCloud.value = 0;
  try { S.renderer.render(S.scene, cam); } finally { SHARED.uCloud.value = cloud; }
  const c2 = canvas2d.getContext('2d');
  c2.clearRect(0, 0, w, h);
  c2.drawImage(S.canvas, 0, 0, w, h);
  return true;
}
