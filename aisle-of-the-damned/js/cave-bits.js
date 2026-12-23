// Aisle of the Damned: what stands in every dungeon (js/cave-view.js) unless its look brings its own: rubble at the foot
// of the walls, pilasters in built halls, bridges, water, mist in the deep, light shafts, lamps, boulders, and the ways
// through: the portal home, the stairs out, the doors of the lairs and the boss.
//
// A look (docs/DUNGEONS-2.md) can turn off or replace each: pack.portal(ctx), pack.exit(ctx), pack.door(ctx, door) -> Object3D
// (or false: none), surfaces.wall.skirt (0: none, 1: as here), surfaces.wall.pilasters: false, look.light.shafts: false,
// surfaces.pit.mist: false, pack.bridge. look.portal / look.exit / look.door / look.light.shaft are colours.
import * as THREE from 'three';
import { sample, pitAt, rockAt, doorOf } from './cave.js';
import { caveU, CAVE_GLSL, caveMaterial, TRAIL } from './cave-light.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;

// ------------------------------------------------------------------ blocks of stone: chamfered, a little chipped
export class Blocks {
  constructor(r) { this.r = r; this.p = []; this.n = []; this.c = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.t = new THREE.Vector3(); }
  tri(a, b, c, o, k) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (nx * (a[0] - o[0]) + ny * (a[1] - o[1]) + nz * (a[2] - o[2]) < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; } for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(k.r, k.g, k.b); } }
  /** A block w x h x d with its middle at (x, y, z), turned by (rx, ry, rz). top: how much smaller it is up there. */
  box(w, h, d, x, y, z, { rx = 0, ry = 0, rz = 0, c = 0.05, chip = 0.4, color, top = 0 } = {}) {
    const { r } = this, k = color || Blocks.white, f = 1 + (r() - 0.5) * 0.22, kk = { r: k.r * f, g: k.g * f, b: k.b * f }, H = [w / 2, h / 2, d / 2], V = {};
    this.m.compose(this.t.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), this.one);
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const s = [a, b, e], j = 1 + (r() - 0.3) * chip * 2, g = b > 0 ? 1 - top : 1, o = s.map((q, m) => q * (H[m] - (m === i ? 0 : c * j)) * (m === 1 ? 1 : g)); this.v.set(o[0], o[1], o[2]).applyMatrix4(this.m); V[a + ',' + b + ',' + e + ',' + i] = [this.v.x, this.v.y, this.v.z]; }
    const at = (s, i) => V[s[0] + ',' + s[1] + ',' + s[2] + ',' + i], o = [x, y, z], quad = (A, B, C, D) => { this.tri(A, B, C, o, kk); this.tri(A, C, D, o, kk); };
    for (let i = 0; i < 3; i++) { const u = (i + 1) % 3, v = (i + 2) % 3; for (const s of [-1, 1]) { const g = (p, q) => { const a = [0, 0, 0]; a[i] = s; a[u] = p; a[v] = q; return at(a, i); }; quad(g(-1, -1), g(1, -1), g(1, 1), g(-1, 1)); for (const t of [-1, 1]) { const e = (p, f2) => { const a = [0, 0, 0]; a[i] = s; a[u] = t; a[v] = p; return at(a, f2); }; quad(e(-1, i), e(1, i), e(1, u), e(-1, u)); } } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) this.tri(at([a, b, e], 0), at([a, b, e], 1), at([a, b, e], 2), o, kk);
    return this;
  }
  get size() { return this.p.length; }
  geometry(extra) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (extra) g.setAttribute('aN', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3 * 2), 2)); g.computeBoundingSphere(); return g; }
}
Blocks.white = new THREE.Color(1, 1, 1);
const lumOf = c => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
/** The stone of portal, exit and doors: the walls' colour, but never so pale that a light beside it burns it white. */
const gateStone = (ctx, k) => { const c = stoneColor(ctx, k), l = lumOf(c); return l > 0.17 ? c.multiplyScalar(0.17 / l) : c; };
/** How bright a glow may be so that it looks the same in every dungeon: a dark one is shown with a longer exposure. */
export const glowGain = theme => Math.min(1, Math.pow(1.05 / (theme.exposure || 1.05), 1.5));
const stoneColor = (ctx, k = 0.55) => new THREE.Color(ctx.surfaces.wall.color || ctx.theme.wall).multiplyScalar(ctx.surfaces.wall.color ? 1.1 : k);

// ------------------------------------------------------------------ flames, motes, glows: one kind of point, sized in metres
const uPx = { value: 700 };
const POINTS = { vertex: /* glsl */`
    attribute vec4 aS; attribute vec3 color; uniform float uTimeC, uPx, uGain; varying vec3 vC; varying float vK, vS; varying vec2 vR;
    void main() { vC = color; vS = aS.y * 0.11; vec3 p = position; float k = 1.0; vK = aS.z;
      #ifdef MOTES
        p += vec3(sin(uTimeC * 0.31 + aS.y * 5.0) * 0.5, mod(uTimeC * (0.05 + aS.w * 0.12) + aS.y * 3.0, 1.0) * 6.0, cos(uTimeC * 0.27 + aS.y * 9.0) * 0.5); float u = p.y / 6.5; k = smoothstep(0.0, 0.15, u) * smoothstep(1.0, 0.6, u) * (0.5 + 0.5 * sin(uTimeC * 0.9 + aS.y * 30.0));
      #endif
      vK *= k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(aS.x * projectionMatrix[1][1] * uPx * 0.5 / gl_Position.w, 1.0, 420.0); }`,
  fragment: /* glsl */`
    uniform float uTimeC, uGain; varying vec3 vC; varying float vK, vS;
    float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a; vec3 c = vC;
      #ifdef FLAME
        float y = (1.0 - gl_PointCoord.y), t = uTimeC * 2.4 + vS * 17.0, w = (nz(vec2(p.x * 2.2, y * 3.0 - t)) - 0.5) * y * 1.1, x = p.x + w; float body = 1.0 - smoothstep(0.0, 0.48 * pow(1.0 - y, 0.65) * smoothstep(0.02, 0.2, y) + 0.02, abs(x)); float core = 1.0 - smoothstep(0.0, 0.3 * pow(1.0 - y, 1.1) * smoothstep(0.03, 0.18, y) + 0.01, abs(x));
        a = body * smoothstep(1.0, 0.5, y + nz(vec2(x * 4.0, y * 5.0 - t * 1.5)) * 0.35); c = mix(vC * vC, vC * 0.6 + vec3(0.4), core * core) * (2.0 + core * 2.6); a += 0.13 * pow(max(0.0, 1.0 - length(p)), 2.0);
      #else
        a = pow(max(0.0, 1.0 - length(p)), 1.8); c *= 5.0;
      #endif
      a *= vK * uGain; if (a < 0.003) discard; gl_FragColor = vec4(c * a, a); }` };
