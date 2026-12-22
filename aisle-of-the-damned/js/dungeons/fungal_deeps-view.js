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
import { noise3 } from '../cave-view.js';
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
  float fungLine(vec2 p, float w) { float a = caveNoise(p), dx = caveNoise(p + vec2(0.06, 0.0)) - a, dy = caveNoise(p + vec2(0.0, 0.06)) - a, d = abs(a - 0.5) / max(0.25, length(vec2(dx, dy)) / 0.06); return smoothstep(w, w * 0.25, d) + 0.22 * exp(-d / (w * 2.6)); }      // d: how far the thread is, whatever the slope
  // threads that branch, taper and break off, not loops
  float fungVein(vec2 p) { vec2 q = p + (vec2(caveNoise(p * 1.3), caveNoise(p * 1.3 + 31.0)) - 0.5) * 0.9 + (vec2(caveNoise(p * 4.7), caveNoise(p * 4.7 + 77.0)) - 0.5) * 0.17; float m = caveNoise(p * 0.31 + 5.0), k = caveNoise(p * 0.9 + 60.0); return fungLine(q * 0.42, 0.013 * smoothstep(0.32, 0.72, m) + 0.0015) * smoothstep(0.30, 0.5, m) + 0.6 * fungLine(q * 1.25 + 9.0, 0.026 * smoothstep(0.4, 0.8, k) + 0.001) * smoothstep(0.42, 0.7, k) * smoothstep(0.25, 0.55, m); }
  float fungStars(vec2 p) { vec2 q = p * 2.1, i = floor(q), f = fract(q) - 0.5; float h = caveHash(i); vec2 o = vec2(caveHash(i + 7.0), caveHash(i + 19.0)) * 0.6 - 0.3; float c = smoothstep(0.35, 0.7, caveNoise(p * 0.32)); return step(0.62, h) * smoothstep(0.11 * (0.4 + h), 0.0, length(f - o)) * c * (0.6 + 0.4 * sin(uTimeC * (0.6 + h) + h * 40.0)); }
  // what stands between the eye and the hero goes thin
  float fungVeil(vec3 w, float above, float r0, float r1) {
    vec3 h = vec3(uHero.x, 1.0, uHero.y), c = above > 0.5 ? normalize(vec3(uCam.x * 1.4142, 1.12, uCam.y * 1.4142)) * 60.0 : cameraPosition - h; float l = length(c); c /= max(l, 0.001);
    vec3 q = w - h; float t = dot(q, c); float n = above > 0.5 || l < 1.5 ? 1.0 : smoothstep(1.0, 2.1, distance(w, cameraPosition)); return t > 0.7 && l > 1.5 ? min(n, smoothstep(r0, r1, length(q - c * t))) : n; }
  float fungDither(vec2 s) { return fract(52.9829189 * fract(dot(s, vec2(0.06711056, 0.00583715)))); }`;

// what is too far to matter through the haze is not drawn: every chunk is remembered with how far it shows on the ground
const SHOW = { tiny0: 24, tiny1: 24, pod: 24, seam: 22, puffs: 34, coral: 30, trio: 30, parcels: 34, drape: 36, hang: 34, roots: 32, lantern: 38, shaft: 40, shelves: 42 };
function watch(ctx) {
  if (ctx.far) return;
  const make = ctx.instances; ctx.far = []; ctx.see = (m, name) => { ctx.far.push({ m, s: m.boundingSphere || m.geometry.boundingSphere, d: SHOW[name] || 50 }); return m; };
  ctx.instances = (name, parts, items, o = {}) => { const small = SHOW[name] <= 24, list = make(name, parts, items, { ...o, chunk: small ? 17 : 34 }); for (const m of list) ctx.see(m, name); return list; };
}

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
      vec2 fn = vec2(0.0, 1.0); fo = position.xz;
    #endif
    { vec4 a = fungA(fo), b = fungB(fo); vHueA = a.gba; vHueB = b.rgb; ${opts.mixed ? 'if (caveHash(fo) < 0.24) { vHueA = b.rgb; vHueB = a.gba; }' : ''} vNear = fungNear(fo, ${opts.tiny ? '3.4' : '4.5'}); vBr = fungBreath(fo) ; vDist = a.r; }
    vBig = 1.0; ${opts.big ? `if (!isOrthographic) { vec3 bc = vec3(fo.x, 0.0, fo.y) + vec3(fn.x * 0.8, 4.1, fn.y * 0.8) * fs, ba = vec3(uHero.x, 1.2, uHero.y), bd = cameraPosition - ba; float bl = length(bd); if (bl > 1.5) vBig = smoothstep(2.1 * fs, 2.5 * fs, distance(bc, ba + bd * clamp(dot(bc - ba, bd) / (bl * bl), 0.0, 1.0))); }` : ''}
    float sw = transformed.y; transformed.x += sin(uTimeC * 0.9 + fo.x + sw * 0.6) * 0.006 * sw * sw${opts.sway ? ' * 3.0' : ''}; transformed.z += cos(uTimeC * 0.7 + fo.y + sw * 0.5) * 0.005 * sw * sw${opts.sway ? ' * 3.0' : ''};
    ${opts.tiny ? 'transformed *= 0.82 + 0.3 * vNear;' : ''}
    ${opts.wall ? `transformed *= mix(1.0, ${opts.wall}, 1.0 - smoothstep(0.45, 0.95, caveCut(fn, fo)));` : ''}
    ${opts.high ? 'transformed *= mix(0.0, 1.0, step(0.98, caveCut(fn, fo)));' : ''}`;
  const m = ctx.material({ surface: opts.surface || 'srfw_mushroom_cap', key, cut: !!opts.cut, uniforms: U, vertex,
    pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG;\n#endif\n varying vec3 vG, vHueA, vHueB; varying float vNear, vBr, vDist, vBig;`,
    fragment: `${opts.veil ? `{ float ab = step(0.5, uCut), v = fungVeil(vCave, ab, mix(0.3, ${opts.veil}, ab), mix(0.85, ${opts.veil} + 1.3, ab)); ${opts.tall ? 'v = min(v, 1.0 - uCut * smoothstep(4.3, 4.9, vCave.y));' : ''} ${opts.big ? 'v = min(v, mix(1.0, vBig, smoothstep(1.9, 2.5, vCave.y)));' : ''} if (v < 0.98 && v <= fungDither(gl_FragCoord.xy)) discard; }` : ''}
      vec3 fHue = mix(vHueA, vHueB, vG.y), fSkin = mix(vHueA, vHueB, vG.y * 0.55); ${opts.lamp ? '' : 'diffuseColor.rgb *= mix(vec3(1.0), 0.30 + fSkin * 1.45, vG.z);'}`,
    rough: 'roughnessFactor = min(roughnessFactor, 0.62);',
    emissive: opts.lamp ? 'totalEmissiveRadiance += diffuseColor.rgb * vG.x * (1.5 + 0.35 * vBr);'
      : opts.tiny ? 'totalEmissiveRadiance += fHue * vG.x * (0.10 + 0.12 * vBr + 1.9 * vNear);'
      : 'totalEmissiveRadiance += fHue * vG.x * (0.62 + 0.55 * vBr + 0.45 * vNear + 0.5 * fungPulse(vDist));',
    // thin flesh lets the light under it through, and its edge catches what glows behind
    light: 'vec3 fV = normalize(vViewPosition); float fr = pow(1.0 - clamp(abs(dot(fV, normal)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse += (caveLight(vCave, -caveN) * 0.35 + fHue * fr * 0.22) * diffuseColor.rgb;',
  }, { side: THREE.DoubleSide, roughness: 0.6 });
  return (ctx.parts[key] = m);
}
// (a shape is made once and kept: leaving the dungeon frees it on the card, coming back sends it up again)
const SHAPES = new Map(), shape = (ctx, name, make) => { let g = SHAPES.get(name); if (!g) SHAPES.set(name, g = make().geometry()); return ctx.keep(g); };
const grow = (ctx, make, opts, more = {}) => [{ geometry: shape(ctx, make.name, () => make(rng(11))), material: flesh(ctx, opts), ...more }];

