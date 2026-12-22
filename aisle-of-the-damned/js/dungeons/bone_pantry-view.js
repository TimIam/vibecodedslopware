// How the Bone Pantry looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only. The set pieces' places are in bone_pantry.js
// (floor.sets), the parts in bone_pantry-kit.js. Its walls are stocked shelves of bones: relief pictures of real models, looked
// into with a parallax march, so they have depth from every camera without a triangle; the skulls on the middle shelf are real
// and turn to watch you.
import * as THREE from 'three';
import { sight } from '../cave.js';
import { PARTS, TEX, UV, C, part, box, tube, merge, geometry, mx, along, bag, printed, print } from './bone_pantry-kit.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BAY = 4.2, WARM = '#ffae58', VIOLET = '#a678ff', MOON = '#9fc0ff';
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ the shaders
const U = { uWC: { value: TEX.wallC }, uWN: { value: TEX.wallN }, uLC: { value: TEX.litC }, uLN: { value: TEX.litN }, uRooms: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uMoon: { value: new THREE.Vector4(0, 0, 0, 1) }, uMoonS: { value: 0 } };
// The rose window: one function, for the glass in the wall and for the light it throws on the floor. Gives glass (0 bone .. 1 glass).
const ROSE = /* glsl */`
  float roseG(vec2 p, float w) { float r = length(p), a = atan(p.y, p.x), k = 6.2831853 / 12.0, s = abs(mod(a + k * 0.5, k) - k * 0.5), s2 = abs(mod(a, k) - k * 0.5);
    float g = smoothstep(w, -w, r - 0.15); float hub = abs(r - 0.21) - 0.035;
    float pet = max(max(0.27 - r, r - 0.60), (s * r) - (0.02 + 0.105 * smoothstep(0.25, 0.60, r)) * 1.0); vec2 e = vec2(cos(s), sin(s)) * r - vec2(0.60, 0.0); pet = min(pet, length(e) - 0.115); g = max(g, smoothstep(w, -w, pet));
    vec2 q = vec2(cos(s2), sin(s2)) * r - vec2(0.83, 0.0); g = max(g, smoothstep(w, -w, length(q) - 0.105)); q = vec2(cos(s), sin(s)) * r - vec2(0.86, 0.0); g = max(g, smoothstep(w, -w, length(q) - 0.05));
    return g * smoothstep(1.0 + w, 1.0 - w, r); }
  vec3 roseC(vec2 p) { float r = length(p); vec3 c = mix(vec3(0.62, 0.80, 1.0), vec3(0.62, 0.42, 1.0), smoothstep(0.35, 0.62, r)); c = mix(c, vec3(0.55, 0.75, 1.0), smoothstep(0.70, 0.78, r)); return mix(vec3(1.0, 0.86, 0.6), c, smoothstep(0.12, 0.22, r)); }`;
const WALL_PARS = /* glsl */`uniform sampler2D uWC, uWN, uLC, uLN; varying vec2 vWuv;
  vec2 bwUv(float u, float v, float bay) { float y = fract(v), b = y < 0.1 ? 1.0 : y < 0.32 ? 2.0 : y < 0.44 ? 0.0 : y < 0.645 ? 3.0 : y < 0.9 ? 4.0 : 5.0; return vec2(u + (b == 0.0 ? 0.0 : floor(caveHash(vec2(bay, b + 7.0)) * 23.0) / 23.0), v); }
  vec3 bwEye(vec3 p) { return isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - p); }`;
const wallBones = steps => /* glsl */`
  { float bay = floor(vWuv.x / 4.2 + 0.0001), q = caveHash(vec2(bay, 3.7)), hgt = vCave.y;
    float stoneK = q < 0.30 ? 1.0 : 0.0; float bone = 1.0 - stoneK;
    vec3 Nw = normalize(vec3(vCaveN.x, 0.0, vCaveN.y)), T = vec3(Nw.z, 0.0, -Nw.x), V = bwEye(vCave); vec3 dx = dFdx(vCave), dy = dFdy(vCave); float sg = dot(dx, T) * dFdx(vWuv.x) + dot(dy, T) * dFdy(vWuv.x) < 0.0 ? -1.0 : 1.0;
    vec2 p0 = vec2(vWuv.x, hgt) / 4.2, gx = dFdx(p0), gy = dFdy(p0); float vn = max(0.5, dot(V, Nw)); vec2 st = -vec2(dot(V, T) * sg, V.y) / vn * (0.30 / 4.2) * mix(0.35, 1.0, smoothstep(0.10, 0.65, dot(V, Nw))) / ${steps}.0;
    vec2 p = p0; float lay = 1.0, h = 1.0, hp = 1.0;
    for (int i = 0; i < ${steps}; i++) { h = textureGrad(uWN, bwUv(p.x, p.y, bay), gx, gy).b; if (h >= lay) break; hp = h - lay; p += st; lay -= 1.0 / ${steps}.0; }
    float a1 = h - lay, t1 = clamp(a1 / max(1e-4, a1 - hp), 0.0, 1.0); p -= st * (lay < 0.999 ? t1 : 0.0); vec2 uv = bwUv(p.x, p.y, bay);
    vec3 bc = textureGrad(uWC, uv, gx, gy).rgb, bn = textureGrad(uWN, uv, gx, gy).rgb; bn.xy = bn.xy * 2.0 - 1.0; bn.xy *= step(0.03, bn.b);
    vec3 bN = normalize(T * sg * bn.x + vec3(0.0, bn.y, 0.0) + Nw * sqrt(max(0.05, 1.0 - dot(bn.xy, bn.xy))));
    bc *= mix(0.42, 1.0, smoothstep(0.05, 0.62, bn.b)) * mix(vec3(0.90, 0.86, 0.98), vec3(1.06, 1.0, 0.90), caveHash(vec2(bay, 9.1)));
    float dust = caveNoise(vWuv * vec2(1.3, 0.8) + bay) * 0.5 + caveNoise(vWuv * 5.0) * 0.2; bc *= 0.72 + 0.5 * dust;
    float grime = mix(0.5, 1.0, smoothstep(0.0, 1.3, hgt)) * mix(1.0, 0.66, smoothstep(3.0, 4.2, hgt)); bone *= smoothstep(0.02, 0.05, fract(vWuv.x / 4.2)) ;
    diffuseColor.rgb = mix(diffuseColor.rgb, bc, bone) * grime; normal = normalize(mix(normal, (viewMatrix * vec4(bN, 0.0)).xyz, bone)); roughnessFactor = mix(roughnessFactor, 0.62, bone); }`;
const FLOOR_PARS = /* glsl */`uniform sampler2D uLC, uLN; uniform vec4 uRooms[16], uMoon; uniform float uMoonS; ${ROSE}
  // flagstones in uneven courses: xy the way to the nearest joint, z metres to it, w the stone's number
  vec4 flags(vec2 p) { p += (vec2(caveNoise(p * 0.9), caveNoise(p * 0.9 + 31.0)) - 0.5) * 0.12; float rh = 0.78, row = floor(p.y / rh), w = 0.85 + 0.7 * caveHash(vec2(row, 4.0)), u = p.x / w + caveHash(vec2(row, 1.0)) * 5.0, c = floor(u);
    vec2 a = vec2(fract(u) * w, fract(p.y / rh) * rh), b = vec2(w, rh) - a; float ex = min(a.x, b.x), ey = min(a.y, b.y); vec2 d = ex < ey ? vec2(a.x < b.x ? -1.0 : 1.0, 0.0) : vec2(0.0, a.y < b.y ? -1.0 : 1.0); return vec4(d, min(ex, ey), caveHash(vec2(c + 0.5, row + 7.0))); }
  // rings of knuckle bones let into the floor of every room: 1 where there is bone
  float inlay(vec2 p, out float edge) { float g = 0.0; edge = 0.0; for (int i = 0; i < 16; i++) { vec4 q = uRooms[i]; if (q.z <= 0.0) continue; vec2 d = p - q.xy; float r = length(d); if (r > q.z + 1.0) continue; float a = atan(d.y, d.x) / 6.2831853;
      float n = floor(q.z * 9.0), s = fract(a * n) - 0.5, o = r - q.z; float bead = length(vec2(s * 6.2831853 * r / n, o)) - 0.115; float n2 = floor(q.z * 3.0), s2 = fract(a * n2) - 0.5; vec2 e = vec2(s2 * 6.2831853 * r / n2, r - q.z + 0.62);
      float bar = max(abs(e.x) - 0.72, abs(e.y) - 0.055); bar = min(bar, length(vec2(abs(e.x) - 0.74, abs(e.y) - 0.06)) - 0.075); float spoke = q.w > 0.0 ? length(vec2((fract(a * 24.0) - 0.5) * 6.2831853 * r / 24.0, r - 1.86)) - 0.10 : 9.0;
      float hub = abs(r - 1.5) - 0.07; float m = min(min(bead, bar), min(spoke, q.w > 0.0 ? hub : 9.0)); g = max(g, smoothstep(0.02, -0.02, m)); edge = max(edge, smoothstep(0.09, 0.0, abs(m))); } return g; }`;
const FLOOR_BONES = /* glsl */`
  { vec2 P = vCave.xz; vec4 st = flags(P); float joint = smoothstep(0.036, 0.012, st.z); vec3 N3 = vec3(0.0, 1.0, 0.0);
    diffuseColor.rgb *= mix(0.74, 1.16, st.w) * mix(vec3(0.93, 0.92, 1.07), vec3(1.07, 1.0, 0.92), caveHash(vec2(st.w * 91.0, 3.0))); diffuseColor.rgb *= 1.0 - 0.62 * joint; N3.xz += st.xy * smoothstep(0.075, 0.02, st.z) * 0.55;
    float worn = caveNoise(P * 1.7) * 0.6 + caveNoise(P * 6.0) * 0.4, ed, il = inlay(P, ed) * smoothstep(0.34, 0.56, worn); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.4 * ed * smoothstep(0.34, 0.56, worn)), vec3(0.21, 0.175, 0.135) * (0.6 + 0.6 * worn), il); roughnessFactor = mix(roughnessFactor, 0.45, il);
    vec3 F = caveField(P); mat2 rt = mat2(0.866, 0.5, -0.5, 0.866); vec2 lu = rt * P / 3.2; vec4 ln = texture2D(uLN, lu); vec3 lc = texture2D(uLC, lu).rgb; float rag = caveNoise(P * 0.8 + 9.0) * 0.8 + caveNoise(P * 2.6) * 0.35;
    float heap = max(smoothstep(-0.9, 1.1, F.b + rag - 0.6), smoothstep(1.05, 0.0, F.r + rag * 1.1 - 0.35) * 0.95), m = smoothstep(0.0, 0.10, heap - (1.0 - ln.b) * 0.92 - 0.02) * step(0.05, ln.b); float dustK = smoothstep(0.05, 0.7, heap);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.115, 0.135) * (0.7 + 0.7 * worn), dustK * 0.7); vec2 lxy = (ln.xy * 2.0 - 1.0) * rt; vec3 LN = normalize(vec3(lxy.x, sqrt(max(0.05, 1.0 - dot(lxy, lxy))), lxy.y)); diffuseColor.rgb = mix(diffuseColor.rgb, lc * vec3(0.60, 0.56, 0.58) * (0.65 + 0.6 * ln.b), m); N3 = mix(N3, LN, m); roughnessFactor = mix(roughnessFactor, 0.6, m);
    diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.1, 1.3, F.r)) * mix(0.5, 1.0, smoothstep(0.0, 0.5, F.g)); vec3 nv = (viewMatrix * vec4(normalize(N3), 0.0)).xyz; normal = normalize(normal * 0.6 + nv - (viewMatrix * vec4(0.0, 0.6, 0.0, 0.0)).xyz * 0.6 + nv * 0.3); }`;
