// The workbench for the 2D interface's pictures (tools/art/ui-icons.mjs): small things sculpted in code, dressed in
// procedural surfaces (grain, weave, pores, hammer marks, worn edges) and photographed in the same studio as the fish.
// Units: a subject is about 2 across, centred anywhere (the camera frames it). Paths are the old 48 px glyph space
// (x right, y down, about +-17), so a shape that read well flat can be cut out of steel.
import * as THREE from 'three';

export const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
export const rgba = (c, a) => { const k = new THREE.Color(c).getHex(THREE.SRGBColorSpace); return `rgba(${k >> 16},${k >> 8 & 255},${k & 255},${a})`; };
export const sat = c => { const k = new THREE.Color(c), h = {}; k.getHSL(h); return k.setHSL(h.h, Math.min(1, h.s * 1.15), h.l * 0.8); };
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ------------------------------------------------------------------ surfaces: 3D noise in the part's own space
const KIND = { plain: 0, wood: 1, metal: 2, leather: 3, cloth: 4, stone: 5, paper: 6, bone: 7, organic: 8, fur: 9, scales: 10, ice: 11, mail: 12 };
const NOISE = /* glsl */`
  float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s / .9375; }
  vec2 vor(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), q = g + h33(i + g) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a, b)); }
  // x: colour factor, y: height, z: roughness shift
  vec3 surf(vec3 p, float sc){ p = p * sc + uSeed;
    if (KIND == 1) { vec3 q = p + .12 * vec3(fbm(p * 2.), 0., fbm(p * 2. + 9.)); float w = fbm(vec3(q.x * 3., q.y * .5, q.z * 3.)); float r = sin(length(q.xz * vec2(1., .55)) * 34. + w * 9.); float f = vn(vec3(p.x * 46., p.y * 2.6, p.z * 46.)); return vec3(.74 + .2 * smoothstep(-.7, .9, r) + .26 * f * w + .14 * w, r * .3 + f * .7, -.1 * r); }
    if (KIND == 2) { float d = fbm(p * 5.), s = vn(vec3(p.x * 90., p.y * 5., p.z * 30.)); return vec3(.86 + .2 * d + .03 * s, d * .8 + s * .03, .2 * fbm(p * 4. + 3.) - .08); }
    if (KIND == 3) { vec2 c = vor(p * 24.); float e = smoothstep(0., .4, c.y - c.x), w = fbm(p * 3.); return vec3((.72 + .12 * e + .4 * w), e * .13 + w * .9, .2 * w - .1); }
    if (KIND == 4) { vec3 w = sin(p * 118.); float t = w.x * w.y + w.y * w.z + w.z * w.x, n = fbm(p * 3.); return vec3(.8 + .05 * t + .28 * n, t * .07 + n * 1.1, 0.); }
    if (KIND == 5) { vec2 c = vor(p * 3.4); float e = smoothstep(0., .1, c.y - c.x), n = fbm(p * 7.); return vec3((.5 + .34 * n + .3 * vn(p * 40.)) * (.72 + .34 * e), n * 1.7 + e * .5, .1); }
    if (KIND == 6) { float n = fbm(p * vec3(18., 60., 18.)), m = fbm(p * 1.8); return vec3(.9 + .05 * n + .14 * m, n * .1 + m * .3, 0.); }
    if (KIND == 7) { float n = fbm(p * vec3(8., 3., 8.)), q = smoothstep(.62, .8, vn(p * 22.)); return vec3(.82 + .3 * n - .1 * q, n * .8 - q * .16, 0.); }
    if (KIND == 8) { float n = fbm(p * 3.), q = vn(p * 26.); return vec3(.74 + .42 * n + .08 * q, n * .8 + q * .16, .2 * n - .1); }
    if (KIND == 9) { float a = vn(vec3(p.x * 70., p.y * 16., p.z * 70.)), b = vn(vec3(p.x * 30., p.y * 9., p.z * 30.)), n = fbm(p * 2.6); return vec3(.6 + .22 * a + .2 * b + .3 * n, a * .35 + b * .6 + n * 1.2, 0.); }
    if (KIND == 10) { vec2 c = vor(p * 9.); float e = smoothstep(0., .22, c.y - c.x); return vec3(.6 + .46 * e, e * .8, -.1); }
    if (KIND == 12) { vec2 q = vec2(p.x + p.z * .6, p.y) * 13.; float row = floor(q.y); q.x += .5 * mod(row, 2.); vec2 f = fract(q) - .5; float d = length(f * vec2(1., .92)), r = 1. - smoothstep(.0, .17, abs(d - .36)); return vec3(.34 + .85 * r, r * 1.2, -.05); }
    if (KIND == 11) { vec2 c = vor(p * 2.6); float e = smoothstep(0., .07, c.y - c.x), n = fbm(p * 5.); return vec3(.82 + .3 * n + .3 * (1. - e), n * .8, .24 * n - .1); }
    float n = fbm(p * 4.); return vec3(.9 + .2 * n, n * .2, 0.); }`;
