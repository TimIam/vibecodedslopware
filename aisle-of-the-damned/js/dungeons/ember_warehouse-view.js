// How The Ember Warehouse looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
//
// The idea: the building fell into the mountain and nobody clocked out. Its walls are real pallet racks (they stand in a
// recess of the rock line, so what you see is what you bump into), broken by basalt columns where the cavern shows and by
// melted metal pouring through. Cold blue-grey steel and cold work lights against lava, never one orange soup.
//
//   plan(floor)     walks every wall once and says what stands there, bay by bay: rack | basalt | panel | dock | fall | furnace
//   E_GLSL          the lava, the ember ramp and the cracks, shared by the ground, the walls, the slag and the furnace
//   build(ctx)      racks, bridges' lava, falls, conveyors, crane, furnace, flames, sparks
// The meshes themselves are made in ember_warehouse-kit.js.
import { fill, runs, noise3 } from '../cave-view.js';
import { sample, gradient, ceilingAt } from '../cave.js';
import { rng } from '../rng.js';
import * as K from './ember_warehouse-kit.js';
import { B, C } from './ember_warehouse-kit.js';

const LEVEL = -1.15, BAY = 2.5, SLOPE = 1.263;          // where the lava lies; a bay of wall; metres on the ground behind which one metre of height hides (the classic camera's pitch)
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const DEPTH = { rack: 1.12, basalt: 0.75, panel: 0.2, dock: 1.15, fall: 0.3, furnace: 2.4, plain: 0 };

const E_GLSL = /* glsl */`
  vec2 eH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  vec3 eVor(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = eH2(i + g), r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b) - sqrt(a), id); }
  // heat 0..1 -> dull red, orange, yellow-white
  vec3 emberRamp(float h) { h = clamp(h, 0.0, 1.0); return vec3(0.85, 0.045, 0.004) * smoothstep(0.0, 0.42, h) + vec3(1.35, 0.36, 0.02) * smoothstep(0.3, 0.75, h) + vec3(0.6, 0.72, 0.2) * smoothstep(0.7, 1.0, h); }
  float lavaHeat(vec2 p, float t) {
    vec2 q = p * 0.3, w = vec2(caveNoise(q + vec2(t * 0.05, 3.1)), caveNoise(q + vec2(7.3, -t * 0.04))); p += (w - 0.5) * 3.4 + vec2(t * 0.10, t * 0.06);
    vec3 v = eVor(p * 0.62), v2 = eVor(p * 1.9 + 4.0); float n = caveNoise(p * 2.3), hot = smoothstep(0.54, 1.0, caveNoise(q * 1.3 - t * 0.03) * 0.8 + n * 0.3);
    float seam = smoothstep(0.17 + hot * 0.25, 0.0, v.y) * (0.72 + 0.28 * n) + smoothstep(0.1, 0.0, v2.y) * 0.3 * (0.3 + hot);
    return clamp(max(seam, hot * (0.5 + 0.34 * n)), 0.0, 1.0); }`;
const FADE = /* glsl */`
  if (uCut > 0.02 && vCave.y > 1.3) { vec2 fg = vCave.xz - uCam * vCave.y * ${SLOPE.toFixed(3)} - uHero.xy; float fu = dot(fg, -uCam), fs = length(fg + uCam * clamp(fu, 0.0, 2.3)), nearer = smoothstep(-0.2, 0.6, dot(vCave.xz - uHero.xy, uCam));
    float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dn < uCut * nearer * smoothstep(2.6, 1.2, fs) * 0.86) discard; }`;
const NEAR = 'if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(1.2, 3.4, distance(vCave, cameraPosition))) discard;';

// ------------------------------------------------------------------ what stands along the walls
const PLANS = new WeakMap();
export function plan(floor) {
  let P = PLANS.get(floor); if (P) return P; PLANS.set(floor, P = { bays: [], runs: [], depth: new Map(), falls: [], docks: [], furnace: null, belts: [], pools: [] });
  const { rock, pit } = floor, o = fill(floor, k => rock[k]), N = noise3((floor.seed * 7 + 3) | 0), r = rng((floor.seed * 29 + 11) | 0), lava = floor.pitKind ? (x, z) => sample(floor, pit, x, z) : () => 9;
  const inRoom = (x, z) => { let best = null, bd = 1; for (const n of floor.rooms) { const d = Math.hypot(x - n.cx, z - n.cz) / (n.r + 1.5); if (d < bd) { bd = d; best = n; } } return best; };
  const list = runs(o).map(run => {
    const n = run.v.length, m = n + (run.closed ? 1 : 0), pt = [], nm = [], len = [0];
    for (let i = 0; i < m; i++) { const v = run.v[i % n], x = o.pos[v * 2], z = o.pos[v * 2 + 1]; let g = gradient(floor, rock, x, z, 0.6); if (!g[0] && !g[1]) g = [1, 0]; pt.push([x, z]); nm.push(g); if (i) len.push(len[i - 1] + Math.hypot(x - pt[i - 1][0], z - pt[i - 1][1])); }
    return { pt, nm, len, total: len[m - 1] };
  });
  // the furnace: a straight stretch of the boss room's wall that looks at the camera, away from the door
  const boss = floor.rooms.at(-1), doors = floor.links.filter(l => l.b === boss.i || l.a === boss.i).map(l => l.pts[Math.max(0, l.pts.length - 2)]); let best = -9;
  for (const R of list) for (let i = 0; i < R.pt.length; i++) {
    const [x, z] = R.pt[i], [nx, nz] = R.nm[i]; if (Math.hypot(x - boss.cx, z - boss.cz) > boss.r + 1) continue; const at = d => { let j = i; while (j > 0 && j < R.pt.length - 1 && Math.abs(R.len[j] - R.len[i]) < Math.abs(d)) j += Math.sign(d); return j; };
    const a = R.pt[at(-5)], b = R.pt[at(5)], bow = Math.abs((a[0] - x) * nx + (a[1] - z) * nz) + Math.abs((b[0] - x) * nx + (b[1] - z) * nz), door = Math.min(99, ...doors.map(p => Math.hypot(p[0] - x, p[1] - z)));
    const s = (nx * 0.62 + nz * 0.78) * 1.6 - bow * 0.5 - Math.max(0, 11 - door) * 0.35 - Math.max(0, 7 - Math.hypot(floor.exit[0] - x, floor.exit[1] - z)) * 0.2 - Math.max(0, lava(x + nx * 1.2, z + nz * 1.2)) * 0.6; if (s > best) { best = s; P.furnace = { x, z, nx, nz, rot: Math.atan2(nx, nz), room: boss.i }; }
  }
  const F = P.furnace, start = floor.rooms[0]; let lastFall = [], docks = 0;
  for (const R of list) {
    const n = Math.max(1, Math.round(R.total / BAY)), L = R.total / n; R.kinds = []; let j = 0;
    const at = s => { while (j < R.len.length - 2 && R.len[j + 1] < s) j++; const t = clamp((s - R.len[j]) / ((R.len[j + 1] - R.len[j]) || 1), 0, 1), p = R.pt[j], q = R.pt[j + 1] || p, a = R.nm[j], b = R.nm[j + 1] || a; let nx = a[0] + (b[0] - a[0]) * t, nz = a[1] + (b[1] - a[1]) * t; const l = Math.hypot(nx, nz) || 1; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, nx / l, nz / l]; };
    let prev = at(0); for (let i = 0; i < n; i++) {
      const mid = at((i + 0.5) * L), next = at((i + 1) * L), dx = next[0] - prev[0], dz = next[1] - prev[1], ch = Math.hypot(dx, dz), cx = (prev[0] + next[0]) / 2, cz = (prev[1] + next[1]) / 2; let nx = -dz / ch, nz = dx / ch; if (nx * mid[2] + nz * mid[3] < 0) { nx = -nx; nz = -nz; }
      const bow = Math.hypot(mid[0] - cx, mid[1] - cz), turn = prev[2] * next[2] + prev[3] * next[3], straight = ch > 2.1 && bow < 0.34 && turn > 0.72, deep = d => sample(floor, rock, cx - nx * d, cz - nz * d) < -d * 0.82, hot = lava(mid[0] + nx * 0.8, mid[1] + nz * 0.8) < 0, room = inRoom(cx, cz), zone = N(cx / 12, 1.5, cz / 12);
      let kind = 'plain';
      if (F && Math.hypot(cx - F.x, cz - F.z) < 7 && nx * F.nx + nz * F.nz > 0.5) kind = 'furnace';
      else if (straight && hot && deep(1.2) && !lastFall.some(f => Math.hypot(f[0] - cx, f[1] - cz) < (room?.type === 'boss' ? 9 : 7)) && !(F && Math.hypot(cx - F.x, cz - F.z) < 10.5)) { kind = 'fall'; lastFall.push([cx, cz]); }
      else if (straight && room === start && docks < 3 && nx * 0.7 + nz * 0.7 > 0.25 && deep(1.3)) { kind = 'dock'; docks++; }
      else if (deep(1.3) && straight && zone < 0.13) kind = r() < 0.1 ? 'panel' : 'rack';
      else if (deep(1.0) && ch > 1.7) kind = zone < 0.13 && straight ? 'panel' : 'basalt';
      else if (straight && deep(0.5)) kind = 'panel';
      const bay = { kind, x: cx, z: cz, nx, nz, rot: Math.atan2(nx, nz), sx: ch / BAY, hot, room, v: r.int(0, 999), run: R, i }; P.bays.push(bay); R.kinds.push(kind); if (kind === 'fall') P.falls.push(bay); if (kind === 'dock') P.docks.push(bay); prev = next;
    }
    R.pt.forEach(([x, z], i) => { const kind = R.kinds[Math.min(n - 1, Math.floor(R.len[i] / L))]; P.depth.set(x.toFixed(3) + ',' + z.toFixed(3), kind); });
  }
  // conveyors: out from the wall over the lava as far as it reaches, clear of the bridges
  for (const b of P.bays) {
    if (!b.hot || b.kind === 'fall' || b.kind === 'furnace' || b.room?.type === 'boss' || P.belts.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 6)) continue; let L = 0;
    for (let d = 0.5; d < 9; d += 0.25) { const x = b.x + b.nx * d, z = b.z + b.nz * d; if (lava(x, z) > -0.75 || sample(floor, rock, x, z) < 0.3 || floor.bridges.some(q => { const ax = q.b[0] - q.a[0], az = q.b[1] - q.a[1], t = clamp(((x - q.a[0]) * ax + (z - q.a[1]) * az) / (ax * ax + az * az), 0, 1); return Math.hypot(x - q.a[0] - ax * t, z - q.a[1] - az * t) < q.w / 2 + 1.1; })) { if (d > 1.2) break; else continue; } L = d; }
    if (L > 2.4) P.belts.push({ x: b.x, z: b.z, nx: b.nx, nz: b.nz, rot: b.rot, L: Math.min(L, 6.5), v: b.v });
  }
  // where the lava lies, a point every few metres: it lights the cave, and sparks rise from it
  if (floor.pitKind) for (let j = 2; j < floor.h - 2; j += 2) for (let i = 2; i < floor.w - 2; i += 2) { const k = j * floor.w + i; if (pit[k] < -0.35 && rock[k] > -0.2) P.pools.push([floor.ox + i * 0.5, floor.oz + j * 0.5, -pit[k]]); }
  P.list = list; return P;
}
const GLOW = { crucible: 1.0, ingots: 0.6, pyre: 1.9, kiln: 1.4 };        // props that light what is near them
const STAGE = { uStage: { value: { x: 0, y: 0, z: 1 } } };
const kindAt = (x, z) => NOW?.depth.get(x.toFixed(3) + ',' + z.toFixed(3)) || 'plain';
let NOW = null, NZ = null;                              // the plan of the floor being built (extraLights runs first, the wall's profile after it)

