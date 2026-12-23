// The five vendors. Geometry is sculpted by tools/blender/vendors (SDF faces and hands, simulated cloth, ribbon hair)
// and stored as assets/vendors/<island>.bin with a baked face map (colour + pores and lines); this file unpacks it, gives it materials, eyes and a skeleton, and brings
// it to life: breathing, weight shift, blinking, glancing about, and turning to look at the player.
//   createVendor(ctx, islandId) -> { object, update(dt, t), ready: Promise, dispose() }
//   vendorPortrait(ctx, islandId, { w, h }) -> Promise<dataURL>
import * as THREE from 'three';
import { vendorMaterial, eyeMaterial, lidMaterial, steamMaterial, faceMaps, uTime } from './vendorMaterials.js';

const cache = new Map(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const NEED = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR'];
async function load(id) {
  const res = await fetch(new URL(`../../assets/vendors/${id}.bin`, import.meta.url));
  if (!res.ok) throw new Error(`vendor ${id}: ${res.status}`);
  let buf = await res.arrayBuffer(); const b0 = new Uint8Array(buf);
  if (b0[0] === 0x1f && b0[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); // some hosts unzip on the way
  if (buf.byteLength < 8) throw new Error(`vendor ${id}: empty asset`);
  const hl = new DataView(buf).getUint32(0, true); if (hl < 2 || hl > buf.byteLength - 4) throw new Error(`vendor ${id}: incomplete asset`);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), B = new Uint8Array(buf, 4 + hl); let o = 0;
  if (head.v !== 2 || !Array.isArray(head.bones) || head.bones.length !== NEED.length || NEED.some((n, i) => head.bones[i][0] !== n || head.bones[i][1] >= i || !head.joints?.[i]?.every(Number.isFinite)) || !head.parts?.length || !head.eye || !head.eyes || !head.lid) throw new Error(`vendor ${id}: bad skeleton or header`);
  const LIN = new Float32Array(128); for (let i = 0; i < 128; i++) { const c = i / 127; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const d16 = (n, k) => { const r = []; for (let c = 0; c < k; c++) { const a = new Int32Array(n); let v = 0; for (let i = 0; i < n; i++) { const j = o + c * n + i, z = B[j] | (B[j + n * k] << 8) | (B[j + 2 * n * k] << 16); v += z & 1 ? -((z + 1) >> 1) : z >> 1; a[i] = v; } r.push(a); } o += 3 * n * k; return r; };
  const d8 = (n, k) => { const r = []; for (let c = 0; c < k; c++) { const a = new Uint8Array(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + B[o++]) & 255; a[i] = v; } r.push(a); } return r; };
  const raw = (n, k) => { const r = []; for (let c = 0; c < k; c++) { r.push(B.subarray(o, o + n)); o += n; } return r; };
  const unoct = (a, b, m, out, i) => { let x = a / m * 2 - 1, y = b / m * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const tx = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = tx; } const l = 1 / Math.hypot(x, y, z); out[i] = x * l; out[i + 1] = y * l; out[i + 2] = z * l; };
  const setup = (g, pos, nor, col, ax, si, sw, uv, ix) => {
    const N = new Int16Array(nor.length); for (let i = 0; i < N.length; i++) N[i] = nor[i] * 32767;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.setAttribute('aX', new THREE.BufferAttribute(ax, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.4); g.userData.shared = true; return g;
  };
  const skin = (S, V, i, si, sw, j) => { const t = V[0][i] + V[1][i] + V[2][i] || 1; for (let c = 0; c < 3; c++) { si[j * 4 + c] = S[c][i] < NEED.length ? S[c][i] : 0; sw[j * 4 + c] = V[c][i] / t; } };
  const solid = h => {
    const n = h.nv, P = d16(n, 3), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = h.lo[c] + P[c][i] * h.st;
    const O = d16(n, 2), om = h.mat === 'skin' ? 1023 : 255; for (let i = 0; i < n; i++) unoct(O[0][i], O[1][i], om, nor, i * 3);
    const C = d8(n, 3), col = new Uint16Array(n * 3), A = d8(n, 1)[0], E = d8(n, 1)[0], ax = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) col[i * 3 + c] = LIN[C[c][i]] * 65535; ax[i * 2] = A[i] * 255 / 63; ax[i * 2 + 1] = E[i]; }
    const S = raw(n, 3), V = raw(n, 3), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) skin(S, V, i, si, sw, i);
    let uv = null; if (h.uv) { const U = d16(n, 2); uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = h.uvlo[0] + U[0][i] * 5e-4; uv[i * 2 + 1] = h.uvlo[1] + U[1][i] * 5e-4; } }
    const m = h.ni, ix = new Uint32Array(m); let hw = 0; for (let i = 0; i < m; i++) { const v = hw - (B[o + i] | (B[o + m + i] << 8) | (B[o + 2 * m + i] << 16)); ix[i] = v; if (v === hw) hw++; } o += 3 * m;
    return { mat: h.mat, geo: setup(new THREE.BufferGeometry(), pos, nor, col, ax, si, sw, uv, ix) };
  };
  // hair and fur are stored as strand centre lines and widened into ribbons here
  const strands = (mat, list) => {
    let nv = 0, ni = 0; for (const h of list) { nv += h.rib[0] * h.rib[1] * 2; ni += h.rib[0] * (h.rib[1] - 1) * 6; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Uint16Array(nv * 3), ax = new Uint8Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), ix = new Uint32Array(ni); let b = 0, q = 0;
    for (const h of list) {
      const [n, k] = h.rib, m = n * k, p = new Float32Array(m * 3), N = new Float32Array(m * 3);
      for (let c = 0; c < 3; c++) { let root = 0; for (let s = 0; s < n; s++) { let v = root; for (let i = 0; i < k; i++) { const j = o + c * m + s * k + i, z = B[j] | (B[j + 3 * m] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; if (!i) root = v; p[(s * k + i) * 3 + c] = h.lo[c] + v * h.st; } } } o += 6 * m;
      const O = d8(m, 2); for (let i = 0; i < m; i++) unoct(O[0][i], O[1][i], 127, N, i * 3); const A = d8(m, 1)[0], C = raw(n, 3), W = raw(n, 1)[0], K = raw(n, 1)[0], S = raw(n, 3), V = raw(n, 3);
      for (let s = 0; s < n; s++) for (let i = 0; i < k; i++) {
        const e = (s * k + i) * 3, a = (s * k + Math.max(0, i - 1)) * 3, d = (s * k + Math.min(k - 1, i + 1)) * 3, dx = p[d] - p[a], dy = p[d + 1] - p[a + 1], dz = p[d + 2] - p[a + 2], nx = N[e], ny = N[e + 1], nz = N[e + 2]; let sx = dy * nz - dz * ny, sy = dz * nx - dx * nz, sz = dx * ny - dy * nx; const l = 1 / (Math.hypot(sx, sy, sz) || 1); sx *= l; sy *= l; sz *= l;
        const t = i / (k - 1), w = W[s] * 0.5e-4 * (t < 0.12 ? h.tp[0] + (1 - h.tp[0]) * t / 0.12 : t < 0.6 ? 1 - 0.1 * (t - 0.12) / 0.48 : 0.9 + (h.tp[1] - 0.9) * (t - 0.6) / 0.4);
        for (let g = 0; g < 2; g++) { const j = b + (s * k + i) * 2 + g, u = g ? 1 : -1; pos[j * 3] = p[e] + sx * w * u; pos[j * 3 + 1] = p[e + 1] + sy * w * u; pos[j * 3 + 2] = p[e + 2] + sz * w * u; const ax_ = nx + sx * 0.45 * u, ay = ny + sy * 0.45 * u, az = nz + sz * 0.45 * u, r = 1 / (Math.hypot(ax_, ay, az) || 1); nor[j * 3] = ax_ * r; nor[j * 3 + 1] = ay * r; nor[j * 3 + 2] = az * r; for (let c = 0; c < 3; c++) col[j * 3 + c] = LIN[C[c][s]] * 65535; ax[j * 2] = A[s * k + i] * 255 / 31; uv[j * 2] = (K[s] + (g ? 0.97 : 0.03)) / 4; uv[j * 2 + 1] = t; skin(S, V, s, si, sw, j); }
        if (i < k - 1) { const j = b + (s * k + i) * 2; ix[q++] = j; ix[q++] = j + 1; ix[q++] = j + 3; ix[q++] = j; ix[q++] = j + 3; ix[q++] = j + 2; }
      }
      b += m * 2;
    }
    return { mat, geo: setup(new THREE.BufferGeometry(), pos, nor, col, ax, si, sw, uv, ix) };
  };
  const parts = []; for (let i = 0; i < head.parts.length; i++) { const h = head.parts[i]; if (!h.rib) { parts.push(solid(h)); continue; } const l = [h]; while (head.parts[i + 1]?.rib && head.parts[i + 1].mat === h.mat) l.push(head.parts[++i]); parts.push(strands(h.mat, l)); }
  const M = head.maps; if (M) { const [a, b] = M.size; if (o + a + b > B.length) throw new Error(`vendor ${id}: face maps are cut short`); head.face = await faceMaps(B.slice(o, o + a), B.slice(o + a, o + a + b), M); o += a + b; }
  if (o !== B.length) throw new Error(`vendor ${id}: asset length mismatch (${o} of ${B.length})`);
  for (const p of parts) { const n = p.geo.attributes.position.count, ix = p.geo.index.array; for (let i = 0; i < ix.length; i++) if (ix[i] >= n) throw new Error(`vendor ${id}: bad index in ${p.mat}`); }
  return { head, parts };
}
const get = id => {
  if (!cache.has(id)) { const p = load(id).catch(() => new Promise(r => setTimeout(r, 400)).then(() => load(id))); cache.set(id, p); p.catch(() => cache.delete(id)); } // one retry, and a failure is never cached
  return cache.get(id);
};
// Last resort when an asset cannot be read: a plain, unskinned figure in a long coat and hat. Always valid to render.
function fallback() {
  const g = new THREE.Group(), V = (...a) => a.map(([x, y]) => new THREE.Vector2(x, y)), add = (pts, color, z = 0.7) => { const m = new THREE.Mesh(new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p.x, p.y, 0))).getPoints(40).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), 36), new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide })); m.scale.z = z; m.castShadow = m.receiveShadow = true; g.add(m); };
  add(V([0.25, 0.02], [0.23, 0.5], [0.19, 1.0], [0.22, 1.3], [0.17, 1.43], [0.07, 1.47], [0.06, 1.52]), 0x4b5a63); add(V([0.03, 1.49], [0.065, 1.55], [0.078, 1.63], [0.07, 1.71], [0.0, 1.76]), 0xb98262, 1.1); add(V([0.2, 1.69], [0.09, 1.705], [0.088, 1.77], [0.06, 1.8], [0.0, 1.81]), 0xb79a62, 1);
  return g;
}

