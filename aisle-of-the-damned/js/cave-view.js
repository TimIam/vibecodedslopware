// Aisle of the Damned: draws a dungeon laid out by js/cave.js. The ground, the rock walls and what is on top of them,
// the pits, the bridges, the ceiling and the light; each dungeon's own look comes from js/dungeons/<id>-view.js.
// docs/DUNGEONS-2.md is the contract.
//
//   const v = createCaveView({ floor, id, theme, add, own, trash, quality, pack })
//   v.update(dt, { hero, camera, time })     every frame
//   v.lamps / v.ctx
//
// How it is seen decides how it is drawn. From above (the classic camera) a wall is only as tall as it may be without
// hiding ground behind it (caveCut in js/cave-light.js: it looks past the wall, away from the camera, through the distance
// field), and there is no ceiling; from behind the hero or through its eyes the walls stand full height and the ceiling is
// there. It is all one mesh, it works at any camera angle and nothing jumps as the camera turns.
//
// Light: js/cave-light.js. What stands in every dungeon unless its look brings its own (rubble at the foot of the walls,
// bridges, water, mist in the deep, light shafts, the portal and the doors): js/cave-bits.js.
import * as THREE from 'three';
import { CELL, sample, ceilingAt, gradient } from './cave.js';
import { rng } from './rng.js';
import { caveU, CAVE_GLSL, caveMaterial, bakeField, bakeLights, createLamps, SHADE, TRAIL } from './cave-light.js';
import * as Bits from './cave-bits.js';
import { solidOf } from './cam-solid.js';
import { groundLook } from './ground-look.js';
export { caveU, CAVE_GLSL, caveMaterial };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ------------------------------------------------------------------ meshes from fields (marching squares)
// The ground where f(k) > 0, as { pos: [x, z, ...], tri, edge: [[a, b], ...], key } with the outline running round it.
// key: what each point is, the same number in every mesh that has it (a grid corner k * 4, a crossing on the way to the next one + 1 or + 2).
export function fill(floor, f, step = 1) {
  const { w, h, ox, oz } = floor, pos = [], tri = [], edge = [], keys = [], ids = new Map();
  const node = k => { let v = ids.get(k * 4); if (v === undefined) { ids.set(k * 4, v = pos.length / 2); keys.push(k * 4); pos.push(ox + (k % w) * CELL, oz + Math.floor(k / w) * CELL); } return v; };
  const cross = (a, b) => { const key = Math.min(a, b) * 4 + (Math.abs(a - b) > 1 ? 2 : 1); let v = ids.get(key); if (v === undefined) { const t = clamp(f(a) / (f(a) - f(b)), 0.02, 0.98); ids.set(key, v = pos.length / 2); keys.push(key); pos.push(ox + ((a % w) + ((b % w) - (a % w)) * t) * CELL, oz + (Math.floor(a / w) + (Math.floor(b / w) - Math.floor(a / w)) * t) * CELL); } return v; };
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
  return { pos, tri, edge, key: keys };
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

// ------------------------------------------------------------------ the rock's own shape, where a look brings no profile
// metres into the open (+) or into the rock (-) at (x, y01, z). Low down never more than feet are kept off by.
function rockProfile(N, style) {
  if (style === 'built') return (x, y) => (y < 0.12 ? 0.16 : y < 0.16 ? 0.1 : y > 0.93 ? 0.24 : y > 0.86 ? 0.14 : 0) + N(x / 1.1, y * 3, x / 3) * 0.02;
  const k = style === 'mixed' ? 0.72 : 1;
  return (x, y, z) => {
    const big = N(x / 3.4, y * 0.8, z / 3.4) * 0.8, rib = 0.24 - Math.abs(N(x / 1.5 + 7, y * 0.55, z / 1.5)) * 0.85;      // bulges, and buttresses standing out between hollows
    const hgt = y * 4.2 + N(x / 6, 1, z / 6) * 1.1, bed = hgt / 0.82, st = bed - Math.floor(bed), hard = 0.55 + N(Math.floor(bed) * 3.1, 2, 5) * 0.9;
    const ledge = (st < 0.72 ? st / 0.72 : (1 - st) / 0.28) * 0.34 * hard;                                                 // beds of harder and softer stone, each leaning out over the last
    const over = Math.max(0, N(x / 5 + 3, 4, z / 5) + 0.25) * 0.75 * clamp((y - 0.5) / 0.3, 0, 1), foot = 0.3 * clamp(1 - y / 0.13, 0, 1);
    return Math.min(y < 0.5 ? 0.34 : 0.34 + (y - 0.5) * 1.6, (big + rib + ledge) * k + over + foot - 0.2 + N(x / 0.6, y * 7, z / 0.6) * 0.07);
  };
}

// ------------------------------------------------------------------ the view
const CHUNK = 26;      // metres: the big meshes are cut into squares of this, so what is out of sight is not drawn
/** The top of the rock, d metres in from its edge: it goes down only where it is black already. Sooner, and a rock one walks round is a crater. */
export const sink = (y, d) => y - clamp((d - 4.4) / 3, 0, 1) * (y - 0.05);
export function createCaveView({ floor, id, theme, add, own, trash, quality = 'high', pack = {}, kit = null, scatter = null }) {
  const t0 = performance.now(), look = pack.look || {}, stone = floor.style === 'built' ? 'stone_block' : 'stone_smooth', own0 = pack.surfaces || {}, S = { floor: { surface: floor.style === 'built' ? 'cobble' : 'stone_rubble', ...own0.floor }, wall: { surface: stone, ...own0.wall }, cap: { surface: own0.wall?.surface || 'stone_smooth', ...own0.cap }, ceiling: { surface: own0.wall?.surface || 'stone_smooth', ...own0.ceiling }, pit: { surface: own0.wall?.surface || 'stone_smooth', ...own0.pit } }, low = quality === 'low' || quality === 'soft';
  const r = rng((floor.seed * 13 + 5) | 0), N = noise3((floor.seed * 7 + 3) | 0), col = c => new THREE.Color(c), keep = o => { trash.push(o); return o; };
  const { rock, pit } = floor, light = { ...(look.light || {}) }, wallH = floor.wallH, built = floor.style === 'built';
  SHADE.steps = quality === 'soft' ? 0 : low ? 4 : quality === 'medium' ? 6 : 9; SHADE.cut = low ? 4 : 7; caveU.uWallH.value = wallH;

  // ---- light: what the walls and doors of every dungeon bring, the dungeon's own lamps, and whatever glows in its look
  const lamps = [...floor.lights.map(l => ({ ...l })), ...(pack.extraLights?.(floor, r) || [])], gates = Bits.plan(floor, { theme, look, pack, arena: id === 'default' }); lamps.push(...gates.lights);
  for (const l of lamps) { l.power ??= light.power ?? 1.3; l.reach ??= light.reach ?? 12; }
  const rig = createLamps({ lamps, n: quality === 'soft' ? 2 : low ? 3 : 5, reach: light.realReach ?? 13, power: light.real ?? 16, steady: light.steady, hero: look.hero || theme.hero, rim: light.rim || [theme.rim || '#b8ccff', 1.5], add });
  const field = bakeField(floor); keep(field.tex);
  const map = bakeLights(floor, lamps, field.solid, { ambient: light.ambient || '#0a0b10', bounce: light.bounce, bounceColor: light.bounceColor || S.floor.color || theme.floor, step: low ? 2 : 1 }); keep(map.C); keep(map.D); caveU.uLightC.value = map.C; caveU.uLightD.value = map.D;
  const tLight = performance.now();

  const std = (o, m = {}) => keep(caveMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, metalness: 0, ...m }), o));
  // A big mesh: one owner (ctx.parts.*: its geometry and material are the real ones, it draws nothing itself) and a child
  // for each square of ground, which share its points and have triangles of their own.
  const big = [];
  const mesh = (pos, idx, colors, extra, mat, { cast = false, receive = true, name = '', chunk = 0, normals = null, rest = Infinity /* from this index on: all in one piece */ } = {}) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    for (const [k, [a, n]] of Object.entries(extra || {})) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); g.computeVertexNormals(); normals?.(g.attributes.normal.array); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; m.name = name; m.matrixAutoUpdate = false;
    if (chunk) {
      const cells = new Map(); for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, k = i >= rest ? -1 : Math.floor(pos[a] / chunk) * 4096 + Math.floor(pos[a + 2] / chunk); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(idx[i], idx[i + 1], idx[i + 2]); }
      if (cells.size > 1) {
        m.isMesh = false; m.chunks = [];
        for (const c of cells.values()) {
          const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(c);
          const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of c) b.expandByPoint(v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
          const o = new THREE.Mesh(q, mat); o.name = name; o.castShadow = cast; o.receiveShadow = receive; o.matrixAutoUpdate = false; Object.defineProperty(o, 'material', { get: () => m.material, set() {} }); keep(q); m.add(o); m.chunks.push(o); big.push(o);
        }
      }
    }
    add(own(m)); return m;
  };
  const made0 = [], ctx = { THREE, floor, id, theme, look, surfaces: S, pack, add: o => { made0.push(o); return add(o); }, own, keep, trash, quality, low, built, r, noise: N, U: caveU, GLSL: CAVE_GLSL, material: std, lit: caveMaterial, mesh, fill: (f, s) => fill(floor, f, s), runs, lamps, kit, scatter, sample: (f, x, z) => sample(floor, f, x, z), gradient: (f, x, z, e) => gradient(floor, f, x, z, e), ceilingAt: (x, z) => ceilingAt(floor, x, z), group: null, parts: {} };
  const tc = new THREE.Color();

  // ---- the ground: darker where it meets the rock and round what stands on it
  {
    if (!S.floor.fragment && !S.floor.material) S.floor = { ...S.floor, ...groundLook(floor.surface?.kind) };   // a pack with no floor of its own still shows its special ground
    const m = fill(floor, k => Math.min(rock[k] + 0.3, pit[k])), P = [], c0 = col(S.floor.color || theme.floor), c1 = col(S.floor.color2 || S.floor.color || theme.floor).multiplyScalar(S.floor.color2 ? 1 : 0.72), C = [];
    if (!S.floor.color) { c0.multiplyScalar(0.62); c1.multiplyScalar(0.62); }      // a floor is quieter than what stands on it
    for (let i = 0; i < m.pos.length; i += 2) { const x = m.pos[i], z = m.pos[i + 1], n = clamp(N(x / 6, 0, z / 6) * 0.7 + N(x / 1.9, 3, z / 1.9) * 0.3 + 0.5, 0, 1); P.push(x, 0, z); tc.copy(c0).lerp(c1, n); C.push(tc.r, tc.g, tc.b); }
    ctx.parts.floor = mesh(P, m.tri, C, null, S.floor.material?.(ctx) || std({ surface: 'srfw_' + (S.floor.surface || 'stone_rubble'), key: 'floor' + id, solid: true, uniforms: S.floor.uniforms, pars: S.floor.pars, rough: S.floor.rough, light: S.floor.light, emissive: S.floor.emissive,
      fragment: `vec3 cf = caveField(vCave.xz); { float sd = caveSolid(vCave.xz); diffuseColor.rgb *= mix(0.3, 1.0, smoothstep(-0.15, 0.55, cf.r)) * mix(0.72, 1.0, smoothstep(0.2, 2.2, cf.r)) * mix(0.55, 1.0, smoothstep(0.0, 0.5, cf.g)) * mix(0.35, 1.0, smoothstep(-0.12, 0.42, sd)) * mix(0.8, 1.0, smoothstep(0.1, 1.1, sd)); }\n${S.floor.fragment || ''}` }, S.floor.params), { name: 'cave-floor', chunk: CHUNK });
  }
  // ---- the walls: rows of points up from the outline, pushed about by the profile, over a rounded lip and onto the top
  const outline = fill(floor, k => rock[k]), runsW = runs(outline), rows = S.wall.rows || (low ? 7 : built ? 11 : 14), LIP = 2, O = outline.pos, rim = new Map(); let deep = 0.3;
  for (let t = 0, n = built ? 1 : 3; t < n; t++) for (const run of runsW) {      // the outline comes off a grid: ease the corners out of it (what stops feet stays as it is)
    const v = run.v, c = v.map(i => [O[i * 2], O[i * 2 + 1]]), m = v.length; for (let i = 0; i < m; i++) { if (!run.closed && (!i || i === m - 1)) continue; const a = c[(i + m - 1) % m], b = c[(i + 1) % m]; O[v[i] * 2] = c[i][0] * 0.5 + (a[0] + b[0]) * 0.25; O[v[i] * 2 + 1] = c[i][1] * 0.5 + (a[1] + b[1]) * 0.25; }
  }
  const up = (x, z) => built ? 0 : Math.max(0, N(x / 2.6, 9, z / 2.6) + 0.15) * 0.6 * (S.cap.rough ?? 1);      // the top edge is broken, never lower than the ceiling's
  {
    const P = [], idx = [], C = [], A = [], UV = [], cLow = col(S.wall.low || theme.wall).multiplyScalar(S.wall.low ? 1 : 0.4), cHi = col(S.wall.color || theme.wall).multiplyScalar(S.wall.color ? 1 : 0.66), R = rows + LIP, seams = [], push = S.wall.profile || rockProfile(N, floor.style);
    for (const run of runsW) {
      const n = run.v.length, base = P.length / 3, G = run.v.map(v => { const g = gradient(floor, rock, O[v * 2], O[v * 2 + 1], 0.6); return g[0] || g[1] ? g : [1, 0]; }); let along = 0;
      if (!built) for (let t = 0; t < 2; t++) { const H = G.map(g => [...g]); for (let i = 0; i < n; i++) { const a = H[run.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = H[run.closed ? (i + 1) % n : Math.min(n - 1, i + 1)], x = H[i][0] * 2 + a[0] + b[0], z = H[i][1] * 2 + a[1] + b[1], l = Math.hypot(x, z); if (l > 0.4) G[i] = [x / l, z / l]; } }
      run.g = G; run.at = [];
      for (let i = 0; i < n + (run.closed ? 1 : 0); i++) {
        const v = run.v[i % n], x = O[v * 2], z = O[v * 2 + 1], [gx, gz] = G[i % n], u = up(x, z); let last = 0;
        if (i) { const w = run.v[(i - 1) % n]; along += Math.hypot(x - O[w * 2], z - O[w * 2 + 1]); } run.at[i] = along;
        for (let q = 0; q < R; q++) {
          const lip = q - rows + 1, y = Math.min(1, q / (rows - 1)); let d = lip > 0 ? last - (built ? 0.3 : 0.2) * lip * (lip > 1 ? 1.25 : 1) : q === 0 ? Math.max(-0.05, push(x, 0, z, along)) : push(x, y, z, along); if (lip === 0) last = d;
          const Y = lip > 0 ? wallH + u + (built ? 0.02 : 0.15 * lip) : y * (wallH + u * y) - (q ? 0 : 0.06);
          P.push(x + gx * d, Y, z + gz * d); A.push(gx, gz); UV.push(along, Y - Math.min(0, lip > 0 ? d - last : 0)); tc.copy(cLow).lerp(cHi, Math.min(1, y * 1.7)); const m = (1 + N(x / 3, y * 2, z / 3) * 0.2) * (lip >= 0 ? 1.12 : built ? 1 : clamp(0.86 + d * 0.75, 0.42, 1.3));      /* hollows are dark, what stands out has caught the light and lost its dirt */ C.push(tc.r * m, tc.g * m, tc.b * m);
          if (q === R - 1) { rim.set(outline.key[v], [x + gx * d, Y, z + gz * d, gx, gz]); deep = Math.max(deep, -d); }
        }
        if (i) { const a = base + (i - 1) * R, b = base + i * R; for (let q = 0; q < R - 1; q++) idx.push(a + q, a + q + 1, b + q, b + q, a + q + 1, b + q + 1); }
      }
      if (run.closed) seams.push([base, base + n * R]);
    }
    const fix = a => { for (const [s, e] of seams) for (let q = 0; q < R; q++) { const i = (s + q) * 3, j = (e + q) * 3; let x = a[i] + a[j], y = a[i + 1] + a[j + 1], z = a[i + 2] + a[j + 2]; const l = Math.hypot(x, y, z) || 1; a[i] = a[j] = x / l; a[i + 1] = a[j + 1] = y / l; a[i + 2] = a[j + 2] = z / l; } };
    ctx.parts.wall = mesh(P, idx, C, { aN: [A, 2], uv: [UV, 2] }, S.wall.material?.(ctx) || std({ surface: (S.wall.uv ? 'srf_' : 'srfw_') + (S.wall.surface || 'stone_rubble'), cut: true, cap: true, key: 'wall' + id, uniforms: S.wall.uniforms, pars: S.wall.pars, vertex: S.wall.vertex, rough: S.wall.rough, light: S.wall.light, emissive: S.wall.emissive,
      fragment: `diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.05, 0.75, vCave.y));\n${S.wall.fragment || ''}` }, { side: THREE.DoubleSide, ...S.wall.params }), { name: 'cave-wall', chunk: CHUNK, normals: fix });
  }
  ctx.wallRuns = { runs: runsW, O };      // (a look that sets things into the walls needs the very line they were built on)
  // ---- on top of the rock: joined to the lip, broken stone near the edge, then down and away into the dark
  {
    const m = fill(floor, k => rock[k] < -7.5 ? -1 : -rock[k]), P = [], C = [], A = [], cap = col(S.cap.color || theme.rock), edgeC = col(S.wall.color || theme.wall).multiplyScalar(S.wall.color ? 0.85 : 0.6), dark = col(S.cap.dark || theme.bg || '#050508'), k0 = deep + 0.25;
    if (!S.cap.color) cap.multiplyScalar(1.6);
    for (let i = 0; i < m.pos.length; i += 2) {
      let x = m.pos[i], z = m.pos[i + 1], y, d = 0; const q = rim.get(m.key[i / 2]); let g;
      if (q) { x = q[0]; y = q[1]; z = q[2]; g = [q[3], q[4]]; }
      else {
        d = Math.max(0, -sample(floor, rock, x, z)); g = gradient(floor, rock, x, z, 0.6); if (d < 1.6) { let s = k0 * (1 - d / 1.6); while (s > 0.05 && -sample(floor, rock, x - g[0] * s, z - g[1] * s) < d + s * 0.6) s *= 0.5;      /* (never past the middle of a thin rib) */
          x -= g[0] * s; z -= g[1] * s; d += s; }      // out from under the lip
        const rough = (S.cap.rough ?? 1) * (built ? 0.25 : 1); y = wallH + up(x, z) + (built ? 0.02 : 0.3) + (0.12 + N(x / 2.2, 5, z / 2.2) * 0.75 + Math.abs(N(x / 0.9, 8, z / 0.9)) * 0.45) * Math.min(1, (d - deep * 0.6) / 1.1) * rough; y = sink(y, d);
      }
      P.push(x, y, z); A.push(g[0], g[1]); tc.copy(cap).lerp(edgeC, clamp(1.15 - d / 1.5, 0, 1) * 0.8).multiplyScalar(1 + N(x / 2, 1, z / 2) * 0.3).lerp(dark, clamp((d - 0.6) / 3.4, 0, 1)); C.push(tc.r, tc.g, tc.b);
    }
    // the heart of the rock and the world beyond the grid: big dark tiles, so that nobody looks down past the rock into a pit's depths
    const rest = m.tri.length, { w, h, ox, oz } = floor, y = 0.02 /* (nothing for the cut to lower: rows of tiles would come apart) */, tile = (x0, z0, x1, z1) => { const b = P.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { P.push(x, y, z); A.push(0, 0); C.push(dark.r, dark.g, dark.b); } m.tri.push(b, b + 3, b + 2, b, b + 2, b + 1); };
    for (let j = 0; j < h - 1; j += 2) { let from = -1; for (let i = 0; i <= w + 1; i += 2) { let solid = i < w - 1; for (let b = 0; solid && b <= 2; b++) for (let a = 0; a <= 2; a++) if (rock[Math.min(h - 1, j + b) * w + Math.min(w - 1, i + a)] > -4.6) { solid = false; break; } if (solid && from < 0) from = i; if (!solid && from >= 0) { tile(ox + from * CELL, oz + j * CELL, ox + Math.min(w - 1, i) * CELL, oz + Math.min(h - 1, j + 2) * CELL); from = -1; } } }
    { const x0 = ox + 0.5, z0 = oz + 0.5, x1 = ox + (w - 1) * CELL - 0.5, z1 = oz + (h - 1) * CELL - 0.5, B = 70; tile(x0 - B, z0 - B, x1 + B, z0); tile(x0 - B, z1, x1 + B, z1 + B); tile(x0 - B, z0, x0, z1); tile(x1, z0, x1 + B, z1); }
    ctx.parts.cap = mesh(P, m.tri, C, { aN: [A, 2] }, S.cap.material?.(ctx) || std({ surface: 'srfw_' + (S.cap.surface || S.wall.surface || 'stone_rubble'), cut: true, cap: true, key: 'cap' + id, uniforms: S.cap.uniforms, pars: S.cap.pars, fragment: `float capD = caveField(vCave.xz).r; diffuseColor.rgb *= smoothstep(-5.0, -0.6, capD) * 0.95 + 0.05;\n${S.cap.fragment || ''}`,
      light: `{ float cd = smoothstep(-4.6, -1.0, caveField(vCave.xz).r); reflectedLight.indirectDiffuse *= cd; reflectedLight.directDiffuse *= cd; reflectedLight.directSpecular *= cd; reflectedLight.indirectSpecular *= cd; }\n${S.cap.light || ''}` }, S.cap.params), { name: 'cave-cap', chunk: CHUNK, rest });
  }
  // ---- overhead: only there for the cameras that stand on the ground
  {
    const m = fill(floor, k => rock[k] + 0.9), P = [], C = [], c = col(S.ceiling.color || theme.wall).multiplyScalar(S.ceiling.color ? 1 : 0.5);
    for (let i = 0; i < m.pos.length; i += 2) { const x = m.pos[i], z = m.pos[i + 1], d = sample(floor, rock, x, z), rag = built ? 0 : N(x / 2.4, 2, z / 2.4) * 0.7 + (0.25 - Math.abs(N(x / 1.3, 4, z / 1.3))) * 0.8, y = d <= 0.05 ? wallH - 0.1 : ceilingAt(floor, x, z) + rag * Math.min(1, d / 1.5); P.push(x, y, z); const k = 1 + N(x / 3, 7, z / 3) * 0.25; C.push(c.r * k, c.g * k, c.b * k); }
    for (let i = 0; i < m.tri.length; i += 3) { const t = m.tri[i + 1]; m.tri[i + 1] = m.tri[i + 2]; m.tri[i + 2] = t; }
    ctx.parts.ceiling = mesh(P, m.tri, C, null, S.ceiling.material?.(ctx) || std({ surface: 'srfw_' + (S.ceiling.surface || S.wall.surface || 'stone_rubble'), key: 'ceil' + id, solid: true, fragment: S.ceiling.fragment, light: S.ceiling.light, rough: S.ceiling.rough, emissive: S.ceiling.emissive, pars: S.ceiling.pars, uniforms: S.ceiling.uniforms }, S.ceiling.params), { receive: false, name: 'cave-ceiling', chunk: CHUNK });
  }
  // ---- pits: their sides go down into a colour of their own; a fluid fills the shallow kinds
  if (floor.pitKind) {
    const D = S.pit.depth ?? 9, fluid = S.pit.level != null, bottom = fluid ? S.pit.level - 0.8 : -D, hole = (x, z) => Math.min(-sample(floor, pit, x, z), sample(floor, rock, x, z) + 0.2), m = fill(floor, k => Math.min(-pit[k], rock[k] + 0.2)), P = [], I = [], C = [], top = col(S.pit.top || theme.wall).multiplyScalar(S.pit.top ? 0.8 : 0.5), dark = col(S.pit.deep || '#000000'), nr = fluid ? 4 : low ? 7 : 11, glow = col(S.pit.glow || theme.mistColor || theme.shade || '#26304a');
    for (const run of runs(m)) { const n = run.v.length, base = P.length / 3; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n], x = m.pos[v * 2], z = m.pos[v * 2 + 1], ex = hole(x - 0.6, z) - hole(x + 0.6, z), ez = hole(x, z - 0.6) - hole(x, z + 0.6), el = Math.hypot(ex, ez) || 1, gx = ex / el, gz = ez / el, wide = clamp((hole(x - gx * 2.4, z - gz * 2.4) - 0.7) / 1.5, 0.12, 1);
      for (let q = 0; q < nr; q++) { const y = q / (nr - 1), o = q ? 0.12 - (y * 1.9 + Math.abs(N(x / 1.7, y * 4, z / 1.7)) * 0.9 + N(x / 0.8, y * 9, z / 0.8) * 0.22 + 0.1) * wide : 0; P.push(x + gx * o, y * bottom - (q ? 0 : -0.005), z + gz * o); tc.copy(top).lerp(dark, Math.pow(y, 0.8)); if (q < 2) tc.multiplyScalar(1.15); C.push(tc.r, tc.g, tc.b); } if (i) { const a = base + (i - 1) * nr, b = base + i * nr; for (let q = 0; q < nr - 1; q++) I.push(a + q, a + q + 1, b + q, b + q, a + q + 1, b + q + 1); } } }
    ctx.pit = { bottom, fluid, glow, depth: D };
    ctx.parts.pit = mesh(P, I, C, null, S.pit.material?.(ctx) || std({ surface: 'srfw_' + (S.pit.surface || S.wall.surface || 'stone_rubble'), key: 'pit' + id, solid: true, uniforms: { ...S.pit.uniforms, uPitGlow: { value: glow } }, pars: `uniform vec3 uPitGlow;\n${S.pit.pars || ''}`, fragment: S.pit.fragment, light: `float pitK = clamp(vCave.y / ${bottom.toFixed(2)}, 0.0, 1.0); { float k = smoothstep(0.95, 0.0, pitK); reflectedLight.indirectDiffuse *= k; reflectedLight.directDiffuse *= k * k; reflectedLight.indirectSpecular *= k; ${fluid ? '' : `totalEmissiveRadiance += uPitGlow * ${(S.pit.glowI ?? 0.5).toFixed(2)} * pow(pitK, 1.6) * (0.6 + 0.4 * caveNoise(vCave.xz * 0.5 + uTimeC * 0.12)) * 0.8;`} }\n${S.pit.light || ''}` }, { side: THREE.DoubleSide, ...S.pit.params }), { name: 'cave-pit', chunk: CHUNK });
    const b = fill(floor, k => Math.min(-pit[k] + 0.9, rock[k] + 0.9)), P5 = []; for (let i = 0; i < b.pos.length; i += 2) P5.push(b.pos[i], fluid ? S.pit.level : bottom, b.pos[i + 1]);
    ctx.parts.fluid = mesh(P5, b.tri, null, null, S.pit.fluid?.(ctx) || Bits.fluid(ctx), { receive: fluid, name: 'cave-fluid' });
    if (!fluid && S.pit.mist !== false) Bits.deep(ctx);
  }
  ctx.points = (items, kind) => Bits.points(ctx, items, kind); ctx.gates = gates;
  // ---- bridges
  for (const b of floor.bridges) { const made = pack.bridge?.(ctx, b) || Bits.bridge(ctx, b); if (made) add(made); }
  // ---- props and lamps: pack.models[name] = (ctx) => [{ geometry, material, cast }] or a kit name (the atlas)
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  /** Instances of parts at items [{ x, y, z, rot, s, sy, color, nx, nz }], in chunks so what is out of sight is not drawn. */
  ctx.instances = (name, parts, items, { cast = true, chunk = 34 } = {}) => {
    const cells = new Map(); for (const it of items) { const k = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
    const out = []; for (const arr of cells.values()) for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geometry, p.material, arr.length); arr.forEach((it, i) => { const s = it.s ?? 1; im.setMatrixAt(i, M4.compose(V.set(it.x, it.y || 0, it.z), it.q || Q.setFromAxisAngle(Y, it.rot || 0), Sc.set(s, s * (it.sy ?? 1), s))); if (it.color && p.tint !== false) im.setColorAt(i, tc.set(it.color)); });
      im.castShadow = cast && p.cast !== false; im.receiveShadow = p.receive !== false; im.name = 'cave:' + name; im.matrixAutoUpdate = false; im.computeBoundingSphere(); if (p.order) im.renderOrder = p.order; ctx.add(im); out.push(im); big.push(im);
    } return out;
  };
  const bins = new Map(); for (const p of floor.props) { if (!bins.has(p.name)) bins.set(p.name, []); bins.get(p.name).push(p); }
  for (const [name, items] of bins) { const made = pack.models?.[name]; if (typeof made === 'function') ctx.instances(name, made(ctx), items); else if (typeof made === 'string' && kit) kit(made, items); else Bits.boulders(ctx, name, items); }
  const lb = new Map(); for (const l of floor.lights) if (l.name) { if (!lb.has(l.name)) lb.set(l.name, []); lb.get(l.name).push({ ...l, y: 0 }); }
  for (const [name, items] of lb) { const made = pack.models?.[name]; if (typeof made === 'function') ctx.instances(name, made(ctx), items); else Bits.lampPosts(ctx, name, items); }
  const bits = Bits.dress(ctx, { runs: runsW, O, gates }), own2 = pack.build?.(ctx) || null;

  // Shadows only from what stands near: everything that throws one is drawn a second time, and one far off falls outside
  // the light's picture or is lost in the dark. A look that sets castShadow by itself every frame keeps the last word.
  const throwers = [], NEAR = { above: 17, ground: 11 };
  for (const root of made0) root?.traverse?.(o => {
    if (!o.isMesh || !o.castShadow || !o.frustumCulled || !o.geometry?.attributes.position) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    let at; if (o.isInstancedMesh) { at = new Float32Array(o.count * 3); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M4); V.copy(g.boundingSphere.center).applyMatrix4(M4); at.set([V.x, V.z, g.boundingSphere.radius * M4.getMaxScaleOnAxis()], i * 3); } if (!o.count) return; }
    else { if (!g.boundingBox) g.computeBoundingBox(); o.updateWorldMatrix(true, false); const b = g.boundingBox.clone().applyMatrix4(o.matrixWorld); at = [b.min.x, b.max.x, b.min.z, b.max.z]; }
    throwers.push({ o, at, on: true });
  });
  let sx = 1e9, sz = 1e9, sa = null;
  const shades = (x, z, above) => {
    if (sa === above && Math.hypot(x - sx, z - sz) < 0.5) return; sx = x; sz = z; sa = above; const R = above ? NEAR.above : NEAR.ground;
    for (const t of throwers) {
      const a = t.at; let on = false; if (t.o.isInstancedMesh) { for (let i = 0; i < a.length && !on; i += 3) { const q = R + a[i + 2], dx = a[i] - x, dz = a[i + 1] - z; on = dx * dx + dz * dz < q * q; } } else on = Math.hypot(Math.max(a[0] - x, x - a[1], 0), Math.max(a[2] - z, z - a[3], 0)) < R;
      if (on !== t.on) { t.on = on; t.o.castShadow = on; }
    }
  };

  const trail = caveU.uTrail.value; let step = 0, lastX = 1e9, lastZ = 1e9; for (const t of trail) t.set(0, 0, 0);
  // What can be seen from a spot: the plan is flat and the walls go up to the roof, so rays over the rock field tell it exactly.
  const LOOK = 4, lw = Math.ceil(floor.w * CELL / LOOK) + 2, lh = Math.ceil(floor.h * CELL / LOOK) + 2, lit = new Uint32Array(lw * lh), far = (theme.fogFar ?? 46) + 3; let turn = 0, was = null, wx = 1e9, wz = 1e9, wh = 1e9;
  const look3 = from => {
    if (!from) { if (was !== 'above') for (const o of big) { if (o.userData.gone) { o.userData.gone = false; o.visible = true; } } if (was !== 'above') for (const c of ctx.parts.cap.chunks || [ctx.parts.cap]) c.visible = true; was = 'above'; return; }
    const h = from[1][0] + from[1][1] * 3; if (was === 'ground' && Math.hypot(from[0][0] - wx, from[0][1] - wz) < 0.12 && Math.abs(h - wh) < 0.2) return; was = 'ground'; [wx, wz] = from[0]; wh = h; turn++;
    for (const [x0, z0] of from) for (let a = 0; a < 400; a++) { const dx = Math.cos(a / 400 * Math.PI * 2), dz = Math.sin(a / 400 * Math.PI * 2); for (let t = 0; t < far;) { const x = x0 + dx * t, z = z0 + dz * t, i = Math.floor((x - floor.ox) / LOOK) + 1, j = Math.floor((z - floor.oz) / LOOK) + 1; if (i < 0 || j < 0 || i >= lw || j >= lh) break; lit[j * lw + i] = turn; const d = sample(floor, rock, x, z); if (d < -0.8 && t > 1) break; t += clamp(d * 0.9, 0.4, 2.5); } }
    for (const o of big) { const s = o.boundingSphere || o.geometry.boundingSphere, b = !o.isInstancedMesh && o.geometry.boundingBox, x0 = b ? b.min.x : s.center.x - s.radius, x1 = b ? b.max.x : s.center.x + s.radius, z0 = b ? b.min.z : s.center.z - s.radius, z1 = b ? b.max.z : s.center.z + s.radius; let gone = true;
      for (let j = Math.max(0, Math.floor((z0 - 1.5 - floor.oz) / LOOK) + 1), je = Math.min(lh - 1, Math.floor((z1 + 1.5 - floor.oz) / LOOK) + 1); gone && j <= je; j++) for (let i = Math.max(0, Math.floor((x0 - 1.5 - floor.ox) / LOOK) + 1), ie = Math.min(lw - 1, Math.floor((x1 + 1.5 - floor.ox) / LOOK) + 1); i <= ie; i++) if (lit[j * lw + i] === turn) { gone = false; break; }
      if (gone !== !!o.userData.gone) { o.userData.gone = gone; o.visible = !gone; } }
    if (!S.cap.below) for (const c of ctx.parts.cap.chunks || [ctx.parts.cap]) c.visible = false;      // the top of the rock lies above the roof
  };
  let solid = null;
  const view = {
    ctx, lamps, look, rig, ms: { light: Math.round(tLight - t0), all: Math.round(performance.now() - t0) },
    /** The way out lights up (main.js, when the last boss is down). */
    set cleared(v) { bits.cleared = v; }, get cleared() { return bits.cleared; }, gates: bits,
    /** Can this spot be seen from where the camera stands? (From above: always.) */
    sees(x, z) { if (was !== 'ground') return true; const i = Math.floor((x - floor.ox) / LOOK) + 1, j = Math.floor((z - floor.oz) / LOOK) + 1; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (lit[(j + b) * lw + i + a] === turn) return true; return false; },
    /** { pts: [{ x, y, z }] }: what a look wants in the classic camera's picture for a moment, or null (main.js: camFollow). */
    get shot() { return own2?.shot || null; },
    /** (x, y, z) => metres of room there between the rock and the roof as they are drawn, for the camera (main.js: RIG.clear), or null. */
    get free() { return own2?.free || null; },
    /** (x, y, z) => is the wall there, as it is drawn (cam-solid.js)? Made when the camera first comes down to the ground. */
    get solid() { if (!solid) { const t = performance.now(); solid = solidOf([ctx.parts.wall, ...made0], { w: floor.w, h: floor.h, cell: CELL, ox: floor.ox, oz: floor.oz }); this.ms.solid = Math.round(performance.now() - t); } return solid; },
    foe: null,      // the boss near the hero, if any (main.js): a look may light it
    /** camera: any three camera. An orthographic one (from above) gets the cut walls and no ceiling. */
    update(dt, { hero: hr, camera, time = 0 }) {
      const above = !!camera.isOrthographicCamera, e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, cx = e[8] / l, cz = e[10] / l;
      caveU.uCut.value = above ? 1 : 0; caveU.uCam.value.set(cx, cz); if (above) caveU.uPitch.value = clamp(e[9] / l, 0.3, 3); caveU.uTimeC.value = time;
      ctx.parts.ceiling.visible = !above;
      const x = hr ? hr.x : 0, z = hr ? hr.z : 0;
      if (hr) {
        caveU.uHero.value.set(x, z, 0, 1);
        for (const t of trail) t.z = Math.max(0, t.z - dt * 0.42);                                        // a clear bridge clouds over again behind you
        if (Math.hypot(x - lastX, z - lastZ) > 0.55) { step = (step + 1) % TRAIL; lastX = x; lastZ = z; } trail[step].set(x, z, Math.min(1, trail[step].z + dt * 3 + (dt === 0 ? 1 : 0)));
      }
      rig.update(dt, x, z, time, above, cx, cz); shades(x, z, above);
      // from the ground, nothing is drawn that the haze has swallowed or that lies round a corner
      look3(above ? null : [[e[12], e[14]], [x, z]]);
      bits.update(dt, { hero: hr, camera, time, above, cx, cz }); own2?.update?.(dt, { hero: hr, camera, time, above, things: view.things, foe: view.foe });
    },
    dispose() { own2?.dispose?.(); },
  };
  return view;
}