// ------------------------------------------------------------------ materials
const GLSL_IN = (cut, more = '') => `${E_GLSL}\n#ifdef attribute\n attribute float aE; ${cut ? 'attribute vec2 aW;' : ''}\n#endif\n varying float vE; ${more}`;
const SINK = `{ float H = mix(99.0, uLow * 4.2, uCut * smoothstep(0.3, -0.25, dot(aW, uCam))); if (transformed.y > H) transformed.y = H + (transformed.y - H) * 0.01; }`;
// mode: 'hang' melts away right in front of the lens, 'wall' sinks with the wall it stands in (aW), 'tall' melts away where it hides the hero, '' neither
function mats(ctx) {
  const make = (name, surface, mode, o, m) => ctx.material({ surface: 'srfw_' + surface, key: 'ew_' + name + mode, pars: GLSL_IN(mode === 'wall'), vertex: 'vE = aE;' + (mode === 'wall' ? SINK : ''), fragment: mode === 'tall' ? FADE : mode === 'hang' ? NEAR : '', ...o }, m);
  const bounce = 'float under = 1.0 - smoothstep(-1.0, 1.6, caveField(vCave.xz).g); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.5, 0.36, 0.05) * under * smoothstep(4.0, -1.0, vCave.y) * (0.45 + 0.55 * smoothstep(0.5, -0.8, caveN.y));';
  const steel = { emissive: 'if (vE > 0.001) { float fl = 0.88 + 0.12 * sin(uTimeC * 2.1 + vCave.x * 1.7 + vCave.y * 2.3 + vCave.z); diffuseColor.rgb *= 1.0 - 0.75 * smoothstep(0.1, 0.6, vE); totalEmissiveRadiance += emberRamp(vE * fl * (0.8 + 0.2 * srfCol.g)) * 1.15; } roughnessFactor = max(roughnessFactor * 0.9, 0.34);', light: bounce };
  const wood = { emissive: /* glsl */`{ vec2 wp = vec2(vCave.x + vCave.z * 0.6, vCave.y * 1.4 - vCave.z * 0.5); float region = caveNoise(vCave.xz * 0.23 + 3.7), n = caveNoise(wp * 1.6) * 0.65 + caveNoise(wp * 5.1) * 0.35, th = mix(0.1, 0.56, smoothstep(0.42, 0.85, region)), fr = n - th;
      diffuseColor.rgb = mix(vec3(0.012, 0.010, 0.011), diffuseColor.rgb, smoothstep(-0.02, 0.16, fr));
      float br = 0.55 + 0.45 * sin(uTimeC * 1.3 + n * 21.0 + vCave.x), line = smoothstep(0.03, 0.0, abs(fr + 0.012)) * smoothstep(0.3, 0.6, caveNoise(wp * 2.7 + 5.0 + uTimeC * 0.07)), coal = smoothstep(0.0, -0.12, fr) * smoothstep(0.62, 0.8, caveNoise(wp * 9.0 + uTimeC * 0.12));
      totalEmissiveRadiance += emberRamp(max(line * (0.45 + 0.5 * br), coal * 0.6 * br)) * 0.95; }`, light: bounce };
  const rock = { emissive: /* glsl */`{ vec3 rv = eVor(vec2(vCave.x + vCave.y * 0.7, vCave.z - vCave.y * 0.6) * 1.7 + (caveNoise(vCave.xz * 2.0 + vCave.y) - 0.5) * 0.7); float rh = smoothstep(0.075, 0.0, rv.y) * smoothstep(2.6, -0.2, vCave.y + caveNoise(vCave.xz * 0.8) * 1.6 - 0.2) * RHEAT; totalEmissiveRadiance += emberRamp(rh * (0.75 + 0.25 * sin(uTimeC * 0.9 + rv.z * 20.0))); }`, light: bounce };
  const heat = (o, k) => ({ ...o, emissive: o.emissive.replace('RHEAT', k) });
  return {
    steel: make('steel', 'iron', '', steel, { metalness: 0.35 }), steelT: make('steel', 'iron', 'tall', steel, { metalness: 0.35 }), steelW: make('steel', 'iron', 'wall', steel, { metalness: 0.35 }), steelH: make('steel', 'iron', 'hang', steel, { metalness: 0.35 }),
    wood: make('wood', 'timber', '', wood), woodT: make('wood', 'timber', 'tall', wood), woodW: make('wood', 'timber', 'wall', wood),
    slag: make('slag', 'stone_smooth', '', heat(rock, '1.0')), rubble: make('rubble', 'stone_smooth', '', { light: bounce }), rockW: make('basalt', 'stone_smooth', 'wall', heat(rock, '0.72')),
  };
}

// ------------------------------------------------------------------ the pack
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const PROP = (fn, mat, two) => ctx => { const E = shared(ctx), r = rng(fn.name.length * 131 + 7), a = new B(ctx.THREE, r), b = two ? new B(ctx.THREE, r) : null; two ? fn(a, b, r) : fn(a, r); const out = [{ geometry: a.geo(ctx.keep), material: E.M[mat], tint: false }]; if (two) out.push({ geometry: b.geo(ctx.keep), material: E.M[two], tint: false }); return out; };
let SH = null; const shared = ctx => (SH?.ctx === ctx ? SH : (SH = { ctx, M: mats(ctx) }));

