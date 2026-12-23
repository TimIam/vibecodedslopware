// Shaders of the finishing passes (pipeline.js).
export const FS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// 13-tap downsample; the first level also tames single bright pixels so sun glitter does not flicker
export const DOWN = /* glsl */`
varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float first;
vec3 s(float x, float y) { vec3 c = min(texture2D(tex, vUv + vec2(x, y) * px).rgb, vec3(60.0)); return c; }
float w(vec3 c) { return first > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
void main() {
  vec3 a = s(-2., 2.), b = s(0., 2.), c = s(2., 2.), d = s(-2., 0.), e = s(0., 0.), f = s(2., 0.), g = s(-2., -2.), h = s(0., -2.), i = s(2., -2.), j = s(-1., 1.), k = s(1., 1.), l = s(-1., -1.), m = s(1., -1.);
  vec3 q0 = (j + k + l + m) * 0.25, q1 = (a + b + d + e) * 0.25, q2 = (b + c + e + f) * 0.25, q3 = (d + e + g + h) * 0.25, q4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * w(q0), w1 = 0.125 * w(q1), w2 = 0.125 * w(q2), w3 = 0.125 * w(q3), w4 = 0.125 * w(q4);
  gl_FragColor = vec4((q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
}`;

export const UP = /* glsl */`
varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float gain;
void main() {
  vec3 c = texture2D(tex, vUv).rgb * 4.0;
  c += (texture2D(tex, vUv + vec2(px.x, 0.)).rgb + texture2D(tex, vUv - vec2(px.x, 0.)).rgb + texture2D(tex, vUv + vec2(0., px.y)).rgb + texture2D(tex, vUv - vec2(0., px.y)).rgb) * 2.0;
  c += texture2D(tex, vUv + px).rgb + texture2D(tex, vUv - px).rgb + texture2D(tex, vUv + vec2(px.x, -px.y)).rgb + texture2D(tex, vUv + vec2(-px.x, px.y)).rgb;
  gl_FragColor = vec4(c / 16.0 * gain, 1.0);
}`;

// Bloom mix, exposure, filmic curve (AgX, by Troy Sobotka, polynomial fit by Benjamin Wrensch), grade, vignette.
export const GRADE = /* glsl */`
varying vec2 vUv; uniform sampler2D tex, bloom; uniform float exposure, bloomAmt, bloomNorm, vignette, saturation, contrast, seed, aspect, under;
uniform vec3 lift, gain, underCol;
vec3 agxC(vec3 x) { vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 v) {
  const mat3 m = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  v = m * v; v = clamp(log2(max(v, 1e-10)), -12.47393, 4.026069); v = (v + 12.47393) / 16.5; return agxC(v);
}
vec3 agxOut(vec3 v) {
  const mat3 m = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  return m * v;
}
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec3 c = texture2D(tex, vUv).rgb;
  c = mix(c, texture2D(bloom, vUv).rgb * bloomNorm, bloomAmt);
  if (under > 0.0) c = mix(c, underCol, 0.55 * under);
  vec2 q = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.6), 1.0); float vig = 1.0 - vignette * smoothstep(0.12, 0.95, dot(q, q) * 1.7);
  c = agx(max(c * exposure * vig, 0.0));
  c = c * gain + lift * (1.0 - c);
  c = pow(max(c, 0.0), vec3(contrast));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = l + (c - l) * saturation;
  c = clamp(agxOut(c), 0.0, 1.0);
  c += (hash(gl_FragCoord.xy + seed * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c, dot(c, vec3(0.299, 0.587, 0.114)));
}`;

// FXAA 3.11-style edge search on the graded image, then a gentle sharpen
export const FXAA = /* glsl */`
varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float sharp;
float L(vec2 p) { return textureLod(tex, p, 0.0).a; }
void main() {
  vec4 cM = textureLod(tex, vUv, 0.0); float m = cM.a, n = L(vUv + vec2(0., px.y)), s = L(vUv - vec2(0., px.y)), e = L(vUv + vec2(px.x, 0.)), w = L(vUv - vec2(px.x, 0.));
  float hi = max(m, max(max(n, s), max(e, w))), lo = min(m, min(min(n, s), min(e, w))), rng = hi - lo;
  if (rng < max(0.045, hi * 0.14)) {
    vec3 b = (textureLod(tex, vUv + vec2(0., px.y), 0.).rgb + textureLod(tex, vUv - vec2(0., px.y), 0.).rgb + textureLod(tex, vUv + vec2(px.x, 0.), 0.).rgb + textureLod(tex, vUv - vec2(px.x, 0.), 0.).rgb) * 0.25;
    gl_FragColor = vec4(clamp(cM.rgb + (cM.rgb - b) * sharp, 0.0, 1.0), 1.0); return;
  }
  float nw = L(vUv + vec2(-px.x, px.y)), ne = L(vUv + px), sw = L(vUv - px), se = L(vUv + vec2(px.x, -px.y));
  float eh = abs(nw - 2. * n + ne) + 2. * abs(w - 2. * m + e) + abs(sw - 2. * s + se), ev = abs(nw - 2. * w + sw) + 2. * abs(n - 2. * m + s) + abs(ne - 2. * e + se);
  bool hz = eh >= ev; float stepL = hz ? px.y : px.x, a = hz ? n : e, b = hz ? s : w;
  float ga = abs(a - m), gb = abs(b - m); if (ga < gb) stepL = -stepL; float g = max(ga, gb) * 0.25, avg = 0.5 * (m + (ga >= gb ? a : b));
  float sub = clamp(abs((2. * (n + s + e + w) + nw + ne + sw + se) / 12. - m) / rng, 0., 1.); sub = smoothstep(0., 1., sub); sub = sub * sub * 0.6;
  vec2 pe = vUv + (hz ? vec2(0., stepL * 0.5) : vec2(stepL * 0.5, 0.)), dir = hz ? vec2(px.x, 0.) : vec2(0., px.y), p1 = pe - dir, p2 = pe + dir;
  float l1 = L(p1) - avg, l2 = L(p2) - avg; bool d1 = abs(l1) >= g, d2 = abs(l2) >= g; float st = 1.5;
  for (int i = 0; i < 9 && !(d1 && d2); i++) { if (!d1) { p1 -= dir * st; l1 = L(p1) - avg; d1 = abs(l1) >= g; } if (!d2) { p2 += dir * st; l2 = L(p2) - avg; d2 = abs(l2) >= g; } st = i > 4 ? 4. : 2.; }
  float t1 = hz ? vUv.x - p1.x : vUv.y - p1.y, t2 = hz ? p2.x - vUv.x : p2.y - vUv.y;
  float off = 0.; if ((((t1 < t2) ? l1 : l2) < 0.) != (m - avg < 0.)) off = 0.5 - min(t1, t2) / (t1 + t2);
  off = max(off, sub);
  vec2 p = vUv + (hz ? vec2(0., off * stepL) : vec2(off * stepL, 0.));
  gl_FragColor = vec4(textureLod(tex, p, 0.).rgb, 1.0);
}`;