const MOONLIGHT = /* glsl */`if (uMoonS > 0.0) { vec2 d = vCave.xz - uMoon.xy; vec2 q = vec2(d.x * uMoon.w - d.y * uMoon.z, dot(d, uMoon.zw) / 1.35) / uMoonS; float r = length(q); if (r < 1.3) { float g = roseG(vec2(q.x, -q.y), 0.030) * (0.8 + 0.2 * caveNoise(vCave.xz * 0.7 + uTimeC * 0.15)); reflectedLight.indirectDiffuse += (min(diffuseColor.rgb, vec3(0.16)) * 0.75 + 0.035) * roseC(q) * (g * 3.1 + 0.16 * smoothstep(1.3, 0.6, r)); } }`;

// ------------------------------------------------------------------ materials (one of each a dungeon)
const SURF = { bone: ['bone', 0.68], stone_smooth: ['stone_smooth', 0.92], timber: ['timber', 0.85], brass: ['brass', 0.42], iron: ['iron', 0.55], wax: ['wax', 0.5], leather: ['leather', 0.8] };
let mats = null;
// mode: '' stands anywhere | 'cut' sinks with the wall behind it (instanced or per-vertex aN) | 'gone' vanishes with that wall
function material(ctx, name, mode = '', turn = false) {
  const key = 'bp' + name + mode + (turn ? 't' : ''), had = mats.get(key); if (had) return had;
  const s = SURF[name], o = { key, cut: !!mode, }; let m;
  if (name === 'glass') m = new THREE.MeshStandardMaterial({ color: '#d8f0e4', vertexColors: false, transparent: true, opacity: 0.26, roughness: 0.12, metalness: 0, depthWrite: false });
  else if (name === 'print') { m = new THREE.MeshStandardMaterial({ map: printed(), vertexColors: true, roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide }); }
  else { m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: s[1], metalness: 0 }); o.surface = 'srfw_' + s[0]; }
  // (three's shader is instanced here: transformed is still the model's own space)
  if (mode === 'gone') o.vertex = '{ float gk = caveCut(aN, (modelMatrix * cutP).xz); transformed.y /= max(gk, 0.01); transformed *= smoothstep(0.45, 0.98, gk); }';
  if (turn) o.vertex = `#ifdef USE_INSTANCING\n { vec3 io = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vec2 to = uHero.xy - io.xz; float dd = length(to), sc = length(instanceMatrix[0].xyz); vec2 lo = vec2(dot(to, instanceMatrix[0].xz), dot(to, instanceMatrix[2].xz)) / sc;
      float an = clamp(atan(lo.x, max(lo.y, 0.02)), -1.25, 1.25) * smoothstep(7.5, 4.0, dd); an += 0.05 * sin(uTimeC * 0.7 + io.x * 3.0 + io.z * 5.0); float ca = cos(an), sa = sin(an); mat3 ry = mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca); transformed = ry * transformed; vNormal = normalize(normalMatrix * (mat3(instanceMatrix) * (ry * objectNormal)));
      transformed.y += smoothstep(3.2, 1.6, dd) * 0.05 * max(0.0, sin(uTimeC * 26.0 + io.x * 7.0)) * step(0.72, fract(uTimeC * 0.37 + io.x * 1.7 + io.z)); }\n#endif\n` + (o.vertex || '');
  ctx.lit(m, o); ctx.keep(m); mats.set(key, m); return m;
}

const sprite = { v: /* glsl */`attribute vec3 iPos, iCol; attribute vec4 iS; attribute vec2 aN; varying vec2 vQ; varying vec3 vCol; varying float vSeed, vK;
  void main() { vQ = position.xy; vCol = iCol; vSeed = iS.y; vK = iS.z; float cut = mix(1.0, smoothstep(0.45, 0.98, caveCut(aN, iPos.xz)), iS.w); vec4 mv = modelViewMatrix * vec4(iPos, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 side = vec3(1.0, 0.0, 0.0);
    mv.xyz += (side * position.x + (isOrthographic ? vec3(0.0, 1.0, 0.0) : up) * position.y) * iS.x * cut; gl_Position = projectionMatrix * mv; }`,
f: /* glsl */`varying vec2 vQ; varying vec3 vCol; varying float vSeed, vK; uniform float uHalo;
  void main() { float t = uTimeC * (vK > 1.5 ? 0.7 : 1.0) + vSeed * 7.0; vec2 p = vQ; float fl = 0.82 + 0.10 * sin(t * 9.0) + 0.08 * sin(t * 23.0 + vSeed);
    float d = length(p * vec2(1.0, 0.9)), halo = pow(max(0.0, 1.0 - d), 2.6) * 0.20 * fl * uHalo; vec3 c = vCol * halo;
    if (vK < 2.5) { vec2 q = p * 7.4; float h = clamp((q.y + 0.62) / 1.9, 0.0, 1.0); q.x += (caveNoise(vec2(vSeed * 31.0, t * 1.9 - q.y * 0.9)) - 0.5) * 0.9 * h; float w = 0.46 * sqrt(max(0.0, h)) * (1.0 - h) * 2.3 + 0.004, b = smoothstep(w, w * 0.25, abs(q.x)) * step(0.0, h) * smoothstep(1.0, 0.75, h) * step(-0.62, q.y);
      vec3 core = mix(vCol * 1.5, vec3(1.0, 0.95, 0.82) * 2.1, smoothstep(w * 0.75, 0.0, abs(q.x)) * smoothstep(0.95, 0.25, h)); c += core * b * fl; }
    if (max(c.r, max(c.g, c.b)) < 0.004) discard; gl_FragColor = vec4(c, 1.0); }` };