export default {
  look: {
    theme: { hemi: ['#7f9cc8', '#5c2a18', 0.95], key: ['#a9c0ec', 0.85], exposure: 1.62, sat: 1.06, contrast: 1.06, vignette: 0.36, bloom: 0.62, bg: '#08060a', fog: '#1c1013', fogTop: 0.6, fogNear: 12, fogFar: 56 },
    hero: ['#ffe9d0', 5.0],
    light: { power: 1.5, reach: 12, ambient: '#141c2c', real: 15, realReach: 12 },
  },
  surfaces: {
    floor: {
      surface: 'stone_smooth', color: '#6d727e', color2: '#51545f', pars: E_GLSL + '\n uniform vec3 uStage; vec3 eGlow = vec3(0.0);', uniforms: STAGE,
      fragment: /* glsl */`
        vec2 fp = vCave.xz; float fn = caveNoise(fp * 0.21 + 11.0), f2 = caveNoise(fp * 1.7), f3 = caveNoise(fp * 7.0);
        // poured slabs, three metres and a bit, with tarred joints; each slab a tone of its own
        vec2 sl = fp / 3.2, sc = floor(sl), se = (0.5 - abs(fract(sl) - 0.5)) * 3.2; float joint = smoothstep(0.045, 0.015, min(se.x, se.y) + (f3 - 0.5) * 0.02); diffuseColor.rgb *= (0.84 + 0.3 * caveHash(sc)) * mix(1.0, 0.32, joint);
        // old paint: a lane line round the walls, hazard stripes along every drop
        float worn = smoothstep(0.3, 0.55, f2 * 0.6 + f3 * 0.5), lane = smoothstep(0.1, 0.06, abs(cf.r - 1.75)) * worn * step(1.6, cf.g) * smoothstep(0.4, 0.5, fn); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.33, 0.06), lane * 0.6);
        float band = smoothstep(0.18, 0.24, cf.g) * smoothstep(0.84, 0.78, cf.g), st = smoothstep(0.47, 0.53, abs(fract((fp.x + fp.y * 0.35) * 1.15) - 0.5) * 2.0); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.035, 0.033, 0.036), vec3(0.62, 0.38, 0.05), st), band * (0.45 + 0.5 * worn));
        // soot, and the heat under it: fine cracks here and there, open coals where the ground is embers
        float bed = smoothstep(-0.5, 0.7, cf.b + (f2 - 0.5) * 1.3), soot = smoothstep(0.5, 0.8, caveNoise(fp * 0.33 + 5.0)); diffuseColor.rgb *= mix(1.0, 0.5, max(soot, smoothstep(-2.4, 0.3, cf.b)));
        float hd = distance(fp, uHero.xy), wake = smoothstep(3.4, 0.4, hd), beat = 0.72 + 0.28 * sin(uTimeC * 1.1 + fn * 9.0);
        vec3 cr = eVor(fp * 0.5 + (vec2(caveNoise(fp * 3.1), caveNoise(fp * 3.1 + 9.0)) - 0.5) * 0.3); float where_ = smoothstep(0.62, 0.8, caveNoise(fp * 0.13 + 2.0)) * 0.7 + smoothstep(-1.8, 0.2, cf.b) + smoothstep(1.7, 0.3, cf.g) * 0.4; where_ *= smoothstep(0.25, 0.6, caveNoise(fp * 0.9 + 31.0)); float cw = mix(0.008, 0.042, caveNoise(fp * 1.3 + 17.0) * where_);
        float crack = smoothstep(cw, cw * 0.15, cr.y) * clamp(where_, 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.8 * smoothstep(cw * 2.6 + 0.01, cw * 0.5, cr.y) * clamp(where_, 0.0, 1.0);
        // the boss room's floor: a steel ring let into the slab with a thread of metal in it, and bolts round it
        { vec2 sd = fp - uStage.xy; float sr = length(sd), R = uStage.z * 0.5; if (sr < R + 1.0) { float an = atan(sd.y, sd.x), rim = smoothstep(0.34, 0.3, abs(sr - R)), bolt = smoothstep(0.075, 0.05, length(vec2((fract(an * 7.639) - 0.5) / 7.639 * sr, abs(sr - R) - 0.2))), spoke = smoothstep(0.17, 0.13, abs(sin(an * 3.0)) * sr / 3.0) * step(uStage.z * 0.17, sr) * step(sr, R), hub = smoothstep(0.24, 0.2, abs(sr - uStage.z * 0.17)); float inl = max(rim, max(spoke, hub)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.038, 0.052) * (0.7 + 0.6 * f2) * (1.0 + bolt * 5.0), inl * 0.9); eGlow += emberRamp((smoothstep(0.055, 0.02, abs(sr - R)) + smoothstep(0.04, 0.015, abs(sr - uStage.z * 0.17)) * 0.8) * (0.42 + 0.2 * sin(an * 2.0 - uTimeC * 0.9) + 0.12 * f3)) * 0.8; } }
        eGlow += emberRamp(crack * (0.55 + 0.25 * beat + 0.35 * wake) * smoothstep(0.1, 0.6, where_)) * 0.8;
        if (bed > 0.01) { vec3 co = eVor(fp * 2.7), c2 = eVor(fp * 6.1 + 3.0); float gap = smoothstep(0.24, 0.0, co.y) * (0.5 + 0.5 * caveNoise(fp * 1.1 + uTimeC * 0.22)), lump = 1.0 - co.x * 0.9;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.048, 0.052) * (0.35 + lump * 1.6) * (0.8 + 0.4 * co.z), bed); eGlow = mix(eGlow, emberRamp(clamp(gap * (0.5 + 0.34 * wake) + smoothstep(0.1, 0.0, c2.y) * 0.16 + smoothstep(0.8, 1.0, co.z) * 0.24 * beat, 0.0, 0.86)) * 0.78, bed); }`,
      emissive: 'totalEmissiveRadiance += eGlow; roughnessFactor = clamp(roughnessFactor - 0.12, 0.3, 1.0);',
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.7, 0.42, 0.06) * smoothstep(1.9, 0.0, cf.g) * 0.55;',
    },
    wall: {
      surface: 'stone_smooth', color: '#5d6070', low: '#3a3742',
      profile: (x, y, z) => { const kind = kindAt(x, z), D = DEPTH[kind]; if (kind === 'rack' || kind === 'dock') return -D; const a = NZ(x / 2.1, y * 1.8, z / 2.1), b = NZ(x / 0.8 + 9, y * 4, z / 0.8); return kind === 'plain' ? -0.12 + (a * 0.34 + b * 0.16) * Math.sin(Math.min(1, y + 0.1) * Math.PI) : -D + a * 0.12; },
      pars: `${E_GLSL}\n#ifdef attribute\n attribute float aKind;\n#endif\n varying float vKind, vAl;`, vertex: 'vKind = aKind; vAl = uv.x;',
      emissive: /* glsl */`{ float wy = vCave.y; if (vKind > 0.5) { float rib = abs(fract(vAl * 5.0) - 0.5) * 2.0; diffuseColor.rgb = vec3(0.045, 0.055, 0.07) * (0.5 + 0.8 * rib) * (0.7 + 0.5 * srfCol.g); float gl = caveNoise(vec2(vAl * 0.5, wy * 0.7 - uTimeC * 0.35)); totalEmissiveRadiance += vec3(0.5, 0.09, 0.01) * smoothstep(0.62, 1.0, gl) * smoothstep(3.6, 0.2, wy) * 0.8; }
        else { vec3 wv = eVor(vec2(vAl * 0.55, wy * 0.7) + (caveNoise(vec2(vAl, wy) * 2.6) - 0.5) * 0.22); float wh = smoothstep(0.045, 0.0, wv.y) * smoothstep(2.8, 0.0, wy + caveNoise(vec2(vAl * 0.4, 3.0)) * 1.8 - 0.4); totalEmissiveRadiance += emberRamp(wh * 0.72); } }`,
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.5, 0.36, 0.05) * (1.0 - smoothstep(-1.0, 1.6, caveField(vCave.xz + caveN.xz).g)) * smoothstep(4.0, -0.5, vCave.y);',
    },
    cap: { surface: 'stone_smooth', color: '#2b2932', dark: '#0a080c', rough: 1.1 },
    ceiling: { surface: 'stone_smooth', color: '#465364', fragment: 'float cb = abs(fract((vCave.x + vCave.z * 0.25) * 2.4) - 0.5) * 2.0; diffuseColor.rgb *= mix(0.95, 0.62 + 0.5 * smoothstep(0.1, 0.7, cb), smoothstep(30.0, 8.0, distance(vCave, cameraPosition))); float cj = abs(fract((vCave.z - vCave.x * 0.25) / 3.0) - 0.5) * 3.0; diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.07, 0.03, cj); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.075, 0.045), 0.6 * smoothstep(0.55, 0.75, caveNoise(vCave.xz * vec2(0.5, 0.35))));', light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.6, 0.4, 0.06) * smoothstep(3.0, -2.0, caveField(vCave.xz).g) * 0.7;' },
    pit: {
      level: LEVEL, surface: 'stone_smooth', top: '#4e4a52', deep: '#2a1c1c', light: `reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(3.4, 0.75, 0.08) * smoothstep(0.1, ${LEVEL.toFixed(2)}, vCave.y) + vec3(1.5, 0.3, 0.03) * smoothstep(${(LEVEL + 0.42).toFixed(2)}, ${LEVEL.toFixed(2)}, vCave.y);`,
      fluid: ctx => ctx.material({ key: 'ew_lava', pars: E_GLSL, emissive: /* glsl */`{ vec2 lp = vCave.xz; vec3 lf = caveField(lp); float lh = lavaHeat(lp, uTimeC); lh = max(lh * 0.93, smoothstep(0.34, 0.02, -lf.g + (caveNoise(lp * 2.2 + uTimeC * 0.2) - 0.5) * 0.4) * 0.72);
        float crust = 1.0 - smoothstep(0.12, 0.4, lh); diffuseColor.rgb = vec3(0.022, 0.017, 0.021) * (0.55 + 0.9 * caveNoise(lp * 3.1 + uTimeC * vec2(0.3, 0.18))) * crust; roughnessFactor = 0.62; totalEmissiveRadiance += emberRamp(lh) * 0.92 + vec3(0.05, 0.006, 0.001) * crust; }` }, { vertexColors: false, color: 0x1a1214, roughness: 0.6 }),
    },
  },
  models: {
    pyre: PROP(K.pyre, 'steel', 'woodT'), kiln: PROP(K.kiln, 'steelT'), forklift: PROP(K.forklift, 'steelT'), rack: PROP(K.rackIsland, 'steelT', 'woodT'), crucible: PROP(K.crucible, 'steel'), crates: PROP(K.crates, 'wood'), ingots: PROP(K.ingots, 'steel'), slag: PROP(K.slag, 'slag'), rubble: PROP(K.rubble, 'rubble'), debris: PROP(K.debris, 'wood'), girder: PROP(K.girder, 'steelT'), bollard: PROP(K.bollard, 'steel'), cone: PROP(K.cone, 'steel'), wetfloor: PROP(K.wetfloor, 'steel'),
    drum: PROP((b, r) => K.drum(b, 0, 0, 0, 1, { c: C.blue, band: true }), 'steel'),
    worklight: ctx => { const T = ctx.THREE, g = ctx.keep(new T.BoxGeometry(0.42, 0.17, 0.03)); g.rotateX(0.35); g.translate(0, 2.53, 0.19); return [...PROP(K.worklight, 'steelT')(ctx), { geometry: g, material: ctx.keep(new T.MeshBasicMaterial({ color: new T.Color(2.6, 2.6, 2.6) })), cast: false, receive: false }]; },
  },
  extraLights: floor => {
    const P = NOW = plan(floor); NZ = noise3((floor.seed * 11 + 5) | 0); const out = []; { const n = floor.rooms.at(-1); Object.assign(STAGE.uStage.value, { x: n.cx, y: n.cz, z: n.r }); }
    for (const [x, z, d] of P.pools) if (d > 0.7 && !out.some(l => Math.hypot(l.x - x, l.z - z) < 4.6)) out.push({ x, z, y: -0.3, color: '#ff6a1c', power: Math.hypot(x - floor.rooms.at(-1).cx, z - floor.rooms.at(-1).cz) < floor.rooms.at(-1).r + 2 ? 0.95 : 1.4, reach: 9.5, steady: true, seed: x });
    for (const f of P.falls) out.push({ x: f.x + f.nx * 0.9, z: f.z + f.nz * 0.9, y: 2.0, color: '#ff8a30', power: 1.5, reach: 11, steady: true, seed: f.x });
    for (const [i, d] of P.docks.entries()) if (i % 2 === 0) out.push({ x: d.x + d.nx * 0.7, z: d.z + d.nz * 0.7, y: 1.5, color: '#a8d4ff', power: 1.7, reach: 10, steady: true });
    if (P.furnace) { const F = P.furnace; out.push({ x: F.x + F.nx * 2.2, z: F.z + F.nz * 2.2, y: 2.4, color: '#ff7a24', power: 2.7, reach: 17, steady: true, seed: 4, furnace: true }); }
    // cold floodlights in the roof of the boss room: the stage is steel blue, its ring is fire
    { const n = floor.rooms.at(-1); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + (n.dir || 0) + 0.8; out.push({ x: n.cx + Math.cos(a) * n.r * 0.42, z: n.cz + Math.sin(a) * n.r * 0.42, y: 5.2, color: '#86bcff', power: 1.25, reach: 13, steady: true, flood: true }); } }
    for (const p of floor.props) if (GLOW[p.name]) out.push({ x: p.x + Math.sin(p.rot) * 0.9, z: p.z + Math.cos(p.rot) * 0.9, y: 1.7, color: '#ff8c34', power: GLOW[p.name], reach: 5 + GLOW[p.name] * 3, steady: true, seed: p.v });
    return out;
  },
  bridge: (ctx, b) => {                                // steel grating between two girders; the light comes up through it
    const T = ctx.THREE, E = shared(ctx), L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) + 0.5, W = b.w, g = new T.Group(), s = new B(T, rng((b.a[0] * 13 + 5) | 0)), H = W / 2;
    for (const k of [-1, 1]) { s.box(0.13, 0.05, L, k * H, 0.03, 0, { c: C.yellow }); s.box(0.06, 0.4, L, k * H, -0.4, 0, { c: C.steel }); s.box(0.15, 0.05, L, k * H, -0.44, 0, { c: C.steelDark }); }
    s.heat = (x, y) => clamp((-y - 0.25) * 1.2, 0, 0.42); const n = Math.round(L / 0.85); for (let i = 0; i <= n; i++) { const z = -L / 2 + i / n * L; s.box(W - 0.1, 0.16, 0.07, 0, -0.17, z, { c: C.steelDark }); if (i < n) s.bar([-H, -0.3, z], [H, -0.3, z + L / n], 0.05, { c: C.steelDark }); } s.heat = null;
    // rails low enough to see over, bent in one place where something heavy came through
    const m = Math.round(L / 1.5); for (const k of [-1, 1]) { let old = null; for (let i = 0; i <= m; i++) { const z = -L / 2 + 0.1 + i / m * (L - 0.2), bend = Math.abs(i - m * (k > 0 ? 0.35 : 0.7)) < 0.8 ? 0.22 : 0, top = [k * (H + 0.06 + bend), 0.92 - bend * 0.7, z]; s.bar([k * (H + 0.04), -0.1, z], top, 0.055, { c: C.yellow }); if (old) { s.bar(old, top, 0.05, { c: C.yellow }); s.bar([old[0] - k * 0.02, old[1] * 0.52, old[2]], [top[0] - k * 0.02, top[1] * 0.52, top[2]], 0.03, { c: C.steelLight }); } old = top; } }
    const f = new T.Mesh(s.geo(ctx.keep), E.M.steel); f.castShadow = f.receiveShadow = true; g.add(f);
    E.grate ||= ctx.material({ key: 'ew_grate', pars: E_GLSL + ' varying vec2 vG;', vertex: 'vG = uv;', fragment: /* glsl */`vec2 gw = fwidth(vG); float gx = (0.5 - abs(fract(vG.x / 0.115) - 0.5)) * 0.115, gz = (0.5 - abs(fract(vG.y / 0.34) - 0.5)) * 0.34, bars = max(smoothstep(0.0155 + gw.x, 0.0155 - gw.x * 0.5, gx), smoothstep(0.02 + gw.y, 0.02 - gw.y * 0.5, gz)); diffuseColor.a = mix(bars, 0.42, smoothstep(0.035, 0.09, max(gw.x, gw.y * 0.4)));`,
      emissive: 'float gh = smoothstep(2.0, 0.2, distance(vCave.xz, uHero.xy)); totalEmissiveRadiance += vec3(0.5, 0.10, 0.012) * (0.35 + 0.9 * gh) * smoothstep(0.6, -0.6, caveField(vCave.xz).g);' }, { transparent: true, color: 0x4d5b6c, vertexColors: false, metalness: 0.4, roughness: 0.5, side: T.DoubleSide });
    const pg = ctx.keep(new T.PlaneGeometry(W, L)); pg.rotateX(-Math.PI / 2); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * L); const d = new T.Mesh(pg, E.grate); d.position.y = 0.045; d.receiveShadow = true; d.renderOrder = 2; g.add(d);
    g.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); g.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); g.name = 'cave-bridge'; return ctx.own(g);
  },
  build,
};

