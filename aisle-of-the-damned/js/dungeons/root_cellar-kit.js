// The Root Cellar's modelling kit: shapes made in code, and the one material they all share.
// Build collects shapes (boxes, turned things, tubes, lumps) into one geometry, each vertex with its own paint, its own
// tile from the surface library and its own shine and glow. So a whole shelf of jars, or every root in a room, is one mesh
// and one draw call. aL = [tile layer (< 0: see below), glow, roughness, how it is cut from above (> 0: down to a stump where it
// stands with its back to the camera, 4: all of it, 1.6: to a cask's half, 1.5: the throne, never cut and up to 6.6 m tall; < 0: it fades that high up)]. aW = how far it may swing, in metres.
import * as THREE from 'three';
import { groundLayer, groundUniforms } from '../surfaces.js';
import { SURFACES, GROUND } from '../surface-list.js';

export const JAR = -2, FLAME = -3, WET = -4, PLAIN = -1, GLASSJAR = -5, LABEL = -6;      // (GLASSJAR: a jar to stand in front of, its g is the height of the brine in it / 10)
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), col = new Map();
const C = c => { if (typeof c !== 'string') return c; if (!col.has(c)) col.set(c, new THREE.Color(c)); return col.get(c); };
export const tile = n => { const s = SURFACES[n] || GROUND[n]; return { layer: groundLayer(n), size: s.size }; };
const tiles = new Map(), T = n => { if (!tiles.has(n)) tiles.set(n, tile(n)); return tiles.get(n); };

