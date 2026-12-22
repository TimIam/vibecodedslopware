// The Fungal Deeps: how it looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
//
// A mushroom hall under a bog. Everything that glows takes its colour from where it stands: each room has a main hue
// and an accent (hues()), baked with the way to the boss into two small maps every shader here reads. So a room is one
// idea of colour, its light and its mushrooms agree, and the light in the rock can run toward the boss from anywhere.
//   uFlowA  r: metres to walk to the boss room, gba: the main hue there      uFlowB  rgb: the accent, a: 1 in the boss room
//   uTrail  the last steps of the hero (x, z, how fresh): small things light as you come near and dim behind you
import * as THREE from 'three';
import { rng } from '../rng.js';
import { rockAt, pitAt, walkAt, gradient, segDist, roomAt, ceilingAt } from '../cave.js';
import * as Geo from './fungal_deeps-geo.js';

const { clamp, lerp, smooth, place } = Geo, TAU = Math.PI * 2, TRAIL = 10;
const TEAL = '#18e8bc', CYAN = '#1fa8ff', VIOLET = '#8a4bff', HOT = '#ff5a4a', PINK = '#ff4fa0', AQUA = '#38f0e8';
const HUES = { start: [TEAL, HOT], side: [HOT, AQUA], gulf: [AQUA, PINK], lair: [VIOLET, PINK], boss: [CYAN, PINK] }, DENS = [[CYAN, HOT], [TEAL, VIOLET], [VIOLET, AQUA]];
const hues = n => HUES[n.type] || DENS[n.act % 3];

const U = { uFlowA: { value: null }, uFlowB: { value: null }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector3(0, 0, 0)) }, uBoss: { value: new THREE.Vector4() }, uBreath: { value: 0 } };
const PARS = /* glsl */`
  uniform sampler2D uFlowA, uFlowB; uniform vec3 uTrail[${TRAIL}]; uniform vec4 uBoss;
  vec4 fungA(vec2 p) { return texture2D(uFlowA, caveUv(p)); }
  vec4 fungB(vec2 p) { return texture2D(uFlowB, caveUv(p)); }
  float fungBreath(vec2 p) { return 0.5 + 0.5 * sin(uTimeC * 1.05 + caveNoise(p * 0.13) * 9.0); }                  // slow, and never two places at once
  float fungPulse(float d) { float w = fract(d / 26.0 + uTimeC * 0.13); return smoothstep(0.0, 0.05, w) * pow(1.0 - w, 3.0) * 1.35; }      // light that runs to the boss
  float fungNear(vec2 p, float r) { float a = 0.0; for (int i = 0; i < ${TRAIL}; i++) a = max(a, uTrail[i].z * smoothstep(r, r * 0.25, distance(p, uTrail[i].xy))); return a; }
  float fungVein(vec2 p) { p += (vec2(caveNoise(p * 0.8), caveNoise(p * 0.8 + 31.0)) - 0.5) * 1.5; float a = abs(caveNoise(p * 0.45) - 0.5), b = abs(caveNoise(p * 1.15 + 9.0) - 0.5); return max(smoothstep(0.03, 0.0, a), 0.55 * smoothstep(0.035, 0.0, b)); }
  float fungStars(vec2 p) { vec2 q = p * 2.1, i = floor(q), f = fract(q) - 0.5; float h = caveHash(i); vec2 o = vec2(caveHash(i + 7.0), caveHash(i + 19.0)) * 0.6 - 0.3; float c = smoothstep(0.35, 0.7, caveNoise(p * 0.32)); return step(0.62, h) * smoothstep(0.11 * (0.4 + h), 0.0, length(f - o)) * c * (0.6 + 0.4 * sin(uTimeC * (0.6 + h) + h * 40.0)); }
  // what stands between the eye and the hero goes thin
  float fungVeil(vec3 w, float above, float r0, float r1) {
    vec3 h = vec3(uHero.x, 1.0, uHero.y), c = above > 0.5 ? normalize(vec3(uCam.x * 1.4142, 1.12, uCam.y * 1.4142)) * 60.0 : cameraPosition - h; float l = length(c); c /= max(l, 0.001);
    vec3 q = w - h; float t = dot(q, c); return t > 0.7 && l > 1.5 ? smoothstep(r0, r1, length(q - c * t)) : 1.0; }
  float fungDither(vec2 s) { return fract(52.9829189 * fract(dot(s, vec2(0.06711056, 0.00583715)))); }`;

// ------------------------------------------------------------------ the two maps
function flowMaps(ctx) {
  const { floor } = ctx, step = 2, W = Math.ceil(floor.w / step), H = Math.ceil(floor.h / step), dist = new Float32Array(W * H).fill(1e6), boss = floor.rooms.at(-1), heap = [], h16 = THREE.DataUtils.toHalfFloat;
  const at = (i, j) => floor.rock[Math.min(floor.h - 1, j * step) * floor.w + Math.min(floor.w - 1, i * step)], cost = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = at(i, j); cost[j * W + i] = v > 0 ? 1 : v > -7 ? 3 - v * 0.4 : 0; }
  // Dijkstra with whole-metre buckets: exact enough for light
  const buckets = [], put = (k, d) => { const b = d | 0; (buckets[b] ||= []).push(k); };
  { const i = Math.round((boss.cx - floor.ox) / step / floor.cell), j = Math.round((boss.cz - floor.oz) / step / floor.cell), k = j * W + i; dist[k] = 0; put(k, 0); }
  for (let b = 0; b < buckets.length; b++) for (const k of buckets[b] || heap) { const d = dist[k]; if ((d | 0) !== b) continue; const x = k % W, z = (k / W) | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const X = x + p, Z = z + q; if ((!p && !q) || X < 0 || Z < 0 || X >= W || Z >= H) continue; const n = Z * W + X, c = cost[n]; if (!c) continue; const e = d + c * (p && q ? 1.4142 : 1); if (e < dist[n] - 1e-4) { dist[n] = e; if (e < 900) put(n, e); } } }
  const A = new Uint16Array(W * H * 4), B = new Uint16Array(W * H * 4), rooms = floor.rooms.map(n => ({ n, c: hues(n).map(c => new THREE.Color(c)) })), one = h16(1);
  for (let k = 0; k < W * H; k++) {
    const x = floor.ox + (k % W) * step * floor.cell, z = floor.oz + ((k / W) | 0) * step * floor.cell; let w = 0; const s = [0, 0, 0, 0, 0, 0, 0];
    for (const { n, c } of rooms) { const d = Math.max(0, Math.hypot(x - n.cx, z - n.cz) - n.r * 0.8), v = 1 / (1 + d * d * d * 0.05); w += v; s[0] += c[0].r * v; s[1] += c[0].g * v; s[2] += c[0].b * v; s[3] += c[1].r * v; s[4] += c[1].g * v; s[5] += c[1].b * v; if (n === boss) s[6] += v; }
    A[k * 4] = h16(Math.min(900, dist[k])); for (let m = 0; m < 3; m++) { A[k * 4 + 1 + m] = h16(s[m] / w); B[k * 4 + m] = h16(s[3 + m] / w); } B[k * 4 + 3] = h16(s[6] / w);
  }
  const tex = d => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return ctx.keep(t); };
  U.uFlowA.value = tex(A); U.uFlowB.value = tex(B); U.uBoss.value.set(boss.cx, boss.cz, boss.r, 0);
}

