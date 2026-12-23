// The water of Brindlemarket's fountain. The stone, the books and the trolley are cty_monuments.glb (monuments.sculta);
// this is everything wet, laid out in the same metres: the bed with its lost change, the pool, what falls into it.
// The pool is the lakes' own water (scenery-ground.js waterMaterial), so it takes the hour, the sun and the ripples from
// there, and the rest reads its light from the same uniforms.
import * as THREE from 'three';
import { waterMaterial, trackWater } from './scenery-ground.js';
import { partMaterial } from './scenery-kit.js';
import { uFade, uFadeR } from './scenery-scatter.js';
import { rng } from './rng.js';

const LEVEL = 0.54, WALL = 4.91, COLORS = ['#6fd4d6', '#2a7ca6', '#ffffff'];
const TAPS = [90, 162, 234, 306].map(a => a * Math.PI / 180);
const PLINTHS = [0, 1, 2, 3, 4].map(k => 0.94 + k * 0.4 * Math.PI);
const SPILL = 2.85, REACH = 2.9;                             // how far out the trolley's water lands, and the taps'
const at = (r, a, y) => [Math.cos(a) * r, y, -Math.sin(a) * r];            // Blender's plane to three's

function geometry(pos, idx, extra = {}) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  for (const [k, [v, n]] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
  g.computeVertexNormals(); return g;
}
// rings of a disc: [[radius, height, r, g, b, depth], ...] from the middle out
function rings(list, n) {
  const pos = [], col = [], uv = [], dep = [], idx = [];
  list.forEach(([r, y, cr = 1, cg = 1, cb = 1, d = 0], j) => { for (let i = 0; i < n; i++) {
    const p = at(r, i / n * Math.PI * 2, y); pos.push(...p); col.push(cr, cg, cb); uv.push(p[0], p[2] + (j && list[j - 1][0] === r ? y : 0)); dep.push(d);
    if (j) { const a = (j - 1) * n + i, b = (j - 1) * n + (i + 1) % n, c = j * n + i, e = j * n + (i + 1) % n; idx.push(a, c, b, b, c, e); }
  } });
  return geometry(pos, idx, { color: [col, 3], uv: [uv, 2], aDepth: [dep, 1] });
}

const LIB = /* glsl */`uniform float uTime; uniform vec3 uLight, uFoam, uShallow, uSun;
  float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`;