export class Build {
  constructor(r) { this.r = r; this.p = []; this.c = []; this.u = []; this.l = []; this.w = []; this.hang = null; this.n = []; this.i = []; this.seam = []; this.m = new THREE.Matrix4(); this.face = null; this.sink = 0; }
  /** Put what fn makes at a place: position, rotation (y, x, z order), size. */
  at(x, y, z, rot, s, fn) { const m = this.m.clone(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot?.[0] || 0, rot?.[1] || 0, rot?.[2] || 0, 'YXZ')); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...(s || [1, 1, 1])))); fn(this); this.m = m; return this; }
  // one vertex. paint: { c, c2 (at t = 1), s: tile name or a flag, e: glow, g: roughness, v: how much the tone varies }
  put(x, y, z, u, v, t, P) {
    if (P.sw) { const q = u; u = v; v = q; }
    // (a dungeon is some 150 000 of these: what a paint says is looked up once for as long as it is in the hand, and nothing is made anew for one vertex)
    if (P !== this.pP) { this.pP = P; this.pa = C(P.c); this.pb = P.c2 ? C(P.c2) : this.pa; const q = typeof P.s === 'string' && P.s ? T(P.s) : null; this.pL = q ? q.layer : typeof P.s === 'number' ? P.s : PLAIN; this.pu = q ? q.size[0] : 1; this.pv = q ? q.size[1] : 1; }
    const e = this.m.elements, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14], a = this.pa, b = this.pb, k = P.k ?? 1;
    this.p.push(X, Y, Z); this.c.push((a.r + (b.r - a.r) * t) * k, (a.g + (b.g - a.g) * t) * k, (a.b + (b.b - a.b) * t) * k); this.u.push(u / this.pu, v / this.pv); this.l.push(this.pL, P.e || 0, P.g ?? 0.85, this.sink); this.w.push((P.w ? P.w * t * t : 0) + (this.hang === null ? 0 : Math.max(0, this.hang - Y))); if (this.face) this.n.push(this.face[0], this.face[1]);
    return this.p.length / 3 - 1;
  }
  // a sheet of nu x nv squares: fn(a 0..1, b 0..1) -> [x, y, z, u metres, v metres, t]. closed: a = 1 joins a = 0
  sheet(nu, nv, fn, P, { closed = false, flip = false } = {}) {
    const b0 = this.p.length / 3, W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); this.put(q[0], q[1], q[2], q[3], q[4], q[5] ?? j / nv, P); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * W + i, b = a + 1, c = a + W, d = c + 1; if (flip) this.i.push(a, b, c, b, d, c); else this.i.push(a, c, b, b, c, d); }
    if (closed) for (let j = 0; j <= nv; j++) this.seam.push(b0 + j * W, b0 + j * W + nu);
    return this;
  }
  /** Turned on a lathe: prof [[radius, height], ...] from the bottom up. rib: how deep n ribs are cut ([n, depth]). P.sw: the tile's run goes up instead of round. */
  lathe(prof, seg, P, { rib = null, uv1 = false, rep = 1 } = {}) {
    let len = 0; const at = [0]; for (let i = 1; i < prof.length; i++) at.push(len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const rm = Math.max(...prof.map(q => q[0]));
    return this.sheet(seg, prof.length - 1, (a, b) => { const j = Math.round(b * (prof.length - 1)), [r0, y] = prof[j], t = a * 6.28319, r = r0 * (rib ? 1 - rib[1] * Math.pow(Math.abs(Math.cos(t * rib[0] / 2)), 6) : 1); return [Math.cos(t) * r, y, Math.sin(t) * r, uv1 ? a * rep : a * 6.28319 * rm, uv1 ? at[j] / len : -at[j], b]; }, P, { closed: true });
  }
  /** A tube along points [[x, y, z, radius], ...]. knob: how lumpy. The run of the tile goes along it. */
  tube(pts, seg, P, { knob = 0, cap = false, twist = 0 } = {}) {
    const n = pts.length, N = new THREE.Vector3(0, 1, 0), B = new THREE.Vector3(), D = new THREE.Vector3(), f = []; let len = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (i === 0) { N.set(0.3, 1, 0.2); if (Math.abs(D.y) > 0.8) N.set(1, 0.1, 0.2); }
      N.addScaledVector(D, -N.dot(D)).normalize(); B.crossVectors(D, N); if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); f.push([N.clone(), B.clone(), len]);
    }
    const lump = knob ? Array.from({ length: n * seg }, () => 1 + (this.r() - 0.5) * 2 * knob) : null, rb = pts[0][3];
    return this.sheet(seg, n - 1, (a, b) => { const j = Math.round(b * (n - 1)), i = Math.round(a * seg) % seg, q = pts[j], [N1, B1, L] = f[j], t = a * 6.28319 + twist * L, r = q[3] * (lump ? lump[j * seg + i] : 1), c = Math.cos(t) * r, s = Math.sin(t) * r; return [q[0] + N1.x * c + B1.x * s, q[1] + N1.y * c + B1.y * s, q[2] + N1.z * c + B1.z * s, a * 6.28319 * Math.max(0.12, rb), -L, b]; }, P, { closed: true, flip: true });
  }
  /** A lump: a sphere of half sizes a, b, c, dented by n. */
  lump(a, b, c, seg, P, { n = 0.12, half = false } = {}) {
    const o = [this.r() * 9, this.r() * 9, this.r() * 9], w = (x, y, z) => Math.sin(x * 2.1 + o[0]) * Math.sin(y * 2.4 + o[1]) * Math.sin(z * 2.2 + o[2]) + 0.4 * Math.sin(x * 4.3 + o[2] + y * 2) * Math.sin(z * 4.7 + o[0]), rows = Math.max(3, Math.round(seg * (half ? 0.36 : 0.6)));
    return this.sheet(seg, rows, (i, j) => { const t = i * 6.28319, p = (half ? 0.5 + j * 0.5 : j) * Math.PI, y = -Math.cos(p), s = Math.sin(p), x = Math.cos(t) * s, z = Math.sin(t) * s, k = 1 + n * w(x, y, z) * (s > 1e-3 ? 1 : 0.6); return [x * a * k, y * b * k, z * c * k, i * 6.28319 * Math.max(a, c), -j * 3.14 * b, (y + 1) / 2]; }, P, { closed: true });
  }
  /** A box with worn edges, standing on y = 0. grain: the axis the tile runs along. */
  box(w, h, d, P, { b = 0.02, grain = w >= d && w >= h ? 'x' : h >= d ? 'y' : 'z', warp = 0 } = {}) {
    b = Math.min(b, w * 0.3, h * 0.3, d * 0.3); const X = w / 2, Z = d / 2, j = warp ? Array.from({ length: 8 }, () => (this.r() - 0.5) * warp) : null, off = this.r() * 7, off2 = Math.floor(this.r() * 8) * 0.2, g = grain === 'x' ? 0 : grain === 'y' ? 1 : 2;
    const face = (o, U, W, u, v) => {                          // a middle quad and a bevel ring that leans to the neighbours
      const cross = !U[g] && !!W[g], pt = (a, c, k) => { const x = o[0] * k + U[0] * a + W[0] * c, y0 = o[1] * k + U[1] * a + W[1] * c, z = o[2] * k + U[2] * a + W[2] * c, y = y0 + h / 2, e = j ? j[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0) + (y > h / 2 ? 4 : 0)] : 0; return this.put(x + e, y + e * 0.6, z + e, (cross ? c : a) + off, -(cross ? a : c) + off2, clamp01(y / h), P); };
      const a = u - b, c = v - b, q = [pt(-a, -c, 1), pt(a, -c, 1), pt(a, c, 1), pt(-a, c, 1)]; this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      const k = 1 - b * 0.6 / Math.max(1e-6, Math.hypot(...o)), e = [pt(-u + b * 0.4, -v + b * 0.4, k), pt(u - b * 0.4, -v + b * 0.4, k), pt(u - b * 0.4, v - b * 0.4, k), pt(-u + b * 0.4, v - b * 0.4, k)];
      for (let m = 0; m < 4; m++) { const s = (m + 1) % 4; this.i.push(e[m], e[s], q[s], e[m], q[s], q[m]); }
    };
    const H = h / 2; face([0, H, 0], [0, 0, 1], [1, 0, 0], Z, X); face([0, -H, 0], [1, 0, 0], [0, 0, 1], X, Z); face([X, 0, 0], [0, 1, 0], [0, 0, 1], H, Z); face([-X, 0, 0], [0, 0, 1], [0, 1, 0], Z, H); face([0, 0, Z], [1, 0, 0], [0, 1, 0], X, H); face([0, 0, -Z], [0, 1, 0], [1, 0, 0], H, X);
    return this;
  }
  /** A plain block, no bevel (ten triangles): bricks by the hundred. Its back is left out. */
  block(w, h, d, P) { const X = w / 2, Y = h / 2, Z = d / 2, q = (o, U, W) => { const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const p = [0, 1, 2].map(m => (o[m] + U[m] * a + W[m] * c) * [X, Y, Z][m]); return this.put(p[0], p[1], p[2], p[0] + p[2], p[1], 0.5 + p[1] / h, P); }); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }; q([0, 1, 0], [0, 0, 1], [1, 0, 0]); q([0, -1, 0], [1, 0, 0], [0, 0, 1]); q([1, 0, 0], [0, 1, 0], [0, 0, 1]); q([-1, 0, 0], [0, 0, 1], [0, 1, 0]); q([0, 0, 1], [1, 0, 0], [0, 1, 0]); return this; }
  /** A leaf or blade: a strip along points with a width at each, folded along its middle. */
  blade(pts, P, { fold = 0.25 } = {}) { const n = pts.length - 1; return this.sheet(2, n, (a, b) => { const q = pts[Math.round(b * n)], p0 = pts[Math.max(0, Math.round(b * n) - 1)], p1 = pts[Math.min(n, Math.round(b * n) + 1)]; V2.set(p1[2] - p0[2], 0, -(p1[0] - p0[0])); if (V2.lengthSq() < 1e-6) V2.set(1, 0, 0); V2.normalize(); const k = (a - 0.5) * 2 * q[3]; return [q[0] + V2.x * k, q[1] - Math.abs(k) * fold, q[2] + V2.z * k, k, -b * 0.6, b]; }, P, { flip: true }); }
  /** An eye that looks at the hero (drawn apart, see eyeMaterial): where, which way out, how big. */
  eye(x, y, z, nx, ny, nz, r) { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.m), d = new THREE.Vector3(nx, ny, nz).transformDirection(this.m); (this.eyes ||= []).push([p.x, p.y, p.z, d.x, d.y, d.z, r * this.m.getMaxScaleOnAxis()]); return this; }
  /** How high a point y of the piece being built will stand. */
  top(y) { return V.set(0, y, 0).applyMatrix4(this.m).y; }
  get empty() { return !this.i.length; }
  get tris() { return this.i.length / 3; }
  done() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('color', this.c, 3); f('uv', this.u, 2); f('aL', this.l, 4); f('aW', this.w, 1); if (this.n.length) f('aN', this.n, 2);
    g.setIndex(this.i); g.computeVertexNormals(); const N = g.attributes.normal;
    for (let k = 0; k < this.seam.length; k += 2) { const a = this.seam[k], b = this.seam[k + 1]; V.fromBufferAttribute(N, a).add(V2.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, V.x, V.y, V.z); N.setXYZ(b, V.x, V.y, V.z); }
    g.computeBoundingSphere(); return g;
  }
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