const pointMats = {};
function pointMat(kind) {      // shared by every dungeon, so they are compiled once
  return pointMats[kind] ||= new THREE.ShaderMaterial({ uniforms: { uTimeC: caveU.uTimeC, uPx, uGain: { value: 1 } }, defines: kind === 'glow' ? {} : { [kind]: 1 }, vertexShader: POINTS.vertex, fragmentShader: POINTS.fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}
/** Flames ('FLAME'), drifting motes ('MOTES') or soft glows ('glow') at [{ x, y, z, s (metres), color, k (strength), seed }]. */
export function points(ctx, items, kind = 'FLAME') {
  if (!items.length) return null; const g = new THREE.BufferGeometry(), P = [], S = [], C = [], c = new THREE.Color();
  for (const i of items) { P.push(i.x, i.y, i.z); S.push(i.s ?? 0.9, (i.seed ?? ctx.r() * 9) % 9, i.k ?? 1, ctx.r()); c.set(i.color); C.push(c.r, c.g, c.b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 7;
  const m = new THREE.Points(g, pointMat(kind)); m.name = 'cave:' + kind; m.renderOrder = 6; m.matrixAutoUpdate = false; ctx.keep(g); ctx.add(m); return m;
}

// ------------------------------------------------------------------ the ways through, decided before the light is baked
export function plan(floor, { theme, look, pack, arena = false }) {      // arena: the duel's ring, where nothing leads home
  const out = { doors: [], lights: [], shafts: [], seen: { portal: 1, exit: 1 } }, warm = look.door || theme.torch || '#ffb060', cold = look.portal || '#58dcff';
  if (!floor.links) return out;
  if (pack.door !== false) for (const l of floor.links) { const n = floor.rooms[l.b]; if (l.loop || !n || (n.type !== 'boss' && n.type !== 'lair')) continue; const d = doorOf(floor, l, n); if (!d) continue; d.color = d.boss ? look.door || '#ff5a2a' : warm; out.doors.push(d);
    const c = Math.cos(d.rot), s = Math.sin(d.rot), y = d.boss ? 2.6 : 2.3; for (const k of [-1, 1]) for (const f of d.boss ? [-1, 1] : [-1]) out.lights.push({ x: d.x + c * (d.w / 2 - 0.25) * k + s * f * 0.7, z: d.z - s * (d.w / 2 - 0.25) * k + c * f * 0.7, y, color: d.color, power: d.boss ? 0.85 : 0.6, reach: d.boss ? 9 : 7, door: true, seed: k * 7 + f }); }
  if (floor.portal && pack.portal !== false && !arena) out.lights.push({ x: floor.portal[0], z: floor.portal[1], y: 1.7, color: cold, power: 1.15 * glowGain(theme), reach: 8.5, steady: true, gate: 'portal' });
  if (floor.exit && pack.exit !== false) out.lights.push({ x: floor.exit[0], z: floor.exit[1], y: 1.8, color: look.exit || '#ffd890', power: 0.5, reach: 7, steady: true, gate: 'exit', real: false });
  // the middle of a great room lies far from every lamp: a breath of its own light, or one looks through its door into a black hole
  if (look.light?.fill !== 0) for (const n of floor.rooms) if (n.r > 9) out.lights.push({ x: n.cx, z: n.cz, y: 7, color: look.light?.fillColor || theme.key?.[0] || '#c8d4ff', power: (look.light?.fill ?? 1) * (n.type === 'boss' ? 0.6 : 0.4), reach: n.r * 0.85, steady: true, real: false });
  // shafts of light in the tall rooms, where the roof is broken: they stand on open ground or fall into the deep
  if (look.light?.shafts !== false) for (const n of floor.rooms) {
    if (n.type !== 'boss' && n.type !== 'gulf' && n.type !== 'lair') continue; const k = n.type === 'boss' ? 3 : n.type === 'gulf' ? 2 : 1;
    for (let i = 0; i < k; i++) { const a = n.dir + 0.9 + i * TAU / k + (n.i % 3) * 0.5, d = n.r * (n.type === 'gulf' ? 0.25 : 0.5), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) < 1.8) continue; const deep = pitAt(floor, x, z) < 0, s = { x, z, h: floor.wallH + n.tall * 0.8, w: 1.2 + (n.r / 18) * 0.9, deep, color: look.light?.shaft || theme.key?.[0] || '#c8d4ff' }; out.shafts.push(s); if (!deep) out.lights.push({ x, z, y: 6, color: s.color, power: 0.8, reach: s.w * 3.4, steady: true, real: false }); }
  }
  return out;
}

// ------------------------------------------------------------------ the pits
const flat = (ctx, y, over) => { const { floor } = ctx, b = ctx.fill(k => Math.min(-floor.pit[k] + over, floor.rock[k] + 0.9)), P = []; for (let i = 0; i < b.pos.length; i += 2) P.push(b.pos[i], y, b.pos[i + 1]); return { P, tri: b.tri }; };
/** Water, brine, melt: whatever stands in a shallow pit. It moves, it is darker in the middle and has a bright edge. A deep pit's bottom is only a glow. */
export function fluid(ctx) {
  const S = ctx.surfaces.pit, p = ctx.pit;
  if (!p.fluid) return ctx.keep(new THREE.ShaderMaterial({ uniforms: { uC: { value: p.glow.clone().multiplyScalar(0.5 * (S.glowI ?? 0.5) + 0.12) }, ...caveU }, vertexShader: 'varying vec2 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `#define CAVE_STEPS 0\n#define CAVE_CUT 1\n${CAVE_GLSL}\nuniform vec3 uC; varying vec2 vP; void main() { float n = caveNoise(vP * 0.3 + uTimeC * 0.08) * 0.7 + caveNoise(vP * 0.8 - uTimeC * 0.11) * 0.3; gl_FragColor = vec4(uC * (0.35 + 1.1 * n * n), 1.0); }` }));
  const g = new THREE.Color(S.glow || S.deep || '#1c3a44'), pars = `float cw(vec2 p) { return caveNoise(p * 1.1 + vec2(uTimeC * 0.22, uTimeC * 0.13)) * 0.6 + caveNoise(p * 2.7 - vec2(uTimeC * 0.31, uTimeC * -0.2)) * 0.4; }`;
  return ctx.keep(caveMaterial(new THREE.MeshStandardMaterial({ color: g, emissive: g, emissiveIntensity: (S.glowI ?? 0.5) * 0.5, roughness: 0.16, transparent: true, opacity: 0.93 }), { key: 'fluid', pars, rough: 'roughnessFactor = 0.12;',
    fragment: 'float wd = -caveField(vCave.xz).g, w0 = cw(vCave.xz); diffuseColor.rgb *= mix(1.5, 0.5, smoothstep(0.0, 1.8, wd)); float lap = smoothstep(0.24, 0.0, abs(wd - 0.16 - w0 * 0.22)) * smoothstep(0.35, 0.6, w0); diffuseColor.rgb += lap * 0.35;',
    emissive: `{ vec2 q = vCave.xz; float a = cw(q + vec2(0.12, 0.0)) - w0, b = cw(q + vec2(0.0, 0.12)) - w0; normal = normalize(normal + (viewMatrix * vec4(-a, 0.0, -b, 0.0)).xyz * 2.6); totalEmissiveRadiance *= 0.45 + 0.9 * w0; }` }));
}
/** Sheets of mist down in a deep pit: they drift against each other, and the deeper one looks the more of its glow there is. */
export function deep(ctx) {
  const p = ctx.pit, n = ctx.low ? 2 : 4, mat = ctx.keep(new THREE.ShaderMaterial({ uniforms: { uC: { value: p.glow }, ...caveU }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `#define CAVE_STEPS 0\n#define CAVE_CUT 1\n${CAVE_GLSL}\nuniform vec3 uC; varying vec3 vP; void main() { float s = vP.y * 1.7, k = clamp(-vP.y / ${p.depth.toFixed(1)}, 0.0, 1.0); vec2 q = vP.xz; float a = caveNoise(q * 0.22 + vec2(uTimeC * 0.05 + s, s)) * 0.6 + caveNoise(q * 0.6 - vec2(uTimeC * 0.07, s)) * 0.4; float e = smoothstep(-0.4, 1.4, -caveField(q).g); gl_FragColor = vec4(uC * (0.35 + 0.65 * k), smoothstep(0.38, 0.85, a) * e * (0.16 + 0.34 * k)); }` }));
  const P = [], I = []; for (let i = n - 1; i >= 0; i--) { const f = flat(ctx, -p.depth * (0.2 + 0.68 * i / (n - 1)), 0.6), b = P.length / 3; for (const v of f.P) P.push(v); for (const t of f.tri) I.push(b + t); }
  const m = ctx.mesh(P, I, null, null, mat, { receive: false, name: 'cave-mist' }); m.renderOrder = 2; ctx.parts.mist = m;
}

// ------------------------------------------------------------------ bridges
export function bridge(ctx, b) {
  const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), o = new THREE.Group(), { r, floor } = ctx; o.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); o.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); o.name = 'cave-bridge';
  if (b.kind === 'clear') { const g = ctx.keep(clearIce(b.w, L, r)), m = new THREE.Mesh(g, clearMat(ctx)); m.renderOrder = 3; m.name = 'cave-bridge'; o.add(m); return o; }
  const plank = ctx.pack.bridgeKind ? ctx.pack.bridgeKind === 'plank' : floor.style === 'mixed', B = new Blocks(r), over = z => { const x = o.position.x + Math.sin(o.rotation.y) * z, y = o.position.z + Math.cos(o.rotation.y) * z; return pitAt(floor, x, y); };
  let z0 = -L / 2, z1 = L / 2; while (over(z0) > 0.7 && z0 < 0) z0 += 0.1; while (over(z1) > 0.7 && z1 > 0) z1 -= 0.1; const S = z1 - z0, end = z => clamp(Math.min(z - z0, z1 - z) / 0.7, 0, 1);      // only as long as the gap, and a step at each end
  const wood = new THREE.Color('#8a6844'), stone = stoneColor(ctx);
  if (plank) {
    for (let z = z0 + 0.1; z < z1; ) { const w = 0.2 + r() * 0.12; B.box(b.w + (r() - 0.4) * 0.28, 0.085, w, (r() - 0.5) * 0.08, -0.03 + r() * 0.012 - (1 - end(z)) * 0.02, z + w / 2, { ry: (r() - 0.5) * 0.05, rz: (r() - 0.5) * 0.012, c: 0.014, color: wood }); z += w + 0.018; }
    for (const s of [-1, 1]) { B.box(0.22, 0.26, S + 0.9, s * (b.w / 2 - 0.35), -0.21, (z0 + z1) / 2, { c: 0.05, color: wood }); for (let z = z0 + 1.2; z < z1 - 0.6; z += 2.4) B.box(0.14, 1.9, 0.14, s * (b.w / 2 - 0.3), -1.1, z, { rx: 0.5, c: 0.03, color: wood }).box(0.14, 1.9, 0.14, s * (b.w / 2 - 0.3), -1.1, z, { rx: -0.5, c: 0.03, color: wood }); for (const z of [z0 + 0.1, z1 - 0.1, (z0 + z1) / 2]) B.box(0.15, 0.95, 0.15, s * (b.w / 2 + 0.1), 0.2, z, { rz: s * -0.05, c: 0.025, color: wood }); }
  } else {
    for (let z = z0; z < z1 - 0.05; ) { const w = Math.min(z1 - z, 0.5 + r() * 0.35), split = (r() - 0.5) * 0.9, y = -0.115 - (1 - end(z + w / 2)) * 0.03; for (const [a, c] of [[-b.w / 2, split], [split, b.w / 2]]) B.box(c - a - 0.02, 0.24, w - 0.025, (a + c) / 2, y + r() * 0.014, z + w / 2, { c: 0.03, rz: (r() - 0.5) * 0.012, color: stone }); z += w; }
    for (const s of [-1, 1]) for (let z = z0 - 0.1; z < z1; ) { const w = 0.55 + r() * 0.5; if (r() > 0.09) B.box(0.26, 0.3 + r() * 0.07, w - 0.04, s * (b.w / 2 + 0.06), 0.06, z + w / 2, { ry: (r() - 0.5) * 0.07, c: 0.05, color: stone }); z += w; }
    const n = Math.max(5, Math.round(S / 0.8)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, k = (2 * u - 1) ** 2, h = 0.4 + 1.9 * k * k + 0.5 * k; B.box(b.w * 0.86, h, S / n + 0.03, 0, -0.22 - h / 2, z0 + S * u, { c: 0.06, chip: 0.7, color: stone, top: -0.05 }); }      // the arch that carries it: thin in the middle, thick at its feet
  }
  const m = new THREE.Mesh(ctx.keep(B.geometry()), ctx.material({ surface: 'srfw_' + (plank ? 'planks' : ctx.surfaces.wall.surface || 'stone_block'), key: 'bridge' + (plank ? 'p' : ctx.id), fragment: 'diffuseColor.rgb *= smoothstep(-3.4, 0.0, vCave.y) * 0.8 + 0.2;' })); m.castShadow = m.receiveShadow = true; m.name = 'cave-bridge'; o.add(m); return o;
}
// Ice so clear that only its edges and a glint give it away, until somebody stands on it.
function clearIce(w, L, r) {
  const P = [], U = [], I = [], nx = 8, nz = Math.max(12, Math.round(L / 0.35)), N = []; const edge = Array.from({ length: nz + 1 }, () => [w / 2 + (r() - 0.5) * 0.12, w / 2 + (r() - 0.5) * 0.12]);
  for (const [y, s] of [[0.015, 1], [-0.24, 0.93]]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, x = u * (u < 0 ? edge[j][0] : edge[j][1]) * s; P.push(x, y - (y < 0 ? 0.12 * Math.cos(u * 1.4) * (0.5 + r() * 0.6) : 0), (j / nz - 0.5) * L); U.push(u, y < 0 ? 1 : 0); N.push(0, y < 0 ? -1 : 1, 0); }
  const row = (nz + 1) * (nx + 1), at = (k, j, i) => k * row + j * (nx + 1) + i; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) I.push(at(0, j, i), at(0, j + 1, i), at(0, j + 1, i + 1), at(0, j, i), at(0, j + 1, i + 1), at(0, j, i + 1));
  for (let j = 0; j < nz; j++) for (const [i, f] of [[0, 1], [nx, 0]]) { const a = at(0, j, i), b = at(0, j + 1, i), c = at(1, j + 1, i), d = at(1, j, i); I.push(...(f ? [a, d, c, a, c, b] : [a, c, d, a, b, c])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
function clearMat(ctx) {
  return ctx.parts.clear ||= ctx.keep(caveMaterial(new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, depthWrite: false, roughness: 0.07, side: THREE.DoubleSide }), { key: 'clear2', vertex: 'vIce = uv;', pars: `varying vec2 vIce; uniform vec3 uTrail[${TRAIL}];
    float cracks(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), q = o + vec2(caveHash(i + o), caveHash(i + o + 7.7)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }`,
    fragment: `float frost = 0.0, ring = 0.0; for (int i = 0; i < ${TRAIL}; i++) { float d = distance(vCave.xz, uTrail[i].xy), s = uTrail[i].z; float R = 2.6 - 1.7 * s; frost = max(frost, s * smoothstep(1.5, 0.15, d + (caveNoise(vCave.xz * 3.1) - 0.5) * 0.8)); ring = max(ring, s * (1.0 - s) * 3.0 * smoothstep(0.16, 0.0, abs(d - R))); }
      float side = smoothstep(0.965, 1.0, abs(vIce.x)) * (1.0 - vIce.y * 0.5), web = smoothstep(0.09, 0.0, cracks(vCave.xz * 1.5)) + 0.5 * smoothstep(0.07, 0.0, cracks(vCave.xz * 4.0));
      float glint = pow(caveNoise(vCave.xz * vec2(1.3, 1.1) + vec2(uTimeC * 0.35, uTimeC * -0.2)), 5.0);
      vec3 toEye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition); float graze = pow(1.0 - abs(dot(normalize(vNormal), toEye)), 3.0);
      diffuseColor.a = clamp(0.02 + side * (0.1 + 0.75 * glint + 0.12 * (0.5 + 0.5 * sin(uTimeC * 1.3 + vCave.x + vCave.z))) + glint * 0.1 + graze * 0.22 + frost * (0.3 + 0.55 * web) + ring * 0.55, 0.0, 0.92);`,
    emissive: 'totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * (side * glint * 0.9 + frost * (0.05 + 0.32 * web) + ring * 0.5);' }));
}

// ------------------------------------------------------------------ boulders and lamps nobody drew
function rockGeo(ctx, seed, detail = 2) {      // a ball cut by planes: flat faces, sharp edges, a chip here and there
  const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, N = ctx.noise, cuts = Array.from({ length: 11 }, (_, i) => { const y = 1 - (i + 0.5) / 11 * 2, t = i * 2.4 + seed; const q = Math.sqrt(1 - y * y); return [Math.cos(t) * q, y, Math.sin(t) * q, 0.62 + ((Math.sin(seed * 9 + i * 5.3) + 1) / 2) * 0.26]; });
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); let k = 1; for (const [u, v, w, d] of cuts) { const s = x * u + y * v + z * w; if (s * k > d) k = d / s; } k *= 1 + N(x * 2.1 + seed, y * 2.1, z * 2.1) * 0.1; a.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals(); return g;
}
const rockMat = ctx => ctx.parts.rockMat ||= ctx.keep(caveMaterial(new THREE.MeshStandardMaterial({ color: stoneColor(ctx, 0.5), roughness: 1 }), { surface: 'srfw_' + (ctx.surfaces.wall.surface || 'stone_rubble'), key: 'rock', fragment: 'diffuseColor.rgb *= mix(0.4, 1.0, smoothstep(-0.05, 0.4, vCave.y));' }));
export function boulders(ctx, name, items) {
  const kinds = ctx.parts.boulders ||= [1.3, 4.1, 7.7].map(s => ctx.keep(rockGeo(ctx, s, ctx.low ? 1 : 2).scale(0.72, 0.62, 0.66).translate(0, 0.32, 0)));
  kinds.forEach((g, i) => { const mine = items.filter(p => (p.v || 0) % 3 === i); if (mine.length) ctx.instances(name, [{ geometry: g, material: rockMat(ctx) }], mine.map(p => ({ ...p, rot: p.rot + (p.v || 0), sy: 0.85 + ((p.v || 0) % 40) / 100 }))); });
}
export function lampPosts(ctx, name, items) {      // an iron cage on a bracket, and a flame in it
  if (!ctx.parts.lamp) { const B = new Blocks(ctx.r), iron = new THREE.Color('#4a4038'); B.box(0.1, 0.42, 0.06, 0, 2.02, -0.24, { c: 0.02, color: iron }).box(0.06, 0.06, 0.4, 0, 1.92, -0.06, { c: 0.015, color: iron }).box(0.34, 0.07, 0.34, 0, 1.98, 0.12, { c: 0.02, color: iron, top: -0.25 }); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(0.035, 0.42, 0.035, x * 0.17, 2.2, 0.12 + z * 0.17, { c: 0.008, rz: -x * 0.12, rx: z * 0.12, color: iron }); B.box(0.42, 0.05, 0.42, 0, 2.4, 0.12, { c: 0.02, color: iron, top: 0.6 }); ctx.parts.lamp = ctx.keep(B.geometry()); }
  ctx.instances(name, [{ geometry: ctx.parts.lamp, material: ctx.keep(caveMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5 }), { key: 'lamp' })), tint: false }], items.map(l => ({ x: l.x, z: l.z, y: (ctx.floor.lights[0].y ?? 2.2) - 2.2, rot: l.rot })));
  points(ctx, items.map(l => ({ x: l.x + l.nx * 0.12, y: (ctx.floor.lights[0].y ?? 2.2) + 0.12, z: l.z + l.nz * 0.12, s: 1.05, color: l.color, seed: l.seed })));
}

