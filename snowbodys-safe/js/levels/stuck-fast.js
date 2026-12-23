// Stuck Fast, everything the layout does not place: what glows, smokes, flies, waddles and surfaces.
// The still pieces (ship, camps, the broken edge) are props in js/shared/levels/stuck-fast.js, so that they share draw calls with the cover.
//
//   lamps      twelve real lights at most; every other lamp is a halo (sprites) and a pool painted on the snow (ground).
//              Pools are worked out once with a ray to every corner, so a lantern does not shine through the crate it hangs on
//   sprites    one mesh of quads that face the camera: halos, galley smoke, the swimmer's breath, a shooting star
//   ring       the 22 degree halo round the moon with its two mock moons: ice crystals do that
//   flags      a pennant at the masthead in the colours of whoever leads, and each side's flags over its camp
//              and a hoist between the masts. It is proper signal code and reads WE ARE FINE
//   lanterns   a line of them over the centre, from the stump of the mainmast to a pole on the ice. They swing, and so do their pools
//   penguins   one instanced model: two grandstands, a lookout, a conductor, three deckhands, and a procession with a straggler
//   swimmer    comes up through the hole in the east rim to see how it is going. The salmon is a hat. Real ones do this too
//   steamer    the rescue ship. It goes round the horizon for ever, and its sign explains why
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atmo, ATMO_FN } from '../render/sky-fog.js';
import { SKIES, dirOf } from '../render/sky-presets.js';
import { TEAMS } from '../shared/tune.js';

const OIL = [1, 0.50, 0.15], FLAP = [1, 0.36, 0.09], PI = Math.PI;
const SHIP_X = -20.5;                                // the hull's own origin; it stands unturned
const PORTS = [12.2, 10.4, 8.2, 6.0, 3.8, 1.6, -0.6, -5.0, -7.2, -9.4, -11.6], RAIL = [13.6, 9.2, 5.2, -0.9, -5.2, -8.6, -12.2];

// Colours here are light, added to what is there (alpha 0), or something in the way (alpha above 0): premultiplied.
const blend = THREE => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const NOISE = /* glsl */`
float h1(float n){ return fract(sin(n) * 43758.5453); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }`;

