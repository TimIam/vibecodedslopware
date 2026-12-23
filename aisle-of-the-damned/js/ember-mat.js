// Two more things that burn, for the packs of the Ember Warehouse (tools/art/ember_kit.py paints them; flames are js/fire-mat.js).
//   'lava'  slag that is setting: the vertex paint is how hot it is there. White paint is molten, orange paint has a crust with
//           light in its cracks, dark red paint is nearly rock. The plates creep, slowly. Worked out per pixel, no texture.
//   'jet'   a gas flame under pressure: paint is its colour, 1 - alpha is how far along it we are. The mantle's faces look inward: the white cone in it
//           always shows. It thins out along its length and where you look along its skin, and its end flickers.
//   'smoke' a plume of smoke: 1 - alpha is how far along it we are. Its first quarter is alight (one run from yellow through red to charcoal, eaten
//           at the edge by the billows), the rest is charcoal going to warm ash, and it thins to nothing at the rim and over the last half.
//           Paint that is strongly orange is a soft ball of light instead (the halo of a spark).
//   'twill' work cloth: a fine diagonal weave that fades out with distance, rubbed paler in patches. It keeps its paint.
//   'hide'  thick work leather: smooth, with broad rubbed patches that shine, dark creases and a grain you only see close up.
const clock = { value: 0 };
const PARS = /* glsl */`
  varying vec3 vEmb, vEmbN; uniform float uEmbT;
  vec3 emH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float emN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(emH(i).x, emH(i + vec3(1, 0, 0)).x, f.x), mix(emH(i + vec3(0, 1, 0)).x, emH(i + vec3(1, 1, 0)).x, f.x), f.y),
      mix(mix(emH(i + vec3(0, 0, 1)).x, emH(i + vec3(1, 0, 1)).x, f.x), mix(emH(i + vec3(0, 1, 1)).x, emH(i + vec3(1, 1, 1)).x, f.x), f.y), f.z); }`;
const LAVA = /* glsl */`
  { float hot = clamp(dot(vColor.rgb, vec3(0.42, 0.72, 0.5)), 0.0, 1.0);                      // red 0.3, orange 0.6, yellow-white 1
    vec3 q = vEmb * 11.0; q += 0.55 * (vec3(emN(q * 0.6 + uEmbT * 0.05), emN(q * 0.6 + 9.0 - uEmbT * 0.06), emN(q * 0.6 + 21.0)) - 0.5) * 2.0;
    vec3 ci = floor(q), cf = q - ci; float d1 = 9.0, d2 = 9.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(float(x), float(y), float(z)), r = o + emH(ci + o) - cf; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    float gap = sqrt(d2) - sqrt(d1), breath = 0.86 + 0.14 * sin(uEmbT * 1.7 + vEmb.x * 5.0 + vEmb.y * 4.0) + 0.12 * (emN(vEmb * 5.0 + uEmbT * 0.35) - 0.5);
    float wide = mix(0.07, 0.9, smoothstep(0.22, 0.95, hot)) * breath, melt = 1.0 - smoothstep(wide * 0.25, wide, gap);
    vec3 lit = vColor.rgb * mix(vec3(0.85, 0.20, 0.06), vec3(1.25, 1.22, 1.15), melt * melt);
    totalEmissiveRadiance += lit * mix(0.10 + 0.25 * hot, 1.0, melt) * breath;
    diffuseColor.rgb = mix(vec3(0.045, 0.034, 0.036), vec3(0.02), melt); }`;
const VIEW = 'abs(dot(normal, isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition)))';
const JET = /* glsl */`
  { float up = 0.0;
    #ifdef USE_COLOR_ALPHA
      up = 1.0 - vColor.a;
    #endif
    float face = ${VIEW}, gust = emN(vec3(uEmbT * 7.0, 3.0, 1.0));
    float n = emN(vEmb * 24.0 - vec3(uEmbT * 9.0, uEmbT * 14.0, uEmbT * 8.0)), left = 1.12 - up * (0.85 + 0.45 * gust) + (n - 0.5) * 0.8;
    float a = smoothstep(0.0, 0.75, left) * (1.0 - 0.8 * up) * mix(1.0, smoothstep(0.05, 0.85, face), smoothstep(0.01, 0.12, up));
    if (a < 0.02) discard;
    totalEmissiveRadiance += vColor.rgb * (0.8 + 0.5 * n);
    diffuseColor = vec4(vColor.rgb * 0.04, a); }`;
