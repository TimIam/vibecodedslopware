// The Freezer Aisle: a glacier has swallowed a supermarket's frozen section (docs/DUNGEONS-2.md, "A dungeon's look").
// The idea everywhere: ice is looked INTO, not at. Its colour comes from inside (cracks, clouds and things frozen at real
// depth, moving against each other as you pass), snow is matt and blue, black lake ice is a mirror, and small warm
// lamps are the only fire in it. freezer_aisle-ice.js has the textures and GLSL, freezer_aisle-props.js the shapes.
import * as THREE from 'three';
import { iceTextures, ICE_GLSL, LOW_GLSL } from './freezer_aisle-ice.js';
import * as P from './freezer_aisle-props.js';
import { sample, gradient, ceilingAt, rockAt, pitAt } from '../cave.js';
import { rng } from '../rng.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const AURORA = ['#2fe0a4', '#35b8ff', '#8a63ff'];
// Where light sifts down through a crack in the roof: one or two a room. The same list feeds the lamps, the shafts and the roof.
const spotsOf = new WeakMap();
function shafts(floor) {
  if (spotsOf.has(floor)) return spotsOf.get(floor); const r = rng((floor.seed * 37 + 11) | 0), out = [];
  for (const n of floor.rooms) {
    const k = n.type === 'boss' ? 5 : n.type === 'gulf' ? 2 : n.type === 'side' || n.type === 'start' ? 1 : 2, a0 = r() * TAU;
    for (let i = 0; i < k; i++) { const a = a0 + i / k * TAU, d = n.r * (n.type === 'boss' ? 0.5 : n.type === 'gulf' ? 0.3 : 0.42), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) < 1.6) continue; out.push({ x, z, color: AURORA[(n.i + i) % 3], room: n, s: 0.8 + r() * 0.5 }); }
  }
  spotsOf.set(floor, out); return out;
}
// Turquoise light inside the walls, between the lamps
function glows(floor, r) {
  const out = []; for (let t = 0; t < 5000 && out.length < 60; t++) { const k = Math.floor(r() * floor.w * floor.h), v = floor.rock[k]; if (v < 0.3 || v > 0.9) continue; const x = floor.ox + (k % floor.w) * 0.5, z = floor.oz + Math.floor(k / floor.w) * 0.5; if (floor.lights.some(l => Math.hypot(l.x - x, l.z - z) < 5.5) || out.some(l => Math.hypot(l.x - x, l.z - z) < 9)) continue; const [nx, nz] = gradient(floor, floor.rock, x, z); out.push({ x, z, y: 1.2, nx: nx * 0.4, nz: nz * 0.4, color: r() < 0.75 ? '#27b7d8' : '#4a7dff', power: 1.0, reach: 8, steady: true, seed: r() * 9 }); }
  return out;
}

const PARS = ICE_GLSL;
const U = ctx => (ctx.iceU ||= iceTextures(ctx));
const uni = ctx => { const { signs, ...u } = U(ctx); return u; };
const UP = 'normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)', WN = 'inverseTransformDirection(normal, viewMatrix)';
// snow: blue in the shade, a grain of light here and there
const SNOW = /* glsl */`vec3 snowCol(vec2 p, float k) { float a = texture2D(uIce, p / 9.0).g, b = caveNoise(p * 1.7); return mix(vec3(0.115, 0.185, 0.36), vec3(0.33, 0.46, 0.68), smoothstep(0.2, 0.85, a * 0.75 + b * 0.25 + k)); }`;

// ------------------------------------------------------------------ the ground: matt blue snow, and ice you can fall over on
const FLOOR = /* glsl */`{
  vec2 p = vCave.xz; vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, vec3(0.0, 1.0, 0.0)); float lum = iceLum(L);
  float ragged = (texture2D(uIce, p / 5.0).g - 0.5) * 1.1 + (caveNoise(p * 3.1) - 0.5) * 0.22, edge = cf.b + ragged, ice = smoothstep(-0.03, 0.10, edge);
  vec3 tile = diffuseColor.rgb / max(vColor.rgb, vec3(0.02)) / (mix(0.42, 1.0, smoothstep(-0.1, 1.5, cf.r)) * mix(0.6, 1.0, smoothstep(0.0, 0.7, cf.g)));
  float rw = dot(p, vec2(11.5, 7.2)) + caveNoise(p * 1.1) * 9.0 + caveNoise(p * 0.3) * 14.0, rm = smoothstep(0.45, 0.75, caveNoise(p * 0.42 + 5.0)), rip = pow(max(0.0, 0.5 + 0.5 * sin(rw)), 3.0) * rm; float wind = sin(dot(p, vec2(2.1, 1.3)) + caveNoise(p * 0.55) * 7.0), shore = smoothstep(1.3, 0.0, -edge) * (1.0 - ice);
  float tread = smoothstep(0.50, 0.72, texture2D(uIce, p / 3.7 + 0.2).g) - 0.35 * smoothstep(0.45, 0.25, texture2D(uIce, p / 6.1).g); vec3 snow = snowCol(p, tread * 0.13 + rip * 0.16 + wind * 0.045 + shore * 0.22 + 0.25 * smoothstep(1.4, 0.2, cf.r)) * mix(0.62, 1.0, smoothstep(2.6, 0.3, cf.r)) * mix(vec3(1.0), tile, 0.8) * mix(0.55, 1.0, smoothstep(0.0, 0.5, cf.g));
  vec3 col = snow, lit = vec3(iceSpark(vCave, e) * (0.25 + lum) * 1.6) * vec3(0.7, 0.9, 1.0); float ro = 0.92; vec3 nn = wn; nn.xz += vec2(0.17, 0.11) * cos(rw) * rm; nn.xz += vec2(0.09, 0.055) * cos(dot(p, vec2(2.1, 1.3)) + caveNoise(p * 0.55) * 7.0);
  if (ice > 0.001) {
    vec2 sh = -e.xz / sqrt(max(1.77 - dot(e.xz, e.xz), 0.25));                       // where the eye goes once it is under the surface
    float depth = texture2D(uIce, (p + sh * 0.9) / 13.0).g; vec3 body = mix(vec3(0.0015, 0.010, 0.030), vec3(0.006, 0.070, 0.135), smoothstep(0.35, 0.72, depth)) * (0.7 + lum * 0.5);
    vec2 c0 = floor((p + sh * 1.1) / 7.0), q = fract((p + sh * 1.1) / 7.0) - 0.5; float h = caveHash(c0 + 3.7), an = h * 40.0; q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q * 1.75;
    if (h > 0.42 && max(abs(q.x), abs(q.y)) < 0.49) { float k = floor(fract(h * 17.0) * 7.99); vec4 s = texture2D(uShapes, (vec2(mod(k, 4.0), floor(k / 4.0)) + q + 0.5) / vec2(4.0, 2.0)); body *= 1.0 - 0.75 * s.g; body = mix(body, vec3(0.05, 0.022, 0.008) * (0.4 + lum), s.b * 0.7); body *= 1.0 - 0.8 * s.r * (1.0 - s.b); }
    float cr = 0.0, big = 0.0; for (int i = 0; i < 4; i++) { float f = float(i); cr += texture2D(uIce, (p + sh * f * 0.11) / 7.7).r * (1.0 - f * 0.23); if (i < 2) big += texture2D(uIce, (p + sh * f * 0.3) / 17.0 + 0.31).r * (0.8 - f * 0.4); }
    float near = smoothstep(2.6, 0.2, distance(p, uHero.xy)), bub = texture2D(uIce, (p + sh * 0.3) / 3.1).b;
    body += vec3(0.20, 0.50, 0.62) * (cr * 0.30 + big * 0.55) * (0.10 + lum * 0.7 + near * 0.35) + vec3(0.16, 0.34, 0.42) * bub * (0.02 + lum * 0.16);
    // the mirror: walk from here along the reflection until it meets the rock, and ask what light falls there
    vec3 rn = normalize(vec3((texture2D(uIce, p / 2.3).g - 0.5) * 0.05, 1.0, (texture2D(uIce, p / 2.3 + 0.5).g - 0.5) * 0.05)), R = reflect(-e, rn); float rl = max(0.02, length(R.xz)); vec2 rd = R.xz / rl; float t = 0.15, rise = R.y / rl, hit = 0.0;
    for (int i = 0; i < 9; i++) { float d = caveField(p + rd * t).r; if (d < 0.12) { hit = 1.0; break; } t += clamp(d * 0.95, 0.15, 6.0); if (t * rise > 5.0) break; }
    float ry = t * rise; vec2 rp = p + rd * t; vec3 mir = iceSky(vCave, R) * (0.8 + 0.4 * uGlow);
    if (hit > 0.5 && ry < 4.4) { vec3 wl = caveLight(vec3(rp.x, ry, rp.y), vec3(-rd.x, 0.0, -rd.y)); float st = texture2D(uIce, vec2(dot(rp, vec2(-rd.y, rd.x)), ry * 0.35) / 5.0).g; mir = mix(vec3(0.006, 0.03, 0.06), vec3(0.03, 0.16, 0.22), st) + wl * vec3(0.30, 0.52, 0.58) * (0.4 + st) * smoothstep(4.4, 2.4, ry); }
    float hs = dot(uHero.xy - p, rd), hd = distance(p + rd * hs, uHero.xy), hy = hs * rise; mir = mix(mir, vec3(0.05, 0.035, 0.035) + L * 0.10, step(0.0, hs) * smoothstep(0.36, 0.2, hd + smoothstep(1.2, 1.8, hy) * 0.16) * smoothstep(1.9, 1.7, hy) * 0.85);
    float F = 0.22 + 0.78 * pow(1.0 - clamp(e.y, 0.0, 1.0), 3.2), rim = smoothstep(0.42, 0.04, edge) * (0.35 + 0.65 * smoothstep(0.35, 0.65, caveNoise(p * 6.0 + ragged * 4.0)));
    vec3 is = body * (1.0 - F) + mir * F * 1.6;
    lit = mix(lit, is * (1.0 - rim * 0.8), ice); col = mix(col, mix(vec3(0.004, 0.012, 0.022), snow * 1.15, rim), ice); ro = mix(ro, mix(0.075, 0.6, rim), ice); nn = mix(nn, rn, ice * (1.0 - rim * 0.5));
  }
  diffuseColor.rgb = col; roughnessFactor = ro; metalnessFactor = 0.0; normal = normalize((viewMatrix * vec4(normalize(nn), 0.0)).xyz); totalEmissiveRadiance += lit; }`;

