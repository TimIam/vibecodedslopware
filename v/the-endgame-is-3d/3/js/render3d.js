// The Endgame is 3D: a three.js scene that mirrors a game state g every frame (the 3D twin of render.js).
//
// 1 world px = 1 three unit. World x → X, world y → Z (south = +Z), height → +Y. The boss faces g.boss.face =
// atan2(dy, dx) in world space, so a model facing +X needs rotation.y = -face.
//
// Every kind of thing is drawn from the model registry (assets3d.js `models`) when a GLB has filled its slot, and from
// a placeholder made of primitives when not. Each animated entity type has an animation hook in `hooks` that picks a
// clip from the entity's state; asset agents can replace a hook (import { hooks } and assign) if their clips need it.

import * as THREE from 'three';
import { PAL, coatRamp, hash } from '/the-endgame-is-me/js/art.js';
import { W, H, LANE, LEASH, CLASS, zoneFace, beamEnd, destRock, sigilGlow, mouthAt, pathNearest } from '/the-endgame-is-me/js/world.js';
import { models, toon, patchWorld, addOutline, instantiate, instanceModel, SHARED, cloneMat, HERO_CLASSES } from './assets3d.js';
import { createFx } from './fx3d.js';
import { view3d } from './hud.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const col = c => new THREE.Color(c);

// ------------------------------------------------------------------------------------------------ animation hooks

// Each hook takes the entity, g and the entity's view state st (pace: its speed in world px a second, measured from
// the game's own clock; cycle: a count of its attacks) and says which clip should play:
//   { clip, loop, speed, alt: [fallbacks], key (a new key restarts a one-shot), at (seconds into the clip to start it),
//     sync (hold the clip at exactly this time: the boss's abilities follow b.act.t), soft (idle/walk/run: don't cut a
//     one-shot that is still playing, so an attack gets its follow-through), fade }
// The clips were made to the game's numbers (README-boss.md, README-heroes.md, README-riders.md): the hit frames below
// are where each strike lands, so a strike in 3D lands on the frame the 2D game does its damage.
export const HIT = {
  boss: { swipe: 0.22, tail: 0.22, stomp: 0.85, ice: 0.85, breath: 0.45, roar: 0.35, summon: 0.35, beam: 0.35 },
  melee: 0.375,          // heroes' attack_melee: the blow lands at frame 9 of 24 fps
  ranged: 0.44,          // attack_ranged: the bolt or arrow leaves at about frame 10–11
  pet: { pet: 0.3, voidwalker: 0.33, imp: 0.43 },
  stab: 0.42,            // the horse guy's attack: the sword goes into the weak spot
};
// the pace each walk cycle was made for (world px a second at timeScale 1); faster units play their clips faster, up
// to a limit past which legs blur (the game moves people far faster than their legs would carry them)
const PACE = { boss: 23, evade: 25.3, hero: 3.4, run: 5, rider: 6, horse: 15, pet: 6, imp: 4, voidwalker: 6 };
const paced = (pace, nat, lo = 0.8, hi = 2.5) => clamp((pace || nat) / nat, lo, hi);
const BOSS_CLIP = { swipe: 'swipe', tail: 'swipe', stomp: 'stomp', ice: 'stomp', breath: 'breath', roar: 'roar', summon: 'roar', beam: 'roar', shake: 'shake' };

