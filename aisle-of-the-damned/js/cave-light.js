// Aisle of the Damned: the light of a dungeon (js/cave-view.js uses it; docs/DUNGEONS-2.md is the contract).
//
// Every lamp is baked once into a light map over the ground: its colour, the way it comes from, how high it hangs and how
// far off it is, with soft shadows behind rock and props and one bounce off the stone. Walls, floor and every prop made
// with ctx.lit() read it: a whole dungeon of lamps for two texture reads, and nothing changes when the hero walks.
// The lantern the hero carries is worked out in the same shader, with a soft shadow traced through the distance field, so
// it does not shine through walls and a pillar throws a long shadow that swings as you pass.
// Real point lights (cave-view.js) are only for what is not lit from here: the hero, the monsters, the loot.
import * as THREE from 'three';
import { applySurface, surfaceKey } from './surfaces.js';
import { CELL, sample, gradient } from './cave.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const TRAIL = 8;                      // spots the hero has just stood on (a clear bridge shows itself there)
export const caveU = {                       // shared by every cave material; one dungeon is up at a time
  uField: { value: null }, uLightC: { value: null }, uLightD: { value: null }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uBoxL: { value: new THREE.Vector4(0, 0, 1, 1) },   // origin x, z, 1 / size x, 1 / size z (the field's, the light map's)
  uCut: { value: 1 }, uCam: { value: new THREE.Vector2(0.7071, 0.7071) }, uPitch: { value: 0.79 }, uLow: { value: 0.15 }, uWallH: { value: 4.2 }, uHero: { value: new THREE.Vector4(0, 0, 0, 1) }, uTimeC: { value: 0 }, uGlow: { value: 1 },
  uLantern: { value: new THREE.Vector4(0, 1.8, 0, 0) }, uLanternC: { value: new THREE.Color(1, 1, 1) }, uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector3(0, 0, 0)) },
};
export const SHADE = { point: 0, steps: 8, cut: 6 };      // how many of the first point lights are ours, steps of the lantern's shadow, of the look at what a wall hides (set before the materials are made)