// ------------------------------------------------------------------ the flesh every growing thing is made of
// opts: wall (it stands with its back to a wall: it sinks away when that wall is cut down), veil, tiny (lights when you come near), lamp (its own colour), tall
function flesh(ctx, opts = {}) {
  const key = 'fung' + JSON.stringify(opts); if (ctx.parts[key]) return ctx.parts[key];
  const vertex = /* glsl */`
    vG = aG; vec2 fo = vec2(0.0); vec3 fw = transformed; float fs = 1.0;
    #ifdef USE_INSTANCING
      fo = instanceMatrix[3].xz; fs = length(instanceMatrix[1].xyz); vec2 fn = normalize(instanceMatrix[2].xz);
    #else
      vec2 fn = vec2(0.0, 1.0);
    #endif
    { vec4 a = fungA(fo), b = fungB(fo); vHueA = a.gba; vHueB = b.rgb; vNear = fungNear(fo, ${opts.tiny ? '3.4' : '4.5'}); vBr = fungBreath(fo) ; vDist = a.r; }
    float sw = transformed.y; transformed.x += sin(uTimeC * 0.9 + fo.x + sw * 0.6) * 0.006 * sw * sw${opts.sway ? ' * 3.0' : ''}; transformed.z += cos(uTimeC * 0.7 + fo.y + sw * 0.5) * 0.005 * sw * sw${opts.sway ? ' * 3.0' : ''};
    ${opts.tiny ? 'transformed *= 0.82 + 0.3 * vNear;' : ''}
    ${opts.wall ? `transformed *= mix(1.0, ${opts.wall}, uCut * smoothstep(0.32, -0.05, dot(fn, uCam)));` : ''}
    ${opts.high ? 'transformed *= mix(0.0, 1.0, step(0.98, caveCut(fn)));' : ''}`;
  const m = ctx.material({ surface: opts.surface || 'srfw_mushroom_cap', key, uniforms: U, vertex,
    pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG;\n#endif\n varying vec3 vG, vHueA, vHueB; varying float vNear, vBr, vDist;`,
    fragment: `${opts.veil ? `{ float ab = step(0.5, uCut), v = fungVeil(vCave, ab, mix(0.3, ${opts.veil}, ab), mix(0.85, ${opts.veil} + 1.3, ab)); ${opts.tall ? 'v = min(v, 1.0 - uCut * smoothstep(3.6, 6.2, vCave.y));' : ''} if (v < 0.98 && v < fungDither(gl_FragCoord.xy)) discard; }` : ''}
      vec3 fHue = mix(vHueA, vHueB, vG.y); ${opts.lamp ? '' : 'diffuseColor.rgb *= mix(vec3(1.0), 0.35 + fHue * 1.5, vG.z);'}`,
    rough: 'roughnessFactor = min(roughnessFactor, 0.62);',
    emissive: opts.lamp ? 'totalEmissiveRadiance += diffuseColor.rgb * vG.x * (1.5 + 0.35 * vBr);'
      : opts.tiny ? 'totalEmissiveRadiance += fHue * vG.x * (0.10 + 0.12 * vBr + 1.9 * vNear);'
      : 'totalEmissiveRadiance += fHue * vG.x * (0.62 + 0.55 * vBr + 0.45 * vNear + 0.5 * fungPulse(vDist));',
    // thin flesh lets the light under it through, and its edge catches what glows behind
    light: 'vec3 fV = normalize(vViewPosition); float fr = pow(1.0 - clamp(abs(dot(fV, normal)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse += (caveLight(vCave, -caveN) * 0.35 + fHue * fr * 0.22) * diffuseColor.rgb;',
  }, { side: THREE.DoubleSide, roughness: 0.6 });
  return (ctx.parts[key] = m);
}
const grow = (ctx, make, opts, more = {}) => [{ geometry: make(rng(ctx.floor.seed * 3 + 11)).geometry(ctx.keep), material: flesh(ctx, opts), ...more }];