// ------------------------------------------------------------------ everything else
function build(ctx) {
  const { THREE: T, floor, low } = ctx, P = plan(floor), E = shared(ctx), M = E.M, r = rng((floor.seed * 53 + 9) | 0), U = ctx.U, lavaY = LEVEL;
  const put = (geometry, material, o = {}) => { const m = new T.Mesh(geometry, material); m.castShadow = o.cast ?? false; m.receiveShadow = o.receive ?? true; m.matrixAutoUpdate = false; m.name = o.name || 'ember'; if (o.order) m.renderOrder = o.order; if (o.cull === false) m.frustumCulled = false; ctx.add(ctx.own(m)); return m; };
  dressWalls(ctx, P, r);

  const bayMeshes = [];
  // ---- the bays, a few shapes of each kind, one draw a shape and a stretch of wall
  {
    const shapes = new Map(), S = rng(4711), mk = (k, n, fn) => { for (let i = 0; i < n; i++) { const a = new B(T, S).wall(0, 1), w = new B(T, S).wall(0, 1); a.w = w.w = null; fn(a, w, S, i); shapes.set(k + i, [a, w].map((b, q) => b.p.length ? [b.geo(ctx.keep), q ? M.woodW : k === 'basalt' ? M.rockW : M.steelW] : null).filter(Boolean)); } };
    mk('rack', 4, (a, w, S) => K.rackBay(a, w, S)); mk('melt', 2, (a, w, S) => K.rackBay(a, w, S, { melt: 1 })); mk('basalt', 3, (a, w, S) => K.basaltBay(a, S)); mk('panel', 1, (a, w, S) => K.panelBay(a, S)); mk('dock', 1, (a, w, S) => K.dockBay(a, w, S));
    const cells = new Map(); for (const b of P.bays) { let k = { rack: 'rack' + b.v % 4, basalt: 'basalt' + b.v % 3, panel: 'panel0', dock: 'dock0' }[b.kind]; if (!k) continue; if (b.kind === 'rack' && (b.hot || b.v % 9 === 0)) k = 'melt' + b.v % 2; const c = k + '|' + Math.floor(b.x / 38) + '|' + Math.floor(b.z / 38); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(b); }
    const m4 = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
    for (const [c, arr] of cells) for (const [g0, mat] of shapes.get(c.split('|')[0])) {
      const g = ctx.keep(new T.BufferGeometry()); for (const [k, a] of Object.entries(g0.attributes)) g.setAttribute(k, a); g.setAttribute('aW', new T.InstancedBufferAttribute(new Float32Array(arr.flatMap(b => [b.nx, b.nz])), 2)); g.boundingSphere = g0.boundingSphere.clone();
      const im = new T.InstancedMesh(g, mat, arr.length); arr.forEach((b, i) => im.setMatrixAt(i, m4.compose(new T.Vector3(b.x + b.nx * 0.02, 0, b.z + b.nz * 0.02), q.setFromAxisAngle(Y, b.rot), new T.Vector3(b.sx, 1, 1)))); im.castShadow = false; im.receiveShadow = true; im.name = 'ember:' + c; im.matrixAutoUpdate = false; im.computeBoundingSphere(); ctx.add(im); bayMeshes.push(im);
    }
  }
  signs(ctx, P, put);

  // ---- molten metal falling out of the wall
  const fallMat = ctx.material({ key: 'ew_fall', pars: `${E_GLSL}\n#ifdef attribute\n attribute vec2 aW;\n#endif\n varying vec2 vF;`, vertex: 'vF = uv;' + SINK,
    emissive: /* glsl */`{ float ft = uTimeC * 1.9, str = caveNoise(vec2(vF.x * 9.0 + sin(vF.y * 1.3) * 0.5, vF.y * 0.7 - ft)) * 0.6 + caveNoise(vec2(vF.x * 21.0, vF.y * 1.9 - ft * 1.7)) * 0.4, edge = smoothstep(0.0, 0.2, 0.5 - abs(vF.x - 0.5) + (str - 0.55) * 0.22); if (edge < 0.12) discard;
      float fh = 0.42 + 0.62 * str * edge; float crust = smoothstep(0.32, 0.22, str) * 0.8; diffuseColor.rgb = vec3(0.05, 0.035, 0.035); totalEmissiveRadiance += emberRamp(fh * (1.0 - crust)) * 0.98; roughnessFactor = 0.5; }` }, { vertexColors: false, color: 0x221616, side: T.DoubleSide });
  {
    const pos = [], uv = [], aW = [], idx = [], lip = new B(T, r).wall(0, 1), feet = [];
    for (const f of P.falls) {
      const w = 0.7 + r() * 0.55, top = 3.3 + r() * 0.6, cols = 7, rows = 14, tx = f.nz, tz = -f.nx, base = pos.length / 3;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = i / cols - 0.5, v = j / rows, y = v < 0.15 ? top - (v / 0.15) ** 2 * 0.25 : top - 0.25 - (v - 0.15) / 0.85 * (top - 0.25 - lavaY), out = 0.06 + 0.62 * Math.sqrt(Math.min(1, v / 0.3)) + 0.1 * Math.cos(u * 3), wd = w * (1.0 - 0.22 * Math.sin(Math.min(1, v * 1.2) * Math.PI) + (v > 0.9 ? (v - 0.9) * 3 : 0)); pos.push(f.x + tx * u * 2 * wd + f.nx * out, y, f.z + tz * u * 2 * wd + f.nz * out); uv.push(i / cols, (top - y) * 1.0 + hash(f.x, f.z) * 9); aW.push(f.nx, f.nz); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = base + j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      // the pipe or trough it comes from
      lip.wall(f.nx, f.nz); lip.heat = null; lip.at(f.x, 0, f.z, f.rot, () => { lip.box(w * 2.5, 0.2, 0.95, 0, top - 0.34, 0.1, { c: '#5a5f6a', bevel: 0.05, e: 0.35 }); for (const s of [-1, 1]) { lip.box(0.18, 0.55, 1.0, s * w * 1.2, top - 0.3, 0.1, { c: '#4c525e', bevel: 0.05, e: 0.18 }); lip.box(0.34, 4.3, 0.3, s * (w * 1.2 + 0.22), 0, -0.05, { c: C.steelDark }); lip.bar([s * w * 1.2, top - 1.1, 0], [s * w * 1.2, top - 0.3, 0.5], 0.1, { c: C.steel }); } lip.box(w * 2.6, 0.5, 0.4, 0, top + 0.28, -0.1, { c: C.steelDark, bevel: 0.06 }); for (let i = 0; i < 5; i++) lip.box(0.2, 0.3, 0.42, (i - 2) * w * 0.5, top + 0.38, -0.09, { c: C.yellow }); });
      feet.push([f.x + f.nx * 0.7, f.z + f.nz * 0.7, w]);
    }
    if (pos.length) { const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aW', new T.Float32BufferAttribute(aW, 2)); g.setIndex(idx); g.computeVertexNormals(); put(g, fallMat, { name: 'ember-falls', receive: false }); put(lip.geo(ctx.keep), M.steelW, { name: 'ember-spouts' }); }
    P.feet = feet;
  }

  const live = [], under = [];                  // things to move; drawn only from above / only from the ground
  conveyors(ctx, P, M, put, live, r);
  overhead(ctx, P, M, put, under, live, r);
  if (P.furnace) furnace(ctx, P.furnace, M, put, live, fallMat);
  air(ctx, P, put, live, r);
  return { update(dt, s) { for (const m of under) m.visible = !s.above; const e = s.camera.matrixWorld.elements; for (const m of bayMeshes) { const b = m.boundingSphere; m.visible = s.above || Math.hypot(b.center.x - e[12], b.center.z - e[14]) - b.radius < 50; } for (const f of live) f(dt, s); } };
}

// The wall mesh was made before anybody knew what stands in it: tell it its kinds, lay the racks' floors flat, and draw
// the rock on top back to where the wall now is.
function dressWalls(ctx, P, r) {
  const T = ctx.THREE, g = ctx.parts.wall.geometry, pos = g.attributes.position, rows = pos.count / P.list.reduce((a, R) => a + R.pt.length, 0), kind = new Float32Array(pos.count); let v = 0;
  const cells = new Map(), key = (x, z) => Math.floor(x) + ',' + Math.floor(z);
  for (const R of P.list) R.pt.forEach(([x, z], i) => { const k = kindAt(x, z), n = k === 'rack' || k === 'dock', d = Math.hypot(pos.getX(v + rows - 1) - x, pos.getZ(v + rows - 1) - z); for (let q = 0; q < rows; q++) kind[v + q] = n ? 1 : 0; if (n) { pos.setY(v, 0.0); pos.setY(v + 1, 0.02); } const c = key(x, z); if (!cells.has(c)) cells.set(c, []); cells.get(c).push([x, z, d]); v += rows; });
  g.setAttribute('aKind', new T.Float32BufferAttribute(kind, 1)); pos.needsUpdate = true; g.computeVertexNormals();
  const c = ctx.parts.cap.geometry, cp = c.attributes.position, { floor } = ctx;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i), d = -sample(floor, floor.rock, x, z); if (d > 1.3 || d < 0) continue; let bd = 9, want = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cells.get(key(x + a, z + b)) || []) { const e = Math.hypot(q[0] - x, q[1] - z); if (e < bd) { bd = e; want = q[2]; } } if (d < want - 0.02) { const gr = gradient(floor, floor.rock, x, z, 0.6); cp.setX(i, x - gr[0] * (want - d)); cp.setZ(i, z - gr[1] * (want - d)); } }
  cp.needsUpdate = true; c.computeVertexNormals();
  // the roof is torn open over the furnace
  const F = P.furnace, ce = ctx.parts.ceiling.geometry, q = ce.attributes.position; if (F) { for (let i = 0; i < q.count; i++) { const dx = q.getX(i) - F.x, dz = q.getZ(i) - F.z, al = Math.abs(dx * F.nz - dz * F.nx), out = dx * F.nx + dz * F.nz; if (al < 8.5 && out < 12 && out > -4) { const k = clamp((8.5 - al) / 1.5, 0, 1) * clamp((12 - out) / 6, 0, 1); q.setY(i, Math.max(q.getY(i), q.getY(i) + (12.5 - q.getY(i)) * k)); } } q.needsUpdate = true; ce.computeVertexNormals(); }
}

