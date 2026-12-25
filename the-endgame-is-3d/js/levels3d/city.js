import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
// The Endgame is 3D, Level 6: INSIDE THE WALLS (`city`). A tall walled town in moonlight, with
// cobbled streets cut into bands by six sunken canals, a market square under the castle's outer wall at the north
// end, the broken south wall where the boss came in, and green country over the side walls. The rules' map
// (`g.map.canals / plazas / foots / front`) and the props it made are read as they are; nothing is re-rolled.
//
// What is where:
//   ground()    cobbles, plaza flags, building plots, kerbs, the castle yard; the canal strips are cut out of it
//   decorate()  canals, bridges, side walls, the south ruin, the castle behind the wall, street decals, the country
//               beyond the walls (trees, bushes, flowers, grass)
//   props       every city kind → its model in env_city.glb (exported as CITY_PROPS: the castle yard reuses the set)
//   worldSync() what the 2D level draws in `under` and is not a prop: ruins, breaches with their torn ends, the
//               rubble causeways in the canals, the gate's torches (and the south gate, when the boss came up
//               through the portal)
//   over()      lamp and torch glow, the fountain's spout
// docs/level-city.md has the tables.

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { MEADOW_COLS, MEADOW_HEAD, MEADOW_GLSL } from './generic.js';
import { REAL } from '../look3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ------------------------------------------------------------------------------------------------ the rules' numbers

// (copied from the-endgame-is-me/js/levels/city.js, where they are not exported; the map's own lists are used
// wherever the map carries them)
const MW = 320, MH = 1350, CANAL_H = 18;
const CANAL_Y = [1194, 996, 798, 600, 402, 204];
export const FRONT = { face: 30, bot: 74 };
const FRONT_FOOT = 59;                       // the middle of the 30 px thick curtain wall (world y 44..74)
const WALL_TILE = 49.5;                      // one side-wall tile; four of them = the canal spacing
const WATER_H = -1.6;                        // the canals' water surface, under the street (the README's stand-in sits at -2.2)

// damage stage of a building (city.js stageOf) and of a piece of the castle front (drawFront)
export const stageOf = p => p.maxhp > 0 ? (p.hp / p.maxhp < 0.34 ? 2 : p.hp / p.maxhp < 0.67 ? 1 : 0) : 0;
export const crackOf = p => p.maxhp > 0 ? clamp(Math.floor((1 - p.hp / p.maxhp) * 5), 0, 4) : 0;

// ------------------------------------------------------------------------------------------------ props

// How tall the street buildings stand against their modelled height: a little under 1 so the 24 px streets and
// the fight in them stay readable from the game camera (the README allows down to 0.8).
const BUILDING_H = 0.88;

// A per-axis scale that still multiplies as a number: world3d works out a prop's fade height with
// `tall * scale`, which is NaN for a plain array (see docs/level-city.md "Needs from others").
class Scale3 extends Array { valueOf() { return this[1]; } }
const scales = new WeakMap();
const scale3 = (p, x, y, z) => {
  let s = scales.get(p);
  if (!s) scales.set(p, s = new Scale3(3));
  s[0] = x; s[1] = y; s[2] = z;
  return s;
};
const sizeOf = w => w < 33 ? 'n' : 'w';
const stripScale = p => scale3(p, p.w / (p.w < 33 ? 24 : 42), BUILDING_H, p.h / 24);
const bigScale = p => scale3(p, p.w / 40, BUILDING_H, p.h / 48);
const sfx = n => n ? '__stage' + n : '';
const gone = p => p.state === 'gone';
const seedYaw = p => hash(p.seed % 9973, 3) * TAU;

// The engine dither-fades what stands between the camera and the boss (or the aim point). In these streets the
// heroes and the adds get lost behind the rows as well: a building with anyone alive in the strip its roof hides
// (its own depth and a little north of it) fades too, less than for the boss. (props[kind].fadeFor: world3d.js)
let hidG = null, hidT = -1;
const hidPts = [];
export function hidesSomeone(p, g, reach = 11) {
  if (hidG !== g || hidT !== g.t) {
    hidG = g; hidT = g.t; hidPts.length = 0;
    for (const u of g.units || []) if (!u.dead && !u.gone) hidPts.push(u.x, u.y);
    for (const a of g.adds || []) if (!a.dead) hidPts.push(a.x, a.y);
  }
  const hw = p.w / 2 + 1.5, y1 = p.y + p.h / 2 - 1, y0 = p.y - p.h / 2 - reach;
  for (let i = 0; i < hidPts.length; i += 2) if (Math.abs(hidPts[i] - p.x) < hw && hidPts[i + 1] > y0 && hidPts[i + 1] < y1) return 0.42;
  return 1;
}

// (yaw: 0 everywhere: these footprints are deeper than wide as often as not, and the models' fronts face south)
const BUILDING = { yaw: 0, downYaw: 0, fall: 'squash', fadeFor: (p, g) => hidesSomeone(p, g, p.h > 30 ? 15 : 11) };

