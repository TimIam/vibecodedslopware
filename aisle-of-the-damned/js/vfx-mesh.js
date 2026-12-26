// Aisle of the Damned VFX: real solids. Crates, cans, cards of paper, splinters, coins and stanchions that tumble, bounce
// and settle, lit by the scene like everything else in it; and light shells (domes, shock skirts, megaphone cones).
// Each shape is one InstancedMesh fed from flat arrays; a shape with nothing live is hidden and costs no draw call.
//   S.throw(shape, cell, x,y,z, vx,vy,vz, size, colour, life, opt)   a loose thing with physics
//   S.imm(shape, cell, x,y,z, sx,sy,sz, rx,ry,rz, colour)            this frame only (heads in flight, orbiting stock)
//   S.shell(kind, {...})  /  S.immShell(kind, ...)                   dome | wall | skirt | horn
import * as THREE from 'three';
import { SP, SP_COLS, SP_ROWS } from './vfx-atlas.js';
import { cR, cG, cB, POOL_U } from './vfx-pool.js';
import { LAND_U, LAND_GLSL } from './land-lift.js';

const F = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'rx', 'ry', 'rz', 'wx', 'wy', 'wz', 'sx', 'sy', 'sz', 'age', 'life', 'cl', 'r', 'g', 'b', 'grav', 'drag', 'bnc', 'flat', 'rest', 'hold'];
const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = cR(c); a[i * 3 + 1] = cG(c); a[i * 3 + 2] = cB(c); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const onePix = (g, u = 0.5, v = 0.5) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, u, v); return g; };
function join(list) {
  const out = new THREE.BufferGeometry(), src = list.map(g => (g.index ? g.toNonIndexed() : g));
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { let len = 0; for (const g of src) len += g.attributes[k].array.length; const a = new Float32Array(len); let o = 0; for (const g of src) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, n)); }
  return out;
}
const box = (w, h, d, x = 0, y = 0, z = 0, c = 0xffffff, plain = false) => { const g = tint(new THREE.BoxGeometry(w, h, d), c); if (plain) onePix(g); return g.translate(x, y, z); };
const cyl = (r0, r1, h, n, x, y, z, c, plain = true) => { const g = tint(new THREE.CylinderGeometry(r0, r1, h, n), c); if (plain) onePix(g); return g.translate(x, y, z); };
function shapes() {
  const can = new THREE.CylinderGeometry(0.36, 0.36, 1, 12); tint(can, 0xffffff);
  { const n = can.attributes.normal, u = can.attributes.uv, c = can.attributes.color; for (let i = 0; i < n.count; i++) if (Math.abs(n.getY(i)) > 0.5) { u.setXY(i, 0.5, 0.95); c.setXYZ(i, 0.6, 0.66, 0.74); } else u.setX(i, (u.getX(i) * 2) % 1.0001); }
  const shard = new THREE.ConeGeometry(0.16, 1, 4); shard.scale(1, 1, 0.5); tint(shard, 0xffffff); onePix(shard);
  const chunk = new THREE.IcosahedronGeometry(0.5, 0); { const p = chunk.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 13 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } chunk.computeVertexNormals(); } tint(chunk, 0xffffff); onePix(chunk);
  const coin = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 12); tint(coin, 0xffffff); onePix(coin);
  const post = join([cyl(0.2, 0.24, 0.07, 14, 0, 0.035, 0, 0xffffff), cyl(0.04, 0.04, 1, 8, 0, 0.55, 0, 0xffffff), cyl(0.09, 0.05, 0.08, 10, 0, 1.06, 0, 0xffffff), (() => { const g = tint(new THREE.SphereGeometry(0.095, 10, 8), 0xffffff); onePix(g); return g.translate(0, 1.16, 0); })()]);
  const card = tint(new THREE.PlaneGeometry(1, 1), 0xffffff);
  const side = s => { const g = tint(new THREE.PlaneGeometry(1, 1), 0xffffff); return g.rotateX(-0.26 * s).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0.48, 0.14 * s); };
  const sign = join([side(1), side(-1)]);
  const pal = []; for (let k = 0; k < 6; k++) pal.push(box(1, 0.05, 0.13, 0, 0.17, -0.43 + k * 0.172, k % 2 ? 0xffffff : 0xe4d4c4)); for (const x of [-0.42, 0, 0.42]) pal.push(box(0.12, 0.12, 1, x, 0.08, 0, 0xb89878)); for (const z of [-0.4, 0, 0.4]) pal.push(box(1, 0.04, 0.12, 0, 0.02, z, 0xc8a888));
  const jar = join([cyl(0.38, 0.36, 0.78, 12, 0, -0.08, 0, 0xffffff), cyl(0.4, 0.4, 0.2, 12, 0, 0.4, 0, 0xfff0c0), cyl(0.385, 0.375, 0.34, 12, 0, -0.1, 0, 0xfff6e0)]);
  const blade = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.5, -0.35], [0.5, -0.35], [0.5, 0.3], [0.38, 0.35], [-0.5, 0.35]].map(p => new THREE.Vector2(p[0], p[1]))), { depth: 0.04, bevelEnabled: false }); tint(blade, 0xffffff); onePix(blade);
  const cleaver = join([blade.translate(0, 0, -0.02), box(0.5, 0.13, 0.09, -0.74, 0.22, 0, 0x8a4c28, true)]);
  const hook = tint(new THREE.TorusGeometry(0.32, 0.06, 6, 14, 4.2), 0xffffff); onePix(hook);
  // name: [geometry, pooled, immediate, metal]
  return { box: [join([box(1, 1, 1)]), 40, 30], can: [can, 40, 24], shard: [shard, 120, 8], chunk: [chunk, 90, 8], coin: [coin, 60, 24], card: [card, 220, 110], sign: [sign, 6, 12], post: [post, 14, 12], pallet: [join(pal), 6, 4], jar: [jar, 8, 8], cleaver: [cleaver, 6, 6], hook: [hook, 6, 14] };
}
const SHELL_V = /* glsl */`${LAND_GLSL}
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;   // xyz + turn | rx, height, rz, top radius | colour + opacity | kind, fade, time, additive
varying vec3 vN, vV; varying vec4 vC, vD; varying vec2 vUv;
void main() {
  vUv = uv; vC = iC; vD = iD; vec3 p = position, n = normal;
  if (iD.x > 0.5) { float k = mix(1.0, iB.w, uv.y); p.xz *= k; n = normalize(vec3(n.x, (1.0 - iB.w) * 0.8, n.z)); }
  p *= iB.xyz; n = normalize(n / iB.xyz);
  if (iD.x > 2.5) { p = vec3(p.x, p.z, p.y); n = vec3(n.x, n.z, n.y); }
  float s = sin(iA.w), c = cos(iA.w); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  vec4 mv = viewMatrix * vec4(iA.xyz + p + vec3(0.0, landLift(iA.xz), 0.0), 1.0); vN = (viewMatrix * vec4(n, 0.0)).xyz; vV = mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const SHELL_F = /* glsl */`