export const hooks = {
  boss(b, g, st = {}) {
    if (b.dead) return { clip: 'death', loop: false, fade: 0.3 };
    const a = b.act;
    if (a && BOSS_CLIP[a.kind]) {
      const k = a.kind, d = g?.abil?.[k] || {};
      // (an upgraded ability with a shorter wind-up plays its clip faster, so the strike still lands on time)
      const speed = HIT.boss[k] && d.wind ? HIT.boss[k] / d.wind : 1;
      return { clip: BOSS_CLIP[k], loop: false, key: a, sync: a.t * speed, fade: 0.08 };
    }
    if (a?.kind === 'charge') return { clip: 'evade_run', loop: true, alt: ['walk'], speed: 1.8 };
    if (b.evade) return { clip: 'evade_run', loop: true, alt: ['walk'], speed: paced(st.pace, PACE.evade, 0.6, 2.2), soft: true };
    if (b.moving) return { clip: 'walk', loop: true, speed: paced(st.pace, PACE.boss, 0.5, 2.4), soft: true, fade: 0.2 };
    if (st.hitAge < 0.3) return { clip: 'hit', loop: false, alt: ['idle'], key: 'hit' + st.hits, soft: true, fade: 0.05 };
    return { clip: 'idle', loop: true, soft: true, fade: 0.3 };
  },
  hero(u, g, st = {}) {
    if (u.dead) return { clip: 'death', loop: false };
    if (u.stun > 0 || u.root > 0 || u.zapT > (g?.t ?? 0)) return { clip: 'stunned', loop: true, alt: ['idle'] };
    if (u.burn || u.fear > 0 || u.state === 'flee') return { clip: 'run', loop: true, alt: ['walk'], speed: paced(st.pace, PACE.run, 1, 2.2) };
    if (u.dance) return { clip: 'heal', loop: true, alt: ['idle'], speed: 1.6 };   // the boss is down: they cheer
    const b = g.boss, c = CLASS[u.cls] || {}, dist = Math.hypot(u.x - b.x, u.y - b.y);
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
    const b = g.boss, c = CLASS[u.cls] || {}, hit = HIT.pet[u.cls] ?? 0.3;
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

// ------------------------------------------------------------------------------------------------ the henge (levels/clearing.js)

// walks the leash outline (a stadium round the straight path) and hands back points spaced `step` apart
function leashRing(m, leash, step) {
  const { A, B } = m, len = B.x - A.x, arc = Math.PI * leash, per = 2 * len + 2 * arc, out = [];
  for (let s = 0; s < per; s += step) {
    let x, y, nx, ny;
    if (s < len) { x = A.x + s; y = A.y - leash; nx = 0; ny = -1; }
    else if (s < len + arc) { const k = (s - len) / leash - Math.PI / 2; x = B.x + Math.cos(k) * leash; y = B.y + Math.sin(k) * leash; nx = Math.cos(k); ny = Math.sin(k); }
    else if (s < 2 * len + arc) { x = B.x - (s - len - arc); y = A.y + leash; nx = 0; ny = 1; }
    else { const k = (s - 2 * len - arc) / leash + Math.PI / 2; x = A.x + Math.cos(k) * leash; y = A.y + Math.sin(k) * leash; nx = Math.cos(k); ny = Math.sin(k); }
    out.push({ x, y, nx, ny });
  }
  return out;
}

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

function bossPlaceholder(look) {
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

const ADD_TINT = { gnasher: null, spitter: '#b8452a', necro: '#4a2a5e', skeleton: PAL.bone };
function addPlaceholder(kind, look) {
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

// the henge stones' outline (as addOutline's, but drawn per instance) and the soft contact shadow under each one
let stoneOl = null, footM = null;
function stoneOutline() {
  if (stoneOl) return stoneOl;
  stoneOl = new THREE.MeshBasicMaterial({ color: col('#2d3a2e'), side: THREE.BackSide });
  stoneOl.customProgramCacheKey = () => 'eg-stone-outline';
  stoneOl.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
transformed += normalize(normal) * 0.14;`); };
  return stoneOl;
}
function footMat() {
  if (footM) return footM;
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  footM = new THREE.MeshBasicMaterial({ color: col('#24361f'), map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return footM;
}

// a blood splat's alpha: a lumpy soft-edged blot with a couple of drops, white on clear (the colour is the material's)
let splatTex = null;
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
  if (envPH[name]) return envPH[name];
  const root = new THREE.Group();
  const m = /^(\w+?)_?(\d)?$/.exec(name), base = m ? m[1] : name, v = +(m?.[2] || 1);
  if (name === 'rockA' || name === 'rockB') {
    const B = name === 'rockB';
    part(root, blobGeo(B ? 7 : 3, 2, 0.16), envMat(ENV_COL.stone), [0, 2.4, 0], B ? [4.6, 3.6, 4.2] : [5, 4.2, 4.4]);
    part(root, blobGeo(B ? 9 : 5, 1, 0.2), envMat(ENV_COL.stoneD), [B ? -2.6 : 2.8, 1.2, B ? 2.4 : 1.6], [2.2, 1.8, 2]);
    if (B) part(root, blobGeo(11, 1, 0.3), envMat(ENV_COL.moss), [0.6, 5.2, -0.6], [3.4, 1.1, 2.8]);
  } else if (base === 'stone') {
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
  envPH[name] = root;
  return root;
}
const envModel = name => models.env[name]?.scene || envPlaceholder(name);

// ------------------------------------------------------------------------------------------------ ground, sky, grass

const GROUND_COLS = ['#4f772d', '#66903f', '#7fb069', '#a7c957', '#8a6a44', '#a88456', '#c4a06a', '#d8bb84', '#2d4a3e', '#efe2bc', '#ece3a6', '#eab6be'];
function groundMaterial(m) {
  const mat = toon({ color: col('#ffffff') });
  const u = {
    uA: { value: new THREE.Vector2(m.A?.x ?? 92, m.A?.y ?? 98) }, uB: { value: new THREE.Vector2(m.B?.x ?? 228, m.B?.y ?? 98) },
    uPath: { value: m.mode === 'patrol' && !m.plain ? 1 : 0 }, uSeed: { value: (m.seed % 1000) / 37 },
    uGC: { value: GROUND_COLS.map(c => col(c)) },
  };
  patchWorld(mat, {
    key: 'ground', uniforms: u,
    fragmentHead: /* glsl */`
      uniform vec2 uA; uniform vec2 uB; uniform float uPath; uniform float uSeed; uniform vec3 uGC[12];
      float segD(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * t); }`,
    color: /* glsl */`{
      vec2 p = vEgWorld.xz;
      // (big, gentle variation: a bright, even meadow, a few darker hollows, warm where the sun sits on it)
      float n = eg_fbm(p / 60.0 + uSeed) * 0.75 + eg_noise(p / 12.0 + 40.0) * 0.25;
      vec3 c = mix(uGC[1], uGC[2], 0.6 + 0.4 * smoothstep(0.22, 0.5, n));
      c = mix(c, uGC[3], smoothstep(0.55, 0.8, n) * 0.55);
      c = mix(c, uGC[0], smoothstep(0.24, 0.1, n) * 0.25);
      c = mix(c, vec3(1.0, 0.9, 0.67), smoothstep(0.45, 0.75, n) * 0.07);
      // the big light-and-shade rhythm of a painted meadow: broad warm, sunlit yellow-green pools against cooler,
      // deeper greens drifting toward forest shadow, about ±12% in value over ~100 px
      float big = eg_fbm(p / 105.0 + uSeed * 0.37 + 21.0);
      float sunP = smoothstep(0.5, 0.68, big), shadeP = smoothstep(0.46, 0.3, big);
      c = mix(c, uGC[3] * 1.04, sunP * 0.5);
      c *= 1.0 + sunP * 0.1;
      c = mix(c, mix(uGC[0], uGC[8], 0.4), shadeP * 0.45);
      c *= 1.0 - shadeP * 0.1;
      // soft painterly strokes along the wind
      float st = eg_noise(vec2(p.x * 0.09 + p.y * 0.05, p.y * 0.6 - p.x * 0.1));
      c *= 0.95 + st * 0.08;
      float d = uPath > 0.5 ? segD(p, uA, uB) : 999.0;
      // the meadow darkens toward the treeline (the ring of trees stands ~74–86 px off the path): a cool, soft band of
      // ambient occlusion from ~62 px out, so the trees sit in their own shade and frame the clearing
      float tl = segD(p, uA, uB);
      float ao = smoothstep(60.0, 80.0, tl + (eg_noise(p / 9.0 + 4.0) - 0.5) * 6.0);
      c = mix(c, c * vec3(0.62, 0.7, 0.74), ao * 0.6);
      // the path, worn by a thousand years of pacing
      float w = 5.6 + eg_noise(p / 6.0 + uSeed) * 2.8;
      float dn = eg_noise(p / 3.0) + eg_noise(p * 0.9 + 17.0) * 0.35;
      // (soft mottling, half the old contrast, so it reads as packed earth rather than camouflage; a paler, sun-bleached
      // stripe down the middle where the feet go, and a darker grassy fringe at the edges)
      vec3 dirt = mix(mix(uGC[5], uGC[6], 0.25 + 0.5 * smoothstep(0.5, 0.9, dn)), uGC[7], 0.5 * smoothstep(0.95, 1.1, dn));
      dirt = mix(dirt, uGC[7], (1.0 - smoothstep(0.0, w * 0.55, d)) * 0.3);
      dirt = mix(mix(uGC[4], uGC[0], 0.35), dirt, smoothstep(w - 0.2, w - 1.8, d));
      float onPath = 1.0 - smoothstep(w - 0.4, w + 0.6, d);
      float speck = smoothstep(0.55, 0.7, eg_noise(p * 0.8 + 3.0)) * (1.0 - smoothstep(w, w + 2.0, d));
      c = mix(c, uGC[4], speck * 0.6);
      c = mix(c, dirt, onPath);
      // wildflowers, never on the path: gathered in a few drifts (a slow noise picks where), so most of the meadow is
      // clear grass; each bloom a soft round dab of pale yellow, cream or soft pink, darker at its rim
      float drift = smoothstep(0.7, 0.86, eg_noise(p / 26.0 + uSeed * 1.7 + 5.0));
      vec2 cell = floor(p / 3.4);
      float fh = eg_hash(cell + 11.0);
      if (drift > 0.0 && fh > 1.0 - 0.2 * drift && d > 9.0) {
        vec2 q = fract(p / 3.4) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.35;
        float r = length(q);
        vec3 fc = uGC[9 + int(mod(floor(fh * 997.0), 3.0))];
        c = mix(c, mix(fc, fc * vec3(0.86, 0.84, 0.8), smoothstep(0.1, 0.28, r)), 1.0 - smoothstep(0.25, 0.3, r));
      }
      // past the clearing the meadow sinks into forest floor
      float outside = max(max(-p.x - 4.0, p.x - 324.0), max(-p.y - 4.0, p.y - 184.0));
      c = mix(c, uGC[8], smoothstep(0.0, 70.0, outside) * 0.85);
      diffuseColor.rgb = c;
    }`,
  });
  return mat;
}

// swaying grass tufts: an instanced clump of blades, bent by the map's wind (the tips move, the roots stay)
function grassMaterial() { return sway(toon({ color: col('#ffffff'), vertexColors: true, side: THREE.DoubleSide }), 2.6); }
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
  return mat;
}
function grassGeo() {
  const blades = [];
  const c0 = col('#3f6a2a'), c1 = col('#a7c957');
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
    uniforms: { top: { value: col('#6aa6d8') }, mid: { value: col('#9ec9e2') }, hor: { value: col('#e9f0e2') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top, mid, hor; varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.02, 0.12, h)); c = mix(c, top, smoothstep(0.12, 0.6, h)); gl_FragColor = vec4(c, 1.0);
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

export function createRenderer3D(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // software GL (headless tests, old machines): fewer pixels, smaller shadows, less grass
  const glInfo = (() => { try { const gl = renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } })();
  const quality = opts.quality || (/swiftshader|llvmpipe|software/i.test(glInfo) ? 'low' : 'high');

  const scene = new THREE.Scene();
  scene.background = col('#cfe0e6');
  scene.fog = new THREE.Fog(col('#d6e6e0'), 380, 1500);
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 5, 6000), mainCamera = camera;

  // warm key light from the upper left, cool sky fill, warm bounce from the meadow
  // (a warm film-still key, and a little less sky fill, so sun and cloud shadow read apart on the ground)
  const hemi = new THREE.HemisphereLight(col('#cfe6f5'), col('#6f8f45'), 1.18);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(col('#fff0cc'), 2.72);
  sun.position.set(160 - 150, 230, 98 - 120);
  sun.target.position.set(160, 0, 98);
  sun.castShadow = true;
  const S = quality === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(S, S);
  Object.assign(sun.shadow.camera, { left: -250, right: 250, top: 190, bottom: -190, near: 10, far: 700 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(col('#b8d4ff'), 0.45);
  fill.position.set(400, 120, 300);
  scene.add(fill);

  const sky = skyDome(); scene.add(sky);
  const clouds = [];
  for (let i = 0; i < 7; i++) { const c = cloudGroup(i * 17 + 3); c.position.set(-1100 + i * 420, 85 + hash(i, 4) * 60, -1000 - hash(i, 7) * 400); c.scale.setScalar(0.8 + hash(i, 9) * 0.5); scene.add(c); clouds.push(c); }
  // far hills, layered and hazy behind the forest (seen on the title shot)
  const hillCols = ['#5d8a3e', '#4f772d', '#3f6a44', '#2d4a3e'];
  for (let i = 0; i < 26; i++) {
    const a = Math.PI + (i / 25) * Math.PI + (hash(i, 1) - 0.5) * 0.2, R = 820 + (i % 3) * 200 + hash(i, 2) * 120, r = 190 + hash(i, 3) * 170;
    const m = new THREE.Mesh(sphere(), toon({ color: col(hillCols[(i * 3 + 1) % 4]) }));
    m.position.set(160 + Math.cos(a) * R * 1.4, -r * 0.1, 98 + Math.sin(a) * R);
    m.scale.set(r * 1.6, r * (0.2 + hash(i, 4) * 0.14), r);
    scene.add(m);
  }

  // layers: scenery (rebuilt per map), actors and effects (synced per frame)
  let level = null, levelFor = null;
  const world = new THREE.Group(); scene.add(world);
  const actors = new THREE.Group(); scene.add(actors);
  const effects = new THREE.Group(); scene.add(effects);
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
  let henge = null;   // the stones' material, for the evade cue

  // ---------------------------------------------------------------------------------------------- scenery

  function buildLevel(g) {
    if (level) { world.remove(level); }
    level = new THREE.Group(); world.add(level);
    const m = g.map;
    henge = null;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 2400, 1, 1), groundMaterial(m));
    ground.rotation.x = -Math.PI / 2; ground.position.set(160, 0, 98);
    ground.receiveShadow = true;
    level.add(ground);
    if (m.mode !== 'patrol' || m.plain) return;
    const { A, B } = m;
    const place = (name, list, o) => { if (list.length) level.add(instanceModel(envModel(name), list, o)); };
    place('rockA', [{ x: A.x, y: A.y, rot: 0.4 }]);
    place('rockB', [{ x: B.x, y: B.y, rot: 2.1 }]);
    // the henge: standing stones and cairns every 9 px round the leash, as clearing.js lays them out (at the top of
    // the size range, so the leash's boundary reads from the game camera: tall ~7, short ~5.5, cairns ~4.5)
    const henS = i => i % 4 === 2 ? 1.15 + hash(i, 6) * 0.15 : i % 4 === 0 ? 1.05 + hash(i, 6) * 0.12 : 1.15 + hash(i, 6) * 0.15;
    const tall = [], short = [], cairns = [];
    leashRing(m, LEASH, 9).forEach((p, i) => {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (x < 3 || x > 316 || y < 40 || y > 160) return;
      const t = { x, y, rot: Math.atan2(p.ny, p.nx) * -1 + Math.PI / 2 + (hash(i, 5) - 0.5) * 0.5, s: henS(i) };
      if (i % 4 === 2) cairns.push(t); else (i % 4 === 0 ? tall : short).push(t);
    });
    // stones on the screen-edge arcs of the leash that 2D cuts off still belong to the ring in 3D
    leashRing(m, LEASH, 9).forEach((p, i) => {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (!(x < 3 || x > 316 || y < 40 || y > 160)) return;
      const t = { x, y, rot: (hash(i, 5) - 0.5) * 3, s: henS(i) * 0.95 };
      if (i % 4 === 2) cairns.push(t); else (i % 4 === 0 ? tall : short).push(t);
    });
    const stonesStart = level.children.length;
    place('stone_tall', tall); place('stone_short', short); place('cairn', cairns);
    henge = level.children.slice(stonesStart);
    // (their own materials, so only they glow for the evade cue; lit a touch warmer and brighter than the rocks, so
    // the ring reads against the grass)
    for (const hg of henge) hg.traverse(o => {
      if (!o.isMesh) return;
      o.material = cloneMat(o.material);
      if (/stone|lichen/.test(o.material.name || '') && o.material.color) o.material.color.lerp(col('#e6dcc0'), 0.35);
      o.material.userData.henge0 = o.material.emissive ? o.material.emissive.clone().add(col(/stone|lichen/.test(o.material.name || '') ? '#2a2418' : '#000000')) : null;
    });
    // a soft dark outline round each stone (the characters' inverted hull), and a contact shadow at its foot
    for (const hg of henge) {
      const add = [];
      hg.traverse(o => { if (o.isInstancedMesh && !o.userData.outline) { const ol = new THREE.InstancedMesh(o.geometry, stoneOutline(), o.count); ol.instanceMatrix = o.instanceMatrix; ol.userData.outline = true; ol.frustumCulled = false; add.push(ol); } });
      for (const ol of add) hg.add(ol);
    }
    {
      const all = [...tall, ...short, ...cairns];
      const foot = new THREE.InstancedMesh(geo('footGeo', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), footMat(), all.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      all.forEach((t, i) => { q.setFromAxisAngle(up, t.rot || 0); const cairn = cairns.includes(t); m4.compose(new THREE.Vector3(t.x, 0.05, t.y), q, new THREE.Vector3((cairn ? 3.2 : 2.6) * t.s, 1, (cairn ? 3 : 1.7) * t.s)); foot.setMatrixAt(i, m4); });
      foot.renderOrder = -1; foot.frustumCulled = false;
      level.add(foot);
    }
    // trees just outside the stones, where 2D has room for them (pine and oak, 2:1)
    const trees = {};
    const tree = (name, t) => (trees[name] ||= []).push(t);
    let k = 0;
    for (const p of leashRing(m, 74, 15)) {
      const out = 4 + hash(k, 9) * 8, x = p.x + p.nx * out, y = p.y + p.ny * out;
      k++;
      if (x < 6 || x > 314 || y < 46 || y > 156) continue;
      const pine = k % 3 !== 0;
      tree(`${pine ? 'pine' : 'oak'}_${1 + Math.floor(hash(k, 3) * 3)}`, { x, y, rot: hash(k, 4) * TAU, s: 0.9 + hash(k, 8) * 0.2 });
    }
    // the ring of trees round the clearing (render.js makeForeground: the same seeded spots), then deeper forest
    let seed = 31 + 'clearing'.length * 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ringT = [];
    for (let px = -6; px < W + 10; px += 11 + r() * 7) { ringT.push([px, -4 + r() * 6, 8 + r() * 6]); ringT.push([px + 5, H + 3 - r() * 6, 8 + r() * 6]); }
    for (let py = 10; py < H; py += 12 + r() * 7) { ringT.push([-5 + r() * 5, py, 8 + r() * 5]); ringT.push([W + 5 - r() * 5, py + 6, 8 + r() * 5]); }
    ringT.forEach(([x, y, rr], i) => {
      const south = y > H - 10, n = 1 + Math.floor(hash(i, 21) * 3);
      // (the south edge's bushes, in front of the title shot: mixed models and sizes, some pushed in or out, some
      // skipped, so they don't line up as a row of the same dome)
      if (south) { if (hash(i, 23) < 0.22) return; tree(`bush_${1 + Math.floor(hash(i, 24) * 3)}`, { x: x + (hash(i, 25) - 0.5) * 6, y: y + 8 + hash(i, 26) * 12, rot: hash(i, 2) * TAU, s: 0.8 + hash(i, 27) * 1.1 + rr / 14 }); if (hash(i, 28) < 0.4) tree(`flowers_${n}`, { x: x + 3, y: y + 6 + hash(i, 29) * 6, rot: hash(i, 30) * TAU, s: 1 + hash(i, 31) * 0.5 }); }
      else tree(hash(i, 22) < 0.55 ? `pine_${n}` : `oak_${n}`, { x, y: y - 2, rot: hash(i, 2) * TAU, s: 0.75 + rr / 22 });
    });
    // the forest beyond: rows further out (the outer ones cast no shadows: nothing of theirs falls on the clearing)
    const far = {};
    const farTree = (name, t) => (far[name] ||= []).push(t);
    for (let row = 0; row < 3; row++) {
      const pad = 22 + row * 22, put = row ? farTree : tree;
      for (let x = -pad - 30; x < W + pad + 30; x += 16 + hash(row, x) * 8) {
        const n = 1 + Math.floor(hash(x, row + 30) * 3), oak = hash(x, row + 40) < 0.4;
        put((oak ? "oak_" : "pine_") + n, { x: x + hash(x, row) * 8, y: -pad + hash(row, x + 1) * 10, rot: hash(x, row + 2) * TAU, s: 0.9 + hash(x, row + 3) * 0.4 + row * 0.08 });
      }
      for (let y = -pad + 10; y < H + 20; y += 15 + hash(row, y) * 8) {
        const n = 1 + Math.floor(hash(y, row + 50) * 3), oak = hash(y, row + 60) < 0.4;
        put((oak ? "oak_" : "pine_") + n, { x: -pad - hash(row, y) * 8, y, rot: hash(y, row) * TAU, s: 0.9 + hash(y, row + 1) * 0.4 });
        put((oak ? "oak_" : "pine_") + n, { x: W + pad + hash(row, y + 3) * 8, y: y + 6, rot: hash(y, row + 4) * TAU, s: 0.9 + hash(y, row + 5) * 0.4 });
      }
    }
    // bushes on the meadow, and wildflower clumps gathered in a few drifts (not sprinkled evenly, which read as
    // noise from the game camera), never on the path or in the leash's straight
    let fs = 1000 + m.n * 77;
    const fr = () => (fs = (fs * 16807) % 2147483647) / 2147483647;
    const offPath = (x, y) => Math.abs(y - A.y) + Math.max(0, Math.max(A.x - x, x - B.x));
    for (let i = 0; i < 70; i++) {
      const x = fr() * W, y = 6 + fr() * (H - 12), d = offPath(x, y);
      const n = 1 + Math.floor(fr() * 3), rot = fr() * TAU, s = fr();
      if (i % 5 === 0 && d > 66) tree(`bush_${n}`, { x, y, rot, s: 0.7 + s * 0.5 });
    }
    for (let k = 0; k < 7; k++) {
      const cx = 10 + fr() * (W - 20), cy = 10 + fr() * (H - 20), many = 4 + Math.floor(fr() * 5);
      for (let i = 0; i < many; i++) {
        const a = fr() * TAU, r = Math.sqrt(fr()) * 13, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
        const n = 1 + Math.floor(fr() * 3), rot = fr() * TAU, s = fr();
        if (offPath(x, y) < 14) continue;
        tree(`flowers_${n}`, { x, y, rot, s: 0.8 + s * 0.6 });
      }
    }
    const fr3 = sceneryFrusta(m), sph = new THREE.Sphere(), cen = new THREE.Vector3();
    const seen = (name, t) => {
      const s = t.s ?? 1, big = /^(pine|oak)/.test(name) ? 18 * s : 5 * s;
      sph.set(cen.set(t.x, big, t.y), big + 26);
      return fr3.some(f => f.intersectsSphere(sph));
    };
    let culled = 0;
    const keep = (name, list) => list.filter(t => seen(name, t) || (culled++, false));
    for (const name in trees) place(name, keep(name, trees[name]));
    // (the outer rows are mostly hidden behind the inner ones, and are most of the triangles drawn: every other one of
    // their trees is left out, which the title shot and the game camera don't show)
    for (const name in far) place(name, keep(name, far[name].filter((t, i) => i % 2 === 0)), { shadows: false });
    level.userData.culled = culled;
    // grass
    const n = quality === 'low' ? 1400 : 2800, gt = [];
    let gs = 7 + m.n * 101;
    const gr = () => (gs = (gs * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n * 3 && gt.length < n; i++) {
      const x = -30 + gr() * (W + 60), y = -10 + gr() * (H + 20);
      const d = m.df ? m.df[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)] : 99;
      if (d < 9 && x > 0 && x < W && y > 0 && y < H) continue;
      if (Math.hypot(x - A.x, y - A.y) < 8 || Math.hypot(x - B.x, y - B.y) < 8) continue;
      gt.push({ x, y, rot: gr() * TAU, s: 0.7 + gr() * 0.7 });
    }
    const tuft = models.env.grass_tuft_1 ? null : new THREE.InstancedMesh(grassGeo(), grassMaterial(), gt.length);
    if (tuft) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      gt.forEach((t, i) => { q.setFromAxisAngle(up, t.rot); m4.compose(new THREE.Vector3(t.x, 0, t.y), q, new THREE.Vector3(t.s, t.s, t.s)); tuft.setMatrixAt(i, m4); });
      tuft.receiveShadow = true;
      level.add(tuft);
    } else {
      // the env tufts, bent by the same wind
      const bent = new Map();
      for (let v = 1; v <= 3; v++) {
        const rec = models.env['grass_tuft_' + v];
        if (!rec) continue;
        const list = gt.filter((_, i) => i % 3 === v - 1);
        const grp3 = instanceModel(rec.scene, list, { shadows: false });
        grp3.traverse(o => { if (o.isMesh) { if (!bent.has(o.material)) bent.set(o.material, sway(cloneMat(o.material), 2.2)); o.material = bent.get(o.material); } });
        level.add(grp3);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- views of things

  // a pool per kind of thing: obj → view, made on first sight, dropped when it leaves the state
  const pools = new Map();
  let frame = 0;
  function view(obj, kind, make) {
    let p = pools.get(kind);
    if (!p) pools.set(kind, p = { map: new Map(), free: [] });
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
    for (const [, p] of pools) for (const [o, v] of p.map) if (v.f !== frame) { actors.remove(v.root); p.map.delete(o); v.st = null; if (p.free.length < 60) p.free.push(v); }
  }
  function clearViews() {
    for (const [, p] of pools) for (const [, v] of p.map) actors.remove(v.root);
    pools.clear();
    if (bossV) actors.remove(bossV.root);
    bossV = null;
  }

  // a view built from a GLB record when the slot is filled, else from a placeholder (k: a size for the model)
  function fromModel(rec, opts, fallback, k = 1) {
    if (!rec) return fallback();
    const inst = instantiate(rec, opts);
    if (k !== 1) inst.scene.scale.multiplyScalar(k);
    const root = new THREE.Group(); root.add(inst.scene);
    return { root, inst, mats: inst.mats, mouthTip: inst.mouth, k };
  }
  // Sizes against the 2D game's distances: melee heroes stand ~17 px from the boss's centre, so the boss model is
  // drawn a little smaller (its snout and horns would otherwise swallow them), and the heroes a little larger, so
  // their silhouettes read from the game camera
  const BOSS_K = 0.84, HERO_K = 1.15, CLIMB_K = 1.25;
  const classTint = cls => ({ cloth_main: PAL[CLASS[cls]?.col] || '#ffffff' });
  const makers = {
    // (the GLB keeps its own fur colour unless the player picked a coat in the 2D game's Phenotype screen; the coat's
    // light end, ramp[4], is the GLB's base, which COLOR_0 shades down)
    // (the sprout's thin leaves get a heavy rim from the hull outline: they go without, as README-boss.md suggests)
    boss: look => () => { models.boss?.scene.traverse(o => { if (o.isMesh && /^(leaf|glint)/.test(o.material?.name || '')) o.userData.noOutline = true; }); return makers.bossOf(look)(); },
    bossOf: look => () => fromModel(models.boss, { outline: 0.3, tint: look?.fur || look?.cow ? { fur: coatRamp(look)[4] } : null }, () => bossPlaceholder(look), BOSS_K),
    hero: cls => () => {
      const rec = models.hero[cls] || models.heroBase;
      return fromModel(rec, { outline: 0.12, tint: classTint(cls), only: rec === models.heroBase ? { others: HERO_CLASSES.filter(c => c !== cls) } : null }, () => heroPlaceholder(cls), HERO_K);
    },
    pet: cls => () => fromModel(models.pet[cls], { outline: 0.1, prefix: cls }, () => petPlaceholder(cls), HERO_K),
    horse: () => () => fromModel(models.horse, { outline: 0.12 }, horsePlaceholder, HERO_K),
    rider: () => () => fromModel(models.rider, { outline: 0.12 }, riderPlaceholder, HERO_K),
    add: (kind, look) => () => fromModel(models.extra['add_' + kind], { outline: 0.1 }, () => addPlaceholder(kind, look)),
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
      const sp = Math.hypot(x - st.qx, y - st.qy) / gdt;
      st.pace += (Math.min(sp, 400) - st.pace) * Math.min(1, gdt * 8);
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
    if (dx * dx + dy * dy > 0.0004) want = Math.atan2(dy, dx);
    else if (tx != null) want = Math.atan2(ty - y, tx - x);
    st.yaw += angD(want, st.yaw) * Math.min(1, dt * rate);
    st.px = x; st.py = y;
    return st.yaw;
  }

  // ---------------------------------------------------------------------------------------------- per-frame sync

  let bossV = null, bossKeyNow = '', telegraphV = null, roarRing = null, markerRing = null, beamV = null;
  const stats = {};
  const count = k => { stats[k] = (stats[k] || 0) + 1; };
  const tmp = new THREE.Vector3();

  function syncBoss(g, dt, t) {
    const b = g.boss, look = g.look || {};
    const key = JSON.stringify([look.fur, look.cow, !!models.boss]);
    if (!bossV || key !== bossKeyNow) {
      if (bossV) actors.remove(bossV.root);
      bossV = makers.boss(look)(); bossKeyNow = key;
      actors.add(bossV.root);
    }
    const v = bossV, a = b.act;
    const sc = b.scale ?? 1;
    v.root.visible = sc > 0.02;
    count('boss');
    let lift = b.z > 0 ? b.z : 0, jx = 0, jz = 0;
    // (the 2D sprite hops 3 px winding a stomp; the model rears up in its clip instead)
    if (a?.kind === 'stomp' && !a.fired && v.placeholder) lift += a.t / g.abil.stomp.wind * 3;
    if (a?.kind === 'charge' && a.z > 0) lift += a.z;
    if (a?.kind === 'shake' && v.placeholder) { jx = Math.sin(a.t * 60) * 0.8; }
    if (b.stunT > 0 || b.pinned > 0) jx = Math.sin(t * 40) * 0.6;
    v.root.position.set(b.x + jx, lift, b.y + jz);
    v.root.rotation.set(0, -b.face, 0);
    v.root.scale.setScalar(sc);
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
          const up = a.fired ? Math.max(0, 1 - (a.t - d.wind) / 0.12) * 0 : prog;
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
      const st = track(v, b.x, b.y, g);
      // a new hit (the flash jumps up) makes it flinch, when it has nothing better to do
      if (b.flash > (st.flash ?? 0) + 0.01) { st.hits = (st.hits || 0) + 1; st.hitAge = 0; }
      st.flash = b.flash; st.hitAge = (st.hitAge ?? 9) + dt;
      animate(v, hooks.boss(b, g, st), dt);
    }
    // flash when hit, flicker while evading, darken toward stone when dead, the Lightning Beam's wind-up glow
    let alpha = 1;
    if (b.evade) alpha = (Math.floor(t * 12) % 2) ? 0.55 : 0.85;
    const deadK = b.dead ? Math.min(0.6, b.deadT * 0.4) : 0;
    const glowC = a?.kind === 'beam' ? { c: PAL.beam, k: a.fired ? 0.35 : Math.min(0.6, a.t / g.abil.beam.wind * 0.6) } : a?.kind === 'summon' ? { c: PAL.shadow, k: 0.3 } : null;
    tintView(v, { flash: !b.dead && b.flash > 0 ? 0.25 : 0, alpha, tint: PAL.rock0, tintK: deadK, glow: glowC });
    // the sigil: the weak spot on the back, there while the horse guy is about
    const gl = b.dead ? 0 : sigilGlow(g);
    if (gl > 0) {
      const climbed = gl >= 1 && g.units.some(u => u.role === 'rider' && u.state === 'climb');
      const pulse = climbed ? (Math.floor(t * 8) % 2) : (Math.sin(t * (2 + gl * 3)) > 0.2 ? 1 : 0);
      const sp = tmp;
      if (v.placeholder) sp.set(b.x - 4 * Math.cos(b.face), bossBack() + 0.6 + lift, b.y - 4 * Math.sin(b.face));
      else onBack(-4, 0, 0, -0.5, sp, _qS);
      glow.add(sp.x, sp.y, sp.z, PAL.sigil, (climbed ? 0.95 : 0.6 + pulse * 0.3) * gl, pulse ? 3.4 : 2.2);
    }
    // the taunt tether to the tank who did it
    if (b.taunt && !b.dead) {
      const u = b.taunt.u, n = Math.ceil(Math.hypot(u.x - b.x, u.y - b.y) / 2);
      for (let i = 1; i < n; i++) if ((i + Math.floor(t * 20)) % 3) glow.add(lerp(b.x, u.x, i / n), lerp(10, 4, i / n), lerp(b.y, u.y, i / n), PAL.red, 0.9, 0.9);
    }
    // haste afterimage: a faint gold trail
    if (b.haste > 0 && b.moving) for (let i = 1; i < 4; i++) glow.add(b.x - Math.cos(b.face) * i * 4, 10, b.y - Math.sin(b.face) * i * 4, PAL.gold, 0.25 / i, 9);
  }

  // how high the top of the boss's back is (where the horse guy clings and the sigil glows)
  const bossBack = () => bossV && !bossV.placeholder ? 12.8 * BOSS_K : 17.6;

  // where the mouth is in the world (for the fire, and for fx3d)
  function mouth(g) {
    const b = g.boss;
    if (bossV?.mouthTip) { bossV.root.updateMatrixWorld(true); return bossV.mouthTip.getWorldPosition(new THREE.Vector3()); }
    const m = mouthAt(b);
    return new THREE.Vector3(m.x, 11, m.y);
  }

  function syncUnits(g, dt, t) {
    const b = g.boss;
    for (const u of g.units) {
      if (u.gone) continue;
      if (u.role === 'rider') { syncRider(g, u, dt, t); continue; }
      const pet = CLASS[u.cls]?.pet;
      const v = pet ? view(u, 'pet:' + u.cls, makers.pet(u.cls)) : view(u, 'hero:' + u.cls, makers.hero(u.cls));
      count(pet ? 'pet' : 'hero'); count((pet ? 'pet:' : 'hero:') + u.cls);
      const yaw = heading(v, u.x, u.y, b.x, b.y, dt);
      const hop = u.dance ? Math.abs(Math.sin(u.dance * 22)) * 1.2 : 0;
      v.root.position.set(u.x, hop, u.y);
      v.root.rotation.set(0, -yaw, 0);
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
        animate(v, (pet ? hooks.pet : hooks.hero)(u, g, st), dt);
      }
      const ch = u.burn ? Math.min(1, u.burn.t / 3.2) * 0.9 : 0;
      tintView(v, { flash: u.hit > 0 && !ch ? 0.4 : 0, char: ch });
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
  }

  // ---- the boss's back, where the horse guy climbs: a point given in boss-local px (lx toward the head, ly to its
  // right, as world.js keeps u.lx, u.ly) is found on the top of the fur in the bind pose, then carried by the body
  // and spine bones as the boss walks, rears, shakes and dies, so he rides every clip
  let backGrid = null;
  function backHeight(lx, ly) {
    if (!backGrid) {
      backGrid = new Map();
      const p = new THREE.Vector3();
      models.boss?.scene.traverse(o => {
        if (!o.isSkinnedMesh || /leaf/.test(o.material?.name || '')) return;   // (not the sprout's leaves)
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
          const k = Math.round(p.x) + ',' + Math.round(p.z);
          if (!(backGrid.get(k) >= p.y)) backGrid.set(k, p.y);
        }
      });
    }
    let h = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) h = Math.max(h, backGrid.get(Math.round(lx) + dx + ',' + (Math.round(ly) + dz)) || 0);
    return h || 12.8;
  }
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
    const bb = backBones();
    const b0 = bossV.root;
    if (!bb) {
      b0.updateMatrixWorld(true);
      outP.set(lx, bossBack() - sink, ly).applyMatrix4(b0.matrixWorld);
      outQ.setFromRotationMatrix(b0.matrixWorld).multiply(_qy.setFromAxisAngle(_up, -localYaw));
      return;
    }
    b0.updateMatrixWorld(true);
    const { sk, body, spine } = bb;
    _p.set(lx, backHeight(lx, ly) - sink, ly);
    _mA.multiplyMatrices(sk.bones[body].matrixWorld, sk.boneInverses[body]);
    _mB.multiplyMatrices(sk.bones[spine].matrixWorld, sk.boneInverses[spine]);
    const k = clamp((lx + 3) / 7, 0, 1);   // behind the haunches it rides the body bone, toward the shoulders the spine
    outP.copy(_p).applyMatrix4(_mA); _pB.copy(_p).applyMatrix4(_mB); outP.lerp(_pB, k);
    _mA.decompose(_s, _q, _s); _mB.decompose(_s, _qB, _s);
    outQ.copy(_q).slerp(_qB, k).multiply(_qy.setFromAxisAngle(_up, -localYaw));
  }

  function syncRider(g, u, dt, t) {
    const b = g.boss;
    count('rider');
    const hv = u.horse ? syncHorse(u.horse, u.horse.x, u.horse.y, u.horse.face, u.horse.walk, dt, t, u, u.mounted) : null;
    const v = view(u, 'rider', makers.rider());
    const real = !v.placeholder;
    const st = track(v, u.x, u.y, g, u.state === 'climb' ? u.atk : null);
    if (u.state === 'flung' && st.state !== 'flung') { st.flings = (st.flings || 0) + 1; st.flungYaw = Math.atan2(b.y - u.y, b.x - u.x); }
    st.state = u.state;
    let h = 0, yaw, pitch = 0, roll = 0, x = u.x, y = u.y, placed = false;
    if (u.mounted) {
      yaw = u.horse.face; h = real ? 4.81 : 5.6;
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
      if (real && bossV) {
        onBack(u.lx ?? 0, u.ly ?? 0, st.backYaw, 0.4, v.root.position, v.root.quaternion);
        placed = true;
      } else { h = bossBack() - 0.6 + (b.act?.kind === 'shake' ? Math.abs(Math.sin(t * 40)) * 1.2 : 0); yaw = b.face + Math.PI / 2 + Math.sin(t * 6) * 0.2; pitch = 0.5; }
    } else if (u.state === 'flung' || u.state === 'stun') {
      // (the fall clip tumbles him backwards and lays him down: he faces the boss that threw him)
      yaw = real ? st.flungYaw ?? heading(v, u.x, u.y, b.x, b.y, dt) : heading(v, u.x, u.y, b.x, b.y, dt);
      if (!real) { h = u.state === 'flung' ? Math.sin(Math.PI * (1 - Math.max(0, u.flungT) / 0.4)) * 9 + 0.6 : 0.6; roll = Math.PI / 2; }
    } else yaw = heading(v, u.x, u.y, b.x, b.y, dt);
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
    tintView(v, { flash: u.hit > 0 ? 0.4 : 0, glow: climbing ? { c: '#fff3d6', k: 0.28 } : null });
    const rp = v.root.position;
    if (u.state === 'stun') { const a = t * 6; for (const s of [0, Math.PI]) glow.add(u.x + Math.cos(a + s) * 2.6, 3.2, u.y + Math.sin(a + s) * 2.6, PAL.gold, 1, 1.6); }
    if (u.mounted && Math.floor(t * 3) % 4 === 0) glow.add(rp.x + Math.cos(u.horse.face) * 2, rp.y + 5, rp.z + Math.sin(u.horse.face) * 2, '#ffffff', 0.8, 1.4);
    if (u.stab > 0) glow.add(rp.x, rp.y + 1, rp.z, PAL.sigil, 1, 3);
  }

  // a horse: the rider's (ridden or waiting for him), or a loose one bolting off after he fell
  function syncHorse(key, x, y, face, walk, dt, t, owner, ridden) {
    const v = view(key, 'horse', makers.horse());
    count('horse');
    const st = track(v, x, y, curG);
    const moving = st.pace > 3;
    st.speed = paced(st.pace, PACE.horse, 0.8, 2.5);
    v.root.position.set(x, 0, y);
    v.root.rotation.set(0, -face, 0);
    if (v.placeholder) {
      const ph = (walk || 0) / 1.6 * (TAU / 4);
      v.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * 0.6 * (moving ? 1 : 0); });
      v.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.6 : 0;
      v.head.rotation.z = -0.7 + Math.sin(ph) * 0.08;
    } else animate(v, hooks.horse({ moving, dead: false }, curG, st), dt);
    tintView(v, { flash: owner?.hit > 0 && ridden ? 0.3 : 0 });
    return v;
  }

  function syncAdds(g, dt, t) {
    for (const a of g.adds) {
      const v = view(a, 'add:' + a.kind, makers.add(a.kind, g.look));
      count('add');
      const yaw = heading(v, a.x, a.y, g.boss.x + (a.fx || 1) * 100, g.boss.y, dt);
      v.root.position.set(a.x, (a.z || 0) + (a.swing > 0 && a.kind === 'gnasher' ? 1 : 0), a.y);
      v.root.rotation.set(0, -yaw, 0);
      v.body.position.y = a.moving ? Math.abs(Math.sin((a.walk || 0) * 2)) * 0.5 : 0;
      tintView(v, { flash: a.hit > 0 ? 0.4 : 0 });
      if (a.kind === 'necro') for (let i = 0; i < 2; i++) glow.add(a.x - 1 + i * 2, 8.5, a.y, (a.charges || 0) > i ? PAL.heal : '#2e1a3c', 1, 1.3);
    }
  }

  function syncCorpses(g) {
    let nb = 0;
    for (const c of g.corpses) {
      if (c.critter) continue;
      const v = view(c, 'corpse:' + c.cls, makers.corpse(c.cls));
      count('corpse');
      const a = c.t > 30 ? Math.max(0, (40 - c.t) / 10) : 1;
      if (v.fresh) {
        v.fresh = false;
        // (it falls the way the living one was facing: away from the boss that killed it)
        const was = pools.get((CLASS[c.cls]?.pet ? 'pet:' : c.cls === 'rider' ? '' : 'hero:') + c.cls)?.map.get(c.u)
          || (c.cls === 'rider' ? pools.get('rider')?.map.get(c.u) : null);
        v.rot = was?.st?.yaw != null ? -was.st.yaw : (c.fx || 1) > 0 ? 0 : Math.PI;
        if (was?.st?.yaw == null) v.rot += (hash(Math.round(c.x), Math.round(c.y)) - 0.5) * 1.2;
      }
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
      v.root.position.set(c.x, -0.3, c.y);
      v.root.rotation.set(0, v.rot, 0);
      const k = 0.9;
      v.body.scale.set(k * (c.squish ? 1.45 : 1), k * (c.squish ? 0.35 : 1), k * (c.squish ? 1.45 : 1));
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
      tintView(v, { char: c.charred ? 0.85 : 0, alpha: Math.min(0.8, a * 0.95), dead: true });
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
    const d = g.abil.breath, m = mouth(g);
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
  function syncRare(g, t) {
    for (const o of g.balls || []) { count('ball'); glow.add(o.x, 2.5, o.y, PAL.fireball, 1, 5); glow.add(o.x, 2.5, o.y, PAL.fire3, 1, 2.4); }
    for (const i of g.ice || []) {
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
    if (!beamV) {
      beamV = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: PAL.beam, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      effects.add(beamV);
    }
    beamV.visible = false;
    if (a?.kind === 'beam' && a.fired && !b.dead) {
      count('beam');
      const e = beamEnd(g), w = g.abil.beam.width, fade = Math.min(1, (g.abil.beam.wind + g.abil.beam.dur - a.t) / 0.25);
      beamV.visible = true;
      beamV.position.set(b.x + Math.cos(b.face) * (10 + (e.len - 10) / 2), 8, b.y + Math.sin(b.face) * (10 + (e.len - 10) / 2));
      beamV.scale.set(w * 0.8, e.len - 10, w * 0.8);
      beamV.rotation.set(0, -b.face, -Math.PI / 2);
      beamV.material.opacity = fade * (0.7 + 0.3 * Math.sin(t * 60));
    }
    for (const s of g.ashes || []) {
      const v = view(s, 'ash', () => {
        const root = new THREE.Group();
        const m = new THREE.Mesh(geo('discHi', () => new THREE.CircleGeometry(1, 32)), new THREE.MeshBasicMaterial({ color: '#1a1410', transparent: true, opacity: 0.55, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.y = 0.05; root.add(m);
        return { root, m, mats: [] };
      });
      v.root.position.set(s.x, 0, s.y); v.m.scale.setScalar(s.r || 8);
    }
  }

  // ---------------------------------------------------------------------------------------------- camera

  const cam = { tx: 160, tz: 98, dist: 300, pitch: 52 * Math.PI / 180, fitAspect: 0, fx: 160, fz: 98, aimX: 160, aimZ: 98 };
  // finds the distance and aim point at which the whole henge (the leash, 60 px round the path) fits the screen,
  // between the HUD's top lines and its ability bar
  function fitCamera(m, aspect, camera = mainCamera, out = cam) {
    camera.aspect = aspect;
    const A = m.A || { x: 92, y: 98 }, B = m.B || { x: 228, y: 98 };
    const pts = [];
    for (const p of leashRing({ A, B }, LEASH + 4, 12)) { pts.push(new THREE.Vector3(p.x, 0, p.y), new THREE.Vector3(p.x, 6, p.y)); }
    // ...and the 2D game's whole field across: its east and west edges are where raids stage their pull countdown and
    // where heroes walk in, flee and stand to cast, so x 0..320 must be on screen from y 60 to 160 (feet and heads)
    const side = [];
    for (const y of [60, 80, 98, 120, 140, 160]) for (const x of [2, 318]) side.push(new THREE.Vector3(x, 0, y), new THREE.Vector3(x, 8, y));
    const yTop = 0.70, yBot = -0.76, xMax = 0.95, xSide = 0.99;
    const project = (D, tz) => {
      const cx = (A.x + B.x) / 2;
      camera.position.set(cx, Math.sin(cam.pitch) * D, tz + Math.cos(cam.pitch) * D);
      camera.lookAt(cx, 0, tz);
      camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { const q = p.clone().project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      let s0 = 9, s1 = -9;
      for (const p of side) { const q = p.clone().project(camera); s0 = Math.min(s0, q.x); s1 = Math.max(s1, q.x); }
      return { x0, x1, y0, y1, s0, s1 };
    };
    const center = D => {
      let tz = (A.y + B.y) / 2;
      for (let i = 0; i < 12; i++) {
        const r = project(D, tz), mid = (r.y0 + r.y1) / 2, want = (yTop + yBot) / 2;
        tz -= (mid - want) * D * 0.35;
      }
      return tz;
    };
    const search = side => {
      let lo = 60, hi = 3000;
      for (let i = 0; i < 24; i++) {
        const D = (lo + hi) / 2, tz = center(D), r = project(D, tz);
        const fits = r.x1 - r.x0 <= xMax * 2 && r.y1 - r.y0 <= yTop - yBot && (!side || r.s1 - r.s0 <= xSide * 2);
        if (fits) hi = D; else lo = D;
      }
      return hi;
    };
    // (the title's low shot is framed on the henge alone, as it was before the play camera took in the field's edges)
    out.hengeDist = search(false);
    const hi = search(true);
    out.dist = hi; out.tz = center(hi); out.tx = (A.x + B.x) / 2;
    out.fitAspect = aspect; out.fitMap = m;
    return out;
  }

  // Which scenery can ever be on screen: the play camera fitted to a tall and a very wide window, and the title's low
  // wide shot with its drift, each with a margin for the follow, the shake and the shadows trees throw in. Trees and
  // bushes outside all of them are never built (the forest rows would otherwise be most of the triangles drawn).
  function sceneryFrusta(m) {
    const out = [], c = new THREE.PerspectiveCamera(camera.fov, 1, 5, 6000), M = new THREE.Matrix4();
    for (const aspect of [1.25, 1.78, 2.4]) {
      const f = fitCamera(m, aspect, c, {});
      const poses = [[f.tx, f.tz, cam.pitch, f.dist, 0]];
      for (const dx of [-30, 0, 30]) poses.push([f.tx + dx, 78, 0.24, f.hengeDist * 0.92, 16]);
      for (const [x, z, pitch, dist, h] of poses) {
        c.aspect = aspect; c.fov = camera.fov + 6; c.updateProjectionMatrix();
        c.position.set(x, Math.sin(pitch) * dist, z + Math.cos(pitch) * dist); c.lookAt(x, h, z); c.updateMatrixWorld();
        out.push(new THREE.Frustum().setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)));
      }
    }
    return out;
  }

  function placeCamera(g, view, dt) {
    const b = g.boss;
    // a gentle follow toward the boss, and a slow drift
    const fk = 1 - Math.exp(-2.5 * dt);
    const wantX = cam.tx + (b.x - cam.tx) * 0.07, wantZ = cam.tz + (b.y - 98) * 0.05;
    cam.fx += (wantX - cam.fx) * fk; cam.fz += (wantZ - cam.fz) * fk;
    const t = view.t || 0;
    let pitch = cam.pitch, dist = cam.dist, x = cam.fx + Math.sin(t * 0.13) * 1.2, z = cam.fz;
    // the title shot: lower and further, the sky and the clouds over the trees
    const tk = view.titleK ?? 0;
    if (tk > 0) {
      pitch = lerp(pitch, 0.24, tk); dist = lerp(dist, (cam.hengeDist || dist) * 0.92, tk);
      // (swung ~34 px east, so the boss at the first rock stands in the lower-left, clear of the centred title card)
      x += (34 + Math.sin(t * 0.06) * 8) * tk; z = lerp(z, 78, tk);
    }
    // (tests: R.debugCam = { x, y, dist, pitch, h, yaw } puts the camera anywhere)
    const dc = api.debugCam;
    if (dc) { x = dc.x; z = dc.y; dist = dc.dist ?? 80; pitch = dc.pitch ?? 0.6; }
    // (dc.yaw swings a test camera round its target: 0 looks from the south, as the game does)
    const cy = dc?.yaw || 0;
    camera.position.set(x + Math.sin(cy) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, z + Math.cos(cy) * Math.cos(pitch) * dist);
    camera.lookAt(x, dc ? (dc.h ?? 4) : lerp(0, 16, tk), z);
    // screen shake (Settings: calm turns it off)
    const s = g.shake > 0 && !view.calm ? Math.ceil(g.shake * 4) : 0;
    if (s) {
      const ox = (Math.floor(g.t * 40) % 2) ? s : -s, oy = ((Math.floor(g.t * 33) % 2) ? s : -s) * 0.6;
      camera.position.x += ox * 0.6; camera.position.y += oy * 0.6;
    }
    camera.updateMatrixWorld();
  }

  // ---------------------------------------------------------------------------------------------- public

  const fx = createFx(scene, {
    THREE, toon, SHARED, PAL, camera, renderer, quality,
    at: (x, h, y) => new THREE.Vector3(x, h, y),
    mouth: g => mouth(g),
    bossObject: () => bossV?.root || null,
  });
  const H_ = name => fx.handles?.has?.(name);

  let lastT = performance.now(), clock = 0, lastGT = 0, lastGame = null;
  let curG = null;
  function render(g, view = {}) {
    curG = g;
    const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now; clock += dt;
    const t = view.frozen ? g.t : clock;
    // the characters animate on the game's own clock, so a pause or a test's frozen step holds or jumps them exactly
    // as the rules do; the title (where no time passes in g) breathes on the wall clock
    let gdt = g.t - lastGT;
    if (g !== lastGame) { gdt = 0; lastGame = g; }
    lastGT = g.t;
    const adt = view.live ? dt : clamp(gdt, 0, 30);
    frame++;
    for (const k in stats) delete stats[k];
    if (levelFor !== g.map) { buildLevel(g); levelFor = g.map; clearViews(); }
    const w = g.map.wind;
    if (w) SHARED.uWind.value.set(w.x || 0, w.y || 0); else SHARED.uWind.value.set(6, -3);
    SHARED.uTime.value = clock;
    const size = renderer.getSize(new THREE.Vector2());
    const aspect = size.x / Math.max(1, size.y);
    if (Math.abs(aspect - cam.fitAspect) > 1e-3 || cam.fitMap !== g.map) { fitCamera(g.map, aspect); cam.fx = cam.tx; cam.fz = cam.tz; }
    placeCamera(g, { ...view, t: clock }, dt);
    for (const c of clouds) { c.position.x += (SHARED.uWind.value.x || 4) * dt * 2; if (c.position.x > 1800) c.position.x -= 2900; }
    // the evade cue: the henge glows warning-red while the boss is out past it
    if (henge) {
      const e = g.boss.evade && !g.boss.dead ? 0.35 + 0.25 * Math.sin(clock * 9) : 0;
      for (const grpH of henge) grpH.traverse(o => { if (o.isMesh && o.material.emissive) { const b0 = o.material.userData.henge0; o.material.emissive.setRGB(e * 0.9, e * 0.15, e * 0.08); if (b0) o.material.emissive.add(b0); } });
    }

    glow.begin();
    syncBoss(g, adt, t);
    syncUnits(g, adt, t);
    syncAdds(g, dt, t);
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
    // the aim point, a soft ring on the ground where the mouse is
    if (view.cursor && view.mx != null) { glow.add(view.mx, 0.5, view.my, g.boss.act ? PAL.gold : PAL.cream, 0.35, 3); }
    glow.end();
    sweep();
    fx.update(g, dt, { t, calm: view.calm, mx: view.mx, my: view.my });
    glow.mat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    renderer.render(scene, camera);
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const api = {
    debugCam: null,
    renderer, scene, camera, quality, fx, glInfo,
    render,
    // a new run: forget every view (the scenery is rebuilt when the map changes)
    reset() { clearViews(); fx.reset?.(); },
    // after assets arrive: rebuild everything from the registry
    rebuild() { clearViews(); levelFor = null; for (const k in envPH) delete envPH[k]; },
    setSize(w, h, dpr) {
      renderer.setPixelRatio(Math.min(dpr || 1, quality === 'low' ? 1 : 1.5));
      renderer.setSize(w, h, false);
    },
    // screen (CSS px inside the canvas) → world { x, y } on the ground
    pick(cx, cy) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      return { x: hit.x, y: hit.z };
    },
    // world (x, height, y) → overlay px on the 320×180 HUD canvas
    project(x, h, y) {
      tmp.set(x, h, y).project(camera);
      return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, z: tmp.z };
    },
    // (fx.counts: what fx3d.js drew this frame, for the kinds it took over; added by the effects agent)
    // (tests: the boss's view, and the views of one kind of thing: pools('hero:mage'))
    bossView: () => bossV,
    views: kind => [...(pools.get(kind)?.map.values() || [])],
    stats: () => ({ ...stats, ...(fx.counts || {}), glow: glow.count, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  };
  return api;
}