export const CITY_PROPS = {
  city_house: { ...BUILDING, scale: stripScale, model: p => gone(p) ? false : `city_house_${sizeOf(p.w)}_${(p.v ?? p.seed % 3) % 3 + 1}${sfx(stageOf(p))}` },
  city_shop: {
    ...BUILDING, scale: stripScale,
    model: p => {
      if (gone(p)) return false;
      const z = sizeOf(p.w);
      if (p.state === 'down') return `city_shop_${z}__down`;
      const st = stageOf(p);
      return st === 2 ? `city_shop_${z}__stage2` : `city_shop_${z}_${p.seed % 4 + 1}${sfx(st)}`;
    },
  },
  city_pub: { ...BUILDING, scale: stripScale, model: p => gone(p) ? false : p.state === 'down' ? `city_pub_${sizeOf(p.w)}__down` : `city_pub_${sizeOf(p.w)}${sfx(stageOf(p))}` },
  city_inn: { ...BUILDING, scale: bigScale, model: p => gone(p) ? false : p.state === 'down' ? 'city_inn__down' : 'city_inn' + sfx(stageOf(p)) },
  city_chapel: { ...BUILDING, scale: bigScale, model: p => gone(p) ? false : 'city_chapel' + sfx(stageOf(p)) },
  city_fountain: { yaw: 0, fade: false, model: p => gone(p) ? false : 'city_fountain' + sfx(stageOf(p)) },
  // (2D has three flattened layouts; the models have one per colour, turned by the seed)
  city_tent: { yaw: 0, fall: 'squash', fade: false, downYaw: p => [0, 0.5, -0.45][p.seed % 3], model: p => gone(p) ? false : `city_tent_${(p.v ?? p.seed % 4) % 4 + 1}${p.state === 'down' ? '__down' : ''}` },
  city_stall: { yaw: 0, fall: 'squash', fade: false, downYaw: 0, model: p => gone(p) ? false : p.state === 'down' ? `city_stall__down_${p.seed % 3 + 1}` : 'city_stall' },
  city_lamp: { fade: false, model: p => gone(p) ? false : 'city_lamp' },
  city_rubble: { model: p => `city_rubble_${p.seed % 4 + 1}`, yaw: seedYaw, fade: false },
  // the castle front: modelled 30 thick on world y 44..74; breached pieces are drawn by drawBreaches()
  cf_wall: { yaw: 0, fade: false, fall: false, scale: p => scale3(p, p.w / 45, 1, 1), model: p => gone(p) || p.state !== 'up' ? false : 'cf_wall' + sfx(crackOf(p)) },
  cf_tower: { yaw: 0, fade: false, fall: false, model: p => gone(p) || p.state !== 'up' ? false : `cf_tower_${p.x < MW / 2 ? 1 : 2}${sfx(crackOf(p))}` },
  cf_gate: { yaw: 0, fade: false, fall: false, model: p => gone(p) || p.state !== 'up' ? false : 'cf_gate' + sfx(crackOf(p)) },
};

// ------------------------------------------------------------------------------------------------ critters

export const FOLK = ['#7a3a2a', '#3a5a7a', '#5a6a2a', '#8a6a3a', '#6a3a6a', '#9a8a6a'];
const RAT_FUR = ['#2a262a', '#6a4a30'];

// The critters' skinned meshes arrive merged into one mesh whose vertex colours already hold the material colours
// (assets3d.js mergeSkinnedParts), so a material tint by role (`tintRoles`) cannot reach a tunic or a coat. A
// coloured view gets a copy of the geometry instead, with that role's vertices repainted so their mean is the wanted
// colour (the model's own shading between the vertices is kept). Only the colour buffer is new; one copy per source
// geometry and colour, shared by every view of that variant (and by its outline hull).
const paintGeo = new WeakMap(), paintSrc = new WeakMap(), painted = new WeakMap();
function repainted(src, key, tint) {
  let per = paintGeo.get(src);
  if (!per) paintGeo.set(src, per = new Map());
  let geo = per.get(key);
  if (geo) return geo;
  geo = new THREE.BufferGeometry();
  for (const k in src.attributes) geo.setAttribute(k, k === 'color' ? src.attributes[k].clone() : src.attributes[k]);
  geo.setIndex(src.index);
  for (const gr of src.groups) geo.addGroup(gr.start, gr.count, gr.materialIndex);
  geo.morphAttributes = src.morphAttributes;
  geo.boundingSphere = src.boundingSphere; geo.boundingBox = src.boundingBox;
  geo.userData = src.userData;
  const ca = geo.attributes.color, want = new THREE.Color();
  for (const rg of src.userData.roleRanges) {
    if (!rg.baked || !tint[rg.role] || !rg.count) continue;
    let r = 0, g = 0, b = 0;
    for (let i = rg.start; i < rg.start + rg.count; i++) { r += ca.getX(i); g += ca.getY(i); b += ca.getZ(i); }
    want.set(tint[rg.role]);
    const kr = want.r * rg.count / Math.max(r, 1e-4), kg = want.g * rg.count / Math.max(g, 1e-4), kb = want.b * rg.count / Math.max(b, 1e-4);
    for (let i = rg.start; i < rg.start + rg.count; i++) ca.setXYZ(i, ca.getX(i) * kr, ca.getY(i) * kg, ca.getZ(i) * kb);
  }
  ca.needsUpdate = true;
  per.set(key, geo);
  return geo;
}
// (called from a critter spec's `clip`: returns nothing, so the engine's own choice of clip stands)
export function paintRoles(v, key, tint) {
  if (!v?.root || painted.get(v) === key) return;
  painted.set(v, key);
  v.root.traverse(o => {
    if (!o.isMesh) return;
    let src = paintSrc.get(o);
    if (!src) { src = o.geometry; if (!src?.userData?.roleRanges || !src.attributes?.color) return; paintSrc.set(o, src); }
    o.geometry = repainted(src, key, tint);
  });
}
// the 2D tunic colours, a little deeper: the evening light here washes a mid tone out
const FOLK_3D = FOLK.map(c => '#' + new THREE.Color(c).offsetHSL(0, 0.1, -0.035).getHexString());
const folkCol = c => (c.col || 0) % FOLK.length;

