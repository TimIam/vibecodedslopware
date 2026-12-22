// Aisle of the Damned: draws a dungeon laid out by js/cave.js. The ground, the rock walls and what is on top of them,
// the pits, the bridges, the ceiling and the light; each dungeon's own look comes from js/dungeons/<id>-view.js.
// docs/DUNGEONS-2.md is the contract.
//
//   const v = createCaveView({ floor, id, theme, add, own, trash, quality, pack })
//   v.update(dt, { hero, camera, time })     every frame
//   v.lamps / v.ctx
//
// How it is seen decides how it is drawn. From above (the classic camera) the walls between the camera and the ground
// sink to a kerb and there is no ceiling; from behind the hero or through its eyes the walls stand full height and the
// ceiling is there. It is all one mesh: a vertex knows which way its wall faces (aN), and the shader lowers the ones
// that face away from the camera (uCut 1) or none (uCut 0). It works at any camera angle.
//
// Light: every lamp is baked once into a small light map over the ground (colour + direction, blocked by rock), which the
// walls, the floor and every prop made with ctx.lit() read. So the whole dungeon is lit for the price of two texture reads,
// and the nearest few lamps are real point lights on top for the hero, the monsters and their shine.
import * as THREE from 'three';
import { applySurface, surfaceKey } from './surfaces.js';
import { CELL, sample, ceilingAt, sight, gradient } from './cave.js';
import { rng } from './rng.js';
import { groundLook } from './ground-look.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const caveU = {                       // shared by every cave material; one dungeon is up at a time
  uField: { value: null }, uLightC: { value: null }, uLightD: { value: null }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) },   // origin x, z, 1 / size x, 1 / size z
  uCut: { value: 1 }, uCam: { value: new THREE.Vector2(0.7071, 0.7071) }, uLow: { value: 0.2 }, uHero: { value: new THREE.Vector4(0, 0, 0, 1) }, uTimeC: { value: 0 }, uGlow: { value: 1 },
};
// GLSL any biome may use. caveField(p): metres to rock, to a pit, into the special ground (r, g, b). caveLight(p, n): lamp light there.
export const CAVE_GLSL = /* glsl */`
  uniform sampler2D uField, uLightC, uLightD; uniform vec4 uBox, uHero; uniform vec2 uCam; uniform float uCut, uLow, uTimeC, uGlow;
  vec2 caveUv(vec2 p) { return (p - uBox.xy) * uBox.zw; }
  vec3 caveField(vec2 p) { return texture2D(uField, caveUv(p)).rgb * 16.0 - 8.0; }
  float caveHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float caveNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(caveHash(i), caveHash(i + vec2(1, 0)), f.x), mix(caveHash(i + vec2(0, 1)), caveHash(i + vec2(1, 1)), f.x), f.y); }
  vec3 caveLight(vec3 p, vec3 n) { vec2 uv = caveUv(p.xz + n.xz * 0.5); vec4 c = texture2D(uLightC, uv); vec3 d = texture2D(uLightD, uv).rgb * 2.0 - 1.0;
    float k = 0.35 + 0.65 * max(0.0, dot(n, normalize(d + vec3(0.0, 0.25, 0.0)))); return c.rgb * c.rgb * 6.0 * k * mix(1.0, 0.45, smoothstep(2.0, 7.0, p.y)) * uGlow; }
  float caveCut(vec2 n) { return mix(1.0, uLow, uCut * smoothstep(0.3, -0.25, dot(n, uCam))); }`;

const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
/** Put the baked lamp light on any MeshStandardMaterial (props, walls). opts: { surface: 'srfw_...', cut: the geometry has aN,
 *  vertex, fragment, light: GLSL put after begin_vertex / color_fragment / lights_fragment_end, pars: GLSL before main, uniforms, key }.
 *  In your GLSL: vCave is the world position, caveN the world normal (light only), diffuseColor, roughnessFactor, totalEmissiveRadiance as usual. */