// GLSL any biome may use. caveField(p): metres to rock, to a pit, into the special ground (r, g, b). caveSolid(p): metres
// to the nearest thing that stands on the floor (3 at most). caveLight(p, n): lamp light there. caveLantern(p, n): the hero's.
export const CAVE_GLSL = /* glsl */`
  uniform sampler2D uField, uLightC, uLightD; uniform vec4 uBox, uBoxL, uHero, uLantern; uniform vec3 uLanternC; uniform vec2 uCam; uniform float uCut, uLow, uTimeC, uGlow, uPitch, uWallH;
  vec2 caveUv(vec2 p) { return (p - uBox.xy) * uBox.zw; }
  vec4 caveMap(vec2 p) { return texture2D(uField, caveUv(p)); }
  vec3 caveField(vec2 p) { return caveMap(p).rgb * 16.0 - 8.0; }
  float caveSolid(vec2 p) { return caveMap(p).a * 4.0 - 1.0; }
  float caveHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float caveNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(caveHash(i), caveHash(i + vec2(1, 0)), f.x), mix(caveHash(i + vec2(0, 1)), caveHash(i + vec2(1, 1)), f.x), f.y); }
  // the lamps at p: colour, and L = where from (not a unit vector: its length is how surely it comes from there)
  vec3 caveLamp(vec3 p, vec3 n, out vec3 L) {
    vec2 uv = (p.xz + n.xz * 0.45 - uBoxL.xy) * uBoxL.zw; vec4 c = texture2D(uLightC, uv), d = texture2D(uLightD, uv);
    float dy = d.z - p.y, reach = sqrt(max(c.a, 0.02)), one = min(1.0, length(d.xy));
    L = normalize(vec3(d.xy * reach, dy * mix(0.6, 1.0, one)) + 1e-4).xzy * mix(0.55, 1.0, one);
    float near = clamp((1.6 + c.a + d.z * d.z) / (1.6 + c.a + dy * dy), 0.0, 1.9);                    // round pools on the walls: brightest at the lamp's own height
    vec3 e = c.rgb * near; return e / (1.0 + 0.3 * max(e.r, max(e.g, e.b))) * uGlow;
  }
  float caveFacing(vec3 n, vec3 L) { return 0.26 + 0.86 * max(0.0, dot(n, L) + 0.08); }
  vec3 caveLight(vec3 p, vec3 n) { vec3 L; vec3 c = caveLamp(p, n, L); return c * caveFacing(n, L); }
  #ifndef CAVE_STEPS
    #define CAVE_STEPS 0
  #endif
  // can the lantern see p? A walk through the distance field, soft at the edges (Quilez). Things on the floor shade the floor only.
  float caveSeen(vec3 p) {
    vec2 a = p.xz, d = uLantern.xz - a; float len = length(d), res = 1.0; if (len < 0.9) return 1.0; d /= len;
    float low = smoothstep(1.3, 0.2, p.y), t = mix(0.75, 0.3, low);
    for (int i = 0; i < CAVE_STEPS; i++) { vec4 m = caveMap(a + d * t); float r = m.r * 16.0 - 8.0, s = mix(9.0, m.a * 4.0 - 1.0 + t * 0.05, low); res = min(res, min(0.25 + 3.2 * r / t, 0.35 + 3.2 * s / t)); t += clamp(min(r, s) * 0.9, 0.22, 1.6); if (t > len - 0.6 || res < 0.0) break; }
    return smoothstep(0.0, 0.85, res);
  }
  vec3 caveLantern(vec3 p, vec3 n, out vec3 L) {
    L = uLantern.xyz - p; float d = length(L); L /= d; float f = 1.0 - pow(min(1.0, d / 13.0), 4.0), k = uLantern.w * f * f / (0.9 + pow(d, 1.35)) * 0.3183; if (k < 0.002) return vec3(0.0);
    k *= max(0.0, dot(n, L) * 0.85 + 0.15);
    #if CAVE_STEPS > 0
      k *= caveSeen(p);
    #endif
    return uLanternC * k;
  }
  #ifndef CAVE_CUT
    #define CAVE_CUT 4
  #endif
  // How tall a wall may stand here, 0..1 of its height: never so tall that it hides ground from the camera above. n: away from the rock.
  float caveCut(vec2 n, vec2 p) {
    if (uCut < 0.004) return 1.0; vec2 q = p - n * 0.35; float k = uPitch * mix(0.9, 0.62, smoothstep(0.7, 1.9, -caveField(p).r)), lim = 6.0 * k;      // (the top of the rock stays well under the line of sight over the kerb: just under it, it would hide the kerb in teeth. And no jump to full height where the samples end)
    for (int i = 0; i < CAVE_CUT; i++) { float s = 0.3 + float(i) * (6.4 / float(CAVE_CUT)); lim = min(lim, max(0.0, s - 1.3) * k + 8.0 * smoothstep(0.6, -1.5, caveField(q - uCam * s + vec2(-uCam.y, uCam.x) * (mod(float(i), 2.0) - 0.5) * 1.1).r)); }      // (a little to the left, a little to the right: a thin tongue of rock is no spike)
    return mix(1.0, clamp(lim / uWallH, uLow, 1.0), uCut);
  }`;
const glsl = () => `#define CAVE_STEPS ${SHADE.steps}\n#define CAVE_CUT ${SHADE.cut}\n${CAVE_GLSL}`;

// Seen from above, nothing stands between the camera and the hero: whatever would is open round him, with a ragged edge.
// Every material of the cave has it (set pieces too, whoever made them) but the ground, and the walls, which are cut already.
const OPEN_HERO = /* glsl */`if (uCut > 0.5 && isOrthographic) { vec3 hd = (viewMatrix * vec4(vCave - vec3(uHero.x, 0.95, uHero.y), 0.0)).xyz;
    if (hd.z > 1.1 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < smoothstep(1.25, 0.8, length(hd.xy * vec2(1.05, 0.8)))) discard; }`;

const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
// Our lamps, the hero's lantern and the light on people's edges are not for the stone: it has them from the map already.
const lightsBegin = () => THREE.ShaderChunk.lights_fragment_begin.replace('int i = 0; i < NUM_POINT_LIGHTS', `int i = ${SHADE.point}; i < NUM_POINT_LIGHTS`).replace('int i = 0; i < NUM_DIR_LIGHTS', 'int i = 0; i < 1');
/** Put the baked lamp light on any MeshStandardMaterial (props, walls). opts: { surface: 'srfw_...', cut: the geometry has aN,
 *  vertex, fragment, light: GLSL put after begin_vertex / color_fragment / lights_fragment_end, pars: GLSL before main, uniforms, key }.
 *  solid: true for what never opens where it would hide the hero from above (the ground, the walls).
 *  In your GLSL: vCave is the world position, caveN the world normal (light only), diffuseColor, roughnessFactor, totalEmissiveRadiance as usual. */
