// How the Root Cellar looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
// A brick cellar full of candles and pickle jars that is being eaten by a root. One number does it all: wildAt (0 = the
// cellar as it was built, 1 = nothing but root), painted into a small texture the walls, ground and ceiling read, and
// asked by everything that grows here. Shapes: root_cellar-kit.js. Props: root_cellar-models.js.
import * as THREE from 'three';
import { sample, rockAt, pitAt, ceilingAt, gradient } from '../cave.js';
import { rng } from '../rng.js';
import { wildAt } from './root_cellar.js';
import { Build, skin, propMaterial, eyeMaterial, tile, uWild, WILD } from './root_cellar-kit.js';
import { MODELS, ROOT, ROOTPALE, EARTH, DARKOAK, OAK, STONE, BRINE, IRON, rootTo, hung, jar, candle, bottle, pickle } from './root_cellar-models.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BAY = 4.2;                                 // from pier to pier along a brick wall
const L = {}, layers = () => { for (const n of ['pave_cobble', 'gnd_soil', 'gnd_earth', 'brick', 'stone_block', 'stone_rubble', 'bark']) { const t = tile(n); L[n] = [t.layer.toFixed(1), t.size.map(v => (1 / v).toFixed(4)).join(', ')]; } return L; };
const T = (n, uv) => `tC(${L[n][0]}, (${uv}) * vec2(${L[n][1]}))`, N = (n, uv) => `tN(${L[n][0]}, (${uv}) * vec2(${L[n][1]}))`;