uniform sampler2D uNoise; uniform float uAdd;
varying vec3 vN, vV; varying vec4 vC, vD; varying vec2 vUv;
float hexE(vec2 p) { p *= vec2(1.0, 1.1547); p.x += 0.5 * mod(floor(p.y), 2.0) ; vec2 q = abs(fract(p) - 0.5); return smoothstep(0.38, 0.49, max(q.x, q.y * 0.9 + q.x * 0.25)); }
void main() {
  float fr = 1.0 - abs(normalize(vN).z), k = vD.y, t = vD.z, add = vD.w, a; vec3 c = vC.rgb, hi = mix(c, vec3(1.0), 0.6);
  float n = texture2D(uNoise, vec2(vUv.x * 3.0 + t * 0.05, vUv.y - t * 0.35)).r;
  if (vD.x < 0.5) { float h = hexE(vec2(vUv.x * 22.0, vUv.y * 9.0)), sw = smoothstep(0.12, 0.0, abs(fract(vUv.y * 0.9 - t * 0.55) - 0.5)); a = pow(fr, 4.0) * 0.95 + 0.03 + h * (0.1 + 0.5 * sw) + smoothstep(0.05, 0.0, vUv.y - 0.5) * 0.5; a *= 0.72; c = mix(c, hi, clamp(pow(fr, 5.0) + h * sw, 0.0, 1.0)); }
  else if (vD.x < 1.5) { a = pow(1.0 - vUv.y, 1.6) * (0.35 + 0.65 * smoothstep(0.3, 0.75, n)) * (0.55 + 0.45 * fr); c = mix(c, hi, pow(1.0 - vUv.y, 5.0)); }
  else if (vD.x < 2.5) { a = pow(1.0 - vUv.y, 1.3) * smoothstep(0.05, 0.5, n + k - 0.55) * 1.1; c = mix(c, hi, smoothstep(0.35, 0.0, vUv.y)); }
  else { float r = smoothstep(0.4, 0.5, abs(fract(vUv.y * 3.0 - t * 3.0) - 0.5) + 0.12); a = (0.12 + 0.75 * r) * smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.7, vUv.y); c = mix(c, hi, r); }
  a *= vC.a * k; if (a < 0.004) discard; a = min(a, 1.0);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a * mix(1.0, uAdd, add), a * (1.0 - add));
}`;

export function createSolids({ map, scene }) {
  const root = new THREE.Group(); root.name = 'vfx-solids'; scene.add(root);
  const mk = metal => { const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, vertexColors: true, roughness: metal ? 0.36 : 0.78, metalness: metal ? 0.55 : 0, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, LAND_U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iCell;' + LAND_GLSL).replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', 'mvPosition.y += landLift(instanceMatrix[3].xz); mvPosition = modelViewMatrix * mvPosition;')).replace('#include <uv_vertex>', `#include <uv_vertex>\n  { float col = mod(iCell, ${SP_COLS}.0), row = floor(iCell / ${SP_COLS}.0 + 0.001); vMapUv = (vec2(col, ${SP_ROWS - 1}.0 - row) + 0.03 + uv * 0.94) / vec2(${SP_COLS}.0, ${SP_ROWS}.0); }`); };
    m.customProgramCacheKey = () => 'vfx-solid'; return m; };
  const matte = mk(false), metal = mk(true), M4 = new THREE.Matrix4(), E = new THREE.Euler(), QU = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3();
  const SH = {}, all = [];
  const defs = shapes();
  for (const k in defs) {
    const [geo, cap, imm] = defs[k], max = cap + imm, m = new THREE.InstancedMesh(geo, k === 'coin' || k === 'post' || k === 'cleaver' || k === 'hook' ? metal : matte, max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    const cell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); cell.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iCell', cell);
    m.frustumCulled = false; m.raycast = () => {}; m.count = 0; m.visible = false; m.castShadow = false; m.receiveShadow = false; m.name = 'vfx-' + k; root.add(m);
    const o = SH[k] = { m, cap, max, n: 0, c: 0, cell }; for (const f of F) o[f] = new Float32Array(cap + 1); o.arr = F.map(f => o[f]); all.push(o);
  }
  // shells
  const shellMat = new THREE.ShaderMaterial({ uniforms: { ...POOL_U, ...LAND_U }, vertexShader: SHELL_V, fragmentShader: SHELL_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false });
  const KIND = { dome: 0, wall: 1, skirt: 2, horn: 3 }, CAPS = 28;
  const shellGeo = base => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, base.attributes[a]); const at = ['iA', 'iB', 'iC', 'iD'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAPS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); g.instanceCount = 0; const m = new THREE.Mesh(g, shellMat); m.frustumCulled = false; m.renderOrder = 8.4; m.raycast = () => {}; m.visible = false; m.name = 'vfx-shell'; root.add(m); return { g, m, at, n: 0 }; };
  const DOME = shellGeo(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)), TUBE = shellGeo(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0));
  const live = []; for (let i = 0; i < CAPS; i++) live.push({ on: false });
  let clock = 0, warm = 3;

  function write(o, w, x, y, z, rx, ry, rz, sx, sy, sz, cell, r, g, b) {
    E.set(rx, ry, rz, 'YXZ'); QU.setFromEuler(E); M4.compose(V.set(x, y, z), QU, W.set(sx, sy, sz)); M4.toArray(o.m.instanceMatrix.array, w * 16);
    const C = o.m.instanceColor.array; C[w * 3] = r; C[w * 3 + 1] = g; C[w * 3 + 2] = b; o.cell.array[w] = cell;
  }
  const api = {
    root, stats: () => { let n = 0; for (const o of all) n += o.n; return { live: n, shells: live.filter(l => l.on).length }; },
    // opt: { sy, sz: other scales, spin, grav, drag, bnc (0..1), flat: a card that flutters and lies down, delay, rx, ry, rz, hold: seconds it stands still first }
    throw(shape, cell, x, y, z, vx, vy, vz, s, c, life, opt = {}) {
      const o = SH[shape], i = o.n < o.cap ? o.n++ : (Math.random() * o.cap) | 0, sp = opt.spin == null ? 9 : opt.spin, R = () => (Math.random() * 2 - 1);
      o.x[i] = x; o.y[i] = y; o.z[i] = z; o.vx[i] = vx; o.vy[i] = vy; o.vz[i] = vz; o.sx[i] = s; o.sy[i] = opt.sy || s; o.sz[i] = opt.sz || s; o.life[i] = life; o.age[i] = -(opt.delay || 0);
      o.rx[i] = opt.rx != null ? opt.rx : R() * 3; o.ry[i] = opt.ry != null ? opt.ry : R() * 3; o.rz[i] = opt.rz != null ? opt.rz : R() * 3; o.wx[i] = R() * sp; o.wy[i] = R() * sp; o.wz[i] = R() * sp;
      o.cl[i] = cell; o.r[i] = cR(c); o.g[i] = cG(c); o.b[i] = cB(c); o.grav[i] = opt.grav != null ? opt.grav : (opt.flat ? -7 : -20); o.drag[i] = opt.drag != null ? opt.drag : (opt.flat ? 2.2 : 0.3); o.bnc[i] = opt.bnc != null ? opt.bnc : (opt.flat ? 0 : 0.36); o.flat[i] = opt.flat ? 1 : 0; o.rest[i] = opt.rest != null ? opt.rest : -1; o.hold[i] = 0;
      return i;
    },
    imm(shape, cell, x, y, z, sx, sy, sz, rx, ry, rz, c) { const o = SH[shape]; if (o.c >= o.max) return; write(o, o.c++, x, y, z, rx, ry, rz, sx, sy, sz, cell, cR(c), cG(c), cB(c)); },
    shell(kind, p) { let b = live[0]; for (const l of live) { if (!l.on) { b = l; break; } if (l.t / l.life > b.t / b.life) b = l; } b.on = true; b.kind = kind; b.x = b.y = b.z = 0; b.f = 0; b.r0 = 1; b.r1 = 1; b.h0 = 1; b.h1 = 1; b.top = 1; b.a = 0.8; b.add = 0.5; b.life = 0.5; b.e = null; b.fin = 0; b.delay = 0; Object.assign(b, p); b.t = -b.delay; return b; },
    immShell(kind, x, y, z, f, r, h, top, c, a, k, add) {
      const G = kind === 'dome' ? DOME : TUBE; if (G.n >= CAPS) return; const o = G.n++ * 4, [A, B, C, D] = G.at.map(q => q.array);
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = f; B[o] = r; B[o + 1] = h; B[o + 2] = r; B[o + 3] = top; C[o] = cR(c); C[o + 1] = cG(c); C[o + 2] = cB(c); C[o + 3] = a; D[o] = KIND[kind]; D[o + 1] = k; D[o + 2] = clock; D[o + 3] = add;
    },
    clear() { for (const o of all) { o.n = o.c = 0; o.m.count = 0; } for (const l of live) l.on = false; },
    step(dt) {
      clock += dt; DOME.n = TUBE.n = 0;
      for (const o of all) {
        let w = 0, i = 0; const A = o.arr, NA = A.length;
        while (i < o.n) {
          const ag = o.age[i] + dt;
          if (ag >= o.life[i]) { const j = --o.n; if (i !== j) for (let k = 0; k < NA; k++) A[k][i] = A[k][j]; continue; }
          o.age[i] = ag; if (ag < 0) { i++; continue; }
          const lo = o.rest[i] >= 0 ? o.rest[i] : o.flat[i] ? 0.05 : Math.min(o.sx[i], o.sy[i], o.sz[i]) * 0.4;
          if (!o.hold[i]) {
            if (o.drag[i]) { const k = Math.max(0, 1 - o.drag[i] * dt); o.vx[i] *= k; o.vz[i] *= k; if (o.flat[i] || o.vy[i] > 0) o.vy[i] *= k; }
            o.vy[i] += o.grav[i] * dt; o.x[i] += o.vx[i] * dt; o.y[i] += o.vy[i] * dt; o.z[i] += o.vz[i] * dt;
            if (o.flat[i]) { o.x[i] += Math.sin(ag * 7 + o.wx[i]) * dt * 0.7; }
            o.rx[i] += o.wx[i] * dt; o.ry[i] += o.wy[i] * dt; o.rz[i] += o.wz[i] * dt;
            if (o.y[i] < lo && o.vy[i] < 0) {
              o.y[i] = lo;
              if (o.flat[i] || o.vy[i] > -1.6) { o.hold[i] = 1; if (o.flat[i]) { o.rx[i] = -Math.PI / 2 + (Math.random() - 0.5) * 0.24; o.rz[i] = 0; } }
              else { o.vy[i] *= -o.bnc[i]; o.vx[i] *= 0.6; o.vz[i] *= 0.6; o.wx[i] *= 0.6; o.wy[i] *= 0.6; o.wz[i] *= 0.6; if (!o.bnc[i]) o.hold[i] = 1; }
            }
          }
          const t = ag / o.life[i], q = t > 0.82 ? (1 - t) / 0.18 : 1;
          write(o, w++, o.x[i], o.y[i], o.z[i], o.rx[i], o.ry[i], o.rz[i], o.sx[i] * q, o.sy[i] * q, o.sz[i] * q, o.cl[i], o.r[i], o.g[i], o.b[i]); i++;
        }
        o.c = w;
      }
      for (const b of live) {
        if (!b.on) continue; b.t += dt; if (b.t >= b.life) { b.on = false; continue; } if (b.t < 0) continue;
        const t = b.t / b.life, e = 1 - (1 - t) * (1 - t) * (1 - t), k = (b.fin && t < b.fin ? t / b.fin : 1) * Math.min(1, (1 - t) / 0.6);
        api.immShell(b.kind, b.e ? b.e.x : b.x, b.y, b.e ? b.e.z : b.z, b.f, b.r0 + (b.r1 - b.r0) * e, b.h0 + (b.h1 - b.h0) * e, b.top, b.c, b.a, k, b.add);
      }
    },
    upload() {
      if (warm > 0) { warm--; for (const o of all) if (!o.c) { write(o, 0, 0, -50, 0, 0, 0, 0, 1e-4, 1e-4, 1e-4, SP.white, 1, 1, 1); o.c = 1; } }   // compile the shaders at load, not in the first fight
      for (const o of all) { o.m.count = o.c; o.m.visible = o.c > 0; if (!o.c) continue; const m = o.m.instanceMatrix, c = o.m.instanceColor; m.clearUpdateRanges(); m.addUpdateRange(0, o.c * 16); m.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, o.c * 3); c.needsUpdate = true; o.cell.clearUpdateRanges(); o.cell.addUpdateRange(0, o.c); o.cell.needsUpdate = true; }
      for (const G of [DOME, TUBE]) { G.g.instanceCount = G.n; G.m.visible = G.n > 0; if (G.n) for (const a of G.at) { a.clearUpdateRanges(); a.addUpdateRange(0, G.n * 4); a.needsUpdate = true; } }
    },
  };
  return api;
}