let eyeGeo, lidGeo, steamGeo;
function build(data) {
  const { head, parts } = data, root = new THREE.Group(), bones = {}, list = head.bones.map(([n]) => { const b = new THREE.Bone(); b.name = n; bones[n] = b; return b; });
  head.bones.forEach(([n, p], i) => { const j = head.joints[i], q = p < 0 ? [0, 0, 0] : head.joints[p]; list[i].position.set(j[0] - q[0], j[1] - q[1], j[2] - q[2]); if (p >= 0) list[p].add(list[i]); });
  root.add(list[0]); root.updateMatrixWorld(true); const skel = new THREE.Skeleton(list), I = new THREE.Matrix4();
  for (const p of parts) { const m = new THREE.SkinnedMesh(p.geo, vendorMaterial(p.mat, head)); m.bind(skel, I); m.castShadow = p.mat !== 'glass'; m.receiveShadow = true; m.frustumCulled = true; m.name = p.mat; if (p.mat === 'glass') m.renderOrder = 2;
    // three would otherwise skin every vertex on the CPU the first time it culls the mesh; the pose never leaves this sphere
    m.boundingSphere = p.geo.boundingSphere.clone(); root.add(m); }
  if (!eyeGeo) { eyeGeo = new THREE.SphereGeometry(1, 40, 28); eyeGeo.rotateX(Math.PI / 2); eyeGeo.userData.shared = true; lidGeo = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI, 0, Math.PI * 0.5); lidGeo.userData.shared = true; }
  const E = head.eye, h = head.joints[5], em = eyeMaterial(head.eyes), lm = lidMaterial(head.lid), eyes = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group(); g.position.set(s * E.p[0] - h[0], E.p[1] - h[1], E.p[2] - h[2]); g.rotation.z = s * E.tilt; bones.head.add(g);
    const ball = new THREE.Mesh(eyeGeo, em); ball.scale.setScalar(E.r); ball.receiveShadow = true; const lid = new THREE.Mesh(lidGeo, lm); lid.scale.setScalar(E.r * 1.05); lid.receiveShadow = true; g.add(ball, lid); eyes.push({ ball, lid, s });
  }
  if (head.steam) {
    if (!steamGeo) { steamGeo = new THREE.PlaneGeometry(0.11, 0.24).translate(0, 0.12, 0); steamGeo.userData.shared = true; }
    const w = head.joints[11], k = head.scale, m = new THREE.Mesh(steamGeo, steamMaterial()); m.position.set(head.steam[0] * k - w[0], head.steam[1] * k - w[1] - 0.01, head.steam[2] * k - w[2]); m.renderOrder = 3; m.layers.set(1); m.frustumCulled = false; bones.wrR.add(m);
  }
  return { root, bones, eyes };
}