const SMOKE = /* glsl */`
  { float up = 0.0;
    #ifdef USE_COLOR_ALPHA
      up = 1.0 - vColor.a;
    #endif
    float face = ${VIEW}, ball = smoothstep(0.35, 0.6, vColor.r - vColor.b);
    vec3 q = vEmb * 6.0 - vec3(0.0, uEmbT * 1.0, -uEmbT * 1.5); float n1 = emN(q), n2 = emN(q * 2.2 + 5.0), n3 = emN(q * 4.9 + 11.0), n = n1 * 0.5 + n2 * 0.32 + n3 * 0.18;
    float left = 1.2 - 1.1 * smoothstep(0.38, 1.0, up) + (n - 0.5) * (0.8 + 2.4 * up) - (1.0 - face) * (0.75 + 0.75 * up);
    float a = mix(smoothstep(0.0, 0.5 + 0.7 * up, left), 0.62 * pow(face, 2.5) * (0.75 + 0.5 * n1), ball);
    if (a < 0.07) discard;
    float h = up / 0.27 + (n - 0.5) * 0.9, lit = 1.0 - smoothstep(0.72, 1.0, h);                 // the one fire: at the root
    vec3 fire = mix(mix(vec3(1.05, 0.62, 0.13), vec3(1.0, 0.24, 0.02), smoothstep(0.05, 0.42, h)), vec3(0.34, 0.025, 0.008), smoothstep(0.42, 0.85, h));
    float edge = smoothstep(0.09, 0.0, abs(h - 0.98)) * smoothstep(0.5, 0.7, n3);                // and a thin glowing line where the soot begins
    vec3 soot = mix(vec3(0.062, 0.054, 0.062), vec3(0.40, 0.335, 0.30), smoothstep(0.38, 0.98, up + (n1 - 0.5) * 0.35));
    soot *= 0.4 + 1.5 * smoothstep(0.3, 0.7, n);
    { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1), bn = n1 * 0.62 + n2 * 0.38;      // the billows stand out and catch the light
      normal = normalize(abs(det) * normal - 0.10 * (1.0 - ball) * sign(det) * (dFdx(bn) * r1 + dFdy(bn) * r2)); }
    diffuseColor = vec4(mix(soot * smoothstep(0.45, 1.0, h), vec3(0.0), ball), a);
    totalEmissiveRadiance += mix(fire * lit * (0.75 + 0.6 * n2) + vec3(0.9, 0.2, 0.02) * edge * 0.6, vColor.rgb * (0.8 + 0.4 * n1), ball); }`;
const TWILL = /* glsl */`
  { vec3 w = abs(vEmbN); vec2 p = w.x > w.y && w.x > w.z ? vEmb.zy : w.y > w.z ? vEmb.xz : vEmb.xy;
    float u = (p.x + p.y) * 95.0, v = p.x * 210.0, fade = 1.0 - smoothstep(0.25, 0.8, fwidth(u)), m = emN(vEmb * 4.5) * 0.6 + emN(vEmb * 13.0 + 3.0) * 0.4;
    float rib = (0.5 + 0.5 * sin(u * 6.2832)) * (0.8 + 0.2 * sin(v * 6.2832 * 0.5));
    diffuseColor.rgb *= (0.86 + 0.30 * smoothstep(0.3, 0.75, m)) * (1.0 + (rib - 0.45) * 0.26 * fade);
    roughnessFactor = 0.86 - 0.2 * smoothstep(0.5, 0.8, m); }`;
const HIDE = /* glsl */`
  { float big = emN(vEmb * 5.0 + 2.0) * 0.6 + emN(vEmb * 11.0 + 8.0) * 0.4, worn = smoothstep(0.5, 0.74, big), fade = 1.0 - smoothstep(0.3, 1.0, fwidth(vEmb.y * 120.0) + fwidth(vEmb.x * 120.0));
    float cr = abs(emN(vEmb * vec3(9.0, 13.0, 9.0) + 31.0) - 0.5), crease = 1.0 - smoothstep(0.0, 0.035, cr), grain = emN(vEmb * 120.0) - 0.5;
    diffuseColor.rgb *= (0.82 + 0.26 * smoothstep(0.25, 0.6, big)) * (1.0 - 0.13 * crease * (1.0 - worn)) * (1.0 + 0.22 * grain * fade);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + vec3(0.035, 0.024, 0.014), worn * 0.75);
    roughnessFactor = mix(0.74, 0.46, worn); }`;
const SWAY = /* glsl */`
  #ifdef USE_COLOR_ALPHA
  { float up = 1.0 - color.a; float puff = sin(position.x * 17.0 + uEmbT * 1.3) * sin(position.y * 19.0 - uEmbT * 2.2) * sin(position.z * 15.0 + uEmbT * 2.6);
    transformed += normal * puff * 0.05 * smoothstep(0.02, 0.3, up); up *= up; transformed += up * 0.09 * vec3(sin(uEmbT * 2.7 + position.z * 5.0 + position.x * 3.0), sin(uEmbT * 3.3 + position.z * 6.0), 0.0); }
  #endif`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const KIND = { lava: LAVA, jet: JET, smoke: SMOKE, twill: TWILL, hide: HIDE };

function hook(mat, body, kind) {
  mat.onBeforeCompile = s => {
    s.uniforms.uEmbT = clock;
    s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vEmb, vEmbN; uniform float uEmbT;'), 'begin_vertex', 'vEmb = position; vEmbN = normal;' + (kind === 'smoke' ? SWAY : ''));       // the rest pose: nothing swims
    s.fragmentShader = after(after(s.fragmentShader, 'common', PARS), 'emissivemap_fragment', body);
  };
  mat.customProgramCacheKey = () => '|ember-' + kind;
  mat.onBeforeRender = () => { clock.value = performance.now() / 1000 % 3600; };
  const clone = mat.clone; mat.clone = function () { return hook(clone.call(this), body, kind); };                           // three's clone drops the hooks
  return mat;
}
export function dressEmber(root) {
  root?.traverse(m => {
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const kind = /^(?:aotd_)?(lava|jet|smoke|twill|hide)(?![a-z])/.exec(mat?.name || '')?.[1];
      if (!kind || !mat.isMeshStandardMaterial || mat.userData.ember) continue;
      mat.userData.ember = kind; mat.emissive.setRGB(0, 0, 0); hook(mat, KIND[kind], kind); mat.needsUpdate = true;
      if (kind === 'jet' || kind === 'smoke') { mat.transparent = true; mat.depthWrite = kind === 'smoke'; }        // smoke keeps its depth: the near plume hides the far one, and only its rim is soft
      if (kind === 'jet') m.castShadow = false;
    }
  });
  return root;
}
