import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
// The Endgame is 3D, Level 5: The City Wall. The outskirts under a great round city: the wall along the north with the
// city's roofs behind it, the moat, the muddy bank, the trodden town ground with its cobbled high street, the two paved
// lanes up to the bridges, the houses' paths, and the fringe of meadow and ploughed plots along the south.
//
// Nothing here re-runs the 2D build: the layout is read off g (g.map.wall, g.map.paths, g.water, g.props) and off the
// same formulas the 2D art uses (roadY, the lanes, the plots, the spires). The map is a ring in x (m.wrapW): the
// ground shader is periodic, and everything the module draws itself is placed lap by lap round the camera.
//
// How it is drawn:
//   ground()      one toon material: yard, meadow, plots, street, lanes, paths (a mask baked per map), bank, moat bed, the
//                 city's dark streets north of the wall, far fields south of the map
//   grass()       swaying tufts where the mask says grass
//   decorate()    lists (not meshes) of static dressing, bucketed by x: the city behind the wall, the old bridge's
//                 piles, the drawbridge landing, flowers, hedges, trees and fields beyond the south edge
//   worldSync()   every frame, through world3d's instanced batches (one draw call per model): that dressing, the wall
//                 itself section by section (damage stage, hit flash, collapse, breach rubble, broken ends, ballistae,
//                 ivy), the rubble pads on filled moat cells, reeds, lily pads, the collapse of houses that have no
//                 ruin, and the Evil Cow's cutscene
//   props         the wall kinds are hidden from world3d (drawn here, because a breached section is `gone` and may
//                 leave g.props); every other kind resolves by its name (see docs/level-wall.md)
// Interface: docs/engine-core.md, docs/engine-world.md.

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { MEADOW_COLS, MEADOW_HEAD, MEADOW_GLSL } from './generic.js';
import { REAL } from '../look3d.js';
// (the real look, docs/SPEC-REAL.md "Round 2": everything it changes here stands behind REAL; the toon look is as it was)

const TAU = Math.PI * 2;
const WW = 1284, WH = 180;
const MOAT0 = 42, MOAT1 = 72;
const GATE_X = 861, OLD_X = 300;
// (the 2D level's own formulas: wall.js roadY, gateLaneX, oldLaneX, and the three ploughed plots of its ground)
const roadY0 = x => 128 + Math.sin(x * TAU / WW * 2) * 7 + Math.sin(x * TAU / WW * 6 + 1) * 2;
const gateLaneX = y => GATE_X + Math.sin(y / 15) * 3;
const oldLaneX = y => OLD_X + Math.sin(y / 11) * 4;
const PLOTS = [[160, 150, 90, 22], [520, 152, 70, 20], [1100, 148, 110, 24]];
const PILES = [[-8, 49, 1], [7, 50, 2], [-9, 61, 1], [8, 62, 1], [2, 56, 2]];
// far fields south of the map, six to a lap: meadow, wheat, plough, by turns
const FIELD_W = WW / 6, FIELD_Y0 = 200, FIELD_Y1 = 268;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const mod = (a, n) => ((a % n) + n) % n;
const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const col = c => new THREE.Color(c);
// the copy of a ring position nearest a reference x
const near = (x, ref) => x + WW * Math.round((ref - x) / WW);

// value noise that comes round after one lap (s must divide 1284: 12 → 107 cells)
function vnoise(x, y, s, salt) {
  const gx = x / s, gy = y / s, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi, per = Math.round(WW / s);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (a, b) => hash(mod(a, per) + salt * 7919, b + salt * 31);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}

// ------------------------------------------------------------------------------------------------ the ground

// colours of the town's ground (uWC in the shader)
const WC = {
  storybook: ['#8d7852', '#a58f66', '#bda67a', '#6c6455', '#8c8677', '#b2ab98', '#625c50', '#d0c9b3', '#6b5033', '#98744a', '#65543a', '#2b4047', '#5d564a', '#cfb260', '#7fa3b0', '#dcc478'],
  moonrise: ['#593542', '#794648', '#a36854', '#39253a', '#445775', '#71809a', '#202038', '#9a99ae', '#471f2e', '#8b483a', '#4b2f37', '#13253c', '#2e2743', '#d76c31', '#538ea3', '#e4953b'],
  ashen: ['#4d3333', '#664846', '#934f39', '#412733', '#525361', '#6a6566', '#292932', '#857978', '#4a1d28', '#703837', '#3d2729', '#2d2533', '#4b2828', '#db4b1b', '#644655', '#f49b3f'],
  sugar: ['#e39487', '#ffa893', '#ffda83', '#9270b4', '#b18fd4', '#e0caed', '#8d6db2', '#eccfed', '#984583', '#b46f96', '#784278', '#40527c', '#a16a96', '#fcb655', '#9edfff', '#ffe17b'],
  storm: ['#a45127', '#c07434', '#e89c4d', '#364661', '#696e82', '#ada99c', '#39364a', '#f5ca8b', '#5a312a', '#8a4323', '#463844', '#104b64', '#5d2c2c', '#ef972d', '#1d9aa6', '#fdc546'],
  choir: ['#514337', '#665947', '#857462', '#2c3136', '#4d504c', '#72715f', '#272432', '#908873', '#3b2722', '#62422c', '#5c4839', '#162024', '#34221c', '#b9a22d', '#626838', '#c98d3c'],
  brass: ['#655a50', '#7f7264', '#a8957a', '#39414b', '#5d6670', '#969895', '#2a2e36', '#b3ab9a', '#4b2f25', '#8b5a38', '#5a4436', '#16292f', '#3a2a26', '#dba23c', '#4c9a86', '#ffca76'],
  dust: ['#665544', '#796749', '#ae935d', '#4d5149', '#797367', '#bbae8b', '#3e3229', '#b3ab91', '#543429', '#956140', '#8b6546', '#2c3734', '#593b27', '#c19335', '#737240', '#eabd73'],
};

const GROUND_HEAD = /* glsl */`
uniform sampler2D uMask; uniform vec3 uWC[16]; uniform vec4 uPlots[3]; uniform vec3 uFar;
${MEADOW_HEAD}
const float WL_W = 1284.0;
float wl_road(float x) { float a = x * 6.2831853 / WL_W; return 128.0 + sin(a * 2.0) * 7.0 + sin(a * 6.0 + 1.0) * 2.0; }
// setts in a running bond: x = the stone's own tone, y = how much of this spot is joint
vec2 wl_setts(vec2 q, vec2 sz) {
  float row = floor(q.y / sz.y);
  vec2 g = vec2(q.x + row * sz.x * 0.4, q.y) / sz, id = floor(g), f = fract(g);
  vec2 e = min(f, 1.0 - f) * sz;
  return vec2(eg_hash(id + 3.7), 1.0 - smoothstep(0.15, 0.7, min(e.x, e.y)));
}
vec3 wl_cobble(vec2 q, vec2 sz, float grime) {
  vec2 s = wl_setts(q, sz);
  vec3 st = mix(uWC[4], uWC[5], s.x);
  st = mix(st, uWC[3], grime * 0.45);
  return mix(st, uWC[6], s.y * 0.75);
}
// a paved lane running north-south: d = distance from its middle, hw = half its width, yk = where along it
vec3 wl_lane(vec3 c, vec2 p, float d, float hw, float yk) {
  float on = (1.0 - smoothstep(hw - 0.4, hw + 0.6, d + (eg_noise(p / 3.0 + 2.0) - 0.5) * 0.8)) * yk;
  vec3 lc = wl_cobble(p.yx, vec2(5.0, 3.0), 0.0);
  lc = mix(lc, uWC[7], smoothstep(hw - 1.7, hw - 1.1, d) * 0.85);
  return mix(c, lc, on);
}`;