// ------------------------------------------------------------------ ground, rock and roof
const GROUND = /* glsl */`
  vec2 fp = vCave.xz; vec4 fA = fungA(fp), fB = fungB(fp); float fn1 = caveNoise(fp * 0.33), fn2 = caveNoise(fp * 1.9 + 4.0);
  float fMoss = smoothstep(0.35, 0.75, fn1 * 0.75 + fn2 * 0.3 + smoothstep(1.6, 0.0, cf.r) * 0.3);
  float fWet = smoothstep(0.50, 0.66, caveNoise(fp * 0.27 + 17.0) * 0.8 + fn2 * 0.2) * smoothstep(0.2, 0.9, cf.r) * (1.0 - smoothstep(-0.3, 0.6, cf.b));
  float fSp = smoothstep(-0.15, 0.55, cf.b + (fn2 - 0.5) * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 1.35, 1.05), fMoss * 0.7);
  diffuseColor.rgb *= mix(1.0, 0.38, fWet);
  float fV = fungVein(fp) * (1.0 - fWet * 0.6), fPl = fungPulse(fA.r + fn1 * 3.0), fN = fungNear(fp, 2.6);
  // the spore beds: a pale felt of threads, set with little lamps
  vec2 fPod = vec2(9.0, 0.0);
  if (fSp > 0.01) { vec2 q = fp * 2.3, i0 = floor(q); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = i0 + vec2(float(x), float(y)), o = i + 0.5 + (vec2(caveHash(i), caveHash(i + 5.3)) - 0.5) * 0.75; float h = caveHash(i + 11.0), d = length(q - o) / (0.16 + 0.26 * h); if (d < fPod.x) fPod = vec2(d, h); } diffuseColor.rgb = mix(diffuseColor.rgb, (vec3(0.05, 0.035, 0.075) + fB.rgb * 0.05) * (0.6 + 0.8 * fn2), fSp * 0.85); }`;
const ROCK = /* glsl */`
  vec4 fA = fungA(vCave.xz), fB = fungB(vCave.xz); vec2 fq = vec2(vAl.x, vCave.y); float fn1 = caveNoise(fq * vec2(0.4, 0.55) + 3.0), fn2 = caveNoise(fq * 1.8);
  float fMoss = smoothstep(0.45, 0.8, fn1 * 0.8 + fn2 * 0.35 + smoothstep(1.2, 0.0, vCave.y) * 0.25);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 1.3, 1.1), fMoss * 0.75); diffuseColor.rgb *= 0.55 + 0.6 * smoothstep(0.0, 1.4, vCave.y);
  float fV = fungVein(fq * vec2(0.8, 1.0));`;

