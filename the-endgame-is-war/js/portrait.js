// Little pictures of the troops for the cards, drawn once each from the real models.
import * as THREE from 'three';
import { land, Crowd, single, solidMat } from './gfx/pack.js';
import { fac } from './data.js';
const W = 148, H = 196, memo = new Map(); let sc, cam, rt, cv, ctx;
const ENG = { ram: ['ram'], catapult: ['catapult', 'catapult_arm'], trebuchet: ['trebuchet', 'trebuchet_arm'], bombard: ['bombard', 'bombard_barrel'], cannon: ['cannon', 'cannon_barrel'] };
export const modelOf = (f, t) => fac(f).look[t] || 'crew';
export function portrait(r, f, t) {
  const key = f + t; if (memo.has(key)) return memo.get(key);
  if (!sc) { sc = new THREE.Scene(); sc.background = new THREE.Color('#5d6a66'); const h = new THREE.HemisphereLight('#dfeaff', '#7a6a48', 1.5), s = new THREE.DirectionalLight('#fff0d0', 3.4); s.position.set(3, 4, 3); const b = new THREE.DirectionalLight('#9fb8ff', 1.1); b.position.set(-4, 2, -3); sc.add(h, s, b); cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 200); rt = new THREE.WebGLRenderTarget(W * 2, H * 2, { samples: 4 }); cv = document.createElement('canvas'); cv.width = W; cv.height = H; ctx = cv.getContext('2d'); }
  const F = fac(f), c1 = new THREE.Color(F.c1), c2 = new THREE.Color(F.c2), g = new THREE.Group(); sc.add(g); sc.background.set(F.c1).lerp(new THREE.Color('#77807a'), 0.62); let crowd = null;
  if (ENG[t]) { for (const id of ENG[t]) g.add(single(id, c1)); const b = new THREE.Box3().copy(land[t].box), s = b.getSize(new THREE.Vector3()), R = Math.max(s.x, s.y * 1.2, s.z); cam.position.set(R * 2.1, R * 1.35, R * 2.3); cam.lookAt(0, s.y * 0.42, 0); }
  else { crowd = new Crowd(modelOf(f, t), c1, c2, 2, g, { shadows: false }); const b = new THREE.Box3().copy(crowd.L[0].g.boundingBox || (crowd.model.lods[0].computeBoundingBox(), crowd.model.lods[0].boundingBox)); crowd.begin(); crowd.put(0, 0, 0, 0, 0, 'ready', 0.2, 0.4); crowd.end(); const big = /cav|knight|horse|captain|general|f_mino|f_bomb|f_cow/.test(modelOf(f, t)), y = big ? 7.7 : 4.7, d = big ? 20.5 : 11.5; cam.position.set(d * 0.86, y + d * 0.12, d * 0.5); cam.lookAt(0.2, y, 0); }
  cam.updateMatrixWorld(); const tm = r.toneMapping, o = r.getRenderTarget(), au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(rt); r.clear(); r.render(sc, cam); const px = new Uint8Array(W * H * 16); r.readRenderTargetPixels(rt, 0, 0, W * 2, H * 2, px); r.setRenderTarget(o); r.toneMapping = tm; r.shadowMap.autoUpdate = au;
  const im = ctx.createImageData(W, H), lin = v => { v /= 255; v = v * 1.05 / (1 + v * 0.18); return Math.min(255, 255 * Math.pow(v, 1 / 2.2)); }; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) { const q = ((H * 2 - 1 - y * 2) * W * 2 + x * 2) * 4 + c, e = -W * 2 * 4; const v = (px[q] + px[q + 4] + px[q + e] + px[q + e + 4]) / 4; im.data[(y * W + x) * 4 + c] = c < 3 ? lin(v) : 255; }
  ctx.putImageData(im, 0, 0); const url = cv.toDataURL('image/webp', 0.85); crowd?.dispose(); g.removeFromParent(); memo.set(key, url); return url;
}
