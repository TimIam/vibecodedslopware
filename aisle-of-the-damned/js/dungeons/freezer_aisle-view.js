// The Freezer Aisle: a glacier has swallowed a supermarket's frozen section (docs/DUNGEONS-2.md, "A dungeon's look").
// The idea everywhere: ice is looked INTO, not at. Its colour comes from inside (fractures, clouds and things frozen at real
// depth, moving against each other as you pass), snow is white and takes the colour of the light, black lake ice is a
// mirror, and small warm lamps are the only fire in it: islands of amber, turquoise where the ice is thin, navy between.
// freezer_aisle-ice.js has the textures and GLSL, freezer_aisle-props.js the shapes, freezer_aisle-held.js who is in the ice.
import * as THREE from 'three';
import { iceTextures, ICE_GLSL, LOW_GLSL, TOP_GLSL, SIGNS } from './freezer_aisle-ice.js';
import * as P from './freezer_aisle-props.js';
import { gradient, ceilingAt, rockAt, pitAt, sample } from '../cave.js';
import { caveU } from '../cave-light.js';
import { rng } from '../rng.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const AURORA = ['#2fe0a4', '#2fb8f0', '#7a5cff'];
// Where light sifts down through a crack in the roof: one or two a room. The same list feeds the lamps, the shafts and the roof.
const spotsOf = new WeakMap();
function shafts(floor) {      // (never in front of a set piece: it would be seen through a curtain)
  if (spotsOf.has(floor)) return spotsOf.get(floor); const r = rng((floor.seed * 37 + 11) | 0), out = [];
  for (const n of floor.rooms) {
    const k = n.type === 'boss' ? 5 : n.type === 'gulf' ? 2 : n.type === 'lair' ? 2 : 1, a0 = r() * TAU;
    for (let i = 0; i < k; i++) { const a = a0 + i / k * TAU, d = n.r * (n.type === 'boss' ? 0.5 : n.type === 'gulf' ? 0.3 : 0.42), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) < 1.6 || floor.props.some(p => (p.name === 'throne' && Math.hypot(p.x - x, p.z - z) < 7) || (p.name === 'monolith' && Math.hypot(p.x - x, p.z - z) < 5))) continue; out.push({ x, z, color: AURORA[n.type === 'boss' ? i % 3 : (n.i + i) % 2], room: n, s: 0.8 + r() * 0.5 }); }
  }
  spotsOf.set(floor, out); return out;
}
// Here and there the ice of a wall is thin, and what is behind it comes through: small, far apart, turquoise
function glows(floor, r) {
  const out = []; for (let t = 0; t < 5000 && out.length < 34; t++) { const k = Math.floor(r() * floor.w * floor.h), v = floor.rock[k]; if (v < 0.3 || v > 0.9) continue; const x = floor.ox + (k % floor.w) * 0.5, z = floor.oz + Math.floor(k / floor.w) * 0.5; if (floor.lights.some(l => Math.hypot(l.x - x, l.z - z) < 7) || out.some(l => Math.hypot(l.x - x, l.z - z) < 12)) continue; const [nx, nz] = gradient(floor, floor.rock, x, z); out.push({ x, z, y: 1.6, nx: nx * 0.2, nz: nz * 0.2, color: r() < 0.8 ? '#1fb4d2' : '#3a78ff', power: 1.5, reach: 6, steady: true, real: false, seed: r() * 9 }); }
  return out;
}

const PARS = ICE_GLSL, U = ctx => (ctx.iceU ||= iceTextures(ctx)), uni = ctx => { const { signs, ...u } = U(ctx); return u; };
const WN = 'inverseTransformDirection(normal, viewMatrix)', VN = v => `normal = normalize((viewMatrix * vec4(${v}, 0.0)).xyz);`;
// how near a crack in the roof is, and the moving light that comes through it onto the ground
const GAP = /* glsl */`uniform vec4 uSpot[16]; vec3 iceSift(vec2 p) { float k = smoothstep(uBoss.z * 1.05, uBoss.z * 0.6, distance(p, uBoss.xy)); for (int i = 0; i < 16; i++) { vec4 s = uSpot[i]; if (s.w > 0.0) k = max(k, 1.0 - smoothstep(0.15, 0.95, distance(p, s.xy) / s.w)); } return k > 0.01 ? iceAurora(p * 1.35) * k : vec3(0.0); }\n`;

// ------------------------------------------------------------------ the ground: snow, and ice you can fall over on
const FLOOR = /* glsl */`{
  vec2 p = vCave.xz; vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, vec3(0.0, 1.0, 0.0)), cab = iceCab(vCave), sift = iceSift(p); float lum = iceLum(L);
  float ragged = (texture2D(uIce, p / 5.0).g - 0.5) * 1.1 + (caveNoise(p * 3.1) - 0.5) * 0.22, edge = cf.b + ragged, ice = smoothstep(-0.03, 0.10, edge);
  vec3 tile = diffuseColor.rgb / max(vColor.rgb, vec3(0.02)) / (mix(0.42, 1.0, smoothstep(-0.1, 1.5, cf.r)) * mix(0.6, 1.0, smoothstep(0.0, 0.7, cf.g)));
  float rw = dot(p, vec2(11.5, 7.2)) + caveNoise(p * 1.1) * 9.0 + caveNoise(p * 0.3) * 14.0, rm = smoothstep(0.52, 0.8, caveNoise(p * 0.42 + 5.0)), rip = pow(max(0.0, 0.5 + 0.5 * sin(rw)), 3.0) * rm, wa = dot(p, vec2(1.7, 1.05)) + caveNoise(p * 0.45) * 7.0, wind = sin(wa), shore = smoothstep(1.3, 0.0, -edge) * (1.0 - ice);
  float tread = smoothstep(0.50, 0.72, texture2D(uIce, p / 3.7 + 0.2).g) - 0.35 * smoothstep(0.45, 0.25, texture2D(uIce, p / 6.1).g);
  vec3 snow = snowCol(p, tread * 0.16 + rip * 0.06 + wind * 0.05 + shore * 0.22 - 0.12 + 0.35 * smoothstep(1.6, 0.2, cf.r)) * mix(vec3(1.0), tile, 0.85) * mix(0.55, 1.0, smoothstep(0.0, 0.5, cf.g));
  vec3 col = snow, lit = vec3(iceSpark(vCave, e) * (0.05 + lum) * 1.5) * vec3(0.8, 0.95, 1.0) + snow * (cab + sift * 0.55); float ro = 0.92; vec3 nn = wn; nn.xz += vec2(0.06, 0.04) * cos(rw) * rm + vec2(0.09, 0.055) * cos(wa);
  if (ice > 0.001) {
    vec2 sh = -e.xz / sqrt(max(1.77 - dot(e.xz, e.xz), 0.25));                       // where the eye goes once it is under the surface
    float depth = texture2D(uIce, (p + sh * 0.9) / 13.0).g; vec3 body = mix(vec3(0.0010, 0.0060, 0.018), vec3(0.004, 0.052, 0.105), smoothstep(0.38, 0.75, depth)) * (0.6 + lum * 0.5);
    vec2 c0 = floor((p + sh * 1.1) / 7.0), q = fract((p + sh * 1.1) / 7.0) - 0.5; float h = caveHash(c0 + 3.7), an = h * 40.0; q = mat2(cos(an), -sin(an), sin(an), cos(an)) * q * 1.9;
    if (h > 0.42) { vec3 s = iceHeld(q, floor(fract(h * 17.0) * 7.99)); body += vec3(0.0, 0.035, 0.05) * max(0.0, s.y - s.x); body *= 1.0 - 0.85 * s.x * (1.0 - s.z); body = mix(body, vec3(0.05, 0.022, 0.008) * (0.4 + lum), s.z * 0.7); }
    float near = smoothstep(3.0, 0.2, distance(p, uHero.xy)), c1 = texture2D(uIce, p / 8.6).a, c2 = texture2D(uIce, (p + sh * 0.14) / 8.6).a, c3 = texture2D(uIce, (p + sh * 0.34) / 8.6).a, big = texture2D(uIce, (p + sh * 0.55) / 19.0 + 0.31).r, bub = texture2D(uIce, (p + sh * 0.3) / 3.1).b;
    body += vec3(0.24, 0.58, 0.68) * (c1 * 0.75 + c2 * 0.14 + c3 * 0.05 + big * 0.18) * (0.014 + lum * 0.50 + near * 0.26) + vec3(0.02, 0.22, 0.28) * (c2 + c3) * 0.05 + vec3(0.16, 0.34, 0.42) * bub * (0.01 + lum * 0.14);
    // the mirror: walk from here along the reflection until it meets the rock, and ask what light falls there
    vec3 rn = normalize(vec3((texture2D(uIce, p / 4.3).g - 0.5) * 0.03, 1.0, (texture2D(uIce, p / 4.3 + 0.5).g - 0.5) * 0.03)), R = reflect(-e, rn); float rl = max(0.02, length(R.xz)); vec2 rd = R.xz / rl; float t = 0.15, rise = R.y / rl, hit = 0.0;
    for (int i = 0; i < 9; i++) { float d = caveField(p + rd * t).r; if (d < 0.12) { hit = 1.0; break; } t += clamp(d * 0.95, 0.15, 6.0); if (t * rise > 6.0) break; }
    float ry = t * rise; vec2 rp = p + rd * t; vec3 mir = iceSky(vCave, R) * (isOrthographic ? 1.9 : 1.15);
    if (hit > 0.5) { vec3 wl = caveLight(vec3(rp.x, min(ry, 4.2), rp.y), vec3(-rd.x, 0.0, -rd.y)); float st = mix(0.5, texture2D(uIce, vec2(dot(rp, vec2(-rd.y, rd.x)), ry) / 9.0).g, smoothstep(12.0, 2.0, t)); mir = mix(mix(vec3(0.002, 0.012, 0.028), vec3(0.008, 0.07, 0.12), st) + wl * vec3(0.36, 0.50, 0.50) * (0.3 + st), mir, smoothstep(3.6, 5.4, ry)); }
    float hs = dot(uHero.xy - p, rd), hd = distance(p + rd * hs, uHero.xy), hy = hs * rise; mir = mix(mir, vec3(0.05, 0.035, 0.035) + L * 0.10, step(0.0, hs) * smoothstep(0.36, 0.2, hd + smoothstep(1.2, 1.8, hy) * 0.16) * smoothstep(1.9, 1.7, hy) * 0.85);
    float F = (isOrthographic ? 0.40 : 0.24) + 0.76 * pow(1.0 - clamp(e.y, 0.0, 1.0), 3.0), rim = smoothstep(0.42, 0.04, edge) * (0.35 + 0.65 * smoothstep(0.35, 0.65, caveNoise(p * 6.0 + ragged * 4.0)));
    vec3 is = body * (1.0 - F) + mir * F * 1.5 + cab * 0.05;
    lit = mix(lit, is * (1.0 - rim * 0.8), ice); col = mix(col, mix(vec3(0.004, 0.010, 0.018), snow, rim), ice); ro = mix(ro, mix(0.09, 0.6, rim), ice); nn = mix(nn, rn, ice * (1.0 - rim * 0.5));
  }
  diffuseColor.rgb = col; roughnessFactor = ro; metalnessFactor = 0.0; ${VN('normalize(nn)')} totalEmissiveRadiance += lit; }`;