// ------------------------------------------------------------------ ground, rock and roof
const GROUND = /* glsl */`
  vec2 fp = vCave.xz; vec4 fA = fungA(fp), fB = fungB(fp); float fn1 = caveNoise(fp * 0.33), fn2 = caveNoise(fp * 1.9 + 4.0);
  float fMoss = smoothstep(0.35, 0.75, fn1 * 0.75 + fn2 * 0.3 + smoothstep(1.6, 0.0, cf.r) * 0.3);
  float fWet = smoothstep(0.45, 0.57, caveNoise(fp * 0.27 + 17.0) * 0.8 + fn2 * 0.2) * smoothstep(0.2, 0.9, cf.r) * (1.0 - smoothstep(-0.3, 0.6, cf.b));
  float fSp = smoothstep(-0.15, 0.55, cf.b + (fn2 - 0.5) * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 1.35, 1.05), fMoss * 0.7);
  diffuseColor.rgb *= mix(1.0, 0.38, fWet);
  float fV = fungVein(fp) * (1.0 - fWet * 0.6), fPl = fungPulse(fA.r + fn1 * 3.0), fN = fungNear(fp, 2.6);
  // the spore beds: a pale felt of threads, set with little lamps
  vec2 fPod = vec2(9.0, 0.0);
  if (fSp > 0.01) { vec2 q = fp * 2.3, i0 = floor(q); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = i0 + vec2(float(x), float(y)), o = i + 0.5 + (vec2(caveHash(i), caveHash(i + 5.3)) - 0.5) * 0.75; float h = caveHash(i + 11.0) * step(0.28, caveHash(i + 2.0)), d = length(q - o) / (0.05 + 0.26 * h * h); if (d < fPod.x) fPod = vec2(d, h); } diffuseColor.rgb = mix(diffuseColor.rgb, (vec3(0.05, 0.035, 0.075) + fB.rgb * 0.05) * (0.6 + 0.8 * fn2), fSp * 0.85); }`;
const ROCK = /* glsl */`
  vec4 fA = fungA(vCave.xz), fB = fungB(vCave.xz); vec2 fq = vec2(vAl.x, vCave.y); float fn1 = caveNoise(fq * vec2(0.4, 0.55) + 3.0), fn2 = caveNoise(fq * 1.8);
  float fMoss = smoothstep(0.45, 0.8, fn1 * 0.8 + fn2 * 0.35 + smoothstep(1.2, 0.0, vCave.y) * 0.25);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 1.3, 1.1), fMoss * 0.75); diffuseColor.rgb *= 0.55 + 0.6 * smoothstep(0.0, 1.4, vCave.y);
  // flesh and stone at once: fine cords run down it, rings of old growth run round it
  float fs1 = caveNoise(vec2(fq.x * 9.0 + fn1 * 5.0, vCave.y * 0.7)), fs2 = caveNoise(vec2(fq.x * 3.1 - fn1 * 4.0, vCave.y * 0.45 + 9.0)), fr1 = caveNoise(vec2(fq.x * 0.5, vCave.y * 4.5 + fn1 * 3.0));
  diffuseColor.rgb *= (0.62 + 0.62 * smoothstep(0.25, 0.75, fs1)) * (0.7 + 0.5 * smoothstep(0.3, 0.6, fs2)) * (0.86 + 0.28 * fr1);
  float fV = fungVein(fq * vec2(0.8, 1.0));`;

