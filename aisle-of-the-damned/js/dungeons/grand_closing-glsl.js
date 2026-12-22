// The Grand Closing: its light and its shaders. Everything in this dungeon is lit by the same few things on top of the
// baked lamps: the fluorescent tubes over your head (they wake as you come), moonlight falling through the skylights in
// the pattern of their panes, and the neon. All three are plain sums in GLSL, so they light props and walls and are
// mirrored in the waxed floor without a single extra draw call.
import * as THREE from 'three';

export const NT = 10, NM = 4, NN = 3, ND = 8;
const V4 = n => Array.from({ length: n }, () => new THREE.Vector4());
export const gcU = {
  uTb: { value: V4(NT) }, uTd: { value: V4(NT) },            // tubes: x, height, z, how bright (- is red); the way they run (x, z)
  uMn: { value: V4(NM) }, uMh: { value: V4(NM) },            // skylights: x, z, half its size, turn; height, brightness
  uNe: { value: V4(NN) }, uNc: { value: V4(NN) },            // neon: x, y, z, reach; colour
  uDc: { value: V4(ND) }, uDr: { value: V4(ND) },            // print on the floor: x, z, 1 / half size, turn; cell of the sheet, strength
  uAtlas: { value: null }, uPrint: { value: null }, uMap2: { value: null },
  uSg: { value: V4(4) }, uSgTex: { value: null }, uSgOn: { value: new Float32Array(16) },      // the great sign: middle, right / half width, its normal, colour
  uTall: { value: 1 }, uSteps: { value: 14 },
};
// uMap2 (one texel a cell, like the field): r how far to the marked way (4 m), g how far to a tall solid prop (4 m), b how thick the stickers are, a dashes along the way
export const PARS = /* glsl */`
  uniform vec4 uTb[${NT}], uTd[${NT}], uMn[${NM}], uMh[${NM}], uNe[${NN}], uNc[${NN}], uDc[${ND}], uDr[${ND}], uSg[4]; uniform sampler2D uAtlas, uPrint, uMap2, uSgTex; uniform float uTall, uSgOn[16];
#ifndef attribute
  vec3 gcEye(vec3 p) { return isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - p); }
  float gcPane(vec2 q, float half_) { vec2 a = abs(q) / half_; float in_ = smoothstep(1.04, 0.94, max(a.x, a.y)); vec2 g = abs(fract((q / half_ + 1.0) * vec2(2.0, 1.5)) - 0.5); return in_ * smoothstep(0.5, 0.43, max(g.x, g.y)); }
  vec3 gcMoon(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NM}; i++) { vec4 m = uMn[i]; if (m.z < 0.1) continue; vec2 q = p.xz - m.xy + vec2(0.16, 0.1) * p.y; float c = cos(m.w), k = sin(m.w); q = vec2(q.x * c - q.y * k, q.x * k + q.y * c);
      s += vec3(0.33, 0.52, 1.0) * uMh[i].y * (gcPane(q, m.z) * (0.18 + 0.82 * max(0.0, n.y)) + 0.10 * exp(-dot(q, q) / (m.z * m.z * 3.0)) * (0.6 + 0.4 * n.y)); } return s; }
  vec3 gcTubes(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NT}; i++) { vec4 T = uTb[i]; float on = abs(T.w); if (on < 0.01) continue; vec3 d = T.xyz - p; vec2 u = uTd[i].xy; float a = clamp(dot(-d.xz, u), -0.8, 0.8); d.xz += u * a;
      float l = length(d), w = 1.0 - l * l / 95.0; if (w <= 0.0) continue; s += (T.w > 0.0 ? vec3(0.78, 1.0, 0.86) : vec3(1.0, 0.10, 0.05)) * on * w * w * (0.22 + 0.78 * max(0.0, dot(n, d) / l)) * 1.25 / (1.0 + l * l * 0.035); } return s; }
  vec3 gcNeon(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < ${NN}; i++) { vec4 T = uNe[i]; if (T.w < 0.1) continue; vec3 d = T.xyz - p; float l = length(d), w = 1.0 - l * l / (T.w * T.w); if (w <= 0.0) continue; s += uNc[i].rgb * w * w * (0.35 + 0.65 * max(0.0, dot(n, d) / l)) / (1.0 + l * l * 0.02); } return s; }
  vec3 gcLight(vec3 p, vec3 n) { return gcTubes(p, n) + gcMoon(p, n) + gcNeon(p, n); }
  // what stands between the camera and the hero turns to a screen of dots
  void gcHole(vec3 p) { vec3 V = gcEye(p), d = p - vec3(uHero.x, 0.9, uHero.y); float t = dot(d, V); if (t > 0.9) { float r = length(d - V * t), a = smoothstep(1.05, 2.1, r); if (a < 0.98 && a < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.02) discard; } }
  // red clearance stickers: overlapping, curling, two sizes. rgb their colour, a: covered
  vec4 gcStick(vec2 uv, float dens) { vec4 o = vec4(0.0); for (int k = 0; k < 2; k++) { float S = k == 0 ? 0.62 : 0.36; vec2 u = uv / S + float(k) * 7.3, id = floor(u); vec2 f = fract(u) - 0.5; float h = caveHash(id + 3.1), h2 = caveHash(id + 41.7); if (h > dens) continue;
      f += (vec2(h2, fract(h * 17.0)) - 0.5) * 0.36; float r = 0.30 + 0.12 * h2, a = h2 * 6.28, d = length(f); vec2 g = vec2(f.x * cos(a) - f.y * sin(a), f.x * sin(a) + f.y * cos(a)); float edge = r * (1.0 + 0.05 * sin(atan(g.y, g.x) * 14.0)); if (d > edge) continue;
      vec3 c = mix(vec3(0.62, 0.015, 0.01), vec3(0.85, 0.05, 0.02), fract(h * 9.0)); c *= 0.72 + 0.6 * smoothstep(-r, r, g.y); c = mix(c, vec3(0.78, 0.70, 0.58), smoothstep(0.012, 0.0, abs(d - r * 0.84)) * 0.45);
      vec2 n = g / r; float ink = max(smoothstep(0.10, 0.06, abs(n.x * 0.8 - n.y * 0.6)) * step(abs(n.y), 0.52), smoothstep(0.045, 0.0, abs(length(abs(n - vec2(-0.02, 0.0)) - vec2(0.36, 0.26)) - 0.13)) * step(n.x * n.y, 0.0)); c = mix(c, vec3(0.85, 0.80, 0.68), ink * 0.8); o = vec4(c, 1.0); } return o; }
  vec4 gcMap(vec2 p) { return texture2D(uMap2, caveUv(p)); }
#endif
`;