// ------------------------------------------------------------------ the walls, and the brows of ice between them and the roof
// Melt dishes with bright ridges on the face, then a fracture or two and somebody's dark shape behind it, then the deep.
const WALL = roof => /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}; vec2 N2 = normalize(vCaveN + vec2(1e-5)), T2 = vec2(N2.y, -N2.x); vec3 T = vec3(T2.x, 0.0, T2.y), Up = cross(wn, T); Up *= Up.y < 0.0 ? -1.0 : 1.0;
  vec2 uv = vec2(vIceUv.x, ${roof ? 'vIceUv.y' : 'mix(vIceUv.y, vCave.y, uCut)'}); vec4 s1 = texture2D(uDish, uv / vec2(6.6, 13.0) + vec2(caveNoise(uv * 0.35), caveNoise(uv * 0.3 + 7.0)) * 0.16), s2 = texture2D(uDish, uv / vec2(3.1, 4.6) + 0.37 + caveNoise(uv * 0.8) * 0.07); float worn = smoothstep(0.25, 0.7, caveNoise(uv * vec2(0.19, 0.27) + 4.0));
  vec2 tl = (s1.rg * 2.0 - 1.0) * vec2(0.62, 0.34) * (0.3 + 0.7 * worn) + (s2.rg * 2.0 - 1.0) * vec2(0.20, 0.12); wn = normalize(wn + T * tl.x + Up * tl.y);
  vec3 L = caveLight(vCave, wn), La = caveLight(vCave, vec3(N2.x, 0.2, N2.y)); float lum = iceLum(La), ne = max(dot(wn, e), 0.0), ridge = s1.b * worn * 0.55;
  vec2 sh = -vec2(dot(e, T), dot(e, Up)) / max(0.42, dot(e, normalize(cross(T, Up) * sign(dot(cross(T, Up), wn))))) * 0.62;       // how far things slide for each metre they are deep
  vec3 b = texture2D(uIce, (uv + sh * 0.45) / 13.0 + 0.4).rgb, c = texture2D(uIce, (uv + sh * 1.9) / vec2(17.0, 14.0) + 0.13).rgb; float cloud = b.g * 0.5 + c.g * 0.5, top = smoothstep(0.8, 4.6, vCave.y), thin = smoothstep(0.46, 0.74, cloud);
  vec3 ice = mix(ICE_DEEP, ICE_BLUE, smoothstep(0.36, 0.72, cloud)) * (0.75 + 0.95 * top) + ICE_TURQ * (lum * (0.14 + 1.15 * thin) + 0.07 * smoothstep(0.60, 0.80, cloud + (c.g - b.g) * 0.4)) + La * vec3(0.075, 0.105, 0.085) * (0.25 + 0.9 * thin);
  ${roof ? '' : /* glsl */`// held for later: something dark, a metre in, every so often along the wall
  float gx = (uv.x + sh.x * 0.95) / 6.4, id = floor(gx), h = caveHash(vec2(id, 11.3)); vec2 q = vec2((fract(gx) - 0.5) * 6.4 / 2.75 + (fract(h * 7.3) - 0.5) * 0.7, 0.5 - (uv.y + sh.y * 0.95 - 0.15) / 2.75);
  if (h > 0.52) { if (fract(h * 13.0) > 0.5) q.x = -q.x; vec3 s = iceHeld(q, mod(id * 3.0 + floor(fract(h * 5.0) * 2.99), 8.0)); ice += (ICE_BLUE * 0.5 + ICE_TURQ * (0.03 + lum * 0.55)) * max(0.0, s.y - s.x) * 1.5; ice *= 1.0 - 0.35 * s.y; ice = mix(ice, vec3(0.13, 0.05, 0.012) * (0.08 + lum * 0.9), s.z * 0.75); ice *= 1.0 - 0.9 * s.x * (1.0 - s.z); }`}
  ice += vec3(0.24, 0.62, 0.74) * (b.r * 0.55 + c.r * 0.25) * (0.012 + lum * 0.62) + vec3(0.22, 0.5, 0.6) * b.b * (0.006 + lum * 0.22);
  ice += (ICE_BLUE * 0.5 + ICE_TURQ * lum * 0.7 + La * 0.05) * ridge * ridge * (0.6 + 0.6 * top);      // a ridge is thin: light gets out there
  ice += pow(max(0.0, 1.0 - ne), 3.0) * (vec3(0.006, 0.035, 0.065) + iceSky(vCave, reflect(-e, wn)) * 0.7 + L * vec3(0.20, 0.30, 0.32)) + iceCab(vCave) * (0.05 + 0.10 * thin);
  // snow lies on the ledges and creeps up from the floor; rime where the lamps breathe
  float n = caveNoise(vec2(uv.x * 1.3, uv.y * 3.0)), sn = ${roof ? '0.0' : 'clamp(smoothstep(0.42, 0.8, wn.y + n * 0.4) + smoothstep(0.7, 0.1, vCave.y - n * 0.75) + uCut * smoothstep(0.86, 1.0, vIceUv.y / 4.2 + n * 0.12), 0.0, 1.0)'}, rime = smoothstep(0.5, 0.8, caveNoise(uv * vec2(0.7, 0.4) + 9.0) * 0.65 + b.g * 0.35) * 0.5;
  diffuseColor.rgb = mix(mix(vec3(0.015, 0.035, 0.05), vec3(0.13, 0.20, 0.25), rime), snowCol(vec2(uv.x, uv.y * 1.6), 0.12), sn); roughnessFactor = mix(mix(0.24, 0.7, rime), 0.93, sn); metalnessFactor = 0.0;
  totalEmissiveRadiance += ice * (1.0 - sn) * (1.0 - rime * 0.55); ${VN('wn')} }`;
// The glacier's back, seen from above: wind-cut snow, crevasses with light down in them, and panes of clear ice with the rest of the shop below
const CAP = /* glsl */`{
  vec2 p = vCave.xz; float r = -caveField(p).r, deepIn = smoothstep(0.4, 2.6, r), hq = iceSwell(p, r); vec3 e = iceEye(vCave), wn = normalize(mix(${WN}, vec3((hq - iceSwell(p + vec2(0.3, 0.0), r)) * 3.0, 1.0, (hq - iceSwell(p + vec2(0.0, 0.3), r)) * 3.0), max(deepIn, 0.6))); float lum = iceLum(caveLight(vCave, vec3(0.0, 1.0, 0.0))), fade = mix(0.30, 1.0, smoothstep(6.5, 0.8, r)); vec2 sh = -e.xz / max(0.4, e.y);
  float wa = dot(p, vec2(0.62, 0.95)) * 1.25 + caveNoise(p * 0.33) * 5.0, saw = fract(wa), rid = smoothstep(0.0, 0.75, saw) * smoothstep(1.0, 0.86, saw) * smoothstep(0.3, 0.7, caveNoise(p * 0.24 + 3.0)); wn.xz += vec2(0.35, 0.54) * (saw < 0.86 ? 0.10 : -0.32) * smoothstep(0.3, 0.7, caveNoise(p * 0.24 + 3.0));
  vec3 snow = snowCol(p, rid * 0.2 - 0.26) * mix(0.35, 1.0, fade), glow = vec3(0.0); float bare = 0.0;
  // clear panes
  float pane = smoothstep(0.60, 0.68, caveNoise(p * 0.19 + 20.0) + (caveNoise(p * 1.3) - 0.5) * 0.12) * smoothstep(0.8, 1.5, r);
  if (pane > 0.0) { vec2 u = p + sh * 0.7; float cl = texture2D(uIce, u / 11.0).g; vec3 b = mix(vec3(0.001, 0.010, 0.026), vec3(0.004, 0.075, 0.125), smoothstep(0.35, 0.7, cl)); vec2 c0 = floor(u / 4.6), q = fract(u / 4.6) - 0.5; float h = caveHash(c0 + 1.7), an = h * 40.0;
    vec2 o = q - vec2(fract(h * 17.0), fract(h * 41.0)) * 0.5 + 0.25; b += (h > 0.6 ? vec3(1.0, 0.42, 0.09) : vec3(0.02, 0.55, 0.62)) * exp(-dot(o, o) * 26.0) * step(0.3, h) * (0.42 + 0.05 * sin(uTimeC * 1.3 + h * 30.0)); vec3 s = iceHeld(mat2(cos(an), -sin(an), sin(an), cos(an)) * q * 1.75, floor(fract(h * 13.0) * 7.99)); b *= 1.0 - 0.88 * s.x;
    b += vec3(0.10, 0.34, 0.42) * (pow(texture2D(uIce, p / 13.0).r, 2.0) * 0.4 + texture2D(uIce, (p + sh * 0.2) / 13.0).r * 0.1); glow = mix(glow, b * mix(0.45, 1.0, fade), pane); bare = pane; }
  // crevasses: wide in the middle, closing at both ends, lit from far down
  vec2 cq = p + (vec2(caveNoise(p * 0.21), caveNoise(p * 0.21 + 31.0)) - 0.5) * 5.0; float ca = dot(cq, vec2(0.86, -0.51)), cv = abs(fract(ca / 9.5) - 0.5) * 9.5, wd = 0.95 * smoothstep(0.42, 0.85, caveNoise(vec2(dot(p, vec2(0.51, 0.86)) * 0.16, floor(ca / 9.5 + 0.5) * 7.1))) * smoothstep(0.9, 1.8, r) + (caveNoise(p * 2.3) - 0.5) * 0.10, crev = smoothstep(0.0, 0.10, wd - cv) * step(0.12, wd);
  if (crev > 0.0) { float tt = clamp(0.5 - 0.5 * (fract(ca / 9.5) - 0.5) * 9.5 / wd * sign(dot(e.xz, vec2(0.86, -0.51))), 0.0, 1.0), al = dot(p, vec2(0.51, 0.86)), str = caveNoise(vec2(al * 2.2, tt * 3.0)) * 0.6 + caveNoise(vec2(al * 6.0, tt * 9.0)) * 0.4;      // one sees the far side of it, bright at its brink, going down into the dark
    vec3 k = mix(vec3(0.0006, 0.006, 0.018), vec3(0.010, 0.17, 0.225), pow(tt, 1.7) * (0.45 + 0.9 * str)) * mix(0.45, 1.1, fade); glow = mix(glow, k, crev); bare = max(bare, crev); }
  float lipc = smoothstep(0.55, 0.0, abs(cv - wd - 0.12)) * step(0.12, wd) * (1.0 - crev), lip = smoothstep(0.75, 0.05, r + (caveNoise(p * 2.2) - 0.5) * 0.5);
  diffuseColor.rgb = mix(snow * (1.0 + lipc * 0.5), vec3(0.008, 0.02, 0.03), bare); roughnessFactor = mix(0.95, 0.2, bare); metalnessFactor = 0.0; if (bare > 0.5) wn = normalize(vec3(wn.x * 0.2, 1.0, wn.z * 0.2));
  totalEmissiveRadiance += glow + snow * vec3(0.018, 0.045, 0.085) + vec3(0.02, 0.22, 0.30) * lip * (0.05 + lum * 0.9) + iceSpark(vCave, e) * fade * 0.12; ${VN('normalize(wn)')} }`;
const CAPV = /* glsl */`{ vec2 q = position.xz; float d = max(0.0, -caveField(q).r); vec2 g = iceUp(q); float c = caveCut(g, q + g * d); transformed.y = mix(transformed.y * mix(1.0, c / max(0.02, caveCut(aN, q)), smoothstep(0.1, 1.0, d)), iceSwell(q, d), smoothstep(0.4, mix(2.2, 4.2, c), d)); }`;
const CEIL = /* glsl */`{
  vec2 p = vCave.xz; vec3 e = iceEye(vCave), wn = ${WN}; vec4 s1 = texture2D(uDish, p / 12.0 + vec2(caveNoise(p * 0.3), caveNoise(p * 0.3 + 9.0)) * 0.2); vec2 tl = s1.rg * 2.0 - 1.0; wn = normalize(wn + vec3(tl.x, 0.0, tl.y) * 0.5);
  vec2 sh = -e.xz / max(0.35, abs(e.y)) * 0.6; vec3 a = texture2D(uIce, (p + sh * 0.2) / 11.0).rgb, b = texture2D(uIce, (p + sh * 1.4) / 15.0 + 0.2).rgb; vec3 L = caveLight(vec3(p.x, 1.0, p.y), vec3(0.0, 1.0, 0.0)) * 0.5; float lum = iceLum(L);
  vec3 ice = mix(ICE_DEEP, ICE_BLUE * 0.8, smoothstep(0.35, 0.78, b.g)) + ICE_TURQ * smoothstep(0.45, 0.8, b.g) * lum * 0.8 + L * vec3(0.04, 0.06, 0.055) + (ICE_BLUE * 0.3 + ICE_TURQ * lum * 0.25) * s1.b * s1.b * 0.5; vec3 sky = vec3(0.0);
  for (int i = 0; i < 16; i++) { vec4 s = uSpot[i]; if (s.w <= 0.0) continue; vec2 o = p - s.xy; float d = length(o) / s.w; if (d > 1.0) continue; float k = pow(1.0 - d, 2.0), wv = 0.75 + 0.25 * sin(uTimeC * 0.7 + s.z * 20.0), ang = s.x; vec2 u = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * o; float fis = abs(u.x + (caveNoise(vec2(u.y * 0.7, s.x)) - 0.5) * 2.6 + (caveNoise(vec2(u.y * 2.6, s.y)) - 0.5) * 0.5), wd = 0.34 * smoothstep(3.6, 0.0, abs(u.y));
    vec3 c = s.z < 0.5 ? vec3(0.05, 0.95, 0.55) : s.z < 1.5 ? vec3(0.06, 0.62, 1.0) : vec3(0.36, 0.20, 1.0); sky += c * wv * (k * 0.16 + 2.6 * smoothstep(wd, wd * 0.3, fis) * step(0.02, wd) + 0.5 * exp(-fis * 2.2) * smoothstep(4.4, 0.0, abs(u.y)) + a.r * k * 0.9); }
  ice += sky / (1.0 + max(sky.r, max(sky.g, sky.b)) * 0.6);      // several cracks may overlap: the sum rolls off, it never burns out
  diffuseColor.rgb = vec3(0.012, 0.035, 0.05); roughnessFactor = 0.45; metalnessFactor = 0.0; totalEmissiveRadiance += ice; ${VN('wn')} }`;
const PIT = /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}; float y = -vCave.y, al = dot(vCave.xz, vec2(wn.z, -wn.x) / max(0.2, length(wn.xz))); vec3 q = vCave; vec4 s1 = texture2D(uDish, vec2(al, q.y * 0.8) / 9.0); vec2 tl = (s1.rg * 2.0 - 1.0) * 0.8; wn = normalize(wn + vec3(wn.z * tl.x, tl.y, -wn.x * tl.x));
  vec3 L = caveLight(vec3(q.x, 0.5, q.z), wn) * exp(-y * 0.38); vec3 c = iceBody(vCave, wn, e, L, 0.7 * exp(-y * 0.45));
  float band = smoothstep(0.5, 0.8, caveNoise(vec2(y * 1.9 + caveNoise(q.xz * 0.5) * 1.2, 3.0))); c += vec3(0.003, 0.035, 0.055) * band * exp(-y * 0.2) + vec3(0.02, 0.28, 0.34) * exp(-y * 1.2) * 0.4 + ICE_BLUE * s1.b * s1.b * exp(-y * 0.25) * 0.5;      // years of snow, pressed into bands
  c = mix(c, vec3(0.006, 0.044, 0.092), smoothstep(3.0, 13.0, y)); float sn = smoothstep(0.45, 0.1, y + (caveNoise(q.xz * 2.0) - 0.5) * 0.4);
  diffuseColor.rgb = mix(vec3(0.015, 0.035, 0.05), snowCol(q.xz, 0.0), sn) * exp(-y * 0.3); roughnessFactor = mix(0.28, 0.9, sn); metalnessFactor = 0.0; totalEmissiveRadiance += c * (1.0 - sn); ${VN('wn')} }`;