// ------------------------------------------------------------------ the portal home, the way out, the doors
const swirlMat = (ctx, color, back) => { const m = ctx.keep(new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color) }, uOn: { value: 1 }, uTimeC: caveU.uTimeC }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, defines: back ? { BEAM: 1 } : {},
  vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`uniform vec3 uC; uniform float uOn, uTimeC; varying vec2 vU;
    float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() { float d = length(vU), a = atan(vU.y, vU.x), t = uTimeC;
      #ifdef BEAM
        float g = pow(max(0.0, 1.0 - d), 2.2) * (0.75 + 0.25 * sin(t * 1.7)); gl_FragColor = vec4(uC * g * uOn, g * uOn);
      #else
        if (d > 1.0) discard; float s = a + 3.4 * (1.0 - d) - t * 0.55; vec2 p = vec2(cos(s), sin(s)) * d; float w = n(p * 3.2 + vec2(0.0, t * 0.2)) * 0.6 + n(p * 7.5 - t * 0.35) * 0.4, arms = 0.5 + 0.5 * sin(s * 3.0 + w * 5.0), rim = smoothstep(0.72, 1.0, d);
        vec3 c = mix(uC * uC * 0.22, uC, arms * w * 1.3) + (uC * 0.5 + 0.5) * (pow(arms * w, 3.0) * 1.6 + rim * rim * 0.9 + pow(max(0.0, 1.0 - d * 2.4), 2.0) * 0.7); float k = (0.5 + 0.5 * w) * uOn; gl_FragColor = vec4(c * k * 2.4, 1.0);
      #endif
    }` })); return m; };
