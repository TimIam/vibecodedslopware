// Black Ice, everything the layout does not place: what glows, burns, smokes, drives, floats and swims.
// The still pieces (huts, pines, the far cabin) are props in js/shared/levels/black-ice.js, so that they share draw calls with the cover.
//
//   lamps      nine real lights at most; every other lamp is a soft disc painted on the snow (ground) and a halo (sprites)
//   ground     one mesh, laid on the snow: pools of light, the light that falls through the windows, and what is under the ice
//   sprites    one mesh of quads that face the camera: halos, flames, embers, chimney smoke, eyes in the trees
//   resurfacer drives its lap round the arena for ever, with a snowman at the wheel
//   balloons   two, far out over the forest. One of them is fishing
//   snowmen    three who stand on the shore. They only ever move while nobody is looking
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atmo, ATMO_FN } from '../render/sky-fog.js';

const AMBER = [1, 0.46, 0.13], FIRE = [1, 0.36, 0.07], LAMP = [1, 0.60, 0.24], RED = [1, 0.06, 0.02], TAIL = [1, 0.42, 0.04];
const LAP_OUT = 15;                                  // metres from the playing edge to the resurfacer's line; the layout has the same number

// Colours here are light, added to what is there (alpha 0), or something in the way (alpha above 0): premultiplied.
const blend = THREE => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
const NOISE = /* glsl */`
float h1(float n){ return fract(sin(n) * 43758.5453); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
float seen(vec3 rel){ vec2 t = skSeen(rel, cameraPosition.y); return t.x * t.y; }`;