const wn = noise3(404), fold = (x, y, z) => { const n = (k, s, v = 1) => wn(x / k + s, y * v, z / k); return -0.12 + n(2.8, 5, 1.4) * 0.42 + (0.45 - Math.abs(n(1.05, 0, 0.5)) * 1.6) * 0.42 * (0.4 + 0.6 * Math.sin(Math.min(1, y * 1.1) * Math.PI)) + 0.34 * Math.pow(1 - y, 5) + 0.42 * y * y * y + n(0.8, 9, 2) * 0.1; };      // metres out of the rock at height y (0..1)
const view = {
  look: {
    theme: { hemi: ['#5a6cb0', '#24404c', 0.95], key: ['#7f96e0', 0.6], sunEl: 62, exposure: 1.02, sat: 1.12, contrast: 1.06, vignette: 0.32, bloom: 0.75, bg: '#04060d', fog: '#0b1a2c', fogTop: 0.6, fogNear: 6, fogFar: 44, haze: null, shade: '#2a2a66', glow: '#b8fff0', mist: 0.2, mistH: 0.5, mistColor: '#1f4a5c', weather: [] },
    hero: ['#ffe2c0', 3.4],
    light: { power: 1.5, reach: 11, ambient: '#111a30', real: 9, realReach: 11, steady: true },
  },
  surfaces: {
    floor: { surface: 'moss', color: '#4a566c', color2: '#33405c', uniforms: U, pars: PARS, fragment: GROUND,
      rough: 'roughnessFactor = mix(mix(roughnessFactor, 0.55, 0.5), 0.09, fWet);',
      emissive: `{ float soft = mix(0.68, 1.0, fWet); vec3 tx = max(srfCol.rgb, vec3(0.04)); diffuseColor.rgb *= mix(tx, vec3(1.0), soft) / tx; srfNrm.w = mix(srfNrm.w, 1.0, soft); normal = normalize(mix(normal, nonPerturbedNormal, soft * 0.9)); }      // moss, but not so rough; none of it under water
        totalEmissiveRadiance += fA.gba * fV * (0.10 + fPl * 0.95 + fN * 0.6);
        if (fSp > 0.01) { float pod = smoothstep(1.0, 0.2, fPod.x) * smoothstep(-0.3, 0.8, fPod.x + 0.25), halo = exp(-fPod.x * 1.1); totalEmissiveRadiance += fB.rgb * fSp * (pod * (0.12 + 0.4 * fungBreath(fp + fPod.y * 40.0) + 1.1 * fN) * (0.35 + fPod.y) + halo * 0.10 + 0.018); }
        float fE = smoothstep(0.9, 0.0, cf.g); totalEmissiveRadiance += fB.rgb * fE * fE * (0.10 + 0.25 * fn2);
        // under the mother: the light falls through her gills and turns with them
        { vec2 q = fp - uBoss.xy; float d = length(q) / uBoss.z, a = atan(q.y, q.x); if (d < 1.1) { float g = pow(0.5 + 0.5 * sin(a * 30.0 + sin(d * 5.0) * 1.2), 3.0) * smoothstep(1.05, 0.7, d) * smoothstep(0.06, 0.3, d), w = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(d * 9.0 + uTimeC * 1.1), 2.0); totalEmissiveRadiance += mix(fA.gba, vec3(0.45, 0.16, 1.0), smoothstep(0.2, 0.9, d)) * g * w * 0.085; } }`,
      // a wet floor shows the light above it, smeared and shaking
      light: /* glsl */`{ vec3 V = normalize(cameraPosition - vCave); vec2 rp = (vec2(caveNoise(vCave.xz * 5.0 + uTimeC * 0.35), caveNoise(vCave.xz * 5.0 + 40.0 - uTimeC * 0.3)) - 0.5) * 0.16;
        vec2 ci = floor(vCave.xz * 0.7), cf2 = fract(vCave.xz * 0.7) - 0.5; float ch = caveHash(ci), rt = fract(uTimeC * 0.35 + ch * 7.0), rd = length(cf2 - (vec2(ch, caveHash(ci + 3.0)) - 0.5) * 0.4); float ring = sin((rd - rt * 0.5) * 60.0) * smoothstep(0.07, 0.0, abs(rd - rt * 0.42)) * (1.0 - rt) * step(0.55, ch); rp += normalize(cf2 + 0.001) * ring * 0.22 * fWet;
        vec3 N = normalize(vec3(rp.x, 1.0, rp.y) + (caveN - vec3(0.0, 1.0, 0.0)) * 0.35), R = reflect(-V, N); R.y = max(R.y, 0.16); float F = 0.10 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 h1 = vCave + R * min(3.0 / R.y, 9.0), h0 = vCave + R * min(1.2 / R.y, 4.0); vec3 c1 = texture2D(uLightC, caveUv(h1.xz)).rgb, c0 = texture2D(uLightC, caveUv(h0.xz)).rgb; vec3 rc = c1 * c1 * c1 * 5.0 + c0 * c0 * c0 * 2.0; rc += fungA(h1.xz).gba * fungStars(h1.xz) * 2.4 * (1.0 - uCut);
        reflectedLight.indirectSpecular += rc * F * (fWet * 1.5 + 0.10); reflectedLight.indirectDiffuse *= 0.86 + 0.28 * fungBreath(vCave.xz); }` },
    // stalk-like folds that lean in at the top and spread at the foot
    wall: { profile: fold, surface: 'stone_smooth', color: '#5d5a8c', low: '#2b3950', uniforms: U, pars: `${PARS}\n varying vec2 vAl;`, vertex: 'vAl = uv;', fragment: ROCK,
      rough: 'roughnessFactor = mix(roughnessFactor, 0.35, 0.45 * (1.0 - fMoss));',
      emissive: `{ float up = smoothstep(4.3, 2.2, vCave.y); totalEmissiveRadiance += fA.gba * fV * (0.12 + fungPulse(fA.r + fn1 * 3.0) * 1.2) * (0.4 + 0.6 * up); totalEmissiveRadiance += fB.rgb * smoothstep(0.35, 0.0, vCave.y) * 0.05 * fn2; }`,
      light: 'reflectedLight.indirectDiffuse *= 0.86 + 0.28 * fungBreath(vCave.xz);' },
    cap: { surface: 'moss', color: '#24344a', dark: '#05070f', rough: 1.25, params: {}, fragment: '' },
    ceiling: { surface: 'stone_smooth', color: '#3a3860', light: '' },
    pit: { depth: 3.6, top: '#4a4a78', deep: '#6a2a70', surface: 'stone_smooth', glow: '#ff4fa0' },
  },
  models: {
    giant: ctx => grow(ctx, Geo.giant, { wall: 0.3, veil: 1.2, big: 1 }),
    umbrella: ctx => grow(ctx, Geo.umbrella, { veil: 2.4, big: 1 }),
    trio: ctx => grow(ctx, Geo.trio, { wall: 0.6, veil: 0.6, mixed: 1 }, { cast: false }),
    shelves: ctx => grow(ctx, Geo.shelves, { wall: 0.3, veil: 0.6 }, { cast: false }),
    coral: ctx => grow(ctx, Geo.coral, { wall: 0.7 }, { cast: false }),
    puffs: ctx => grow(ctx, Geo.puffs, {}, { cast: false }),
    lantern: ctx => grow(ctx, Geo.lantern, { lamp: 1, wall: 0.45 }, { cast: false }),
    pillar: ctx => grow(ctx, Geo.pillar, { veil: 1.4, tall: 1 }),
    mother: ctx => { const n = ctx.floor.rooms.at(-1), p = ctx.floor.props.find(p => p.name === 'mother'), len = Math.hypot(n.cx - p.x, n.cz - p.z); p.rot = Math.atan2(n.cx - p.x, n.cz - p.z); return [{ geometry: Geo.motherStem(rng(5), len, 11.2).geometry(ctx.keep), material: flesh(ctx, { veil: 2.2, tall: 1, wall: 0.02 }) }]; },
    parcels: ctx => { const [box, g] = Geo.parcels(rng(77)); return [{ geometry: box.geometry(ctx.keep), material: paper(ctx) }, { geometry: g.geometry(ctx.keep), material: flesh(ctx, {}), cast: false }]; },
    desk: ctx => { const [w, p, g] = Geo.desk(rng(99)); return [{ geometry: w.geometry(ctx.keep), material: ctx.parts.fwood ||= ctx.material({ surface: 'srfw_timber', key: 'fwood' }, { side: THREE.DoubleSide }) }, { geometry: p.geometry(ctx.keep), material: paper(ctx) }, { geometry: g.geometry(ctx.keep), material: flesh(ctx, {}), cast: false }, sign(ctx)]; },
  },
  bridge,
  extraLights(floor, r) {
    const out = [], c = (n, k) => hues(n)[k];
    for (const p of floor.props) { const n = roomAt(floor, p.x, p.z), fx = Math.sin(p.rot), fz = Math.cos(p.rot);
      if (p.name === 'giant') out.push({ x: p.x + fx * 1.2, z: p.z + fz * 1.2, y: 3.3 * p.s, color: c(n, 0), power: 1.05, reach: 9, steady: true });
      else if (p.name === 'umbrella') out.push({ x: p.x + 0.6, z: p.z, y: 3.7, color: c(n, 0), power: 1.3, reach: 9.5, steady: true });
      else if (p.name === 'coral') out.push({ x: p.x + fx * 0.5, z: p.z + fz * 0.5, y: 0.8, color: c(n, 1), power: 0.5, reach: 5.5, steady: true });
      else if (p.name === 'puffs') out.push({ x: p.x, z: p.z, y: 0.7, color: c(n, 1), power: 0.22, reach: 4, steady: true });
      else if (p.name === 'pillar') for (const a of [0.8, 3.9]) out.push({ x: p.x + Math.cos(a) * 1.7, z: p.z + Math.sin(a) * 1.7, y: 2.6, color: c(n, a > 2 ? 1 : 0), power: 1.3, reach: 10, steady: true });
      else if (p.name === 'desk') out.push({ x: p.x + fx * 1.4, z: p.z + fz * 1.4, y: 2.4, color: '#ffb070', power: 1.0, reach: 7, steady: true });
    }
    // the pits light the rock above them
    const got = []; for (let j = 4; j < floor.h - 4; j += 3) for (let i = 4; i < floor.w - 4; i += 3) { const k = j * floor.w + i, x = floor.ox + i * floor.cell, z = floor.oz + j * floor.cell; if (floor.pit[k] > -0.7 || floor.rock[k] < 0.6 || got.some(g => Math.hypot(g.x - x, g.z - z) < 4.6)) continue; got.push({ x, z }); out.push({ x, z, y: -1, color: c(roomAt(floor, x, z), 1), power: 0.5, reach: 7.5, steady: true }); }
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
      S.at(place(x, y - 0.26, z)).cap({ R, H: 0.28, droop: 0.12, rs: 0.3, seg: 30, rows: 8, power: 7, blades: 40, spots: 0, r, deep: 0.16, wave: 0.02, top: '#4c4380', rim: '#b0a4dc', skinGlow: 0.03, rimGlow: 0.9 });
      S.at(place(x, 0, z)).tube(6, 10, t => ({ x: Math.sin(t * 2) * 0.2, y: -0.4 - t * 5, r: 0.26 + t * t * 0.35 }), () => [0.3, 0.27, 0.45], t => [0.25 * (1 - t), 0, 0.7], { flip: false }); }
  } else {
    // a stalk that fell across: flat and mossy where feet go, shelves and threads down its sides
    const NZ = 26, NA = 20, b0 = S.n; for (let q = 0; q <= NZ; q++) for (let k = 0; k <= NA; k++) { const t = q / NZ, a = (k % NA) / NA * TAU, end = 1 + 0.16 * Math.pow(Math.abs(t * 2 - 1), 4), rib = 1 + 0.045 * Math.sin(a * 9 + t * 7) + 0.03 * Math.sin(a * 4 - t * 13), x = Math.sin(a) * 1.34 * end * rib, up = Math.cos(a), y = Math.min(-0.015 - 0.05 * Math.abs(Math.sin(a * 9 + t * 7)) * (up > 0.6 ? 1 : 0), -0.78 + up * 1.0 * rib), top = smooth(-0.35, -0.05, y) * (0.55 + 0.45 * Math.sin(t * 17 + a * 3)); S.vert(x, y, (t - 0.5) * (L + 1.6), [lerp(0.13, 0.045, top), lerp(0.10, 0.12, top), lerp(0.22, 0.10, top)], [0.16 * Math.pow(0.5 + 0.5 * Math.sin(a * 9 + t * 7 + 1.2), 8), 0, 0.35]); }
    for (let q = 0; q < NZ; q++) for (let k = 0; k < NA; k++) { const c = b0 + q * (NA + 1) + k; S.quad(c, c + 1, c + NA + 2, c + NA + 1); }
    for (let k = 0; k < 16; k++) { const side = k % 2 ? 1 : -1, t = (k + r() * 0.8) / 16; S.at(place(side * 1.22, -0.42 - r() * 0.5, (t - 0.5) * L, 0, 0, side * -0.12)).cap({ R: 0.3 + r() * 0.3, H: 0.13, droop: 0.03, rs: 0.06, seg: 14, rows: 4, blades: 14, r, rimGlow: 0.9, accent: k % 5 === 0 ? 1 : 0, power: 1.8 }); }
    const V = Geo.threads(r, 22, L - 1, 2.2, 0.1); S.at(null); for (const s of [-1.22, 1.22]) { const o = S.n; for (let i = 0; i < V.n; i++) { S.p.push(s + V.p[i * 3 + 2], V.p[i * 3 + 1] - 0.3, V.p[i * 3]); S.c.push(V.c[i * 3], V.c[i * 3 + 1], V.c[i * 3 + 2]); S.g.push(V.g[i * 3], V.g[i * 3 + 1], V.g[i * 3 + 2]); } for (const i of V.i) S.i.push(o + i); }
  }
  const im = new THREE.InstancedMesh(S.geometry(ctx.keep), flesh(ctx, {}), 1); im.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.atan2(ux, uz)).setPosition((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2)); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.name = 'cave-bridge'; return im;
}

