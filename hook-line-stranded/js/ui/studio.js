// A little photo studio for menu pictures: draws a model with the game's renderer into its own canvas, then copies the
// pixels to a 2D canvas. Jobs run only inside ui.update (before the frame is drawn), so the game view never flashes.
import * as THREE from 'three';
import * as fishEngine from '../fish/fish.js';
import { createJunk } from '../fish/junk.js';
import * as gearModels from '../fishing/gearModels.js';
import { GEAR_BY_ID } from '../data/gear.js';
import { disposeTree } from '../core/util.js';

export const TRAY = '#0f2b30';

export function createStudio(ctx) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1.6, 0.01, 100), holder = new THREE.Group();
  const key = new THREE.DirectionalLight(0xfff2df, 2.6); key.position.set(3, 4, 2.5);
  const rim = new THREE.DirectionalLight(0xbfe6ff, 1.6); rim.position.set(-2.5, 2, -3);
  scene.add(holder, key, rim, new THREE.HemisphereLight(0xd8eef2, 0x2a3a34, 0.55));
  scene.background = new THREE.Color(TRAY);
  const flat = new THREE.MeshBasicMaterial({ color: 0x05161a, side: THREE.DoubleSide, toneMapped: false });
  const cache = new Map(), queue = [];
  let env = null;
  function ensureEnv() {
    if (env) return;
    const s = new THREE.Scene(); s.background = new THREE.Color(0x31474b);
    const card = (x, y, z, w, d, i, c = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    card(0, 6, 0, 9, 5, 5); card(7, 2, 3, 3, 6, 4, 0xfff0dc); card(-7, 1, -3, 2, 6, 3, 0xcfeaff); card(0, -6, 0, 12, 12, 0.35, 0xb7a988);
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    env = pm.fromScene(s, 0.03).texture; pm.dispose(); disposeTree(s);
    scene.environment = env;
  }
  // canvas is a 2D canvas already sized in device pixels
  function shoot(object, canvas, { yaw = 0, pitch = 0.08, fit = 1.12, silhouette = false, box = null, bg = null, lower = 0 } = {}) {
    ensureEnv();
    const r = ctx.renderer, buf = r.getDrawingBufferSize(new THREE.Vector2()), pr = r.getPixelRatio();
    const ss = Math.min(2, buf.x / canvas.width, buf.y / canvas.height), w = Math.floor(canvas.width * ss), h = Math.floor(canvas.height * ss);
    if (w < 8 || h < 8) return;
    holder.add(object); object.traverse(o => { o.frustumCulled = false; });
    object.updateMatrixWorld(true);
    const b = box || new THREE.Box3().setFromObject(object), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    cam.aspect = w / h;
    const tan = Math.tan(cam.fov * Math.PI / 360), len = Math.max(s.z, s.x * 0.6);
    const dist = Math.max(len / (2 * tan * cam.aspect), s.y / (2 * tan) / (1 - lower)) * fit + Math.max(s.x, s.z * Math.abs(Math.sin(yaw))) / 2;
    cam.near = dist / 60; cam.far = dist * 8; cam.updateProjectionMatrix();
    cam.position.set(c.x + Math.cos(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.sin(yaw) * Math.cos(pitch) * dist);
    const up = lower * dist * tan; cam.position.y += up; c.y += up; cam.lookAt(c); cam.layers.enableAll();
    scene.background.set(bg || TRAY); scene.overrideMaterial = silhouette ? flat : null;
    const keep = { rt: r.getRenderTarget(), vp: r.getViewport(new THREE.Vector4()), sc: r.getScissor(new THREE.Vector4()), st: r.getScissorTest(), tm: r.toneMapping, ex: r.toneMappingExposure, ac: r.autoClear, sh: r.shadowMap.autoUpdate };
    r.setRenderTarget(null); r.setViewport(0, 0, w / pr, h / pr); r.setScissor(0, 0, w / pr, h / pr); r.setScissorTest(true);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.autoClear = true; r.shadowMap.autoUpdate = false;
    r.render(scene, cam);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(r.domElement, 0, buf.y - h, w, h, 0, 0, canvas.width, canvas.height);
    r.setRenderTarget(keep.rt); r.setViewport(keep.vp); r.setScissor(keep.sc); r.setScissorTest(keep.st);
    r.toneMapping = keep.tm; r.toneMappingExposure = keep.ex; r.autoClear = keep.ac; r.shadowMap.autoUpdate = keep.sh;
    holder.remove(object);
  }
  // hide anything that looks like the angler's hands: the shop sells the rod, not your arms
  const bare = o => { o.traverse(m => { if (/hand|arm|glove|sleeve|finger|thumb|cuff/i.test(m.name) || /skin|sleeve|glove/i.test(m.material?.name || '')) m.visible = false; }); return o; };
  function build(kind, id) {
    if (kind === 'fish') { const f = fishEngine.createFish(id, { hi: true }); f.update?.(0.4, { speed: 0.5 }); return f; }
    if (kind === 'junk') return createJunk(id);
    const g = GEAR_BY_ID[id];
    if (g.kind === 'bait') return gearModels.createLure(id);
    if (g.kind === 'reel' && gearModels.createReel) return gearModels.createReel(id);
    const e = ctx.state.data.equipped, r = g.kind === 'rod' ? gearModels.createRod(id, e.reel) : gearModels.createRod(e.rod, id);
    bare(r.object); return r;
  }
  function boxFor(kind, id, m) {
    if (kind !== 'gear' || GEAR_BY_ID[id].kind === 'bait' || (GEAR_BY_ID[id].kind === 'reel' && gearModels.createReel)) return null;
    // rods are two metres long and a finger wide: photograph the handle end
    return new THREE.Box3(new THREE.Vector3(-0.08, -0.14, GEAR_BY_ID[id].kind === 'rod' ? -0.55 : -0.22), new THREE.Vector3(0.08, 0.1, GEAR_BY_ID[id].kind === 'rod' ? 0.22 : 0.16));
  }
  // the model owners' own portraits, when they have one
  async function portrait(j) {
    const o = { w: j.c.width, h: j.c.height };
    const url = j.kind === 'gear' ? await gearModels.gearIcon?.(ctx, j.id, o) : j.kind === 'fish' ? await fishEngine.fishPortrait?.(ctx, j.id, o) : null;
    if (!url) return null;
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'); c.width = o.w; c.height = o.h;
    const g = c.getContext('2d'), k = Math.min(o.w / im.width, o.h / im.height); g.drawImage(im, (o.w - im.width * k) / 2, (o.h - im.height * k) / 2, im.width * k, im.height * k);
    if (j.silhouette) { if (g.getImageData(1, 1, 1, 1).data[3] > 40) return null; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#05161a'; g.fillRect(0, 0, o.w, o.h); }
    return c;
  }
  const put = (j, img) => { cache.set(j.k, img); for (const c of waiting.get(j.k) || []) { c.getContext('2d').drawImage(img, 0, 0); c.classList.remove('wait'); } waiting.delete(j.k); };
  async function draw(j) {
    const m = build(j.kind, j.id); if (m.ready) { await m.ready; await new Promise(r => { later = r; }); } m.update?.(0);
    const img = document.createElement('canvas'); img.width = j.c.width; img.height = j.c.height;
    shoot(m.object, img, { silhouette: j.silhouette, box: boxFor(j.kind, j.id, m), yaw: j.kind === 'fish' ? 0 : 0.3, pitch: j.kind === 'fish' ? 0.06 : 0.22 });
    m.dispose?.(); put(j, img);
  }
  const waiting = new Map(); let busy = false, later = null; // `later` continues a job inside the next update
  const api = {
    shoot,
    // returns a canvas at once; the picture appears within a few frames
    thumb(kind, id, { w = 220, h = 124, silhouette = false } = {}) {
      const k = `${kind}/${id}/${w}x${h}/${silhouette}`, c = document.createElement('canvas');
      c.width = w; c.height = h; c.className = 'thumb';
      const done = cache.get(k);
      if (done) { c.getContext('2d').drawImage(done, 0, 0); return c; }
      c.classList.add('wait');
      if (waiting.has(k)) waiting.get(k).push(c); else { waiting.set(k, [c]); queue.push({ k, kind, id, silhouette, c }); }
      return c;
    },
    make: id => fishEngine.createFish(id, { hi: true }),
    update() {
      if (later) { const f = later; later = null; f(); return; }
      if (busy || !queue.length) return;
      const j = queue.shift();
      if (!waiting.get(j.k)?.some(c => c.isConnected)) { waiting.delete(j.k); return; }
      if (j.fallback) { busy = true; draw(j).catch(e => { console.warn('studio', j.k, e); waiting.delete(j.k); }).finally(() => { busy = false; }); return; }
      busy = true;
      portrait(j).catch(e => { console.warn('portrait', j.k, e); }).then(img => { busy = false; if (img) put(j, img); else queue.unshift({ ...j, fallback: true }); });
    },
  };
  return api;
}