export const uni = { y0: { value: -1 }, y1: { value: 1 } };            // the subject's foot and crown: paint darkens toward the foot
function dress(mat, { kind = 'plain', scale = 1, bump = 1, wear = 0, wearCol = '#ffffff', seed = 0, stain = null, stainAt = 0.62, axis = 'y', base = 0.72, glowBase = 0 }) {
  mat.defines = { ...(mat.defines || {}), KIND: KIND[kind] ?? 0 };
  mat.customProgramCacheKey = () => `ui-${kind}-${axis}-${stain ? 1 : 0}`;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSc: { value: scale }, uBump: { value: bump * 0.05 }, uWear: { value: wear }, uWearC: { value: new THREE.Color(wearCol) }, uSeed: { value: seed * 1.7 }, uStain: { value: new THREE.Color(stain || '#000000') }, uStainAt: { value: stainAt }, uY0: uni.y0, uY1: uni.y1, uBase: { value: base }, uGB: { value: glowBase } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying float vWy;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vLoc = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vWy = (modelMatrix * vec4(position, 1.)).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLoc; varying float vWy; uniform float uSc, uBump, uWear, uSeed, uStainAt, uY0, uY1, uBase, uGB; uniform vec3 uWearC, uStain; vec3 S3;
      ${NOISE}
      vec3 pertH(vec3 pos, vec3 n, float h, float k, float fd){ vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - k * g); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      S3 = surf(${axis === 'x' ? 'vLoc.yxz' : axis === 'z' ? 'vLoc.xzy' : 'vLoc'}, uSc);
      diffuseColor.rgb *= S3.x;
      ${stain ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uStain, smoothstep(uStainAt - .1, uStainAt + .1, fbm(vLoc * uSc * 3.3 + 4.) + .12 * vn(vLoc * 40.)));' : ''}
      float gy = clamp((vWy - uY0) / max(.001, uY1 - uY0), 0., 1.); diffuseColor.rgb *= mix(uBase, 1.06, smoothstep(0., .75, gy)); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.92, .95, 1.08), diffuseColor.rgb, smoothstep(0., .6, gy));
      
#ifdef FLAT_SHADED
float cv = 0.;
#else
vec3 fN = normalize(vNormal); float cv = length(fwidth(fN));
#endif
 diffuseColor.rgb = mix(diffuseColor.rgb, uWearC, uWear * smoothstep(.10, .42, cv) * (.45 + .55 * S3.x));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + S3.z, .04, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = pertH(-vViewPosition, normal, S3.y, uBump / uSc, faceDirection);');
  };
  return mat;
}

