// How the Lost & Found looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
// The idea: there is no cave. The rock is cut away behind the walls and what is left are islands: floors torn out of houses, walled in with
// cliffs of lost furniture and everything that was on it, crumbling into loose bits underneath. Over, under and between them is one starry nothing.
// Light: the void is deep indigo, the heaps are dark and grey until a lamp stands near, the ground is quiet, and lamps, doors and the great "?" are gold.
// All that stands still is stamped into a few big meshes with one material, so it can be full of things and still be cheap.
import * as THREE from 'three';
import { sample, gradient, segDist } from '../cave.js';
import { rng } from '../rng.js';
import { thinner } from '../cave-bits.js';
import { anchorsOf } from './lost_and_found.js';
import * as K from './lost_and_found-kit.js';
const { mat, make, C, DYES, WARM } = K, TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const EDGE = 2.5;                                          // metres of heap behind a wall before the island ends, where nothing has crumbled
const wav = (x, z) => (Math.sin(x * 0.61 + Math.sin(z * 0.43) * 1.7) + Math.sin(z * 0.57 + Math.sin(x * 0.37 + 2) * 1.9) + Math.sin((x + z) * 0.31 + 1.3)) / 3;

/** How far back the island goes here: its edge has come away in places. The top of the heap is cut by the same rule in GLSL (EDGES). near: metres to the nearest set piece. */
const edgeAt = (x, z, near) => EDGE - 0.95 * step(0.02, 0.42, wav(x * 1.9 + 5, z * 1.9 - 3)) * step(4.5, 6.5, near);
const EDGES = `uniform vec2 uAnc[12]; float lfWav(vec2 p) { return (sin(p.x * 0.61 + sin(p.y * 0.43) * 1.7) + sin(p.y * 0.57 + sin(p.x * 0.37 + 2.0) * 1.9) + sin((p.x + p.y) * 0.31 + 1.3)) / 3.0; }
  float lfEdge(vec2 p) { float n = 99.0; for (int i = 0; i < 12; i++) n = min(n, distance(p, uAnc[i])); return ${EDGE.toFixed(2)} - 0.95 * smoothstep(0.02, 0.42, lfWav(vec2(p.x * 1.9 + 5.0, p.y * 1.9 - 3.0))) * smoothstep(4.5, 6.5, n); }\n`;
const uAnc = { value: Array.from({ length: 12 }, () => new THREE.Vector2(1e4, 1e4)) };

// ------------------------------------------------------------------ where things go (the same for everyone with this seed)
const plans = new WeakMap();
function planOf(floor) {
  let p = plans.get(floor); if (p) return p; plans.set(floor, p = { floor });
  p.anchor = (floor.anchors || anchorsOf(floor)).map((a, i) => ({ ...a, room: floor.rooms[i] })); uAnc.value.forEach((v, i) => { const a = p.anchor[i]; v.set(a ? a.x : 1e4, a ? a.z : 1e4); });
  p.near = (x, z) => { let d = 99; for (const a of p.anchor) d = Math.min(d, Math.hypot(a.x - x, a.z - z)); return d; }; p.edge = (x, z) => edgeAt(x, z, p.near(x, z));
  // in the middle of the widest nothing somebody's bedroom goes by, its lamp still on
  p.adrift = []; for (const n of floor.rooms) { if (n.type !== 'gulf') continue; let best = null;
    for (let x = n.cx - n.r; x <= n.cx + n.r; x += 0.7) for (let z = n.cz - n.r; z <= n.cz + n.r; z += 0.7) { const near = Math.min(...floor.bridges.map(b => segDist(x, z, b.a, b.b) - b.w / 2)), k = Math.min(-sample(floor, floor.pit, x, z), near - 0.35, sample(floor, floor.rock, x, z) + 1.6) - 0.02 * Math.hypot(x - n.cx, z - n.cz); if (k > 1.7 && (!best || k > best.k)) best = { x, z, k, near }; }
    if (best) p.adrift.push({ x: best.x, z: best.z, y: -1.05, s: clamp(best.k / 3.05, 0.6, 1.15), rot: Math.PI / 4 }); }
  const boss = p.anchor[floor.rooms.length - 1], gulfs = floor.rooms.filter(n => n.type === 'gulf'), o1 = (floor.seed % 97) * 3.1;
  /** How high the heaps are here, 1 = the usual 4.2 m. */
  p.high = (x, z) => {
    let h = 1 + 0.24 * wav(x * 1.4 + o1, z * 1.4), open = step(0.02, 0.34, wav(x * 0.62 + 40, z * 0.62 + o1) + (gulfs.some(n => Math.hypot(x - n.cx, z - n.cz) < n.r + 4) ? 0.32 : 0)); h = lerp(h, 0.3, open);
    for (const a of p.anchor) { const d = Math.hypot(x - a.x, z - a.z); if (d < 8) h = lerp(a === boss ? 1.5 : 1.05, h, step(3, 8, d)); }
    const bx = x - boss.x, bz = z - boss.z, side = Math.abs(bx * boss.gz - bz * boss.gx), back = -(bx * boss.gx + bz * boss.gz);       // the boss's mountain: two shoulders with the lantern between
    if (back > -9 && side < 15) h = Math.max(h, 1 + 1.35 * step(1.5, 6.5, side) * step(15, 9, side));
    return h;
  };
  // how much lamplight falls on a place, 0..1: things keep their colours near a lamp and go dark and grey away from it
  const L = [...floor.lights.map(l => [l.x, l.z, 1]), ...p.anchor.map(a => [a.x, a.z, 1.5])]; p.lit = (x, z) => { let k = 0; for (const [a, b, s] of L) { const d = Math.hypot(a - x, b - z); if (d < 5.2 * s) k = Math.max(k, step(5.2 * s, 1.4 * s, d)); } return k; };
  return p;
}
// how far a heap's back wall lies behind the line that stops feet: furniture stands in front of it, each piece a little farther back than the one below
const lean = (x, y, z) => 0.0 - 0.5 * Math.min(1, y * 5) - 0.75 * y + 0.12 * wav(x * 2.1 + y * 2, z * 2.1) * y;

// ------------------------------------------------------------------ materials
const PARS = `varying vec4 vM; varying float vCutV;
#ifdef attribute
 attribute vec4 aM;
#endif
`;
// what would stand between the third-person camera and the hero opens like a curtain: a clean hole round the line of sight
const NEAR = `if (!isOrthographic) { vec3 lA = vec3(uHero.x, 1.3, uHero.y) - cameraPosition; float lL = dot(lA, lA); if (lL > 0.6) { vec3 lQ = vCave - cameraPosition; float lt = clamp(dot(lQ, lA) / lL, 0.0, 1.0); if (lt < 0.9) { float lk = (length(lQ - lA * lt) - mix(1.35, 0.75, lt)) / 0.22; if (lk < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))))) discard; } } }\n`;
// each stuff has a skin of its own (K.CLS, packed over the metal value): the weave is only for cloth
const SKIN = `float lmv = floor(vM.y * 255.0 + 0.5), lcl = floor(lmv / 32.0), lme = (lmv - lcl * 32.0) / 28.0, lHgt = 0.0; vec3 lfB = diffuseColor.rgb;\n`;
const FEEL = `{ float weave = lcl < 0.5 ? 1.0 : lcl > 5.5 && lcl < 6.5 ? 0.35 : 0.0; diffuseColor.rgb = lfB * mix(vec3(1.0), srfCol.rgb, weave); srfN1 *= weave; srfN2 *= weave; srfNrm.w = mix(1.0, srfNrm.w, weave);
  vec3 so = abs(vSrfO); vec2 pu = so.y > 0.7 ? vSrfP.xz : so.x > so.z ? vSrfP.zy : vSrfP.xy; float px = length(fwidth(pu)), fine = smoothstep(0.022, 0.004, px), mid = smoothstep(0.09, 0.02, px);
  float cu = length(fwidth(vNormal)) / max(length(fwidth(vCave)), 1e-4), worn = smoothstep(7.0, 16.0, cu) * smoothstep(0.03, 0.008, px);
  if (lcl > 0.5 && lcl < 1.5) { float g = caveNoise(pu * 62.0), s = caveNoise(pu * 6.0); diffuseColor.rgb *= mix(1.0, 0.80 + 0.36 * g, fine) * mix(1.0, 0.72 + 0.5 * s, mid); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + vec3(0.05, 0.036, 0.026), worn * (0.35 + 0.65 * s)); lHgt = g * 0.0022 * fine; }
  else if (lcl > 1.5 && lcl < 2.5) { vec2 q = pu.yx; if (so.y > 0.7) q = pu; float g = caveNoise(vec2(q.y * 34.0 + caveNoise(q * vec2(1.6, 5.0)) * 3.0, q.x * 1.9)), b = caveNoise(vec2(q.y * 7.0, q.x * 0.7)); diffuseColor.rgb *= mix(1.0, 0.70 + 0.52 * g, fine) * mix(1.0, 0.72 + 0.52 * b, mid); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + vec3(0.045, 0.03, 0.02), worn * 0.7); lHgt = g * 0.0016 * fine; }
  else if (lcl > 5.5 && lcl < 6.5) { float g = caveNoise(pu * 85.0) * 0.6 + caveNoise(pu * 38.0) * 0.4; diffuseColor.rgb *= mix(1.0, 0.66 + 0.66 * g, fine) * (0.86 + 0.28 * caveNoise(pu * 5.0)); lHgt = g * 0.006 * fine; }
  else if (lcl > 4.5 && lcl < 5.5) diffuseColor.rgb *= 0.86 + 0.24 * caveNoise(pu * 9.0); }\n`;
const FINISH = `if (lHgt > 0.0) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(lHgt) * r1 + dFdy(lHgt) * r2)); }
  roughnessFactor = lcl > 2.5 && lcl < 3.5 ? 0.26 : lcl > 3.5 && lcl < 4.5 ? clamp(vM.x, 0.12, 0.3) : clamp(vM.x * (0.75 + 0.25 * roughnessFactor), 0.08, 1.0); metalnessFactor = lme;
  if (lcl > 6.5) { float fc = abs(dot(normalize(normal), isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition))); totalEmissiveRadiance += mix(vec3(0.62, 0.17, 0.025), vec3(2.5, 1.45, 0.52), pow(fc, 2.2)) * (0.92 + 0.08 * sin(uTimeC * 1.3)) * LAMP; diffuseColor.rgb *= 0.2; }
  totalEmissiveRadiance += diffuseColor.rgb * vM.z * GLOW;`;
// the light of the stars lies on whatever looks up, so that a heap without a lamp is a dark blue hill and not a hole in the picture
const MOON = `reflectedLight.indirectDiffuse += (diffuseColor.rgb * 0.75 + 0.06) * vec3(0.15, 0.17, 0.52) * smoothstep(0.05, 1.0, dot(normal, (viewMatrix * vec4(-0.33, 0.9, -0.28, 0.0)).xyz)) * MK;`;
const RIM = `float rm = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.62, 0.62, 1.35) * rm * (0.45 + (isOrthographic ? 0.0 : 1.5) * smoothstep(1.8, 4.2, vCave.y)); if (!isOrthographic) reflectedLight.indirectDiffuse += (diffuseColor.rgb * 0.9 + 0.012) * vec3(0.19, 0.16, 0.40) * (0.35 + 0.65 * clamp(dot(normal, (viewMatrix * vec4(0.45, 0.55, 0.70, 0.0)).xyz), 0.0, 1.0)) * smoothstep(-1.0, 1.5, vCave.y);`;      // (inside the maze the stars are the only light on many a heap: they must be enough to read it by)
// on the camera's side a heap is a dark frame, not one more picture
const FRAME = `{ float ck = smoothstep(0.24, 0.8, vCutV); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.75, 0.7, 1.15), diffuseColor.rgb, 0.45 + 0.55 * ck) * mix(0.42, 1.0, ck); }\n`;
// the bare back of an island, where nothing lies: four grounds torn off beside each other (boards, carpet, tiles over screed, a papered wall lying down), dark towards the nothing, with a thread of light along the inner edge
const BACK = `{ float bd0 = -caveField(vCave.xz).r; vec2 bq = vec2(vCave.x * 0.8 + vCave.z * 0.6, vCave.z * 0.8 - vCave.x * 0.6); float bk = caveNoise(vCave.xz / 6.5 + 3.0) + (caveNoise(vCave.xz * 1.9) - 0.5) * 0.10, bn = caveNoise(bq * 5.0); vec3 bc;
  if (bk < 0.40) { float bi = floor(bq.x / 0.34), bh = caveHash(vec2(bi, 3.0)), bz = bq.y / 2.6 + bh * 7.0, bf = fract(bq.x / 0.34), be = min(min(bf, 1.0 - bf) * 0.34, min(fract(bz), 1.0 - fract(bz)) * 2.6), b2 = caveHash(vec2(bi, floor(bz))); bc = mix(vec3(0.040, 0.026, 0.060), mix(vec3(0.150, 0.088, 0.120), vec3(0.235, 0.135, 0.125), b2) * (0.6 + 0.6 * caveNoise(bq * vec2(9.0, 1.3))), smoothstep(0.004, 0.022, be)); if (b2 < 0.14) bc = vec3(0.045, 0.030, 0.070); }
  else if (bk < 0.54) { bc = mix(vec3(0.185, 0.052, 0.105), vec3(0.240, 0.085, 0.115), step(0.5, fract(bq.x * 1.1)) * step(0.5, fract(bq.y * 1.1))) * (0.65 + 0.6 * bn); float bs = abs(bd0 - 1.62); bc = mix(bc, vec3(0.36, 0.215, 0.10), step(abs(bs - 0.10), 0.028)); vec2 bw = abs(fract(bq * 1.1) - 0.5); bc = mix(bc, vec3(0.31, 0.17, 0.13), step(bw.x + bw.y, 0.11)); }
  else if (bk < 0.68) { vec2 bt = bq / 0.46, bg = floor(bt), bf = fract(bt); float bh = caveHash(bg + 5.0), be = min(min(bf.x, 1.0 - bf.x), min(bf.y, 1.0 - bf.y)); bc = mix(vec3(0.105, 0.115, 0.200), vec3(0.250, 0.215, 0.270), mod(bg.x + bg.y, 2.0)) * (0.8 + 0.35 * bh) * smoothstep(0.01, 0.05, be); if (bh < 0.30) bc = vec3(0.120, 0.098, 0.128) * (0.6 + 0.7 * bn); }
  else { float bs = step(0.5, fract(bq.x / 0.5)); bc = mix(vec3(0.175, 0.120, 0.245), vec3(0.245, 0.155, 0.235), bs); vec2 bf = vec2(fract(bq.x / 0.5) - 0.5, fract(bq.y / 0.42) - 0.5); bc = mix(bc, vec3(0.34, 0.215, 0.20), smoothstep(0.03, 0.0, length(bf * vec2(0.5, 0.42)) - 0.045)); bc *= 0.65 + 0.5 * bn; if (caveNoise(bq * 1.7 + 9.0) > 0.68) bc = vec3(0.20, 0.165, 0.185) * (0.6 + 0.6 * bn); }
  diffuseColor.rgb = bc * mix(1.0, 0.30, smoothstep(1.45, 2.45, bd0)); }\n`, BACKLIT = 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.26, 0.26, 0.58); { float lip = smoothstep(1.75, 1.2, -caveField(vCave.xz).r); reflectedLight.indirectDiffuse += lip * (vec3(0.022, 0.018, 0.058) + diffuseColor.rgb * vec3(0.55, 0.45, 0.9)); }';
// down under the islands everything goes over into the dark blue of the nothing
const DUSK = `{ float dk = smoothstep(-0.6, -6.5, vCave.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.026, 0.085), dk * 0.85); }\n`;
// the dark at the back of a heap: hints of more. Boxes and cases tumbled over each other at every angle, never in rows
const PILE = `varying float vCutV; vec3 pile(vec2 p) { vec3 c = vec3(0.012, 0.010, 0.026); float top = -1.0;
  for (int l = 0; l < 2; l++) { float s = l == 0 ? 1.5 : 0.85; vec2 q = p / s + float(l) * 7.3, g = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = g + vec2(float(i), float(j)); float h = caveHash(k + 3.1), h2 = caveHash(k + 17.7), h3 = caveHash(k * 1.7 + 41.0); if (h3 < 0.25) continue; vec2 d = q - k - vec2(0.2 + 0.6 * h, 0.2 + 0.6 * h2); float a = (h - 0.5) * 1.3 + (h2 > 0.8 ? 1.5 : 0.0), co = cos(a), si = sin(a); d = vec2(d.x * co - d.y * si, d.x * si + d.y * co); vec2 b = vec2(0.34 + 0.28 * h2, 0.16 + 0.22 * h3); vec2 e = abs(d) - b; float m = -max(e.x, e.y) * s, z = float(l) + h3; if (m < 0.0 || z < top) continue; top = z;
      vec3 t = h < 0.3 ? vec3(0.085, 0.060, 0.155) : h < 0.6 ? vec3(0.135, 0.070, 0.095) : h < 0.85 ? vec3(0.055, 0.070, 0.135) : vec3(0.160, 0.110, 0.085); float st = smoothstep(0.02, 0.0, abs(abs(d.x) - b.x * 0.55) * s - 0.03); c = t * (0.35 + 0.65 * smoothstep(0.0, 0.05, m)) * (1.0 - 0.45 * st) * (0.55 + 0.6 * smoothstep(-b.y, b.y, d.y)) * 0.62; } }
  return c; }
`;
const lost = (ctx, key, o = {}, params = {}) => ctx.material({ surface: 'srfw_canvas', key: 'laf2-' + key, uniforms: o.uniforms, pars: PARS + (o.pars || ''), vertex: 'vM = aM; vCutV = 1.0;\n' + (o.vertex || ''), fragment: NEAR + SKIN + (o.fragment || ''), rough: FEEL, emissive: FINISH.replace('GLOW', (o.glow ?? 2.2).toFixed(2)).replace('LAMP', (o.lamp ?? 1).toFixed(2)) + (o.emissive || ''), light: MOON.replace('MK', (o.moon ?? 1).toFixed(2)) + RIM + (o.light || '') }, params);

// a sky without a ground: from above layers of stars deep under the islands, from the ground a whole sphere of them
const SKY = /* glsl */`uniform float uMoon;
  float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.3 + 3.0) * 0.15; }
  vec3 tone(float k) { return k < 0.6 ? vec3(0.85, 0.8, 1.0) : k < 0.85 ? vec3(1.0, 0.72, 0.8) : vec3(1.0, 0.83, 0.5); }
  vec3 cellStars(vec2 p, float r, float t) { vec2 i = floor(p), f = fract(p); vec3 o = vec3(0.0); float a = h2(i), b = h2(i + 31.7), k = h2(i + 77.1); if (k > 0.55) return o; vec2 d = f - 0.2 - 0.6 * vec2(a, b); float s = r * (0.35 + b), l = length(d);
    float g = smoothstep(s, 0.0, l); g = g * g; float cr = a > 0.8 ? smoothstep(s * 0.22, 0.0, abs(d.x)) * smoothstep(s * 3.0, 0.0, abs(d.y)) + smoothstep(s * 0.22, 0.0, abs(d.y)) * smoothstep(s * 3.0, 0.0, abs(d.x)) : 0.0; return tone(b) * (g + cr * 0.5) * (0.65 + 0.35 * sin(t * (0.6 + a * 1.6) + b * 40.0)); }
  vec3 domeStars(vec3 d, float s, float r, float t) { vec3 q = d * s, i = floor(q), o = vec3(0.0); vec3 h = h3(i); if (h.z > 0.5) return o; vec3 c = i + 0.25 + 0.5 * h; c = normalize(c) * s; float l = length(q - c); float g = smoothstep(r * (0.4 + h.x), 0.0, l); return tone(h.y) * g * g * (0.65 + 0.35 * sin(t * (0.5 + h.x * 1.8) + h.y * 40.0)); }
  vec3 dome(vec3 d, float t) {
    float ca = cos(t * 0.006), sa = sin(t * 0.006); vec3 r = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca);
    float up = d.y, neb = (fb(r.xy * 2.3 + 3.0) + fb(r.yz * 2.3 + 9.0) + fb(r.zx * 2.3)) / 3.0, band = exp(-abs(up - 0.03 - 0.30 * (neb - 0.5)) * 7.0);
    vec3 c = mix(vec3(0.012, 0.009, 0.045), vec3(0.016, 0.012, 0.062), smoothstep(-0.6, 0.9, up)); c += vec3(0.165, 0.052, 0.100) * band * (0.10 + neb * 1.4); c += vec3(0.30, 0.13, 0.12) * pow(band, 6.0) * 0.38; c += vec3(0.034, 0.022, 0.118) * smoothstep(0.46, 0.68, neb) * 1.15;
    c += domeStars(r, 26.0, 0.13, t) * 1.1 + domeStars(r.yzx, 60.0, 0.17, t) * 0.7 + domeStars(r.zxy, 13.0, 0.09, t) * 2.6;
    // the moon is somebody's watch
    vec3 m = normalize(vec3(-0.62, 0.40, -0.80)), mx = normalize(cross(vec3(0, 1, 0), m)), my = cross(m, mx); vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.155; float l = length(q), fr = step(0.0, dot(d, m)); if (fr > 0.5 && l < 5.0) { c += vec3(0.42, 0.20, 0.22) * exp(-max(l - 1.0, 0.0) * 1.7) * 0.42 * uMoon; float disc = smoothstep(1.0, 0.97, l); vec3 f = mix(vec3(0.95, 0.70, 0.50), vec3(0.62, 0.40, 0.50), fb(q * 1.6 + 4.0)) * (1.0 - 0.35 * l * l); float a = atan(q.x, q.y), tk = abs(fract(a / 6.2832 * 12.0 + 0.5) - 0.5) * l * 0.52; f *= 1.0 - 0.72 * smoothstep(0.035, 0.015, tk) * step(0.76, l) * step(l, 0.88); f *= 1.0 - 0.7 * smoothstep(0.03, 0.0, abs(l - 0.94));
      vec2 h = vec2(q.x * 0.5 + q.y * 0.866, q.y * 0.5 - q.x * 0.866), w = vec2(q.x * 0.94 - q.y * -0.34, q.y * 0.94 - q.x * 0.34); f *= 1.0 - 0.75 * max(smoothstep(0.045, 0.02, abs(h.y)) * step(0.0, h.x) * step(h.x, 0.5), smoothstep(0.035, 0.015, abs(w.x)) * step(0.0, w.y) * step(w.y, 0.72)); c = mix(c, f * 0.8, disc * uMoon); }
    return c; }
  vec3 deep(vec3 o, vec3 d, float t) { vec3 c = vec3(0.012, 0.009, 0.040);
    vec2 a = o.xz + d.xz * ((-34.0 - o.y) / d.y); float neb = fb(a / 17.0 + t * 0.008), n = fb(a / 7.0 - t * 0.012 + 5.0); c += mix(vec3(0.026, 0.016, 0.092), vec3(0.105, 0.034, 0.088), smoothstep(0.38, 0.72, n)) * smoothstep(0.40, 0.80, neb) * 1.6;
    c += cellStars((o.xz + d.xz * ((-40.0 - o.y) / d.y)) / 1.1 + t * 0.010, 0.05, t) * 0.8; c += cellStars((o.xz + d.xz * ((-22.0 - o.y) / d.y)) / 2.3 - t * 0.016 + 9.0, 0.045, t) * 1.5; c += cellStars((o.xz + d.xz * ((-11.0 - o.y) / d.y)) / 5.0 + t * 0.012 + 4.0, 0.035, t) * 2.4; return c; }`;