// ------------------------------------------------------------------ shaders
export const uWild = { value: null };            // r: how far gone (root_cellar.js wildAt), g: brine spilled on the ground here, b: how trodden, a: 1 in a room, 0 in a hall
// Fragment helpers: a tile by its layer, leaning a normal by it, and how far gone a place is.
const PARS = /* glsl */`
  uniform sampler2DArray uSrfC, uSrfN;
  vec3 gN; vec2 gB = vec2(0.0), gU = vec2(0.0); float gR = 0.85, gH = 1.0, gK = 1.0, gBark = 0.0, gCrack = 0.0; vec3 gE = vec3(0.0);
  vec4 tC(float l, vec2 uv) { vec4 c = texture(uSrfC, vec3(uv, l)); c.rgb *= 4.0; return c; }
  vec4 tN(float l, vec2 uv) { vec4 c = texture(uSrfN, vec3(uv, l)); c.xy = c.xy * 2.0 - 1.004; return c; }
  vec3 lean(vec3 n, vec2 uv, vec2 b, float side) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 a = cross(q1, n), c = cross(n, q0), T = a * s0.x + c * s1.x, B = a * s0.y + c * s1.y; float d = max(dot(T, T), dot(B, B)); return d == 0.0 ? n : normalize(n + (T * b.x + B * b.y) * inversesqrt(max(d, 1e-30)) * side * gK); }`;
