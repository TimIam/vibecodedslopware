// Picks the clip a monster model should be playing (idle, move, attack, hit, death) from what its fighter is
// doing. Used by main.js for every model that carries those clips (tools/art/monsters.py bakes them in).
// o is the Group from models.spawn, e the fighter, (x, z) where it is this frame.
import * as THREE from 'three';
import { shadowsOn } from './cull.js';

// A soft contact shadow under each monster, for the quality levels that run without shadow maps (it fades
// itself out when the renderer has real shadows on). One texture and material for all of them.
let blobMat = null;
function blobFor(o) {
  if (!blobMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.38)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.8 });
  }
  const box = new THREE.Box3();
  o.children[0].traverse(m => { if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } });
  const sz = box.getSize(new THREE.Vector3()), d = Math.min(9, Math.max(0.7, Math.max(sz.x, sz.z) * 0.95));
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(d, d), blobMat);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.04; blob.renderOrder = 2; blob.name = 'mon_blob';
  blob.onBeforeRender = r => { blobMat.opacity = r.shadowMap?.enabled ? 0 : 0.8; };
  o.add(blob); o.userData.blob = blob;
}

// 'wait': what an ambusher does until somebody comes (a skitterer hangs from the roof like an icicle)
const calm = e => !e.dead && !e.autoTarget && e.hp >= e.maxHp;
// Metres a second the feet of a walk clip cover, for models whose legs you can see: the clip is played as fast as they go.
const STRIDE = {      // the art scripts print them
  boss_gillmaster_fenn: 4.4, boss_puffball_choir: 4.4,
  boss_gristle: 3.83, boss_shelf_sentinel: 4.05,
  boss_kindling_foreman: 4.4, boss_pallet_colossus: 4.4,
};
// Light with a gradient in it (materials named *_flare, tools/art/mon_deeps.py) burns with what the monster is doing.
// The light round it: one soft additive sprite a lamp, riding on a bone, so it grows and dies with what the clip does to that bone.
// [bone, colour, radius in metres, how far it is drawn toward the camera, the way the lamp faces (model space, +z = front; none = all round)]
// pool: the same light on the floor, [radius, strength].
const HALO = {
  boss_gillmaster_fenn: { pool: [1.5, 0.5], lamps: [['flame', 0x8fe62a, 0.62, 0.3]] },
  boss_puffball_choir: { pool: [2.1, 0.34], lamps: [['g0', 0xff7a1e, 0.62, 0.62, [-0.32, 0.33, 0.89]], ['g1', 0xff6a2a, 0.50, 0.5, [0.55, 0.33, 0.77]], ['g2', 0xff8030, 0.46, 0.42, [-0.19, 0.33, 0.92]]] },
};
let haloTex = null, mouthTex = null;                                         // mouthTex: weaker in the middle, so what glows down a throat keeps its own dark and light
const _c = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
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
    haloTex = soft([[0, 1], [0.15, 0.72], [0.35, 0.34], [0.6, 0.11], [0.82, 0.025], [1, 0]]); mouthTex = soft([[0, 0.06], [0.2, 0.12], [0.36, 0.56], [0.5, 0.40], [0.7, 0.14], [0.86, 0.035], [1, 0]]);
  }
  o.updateMatrixWorld(true); const inv = o.getWorldQuaternion(new THREE.Quaternion());
  for (const [name, color, r, near, way] of H.lamps) {
    const bone = o.getObjectByName(name); if (!bone) continue;
    const mat = new THREE.SpriteMaterial({ map: way ? mouthTex : haloTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), sp = new THREE.Sprite(mat), L = { sp, bone, r, way, k: 1 };
    const fwd = way && new THREE.Vector3(...way).normalize().applyQuaternion(inv).applyQuaternion(bone.getWorldQuaternion(_q).clone().invert());
    sp.name = 'mon_halo'; sp.renderOrder = 4; sp.castShadow = false; sp.raycast = () => {};
    sp.onBeforeRender = (rd, sc, cam) => {                                   // toward the eye, so it lies over the lips it lights; gone when the mouth is turned away
      sp.getWorldPosition(_p); cam.getWorldDirection(_d).negate(); let f = 1;
      if (cam.isPerspectiveCamera) { _d.copy(_c.setFromMatrixPosition(cam.matrixWorld)).sub(_p); f = 0.3 + 0.7 * THREE.MathUtils.smoothstep(_d.length(), 2.5, 8); _d.normalize(); }      // not a fog in the eyes of whoever stands right in front of it
      if (fwd) f *= THREE.MathUtils.smoothstep(_c.copy(fwd).applyQuaternion(bone.getWorldQuaternion(_q)).dot(_d), 0.0, 0.65);
      const w = sp.matrixWorld.elements, u = near * L.s; w[12] += _d.x * u; w[13] += _d.y * u; w[14] += _d.z * u;
      mat.opacity = L.k * f;
    };
    o.add(sp); a.halo.push(L);
  }
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex, color: H.lamps[0][1], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  pool.rotation.x = -Math.PI / 2; pool.renderOrder = 3; pool.name = 'mon_halo'; pool.raycast = () => {}; o.add(pool); a.pool = [pool, ...H.pool];
}
function shine(o, a) {                                                        // after the clip has moved the bones: where the lamps are and how bright
  if (!a.halo) lamps(o, a);
  if (!a.halo.length) return;
  let x = 0, z = 0, k = 0; const S = o.getWorldScale(_c).x;
  for (const L of a.halo) {
    const b = L.bone.getWorldScale(_p).x / S; L.s = S; L.k = Math.min(1, Math.max(0, (b - 0.35) * 1.15)) * Math.min(1.3, a.glow) * (L.way ? 0.62 : 0.5);
    o.worldToLocal(L.bone.getWorldPosition(_p)); L.sp.position.copy(_p); L.sp.scale.setScalar(2 * L.r * (0.75 + 0.35 * b));
    x += _p.x * L.k; z += _p.z * L.k; k += L.k;
  }
  const [m, r, q] = a.pool, n = a.halo.length; if (k > 0.001) m.position.set(x / k, 0.02, z / k + (n > 1 ? 0.75 : 0)); m.scale.setScalar(2 * r); m.material.opacity = q * k / n; m.visible = k > 0.01;
}
function burn(o, a, e, st, dt) {
  if (!a.lit) { a.lit = []; o.traverse(m => { if (m.isMesh && /_flare$/.test(m.material?.name)) { m.material = m.material.clone(); a.lit.push([m, m.material.color.r]); } }); a.glow = 1; a.t = 0; }
  if (!a.lit.length) return;
  a.t += dt;
  const to = st === 'death' ? 0.28 : st === 'attack' ? 1.55 : st === 'cast' ? 1.4 + 0.2 * Math.sin(a.t * 21) : st === 'rage' ? 1.3 + 0.12 * Math.sin(a.t * 26) : 0.92 + 0.08 * Math.sin(a.t * 3.5);
  a.glow += (to - a.glow) * Math.min(1, dt * (st === 'death' ? 2 : 9));
  for (const [m, k] of a.lit) m.material.color.setScalar(k * a.glow);
}

