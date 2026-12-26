// Aisle of the Damned: live portraits for the unit frames. The picture in your frame, your target's and each
// party member's is the actual model in the world, animated, wearing whatever it wears: every so often one of
// them is rendered alone (borrowed out of the main scene for a moment, lit by a small portrait rig) into a 144px
// target, read back without stalling the GPU, and painted into a canvas inside the frame. One portrait per
// frame at most; the crest that was there before stays underneath as the fallback until the first image lands.
import * as THREE from 'three';

import { ready } from './warm.js';

const SIZE = 144, FOV = 24;
const HUMAN = /^(hero|staff|customer)_/;

export function createPortraits({ renderer, objOf, soft = false }) {
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true });
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 80);
  const hemi = new THREE.HemisphereLight(0xfff2dc, 0x4a3c58, 1.25);
  const key = new THREE.DirectionalLight(0xfff6e8, 2.3), rim = new THREE.DirectionalLight(0x9cc4ff, 1.5);
  scene.add(hemi, key, key.target, rim, rim.target);
  const buf = new Uint8Array(SIZE * SIZE * 4), img = typeof ImageData !== 'undefined' ? new ImageData(SIZE, SIZE) : null;
  // linear -> display: a gentle shoulder so bright paint does not clip, then the sRGB curve
  const LUT = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) { let v = i / 255; v = v * 1.18 / (1 + v * 0.18); v = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; LUT[i] = Math.round(v * 255); }
  const slots = new Map();           // host element -> slot
  const box = new THREE.Box3(), size = new THREE.Vector3(), ctr = new THREE.Vector3(), dir = new THREE.Vector3(), clear = new THREE.Color();
  const stats = { renders: 0, reads: 0, failed: 0, ms: 0, cpu: 0, slots: 0 };   // ms: render to picture (async); cpu: time the frame actually spent on it
  let busy = false, clock = 0, dead = false;

  function frameOf(o, mode) {
    // measure the model once it has loaded (and again if it changes size): height above its feet, and how wide it is
    const holder = o.children[0], n = holder ? holder.children.length : 0, sc = o.scale.x;
    let m = o.userData._pm;
    if (!m || m.n !== n || m.sc !== sc) {
      if (!n) return null;
      box.makeEmpty();
      o.updateWorldMatrix(true, true);
      o.traverse(c => { if (c.isMesh && c.visible && c.geometry && !c.userData.noPortrait && !(c.material?.transparent && c.material.opacity < 0.6 && !o.userData.ghost)) { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); const b = c.geometry.boundingBox; if (b && isFinite(b.min.x)) { const w = b.clone().applyMatrix4(c.matrixWorld); if (w.max.y - w.min.y > 0.02 || w.max.x - w.min.x < 1.5) box.union(w); } } });
      if (box.isEmpty()) return null;
      box.getSize(size);
      m = o.userData._pm = { n, sc, h: Math.max(0.3, box.max.y - o.position.y), w: Math.max(0.3, Math.min(size.x, size.z)), wide: Math.max(size.x, size.z) };
    }
    const at = (y, half) => ({ x: o.position.x, y: o.position.y + y + (o.userData.lift || 0) * sc, z: o.position.z, half });
    if (mode === 'body') return at(m.h * 0.52, Math.max(m.h * 0.56, m.wide * 0.5));
    if (HUMAN.test(o.userData.model || '')) {
      // characters are posed bone by bone every frame: follow the head itself, so a swing or a stagger stays in frame
      if (m.head === undefined) m.head = o.getObjectByName('head') || null;
      if (m.head) { m.head.getWorldPosition(ctr); const hh = Math.max(0.4, ctr.y - o.position.y); return { x: ctr.x, y: ctr.y + hh * 0.105, z: ctr.z, half: hh * 0.235 }; }
      return at(m.h * 0.855, m.h * 0.17);
    }
    if (/^mon_w_/.test(o.userData.model || '')) {            // long and low, half under the water: the face, not the middle of the back
      if (m.head === undefined) m.head = o.getObjectByName('head') || o.getObjectByName('mouth') || null;
      if (m.head) { m.head.getWorldPosition(ctr); const f = 0.22 * sc; return { x: ctr.x + Math.sin(o.rotation.y) * f, y: ctr.y + 0.06 * sc, z: ctr.z + Math.cos(o.rotation.y) * f, half: 0.52 * sc }; }
    }
    const squat = m.wide > m.h * 1.3;
    return at(m.h * (squat ? 0.55 : 0.66), Math.max(m.h * (squat ? 0.5 : 0.36), Math.min(m.wide, m.h * 1.6) * (squat ? 0.42 : 0.3)));   // monsters: the top of the beast
  }

  function shoot(slot) {
    const o = objOf(slot.ent);
    if (!o || !o.parent) return false;
    const f = frameOf(o, slot.mode);
    if (!f || !ready(o, scene, cam, rt)) return false;      // its shaders in this light are still being made (warm.js)
    const t0 = performance.now();
    const yaw = o.rotation.y + slot.side * 0.5, dist = f.half / Math.tan(FOV * Math.PI / 360) * 1.08;
    ctr.set(f.x, f.y, f.z);
    dir.set(Math.sin(yaw), 0.16, Math.cos(yaw)).normalize();
    cam.position.copy(ctr).addScaledVector(dir, dist); cam.lookAt(ctr); cam.updateMatrixWorld();
    key.position.copy(ctr).add(dir.set(Math.sin(yaw + slot.side * 0.9), 0.9, Math.cos(yaw + slot.side * 0.9)).multiplyScalar(6)); key.target.position.copy(ctr);
    rim.position.copy(ctr).add(dir.set(Math.sin(yaw + Math.PI - slot.side * 0.5), 0.5, Math.cos(yaw + Math.PI - slot.side * 0.5)).multiplyScalar(6)); rim.target.position.copy(ctr);
    const parent = o.parent, prevRT = renderer.getRenderTarget(), prevAuto = renderer.autoClear, prevAlpha = renderer.getClearAlpha(), prevShadow = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(clear);
    let ok = true;
    try {
      scene.add(o);                                   // borrowed: back in its own scene before anyone looks
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.clear();
      renderer.render(scene, cam);
    } catch (e) { ok = false; stats.failed++; if (stats.failed > 5) dead = true; console.warn('portraits:', e); }
    parent.add(o);
    renderer.setRenderTarget(prevRT); renderer.setClearColor(clear, prevAlpha); renderer.autoClear = prevAuto; renderer.shadowMap.autoUpdate = prevShadow;
    if (!ok) return false;
    stats.renders++; stats.cpu = +(performance.now() - t0).toFixed(2);
    const paint = () => {
      busy = false; stats.reads++;
      if (!slot.canvas.isConnected || !img) return;
      const d = img.data;
      for (let y = 0; y < SIZE; y++) {
        let s = (SIZE - 1 - y) * SIZE * 4, t = y * SIZE * 4;
        for (let x = 0; x < SIZE; x++, s += 4, t += 4) {
          const a = buf[s + 3];
          if (!a) { d[t + 3] = 0; continue; }
          const k = a < 255 ? 255 / a : 1;
          d[t] = LUT[Math.min(255, buf[s] * k) | 0]; d[t + 1] = LUT[Math.min(255, buf[s + 1] * k) | 0]; d[t + 2] = LUT[Math.min(255, buf[s + 2] * k) | 0]; d[t + 3] = a;
        }
      }
      slot.ctx.putImageData(img, 0, 0);
      if (!slot.shown) { slot.shown = true; slot.canvas.classList.add('on'); slot.host.classList.add('live'); }
      stats.ms = +(performance.now() - t0).toFixed(2);
    };
    busy = true;
    try {
      if (renderer.readRenderTargetPixelsAsync) renderer.readRenderTargetPixelsAsync(rt, 0, 0, SIZE, SIZE, buf).then(paint, () => { busy = false; stats.failed++; });
      else { renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, buf); paint(); }
    } catch { busy = false; stats.failed++; }
    return true;
  }

  return {
    // Put (or keep) a live portrait in `host` showing fight entity `ent` (null: none). side: 1 looks right, -1 left.
    attach(host, ent, { every = 0.25, side = 1, mode = 'head' } = {}) {
      if (!host || dead) return;
      let s = slots.get(host);
      if (!ent) { if (s) { s.ent = null; s.canvas.classList.remove('on'); host.classList.remove('live'); s.shown = false; } return; }
      if (!s) {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE; canvas.className = 'liveport';
        host.appendChild(canvas);
        s = { host, canvas, ctx: canvas.getContext('2d'), ent: null, next: 0, shown: false, every, side, mode };
        slots.set(host, s);
      }
      if (s.ent !== ent.id) { s.ent = ent.id; s.next = 0; if (s.shown) { s.shown = false; s.canvas.classList.remove('on'); host.classList.remove('live'); } }
      s.every = every * (soft ? 4 : 1); s.side = side; s.mode = mode;
    },
    frame(dt) {
      clock += dt;
      if (busy || dead) return;
      let pick = null;
      for (const [host, s] of slots) {
        if (!s.canvas.isConnected) { slots.delete(host); continue; }
        if (s.ent == null || s.next > clock) continue;
        if (!pick || s.next < pick.next) pick = s;
      }
      stats.slots = slots.size;
      if (!pick) return;
      pick.next = clock + (shoot(pick) ? pick.every : 0.5);
    },
    stats: () => ({ ...stats, busy, dead }),
    dispose() { rt.dispose(); slots.clear(); },
  };
}
