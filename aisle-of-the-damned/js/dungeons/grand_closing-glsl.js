// The Grand Closing: its light and its shaders. Everything in this dungeon is lit by the same few things on top of the
// baked lamps: the fluorescent tubes over your head (they wake as you come), moonlight falling through the skylights in
// the pattern of their panes, and the neon. All three are plain sums in GLSL, so they light props and walls and are
// mirrored in the waxed floor without a single extra draw call.
import * as THREE from 'three';

export const NT = 10, NM = 4, NN = 3, ND = 8, NQ = 8;
const V4 = n => Array.from({ length: n }, () => new THREE.Vector4());
export const gcU = {
  uTb: { value: V4(NT) }, uTd: { value: V4(NT) },            // tubes: x, height, z, how bright (- is red); the way they run (x, z)
  uMn: { value: V4(NM) }, uMh: { value: V4(NM) },            // skylights: x, z, half its size, turn; height, brightness
  uNe: { value: V4(NN) }, uNc: { value: V4(NN) },            // neon: x, y, z, reach; colour
  uDc: { value: V4(ND) }, uDr: { value: V4(ND) },            // print on the floor: x, z, 1 / half size, turn; cell of the sheet, strength
  uAtlas: { value: null }, uPrint: { value: null }, uMap2: { value: null },
  uSg: { value: V4(4) }, uSgTex: { value: null }, uSgOn: { value: new Float32Array(16) },      // the great sign: middle, right / half width, its normal, colour
  uQt: { value: V4(NQ) },                                     // where a neon hangs: x, z, half its width: no shop name behind it
  uAr: { value: new THREE.Vector4() }, uCast: { value: V4(2) },  // the arena: x, z, radius, 1; the sign thrown on its floor: x, z, half width, half height; the way its lines run (x, z), strength
  uMap3: { value: null }, uTall: { value: 1 }, uSteps: { value: 14 },
};
// uMap3 (the same): r bare concrete (dens), g dark terrazzo (lairs, the arena), b the chequered entrance, a the print's own ground (no lane lines there)
// uMap2 (one texel a cell, like the field): r how far to the marked way (4 m), g how far to a tall solid prop (4 m), b how thick the stickers are, a dashes along the way
export const PARS = /* glsl */`
  uniform vec4 uTb[${NT}], uTd[${NT}], uMn[${NM}], uMh[${NM}], uNe[${NN}], uNc[${NN}], uDc[${ND}], uDr[${ND}], uSg[4]; uniform sampler2D uAtlas, uPrint, uMap2, uMap3, uSgTex; uniform vec4 uQt[${NQ}], uAr, uCast[2]; uniform float uTall, uSgOn[16];
#ifndef attribute
  vec3 gcEye(vec3 p) { return isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - p); }
  float gcPane(vec2 q, float half_) { vec2 a = abs(q) / half_; float in_ = smoothstep(1.04, 0.94, max(a.x, a.y)); vec2 g = abs(fract((q / half_ + 1.0) * vec2(2.0, 1.5)) - 0.5); return in_ * smoothstep(0.5, 0.43, max(g.x, g.y)); }
  vec3 gcMoon(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NM}; i++) { vec4 m = uMn[i]; if (m.z < 0.1) continue; vec2 q = p.xz - m.xy + vec2(0.16, 0.1) * p.y; float c = cos(m.w), k = sin(m.w); q = vec2(q.x * c - q.y * k, q.x * k + q.y * c);
      s += vec3(0.33, 0.52, 1.0) * uMh[i].y * (gcPane(q, m.z) * (0.16 + 0.56 * max(0.0, n.y)) + 0.10 * exp(-dot(q, q) / (m.z * m.z * 3.0)) * (0.6 + 0.4 * n.y)); } return s; }
  vec3 gcTubes(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NT}; i++) { vec4 T = uTb[i]; float on = abs(T.w); if (on < 0.01) continue; vec3 d = T.xyz - p; vec2 u = uTd[i].xy; float a = clamp(dot(-d.xz, u), -0.8, 0.8); d.xz += u * a;
      float l = length(d), w = 1.0 - l * l / 95.0; if (w <= 0.0) continue; s += (T.w > 0.0 ? vec3(0.78, 1.0, 0.86) : vec3(1.0, 0.10, 0.05)) * on * w * w * (0.22 + 0.78 * max(0.0, dot(n, d) / l)) * 1.25 / (1.0 + l * l * 0.035); } return s; }
  vec3 gcNeon(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NN}; i++) { vec4 T = uNe[i]; if (T.w < 0.1) continue; vec3 d = T.xyz - p; float l = length(d), w = 1.0 - l * l / (T.w * T.w); if (w <= 0.0) continue; s += uNc[i].rgb * w * w * (0.35 + 0.65 * max(0.0, dot(n, d) / l)) / (1.0 + l * l * 0.02); } return s; }
  vec3 gcLight(vec3 p, vec3 n) { return gcTubes(p, n) + gcMoon(p, n) + gcNeon(p, n); }
  // what stands between the camera and the hero turns to a screen of dots
  void gcHole(vec3 p) { vec3 V = gcEye(p), d = p - vec3(uHero.x, 0.9, uHero.y); float t = dot(d, V); if (t > 0.9) { float r = length(d - V * t), a = smoothstep(1.05, 2.1, r); if (a < 0.98 && a < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.02) discard; } }
  // Red clearance stickers, spreading like a rash: a crust where it is thickest (dried dark, layer on layer, edges curling off the wall), veins that feel
  // their way out from it, and at the tips single fresh ones. Four sizes to one. rgb their colour, a: covered (part of it is the shadow they cast)
  vec4 gcStick(vec2 uv, float dens) { if (dens < 0.01) return vec4(0.0); float n = caveNoise(uv * 0.55 + 7.0) * 0.65 + caveNoise(uv * 1.35 + 3.0) * 0.35, vein = smoothstep(0.075, 0.0, abs(n - 0.5)), e = clamp(dens * 1.25 - 0.22 + (n - 0.5) * 0.5, 0.0, 1.0), core = smoothstep(0.58, 0.8, e); e = max(e * e * 1.1, vein * smoothstep(0.08, 0.42, dens) * 0.72);
    vec4 o = vec4(vec3(0.085, 0.006, 0.006) * (0.6 + 0.8 * caveNoise(uv * 9.0)), core);
    for (int k = 0; k < 3; k++) { float S = k == 0 ? 0.92 : k == 1 ? 0.5 : 0.26; vec2 u = uv / S + float(k) * 7.3, id = floor(u), f = fract(u) - 0.5; float h = caveHash(id + 3.1), h2 = caveHash(id + 41.7), h3 = fract(h * 57.0); if (h > e * (k == 0 ? 0.85 : 1.15)) continue;
      f += (vec2(h2, h3) - 0.5) * 0.3; float r = 0.27 + 0.11 * h2, a = h2 * 6.28; vec2 g = vec2(f.x * cos(a) - f.y * sin(a), f.x * sin(a) + f.y * cos(a)); float tooth = 1.0 + 0.045 * sin(atan(g.y, g.x) * 14.0), d = length(f), edge = r * tooth, lift = smoothstep(0.15, 0.95, g.x / r) * step(0.35, h3);      // one side of it has come unstuck
      float sh = smoothstep(r * (1.22 + lift * 0.35), r * 0.92, length(f + vec2(-0.02, 0.035))); if (d > edge) { o.rgb = mix(o.rgb, vec3(0.012, 0.004, 0.004), sh * 0.75); o.a = max(o.a, sh * 0.7); continue; }
      float fresh = fract(h * 91.0) * (1.0 - core * 0.55); vec3 c = mix(vec3(0.11, 0.008, 0.007), vec3(0.60, 0.022, 0.014), fresh * fresh); c *= 0.8 + 0.35 * caveNoise(uv * 23.0); c = mix(c, vec3(0.50, 0.42, 0.32) * (0.35 + 0.65 * fresh), smoothstep(0.022, 0.006, abs(d - r * 0.85)) * 0.55);
      vec2 q = g / r; if (k < 2) { float ink = max(smoothstep(0.10, 0.06, abs(q.x * 0.8 - q.y * 0.6)) * step(abs(q.y), 0.5), smoothstep(0.045, 0.0, abs(length(abs(q - vec2(-0.02, 0.0)) - vec2(0.34, 0.26)) - 0.12)) * step(q.x * q.y, 0.0)); c = mix(c, vec3(0.66, 0.60, 0.48) * (0.3 + 0.7 * fresh), ink * 0.75); }
      c *= 1.0 + lift * 0.9 * smoothstep(0.55, 1.0, d / edge); o = vec4(c, 1.0); } return o; }
  // the sign's own light, thrown the length of the arena: letters many metres tall that go out one by one
  float gcCast(vec2 p) { if (uCast[1].z < 0.01) return 0.0; vec2 q = p - uCast[0].xy, n = uCast[1].xy; float v = dot(q, -n) / uCast[0].w, u = dot(q, vec2(n.y, -n.x)) / (uCast[0].z * (1.0 - 0.16 * v)); vec2 uv = vec2(u, v) * 0.5 + 0.5; if (min(uv.x, uv.y) < 0.0 || max(uv.x, uv.y) > 1.0) return 0.0; vec4 k = texture2D(uSgTex, uv); int ix = int(k.g * 16.0); return (smoothstep(0.52, 0.66, k.r) + 0.22 * k.r) * uSgOn[ix] * uCast[1].z; }
  vec4 gcMap(vec2 p) { return texture2D(uMap2, caveUv(p)); }
#endif
`;