export function driveAnim(o, e, x, z, dt) {
  const u = o.userData;
  if (!u.anim) blobFor(o);
  u.blob.visible = !shadowsOn();
  const a = u.anim || (u.anim = { x, z, spd: 0, sw: 0, hp: e.hp, atk: 0, hurt: 0 });
  if (dt > 0) a.spd += (Math.hypot(x - a.x, z - a.z) / dt - a.spd) * Math.min(1, dt * 10);
  a.x = x; a.z = z;
  let restart = false;
  if (e.swing > a.sw + 0.01) { a.atk = u.clips.attack ? u.clips.attack.getClip().duration : 0.5; a.hurt = 0; restart = true; }
  a.sw = e.swing;
  if (e.hp < a.hp - e.maxHp * 0.02 && a.atk <= 0 && a.hurt <= 0.1) { a.hurt = 0.34; restart = true; }
  a.hp = e.hp;
  a.atk = Math.max(0, a.atk - dt); a.hurt = Math.max(0, a.hurt - dt);
  a.calm = e.autoTarget != null || e.casting || a.atk > 0 || a.hurt > 0 || a.spd > 0.5 ? 0 : (a.calm ?? 9) + dt;      // how long it has had nothing to do
  // bosses also bring 'cast' and 'rage' loops; everything else falls through to the five shared clips
  const has = c => !!u.clips?.[c];
  const st = e.dead ? 'death' : a.atk > 0 ? 'attack' : e.casting && has('cast') ? 'cast' : a.hurt > 0 ? 'hit' : a.spd > 0.5 ? 'move'
    : (e.enraged || e.hardEnraged) && has('rage') ? 'rage' : has('wait') && calm(e) ? 'wait' : a.calm > 2.5 && has('lurk') ? 'lurk' : 'idle';      // lurk: an ambusher playing dead (the morel stalker)
  u.lift = st === 'wait' ? 0.95 : 0;         // it hangs: the portrait looks higher (ui-portraits.js)
  if (st === 'move' && STRIDE[u.model]) u.clips.move?.setEffectiveTimeScale(Math.min(1.8, Math.max(0.5, a.spd / (STRIDE[u.model] * (o.scale.x || 1)))));
  burn(o, a, e, st, dt);
  if (HALO[u.model]) shine(o, a);
  u.play(st, restart && st !== 'death' && st !== 'move' && st !== 'idle');
  return st;
}