export const CITY_CRITTERS = {
  // small on purpose in the rules (r 2 and 1): drawn a little over life size so they read from the game camera
  city_folk: {
    scale: 1.3, variantKey: c => 'c' + folkCol(c), tintRoles: c => ({ cloth_main: FOLK_3D[folkCol(c)] }),
    clip: (c, g, st, v) => { paintRoles(v, 'folk' + folkCol(c), { cloth_main: FOLK_3D[folkCol(c)] }); },
  },
  rat: {
    rigid: false, scale: 1.5, outline: 0.06, variantKey: c => c.col ? 'brown' : 'black', tintRoles: c => ({ fur: RAT_FUR[c.col ? 1 : 0] }),
    clip: (c, g, st, v) => { paintRoles(v, c.col ? 'brown' : 'black', { fur: RAT_FUR[c.col ? 1 : 0] }); },
  },
};
export const CITY_CORPSES = {
  city_folk: { scale: 1.3 },
  rat: { scale: 1.5 },
};

// ------------------------------------------------------------------------------------------------ drawn every frame

// what is left of a building that came down (g.ruins: the 2D level's `under`): wall stubs round the plot, or the
// inn's / chapel's laid-open interior; the fountain's broken ring. Flat, walked over.
export function drawRuins(g, api) {
  for (const r of g.ruins || []) {
    if (!api.seenBox(r.x, r.y, 40)) continue;
    if (r.round) { api.put('city_fountain__ruin', { x: r.x, y: r.y, rot: hash(r.seed % 997, 2) * TAU }, { shadow: false }); continue; }
    if (r.kind === 'city_inn' || r.kind === 'city_chapel') {
      api.put(`${r.kind}__ruin_${r.seed % 4 + 1}`, { x: r.x, y: r.y, sx: r.w / 40, sy: 1, sz: r.h / 48 }, { shadow: false });
      continue;
    }
    const z = sizeOf(r.w);
    api.put(`city_house_${z}__ruin`, { x: r.x, y: r.y, sx: r.w / (z === 'n' ? 24 : 42), sy: 1, sz: r.h / 24 }, { shadow: false });
  }
}

// a breached piece of the castle front: its low fan of rubble through the passage, and the torn end of the wall on
// each side where the neighbour still stands (or the map ends)
export function drawBreaches(g, api) {
  const front = g.map.front;
  if (!front || !api.seenBox(MW / 2, FRONT_FOOT, 120)) return;
  const downAt = j => front[j] && front[j].prop.state !== 'up';
  front.forEach((s, i) => {
    const p = s.prop;
    if (p.state === 'up') return;
    const name = s.kind === 'cf_tower' ? `cf_tower_${p.x < MW / 2 ? 1 : 2}__rubble` : s.kind + '__rubble';
    api.put(name, { x: p.x, y: p.y, sx: s.kind === 'cf_wall' ? p.w / 45 : 1, sy: 1, sz: 1 }, { shadow: false });
    if (!downAt(i - 1)) api.put('cf_tear_l', { x: s.x0, y: FRONT_FOOT });
    if (!downAt(i + 1)) api.put('cf_tear_r', { x: s.x1, y: FRONT_FOOT });
  });
}

// rubble shoved into a canal: a causeway level with the street on every filled cell that is not under a bridge
function drawFills(g, api) {
  const w = g.water, m = g.map;
  if (!w || !m.canals) return;
  const cs = w.cs, seen = api.seen;
  for (const c of m.canals) {
    if (seen && (c.y1 < seen.y0 - 20 || c.y0 > seen.y1 + 20)) continue;
    const r0 = Math.floor(c.y0 / cs), r1 = Math.floor((c.y1 - 1) / cs);
    for (let r = r0; r <= r1; r++) for (let i = 0; i < w.cols; i++) {
      if (w.a[r * w.cols + i] !== 2) continue;
      const x = (i + 0.5) * cs;
      if (c.bridges.some(b => x > b.x0 && x < b.x1)) continue;
      const k = Math.floor(hash(i, r) * 3) + 1;
      api.put('city_canal_fill_' + k, { x, y: (r + 0.5) * cs, rot: Math.floor(hash(r, i + 5) * 4) * Math.PI / 2 }, { shadow: false });
    }
  }
}

