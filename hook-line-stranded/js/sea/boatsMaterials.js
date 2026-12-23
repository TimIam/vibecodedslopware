// Materials for the boats. Two "uber" materials (wood, metal) cover nearly every solid part, driven per vertex:
//   aCol  rgb   paint colour (painted) or timber/metal tint (bare)
//   aSurf xyzw  paint 0..1, wear 0..1, hull flag 0..1 (gets boot top, antifouling and slime), ao 0..1
// so a whole boat is a handful of draw calls. Everything is generated once and shared.
import * as THREE from 'three';

let noiseTex = null, ropeTex = null, clothTex = null;
const share = o => { o.userData.shared = true; return o; };

function tileNoise(seed) {
  const P = new Float32Array(4096);
  let s = seed; for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; P[i] = s / 4294967296; }
  return (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
    const h = (a, b) => P[(a * 73 + b * 1231 + ((a * b) % 97) * 7) & 4095];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(x0, y0), b = h(x1, y0), c = h(x0, y1), d = h(x1, y1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
}
// R broad mottling, G fine mottling, B timber grain (runs along u), A chips and scratches
function getNoise() {
  if (noiseTex) return noiseTex;
  const N = 512, d = new Uint8Array(N * N * 4), n1 = tileNoise(11), n2 = tileNoise(47), n3 = tileNoise(91);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    const broad = n1(u * 5, v * 5, 5, 5) * 0.5 + n1(u * 11, v * 11, 11, 11) * 0.28 + n1(u * 27, v * 27, 27, 27) * 0.22;
    const fine = n2(u * 32, v * 32, 32, 32) * 0.45 + n2(u * 80, v * 80, 80, 80) * 0.33 + n2(u * 190, v * 190, 190, 190) * 0.22;
    const warp = n3(u * 3, v * 9, 3, 9) * 2.4 + n3(u * 7, v * 5, 7, 5) * 0.7;
    const ring = (v * 13 + warp) % 1, late = Math.pow(ring, 2.6);
    const fib = n3(u * 9, v * 210, 9, 210) * 0.6 + n3(u * 22, v * 128, 22, 128) * 0.4;
    const pore = Math.max(0, n2(u * 26, v * 250, 26, 250) - 0.72) * 2.6;
    const grain = 0.80 - late * 0.32 - (fib - 0.5) * 0.42 - pore * 0.45;
    const chip = n1(u * 17, v * 23, 17, 23) * 0.42 + n2(u * 47, v * 61, 47, 61) * 0.33 + n3(u * 24, v * 150, 24, 150) * 0.25;
    d[i] = broad * 255; d[i + 1] = fine * 255; d[i + 2] = Math.max(0, Math.min(1, grain)) * 255; d[i + 3] = chip * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return noiseTex = share(t);
}
// height (R) and colour value (G) of a three strand laid rope; u along, v once round
function getRope() {
  if (ropeTex) return ropeTex;
  const W = 128, H = 128, d = new Uint8Array(W * H * 4), n = tileNoise(5);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, i = (y * W + x) * 4, ph = ((u + v) * 3) % 1, h = Math.sqrt(Math.max(0, 1 - (ph * 2 - 1) ** 2));
    const yarn = 0.5 + 0.5 * Math.sin((u * 2 - v) * Math.PI * 2 * 7), f = n(u * 60, v * 60, 60, 60);
    d[i] = (h * 0.8 + yarn * 0.12 + f * 0.08) * 255; d[i + 1] = (0.28 + h * 0.52 + yarn * 0.1 * h + (f - 0.5) * 0.22) * 255; d[i + 2] = d[i + 1]; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return ropeTex = share(t);
}
function getCloth() {
  if (clothTex) return clothTex;
  const N = 256, d = new Uint8Array(N * N * 4), n = tileNoise(71);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4, over = ((x >> 2) + (y >> 2)) & 1;
    const w = over ? Math.sin(((x & 3) + 0.5) / 4 * Math.PI) : Math.sin(((y & 3) + 0.5) / 4 * Math.PI);
    const slub = n(u * 6, v * 128, 6, 128) * 0.5 + n(u * 128, v * 6, 128, 6) * 0.5;
    const blot = n(u * 4, v * 4, 4, 4) * 0.6 + n(u * 13, v * 13, 13, 13) * 0.4;
    d[i] = w * 255; d[i + 1] = slub * 255; d[i + 2] = blot * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return clothTex = share(t);
}

const VERT_HEAD = `#include <common>
attribute vec3 aCol; attribute vec4 aSurf; varying vec3 vCol; varying vec4 vSurf; varying vec2 vGrain; varying vec3 vLocal;`;
const VERT_BODY = `#include <begin_vertex>
vCol = aCol; vSurf = aSurf; vGrain = uv; vLocal = position;`;
const FRAG_HEAD = `#include <common>
varying vec3 vCol; varying vec4 vSurf; varying vec2 vGrain; varying vec3 vLocal;
uniform sampler2D uNoise; uniform vec3 uAnti, uBoot; uniform vec4 uLine; // uLine: waterline y, boot top height, sheer slope, on
float gRough, gMetal, gBump, gAO;
vec3 bumpNormal(vec3 pos, vec3 n, vec2 dH, float face) {
  vec3 sx = normalize(dFdx(pos)), sy = normalize(dFdy(pos)); float sl = max(length(dFdx(pos)), 1e-5), tl = max(length(dFdy(pos)), 1e-5);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * face;
  vec3 g = sign(det) * (dH.x / sl * r1 + dH.y / tl * r2);
  return normalize(abs(det) * n - g);
}`;
const AO = `float ambientOcclusion = gAO;
reflectedLight.indirectDiffuse *= ambientOcclusion; reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.35);
#if defined( USE_ENVMAP ) && defined( STANDARD )
reflectedLight.indirectSpecular *= mix(ambientOcclusion, 1.0, 0.25);
#endif`;

const HULL = `
  float hull = vSurf.z;
  if (hull > 0.5 && uLine.w > 0.5) {
    float wob = (nA.r - 0.5) * 0.035, ly = vLocal.y - uLine.x;
    float boot = smoothstep(-0.004, 0.004, ly) * (1.0 - smoothstep(uLine.y - 0.004, uLine.y + 0.004, ly));
    float below = 1.0 - smoothstep(-0.004, 0.004, ly);
    paintCol = mix(paintCol, uBoot, boot * uLine.z); paintCol = mix(paintCol, uAnti, below);
    float scum = smoothstep(0.20, 0.0, abs(ly + wob * 2.0 - 0.02)) * smoothstep(0.35, 0.7, nB.r * 0.6 + nA.g * 0.5);
    slime = scum * 0.75 + below * 0.25; wetBand = 1.0 - smoothstep(0.03, 0.16, ly + wob);
    streak = smoothstep(0.55, 0.8, texture2D(uNoise, vec2(vLocal.z * 0.55, vLocal.y * 0.05)).g) * smoothstep(1.4, 0.0, ly) * 0.5;
  }`;

const WOOD = `
  vec4 nA = texture2D(uNoise, vGrain * vec2(0.31, 0.37)), nB = texture2D(uNoise, vGrain * vec2(1.3, 1.1) + 0.37), nG = texture2D(uNoise, vGrain * vec2(0.8, 1.7));
  float slime = 0.0, wetBand = 0.0, streak = 0.0; vec3 paintCol = vCol; gAO = abs(vSurf.w);
  ${HULL}
  float grain = nG.b, paint = vSurf.x, wear = vSurf.y;
  vec3 tint = mix(vCol, vec3(0.42, 0.335, 0.25), step(0.01, paint));
  vec3 wood = tint * mix(vec3(0.34, 0.29, 0.25), vec3(1.16, 1.12, 1.06), grain);
  wood = mix(wood, vec3(dot(wood, vec3(0.36, 0.5, 0.14))) * vec3(1.05, 1.03, 0.98), clamp(wear * 0.75 * (0.4 + nA.r), 0.0, 0.85)); // silvered by sun and salt
  wood *= 0.78 + nA.r * 0.45;
  float field = nB.a * 0.62 + nA.a * 0.38 + (0.62 - grain) * 0.22 - (gAO - 0.75) * 0.04;
  float th = mix(0.92, 0.47, clamp(wear, 0.0, 1.0));
  float chipped = smoothstep(th, th + 0.022, field) , lip = smoothstep(th - 0.03, th, field) - chipped;
  float cover = clamp(paint * (1.0 - chipped), 0.0, 1.0);
  float chalk = nA.r * 0.6 + nB.g * 0.4;
  vec3 pc = paintCol * (0.80 + chalk * 0.36); pc = mix(pc, vec3(dot(pc, vec3(0.33))) * 1.12, wear * 0.20 * nA.g);
  pc *= 1.0 - (1.0 - grain) * 0.10 * paint; pc = mix(pc, pc * vec3(0.55, 0.44, 0.33), streak); pc *= 1.0 - lip * 0.35 * paint;
  vec3 alb = mix(wood, pc, cover);
  alb = mix(alb, vec3(0.075, 0.105, 0.045) * (0.6 + nB.g), clamp(slime, 0.0, 0.9)); alb *= mix(1.0, 0.62, wetBand * hull);
  alb *= mix(0.55, 1.0, smoothstep(0.1, 0.75, gAO)); // dirt collects where air does not
  diffuseColor.rgb = max(alb, vec3(0.004));
  gRough = mix(0.90 - grain * 0.14, 0.42 + chalk * 0.26 + wear * 0.12, cover); gRough = mix(gRough, 0.24, wetBand * hull * 0.8); gMetal = 0.0;
  gBump = grain * mix(0.0016, 0.0005, cover) + cover * 0.0010 * step(0.01, paint);`;

const METAL = `
  vec4 nA = texture2D(uNoise, vGrain * vec2(0.43, 0.47)), nB = texture2D(uNoise, vGrain * vec2(2.1, 2.3) + 0.21);
  float slime = 0.0, wetBand = 0.0, streak = 0.0; vec3 paintCol = vCol; gAO = abs(vSurf.w);
  ${HULL}
  float paint = vSurf.x, wear = vSurf.y;
  float field = nB.a * 0.45 + nA.a * 0.35 + nB.r * 0.2 + (0.8 - gAO) * 0.16;
  float th = mix(0.95, 0.44, clamp(wear, 0.0, 1.0));
  float bad = smoothstep(th, th + 0.05, field), stain = smoothstep(th - 0.10, th + 0.02, field) * step(0.02, wear);
  vec3 rust = mix(vec3(0.13, 0.045, 0.018), vec3(0.40, 0.155, 0.045), nB.g * 0.7 + nA.r * 0.4);
  vec3 pc = paintCol * (0.84 + 0.30 * (nA.r * 0.6 + nB.g * 0.4));
  vec3 bare = vCol * (0.82 + 0.3 * nB.g); vec3 base = mix(bare, pc, paint);
  base = mix(base, base * vec3(0.72, 0.5, 0.34), clamp(stain * 0.7 + streak, 0.0, 1.0));
  vec3 alb = mix(base, rust, bad); alb = mix(alb, vec3(0.075, 0.105, 0.045) * (0.6 + nB.g), clamp(slime, 0.0, 0.9)); alb *= mix(1.0, 0.62, wetBand * hull);
  alb *= mix(0.55, 1.0, smoothstep(0.1, 0.75, gAO));
  diffuseColor.rgb = max(alb, vec3(0.004));
  float shine = mix(0.24 + nB.g * 0.22, 0.34 + nA.r * 0.22 + wear * 0.12, paint);
  gRough = mix(shine, 0.90, bad); gRough = mix(gRough, 0.24, wetBand * hull * 0.8); gMetal = (1.0 - paint) * (1.0 - bad);
  gBump = nB.g * 0.00022 + bad * nB.a * 0.0022 - bad * 0.0006;`;

function uber(name, body) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  m.name = name; m.defines = { ...m.defines, USE_UV: '' };
  m.userData.uniforms = { uNoise: { value: getNoise() }, uAnti: { value: new THREE.Color(0x5b1d16) }, uBoot: { value: new THREE.Color(0xe8e2d2) }, uLine: { value: new THREE.Vector4(0, 0.07, 1, 0) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_HEAD)
      .replace('#include <color_fragment>', body)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.06, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = bumpNormal(-vViewPosition, normal, vec2(dFdx(gBump), dFdy(gBump)), gl_FrontFacing ? 1.0 : -1.0);')
      .replace('#include <aomap_fragment>', AO);
  };
  m.customProgramCacheKey = () => 'boat-' + name;
  return m;
}

