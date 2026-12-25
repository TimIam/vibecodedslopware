// The mountains around Frostfang Fjord: a real eroded height field (tools/frostfang-bake.mjs) drawn as one polar mesh,
// shaded per pixel (rock, snow that only lies where it could lie, avalanche gullies, treeline, aerial haze), with a
// sun shadow marched once over the height field, and a forest of far pines on the lower slopes.
import * as THREE from 'three';
import { noise2, rng, smooth, clamp } from '../../core/util.js';

const N = 800, S = 1900, CELL = 2 * S / (N - 1);
let cached = null;
async function loadField() {
  if (cached) return cached;
  const res = await fetch(new URL('../../../assets/frostfang/peaks.bin', import.meta.url));
  if (!res.ok) throw new Error('peaks.bin ' + res.status);
  const b = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const n2 = N * N, h = new Float32Array(n2);
  for (let j = 0; j < N; j++) { let q = 0; for (let i = 0; i < N; i++) { const o = j * N + i, z = b[o] | b[o + n2] << 8; q = (q + ((z >> 1) ^ -(z & 1))) & 65535; h[o] = q * 0.05 - 40; } }
  // wide blur for ambient occlusion
  const box = (src, r) => { const t = new Float32Array(n2), d = new Float32Array(n2), w = 1 / (2 * r + 1);
    for (let j = 0; j < N; j++) { let s = 0; const o = j * N; for (let i = -r; i <= r; i++) s += src[o + clamp(i, 0, N - 1)]; for (let i = 0; i < N; i++) { t[o + i] = s * w; s += src[o + Math.min(N - 1, i + r + 1)] - src[o + Math.max(0, i - r)]; } }
    for (let i = 0; i < N; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[clamp(j, 0, N - 1) * N + i]; for (let j = 0; j < N; j++) { d[j * N + i] = s * w; s += t[Math.min(N - 1, j + r + 1) * N + i] - t[Math.max(0, j - r) * N + i]; } }
    return d; };
  const wide = box(h, 14), near = box(h, 3), px = new Uint8Array(n2 * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, a = (h[j * N + Math.max(0, i - 1)] - h[j * N + Math.min(N - 1, i + 1)]) / (2 * CELL) * 1.4, c = (h[Math.max(0, j - 1) * N + i] - h[Math.min(N - 1, j + 1) * N + i]) / (2 * CELL) * 1.4, l = 1 / Math.hypot(a, 1, c);
    px[o * 4] = (a * l * 0.5 + 0.5) * 255; px[o * 4 + 1] = (c * l * 0.5 + 0.5) * 255;
    px[o * 4 + 2] = clamp(0.86 + (h[o] - wide[o]) / 190 + (h[o] - near[o]) / 34, 0.25, 1) * 255;
    px[o * 4 + 3] = b[o + 2 * n2];
  }
  const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  Object.assign(tex, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); tex.userData.shared = true;
  return cached = { h, tex };
}
export function sampleField(h, x, z) {
  const u = clamp((x + S) / CELL, 0, N - 1.001), v = clamp((z + S) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i;
  return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + N] * (1 - a) + h[o + N + 1] * a) * b;
}
let noiseTex = null;
function tileNoise() { // r: height, g/b: its slope, a: finer height
  if (noiseTex) return noiseTex;
  const n = 256, f = new Float32Array(n * n), g = new Float32Array(n * n), wrap = (x, y, p) => { // periodic value noise
    const X = x / n * p, Y = y / n * p, xi = Math.floor(X), yi = Math.floor(Y), a = X - xi, b = Y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), q = (i, j) => noise2((i % p) + p * 7.0, (j % p) + p * 3.0);
    return (q(xi, yi) * (1 - u) + q(xi + 1, yi) * u) * (1 - v) + (q(xi, yi + 1) * (1 - u) + q(xi + 1, yi + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x; let s = 0, a = 0.5; for (let p = 6; p < 200; p *= 2) { const w = wrap(x, y, p); s += (p < 30 ? 1 - Math.abs(w * 2 - 1) : w) * a; a *= 0.58; } f[o] = s / 1.15; g[o] = wrap(x, y, 40) * 0.6 + wrap(x, y, 97) * 0.4; }
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x, dx = f[y * n + (x + 1) % n] - f[y * n + (x + n - 1) % n], dy = f[((y + 1) % n) * n + x] - f[((y + n - 1) % n) * n + x]; px[o * 4] = clamp(f[o]) * 255; px[o * 4 + 1] = clamp(0.5 - dx * 3) * 255; px[o * 4 + 2] = clamp(0.5 - dy * 3) * 255; px[o * 4 + 3] = g[o] * 255; }
  noiseTex = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  Object.assign(noiseTex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true }); noiseTex.userData.shared = true;
  return noiseTex;
}
const HAZE = /* glsl */`
  { vec3 hv = vHW - cameraPosition; float hd = length(hv); hv /= hd;
    float hk = hd * uHazeK, low = exp(-max(vHW.y, 0.0) / 95.0);
    float hf = 1.0 - exp(-hk * (0.62 + 1.15 * low) - hk * hk * 0.12 * low);
    vec3 hc = hlsHorizon(vec3(hv.x, max(hv.y, 0.0) * 0.5, hv.z));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hc, clamp(hf, 0.0, 1.0)); }`;