const LAMP_C = '#ffd070', TORCH_C = '#ffa22b';
function drawLights(g, ctx, t) {
  const api = ctx.world, glow = ctx.glow;
  if (!glow) return;
  for (const p of g.props) {
    if (p.kind !== 'city_lamp' || p.state !== 'up' || (api && !api.seenBox(p.x, p.y, 20))) continue;
    // (the 2D lantern flickers on a 7-step cycle at 3 fps, offset by the lamp's seed)
    const f = Math.floor(t * 3 + p.seed) % 7 === 0 ? 0.6 : 1, w = 0.85 + 0.15 * Math.sin(t * 7 + p.seed);
    glow.add(p.x, 7.5, p.y, LAMP_C, 0.5 * f * w, 11);
    glow.add(p.x, 7.5, p.y, '#fff4c8', 0.85 * f, 3.2);
  }
  if (gateUp(g)) for (const dx of TORCH_DX) glow.add(160 + dx, 24.5, 76.6, TORCH_C, 0.55 + 0.12 * Math.sin(t * 11 + dx), 16);
}
// the torches either side of the gate, while it stands
const TORCH_DX = [-11.6, 11.6];
const gateUp = g => { const s = g.map.front?.find(s => s.kind === 'cf_gate'); return !!s && s.prop.state === 'up' && g.cam.y < 260; };
function drawTorches(g, api, t) {
  if (gateUp(g)) for (const dx of TORCH_DX) api.flame(160 + dx, 76.6, 22.6, 4.2, 2.2, dx > 0 ? 3 : 11, 0.95);
}

// the fountain plays: a few drops up out of the bowl and down into the basin
function drawSpout(g, ctx, t) {
  const L = ctx.fx, api = ctx.world;
  if (!L?.NORM) return;
  for (const p of g.props) {
    if (p.kind !== 'city_fountain' || p.state !== 'up') continue;
    if (api && !api.seenBox(p.x, p.y, 30)) continue;
    const low = stageOf(p) === 2 ? 0.55 : 1, N = 14;
    for (let i = 0; i < N; i++) {
      const k = (t * 0.9 + i / N) % 1, a = hash(i, 17) * TAU + i, r = k * 3.6 * (0.6 + hash(i, 5) * 0.6);
      const h = 7.3 + (k * 2.6 - k * k * 6.4) * low;
      if (h < 2.6) continue;
      L.NORM.add(p.x + Math.cos(a) * r, h, p.y + Math.sin(a) * r * 0.8, L.C(i % 3 ? '#bfe8ff' : '#eaf8ff'), 0.85 * (1 - k * 0.5), 0.9 - k * 0.3, L.cells.SOFT);
    }
    L.NORM.add(p.x, 7.9, p.y, L.C('#eaf8ff'), 0.7, 1.5, L.cells.SOFT);
  }
}

// ------------------------------------------------------------------------------------------------ the ground

// cobbles, flags, plots, kerb, moss, the yard north of the wall, earth: the level's own paint box
const GROUND_COLS = {
  storybook: ['#857c6d', '#958b79', '#a69b86', '#5e574b', '#a2987f', '#bcb096', '#4d453a', '#b9b19b', '#615a50', '#e2bd86', '#a98a5c', '#7f8f56'],
  moonrise: ['#384363', '#425479', '#546786', '#222139', '#665e77', '#877b86', '#201b32', '#959cb2', '#261e36', '#b5715c', '#995441', '#226168'],
  ashen: ['#3b363f', '#514d53', '#645459', '#211d28', '#5d5051', '#947c72', '#271d27', '#9c8e84', '#301e2d', '#a97c5a', '#a04d41', '#45303d'],
  sugar: ['#b58fd2', '#c3a7dc', '#e3c5df', '#845aab', '#cba1db', '#eac4ed', '#735397', '#e4c8e8', '#925c87', '#ffce92', '#f9af99', '#8ed277'],
  storm: ['#575e74', '#6a768d', '#909aac', '#242e46', '#7c8791', '#aead99', '#303745', '#bdb993', '#502c24', '#efa244', '#c67a37', '#7c8b2a'],
  choir: ['#373a3b', '#4a4b48', '#605f5b', '#161a1c', '#5b5c55', '#8a8174', '#292421', '#8d8271', '#2d2a26', '#8b7757', '#7c3629', '#4e5534'],
  brass: ['#4d5661', '#5f6973', '#7b8287', '#22272e', '#6d7377', '#a39a88', '#2c2a2c', '#b9ad95', '#4a2b22', '#d39a4a', '#8f4a30', '#4c6a5c'],
  dust: ['#514c41', '#645f51', '#94886b', '#292924', '#75705e', '#ada07c', '#42372d', '#c9b98b', '#553b2a', '#b68a48', '#b54329', '#6b683a'],
};