// ------------------------------------------------------------------ the walls
const WALL = /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}; vec2 N2 = normalize(vCaveN), T2 = vec2(N2.y, -N2.x); vec3 T = vec3(T2.x, 0.0, T2.y);
  vec2 uv = vec2(vIceUv.x, vCave.y); vec3 fc = texture2D(uFacet, vec2(uv.x / 4.6, uv.y / 7.4)).rgb, f2 = texture2D(uFacet, vec2(uv.x / 1.7, uv.y / 2.7) + 0.37).rgb; vec2 tl = (fc.rg * 2.0 - 1.0) * 0.52 + (f2.rg * 2.0 - 1.0) * 0.16;
  wn = normalize(wn + T * tl.x + vec3(0.0, tl.y * 0.9, 0.0)); vec3 L = caveLight(vCave, wn), La = caveLight(vCave, vec3(N2.x, 0.2, N2.y)); float lum = iceLum(La), ne = max(dot(wn, e), 0.0);
  vec2 sh = -vec2(dot(e, T), e.y) / max(0.42, dot(e, vec3(N2.x, 0.0, N2.y))) * 0.62 - tl * 0.25;       // how far things slide for each metre they are deep
  vec3 a = texture2D(uIce, (uv + sh * 0.15) / 7.5).rgb, b = texture2D(uIce, (uv + sh * 0.75) / 9.5 + 0.4).rgb, c = texture2D(uIce, (uv + sh * 2.0) / vec2(15.0, 12.0) + 0.13).rgb;
  float cloud = b.g * 0.55 + c.g * 0.45, top = smoothstep(1.2, 4.2, vCave.y);
  vec3 deep = vec3(0.003, 0.016, 0.046), blue = vec3(0.010, 0.085, 0.185), turq = vec3(0.035, 0.36, 0.45);
  vec3 ice = mix(deep, blue, smoothstep(0.3, 0.7, cloud)) * (0.8 + 0.7 * top) + turq * smoothstep(0.42, 0.78, cloud) * (0.045 + lum * 0.85) + La * mix(vec3(0.05, 0.10, 0.11), vec3(0.14, 0.24, 0.25), cloud) * 0.9;
  // held for later: something dark, a metre in, every so often along the wall
  vec2 g = vec2((uv.x + sh.x * 1.05) / 5.6, (vCave.y + sh.y * 1.05 - 0.2) / 2.75), id = vec2(floor(g.x), 0.0); float h = caveHash(id + floor(vec2(vIceUv.y * 0.0)) + 11.3), mine = step(0.38, h); vec2 q = vec2((fract(g.x) - 0.5) * 5.6 / 2.75 + (fract(h * 7.3) - 0.5) * 0.5, 0.5 - g.y); float lying = step(0.8, fract(h * 23.0));
  if (mine > 0.5 && max(abs(q.x), abs(q.y)) < 0.495) { if (fract(h * 13.0) > 0.5) q.x = -q.x; float k = mod(id.x * 3.0 + floor(h * 2.99), 8.0); vec4 s = texture2D(uShapes, (vec2(mod(k, 4.0), floor(k / 4.0)) + q + 0.5) / vec2(4.0, 2.0)); ice += (blue * 0.9 + turq * lum) * max(0.0, s.g - s.r) * 1.2; ice *= 1.0 - 0.45 * s.g; ice = mix(ice, vec3(0.13, 0.05, 0.012) * (0.12 + lum * 0.9), s.b * 0.75); ice *= 1.0 - 0.88 * s.r * (1.0 - s.b); }
  ice += vec3(0.30, 0.66, 0.78) * (a.r * 0.55 + b.r * 0.30 + c.r * 0.22) * (0.045 + lum * 0.55) + vec3(0.25, 0.5, 0.6) * (a.b * 0.3 + b.b * 0.2) * (0.03 + lum * 0.4) + vec3(0.10, 0.34, 0.42) * pow(fc.b, 4.0) * (0.02 + lum * 0.22);
  ice += pow(max(0.0, 1.0 - ne), 3.0) * (vec3(0.012, 0.06, 0.10) + iceSky(vCave, reflect(-e, wn)) * 0.8 + L * vec3(0.22, 0.4, 0.44));
  // snow lies on the ledges and creeps up from the floor; rime where the lamps breathe
  float n = caveNoise(vec2(uv.x * 1.3, uv.y * 3.0)), sn = clamp(smoothstep(0.42, 0.8, wn.y + n * 0.4) + smoothstep(0.75, 0.1, vCave.y - n * 0.75) + smoothstep(3.7, 4.2, vCave.y + n * 0.35) * 0.9, 0.0, 1.0), rime = smoothstep(0.52, 0.8, caveNoise(uv * vec2(0.8, 0.45)) * 0.6 + a.g * 0.4) * 0.4;
  vec3 snow = snowCol(vec2(uv.x, uv.y * 1.6), 0.12);
  diffuseColor.rgb = mix(mix(vec3(0.02, 0.055, 0.085), vec3(0.22, 0.36, 0.48), rime), snow, sn); roughnessFactor = mix(mix(0.16, 0.7, rime), 0.93, sn); metalnessFactor = 0.0;
  totalEmissiveRadiance += ice * (1.0 - sn) * (1.0 - rime * 0.6); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`;
// the glacier's back, seen from above: blue snow, crevasses with light in them, a bright lip where the ice is thin
const CAP = /* glsl */`{
  vec2 p = vCave.xz; vec3 e = iceEye(vCave), wn = ${WN}; float r = -caveField(p).r, lum = iceLum(caveLight(vCave, vec3(0.0, 1.0, 0.0))); float fade = smoothstep(5.6, 0.6, r);
  float rw = dot(p, vec2(11.5, 7.2)) + caveNoise(p * 1.1) * 9.0 + caveNoise(p * 0.3) * 14.0, rm = smoothstep(0.45, 0.75, caveNoise(p * 0.42 + 5.0)), rip = pow(max(0.0, 0.5 + 0.5 * sin(rw)), 3.0) * rm; float wind = sin(dot(p, vec2(1.1, 1.7)) + caveNoise(p * 0.4) * 6.0); wn.xz += vec2(0.10, 0.15) * cos(dot(p, vec2(1.1, 1.7)) + caveNoise(p * 0.4) * 6.0);
  vec2 sh = -e.xz * 0.55; float cw = smoothstep(0.5, 0.75, caveNoise(p * 0.13)), crev = texture2D(uIce, p / 34.0).r * cw, cd = texture2D(uIce, (p + sh) / 34.0).r * cw, lip = smoothstep(0.75, 0.05, r + (caveNoise(p * 2.2) - 0.5) * 0.5);
  diffuseColor.rgb = snowCol(p, wind * 0.06 - 0.12) * mix(0.03, 0.46, fade * fade) * (1.0 - crev * 0.7); roughnessFactor = 0.95; metalnessFactor = 0.0;
  totalEmissiveRadiance += (vec3(0.02, 0.20, 0.27) * (crev * 0.5 + cd * 0.7) * fade + vec3(0.03, 0.24, 0.32) * lip * (0.10 + lum * 1.1)) + iceSpark(vCave, e) * fade * 0.2; normal = normalize((viewMatrix * vec4(normalize(wn), 0.0)).xyz); }`;
// between a wall that is cut down and one that is not the ice slopes, it does not step
const CAPV = /* glsl */`{ vec2 q = position.xz; float d = caveField(q).r; vec2 g = vec2(0.0); for (int i = 1; i < 4; i++) { float s = float(i) * 0.9; g += vec2(caveField(q + vec2(s, 0.0)).r - caveField(q - vec2(s, 0.0)).r, caveField(q + vec2(0.0, s)).r - caveField(q - vec2(0.0, s)).r) / (6.0 * s); } transformed.y *= mix(1.0, caveCut(g, q) / caveCut(aN, q), smoothstep(0.1, 1.5, -d)); transformed.y = mix(transformed.y, 0.78, smoothstep(2.2, 5.0, -d)); }`;
const CEIL = /* glsl */`{
  vec2 p = vCave.xz; vec3 e = iceEye(vCave), wn = ${WN}; vec2 tl = texture2D(uFacet, p / 6.3).rg * 2.0 - 1.0; wn = normalize(wn + vec3(tl.x, 0.0, tl.y) * 0.4);
  vec2 sh = -e.xz / max(0.35, abs(e.y)) * 0.6; vec3 a = texture2D(uIce, (p + sh * 0.2) / 5.0).rgb, b = texture2D(uIce, (p + sh * 1.4) / 9.0 + 0.2).rgb; vec3 L = caveLight(vec3(p.x, 1.0, p.y), vec3(0.0, 1.0, 0.0)) * 0.6; float lum = iceLum(L);
  vec3 ice = mix(vec3(0.003, 0.012, 0.036), vec3(0.008, 0.062, 0.14), smoothstep(0.3, 0.75, b.g)) + vec3(0.03, 0.26, 0.34) * smoothstep(0.45, 0.8, b.g) * (0.05 + lum) + L * 0.07 + vec3(0.25, 0.6, 0.72) * (a.r * 0.45 + b.r * 0.4) * (0.05 + lum * 0.5); vec3 sky = vec3(0.0);
  for (int i = 0; i < 16; i++) { vec4 s = uSpot[i]; if (s.w <= 0.0) continue; float d = distance(p, s.xy) / s.w; if (d > 1.0) continue; float k = pow(1.0 - d, 2.0), wv = 0.75 + 0.25 * sin(uTimeC * 0.7 + s.z * 20.0); vec3 c = s.z < 0.5 ? vec3(0.05, 0.95, 0.6) : s.z < 1.5 ? vec3(0.08, 0.55, 1.0) : vec3(0.42, 0.22, 1.0); sky += c * k * wv * (0.22 + 3.2 * pow(max(a.r, b.r * 0.8), 1.5) + 1.6 * smoothstep(0.75, 1.0, k + a.g * 0.25)); }
  ice += sky / (1.0 + max(sky.r, max(sky.g, sky.b)) * 0.8);      // several cracks may overlap: the sum rolls off, it never burns out
  diffuseColor.rgb = vec3(0.025, 0.06, 0.09); roughnessFactor = 0.55; metalnessFactor = 0.0; totalEmissiveRadiance += ice; normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`;
const PIT = /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}; float y = -vCave.y, al = dot(vCave.xz, vec2(wn.z, -wn.x) / max(0.2, length(wn.xz))); vec3 q = vCave; vec2 tl = (texture2D(uFacet, vec2(al, q.y * 0.45) / 6.5).rg * 2.0 - 1.0) * 0.26; wn = normalize(wn + vec3(tl.x, tl.y, -tl.x));
  vec3 L = caveLight(vec3(q.x, 0.5, q.z), wn) * exp(-y * 0.42); vec3 c = iceBody(vCave, wn, e, L, 0.75 * exp(-y * 0.5));
  float band = smoothstep(0.45, 0.8, caveNoise(vec2(y * 1.9 + caveNoise(q.xz * 0.5) * 1.2, 3.0))); c += vec3(0.01, 0.10, 0.15) * band * exp(-y * 0.16) + vec3(0.03, 0.30, 0.36) * exp(-y * 1.1) * 0.35;      // years of snow, pressed into bands
  c = mix(c, vec3(0.010, 0.060, 0.120), smoothstep(3.0, 13.0, y)); float sn = smoothstep(0.45, 0.1, y + (caveNoise(q.xz * 2.0) - 0.5) * 0.4);
  diffuseColor.rgb = mix(vec3(0.02, 0.05, 0.08), snowCol(q.xz, 0.0), sn) * exp(-y * 0.3); roughnessFactor = mix(0.25, 0.9, sn); metalnessFactor = 0.0; totalEmissiveRadiance += c * (1.0 - sn); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`;
// far down: mist that turns, and lights nobody has ever been able to explain
const DEEP = /* glsl */`{
  vec3 e = iceEye(vCave); vec2 p = vCave.xz - e.xz / max(0.3, e.y) * 5.0; float w = caveNoise(p * 0.16 + uTimeC * 0.05), m = caveNoise(p * 0.34 + w * 2.0 - uTimeC * 0.04) * 0.6 + caveNoise(p * 0.9 + w * 3.0) * 0.4; vec3 c = mix(vec3(0.002, 0.012, 0.034), vec3(0.018, 0.115, 0.20), smoothstep(0.25, 0.85, m));
  for (int k = 0; k < 2; k++) { vec2 g = p / (3.1 + float(k) * 2.3) + float(k) * 7.7, i = floor(g); float h = caveHash(i); if (h < 0.45) continue; vec2 o = vec2(fract(h * 17.0), fract(h * 41.0)) * 0.6 + 0.2; float d = length(fract(g) - o) * (3.1 + float(k) * 2.3), tw = 0.7 + 0.3 * sin(uTimeC * (0.6 + h) + h * 30.0); c += (h > 0.8 ? vec3(1.0, 0.45, 0.12) : vec3(0.12, 0.75, 0.9)) * tw * (exp(-d * d * 22.0) * 1.1 + exp(-d * 2.4) * 0.16); }
  diffuseColor.rgb = vec3(0.0); roughnessFactor = 1.0; totalEmissiveRadiance = c; }`;

// ------------------------------------------------------------------ materials for the things that stand about
const LOWV = 'transformed.y *= iceLow(instanceMatrix[3].xz);';
// anything of ice, snow and goods in one: the vertex colour says which (dark blue: ice)
const NEAR = /* glsl */`if (!isOrthographic) {      // whatever comes between the eye and the hero thins out
  vec2 ab = uHero.xy - cameraPosition.xz, ap = vCave.xz - cameraPosition.xz; float l2 = max(dot(ab, ab), 0.01), tt = clamp(dot(ap, ab) / l2, 0.0, 0.86), away = min(length(ap - ab * tt) / 0.85, length(ap) / 1.3);
  if (away < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.6 + 0.4) discard; }`;
const PROP = /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}, vc = vColor.rgb; float isIce = smoothstep(0.02, 0.10, vc.b - vc.r * 1.6) * smoothstep(0.16, 0.05, vc.r), n = caveNoise(vCave.xz * 3.0 + vCave.y), lum = iceLum(caveLight(vCave, wn));
  vec3 L = caveLight(vCave, normalize(wn + vec3(0.0, 0.3, 0.0))); float cap = smoothstep(0.55, 0.85, wn.y + (n - 0.5) * 0.35), snowy = smoothstep(0.24, 0.42, min(vc.r, vc.g)) * step(vc.r, vc.b * 1.02);
  vec3 c = iceBody(vCave, wn, e, L, smoothstep(0.02, 0.32, vc.g)); float ice = isIce * (1.0 - cap * 0.85);
  vec3 dc = mix(diffuseColor.rgb * 0.8, snowCol(vCave.xz + vCave.y * 0.6, mix(-0.04, 0.2, smoothstep(0.0, 0.16, vCave.y))), max(cap * mix(0.55, 1.0, isIce), snowy)); diffuseColor.rgb = mix(dc, vec3(0.02, 0.055, 0.085), ice);
  roughnessFactor = mix(mix(0.55, 0.93, max(cap, snowy)), 0.14, ice); metalnessFactor = 0.0; totalEmissiveRadiance += c * ice + iceSpark(vCave, e) * (0.15 + lum) * snowy; }`;
function mats(ctx) {
  if (ctx.iceMats) return ctx.iceMats; const u = uni(ctx), std = (o, m) => ctx.material({ uniforms: u, ...o, pars: PARS + SNOW + (o.pars || '') }, m), hum = 'varying float vHum;', humV = 'vHum = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.73);', flick = 'float fl = 0.86 + 0.14 * sin(uTimeC * 47.0 + vHum * 50.0) * step(0.55, vHum); fl *= vHum > 0.45 ? 1.0 - 0.85 * step(0.90, caveNoise(vec2(uTimeC * 5.0, vHum * 90.0))) : 1.0;';
  return ctx.iceMats = {
    prop: std({ key: 'faprop', emissive: PROP }), tall: std({ key: 'fatall', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + PROP }, { side: THREE.DoubleSide }),
    // a column goes up to the roof; where there is no roof to be seen (from above) it comes to a point instead
    col: std({ key: 'facol', pars: LOW_GLSL, vertex: 'transformed.xz *= mix(1.0, 0.06 + 0.94 * smoothstep(1.0, 0.25, transformed.y / 4.4), uCut); ' + LOWV, emissive: NEAR + PROP }, { side: THREE.DoubleSide }),
    fringe: std({ key: 'fafringe', pars: LOW_GLSL, vertex: 'transformed *= smoothstep(0.55, 1.0, iceLow(instanceMatrix[3].xz));', emissive: PROP }), roof: std({ key: 'faroof', emissive: PROP }),
    // clear ice round something real: mostly not there, white where it is chipped, cracked or seen edge on
    clear: std({ key: 'faclear', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + `{ vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, wn); float lum = iceLum(L), ne = max(dot(wn, e), 0.0), fr = pow(max(0.0, 1.0 - ne), 2.4); vec3 a = iceIn(vCave - e * 0.1, wn, 0.55), b = iceIn(vCave - e * 0.45, wn, 0.35); float cap = smoothstep(0.6, 0.9, wn.y + caveNoise(vCave.xz * 4.0) * 0.25 - 0.1);
      totalEmissiveRadiance += mix(vec3(0.02, 0.13, 0.20), vec3(0.10, 0.44, 0.52), b.g) * (0.35 + lum * 1.2) + vec3(0.4, 0.75, 0.85) * (a.r * 0.7 + b.r * 0.35 + a.b * 0.35) * (0.08 + lum * 0.7) + fr * (vec3(0.05, 0.2, 0.28) + L * 0.4); diffuseColor.rgb = mix(vec3(0.03, 0.08, 0.11), snowCol(vCave.xz, 0.2), cap); roughnessFactor = mix(0.08, 0.9, cap); diffuseColor.a = clamp(0.20 + b.g * 0.16 + fr * 0.62 + a.r * 0.5 + a.b * 0.25 + cap, 0.0, 0.97); }` }, { transparent: true, depthWrite: false }),
    glass: std({ key: 'faglass', pars: LOW_GLSL, vertex: LOWV, emissive: `{ vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, wn); float f = texture2D(uIce, (vCave.xy + vCave.z) / 2.1).g, c = texture2D(uIce, (vCave.xy + vCave.z) / 2.7).r, fr = pow(max(0.0, 1.0 - abs(dot(wn, e))), 2.5); diffuseColor.rgb = vec3(0.3, 0.42, 0.52); roughnessFactor = 0.1; diffuseColor.a = clamp(smoothstep(0.42, 0.75, f) * 0.6 + c * 0.35 + fr * 0.6 + 0.08, 0.0, 0.85); totalEmissiveRadiance += vec3(0.04, 0.12, 0.16) * smoothstep(0.42, 0.75, f); }` }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    cold: std({ key: 'facold', pars: LOW_GLSL + hum, vertex: humV + LOWV, emissive: `{ ${flick} diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(0.42, 0.78, 1.0) * 0.62 * fl; }` }),
    warm: std({ key: 'fawarm', pars: LOW_GLSL, vertex: 'transformed *= smoothstep(0.55, 1.0, iceLow(instanceMatrix[3].xz));', emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(1.0, 0.50, 0.14) * (2.6 + 0.5 * sin(uTimeC * 11.0 + vCave.x * 9.0) * sin(uTimeC * 6.3 + vCave.z)); }' }),
    lamp: std({ key: 'falamp', pars: LOW_GLSL, vertex: 'transformed *= smoothstep(0.55, 1.0, iceLow(instanceMatrix[3].xz));', emissive: PROP }),
    eyes: std({ key: 'faeyes', emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = mix(vec3(0.3, 0.9, 1.0), vec3(1.0, 0.5, 0.15), smoothstep(6.0, 3.0, distance(vCave.xz, uHero.xy))) * (0.35 + 2.6 * smoothstep(9.0, 3.5, distance(vCave.xz, uHero.xy))) * smoothstep(0.02, 0.08, abs(fract(uTimeC * 0.13) - 0.5)); }' }),
    sign: ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: U(ctx).signs, roughness: 0.6, emissive: 0xffffff, emissiveMap: U(ctx).signs, emissiveIntensity: 0.22 }), { key: 'fasign', pars: LOW_GLSL, vertex: LOWV })),
    // cold air: it pours out along the ground and is gone
    mist: std({ key: 'famist', pars: LOW_GLSL + 'varying vec2 vMu;', vertex: 'vMu = uv;' + LOWV, emissive: '{ float n = caveNoise(vec2(vCave.x + vCave.z, vMu.y * 3.0 - uTimeC * 0.55) * vec2(1.6, 1.0)) * 0.6 + caveNoise(vec2(vCave.x - vCave.z, vMu.y * 6.0 - uTimeC * 0.8) * vec2(3.1, 1.0)) * 0.4; float side = smoothstep(0.0, 0.25, vMu.x) * smoothstep(1.0, 0.75, vMu.x); diffuseColor.rgb = vec3(0.25, 0.38, 0.5); diffuseColor.a = side * smoothstep(1.0, 0.25, vMu.y) * smoothstep(0.0, 0.08, vMu.y) * smoothstep(0.3, 0.75, n) * 0.55; totalEmissiveRadiance = vec3(0.05, 0.11, 0.15); }' }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  };
}
const own = (ctx, g) => ctx.keep(g);
const part = (ctx, geometry, material, o = {}) => ({ geometry: own(ctx, geometry), material, ...o });
const pour = (w, d, y0) => { const g = new THREE.PlaneGeometry(w, 1, 6, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i), x = p.getX(i); p.setXYZ(i, x * (1 + t * 0.9), Math.max(0.05, y0 * (1 - Math.min(1, t * 3.2)) + 0.07), 0.42 + t * d); g.attributes.uv.setY(i, t); } g.computeVertexNormals(); return g; };
// several shapes under one name, dealt out by the prop's own number: models[name] gives nothing, build() places them
const later = () => [];
const deal = (ctx, name, n) => { const out = Array.from({ length: n }, () => []); for (const p of ctx.floor.props) if (p.name === name) out[p.v % n].push({ ...p }); return out; };

const models = {
  column: later, spire: later, stalagmite: later, curtain: later, shard: later, drift: later, rubble: later, boxes: later, frozen_shopper: later, titan: later,
  cabinet: ctx => { const m = mats(ctx), g = P.cabinet(); return [part(ctx, g.body, m.tall), part(ctx, g.glow, m.cold, { cast: false }), part(ctx, g.sign, m.sign, { cast: false }), part(ctx, g.glass, m.glass, { cast: false, receive: false, order: 3 }), part(ctx, pour(1.2, 2.3, 0.5), m.mist, { cast: false, receive: false, order: 4 })]; },
  chest: ctx => { const m = mats(ctx), g = P.chest(); return [part(ctx, g.body, m.prop), part(ctx, g.sign, m.sign, { cast: false }), part(ctx, g.glass, m.glass, { cast: false, receive: false, order: 3 }), part(ctx, pour(1.5, 1.7, 0.95), m.mist, { cast: false, receive: false, order: 4 })]; },
  frozen_cart: ctx => { const m = mats(ctx), g = P.frozenCart(); return [part(ctx, g.inside, m.prop), part(ctx, g.snow, m.prop, { cast: false }), part(ctx, g.ice, m.clear, { cast: false, receive: false, order: 2 })]; },
  monolith: ctx => { const m = mats(ctx), g = P.monolith(); return [part(ctx, g.inside, m.tall, { cast: false }), part(ctx, g.eyes, m.eyes, { cast: false }), part(ctx, g.snow, m.tall), part(ctx, g.ice, m.clear, { cast: false, receive: false, order: 2 })]; },
  snowman: ctx => { const m = mats(ctx), g = P.snowman(); return [part(ctx, g.body, m.prop), part(ctx, g.sign, m.sign, { cast: false })]; },
  coldstore: ctx => { const m = mats(ctx), g = P.coldstore(); return [part(ctx, g.body, m.tall), part(ctx, g.glow, m.warm, { cast: false }), part(ctx, g.sign, m.sign, { cast: false }), part(ctx, pour(1.5, 2.6, 0.4), m.mist, { cast: false, receive: false, order: 4 })]; },
  throne: ctx => { const m = mats(ctx), g = P.throne(); return [part(ctx, g.body, m.tall), part(ctx, g.glow, m.cold, { cast: false }), part(ctx, g.sign, m.sign, { cast: false }), part(ctx, pour(2.8, 3.2, 0.5), m.mist, { cast: false, receive: false, order: 4 })]; },
  falls: ctx => { const m = mats(ctx); return [part(ctx, P.curtain(401, 2.7, 4.3, -9, 17, 1.7), m.tall, { cast: false })]; },
  lamp: ctx => { const m = mats(ctx), g = P.lantern(); return [part(ctx, g.body, m.lamp, { cast: false }), part(ctx, g.glow, m.warm, { cast: false })]; },
};

// ------------------------------------------------------------------ the two bridges
const TRAIL = 9;
const CLEAR = /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}; vec2 p = vCave.xz; vec3 L = caveLight(vCave, vec3(0.0, 1.0, 0.0)); float lum = iceLum(L), ne = max(dot(wn, e), 0.0), top = smoothstep(0.7, 0.95, wn.y);
  vec3 t1 = texture2D(uIce, p / 2.2).rgb, t2 = texture2D(uIce, (p - e.xz * 0.25) / 4.0 + 0.3).rgb; float grain = caveNoise(p * 5.0) * 0.6 + caveNoise(p * 13.0) * 0.4;
  // frost grows out from under the feet, and what was stepped on before is still going
  float bloom = 0.0; for (int i = 0; i < ${TRAIL}; i++) { vec4 s = uTrail[i]; if (s.z <= 0.0) continue; float d = distance(p, s.xy) + (grain - 0.5) * 0.9 + (t1.g - 0.5) * 0.7; bloom = max(bloom, s.z * smoothstep(1.55 * s.w, 0.15, d)); }
  float feather = 0.32 + 0.68 * smoothstep(0.28, 0.72, grain + t1.r * 0.6), frost = bloom * feather * top, front = smoothstep(0.02, 0.22, bloom) * smoothstep(0.6, 0.22, bloom) * top;
  float lie = smoothstep(0.60, 0.74, caveNoise(p * 0.75 + 4.0) * 0.72 + grain * 0.28) * top * smoothstep(1.0, 0.75, abs(vBu.x)), rim = smoothstep(0.86, 1.0, abs(vBu.x)) * top;       // a little snow that lies on nothing
  float ends = smoothstep(1.5, 0.1, min(vBu.y, vBl - vBu.y)) * smoothstep(0.35, 0.7, grain + 0.1) * top, fr = pow(max(0.0, 1.0 - ne), 3.0), spark = iceSpark(vCave, e) * top;
  float glint = pow(max(0.0, sin(dot(p, vec2(0.7, 1.1)) * 1.3 + dot(e.xz, vec2(5.0, 3.0)) + uTimeC * 0.35)), 60.0) * top;       // a slow gleam that runs along it
  diffuseColor.rgb = mix(vec3(0.05, 0.12, 0.16), snowCol(p, 0.35) * 1.15, clamp(max(frost, max(lie, ends)), 0.0, 1.0)); roughnessFactor = mix(0.06, 0.8, clamp(frost + lie + ends, 0.0, 1.0));
  totalEmissiveRadiance += vec3(0.10, 0.42, 0.50) * (0.25 + lum) * (frost * 0.6 + front * 1.7) + vec3(0.3, 0.7, 0.8) * (0.25 + lum) * (t2.r * 0.5 + rim * 0.5 + glint * 0.8) + iceSky(vCave, reflect(-e, vec3(0.0, 1.0, 0.0))) * 0.6 + vec3(spark * 2.5);
  diffuseColor.a = clamp(0.035 + frost * 0.88 + front * 0.35 + lie * 0.8 + ends * 0.75 + rim * 0.16 + t2.r * 0.10 + fr * 0.38 + spark + glint * 0.30, 0.0, 0.96); }`;
