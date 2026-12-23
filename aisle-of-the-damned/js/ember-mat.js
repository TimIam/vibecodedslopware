// Two more things that burn, for the packs of the Ember Warehouse (tools/art/ember_kit.py paints them; flames are js/fire-mat.js).
//   'lava'  slag that is setting: the vertex paint is how hot it is there. White paint is molten, orange paint has a crust with
//           light in its cracks, dark red paint is nearly rock. The plates creep, slowly. Worked out per pixel, no texture.
//   'jet'   a gas flame under pressure: paint is its colour, 1 - alpha is how far along it we are. The mantle's faces look inward: the white cone in it
//           always shows. It thins out along its length and where you look along its skin, and its end flickers.
//   'smoke' puffs: soft round billboards that drift up a plume one after the other, each a tiny quad in the file (ember_kit.py wisp).
//           Paint: red = which side, and how far it is to the next puff; green = which way up, and how big; blue = how much of the plume
//           a puff covers; 1 - alpha = how far along it sits. The lowest fifth is alight, then charcoal, then a cool grey that thins to nothing.
//           Blue near 1 is a spark instead: a white-hot core, a soft halo and streaks that are never the same twice.
//   'twill' work cloth: a fine diagonal weave that fades out with distance, rubbed paler in patches. It keeps its paint.
//   'hide'  thick work leather: smooth, with broad rubbed patches that shine, dark creases and a grain you only see close up.
const clock = { value: 0 };
const PARS = /* glsl */`
  varying vec3 vEmb, vEmbN; varying vec4 vPuff; uniform float uEmbT;
  vec3 emH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  uniform float uHeat; float emN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(emH(i).x, emH(i + vec3(1, 0, 0)).x, f.x), mix(emH(i + vec3(0, 1, 0)).x, emH(i + vec3(1, 1, 0)).x, f.x), f.y),
      mix(mix(emH(i + vec3(0, 0, 1)).x, emH(i + vec3(1, 0, 1)).x, f.x), mix(emH(i + vec3(0, 1, 1)).x, emH(i + vec3(1, 1, 1)).x, f.x), f.y), f.z); }`;