// ------------------------------------------------------------------ all the rest: roof, mother's cap, veils, pit, tinies, spores
function build(ctx) {
  watch(ctx); let cap = null; const { floor, r, low, add, own, keep } = ctx, ground = [], boss = floor.rooms.at(-1);         // ground: what is only there for the cameras on the ground
  const cells = (step, fn) => { for (let j = 2; j < floor.h - 2; j += step) for (let i = 2; i < floor.w - 2; i += step) fn(floor.ox + (i + (r() - 0.5) * step) * floor.cell, floor.oz + (j + (r() - 0.5) * step) * floor.cell, j * floor.w + i); };
  const hide = list => { ground.push(...list); return list; };

  // ---- veils of threads: along the tops of the walls, and from the roof
  { const drape = [], hang = [];
    cells(3, (x, z, k) => { const v = floor.rock[k]; if (v < 0.15 || v > 1.3 || r() > (low ? 0.07 : 0.15)) return; const [gx, gz] = gradient(floor, floor.rock, x, z), d = rockAt(floor, x, z), X = x + gx * (0.32 - d), Z = z + gz * (0.32 - d); if (floor.lights.some(l => Math.hypot(l.x - X, l.z - Z) < 1.6)) return; drape.push({ x: X, z: Z, y: 3.9, rot: Math.atan2(gx, gz), s: 0.8 + r() * 0.5 }); });
    cells(4, (x, z, k) => { const v = floor.rock[k]; if (v < 1 || r() > (low ? 0.05 : 0.1)) return; const n = roomAt(floor, x, z), top = ceilingAt(floor, x, z); if (n === boss && Math.hypot(x - n.cx, z - n.cz) < n.r * 0.75) return; const s = Math.min(1.7, (top - 2.5) / 2.5); if (s < 0.5) return; hang.push({ x, z, y: top - 0.1, rot: r() * TAU, s }); });
    const g = Geo.threads(rng(21), low ? 7 : 12, 2.0, 2.3).geometry(keep), h = Geo.threads(rng(22), low ? 6 : 10, 1.5, 2.4, 0.9).geometry(keep);
    ctx.instances('drape', [{ geometry: g, material: flesh(ctx, { high: 1, veil: 0.4, surface: 'srfw_wax' }) }], drape, { cast: false }); hide(ctx.instances('hang', [{ geometry: h, material: flesh(ctx, { veil: 0.4, surface: 'srfw_wax' }) }], hang, { cast: false }));
  }
  // ---- the mother's cap: it is the roof of her hall
  { const S = new Geo.Shape(), R = boss.r + 2.2, NA = 72, NR = 14, stem = floor.props.find(p => p.name === 'mother');
    const roof = (a, u) => { const x = boss.cx + Math.sin(a) * u * R, z = boss.cz + Math.cos(a) * u * R; return Math.min(11.4 - 4.6 * Math.pow(u, 2.4), ceilingAt(floor, x, z) - 1.0); }, hue = u => smooth(0.25, 0.95, u) * 0.55;
    for (let q = 0; q <= NR; q++) for (let s = 0; s <= NA; s++) { const u = 0.04 + 0.96 * q / NR, a = s / NA * TAU; S.vert(boss.cx + Math.sin(a) * u * R, roof(a, u) + 0.06, boss.cz + Math.cos(a) * u * R, [0.3, 0.3, 0.42], [0.10 + 0.12 * (1 - u), hue(u), 1]); }
    for (let q = 0; q < NR; q++) for (let s = 0; s < NA; s++) { const k = q * (NA + 1) + s; S.quad(k, k + NA + 1, k + NA + 2, k + 1); }
    const blades = low ? 110 : 190; for (let k = 0; k < blades; k++) { const a = (k + 0.5) / blades * TAU, from = k % 4 === 0 ? 0.1 : k % 2 ? 0.52 : 0.27, b = S.n, N = 14, wob = r() * TAU; for (let m = 0; m <= N; m++) { const t = m / N, u = lerp(from, 1, t), A = a + 0.035 * Math.sin(u * 7 + wob), y = roof(A, u), d = (0.85 + 0.25 * Math.sin(wob)) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)), 0.7), x = boss.cx + Math.sin(A) * u * R, z = boss.cz + Math.cos(A) * u * R; S.vert(x, y + 0.08, z, [0.4, 0.4, 0.55], [0.12, hue(u), 1]); S.vert(x, y - d, z, [0.6, 0.6, 0.75], [0.75 + 0.35 * Math.sin(k * 2.4), hue(u), 1]); } for (let m = 0; m < N; m++) S.quad(b + m * 2, b + m * 2 + 1, b + m * 2 + 3, b + m * 2 + 2); }
    const m = new THREE.Mesh(S.geometry(keep, false), gills(ctx)); m.name = 'cave:mothercap'; m.castShadow = false; m.receiveShadow = false; add(m); ground.push(m); cap = m; if (!stem) console.warn('[aotd] the mother has no stalk here');
    // rain of long threads round the rim of the hall
    const it = []; for (let k = 0; k < (low ? 14 : 30); k++) { const a = k / (low ? 14 : 30) * TAU + r() * 0.1, u = 0.6 + r() * 0.2, x = boss.cx + Math.sin(a) * u * boss.r, z = boss.cz + Math.cos(a) * u * boss.r; if (rockAt(floor, x, z) > 0.8) it.push({ x, z, y: ceilingAt(floor, x, z) - 0.8, rot: a, s: 1.25 + r() * 0.5 }); }
    hide(ctx.instances('rain', [{ geometry: Geo.threads(rng(23), 12, 1.5, 2.5, 0.4).geometry(keep), material: flesh(ctx, { veil: 0.4, surface: 'srfw_wax' }) }], it, { cast: false }));
  }
  // ---- the pit: caps that come up out of the glow, and the glow itself
  if (floor.pitKind) {
    const it = []; cells(3, (x, z) => { const d = pitAt(floor, x, z); if (d > -0.9 || rockAt(floor, x, z) < 0.6 || r() > 0.5) return; const s = 0.55 + r() * 0.75; if (d > -1.7 * s || it.some(p => Math.hypot(p.x - x, p.z - z) < 1.7 * (p.s + s) * 0.72) || floor.bridges.some(b => segDist(x, z, b.a, b.b) < 1.35 + 1.5 * s)) return; it.push({ x, z, y: -4.7 * s - 0.55 - r() * 1.6, rot: r() * TAU, s }); });
    // the glow reaches under the lip, and rock goes on down where a pit runs into a wall
    { const f = ctx.fill(k => Math.min(1.7 - floor.pit[k], floor.rock[k] + 1.6)), P = []; for (let i = 0; i < f.pos.length; i += 2) P.push(f.pos[i], -3.6, f.pos[i + 1]); const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(f.tri); g.computeVertexNormals(); g.computeBoundingSphere(); ctx.parts.fluid.geometry = g;
      const o = ctx.fill(k => floor.rock[k]), S = new Geo.Shape(), c = new THREE.Color('#2b3950').toArray(); for (const run of ctx.runs(o)) { let last = -1; for (let i = 0; i <= run.v.length; i++) { if (i === run.v.length && !run.closed) break; const v = run.v[i % run.v.length], x = o.pos[v * 2], z = o.pos[v * 2 + 1]; if (pitAt(floor, x, z) > 0.9) { last = -1; continue; } const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6), d = Math.max(-0.05, fold(x, 0, z)), b = S.n; S.vert(x + gx * d, 0.02, z + gz * d, c, [0, 0, 0]); S.vert(x + gx * (d - 0.15), -1.8, z + gz * (d - 0.15), c, [0, 0, 0]); S.vert(x + gx * (d + 0.1), -3.8, z + gz * (d + 0.1), c, [0, 0, 0]); if (last >= 0) { S.quad(last, last + 1, b + 1, b); S.quad(last + 1, last + 2, b + 2, b + 1); } last = b; } }
      if (S.n) { const m = new THREE.Mesh(S.geometry(keep), pitWall(ctx, true)); m.name = 'cave:pitfoot'; add(m); } }
    ctx.instances('pitcap', [{ geometry: shape(ctx, 'umbrella', () => Geo.umbrella(rng(11))), material: flesh(ctx, { deep: 1 }) }], it, { cast: false });
  }
  // ---- the little ones, thick along the walls and round every big thing
  { const kinds = [[], []], big = floor.props.filter(p => p.r > 0.3); let n = 0, max = low ? 400 : 1100;
    const put = (x, z, s) => { if (n >= max || pitAt(floor, x, z) < 0.25 || rockAt(floor, x, z) < 0.12 || Math.hypot(x - floor.start[0], z - floor.start[1]) < 1.5) return; n++; kinds[r() < 0.6 ? 0 : 1].push({ x, z, rot: r() * TAU, s }); };
    for (const p of big) { const m = low ? 2 : 4 + (r() * 4 | 0); for (let i = 0; i < m; i++) { const a = r() * TAU, d = p.r + 0.15 + r() * 0.7; put(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.6 + r() * 0.8); } }
    cells(2, (x, z, k) => { const v = floor.rock[k]; if (v < 0) return; const e = Math.min(v, floor.pit[k]), p = e < 1.2 ? 0.17 : 0.022; if (r() > p * (low ? 0.4 : 1)) return; const m = 1 + (r() * 4 | 0); for (let i = 0; i < m; i++) put(x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9, 0.55 + r() * 0.9); });
    kinds.forEach((it, k) => ctx.instances('tiny' + k, [{ geometry: shape(ctx, 'tiny' + k, () => Geo.tiny(rng(41 + k), k)), material: flesh(ctx, { tiny: 1 }) }], it, { cast: false }));
    // the spore beds have their own: cups on stalks
    if (floor.surf) { const pods = []; cells(2, (x, z, k) => { if (floor.surf[k] < 0.3 || floor.rock[k] < 0.3 || r() > (low ? 0.12 : 0.34)) return; const m = 1 + (r() * 3 | 0); for (let i = 0; i < m; i++) { const X = x + (r() - 0.5) * 0.7, Z = z + (r() - 0.5) * 0.7; if (pitAt(floor, X, Z) > 0.3) pods.push({ x: X, z: Z, rot: r() * TAU, s: 0.6 + r() * 0.9 }); } }); ctx.instances('pod', [{ geometry: shape(ctx, 'pod', () => Geo.pod(rng(47))), material: flesh(ctx, { tiny: 1 }) }], pods, { cast: false }); }
    // roots down the walls
    { const at = [], chunks = new Map(), foot = (x, z) => { const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6), d = rockAt(floor, x, z); return [x - gx * d, z - gz * d, gx, gz]; };
      cells(3, (x, z, k) => { const v = floor.rock[k]; if (v < 0 || v > 1.4 || r() > (low ? 0.25 : 0.55)) return; const [X, Z, gx, gz] = foot(x, z); if ((gx || gz) && pitAt(floor, X, Z) > 0.6 && !at.some(p => Math.hypot(p[0] - X, p[1] - Z) < 1.9)) at.push([X, Z, gx, gz]); });
      for (const [X, Z, gx, gz] of at) { const key = Math.floor(X / 34) + ',' + Math.floor(Z / 34); if (!chunks.has(key)) chunks.set(key, Object.assign(new Geo.Shape(), { a: [] })); const S = chunks.get(key);
        for (let k = 0, n = low ? 3 : 6; k < n; k++) { const s0 = (r() - 0.5) * 2.1, top = r() < 0.6 ? 4.25 : 1.6 + r() * 2.2, fat = k ? 0.035 + r() * 0.05 : 0.13, ph = r() * 9, run = 0.15 + r() * 0.55, [ax, az, hx, hz] = foot(X - gz * s0, Z + gx * s0), pts = [], b = S.n; if (Math.hypot(ax - X, az - Z) > 2.4) continue;
          for (let i = 0; i <= 8; i++) { const t = i / 8, y = top * Math.pow(1 - t, 0.85), out = smooth(0.8, 1, t), w = 0.17 * Math.sin(t * 6 + ph) + 0.05 * Math.sin(t * 17 + ph), d = fold(ax, clamp(y / 4.2), az) + fat * 0.45 + out * run; pts.push([ax + hx * d - hz * w, i === 8 ? -0.06 : y + 0.02, az + hz * d + hx * w]); }
          S.limb(pts, fat * 0.55, fat, k % 2 ? '#5a5080' : '#473c66', t => [k % 3 === 1 ? 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 11 + ph), 9) + 0.05 : 0.015, 0, 0.35], fat > 0.1 ? 6 : 3); while (S.a.length < S.n * 2) S.a.push(hx, hz); } }
      const mt = flesh(ctx, { cut: 1, surface: 'srfw_bark' }); for (const S of chunks.values()) { const g = S.geometry(keep, false); g.setAttribute('aN', new THREE.Float32BufferAttribute(S.a, 2)); const m = new THREE.Mesh(g, mt); m.receiveShadow = true; m.name = 'cave:roots'; add(m); ctx.see(m, 'roots'); } }
    // moss cushions and pebbles where the wall meets the floor
    const S = new Geo.Shape(), q = rng(8); for (let i = 0; i < 5; i++) S.drop((q() - 0.5) * 1.5, -0.03, (q() - 0.5) * 0.5, 0.12 + q() * 0.24, 0.55 + q() * 0.3, i % 3 ? '#223c40' : '#3c3858', [0.02, 0, 0.35], 8, 3);
    const seam = []; cells(2, (x, z, k) => { const v = floor.rock[k]; if (v < 0 || v > 0.9 || r() > (low ? 0.2 : 0.5)) return; const [gx, gz] = gradient(floor, floor.rock, x, z), d = rockAt(floor, x, z), X = x + gx * (0.1 - d), Z = z + gz * (0.1 - d); if (pitAt(floor, X, Z) > 0.5) seam.push({ x: X, z: Z, rot: Math.atan2(gx, gz) + (r() - 0.5) * 0.5, s: 0.7 + r() * 0.7 }); });
    ctx.instances('seam', [{ geometry: S.geometry(keep), material: flesh(ctx, { surface: 'srfw_moss' }) }], seam, { cast: false });
  }
  // ---- light standing under the great caps
  { const it = []; for (const p of floor.props) if (p.name === 'giant') it.push({ x: p.x + Math.sin(p.rot) * 0.8 * p.s, z: p.z + Math.cos(p.rot) * 0.8 * p.s, rot: p.rot, s: p.s, y: 0 }); else if (p.name === 'umbrella') it.push({ x: p.x + 0.3, z: p.z - 0.2, rot: p.rot, s: p.s * 1.1, y: 0 });
    const g = keep(new THREE.CylinderGeometry(1.55, 2.5, 3.3, 26, 1, true).translate(0, 1.7, 0));
    const m = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...ctx.U, ...U },
      vertexShader: `${ctx.GLSL}\n${PARS}\n varying vec3 vH, vN, vV; varying float vY, vB, vFar; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec2 o = instanceMatrix[3].xz, fn = normalize(instanceMatrix[2].xz); vH = fungA(o).gba; vB = fungBreath(o); if (!isOrthographic) vB *= 1.0; vFar = isOrthographic ? 1.0 : smoothstep(2.6, 5.5, distance(cameraPosition.xz, o)); vY = uv.y * (1.0 - 1.0 - smoothstep(0.45, 0.95, caveCut(fn, fo))); vec4 v = viewMatrix * w; vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); vV = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-v.xyz); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'varying vec3 vH, vN, vV; varying float vY, vB, vFar; void main() { float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.7); gl_FragColor = vec4(vH * e * vY * vY * vFar * (0.10 + 0.07 * vB), 1.0); }' }));
    ctx.instances('shaft', [{ geometry: g, material: m, order: 4, receive: false }], it, { cast: false });
  }
  // under the black between the rooms: no pit shows through from below
  { const P = [], I = [], q = 4, c = floor.cell * q; for (let j = 0; j + q < floor.h; j += q) for (let i = 0; i + q < floor.w; i += q) { if (![0, q].some(b => [0, q].some(a => floor.rock[(j + b) * floor.w + i + a] < -5.8))) continue; const x = floor.ox + i * floor.cell, z = floor.oz + j * floor.cell, n = P.length / 3; P.push(x, 0.7, z, x + c, 0.7, z, x + c, 0.7, z + c, x, 0.7, z + c); I.push(n, n + 2, n + 1, n, n + 3, n + 2); }
    const mt = keep(new THREE.MeshBasicMaterial({ color: '#010205', fog: false })); if (P.length) ctx.mesh(P, I, null, null, mt, { receive: false, name: 'cave:dark' }); const m = own(new THREE.Mesh(keep(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2)), mt)); m.position.y = -7; m.name = 'cave:abyss'; add(m); }
  const air = spores(ctx);
  // ---- every frame
  const trail = U.uTrail.value; let lx = 1e9, lz = 0, head = 0; for (const t of trail) t.set(0, 0, 0);
  return {
    update(dt, { hero, camera, time, above }) {
      const X = hero ? hero.x : 0, Z = hero ? hero.z : 0; for (const { m, s, d } of ctx.far) m.visible = above || Math.hypot(s.center.x - X, s.center.z - Z) - s.radius < d;
      if (above) for (const m of ground) m.visible = false; else cap.visible = Math.hypot(boss.cx - X, boss.cz - Z) < boss.r + 46;
      for (const t of trail) t.z = Math.max(0, t.z - dt / 3.2);
      if (hero) { if (Math.hypot(hero.x - lx, hero.z - lz) > 1.1) { head = (head + 1) % TRAIL; lx = hero.x; lz = hero.z; } trail[head].set(hero.x, hero.z, Math.min(1, trail[head].z + dt * 3 + dt / 3.2)); }
      ctx.U.uGlow.value = 1 + 0.05 * Math.sin(time * 1.05); air.update(dt, hero, camera, above);
    },
    dispose() { ctx.U.uGlow.value = 1; },
  };
}
// the gills overhead: waves of light run out from the stalk
function gills(ctx) {
  return ctx.material({ key: 'fgills', uniforms: U, pars: `${PARS}\n#ifdef attribute\n attribute vec3 aG;\n#endif\n varying vec3 vG;`, vertex: 'vG = aG; transformed.y += sin(uTimeC * 0.5 + position.x * 0.3) * 0.05;', fragment: '{ float gv = smoothstep(1.2, 3.0, distance(cameraPosition, vCave)); if (uCut < 0.5 && gv < 0.98 && gv <= fungDither(gl_FragCoord.xy)) discard; }', // (a blade at the eye would fill the picture)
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
for (const [k, f] of Object.entries(view.models)) view.models[k] = ctx => { watch(ctx); return f(ctx); };
// ------------------------------------------------------------------ the parts whose GLSL is long: roof, tops of the rock, the pit
Object.assign(view.surfaces.ceiling, { material: ctx => { flowMaps(ctx); return ctx.material({ surface: 'srfw_stone_smooth', key: 'fceil', uniforms: U, pars: PARS, fragment: 'float cn = caveNoise(vCave.xz * 0.6); diffuseColor.rgb *= 0.45 + 0.7 * cn;',
  // glow-worms, and the same veins as below
  emissive: 'vec4 cA = fungA(vCave.xz); totalEmissiveRadiance += cA.gba * diffuseColor.rgb * 0.35 + mix(cA.gba, vec3(0.5, 1.0, 1.0), 0.35) * fungStars(vCave.xz) * 2.6 + cA.gba * fungVein(vCave.xz * 0.8) * (0.05 + 0.6 * fungPulse(cA.r));' }); } });
