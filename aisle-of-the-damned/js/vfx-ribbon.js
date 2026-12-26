// Aisle of the Damned VFX: ribbons. Blade smears, ropes, receipts, red tape, ink strokes, music staves and the trails
// behind things in flight, all in ONE dynamic mesh (one draw call; nothing at all is drawn when nothing is live).
// A ribbon is a strip of paired points built on the CPU each frame and painted by the shader according to its style.
//   R.arc({...})    a swing round a point, its head sweeping from a0 to a1 and its tail following
//   R.path({...})   a strip between two ends (fixed points or live entities), with sag, a wave and a throw time
//   R.coil(...)     immediate: a band wound round a body            R.trail(...)  immediate: through a list of points
import * as THREE from 'three';
import { cR, cG, cB, POOL_U } from './vfx-pool.js';
import { LAND_U, LAND_GLSL } from './land-lift.js';

export const RS = { smear: 0, rope: 1, velvet: 2, receipt: 3, tape: 4, caution: 5, ink: 6, energy: 7, stave: 8, smoke: 9, goo: 10, print: 11, chain: 12, cut: 13, steel: 14 };
const VERT = /* glsl */`${LAND_GLSL}
attribute vec4 aUv;   // along 0..1, across -1..1, metres along, style
attribute vec4 aCol;  // colour, opacity
attribute vec4 aCol2; // second colour, fade
attribute vec4 aP;    // additive, half width, seed, lit
uniform float uBias;
varying vec4 vUv4; varying vec4 vCol; varying vec4 vCol2; varying vec4 vP;
void main() { vUv4 = aUv; vCol = aCol; vCol2 = aCol2; vP = aP; vec4 mv = viewMatrix * vec4(position.x, position.y + landLift(position.xz), position.z, 1.0); if (projectionMatrix[3][3] > 0.5) mv.z += uBias; else if (mv.z < -0.01) mv.xyz *= 1.0 - min(uBias, -mv.z * 0.5) / -mv.z; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */`
uniform sampler2D uNoise; uniform vec3 uLight; uniform float uAdd;
varying vec4 vUv4; varying vec4 vCol; varying vec4 vCol2; varying vec4 vP;
float bar(float x, float w) { return smoothstep(w, w * 0.6, abs(x)); }
void main() {
  float u = vUv4.x, v = vUv4.y, m = vUv4.z, st = floor(vUv4.w + 0.5), av = abs(v), k = vCol2.a, add = vP.x, hw = max(vP.y, 0.01), lit = vP.w;
  vec3 c = vCol.rgb, c2 = vCol2.rgb; float a = 1.0;
  vec3 INK = c * vec3(0.16, 0.1, 0.2);
  float rim = smoothstep(0.98, 0.84, av);
  if (st < 0.5 || st > 13.5) {            // smear (14: steel, a hard bright edge)
    float n = texture2D(uNoise, vec2(u * 0.55 + vP.z * 5.0, v * 0.55 + vP.z)).r, s = texture2D(uNoise, vec2(u * 0.16 + vP.z, v * 1.7)).r;
    float edge = smoothstep(0.52, 0.94, v), dark = smoothstep(-0.98, -0.5, v);
    c = mix(INK, vCol.rgb, smoothstep(-0.55, 0.25, v + (s - 0.5) * 0.9)); c = mix(c, c2 * 1.35, edge * smoothstep(0.1, 0.7, u));
    c = mix(c, INK, smoothstep(0.955, 0.99, v));
    a = dark * smoothstep(0.0, 0.32, u + (n - 0.5) * 0.35) * smoothstep(0.02, 0.2, s + u * 0.8 + edge * 0.6 - 0.3);
    a *= smoothstep(0.0, 0.3, n + k * 1.3 - 0.42 + edge * 0.15);
  } else if (st < 2.5) {                  // rope, velvet rope
    float tw = fract(m / (hw * 2.6) + v * 0.42), g = smoothstep(0.0, 0.16, tw) * smoothstep(1.0, 0.72, tw), round = 1.0 - v * v;
    float shade = 0.35 + 0.65 * round * (0.72 - 0.4 * v);
    if (st < 1.5) c = mix(c * vec3(0.34, 0.24, 0.24), mix(c, c2, 0.5 * max(0.0, -v) + 0.2), g) * (0.55 + shade * 0.75);
    else { float f = texture2D(uNoise, vec2(m * 0.6, v * 0.4 + 0.5)).r; c = mix(c * vec3(0.24, 0.1, 0.22), c, shade) + c2 * pow(round, 3.0) * smoothstep(0.1, -0.5, v) * 0.35 * (0.6 + f); }
    c = mix(INK, c, rim); a = 1.0;
  } else if (st < 3.5) {                  // a till receipt: lines of print, a torn edge
    float line = step(0.62, fract(m * 6.0)) * step(av, 0.78), row = floor(m * 6.0), w = fract(sin(row * 12.9) * 43758.5);
    float ink = line * (step(v, -0.72 + w * 0.95) + step(0.45, v)) * step(0.12, fract(v * 9.0 + w * 3.0));
    c = mix(vec3(1.0, 0.975, 0.9), vec3(0.2, 0.17, 0.32), min(1.0, ink) * 0.85); c = mix(c, vec3(0.78, 0.06, 0.1), step(0.94, fract(m * 0.55)) * step(av, 0.8));
    c *= 0.82 + 0.18 * cos(m * 5.0 + vP.z * 6.0); c = mix(INK, c, smoothstep(0.99, 0.88, av));
  } else if (st < 5.5) {                  // red tape; caution tape
    if (st < 4.5) { float s = step(0.86, fract(m * 1.4)); c = mix(c, c2, bar(v, 0.16) * 0.75) * (0.86 + 0.14 * cos(m * 6.0)); c = mix(c, vec3(1.0, 0.93, 0.86), s * step(av, 0.7) * 0.8); }
    else c = mix(vec3(1.0, 0.72, 0.02), vec3(0.03, 0.02, 0.05), step(0.5, fract(m * 1.3 + v * 0.45))) ;
    c *= 0.9 - 0.22 * v; c = mix(INK, c, rim);
  } else if (st < 6.5) {                  // a brush of ink: solid at the start of the stroke, dry at its end
    float n = texture2D(uNoise, vec2(m * 0.12 + vP.z, v * 0.9 + vP.z * 3.0)).r, dry = smoothstep(0.45, 0.0, u);
    a = smoothstep(1.0, 0.8, av + (n - 0.5) * 0.35) * smoothstep(0.0, 0.18, n - dry * 0.55 + 0.12); c = mix(c * 0.45, c, smoothstep(0.2, 0.75, n)); c = mix(c, c2, smoothstep(0.45, 0.1, abs(v + 0.35)) * 0.35 * n);
    a *= smoothstep(0.0, 0.25, n + k * 1.3 - 0.5);
  } else if (st < 7.5) {                  // energy
    float n = texture2D(uNoise, vec2(m * 0.3 - u * 1.2, v * 0.3 + vP.z)).r, core = smoothstep(0.5, 0.0, av + (n - 0.5) * 0.5);
    c = mix(c, c2, core); a = smoothstep(1.0, 0.25, av + (n - 0.5) * 0.4) * (0.45 + 0.55 * core) * smoothstep(0.0, 0.35, u);
  } else if (st < 8.5) {                  // a music stave: five lines on a breath of colour
    float y = (v * 0.5 + 0.5) * 6.0, l = smoothstep(0.2, 0.09, abs(fract(y + 0.5) - 0.5)) * step(0.6, y) * step(y, 5.4), br = smoothstep(0.03, 0.015, abs(fract(m * 0.5) - 0.5));
    a = max(max(l, br * step(av, 0.68)), 0.2 * smoothstep(1.0, 0.3, av)); c = mix(c * 0.8, c2, max(l, br)); a *= smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.88, u);
  } else if (st < 9.5) {                  // smoke or dust
    float n = texture2D(uNoise, vec2(m * 0.16 + vP.z, v * 0.35 + vP.z * 2.0)).r; a = smoothstep(1.0, 0.1, av + (n - 0.5)) * smoothstep(0.0, 0.5, u); c = mix(c * vec3(0.5, 0.45, 0.6), c, n * 0.6 + 0.4 - v * 0.3); a *= smoothstep(0.0, 0.4, n + k * 1.4 - 0.5);
  } else if (st < 10.5) {                 // a strand of goo or jam: wet
    float round = 1.0 - v * v; c = mix(c * vec3(0.4, 0.3, 0.42), c, round); c += vec3(0.8) * smoothstep(0.16, 0.05, abs(v + 0.42)); c = mix(INK, c, rim); a = smoothstep(1.0, 0.92, av);
  } else if (st < 11.5) {                 // the fine print: rows of tiny words on a scrap of colour
    float y = (v * 0.5 + 0.5) * 3.0, row = floor(y), x = m * 5.0 + row * 1.7, w = fract(sin(floor(x) * 12.9 + row * 78.2) * 43758.5), word = step(fract(x), 0.45 + 0.45 * w) * smoothstep(0.42, 0.3, abs(fract(y) - 0.5)) * step(0.25, fract(x * 5.0));
    c = mix(c * 0.3, c2, word); a = max(word, 0.6 * smoothstep(1.0, 0.86, av)) * smoothstep(0.0, 0.25, u);
  } else if (st < 12.5) {                 // chain links
    float x = fract(m / (hw * 3.4)) - 0.5, q = length(vec2(x * 2.1, v)), flat1 = step(fract(m / (hw * 6.8)), 0.5), ringL = smoothstep(0.18, 0.1, abs(q - 0.74)), side = bar(v, 0.26) * step(abs(x), 0.48);
    float s = max(ringL, side * flat1); c = mix(c * vec3(0.3, 0.3, 0.4), c, s) * (0.8 - 0.45 * v); c += c2 * 0.3 * smoothstep(0.1, 0.0, abs(v + 0.6)) * s; a = smoothstep(0.1, 0.4, s);
  } else {                                // the dashed line round a coupon
    a = step(fract(m * 2.4), 0.6) * smoothstep(1.0, 0.7, av); c = mix(c, c2, 1.0 - av);
  }
  a *= vCol.a * (st > 0.5 && st < 13.5 ? k : min(1.0, k * 3.0));
  if (a < 0.004) discard;
  c *= mix(vec3(1.0), uLight, lit * (1.0 - add));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a * mix(1.0, uAdd, add), a * (1.0 - add));
}`;
const SEG = 34, CAP = 72, MAXV = (CAP + 40) * (SEG + 1) * 2;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v), ease = t => 1 - (1 - t) * (1 - t) * (1 - t);
const LIT = [0.35, 1, 0.9, 1, 1, 1, 0.8, 0, 0, 1, 0.9, 0.2, 1, 0.2, 0.35];

export function createRibbons({ order = 8 } = {}) {
  const geo = new THREE.BufferGeometry(), at = (n, name) => { const a = new THREE.BufferAttribute(new Float32Array(MAXV * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const A = [at(3, 'position'), at(4, 'aUv'), at(4, 'aCol'), at(4, 'aCol2'), at(4, 'aP')], [P, UV, C, C2, Q] = A.map(a => a.array);
  const idx = new THREE.BufferAttribute(new Uint16Array(MAXV * 3), 1); idx.setUsage(THREE.DynamicDrawUsage); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uBias: { value: 0.9 }, ...POOL_U, ...LAND_U }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.name = 'vfx-ribbons'; mesh.raycast = () => {}; geo.setDrawRange(0, 0);
  const pool = []; for (let i = 0; i < CAP; i++) pool.push({ on: false });
  let nv = 0, ni = 0, first = false, vx = 0, vy = 0, vz = 1, lens = false, ex = 0, ey = 0, ez = 0, len = 0, lx = 0, ly = 0, lz = 0;
  const S = { st: 0, r: 1, g: 1, b: 1, a: 1, r2: 1, g2: 1, b2: 1, k: 1, add: 0, hw: 1, seed: 0, lit: 0 };
  const style = (st, c, c2, a, k, add, hw, seed) => { S.st = st; S.r = cR(c); S.g = cG(c); S.b = cB(c); S.r2 = cR(c2); S.g2 = cG(c2); S.b2 = cB(c2); S.a = a; S.k = k; S.add = add; S.hw = hw; S.seed = seed; S.lit = LIT[st]; first = true; len = 0; };
  // one pair of points: a centre and the half-width vector
  function put(x, y, z, sx, sy, sz, u) {
    if (nv + 2 > MAXV) return;
    if (!first) len += Math.hypot(x - lx, y - ly, z - lz);
    lx = x; ly = y; lz = z;
    for (let q = -1; q < 2; q += 2) {
      const p = nv * 3, o = nv * 4;
      P[p] = x + sx * q; P[p + 1] = y + sy * q; P[p + 2] = z + sz * q;
      UV[o] = u; UV[o + 1] = q; UV[o + 2] = len; UV[o + 3] = S.st;
      C[o] = S.r; C[o + 1] = S.g; C[o + 2] = S.b; C[o + 3] = S.a; C2[o] = S.r2; C2[o + 1] = S.g2; C2[o + 2] = S.b2; C2[o + 3] = S.k;
      Q[o] = S.add; Q[o + 1] = S.hw; Q[o + 2] = S.seed; Q[o + 3] = S.lit; nv++;
    }
    if (!first) { const b = nv - 4, I = idx.array; I[ni++] = b; I[ni++] = b + 1; I[ni++] = b + 2; I[ni++] = b + 2; I[ni++] = b + 1; I[ni++] = b + 3; }
    first = false;
  }
  // a point of a camera-facing strip: (dx, dy, dz) is its direction
  function putB(x, y, z, dx, dy, dz, w, u) { if (lens) { vx = ex - x; vy = ey - y; vz = ez - z; } let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const l = Math.hypot(sx, sy, sz) || 1; put(x, y, z, sx / l * w, sy / l * w, sz / l * w, u); }
  function slot() { let b = pool[0]; for (let i = 0; i < CAP; i++) { const p = pool[i]; if (!p.on) { b = p; break; } if (p.t / p.life > b.t / b.life) b = p; } for (const k in b) if (k !== 'on') b[k] = undefined; b.on = true; b.t = 0; b.seed = Math.random(); return b; }

  const api = {
    mesh, stats: () => { let n = 0; for (const p of pool) if (p.on) n++; return { live: n, verts: nv }; },
    clear() { for (const p of pool) p.on = false; nv = ni = 0; geo.setDrawRange(0, 0); },
    // a swing: centre (or entity e it rides on), facing f, from angle a0 to a1 (0 = straight ahead, + = to the right),
    // rolled about the facing (0 flat, PI/2 upright), between radii r0 and r1; `sw` = the share of its life the head needs
    arc(o) { const b = slot(); b.kind = 0; b.st = RS.smear; b.c2 = 0xffffff; b.a = 1; b.add = 0; b.life = 0.3; b.sw = 0.42; b.roll = 0; b.y = 1; b.rise = 0; b.delay = 0; Object.assign(b, o); b.t = -b.delay; return b; },
    // a strip from (x0,y0,z0) or entity A to (x1,y1,z1) or entity B; `out` = seconds for the end to fly out
    path(o) { const b = slot(); b.kind = 1; b.st = RS.rope; b.c2 = 0xffffff; b.a = 1; b.add = 0; b.life = 0.5; b.w = 0.08; b.sag = 0; b.wave = 0; b.out = 0; b.y0 = 1; b.y1 = 1; b.delay = 0; b.fade = 0.35; Object.assign(b, o); b.t = -b.delay; return b; },
    begin(camera) { nv = ni = 0; const e = camera.matrixWorld.elements; vx = e[8]; vy = e[9]; vz = e[10]; lens = !camera.isOrthographicCamera; ex = e[12]; ey = e[13]; ez = e[14]; },
    strand(x0, y0, z0, x1, y1, z1, w, st, c, c2, a, k, add = 0, sag = 0, wave = 0, ph = 0, seed = 0, n = wave ? 28 : 14) {
      style(st, c, c2, a, k, add, w, seed);
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l; let ox = 0, oy = 0, oz = 0;
      const at = u => { const s = Math.sin(u * Math.PI), q = wave * Math.sin(u * 9 + ph) * s; ox = x0 + dx * u + px * q; oy = y0 + dy * u - sag * 4 * u * (1 - u); oz = z0 + dz * u + pz * q; };
      for (let i = 0; i <= n; i++) { const u = i / n; at(Math.max(0, u - 0.04)); const ax = ox, ay = oy, az = oz; at(Math.min(1, u + 0.04)); const bx = ox - ax, by = oy - ay, bz = oz - az; at(u); putB(ox, oy, oz, bx, by, bz, w, u); }
    },
    // a band wound round a body: `turns` from height y0 to y1; upright = the strip stands up (tape, rope), like a belt
    coil(x, z, y0, y1, r, turns, w, st, c, c2, a, k, ph = 0, add = 0, r1 = r, seed = 0) {
      style(st, c, c2, a, k, add, w, seed); const n = Math.min(44, Math.ceil(turns * 14));
      for (let i = 0; i <= n; i++) { const u = i / n, t = ph + u * turns * Math.PI * 2, q = r + (r1 - r) * u, cs = Math.cos(t), sn = Math.sin(t); put(x + cs * q, y0 + (y1 - y0) * u, z + sn * q, cs * w * 0.25, w, sn * w * 0.25, u); }
    },
    // through `n` points [x,y,z,...] (oldest first), thin at the old end
    trail(pts, n, w, st, c, c2, a, k, add = 0, taper = 1, seed = 0) {
      if (n < 2) return; style(st, c, c2, a, k, add, w, seed);
      // a smooth curve through the points (Catmull-Rom, three steps a piece): a homing trail has no corners
      const m = (n - 1) * 3;
      for (let i = 0; i <= m; i++) {
        const s = Math.min(n - 2, Math.floor(i / 3)), f = i / 3 - s, f2 = f * f, f3 = f2 * f, u = i / m, a0 = Math.max(0, s - 1) * 3, a1 = s * 3, a2 = a1 + 3, a3 = Math.min(n - 1, s + 2) * 3;
        const k0 = (-f3 + 2 * f2 - f) / 2, k1 = (3 * f3 - 5 * f2 + 2) / 2, k2 = (-3 * f3 + 4 * f2 + f) / 2, k3 = (f3 - f2) / 2, d0 = (-3 * f2 + 4 * f - 1) / 2, d1 = (9 * f2 - 10 * f) / 2, d2 = (-9 * f2 + 8 * f + 1) / 2, d3 = (3 * f2 - 2 * f) / 2;
        putB(pts[a0] * k0 + pts[a1] * k1 + pts[a2] * k2 + pts[a3] * k3, pts[a0 + 1] * k0 + pts[a1 + 1] * k1 + pts[a2 + 1] * k2 + pts[a3 + 1] * k3, pts[a0 + 2] * k0 + pts[a1 + 2] * k1 + pts[a2 + 2] * k2 + pts[a3 + 2] * k3,
          pts[a0] * d0 + pts[a1] * d1 + pts[a2] * d2 + pts[a3] * d3, pts[a0 + 1] * d0 + pts[a1 + 1] * d1 + pts[a2 + 1] * d2 + pts[a3 + 1] * d3, pts[a0 + 2] * d0 + pts[a1 + 2] * d1 + pts[a2 + 2] * d2 + pts[a3 + 2] * d3 + 1e-5, w * (1 - taper + taper * u), u);
      }
    },
    step(dt) {
      for (let i = 0; i < CAP; i++) {
        const b = pool[i]; if (!b.on) continue;
        b.t += dt; if (b.t >= b.life) { b.on = false; continue; } if (b.t < 0) continue;
        const t = b.t / b.life;
        if (b.kind === 0) {
          const e = b.e, x = e ? e.x + (b.ox || 0) : b.x, z = e ? e.z + (b.oz || 0) : b.z, y = b.y + b.rise * t, hd = ease(clamp01(t / b.sw)), tl = ease(clamp01((t - b.sw * 0.55) / (1 - b.sw * 0.5))) * 0.94;
          const k = 1 - clamp01((t - 0.5) / 0.5), A1 = b.a0 + (b.a1 - b.a0) * hd, Q0 = b.a0 + (b.a1 - b.a0) * tl, A0 = b.len && Math.abs(A1 - Q0) > b.len ? A1 - Math.sign(b.a1 - b.a0) * b.len : Q0, fs = Math.sin(b.f), fc = Math.cos(b.f), cr = Math.cos(b.roll), sr = Math.sin(b.roll);
          style(b.st, b.c, b.c2, b.a, k, b.add, (b.r1 - b.r0) / 2, b.seed);
          const n = Math.max(8, Math.min(SEG, Math.ceil(Math.abs(A1 - A0) * 8))), thin = Math.min(1, Math.abs(A1 - A0) * b.r1 / ((b.r1 - b.r0) * 2.4)), grow = 1 + (b.grow || 0) * t;
          for (let s = 0; s <= n; s++) {
            const u = s / n, th = A0 + (A1 - A0) * u, cs = Math.cos(th), sn = Math.sin(th), wd = thin * Math.pow(u, 0.6) * Math.sqrt(1 - 0.97 * Math.pow(u, 7)), ro = b.r1 * grow, ri = ro - (b.r1 - b.r0) * wd, rm = (ro + ri) / 2, rh = (ro - ri) / 2;
            const dx = cs * fs + sn * fc * cr, dy = sn * sr, dz = cs * fc - sn * fs * cr;      // ahead = (fs, fc); right of it = (fc, -fs)
            put(x + dx * rm, y + dy * rm, z + dz * rm, dx * rh, dy * rh, dz * rh, u);
          }
        } else {
          const o = b.out ? clamp01(b.t / b.out) : 1, x0 = b.A ? b.A.x : b.x0, z0 = b.A ? b.A.z : b.z0, x1 = b.B ? b.B.x : b.x1, z1 = b.B ? b.B.z : b.z1, k = 1 - clamp01((t - (1 - b.fade)) / b.fade), eo = b.lin ? o : ease(o);
          if (b.cut) { const h = eo; const q = clamp01((t - 0.3) / 0.7); api.strand(x0 + (x1 - x0) * q, b.y0 + (b.y1 - b.y0) * q, z0 + (z1 - z0) * q, x0 + (x1 - x0) * h, b.y0 + (b.y1 - b.y0) * h, z0 + (z1 - z0) * h, b.w, b.st, b.c, b.c2, b.a, k, b.add, b.sag, b.wave, b.t * 9, b.seed); }
          else api.strand(x0, b.y0, z0, x0 + (x1 - x0) * eo, b.y0 + (b.y1 - b.y0) * eo + (b.fall || 0) * t * t, z0 + (z1 - z0) * eo, b.w, b.st, b.c, b.c2, b.a, k, b.add, b.sag * (0.4 + 0.6 * t), b.wave * (1 - 0.7 * t), b.t * 14, b.seed);
        }
      }
    },
    upload() {
      geo.setDrawRange(0, ni); mesh.visible = ni > 0; if (!ni) return;
      for (const a of A) { a.clearUpdateRanges(); a.addUpdateRange(0, nv * a.itemSize); a.needsUpdate = true; }
      idx.clearUpdateRanges(); idx.addUpdateRange(0, ni); idx.needsUpdate = true;
    },
  };
  return api;
}