// far down: mist that turns, and lights nobody has ever been able to explain
const DEEP = /* glsl */`{
  vec3 e = iceEye(vCave); vec2 p = vCave.xz - e.xz / max(0.3, e.y) * 5.0; float w = caveNoise(p * 0.16 + uTimeC * 0.05), m = caveNoise(p * 0.34 + w * 2.0 - uTimeC * 0.04) * 0.6 + caveNoise(p * 0.9 + w * 3.0) * 0.4; vec3 c = mix(vec3(0.0012, 0.008, 0.024), vec3(0.010, 0.10, 0.165), smoothstep(0.25, 0.85, m));
  for (int k = 0; k < 2; k++) { vec2 g = p / (3.1 + float(k) * 2.3) + float(k) * 7.7, i = floor(g); float h = caveHash(i); if (h < 0.45) continue; vec2 o = vec2(fract(h * 17.0), fract(h * 41.0)) * 0.6 + 0.2; float d = length(fract(g) - o) * (3.1 + float(k) * 2.3), tw = 0.7 + 0.3 * sin(uTimeC * (0.6 + h) + h * 30.0); c += (h > 0.8 ? vec3(1.0, 0.45, 0.12) : vec3(0.08, 0.75, 0.85)) * tw * (exp(-d * d * 22.0) * 1.2 + exp(-d * 2.4) * 0.16); }
  diffuseColor.rgb = vec3(0.0); roughnessFactor = 1.0; totalEmissiveRadiance = c; }`;

// ------------------------------------------------------------------ materials for the things that stand about
const LOWV = 'transformed.y *= iceLow(instanceMatrix[3].xz);';
const DITHER = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
const NEAR = /* glsl */`if (!isOrthographic) {      // whatever comes between the eye and the hero thins out
  vec2 ab = uHero.xy - cameraPosition.xz, ap = vCave.xz - cameraPosition.xz; float l2 = max(dot(ab, ab), 0.01), tt = clamp(dot(ap, ab) / l2, 0.0, 0.86), away = min(length(ap - ab * tt) / 0.85, length(ap) / 2.3);
  if (away < ${DITHER} * 0.6 + 0.4) discard; }`;
