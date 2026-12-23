// The painted tiles, shared by every surface in the game: two texture arrays, one layer a surface.
//   uSrfC  colour multiplier / GAIN (sRGB coded; a tile averages 1, so a model keeps its own colours) + wear mask
//   uSrfN  slope x, slope y, roughness, hollows
// They are painted by surface-paint.js in up to four workers the first time anything asks for them; until then every layer is flat,
// so a model shows its plain colours and nothing waits. Change of size = paint again, then swap.
import * as THREE from 'three';
import { LAYERS } from './surface-list.js';

export const GAIN = 4;
const browser = typeof document !== 'undefined' && typeof Worker !== 'undefined';
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4; } catch { return true; } })();
export const uC = { value: null }, uN = { value: null };
export const uQ = { value: 2 };              // 1 = colour only, 2 = bumps, roughness, hollows, grain. A uniform: nothing recompiles
let px = 0, want = coarse ? 256 : 512, asked = false, run = 0, aniso = coarse ? 2 : 8, done; const info = { px: 0, ms: 0, painted: 0, error: null };
let ready = new Promise(r => { done = r; });

function texture(data, size, srgb) {
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.unpackAlignment = 4; t.needsUpdate = true; return t;
}
{ // flat until painted: multiplier 1 is 0.25 linear, 137 in sRGB; slope 0, roughness 0.8, no hollows
  const flat = v => { const d = new Uint8Array(4 * 4 * 4 * LAYERS.length); new Uint32Array(d.buffer).fill(v); return d; };
  uC.value = texture(flat(0x00898989), 4, true); uN.value = texture(flat(0xffcc8080), 4, false);
}
async function paint() {
  const me = ++run, size = want, t0 = performance.now(), bytes = size * size * 4;
  const colour = new Uint8Array(bytes * LAYERS.length), bumps = new Uint8Array(bytes * LAYERS.length);
  const put = (i, c, n) => { colour.set(c, i * bytes); bumps.set(n, i * bytes); };
  const lanes = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) }, () => []); LAYERS.forEach((_, i) => lanes[i % lanes.length].push(i));
  const lane = list => new Promise((ok, bad) => {
    const w = new Worker(new URL('./surface-worker.js', import.meta.url), { type: 'module' }); let left = list.length;
    w.onmessage = e => { put(e.data.i, e.data.c, e.data.n); if (!--left) { w.terminate(); ok(); } };
    w.onerror = e => { w.terminate(); bad(Error(e.message || 'worker')); };
    w.postMessage({ size, list });
  });
  try { await Promise.all(lanes.map(lane)); }
  catch (e) {                                // no module workers here: paint on this thread, one tile at a time
    info.error = String(e?.message || e);
    const { paintLayer } = await import('./surface-paint.js');
    for (let i = 0; i < LAYERS.length; i++) { if (me !== run) return; const r = paintLayer(LAYERS[i], size); put(i, r.c, r.n); await new Promise(r => setTimeout(r)); }
  }
  if (me !== run) return;                    // the size changed meanwhile: a newer run is painting
  const old = [uC.value, uN.value];
  uC.value = texture(colour, size, true); uN.value = texture(bumps, size, false); old.forEach(t => t.dispose());
  px = size; info.px = size; info.ms = Math.round(performance.now() - t0); info.painted++; done(true);
}
// Ask for the tiles; resolves when they are painted. Cheap to call as often as you like.
export function surfacesReady() {
  if (!browser) return Promise.resolve(false);
  if (!asked) { asked = true; setTimeout(paint, 0); }      // a tick later, so a setSurfaceQuality in the same breath counts
  return ready;
}
// low = 256 px tiles, colour only; medium = 256 px with bumps; high and ultra = 512 px
export function setStoreQuality(q) {
  uQ.value = q === 'low' ? 1 : 2; const size = q === 'low' || q === 'medium' || coarse ? 256 : 512; aniso = q === 'low' ? 2 : q === 'medium' ? 4 : 8;
  if (size === want || (px && px >= size && px === want)) {   // finer tiles than asked for are kept: a drop in quality mid-match must not repaint
    for (const t of [uC.value, uN.value]) if (px && t.anisotropy < aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
    return;
  }
  want = size; if (asked) { if (px) ready = new Promise(r => { done = r; }); paint(); }
}
export const storeInfo = () => ({ ...info, quality: uQ.value, layers: LAYERS.length });

// GLSL every user of the tiles shares. Guarded: the snow and the surface code can both be in one shader.
export const tilesGLSL = /* glsl */`
  #ifndef SRF_TILES
  #define SRF_TILES
  uniform sampler2DArray uSrfC, uSrfN; uniform float uSrfQ;
  #endif
`;
export const tileUniforms = { uSrfC: uC, uSrfN: uN, uSrfQ: uQ };