export const WILD = /* glsl */`uniform sampler2D uWild; vec4 wildMap(vec2 p) { return texture2D(uWild, caveUv(p)); } vec2 wildAt(vec2 p) { return wildMap(p).rg; }
  float heart() { float p = fract(uTimeC / 3.6); return exp(-pow((p - 0.10) / 0.045, 2.0)) + 0.7 * exp(-pow((p - 0.25) / 0.06, 2.0)); }                         // the root's heart: two knocks, then a long wait
  vec3 brineUp(vec3 p, vec3 n) { float g = caveField(p.xz).g; return vec3(0.24, 0.36, 0.030) * smoothstep(1.4, -2.6, g) * (0.35 + 0.65 * max(0.0, -n.y)) * smoothstep(9.0, 0.0, p.y) * (0.8 + 0.35 * caveNoise(p.xz * 0.8 + uTimeC * 0.35)); }     // what the brine throws up at whatever hangs over it
  vec3 brineGlow(vec2 p, float k) { float a = caveNoise(p * 5.0 + uTimeC * 0.4), b = caveNoise(p * 13.0 - uTimeC * 0.6); return mix(vec3(0.10, 0.15, 0.012), vec3(0.66, 0.74, 0.10), smoothstep(0.35, 0.85, a * 0.7 + b * 0.3)) * k; }`;
