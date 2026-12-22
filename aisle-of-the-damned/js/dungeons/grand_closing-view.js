// How the Grand Closing looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
// A dead megastore on the night of its last sale. Three lights against each other: cold fluorescent green-white over
// your head (tubes strike as you come and die behind you), moon blue through the skylights, and the red of the closing
// sale, which is spreading. The shaders are in grand_closing-glsl.js, the fixtures in grand_closing-models.js.
import { FLOOR, WALL, CAP, CEIL, PIT, PARS, BAY, NT, NM, NN, ND, gcU } from './grand_closing-glsl.js';
import { Kit, MODELS, material, neon, head, tube, glass, bigShutter, fountain, escalator, step, lettering, floorPrint, signSheet, wide, tallC } from './grand_closing-models.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TALL = { start: 6.2, den: 6.4, lair: 7.6, side: 5.4, gulf: 10.5, boss: 13 }, FACE = Math.SQRT1_2;      // room heights; the classic camera stands at (+, +)

// How high the ceiling hangs: low over the aisles, up in one step inside a room.
const roomIn = (floor, x, z) => { let best = null, bd = 9; for (const r of floor.rooms) { const d = Math.hypot(x - r.cx, z - r.cz) / r.r; if (d < bd) { bd = d; best = r; } } return [best, bd]; };
const ceilY = (floor, sample, x, z) => { const st = plans.get(floor)?.sign; const [r, d] = roomIn(floor, x, z), lo = floor.wallH - 0.06; return lo + (TALL[r.type] - lo) * (st && r.type === 'boss' && Math.hypot(x - st.x, z - st.z) < 13 ? smooth(-0.75, -0.3, sample(floor.rock, x, z)) : smooth(0.35, 0.8, sample(floor.rock, x, z))) * (d * r.r < r.r + 0.2 ? 1 : 0); };
// Where on a room's wall a sign or a stage goes: a stretch that faces the classic camera, as near as can be to the way `want` points.
const stageAt = (floor, sample, r, want, half, off) => {
  let best = null; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, ux = Math.cos(a), uz = Math.sin(a), face = -(ux + uz) * FACE; if (face < 0.35) continue; let D = r.r * 1.15; const ok = d => [-1, -0.5, 0, 0.5, 1].every(t => sample(floor.rock, r.cx + ux * d - uz * half * t, r.cz + uz * d + ux * half * t) > off); while (D > r.r * 0.3 && !ok(D)) D -= 0.2; const s = D / r.r + face * 0.35 + (want ? (ux * want[0] + uz * want[1]) * 0.45 : 0); if (!best || s > best.s) best = { s, x: r.cx + ux * D, z: r.cz + uz * D, nx: -ux, nz: -uz, rot: Math.atan2(-ux, -uz) }; }
  return best;
};

// Everything whose place both the lamps and the build need, worked out once for a floor.
const plans = new WeakMap();
function plan(floor, sample, r) {
  if (plans.has(floor)) return plans.get(floor); const S = (f, x, z) => sample(f, x, z), P = { neon: [], moons: [], tubes: [] }, boss = floor.rooms.at(-1);
  const door = floor.links.find(l => l.b === boss.i || l.a === boss.i), from = floor.rooms[door.a === boss.i ? door.b : door.a], bl = Math.hypot(boss.cx - from.cx, boss.cz - from.cz);
  P.sign = { ...stageAt(floor, S, boss, [(boss.cx - from.cx) / bl, (boss.cz - from.cz) / bl], 8.4, 0.5), y: 8.1, room: boss };
  for (const n of floor.rooms) {
    if (n.type === 'lair') P.neon.push({ ...stageAt(floor, S, n, null, 2.6, 0.32), y: 4.6, room: n, kind: n.act % 2 ? 'arrow' : 'sale' });
    if (n.type === 'start') P.neon.push({ ...stageAt(floor, S, n, null, 2.2, 0.32), y: 4.3, room: n, kind: 'open' });
    if (n.type === 'side') P.neon.push({ ...stageAt(floor, S, n, null, 1.4, 0.3), y: 3.9, room: n, kind: n.act % 2 ? 'dead' : 'last' });
    // skylights: over the pit, the boss's floor, the dens
    const big = { gulf: 5.4, boss: 5.0, den: 2.7, lair: 3.2 }[n.type]; if (big && (n.type !== 'den' || n.act !== 1)) { const a = r() * TAU, q = n.type === 'gulf' || n.type === 'boss' ? 0 : n.r * 0.32; P.moons.push({ x: n.cx + Math.cos(a) * q, z: n.cz + Math.sin(a) * q, half: big, rot: -(n.dir || 0), y: TALL[n.type], I: n.type === 'boss' ? 0.85 : 1.15, room: n }); }
  }
  // the tubes: down the middle of every aisle, in rows over every room
  const add = (x, z, ux, uz) => { if (S(floor.rock, x, z) < 1 || P.tubes.some(t => Math.hypot(t.x - x, t.z - z) < 3.6) || P.moons.some(m => Math.hypot(m.x - x, m.z - z) < m.half * 1.15)) return; const s = r(); P.tubes.push({ x, z, ux, uz, y: Math.min(6.2, ceilY(floor, S, x, z) - 0.25), top: ceilY(floor, S, x, z), kind: s < 0.12 ? 'dead' : s < 0.2 ? 'red' : s < 0.34 ? 'bad' : 'ok', seed: r() * 100, on: 0, t: 9 }); };
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; for (let t = 1.2; t < L; t += 5.2) { const x = a[0] + ux * t, z = a[1] + uz * t; if (roomIn(floor, x, z)[1] > 1.02) add(x, z, ux, uz); } }
  for (const n of floor.rooms) { const c = Math.cos(n.dir || 0), s = Math.sin(n.dir || 0); for (let u = -n.r; u <= n.r; u += 4.8) for (let v = -n.r; v <= n.r; v += 5.6) { const x = n.cx + u * c - v * s, z = n.cz + u * s + v * c; if (Math.hypot(u, v) < n.r && S(floor.pit, x, z) > 0.5) add(x, z, c, s); } }
  plans.set(floor, P); return P;
}