// anything of ice, snow and goods in one: the vertex colour says which (dark blue: ice)
const PROP = (more = '') => /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}, vc = vColor.rgb; float isIce = smoothstep(0.02, 0.10, vc.b - vc.r * 1.6) * smoothstep(0.16, 0.05, vc.r), n = caveNoise(vCave.xz * 3.0 + vCave.y); vec3 L = caveLight(vCave, normalize(wn + vec3(0.0, 0.3, 0.0))); float lum = iceLum(L);
  float cap = smoothstep(0.55, 0.85, wn.y + (n - 0.5) * 0.35), snowy = smoothstep(0.24, 0.42, min(vc.r, vc.g)) * step(vc.r, vc.b * 1.02);
  vec3 c = iceBody(vCave, wn, e, L, smoothstep(0.02, 0.32, vc.g)); float ice = isIce * (1.0 - cap * 0.85); ${more}
  vec3 dc = mix(diffuseColor.rgb * 0.8, snowCol(vCave.xz + vCave.y * 0.6, mix(-0.04, 0.2, smoothstep(0.0, 0.16, vCave.y))), max(cap * mix(0.55, 1.0, isIce), snowy)); diffuseColor.rgb = mix(dc, vec3(0.015, 0.035, 0.05), ice);
  roughnessFactor = mix(mix(0.55, 0.93, max(cap, snowy)), 0.17, ice); metalnessFactor = 0.0; totalEmissiveRadiance += c * ice + iceSpark(vCave, e) * (0.05 + lum) * snowy + diffuseColor.rgb * iceCab(vCave) * (1.0 - ice); }`;
function mats(ctx) {
  if (ctx.iceMats) return ctx.iceMats; const u = uni(ctx), std = (o, m) => ctx.material({ uniforms: u, ...o, pars: PARS + (o.pars || '') }, m), hum = 'varying float vHum;', humV = 'vHum = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.73);', small = 'transformed *= smoothstep(0.55, 1.0, iceLow(instanceMatrix[3].xz));';
  return ctx.iceMats = {
    prop: std({ key: 'faprop', emissive: PROP() }), tall: std({ key: 'fatall', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + PROP() }, { side: THREE.DoubleSide }),
    // light that has got into the foot of the greatest ones
    titan: std({ key: 'fatitan', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + PROP('{ float up = exp(-vCave.y * 0.55) * (0.8 + 0.2 * sin(uTimeC * 0.8 + vCave.x)); c += (vec3(0.012, 0.42, 0.46) + ICE_BLUE) * up * 0.62 * (0.25 + 0.75 * pow(max(dot(wn, e), 0.0), 1.5)) * (0.6 + 0.8 * texture2D(uIce, vCave.xy * 0.2 + vCave.z * 0.13).g); }') }, { side: THREE.DoubleSide }),
    throne: std({ key: 'fathrone', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + PROP('{ c += (vec3(0.010, 0.34, 0.40) + ICE_BLUE) * exp(-abs(vCave.y - 2.6) * 0.42) * (0.88 + 0.12 * sin(uTimeC * 0.8)) * 0.55 * (0.3 + 0.7 * max(dot(wn, e), 0.0)) * (0.5 + texture2D(uIce, vCave.xy * 0.2 + vCave.z * 0.13).g); }') }, { side: THREE.DoubleSide }),
    // frozen water: where there is a roof it comes out of it
    flow: std({ key: 'faflow', pars: LOW_GLSL, vertex: '{ float up = smoothstep(2.7, 4.2, transformed.y) * (1.0 - uCut); transformed.y += up * 2.4; transformed.z -= up * 0.25; } ' + LOWV, emissive: NEAR + PROP() }, { side: THREE.DoubleSide }),
    // a column goes up to the roof; where there is no roof to be seen (from above) it comes to a point instead
    col: std({ key: 'facol', pars: LOW_GLSL, vertex: 'transformed.xz *= mix(1.0, 0.06 + 0.94 * smoothstep(1.0, 0.25, transformed.y / 4.4), uCut); ' + LOWV, emissive: NEAR + PROP() }, { side: THREE.DoubleSide }),
    fringe: std({ key: 'fafringe', pars: LOW_GLSL, vertex: small, emissive: PROP() }), roof: std({ key: 'faroof', emissive: NEAR + PROP() }),
    // on the glacier's back, over the shop
    relic: std({ key: 'farelic', pars: LOW_GLSL + TOP_GLSL, vertex: 'transformed.y += iceTop(instanceMatrix[3].xz) - 0.12;', emissive: PROP() }),
    // who is in the ice: dark, their own colours nearly gone, their outline burning turquoise with what is behind them. White: eyes.
    held: std({ key: 'faheld', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + `{ vec3 e = iceEye(vCave), wn = ${WN}, vc = vColor.rgb; float lum = iceLum(caveLight(vCave, wn)), ne = max(dot(wn, e), 0.0), rim = pow(1.0 - ne, 2.2), eye = step(0.985, min(vc.r, min(vc.g, vc.b))), out_ = smoothstep(1.55, 1.95, vHeld.z); diffuseColor.rgb = vc * mix(vec3(0.16, 0.26, 0.34), vec3(0.8), out_); roughnessFactor = 0.6; totalEmissiveRadiance += (vec3(0.006, 0.20, 0.25) + ICE_TURQ * lum * 0.8) * rim * (1.0 - out_ * 0.7) + vc * vec3(0.01, 0.03, 0.045) + eye * mix(vec3(0.15, 0.9, 1.0), vec3(1.0, 0.42, 0.10), smoothstep(6.5, 3.5, distance(vCave.xz, uHero.xy))) * (0.6 + 3.4 * smoothstep(10.0, 4.0, distance(vCave.xz, uHero.xy))) * smoothstep(0.02, 0.05, abs(fract(uTimeC * 0.13) - 0.5)); }`, pars: LOW_GLSL + 'varying vec3 vHeld;', vertex: 'vHeld = position;' + LOWV }),
    // clear ice round something real: mostly not there, white where it is chipped, cracked or seen edge on
    clear: std({ key: 'faclear', pars: LOW_GLSL, vertex: LOWV, emissive: NEAR + `{ vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, wn); float lum = iceLum(L), ne = max(dot(wn, e), 0.0), fr = pow(max(0.0, 1.0 - ne), 2.0); vec3 a = iceIn(vCave - e * 0.1, wn, 0.4), b = iceIn(vCave - e * 0.45, wn, 0.3); float cap = smoothstep(0.6, 0.9, wn.y + caveNoise(vCave.xz * 4.0) * 0.25 - 0.1), milk = smoothstep(0.42, 0.72, b.g + 0.35 * smoothstep(1.0, 0.1, vCave.y));
      totalEmissiveRadiance += mix(ICE_BLUE * 0.6, ICE_TURQ * 0.35, milk) * (0.35 + lum * 1.6) + vec3(0.35, 0.72, 0.82) * (a.r * 0.6 + b.r * 0.3 + a.b * 0.35) * (0.03 + lum * 0.6) + fr * (vec3(0.012, 0.12, 0.17) + L * 0.35); diffuseColor.rgb = mix(vec3(0.02, 0.05, 0.07), snowCol(vCave.xz, 0.2), cap); roughnessFactor = mix(0.1, 0.9, cap); diffuseColor.a = clamp(0.12 + milk * 0.42 + fr * 0.75 + a.r * 0.4 + a.b * 0.25 + cap, 0.0, 0.97); }` }, { transparent: true, depthWrite: false }),
    glass: std({ key: 'faglass', pars: LOW_GLSL, vertex: LOWV, emissive: `{ vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, wn); float f = texture2D(uIce, (vCave.xy + vCave.z) / 2.1).g, c = texture2D(uIce, (vCave.xy + vCave.z) / 2.7).a, fr = pow(max(0.0, 1.0 - abs(dot(wn, e))), 2.5); diffuseColor.rgb = vec3(0.3, 0.42, 0.52); roughnessFactor = 0.1; diffuseColor.a = clamp(smoothstep(0.42, 0.75, f) * 0.6 + c * 0.35 + fr * 0.6 + 0.08, 0.0, 0.85); totalEmissiveRadiance += vec3(0.04, 0.12, 0.16) * smoothstep(0.42, 0.75, f); }` }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    cold: std({ key: 'facold', pars: LOW_GLSL + hum + TUBE, vertex: humV + LOWV, emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(0.36, 0.80, 1.0) * iceTube(vHum) * 0.85; }' }),
    steady: std({ key: 'fasteady', pars: LOW_GLSL, vertex: LOWV, emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(0.22, 0.85, 1.0) * (0.95 + 0.12 * sin(uTimeC * 1.1)); }' }),
    warm: std({ key: 'fawarm', pars: LOW_GLSL, vertex: small, emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(1.0, 0.48, 0.12) * (3.0 + 0.5 * sin(uTimeC * 11.0 + vCave.x * 9.0) * sin(uTimeC * 6.3 + vCave.z)); }' }),
    lamp: std({ key: 'falamp', pars: LOW_GLSL, vertex: small, emissive: PROP() }),
    sign: ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: U(ctx).signs, roughness: 0.6, emissive: 0xffffff, emissiveMap: U(ctx).signs, emissiveIntensity: 0.16 }), { key: 'fasign', pars: LOW_GLSL, vertex: LOWV })),
    relicSign: ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: U(ctx).signs, roughness: 0.6, emissive: 0xffffff, emissiveMap: U(ctx).signs, emissiveIntensity: 0.75 }), { key: 'farelicsign', pars: LOW_GLSL + TOP_GLSL, vertex: 'transformed.y += iceTop(instanceMatrix[3].xz) - 0.12;' })),
    // cold air: it pours out along the ground and is gone
    mist: std({ key: 'famist', pars: LOW_GLSL + 'varying vec2 vMu;', vertex: 'vMu = uv;' + LOWV, emissive: '{ float n = caveNoise(vec2(vCave.x + vCave.z, vMu.y * 3.0 - uTimeC * 0.75) * vec2(1.6, 1.0)) * 0.6 + caveNoise(vec2(vCave.x - vCave.z, vMu.y * 6.0 - uTimeC * 1.1) * vec2(3.1, 1.0)) * 0.4; float side = smoothstep(0.0, 0.3, vMu.x) * smoothstep(1.0, 0.7, vMu.x); vec3 L = caveLight(vCave, vec3(0.0, 1.0, 0.0)) + iceCab(vCave); diffuseColor.rgb = vec3(0.0); diffuseColor.a = side * smoothstep(1.0, 0.25, vMu.y) * smoothstep(0.0, 0.08, vMu.y) * smoothstep(0.22, 0.7, n) * 0.8; totalEmissiveRadiance = vec3(0.012, 0.045, 0.075) + L * vec3(0.20, 0.24, 0.27); }' }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  };
}
// how bright a freezer's tube is just now (h: the freezer's own number). The same sum in GLSL and here: its light on the snow keeps time with it.
const TUBE = 'float iceTube(float h) { float t = uTimeC, a = 0.88 + 0.12 * sin(t * 47.0 + h * 50.0); if (h > 0.45) { float s = floor(t * 7.0 + h * 90.0), q = fract(sin(s * 12.9898 + h * 78.233) * 43758.5453), w = fract(t * 0.09 + h * 7.0); a *= q < mix(0.05, 0.75, step(0.72, w)) ? 0.12 : 1.0; } return a; }\n';
const tube = (t, h) => { const f = v => v - Math.floor(v); let a = 0.88 + 0.12 * Math.sin(t * 47 + h * 50); if (h > 0.45) { const s = Math.floor(t * 7 + h * 90), q = f(Math.sin(s * 12.9898 + h * 78.233) * 43758.5453), w = f(t * 0.09 + h * 7); a *= q < (w >= 0.72 ? 0.75 : 0.05) ? 0.12 : 1; } return a; };
const own = (ctx, g) => ctx.keep(g);
const part = (ctx, geometry, material, o = {}) => ({ geometry: own(ctx, geometry), material, ...o });
const thru = (ctx, geometry, material, order = 4) => part(ctx, geometry, material, { cast: false, receive: false, order });
const pour = (w, d, y0) => { const g = new THREE.PlaneGeometry(w, 1, 8, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i), x = p.getX(i); p.setXYZ(i, x * (1 + t * 0.9), Math.max(0.06, y0 * (1 - Math.min(1, t * 2.6)) + 0.1 + 0.16 * Math.sin(Math.min(1, t * 1.6) * Math.PI)), 0.42 + t * d); g.attributes.uv.setY(i, t); } g.computeVertexNormals(); return g; };
// several shapes under one name, dealt out by the prop's own number: models[name] gives nothing, build() places them
const later = () => [];
const deal = (ctx, name, n) => { const out = Array.from({ length: n }, () => []); for (const p of ctx.floor.props) if (p.name === name) out[p.v % n].push({ ...p }); return out; };

// the front of the beast's block: clear in the middle, milky and then wall further out, broken from where the hand is
const FACE = claw => /* glsl */`{ vec3 e = iceEye(vCave), wn = ${WN}; vec2 q = vMu * vec2(${P.FACE.w.toFixed(2)}, ${P.FACE.h.toFixed(2)}), k = q - vec2(${claw[0].toFixed(3)}, ${claw[1].toFixed(3)}); vec4 s1 = texture2D(uDish, q / 5.6 + 0.2); wn = normalize(wn + vec3(wn.z, 0.0, -wn.x) * (s1.r * 2.0 - 1.0) * 0.45 + vec3(0.0, (s1.g * 2.0 - 1.0) * 0.45, 0.0)); vec3 L = caveLight(vCave, wn); float lum = iceLum(L), ne = max(dot(wn, e), 0.0), fr = pow(1.0 - ne, 2.4), d = length(k), an = atan(k.y, k.x);
  float n = texture2D(uIce, q / 7.0).g, clr = smoothstep(1.08, 0.62, length(vec2(vMu.x / 0.80, (vMu.y - 0.44) / 0.52)) + (n - 0.5) * 0.7);
  float ray = an * 11.0 / 6.2832 + caveNoise(vec2(d * 1.7, floor(an * 11.0 / 6.2832 + 0.5) * 3.0)) * 0.55, len = 0.7 + 2.3 * caveHash(vec2(floor(ray + 0.5), 4.0)), line = smoothstep(0.055 / max(0.25, d), 0.0, abs(fract(ray) - 0.5) * 0.55 - 0.0) * 0.0 + smoothstep(0.022, 0.004, abs(fract(ray + 0.5) - 0.5) * 6.2832 / 11.0 * d) * smoothstep(len, len * 0.4, d), rings = smoothstep(0.03, 0.0, abs(d - 0.62 - 0.22 * caveNoise(vec2(an * 3.0, 1.0)))) * 0.7 + smoothstep(0.025, 0.0, abs(d - 1.25 - 0.4 * caveNoise(vec2(an * 2.6, 7.0)))) * 0.5 * step(0.4, caveNoise(vec2(an * 4.0, 2.0))), brk = max(line, rings) + exp(-d * d * 7.0) * 0.7;
  vec3 in_ = texture2D(uIce, (q - e.xy * 0.3) / 4.0).rgb, body = iceBody(vCave, wn, e, L, 0.35), pane = ICE_BLUE * 0.10 + L * vec3(0.03, 0.05, 0.05);
  vec3 col = mix(body + (ICE_BLUE * 0.4 + ICE_TURQ * lum * 0.6) * s1.b * s1.b, pane, clr) + (vec3(0.07, 0.32, 0.37) + L * 0.25) * brk + vec3(0.12, 0.4, 0.46) * (in_.b * 0.5 + in_.r * 0.3) * (0.10 + lum) + fr * (vec3(0.01, 0.10, 0.14) + iceSky(vCave, reflect(-e, wn)) * 0.6 + L * 0.25); float cap = smoothstep(0.5, 0.8, wn.y + (n - 0.5) * 0.4);
  diffuseColor.rgb = mix(vec3(0.015, 0.035, 0.05), snowCol(vCave.xz, 0.1), cap); roughnessFactor = mix(0.12, 0.9, cap); totalEmissiveRadiance += col * (1.0 - cap); diffuseColor.a = clamp(mix(0.985, 0.07 + smoothstep(0.55, 0.85, n) * 0.3, clr) + brk * 0.75 + fr * 0.55 + in_.b * 0.35 + cap, 0.0, 0.985); }`;
// what is behind it: the glacier's own light, brightest round its shoulders
const BACK = /* glsl */`{ vec3 e = iceEye(vCave), wn = ${WN}; vec2 q = vec2(vMu.x * 1.15, (vMu.y - 0.50) * 1.55); float d = length(q), n = texture2D(uIce, vMu * vec2(1.0, 0.7)).g, c = texture2D(uIce, vMu * vec2(0.6, 0.42) + 0.3).r; totalEmissiveRadiance = (vec3(0.02, 0.62, 0.68) * exp(-d * d * 2.4) * (0.45 + 0.9 * n) + ICE_BLUE * 1.2 * exp(-d * 0.8) + vec3(0.2, 0.8, 0.85) * c * exp(-d * d * 1.6) * 0.5) * (0.92 + 0.08 * sin(uTimeC * 0.9)); diffuseColor.rgb = vec3(0.0); roughnessFactor = 1.0; }`;

const models = {
  column: later, spire: later, giant: later, stalagmite: later, curtain: later, shard: later, drift: later, rubble: later, boxes: later, frozen_shopper: later, titan: later, block: later,
  cabinet: ctx => { const m = mats(ctx), g = P.cabinet(); return [part(ctx, g.body, m.tall), part(ctx, g.glow, m.cold, { cast: false }), part(ctx, g.sign, m.sign, { cast: false }), thru(ctx, g.glass, m.glass, 3), thru(ctx, pour(1.4, 3.3, 0.6), m.mist)]; },
  chest: ctx => { const m = mats(ctx), g = P.chest(); return [part(ctx, g.body, m.prop), part(ctx, g.sign, m.sign, { cast: false }), thru(ctx, g.glass, m.glass, 3), thru(ctx, pour(1.6, 2.2, 0.95), m.mist)]; },
  frozen_cart: ctx => { const m = mats(ctx), g = P.frozenCart(); return [part(ctx, g.inside, m.held), part(ctx, g.snow, m.prop, { cast: false }), thru(ctx, g.ice, m.clear, 2)]; },
  monolith: ctx => { const m = mats(ctx), g = P.monolith(), mk = (key, emissive, o) => ctx.material({ key, uniforms: uni(ctx), pars: PARS + LOW_GLSL + 'varying vec2 vMu;', vertex: 'vMu = uv;' + LOWV, emissive }, { side: THREE.DoubleSide, ...o }); return [part(ctx, g.back, mk('faback', BACK), { cast: false }), part(ctx, g.inside, m.held, { cast: false }), part(ctx, g.snow, m.tall), thru(ctx, g.ice, mk('faface', NEAR + FACE(g.claw), { transparent: true, depthWrite: false }), 2)]; },
  snowman: ctx => { const m = mats(ctx), g = P.snowman(); return [part(ctx, g.body, m.prop), part(ctx, g.sign, m.sign, { cast: false })]; },
  coldstore: ctx => { const m = mats(ctx), g = P.coldstore(); return [part(ctx, g.body, m.tall), part(ctx, g.glow, m.warm, { cast: false }), part(ctx, g.sign, m.sign, { cast: false }), thru(ctx, pour(1.5, 3.2, 0.4), m.mist)]; },
  throne: ctx => { const m = mats(ctx), g = P.throne(); return [part(ctx, g.body, m.throne), part(ctx, g.glow, m.steady, { cast: false }), part(ctx, g.sign, m.sign, { cast: false }), thru(ctx, g.glass, m.glass, 3), thru(ctx, pour(4.2, 4.2, 0.6), m.mist)]; },
  falls: ctx => { const m = mats(ctx); return [part(ctx, P.curtain(401, 2.7, 4.3, -9, 17, 1.7), m.flow, { cast: false })]; },
  lamp: ctx => { const m = mats(ctx), g = P.lantern(); return [part(ctx, g.body, m.lamp, { cast: false }), part(ctx, g.glow, m.warm, { cast: false })]; },
};
// ------------------------------------------------------------------ the doors inside: a walk-in's frame, and strips that part for you
function door(ctx, d) {
  const m = mats(ctx), g = P.doorway(d.w, d.boss, 210 + (d.boss ? 1 : 0)), fade = { value: 1 }, un = { ...uni(ctx), uFade: fade }, at = [{ x: d.x, z: d.z, rot: d.rot }], thin = `if (uFade < 0.99 && uFade < ${DITHER}) discard;\n`;
  const top = ctx.material({ key: 'fadoortop', uniforms: un, pars: PARS + 'uniform float uFade;\n', emissive: thin + PROP() }), sign = ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ map: U(ctx).signs, roughness: 0.6, emissive: 0xffffff, emissiveMap: U(ctx).signs, emissiveIntensity: 0.4 }), { key: 'fadoorsign', uniforms: { uFade: fade }, pars: 'uniform float uFade;\n', fragment: thin }));
  const strips = ctx.material({ key: 'fastrips', uniforms: un, pars: PARS + 'uniform float uFade; varying vec3 vSt;\n', emissive: `{ ${thin} vec3 e = iceEye(vCave), wn = ${WN}; vec3 L = caveLight(vCave, wn) + caveLight(vCave, -wn); float ed = smoothstep(0.72, 0.98, abs(vSt.x)), rib = 0.5 + 0.5 * sin(vSt.x * 9.0), dirt = texture2D(uIce, vec2(vSt.x * 0.12 + vSt.z * 3.0, vSt.y * 0.5)).g, frost = smoothstep(0.35, 0.8, dirt + vSt.y * 0.35 - 0.1); diffuseColor.rgb = vec3(0.20, 0.32, 0.36) * frost; roughnessFactor = mix(0.12, 0.8, frost); totalEmissiveRadiance += (vec3(0.006, 0.05, 0.07) + L * vec3(0.10, 0.16, 0.17)) * (0.5 + 0.5 * rib + ed * 1.5 + frost); diffuseColor.a = clamp(0.16 + ed * 0.34 + frost * 0.42 + rib * 0.05, 0.0, 0.9) * mix(1.0, 0.8, uCut); }`,
    vertex: `vSt = vec3(uv, color.r); { float t = uv.y; vec2 c = instanceMatrix[3].xz + (mat3(instanceMatrix) * vec3(color.g, 0.0, 0.0)).xz, h = uHero.xy - c, ax = (mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0)).xz, az = (mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)).xz; float near = smoothstep(1.5, 0.35, length(h)), s = dot(h, ax) > 0.0 ? -1.0 : 1.0, w = sin(uTimeC * (0.8 + color.r * 0.7) + color.r * 30.0) * 0.06 + sin(uTimeC * 2.3 + color.g * 2.0) * 0.02;
      transformed.z += (w - dot(h, az) * near * 0.7) * t * t; transformed.x += s * near * 0.75 * t; transformed.y += near * 0.3 * t; }` }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const o = [...ctx.instances('door', [part(ctx, g.frame, m.tall)], at), ...ctx.instances('door', [part(ctx, g.top, top), ...g.signs.map(s => part(ctx, s, sign, { cast: false })), thru(ctx, g.strips, strips, 3)], at)];
  return { update(time, dt, hero, above) { const near = hero ? Math.hypot(hero.x - d.x, hero.z - d.z) : 99, k = above ? clamp((near - 3.5) / 3, 0, 1) : 1; fade.value = k; for (let i = 1; i < o.length; i++) o[i].visible = k > 0.01; o[1].castShadow = !above; } };
}

// ------------------------------------------------------------------ the two bridges
const TRAIL = 9;
const CLEAR = /* glsl */`{
  vec3 e = iceEye(vCave), wn = ${WN}; vec2 p = vCave.xz; vec3 L = caveLight(vCave, vec3(0.0, 1.0, 0.0)); float lum = iceLum(L), ne = max(dot(wn, e), 0.0), top = smoothstep(0.6, 0.9, wn.y);
  vec3 t1 = texture2D(uIce, p / 2.2).rgb, t2 = texture2D(uIce, (p - e.xz * 0.25) / 5.0 + 0.3).rgb; float grain = caveNoise(p * 5.0) * 0.6 + caveNoise(p * 13.0) * 0.4, lake = texture2D(uIce, p / 3.4).a;
  // frost grows out from under the feet, and what was stepped on before is still going
  float bloom = 0.0; for (int i = 0; i < ${TRAIL}; i++) { vec4 s = uTrail[i]; if (s.z <= 0.0) continue; float d = distance(p, s.xy) + (grain - 0.5) * 0.9 + (t1.g - 0.5) * 0.7; bloom = max(bloom, s.z * smoothstep(1.55 * s.w, 0.15, d)); }
  float feather = 0.32 + 0.68 * smoothstep(0.28, 0.72, grain + lake * 0.5), frost = bloom * feather * top, front = smoothstep(0.02, 0.22, bloom) * smoothstep(0.6, 0.22, bloom) * top;
  float in_ = min(vBu.y, vBl - vBu.y), lie = smoothstep(0.60, 0.74, caveNoise(p * 0.75 + 4.0) * 0.72 + grain * 0.28) * top * smoothstep(1.0, 0.75, abs(vBu.x)), side = 1.0 - top, chip = smoothstep(0.35, 0.65, caveNoise(p * 2.6 + 3.0));       // a little snow that lies on nothing
  float root = smoothstep(1.9, 0.5, in_ + (grain - 0.5) * 1.6 + (t1.g - 0.5) * 1.4) * top, fr = pow(max(0.0, 1.0 - ne), 3.0), spark = iceSpark(vCave, e) * top;
  vec2 gp = p * 1.7; vec2 gi = floor(gp); float gh = caveHash(gi), glint = step(0.72, gh) * smoothstep(0.045, 0.0, abs(dot(fract(gp) - 0.5, vec2(cos(gh * 40.0), sin(gh * 40.0))))) * smoothstep(0.42, 0.1, length(fract(gp) - 0.5)) * pow(max(0.0, sin(gh * 90.0 + dot(e.xz, vec2(7.0, 5.0)) + uTimeC * 0.5)), 8.0) * top;       // here and there a splinter of light, never a line
  vec2 dp = p - e.xz / max(0.25, e.y) * 5.2; float dm = caveNoise(dp * 0.34 + caveNoise(dp * 0.16 + uTimeC * 0.05) * 2.0 - uTimeC * 0.04); vec3 bent = mix(vec3(0.0015, 0.010, 0.028), vec3(0.014, 0.12, 0.19), smoothstep(0.25, 0.85, dm));      // the deep, seen through it a little to one side
  diffuseColor.rgb = mix(vec3(0.03, 0.08, 0.10), snowCol(p, 0.35), clamp(max(frost, max(lie, root)), 0.0, 1.0)); roughnessFactor = mix(0.07, 0.8, clamp(frost + lie + root, 0.0, 1.0));
  totalEmissiveRadiance += vec3(0.08, 0.42, 0.50) * (0.12 + lum) * (frost * 0.6 + front * 1.7) + vec3(0.3, 0.7, 0.8) * (0.10 + lum) * (t2.r * 0.4 + side * chip * 0.35 + glint * 1.6) + bent * (1.0 - frost) * 0.8 + iceSky(vCave, reflect(-e, vec3(0.0, 1.0, 0.0))) * fr + vec3(spark * 2.0) + diffuseColor.rgb * vec3(0.02, 0.05, 0.09) * (lie + root + frost);
  diffuseColor.a = clamp(0.05 + frost * 0.88 + front * 0.35 + lie * 0.8 + root * 0.85 + side * (0.10 + 0.22 * chip) + t2.r * 0.10 + fr * 0.5 + spark + glint * 0.8, 0.0, 0.96) * smoothstep(-0.16, -0.02, vCave.y + step(0.9, 1.0 - top) * 1.0); }`;
const C3 = new THREE.Color();
// The clear one: an uneven tongue of ice, chipped along both edges; its ends go down under the snow of the banks.
function bridgeGeo(ctx, L, w, clear, seed) {
  const n = Math.ceil(L * 5), prof = clear ? [[-1, 0], [-0.62, 0], [0, 0], [0.62, 0], [1, 0], [0.93, -0.13], [0.42, -0.34], [-0.42, -0.34], [-0.93, -0.13]] : [[-1.02, 0.1], [-0.8, 0.02], [-0.3, 0], [0.3, 0], [0.8, 0.02], [1.02, 0.1], [1.16, -0.08], [0.95, -0.42], [0.45, -0.72], [-0.45, -0.72], [-0.95, -0.42], [-1.16, -0.08]], k = prof.length, pos = [], uv = [], idx = [], col = [], S = new THREE.Color(P.INK.snow), I = new THREE.Color(P.INK.ice);
  for (let i = 0; i <= n; i++) { const t = i / n, z = (t - 0.5) * L, arch = Math.sin(t * Math.PI), end = clamp(Math.min(t, 1 - t) * L / 1.0, 0, 1);
    for (let q = 0; q < k; q++) { const [x, y] = prof[q], s = Math.sign(x), wob = clear ? 1 + 0.17 * ctx.noise(z * 0.75 + seed, s * 3, 3) + 0.07 * ctx.noise(z * 2.6, s * 5, seed) - (Math.abs(x) > 0.9 ? Math.max(0, ctx.noise(z * 1.9, s * 9, 1) - 0.35) * 0.35 : 0) : 1 + 0.1 * ctx.noise(z * 0.9 + seed, x * 2, 3), Y = y < 0 ? y * (clear ? 1 : 1.9 - arch * 1.1) + ctx.noise(z * 0.8, x * 3, seed) * (clear ? 0.05 : 0.22) : y * (0.6 + 0.8 * Math.abs(ctx.noise(z * 1.1, x, seed))); pos.push(x * w / 2 * wob * (clear ? 1 + (1 - end) * 0.25 : 1 + 0.12 * (1 - end)), Y - (y >= 0 ? (1 - end) * (clear ? 0.16 : (1 - end) * (0.16 + 0.34 * x * x + 0.1 * ctx.noise(x * 2.5, seed, t < 0.5 ? 1 : 5))) - 0.012 : 0), z); uv.push(x, t * L); C3.copy(y < -0.05 ? I : S); col.push(C3.r, C3.g, C3.b); } }
  for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) { const a = i * k + q, b = i * k + (q + 1) % k; idx.push(a, a + k, b, b, a + k, b + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return own(ctx, g);
}
function bridge(ctx, b) {
  const clear = b.kind === 'clear', full = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), dx = (b.b[0] - b.a[0]) / full, dz = (b.b[1] - b.a[1]) / full, o = new THREE.Group(), m = mats(ctx);
  let t0 = 0, t1 = full; while (t0 < full / 2 && pitAt(ctx.floor, b.a[0] + dx * t0, b.a[1] + dz * t0) > 0) t0 += 0.1; while (t1 > full / 2 && pitAt(ctx.floor, b.a[0] + dx * t1, b.a[1] + dz * t1) > 0) t1 -= 0.1; if (t1 - t0 < 2) { t0 = 0; t1 = full; }       // from lip to lip: what lies on the banks is only its root
  const L = t1 - t0, mid = (t0 + t1) / 2; o.position.set(b.a[0] + dx * mid, 0, b.a[1] + dz * mid); o.rotation.y = Math.atan2(dx, dz); o.name = 'cave-bridge';
  if (clear) {
    const u = ctx.trail ||= { value: Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 0, 1)) }, G = bridgeGeo(ctx, L + 1.7, b.w, true, 3);
    const k = new THREE.Mesh(G, ctx.material({ key: 'faclearbridge', uniforms: { ...uni(ctx), uTrail: u, uBl: { value: L + 1.7 } }, pars: PARS + `uniform vec4 uTrail[${TRAIL}]; uniform float uBl; varying vec2 vBu;\n#define vBl uBl\n`, vertex: 'vBu = uv;', emissive: CLEAR }, { transparent: true, depthWrite: false })); k.renderOrder = 2; k.position.y = 0.012; o.add(k);
    const s = new P.Shape(19); for (const q of [-1, 1]) { const z = q * L / 2; for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * (b.w + 0.9); s.mound(x + (s.r() - 0.5) * 0.3, z + q * (0.3 + s.r() * 0.45), 0.4 + s.r() * 0.35, 0.3 + s.r() * 0.3, 0.05 + s.r() * 0.05 + (Math.abs(x) > b.w * 0.45 ? 0.16 : 0)); } for (const e of [-1, 1]) { s.shard({ x: e * (b.w / 2 + 0.28), z: z + q * 0.35, h: 0.55 + s.r() * 0.45, r: 0.12, rx: 0.2 * q, rz: -e * 0.35 }); s.shard({ x: e * (b.w / 2 + 0.5), z: z + q * 0.6, h: 0.35 + s.r() * 0.3, r: 0.09, rx: 0.5 * q, rz: -e * 0.6 }); } for (let i = 0; i < 6; i++) s.spike({ x: (i / 5 - 0.5) * b.w, y: -0.12, z: z - q * (0.05 + s.r() * 0.3), h: 0.4 + s.r() * 1.3, r: 0.09, seg: 6, rows: 6, down: true, lean: 0.02 }); }
    o.add(new THREE.Mesh(own(ctx, s.geometry()), m.solid ||= ctx.material({ key: 'fasolid', uniforms: uni(ctx), pars: PARS, emissive: PROP() }))); return o;
  }
  const mesh = new THREE.Mesh(bridgeGeo(ctx, L + 1.7, b.w * 1.05, false, 7), m.solid ||= ctx.material({ key: 'fasolid', uniforms: uni(ctx), pars: PARS, emissive: PROP() })); mesh.castShadow = mesh.receiveShadow = true; o.add(mesh);
  // broken shelf uprights for posts, a wire of small warm bulbs: somebody meant this one to be found
  const s = new P.Shape(17), bulbs = new P.Shape(18), n = Math.max(3, Math.round(L / 2.1)), x = b.w / 2 + 0.05;
  for (const q of [-1, 1]) for (let i = 0; i <= n; i++) { const z = (i / n - 0.5) * (L + 0.4), lean = (s.r() - 0.5) * 0.16; s.rod([q * x, -0.2, z], [q * (x + lean * 0.5), 0.92, z + lean], 0.035, '#5d7186', 5); s.ball(q * (x + lean * 0.5), 0.95, z + lean, 0.075, 0.055, 0.075, P.INK.snow, 1); if (i < n) for (let k = 0; k < 4; k++) { const f = t => { const sag = 0.86 - Math.sin(t * Math.PI) * 0.2; return [q * x, sag, z + t * (L + 0.4) / n]; }, a = f(k / 4), c = f((k + 1) / 4); s.rod(a, c, 0.012, P.INK.dark, 4); if (k) bulbs.ball(a[0], a[1] - 0.05, a[2], 0.04, 0.055, 0.04, '#ffffff', 1); } }
  for (const q of [-1, 1]) for (let z = -L / 2 + 0.3; z < L / 2 - 0.3; z += 0.5) if (ctx.noise(z * 0.7, q * 4, 2) > -0.2) s.spike({ x: q * b.w * 0.5, y: -0.25, z: z + s.r() * 0.3, h: 0.25 + s.r() * s.r() * 1.7, r: 0.06 + s.r() * 0.06, seg: 6, rows: 6, down: true, lean: 0.02 });
  const post = new THREE.Mesh(own(ctx, s.geometry()), mesh.material); post.castShadow = true; o.add(post);
  o.add(new THREE.Mesh(own(ctx, bulbs.geometry()), m.bulb ||= ctx.material({ key: 'fabulb', emissive: '{ diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(1.0, 0.50, 0.14) * (2.3 + 0.8 * sin(uTimeC * 2.0 + vCave.x * 3.0 + vCave.z * 5.0)); }' })));
  return o;
}