const put = (s, chunk, add) => { s.fragmentShader = s.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`); };
/** A material of our own on the cave's hooks. body: GLSL that sets diffuseColor, gB (bump) with gU (its uv), gR, gH, gE. late: after the
 *  normal is known. Everything else as in ctx.lit. */
export function skin(ctx, { body = '', late = '', light = '', vertex = '', pars = '', key, cut = false, uniforms = {} }, params = {}) {
  const m = ctx.keep(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0, ...params }));
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, groundUniforms, { uWild }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS);
    put(s, 'normal_fragment_maps', 'normal = lean(normal, gU, gB, 1.0);');
  };
  m.customProgramCacheKey = () => 'rootcellar' + key;
  return ctx.lit(m, { key, cut, uniforms, vertex, pars: WILD + pars, fragment: body, rough: 'roughnessFactor = clamp(gR, 0.05, 1.0);', emissive: late + '\ntotalEmissiveRadiance += gE;', light: 'reflectedLight.indirectDiffuse *= gH; reflectedLight.directDiffuse *= mix(1.0, gH, 0.6);\n' + light });
}
// The market's own label, torn and stained: a crown, a gherkin, and what it was called.
function labelTexture(ctx) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = (a, b) => a + ((Math.sin(++labelTexture.n * 91.7) * 43758.5) % 1 + 1) % 1 * (b - a); labelTexture.n = 0;
  g.fillStyle = '#c9b27c'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(110,78,34,0.07)' : 'rgba(255,240,196,0.10)'; g.beginPath(); g.ellipse(r(0, 512), r(0, 256), r(20, 90), r(10, 50), r(0, 3), 0, 7); g.fill(); }
  g.strokeStyle = g.fillStyle = '#6e1c16'; g.lineWidth = 7; g.strokeRect(20, 24, 472, 208); g.lineWidth = 2; g.strokeRect(32, 36, 448, 184);
  g.beginPath(); [[196, 100], [184, 50], [220, 76], [256, 40], [292, 76], [328, 50], [316, 100]].forEach(p => g.lineTo(...p)); g.fill(); for (const [x, y] of [[184, 47], [256, 36], [328, 47]]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  g.save(); g.translate(256, 136); g.rotate(-0.07); g.fillStyle = '#3c5a18'; g.beginPath(); g.ellipse(0, 0, 96, 25, 0, 0, 7); g.fill(); g.fillStyle = '#7d9a34'; for (let i = 0; i < 20; i++) { g.beginPath(); g.arc(r(-78, 78), r(-14, 12), r(2, 4.5), 0, 7); g.fill(); } g.restore();
  g.fillStyle = '#4a1410'; g.textAlign = 'center'; g.font = 'bold 40px Georgia, serif'; g.fillText('KING GHERKIN', 256, 200); g.font = 'bold 19px Georgia, serif'; g.fillText('No. 1', 88, 116); g.fillText('IN BRINE', 418, 116);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return ctx.keep(t);
}
// Everything built with Build. inst: it stands on its own (a prop); otherwise it is part of the walls (cut with them, aN).
// From above, what stands on the camera's side of a room sinks out of the way, and what goes up past the walls fades.
const made = new WeakMap();
export function propMaterial(ctx, { inst = true, over = false } = {}) {
  const key = 'prop' + (inst ? 'i' : 's') + (over ? 'o' : ''), mine = made.get(ctx) || made.set(ctx, {}).get(ctx);
  return mine[key] ||= withLayer(skin(ctx, {
    key, cut: !inst && !over, uniforms: { uLabel: { value: mine.label ||= labelTexture(ctx) } },
    pars: 'uniform sampler2D uLabel; varying vec4 vL; varying vec2 vU; varying vec3 vC0; varying float vH, vLo, vStump;',
    vertex: /* glsl */`vL = aL0; vU = uv; vH = position.y; vC0 = vec3(0.0); vStump = 0.0; vLo = 0.0; float sw = aW0;
      ${inst || over ? '' : 'vLo = position.y > 0.05 ? 1.0 - transformed.y / position.y : 0.0;'}
      #ifdef USE_INSTANCING
        vC0 = instanceMatrix[3].xyz; vec2 fw = normalize(instanceMatrix[2].xz + 1e-5); vStump = uCut * smoothstep(0.1, -0.35, dot(fw, uCam)) * step(0.5, aL0.w) * step(0.05, abs(aL0.w - 1.5));
      #endif
      if (sw > 0.001) { vec2 hp = position.xz + vC0.xz, to = hp - uHero.xy; float nr = exp(-dot(to, to) * 0.22), ph = hp.x * 0.8 + hp.y * 0.6; sw = min(sw, 1.4); transformed.xz += vec2(sin(uTimeC * 1.5 + ph), cos(uTimeC * 1.25 + ph * 1.3)) * sw * (0.045 + 0.13 * nr) ${inst ? '' : '+ to * nr * sw * 0.4'}; }
      if (aL0.x < -2.5 && aL0.x > -3.5) { float ph = vC0.x * 3.1 + vC0.z * 1.7 + position.x * 5.0 + position.z * 3.0; transformed.xz += vec2(sin(uTimeC * 9.0 + ph), cos(uTimeC * 7.3 + ph * 1.3)) * 0.018 * uv.y; transformed.y += sin(uTimeC * 13.0 + ph) * 0.02 * uv.y; }`,
    body: /* glsl */`
      if (vL.x > -0.5) { vec4 c = tC(vL.x, vU), n = tN(vL.x, vU);
        if (abs(vL.x - ${T('bark').layer.toFixed(1)}) < 0.5) { float g1 = caveNoise(vec2(vU.x * 9.0, vU.y * 0.55) + 11.0), g2 = caveNoise(vec2(vU.x * 23.0, vU.y * 1.3)); c.rgb = mix(c.rgb, vec3(0.95), 0.55) * mix(0.50, 1.22, smoothstep(0.22, 0.68, g1 * 0.7 + g2 * 0.3)); n.xy *= 0.55; gBark = 1.0; gCrack = smoothstep(0.46, 0.24, g1 * 0.7 + g2 * 0.3); }      // long folds along a root, not scales
        diffuseColor.rgb *= c.rgb; gU = vU; gB = n.xy; gR = vL.z * (0.55 + 0.5 * n.z); gH = n.w; } else gR = vL.z;
      ${inst || over ? '' : 'if (vLo > 0.02 && vH > mix(40.0, 2.6 + caveNoise(vCave.xz * 3.0), smoothstep(0.1, 0.45, vLo))) discard;'}
      ${inst || over ? '' : 'if (vLo > 0.05 && !gl_FrontFacing) { diffuseColor.rgb = vec3(0.20, 0.13, 0.075) * (0.8 + 0.3 * caveNoise(vCave.xz * vec2(9.0, 2.0))); gB = vec2(0.0); gBark = 0.0; }'}      // (cut through, a root shows its heartwood, not a hole)
      if (vStump > 0.01) { float top = mix(7.0, vL.w > 3.5 ? -1.0 : abs(vL.w - 1.6) < 0.05 ? 1.35 : 0.55, vStump); if (vCave.y > top + 0.3 * caveHash(floor(gl_FragCoord.xy))) discard; if (!gl_FrontFacing) diffuseColor.rgb *= 0.12; }
      ${over ? 'if (uCut < 0.5 && length(vViewPosition) < 2.3 + 0.35 * caveHash(floor(gl_FragCoord.xy))) discard;' : `
      // From behind the hero a set piece never fills the picture: it goes thin where it comes near the lens, and all along the line from the lens to the hero. Through the hero's own eyes only what touches them goes.
      if (uCut < 0.5 && !isOrthographic) { vec3 hp = vec3(uHero.x, 1.15, uHero.y), cv = cameraPosition - hp; float cl = length(cv), nd = length(vViewPosition), keepK = 1.0;
        if (cl < 1.1) keepK = smoothstep(0.35, 0.60, nd); else { float al = dot(vCave - hp, cv) / cl, off = length(vCave - hp - cv * (al / cl)); keepK = mix(1.0, min(smoothstep(1.5, 2.7, nd), mix(1.0, smoothstep(0.62, 1.15, off), smoothstep(0.55, 1.0, al))), smoothstep(0.25, 0.6, vCave.y)); }
        if (keepK < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= keepK) discard; }
      ` + 'if (uCut > 0.02 && vCave.y > 1.0) { float f0 = vL.w < 0.0 ? -vL.w : abs(vL.w - 1.5) < 0.05 ? 6.6 : 4.4, fd = smoothstep(f0 + 0.4, f0 + 1.7, vCave.y) * uCut; diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(f0 - 1.8, f0 + 0.5, vCave.y) * uCut; if (fd > caveHash(floor(gl_FragCoord.xy)) * 0.98 + 0.01) discard; }'}
      gE = diffuseColor.rgb * max(vL.y, 0.0);`,
    late: /* glsl */`
      if (gBark > 0.5) { float up = inverseTransformDirection(normal, viewMatrix).y; diffuseColor.rgb *= mix(vec3(0.62, 0.58, 0.66), vec3(1.30, 1.22, 1.08), smoothstep(-0.35, 0.85, up)); }      // a root is worn pale along its back and dark underneath: that is what makes it round from above
      if (vL.x < -5.5) {                                       // its label: old paper, brine run down it, the edges torn
        float e = min(vU.y, 1.0 - vU.y) + (caveNoise(vec2(vU.x * 26.0, vU.y * 5.0)) - 0.5) * 0.20 + (caveNoise(vU * vec2(70.0, 30.0)) - 0.5) * 0.05; if (e < 0.055) discard; vec3 pc = texture2D(uLabel, vec2(-vU.x, vU.y)).rgb; float st = caveNoise(vU * vec2(9.0, 4.0)); diffuseColor.rgb = pc * mix(0.42, 0.95, st) * mix(0.55, 1.0, smoothstep(0.055, 0.13, e)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.62, 0.12), smoothstep(0.55, 0.75, caveNoise(vU * vec2(5.0, 2.0) + 30.0)) * 0.8); gE = diffuseColor.rgb * vec3(0.55, 0.62, 0.12) * vL.y; }
      else if (vL.x < -4.5) {                                  // glass one can walk up to: brine with a surface, dark gherkins in two depths, bubbles, and an edge as sharp as glass
        vec3 V0 = normalize(vViewPosition), nW = inverseTransformDirection(normal, viewMatrix), VW = inverseTransformDirection(V0, viewMatrix), lq = diffuseColor.rgb; float edge = 1.0 - abs(dot(normal, V0)), lvl = vL.z * 10.0 + 0.035 * sin(vCave.x * 4.0 + uTimeC * 1.6) + 0.03 * sin(vCave.z * 5.3 - uTimeC * 1.3), under = smoothstep(0.03, -0.03, vCave.y - lvl), dk = 1.0, hl = 0.0;
        vec3 sideV = VW - nW * dot(VW, nW); vec2 par = vec2(dot(sideV, normalize(vec3(-nW.z, 0.001, nW.x))), sideV.y);
        for (int k = 0; k < 2; k++) { float fk = float(k); vec2 q = vec2(vU.x, vU.y * 4.2) - par * (0.25 + 0.55 * fk) + vec2(0.37 * fk, 0.31 * fk + 0.03 * sin(uTimeC * 0.5 + fk * 2.0)); vec2 id = floor(q); float h = caveHash(id + 7.0 + fk * 19.0); q = fract(q) - 0.5; float a = (h - 0.5) * 1.7, c = cos(a), s = sin(a); q = mat2(c, -s, s, c) * q; q.x += q.y * q.y * 0.5 * (h - 0.4); float d = length(vec2(q.x, max(abs(q.y) - 0.24, 0.0))) - 0.17 + 0.012 * sin(q.y * 60.0) * sin(q.x * 50.0), on = smoothstep(0.035 + 0.05 * fk, -0.01, d) * step(0.16, h); dk = min(dk, 1.0 - on * (0.90 - 0.34 * fk)); hl = max(hl, on * smoothstep(-0.02, -0.13, d + q.x * 0.55) * (1.0 - fk * 0.6)); }
        float deepL = 0.55 + 0.45 * caveNoise(vec2(vU.x * 1.2 + uTimeC * 0.05, vCave.y * 0.9)); vec3 brine = lq * vL.y * mix(0.20, 0.70, pow(edge, 1.6)) * deepL; brine *= dk; brine += vec3(0.10, 0.13, 0.015) * hl * vL.y;
        vec2 bq = vec2(vU.x * 5.0, vCave.y * 2.6 - uTimeC * 0.55); float bh = caveHash(floor(bq) + 31.0), bd = length(fract(bq) - 0.5 - (vec2(bh, fract(bh * 9.1)) - 0.5) * 0.5); brine += lq * vL.y * (smoothstep(0.10, 0.06, bd) * 0.35 + smoothstep(0.03, 0.0, abs(bd - 0.09)) * 0.7) * step(0.72, bh);
        vec3 air = lq * vL.y * (0.05 + 0.20 * smoothstep(0.2, 0.9, VW.y) * (0.7 + 0.5 * caveNoise(vCave.xz * 2.5 + uTimeC * 0.3))) + lq * 0.10 * edge; gE = mix(air, brine, under) + vec3(0.75, 0.85, 0.28) * vL.y * smoothstep(0.05, 0.0, abs(vCave.y - lvl)) * 0.7;
        vec3 R0 = reflect(-VW, nW); gE += vec3(0.85, 1.0, 0.70) * smoothstep(0.70, 0.97, edge) * 0.42 + vec3(1.0, 0.80, 0.50) * (smoothstep(0.955, 0.985, dot(R0, normalize(vec3(-0.35, 0.80, 0.25)))) * 0.55 + smoothstep(0.90, 0.93, dot(R0, normalize(vec3(0.75, 0.45, -0.30)))) * 0.16); diffuseColor.rgb = lq * 0.05; roughnessFactor = 0.08; }
      else if (vL.x < -3.5) { gE = brineGlow(vCave.xz + vCave.y * vec2(0.3, 0.9), vL.y); diffuseColor.rgb = vec3(0.03, 0.045, 0.004); }
      else if (vL.x < -2.5) { float h = vU.y; diffuseColor.rgb = vec3(0.0); gE = mix(mix(vec3(0.25, 0.3, 1.4), vec3(3.4, 1.15, 0.16), smoothstep(0.0, 0.22, h)), vec3(4.2, 2.6, 0.9), smoothstep(0.75, 0.25, h) * smoothstep(0.05, 0.3, h)) * vL.y; }
      else if (vL.x < -1.5) {                                    // a jar of something, lit from inside: pickles, bubbles, a bright rim
        float sd = fract(vC0.x * 0.37 + vC0.z * 0.71 + diffuseColor.r * 7.0), up = vU.y; vec3 V0 = normalize(vViewPosition); float fr = pow(1.0 - abs(dot(normal, V0)), 2.2);
        float shade = 1.0; for (int k = 0; k < 2; k++) { float fk = float(k); vec2 q = vec2(vU.x * 6.0 + fk * 0.5 + sd * 6.0 + dot(normal, vec3(1.0, 0.0, 0.0)) * (0.25 + fk * 0.35), up * 2.0 + fk * 0.45); vec2 id = floor(q); float hh = caveHash(id + sd * 17.0 + fk * 9.0); q = fract(q) - 0.5; q.x += (q.y * (hh - 0.5)) * 0.9 + (hh - 0.5) * 0.2; float dd = length(vec2(q.x, max(abs(q.y) - 0.26, 0.0))) - 0.24; float in1 = smoothstep(0.06, -0.06, dd) * step(up, 0.84) * step(0.12, hh); shade *= 1.0 - in1 * (0.86 - fk * 0.30) * (0.75 + 0.25 * sin(q.x * 9.0 + hh * 6.0)); }
        vec2 bq = vec2(vU.x * 14.0, up * 9.0 - uTimeC * (0.25 + 0.2 * sd)); float bh = caveHash(floor(bq)); float bb = smoothstep(0.16, 0.05, length(fract(bq) - 0.5)) * step(0.86, bh) * step(up, 0.84);
        float lv = smoothstep(0.88, 0.84, up); vec3 lq = diffuseColor.rgb; gE = lq * vL.y * (shade * (0.55 + 0.6 * up) * lv + 0.08 + bb * 0.8) * (0.88 + 0.12 * sin(uTimeC * 1.3 + sd * 20.0)) + mix(lq, vec3(1.0), 0.5) * fr * 0.28 * vL.y; diffuseColor.rgb = lq * 0.12; }
      else if (vL.y < 0.0) {                                    // root with rot in its veins: light that crawls along the cracks of the bark
        vec2 m = vU * vec2(${T('bark').size.map(v => v.toFixed(3)).join(', ')}); float v = 0.0;      // (strands that run along the root and fork, in its folds only; what would be thinner than a pixel or two is not drawn, or it breaks up into dots)
        for (int k = 0; k < 2; k++) { float fk = float(k), x = m.x / 0.62 + fk * 0.37 + (caveNoise(vec2(m.y * 0.55, 3.0 + fk * 9.0)) - 0.5) * (1.1 + fk) + (caveNoise(vec2(m.y * 2.3, 13.0 + fk * 5.0)) - 0.5) * 0.30, id = floor(x), d = abs(fract(x) - 0.5) * 0.62, w = 0.034 * smoothstep(0.42, 0.66, caveNoise(vec2(m.y * 0.38 + id * 5.3, id * 3.1 + fk * 7.0))), fw = max(fwidth(m.x), fwidth(m.y)); v = max(v, smoothstep(w + fw, w * 0.35, d) * smoothstep(0.006, 0.02, w) * smoothstep(0.030, 0.012, fw)); }
        v *= 0.18 + 0.82 * gCrack; float pu = 0.22 + 0.16 * sin(uTimeC * 1.1 - vU.y * 1.5 + vCave.x * 0.3) + 1.1 * heart(); gE = vec3(0.62, 0.86, 0.10) * v * pu * -vL.y * 1.5; }`,
    light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * brineUp(vCave, caveN) * step(0.0, vL.x + 1.5);',
  }, { side: THREE.DoubleSide }));
}
// aL is declared here because only the vertex side has it (the cave's pars go into both).
function withLayer(m) { const p = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { p.call(m, s, r); s.vertexShader = 'attribute vec4 aL; attribute float aW;\n' + s.vertexShader.replace(/aL0/g, 'aL').replace(/aW0/g, 'aW'); }; return m; }

// Eyes. One little ball each; the shader turns the iris to the hero, blinks, and only opens when the hero is near.
export function eyeMaterial(ctx) {
  return skin(ctx, {
    key: 'eye', pars: 'varying vec3 vEye, vOut;',
    vertex: `vEye = vec3(0.0); vOut = vec3(0.0, 1.0, 0.0);\n#ifdef USE_INSTANCING\n vEye = instanceMatrix[3].xyz; vOut = normalize(instanceMatrix[1].xyz);\n vec2 ef = normalize(instanceMatrix[2].xz + 1e-5);\n#endif`,
    body: 'gR = 0.12;',
    late: /* glsl */`
      { vec3 n = inverseTransformDirection(normal, viewMatrix), to = vec3(uHero.x, 1.0, uHero.y) - vEye; float far = length(to); float h = caveHash(floor(vEye.xz * 31.0) + floor(vEye.y * 17.0));
        to = normalize(normalize(to) + vOut * 0.55); float d = dot(n, to);
        float bl = step(0.965, fract(uTimeC * (0.11 + 0.13 * h) + h * 7.0)), open = smoothstep(9.0 + 7.0 * h, 6.0 + 6.0 * h, far) * (1.0 - bl);
        vec3 side = normalize(cross(vOut, vec3(0.0, 1.0, 0.001))), upv = normalize(cross(side, vOut)); float ly = abs(dot(n, upv));
        vec3 iris = mix(vec3(0.85, 0.62, 0.05), vec3(0.45, 0.75, 0.08), h); vec3 c = mix(vec3(0.78, 0.68, 0.46), vec3(0.6, 0.2, 0.1), smoothstep(0.5, 0.0, d) * 0.55); float gl = 0.10;
        if (d > 0.80) { c = iris * mix(0.45, 1.25, smoothstep(0.80, 0.9, d)); gl = 0.75; } if (d > 0.925) { c = vec3(0.01); gl = 0.0; }
        float lid = step(open * 0.92, ly); c = mix(c, diffuseColor.rgb * (0.7 + 0.5 * ly), lid); gl *= 1.0 - lid; roughnessFactor = mix(0.12, 0.8, lid); diffuseColor.rgb = c; gE = c * gl; }`,
  });
}