// ---------------------------------------------------------------- the hanging lanterns. hang: where the ring is, and its own rhythm (below 0: rope, does not swing)
const SWING = /* glsl */`float swing(float ph, float t, float g){ return (.07 + .20 * g) * sin(t * 1.83 + ph * 6.28) + .05 * sin(t * 2.9 + ph * 17.); }`;
const swing = (ph, t, g) => (0.07 + 0.20 * g) * Math.sin(t * 1.83 + ph * 6.28) + 0.05 * Math.sin(t * 2.9 + ph * 17);
const HANG_V = /* glsl */`attribute vec4 paint, hang; varying vec4 vC; varying vec3 vN, vRel; varying vec2 vU; uniform float uTime, uGust; ${SWING}
void main(){ float a = hang.w < 0. ? 0. : swing(hang.w, uTime, uGust), c = cos(a), s = sin(a); vec3 p = position, n = normal; p.yz = mat2(c, s, -s, c) * p.yz; n.yz = mat2(c, s, -s, c) * n.yz;
  vC = paint; vU = vec2(0.); vN = n; p += hang.xyz; vRel = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;

// ---------------------------------------------------------------- lamplight on the snow. spot: place in the pool -1..1, seed of the flicker
const GROUND_V = /* glsl */`attribute vec3 spot, tint; varying vec3 vSpot, vTint, vRel;
uniform float uTime, uGust; ${SWING}
void main(){ vSpot = spot; if (spot.z >= 10.) vSpot.y -= swing(spot.z - 10., uTime, uGust) * .8; vTint = tint; vec4 w = modelMatrix * vec4(position, 1.); vRel = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`;
const GROUND_F = /* glsl */`precision highp float; varying vec3 vSpot, vTint, vRel; uniform vec4 uAtmo[7]; uniform float uTime; ${ATMO_FN}${NOISE}
void main(){ float f = max(0., 1. - length(vSpot.xy)); f = f * f * (.35 + .65 * f) + .12 * f; vec2 t = skSeen(vRel, cameraPosition.y);
  gl_FragColor = vec4(vTint * f * (.90 + .20 * n2(vec2(uTime * 3.1, vSpot.z * 17.))) * t.x * t.y, 0.); ${OUT} }`;

// ---------------------------------------------------------------- quads that face the camera. at: place, size. what: kind, seed, two numbers of its own
const SPRITE_V = /* glsl */`attribute vec4 at, what; attribute vec3 tint; varying vec2 vQ; varying vec4 vWhat; varying vec3 vTint; varying float vLife, vFade; uniform float uTime, uPuff, uStar; uniform vec4 uAtmo[7]; uniform vec2 uWind;
${ATMO_FN}${NOISE}
void main(){
  vec3 p = at.xyz; vec2 s = vec2(at.w), q = position.xy; float kind = what.x, seed = what.y; vLife = 0.;
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (kind > .5 && kind < 1.5) {                                          // smoke: climbs, leans with the wind, spreads
    vLife = fract(uTime * what.z + seed); float k = vLife * what.w; vec2 lean = uWind * k * (.05 + .22 * vLife); p += vec3(lean.x + sin(k * .9 - uTime * .5) * .05 * k, k * (1. - .3 * vLife), lean.y + cos(k * .7 - uTime * .4) * .05 * k); s *= .5 + vLife * 3.4;
    float a = seed * 40. + uTime * .12; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; }
  else if (kind > 1.5 && kind < 2.5) {                                    // breath: one burst, thrown up, hanging, falling apart
    vLife = clamp(uPuff * (.8 + .4 * seed), 0., 1.); float e = 1. - pow(1. - vLife, 3.), a = seed * 77.; p += vec3(sin(a) * .5 * e + uWind.x * vLife * vLife * .7, (1.2 + 1.5 * fract(seed * 7.3)) * e - vLife * vLife * .8, cos(a) * .5 * e); s *= .35 + 1.5 * e; }
  else if (kind > 2.5) {                                                  // the shooting star: very far, very short
    vLife = uStar; vec3 along = normalize(vec3(what.zw, -.35).xzy); p = cameraPosition + normalize(at.xyz) * 600. + along * uStar * 170.; U = along; R = normalize(cross(along, p - cameraPosition)); s = vec2(1.6, 46.); }
  vQ = position.xy; vWhat = what; vTint = tint; p += R * q.x * s.x + U * q.y * s.y;
  if (kind < .5) { vec3 v = cameraPosition - p; p += normalize(v) * min(at.w * .35, length(v) * .5); }          // a halo hangs just in front of its lamp
  vec3 rel = p - cameraPosition; vec2 t = skSeen(rel, cameraPosition.y); vFade = kind < .5 ? sqrt(t.x * t.y) : kind > 2.5 ? t.y : t.x * t.y; vFade *= smoothstep(.3, kind < .5 ? 3.2 : 1.2, length(rel));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const SPRITE_F = /* glsl */`precision highp float; varying vec2 vQ; varying vec4 vWhat; varying vec3 vTint; varying float vLife, vFade; uniform float uTime; ${NOISE}
void main(){
  float kind = vWhat.x, seed = vWhat.y, r = length(vQ); vec4 o = vec4(0.);
  if (kind < .5) { float f = max(0., 1. - r); f = f * f * f * .8 + exp(-r * r * 60.) * .5; o.rgb = vTint * f * (1. - vWhat.w + 2. * vWhat.w * n2(vec2(uTime * 4., seed * 90.))) * smoothstep(1., .8, r); }
  else if (kind < 2.5) { bool puff = kind > 1.5; float n = n2(vQ * 1.7 + seed * 20. + uTime * .05) * .6 + n2(vQ * 3.7 - uTime * .08) * .4;
    float a = smoothstep(1., .15, r + (n - .5) * .8) * (puff ? smoothstep(0., .04, vLife) * pow(1. - vLife, 1.6) * .5 : smoothstep(0., .10, vLife) * pow(1. - vLife, 1.3) * .40);
    vec3 c = vTint * (.8 + .5 * vQ.y * .5); if (!puff) c = mix(c, vec3(.70, .34, .12), exp(-vLife * 14.) * .7); o = vec4(c * a, a); }
  else { float head = smoothstep(-1., 1., vQ.y); o.rgb = vec3(.8, .92, 1.) * exp(-vQ.x * vQ.x * 7.) * pow(head, 3.) * smoothstep(1., .96, vQ.y) * sin(vLife * 3.14159) * 1.6; }
  gl_FragColor = o * vFade; ${OUT}
}`;

// ---------------------------------------------------------------- the ring round the moon
const RING_V = /* glsl */`varying vec2 vA; uniform vec3 uDir; void main(){ vec3 R = normalize(cross(vec3(0., 1., 0.), uDir)), U = cross(uDir, R); vA = position.xy * 27.; float k = tan(radians(27.)) * 700.; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + uDir * 700. + (R * position.x + U * position.y) * k, 1.); }`;
const RING_F = /* glsl */`precision highp float; varying vec2 vA; uniform vec4 uAtmo[7]; uniform float uTime; ${NOISE}
void main(){ float r = length(vA), d = r - 21.6;                          // degrees from the moon; red on the inside, soft outside, and darker within
  vec3 c = vec3(smoothstep(-1.1, .1, d), smoothstep(-.7, .5, d), smoothstep(-.4, .9, d)) * exp(-max(d, 0.) * .85);
  float a = atan(vA.y, vA.x), patchy = .45 + .75 * n2(vec2(a * 2.3 + 9., uTime * .01)) * n2(vec2(a * 5.1, 3.)) + .5 * exp(-abs(vA.y) * .12);
  vec2 q = vec2(abs(vA.x) - 22.6, vA.y); float dog = exp(-dot(q * vec2(q.x > 0. ? .42 : 1.5, 1.0), q * vec2(q.x > 0. ? .42 : 1.5, 1.0)) * .55);
  c = c * patchy * .070 + vec3(.95, .93, 1.) * dog * .30 * mix(vec3(1.3, .9, .6), vec3(.8, 1., 1.2), smoothstep(-.8, 1.4, q.x)) + vec3(.6, .8, 1.) * .012 * exp(-abs(vA.y) * 1.2) * smoothstep(25., 12., r);
  gl_FragColor = vec4(c * exp(-uAtmo[5].w * uAtmo[5].w * 30.) * smoothstep(27., 24., r), 0.); ${OUT} }`;

// ---------------------------------------------------------------- cloth in the wind. pole: foot of the hoist; form: length, height, forked tail, seed
const FLAG_V = /* glsl */`attribute vec3 pole, dir; attribute vec4 form; attribute vec3 dyeA, dyeB; varying vec2 vU; varying vec3 vN, vRel, vA, vB; varying vec2 vForm; uniform float uTime, uGust; uniform vec3 uLead;
vec3 at(vec2 u){ float k = u.x * form.x, t = uTime * (3.2 + form.w) + form.w * 9., amp = .22 * smoothstep(0., .35, u.x) * form.x * .22; vec3 side = normalize(cross(dir, vec3(0., 1., 0.)));
  float w = sin(k * 2.1 - t * 1.7 + u.y * .5) + .45 * sin(k * 4.3 - t * 2.9 - u.y * .9);
  return pole + dir * k * .94 + side * w * amp + vec3(0., (u.y - .5) * form.y * (form.z > 1.5 && form.z < 2.5 ? 1. - .9 * u.x : 1.) - u.x * u.x * form.x * (.16 - .10 * uGust), 0.); }
void main(){ vec2 u = uv; vec3 p = at(u), a = at(u + vec2(.02, 0.)) - p, b = at(u + vec2(0., .02)) - p; if (form.z < -.5) { p = pole + position; vN = normalize(position * vec3(1., 0., 1.)); } else vN = normalize(cross(a, b));
  vU = u; vForm = form.zw; vA = form.w > 5. ? uLead : dyeA; vB = dyeB; vRel = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FLAG_F = /* glsl */`precision highp float; varying vec2 vU; varying vec3 vN, vRel, vA, vB; varying vec2 vForm; uniform vec4 uAtmo[7]; uniform vec3 uMoon, uMoonCol, uSky; ${ATMO_FN}
// the letters of WE ARE FINE as signal flags. k: which letter
vec3 signal(float k, vec2 u){ vec2 q = abs(u - .5); vec3 W = vec3(.72, .74, .76), B = vec3(.02, .07, .33), R = vec3(.55, .025, .02), Y = vec3(.80, .52, .04);
  if (k < .5) return max(q.x, q.y) < .17 ? R : max(q.x, q.y) < .34 ? W : B;                 // W
  if (k < 1.5) return u.y > .5 ? B : R;                                                       // E
  if (k < 2.5) return u.x < .5 ? W : B;                                                       // A
  if (k < 3.5) return min(q.x, q.y) < .11 ? Y : R;                                            // R
  if (k < 4.5) return q.x + q.y < .5 ? R : W;                                                 // F
  if (k < 5.5) return length(q) < .27 ? vec3(.01) : Y;                                        // I
  return mod(floor(u.x * 4.) + floor(u.y * 4.), 2.) < .5 ? W : B; }                           // N
float band(float x, float w){ float e = fwidth(x) + 1e-4; return smoothstep(-e, e, w - abs(x)); }
void main(){ vec3 N = normalize(vN); if (dot(N, vRel) > 0.) N = -N; vec3 dye = vA; float rough = .5;
  if (vForm.x > 2.5) { if (vForm.x > 3.5 && vForm.x < 4.5 && vU.x > 1. - .28 * (1. - abs(vU.y * 2. - 1.))) discard; dye = signal(vA.x, vU); }
  else if (vForm.x > -.5) { if (vForm.x > .5 && vForm.x < 1.5 && vU.x > 1. - .28 * (1. - abs(vU.y * 2. - 1.))) discard;
    if (vForm.x < 1.5) { vec2 q = (vU - vec2(.40, .5)) * vec2(1.55, 1.); float d = length(q);                                        // a snowball, and the crack it came through
      dye = mix(dye, vB, band(vU.y - .5, .36) * 0. + band(abs(vU.y - .5) - .40, .035)); dye = mix(dye, vec3(.86, .88, .90), band(d, .235)); dye = mix(dye, dye * vec3(.55, .62, .75), band(d - .17, .012) * step(q.x * .6 + q.y, .02)); dye = mix(dye, vec3(.75, .76, .78), step(vU.x, .045)); }
    else dye = mix(dye, vec3(.85, .82, .72), step(vU.x, .10)); }
  float l = dot(N, uMoon), front = max(l, 0.), through = vForm.x > -.5 ? max(-l, 0.) * .55 : 0.;
  vec3 c = dye * (uMoonCol * (front + through) * .34 + uSky * (.55 + .35 * N.y) + vec3(1., .5, .15) * .05);
  gl_FragColor = vec4(skFog(c, vRel, cameraPosition.y), 1.); ${OUT} }`;

// ---------------------------------------------------------------- the black water in the hole
const WATER_V = /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATER_F = /* glsl */`precision highp float; varying vec3 vW; uniform vec4 uAtmo[7]; uniform float uTime, uStir; uniform vec3 uHole, uMoon; ${ATMO_FN}${NOISE}
void main(){ vec3 rel = vW - cameraPosition, V = normalize(rel); vec2 p = vW.xz - uHole.xz; float r = length(p); vec2 d = p / max(r, .01);
  vec2 g = vec2(n2(p * 2.3 + uTime * .35), n2(p * 2.3 + 40. - uTime * .3)) - .5; g = g * .10 + d * cos(r * 9. - uTime * 6.) * .22 * uStir * exp(-r * .5);
  vec3 N = normalize(vec3(g.x, 1., g.y)), R = reflect(V, N); R.y = abs(R.y); float f = .04 + .96 * pow(1. - max(dot(-V, N), 0.), 5.);
  vec3 c = vec3(.002, .012, .020) + skHaze(R) * f * 1.3 + vec3(.9, .95, 1.) * pow(max(dot(R, uMoon), 0.), 300.) * 3.;
  float slush = smoothstep(.55, .75, n2(p * 3.1 + uTime * .04) * .6 + smoothstep(1.7, 2.7, r) * .7); c = mix(c, vec3(.16, .25, .36), slush);
  gl_FragColor = vec4(skFog(c, rel, cameraPosition.y), 1.); ${OUT} }`;

// ---------------------------------------------------------------- the steamer. paint.a: light of its own
const BOAT_V = /* glsl */`attribute vec4 paint; varying vec4 vC; varying vec3 vN, vRel; varying vec2 vU; void main(){ vC = paint; vU = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vRel = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`;
const BOAT_F = /* glsl */`precision highp float; varying vec4 vC; varying vec3 vN, vRel; varying vec2 vU; uniform vec4 uAtmo[7]; uniform vec3 uMoon, uMoonCol, uSky; uniform float uTime; uniform sampler2D uSign; ${ATMO_FN}
void main(){ vec3 N = normalize(vN), c = vC.rgb * (uMoonCol * max(dot(N, uMoon), 0.) * .30 + uSky * (.6 + .3 * N.y));
  if (vC.a > 1.5) { vec4 s = texture2D(uSign, vU); float chase = .8 + .2 * sin(uTime * 5. - vU.x * 40.); c = vec3(.012, .016, .03) + vec3(1., .72, .34) * s.r * 3.4 * chase + vec3(1., .3, .1) * s.g * .25; } else c += vC.rgb * vC.a * 2.6;
  gl_FragColor = vec4(skFog(c, vRel, cameraPosition.y), 1.); ${OUT} }`;

function steamerGeometry(THREE) {                       // bow towards +z, about 74 m long; waterline at 0
  const parts = []; const add = (g, c, glow = 0) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c[0], c[1], c[2], glow], i * 4); g.setAttribute('paint', new THREE.BufferAttribute(a, 4)); if (glow < 1.5) g.attributes.uv.array.fill(0); parts.push(g); };
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const hull = new THREE.Shape(); hull.moveTo(0, 38); hull.quadraticCurveTo(5.5, 26, 5.5, 12); hull.lineTo(5.5, -26); hull.quadraticCurveTo(5, -36, 0, -37); hull.quadraticCurveTo(-5, -36, -5.5, -26); hull.lineTo(-5.5, 12); hull.quadraticCurveTo(-5.5, 26, 0, 38);
  const pull = (y0, h, k) => { const g = new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(PI / 2).scale(k, -1, 1), p = g.attributes.position; g.translate(0, y0, 0); for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, p.getY(i) + (p.getY(i) > y0 + h * 0.5 ? Math.max(0, z - 14) ** 2 * 0.006 + Math.max(0, -z - 24) ** 2 * 0.008 : 0)); } return g.index ? g.toNonIndexed() : g; };
  const flip = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) for (const at of [p, g.attributes.uv]) for (let k = 0; k < at.itemSize; k++) { const a = i * at.itemSize + at.itemSize + k, b = a + at.itemSize, t = at.array[a]; at.array[a] = at.array[b]; at.array[b] = t; } return g; };
  add(flip(pull(-1, 1.6, 0.98)), [0.30, 0.045, 0.03]); add(flip(pull(0.6, 5.4, 1)), [0.045, 0.05, 0.07]); add(flip(pull(6.0, 0.5, 1.02)), [0.62, 0.66, 0.72]);
  add(box(8.4, 2.8, 40, 0, 7.6, -3), [0.60, 0.62, 0.66]); add(box(7.2, 2.6, 30, 0, 10.2, -2), [0.62, 0.64, 0.68]); add(box(8.6, 2.6, 5, 0, 12.6, 10), [0.60, 0.62, 0.66]); add(box(9.4, 0.4, 42, 0, 9.0, -3), [0.8, 0.86, 0.95]); add(box(8.2, 0.4, 32, 0, 11.6, -2), [0.8, 0.86, 0.95]);
  for (const z of [3, -6, -15]) { add(new THREE.CylinderGeometry(1.5, 1.6, 9.5, 14).rotateX(-0.10).translate(0, 16, z), [0.55, 0.16, 0.05]); add(new THREE.CylinderGeometry(1.54, 1.54, 1.9, 14).rotateX(-0.10).translate(0, 20, z - 0.4), [0.03, 0.03, 0.035]); }
  for (const [z, h] of [[25, 21], [-26, 18]]) { add(new THREE.CylinderGeometry(0.16, 0.3, h, 6).translate(0, 6 + h / 2, z), [0.25, 0.17, 0.09]); add(new THREE.SphereGeometry(0.55, 8, 6).translate(0, 6.6 + h, z), [1, 0.9, 0.7], 1.2); }
  for (const s of [1, -1]) {
    for (let i = 0; i < 17; i++) add(box(0.12, 1.0, 1.25, s * 4.24, 7.7, -21.5 + i * 2.3), [1, 0.62, 0.25], 0.9); for (let i = 0; i < 12; i++) add(box(0.12, 1.0, 1.25, s * 3.66, 10.4, -15.4 + i * 2.4), [1, 0.66, 0.3], 0.9);
    for (let i = 0; i < 20; i++) add(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 8).rotateZ(PI / 2).translate(s * 5.52, 4.5, -25 + i * 1.95), [1, 0.6, 0.22], 0.7);
    add(new THREE.PlaneGeometry(31, 6.2).rotateY(s * PI / 2).translate(s * 4.9, 16.2, -5.5), [0, 0, 0], 2); for (const z of [-20, -9, 2, 9.4]) add(box(0.2, 7, 0.2, s * 4.75, 15.8, z), [0.2, 0.2, 0.22]);
  }
  add(new THREE.SphereGeometry(0.4, 8, 6).translate(4.6, 13, 12), [0.2, 1, 0.4], 1.6 - 0.2); add(new THREE.SphereGeometry(0.4, 8, 6).translate(-4.6, 13, 12), [1, 0.1, 0.05], 1.4);
  const g = mergeGeometries(parts.map(p => { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv', 'paint'].includes(k)) p.deleteAttribute(k); return p; })); for (const p of parts) p.dispose(); g.computeBoundingSphere(); return g;
}
function signTexture(THREE, text) {                    // red channel: bulbs; green: the board's glow
  const c = document.createElement('canvas'); c.width = 1024; c.height = 204; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 204); x.fillStyle = '#f00'; x.font = '900 128px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 108, 960);
  x.strokeStyle = '#f00'; x.lineWidth = 9; x.strokeRect(10, 10, 1004, 184);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

// ---------------------------------------------------------------- the swimmer: stands upright in the water, nose up, belly towards +z. y = 0 is where the water stops when it is fully up
function swimmerGeometry(THREE) {
  const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, parts = [];
  const paint = (g, fn) => { const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) a.set(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); return g; };
  const BLACK = [0.012, 0.016, 0.024], WHITE = [0.78, 0.82, 0.86], mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // body, from the tip of the nose (y 3.3) down
  const prof = [[0.001, 3.32], [0.10, 3.30], [0.21, 3.22], [0.33, 3.05], [0.45, 2.80], [0.57, 2.48], [0.68, 2.08], [0.78, 1.60], [0.86, 1.05], [0.92, 0.45], [0.95, -0.2], [0.94, -1.0], [0.86, -2.0], [0.7, -3.0]].reverse().map(p => new THREE.Vector2(...p));
  const body = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(90), 112), p = body.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const head = sm(1.7, 3.0, y); z *= z > 0 ? 1 - 0.16 * head : 1 + 0.02 * head; z += 0.10 * head + 0.05 * sm(2.3, 2.7, y) * sm(3.25, 2.9, y) * (z < 0 ? -1.6 : 0);          // the melon behind the beak
    const mouth = Math.exp(-(((z - 0.13 - (y - 2.9) * -0.12) / 0.03) ** 2)) * sm(2.45, 2.62, y) * sm(3.3, 3.2, y); const k = 1 - 0.07 * mouth; p.setXYZ(i, x * k, y, z); }
  body.computeVertexNormals();
  paint(body, (x, y, z) => { const a = Math.atan2(Math.abs(x), z), r = Math.hypot(x, z) || 1; let w = 0;
    const edge = 0.56 + 0.44 * sm(1.3, 2.5, y) + 0.22 * sm(2.8, 3.25, y) + 0.25 * sm(0.5, -0.4, y); w = sm(0.06, -0.06, a - edge);                                          // chin and belly
    const e = Math.hypot((a - 1.62) * r / 0.16, (y - 2.02) / 0.34 + (a - 1.62) * 0.5); w = Math.max(w, sm(1.08, 0.92, e));                 // the white patch over the eye
    const grey = sm(1.2, -0.4, y) * sm(2.5, 2.9, a) * 0.10; return mixc(BLACK, WHITE, Math.max(w, grey)); });
  for (const s of [1, -1]) {
    paint(new THREE.SphereGeometry(0.055, 12, 8).translate(s * 0.60, 2.44, 0.10), () => [0.002, 0.002, 0.003]);
    const sh = new THREE.Shape(); sh.moveTo(0, 0.28); sh.bezierCurveTo(0.45, 0.42, 1.05, 0.15, 1.2, -0.35); sh.bezierCurveTo(1.15, -0.72, 0.6, -0.72, 0, -0.30);          // paddles, held out for balance
    const f = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -0.03).rotateX(0.25).rotateZ(-0.15).scale(s, 1, 1).translate(s * 0.74, 0.72, 0.28); if (s < 0) { const q = f.attributes.position, n = f.attributes.normal; for (let i = 0; i < q.count; i += 3) for (const at of [q, n]) for (let k = 0; k < 3; k++) { const u = (i + 1) * 3 + k, v = (i + 2) * 3 + k, t = at.array[u]; at.array[u] = at.array[v]; at.array[v] = t; } f.computeVertexNormals(); }
    paint(f, () => BLACK);
  }
  // the hat: one salmon, across the tip of the nose, slightly to one side
  const fish = new THREE.SphereGeometry(1, 28, 16), q = fish.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), t = (x + 1) / 2, fat = Math.pow(Math.sin(PI * Math.min(1, Math.pow(t, 0.8))), 0.75) * 0.95 + 0.10; q.setXYZ(i, x * 0.62, q.getY(i) * 0.155 * fat - x * x * 0.17, q.getZ(i) * 0.105 * fat); }
  fish.computeVertexNormals(); const place = g => g.rotateZ(0.12).rotateY(0.18).translate(0.04, 3.45, 0.08);
  paint(place(fish), (x, y) => y > 3.47 ? [0.10, 0.20, 0.24] : y > 3.41 ? [0.62, 0.22, 0.17] : [0.66, 0.60, 0.56]);
  const tail = new THREE.Shape(); tail.moveTo(0, 0.05); tail.lineTo(-0.24, 0.20); tail.quadraticCurveTo(-0.15, 0, -0.24, -0.20); tail.lineTo(0, -0.05); paint(place(new THREE.ExtrudeGeometry(tail, { depth: 0.012, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }).rotateZ(0.5).translate(-0.58, -0.15, 0)), () => [0.40, 0.17, 0.13]);
  const fin = new THREE.Shape(); fin.moveTo(-0.10, 0); fin.lineTo(-0.10, 0.14); fin.lineTo(0.10, 0); paint(place(new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false }).translate(-0.03, 0.12, -0.006)), () => [0.30, 0.16, 0.14]);
  for (const s of [1, -1]) paint(place(new THREE.SphereGeometry(0.022, 8, 6).translate(0.48, -0.02, s * 0.052)), () => [0.9, 0.85, 0.5]);
  const all = parts.map(g => g.index ? g.toNonIndexed() : g), g = mergeGeometries(all); for (const o of [...parts, ...all]) o.dispose(); g.computeBoundingSphere(); return g;
}

// The procession: once round the arena and the ship, single file. Returns place and heading at `s` metres.
function route() {
  const pts = [[24.6, -26], [24.4, -14], [25.4, -3.5], [25.4, 3.5], [24.4, 14], [24.2, 26], [17, 34.2], [5, 34.6], [-8, 34.4], [-20, 33.4], [-29.5, 25], [-30.4, 8], [-30.4, -8], [-28.6, -23], [-19, -33.4], [-6, -34.4], [6, -34.4], [17, -33]], n = pts.length, seg = []; let total = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([a, b, l]); total += l; }
  const raw = (s, o) => { s = ((s % total) + total) % total; let i = 0; while (s > seg[i][2]) s -= seg[i++][2]; const [a, b, l] = seg[i], k = s / l; o.x = a[0] + (b[0] - a[0]) * k; o.z = a[1] + (b[1] - a[1]) * k; return o; }, A = {}, B = {};
  return { total, at(s, o) { raw(s - 1.6, A); raw(s + 1.6, B); raw(s, o); o.x = (o.x * 2 + A.x + B.x) / 4; o.z = (o.z * 2 + A.z + B.z) / 4; o.a = Math.atan2(B.x - A.x, B.z - A.z); return o; } };
}

export async function build(engine, level, kit) {
  const { THREE, world } = kit, group = new THREE.Group(); group.name = 'stuck-fast';
  const mine = [], own = o => { mine.push(o); return o; }, snow = kit.app?.stage?.snow, wind = level.wind, P0 = SKIES[level.light], S = { ...P0, ...level.sky }, rank = engine.preset?.level ?? 2;
  const top = (x, z) => snow?.heightAt?.(x, z) ?? level.height(x, z), find = m => level.props.filter(p => p.m === m);
  const moon = new THREE.Vector3(...dirOf(S.disc)), light0 = new THREE.Vector3(...dirOf(S.light)), moonCol = new THREE.Vector3(...S.sun).multiplyScalar(S.sunI), skyCol = new THREE.Vector3(...S.hemiSky).multiplyScalar(S.hemiI).add(new THREE.Vector3(...S.mid).multiplyScalar(0.5));
  // a point given in a prop's own space -> the world
  const from = (p, x, y, z) => { const s = p.s || 1, c = Math.cos(p.ry), n = Math.sin(p.ry); return [p.x + (x * c + z * n) * s, p.y + y * s, p.z + (z * c - x * n) * s]; };
  const U = { uAtmo: { value: atmo }, uTime: { value: 0 }, uWind: { value: new THREE.Vector2(wind.x, wind.z) }, uPuff: { value: 1 }, uStar: { value: 0 }, uDir: { value: moon }, uMoon: { value: light0 }, uMoonCol: { value: moonCol }, uSky: { value: skyCol }, uGust: { value: 0 }, uStir: { value: 0 }, uHole: { value: new THREE.Vector3(level.hole.x, 0, level.hole.z) }, uLead: { value: new THREE.Vector3(1, 0.62, 0.16) }, uSign: { value: null } };
  const mat = (vertexShader, fragmentShader, o = {}) => own(new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: U, ...o }));
  const mesh = (g, m, name, order = 0) => { const o = new THREE.Mesh(own(g), m); o.name = name; o.renderOrder = order; o.frustumCulled = false; o.raycast = () => { }; group.add(o); return o; };
  const attrs = (g, list) => { for (const [k, a, s] of list) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); return g; };

  // ---- lamplight on the ground ----
  const G = { position: [], spot: [], tint: [], index: [] }, dull = { ice: 0.35, wood: 0.5, snow: 1, road: 0.6, deck: 0.5 };
  // (lx, ly, lz): the lamp. (x, z): the middle of the pool. Only what the lamp can see is lit.
  function pool(x, z, r, c, k, seed, lx = x, ly = top(x, z) + 1.6, lz = z, n = Math.max(8, Math.round(r * 5)), margin = 1) {
    const base = G.position.length / 3, near = Math.abs(x) < 26 && Math.abs(z) < 34 && world;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = i / n * 2 - 1, v = j / n * 2 - 1, px = x + u * r, pz = z + v * r, y = top(px, pz); let lit = 1;
      if (near && u * u + v * v < 1.1) { let s = 0; for (const [a, b] of [[0, 0], [0.12, 0.05], [-0.05, 0.12], [-0.08, -0.1]]) { const h = world.ray(lx + a, ly, lz + b, px, y + 0.06, pz); s += !h || h.kind === 'ground' || h.t > 0.985 ? 1 : 0; } lit = s / 4; }
      const q = k * lit * (dull[level.surface(px, pz)] ?? 1); G.position.push(px, y + 0.03, pz); G.spot.push(u * margin, v * margin, seed); G.tint.push(c[0] * q, c[1] * q, c[2] * q);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + n + 1; G.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  // ---- sprites and real lights ----
  const P = { at: [], what: [], tint: [] }; let seed = 0; const next = () => (seed = (seed + 0.618034) % 1);
  const sprite = (x, y, z, size, kind, sd, a = 0, b = 0, c = [1, 1, 1], k = 1) => { P.at.push(x, y, z, size); P.what.push(kind, sd, a, b); P.tint.push(c[0] * k, c[1] * k, c[2] * k); return P.at.length / 4 - 1; };
  const halo = (x, y, z, size, k, c = OIL, sd = next()) => sprite(x, y, z, size, 0, sd, 0, 0.07, c, k);
  const lights = [], light = (x, y, z, c, power, reach) => { const l = new THREE.PointLight(new THREE.Color(...c), power, reach, 2); l.position.set(x, y, z); group.add(l); lights.push({ l, power, seed: next() * 40 }); };

  // the galley stove, first: glows are drawn over smoke
  for (let i = 0; i < 16; i++) sprite(SHIP_X - 0.39, 9.0, 8.0, 0.55, 1, (i + 0.4) / 16, 0.045, 11, [0.20, 0.25, 0.33]);
  const far = p => Math.abs(p.z) > 25 || p.x > 18;
  for (const p of find('sf_tent')) for (const s of [1, -1]) {
    const [x, y, z] = from(p, 0, 0.8, s * 2.0), [hx, hy, hz] = from(p, 0, 0.72, s * 1.55), sd = next(); pool(x, z, 3.2, FLAP, far(p) ? 0.95 : 0.70, sd, ...from(p, 0, 0.75, s * 1.62)); halo(hx, hy, hz, 1.5, 0.20, FLAP, sd);
    if (!far(p) && s < 0) light(x, y + 0.1, z, FLAP, 3.4, 6.5);
  }
  for (const p of find('sf_crates')) { const [x, y, z] = from(p, 0.48, 1.42, 0.72); halo(...from(p, 0.48, 1.42, 0.58), 0.9, 0.62); pool(x, z, 4.0, OIL, 0.62, next(), x, y, z); if (!far(p)) light(x, y, z, OIL, 4.6, 7.5); }
  for (const p of find('sf_sledge')) { const [x, y, z] = from(p, -1.52, 0.85, 0.52); halo(...from(p, -1.33, 0.79, 0.42), 0.7, 0.55); pool(x, z, 2.9, OIL, 0.55, next(), x, y, z); if (!far(p)) light(x, y + 0.1, z, OIL, 2.8, 6); }
  for (const p of find('sf_lifeboat')) { const [x, y, z] = from(p, 0.88, 1.18, 1.02); halo(...from(p, 0.88, 1.18, 0.82), 0.7, 0.5); pool(x, z, 3.2, OIL, 0.55, next(), x, y, z); if (!far(p)) light(x, y, z, OIL, 3.2, 6.5); }
  for (const p of find('sf_mast_fallen')) for (const s of [1, -1]) { const [x, y, z] = from(p, 2.28, 1.02, s * 0.92); halo(...from(p, 2.28, 1.03, s * 0.66), 0.7, 0.5); pool(x, z, 3.0, OIL, 0.55, next(), x, y, z); }
  { const [x, , z] = from(find('sf_mast_fallen')[0], 2.28, 1.02, 0); light(x + 1.1, 1.5, z, OIL, 3.4, 6.5); }
  for (const p of find('lantern_post')) { const [x, y, z] = from(p, 0.40, 2.17, 0); halo(x, y, z, 1.15, 0.8); const [gx, , gz] = from(p, 1.1, 0, 0); pool(gx, gz, 4.6, OIL, 0.62, next(), x, y, z); }
  // the ship: portholes over the duckboards, the rail lanterns, the ports of the great cabin, the lamps aloft
  for (const z of PORTS) { halo(SHIP_X + 3.78, 4.42, z, 1.1, 0.34); pool(SHIP_X + 6.3, z, 3.1, OIL, 0.30, next(), SHIP_X + 4.6, 4.3, z, 10); }
  for (const z of RAIL) halo(SHIP_X + 3.55, 6.13, z, 0.95, 0.5);
  for (const [x, y, z, s] of [[1.4, 7.2, -8.4, 3], [1.4, 7.2, -5.4, 3], [1.5, 7.03, 8.4, 3], [2.9, 5.1, -17.2, 2.2], [3.5, 5.3, -15.2, 2.2], [0, 4.9, -21.4, 4], [3.0, 4.34, 16.48, 1], [3.6, 4.4, 14.54, 1], [0.75, 6.25, 20.6, 1], [3.11, 6.31, -17.19, 1]]) halo(SHIP_X + x, y, z, s, 0.22);
  halo(SHIP_X - 1.58, 13.3, 12.2, 2.6, 0.62); halo(SHIP_X - 1.31, 11.3, -11.9, 2.6, 0.62);
  for (const z of [-9.5, 0.4, 9.8]) light(SHIP_X + 6.4, 4.7, z, OIL, 12, 12);
  // the camps' own light, for whoever is seen against it
  for (const k of [1, -1]) light(-0.5 * k, level.height(0, 29 * k) + 1.9, 28.6 * k, OIL, 9, 12);
  // somebody on the big berg has a fire going, and is not saying why
  { const b = find('sf_berg')[0]; halo(b.x - 9, b.y + 4.4, b.z + 5, 4.5, 0.5, FLAP); }

  // ---- a line of lanterns over the centre ----
  const LINE = [new THREE.Vector3(SHIP_X - 1.95, 9.2, 0), new THREE.Vector3(18.35, 7.9, 0)], onLine = k => new THREE.Vector3().lerpVectors(LINE[0], LINE[1], k).setY(LINE[0].y + (LINE[1].y - LINE[0].y) * k - 1.7 * 4 * k * (1 - k)), hung = [];
  { const parts = [], put = (g, h, ph, c, glow = 0) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = [], b = []; for (let i = 0; i < n; i++) { a.push(...c, glow); b.push(h.x, h.y, h.z, ph); } g.deleteAttribute('uv'); attrs(g, [['paint', a, 4], ['hang', b, 4]]); parts.push(g); };
    const O = new THREE.Vector3(), rope = []; for (let i = 0; i <= 24; i++) rope.push(onLine(i / 24)); put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope), 48, 0.028, 4), O, -1, [0.30, 0.21, 0.12]);
    const foot = level.height(18.35, 0) - 0.3; put(new THREE.CylinderGeometry(0.07, 0.12, 8.0 - foot + 0.15, 7).translate(18.35, (8.15 + foot) / 2, 0), O, -1, [0.26, 0.16, 0.085]); put(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 0.6, 1).translate(18.35, 8.17, 0), O, -1, [0.8, 0.86, 0.95]);
    for (const s of [1, -1]) put(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(18.35, 7.7, 0), new THREE.Vector3(19.0, level.height(19, 3.6 * s) - 0.1, 3.6 * s)), 1, 0.018, 4), O, -1, [0.30, 0.21, 0.12]);
    const lathe = (...p) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 9), IRON = [0.10, 0.075, 0.05];
    for (let i = 0; i < 6; i++) { const h = onLine(0.215 + i * 0.133), ph = i * 0.37 % 1; hung.push({ h, ph, sprite: halo(h.x, h.y - 0.95, h.z, 1.5, 0.75), len: 0.95 });
      put(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 4).translate(0, -0.31, 0), h, ph, [0.2, 0.15, 0.1]); put(lathe([0.0, -0.60], [0.05, -0.62], [0.13, -0.70], [0.21, -0.755], [0.20, -0.775], [0.0, -0.775]), h, ph, IRON); put(lathe([0.0, -0.585], [0.10, -0.625], [0.20, -0.725], [0.215, -0.745]), h, ph, [0.8, 0.86, 0.95]);
      put(lathe([0.11, -0.775], [0.155, -0.90], [0.155, -1.0], [0.11, -1.10]), h, ph, [1, 0.60, 0.22], 1.35); put(lathe([0.0, -1.10], [0.16, -1.10], [0.17, -1.15], [0.12, -1.19], [0.0, -1.19]), h, ph, IRON);
      for (let k = 0; k < 4; k++) put(new THREE.CylinderGeometry(0.010, 0.010, 0.34, 3).translate(Math.sin(k * PI / 2 + 0.4) * 0.165, -0.94, Math.cos(k * PI / 2 + 0.4) * 0.165), h, ph, IRON);
      if (h.x > -15) pool(h.x, 0, 5.2, OIL, 0.34, 10 + ph, h.x, h.y - 1, 0, 24, 1.2); }
    const g = mergeGeometries(parts); for (const o of parts) o.dispose(); mesh(g, mat(HANG_V, BOAT_F, { side: THREE.DoubleSide }), 'lantern-line'); }

  // ---- the breath, the star, the steamer's smoke (moved every frame) ----
  for (let i = 0; i < 9; i++) sprite(level.hole.x, 3.4, level.hole.z, 0.9, 2, (i + 0.5) / 9, 0, 0, [0.42, 0.50, 0.60]);
  const star = sprite(0, 1, 0, 1, 3, 0, 1, 0), plume = []; for (let i = 0; i < 14; i++) plume.push(sprite(0, 0, 0, 3.4, 1, i / 14, 0.022, 34, [0.075, 0.09, 0.125]));


  const groundGeo = attrs(new THREE.BufferGeometry(), [['position', G.position, 3], ['spot', G.spot, 3], ['tint', G.tint, 3]]); groundGeo.setIndex(G.index);
  mesh(groundGeo, mat(GROUND_V, GROUND_F, { ...blend(THREE), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), 'ground-light', 3);
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 2, 1, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(P.at), 4), what = new THREE.InstancedBufferAttribute(new Float32Array(P.what), 4); at.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('at', at); quad.setAttribute('what', what); quad.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(P.tint), 3)); quad.instanceCount = P.at.length / 4;
  mesh(quad, mat(SPRITE_V, SPRITE_F, { ...blend(THREE), side: THREE.DoubleSide }), 'sprites', 950);                // after the sky
  const ring = mesh(new THREE.PlaneGeometry(2, 2), mat(RING_V, RING_F, { ...blend(THREE), side: THREE.DoubleSide }), 'moon-ring', 940);

  // ---- flags ----
  const F = { position: [], uv: [], pole: [], dir: [], form: [], dyeA: [], dyeB: [], index: [] };
  function flag(pole, dir, form, a, b, cols, rows) { const base = F.uv.length / 2, d = new THREE.Vector3(...dir).normalize(); for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { F.position.push(0, 0, 0); F.uv.push(i / cols, j / rows); F.pole.push(...pole); F.dir.push(d.x, d.y, d.z); F.form.push(...form); F.dyeA.push(...a); F.dyeB.push(...b); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = base + j * (cols + 1) + i, r = q + cols + 1; F.index.push(q, r, q + 1, q + 1, r, r + 1); } }
  function pole(x, y, z, h) { const base = F.uv.length / 2; for (let j = 0; j < 2; j++) for (let i = 0; i <= 6; i++) { const a = i / 6 * PI * 2, r = j ? 0.03 : 0.05; F.position.push(Math.sin(a) * r, j * h, Math.cos(a) * r); F.uv.push(0, 0); F.pole.push(x, y, z); F.dir.push(1, 0, 0); F.form.push(1, 1, -1, 0); F.dyeA.push(0.28, 0.19, 0.11); F.dyeB.push(0, 0, 0); } for (let i = 0; i < 6; i++) { const q = base + i, r = q + 7; F.index.push(q, q + 1, r, q + 1, r + 1, r); } }
  const dye = hex => new THREE.Color(hex).toArray();
  for (const k of [1, -1]) { const t = TEAMS[k > 0 ? 1 : 0]; for (const [x, d] of [[-13.0, 28.4], [2.6, 29.6], [14.6, 28.2]]) { const y = level.height(x, d * k) - 0.2, h = 5.2; pole(x, y, d * k, h); flag([x, y + h - 0.85, d * k], [-1, 0, 0.22 * k], [2.7, 1.55, 1, next() * 0.9], dye(t.color), dye(t.accent), 22, 6); } }
  flag([SHIP_X - 5.72, 27.0, 12.7], [-0.45, 0, -0.9], [7.5, 0.75, 2, 5.3], [1, 1, 1], [1, 1, 1], 40, 2);              // the masthead: seed above 5 = leader's colours
  // between the masts, on the stay that is there already, first letter towards the bow
  { const X = [0.30, 0, 0], word = 'WE ARE FINE', kinds = 'WEARFIN'; for (let i = 0; i < word.length; i++) if (word[i] !== ' ') { const k = (i + 0.75) / (word.length + 0.9), code = kinds.indexOf(word[i]);
    flag([SHIP_X - 4.5, 21.36 - 2.6 * 4 * k * (1 - k) - 0.72, 12.3 - 23.8 * k], [-0.35, 0, -1], [1.55, 1.3, code === 2 ? 4 : 3, i * 0.31], [code, 0, 0], X, 10, 4); } }
  const flagGeo = attrs(new THREE.BufferGeometry(), [['position', F.position, 3], ['uv', F.uv, 2], ['pole', F.pole, 3], ['dir', F.dir, 3], ['form', F.form, 4], ['dyeA', F.dyeA, 3], ['dyeB', F.dyeB, 3]]); flagGeo.setIndex(F.index);
  mesh(flagGeo, mat(FLAG_V, FLAG_F, { side: THREE.DoubleSide }), 'flags');

  // ---- the hole and who lives under it ----
  const H = level.hole, waterY = 0.22, water = mesh(new THREE.CircleGeometry(2.9, 40).rotateX(-PI / 2), mat(WATER_V, WATER_F), 'water'); water.position.set(H.x, waterY, H.z); water.frustumCulled = true;
  const swimmer = mesh(swimmerGeometry(THREE), own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0 })), 'swimmer'); swimmer.castShadow = rank > 2; swimmer.receiveShadow = false; swimmer.frustumCulled = true; swimmer.rotation.order = 'YXZ';

  // ---- the steamer ----
  U.uSign.value = own(signTexture(THREE, "CAN'T STOP. SORRY")); const steamer = mesh(steamerGeometry(THREE), mat(BOAT_V, BOAT_F, { side: THREE.DoubleSide }), 'steamer'); steamer.frustumCulled = true;

  // ---- penguins: where each stands and what it does for a living ----
  const crew = [], add = (job, o) => crew.push({ job, seed: next(), s: 0.94 + next() * 0.16, x: 0, y: 0, z: 0, ry: 0, hop: 9, hops: 0, look: 0, ...o });
  for (const s of level.stands) add('fan', { ...s, side: s.side > 0 ? 1 : 0 });
  const nest = find('sf_mast_fallen')[0], [nx, ny, nz] = from(nest, 2.76, 1.70, 0); add('lookout', { x: nx, y: ny, z: nz, ry: 1.2, s: 1 });
  const crate = find('sf_crates').find(p => !far(p) && p.z < 0), [cx, cy, cz] = from(crate, 0, 1.93, 0); add('conductor', { x: cx, y: cy, z: cz, ry: PI / 2, s: 1.05 });
  for (const [z, ry] of [[2.7, 1.5], [3.5, 1.75], [-10.3, 1.4]]) add('deckhand', { x: SHIP_X + 3.16, y: 6.72, z, ry, s: 1 });
  const track = route(), FILE = 9; for (let i = 0; i < FILE; i++) add('walker', { place: -i * 0.92, s: i ? 0.95 + (i % 3) * 0.04 : 1.12 }); add('straggler', { place: -FILE * 0.92 - 5, s: 0.8, slide: 0 });
  const birds = kit.instanced('sf_penguin', crew.map(c => ({ x: c.x, y: c.y, z: c.z, ry: c.ry, s: c.s }))); await birds.ready; group.add(birds);
  for (const m of birds.children) { m.frustumCulled = false; m.castShadow = rank > 2; if (m.isInstancedMesh) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), C = new THREE.Vector3(), here = { x: 0, z: 0, a: 0 };
  const ease = (a, b, k) => a + (b - a) * k, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  let trimmed = false, clock = 0, marched = 14, gone = false, lastNews = { x: 0, z: 0, t: -99 }, party = [0, 0], bow = 0, lead = -1, starAt = 9, up = 12, upFor = 0, heading = -PI / 2, sail = 1.15; const leadTo = new THREE.Vector3().copy(U.uLead.value);
  const beat = 1.75;                                    // hops and swaying keep to the tune
  function bird(c, i, dt) {
    let { x, y, z, ry } = c, roll = 0, pitch = 0; c.hop += dt;
    if (c.job === 'fan') {
      const glad = party[c.side] > 0, sad = party[1 - c.side] > 0; if (glad && c.hop > 0.42 + c.seed * 0.25) c.hop = 0;
      roll = Math.sin(clock * beat * PI + (i % 2) * 0.2) * 0.085; if (sad) { pitch = 0.42; roll *= 0.2; }
      const to = clock - lastNews.t < 3.2 ? wrap(Math.atan2(lastNews.x - x, lastNews.z - z) - ry) : Math.sin(clock * 0.23 + c.seed * 30) * 0.35; c.look = ease(c.look, Math.max(-1.1, Math.min(1.1, to)), 1 - Math.exp(-dt * 7)); ry += c.look;
    } else if (c.job === 'lookout') {
      const to = clock - lastNews.t < 4 ? Math.atan2(lastNews.x - x, lastNews.z - z) : 1.2 + Math.sin(clock * 0.19) * 2.6; c.look += wrap(to - c.look) * (1 - Math.exp(-dt * 6)); ry = c.look; roll = Math.sin(clock * 1.3) * 0.03;
    } else if (c.job === 'conductor') { const w = clock * beat * PI; ry += Math.sin(w * 0.5) * 0.5; roll = Math.sin(w) * 0.22; pitch = bow > 0 ? 0.95 * sm(0, 0.4, bow) * sm(3, 2.4, bow) : Math.abs(Math.sin(w)) * 0.14; y += Math.max(0, Math.sin(w * 0.25)) ** 8 * 0.07; }
    else if (c.job === 'deckhand') { roll = Math.sin(clock * 1.1 + c.seed * 9) * 0.06; pitch = 0.10 + 0.10 * Math.sin(clock * 0.4 + c.seed * 20); const to = clock - lastNews.t < 3 ? wrap(Math.atan2(lastNews.x - x, lastNews.z - z) - ry) : 0; c.look = ease(c.look, Math.max(-1, Math.min(1, to)), 1 - Math.exp(-dt * 5)); ry += c.look; }
    else {
      let s = marched + c.place, step = s * 11;
      if (c.job === 'straggler') { c.slide = (c.slide + dt / 9) % 1; const k = c.slide, dash = sm(0.62, 0.80, k); s += -4.0 * k + 4.0 * dash; const flat = sm(0.60, 0.65, k) * sm(0.86, 0.80, k); pitch = flat * 1.45; y = flat * 0.17; step = s * 13; roll = Math.sin(step) * 0.17 * (1 - flat); }
      else { roll = Math.sin(step + i) * 0.14; y = Math.abs(Math.cos(step + i)) * 0.025; }
      track.at(s, here); x = here.x; z = here.z; ry = here.a; y += top(x, z) - 0.03;
    }
    if (c.hop < 0.36) { const t = c.hop / 0.36; y += Math.sin(t * PI) * (0.16 + 0.12 * c.seed); pitch -= Math.sin(t * PI) * 0.12; }
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(pitch, ry, roll)), C.setScalar(c.s)); for (const m of birds.children) m.setMatrixAt?.(i, M);
  }
  const news = (e, reach) => { lastNews = { x: e.x, z: e.z, t: clock, reach }; };

  const api = {
    group,
    update(dt, t, state) {
      if (gone) return; clock += dt; const storm = engine.fx.storm || 0, cam = engine.camera; U.uTime.value = clock % 3600; U.uGust.value = Math.min(1, 0.35 + 0.35 * Math.sin(clock * 0.37) * Math.sin(clock * 0.11) + storm);
      for (const s of lights) s.l.intensity = s.power * (0.94 + 0.07 * Math.sin(clock * 5.1 + s.seed) * Math.sin(clock * 2.3 + s.seed * 2));
      if (!trimmed && kit.app?.stage?.props) { trimmed = true; for (const m of kit.app.stage.props.children) if (/planks|rust|knit|paint|fur|leather/.test(m.name)) m.castShadow = false; }     // small or flat things: a shadow draw each, for nothing
      cam.getWorldDirection(V); ring.visible = storm < 0.6 && V.dot(moon) > 0.05;
      // whose colours are at the masthead
      const sc = state?.score, now = sc && sc[0] !== sc[1] ? (sc[0] > sc[1] ? 0 : 1) : -1; if (now !== lead) { lead = now; const c = new THREE.Color(lead < 0 ? 0xffb838 : TEAMS[lead].color); leadTo.set(c.r, c.g, c.b); } U.uLead.value.lerp(leadTo, 1 - Math.exp(-dt * 1.2));
      // penguins
      marched += dt * 0.62; for (let k = 0; k < 2; k++) party[k] = Math.max(0, party[k] - dt); bow = Math.max(0, bow - dt);
      for (let i = 0; i < crew.length; i++) bird(crew[i], i, dt); for (const m of birds.children) if (m.isInstancedMesh) m.instanceMatrix.needsUpdate = true;
      // the swimmer: under for a while, then up, a long look round, and down again
      up -= dt; if (up < 0) { if (upFor === 0) { upFor = 0.001; U.uPuff.value = 0; heading = -PI / 2 + Math.sin(clock * 7) * 0.5; } upFor += dt; if (upFor > 11) { upFor = 0; up = 16 + 9 * Math.abs(Math.sin(clock)); } }
      const rise = upFor ? sm(0, 1.5, upFor) * (1 - sm(9, 11, upFor)) : 0, bob = Math.sin(upFor * 1.5) * 0.07 * rise; swimmer.visible = rise > 0; U.uStir.value = Math.min(1, rise * 1.2) * (upFor < 9 ? 0.5 + 0.5 * Math.exp(-upFor) : 1);
      if (swimmer.visible) { const want = clock - lastNews.t < 4 ? Math.atan2(lastNews.x - H.x, lastNews.z - H.z) : -PI / 2 + Math.sin(upFor * 0.7) * 1.25; heading += wrap(want - heading) * (1 - Math.exp(-dt * 1.6)); swimmer.position.set(H.x, waterY - 3.7 * (1 - rise) + bob - 0.05, H.z); swimmer.rotation.set(0.06 * Math.sin(upFor * 0.9) + (1 - rise) * 0.12, heading, 0.05 * Math.sin(upFor * 0.63)); }
      if (upFor > 0.9 && U.uPuff.value < 1) U.uPuff.value = Math.min(1, U.uPuff.value + dt * 0.42);
      // the steamer, and its smoke
      sail += dt * 0.0125; const R = 168, sx = Math.sin(sail) * R, sz = Math.cos(sail) * R; steamer.visible = storm < 0.7; steamer.position.set(sx, -0.6, sz); steamer.rotation.y = sail + PI / 2; steamer.scale.setScalar(1.4);
      for (let i = 0; i < plume.length; i++) { const k = 3 - i % 3 * 9; at.setXYZ(plume[i], sx + Math.cos(sail) * k * 1.4, 28.5, sz - Math.sin(sail) * k * 1.4); }
      // the shooting star
      starAt -= dt; if (starAt < 0) { const k = -starAt / 0.9; U.uStar.value = Math.min(1, k); if (k >= 1) { starAt = 14 + 20 * Math.abs(Math.sin(clock * 3)); const a = clock * 2.4; at.setXYZ(star, Math.sin(a), 0.55 + 0.3 * Math.abs(Math.sin(clock)), Math.cos(a)); const b = a + 1.6; what.setZ(star, Math.sin(b)); what.setW(star, Math.cos(b)); what.needsUpdate = true; } } else U.uStar.value = 0;
      for (const o of hung) { const a = swing(o.ph, U.uTime.value, U.uGust.value); at.setXYZ(o.sprite, o.h.x, o.h.y - Math.cos(a) * o.len, o.h.z - Math.sin(a) * o.len); }
      at.needsUpdate = true;
    },
    event(e) {
      if (gone) return;
      if (e.type === 'hit') { news(e); for (const c of crew) if ((c.job === 'fan' && (c.seed * 7 % 1) < 0.6) || c.job === 'lookout' || c.job === 'deckhand') c.hop = -c.seed * 0.5; }
      else if (e.type === 'throw' && e.ball && clock - lastNews.t > 1.6) news(e.ball);
      else if (e.type === 'roundWon' || e.type === 'matchWon') { if (e.team === 0 || e.team === 1) party[e.team] = e.type === 'matchWon' ? 9 : 4.5; bow = 3; if (!upFor) up = Math.min(up, 0.6); }
    },
    dispose() { if (gone) return; gone = true; for (const o of mine) o.dispose(); for (const s of lights) s.l.dispose(); },
    debug: { crew, U, surface(k = 0) { up = -0.001; upFor = 0.001 + k; U.uPuff.value = k > 0.9 ? 0.3 : 0; }, set sail(v) { sail = v; }, set star(v) { starAt = v; }, lights },
  };
  api.update(0, 0, null); return api;
}