export function caveMaterial(mat, o = {}) {
  if (mat.userData.cave) return mat; mat.userData.cave = true;
  const prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey, solid = o.solid || o.cap;
  mat.onBeforeCompile = (s, r) => {
    prev?.call(mat, s, r); if (o.surface) applySurface(s, o.surface);
    Object.assign(s.uniforms, caveU, o.uniforms || {});
    s.vertexShader = after(s.vertexShader, 'common', `varying vec3 vCave; ${o.cut ? 'attribute vec2 aN; varying vec2 vCaveN;' : ''}\n${glsl()}\n#define dFdx(v) ((v) * 0.0)\n#define dFdy(v) ((v) * 0.0)\n${o.pars || ''}`);      // (pars go into both shaders: slopes on the screen are only known in the second)
    s.vertexShader = after(s.vertexShader, 'begin_vertex', `${o.cut ? /* glsl */`vec4 cutP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        cutP = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #endif
      transformed.y *= caveCut(aN, (modelMatrix * cutP).xz); vCaveN = aN;` : ''}\n${o.vertex || ''}\n vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n cw = instanceMatrix * cw;\n#endif\n vCave = (modelMatrix * cw).xyz;`);
    s.fragmentShader = after(s.fragmentShader, 'common', `varying vec3 vCave; ${o.cut ? 'varying vec2 vCaveN;' : ''}\n${glsl()}\n${o.pars || ''}`);
    // what is cut is drawn at another height than it was made: its stone is laid over what one sees, not squeezed with it
    if (o.cut && o.surface) s.fragmentShader = s.fragmentShader.replace(/\bvSrfP\b(?!,)/g, 'vCave').replace('abs(vSrfO)', o.cap ? 'abs(normalize(cross(dFdx(vCave), dFdy(vCave)) + 1e-9))' : 'abs(vSrfO)');
    if (!solid) s.fragmentShader = after(s.fragmentShader, 'clipping_planes_fragment', OPEN_HERO);
    if (o.fragment) s.fragmentShader = after(s.fragmentShader, 'color_fragment', o.fragment);
    if (o.emissive) s.fragmentShader = after(s.fragmentShader, 'emissivemap_fragment', o.emissive);
    if (o.rough) s.fragmentShader = after(s.fragmentShader, 'roughnessmap_fragment', o.rough);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', lightsBegin());
    s.fragmentShader = after(s.fragmentShader, 'lights_fragment_end', /* glsl */`{ vec3 caveN = inverseTransformDirection(normal, viewMatrix), caveV = inverseTransformDirection(geometryViewDir, viewMatrix), cL, cH;
      vec3 cLamp = caveLamp(vCave, caveN, cL), cHand = caveLantern(vCave, caveN, cH); reflectedLight.indirectDiffuse *= 0.5; reflectedLight.directDiffuse *= 0.6;      // (the haze of light a hall has of itself is for people; stone is lit by its lamps)
      reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - metalnessFactor) * (cLamp * caveFacing(caveN, cL) + cHand);
      { float g = 1.0 - roughnessFactor, e = exp2(1.0 + 8.0 * g), a = max(0.0, dot(caveN, normalize(normalize(cL) + caveV))), b = max(0.0, dot(caveN, normalize(cH + caveV)));      // the shine of both: wet stone, ice, metal
        vec3 f = mix(vec3(0.05 + 0.4 * g * pow(1.0 - max(0.0, dot(caveN, caveV)), 4.0)), diffuseColor.rgb, metalnessFactor); reflectedLight.directSpecular += f * g * (0.4 + e * 0.05) * (cLamp * pow(a, e) * dot(cL, cL) + cHand * pow(b, e) * 1.6); }
      ${o.light || ''} }`);
  };
  mat.customProgramCacheKey = () => (k0 ? k0.call(mat) : '') + '|cave2' + SHADE.point + '.' + SHADE.steps + '.' + SHADE.cut + (o.key || '') + (o.cut ? 'c' : '') + (o.cap ? 'p' : '') + (solid ? 's' : '') + (o.surface ? surfaceKey(o.surface) : '');
  return mat;
}