// ------------------------------------------------------------------ what is where (made first: the walls ask for it)
let W = null;                                     // { floor, wild(x, z), spots: spilled brine }
function survey(floor) {
  const step = 4, w = Math.ceil(floor.w / step), h = Math.ceil(floor.h / step), d = new Uint8Array(w * h * 4), g = new Float32Array(w * h), mx = floor.w * floor.cell / w, mz = floor.h * floor.cell / h, x0 = floor.ox - floor.cell / 2, z0 = floor.oz - floor.cell / 2;
  const wet = floor.props.filter(p => p.name === 'vat' || p.name === 'brokenjar').map(p => { const f = p.name === 'vat' ? 2.6 : 0; return [p.x + Math.sin(p.rot) * f, p.z + Math.cos(p.rot) * f, p.name === 'vat' ? 4.4 : 1.7]; });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) * mx, z = z0 + (j + 0.5) * mz, k = j * w + i; g[k] = wildAt(floor, x, z); let s = 0; for (const [X, Z, R] of wet) s = Math.max(s, 1 - Math.hypot(x - X, z - Z) / R); d[k * 4] = Math.round(g[k] * 255); d[k * 4 + 1] = Math.round(clamp(s, 0, 1) * 255); d[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; uWild.value?.dispose(); uWild.value = t;
  W = { floor, wild: (x, z) => { const u = clamp((x - x0) / mx - 0.5, 0, w - 1.001), v = clamp((z - z0) / mz - 0.5, 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i; return lerp(lerp(g[k], g[k + 1], a), lerp(g[k + w], g[k + w + 1], a), b); }, noise: null };
}
// How the wall stands: piers and shallow arches where the brick holds, bulging and leaning earth where it does not.
const lumpy = (x, y, z) => Math.sin(x * 0.83 + z * 0.51 + y * 1.7) * 0.5 + Math.sin(x * 0.37 - z * 0.94 + y * 0.9 + 2) * 0.5, fine = (x, y, z) => Math.sin(x * 2.3 + y * 3.1 + Math.sin(z * 1.9) * 1.3) * Math.sin(z * 2.1 - y * 2.2);
function wallOut(x, y, z, along) {
  const w = sm(0.3, 0.52, W.wild(x, z)), u = Math.abs(((along + BAY * 1.5) % BAY + BAY) % BAY - BAY / 2), top = y * 4.2, arch = top < 1.9 ? 1.6 - u : 1.6 - Math.hypot(u, top - 1.9);
  const brick = (y > 0.92 ? 0.14 : 0) + (y < 0.06 ? 0.07 : 0) - 0.24 * sm(-0.05, 0.25, arch), earth = lumpy(x, y * 2, z) * 0.42 + fine(x, y * 3, z) * 0.15 - 0.1 + 0.55 * y * y - 0.22 * Math.sin(y * 3.1) + 0.25 * (1 - sm(0, 0.2, y));
  return lerp(brick, Math.max(-0.7, Math.min(0.75, earth)), w);
}

// ------------------------------------------------------------------ the big surfaces
function floorMaterial(ctx) {
  layers();
  const boss = ctx.floor.rooms.at(-1);
  return skin(ctx, { key: 'floor', uniforms: { uBoss: { value: new THREE.Vector4(boss.cx, boss.cz, boss.r * 0.7, 0) } }, pars: 'uniform vec4 uBoss;', body: /* glsl */`
    vec2 p = vCave.xz; vec3 cf = caveField(p); vec2 wl = wildAt(p); float n1 = caveNoise(p * 0.42), n2 = caveNoise(p * 1.7 + 9.0), n3 = caveNoise(p * 5.3);
    vec2 pr = mat2(0.8, -0.6, 0.6, 0.8) * p; vec4 cob = ${T('pave_cobble', 'pr')}, cobN = ${N('pave_cobble', 'pr')}, soil = ${T('gnd_soil', 'p')}, soilN = ${N('gnd_soil', 'p')}, ea = ${T('gnd_earth', 'p')}, eaN = ${N('gnd_earth', 'p')};
    float lum = dot(cob.rgb, vec3(0.33));
    float k = smoothstep(0.30, 0.66, wl.r * 1.12 + (n1 - 0.5) * 0.62 + (n2 - 0.5) * 0.22 + 0.16 * smoothstep(0.9, 0.0, cf.r) + (0.5 - cobN.w) * 0.35 - (lum - 1.0) * 0.12);
    vec3 cc = cob.rgb * mix(vec3(0.115, 0.083, 0.062), vec3(0.185, 0.125, 0.082), n1) * (0.8 + 0.4 * n2);
    vec3 ec = mix(soil.rgb, ea.rgb, smoothstep(0.35, 0.65, n2)) * mix(vec3(0.062, 0.040, 0.027), vec3(0.118, 0.072, 0.045), n1 * 0.7 + n3 * 0.3);
    ec = mix(ec, ec * vec3(0.72, 1.02, 0.5) * 1.1, smoothstep(0.55, 0.8, caveNoise(p * 0.7 + 31.0)) * 0.55);
    float grit = smoothstep(1.3, 0.1, cf.r + (n2 - 0.5) * 0.8) * (1.0 - k);                                          // dust and straw gather by the walls
    diffuseColor.rgb = mix(mix(cc, ec * 1.15, grit * 0.65), ec, k); gB = mix(cobN.xy, mix(soilN.xy, eaN.xy, 0.5), max(k, grit * 0.5)); gU = p; gH = mix(cobN.w, soilN.w, k); gR = mix(cobN.z * 0.8, 0.95, k);
    vec2 bp = p - uBoss.xy; float bd = length(bp) + (caveNoise(p * 0.5) - 0.5) * 1.3, ring = smoothstep(uBoss.z + 0.25, uBoss.z - 0.35, bd + (n3 - 0.5) * 0.8);                       // the throne hall stands on the root's own heartwood
    if (ring > 0.0) { float ba = atan(bp.y, bp.x), rg = bd * 0.95 + (caveNoise(p * 0.33) - 0.5) * 1.5 + (caveNoise(vec2(ba * 3.0, bd * 0.4)) - 0.5) * 0.45, w1 = abs(fract(rg) - 0.5) * 2.0, sp = floor((ba + 3.1416) / 6.2832 * 17.0), sf = abs(fract((ba + 3.1416) / 6.2832 * 17.0 + (caveNoise(vec2(bd * 0.9, 3.0)) - 0.5) * 0.5) - 0.5), hs = caveHash(vec2(sp, 3.0));
      vec4 bk = ${T('bark', 'vec2(bd * 1.2, ba * 5.0)')}; vec3 wood = mix(vec3(0.118, 0.070, 0.040), vec3(0.215, 0.132, 0.072), smoothstep(0.0, 0.55, w1) * (0.7 + 0.3 * smoothstep(0.25, 0.7, abs(fract(rg * 4.0) - 0.5) * 2.0))) * (0.75 + 0.25 * bk.r) * (0.75 + 0.5 * caveNoise(vec2(floor(rg) * 3.7, ba * 1.5))); float ck = smoothstep(0.022 + 0.03 / max(bd, 0.6), 0.0, sf) * smoothstep(uBoss.z * (0.15 + 0.5 * hs), uBoss.z * (0.3 + 0.6 * hs), bd);
      wood *= 1.0 - 0.75 * ck; diffuseColor.rgb = mix(diffuseColor.rgb, wood, ring); gB = mix(gB, vec2(0.0), ring * 0.75); gR = mix(gR, 0.55, ring); gH = mix(gH, 1.0, ring); gE += vec3(0.34, 0.46, 0.04) * ck * ring * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTimeC * 0.9 - bd * 0.8 + hs * 3.0), 2.0)); }
    float mud = smoothstep(-0.25, 0.35, cf.b + (n2 - 0.5) * 0.7), pool = smoothstep(0.35, 0.8, cf.b + (n1 - 0.5) * 1.4 + (n3 - 0.5) * 0.25) * mud; mud *= 1.0 - ring; pool *= 1.0 - ring;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.58, 0.48), mud); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.052, 0.028), vec3(0.050, 0.032, 0.019), n3), pool * 0.85); gR = mix(gR, 0.42, mud); gR = mix(gR, 0.07, pool); gH = mix(gH, 1.0, pool);
    gB = mix(gB, vec2(sin(p.x * 3.0 + uTimeC * 0.8 + n2 * 6.0), cos(p.y * 3.4 - uTimeC * 0.7 + n2 * 5.0)) * 0.035, pool);
    float slick = max(wl.g * 1.25 - (n2 - 0.3) * 0.7, smoothstep(0.8, 0.0, cf.g + (n2 - 0.5) * 0.7) * 0.55); slick = smoothstep(0.12, 0.3, slick) * step(cf.g, 40.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.7, 0.18), slick * 0.8); gR = mix(gR, 0.12, slick * 0.9); gE += vec3(0.16, 0.23, 0.015) * slick * (0.45 + 0.55 * caveNoise(p * 2.2 + uTimeC * 0.25)) * smoothstep(0.0, 0.7, max(wl.g, 0.45 * smoothstep(0.9, 0.0, cf.g)));
    diffuseColor.rgb *= mix(0.35, 1.0, smoothstep(-0.1, 1.3, cf.r)) * mix(0.55, 1.0, smoothstep(0.0, 0.35, cf.g));
    ` });
}
// Coursed brick with blind arches, that has fallen away brick by brick to show the earth behind.
function wallMaterial(ctx) {
  layers();
  return skin(ctx, { key: 'wall', cut: true, pars: 'varying vec2 vW;', vertex: 'vW = uv;', body: /* glsl */`
    vec2 q = vW; vec2 wl = wildAt(vCave.xz - vCaveN * 0.2); float al = q.x, y = q.y;
    float u = mod(al + ${(BAY / 2).toFixed(2)}, ${BAY.toFixed(2)}) - ${(BAY / 2).toFixed(2)}, bay = floor((al + ${(BAY / 2).toFixed(2)}) / ${BAY.toFixed(2)});
    float d = y < 1.9 ? abs(u) - 1.55 : length(vec2(u, y - 1.9)) - 1.55, ring = step(0.0, d) * step(d, 0.3) * step(1.9, y), band = step(3.86, y);
    vec2 uvB = vec2(al, -y); float an = atan(u, y - 1.9) * 1.7; if (ring > 0.5) uvB = vec2(d + 0.02, an); 
    vec2 cell = ring > 0.5 ? vec2(floor(an / 0.15), 7.0) : vec2(floor(al / 0.25 + step(0.5, fract(y / 0.3)) * 0.5), floor(y / 0.15)); float hb = caveHash(cell + bay * 3.7), n1 = caveNoise(vec2(al * 0.45, y * 0.6) + 3.0), n2 = caveNoise(vec2(al, y) * 1.6);
    float gone = wl.r * 1.55 - 0.42 + (n1 - 0.5) * 1.05 + (hb - 0.5) * 0.16 + (y < 0.5 ? -0.1 : 0.0) - ring * 0.10, e = smoothstep(-0.015, 0.015, gone), lip = smoothstep(-0.12, 0.0, gone) * (1.0 - e), under = smoothstep(0.16, 0.0, gone) * e;
    vec4 b = tC(${L.brick[0]}, uvB * vec2(${L.brick[1]})), bn = tN(${L.brick[0]}, uvB * vec2(${L.brick[1]})), st = ${T('stone_block', 'vec2(al, -y)')}, sn = ${N('stone_block', 'vec2(al, -y)')};
    vec3 bc = b.rgb * mix(vec3(0.215, 0.105, 0.068), vec3(0.34, 0.185, 0.112), hb) * mix(0.75, 1.15, n1); if (ring > 0.5) bc *= 1.18;
    if (d < 0.0 && band < 0.5) { bc = mix(bc * 0.62, st.rgb * vec3(0.15, 0.115, 0.088), 0.0) * mix(0.42, 1.0, smoothstep(0.0, 0.55, -d)); }
    if (band > 0.5) { bc = st.rgb * vec3(0.22, 0.165, 0.12); bn = sn; }
    float lime = smoothstep(0.62, 0.85, caveNoise(vec2(al * 0.8, y * 0.35) + 17.0)) * 0.45; bc = mix(bc, vec3(0.36, 0.31, 0.24) * (0.6 + 0.4 * b.rgb), lime * (1.0 - ring));
    vec2 uvE = vec2(al, -y) + (n2 - 0.5) * 0.12; vec4 so = ${T('gnd_soil', 'uvE')}, son = ${N('gnd_soil', 'uvE')}, ea = ${T('gnd_earth', 'uvE.yx')}, ean = ${N('gnd_earth', 'uvE.yx')};
    float strat = caveNoise(vec2(al * 0.25, y * 2.1 + n1)); vec3 ec = mix(so.rgb, ea.rgb, smoothstep(0.4, 0.6, strat)) * mix(vec3(0.105, 0.060, 0.036), vec3(0.27, 0.165, 0.092), strat);
    vec4 ru = ${T('stone_rubble', 'uvE * 0.8')}, run = ${N('stone_rubble', 'uvE * 0.8')}; float stones = smoothstep(0.56, 0.66, caveNoise(vec2(al * 0.5, y * 0.8) + 40.0) + (ru.r - 1.0) * 0.10); ec = mix(ec, ru.rgb * mix(vec3(0.15, 0.115, 0.085), vec3(0.26, 0.20, 0.14), n2), stones); son = mix(son, run, stones); ean = mix(ean, run, stones);
    float hair = smoothstep(0.045, 0.0, abs(caveNoise(vec2(al * 2.6 + sin(y * 2.0) * 0.4, y * 0.7) + 5.0) - 0.5)) * smoothstep(0.3, 0.8, wl.r); ec = mix(ec, vec3(0.30, 0.21, 0.13), hair * 0.55);
    diffuseColor.rgb = mix(bc * (1.0 - lip * 0.35), ec * (1.0 - under * 0.75), e); gB = mix(bn.xy, mix(son.xy, ean.xy, 0.5), e); gU = vec2(al, -y); gH = mix(bn.w, son.w, e) * (1.0 - under * 0.5); gR = mix(mix(bn.z, 0.9, 0.5), 0.95, e);
    float wet = smoothstep(0.7, 0.0, y - 0.25 + n2 * 0.6); diffuseColor.rgb *= mix(1.0, 0.5, wet) * mix(1.0, 0.72, smoothstep(2.6, 4.2, y)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 1.05, 0.55), wet * 0.6);
    float g = caveField(vCave.xz).g; gE += vec3(0.05, 0.075, 0.004) * smoothstep(1.2, -0.5, g) * smoothstep(2.4, 0.0, y);` }, { side: THREE.DoubleSide });
}
function capMaterial(ctx) {
  layers();
  // (the slope from a high rim down to the low middle is what keeps a thin wall between two halls from tearing or hiding the ground)
  return skin(ctx, { key: 'cap', cut: true, vertex: `{ float s = length(aN); vec2 n = aN / max(s, 1e-4); transformed.y = position.y * mix(1.0, uLow, uCut * mix(1.0, smoothstep(0.3, -0.25, dot(n, uCam)), smoothstep(0.0, 1.0, s))); }`, body: /* glsl */`
    vec2 p = vCave.xz; float r = -caveField(p).r; vec2 wl = wildAt(p); vec4 so = ${T('gnd_soil', 'p')}, sn = ${N('gnd_soil', 'p')}, st = ${T('brick', 'p')}; float n1 = caveNoise(p * 0.6), n2 = caveNoise(p * 2.0);
    vec3 c = so.rgb * mix(vec3(0.045, 0.029, 0.021), vec3(0.090, 0.056, 0.036), n1); float cope = smoothstep(0.5, 0.42, r + (n2 - 0.5) * 0.12) * (1.0 - smoothstep(0.32, 0.45, wl.r + (n1 - 0.5) * 0.5)); c = mix(c, st.rgb * vec3(0.23, 0.115, 0.07), cope);
    float rt = smoothstep(0.05, 0.0, abs(caveNoise(p * 0.55 + n2 * 0.25) - 0.5)) * smoothstep(0.35, 0.7, wl.r); c = mix(c, vec3(0.12, 0.08, 0.05), rt * 0.6);
    diffuseColor.rgb = c * (smoothstep(5.0, 0.4, r) * 0.88 + 0.12); gB = sn.xy; gU = p; gH = sn.w; gR = 0.95;` });
}
function ceilingMaterial(ctx) {
  layers();
  const boss = ctx.floor.rooms.at(-1);
  return skin(ctx, { key: 'ceil', uniforms: { uBoss: { value: new THREE.Vector4(boss.cx, boss.cz, boss.r, 0) } }, pars: 'uniform vec4 uBoss;', body: /* glsl */`
    vec2 p = vCave.xz; vec2 wl = wildAt(p); float n1 = caveNoise(p * 0.42), n2 = caveNoise(p * 1.6), hb = caveHash(floor(p / vec2(0.25, 0.15))); vec4 b = ${T('brick', 'p')}, bn = ${N('brick', 'p')}, so = ${T('gnd_soil', 'p')}, son = ${N('gnd_soil', 'p')};
    float gone = wl.r * 1.55 - 0.42 + (n1 - 0.5) * 1.05 + (hb - 0.5) * 0.14, e = smoothstep(-0.015, 0.015, gone), under = smoothstep(0.16, 0.0, gone) * e;
    diffuseColor.rgb = mix(b.rgb * mix(vec3(0.17, 0.08, 0.05), vec3(0.27, 0.135, 0.08), hb), so.rgb * mix(vec3(0.07, 0.043, 0.028), vec3(0.14, 0.085, 0.052), n2) * (1.0 - under * 0.7), e); gB = mix(bn.xy, son.xy, e); gU = p; gH = mix(bn.w, son.w, e); gR = 0.95;
    vec2 bp = p - uBoss.xy; float bd = length(bp), dome = smoothstep(uBoss.z + 1.5, uBoss.z - 1.5, bd);                        // over the throne the roof is root all through, and the light from the crack runs down its folds
    if (dome > 0.0) { float ba = atan(bp.y, bp.x) + (n1 - 0.5) * 0.35, f1 = abs(sin(ba * 11.0 + n2 * 1.2)), f2 = abs(sin(ba * 26.0 + n1 * 5.0)); vec4 bk = ${T('bark', 'vec2(ba * 5.0, bd * 0.9)')}; float fold = pow(f1, 0.6) * 0.75 + f2 * 0.25;
      vec3 rt = mix(vec3(0.030, 0.018, 0.011), vec3(0.20, 0.125, 0.070), fold) * (0.6 + 0.6 * bk.r); diffuseColor.rgb = mix(diffuseColor.rgb, rt, dome); gB = mix(gB, vec2(0.0), dome * 0.7);
      gE += rt * vec3(1.15, 1.0, 0.45) * dome * (3.2 * exp(-bd * 0.42) + 0.32); }` });
}
const PIT = { level: -0.55 };
// Brine: deep green going to gold where the light gathers, slow cells of brightness, scum along the bank.
function brineMaterial(ctx) {
  return skin(ctx, { key: 'brine', body: /* glsl */`
    vec2 p = vCave.xz; float t = uTimeC, g = -caveField(p).g; vec2 q = p + vec2(caveNoise(p * 0.7 + t * 0.12), caveNoise(p * 0.7 - t * 0.1 + 7.0)) * 1.5;
    float a = abs(caveNoise(q * 0.9 + t * 0.10) - 0.5), b = abs(caveNoise(q * 1.9 - t * 0.14) - 0.5), web = pow(1.0 - min(1.0, a * 5.0), 3.0) * 0.7 + pow(1.0 - min(1.0, b * 5.0), 3.0) * 0.45, deep = smoothstep(0.0, 2.8, g);
    vec3 lo = mix(vec3(0.30, 0.36, 0.030), vec3(0.075, 0.150, 0.010), deep), hi = mix(vec3(1.05, 1.00, 0.20), vec3(0.62, 0.86, 0.07), deep);
    float hd = distance(p, uHero.xy), rp = sin(hd * 5.0 - t * 5.0) * exp(-hd * 0.6) * 0.25;                              // it shivers as you pass
    gE = lo * 0.42 + hi * (web * 0.34 + max(rp, 0.0)); float foam = smoothstep(0.42, 0.0, g + (caveNoise(p * 4.0 + t * 0.2) - 0.5) * 0.35); gE = mix(gE, vec3(0.30, 0.33, 0.11), foam * 0.6);
    vec2 bc = p * 1.7; float bh = caveHash(floor(bc)), bt = fract(t * (0.12 + bh * 0.2) + bh * 9.0); float bd = length(fract(bc) - 0.5 - (vec2(bh, fract(bh * 7.3)) - 0.5) * 0.5); gE += vec3(0.4, 0.44, 0.16) * smoothstep(0.03, 0.0, abs(bd - bt * 0.16)) * step(0.72, bh) * (1.0 - bt);
    diffuseColor.rgb = vec3(0.03, 0.045, 0.005); gU = p; gB = vec2(a - 0.2, b - 0.2) * 0.35; gR = 0.10;` });
}

// ------------------------------------------------------------------ light that is not a lamp
function extraLights(floor, r) {
  survey(floor); const out = [];
  // the brine lights its banks
  const at = []; for (let k = 0; k < floor.w * floor.h; k += 3) if (floor.pitKind && floor.pit[k] < -0.7 && floor.rock[k] > 0.3) at.push(k);
  for (let i = at.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[at[i], at[j]] = [at[j], at[i]]; }
  for (const k of at) { const x = floor.ox + (k % floor.w) * floor.cell, z = floor.oz + Math.floor(k / floor.w) * floor.cell; if (!out.some(l => Math.hypot(l.x - x, l.z - z) < 5)) out.push({ x, z, y: 0.5, color: '#a8cc34', power: 0.6, reach: 8.5, steady: true, seed: k % 100 }); }
  const front = (p, f) => [p.x + Math.sin(p.rot) * f, p.z + Math.cos(p.rot) * f];
  const lit = { shrine: [0.9, 1.3, '#ffa040', 0.9, 8], throne: [2.4, 2.4, '#ffb04a', 2.2, 14], vat: [1.9, 1.2, '#b4da28', 2.0, 11], press: [1.0, 1.4, '#d8c050', 0.6, 7], mound: [0.3, 3, '#ffa850', 1.7, 10], candlefloor: [0.25, 0.6, '#ff9a3c', 0.65, 6], brokenjar: [0.3, 0.7, '#a8d020', 0.85, 6.5], tun: [1.2, 1.0, '#ffb050', 0.35, 5], column: [1.6, 1.4, '#a4cc2c', 0.8, 8] };
  for (const p of floor.props) { const l = lit[p.name]; if (l) { const [x, z] = front(p, l[0]); out.push({ x, z, y: l[1], color: l[2], power: l[3], reach: l[4], steady: p.name === 'vat', seed: p.v }); } }
  const boss = floor.rooms.at(-1), S = floor.rooms[0]; let q = 0;
  for (const p of floor.props) if (p.name === 'rib') { const k = q++ % 3; out.push({ x: p.x - Math.cos(p.rot) * 1.6, z: p.z - Math.sin(p.rot) * 1.6, y: 0.8, color: k ? '#ff9e4a' : '#a4cc34', power: k ? 0.9 : 0.8, reach: 9, steady: !k, seed: p.v }); }      // each rib lit from its foot
  out.push({ x: boss.cx, z: boss.cz, y: 8, color: '#dce2b0', power: 3.4, reach: 17, steady: true, seed: 1 }, { x: S.cx, z: S.cz, y: 6, color: '#cfdcf4', power: 1.1, reach: 7, steady: true, seed: 2 });
  return out;
}

// ------------------------------------------------------------------ bridges: planks on pickle barrels, tied with rope and root
function bridge(ctx, b) {
  const { floor } = ctx, r = rng(Math.round(b.a[0] * 31 + b.a[1] * 17) | 0), dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], len = Math.hypot(dx, dz), B = new Build(r), w = b.w;
  B.at(b.a[0], 0, b.a[1], [0, Math.atan2(dx, dz), 0], 1, () => {
    for (let z = 0.05; z < len; z += 0.29) if (pitAt(floor, b.a[0] + dx * z / len, b.a[1] + dz * z / len) < 0.75) B.at((r() - 0.5) * 0.12, -0.075 - r() * 0.012, z, [0, (r() - 0.5) * 0.07, (r() - 0.5) * 0.014], 1, () => B.box(w + (r() - 0.4) * 0.35, 0.075, 0.262, { ...OAK, k: 0.75 + r() * 0.4 }, { b: 0.014, warp: 0.012 }));
    for (const s of [-1, 1]) B.at(s * (w / 2 - 0.25), -0.3, len / 2, null, 1, () => B.box(0.2, 0.22, len, DARKOAK));
    for (let z = 2.4; z < len - 1.5; z += 2.1) B.at(-w / 2 - 0.1, -0.52, z + r() * 0.4, [0, 0, -Math.PI / 2], 1, () => { const pr = []; for (let i = 0; i <= 6; i++) pr.push([0.36 * (0.82 + 0.18 * Math.sin(i / 6 * 3.14)), i / 6 * (w + 0.2)]); B.lathe([[0.001, 0], ...pr, [0.001, w + 0.2]], 12, { ...OAK, sw: true }); for (const t of [0.1, 0.9]) B.lathe([[0.3, t * w], [0.36, t * w + 0.02], [0.36, t * w + 0.08], [0.3, t * w + 0.1]], 12, IRON); });
    for (const s of [-1, 1]) {
      const X = s * (w / 2 + 0.12), post = []; for (let z = 0.2, n = Math.max(2, Math.round(len / 2.6)); post.length <= n; z += (len - 0.4) / n) post.push(z);
      post.forEach((z, i) => { B.at(X, -0.35, z, [0, r() * 0.3, (r() - 0.5) * 0.1], 1, () => { B.box(0.13, 1.25, 0.13, DARKOAK); if (i === 0 || i === post.length - 1) B.at(0, 1.25, 0, null, 1.25, () => bottle(B, 0.28)); }); if (i) { const p = post[i - 1], q = []; for (let k = 0; k <= 7; k++) { const t = k / 7; q.push([X, 0.76 - Math.sin(t * 3.14) * 0.2, lerp(p, z, t), 0.026]); } B.tube(q, 5, { c: '#6a5232', c2: '#a08450', s: 'cloth' }); } });
      const q = []; for (let k = 0; k <= 16; k++) { const t = k / 16; q.push([X * (1 + 0.1 * Math.sin(t * 9 + s)), -0.16 + Math.sin(t * 14 + s) * 0.14, -0.7 + t * (len + 1.4), 0.09 - 0.03 * t]); } B.tube(q, 7, ROOT, { knob: 0.12 });
    }
  });
  const m = new THREE.Mesh(ctx.keep(B.done()), propMaterial(ctx)); m.castShadow = m.receiveShadow = true; m.name = 'cave-bridge'; return m;
}