const kept = {}, keep = (name, make) => kept[name] ||= make();       // one of each material for good: the town is built anew at every visit
export function fountainWater() {
  const group = new THREE.Group(); group.name = 'fountain'; const r = rng(4112);
  const mesh = (g, m, order) => { const o = new THREE.Mesh(g, m); if (order) o.renderOrder = order; else o.receiveShadow = true; group.add(o); return o; };

  // the bed, and the wall going down to it: dry stone at the lip, dark and green at the waterline
  mesh(rings([[0.1, 0.1, 0.26, 0.36, 0.38], [3.4, 0.1, 0.30, 0.40, 0.40], [WALL - 0.02, 0.12, 0.36, 0.42, 0.36], [WALL - 0.02, LEVEL + 0.02, 0.09, 0.12, 0.07], [WALL - 0.02, 0.66, 0.24, 0.22, 0.16]], 28),
    partMaterial(new THREE.MeshStandardMaterial({ name: 'srf_cobble', vertexColors: true, roughness: 0.9, metalness: 0 })));
  // lost change: thickest where people throw it from
  const cp = [], cc = [], ci = [];
  for (let k = 0; k < 64; k++) {
    const a = r() * 6.28, q = 3.05 + Math.sqrt(r()) * 1.65, [x, , z] = at(q, a, 0), s = 0.10 + r() * 0.05, y = 0.17 + r() * 0.03, tx = (r() - 0.5) * 0.5, tz = (r() - 0.5) * 0.5, c = r() < 0.72 ? [1.0, 0.62, 0.10] : [0.95, 0.95, 0.92], b = cp.length / 3;
    for (let i = 0; i < 6; i++) { const u = Math.cos(i * 1.0472 + a) * s, v = Math.sin(i * 1.0472 + a) * s; cp.push(x + u, y + u * tx + v * tz, z + v); cc.push(...c); }
    ci.push(b, b + 2, b + 1, b, b + 3, b + 2, b, b + 4, b + 3, b, b + 5, b + 4);
  }
  mesh(geometry(cp, ci, { color: [cc, 3] }), partMaterial(new THREE.MeshStandardMaterial({ name: 'srfw_brass', vertexColors: true, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.62, depthWrite: false })), 3);   // drawn over the pool, thinly: under it they drown

  // the pool: shallow, so the lakes' shader keeps it pale, lights a net on the bed and rolls small lines off the wall
  const pool = keep('pool', () => waterMaterial(COLORS)); trackWater(pool);
  mesh(rings([[0.4, LEVEL, 1, 1, 1, 0.17], [3.0, LEVEL, 1, 1, 1, 0.16], [4.5, LEVEL, 1, 1, 1, 0.12], [WALL, LEVEL, 1, 1, 1, 0.055]], 28), pool, 2);
  const shared = {}; for (const k of ['uTime', 'uLight', 'uFoam', 'uShallow', 'uSun']) shared[k] = pool.uniforms[k];

  // what the falling water does to it: rings running out from every landing, a boil under the trolley, foam at the foot
  // of whatever stands in the pool
  const drops = [[SPILL, 0, 1.0], ...TAPS.map(a => [Math.cos(a) * REACH, Math.sin(a) * REACH, 0.55])];
  const loop = (n, body) => Array.from({ length: n }, (_, i) => body.replaceAll('#', i)).join('\n');
  mesh(rings([[0.4, LEVEL + 0.012], [WALL, LEVEL + 0.012]], 28), keep('splash', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uDrop: { value: drops.map(d => new THREE.Vector3(...d)) }, uFoot: { value: PLINTHS.map(a => new THREE.Vector2(Math.cos(a) * 3.85, Math.sin(a) * 3.85)) } },
    vertexShader: `varying vec2 vP; void main(){ vP = vec2(position.x, -position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${LIB} varying vec2 vP; uniform vec3 uDrop[5]; uniform vec2 uFoot[5];
      float box(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
      void drop(vec3 q, float n, inout float a){
        float d = length(vP - q.xy), wob = (n - 0.5) * 0.16, k = 0.0;
        for (int i = 0; i < 3; i++) { float t = fract(uTime * 0.55 + float(i) / 3.0 + q.x), R = t * (0.8 + 1.1 * q.z); k += smoothstep(0.075, 0.0, abs(d + wob - R)) * (1.0 - t) * smoothstep(0.0, 0.12, t); }
        float boil = smoothstep(0.62 * q.z + 0.12, 0.05, d + (n - 0.5) * 0.5);
        a = max(a, max(k * 0.62, boil * (0.55 + 0.45 * n)));
      }
      void main(){
        float n = vn(vP * 5.0 + vec2(uTime * 1.3, -uTime * 1.7)) * 0.6 + vn(vP * 11.0 - uTime * 2.1) * 0.4, a = 0.0;
        ${loop(5, 'drop(uDrop[#], n, a);')}
        float f = 9.0; ${loop(5, 'f = min(f, box(vP - uFoot[#], vec2(0.51)));')}
        const vec2 c = vec2(0.9903, 0.1392); f = min(f, box(vec2(dot(vP, c), dot(vP, vec2(-c.y, c.x))), vec2(1.85, 1.45)));
        f += (n - 0.42) * 0.34; a = max(a, smoothstep(0.16, 0.0, f) * (0.25 + 0.45 * n));             // ragged: it laps, it is not a frame
        gl_FragColor = vec4(uFoam * (uLight * 0.92 + 0.08), a * 0.9);
      }` })), 3);

  // falling water: sheets with threads running down them, clear at the lip and white by the time they land.
  // aF: across (-1..1), how far fallen (0..1), metres fallen, a number of its own
  const fp = [], fa = [], fi = [];
  const sheet = (rows, seed) => rows.forEach(([p, side, w, t, m], j) => {
    for (const u of [-1, 0, 1]) { fp.push(p[0] + side[0] * u * w, p[1] + side[1] * u * w, p[2] + side[2] * u * w); fa.push(u, t, m, seed); }
    if (j) { const b = fp.length / 3 - 6; for (const q of [0, 1]) fi.push(b + q, b + q + 3, b + q + 1, b + q + 1, b + q + 3, b + q + 4); }
  });
  { const rows = []; let m = 0, last = null; for (let j = 0; j <= 9; j++) { const t = j / 9, x = 1.40 + (SPILL - 1.40) * t, y = 4.37 - (4.37 - LEVEL) * (0.12 * t + 0.88 * t * t); if (last) m += Math.hypot(x - last[0], y - last[1]); last = [x, y]; rows.push([[x, y, 0], [0, 0, 1], 0.52 + 0.14 * t, t, m]); } sheet(rows, 1); }
  // a tap's arc, wide across the view: the camera never turns, and the fountain stands an eighth round to it
  TAPS.forEach((a, k) => { const rows = []; let m = 0, last = null; for (let j = 0; j <= 7; j++) { const t = j / 7, q = 4.87 + (REACH - 4.87) * t, y = 1.23 + 2.0 * t - (2.0 + 1.23 - LEVEL) * t * t; if (last) m += Math.hypot(q - last[0], y - last[1]); last = [q, y]; const dx = -Math.cos(a), dy = 2.0 - 2 * (3.23 - LEVEL) * t, dz = Math.sin(a), n = new THREE.Vector3(dx * 1.97, dy, dz * 1.97).cross(VIEW).normalize(); rows.push([at(q, a, y), [n.x, n.y, n.z], 0.055 + 0.075 * t, t, m]); } sheet(rows, 3 + k * 7); });
  // the trolley is full to its lip: the top of the water, and its near side behind the wires
  { const L = 4.35, b = [[-0.62, L], [1.38, L], [1.16, 3.52], [-0.72, 4.06]], add = (pts, t) => { const s = fp.length / 3; pts.forEach(p => { fp.push(...p); fa.push(p[0] * 0.3, t, p[1] * 0.4 + p[2] * 0.7, 40); }); fi.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    add([[b[0][0], L, 0.55], [b[1][0], L, 0.55], [b[1][0], L, -0.55], [b[0][0], L, -0.55]], 0.05); add(b.map(([x, y]) => [x, y, 0.55]), 0.1); }
  mesh(geometry(fp, fi, { aF: [fa, 4] }), keep('fall', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uFade, uFadeR },
    vertexShader: `attribute vec4 aF; varying vec4 vF; varying vec3 vE; void main(){ vF = aF; vec4 m = modelViewMatrix * vec4(position, 1.0); vE = m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `${LIB} varying vec4 vF; varying vec3 vE; uniform vec4 uFade; uniform vec2 uFadeR;
      void main(){
        float big = step(vF.w, 2.0), still = step(30.0, vF.w), run = vF.z * 0.9 - uTime * mix(2.6, 0.12, still), u = vF.x;
        float th = vn(vec2(u * mix(1.6, 6.5, big) + vF.w, run)) * 0.6 + vn(vec2(u * mix(3.0, 15.0, big) + vF.w, run * 1.9)) * 0.4;
        float white = clamp(smoothstep(0.42, 0.80, th) * (0.5 + 0.5 * vF.y) + vF.y * vF.y * 0.45, 0.0, 1.0) * (1.0 - 0.75 * still);
        float edge = mix(1.0 - smoothstep(0.62 + 0.3 * th, 1.0, abs(u)), 1.0, still);
        float a = edge * mix(mix(0.42, 0.78, vF.y) + 0.35 * white, 0.5 + 0.2 * th, still) * (1.0 - smoothstep(0.96, 1.0, vF.y) * 0.4);
        vec2 fd = (uFade.w > 1.5 ? vE.xy * (uFade.z / min(vE.z, -0.05)) : vE.xy) - uFade.xy; fd.y *= fd.y < 0.0 ? 2.0 : 0.8;                         // and it opens round the hero with the trolley (seeThrough)
        a *= 1.0 - (1.0 - smoothstep(uFadeR.x, uFadeR.y, length(fd))) * smoothstep(1.0, 2.6, vE.z - uFade.z) * (uFade.w > 2.5 ? 0.0 : min(1.0, uFade.w));
        vec3 col = mix(uShallow * uLight * (0.85 + 0.35 * th), uFoam * (uLight * 0.95 + 0.05), white) + uSun * white * 0.05;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.94));
      }` })), 4);

  // and the drops it throws up
  const dp = [], ds = [], di = [];
  for (let k = 0; k < 24; k++) { const d = drops[k < 14 ? 0 : 1 + k % 4], b = dp.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { dp.push(d[0], LEVEL, -d[1]); ds.push(u, v, 0, k); } di.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  mesh(geometry(dp, di, { aS: [ds, 4] }), keep('drops', () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: `${LIB} attribute vec4 aS; varying vec2 vS; varying float vA; void main(){ float s = h1(vec2(aS.w, 3.0)), g = h1(vec2(aS.w, 9.0)), big = step(aS.w, 13.5), t = fract(uTime * (0.9 + 0.5 * s) + g), a = 6.283 * h1(vec2(aS.w, floor(uTime * (0.9 + 0.5 * s) + g)));
      vec3 p = position + vec3(cos(a), 0.0, sin(a)) * (0.18 + 0.75 * g * t) * mix(0.5, 1.0, big); p.y += (1.0 + s) * mix(0.35, 0.75, big) * 4.0 * t * (1.0 - t);
      vS = aS.xy; vA = 1.0 - t * t; vec4 m = modelViewMatrix * vec4(p, 1.0); m.xy += aS.xy * mix(0.025, 0.045, s); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `${LIB} varying vec2 vS; varying float vA; void main(){ float d = length(vS); gl_FragColor = vec4(uFoam * (uLight * 0.95 + 0.05), smoothstep(1.0, 0.5, d) * vA * 0.85); }` })), 5);
  return group;
}
// where the camera looks along, in the fountain's own turned axes (camera: from +x +z and above; the fountain: turned PI / 4)
const VIEW = new THREE.Vector3(0, -Math.sin(38 * Math.PI / 180), -Math.cos(38 * Math.PI / 180));