/** The fields as a texture, one texel a cell: metres / 16 + 0.5 to rock, pit and special ground, and (metres + 1) / 4 to what stands on the floor. */
export function bakeField(floor) {
  const { w, h, ox, oz, rock, pit, surf } = floor, F = new Uint8Array(w * h * 4), enc = v => clamp(Math.round((v / 16 + 0.5) * 255), 0, 255), solid = new Float32Array(w * h).fill(3);
  for (const s of floor.solids || []) { if (s.light || s.r < 0.12) continue; const R = s.r + 3; grid(floor, s.x, s.z, R, (k, x, z) => { const u = x - s.x, v = z - s.z, d = Math.sqrt(u * u + v * v) - s.r; if (d < solid[k]) solid[k] = d; }); }
  for (let k = 0; k < w * h; k++) { F[k * 4] = enc(rock[k]); F[k * 4 + 1] = enc(pit[k]); F[k * 4 + 2] = enc(surf ? surf[k] : -8); F[k * 4 + 3] = clamp(Math.round((solid[k] + 1) / 4 * 255), 0, 255); }
  const t = new THREE.DataTexture(F, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  caveU.uField.value = t; caveU.uBox.value.set(ox - CELL / 2, oz - CELL / 2, 1 / (w * CELL), 1 / (h * CELL));
  return { tex: t, solid };
}
function grid(floor, x, z, R, fn) {
  const { w, h, ox, oz } = floor, i0 = Math.max(0, Math.floor((x - R - ox) / CELL)), i1 = Math.min(w - 1, Math.ceil((x + R - ox) / CELL)), j0 = Math.max(0, Math.floor((z - R - oz) / CELL)), j1 = Math.min(h - 1, Math.ceil((z + R - oz) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * w + i, ox + i * CELL, oz + j * CELL);
}

/** Bake the lamps [{ x, z, y, nx, nz, color, power, reach }]. solid: from bakeField. step: cells to a texel (2 on weak machines).
 *  C = light rgb, a = metres to the lamps squared; D = the way to them on the ground (x, z), their height, spare. */
export function bakeLights(floor, lamps, solid, { ambient = '#000000', bounce = 0.32, bounceColor = null, step = 1 } = {}) {
  const { w, h, ox, oz, rock } = floor, W = Math.ceil(w / step), H = Math.ceil(h / step), T = step * CELL, n = W * H, c = new THREE.Color();
  const acc = new Float32Array(n * 3), dx_ = new Float32Array(n), dz_ = new Float32Array(n), hy = new Float32Array(n), d2_ = new Float32Array(n), sum = new Float32Array(n);
  // where each texel looks from: a wall is lit by what its face sees, and the rock behind the lip by what comes over it
  const px = new Float32Array(n), pz = new Float32Array(n), gain = new Float32Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = j * W + i, k = Math.min(h - 1, j * step) * w + Math.min(w - 1, i * step), r = rock[k]; let x = ox + i * T, z = oz + j * T; if (r < -3) continue;
    gain[q] = r > -0.7 ? 1 : Math.exp((r + 0.7) / 1.1);
    if (r < 0.3) { for (let t = 0, d = r; t < 3 && d < 0.25; t++) { const [gx, gz] = gradient(floor, rock, x, z, 0.5); x += gx * (0.32 - d); z += gz * (0.32 - d); d = sample(floor, rock, x, z); } }
    px[q] = x; pz[q] = z;
  }
  const occ = new Float32Array(w * h); for (let k = 0; k < occ.length; k++) occ[k] = Math.min(rock[k], solid[k] + 0.05);
  const inv = 1 / CELL;
  for (const l of lamps) {
    c.set(l.color); const R = l.reach || 11, I = l.power ?? 1, y = l.y ?? 2.2, sx = l.x + (l.nx || 0) * 0.4, sz = l.z + (l.nz || 0) * 0.4, lum = c.r * 0.3 + c.g * 0.6 + c.b * 0.1 + 0.05;
    const i0 = Math.max(0, Math.floor((l.x - R - ox) / T)), i1 = Math.min(W - 1, Math.ceil((l.x + R - ox) / T)), j0 = Math.max(0, Math.floor((l.z - R - oz) / T)), j1 = Math.min(H - 1, Math.ceil((l.z + R - oz) / T));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * W + i; if (!gain[q]) continue; const x = px[q], z = pz[q], ex = sx - x, ez = sz - z, dd = ex * ex + ez * ez; if (dd >= R * R) continue;
      const d = Math.sqrt(dd); let res = 1;
      if (d > 0.8) {                                             // the shadow: from the lamp's spot on the ground, through the field; what stands on the floor shades less the farther behind it one is
        const ux = ex / d, uz = ez / d; let t = 0.4;
        while (t < d - 0.35) { const X = (x + ux * t - ox) * inv + 0.5 | 0, Z = (z + uz * t - oz) * inv + 0.5 | 0, k = Z * w + X, o = occ[k], r = rock[k]; const s = r < o + 0.02 ? 0.3 + 3.4 * r / t : Math.max(0.3 + 3.4 * o / t, 0.12 + t * 0.14); if (s < res) { res = s; if (res <= 0) break; } t += o > 0.3 ? o * 0.95 : 0.28; }
        if (res <= 0) continue; res = res * res * (3 - 2 * res);
      }
      const f = 1 - dd / (R * R), v = I * f * f * (1.2 / (1 + dd * 0.12) + 0.45 / (1 + dd * 0.8)) * res * gain[q], m = v * lum;
      acc[q * 3] += c.r * v; acc[q * 3 + 1] += c.g * v; acc[q * 3 + 2] += c.b * v; sum[q] += m; const u = d || 1; dx_[q] += ex / u * m; dz_[q] += ez / u * m; hy[q] += y * m; d2_[q] += dd * m;
    }
  }
  // ---- one bounce: what falls on the floor and walls comes back softly, over a few metres, the colour of the stone
  const B = blur3(acc, gain, W, H, Math.max(1, Math.round(1.6 / T))), a = new THREE.Color(ambient), bc = new THREE.Color(bounceColor || '#ffffff'), am = [a.r, a.g, a.b], bm = [bc.r, bc.g, bc.b];
  const C = new Uint16Array(n * 4), D = new Uint16Array(n * 4), half = THREE.DataUtils.toHalfFloat, one = half(1), far = half(9), mid = half(2.4);
  for (let q = 0; q < n; q++) {
    if (!gain[q]) { C[q * 4 + 3] = far; D[q * 4 + 2] = mid; D[q * 4 + 3] = one; continue; }
    let extra = 0; for (let m = 0; m < 3; m++) { const e = (B[q * 3 + m] * bounce * bm[m] + am[m]) * gain[q]; extra += e * [0.3, 0.6, 0.1][m]; C[q * 4 + m] = half(Math.min(30, acc[q * 3 + m] + e)); }
    const s = sum[q] + extra; C[q * 4 + 3] = half(sum[q] > 1e-5 ? Math.min(400, d2_[q] / sum[q]) : 9);
    D[q * 4] = half(s > 1e-6 ? dx_[q] / s : 0); D[q * 4 + 1] = half(s > 1e-6 ? dz_[q] / s : 0); D[q * 4 + 2] = half(sum[q] > 1e-5 ? hy[q] / sum[q] : 2.4); D[q * 4 + 3] = one;
  }
  const tex = d => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  // the texel (i, j) lies at (ox + i T, oz + j T): the texture starts half a texel before that
  caveU.uBoxL.value.set(ox - T / 2, oz - T / 2, 1 / (W * T), 1 / (H * T));
  return { C: tex(C), D: tex(D) };
}
// Two box blurs a way, rock left out (so light does not leak and the edges do not darken).
function blur3(src, open, W, H, R) {
  let a = Float32Array.from(src); const wt = new Float32Array(W * H); for (let q = 0; q < wt.length; q++) wt[q] = open[q] > 0.9 ? 1 : 0; for (let q = 0; q < wt.length; q++) if (!wt[q]) a[q * 3] = a[q * 3 + 1] = a[q * 3 + 2] = 0;
  let k = wt;
  const pass = (n, m, sn, sm) => { const o = new Float32Array(a.length), kk = new Float32Array(k.length); for (let j = 0; j < m; j++) { let r = 0, g = 0, b = 0, s = 0; for (let i = -R; i < n; i++) { const p = i + R, e = i - R - 1; if (p < n) { const q = j * sm + p * sn; r += a[q * 3]; g += a[q * 3 + 1]; b += a[q * 3 + 2]; s += k[q]; } if (e >= 0) { const q = j * sm + e * sn; r -= a[q * 3]; g -= a[q * 3 + 1]; b -= a[q * 3 + 2]; s -= k[q]; } if (i >= 0) { const q = j * sm + i * sn, d = 1 / (2 * R + 1); o[q * 3] = r * d; o[q * 3 + 1] = g * d; o[q * 3 + 2] = b * d; kk[q] = s * d; } } } a = o; k = kk; };
  for (let t = 0; t < 2; t++) { pass(W, H, 1, W); pass(H, W, W, 1); }
  for (let q = 0; q < k.length; q++) { const s = k[q] > 0.02 ? 1 / k[q] : 0; a[q * 3] *= s; a[q * 3 + 1] *= s; a[q * 3 + 2] *= s; }
  return a;
}