// ---------------------------------------------------------------- light on the ground, and things under the ice
const GROUND_V = /* glsl */`attribute vec4 spot; attribute vec3 tint; varying vec4 vSpot; varying vec3 vTint, vW;
void main(){ vSpot = spot; vTint = tint; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const GROUND_F = /* glsl */`precision highp float; varying vec4 vSpot; varying vec3 vTint, vW;
uniform vec4 uAtmo[7], uFish; uniform vec3 uRoom; uniform float uTime, uSwim, uBlink; uniform sampler2D uMask;
${ATMO_FN}${NOISE}
// A pike longer than the truck. u: nose at .5, tail at -.5; v: across
vec4 fish(vec2 p){
  vec2 q = (p - uFish.xy) / 6.8; float u = dot(q, uFish.zw), v = q.x * uFish.w - q.y * uFish.z;
  if (abs(u) > .75 || abs(v) > .4) return vec4(0.);
  v += (.010 + .13 * pow(max(.5 - u, 0.), 2.)) * sin(u * 6.5 + uSwim);
  float t = clamp((u + .40) / .90, 0., 1.), w = .215 * pow(t, .72) * pow(1. - t, .42), a = abs(v), soft = .016;
  float s = smoothstep(soft, -soft, a - w) * step(-.41, u) * step(u, .51);
  float f = -.33 - u; s = max(s, smoothstep(soft, -soft, a - f * .80) * smoothstep(-soft, soft, f) * smoothstep(-.015, .015, u + .54 - a * .55));       // tail
  vec2 g = vec2(u - .13 + (a - w) * 1.1, a - w); s = max(s, smoothstep(soft, -soft, abs(g.x) - .040 * (1. - g.y / .12)) * step(-.03, g.y) * step(g.y, .12));   // front fins
  g = vec2(u + .17 + (a - w) * 1.2, a - w); s = max(s, smoothstep(soft, -soft, abs(g.x) - .030 * (1. - g.y / .08)) * step(-.03, g.y) * step(g.y, .08));
  float dots = pow(.5 + .5 * cos(u * 95.), 6.) * exp(-pow((a - w * .55) / .0085, 2.)) * smoothstep(-.36, -.1, u) * smoothstep(.36, .25, u) * (.5 + .5 * sin(u * 14. + uTime * 2.));
  float eye = exp(-(pow(u - .385, 2.) + pow(a - .040, 2.)) * 9000.);
  return vec4(vec3(.10, 1., .58) * dots * .85 + vec3(1., .85, .30) * eye * 1.4, s);
}
void main(){
  float kind = floor(vSpot.z + .5), seed = vSpot.w; vec3 rel = vW - cameraPosition; vec4 o = vec4(0.);
  if (kind < .5) {                                                          // a pool: seed > 0 flickers like a fire, seed < 0 blinks
    float r = length(vSpot.xy), f = max(0., 1. - r); f = f * f * (.35 + .65 * f) + .10 * f;
    float k = seed > .001 ? .78 + .34 * n2(vec2(uTime * 5.3, seed * 17.)) : seed < -.001 ? uBlink : 1.;
    o.rgb = vTint * f * k;
  } else if (kind < 1.5) {                                                  // a window: x across, y away from the wall
    float y = vSpot.y, x = vSpot.x, b = .03 + .16 * y;
    float pane = smoothstep(1. + b, 1. - b, abs(x)) * smoothstep(0., .10, y) * smoothstep(1., .45, y);
    float bars = 1. - .60 * smoothstep(.09 + b * .7, .02, abs(x)) - .60 * smoothstep(.08 + b * .5, .015, abs(y - .42));
    // now and then somebody indoors walks past the glass
    float w = fract(uTime * .021 + seed) * 9. - 1.6, body = smoothstep(.42, .2, abs(x - w)) * .8;
    o.rgb = vTint * pane * bars * (1. - body);
  } else if (kind > 2.5) {                                                  // hoarfrost on a wall: x along, y up, in metres. Players in blue stand out against it
    vec2 p = vSpot.xy + seed * 7.; float n = n2(p * 1.3) * .5 + n2(p * 3.7) * .3 + n2(p * 11.) * .2, fine = mix(n2(p * 34.) * .6 + n2(p * 71.) * .4, .5, smoothstep(.006, .022, fwidth(p.x) + fwidth(p.y)));
    float a = smoothstep(.22, .62, n + (fine - .5) * .16) * smoothstep(3.42, 3.0, abs(vSpot.x)) * smoothstep(1.86, 1.62, vSpot.y) * .80;
    o = vec4(vTint * (.80 + .35 * fine) * a, a);
  } else {
    vec3 V = normalize(rel); vec2 p = vW.xz; float mask = smoothstep(.55, .95, texture2D(uMask, (p + vec2(17., 13.5)) / vec2(34., 27.)).r);
    if (mask < .01) discard;
    vec3 r = refract(V, vec3(0., 1., 0.), .763); p += r.xz / max(-r.y, .3) * .55;            // it is half a metre down, and ice bends light
    // the truck's headlamps are still on
    vec2 q = p - vec2(-2.1, 0.); float side = abs(q.y), along = -q.x, ang = abs(side - .75 - along * .16) / (along * .42 + .55);
    float lit = smoothstep(1., .1, ang) * exp(-max(along, 0.) * .30) * smoothstep(-.9, .5, along) + .55 * exp(-dot(vec2(q.x * .8, side - 1.), vec2(q.x * .8, side - 1.)) * 1.4);
    lit *= .84 + .16 * n2(vec2(uTime * .7, 3.)) ; lit *= 1. - .85 * step(.965, h1(floor(uTime * 9.))) * step(.72, n2(vec2(uTime * .11, 9.)));
    float murk = .72 + .5 * n2(p * .9 + vec2(uTime * .12, uTime * .05));
    vec3 water = mix(vec3(1., .86, .42), vec3(.16, .92, .60), smoothstep(-.5, 4.5, along + side * .5)) * lit * murk * .62;
    vec4 f = fish(p); float edge = .22 + .78 * f.a * (1. - f.a) * 4.;
    o = vec4(water * (1. - f.a * .93) + f.rgb + vec3(.02, .16, .13) * edge * f.a * .5, f.a * .80) * mask;
  }
  o *= seen(rel); gl_FragColor = o;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- quads that face the camera
// at: place, size.  what: kind, seed, and two numbers of its own
const SPRITE_V = /* glsl */`attribute vec4 at, what; attribute vec3 tint; varying vec2 vQ; varying vec4 vWhat; varying vec3 vTint; varying float vLife, vFade; uniform float uTime, uBlink; uniform vec4 uAtmo[7]; uniform vec2 uWind;
${ATMO_FN}${NOISE}
void main(){
  vec3 p = at.xyz; vec2 s = vec2(at.w), q = position.xy; float kind = what.x, seed = what.y; vLife = 0.;
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (kind > .5 && kind < 1.5) { U = vec3(0., 1., 0.); R = normalize(vec3(R.x, 0., R.z)); s *= vec2(.62, 1.); p.y += at.w * .82; }                              // flame: stands upright
  else if (kind > 1.5 && kind < 2.5) {                                                                                                          // ember: flies up, drifts off, dies
    float n = uTime * what.z + seed; vLife = fract(n); float e = h1(floor(n) + seed * 91.); p += vec3(sin(vLife * 9. + seed * 40.) * .16 + uWind.x * vLife * vLife * .5, vLife * (1.5 + e * 1.4), cos(vLife * 7. + seed * 23.) * .16 + uWind.y * vLife * vLife * .5);
    p.xz += (vec2(h1(e + 3.), h1(e + 7.)) - .5) * .36; s *= 1. - vLife * .6; s = max(s, vec2(length(p - cameraPosition) * .0011)); }
  else if (kind > 2.5 && kind < 3.5) {                                                                                                          // smoke: climbs, leans with the wind, spreads
    vLife = fract(uTime * what.z + seed); float k = vLife * what.w; vec2 lean = uWind / max(length(uWind), .5) * k * (.10 + .45 * vLife); p += vec3(lean.x + sin(k * .9 - uTime * .5) * .05 * k, k, lean.y + cos(k * .7 - uTime * .4) * .05 * k); s *= .55 + vLife * 3.2;
    float a = seed * 40. + uTime * .12; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; }
  vQ = position.xy; vWhat = what; vTint = tint; p += (R * q.x * s.x + U * q.y * s.y);
  if (kind < .5) { vec3 v = cameraPosition - p; p += normalize(v) * min(at.w * .35, length(v) * .5); }                                           // a halo hangs just in front of its lamp
  vec3 rel = p - cameraPosition; vec2 t = skSeen(rel, cameraPosition.y); vFade = kind < 2.5 ? sqrt(t.x * t.y) : t.x * t.y; vFade *= smoothstep(.15, .9, length(rel));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const SPRITE_F = /* glsl */`precision highp float; varying vec2 vQ; varying vec4 vWhat; varying vec3 vTint; varying float vLife, vFade; uniform float uTime, uBlink;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
void main(){
  float kind = vWhat.x, seed = vWhat.y, r = length(vQ); vec4 o = vec4(0.);
  if (kind < .5) { float f = max(0., 1. - r); f = f * f * f * .8 + exp(-r * r * 60.) * .5; float k = vWhat.z > .5 ? uBlink : vWhat.w > 0. ? 1. - vWhat.w + 2. * vWhat.w * n2(vec2(uTime * 6., seed * 9.)) : 1.; o.rgb = vTint * f * k * smoothstep(1., .8, r); }
  else if (kind < 1.5) {
    float y = vQ.y * .5 + .5, t = uTime * 1.9 + seed * 13., x = vQ.x + (n2(vec2(y * 2.2 - t * 1.3, seed * 7.)) - .5) * 1.1 * y;
    float n = n2(vec2(x * 2.6 + seed * 5., y * 2.3 - t * 1.7)) * .65 + n2(vec2(x * 5.5, y * 4.6 - t * 2.9)) * .35;
    float body = 1. - abs(x) / (.80 * pow(1. - y, .55) * smoothstep(-.12, .16, y) + .02), f = clamp(body + (n - .52) * 1.7 - y * .35, 0., 1.);
    o.rgb = mix(vec3(1.5, .16, .02), vec3(3.4, 1.9, .55), smoothstep(.12, .75, f)) * smoothstep(.02, .4, f) * 1.15; o.a = smoothstep(.1, .5, f) * .35;
  }
  else if (kind < 2.5) { o.rgb = vTint * smoothstep(1., .2, r) * (1. - vLife * vLife) * 3.4 * (.7 + .3 * sin(uTime * 31. + seed * 60.)); }
  else if (kind < 3.5) { float n = n2(vQ * 1.7 + seed * 20. + uTime * .05) * .6 + n2(vQ * 3.7 - uTime * .08) * .4; float a = smoothstep(1., .15, r + (n - .5) * .8) * smoothstep(0., .10, vLife) * pow(1. - vLife, 1.3) * .42; o = vec4(mix(vTint, vec3(.62, .25, .08), exp(-vLife * 16.) * .7) * a, a); }
  else {                                                                    // two eyes. They blink. Mostly they are shut
    float open = smoothstep(.62, .66, n2(vec2(uTime * .10 + seed * 57., seed * 11.))) * step(.055, fract(uTime * .23 + seed * 5.)); vec2 e = vec2(abs(vQ.x) - .46, vQ.y * 1.7); float d = length(e);
    o.rgb = vTint * open * (smoothstep(.30, .16, d) * 1.6 * smoothstep(.03, .09, abs(e.x)) + .22 * max(0., 1. - d * 1.6)); }
  o *= vFade; gl_FragColor = o;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- balloons
const SKY_V = /* glsl */`attribute vec4 paint; attribute vec2 part; varying vec3 vC, vN, vRel; varying vec4 vPart; varying vec3 vL; uniform vec4 uAt[2]; uniform float uTime, uBurn;
void main(){ vec4 a = part.x < .5 ? uAt[0] : uAt[1]; float c = cos(a.w), s = sin(a.w); mat2 m = mat2(c, -s, s, c); vec3 p = position, n = normal; p.xz = m * p.xz; n.xz = m * n.xz;
  float f = part.x < .5 ? uTime * .9 : uTime * .7 + 2.; float burn = max(smoothstep(.70, .97, sin(f * .43) * .6 + sin(f * .19 + 1.) * .5), uBurn);
  vC = paint.rgb; vL = position; vN = n; vPart = vec4(paint.a, part.y, burn * (.86 + .14 * sin(uTime * 23.)), part.x); vRel = p + a.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p + a.xyz, 1.); }`;
// paint.a: how much of the burner's light comes through here (2 and more: a lamp)
const SKY_F = /* glsl */`precision highp float; varying vec3 vC, vN, vRel; varying vec4 vPart; varying vec3 vL; uniform vec4 uAtmo[7]; ${ATMO_FN}
float band(float x, float w){ float e = fwidth(x) + 1e-4; return smoothstep(-e, e, w - abs(x)); }
void main(){ vec3 N = normalize(vN), V = normalize(-vRel); float face = abs(dot(N, V)), up = N.y * .5 + .5; vec3 dye = vC; float thru = vPart.x, seam = 0.;
  if (vPart.y > .5 && vPart.y < 1.5) {                                       // sixteen gores, a zigzag belt, a dark crown
    float g = atan(vL.x, vL.z) / 6.2831853 * 16., f = abs(fract(g) - .5) * 2., odd = mod(floor(g), 2.);
    dye = mix(vec3(.96, .62, .30), vec3(.74, .07, .06), odd); float zig = vL.y - 11.6 - (f - .5) * 1.7;
    dye = mix(dye, vec3(.05, .22, .30), band(zig, 1.5)); dye = mix(dye, vec3(1., .80, .42), band(zig, .55)); dye = mix(dye, vec3(.05, .22, .30), smoothstep(17.1, 17.2, vL.y)); dye = mix(dye, vec3(1., .72, .32), band(vL.y - 17.6, .22));
    seam = band(1. - f, .05) + band(fract(vL.y * .45) - .5, .02); thru *= 1. - .45 * seam;
  } else if (vPart.y > 1.5) {                                                // the fish: scales, stripes, a worried eye
    float v = (vL.y - 11.) / 5.; vec2 q = vec2(vL.x * .95, vL.y * 1.25); q.x += mod(floor(q.y), 2.) * .5; vec2 k = fract(q) - vec2(.5, .15); float sc = smoothstep(.52, .40, length(k));
    dye = mix(vec3(.03, .30, .34), vec3(.10, .62, .58), sc); dye = mix(dye, vec3(1., .80, .48), smoothstep(-.12, -.34, v)); dye = mix(dye, vec3(.92, .25, .06), smoothstep(.35, .5, sin(vL.x * 1.2 + v * 1.6)) * smoothstep(-.4, -.1, v) * step(vL.x, 4.6)); dye *= .82 + .18 * sc;
    dye = mix(dye, vec3(.95, .34, .10), smoothstep(5.0, 5.1, vL.x) * .55); dye = mix(dye, vec3(.34, .06, .04), band(vL.x - 5.1 + (v * v) * .9, .16));
    float eye = length(vL.xy - vec2(7.0, 12.4)); dye = mix(dye, vec3(1., .98, .88), smoothstep(1.02, .96, eye)); dye = mix(dye, vec3(.01, .02, .03), smoothstep(.55, .49, length(vL.xy - vec2(7.2, 12.15)))); dye = mix(dye, vec3(.10, .02, .02), band(vL.y - 10.2 + (vL.x - 8.) * .35, .13) * step(7.4, vL.x));
  }
  vec3 c = dye * mix(vec3(.030, .052, .085), vec3(.06, .20, .19), up) * 1.4 + vec3(.05, .30, .24) * pow(1. - face, 3.) * .35 * step(vPart.x, 1.5);
  c += vPart.x > 1.5 ? dye * vPart.x * (.8 + .6 * vPart.z) : dye * vec3(1., .60, .30) * thru * (.40 + 1.0 * vPart.z) * (.30 + .70 * face);
  gl_FragColor = vec4(skFog(c, vRel, cameraPosition.y), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function balloonGeometry(THREE) {
  const parts = [], sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const add = (g, which, colour, skin = 0) => {                    // colour(x, y, z) -> [r, g, b, light through]
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.computeVertexNormals(); const p = g.attributes.position, n = p.count, paint = new Float32Array(n * 4), part = new Float32Array(n * 2);
    for (let t = 0; t < n; t += 3) { const x = (p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3, y = (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3, z = (p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2)) / 3;
      const flat = colour(x, y, z); for (let k = 0; k < 3; k++) { const own = colour(p.getX(t + k), p.getY(t + k), p.getZ(t + k)); paint.set([flat[0], flat[1], flat[2], own[3]], (t + k) * 4); part[(t + k) * 2] = which; part[(t + k) * 2 + 1] = skin; } }
    g.setAttribute('paint', new THREE.BufferAttribute(paint, 4)); g.setAttribute('part', new THREE.BufferAttribute(part, 2)); parts.push(g); return g;
  };
  // smooth normals for round things, put back after toNonIndexed
  const round = (g, centre) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = centre(p.getX(i), p.getY(i), p.getZ(i)), l = Math.hypot(...v) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } };
  const basket = (which, y) => {
    add(new THREE.BoxGeometry(1.7, 1.2, 1.7, 1, 1, 1).translate(0, y + 0.6, 0), which, () => [0.42, 0.24, 0.12, 0.55]);
    add(new THREE.BoxGeometry(1.9, 0.18, 1.9).translate(0, y + 1.22, 0), which, () => [0.6, 0.16, 0.08, 0.9]);
    add(new THREE.SphereGeometry(0.30, 8, 6).translate(0.35, y + 1.72, 0.1), which, () => [0.85, 0.9, 1, 0.8]); add(new THREE.ConeGeometry(0.27, 0.5, 8).translate(0.35, y + 2.15, 0.1), which, () => [0.9, 0.2, 0.1, 0.8]);   // somebody in a hat
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { const g = new THREE.CylinderGeometry(0.035, 0.035, 3.0, 4).translate(x, y + 2.7, z); add(g, which, () => [0.3, 0.25, 0.2, 0.5]); }
    add(new THREE.OctahedronGeometry(0.42, 1).scale(0.7, 1.6, 0.7).translate(0, y + 3.7, 0), which, () => [1, 0.62, 0.25, 3.2]);
  };
  // the round one: sixteen gores, a zigzag belt
  const prof = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = t * Math.PI * 0.93; prof.push(new THREE.Vector2(Math.max(0.001, Math.sin(Math.PI - a) * 6.6 * (1 - 0.16 * sm(0.45, 0, 1 - t))), 0)); prof[i].y = 11.6 - Math.cos(a) * 6.6 * (a > Math.PI / 2 ? 1.28 : 1); }
  for (const p of prof) p.y = 23.2 - p.y;                 // the mouth at the bottom
  prof.reverse();
  round(add(new THREE.LatheGeometry(prof, 48), 0, (x, y) => [1, 1, 1, 0.30 + 0.95 * Math.exp(-Math.pow(((y - 3) / 16 - 0.18) * 2.0, 2))], 1), (x, y, z) => [x, (y - 11.6) * 0.8, z]);
  basket(0, 0);
  add(new THREE.CylinderGeometry(0.03, 0.03, 30, 4).translate(0.95, -14, 0.9), 0, () => [0.7, 0.8, 0.9, 0.35]);       // the line, with a light on the lure
  add(new THREE.OctahedronGeometry(0.36, 1).translate(0.95, -29, 0.9), 0, () => [0.35, 1, 0.7, 2.6]);
  // the fish: swims to the side, nose along +x
  const body = new THREE.SphereGeometry(1, 40, 24), q = body.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), t = (x + 1) / 2, fat = 0.30 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.72))), 0.8); q.setXYZ(i, x * 9.6, 11 + q.getY(i) * 5.0 * fat - 0.6 * (1 - t), q.getZ(i) * 3.7 * fat); }
  round(add(body, 1, (x, y) => [1, 1, 1, 0.30 + 0.85 * Math.exp(-Math.pow(x / 6.2, 2) - Math.pow(((y - 11) / 5 + 0.35) * 1.1, 2))], 2), (x, y, z) => [x * 0.22, (y - 11) * 0.8, z * 1.4]);
  const fin = (pts, z0, z1, c) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); add(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.35, bevelSegments: 2 }).translate(0, 0, -0.25), 1, () => c); };
  fin([[-8.3, 10.7], [-13.4, 15.6], [-12.0, 10.9], [-13.6, 6.0], [-8.3, 10.1]], 0, 0, [0.95, 0.34, 0.10, 0.42]); fin([[3.4, 15.4], [-0.6, 18.4], [-4.4, 17.2], [-5.0, 14.0]], 0, 0, [0.95, 0.34, 0.10, 0.5]);
  for (const s of [-1, 1]) { const g = new THREE.ConeGeometry(1.5, 3.8, 5).scale(1, 1, 0.25).rotateX(s * 2.2).rotateY(s * -0.5).translate(2.4, 9.6, s * 3.9); add(g, 1, () => [0.95, 0.34, 0.10, 0.6]); }
  basket(1, 0); 
  const g = mergeGeometries(parts); for (const p of parts) p.dispose(); g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------- the ice resurfacer
function resurfacer(THREE, dress) {
  const by = {}, C = c => new THREE.Color(c), v = new THREE.Vector3();
  const add = (mat, g, colour, dark = 0.55) => {          // darker towards the ground, where the slush lives
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = C(colour), a = new Float32Array(p.count * 3); g.computeBoundingBox(); const lo = g.boundingBox.min.y, h = Math.max(0.01, g.boundingBox.max.y - lo);
    for (let i = 0; i < p.count; i++) { const k = dark + (1 - dark) * Math.min(1, 0.25 + (p.getY(i) - lo) / h); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * (k * 0.9 + 0.1); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (by[mat] ||= []).push(g); };
  // a box with rounded edges; a profile in (z, y) pushed out to width w
  const slab = (pts, w, b = 0.05) => { const s = new THREE.Shape(pts.map(([z, y]) => v.set(-z, y, 0) && new THREE.Vector2(-z, y))); return new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -w / 2 + b).rotateY(Math.PI / 2); };
  const box = (x, y, z, w, h, d, b = 0.04) => slab([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, h / 2], [-d / 2, h / 2]], w, Math.min(b, h / 3, d / 3)).translate(x, y, z);
  const drum = (x, y, z, r, w, n = 22) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2).translate(x, y, z);
  const CREAM = '#efe3c8', REDP = '#c23a24', TEAL = '#1f7f86', DARK = '#2b2f36';
  // front is +Z
  add('srf_paint', slab([[-1.75, 0.42], [1.55, 0.42], [1.75, 0.62], [1.75, 1.02], [-1.75, 1.02]], 1.86, 0.08), CREAM);
  add('srf_paint', slab([[-1.80, 0.70], [1.80, 0.70], [1.80, 0.84], [-1.80, 0.84]], 1.92, 0.04), REDP);
  add('srf_paint', slab([[-0.35, 1.0], [1.45, 1.0], [2.05, 1.95], [1.85, 2.10], [0.10, 2.10], [-0.35, 1.7]], 1.74, 0.09), TEAL);          // the hopper that eats the snow
  add('srf_paint', slab([[-0.30, 1.52], [1.72, 1.52], [1.80, 1.66], [-0.30, 1.66]], 1.80, 0.04), CREAM);
  add('srf_metal', slab([[1.62, 1.70], [2.12, 2.02], [2.04, 2.12], [1.56, 1.80]], 1.66, 0.02), '#aab2ba');
  add('srf_paint', slab([[-1.78, 1.0], [-1.40, 1.0], [-1.34, 1.42], [-1.78, 1.50]], 1.50, 0.06), CREAM);                                    // the driver's back rest
  add('srf_rubber', box(0, 1.08, -1.05, 0.62, 0.14, 0.60, 0.05), '#33262a');
  add('srf_metal', new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8).rotateX(0.5).translate(0, 1.40, -0.44), '#8c949c'); add('srf_rubber', new THREE.TorusGeometry(0.21, 0.032, 8, 20).rotateX(0.5 - Math.PI / 2 + 0.2).translate(0, 1.68, -0.58), DARK);
  for (const x of [-0.86, 0.86]) for (const z of [-1.08, 1.02]) { add('srf_rubber', drum(x, 0.40, z, 0.40, 0.30), '#26282c', 0.8); add('srf_paint', drum(x * 1.165, 0.40, z, 0.22, 0.06), REDP, 0.8); add('srf_metal', drum(x * 1.20, 0.40, z, 0.08, 0.06, 10), '#c9ced2', 0.9);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; add('srf_metal', new THREE.ConeGeometry(0.018, 0.04, 5).rotateX(a + Math.PI / 2 - Math.PI / 2).translate(x, 0.40 + Math.cos(a) * 0.41, z + Math.sin(a) * 0.41), '#dfe5ea', 1); } }
  add('srf_metal', slab([[-2.65, 0.10], [-1.95, 0.10], [-1.95, 0.46], [-2.50, 0.52], [-2.65, 0.36]], 2.10, 0.05), '#8f979e');               // the conditioner, and the wet towel it drags
  add('srf_rubber', slab([[-2.95, 0.035], [-2.60, 0.035], [-2.60, 0.16], [-2.95, 0.06]], 2.0, 0.012), '#3b4149'); for (const x of [-0.7, 0.7]) add('srf_metal', box(x, 0.62, -2.0, 0.08, 0.10, 0.75, 0.03), '#6d757d');
  for (const x of [-0.93, 0.93]) { add('srf_paint', new THREE.CylinderGeometry(0.02, 0.02, 0.95, 6).translate(x * 0.86, 1.90, -1.66), REDP); }
  add('srf_paint', new THREE.CylinderGeometry(0.035, 0.035, 1.25, 8).translate(0.66, 2.05, -1.62), DARK); add('srf_paint', new THREE.CylinderGeometry(0.11, 0.13, 0.06, 14).translate(0.66, 2.68, -1.62), DARK);
  add('srf_paint', box(0, 0.62, 1.84, 1.98, 0.20, 0.16, 0.05), DARK);
  for (const x of [-0.62, 0.62]) { add('srf_paint', new THREE.CylinderGeometry(0.15, 0.13, 0.16, 18).rotateX(Math.PI / 2).translate(x, 0.92, 1.80), DARK); add('glow_ffe6b0', new THREE.CylinderGeometry(0.12, 0.12, 0.03, 18).rotateX(Math.PI / 2).translate(x, 0.92, 1.89), '#ffffff', 1); }
  add('glow_ff6a10', new THREE.SphereGeometry(0.10, 12, 8).scale(1, 1.15, 1).translate(0.66, 2.78, -1.62), '#ffffff', 1);
  // what it picked up so far
  const heap = new THREE.SphereGeometry(1, 26, 14); const q = heap.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), n = 1 + 0.08 * Math.sin(x * 7 + z * 5) + 0.06 * Math.sin(z * 11 - x * 4); q.setXYZ(i, x * 0.80 * n, 2.02 + y * 0.34 * n, 0.85 + z * 0.86 * n); } heap.computeVertexNormals();
  add('srf_snow', heap, '#ffffff', 0.9); add('srf_snow', box(0, 1.03, 1.60, 1.4, 0.07, 0.24, 0.03), '#ffffff', 1);
  const g = new THREE.Group(); g.name = 'resurfacer';
  for (const k in by) { const geo = mergeGeometries(by[k]); for (const p of by[k]) p.dispose(); const m = new THREE.Mesh(geo, Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true }), { name: k })); m.name = k; g.add(m); }
  dress?.(g);
  // a sign on both sides and on the back
  const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d'); x.fillStyle = '#efe3c8'; x.fillRect(0, 0, 512, 112); x.strokeStyle = '#c23a24'; x.lineWidth = 9; x.strokeRect(9, 9, 494, 94);
  x.fillStyle = '#c23a24'; x.font = '900 50px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ICE TO MEET YOU', 256, 59, 460);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const at = (w, h, ry, px, py, pz) => new THREE.PlaneGeometry(w, h).rotateY(ry).translate(px, py, pz);
  const signs = [at(1.44, 0.315, Math.PI / 2, 0.905, 1.27, 0.55), at(1.44, 0.315, -Math.PI / 2, -0.905, 1.27, 0.55), at(1.40, 0.306, Math.PI, 0, 1.24, -1.80)], m = new THREE.Mesh(mergeGeometries(signs), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); for (const p of signs) p.dispose(); m.name = 'sign'; g.add(m);
  return g;
}

// The lap: straight along the four sides, a quarter circle at each corner, `out` metres from the playing edge.
function lap(size, out) {
  const w = size.w, l = size.l, arc = Math.PI / 2 * out, total = 2 * (w + l) + 4 * arc;
  const legs = [[w / 2 + out, -l / 2, 0, l], [w / 2, l / 2, 0, arc], [w / 2, l / 2 + out, 1, w], [-w / 2, l / 2, 1, arc], [-w / 2 - out, l / 2, 2, l], [-w / 2, -l / 2, 2, arc], [-w / 2, -l / 2 - out, 3, w], [w / 2, -l / 2, 3, arc]];
  return { total, at(s, o) {
    s = ((s % total) + total) % total; let i = 0; while (s > legs[i][3]) s -= legs[i++][3];
    const [x, z, turn] = legs[i], a0 = -turn * Math.PI / 2;                    // heading: 0 = +z, then -x, -z, +x
    if (i % 2 === 0) { o.x = x + Math.sin(a0) * s; o.z = z + Math.cos(a0) * s; o.a = a0; }
    else { const a = a0 - s / out; o.x = x + Math.cos(a) * out; o.z = z - Math.sin(a) * out; o.a = a; }
    return o; } };
}

export async function build(engine, level, kit) {
  const { THREE } = kit, group = new THREE.Group(); group.name = 'black-ice';
  const mine = [], own = o => { mine.push(o); return o; }, snow = kit.app?.stage?.snow, wind = level.wind || { x: 1, z: 0 };
  const top = (x, z) => snow?.heightAt?.(x, z) ?? level.height(x, z), find = m => level.props.filter(p => p.m === m), many = engine.preset?.level ?? 2;
  // a point given in a prop's own space -> the world
  const from = (p, x, y, z) => { const s = p.s || 1, c = Math.cos(p.ry), n = Math.sin(p.ry); return [p.x + (x * c + z * n) * s, p.y + y * s, p.z + (z * c - x * n) * s]; };

  // ---- ground glows ----
  const G = { position: [], spot: [], tint: [], index: [] };
  function patch(cols, rows, at) {                        // at(u, v) with u, v in 0..1 -> [x, z, spot x, spot y, kind, seed, colour]
    const base = G.position.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const [x, z, a, b, k, s, c, lift = 0.03] = at(i / cols, j / rows); G.position.push(x, top(x, z) + lift, z); G.spot.push(a, b, k, s); G.tint.push(...c); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = base + j * (cols + 1) + i, b = a + cols + 1; G.index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const pool = (x, z, r, c, k, seed = 0) => patch(12, 12, (u, v) => [x + (u * 2 - 1) * r, z + (v * 2 - 1) * r, u * 2 - 1, v * 2 - 1, 0, seed, c.map(q => q * k)]);
  // light through a window: (x, z) the middle of the glass in the prop's space, facing (nx, nz)
  const window_ = (p, x, z, nx, nz, half, reach, k, seed) => patch(8, 9, (u, v) => { const a = (u * 2 - 1) * 1.35, d = 0.10 + v * reach, w = half * (1 + v * 0.9), [wx, , wz] = from(p, x + nx * d + nz * a * w, 0, z + nz * d - nx * a * w); return [wx, wz, a, v, 1, seed, AMBER.map(q => q * k), 0.035]; });

  // ---- sprites ----
  const P = { at: [], what: [], tint: [] };
  const sprite = (x, y, z, size, kind, seed, a = 0, b = 0, c = [1, 1, 1], k = 1) => { P.at.push(x, y, z, size); P.what.push(kind, seed, a, b); P.tint.push(c[0] * k, c[1] * k, c[2] * k); return P.at.length / 4 - 1; };
  const smoke = (x, y, z, size, high, n, rate) => { for (let i = 0; i < n; i++) sprite(x, y, z, size, 3, (i + 0.37) / n, rate, high, [0.30, 0.43, 0.48]); };

  // ---- real lights ----
  const lights = [], light = (x, y, z, c, power, reach, how, seed) => { const l = new THREE.PointLight(new THREE.Color(...c), power, reach, 2); l.position.set(x, y, z); group.add(l); lights.push({ l, power, how, seed }); return l; };

  // what smokes goes first: glows are drawn over it
  let n = 0; const stacks = { bi_shack_red: [0.78, 3.29, -0.30], bi_shack_blue: [0.76, 3.19, -0.36] };
  for (const m in stacks) for (const p of find(m)) smoke(...from(p, ...stacks[m]), 0.28, 4.8, p.c ? 14 : 9, 0.07);
  for (const p of find('bi_cabin_far')) smoke(...from(p, -3.30, 7.5, -2.08), 0.62, 13, 18, 0.035);
  for (const p of find('bi_barrel_fire')) smoke(...from(p, 0, 1.75, 0), 0.22, 3.4, 4, 0.16);

  for (const p of find('bi_barrel_fire')) { const [x, y, z] = from(p, 0, 1.02, 0), s = 0.13 + n++ * 0.21;
    light(x, y + 0.62, z, FIRE, 9, 8.5, 'fire', s); pool(x, z, 3.4, FIRE, 0.34, s);
    for (let i = 0; i < 4; i++) sprite(x + Math.sin(i * 2.4) * 0.10, y - 0.16, z + Math.cos(i * 2.4) * 0.10, [0.46, 0.36, 0.40, 0.30][i], 1, s + i * 0.31);
    sprite(x, y + 0.25, z, 1.5, 0, s, 0, 0.18, FIRE, 0.42); for (let i = 0; i < 9; i++) sprite(x, y + 0.3, z, 0.021, 2, (i * 0.618 + s) % 1, 0.30 + 0.05 * (i % 4), 0, [1, 0.42, 0.08]); }

  for (const m of ['bi_shack_red', 'bi_shack_blue']) for (const p of find(m)) { const near = !!p.c, s = 0.17 + n++ * 0.23, k = near ? 1 : 0.8;
    const bx = m === 'bi_shack_red' ? -0.37 : -0.03; window_(p, bx, -1.24, 0, -1, 0.52, 3.0, 0.95 * k, s); window_(p, 1.44, 0.05, 1, 0, 0.50, 2.9, 0.95 * k, s + 0.4); window_(p, -1.44, 0, -1, 0, 0.50, 2.7, 0.85 * k, s + 0.7);
    const [lx, ly, lz] = from(p, 2.3, 1.45, -2.0); if (near) light(lx, ly, lz, AMBER, 4.2, 7, '', s);
    const [dx, dy, dz] = from(p, 0.74, 1.30, 1.34); if (m === 'bi_shack_blue') { sprite(dx, dy, dz, 0.55, 0, s, 0, 0.05, LAMP, 0.75); const [gx, , gz] = from(p, 0.74, 0, 2.1); pool(gx, gz, 1.7, LAMP, 0.40); }
    else { const [gx, , gz] = from(p, 0, 0, 1.9); pool(gx, gz, 2.2, [1, 0.42, 0.30], 0.26); }
    const [cx, cy, cz] = from(p, 0, 1.4, 0); if (!near) sprite(cx, cy, cz, 3.4, 0, s, 0, 0.04, AMBER, 0.22); }
  for (const p of find('bi_shack_tall')) { const [x, y, z] = from(p, 0.72, 1.60, 1.12), s = 0.4 + n++ * 0.1; sprite(x, y, z, 0.62, 0, s, 0, 0.05, LAMP, 0.8); const [gx, , gz] = from(p, 0.75, 0, 1.9); pool(gx, gz, 2.3, LAMP, p.c ? 0.30 : 0.6); if (p.c) { const [a, b, c] = from(p, 0.85, 1.55, 1.62); light(a, b, c, LAMP, 3.2, 6, '', s); } }
  for (const p of find('lantern_post')) { const [x, y, z] = from(p, 0.40, 2.17, 0); sprite(x, y, z, 1.0, 0, n++ * 0.1, 0, 0.03, LAMP, 0.85); pool(x, z, 4.4, LAMP, 0.52); }

  // the truck: one hazard light still works, and it will not stop
  { const p = find('bi_truck')[0]; for (const s of [-1, 1]) { const [x, y, z] = from(p, 3.10, 1.78, s * 0.93); sprite(x, y, z, 0.6, 0, 0.3, 0, 0.04, RED, 0.45); const [a, b, c] = from(p, 3.12, 1.55, s * 0.93); sprite(a, b, c, 0.95, 0, 0.6, 1, 0, TAIL, 0.6); }
    const [x, y, z] = from(p, 4.35, 1.35, 0); light(x + 0.3, y, z, RED, 1.5, 6, 'tail', 0); pool(x + 0.6, z, 3.0, RED, 0.16); pool(x + 0.8, z, 3.2, TAIL, 0.36, -1); }

  for (const p of find('bi_cabin_far')) { for (const [x, y, z, s] of [[-2.9, 1.6, 1.9, 3], [1.0, 1.6, 1.9, 3], [-1, 4.3, 1.9, 2.4], [3.9, 1.5, 0.8, 2]]) sprite(...from(p, x, y, z), s, 0, n++ * 0.1, 0, 0.04, AMBER, 0.34); for (const x of [-2.9, 1.0]) { const [gx, , gz] = from(p, x, 0, 4.2); pool(gx, gz, 4.6, AMBER, 0.8); } }
  for (const p of find('bi_boathouse')) { const [x, y, z] = from(p, 1.65, 2.61, 5.75); sprite(x, y, z, 1.8, 0, 0.7, 0, 0.05, LAMP, 1.0); pool(x, z, 5.5, LAMP, 0.85); sprite(...from(p, -1.1, 1.2, -3.0), 4.2, 0, 0.2, 0, 0.05, AMBER, 0.32); const [gx, , gz] = from(p, -1.0, 0, 1.5); pool(gx, gz, 4.6, AMBER, 0.55); }

  // eyes between the pines
  { const pines = level.props.filter(p => p.pine); for (let i = 0; i < 16; i++) { const p = pines[(i * 37 + 5) % pines.length], r = Math.hypot(p.x, p.z), k = (r - 2.4) / r; sprite(p.x * k + 0.9, level.height(p.x * k, p.z * k) + 0.55 + (i % 3) * 0.35, p.z * k, 0.24, 4, i * 0.0617 + 0.03, 0, 0, i % 5 ? [0.75, 1, 0.35] : [1, 0.62, 0.2], 1.1); } }

  // ---- under the ice ----
  const MW = 272, MH = 216, raw = new Float32Array(MW * MH), mask = new Uint8Array(MW * MH);
  for (let j = 0, k = 0; j < MH; j++) for (let i = 0; i < MW; i++, k++) raw[k] = level.surface((i + 0.5) / MW * 34 - 17, (j + 0.5) / MH * 27 - 13.5) === 'ice' ? 255 : 0;
  for (let j = 0, k = 0; j < MH; j++) for (let i = 0; i < MW; i++, k++) { let s = 0, w = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < MW && y < MH) { s += raw[y * MW + x]; w++; } } mask[k] = s / w; }
  const maskTex = own(new THREE.DataTexture(mask, MW, MH, THREE.RedFormat, THREE.UnsignedByteType)); maskTex.magFilter = maskTex.minFilter = THREE.LinearFilter; maskTex.unpackAlignment = 1; maskTex.needsUpdate = true;
  { const base = G.position.length / 3; for (const [x, z] of [[-17, -13.5], [17, -13.5], [-17, 13.5], [17, 13.5]]) { G.position.push(x, 0.035, z); G.spot.push(0, 0, 2, 0); G.tint.push(1, 1, 1); } G.index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3); }

  for (const p of find('bi_rampart')) for (const [z, y0, y1, k] of [[-0.404, 0.05, 1.86, 1], [0.300, 0.76, 1.86, 0.8]]) {
    const base = G.position.length / 3; for (const [x, y] of [[-3.42, y0], [3.42, y0], [-3.42, y1], [3.42, y1]]) { G.position.push(...from(p, x, y, z)); G.spot.push(x, y, 3, p.x + p.z + z); G.tint.push(0.21 * k, 0.37 * k, 0.52 * k); }
    G.index.push(...(z < 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]).map(i => base + i));
  }

  const U = { uAtmo: { value: atmo }, uTime: { value: 0 }, uBlink: { value: 0 }, uSwim: { value: 0 }, uFish: { value: new THREE.Vector4(0, 0, 1, 0) }, uMask: { value: maskTex }, uWind: { value: new THREE.Vector2(wind.x, wind.z) }, uAt: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uBurn: { value: 0 } };
  const groundMat = own(new THREE.ShaderMaterial({ vertexShader: GROUND_V, fragmentShader: GROUND_F, uniforms: U, ...blend(THREE), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  const mesh = (g, m, name, order) => { const o = new THREE.Mesh(own(g), m); o.name = name; o.renderOrder = order; o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.raycast = () => { }; return o; };
  const attrs = (g, list) => { for (const [k, a, s] of list) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); return g; };
  const groundGeo = attrs(new THREE.BufferGeometry(), [['position', G.position, 3], ['spot', G.spot, 4], ['tint', G.tint, 3]]); groundGeo.setIndex(G.index); group.add(mesh(groundGeo, groundMat, 'ground-light', 3));

  // ---- the resurfacer and its driver ----
  const truck = resurfacer(THREE, kit.dress), driver = await kit.loadProp('snowman', { team: 0 }); truck.traverse(o => { if (o.geometry) mine.push(o.geometry); if (o.name === 'sign') mine.push(o.material, o.material.map); });
  driver.scale.setScalar(0.72); driver.position.set(0, 0.98, -1.02); truck.add(driver); truck.traverse(o => { o.castShadow = false; }); truck.rotation.order = 'YXZ'; group.add(truck);
  const beam = { p: [], s: [], c: [], i: [] };             // its headlamps on the ice, and the turning beacon
  for (const [cx, cz, rx, rz, k, c] of [[0, 5.2, 2.6, 4.2, 0.75, [1, 0.84, 0.55]], [0, -0.6, 5.2, 5.2, 0.30, [1, 0.36, 0.05]]]) { const b = beam.p.length / 3; for (const [u, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { beam.p.push(cx + u * rx, 0.07, cz + w * rz); beam.s.push(u, w, 0, 0); beam.c.push(...c.map(q => q * k)); } beam.i.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  const beamGeo = attrs(new THREE.BufferGeometry(), [['position', beam.p, 3], ['spot', beam.s, 4], ['tint', beam.c, 3]]); beamGeo.setIndex(beam.i); const beamMesh = mesh(beamGeo, groundMat, 'beam', 3); truck.add(beamMesh);
  const headL = sprite(0, 0, 0, 0.7, 0, 0.1, 0, 0, [1, 0.86, 0.6], 0.8), headR = sprite(0, 0, 0, 0.7, 0, 0.2, 0, 0, [1, 0.86, 0.6], 0.8), beacon = sprite(0, 0, 0, 2.2, 0, 0.3, 0, 0, [1, 0.36, 0.05], 0.8);

  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 2, 1, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(P.at), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(P.tint), 3); at.setUsage(THREE.DynamicDrawUsage); tint.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('at', at); quad.setAttribute('what', new THREE.InstancedBufferAttribute(new Float32Array(P.what), 4)); quad.setAttribute('tint', tint); quad.instanceCount = P.at.length / 4;
  group.add(mesh(quad, own(new THREE.ShaderMaterial({ vertexShader: SPRITE_V, fragmentShader: SPRITE_F, uniforms: U, ...blend(THREE) })), 'sprites', 950));       // after the sky

  // ---- balloons ----
  const air = mesh(balloonGeometry(THREE), own(new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: U, side: THREE.DoubleSide })), 'balloons', 0); group.add(air);

  // ---- the snowmen who are not moving ----
  const walk = [[-45, 27, -21.8, 17.5], [44, -30, 22.2, -15.5], [27, 50, 9.5, 28.4]].map(([x0, z0, x1, z1], i) => ({ x0, z0, x1, z1, k: 0, hidden: 0, wait: 2 + i * 1.7, ry: Math.atan2(-x0, -z0), lean: 0 }));
  const men = kit.instanced('snowman', walk.map(w => ({ x: w.x0, y: 0, z: w.z0 })), { team: 1 }); await men.ready; group.add(men);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), ONE = new THREE.Vector3(1.08, 1.08, 1.08);
  const stand = i => { const w = walk[i], x = w.x0 + (w.x1 - w.x0) * w.k, z = w.z0 + (w.z1 - w.z0) * w.k; M.compose(V.set(x, top(x, z) - 0.04, z), Q.setFromEuler(E.set(w.lean, w.ry, 0)), ONE); for (const m of men.children) if (m.isInstancedMesh) { m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; } };
  for (const m of men.children) { m.frustumCulled = false; m.castShadow = false; }
  walk.forEach((w, i) => stand(i));
  function creep(dt, cam) {
    for (let i = 0; i < walk.length; i++) {
      const w = walk[i], x = w.x0 + (w.x1 - w.x0) * w.k, z = w.z0 + (w.z1 - w.z0) * w.k; V.set(x, 1.2, z).project(cam);
      const inView = V.z < 1 && Math.abs(V.x) < 1.35 && Math.abs(V.y) < 1.6; w.hidden = inView ? 0 : w.hidden + dt; if (w.hidden < w.wait || w.k >= 1) continue;
      w.hidden = 0; w.wait = 4 + (i * 2.3 + w.k * 40) % 5; let nx, nz, road; do {                                 // never stops on the resurfacer's lap
        w.k = Math.min(1, w.k + 0.085); nx = w.x0 + (w.x1 - w.x0) * w.k; nz = w.z0 + (w.z1 - w.z0) * w.k;
        road = Math.abs(Math.hypot(Math.max(Math.abs(nx) - level.size.w / 2, 0), Math.max(Math.abs(nz) - level.size.l / 2, 0)) - LAP_OUT) < 2.4;
      } while (road && w.k < 1);
      w.ry = Math.atan2(cam.position.x - nx, cam.position.z - nz); w.lean = w.k >= 1 ? 0.10 : 0; stand(i);
    }
  }

  // ---- the swim: a closed loop that crosses every patch of ice in the court ----
  const swim = new THREE.CatmullRomCurve3([[13.5, 8], [8.5, 5.6], [4.6, 2.6], [-0.5, 2.9], [-5.6, 1.4], [-7.5, -3], [-11.5, -5.4], [-13.6, -8], [-8, -8.6], [-1.6, -8.2], [2.6, -9.8], [7.4, -12.4], [9.5, -8], [6.4, -3], [1, -2.9], [-5.2, -2], [-9, 2.5], [-6.6, 8], [-2.6, 11.2], [3, 12.6], [9, 10]].map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal'), swimLen = swim.getLength();
  let swum = 0.30, burn = 0, clock = 0, drove = 60, gone = false; const here = { x: 0, z: 0, a: 0 }, tangent = new THREE.Vector3(), track = lap(level.size, LAP_OUT);

  const api = {
    group,
    update(dt, t) {
      if (gone) return; const cam = engine.camera, storm = engine.fx.storm || 0; clock += dt; U.uTime.value = clock % 3600;
      const beat = clock * 1.45 % 1; U.uBlink.value = beat < 0.5 ? Math.min(1, beat * 14) : Math.max(0, 1 - (beat - 0.5) * 9);
      for (const s of lights) { if (!s.how) continue; s.l.intensity = s.how === 'fire' ? s.power * (0.80 + 0.14 * Math.sin(clock * 11 + s.seed * 50) * Math.sin(clock * 6.3 + s.seed * 9) + 0.12 * Math.sin(clock * 3.1 + s.seed * 70)) : s.power * (0.45 + 0.9 * U.uBlink.value); if (s.how === 'tail') s.l.color.setRGB(1, 0.10 + 0.30 * U.uBlink.value, 0.03); }

      const pace = 0.62 + 0.38 * Math.sin(clock * 0.31); swum = (swum + dt * (1.0 + pace) / swimLen) % 1; U.uSwim.value += dt * (2.2 + pace * 2.4);
      swim.getPointAt(swum, V); swim.getTangentAt(swum, tangent); U.uFish.value.set(V.x, V.z, tangent.x, tangent.z);

      drove += dt * 3.1; track.at(drove, here); const y = top(here.x, here.z); truck.position.set(here.x, y, here.z); truck.rotation.set(Math.sin(clock * 9) * 0.004, here.a, Math.sin(clock * 7.3) * 0.004);
      driver.rotation.y = Math.sin(clock * 0.6) * 0.5; driver.rotation.z = Math.sin(clock * 2.1) * 0.03;
      const c = Math.cos(here.a), s = Math.sin(here.a), put = (i, x, h, z) => at.setXYZ(i, here.x + x * c + z * s, y + h, here.z - x * s + z * c);
      put(headL, -0.62, 0.92, 1.95); put(headR, 0.62, 0.92, 1.95); put(beacon, 0.66, 2.8, -1.62);
      const ahead = ((cam.position.x - here.x) * s + (cam.position.z - here.z) * c) / (Math.hypot(cam.position.x - here.x, cam.position.z - here.z) || 1), glare = 0.12 + 1.1 * Math.max(0, ahead) ** 3, spin = 0.25 + 1.5 * Math.max(0, Math.sin(clock * 5.2)) ** 6;
      tint.setXYZ(headL, glare, glare * 0.86, glare * 0.6); tint.setXYZ(headR, glare, glare * 0.86, glare * 0.6); tint.setXYZ(beacon, spin, spin * 0.36, spin * 0.05);
      at.needsUpdate = tint.needsUpdate = true;

      burn = Math.max(0, burn - dt * 0.35); U.uBurn.value = Math.min(1, burn);
      const a0 = 0.50 + clock * 0.0010, a1 = 3.48 + clock * 0.0010; U.uAt.value[0].set(Math.sin(a1) * 150, 26 + Math.sin(clock * 0.12) * 1.6, Math.cos(a1) * 150, clock * 0.05); U.uAt.value[1].set(Math.sin(a0) * 165, 27 + Math.sin(clock * 0.10 + 2) * 1.6, Math.cos(a0) * 165, 0.55 + Math.sin(clock * 0.05) * 0.5);
      air.visible = storm < 0.7; creep(dt, cam);
    },
    event(e) { if (e.type === 'roundWon' || e.type === 'matchWon') burn = 2.2; },
    dispose() { if (gone) return; gone = true; for (const o of mine) o.dispose(); for (const s of lights) s.l.dispose(); },
    debug: { walk, stand, truck, U, set drove(v) { drove = v; }, set swum(v) { swum = v; } },
  };
  api.update(0, 0); return api;
}