const gateMat = ctx => ctx.material({ surface: 'srfw_stone_block', key: 'gate', fragment: 'diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.05, 0.5, vCave.y));' }, { transparent: true });
const runeMat = (ctx, color) => ctx.keep(new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true }));
// An arch between the camera and the hero thins out. The camera only keeps clear of rock (RIG.clear in js/main.js), so without this it would sit
// inside the stones, and from above they would hide him. box: half width, bottom, top, back, front of it, in its own axes.
const HIDE = 0.14;
export function inTheWay(o, [hx, y0, y1, z0, z1], hero, camera, above) {      // 0..1: how much of him is behind it
  if (!hero || !camera) return 0; const e = camera.matrixWorld.elements, c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), dx = hero.x - o.position.x, dz = hero.z - o.position.z; if (dx * dx + dz * dz > 400) return 0;
  const lx = dx * c - dz * s, lz = dx * s + dz * c, ex = above ? e[8] * 40 : e[12] - hero.x, ez = above ? e[10] * 40 : e[14] - hero.z; if (!above && ex * ex + ez * ez < 1 && e[13] < 2.4) return 0;      // through his eyes (not from right over his head)
  const vx = ex * c - ez * s, vz = ex * s + ez * c; let hit = 0;
  for (const y of [0.3, 1, 1.7]) { const vy = above ? e[9] * 40 : e[13] - y; let a = 0, b = 1; for (const [p, v, lo, hi] of [[lx, vx, -hx - 0.35, hx + 0.35], [y, vy, y0, y1 + 0.2], [lz, vz, z0 - 0.3, z1 + 0.3]]) { if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) b = -1; continue; } const m = (lo - p) / v, n = (hi - p) / v; a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n)); } if (a <= b) hit++; }
  return hit / 3;
}
export function thinner(o, box, mats, more) {      // mats go to HIDE as he gets behind, more(k) hears of it; one step a frame, at once when the picture jumps
  let k = 1; return (dt, hero, camera, above, most = 1) => { const want = Math.min(most, inTheWay(o, box, hero, camera, above) > 0.3 ? HIDE : 1), was = k; k = dt > 0 && dt < 0.3 ? k + clamp(want - k, -dt * 6, dt * 4) : want; if (k !== was || !mats[0].userData.thin) for (const m of mats) { m.userData.thin = true; m.opacity = k; m.depthWrite = k > 0.98; } more?.(k); return k; };
}
function runes(ctx, list) { const B = new Blocks(ctx.r); for (const [x, y, z, w, h, d, rz = 0, ry = 0] of list) B.box(w, h, d, x, y, z, { rz, ry, c: Math.min(w, h, d) * 0.2 }); const g = B.geometry(); g.deleteAttribute('color'); return ctx.keep(g); }

