// Aisle of the Damned VFX: one pooled, instanced particle batch = one draw call.
// Every particle lives in flat Float32Arrays (no objects, nothing allocated after start-up); each frame the live
// ones are simulated and written straight into four instanced vertex attributes. A batch draws:
//   mode 0  camera-facing sprite            mode 1  sprite stretched along its velocity (sparks)
//   mode 2  flat on the ground (decals)     mode 3  sprite stretched along a fixed world axis (beams, ropes)
// Blending is premultiplied with a per-particle "add" factor, so glows (add 1) and smoke or icons (add 0) share
// the batch. "Immediate" sprites (status icons, loot beams) are written after the pooled ones each frame and
// have no lifetime.
//
// Each atlas cell has defaults (CELLS in js/vfx-atlas.js): painted cells are grey value paintings that the shader maps
// to colour (dark: a cool shade of the tint, middle: the tint, light: a hot highlight); `er` is how much of the
// fade is a dissolve along a noise pattern instead of plain transparency; `lit` is how much the scene's light
// colours it (POOL_U.uLight, so smoke and paper are not self-lit at night). All light that is ADDED to the picture is
// held under a budget (POOL_U.uAdd): twenty fighters may flash at once without the screen going white.
import * as THREE from 'three';
import { LAND_U, LAND_GLSL } from './land-lift.js';

const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 's0', 's1', 'asp', 'rot', 'vr', 'r0', 'g0', 'b0', 'r1', 'g1', 'b1',
  'a', 'add', 'cell', 'mode', 'grav', 'drag', 'ax', 'ay', 'az', 'fin', 'fout', 'grow', 'str', 'fol', 'bnc', 'er', 'lit', 'hot', 'gm', 'seed'];

// sRGB byte -> linear float
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export const cR = c => LIN[(c >> 16) & 255], cG = c => LIN[(c >> 8) & 255], cB = c => LIN[c & 255];