const UP = '(viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz';
// ------------------------------------------------------------------ the floor: sixty-centimetre vinyl, waxed until it is a mirror
export const FLOOR = {
  surface: 'plaster', color: '#79827f', color2: '#737d7b', uniforms: gcU, params: { roughness: 0.5 },
  pars: PARS + /* glsl */`
    uniform float uSteps; float gWax, gGro, gInk, wRed = 0.0, wCrack = 0.0;
#ifndef attribute
    vec4 gcHit(vec2 p, vec2 rd, float slope) {              // walk along the mirrored ray over the distance fields: x how far, y what it met (0 nothing, 1 wall, 2 shelf), zw the place
      float t = 0.12, kind = 0.0; vec2 q = p; for (int i = 0; i < 16; i++) { if (float(i) > uSteps) break; q = p + rd * t; float y = t * slope; if (y > 5.2) break; float w = caveField(q).r, s = y < uTall ? gcMap(q).g * 4.0 : 9.0; if (min(w, s) < 0.07) { kind = w < s ? 1.0 : 2.0; break; } t += max(min(w, s) * 0.95, 0.09); } return vec4(t, kind, q); }
#endif
`,
  fragment: /* glsl */`
    { vec2 p = vCave.xz; float wide = fwidth(p.x) + fwidth(p.y), n1 = caveNoise(p * 0.55), n2 = caveNoise(p * 4.1 + 9.0), n3 = caveNoise(p * 0.21 + 40.0), way = 0.0; vec4 mp = gcMap(p), kd = texture2D(uMap3, caveUv(p)); float lane = mp.r * 4.0; gInk = 0.0; gGro = 0.0;
      gWax = clamp(smoothstep(-1.4, 1.0, cf.b), 0.0, 1.0); vec3 c = diffuseColor.rgb; float far = smoothstep(0.1, 0.4, wide), lost = 0.0;
      bool den = kd.r > 0.5, terr = kd.g > 0.5, chq = kd.b > 0.5;
      if (den) {      // the tiles were pulled up and sold: bare concrete, the ghost of their glue, saw cuts every five metres, and paler where something stood for thirty years
        vec2 g = p / 0.61, gf = abs(fract(g) - 0.5), id = floor(g), j = abs(fract(p / 4.88 + 0.13) - 0.5); float glue = smoothstep(0.42, 0.5, max(gf.x, gf.y)) * smoothstep(0.35, 0.7, n1 + n2 * 0.25); c *= vec3(0.68, 0.70, 0.68) * (0.88 + 0.16 * n2) * (0.9 + 0.2 * n3);
        c *= 1.0 - 0.22 * glue * (1.0 - far); float comb = smoothstep(0.35, 0.65, sin((p.x + p.y * 0.35) * 34.0 + caveHash(id) * 9.0) * 0.5 + 0.5) * step(caveHash(id + 5.0), 0.32); c *= 1.0 - 0.16 * comb * (1.0 - far); gGro = smoothstep(0.4965 - wide * 0.1, 0.4985, max(j.x, j.y)) / (1.0 + wide * 12.0); c = mix(c, vec3(0.012), gGro * 0.75);
        float left = step(caveHash(id + 71.0), 0.6 * smoothstep(0.70, 0.95, n3 + n1 * 0.35)); c = mix(c, diffuseColor.rgb * vec3(0.80, 0.92, 0.88) * (0.9 + 0.2 * caveHash(id)), left); gWax = max(gWax * 0.25, left * 0.6); gInk = 0.0; }
      else if (terr) {      // terrazzo, nearly black, cut by brass; the last floor that was ever polished
        vec2 bz = abs(fract(p / 2.44) - 0.5); vec2 cq = p * 17.0 + (n2 - 0.5) * 0.9, ci = floor(cq), cf_ = fract(cq) - 0.5; float chip2 = caveHash(ci + 3.0), chip = step(0.62, caveHash(ci)) * smoothstep(0.0, -0.08 - wide * 6.0, length((cf_ + (vec2(chip2, fract(chip2 * 37.0)) - 0.5) * 0.35) * vec2(1.0, 1.0 + chip2 * 0.9)) - 0.12 - 0.22 * fract(chip2 * 71.0)); c = diffuseColor.rgb * vec3(0.30, 0.35, 0.38) * (0.9 + 0.2 * n1); c = mix(c, mix(vec3(0.16, 0.18, 0.17), vec3(0.11, 0.045, 0.04), step(0.6, chip2)), chip * 0.75 * (1.0 - smoothstep(0.03, 0.12, wide))); float brass = smoothstep(0.4945 - wide * 0.12, 0.4965, max(bz.x, bz.y)); c = mix(c, vec3(0.20, 0.14, 0.055), brass * 0.55); gWax = max(gWax, 0.66 + 0.3 * n1); }
      else if (chq) { vec2 tl = p / 0.915, id = floor(tl), f = abs(fract(tl) - 0.5); float h = caveHash(id); gGro = smoothstep(0.488 - wide * 0.4, 0.496, max(f.x, f.y)) * (1.0 - far); c = mix(vec3(0.028, 0.034, 0.036), vec3(0.25, 0.265, 0.24), mod(id.x + id.y, 2.0)) * (0.86 + 0.22 * h) * (0.92 + 0.14 * n1); gWax = max(gWax, 0.5 + 0.4 * n1); }
      else { vec2 tl = p / 0.61, id = floor(tl), f = abs(fract(tl) - 0.5); float h = caveHash(id); gGro = smoothstep(0.5 - 0.012 - wide * 0.6, 0.5 - 0.004, max(f.x, f.y)) * (1.0 - smoothstep(0.1, 0.35, wide)); c *= mix(0.60, 0.68, mod(id.x + id.y, 2.0)) * (0.94 + 0.12 * h) * (0.94 + 0.12 * n1); c = mix(c, c * vec3(0.55, 0.72, 0.76), step(0.965, h)); lost = step(0.9925, caveHash(id + 71.0)) * (1.0 - gWax); c = mix(c, vec3(0.03, 0.028, 0.026) * (0.6 + n2), lost * 0.92); }
      { vec2 cl = floor(p / 5.3), q = fract(p / 5.3) - 0.5; float h = caveHash(cl + 17.0), a = h * 6.28; q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * 5.3; vec2 b = abs(q) - vec2(1.25, 0.46); float box = max(b.x, b.y); if (h > 0.62 && !terr) c *= 1.0 + (box < 0.0 ? 0.30 : 0.0) - 0.35 * smoothstep(0.05, 0.0, abs(box));      // where a fixture was
        float dr = smoothstep(0.03 + wide * 0.3, 0.0, abs(q.y + 0.12 * sin(q.x * 1.3) - 0.2)) + smoothstep(0.03 + wide * 0.3, 0.0, abs(q.y + 0.12 * sin(q.x * 1.3) + 0.35)); if (h < 0.34) c *= 1.0 - 0.42 * dr * smoothstep(2.6, 1.2, abs(q.x)) * (0.5 + 0.5 * n2); }      // and where one was dragged away
      float worn_ = smoothstep(1.9, 0.5, lane + (n1 - 0.5) * 1.1) * (terr ? 0.10 : 0.26); c *= 1.0 - worn_; gWax *= 1.0 - worn_ * 1.6;      // thirty years of feet
      float grime = smoothstep(1.5, 0.05, cf.r + n1 * 0.9 - 0.4); c = mix(c, c * vec3(0.38, 0.36, 0.31), clamp(grime, 0.0, 1.0) * 0.8); if (!den) c = mix(c, vec3(0.03, 0.034, 0.035), gGro * 0.4); c *= mix(0.42, 1.0, smoothstep(0.0, 0.75, mp.g * 4.0));
      // the marked way, down the halls only: two worn lines that still hold a little light
      if (max(kd.r, max(kd.g, kd.b)) < 0.5) { float d = abs(lane - 1.3), ln = smoothstep(0.075 + wide * 0.4, 0.05, d) * step(0.3, mp.a) * smoothstep(0.75, 0.45, n2 * 0.6 + n1 * 0.4) * step(mp.r, 0.6) * step(kd.a, 0.5); c = mix(c, vec3(0.30, 0.52, 0.38), ln * 0.7); gInk = ln; }
      // the arena: a ring of hazard paint, a lamp let into the floor all round it, and the floor cracked where the last customer stood
      if (uAr.w > 0.5) { vec2 q = p - uAr.xy; float d = length(q), R = uAr.z * 0.5, a = atan(q.y, q.x); if (d < uAr.z) { float hz = smoothstep(0.34, 0.31, abs(d - R)), st = step(0.5, fract(a * R / 1.5 + d * 0.62)); c = mix(c, mix(vec3(0.02), vec3(0.42, 0.26, 0.03), st) * (0.55 + 0.6 * n2), hz * smoothstep(0.86, 0.6, n2 * 0.55 + n1 * 0.4)); c *= 1.0 - 0.8 * smoothstep(0.05, 0.02, abs(abs(d - R) - 0.40));
          float led = smoothstep(0.055 + wide * 0.4, 0.03, abs(d - R + 0.62)) * step(0.12, caveHash(vec2(floor(a * R / 1.1), 4.0))); gInk = led * 3.0; wRed = led;
          float arm = floor((a + 3.1416) / 0.5712), cr = abs(sin((a + 0.35 * (caveNoise(vec2(d * 1.1, arm)) - 0.5) * (1.0 + d * 0.12)) * 5.5)) * d, crack = smoothstep(0.16 + 0.1 * n2, 0.03, cr) * smoothstep(R * 0.86, 1.0, d + 3.0 * caveHash(vec2(arm, 2.0))); float ringC = smoothstep(0.10, 0.02, abs(d - 1.6 - caveNoise(vec2(a * 2.0, 3.0)) * 0.9)) + smoothstep(0.08, 0.02, abs(d - 3.6 - caveNoise(vec2(a * 3.0, 8.0)) * 1.3)); crack = max(crack, ringC * 0.9); c *= 1.0 - 0.93 * crack; gWax *= 1.0 - crack; wCrack = crack * smoothstep(R * 0.8, 0.5, d); } }
      for (int i = 0; i < ${ND}; i++) { vec4 D = uDc[i]; if (D.z <= 0.0) continue; vec2 q = (p - D.xy) * D.z; if (max(abs(q.x), abs(q.y)) > 1.45) continue; float co = cos(D.w), si = sin(D.w); q = vec2(q.x * co - q.y * si, q.x * si + q.y * co); if (max(abs(q.x), abs(q.y)) > 0.99) continue;
        vec2 uv = (vec2(q.x, -q.y) * 0.5 + 0.5 + vec2(mod(uDr[i].x, 2.0), floor(uDr[i].x / 2.0))) * 0.5; vec4 k = smoothstep(0.32, 0.68, texture2D(uPrint, uv)); float worn = smoothstep(0.92, 0.55, n2 * 0.55 + n1 * 0.45) * uDr[i].y * (1.0 - gGro * 0.6); c = mix(c, vec3(0.30, 0.014, 0.012), k.r * worn); c = mix(c, vec3(0.42, 0.42, 0.37), k.g * worn); gInk *= 1.0 - max(k.r, k.g) * worn; }
      vec2 gt = abs(fract(p / 0.61) - 0.5); vec4 st = gcStick(p + 0.2 * n1, mp.b * smoothstep(3.4, 0.3, cf.r + n2 * 0.5) * 0.95 + 0.12 * smoothstep(0.44, 0.5, max(gt.x, gt.y)) * mp.b); c = mix(c, st.rgb * 0.8, st.a); gWax *= 1.0 - st.a * 0.8; gInk *= 1.0 - st.a; gWax *= 1.0 - clamp(grime, 0.0, 1.0) * 0.6; gWax *= 1.0 - lost; diffuseColor.rgb = c; }`,
  rough: /* glsl */`roughnessFactor = mix(0.62, 0.16, gWax) + gGro * 0.2;`,
  emissive: /* glsl */`normal = normalize(mix(normal, ${UP}, 0.75 + 0.2 * gWax)); totalEmissiveRadiance += wRed > 0.0 ? vec3(1.0, 0.07, 0.03) * wRed * (0.55 + 0.35 * sin(uTimeC * 1.4)) : vec3(0.25, 0.85, 0.45) * gInk * 0.08; totalEmissiveRadiance += vec3(0.85, 0.05, 0.02) * wCrack * smoothstep(0.35, 0.8, caveNoise(vCave.xz * 0.9 - uTimeC * 0.15)) * 0.35;`,
  light: /* glsl */`
    { vec3 up = vec3(0.0, 1.0, 0.0); float ortho = isOrthographic ? 1.0 : 0.0; reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, up); { float k = gcCast(vCave.xz); reflectedLight.indirectDiffuse += (diffuseColor.rgb * 1.5 + 0.035 * (0.4 + gWax)) * vec3(1.0, 0.075, 0.03) * k * (1.0 - 0.5 * gGro); }
      vec3 V = gcEye(vCave); vec2 wob = (vec2(caveNoise(vCave.xz * 1.7), caveNoise(vCave.xz * 1.7 + 50.0)) - 0.5) * mix(0.022, 0.0075, gWax); vec3 N = normalize(vec3(wob.x, 1.0, wob.y)), R = reflect(-V, N); R.y = max(R.y, 0.03); float hl = max(length(R.xz), 1e-3), slope = R.y / hl; vec2 rd = R.xz / hl;
      vec4 hit = gcHit(vCave.xz, rd, slope); float far = hit.y > 0.5 ? hit.x : 60.0; vec3 mir = vec3(0.012, 0.016, 0.02);
      if (hit.y > 0.5) { float y = hit.x * slope; vec3 q = vec3(hit.z, y, hit.w), n = vec3(-rd.x, 0.0, -rd.y); vec3 L = caveLight(q, n) + gcTubes(q, n) * 0.8 + gcNeon(q, n);
        mir = hit.y < 1.5 ? L * mix(vec3(0.20, 0.23, 0.23), vec3(0.09, 0.10, 0.11), smoothstep(3.2, 3.3, y)) * (0.75 + 0.35 * step(0.5, fract(y * 4.5))) : L * mix(vec3(0.05), vec3(0.30, 0.31, 0.29), step(0.80, fract(y / 0.52))); mir *= smoothstep(-0.1, 0.35, y) * 0.6 + 0.4;
        if (hit.y < 1.5) { vec2 tn = abs(rd.x) > abs(rd.y) ? vec2(hit.w, 0.0) : vec2(hit.z, 0.0); float bay = floor(tn.x / 4.2), h = caveHash(vec2(bay, floor((abs(rd.x) > abs(rd.y) ? hit.z : hit.w) / 9.0))), u = abs(fract(tn.x / 4.2) - 0.5); mir *= 0.45 + 0.55 * step(u, 0.44); if (h > 0.62 && y < 3.3) mir += mix(vec3(0.10, 0.20, 0.44), vec3(0.10, 0.30, 0.22), step(0.85, h)) * 0.8 * smoothstep(0.42, 0.2, u); else if (y < 0.4) mir += vec3(0.8, 0.04, 0.02) * step(u, 0.42) * 0.14; else if (y > 3.5 && y < 4.4 && h < 0.2) mir += vec3(0.55, 0.04, 0.025) * smoothstep(0.36, 0.12, u) * smoothstep(3.4, 3.8, y) * smoothstep(4.5, 4.1, y); }      // a lit window, the red under a shutter, a shop's name that still burns
        else mir += vec3(0.30, 0.02, 0.015) * step(3.0, y); }
      for (int i = 0; i < ${NT}; i++) { vec4 T = uTb[i]; if (abs(T.w) < 0.01) continue; float t = T.y / slope; if (t > far) continue; vec2 q = vCave.xz + rd * t - T.xz, u = uTd[i].xy; float al = abs(dot(q, u)), ac = abs(q.x * u.y - q.y * u.x); if (ortho > 0.5) { mir += (T.w > 0.0 ? vec3(0.66, 1.0, 0.82) : vec3(1.0, 0.09, 0.04)) * abs(T.w) * smoothstep(2.7, 0.5, al) * exp(-ac * ac / mix(0.10, 0.018, gWax)) * mix(0.25, 1.5, gWax); continue; } vec2 a = vec2(max(al - 0.72, 0.0), max(ac - 0.1, 0.0)); float so = mix(0.55, 0.055, gWax) * (1.0 + t * 0.12);
        mir += (T.w > 0.0 ? vec3(0.8, 1.0, 0.88) : vec3(1.0, 0.09, 0.04)) * abs(T.w) * exp(-dot(a, a) / (so * so)) * mix(1.1, 5.5, gWax); }
      for (int i = 0; i < ${NM}; i++) { vec4 m = uMn[i]; if (m.z < 0.1) continue; float t = uMh[i].x / slope; if (t > far) continue; vec2 q = vCave.xz + rd * t - m.xy; float c = cos(m.w), k = sin(m.w); q = vec2(q.x * c - q.y * k, q.x * k + q.y * c); mir += vec3(0.4, 0.6, 1.0) * gcPane(q, m.z) * uMh[i].y * mix(0.5, 1.6, gWax) * (1.0 - 0.6 * ortho); }
      { float dn = dot(rd, uSg[2].xz); if (uSg[2].w > 0.5 && dn < -0.02) { float t = dot(uSg[0].xz - vCave.xz, uSg[2].xz) / dn; if (t > 0.0 && t < far + 2.0) { vec2 q = vCave.xz + rd * t; vec2 uv = vec2(dot(q - uSg[0].xz, uSg[1].xz) / uSg[1].w, (t * slope - uSg[0].y) / uSg[0].w) * 0.5 + 0.5; if (min(uv.x, uv.y) > 0.0 && max(uv.x, uv.y) < 1.0) { vec4 k = texture2D(uSgTex, uv); int ix = int(k.g * 16.0); mir += uSg[3].rgb * k.r * uSgOn[ix] * mix(0.8, 3.4, gWax); } } } }
      float F = mix(0.04, 0.19, gWax) + (mix(0.35, 1.0, gWax) - 0.05) * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0); reflectedLight.indirectSpecular += mir * F * (1.0 - gGro * 0.7); }`,
};