const UP = '(viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz';
// ------------------------------------------------------------------ the floor: sixty-centimetre vinyl, waxed until it is a mirror
export const FLOOR = {
  surface: 'plaster', color: '#79827f', color2: '#6b7573', uniforms: gcU, params: { roughness: 0.5 },
  pars: PARS + /* glsl */`
    uniform float uSteps; float gWax, gGro, gInk;
#ifndef attribute
    vec4 gcHit(vec2 p, vec2 rd, float slope) {              // walk along the mirrored ray over the distance fields: x how far, y what it met (0 nothing, 1 wall, 2 shelf), zw the place
      float t = 0.12, kind = 0.0; vec2 q = p; for (int i = 0; i < 16; i++) { if (float(i) > uSteps) break; q = p + rd * t; float y = t * slope; if (y > 5.2) break; float w = caveField(q).r, s = y < uTall ? gcMap(q).g * 4.0 : 9.0; if (min(w, s) < 0.07) { kind = w < s ? 1.0 : 2.0; break; } t += max(min(w, s) * 0.95, 0.09); } return vec4(t, kind, q); }
#endif
`,
  fragment: /* glsl */`
    { vec2 p = vCave.xz; float wide = fwidth(p.x) + fwidth(p.y); vec2 tl = p / 0.61, id = floor(tl), f = abs(fract(tl) - 0.5); float h = caveHash(id), n1 = caveNoise(p * 0.9), n2 = caveNoise(p * 4.1 + 9.0); vec4 mp = gcMap(p);
      gWax = clamp(smoothstep(-1.4, 1.0, cf.b) , 0.0, 1.0); gGro = smoothstep(0.5 - 0.012 - wide * 0.6, 0.5 - 0.004, max(f.x, f.y)) * (1.0 - smoothstep(0.1, 0.35, wide)); gInk = 0.0;
      vec3 c = diffuseColor.rgb; float chk = mod(id.x + id.y, 2.0); c *= mix(0.86, 1.08, chk) * (0.93 + 0.14 * h); c = mix(c, c * vec3(0.62, 0.72, 0.74), step(0.955, h));
      float lost = step(0.9925, caveHash(id + 71.0)) * (1.0 - gWax); c = mix(c, vec3(0.035, 0.03, 0.028) * (0.6 + n2), lost * 0.92);
      float scuff = smoothstep(0.55, 0.9, caveNoise(p * vec2(1.3, 7.0)) * n1 * 1.8) + smoothstep(0.62, 0.9, caveNoise(p.yx * vec2(1.1, 9.0) + 31.0) * n1 * 1.7); c *= 1.0 - 0.28 * min(scuff, 1.0) * (1.0 - gWax * 0.7);
      float grime = smoothstep(1.7, 0.1, cf.r + n1 * 0.9 - 0.4) + smoothstep(0.62, 0.95, n1) * 0.5; c = mix(c, c * vec3(0.40, 0.38, 0.33), clamp(grime, 0.0, 1.0) * 0.75);
      c = mix(c, vec3(0.05, 0.055, 0.055), gGro * 0.45); c *= mix(0.55, 1.0, smoothstep(0.0, 0.55, mp.g * 4.0));
      // the marked way: two worn lines that still hold a little light
      float way = abs(mp.r * 4.0 - 1.3), ln = smoothstep(0.075 + wide * 0.4, 0.05, way) * step(0.3, mp.a) * smoothstep(0.75, 0.45, n2 * 0.6 + n1 * 0.4) * step(mp.r, 0.6); c = mix(c, vec3(0.45, 0.75, 0.55), ln * 0.7); gInk = ln;
      for (int i = 0; i < ${ND}; i++) { vec4 D = uDc[i]; if (D.z <= 0.0) continue; vec2 q = (p - D.xy) * D.z; if (max(abs(q.x), abs(q.y)) > 1.45) continue; float co = cos(D.w), si = sin(D.w); q = vec2(q.x * co - q.y * si, q.x * si + q.y * co); if (max(abs(q.x), abs(q.y)) > 0.99) continue;
        vec2 uv = (vec2(q.x, -q.y) * 0.5 + 0.5 + vec2(mod(uDr[i].x, 2.0), floor(uDr[i].x / 2.0))) * 0.5; vec4 k = smoothstep(0.32, 0.68, texture2D(uPrint, uv)); float worn = smoothstep(0.92, 0.55, n2 * 0.55 + n1 * 0.45) * uDr[i].y * (1.0 - gGro * 0.6); c = mix(c, vec3(0.42, 0.022, 0.018), k.r * worn); c = mix(c, vec3(0.62, 0.62, 0.55), k.g * worn); gInk *= 1.0 - max(k.r, k.g) * worn; }
      vec4 st = gcStick(p + 0.3 * n1, mp.b * mp.b * 0.75 * smoothstep(2.6, 0.2, cf.r)); c = mix(c, st.rgb * 0.8, st.a); gWax *= 1.0 - st.a * 0.8; gWax *= 1.0 - clamp(grime, 0.0, 1.0) * 0.6; gWax *= 1.0 - lost; diffuseColor.rgb = c; }`,
  rough: /* glsl */`roughnessFactor = mix(0.62, 0.16, gWax) + gGro * 0.2;`,
  emissive: /* glsl */`normal = normalize(mix(normal, ${UP}, 0.75 + 0.2 * gWax)); totalEmissiveRadiance += vec3(0.25, 0.85, 0.45) * gInk * 0.10;`,
  light: /* glsl */`
    { vec3 up = vec3(0.0, 1.0, 0.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, up);
      vec3 V = gcEye(vCave); vec2 wob = (vec2(caveNoise(vCave.xz * 1.7), caveNoise(vCave.xz * 1.7 + 50.0)) - 0.5) * mix(0.022, 0.0075, gWax); vec3 N = normalize(vec3(wob.x, 1.0, wob.y)), R = reflect(-V, N); R.y = max(R.y, 0.03); float hl = max(length(R.xz), 1e-3), slope = R.y / hl; vec2 rd = R.xz / hl;
      vec4 hit = gcHit(vCave.xz, rd, slope); float far = hit.y > 0.5 ? hit.x : 60.0; vec3 mir = vec3(0.012, 0.016, 0.02);
      if (hit.y > 0.5) { float y = hit.x * slope; vec3 q = vec3(hit.z, y, hit.w), n = vec3(-rd.x, 0.0, -rd.y); vec3 L = caveLight(q, n) + gcTubes(q, n) * 0.8 + gcNeon(q, n);
        mir = hit.y < 1.5 ? L * mix(vec3(0.20, 0.23, 0.23), vec3(0.09, 0.10, 0.11), smoothstep(3.2, 3.3, y)) * (0.75 + 0.35 * step(0.5, fract(y * 4.5))) : L * mix(vec3(0.05), vec3(0.30, 0.31, 0.29), step(0.80, fract(y / 0.52))); mir *= smoothstep(-0.1, 0.35, y) * 0.6 + 0.4; }
      for (int i = 0; i < ${NT}; i++) { vec4 T = uTb[i]; if (abs(T.w) < 0.01) continue; float t = T.y / slope; if (t > far) continue; vec2 q = vCave.xz + rd * t - T.xz, u = uTd[i].xy; vec2 a = vec2(max(abs(dot(q, u)) - 0.72, 0.0), max(abs(q.x * u.y - q.y * u.x) - 0.1, 0.0)); float so = mix(0.55, 0.055, gWax) * (1.0 + t * 0.12);
        mir += (T.w > 0.0 ? vec3(0.8, 1.0, 0.88) : vec3(1.0, 0.09, 0.04)) * abs(T.w) * exp(-dot(a, a) / (so * so)) * mix(1.1, 5.5, gWax); }
      for (int i = 0; i < ${NM}; i++) { vec4 m = uMn[i]; if (m.z < 0.1) continue; float t = uMh[i].x / slope; if (t > far) continue; vec2 q = vCave.xz + rd * t - m.xy; float c = cos(m.w), k = sin(m.w); q = vec2(q.x * c - q.y * k, q.x * k + q.y * c); mir += vec3(0.4, 0.6, 1.0) * gcPane(q, m.z) * uMh[i].y * mix(0.5, 1.6, gWax); }
      { float dn = dot(rd, uSg[2].xz); if (uSg[2].w > 0.5 && dn < -0.02) { float t = dot(uSg[0].xz - vCave.xz, uSg[2].xz) / dn; if (t > 0.0 && t < far + 2.0) { vec2 q = vCave.xz + rd * t; vec2 uv = vec2(dot(q - uSg[0].xz, uSg[1].xz) / uSg[1].w, (t * slope - uSg[0].y) / uSg[0].w) * 0.5 + 0.5; if (min(uv.x, uv.y) > 0.0 && max(uv.x, uv.y) < 1.0) { vec4 k = texture2D(uSgTex, uv); int ix = int(k.g * 16.0); mir += uSg[3].rgb * k.r * uSgOn[ix] * mix(0.8, 3.4, gWax); } } } }
      float F = mix(0.05, 0.17, gWax) + (mix(0.5, 1.0, gWax) - 0.05) * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0); reflectedLight.indirectSpecular += mir * F * (1.0 - gGro * 0.6); }`,
};