Object.assign(view.surfaces.cap, { material: ctx => ctx.material({ surface: 'srfw_moss', cut: true, key: 'fcap', uniforms: U, pars: PARS, fragment: 'float cr = caveField(vCave.xz).r; diffuseColor.rgb *= smoothstep(-5.0, -0.4, cr) * 0.92 + 0.08;',
  emissive: 'vec4 cA = fungA(vCave.xz); float ce = smoothstep(-4.5, -0.3, cr); totalEmissiveRadiance += ce * (cA.gba * fungVein(vCave.xz * 0.9) * (0.03 + 0.5 * fungPulse(cA.r)) + mix(cA.gba, fungB(vCave.xz).rgb, step(0.8, caveHash(floor(vCave.xz * 2.1)))) * fungStars(vCave.xz + 50.0) * 0.8);' }) });
Object.assign(view.surfaces.pit, { fluid: ctx => ctx.material({ key: 'fpit', uniforms: U, pars: PARS, fragment: 'diffuseColor.rgb = vec3(0.02);',
  emissive: `vec2 q = vCave.xz * 0.5; float t = uTimeC * 0.10; vec2 w = vec2(caveNoise(q + t), caveNoise(q + 20.0 - t)), w2 = vec2(caveNoise(q * 2.3 + w * 3.0 - t), caveNoise(q * 2.3 + 40.0 - w * 3.0 + t)); float n = caveNoise(q * 1.6 + w2 * 2.4), rg = pow(1.0 - abs(2.0 * n - 1.0), 5.0), fine = caveNoise(q * 9.0 + w2 * 4.0);
    vec4 pA = fungA(vCave.xz), pB = fungB(vCave.xz); vec3 hot = mix(pB.rgb, vec3(1.0, 0.30, 0.08), 0.65); float lip = smoothstep(1.2, -0.6, caveField(vCave.xz).g);
    totalEmissiveRadiance += (mix(pB.rgb * vec3(0.35, 0.2, 0.7), hot, w2.x) * (0.05 + 0.18 * w2.x * w2.x) + hot * rg * (0.18 + 0.55 * fine * w.y) + pA.gba * pow(w.x * w2.y, 4.0) * 2.0 + hot * step(0.93, fine) * 0.5) * (0.35 + 0.65 * lip);` }, { vertexColors: false }) });