const skyU = { uT: { value: 0 }, uMoon: { value: 1 } };
const nothing = ctx => ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...skyU }, depthTest: false, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vO, vD; void main() { mat3 R = transpose(mat3(viewMatrix)); vec2 q = position.xy; if (isOrthographic) { vO = cameraPosition + R * vec3((q.x - projectionMatrix[3][0]) / projectionMatrix[0][0], (q.y - projectionMatrix[3][1]) / projectionMatrix[1][1], 0.0); vD = R * vec3(0, 0, -1); } else { vO = cameraPosition; vD = R * vec3(q.x / projectionMatrix[0][0], q.y / projectionMatrix[1][1], -1.0); } gl_Position = vec4(q, 0.5, 1.0); }`,
  fragmentShader: `uniform float uT; varying vec3 vO, vD; ${SKY} void main() { gl_FragColor = vec4(isOrthographic ? deep(vO, normalize(vD), uT) : dome(normalize(vD), uT), 1.0); }` }));
// what is behind a lost door: more of it, brighter
const behindDoor = ctx => ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...skyU }, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vU; varying vec3 vP, vC; void main() { vU = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = w.xyz; vC = instanceMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uT; varying vec2 vU; varying vec3 vP, vC; ${SKY} void main() { vec3 d = isOrthographic ? normalize(vec3(-0.6, -0.55, -0.6)) : normalize(vP - cameraPosition); vec2 p = vU * vec2(1.06, 2.28), q = p + d.xy * 0.9 + vC.xz; float e = min(min(vU.x, 1.0 - vU.x) * 1.06, min(vU.y, 1.0 - vU.y) * 2.28);
    float n = fb(q * 1.6 + uT * 0.05), m = fb(q * 3.0 - uT * 0.07 + n); vec3 c = mix(vec3(0.05, 0.03, 0.20), vec3(0.62, 0.20, 0.42), smoothstep(0.3, 0.75, n)) + vec3(1.0, 0.62, 0.30) * smoothstep(0.55, 0.85, m) * 0.8; c += cellStars(q * 5.0, 0.12, uT) * 2.4 + cellStars(q * 2.2 + 5.0, 0.07, uT) * 3.0; c += vec3(1.0, 0.72, 0.55) * smoothstep(0.16, 0.0, e) * 0.9; gl_FragColor = vec4(c, 1.0); }` }));

// ---- the ground: floorboards, carpet and tiles, each in its own place; soft edges between them run through the halls. Quieter and darker than what stands on it
const LINT = `float li = smoothstep(-0.5, 0.7, cf.b + (caveNoise(vCave.xz * 2.6) - 0.5) * 1.6); float lf = caveNoise(vCave.xz * 9.0) * 0.5 + caveNoise(vCave.xz * vec2(23.0, 19.0)) * 0.5; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.080, 0.070, 0.135), vec3(0.25, 0.21, 0.33), lf), li * 0.82);`;
// the lantern's light on the claims desk's plaza: it leaves the paper upside down, as through a pinhole, crosses the floor and comes to lie the right way up for the camera above,
// wider and softer the farther it has come, with the shadow of every hoop in it, and it swings when the lantern does. uAsk: the way to the lantern
const MARK = `float gold = 0.0, soft = 0.0, puls = 0.0; vec2 bd = vCave.xz - uBoss.xy; float br = length(bd), R = br / uBoss.z;
    if (R < 1.06) { float L0 = uBoss.z * 1.28, t = (uBoss.z + 0.4 - dot(bd, uAsk)) / L0, wide = 0.66 + 0.46 * t, sw = sin(uTimeC * 0.6) * 0.030; vec2 u = vec2(dot(bd, vec2(-uAsk.y, uAsk.x)) / (L0 / 1.30 * wide) + sw * t, 0.80 - t * 1.30); vec2 q = u - vec2(0.0, 0.27); float an = atan(q.y, q.x); float inArc = step(-0.95, an) + step(an, -3.05), qd = inArc > 0.5 ? abs(length(q) - 0.30) : 9.0; qd = min(qd, length(q - vec2(-0.30, 0.0)));
      vec2 e1 = vec2(0.175, 0.026), e2 = vec2(0.0, -0.13), pa = u - e1, ba = e2 - e1; qd = min(qd, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0))); qd = min(qd, length(vec2(u.x, u.y - clamp(u.y, -0.27, -0.13)))); float stem = qd - 0.068; qd = min(stem, length(u - vec2(0.0, -0.50)) - 0.088);
      float bl = 0.010 + 0.030 * smoothstep(0.1, 1.2, t), fall = mix(1.25, 0.62, smoothstep(0.05, 1.1, t)), hoop = inArc > 0.5 && u.y > 0.02 ? abs(fract(an * 2.35 + 0.2) - 0.5) / 2.35 * 0.30 : u.y > -0.36 ? abs(fract(u.y * 7.5 + 0.35) - 0.5) / 7.5 : min(abs(u.x), abs(u.y + 0.5));
      gold = smoothstep(bl, -bl, qd) * fall * mix(0.26, 1.0, smoothstep(0.006, 0.013 + bl * 0.5, hoop)); soft = exp(-max(qd, 0.0) * 4.6) * fall + 0.35 * smoothstep(0.62, 0.0, abs(u.x)) * smoothstep(1.15, 0.0, t); puls = pow(0.5 + 0.5 * sin(uTimeC * 1.25 - br * 0.85), 6.0); }\n`;
const FLOORS = [
  { surface: 'srfw_planks', params: { roughness: 0.7 }, code: `
    diffuseColor.rgb = mix(vec3(0.090, 0.050, 0.062), vec3(0.170, 0.090, 0.088), caveNoise(vCave.xz / vec2(5.0, 1.1))); float wear = smoothstep(0.45, 0.8, caveNoise(vCave.xz / 2.7 + 3.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.088, 0.145), wear * 0.55);` },
  { surface: 'srfw_cloth', params: { roughness: 1 }, code: `
    vec2 q = vec2(vCave.x + vCave.z, vCave.z - vCave.x) * 0.7071 / 1.7, g = floor(q), f = fract(q) - 0.5; float odd = mod(g.x + g.y, 2.0), rr = length(f), an = atan(f.y, f.x), pet = 0.30 + 0.085 * cos(an * 8.0), di = abs(f.x) + abs(f.y);
    vec3 base = mix(vec3(0.110, 0.034, 0.078), vec3(0.052, 0.042, 0.135), odd); float fw = fwidth(rr) + 0.012;
    vec3 k = base; k = mix(k, base * 1.55 + vec3(0.014, 0.005, 0.014), smoothstep(fw, 0.0, abs(rr - pet) - 0.018)); k = mix(k, vec3(0.23, 0.125, 0.075), smoothstep(fw, 0.0, abs(rr - 0.15) - 0.012)); k = mix(k, vec3(0.20, 0.075, 0.110), smoothstep(fw, 0.0, rr - 0.075));
    k = mix(k, vec3(0.185, 0.105, 0.072), smoothstep(fw, 0.0, abs(di - 0.46) - 0.010)); k = mix(k, vec3(0.16, 0.12, 0.23), smoothstep(fw, 0.0, length(abs(f) - 0.5) - 0.07)); diffuseColor.rgb = k * (0.72 + 0.4 * caveNoise(vCave.xz / 1.9)); diffuseColor.rgb = mix(diffuseColor.rgb, base * 0.75, smoothstep(0.55, 0.85, caveNoise(vCave.xz / 3.1 + 11.0)) * 0.7);` },
  { surface: 'srfw_stone_smooth', params: { roughness: 0.4 }, code: `
    vec2 q = vCave.xz / 0.95, g = floor(q), f = fract(q); float ed = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), hh = caveHash(g), ck = mod(g.x + g.y, 2.0); vec3 k = mix(vec3(0.072, 0.060, 0.145), vec3(0.150, 0.118, 0.198), ck) * (0.80 + 0.32 * hh); float trim = 0.0; ${MARK}
    if (R < 1.06) { float a = atan(bd.y, bd.x) / 6.2832 + 0.5, w = 0.05 / uBoss.z * 1.0;
      if (R < 0.52) { k = mix(vec3(0.040, 0.032, 0.115), vec3(0.075, 0.050, 0.150), caveNoise(bd * 1.4)); ed = 1.0; }
      else { float ring = R < 0.70 ? 2.0 : R < 0.88 ? 3.0 : 4.0, r0 = ring < 2.5 ? 0.52 : ring < 3.5 ? 0.70 : 0.88, r1 = ring < 2.5 ? 0.70 : ring < 3.5 ? 0.88 : 1.06, seg = ring < 2.5 ? 24.0 : 36.0, sa = fract(a * seg), si = floor(a * seg); hh = caveHash(vec2(ring, si)); ck = mod(si + ring, 2.0);
        ed = min(min(sa, 1.0 - sa) / seg * 6.2832 * br, min(R - r0, r1 - R) * uBoss.z); k = mix(vec3(0.062, 0.048, 0.140), vec3(0.135, 0.092, 0.160), ck) * (0.8 + 0.3 * hh); if (ring > 1.5 && ring < 2.5) k = mix(vec3(0.150, 0.054, 0.090), vec3(0.092, 0.036, 0.082), ck); if (ring > 3.5) k = mix(vec3(0.105, 0.072, 0.070), vec3(0.058, 0.045, 0.125), ck);
        if (ring > 2.5 && ring < 3.5) { vec2 tg = vec2((sa - 0.5) / seg * 6.2832 * br, (R - 0.79) * uBoss.z); vec2 ab = abs(tg); float td = max(max(ab.x - 0.36, ab.y - 0.62), (ab.x + (-tg.y) - 0.76) * 0.707); float tf = fwidth(td) + 0.004, tn = smoothstep(tf, -tf, td) * smoothstep(-tf, tf, length(tg - vec2(0.0, -0.44)) - 0.08), ink = step(ab.x, 0.22) * (step(abs(tg.y - 0.02), 0.035) + step(abs(tg.y - 0.18), 0.035) + step(abs(tg.y - 0.34), 0.035)); k = mix(k, vec3(0.26, 0.165, 0.085) * (1.0 - 0.6 * ink), tn); trim = max(trim, tn * (1.0 - ink) * (0.05 + 0.40 * pow(puls, 1.5))); } }
      float ln = min(abs(R - 0.52), min(abs(R - 0.70), min(abs(R - 0.88), abs(R - 1.045)))) * uBoss.z, lf2 = fwidth(ln) + 0.004, lne = smoothstep(0.045 + lf2, 0.045 - lf2, ln); k = mix(k, vec3(0.42, 0.25, 0.095), lne); trim = max(trim, lne * (0.08 + 0.8 * puls)); }
    diffuseColor.rgb = mix(vec3(0.026, 0.021, 0.052), k, smoothstep(0.012, 0.035, ed)) * (0.8 + 0.3 * caveNoise(vCave.xz / 2.4));`,
    emissive: `if (R < 1.06) { float bth = 0.72 + 0.28 * sin(uTimeC * 1.1); vec3 fl = 0.045 + diffuseColor.rgb; float edgeR = smoothstep(1.06, 0.98, R); totalEmissiveRadiance += vec3(1.0, 0.50, 0.135) * trim * 0.95 + edgeR * bth * (fl * vec3(9.5, 4.9, 1.45) * gold + fl * vec3(2.3, 1.0, 0.28) * soft); }`,
    // the shadows of what goes round overhead go round on the ground
    light: `if (R < 1.06) { float sh = 1.0; for (int i = 0; i < 2; i++) { float n = i == 0 ? 7.0 : 5.0, A = atan(bd.y, bd.x) - uTimeC * (i == 0 ? 0.13 : -0.09), s1 = (fract(A / 6.2832 * n) - 0.5) / n * 6.2832 * br, w = br - uBoss.z * (i == 0 ? 0.74 : 0.47); float id = floor(A / 6.2832 * n); sh *= 1.0 - 0.5 * smoothstep(1.15, 0.45, length(vec2(s1, w) * vec2(0.8 + 0.5 * caveHash(vec2(id, 3.0)), 1.1))); } reflectedLight.indirectDiffuse *= sh; }` },
];
const floorMat = (ctx, t) => { const F = FLOORS[t], b = ctx.floor.plaza; return ctx.material({ surface: F.surface, key: 'laf2-floor' + t, uniforms: { uBoss: { value: new THREE.Vector3(b.x, b.z, b.r) }, uAsk: { value: new THREE.Vector2(Math.cos(ctx.floor.ask.a), Math.sin(ctx.floor.ask.a)) } },
  pars: 'uniform vec3 uBoss; uniform vec2 uAsk; varying vec3 vW;\n#ifdef attribute\n attribute vec3 aW;\n#endif\n', vertex: 'vW = aW;',
  // round a hole the floor is broken off: pale splinters, a lit rim, and then stars
  fragment: `float own = vW[${t}], other = max(vW[${(t + 1) % 3}], vW[${(t + 2) % 3}]); if (own < other - 0.02) discard; vec3 cf = caveField(vCave.xz); ${F.code}
    diffuseColor.rgb *= smoothstep(-0.02, 0.10, own - other) * 0.6 + 0.4; ${LINT} diffuseColor.rgb *= mix(0.36, 1.0, smoothstep(-0.1, 1.5, cf.r)) * mix(0.55, 1.0, smoothstep(0.1, 1.1, cf.g)); { float sd = caveSolid(vCave.xz); diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.1, 0.5, sd)); }
    float rimE = smoothstep(0.17, 0.05, cf.g - 0.16 * caveNoise(vCave.xz * vec2(5.0, 4.0)) + 0.03); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.27, 0.40), rimE * 0.85);`,
  // lint is full of static: small sparks where feet have just been
  emissive: `totalEmissiveRadiance += vec3(0.16, 0.11, 0.30) * rimE * 0.35; vec2 sc = floor(vCave.xz * 7.0); float sk = caveHash(sc + floor(uTimeC * 9.0)); totalEmissiveRadiance += vec3(0.55, 0.7, 1.6) * li * step(0.988, sk) * smoothstep(2.6, 0.4, distance(vCave.xz, uHero.xy)) * smoothstep(0.5, 0.2, length(fract(vCave.xz * 7.0) - 0.5)); ${F.emissive || ''}`,
  light: F.light || '' }, F.params); };
// ---- what a floor is made of, seen where it is torn off: covering, boards, joists, and the wallpaper of the room below hanging down in rags
const TORN = `{ vec3 tn = abs(normalize(cross(dFdx(vCave), dFdy(vCave)))); float u = tn.x > tn.z ? vCave.z : vCave.x, y = -vCave.y, rag = 0.85 + 1.5 * caveNoise(vec2(u * 0.8, 3.0)) + 0.35 * caveNoise(vec2(u * 4.0, 9.0)); if (y > rag) discard;
  vec3 k; float n = caveNoise(vec2(u * 3.0, y * 9.0)); if (y < 0.07) k = vec3(0.34, 0.20, 0.30) * (0.8 + 0.4 * n); else if (y < 0.22) { float s = fract(u / 0.42); k = vec3(0.40, 0.235, 0.165) * (0.65 + 0.6 * caveHash(vec2(floor(u / 0.42), 1.0))) * smoothstep(0.0, 0.07, min(s, 1.0 - s)); }
  else if (y < 0.55) { float s = abs(fract(u / 1.6 + 0.3 * caveHash(vec2(floor(u / 1.6), 4.0))) - 0.5) * 1.6; k = s < 0.13 ? vec3(0.34, 0.20, 0.14) * (0.75 + 0.4 * n) : mix(vec3(0.120, 0.070, 0.115), vec3(0.150, 0.090, 0.110), smoothstep(0.30, 0.55, y)) * (0.6 + 0.7 * caveNoise(vec2(u * 7.0, y * 16.0))); }
  else { float st = step(0.5, fract(u / 0.62)); k = mix(vec3(0.150, 0.100, 0.215), vec3(0.205, 0.115, 0.185), st); vec2 f = vec2(fract(u / 0.62) - 0.5, fract(y / 0.5) - 0.5); k = mix(k, vec3(0.30, 0.19, 0.20), smoothstep(0.02, 0.0, length(f * vec2(0.62, 0.5)) - 0.05)); k *= 0.6 + 0.5 * n; if (y < 0.66) k = vec3(0.30, 0.19, 0.16) * (0.7 + 0.4 * n); k = mix(k, vec3(0.42, 0.36, 0.40), smoothstep(0.10, 0.02, rag - y)); }
  diffuseColor.rgb = k; }`;
const still = ctx => ctx.lostMat ||= lost(ctx, 'still');