const LAVA = /* glsl */`
  { float hot = clamp(dot(vColor.rgb, vec3(0.42, 0.72, 0.5)), 0.0, 1.0);                      // red 0.3, orange 0.6, yellow-white 1
    float px = length(fwidth(vEmb)) * 9.0; vec3 q = vEmb * 9.0; q += 0.55 * (vec3(emN(q * 0.6 + uEmbT * 0.05), emN(q * 0.6 + 9.0 - uEmbT * 0.06), emN(q * 0.6 + 21.0)) - 0.5) * 2.0;
    vec3 ci = floor(q), cf = q - ci; float d1 = 9.0, d2 = 9.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(float(x), float(y), float(z)), r = o + emH(ci + o) - cf; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    float gap = sqrt(d2) - sqrt(d1), breath = 0.86 + 0.14 * sin(uEmbT * 1.7 + vEmb.x * 5.0 + vEmb.y * 4.0) + 0.12 * (emN(vEmb * 5.0 + uEmbT * 0.35) - 0.5);
    // plates a hand across. A crack is never thinner than a pixel or two, and far away the net melts into the glow it adds up to
    float wide = mix(0.12, 0.95, smoothstep(0.22, 0.95, hot)) * breath, melt = 1.0 - smoothstep(wide * 0.25 - px * 0.5, wide + px * 0.9, gap);
    melt = mix(melt, clamp(wide * 1.15, 0.0, 1.0), smoothstep(0.16, 0.5, px));
    vec3 lit = mix(vColor.rgb * vec3(0.85, 0.20, 0.06), max(vColor.rgb * vec3(1.25, 1.22, 1.15), vec3(1.15, 0.42, 0.04) * smoothstep(0.12, 0.34, hot)), melt * melt);
    totalEmissiveRadiance += lit * mix(0.03 + 0.24 * hot * hot, 1.0, melt) * breath * uHeat;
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
  { vec2 p = vPuff.xy; float d = length(p), up = vPuff.z, a, tk = floor(uEmbT * 17.0);
    if (d > 1.0) discard;
    if (vColor.b > 0.8) {
      float k = smoothstep(0.17, 0.08, d) * 1.6 + 0.55 * pow(1.0 - d, 3.0) * (0.8 + 0.4 * emH(vec3(tk, 1.0, 2.0)).x);
      for (int i = 0; i < 7; i++) { vec3 h = emH(vec3(float(i) * 3.7, tk, 5.0)); float an = 6.2832 * (float(i) + h.x * 0.9) / 7.0; vec2 e = vec2(cos(an), sin(an)); float al = dot(p, e), ln = mix(0.3, 1.0, h.y * h.y);
        k += 1.5 * smoothstep(0.045 * (1.15 - al / ln), 0.0, abs(p.x * e.y - p.y * e.x)) * step(0.0, al) * smoothstep(ln, ln * 0.25, al); }
      a = clamp(k, 0.0, 1.0); totalEmissiveRadiance = mix(vec3(1.0, 0.24, 0.02), vec3(1.5, 1.25, 0.75), smoothstep(0.35, 1.0, k)) * 1.25; diffuseColor = vec4(0.0, 0.0, 0.0, a);
    } else {
      vec3 q = vec3(p * 1.5 + vPuff.w * 2.7, vPuff.w * 5.1 + uEmbT * 0.5); float n1 = emN(q), n2 = emN(q * 2.3 + 4.0), n3 = emN(q * 5.1 + 9.0), n = n1 * 0.5 + n2 * 0.32 + n3 * 0.18;
      float body = 1.0 - smoothstep(0.1, 0.95, d + (n - 0.5) * 0.9), thin = smoothstep(0.32, 1.0, up);                      // ragged at the rim, holes further up
      a = body * smoothstep(0.62 * thin, 0.62 * thin + 0.5, n + 0.42 * (1.0 - thin)) * mix(0.96, 0.0, thin * thin) * smoothstep(0.0, 0.05, up);
      if (a < 0.01) discard;
      float h = up / 0.25 + (n - 0.5) * 1.1, lit = 1.0 - smoothstep(0.35, 1.0, h);
      vec3 soot = mix(vec3(0.020, 0.017, 0.024), vec3(0.17, 0.20, 0.30), smoothstep(0.3, 0.95, up)) * (0.55 + 0.9 * smoothstep(0.3, 0.7, n));
      normal = normalize(vec3(p * 1.1 + (vec2(n1, n2) - 0.5) * 1.3, 0.75)); soot *= 0.75 + 0.55 * clamp(normal.y, -0.6, 1.0);
      totalEmissiveRadiance = mix(vec3(1.25, 0.52, 0.07), vec3(0.75, 0.10, 0.01), smoothstep(0.0, 0.7, h)) * lit * (0.6 + 0.8 * n2) + soot * 0.62;
      diffuseColor = vec4(soot * 0.45, a); } }`;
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
  float puR = 0.0;
  { float up = 1.0 - color.a, st = abs(color.r - 0.5) * 0.5, du = color.b, beat = uEmbT * 1.5 + du * 37.0, k = color.b > 0.8 ? 0.0 : fract(beat), u1 = up + du * k;
    puR = abs(color.g - 0.5); vPuff = vec4(color.r > 0.5 ? 1.0 : -1.0, color.g > 0.5 ? 1.0 : -1.0, u1, color.b > 0.8 ? 0.0 : mod(floor(up / max(du, 0.01) + 0.5) - floor(beat) + 4000.0, 97.0) + du * 60.0);
    if (color.b < 0.8) { transformed += normal * (st * k) + u1 * u1 * 0.13 * vec3(sin(uEmbT * 1.7 + du * 90.0 - u1 * 5.0), 0.0, sin(uEmbT * 1.3 + du * 70.0 - u1 * 4.0)); puR *= mix(0.55, 1.0, smoothstep(0.0, 0.32, u1)) * (1.0 + 0.45 * u1); } }`;
const PUFF = /* glsl */`
  { float sc = length((modelViewMatrix * vec4(objectNormal, 0.0)).xyz);
    mvPosition.xy += vPuff.xy * puR * sc; gl_Position = projectionMatrix * mvPosition; }`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const KIND = { lava: LAVA, jet: JET, smoke: SMOKE, twill: TWILL, hide: HIDE };

function hook(mat, body, kind) {
  mat.userData.heat = { value: 1 };                          // js/monanim.js turns it down and up
  mat.onBeforeCompile = s => {
    s.uniforms.uEmbT = clock; s.uniforms.uHeat = mat.userData.heat;
    s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vEmb, vEmbN; varying vec4 vPuff; uniform float uEmbT;'), 'begin_vertex', 'vEmb = position; vEmbN = normal; vPuff = vec4(0.0);' + (kind === 'smoke' ? SWAY : ''));       // the rest pose: nothing swims
    if (kind === 'smoke') s.vertexShader = after(s.vertexShader, 'project_vertex', PUFF);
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
      if (kind === 'jet' || kind === 'smoke') { mat.transparent = true; mat.depthWrite = false; m.castShadow = false; }
    }
  });
  return root;
}