// shared by every batch: the light on lit cells, the additive budget, the dissolve noise
const noiseTex = () => {
  const N = 64, d = new Uint8Array(N * N * 4), g = (n, seed) => { const a = new Float32Array(n * n); let s = seed; for (let i = 0; i < n * n; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return (x, y) => { const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), q = (i, j) => a[((j % n + n) % n) * n + (i % n + n) % n]; return (q(ix, iy) * (1 - su) + q(ix + 1, iy) * su) * (1 - sv) + (q(ix, iy + 1) * (1 - su) + q(ix + 1, iy + 1) * su) * sv; }; };
  const a = g(4, 11), b = g(9, 77), c = g(20, 401), v = new Float32Array(N * N); let lo = 9, hi = -9;
  for (let i = 0; i < N * N; i++) { const x = (i % N) / N, y = Math.floor(i / N) / N, q = v[i] = a(x, y) * 0.5 + b(x, y) * 0.32 + c(x, y) * 0.18; lo = Math.min(lo, q); hi = Math.max(hi, q); }
  for (let i = 0; i < N * N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = (v[i] - lo) / (hi - lo) * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
};
export const POOL_U = { uLight: { value: new THREE.Color(1, 1, 1) }, uAdd: { value: 1 }, uNoise: { value: noiseTex() } };
const BIG = 1000, TABLE = 1160;   // cell ids from BIG on are 2x2 cells

const VERT = /* glsl */`${LAND_GLSL}
attribute vec4 iPos;    // xyz, rotation
attribute vec4 iSize;   // sx, sy, atlas cell, mode (0 billboard, 1 axis, 2 flat) + 0.4 * seed
attribute vec4 iColor;  // linear rgb, alpha
attribute vec4 iAxis;   // world half-axis (mode 1), additive factor
attribute vec4 iMix;    // dissolve share (+2: a painted cell), fade 0..1, lit, highlight strength
uniform vec2 uGrid;
uniform float uBias;
varying vec2 vUv; varying vec4 vColor; varying float vAdd; varying vec4 vMix; varying vec2 vN;
void main() {
  vec2 c = position.xy;
  float mode = floor(iSize.w + 0.01), seed = (iSize.w - mode) * 2.5, sn = sin(iPos.w), cs = cos(iPos.w);
  vec4 mv;
  if (mode < 0.5) {
    vec2 o = vec2(c.x * iSize.x, c.y * iSize.y);
    mv = viewMatrix * vec4(iPos.x, iPos.y + landLift(iPos.xz), iPos.z, 1.0);
    mv.xy += vec2(o.x * cs - o.y * sn, o.x * sn + o.y * cs);
  } else if (mode < 1.5) {
    vec3 va = (viewMatrix * vec4(iAxis.xyz, 0.0)).xyz;
    vec2 side = normalize(vec2(-va.y, va.x) + vec2(1e-5, 0.0));
    mv = viewMatrix * vec4(iPos.x, iPos.y + landLift(iPos.xz), iPos.z, 1.0);
    mv.xyz += va * (c.y * 2.0);
    mv.xy += side * (c.x * iSize.x);
  } else {
    vec2 o = vec2(c.x * iSize.x, c.y * iSize.y);
    vec3 q = iPos.xyz + vec3(-o.x * cs + o.y * sn, 0.0, o.x * sn + o.y * cs); q.y += landLift(q.xz);
    mv = viewMatrix * vec4(q, 1.0);
  }
  // decal batches use a bias of 0; the rest sit in front of the body they are on. Through a lens they come along the way
  // to the eye, so they keep their place and size in the picture; and what is right in the eye fades, or it would fill the screen
  // (a mark on a hillside too: the ground bends under it)
  float clear = 1.0, bias = uBias + (mode > 1.5 && uLandO.w > 0.5 ? min(0.45, 0.08 * max(iSize.x, iSize.y)) : 0.0);
  if (projectionMatrix[3][3] > 0.5) mv.z += bias;
  else if (mv.z < -0.01) { mv.xyz *= 1.0 - min(bias, -mv.z * 0.5) / -mv.z; clear = smoothstep(0.3, 1.1, -mv.z); }
  gl_Position = projectionMatrix * mv;
  float big = step(999.5, iSize.z), id = iSize.z - big * 1000.0, w = 1.0 + big;
  float col = mod(id, uGrid.x), row = floor(id / uGrid.x + 0.001);
  vUv = (vec2(col, uGrid.y - w - row) + (0.02 + uv * 0.96) * w) / uGrid;
  vN = uv * 0.8 + vec2(seed * 3.7, seed * 7.3);
  vColor = vec4(iColor.rgb, iColor.a * clear); vAdd = iAxis.w; vMix = iMix;
}`;
const FRAG = /* glsl */`
uniform sampler2D map, uNoise;
uniform vec3 uLight;
uniform float uAdd;
varying vec2 vUv; varying vec4 vColor; varying float vAdd; varying vec4 vMix; varying vec2 vN;
void main() {
  vec4 t = texture2D(map, vUv);
  float gm = step(1.5, vMix.x), er = vMix.x - gm * 2.0, k = vMix.y, a = t.a * vColor.a, edge = 0.0;
  if (er > 0.01) {   // dissolve: the noise eats in from its low spots, with a darker lip at the torn edge
    float n = texture2D(uNoise, vN).r * 0.75 + t.a * 0.25, d = n - (1.0 - k) * 1.12 + 0.12;
    a *= mix(k, smoothstep(0.0, 0.14, d) * min(1.0, k * 4.0), er);
    edge = (1.0 - smoothstep(0.06, 0.26, d)) * er * (1.0 - vAdd);
  } else a *= k;
  if (a < 0.004) discard;
  vec3 tint = vColor.rgb, c;
  if (gm > 0.5) {
    float v = sqrt(t.r), m = max(tint.r, max(tint.g, tint.b));
    vec3 lo = tint * vec3(0.26, 0.2, 0.36), warm = tint + vec3(0.0, 0.42, 0.0) * tint.r * (1.0 - tint.b / max(m, 1e-3)) * (1.0 - tint.g / max(m, 1e-3)), hi = mix(warm, vec3(1.0), 0.42 * smoothstep(0.05, 0.7, m) * smoothstep(0.7, 1.2, vMix.w)) * vMix.w;   // below 0.7 the heart stays pure colour (fire)
    c = v < 0.55 ? mix(lo, tint, v / 0.55) : mix(tint, hi, pow((v - 0.55) / 0.45, 1.5));
  } else c = t.rgb * tint;
  c *= mix(vec3(1.0), uLight, vMix.z);
  c *= 1.0 - 0.45 * edge;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a * mix(1.0, uAdd, vAdd), a * (1.0 - vAdd));
}`;

export class Pool {
  // cap pooled particles + imm immediate sprites; cols x rows = the atlas; cells = its per-cell defaults; bias = how far
  // the batch is pulled toward the camera (metres); onLand(x, z, i) is told when a droplet (bnc 2) hits the ground
  constructor({ cap, imm, map, cols, rows, cells = {}, order, bias = 0.9, grid = 1, onLand = null }) {
    this.onLand = onLand; this.energy = 0;
    this.tGm = new Float32Array(TABLE); this.tEr = new Float32Array(TABLE); this.tLit = new Float32Array(TABLE);
    for (const k in cells) { this.tGm[k] = cells[k][0]; this.tEr[k] = cells[k][1]; this.tLit[k] = cells[k][2]; }
    this.cap = cap; this.n = 0; this.max = cap + imm; this.count = 0;
    for (const f of FIELDS) this[f] = new Float32Array(cap + 1);    // slot [cap] is a scratch slot handed out when full
    this.arr = FIELDS.map(f => this[f]);
    const base = new THREE.PlaneGeometry(1, 1, grid, grid);      // (a mark on the ground bends over a hill)
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    const mk = name => { const b = new Float32Array(this.max * 4); const a = new THREE.InstancedBufferAttribute(b, 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aPos = mk('iPos'); this.aSize = mk('iSize'); this.aCol = mk('iColor'); this.aAxis = mk('iAxis'); this.aMix = mk('iMix');
    this.attrs = [this.aPos, this.aSize, this.aCol, this.aAxis, this.aMix];
    this.bPos = this.aPos.array; this.bSize = this.aSize.array; this.bCol = this.aCol.array; this.bAxis = this.aAxis.array; this.bMix = this.aMix.array;
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, uGrid: { value: new THREE.Vector2(cols, rows) }, uBias: { value: bias }, ...POOL_U, ...LAND_U },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = 'vfx-batch';
    this.mesh.raycast = () => {};
    this.geo = geo;
  }
  clear() { this.n = 0; this.count = 0; this.geo.instanceCount = 0; }

  // A new particle with every optional field at its default; returns its index (set the optional arrays after).
  spawn(cell, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a, add) {
    const i = this.n < this.cap ? this.n++ : this.cap;
    this.cell[i] = cell; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.asp[i] = 1; this.rot[i] = 0; this.vr[i] = 0;
    this.r0[i] = cR(c0); this.g0[i] = cG(c0); this.b0[i] = cB(c0); this.r1[i] = cR(c1); this.g1[i] = cG(c1); this.b1[i] = cB(c1);
    this.a[i] = a; this.add[i] = add; this.mode[i] = 0; this.grav[i] = 0; this.drag[i] = 0; this.ax[i] = 0; this.ay[i] = 0; this.az[i] = 0;
    this.fin[i] = 0.06; this.fout[i] = 0.6; this.grow[i] = 1; this.str[i] = 0.04; this.fol[i] = -1; this.bnc[i] = 0;
    this.gm[i] = this.tGm[cell]; this.er[i] = this.tEr[cell]; this.lit[i] = this.tLit[cell] * (1 - add); this.hot[i] = 1.25; this.seed[i] = Math.random();
    return i;
  }

  // Simulate the pooled particles and write them to the instance buffers. recOf(id) -> { dx, dz } lets a particle
  // ride along with the fighter it belongs to.
  step(dt, recOf) {
    const A = this.arr, NA = A.length;
    const { x, y, z, vx, vy, vz, age, life, s0, s1, asp, rot, vr, r0, g0, b0, r1, g1, b1, a, add, cell, mode, grav, drag, ax, ay, az, fin, fout, grow, str, fol, bnc, er, lit, hot, gm, seed, bPos, bSize, bCol, bAxis, bMix } = this;
    let w = 0, i = 0, en = 0;
    while (i < this.n) {
      const ag = age[i] + dt;
      if (ag >= life[i]) { const j = --this.n; if (i !== j) for (let k = 0; k < NA; k++) A[k][i] = A[k][j]; continue; }
      age[i] = ag;
      if (ag < 0) { i++; continue; }
      if (fol[i] >= 0) { const r = recOf(fol[i]); if (r) { x[i] += r.dx; z[i] += r.dz; } }
      if (drag[i] !== 0) { const k = Math.max(0, 1 - drag[i] * dt); vx[i] *= k; vy[i] *= k; vz[i] *= k; }
      vy[i] += grav[i] * dt;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt;
      if (bnc[i] === 2 && y[i] < 0.06 && vy[i] < 0) { if (this.onLand) this.onLand(x[i], z[i], i); age[i] = life[i]; }
      else if (bnc[i] !== 0 && y[i] < 0.07 && vy[i] < 0) { y[i] = 0.07; vy[i] *= -0.38; vx[i] *= 0.55; vz[i] *= 0.55; vr[i] *= 0.5; }
      rot[i] += vr[i] * dt;
      const t = ag / life[i];
      const e = grow[i] === 1 ? t : 1 - Math.pow(1 - t, grow[i]);
      const s = s0[i] + (s1[i] - s0[i]) * e;
      let al = 1;
      if (t < fin[i]) al = t / fin[i];
      if (t > 1 - fout[i]) al *= (1 - t) / fout[i];
      if (al < 0) al = 0;
      const o = w * 4, m = mode[i];
      bPos[o] = x[i]; bPos[o + 1] = y[i]; bPos[o + 2] = z[i]; bPos[o + 3] = rot[i];
      bCol[o] = r0[i] + (r1[i] - r0[i]) * t; bCol[o + 1] = g0[i] + (g1[i] - g0[i]) * t; bCol[o + 2] = b0[i] + (b1[i] - b0[i]) * t; bCol[o + 3] = a[i];
      bMix[o] = er[i] + gm[i] * 2; bMix[o + 1] = al; bMix[o + 2] = lit[i]; bMix[o + 3] = hot[i];
      if (add[i] > 0.3) en += s * s * Math.min(3, Math.abs(asp[i])) * a[i] * al * add[i];
      bSize[o] = s; bSize[o + 1] = s * asp[i]; bSize[o + 2] = cell[i];
      if (m === 1) {
        const sp = Math.hypot(vx[i], vy[i], vz[i]) || 1e-4, h = Math.max(s * 0.5, sp * str[i]) / sp;
        bSize[o + 3] = 1 + seed[i] * 0.4; bAxis[o] = vx[i] * h; bAxis[o + 1] = vy[i] * h; bAxis[o + 2] = vz[i] * h;
      } else if (m === 3) {
        bSize[o + 3] = 1 + seed[i] * 0.4; bAxis[o] = ax[i]; bAxis[o + 1] = ay[i]; bAxis[o + 2] = az[i];
      } else { bSize[o + 3] = m + seed[i] * 0.4; bAxis[o] = 0; bAxis[o + 1] = 0; bAxis[o + 2] = 0; }
      bAxis[o + 3] = add[i];
      w++; i++;
    }
    this.count = w; this.energy = en;
  }

  // Immediate sprites: call after step(), before upload().
  imm(cell, x, y, z, sx, sy, rot, c, a, add) {
    const w = this.count; if (w >= this.max) return;
    const o = w * 4;
    this.bPos[o] = x; this.bPos[o + 1] = y; this.bPos[o + 2] = z; this.bPos[o + 3] = rot;
    this.bSize[o] = sx; this.bSize[o + 1] = sy; this.bSize[o + 2] = cell; this.bSize[o + 3] = 0;
    this.bCol[o] = cR(c); this.bCol[o + 1] = cG(c); this.bCol[o + 2] = cB(c); this.bCol[o + 3] = a;
    this.bAxis[o] = 0; this.bAxis[o + 1] = 0; this.bAxis[o + 2] = 0; this.bAxis[o + 3] = add;
    const M = this.bMix; M[o] = this.tGm[cell] * 2 + this.tEr[cell]; M[o + 1] = 1; M[o + 2] = this.tLit[cell] * (1 - add); M[o + 3] = 1.25;
    if (add > 0.3) this.energy += sx * sy * a * add * 0.7;
    this.count = w + 1;
  }
  immFlat(cell, x, y, z, sx, sz, rot, c, a, add) {
    const w = this.count; if (w >= this.max) return;
    this.imm(cell, x, y, z, sx, sz, rot, c, a, add);
    this.bSize[w * 4 + 3] = 2;
  }
  // a sprite stretched from (x0,y0,z0) to (x1,y1,z1), `width` wide
  immLine(cell, x0, y0, z0, x1, y1, z1, width, c, a, add) {
    const w = this.count; if (w >= this.max) return;
    this.imm(cell, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, width, 1, 0, c, a, add);
    const o = w * 4;
    this.bSize[o + 3] = 1; this.bAxis[o] = (x1 - x0) / 2; this.bAxis[o + 1] = (y1 - y0) / 2; this.bAxis[o + 2] = (z1 - z0) / 2;
  }
  upload() {
    const n = this.count;
    this.geo.instanceCount = n;
    if (!n) return;
    for (let k = 0; k < 5; k++) { const at = this.attrs[k]; at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; }
  }
}