const GROUND_HEAD = /* glsl */`
  ${MEADOW_HEAD}
  uniform sampler2D uCityMask; uniform vec3 uCC[12]; uniform float uCanalY[6]; uniform float uSouthWall;
  // one course of stones: p in px, stone size s, every other course shifted by half; returns the stone's id in xy,
  // and how far inside its edge the point is (px) in z
  vec3 cityCourse(vec2 p, vec2 s, float shift) {
    float row = floor(p.y / s.y);
    float x = p.x + row * shift + (eg_hash(vec2(row, 3.0)) - 0.5) * s.x * 0.3;
    vec2 f = vec2(fract(x / s.x), fract(p.y / s.y));
    vec2 e = min(f, 1.0 - f) * s;
    return vec3(floor(x / s.x), row, min(e.x, e.y));
  }`;

const GROUND_GLSL = /* glsl */`
  // the canals are sunk under the street: nothing of the ground there
  for (int i = 0; i < 6; i++) {
    if (p.y > uCanalY[i] + 0.02 && p.y < uCanalY[i] + 17.98 && p.x > -330.0 && p.x < 650.0) discard;
  }
  ${MEADOW_GLSL}
  {
    vec3 meadow = c;
    float wob = (eg_noise(p / 7.0 + 3.0) - 0.5) * 3.0;
    // the town inside its walls; north of the castle front, the yard under the keep
    float inX = smoothstep(-1.5, 1.5, p.x + wob * 0.3) * smoothstep(321.5, 318.5, p.x + wob * 0.3);
    float yardX = smoothstep(-110.0, -96.0, p.x + wob) * smoothstep(430.0, 416.0, p.x + wob);
    float north = smoothstep(46.0, 40.0, p.y);
    float inY = smoothstep(1352.0, 1343.0, p.y + wob);
    float town = max(inX * inY, yardX * north * smoothstep(-150.0, -136.0, p.y + wob));
    vec4 mk = texture2D(uCityMask, clamp(p / uEgMap.xy, 0.0, 1.0)) * inX * step(0.0, p.y) * step(p.y, uEgMap.y);

    // cobbles: small rounded stones in courses, each its own tone, the joints soft and dark
    vec3 ck = cityCourse(p, vec2(5.0, 3.0), 2.0);
    float ch = eg_hash(ck.xy), ch2 = eg_hash(ck.xy + 5.3);
    vec3 cob = mix(uCC[0], uCC[1], smoothstep(0.1, 0.75, ch));
    cob = mix(cob, uCC[2], smoothstep(0.72, 1.0, ch2) * 0.8);
    cob = mix(mix(uCC[3], cob, 0.35), cob, smoothstep(0.0, 0.55, ck.z));
    // flagstones on the plazas and in the yard: bigger slabs, paler
    vec3 fk = cityCourse(p, vec2(8.0, 7.0), 4.0);
    float fh = eg_hash(fk.xy + 9.1);
    vec3 flag = mix(uCC[4], uCC[5], fh);
    flag = mix(flag, uCC[2], smoothstep(0.8, 1.0, eg_hash(fk.xy + 2.7)) * 0.5);
    flag = mix(mix(uCC[3], flag, 0.3), flag, smoothstep(0.0, 0.5, fk.z));
    float plaza = max(mk.r, north * 0.85);
    vec3 st = mix(cob, flag, smoothstep(0.35, 0.65, plaza));

    // worn and weathered: grime in broad patches, moss creeping along the joints in the damp ones, and the long
    // warm pools where the low sun comes down a street
    float gr = eg_fbm(p / 22.0 + 7.0);
    st = mix(st, uCC[8], smoothstep(0.42, 0.2, gr) * 0.4);
    float damp = smoothstep(0.55, 0.8, eg_fbm(p / 34.0 + 31.0));
    float joint = 1.0 - smoothstep(0.0, 1.0, mix(ck.z, fk.z, smoothstep(0.35, 0.65, plaza)));
    st = mix(st, uCC[11], damp * joint * 0.55);
    float pool = smoothstep(0.5, 0.75, eg_fbm(vec2(p.x / 60.0, p.y / 95.0) + 13.0));
    st = mix(st, st * (uCC[9] / 0.72), pool * 0.22);
    st *= 0.96 + 0.08 * eg_noise(vec2(p.x * 0.11 + p.y * 0.04, p.y * 0.5 - p.x * 0.08));

    // a building's plot: dark packed earth and grit, a soft edge that reads as the shade at the wall's foot
    vec3 plot = uCC[6] * (0.88 + 0.2 * eg_noise(p * 0.7) + 0.1 * eg_noise(p * 2.3 + 5.0));
    st = mix(st, plot, smoothstep(0.25, 0.8, mk.g));

    // the kerb: a pale course of long stones along both banks of every canal
    float kd = 99.0;
    for (int i = 0; i < 6; i++) kd = min(kd, min(abs(p.y - uCanalY[i] + 1.6), abs(p.y - uCanalY[i] - 19.6)));
    float kerb = 1.0 - smoothstep(1.6, 2.3, kd);
    float kj = smoothstep(0.0, 0.5, abs(fract((p.x + floor(p.y / 3.0) * 3.0) / 7.0) - 0.5) * 7.0 - 0.1);
    st = mix(st, mix(uCC[3], uCC[7] * (0.93 + 0.1 * eg_hash(vec2(floor(p.x / 7.0), floor(p.y / 3.0)))), kj), kerb * inX);
    // (and the quay shades off a little toward the water)
    st *= 1.0 - 0.1 * (1.0 - smoothstep(2.0, 7.0, kd)) * (1.0 - kerb);

    // shade at the foot of the side walls and of the castle's face
    st *= 1.0 - 0.3 * inX * (1.0 - smoothstep(6.0, 13.0, min(p.x, 320.0 - p.x)));
    st *= 1.0 - 0.32 * (1.0 - smoothstep(74.0, 84.0, p.y)) * step(44.0, p.y) * inX;

    // the south end: the wall is down (earth and dust trodden through it) unless the boss came up by the portal
    float south = smoothstep(1330.0, 1341.0, p.y + wob) * (1.0 - uSouthWall);
    vec3 earth = uCC[10] * (0.9 + 0.2 * eg_noise(p / 3.0)) * (0.95 + 0.1 * eg_noise(p * 0.8 + 9.0));
    st = mix(st, earth, south * 0.75);
    c = mix(meadow, st, town);
    // the road out of the gap, fading into the grass
    float road = (1.0 - smoothstep(15.0, 24.0, abs(p.x - 160.0 + wob * 1.5))) * smoothstep(1342.0, 1352.0, p.y) * (1.0 - smoothstep(1420.0, 1500.0, p.y));
    c = mix(c, earth, road * 0.85);
    // the grass darkens along the outside of the walls
    float wallAO = (1.0 - smoothstep(0.0, 12.0, min(abs(p.x + 2.0), abs(p.x - 322.0)))) * (1.0 - town);
    c *= 1.0 - 0.22 * wallAO;
  }`;

