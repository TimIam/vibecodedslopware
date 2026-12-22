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

// Metres a second the feet of a walk clip cover, for models whose legs you can see: the clip is played as fast as they go.
const STRIDE = { boss_gillmaster_fenn: 4.4, boss_puffball_choir: 4.4 };
// Light with a gradient in it (materials named *_flare, tools/art/mon_deeps.py) burns with what the monster is doing.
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
  // bosses also bring 'cast' and 'rage' loops; everything else falls through to the five shared clips
  const has = c => !!u.clips?.[c];
  const st = e.dead ? 'death' : a.atk > 0 ? 'attack' : e.casting && has('cast') ? 'cast' : a.hurt > 0 ? 'hit' : a.spd > 0.5 ? 'move'
    : (e.enraged || e.hardEnraged) && has('rage') ? 'rage' : 'idle';
  if (STRIDE[u.model]) u.clips.move?.setEffectiveTimeScale(Math.min(1.8, Math.max(0.8, a.spd / STRIDE[u.model])));
  burn(o, a, e, st, dt);
  u.play(st, restart && st !== 'death' && st !== 'move' && st !== 'idle');
  return st;
}