// An arch of cut stones in the plane z = 0: feet at x = +-rx, springing at y0, ry high above that.
function archStones(B, rx, y0, ry, n, { t = 0.5, d = 0.6, color, key = 1.35 }) {
  for (let i = 0; i < n; i++) { const a = Math.PI * (i + 0.5) / n, mid = i === (n - 1) / 2, x = Math.cos(a) * (rx + t / 2), y = y0 + Math.sin(a) * (ry + t / 2), dx = -Math.sin(a) * (rx + t / 2), dy = Math.cos(a) * (ry + t / 2), len = Math.hypot(dx, dy) * Math.PI / n; B.box(len * (mid ? 1.05 : 0.97), t * (mid ? key : 1), d * (mid ? 1.18 : 1), x, y + (mid ? t * 0.12 : 0), 0, { rz: Math.atan2(dy, dx) + Math.PI, c: 0.045, color, top: -0.16 }); }
}
function portal(ctx) {
  const { floor, look, theme } = ctx, base = look.portal || '#58dcff', gain = glowGain(theme), color = new THREE.Color(base).multiplyScalar(gain), o = new THREE.Group(), stone = gateStone(ctx, 0.62), B = new Blocks(ctx.r); o.position.set(floor.portal[0], 0, floor.portal[1]); o.rotation.y = floor.face;
  archStones(B, 1.16, 1.5, 1.22, 9, { color: stone });
  for (const s of [-1, 1]) { B.box(0.56, 0.62, 0.68, s * 1.42, 0.31, 0, { color: stone }).box(0.5, 0.58, 0.62, s * 1.41, 0.9, 0, { color: stone, ry: 0.05 * s }).box(0.52, 0.36, 0.64, s * 1.41, 1.36, 0, { color: stone }); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; B.box(1.05, 0.12, 0.8, Math.sin(a) * 1.5, -0.03, Math.cos(a) * 1.15, { ry: a, c: 0.03, color: stone }); } B.box(2.1, 0.1, 1.5, 0, -0.035, 0, { c: 0.03, color: stone });
  const stones = gateMat(ctx), m = new THREE.Mesh(ctx.keep(B.geometry()), stones); m.castShadow = m.receiveShadow = true;
  const disc = new THREE.Mesh(ctx.keep(new THREE.CircleGeometry(1.2, 40).scale(1, 1.13, 1).translate(0, 1.45, 0)), swirlMat(ctx, color)), pool = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(6.4, 5.4).rotateX(-Math.PI / 2).translate(0, 0.045, 0.2)), swirlMat(ctx, new THREE.Color(color).multiplyScalar(0.55), true)), R = [];
  for (let i = 0; i < 9; i++) if (i !== 4) { const a = Math.PI * (i + 0.5) / 9; for (const z of [-0.31, 0.31]) R.push([Math.cos(a) * 1.41, 1.5 + Math.sin(a) * 1.47, z, 0.05, 0.2, 0.02, a + 0.6 * (i % 2 ? 1 : -1)], [Math.cos(a) * 1.41 + 0.03, 1.5 + Math.sin(a) * 1.47, z, 0.05, 0.13, 0.02, a - 0.9]); }
  const run = new THREE.Mesh(runes(ctx, R), runeMat(ctx, color)); disc.renderOrder = 5; pool.renderOrder = 1; o.add(m, disc, pool, run); if (ctx.id === 'default') { disc.visible = pool.visible = run.visible = false; ctx.add(o); return null; } o.name = 'cave-portal'; ctx.add(o); points(ctx, Array.from({ length: ctx.low ? 8 : 26 }, () => ({ x: floor.portal[0] + (ctx.r() - 0.5) * 3, y: 0, z: floor.portal[1] + (ctx.r() - 0.5) * 3, s: 0.09, color: base, k: 0.9 })), 'MOTES');
  const thin = thinner(o, [1.72, 0, 3.4, -0.36, 0.36], [stones, run.material], k => { ctx.gates.seen.portal = k; disc.material.uniforms.uOn.value = 0.3 + 0.7 * k; });
  return { update(time, dt, open, hero, camera, above) { run.material.color.copy(color).multiplyScalar(1.15 + 0.35 * Math.sin(time * 1.6)); thin(dt, hero, camera, above); } };
}
function wayOut(ctx) {      // shut and dark until the last boss falls; then it opens and gold light pours out
  const { floor, look, theme } = ctx, b = floor.rooms.at(-1), base = look.exit || '#ffcf70', color = new THREE.Color(base).multiplyScalar(glowGain(theme)), o = new THREE.Group(), stone = gateStone(ctx, 0.66), B = new Blocks(ctx.r); o.position.set(floor.exit[0], 0, floor.exit[1]); o.rotation.y = Math.atan2(b.cx - floor.exit[0], b.cz - floor.exit[1]);
  const back = -0.35;      // the arch stands behind the spot one walks to
  archStones(B, 1.3, 2.05, 1.05, 9, { t: 0.55, d: 0.8, color: stone, key: 1.6 }); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) B.box(0.62 - (i % 2) * 0.06, 0.52, 0.86, s * 1.6, 0.26 + i * 0.51, 0, { color: stone, ry: (ctx.r() - 0.5) * 0.06 }); B.box(0.5, 0.5, 0.5, s * 2.25, 0.25, 0.25, { color: stone }).box(0.4, 0.9, 0.4, s * 2.25, 0.9, 0.25, { color: stone, top: 0.12 }).box(0.56, 0.14, 0.56, s * 2.25, 1.4, 0.25, { color: stone }); }
  for (let i = 0; i < 5; i++) B.box(2.5, 0.42, 0.42, 0, 0.2 + i * 0.42, -0.55 - i * 0.36, { color: stone, c: 0.04 });      // steps going up behind it
  for (let i = 0; i < 4; i++) B.box(3.5 - i * 0.12, 0.1, 0.72, 0, -0.025, 0.8 + i * 0.72, { color: stone, c: 0.03 }); B.p.forEach((_, i) => { if (i % 3 === 2) B.p[i] += back; });
  const stones = gateMat(ctx), m = new THREE.Mesh(ctx.keep(B.geometry()), stones); m.castShadow = m.receiveShadow = true;
  const veil = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(5.2, 6).translate(0, 1.7, back + 0.05)), swirlMat(ctx, color, true)), pool = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(0, 0.05, 1.6)), swirlMat(ctx, new THREE.Color(color).multiplyScalar(0.8), true)), run = new THREE.Mesh(runes(ctx, [-1, 1].flatMap(s => [0, 1, 2, 3].flatMap(i => [[s * 1.6, 0.3 + i * 0.51, back + 0.44, 0.05, 0.24, 0.02, i % 2 ? 0.5 : -0.5], [s * 1.6 + 0.05, 0.26 + i * 0.51, back + 0.44, 0.05, 0.14, 0.02, i % 2 ? -0.9 : 0.8]])).concat([[0, 3.42, back + 0.5, 0.24, 0.24, 0.05, Math.PI / 4]])), runeMat(ctx, color));
  veil.renderOrder = 5; pool.renderOrder = 1; o.add(m, veil, pool, run); o.name = 'cave-exit'; ctx.add(o);
  const s = Math.sin(o.rotation.y), c = Math.cos(o.rotation.y), fire = points(ctx, [-1, 1].map(k => ({ x: floor.exit[0] + c * 2.25 * k + s * (0.25 + back), y: 1.86, z: floor.exit[1] - s * 2.25 * k + c * (0.25 + back), s: 1.1, color: base }))), motes = points(ctx, Array.from({ length: ctx.low ? 10 : 40 }, () => ({ x: floor.exit[0] + (ctx.r() - 0.5) * 4, y: 0, z: floor.exit[1] + (ctx.r() - 0.5) * 4, s: 0.1, color: base })), 'MOTES'); let on = 0;
  const thin = thinner(o, [2.55, 0, 3.9, back - 2.2, 0.55], [stones, run.material], k => { ctx.gates.seen.exit = k; });
  return { update(time, dt, open, hero, camera, above) { thin(dt, hero, camera, above); on += clamp((open ? 1 : 0) - on, -dt, dt * 0.7); if (dt === 0 && open) on = 1; veil.material.uniforms.uOn.value = on * 1.5 * (0.3 + 0.7 * ctx.gates.seen.exit); pool.material.uniforms.uOn.value = on; veil.visible = pool.visible = fire.visible = motes.visible = on > 0.01; run.material.color.copy(color).multiplyScalar(0.1 + on * (1.3 + 0.3 * Math.sin(time * 2))); } };
}
function doorway(ctx, d) {      // stones set into both walls and an arch across: heavier, with teeth and fire, where the boss is
  const { r } = ctx, o = new THREE.Group(), stone = gateStone(ctx, 0.6), J = new Blocks(r), T = new Blocks(r), h = d.boss ? 2.7 : 2.35, t = d.boss ? 0.8 : 0.6, dep = d.boss ? 1.2 : 0.85, x0 = d.w / 2 + t / 2 - 0.3; o.position.set(d.x, 0, d.z); o.rotation.y = d.rot;
  for (const s of [-1, 1]) { const n = d.boss ? 5 : 4; for (let i = 0; i < n; i++) J.box(t * (i % 2 ? 0.94 : 1.06), h / n - 0.02, dep * (i % 2 ? 0.95 : 1.05), s * (x0 + 0.02), h / n * (i + 0.5), 0, { color: stone, ry: (r() - 0.5) * 0.05, c: 0.05 }); J.box(t * 1.25, 0.24, dep * 1.2, s * x0, h + 0.1, 0, { color: stone }).box(t * 1.2, 0.3, dep * 1.18, s * x0, 0.13, 0, { color: stone }); if (d.boss) for (const f of [-1, 1]) J.box(0.3, 0.2, 0.36, s * (d.w / 2 - 0.12), 2.02, f * (dep / 2 + 0.12), { color: stone, top: -0.35 }); }
  archStones(T, d.w / 2 - 0.24, h + 0.2, d.boss ? 1.0 : 0.8, d.boss ? 13 : 9, { t: d.boss ? 0.72 : 0.5, d: dep * 0.92, color: stone, key: 1.45 });
  const iron = new THREE.Color('#3a3634'); if (d.boss) for (let x = -d.w / 2 + 0.5; x < d.w / 2 - 0.3; x += 0.42) { const u = x / (d.w / 2 - 0.2), y = h + 0.2 + Math.sqrt(Math.max(0, 1 - u * u)) * 1.0; T.box(0.1, 0.95, 0.1, x, y - 0.32, 0, { color: iron, c: 0.02 }).box(0.17, 0.34, 0.17, x, y - 0.9, 0, { color: iron, c: 0.02, rx: Math.PI, top: 0.95 }); }
  J.box(d.w - 0.1, 0.1, dep * 0.95, 0, -0.03, 0, { color: stone, c: 0.02 });      // the sill
  const mat = ctx.parts.doorMat ||= ctx.material({ surface: 'srfw_stone_block', key: 'door', cut: true, fragment: 'diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.05, 0.5, vCave.y));' }), jambs = new THREE.Mesh(ctx.keep(J.geometry(true)), mat), topM = ctx.keep(caveMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, transparent: true }), { surface: 'srfw_stone_block', key: 'doortop' })), top = new THREE.Mesh(ctx.keep(T.geometry()), topM); jambs.castShadow = jambs.receiveShadow = top.receiveShadow = true; top.position.y = 0;
  const R = []; for (let x = -d.w / 2 + 0.45, i = 0; x < d.w / 2 - 0.3; x += 0.34, i++) R.push([x, 0.028, ((i % 3) - 1) * 0.1, 0.05, 0.012, 0.32, 0, (i % 2 ? 0.7 : -0.6)], [x + 0.1, 0.028, 0.12 - ((i % 2)) * 0.2, 0.05, 0.012, 0.2, 0, (i % 2 ? -0.7 : 0.9)]); if (d.boss) for (const f of [-1, 1]) R.push([0, h + 1.72, f * dep * 0.56, 0.3, 0.3, 0.06, Math.PI / 4], [-0.42, h + 1.6, f * dep * 0.5, 0.2, 0.08, 0.05, 0.3], [0.42, h + 1.6, f * dep * 0.5, 0.2, 0.08, 0.05, -0.3]);
  const sill = new THREE.Mesh(runes(ctx, R.slice(0, d.boss ? -6 : undefined)), runeMat(ctx, d.color)), eyes = d.boss ? new THREE.Mesh(runes(ctx, R.slice(-6)), runeMat(ctx, d.color)) : null; o.add(jambs, top, sill); if (eyes) o.add(eyes); o.name = 'cave-door'; jambs.name = 'cave-jamb'; ctx.add(o);
  const c = Math.cos(d.rot), s = Math.sin(d.rot); d.fires = []; if (d.boss) for (const k of [-1, 1]) for (const f of [-1, 1]) { const lx = k * (d.w / 2 - 0.12), lz = f * (dep / 2 + 0.12); d.fires.push({ x: d.x + c * lx + s * lz, y: 2.5, z: d.z - s * lx + c * lz, s: 1.0, color: d.color }); }
  const thin = thinner(o, [d.w / 2 + t, h, h + (d.boss ? 2 : 1.6), -dep / 2, dep / 2], [topM]);
  return { update(time, dt, hero, above, camera) { const near = hero ? Math.hypot(hero.x - d.x, hero.z - d.z) : 99, k = thin(dt, hero, camera, above, above ? clamp((near - 4.5) / 3, 0, 1) : 1); top.visible = k > 0.01; if (eyes) eyes.visible = k > 0.5; const g = (d.boss ? 1.1 : 0.65) * (1 + 0.35 * Math.sin(time * 1.5)) + clamp(1 - near / 9, 0, 1) * 0.7; sill.material.color.set(d.color).multiplyScalar(g); eyes?.material.color.copy(sill.material.color).multiplyScalar(1.3); } };
}