function bridgeGeo(ctx, L, w, clear, seed) {
  const n = Math.ceil(L * 3), prof = clear ? [[-1, 0], [-0.62, 0], [0, 0], [0.62, 0], [1, 0], [0.86, -0.17], [0.4, -0.3], [-0.4, -0.3], [-0.86, -0.17]] : [[-1.02, 0.1], [-0.8, 0.02], [-0.3, 0], [0.3, 0], [0.8, 0.02], [1.02, 0.1], [1.16, -0.08], [0.95, -0.42], [0.45, -0.72], [-0.45, -0.72], [-0.95, -0.42], [-1.16, -0.08]], k = prof.length, pos = [], uv = [], idx = [], col = [], S = new THREE.Color(P.INK.snow), I = new THREE.Color(P.INK.ice);
  for (let i = 0; i <= n; i++) { const t = i / n, z = (t - 0.5) * L, arch = Math.sin(t * Math.PI); for (let q = 0; q < k; q++) { const [x, y] = prof[q], wob = 1 + (clear ? 0.05 : 0.1) * ctx.noise(z * 0.9 + seed, x * 2, 3), Y = y < 0 ? y * (clear ? 1 : 1.9 - arch * 1.1) + ctx.noise(z * 0.8, x * 3, seed) * (clear ? 0.03 : 0.22) : y * (0.6 + 0.8 * Math.abs(ctx.noise(z * 1.1, x, seed))); const end = clamp(Math.min(t, 1 - t) * L / 0.8, 0, 1); pos.push(x * w / 2 * wob * (0.82 + 0.18 * end), Y - (y >= 0 ? (1 - end) * 0.09 - 0.012 : 0), z); uv.push(x, t * L); C3.copy(y < -0.05 ? I : S); col.push(C3.r, C3.g, C3.b); } }
  for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) { const a = i * k + q, b = i * k + (q + 1) % k; idx.push(a, a + k, b, b, a + k, b + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return own(ctx, g);
}
const C3 = new THREE.Color();
function bridge(ctx, b) {
  const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), clear = b.kind === 'clear', o = new THREE.Group(), m = mats(ctx); o.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); o.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); o.name = 'cave-bridge';
  if (clear) {
    const u = ctx.trail ||= { value: Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 0, 1)) };
    const mt = ctx.material({ key: 'faclearbridge', uniforms: { ...uni(ctx), uTrail: u, uBl: { value: L } }, pars: PARS + SNOW + `uniform vec4 uTrail[${TRAIL}]; uniform float uBl; varying vec2 vBu;\n#define vBl uBl\n`, vertex: 'vBu = uv;', emissive: CLEAR }, { transparent: true, depthWrite: false });
    const g = bridgeGeo(ctx, L + 0.7, b.w * 1.03, true, 3), k = new THREE.Mesh(g, mt); k.renderOrder = 2; k.position.y = 0.012; o.add(k); return o;
  }
  const mesh = new THREE.Mesh(bridgeGeo(ctx, L + 0.9, b.w * 1.05, false, 7), m.solid ||= ctx.material({ key: 'fasolid', uniforms: uni(ctx), pars: PARS + SNOW, emissive: PROP })); mesh.castShadow = mesh.receiveShadow = true; o.add(mesh);
  // broken shelf uprights for posts, a wire of small warm bulbs: somebody meant this one to be found
  const s = new P.Shape(17), bulbs = new P.Shape(18), n = Math.max(3, Math.round(L / 2.1)), x = b.w / 2 + 0.05;
  for (const q of [-1, 1]) for (let i = 0; i <= n; i++) { const z = (i / n - 0.5) * (L - 0.4), lean = (s.r() - 0.5) * 0.16; s.rod([q * x, -0.2, z], [q * (x + lean * 0.5), 0.92, z + lean], 0.035, '#5d7186', 5); s.ball(q * (x + lean * 0.5), 0.95, z + lean, 0.075, 0.055, 0.075, P.INK.snow, 1); if (i < n) for (let k = 0; k < 4; k++) { const f = t => { const sag = 0.86 - Math.sin(t * Math.PI) * 0.2; return [q * x, sag, z + t * (L - 0.4) / n]; }, a = f(k / 4), c = f((k + 1) / 4); s.rod(a, c, 0.012, P.INK.dark, 4); if (k) bulbs.ball(a[0], a[1] - 0.05, a[2], 0.04, 0.055, 0.04, '#ffffff', 1); } }
  for (const q of [-1, 1]) for (let z = -L / 2 + 0.6; z < L / 2 - 0.4; z += 0.55) s.spike({ x: q * b.w * 0.5, y: -0.25, z: z + s.r() * 0.3, h: 0.3 + s.r() * 1.0, r: 0.06 + s.r() * 0.05, seg: 6, rows: 6, down: true, lean: 0.02 });
  const post = new THREE.Mesh(own(ctx, s.geometry()), mesh.material); post.castShadow = true; o.add(post);
  o.add(new THREE.Mesh(own(ctx, bulbs.geometry()), m.bulb ||= ctx.material({ key: 'fabulb', emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(1.0, 0.52, 0.16) * (2.0 + 0.8 * sin(uTimeC * 2.0 + vCave.x * 3.0 + vCave.z * 5.0)); }' })));
  return o;
}

// ------------------------------------------------------------------ everything else
function build(ctx) {
  const { floor, low } = ctx, m = mats(ctx), r = rng((floor.seed * 71 + 9) | 0), u = U(ctx), boss = floor.rooms.at(-1), I = (n, g, mt, items, o) => items.length ? ctx.instances(n, [part(ctx, g, mt, o)], items, o) : [];
  u.uBoss.value.set(boss.cx, boss.cz, boss.r, 0);
  const ground = [], sky = [];                                     // what only the cameras on the ground see (roof things)
  // ---- the props that come in several shapes
  const cols = deal(ctx, 'column', 2); cols.forEach((it, i) => I('column', P.column(101 + i), m.col, it.map(p => ({ ...p, sy: 1 / p.s })), { cast: false }));
  deal(ctx, 'spire', 1).forEach((it, i) => I('spire', P.spire(105 + i), m.tall, it, { cast: false }));
  sky.push(...I('columntop', P.columnTop(), m.roof, cols.flat().map(p => ({ ...p, y: 4.05, sy: Math.max(1, (ceilingAt(floor, p.x, p.z) - 3.6) / 1.5 / p.s) })), { cast: false }));
  deal(ctx, 'stalagmite', 2).forEach((it, i) => I('stalagmite', P.stalagmites(111 + i), m.tall, it, { cast: !low }));
  deal(ctx, 'curtain', 1).forEach((it, i) => I('curtain', P.curtain(121 + i), m.tall, it.map(p => ({ ...p, sy: 1 / p.s })), { cast: false }));
  deal(ctx, 'shard', 1).forEach((it, i) => I('shard', P.shards(131 + i), m.tall, it)); deal(ctx, 'drift', 1).forEach((it, i) => I('drift', P.drift(141 + i), m.prop, it, { cast: false }));
  I('rubble', P.rubble(151), m.prop, deal(ctx, 'rubble', 1)[0], { cast: false }); deal(ctx, 'boxes', 2).forEach((it, i) => I('boxes', P.boxes(161 + i), m.prop, it, { cast: false })); deal(ctx, 'titan', 2).forEach((it, i) => I('titan', P.titan(171 + i), m.tall, it, { cast: false }));
  deal(ctx, 'frozen_shopper', 2).forEach((it, i) => { if (!it.length) return; const g = P.frozenShopper(i); ctx.instances('shopper', [part(ctx, g.inside, m.tall), part(ctx, g.snow, m.tall, { cast: false }), part(ctx, g.ice, m.clear, { cast: false, receive: false, order: 2 })], it); });

  // ---- icicles along the tops of the walls and the lip of the chasm, snow banked up against the rock
  const along = (f, step, fn) => { const o = ctx.fill(f); for (const run of ctx.runs(o)) { let left = step * r(); for (let i = 1; i < run.v.length; i++) { const a = run.v[i - 1] * 2, b = run.v[i] * 2, dx = o.pos[b] - o.pos[a], dz = o.pos[b + 1] - o.pos[a + 1], l = Math.hypot(dx, dz); left -= l; if (left < 0) { left += step * (0.8 + r() * 0.5); fn(o.pos[b], o.pos[b + 1]); } } } };
  const tops = [[], []], lips = [[]];
  along(k => floor.rock[k], low ? 2 : 1.05, (x, z) => { const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6); if (ctx.noise(x / 5, 1, z / 5) < -0.35 || (!gx && !gz)) return; tops[r() < 0.5 ? 0 : 1].push({ x: x + gx * 0.16, y: 4.18, z: z + gz * 0.16, rot: Math.atan2(gx, gz), s: 0.9 + r() * 0.5, sy: 0.8 + r() * 0.9 }); });
  if (floor.pitKind) along(k => Math.min(-floor.pit[k], floor.rock[k]), low ? 1.8 : 0.95, (x, z) => { if (pitAt(floor, x, z) < -0.6 || floor.bridges.some(b => Math.hypot(b.a[0] - x, b.a[1] - z) < 1 || Math.hypot(b.b[0] - x, b.b[1] - z) < 1)) return; const [gx, gz] = gradient(floor, floor.pit, x, z, 0.6); lips[0].push({ x: x - gx * 0.04, y: -0.09, z: z - gz * 0.04, rot: Math.atan2(gx, gz), s: 1, sy: 0.7 + r() * 0.9 }); });
  tops.forEach((it, i) => I('fringe', P.fringe(181 + i, 1.15), m.fringe, it, { cast: false })); lips.forEach((it, i) => I('lip', P.fringe(183 + i, 0.95), m.roof, it, { cast: false }));
  { // the bank: a ribbon of snow that hides the seam between wall and floor
    const o = ctx.fill(k => floor.rock[k]), pos = [], idx = [], col = [], rows = [[-0.35, 1.1], [0.05, 1], [0.32, 0.62], [0.62, 0.2], [1.0, -0.06]], S = new THREE.Color(P.INK.snow);
    for (const run of ctx.runs(o)) { const n = run.v.length, base = pos.length / 3; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n] * 2, x = o.pos[v], z = o.pos[v + 1], [gx, gz] = gradient(floor, floor.rock, x, z, 0.7), q = clamp(ctx.noise(x / 2.7, 9, z / 2.7) * 0.6 + ctx.noise(x / 1.1, 4, z / 1.1) * 0.25 + 0.45, 0, 1), H = (0.08 + 0.55 * q * q) * clamp((pitAt(floor, x + gx, z + gz) - 0.2) / 1.2, 0, 1); for (const [d, h] of rows) { pos.push(x + gx * d * (0.7 + q * 0.7), h * H - (d >= 1 ? 0.02 : 0), z + gz * d * (0.7 + q * 0.7)); col.push(S.r, S.g, S.b); } if (i && pitAt(floor, x + gx * 0.4, z + gz * 0.4) > 0.05) for (let k = 0; k < 4; k++) { const a = base + (i - 1) * 5 + k, b = base + i * 5 + k; idx.push(a, a + 1, b, b, a + 1, b + 1); } } }
    ctx.mesh(pos, idx, col, null, ctx.material({ key: 'fabank', uniforms: uni(ctx), pars: PARS + SNOW, emissive: PROP + ' diffuseColor.a = smoothstep(0.0, 0.09, vCave.y);' }, { side: THREE.DoubleSide, transparent: true }), { name: 'snowbank' });
  }
  // ---- the glacier goes on: dark ice out to where no camera looks
  { const { w, h, ox, oz, rock } = floor, p = [], ix = [], Y = 0.8, B = 45, quad = (a, b, c, d) => { const o = p.length / 3; p.push(a, Y, b, c, Y, b, a, Y, d, c, Y, d); ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }, x1 = ox + (w - 1) / 2, z1 = oz + (h - 1) / 2;
    for (let j = 0; j < h; j++) for (let i = 0, a = -1; i <= w; i++) { const deep = i < w && rock[j * w + i] < -4.8; if (deep && a < 0) a = i; if (!deep && a >= 0) { quad(ox + a / 2 - 0.25, oz + j / 2 - 0.26, ox + i / 2 - 0.25, oz + j / 2 + 0.26); a = -1; } }
    for (const q of [[ox - B, oz - B, x1 + B, oz], [ox - B, z1, x1 + B, z1 + B], [ox - B, oz, ox, z1], [x1, oz, x1 + B, z1]]) quad(...q);
    ctx.outer = ctx.mesh(p, ix, new Array(p.length).fill(1), null, ctx.material({ key: 'faouter', uniforms: uni(ctx), pars: PARS + SNOW, emissive: '{ diffuseColor.rgb = snowCol(vCave.xz, 0.0) * 0.03; roughnessFactor = 1.0; }' }), { receive: false, name: 'glacier' }); }
  // ---- the roof: stalactites, thick where the noise says so, never low over anyone's head
  { const small = [[]], big = [[], []], step = low ? 2.6 : 1.75;
    for (let z = floor.oz + 1; z < floor.oz + floor.h / 2 - 1; z += step) for (let x = floor.ox + 1; x < floor.ox + floor.w / 2 - 1; x += step) { const X = x + (r() - 0.5) * step, Z = z + (r() - 0.5) * step, d = rockAt(floor, X, Z), n = ctx.noise(X / 6, 3, Z / 6); if (d < 0.5 || n < -0.12 || r() < 0.25) continue; const y = ceilingAt(floor, X, Z), room = y - 3.1, B = room > 3 && r() < 0.34, h = B ? 4.4 : 1.9, sy = clamp(room / h, 0.3, 1.25) * (0.6 + r() * 0.45); (B ? big[r() < 0.5 ? 0 : 1] : small[0]).push({ x: X, z: Z, y: y + 0.45, rot: r() * TAU, s: 0.8 + r() * 0.5, sy }); }
    small.forEach((it, i) => sky.push(...I('stalactite', P.hanging(191 + i, 1.9, 5), m.roof, it, { cast: false }))); big.forEach((it, i) => sky.push(...I('stalactite_big', P.hanging(195 + i, 4.4, 7), m.roof, it, { cast: false }))); }

  // ---- light through the roof
  const spots = shafts(floor); ctx.spots.value.forEach((v, i) => { const s = spots[i]; if (s) v.set(s.x, s.z, AURORA.indexOf(s.color), 6.5 * s.s); else v.set(0, 0, 0, 0); });
  const ray = own(ctx, (() => { const g = new THREE.BufferGeometry(), p = [], uv = [], ix = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI, c = Math.cos(a), s = Math.sin(a), o = p.length / 3; for (const [x, y, U0, V0] of [[-1.5, 0, 0, 0], [1.5, 0, 1, 0], [-0.35, 1, 0, 1], [0.35, 1, 1, 1]]) { p.push(c * x, y, s * x); uv.push(U0, V0); } ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; })());
  const add = (vs, fs, un = {}) => ctx.keep(new THREE.ShaderMaterial({ uniforms: { uTimeC: ctx.U.uTimeC, uCut: ctx.U.uCut, uHero: ctx.U.uHero, ...un }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const N1 = 'float hs(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }';
  const rayMat = add('varying vec2 vU; varying vec3 vC; varying float vS; void main() { vU = uv; vC = instanceColor; vS = instanceMatrix[3].x; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    `uniform float uTimeC, uCut; varying vec2 vU; varying vec3 vC; varying float vS; ${N1} void main() { float s = smoothstep(0.0, 0.5, vU.x) * smoothstep(1.0, 0.5, vU.x), n = ns(vec2(vU.x * 7.0 + vS, uTimeC * 0.18)) * 0.7 + ns(vec2(vU.x * 19.0 - vS, uTimeC * 0.3)) * 0.3; gl_FragColor = vec4(vC * s * s * (0.35 + n) * smoothstep(0.0, 0.35, vU.y) * mix(1.0, smoothstep(0.75, 0.1, vU.y), uCut) * mix(0.17, 0.085, uCut), 1.0); }`);
  { const im = new THREE.InstancedMesh(ray, rayMat, spots.length), M = new THREE.Matrix4(); spots.forEach((s, i) => { const h = ceilingAt(floor, s.x, s.z) + 0.4; im.setMatrixAt(i, M.makeRotationY(i * 1.7).scale(new THREE.Vector3(s.s, h, s.s)).setPosition(s.x, 0, s.z)); im.setColorAt(i, C3.set(s.color)); }); im.renderOrder = 5; im.frustumCulled = false; im.name = 'aurora-shafts'; ctx.add(im); }
  // the lights over the lake: curtains of aurora under the dome
  const band = (R0, y, h, seed) => { const n = 60, p = [], uv = [], ix = []; for (let i = 0; i <= n; i++) { const t = i / n, a = seed + t * 4.4, R = R0 * (1 + 0.26 * Math.sin(a * 2.3 + seed) + 0.1 * Math.sin(a * 6 + seed * 2)); for (const k of [0, 1]) { p.push(boss.cx + Math.cos(a) * R, y + k * h + Math.sin(a * 3) * 0.6, boss.cz + Math.sin(a) * R); uv.push(t, k); } if (i) { const o = i * 2; ix.push(o - 2, o, o - 1, o - 1, o, o + 1); } } const g = own(ctx, new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
  const bandMat = add('varying vec2 vU; uniform float uTimeC; void main() { vU = uv; vec3 p = position; p.x += sin(uTimeC * 0.31 + uv.x * 17.0) * 0.5; p.z += cos(uTimeC * 0.27 + uv.x * 13.0) * 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    `uniform float uTimeC; varying vec2 vU; ${N1} void main() { float n = ns(vec2(vU.x * 46.0 + uTimeC * 0.25, 1.0)) * 0.6 + ns(vec2(vU.x * 130.0 - uTimeC * 0.5, 4.0)) * 0.4, k = ns(vec2(vU.x * 7.0 - uTimeC * 0.12, 9.0)); vec3 c = mix(vec3(0.05, 0.95, 0.55), vec3(0.4, 0.2, 1.0), smoothstep(0.1, 0.9, vU.y + k * 0.3 - 0.1)); gl_FragColor = vec4(c * pow(max(0.0, 1.0 - vU.y), 1.5) * smoothstep(0.0, 0.10, vU.y) * (0.25 + n) * smoothstep(0.2, 0.75, k) * smoothstep(0.0, 0.1, vU.x) * smoothstep(1.0, 0.9, vU.x) * 0.95, 1.0); }`);
  for (const [R, y, h, s] of [[boss.r * 0.42, 6.4, 4.6, 0.4], [boss.r * 0.58, 7, 4, 2.6], [boss.r * 0.3, 7.6, 3.6, 4.4]]) { const b = new THREE.Mesh(band(R, y, h, s), bandMat); b.renderOrder = 5; b.name = 'aurora'; ctx.add(b); ground.push(b); }

  // where the chasm runs up against the rock its side goes on down (the outline of the ground does not reach there)
  if (floor.pitKind) { const o = ctx.fill(k => Math.min(0.35 - floor.pit[k], floor.rock[k])), pos = [], idx = [], rows = low ? 5 : 8;
    for (const run of ctx.runs(o)) { const n = run.v.length; let last = -1; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n] * 2, x = o.pos[v], z = o.pos[v + 1]; if (rockAt(floor, x, z) > 0.12) { last = -1; continue; } const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6), base = pos.length / 3; for (let q = 0; q < rows; q++) { const y = q / (rows - 1), d = 0.12 - y * 0.9 - (q ? ctx.noise(x / 1.6, y * 5, z / 1.6) * 0.45 : 0); pos.push(x + gx * d, 0.25 - y * 15.4, z + gz * d); } if (last >= 0) for (let q = 0; q < rows - 1; q++) { const a = last + q, b = base + q; idx.push(a, b, a + 1, b, b + 1, a + 1); } last = base; } }
    if (idx.length) ctx.mesh(pos, idx, new Array(pos.length).fill(1), null, ctx.parts.pit.material, { name: 'chasm-rock' }); }
  // ---- mist in the chasm: two slow sheets of it
  if (floor.pitKind) for (const [y, a] of low ? [[-4.5, 0.5]] : [[-3.2, 0.32], [-6.8, 0.6]]) { const f = ctx.fill(k => Math.min(-floor.pit[k] + 0.9, floor.rock[k] + 0.7)), p = []; for (let i = 0; i < f.pos.length; i += 2) p.push(f.pos[i], y, f.pos[i + 1]); const col = new Array(p.length).fill(1); const b = ctx.mesh(p, f.tri, col, null, ctx.material({ key: 'fapitmist' + y, emissive: `{ vec2 q = vCave.xz * 0.22 + ${y.toFixed(1)}; float w = caveNoise(q + uTimeC * 0.05), n = caveNoise(q * 2.1 + w * 1.8 - vec2(uTimeC * 0.07, 0.0)); diffuseColor = vec4(0.05, 0.12, 0.18, smoothstep(0.35, 0.85, n) * ${a.toFixed(2)} * smoothstep(0.5, -0.6, caveField(vCave.xz).g)); roughnessFactor = 1.0; totalEmissiveRadiance = vec3(0.012, 0.065, 0.10); }` }, { transparent: true, depthWrite: false }), { receive: false, name: 'pitmist' }); b.renderOrder = 1; }
  // ---- cold air that lies on the ground, for the cameras that stand in it
  { const f = ctx.fill(k => Math.min(floor.rock[k] + 0.3, floor.pit[k] + 0.6), 1), p = []; for (let i = 0; i < f.pos.length; i += 2) p.push(f.pos[i], 0.3, f.pos[i + 1]); const b = ctx.mesh(p, f.tri, new Array(p.length).fill(1), null, ctx.material({ key: 'falow', emissive: '{ vec2 q = vCave.xz * 0.3; float w = caveNoise(q * 0.6 + uTimeC * 0.06), n = caveNoise(q * 1.4 + w * 2.0 + vec2(uTimeC * 0.09, 0.0)) * 0.65 + caveNoise(q * 4.0 - uTimeC * 0.05) * 0.35, far = distance(vCave.xz, cameraPosition.xz); diffuseColor = vec4(0.22, 0.36, 0.52, smoothstep(0.42, 0.9, n) * 0.42 * smoothstep(1.2, 5.0, far) * smoothstep(0.5, 1.4, distance(vCave.xz, uHero.xy))); roughnessFactor = 1.0; totalEmissiveRadiance = vec3(0.004, 0.015, 0.026); }' }, { transparent: true, depthWrite: false }), { receive: false, name: 'lowmist' }); b.renderOrder = 4; ground.push(b); }

  // ---- drips: a drop falls, a ring opens where it lands
  { const at = []; for (let t = 0; t < 900 && at.length < (low ? 24 : 60); t++) { const n = floor.rooms[Math.floor(r() * floor.rooms.length)], a = r() * TAU, d = Math.sqrt(r()) * n.r, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) > 0.7 && pitAt(floor, x, z) > 0.4) at.push([x, z, ceilingAt(floor, x, z) - 1, r() * 9]); }
    const quad = own(ctx, new THREE.PlaneGeometry(1, 1)), ph = own(ctx, new THREE.InstancedBufferGeometry()); ph.index = quad.index; ph.setAttribute('position', quad.attributes.position); ph.setAttribute('uv', quad.attributes.uv); ph.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 4)); ph.instanceCount = at.length;
    const T = 'float t = fract(uTimeC * 0.22 + aD.w);', drop = add(`attribute vec4 aD; uniform float uTimeC; varying vec2 vU; varying float vA; void main() { ${T} float f = clamp(t / 0.16, 0.0, 1.0); vU = uv; vA = step(t, 0.16); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); gl_Position = projectionMatrix * viewMatrix * vec4(vec3(aD.x, aD.z * (1.0 - f * f), aD.y) + r * position.x * 0.03 + vec3(0.0, position.y * 0.34 * (0.3 + f), 0.0), 1.0); }`, 'varying vec2 vU; varying float vA; void main() { gl_FragColor = vec4(vec3(0.35, 0.7, 0.85) * vA * (1.0 - abs(vU.x * 2.0 - 1.0)) * smoothstep(1.0, 0.0, vU.y), 1.0); }');
    const ring = add(`attribute vec4 aD; uniform float uTimeC; varying vec2 vU; varying float vA; void main() { ${T} vU = uv; vA = clamp((t - 0.16) / 0.2, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(aD.x + position.x * 1.1, 0.03, aD.y + position.y * 1.1, 1.0); }`, 'varying vec2 vU; varying float vA; void main() { float d = length(vU - 0.5) * 2.0, w = 1.0 - smoothstep(0.0, 0.09, abs(d - vA * 0.9)); gl_FragColor = vec4(vec3(0.25, 0.6, 0.72) * w * (1.0 - vA) * step(0.001, vA) * 0.7, 1.0); }');
    for (const mt of [drop, ring]) { const o = new THREE.Mesh(ph, mt); o.frustumCulled = false; o.renderOrder = 4; o.name = 'drips'; ctx.add(o); } }

  const small = ctx.made.filter(o => o.boundingSphere);
  // ---- what the clear bridge remembers of your feet: [x, z, how much is left, how far it has spread]
  const trail = ctx.trail?.value; let lx = 1e9, lz = 1e9, head = 1;
  return {
    update(dt, { hero, above }) {
      if (hero) for (const o of small) o.visible = Math.hypot(o.boundingSphere.center.x - hero.x, o.boundingSphere.center.z - hero.z) - o.boundingSphere.radius < (above ? 26 : /fringe|lip|rubble|boxes|drift|stalactite$/.test(o.name) ? 28 : 44);      // the haze has the rest
      for (const o of ground) o.visible = !above; ctx.parts.cap.visible = ctx.outer.visible = above || ctx.U.uCut.value > 0.02; if (above) for (const o of sky) o.visible = false;
      if (!trail || !hero) return; const h = trail[0]; h.set(hero.x, hero.z, 1, 1 + 0.06 * Math.sin(ctx.U.uTimeC.value * 2));
      for (let i = 1; i < TRAIL; i++) { const s = trail[i]; if (s.z > 0) { s.z = Math.max(0, s.z - dt * 0.34); s.w = Math.min(1.15, s.w + dt * 0.7); } }
      if (Math.hypot(hero.x - lx, hero.z - lz) > 0.75) { trail[head].set(hero.x, hero.z, 0.95, 0.7); head = head % (TRAIL - 1) + 1; lx = hero.x; lz = hero.z; }
    },
  };
}