// ---- signs: one small atlas, one draw
const SIGNS = [['DAYS SINCE', 'LAST INCIDENT', '0'], ['VANE CONSOLIDATED', 'LOT 1', 'now hiring'], ['FIRE EXIT', '(THIS WAY IS ALSO FIRE)', '\u2192'], ['SMOKING AREA', 'entire building', ''], ['CAUTION', 'FLOOR MAY BE LAVA', '!'], ['AISLE 20', 'KINDLING & LIGHTERS', ''], ['HARD HATS REQUIRED', 'they will not help', ''], ['MAX LOAD 2 TONS', 'max morale 0', '']];
function signs(ctx, P, put) {
  const T = ctx.THREE, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach(([a, b, c], i) => { const x = i % 2 * 512, y = (i >> 1) * 256, haz = i === 4 || i === 7, bg = haz ? '#d9a21f' : i === 2 ? '#20593f' : i === 5 ? '#2f4d74' : i === 1 ? '#30343d' : '#ddd8cc', ink = haz ? '#1b181b' : bg === '#ddd8cc' ? '#23222a' : '#efeadd'; g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(14, 14, 484, 228); const fit = (t, px, X, Y, w, f = 'Arial Black, Arial, sans-serif') => { g.font = `900 ${px}px ${f}`; const m = g.measureText(t).width; if (m > w) g.font = `900 ${Math.floor(px * w / m)}px ${f}`; g.fillText(t, X, Y); }; g.fillStyle = ink;
    if (i === 0) { fit(a, 40, 178, 82, 290); fit(b, 40, 178, 130, 290); g.font = '700 22px Arial'; g.fillText('safety is a journey', 178, 184); g.fillStyle = '#141216'; g.fillRect(348, 40, 124, 176); g.fillStyle = '#ff3a1c'; fit(c, 170, 410, 134, 110, 'Courier New, monospace'); }
    else if (i === 2 || i === 4) { fit(a, 62, 210, 92, 340); fit(b, 32, 210, 164, 350); fit(c, 120, 432, 124, 100); } else { fit(a, 62, 256, c ? 88 : 100, 440); fit(b, 38, 256, c ? 146 : 168, 440); if (c) fit(c, 30, 256, 196, 400); }
    for (let k = 0; k < 90; k++) { const q = Math.abs(Math.sin((k + 1) * 78.2 + i * 9) * 9301) % 1, w = Math.abs(Math.sin((k + 1) * 31.7 + i * 5) * 4177) % 1; g.fillStyle = k % 3 ? `rgba(20,14,14,${0.05 + q * 0.12})` : `rgba(90,60,46,${0.1 + q * 0.2})`; g.beginPath(); g.ellipse(q * 512, w * 256, 6 + w * 46, 3 + q * 12, q * 3, 0, 7); g.fill(); }
    const sg = g.createLinearGradient(0, 256, 0, 90); sg.addColorStop(0, 'rgba(14,8,8,.75)'); sg.addColorStop(1, 'rgba(14,8,8,0)'); g.fillStyle = sg; g.fillRect(0, 0, 512, 256); g.restore(); });
  const tex = ctx.keep(new T.CanvasTexture(cv)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const mat = ctx.material({ key: 'ew_sign', pars: `${E_GLSL}\n#ifdef attribute\n attribute vec2 aW;\n#endif`, vertex: SINK, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * 0.10;' }, { map: tex, vertexColors: false, roughness: 0.6 });
  const pos = [], nor = [], uv = [], aW = [], idx = [], fr = new B(T, rng(77)).wall(0, 1), done = [];
  const hang = (b, i, w, y, out) => { const h = w / 2, tx = b.nz, tz = -b.nx, u0 = i % 2 / 2, v1 = 1 - (i >> 1) / 4, n = pos.length / 3; for (const [a, c] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(b.x + tx * a * w / 2 + b.nx * (out + 0.03), y + c * h, b.z + tz * a * w / 2 + b.nz * (out + 0.03)); nor.push(b.nx, 0, b.nz); uv.push(u0 + (a + 1) / 4, v1 - 0.25 + c * 0.25); aW.push(b.nx, b.nz); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); fr.wall(b.nx, b.nz); fr.at(b.x, 0, b.z, b.rot, () => { fr.box(w + 0.12, h + 0.12, 0.05, 0, y - 0.06, out - 0.03, { c: C.steelDark }); for (const s of [-1, 1]) fr.box(0.06, 0.06, Math.max(0.1, out + 0.2), s * w * 0.35, y + h * 0.75, out / 2 - 0.1, { c: C.steel }); }); done.push(b); };
  if (P.docks.length) { const d = P.docks[Math.min(1, P.docks.length - 1)]; hang(d, 0, 2.5, 3.0, 0.32); if (P.docks[2]) hang(P.docks[2], 1, 2.1, 3.1, 0.3); }
  let i = 2; for (const b of P.bays) { if ((b.kind !== 'rack' && b.kind !== 'panel') || b.hot || b.v % 3 || done.some(q => Math.hypot(q.x - b.x, q.z - b.z) < 11)) continue; hang(b, i, b.kind === 'rack' ? 1.7 : 2.0, b.kind === 'rack' ? 2.85 : 2.2, b.kind === 'rack' ? 0.06 : 0.02); i = i === 7 ? 2 : i + 1; }
  if (!pos.length) return; const q = ctx.keep(new T.BufferGeometry()); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setAttribute('aW', new T.Float32BufferAttribute(aW, 2)); q.setIndex(idx); put(q, mat, { name: 'ember-signs' }); put(fr.geo(ctx.keep), ctx && shared(ctx).M.steelW, { name: 'ember-signframes' });
}

// ---- belts that still run: a crate a few seconds, off the end and into the lava
function conveyors(ctx, P, M, put, live, r) {
  if (!P.belts.length) return; const T = ctx.THREE, s = new B(T, r), Y = 1.0, W = 0.95, crates = [], pos = [], uv = [], idx = [];
  for (const b of P.belts) {
    const L = b.L + 0.6; s.at(b.x, 0, b.z, b.rot, () => {
      for (const k of [-1, 1]) { s.box(0.09, 0.24, L + 0.8, k * W / 2, Y - 0.16, (L - 0.8) / 2, { c: k > 0 ? C.yellow : C.steel, bevel: 0.02 }); s.bar([k * W * 0.45, LEVEL - 0.3, L * 0.45], [k * W * 0.45, Y - 0.14, L * 0.45], 0.12, { c: C.steelDark, e: 0.1 }); s.bar([k * W * 0.45, LEVEL - 0.3, L * 0.45], [k * W * 0.45, Y - 0.14, L * 0.86], 0.09, { c: C.steelDark }); s.bar([k * W * 0.45, LEVEL - 0.3, L * 0.45], [k * W * 0.45, Y - 0.14, 0.2], 0.09, { c: C.steelDark }); }
      for (let i = 0; i < Math.round(L / 0.45); i++) s.cyl(0.055, 0.055, W - 0.1, 0, Y - 0.06, 0.1 + i * 0.45, { axis: 'x', c: C.steelLight, n: 7 }); s.cyl(0.14, 0.14, W, 0, Y - 0.08, L, { axis: 'x', c: C.steelDark, n: 12, foot: true }); s.box(0.36, 0.3, 0.44, W * 0.7, Y - 0.28, L * 0.6, { c: '#2f6f7c', bevel: 0.05 });
      s.box(W + 0.5, 1.6, 0.12, 0, Y - 0.4, -0.04, { c: C.steelDark }); s.box(W + 0.1, 1.0, 0.14, 0, Y, -0.03, { c: '#0c0a0e' }); for (let i = 0; i < 5; i++) s.box(0.17, 0.72, 0.03, (i - 2) * 0.19, Y + 0.28, 0.06, { c: '#2b2730', rx: -0.12 }); });
    const n = pos.length / 3, tx = b.nz, tz = -b.nx; for (const [a, d, y] of [[-1, -0.1, Y], [1, -0.1, Y], [-1, L, Y], [1, L, Y], [-1, L + 0.13, Y - 0.12], [1, L + 0.13, Y - 0.12]]) { pos.push(b.x + tx * a * W * 0.45 + b.nx * d, y + 0.02, b.z + tz * a * W * 0.45 + b.nz * d); uv.push(a, d); } idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n + 2, n + 4, n + 3, n + 3, n + 4, n + 5);
    const every = 2.3, spd = 0.85, count = Math.ceil((L / spd + 1.4) / every); for (let i = 0; i < count; i++) crates.push({ b, L, off: i * every + (b.v % 7) * 0.3, span: count * every, spd, s: 0.4 + hash(b.x + i, b.z) * 0.22, rot: hash(b.z, i) * 0.8 - 0.4 });
  }
  put(s.geo(ctx.keep), M.steel, { name: 'ember-belts', cast: true }); const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  put(g, ctx.material({ key: 'ew_belt', pars: 'varying vec2 vB;', vertex: 'vB = uv;', fragment: 'float bl = smoothstep(0.42, 0.5, abs(fract((vB.y - uTimeC * 0.85) * 2.2) - 0.5)); diffuseColor.rgb = mix(vec3(0.035, 0.034, 0.04), vec3(0.11, 0.1, 0.105), bl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.3, 0.05), step(0.9, abs(vB.x)) * step(0.5, fract((vB.y - uTimeC * 0.85) * 1.1)) * 0.7);' }, { vertexColors: false, side: T.DoubleSide, roughness: 0.8 }), { name: 'ember-belt' });
  const cb = new B(T, rng(5)); K.crate(cb, 0, -0.5, 0, 1, 0); const im = new T.InstancedMesh(cb.geo(ctx.keep), M.wood, crates.length); im.castShadow = true; im.frustumCulled = false; im.name = 'ember-riders'; ctx.add(im);
  const m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3();
  live.push((dt, { time }) => { crates.forEach((c, i) => { const t = (time + c.off) % c.span, d = t * c.spd, over = d - c.L, b = c.b; let y = Y + 0.02 + c.s / 2, rx = 0, k = c.s, D = d; if (over > 0) { const f = over / c.spd; y -= 4.2 * f * f; rx = Math.min(2.6, f * 3.4); D = c.L + f * 0.75; if (y < LEVEL + 0.1) { const sunk = Math.min(1, (LEVEL + 0.1 - y) * 0.5); y = LEVEL + 0.12 - sunk * 0.45; k = sunk >= 1 ? 0.0001 : c.s * (1 - sunk * 0.3); } } if (d < 0.2) k = c.s * clamp(d / 0.2, 0.001, 1);
    im.setMatrixAt(i, m4.compose(p.set(b.x + b.nx * D, y, b.z + b.nz * D), q.setFromEuler(e.set(rx, b.rot, 0, 'YXZ')).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), c.rot * (over > 0 ? 0.4 : 1))), sc.set(k, k, k))); }); im.instanceMatrix.needsUpdate = true; });
}