const GROUND_COLOR = /* glsl */`{
  vec2 p = vEgWorld.xz;
  vec3 c = diffuseColor.rgb;
  float px = mod(p.x, WL_W);
  vec4 mk = texture2D(uMask, vec2(p.x / WL_W, clamp(p.y, 0.5, 179.5) / 180.0));
  ${MEADOW_GLSL}
  vec3 meadow = c;
  // the town's ground, trodden bare: warm earth in broad soft patches, paler where the sun and the feet get at it
  float nA = eg_fbm(p / 38.0 + uSeed * 0.7 + 3.0), nB = eg_noise(p / 7.0 + 11.0);
  vec3 yard = mix(uWC[0], uWC[1], smoothstep(0.25, 0.6, nA));
  yard = mix(yard, uWC[2], smoothstep(0.5, 0.8, nA * 0.6 + nB * 0.4) * 0.65);
  yard *= 0.94 + 0.1 * eg_noise(vec2(p.x * 0.11 + p.y * 0.04, p.y * 0.55 - p.x * 0.08));
  // grass hangs on in the corners, and takes over along the south (the mask's green; all meadow past the map)
  vec2 wq = p + (vec2(eg_noise(p / 10.0 + 3.0), eg_noise(p / 10.0 + 17.0)) - 0.5) * 9.0 + (vec2(eg_noise(p / 3.1 + 5.0), eg_noise(p / 3.1 + 9.0)) - 0.5) * 3.0;
  float mg = texture2D(uMask, vec2(wq.x / WL_W, clamp(wq.y, 0.5, 179.5) / 180.0)).g;
  float gk = smoothstep(0.34, 0.66, mg + (eg_noise(p / 2.2 + 5.0) - 0.5) * 0.34);
  gk = max(gk, smoothstep(174.0, 181.0, p.y));
  // (thin, trodden grass where the two meet, rather than a line)
  c = mix(yard, mix(meadow, yard * vec3(0.8, 1.0, 0.62), (1.0 - gk) * 0.75), smoothstep(0.0, 0.85, gk));
  // puddles and straw between the houses
  {
    vec2 cell = floor(p / 9.0);
    float h1 = eg_hash(cell + 21.0), town = (1.0 - gk) * step(80.0, p.y) * (1.0 - step(146.0, p.y));
    vec2 q = (fract(p / 9.0) - 0.5) * 9.0 - (vec2(eg_hash(cell + 2.0), eg_hash(cell + 8.0)) - 0.5) * 4.0;
    if (h1 < 0.07) {
      float r = length(q * vec2(0.62, 1.0));
      vec3 pud = mix(uWC[14], vec3(0.93, 0.96, 0.97), (1.0 - smoothstep(0.1, 0.8, length(q - vec2(0.5, -0.2)))) * 0.5);
      c = mix(c, mix(uWC[3], pud, smoothstep(1.5, 1.1, r)), (1.0 - smoothstep(1.3, 1.7, r)) * town * 0.85);
    } else if (h1 < 0.19) {
      float a = h1 * 40.0, r = abs(q.x * sin(a) + q.y * cos(a)) * 3.0 + abs(q.x * cos(a) - q.y * sin(a)) * 0.6;
      c = mix(c, uWC[15], (1.0 - smoothstep(0.6, 1.2, r)) * town * 0.7);
    }
  }
  // wildflowers in the fringe, in drifts (the Level 1 dabs; the real look stands modelled clumps there instead)
  ${REAL ? '' : `{
    float drift = smoothstep(0.62, 0.84, eg_noise(p / 26.0 + uSeed * 1.7 + 5.0)) * smoothstep(0.9, 1.0, gk) * step(144.0, p.y);
    vec2 cell = floor(p / 3.4);
    float fh = eg_hash(cell + 11.0);
    if (drift > 0.0 && fh > 1.0 - 0.2 * drift) {
      vec2 q = fract(p / 3.4) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.35;
      float r = length(q);
      vec3 fc = uGC[9 + int(mod(floor(fh * 997.0), 3.0))];
      c = mix(c, mix(fc, fc * vec3(0.86, 0.84, 0.8), smoothstep(0.1, 0.28, r)), 1.0 - smoothstep(0.25, 0.3, r));
    }
  }`}
  // the three ploughed plots: furrows three px apart, running east-west
  for (int i = 0; i < 3; i++) {
    vec4 pl = uPlots[i];
    vec2 d = abs(vec2(mod(p.x - pl.x + WL_W * 0.5, WL_W) - WL_W * 0.5, p.y - pl.y)) - pl.zw;
    float inside = 1.0 - smoothstep(-1.2, 0.8, max(d.x, d.y) + (eg_noise(p / 4.0 + 13.0) - 0.5) * 2.4);
    float fr = 0.5 + 0.5 * sin((p.y - pl.y + pl.w) * 6.2831853 / 3.0 + (eg_noise(vec2(p.x / 16.0, p.y / 3.0)) - 0.5) * 1.6);
    vec3 soil = mix(uWC[8], uWC[9], smoothstep(0.2, 0.8, fr)) * (0.9 + 0.18 * eg_noise(p / 5.0 + 2.0));
    c = mix(c, soil, inside * 0.96);
  }
  // far fields past the south edge: meadow, wheat, plough by turns, a grassy baulk between them
  {
    float fx = mod(px, 214.0), ft = mod(floor(px / 214.0), 3.0);
    float inF = smoothstep(198.0, 202.0, p.y + (eg_noise(p / 5.0) - 0.5) * 2.0) * (1.0 - smoothstep(266.0, 271.0, p.y)) * smoothstep(6.0, 10.0, fx) * (1.0 - smoothstep(204.0, 208.0, fx));
    if (ft > 0.5 && ft < 1.5) {
      float r = 0.5 + 0.5 * sin(p.y * 6.2831853 / 7.0);
      c = mix(c, mix(uWC[13] * 0.8, uWC[13], r) * (0.93 + 0.12 * eg_noise(p / 9.0)), inF * 0.92);
    } else if (ft > 1.5) {
      float r = 0.5 + 0.5 * sin(p.x * 6.2831853 / 3.5 + eg_noise(p / vec2(3.0, 18.0)) * 1.4);
      c = mix(c, mix(uWC[8], uWC[9], smoothstep(0.2, 0.8, r)) * (0.9 + 0.18 * eg_noise(p / 6.0 + 7.0)), inF * 0.95);
    }
  }
  // the muddy bank, grass growing over its edge
  {
    float bk = 1.0 - smoothstep(75.5, 78.5, p.y + (eg_noise(p / 4.0 + 8.0) - 0.5) * 3.0);
    vec3 mud = uWC[10] * (0.88 + 0.36 * eg_noise(p / 3.0 + 1.0));
    mud = mix(mud, uGC[1] * 0.92, smoothstep(0.5, 0.72, eg_noise(p / vec2(2.2, 3.4) + 31.0)) * smoothstep(73.0, 76.0, p.y) * 0.85);
    mud = mix(mud, uWC[10] * 0.6, 1.0 - smoothstep(72.0, 73.6, p.y));
    c = mix(c, mud, bk);
  }
  // cobbled paths from the doors down to the street: narrow, rough, the odd stone missing
  {
    float pk = smoothstep(0.28, 0.62, mk.r + (eg_noise(p / 1.7 + 9.0) - 0.5) * 0.45);
    pk *= step(0.1, eg_hash(floor(vec2(p.x + floor(p.y / 2.6) * 1.36, p.y) / vec2(3.4, 2.6)) + 1.3));
    c = mix(c, wl_cobble(p, vec2(3.4, 2.6), 0.7), pk * 0.9);
  }
  // the paved roads up to the drawbridge and to the old bridge, and the high street with its kerbs
  float ry = wl_road(px);
  {
    float yk = smoothstep(72.5, 74.5, p.y) * (1.0 - smoothstep(ry - 5.5, ry - 4.0, p.y));
    c = wl_lane(c, p, abs(px - (861.0 + sin(p.y / 15.0) * 3.0)), 7.0, yk);
    c = wl_lane(c, p, abs(px - (300.0 + sin(p.y / 11.0) * 4.0)), 5.0, yk);
    float d = abs(p.y - ry);
    float on = 1.0 - smoothstep(6.1, 7.0, d + (eg_noise(p / 3.0 + 4.0) - 0.5) * 0.7);
    vec3 sc = wl_cobble(p, vec2(5.0, 3.0), smoothstep(0.45, 0.25, eg_noise(p / 22.0)));
    sc = mix(sc, uWC[7] * (0.9 + 0.14 * eg_hash(floor(p / vec2(4.0, 20.0)))), smoothstep(4.9, 5.5, d) * 0.9);
    // (a soft dark seam where the kerb meets the earth)
    c = mix(c, c * 0.8, (1.0 - smoothstep(6.6, 8.6, d)) * (1.0 - on));
    c = mix(c, sc, on);
  }
  // the moat's bed (the water lies over it), the scarp under the wall, the dark streets of the city behind
  c = mix(c, uWC[11], 1.0 - smoothstep(71.0, 72.6, p.y));
  c = mix(c, mix(uWC[3], uWC[12], 0.5) * (0.82 + 0.3 * eg_noise(p / 3.0 + 6.0)), 1.0 - smoothstep(41.2, 43.0, p.y));
  {
    vec3 cg = wl_cobble(p, vec2(5.0, 3.0), 0.8) * 0.74;
    cg = mix(cg, uWC[12] * 0.62, smoothstep(-20.0, -150.0, p.y));
    c = mix(c, cg, 1.0 - smoothstep(24.0, 28.0, p.y));
  }
  // past the far fields the country sinks into woods
  c = mix(c, uFar, smoothstep(262.0, 330.0, p.y) * 0.85);
  diffuseColor.rgb = c;
}`;