const sharedMats = {};
const wind = { uTime: { value: 0 }, uWind: { value: 1 } };
export const boatWind = wind;

function rope() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, bumpMap: getRope(), bumpScale: 6, map: getRope() });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying vec4 vSurf;').replace('#include <map_fragment>', 'diffuseColor.rgb = vCol * (0.25 + texture2D(map, vMapUv).g * 1.15) * mix(0.5, 1.0, abs(vSurf.w));');
  };
  m.customProgramCacheKey = () => 'boat-rope'; return m;
}
// canvas: aSurf.x flutter amplitude (m), .y phase, .z seams on, .w ao
function cloth() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, side: THREE.DoubleSide });
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, wind, { uCloth: { value: getCloth() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_HEAD + '\nuniform float uTime, uWind;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float ph = aSurf.y * 6.2832 - uTime * (2.2 + uWind * 2.4), ph2 = aSurf.y * 14.1 + position.y * 2.1 - uTime * 5.3;
        float amp = aSurf.x * (0.35 + 0.65 * uWind); objectNormal = normalize(objectNormal + vec3(cos(ph) * 0.5 + cos(ph2) * 0.2, sin(ph2) * 0.2, cos(ph) * 0.35) * min(amp * 6.0, 0.8));`)
      .replace('#include <begin_vertex>', VERT_BODY + '\ntransformed += normal * (sin(ph) + 0.35 * sin(ph2)) * amp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying vec4 vSurf; varying vec2 vGrain; uniform sampler2D uCloth;')
      .replace('#include <color_fragment>', `
        vec4 weave = texture2D(uCloth, vGrain * 3.2), blot = texture2D(uCloth, vGrain * 0.23), blot2 = texture2D(uCloth, vGrain.yx * 0.71);
        float weaveK = weave.r * 0.16 + weave.g * 0.18;
        vec3 cc = vCol * (0.80 + weaveK) * (0.80 + blot.b * 0.26 + blot2.b * 0.12);
        cc = mix(cc, cc * vec3(0.72, 0.62, 0.46), smoothstep(0.62, 0.9, blot2.b * 0.6 + blot.b * 0.5) * 0.6);
        float sy = abs(fract(vGrain.y / 0.62) - 0.5) * 0.62; // sewn panels
        float seam = (1.0 - smoothstep(0.010, 0.016, abs(0.31 - sy - 0.016))) * vSurf.z;
        float stitch = (1.0 - smoothstep(0.001, 0.003, abs(0.31 - sy - 0.026))) * step(0.45, fract(vGrain.x * 55.0)) * vSurf.z;
        cc *= 1.0 - seam * 0.17; cc *= 1.0 - stitch * 0.25;
        diffuseColor.rgb = cc * mix(0.55, 1.0, abs(vSurf.w)); float thru = 0.55 * (1.0 - seam * 0.45);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += max(0.0, dot(-normal, directionalLights[0].direction)) * directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 0.9, 0.72) * thru * RECIPROCAL_PI;
        #endif`);
  };
  m.customProgramCacheKey = () => 'boat-cloth'; return m;
}