// ---- roof trusses, sprinkler pipes, chains; and in the lairs a crane with a ladle of metal
function overhead(ctx, P, M, put, under, live, r) {
  const { THREE: T, floor, low } = ctx, rockAt = (x, z) => sample(floor, floor.rock, x, z), s = new B(T, r), heads = []; P.heads = heads;
  // sprinkler mains along every hall, a head every three metres. They drip, just not water
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.5 || Math.hypot(bx - floor.rooms.at(-1).cx, bz - floor.rooms.at(-1).cz) < floor.rooms.at(-1).r - 1) continue; const nx = -(bz - az) / L * 0.7, nz = (bx - ax) / L * 0.7; s.at((ax + bx) / 2 + nx, 4.42, (az + bz) / 2 + nz, Math.atan2(bx - ax, bz - az), () => { s.cyl(0.065, 0.065, L, 0, 0, 0, { axis: 'z', c: C.red, n: 8 }); s.cyl(0.09, 0.09, 0.16, 0, 0, L / 2, { axis: 'z', c: C.steelDark, n: 8 }); }); for (let d = 1.2; d < L; d += 3) { const x = ax + (bx - ax) * d / L + nx, z = az + (bz - az) * d / L + nz; s.at(x, 0, z, 0, () => { s.cyl(0.03, 0.03, 0.2, 0, 4.18, 0, { c: C.steelLight, n: 6 }); s.cyl(0.11, 0.05, 0.03, 0, 4.15, 0, { c: '#a88440', n: 8, foot: true }); }); if (hash(x, z) < 0.55) heads.push([x, 4.12, z]); } }
  under.push(put(s.geo(ctx.keep), M.steelH, { name: 'ember-pipes' }));
  if (!low) {                                              // trusses across each room and hall, wall to wall
    const tr = [], line = (x, z, dx, dz, y) => { for (const k of [1, -1]) for (let d = k > 0 ? 0.75 : -0.75; Math.abs(d) < 20; d += 1.5 * k) { const X = x + dx * d, Z = z + dz * d; if (rockAt(X, Z) < -0.3) break; if (P.furnace && Math.hypot(P.furnace.x - X, P.furnace.z - Z) < 13) continue; tr.push({ x: X, z: Z, y, rot: Math.atan2(-dz, dx) }); } };
    for (const n of floor.rooms) { const c = Math.cos(n.dir || 0), q = Math.sin(n.dir || 0); for (let u = -Math.floor(n.r / 4.2) * 4.2; u <= n.r; u += 4.2) { const x = n.cx + c * u, z = n.cz + q * u; if (rockAt(x, z) > 1 && true) line(x, z, -q, c, n.type === 'boss' ? 6.1 : 4.8); } }
    for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (floor.rooms.some(n => Math.hypot(n.cx - x, n.cz - z) < n.r)) continue; line(x, z, -(b[1] - a[1]) / L, (b[0] - a[0]) / L, 4.5); }
    const b = new B(T, r); K.truss(b, 1.5); under.push(...ctx.instances('ember-truss', [{ geometry: b.geo(ctx.keep), material: M.steelH, cast: false }], tr, { cast: false, chunk: 60 }));
    // chains and hooks
    const hooks = [[], []]; for (const n of floor.rooms) for (let i = 0; i < n.r * 0.55; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * n.r * 0.85, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(x, z) > 0.8) hooks[i % 2].push({ x, z, y: n.type === 'boss' ? 6.2 : 4.85, rot: r() * 6, s: 1 }); }
    [0.4, 0.85].forEach((len, i) => { const h = new B(T, r); K.chainHook(h, len); under.push(...ctx.instances('ember-hook', [{ geometry: h.geo(ctx.keep), material: M.steelH, cast: false }], hooks[i], { cast: false, chunk: 60 })); });
  }
  // the crane: a yellow girder over the lair, its ladle swinging a little, a bright drip now and then
  const cranes = floor.rooms.filter(n => n.type === 'lair'); if (!cranes.length) return;
  for (const n of cranes) {
    const c = Math.cos(n.dir), q = Math.sin(n.dir), dx = -q, dz = c, back = (dx * 0.7 + dz * 0.7) > 0 ? -1 : 1, u = -n.r * 0.12, cx = n.cx + c * u, cz = n.cz + q * u, reach = k => { let d = 0; while (d < 16 && rockAt(cx + dx * d * k, cz + dz * d * k) > 0.25) d += 0.25; return d; }, a = reach(1), b0 = reach(-1), L = a + b0, mx = cx + dx * (a - b0) / 2, mz = cz + dz * (a - b0) / 2, b = new B(T, r), G = 4.95;
    b.at(mx, 0, mz, Math.atan2(dx, dz), () => { for (const k of [-0.55, 0.55]) { b.box(0.24, 0.5, L, k, G, 0, { c: C.yellow }); b.box(0.36, 0.06, L, k, G + 0.5, 0, { c: '#a87418' }); b.box(0.36, 0.06, L, k, G - 0.05, 0, { c: '#a87418' }); for (let z = -L / 2 + 0.4; z < L / 2; z += 1.1) b.box(0.26, 0.5, 0.34, k, G + 0.001, z, { c: C.black }); } for (const e of [-1, 1]) b.box(1.8, 0.42, 0.4, 0, G - 0.3, e * (L / 2 - 0.25), { c: C.steelDark, bevel: 0.05 }); });
    under.push(put(b.geo(ctx.keep), M.steelH, { name: 'ember-crane', cast: false }));
    const g = new T.Group(), la = new B(T, r); K.ladle(la); for (const k of [-0.5, 0.5]) la.chain(k, 2.15, 0, 1.1); la.box(1.5, 0.3, 0.9, 0, 2.1, 0, { c: C.steelDark, bevel: 0.05 }); const lm = new T.Mesh(la.geo(ctx.keep), M.steelT); lm.castShadow = true; g.add(lm); g.name = 'ember-ladle'; ctx.add(ctx.own(g));
    const reachB = back > 0 ? a : b0, home = reachB * 0.62; live.push((dt, { time }) => { const t = Math.sin(time * 0.17 + n.i) * reachB * 0.18, w = back * (home + t); g.position.set(cx + dx * w, 4.05 - 0.1, cz + dz * w); g.rotation.set(Math.sin(time * 0.9 + n.i) * 0.035, Math.atan2(dx, dz), Math.cos(time * 0.7) * 0.03); });
  }
}