// ------------------------------------------------------------------ shapes
// A little SVG path reader: M L H V Q C Z, either case. Returns shapes with y up.
export function shapes(d) {
  const tk = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g), out = []; let i = 0, c = '', x = 0, y = 0, s = null, sx = 0, sy = 0; const n = () => +tk[i++];
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) c = tk[i++]; const R = c >= 'a', bx = R ? x : 0, by = R ? y : 0;
    switch (c.toUpperCase()) {
      case 'M': x = bx + n(); y = by + n(); s = new THREE.Shape(); out.push(s); s.moveTo(x, -y); sx = x; sy = y; c = R ? 'l' : 'L'; break;
      case 'L': x = bx + n(); y = by + n(); s.lineTo(x, -y); break;
      case 'H': x = bx + n(); s.lineTo(x, -y); break;
      case 'V': y = by + n(); s.lineTo(x, -y); break;
      case 'Q': { const a = bx + n(), b = by + n(); x = bx + n(); y = by + n(); s.quadraticCurveTo(a, -b, x, -y); break; }
      case 'C': { const a = bx + n(), b = by + n(), e = bx + n(), f = by + n(); x = bx + n(); y = by + n(); s.bezierCurveTo(a, -b, e, -f, x, -y); break; }
      case 'Z': x = sx; y = sy; break;
      default: throw new Error('path ' + c);
    }
  }
  return out;
}
export function star(n, ro, ri, rot = -90) { let d = ''; for (let i = 0; i < n * 2; i++) { const a = (rot + i * 180 / n) * Math.PI / 180, r = i % 2 ? ri : ro; d += (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(2) + ' ' + (Math.sin(a) * r).toFixed(2); } return d + 'Z'; }
export function cog(n, ri, ro) { let d = ''; for (let i = 0; i < n; i++) for (const [o, r] of [[-0.32, ri], [-0.2, ro], [0.2, ro], [0.32, ri]]) { const a = (i + o) * TAU / n; d += (d ? 'L' : 'M') + (Math.cos(a) * r).toFixed(2) + ' ' + (Math.sin(a) * r).toFixed(2); } return d + 'Z'; }
export function grid(nu, nv, at, uvOf) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); const q = uvOf ? uvOf(i / nu, j / nv) : [i / nu, 1 - j / nv]; uv.push(q[0], q[1]); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function rbox(w, h, d, b, n = 5) {                                       // a box with rounded edges: smooth normals over flat faces
  b = Math.min(b, w / 2, h / 2, d / 2); const g = new THREE.BoxGeometry(1, 1, 1, n * 2, n * 2, n * 2), p = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = V(0, 0, 0), c = V(0, 0, 0);
  const at = (t, half) => { const s = Math.sign(t), a = Math.abs(t) * 2; return s * (a < 0.5 ? a / 0.5 * (half - b) : (half - b) + (a - 0.5) / 0.5 * b); };
  for (let i = 0; i < p.count; i++) { v.set(at(p.getX(i), H[0]), at(p.getY(i), H[1]), at(p.getZ(i), H[2])); c.set(clamp(v.x, -(H[0] - b), H[0] - b), clamp(v.y, -(H[1] - b), H[1] - b), clamp(v.z, -(H[2] - b), H[2] - b)); const q = v.clone().sub(c); if (q.lengthSq() > 1e-10) q.normalize(); else q.set(N.getX(i), N.getY(i), N.getZ(i)); v.copy(c).addScaledVector(q, b); p.setXYZ(i, v.x, v.y, v.z); N.setXYZ(i, q.x, q.y, q.z); }
  return g;
}
function tubeGeo(pts, rad, { closed = false, seg = 96, sides = 16, flat = 1, twist = 0 } = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), closed, 'centripetal'), fr = cv.computeFrenetFrames(seg, closed), R = typeof rad === 'function' ? rad : () => rad;
  const P = cv.getSpacedPoints(seg);
  return grid(seg, sides, (u, v) => { const i = Math.min(seg, Math.round(u * seg)), r = Math.max(0.0008, R(u)), a = -v * TAU + twist * u; return P[i].clone().addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r * flat); });
}