// plazas and plots as a soft mask: r = plaza, g = a solid building's plot (grown by 1 px, as paintGround does)
function cityMask(m, ctx) {
  const W = m.w, H = m.h, zone = new Uint8Array(W * H);
  const fill = (x0, y0, x1, y1, v) => {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    for (let y = y0; y < y1; y++) zone.fill(v, y * W + x0, y * W + x1);
  };
  for (const f of m.foots || []) fill(f.x0 - 1, f.y0 - 1, f.x1 + 1, f.y1 + 1, 2);
  for (const p of m.plazas || []) fill(p.x0, p.y0, p.x1, p.y1, 1);
  ctx.state.zone = zone;
  return ctx.mask((x, y) => {
    // (each texel is 2 x 2 px of the zone map: the share of it that is plaza, and plot)
    const x0 = clamp(Math.floor(x - 1), 0, W - 2), y0 = clamp(Math.floor(y - 1), 0, H - 2);
    let pl = 0, ft = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const z = zone[(y0 + j) * W + x0 + i]; if (z === 1) pl++; else if (z === 2) ft++; }
    return [pl / 4, ft / 4, 0, 1];
  }, { cell: 2 });
}

// ------------------------------------------------------------------------------------------------ static scenery

const inCanal = (y, pad = 0) => CANAL_Y.some(c => y > c - pad && y < c + CANAL_H + pad);