function build(ctx) {
  const { floor, low } = ctx, m = mats(ctx), r = rng((floor.seed * 71 + 9) | 0), u = U(ctx), boss = floor.rooms.at(-1), I = (n, g, mt, items, o) => items.length ? ctx.instances(n, [part(ctx, g, mt, o)], items, o) : [], NC = { cast: false };
  u.uBoss.value.set(boss.cx, boss.cz, boss.r, 0); const kerb = ctx.U.uLow.value; ctx.U.uLow.value = 0.07;      // the lip on the camera's side is a kerb of snow, not a wall
  const ground = [], sky = [], above_ = [];                        // what only the cameras on the ground see, what hangs from the roof, what only the one above sees
  // ---- the props that come in several shapes
  const cols = deal(ctx, 'column', 2), spires = deal(ctx, 'spire', 1)[0], giants = deal(ctx, 'giant', 2), titans = deal(ctx, 'titan', 1)[0];
  cols.forEach((it, i) => I('column', P.column(101 + i), m.col, it.map(p => ({ ...p, sy: 1 / p.s })), NC)); I('spire', P.spire(105), m.tall, spires, NC); giants.forEach((it, i) => I('giant', P.giant(107 + i), m.tall, it, { cast: !low, chunk: 48 })); I('titan', P.titan(171), m.titan, titans, NC);
  deal(ctx, 'stalagmite', 2).forEach((it, i) => I('stalagmite', P.stalagmites(111 + i), m.tall, it, NC)); I('curtain', P.curtain(121), m.flow, deal(ctx, 'curtain', 1)[0].map(p => ({ ...p, sy: 1 / p.s })), NC);
  I('shard', P.shards(131), m.tall, deal(ctx, 'shard', 1)[0], NC); I('drift', P.drift(141), m.prop, deal(ctx, 'drift', 1)[0], { cast: false, chunk: 48 });
  I('rubble', P.rubble(151), m.prop, deal(ctx, 'rubble', 1)[0], { cast: false, chunk: 48 }); I('boxes', P.boxes(161), m.prop, deal(ctx, 'boxes', 1)[0], { cast: false, chunk: 48 });
  deal(ctx, 'frozen_shopper', 2).forEach((it, i) => { if (!it.length) return; const g = P.frozenShopper(i); ctx.instances('shopper', [part(ctx, g.inside, m.held), part(ctx, g.snow, m.tall, NC), thru(ctx, g.ice, m.clear, 2)], it); });
  // the old ice round the way in and the way out
  { const at = (p, rot, w, k) => [-1, 1].map(q => ({ x: p[0] + Math.cos(rot) * w * q, z: p[1] - Math.sin(rot) * w * q, rot: rot + q, s: k })); const gate = [...at(floor.portal, floor.face, 1.95, 0.62), ...at(floor.exit, Math.atan2(boss.cx - floor.exit[0], boss.cz - floor.exit[1]), 2.9, 0.8)]; I('gate-ice', P.giant(109), m.tall, gate, NC); }

  // ---- along an outline: fn(x, z, nx, nz) every so many metres
  const along = (f, step, fn) => { const o = ctx.fill(f); for (const run of ctx.runs(o)) { let left = step * r(); for (let i = 1; i < run.v.length; i++) { const a = run.v[i - 1] * 2, b = run.v[i] * 2, dx = o.pos[b] - o.pos[a], dz = o.pos[b + 1] - o.pos[a + 1], l = Math.hypot(dx, dz); left -= l; if (left < 0) { left += step * (0.8 + r() * 0.5); fn(o.pos[b], o.pos[b + 1]); } } } };

  // ---- the vault: the walls do not end in a line under the roof, they lean over and become it. Folds run down them, brows
  // hang out, and here and there a whole flow has frozen from the roof to the floor. The icicles hang from its belly.
  const hang = [[], [], []];
  if (!low || true) {
    const wa = ctx.parts.wall.geometry.attributes, wp = wa.position.array, wn = wa.aN.array, wu = wa.uv.array, R = (low ? 7 : 14) + 2, n = wp.length / 3 / R, K = low ? 6 : 9, pos = [], idx = [], col = [], uv = [], nz = ctx.noise; let since = 0, group = 0;
    for (let i = 0; i < n; i++) {
      const b = i * R, gx = wn[b * 2], gz = wn[b * 2 + 1], s = wu[b * 2], x0 = wp[b * 3], z0 = wp[b * 3 + 2], first = !i || s < wu[(b - R) * 2], base = pos.length / 3;
      const n1 = nz(x0 / 3.1, 1, z0 / 3.1), n2 = nz(x0 / 1.05, 5, z0 / 1.05), flow = smooth(0.42, 0.72, nz(x0 / 1.9 + 40, 3, z0 / 1.9) + n2 * 0.12) * smooth(0.6, 1.6, pitAt(floor, x0 + gx * 0.5, z0 + gz * 0.5)), y0 = clamp(2.7 + n1 * 1.5 + n2 * 0.4, 1.7, 3.9) * (1 - flow);
      let D = 0; while (D < 2.7 && rockAt(floor, x0 + gx * (D + 0.25), z0 + gz * (D + 0.25)) > (D + 0.25) * 0.78) D += 0.25; D = Math.max(0.5, Math.min(D, 1.7 + n1 * 1.6 + flow * 0.6) * 0.92);
      const top = ceilingAt(floor, x0 + gx * D, z0 + gz * D) + 0.6 + 1.7 * smooth(1.4, 0.35, D), q0 = Math.min(R - 3, Math.max(0, Math.floor(y0 / 4.2 * (R - 3)))), px = wp[(b + q0) * 3], pz = wp[(b + q0) * 3 + 2]; let len = 0, lx = 0, ly = 0, mid = null;
      for (let k = 0; k <= K; k++) {
        const t = k / K, th = Math.pow(t, 0.9) * 1.5708, fold = Math.sin(s * 2.3 + n1 * 5) * 0.5 + Math.sin(s * 5.3 + n2 * 4) * 0.28, belly = Math.sin(t * Math.PI), X = D * (1 - Math.cos(th)) + belly * (0.12 + 0.34 * Math.max(0, n1) + fold * 0.15) - (k ? 0 : 0.1) + flow * (0.16 + 0.22 * belly + 0.1 * fold * (1 - t)), y = y0 + (top - y0) * Math.pow(Math.sin(th), 0.9) + (k ? 0 : -0.1);
        if (k) len += Math.hypot(X - lx, y - ly); lx = X; ly = y; const f = 1 - t * 0.0; const wx = x0 + (px - x0) * (1 - t) * f, wz = z0 + (pz - z0) * (1 - t) * f; pos.push(wx + gx * X, y, wz + gz * X); uv.push(s, y0 + len); col.push(gx * 0.5 + 0.5, gz * 0.5 + 0.5, flow); if (k === Math.round(K * 0.45)) mid = [wx + gx * X, y, wz + gz * X];
      }
      if (!first) { for (let k = 0; k < K; k++) { const a = base - K - 1 + k, c = base + k; idx.push(a, a + 1, c, c, a + 1, c + 1); } since += s - wu[(b - R) * 2]; } else since = 0;
      // icicles in families: nothing for metres, then a great one with its young round it
      if (group > 0 && since > 0.42) { group--; since = 0; hang[r() < 0.55 ? 0 : 1].push({ x: mid[0] - gx * r() * 0.3, y: mid[1] + 0.22, z: mid[2] - gz * r() * 0.3, rot: r() * TAU, s: 0.8 + r() * 0.5, sy: 0.7 + r() * 0.7 }); }
      else if (!group && since > 2.6 && nz(x0 / 4, 8, z0 / 4) > -0.15) { group = 2 + Math.floor(r() * 4); since = 0; if (r() < 0.62 && mid[1] > 3.6) hang[2].push({ x: mid[0], y: mid[1] + 0.3, z: mid[2], rot: r() * TAU, s: 0.8 + r() * 0.35, sy: clamp((mid[1] - 2.0) / 3.2, 0.5, 1.15) }); }
    }
    ground.push(ctx.mesh(pos, idx, col, { uv: [uv, 2] }, ctx.material({ key: 'favault', uniforms: uni(ctx), pars: PARS + 'varying vec2 vIceUv; varying vec2 vCaveN;', vertex: 'vIceUv = uv; vCaveN = color.rg * 2.0 - 1.0;', emissive: NEAR + WALL(true) }, { side: THREE.DoubleSide }), { receive: false, name: 'vault', chunk: 44 }));
    ground.push(...I('icicles', P.fringe(181, 0.8), m.roof, hang[0], NC), ...I('icicles', P.hanging(182, 1.15, 4), m.roof, hang[1], NC), ...I('icicle_great', P.hanging(183, 3.2, 7), m.roof, hang[2], NC));
  }
  // ---- the lip of the chasm
  const lips = []; if (floor.pitKind) along(k => Math.min(-floor.pit[k], floor.rock[k]), low ? 1.8 : 0.95, (x, z) => { if (ctx.noise(x / 2.2, 6, z / 2.2) < -0.15 || pitAt(floor, x, z) < -0.6 || floor.bridges.some(b => segDist2(x, z, b) < b.w / 2 + 0.3)) return; const [gx, gz] = gradient(floor, floor.pit, x, z, 0.6); lips.push({ x: x - gx * 0.04, y: -0.09, z: z - gz * 0.04, rot: Math.atan2(gx, gz), s: 1, sy: 0.7 + r() * 1.3 }); });
  I('lip', P.fringe(184, 0.95), m.roof, lips, { cast: false, chunk: 48 });
  { // the bank: a ribbon of snow that hides the seam between wall and floor
    const o = ctx.fill(k => floor.rock[k]), pos = [], idx = [], col = [], rows = [[-0.35, 1.1], [0.05, 1], [0.32, 0.62], [0.62, 0.2], [1.0, -0.06]], S = new THREE.Color(P.INK.snow);
    for (const run of ctx.runs(o)) { const n = run.v.length, base = pos.length / 3; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n] * 2, x = o.pos[v], z = o.pos[v + 1], [gx, gz] = gradient(floor, floor.rock, x, z, 0.7), q = clamp(ctx.noise(x / 2.7, 9, z / 2.7) * 0.6 + ctx.noise(x / 1.1, 4, z / 1.1) * 0.25 + 0.45, 0, 1), H = (0.08 + 0.55 * q * q) * clamp((pitAt(floor, x + gx, z + gz) - 0.2) / 1.2, 0, 1); for (const [d, h] of rows) { pos.push(x + gx * d * (0.7 + q * 0.7), h * H - (d >= 1 ? 0.02 : 0), z + gz * d * (0.7 + q * 0.7)); col.push(S.r, S.g, S.b); } if (i && pitAt(floor, x + gx * 0.4, z + gz * 0.4) > 0.05) for (let k = 0; k < 4; k++) { const a = base + (i - 1) * 5 + k, b = base + i * 5 + k; idx.push(a, a + 1, b, b, a + 1, b + 1); } } }
    ctx.mesh(pos, idx, col, null, ctx.material({ key: 'fabank', uniforms: uni(ctx), pars: PARS, emissive: PROP() + ' diffuseColor.a = smoothstep(0.0, 0.09, vCave.y);' }, { side: THREE.DoubleSide, transparent: true }), { name: 'snowbank' });
  }
  // ---- on the glacier's back, over the shop: what was too tall to be buried, and what was carried up
  { const it = [[], [], []]; for (let t = 0, got = []; t < 9000 && got.length < (low ? 26 : 60); t++) { const k = Math.floor(r() * floor.w * floor.h), v = floor.rock[k]; if (v > -1.7 || v < -3.8) continue; const x = floor.ox + (k % floor.w) * 0.5, z = floor.oz + Math.floor(k / floor.w) * 0.5; if (got.some(q => Math.hypot(q[0] - x, q[1] - z) < 5.2)) continue; got.push([x, z]); const w = r(); it[w < 0.27 ? 0 : w < 0.6 ? 1 : 2].push({ x, z, rot: Math.PI / 4 + (r() - 0.5) * 0.9, s: 0.85 + r() * 0.35 }); }
    if (it[0].length) { const g = P.relicSign(); above_.push(...ctx.instances('relic', [part(ctx, g.body, m.relic), part(ctx, g.sign, m.relicSign, NC)], it[0], { cast: false, chunk: 48 })); } above_.push(...I('relic', P.relicShelf(), m.relic, it[1], { cast: false, chunk: 48 }), ...I('relic', P.relicIce(), m.relic, it[2], { cast: false, chunk: 48 })); }
  // ---- the glacier goes on under and beyond all that, to where no camera looks
  { const { w, h, ox, oz, rock } = floor, p = [], ix = [], Y = 0.3, B = 45, quad = (a, b, c, d) => { const o = p.length / 3; p.push(a, Y, b, c, Y, b, a, Y, d, c, Y, d); ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }, x1 = ox + (w - 1) / 2, z1 = oz + (h - 1) / 2;
    for (let j = 0; j < h; j += 2) for (let i = 0, a = -1; i <= w; i++) { const deep = i < w && rock[j * w + i] < -4.2; if (deep && a < 0) a = i; if (!deep && a >= 0) { quad(ox + a / 2 - 0.25, oz + j / 2 - 0.55, ox + i / 2 - 0.25, oz + j / 2 + 0.55); a = -1; } }
    for (const q of [[ox - B, oz - B, x1 + B, oz], [ox - B, z1, x1 + B, z1 + B], [ox - B, oz, ox, z1], [x1, oz, x1 + B, z1]]) quad(...q);
    above_.push(ctx.outer = ctx.mesh(p, ix, new Array(p.length).fill(1), null, ctx.material({ key: 'faouter', uniforms: uni(ctx), pars: PARS + TOP_GLSL, emissive: CAP }), { receive: false, name: 'glacier' })); }
  // ---- the roof. Over each great stalagmite hangs what it grew from; between them small ones, never low over anyone's head
  { const small = [], big = [], twin = []; const over = (p, k, h) => { const y = ceilingAt(floor, p.x, p.z) + 0.5, gap = y - h * p.s - 0.15 - r() * 0.3; if (gap > 0.6) twin.push({ x: p.x, z: p.z, y, rot: r() * TAU, s: p.s * k, sy: gap / 4.4 / (p.s * k) }); };
    for (const p of spires) over(p, 0.8, 2.9); for (const p of giants.flat()) over(p, 1.05, 3.9); for (const p of titans) if (p.s > 0.7) over(p, 1.3, 7.5);
    const step = low ? 2.8 : 2.05; for (let z = floor.oz + 1; z < floor.oz + floor.h / 2 - 1; z += step) for (let x = floor.ox + 1; x < floor.ox + floor.w / 2 - 1; x += step) { const X = x + (r() - 0.5) * step, Z = z + (r() - 0.5) * step, d = rockAt(floor, X, Z), n = ctx.noise(X / 5, 3, Z / 5); if (d < 1.6 || n < 0.02 || r() < 0.3) continue; const y = ceilingAt(floor, X, Z), room = y - 3.1, B = room > 3 && r() < 0.3, h = B ? 4.4 : 1.9, sy = clamp(room / h, 0.3, 1.25) * (0.6 + r() * 0.45); (B ? big : small).push({ x: X, z: Z, y: y + 0.45, rot: r() * TAU, s: 0.8 + r() * 0.5, sy }); }
    sky.push(...I('columntop', P.columnTop(), m.roof, cols.flat().map(p => ({ ...p, y: 4.05, sy: Math.max(1, (ceilingAt(floor, p.x, p.z) - 3.6) / 1.5 / p.s) })), NC), ...I('stalactite', P.hanging(191, 1.9, 5), m.roof, small, NC), ...I('stalactite_big', P.hanging(195, 4.4, 7), m.roof, [...big, ...twin], NC)); }

  // ---- light through the roof
  const spots = shafts(floor); ctx.spots.value.forEach((v, i) => { const s = spots[i]; if (s) v.set(s.x, s.z, AURORA.indexOf(s.color), 6.5 * s.s); else v.set(0, 0, 0, 0); });
  const ray = own(ctx, (() => { const g = new THREE.BufferGeometry(), p = [], uv = [], ix = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI, c = Math.cos(a), s = Math.sin(a), o = p.length / 3; for (const [x, y, U0, V0] of [[-1.5, 0, 0, 0], [1.5, 0, 1, 0], [-0.35, 1, 0, 1], [0.35, 1, 1, 1]]) { p.push(c * x, y, s * x); uv.push(U0, V0); } ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; })());
  const add = (vs, fs, un = {}) => ctx.keep(new THREE.ShaderMaterial({ uniforms: { uTimeC: ctx.U.uTimeC, uCut: ctx.U.uCut, uHero: ctx.U.uHero, ...un }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const N1 = 'float hs(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }';
  // the shafts, and the dust of snow that turns in them
  const rayMat = add('varying vec2 vU; varying vec3 vC; varying vec2 vS; void main() { vU = uv; vC = instanceColor; vS = vec2(instanceMatrix[3].x + position.x * 3.0, instanceMatrix[1].y); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    `uniform float uTimeC, uCut; varying vec2 vU; varying vec3 vC; varying vec2 vS; ${N1} void main() { float s = smoothstep(0.0, 0.5, vU.x) * smoothstep(1.0, 0.5, vU.x), n = ns(vec2(vU.x * 7.0 + vS.x, uTimeC * 0.18)) * 0.7 + ns(vec2(vU.x * 19.0 - vS.x, uTimeC * 0.3)) * 0.3, dust = 0.0;
      for (int k = 0; k < 2; k++) { float f = float(k); vec2 g = vec2((vU.x - 0.5) * mix(3.0, 0.7, vU.y) + sin(uTimeC * 0.3 + vU.y * 5.0 + f) * 0.15, vU.y * vS.y + uTimeC * (0.16 + 0.07 * f)) * (3.2 + f * 1.7), i = floor(g); float h = hs(i + f * 17.0); dust += step(0.62, h) * smoothstep(0.10, 0.02, length(fract(g) - 0.25 - 0.5 * vec2(fract(h * 37.0), fract(h * 91.0)))) * (0.5 + 0.5 * sin(uTimeC * 2.0 + h * 40.0)); }
      gl_FragColor = vec4(vC * s * ((s * (0.35 + n)) * smoothstep(0.0, 0.35, vU.y) * mix(1.0, smoothstep(0.75, 0.1, vU.y), uCut) * mix(0.20, 0.10, uCut) + dust * smoothstep(0.7, 0.3, vU.y) * 0.75), 1.0); }`);
  { const im = new THREE.InstancedMesh(ray, rayMat, spots.length), M = new THREE.Matrix4(); spots.forEach((s, i) => { const h = ceilingAt(floor, s.x, s.z) + 0.4; im.setMatrixAt(i, M.makeRotationY(i * 1.7).scale(new THREE.Vector3(s.s, h, s.s)).setPosition(s.x, 0, s.z)); im.setColorAt(i, C3.set(s.color)); }); im.renderOrder = 5; im.frustumCulled = false; im.name = 'aurora-shafts'; ctx.add(im); }
  // the lights over the lake: curtains of aurora under the dome, all one mesh
  { const p = [], uv = [], ix = []; for (const [R0, y, h, seed] of [[boss.r * 0.42, 6.4, 4.6, 0.4], [boss.r * 0.58, 7, 4, 2.6], [boss.r * 0.3, 7.6, 3.6, 4.4]]) { const n = 60; for (let i = 0; i <= n; i++) { const t = i / n, a = seed + t * 4.4, R = R0 * (1 + 0.26 * Math.sin(a * 2.3 + seed) + 0.1 * Math.sin(a * 6 + seed * 2)); for (const k of [0, 1]) { p.push(boss.cx + Math.cos(a) * R, y + k * h + Math.sin(a * 3) * 0.6, boss.cz + Math.sin(a) * R); uv.push(t, k); } if (i) { const o = p.length / 3 - 2; ix.push(o - 2, o, o - 1, o - 1, o, o + 1); } } }
    const g = own(ctx, new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const b = new THREE.Mesh(g, add('varying vec2 vU; uniform float uTimeC; void main() { vU = uv; vec3 p = position; p.x += sin(uTimeC * 0.31 + uv.x * 17.0) * 0.5; p.z += cos(uTimeC * 0.27 + uv.x * 13.0) * 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
      `uniform float uTimeC; varying vec2 vU; ${N1} void main() { float n = ns(vec2(vU.x * 46.0 + uTimeC * 0.25, 1.0)) * 0.6 + ns(vec2(vU.x * 130.0 - uTimeC * 0.5, 4.0)) * 0.4, k = ns(vec2(vU.x * 7.0 - uTimeC * 0.12, 9.0)); vec3 c = mix(vec3(0.05, 0.95, 0.55), vec3(0.4, 0.2, 1.0), smoothstep(0.1, 0.9, vU.y + k * 0.3 - 0.1)); gl_FragColor = vec4(c * pow(max(0.0, 1.0 - vU.y), 1.5) * smoothstep(0.0, 0.10, vU.y) * (0.25 + n) * smoothstep(0.2, 0.75, k) * smoothstep(0.0, 0.1, vU.x) * smoothstep(1.0, 0.9, vU.x) * 1.1, 1.0); }`)); b.renderOrder = 5; b.name = 'aurora'; ctx.add(b); ground.push(b); }

  // where the chasm runs up against the rock its side goes on down (the outline of the ground does not reach there)
  if (floor.pitKind) { const o = ctx.fill(k => Math.min(0.35 - floor.pit[k], floor.rock[k])), pos = [], idx = [], rows = low ? 5 : 8;
    for (const run of ctx.runs(o)) { const n = run.v.length; let last = -1; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n] * 2, x = o.pos[v], z = o.pos[v + 1]; if (rockAt(floor, x, z) > 0.12) { last = -1; continue; } const [gx, gz] = gradient(floor, floor.rock, x, z, 0.6), base = pos.length / 3; for (let q = 0; q < rows; q++) { const y = q / (rows - 1), d = 0.12 - y * 0.9 - (q ? ctx.noise(x / 1.6, y * 5, z / 1.6) * 0.45 : 0); pos.push(x + gx * d, 0.25 - y * 15.4, z + gz * d); } if (last >= 0) for (let q = 0; q < rows - 1; q++) { const a = last + q, b = base + q; idx.push(a, b, a + 1, b, b + 1, a + 1); } last = base; } }
    if (idx.length) ctx.mesh(pos, idx, new Array(pos.length).fill(1), null, ctx.parts.pit.material, { name: 'chasm-rock' }); }
  // ---- mist in the chasm: slow sheets of it, and cold air pouring over the lip into them
  if (floor.pitKind) for (const [y, a] of low ? [[-4.5, 0.5]] : [[-3.4, 0.30], [-6.8, 0.6]]) { const f = ctx.fill(k => Math.min(-floor.pit[k] + 0.9, floor.rock[k] + 0.7)), p = []; for (let i = 0; i < f.pos.length; i += 2) p.push(f.pos[i], y, f.pos[i + 1]); const col = new Array(p.length).fill(1); const b = ctx.mesh(p, f.tri, col, null, ctx.material({ key: 'fapitmist' + y, emissive: `{ vec2 q = vCave.xz * 0.22 + ${y.toFixed(1)}; float w = caveNoise(q + uTimeC * 0.05), n = caveNoise(q * 2.1 + w * 1.8 - vec2(uTimeC * 0.07, 0.0)); diffuseColor = vec4(0.03, 0.08, 0.12, smoothstep(0.35, 0.85, n) * ${a.toFixed(2)} * smoothstep(0.5, -0.6, caveField(vCave.xz).g)); roughnessFactor = 1.0; totalEmissiveRadiance = vec3(0.006, 0.055, 0.085); }` }, { transparent: true, depthWrite: false }), { receive: false, name: 'pitmist' }); b.renderOrder = 1; }
  if (floor.pitKind) { const o = ctx.fill(k => Math.min(floor.pit[k], floor.rock[k])), pos = [], uv = [], idx = [], rows = [[1.7, 0.07, 0], [0.7, 0.2, 0.22], [-0.05, 0.16, 0.42], [-0.38, -0.7, 0.62], [-0.5, -2.8, 1]];
    for (const run of ctx.runs(o)) { const n = run.v.length; let last = -1, s = 0; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n] * 2, x = o.pos[v], z = o.pos[v + 1]; if (i) { const w = run.v[(i - 1) % n] * 2; s += Math.hypot(x - o.pos[w], z - o.pos[w + 1]); } if (rockAt(floor, x, z) < 0.35) { last = -1; continue; } const [gx, gz] = gradient(floor, floor.pit, x, z, 0.8), base = pos.length / 3; for (const [d, y, t] of rows) { pos.push(x + gx * d, y, z + gz * d); uv.push(s, t); } if (last >= 0) for (let q = 0; q < rows.length - 1; q++) { const a = last + q, b = base + q; idx.push(a, b, a + 1, b, b + 1, a + 1); } last = base; } }
    if (idx.length) { const b = ctx.mesh(pos, idx, new Array(pos.length).fill(1), { uv: [uv, 2] }, ctx.material({ key: 'faspill', uniforms: uni(ctx), pars: PARS + 'varying vec2 vMu;', vertex: 'vMu = uv;', emissive: '{ float patch_ = smoothstep(0.35, 0.65, caveNoise(vec2(vMu.x * 0.22 + 3.0, uTimeC * 0.05))), n = caveNoise(vec2(vMu.x * 1.3, vMu.y * 3.6 - uTimeC * 0.55)) * 0.6 + caveNoise(vec2(vMu.x * 3.4, vMu.y * 8.0 - uTimeC * 0.9)) * 0.4; vec3 L = caveLight(vec3(vCave.x, 0.4, vCave.z), vec3(0.0, 1.0, 0.0)); diffuseColor.rgb = vec3(0.0); diffuseColor.a = smoothstep(0.0, 0.3, vMu.y) * smoothstep(1.0, 0.45, vMu.y) * patch_ * smoothstep(0.28, 0.72, n) * 0.62; totalEmissiveRadiance = vec3(0.010, 0.050, 0.078) + L * vec3(0.12, 0.17, 0.19); }' }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), { receive: false, name: 'spill' }); b.renderOrder = 3; } }
  // ---- cold air that lies on the ground, for the cameras that stand in it
  { const f = ctx.fill(k => Math.min(floor.rock[k] + 0.3, floor.pit[k] + 0.6), 1), p = []; for (let i = 0; i < f.pos.length; i += 2) p.push(f.pos[i], 0.3, f.pos[i + 1]); const b = ctx.mesh(p, f.tri, new Array(p.length).fill(1), null, ctx.material({ key: 'falow', emissive: '{ vec2 q = vCave.xz * 0.3; float w = caveNoise(q * 0.6 + uTimeC * 0.06), n = caveNoise(q * 1.4 + w * 2.0 + vec2(uTimeC * 0.09, 0.0)) * 0.65 + caveNoise(q * 4.0 - uTimeC * 0.05) * 0.35, far = distance(vCave.xz, cameraPosition.xz); diffuseColor = vec4(0.10, 0.18, 0.26, smoothstep(0.48, 0.92, n) * 0.24 * smoothstep(1.2, 5.0, far) * smoothstep(0.5, 1.4, distance(vCave.xz, uHero.xy))); roughnessFactor = 1.0; totalEmissiveRadiance = vec3(0.002, 0.012, 0.022); }' }, { transparent: true, depthWrite: false }), { receive: false, name: 'lowmist' }); b.renderOrder = 4; ground.push(b); }

  // ---- drips: a drop falls, a ring opens where it lands
  { const at = []; for (let t = 0; t < 900 && at.length < (low ? 24 : 60); t++) { const n = floor.rooms[Math.floor(r() * floor.rooms.length)], a = r() * TAU, d = Math.sqrt(r()) * n.r, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) > 0.7 && pitAt(floor, x, z) > 0.4) at.push([x, z, ceilingAt(floor, x, z) - 1, r() * 9]); }
    const quad = own(ctx, new THREE.PlaneGeometry(1, 1)), ph = own(ctx, new THREE.InstancedBufferGeometry()); ph.index = quad.index; ph.setAttribute('position', quad.attributes.position); ph.setAttribute('uv', quad.attributes.uv); ph.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 4)); ph.instanceCount = at.length;
    const T = 'float t = fract(uTimeC * 0.22 + aD.w);', drop = add(`attribute vec4 aD; uniform float uTimeC; varying vec2 vU; varying float vA; void main() { ${T} float f = clamp(t / 0.16, 0.0, 1.0); vU = uv; vA = step(t, 0.16); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); gl_Position = projectionMatrix * viewMatrix * vec4(vec3(aD.x, aD.z * (1.0 - f * f), aD.y) + r * position.x * 0.03 + vec3(0.0, position.y * 0.34 * (0.3 + f), 0.0), 1.0); }`, 'varying vec2 vU; varying float vA; void main() { gl_FragColor = vec4(vec3(0.35, 0.7, 0.85) * vA * (1.0 - abs(vU.x * 2.0 - 1.0)) * smoothstep(1.0, 0.0, vU.y), 1.0); }');
    const ring = add(`attribute vec4 aD; uniform float uTimeC; varying vec2 vU; varying float vA; void main() { ${T} vU = uv; vA = clamp((t - 0.16) / 0.2, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(aD.x + position.x * 1.1, 0.03, aD.y + position.y * 1.1, 1.0); }`, 'varying vec2 vU; varying float vA; void main() { float d = length(vU - 0.5) * 2.0, w = 1.0 - smoothstep(0.0, 0.09, abs(d - vA * 0.9)); gl_FragColor = vec4(vec3(0.25, 0.6, 0.72) * w * (1.0 - vA) * step(0.001, vA) * 0.7, 1.0); }');
    for (const mt of [drop, ring]) { const o = new THREE.Mesh(ph, mt); o.frustumCulled = false; o.renderOrder = 4; o.name = 'drips'; ctx.add(o); } }
  // ---- now and then an icicle lets go of the roof somewhere near, and breaks on the ground
  const N = 14, bitMat = ctx.material({ key: 'fabit', uniforms: uni(ctx), pars: PARS, emissive: PROP() }), chip = new P.Shape(23); chip.shard({ h: 0.24, r: 0.06 }); const bits = new THREE.InstancedMesh(own(ctx, chip.geometry()), bitMat, N), spear = new THREE.InstancedMesh(own(ctx, P.hanging(197, 1.0, 2)), bitMat, 1); for (const o of [bits, spear]) { o.frustumCulled = false; o.visible = false; o.name = 'falling-icicle'; ctx.add(o); }
  const fall = { t: 3, x: 0, z: 0, y: 0, on: false, v: Array.from({ length: N }, () => [0, 0, 0, 0, 0]) }, F4 = new THREE.Matrix4(), FE = new THREE.Euler(), FQ = new THREE.Quaternion(), FV = new THREE.Vector3(), FS = new THREE.Vector3();
  const drop = (dt, hero) => {
    fall.t += dt; if (!fall.on) { if (fall.t < 5 || !hero) return; const a = r() * TAU, d = 3 + r() * 5, x = hero.x + Math.cos(a) * d, z = hero.z + Math.sin(a) * d; fall.t = 4; if (rockAt(floor, x, z) < 1 || pitAt(floor, x, z) < 0.8) return; Object.assign(fall, { on: true, t: 0, x, z, y: ceilingAt(floor, x, z) }); for (const v of fall.v) { const b = r() * TAU, k = 0.7 + r() * 2; v[0] = Math.cos(b) * k; v[1] = 1.4 + r() * 2.6; v[2] = Math.sin(b) * k; v[3] = r() * 9; v[4] = 0.5 + r() * 0.9; } }
    const T = Math.sqrt(2 * fall.y / 11), t = fall.t - T; spear.visible = t < 0; bits.visible = t >= 0;
    if (t < 0) { spear.setMatrixAt(0, F4.makeTranslation(fall.x, 1 + fall.y - 5.5 * fall.t * fall.t, fall.z)); spear.instanceMatrix.needsUpdate = true; return; }
    fall.v.forEach((v, i) => { const h = Math.max(0.03, 0.1 + v[1] * t - 5 * t * t), k = Math.min(t, (v[1] + Math.sqrt(v[1] * v[1] + 2)) / 10); bits.setMatrixAt(i, F4.compose(FV.set(fall.x + v[0] * k, h, fall.z + v[2] * k), FQ.setFromEuler(FE.set(v[3] + k * 9, v[3] * 2, 1.4 + k * 7)), FS.setScalar(v[4] * smooth(5, 3.4, t)))); }); bits.instanceMatrix.needsUpdate = true;
    if (t > 5) { fall.on = false; fall.t = -4 - r() * 7; bits.visible = false; }
  };

  // ---- what the rock hides is not drawn: rays through the field mark the ground one can see, in squares of 4 m
  const TW = Math.ceil(floor.w / 8) + 2, TH = Math.ceil(floor.h / 8) + 2, seen = new Uint8Array(TW * TH), inView = new Uint8Array(TW * TH), tile = (x, z) => clamp(Math.floor((z - floor.oz) / 4) + 1, 0, TH - 1) * TW + clamp(Math.floor((x - floor.ox) / 4) + 1, 0, TW - 1), M0 = new THREE.Matrix4();
  const hid = []; for (const o of ctx.made) { const s = new Set(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M0); s.add(tile(M0.elements[12], M0.elements[14])); } hid.push([o, [...s]]); }
  for (const m of [ctx.parts.floor, ctx.parts.wall, ctx.parts.ceiling, ctx.parts.pit, ...ground]) for (const o of m?.chunks || []) { const s = new Set(), p = o.geometry.attributes.position, ix = o.geometry.index.array; for (let i = 0; i < ix.length; i += 3) s.add(tile(p.getX(ix[i]), p.getZ(ix[i]))); hid.push([o, [...s]]); }
  const cast = (x, z) => { for (let i = 0; i < 144; i++) { const a = i / 144 * TAU, c = Math.cos(a), s = Math.sin(a); for (let t = 0; t < 52;) { const X = x + c * t, Z = z + s * t, d = rockAt(floor, X, Z); const k = tile(X, Z); for (const n of [k, k - 1, k + 1, k - TW, k + TW, k - TW - 1, k - TW + 1, k + TW - 1, k + TW + 1]) if (n >= 0 && n < seen.length) seen[n] = 1; if (d < -0.4) break; t += clamp(d, 0.4, 2.5); } } }; let look = 9, lastAbove = null, sx = 1e9, sz = 1e9;
  const small = ctx.made.filter(o => o.boundingSphere), cabs = floor.props.filter(p => p.name === 'cabinet').map(p => ({ x: p.x + Math.sin(p.rot) * 0.75, z: p.z + Math.cos(p.rot) * 0.75, h: (v => v - Math.floor(v))(p.x * 0.37 + p.z * 0.73), d: 0 })), near = /icicles|lip|rubble|boxes|drift|stalactite$|gate/;
  // ---- what the clear bridge remembers of your feet: [x, z, how much is left, how far it has spread]
  const trail = ctx.trail?.value; let lx = 1e9, lz = 1e9, head = 1;
  return {
    update(dt, { hero, above, time, camera }) {
      if (hero) for (const o of small) o.visible = Math.hypot(o.boundingSphere.center.x - hero.x, o.boundingSphere.center.z - hero.z) - o.boundingSphere.radius < (above ? 24 : near.test(o.name) ? 20 : 36);      // the haze has the rest
      if (above) for (const o of ground) o.visible = false; else for (const o of ground) if (!o.boundingSphere) o.visible = true; ctx.parts.cap.visible = above || ctx.U.uCut.value > 0.02; if (above) for (const o of sky) o.visible = false; else for (const o of above_) o.visible = false; ctx.outer.visible = above;
      if (hero && cabs.length) { for (const c of cabs) c.d = Math.hypot(c.x - hero.x, c.z - hero.z); cabs.sort((a, b) => a.d - b.d); u.uCab.value.forEach((v, i) => { const c = cabs[i]; if (c) v.set(c.x, c.z, tube(time || 0, c.h) * 0.55 * smooth(22, 14, c.d), 0); }); }
      drop(dt, hero);
      look += dt; if (!above && hero && (look > 0.15 || lastAbove !== above || Math.hypot(hero.x - sx, hero.z - sz) > 1)) { look = 0; sx = hero.x; sz = hero.z; seen.fill(0); cast(hero.x, hero.z); const e = camera.matrixWorld.elements; if (rockAt(floor, e[12], e[14]) > 0) cast(e[12], e[14]); } lastAbove = above;
      if (!above && hero) { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / l, fz = -e[10] / l, wide = l < 0.75 ? 9 : 1.15 * Math.tan((camera.fov || 60) * Math.PI / 360) * (camera.aspect || 1.8);      // of those squares, the ones before the camera (with 6 m to spare, for the shadows)
        for (let k = 0; k < seen.length; k++) { if (!seen[k]) { inView[k] = 0; continue; } const x = floor.ox + (k % TW - 0.5) * 4 - e[12], z = floor.oz + (Math.floor(k / TW) - 0.5) * 4 - e[14], f = x * fx + z * fz; inView[k] = f > -6 && Math.abs(x * fz - z * fx) < Math.max(f, 0) * wide + 7 ? 1 : 0; } }
      for (const [o, at] of hid) { if (above) { if (!o.isInstancedMesh) o.visible = true; } else if (hero) { const v = at.some(k => inView[k]); if (o.isInstancedMesh) { if (!v) o.visible = false; } else { const c = o.geometry.boundingSphere; o.visible = v && Math.hypot(c.center.x - hero.x, c.center.z - hero.z) - c.radius < 54; } } }
      if (!trail || !hero) return; const h = trail[0]; h.set(hero.x, hero.z, 1, 1 + 0.06 * Math.sin(ctx.U.uTimeC.value * 2));
      for (let i = 1; i < TRAIL; i++) { const s = trail[i]; if (s.z > 0) { s.z = Math.max(0, s.z - dt * 0.34); s.w = Math.min(1.15, s.w + dt * 0.7); } }
      if (Math.hypot(hero.x - lx, hero.z - lz) > 0.75) { trail[head].set(hero.x, hero.z, 0.95, 0.7); head = head % (TRAIL - 1) + 1; lx = hero.x; lz = hero.z; }
    },
    dispose() { ctx.U.uLow.value = kerb; },
  };
}
const segDist2 = (x, z, { a, b }) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };

// curtains and buttresses: folds that run up and down, a waist, a lip that hangs over
const fold = (x, z) => Math.sin(x * 2.1 + Math.sin(z * 0.9) * 1.7) * 0.5 + Math.sin(z * 2.4 + Math.sin(x * 1.1) * 1.4) * 0.5, slow = (x, z) => Math.sin(x * 0.63 + 1.3) * Math.sin(z * 0.71 + 0.4);
const profile = (x, y, z) => { const k = Math.sin(Math.min(1, y * 1.08 + 0.05) * Math.PI); return -0.05 - k * (0.42 + 0.3 * slow(x, z)) + fold(x + y * 0.5, z) * (0.06 + 0.2 * k) + (y > 0.85 ? 0.14 : 0) + (y < 0.08 ? 0.05 : 0); };
const spotU = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) };
export default {
  look: {
    theme: { hemi: ['#5f8ad0', '#12294e', 0.36], key: ['#a8ccff', 0.5], sunEl: 60, exposure: 1.0, sat: 1.12, contrast: 1.08, vignette: 0.34, bloom: 0.6, bg: '#02050c', fog: '#04101f', fogTop: 0.5, fogNear: 10, fogFar: 48 },
    hero: ['#ffe0b8', 3.6],
    light: { shafts: false, power: 3.4, reach: 8, ambient: '#050d1c', bounceColor: '#7fa6d8', real: 16, realReach: 10, rim: ['#d4ecff', 2.4] },
    portal: '#4fd8f0', door: '#ffb870',
  },
  surfaces: {
    floor: { surface: 'snow', color: '#ffffff', material: ctx => { ctx.spots = spotU; const put = ctx.instances; ctx.made = []; Object.defineProperty(ctx, 'instances', { configurable: true, get: () => put, set: f => Object.defineProperty(ctx, 'instances', { value: (n, q, its, op) => { const o = f(n, q, ctx.low && /^(icicles|lip|stalactite)$/.test(n) ? its.filter((_, i) => i % 2) : its, { ...op, ...(ctx.low && !/giant|titan|throne|monolith|column$/.test(n) ? { cast: false } : null), chunk: /cabinet|chest|lamp|boxes|rubble|drift/.test(n) ? Infinity : Math.max(op?.chunk || 0, 72) }); ctx.made.push(...o); return o; } }) }); return ctx.material({ surface: 'srfw_snow', key: 'fafloor', uniforms: { ...uni(ctx), uSpot: spotU }, pars: PARS + GAP, fragment: 'vec3 cf = caveField(vCave.xz); diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(-0.1, 1.5, cf.r)) * mix(0.6, 1.0, smoothstep(0.0, 0.7, cf.g));', emissive: FLOOR }); } },
    wall: { color: '#59636c', skirt: 0, profile, material: ctx => ctx.material({ cut: true, key: 'fawall', uniforms: uni(ctx), pars: PARS + 'varying vec2 vIceUv;', vertex: 'vIceUv = uv; transformed.xz -= aN * 0.9 * smoothstep(3.0, 4.3, position.y) * (1.0 - uCut);', emissive: WALL(false) }, { side: THREE.DoubleSide }) },
    cap: { color: '#ffffff', dark: '#ffffff', rough: 1.0, material: ctx => ctx.material({ cut: true, key: 'facap', uniforms: uni(ctx), pars: PARS + TOP_GLSL, vertex: CAPV, emissive: CAP }) },
    ceiling: { color: '#ffffff', material: ctx => ctx.material({ key: 'faceil', uniforms: { ...uni(ctx), uSpot: spotU }, pars: PARS + 'uniform vec4 uSpot[16];', vertex: 'transformed.y += 1.7 * smoothstep(1.4, 0.35, caveField(position.xz).r);', emissive: CEIL }) },
    pit: { depth: 15, top: '#ffffff', deep: '#ffffff', mist: false, material: ctx => ctx.material({ key: 'fapit', uniforms: uni(ctx), pars: PARS, emissive: PIT }, { side: THREE.DoubleSide }), fluid: ctx => ctx.material({ key: 'fadeep', uniforms: uni(ctx), pars: PARS, emissive: DEEP }, { vertexColors: false }) },
  },
  models, bridge, build, door,
  extraLights: (floor, r) => {
    const out = shafts(floor).map(s => ({ x: s.x, z: s.z, y: 5, color: s.color, power: s.room.type === 'boss' ? 1.0 : 0.85, reach: s.room.type === 'boss' ? 11 : 7, steady: true, seed: s.x }));
    out.push(...glows(floor, r));
    const front = (p, d, y, color, power, reach, steady) => out.push({ x: p.x + Math.sin(p.rot) * d, z: p.z + Math.cos(p.rot) * d, y, nx: 0, nz: 0, color, power, reach, steady, seed: p.v });
    for (const p of floor.props) { if (p.name === 'cabinet') front(p, 0.9, 1.4, '#4d8fae', 0.5, 5); if (p.name === 'throne') front(p, 2.4, 2.6, '#6fdcf4', 1.7, 10, true); if (p.name === 'coldstore') front(p, 0.7, 2.6, '#ffa850', 2.6, 8); if (p.name === 'monolith') front(p, 1.9, 1.8, '#2cc8dc', 1.5, 7, true); if (p.name === 'snowman') front(p, 1, 2, '#ffae58', 1.6, 6, true); if (p.name === 'falls') front(p, 1.2, 0.5, '#2cc0ec', 1.5, 9, true); if (p.name === 'titan' && p.s > 0.7) front(p, 1.6, 0.8, '#1fb8cc', 0.8, 5, true); }
    for (const b of floor.bridges) if (b.kind === 'solid') for (const q of [b.a, b.b]) out.push({ x: q[0], z: q[1], y: 1, color: '#ff9c48', power: 1.3, reach: 6, steady: true, seed: q[0] });
    return out;
  },
};
