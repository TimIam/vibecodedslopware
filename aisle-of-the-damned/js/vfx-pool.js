// Aisle of the Damned VFX: one pooled, instanced particle batch = one draw call.
// Every particle lives in flat Float32Arrays (no objects, nothing allocated after start-up); each frame the live
// ones are simulated and written straight into four instanced vertex attributes. A batch draws:
//   mode 0  camera-facing sprite            mode 1  sprite stretched along its velocity (sparks)
//   mode 2  flat on the ground (decals)     mode 3  sprite stretched along a fixed world axis (beams, ropes)
// Blending is premultiplied with a per-particle "add" factor, so glows (add 1) and smoke or icons (add 0) share
// the batch. "Immediate" sprites (status icons, loot beams) are written after the pooled ones each frame and
// have no lifetime.
import * as THREE from 'three';

const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 's0', 's1', 'asp', 'rot', 'vr', 'r0', 'g0', 'b0', 'r1', 'g1', 'b1',
  'a', 'add', 'cell', 'mode', 'grav', 'drag', 'ax', 'ay', 'az', 'fin', 'fout', 'grow', 'str', 'fol', 'bnc'];

// sRGB byte -> linear float
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export const cR = c => LIN[(c >> 16) & 255], cG = c => LIN[(c >> 8) & 255], cB = c => LIN[c & 255];

const VERT = /* glsl */`
attribute vec4 iPos;    // xyz, rotation
attribute vec4 iSize;   // sx, sy, atlas cell, mode (0 billboard, 1 axis, 2 flat)
attribute vec4 iColor;  // linear rgb, alpha
attribute vec4 iAxis;   // world half-axis (mode 1), additive factor
uniform vec2 uGrid;
uniform float uBias;
varying vec2 vUv; varying vec4 vColor; varying float vAdd;
void main() {
  vec2 c = position.xy;
  float mode = iSize.w, sn = sin(iPos.w), cs = cos(iPos.w);
  vec4 mv;
  if (mode < 0.5) {
    vec2 o = vec2(c.x * iSize.x, c.y * iSize.y);
    mv = viewMatrix * vec4(iPos.xyz, 1.0);
    mv.xy += vec2(o.x * cs - o.y * sn, o.x * sn + o.y * cs);
    mv.z += uBias;
  } else if (mode < 1.5) {
    vec3 va = (viewMatrix * vec4(iAxis.xyz, 0.0)).xyz;
    vec2 side = normalize(vec2(-va.y, va.x) + vec2(1e-5, 0.0));
    mv = viewMatrix * vec4(iPos.xyz, 1.0);
    mv.xyz += va * (c.y * 2.0);
    mv.xy += side * (c.x * iSize.x);
    mv.z += uBias;
  } else {
    vec2 o = vec2(c.x * iSize.x, c.y * iSize.y);
    mv = viewMatrix * vec4(iPos.xyz + vec3(-o.x * cs + o.y * sn, 0.0, o.x * sn + o.y * cs), 1.0);
    mv.z += uBias;   // decal batches use a bias of 0; flat sprites (slashes) sit in front of the body they cut
  }
  gl_Position = projectionMatrix * mv;
  float col = mod(iSize.z, uGrid.x), row = floor(iSize.z / uGrid.x);
  vUv = (vec2(col, uGrid.y - 1.0 - row) + 0.02 + uv * 0.96) / uGrid;
  vColor = iColor; vAdd = iAxis.w;
}`;
const FRAG = /* glsl */`
uniform sampler2D map;
varying vec2 vUv; varying vec4 vColor; varying float vAdd;
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vColor.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(t.rgb * vColor.rgb, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vAdd));
}`;