view.surfaces.pit.material = ctx => pitWall(ctx);
// (foot: the rock under a wall, always there; a pit's own side shows only from inside the pit, or its back would glow through the black between rooms)
function pitWall(ctx, foot = false) { return ctx.material({ surface: 'srfw_stone_smooth', key: 'fpitw' + foot, uniforms: U, pars: PARS, fragment: (foot ? '' : 'vec2 pe = vec2(0.6, 0.0), pg = vec2(caveField(vCave.xz + pe).g - caveField(vCave.xz - pe).g, caveField(vCave.xz + pe.yx).g - caveField(vCave.xz - pe.yx).g); if (caveField(vCave.xz).g > 2.2 || dot(uCut > 0.5 ? uCam : cameraPosition.xz - vCave.xz, pg) > 0.02) discard;\n') + 'float ps = caveNoise(vec2((vCave.x + vCave.z) * 4.0, vCave.y * 0.6)), pt = caveNoise(vec2((vCave.x - vCave.z) * 3.3 + 7.0, vCave.y * 0.5)); diffuseColor.rgb *= 0.45 + 0.9 * smoothstep(0.2, 0.8, ps * 0.5 + pt * 0.5);', light: 'reflectedLight.indirectDiffuse *= smoothstep(-4.0, 0.0, vCave.y); { float dn = smoothstep(-0.2, -3.6, vCave.y), pn = caveNoise(vec2(vCave.x + vCave.z, vCave.y * 0.6 - uTimeC * 0.35) * 1.4); reflectedLight.indirectDiffuse += mix(fungB(vCave.xz).rgb, vec3(1.0, 0.30, 0.10), dn * dn * 0.6) * (dn * dn * dn * (0.08 + 0.45 * pn) + dn * (0.05 + 0.22 * pn) + 0.075); }' }, { side: THREE.DoubleSide }); }