// curtains and buttresses: folds that run up and down, a waist, a lip that hangs over
const fold = (x, z) => Math.sin(x * 2.1 + Math.sin(z * 0.9) * 1.7) * 0.5 + Math.sin(z * 2.4 + Math.sin(x * 1.1) * 1.4) * 0.5, slow = (x, z) => Math.sin(x * 0.63 + 1.3) * Math.sin(z * 0.71 + 0.4);
const profile = (x, y, z) => { const k = Math.sin(Math.min(1, y * 1.08 + 0.05) * Math.PI); return -0.05 - k * (0.42 + 0.3 * slow(x, z)) + fold(x + y * 0.5, z) * (0.06 + 0.2 * k) + (y > 0.85 ? 0.14 : 0) + (y < 0.08 ? 0.05 : 0); };
const spotU = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) };
export default {
  look: {
    theme: { hemi: ['#6f98dc', '#1c3d6e', 0.55], key: ['#9cc4ff', 0.55], sunEl: 60, exposure: 1.0, sat: 1.1, contrast: 1.06, vignette: 0.34, bloom: 0.62, bg: '#03070f', fog: '#06152a', fogTop: 0.6, fogNear: 9, fogFar: 58 },
    hero: ['#ffe2bd', 4.2],
    light: { power: 1.9, reach: 11.5, ambient: '#0a1a34', real: 15, realReach: 12 },
  },
  surfaces: {
    floor: { surface: 'snow', color: '#ffffff', material: ctx => { ctx.spots = spotU; const put = ctx.instances; ctx.made = []; Object.defineProperty(ctx, 'instances', { configurable: true, get: () => put, set: f => Object.defineProperty(ctx, 'instances', { value: (...a) => { const o = f(...a); ctx.made.push(...o); return o; } }) }); return ctx.material({ surface: 'srfw_snow', key: 'fafloor', uniforms: uni(ctx), pars: PARS + SNOW, fragment: 'vec3 cf = caveField(vCave.xz); diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.1, 1.5, cf.r)) * mix(0.6, 1.0, smoothstep(0.0, 0.7, cf.g));', emissive: FLOOR }); } },
    wall: { color: '#ffffff', profile, material: ctx => ctx.material({ cut: true, key: 'fawall', uniforms: uni(ctx), pars: PARS + SNOW + 'varying vec2 vIceUv;', vertex: 'vIceUv = uv;', emissive: WALL }, { side: THREE.DoubleSide }) },
    cap: { color: '#ffffff', dark: '#ffffff', rough: 1.5, material: ctx => ctx.material({ cut: true, key: 'facap', uniforms: uni(ctx), pars: PARS + SNOW, vertex: CAPV, emissive: CAP }) },
    ceiling: { color: '#ffffff', material: ctx => ctx.material({ key: 'faceil', uniforms: { ...uni(ctx), uSpot: spotU }, pars: PARS + SNOW + 'uniform vec4 uSpot[16];', emissive: CEIL }) },
    pit: { depth: 15, top: '#ffffff', deep: '#ffffff', material: ctx => ctx.material({ key: 'fapit', uniforms: uni(ctx), pars: PARS + SNOW, emissive: PIT }, { side: THREE.DoubleSide }), fluid: ctx => ctx.material({ key: 'fadeep', uniforms: uni(ctx), pars: PARS, emissive: DEEP }, { vertexColors: false }) },
  },
  models, bridge, build,
  extraLights: (floor, r) => {
    const out = shafts(floor).map(s => ({ x: s.x, z: s.z, y: 5, color: s.color, power: s.room.type === 'boss' ? 1.15 : 0.95, reach: s.room.type === 'boss' ? 12 : 9, steady: true, seed: s.x }));
    out.push(...glows(floor, r));
    const front = (p, d, y, color, power, reach, steady) => out.push({ x: p.x + Math.sin(p.rot) * d, z: p.z + Math.cos(p.rot) * d, y, nx: 0, nz: 0, color, power, reach, steady, seed: p.v });
    for (const p of floor.props) { if (p.name === 'cabinet') front(p, 0.9, 1.4, '#4d7f9c', 0.7, 6); if (p.name === 'throne') front(p, 1.6, 2.6, '#8fe4ff', 1.15, 12, true); if (p.name === 'coldstore') front(p, 0.7, 2.6, '#ffb060', 1.5, 9); if (p.name === 'monolith') front(p, 1.4, 1.6, '#38d6e8', 1.2, 8, true); if (p.name === 'snowman') front(p, 1, 2, '#ffb868', 0.6, 7, true); if (p.name === 'falls') front(p, 1.2, 0.5, '#3cc8f0', 1.4, 10, true); }
    for (const b of floor.bridges) if (b.kind === 'solid') for (const q of [b.a, b.b]) out.push({ x: q[0], z: q[1], y: 1, color: '#ff9c48', power: 0.65, reach: 6, steady: true, seed: q[0] });
    return out;
  },
};