const view = {
  look: {
    theme: { hemi: ['#4a5c9a', '#1a3038', 0.55], key: ['#6f86d8', 0.42], sunEl: 62, exposure: 1.02, sat: 1.12, contrast: 1.06, vignette: 0.32, bloom: 0.75, bg: '#04060d', fog: '#0b1a2c', fogTop: 0.6, fogNear: 6, fogFar: 44, haze: null, shade: '#2a2a66', glow: '#b8fff0', mist: 0.2, mistH: 0.5, mistColor: '#1f4a5c', weather: [] },
    hero: ['#ffe2c0', 3.4],
    light: { power: 1.15, reach: 11, ambient: '#0a1020', real: 9, realReach: 11, steady: true },
  },
  surfaces: {
    floor: { surface: 'stone_smooth', color: '#3d4358', color2: '#2a3148', uniforms: U, pars: PARS, fragment: GROUND,
      rough: 'roughnessFactor = mix(mix(roughnessFactor, 0.55, 0.5), 0.09, fWet);',
      emissive: `totalEmissiveRadiance += fA.gba * fV * (0.05 + fPl * 0.75 + fN * 0.5);
        if (fSp > 0.01) { float pod = smoothstep(1.0, 0.55, fPod.x), halo = exp(-fPod.x * 1.3); totalEmissiveRadiance += fB.rgb * fSp * (pod * (0.35 + 0.5 * fungBreath(fp + fPod.y * 40.0) + 1.5 * fN) * (0.5 + fPod.y) + halo * 0.13); }
        float fE = smoothstep(0.55, 0.0, cf.g) * step(0.0, cf.g + 0.2); totalEmissiveRadiance += fB.rgb * fE * 0.35;
        // under the mother: the light falls through her gills and turns with them
        { vec2 q = fp - uBoss.xy; float d = length(q) / uBoss.z, a = atan(q.y, q.x); if (d < 1.1) { float g = pow(0.5 + 0.5 * sin(a * 30.0 + sin(d * 5.0) * 1.2), 3.0) * smoothstep(1.05, 0.7, d) * smoothstep(0.06, 0.3, d), w = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(d * 9.0 + uTimeC * 1.1), 2.0); totalEmissiveRadiance += mix(fA.gba, vec3(0.45, 0.16, 1.0), smoothstep(0.2, 0.9, d)) * g * w * 0.085; } }`,
      // a wet floor shows the light above it, smeared and shaking
      light: /* glsl */`{ vec3 V = normalize(cameraPosition - vCave); vec2 rp = (vec2(caveNoise(vCave.xz * 5.0 + uTimeC * 0.35), caveNoise(vCave.xz * 5.0 + 40.0 - uTimeC * 0.3)) - 0.5) * 0.16;
        vec2 ci = floor(vCave.xz * 0.7), cf2 = fract(vCave.xz * 0.7) - 0.5; float ch = caveHash(ci), rt = fract(uTimeC * 0.35 + ch * 7.0), rd = length(cf2 - (vec2(ch, caveHash(ci + 3.0)) - 0.5) * 0.4); float ring = sin((rd - rt * 0.5) * 60.0) * smoothstep(0.07, 0.0, abs(rd - rt * 0.42)) * (1.0 - rt) * step(0.55, ch); rp += normalize(cf2 + 0.001) * ring * 0.22 * fWet;
        vec3 N = normalize(vec3(rp.x, 1.0, rp.y) + (caveN - vec3(0.0, 1.0, 0.0)) * 0.35), R = reflect(-V, N); R.y = max(R.y, 0.16); float F = 0.10 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 h1 = vCave + R * min(3.0 / R.y, 9.0), h0 = vCave + R * min(1.2 / R.y, 4.0); vec3 c1 = texture2D(uLightC, caveUv(h1.xz)).rgb, c0 = texture2D(uLightC, caveUv(h0.xz)).rgb; vec3 rc = (c1 * c1 + c0 * c0) * 3.0; rc += fungA(h1.xz).gba * fungStars(h1.xz) * 2.4 * (1.0 - uCut);
        reflectedLight.indirectSpecular += rc * F * (fWet * 1.5 + 0.10); reflectedLight.indirectDiffuse *= 0.86 + 0.28 * fungBreath(vCave.xz); }` },
    wall: { surface: 'stone_smooth', color: '#4b4a72', low: '#1f2a3a', uniforms: U, pars: `${PARS}\n varying vec2 vAl;`, vertex: 'vAl = uv;', fragment: ROCK,
      rough: 'roughnessFactor = mix(roughnessFactor, 0.35, 0.45 * (1.0 - fMoss));',
      emissive: `{ float up = smoothstep(4.3, 2.2, vCave.y); totalEmissiveRadiance += fA.gba * fV * (0.07 + fungPulse(fA.r + fn1 * 3.0) * 1.15) * (0.4 + 0.6 * up); totalEmissiveRadiance += fB.rgb * smoothstep(0.35, 0.0, vCave.y) * 0.05 * fn2; }`,
      light: 'reflectedLight.indirectDiffuse *= 0.86 + 0.28 * fungBreath(vCave.xz);' },
    cap: { surface: 'moss', color: '#24344a', dark: '#05070f', rough: 1.25, params: {}, fragment: '' },
    ceiling: { surface: 'stone_smooth', color: '#3a3860', light: '' },
    pit: { depth: 5.5, top: '#3a3c62', deep: '#2a1038', surface: 'stone_smooth', glow: '#ff4fa0' },
  },
  models: {
    giant: ctx => grow(ctx, Geo.giant, { wall: 0.3, veil: 1.2 }),
    umbrella: ctx => grow(ctx, Geo.umbrella, { veil: 2.4 }),
    trio: ctx => grow(ctx, Geo.trio, { wall: 0.6, veil: 0.6 }),
    shelves: ctx => grow(ctx, Geo.shelves, { wall: 0.3, veil: 0.6 }),
    coral: ctx => grow(ctx, Geo.coral, { wall: 0.7 }),
    puffs: ctx => grow(ctx, Geo.puffs, {}),
    lantern: ctx => grow(ctx, Geo.lantern, { lamp: 1, wall: 0.45 }, { cast: false }),
    pillar: ctx => grow(ctx, Geo.pillar, { veil: 1.4, tall: 1 }),
    mother: ctx => { const n = ctx.floor.rooms.at(-1), p = ctx.floor.props.find(p => p.name === 'mother'), len = Math.hypot(n.cx - p.x, n.cz - p.z); p.rot = Math.atan2(n.cx - p.x, n.cz - p.z); return [{ geometry: Geo.motherStem(rng(5), len, 11.2).geometry(ctx.keep), material: flesh(ctx, { veil: 2.2, tall: 1 }) }]; },
    parcels: ctx => { const [box, g] = Geo.parcels(rng(77)); return [{ geometry: box.geometry(ctx.keep), material: paper(ctx) }, { geometry: g.geometry(ctx.keep), material: flesh(ctx, {}), cast: false }]; },
    desk: ctx => { const [w, p, g] = Geo.desk(rng(99)); return [{ geometry: w.geometry(ctx.keep), material: ctx.parts.fwood ||= ctx.material({ surface: 'srfw_timber', key: 'fwood' }, { side: THREE.DoubleSide }) }, { geometry: p.geometry(ctx.keep), material: paper(ctx) }, { geometry: g.geometry(ctx.keep), material: flesh(ctx, {}), cast: false }, sign(ctx)]; },
  },
  bridge,
  extraLights(floor, r) {
    const out = [], c = (n, k) => hues(n)[k];
    for (const p of floor.props) { const n = roomAt(floor, p.x, p.z), fx = Math.sin(p.rot), fz = Math.cos(p.rot);
      if (p.name === 'giant') out.push({ x: p.x + fx * 1.2, z: p.z + fz * 1.2, y: 3.3 * p.s, color: c(n, 0), power: 1.5, reach: 9, steady: true });
      else if (p.name === 'umbrella') out.push({ x: p.x + 0.6, z: p.z, y: 3.7, color: c(n, 0), power: 1.7, reach: 9.5, steady: true });
      else if (p.name === 'coral') out.push({ x: p.x + fx * 0.5, z: p.z + fz * 0.5, y: 0.8, color: c(n, 1), power: 0.8, reach: 5.5, steady: true });
      else if (p.name === 'puffs') out.push({ x: p.x, z: p.z, y: 0.7, color: c(n, 1), power: 0.4, reach: 4, steady: true });
      else if (p.name === 'pillar') for (const a of [0.8, 3.9]) out.push({ x: p.x + Math.cos(a) * 1.7, z: p.z + Math.sin(a) * 1.7, y: 2.6, color: c(n, a > 2 ? 1 : 0), power: 1.3, reach: 10, steady: true });
      else if (p.name === 'desk') out.push({ x: p.x + fx * 1.4, z: p.z + fz * 1.4, y: 2.4, color: '#ffb070', power: 1.0, reach: 7, steady: true });
    }
    // the pits light the rock above them
    const got = []; for (let j = 4; j < floor.h - 4; j += 3) for (let i = 4; i < floor.w - 4; i += 3) { const k = j * floor.w + i, x = floor.ox + i * floor.cell, z = floor.oz + j * floor.cell; if (floor.pit[k] > -0.7 || floor.rock[k] < 0.6 || got.some(g => Math.hypot(g.x - x, g.z - z) < 4.6)) continue; got.push({ x, z }); out.push({ x, z, y: -1, color: c(roomAt(floor, x, z), 1), power: 0.85, reach: 7.5, steady: true }); }
    const b = floor.rooms.at(-1); out.push({ x: b.cx, z: b.cz, y: 7, color: '#58c8ff', power: 1.7, reach: 20, steady: true });
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, x = b.cx + Math.cos(a) * b.r * 0.62, z = b.cz + Math.sin(a) * b.r * 0.62; if (rockAt(floor, x, z) > 0.5) out.push({ x, z, y: 5, color: k % 2 ? VIOLET : CYAN, power: 1.0, reach: 11, steady: true }); }
    return out;
  },
  build,
};
export default view;

