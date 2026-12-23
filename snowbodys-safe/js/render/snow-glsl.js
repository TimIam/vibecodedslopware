// Shader source for render/snow.js: the baked detail tiles, the print stamps, and the ground itself.
// The snow's own light (blue shade, glow, sparkle, grain) comes from surface-snow.js, so ground, caps and balls match.

import { snowShade } from './surface-snow.js';

export const QUAD_VS = /* glsl */`precision highp float; in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ---------------------------------------------------------------- tiles, baked once; every function here repeats
export const BAKE_HEAD = /* glsl */`precision highp float; in vec2 vUv; out vec4 outC;
  vec2 h22(vec2 p) { vec3 a = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
  float vn(vec2 p, float n) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(h22(mod(i, n)).x, h22(mod(i + vec2(1, 0), n)).x, f.x), mix(h22(mod(i + vec2(0, 1), n)).x, h22(mod(i + 1.0, n)).x, f.x), f.y); }
  float fbm(vec2 u, float n) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(u * n + float(i) * 17.0, n); a *= 0.5; n *= 2.0; } return s / 0.97; }
  // distance to the nearest cell border, and that cell's id
  vec3 cells(vec2 p, float n, float jit) { vec2 i = floor(p), f = p - i, mg, mr, id; float md = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + 0.5 + (h22(mod(i + g, n)) - 0.5) * jit - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
    md = 9.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(x, y), r = g + 0.5 + (h22(mod(i + g, n)) - 0.5) * jit - f; vec2 dd = r - mr; if (dot(dd, dd) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(dd))); }
    id = mod(i + mg, n); return vec3(md, h22(id + 3.0)); }`;
// RG: slopes of wind ripples (u = down wind), 3.2 m a tile. BA: slopes of soft lumps.
export const BAKE_DETAIL = /* glsl */`
  float ripple(vec2 u) {
    float w = (vn(u * 3.0, 3.0) - 0.5) * 0.9 + (vn(u * 7.0 + 2.0, 7.0) - 0.5) * 0.35;
    float a = fract(u.x * 11.0 + w * 3.4);
    float crest = a < 0.62 ? smoothstep(0.0, 0.62, a) : 1.0 - smoothstep(0.62, 1.0, a);           // long windward side, short lee
    crest = crest * crest * (3.0 - 2.0 * crest); return crest * (0.12 + 0.88 * smoothstep(0.36, 0.66, fbm(u + 0.71, 4.0))) * 0.020;
  }
  float lump(vec2 u) { return vn(u * 5.0, 5.0) * 0.060 + vn(u * 11.0 + 3.0, 11.0) * 0.030 + vn(u * 27.0, 27.0) * 0.008 + vn(u * 61.0, 61.0) * 0.0025; }
  void main() { float e = 1.5 / 1024.0, m = 2.0 * e * 3.2; vec2 x = vec2(e, 0), y = vec2(0, e);
    vec2 r = vec2(ripple(vUv + x) - ripple(vUv - x), ripple(vUv + y) - ripple(vUv - y)) / m, l = vec2(lump(vUv + x) - lump(vUv - x), lump(vUv + y) - lump(vUv - y)) / m;
    outC = vec4(clamp(r, -1.0, 1.0) * 0.5 + 0.5, clamp(l, -1.0, 1.0) * 0.5 + 0.5); }`;
// R long cracks, G bubbles, B fine cracks and scratches, A milky cloud. 8 m a tile.
export const BAKE_ICE = /* glsl */`
  void main() {
    vec2 u = vUv, w = vec2(fbm(u, 5.0), fbm(u + 0.41, 5.0)) - 0.5, w2 = vec2(fbm(u + 0.2, 16.0), fbm(u + 0.63, 16.0)) - 0.5;
    vec3 a = cells((u + w * 0.07 + w2 * 0.006) * 4.0, 4.0, 1.0), b = cells((u + w * 0.05 + w2 * 0.006) * 9.0, 9.0, 1.0);
    float la = a.x / 4.0, lb = b.x / 9.0, thick = 0.0004 + 0.0014 * smoothstep(0.35, 0.75, fbm(u + 0.13, 6.0));
    float big = (1.0 - smoothstep(thick * 0.4, thick * 1.8, la)) + 0.22 * (1.0 - smoothstep(0.0, 0.009, la)) * fbm(u + 0.3, 24.0);
    float some = smoothstep(0.50, 0.62, fbm(u + 0.77, 4.0));
    float mid = (1.0 - smoothstep(0.0004, 0.0018, lb)) * some;
    vec3 c = cells((u + w2 * 0.02) * 34.0, 34.0, 1.0); float fine = (1.0 - smoothstep(0.0003, 0.0012, c.x / 34.0)) * smoothstep(0.56, 0.70, fbm(u + 0.29, 5.0));
    float scr = 0.0; for (int i = 0; i < 3; i++) { vec2 d = i == 0 ? vec2(1, 3) : i == 1 ? vec2(-2, 3) : vec2(3, -1); float t = dot(u, d) + w.x * 0.05; float l = abs(fract(t * 9.0) - 0.5) / (9.0 * length(d)); scr += (1.0 - smoothstep(0.0002, 0.0009, l)) * smoothstep(0.55, 0.7, fbm(u + float(i) * 0.31, 8.0)); }
    float bub = 0.0; for (int k = 0; k < 3; k++) { float n = k == 0 ? 22.0 : k == 1 ? 41.0 : 73.0; vec2 p = u * n + float(k) * 5.0, i = floor(p), f = p - i;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), id = mod(i + g, n), h = h22(id + float(k) * 9.0), h2 = h22(id + 51.0); float on = step(0.52, fbm((id + 0.5) / n, 5.0)) * step(0.35, h2.x), r = 0.14 + 0.30 * h2.y * h2.y, d = length(g + 0.5 + (h - 0.5) * 0.5 - f);
        bub = max(bub, on * (smoothstep(r, r - 0.09, d) * 0.55 + 0.45 * smoothstep(0.07, 0.0, abs(d - r + 0.05)))); } }
    outC = vec4(clamp(big + mid * 0.8, 0.0, 1.0), bub, clamp(fine * 0.8 + scr * 0.5, 0.0, 1.0), smoothstep(0.25, 0.75, fbm(u + 0.55, 3.0)));
  }`;
// R height of cobbles, G which cobble (tone), B soft noise, A coarse streaky noise. 2.7 m a tile of cobbles.
export const BAKE_GROUND = /* glsl */`
  void main() {
    // hand-cut setts: near a grid, none alike, crowned, with a nick here and there
    vec2 p = vUv * 16.0; vec3 c = cells(p, 16.0, 0.52); float d = c.x + (vn(vUv * 80.0, 80.0) - 0.5) * 0.05;
    float top = smoothstep(0.03, 0.17, d) * (0.62 + 0.24 * c.y + 0.14 * smoothstep(0.1, 0.45, d)) * (0.88 + 0.12 * vn(vUv * 48.0, 48.0)); vec2 h = c.yz;
    outC = vec4(top, h.y, fbm(vUv, 5.0), fbm(vUv * vec2(1.0, 1.0) + vec2(0.3, 0.6), 23.0));
  }`;

// ---------------------------------------------------------------- prints
export const FADE_FS = /* glsl */`precision highp float; in vec2 vUv; out vec4 outC; uniform vec4 keep; void main() { outC = keep; }`;
export const STAMP_VS = /* glsl */`precision highp float;
  in vec3 position; in vec4 sA, sB, sC; uniform vec4 snArea; out vec2 vL, vW; flat out vec4 vB, vC; flat out float vR;
  void main() { vL = position.xy * sA.z; vec2 f = sB.xy, r = vec2(-f.y, f.x); vW = sA.xy + r * vL.x + f * vL.y; vB = sB; vC = sC; vR = sA.w;     // x to the walker's right, y ahead
    gl_Position = vec4((vW - snArea.xy) / snArea.zw * 2.0 - 1.0, 0.0, 1.0); }`;
export const STAMP_FS = /* glsl */`precision highp float;
  in vec2 vL, vW; flat in vec4 vB, vC; flat in float vR; out vec4 outC; uniform float snTexel;
  float h21(vec2 p) { vec3 a = fract(p.xyx * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
  float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
  float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float fan(vec2 p, float len, float a0, float a1) { float a = atan(p.y, p.x), l = length(p), m = 0.5 * (a0 + a1), w = 0.5 * (a1 - a0); return max(l - len, (abs(a - m) - w) * l); }
  void main() {
    float R = 0.0, G = 0.0, B = 0.0, A = 0.0, dep = vB.z, kind = vB.w, side = vC.x, seed = vC.y, soft = max(snTexel, 0.012);
    float clump = vn(vW * 13.0) * 0.65 + vn(vW * 27.0) * 0.35;                    // in world space, so neighbouring stamps agree
    if (kind < 0.5) {                                                          // where a snowball burst
      float q = length(vL) / vR, a = atan(vL.y, vL.x), n = vn(vec2(cos(a), sin(a)) * 2.6 + seed), ray = vn(vec2(cos(a), sin(a)) * 7.0 + seed * 1.7);
      q /= 0.8 + 0.4 * n; R = dep * (1.0 - smoothstep(0.25, 1.0, q)); G = dep * 0.75 * exp(-pow((q - 1.1) / 0.2, 2.0)) * (0.35 + 0.9 * clump);
      B = 0.75 * (1.0 - smoothstep(0.4, 0.95, q)); A = max(1.0 - smoothstep(0.5, 1.15, q), (0.35 + 0.65 * ray) * smoothstep(0.30, 0.80, vn(vW * 34.0) * 0.55 + clump * 0.25 + ray * 0.55 - (q - 1.0) * 0.40) * (1.0 - smoothstep(1.4, 2.6, q)));
    } else if (kind < 1.5) {                                                   // a boot: ball of the foot, heel, a narrower waist, turned out a little
      float t = 0.10 * side; vec2 p = mat2(cos(t), sin(t), -sin(t), cos(t)) * vL; p /= clamp(vR / 0.11, 0.8, 1.35); p.x *= side;
      float ball = length((p - vec2(0.004, 0.052)) / vec2(0.056, 0.100)) - 1.0, heel = length((p - vec2(-0.004, -0.098)) / vec2(0.046, 0.058)) - 1.0;
      float d = smin(ball * 0.060, heel * 0.048, 0.035);
      R = dep * smoothstep(soft * 0.55, -soft * 0.9, d) * (0.86 + 0.14 * smoothstep(-0.02, 0.12, p.y) + 0.10 * smoothstep(-0.06, -0.12, p.y));
      float kick = 0.55 + 0.5 * smoothstep(0.05, 0.17, p.y);
      G = dep * 0.55 * kick * exp(-pow((d - 0.022) / 0.020, 2.0)) * (0.30 + 1.0 * clump); B = smoothstep(soft * 0.4, -soft * 0.6, d); A = 0.22 * B;
    } else if (kind < 2.5) {                                                   // a roll ploughs a trough and throws up both sides
      float d = seg(vL, vec2(0.0, -0.5 * vR), vec2(0.0, 0.5 * vR)) / vR + (clump - 0.5) * 0.22;
      R = dep * (1.0 - smoothstep(0.30, 1.0, d)) * (0.75 + 0.5 * vn(vW * 9.0)); G = dep * 0.95 * exp(-pow((d - 1.18) / 0.20, 2.0)) * (0.20 + 1.15 * smoothstep(0.25, 0.75, clump));
      B = 0.8 * (1.0 - smoothstep(0.5, 0.95, d)); A = 0.45 * (1.0 - smoothstep(0.9, 1.5, d)) * smoothstep(0.35, 0.65, clump);
    } else {                                                                   // someone lay here
      vec2 p = vL / vR; float s = fract(seed * 0.37), ax = abs(p.x); vec2 q = vec2(ax, p.y);
      float d = min(length(p - vec2(0.03 * side, 0.84)) - 0.135, seg(p, vec2(0.0, 0.10), vec2(0.0, 0.50)) - 0.205);
      if (kind < 3.5) {
        d = smin(d, seg(p, vec2(0.18, 0.55), vec2(0.60, 0.20 + 0.75 * s)) - 0.075, 0.08); d = smin(d, seg(p, vec2(-0.18, 0.55), vec2(-0.62, 0.85 - 0.8 * s)) - 0.075, 0.08);
        d = smin(d, seg(p, vec2(0.10, 0.05), vec2(0.20 + 0.15 * s, -0.86)) - 0.095, 0.08); d = smin(d, seg(p, vec2(-0.10, 0.05), vec2(-0.34 + 0.15 * s, -0.80)) - 0.095, 0.08);
      } else { d = smin(d, fan(q - vec2(0.12, 0.50), 0.66, -0.85, 0.95), 0.05); d = smin(d, fan(vec2(-p.y + 0.12, ax), 0.98, -0.55, 0.55), 0.05); }
      d = d * vR + (clump - 0.5) * 0.03;
      R = dep * smoothstep(0.02, -0.075, d) * (0.85 + 0.3 * vn(vW * 7.0)); G = dep * 0.7 * exp(-pow((d - 0.05) / 0.045, 2.0)) * (0.25 + clump); B = 0.8 * smoothstep(0.01, -0.05, d); A = 0.3 * B;
    }
    outC = vec4(R, G, B, A);
  }`;

// ---------------------------------------------------------------- the ground
const SHARED = /* glsl */`
  uniform highp sampler2D snNearS, snNearK, snFarS, snFarK, snPrint;
  uniform highp vec4 snNearO, snFarO, snArea; uniform highp vec2 snNearN, snFarN; uniform highp float snTexel;
  varying highp vec3 vSn; varying highp float vSnD;
  // The fine map covers the court and a little more; it gives way to the coarse one over the last metre.
  float snNear(vec2 p) { vec2 q = (p - snNearO.xy) * snNearO.z, e = min(q, snNearN - 1.0 - q); return clamp(min(e.x, e.y) / 8.0, 0.0, 1.0); }
  vec4 snMap(sampler2D a, sampler2D b, vec2 p, float n) {
    vec4 c = vec4(0.0); if (n > 0.0) c = textureLod(a, ((p - snNearO.xy) * snNearO.z + 0.5) / snNearN, 0.0) * n;
    if (n < 1.0) c += textureLod(b, ((p - snFarO.xy) * snFarO.z + 0.5) / snFarN, 0.0) * (1.0 - n); return c; }
  vec4 snRead(vec2 p, float lod) { vec2 u = (p - snArea.xy) / snArea.zw; vec2 e = min(u, 1.0 - u); return textureLod(snPrint, u, lod) * smoothstep(0.0, 0.012, min(e.x, e.y)); }
  float snCarve(vec4 d, float lim) { return d.g * min(1.0, lim * 40.0) * (1.0 - smoothstep(0.0, 0.02, d.r)) - min(max(d.r, 0.0), lim); }
  float snLimit(vec4 s, vec4 k) { float h = clamp(k.r + k.g + k.b, 0.0, 1.0); return s.b * (1.0 - 0.2 * h) + 0.022 * (1.0 - h); }`;

export const patchVertex = src => src
  .replace('#include <common>', /* glsl */`#include <common>
  attribute vec4 iPatch; uniform highp sampler2D snNearH, snFarH; uniform vec2 snFocus; uniform float snCells;${SHARED}
  float snBil(sampler2D t, vec2 q, vec2 n) { q = clamp(q, vec2(0.0), n - 1.001); ivec2 i = ivec2(q); vec2 f = q - vec2(i);
    return mix(mix(texelFetch(t, i, 0).r, texelFetch(t, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(t, i + ivec2(0, 1), 0).r, texelFetch(t, i + ivec2(1, 1), 0).r, f.x), f.y); }
  vec3 snPlace() {
    float cell = iPatch.z / snCells; vec2 g = position.xz, p = iPatch.xy + g * cell;
    // near the end of its range every second vertex slides onto its neighbour, and the patch becomes the coarser one beside it
    float k = clamp((distance(p, snFocus) / iPatch.w - 0.85) / 0.14, 0.0, 1.0); p -= mod(g, 2.0) * cell * k;
    float n = snNear(p), r = length(p), over = max(r - 72.0, 0.0); if (over > 0.0) p *= 72.0 / r;
    float y = 0.0; if (n > 0.0) y += n * snBil(snNearH, (p - snNearO.xy) * snNearO.z, snNearN); if (n < 1.0) y += (1.0 - n) * snBil(snFarH, (p - snFarO.xy) * snFarO.z, snFarN);
    vSnD = 0.0; vec2 a = (p - snArea.xy) / snArea.zw;
    if (all(greaterThan(a, vec2(0.0))) && all(lessThan(a, vec2(1.0)))) {
      float lim = snLimit(snMap(snNearS, snFarS, p, n), snMap(snNearK, snFarK, p, n));
      vSnD = snCarve(snRead(p, max(log2(cell * (1.0 + k) / snTexel), 0.0)), lim) * (1.0 - smoothstep(0.3, 0.8, cell)); }
    return vec3(p.x, y + vSnD - max(over - 2.0, 0.0) * 0.7, p.y);
  }`)
  .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
  .replace('#include <begin_vertex>', 'vec3 transformed = snPlace(); vSn = transformed;');

const PARS = /* glsl */`${SHARED}
  uniform sampler2D snDetail, snIce, snGround; uniform vec2 snCourt, snWind, snRoad; uniform vec3 snSun, snSky, snTeam0, snTeam1; uniform float snTime, snStorm, snPlankX;
  vec3 snPos = vec3(0.0), snRef = vec3(0.0); vec2 snSl = vec2(0.0), snSlHard = vec2(0.0); float snCov = 1.0, snPk = 0.0, snOp = 1.0, snSh = 1.0, snRo = 0.9, snIceW = 0.0, snInk = 0.0; vec3 snInkC = vec3(1.0), snCol = vec3(0.3);
  vec2 snTurn(vec2 p) { return vec2(p.x * snWind.x + p.y * snWind.y, p.y * snWind.x - p.x * snWind.y); }
  vec2 snBack(vec2 s) { return vec2(s.x * snWind.x - s.y * snWind.y, s.x * snWind.y + s.y * snWind.x); }

  // Clear ice is a stack: what you see at the top, then cracks and bubbles further and further down, bent by the surface.
  vec3 snIceLook(vec2 p, vec3 V, float snowNear, out float white) {
    vec3 r = refract(-V, vec3(0.0, 1.0, 0.0), 0.763); vec2 k = r.xz / max(-r.y, 0.3), q = p / 8.0;
    vec4 t = texture2D(snIce, q); float cloud = t.a * 0.65 + texture2D(snIce, q.yx * 0.31 + 0.2).a * 0.35;
    vec3 deep = mix(vec3(0.004, 0.020, 0.032), vec3(0.030, 0.135, 0.165), smoothstep(0.25, 0.85, cloud));
    vec3 pale = vec3(0.42, 0.68, 0.76), c = deep; float a = 0.0, through = 1.0;
    #if SN_Q == 0
      const int N = 2; const float H = 0.10;
    #elif SN_Q == 1
      const int N = 5; const float H = 0.045;
    #else
      const int N = 9; const float H = 0.028;
    #endif
    vec2 dx = dFdx(q), dy = dFdy(q);
    for (int i = 0; i < N; i++) {                                              // a crack is a sheet hanging down, so each step shows it again, shifted
      float h = float(i) * H, f = exp(-h * 9.0); vec4 l = i == 0 ? t : textureGrad(snIce, q + k * h / 8.0, dx, dy);
      float w = l.r * f * (i == 0 ? 0.85 : 1.5 / float(N)); a += w * through; through *= 1.0 - 0.35 * w;
    }
    #if SN_Q > 0
      for (int i = 1; i < 4; i++) { float h = 0.05 + 0.10 * float(i); vec4 l = textureGrad(snIce, q * 1.6 + k * h / 5.0, dx * 1.6, dy * 1.6); a += l.g * exp(-h * 4.5) * 0.5 * through; }      // bubbles froze one above another
    #endif
    c = mix(c, pale, clamp(a, 0.0, 0.92)); float fine = t.b * 0.5;
    float frost = smoothstep(0.55, 0.9, cloud + snowNear * 0.55); white = clamp(fine * 0.45 + frost * 0.35 + t.r * 0.35, 0.0, 1.0);
    return mix(c, vec3(0.62, 0.78, 0.86), clamp(fine * 0.35 + frost * 0.30, 0.0, 0.8));
  }

  void snLook() {
    vec3 toEye = cameraPosition - vSn, V = normalize(toEye); float far = length(toEye);
    vec2 p = vSn.xz, a = dFdx(p), b = dFdy(p); float px = sqrt(max(length(a) * length(b), 1e-10)), n = snNear(p);
    vec4 S = snMap(snNearS, snFarS, p, n), K = snMap(snNearK, snFarK, p, n); float lim = snLimit(S, K), lod = max(log2(px * 1.2 / snTexel), 0.0);
    vec4 D = vec4(0.0); vec2 ds = vec2(0.0); snOp = S.a;
    // ----- prints: bend the view into them, lean the light, shade the inside. Untouched snow skips all of it.
    vec4 around = snRead(p, 3.6); float touched = max(around.r, around.g);
    if (touched > 0.0002 && lod < 5.0) {
      #if SN_Q > 0
        vec2 slide = V.xz / max(V.y, 0.42); float near = (1.0 - smoothstep(7.0, 14.0, far)) * smoothstep(0.08, 0.30, V.y);
        if (near > 0.0) for (int i = 0; i < 3; i++) { vec2 q = vSn.xz + slide * (snCarve(snRead(p, lod), lim) - vSnD) * near; p = mix(p, q, 0.62); }
      #endif
      D = snRead(p, lod); float e = snTexel * exp2(lod) * 0.9, h = snCarve(D, lim);
      float x1 = snCarve(snRead(p - vec2(e, 0), lod), lim), x2 = snCarve(snRead(p + vec2(e, 0), lod), lim), z1 = snCarve(snRead(p - vec2(0, e), lod), lim), z2 = snCarve(snRead(p + vec2(0, e), lod), lim);
      ds = vec2(x2 - x1, z2 - z1) / (2.0 * e);
      float sky = snCarve(snRead(p, lod + 2.0), lim), wide = snCarve(snRead(p, lod + 3.2), lim); snOp *= clamp(1.0 - max(sky - h, 0.0) * 13.0 - max(wide - h, 0.0) * 9.0, 0.22, 1.0);
      #if SN_Q > 0
        // a low sun leaves the near wall of a print in shade and lights the far one
        if (far < 30.0 && snSun.y > 0.02) {
          #if SN_Q > 1
            const int M = 9;
          #else
            const int M = 5;
          #endif
          float up = max(snSun.y, 0.16) / max(length(snSun.xz), 0.05), reach = min(0.13 / up, 0.55), hit = 0.0; vec2 dir = normalize(snSun.xz + 1e-5);
          for (int i = 1; i <= M; i++) { float t = reach * (float(i) - 0.35) / float(M); hit = max(hit, (snCarve(snRead(p + dir * t, lod), lim) - h - t * up) / (0.006 + t * 0.10)); }
          snSh = 1.0 - 0.88 * clamp(hit, 0.0, 1.0) * (1.0 - smoothstep(22.0, 30.0, far)); }
      #endif
    }
    snSh *= smoothstep(0.615, 0.665, S.a);                                      // right against a wall no sun gets in, whatever the shadow map says
    snPos = vec3(p.x, vSn.y, p.y); float press = clamp(D.b, 0.0, 1.0), powder = clamp(D.a, 0.0, 1.0);
    // ----- what is on top: snow, or what lies under it
    vec4 g1 = texture2D(snGround, p / 5.3), g2 = texture2D(snGround, snTurn(p) * vec2(0.034, 0.09)); float hard = clamp(K.r + K.g + K.b, 0.0, 1.0), rough = g1.b * 0.55 + g2.b * 0.3 + g1.a * 0.15;
    float mix3 = max(K.r + K.g + K.b, 1e-3); vec3 kk = K.rgb / mix3;
    float thin = S.b * (kk.r * 34.0 + kk.g * 12.0 + kk.b * 20.0);                  // the same dusting hides ice sooner than cobbles
    float blown = smoothstep(0.56, 0.74, texture2D(snGround, snTurn(p) * vec2(0.045, 0.21) + 0.37).b) * 0.55;               // tongues of blown snow
    float c = (1.0 - hard) * 1.7 + thin + (rough - 0.5) * 2.2 + blown + powder * 1.3 - press * hard * 0.45 - 0.22 * kk.r;
    snCov = smoothstep(0.30, 0.78, c); snPk = max(press * 0.9, hard * (kk.g * 0.75 + kk.b * 0.5) * (1.0 - powder)); snIceW = kk.r * hard * (1.0 - snCov);
    // ----- shape
    vec4 rp = texture2D(snDetail, snTurn(p) / 3.2); vec2 lum = texture2D(snDetail, p / 4.7 + 0.31).ba * 2.0 - 1.004;
    float calm = 1.0 - smoothstep(0.35, 0.7, g2.b); snSl = S.rg + snBack(rp.rg * 2.0 - 1.004) * (0.75 * (1.0 - press) * (1.0 - 0.85 * hard) * (1.0 - 0.7 * calm)) + lum * (0.75 + 0.35 * powder);
    snSl += ds * mix(1.0, 0.92, press); snSlHard = S.rg * 0.6; snRo = 0.9; vec3 col = vec3(0.3);
    if (snCov < 0.995) {
      vec3 cr = vec3(0.0), ci = vec3(0.0), cw = vec3(0.0); float rr = 0.8, ri = 0.1, rw = 0.8; vec2 sr = vec2(0.0), sw = vec2(0.0), si = vec2(0.0);
      if (kk.g > 0.01) {
        float wet = smoothstep(0.45, 0.72, g2.b);
        if (snRoad.x < 0.0) { vec2 q = p / 2.7; vec4 t = texture2D(snGround, q); float e = 1.5 / 1024.0; cr = mix(vec3(0.030, 0.030, 0.034), mix(vec3(0.13, 0.14, 0.165), vec3(0.30, 0.255, 0.215), t.g * t.g) * (0.6 + 0.8 * g1.a), smoothstep(0.1, 0.6, t.r));
          sr = vec2(texture2D(snGround, q + vec2(e, 0)).r - texture2D(snGround, q - vec2(e, 0)).r, texture2D(snGround, q + vec2(0, e)).r - texture2D(snGround, q - vec2(0, e)).r) * 1.9; rr = mix(0.62, 0.24, wet * 0.8);
          snCov = smoothstep(0.26, 0.86, c + (0.50 - t.r) * 0.50 * kk.g); }                                       // snow fills the joints first and leaves them last
        else { vec3 u = vec3(p * snRoad.y, snRoad.x); cr = texture(uSrfC, u).rgb * 4.0 * vec3(0.072, 0.076, 0.088); if (uSrfQ > 1.5) sr = (texture(uSrfN, u).rg * 2.0 - 1.004) * 0.6; rr = mix(0.88, 0.30, wet); cr *= mix(1.0, 0.55, wet); }
      }
      if (kk.b > 0.01) { vec2 q = snPlankX > 0.5 ? p : p.yx; vec3 u = vec3(q / vec2(1.92, 1.28), float(SN_PLANKS)); cw = texture(uSrfC, u).rgb * 4.0 * mix(vec3(0.21, 0.125, 0.068), vec3(0.25, 0.20, 0.155), g1.b); cw *= mix(1.0, 0.6, press * 0.6);
        if (uSrfQ > 1.5) { vec4 t = texture(uSrfN, u); sw = t.rg * 2.0 - 1.004; sw = snPlankX > 0.5 ? sw : sw.yx; rw = mix(t.b, 0.38, 0.35); } }
      if (kk.r > 0.01) { float white; ci = snIceLook(p, V, smoothstep(0.0, 0.5, c), white); ri = mix(0.055, 0.5, white); si = lum * 0.035 + (rp.ba * 2.0 - 1.004) * 0.02; }
      col = cr * kk.g + ci * kk.r + cw * kk.b; snRo = rr * kk.g + ri * kk.r + rw * kk.b; snSlHard += sr * kk.g + si * kk.r + sw * kk.b;
    }
    snCol = col;
    // ----- the lines, sprayed on: two colours down the middle, each half ringed in its own
    float az = abs(p.y), ax = abs(p.x), inX = snCourt.x - ax, inZ = snCourt.y - az, w = max(px, 0.004), fuzz = (g1.a - 0.5) * 0.050 + (g1.b - 0.5) * 0.03, mist = 0.0, line = 0.0;
    float mid = abs(az - 0.085), edge = abs(min(inX, inZ) - 0.10); if (inX > -0.12) { line = max(line, (1.0 - smoothstep(0.042, 0.070 + w, mid + fuzz)) * smoothstep(-0.03, 0.0, inX)); mist = max(mist, 1.0 - smoothstep(0.03, 0.26, mid)); }
    if (inX > -0.6 && inZ > -0.6) { line = max(line, 1.0 - smoothstep(0.040, 0.066 + w, edge + fuzz)); mist = max(mist, 1.0 - smoothstep(0.03, 0.24, edge)); }
    snInk = max(line * (0.70 + 0.3 * g1.a), mist * 0.20 * smoothstep(0.35, 0.7, g1.a + 0.15)) * (1.0 - 0.75 * powder) * (1.0 - 0.35 * snStorm) * (1.0 - smoothstep(0.012, 0.035, D.g)); snInkC = p.y < 0.0 ? snTeam0 : snTeam1;
  }`;

const put = (s, chunk, add) => s.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
// snowShade goes first: whatever is added to a chunk later lands in front of it.
export function patchFragment(shader) {
  snowShade(shader, { pos: 'snPos', amount: 'snCov', packed: 'snPk', hollow: 'snOp' });
  let f = shader.fragmentShader;
  f = f.replace('void main() {', PARS + '\nvoid main() {');
  f = put(f, 'color_fragment', 'snLook(); diffuseColor.rgb = snCol;');
  f = put(f, 'alphamap_fragment', 'snwT.xy *= 0.55; diffuseColor.rgb = mix(diffuseColor.rgb, uSnwAlb * mix(vec3(1.0), vec3(0.86, 0.92, 0.98), snPk), 0.55 * snCov);     // the tile is made for props; a whole field of it is too busy\n' + 'diffuseColor.rgb = mix(diffuseColor.rgb, snInkC * (0.35 + 0.65 * dot(diffuseColor.rgb, vec3(0.34))), snInk);');
  f = put(f, 'roughnessmap_fragment', 'roughnessFactor = snRo;');
  f = put(f, 'normal_fragment_maps', '{ vec2 s = mix(snSlHard, snSl, snCov); normal = normalize((viewMatrix * vec4(-s.x, 1.0, -s.y, 0.0)).xyz); }');
  f = put(f, 'lights_fragment_end', 'reflectedLight.directDiffuse *= snSh; reflectedLight.directSpecular *= snSh; reflectedLight.indirectDiffuse *= mix(snOp, 1.0, snCov);');
  f = f.replace('#include <opaque_fragment>', /* glsl */`
    #ifndef USE_ENVMAP
      if (snIceW > 0.01) { vec3 v = normalize(cameraPosition - vSn), nw = normalize(vec3(-snSlHard.x, 1.0, -snSlHard.y)), r = reflect(-v, nw); float fr = 0.02 + 0.98 * pow(1.0 - max(dot(v, nw), 0.0), 5.0); outgoingLight += snSky * mix(1.0, 0.45, clamp(r.y, 0.0, 1.0)) * fr * snIceW * (1.0 - snRo); }
    #endif
    if (snStorm > 0.02) {                                                       // spindrift: snow running low over the ground
      vec2 q = snTurn(vSn.xz); float s = texture2D(snGround, vec2(q.x * 0.055 - snTime * 0.62, q.y * 0.21 + sin(q.x * 0.5 - snTime * 1.3) * 0.03)).b * 0.6 + texture2D(snGround, vec2(q.x * 0.13 - snTime * 1.25, q.y * 0.47)).b * 0.4;
      outgoingLight = mix(outgoingLight, reflectedLight.indirectDiffuse * 0.5 + snSky * 0.65, smoothstep(0.50, 0.72, s) * 0.55 * snStorm * (1.0 - smoothstep(25.0, 60.0, length(vSn - cameraPosition)))); }
    #include <opaque_fragment>`);
  shader.fragmentShader = f;
}