export function caveMaterial(mat, o = {}) {
  if (mat.userData.cave) return mat; mat.userData.cave = true;
  const prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => {
    prev?.call(mat, s, r); if (o.surface) applySurface(s, o.surface);
    Object.assign(s.uniforms, caveU, o.uniforms || {});
    s.vertexShader = after(s.vertexShader, 'common', `varying vec3 vCave; ${o.cut ? 'attribute vec2 aN; varying vec2 vCaveN;' : ''}\n${CAVE_GLSL}\n${o.pars || ''}`);
    s.vertexShader = after(s.vertexShader, 'begin_vertex', `${o.cut ? 'transformed.y *= caveCut(aN); vCaveN = aN;' : ''}\n${o.vertex || ''}\n vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n cw = instanceMatrix * cw;\n#endif\n vCave = (modelMatrix * cw).xyz;`);
    s.fragmentShader = after(s.fragmentShader, 'common', `varying vec3 vCave; ${o.cut ? 'varying vec2 vCaveN;' : ''}\n${CAVE_GLSL}\n${o.pars || ''}`);
    if (o.fragment) s.fragmentShader = after(s.fragmentShader, 'color_fragment', o.fragment);
    if (o.emissive) s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', o.emissive);
    if (o.rough) s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', o.rough);
    s.fragmentShader = after(s.fragmentShader, 'lights_fragment_end', `{ vec3 caveN = inverseTransformDirection(normal, viewMatrix); reflectedLight.indirectDiffuse += diffuseColor.rgb * caveLight(vCave, caveN);\n${o.light || ''} }`);
  };
  mat.customProgramCacheKey = () => (k0 ? k0.call(mat) : '') + '|cave' + (o.key || '') + (o.cut ? 'c' : '') + (o.surface ? surfaceKey(o.surface) : '');
  return mat;
}

// ------------------------------------------------------------------ meshes from fields (marching squares)
// The ground where f(k) > 0, as { pos: [x, z, ...], tri, edge: [[a, b], ...] } with the outline running round it.
export function fill(floor, f, step = 1) {
  const { w, h, ox, oz } = floor, pos = [], tri = [], edge = [], ids = new Map();
  const node = k => { let v = ids.get(k); if (v === undefined) { ids.set(k, v = pos.length / 2); pos.push(ox + (k % w) * CELL, oz + Math.floor(k / w) * CELL); } return v; };
  const cross = (a, b) => { const key = Math.min(a, b) * 4 + (Math.abs(a - b) > 1 ? 1 : 0) + 0.5; let v = ids.get(key); if (v === undefined) { const t = clamp(f(a) / (f(a) - f(b)), 0.02, 0.98); ids.set(key, v = pos.length / 2); pos.push(ox + ((a % w) + ((b % w) - (a % w)) * t) * CELL, oz + (Math.floor(a / w) + (Math.floor(b / w) - Math.floor(a / w)) * t) * CELL); } return v; };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const c = [j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i], in_ = c.map(k => f(k) > 0), n = in_.filter(Boolean).length; if (!n) continue;
    if (n === 4) { const q = c.map(node); tri.push(q[0], q[3], q[2], q[0], q[2], q[1]); continue; }
    if (n === 2 && in_[0] === in_[2]) {                        // two opposite corners: two separate triangles
      for (let m = 0; m < 4; m++) if (in_[m]) { const a = node(c[m]), b = cross(c[m], c[(m + 1) % 4]), d = cross(c[m], c[(m + 3) % 4]); tri.push(a, d, b); edge.push([b, d]); }
      continue;
    }
    const ring = [], cut = [];
    for (let m = 0; m < 4; m++) { const a = c[m], b = c[(m + 1) % 4]; if (in_[m]) ring.push(node(a)); if (in_[m] !== in_[(m + 1) % 4]) { const v = cross(a, b); ring.push(v); cut.push([v, in_[m]]); } }
    for (let m = 1; m < ring.length - 1; m++) tri.push(ring[0], ring[m + 1], ring[m]);
    const out = cut.find(x => x[1])[0], back = cut.find(x => !x[1])[0]; edge.push([out, back]);
  }
  return { pos, tri, edge };
}
// The outline as long runs of points, so a wall can be built along it with a running length.
export function runs(m) {
  const next = new Map(m.edge.map(([a, b]) => [a, b])), heads = new Set(next.keys()); for (const b of next.values()) heads.delete(b);
  const out = [], used = new Set();
  for (const s of [...heads, ...next.keys()]) { if (used.has(s)) continue; const run = [s]; used.add(s); let c = next.get(s); while (c !== undefined && !used.has(c)) { run.push(c); used.add(c); c = next.get(c); } out.push({ v: run, closed: c === s }); }
  return out;
}
export function noise3(seed) {
  const g = new Float32Array(512), r = rng(seed); for (let i = 0; i < 512; i++) g[i] = r() * 2 - 1;
  const at = (i, j, k) => g[(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & 511], sm = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k); const L = (a, b) => mix(at(i, a, b), at(i + 1, a, b), u); return mix(mix(L(j, k), L(j + 1, k), v), mix(L(j, k + 1), L(j + 1, k + 1), v), w); };
}