// ---- the furnace that runs the place. It watches you.
function furnace(ctx, F, M, put, live, fallMat) {
  const { THREE: T } = ctx, r = rng(99), g = new T.Group(), f = new B(T, r), Q = K.FURN; K.furnace(f, r); const body = new T.Mesh(f.geo(ctx.keep), M.steel); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const uB = { uBreath: { value: 0 } }, fire = ctx.material({ key: 'ew_maw', uniforms: uB, pars: `${E_GLSL} varying vec2 vM; uniform float uBreath;`, vertex: 'vM = uv;', emissive: /* glsl */`{ vec2 mp = vM * vec2(5.6, 3.6); float up = caveNoise(vec2(mp.x * 1.4, mp.y * 1.1 - uTimeC * 1.5)) * 0.6 + caveNoise(vec2(mp.x * 3.6, mp.y * 2.4 - uTimeC * 2.9)) * 0.4; float mid = 1.0 - length((vM - vec2(0.5, 0.32)) * vec2(1.25, 1.25)); float mh = clamp(0.12 + mid * 0.62 + (up - 0.5) * 1.25 + uBreath * 0.16, 0.05, 0.93); diffuseColor.rgb = vec3(0.02); totalEmissiveRadiance += emberRamp(mh) * (0.9 + 0.35 * uBreath); }` }, { vertexColors: false, color: 0x100808 });
  const maw = new T.Mesh(ctx.keep(new T.PlaneGeometry(6.2, 4.4)), fire); maw.position.set(0, 2.5, -0.95); g.add(maw);
  const eye = ctx.material({ key: 'ew_eye', uniforms: uB, pars: `${E_GLSL} varying vec2 vM; uniform float uBreath;`, vertex: 'vM = uv;', emissive: 'float er = length(vM - 0.5) * 2.0; diffuseColor.rgb = vec3(0.02); totalEmissiveRadiance += emberRamp(0.98 - er * 0.42 + 0.1 * sin(uTimeC * 7.0 + er * 9.0) * uBreath) * 0.95;' }, { vertexColors: false, color: 0x100808 }), eg = ctx.keep(new T.CircleGeometry(Q.eyeR + 0.06, 24)), pm = ctx.keep(new T.MeshBasicMaterial({ color: 0x120606 })), pg = ctx.keep(new T.CircleGeometry(0.25, 18)); pg.scale(0.62, 1.25, 1); const pupils = [];
  for (const s of [-1, 1]) { const e = new T.Mesh(eg, eye); e.position.set(s * Q.eyeX, Q.eyeY, 0.1); g.add(e); const p = new T.Mesh(pg, pm); p.position.set(s * Q.eyeX, Q.eyeY, 0.13); g.add(p); pupils.push(p); }
  // its tongue: metal over the lip and down into the ring
  { const pos = [], uv = [], aW = [], idx = [], cols = 9, rows = 12; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = i / cols - 0.5, v = j / rows, a = Math.min(1, v / 0.35), out = -0.5 + a * 1.45 + v * 0.15, y = v < 0.35 ? Q.mouthY - 0.26 + Math.sin(a * Math.PI) * 0.05 - a * a * 0.12 : Q.mouthY - 0.38 - (v - 0.35) / 0.65 * (Q.mouthY - 0.38 - LEVEL); pos.push(u * (3.6 - v * 0.5 + (v > 0.85 ? (v - 0.85) * 5 : 0)), y, out); uv.push(i / cols, v * 4); aW.push(F.nx, F.nz); } for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const q = ctx.keep(new T.BufferGeometry()); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setAttribute('aW', new T.Float32BufferAttribute(aW, 2)); q.setIndex(idx); q.computeVertexNormals(); g.add(new T.Mesh(q, fallMat)); }
  g.position.set(F.x + F.nx * 0.35, 0, F.z + F.nz * 0.35); g.rotation.y = F.rot; g.name = 'ember-furnace'; ctx.add(ctx.own(g));
  const lamp = ctx.lamps.find(l => l.furnace); let lx = 0, ly = 0; live.push((dt, { hero, time }) => { const b = uB.uBreath.value = Math.pow(0.5 + 0.5 * Math.sin(time * 0.8), 3); if (hero) { const dx = hero.x - F.x, dz = hero.z - F.z, along = dx * F.nz - dz * F.nx, out = Math.max(2, dx * F.nx + dz * F.nz), k = Math.min(1, dt * 3); lx += (clamp(along / out * 0.5, -0.36, 0.36) - lx) * k; ly += (clamp(-3.4 / out, -0.34, 0) - ly) * k; } pupils.forEach((p, i) => p.position.set((i ? 1 : -1) * Q.eyeX + lx, Q.eyeY + ly, 0.13)); if (lamp) lamp.y = 2.4 + b * 0.4; });
}