export async function createMountains(ctx) {
  const { h, tex } = await loadField(), group = new THREE.Group(); group.name = 'mountains';
  const shPx = new Uint8Array(N * N).fill(255), shade = new THREE.DataTexture(shPx, N, N, THREE.RedFormat);
  Object.assign(shade, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const fogGLSL = typeof ctx.sky?.fogGLSL === 'string' ? ctx.sky.fogGLSL : 'vec3 hlsHorizon(vec3 d){ return uHaze; }';
  const U = { uField: { value: tex }, uShade: { value: shade }, uNoise: { value: tileNoise() }, uHaze: { value: new THREE.Color(0xa9c0d6) }, uHazeK: { value: 1 / 2500 } };
  const common = (mat, frag) => { mat.fog = false; mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, ctx.sky?.fogUniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 hw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        hw = instanceMatrix * hw;
      #endif
      vHW = (modelMatrix * hw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vHW; uniform sampler2D uField, uShade, uNoise; uniform vec3 uHaze; uniform float uHazeK;
      ${fogGLSL}
      float sunVis;`).replace('#include <fog_fragment>', HAZE)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= sunVis; reflectedLight.directSpecular *= sunVis;');
    frag(sh);
  }; return mat; };

  const mat = common(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 fuv = (vHW.xz + ${S.toFixed(1)}) / ${(2 * S).toFixed(1)} * ${((N - 1) / N).toFixed(6)} + ${(0.5 / N).toFixed(6)};
      vec4 fld = texture2D(uField, fuv); sunVis = texture2D(uShade, fuv).r;
      vec3 gN; gN.xz = fld.xy * 2.0 - 1.0; gN.y = sqrt(max(0.02, 1.0 - dot(gN.xz, gN.xz)));
      float mdist = length(vHW - cameraPosition), fine = exp(-mdist / 1500.0);
      // detail: projected from above on gentle ground, from the side on walls
      float sx = smoothstep(0.4, 0.6, abs(gN.x) / (abs(gN.x) + abs(gN.z) + 1e-4)); vec2 sA = vHW.xy, sB = vHW.zy + vec2(173.0, 0.0);
      #define SIDE(k, o) mix(texture2D(uNoise, sA * (k) + (o)), texture2D(uNoise, sB * (k) + (o)), sx)
      float wall = smoothstep(0.86, 0.6, gN.y);
      vec4 n1 = mix(texture2D(uNoise, vHW.xz / 310.0), SIDE(vec2(1.0, 0.62) / 260.0, 0.0), wall);
      vec4 n2 = mix(texture2D(uNoise, vHW.xz / 71.0 + 0.3), SIDE(vec2(1.0, 0.55) / 58.0, 0.3), wall);
      vec4 n3 = mix(texture2D(uNoise, vHW.xz / 19.0 + 0.7), SIDE(vec2(1.0, 0.6) / 15.0, 0.7), wall);
      vec4 cr = SIDE(vec2(1.0, 0.22) / 44.0, n2.rg * 0.12); vec4 n4 = mix(texture2D(uNoise, vHW.xz / 6.3), SIDE(vec2(1.0 / 6.3), 0.0), wall);
      vec4 c2 = SIDE(vec2(1.0, 0.36) / 190.0, n1.rg * 0.1 + 0.4); float ch2 = smoothstep(0.46, 0.22, c2.r) * wall;
      float close = exp(-mdist / 420.0), chute = smoothstep(0.5, 0.2, cr.r) * wall;
      vec2 gd = (n1.gb - 0.5) * 1.0 + (n2.gb - 0.5) * 0.9 * (0.4 + 0.6 * fine) + (n3.gb - 0.5) * 0.8 * fine + (n4.gb - 0.5) * 0.9 * close + (cr.gb - 0.5) * vec2(1.5, 0.3) * wall + (c2.gb - 0.5) * vec2(2.0, 0.7) * wall + (n1.gb - 0.5) * 0.9 * wall;
      vec3 dN = mix(vec3(gd.x, 0.0, gd.y), mix(vec3(gd.x, gd.y, 0.0), vec3(0.0, gd.y, gd.x), sx), wall);
      float ny = gN.y + dN.y * 0.5 + (n1.r - 0.55) * 0.3 + (n2.r - 0.55) * 0.26 + (n3.a - 0.5) * 0.12 * fine;
      float gully = smoothstep(0.42, 0.8, fld.a), alt = vHW.y;
      float line = mix(0.72, 0.55, smoothstep(10.0, 220.0, alt)) - gully * 0.14 - chute * 0.14 - ch2 * 0.2 + (c2.a - 0.5) * 0.06;
      float snow = smoothstep(line - 0.035, line + 0.045, ny);
      snow *= smoothstep(1.2, 5.0, alt + (n2.r - 0.5) * 8.0);
      float strata = sin((alt + (n1.r - 0.5) * 60.0 + vHW.x * 0.22) * 0.34) * 0.5 + 0.5;
      vec3 rock = mix(vec3(0.030, 0.034, 0.042), vec3(0.115, 0.112, 0.112), n2.r * 0.75 + n3.r * 0.35 * fine);
      rock *= (0.78 + 0.34 * strata) * mix(1.0, (0.45 + 0.8 * cr.r) * (0.6 + 0.7 * c2.r), wall) * mix(1.0, 0.6 + 0.75 * n4.r, close); rock = mix(rock, vec3(0.13, 0.105, 0.085), smoothstep(0.62, 0.85, n1.a) * 0.45);
      rock = mix(rock, vec3(0.028, 0.034, 0.024), smoothstep(150.0, 20.0, alt + n1.r * 70.0) * 0.7 * smoothstep(0.45, 0.75, gN.y));
      rock = mix(rock, vec3(0.30, 0.34, 0.40), smoothstep(line - 0.24, line - 0.02, ny) * 0.3); // rime in the cracks
      rock *= mix(0.45, 1.0, smoothstep(0.5, 5.0, alt + n3.r * 3.0));
      vec3 sn = mix(vec3(0.80, 0.85, 0.92), vec3(0.93, 0.94, 0.95), n1.r); sn *= 0.93 + 0.1 * n2.a;
      diffuseColor.rgb = mix(rock, sn, snow) * mix(0.55, 1.0, fld.b);
      vec3 pN = normalize(gN + dN * mix(1.15, 0.34, snow));`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(pN, 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.72, snow);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(0.45, 1.0, fld.b);');
  });

  // polar mesh in eight sectors: triangles stay about the same size on screen from the middle of the fjord
  const SEC = 8, A = 100, RINGS = 210, r0 = 150, r1 = 2350, lim = S - 6;
  for (let s = 0; s < SEC; s++) {
    const pos = new Float32Array((A + 1) * (RINGS + 1) * 3), nor = new Float32Array(pos.length), idx = [];
    for (let j = 0; j <= RINGS; j++) { const r = r0 * Math.pow(r1 / r0, j / RINGS); for (let i = 0; i <= A; i++) {
      const a = (s + i / A) / SEC * Math.PI * 2, o = (j * (A + 1) + i) * 3, x = clamp(Math.cos(a) * r, -lim, lim), z = clamp(Math.sin(a) * r, -lim, lim);
      pos[o] = x; pos[o + 1] = sampleField(h, x, z); pos[o + 2] = z; nor[o + 1] = 1; } }
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) < -6) continue; idx.push(a, b, c, b, d, c); }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.name = 'peaks' + s; group.add(m);
  }

  { // far pines: crossed jagged silhouettes, dark below, snow on the shoulders
    const v = [], c = [], nn = [], R = rng(5), tiers = 5;
    for (let p = 0; p < 3; p++) { const ca = Math.cos(p * 1.047), sa = Math.sin(p * 1.047); for (let k = 0; k < tiers; k++) {
      const y0 = 0.08 + k / tiers * 0.86, y1 = Math.min(1, y0 + 0.36), w = 0.2 * (1 - k / tiers) + 0.035, l = w * (0.85 + R() * 0.3), q = w * (0.85 + R() * 0.3);
      for (const [x, y, s] of [[-l, y0, 0.55], [q, y0 - 0.02, 0.42], [0, y1, 0.06]]) { v.push(x * ca, y, x * sa); nn.push(x * ca * 1.5, 0.75, x * sa * 1.5); const e = s > 0.1 ? s : 0.02; c.push(0.018 + e * e * 0.9, 0.032 + e * e * 0.95, 0.03 + e * e * 1.05); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const pm = common(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `sunVis = texture2D(uShade, (vHW.xz + ${S.toFixed(1)}) / ${(2 * S).toFixed(1)}).r;`).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); });
    const secs = Array.from({ length: SEC }, () => []), o3 = new THREE.Object3D();
    for (let k = 0; k < 60000; k++) {
      const a = R() * Math.PI * 2, r = 160 + Math.pow(R(), 1.35) * 1000, x = Math.cos(a) * r, z = Math.sin(a) * r, y = sampleField(h, x, z);
      if (y < 2.5 || y > 210) continue;
      const sl = Math.hypot(sampleField(h, x + 4, z) - sampleField(h, x - 4, z), sampleField(h, x, z + 4) - sampleField(h, x, z - 4)) / 8;
      if (sl > 1.5 || noise2(x / 85 + 9, z / 85) + noise2(x / 24, z / 24) * 0.45 < 0.5 + y / 420 + sl * 0.22) continue;
      const s = Math.floor(a / (Math.PI * 2) * SEC); if (secs[s].length >= 2600) continue;
      const ht = (8 + R() * 9) * (1 - y / 420); o3.position.set(x, y - 0.6, z); o3.rotation.set(0, R() * 6.28, (R() - 0.5) * 0.06); o3.scale.set(ht * (0.85 + R() * 0.4), ht, ht); o3.updateMatrix(); secs[s].push(o3.matrix.clone());
    }
    for (const list of secs) { if (!list.length) continue; const im = new THREE.InstancedMesh(g, pm, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.name = 'farpines'; group.add(im); }
  }

  let shaded = null;
  function castShadow(dir) { // march the height field toward the sun, half resolution, soft edge
    const hz = Math.hypot(dir.x, dir.z) || 1e-3, sx = dir.x / hz, sz = dir.z / hz, slope = Math.max(0.06, dir.y / hz), M = N / 2, lo = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = i * 2, z = j * 2, y0 = h[z * N + x] + 2; let v = 1, st = 3;
      for (let d = st; d < 420; d += st) { const X = Math.round(x + sx * d), Z = Math.round(z + sz * d); if (X < 0 || Z < 0 || X >= N || Z >= N) break; const ray = y0 + d * CELL * slope; if (ray > 910) break; const cl = (ray - h[Z * N + X]) / (d * CELL); if (cl < 0.03) { v = Math.min(v, clamp(cl / 0.06 + 0.5)); if (v <= 0) break; } if (d > 40) st = d > 140 ? 9 : 5; }
      lo[j * M + i] = v; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = Math.min(M - 1, i >> 1), b = Math.min(M - 1, j >> 1), c = Math.min(M - 1, a + (i & 1)), d = Math.min(M - 1, b + (j & 1)); shPx[j * N + i] = 63.75 * (lo[b * M + a] + lo[b * M + c] + lo[d * M + a] + lo[d * M + c]); }
    shade.needsUpdate = true;
  }
  return { group, uniforms: U, update() {
    const sky = ctx.sky, d = sky?.sunDir;
    if (d?.isVector3) { if (!shaded || shaded.distanceTo(d) > 0.06) { shaded = d.clone(); castShadow(d); } }
    if (ctx.scene.fog?.color) U.uHaze.value.copy(ctx.scene.fog.color);
  }, dispose() { shade.dispose(); } };
}