// ------------------------------------------------------------------ the walls: shopfronts, bay after bay, shut for good
export const BAY = 4.2;
export const WALL = {
  surface: 'plaster', color: '#8b9895', low: '#5d6866', uniforms: gcU, params: { roughness: 0.7 },
  profile: (x, y) => y < 0.1 ? 0.1 : y > 0.74 && y < 0.97 ? 0.2 : y >= 0.97 ? 0.26 : -0.02,
  pars: PARS + /* glsl */`
    varying vec2 vGc; float wKind, wSlat, wGls; vec3 wGlow;
    float wLip; float gcSeg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t); }
    float gcFigure(vec2 p, float s) { float d = length((p - vec2(0.0, 1.66)) * vec2(1.25, 1.0)) - 0.115; d = min(d, gcSeg(p, vec2(0.0, 1.45), vec2(0.0, 1.0)) - 0.15); d = min(d, gcSeg(p, vec2(-0.17, 1.4), vec2(0.17, 1.4)) - 0.055); d = min(d, gcSeg(p, vec2(-0.2, 1.38), vec2(-0.30 - s * 0.1, 0.85 + s * 0.5)) - 0.045); d = min(d, gcSeg(p, vec2(0.2, 1.38), vec2(0.28, 0.85)) - 0.045); d = min(d, gcSeg(p, vec2(-0.08, 0.95), vec2(-0.12, 0.25)) - 0.065); return min(d, gcSeg(p, vec2(0.08, 0.95), vec2(0.13 + s * 0.08, 0.25)) - 0.065); }`,
  vertex: 'vGc = uv; if (uv.y > position.y + 0.01) transformed.y = position.y * caveCut(aN, position.xz + aN * (uv.y - position.y));',      // (the section on top lies as low as the wall in front of it)
  fragment: /* glsl */`
    { float along = vGc.x, y = vCave.y, bay = floor(along / ${BAY.toFixed(1)}), u = along - bay * ${BAY.toFixed(1)}; float h = caveHash(vec2(bay, 3.0)), h2 = caveHash(vec2(bay, 19.0)), sick = gcMap(vCave.xz + vCaveN * 0.7).b;
      vec2 Tn = vec2(-vCaveN.y, vCaveN.x); Tn /= max(length(Tn), 1e-3); bool quiet = false; float side = sign(dot(vec2(dFdx(along), dFdy(along)), vec2(dFdx(dot(vCave.xz, Tn)), dFdy(dot(vCave.xz, Tn))))); Tn *= side; { vec2 mid = vCave.xz + Tn * (${(BAY/2).toFixed(2)} - u); for (int i = 0; i < ${NQ}; i++) if (uQt[i].z > 0.0 && distance(mid, uQt[i].xy) < uQt[i].z + 2.1) quiet = true; }
      vec3 E = -gcEye(vCave), rd = vec3(dot(E.xz, Tn), E.y, max(-dot(E.xz, vCaveN), 0.08)); wKind = h < 0.46 ? 0.0 : h < 0.72 ? 1.0 : h < 0.9 ? 2.0 : 3.0; wSlat = 0.0; wGls = 0.0; wGlow = vec3(0.0);
      vec3 c = diffuseColor.rgb; float in_ = smoothstep(0.30, 0.33, u) * smoothstep(${(BAY - 0.3).toFixed(2)}, ${(BAY - 0.33).toFixed(2)}, u) * step(y, 3.28) * step(0.16, y); wLip = vGc.y - 4.63;
      if (wLip > 0.0) {      // cut through, seen from above: two sheets of plasterboard, steel studs between them, and then the roof
        float a = abs(fract(along / 0.6) - 0.5) * 0.6, sheet = max(smoothstep(0.0, 0.01, wLip) * smoothstep(0.075, 0.065, wLip), smoothstep(0.375, 0.385, wLip) * smoothstep(0.45, 0.44, wLip)), stud = step(a, 0.03) * step(wLip, 0.38) + step(a, 0.10) * step(abs(wLip - 0.23), 0.012); c = vec3(0.010, 0.012, 0.014); c = mix(c, vec3(0.16, 0.19, 0.20), min(stud, 1.0)); c = mix(c, vec3(0.62, 0.68, 0.66) * (0.8 + 0.3 * caveNoise(vec2(along * 3.0, 1.0))), sheet); if (wLip > 0.45) c = vec3(0.030, 0.036, 0.042); }
      else      if (in_ > 0.5) {
        if (wKind < 0.5) { float gap = 0.16 + (h2 > 0.55 ? (h2 - 0.55) * 1.5 : 0.0); float s = fract(y / 0.115); wSlat = (s - 0.5) * (1.0 - smoothstep(0.3, 1.2, fwidth(y / 0.115))); c *= mix(vec3(0.80, 0.92, 0.90), vec3(0.95, 0.86, 0.80), step(0.72, h2)) * (0.74 + 0.36 * s) * mix(0.6, 1.0, smoothstep(0.0, 0.14, s)); float rust = smoothstep(0.55, 0.85, caveNoise(vec2(u * 3.0, y * 0.8) + bay * 9.0)); c = mix(c, vec3(0.16, 0.07, 0.035), rust * 0.6); c *= 0.8 + 0.4 * caveNoise(vec2(u * 0.9, y * 1.2) + bay * 5.0);
          if (y < gap) { c = vec3(0.004); wSlat = 0.0; wGlow = vec3(1.0, 0.05, 0.025) * (0.5 + 0.35 * sin(uTimeC * 1.3 + bay)) * (0.35 + 0.65 * caveNoise(vec2(u * 2.0, uTimeC * 0.4))) * 0.5 * smoothstep(0.0, 0.06, gap - y); }
          else if (y < gap + 0.17) { float hz = step(0.5, fract((u + y) * 2.2)); c = mix(vec3(0.02), vec3(0.30, 0.17, 0.02), hz) * (0.45 + 0.6 * caveNoise(vec2(u * 5.0, y * 9.0) + bay)); c = mix(c, vec3(0.10, 0.09, 0.085), step(0.62, caveNoise(vec2(u * 7.0, y * 14.0) + bay * 3.0))); wSlat = 0.0; } }
        else if (wKind < 1.5) { vec3 ro = vec3(u, y, 0.0), i = 1.0 / rd; float D = 1.25, tb = D * i.z, tx = ((rd.x > 0.0 ? ${(BAY - 0.3).toFixed(2)} : 0.3) - u) * i.x, ty = ((rd.y > 0.0 ? 3.3 : 0.05) - y) * i.y; float t = min(tb, min(abs(tx), abs(ty))); vec3 q = ro + rd * t; c = vec3(0.075, 0.09, 0.09) * (0.5 + 0.5 * caveNoise(q.xy * 3.0)) * (t == tb ? 1.0 : 0.6);
          float ts = 0.38 * i.z; vec3 s = ro + rd * ts; float lv = fract((s.y - 0.1) / 0.55), ux = abs(fract((s.x - 0.3) / 1.2) - 0.5); vec2 cell = vec2(floor((s.x - 0.3) / 0.3), floor((s.y - 0.1) / 0.55));
          if (ts < t) { float item = step(0.86, caveHash(cell + bay * 13.0)) * step(lv, 0.52) * step(0.12, lv) * step(abs(fract((s.x - 0.3) / 0.3) - 0.5), 0.32); if (lv < 0.12) c = vec3(0.42, 0.44, 0.40) * (0.7 + 0.3 * step(0.05, lv)); else if (ux > 0.475) c = vec3(0.22, 0.24, 0.23); else if (item > 0.5) c = mix(vec3(0.30, 0.05, 0.03), vec3(0.28, 0.25, 0.14), caveHash(cell + 5.0)); if (lv < 0.09 && fract(s.x * 2.6) < 0.35) c = mix(c, vec3(0.75, 0.05, 0.03), 0.8); }
          c *= smoothstep(-0.2, 0.4, y) * 0.9; }
        else if (wKind < 2.5) { vec3 ro = vec3(u, y, 0.0); float ts = 0.55 / rd.z, tb = 1.5 / rd.z; vec3 s = ro + rd * ts, q = ro + rd * tb; float hue = step(0.5, h2); vec3 back = mix(vec3(0.11, 0.20, 0.42), vec3(0.12, 0.30, 0.22), hue) * (0.05 + 0.95 * exp(-1.3 * length((q.xy - vec2(1.2 + 1.8 * h2, 1.9)) * vec2(0.8, 0.9)))) * (0.55 + 0.45 * smoothstep(0.02, 0.10, abs(fract((q.y - 0.1) / 0.62) - 0.5))) * (0.75 + 0.25 * step(0.06, fract(q.x * 1.4))) * smoothstep(0.1, 0.5, q.y);
          float fg = 9.0; for (int k = 0; k < 3; k++) { float hx = caveHash(vec2(bay * 3.0 + float(k), 77.0)); if (hx < 0.22) continue; fg = min(fg, gcFigure(vec2(s.x - 0.95 - float(k) * 1.12 - hx * 0.25, s.y - 0.12), hx)); } float fig = smoothstep(0.012, -0.012, fg); vec3 body = vec3(0.012, 0.016, 0.02) + back * 0.8 * smoothstep(-0.06, 0.0, fg); wGlow = mix(back, body, fig) * (0.9 + 0.1 * sin(uTimeC * 9.0 + bay * 3.0) * step(0.8, h)); c = vec3(0.01);
          if (s.y < 0.18) wGlow *= 0.3; vec2 cr = vec2(u - 1.0 - h2 * 2.0, y - 1.2 - h * 0.6); float ca = atan(cr.y, cr.x), web = min(abs(fract(ca * 1.6 + 0.12 * sin(length(cr) * 9.0)) - 0.5), 1.0); float crk = step(0.45, h2) * smoothstep(0.02 / max(length(cr), 0.08), 0.0, abs(web - 0.0)) * smoothstep(1.3, 0.1, length(cr)); c += vec3(0.5, 0.6, 0.62) * crk * 0.5; wGls = 1.0; }
        else { vec2 t = vec2(u, y) / vec2(0.3, 0.15); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 f = abs(fract(t) - 0.5); float g = max(smoothstep(0.47, 0.5, f.x), smoothstep(0.44, 0.5, f.y)); c = mix(vec3(0.42, 0.47, 0.45) * (0.85 + 0.3 * caveHash(floor(t))), vec3(0.09), g * 0.8); wGls = 0.4 * (1.0 - g);
          vec2 q = vec2((u - 0.9) / 2.4, (y - 1.2) / 1.2); if (min(q.x, q.y) > 0.0 && max(q.x, q.y) < 1.0) { float cell = 10.0 + floor(h2 * 5.99); vec2 a = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + q * 0.96 + 0.02) * vec2(0.25, 0.125) + vec2(0.0, 0.5); float ink = texture2D(uAtlas, a).r; c = mix(vec3(0.44, 0.02, 0.015), vec3(0.7, 0.68, 0.58), ink) * (0.75 + 0.35 * caveNoise(q * 7.0)); wGls = 0.0; } }
        c *= mix(0.45, 1.0, smoothstep(0.30, 0.62, u) * smoothstep(${(BAY - 0.3).toFixed(2)}, ${(BAY - 0.62).toFixed(2)}, u)) * mix(0.35, 1.0, smoothstep(3.28, 2.75, y)); wGlow *= smoothstep(0.30, 0.5, u) * smoothstep(${(BAY - 0.3).toFixed(2)}, ${(BAY - 0.5).toFixed(2)}, u); }
      else if (y > 3.34 && y < 4.5) { c *= vec3(0.40, 0.45, 0.46); c *= 1.0 - 0.4 * step(abs(y - 3.42), 0.025); vec2 q = vec2((u - 0.55) / 3.1, (y - 3.5) / 0.86); if (min(q.x, q.y) > 0.0 && max(q.x, q.y) < 1.0 && h2 > 0.42 && !quiet) { float cell = mod(bay * 3.0, 10.0); vec2 a = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + q * 0.96 + 0.02) * vec2(0.25, 0.125) + vec2(0.0, 0.5); vec4 k = texture2D(uAtlas, a); float live = step(0.80, caveHash(vec2(bay, 91.0))); float fl = live * (0.65 + 0.35 * step(0.12, caveNoise(vec2(uTimeC * 7.0, bay * 3.0)))); vec3 hue = caveHash(vec2(bay, 23.0)) < 0.6 ? vec3(1.0, 0.07, 0.04) : vec3(0.5, 0.95, 0.8);
            c = mix(c, vec3(0.42, 0.42, 0.38) * (0.8 + 0.3 * caveNoise(q * 11.0)), k.r * 0.85); wGlow = hue * (k.r * 1.9 + k.g * 0.35) * fl; } }
      else { c *= vec3(0.62, 0.68, 0.70); c *= 0.8 + 0.3 * caveNoise(vec2(along * 2.0, y * 5.0)); if (y < 0.5) c *= vec3(0.6, 0.55, 0.5); }
      vec2 su = vec2(along, y); float dn = wLip > 0.0 ? 0.0 : clamp(sick * 1.25 * smoothstep(4.9, 0.6, y + 2.0 * caveNoise(su * 0.5) - 2.6 * sick), 0.0, 1.0); if (dn > 0.02 && wKind > 0.5 && wKind < 1.5) dn += 0.16 * sick * smoothstep(0.12, 0.0, abs(fract((y - 0.1) / 0.55) - 0.06)); vec4 st = gcStick(su, dn); float beat = smoothstep(0.6, 0.95, dn) * (0.5 + 0.5 * sin(uTimeC * 1.1 + caveNoise(su * 0.8) * 6.0)) * smoothstep(9.0, 2.5, distance(vCave.xz, uHero.xy)); c = mix(c, st.rgb, st.a); wGlow = mix(wGlow, st.rgb * (0.03 + 0.55 * beat), st.a); wSlat *= 1.0 - st.a; wGls *= 1.0 - st.a; diffuseColor.rgb = c; }`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.09, wGls);',
  emissive: /* glsl */`if (wLip > 0.0) normal = normalize(${UP}); normal = normalize(normal + ${UP} * wSlat * 1.3); if (wGls > 0.5) normal = normalize((viewMatrix * vec4(vCaveN.x, 0.0, vCaveN.y, 0.0)).xyz); totalEmissiveRadiance += wGlow;`,
  light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, normalize(mix(caveN, vec3(vCaveN.x, 0.0, vCaveN.y), 0.5)));',
};
// ------------------------------------------------------------------ the roof seen from above, the tiles seen from below
// (its own height from above: level with the cut wall it backs, then falling away, so that no black hill stands up behind a low wall)
export const CAP = {
  surface: 'plaster', color: '#2b3338', dark: '#040508', rough: 0,
  material: ctx => ctx.material({ key: 'gccap', uniforms: gcU, pars: PARS + '\n#ifdef attribute\nattribute vec2 aN;\n#endif', vertex: '{ float d = max(0.0, -caveField(position.xz).r); float k = dot(aN, aN) > 0.1 ? caveCut(aN, position.xz + aN * (d + 0.26)) : uLow; transformed.y = mix(position.y, (uWallH + 0.02) * k - max(0.0, d - 1.4) * 0.25, uCut); }', fragment: CAP.fragment, emissive: CAP.emissive, light: 'reflectedLight.indirectDiffuse *= rK; reflectedLight.directDiffuse *= rK; reflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0;' }, { side: THREE.DoubleSide }),
  // the roof in the dark: felt in sheets, a duct, a cable tray, a dead skylight, all of it gone a few metres in
  fragment: /* glsl */`float rK, rG = 0.0; { vec2 p = vCave.xz; float r = -caveField(p).r; rK = smoothstep(5.8, 0.8, r); vec2 q = vec2(p.x * 0.866 + p.y * 0.5, p.y * 0.866 - p.x * 0.5); float wide = fwidth(p.x) + fwidth(p.y), seam = smoothstep(0.05 + wide * 0.5, 0.02, abs(fract(q.x / 1.8) - 0.5) * 1.8); vec3 c = vec3(0.030, 0.036, 0.042) * (0.8 + 0.4 * caveNoise(p * 0.8)) * (1.0 - 0.45 * seam);
    vec2 cl = floor(q / vec2(7.2, 5.4)), f = (fract(q / vec2(7.2, 5.4)) - 0.5) * vec2(7.2, 5.4); float h = caveHash(cl + 9.0);
    if (h < 0.34) { vec2 b = abs(f) - vec2(1.5, 1.05); float e = max(b.x, b.y); if (e < 0.0) { vec2 g = abs(fract(f / vec2(1.0, 0.7)) - 0.5); float bar = smoothstep(0.44, 0.46, max(g.x, g.y)); c = mix(vec3(0.012, 0.02, 0.035), vec3(0.05, 0.06, 0.065), bar); rG = (1.0 - bar) * (0.6 + 0.4 * caveHash(floor(f / vec2(1.0, 0.7)) + cl)); } else c *= 1.0 + 0.9 * smoothstep(0.14, 0.1, e); }
    else if (h < 0.55) { float e = length(f) - 0.62; c = e < 0.0 ? vec3(0.05, 0.058, 0.062) * (0.4 + 0.8 * step(0.5, fract(atan(f.y, f.x) * 0.955))) : c * (1.0 + 0.8 * smoothstep(0.12, 0.06, e)); }
    float du = abs(fract(q.y / 10.8 + 0.31) - 0.5) * 10.8; if (du < 0.42) c = vec3(0.058, 0.068, 0.072) * (0.55 + 0.6 * smoothstep(0.42, 0.1, du)) * (1.0 - 0.5 * step(0.47, abs(fract(q.x / 1.5) - 0.5))); else if (du < 0.7) c *= 0.4;
    diffuseColor.rgb = c; }`,
  emissive: 'totalEmissiveRadiance += vec3(0.020, 0.034, 0.075) * rG * rK; totalEmissiveRadiance += diffuseColor.rgb * rK * 0.10;',
};
export const CEIL = {
  color: '#5c6664', material: ctx => ctx.material({ key: 'gcceil', uniforms: gcU, pars: PARS + '\nfloat gCove;', fragment: CEIL.fragment, emissive: CEIL.emissive, light: CEIL.light }),
  fragment: /* glsl */`{ vec2 p = vCave.xz, t = p / 0.9, id = floor(t), f = abs(fract(t) - 0.5); float h = caveHash(id + 5.0), n = caveNoise(p * 0.5), bar = smoothstep(0.465, 0.475, max(f.x, f.y)); vec3 c = diffuseColor.rgb * (0.85 + 0.2 * h); c *= 1.0 - 0.5 * smoothstep(0.55, 0.8, n) * (0.5 + 0.5 * caveNoise(p * 3.0)); float lev = abs(normalize(cross(dFdx(vCave), dFdy(vCave))).y); if (h > 0.93 - 0.10 * n) c = vec3(0.004, 0.005, 0.006); else c *= 0.92 + 0.08 * caveNoise(p * 26.0); diffuseColor.rgb = mix(c, vec3(0.16, 0.18, 0.18), bar); if (lev < 0.93) diffuseColor.rgb = vec3(0.10, 0.118, 0.122) * (0.85 + 0.3 * caveNoise(vec2((vCave.x + vCave.z) * 1.5, vCave.y * 0.4))) * smoothstep(13.5, 4.0, vCave.y); gCove = lev < 0.93 ? smoothstep(0.10, 0.05, abs(vCave.y - 4.66)) : 0.0; }`,
  emissive: 'totalEmissiveRadiance += vec3(0.55, 1.0, 0.85) * gCove * mix(0.05, 1.0, smoothstep(0.48, 0.5, caveNoise(vCave.xz * 0.22 + 3.0))) * (0.8 + 0.2 * step(0.2, caveNoise(vec2(uTimeC * 6.0, floor(vCave.x * 0.2))))) * 0.6;',
  light: 'reflectedLight.directDiffuse *= 0.2; reflectedLight.directSpecular *= 0.0; reflectedLight.indirectDiffuse += diffuseColor.rgb * (gcTubes(vCave - vec3(0.0, 0.5, 0.0), vec3(0.0, -1.0, 0.0)) * 0.5 + gcNeon(vCave, vec3(0.0, -1.0, 0.0)) + vec3(0.010, 0.016, 0.026));',
};
export const PIT = {
  depth: 4.8, top: '#8a9694', deep: '#4a5a66', surface: 'paint_worn', glow: '#0a1020',
  // the storey below: a slab with a lit edge, then more dead shopfronts
  material: ctx => ctx.material({ key: 'gcpit', surface: 'srfw_plaster', uniforms: gcU, pars: PARS + '\nvarying vec2 vPt; vec3 gPt;', vertex: 'vPt = uv;',
    fragment: /* glsl */`{ float y = -vCave.y, k = vPt.x / 3.4, u = fract(k), h = caveHash(vec2(floor(k), 7.0)); vec3 c = vec3(0.27, 0.32, 0.33); gPt = vec3(0.0);
      if (y < 0.42) { c *= 0.9; gPt = vec3(0.5, 1.0, 0.82) * smoothstep(0.05, 0.02, abs(y - 0.36)) * 1.1; } else if (u < 0.09 || y < 0.7) c *= 0.75; else { float e = smoothstep(0.09, 0.14, u) * smoothstep(1.0, 0.95, u);
        if (h < 0.5) c *= (0.65 + 0.45 * fract(y * 8.0)) * mix(0.6, 1.0, e); else { c = vec3(0.012); vec2 q = vec2((u - 0.55) * 3.1, y - 2.9); gPt = mix(vec3(0.10, 0.20, 0.42), vec3(0.42, 0.05, 0.03), step(0.8, h)) * (0.06 + 0.7 * exp(-1.1 * length(q))) * (0.5 + 0.5 * smoothstep(0.02, 0.07, abs(fract(y / 0.6) - 0.5))) * e; } }
      diffuseColor.rgb = c * (0.8 + 0.3 * caveNoise(vPt * 1.3)); }`,
    emissive: 'totalEmissiveRadiance += gPt;', light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (gcLight(vCave, caveN) + vec3(0.13, 0.19, 0.21));' }, { side: THREE.DoubleSide }),
};
