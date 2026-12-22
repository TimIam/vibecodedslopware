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
  u.play(st, restart && st !== 'death' && st !== 'move' && st !== 'idle');
  return st;
}