// ------------------------------------------------------------------ light shafts
function shafts(ctx, list) {
  if (!list.length || ctx.quality === 'soft') return; const g = ctx.keep(new THREE.CylinderGeometry(0.55, 1, 1, 24, 1, true).translate(0, 0.5, 0)), mat = ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...caveU, uLow2: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP, vN2, vV, vC; varying float vH; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = w.xyz; vH = position.y; vC = instanceColor; vN2 = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z)); vec4 mv = viewMatrix * w; vV = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `#define CAVE_STEPS 0\n#define CAVE_CUT 1\n${CAVE_GLSL}\nvarying vec3 vP, vN2, vV, vC; varying float vH; void main() { float f = abs(dot(normalize(vN2), normalize(vec3(vV.x, 0.0, vV.z)))), a = pow(f, 2.2), ang = atan(vN2.z, vN2.x); float s = 0.55 + 0.45 * caveNoise(vec2(ang * 4.0, uTimeC * 0.12)) + 0.35 * caveNoise(vec2(ang * 11.0 + 3.0, uTimeC * -0.09)); float k = a * s * smoothstep(0.0, 0.12, vH) * mix(0.5, 1.0, vH) * smoothstep(1.0, 0.85, vH) * mix(0.085, 0.055, uCut); gl_FragColor = vec4(vC * k, k); }` }));
  mat.uniforms.isOrthographic = undefined; delete mat.uniforms.isOrthographic;
  const m = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); list.forEach((s, i) => { const y0 = s.deep ? -6 : 0; m.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, y0, s.z), q.setFromEuler(e.set(0.06, i, -0.08)), new THREE.Vector3(s.w, s.h - y0, s.w))); m.setColorAt(i, c.set(s.color)); });
  m.frustumCulled = false; m.renderOrder = 4; m.name = 'cave-shafts'; m.matrixAutoUpdate = false; ctx.add(m); ctx.parts.shafts = m;
  points(ctx, list.flatMap(s => Array.from({ length: ctx.low ? 6 : 22 }, () => { const a = ctx.r() * TAU, d = Math.sqrt(ctx.r()) * s.w * 0.8; return { x: s.x + Math.cos(a) * d, y: ctx.r() * 1.5, z: s.z + Math.sin(a) * d, s: 0.05 + ctx.r() * 0.05, color: s.color, k: 0.8 }; })), 'MOTES');
}