function sonar() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d'); g.fillStyle = '#04121f'; g.fillRect(0, 0, 256, 192);
  let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let x = 0; x < 256; x++) { const b = 132 + Math.sin(x * 0.03) * 16 + Math.sin(x * 0.11) * 5; const q = g.createLinearGradient(0, b, 0, 192); q.addColorStop(0, '#ffdf50'); q.addColorStop(0.12, '#ea5a20'); q.addColorStop(0.5, '#3c2a66'); q.addColorStop(1, '#071a30'); g.fillStyle = q; g.fillRect(x, b, 1, 192); for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(60,170,210,${r() * 0.3})`; g.fillRect(x, 16 + r() * 100, 1, 1.5); } }
  for (const [x, y, w] of [[60, 78, 17], [128, 60, 11], [176, 98, 22], [210, 46, 9]]) for (let i = -w; i <= w; i++) { const y1 = y + i * i / w * 0.8; g.fillStyle = Math.abs(i) < w * 0.4 ? '#ff7a26' : '#59d08a'; g.fillRect(x + i, y1, 1.2, 4); }
  g.fillStyle = '#e8fbff'; g.font = '700 26px Consolas, monospace'; g.fillText('14.2 m', 8, 26); g.font = '14px Consolas, monospace'; g.fillText('17°C', 214, 18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return share(t);
}

// shared: rope cloth glass glow water; per boat: wood metal (own waterline uniforms)
export function boatMaterials({ anti = 0x5b1d16, boot = 0xe8e2d2, bootH = 0.07, bootOn = 1, line = 0.02, hull = true } = {}) {
  if (!sharedMats.rope) {
    sharedMats.rope = rope(); sharedMats.cloth = cloth();
    sharedMats.glass = new THREE.MeshStandardMaterial({ color: 0x24343a, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.38, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
    sharedMats.glow = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffa040, emissiveIntensity: 1.2, roughness: 0.4 });
    sharedMats.water = new THREE.MeshStandardMaterial({ color: 0x0f3d42, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.82 });
    sharedMats.screen = new THREE.MeshStandardMaterial({ color: 0x050708, emissive: 0xffffff, emissiveMap: sonar(), emissiveIntensity: 0.9, roughness: 0.15 });
    for (const m of Object.values(sharedMats)) share(m);
  }
  const wood = uber('wood', WOOD), metal = uber('metal', METAL);
  for (const m of [wood, metal]) {
    const u = m.userData.uniforms; u.uAnti.value.set(anti); u.uBoot.value.set(boot); u.uLine.value.set(line, bootH, bootOn, hull ? 1 : 0);
  }
  return { wood, metal, ...sharedMats };
}