function paper(ctx) { return ctx.parts.fpaper ||= ctx.material({ surface: 'srfw_paper', key: 'fpaper', uniforms: U, pars: PARS, fragment: 'diffuseColor.rgb *= mix(vec3(0.42, 0.62, 0.6), vec3(1.0), smoothstep(0.0, 0.8, vCave.y + (caveNoise(vCave.xz * 6.0) - 0.5) * 0.7));' }, { side: THREE.DoubleSide, roughness: 0.9 }); }
function sign(ctx) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#20362f'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#7ab89a'; g.lineWidth = 6; g.strokeRect(9, 9, 494, 110);
  g.fillStyle = '#d8ffe8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 74px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('RETURNS', 256, 58); g.font = '600 22px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillStyle = '#8fd0b0'; g.fillText('PLEASE TAKE A SPORE AND WAIT', 256, 103);
  const r = rng(4); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${18 + r() * 20 | 0},${34 + r() * 30 | 0},${40 + r() * 20 | 0},${0.25 + r() * 0.5})`; const e = r(); g.beginPath(); g.arc(e < 0.5 ? r() * 512 : (r() < 0.5 ? r() ** 2 * 90 : 512 - r() ** 2 * 90), e < 0.5 ? (r() < 0.5 ? r() ** 2 * 26 : 128 - r() ** 2 * 26) : r() * 128, 2 + r() * 7, 0, TAU); g.fill(); }
  const t = ctx.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.7 }), { key: 'fsign' }));
  return { geometry: ctx.keep(new THREE.PlaneGeometry(2.42, 0.6).applyMatrix4(place(0, 2.84, -0.14, 0.06, 0, 0.035))), material: m, cast: false };
}

// ------------------------------------------------------------------ bridges: a row of caps grown up out of the pit, or a plait of living rope
function bridge(ctx, b) {
  const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), r = rng((b.a[0] * 31 + b.a[1] * 17) | 0), S = new Geo.Shape(), caps = ctx.floor.bridges.indexOf(b) % 2 === 0, ux = (b.b[0] - b.a[0]) / L, uz = (b.b[1] - b.a[1]) / L;
  if (caps) {
    const n = Math.round((L - 0.4) / 1.55); for (let k = 0; k <= n; k++) { const z = -L / 2 + 0.2 + k / n * (L - 0.4), R = 1.3 + r() * 0.14, x = (r() - 0.5) * 0.12, y = -0.075 + (k % 2) * 0.035;
      S.at(place(x, y - 0.26, z)).cap({ R, H: 0.28, droop: 0.12, rs: 0.3, seg: 30, rows: 8, power: 7, blades: 40, spots: 0, r, deep: 0.16, wave: 0.02, top: '#4c4380', rim: '#b0a4dc', skinGlow: 0.03, rimGlow: 1.1, accent: k % 3 === 1 ? 1 : 0 });
      S.at(place(x, 0, z)).tube(6, 10, t => ({ x: Math.sin(t * 2) * 0.2, y: -0.4 - t * 5, r: 0.26 + t * t * 0.35 }), () => [0.3, 0.27, 0.45], t => [0.25 * (1 - t), 0, 0.7], { flip: false }); }
  } else {
    for (let k = 0; k < 11; k++) { const x0 = (k / 10 - 0.5) * 2.1, pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push([x0 + Math.sin(t * 7 + k * 1.9) * 0.16, -0.17 - Math.abs(x0) * -0.02 - 0.05 * Math.sin(t * Math.PI) + 0.035 * Math.sin(t * 11 + k * 2.3), (t - 0.5) * (L + 0.8)]); } S.limb(pts, 0.17, 0.17, k % 3 ? '#584c7c' : '#7a6ca4', t => [0.05 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 26 + k * 2), 8), k % 4 === 1 ? 1 : 0, 0.5], 7); }
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push([s * (1.2 + 0.05 * Math.sin(t * 9)), 0.02 + 0.09 * Math.sin(t * 13 + s), (t - 0.5) * (L + 1.4)]); } S.limb(pts, 0.15, 0.15, '#8a7ab8', t => [0.25 + 0.4 * Math.sin(t * 20) ** 4, s > 0 ? 1 : 0, 0.7], 8); }
    const V = Geo.threads(r, 22, L - 1, 2.2, 0.1); S.at(null); for (const s of [-1.22, 1.22]) { const o = S.n; for (let i = 0; i < V.n; i++) { S.p.push(s + V.p[i * 3 + 2], V.p[i * 3 + 1] - 0.3, V.p[i * 3]); S.c.push(V.c[i * 3], V.c[i * 3 + 1], V.c[i * 3 + 2]); S.g.push(V.g[i * 3], V.g[i * 3 + 1], V.g[i * 3 + 2]); } for (const i of V.i) S.i.push(o + i); }
  }
  const im = new THREE.InstancedMesh(S.geometry(ctx.keep), flesh(ctx, {}), 1); im.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.atan2(ux, uz)).setPosition((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2)); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.name = 'cave-bridge'; return im;
}

// ------------------------------------------------------------------ all the rest: roof, mother's cap, veils, pit, tinies, spores
function build(ctx) {
  const { floor, r, low, add, keep } = ctx, ground = [], boss = floor.rooms.at(-1);         // ground: what is only there for the cameras on the ground
  const cells = (step, fn) => { for (let j = 2; j < floor.h - 2; j += step) for (let i = 2; i < floor.w - 2; i += step) fn(floor.ox + (i + (r() - 0.5) * step) * floor.cell, floor.oz + (j + (r() - 0.5) * step) * floor.cell, j * floor.w + i); };
  const hide = list => { ground.push(...list); return list; };

  // ---- veils of threads: along the tops of the walls, and from the roof
  { const drape = [], hang = [];
    cells(3, (x, z, k) => { const v = floor.rock[k]; if (v < 0.15 || v > 1.3 || r() > (low ? 0.07 : 0.15)) return; const [gx, gz] = gradient(floor, floor.rock, x, z), d = rockAt(floor, x, z), X = x + gx * (0.32 - d), Z = z + gz * (0.32 - d); if (floor.lights.some(l => Math.hypot(l.x - X, l.z - Z) < 1.6)) return; drape.push({ x: X, z: Z, y: 4.15, rot: Math.atan2(gx, gz), s: 0.8 + r() * 0.5 }); });
    cells(4, (x, z, k) => { const v = floor.rock[k]; if (v < 1 || r() > (low ? 0.05 : 0.1)) return; const n = roomAt(floor, x, z), top = ceilingAt(floor, x, z); if (n === boss && Math.hypot(x - n.cx, z - n.cz) < n.r * 0.75) return; const s = Math.min(1.7, (top - 2.5) / 2.5); if (s < 0.5) return; hang.push({ x, z, y: top - 0.1, rot: r() * TAU, s }); });
    const g = Geo.threads(rng(21), low ? 9 : 15, 2.2, 2.3).geometry(keep), h = Geo.threads(rng(22), low ? 8 : 14, 1.7, 2.4, 0.9).geometry(keep);
    ctx.instances('drape', [{ geometry: g, material: flesh(ctx, { high: 1, sway: 0, surface: 'srfw_wax' }) }], drape, { cast: false }); hide(ctx.instances('hang', [{ geometry: h, material: flesh(ctx, { surface: 'srfw_wax' }) }], hang, { cast: false }));
  }
  // ---- the mother's cap: it is the roof of her hall
  { const S = new Geo.Shape(), R = boss.r + 2.2, NA = 72, NR = 14, stem = floor.props.find(p => p.name === 'mother');
    const roof = (a, u) => { const x = boss.cx + Math.sin(a) * u * R, z = boss.cz + Math.cos(a) * u * R; return Math.min(11.4 - 4.6 * Math.pow(u, 2.4), ceilingAt(floor, x, z) - 0.45); }, hue = u => smooth(0.25, 0.95, u) * 0.55;
    for (let q = 0; q <= NR; q++) for (let s = 0; s <= NA; s++) { const u = 0.04 + 0.96 * q / NR, a = s / NA * TAU; S.vert(boss.cx + Math.sin(a) * u * R, roof(a, u) + 0.06, boss.cz + Math.cos(a) * u * R, [0.3, 0.3, 0.42], [0.10 + 0.12 * (1 - u), hue(u), 1]); }
    for (let q = 0; q < NR; q++) for (let s = 0; s < NA; s++) { const k = q * (NA + 1) + s; S.quad(k, k + NA + 1, k + NA + 2, k + 1); }
    const blades = low ? 110 : 190; for (let k = 0; k < blades; k++) { const a = (k + 0.5) / blades * TAU, from = k % 4 === 0 ? 0.1 : k % 2 ? 0.52 : 0.27, b = S.n, N = 14, wob = r() * TAU; for (let m = 0; m <= N; m++) { const t = m / N, u = lerp(from, 1, t), A = a + 0.035 * Math.sin(u * 7 + wob), y = roof(A, u), d = (0.85 + 0.25 * Math.sin(wob)) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)), 0.7), x = boss.cx + Math.sin(A) * u * R, z = boss.cz + Math.cos(A) * u * R; S.vert(x, y + 0.08, z, [0.4, 0.4, 0.55], [0.12, hue(u), 1]); S.vert(x, y - d, z, [0.6, 0.6, 0.75], [0.75 + 0.35 * Math.sin(k * 2.4), hue(u), 1]); } for (let m = 0; m < N; m++) S.quad(b + m * 2, b + m * 2 + 1, b + m * 2 + 3, b + m * 2 + 2); }
    const m = new THREE.Mesh(S.geometry(keep), gills(ctx)); m.name = 'cave:mothercap'; m.castShadow = false; m.receiveShadow = false; add(m); ground.push(m); if (!stem) console.warn('[aotd] the mother has no stalk here');
    // rain of long threads round the rim of the hall
    const it = []; for (let k = 0; k < (low ? 14 : 30); k++) { const a = k / (low ? 14 : 30) * TAU + r() * 0.1, u = 0.6 + r() * 0.2, x = boss.cx + Math.sin(a) * u * boss.r, z = boss.cz + Math.cos(a) * u * boss.r; if (rockAt(floor, x, z) > 0.8) it.push({ x, z, y: ceilingAt(floor, x, z) - 0.8, rot: a, s: 1.25 + r() * 0.5 }); }
    hide(ctx.instances('rain', [{ geometry: Geo.threads(rng(23), 12, 1.5, 2.5, 0.4).geometry(keep), material: flesh(ctx, { surface: 'srfw_wax' }) }], it, { cast: false }));
  }
  // ---- the pit: caps that come up out of the glow, and the glow itself
  if (floor.pitKind) {
    const it = []; cells(3, (x, z) => { const d = pitAt(floor, x, z); if (d > -0.9 || rockAt(floor, x, z) < 0.6 || r() > 0.5) return; const s = 0.55 + r() * 0.75; if (d > -1.7 * s || it.some(p => Math.hypot(p.x - x, p.z - z) < 1.7 * (p.s + s) * 0.72) || floor.bridges.some(b => segDist(x, z, b.a, b.b) < 1.35 + 1.5 * s)) return; it.push({ x, z, y: -4.7 * s - 0.55 - r() * 1.6, rot: r() * TAU, s }); });
    ctx.instances('pitcap', [{ geometry: Geo.umbrella(rng(31)).geometry(keep), material: flesh(ctx, { deep: 1 }) }], it, { cast: false });
  }
  // ---- the little ones, thick along the walls and round every big thing
  { const kinds = [[], []], big = floor.props.filter(p => p.r > 0.3); let n = 0, max = low ? 500 : 1500;
    const put = (x, z, s) => { if (n >= max || pitAt(floor, x, z) < 0.25 || rockAt(floor, x, z) < 0.12 || Math.hypot(x - floor.start[0], z - floor.start[1]) < 1.5) return; n++; kinds[r() < 0.6 ? 0 : 1].push({ x, z, rot: r() * TAU, s }); };
    for (const p of big) { const m = low ? 2 : 4 + (r() * 4 | 0); for (let i = 0; i < m; i++) { const a = r() * TAU, d = p.r + 0.15 + r() * 0.7; put(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.6 + r() * 0.8); } }
    cells(2, (x, z, k) => { const v = floor.rock[k]; if (v < 0) return; const e = Math.min(v, floor.pit[k]), p = e < 1.2 ? 0.17 : 0.022; if (r() > p * (low ? 0.4 : 1)) return; const m = 1 + (r() * 4 | 0); for (let i = 0; i < m; i++) put(x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9, 0.55 + r() * 0.9); });
    kinds.forEach((it, k) => ctx.instances('tiny' + k, [{ geometry: Geo.tiny(rng(41 + k), k).geometry(keep), material: flesh(ctx, { tiny: 1 }) }], it, { cast: false }));
    // moss cushions and pebbles where the wall meets the floor
    const S = new Geo.Shape(), q = rng(8); for (let i = 0; i < 7; i++) S.drop((q() - 0.5) * 1.5, -0.03, (q() - 0.5) * 0.5, 0.12 + q() * 0.24, 0.55 + q() * 0.3, i % 3 ? '#223c40' : '#3c3858', [0.02, 0, 0.35], 8, 3);
    const seam = []; cells(2, (x, z, k) => { const v = floor.rock[k]; if (v < 0 || v > 0.9 || r() > (low ? 0.2 : 0.5)) return; const [gx, gz] = gradient(floor, floor.rock, x, z), d = rockAt(floor, x, z), X = x + gx * (0.1 - d), Z = z + gz * (0.1 - d); if (pitAt(floor, X, Z) > 0.5) seam.push({ x: X, z: Z, rot: Math.atan2(gx, gz) + (r() - 0.5) * 0.5, s: 0.7 + r() * 0.7 }); });
    ctx.instances('seam', [{ geometry: S.geometry(keep), material: flesh(ctx, { surface: 'srfw_moss' }) }], seam, { cast: false });
  }
  // ---- light standing under the great caps
  { const it = []; for (const p of floor.props) if (p.name === 'giant') it.push({ x: p.x + Math.sin(p.rot) * 0.8 * p.s, z: p.z + Math.cos(p.rot) * 0.8 * p.s, rot: p.rot, s: p.s, y: 0 }); else if (p.name === 'umbrella') it.push({ x: p.x + 0.3, z: p.z - 0.2, rot: p.rot, s: p.s * 1.1, y: 0 });
    const g = keep(new THREE.CylinderGeometry(1.55, 2.5, 3.3, 26, 1, true).translate(0, 1.7, 0));
    const m = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...ctx.U, ...U },
      vertexShader: `${ctx.GLSL}\n${PARS}\n varying vec3 vH, vN, vV; varying float vY, vB; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec2 o = instanceMatrix[3].xz, fn = normalize(instanceMatrix[2].xz); vH = fungA(o).gba; vB = fungBreath(o); vY = uv.y * (1.0 - uCut * smoothstep(0.32, -0.05, dot(fn, uCam))); vec4 v = viewMatrix * w; vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); vV = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-v.xyz); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'varying vec3 vH, vN, vV; varying float vY, vB; void main() { float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.7); gl_FragColor = vec4(vH * e * vY * vY * (0.10 + 0.07 * vB), 1.0); }' }));
    ctx.instances('shaft', [{ geometry: g, material: m, order: 4, receive: false }], it, { cast: false });
  }
  const air = spores(ctx);
  // ---- every frame
  const trail = U.uTrail.value; let lx = 1e9, lz = 0, head = 0; for (const t of trail) t.set(0, 0, 0);
  return {
    update(dt, { hero, camera, time, above }) {
      for (const m of ground) m.visible = !above;
      for (const t of trail) t.z = Math.max(0, t.z - dt / 3.2);
      if (hero) { if (Math.hypot(hero.x - lx, hero.z - lz) > 1.1) { head = (head + 1) % TRAIL; lx = hero.x; lz = hero.z; } trail[head].set(hero.x, hero.z, Math.min(1, trail[head].z + dt * 3 + dt / 3.2)); }
      ctx.U.uGlow.value = 1 + 0.05 * Math.sin(time * 1.05); air.update(dt, hero, camera, above);
    },
    dispose() { ctx.U.uGlow.value = 1; },
  };
}
// the gills overhead: waves of light run out from the stalk
function gills(ctx) {
  return ctx.material({ key: 'fgills', uniforms: U, pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG;\n#endif\n varying vec3 vG;`, vertex: 'vG = aG; transformed.y += sin(uTimeC * 0.5 + position.x * 0.3) * 0.05;', fragment: '',
    emissive: 'float gd = distance(vCave.xz, uBoss.xy); vec4 gA = fungA(uBoss.xy); float gw = pow(0.5 + 0.5 * sin(gd * 0.62 - uTimeC * 1.1), 3.0); vec3 gc = mix(gA.gba * vec3(0.7, 1.5, 1.0), vec3(0.42, 0.13, 1.0), clamp(vG.y * 1.8, 0.0, 1.0)); totalEmissiveRadiance += gc * vG.x * (0.35 + 0.95 * gw);' }, { side: THREE.DoubleSide, roughness: 0.6 });
}
// ------------------------------------------------------------------ spores: a cloud that wraps round the eye, turns away from the hero and rises out of the pits
function spores(ctx) {
  const n = ctx.low ? 500 : 1500, B = [30, 7, 30], P = new Float32Array(n * 3), S = new Float32Array(n * 2), r = rng(ctx.floor.seed + 5); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = r() * B[k]; S[i * 2] = r(); S[i * 2 + 1] = r(); }
  const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); const u = { ...ctx.U, ...U, uC: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(...B) }, uPx: { value: 1 }, uWake: { value: 0 } };
  const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `${ctx.GLSL}\n${PARS}\n attribute vec2 aS; uniform vec3 uC, uB; uniform float uPx, uWake; varying vec3 vC; varying float vA; void main() {
      float t = uTimeC; vec3 p = position + vec3(sin(t * 0.21 + aS.x * 40.0) * 0.9, t * (0.10 + 0.16 * aS.y), cos(t * 0.17 + aS.y * 40.0) * 0.9) + vec3(t * 0.05, 0.0, t * 0.03); vec3 o = uC - uB * 0.5; o.y = -2.5; p = o + mod(p - o, uB);
      vec3 f = caveField(p.xz); vA = smoothstep(0.0, 0.5, f.r) * mix(1.0, smoothstep(0.2, -0.3, f.g), step(p.y, 0.05)); float pitb = smoothstep(0.8, -0.8, f.g);
      vec2 d = p.xz - uHero.xy; float l = length(d) + 0.001, k = exp(-l * l * 0.55) * smoothstep(3.2, 1.5, p.y); p.xz += (d / l * 1.25 + vec2(-d.y, d.x) / l * (0.9 + 0.8 * uWake)) * k; p.y += k * 0.5 * aS.y;
      vA *= smoothstep(-2.5, -1.4, p.y) * smoothstep(4.5, 3.3, p.y) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * (0.6 + aS.x) + aS.y * 30.0), 2.0)) * (1.0 + pitb * 1.6 + k * 1.5) * step(aS.x, 0.42 + pitb * 0.6 + 0.35 * fungB(p.xz).a);
      vC = mix(fungA(p.xz).gba, fungB(p.xz).rgb, max(step(0.72, aS.y), pitb * 0.8)); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float dd = isOrthographic ? 15.0 : max(0.8, -v.z); if (!isOrthographic) vA *= smoothstep(0.5, 2.0, -v.z) * smoothstep(26.0, 12.0, -v.z);
      gl_PointSize = uPx * (0.035 + 0.05 * aS.x * aS.x) / dd * 15.0; }`,
    fragmentShader: 'varying vec3 vC; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(mix(vC, vec3(1.0), 0.25 * a) * (a * a * 1.1 + smoothstep(0.35, 0.0, d)) * vA * 0.8, 1.0); }' }));
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.name = 'cave:spores'; ctx.add(o); let px = 0, pz = 0;
  return { update(dt, hero, camera, above) {
    const e = camera.matrixWorld.elements, h = innerHeight * Math.min(2, devicePixelRatio || 1); if (hero) { const v = Math.hypot(hero.x - px, hero.z - pz) / Math.max(dt, 1e-3); px = hero.x; pz = hero.z; u.uWake.value += (clamp(v / 6) - u.uWake.value) * Math.min(1, dt * 4); u.uC.value.set(hero.x - (above ? 0 : e[8] * 9), 0, hero.z - (above ? 0 : e[10] * 9)); }
    u.uPx.value = above ? h / (camera.top - camera.bottom) * 1.25 : h / (2 * Math.tan((camera.fov || 58) * Math.PI / 360) * 15) * 1.1;
  } };
}
// ------------------------------------------------------------------ the parts whose GLSL is long: roof, tops of the rock, the pit
Object.assign(view.surfaces.ceiling, { material: ctx => { flowMaps(ctx); return ctx.material({ surface: 'srfw_stone_smooth', key: 'fceil', uniforms: U, pars: PARS, fragment: 'float cn = caveNoise(vCave.xz * 0.6); diffuseColor.rgb *= 0.45 + 0.7 * cn;',
  // glow-worms, and the same veins as below
  emissive: 'vec4 cA = fungA(vCave.xz); totalEmissiveRadiance += mix(cA.gba, vec3(0.5, 1.0, 1.0), 0.35) * fungStars(vCave.xz) * 2.6 + cA.gba * fungVein(vCave.xz * 0.8) * (0.05 + 0.6 * fungPulse(cA.r));' }); } });
