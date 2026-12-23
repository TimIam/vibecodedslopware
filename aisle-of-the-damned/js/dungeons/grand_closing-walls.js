// The Grand Closing: how its walls are cut when one looks down on it. The core lets a wall sink smoothly, point by point, as it
// comes to stand before ground; shopfronts cut like that are fins and hills. Here a wall is cut bay by bay between its
// piers: every panel stands whole, or it was taken down flat at one of three heights, and what hangs on it goes with it.
// How high each bay may stand is worked out here, not in the shader, and only when the camera turns.
import * as THREE from 'three';
import { sample } from '../cave.js';
import { caveU, SHADE } from '../cave-light.js';
import { BAY, gcU } from './grand_closing-glsl.js';

const W0 = 256, H0 = 16, LEVELS = [0.15, 0.33, 0.62, 1], clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function steppedWalls(ctx) {
  const { floor, keep, low } = ctx, part = ctx.parts.wall, g0 = part.geometry, A = k => g0.attributes[k].array, P = A('position'), N = A('normal'), C = A('color'), U = A('uv'), D = A('aN'), R = (low ? 7 : 11) + 2, Q = R + 1, cols = P.length / 3 / R;
  // ---- the same wall again, a double line of points where a bay ends, and a back to its top so that no gap shows behind it
  const p = [], n = [], c = [], u = [], d = [], b = [], segs = [], bays = []; let base = 0, last = -1;
  const put = (i, j, t, id) => { const at = p.length / 3, mix = (a, w, q, o) => { const x = a[(i * R + q) * w + o]; return t ? x + (a[(j * R + q) * w + o] - x) * t : x; };
    for (let q = 0; q < Q; q++) { const s = Math.min(q, R - 1), back = q === R; p.push(mix(P, 3, s, 0), mix(P, 3, s, 1) - (back ? 1.4 : 0), mix(P, 3, s, 2)); for (let o = 0; o < 3; o++) { n.push(mix(N, 3, s, o)); c.push(mix(C, 3, s, o)); } u.push(mix(U, 2, s, 0), mix(U, 2, s, 1) + (back ? 9 : 0)); d.push(mix(D, 2, s, 0), mix(D, 2, s, 1)); b.push(id); }
    const B = bays[id] ||= []; B.push([p[at * 3], p[at * 3 + 2], d[at * 2], d[at * 2 + 1]]); return at; };
  for (let i = 0; i < cols; i++) {
    const a = U[i * R * 2], was = i ? U[(i - 1) * R * 2] : 1e9; if (a < was - 0.01) { base = bays.length + (bays.length ? 1 : 0); last = put(i, i, 0, base); continue; }
    const k0 = Math.floor(was / BAY + 1e-5), k1 = Math.floor(a / BAY + 1e-5); if (k1 > k0) { const t = clamp((k1 * BAY - was) / (a - was || 1), 0, 1), e = put(i - 1, i, t, base + k0); segs.push(last, e); last = put(i - 1, i, t, base + k1); if (t > 0.999) continue; }
    const e = put(i, i, 0, base + k1); segs.push(last, e); last = e;
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['uv', u, 2], ['aN', d, 2], ['aBay', b, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w));
  // the squares of ground stay what they were; each gets the strips that lie in it
  const kids = part.children.length ? part.children : [part], box = kids.map(o => o.geometry.boundingBox || new THREE.Box3().setFromObject(o)), idx = kids.map(() => []);
  for (let s = 0; s < segs.length; s += 2) { const a = segs[s], e = segs[s + 1], x = (p[a * 3] + p[e * 3]) / 2, z = (p[a * 3 + 2] + p[e * 3 + 2]) / 2; let best = 0, bd = 1e9; if (kids.length > 1) box.forEach((q, i) => { const dx = Math.max(q.min.x - x, x - q.max.x, 0), dz = Math.max(q.min.z - z, z - q.max.z, 0), l = dx * dx + dz * dz + (dx + dz ? 0 : Math.hypot((q.min.x + q.max.x) / 2 - x, (q.min.z + q.max.z) / 2 - z) * 1e-3 - 1); if (l < bd) { bd = l; best = i; } }); const I = idx[best]; for (let q = 0; q < Q - 1; q++) I.push(a + q, a + q + 1, e + q, e + q, a + q + 1, e + q + 1); }
  kids.forEach((o, i) => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(idx[i]); const B = new THREE.Box3(), v = new THREE.Vector3(); for (const k of idx[i]) B.expandByPoint(v.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2])); if (!idx[i].length) B.copy(box[i]); q.boundingBox = B; q.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); o.geometry = keep(q); });
  // ---- how high: by bay for the walls (uFlat), by place for whatever stands before or behind one (uCutMap)
  const { w, h, ox, oz, rock } = floor, tex = new Uint8Array(W0 * H0), T = keep(new THREE.DataTexture(tex, W0, H0, THREE.RedFormat)), near = new Int16Array(w * h).fill(-1), cells = new Uint8Array(w * h), M = keep(new THREE.DataTexture(cells, w, h, THREE.RedFormat)); T.unpackAlignment = M.unpackAlignment = 1;
  { const far = new Float32Array(w * h).fill(1e9), sx = new Float32Array(w * h), sz = new Float32Array(w * h); bays.forEach((B, id) => { for (const [x, z] of B) { const i = Math.round((x - ox) * 2), j = Math.round((z - oz) * 2), k = j * w + i, X = ox + i / 2, Z = oz + j / 2, l = Math.hypot(X - x, Z - z); if (l < far[k]) { far[k] = l; near[k] = id; sx[k] = x; sz[k] = z; } } });
    const ask = (k, o, i, j) => { if (near[o] < 0) return; const l = Math.hypot(ox + i / 2 - sx[o], oz + j / 2 - sz[o]); if (l < far[k]) { far[k] = l; near[k] = near[o]; sx[k] = sx[o]; sz[k] = sz[o]; } };
    for (let j = 1; j < h; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (rock[k] < -9.5 || rock[k] > 3) continue; ask(k, k - 1, i, j); ask(k, k - w, i, j); ask(k, k - w - 1, i, j); ask(k, k - w + 1, i, j); } for (let j = h - 2; j >= 0; j--) for (let i = w - 2; i > 0; i--) { const k = j * w + i; if (rock[k] < -9.5 || rock[k] > 3) continue; ask(k, k + 1, i, j); ask(k, k + w, i, j); ask(k, k + w + 1, i, j); ask(k, k + w - 1, i, j); } }
  const want = new Float32Array(bays.length), now = new Float32Array(bays.length), F = (x, z) => clamp(sample(floor, rock, x, z), -8, 8), cam = { x: 9, z: 9, p: 0 }; let moving = false;
  gcU.uFlat.value = T; gcU.uCutMap.value = M;
  return dt => {
    const V = caveU.uCam.value, pitch = caveU.uPitch.value, first = cam.x === 9;
    if (Math.abs(V.x - cam.x) + Math.abs(V.y - cam.z) > 0.03 || Math.abs(pitch - cam.p) > 0.02) {
      cam.x = V.x; cam.z = V.y; cam.p = pitch; const L = caveU.uLow.value, WH = caveU.uWallH.value, S = SHADE.cut;
      bays.forEach((B, id) => { let m = 1; const st = Math.max(1, (B.length - 1) / 4); for (let i = 0; i < B.length; i += st) { const [x, z, nx, nz] = B[Math.round(i)], k = pitch * (0.9 + (0.62 - 0.9) * sm(0.7, 1.9, -F(x, z))), qx = x - nx * 0.35, qz = z - nz * 0.35; let lim = 6 * k; for (let q = 0; q < S; q++) { const s = 0.3 + q * 6.4 / S, o = (q % 2 - 0.5) * 1.1; lim = Math.min(lim, Math.max(0, s - 1.3) * k + 8 * sm(0.6, -1.5, F(qx - V.x * s - V.y * o, qz - V.y * s + V.x * o))); } m = Math.min(m, clamp(lim / WH, L, 1)); } want[id] = m > 0.9 ? 3 : m > 0.62 ? 2 : m > 0.33 ? 1 : 0; });
      // (one panel alone does not stand up out of a row that was taken down)
      for (let t = 0; t < 2; t++) bays.forEach((B, id) => { const a = bays[id - 1] ? want[id - 1] : 0, e = bays[id + 1] ? want[id + 1] : 0; if (want[id] > Math.max(a, e) + (t ? 1 : 0)) want[id] = Math.max(a, e, t ? want[id] - 1 : 0); }); moving = true;
    }
    if (!moving) return; moving = false; bays.forEach((B, id) => { const q = LEVELS[want[id]]; now[id] = first || !(dt > 0) ? q : now[id] + clamp(q - now[id], -dt * 3, dt * 3); if (Math.abs(now[id] - q) > 1e-3) moving = true; tex[id] = Math.round(now[id] * 255); });
    for (let k = 0; k < cells.length; k++) cells[k] = near[k] < 0 ? 38 : tex[near[k]]; T.needsUpdate = M.needsUpdate = true;
  };
}