// ------------------------------------------------------------------ the build
function build(ctx) {
  const { floor, r, low } = ctx, { rock, pit } = floor, wallH = floor.wallH, group = {}, above = {}, live = [];       // group: only from the ground, above: only from above
  const sample = ctx.sample, grad = (x, z, e = 0.5) => { const gx = sample(rock, x + e, z) - sample(rock, x - e, z), gz = sample(rock, x, z + e) - sample(rock, x, z - e), l = Math.hypot(gx, gz); return l > 1e-6 && l < 100 ? [gx / l, gz / l] : [0, 1]; };
  const flames = [], flame = (x, y, z, s, color, { n = null, kind = 1, k = 1 } = {}) => flames.push({ x, y, z, s, c: C(color).map(v => v * k), n, kind });       // kind 1 candle, 2 soul (slower), 3 only a glow
  const nave = floor.nave, NC = nave && Math.cos(nave.rot), NS = nave && Math.sin(nave.rot), local = (x, z) => { const dx = x - nave.x, dz = z - nave.z; return [dx * NC - dz * NS, dx * NS + dz * NC]; };
  // ---- the vault: smooth, and thrown high over the dragon so its wings and the rose window have a wall to stand on
  const ceilY = (x, z) => { let y = ctx.ceilingAt(x, z) + 0.05; if (nave) { const [lx, lz] = local(x, z), w = smooth(14, 10.5, Math.abs(lx)) * smooth(13, 6, lz) * smooth(-3, -0.5, lz); if (w > 0) { const d = Math.max(0, sample(rock, x, z)); y = Math.max(y, lerp(y, wallH + 8.6 * (1 - Math.exp(-d / 0.35)), w)); } } return y; };
  { const p = ctx.parts.ceiling.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = sample(rock, x, z), l = nave && d < 0.9 ? local(x, z) : null; p.setY(i, l && Math.abs(l[0]) < 8 && l[1] < 6 && l[1] > -2 ? wallH + 9 : d <= 0.05 ? wallH - 0.12 : ceilY(x, z)); } p.needsUpdate = true; ctx.parts.ceiling.geometry.computeVertexNormals(); }

  // What no one can see is not drawn: from the ground, every bunch of things is asked now and then whether rock hides all of it.
  const seen = [], see = (m, only, items) => { let pts = null; if (items) { const n = Math.min(9, items.length); pts = Array.from({ length: n }, (_, i) => { const it = items[Math.floor(i * items.length / n)]; return it.nx === undefined ? [it.x, it.z] : [it.x + it.nx * 0.7, it.z + it.nz * 0.7]; }); } seen.push({ m, only, pts, until: 0 }); };
  let turnOf = 0; const lookFor = (up, time, x, z, cx, cz) => {
    if (!up) for (let k = Math.min(seen.length, Math.max(40, Math.ceil(seen.length / 8))); k > 0; k--) { const o = seen[turnOf = (turnOf + 1) % seen.length]; if (o.pts && o.pts.some(p => { const d = Math.hypot(p[0] - x, p[1] - z); return d < 9 || (d < 50 && (sight(floor, x, z, p[0], p[1]) || sight(floor, cx, cz, p[0], p[1]))); })) o.until = time + 1.5; }
    for (const o of seen) o.m.visible = (o.only === group ? !up : o.only === above ? up : true) && (up || !o.pts || o.until > time);
  };
  const addMesh = (q, mode = '', { n = null, cast = true, only = null, turn, pts = null } = {}) => {        // one part, in the world's space
    const g = ctx.keep(geometry(q)); if (mode) { const a = new Float32Array(q.p.length / 3 * 2); for (let i = 0; i < a.length; i += 2) { a[i] = n[0]; a[i + 1] = n[1]; } g.setAttribute('aN', new THREE.BufferAttribute(a, 2)); } g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material(ctx, q.mat, mode, turn)); m.castShadow = cast && q.mat !== 'glass'; m.receiveShadow = q.mat !== 'glass'; m.matrixAutoUpdate = false; m.name = 'bone:' + q.mat; if (q.mat === 'glass') m.renderOrder = 3; ctx.add(m); see(m, only, pts); return m;
  };
  const addBag = (b, mode, o = {}) => b.parts().map(q => addMesh(q, mode, o));
  /** Many of one thing. items [{ x, y, z, rot, s, nx, nz, tint }]; a mode wants nx, nz: the way its wall faces. */
  const many = (name, parts, items, mode = '', { chunk = 26, cast = true, only = null, turn = false, rx = false } = {}) => {
    if (!items.length) return; const cells = new Map(); for (const it of items) { const k = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
    const base = parts.map(q => ctx.keep(geometry(q))), t = new THREE.Color();
    for (const arr of cells.values()) parts.forEach((q, pi) => {
      let g = base[pi]; if (mode) { g = ctx.keep(new THREE.BufferGeometry()); for (const [k, a] of Object.entries(base[pi].attributes)) g.setAttribute(k, a); g.setIndex(base[pi].index); g.setAttribute('aN', new THREE.InstancedBufferAttribute(Float32Array.from(arr.flatMap(i => [i.nx, i.nz])), 2)); }
      const im = new THREE.InstancedMesh(g, material(ctx, q.mat, mode, turn && q.mat === 'bone'), arr.length); arr.forEach((it, i) => { im.setMatrixAt(i, it.m || mx(it.x, it.y || 0, it.z, it.rx || 0, it.rot || 0, it.rz || 0, it.s ?? 1)); if (it.tint) im.setColorAt(i, t.setRGB(...(Array.isArray(it.tint) ? it.tint : [it.tint, it.tint, it.tint]))); });
      im.castShadow = cast && q.mat !== 'glass'; im.receiveShadow = q.mat !== 'glass'; im.matrixAutoUpdate = false; im.name = 'bone:' + name; if (q.mat === 'glass') im.renderOrder = 3; im.computeBoundingSphere(); ctx.add(im); see(im, only, name === 'stuck' ? null : arr);
    });
  };
  const setOf = kind => floor.sets.filter(s => s.kind === kind), place = (s, lx, lz) => { const c = Math.cos(s.rot), q = Math.sin(s.rot); return [s.x + lx * c + lz * q, s.z - lx * q + lz * c]; }, root = (s, y = 0) => mx(s.x, y, s.z, 0, s.rot, 0);
  const busyWall = [...floor.lights.map(l => [l.x, l.z, 0.75]), ...floor.sets.filter(s => /shelf|coffin|titan|dragon/.test(s.kind)).map(s => [s.x, s.z, { shelf: 1.3, coffin: 0.75, titan: 2.2, dragon: 5.5 }[s.kind]])], clear = (x, z, R = 0) => busyWall.every(b => Math.hypot(b[0] - x, b[1] - z) > b[2] + R);

  // ---- along the walls: pillars of long bones where the bays meet, a rib from each into the vault, watching skulls on the middle shelf
  const pillar = bag(); { const F = 'femur'; for (const x of [-0.16, 0.16]) for (let k = 0; k < 3; k++) pillar.add(F, mx(x, 0.45 + k * 1.18, 0.07, 0, x > 0 ? 0.4 : Math.PI - 0.4, 0, [1.35, 1.14, 1.35]), 0.86 + 0.1 * ((k + (x > 0)) % 2)); for (let k = 0; k < 2; k++) pillar.add('longbone', mx(0, 0.5 + k * 1.75, 0.20, 0, k, 0, [1.7, 1.7, 1.7]), 0.95); pillar.add(box(0.74, 0.46, 0.44, 'stone_smooth', '#5b5566'), mx(0, 0.22, 0.04)).add(box(0.62, 0.12, 0.38, 'stone_smooth', '#6b6478'), mx(0, 0.50, 0.04)).add(box(0.8, 0.2, 0.5, 'stone_smooth', '#5b5566'), mx(0, 4.12, 0.06)).add('skull_lo', mx(0, 3.54, 0.24, 0.12, 0, 0, 0.50)); }
  const pillars = [], ribs = new Map(), stubs = [], watch = [], cloths = [], outline = ctx.fill(k => rock[k]); let bays = 0;
  for (const run of ctx.runs(outline)) {
    let dist = 0; const P = run.v.map(v => [outline.pos[v * 2], outline.pos[v * 2 + 1]]); if (run.closed) P.push(P[0]);
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], l = Math.hypot(bx - ax, bz - az); if (l < 1e-5) continue;
      const at = a => { const t = (a - dist) / l; return [lerp(ax, bx, t), lerp(az, bz, t)]; };
      for (let a = i === 1 ? 0 : Math.ceil(dist / BAY + 1e-6) * BAY; a < dist + l; a += BAY) {          // a bay begins: its pillar and its rib
        const [x, z] = at(a), [nx, nz] = grad(x, z); bays++; if (clear(x, z, 0.35)) { pillars.push({ x, z, nx, nz, rot: Math.atan2(nx, nz), tint: 0.9 + 0.2 * hash(x, z) }); }
        if (clear(x, z, -0.4)) { const pts = [[x + nx * 0.1, 4.0, z + nz * 0.1]]; let px = x + nx * 0.3, pz = z + nz * 0.3, d0 = 0, len = 0; for (let k = 0; k < 24 && len < 8; k++) { const d = sample(rock, px, pz); if (d < d0 + 0.05) { pts.push([px, ceilY(px, pz) - 0.13, pz]); break; } d0 = d; pts.push([px, ceilY(px, pz) - 0.16, pz]); const [gx, gz] = grad(px, pz, 0.4); px += gx * 0.45; pz += gz * 0.45; len += 0.45; }
          if (pts.length > 3) { const key = Math.floor(x / 26) + ',' + Math.floor(z / 26); if (!ribs.has(key)) { const a = []; a.at = []; ribs.set(key, a); } ribs.get(key).at.push({ x, z, nx, nz }); ribs.get(key).push([tube(pts, t => 0.18 * (1 - 0.82 * t * t) + 0.02 * Math.sin(t * 9), 'bone', '#b9a685', '#d9c9a6', { seg: Math.min(16, pts.length + 2), sides: low ? 5 : 7, flat: 0.62 }), mx(), 0.82]); } }
        if (hash(x + 2, z) < 0.6) stubs.push({ x, z, nx, nz, rot: Math.atan2(nx, nz), s: 0.85 + 0.35 * hash(z, x), tint: 0.9 });
      }
      for (let k = Math.ceil((dist / BAY * 15) - 0.5); (k + 0.5) / 15 * BAY < dist + l; k++) {                // the skulls that turn: over the painted ones of the lower shelf
        const a = (k + 0.5) / 15 * BAY; if (a < dist || k % 15 === 0 || k % 15 === 14) continue; const [x, z] = at(a), bay = Math.floor(a / BAY + 1e-4); if (hash(x * 3, z * 3) < (low ? 0.7 : 0.38)) continue;
        const [nx, nz] = grad(x, z); if (!clear(x, z, 0.1)) continue; watch.push({ x: x + nx * 0.06, y: 1.455, z: z + nz * 0.06, nx, nz, rot: Math.atan2(nx, nz) + (hash(z, x) - 0.5) * 0.3, s: 0.335 + 0.05 * hash(x, z), tint: 0.75 + 0.3 * hash(x, 5), bay });
      }
      dist += l;
    }
  }
  many('pillar', pillar.parts(), pillars, 'cut', { cast: false }); many('watch', PARTS.skull_lo, watch.filter(w => stoneBay(w.bay) < 0.5), 'gone', { cast: false, turn: true });
  for (const list of ribs.values()) addMesh(merge(list, 'bone'), '', { cast: false, only: group, pts: list.at });
  { const s = tube([[0, 4.0, 0.05], [0, 4.9, 0.12], [0, 5.55, 0.5], [0, 5.85, 1.05]], t => 0.17 * (1 - 0.75 * t), 'bone', '#a8946f', '#d9c9a6', { seg: 8, sides: 6, flat: 0.65 }); many('stub', [s], stubs, 'gone', { cast: false, only: above }); }

  // ---- the lamps: a shrine of candles, or a skull that burns violet on a bracket of arm bones
  const shrine = bag().add('pelvis', mx(0, 1.0, 0.13, 0.5, 0, 0, 0.95)).add(box(0.72, 0.05, 0.30, 'timber', '#3a2416'), mx(0, 1.40, 0.13)).add('femur', along([-0.42, 1.36, 0.05], [-0.10, 2.36, 0.05], 0.8)).add('femur', along([0.42, 1.36, 0.05], [0.10, 2.36, 0.05], 0.8)).add('skull_jaw', mx(0, 1.50, 0.16, 0.05, 0, 0, 0.36)).add('skull', mx(0, 2.24, 0.10, 0.2, 0, 0, 0.30)).add('candle', mx(-0.24, 1.42, 0.17, 0, 1, 0, 0.62)).add('candle', mx(0.25, 1.42, 0.15, 0, 3, 0, 0.48)).add('candle', mx(0.18, 1.42, 0.24, 0, 2, 0, 0.30));
  const sconce = bag().add('longbone', along([0, 1.05, 0.0], [0, 1.45, 0.34], 0.85)).add('longbone', along([-0.2, 1.7, 0.02], [0, 1.5, 0.34], 0.7)).add('longbone', along([0.2, 1.7, 0.02], [0, 1.5, 0.34], 0.7)).add('vertebra', mx(0, 1.05, 0.04, 1.2, 0, 0, 0.42)).add('skull_jaw', mx(0, 1.52, 0.34, 0.1, 0, 0, 0.44)).add('pelvis', mx(0, 1.88, 0.32, -0.2, 0, 0, 0.42));
  const lampsAt = floor.lights.map(l => { const d = sample(rock, l.x, l.z); return { ...l, x: l.x - l.nx * d, y: 0, z: l.z - l.nz * d, rot: Math.atan2(l.nx, l.nz), warm: C(l.color)[0] > C(l.color)[2] }; });
  many('shrine', shrine.parts(), lampsAt.filter(l => l.warm), 'gone', { cast: false }); many('sconce', sconce.parts(), lampsAt.filter(l => !l.warm), 'gone', { cast: false });
  for (const l of lampsAt) { const n = [l.nx, l.nz], c = Math.cos(l.rot), s = Math.sin(l.rot), at = (x, y, z, q, col, o) => flame(l.x + x * c + z * s, y, l.z - x * s + z * c, q, col, { n, ...o }); if (l.warm) { at(-0.24, 1.76, 0.17, 0.62, WARM); at(0.25, 1.70, 0.15, 0.55, WARM); at(0.18, 1.60, 0.24, 0.42, WARM); at(0, 1.72, 0.22, 2.0, WARM, { kind: 3, k: 0.45 }); } else { at(0, 2.18, 0.34, 1.7, VIOLET, { kind: 2 }); at(0, 1.72, 0.42, 0.9, VIOLET, { kind: 3, k: 1.3 }); } }
  // banners between them
  for (const p of pillars) { const k = hash(p.x + 9, p.z); if (k > 0.24 || sample(rock, p.x + p.nx * 2.4, p.z + p.nz * 2.4) < 1.2) continue; cloths.push({ x: p.x + p.nx * 0.56, y: 3.95, z: p.z + p.nz * 0.56, rot: p.rot, n: [p.nx, p.nz], uv: UV.banner(Math.floor(hash(p.z, p.x) * 4)), w: 1.15, h: 2.3 }); }

  // ---- what stands about (the tables in bone_pantry.js made it solid)
  const props = name => floor.props.filter(p => p.name === name), tint = p => 0.82 + (p.v % 40) / 110;
  const pile = (list, seed) => { let k = seed; const h = () => hash(k++, seed); const b = bag(); list.forEach(([y, n, R, s]) => { for (let i = 0; i < n; i++) { const a = (i + h() * 0.5) / n * TAU + y * 3; b.add('skull_lo', mx(Math.sin(a) * R, y + h() * 0.03, Math.cos(a) * R, 0.15 - h() * 0.5, a + (h() - 0.5) * 0.9, (h() - 0.5) * 0.6, s * (0.9 + h() * 0.2)), 0.8 + h() * 0.3); } }); return b; };
  { const heap = pile([[0, 7, 0.52, 0.40], [0.26, 5, 0.32, 0.38], [0.52, 1, 0.04, 0.42]], 5); for (let i = 0; i < 9; i++) { const a = i * 2.4; heap.add(i % 3 ? 'femur' : 'longbone', along([Math.sin(a) * 0.75, 0.05, Math.cos(a) * 0.75], [Math.sin(a + 2.2) * 0.35, 0.18 + 0.06 * (i % 4), Math.cos(a + 2.2) * 0.35], 0.62), 0.85); } many('heap', heap.parts(), props('heap').map(p => ({ ...p, tint: tint(p) }))); }
  many('tomb', PARTS.tomb, props('tombstone').map(p => ({ ...p, rz: (p.v % 17 - 8) * 0.012, rot: p.rot + Math.PI })));
  { const b = bag().add('cart', mx(0, 0, 0)); for (let i = 0; i < 4; i++) b.add('skull_lo', mx(-0.12 + 0.24 * (i % 2), 0.42 + 0.02 * i, -0.22 + 0.28 * (i >> 1), -0.3, i * 2.1, 0.2, 0.27), 0.9); many('cart', b.parts(), props('cart')); }
  many('candles', PARTS.candles, props('wax')); for (const p of props('wax')) [[0, 0, 0.44], [0.13, 0.05, 0.27], [-0.13, 0.03, 0.33], [0.03, -0.13, 0.20], [-0.07, 0.15, 0.13]].forEach(([x, z, h], i) => { const c = Math.cos(p.rot), s = Math.sin(p.rot); flame(p.x + (x * c + z * s) * p.s, (h + 0.075) * p.s, p.z + (-x * s + z * c) * p.s, 0.5 * p.s, WARM); if (!i) flame(p.x, 0.4 * p.s, p.z, 1.9, WARM, { kind: 3, k: 0.55 }); });
  { const jar = [], can = []; for (const p of props('jars')) { jar.push({ ...p, y: 0, s: p.s * 1.9, tint: tint(p) }); if (p.v % 3 === 0) can.push({ ...p, y: 0.52 * p.s * 0.98, s: p.s * 1.2 }); } for (const p of props('cans')) { const S = p.s * 1.35, w = 0.235; [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [-0.5, 1, 0], [0.5, 1, 0], [0, 2, 0], [-0.5, 0, 1], [0.5, 0, 1], [0, 1, 0.6]].forEach(([x, y, z], i) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), lx = x * w * p.s, lz = (z * 0.9 - 0.25) * w * p.s; if (i > 5 && p.v % 2) return; can.push({ x: p.x + lx * c + lz * s, y: y * 0.21 * S, z: p.z - lx * s + lz * c, rot: p.rot + (hash(p.v, i) - 0.5) * 1.2, s: S }); }); }
    many('jar', PARTS.jar, jar, '', { cast: false }); many('jarglass', PARTS.glass, jar, '', { cast: false }); many('can', [...PARTS.can, ...PARTS.canLabel], can.map(c => ({ ...c, tint: CANS[Math.floor(hash(c.x, c.z) * CANS.length)] }))); }
  { const kinds = ['femur', 'longbone', 'vertebra', 'pelvis'], by = [[], [], [], []]; for (const p of props('loose')) { const k = [0, 0, 1, 1, 1, 2, 2, 3][p.v % 8]; by[k].push({ ...p, y: k < 2 ? 0.035 : 0.05, rx: k < 2 ? Math.PI / 2 : 0.9, s: p.s * [0.5, 0.45, 0.22, 0.42][k], tint: tint(p) * 0.85 }); } kinds.forEach((k, i) => many(k, PARTS[k], by[i], '', { cast: false, chunk: 40 })); }
  many('skullet', PARTS.skull_lo, props('skullet').map(p => ({ ...p, y: -0.02, rx: -0.12, rz: (p.v % 13 - 6) * 0.07, s: p.s * 0.36, tint: tint(p) })), '', { turn: true, cast: false });

  // ---- stocked shelves and standing coffins
  {
    const jar = [], can = [], sk = []; many('shelf', PARTS.shelf, setOf('shelf').map(s => ({ ...s, nx: Math.sin(s.rot), nz: Math.cos(s.rot) })), 'cut');
    for (const s of setOf('shelf')) { const n = { nx: Math.sin(s.rot), nz: Math.cos(s.rot) }, L = s.seed; [0.155, 0.755, 1.335, 1.895].forEach((y, b) => { const kind = hash(L, b); for (let k = 0; k < 8; k++) { const h = hash(L + k, b * 7); if (h < 0.16) continue; const [x, z] = place(s, -0.80 + k * 0.228 + (h - 0.5) * 0.05, 0.28 + (h - 0.5) * 0.10), it = { x, y, z, ...n, rot: s.rot + (hash(k, L) - 0.5) * 0.9 }; if (kind < 0.42) jar.push({ ...it, s: 1.05 + h * 0.25, tint: 0.8 + h * 0.3 }); else if (kind < 0.78) { can.push({ ...it, s: 1.12 }); if (h > 0.6 && b < 3) can.push({ ...it, y: y + 0.236, s: 1.12, rot: it.rot + 1 }); } else sk.push({ ...it, s: 0.30, tint: 0.85 + h * 0.2 }); } }); }
    for (const c of can) c.tint = CANS[Math.floor(hash(Math.round(c.x * 2), Math.round(c.z * 2)) * CANS.length)];
    many('sjar', PARTS.jar, jar, 'gone', { cast: false }); many('sglass', PARTS.glass, jar, 'gone', { cast: false }); many('scan', [...PARTS.can, ...PARTS.canLabel], can, 'gone', { cast: false }); many('sskull', PARTS.skull_lo, sk, 'gone', { cast: false, turn: true });
    const box2 = bag().add('coffin', mx(0, 0, 0.26)).add('torso', mx(0, 0.72, 0.22, 0, 0, 0, 0.92)).add('skull_jaw', mx(0, 1.56, 0.26, 0.1, 0.2, 0.06, 0.34)).add('longbone', along([-0.22, 1.46, 0.24], [-0.27, 0.98, 0.32], 0.6)).add('longbone', along([0.22, 1.46, 0.24], [0.27, 0.98, 0.32], 0.6)).add('longbone', along([-0.27, 0.98, 0.32], [0.06, 1.16, 0.44], 0.5)).add('longbone', along([0.27, 0.98, 0.32], [-0.06, 1.12, 0.45], 0.5)).add('femur', along([-0.12, 0.10, 0.22], [-0.13, 0.76, 0.22], 0.7)).add('femur', along([0.12, 0.10, 0.22], [0.13, 0.76, 0.22], 0.7)).add('coffin_lid', mx(0.62, 0.0, 0.34, -0.12, 0.35, -0.16));
    many('coffin', box2.parts(), setOf('coffin').map(s => ({ ...s, nx: Math.sin(s.rot), nz: Math.cos(s.rot) })), 'cut');
  }

  // ---- the graves: walls of them, coffins sticking out, hands over the edge, mist to the brim
  if (floor.pitKind) {
    const hands = [], stuck = [], brim = ctx.fill(k => Math.min(pit[k], rock[k] + 0.2)), gp = (x, z) => { const e = 0.5, gx = sample(pit, x + e, z) - sample(pit, x - e, z), gz = sample(pit, x, z + e) - sample(pit, x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
    for (const run of ctx.runs(brim)) { let a = 0, next = 0.4; for (let i = 1; i < run.v.length; i++) { const x = brim.pos[run.v[i] * 2], z = brim.pos[run.v[i] * 2 + 1]; a += Math.hypot(x - brim.pos[run.v[i - 1] * 2], z - brim.pos[run.v[i - 1] * 2 + 1]); if (a < next || Math.abs(sample(pit, x, z)) > 0.2) continue; const [gx, gz] = gp(x, z), h = hash(x, z); next = a + 0.55 + h * 1.5; if (floor.bridges.some(b => Math.hypot(b.a[0] - x, b.a[1] - z) < 2 || Math.hypot(b.b[0] - x, b.b[1] - z) < 2)) continue;
      if (h < 0.26) stuck.push({ m: mx(x + gx * 0.55, -1.0 - h * 2.2, z + gz * 0.55, Math.PI / 2 - 0.10, Math.atan2(-gx, -gz), 0, 0.95), x, z }); else hands.push({ x: x - gx * 0.16, y: -0.62 - hash(z, x) * 0.25, z: z - gz * 0.16, rot: Math.atan2(gx, gz) + (hash(z, 3) - 0.5) * 1.2, s: 0.95 + h * 0.35 }); } }
    many('stuck', bag().add('coffin', mx(0, -1, 0)).add('coffin_lid', mx(0.05, -1.1, 0.27, 0.02, 0, 0.05)).parts(), stuck, '', { cast: false }); reach(ctx, hands);
    for (const [y, dens, dir, sc] of [[-1.6, 0.55, 1, 0.20], [-0.95, 0.40, -0.7, 0.30], [-0.30, 0.26, 0.8, 0.42]]) { if (low && y === -0.85) continue; const m = ctx.fill(k => Math.min(0.35 - pit[k], rock[k] + 0.5)); mist(ctx, m, y, dens, dir, sc, 0); }
    mist(ctx, ctx.fill(k => Math.min(2.6 - pit[k], pit[k] + 0.25, rock[k] + 0.3)), 0.10, 0.34, 1, 0.30, 1);
    // souls that have had enough of it
    for (const n of floor.rooms) for (let k = 0; k < 40; k++) { const x = n.cx + (hash(k, n.i) - 0.5) * 2 * n.r, z = n.cz + (hash(n.i, k) - 0.5) * 2 * n.r; if (sample(pit, x, z) < -0.7 && sample(rock, x, z) > 0.5 && live.length < 26) live.push({ x, z, t: hash(x, z) * 9, i: flames.length }), flame(x, -1, z, 1.15, hash(x, 1) < 0.3 ? MOON : VIOLET, { kind: 2 }); }
  }

  // ---- the set pieces
  const lampLit = (s, lx, y, lz, q, col, o) => { const [x, z] = place(s, lx, lz); flame(x, y, z, q, col, o); };
  const signs = [], sign = (s, lx, y, lz, w, h, uv, ry = 0) => { const [x, z] = place(s, lx, lz); signs.push([part(print(w, h, uv), 'print'), mx(x, y, z, 0, s.rot + ry, 0), 1]); };
  for (const s of setOf('gate')) {                 // where you came in: two tusks and a shop sign
    const b = bag(root(s)); for (const k of [-1, 1]) b.add(tube([[1.75 * k, 0, 0], [1.95 * k, 1.3, 0], [1.55 * k, 2.7, 0.02], [0.35 * k, 3.62, 0.05]], t => 0.27 * Math.pow(1 - t, 0.62) + 0.015, 'bone', '#9c8661', '#eadcb8', { seg: 14, sides: 9 }), mx()).add('vertebra', mx(1.75 * k, 0.1, 0, -Math.PI / 2, 0, 0, 0.75), 0.8).add('skull_jaw', mx(1.72 * k, 0.32, 0.32, 0, 0, 0.05 * k, 0.42)); b.add('skull_jaw', mx(0, 3.42, 0.16, 0.2, 0, 0, 0.62)); b.add('longbone', along([-1.55, 2.62, 0.06], [1.55, 2.62, 0.06], 1.6)); addBag(b, '', { pts: [s] });
    const [x, z] = place(s, 0, 0.10); cloths.push({ x, y: 2.6, z, rot: s.rot, n: null, uv: UV.banner(0), w: 1.3, h: 1.3 * 0.92, crop: 0.5 }); for (const k of [-1, 1]) lampLit(s, 1.15 * k, 2.35, 0.1, 0.9, WARM);
  }
  const drawers = []; for (const s of setOf('till')) {      // a counter of bones and the till that rings by itself
    const b = bag(root(s)); counter(b, 1.9, 0.8); b.add('till', mx(0.05, 0.98, 0, 0, 0, 0, 0.92)).add('skull_jaw', mx(-0.68, 1.0, 0.1, 0, 0.5, 0, 0.32)).add('candle', mx(0.72, 0.98, 0.12, 0, 0, 0, 0.7)).add('candle', mx(0.80, 0.98, -0.12, 0, 2, 0, 0.45)).add('candle', mx(-0.82, 0.98, -0.18, 0, 2, 0, 0.55)); addBag(b, '', { pts: [s] });
    lampLit(s, 0.72, 1.34, 0.12, 0.6, WARM); lampLit(s, 0.80, 1.22, -0.12, 0.5, WARM); lampLit(s, -0.82, 1.27, -0.18, 0.55, WARM); const g = new THREE.Group(); g.applyMatrix4(root(s)); for (const q of PARTS.till_drawer) { const m = new THREE.Mesh(ctx.keep(geometry(q)), material(ctx, q.mat)); m.scale.setScalar(0.92); m.position.set(0.05, 0.98, 0); g.add(m); } ctx.add(g); const [gx, gz] = place(s, 0.05, 0.42); drawers.push({ g, s, i: flames.length }); flame(gx, 1.12, gz, 1.6, VIOLET, { kind: 3 });
  }
  for (const s of setOf('pyramid')) { const b = pile([[0, 13, 0.95, 0.46], [0.36, 9, 0.66, 0.44], [0.70, 5, 0.36, 0.43], [1.02, 1, 0, 0.5]], s.seed % 97), B = bag(root(s)); for (const q of b.parts()) B.add(q, mx()); B.add('longbone', along([0.75, 0.3, 0.55], [0.86, 2.15, 0.62], 1.2)); addBag(B, '', { pts: [s] }); sign(s, 0.86, 2.0, 0.70, 1.1, 0.55, UV.sale, 0); }
  for (const s of [...setOf('tomb_a'), ...setOf('tomb_b')]) {
    const a = s.kind === 'tomb_a', b = bag(root(s)).add('sarcophagus', mx(0, 0, 0, 0, 0, 0, 0.95)); for (let i = 0; i < 5; i++) for (const z of [1, -1]) b.add('skull_lo', mx(-0.817 + i * 0.4085, 0.29, 0.47 * z, 0.05, z > 0 ? 0 : Math.PI, 0, 0.27)); if (a) b.add('hand', mx(-0.95, 0.52, 0.40, 0.5, 0.2, 0.3, 0.62)).add('candles', mx(0.55, 0.93, -0.15, 0, 0, 0, 0.8)); else b.add('torso', mx(0.45, 0.93, 0.12, -Math.PI / 2 + 0.05, 0, Math.PI / 2 - 0.16, 0.95)).add('skull_jaw', mx(-0.55, 1.03, 0.25, -Math.PI / 2 + 0.6, 0.2, 1.4, 0.34)).add('candle', mx(-0.95, 0.93, 0.35, 0, 0, 0, 0.7)).add('candle', mx(0.95, 0.93, -0.25, 0, 0, 0, 0.8)); for (const [x, z, h] of [[-1.25, -0.75, 0.5], [1.25, 0.75, 0.42], [1.2, -0.8, 0.36]]) b.add('skull_lo', mx(x, 0, z, -0.1, x + z, 0, h), 0.9); addBag(b, '', { pts: [s] });
    if (a) for (const [x, z, h] of [[0, 0, 0.44], [0.13, 0.05, 0.27], [-0.13, 0.03, 0.33], [0.03, -0.13, 0.20]]) lampLit(s, 0.55 + x * 0.8, 0.93 + (h + 0.075) * 0.8, -0.15 + z * 0.8, 0.5, WARM); else { lampLit(s, -0.95, 1.30, 0.35, 0.6, WARM); lampLit(s, 0.95, 1.35, -0.25, 0.6, WARM); } lampLit(s, 0, 1.3, 0, 2.6, a ? WARM : VIOLET, { kind: 3, k: 0.5 });
  }
  const eyes = []; for (const s of setOf('titan')) {      // somebody very large shopped here once
    const n = [Math.sin(s.rot), Math.cos(s.rot)], S = 3.3, b = bag(root(s)).add('titan', mx(0, 0.26, 0.42, 0.10, 0, 0.05, S)); for (const [x, z, q] of [[-1.35, 1.1, 0.5], [1.4, 0.95, 0.46], [-1.7, 0.6, 0.4], [1.75, 0.5, 0.42]]) b.add('skull_lo', mx(x, 0, z, -0.15, x * 0.4, 0, q), 0.9); for (const [x, y, z, q] of [[-0.55, 3.45, 0.55, 1.2], [-0.2, 3.62, 0.35, 0.9], [0.35, 3.58, 0.45, 1.3], [0.75, 3.35, 0.2, 0.8], [0, 3.6, 0.75, 0.7]]) { b.add('candle', mx(x, y, z, 0, x * 9, 0, q)); lampLit(s, x, y + 0.52 * q, z, 0.8, WARM, { n }); } addBag(b, 'cut', { n, pts: [{ x: s.x, z: s.z, nx: n[0], nz: n[1] }] });
    for (const k of [-1, 1]) { eyes.push({ i: flames.length, s, lx: 0.44 * k, y: 1.72, lz: 1.25 }); lampLit(s, 0.44 * k, 1.72, 1.25, 1.1, VIOLET, { n, kind: 3, k: 1.3 }); lampLit(s, 0.44 * k, 1.66, 1.15, 1.3, VIOLET, { n, kind: 2 }); } lampLit(s, 0, 0.62, 1.4, 1.5, WARM, { n, kind: 3, k: 0.4 });
  }
  const bossRoom = floor.rooms.at(-1), tall = []; if (nave) dragon(setOf('dragon')[0]);

  // chandeliers, and in the gulf coffins on chains: from the ground only
  const hang = []; for (const n of floor.rooms) { if (n.type === 'start' || n.type === 'side') continue; const at = n.type === 'boss' ? [0, 1, 2].map(k => [n.cx + Math.sin(k * 2.1 + 1) * n.r * 0.42, n.cz + Math.cos(k * 2.1 + 1) * n.r * 0.42, 1.35]) : n.type === 'gulf' ? [] : [[n.cx, n.cz, 1]]; for (const [x, z, k] of at) if (sample(rock, x, z) > 2.5) hang.push([x, z, k]); }
  if (hang.length) {
    const b = bag(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, a2 = (i + 1) / 10 * TAU, R = 0.95, p = q => [Math.sin(q) * R, 0, Math.cos(q) * R]; b.add('femur', along(p(a), p(a2), 0.62)); b.add('skull_lo', mx(Math.sin(a) * R, 0.02, Math.cos(a) * R, 0, a, 0, 0.30)); b.add('candle', mx(Math.sin(a) * R, 0.29, Math.cos(a) * R, 0, a, 0, 0.42)); if (i % 2) b.add('longbone', along([Math.sin(a) * R, 0.05, Math.cos(a) * R], [0, 1.1, 0], 0.6)); } b.add('vertebra', mx(0, 1.05, 0, Math.PI / 2, 0, 0, 0.45)).add('skull_jaw', mx(0, -0.30, 0, 0, 0, 0, 0.42)).add('vertebra', mx(0, 0.12, 0, Math.PI / 2, 0, 0, 0.35)); for (let i = 0; i < 5; i++) b.add('longbone', along([0, 0.1, 0], [Math.sin(i * 1.257) * 0.95, 0.02, Math.cos(i * 1.257) * 0.95], 0.5));
    const items = hang.map(([x, z, s]) => ({ x, z, s, y: Math.max(3.4, ceilY(x, z) - 2.6 * s) })); many('chandelier', b.parts(), items, '', { cast: false, only: group }); const ch = []; for (const it of items) { ch.push([tube([[it.x, it.y + 1.0 * it.s, it.z], [it.x, ceilY(it.x, it.z) + 0.2, it.z]], 0.035, 'iron', '#2c2a33', '#2c2a33', { seg: 2, sides: 4 }), mx()]); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; flame(it.x + Math.sin(a) * 0.95 * it.s, it.y + 0.53 * it.s, it.z + Math.cos(a) * 0.95 * it.s, 0.6, WARM); flames.at(-1).ground = true; } } addMesh(merge(ch, 'iron'), '', { cast: false, only: group });
  }
  { const g = floor.rooms.filter(n => n.type === 'gulf'), ch = [], cof = []; for (const n of g) for (let k = 0; k < 9; k++) { const x = n.cx + (hash(k, 3) - 0.5) * n.r * 1.4, z = n.cz + (hash(3, k) - 0.5) * n.r * 1.4; if (sample(pit, x, z) > -0.8 || sample(rock, x, z) < 1.5 || floor.bridges.some(b => Math.hypot(b.a[0] + (b.b[0] - b.a[0]) * 0.5 - x, b.a[1] + (b.b[1] - b.a[1]) * 0.5 - z) < 2.6)) continue; const y = 1.4 + hash(k, 8) * 1.8, top = ceilY(x, z); cof.push({ x, y, z, rot: hash(k, 1) * 6, s: 0.95, rz: 0.06 }); ch.push([tube([[x, y + 1.9, z], [x, top, z]], 0.03, 'iron', '#2c2a33', '#2c2a33', { seg: 2, sides: 4 }), mx()]); } if (cof.length) { many('hung', bag().add('coffin', mx()).add('torso', mx(0, 0.72, 0, 0, 0, 0, 0.9)).add('skull_jaw', mx(0, 1.5, 0.05, 0.4, 0, 0.1, 0.34)).parts(), cof, '', { only: group, cast: false }); addMesh(merge(ch, 'iron'), '', { cast: false, only: group }); } }

  // the cloths, all in one mesh that sways, and the signs
  if (cloths.length) { const list = [], N = [], W = []; for (const c of cloths) { const uv = c.crop ? [c.uv[0], c.uv[1] + c.uv[3] * (1 - c.crop), c.uv[2], c.uv[3] * c.crop] : c.uv, g = print(c.w, c.h, uv, { nx: 4, ny: 6, hang: true }); list.push([part(g, 'print'), mx(c.x, c.y, c.z, 0, c.rot, 0), 0.9]); for (let j = 0; j <= 6; j++) for (let i = 0; i <= 4; i++) { N.push(...(c.n || [0, 0])); W.push(j / 6 * (0.5 + c.h * 0.25), c.n ? 1 : 0); } g.dispose(); } clothMesh(ctx, merge(list, 'print'), N, W); }
  if (signs.length) addMesh(merge(signs, 'print'));

  // ---- all the flames in one draw
  const fx = sprites(ctx, flames), ceilingFlames = flames.map((f, i) => f.ground ? i : -1).filter(i => i >= 0), wasUp = { v: null };
  return {
    update(dt, { hero, camera, time, above: up }) {
      if (wasUp.v !== up) { wasUp.v = up; for (const o of seen) o.until = time + 0.4; for (const i of ceilingFlames) fx.size(i, up ? 0 : flames[i].s); }
      const hx = hero?.x ?? 0, hz = hero?.z ?? 0; lookFor(up, time, hx, hz, camera.position.x, camera.position.z);
      if (tall.length) { const near = !up || Math.hypot(hx - bossRoom.cx, hz - bossRoom.cz) < bossRoom.r + 2; for (const m of tall) m.visible = near; }
      for (const d of drawers) { const q = Math.hypot(hx - d.s.x, hz - d.s.z), beat = (time * 0.13 + hash(d.s.seed)) % 1, ring = Math.max(smooth(5, 2.6, q), beat < 0.12 ? Math.sin(beat / 0.12 * Math.PI) : 0); d.o = lerp(d.o || 0, ring, Math.min(1, dt * 14)); const c = Math.cos(d.s.rot), s = Math.sin(d.s.rot), k = d.o * 0.30; d.g.position.set(d.s.x + s * k, Math.sin(time * 60) * 0.006 * (d.o > 0.05 && d.o < 0.95), d.s.z + c * k); fx.size(d.i, 0.4 + 1.6 * d.o); }
      for (const e of eyes) { const [x, z] = place(e.s, 0, e.lz), a = Math.atan2(hx - x, hz - z) - e.s.rot, k = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1, 1) * 0.16 * (e.k || 1), [px, pz] = place(e.s, e.lx + k, e.lz); fx.move(e.i, px, e.y, pz); }
      for (const w of live) { w.t += dt * (0.35 + (w.i % 5) * 0.07); const k = (w.t % 9) / 9; fx.move(w.i, w.x + Math.sin(w.t * 1.7) * 0.5 * k, -1.4 + k * 5.2, w.z + Math.cos(w.t * 1.3) * 0.5 * k); fx.size(w.i, 1.15 * Math.sin(k * Math.PI) ** 0.7); }
      fx.flush();
    },
    dispose() {},
  };

  // The boss's nave: a dragon that died against the wall and was built into it, a rose window over it, its altar a checkout.
  function dragon(s) {
    const n = [Math.sin(s.rot), Math.cos(s.rot)], O = { n }, wz = []; for (let i = 0; i <= 48; i++) { const lx = -12 + i / 2; let z = 9; while (z > -3) { const [x, y] = place(s, lx, z); if (sample(rock, x, y) < 0.05) break; z -= 0.2; } wz.push(z); }
    const wallZ = lx => { const u = clamp((lx + 12) * 2, 0, 47.999), i = Math.floor(u); return lerp(wz[i], wz[i + 1], u - i); }, z0 = Math.max(...[-2, -1, 0, 1, 2].map(wallZ));
    // the wall goes on up: a gable of stocked bones, trimmed with skulls
    const top = x => wallH + 8.3 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / 8.2, 2.3)), 0.62), P = [], NN = [], K = [], UVs = [], A = [], I = [], cols = 34, rows = 10;
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) { const lx = -8.2 + 16.4 * i / cols, y = lerp(3.9, top(lx), j / rows), [x, z] = place(s, lx, wallZ(lx) + 0.10 - (Math.abs(lx) > 7.6 ? 0.6 : 0)); P.push(x, y, z); NN.push(n[0], 0, n[1]); K.push(0.34, 0.32, 0.38); UVs.push(lx + 50.4 + (lx < 0 ? 0 : 0), y); A.push(...n); if (i && j) { const a = (i - 1) * (rows + 1) + j - 1, b = a + rows + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } }
    { const g = ctx.keep(new THREE.BufferGeometry()); for (const [k, a, q] of [['position', P, 3], ['normal', NN, 3], ['color', K, 3], ['uv', UVs, 2], ['aN', A, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, q)); g.setIndex(I); const m = new THREE.Mesh(g, ctx.parts.gable); m.matrixAutoUpdate = false; m.name = 'bone:gable'; m.receiveShadow = true; ctx.add(m); tall.push(m); }
    { const Q = P.slice(), D = []; for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) { const k = (i * (rows + 1) + j) * 3; Q[k] -= n[0] * 0.12; Q[k + 1] = lerp(3.9, wallH + 9.2, j / rows); Q[k + 2] -= n[1] * 0.12; D.push(0.05, 0.045, 0.075); } addMesh({ mat: 'stone_smooth', p: Float32Array.from(Q), n: Float32Array.from(NN), c: Float32Array.from(D), i: I, uv: null }, '', { cast: false, only: group }); }       // (what is above it, from the ground)
    const b = bag(root(s)), T = bag(root(s)), ry = 7.9, RR = 2.75, rz = z0 + 0.34;
    for (let i = 0; i <= 40; i++) { const lx = -8.0 + i * 0.4, y = top(lx); T.add('skull_lo', mx(lx, y - 0.2, wallZ(lx) + 0.2, 0.1, 0, -lx * 0.05, 0.46), 0.9 + 0.1 * (i % 2)); } for (const k of [-1, 1]) T.add(tube([0, 2, 4, 5.6, 6.8, 7.8].map(x => [x * k, top(x) + 0.12, wallZ(x * k) + 0.16]), 0.17, 'bone', '#d9c9a6', '#a8946f', { seg: 16, sides: 7 }), mx());
    // the window: spokes of arm bones, a rim of skulls, moonlit glass
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, c = Math.cos(a), q = Math.sin(a); T.add('skull_lo', mx(c * RR * 1.06, ry + q * RR * 1.06 - 0.2, rz + 0.06, 0.05, 0, 0, 0.44)); if (i % 2 === 0) { const a1 = a + TAU / 24; T.add('longbone', along([Math.cos(a1) * RR * 0.22, ry + Math.sin(a1) * RR * 0.22, rz], [Math.cos(a1) * RR * 0.97, ry + Math.sin(a1) * RR * 0.97, rz], 0.85)); } }
    T.add(tube(Array.from({ length: 17 }, (_, i) => [Math.cos(i / 16 * TAU) * RR * 0.21, ry + Math.sin(i / 16 * TAU) * RR * 0.21, rz]), 0.09, 'bone', '#e5d8b8', '#e5d8b8', { seg: 24, sides: 6 }), mx()); T.add(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * TAU) * RR * 1.2, ry + Math.sin(i / 24 * TAU) * RR * 1.2, rz - 0.04]), 0.13, 'bone', '#c8b792', '#c8b792', { seg: 40, sides: 6 }), mx());
    const glass = new THREE.Mesh(ctx.keep(new THREE.CircleGeometry(RR * 1.05, 48)), ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...ctx.U }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vP; ${ctx.GLSL} ${ROSE} void main() { vec2 p = vP / ${RR.toFixed(2)}; float g = roseG(p, 0.012); vec3 c = roseC(p) * (0.85 + 0.35 * caveNoise(p * 9.0) + 0.12 * sin(uTimeC * 0.6)); gl_FragColor = vec4(mix(vec3(0.030, 0.024, 0.05), c * 2.3, g), 1.0); }` }))); glass.applyMatrix4(root(s).multiply(mx(0, ry, rz - 0.10))); glass.name = 'bone:rose'; ctx.add(glass); tall.push(glass);
    // the dragon: skull over the altar, neck back into the wall, ribs round it, wings along it
    const hd = mx(0, 3.35, 3.15, 0.20, 0, 0, 1.62); b.add('dragon', hd).add('djaw', hd.clone().multiply(mx(0, -0.16, -0.10, 0.36, 0, 0, 1)));
    const neck = new THREE.CatmullRomCurve3([[0, 3.75, 1.9], [0, 4.5, 1.15], [0, 5.0, z0 + 0.55], [0, 4.3, z0 + 0.35], [0, 2.6, z0 + 0.35], [0, 0.7, z0 + 0.35]].map(p => new THREE.Vector3(...p))); for (let i = 0; i < 13; i++) { const t = i / 12, p = neck.getPoint(t), d = neck.getTangent(t); b.add('vertebra', mx(p.x, p.y, p.z, Math.atan2(-d.y, Math.hypot(d.x, d.z)) + (d.z < 0 ? 0 : 0), d.z < 0 ? Math.PI : 0, 0, 0.98 - 0.02 * i), 0.95); }
    for (const k of [-1, 1]) {
      for (let i = 0; i < 6; i++) { const y = 4.7 - i * 0.62, w = 3.1 - Math.abs(i - 2) * 0.32; b.add(tube([[0.2 * k, y, z0 + 0.35], [w * 0.55 * k, y + 0.42, wallZ(w * 0.55 * k) + 0.42], [w * k, y - 0.25, wallZ(w * k) + 0.55], [w * 0.98 * k, y - 1.15, wallZ(w * k) + 1.05]].map(p => [p[0], Math.max(0.12, p[1]), p[2]]), t => 0.17 * (1 - 0.62 * t), 'bone', '#b7a37d', '#e2d4b0', { seg: 14, sides: 7, flat: 0.7 }), mx()); }
      const at = (x, y, o = 0.55) => [x * k, y, wallZ(x * k) + o], sh = at(1.7, 5.2, 0.7), el = at(4.6, 7.4), wr = at(7.6, 6.9); T.add('longbone', along(sh, el, 5.2)).add('longbone', along(el, wr, 4.3)).add('skull_lo', mx(el[0], el[1] - 0.15, el[2] + 0.2, 0, 0, 0, 0.4)); b.add('longbone', along(at(0.5, 4.7, 0.6), sh, 3.2));
      for (const [x, y, x2, y2] of [[9.4, 8.2, 11.4, 6.4], [9.3, 6.4, 11.3, 4.0], [8.5, 5.2, 9.7, 2.7], [7.2, 5.0, 7.5, 2.5], [6.0, 5.3, 5.5, 2.7]]) { const m = at(x, y), e = at(x2, y2, 0.45); T.add('longbone', along(wr, m, 3.0)).add('longbone', along(m, e, 2.2)); }
      b.add('claw', mx(4.0 * k, 0, 1.75, 0, -0.18 * k, 0, 1.12)); b.add('longbone', along([4.0 * k, 0.8, 1.2], at(3.3, 3.4, 0.9), 2.7)).add('longbone', along(at(3.3, 3.4, 0.9), sh, 3.0));
      eyes.push({ i: flames.length, s, lx: 0.62 * k, y: 4.0, lz: 3.05, k: 0.7 }); lampLit(s, 0.62 * k, 4.0, 3.05, 1.6, VIOLET, { kind: 3, k: 1.5 }); lampLit(s, 0.62 * k, 3.95, 3.05, 1.8, VIOLET, { kind: 2 });
      for (const [x, z, h] of [[2.75, 4.9, 1.25], [3.1, 5.4, 0.8], [2.7, 5.5, 0.55]]) { b.add('candle', mx(x * k, 0, z, 0, x, 0, [1.3, h * 1.7, 1.3])); lampLit(s, x * k, h * 0.82, z, 0.85, WARM); }
    }
    lampLit(s, 0, 2.9, 4.4, 2.4, VIOLET, { kind: 3, k: 0.6 }); addBag(b, 'cut', O); for (const m of addBag(T, 'cut', O)) tall.push(m);
    // the altar: a checkout, the belt still running
    const c = bag(root(s).multiply(mx(0, 0, 4.6))); counter(c, 5.0, 1.15, 1.06); c.add('till', mx(1.75, 1.06, 0.0, 0, 0, 0, 1)).add('till_drawer', mx(1.75, 1.06, 0.26)).add('skull_jaw', mx(-2.2, 1.06, 0.1, 0, 0.4, 0, 0.40)).add('candles', mx(-2.15, 1.06, -0.32, 0, 1, 0, 0.9)).add('longbone', along([2.35, 1.0, -0.4], [2.35, 3.0, -0.4], 1.5)); for (const [q, x, z, k] of [['jar', -1.45, 0.08, 1.3], ['can', -0.95, -0.1, 1.3], ['canLabel', -0.95, -0.1, 1.3], ['can', -0.70, 0.12, 1.3], ['canLabel', -0.70, 0.12, 1.3], ['skull', -0.1, 0, 0.34], ['jar', 0.55, -0.06, 1.1]]) c.add(q, mx(x, 1.08, z, 0, x * 2, 0, k)); c.add('femur', along([0.75, 1.12, 0.2], [1.2, 1.12, -0.15], 0.6)); addBag(c); sign(s, 2.35, 2.75, 4.28, 1.25, 0.62, UV.lane, 0); lampLit(s, 2.35, 2.75, 4.35, 2.4, VIOLET, { kind: 3, k: 0.6 }); for (const [x, z, h] of [[0, 0, 0.44], [0.13, 0.05, 0.27], [-0.13, 0.03, 0.33]]) lampLit(s, -2.15 + x, 1.06 + (h + 0.075) * 0.9, 4.28 + z, 0.6, WARM);
    const m = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(3.1, 0.62).rotateX(-Math.PI / 2)), ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ color: '#1b1722', roughness: 0.5 }), { key: 'bpbelt', pars: 'varying vec2 vWuv;', vertex: 'vWuv = position.xz;', fragment: 'diffuseColor.rgb *= 0.7 + 0.9 * smoothstep(0.46, 0.5, abs(fract((vWuv.x + uTimeC * 0.18) * 4.0) - 0.5));' }))); m.applyMatrix4(root(s).multiply(mx(-0.35, 1.075, 4.6))); ctx.add(m);
    // the moon comes in through the window and lies on the floor
    const c0 = place(s, 0, Math.min(bossRoom.r * 0.95, 14.5)), S = 4.6; U.uMoon.value.set(c0[0], c0[1], n[0], n[1]); U.uMoonS.value = S;
    { const seg = 40, bp = [], bi = [], bq = []; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), [x, z] = place(s, ca * RR * 0.95, rz + 0.05), [X, Z] = [c0[0] + ca * S * n[1] - sa * S * 1.35 * n[0], c0[1] - ca * S * n[0] - sa * S * 1.35 * n[1]]; bp.push(x, ry + sa * RR * 0.95, z, X, 0.05, Z); bq.push(i / seg, 0, i / seg, 1); if (i) { const k = i * 2; bi.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
      const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(bq, 2)); g.setIndex(bi);
      const beam = new THREE.Mesh(g, ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...ctx.U }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vQ; varying vec3 vW; void main() { vQ = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vQ; varying vec3 vW; ${ctx.GLSL} void main() { float s = pow(0.5 + 0.5 * cos(vQ.x * 6.2831853 * 12.0), 1.5) * 0.7 + 0.3; float d = 0.7 + 0.6 * caveNoise(vW.xz * 0.5 + vec2(uTimeC * 0.12, vW.y * 0.4)); vec3 c = mix(vec3(0.45, 0.62, 1.0), vec3(0.55, 0.42, 1.0), 0.5 + 0.5 * sin(vQ.x * 75.0)); vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), V = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - vW); float e = pow(abs(dot(N, V)), 1.6) * smoothstep(0.5, 5.0, isOrthographic ? 9.0 : distance(cameraPosition, vW)); gl_FragColor = vec4(c * s * d * e * 0.13 * (1.0 - 0.8 * vQ.y), 1.0); }` }))); beam.renderOrder = 6; beam.name = 'bone:beam'; beam.frustumCulled = false; ctx.add(beam); tall.push(beam); }
  }
}
const CANS = [[1, 0.93, 0.82], [0.78, 0.62, 1.0], [1.0, 0.60, 0.50], [0.62, 0.80, 1.0], [1.0, 0.82, 0.45]];
// Which bays are plain stone: the same hash as the wall's shader (caveHash(vec2(bay, 3.7)) < 0.30).
function stoneBay(b) { const f = v => v - Math.floor(v), x = f(b * 0.1031), y = f(3.7 * 0.1031), z = x, d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33); return f((x + d + y + d) * (z + d)) < 0.30 ? 1 : 0; }
// A counter with a front of thigh bones and skulls under a stone slab.
function counter(b, w, d, h = 0.98) {
  b.add(box(w, 0.13, d, 'stone_smooth', '#6d667a'), mx(0, h - 0.065, 0)).add(box(w - 0.1, h - 0.1, d - 0.22, 'timber', '#1d1220'), mx(0, (h - 0.1) / 2, 0)).add(box(w, 0.10, d, 'stone_smooth', '#4d4859'), mx(0, 0.05, 0));
  const n = Math.round(w / 0.23); for (const z of [1, -1]) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * (w - 0.12) - (w - 0.12) / 2; if (i % 4 === 1) b.add('skull_lo', mx(x, h - 0.44, z * (d / 2 - 0.13), 0.05, z > 0 ? 0 : Math.PI, 0, 0.30)).add('longbone', along([x - 0.09, 0.12, z * (d / 2 - 0.08)], [x + 0.09, h - 0.44, z * (d / 2 - 0.08)], 0.55)).add('longbone', along([x + 0.09, 0.12, z * (d / 2 - 0.06)], [x - 0.09, h - 0.44, z * (d / 2 - 0.06)], 0.55)); else b.add('femur', along([x, 0.09, z * (d / 2 - 0.08)], [x, h - 0.12, z * (d / 2 - 0.08)], 0.72, i), 0.8 + 0.2 * hash(i, w)); }
  for (const x of [-1, 1]) for (let i = 0; i < Math.round(d / 0.24); i++) b.add('femur', along([x * (w / 2 - 0.08), 0.09, (i + 0.5) * 0.24 - d / 2], [x * (w / 2 - 0.08), h - 0.12, (i + 0.5) * 0.24 - d / 2], 0.7, i), 0.85);
}
// Arms out of the graves: they sway, and lean and stretch for whoever comes near.
function reach(ctx, items) {
  if (!items.length) return; const key = 'bphand', m = ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { key, surface: 'srfw_bone', vertex: `{ vec3 io = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float sc = length(instanceMatrix[0].xyz), sd = io.x * 3.1 + io.z * 1.7; vec2 to = uHero.xy - io.xz; float dd = length(to), k = smoothstep(5.5, 1.6, dd), y = transformed.y; to /= max(dd, 0.01); vec2 lo = vec2(dot(to, instanceMatrix[0].xz), dot(to, instanceMatrix[2].xz)) / sc;
    float t = uTimeC * (0.9 + 1.6 * k) + sd; transformed.xz += (lo * (0.10 + 0.55 * k) + vec2(sin(t), cos(t * 0.8)) * (0.07 + 0.05 * k)) * y * y; transformed.xz += (vec2(sin(t * 3.0 + y * 4.0), 0.0)) * 0.03 * k * smoothstep(0.6, 1.0, y); transformed.y += (k - 0.55) * 0.34 + 0.05 * sin(t * 0.7); }` }));
  const cells = new Map(); for (const it of items) { const k = Math.floor(it.x / 30) + ',' + Math.floor(it.z / 30); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
  const g = ctx.keep(geometry(PARTS.hand[0])); for (const a of cells.values()) { const im = new THREE.InstancedMesh(g, m, a.length); a.forEach((it, i) => im.setMatrixAt(i, mx(it.x, it.y, it.z, 0, it.rot, 0, it.s))); im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'bone:hand'; im.matrixAutoUpdate = false; ctx.add(im); }
}
// A sheet of moving mist over a filled shape. spill 0: inside the graves, 1: what has got out and runs along the floor.
function mist(ctx, m, y, dens, dir, sc, spill) {
  if (!m.tri.length) return; const P = []; for (let i = 0; i < m.pos.length; i += 2) P.push(m.pos[i], y, m.pos[i + 1]); const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(m.tri);
  const mt = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...ctx.U }, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vW; ${ctx.GLSL} void main() { vec3 f = caveField(vW.xz); vec2 p = vW.xz * ${sc.toFixed(2)}, w = vec2(uTimeC * ${(0.07 * dir).toFixed(3)}, uTimeC * 0.05); float n = caveNoise(p * 1.7 + w + caveNoise(p * 3.1 - w) * 1.4) * 0.6 + caveNoise(p * 5.3 - w * 2.0) * 0.4;
    float a = ${spill ? 'smoothstep(2.4, 0.0, f.g + n * 1.2) * smoothstep(0.25, 0.7, n) * smoothstep(-0.25, 0.15, f.g)' : 'smoothstep(0.38, 0.78, n) * smoothstep(0.3, -0.5, f.g)'} * ${dens.toFixed(2)}; a *= mix(0.35, 1.0, smoothstep(0.5, 2.0, distance(vW.xz, uHero.xy))) * smoothstep(-0.4, 0.3, f.r);
    vec3 c = mix(vec3(0.20, 0.13, 0.40), vec3(0.58, 0.50, 0.92), n * n * 1.3) * 0.30 + caveLight(vec3(vW.x, 0.4, vW.z), vec3(0.0, 1.0, 0.0)) * 0.12; gl_FragColor = vec4(c, a); }` })); const o = new THREE.Mesh(g, mt); o.renderOrder = 4 + y * 0.1; o.matrixAutoUpdate = false; o.name = 'bone:mist'; ctx.add(o);
}
function clothMesh(ctx, q, N, W) {
  const g = ctx.keep(geometry(q)); g.setAttribute('aN', new THREE.Float32BufferAttribute(N, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2));
  const m = ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: printed(), vertexColors: true, roughness: 0.92, alphaTest: 0.5, side: THREE.DoubleSide }), { key: 'bpcloth', pars: '#ifdef CLOTHV\n attribute vec2 aN, aW;\n#endif', vertex: '{ float k = mix(1.0, smoothstep(0.45, 0.98, caveCut(aN, position.xz)), aW.y); transformed.y = mix(-0.2, transformed.y, k); vec3 on = objectNormal; float t = uTimeC * 1.1 + transformed.x * 0.8 + transformed.z * 0.6; transformed += on * (sin(t + aW.x * 2.6) * 0.09 + sin(t * 2.3 + aW.x * 5.0) * 0.03 + 0.04) * aW.x * k; }' }));
  const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev(s, r); s.vertexShader = '#define CLOTHV\n' + s.vertexShader; }; const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = false; o.name = 'bone:cloth'; ctx.add(o);
}
function sprites(ctx, list) {
  const g = ctx.keep(new THREE.InstancedBufferGeometry()), n = list.length; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const P = new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => [f.x, f.y, f.z])), 3), S = new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => [f.s, hash(f.x, f.z), f.kind, f.n ? 1 : 0])), 4); g.setAttribute('iPos', P); g.setAttribute('iS', S); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => f.c)), 3)); g.setAttribute('aN', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => f.n || [0, 0])), 2));
  const m = ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...ctx.U, uHalo: { value: 1 } }, vertexShader: ctx.GLSL.replace('uniform vec4 uBox', 'uniform vec4 uBox') + sprite.v, fragmentShader: ctx.GLSL + sprite.f, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 7; o.matrixAutoUpdate = false; o.name = 'bone:flames'; ctx.add(o); let dirty = false;
  return { move(i, x, y, z) { P.setXYZ(i, x, y, z); dirty = true; }, size(i, s) { S.setX(i, s); dirty = true; }, flush() { if (dirty) { P.needsUpdate = S.needsUpdate = true; dirty = false; } } };
}
// A spine to walk on: the deck is lashed long bones, the ribs are its rails.
function bridge(ctx, b) {
  mats ||= new Map(); const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), w = b.w, q = bag(mx((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2, 0, Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]), 0)), n = Math.round(L / 0.17), v = Math.round(L / 0.72);
  for (let i = 0; i < n; i++) { const z = (i + 0.5) / n * L - L / 2, h = hash(i, L); q.add(h < 0.3 ? 'femur' : 'longbone', along([-w / 2 - 0.12 * h, -0.075 + 0.02 * h, z], [w / 2 + 0.12 * hash(i, 2), -0.075 + 0.02 * hash(i, 3), z + (h - 0.5) * 0.1], 1.02, i), 0.62 + 0.28 * h); }
  for (let i = 0; i < v; i++) { const z = (i + 0.5) / v * L - L / 2; q.add('vertebra', mx(0, -0.52, z, 0, 0, Math.PI, [1.25, 1.1, 1.35]), 0.85); const [X, Z] = [lerp(b.a[0], b.b[0], (i + 0.5) / v), lerp(b.a[1], b.b[1], (i + 0.5) / v)]; if (ctx.sample(ctx.floor.pit, X, Z) < 0.1) for (const k of [-1, 1]) q.add(tube([[0.25 * k, -0.5, z], [w * 0.5 * k, -0.42, z], [(w / 2 + 0.36) * k, 0.16, z + 0.05], [(w / 2 + 0.34) * k, 0.72, z + 0.12], [(w / 2 + 0.08) * k, 1.12 + 0.12 * hash(i, k), z + 0.18]], t => 0.095 * (1 - 0.68 * t), 'bone', '#9b8764', '#eadcb8', { seg: 10, sides: 6, flat: 0.7 }), mx()); }
  for (const k of [-1, 1]) for (const e of [-1, 1]) q.add('skull_jaw', mx((w / 2 + 0.25) * k, 0.02, (L / 2 - 0.55) * e, 0, e > 0 ? 0 : Math.PI, 0, 0.52)).add('candle', mx((w / 2 + 0.25) * k, 0.52, (L / 2 - 0.55) * e, 0, 0, 0, 0.5));
  const g = new THREE.Group(); for (const p of q.parts()) { const m = new THREE.Mesh(ctx.keep(geometry(p)), material(ctx, p.mat)); m.castShadow = m.receiveShadow = true; m.name = 'bone:bridge'; g.add(m); } return g;
}

const wallMat = (key, low) => ctx => { mats ||= new Map(); return ctx.material({ surface: 'srf_stone_block', cut: true, key, uniforms: U, pars: WALL_PARS, vertex: 'vWuv = uv;', emissive: wallBones(ctx.low ? 6 : 18) }, { side: THREE.DoubleSide }); };
export default {
  look: {
    theme: { hemi: ['#7a78b0', '#2e2636', 0.95], key: ['#a9a6e0', 0.75], bg: '#06050b', mist: 0.10, vignette: 0.42 },
    hero: ['#ffe2bc', 5.2],
    light: { power: 0.95, reach: 9, ambient: '#14102a', real: 4.2, realReach: 10 },
  },
  surfaces: {
    floor: { surface: 'stone_smooth', color: '#5c5766', color2: '#463f52', uniforms: U, pars: FLOOR_PARS, emissive: FLOOR_BONES, light: MOONLIGHT },
    wall: { uv: true, surface: 'stone_block', color: '#6a6478', low: '#3f394c', profile: (x, y) => y < 0.06 ? 0.10 : y > 0.94 ? 0.16 : 0.02, material: wallMat('bpwall') },
    cap: { rough: 0.75, color: '#3a3346', dark: '#05040a', material: ctx => { ctx.parts.gable = ctx.parts.wall.material; return ctx.material({ cut: true, key: 'bpcap', uniforms: U, pars: 'uniform sampler2D uLC, uLN;', emissive: /* glsl */`{ vec2 P = vCave.xz, lu = mat2(0.6, 0.8, -0.8, 0.6) * P / 3.2; vec4 ln = texture2D(uLN, lu); vec3 lc = texture2D(uLC, lu).rgb; float d = -caveField(P).r; float k = smoothstep(3.4, 0.2, d + caveNoise(P * 0.9) * 1.2); diffuseColor.rgb = mix(diffuseColor.rgb * 0.35, lc * vec3(0.50, 0.45, 0.52) * (0.35 + 0.75 * ln.b), step(0.05, ln.b)) * k * k; vec2 q = (ln.xy * 2.0 - 1.0) * mat2(0.6, 0.8, -0.8, 0.6); normal = normalize((viewMatrix * vec4(q.x, 0.9, q.y, 0.0)).xyz); roughnessFactor = 0.8; }` }); } },
    ceiling: { surface: 'stone_smooth', color: '#5d5478', fragment: 'diffuseColor.rgb *= 0.55 + 0.75 * caveNoise(vCave.xz * 0.5);' },
    pit: { level: -2.3, surface: 'stone_rubble', top: '#5a4f5e', deep: '#140d20', glow: '#5b3aa8', glowI: 0.35, fluid: ctx => ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...ctx.U }, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vW; ${ctx.GLSL} void main() { vec3 f = caveField(vW.xz); vec2 p = vW.xz * 0.35; float n = caveNoise(p + uTimeC * 0.05 + caveNoise(p * 2.3 - uTimeC * 0.07) * 1.6); gl_FragColor = vec4(mix(vec3(0.035, 0.02, 0.09), vec3(0.30, 0.20, 0.62), n * n * 1.3) * smoothstep(0.6, -1.4, f.g), 1.0); }` })) },
  },
  models: Object.fromEntries(['tombstone', 'heap', 'cart', 'jars', 'cans', 'wax', 'loose', 'skullet', 'soul'].map(k => [k, () => []])),       // (build draws them: they share parts and sink with their walls)
  bridge,
  extraLights(floor) {                             // (the first thing asked for, so the last dungeon's materials are let go here)
    mats = new Map(); U.uMoonS.value = 0; const out = []; for (const p of floor.props) if (p.name === 'wax') out.push({ x: p.x, z: p.z, y: 0.6, color: WARM, power: 0.75, reach: 4.6, seed: p.v });
    for (const s of floor.sets || []) { const at = (lx, lz) => { const c = Math.cos(s.rot), q = Math.sin(s.rot); return { x: s.x + lx * c + lz * q, z: s.z - lx * q + lz * c, seed: s.seed + lx }; };
      if (s.kind === 'titan') out.push({ ...at(0, 2.6), y: 1.8, color: VIOLET, power: 0.5, reach: 9 }, { ...at(0, 2.3), y: 3.4, color: WARM, power: 0.35, reach: 6 });
      if (s.kind === 'till' || /^tomb/.test(s.kind)) out.push({ ...at(0, 0.7), y: 1.6, color: WARM, power: 0.7, reach: 6 }); if (s.kind === 'gate') out.push({ ...at(0, 0.8), y: 2.4, color: WARM, power: 1.5, reach: 9 }); if (s.kind === 'pyramid') out.push({ ...at(0.8, 1.4), y: 2.2, color: WARM, power: 0.6, reach: 7 });
      if (s.kind === 'dragon') { const R = floor.rooms.at(-1).r; out.push({ ...at(0, Math.min(R * 0.95, 14.5)), y: 5, color: MOON, power: 1.7, reach: 15, steady: true }, { ...at(0, 5.6), y: 4.6, color: MOON, power: 0.55, reach: 12, steady: true }, { ...at(0, 6.5), y: 1.5, color: WARM, power: 0.55, reach: 8 }, { ...at(-7.5, 7), y: 5.5, color: MOON, power: 0.9, reach: 10, steady: true }, { ...at(7.5, 7), y: 5.5, color: MOON, power: 0.9, reach: 10, steady: true }, { ...at(-3.2, 5.6), y: 1.2, color: WARM, power: 0.7, reach: 6 }, { ...at(3.2, 5.6), y: 1.2, color: WARM, power: 0.7, reach: 6 }); } }
    for (const n of floor.rooms) if (floor.pitKind) for (let k = 0; k < 14; k++) { const x = n.cx + (hash(k, n.i + 5) - 0.5) * 2 * n.r, z = n.cz + (hash(n.i + 5, k) - 0.5) * 2 * n.r, i = Math.round((x - floor.ox) / 0.5), j = Math.round((z - floor.oz) / 0.5), q = j * floor.w + i; if (floor.pit[q] < -0.9 && floor.rock[q] > 0.5 && !out.some(o => o.grave && Math.hypot(o.x - x, o.z - z) < 5)) out.push({ x, z, y: -0.6, color: '#8a62ff', power: 0.8, reach: 6.5, grave: true, steady: true }); }
    U.uRooms.value.forEach((v, i) => { const n = floor.rooms[i]; if (n && n.type !== 'gulf') v.set(n.cx, n.cz, n.r * (n.type === 'boss' ? 0.62 : 0.55), n.type === 'boss' ? 0 : 1); else v.set(0, 0, 0, 0); });
    return out;
  },
  build(ctx) { mats ||= new Map(); return build(ctx); },
};