// ------------------------------------------------------------------ the walls: shopfronts, bay after bay, shut for good
export const BAY = 4.2;
export const WALL = {
  surface: 'plaster', color: '#8b9895', low: '#5d6866', uniforms: gcU, params: { roughness: 0.7 },
  profile: (x, y) => y < 0.1 ? 0.1 : y > 0.74 && y < 0.97 ? 0.2 : y >= 0.97 ? 0.26 : -0.02,
  pars: PARS + /* glsl */`
    varying vec2 vGc; float wKind, wSlat, wGls; vec3 wGlow;
    float gcSeg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t); }
    float gcFigure(vec2 p, float s) { float d = length((p - vec2(0.0, 1.66)) * vec2(1.25, 1.0)) - 0.115; d = min(d, gcSeg(p, vec2(0.0, 1.45), vec2(0.0, 1.0)) - 0.15); d = min(d, gcSeg(p, vec2(-0.17, 1.4), vec2(0.17, 1.4)) - 0.055); d = min(d, gcSeg(p, vec2(-0.2, 1.38), vec2(-0.30 - s * 0.1, 0.85 + s * 0.5)) - 0.045); d = min(d, gcSeg(p, vec2(0.2, 1.38), vec2(0.28, 0.85)) - 0.045); d = min(d, gcSeg(p, vec2(-0.08, 0.95), vec2(-0.12, 0.25)) - 0.065); return min(d, gcSeg(p, vec2(0.08, 0.95), vec2(0.13 + s * 0.08, 0.25)) - 0.065); }`,
  vertex: 'vGc = uv;',
  fragment: /* glsl */`
    { float along = vGc.x, y = vCave.y, bay = floor(along / ${BAY.toFixed(1)}), u = along - bay * ${BAY.toFixed(1)}; float h = caveHash(vec2(bay, 3.0)), h2 = caveHash(vec2(bay, 19.0)), sick = gcMap(vCave.xz + vCaveN * 0.7).b;
      vec2 Tn = vec2(-vCaveN.y, vCaveN.x); Tn /= max(length(Tn), 1e-3); float side = sign(dot(vec2(dFdx(along), dFdy(along)), vec2(dFdx(dot(vCave.xz, Tn)), dFdy(dot(vCave.xz, Tn))))); Tn *= side;
      vec3 E = -gcEye(vCave), rd = vec3(dot(E.xz, Tn), E.y, max(-dot(E.xz, vCaveN), 0.08)); wKind = h < 0.46 ? 0.0 : h < 0.72 ? 1.0 : h < 0.9 ? 2.0 : 3.0; wSlat = 0.0; wGls = 0.0; wGlow = vec3(0.0);
      vec3 c = diffuseColor.rgb; float in_ = smoothstep(0.30, 0.33, u) * smoothstep(${(BAY - 0.3).toFixed(2)}, ${(BAY - 0.33).toFixed(2)}, u) * step(y, 3.28) * step(0.16, y);
      if (in_ > 0.5) {
        if (wKind < 0.5) { float gap = 0.16 + (h2 > 0.55 ? (h2 - 0.55) * 1.5 : 0.0); float s = fract(y / 0.115); wSlat = (s - 0.5) * (1.0 - smoothstep(0.3, 1.2, fwidth(y / 0.115))); c *= mix(vec3(0.80, 0.92, 0.90), vec3(0.95, 0.86, 0.80), step(0.72, h2)) * (0.74 + 0.36 * s) * mix(0.6, 1.0, smoothstep(0.0, 0.14, s)); float rust = smoothstep(0.55, 0.85, caveNoise(vec2(u * 3.0, y * 0.8) + bay * 9.0)); c = mix(c, vec3(0.16, 0.07, 0.035), rust * 0.6); c *= 0.8 + 0.4 * caveNoise(vec2(u * 0.9, y * 1.2) + bay * 5.0);
          if (y < gap) { c = vec3(0.004); wSlat = 0.0; wGlow = vec3(1.0, 0.05, 0.025) * (0.5 + 0.35 * sin(uTimeC * 1.3 + bay)) * (0.55 + 0.45 * caveNoise(vec2(u * 2.0, uTimeC * 0.4))) * 1.5; } }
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
      else if (y > 3.34 && y < 4.5) { c *= vec3(0.40, 0.45, 0.46); c *= 1.0 - 0.4 * step(abs(y - 3.42), 0.025); vec2 q = vec2((u - 0.55) / 3.1, (y - 3.5) / 0.86); if (min(q.x, q.y) > 0.0 && max(q.x, q.y) < 1.0 && h2 > 0.18 && min(distance(vCave.xz, uNe[0].xz), min(distance(vCave.xz, uNe[1].xz), distance(vCave.xz, uNe[2].xz))) > 2.6) { float cell = floor(caveHash(vec2(bay, 51.0)) * 9.99); vec2 a = (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + q * 0.96 + 0.02) * vec2(0.25, 0.125) + vec2(0.0, 0.5); vec4 k = texture2D(uAtlas, a); float live = step(0.80, caveHash(vec2(bay, 91.0))); float fl = live * (0.65 + 0.35 * step(0.12, caveNoise(vec2(uTimeC * 7.0, bay * 3.0)))); vec3 hue = caveHash(vec2(bay, 23.0)) < 0.6 ? vec3(1.0, 0.07, 0.04) : vec3(0.5, 0.95, 0.8);
            c = mix(c, vec3(0.42, 0.42, 0.38) * (0.8 + 0.3 * caveNoise(q * 11.0)), k.r * 0.85); wGlow = hue * (k.r * 1.9 + k.g * 0.35) * fl; } }
      else { c *= vec3(0.62, 0.68, 0.70); c *= 0.8 + 0.3 * caveNoise(vec2(along * 2.0, y * 5.0)); if (y < 0.5) c *= vec3(0.6, 0.55, 0.5); }
      vec2 su = vec2(along, y); float dn = clamp(sick * 1.5 * smoothstep(4.4, 0.3, y + 2.4 * caveNoise(su * 0.7) - 2.8 * sick) - 0.12, 0.0, 0.93); vec4 st = gcStick(su, dn); c = mix(c, st.rgb, st.a); wGlow = mix(wGlow, st.rgb * 0.05, st.a); wSlat *= 1.0 - st.a; wGls *= 1.0 - st.a; diffuseColor.rgb = c; }`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.09, wGls);',
  emissive: /* glsl */`normal = normalize(normal + ${UP} * wSlat * 1.3); if (wGls > 0.5) normal = normalize((viewMatrix * vec4(vCaveN.x, 0.0, vCaveN.y, 0.0)).xyz); totalEmissiveRadiance += wGlow;`,
  light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, normalize(mix(caveN, vec3(vCaveN.x, 0.0, vCaveN.y), 0.5)));',
};
// ------------------------------------------------------------------ the roof seen from above, the tiles seen from below
export const CAP = {
  surface: 'plaster', color: '#2b3338', dark: '#040508', rough: 0,
  fragment: /* glsl */`{ vec2 p = vCave.xz; float r = -caveField(p).r; vec2 q = vec2(p.x * 0.866 + p.y * 0.5, p.y * 0.866 - p.x * 0.5); float seam = smoothstep(0.05, 0.02, abs(fract(q.x / 1.8) - 0.5) * 1.8), lap = smoothstep(0.05, 0.02, abs(fract(q.y / 5.4 + floor(q.x / 1.8) * 0.37) - 0.5) * 5.4); diffuseColor.rgb *= 1.0 - 0.55 * max(seam, lap); diffuseColor.rgb *= 0.7 + 0.6 * caveNoise(p * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.23, 0.235), smoothstep(0.30, 0.24, r)); diffuseColor.rgb *= 1.0 - 0.7 * smoothstep(0.05, 0.0, abs(r - 0.3)); }`,
};
export const CEIL = {
  color: '#5c6664', material: ctx => ctx.material({ key: 'gcceil', uniforms: gcU, pars: PARS + '\nfloat gCove;', fragment: CEIL.fragment, emissive: CEIL.emissive, light: CEIL.light }),
  fragment: /* glsl */`{ vec2 p = vCave.xz, t = p / 0.9, id = floor(t), f = abs(fract(t) - 0.5); float h = caveHash(id + 5.0), n = caveNoise(p * 0.5), bar = smoothstep(0.465, 0.475, max(f.x, f.y)); vec3 c = diffuseColor.rgb * (0.85 + 0.2 * h); c *= 1.0 - 0.5 * smoothstep(0.55, 0.8, n) * (0.5 + 0.5 * caveNoise(p * 3.0)); float lev = abs(normalize(cross(dFdx(vCave), dFdy(vCave))).y); if (h > 0.93 - 0.10 * n) c = vec3(0.004, 0.005, 0.006); else c *= 0.92 + 0.08 * caveNoise(p * 26.0); diffuseColor.rgb = mix(c, vec3(0.16, 0.18, 0.18), bar); if (lev < 0.93) diffuseColor.rgb = vec3(0.10, 0.118, 0.122) * (0.85 + 0.3 * caveNoise(vec2((vCave.x + vCave.z) * 1.5, vCave.y * 0.4))) * smoothstep(13.5, 4.0, vCave.y); gCove = lev < 0.93 ? smoothstep(0.10, 0.05, abs(vCave.y - 4.66)) : 0.0; }`,
  emissive: 'totalEmissiveRadiance += vec3(0.55, 1.0, 0.85) * gCove * (0.5 + 0.5 * step(0.25, caveNoise(vCave.xz * 0.35 + 3.0))) * 0.9;',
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