// how each of them holds still
// (hip: which leg carries the weight, in metres; turn: shoulders against the hips; slump: a rounded back; hand: what the busy hand does)
const MOOD = {
  castaway: { sway: 1.1, look: 1.0, tilt: 0.05, hip: 0.024, turn: 0.07, slump: 0.03 }, mangrove: { sway: 0.7, look: 0.6, tilt: -0.03, hip: -0.018, turn: -0.06, slump: 0.07 },
  frostfang: { sway: 0.8, look: 0.9, tilt: 0.02, hip: 0.020, turn: 0.08, slump: 0.0 }, lantern: { sway: 1.0, look: 1.1, tilt: 0.06, hip: 0.026, turn: 0.10, slump: 0.01, hand: 'fan' },
  ember: { sway: 0.7, look: 0.8, tilt: -0.02, hip: -0.020, turn: -0.07, slump: 0.02, hand: 'tap' },
};

export function createVendor(ctx, islandId) {
  const object = new THREE.Group(); object.name = 'vendor-' + islandId;
  const mood = MOOD[islandId] || MOOD.castaway, st = { yaw: 0, pitch: 0, gy: 0, gp: 0, blink: 0, nextBlink: 2, glance: 0, nextGlance: 3, gl: 0, nod: 0, met: false, busy: 0 }, tgt = new THREE.Vector3(); let rig = null;
  const ready = get(islandId in MOOD ? islandId : 'castaway').then(d => {
    const r = build(d); // finished and checked before anything reaches the scene
    r.root.traverse(o => { if (o.isSkinnedMesh && !(o.skeleton?.bones.length === NEED.length && o.skeleton.bones.every(b => b?.isBone))) throw new Error('vendor: invalid skeleton'); });
    rig = r; update(0, ctx?.time?.t || 0); object.add(rig.root);
  }).catch(e => { rig = null; object.clear(); object.add(fallback()); console.error(e); ctx?.errors?.push('vendors: ' + e.message); });
  ctx?.pending?.add(ready); // the loading screen waits for this before it compiles shaders
  // the bone texture is the only thing each vendor owns; geometry and materials are shared and kept
  const dispose = () => object.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); });
  function update(dt, t) {
    if (!rig) return; uTime.value = t; const b = rig.bones, w = mood.sway, br = Math.sin(t * 1.45), sway = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.27 + 1.3) * 0.4;
    // breathing and weight shift; the feet stay put (leg weights fade to the root bone)
    b.hips.position.x = b.hips.userData.x0 ??= b.hips.position.x; b.hips.position.x += sway * 0.012 * w + mood.hip; b.hips.rotation.z = -sway * 0.018 * w - mood.hip * 1.7;
    b.spine.rotation.set(mood.slump * 0.5, Math.sin(t * 0.31) * 0.02 * w + mood.turn * 0.5, sway * 0.022 * w + mood.hip * 2.3); b.chest.rotation.x = mood.slump * 0.5 - 0.010 * br; b.chest.rotation.z = mood.hip * 0.5; b.chest.scale.set(1 + 0.004 * br, 1, 1 + 0.010 * br);
    for (const [s, k] of [[1, 'L'], [-1, 'R']]) { b['sh' + k].rotation.z = s * (0.006 * br + 0.010 * sway * w); b['el' + k].rotation.x = 0.012 * Math.sin(t * 0.6 + s); b['wr' + k].rotation.x = 0.020 * Math.sin(t * 0.52 + s * 2); }
    // the busy hand: fanning in bursts, or tapping a rolled chart
    if (mood.hand) { const on = mood.hand === 'fan' ? THREE.MathUtils.smoothstep(Math.sin(t * 0.42), -0.25, 0.35) : THREE.MathUtils.smoothstep(Math.sin(t * 0.55 + 2), 0.75, 0.95); st.busy = damp(st.busy, st.still ? 0 : on, 4, dt); if (mood.hand === 'fan') { const f = Math.sin(t * 6.2) * st.busy; b.wrR.rotation.x += f * 0.17; b.elR.rotation.x += f * 0.03; } else b.wrR.rotation.x += Math.max(0, Math.sin(t * 9)) * 0.10 * st.busy; }
    // look at the player when close, otherwise glance out to sea
    let near = 0, yaw = 0, pitch = 0;
    if (ctx?.camera && !st.still) {
      tgt.copy(ctx.camera.position); object.worldToLocal(tgt); const s = tgt.y - 1.62, d = Math.hypot(tgt.x, tgt.z), a = Math.atan2(tgt.x, tgt.z); near = (1 - THREE.MathUtils.smoothstep(d, 5, 8)) * (1 - THREE.MathUtils.smoothstep(Math.abs(a), 1.7, 2.3)); yaw = clamp(a, -1.25, 1.25); pitch = clamp(-Math.atan2(s, d), -0.45, 0.45);
    }
    if (near > 0.6 && !st.met) { st.met = true; st.nod = 1; } else if (near < 0.05) st.met = false; // a nod for whoever walks up
    st.nod = Math.max(0, st.nod - dt / 1.1); const nod = Math.sin(st.nod * Math.PI) ** 2 * 0.13;
    st.nextGlance -= dt; if (st.nextGlance < 0) { st.gl = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 0.9 * mood.look; st.nextGlance = 1.6 + Math.random() * 4.5; }
    st.glance = damp(st.glance, st.gl, 3.2, dt); const idle = 1 - near * 0.93, wy = yaw * near + st.glance * idle, wp = pitch * near + 0.02 * Math.sin(t * 0.37);
    st.yaw = damp(st.yaw, wy, 3.4, dt); st.pitch = damp(st.pitch, wp, 3.4, dt); st.gy = damp(st.gy, wy, 16, dt); st.gp = damp(st.gp, wp, 16, dt);
    const hy = clamp(st.yaw * 0.78, -0.85, 0.85); b.chest.rotation.y = st.yaw * 0.10 + mood.turn * 0.5; const lean = mood.turn, sl = mood.slump; b.neck.rotation.set(st.pitch * 0.35 + 0.006 * br - sl * 0.6 + nod * 0.3, hy * 0.38 - lean * 0.5, -mood.hip * 0.6); b.head.rotation.set(st.pitch * 0.5 + 0.012 * Math.sin(t * 0.7) - sl * 0.4 + nod, hy * 0.52 - lean * 0.5, mood.tilt * near + 0.018 * Math.sin(t * 0.33));
    st.nextBlink -= dt; if (st.nextBlink < 0) { st.blink = 1; st.nextBlink = Math.random() < 0.15 ? 0.25 : 1.8 + Math.random() * 4; } st.blink = Math.max(0, st.blink - dt / 0.17); const cl = Math.sin(Math.min(1, st.blink) * Math.PI);
    for (const e of rig.eyes) { e.ball.rotation.set(clamp(st.gp - st.pitch * 0.85 - nod, -0.3, 0.3), clamp(st.gy - hy, -0.5, 0.5) + e.s * 0.035, 0); e.lid.rotation.x = -0.62 + cl * 1.02; e.lid.visible = cl > 0.02; }
  }
  return { object, update, ready, dispose, get rig() { return rig; }, state: st };
}