Object.assign(view.surfaces.cap, { material: ctx => ctx.material({ surface: 'srfw_moss', cut: true, key: 'fcap', uniforms: U, pars: PARS, fragment: 'float cr = caveField(vCave.xz).r; diffuseColor.rgb *= smoothstep(-5.0, -0.4, cr) * 0.92 + 0.08;',
  emissive: 'vec4 cA = fungA(vCave.xz); float ce = smoothstep(-4.5, -0.3, cr); totalEmissiveRadiance += ce * (cA.gba * fungVein(vCave.xz * 0.9) * (0.03 + 0.5 * fungPulse(cA.r)) + mix(cA.gba, fungB(vCave.xz).rgb, step(0.8, caveHash(floor(vCave.xz * 2.1)))) * fungStars(vCave.xz + 50.0) * 0.8);' }) });
Object.assign(view.surfaces.pit, { fluid: ctx => ctx.material({ key: 'fpit', uniforms: U, pars: PARS, fragment: 'diffuseColor.rgb = vec3(0.02);',
  emissive: 'vec2 q = vCave.xz * 0.45; float t = uTimeC * 0.09; vec2 w = vec2(caveNoise(q + t), caveNoise(q + 20.0 - t)); float n = caveNoise(q * 1.3 + w * 2.2 - t) * 0.65 + caveNoise(q * 3.1 - w * 1.5 + t * 2.0) * 0.35; vec4 pA = fungA(vCave.xz), pB = fungB(vCave.xz); totalEmissiveRadiance += mix(pB.rgb * vec3(0.55, 0.35, 0.8), mix(pB.rgb, vec3(1.0, 0.75, 0.5), 0.35) * 1.5, smoothstep(0.35, 0.75, n)) * (0.25 + 1.1 * n * n) + pA.gba * smoothstep(0.62, 0.8, w.x) * 0.6;' }, { vertexColors: false }) });
view.surfaces.pit.fragment = '';
view.surfaces.pit.light = 'vec4 pB = vec4(1.0);';