const RED = '#ff2a1a', MOON = '#5f86ff';
export default {
  look: {
    theme: { hemi: ['#6f86a6', '#1c2426', 0.34], key: ['#8fb0ff', 0.42], sunEl: 64, exposure: 1.5, contrast: 1.1, sat: 1.06, vignette: 0.42, bloom: 0.85, bg: '#030507', fog: '#0a1114', fogTop: 0.5, fogNear: 12, fogFar: 85, ao: 1.4, mist: 0.10, mistColor: '#6f8f98', weather: [['motes', '#dff4ff', 70]], glow: '#eafff4', shade: '#1f3048' },
    hero: ['#f2f4e6', 3.6],
    light: { power: 0.85, reach: 9.5, ambient: '#070b0e', real: 6, realReach: 11, steady: true },
  },
  surfaces: { floor: FLOOR, wall: WALL, cap: CAP, ceiling: CEIL,
    pit: { ...PIT, fluid: ctx => ctx.keep(ctx.lit(new ctx.THREE.MeshStandardMaterial({ color: '#5d6a6c', roughness: 0.35 }), { key: 'gclow', surface: 'srfw_plaster', uniforms: { ...gcU, uLowC: LOW }, pars: PARS + '\nuniform vec4 uLowC;', fragment: 'diffuseColor.rgb *= mix(0.62, 1.1, mod(floor(vCave.x / 1.2) + floor(vCave.z / 1.2), 2.0)) * (0.25 + 0.75 * smoothstep(12.0, 2.0, length(vCave.xz - uLowC.xy)));', light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, caveN);' })) } },
  models: Object.fromEntries(Object.entries(MODELS).filter(([k]) => k[0] !== '_')),
  extraLights: (floor, r) => {
    const P = plan(floor, (f, x, z) => S2(floor, f, x, z), r), out = [];
    for (const m of P.moons) out.push({ x: m.x, z: m.z, y: 5, color: MOON, power: m.room.type === 'boss' ? 0.8 : 0.65, reach: m.half * 2.6, steady: true });
    for (const n of P.neon) out.push({ x: n.x + n.nx * 0.8, z: n.z + n.nz * 0.8, y: 3.6, color: n.kind === 'dead' ? '#7dffc8' : RED, power: 0.9, reach: 9, steady: true });
    const s = P.sign; for (const t of [-6, 0, 6]) out.push({ x: s.x + s.nx * 1.5 - s.nz * t, z: s.z + s.nz * 1.5 + s.nx * t, y: 6, color: RED, power: 1.1, reach: 15, steady: true });
    for (const b of floor.bridges) for (const t of [0.15, 0.5, 0.85]) out.push({ x: b.a[0] + (b.b[0] - b.a[0]) * t, z: b.a[1] + (b.b[1] - b.a[1]) * t, y: 0.6, color: '#a8ffe0', power: 0.28, reach: 5, steady: true });
    return out;
  },
  bridge: (ctx, b) => {          // a skywalk: steel ribs, dark glass treads, a line of light down each side
    const { THREE } = ctx, L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), k = new Kit(), n = Math.round(L / 0.62), hw = b.w / 2;
    for (let i = 0; i < n; i++) { const z = -L / 2 + (i + 0.5) * L / n; k.box(b.w - 0.18, 0.06, L / n - 0.03, 0, -0.07, z, i % 2 ? '#465458' : '#3d4a4e', { m: [0.22, 0.35, 0], shade: 0, b: 0.01 }); if (i % 2) k.box(b.w - 0.2, 0.26, 0.08, 0, -0.36, z, '#2f3a3e', { m: [0.5, 0.5, 0], shade: 0, b: 0 }); }
    for (const s of [-1, 1]) { k.box(0.16, 0.42, L, s * hw, -0.44, 0, '#56666a', { m: [0.4, 0.6, 0], shade: 0.3, b: 0.02 }); k.box(0.05, 0.03, L - 0.2, s * (hw - 0.09), -0.005, 0, '#9dffdc', { m: [0.4, 0, 1.7], shade: 0, b: 0 }); k.box(0.07, 0.05, L, s * (hw + 0.02), 0.98, 0, '#aab6b6', { m: [0.25, 0.85, 0], shade: 0, b: 0.015 }); for (let i = 0; i <= 6; i++) k.box(0.06, 1.0, 0.06, s * (hw + 0.02), 0, -L / 2 + i * L / 6, '#7b898b', { m: [0.3, 0.8, 0], b: 0 }); }
    const o = new THREE.Mesh(ctx.keep(k.done()), ctx.gcMain ||= material(ctx, { key: 'main' })); o.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); o.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); o.receiveShadow = true; o.castShadow = true; o.name = 'gc-skywalk'; for (const s of [-1, 1]) { const q = new THREE.Mesh(ctx.gcPane ||= ctx.keep(new THREE.BoxGeometry(0.02, 0.86, 1).translate(0, 0.52, 0)), glass(ctx)); q.scale.z = L; q.position.x = s * (hw + 0.02); q.renderOrder = 3; o.add(q); } return o;
  },
  build,
};
const LOW = { value: null };
let S2 = null;      // (cave.js sample, handed over below: this file is loaded with it)
import { sample as caveSample, gradient } from '../cave.js';
S2 = (floor, f, x, z) => caveSample(floor, f, x, z);

function build(ctx) {
  const { THREE, floor, r, low } = ctx, S = (f, x, z) => caveSample(floor, f, x, z), P = plan(floor, S, r), U = gcU, boss = floor.rooms.at(-1), keep = ctx.keep, V3 = THREE.Vector3;
  const ground = [], main = ctx.gcMain ||= material(ctx, { key: 'main' }), one = (g, m, name, o = {}) => { const q = new THREE.Mesh(keep(g), m); q.name = 'gc-' + name; q.castShadow = !!o.cast; q.receiveShadow = o.receive !== false; if (o.order) q.renderOrder = o.order; ctx.add(q); return q; };
  const many = (g, m, items, name, o = {}) => { const im = new THREE.InstancedMesh(keep(g), m, Math.max(1, items.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); items.forEach((t, i) => im.setMatrixAt(i, M.compose(new V3(t.x, t.y || 0, t.z), Q.setFromEuler(E.set(t.rx || 0, t.rot || 0, t.rz || 0, 'YXZ')), new V3(t.s ?? 1, t.sy ?? t.s ?? 1, t.s ?? 1)))); im.count = items.length; im.name = 'gc-' + name; im.castShadow = !!o.cast; im.receiveShadow = o.receive !== false; im.frustumCulled = false; if (o.order) im.renderOrder = o.order; ctx.add(im); return im; };
  // ---- the sheets and the second field map
  const atlas = keep(lettering()), print = keep(floorPrint()); U.uAtlas.value = atlas; U.uPrint.value = print; U.uSteps.value = low ? 7 : 14;
  {
    const { w, h, ox, oz } = floor, D = new Uint8Array(w * h * 4), way = new Float32Array(w * h).fill(9), prop = new Float32Array(w * h).fill(9), dash = new Float32Array(w * h), box = (x0, z0, x1, z1, f) => { for (let j = Math.max(0, Math.floor((z0 - oz) * 2)); j <= Math.min(h - 1, Math.ceil((z1 - oz) * 2)); j++) for (let i = Math.max(0, Math.floor((x0 - ox) * 2)); i <= Math.min(w - 1, Math.ceil((x1 - ox) * 2)); i++) f(j * w + i, ox + i / 2, oz + j / 2); };
    for (const l of floor.links) { let run = 0; for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz, L = Math.sqrt(L2); box(Math.min(a[0], b[0]) - 4, Math.min(a[1], b[1]) - 4, Math.max(a[0], b[0]) + 4, Math.max(a[1], b[1]) + 4, (k, x, z) => { const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L2, 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < way[k]) { way[k] = d; dash[k] = Math.abs((((run + t * L) / 3.2) % 1) * 2 - 1); } }); run += L; } }
    for (const p of floor.props) if (/gondola|wallshelf|checkout|pallet|fountain/.test(p.name)) { const c = Math.cos(p.rot), s = Math.sin(p.rot), hx = p.name === 'fountain' ? 1.7 : p.name === 'checkout' ? 0.46 : 0.75, hz = { gondola: 0.45, wallshelf: 0.24, checkout: 1, pallet: 0.6, fountain: 1.7 }[p.name]; box(p.x - 4.5, p.z - 4.5, p.x + 4.5, p.z + 4.5, (k, x, z) => { const dx = x - p.x, dz = z - p.z, u = Math.abs(dx * c - dz * s) - hx, v = Math.abs(dx * s + dz * c) - hz, d = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0); if (d < prop[k]) prop[k] = d; }); }
    for (let k = 0; k < w * h; k++) { if (floor.rock[k] < -2) continue; const x = ox + (k % w) / 2, z = oz + Math.floor(k / w) / 2, near = 1 - clamp((Math.hypot(x - boss.cx, z - boss.cz) - boss.r) / 75, 0, 1), n = ctx.noise(x / 6.5, 11, z / 6.5) * 0.75 + ctx.noise(x / 2.3, 5, z / 2.3) * 0.25;
      D[k * 4] = Math.round(clamp(way[k] / 4, 0, 1) * 255); D[k * 4 + 1] = Math.round(clamp(prop[k] / 4, 0, 1) * 255); D[k * 4 + 2] = Math.round(255 * clamp(n * 1.5 + near * 0.75 - 0.28, 0, 1)); D[k * 4 + 3] = Math.round(dash[k] * 255); }
    const t = keep(new THREE.DataTexture(D, w, h)); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uMap2.value = t;
  }
  // ---- print on the floor: what each kind of room was for
  { const q = []; const put = (n, x, z, half, cell, k, up = [-FACE, -FACE]) => q.push([x, z, 1 / half, Math.atan2(-up[0], -up[1]), cell, k]); for (const n of floor.rooms) { if (n.type === 'boss') put(n, n.cx, n.cz, n.r * 0.5, 0, 0.9); if (n.type === 'lair') put(n, n.cx, n.cz, n.r * 0.44, n.act % 2 ? 3 : 1, 0.85); if (n.type === 'start') { const f = [Math.sin(floor.face), Math.cos(floor.face)]; put(n, n.cx + f[0] * 0.4, n.cz + f[1] * 0.4, 3.1, 2, 0.85); } if (n.type === 'den') put(n, n.cx, n.cz, 2.6, 3, 0.7); }
    for (let i = 0; i < ND; i++) { const d = q[i]; U.uDc.value[i].set(...(d ? d.slice(0, 4) : [0, 0, 0, 0])); U.uDr.value[i].set(...(d ? [d[4], d[5]] : [0, 0]), 0, 0); } }
  // ---- the ceiling: dropped tiles, stepping up over the rooms
  { const g = ctx.parts.ceiling.geometry, a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, ceilY(floor, S, a.getX(i), a.getZ(i))); a.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); }

  // ---- the tubes
  const fit = tube(), tubes = P.tubes, aOn = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, tubes.length)), 1); aOn.setUsage(THREE.DynamicDrawUsage); fit.setAttribute('aOn', aOn);
  const tubeM = material(ctx, { key: 'tube', hole: false, pars: 'varying float vOn;\n#ifdef attribute\nattribute float aOn;\n#endif', vertex: 'vOn = aOn;', glow: 'if (vL > 0.5) { diffuseColor.rgb *= 0.4; totalEmissiveRadiance += (vOn >= 0.0 ? vec3(0.78, 1.0, 0.88) : vec3(1.0, 0.10, 0.05)) * abs(vOn) * 7.0; gl = 0.0; } else totalEmissiveRadiance += diffuseColor.rgb * (vOn > 0.0 ? vec3(0.8, 1.0, 0.9) : vec3(1.0, 0.1, 0.05)) * abs(vOn) * 0.8;' });
  const tubeI = many(fit, tubeM, tubes.map(t => ({ x: t.x, y: t.y, z: t.z, rot: Math.atan2(t.ux, t.uz), rx: t.kind === 'dead' ? 0.32 : 0 })), 'tubes', { receive: false }); ground.push(tubeI);
  const near2 = [0, 1].map(() => { const l = new THREE.PointLight(0xcfffe4, 0, 12, 1.4); l.position.set(0, -50, 0); ctx.add(l); return l; });

  // ---- skylights and what falls through them
  { const k = new Kit(); for (const m of P.moons) { const c = Math.cos(m.rot), s = Math.sin(m.rot), g = new THREE.Matrix4().makeRotationY(m.rot).setPosition(m.x, m.y - 0.12, m.z); k.geo(new THREE.PlaneGeometry(m.half * 2, m.half * 2), '#7f9dff', { rot: [Math.PI / 2, 0, 0], group: g, m: [1, 0, 1.5], shade: 0 }); for (let i = 0; i <= 4; i++) k.box(0.14, 0.2, m.half * 2, -m.half + i * m.half / 2, -0.2, 0, '#1a2226', { group: g, b: 0 }); for (let i = 0; i <= 3; i++) k.box(m.half * 2, 0.2, 0.14, 0, -0.2, -m.half + i * m.half * 2 / 3, '#1a2226', { group: g, b: 0 }); }
    if (P.moons.length) ground.push(one(k.done(), main, 'skylights', { receive: false })); }
  const shaftM = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: 'attribute vec3 aS; varying vec3 vS; varying vec3 vW; void main(){ vS = aS; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vS, vW; uniform float uT, uK; float h(float p){ return fract(sin(p * 91.7) * 43758.5); } float n(float p){ float i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
      void main(){ float e = smoothstep(0.0, 0.16, vS.x) * smoothstep(1.0, 0.84, vS.x); float nr = smoothstep(2.0, 9.0, length(vW - cameraPosition)); if (isOrthographic) nr = 1.0; float s = 0.35 + 0.65 * n(vS.x * 9.0 + vS.z * 7.0 + uT * 0.05) * n(vS.x * 23.0 - uT * 0.08 + vS.z); float y = smoothstep(0.0, 0.25, vS.y) * mix(0.45, 1.0, vS.y); gl_FragColor = vec4(vec3(0.24, 0.40, 0.95) * e * s * y * uK * nr, 1.0); }` }));
  { const p = [], a = []; for (const m of P.moons) { const N = 5, c = Math.cos(m.rot), s = Math.sin(m.rot), W = (u, v, y) => { const f = 1; p.push(m.x + (u * c + v * s) * f - 0.16 * y, y, m.z + (-u * s + v * c) * f - 0.1 * y); }; const Y = m.y - 0.2, base = m.room.type === 'gulf' ? -4.7 : 0; for (let i = 0; i < N; i++) for (const turn of [0, 1]) { const o = (i / (N - 1) * 2 - 1) * m.half * 0.86; const q = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]; for (const [u, t] of q) { const y = t ? Y : base; turn ? W(o, u * m.half, y) : W(u * m.half, o, y); a.push(u * 0.5 + 0.5, t, i + turn * 5 + m.x); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(a, 3)); const o = one(g, shaftM, 'shafts', { receive: false, order: 5 }); o.frustumCulled = false; }

  // ---- neon. on[] is how bright each letter burns
  const signs = [], neonMat = () => { const on = { value: new Float32Array(48) }; return { on, m: material(ctx, { key: 'neon', params: { side: THREE.DoubleSide }, uniforms: { uOn: on }, pars: 'uniform float uOn[48];', glow: 'int li = int(vL + 0.5); float q = uOn[li]; if (li >= 20) { totalEmissiveRadiance += vec3(0.32, 0.018, 0.008) * uOn[li - 20] * 0.9; } else { totalEmissiveRadiance += vColor.rgb * gl * (q * 5.5 + 0.02); diffuseColor.rgb = mix(vec3(0.10, 0.06, 0.055), diffuseColor.rgb, 0.3); gl = 0.0; }' }) }; };
  const hang = (n, y, N, extra) => { const { on, m } = neonMat(), o = one(N.geometry, m, 'neon', { receive: false }); o.position.set(n.x, y, n.z); o.rotation.y = n.rot; const q = { ...n, y, o, on: on.value, N, x0: n.x, extra }; signs.push(q); return q; };
  { // the great sign, on its gantry in front of a wall of shutters
    const s = P.sign, N = neon(['GRAND', 'CLOSING'], 2.35, { r: 0.034, cols: ['#ff3a20', '#ff2414'] }), q = hang(s, s.y, N, 'boss'); s.N = N; const k = new Kit(), W = N.w / 2 + 1.1, H = N.h / 2 + 0.7, T = '#3a4448', g = new THREE.Matrix4().makeRotationY(s.rot).setPosition(s.x, s.y, s.z), o = { group: g, m: [0.4, 0.7, 0], n: 5 };
    for (const [y0, y1] of [[-H, -H + 0.5], [H - 0.5, H]]) { for (const y of [y0, y1]) k.bar([-W, y, -0.45], [W, y, -0.45], 0.05, T, o); const n = 26; for (let i = 0; i < n; i++) k.bar([-W + i / n * 2 * W, i % 2 ? y0 : y1, -0.45], [-W + (i + 1) / n * 2 * W, i % 2 ? y1 : y0, -0.45], 0.026, T, o); }
    for (const x of [-W, -W / 3, W / 3, W]) { for (const d of [-0.18, 0.18]) k.bar([x + d, -H, -0.45], [x + d, H, -0.45], 0.04, T, o); k.bar([x, H, -0.45], [x, 14 - s.y, -0.45], 0.025, T, o); for (let i = 0; i < 9; i++) k.bar([x - 0.18, -H + i / 9 * 2 * H, -0.45], [x + 0.18, -H + (i + 1) / 9 * 2 * H, -0.45], 0.02, T, o); }
    // bulbs run round the frame; a strip of red under it; two dead floodlights
    for (let i = 0; i < 64; i++) { const t = i / 64 * 4, sd = Math.floor(t), f = t - sd, x = sd === 0 ? -W + f * 2 * W : sd === 1 ? W : sd === 2 ? W - f * 2 * W : -W, y = sd === 0 ? H : sd === 1 ? H - f * 2 * H : sd === 2 ? -H : -H + f * 2 * H; k.geo(new THREE.SphereGeometry(0.095, 7, 5), '#ffd9a0', { at: [x, y, -0.35], group: g, letter: 1 + i, m: [0.3, 0, 1], shade: 0 }); }
    q.frame = one(k.done(), material(ctx, { key: 'frame', glow: 'if (vL > 0.5) { float c = fract(vL / 8.0 - uTimeC * 0.8); gl = 0.15 + 4.5 * smoothstep(0.75, 0.95, c) * step(0.16, caveHash(vec2(vL, 3.0))); }' }), 'gantry', { cast: false });
    q.gantry = q.frame; const bays = [[], []], a0 = Math.atan2(s.z - boss.cz, s.x - boss.cx), R0 = Math.hypot(s.x - boss.cx, s.z - boss.cz) + 2; for (let i = -3; i <= 3; i++) { const a = a0 + i * 3.3 / R0, ux = Math.cos(a), uz = Math.sin(a); let D = boss.r * 1.3; while (D > 4 && S(floor.rock, boss.cx + ux * D, boss.cz + uz * D) < 0.22) D -= 0.1; bays[Math.abs(i) % 2].push({ x: boss.cx + ux * D, z: boss.cz + uz * D, rot: Math.atan2(-ux, -uz), sy: 1 - Math.abs(i) * 0.055 }); }
    P.bays = [...bays[0], ...bays[1]]; const sm = material(ctx, { key: 'stage', wall: true, stick: 0.55, surface: 'srfw_paint_worn' }); many(bigShutter(9.2, 0.55), sm, bays[0], 'stage0', { cast: true }); many(bigShutter(8.6, 1.5), sm, bays[1], 'stage1', { cast: true });
    U.uSg.value[0].set(s.x, s.y, s.z, N.h / 2 + 1); U.uSg.value[1].set(-s.nz * -1, 0, -s.nx, N.w / 2 + 1); U.uSg.value[2].set(s.nx, 0, s.nz, 1); U.uSg.value[3].set(1, 0.10, 0.05, 0); U.uSgTex.value = keep(signSheet({ ...N, w: N.w + 2, h: N.h + 2 }));
  }
  for (const n of P.neon) { const N = n.kind === 'arrow' ? neon(['>'], 1.9, { col: '#ff2a18' }) : n.kind === 'sale' ? neon(['SALE'], 1.45, { col: '#ff2e1c' }) : n.kind === 'open' ? neon(['CLOSED'], 0.85, { col: '#ff3420' }) : n.kind === 'dead' ? neon(['RETURNS'], 0.52, { col: '#5dffc0' }) : neon(['LAST', 'AISLE'], 0.62, { col: '#ff3420' }); hang(n, Math.max(n.y, 3.5 + N.h * 0.3), N, n.kind); }

  // ---- mannequins' heads: they turn when you are not looking
  const heads = floor.props.filter(p => p.name.startsWith('mannequin')).map(p => ({ x: p.x, z: p.z, s: p.s, base: p.rot, yaw: p.rot, y: 1.6 * p.s, tilt: 0 })), headI = many(head(), main, heads.map(h => ({ ...h, rot: h.base })), 'heads', { cast: true });
  // ---- goods still on a shelf
  { const at = floor.props.filter(p => p.name === 'gondola' && p.v % 5 < 2).map(p => ({ x: p.x, z: p.z, rot: p.rot + (p.v % 2) * Math.PI, y: 0 })); const mt = material(ctx, { key: 'goods', vertex: 'transformed.y *= mix(1.0, 0.6, uCut);' }); [0, 1].forEach(i => many(MODELS._leftovers(i + 3), mt, at.filter((_, j) => j % 2 === i), 'goods' + i, {})); }

  // ---- along the walls: a pier at every bay, and banners. The run along the wall is the same one the wall's own mesh counts.
  const out = ctx.fill(k => floor.rock[k]), piers = [], bans = [];
  for (const run of ctx.runs(out)) { let along = 0; const n = run.v.length; for (let i = 1; i < n + (run.closed ? 1 : 0); i++) { const a = run.v[i - 1], b = run.v[i % n], x0 = out.pos[a * 2], z0 = out.pos[a * 2 + 1], x1 = out.pos[b * 2], z1 = out.pos[b * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0); const q = Math.ceil(along / BAY - 1e-6) * BAY; if (q < along + L) { const t = (q - along) / (L || 1), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, [gx, gz] = gradient(floor, floor.rock, x, z, 0.6); if (gx || gz) piers.push({ x: x + gx * 0.02, z: z + gz * 0.02, rot: Math.atan2(gx, gz), gx, gz }); } along += L; } }
  { const k = new Kit(); k.box(0.62, 0.34, 0.34, 0, 0, 0.0, '#3b4649', { m: [0.5, 0.2, 0], b: 0.03 }); k.box(0.5, 3.1, 0.24, 0, 0.34, 0, '#8b9895', { m: [0.55, 0.05, 0], b: 0.03, shade: 0.35 }); k.box(0.3, 2.7, 0.03, 0, 0.55, 0.125, '#66736f', { m: [0.6, 0, 0], b: 0.01, shade: 0.35 }); k.box(0.64, 0.2, 0.36, 0, 3.4, 0, '#5a6769', { m: [0.45, 0.3, 0], b: 0.03 }); k.box(0.56, 0.98, 0.5, 0, 3.6, 0, '#4a5658', { m: [0.5, 0.2, 0], b: 0.03 }); ctx.instances('pier', [{ geometry: keep(k.done()), material: material(ctx, { key: 'pier', wall: true, hole: false, stick: 1.05, surface: 'srfw_paint_worn' }) }], piers, { cast: false }); }
  { const busy = floor.props.filter(p => p.name === 'wallshelf' || p.name === 'pallet'); for (const p of piers) if (r() < 0.36 && S(floor.rock, p.x + p.gx * 1.2, p.z + p.gz * 1.2) > 0.9 && !bans.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 7) && !busy.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 1.3) && !signs.some(s => Math.hypot(s.x - p.x, s.z - p.z) < 5)) bans.push({ ...p, x: p.x + p.gx * 0.36, z: p.z + p.gz * 0.36, cell: r.int(0, 7) });
    const by = new Map(); for (const b of bans) (by.get(b.cell) || by.set(b.cell, []).get(b.cell)).push(b); const M = ctx.gcCloth = material(ctx, { key: 'cloth', wall: true, hole: false, params: { side: THREE.DoubleSide }, vertex: 'float bw = (4.2 - position.y) * 0.03; transformed.z += sin(uTimeC * 0.9 + position.y * 1.7 + position.x * 1.4 + instanceMatrix[3].x) * bw;' });
    for (const [c, items] of by) { const k = new Kit(), g = new THREE.PlaneGeometry(1.05, 3.3, 3, 10); k.geo(g, '#a8120a', { at: [0, 2.5, 0], cell: tallC(c), m: [0.85, 0, 0.05], shade: 0.35 }); k.bar([-0.6, 4.18, 0], [0.6, 4.18, 0], 0.028, '#8a9698', { m: [0.3, 0.8, 0] }); many(k.done(), M, items, 'banner' + c, { cast: false }); } }

  // ---- hung over the middle of the rooms, for those who walk among it: aisle numbers, long banners, half-lowered shutters
  { const k = new Kit(); let n = 1; for (const m of floor.rooms) { const top = TALL[m.type], c = Math.cos(m.dir || 0), s = Math.sin(m.dir || 0); if (m.type === 'den' || m.type === 'lair' || m.type === 'start') for (const [u, v] of [[-0.35, 0.36], [0.4, -0.32]]) { const x = m.cx + (u * c - v * s) * m.r, z = m.cz + (u * s + v * c) * m.r; if (S(floor.rock, x, z) < 1.6 || signs.some(q => Math.hypot(q.x - x, q.z - z) < 6)) continue; const g = new THREE.Matrix4().makeRotationY(Math.atan2(c, s) + (n % 3 - 1) * 0.06).setPosition(x, 3.6, z), o = { group: g }; k.box(2.0, 0.86, 0.09, 0, 0, 0, '#93100a', { ...o, b: 0.02, shade: 0.2, m: [0.5, 0, 0.05] }); for (const q of [1, -1]) k.card(1.9, 0.8, 0, 0.43, q * 0.055, '#93100a', wide([15, 12, 11, 13, 14, 10][n % 6]), { ...o, rot: [0, q > 0 ? 0 : Math.PI, 0], m: [0.5, 0, 0.06] }); for (const q of [-0.9, 0.9]) k.bar([q, 0.86, 0], [q, top - 3.6, 0], 0.008, '#59666a', { ...o, n: 4 }); n++; }
      if (m.type === 'boss' || m.type === 'gulf') for (let i = 0; i < (m.type === 'boss' ? 7 : 5); i++) { const a = i / 7 * TAU + 0.4, d = m.r * (m.type === 'boss' ? 0.72 : 0.62), x = m.cx + Math.cos(a) * d, z = m.cz + Math.sin(a) * d; if (S(floor.rock, x, z) < 1) continue; const g = new THREE.Matrix4().makeRotationY(Math.PI / 2 - a + Math.PI).setPosition(x, top - 2.9, z); for (const q of [0, Math.PI]) k.geo(new THREE.PlaneGeometry(1.7, 5.4, 1, 6), '#a8120a', { cell: tallC((i * 3) % 8), group: g, rot: [0, q, 0], m: [0.85, 0, 0.06], shade: 0.4 }); } }
    // where an aisle opens into a room: a shutter that stopped on its way down
    for (const l of floor.links) for (const [e, d] of [[l.a, 1], [l.b, -1]]) { const m = floor.rooms[e], pts = d > 0 ? l.pts : [...l.pts].reverse(); let hit = null; for (let i = 1; i < pts.length && !hit; i++) for (let t = 0; t <= 1; t += 0.05) { const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; if (Math.hypot(x - m.cx, z - m.cz) > m.r + 1.1) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); hit = [x, z, (pts[i][0] - pts[i - 1][0]) / L, (pts[i][1] - pts[i - 1][1]) / L]; break; } }
      if (!hit) continue; const [x, z, ux, uz] = hit; if (S(floor.pit, x, z) < 1) continue; let hw = 0; while (hw < 6 && S(floor.rock, x - uz * hw, z + ux * hw) > 0.1) hw += 0.25; let hv = 0; while (hv < 6 && S(floor.rock, x + uz * hv, z - ux * hv) > 0.1) hv += 0.25; if (hw + hv > 9) continue; const w = hw + hv + 0.5, cx = x - uz * (hw - hv) / 2, cz = z + ux * (hw - hv) / 2, g = new THREE.Matrix4().makeRotationY(Math.atan2(ux, uz)).setPosition(cx, 0, cz), o = { group: g };
      k.box(w, 0.6, 0.5, 0, 3.95, 0, '#38444a', { ...o, m: [0.5, 0.3, 0], b: 0.03 }); const drop = 3.2 + r() * 0.4, N = Math.round((3.95 - drop) / 0.1); for (let i = 0; i < N; i++) k.box(w - 0.2, 0.092, 0.05, 0, drop + i * 0.1, i % 2 * 0.012, '#7c8a88', { ...o, m: [0.45, 0.4, 0], shade: 0.5, b: 0 }); k.box(w - 0.2, 0.09, 0.09, 0, drop - 0.06, 0, '#c4261a', { ...o, m: [0.4, 0, 0.35], b: 0 }); for (const q of [1, -1]) k.card(1.7, 0.5, 0, 4.25, q * 0.262, '#101416', wide([10, 12, 13, 14][(l.a + l.b + (q > 0 ? 1 : 0)) % 4]), { ...o, rot: [0, q > 0 ? 0 : Math.PI, 0], m: [0.4, 0, 0.9] }); }
    ground.push(one(k.done(), material(ctx, { key: 'hung', hole: false, glow: 'if (vM.w > 0.5) gl *= gInk * 1.6 + 0.3;' }), 'hung', { receive: false })); }

  // ---- the atrium: a glass rail round the pit, an escalator down, and what waits at the bottom
  const crowd = []; LOW.value = new THREE.Vector4(0, 0, 0, 0);
  if (floor.pitKind) {
    const n = floor.rooms.find(q => q.type === 'gulf'), rim = ctx.fill(k => Math.min(floor.pit[k], floor.rock[k] + 0.6)), k = new Kit(), gl = new Kit(); LOW.value.set(n.cx, n.cz, 0, 0);
    const c = Math.cos(n.dir), s = Math.sin(n.dir), half = n.gulf.half, W = (u, v) => [n.cx + u * c - v * s, n.cz + u * s + v * c], L = 7.8, e = W(-half * 0.45, -n.r * 0.42 + 3.2), eg = new THREE.Matrix4().makeRotationY(-(n.dir + Math.PI / 2)).setPosition(e[0], -0.02, e[1]);
    const off = (x, z) => !floor.bridges.some(b => { const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], t = clamp(((x - b.a[0]) * dx + (z - b.a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - b.a[0] - dx * t, z - b.a[1] - dz * t) < b.w / 2 + 0.25; });
    for (const run of ctx.runs(rim)) { const m = run.v.length; let last = null, acc = 9; for (let i = 0; i < m + (run.closed ? 1 : 0); i++) { const v = run.v[i % m], x = rim.pos[v * 2], z = rim.pos[v * 2 + 1]; if (S(floor.pit, x, z) > 0.4 || S(floor.rock, x, z) < 0.05 || !off(x, z)) { last = null; continue; } if (!last) { last = [x, z]; continue; } const d = Math.hypot(x - last[0], z - last[1]); if (d < 1.15) continue; const a = -Math.atan2(z - last[1], x - last[0]), g = new THREE.Matrix4().makeRotationY(a).setPosition((x + last[0]) / 2, 0, (z + last[1]) / 2), o = { group: g };
      k.box(d + 0.03, 0.06, 0.08, 0, 0.98, 0, '#b4c0bf', { ...o, m: [0.25, 0.85, 0], b: 0.015, shade: 0 }); k.box(d + 0.03, 0.14, 0.12, 0, 0, 0, '#5a676a', { ...o, m: [0.4, 0.6, 0], b: 0.015 }); k.box(0.05, 0.98, 0.07, -d / 2, 0, 0, '#8a9798', { ...o, m: [0.3, 0.8, 0], b: 0 }); if (r() > 0.16) gl.box(d - 0.08, 0.8, 0.018, 0, 0.16, 0, '#ffffff', { ...o, shade: 0, b: 0 }); k.box(d, 0.02, 0.03, 0, 0.145, 0.03, '#8fffd8', { ...o, m: [0.4, 0, 0.7], shade: 0, b: 0 }); last = [x, z]; } }
    const esc = escalator(L, 4.7); for (const [i, o2] of [[0, 0], [1, 1.75]]) { const g = eg.clone().multiply(new THREE.Matrix4().setPosition(0, 0, i ? 1.75 : 0)); const q = one(esc, main, 'escalator'); q.applyMatrix4(g); }
    ctx.gcSteps = { g: eg, L };
    const f = W(half * 0.25, 0); one(fountain(), ctx.gcStone ||= material(ctx, { key: 'stone', stick: 0.35, surface: 'srfw_stone_smooth' }), 'lowfountain').position.set(f[0], -4.8, f[1]);
    for (let i = 0; i < (low ? 24 : 46); i++) { const a = r() * TAU, d = 3 + r() * 6.5, x = f[0] + Math.cos(a) * d, z = f[1] + Math.sin(a) * d; if (S(floor.pit, x, z) > -0.8 || S(floor.rock, x, z) < 0.6 || crowd.some(q => Math.hypot(q.x - x, q.z - z) < 0.75)) continue; crowd.push({ x, z, y: -4.8, rot: Math.atan2(n.cx - x, n.cz - z) + (r() - 0.5) * 0.6, s: 1.05 }); }
    many(MODELS._mannequin('a'), main, crowd, 'crowd'); one(k.done(), main, 'rail', { cast: false }); one(gl.done(), glass(ctx), 'glass', { order: 3, receive: false });
  }
  const crowdHeads = many(head(), main, crowd.map(q => ({ ...q, y: q.y + 1.6 * q.s, rx: -0.7 })), 'crowdheads');
  // the moving stairs, still running
  const stepN = 22, stepM = ctx.gcSteps ? many(step(), main, Array.from({ length: stepN * 2 }, () => ({ x: 0, y: -50, z: 0 })), 'stairs') : null;

  // ---- receipts, coming down for ever
  const papers = low ? 26 : 60, paperG = new THREE.PlaneGeometry(0.11, 0.24, 1, 3), paperA = new Float32Array(papers * 4); for (let i = 0; i < papers * 4; i++) paperA[i] = r(); paperG.setAttribute('aR', new THREE.InstancedBufferAttribute(paperA, 4));
  const paperM = keep(ctx.lit(new THREE.MeshStandardMaterial({ color: '#b9b6a8', roughness: 0.9, side: THREE.DoubleSide }), { key: 'gcpaper', uniforms: gcU, pars: PARS + '\n#ifdef attribute\nattribute vec4 aR;\n#endif', vertex: `float pt = aR.y * 9.0 + uTimeC * (0.42 + aR.z * 0.3), ph = 5.4 - mod(pt, 5.4); float pa = uTimeC * (0.8 + aR.w * 1.4) + aR.x * 40.0; if (ph < 0.02) ph = 0.02; vec2 pc = vec2(aR.x, aR.z) * 26.0; pc = mod(pc - uHero.xy + 13.0, 26.0) - 13.0 + uHero.xy; vec3 lp = transformed; lp.z += sin(lp.y * 14.0 + pa) * 0.02; float cx = cos(pa), sx = sin(pa); lp = vec3(lp.x, lp.y * cx - lp.z * sx, lp.y * sx + lp.z * cx); lp = vec3(lp.x * cos(aR.w * 6.3), lp.y, lp.z) + vec3(-lp.z * sin(aR.w * 6.3), 0.0, lp.x * sin(aR.w * 6.3)); transformed = lp * step(0.15, caveField(pc).r) + vec3(pc.x + sin(pa * 0.7) * 0.35, ph, pc.y + cos(pa * 0.6) * 0.3);`, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, caveN);' }));
  const paper = new THREE.InstancedMesh(keep(paperG), paperM, papers); { const I = new THREE.Matrix4(); for (let i = 0; i < papers; i++) paper.setMatrixAt(i, I); } paper.frustumCulled = false; paper.name = 'gc-receipts'; ctx.add(paper);

  // ------------------------------------------------------------ every frame
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), O = new V3(), Sc = new V3(), fr = new THREE.Frustum(), PM = new THREE.Matrix4(), pt = new V3(), A = new V3(), last = { x: 1e9, z: 0, dx: 0, dz: 1 };
  const flick = (t, s) => { const q = Math.sin(t * 31 + s * 7) * Math.sin(t * 47.3 + s * 3) * Math.sin(t * 13.1 + s); return q > -0.12 ? 1 : 0.12; };
  // GRAND CLOSING loses its C, then itself: what each act of the failing leaves burning (letters 0-4, 5-11)
  const ALL = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], SHOW = [[ALL, 7], [[1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1], 6], [[0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1], 4], [[0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], 3], [[0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0], 3], [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 1.2]], SUM = SHOW.reduce((a, q) => a + q[1], 0);
  return {
    update(dt, { hero, camera, time, above }) {
      const hx = hero ? hero.x : 0, hz = hero ? hero.z : 0, mv = Math.hypot(hx - last.x, hz - last.z), jump = mv > 6; if (mv > 0.02 && !jump) { last.dx += ((hx - last.x) / mv - last.dx) * 0.15; last.dz += ((hz - last.z) / mv - last.dz) * 0.15; } last.x = hx; last.z = hz;
      for (const g of ground) g.visible = !above; U.uTall.value = above ? 1.65 : 2.6; shaftM.uniforms.uT.value = time; shaftM.uniforms.uK.value = above ? 0.10 : 0.17;
      // tubes strike ahead of you and die behind
      const act = [];
      tubes.forEach((t, i) => { const dx = t.x - hx, dz = t.z - hz, d = Math.hypot(dx, dz), ahead = d > 0.1 ? (dx * last.dx + dz * last.dz) / d : 0, want = t.kind !== 'dead' && d < 11.5 + ahead * 3; if (jump) { t.t = 9; t.lit = want; } else if (want !== t.lit) { t.lit = want; t.t = 0; } t.t += dt; const u = t.t; let v = t.lit ? (u < 0.85 ? (Math.sin(u * 38 + t.seed) > 0.25 ? 0.25 + u * 0.6 : 0.03) : 1) : (u < 0.5 ? (Math.sin(u * 55 + t.seed) > -0.2 ? 0.7 - u : 0) : 0.0); if (t.kind === 'bad' && t.lit) v *= flick(time, t.seed); if (t.kind === 'red') v *= -0.9; t.on = v; aOn.array[i] = v; if (Math.abs(v) > 0.01) act.push({ t, d }); });
      aOn.needsUpdate = true; act.sort((a, b) => a.d - b.d); for (let i = 0; i < NT; i++) { const q = act[i]; if (!q) { U.uTb.value[i].w = 0; continue; } const f = smooth(19, 13, q.d); U.uTb.value[i].set(q.t.x, q.t.y, q.t.z, q.t.on * f || 0); U.uTd.value[i].set(q.t.ux, q.t.uz, 0, 0); }
      near2.forEach((l, i) => { const q = act[i]; if (!q) { l.intensity = 0; return; } l.position.set(q.t.x, Math.min(q.t.y, 4.4), q.t.z); l.color.set(q.t.on < 0 ? '#ff3a28' : '#d4ffe6'); l.intensity = Math.abs(q.t.on) * 7; });
      const nm = P.moons.map(m => [m, Math.hypot(m.x - hx, m.z - hz)]).sort((a, b) => a[1] - b[1]); for (let i = 0; i < NM; i++) { const q = nm[i]?.[0]; if (!q) { U.uMn.value[i].z = 0; continue; } U.uMn.value[i].set(q.x, q.z, q.half, q.rot); U.uMh.value[i].set(q.y, q.I, 0, 0); }
      // neon
      const ns = []; for (const s of signs) { const d = Math.hypot(s.x - hx, s.z - hz); let sum = 0; const n = s.N.cells.length; if (s.extra === 'boss') { let t = time % SUM, k = 0; while (t > SHOW[k][1]) { t -= SHOW[k][1]; k++; } const now = SHOW[k][0], was = SHOW[(k + SHOW.length - 1) % SHOW.length][0]; for (let i = 0; i < n; i++) { const v = now[i] === was[i] || t > 0.9 ? now[i] : (Math.sin(t * 43 + i * 5) > 0 ? 0.9 : 0.08); s.on[i] = v * (0.94 + 0.06 * Math.sin(time * 60 + i)); sum += s.on[i]; U.uSgOn.value[i] = s.on[i]; } }
        else for (let i = 0; i < n; i++) { const bad = (i * 7 + Math.round(s.x)) % 4 === 0; s.on[i] = (bad ? flick(time * 0.6, i + s.x) : 1) * (s.extra === 'arrow' ? 0.35 + 0.65 * (Math.sin(time * 3) * 0.5 + 0.5) : 1); sum += s.on[i]; } ns.push({ s, d, k: sum / n }); }
      ns.sort((a, b) => a.d - b.d); for (let i = 0; i < NN; i++) { const q = ns[i]; if (!q || q.d > 38) { U.uNe.value[i].w = 0; continue; } const b = q.s.extra === 'boss', g = q.s.extra === 'dead'; U.uNe.value[i].set(q.s.x + q.s.nx * 0.8, q.s.y - (b ? 1.5 : 0), q.s.z + q.s.nz * 0.8, b ? 26 : 11); const I = q.k * (b ? 3.0 : 1.5); U.uNc.value[i].set((g ? 0.25 : 1) * I, (g ? 1 : 0.07) * I, (g ? 0.7 : 0.03) * I, 0); }
      // heads: only while nobody sees it (from above: only while you walk away)
      PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(PM); let turned = false;
      heads.forEach((h, i) => { const dx = hx - h.x, dz = hz - h.z, d = Math.hypot(dx, dz); if (d > 22) return; const seen = above ? (dx * last.dx + dz * last.dz) < 0.2 * d : fr.containsPoint(pt.set(h.x, h.y, h.z)); if (seen && !jump) return; let a = Math.atan2(dx, dz) - h.base; a = Math.atan2(Math.sin(a), Math.cos(a)); const want = h.base + clamp(a, -2.4, 2.4), q = Math.atan2(Math.sin(want - h.yaw), Math.cos(want - h.yaw)); if (Math.abs(q) < 0.01) return; h.yaw += q * (jump ? 1 : Math.min(1, dt * (above ? 2.2 : 9))); headI.setMatrixAt(i, M.compose(O.set(h.x, h.y, h.z), Q.setFromEuler(E.set(0, h.yaw, 0)), Sc.setScalar(h.s))); turned = true; }); if (turned) headI.instanceMatrix.needsUpdate = true;
      if (stepM) { const { g, L } = ctx.gcSteps, n = floor.rooms.find(q => q.type === 'gulf'); stepM.visible = Math.hypot(n.cx - hx, n.cz - hz) < 34; if (stepM.visible) { for (let k = 0; k < 2; k++) for (let j = 0; j < stepN; j++) { const t = ((j + (k ? 1 - time * 0.9 % 1 : time * 0.9 % 1)) / stepN); M.makeTranslation(t * L, -t * 4.7 + 0.12, k * 1.75).premultiply(g); stepM.setMatrixAt(k * stepN + j, M); } stepM.instanceMatrix.needsUpdate = true; } }
    },
    dispose() { U.uAtlas.value = U.uPrint.value = U.uMap2.value = U.uSgTex.value = null; U.uSg.value[2].w = 0; },
  };
}
