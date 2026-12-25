// Picks the clip a monster model should be playing (idle, move, attack, hit, death) from what its fighter is
// doing. Used by main.js for every model that carries those clips (tools/art/monsters.py bakes them in).
// o is the Group from models.spawn, e the fighter, (x, z) where it is this frame.
import * as THREE from 'three';
import { shadowsOn } from './cull.js';
import { iceShade, iceTick } from './mon-ice.js';      // the Freezer Aisle's four: their contact shadow, and the one that hangs

// A soft contact shadow under each monster, for the quality levels that run without shadow maps (it fades
// itself out when the renderer has real shadows on). One texture and material for all of them.
let blobMat = null;
function blobFor(o) {
  if (/freezer_|icebound|glacial/.test(o.userData.model)) { o.add(o.userData.blob = iceShade(o)); return; }
  if (!blobMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.8 });
  }
  const box = new THREE.Box3();
  o.children[0].traverse(m => { if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } });
  const sz = box.getSize(new THREE.Vector3()), mat = blobMat, d = Math.min(9, Math.max(0.7, Math.max(sz.x, sz.z) * 0.95));
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(d, d), mat);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.04; blob.renderOrder = 2; blob.name = 'mon_blob';
  blob.onBeforeRender = r => { mat.opacity = r.shadowMap?.enabled ? 0 : 0.8; };
  o.add(blob); o.userData.blob = blob;
}