// ------------------------------------------------------------------ everything else
function build(ctx) {
  const { floor, r, low } = ctx, wild = W.wild, boss = floor.rooms.at(-1), eyes = [], mine = [], add = (o, name) => { o.name = 'cave:' + name; ctx.add(ctx.own(o)); mine.push(o); return o; };
  const inst = propMaterial(ctx), fixed = propMaterial(ctx, { inst: false }), high = propMaterial(ctx, { inst: false, over: true });
  // Meshes built in place, a chunk of the map to each so that what is out of sight is not drawn.
  const chunks = new Map(), CH = 30, near = (x, z, x3 = '') => { const k = x3 + Math.floor(x / CH) + ',' + Math.floor(z / CH); if (!chunks.has(k)) chunks.set(k, new Build(r)); const b = chunks.get(k); b.sink = 0; b.face = null; return b; };

  // ---- the props: one geometry for each variant of a model, instanced; their eyes are gathered up
  const groups = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), d3 = new THREE.Vector3();
  for (const p of [...floor.props, ...floor.lights.map(l => ({ ...l, y: 0, s: 1, v: l.seed }))]) { const list = MODELS[p.name]; if (!list?.length) continue; const k = p.name + '|' + (p.v || 0) % list.length; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  for (const [k, items] of groups) {
    const [name, v] = k.split('|'), b = new Build(rng(name.length * 977 + name.charCodeAt(1) * 31 + +v)); MODELS[name][+v](b);
    const small = /sprouts|bricks|stray|candle|lamp|hamrack/.test(name); mine.push(...ctx.instances(name, [{ geometry: ctx.keep(b.done()), material: inst, cast: !small && !low && !/shelf|spudcrate|sack/.test(name) }], items.map(({ x, z, rot, s }) => ({ x, z, rot, s, y: 0 })), { chunk: 34 }));
    for (const p of items) { M.compose(v3.set(p.x, 0, p.z), Q.setFromAxisAngle(Y, p.rot || 0), d3.set(p.s, p.s, p.s)); for (const e of b.eyes || []) { const a = new THREE.Vector3(e[0], e[1], e[2]).applyMatrix4(M), n = new THREE.Vector3(e[3], e[4], e[5]).transformDirection(M); eyes.push([a, n, e[6] * p.s, p.rot || 0, b.sink]); } }
  }

  // ---- the walls: piers where the brick stands, roots where it does not, and potatoes looking out of the earth
  const line = ctx.fill(k => floor.rock[k]), wallRuns = ctx.runs(line), WH = floor.wallH;
  for (const run of wallRuns) {
    const n = run.v.length, P = []; let al = 0; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) { const v = run.v[i % n], x = line.pos[v * 2], z = line.pos[v * 2 + 1]; if (i) al += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]); let [gx, gz] = gradient(floor, floor.rock, x, z, 0.6); if (!gx && !gz) gx = 1; P.push([x, z, gx, gz, al]); }
    if (al < 3) continue; let c = 0;
    const on = a => { a = run.closed ? ((a % al) + al) % al : clamp(a, 0, al - 0.01); if (P[c][4] > a) c = 0; while (c < P.length - 2 && P[c + 1][4] <= a) c++; const p = P[c], q = P[c + 1], t = clamp((a - p[4]) / Math.max(1e-6, q[4] - p[4]), 0, 1), gx = lerp(p[2], q[2], t), gz = lerp(p[3], q[3], t), l = Math.hypot(gx, gz) || 1; return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), gx / l, gz / l]; };
    for (let a = BAY / 2; a < al - 0.4; a += BAY) {
      const [x, z, gx, gz] = on(a), w = wild(x, z); if (w > 0.44 || rockAt(floor, x + gx * 0.9, z + gz * 0.9) < 0.55) continue; const b = near(x, z); b.face = [gx, gz];
      const h = w > 0.33 ? 1 + r() * 2.4 : WH - 0.1; b.at(x + gx * 0.02, 0, z + gz * 0.02, [0, Math.atan2(gx, gz), 0], 1, () => { const S2 = { ...STONE, s: 'brick', c: '#553624', c2: '#8f6242' }; b.at(0, 0, 0, null, 1, () => b.box(0.86, 0.32, 0.62, STONE, { b: 0.04 })); b.at(0, 0.3, 0, null, 1, () => b.box(0.66, h - 0.3, 0.46, S2, { b: 0.03, grain: 'x' })); if (h > 3) { b.at(0, h - 0.62, 0.02, null, 1, () => b.box(0.84, 0.2, 0.64, STONE, { b: 0.05 })); b.at(0, h - 0.42, 0.04, null, 1, () => b.box(0.98, 0.42, 0.8, STONE, { b: 0.06 })); } else for (let k = 0; k < 4; k++) b.at((r() - 0.5) * 1.2, k < 2 ? h - 0.06 : 0, (r() - 0.2) * 0.6 + (k < 2 ? -0.2 : 0.3), [0, r() * 3, (r() - 0.5) * 0.5], 1, () => b.box(0.28, 0.12, 0.2, S2, { warp: 0.03 })); });
    }
    for (let a = r() * 3; a < al - 1; a += 2.6 + r() * 2.4) {           // where the earth meets the roof, roots run along the top of it
      const [x, z, gx, gz] = on(a); if (wild(x, z) < 0.42 + r() * 0.1) continue; const len = Math.min(5 + r() * 5, run.closed ? al * 0.45 : al - a), R0 = 0.13 + r() * 0.24, ph = r() * 6, pts = []; for (let k = 0; k <= 11; k++) { const t = k / 11, A = a + len * t, q = on(A), y = 4.02 + Math.sin(t * 9 + ph) * 0.24 - 0.5 * Math.pow(Math.abs(t * 2 - 1), 6), o = wallOut(q[0], clamp(y / WH, 0, 1), q[1], A) + R0 * 0.2; pts.push([q[0] + q[2] * o, y, q[1] + q[3] * o, R0 * (0.35 + 0.65 * Math.sin(0.25 + t * 2.6))]); }
      const b = near(x, z); b.face = [gx, gz]; b.sink = 0; b.tube(pts, low ? 5 : 7, r() < 0.25 ? ROOTPALE : ROOT, { knob: 0.13, twist: 0.6 });
    }
    for (let a = r() * 2; a < al;) {
      let [x, z] = on(a); const w = wild(x, z), s0 = a; a += lerp(7, low ? 1.9 : 0.95, sm(0.12, 0.85, w)) * (0.5 + r()); if (w < 0.16 || (w < 0.4 && r() < 0.45)) continue;
      const big = r() < 0.36 * w, R0 = big ? 0.2 + r() * 0.26 * w : 0.045 + r() * 0.1 * (0.5 + w), pts = [], n1 = 8 + (big ? 3 : 0), drift = (r() - 0.5) * 3.4, ph = r() * 6, y0 = r() < 0.75 ? WH + 0.15 : 1.4 + r() * 2; let gg = null, ok = true;
      for (let k = 0; k <= n1; k++) { const t = k / n1, A = s0 + drift * t + Math.sin(t * 6 + ph) * 0.28, q = on(A), y = y0 * (1 - Math.pow(t, 1.25)), o = wallOut(q[0], clamp(y / WH, 0, 1), q[1], A) + R0 * (k ? 0.35 : -0.5) + (y0 < WH && !k ? -0.4 : 0); gg = q; pts.push([q[0] + q[2] * o, y + 0.02, q[1] + q[3] * o, R0 * (1 - 0.45 * t)]); }
      const run2 = 0.5 + r() * (0.9 + 1.5 * w) + R0 * 2, side = (r() - 0.5) * 1.4; let e = pts.at(-1); for (let k = 1; k <= 5; k++) { const t = k / 5, X = e[0] + (gg[2] + -gg[3] * side * t) * run2 * t, Z = e[2] + (gg[3] + gg[2] * side * t) * run2 * t; if (rockAt(floor, X, Z) < 0.1 || pitAt(floor, X, Z) < 0.15) break; pts.push([X, 0.01 - t * 0.04, Z, R0 * 0.55 * (1 - 0.85 * t)]); }
      const b = near(x, z); b.face = [gg[2], gg[3]]; b.sink = 0; b.tube(pts, big ? 9 : low ? 5 : 6, big ? (w > 0.75 && R0 > 0.3 ? { ...ROOT, e: -0.5 } : ROOT) : r() < 0.3 ? ROOTPALE : ROOT, { knob: 0.13, twist: 0.6 });
      if (!low && r() < 0.6) { const i = 2 + Math.floor(r() * 4), p = pts[i], q = on(s0 + drift * 0.6 + (r() - 0.5) * 3), y = Math.max(0.1, p[1] - 0.6 - r() * 1.6), o = wallOut(q[0], y / WH, q[1], s0) + 0.02; b.tube([[p[0], p[1], p[2], p[3] * 0.6], [lerp(p[0], q[0] + q[2] * o, 0.5) + gg[2] * 0.12, lerp(p[1], y, 0.4), lerp(p[2], q[1] + q[3] * o, 0.5) + gg[3] * 0.12, p[3] * 0.42], [q[0] + q[2] * o, y, q[1] + q[3] * o, 0.01]], 5, ROOTPALE); }
      if (r() < 0.42 * w) { const A = s0 + (r() - 0.5) * 2, q = on(A), y = 0.5 + r() * 2.3, o = wallOut(q[0], y / WH, q[1], A); b.at(q[0] + q[2] * (o + 0.02), y, q[1] + q[3] * (o + 0.02), [0, Math.atan2(q[2], q[3]), 0], 1.2 + r() * 1.1, () => { b.lump(0.2, 0.15, 0.11, 9, { c: '#5a3a22', c2: '#a87c4a', s: 'hide', g: 0.75 }, { n: 0.14 }); b.eye((r() - 0.5) * 0.1, 0.03, 0.1, 0, 0.12, 1, 0.055 + r() * 0.02); if (r() < 0.5) b.eye(0.1 * (r() < 0.5 ? -1 : 1), -0.03, 0.075, 0.5, 0, 0.8, 0.035); }); }
    }
  }

  // ---- the boss room: ribs of root up to a crack in the roof, more of them creeping in over the ground
  const ground = (b, pts, R, P) => b.tube(pts.map(([x, z], i) => { const t = i / (pts.length - 1); return [x, 0.0 - R * 0.35 * t, z, R * (1 - 0.75 * t)]; }), 8, P, { knob: 0.12 });
  for (const p of floor.props) if (p.name === 'rib') {
    const ux = Math.cos(p.rot), uz = Math.sin(p.rot), D = Math.hypot(p.x - boss.cx, p.z - boss.cz), b = near(p.x, p.z), [gx, gz] = gradient(floor, floor.rock, p.x, p.z, 0.8), kind = p.v % 3, path = (o, R, tw, n = 15) => { const q = []; for (let i = 0; i <= n; i++) { const t = i / n, d = t < 0.28 ? D + 0.25 + 0.5 * Math.sin(t / 0.28 * 3.14) * 0.9 : lerp(D + 0.25, 1.9, Math.pow((t - 0.28) / 0.72, 1.35)), y = t < 0.28 ? -0.35 + t / 0.28 * 4.6 : 4.25 + Math.sin((t - 0.28) / 0.72 * 1.571) * 8.3, a = o + t * tw, rad = R * 1.1 * (1 - 0.4 * t), sx = -uz * Math.cos(a) * rad, sz = ux * Math.cos(a) * rad, si = Math.sin(a) * rad * 0.7, dd = i === 0 ? d - 0.35 : d; q.push([boss.cx + ux * (dd - si) + sx, y, boss.cz + uz * (dd - si) + sz, 0]); } return q; };
    b.face = [gx, gz]; const main = path(0, 0, 0); main.forEach((q, i) => { const t = i / 15; q[3] = 0.58 * (1 - 0.45 * t) + 0.55 * Math.exp(-t * 14) + (kind === 1 ? 0.1 : 0); }); b.tube(main, 11, { ...ROOT, e: -1.1 }, { knob: 0.1, twist: 0.3 });
    for (let k = 0; k < (low ? 1 : 3); k++) { const q = path(k * 2.1 + p.v, 0.78, 5 + k * 1.3); q.forEach((e, i) => { e[3] = 0.27 * (1 - 0.55 * i / 15) + 0.12 * Math.exp(-i); }); b.tube(q, 7, k === 1 ? ROOTPALE : ROOT, { knob: 0.12 }); }
    b.face = null; const g = near(p.x, p.z, 'g'); for (let k = 0; k < 2; k++) { const q = [], L2 = 3.5 + r() * 5.5, a0 = p.rot + (k - 0.5) * 0.25, tw = (k ? 1 : -1) * (0.25 + r() * 0.35); for (let i = 0; i <= 9; i++) { const t = i / 9, a = a0 + tw * t * t + Math.sin(t * 8 + p.v) * 0.03, d = D + 0.2 - L2 * t, X = boss.cx + Math.cos(a) * d, Z = boss.cz + Math.sin(a) * d; if (pitAt(floor, X, Z) < 0.3) break; q.push([X, Z]); } if (q.length > 3) ground(g, q, 0.2 + r() * 0.14, r() < 0.5 ? { ...ROOT, e: -0.6 } : ROOT); }
  }

  // ---- overhead: beams with things hanging from them, then roots. Only there for eyes on the ground
  const roof = near(0, 0, 'roof'); {
    const reachTo = (x, z, dx, dz) => { let d = 0; while (d < 24 && rockAt(floor, x + dx * d, z + dz * d) > 0.05) d += 0.25; return d; };
    const beam = (x, z, dx, dz, w) => { const a = reachTo(x, z, dx, dz), c = reachTo(x, z, -dx, -dz), len = a + c; if (len < 2.2 || len > 24) return; const X = x + dx * (a - c) / 2, Z = z + dz * (a - c) / 2, yaw = Math.atan2(dx, dz), b = near(X, Z, 'o'), y = 4.02; b.at(X, y, Z, [0, yaw, (r() - 0.5) * 0.02], 1, () => { b.box(0.26, 0.3, len + 0.5, DARKOAK, { b: 0.03 }); for (const s of [-1, 1]) b.at(0, -0.78, s * (len / 2 + 0.05), [-s * 0.8, 0, 0], 1, () => b.box(0.15, 0.98, 0.15, DARKOAK)); for (let q = -len / 2 + 1.5; q < len / 2 - 1.4; q += 0.8 + r() * 1.5) if (r() < 0.7 - w) b.at((r() - 0.5) * 0.1, -0.33, q, [0, r() * 6, 0], 1.1, () => hung(b)); }); };
    for (const n of floor.rooms) {
      const w = wild(n.cx, n.cz), dx = Math.cos(n.dir + 1.57), dz = Math.sin(n.dir + 1.57);
      if (w < 0.42) for (let q = -n.r + 1.4; q < n.r - 1; q += 2.7) { const x = n.cx + Math.cos(n.dir) * q, z = n.cz + Math.sin(n.dir) * q; if (rockAt(floor, x, z) > 0.8) beam(x, z, dx, dz, w); }
      if (w > 0.22 && n !== boss) for (let k = 0; k < n.r * 1.5 * w; k++) { const a = r() * 6.28, c = a + 2.2 + r() * 1.9, A = reachTo(n.cx, n.cz, Math.cos(a), Math.sin(a)), D = reachTo(n.cx, n.cz, Math.cos(c), Math.sin(c)), R0 = r() < 0.35 ? 0.3 + r() * 0.35 * w : 0.1 + r() * 0.12, pts = []; for (let i = 0; i <= 13; i++) { const t = i / 13, x = n.cx + lerp(Math.cos(a) * A, Math.cos(c) * D, t) * 1.04 + Math.sin(t * 7 + k) * 0.4, z = n.cz + lerp(Math.sin(a) * A, Math.sin(c) * D, t) * 1.04 + Math.cos(t * 6 + k) * 0.4; pts.push([x, Math.max(3.55 + R0, ceilingAt(floor, x, z) - 0.25 - R0 * 0.5 - Math.sin(t * 3.14) * r() * 0.35), z, R0 * (1 - 0.45 * t)]); } near(n.cx, n.cz, 'o').tube(pts, R0 > 0.25 ? 10 : 6, R0 > 0.25 && w > 0.6 ? { ...ROOT, e: -0.9 } : ROOT, { knob: 0.12, twist: 0.4 }); }
    }
    for (const l of floor.links) for (let i = 1; i < l.pts.length - 1; i++) { const [x, z] = l.pts[i], p = l.pts[i - 1], q = l.pts[i + 1], a = Math.atan2(q[1] - p[1], q[0] - p[0]) + 1.57; if (wild(x, z) < 0.4) beam(x, z, Math.cos(a), Math.sin(a), 0.5); else { const D = reachTo(x, z, Math.cos(a), Math.sin(a)), E = reachTo(x, z, -Math.cos(a), -Math.sin(a)), R0 = 0.16 + r() * 0.22, pts = []; if (D + E > 14) continue; for (let k = 0; k <= 9; k++) { const t = k / 9, d = lerp(-E - 0.3, D + 0.3, t); pts.push([x + Math.cos(a) * d + Math.sin(t * 5) * 0.4, 3.0 + Math.sin(t * 3.14) * 1.05, z + Math.sin(a) * d + Math.cos(t * 5) * 0.4, R0]); } near(x, z, 'o').tube(pts, 8, ROOT, { knob: 0.12 }); } }
    // rootlets and drips from every bare ceiling
    const n = low ? 200 : 520; for (let k = 0; k < n; k++) { const m = floor.rooms[Math.floor(r() * floor.rooms.length)], a = r() * 6.28, q = Math.sqrt(r()) * m.r, x = m.cx + Math.cos(a) * q, z = m.cz + Math.sin(a) * q, w = wild(x, z); if (r() > w * 1.1 || rockAt(floor, x, z) < 0.5) continue; const y = ceilingAt(floor, x, z) + 0.3, h = 0.6 + r() * r() * 2.2, o = r() * 6; near(x, z, 'o').tube([[x, y, z, 0.05], [x + Math.sin(o) * 0.08, y - h * 0.4, z + Math.cos(o) * 0.08, 0.03], [x + Math.sin(o + 1) * 0.12, y - h * 0.75, z, 0.018], [x + Math.sin(o + 2) * 0.16, y - h, z + 0.05, 0.004]], 4, ROOTPALE); }
  }

  // ---- the gulf: a pickle jar as big as a cart, stuck in the wall, that has been filling the lake since before the market
  const falls = []; for (const n of floor.rooms) if (n.type === 'gulf') {
    let best = null, bs = -9; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.283, ux = Math.cos(a), uz = Math.sin(a); let d = 2; while (d < n.r + 4 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > 0.1) d += 0.25; const x = n.cx + ux * d, z = n.cz + uz * d, s = -(ux + uz) * 0.7 + (pitAt(floor, x - ux * 1.6, z - uz * 1.6) < -1.4 ? 3 : 0); if (s > bs) { bs = s; best = [x, z, -ux, -uz]; } }
    const [x, z, gx, gz] = best, b = near(x, z); b.face = [gx, gz];
    b.at(x - gx * 0.7, 2.35, z - gz * 0.7, [0, Math.atan2(gx, gz), 0], 1, () => { b.at(0, 0, 0, [1.75, 0, 0], 1, () => jar(b, 1.25, 3.1, '#a6cc1a', 1.1, { seg: 26, lid: false })); b.at(0, 0, 0, [1.75, 0, 0], 1, () => { b.lathe([[0.93, 2.68], [1.02, 2.74], [1.02, 2.92], [0.92, 2.96]], 22, { c: '#5a7a3a', c2: '#b0d080', g: 0.12, e: 0.15 }); b.lathe([[1.29, 0.85], [1.31, 0.9], [1.31, 1.75], [1.29, 1.8]], 26, { c: '#a08850', c2: '#e0cc98', s: 'paper', g: 0.9 }); }); for (let k = 0; k < 10; k++) { const a = k * 0.63; rootTo(b, [Math.cos(a) * 1.9, Math.sin(a) * 1.7 - 0.1, 0.2], [Math.cos(a + 0.9) * 1.2, Math.sin(a + 0.9) * 1.15 - 0.15, 1.3 + (k % 3) * 0.3], 0.28, 0.07, k % 3 ? ROOT : { ...ROOT, e: -1 }, { n: 7, wig: 0.14 }); } });
    falls.push([x, z, gx, gz]); near(x, z);
  }
  if (falls.length) { const b = new Build(r); for (const [x, z, gx, gz] of falls) b.at(x, 0, z, [0, Math.atan2(gx, gz), 0], 1, () => b.sheet(10, 14, (i, j) => { const t = j, X = (i - 0.5) * (1.15 + t * 0.5), zz = 2.1 + 0.95 * Math.sqrt(t) + (0.25 - Math.pow(i - 0.5, 2)) * 1.2, y = 1.35 - t * t * 1.95; return [X, y, zz, i, j * 3, j]; }, { c: '#ffffff' }));
    const m = skin(ctx, { key: 'fall', pars: 'varying vec2 vF;', vertex: 'vF = uv;', body: `float s = caveNoise(vec2(vF.x * 9.0, vF.y * 1.1 - uTimeC * 2.6)), s2 = caveNoise(vec2(vF.x * 24.0 + 3.0, vF.y * 2.4 - uTimeC * 4.2)); gE = mix(vec3(0.28, 0.36, 0.02), vec3(1.25, 1.25, 0.34), pow(s, 2.0) * 0.8 + s2 * s2 * 0.5); diffuseColor = vec4(vec3(0.03, 0.04, 0.0), smoothstep(0.0, 0.12, vF.x) * smoothstep(1.0, 0.88, vF.x) * (0.75 + 0.25 * s)); gR = 0.15;` }, { transparent: true, side: THREE.DoubleSide, depthWrite: false }); add(new THREE.Mesh(ctx.keep(b.done()), m), 'fall'); }

  // ---- what floats: pickles, in every pool
  if (floor.pitKind) {
    const its = []; for (let t = 0; t < 4000 && its.length < (low ? 50 : 130); t++) { const x = floor.ox + r() * floor.w * 0.5, z = floor.oz + r() * floor.h * 0.5; if (pitAt(floor, x, z) > -0.75 || rockAt(floor, x, z) < 0.6 || floor.bridges.some(b => Math.hypot(x - (b.a[0] + b.b[0]) / 2, z - (b.a[1] + b.b[1]) / 2) < 1.6)) continue; its.push({ x, z, y: PIT.level + 0.02, rot: r() * 6.28, s: 1.2 + r() * r() * 2.2 }); }
    const b = new Build(r); pickle(b, 0.36, 0.085); const m = skin(ctx, { key: 'afloat', vertex: 'float bo = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z; transformed.y += (sin(uTimeC * 0.9 + bo) * 0.022 - 0.01); transformed.y += position.x * sin(uTimeC * 0.7 + bo) * 0.16;', body: 'float ln = caveNoise(vCave.xz * 9.0); diffuseColor.rgb = mix(vec3(0.018, 0.034, 0.005), vec3(0.085, 0.13, 0.018), ln); gR = 0.22; gE = vec3(0.05, 0.07, 0.005) * smoothstep(-0.25, -0.6, vCave.y);' });
    if (its.length) mine.push(...ctx.instances('afloat', [{ geometry: ctx.keep(b.done()), material: m, cast: false }], its));
    // a warm breath over the brine
    const f = ctx.fill(k => Math.min(-floor.pit[k] + 0.7, floor.rock[k] + 0.2)), P = []; for (let i = 0; i < f.pos.length; i += 2) P.push(f.pos[i], 0.35, f.pos[i + 1]);
    ctx.mesh(P, f.tri, null, null, ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: ctx.U, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vP;\n${ctx.GLSL}\nvoid main() { vec2 p = vP.xz; float g = caveField(p).g, n = caveNoise(p * 0.35 + uTimeC * 0.08) * 0.6 + caveNoise(p * 0.9 - uTimeC * vec2(0.13, 0.05)) * 0.4; gl_FragColor = vec4(vec3(0.42, 0.52, 0.10) * smoothstep(0.38, 0.85, n) * smoothstep(0.8, -0.9, g) * 0.42, 1.0); }` })), { receive: false, name: 'cave:steam' });
  }

  // ---- light from above: the hatch the hero came down, and the crack over the throne
  const shaft = (x, z, top, R0, R1, color, power, tilt) => { const g = ctx.keep(new THREE.CylinderGeometry(R0, R1, top, 40, 1, true)); g.translate(0, top / 2, 0); const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, t: ctx.U.uTimeC }, vertexShader: 'varying vec2 vV; varying vec3 vN, vE; varying float vO; void main() { vV = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -p.xyz; vO = projectionMatrix[3][3]; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 c; uniform float t; varying vec2 vV; varying vec3 vN, vE; varying float vO; void main() { vec3 e = vO > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(vE); float f = pow(abs(dot(normalize(vN), e)), 1.8), a = vV.x * 6.283; float s = 0.55 + 0.25 * sin(a * 5.0 + t * 0.21) + 0.2 * sin(a * 13.0 - t * 0.33); f *= vO > 0.5 ? 1.0 : smoothstep(1.5, 7.0, length(vE)); gl_FragColor = vec4(c * f * s * smoothstep(0.0, 0.35, vV.y) * smoothstep(1.0, 0.7, vV.y), 1.0); }' })), o = new THREE.Mesh(g, m); o.position.set(x, 0, z); o.rotation.set(tilt, 0, tilt); o.renderOrder = 5; add(o, 'shaft'); return o; };
  const motes = (x, z, R, H, n, color) => { const p = [], s = []; for (let i = 0; i < n; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * R; p.push(x + Math.cos(a) * q, r() * H, z + Math.sin(a) * q); s.push(r()); } const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 1)); const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, t: ctx.U.uTimeC }, vertexShader: `attribute float s; uniform float t; varying float vA; void main() { vec3 p = position; p.y = mod(p.y - t * (0.08 + s * 0.12), ${H.toFixed(1)}); p.x += sin(t * 0.4 + s * 40.0) * 0.4; p.z += cos(t * 0.33 + s * 30.0) * 0.4; vA = 0.4 + 0.6 * sin(t * (0.6 + s) + s * 60.0); vec4 q = modelViewMatrix * vec4(p, 1.0); gl_PointSize = projectionMatrix[3][3] > 0.5 ? 2.0 + s * 2.0 : clamp(26.0 * (0.5 + s) / -q.z, 1.0, 9.0); gl_Position = projectionMatrix * q; }`, fragmentShader: 'uniform vec3 c; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(c * max(vA, 0.0) * smoothstep(0.5, 0.1, d), 1.0); }' })); const o = new THREE.Points(g, m); o.frustumCulled = false; add(o, 'motes'); };
  shaft(boss.cx, boss.cz, 14, 1.4, 3.6, '#dfe6a8', 0.34, 0.035); shaft(boss.cx, boss.cz, 14, 0.5, 1.7, '#f4f0c8', 0.3, 0.035); motes(boss.cx, boss.cz, 6, 9, low ? 60 : 160, '#e8e8a0');
  const S = floor.rooms[0]; shaft(S.cx, S.cz, 5.4, 0.8, 1.9, '#c4d8ff', 0.3, 0.03); motes(S.cx, S.cz, 2.4, 4.5, 40, '#dfe8ff');
  // the crack itself, a ring of torn root round a bright sky
  { const b = near(boss.cx, boss.cz, 'o'); b.at(boss.cx, 12.9, boss.cz, null, 1, () => { b.lathe([[1.9, 0], [0.001, -0.02]], 20, { c: '#f0f4d0', e: 4.5 }); for (let k = 0; k < 3; k++) { const q = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * 6.283; q.push([Math.cos(a) * (1.9 + k * 0.3 + Math.sin(a * 5 + k * 2) * 0.2), -0.35 + Math.sin(a * 4 + k * 2) * 0.25, Math.sin(a) * (1.9 + k * 0.3), 0.26]); } b.tube(q, 7, ROOT, { knob: 0.14 }); } }); }

  const over = [], tris = {}; for (const [k, b] of chunks) if (!b.empty) { const up = k[0] === 'o' || k[0] === 'r'; if (b.face === null && !up && b.n.length && b.n.length < b.p.length / 3 * 2) throw new Error('root cellar: mixed faces'); const m = new THREE.Mesh(ctx.keep(b.done()), up ? high : k[0] === 'g' ? inst : fixed); m.castShadow = !up && k[0] !== 'g'; m.receiveShadow = true; m.matrixAutoUpdate = false; add(m, up ? 'roof' : 'roots'); if (up) over.push(m); for (const e of b.eyes || []) eyes.push([new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[3], e[4], e[5]), e[6], 0, 0]); }

  // ---- the rock's top: which way it faces turns over sharply along the middle of a thin wall, and the camera's cut would tear there:
  // the way it faces fades out into the rock (capMaterial)
  {
    const A = ctx.parts.cap.geometry.attributes.aN, pos = ctx.parts.cap.geometry.attributes.position; for (let i = 0; i < A.count; i++) { const s = clamp(1.2 + rockAt(floor, pos.getX(i), pos.getZ(i)) / 1.7, 0, 1); A.setXY(i, A.getX(i) * s, A.getY(i) * s); } A.needsUpdate = true;
  }

  // ---- all the eyes
  if (eyes.length) {
    const g = ctx.keep(new THREE.SphereGeometry(1, low ? 7 : 9, low ? 4 : 5)), m = eyeMaterial(ctx), cells = new Map(), c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = 0.2; c[i + 1] = 0.115; c[i + 2] = 0.055; } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    for (const e of eyes) { const k = Math.floor(e[0].x / 40) + ',' + Math.floor(e[0].z / 40); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    for (const a of cells.values()) { const im = new THREE.InstancedMesh(g, m, a.length); a.forEach(([p, n, R], i) => { Q.setFromUnitVectors(Y, n); im.setMatrixAt(i, M.compose(p, Q, v3.set(R, R * 0.8, R))); }); im.matrixAutoUpdate = false; im.computeBoundingSphere(); add(im, 'eyes'); }
  }
  // what the fog has swallowed is not drawn (nor its shadow): checked as the hero moves
  const seen = mine.filter(o => o.isMesh && o.name !== 'cave:shaft').map(o => { const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; return { o, x: s.center.x, z: s.center.z, r: s.radius, up: over.includes(o) }; });
  let was = null, hx = 1e9, hz = 0; return {
    update(dt, { above, hero }) {
      const x = hero?.x ?? 0, z = hero?.z ?? 0; if (above === was && Math.hypot(x - hx, z - hz) < 2) return; was = above; hx = x; hz = z;
      const far = low ? 27 : 38; for (const q of seen) q.o.visible = Math.hypot(q.x - x, q.z - z) - q.r < far && !(q.up && above);
    },
    dispose() { uWild.value?.dispose(); uWild.value = null; W = null; },
  };
}

const none = () => [];
export default {
  look: {
    theme: { hemi: ['#8a7f98', '#4a3a2c', 0.8], key: ['#c8b8c8', 0.55], exposure: 1.6, sat: 1.06, contrast: 1.07, vignette: 0.36, bloom: 0.75, bg: '#0a0705', fog: '#120c08', shade: '#3a2c4c', glow: '#ffcf8c', fogNear: 9, fogFar: 46, weather: [['motes', '#ffd890', 70]] },
    hero: ['#ffdcae', 4.6],
    light: { power: 1.5, reach: 11, ambient: '#251a20', real: 15, realReach: 11 },
  },
  surfaces: { floor: { material: floorMaterial }, wall: { material: wallMaterial, profile: wallOut, uv: true }, cap: { material: capMaterial, rough: 0.35 }, ceiling: { material: ceilingMaterial }, pit: { level: PIT.level, top: '#3a2a1c', deep: '#2c3a08', surface: 'stone_smooth', fluid: brineMaterial } },
  models: Object.fromEntries(Object.keys(MODELS).map(k => [k, none])),          // build() stands them itself, by variant
  bridge, extraLights, build,
};