// ------------------------------------------------------------------ stamping: many things into a few big meshes
const V8 = new THREE.Vector3();
/** Move a stamp so that its front lies `lim` metres out from a wall at (x, z) with normal (gx, gz). back: also pull it forward if it is behind that. */
function snug(m, g, x, z, gx, gz, lim, both) {
  const b = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), e = m.elements, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, cz = (b.min.z + b.max.z) / 2, hx = (b.max.x - b.min.x) / 2, hy = (b.max.y - b.min.y) / 2, hz = (b.max.z - b.min.z) / 2, X = e[0] * gx + e[2] * gz, Y = e[4] * gx + e[6] * gz, Z = e[8] * gx + e[10] * gz;
  const front = (e[12] - x) * gx + (e[14] - z) * gz + cx * X + cy * Y + cz * Z + Math.abs(X) * hx + Math.abs(Y) * hy + Math.abs(Z) * hz, d = lim - front; if (d < 0 || both) { e[12] += gx * d; e[14] += gz * d; } return m;
}
class Stamps {
  constructor(size = 13) { this.size = size; this.cells = new Map(); this.n = 0; this.t = 0; }
  /** g: a geometry of the kit. m: Matrix4. tint: Color. sh: how dark. o.a: [nx, nz] of the wall it lies on; o.kind: 0 a thing in the face of a heap,
   *  1 on top of it, 0.5 squashed as one; o.h: how far up the wall it reaches (0..1), or how high the wall is (10 m = 1); o.first: 0..1, drawn before others far away. */
  put(g, m, tint, sh = 1, o = {}) { const e = m.elements, k = Math.floor(e[12] / this.size) + ',' + Math.floor(e[14] / this.size), rnd = (Math.imul(this.n * 7919 + 13, 2654435761) >>> 0) / 4294967296; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push({ g, e: [...e], r: (tint ? tint.r : 1), gg: (tint ? tint.g : 1), b: (tint ? tint.b : 1), sh, a: o.a, w: o.kind ?? o.sway ?? 0, h: o.h || 0, rnd: o.stay ? 1 : o.go ? 0 : rnd, ax: o.ax ?? e[12], az: o.az ?? e[14], o: o.first != null ? o.first + rnd * 0.2 : 0.3 + rnd * 0.7 }); this.n++; this.t += g.index.count / 3; }
  build(ctx, material, { cast = false, name = 'lost', cut = true } = {}) {
    const out = [];
    for (const list of this.cells.values()) {
      if (cut) list.sort((a, b) => a.o - b.o);              // far away only the first part of a heap is drawn: the big things
      let nv = 0, ni = 0; for (const s of list) { nv += s.g.attributes.position.count; ni += s.g.index.count; }
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), Q = new Uint16Array(nv * 4), A = new Int8Array(nv * 4), O = cut ? new Int8Array(nv * 4) : null, Z = new Uint8Array(nv * 4), I = new Uint32Array(ni); let v = 0, i = 0;
      for (const s of list) {
        const p = s.g.attributes.position.array, n = s.g.attributes.normal.array, c = s.g.attributes.color.array, m = s.g.attributes.aM.array, idx = s.g.index.array, e = s.e, base = v, k = 127 / Math.hypot(e[0], e[1], e[2]), an = s.a ? s.a[0] * 127 : 0, bn = s.a ? s.a[1] * 127 : 0, ax = Math.round(s.ax * 4) / 4, az = Math.round(s.az * 4) / 4, S = 65535 * s.sh, hq = Math.max(-127, Math.min(127, s.h * 127)), rq = s.rnd * 254 - 127, w = s.w * 255;
        for (let j = 0, q = 0; j < p.length; j += 3, q += 4, v++) {
          const x = p[j], y = p[j + 1], z = p[j + 2], X = n[j], Y = n[j + 1], W = n[j + 2], t = m[q + 3] > 100, v3 = v * 3, v4 = v * 4, px = e[0] * x + e[4] * y + e[8] * z + e[12], pz = e[2] * x + e[6] * y + e[10] * z + e[14];
          P[v3] = px; P[v3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[v3 + 2] = pz;
          N[v4] = (e[0] * X + e[4] * Y + e[8] * W) * k; N[v4 + 1] = (e[1] * X + e[5] * Y + e[9] * W) * k; N[v4 + 2] = (e[2] * X + e[6] * Y + e[10] * W) * k;
          Q[v4] = Math.min(65535, c[j] * (t ? s.r : 1) * S); Q[v4 + 1] = Math.min(65535, c[j + 1] * (t ? s.gg : 1) * S); Q[v4 + 2] = Math.min(65535, c[j + 2] * (t ? s.b : 1) * S); Q[v4 + 3] = 65535;
          Z[v4] = m[q]; Z[v4 + 1] = m[q + 1]; Z[v4 + 2] = m[q + 2]; Z[v4 + 3] = w; A[v4] = an; A[v4 + 1] = bn; if (O) { O[v4] = clamp((ax - px) / 7 * 127, -127, 127); O[v4 + 1] = clamp((az - pz) / 7 * 127, -127, 127); O[v4 + 2] = hq; O[v4 + 3] = rq; }
        }
        for (let j = 0; j < idx.length; j++) I[i++] = idx[j] + base;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(Q, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(Z, 4, true)); g.setAttribute('aN', new THREE.BufferAttribute(A, 4, true)); if (O) g.setAttribute('aO', new THREE.BufferAttribute(O, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const o = new THREE.Mesh(g, material); o.castShadow = cast; o.receiveShadow = true; o.name = 'cave:' + name; o.matrixAutoUpdate = false; ctx.add(ctx.own(o)); out.push(o);
    }
    return out;
  }
}
// from above, a heap on the camera's side is cut down thing by thing: what is higher than it may be is gone, what lies on top comes down with it, nothing is flattened
const CUTTER = { pars: '#ifdef attribute\n attribute vec2 aN; attribute vec4 aO;\n#endif\n', vertex: `{ vec2 anc = floor((position.xz + aO.xy * 7.0) * 4.0 + 0.5) * 0.25; float rnd = aO.w * 0.5 + 0.5, kd = aM.w; bool on = uCut > 0.5 && dot(aN, aN) > 0.1;
  if (on) { float c = caveCut(aN, kd > 0.4 && kd < 0.6 ? position.xz : anc); vCutV = kd > 0.9 && rnd > 0.99 ? max(c, 0.62) : c;
    if (kd > 0.4 && kd < 0.6) { if (position.y > 0.0) transformed.y *= c; }
    else if (kd > 0.9) { transformed.y -= aO.z * 10.0 * (1.0 - c); if (c < 0.6 && rnd < 0.55) transformed = vec3(anc.x, -60.0, anc.y); }
    else if (aO.z > c + 0.1 || (c < 0.6 && rnd < 0.3 && aO.z > 0.0)) transformed = vec3(anc.x, -60.0, anc.y); }
  if (position.y < 0.0 && aO.z < 0.0) { float k = min(1.0, -aO.z * 4.0); transformed.y += sin(uTimeC * 0.55 + anc.x * 1.7 + anc.y * 1.1) * 0.22 * k; transformed.x += sin(uTimeC * 0.37 + anc.y * 1.3) * 0.12 * k; } }
` };

// ------------------------------------------------------------------ the pack
const props = Object.fromEntries(['claims_counter', 'luggage_tower', 'lone_door', 'tall_clock', 'phone_booth', 'balloon_trunk', 'armchair', 'claim_post', 'rocking_horse', 'lost_teddy', 'suitcases', 'litter', 'dust_bunny', 'lamp', 'afloat', 'stair_stump', 'stair_fallen', 'stair_tread', 'unseen', 'book_pile', 'hat_stand', 'umbrella_stand', 'clock_heap', 'small_chair', 'empty_frame', 'shoe_row'].map(k => [k, () => []]));   // (all of them are stamped in build)
const unseen = ctx => ctx.keep(new THREE.MeshBasicMaterial({ visible: false }));
const GOLD = '#ffac4c';
export default {
  look: {
    theme: { hemi: ['#6272c8', '#2c1c3c', 0.5], key: ['#9fb0ff', 0.75], sunEl: 52, exposure: 1.08, sat: 1.04, contrast: 1.09, vignette: 0.36, bloom: 0.46, bg: '#070515', fog: '#1d1238', fogTop: 0.0001, fogNear: 12, fogFar: 88 },
    hero: ['#ffe2c4', 5.6],
    light: { power: 2.7, reach: 9, ambient: '#120d2c', real: 12, realReach: 11, steady: true, rim: ['#a9c4ff', 2.6], shafts: false },
    portal: '#b79cff', exit: '#ffcf78', door: '#ff9a4e',
  },
  surfaces: {
    floor: { material: ctx => floorMat(ctx, 0) },
    wall: { surface: 'cloth', color: '#ffffff', low: '#ffffff', profile: lean, skirt: 0, pars: PILE, vertex: 'vCutV = position.y > 0.05 ? transformed.y / position.y : 1.0;', fragment: NEAR + 'diffuseColor.rgb = pile(vec2(abs(vCaveN.x) > abs(vCaveN.y) ? vCave.z : vCave.x, vCave.y / max(vCutV, 0.1))) * (isOrthographic ? 1.0 : 1.45);' + FRAME, light: 'if (!isOrthographic) { float wu = smoothstep(0.15, 0.85, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); reflectedLight.indirectDiffuse += vec3(0.060, 0.050, 0.150) * wu * smoothstep(1.5, 4.0, vCave.y); }' },
    cap: { surface: 'cloth', color: '#3b2d5e', dark: '#33274f', rough: 0.3, uniforms: { uAnc }, pars: EDGES, fragment: NEAR + 'if (caveField(vCave.xz).r < -lfEdge(vCave.xz)) discard;' + BACK, light: BACKLIT },
    ceiling: { material: unseen },
    pit: { depth: 3, top: '#ffffff', deep: '#ffffff', glowI: 0, mist: false, surface: 'cloth', fragment: TORN, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.09, 0.20);', fluid: unseen },
  },
  models: props,
  bridge: (ctx, b) => b.kind === 'clear' ? tagBridge(ctx, b) : doorBridge(ctx, b),
  portal: homeDoor, exit: lastDoor, door: archway,
  extraLights(floor) {
    const p = planOf(floor), out = [], q = floor.ask, b = floor.plaza;
    for (const a of p.anchor) { const t = a.room.type; if (t !== 'boss') out.push({ x: a.x + a.gx * 1.1, z: a.z + a.gz * 1.1, y: 3, color: t === 'lair' ? '#ffa45e' : t === 'side' ? GOLD : t === 'gulf' ? '#8f98ff' : t === 'den' ? '#ffbe66' : '#ffb070', power: t === 'gulf' ? 2.4 : 3.5, reach: t === 'gulf' ? 9.5 : 11, steady: true }); }
    out.push({ x: q.x - Math.cos(q.a) * 1.2, z: q.z - Math.sin(q.a) * 1.2, y: 4.2, color: '#ffa83e', power: 6.5, reach: 25, steady: true }, { x: q.x + Math.cos(q.a) * 0.4, z: q.z + Math.sin(q.a) * 0.4, y: 4, color: '#ffa03a', power: 2.2, reach: 9, steady: true, real: false }, { x: b.x, z: b.z, y: 0.5, color: '#ffa840', power: 1.3, reach: 7.5, steady: true, real: false });
    for (const n of floor.rooms) { if (n.stump) out.push({ x: n.stump[0] + (n.cx - n.stump[0]) * 0.2, z: n.stump[1] + (n.cz - n.stump[1]) * 0.2, y: 2.9, color: '#ffb052', power: 2.6, reach: 8.5, steady: true }); if (n.nook) out.push({ x: n.nook[0], z: n.nook[1], y: 1.9, color: '#ff9d3c', power: 2.0, reach: 6.5 }); }
    for (const q of floor.wells || []) out.push({ x: q.x, z: q.z, y: 0.4, color: '#9a86ff', power: 1.7, reach: q.r + 4.5, steady: true, real: false });
    for (const q of p.adrift) out.push({ x: q.x, z: q.z, y: 1.1, color: '#ffb052', power: 3.4, reach: 11.5, steady: true });
    for (const q of floor.props) if (q.name === 'lone_door') out.push({ x: q.x + Math.sin(q.rot) * 0.7, z: q.z + Math.cos(q.rot) * 0.7, y: 1.3, color: '#ff7fae', power: 1.3, reach: 5.5, steady: true }); else if (q.name === 'phone_booth') out.push({ x: q.x + Math.sin(q.rot) * 0.8, z: q.z + Math.cos(q.rot) * 0.8, y: 2.2, color: '#ffd08a', power: 1.6, reach: 7, steady: true });
    for (const n of floor.rooms) if (n.type === 'gulf') for (const s of [-1, 1]) out.push({ x: n.cx - Math.sin(n.dir) * s * 3, z: n.cz + Math.cos(n.dir) * s * 3, y: 1, color: '#6d72ff', power: 0.8, reach: 10, steady: true, real: false });
    return out.filter(l => sample(floor, floor.rock, l.x, l.z) > 0.05);
  },
  build,
};

// ---- bridges
function frameOf(b) { const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), g = new THREE.Group(); g.position.set((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2); g.rotation.y = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]); return [g, L]; }
/** Lost doors laid end to end on two ropes, held up by whatever floats. */
function doorBridge(ctx, b) {
  const [g, L] = frameOf(b), r = rng(Math.round((b.a[0] + b.b[1]) * 100) | 1), n = Math.max(3, Math.round(L / 2.35)), len = L / n, S = new K.Shape(), cols = [C.rose, C.mauve, C.teal, C.lilac, C.indigo, C.coral, C.wood2];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const c = cols[Math.floor(r() * cols.length)], w = b.w / 2 - 0.05, z = -L / 2 + (i + 0.5) * len; S.at(mat(s * b.w / 4, -0.05, z, (r() - 0.5) * 0.02, (r() - 0.5) * 0.03, (r() - 0.5) * 0.02), S => { S.box(0, 0, 0, w, 0.1, len - 0.06, c, { b: 0.02 }); for (const [x, q] of [[-0.24, 0.26], [0.24, 0.26], [-0.24, -0.2], [0.24, -0.2]]) S.box(x * w, 0.05, q * len, w * 0.36, 0.035, len * (q > 0 ? 0.34 : 0.46), c, { b: 0.014 }); S.ball(w * 0.42, 0.06, 0.02, 0.05, C.gold, { n: 7, metal: 0.6, rough: 0.35 }); }); }
  for (const s of [-1, 1]) { const x = s * (b.w / 2 + 0.06), pts = []; for (let i = 0; i <= 12; i++) pts.push([x, -0.12 + Math.sin(i / 12 * Math.PI * 3) ** 2 * 0.0, -L / 2 + i / 12 * L]); S.tube(pts, 0.05, C.tag, { k: 5, n: 12 }); for (let i = 1; i < n * 2; i += 1) K.tag(S, x + s * 0.05, -0.16, -L / 2 + i / (n * 2) * L, 1.1 + (i % 3) * 0.25, { ry: Math.PI / 2, glow: 0.2 }); for (const e of [-1, 1]) { S.cyl(x + s * 0.1, -0.2, e * (L / 2 - 0.15), 0.09, 0.07, 1.25, C.wood2, { n: 7 }).ball(x + s * 0.1, 1.1, e * (L / 2 - 0.15), 0.11, C.gold, { n: 8, metal: 0.6, rough: 0.35 }); } const rail = []; for (let i = 0; i <= 10; i++) rail.push([x + s * 0.1, 0.95 - Math.sin(i / 10 * Math.PI) * 0.5, (i / 10 - 0.5) * (L - 0.3)]); S.tube(rail, 0.026, C.rose, { k: 4, n: 14 }); }
  const m = new THREE.Mesh(ctx.keep(S.geometry()), ctx.lostMat ||= still(ctx)); m.castShadow = m.receiveShadow = true; g.add(m);
  const B = new K.Shape(); for (const s of [-1, 1]) for (const e of [-1, 1]) for (let k = 0; k < 2; k++) { const q = make(K.balloon); B.at(mat(s * (b.w / 2 + 0.35 + k * 0.45), 2.75 + k * 0.4, e * (L / 2 - 0.2 - k * 0.3), 0, r() * 6, 0, 0.8), B => { const c = new THREE.Color([C.rose, C.gold, C.lilac, C.coral][Math.floor(r() * 4)]), base = B.verts; K.balloon(B); for (let i = base; i < B.verts; i++) if (B.m[i * 4 + 3]) { B.c[i * 3] = c.r; B.c[i * 3 + 1] = c.g; B.c[i * 3 + 2] = c.b; } }); }
  const bm = new THREE.Mesh(ctx.keep(B.geometry()), ctx.lostMat); bm.castShadow = true; g.add(bm); g.name = 'cave-bridge'; return g;
}
/** Claim tags tied edge to edge, and the light between them: next to nothing until you step on it. */
function tagBridge(ctx, b) {
  const [g, L] = frameOf(b); g.name = 'cave-bridge';
  const m = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(b.w, L, 1, 1).rotateX(-Math.PI / 2)), ctx.tagMat ||= ctx.keep(new THREE.ShaderMaterial({ uniforms: { uHero: ctx.U.uHero, uT: skyU.uT }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vP; void main() { vU = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec4 uHero; uniform float uT; varying vec2 vU; varying vec3 vP; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() { vec2 q = vU * 0.72 / vec2(0.43, 0.62); q.y += mod(floor(q.x + 0.5), 2.0) * 0.5; vec2 i = floor(q + 0.5), f = q - i; f += (vec2(h(i), h(i + 9.0)) - 0.5) * 0.08; float a = (h(i + 3.0) - 0.5) * 0.35; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f;
        vec2 p = abs(f * vec2(0.43, 0.62)); float box = max(p.x - 0.165, p.y - 0.235), cor = (p.x + p.y - 0.33) * 0.707, d = max(box, f.y > 0.0 ? cor : box), hole = length(f * vec2(0.43, 0.62) - vec2(0.0, 0.19)) - 0.025;
        float body = smoothstep(0.012, -0.004, d) * smoothstep(0.0, 0.012, hole), rim = smoothstep(0.03, 0.0, abs(d)), hd = distance(vP.xz, uHero.xy), near = smoothstep(3.7, 0.7, hd), ink = step(abs(f.x), 0.24) * (step(abs(f.y + 0.02), 0.03) + step(abs(f.y + 0.14), 0.03) + step(abs(f.y + 0.26), 0.03) * step(f.x, 0.05));
        float str = smoothstep(0.022, 0.0, abs(abs(vU.x) - 1.24)) + smoothstep(0.012, 0.0, abs(f.x * 0.43)) * (1.0 - body) * 0.6, wave = pow(0.5 + 0.5 * sin(uT * 0.9 - vU.y * 0.9 + h(i) * 2.5), 14.0), wink = step(0.86, h(i + 21.0)) * (0.5 + 0.5 * sin(uT * 1.3 + h(i) * 30.0));
        vec3 gold = vec3(1.0, 0.70, 0.36), pale = vec3(0.72, 0.62, 1.0); float t0 = h(i + 40.0), seal = smoothstep(0.045, 0.03, length(f * vec2(0.43, 0.62) - vec2(0.08, -0.16))) * step(0.5, t0); vec3 paper = mix(vec3(0.66, 0.44, 0.30), vec3(0.62, 0.40, 0.52), t0 * 0.7); vec3 c = mix(mix(pale * 0.5, paper * 0.62, body), vec3(0.92, 0.66, 0.38), near * body) * (1.0 - ink * body * 0.72); c = mix(c, vec3(0.62, 0.12, 0.16) * (0.6 + near * 0.6), seal * body);
        c = c + gold * rim * (0.35 + near * 1.5) + gold * near * 0.25;
        float al = body * min(0.94, 0.46 + 0.16 * wave + 0.18 * wink + 0.6 * near) + rim * (0.20 + 0.30 * wave + 0.2 * wink + 0.7 * near) + str * (0.42 + 0.4 * near) + near * 0.10 + (1.0 - body) * 0.05 * smoothstep(1.25, 0.2, abs(vU.x)); gl_FragColor = vec4(c * (0.8 + wave * 0.6), clamp(al, 0.0, 0.97)); }` })));
  m.position.y = 0.012; m.renderOrder = 3; g.add(m); return g;
}
// ---- the ways through: nobody carved an arch here. The way home is a door that somebody left open, the halls are framed in luggage, and the last door is a very big one
const lightIn = (ctx, color) => ctx.keep(new THREE.ShaderMaterial({ uniforms: { ...skyU, uC: { value: new THREE.Color(color) }, uOn: { value: 1 } }, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uT, uOn; uniform vec3 uC; varying vec2 vU; ${SKY} void main() { vec2 p = vU * vec2(1.06, 2.28); float e = min(min(vU.x, 1.0 - vU.x) * 1.06, min(vU.y, 1.0 - vU.y) * 2.28), n = fb(p * 2.0 + vec2(uT * 0.06, -uT * 0.16)), m = fb(p * 4.0 + n * 2.0 - uT * 0.1); vec3 c = mix(uC * uC * 0.22, uC, smoothstep(0.25, 0.8, n)) + (uC * 0.5 + 0.5) * (smoothstep(0.55, 0.9, m) * 0.7 + smoothstep(0.22, 0.0, e) * 0.7 + smoothstep(0.9, 0.0, length((vU - vec2(0.5, 0.42)) * vec2(1.5, 1.7))) * 0.55); c += cellStars(p * 5.0 + uT * 0.05, 0.1, uT) * 1.5; gl_FragColor = vec4(mix(vec3(0.02, 0.015, 0.05), c * 1.25, uOn), 1.0); }` }));
const doorHole = ctx => ctx.parts.doorHole ||= ctx.keep(new THREE.PlaneGeometry(1.08, 2.32).translate(0, 1.22, 0));
function homeDoor(ctx) {
  const { floor } = ctx, r = rng(floor.seed * 5 + 3), o = new THREE.Group(), S = new K.Shape(); o.position.set(floor.portal[0], 0, floor.portal[1]); o.rotation.y = floor.face;
  put(S, 0, 0.06, 0, 1.12, 0, '#b39ae0', K.doorFrame); put(S, -0.62, 0.06, 0.05, 1.12, -2.05, '#8f7ac8', K.doorLeaf); S.of('wood').box(0, 0.04, 0.1, 2.5, 0.08, 1.5, C.wood, { b: 0.02 }).box(0, 0.09, 0.2, 1.5, 0.02, 1.0, C.plum, { b: 0, k: 'cloth' });
  for (const [x, z, k, a, c, fn] of [[-1.7, -0.35, 1.1, 0.5, DYES[4], K.trunk], [1.55, -0.3, 1.2, -0.4, DYES[0], s => K.suitcase(s)], [1.72, 0.1, 0.9, -0.7, DYES[8], s => K.suitcase(s, 0.7, 0.8, 0.24)], [-1.6, 0.25, 0.9, 0.7, WARM[4], s => K.teddy(s, 10)], [1.1, 0.55, 0.8, -0.3, C.rose, K.hat]]) put(S, x, 0, z, k, a, c, fn);
  put(S, 1.45, 0.72, -0.35, 1.5, 0, C.gold, s => K.lantern(s)); for (let i = 0; i < 4; i++) K.tag(S, -0.9 + i * 0.6, 3.05 + (i % 2) * 0.05, 0.22, 1.5, { rz: (r() - 0.5) * 0.3, glow: 0.2 });
  const m = new THREE.Mesh(ctx.keep(S.geometry()), still(ctx)); m.castShadow = m.receiveShadow = true; const h = new THREE.Mesh(doorHole(ctx), lightIn(ctx, '#9d86ff')); h.scale.setScalar(1.12); h.position.y = 0.06; o.add(m, h); o.name = 'cave-portal'; ctx.add(o); return { update() {} };
}
/** The way out: shut until the last boss falls, then it swings open and gold comes out. */
function lastDoor(ctx) {
  const { floor } = ctx, b = floor.rooms.at(-1), o = new THREE.Group(), S = new K.Shape(), k = 1.45; o.position.set(floor.exit[0], 0, floor.exit[1]); o.rotation.y = Math.atan2(b.cx - floor.exit[0], b.cz - floor.exit[1]);
  put(S, 0, 0.22, -0.5, k, 0, '#c99a56', K.doorFrame); S.of('wood').box(0, 0.06, -0.3, 3.2, 0.12, 1.6, C.wood, { b: 0.03 }).box(0, 0.16, -0.42, 2.6, 0.12, 1.15, C.wood2, { b: 0.03 }).box(0, 0.232, -0.36, 1.2, 0.014, 1.0, C.rose, { b: 0, k: 'cloth' });
  S.box(0, 4.35, -0.46, 1.7, 0.42, 0.1, C.ink, { b: 0.03 }).box(0, 4.35, -0.4, 1.4, 0.26, 0.02, '#ffd27a', { b: 0, glow: 0.45 }); for (const s of [-1, 1]) { put(S, s * 1.62, 0, -0.35, 1.15, -s * 0.3, DYES[s > 0 ? 3 : 6], K.trunk); put(S, s * 1.62, 0.98, -0.4, 1.9, 0, C.gold, s => K.lantern(s)); }
  const m = new THREE.Mesh(ctx.keep(S.geometry()), still(ctx)); m.castShadow = m.receiveShadow = true; const hm = lightIn(ctx, '#ffb84e'), h = new THREE.Mesh(doorHole(ctx), hm); h.scale.setScalar(k); h.position.set(0, 0.22, -0.5);
  const l = new K.Shape(); dyeing(l, '#a9743c', K.doorLeaf); const leaf = new THREE.Mesh(ctx.keep(l.geometry()), still(ctx)); leaf.position.set(-0.53 * k, 0.22, -0.44); leaf.scale.setScalar(k); leaf.castShadow = true;
  const beam = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(1.6, 6.5, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.05, 2.9)), ctx.keep(new THREE.ShaderMaterial({ uniforms: { uOn: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; void main() { vU = uv; vec3 p = position; p.x *= 1.0 + (1.0 - uv.y) * 2.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }', fragmentShader: 'uniform float uOn; varying vec2 vU; void main() { gl_FragColor = vec4(vec3(1.0, 0.66, 0.26) * uOn * pow(clamp(vU.y, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x) * 0.9, 1.0); }' })));
  o.add(m, h, leaf, beam); o.name = 'cave-exit'; ctx.add(o); let on = 0; return { update(time, dt, open) { on += clamp((open ? 1 : 0) - on, -dt, dt * 0.7); if (dt === 0 && open) on = 1; leaf.rotation.y = -on * 1.9; hm.uniforms.uOn.value = on; beam.material.uniforms.uOn.value = on * (0.9 + 0.1 * Math.sin(time * 1.7)); beam.visible = on > 0.01; } };
}
/** Cases piled up either side of a hall, and over it whatever would hold: umbrellas, tags, the word that this is the place. */
function archway(ctx, d) {
  const r = rng(Math.round((d.x + d.z) * 50) | 1), J = new K.Shape(), T = new K.Shape(), o = new THREE.Group(), w = d.w / 2, h = d.boss ? 3.1 : 2.6; o.position.set(d.x, 0, d.z); o.rotation.y = d.rot;
  for (const s of [-1, 1]) { let y = 0, i = 0; while (y < h) { const k = (d.boss ? 1.3 : 1.1) - i * 0.05, t = 0.34 + r() * 0.12; put(J, s * (w + 0.22) + (r() - 0.5) * 0.14, y + t / 2, (r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.7, DYES[(i * 5 + (s > 0 ? 3 : 0)) % DYES.length], q => q.at(mat(0, 0, -0.4 * k, Math.PI / 2), q => K.suitcase(q, 1.05 * k, 0.8 * k, t - 0.02, { tag: i % 2 === 0 }))); y += t; i++; } put(J, s * (w + 0.18), y, 0.05, d.boss ? 2.4 : 1.7, 0, C.gold, q => K.lantern(q)); }
  const n = d.boss ? 9 : 6, pts = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1; pts.push([u * (w + 0.15), h + 0.45 + Math.sqrt(Math.max(0, 1 - u * u * 0.92)) * (d.boss ? 0.8 : 0.45), 0]); } T.tube(pts, 0.05, C.wood, { k: 5 });
  for (let i = 1; i < n; i++) { const p = pts[i]; if (i % 2) put(T, p[0], p[1] - 0.55, (r() - 0.5) * 0.3, d.boss ? 1.15 : 0.95, r() * 6, [C.rose, C.gold, C.lilac, C.teal][(i + (d.boss ? 0 : 2)) % 4], q => K.umbrella(q, 8, { glow: 0.1 }), (r() - 0.5) * 0.4, (r() - 0.5) * 0.5); K.tag(T, p[0] + 0.1, p[1] - 0.05, 0.06, 1.7 + r() * 0.6, { glow: 0.25, rz: (r() - 0.5) * 0.3 }); }
  if (d.boss) T.of('wood').box(0, h + 0.55, 0.12, 2.3, 0.52, 0.08, C.ink, { b: 0.03 }).box(0, h + 0.55, 0.17, 2.0, 0.34, 0.02, '#ffcf78', { b: 0, glow: 0.7 }).box(-0.5, h + 0.55, 0.185, 0.7, 0.1, 0.01, C.ink, { b: 0 }).box(0.45, h + 0.55, 0.185, 0.8, 0.1, 0.01, C.ink, { b: 0 });
  const jm = new THREE.Mesh(ctx.keep(J.geometry()), still(ctx)), tm = lost(ctx, 'archtop', {}, { transparent: true }), top = new THREE.Mesh(ctx.keep(T.geometry()), tm); jm.castShadow = jm.receiveShadow = true; o.add(jm, top); o.name = 'cave-door'; ctx.add(o);
  const thin = thinner(o, [w + 0.2, h - 0.4, h + 1.6, -0.6, 0.6], [tm]);
  return { update(time, dt, hero, above, camera) { const near = hero ? Math.hypot(hero.x - d.x, hero.z - d.z) : 99, k = above ? clamp((near - 4.5) / 3, 0, 1) : thin(dt, hero, camera, false); tm.opacity = k; tm.depthWrite = k > 0.98; top.visible = k > 0.01; } };
}

// ---- what goes round: one mesh, every thing of it on its own course. Where there is ground or a wall in the way it dives under and comes up behind
function orbit(ctx, name, items, { x, z, y = 0, spin, dodge, sink = { value: 0 } }) {
  const S = new K.Shape(), I = []; items.forEach((q, i) => { const base = S.verts; S.lite = q.k < 1; S.at(mat(q.ox || 0, q.oy ?? -0.5 * q.k, 0, 0, q.ry || 0, 0, q.k), s => dyeing(s, q.c || [...DYES, ...WARM][(i * 5 + 3) % 19], q.fn)); for (let v = base; v < S.verts; v++) I.push(q.ph ?? i / items.length * TAU, q.R, q.y || 0, q.still ? -1 : ((i * 0.37) % 1) * 0.98 * (q.slow ?? 1) + 0.01); }); S.lite = false;
  const g = S.geometry(); g.setAttribute('aI', new THREE.Float32BufferAttribute(I, 4));
  const no = []; if (dodge) { let from = null; const M = 220, bad = k => { const a = k / M * TAU, X = x + Math.cos(a) * dodge, Z = z + Math.sin(a) * dodge; return sample(ctx.floor, ctx.floor.pit, X, Z) > -0.9 || sample(ctx.floor, ctx.floor.rock, X, Z) < 0.7; }; let s = 0; while (s < M && bad(s)) s++; for (let k = s; k <= s + M; k++) { const b = k < s + M && bad(k % M); if (b && from == null) from = k; if (!b && from != null) { no.push(new THREE.Vector2((from + k - 1) / 2 / M * TAU, (k - from) / 2 / M * TAU)); from = null; } } } no.length = Math.min(no.length, 10); const nNo = no.length; while (no.length < 10) no.push(new THREE.Vector2(0, 0));
  const m = lost(ctx, 'orbit', { uniforms: { uOrb: { value: new THREE.Vector4(x, y, z, spin) }, uNo: { value: no }, uNos: { value: nNo }, uSink: sink }, pars: '#ifdef attribute\n attribute vec4 aI; uniform vec4 uOrb; uniform vec2 uNo[10]; uniform int uNos; uniform float uSink;\n#endif\n', vertex: `{ float sd = aI.w, go = step(0.0, sd), ph = aI.x + uTimeC * uOrb.w * go, a1 = go * (uTimeC * (0.16 + 0.22 * sd) + sd * 40.0), a2 = go * sin(uTimeC * (0.31 + 0.2 * sd) + sd * 20.0) * 0.42; float c1 = cos(a1), s1 = sin(a1), c2 = cos(a2), s2 = sin(a2);
      mat3 tb = mat3(1.0, 0.0, 0.0, 0.0, c2, s2, 0.0, -s2, c2) * mat3(c1, 0.0, -s1, 0.0, 1.0, 0.0, s1, 0.0, c1); float dip = 0.0; for (int i = 0; i < uNos; i++) { float da = abs(mod(ph - uNo[i].x + 3.14159, 6.28318) - 3.14159); dip = max(dip, 1.0 - smoothstep(uNo[i].y + 0.02, uNo[i].y + 0.24, da)); }
      transformed = vec3(uOrb.x + cos(ph) * aI.y, uOrb.y + aI.z + go * sin(uTimeC * (0.6 + 0.5 * sd) + sd * 30.0) * 0.32 - dip * 5.5 + uSink, uOrb.z + sin(ph) * aI.y) + tb * position; vNormal = normalize(normalMatrix * (tb * objectNormal)); }` });
  const o = new THREE.Mesh(ctx.keep(g), m); o.frustumCulled = false; o.receiveShadow = true; o.name = 'cave:' + name; ctx.add(o); return o;
}
/** The halo of the great lantern: soft light, slow rays. */
function halo(ctx, x, y, z, size) {
  const m = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(1, 1)), ctx.keep(new THREE.ShaderMaterial({ uniforms: { uP: { value: new THREE.Vector4(x, y, z, size) }, uT: skyU.uT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,          // (what stands in front of the lantern hides its glow; near the floor it thins out, so the floor does not cut it)
    vertexShader: 'uniform vec4 uP; varying vec2 vU; varying float vH; void main() { vU = position.xy * 2.0; vec4 v = viewMatrix * vec4(uP.xyz, 1.0); v.xy += position.xy * uP.w; v.z += 1.6; vH = uP.y + dot(v.xyz - (viewMatrix * vec4(uP.xyz, 1.0)).xyz, viewMatrix[1].xyz); gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float uT; varying vec2 vU; varying float vH; float h(float n) { return fract(sin(n * 91.17) * 4375.5); } float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
      void main() { float d = length(vU); if (d > 1.0) discard; float a = atan(vU.y, vU.x) / 6.2832 + 0.5, ry = n1(mod(a * 22.0 + uT * 0.10, 22.0)) * n1(mod(a * 9.0 - uT * 0.05, 9.0) + 40.0), f = 1.0 - d; float g = f * f * f * 0.34 + exp(-d * 7.0) * 0.30 + ry * f * f * smoothstep(0.08, 0.3, d) * 0.42; g *= smoothstep(-0.1, 1.8, vH); gl_FragColor = vec4(vec3(1.0, 0.56, 0.18) * g * (0.9 + 0.1 * sin(uT * 1.3)), 1.0); }` }))); m.frustumCulled = false; m.renderOrder = 5; m.name = 'cave:halo'; ctx.add(m); return m;
}


// ------------------------------------------------------------------ everything else
function build(ctx) {
  const t0 = performance.now(), { floor, r, low } = ctx, { rock, pit, wallH } = floor, P = planOf(floor), high = P.high, col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), T = new THREE.Color();
  const at = (f, x, z) => sample(floor, f, x, z), dyes = DYES.map(c => col(c)), warm = WARM.map(c => col(c)), wood = ['#7d5650', '#63486a', '#8a6450', '#534a72', '#8f6a74', '#6c5160'].map(c => col(c)), geoOf = new Map(), G = (fn, ...a) => { const k = fn.name + a; let g = geoOf.get(k); if (!g) geoOf.set(k, g = ctx.keep(make(fn, ...a).geometry())); return g; };
  function dye(x, z) { if (r() < 0.11) return warm[Math.floor(r() * warm.length)]; const k = wav(x * 0.5 + 9, z * 0.5) * 0.5 + 0.5; return dyes[clamp(Math.floor((k * 0.62 + r() * 0.38) * dyes.length), 0, dyes.length - 1)]; }      // the hue drifts from place to place
  // away from the lamps things lose their colour, and then most of their light
  const shade = (c, lit, k = 1) => { const g = c.r * 0.3 + c.g * 0.55 + c.b * 0.15, s = 0.42 + 0.58 * lit, q = lerp(0.40, 1.02, lit) * k; return T.setRGB(lerp(g * 0.86, c.r, s) * q, lerp(g * 0.82, c.g, s) * q, lerp(g * 1.2, c.b, s) * q).clone(); };
  const compose = (x, y, z, rx, ry, rz, s, sy = s) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(s, sy, s));

  // the wall steps back where a set piece stands in it
  const alcove = (x, z) => { for (const a of P.anchor) { const d = Math.hypot(a.x - x, a.z - z); if (d > 4.6) continue; const deep = Math.max(0, -(x - a.x) * a.gx - (z - a.z) * a.gz), k = 1.9 * step(4.6, 3.2, d) - deep; return k > 0 ? [a.gx * k, a.gz * k] : null; } return null; };
  // ---- the heaps' heights: walls and what is on top of them go up and down together
  for (const m of [ctx.parts.wall, ctx.parts.cap]) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const x = p.getX(i), z = p.getZ(i); if (y > 0) { p.setY(i, y * high(x, z) - (y > 3 ? 0.3 : 0));      // (its bare back stays under what lies on it)
      const n = y > 0.3 ? alcove(x, z) : null, was = n && at(rock, x, z); if (n) for (const k of [1, 0.6, 0.3]) if (at(rock, x - n[0] * k, z - n[1] * k) < Math.max(-0.1, was + 0.05)) { p.setXYZ(i, x - n[0] * k, p.getY(i), z - n[1] * k); break; } } } p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); }
  const heap = new Stamps(low ? 18 : 15), solid = new Stamps(26);
  const bigs = K.BIG.map(([fn, w, h]) => ({ g: ctx.keep(K.rough(fn).geometry()), w, h, dyed: fn === K.trunk || h === 1.08 || h === 0.82 })), kinds = K.HEAP.map(([fn, w, h]) => ({ g: ctx.keep(K.rough(fn).geometry()), w, h })), from = list => { const sum = list.reduce((a, k) => a + k.w, 0); return () => { let t = r() * sum; for (const k of list) if ((t -= k.w) < 0) return k; return list[0]; }; }, one = from(kinds), large = from(bigs), plank = ctx.keep(make(boardBit).geometry()), racks = [0, 1, 2, 3, 4].map(k => ctx.keep(K.rough(K.rack, rng(k * 131 + 9), k).geometry()));
  const things = Object.fromEntries(['trunk', 'umbrella', 'book', 'teddy', 'sock', 'glove', 'key', 'clock', 'mobile', 'glasses', 'shoe', 'hat', 'ballToy', 'duck', 'blockToy'].map(k => [k, ctx.keep(make(K[k]).geometry())]));
  const stand = (g, x, y, z, rot, s, tint, o = {}) => solid.put(g, compose(x, y, z, o.rx || 0, rot, o.rz || 0, s), tint, o.sh ?? 1, { a: o.a, sway: o.sway || 0 });
  // nothing of a heap below eye level may stand where feet can go: it is moved back into the heap, and left out if that does not help
  const seat = (g, m, over = 0.22) => {
    const b = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), e = m.elements, cy = (b.min.y + b.max.y) / 2; if (e[13] + Math.min(b.min.y * e[5], b.max.y * e[5]) - 0.2 > 1.8) return true;
    for (let t = 0; t < 4; t++) { let worst = -9, wx = 0, wz = 0; for (let q = 0; q < 8; q++) { const x = q < 4 ? (q & 1 ? b.max.x : b.min.x) : q < 6 ? (q & 1 ? b.max.x : b.min.x) : (b.min.x + b.max.x) / 2, z = q < 4 ? (q & 2 ? b.max.z : b.min.z) : q < 6 ? (b.min.z + b.max.z) / 2 : (q & 1 ? b.max.z : b.min.z), X = e[0] * x + e[4] * cy + e[8] * z + e[12], Z = e[2] * x + e[6] * cy + e[10] * z + e[14], k = at(rock, X, Z); if (k > worst) { worst = k; wx = X; wz = Z; } }
      if (worst < over) return true; const [gx, gz] = gradient(floor, rock, wx, wz, 0.6), d = worst - over + 0.08; e[12] -= gx * d; e[14] -= gz * d; }
    return false;
  };
  const free = (x, z, d) => P.anchor.every(a => Math.hypot(a.x - x, a.z - z) > d), nearLamp = floor.lights.filter(l => l.name === 'lamp');
  // ---- where an island ends: its floor torn off, and under that what fell through, smaller and farther apart until it is only specks
  const crumbs = (x, z, gx, gz, big) => {
    for (let y = -0.8 - r() * 0.7; y > -9; y -= 0.45 + r() * 0.35 - y * 0.16) {
      const u = -y / 9, s = lerp(big ? 1.35 : 1.15, 0.24, Math.pow(u, 0.7)) * (0.7 + r() * 0.6), d = (r() - 0.62) * (1.0 + u * 3.2) + 0.15, j = (r() - 0.5) * (0.8 + u * 2.6), q = r(), g = q < 0.34 ? plank : q < 0.5 && u < 0.35 ? large().g : one().g, X = x - gx * d - gz * j, Z = z - gz * d + gx * j;
      heap.put(g, compose(X, y, Z, (r() - 0.5) * 2.4, r() * TAU, (r() - 0.5) * 2.4, s), q < 0.34 ? wood[Math.floor(r() * 6)] : dye(x, z), 0.62 - u * 0.2, { h: y / 10, first: u < 0.3 && q < 0.5 ? 0.15 : undefined }); }
  };
  {
    const w0 = floor.w, o = ctx.fill(k => { const v = rock[k]; return v > -1.2 ? 1 : v < -2.8 ? -1 : v + P.edge(floor.ox + (k % w0) * floor.cell, floor.oz + Math.floor(k / w0) * floor.cell); }), pos = [], idx = [], cs = [], aN = [], c0 = col('#1c1630'), torn = [], tx = []; let acc = 0;
    for (const run of ctx.runs(o)) { const n = run.v.length, base = pos.length / 3, tb = torn.length / 3; for (let i = 0; i < n + (run.closed ? 1 : 0); i++) {
      const v = run.v[i % n], x = o.pos[v * 2], z = o.pos[v * 2 + 1], [gx, gz] = gradient(floor, rock, x, z, 0.8), H = wallH * high(x, z); const up = lerp(0.05, 1, step(5, 8, P.near(x, z))) * step(1.35, 2.4, P.edge(x, z)); pos.push(x + gx * up, H, z + gz * up, x, 0, z);      // (upright behind a set piece: leaning in, it stood in front of the alcove)
       aN.push(gx, gz, gx, gz); cs.push(c0.r, c0.g, c0.b, c0.r, c0.g, c0.b); torn.push(x, 0.02, z, x + gx * 0.5, -3, z + gz * 0.5);
      if (i) { const a = base + (i - 1) * 2, b = base + i * 2, c = tb + (i - 1) * 2, d = tb + i * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); tx.push(c, c + 1, d, d, c + 1, d + 1); const u = run.v[i - 1]; acc -= Math.hypot(x - o.pos[u * 2], z - o.pos[u * 2 + 1]); }
      if (acc > 0) continue; acc = low ? 3 : 1.7; crumbs(x, z, gx, gz, true); if (low || !free(x, z, 4.4) || P.edge(x, z) < 2.1) continue;      // (nor may what is stacked at the back reach into it)
      for (let y = 0.0; y < H - 0.6;) { const k = large(), s = 1.1 + r() * 0.5, m = snug(compose(x, y, z, 0, Math.atan2(-gx, -gz) + (r() - 0.5) * 0.7, (r() - 0.5) * 0.2, s), k.g, x, z, -gx, -gz, 0.15 + r() * 0.3, true); if (seat(k.g, m, 0.3)) heap.put(k.g, m, shade(k.dyed ? dye(x, z) : wood[Math.floor(r() * 6)], 0.1), 1, { a: [gx, gz], h: Math.min(1, (y + k.h * s) / H), first: 0.05, ax: x, az: z }); y += k.h * s * (1 + r() * 0.5); } } }
    ctx.mesh(pos, idx, cs, { aN: [aN, 2] }, ctx.material({ surface: 'srfw_cloth', cut: true, key: 'laf2-skirt', fragment: NEAR + BACK, light: BACKLIT }, { side: THREE.DoubleSide }), { name: 'cave-skirt' });
    // the same hangs under a wall that stands over a hole
    const w = ctx.fill(k => rock[k]); for (const run of ctx.runs(w)) { let last = -1; const n = run.v.length; for (let i = 0; i < n + 1; i++) { const v = run.v[i % n], x = w.pos[v * 2], z = w.pos[v * 2 + 1]; if ((i === n && !run.closed) || at(pit, x, z) > 0.6) { last = -1; continue; } const [gx, gz] = gradient(floor, rock, x, z), b = torn.length / 3; torn.push(x + gx * 0.1, 0.03, z + gz * 0.1, x - gx * 0.3, -3, z - gz * 0.3); if (last >= 0) tx.push(last, b, last + 1, b, b + 1, last + 1); last = b; } }
    ctx.mesh(torn, tx, new Array(torn.length).fill(1), null, ctx.parts.pit?.material || ctx.material({ surface: 'srfw_cloth', key: 'laf2-torn', fragment: TORN }, { side: THREE.DoubleSide }), { name: 'cave-torn' });
  }
  const edges = [];
  if (floor.pitKind) { const e = ctx.fill(k => Math.min(pit[k], rock[k] + 0.6)); let acc = 0; for (const run of ctx.runs(e)) for (let i = 1; i < run.v.length; i++) { const u = run.v[i - 1], v = run.v[i], x = e.pos[v * 2], z = e.pos[v * 2 + 1]; acc -= Math.hypot(x - e.pos[u * 2], z - e.pos[u * 2 + 1]); if (acc > 0) continue; acc = low ? 2.4 : 1.35; if (at(pit, x, z) > 0.4) continue; const [gx, gz] = gradient(floor, pit, x, z, 0.8); edges.push([x, z, gx, gz]); crumbs(x, z, gx, gz, false); } }
  // ---- the heaps: furniture first, stacked like steps, each piece set back from the one below; then what was in it, on every ledge and along the foot
  const small = (x, y, z, gx, gz, ry, lim, lit, H, al, s0 = 1.12, foot = false) => {
    const t = one(), u = r(), lying = u < 0.32, s = s0 * (0.88 + r() * 0.42), rx = lying ? (r() < 0.5 ? -1.35 : 1.35) + (r() - 0.5) * 0.4 : (r() - 0.6) * 0.45, m = compose(x, y + (lying ? 0.13 : 0), z, rx, ry + (r() - 0.5) * (lying ? 3 : 1.3), (r() - 0.5) * (lying ? 0.5 : 0.45), s); snug(m, t.g, x, z, gx, gz, lim, true); if (!seat(t.g, m, 0.3)) return;
    heap.put(t.g, m, shade(dye(x, z), lit), 0.85 + r() * 0.3, { a: [gx, gz], h: Math.max(0.01, (y + (lying ? 0.2 : t.h * s * 0.7)) / H), ax: x, az: z, stay: foot && r() < 0.5 });
  };
  {
    const CRUST = ['sock', 'shoe', 'hat', 'glove', 'key', 'book', 'clock', 'ballToy', 'duck', 'blockToy', 'suitcase', 'radio', 'phone', 'teddy'], rough1 = Object.fromEntries(CRUST.map(k => [k, ctx.keep(K.rough(s => K[k](s)).geometry())])); let crest = false;
    const o = ctx.fill(k => rock[k]), gapA = low ? 1.7 : 1.25, gapB = low ? 1.3 : 0.66;
    for (const run of ctx.runs(o)) {
      const n = run.v.length; let a1 = r() * gapA, a2 = r() * gapB, a3 = r();
      for (let i = 1; i < n + (run.closed ? 1 : 0); i++) {
        const u = run.v[i - 1], v = run.v[i % n], x = o.pos[v * 2], z = o.pos[v * 2 + 1], l = Math.hypot(x - o.pos[u * 2], z - o.pos[u * 2 + 1]); a1 -= l; a2 -= l; a3 -= l; if (a1 > 0 && a2 > 0 && a3 > 0) continue;
        const [gx, gz] = gradient(floor, rock, x, z, 0.8), ry = Math.atan2(gx, gz), H = wallH * high(x, z), a = [gx, gz], lit = P.lit(x, z), hole = at(pit, x, z) < 0.5, inner = !free(x, z, 2.5), al = alcove(x, z), in_ = al ? Math.hypot(al[0], al[1]) : 0;
        // in a corner a wide piece would reach out over the floor at its ends: it goes back by as much
        const bend = Math.max(0, at(rock, x - gz * 0.72, z + gx * 0.72), at(rock, x + gz * 0.72, z - gx * 0.72));
        if (a1 <= 0) { a1 = gapA * (0.85 + r() * 0.4); if (!inner || (in_ > 1.1 && free(x, z, 1.9))) {
          const shelf = wav(x * 1.1 + 70, z * 1.1) > 0.36 && H > 2.6 && free(x, z, 4.6) && !hole;
          if (shelf) for (let k = 0, y = 0.1; y < H - 0.4; k++, y += 1.06) {                                       // here somebody once began to sort them
            a1 = 1.36; const g = racks[Math.floor(r() * racks.length)], m = snug(compose(x, y - 0.1, z, 0, ry + (r() - 0.5) * 0.06, (r() - 0.5) * 0.05, 1), g, x, z, gx, gz, -0.02 - k * 0.12 - bend, true); if (!seat(g, m)) break; heap.put(g, m, null, 0.42 + 0.6 * lit, { a, h: Math.max(0.01, (y + 0.9) / H), first: 0, ax: x, az: z }); if (r() < 0.4 && y + 1.4 > H) small(x, y + 1.0, z, gx, gz, ry, -0.1, lit, H, null, 1); }
          else { let y = hole ? -1.0 : -0.03, rec = 0.2 + r() * 0.25 + Math.max(0, in_ - 0.5); const wallAt = y => Math.max(0.5 + 0.75 * Math.min(1, y / H), in_) - 0.22;      // (never farther back than the wall behind, or it is swallowed)
            for (let q = 0; q < 7 && y < H - 0.4; q++) { rec = Math.min(rec, wallAt(y) - r() * 0.12); let k = large(); for (let t = 0; t < 5 && y + k.h * 0.9 > H + 0.25; t++) k = large(); const s = 0.95 + r() * 0.24, m = compose(x, y, z, (r() - 0.5) * 0.05, ry + (r() - 0.5) * (r() < 0.2 ? 1.1 : 0.34), (r() - 0.5) * (q ? 0.18 : 0.05), s); snug(m, k.g, x, z, gx, gz, 0.1 - rec - bend, true); if (!seat(k.g, m)) { y += k.h * s; continue; }
            heap.put(k.g, m, shade(k.dyed ? dye(x, z) : wood[Math.floor(r() * 6)], lit * 0.9, 0.86), 0.8 + r() * 0.3, { a, h: Math.max(0.01, (y + k.h * s) / H), first: 0, ax: x, az: z }); y += k.h * s; for (let w = low ? 1 : 1 + Math.floor(r() * 2.4); w > 0 && y < H + 0.2; w--) { const j = (r() - 0.5) * 1.1; small(x - gz * j, y - 0.02, z + gx * j, gx, gz, ry, 0.16 - rec, lit, H, al); } rec += 0.1 + r() * 0.2; y -= 0.04; } } } }
        if (a2 <= 0) { a2 = gapB * (0.8 + r() * 0.5); if (!inner && !hole && wav(x * 2.3 + 20, z * 2.3) > -0.3) small(x, 0, z, gx, gz, ry, 0.13 - in_ * 0.6, lit, H, al, 1.18, true); }
        if (a3 <= 0) { a3 = low ? 1.7 : 0.85; if (inner && in_ > 1.5) continue; const E = P.edge(x, z);
          // against the stars stand big things: furniture set across the crest, so that no bare back shows for more than a step
          if (!low && (crest = !crest) && !inner) { const k = large(), s = 1.0 + r() * 0.3, d = 0.95 + in_ + r() * 0.35, X = x - gx * d, Z = z - gz * d, Hh = wallH * high(X, Z); if (at(rock, X, Z) < -0.6) heap.put(k.g, compose(X, Math.max(0.3, Hh - k.h * s * (0.35 + r() * 0.3)), Z, (r() - 0.5) * 0.24, ry + (r() - 0.5) * 0.9, (r() - 0.5) * 0.4, s), shade(k.dyed ? dye(x, z) : wood[Math.floor(r() * 6)], Math.max(0.25, lit)), 1, { a, kind: 1, h: Hh / 10, first: 0.01, go: true }); }
          for (let q = 0; q < 2; q++) {      // and the small things lie on top
            const d = 0.62 + in_ + (q ? r() : r() * 0.25) * Math.max(0.2, E - 1.0 - in_), j = (r() - 0.5) * 0.7, X = x - gx * d - gz * j, Z = z - gz * d + gx * j, D = at(rock, X, Z); if (D > -0.4 || D < 0.1 - P.edge(X, Z)) continue; const tall = r(), Hh = wallH * high(X, Z), k = tall < 0.22 ? large() : one(), g = tall > 0.95 ? things.umbrella : k.g;
            heap.put(g, compose(X, Hh + (tall < 0.22 ? -0.12 : 0.1), Z, (r() - 0.5) * 0.6, tall < 0.22 ? ry + (r() - 0.5) * 1.4 : r() * TAU, (r() - 0.5) * 0.6, tall < 0.22 ? 1 : 1.15 + r() * 0.45), shade(tall < 0.22 && !k.dyed ? wood[Math.floor(r() * 6)] : dye(x, z), Math.max(0.12, lit * 0.9)), 1, { a, kind: 1, h: Hh / 10, first: tall < 0.22 ? 0.02 : undefined, go: d < in_ + 0.9 }); }
          // on the camera's side, where the heap is cut down to a kerb, there is a crust of small things one can name, and tags hang over the edge
          if (gx + gz < -0.35) for (let q = low ? 1 : 0; q < 2; q++) { const d = lerp(1.15, E - 0.12, q ? r() : r() * 0.4), j = (r() - 0.5) * 0.8, X = x - gx * d - gz * j, Z = z - gz * d + gx * j, D = at(rock, X, Z); if (D > -0.9 || D < 0.05 - P.edge(X, Z)) continue; const Hh = wallH * high(X, Z), k = CRUST[Math.floor(r() * CRUST.length)], flat = k === 'sock' || k === 'glove' || k === 'key' || k === 'book' || k === 'glasses';
            heap.put(rough1[k], compose(X, Hh + (flat ? 0.34 : 0.26), Z, flat ? -1.4 + r() * 0.3 : (r() - 0.5) * 0.3, r() * TAU, (r() - 0.5) * 0.3, 1.0 + r() * 0.35), shade(r() < 0.3 ? warm[Math.floor(r() * 5)] : dye(X, Z), 0.75 + 0.3 * lit), 1, { a, kind: 1, h: Hh / 10, first: 0, stay: true }); } }
      }
    }
  }
  // ---- one big thing in every room, on the wall you see first
  const SETS = { arrivals, clockWall, giantTeddy, sockLine, reading, umbrellaTree, stairWell, doorStack, lanternPeak };
  for (const a of P.anchor) { const t = a.room.type, Sh = make(SETS[floor.sets[a.room.i]], r), g = ctx.keep(Sh.geometry()); g.computeBoundingBox(); let back = t === 'boss' ? 0.3 : Math.min(1.5, Math.max(0, g.boundingBox.max.z - 0.3));
    { // its ends reach into the room where the heap bends round it: the whole is set back as far as it goes, and what still stands out is bent back along the heap
      const p = g.attributes.position, c = Math.cos(a.rot), q = Math.sin(a.rot), low1 = [], out = (i, b) => { const x = p.getX(i), z = p.getZ(i), X = a.x - a.gx * b + c * x + q * z, Z = a.z - a.gz * b - q * x + c * z; return [at(rock, X, Z) - 0.5, X, Z]; }; for (let i = 0; i < p.count; i++) if (p.getY(i) < 2) low1.push(i);
      if (t !== 'boss') { const over = b => low1.reduce((n, i) => n + (out(i, b)[0] > 0), 0); let n = over(back); for (let k = 0, b0 = back; k < 4 && n > 12; k++) { const m = over(b0 += 0.25); if (m < n) { n = m; back = b0; } } }
      { let L = 9, ext = 0; for (let i = 0; i < p.count; i++) ext = Math.max(ext, -p.getZ(i)); for (const i of low1) { const u = -p.getZ(i); if (u > 0.2 && u < L && Math.abs(p.getX(i)) < 2.2) { const [d, X, Z] = out(i, back); if (d > -0.1) { const [gx, gz] = gradient(floor, rock, X, Z, 0.8); if (gx * a.gx + gz * a.gz < 0) L = u; } } } if (L < ext) for (let i = 0; i < p.count; i++) { const u = -p.getZ(i); if (u > 0) p.setZ(i, -u * L / ext); } }
      for (const side of [-1, 1]) { let L = 9, ext = 0; for (let i = 0; i < p.count; i++) ext = Math.max(ext, p.getX(i) * side); for (const i of low1) { const u = p.getX(i) * side; if (u < 0.9 || u > L) continue; const [d, X, Z] = out(i, back); if (d <= 0) continue; const [gx, gz] = gradient(floor, rock, X, Z, 0.8); if (d > 0.9 || gx * a.gx + gz * a.gz < 0.25) L = u; }
        if (L < ext) { const k0 = L * 0.6, k = (L - k0) / (ext - k0); for (let i = 0; i < p.count; i++) { const u = p.getX(i) * side; if (u > k0) p.setX(i, side * (k0 + (u - k0) * k)); } } }      // (where the heap is a thin ridge it is drawn in, so that it does not come out on the other side)
      for (const i of low1) for (let k = 0; k < 7; k++) { const [d, X, Z] = out(i, back); if (d <= 0) break; const [gx, gz] = gradient(floor, rock, X, Z, 0.8); p.setX(i, p.getX(i) - (c * gx - q * gz) * d); p.setZ(i, p.getZ(i) - (q * gx + c * gz) * d); } }
    heap.put(g, new THREE.Matrix4().compose(new THREE.Vector3(a.x - a.gx * back, 0, a.z - a.gz * back), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a.rot, 0)), new THREE.Vector3(1, 1, 1)), null, 1, { a: [a.gx, a.gz], kind: 0.5, first: -1 }); }
  { // far up the boss's mountain somebody still has a light on: windows, clocks and lamps, so that one sees how high it goes
    const a = P.anchor.at(-1), lit = [K.litWindow, s => K.clock(s, { glow: 0.8 }), K.litWindow, s => K.lantern(s)].map(f => ctx.keep(make(f).geometry())), size = [0.95, 1.5, 0.75, 1.9], put1 = []; const { runs, O } = ctx.wallRuns;
    for (const run of runs) for (let i = 0; i < run.v.length; i++) { const x = O[run.v[i] * 2], z = O[run.v[i] * 2 + 1], dx = x - a.x, dz = z - a.z, side = Math.abs(dx * a.gz - dz * a.gx); if (side > 13.5 || side < 2.6 || -(dx * a.gx + dz * a.gz) < -9 || at(rock, x, z) < -1) continue; const g = gradient(floor, rock, x, z, 0.8); if (g[0] * a.gx + g[1] * a.gz < 0.2) continue; put1.push([x, z, g]); }
    const n = Math.min(low ? 8 : 15, put1.length), done = []; for (let k = 0, t = 0; k < n && t < 200; t++) { const [x, z, [gx, gz]] = put1[Math.floor(r() * put1.length)], H = wallH * high(x, z), y = H * (0.32 + 0.6 * r()); if (H < 4.4 || y < 2.2 || done.some(q => Math.hypot(q[0] - x, (q[1] - y) * 1.2, q[2] - z) < 1.7)) continue; done.push([x, y, z]); const v = k++ % 4, m = compose(x, y, z, 0, Math.atan2(gx, gz) + (r() - 0.5) * 0.4, (r() - 0.5) * 0.24, size[v]); snug(m, lit[v], x, z, gx, gz, 0.22 - 0.75 * y / H, true); heap.put(lit[v], m, v === 1 ? dye(x, z) : null, 1, { a: [gx, gz], h: (y + 0.8) / H, first: 0, ax: x, az: z }); }
  }
  const t1 = performance.now();
  // ---- what stands in the rooms
  const doors = [], clocks = [], litter = ['sock', 'key', 'glove', 'book', 'shoe', 'hat', 'glasses', 'ballToy', 'duck', 'blockToy', 'mobile', 'clock'], towers = [0, 1, 2].map(k => ctx.keep(make(S => { K.luggageTower(S, rng(k * 77 + 5), 6 + k); }).geometry())), big = c => dyes[c % dyes.length], bunnies = [];
  for (const p of floor.props) {
    const { x, z, rot, s, v } = p, c = big(v), a = at(rock, x, z) < 1.5 ? gradient(floor, rock, x, z, 0.6) : null;
    switch (p.name) {
      case 'claims_counter': stand(G(K.counter, v % 3), x, 0, z, rot, s, null, { a }); break;
      case 'luggage_tower': stand(towers[v % 3], x, 0, z, rot + v, s, null, { a }); break;
      case 'lone_door': stand(G(K.doorFrame), x, 0, z, rot, s, big(v + 3)); doors.push({ ...p, tint: big(v + 5), open: 0.4 }); break;
      case 'tall_clock': stand(G(K.tallClock, emptyCase), x, 0, z, rot, s, col(v % 2 ? '#8a5a5c' : '#7d5f92'), { a }); clocks.push(p); break;
      case 'phone_booth': stand(G(K.booth), x, 0, z, rot, s, null, { a }); break;
      case 'balloon_trunk': stand(things.trunk, x, 0, z, rot, s, c); for (let i = 0; i < 4; i++) stand(G(K.balloon), x + (i - 1.5) * 0.36, 2.55 + ((v >> i) % 3) * 0.3, z + ((v >> i) % 5 - 2) * 0.12, i * 1.7, 0.8, [warm[1], dyes[5], warm[0], dyes[0]][(i + v) % 4], { rz: (i - 1.5) * -0.13, sway: 0.6, a }); break;
      case 'armchair': stand(G(K.armchair), x, 0, z, rot, s, big(v + 1)); if (v % 3 === 0) stand(things.teddy, x, 0.55, z, rot, 0.62, warm[2]); break;
      case 'claim_post': stand(G(K.claimPost), x, 0, z, rot, s, null); break;
      case 'rocking_horse': stand(G(K.horse), x, 0, z, rot, s, dyes[13]); break;
      case 'lost_teddy': stand(G(K.teddy, 12), x, 0, z, rot, s, [warm[4], dyes[9], dyes[5]][v % 3]); break;
      case 'suitcases': stand(G(K.suitcase), x, 0, z, rot + 0.2, s * 1.1, c); stand(G(K.suitcase, 0.7, 0.8, 0.24), x + Math.cos(rot) * 0.42, 0, z - Math.sin(rot) * 0.42, rot - 0.3, s, big(v + 4), { rx: -0.12 }); stand(things.hat, x + 0.05, 0.62 * s, z, v, 0.9, big(v + 7)); break;
      case 'stair_stump': stand(G(K.stairStump), x, 0, z, rot, s, null); break;
      case 'stair_fallen': stand(G(K.stairFallen), x, 0, z, rot, s, null); break;
      case 'stair_tread': stand(G(K.stairTread), x, 0, z, rot, s, null); break;
      case 'book_pile': stand(G(K.bookPile, v % 4, 7 + v % 3 * 2), x, 0, z, rot, s, null, { a }); break;
      case 'hat_stand': stand(G(K.hatStand), x, 0, z, rot, s, null, { a }); break;
      case 'umbrella_stand': stand(G(K.umbrellaStand), x, 0, z, rot, s, null, { a }); break;
      case 'clock_heap': stand(G(K.clockHeap), x, 0, z, rot, s, null, { a }); break;
      case 'small_chair': stand(G(K.smallChair), x, 0, z, rot, s, null); break;
      case 'empty_frame': stand(G(K.doorFrame), x, 0, z, rot, s, col('#8c84b4')); break;
      case 'shoe_row': stand(G(K.shoeRow), x, 0, z, rot, s, null); break;
      case 'litter': { const k = litter[v % litter.length], flat = /sock|key|glove|book|mobile|glasses/.test(k); stand(things[k], x, flat ? 0.07 : 0, z, rot, s * 0.8, v % 5 ? c : warm[v % 5], { rx: flat ? -Math.PI / 2 : 0, sh: 0.8 }); break; }
      case 'dust_bunny': bunnies.push(p); break;
    }
  }
  const shadeG = whiteTint(ctx, ctx.keep(make(K.lampShade).geometry())), body = G(K.lampBody), boat = G(lanternBoat);
  for (const l of floor.lights) if (l.name === 'afloat') stand(boat, l.x, 0.75, l.z, l.seed, 1, null, { sway: 0.5 }); else { stand(body, l.x, 0, l.z, l.rot, 1, null); solid.put(shadeG, compose(l.x, 0, l.z, 0, l.rot, 0, 1), col(l.color), 1); }
  // a wind goes through every so often; near the hero everything that hangs stirs. What is tall on the camera's side is cut off clean, like the heap behind it
  const sway = `vSl = 99.0; if (uCut > 0.5 && dot(aN, aN) > 0.1) vSl = max(0.6, caveCut(aN, position.xz) * uWallH + 0.4); if (aM.w > 0.02) { vec3 wp = transformed; float hn = smoothstep(4.0, 0.5, distance(wp.xz, uHero.xy)), gu = pow(0.5 + 0.5 * sin(dot(wp.xz, vec2(0.16, 0.11)) - uTimeC * 0.8), 4.0), ph = uTimeC * (1.3 + hn * 2.0) + wp.x * 1.3 + wp.z * 0.9, am = aM.w * (0.05 + gu * 0.24 + hn * 0.12); transformed += vec3(sin(ph) * am + gu * aM.w * 0.12, sin(uTimeC * 0.9 + wp.x * 0.7) * aM.w * 0.10, cos(ph * 0.8) * am); }`;
  const swayMat = lost(ctx, 'sway', { pars: 'varying float vSl;\n#ifdef attribute\n attribute vec2 aN;\n#endif\n', vertex: sway, fragment: 'if (vCave.y > vSl) discard;' });
  const chunks = heap.build(ctx, lost(ctx, 'heap', { ...CUTTER, fragment: FRAME + DUSK }), { name: 'heap' });
  const solids = solid.build(ctx, swayMat, { cast: true, name: 'things', cut: false });
  // the pendulums still go, each in its own time
  if (clocks.length) { const pm = lost(ctx, 'pend', { vertex: '{ float pa = sin(uTimeC * 2.6 + instanceMatrix[3].x * 3.0) * 0.16; vec2 pq = transformed.xy - vec2(0.0, 1.5); transformed.xy = vec2(0.0, 1.5) + mat2(cos(pa), sin(pa), -sin(pa), cos(pa)) * pq; if (uCut > 0.5 && caveCut(normalize(instanceMatrix[2].xz), instanceMatrix[3].xz) < 0.5) transformed = vec3(0.0, -50.0, 0.0); }' }); ctx.instances('pendulum', [{ geometry: G(K.pendulum), material: pm }], clocks, { cast: false, chunk: 400 }); }
  // ---- umbrellas stuck in the heaps: they open as you come by, and shut behind you
  {
    const spots = []; for (const n of floor.rooms) for (let t = 0, k = 0; t < 40 && k < (n.type === 'boss' ? 5 : 3); t++) { const a = -Math.PI * 0.75 + (r() - 0.5) * 2.6, c = Math.cos(a), s = Math.sin(a); let d = n.r * 0.4; while (d < n.r + 4 && at(rock, n.cx + c * d, n.cz + s * d) > 0.05) d += 0.2; const x = n.cx + c * d, z = n.cz + s * d; if (d > n.r + 3 || !free(x, z, 3.4) || high(x, z) < 0.85 || spots.some(q => Math.hypot(q.x - x, q.z - z) < 2.6)) continue; const [gx, gz] = gradient(floor, rock, x, z, 0.8); k++; spots.push({ x: x - gx * 0.25, y: 1.75 + r() * 0.8, z: z - gz * 0.25, s: 1.3 + r() * 0.35, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55 + r() * 0.35, Math.atan2(gx, gz) + (r() - 0.5) * 0.6, 0, 'YXZ')), color: [C.rose, C.gold, C.teal, C.coral, C.lilac][Math.floor(r() * 5)], gx, gz }); }
    if (spots.length) { const g = ctx.keep(make(K.umbrella, 8, { stripe: true, glow: 0.05 }).geometry()), im = new THREE.InstancedMesh(g, lost(ctx, 'brolly', { vertex: `{ vec3 ip = instanceMatrix[3].xyz; float sd = fract(ip.x * 3.7), op = smoothstep(5.2 + sd, 3.0 + sd, distance(ip.xz, uHero.xy)), b2 = sin(op * 3.14159) * 0.12, k = 0.17 + 0.83 * op + b2; if (transformed.y > 0.6 && transformed.y < 1.125) { float rr = length(transformed.xz); transformed.xz *= k; transformed.y -= rr * (1.0 - op) * 0.72; } if (uCut > 0.5 && caveCut(normalize(instanceMatrix[2].xz), ip.xz) < 0.75) transformed = vec3(0.0, -60.0, 0.0); }` }), spots.length); spots.forEach((q, i) => { im.setMatrixAt(i, M.compose(V.set(q.x, q.y, q.z), q.q, S.setScalar(q.s))); im.setColorAt(i, col(q.color)); }); im.frustumCulled = false; im.receiveShadow = true; im.name = 'cave:brollies'; ctx.add(im); }
  }
  // ---- doors that open on nothing: they open a little further when you come near
  const leafM = lost(ctx, 'leaf'), leaf = new THREE.InstancedMesh(G(K.doorLeaf), leafM, Math.max(1, doors.length)), hole = new THREE.InstancedMesh(doorHole(ctx), behindDoor(ctx), Math.max(1, doors.length)); leaf.count = hole.count = doors.length; leaf.castShadow = true; leaf.frustumCulled = hole.frustumCulled = false; leaf.name = hole.name = 'cave:door';
  doors.forEach((d, i) => { hole.setMatrixAt(i, M.compose(V.set(d.x, 0, d.z), Q.setFromEuler(E.set(0, d.rot, 0)), S.set(d.s, d.s, d.s))); leaf.setColorAt(i, d.tint); }); ctx.add(leaf); ctx.add(hole);
  const swing = d => { const c = Math.cos(d.rot), s = Math.sin(d.rot), hx = -0.53 * d.s, hz = 0.05 * d.s; return M.compose(V.set(d.x + c * hx + s * hz, 0, d.z - s * hx + c * hz), Q.setFromEuler(E.set(0, d.rot - d.open, 0)), S.set(d.s, d.s, d.s)); }; doors.forEach((d, i) => leaf.setMatrixAt(i, swing(d)));
  // ---- dust bunnies: they do not like company
  if (bunnies.length) { const g = ctx.keep(K.rough(bunny).geometry()), m = lost(ctx, 'bunny', { vertex: 'vec2 bo = instanceMatrix[3].xz - uHero.xy; float bl = length(bo) + 1e-3, bf = smoothstep(2.4, 0.3, bl), bp = instanceMatrix[3].x * 5.0; float bh = abs(sin(uTimeC * (1.2 + bf * 7.0) + bp)) * (0.03 + bf * 0.22); vec3 bw = vec3(bo.x / bl * bf * 1.5, bh, bo.y / bl * bf * 1.5); transformed += transpose(mat3(instanceMatrix)) * bw / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); transformed.y *= 1.0 + sin(uTimeC * 2.0 + bp) * 0.05;' }); ctx.instances('bunny', [{ geometry: g, material: m }], bunnies.map(b => ({ x: b.x, z: b.z, rot: b.rot, s: b.s, color: ['#776f94', '#8c7a98', '#625e86'][b.v % 3] })), { cast: false, chunk: 400 }); }
  // ---- three grounds from one
  {
    const m = ctx.parts.floor, p = m.geometry.attributes.position, W = new Float32Array(p.count * 3), kind = floor.rooms.map(n => n.type === 'boss' ? 2 : n.type === 'start' ? 0 : (n.i + (floor.seed % 3)) % 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = [99, 99, 99], q = wav(x * 1.7, z * 1.7) * 1.6; for (const n of floor.rooms) d[kind[n.i]] = Math.min(d[kind[n.i]], (n.type === 'boss' ? -40 * step(n.r + 3, n.r - 1, Math.hypot(x - n.cx, z - n.cz)) : 0) + Math.hypot(x - n.cx, z - n.cz) - n.r + (kind[n.i] - 1) * q); for (let k = 0; k < 3; k++) W[i * 3 + k] = -Math.min(d[k], 60); }
    // each square of ground is drawn only with the grounds that are in it
    m.geometry.setAttribute('aW', new THREE.BufferAttribute(W, 3)); const mats = [m.material, floorMat(ctx, 1), floorMat(ctx, 2)], squares = m.chunks || [m];
    for (const o of squares) { const I = o.geometry.index.array, has = [false, false, false]; for (let i = 0; i < I.length; i++) { const v = I[i] * 3, a = W[v], b = W[v + 1], c = W[v + 2], top = Math.max(a, b, c) - 0.6; if (a > top) has[0] = true; if (b > top) has[1] = true; if (c > top) has[2] = true; } o.geometry.setAttribute('aW', m.geometry.attributes.aW); let mine = true; for (let t = 0; t < 3; t++) { if (!has[t]) continue; if (mine) { Object.defineProperty(o, 'material', { value: mats[t], writable: true, configurable: true }); mine = false; } else { const q = new THREE.Mesh(o.geometry, mats[t]); q.receiveShadow = true; q.matrixAutoUpdate = false; q.name = 'cave-floor'; ctx.add(q); } } }
  }
  // ---- what lies on the floors: light out of doors and clocks, and chalk
  const marks = floorMarks(ctx, P, doors), wellsUp = risers(ctx, lost);
  // ---- rugs, each lying a little wrong
  {
    const list = []; for (const n of floor.rooms) { if (n.type === 'gulf' || n.type === 'boss' || n.type === 'lair') continue; for (let t = 0, k = 0; t < 30 && k < (n.r > 9 ? 2 : 1); t++) { const w = 2.2 + r() * 1.2, h = w * (1.35 + r() * 0.3), a = r() * TAU, q = Math.sqrt(r()) * n.r * 0.6, x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q, rot = r() * TAU, c = Math.cos(rot), s = Math.sin(rot); let ok = !list.some(l => Math.hypot(l.x - x, l.z - z) < (l.h + h) * 0.45) && !marks.some(q => Math.hypot(q.x - x, q.z - z) < q.R + h * 0.5) && !floor.props.some(p => p.r > 0 && Math.hypot(p.x - x, p.z - z) < p.r + w * 0.4 && p.name !== 'armchair'); for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const X = x + c * u * w / 2 + s * v * h / 2, Z = z - s * u * w / 2 + c * v * h / 2; if (at(rock, X, Z) < 0.5 || at(pit, X, Z) < 0.4) ok = false; } if (ok) { list.push({ x, z, w, h, rot }); k++; } } }
    if (list.length) { const im = new THREE.InstancedMesh(ctx.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3))), rugMat(ctx), list.length); list.forEach((l, i) => { im.setMatrixAt(i, M.compose(V.set(l.x, 0.014, l.z), Q.setFromEuler(E.set(0, l.rot, 0)), S.set(l.w, 1, l.h))); im.setColorAt(i, col([C.rose, C.indigo, C.teal, C.plum][i % 4], 0.72)); }); im.receiveShadow = true; im.name = 'cave:rug'; ctx.add(im); }
  }
  // ---- the nothing, and what is adrift in it
  const back = new THREE.Mesh(ctx.keep(new THREE.PlaneGeometry(2, 2)), nothing(ctx)); back.frustumCulled = false; back.renderOrder = -1000; back.name = 'cave-void'; ctx.add(back);
  const drift = lost(ctx, 'drift', { glow: 2.4, vertex: `float dp = fract(dot(instanceMatrix[3].xyz, vec3(0.137, 0.371, 0.213))) * 6.283, da = sin(uTimeC * 0.17 + dp) * 1.3, db = sin(uTimeC * 0.13 + dp * 2.0) * 0.6; mat3 dr = mat3(cos(da), 0.0, -sin(da), 0.0, 1.0, 0.0, sin(da), 0.0, cos(da)) * mat3(1.0, 0.0, 0.0, 0.0, cos(db), sin(db), 0.0, -sin(db), cos(db)); transformed = dr * transformed; transformed.y += sin(uTimeC * 0.33 + dp * 3.0) * 0.45; vNormal = normalize(normalMatrix * mat3(instanceMatrix) * dr * objectNormal);`, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.085, 0.20);' });
  const x0 = floor.ox, z0 = floor.oz, x1 = x0 + floor.w * 0.5, z1 = z0 + floor.h * 0.5, area = (x1 - x0) * (z1 - z0), sky = [];
  const lite = Object.fromEntries(['umbrella', 'suitcase', 'teddy', 'key', 'sock', 'clock', 'lantern', 'book', 'glove', 'shoe', 'balloon', 'roomBit'].map(k => [k, ctx.keep(K.rough(K[k]).geometry())]));
  const afloat = (g, list, up) => { if (!list.length) return; const im = new THREE.InstancedMesh(g, drift, list.length); list.forEach((q, i) => { im.setMatrixAt(i, M.compose(V.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.rx ?? (r() - 0.5) * 2, r() * TAU, q.rz ?? (r() - 0.5) * 2)), S.setScalar(q.s))); im.setColorAt(i, q.c || dye(q.x, q.z)); }); im.frustumCulled = false; im.name = 'cave:adrift'; ctx.add(im); if (up) sky.push(im); };
  const spot = (y0, y1, s0, s1, o = {}) => ({ x: lerp(x0 - 12, x1 + 12, r()), z: lerp(z0 - 12, z1 + 12, r()), y: lerp(y0, y1, r()), s: lerp(s0, s1, r()), ...o }), many = (n, f) => Array.from({ length: Math.round(n * (low ? 0.4 : 1)) }, f), per = Math.min(1.8, area / 6500);
  for (const k of ['umbrella', 'suitcase', 'teddy', 'key', 'lantern', 'book']) afloat(lite[k], many(24 * per, () => spot(-15, -3.5, 1.0, 1.9)));
  afloat(lite.roomBit, many(9 * per, () => spot(-13, -8, 0.9, 1.3, { rx: (r() - 0.5) * 0.3, rz: (r() - 0.5) * 0.3 })));
  // over the rooms, only for eyes on the ground
  const inRoom = (y0, y1, s0, s1, o = {}) => { const n = r.pick(floor.rooms), a = r() * TAU, d = Math.sqrt(r()) * n.r; return { ...spot(y0, y1, s0, s1, o), x: n.cx + Math.cos(a) * d, z: n.cz + Math.sin(a) * d }; }, flat = { rx: 0, rz: 0 };
  afloat(lite.balloon, many(46, () => inRoom(4.6, 7.5, 0.8, 1.2, flat)), true); afloat(lite.umbrella, many(30, () => inRoom(4.4, 10, 1, 1.9, { rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 })), true); for (const k of ['suitcase', 'key']) afloat(lite[k], many(20, () => inRoom(5.5, 11, 0.9, 1.6)), true);
  { // far off: whole rooms, doors, beds and stairs, half lost in the dusk
    const all = new K.Shape(); all.lite = true; const far = [[K.roomBit, 1.5, 3], [K.doorFrame, 2, 4], [K.umbrella, 4, 9], [K.tallClock, 2, 4], [K.bed, 1.5, 3], [K.teddy, 3, 7], [s => K.stairs(s, 11), 1.2, 2.2], [s => K.suitcase(s), 4, 8], [K.roomBit, 1.5, 3]]; let n = 0;
    for (let t = 0; t < 400 && n < (low ? 16 : 34); t++) { const x = lerp(x0 - 34, x1 + 34, r()), z = lerp(z0 - 34, z1 + 34, r()), y = lerp(-6, 24, r()), d = x > x0 && x < x1 && z > z0 && z < z1 ? at(rock, x, z) : -20; const [fn, a, b] = far[n % far.length], k = lerp(a, b, r()); if (y - k < 10 && d > -6 - k) continue; n++; const c = dye(x, z).clone().multiplyScalar(0.6); all.at(mat(x, y, z, (r() - 0.5) * 0.5, r() * TAU, (r() - 0.5) * 0.5, k), s => dyeing(s, c, fn)); }
    const o = new THREE.Mesh(ctx.keep(all.geometry()), still(ctx)); o.name = 'cave:far'; ctx.add(o); sky.push(o); ctx.far = o;
  }
  { // claim tags on strings from heap to heap, high enough that nobody walks into them; a tag near the camera draws in to nothing
    const all = new K.Shape(), mid = [], ends = []; for (const n of floor.rooms) for (let t = 0, k = 0; t < 16 && k < (low ? 1 : n.type === 'boss' ? 2 : 3); t++) { const a0 = r() * TAU, a1 = a0 + 1.6 + r() * 2.4, p = [a0, a1].map(a => { let d = 1; while (d < n.r + 4 && at(rock, n.cx + Math.cos(a) * d, n.cz + Math.sin(a) * d) > 0) d += 0.25; const x = n.cx + Math.cos(a) * (d + 0.7), z = n.cz + Math.sin(a) * (d + 0.7), H = wallH * high(x, z); return [x, Math.max(5.1, Math.min(6.6, H + 0.5)), z, d, H]; }); if (p.some(q => q[3] > n.r + 3)) continue;
      if (n.type === 'boss') { let hit = false; for (let i = 0; i <= 12; i++) { const u = i / 12; if (segDist(lerp(p[0][0], p[1][0], u), lerp(p[0][2], p[1][2], u), [n.cx, n.cz], [floor.ask.x, floor.ask.z]) < 4) hit = true; } if (hit) continue; }      // never between the floor and the lantern
      k++; const L = Math.hypot(p[0][0] - p[1][0], p[0][2] - p[1][2]), sag = Math.min(0.55, L * 0.03), f = u => [lerp(p[0][0], p[1][0], u), lerp(p[0][1], p[1][1], u) - Math.sin(u * Math.PI) * sag, lerp(p[0][2], p[1][2], u)], pts = []; for (let i = 0; i <= 8; i++) pts.push(f(i / 8)); all.lite = true; let b = all.verts; all.tube(pts, 0.013, C.wood2, { k: 3, n: 12 }); for (const q of p) if (q[1] > q[4] + 0.3) all.cyl(q[0], q[4] - 0.6, q[2], 0.05, 0.035, q[1] - q[4] + 0.75, C.wood2, { n: 5 }); for (; b < all.verts; b++) mid.push(0, -99, 0); const ry = Math.atan2(p[1][0] - p[0][0], p[1][2] - p[0][2]) + Math.PI / 2, m = Math.floor(L / 1.15);
      for (let i = 1; i < m; i++) { if (r() < 0.16) continue; const q = f(i / m); b = all.verts; all.at(mat(...q, 0, ry + (r() - 0.5) * 0.8, (r() - 0.5) * 0.24, 1.1 + r() * 0.7), K.claimCard); for (; b < all.verts; b++) mid.push(...q); } }
    if (all.verts) { const g = all.geometry(), a = g.attributes.aM; for (let i = 0; i < a.count; i++) a.setW(i, 0.95); g.setAttribute('aC', new THREE.Float32BufferAttribute(mid, 3)); const o = new THREE.Mesh(ctx.keep(g), lost(ctx, 'strings', { pars: 'varying float vSl;\n#ifdef attribute\n attribute vec2 aN; attribute vec3 aC;\n#endif\n', vertex: 'if (aC.y > -50.0 && !isOrthographic) transformed = mix(aC, transformed, smoothstep(5.0, 6.6, distance(aC, cameraPosition)));' + sway })); o.name = 'cave:strings'; ctx.add(o); sky.push(o); }
  }
  // ---- the stage: the great question over the gap, with what it has collected going round it, a carousel of big things in the gap round the floor, and another overhead
  const boss = floor.rooms.at(-1), plaza = floor.plaza, ask = floor.ask, ax = ask.x, az = ask.z, K_ = 1.72, face0 = Math.atan2(-Math.cos(ask.a), -Math.sin(ask.a));
  const sign = new THREE.Mesh(G(K.askLantern), lost(ctx, 'ask')); sign.position.set(ax, -0.1, az); sign.scale.setScalar(K_); sign.rotation.y = face0; sign.castShadow = true; sign.name = 'cave:lantern'; ctx.add(sign);
  const glow = halo(ctx, ax, 4.8, az, 17), dot = halo(ctx, ax, 0.8, az, 7);
  const ringA = orbit(ctx, 'collected', [K.umbrella, K.key, K.teddy, tagBig, K.clock, tagBig, K.sock, K.umbrella, tagBig, K.radio, K.hat, tagBig, K.glove, K.lantern].map((fn, i) => ({ fn: s => fn(s), R: 2.7 + (i % 3) * 0.55, y: 1.2 + (i * 2.3) % 5.2, k: fn === tagBig ? 2.2 : 0.99 })), { x: ax, z: az, y: 0.6, spin: 0.2 });
  const R1 = plaza.r + 2.15, low_ = [K.umbrella, K.trunk, K.horse, K.umbrella, s => K.teddy(s, 10), K.armchair, s => K.lantern(s), s => K.suitcase(s), K.umbrella, s => K.clock(s), K.bed, s => K.books(s), K.umbrella, K.radio], sizes = [1.5, 1.15, 1.2, 1.3, 1.4, 1.1, 2.4, 1.5, 1.5, 1.9, 0.72, 1.7, 1.4, 1.7];
  const ringLow = orbit(ctx, 'carousel', low_.map((fn, i) => ({ fn: i % 4 ? fn : s => K.umbrella(s, 8, { stripe: true }), R: R1 + Math.sin(i * 2.4) * 0.35, y: 0.55 + Math.sin(i * 1.9) * 0.45, k: sizes[i] * 0.92 + (sizes[i] > 1 ? 0.1 : 0), c: i % 4 ? undefined : [C.rose, C.coral, C.gold, C.teal][i / 4 % 4 | 0] })), { x: plaza.x, z: plaza.z, spin: 0.13, dodge: R1 });
  const hub = 9.6, items = [K.horse, K.umbrella, K.armchair, s => K.teddy(s, 10), s => K.tallClock(s), K.umbrella, s => K.suitcase(s), K.bed, K.doorFrame, K.trunk].map((fn, i, l) => ({ fn: s => { fn(s); }, R: plaza.r * 0.62, y: -1.6 + Math.sin(i / l.length * TAU) * 0.8, k: 1.25, ph: i / l.length * TAU }));
  const ringHigh = orbit(ctx, 'carousel', items, { x: plaza.x, z: plaza.z, y: hub - 0.6, spin: 0.13 });
  const crown = new THREE.Group(), cs = new K.Shape(); { cs.ring(0, 0, 0, plaza.r * 0.62, 0.05, C.gold, { rx: Math.PI / 2, n: 60, k: 5, metal: 0.5, rough: 0.35 }).ring(0, 0.75, 0, plaza.r * 0.2, 0.05, C.gold, { rx: Math.PI / 2, n: 30, k: 5, metal: 0.5, rough: 0.35 }); const n = items.length; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(-a), s = Math.sin(a), R = plaza.r * 0.62; cs.tube([[c * R, 0, s * R], [c * R * 0.6, 0.12, s * R * 0.6], [c * R * 0.3, 0.75, s * R * 0.3]], 0.022, C.cream, { k: 4, n: 8 }).cyl(c * R, -1.5, s * R, 0.012, 0.012, 1.5, C.cream, { n: 4 }); for (const u of [0.45, 0.62, 0.8]) K.tag(cs, c * R * u, 0.1 + (0.8 - u) * 0.5, s * R * u, 2, { ry: -a, glow: 0.35 }); } cs.at(mat(0, 0.2, 0, 0, 0, 0, 3), s => K.lantern(s)); } const cm = new THREE.Mesh(ctx.keep(cs.geometry()), still(ctx)); crown.add(cm); crown.position.set(plaza.x, hub, plaza.z); crown.name = 'cave:crown'; ctx.add(crown);
  // the biggest of what was lost goes by just outside the floor and below it, where the camera above always looks and nobody is hidden by it
  const R2 = plaza.r + 3.0, deepOnes = [[K.bed, 1.75, C.teal], [s => K.clock(s, { glow: 0.7 }), 4.2, C.rose], [K.horse, 2.1, C.lilac], [K.piano, 1.9, '#6a5a92'], [s => K.umbrella(s, 8, { stripe: true, glow: 0.12 }), 2.9, C.coral], [K.armchair, 2.2, C.gold], [s => K.teddy(s, 12), 2.5, WARM[4]]];
  const deepY = { value: 0 }, ringDeep = orbit(ctx, 'carousel-deep', deepOnes.map(([fn, k, c], i) => ({ fn, k, c, R: R2 + (i % 2) * 0.5, y: -1.9 + (i % 3) * 0.28, slow: 0.35 })), { x: plaza.x, z: plaza.z, spin: -0.085, dodge: R2, sink: deepY });
  sky.push(ringHigh, crown);
  const afloats = P.adrift.map((q, i) => { const o = new THREE.Mesh(ctx.lostRoom ||= ctx.keep(make(K.lostRoom).geometry()), still(ctx)); o.position.set(q.x, q.y, q.z); o.scale.setScalar(q.s); o.receiveShadow = true; o.name = 'cave:adriftroom'; ctx.add(o); return { o, q, i }; });
  // ---- things let go of the edge near the hero and fall, slowly, without a sound
  const NP = low ? 6 : 14, fall = Array.from({ length: NP }, () => new THREE.Vector4(0, -90, 0, 0)), falls = Array.from({ length: NP }, (_, i) => ({ t: -i * 0.7, e: null })); let faller = null;
  if (edges.length) { const Sf = new K.Shape(), I = []; for (let i = 0; i < NP; i++) { const base = Sf.verts; dyeing(Sf, [...DYES, ...WARM][(i * 7) % 19], [K.sock, K.key, K.hat, s => K.book(s), K.shoe, s => K.suitcase(s), tagBig, K.glove][i % 8]); for (let v = base; v < Sf.verts; v++) I.push(i); } const g = Sf.geometry(); g.setAttribute('aI', new THREE.Float32BufferAttribute(I, 1)); faller = new THREE.Mesh(ctx.keep(g), lost(ctx, 'fall', { uniforms: { uFall: { value: fall } }, pars: `#ifdef attribute\n attribute float aI; uniform vec4 uFall[${NP}];\n#endif\n`, vertex: '{ vec4 f = uFall[int(aI + 0.5)]; float a = f.w * 2.1 + aI, b = f.w * 1.3, k = smoothstep(-10.0, -5.0, f.y) * smoothstep(0.0, 0.35, f.w); mat3 q = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a)) * mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b)); transformed = f.xyz + q * (position - vec3(0.0, 0.25, 0.0)) * k; vNormal = normalize(normalMatrix * (q * objectNormal)); }' })); faller.frustumCulled = false; faller.name = 'cave:falling'; ctx.add(faller); }
  // ---- paper planes, two or three to a room
  const pl = floor.rooms.flatMap((n, i) => Array.from({ length: i === floor.rooms.length - 1 ? 5 : 2 }, (_, k) => ({ n, a: r() * TAU, v: (0.22 + r() * 0.16) * (k % 2 ? 1 : -1), R: n.r * (0.42 + r() * 0.3), y: 2.3 + r() * 1.1, e: 0.6 + r() * 0.4 }))), planes = new THREE.InstancedMesh(G(K.plane), lost(ctx, 'plane', {}, { side: THREE.DoubleSide }), pl.length); planes.frustumCulled = false; planes.name = 'cave:planes'; ctx.add(planes);
  ctx.laf = { heap: heap.t, solid: solid.t, heapMs: Math.round(t1 - t0), ms: Math.round(performance.now() - t0) };

  return { update(dt, { hero, camera, time, above }) {
    skyU.uT.value = time; wellsUp?.(above); const px = camera.position.x, pz = camera.position.z, inBoss = hero ? step(boss.r + 9, boss.r + 2, Math.hypot(hero.x - boss.cx, hero.z - boss.cz)) : 0; skyU.uMoon.value = 1 - inBoss;
    if (hero) for (const o of chunks) { const s = o.geometry.boundingSphere, d = above ? 0 : Math.hypot(s.center.x - px, s.center.z - pz) - s.radius * 0.75, n = o.geometry.index.count; o.geometry.setDrawRange(0, Math.ceil(n / 3 * (above ? (hero && Math.hypot(s.center.x - hero.x, s.center.z - hero.z) > 17 ? 0.6 : 0.84) : d > 34 ? 0.10 : d > 20 ? 0.24 : d > 9 ? 0.42 : d > 2 ? 0.72 : 1)) * 3); o.visible = d < 70; } for (const o of sky) o.visible = !above;
    if (hero) for (const o of solids) { const c = o.geometry.boundingSphere; o.castShadow = Math.hypot(c.center.x - hero.x, c.center.z - hero.z) - c.radius < 7; }      // a shadow far off is not worth drawing everything twice
    // the stage is only there when one can see it
    const far = hero ? Math.hypot(hero.x - boss.cx, hero.z - boss.cz) : 0, on = above ? far < boss.r + 22 : far < 60; for (const o of [sign, glow, dot, ringA, ringLow, ringDeep]) o.visible = on; if (!above) ringHigh.visible = crown.visible = far < 45; leaf.visible = hole.visible = doors.length > 0;
    for (const { o, q, i } of afloats) { o.rotation.set(Math.sin(time * 0.31 + i) * 0.045, q.rot + Math.sin(time * 0.12 + i * 2) * 0.16, Math.cos(time * 0.27 + i) * 0.05); o.position.y = q.y + Math.sin(time * 0.42 + i) * 0.16; }
    if (ctx.far) ctx.far.position.y = Math.sin(time * 0.12) * 0.8; deepY.value = above ? 0 : -1.3; crown.rotation.y = -time * 0.13;
    if (hero) { const d = Math.atan2(hero.x - ax, hero.z - az) - face0, w = face0 + clamp(Math.atan2(Math.sin(d), Math.cos(d)), -0.9, 0.9); sign.rotation.y += (w - sign.rotation.y) * Math.min(1, dt * 1.5); sign.rotation.z = Math.sin(time * 0.6) * 0.035; sign.position.y = -0.1 + Math.sin(time * 0.45) * 0.12; }      // the question is always for you
    pl.forEach((p, i) => { const a = p.a + time * p.v, d = Math.sign(p.v), x = p.n.cx + Math.cos(a) * p.R, z = p.n.cz + Math.sin(a) * p.R * p.e, vx = -Math.sin(a) * p.R * d, vz = Math.cos(a) * p.R * p.e * d; planes.setMatrixAt(i, M.compose(V.set(x, p.y + Math.sin(a * 3 + i) * 0.45, z), Q.setFromEuler(E.set(-Math.cos(a * 3 + i) * 0.25 * d, Math.atan2(vx, vz), d * -0.45, 'YXZ')), S.setScalar(0.62 * (above ? 1 : step(1.6, 4.2, Math.hypot(x - px, z - pz)))))); }); planes.instanceMatrix.needsUpdate = true;
    if (hero) { let moved = false; doors.forEach((d, i) => { const want = 0.35 + 1.25 * step(4.5, 1.6, Math.hypot(d.x - hero.x, d.z - hero.z)), n = d.open + (want - d.open) * Math.min(1, dt * 2.4); if (Math.abs(n - d.open) < 1e-4) return; d.open = n; leaf.setMatrixAt(i, swing(d)); moved = true; }); if (moved) leaf.instanceMatrix.needsUpdate = true; }
    if (faller && hero) { let near = null; falls.forEach((f, i) => { f.t += dt; if (f.t > 0 && !f.e) { near ||= edges.filter(e => Math.hypot(e[0] - hero.x, e[1] - hero.z) < 15); if (!near.length) { f.t = -1; return; } f.e = near[Math.floor(r() * near.length)]; } if (!f.e) return; const t = f.t, y = 0.35 - Math.max(0, t - 0.7) ** 1.7 * 0.42; fall[i].set(f.e[0] - f.e[2] * (Math.min(t, 0.9) * 0.6 + t * 0.12), y, f.e[1] - f.e[3] * (Math.min(t, 0.9) * 0.6 + t * 0.12), t); if (y < -10) { f.e = null; f.t = -r() * 4; fall[i].set(0, -90, 0, 0); } }); }
  } };
}
// ---- what lies on the floor
/** Chalk, drawn once: a missing sock with its question, hopscotch that ends at a stair, and the days somebody waited. */
function chalkMap(ctx) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), F = "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive"; g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const wob = (f, n, w) => { g.lineWidth = w; for (const e of [0, 1]) { g.globalAlpha = e ? 0.45 : 1; g.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); g[i ? 'lineTo' : 'moveTo'](x + Math.sin(i * 1.7 + e * 2) * 1.6 + e * 2.5, y + Math.cos(i * 2.3 + e) * 1.6); } g.stroke(); } g.globalAlpha = 1; };
  // the sock (0..640 square): one drawn full, its other only in dashes
  wob(u => [320 + Math.cos(u * 6.5) * 292, 320 + Math.sin(u * 6.5) * 292], 90, 9); wob(u => [320 + Math.cos(u * 6.4 + 2) * 214, 320 + Math.sin(u * 6.4 + 2) * 214], 70, 5);
  g.font = '700 44px ' + F; const T = 'HAVE YOU SEEN ME ?   LAST SEEN TUESDAY   ', n = T.length; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 - 1.02 + i / n * TAU; g.save(); g.translate(320 + Math.cos(a) * 253, 320 + Math.sin(a) * 253); g.rotate(a + Math.PI / 2); g.fillText(T[i], 0, 0); g.restore(); }
  const sock = (x, k) => { g.save(); g.translate(x, 0); g.scale(k, 1); g.lineWidth = 9; g.beginPath(); g.moveTo(-34, 196); g.lineTo(34, 196); g.lineTo(34, 330); g.quadraticCurveTo(38, 356, 78, 372); g.quadraticCurveTo(118, 396, 92, 430); g.quadraticCurveTo(60, 450, 8, 428); g.quadraticCurveTo(-38, 404, -34, 350); g.closePath(); g.stroke(); g.lineWidth = 6; for (const y of [222, 240]) { g.beginPath(); g.moveTo(-34, y); g.lineTo(34, y); g.stroke(); } g.restore(); }; sock(236, 1); g.setLineDash([16, 18]); sock(404, -1); g.setLineDash([]); g.font = '700 92px ' + F; g.fillText('?', 404, 310);
  // hopscotch (680..1000 x 0..1024), 1 at the bottom
  const box = (x, y, t) => { wob(u => { const q = u * 4, k = Math.floor(q) % 4, f = q - Math.floor(q), p = [[0, 0], [1, 0], [1, 1], [0, 1]], a = p[k], b = p[(k + 1) % 4]; return [x + (a[0] + (b[0] - a[0]) * f) * 118, y + (a[1] + (b[1] - a[1]) * f) * 112]; }, 32, 7); g.font = '700 64px ' + F; g.fillText(t, x + 59, y + 58); };
  let y = 900; for (const row of [['1'], ['2', '3'], ['4'], ['5', '6'], ['7'], ['8', '9']]) { row.forEach((t, i) => box(840 - row.length * 61 + i * 122, y, t)); y -= 118; } wob(u => [840 + Math.cos(u * 3.3 + Math.PI) * 118, 298 + Math.sin(u * 3.3 + Math.PI) * 112], 26, 7); wob(u => [722 + u * 236, 298], 8, 7); g.font = '700 50px ' + F; g.fillText('HOME', 840, 256); g.font = '700 60px ' + F; g.fillText('?', 840, 140);
  // the days (0..640 x 680..1000)
  for (let k = 0; k < 9; k++) { const x = 40 + (k % 5) * 118, Y = 700 + Math.floor(k / 5) * 140; for (let i = 0; i < (k === 8 ? 3 : 4); i++) wob(u => [x + i * 19 + u * 5, Y + u * 88], 6, 7); if (k < 8) wob(u => [x - 12 + u * 86, Y + 74 - u * 60], 8, 7); } g.font = '700 36px ' + F; g.fillText('back soon', 500, 880);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return ctx.keep(t);
}
/** Light that falls out of doors and clocks across the boards (kind 1: a door, 2: a clock face whose hands go backwards), and chalk. Returns the round places to keep clear. */
function floorMarks(ctx, P, doors) {
  const { floor } = ctx, keep = [], make2 = () => ({ pos: [], uv: [], col: [], k: [], idx: [] }), light = make2(), chalk = make2(), c = new THREE.Color();
  /** A strip on the floor from (x, z) along rot, len long, w0 wide at first and w1 at the end. uv: u0..u1 across, v0..v1 along. */
  const strip = (o, x, z, rot, len, w0, w1, color, kind, uv = [-1, 1, 0, 1], n = 10, y = 0.022) => { const base = o.pos.length / 3, sx = Math.sin(rot), cx = Math.cos(rot); c.set(color); for (let i = 0; i <= n; i++) for (let j = 0; j <= 4; j++) { const v = i / n, u = j / 4, w = lerp(w0, w1, v) * (u - 0.5), d = v * len; o.pos.push(x + sx * d + cx * w, y, z + cx * d - sx * w); o.uv.push(lerp(uv[0], uv[1], u), lerp(uv[2], uv[3], v)); o.col.push(c.r, c.g, c.b); o.k.push(kind); if (i && j) { const a = base + (i - 1) * 5 + j - 1; o.idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } } };
  const NW = -Math.PI * 0.75, up = (x, z, w, h, uv) => strip(chalk, x - Math.sin(NW) * h / 2, z - Math.cos(NW) * h / 2, NW, h, w, w, '#ffffff', 0, uv, 4, 0.012);      // (upright for the camera above)
  for (const a of P.anchor) { const n = a.room, set = floor.sets[n.i], to = Math.atan2(n.cx - a.x, n.cz - a.z), D = Math.hypot(n.cx - a.x, n.cz - a.z), at1 = d => [a.x + Math.sin(to) * d, a.z + Math.cos(to) * d];
    if (set === 'arrivals') strip(light, ...at1(0.7), to, D + 2.5, 1.5, 4.6, '#ffb25a', 1);
    if (set === 'stairWell') { const [x, z] = at1(1.2); strip(light, x, z, to, D + 1, 1.6, 5.2, '#ffa24a', 3); if (n.stump) { const q = Math.atan2(n.stump[0] - n.cx, n.stump[1] - n.cz), L = 6.4, d0 = Math.hypot(n.stump[0] - n.cx, n.stump[1] - n.cz) - 1.3 - L; strip(chalk, n.cx + Math.sin(q) * d0, n.cz + Math.cos(q) * d0, q, L, 2.0, 2.0, '#ffffff', 0, [1000 / 1024, 680 / 1024, 0, 1], 6, 0.012); } }
    if (set === 'doorStack') { for (const [q, w, k] of [[-0.34, 3.2, '#c986e6'], [0, 3.6, '#ffa24a'], [0.36, 3.2, '#ff8aa0']]) strip(light, ...at1(1.0), to + q, D * 0.82, 1.1, w, k, 1); up(n.cx, n.cz, 7.6, 7.6, [640 / 1024, 0, 384 / 1024, 1]); }
    if (n.type === 'den') { const R = clamp(n.r * 0.42, 2.6, 3.9), [x, z] = at1(Math.max(R + 1.5, D * 0.72)); strip(light, x + Math.sin(to) * R * 1.12, z + Math.cos(to) * R * 1.12, to + Math.PI, R * 2.24, R * 2.1, R * 1.8, '#ffb452', 2, [1, -1, 0, 1]); keep.push({ x, z, R: R * 0.8 }); }
    if (set === 'reading') strip(light, ...at1(0.6), to, D * 0.8, 3.0, 4.6, '#ff9d42', 1);
  }
  for (const d of doors) strip(light, d.x + Math.sin(d.rot) * 0.15, d.z + Math.cos(d.rot) * 0.15, d.rot, 4.0, 1.0, 2.5, '#ff7fb0', 1);
  if (floor.vigil) { const v = floor.vigil, s = Math.sin(v.rot), q = Math.cos(v.rot); strip(chalk, v.x + s * 1.5 + q * 0.1, v.z + q * 1.5 - s * 0.1, NW, 0.95, 1.9, 1.9, '#ffffff', 0, [640 / 1024, 0, 14 / 1024, 340 / 1024], 2, 0.012); }
  const geom = o => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.k.flatMap(() => [0, 1, 0]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(o.uv.flatMap((v, i) => i % 2 ? [] : [v, o.uv[i + 1], o.k[i / 2]]), 3)); g.setIndex(o.idx); return ctx.keep(g); }, pars = 'varying vec3 vF;\n#ifdef attribute\n attribute vec3 aF;\n#endif\n', open = 'vec3 cf = caveField(vCave.xz); float ok = smoothstep(0.02, 0.18, cf.g) * smoothstep(-0.05, 0.25, cf.r);';
  if (light.idx.length) { const m = new THREE.Mesh(geom(light), ctx.material({ solid: true, key: 'laf2-fall', pars, vertex: 'vF = aF;', fragment: `${open} vec3 lc = diffuseColor.rgb; diffuseColor.rgb = vec3(0.0); float k = 0.0;
      if (vF.z < 1.5 || vF.z > 2.5) { float v = vF.y, so = mix(0.05, 0.55, sqrt(v)); k = smoothstep(1.0, 1.0 - so, abs(vF.x)) * pow(max(1.0 - v, 0.0), 1.25) * smoothstep(0.0, 0.02, v); if (vF.z > 2.5) { float b = fract(v * 6.5 + 0.12); k *= mix(1.0, 0.42, smoothstep(0.62, 0.72, b) * smoothstep(1.0, 0.90, b) * smoothstep(1.0, 0.6, v)); } k *= 0.92 + 0.08 * sin(uTimeC * 1.1 + vCave.x); }
      else { vec2 p = vec2(vF.x, vF.y * 2.0 - 1.0); float l = length(p), a = atan(p.x, p.y), bl = 0.016; k = smoothstep(1.0, 0.95, l) * mix(1.0, 0.62, smoothstep(0.2, 1.0, l)); float sh = smoothstep(bl, -bl, abs(l - 0.90) - 0.012); float tk = abs(fract(a / 6.2832 * 12.0 + 0.5) - 0.5) / 12.0 * 6.2832 * l, big = step(fract(a / 6.2832 * 4.0 + 0.125), 0.25); sh = max(sh, smoothstep(bl, -bl, tk - mix(0.014, 0.030, big)) * smoothstep(mix(0.76, 0.66, big) - bl, mix(0.76, 0.66, big) + bl, l) * step(l, 0.86));
        float am = -uTimeC * 0.09, ah = am / 12.0 + 4.0; vec2 dm = vec2(sin(am), cos(am)), dh = vec2(sin(ah), cos(ah)); float pm = dot(p, dm), ph = dot(p, dh); sh = max(sh, smoothstep(bl, -bl, length(p - dm * clamp(pm, -0.10, 0.64)) - 0.022)); sh = max(sh, smoothstep(bl, -bl, length(p - dh * clamp(ph, -0.10, 0.42)) - 0.036)); sh = max(sh, smoothstep(bl, -bl, l - 0.065)); k *= 1.0 - 0.86 * sh; k *= mix(0.72, 1.05, vF.y) * 0.62; }
      float grain = 0.70 + 0.6 * caveNoise(vCave.xz * vec2(1.3, 1.1)); k *= ok * grain;`, emissive: 'totalEmissiveRadiance += lc * k * 0.42;' }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 2; m.name = 'cave:falls'; m.receiveShadow = false; ctx.add(m); }
  if (chalk.idx.length) { const m = new THREE.Mesh(geom(chalk), ctx.material({ solid: true, key: 'laf2-chalk', uniforms: { uChalk: { value: chalkMap(ctx) } }, pars: 'uniform sampler2D uChalk; ' + pars, vertex: 'vF = aF;', fragment: `${open} float ch = texture2D(uChalk, vF.xy).a * ok * smoothstep(0.18, 0.62, caveNoise(vCave.xz * 21.0) * 0.55 + caveNoise(vCave.xz * 3.1) * 0.75); if (ch < 0.02) discard; diffuseColor = vec4(vec3(0.66, 0.60, 0.80), ch * 0.78);`, emissive: 'totalEmissiveRadiance += vec3(0.050, 0.044, 0.085);' }, { transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; m.receiveShadow = true; m.name = 'cave:chalk'; ctx.add(m); }
  return keep;
}
/** A hole that stays is a window on the nothing: lilac light stands in it, and small things come up out of it, slowly, and are gone. */
function risers(ctx, lost) {
  const list = ctx.floor.wells || []; if (!list.length) return null; const S = new K.Shape(), A = [], kinds = [K.key, K.sock, tagBig, K.glove, s => K.book(s), K.umbrella, K.mobile]; S.lite = true;
  for (const [w, q] of list.entries()) for (let i = 0; i < (ctx.low ? 3 : 6); i++) { const a = i * 2.4 + w, d = q.r * (0.15 + 0.5 * ((i * 37) % 7) / 7), b = S.verts; S.at(mat(0, -0.3, 0, 0.3, i, 0.2, 0.62), s => dyeing(s, [...DYES, ...WARM][(i * 5 + w * 3) % 19], kinds[(i + w) % kinds.length])); for (let v = b; v < S.verts; v++) A.push(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, i / 6 + w * 0.13); }
  const g = S.geometry(); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 3)); const m = new THREE.Mesh(ctx.keep(g), lost(ctx, 'riser', { glow: 3, pars: '#ifdef attribute\n attribute vec3 aR;\n#endif\n', vertex: '{ float u = fract(uTimeC * 0.055 + aR.z), a = uTimeC * 0.5 + aR.z * 20.0, k = smoothstep(0.0, 0.15, u) * smoothstep(1.0, 0.72, u); mat3 q = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a)); transformed = vec3(aR.x, -2.2 + u * 5.2, aR.y) + q * position * k; vNormal = normalize(normalMatrix * (q * objectNormal)); }', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.42, 1.1);' })); m.frustumCulled = false; m.name = 'cave:risers'; ctx.add(m);
  ctx.points(list.flatMap(q => Array.from({ length: ctx.low ? 6 : 20 }, () => { const a = ctx.r() * TAU, d = Math.sqrt(ctx.r()) * q.r; return { x: q.x + Math.cos(a) * d, y: -0.4 + ctx.r() * 1.8, z: q.z + Math.sin(a) * d, s: 0.07, color: '#b7a4ff', k: 1 }; })), 'MOTES'); ctx.points(list.map(q => ({ x: q.x, y: -0.9, z: q.z, s: q.r * 3.2, color: '#6a52d8', k: 0.5 })), 'glow'); return null;
}
const emptyCase = { empty: true, toString: () => 'empty' };
function tagBig(s) { K.tag(s, 0, 0.6, 0, 1.6, { glow: 0.3 }); }
function boardBit(s) { s.of('wood').box(0, 0, 0, 0.24, 0.05, 1.5, '#ffffff', { tint: true, b: 0 }); }
/** An umbrella upside down on the nothing, with a light in it. */
function lanternBoat(s) { s.at(mat(0, 1.1, 0, Math.PI, 0, 0, 1.25), s => dyeing(s, C.rose, s => K.umbrella(s, 8, { stripe: true, glow: 0.25 }))); s.at(mat(0, -0.15, 0, 0, 0, 0, 1.9), s => K.lantern(s)); }
function whiteTint(ctx, g) { const q = g.clone(), a = q.attributes.aM; for (let i = 0; i < a.count; i++) a.setW(i, 1); return ctx.keep(q); }
function bunny(s) { s.ball(0, 0.14, 0, 0.13, '#ffffff', { tint: true, n: 8, rough: 1 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.05 + (i % 3) * 0.08; s.ball(Math.cos(a) * 0.1, y, Math.sin(a) * 0.1, 0.075, i % 2 ? '#ffffff' : '#d8cfe6', { tint: true, n: 5, rough: 1 }); } for (const k of [-1, 1]) s.ball(k * 0.05, 0.19, 0.115, 0.022, '#fff4d8', { n: 5, glow: 0.6 }).ball(k * 0.05, 0.19, 0.133, 0.011, C.night, { n: 4 }); }
function rugMat(ctx) { return ctx.material({ surface: 'srfw_cloth', key: 'laf-rug', pars: 'varying vec2 vRug, vRs;', vertex: 'vRs = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vRug = position.xz * vRs;',
  fragment: `vec3 cf = caveField(vCave.xz); vec3 bc = diffuseColor.rgb; vec2 hs = vRs * 0.5, q = abs(vRug), e = hs - q; float fr = e.y < 0.14 ? step(0.45, fract(vRug.x * 13.0)) : 1.0; if (fr < 0.5) discard; float ed = min(e.x, e.y - 0.14); vec3 k = bc * 0.42; float mo = max(q.x / (hs.x - 0.5), q.y / (hs.y - 0.7));
    vec2 z = abs(fract(vRug * 2.6) - 0.5); k = mix(k, bc * 0.62, step(z.x + z.y, 0.26)); float dm = q.x / hs.x + q.y / hs.y; k = mix(k, vec3(0.40, 0.24, 0.13), step(abs(dm - 0.62), 0.025)); k = mix(k, bc * 0.8 + 0.03, step(dm, 0.55)); k = mix(k, vec3(0.10, 0.06, 0.19), step(dm, 0.36)); k = mix(k, vec3(0.46, 0.28, 0.15), step(dm, 0.14));
    if (ed < 0.42) { k = vec3(0.095, 0.060, 0.18); float zz = abs(fract((e.x < e.y - 0.14 ? vRug.y : vRug.x) * 3.2) - 0.5) * 0.36 + 0.12; k = mix(k, bc * 0.7, step(abs(ed - zz), 0.045)); } if (abs(ed - 0.42) < 0.03 || ed < 0.04) k = vec3(0.42, 0.26, 0.14); if (e.y < 0.14) k = vec3(0.50, 0.42, 0.34);
    float li = smoothstep(-0.2, 0.8, cf.b); diffuseColor.rgb = k * (0.75 + 0.4 * caveNoise(vCave.xz * 1.3)) * mix(1.0, 0.7, li);` }, { roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); }

// ------------------------------------------------------------------ the set pieces: +z looks into the room, the wall is at z = 0, the heap behind it
const dyeing = (S, c, fn) => { const q = new THREE.Color(c), base = S.verts; fn(S); for (let i = base; i < S.verts; i++) if (S.m[i * 4 + 3]) { S.c[i * 3] *= q.r; S.c[i * 3 + 1] *= q.g; S.c[i * 3 + 2] *= q.b; S.m[i * 4 + 3] = 0; } return S; };
const put = (S, x, y, z, k, ry, c, fn, rx = 0, rz = 0) => dyeing(S, c, S => S.at(mat(x, y, z, rx, ry, rz, k), fn));
/** A bank of cases to stand things on, w wide and h high. */
function bank(S, r, w, h) { for (let x = -w / 2; x < w / 2; x += 0.95) for (let y = -0.05; y < h; y += 0.62) put(S, x + (r() - 0.5) * 0.4, y, -0.25 - y * 0.35 - r() * 0.2, 1.1 + r() * 0.2, (r() - 0.5) * 0.5, DYES[Math.floor(r() * DYES.length)], r() < 0.3 ? K.trunk : s => K.suitcase(s)); }
function arrivals(S, r) { bank(S, r, 5.6, 1.2); put(S, 0, 1.25, -1.3, 1.25, 0, C.rose, K.doorFrame); put(S, 0, 1.25, -1.45, 1.25, 0, '#ffffff', s => s.box(0, 1.2, 0, 1.06, 2.3, 0.02, '#ffcf90', { b: 0, glow: 1 })); put(S, -0.66, 1.25, -1.25, 1.25, -1.9, C.teal, K.doorLeaf); for (let i = 0; i < 5; i++) S.box(0, 0.12 + i * 0.25, 0.3 - i * 0.32, 1.7 - i * 0.06, 0.25, 0.5, i % 2 ? C.wood : C.wood2, { b: 0.03 }).box(0, 0.25 + i * 0.25, 0.32 - i * 0.32, 0.9, 0.012, 0.46, C.plum, { b: 0 }); put(S, -2.2, 1.1, -0.9, 1.5, 0.4, WARM[4], s => K.teddy(s, 10)); put(S, 2.1, 1.1, -0.9, 1.1, -0.3, C.lilac, K.tallClock); put(S, 3.1, 1.3, -1, 1.7, 0, C.coral, K.umbrella, 0.3, -0.35); }
function giantTeddy(S, r) { bank(S, r, 5.8, 0.7); put(S, 0.1, 0.1, -1.0, 4.0, 0.1, '#c79aa8', s => K.teddy(s, 16, { eye: false }), 0.02, 0.1); put(S, -2.6, 0.7, -0.5, 1.2, 0.5, DYES[0], K.trunk); put(S, 2.5, 0.75, -0.4, 1.3, -0.5, WARM[4], s => K.teddy(s, 9)); put(S, 1.9, 0.2, 0.15, 1.1, -0.2, C.teal, K.ballToy); put(S, 0.1, 3.95, -0.9, 2.2, 0.4, C.indigo, K.hat, 0, -0.12); put(S, 0.15, 0.62, 0.42, 1.9, 0.06, C.rose, s => K.clock(s, { glow: 0.7 }), -0.1); }
function sockLine(S, r) { bank(S, r, 5.6, 0.7); put(S, 0, 0.55, 0.0, 2.1, 0, C.gold, s => K.clock(s, { glow: 0.7 }), -0.06); for (const k of [-1, 1]) put(S, k * 2.7, 0.3, -0.7, 1.45, -k * 0.2, C.mauve, K.tallClock); const pts = []; for (let i = 0; i <= 10; i++) pts.push([-2.7 + i * 0.54, 4.0 - Math.sin(i / 10 * Math.PI) * 0.75, -0.45]); for (const dy of [0, -1.25]) { S.tube(pts.map(p => [p[0], p[1] + dy, p[2] + dy * -0.15]), 0.02, C.cream, { k: 4 }); for (let i = 1; i < 10; i++) { const p = pts[i], c = i === 5 && !dy ? C.coral : DYES[(i * 3 + (dy ? 5 : 0)) % DYES.length]; put(S, p[0], p[1] + dy - 1.02, p[2] - dy * 0.15, 1.35, (r() - 0.5) * 1.2, c, i % 4 === 3 ? K.glove : K.sock); } } }
function clockWall(S, r) { bank(S, r, 5.6, 0.6); [[0, 2.9, 3.3, 0], [-1.9, 1.7, 1.9, 0.2], [1.85, 1.8, 2.1, -0.2], [-1.9, 3.6, 1.5, 0.1], [2.0, 3.8, 1.4, -0.1], [-0.75, 0.75, 1.6, 0.1], [0.85, 0.7, 1.3, -0.2]].forEach(([x, y, k, a], i) => put(S, x, y - 0.36 * k, -0.6 - (y > 2.5 ? 0.25 : 0), k, a, DYES[(i * 4) % DYES.length], s => K.clock(s, { glow: 0.5 }), 0, (r() - 0.5) * 0.3)); put(S, -3, 0.3, -0.6, 1.3, 0.25, C.mauve, K.tallClock); put(S, 3, 0.3, -0.6, 1.4, -0.25, C.rose, K.tallClock); }
function reading(S, r) { for (let x = -2.4; x <= 2.4; x += 0.48) for (let y = 0; y < 3.3; y += 0.62) { if (y > 2.4 && Math.abs(x) > 1.6 + r() * 0.8) continue; S.box(x, y + 0.02, -0.5, 0.5, 0.06, 0.6, C.wood2, { b: 0.01 }); for (let i = 0; i < 3; i++) put(S, x - 0.15 + i * 0.15, y + 0.05, -0.45, 0.95 + r() * 0.15, Math.PI / 2, DYES[Math.floor(r() * DYES.length)], s => K.book(s), 0, i === 2 && r() < 0.4 ? 0.3 : 0); } for (const x of [-2.65, 2.65]) S.box(x, 1.5, -0.45, 0.14, 3.1, 0.62, C.wood, { b: 0.03 }); for (let i = 0; i < 9; i++) S.box(2.0 - i * 0.05, 0.25 + i * 0.36, 0.05 - i * 0.05, 0.5, 0.05, 0.06, C.gold, { b: 0.01 }); for (const k of [-0.27, 0.27]) S.box(1.8 + k, 1.75, -0.15, 0.06, 3.5, 0.07, C.gold, { rx: -0.13, rz: 0.12, b: 0.01 }); put(S, -0.6, 3.0, -0.4, 1.7, 0.2, WARM[4], s => K.teddy(s, 9)); put(S, 0.7, 3.05, -0.4, 1.8, 0, C.gold, s => K.lantern(s)); }
function umbrellaTree(S, r) { bank(S, r, 4.6, 0.8); S.tube([[0, 0.4, -0.7], [0.15, 1.6, -0.75], [-0.1, 2.7, -0.7], [0.1, 3.8, -0.8]], 0.16, C.wood, { k: 8 }); [[0, 3.5, -0.8, 2.3, 0, 0], [-1.35, 2.7, -0.75, 1.7, 0.2, 0.55], [1.4, 2.9, -0.8, 1.75, 0.2, -0.5], [-0.8, 1.7, -0.75, 1.15, 0.4, 0.4], [1.0, 1.6, -0.75, 1.15, 0.4, -0.45], [-2.1, 3.5, -0.9, 1.4, 0, 0.4], [2.1, 3.7, -1, 1.5, 0, -0.3]].forEach(([x, y, z, k, rx, rz], i) => { put(S, x, y - 0.4, z, k, i, [C.rose, C.gold, C.lilac, C.coral, C.teal, C.mauve, C.blush][i], s => K.umbrella(s, 8, { stripe: i % 2 === 0, glow: 0.14 }), rx, rz); if (i) S.tube([[x * 0.1, y - 0.7, -0.7], [x * 0.6, y - 0.5, (z - 0.7) / 2], [x, y - 0.3, z]], 0.05, C.wood, { k: 5, n: 5 }); if (i < 5) K.tag(S, x + 0.4, y + 0.2 * k, z + 0.5, 1.8, { glow: 0.2 }); }); put(S, 0.5, 0.8, 0.0, 1.8, 0, C.gold, s => K.lantern(s)); }
function stairWell(S, r) { bank(S, r, 5.8, 0.9); S.at(mat(0.2, 0.5, -0.9, 0, 0.9, 0, 1.05), s => K.stairs(s, 13, 1.7)); const a = 13 * 0.42 - 0.9; put(S, 0.2 + Math.cos(a) * 1.5, 6.05, -0.9 + Math.sin(a) * 1.5, 0.95, 0.3, C.coral, K.doorFrame); put(S, 0.2 + Math.cos(a) * 1.5, 6.05, -0.95 + Math.sin(a) * 1.5, 0.95, 0.3, '#ffffff', s => s.box(0, 1.2, 0, 1.06, 2.3, 0.02, '#ffc690', { b: 0, glow: 1 })); put(S, -2.5, 0.2, -0.5, 1, 0.3, C.plum, s => K.luggageTower(s, r, 8)); put(S, 2.6, 0.2, -0.5, 1, 0.3, C.plum, s => K.luggageTower(s, r, 7)); }
function doorStack(S, r) { bank(S, r, 6, 0.5); [[-1.5, 0.35, -0.6, 0.15], [0.05, 0.2, -0.35, 0], [1.6, 0.4, -0.6, -0.15], [-0.85, 2.95, -1.1, 0.1], [0.85, 2.9, -1.1, -0.12], [0, 5.5, -1.5, 0.05]].forEach(([x, y, z, a], i) => { put(S, x, y, z, 1, a, DYES[(i * 5 + 3) % DYES.length], K.doorFrame, 0, (r() - 0.5) * 0.12); put(S, x, y, z - 0.08, 1, a, '#ffffff', s => s.box(0, 1.2, 0, 1.06, 2.3, 0.02, i % 2 ? '#ffb676' : '#b77fe0', { b: 0, glow: i % 2 ? 0.95 : 0.5 })); if (i !== 1) put(S, x - 0.53, y, z + 0.06, 1, a - 0.5 - r() * 1.1, DYES[(i * 3) % DYES.length], K.doorLeaf); }); }
/** The boss's mountain: things so big that they must have been lost by giants. */
function lanternPeak(S, r) {
  put(S, -5.6, 0.6, -2.3, 5.2, 0.45, '#b98a96', s => K.teddy(s, 18, { eye: false }), 0.05, 0.10); put(S, 5.2, -0.4, -2.2, 3.0, -0.35, '#7d5f92', s => K.tallClock(s), -0.05, -0.12); put(S, 8.2, 0.3, -1.6, 2.3, -0.55, '#6a4a52', K.wardrobe, 0, 0.16); put(S, 2.6, 3.4, -3.0, 2.5, -0.2, '#4c4468', K.piano, 0.05, 0.14); put(S, -2.2, 4.2, -3.2, 2.2, 0.3, C.rose, K.bed, 0.3, -0.12); put(S, -8.8, 0.2, -1.4, 2.6, 0.6, '#8a6450', K.trunk, 0, 0.1);
  put(S, 0.4, 5.6, -3.4, 4.2, 0.1, C.coral, s => K.umbrella(s, 10, { stripe: true, glow: 0.05 }), 0.25, 0.1); put(S, -3.6, 1.0, -1.5, 2.4, 0.2, C.teal, s => K.suitcase(s)); put(S, 2.6, 0.4, -1.5, 2.7, -0.3, C.mauve, s => K.suitcase(s)); put(S, 7.0, 6.2, -2.4, 2.4, -0.4, C.gold, s => K.clock(s, { glow: 0.5 })); put(S, 11.2, 0.2, -1.6, 3.6, -0.6, C.rose, K.shoe, 0, 0.1); put(S, 10.6, 3.6, -2.6, 2.6, -0.5, C.teal, K.trunk, 0.1, -0.15); put(S, -11.4, 0.2, -1.5, 3.0, 0.75, C.coral, K.radio, 0, -0.08); put(S, -10.6, 3.2, -2.6, 2.6, 0.5, C.lilac, s => K.suitcase(s), 0.1, 0.2); put(S, -4.0, 8.4, -3.6, 2.4, 0.6, C.blush, K.horse, 0.1, 0.1); put(S, 4.6, 8.0, -3.6, 1.9, -0.4, C.mauve, K.armchair, 0.15, -0.2); put(S, -6.8, 6.2, -2.5, 2.8, 0.4, C.indigo, K.hat, 0.1, 0.2);
}