// 'wait': what an ambusher does until somebody comes (a skitterer hangs from the roof like an icicle); 'drop': how it comes down
const calm = e => !e.dead && !e.autoTarget && e.hp >= e.maxHp;
// Metres a second the feet of a walk clip cover, for models whose legs you can see: the clip is played as fast as they go.
const STRIDE = {      // the art scripts print them
  boss_gillmaster_fenn: 4.4 / 1.12, boss_puffball_choir: 4.4 / 1.4,      // at scale 1: driveAnim multiplies by the size they are shown at (js/world.js)
  boss_gristle: 3.83, boss_shelf_sentinel: 4.05,
  boss_kindling_foreman: 4.4, boss_pallet_colossus: 4.4,
  mon_spore_hulk: 4.37, mon_morel_stalker: 4.47, mon_deep_sporeling: 3.94,
  mon_freezer_frostling: 2.56, mon_freezer_yeti: 4.30, mon_icebound_cultist: 2.87, mon_glacial_skitterer: 4.13,
  mon_clearance_mannequin: 3.3, mon_shutter_guard: 4.04, mon_bargain_fiend: 4.5,
  mon_cow: 1.2, mon_sheep: 1.1,
  mon_ember_hound: 4.35, mon_warehouse_imp: 4.0, mon_night_crew: 4.45, mon_slag_golem: 2.8,
};
const RUN = { mon_cow: 4.6, mon_sheep: 5.2 };      // the same for the gallop of those that have one
// Light with a gradient in it (materials named *_flare, tools/art/mon_deeps.py) burns with what the monster is doing.
// The light round it: one soft additive sprite a lamp, riding on a bone, so it grows and dies with what the clip does to that bone.
// [bone, colour, radius in metres, how far it is drawn toward the camera, the way the lamp faces (model space, +z = front; none = all round),
//  how far out along that way the glow sits: the bone is at the bottom of a throat, the glow is on the lips,
//  hush: [radius, strength, metres lower] when it is only humming; the full glow is for attack, cast and rage]
// pool: the same light on the floor, [radius, strength].
const HALO = {
  boss_gillmaster_fenn: { pool: [1.5, 0.5], lamps: [['flame', 0x7fd61e, 0.66, 0.3]] },
  mon_spore_hulk: { pool: [1.9, 0.42], lamps: [['pulse', 0xd2d83c, 0.85, 0.35]] },      // its heartbeat: the clips swell this bone with the puffball
  boss_puffball_choir: { pool: [2.1, 0.34], shout: 0.44, lamps: [['g0', 0xff7a1e, 0.46, 0.2, [-0.01, 0.28, 0.96], 0.40, [0.62, 0.5, 0.07]], ['g1', 0xff6a2a, 0.46, 0.18, [-0.15, 0.25, 0.96], 0.24], ['g2', 0xff8030, 0.50, 0.16, [-0.10, 0.11, 0.99], 0.27]] },
  mon_shadow_shopper: { pool: [1.1, 0.2], lamps: [['lampF', 0x2fc4e8, 0.35, 0.25, [0, -0.1, 1], 0.05]] },      // the closing-time packs: faces that light what is round them (tools/art/mon_closing.py glow_clips)
  mon_clearance_mannequin: { pool: [0.9, 0.14], lamps: [['lampF', 0xffa52a, 0.4, 0.2, [-0.2, 0, 1], 0.03]] },
  mon_bargain_fiend: { pool: [0.9, 0.14], lamps: [['lampF', 0xffa020, 0.4, 0.2, [0, -0.2, 1], 0.05]] },
  mon_feral_cart: { pool: [0.9, 0.16], lamps: [['lampF', 0xff7a24, 0.46, 0.25, [0, -1, 0.3], 0.05]] },
  mon_shutter_guard: { pool: [1.0, 0.13], lamps: [['lampF', 0xff9428, 0.42, 0.1, [0, -0.3, 1]], ['lampB', 0xff8a20, 0.34, 0.12]] },
};
// shout: the moment of the attack clip (0..1) when a ring of sound leaves every lamp that faces somewhere.
let haloTex = null, mouthTex = null, ringTex = null;                                         // mouthTex: weaker in the middle, so what glows down a throat keeps its own dark and light
const _c = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _f = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
function breath() {                                                           // a sung note, as it leaves the lips: torn strokes and warm spores, open at the top, where the eyes are
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  g.translate(128, 128); g.lineCap = 'round'; g.filter = 'blur(1.6px)';
  for (let i = 0; i < 46; i++) {                                             // canvas angles: PI / 2 is down
    const a = Math.PI / 2 + (rnd() + rnd() - 1) * 2.5, len = 0.12 + 0.42 * rnd(), r = 104 + 16 * (rnd() - 0.5), top = Math.max(0, -Math.sin(a + len / 2));
    g.strokeStyle = `rgba(255,255,255,${(0.16 + 0.44 * rnd()) * (1 - 0.8 * top)})`; g.lineWidth = 1.5 + 7 * rnd() ** 2; g.beginPath(); g.arc(0, 0, r, a, a + len); g.stroke();
  }
  for (let i = 0; i < 90; i++) { const a = Math.PI / 2 + (rnd() + rnd() - 1) * 2.7, r = 92 + 34 * rnd(); g.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * rnd()})`; g.beginPath(); g.arc(r * Math.cos(a), r * Math.sin(a), 0.8 + 2.4 * rnd() ** 2, 0, 7); g.fill(); }
  return new THREE.CanvasTexture(c);
}
function lamps(o, a) {
  const H = HALO[o.userData.model]; a.halo = [];
  if (!H) return;
  if (!haloTex) {
    const soft = stops => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [t, v] of stops) gr.addColorStop(t, `rgba(255,255,255,${v})`);
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
    };
    haloTex = soft([[0, 1], [0.15, 0.72], [0.35, 0.34], [0.6, 0.11], [0.82, 0.025], [1, 0]]); mouthTex = soft([[0, 0.06], [0.2, 0.12], [0.36, 0.56], [0.5, 0.40], [0.7, 0.14], [0.86, 0.035], [1, 0]]); ringTex = breath();
  }
  o.updateMatrixWorld(true); const inv = o.getWorldQuaternion(new THREE.Quaternion());
  for (const [name, color, r, near, way, out = 0, hush] of H.lamps) {
    const bone = o.getObjectByName(name); if (!bone) continue;
    const mat = new THREE.SpriteMaterial({ map: way ? mouthTex : haloTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), sp = new THREE.Sprite(mat), L = { sp, bone, r, way, out, hush, k: 1 };
    const fwd = way && new THREE.Vector3(...way).normalize().applyQuaternion(inv).applyQuaternion(bone.getWorldQuaternion(_q).clone().invert()); L.fwd = fwd;
    if (fwd && H.shout) L.rings = [0, 0.13].map(late => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffa24a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      m.name = 'mon_halo'; m.renderOrder = 5; m.visible = false; m.raycast = () => {}; m.userData.late = late; o.add(m); return m;
    });
    sp.name = 'mon_halo'; sp.renderOrder = 4; sp.castShadow = false; sp.raycast = () => {};
    sp.onBeforeRender = (rd, sc, cam) => {                                   // toward the eye, so it lies over the lips it lights; gone when the mouth is turned away
      sp.getWorldPosition(_p); cam.getWorldDirection(_d).negate(); let f = 1;
      if (cam.isPerspectiveCamera) { _d.copy(_c.setFromMatrixPosition(cam.matrixWorld)).sub(_p); f = 0.3 + 0.7 * THREE.MathUtils.smoothstep(_d.length(), 2.5, 8); _d.normalize(); } else f = 0.85;      // from high up the song has to carry further. Not a fog in the eyes of whoever stands right in front of it
      if (fwd) f *= THREE.MathUtils.smoothstep(_c.copy(fwd).applyQuaternion(bone.getWorldQuaternion(_q)).dot(_d), -0.1, 0.6);
      const w = sp.matrixWorld.elements, u = near * L.s; w[12] += _d.x * u; w[13] += _d.y * u; w[14] += _d.z * u;
      mat.opacity = Math.min(1, L.k * f);
    };
    o.add(sp); a.halo.push(L);
  }
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex, color: H.lamps[0][1], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  pool.rotation.x = -Math.PI / 2; pool.renderOrder = 3; pool.name = 'mon_halo'; pool.raycast = () => {}; o.add(pool); a.pool = [pool, ...H.pool];
}
function shine(o, a) {                                                        // after the clip has moved the bones: where the lamps are and how bright
  if (!a.halo) lamps(o, a);
  if (!a.halo.length) return;
  let x = 0, z = 0, k = 0; const S = o.getWorldScale(_c).x, shout = HALO[o.userData.model].shout, act = o.userData.clips.attack, now = shout && act?.isRunning() && act.getEffectiveWeight() > 0.3 ? act.time / act.getClip().duration : 0, inv = o.getWorldQuaternion(_r).invert();
  for (const L of a.halo) {
    const b = L.bone.getWorldScale(_p).x / S; L.s = S; L.k = Math.min(1, Math.max(0, L.way ? (b - 0.45) * 1.15 : (b - 0.35) * 1.15)) * Math.min(1.3, a.glow) * (L.way ? (a.st === 'move' ? 0.95 : 0.62) : 0.34);
    o.worldToLocal(L.bone.getWorldPosition(_p)); if (L.fwd) _p.addScaledVector(_f.copy(L.fwd).applyQuaternion(L.bone.getWorldQuaternion(_q)).applyQuaternion(inv), L.out);
    if (L.hush) { const q = Math.max(0, 1 - a.loud), [r, s, dn] = L.hush; L.k *= 1 - q * (1 - s); L.R = L.r * (1 - q * (1 - r)); _p.y -= q * dn; }
    for (const m of L.rings || []) {                                         // the chord itself: rings that leave the lips, grow and are gone before the next breath
      const u = (now - shout - m.userData.late) / 0.34; m.visible = u > 0 && u < 1; if (!m.visible) continue;
      const g = 1 - (1 - u) ** 2; m.position.copy(_p).addScaledVector(_f, L.r * (0.10 + 3.4 * g)); m.quaternion.setFromUnitVectors(_z, _f); m.rotateZ((m.userData.late ? -0.5 : 0.25) + 0.5 * u); m.scale.setScalar(L.r * (0.9 + 1.5 * g)); m.material.opacity = Math.max(0, 1 - u / 0.62) ** 0.8;      // off toward whoever it is meant for, and gone before it is a hoop round the face
    }
    L.sp.position.copy(_p); L.sp.scale.setScalar(2 * (L.R ?? L.r) * (0.75 + 0.35 * b));
    x += _p.x * L.k; z += _p.z * L.k; k += L.k;
  }
  const [m, r, q] = a.pool, n = a.halo.length; if (k > 0.001) m.position.set(x / k, 0.02, z / k + (n > 1 ? 0.75 : 0)); m.scale.setScalar(2 * r); m.material.opacity = q * k / n; m.visible = k > 0.01;
}
// Skills used on the run: the legs keep running and only the upper body plays, laid over the walk. A buff has a clip of its own ('buff').
// [the aura that tells it was a buff, the bones that are taken over]
const BUFF = { mon_ember_hound: ['howl', /^(neck|head|jaw|ear|m\d|fire|throat|spit)/], mon_slag_golem: ['harden', /^(chest|head|jaw|arm|fist|cone|core|flare|tape)/] };
const overlays = new Map();
function buffing(o, a, e) {                                                    // true: this swing is played over the legs, not as the attack
  const B = BUFF[o.userData.model], C = o.userData.clips; if (!B || !C?.buff) return false;
  const au = e.auras?.find(x => x.key === B[0] && (!x.src || x.src === e.id)), fresh = au && au.until !== a.auraT;
  if (au) a.auraT = au.until;
  if (!fresh && a.spd < 1.5) return false;
  const from = fresh ? C.buff : C.attack, clip = from.getClip(); a.buff = fresh;
  if (!overlays.has(clip)) overlays.set(clip, new THREE.AnimationClip(clip.name + '-over', clip.duration, clip.tracks.filter(t => B[1].test(t.name))));
  a.over?.stop(); a.over = from.getMixer().clipAction(overlays.get(clip)); a.over.setLoop(THREE.LoopOnce, 1); a.over.clampWhenFinished = true; a.over.reset().play();
  return true;
}
function overlay(o, a, e) {                                                    // a big weight beats the clip under it, bone by bone
  if (!a.over?.isRunning() && !a.over?.paused) return;
  const T = a.over.getClip().duration, t = a.over.time, k = Math.min(1, t / 0.14 + 0.04, (T - t) / 0.2), s = k * k * (3 - 2 * k);
  if (e.dead || a.atk > 0 || t >= T - 0.001) { a.over.stop(); heat(o, a, 1); return; }
  a.over.setEffectiveWeight(s / (1.03 - s)); if (a.buff) heat(o, a, 1 - 0.85 * bell(t / T, 0, 0.3, 0.5) + 1.1 * bell(t / T, 0.45, 0.62, 1));
}
const bell = (t, a, m, b) => t <= a || t >= b ? 0 : t < m ? THREE.MathUtils.smoothstep(t, a, m) : 1 - THREE.MathUtils.smoothstep(t, m, b);
function heat(o, a, v) {                                                       // slag that sets and flares (js/ember-mat.js 'lava'): this one's own material from now on
  if (o.userData.model !== 'mon_slag_golem') return;
  if (!a.lava) { a.lava = []; o.traverse(m => { if (m.isMesh && m.material?.userData.ember === 'lava') { m.material = m.material.clone(); a.lava.push(m.material); } }); }
  for (const m of a.lava) m.userData.heat.value = v;
}
function burn(o, a, e, st, dt) {
  if (!a.lit) { a.lit = []; o.traverse(m => { if (m.isMesh && /_flare$/.test(m.material?.name)) { m.material = m.material.clone(); m.castShadow = false; a.lit.push([m, m.material.color.r]); } }); a.glow = 1; a.t = 0; }
  if (!a.lit.length) return;
  a.t += dt;
  const to = st === 'death' ? 0.28 : st === 'attack' ? 1.55 : st === 'cast' ? 1.4 + 0.2 * Math.sin(a.t * 21) : st === 'rage' ? 1.3 + 0.12 * Math.sin(a.t * 26) : st === 'move' && HALO[o.userData.model]?.shout ? 1.2 : 0.92 + 0.08 * Math.sin(a.t * 3.5);
  a.loud = (a.loud || 0) + ((st === 'attack' || st === 'cast' || st === 'rage' ? 1 : 0) - (a.loud || 0)) * Math.min(1, dt * 9);
  a.glow += (to - a.glow) * Math.min(1, dt * (st === 'death' ? 2 : 9));
  for (const [m, k] of a.lit) m.material.color.setScalar(k * a.glow);
}

// Giants whose planted feet you can watch: they step round before they set off, and the body never outruns the legs.
// Only what is drawn: the fight goes by the fighter's own place. Returns false for everything else.
const HEAVY = new Set(['boss_kindling_foreman', 'boss_pallet_colossus']);
const blowT = u => { const c = u.clips?.attack; return c ? c.time / c.getClip().duration : 1; };
export function heavyStep(o, it, dt) {
  if (!HEAVY.has(it.model)) return false;
  const u = o.userData, a = u.anim, gone = Math.hypot(it.x - o.position.x, it.z - o.position.z);
  if (a?.st === 'attack' && blowT(u) < 0.62 && gone < 1.8) return true;          // it has put its weight into the blow: it stands where it stands until that has landed
  let dy = it.face - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (a) a.dy = Math.abs(dy);
  if (a && u.clips?.turn && a.dy > 0.5 && gone < 3 && (a.st === 'idle' || a.st === 'rage' || a.st === 'move' || a.st === 'attack')) return true;      // a foot comes up first
  if (a && a.st === 'turn' && u.clips?.turn && gone < 3.4) {                           // goes round on the foot that is down, and the body with it
    a.feet ||= ['L', 'R'].map(s => o.getObjectByName('foot' + s)); const c = u.clips.turn, f = a.feet[a.down = c.time / c.getClip().duration % 1 < 0.5 ? 1 : 0];
    if (f) {
      const w = f.matrixWorld.elements, x = w[12] - o.position.x, z = w[14] - o.position.z, q = 10.5 * dt * Math.abs(Math.sin(2 * Math.PI * c.time / c.getClip().duration)) ** 0.7, end = r => Math.hypot(it.x - (w[12] - x * Math.cos(r) - z * Math.sin(r)), it.z - (w[14] - z * Math.cos(r) + x * Math.sin(r)));
      a.way ||= a.dy < 2.2 ? Math.sign(dy) || 1 : end(1.6) < end(-1.6) ? 1 : -1;            // right about: by the side that takes it where it is going
      const to = a.dy > 1.5 && Math.sign(dy) !== a.way ? dy + 2 * Math.PI * a.way : dy, r = Math.max(-q, Math.min(q, to)), s = Math.sin(r), k = Math.cos(r);
      o.rotation.y += r; o.position.x += x - (x * k + z * s); o.position.z += z - (z * k - x * s);
      a.go = 0; if (Math.abs(dy) > 0.12) return true;
    }
  }
  if (a) a.way = 0;
  const turn = 6.5 * dt; o.rotation.y += Math.max(-turn, Math.min(turn, dy * Math.min(1, dt * 10)));
  if (a) a.go = gone > 0.03 ? Math.min(1, (a.go || 0) + dt / 0.3) : 0;             // and it gathers way, like anything that weighs what it does
  const dx = it.x - o.position.x, dz = it.z - o.position.z, gap = Math.hypot(dx, dz);
  if (gap > 4) o.position.set(it.x, o.position.y, it.z);                       // it was put somewhere else
  else if (gap > 1e-5) {
    const cap = (Math.abs(dy) > 0.6 ? 1.2 : 1.6 * STRIDE[it.model] * (it.scale || 1)) * (a ? 0.12 + 0.88 * a.go : 1) * dt, k = Math.min(1, dt * 20, cap / gap);
    o.position.x += dx * k; o.position.z += dz * k;
  }
  return true;
}

// In the water (e.swimming, js/swim.js) a monster has one clip for being there, 'swim', slow while it stays where it is and faster
// the faster it goes: 1 is a stroke at SWIM_STROKE metres a second for a body of its size. One without the clip treads water with its walk.
// 'swim_attack': for those whose land blow is made standing or would go under; hurt, they thrash instead of flinching on their feet.
const SWIM_TALL = { mon_crab: 1.15, mon_eel: 1.3, mon_rat: 1.05, mon_sheep: 0.95, mon_slime: 0.95, mon_spider: 0.7, mon_treant: 2.4, mon_turnip: 1.95, mon_w_bagjelly: 1.55, mon_w_eel: 0.95, mon_w_frog: 1.25, mon_w_lobster: 1.3, mon_w_pike: 0.9, mon_w_snapper: 1.05 };      // how high they stand while they swim, for the name over them (js/swim-view.js goes by the waterline)
const SWIM_STROKE = 2.8, SWIM_STILL = 0.45, SWIM_BARE = 0.6;
export const swimRate = (spd, scale = 1) => Math.min(1.6, SWIM_STILL + (1 - SWIM_STILL) * spd / (SWIM_STROKE * scale));
// what it plays afloat instead of what it would play on land
export function swimState(st, has) {
  if (st === 'death' || st === 'cast') return st;
  if (st === 'attack') return has('swim_attack') ? 'swim_attack' : st;
  if (st === 'hit' && !has('swim_attack')) return st;
  return has('swim') ? 'swim' : 'move';
}

export function driveAnim(o, e, x, z, dt) {
  const u = o.userData;
  if (!u.anim) { blobFor(o); if (SWIM_TALL[u.model]) u.swimTall = SWIM_TALL[u.model]; }
  u.blob.visible = u.blob.userData.icy || !shadowsOn() && !e.swimming;      // no shadow on the bed of a river
  const a = u.anim || (u.anim = { x, z, spd: 0, sw: 0, hp: e.hp, atk: 0, hurt: 0, drop: 0 });
  if (dt > 0) a.spd += (Math.hypot(x - a.x, z - a.z) / dt - a.spd) * Math.min(1, dt * 10);
  const heavy = HEAVY.has(u.model);
  if (heavy && dt > 0) {                                                       // its legs go by what is drawn, not by a smoothed guess
    x = o.position.x; z = o.position.z; const v = Math.hypot(x - (a.x ?? x), z - (a.z ?? z)) / dt; a.spd = v > 12 ? 0 : v;
  }
  a.x = x; a.z = z;
  let restart = false;
  if (e.swing > a.sw + 0.01 && !buffing(o, a, e)) {
    const blow = e.swimming && u.clips.swim_attack || u.clips.attack; a.atk = blow ? blow.getClip().duration : 0.5; a.hurt = 0; restart = true;
    if (blow && blow === u.clips.swim_attack) { blow.setLoop(THREE.LoopOnce, 1); blow.clampWhenFinished = true; }
  }
  a.sw = e.swing;
  if (e.hp < a.hp - e.maxHp * 0.02 && a.atk <= 0 && a.hurt <= 0.1) { a.hurt = 0.34; restart = true; }
  a.hp = e.hp;
  a.atk = Math.max(0, a.atk - dt); a.hurt = Math.max(0, a.hurt - dt); a.drop = Math.max(0, a.drop - dt);
  if (heavy && a.st === 'attack' && a.atk > 0 && blowT(u) > 0.62 && (a.spd > 0.5 || a.dy > 0.5)) a.atk = 0;      // the blow has landed and it has somewhere to be: no gliding along in the follow-through
  a.calm = e.autoTarget != null || e.casting || a.atk > 0 || a.hurt > 0 || a.spd > 0.5 ? 0 : (a.calm ?? 9) + dt;      // how long it has had nothing to do
  // bosses also bring 'cast' and 'rage' loops; everything else falls through to the five shared clips
  const has = c => !!u.clips?.[c];
  if (a.st === 'wait' && has('drop') && !e.dead && !calm(e)) a.drop = u.clips.drop.getClip().duration;
  const was = a.st;
  let st = e.dead ? 'death' : a.drop > 0 ? 'drop' : a.atk > 0 ? 'attack' : e.casting && has('cast') ? 'cast' : a.hurt > 0 ? 'hit' : a.spd > 0.5 ? 'move'
    : (e.enraged || e.hardEnraged) && has('rage') ? 'rage' : has('wait') && calm(e) ? 'wait' : a.calm > 2.5 && has('lurk') ? 'lurk' : 'idle';      // lurk: an ambusher playing dead (the morel stalker)
  if (st === 'move' && has('run') && a.spd > 2.4) st = 'run'; else if (st === 'idle' && e.graze && has('graze')) st = 'graze';      // farm animals (fight.js stepStock)
  if (heavy && has('turn') && a.dy > (was === 'turn' ? 0.12 : 0.5) && (st === 'idle' || st === 'rage' || st === 'move')) st = 'turn';      // steps round on the spot
  if (e.swimming) st = swimState(st, has);
  a.st = st;
  if (u.blob.userData.icy) iceTick(o, u.blob, st, dt);
  u.lift = st === 'wait' ? (u.model === 'mon_glacial_skitterer' ? 2.5 : 1.2) : 0;         // it hangs: the portrait looks higher (ui-portraits.js)
  const pace = STRIDE[u.model] || 0;        // a snared one takes slower steps, not sliding ones
  if (st === 'swim') u.clips.swim.setEffectiveTimeScale(a.hurt > 0 ? 1.8 : swimRate(a.spd, o.scale.x || 1));      // hurt, it thrashes
  if (!has('swim') && !pace && !heavy && u.clips?.move && !!e.swimming !== !!a.afloat) u.clips.move.setEffectiveTimeScale(e.swimming ? SWIM_BARE : 1);
  a.afloat = !!e.swimming;
  if (st === 'run') u.clips.run.setEffectiveTimeScale(Math.min(1.5, a.spd / (RUN[u.model] * (o.scale.x || 1))));
  if (st === 'move' && pace) u.clips.move?.setEffectiveTimeScale(e.swimming ? SWIM_BARE : Math.min(1.8, Math.max(heavy ? 0.1 : 0.4, a.spd / (pace * (o.scale.x || 1)))));
  if (st === 'death') heat(o, a, Math.max(0.16, 1 - (u.clips.death?.time || 0) * 0.7));                 // and dead, it sets for good
  burn(o, a, e, st, dt);
  if (HALO[u.model]) shine(o, a);
  if (a.over) overlay(o, a, e);
  u.play(st, restart && st !== 'death' && st !== 'swim' && st !== 'move' && st !== 'run' && st !== 'graze' && st !== 'idle' && st !== 'turn');
  if (heavy && st === 'move' && was !== 'move' && u.clips.move) { const c = u.clips.move; c.time = (was === 'turn' && a.down ? 0.725 : 0.225) * c.getClip().duration; c.fadeIn(0.1); }      // one foot is under it already: start from that one
  return st;
}