// ------------------------------------------------------------------ put it all in
export function dress(ctx, { runs, O, gates }) {
  const { floor, r, surfaces, pack } = ctx, W = surfaces.wall, N = ctx.noise, moving = [];
  // rubble where the wall meets the floor: heaps and gaps, bigger stones against the rock
  const skirt = W.skirt ?? 1;
  if (skirt > 0) {
    const tint = new THREE.Color(), items = [[], []], want = (ctx.low ? 0.9 : 2.4) * skirt * (ctx.built ? 0.35 : 1);
    for (const run of runs) for (let i = 0; i + 1 < run.at.length; i++) { const v = run.v[i % run.v.length], u = run.v[(i + 1) % run.v.length], len = run.at[i + 1] - run.at[i], heap = Math.max(0, N(O[v * 2] / 3.2, 6, O[v * 2 + 1] / 3.2) + 0.38) * 1.7;
      for (let c = want * len * heap; c > 0; c--) { if (r() > c) break; const t = r(), x0 = O[v * 2] + (O[u * 2] - O[v * 2]) * t, z0 = O[v * 2 + 1] + (O[u * 2 + 1] - O[v * 2 + 1]) * t, [gx, gz] = run.g[i % run.g.length], big = r() < 0.2, off = big ? 0.12 + r() * 0.12 : 0.15 + r() * r() * 0.75, x = x0 + gx * off, z = z0 + gz * off; if (sample(floor, floor.pit, x, z) < 0.45) continue; tint.setScalar(0.7 + r() * 0.5); items[r() < 0.5 ? 0 : 1].push({ x, z, y: big ? -0.05 : -0.02, s: big ? 0.26 + r() * 0.2 : 0.06 + r() * 0.13, sy: 0.6 + r() * 0.5, rot: r() * TAU, color: '#' + tint.getHexString() }); } }
    const mat = rockMat(ctx); items.forEach((it, i) => it.length && ctx.instances('skirt', [{ geometry: ctx.keep(rockGeo(ctx, 2.2 + i * 3.7, 1).scale(1, 0.8, 0.86)), material: mat, cast: false }], it, { chunk: 26 }));
  }
  if (ctx.built && !W.profile && W.pilasters !== false) {      // a built hall is held up by something
    const B = new Blocks(r), H = floor.wallH, c = stoneColor(ctx, 0.62), it = []; B.box(1.0, 0.5, 0.5, 0, 0.25, 0, { color: c }).box(0.86, 0.14, 0.42, 0, 0.56, 0, { color: c }).box(0.7, H - 1.2, 0.34, 0, 0.6 + (H - 1.2) / 2, 0, { color: c, c: 0.07, chip: 0.2 }).box(0.86, 0.16, 0.42, 0, H - 0.52, 0, { color: c }).box(1.02, 0.44, 0.52, 0, H - 0.24, 0, { color: c, top: -0.08 });
    for (const run of runs) { let next = 1.6; for (let i = 1; i < run.g.length; i++) { if (run.at[i] < next) continue; const v = run.v[i], g = run.g[i], a = run.g[Math.max(0, i - 2)], b = run.g[Math.min(run.g.length - 1, i + 2)]; if (a[0] * b[0] + a[1] * b[1] < 0.97) continue; const x = O[v * 2] + g[0] * 0.06, z = O[v * 2 + 1] + g[1] * 0.06; if (sample(floor, floor.pit, x + g[0], z + g[1]) < 0.4 || gates.doors.some(d => Math.hypot(d.x - x, d.z - z) < d.w / 2 + 1.4) || floor.lights.some(l => Math.hypot(l.x - x, l.z - z) < 0.9)) continue; it.push({ x, z, rot: Math.atan2(g[0], g[1]) }); next = run.at[i] + 4.4; } }
    if (it.length) ctx.instances('pilaster', [{ geometry: ctx.keep(B.geometry(true)), material: ctx.material({ surface: 'srfw_' + (W.surface || 'stone_block'), key: 'pilaster', cut: true, fragment: 'diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.05, 0.6, vCave.y));' }), cast: false }], it, { chunk: 26 });
  }
  shafts(ctx, gates.shafts);
  if (floor.portal && floor.links) { const p = pack.portal ? pack.portal(ctx) : pack.portal === false ? null : portal(ctx); if (p?.isObject3D) ctx.add(p); else if (p?.update) moving.push(p); }
  let out = null; if (floor.exit && floor.links) { const p = pack.exit ? pack.exit(ctx) : pack.exit === false ? null : wayOut(ctx); if (p?.isObject3D) ctx.add(p); else if (p) out = p; }
  const doors = []; for (const d of gates.doors) { const p = pack.door ? pack.door(ctx, d) : doorway(ctx, d); if (p?.isObject3D) ctx.add(p); else if (p) doors.push(p); } points(ctx, gates.doors.flatMap(d => d.fires || []));
  return {
    cleared: false, doors: gates.doors,
    update(dt, { hero, camera, time, above }) { uPx.value = innerHeight * (globalThis.devicePixelRatio || 1); for (const p of moving) p.update(time, dt, this.cleared, hero, camera, above); out?.update?.(time, dt, this.cleared, hero, camera, above); for (const d of doors) d.update?.(time, dt, hero, above, camera); },
  };
}