// ------------------------------------------------------------------ the light map
function bakeLights(floor, lamps, ambient) {
  const step = 2, W = Math.ceil(floor.w / step), H = Math.ceil(floor.h / step), acc = new Float32Array(W * H * 3), dir = new Float32Array(W * H * 3), c = new THREE.Color();
  for (const l of lamps) {
    c.set(l.color); const R = l.reach || 11, I = l.power ?? 1, y = l.y ?? 2.2, i0 = Math.max(0, Math.floor((l.x - R - floor.ox) / CELL / step)), i1 = Math.min(W - 1, Math.ceil((l.x + R - floor.ox) / CELL / step)), j0 = Math.max(0, Math.floor((l.z - R - floor.oz) / CELL / step)), j1 = Math.min(H - 1, Math.ceil((l.z + R - floor.oz) / CELL / step));
    const sx = l.x + (l.nx || 0) * 0.45, sz = l.z + (l.nz || 0) * 0.45;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = Math.min(floor.h - 1, j * step) * floor.w + Math.min(floor.w - 1, i * step); if (floor.rock[k] < -1.2) continue;
      let x = floor.ox + i * step * CELL, z = floor.oz + j * step * CELL; const dx = l.x - x, dz = l.z - z, d = Math.hypot(dx, dz); if (d > R) continue;
      if (floor.rock[k] < 0.15) { const [gx, gz] = gradient(floor, floor.rock, x, z); const m = 0.2 - floor.rock[k]; x += gx * m; z += gz * m; }      // a wall is lit by what its face sees
      if (d > 1 && !sight(floor, sx, sz, x, z)) continue;
      const f = 1 - (d / R) ** 2, v = I * f * f / (1 + d * d * 0.09), q = (j * W + i) * 3, lum = v * (c.r * 0.3 + c.g * 0.6 + c.b * 0.1 + 0.05), n = Math.hypot(dx, y, dz) || 1;
      acc[q] += c.r * v; acc[q + 1] += c.g * v; acc[q + 2] += c.b * v; dir[q] += dx / n * lum; dir[q + 1] += y / n * lum; dir[q + 2] += dz / n * lum;
    }
  }
  const a = new THREE.Color(ambient || '#000000'), C = new Uint8Array(W * H * 4), D = new Uint8Array(W * H * 4), S = Float32Array.from(acc);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) for (let m = 0; m < 3; m++) { const q = (j * W + i) * 3 + m; S[q] = acc[q] * 0.4 + (acc[q - 3] + acc[q + 3] + acc[q - W * 3] + acc[q + W * 3]) * 0.15; }      // soft shadow edges
  for (let k = 0; k < W * H; k++) {
    for (let m = 0; m < 3; m++) C[k * 4 + m] = Math.round(255 * clamp(Math.sqrt((S[k * 3 + m] + [a.r, a.g, a.b][m]) / 6), 0, 1));      // (the shader squares it and multiplies by 6)
    const l = Math.hypot(dir[k * 3], dir[k * 3 + 1], dir[k * 3 + 2]) || 1; for (let m = 0; m < 3; m++) D[k * 4 + m] = Math.round(127.5 + 127.5 * dir[k * 3 + m] / l); if (!dir[k * 3 + 1]) D[k * 4 + 1] = 255; C[k * 4 + 3] = D[k * 4 + 3] = 255;
  }
  const tex = d => { const t = new THREE.DataTexture(d, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { C: tex(C), D: tex(D), size: [W * step * CELL, H * step * CELL] };
}

// ------------------------------------------------------------------ the view
export function createCaveView({ floor, id, theme, add, own, trash, quality = 'high', pack = {}, kit = null, scatter = null }) {
  const look = pack.look || {}, S = { floor: {}, wall: {}, cap: {}, ceiling: {}, pit: {}, ...(pack.surfaces || {}) }, low = quality === 'low' || quality === 'soft';
  const r = rng((floor.seed * 13 + 5) | 0), N = noise3((floor.seed * 7 + 3) | 0), col = c => new THREE.Color(c), keep = o => { trash.push(o); return o; };
  const { w, h, ox, oz, rock, pit } = floor;
  // the fields as a texture: metres / 16 + 0.5, one texel a cell
  const F = new Uint8Array(w * h * 4), enc = v => clamp(Math.round((v / 16 + 0.5) * 255), 0, 255);
  for (let k = 0; k < w * h; k++) { F[k * 4] = enc(rock[k]); F[k * 4 + 1] = enc(pit[k]); F[k * 4 + 2] = enc(floor.surf ? floor.surf[k] : -8); F[k * 4 + 3] = 255; }
  const field = keep(new THREE.DataTexture(F, w, h)); field.magFilter = field.minFilter = THREE.LinearFilter; field.needsUpdate = true;
  caveU.uField.value = field; caveU.uBox.value.set(ox - CELL / 2, oz - CELL / 2, 1 / (w * CELL), 1 / (h * CELL));
  const lamps = [...floor.lights.map(l => ({ ...l })), ...(pack.extraLights?.(floor, r) || [])], light = { ...(look.light || {}) };
  for (const l of lamps) { l.power ??= light.power ?? 1.3; l.reach ??= light.reach ?? 12; }
  const map = bakeLights(floor, lamps, light.ambient); keep(map.C); keep(map.D); caveU.uLightC.value = map.C; caveU.uLightD.value = map.D;
  // (the light map is a touch bigger than the field when the grid is odd: the difference is under half a metre at the far edge)

  const std = (o, m = {}) => keep(caveMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, metalness: 0, ...m }), o));
  const mesh = (pos, idx, colors, extra, mat, { cast = false, receive = true, name = '' } = {}) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    for (const [k, [a, n]] of Object.entries(extra || {})) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; m.name = name; m.matrixAutoUpdate = false; add(own(m)); return m;
  };
  const ctx = { THREE, floor, id, theme, add, own, keep, trash, quality, low, r, noise: N, U: caveU, GLSL: CAVE_GLSL, material: std, lit: caveMaterial, mesh, fill: (f, s) => fill(floor, f, s), runs, lamps, kit, scatter, sample: (f, x, z) => sample(floor, f, x, z), ceilingAt: (x, z) => ceilingAt(floor, x, z), group: null, parts: {} };

  // ---- the ground
  {
    if (!S.floor.fragment && !S.floor.material) S.floor = { ...S.floor, ...groundLook(floor.surface?.kind) };   // a pack with no floor of its own still shows its special ground
    const m = fill(floor, k => Math.min(rock[k] + 0.12, pit[k])), P = [], c0 = col(S.floor.color || theme.floor), c1 = col(S.floor.color2 || S.floor.color || theme.floor).multiplyScalar(S.floor.color2 ? 1 : 0.8), C = [], t = new THREE.Color();
    for (let i = 0; i < m.pos.length; i += 2) { const x = m.pos[i], z = m.pos[i + 1], n = clamp(N(x / 6, 0, z / 6) * 0.7 + N(x / 1.9, 3, z / 1.9) * 0.3 + 0.5, 0, 1); P.push(x, 0, z); t.copy(c0).lerp(c1, n); C.push(t.r, t.g, t.b); }
    ctx.parts.floor = mesh(P, m.tri, C, null, S.floor.material?.(ctx) || std({ surface: 'srfw_' + (S.floor.surface || 'stone_rubble'), key: 'floor' + id, uniforms: S.floor.uniforms, pars: S.floor.pars, rough: S.floor.rough, light: S.floor.light, emissive: S.floor.emissive,
      fragment: `vec3 cf = caveField(vCave.xz); diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.1, 1.5, cf.r)) * mix(0.6, 1.0, smoothstep(0.0, 0.7, cf.g));\n${S.floor.fragment || ''}` }, S.floor.params), { name: 'cave-floor' });
  }
  // ---- the walls: rows of points up from the outline, pushed about by the pack's profile
  const outline = fill(floor, k => rock[k]), runsW = runs(outline), wallH = floor.wallH;
  const rows = low ? 5 : 9, P = [], idx = [], C = [], A = [], UV = [], cLow = col(S.wall.low || theme.wall).multiplyScalar(S.wall.low ? 1 : 0.55), cHi = col(S.wall.color || theme.wall), tc = new THREE.Color(), rim = new Map();
  // push(x, y01, z, along) -> metres into the open (+) or into the rock (-) at that height
  const push = S.wall.profile || (floor.style === 'built' ? (x, y) => y < 0.14 ? 0.12 : y > 0.88 ? 0.16 : 0 : (x, y, z) => { const a = N(x / 2.6, y * 1.6, z / 2.6), b = N(x / 0.9 + 9, y * 4, z / 0.9); return -0.2 + (a * 0.55 + b * 0.18) * Math.sin(Math.min(1, y * 1.3 + 0.12) * Math.PI / 1.02); });
  for (const run of runsW) {
    const n = run.v.length, base = P.length / 3; let along = 0;
    for (let i = 0; i < n + (run.closed ? 1 : 0); i++) {
      const v = run.v[i % n], x = outline.pos[v * 2], z = outline.pos[v * 2 + 1]; let [gx, gz] = gradient(floor, rock, x, z, 0.6); if (!gx && !gz) gx = 1;
      if (i) { const u = run.v[(i - 1) % n]; along += Math.hypot(x - outline.pos[u * 2], z - outline.pos[u * 2 + 1]); }
      for (let q = 0; q < rows; q++) {
        const y = q / (rows - 1), d = q === 0 ? Math.max(-0.05, push(x, 0, z, along)) : push(x, y, z, along);
        P.push(x + gx * d, y * wallH - (q ? 0 : 0.05), z + gz * d); A.push(gx, gz); UV.push(along, y * wallH); tc.copy(cLow).lerp(cHi, Math.min(1, y * 1.7)); const m = 1 + N(x / 3, y * 2, z / 3) * 0.16; C.push(tc.r * m, tc.g * m, tc.b * m);
        if (q === rows - 1) rim.set(v, [x + gx * d, z + gz * d, gx, gz]);
      }
      if (i) { const a = base + (i - 1) * rows, b = base + i * rows; for (let q = 0; q < rows - 1; q++) idx.push(a + q, a + q + 1, b + q, b + q, a + q + 1, b + q + 1); }
    }
  }
  const wallMat = S.wall.material?.(ctx) || std({ surface: (S.wall.uv ? 'srf_' : 'srfw_') + (S.wall.surface || 'stone_rubble'), cut: true, key: 'wall' + id, uniforms: S.wall.uniforms, pars: S.wall.pars, vertex: S.wall.vertex, fragment: S.wall.fragment, rough: S.wall.rough, light: S.wall.light, emissive: S.wall.emissive }, { side: THREE.DoubleSide, ...S.wall.params });
  ctx.parts.wall = mesh(P, idx, C, { aN: [A, 2], uv: [UV, 2] }, wallMat, { cast: true, name: 'cave-wall' });
  // ---- on top of the rock: joined to the wall's upper rim, then away into the dark
  {
    const m = fill(floor, k => rock[k] < -6 ? -1 : -rock[k]), onRim = new Map(); for (const [, q] of rim) onRim.set(Math.round(q[0] * 50) + ',' + Math.round(q[1] * 50), q);
    const byPos = new Map(); for (const [v, q] of rim) byPos.set(outline.pos[v * 2].toFixed(3) + ',' + outline.pos[v * 2 + 1].toFixed(3), q);
    const P2 = [], C2 = [], A2 = [], cap = col(S.cap.color || theme.rock), dark = col(S.cap.dark || theme.bg || '#050508');
    for (let i = 0; i < m.pos.length; i += 2) {
      let x = m.pos[i], z = m.pos[i + 1]; const q = byPos.get(x.toFixed(3) + ',' + z.toFixed(3)), d = q ? 0 : Math.max(0, -sample(floor, rock, x, z)); let g;
      if (q) { [x, z] = q; g = [q[2], q[3]]; } else g = gradient(floor, rock, x, z, 0.6);
      const y = wallH + (q ? 0 : (0.35 + N(x / 2.2, 5, z / 2.2) * 0.55 + N(x / 0.8, 8, z / 0.8) * 0.15) * Math.min(1, d / 1.2) * (S.cap.rough ?? 1)); P2.push(x, y, z); A2.push(g[0], g[1]);
      tc.copy(cap).multiplyScalar(1 + N(x / 2, 1, z / 2) * 0.25).lerp(dark, clamp((d - 0.4) / 4, 0, 1)); C2.push(tc.r, tc.g, tc.b);
    }
    ctx.parts.cap = mesh(P2, m.tri, C2, { aN: [A2, 2] }, S.cap.material?.(ctx) || std({ surface: 'srfw_' + (S.cap.surface || S.wall.surface || 'stone_rubble'), cut: true, key: 'cap' + id, fragment: `diffuseColor.rgb *= smoothstep(-6.0, -0.5, caveField(vCave.xz).r) * 0.9 + 0.1;\n${S.cap.fragment || ''}`, light: S.cap.light }, S.cap.params), { name: 'cave-cap' });
  }
  // ---- overhead: only there for the cameras that stand on the ground
  {
    const m = fill(floor, k => rock[k] + 0.9), P3 = [], C3 = [], c = col(S.ceiling.color || theme.wall).multiplyScalar(S.ceiling.color ? 1 : 0.7);
    for (let i = 0; i < m.pos.length; i += 2) { const x = m.pos[i], z = m.pos[i + 1], d = sample(floor, rock, x, z), y = d <= 0.05 ? wallH - 0.1 : ceilingAt(floor, x, z) + (floor.style === 'built' ? 0 : N(x / 2.4, 2, z / 2.4) * 0.7 + N(x / 0.9, 4, z / 0.9) * 0.2) * Math.min(1, d / 1.5); P3.push(x, y, z); const k = 1 + N(x / 3, 7, z / 3) * 0.2; C3.push(c.r * k, c.g * k, c.b * k); }
    for (let i = 0; i < m.tri.length; i += 3) { const t = m.tri[i + 1]; m.tri[i + 1] = m.tri[i + 2]; m.tri[i + 2] = t; }
    ctx.parts.ceiling = mesh(P3, m.tri, C3, null, S.ceiling.material?.(ctx) || std({ surface: 'srfw_' + (S.ceiling.surface || S.wall.surface || 'stone_rubble'), key: 'ceil' + id, fragment: S.ceiling.fragment, light: S.ceiling.light }, S.ceiling.params), { receive: false, name: 'cave-ceiling' });
  }
  // ---- pits: their sides go down into a colour of their own; a fluid fills the shallow kinds
  if (floor.pitKind) {
    const D = S.pit.depth ?? 9, fluid = S.pit.level != null, bottom = fluid ? S.pit.level - 0.8 : -D, m = fill(floor, k => Math.min(pit[k], rock[k] + 0.6)), P4 = [], I4 = [], C4 = [], top = col(S.pit.top || theme.wall).multiplyScalar(0.8), deep = col(S.pit.deep || '#000000'), nr = fluid ? 3 : 7;
    for (const run of runs(m)) { const n = run.v.length, base = P4.length / 3; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n], x = m.pos[v * 2], z = m.pos[v * 2 + 1], [gx, gz] = gradient(floor, pit, x, z, 0.6); for (let q = 0; q < nr; q++) { const y = q / (nr - 1), o = q ? 0.25 + y * 0.8 + N(x / 1.6, y * 5, z / 1.6) * 0.45 : 0; P4.push(x + gx * o, y * bottom, z + gz * o); tc.copy(top).lerp(deep, Math.pow(y, 0.7)); C4.push(tc.r, tc.g, tc.b); } if (i) { const a = base + (i - 1) * nr, b = base + i * nr; for (let q = 0; q < nr - 1; q++) I4.push(a + q, b + q, a + q + 1, b + q, b + q + 1, a + q + 1); } } }
    ctx.parts.pit = mesh(P4, I4, C4, null, S.pit.material?.(ctx) || std({ surface: 'srfw_' + (S.pit.surface || S.wall.surface || 'stone_rubble'), key: 'pit' + id, fragment: S.pit.fragment, light: `reflectedLight.indirectDiffuse *= smoothstep(${(bottom * 0.9).toFixed(2)}, 0.0, vCave.y); reflectedLight.directDiffuse *= smoothstep(${(bottom * 0.7).toFixed(2)}, 0.0, vCave.y);\n${S.pit.light || ''}` }, { side: THREE.DoubleSide, ...S.pit.params }), { name: 'cave-pit' });
    const b = fill(floor, k => Math.min(-pit[k] + 0.9, rock[k] + 0.9)), P5 = []; for (let i = 0; i < b.pos.length; i += 2) P5.push(b.pos[i], fluid ? S.pit.level : bottom, b.pos[i + 1]);
    const g = col(S.pit.glow || S.pit.deep || '#000000');
    ctx.parts.fluid = mesh(P5, b.tri, null, null, S.pit.fluid?.(ctx) || keep(caveMaterial(new THREE.MeshStandardMaterial({ color: g, emissive: g, emissiveIntensity: S.pit.glowI ?? 0.5, roughness: 0.4 }), { key: 'fluid' })), { receive: fluid, name: 'cave-fluid' });
  }
  // ---- bridges
  for (const b of floor.bridges) {
    const made = pack.bridge?.(ctx, b); if (made) { add(made); continue; }
    const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), g = keep(new THREE.BoxGeometry(b.w, 0.35, L, 3, 1, 12)), clear = b.kind === 'clear', c = col(clear ? '#cfeeff' : theme.wall), cs = []; for (let i = 0; i < g.attributes.position.count; i++) cs.push(c.r, c.g, c.b); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
    const mt = clear ? std({ key: 'clearbridge', fragment: 'float hd = distance(vCave.xz, uHero.xy); diffuseColor.a = 0.05 + 0.5 * smoothstep(3.6, 0.6, hd);' }, { transparent: true, depthWrite: false, roughness: 0.08 }) : std({ surface: 'srfw_' + (S.wall.surface || 'stone_rubble'), key: 'bridge' });
    const o = new THREE.Mesh(g, mt); o.position.set((b.a[0] + b.b[0]) / 2, -0.17, (b.a[1] + b.b[1]) / 2); o.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); o.receiveShadow = !clear; o.castShadow = !clear; o.name = 'cave-bridge'; add(o);
  }
  // ---- props and lamps: pack.models[name] = (ctx) => [{ geometry, material, cast }] or a kit name (the atlas)
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  /** Instances of parts at items [{ x, y, z, rot, s, sy, color, nx, nz }], in chunks so what is out of sight is not drawn. */
  ctx.instances = (name, parts, items, { cast = true, chunk = 34 } = {}) => {
    const cells = new Map(); for (const it of items) { const k = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
    const out = []; for (const arr of cells.values()) for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geometry, p.material, arr.length); arr.forEach((it, i) => { const s = it.s ?? 1; im.setMatrixAt(i, M4.compose(V.set(it.x, it.y || 0, it.z), Q.setFromAxisAngle(Y, it.rot || 0), Sc.set(s, s * (it.sy ?? 1), s))); if (it.color && p.tint !== false) im.setColorAt(i, tc.set(it.color)); });
      im.castShadow = cast && p.cast !== false; im.receiveShadow = p.receive !== false; im.name = 'cave:' + name; im.matrixAutoUpdate = false; im.computeBoundingSphere(); if (p.order) im.renderOrder = p.order; add(im); out.push(im);
    } return out;
  };
  const bins = new Map(); for (const p of floor.props) { if (!bins.has(p.name)) bins.set(p.name, []); bins.get(p.name).push(p); }
  for (const [name, items] of bins) { const made = pack.models?.[name]; if (typeof made === 'function') ctx.instances(name, made(ctx), items); else if (typeof made === 'string' && kit) kit(made, items); else ctx.instances(name, [{ geometry: ctx.parts.rockGeo ||= keep(new THREE.DodecahedronGeometry(0.62, 1).translate(0, 0.35, 0)), material: ctx.parts.rockMat ||= keep(caveMaterial(new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 1 }), { surface: 'srfw_stone_rubble', key: 'rock' })) }], items); }
  const lampItems = floor.lights.filter(l => l.name), lb = new Map(); for (const l of lampItems) { if (!lb.has(l.name)) lb.set(l.name, []); lb.get(l.name).push({ ...l, y: 0 }); }
  for (const [name, items] of lb) { const made = pack.models?.[name]; if (typeof made === 'function') ctx.instances(name, made(ctx), items); }
  // ---- the lamps nearest the hero, as real lights
  const nReal = quality === 'soft' ? 2 : low ? 4 : 6, real = Array.from({ length: nReal }, () => { const l = new THREE.PointLight(0xffffff, 0, light.realReach ?? 13, 1.6); l.position.set(0, -60, 0); add(l); return l; });
  const hero = new THREE.PointLight((look.hero || theme.hero)[0], (look.hero || theme.hero)[1], 14, 1.25); hero.name = 'herolight'; add(hero);
  const own2 = pack.build?.(ctx) || null;

  const view = {
    ctx, lamps, look,
    /** camera: any three camera. An orthographic one (from above) gets the cut walls and no ceiling. */
    update(dt, { hero: hr, camera, time = 0 }) {
      const above = !!camera.isOrthographicCamera, e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1;
      caveU.uCut.value += ((above ? 1 : 0) - caveU.uCut.value) * Math.min(1, dt * 7 || 1); caveU.uCam.value.set(e[8] / l, e[10] / l); caveU.uTimeC.value = time;
      ctx.parts.ceiling.visible = !above;
      if (hr) { caveU.uHero.value.set(hr.x, hr.z, 0, 1); hero.position.set(hr.x, above ? 3.2 : 2.6, hr.z); }
      const x = hr ? hr.x : 0, z = hr ? hr.z : 0, near = lamps.map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) })).sort((a, b) => a.d - b.d);
      real.forEach((p, i) => { const n = near[i]; if (!n || n.d > 24) { p.intensity = 0; return; } const q = n.q, s = q.seed || 0, fl = q.steady || light.steady ? 1 + 0.05 * Math.sin(time * 1.7 + s) : 0.88 + 0.09 * Math.sin(time * 9 + s) + 0.06 * Math.sin(time * 23 + s * 3); p.color.set(q.color); p.position.set(q.x + (q.nx || 0) * 0.5, q.y ?? 2.2, q.z + (q.nz || 0) * 0.5); p.intensity = (light.real ?? 16) * fl * clamp((24 - n.d) / 9, 0, 1); });
      own2?.update?.(dt, { hero: hr, camera, time, above });
    },
    dispose() { own2?.dispose?.(); },
  };
  return view;
}
