// Loader for assets/gear/*.bin (packed by tools/sculta/gear/pack.mjs and tools/blender/gear/hands.py):
// gzip of: u32 header length, JSON header, then per part either u16x4 position, i8x4 normal, u8x4 colour, u16/u32 index, or
// (header enc 2, after tools/sculta/gear/squeeze.mjs) byte planes of differences: see unsqueeze.
import * as THREE from 'three';
const base = new URL('../../assets/gear/', import.meta.url);
const store = new Map();
export async function loadBin(name) {
  try {
    const r = await fetch(new URL(name + '.bin', base)); if (!r.ok) throw new Error(r.status + ' ' + name);
    let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
    if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    store.set(name, parse(b));
  } catch (e) { console.warn('gear asset missing:', name, e.message); }
}
export const getBin = name => store.get(name);
function plain(buf, o, n, ni) {
  const q = new Uint16Array(buf, o, n * 4), nq = new Int8Array(buf, o + n * 8, n * 4), col = new Uint8Array(buf, o + n * 12, n * 4);
  return { q, nq, col, ix: n > 65535 ? new Uint32Array(buf, o + n * 16, ni) : new Uint16Array(buf, o + n * 16, ni) };
}
function unsqueeze(buf, o, n, ni) {
  const b = new Uint8Array(buf, o), q = new Uint16Array(n * 4), nq = new Int8Array(n * 4), col = new Uint8Array(n * 4), ix = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let c = 0;
  for (let k = 0; k < 3; k++, c += n * 2) for (let i = 0, l = 0; i < n; i++) { const z = b[c + i] | b[c + n + i] << 8; q[i * 4 + k] = l = l + ((z >> 1) ^ -(z & 1)) & 65535; }
  for (const [a, w] of [[nq, 3], [col, 4]]) for (let k = 0; k < w; k++, c += n) for (let i = 0, l = 0; i < n; i++) { const z = b[c + i]; a[i * 4 + k] = l = l + ((z >> 1) ^ -(z & 1)) & 255; }
  for (let i = 0, top = 0; i < ni; i++) { const d = b[c + i] | b[c + ni + i] << 8 | b[c + ni * 2 + i] << 16; ix[i] = top - d; if (!d) top++; }
  return { q, nq, col, ix };
}
function parse(buf) {
  const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  for (const p of head.parts) {
    const n = p.nv, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), { q, nq, col, ix } = (head.enc === 2 ? unsqueeze : plain)(buf, 4 + hl + p.off, n, p.ni);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.lo[k] + q[i * 4 + k] * p.sc;
    for (let i = 0; i < n; i++) { const x = nq[i * 4], y = nq[i * 4 + 1], z = nq[i * 4 + 2], l = 1 / (Math.hypot(x, y, z) || 1); nor[i * 3] = x * l; nor[i * 3 + 1] = y * l; nor[i * 3 + 2] = z * l; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    // box-projected uv in metres
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = Math.abs(nor[i * 3]), b = Math.abs(nor[i * 3 + 1]), c = Math.abs(nor[i * 3 + 2]); if (a >= b && a >= c) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (b >= c) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeBoundingSphere(); g.userData.shared = true; p.geometry = g;
  }
  return head;
}
