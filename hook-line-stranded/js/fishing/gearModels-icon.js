// Shop pictures: a small studio, rendered off screen with the game's own renderer.
import * as THREE from 'three';
let studio = null;
function getStudio(r) {
  if (studio) return studio;
  const e = new THREE.Scene(), box = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  e.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x3a4650, side: THREE.BackSide })));
  box(9, 5, -6, 8, 4, 0xfff2de, 7); box(3, 10, 9, 2, 3, 0xcfe4ff, 5); box(10, 1.2, 0, 1, 10, 0xffffff, 2.5); box(7, 7, -8, 0, -7, 0xbfe0ff, 3); box(14, 14, 0, -9, 0, 0x5a4a38, 0.8);
  const p = new THREE.PMREMGenerator(r), s = new THREE.Scene(); s.environment = p.fromScene(e, 0.015).texture; p.dispose(); e.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  const k = new THREE.DirectionalLight(0xfff0dc, 2.6); k.position.set(-3, 5, 4); const b = new THREE.DirectionalLight(0xbfe0ff, 1.6); b.position.set(4, 2, -5); s.add(k, b);
  return studio = { s, cam: new THREE.PerspectiveCamera(24, 1, 0.01, 30) };
}
const aces = x => { const v = x * 0.8; return Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)); }, enc = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;

export function renderIcon(ctx, g, w, h, { createRod, createLure, buildReel }) {
  const r = ctx.renderer, { s, cam } = getStudio(r), hold = new THREE.Group(); let kill = () => {}, box = new THREE.Box3(), pad = 1.12;
  if (g.kind === 'rod') { const o = createRod(g.id, ['driftwood', 'bamboo', 'fiberglass', 'mangrove_stick', 'graphite', 'ice_rod'].includes(g.id) ? 'spinning' : 'baitcaster', { hands: false }); o.object.children.filter(c => c.isGroup).forEach(c => c.visible = false); o.object.traverse(m => { if (m.material?.name === 'mono') m.visible = false; }); hold.add(o.object); hold.rotation.set(0.42, 0.62, 0.30); kill = () => o.dispose(); }
  else if (g.kind === 'reel') { const o = buildReel(g.id); hold.add(o.group); hold.rotation.set(0.32, -0.72, 0); kill = () => o.dispose(); }
  else { const o = createLure(g.id); o.update(0.016, 0.3); hold.add(o.object); if (o.float) { o.object.children[2].visible = false; o.lure.position.set(-0.022, 0, 0); o.lure.rotation.set(0.12, 1.0, 0); o.float.position.set(0.030, -0.045, -0.03); o.float.rotation.set(0.1, 0, -0.3); o.lure.scale.setScalar(1.3); } else hold.rotation.set(0.12, 1.0, 0.35); kill = () => o.dispose(); }
  hold.traverse(o => o.layers.enable(0)); s.add(hold); hold.updateMatrixWorld(true);
  cam.aspect = w / h;
  if (g.kind === 'rod') { cam.fov = 27; const c = new THREE.Vector3(0, 0, -0.13).applyMatrix4(hold.matrixWorld); cam.position.set(c.x - 0.02, c.y + 0.02, c.z + 0.62); cam.lookAt(c.x, c.y, c.z); }
  else { cam.fov = 24; hold.traverse(o => { if (o.isMesh && o.visible && !(o.parent && !o.parent.visible)) { let v = new THREE.Vector3(), P = o.geometry.attributes.position, st = Math.max(1, P.count >> 9); for (let i = 0; i < P.count; i += st) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); } }); const c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), d = pad * Math.max(z.y, z.x / cam.aspect) / 2 / Math.tan(cam.fov * Math.PI / 360) + z.z / 2; cam.position.set(c.x, c.y, c.z + d); cam.lookAt(c); }
  cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType }), keep = { t: r.getRenderTarget(), a: r.getClearAlpha(), c: r.getClearColor(new THREE.Color()), ac: r.autoClear, sh: r.shadowMap.autoUpdate };
  const data = new Uint16Array(w * h * 4);
  try { r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(s, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, data); }
  finally { r.setRenderTarget(keep.t); r.setClearColor(keep.c, keep.a); r.autoClear = keep.ac; r.shadowMap.autoUpdate = keep.sh; rt.dispose(); s.remove(hold); kill(); }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c2 = cv.getContext('2d'), im = c2.createImageData(w, h), f = THREE.DataUtils.fromHalfFloat;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, a = Math.min(1, f(data[i + 3])); if (a <= 0.003) continue; for (let k = 0; k < 3; k++) im.data[o + k] = enc(aces(f(data[i + k]) / a)) * 255; im.data[o + 3] = a * 255; }
  c2.putImageData(im, 0, 0); return cv.toDataURL('image/png');
}