// ------------------------------------------------------------------ real lights for the hero, the monsters and the loot
/** The lamps nearest the hero as point lights. A lamp's strength falls to nothing before it gives up its place to a nearer
 *  one, so none ever pops. add(light) puts them in the scene: call it before anything else adds a light. */
export function createLamps({ lamps, n, reach = 13, power = 16, steady = false, hero: [heroColor, heroPower], rim, add }) {
  const list = lamps.filter(l => l.real !== false), dist = new Float32Array(list.length), slots = Array.from({ length: n }, () => { const l = new THREE.PointLight(0xffffff, 0, reach, 1.6); l.position.set(0, -60, 0); add(l); return { l, q: -1, k: 0 }; });
  const hero = new THREE.PointLight(heroColor, heroPower, 14, 1.25); hero.name = 'herolight'; add(hero); SHADE.point = n + 1;
  const edge = new THREE.DirectionalLight(rim[0], rim[1]); edge.name = 'rimlight'; add(edge); add(edge.target);      // from beyond the hero, whichever way the camera looks: people's edges stand out from the ground
  const pick = []; caveU.uLanternC.value.set(heroColor);
  return {
    hero, edge, slots,
    update(dt, x, z, time, above, cx, cz) {
      for (let i = 0; i < list.length; i++) dist[i] = Math.hypot(list[i].x - x, list[i].z - z);
      pick.length = 0; for (let i = 0; i < list.length; i++) { if (dist[i] > 22 && pick.length > n) continue; let p = pick.length; pick.push(i); while (p && dist[pick[p - 1]] > dist[i]) { pick[p] = pick[p - 1]; p--; } pick[p] = i; if (pick.length > n + 1) pick.length = n + 1; }
      const out = pick.length > n ? dist[pick[n]] : 99;      // the first one without a light of its own
      for (const s of slots) if (s.q >= 0 && !pick.slice(0, n).includes(s.q)) s.q = -1;
      for (let m = 0; m < Math.min(n, pick.length); m++) if (!slots.some(s => s.q === pick[m])) { const s = slots.find(s => s.q < 0); if (s) { s.q = pick[m]; s.k = 0; } }
      for (const s of slots) {
        if (s.q < 0) { s.l.intensity = 0; continue; }
        const q = list[s.q], d = dist[s.q], e = q.seed || 0, fl = q.steady || steady ? 1 + 0.04 * Math.sin(time * 1.7 + e) : 0.9 + 0.07 * Math.sin(time * 9 + e) + 0.05 * Math.sin(time * 23 + e * 3), want = clamp((out - d - 0.4) / 3, 0, 1) * clamp((21 - d) / 7, 0, 1);
        s.k += clamp(want - s.k, -dt * 8, dt * 4); if (dt === 0 || dt > 0.3) s.k = want;
        s.l.color.set(q.color); s.l.position.set(q.x + (q.nx || 0) * 0.9, (q.y ?? 2.2) + 0.2, q.z + (q.nz || 0) * 0.9); s.l.intensity = power * (q.power ? Math.min(1.4, q.power / 1.3) : 1) * fl * s.k;
      }
      // the lantern: at the hip on the side the light falls from, breathing a little, swinging as you walk
      const sway = Math.sin(time * 1.9) * 0.06, br = 1 + 0.035 * Math.sin(time * 7.3) + 0.025 * Math.sin(time * 12.7 + 1), L = caveU.uLantern.value;
      hero.position.set(x + cx * 1.5 - cz * 0.9 + sway, above ? 3.4 : 2.9, z + cz * 1.5 + cx * 0.9 - sway); hero.intensity = heroPower * br * 1.15;
      L.set(x - cz * 0.3 + sway, above ? 2.3 : 1.9, z + cx * 0.3, heroPower * br * 1.4);
      edge.target.position.set(x, 1, z); edge.position.set(x - cx * 6 - cz * 3.2, above ? 6.5 : 4.5, z - cz * 6 + cx * 3.2); edge.target.updateMatrixWorld();
    },
  };
}