function decorate(m, ctx) {
  const canals = m.canals || CANAL_Y.map(y => ({ y0: y, y1: y + CANAL_H, bridges: [] }));
  const noShadow = { shadows: false };
  // (a puddle is wet stone with a little sky in it, not a pool)
  // (the real look: the pane of water is glossy and mirrors the sky by itself, so it is only a dark wet patch)
  const puddle = { shadows: false, material: src => { const mt = ctx.cloneMat(src); if (mt.color) mt.color.set(REAL ? '#4c4f4d' : '#6d8590'); return mt; } };

  // the canals: quay walls, kerb stones and bed across the town, and on out under the side walls as far as anyone
  // can see; their water outside the walls (inside it is the engine's sheet, on the rules' grid)
  for (const c of canals) {
    const y = (c.y0 + c.y1) / 2;
    for (const x of [-160, 160, 480]) ctx.place('city_canal', { x, y }, noShadow);
    for (const x of [-170, 490]) ctx.place('city_canal_water', { x, y, h: WATER_H + 2.2, sx: 1.07 }, noShadow);
    for (const b of c.bridges) ctx.place('city_bridge', { x: (b.x0 + b.x1) / 2, y, sx: (b.x1 - b.x0) / 36 });
  }

  // the side walls: a tile every 49.5 px, the one with the culvert over each canal
  const arch = n => ((n % 4) + 4) % 4 === 0;
  for (let n = -5; n <= 23; n++) {
    const y = 213 + n * WALL_TILE, a = arch(n) && y > 0 && y < MH;
    ctx.place(a ? 'city_wall_side_w_arch' : 'city_wall_side_w', { x: 3, y });
    ctx.place(a ? 'city_wall_side_e_arch' : 'city_wall_side_e', { x: MW - 3, y }, noShadow);   // (its shadow falls outside)
  }

  // the south wall: broken where the boss came through (the standing gate, when it came up by the portal instead,
  // is drawn every frame so it can fade off the boss)
  if (!m.southWall) ctx.place('city_south_ruin', { x: MW / 2, y: 1343 });

  // the castle: its keep and inner curtain beyond the wall the rules know, and that wall running on past both
  // corners of the town
  ctx.place('city_castle_backdrop', { x: MW / 2, y: 0 });
  for (const x of [-22.5, -67.5, -112.5, MW + 22.5, MW + 67.5, MW + 112.5]) ctx.place('cf_wall', { x, y: 37 });

  // gutters and drains, puddles, straw: the 160 seeded marks of the 2D ground, at the same spots
  const zone = ctx.state.zone;
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(hash(i, 71) * m.w), y = Math.floor(hash(71, i) * m.h);
    if ((zone && zone[y * m.w + x] > 1) || inCanal(y, 4) || y < FRONT.bot + 4 || x < 8 || x > m.w - 9) continue;
    const r = hash(i, i), t = { x: x + 1.5, y: y + 1.5, rot: hash(i, 9) * TAU, s: 1.5 + hash(i, 4) * 0.5 };
    if (r < 0.25) ctx.place('city_puddle', t, puddle);
    else if (r < 0.5) ctx.place('city_straw', t, noShadow);
    else if (r < 0.6) ctx.place('city_drain', { ...t, rot: 0, s: 1.3 }, noShadow);
  }

  // over the walls: trees in loose rows, thicker further out, bushes and flowers along the foot of the wall
  // (few kinds, and only the row nearest the wall casts shadows: every kind × chunk × shadow pass is a draw call)
  // (an oak is 3k triangles, a pine 0.8k, a bush 0.7k: mostly pines, and the big chunks draw half of them at once)
  const tree = (k, row) => row < 1 ? (hash(k, 40) < 0.14 ? 'oak_1' : 'pine_1') : hash(k, 30) < 0.5 ? 'pine_2' : 'pine_3';
  // (the real look's trees are four times the triangles: the row at the wall stands as it is, the rows behind it thin out)
  const thin = (k, row) => REAL && row >= 1 && hash(k, 77) < (row >= 2 ? 0.66 : 0.5);
  const low = k => hash(k, 8) < 0.3 ? 'bush_1' : hash(k, 8) < 0.5 ? 'bush_2' : 'flowers_1';
  let n = 0;
  for (const side of [-1, 1]) {
    for (let y = -150; y < MH + 90; y += 15) {
      for (let k = 0; k < 3; k++) {
        n++;
        if (hash(n, 1) < 0.32) continue;
        const d = 13 + k * 21 + hash(n, 2) * 14, x = side < 0 ? -d : MW + d, yy = y + (hash(n, 3) - 0.5) * 13;
        if (inCanal(yy, 13)) continue;
        if (yy < 92 && yy > 24 && d < 150) continue;                        // (the castle's wall runs through here)
        if (yy <= 24 && d < 118) continue;                                  // (and its yard)
        if (thin(n, k)) continue;
        ctx.place(tree(n, k), { x, y: yy, rot: hash(n, 4) * TAU, s: 0.85 + hash(n, 5) * 0.35 + k * 0.04 }, k >= 1 ? noShadow : undefined);
      }
      for (let k = 0; k < 2; k++) {
        n++;
        const d = 9 + hash(n, 6) * 14, x = side < 0 ? -d : MW + d, yy = y + hash(n, 7) * 15;
        if (inCanal(yy, 6) || (yy < 92 && yy > -160) || hash(n, 12) < 0.35) continue;
        ctx.place(low(n), { x, y: yy, rot: hash(n, 10) * TAU, s: 1.1 + hash(n, 11) * 0.8 }, noShadow);
      }
    }
  }
  // south of the broken wall: low things only (the camera looks in from here), trees well back, the road left clear
  for (let x = -90; x < MW + 90; x += 11) {
    for (let k = 0; k < 4; k++) {
      n++;
      const xx = x + hash(n, 2) * 10, y = 1360 + k * 17 + hash(n, 3) * 12;
      if (Math.abs(xx - 160) < 30 || hash(n, 1) < 0.35) continue;
      if (k >= 2) { if (!thin(n, k - 1)) ctx.place(tree(n, k), { x: xx, y: y + 6, rot: hash(n, 4) * TAU, s: 0.85 + hash(n, 5) * 0.3 }, noShadow); }
      else ctx.place(low(n), { x: xx, y, rot: hash(n, 10) * TAU, s: 1 + hash(n, 11) * 0.8 }, noShadow);
    }
  }
  // behind the keep
  for (let x = -100; x < MW + 100; x += 19) for (let k = 0; k < 2; k++) {
    n++;
    if (thin(n, 1)) continue;
    ctx.place(tree(n, 1 + k), { x: x + hash(n, 2) * 10, y: -150 - k * 16 - hash(n, 3) * 10, rot: hash(n, 4) * TAU, s: 1 + hash(n, 5) * 0.4 }, noShadow);
  }
}

// grass only outside the walls (and not in the canals' outflow, on the road, or under the castle)
function grass(m, ctx) {
  ctx.scatterGrass((x, y) => {
    if (inCanal(y, 3)) return 0;
    if (y > MH + 6) return Math.abs(x - 160) < 22 ? 0 : 1;
    if (x > -5 && x < MW + 5) return 0;
    if (y < 96 && x > -140 && x < MW + 140) return 0;
    return 1;
  }, { rate: REAL ? 0.012 : 0.024 });   // (the real look plants four tufts for each of these)
}