// the mask the shader and the grass share, one texel per 2 px: r = a house's path, g = grass (the fringe, and patches
// in the town)
const MW = WW / 2, MH = WH / 2;
function buildMask(m, ctx) {
  const st = ctx.state;
  const paths = st.paths = new Float32Array(MW * MH), green = st.green = new Float32Array(MW * MH);
  for (const p of m.paths || []) {
    const half = (p.w || 1) + 0.5;
    for (let y = Math.max(0, Math.round(p.y0)); y <= Math.min(WH - 1, Math.round(p.y1)); y++) {
      const cx = p.x + Math.sin(y / 7 + (p.wob || 0)) * 1.5, row = (y >> 1) * MW;
      for (let x = Math.floor(cx - half - 1); x <= Math.ceil(cx + half + 1); x++) {
        const k = sat(half + 0.5 - Math.abs(x + 0.5 - cx));
        if (k > 0) paths[row + (mod(x, WW) >> 1)] += k * 0.25;
      }
    }
  }
  // (the fringe's edge wanders; the town's grass patches are a slow noise, as the 2D's vnoise > 0.62)
  const edge = new Float32Array(MW);
  for (let i = 0; i < MW; i++) edge[i] = 143 + (vnoise(i * 2 + 1, 0, 12, 3) - 0.5) * 12 + (vnoise(i * 2 + 1, 0, 4, 4) - 0.5) * 4;
  for (let j = 38; j < MH; j++) for (let i = 0; i < MW; i++) {
    const x = i * 2 + 1, y = j * 2 + 1;
    green[j * MW + i] = Math.max(smooth(edge[i] - 3, edge[i] + 3, y), smooth(0.54, 0.7, vnoise(x, y, 12, 1) * 0.72 + vnoise(x, y, 6, 2) * 0.28));
  }
  const data = new Uint8Array(MW * MH * 4);
  for (let i = 0; i < MW * MH; i++) { data[i * 4] = Math.min(255, paths[i] * 255); data[i * 4 + 1] = green[i] * 255; data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, MW, MH, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  st.maskTex = tex;
  return tex;
}
const maskAt = (a, x, y) => a[(clamp(Math.floor(y), 0, WH - 1) >> 1) * MW + (Math.floor(mod(x, WW)) >> 1)];

// how much grass stands at a spot (0..1): what the mask paints green, less the street, lanes, paths and plots
function grassAt(st, m, x, y) {
  if (y < 78 || y > 262) return 0;
  const xm = mod(x, WW);
  if (y >= WH) {
    // (past the map: the verge, the meadow fields, the baulks between fields; not the wheat or the plough)
    if (y < FIELD_Y0) return 1;
    const fx = xm % FIELD_W, ft = Math.floor(xm / FIELD_W) % 3;
    return ft === 0 || fx < 7 || fx > FIELD_W - 7 ? 0.8 : 0;
  }
  if (maskAt(st.green, xm, y) < 0.5) return 0;
  if (Math.abs(y - roadY0(xm)) < 8.5) return 0;
  if (maskAt(st.paths, xm, y) > 0.15) return 0;
  if (y < roadY0(xm) && (Math.abs(xm - gateLaneX(y)) < 9 || Math.abs(xm - oldLaneX(y)) < 7)) return 0;
  for (const [fx, fy, fw, fh] of PLOTS) if (xm > fx - 1 && xm < fx + fw + 1 && y > fy - 1 && y < fy + fh + 1) return 0;
  return y > 146 ? 1 : 0.75;
}

// ------------------------------------------------------------------------------------------------ static dressing

// Static things are kept as lists in 20 buckets round the ring and drawn each frame through world3d's batches (one
// draw call per model, whatever its materials), a lap at a time: no meshes of the module's own.
const NB = 20, BS = WW / NB;
function lister(st) {
  const buckets = st.buckets = Array.from({ length: NB }, () => []);
  return (name, x, y, o) => { const xm = mod(x, WW); buckets[Math.min(NB - 1, Math.floor(xm / BS))].push({ name, x: xm, y, rot: 0, s: 1, ...o }); };
}

function decorate(m, ctx) {
  const st = ctx.state, add = lister(st), seed = (m.key || 0) % 997;
  const r = (i, k) => hash(i * 7 + seed, k);

  // ---- the city behind the wall (as 2D paintRoofs: rows of roofs, a spire every 150..240 px from x 90, the keep
  // behind the gate), filling the ground the camera sees over the wall
  const spires = [];
  for (let x = 90; x < WW - 30; x += 150 + Math.floor(hash(x, seed) * 90)) spires.push(x);
  // (the keep stands a little east of the gate's axis, not on it as in the 2D skyline: the walk-off through the gate
  // goes north up the middle to y -51 before the Hoard opens, and would end inside it)
  const KEEP = { x: 899, y: -36 };
  const city = { city: true };
  add('city_keep', KEEP.x, KEEP.y, { ...city, row: 1, hw: 16, s: 1.15, tall: 80 });
  spires.forEach((x, i) => add('city_spire', x, -14 - (i % 3) * 20, { ...city, row: i % 3, s: 1 + r(i, 3) * 0.15, rot: (r(i, 4) - 0.5) * 0.3, tall: 70 }));
  for (let row = 0; row < 12; row++) {
    const y0 = 9 - row * 18.5;
    for (let x = r(row, 1) * 12, i = 0; x < WW - 6; i++) {
      const k = row * 131 + i, step = 15.5 + r(k, 2) * 4.5, y = y0 + (r(k, 3) - 0.5) * 5;
      const hx = x + step / 2;
      x += step;
      if (Math.abs(hx - KEEP.x) < 30 && Math.abs(y - KEEP.y) < 26) continue;
      if (spires.some((sx, j) => Math.abs(hx - sx) < 10 && Math.abs(y - (-14 - (j % 3) * 20)) < 11)) continue;
      // (a little square here and there, so it is a town and not a carpet of roofs)
      if (row > 0 && r(k, 9) < 0.07) continue;
      const n = 1 + Math.floor(r(k, 5) * 3);
      add('city_house_' + n, hx, y, { ...city, row, tall: 40, s: 0.95 + r(k, 6) * 0.25, rot: (r(k, 7) - 0.5) * 0.22 + (r(k, 8) < 0.14 ? Math.PI / 2 : 0) });
    }
  }

  // ---- the moat: what is left of the old bridge, the drawbridge's landing and its chain posts
  for (const [dx, y, n] of PILES) add('bridge_pile_' + n, OLD_X + dx, y, { h: 0.1, rot: hash(dx + 20, 3) * TAU });
  add('drawbridge_landing', GATE_X, 77);
  add('chain_post', 847, 72); add('chain_post', 874, 72);

  // ---- the fringe: flower clumps in drifts (low: nothing here stands in anyone's way)
  // (the real look has no painted dabs on the ground: three times the clumps)
  for (let k = 0, nk = REAL ? 78 : 26; k < nk; k++) {
    const cx = (k + r(k, 21)) * (WW / nk), cy = 150 + r(k, 22) * 30, many = 3 + Math.floor(r(k, 23) * 4);
    for (let i = 0; i < many; i++) {
      const a = r(k * 9 + i, 24) * TAU, d = Math.sqrt(r(k * 9 + i, 25)) * 11, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.6;
      if (y < 147 || Math.abs(y - roadY0(mod(x, WW))) < 10 || grassAt(st, m, x, y) < 0.9) continue;
      add('flowers_' + (1 + Math.floor(r(k * 9 + i, 26) * 3)), x, y, { rot: r(k * 9 + i, 27) * TAU, s: 0.8 + r(k * 9 + i, 28) * 0.5, shadow: false });
    }
  }

  // ---- past the south edge: a verge, then fields with baulks of hedge between them, and woods behind
  for (let f = 0; f < 6; f++) {
    const x0 = f * FIELD_W, ft = f % 3;
    // the baulk: bushes and the odd oak in a line running south
    for (let y = FIELD_Y0 - 4, i = 0; y < FIELD_Y1 + 8; i++) {
      const k = f * 53 + i, tree = r(k, 31) < 0.1;
      add(tree ? 'oak_' + (1 + Math.floor(r(k, 32) * 3)) : 'bush_' + (1 + Math.floor(r(k, 32) * 3)), x0 + (r(k, 33) - 0.5) * 5, y, { rot: r(k, 34) * TAU, s: tree ? 0.85 + r(k, 35) * 0.3 : 1.2 + r(k, 35) * 0.7, shadow: false, tall: tree ? 24 : 5 });
      y += tree ? 15 : 8 + r(k, 36) * 5;
    }
    if (ft === 1) {
      // wheat, in rows seven px apart
      for (let y = FIELD_Y0 + 5; y < FIELD_Y1 - 3; y += 7) for (let x = x0 + 20; x < x0 + FIELD_W - 14; x += 24) add('field_wheat_row', x + (hash(x, y) - 0.5) * 2, y, { shadow: false, tall: 5 });
      add('scarecrow', x0 + FIELD_W * 0.55, FIELD_Y0 + 22, { rot: 0.3, tall: 10 });
    } else if (ft === 0) {
      // a mown meadow: hay stooks
      for (let i = 0; i < 7; i++) { const k = f * 71 + i; add('hay_' + (1 + i % 3), x0 + 22 + r(k, 41) * (FIELD_W - 44), FIELD_Y0 + 8 + r(k, 42) * (FIELD_Y1 - FIELD_Y0 - 16), { rot: r(k, 43) * TAU, s: 1.05, tall: 9 }); }
    } else add('scarecrow', x0 + FIELD_W * 0.4, FIELD_Y0 + 30, { rot: -0.4, tall: 10 });
  }
  // the woods behind the fields: pines, an oak now and then (only a taller screen than 16:9 sees this far south)
  for (let row = 0; row < 2; row++) for (let x = r(row, 51) * 14, i = 0; x < WW - 4; i++) {
    const k = row * 97 + i, oak = r(k, 52) < 0.12;
    add((oak ? 'oak_' : 'pine_') + (1 + Math.floor(r(k, 53) * 3)), x, FIELD_Y1 + 12 + row * 16 + r(k, 54) * 9, { rot: r(k, 55) * TAU, s: 1 + r(k, 56) * 0.4 + row * 0.1, shadow: false, tall: 34 });
    x += 15 + r(k, 57) * 10;
  }
  // a few trees and bushes on the verge between the map's edge and the fields (well south of where heroes walk in)
  for (let i = 0; i < 34; i++) {
    const x = (i + r(i, 61)) * (WW / 34), y = 190 + r(i, 62) * 7;
    if (Math.abs(mod(x, WW) - 70) < 34) continue;   // (the boss comes up from the south at x 70)
    if (r(i, 63) < 0.55) add('bush_' + (1 + Math.floor(r(i, 64) * 3)), x, y, { rot: r(i, 65) * TAU, s: 0.8 + r(i, 66) * 0.6, shadow: false, tall: 5 });
    else if (r(i, 63) < 0.66) add('oak_' + (1 + Math.floor(r(i, 64) * 3)), x, y + 6, { rot: r(i, 65) * TAU, s: 0.8 + r(i, 66) * 0.25, shadow: false, tall: 24 });
  }
}

// ------------------------------------------------------------------------------------------------ the wall

// the 2D's stageOf (wall.js; not exported): 0 intact .. 3 holed, 4 breached
function stageOf(s) {
  const p = s?.prop;
  if (!p) return 0;
  if (p.state !== 'up') return 4;
  const f = p.hp / p.maxhp;
  return f > 0.8 ? 0 : f > 0.55 ? 1 : f > 0.3 ? 2 : 3;
}
const wallName = s => s.kind === 'wl_gate' ? 'wl_gate' : s.kind === 'wl_tower' ? (s.banner ? 'wl_tower_banner' : 'wl_tower') : s.postern ? 'wl_curtain_postern' : 'wl_curtain';
const stageName = (base, st) => st ? `${base}__stage${st}` : base;
const COLLAPSE = 0.5;

// per game: what the wall and the houses looked like a frame ago (nothing is hung on g)
const games = new WeakMap();
function gameState(g) {
  let st = games.get(g);
  if (!st || st.map !== g.map) games.set(g, st = { map: g.map, secs: new Map(), falls: new Map(), names: new WeakMap(), gone: [], first: true });
  return st;
}

const _c = new THREE.Color(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), WHITE = col('#ffffff');
const DUSTC = [col('#8d8672'), col('#bdb196'), col('#ddd2b4')];

function drawWall(g, api, dt, t, S, x0, x1, ref) {
  const m = g.map, b = g.boss, L = api.layers;
  const breaches = S.gone; breaches.length = 0;
  for (const s of m.wall || []) {
    const p = s.prop;
    if (!p) continue;
    const a = Math.max(0, s.x0), e = Math.min(WW, s.x1), w = e - a, cx = (a + e) / 2;
    const st = stageOf(s);
    let ss = S.secs.get(s.i);
    if (!ss) S.secs.set(s.i, ss = { stage: st, fall: st >= 4 ? 1 : -1, from: 0 });
    // (the fall: standing a frame ago, breached now; never on the first frame, when a loaded game brings its holes)
    if (ss.stage !== st) { if (st >= 4 && ss.stage < 4 && !S.first) { ss.fall = 0; ss.from = ss.stage; } else if (st >= 4) ss.fall = 1; else ss.fall = -1; ss.stage = st; }
    if (ss.fall >= 0 && ss.fall < 1) ss.fall = Math.min(1, ss.fall + dt / COLLAPSE);
    // (what stood behind it goes down with it, wide enough for the boss to walk north up the middle)
    if (st >= 4) breaches.push(Math.min(a - 3, cx - 20), Math.max(e + 3, cx + 20), ss.fall);
    const X = near(cx, ref);
    if (X + w / 2 < x0 - 16 || X - w / 2 > x1 + 16) continue;
    const base = wallName(s), sx = s.kind === 'wl_curtain' ? w / 40 : 1;
    const falling = ss.fall >= 0 && ss.fall < 1, k = falling ? ss.fall : 1;
    if (st < 4 || falling) {
      // standing (or on its way down: the last standing look sinks into its own dust)
      const look = st < 4 ? st : ss.from, e2 = k * k;
      const flash = st < 4 && p.hitT > 0 ? sat(p.hitT / 0.12) : 0;
      _c.setRGB(1, 1, 1);
      // (real look: the 28 curtains are one model; each section a shade warmer or cooler, lighter or darker)
      if (REAL) _c.setRGB(0.9 + 0.12 * hash(s.i, 91), 0.9 + 0.1 * hash(s.i, 91) + 0.02 * hash(s.i, 92), 0.88 + 0.08 * hash(s.i, 91) + 0.05 * hash(s.i, 93));
      if (flash > 0) _c.multiplyScalar(1 + flash * 0.9);
      const jit = falling ? Math.sin(t * 61 + s.i) * 0.5 * (1 - k) : 0;
      api.put(stageName(base, look), { x: X + jit, y: 21, sx, sy: falling ? Math.max(0.04, 1 - e2 * 0.97) : 1, sz: 1, color: _c });
      if (falling && L) {
        // the dust it goes down in
        for (let i = 0; i < 7; i++) {
          const q = hash(s.i * 13 + i, 5), u = (t * 0.9 + q) % 1;
          L.NORM.add(X + (hash(s.i, i + 20) - 0.5) * w * 1.1, 4 + u * 26 * (1 - k * 0.5), 36 + hash(i, s.i + 3) * 12, DUSTC[i % 3], 0.5 * (1 - k) * (1 - u * 0.6), 9 + u * 12, L.cells.PUFF, i + s.i);
        }
      }
      if (s.kind === 'wl_tower' && !falling) drawBallista(g, api, s, X, t);
      if (s.kind === 'wl_curtain' && st < 4) {
        // ivy on some of the curtains, so 28 of them are not one stamp
        const hv = hash(s.i, 77);
        if (hv < 0.5) api.put(hv < 0.27 ? 'wall_ivy_1' : 'wall_ivy_2', { x: X + (hash(s.i, 78) - 0.5) * w * 0.55 + (s.postern ? 12 : 0), y: 42.2 + (w / 40 - 1), s: 0.95 + hash(s.i, 79) * 0.3 }, { shadow: false });
      }
    }
    if (st >= 4) {
      // the breach: a low carpet of rubble, rising out of the dust; the broken ends of the wall either side, unless
      // the neighbour is down as well (as the 2D paints it: s.openL / s.openR)
      api.put(stageName(base, 4), { x: X, y: 21, sx, sy: falling ? 0.3 + 0.7 * k : 1, sz: 1 });
      const sy = falling ? 0.25 + 0.75 * k : 1;
      if (stageOf(m.wall[s.prev]) < 4) api.put('wall_stub_l', { x: X - w / 2, y: 21, sy });
      if (stageOf(m.wall[s.next]) < 4) api.put('wall_stub_r', { x: X + w / 2, y: 21, sy });
    }
  }
}

// one ballista on every standing tower (an invention the asset set makes: 2D has only its sound and its bolt). It
// rests looking south, follows the boss when he is in its reach, and kicks back when its bolt leaves
function drawBallista(g, api, s, X, t) {
  const b = g.boss, y = s.banner ? 34 : 33;
  const dx = b.x - X, dy = b.y - y, far = Math.hypot(dx, dy);
  let aim = Math.PI / 2;
  if (far < 250 && dy > 6 && !g.lull && !g.scene && !g.walkoff) aim = Math.atan2(dy, dx);
  let kick = 0;
  for (const sh of g.shots || []) {
    if (sh.kind !== 'bolt' || !(sh.t < 0.3)) continue;
    if (Math.abs(sh.x - sh.vx * sh.t - X) < 12) kick = Math.max(kick, 1 - sh.t / 0.3);
  }
  api.put('ballista', { x: X - Math.cos(aim) * kick * 2.2, y: y - Math.sin(aim) * kick * 2.2, h: 36.5, rot: -aim, s: 0.9 }, { shadow: false });
}

// ------------------------------------------------------------------------------------------------ the frame

function worldSync(g, api, dt, t) {
  const m = g.map, seen = api.seen;
  if (!m || m.level?.id !== 'wall') return;
  const S = gameState(g), lst = stateOf.get(g);
  const x0 = (seen ? seen.x0 : g.cam.x - 80) - 24, x1 = (seen ? seen.x1 : g.cam.x + 400) + 24, ref = (x0 + x1) / 2;

  drawWall(g, api, dt, t, S, x0, x1, ref);

  // ---- static dressing, a lap at a time. City houses that stood behind a breach have gone down with it: through
  // the hole you look up a street (the 2D's dark street inside)
  const br = S.gone, yN = seen ? seen.y0 - 6 : -1e9, yS = seen ? seen.y1 + 6 : 1e9;
  if (lst?.buckets) for (let bi = Math.floor(x0 / BS); bi <= Math.floor(x1 / BS); bi++) {
    const off = Math.floor(bi / NB) * WW;
    for (const o of lst.buckets[mod(bi, NB)]) {
      // (north of the ground the camera sees, a thing shows only if it is tall; south of it, only its top)
      if (o.y < yN - (o.tall || 0) * 1.25 || o.y - (o.tall || 0) * 1.3 > yS) continue;
      let sy = o.s;
      if (o.city && br.length && o.row !== undefined && o.row < 5) {
        for (let i = 0; i < br.length; i += 3) if (o.x + (o.hw || 0) > br[i] && o.x - (o.hw || 0) < br[i + 1]) { sy = o.s * (1 - br[i + 2]); break; }
        if (sy < 0.02) continue;
      }
      if (REAL && o.city) {
        // (real look: three house models stand a hundred and more times: each its own shade)
        const k1 = hash(Math.round(o.x * 8), Math.round(o.y * 8) + 7), k2 = hash(Math.round(o.x * 8) + 3, Math.round(o.y * 8));
        _c.setRGB(0.84 + 0.2 * k1, 0.84 + 0.18 * k1 + 0.03 * k2, 0.82 + 0.15 * k1 + 0.08 * k2);
        api.put(o.name, { x: o.x + off, y: o.y, h: o.h || 0, rot: o.rot, sx: o.s, sy, sz: o.s, color: _c });
        continue;
      }
      api.put(o.name, { x: o.x + off, y: o.y, h: o.h || 0, rot: o.rot, sx: o.s, sy, sz: o.s }, o.shadow === false ? NOSHADOW : undefined);
    }
  }

  // ---- the moat: a rubble pad on every filled cell (grid-true: a causeway reads cell by cell), reeds along the
  // outer bank where its cell is still water, lily pads, the wall's shadow lying on the water
  const wt = g.water;
  if (wt?.a) {
    const cs = wt.cs, cols = wt.cols, r0 = Math.floor(MOAT0 / cs), r1 = Math.min(wt.rows, Math.ceil(MOAT1 / cs));
    for (let ci = Math.floor(x0 / cs); ci <= Math.floor(x1 / cs); ci++) {
      const c = mod(ci, cols);
      for (let r = r0; r < r1; r++) {
        if (wt.a[r * cols + c] !== 2) continue;
        const hv = hash(c, r * 5 + 1);
        api.put('moat_fill_' + (1 + Math.floor(hv * 4)), { x: (ci + 0.5) * cs, y: (r + 0.5) * cs, h: 0.18, rot: Math.floor(hash(c + 9, r) * 4) * Math.PI / 2 });
      }
    }
    const water = (x, y) => wt.a[clamp(Math.floor(y / cs), 0, wt.rows - 1) * cols + mod(Math.floor(x / cs), cols)] === 1;
    // reeds: the 2D's 16% of columns (hash(x, 41)), four to seven px tall, swaying
    for (let x = Math.floor(x0); x <= x1; x++) {
      const xm = mod(x, WW);
      if (hash(xm, 41) > 0.16 || !water(x, MOAT1 - 2)) continue;
      const tt = hash(xm, 3), sw = Math.sin(t * 1.7 + xm * 0.37) * 0.07 + Math.sin(t * 0.9 + xm) * 0.04;
      _e.set(sw * 0.6, hash(xm, 4) * TAU, sw);
      api.put(tt > 0.62 ? 'reeds_2' : 'reeds_1', { x: x + 0.5, y: MOAT1 - 1.4 - hash(xm, 6) * 1.6, h: 0.05, q: _q.setFromEuler(_e), s: 0.85 + tt * 0.5 }, NOSHADOW);
    }
    // lily pads, a few to a screen, wherever the water is still open
    for (let k = Math.floor(x0 / 42); k <= Math.floor(x1 / 42); k++) {
      const km = mod(k, Math.round(WW / 42 - 0.5));
      if (hash(km, 50) < 0.35) continue;
      const x = k * 42 + hash(km, 51) * 36, y = MOAT0 + 12 + hash(km, 52) * 14;
      if (!water(x, y)) continue;
      api.put('lily_pad', { x, y, h: 0.2 + Math.sin(t * 1.3 + km) * 0.03, rot: hash(km, 53) * TAU + Math.sin(t * 0.4 + km) * 0.15, s: 0.9 + hash(km, 54) * 0.5 }, NOSHADOW);
      if (hash(km, 55) < 0.5) api.put('lily_pad', { x: x + 3.2, y: y + 1.6, h: 0.2, rot: hash(km, 56) * TAU, s: 0.7 + hash(km, 57) * 0.3 }, NOSHADOW);
    }
    // (2D: two dark bands under the wall, y 44..51)
    for (let x = Math.floor(x0 / 60) * 60; x <= x1; x += 60) { api.splat(x, 46.5, 44, 5.2, 0, '#0a141c', 0.34, 0.16); api.splat(x + 30, 46.5, 44, 5.2, 0, '#0a141c', 0.3, 0.16); }
  }

  // ---- stone houses and watchtowers have no ruin (up → gone in one step): the standing model sinks into the
  // ground for a moment, so they do not just blink out
  for (const p of g.props || []) {
    if (p.kind !== 'wl_house' && p.kind !== 'wl_watch') continue;
    if (p.state === 'up') { if (!S.names.has(p)) S.names.set(p, api.propName(p)); continue; }
    if (p.state !== 'gone') continue;
    const name = S.names.get(p);
    if (!name || S.first) { S.names.delete(p); continue; }
    let f = S.falls.get(p);
    if (f === undefined) f = 0;
    f += dt / 0.32;
    if (f >= 1) { S.falls.delete(p); S.names.delete(p); continue; }
    S.falls.set(p, f);
    api.put(name, { x: p.x + Math.sin(t * 70 + p.id) * 0.4 * (1 - f), y: p.y, sx: 1 + 0.08 * f, sy: Math.max(0.05, 1 - f * f * 0.95), sz: 1 + 0.08 * f });
  }

  // ---- fire on the roofs. world3d stands most of its tongues inside the building, where the roof hides them: a
  // burning cottage or barn showed one or two flames where the 2D's whole roof is alight. These stand on the south
  // slope and along the ridge, where the camera sees them
  for (const p of g.props || []) {
    if (!p.burning || p.state !== 'up') continue;
    const F = FIRE[p.kind];
    if (!F || (api.seenBox && !api.seenBox(p.x, p.y, 40))) continue;
    const [burnTime, eave, ridge, n] = F, w = p.w || p.r * 2, d = p.h || p.r * 2, sd = (p.seed || 0) % 997;
    const k = sat(p.burnT / burnTime), pow = sat(p.burnT / 0.6) * (k > 0.85 ? 0.35 + 0.65 * (1 - k) / 0.15 : 1);
    for (let j = 0; j < n; j++) {
      const u = hash(sd + j * 3, 61), v = j < 2 ? 0 : hash(sd + j * 5, 62);
      const fl = 0.8 + 0.25 * Math.sin(t * (6.5 + j * 0.9) + j * 2.3 + sd);
      // (v: 0 on the ridge, 1 at the south eave)
      api.flame(p.x + (u - 0.5) * w * 0.9, p.y + v * (d / 2 + 0.6) + 0.3, lerp(ridge, eave, v) - 0.6, (4.2 + 4.6 * hash(sd + j, 63)) * fl * pow, 2.6 + 2.2 * hash(sd + j, 64), hash(sd, j + 65), 0.95 * Math.min(1, pow * 1.6));
    }
  }

  drawCow(g, api, dt, t);
  S.first = false;
}
const NOSHADOW = { shadow: false };
// kind → [burnTime (the rules'), height of the eave, of the ridge (the models'), tongues]
const FIRE = { wl_cottage: [8, 8.6, 16.8, 6], wl_barn: [10, 10, 21.5, 9], wl_stall: [4, 7.5, 9.3, 3], wl_cart: [4, 4, 5.6, 2] };
// game → the ctx.state of the built level it stands in (under() notes it every frame: worldSync is not handed the
// level ctx, and a built level may be shared by several games)
const stateOf = new WeakMap();

// The Evil Cow's cutscene (g.scene.kind 'cow'; timings: world.js SCENE.cow, drawn in 2D by render.js drawScene):
// she rises, hangs shivering, splits down the middle and fades as the pit opens under her. The pit, the streams of
// energy, the ball and the motes are fx3d's; the cow is ours.
function drawCow(g, api, dt, t) {
  const sc = g.scene;
  if (!sc || sc.kind !== 'cow') return;
  const T = sc.t || 0, rec = api.models.critter?.evil_cow;
  if (T >= 3.72 || !rec) return;
  const v = api.view(sc, 'wall:cowscene', () => api.fromModel(rec, { outline: 0.1 }, null, 1));
  if (!v?.root) return;
  const rise = 22 * Math.min(1, T / 1.4) + 6 * smooth(0, 0.35, T);
  const shiver = T > 1.4 && T < 2.1 ? (Math.floor(T * 30) % 2 ? 0.5 : -0.5) : 0;
  const split = sat((T - 2.1) / 1.6);
  v.root.position.set(sc.x + shiver, rise, sc.y);
  // (side-on to the camera whatever she was doing, so the halves part across the screen)
  v.root.rotation.set(0, (g.lvlCow?.fx ?? 1) < 0 ? Math.PI : 0, 0);
  if (T < 2.1) api.animate(v, { clip: 'float', loop: true, alt: ['idle'] }, dt);
  else api.animate(v, { clip: 'split', loop: false, key: 'split', sync: T - 2.1, fade: 0.05, alt: ['float', 'idle'] }, dt);
  api.tintView(v, { alpha: 1 - 0.9 * split });
  // her shadow on the ground, thinning as she goes up
  api.splat(sc.x, sc.y, 6.5 - rise * 0.06, 3.6 - rise * 0.04, 0, '#0a0e08', 0.4 * (1 - rise / 60) * (1 - split), 0.09);
}

// ------------------------------------------------------------------------------------------------ the module

// a building that has taken a beating goes a little grey and dark (2D: ink cracks from 30% damage on)
const HURT = [null, col('#d9d2c6'), col('#bdb5a8'), col('#a39b8f')];
const hurtTint = p => p.maxhp > 0 ? HURT[clamp(Math.floor((1 - p.hp / p.maxhp - 0.3) / 0.24 + 1), 0, 3)] : null;

// The build may drop a stall or a cart inside a building (the fixed stalls beside the gate lane are placed after the
// random houses; with some seeds a house stands on that very spot). The 2D sorts the stall in front of the house;
// in 3D it would be shut inside it. While both stand, the stall is shown against the building's front instead. (It
// could not be trampled where it is anyway: the building is solid.)
const hosts = new WeakMap();
function hostOf(p, g) {
  let h = hosts.get(p);
  if (h === undefined) {
    h = null;
    for (const q of g.props) {
      if (q.kind !== 'wl_cottage' && q.kind !== 'wl_house' && q.kind !== 'wl_barn' && q.kind !== 'wl_watch') continue;
      const hw = (q.w || q.r * 2) / 2, hd = (q.h || q.r * 2) / 2;
      if (Math.abs(p.x - q.x) < hw + 1 && Math.abs(p.y - q.y) < hd + 1) { h = q; break; }
    }
    hosts.set(p, h);
  }
  return h;
}
function drawOutside(p, g, api) {
  if (p.state !== 'up' || p.burning) return false;
  const h = hostOf(p, g);
  if (!h || h.state !== 'up' || Math.abs(h.x - p.x) > 40) return false;
  const name = api.propName(p);
  if (!name) return false;
  _c.setRGB(1, 1, 1); if (p.hitT > 0) _c.multiplyScalar(1.9);
  return api.put(name, { x: p.x, y: h.y + (h.h || h.r * 2) / 2 + (p.h || p.r * 2) / 2 + 1, color: _c }) === true;
}

// The engine dither-fades a building that stands between the camera and the boss. The heroes get lost behind these
// houses too (they are two to three heroes tall, and the camera looks down from the south): a building with anyone
// alive in the strip its roof hides fades as well, a little less. (props[kind].fadeFor: world3d.js; as the city does)
let hidG = null, hidT = -1;
const hidPts = [];
function hidesSomeone(p, g) {
  if (hidG !== g || hidT !== g.t) {
    hidG = g; hidT = g.t; hidPts.length = 0;
    for (const u of g.units || []) if (!u.dead && !u.gone) hidPts.push(u.x, u.y);
  }
  const w = p.w || p.r * 2, d = p.h || p.r * 2, reach = p.w ? 9 : 13;
  const hw = w / 2 + 1.5, y1 = p.y + d / 2 - 1, y0 = p.y - d / 2 - reach;
  for (let i = 0; i < hidPts.length; i += 2) if (Math.abs(hidPts[i] - p.x) < hw && hidPts[i + 1] > y0 && hidPts[i + 1] < y1) return 0.42;
  return 1;
}

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#4c3641' },
  storybook: {
    background: '#e8dcc0', fog: '#e4d6b6', sky: ['#78aad2', '#b4cfdc', '#f4e5c0'],
    hemi: ['#dfe8ee', '#8c8458', 1.14], sun: ['#ffe9bd', 2.7], fill: ['#b9cdf0', 0.42],
    beyond: '#33513a', hills: true, clouds: true, cloudShadows: 0.8,
    dust: ['#8d8168', '#b8a985', '#ded0aa'], foot: '#d8c9a2', clod: '#6f5f44', crack: ['#4a4234', '#7a6e58'],
    leaves: ['#cfc4a6', '#9a917c', '#d8bf74', '#b9ad92'], grit: true,
  },
  moonrise: {
    fog: '#293959', hemi: ['#89c6ff', '#553257', 0.92], sun: ['#ffecd0', 2.84], fill: ['#8bbaff', .54],
    beyond: '#121d33', hills: true, clouds: false, cloudShadows: 0.8,
    dust: ['#8d8168', '#b8a985', '#ded0aa'], foot: '#d8c9a2', clod: '#6f5f44', crack: ['#4a4234', '#7a6e58'],
    leaves: ['#5f6989', '#98a5bd', '#c08858', '#f7d194'], grit: true,
  },
};