export class Pool {
  // cap pooled particles + imm immediate sprites; grid = atlas cells per side; flat = this batch is ground decals
  constructor({ cap, imm, map, grid, order, bias = 0.9 }) {
    this.cap = cap; this.n = 0; this.max = cap + imm; this.count = 0;
    for (const f of FIELDS) this[f] = new Float32Array(cap + 1);    // slot [cap] is a scratch slot handed out when full
    this.arr = FIELDS.map(f => this[f]);
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    const mk = name => { const b = new Float32Array(this.max * 4); const a = new THREE.InstancedBufferAttribute(b, 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aPos = mk('iPos'); this.aSize = mk('iSize'); this.aCol = mk('iColor'); this.aAxis = mk('iAxis');
    this.attrs = [this.aPos, this.aSize, this.aCol, this.aAxis];
    this.bPos = this.aPos.array; this.bSize = this.aSize.array; this.bCol = this.aCol.array; this.bAxis = this.aAxis.array;
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, uGrid: { value: new THREE.Vector2(grid, grid) }, uBias: { value: bias } },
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
    return i;
  }

  // Simulate the pooled particles and write them to the instance buffers. recOf(id) -> { dx, dz } lets a particle
  // ride along with the fighter it belongs to.
  step(dt, recOf) {
    const A = this.arr, NA = A.length;
    const { x, y, z, vx, vy, vz, age, life, s0, s1, asp, rot, vr, r0, g0, b0, r1, g1, b1, a, add, cell, mode, grav, drag, ax, ay, az, fin, fout, grow, str, fol, bnc, bPos, bSize, bCol, bAxis } = this;
    let w = 0, i = 0;
    while (i < this.n) {
      const ag = age[i] + dt;
      if (ag >= life[i]) { const j = --this.n; if (i !== j) for (let k = 0; k < NA; k++) A[k][i] = A[k][j]; continue; }
      age[i] = ag;
      if (ag < 0) { i++; continue; }
      if (fol[i] >= 0) { const r = recOf(fol[i]); if (r) { x[i] += r.dx; z[i] += r.dz; } }
      if (drag[i] !== 0) { const k = Math.max(0, 1 - drag[i] * dt); vx[i] *= k; vy[i] *= k; vz[i] *= k; }
      vy[i] += grav[i] * dt;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt;
      if (bnc[i] !== 0 && y[i] < 0.07 && vy[i] < 0) { y[i] = 0.07; vy[i] *= -0.38; vx[i] *= 0.55; vz[i] *= 0.55; vr[i] *= 0.5; }
      rot[i] += vr[i] * dt;
      const t = ag / life[i];
      const e = grow[i] === 1 ? t : 1 - Math.pow(1 - t, grow[i]);
      const s = s0[i] + (s1[i] - s0[i]) * e;
      let al = a[i];
      if (t < fin[i]) al *= t / fin[i];
      if (t > 1 - fout[i]) al *= (1 - t) / fout[i];
      const o = w * 4, m = mode[i];
      bPos[o] = x[i]; bPos[o + 1] = y[i]; bPos[o + 2] = z[i]; bPos[o + 3] = rot[i];
      bCol[o] = r0[i] + (r1[i] - r0[i]) * t; bCol[o + 1] = g0[i] + (g1[i] - g0[i]) * t; bCol[o + 2] = b0[i] + (b1[i] - b0[i]) * t; bCol[o + 3] = al;
      bSize[o] = s; bSize[o + 1] = s * asp[i]; bSize[o + 2] = cell[i];
      if (m === 1) {
        const sp = Math.hypot(vx[i], vy[i], vz[i]) || 1e-4, h = Math.max(s * 0.5, sp * str[i]) / sp;
        bSize[o + 3] = 1; bAxis[o] = vx[i] * h; bAxis[o + 1] = vy[i] * h; bAxis[o + 2] = vz[i] * h;
      } else if (m === 3) {
        bSize[o + 3] = 1; bAxis[o] = ax[i]; bAxis[o + 1] = ay[i]; bAxis[o + 2] = az[i];
      } else { bSize[o + 3] = m; bAxis[o] = 0; bAxis[o + 1] = 0; bAxis[o + 2] = 0; }
      bAxis[o + 3] = add[i];
      w++; i++;
    }
    this.count = w;
  }

  // Immediate sprites: call after step(), before upload().
  imm(cell, x, y, z, sx, sy, rot, c, a, add) {
    const w = this.count; if (w >= this.max) return;
    const o = w * 4;
    this.bPos[o] = x; this.bPos[o + 1] = y; this.bPos[o + 2] = z; this.bPos[o + 3] = rot;
    this.bSize[o] = sx; this.bSize[o + 1] = sy; this.bSize[o + 2] = cell; this.bSize[o + 3] = 0;
    this.bCol[o] = cR(c); this.bCol[o + 1] = cG(c); this.bCol[o + 2] = cB(c); this.bCol[o + 3] = a;
    this.bAxis[o] = 0; this.bAxis[o + 1] = 0; this.bAxis[o + 2] = 0; this.bAxis[o + 3] = add;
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
    for (let k = 0; k < 4; k++) { const at = this.attrs[k]; at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; }
  }
}