// ---------------------------------------------------------------- portrait for the shop
const shots = new Map();
const BACK = { castaway: ['#bfe3ea', '#e9d9ae'], mangrove: ['#8f8f55', '#33402a'], frostfang: ['#a9bccb', '#56697a'], lantern: ['#c9713a', '#1d2238'], ember: ['#b4502f', '#2a1718'] };
const KEY = { castaway: [0xfff0d8, 0xa9d4e6], mangrove: [0xffd59a, 0x8fa27a], frostfang: [0xeef4ff, 0x9fb9d0], lantern: [0xffbf86, 0x6a86c8], ember: [0xffb488, 0x9a6a78] };
export async function vendorPortrait(ctx, islandId, { w = 512, h = 640 } = {}) {
  const id = islandId in MOOD ? islandId : 'castaway', key = `${id}_${w}x${h}`; if (shots.has(key)) return shots.get(key);
  const p = (async () => {
    const v = createVendor(null, id); await v.ready; if (!v.rig) return '';
    v.state.still = true; v.state.nextGlance = v.state.nextBlink = 99; v.state.yaw = v.state.gy = 0; v.update(0, 0.9);
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 20), hy = (await get(id)).head.eye.p[1]; v.object.rotation.y = -0.28; v.rig.bones.head.rotation.y += 0.16; s.add(v.object); s.add(cam);
    cam.position.set(0, hy - 0.01, 1.28); cam.lookAt(0, hy - 0.035, 0); // head and shoulders: the shop shows it small
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, BACK[id][0]); gr.addColorStop(1, BACK[id][1]); g.fillStyle = gr; g.fillRect(0, 0, 64, 256); const bg = new THREE.CanvasTexture(c); bg.colorSpace = THREE.SRGBColorSpace; s.background = bg;
    const [kc, fc] = KEY[id], kl = new THREE.DirectionalLight(kc, 3.1); kl.position.set(-1.45, 1.95, 2.7); kl.target.position.set(0, 1.4, 0); s.add(kl, kl.target); kl.castShadow = true; kl.shadow.mapSize.set(2048, 2048); Object.assign(kl.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 0.5, far: 8 }); kl.shadow.bias = -0.0004; kl.shadow.normalBias = 0.004; kl.shadow.radius = 4;
    const rim = new THREE.DirectionalLight(fc, 2.6); rim.position.set(2.4, 2.4, -2.2); const face = new THREE.DirectionalLight(0xfff0e0, 1.1); face.position.set(0.5, 1.2, 3); face.target = kl.target; s.add(face); s.add(rim, new THREE.HemisphereLight(fc, 0x6a5644, 1.5));
    const R = ctx.renderer, rt = new THREE.WebGLRenderTarget(w * 2, h * 2, { samples: 4, type: THREE.HalfFloatType }), out = new THREE.WebGLRenderTarget(w, h), old = { rt: R.getRenderTarget(), tm: R.toneMapping, ex: R.toneMappingExposure, ac: R.autoClear, sa: R.shadowMap.autoUpdate, xr: R.xr.enabled };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 u; uniform sampler2D t; vec3 f(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); } void main(){ vec3 c = f(texture2D(t,u).rgb*.72); vec2 q = u-.5; c *= 1.-dot(q,q)*.55; c = mix(c*12.92, 1.055*pow(max(c,1e-5),vec3(1./2.4))-.055, step(.0031308,c)); gl_FragColor = vec4(c,1.); }' })), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
    const px = new Uint8Array(w * h * 4);
    try { R.toneMapping = THREE.NoToneMapping; R.autoClear = true; R.shadowMap.autoUpdate = true; R.setRenderTarget(rt); R.render(s, cam); R.setRenderTarget(out); R.render(qs, cam); R.readRenderTargetPixels(out, 0, 0, w, h, px); }
    finally { R.setRenderTarget(old.rt); R.toneMapping = old.tm; R.toneMappingExposure = old.ex; R.autoClear = old.ac; R.shadowMap.autoUpdate = old.sa; }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cg = cv.getContext('2d'), im = cg.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); cg.putImageData(im, 0, 0);
    v.dispose(); kl.shadow.map?.dispose(); rt.dispose(); out.dispose(); bg.dispose(); quad.geometry.dispose(); quad.material.dispose(); return cv.toDataURL('image/jpeg', 0.92);
  })();
  shots.set(key, p); p.catch(() => shots.delete(key)); return p;
}