// The real look (js/look3d.js) is drawn on the Storybook style: its light for this level, over that style's.
// (real look: the wall's face, the side the camera sees, stands in its own shade all day; more of the sky's
// light on it, a little less sun, so the stone keeps its colour and the roofs do not burn out)
const realLight = REAL ? { ...lighting.storybook, ...{ env: 1.0, hemiReal: 0.62, sunReal: 1.08, exposure: 0.95 } } : null;

export default {
  id: 'wall',
  // (env_farms: the hens' rigid and dead models, the hay, wheat and scarecrow of the far fields; the trees are env.glb)
  assets: ['env_wall.glb', 'critter_evil_cow.glb', 'critter_chicken.glb', 'env_farms.glb'],
  chunk: 642,
  // Pale stone and slate roofs in moonlight.
  get palette() { return realLight || lighting[style]; },
  cacheKey: m => 'wall:' + (m.key ?? ''),

  ground(m, ctx) {
    const mat = ctx.toon({ color: col('#ffffff') });
    return ctx.patchWorld(mat, {
      key: 'ground-wall', ground: true, setts: .66,
      uniforms: {
        uMask: { value: buildMask(m, ctx) }, uSeed: { value: ((m.key ?? 0) % 1000) / 37 },
        uGC: { value: MEADOW_COLS[style].map(c => col(c)) }, uWC: { value: WC[style].map(c => col(c)) },
        uPlots: { value: PLOTS.map(([x, y, w, h]) => new THREE.Vector4(x + w / 2, y + h / 2, w / 2, h / 2)) },
        uFar: { value: col('#33513a') },
      },
      fragmentHead: GROUND_HEAD,
      color: GROUND_COLOR,
    });
  },

  decorate(m, ctx) {
    if (!ctx.state.green) buildMask(m, ctx);
    decorate(m, ctx);
  },

  under(g, ctx) { stateOf.set(g, ctx.state); },

  grass(m, ctx) {
    const st = ctx.state;
    if (!st.green) return;
    ctx.scatterGrass((x, y) => grassAt(st, m, x, y), { rate: 0.05, bottom: 84 });
  },

  props: {
    // the wall is drawn by worldSync from g.map.wall (a breached section is `gone`, which world3d does not draw)
    wl_curtain: { hide: true }, wl_tower: { hide: true }, wl_gate: { hide: true },
    // buildings: wl_<kind>_<seed % 4 + 1>, ruins wl_<kind>_<v>__down (cottage, barn), found by name
    // (fire: 'plain': the roofs' fires are this module's own, see FIRE)
    wl_cottage: { fire: 'plain', tint: hurtTint, fall: 'squash', downYaw: 0, fadeFor: hidesSomeone },
    wl_house: { tint: hurtTint, fadeFor: hidesSomeone },
    wl_barn: { fire: 'plain', tint: hurtTint, fall: 'squash', downYaw: 0, fadeFor: hidesSomeone },
    wl_watch: { tint: hurtTint, fadeFor: hidesSomeone },
    // carts and stalls are flattened where they stand (the cart's shaft keeps pointing east, as its sprite does)
    wl_cart: { fire: 'plain', fall: 'squash', downYaw: 0, fade: false, draw: drawOutside },
    wl_stall: { fire: 'plain', fall: 'squash', downYaw: 0, draw: drawOutside },
  },
  critters: {
    // she ambles at 3 px a second and never runs; side-on, as the 2D sprite (c.fx)
    evil_cow: { yaw: 'fx', yawRate: 4, stride: 4 },
  },
  // the moat: deep and cold under the wall
  // (real look: still, green-brown town water, not the toon's blue)
  water: REAL ? { shallow: '#56736a', deep: '#2a4444', foam: '#b6c8be' } : { shallow: '#5c97a6', deep: '#2c5c74', foam: '#dcece6' },

  worldSync,
  dispose(ctx) { ctx.state.maskTex?.dispose(); },

  // a haze over the city, so the roofs go back in layers behind the wall
  // The walk-off: the boss goes north through the breach, which in this framing is right where the HUD puts its
  // banner (INTO THE CITY), so he walked off unseen. The camera looks a little further north for it (the rules'
  // camera, g.cam, stays put as in 2D; nobody aims during the walk-off)
  camera(g, cam, ctx) {
    if (cam.crop) return;
    cam.fogNear = cam.dist * 0.98; cam.fogFar = cam.dist * 3.1;
    const st = ctx?.per ? ctx.per(g) : null;
    if (!st) return;
    // (it follows him, so he stays below the banner all the way: about 2.3 screen px to the world px up there)
    const want = g.walkoff && g.map?.level?.id === 'wall' ? clamp(68 - g.boss.y, 0, 110) : 0;
    st.north = (st.north || 0) + (want - (st.north || 0)) * (1 - Math.exp(-3.4 * Math.min(0.1, cam.dt || 0)));
    if (!want && st.north < 0.2) st.north = 0;
    cam.z -= st.north;
  },
};