// ------------------------------------------------------------------ the kit an icon is made with
export function kit(seed = 7) {
  const g = new THREE.Group(), r = rng(seed); let sd = seed % 97, cur = g;
  const phys = (color, o, s) => dress(new THREE.MeshPhysicalMaterial({ color, side: THREE.DoubleSide, ...o }), { seed: sd = (sd * 7 + 3) % 97, ...s });
  const K = {
    g, r, THREE, view: {},
    // --- materials. s: { scale, bump, wear, stain }
    wood: (c = '#9a6234', s = {}) => phys(c, { roughness: 0.6 }, { kind: 'wood', bump: 0.8, wear: 0.35, wearCol: mix(c, '#ffe0b0', 0.55), ...s }),
    steel: (c = '#d2dae6', s = {}) => phys(c, { roughness: 0.3, metalness: 0.8 }, { kind: 'metal', bump: 0.45, wear: 0.6, wearCol: '#ffffff', ...s }),
    mail: (c = '#c4ccd8', s = {}) => phys(c, { roughness: 0.36, metalness: 0.8 }, { kind: 'mail', bump: 1, ...s }),
    iron: (c = '#6e7482', s = {}) => phys(c, { roughness: 0.46, metalness: 0.75 }, { kind: 'metal', bump: 1.1, wear: 0.55, wearCol: '#d8dee8', ...s }),
    gold: (c = '#ffb93c', s = {}) => phys(c, { roughness: 0.24, metalness: 0.9, emissive: mix(c, '#7a3a00', 0.6), emissiveIntensity: 0.13 }, { kind: 'metal', bump: 0.5, wear: 0.5, wearCol: '#fff3c0', ...s }),
    copper: (c = '#e07a44', s = {}) => phys(c, { roughness: 0.3, metalness: 0.9 }, { kind: 'metal', bump: 0.7, wear: 0.5, wearCol: '#ffd8b8', ...s }),
    leather: (c = '#8a5530', s = {}) => phys(c, { roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.5 }, { kind: 'leather', bump: 0.8, wear: 0.4, wearCol: mix(c, '#ffd8a8', 0.5), ...s }),
    cloth: (c = '#8a3a78', s = {}) => phys(c, { roughness: 0.86, sheen: 0.5, sheenColor: new THREE.Color(mix(c, '#ffffff', 0.5)), sheenRoughness: 0.5 }, { kind: 'cloth', bump: 0.7, ...s }),
    velvet: (c = '#a01c38', s = {}) => phys(c, { roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(mix(c, '#ffffff', 0.6)), sheenRoughness: 0.3 }, { kind: 'fur', scale: 1.4, bump: 0.2, ...s }),
    stone: (c = '#8c8a90', s = {}) => phys(c, { roughness: 0.86 }, { kind: 'stone', bump: 1.3, wear: 0.3, wearCol: mix(c, '#ffffff', 0.5), ...s }),
    paper: (c = '#f6edd4', s = {}) => phys(c, { roughness: 0.82 }, { kind: 'paper', bump: 0.4, base: 0.84, ...s }),
    bone: (c = '#efe2c2', s = {}) => phys(c, { roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 }, { kind: 'bone', bump: 0.8, wear: 0.3, wearCol: '#fffaf0', ...s }),
    org: (c = '#6cb84a', s = {}) => phys(c, { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }, { kind: 'organic', bump: 0.7, ...s }),
    matte: (c = '#c89a6a', s = {}) => phys(c, { roughness: 0.78 }, { kind: 'organic', bump: 0.8, ...s }),
    fur: (c = '#8a6a4a', s = {}) => phys(c, { roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color(mix(c, '#ffffff', 0.5)) }, { kind: 'fur', bump: 1, ...s }),
    scales: (c = '#3a8a6a', s = {}) => phys(c, { roughness: 0.35, clearcoat: 0.5 }, { kind: 'scales', bump: 0.8, ...s }),
    enamel: (c = '#c02a28', s = {}) => phys(c, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }, { kind: 'plain', wear: 0.35, wearCol: mix(c, '#ffffff', 0.55), ...s }),
    plastic: (c = '#ffcf2a', s = {}) => phys(c, { roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.25 }, { kind: 'plain', wear: 0.2, wearCol: mix(c, '#ffffff', 0.5), ...s }),
    rubber: (c = '#26242a', s = {}) => phys(c, { roughness: 0.7 }, { kind: 'plain', wear: 0.4, wearCol: '#6a6670', ...s }),
    wax: (c = '#f4e4b8', s = {}) => phys(c, { roughness: 0.42, clearcoat: 0.3, emissive: c, emissiveIntensity: 0.12 }, { kind: 'plain', ...s }),
    // clear things: a lit skin over whatever is inside. a: opacity
    glass: (c = '#cfeaf6', a = 0.13) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.9 }),
    liquid: (c, e = 0.35) => phys(mix(c, "#000000", 0.12), { roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.05, envMapIntensity: 0.5, emissive: sat(c), emissiveIntensity: e * 0.55 }, { kind: 'organic', scale: 0.7, bump: 0.05, base: 0.55 }),
    jelly: (c, e = 0.3, a = 0.86) => { const m = phys(c, { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.55, emissive: sat(c), emissiveIntensity: e * 0.5, transparent: a < 1, opacity: a }, { kind: 'organic', scale: 0.8, bump: 0.12, base: 0.6 }); return m; },
    gem: (c, e = 0.32) => phys(c, { roughness: 0.06, metalness: 0.05, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.02, emissive: c, emissiveIntensity: e, envMapIntensity: 1.7 }, { kind: 'plain', bump: 0, base: 0.7 }),
    ice: (c = '#bfe6fb', e = 0.22) => phys(c, { roughness: 0.14, clearcoat: 1, emissive: mix(c, '#2a7ac8', 0.6), emissiveIntensity: e, envMapIntensity: 1.3 }, { kind: 'ice', bump: 0.5, base: 0.7 }),
    lit: (c, i = 1.6) => new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, emissive: sat(c), emissiveIntensity: 0.75 + i * 0.35, side: THREE.DoubleSide }),
    print: (w, h, draw, o = {}) => { const c = canvas(w, h); draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return phys('#ffffff', { map: t, roughness: 0.6, ...o }, { kind: 'paper', bump: 0.25, base: 0.84 }); },
    // fire: hot at the foot and heart, red at the licking edge
    fire: (a = "#fff6c0", b = "#ffa41c", c = "#e02c08") => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, c: { value: new THREE.Color(c) } },
      vertexShader: "varying vec3 n, v; varying float h; void main(){ h = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(-p.xyz); n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * p; }",
      fragmentShader: "varying vec3 n, v; varying float h; uniform vec3 a, b, c; void main(){ float f = pow(abs(dot(normalize(n), v)), 1.4), k = f * (1.25 - h * .8); vec3 q = mix(c, b, smoothstep(.1, .5, k)); q = mix(q, a, smoothstep(.5, .95, k)); gl_FragColor = vec4(q, 1.); #include <colorspace_fragment>\n }".replace("#include", "\n#include") }),
    flame(p = [0, 0, 0], s = 1, m = K.fire(), { bend = 0.25, w = 0.5, seed: q = r() * 9 } = {}) { const o = K.grp(p, [0, 0, 0], s); const one = (x, h, wd, ph) => K.sheet(m, (u, v) => { const y = u * h, R = wd * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)), 0.8) * (1 - u * 0.55) * (1 + 0.1 * Math.sin(v * TAU * 3 + ph + u * 5)), a = v * TAU + u * 1.4; return [x + Math.cos(a) * R + bend * h * 0.6 * Math.sin(u * 3.2 + ph) * u, y, Math.sin(a) * R * 0.8]; }, 40, 28, null, null, o); one(0, 2, w, q); one(-w * 0.72, 1.25, w * 0.55, q + 2); one(w * 0.75, 1.42, w * 0.55, q + 4); return o; },
    // --- parts
    in(p, rot, s, fn) { const was = cur, o = K.grp(p || [0, 0, 0], rot || [0, 0, 0], s || 1); cur = o; fn(K); cur = was; return o; },
    grp(p = [0, 0, 0], rot = [0, 0, 0], s = 1, to = cur) { const o = new THREE.Group(); o.position.set(...p); o.rotation.set(...rot); typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s); (to || cur).add(o); return o; },
    mesh(geo, mat, p, rot, s, to = cur) { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); if (rot) m.rotation.set(...rot); if (s) typeof s === 'number' ? m.scale.setScalar(s) : m.scale.set(...s); (to || cur).add(m); return m; },
    box: (mat, w, h, d, b = 0.03, p, rot, to) => K.mesh(rbox(w, h, d, b), mat, p, rot, null, to),
    ball: (mat, R, p, s, rot, to) => K.mesh(new THREE.SphereGeometry(R, 48, 32), mat, p, rot, s, to),
    lathe: (mat, pts, p, rot, to, soft = true, s) => K.mesh(new THREE.LatheGeometry(soft ? new THREE.SplineCurve(pts.map(a => new THREE.Vector2(...a))).getPoints(72) : pts.map(a => new THREE.Vector2(...a)), 72), mat, p, rot, s, to),
    cyl(mat, r0, r1, h, p, rot, to, b = Math.min(0.03, h * 0.2)) { const q = [[0.0005, -h / 2], [r0 - b, -h / 2], [r0 - b * 0.3, -h / 2 + b * 0.3], [r0, -h / 2 + b], [r1, h / 2 - b], [r1 - b * 0.3, h / 2 - b * 0.3], [r1 - b, h / 2], [0.0005, h / 2]]; const geo = new THREE.LatheGeometry(q.map(a => new THREE.Vector2(Math.max(0.0005, a[0]), a[1])), 56); return K.mesh(geo, mat, p, rot, null, to); },
    ring: (mat, R, t, p, rot, to, arc = TAU, s) => K.mesh(new THREE.TorusGeometry(R, t, 20, 72, arc), mat, p, rot, s, to),
    tube: (mat, pts, rad, o = {}, to) => K.mesh(tubeGeo(pts, rad, o), mat, o.p, o.r, o.s, to),
    // cut a path out of a slab; puff swells the faces so nothing is dead flat
    cut(mat, d, depth = 0.12, { b = 0.035, s = 1 / 17, p, r: rot, to, seg = 4, hole } = {}) { const sh = shapes(d); if (hole) for (const h of shapes(hole)) sh[0].holes.push(h); const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, depth / s - 2 * b / s), bevelEnabled: b > 0, bevelThickness: b / s, bevelSize: b / s * 0.8, bevelOffset: -b / s * 0.8, bevelSegments: seg, curveSegments: 18 }); geo.translate(0, 0, -(depth / s - 2 * b / s) / 2); geo.scale(s, s, s); const q = K.mesh(smoothed(geo), mat, p, rot, null, to); return q; },
    sheet: (mat, f, nu = 40, nv = 24, p, rot, to) => K.mesh(grid(nu, nv, (u, v) => { const a = f(u, v); return a.isVector3 ? a : V(...a); }), mat, p, rot, null, to),
    decal: (mat, w, h, p, rot, to) => K.mesh(new THREE.PlaneGeometry(w, h), mat, p, rot, null, to),
    rivets(mat, list, R = 0.035, to) { for (const p of list) K.ball(mat, R, p, [1, 1, 0.7], null, to); },
    rope(c, pts, rad = 0.06, o = {}, to) { const n = o.strands || 3, cv = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), !!o.closed, 'centripetal'), N = o.seg || 220, L = cv.getLength(), tw = o.tw || L / rad * 0.75, fr = cv.computeFrenetFrames(N, !!o.closed), P = cv.getSpacedPoints(N), m = K.cloth(c, { bump: 0.9 }); for (let j = 0; j < n; j++) { const q = []; for (let i = 0; i <= N; i++) { const a = i / N * tw + j / n * TAU; q.push(P[i].clone().addScaledVector(fr.normals[i], Math.cos(a) * rad * 0.52).addScaledVector(fr.binormals[i], Math.sin(a) * rad * 0.52)); } K.tube(m, q, rad * 0.58, { seg: N, sides: 8, closed: false }, to); } },
    // a lump: a ball pushed about by noise
    lump(mat, R, p, { amp = 0.16, f = 2.2, s = [1, 1, 1], seed: q = r() * 99, facet = false, detail = 24, rot, to } = {}) { const geo = facet ? new THREE.IcosahedronGeometry(R, facet === true ? 1 : facet) : new THREE.SphereGeometry(R, detail * 2, detail), P = geo.attributes.position; const n = v => Math.sin(v.x * f + q) * Math.cos(v.y * f * 1.1 + q * 2) + Math.sin(v.z * f * 1.3 + q * 3) * Math.cos(v.x * f * 0.7 - q); for (let i = 0; i < P.count; i++) { const v = V(P.getX(i), P.getY(i), P.getZ(i)); v.multiplyScalar(1 + amp * 0.5 * n(v.clone().divideScalar(R))); P.setXYZ(i, v.x * s[0], v.y * s[1], v.z * s[2]); } geo.computeVertexNormals(); return K.mesh(geo, mat, p, rot, null, to); },
    leaf(mat, len, w, p, rot, { curl = 0.25, fold = 0.35, teeth = 0, vein = true, to } = {}) { const at = (u, v) => { const q = (v - 0.5) * 2, a = Math.sin(Math.PI * Math.pow(u, 0.75)), wd = w * 0.5 * Math.pow(Math.max(0, a), 0.85) * (1 + teeth * Math.sin(u * 60)); return V(q * wd, u * len, curl * len * u * u + Math.abs(q) * wd * fold + 0.03 * w * Math.sin(u * 22) * Math.abs(q)); }; const o = K.grp(p, rot, 1, to || cur); K.sheet(mat, at, 30, 12, null, null, o); if (vein) K.tube(mat, [0.02, 0.25, 0.5, 0.75, 0.97].map(u => at(u, 0.5).add(V(0, 0, 0.004))), u => w * 0.035 * (1 - u * 0.8), { seg: 20, sides: 6 }, o); return o; },
    bottle(liq, { h = 1.5, R = 0.46, neck = 0.15, fill = 0.62, shoulder = 0.55, cork = '#b98a5a', glass = '#d8eef4', label, body, e = 0.4, to } = {}) {     // body: profile of [radius, height] 0..1 below the neck
      const o = K.grp(null || [0, 0, 0], [0, 0, 0], 1, to || cur), pf = body || [[0.6, 0], [0.94, 0.03], [1, 0.12], [1, shoulder], [0.72, shoulder + 0.2], [neck / R, shoulder + 0.32]], H = h * 0.86, prof = pf.map(([a, b]) => [a * R, b * H]);
      const curve = new THREE.SplineCurve(prof.map(a => new THREE.Vector2(...a))).getPoints(60), nk = h; K.mesh(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...curve, new THREE.Vector2(neck, nk * 0.92), new THREE.Vector2(neck * 1.32, nk * 0.93), new THREE.Vector2(neck * 1.34, nk), new THREE.Vector2(neck * 0.9, nk)], 72), K.glass(glass, 0.14), null, null, null, o);
      const top = fill * H, lp = curve.filter(q => q.y <= top).map(q => new THREE.Vector2(Math.max(0.001, q.x - 0.035), q.y + 0.025)); lp.unshift(new THREE.Vector2(0.001, 0.025)); const lr = lp.at(-1).x; lp.push(new THREE.Vector2(lr, top + 0.02), new THREE.Vector2(lr * 0.94, top + 0.005), new THREE.Vector2(0.001, top)); K.mesh(new THREE.LatheGeometry(lp, 72), K.liquid(liq, e), null, null, null, o);
      if (cork) K.cyl(K.wood(cork, { scale: 2 }), neck * 0.86, neck * 1.02, h * 0.16, [0, h * 1.02, 0], null, o); if (label) K.mesh(new THREE.CylinderGeometry(R * 1.012, R * 1.012, label.h || 0.42, 60, 1, true, -(label.a || 1.05), (label.a || 1.05) * 2), label.mat, [0, label.y || H * 0.3, 0], null, null, o); return o; },
  };
  return K;
}
// ExtrudeGeometry has hard normals between its flat face and its bevel; that is what we want at the rim, but the curved
// side walls should be smooth: weld by position + rough direction.
function smoothed(geo, crease = 0.62) {
  const p = geo.attributes.position, n = geo.attributes.normal, map = new Map(), key = i => `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); (map.get(k) || map.set(k, []).get(k)).push(i); }
  const N = new Float32Array(p.count * 3); for (const list of map.values()) for (const i of list) { let x = 0, y = 0, z = 0; const a = [n.getX(i), n.getY(i), n.getZ(i)]; for (const j of list) { const b = [n.getX(j), n.getY(j), n.getZ(j)]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > crease) { x += b[0]; y += b[1]; z += b[2]; } } const l = Math.hypot(x, y, z) || 1; N.set([x / l, y / l, z / l], i * 3); }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return geo;
}

// ------------------------------------------------------------------ the studio
let R3 = null, ENV = null;
export function renderer() {
  if (R3) return R3;
  R3 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R3.outputColorSpace = THREE.SRGBColorSpace; R3.toneMapping = THREE.ACESFilmicToneMapping; R3.toneMappingExposure = 1.16; R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap;
  const st = new THREE.Scene(); st.background = new THREE.Color('#4a5468');
  const card = (w, h, c, i, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
  card(5, 5, '#fff0d8', 7.5, -4, 5, 4); card(5, 4, '#9cc0ff', 2, 5, 1.5, 3); card(7, 1.4, '#ffffff', 8, 0, 4, -5); card(10, 10, '#4a3a34', 1, 0, -5, 0); card(1.2, 5, '#ffd8a8', 3.2, -6, 0, 0); card(1, 6, '#b8d4ff', 4, 5.5, 1, -3);
  ENV = new THREE.PMREMGenerator(R3).fromScene(st, 0.025).texture; return R3;
}
// view: { el, yaw, roll, tip, fit, key } -> canvas of the subject on a clear ground
export function photograph(K, size) {
  const R = renderer(), v = { el: 0.34, yaw: 0.42, roll: 0, tip: 0, fit: 0.93, key: 2.7, env: 0.72, rim: 1.9, ...K.view }, scene = new THREE.Scene(); scene.environment = ENV; scene.environmentIntensity = v.env;
  const key = new THREE.DirectionalLight('#fff0da', v.key); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.016; key.shadow.radius = 5; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#9cc4ff', v.rim), rim2 = new THREE.DirectionalLight('#ffcf9a', 0.8); scene.add(rim, rim.target, rim2, rim2.target);
  const piv = new THREE.Group(), tilt = new THREE.Group(); piv.add(K.g); tilt.add(piv); scene.add(tilt); piv.rotation.set(v.tip, v.yaw, 0); tilt.rotation.z = v.roll; tilt.updateMatrixWorld(true);
  K.g.traverse(m => { if (m.isMesh) { m.castShadow = !(m.material.transparent && m.material.opacity < 0.7); m.receiveShadow = true; } });
  const pts = [], w = V(0, 0, 0); tilt.traverse(m => { const p = m.isMesh && !m.userData.nofit && m.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i += p.count > 4000 ? 5 : 1) pts.push(V(0, 0, 0).fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); });
  const bb = new THREE.Box3().setFromPoints(pts), c = bb.getCenter(V(0, 0, 0)), rad = bb.getSize(w).length() / 2; uni.y0.value = bb.min.y; uni.y1.value = bb.max.y;
  key.position.copy(c).add(V(-2.4, 4.2, 3.6).multiplyScalar(rad)); key.target.position.copy(c); Object.assign(key.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, near: 0.1, far: rad * 12 }); rim.position.copy(c).add(V(3.4, 1.6, -2.6)); rim.target.position.copy(c); rim2.position.copy(c).add(V(-3, 0.4, -3)); rim2.target.position.copy(c);
  const dir = V(0, Math.sin(v.el), Math.cos(v.el)), cam = new THREE.PerspectiveCamera(v.fov || 24, 1, 0.05, 200), right = V(1, 0, 0), up = new THREE.Vector3().crossVectors(dir, right).normalize(); let D = rad * 5;
  for (let k = 0; k < 7; k++) { cam.position.copy(c).addScaledVector(dir, D); cam.lookAt(c); cam.updateMatrixWorld(); const a = [9, -9, 9, -9]; for (const p of pts) { w.copy(p).project(cam); a[0] = Math.min(a[0], w.x); a[1] = Math.max(a[1], w.x); a[2] = Math.min(a[2], w.y); a[3] = Math.max(a[3], w.y); } const h = D * Math.tan(cam.fov * Math.PI / 360); c.addScaledVector(right, (a[0] + a[1]) / 2 * h).addScaledVector(up, (a[2] + a[3]) / 2 * h); D *= Math.max(a[1] - a[0], a[3] - a[2]) / 2 / v.fit; }
  cam.position.copy(c).addScaledVector(dir, D); cam.lookAt(c); R.setSize(size, size); R.setClearColor(0, 0); R.render(scene, cam);
  const out = canvas(size, size); { const q = out.getContext('2d'); q.filter = 'saturate(1.14) contrast(1.05)'; q.drawImage(R.domElement, 0, 0); }
  scene.traverse(m => { m.geometry?.dispose(); const t = m.material; if (t) { t.map?.dispose(); t.dispose(); } }); return out;
}