// ---- flames, sparks, drips of fire, the glow that stands over the lava
function air(ctx, P, put, live, r) {
  const { THREE: T, floor, low, U } = ctx, half = low ? 0.5 : 1, share = { uTimeC: U.uTimeC, uCut: U.uCut, uCam: U.uCam, uLow: U.uLow, uHero: U.uHero }, px = { uPx: { value: 1080 } };
  const pts = (list, vertex, color, name) => { if (!list.length) return; const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(p => [p[0], p[1], p[2]]), 3)); g.setAttribute('aS', new T.Float32BufferAttribute(list.map(p => p[3] ?? r()), 1));
    const m = ctx.keep(new T.ShaderMaterial({ uniforms: { ...share, ...px }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `uniform float uTimeC, uPx; uniform vec4 uHero; attribute float aS; varying float vA, vH; void main() { vec3 p = position; float sz = 0.1; vA = 1.0; vH = 0.8; ${vertex} vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(sz * projectionMatrix[1][1] * uPx * 0.5 / gl_Position.w, 1.0, 40.0); if (gl_Position.w > 1.01) vA *= smoothstep(48.0, 20.0, gl_Position.w); }`, fragmentShader: `varying float vA, vH; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d); gl_FragColor = vec4(${color}, a * vA); }` }));
    const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; o.name = name; ctx.add(o); return o; };
  // sparks: from the lava everywhere, thicker at the foot of every fall
  const sp = []; for (const [x, z] of P.pools) if (r() < 0.62 * half) sp.push([x + r() - 0.5, LEVEL, z + r() - 0.5]); for (const [x, z, w] of P.feet) for (let i = 0; i < 16 * half; i++) sp.push([x + (r() - 0.5) * w * 2.4, LEVEL, z + (r() - 0.5) * w * 1.4]);
  pts(sp, 'float t = fract(uTimeC * (0.1 + aS * 0.13) + aS * 17.0), k = aS * 40.0; p.y += 0.1 + t * (2.4 + aS * 3.2); p.x += sin(t * 7.0 + k) * 0.35 * t + sin(uTimeC * 0.4 + k) * 0.3; p.z += cos(t * 6.0 + k * 1.7) * 0.35 * t; sz = mix(0.05, 0.12, fract(aS * 7.3)) * (1.0 - t * 0.5); vA = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.55, t) * (0.6 + 0.4 * sin(uTimeC * 11.0 + k)); vH = 1.0 - t;', 'mix(vec3(1.0, 0.12, 0.01), vec3(1.9, 0.95, 0.3), vH)', 'ember-sparks');
  // the sprinklers: a drop swells, falls and spatters. More of them when somebody is underneath
  const dr = []; for (const [x, y, z] of P.heads) for (let i = 0; i < (low ? 3 : 7); i++) dr.push([x, y, z, (i + hash(x, z)) / 7]);
  pts(dr, 'float k = fract(aS * 91.7), nr = smoothstep(7.0, 2.0, distance(position.xz, uHero.xy)), t = fract(uTimeC * 0.42 + aS), f = t * 2.4; float on = step(k, 0.35 + 0.65 * nr); float fall = max(0.0, f - 0.5), y = position.y - 4.9 * fall * fall; float hit = step(y, 0.03); float after = max(0.0, fall - 0.915); p.y = mix(y, 0.04 + sin(min(1.0, after * 2.2) * 3.1416) * 0.35 * k, hit); float an = k * 40.0 + aS * 9.0; p.xz += vec2(cos(an), sin(an)) * mix(0.03, after * 0.9, hit); sz = mix(0.13 * min(1.0, f * 2.0 + 0.2), 0.08, hit); vA = on * mix(1.0, smoothstep(0.55, 0.0, after), hit); vH = mix(1.0, 0.5, hit);', 'mix(vec3(1.4, 0.2, 0.02), vec3(2.0, 0.95, 0.28), vH)', 'ember-drips');
  // flames: upright cards that lick, on some of the racks, the wrecks and the crates
  const fl = []; for (const b of P.bays) if (b.kind === 'rack' && b.v % (low ? 7 : 4) === 0) { const a = (hash(b.x, b.z) - 0.5) * 1.5, y = [0.95, 2.3, 3.7][b.v % 3]; fl.push([b.x + b.nz * a - b.nx * 0.45, y, b.z - b.nx * a - b.nz * 0.45, 0.8 + hash(b.z, b.x) * 0.6, b.nx, b.nz]); }
  for (const p of floor.props) { const h = hash(p.x, p.z); if (p.name === 'pyre') { for (let i = 0; i < 6; i++) fl.push([p.x + Math.cos(i * 2.4) * (i ? 0.42 : 0), 0.55 + (i % 3) * 0.25, p.z + Math.sin(i * 2.4) * (i ? 0.42 : 0), i ? 1.2 + (i % 2) * 0.4 : 2.1, 0, 0]); } else if (p.name === 'forklift') fl.push([p.x - Math.sin(p.rot) * 0.75, 0.75, p.z - Math.cos(p.rot) * 0.75, 1.1, 0, 0]); else if (p.name === 'crates' && h < 0.45) fl.push([p.x, 1.0 * p.s, p.z, 0.75 + h, 0, 0]); else if (p.name === 'rack' && h < 0.5) fl.push([p.x + 0.2, 1.35, p.z, 0.9, 0, 0]); else if (p.name === 'debris' && h < 0.35) fl.push([p.x, 0.02, p.z, 0.45 + h * 0.6, 0, 0]); else if (p.name === 'crucible') fl.push([p.x, 1.25 * p.s, p.z, 0.5, 0, 0]); }
  if (fl.length) {
    const g = ctx.keep(new T.InstancedBufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new T.InstancedBufferAttribute(new Float32Array(fl.flatMap(f => f.slice(0, 4))), 4)); g.setAttribute('aW', new T.InstancedBufferAttribute(new Float32Array(fl.flatMap(f => f.slice(4, 6))), 2)); g.instanceCount = fl.length;
    const m = ctx.keep(new T.ShaderMaterial({ uniforms: share, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: 'attribute vec4 aP; attribute vec2 aW; uniform float uCut, uLow; uniform vec2 uCam; varying vec2 vU; varying float vS, vA; void main() { vU = position.xy + vec2(0.5, 0.0); vS = fract(aP.x * 3.17 + aP.z * 1.37) * 20.0; float s = aP.w; vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 p = aP.xyz + rt * position.x * s * 0.95 + vec3(0.0, position.y * s * 1.45, 0.0); vA = 1.0 - uCut * smoothstep(0.3, -0.25, dot(aW, uCam)) * step(0.01, dot(aW, aW)) * step(0.9, aP.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (gl_Position.w > 1.01) vA *= smoothstep(46.0, 24.0, gl_Position.w); }',
      fragmentShader: `uniform float uTimeC; varying vec2 vU; varying float vS, vA; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { float t = uTimeC * 1.7 + vS, y = vU.y; float x = (vU.x - 0.5) * 2.0 + (n(vec2(y * 2.2 - t, vS)) - 0.5) * 0.9 * y; float f = n(vec2(x * 2.6 + vS, y * 2.6 - t * 1.6)) * 0.6 + n(vec2(x * 6.0 - vS, y * 5.0 - t * 2.6)) * 0.4; float body = (1.0 - abs(x) * (1.15 + y * 1.5)) * (1.0 - y) * 1.5 * smoothstep(0.0, 0.1, y + 0.03); float a = smoothstep(0.28, 0.62, body * 0.75 + f * 0.62 - y * 0.2); a *= smoothstep(1.0, 0.75, abs(vU.x - 0.5) * 2.0) * smoothstep(1.0, 0.8, y);
        vec3 c = mix(vec3(0.95, 0.10, 0.01), vec3(1.25, 0.5, 0.06), smoothstep(0.35, 0.75, body * 0.7 + f * 0.4)); c = mix(c, vec3(1.5, 1.0, 0.42), smoothstep(0.75, 1.15, body * 0.8 + f * 0.45)); gl_FragColor = vec4(c, a * 0.85 * vA); }` }));
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; o.name = 'ember-flames'; ctx.add(o);
  }
  // the air over the lava glows and shivers: a low curtain along every shore
  if (floor.pitKind) { const m = fill(floor, k => Math.min(floor.pit[k] + 0.1, floor.rock[k] + 0.2) * -1 > 0 && floor.rock[k] > -0.1 ? 1 : -1), pos = [], uv = [], idx = []; for (const run of runs(m)) { const n = run.v.length; let al = 0; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n], x = m.pos[v * 2], z = m.pos[v * 2 + 1], [gx, gz] = gradient(floor, floor.pit, x, z, 0.6); if (i) { const u = run.v[(i - 1) % n]; al += Math.hypot(x - m.pos[u * 2], z - m.pos[u * 2 + 1]); } const b = pos.length / 3; for (const q of [0, 1]) { pos.push(x - gx * 0.45, LEVEL + q * 2.9, z - gz * 0.45); uv.push(al, q); } if (i) idx.push(b - 2, b, b - 1, b, b + 1, b - 1); } }
    const g = ctx.keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const mt = ctx.keep(new T.ShaderMaterial({ uniforms: share, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vU; varying float vF; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vF = gl_Position.w > 1.01 ? smoothstep(44.0, 16.0, gl_Position.w) * smoothstep(1.0, 3.0, gl_Position.w) : 0.7; }', fragmentShader: 'uniform float uTimeC; varying vec2 vU; varying float vF; void main() { float w = sin(vU.x * 2.1 + uTimeC * 0.9 + sin(vU.x * 0.7 - uTimeC * 0.4) * 2.0) * 0.5 + 0.5, s = sin(vU.x * 6.3 - uTimeC * 1.6 + vU.y * 3.0) * 0.5 + 0.5; float a = pow(clamp(1.0 - vU.y, 0.0, 1.0), 2.2) * (0.35 + 0.45 * w + 0.2 * s); gl_FragColor = vec4(vec3(1.0, 0.26, 0.035) * 0.26, a * vF); }' }));
    const o = new T.Mesh(g, mt); o.renderOrder = 4; o.name = 'ember-haze'; ctx.add(o); }
  live.push(() => { px.uPx.value = innerHeight * Math.min(2, devicePixelRatio || 1); });
}