// ------------------------------------------------------------------------------------------------ the module

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#5c3f39' },
  storybook: {
    background: '#e6d3bd', fog: '#e9d6c0', sky: ['#6f95c8', '#bfc9dc', '#f6dcb8'],
    hemi: ['#cdd3ee', '#8a7a62', 1.02], sun: ['#ffd8a2', 2.55], fill: ['#b9b6f0', 0.42],
    beyond: MEADOW_COLS.storybook[8],
    cloudShadows: 0.7,
    dust: ['#857c6c', '#b3a892', '#dcd2bd'], foot: '#e6dcc8', clod: '#5e574b', crack: ['#3a352e', '#5e574b'],
    leaves: ['#8f8876', '#bdb39b', '#7a5a3a', '#d6d0bb', '#6f6a5f'], grit: true,
  },
  moonrise: {
    fog: '#463255', hemi: ['#99bcff','#6b2e50', 1.02], sun: ['#ffdea4', 2.65], fill: ['#8bbaff', .54],
    beyond: MEADOW_COLS.moonrise[8],
    cloudShadows: 0.7,
    dust: ['#857c6c', '#b3a892', '#dcd2bd'], foot: '#e6dcc8', clod: '#5e574b', crack: ['#3a352e', '#5e574b'],
    leaves: ['#526482', '#8296b9', '#d99960', '#ecc492', '#564968'], grit: true,
  },
};

// The real look (js/look3d.js) is drawn on the Storybook style: its light for this level, over that style's.
// the real look: the sun stands behind the rows as the camera sees them, so every street front is in shade.
// What lights them is the sky and the glow of the sunlit cobbles opposite: more sky, and the fill light (which
// comes from the south-east, low) turned into that warm bounce
const realLight = REAL ? { ...lighting.storybook, ...{ env: 0.9, hemiReal: 0.6, sunReal: 1.25, exposure: 1.0, fill: ['#f3dfc2', 3.2] } } : null;

export default {
  id: 'city',
  // one chunk for the whole map: with two (960) the middle third of the town drew both, 50 draw calls more than the
  // ends; one costs the ends 0.2 to 0.35 M triangles more (trees and grass along the whole wall) and no calls
  chunk: 4096,
  // (env_farms.glb: the hens' rigid and dead models; env.glb with the trees loads at boot)
  assets: ['env_city.glb', 'critter_city_folk.glb', 'critter_rat.glb', 'critter_chicken.glb', 'env_farms.glb'],
  get palette() { return realLight || lighting[style]; },

  ground(m, ctx) {
    const T = ctx.THREE;
    return {
      key: 'city',
      uniforms: {
        uSeed: { value: 3.7 }, uGC: { value: MEADOW_COLS[style].map(c => new T.Color(c)) },
        uCC: { value: GROUND_COLS[style].map(c => new T.Color(c)) },
        uCanalY: { value: (m.canals || []).map(c => c.y0).concat(Array(6).fill(-9999)).slice(0, 6) },
        uCityMask: { value: cityMask(m, ctx) },
        uSouthWall: { value: m.southWall ? 1 : 0 },
      },
      fragmentHead: GROUND_HEAD,
      color: GROUND_GLSL,
    };
  },
  decorate, grass,

  props: CITY_PROPS,
  critters: CITY_CRITTERS,
  corpses: CITY_CORPSES,

  // the engine's water sheet, sunk to the canals' level. Its grid is the rules' (6 px cells); the row either side of
  // a canal counts as water too so the sheet runs in under the quay walls, and the cells under a bridge are water
  // (the rules call them filled: that is the bridge, which is its own model)
  water: {
    // (the real look: a town canal, green and still, not a mountain stream)
    h: WATER_H, ...(REAL ? { shallow: '#4f7f7c', deep: '#2b5257', foam: '#c9d6c6' } : { shallow: '#5f9aa6', deep: '#356a7c', foam: '#d9ece4' }),
    cell(g, i, j, v) {
      const cs = g.water.cs, y = (j + 0.5) * cs, x = (i + 0.5) * cs;
      for (const c of g.map.canals || []) {
        if (y < c.y0 - cs || y > c.y1 + cs) continue;
        if (y < c.y0 || y > c.y1) return 1;
        if (v === 2 && c.bridges.some(b => x > b.x0 && x < b.x1)) return 1;
        return v;
      }
      return v;
    },
  },

  // world3d calls this between its batches' begin and end: the only place a module's own api.put() instances count
  // (under() is too early, over() too late)
  worldSync(g, api, dt, t) {
    drawRuins(g, api);
    drawBreaches(g, api);
    drawFills(g, api);
    drawTorches(g, api, t);
    // the south gate (only when the boss arrived by the portal): it stands between the camera and the start
    if (g.map.southWall && api.seenBox(MW / 2, 1343, 60)) api.put('city_south_gate', { x: MW / 2, y: 1343, fade: g.boss.y > 1296 ? 0.4 : 1 });
  },
  over(g, ctx, dt, t) {
    drawLights(g, ctx, t);
    drawSpout(g, ctx, t);
  },
};
