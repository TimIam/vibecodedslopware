import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
// The Endgame is 3D, Level 7: THE CASTLE. The 2D level (the-endgame-is-me/js/levels/castle.js) rebuilt from the same
// state: the curtain wall and the keep as 220 blocks whose sides are chosen by the same edge rule as the 2D sprites,
// the ten towers, the gate, the keep tower on its drum of sixteen wedges, the yard (the city set), the moat and its
// drawbridge, the road, and what falls: topples, heaps, ruins, rubble in the moat. Everything is read from g.props,
// g.cs, g.ruins and g.water every frame; nothing is written to g. See docs/level-castle.md.

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { MEADOW_HEAD, MEADOW_GLSL } from './generic.js';
import { REAL } from '../look3d.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const fract = v => v - Math.floor(v);

// ------------------------------------------------------------------------------------------------ the layout
// (the 2D file's constants: castle.js:30-56)

const MW = 320, MH = 452;
const X0 = 40, Y0 = 64, C = 10, COLS = 24, ROWS = 28;         // the castle grid: x 40..280, y 64..344
const X1 = X0 + COLS * C, Y1 = Y0 + ROWS * C;
const MOAT = { y0: 378, y1: 396 }, BRIDGE = { x0: 144, x1: 180 };
const KEEP = { c0: 6, c1: 17, r0: 4, r1: 11 };
const SECT = 16;
// heights of the models (assets/README-castle.md): the walk and the merlon tops
const WALL_TOP = 17.2, KEEP_TOP = 25.2, TOWER_H = 34, TOWER40_H = 39, BASE_TOP = 34, DONJON_H = 49, PLINTH_TOP = 22;
// a part authored on the south side goes to side N, E, S, W with these turns
const SIDE_ROT = [PI, PI / 2, 0, -PI / 2];
const NEIGH = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const SFX = ['', '__stage1', '__stage2'];
const stageOf = p => { const k = p.maxhp > 0 ? p.hp / p.maxhp : 1; return k < 0.34 ? 2 : k < 0.67 ? 1 : 0; };
const FOLK = ['#7a3a2a', '#3a5a7a', '#5a6a2a', '#8a6a3a', '#6a3a6a', '#9a8a6a'];

// ------------------------------------------------------------------------------------------------ the city set
// The yard is the city's: the city module's exported specs (CITY_PROPS, CITY_CRITTERS, CITY_CORPSES) are laid over
// the mapping below (assets/README-city.md), which is what is used when that module is missing or broken.

let CITY_PROPS = null, CITY_CRITTERS = null, CITY_CORPSES = null;
try {
  const mod = await import('./city.js');
  const table = o => o && typeof o === 'object' ? o : null;
  CITY_PROPS = table(mod.CITY_PROPS || mod.cityProps);
  CITY_CRITTERS = table(mod.CITY_CRITTERS || mod.cityCritters);
  CITY_CORPSES = table(mod.CITY_CORPSES || mod.cityCorpses);
} catch { /* the city module is not there (or is broken): the mapping below */ }

const first = (api, ...names) => { for (const n of names) if (n && api.has(n)) return n; return null; };
const seedYaw = p => hash((p.seed || 0) % 9973, 3) * TAU;
// house, shop, pub: a narrow (24) and a wide (42) model, stretched to the plot
const stripSize = w => w < 33 ? 'n' : 'w';
// (a per-axis scale that still multiplies as a number: world3d works out a prop's fade height with tall * scale)
class Scale3 extends Array { valueOf() { return this[1]; } }
const scale3 = (x, y, z) => { const s = new Scale3(3); s[0] = x; s[1] = y; s[2] = z; return s; };
const stripScale = p => scale3(p.w / (p.w < 33 ? 24 : 42), 1, p.h / 24);
const bigScale = p => scale3(p.w / 40, 1, p.h / 48);
function building(names, scale) {
  return {
    yaw: 0, fall: 'squash', scale,
    model(p, g, api) {
      if (p.state === 'gone') return false;
      const n = names(p, p.state === 'down' ? 'down' : stageOf(p));
      return first(api, ...(Array.isArray(n) ? n : [n])) ?? (p.state === 'down' ? false : null);
    },
  };
}
const OWN_CITY_PROPS = {
  city_house: building((p, st) => { const z = stripSize(p.w), v = (p.v ?? p.seed % 3) + 1; return st === 'down' ? null : [`city_house_${z}_${v}${SFX[st]}`, `city_house_${z}_${v}`, `city_house_${z}_1`]; }, stripScale),
  city_shop: building((p, st) => { const z = stripSize(p.w), a = p.seed % 4 + 1; return st === 'down' ? `city_shop_${z}__down` : st === 2 ? [`city_shop_${z}__stage2`, `city_shop_${z}_${a}__stage1`, `city_shop_${z}_${a}`] : [`city_shop_${z}_${a}${SFX[st]}`, `city_shop_${z}_${a}`]; }, stripScale),
  city_pub: building((p, st) => { const z = stripSize(p.w); return st === 'down' ? `city_pub_${z}__down` : [`city_pub_${z}${SFX[st]}`, `city_pub_${z}`]; }, stripScale),
  city_inn: building((p, st) => st === 'down' ? 'city_inn__down' : [`city_inn${SFX[st]}`, 'city_inn'], bigScale),
  city_chapel: building((p, st) => st === 'down' ? null : [`city_chapel${SFX[st]}`, 'city_chapel'], bigScale),
  city_fountain: { yaw: 0, fall: 'squash', fade: false, model: (p, g, api) => p.state !== 'up' ? false : first(api, `city_fountain${SFX[stageOf(p)]}`, 'city_fountain') },
  city_tent: {
    yaw: 0, fall: 'squash', fade: false, downYaw: p => (hash((p.seed || 0) % 9973, 7) - 0.5) * 0.9,
    model: (p, g, api) => { const v = ((p.v ?? p.seed ?? 0) % 4) + 1; return p.state === 'gone' ? false : p.state === 'down' ? first(api, `city_tent_${v}__down`) ?? false : first(api, `city_tent_${v}`, 'city_tent_1'); },
  },
  city_stall: {
    yaw: 0, fall: 'squash', fade: false, downYaw: 0,
    model: (p, g, api) => p.state === 'gone' ? false : p.state === 'down' ? first(api, `city_stall__down_${p.seed % 3 + 1}`, 'city_stall__down_1') ?? false : first(api, 'city_stall'),
  },
  city_lamp: { yaw: 0, fade: false, fall: 'tip', model: (p, g, api) => p.state === 'up' ? first(api, 'city_lamp') : false },
  city_rubble: { model: (p, g, api) => first(api, `city_rubble_${p.seed % 4 + 1}`, 'city_rubble_1') },
};
const OWN_CITY_CRITTERS = {
  city_folk: { scale: 1.2, tintRoles: c => ({ cloth_main: FOLK[(c.col || 0) % FOLK.length] }), variantKey: c => 'c' + ((c.col || 0) % FOLK.length) },
  rat: { rigid: true, hop: 0.5, scale: 1.05 },
};

// The folk's tunics and the rats' coats. The engine's `tintRoles` sets material colours, but a critter is loaded as one
// merged mesh with its colours baked into the vertices (assets3d mergeSkinnedParts), so every one of them came out in
// the model's own olive tunic. Done here instead, once per view (the views are pooled per variantKey = per colour):
// the vertices of that role (geometry.userData.roleRanges) are recoloured in a copy of the geometry, kept per colour.
const RAT_FUR = ['#2a262a', '#6a4a30'];
const recoloured = new WeakSet(), tintGeos = new Map(), _tc = new THREE.Color();
function recolour(view, role, hex) {
  if (!view || view.placeholder || !view.inst?.scene || recoloured.has(view)) return;
  recoloured.add(view);
  view.inst.scene.traverse(o => {
    const src = o.geometry, rr = o.isMesh && src?.userData?.roleRanges, col = src?.attributes?.color;
    if (!rr || !col) return;
    const rg = rr.find(r => r.role === role && r.baked);
    if (!rg) return;
    const key = src.uuid + hex;
    let geo = tintGeos.get(key);
    if (!geo) {
      geo = src.clone();
      const a = geo.attributes.color, end = Math.min(a.count, rg.start + rg.count);
      // (keep the modelled shading: scale every vertex by the new colour over the role's mean colour)
      let mr = 0, mg = 0, mb = 0, n = 0;
      for (let i = rg.start; i < end; i++) { mr += a.getX(i); mg += a.getY(i); mb += a.getZ(i); n++; }
      _tc.set(hex);
      const kr = n && mr > 0 ? _tc.r * n / mr : 1, kg = n && mg > 0 ? _tc.g * n / mg : 1, kb = n && mb > 0 ? _tc.b * n / mb : 1;
      for (let i = rg.start; i < end; i++) a.setXYZ(i, a.getX(i) * kr, a.getY(i) * kg, a.getZ(i) * kb);
      a.needsUpdate = true;
      tintGeos.set(key, geo);
    }
    o.geometry = geo;
  });
}
const YARD_CRITTERS = { ...OWN_CITY_CRITTERS, ...(CITY_CRITTERS || {}) };
{
  const wrap = (kind, role, hexOf) => {
    const sp = YARD_CRITTERS[kind];
    if (!sp || sp.rigid) return;
    const own = sp.clip;
    YARD_CRITTERS[kind] = { ...sp, clip(c, g, st, v) { try { recolour(v, role, hexOf(c)); } catch { /* the model's own colour */ } return own ? own(c, g, st, v) : null; } };
  };
  wrap('city_folk', 'cloth_main', c => FOLK[(c.col || 0) % FOLK.length]);
  wrap('rat', 'fur', c => RAT_FUR[c.col ? 1 : 0]);
}

// ------------------------------------------------------------------------------------------------ this frame

// set in under(), read by the prop specs and worldSync (they are called inside the same frame of the same state)
let cur = null;
let lastNow = 0;
const fades = new WeakMap();      // prop → its dither fade, eased
const bannerOf = new WeakMap();   // topple → was it a gate tower (it had a banner)
const WHITE = new THREE.Color(1, 1, 1), FLASH = new THREE.Color(1.9, 1.9, 1.9);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const NOSHADOW = { shadow: false };
const XAX = new THREE.Vector3(1, 0, 0), BANNER_POLE = [29.3, 15.75];   // (real look: the banner pole's height, and how far south of the tower's middle)

// does the sight line from the camera to (tx, th, ty) pass through the box x0..x1, 0..top, z0..z1? (world3d's test)
function blocks(cam, tx, th, ty, x0, x1, top, z0, z1) {
  const o = [cam.x, cam.y, cam.z], d = [tx - cam.x, th - cam.y, ty - cam.z], lo = [x0, 0, z0], hi = [x1, top, z1];
  let t0 = 0, t1 = 0.97;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo[i] || o[i] > hi[i]) return false; continue; }
    let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
    if (a > b) { const s = a; a = b; b = s; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  return true;
}
// the dither fade of a standing thing w × d on the ground and `top` high: 30% when it hides the boss, 45% when it
// hides the aim point, eased (as world3d does for the props it draws itself)
function fadeOf(p, w, d, top) {
  const F = cur;
  if (!F?.cam) return 1;
  const b = F.g.boss, cam = F.cam;
  let to = 1;
  if (top >= 8 && p.y > b.y - 30) {
    const hw = w / 2, hd = d / 2;
    if ((blocks(cam, b.x, 2.5, b.y, p.x - hw - 8, p.x + hw + 8, top, p.y - hd - 2, p.y + hd + 2) || blocks(cam, b.x, 9, b.y, p.x - hw - 8, p.x + hw + 8, top, p.y - hd - 2, p.y + hd + 2)) && Math.hypot(p.x - b.x, p.y - b.y) > 3) to = 0.3;
    else if (F.aim && blocks(cam, F.aim.mx, 1, F.aim.my, p.x - hw - 3, p.x + hw + 3, top, p.y - hd - 1, p.y + hd + 1)) to = 0.45;
  }
  // heroes fighting from behind it (the camera looks down at 52 degrees: what is `top` high hides top * 0.78 north)
  if (to > 0.55 && top >= 8 && hidesFighter(p.x, p.y, w, d, (top - 3) * 0.78)) to = 0.55;
  let f = fades.get(p) ?? 1;
  f += (to - f) * Math.min(1, F.wdt * 9);
  if (f > 0.99 && to === 1) f = 1;
  fades.set(p, f);
  return f;
}
// Who a wall or a roof may be hiding: the heroes and adds that are in the fight. The garrisons standing at their posts
// do not count (they stand behind the yard's houses from the first frame: the city's rule, which counts everyone,
// left the chapel and a house as ghosts for the whole level); they show once they engage.
const hidPts = [];
function gatherHidden(g) {
  hidPts.length = 0;
  for (const u of g.units || []) if (!u.dead && !u.gone && u.state !== 'post') hidPts.push(u.x, u.y);
  for (const a of g.adds || []) if (!a.dead) hidPts.push(a.x, a.y);
}
// is one of them in the strip the thing hides from the game camera (its own depth and `reach` north of it)?
function hidesFighter(x, y, w, d, reach) {
  const hw = w / 2 + 1.5, y1 = y + d / 2 - 1, y0 = y - d / 2 - reach;
  for (let i = 0; i < hidPts.length; i += 2) if (Math.abs(hidPts[i] - x) < hw && hidPts[i + 1] > y0 && hidPts[i + 1] < y1) return true;
  return false;
}
const yardFade = (p, g) => (cur?.g === g ? hidesFighter(p.x, p.y, p.w, p.h, p.h > 30 ? 15 : 11) : false) ? 0.42 : 1;
const hitX = p => p.x + (p.hitT > 0.07 ? 0.6 : 0);            // (2D: the sprite jogs a pixel when it is hit)
const hitC = p => p.hitT > 0 ? FLASH : WHITE;

// the yard's set: the city's specs over the own ones; the buildings fade for fighters only (yardFade)
const YARD_PROPS = { ...OWN_CITY_PROPS, ...(CITY_PROPS || {}) };
for (const k of ['city_house', 'city_shop', 'city_pub', 'city_inn', 'city_chapel']) if (YARD_PROPS[k]) YARD_PROPS[k] = { ...YARD_PROPS[k], fadeFor: yardFade };

// ------------------------------------------------------------------------------------------------ the real look
// (js/look3d.js; assets-real/README-castle.md.) Everything in this section, and every other line that reads REAL, is
// the stylized-realism look only: the toon look does not come here.

// Where the real models' torches and candlelit windows are, in each model's own frame: [x east, y south, height,
// 1 for a torch | 0 for a window].
// Printed by blender-real/env_castle.py (the line that starts LIGHTS); paste it here after a rebuild.
const LIGHTS = REAL ? /*LIGHTS*/{"castle_wall_face_1__stage1":[[1.2,4.0,6.2,1]],"castle_wall_face_1__stage2":[[1.2,4.0,6.2,1]],"castle_wall_face_2__stage1":[[-1.8,4.0,7.0,1]],"castle_wall_face_2__stage2":[[-1.8,4.0,7.0,1]],"castle_wall_face_3__stage1":[[2.2,4.0,6.4,1]],"castle_wall_face_3__stage2":[[2.2,4.0,6.4,1]],"castle_wall_face_4__stage1":[[-0.6,4.0,5.7,1]],"castle_wall_face_4__stage2":[[-0.6,4.0,5.7,1]],"castle_wall_broken_1":[[2.2,3.2,5.1,1]],"castle_wall_broken_2":[[-2.2,3.2,5.2,1]],"castle_wall_broken_3":[[2.3,3.2,4.5,1]],"castle_wall_broken_4":[[0.0,3.2,1.8,1]],"castle_keep_face_1__stage1":[[-1.4,4.0,9.8,1]],"castle_keep_face_1__stage2":[[-1.4,4.0,9.8,1]],"castle_keep_face_2":[[0.0,5.3,13.6,0]],"castle_keep_face_2__stage1":[[0.0,5.3,13.6,0],[-0.6,4.0,6.2,1]],"castle_keep_face_2__stage2":[[0.0,5.3,13.6,0],[-0.6,4.0,6.2,1]],"castle_keep_face_3__stage1":[[1.1,4.0,7.9,1]],"castle_keep_face_3__stage2":[[1.1,4.0,7.9,1]],"castle_keep_face_4__stage1":[[1.0,4.0,6.5,1]],"castle_keep_face_4__stage2":[[1.0,4.0,6.5,1]],"castle_keep_broken_1":[[2.2,3.2,5.1,1],[-2.2,3.2,15.7,1]],"castle_keep_broken_2":[[-2.2,3.2,5.2,1],[2.3,3.2,15.0,1]],"castle_keep_broken_3":[[2.3,3.2,4.5,1],[0.0,3.2,12.3,1]],"castle_keep_broken_4":[[0.0,3.2,1.8,1],[2.2,3.2,15.6,1]],"castle_gate":[[-9.0,10.9,8.3,1],[9.0,10.9,8.3,1]],"castle_gate__stage1":[[-9.0,10.9,8.3,1],[9.0,10.9,8.3,1]],"castle_gate__stage2":[[-9.0,10.9,8.3,1],[9.0,10.9,8.3,1]],"castle_tower_flat__stage2":[[-6.4,12.3,6.0,1]],"castle_tower_flat40__stage2":[[-9.3,16.4,6.0,1]],"castle_tower_cone__stage2":[[-6.4,12.3,6.0,1]],"castle_tower_banner":[[11.7,8.9,18.1,0],[-11.7,8.9,18.1,0]],"castle_tower_banner__stage1":[[11.7,8.9,18.1,0],[-11.7,8.9,18.1,0]],"castle_tower_banner__stage2":[[11.7,8.9,18.1,0],[-11.7,8.9,18.1,0],[-6.4,12.3,6.0,1]],"castle_tower_donjon":[[0.0,14.2,7.2,0],[10.7,9.4,7.2,0],[-10.7,9.4,7.2,0]],"castle_tower_donjon__stage1":[[0.0,14.2,7.2,0],[10.7,9.4,7.2,0],[-10.7,9.4,7.2,0]],"castle_tower_donjon__stage2":[[0.0,14.2,7.2,0],[10.7,9.4,7.2,0],[-6.2,11.9,6.0,1]],"castle_base_plinth":[[-15.0,20.2,12.1,0],[15.0,20.2,12.1,0]],"castle_base_wedge_0":[[7.7,-0.5,30.1,1]],"castle_base_wedge_2":[[2.5,7.3,30.1,1]],"castle_base_wedge_3":[[3.4,6.9,30.1,1]],"castle_base_wedge_5":[[-5.8,5.1,30.1,1]],"castle_base_wedge_6":[[-5.1,5.8,30.1,1]],"castle_base_wedge_8":[[-6.9,-3.4,30.1,1]],"castle_base_wedge_9":[[-7.3,-2.5,30.1,1]],"castle_base_wedge_11":[[0.5,-7.7,30.1,1]],"castle_base_wedge_12":[[-0.5,-7.7,30.1,1]],"castle_base_wedge_14":[[7.3,-2.5,30.1,1]],"castle_base_wedge_15":[[6.9,-3.4,30.1,1]],"castle_base":[[-15.0,20.2,12.1,0],[15.0,20.2,12.1,0]],"castle_plinth":[[-15.0,20.2,12.1,0],[15.0,20.2,12.1,0]],"castle_keep_door":[[-6.8,1.0,8.3,1],[6.8,1.0,8.3,1]]}/*LIGHTS*/ : {};
// a block part authored on the south side, turned to side N, E, S, W: its own [x, y south] in the world
const SIDE_XY = [(x, y) => [-x, -y], (x, y) => [y, -x], (x, y) => [x, y], (x, y) => [-y, x]];
// a torch (a small bright heart in a wide soft halo, guttering) or a lit window (a steady warm haze on the glass)
function lightAt(x, h, y, seed, window) {
  const glow = cur?.ctx?.glow;
  if (!glow) return;
  if (window) { glow.add(x, h, y, '#ffc468', 0.3, 5.2); return; }
  const t = cur.t || 0, fl = 0.78 + 0.22 * Math.sin(t * 9.1 + seed) * Math.sin(t * 5.3 + seed * 0.7);
  glow.add(x, h, y, '#ff9c3c', 0.34 * fl, 7.5);
  glow.add(x, h + 0.15 * fl, y, '#ffe0a0', 0.9, 1.5 + 0.3 * fl);
}
// the lights of a model standing at x, y (height h), turned to a side (0..3) or not at all (-1)
function lightsOf(name, x, y, h, side, seed) {
  const L = LIGHTS[name];
  if (!L) return;
  for (let i = 0; i < L.length; i++) {
    const q = side >= 0 ? SIDE_XY[side](L[i][0], L[i][1]) : L[i];
    lightAt(x + q[0], h + L[i][2], y + q[1], seed + i * 2.3, L[i][3] !== 1);
  }
}
// a block from parts, so that no stone is drawn on a side that stands against another block: the walk (or the lead
// roof) on its dark body, and for every side that is an edge its masonry and its battlements, or the wall in section
// where the neighbour fell. The south side's face is the toon block's variant (seed % 4: the loop, the lit window).
function drawBlockReal(p, g, api, base, st, x, color, fade) {
  const keep = base === 'castle_keep', sfx = SFX[st], v = p.seed % 4;
  api.put(first(api, `${base}_cap_${v % 2 + 1}${sfx}`, `${base}_cap_1`), { x, y: p.y, color, fade });
  const cs = g.cs, grid = cs?.cell && p.gc != null, room = grid ? ((p.gc * 3 + p.gr * 5) % 8) % 4 + 1 : 1;
  for (let i = 0; i < 4; i++) {
    const e = grid ? edge(cs, p.gc, p.gr, NEIGH[i][0], NEIGH[i][1]) : 1;
    if (e === 0) continue;
    const t = { x, y: p.y, rot: SIDE_ROT[i], color, fade };
    if (e === 2 && i !== 0) {
      const name = first(api, `${base}_broken_${room}`, `${base}_broken_1`);
      if (name) { api.put(name, t, NOSHADOW); lightsOf(name, x, p.y, 0, i, p.seed + i); }
      continue;
    }
    // (a torn north side is never seen from the south: plain masonry closes it)
    const fv = e === 2 ? (keep ? 0 : 1) : i === 2 ? v : ((p.seed >> 2) + i) % 4;
    const face = first(api, `${base}_face_${fv + 1}${e === 2 ? '' : sfx}`, `${base}_face_${fv + 1}`);
    if (face) { api.put(face, t, NOSHADOW); lightsOf(face, x, p.y, 0, i, p.seed); }
    // (the battlements cast their shadows on the walk in this look)
    if (e === 1) api.put(first(api, `${base}_merlons${st === 2 ? '__stage2' : ''}`, `${base}_merlons`), t);
  }
  return true;
}

// ------------------------------------------------------------------------------------------------ blocks

const standing = (cs, c, r) => { const p = c >= 0 && r >= 0 && c < COLS && r < ROWS ? cs.cell[r * COLS + c] : null; return p && p.state === 'up' ? p : null; };
const wasThere = (cs, c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && cs.orig?.[r * COLS + c] === 1;
// one side of a block: 0 joined to a standing neighbour, 1 an outer edge (battlements), 2 broken (the neighbour fell).
// castle.js edges(): the keep's tower counts as the base it stands on.
function edge(cs, c, r, dc, dr) {
  const q = standing(cs, c + dc, r + dr), tower = !!q && q.kind === 'castle_tower';
  if (tower && q.donjon && cs.base) return cs.base.state === 'up' ? 0 : 2;
  return q && !tower ? 0 : wasThere(cs, c + dc, r + dr) && !tower ? 2 : 1;
}

function drawBlock(p, g, api) {
  if (p.state !== 'up') return true;
  const keep = p.kind === 'castle_keep', base = keep ? 'castle_keep' : 'castle_wall', st = stageOf(p);
  const core = first(api, `${base}_${p.seed % 4 + 1}${SFX[st]}`, `${base}_${p.seed % 4 + 1}`, `${base}_1`);
  if (!core) return false;                                     // (no models: the engine's box)
  const x = hitX(p), color = hitC(p), fade = fadeOf(p, p.w || C, p.h || C, keep ? KEEP_TOP : WALL_TOP);
  if (REAL && api.has(base + '_cap_1') && api.has(base + '_face_1')) return drawBlockReal(p, g, api, base, st, x, color, fade);
  api.put(core, { x, y: p.y, color, fade });
  const cs = g.cs;
  if (!cs?.cell || p.gc == null) return true;
  const room = ((p.gc * 3 + p.gr * 5) % 8) % 4 + 1;
  for (let i = 0; i < 4; i++) {
    const e = edge(cs, p.gc, p.gr, NEIGH[i][0], NEIGH[i][1]);
    if (e === 1) api.put(first(api, `${base}_merlons${st === 2 ? '__stage2' : ''}`, `${base}_merlons`), { x, y: p.y, rot: SIDE_ROT[i], color, fade }, NOSHADOW);
    // (the north side's torn face is never seen from the south)
    else if (e === 2 && i !== 0) api.put(first(api, `${base}_broken_${room}`, `${base}_broken_1`), { x, y: p.y, rot: SIDE_ROT[i], color, fade }, NOSHADOW);
  }
  return true;
}

// ------------------------------------------------------------------------------------------------ towers, drum, plinth

function towerName(p) {
  return p.donjon ? 'castle_tower_donjon' : p.roof === 'cone' ? 'castle_tower_cone' : p.banner ? 'castle_tower_banner' : (p.w || 30) >= 40 ? 'castle_tower_flat40' : 'castle_tower_flat';
}
function drawTower(p, g, api) {
  if (p.state !== 'up') return true;
  const base = towerName(p), name = first(api, base + SFX[stageOf(p)], base, 'castle_tower_flat');
  if (!name) return false;
  const onDrum = p.donjon && g.cs?.base?.state === 'up', h = onDrum ? BASE_TOP : 0;
  const top = p.donjon ? h + DONJON_H : p.roof === 'cone' ? 56 : (p.w || 30) >= 40 ? 42 : 37;
  // (the keep's tower is 28 across on its 40 × 40 cells)
  const w = p.donjon ? 30 : p.w || 30;
  const x = hitX(p), color = hitC(p), fade = fadeOf(p, w, w, top);
  api.put(name, { x, y: p.y, h, color, fade });
  if (REAL) {
    // candlelight in the loops (the gate towers', the keep tower's) and the torch in a tower's breach
    lightsOf(name, x, p.y, h, -1, p.x);
    // the banner stirs: the whole cloth swings a little about its pole
    if (p.banner) {
      const t = cur?.t || 0, a = Math.sin(t * 1.3 + p.x) * 0.034 - 0.008 + Math.sin(t * 2.9 + p.x * 0.7) * 0.011;
      _q2.setFromAxisAngle(XAX, a);
      _ax.set(0, BANNER_POLE[0], BANNER_POLE[1]).applyQuaternion(_q2);
      api.put('castle_banner', { x, y: p.y + BANNER_POLE[1] - _ax.z, h: BANNER_POLE[0] - _ax.y, q: _q2, color, fade }, NOSHADOW);
    }
  } else if (p.banner) api.put('castle_banner', { x, y: p.y, color, fade }, NOSHADOW);
  // a ballista on every flat top, turned on the boss; it kicks back when its bolt leaves
  if (!p.donjon && p.roof !== 'cone' && api.has('castle_ballista')) {
    const b = g.boss, a = Math.atan2(b.y - p.y, b.x - p.x);
    let kick = 0;
    for (const s of g.shots || []) {
      if (s.kind !== 'bolt' || !(s.t < 0.3)) continue;
      if (Math.hypot(s.x - s.vx * s.t - p.x, s.y - s.vy * s.t - (p.y + p.h / 2)) < 4) kick = Math.max(kick, 1 - s.t / 0.3);
    }
    api.put('castle_ballista', { x: x - Math.cos(a) * kick * 1.6, y: p.y - Math.sin(a) * kick * 1.6, h: (p.w || 30) >= 40 ? TOWER40_H : TOWER_H, rot: -a, color, fade }, NOSHADOW);
  }
  return true;
}

function drawBase(p, g, api) {
  if (p.state !== 'up') return true;
  const x = hitX(p), color = hitC(p), fade = fadeOf(p, 40, 40, 37.2), cuts = p.cuts;
  const whole = !cuts || !cuts.some(v => v <= 0);
  if (REAL) lightsOf('castle_base_plinth', x, p.y, 0, -1, 3);
  if ((whole || !api.has('castle_base_plinth')) && api.has('castle_base')) { api.put('castle_base', { x, y: p.y, color, fade }); return true; }
  if (!api.has('castle_base_plinth')) return false;
  api.put('castle_base_plinth', { x, y: p.y, color, fade });
  if (REAL && api.has('castle_base_core')) api.put('castle_base_core', { x, y: p.y, color, fade });   // (what the keep tower stands on once wedges are out)
  // (wedge k spans k/16 .. (k+1)/16 of a turn; the models are authored in place)
  for (let k = 0; k < SECT; k++) {
    if (cuts[k] > 0) {
      api.put(`castle_base_wedge_${k}`, { x, y: p.y, color, fade });
      // (real look: the torch on a wedge's cut face, where the wedge next to it is gone)
      if (REAL && (!(cuts[(k + 1) % SECT] > 0) || !(cuts[(k + SECT - 1) % SECT] > 0))) lightsOf(`castle_base_wedge_${k}`, x, p.y, 0, -1, k);
    } else api.put(`castle_base_debris_${k}`, { x, y: p.y, color, fade }, NOSHADOW);
  }
  return true;
}
function drawPlinth(p, g, api) {
  if (p.state !== 'up') return true;
  const name = first(api, 'castle_plinth' + SFX[stageOf(p)], 'castle_plinth');
  if (!name) return false;
  api.put(name, { x: hitX(p), y: p.y, color: hitC(p), fade: fadeOf(p, 40, 40, 30.7) });
  if (REAL) lightsOf(name, p.x, p.y, 0, -1, 3);
  return true;
}
// (old saves: the drum left standing with the stub of the tower's wall on it)
function drawStump(p, g, api) {
  if (p.state !== 'up') return true;
  const x = hitX(p), color = hitC(p), fade = fadeOf(p, 40, 40, 39.7), cuts = p.cuts;
  if ((!cuts || !cuts.some(v => v <= 0) || !api.has('castle_base_plinth')) && api.has('castle_stump')) { api.put('castle_stump', { x, y: p.y, color, fade }); return true; }
  if (!api.has('castle_base_plinth')) return false;
  api.put('castle_base_plinth', { x, y: p.y, color, fade });
  if (REAL && api.has('castle_base_core')) api.put('castle_base_core', { x, y: p.y, color, fade });
  for (let k = 0; k < SECT; k++) api.put(cuts[k] > 0 ? `castle_base_wedge_${k}` : `castle_base_debris_${k}`, { x, y: p.y, color, fade }, NOSHADOW);
  api.put('castle_stump_ring', { x, y: p.y, color, fade }, NOSHADOW);
  return true;
}

// ------------------------------------------------------------------------------------------------ what lies about

// the footprint a fallen thing leaves: castle blocks, towers, the plinth; the yard's buildings (the city's own ruins
// if they are modelled, else the castle's ruin bed stretched to the plot)
function drawRuin(r, api) {
  const sd = r.seed || 0;
  if (r.castle) {
    if (r.w <= 14) api.put(`castle_ruin_${sd % 4 + 1}`, { x: r.x, y: r.y, rot: (sd % 4) * PI / 2, s: (r.w + 4) / 14 }, NOSHADOW);
    else api.put(`castle_ruin_big_${sd % 2 + 1}`, { x: r.x, y: r.y, rot: (sd % 4) * PI / 2, s: (r.w + 4) / 34 }, NOSHADOW);
    return;
  }
  let name = null, sx = 1, sz = 1;
  if (r.round) name = first(api, 'city_fountain__ruin');
  else if (r.kind === 'city_inn' || r.kind === 'city_chapel') { name = first(api, `${r.kind}__ruin_${sd % 4 + 1}`, `${r.kind}__ruin_1`); sx = r.w / 40; sz = r.h / 48; }
  else { const z = stripSize(r.w); name = first(api, `city_house_${z}__ruin`); sx = r.w / (z === 'n' ? 24 : 42); sz = r.h / 24; }
  if (name) api.put(name, { x: r.x, y: r.y, sx, sy: 1, sz }, NOSHADOW);
  else api.put(`castle_ruin_big_${sd % 2 + 1}`, { x: r.x, y: r.y, sx: (r.w + 4) / 34, sy: 1, sz: (r.h + 4) / 34 }, NOSHADOW);
}

// a tower on its way down (0.42 s, eased in: the 2D discs are a rigid cylinder turning about its foot), then its heap
function drawTopple(t, g, api) {
  const cs = g.cs;
  if (t.hit) {
    const name = t.donjon ? 'castle_fallen_donjon' : t.roof === 'cone' ? 'castle_fallen_cone' : 'castle_fallen_flat';
    if (api.seenBox(t.x, t.y, 90)) api.put(first(api, name, 'castle_fallen_flat'), { x: t.x, y: t.y, h: 0.02, rot: -t.ang }, NOSHADOW);
    return;
  }
  if (!api.seenBox(t.x, t.y, 110)) return;
  let banner = bannerOf.get(t);
  if (banner === undefined) { banner = !!(cs.blocks || []).find(p => p.kind === 'castle_tower' && p.x === t.x && p.y === t.y)?.banner; bannerOf.set(t, banner); }
  const base = t.donjon ? 'castle_tower_donjon' : t.roof === 'cone' ? 'castle_tower_cone' : banner ? 'castle_tower_banner' : t.r >= 20 ? 'castle_tower_flat40' : 'castle_tower_flat';
  const name = first(api, base + '__stage2', base);
  if (!name) return;
  const k = Math.min(1, t.t / 0.42), e = k * k;
  // (the keep's tower pivots up on its plinth: its foot stays there while its top comes all the way down)
  const lift = t.lift ? BASE_TOP : 0, full = PI / 2 + (lift ? Math.asin(Math.min(0.95, lift / (DONJON_H + 8))) : 0);
  _q.setFromAxisAngle(_ax.set(Math.sin(t.ang), 0, -Math.cos(t.ang)), e * full);
  api.put(name, { x: t.x, y: t.y, h: lift, q: _q });
  if (banner) api.put('castle_banner', { x: t.x, y: t.y, h: lift, q: _q }, NOSHADOW);
  // dust trailing off the top as it comes over
  const L = api.layers;
  if (L) {
    const len = t.len || 46, top = lift + (t.donjon ? DONJON_H : 36);
    for (let i = 0; i < 4; i++) {
      const s = 0.45 + i * 0.18, a = e * full;
      const hx = Math.sin(a) * top * s, hy = lift + Math.cos(a) * (top - lift) * s;
      L.NORM.add(t.x + Math.cos(t.ang) * hx, Math.max(2, hy) + 2, t.y + Math.sin(t.ang) * hx, L.C('#c9bb98'), 0.35 * k, 5 + i * 1.5 + len * 0.03, L.cells.PUFF, t.seed + i);
    }
  }
}

// ------------------------------------------------------------------------------------------------ the ground

// the meadow outside the walls (a touch deeper and cooler than Level 1's, so the warm stone stands off it), earth,
// forest shadow, flowers
const GRASS = {
  storybook: ['#476f2c', '#5d8a3c', '#77a85f', '#9cc057', '#806442', '#a07c52', '#bd9a66', '#d2b680', '#34503a', '#f1e6c4', '#efe09a', '#e9b9c4'],
  moonrise: ['#111932', '#183350', '#245669', '#43867e', '#773635', '#a7482f', '#d88a41', '#ffd772', '#131f34', '#ffd082', '#ffaf3a', '#f66736'],
  ashen: ['#2b2934', '#423c42', '#645959', '#82756a', '#382327', '#8e5334', '#ab8052', '#f8bb71', '#25212a', '#ffcda2', '#fb9134', '#c74229'],
  sugar: ['#57b582', '#79cf78', '#9bdd7b', '#ccee86', '#e59aac', '#f7bfa2', '#ffd6ae', '#ffe8c9', '#64bb9e', '#ffffff', '#ffe850', '#ff80bc'],
  storm: ['#29534b', '#72a035', '#9eba31', '#e7c73d', '#77361f', '#b15f28', '#dd9143', '#ffc95c', '#18483c', '#ffeeb1', '#ffca16', '#ff5060'],
  choir: ['#22252d', '#373f40', '#58564e', '#726e56', '#1f171a', '#563e35', '#827053', '#b09766', '#273134', '#bfcd76', '#9dbc52', '#922024'],
  brass: ['#2a3138', '#424b51', '#5d6567', '#7d8381', '#33251f', '#6d4a37', '#a5764a', '#d9b077', '#293137', '#f1e2bd', '#dba23c', '#c4633c'],
  dust: ['#342d26', '#575648', '#8a7964', '#a99978', '#322921', '#745040', '#b18f5f', '#e2c395', '#396053', '#f7ac41', '#95c955', '#a54425'],
};
const FLAGS = {
  storybook: ['#6f6a5e', '#9a9484', '#aea792', '#c2b9a0'],
  moonrise: ['#242239', '#475876', '#61708a', '#8995a3'],
  ashen: ['#322832', '#595357', '#7f756c', '#a9917a'],
  sugar: ['#956eac', '#b599d6', '#d6b9e6', '#f6daef'],
  storm: ['#465470', '#76809b', '#abadae', '#e2c797'],
  choir: ['#26272e', '#3e4445', '#645e4d', '#888170'],
  brass: ['#2b313a', '#4a535e', '#6f7780', '#989a96'],
  dust: ['#43372c', '#625747', '#90795f', '#b09a70'],
};      // mortar-dark, slabs dark → sunlit
const COBBLE = {
  storybook: ['#5c564b', '#857d6c', '#9b917c', '#b1a68d'],
  moonrise: ['#1b182f', '#364260', '#465878', '#66758a'],
  ashen: ['#1d1921', '#403d48', '#594e58', '#796b67'],
  sugar: ['#6d5898', '#997bc2', '#b49cdb', '#d1baef'],
  storm: ['#324465', '#566987', '#747b90', '#b4b9bc'],
  choir: ['#16181b', '#373734', '#585341', '#6c695c'],
  brass: ['#1f242b', '#3b444e', '#555f69', '#757b7e'],
  dust: ['#2f342f', '#524838', '#716247', '#a08c68'],
};
const WATER = { shallow: '#5c9aa8', deep: '#2d6079', foam: '#e2f2ee' };

const GROUND_HEAD = /* glsl */`
uniform vec3 uFlag[4]; uniform vec3 uCob[4]; uniform vec3 uWat[3];
// signed distance to the rectangle a..b (negative inside)
float cBox(vec2 p, vec2 a, vec2 b) { vec2 d = max(a - p, p - b); return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }`;

const GROUND_GLSL = /* glsl */`
  // ---- wildflowers in a few drifts on the grass (as on Level 1)
  {
    float drift = smoothstep(0.68, 0.86, eg_noise(p / 26.0 + uSeed * 1.7 + 5.0));
    vec2 cell = floor(p / 3.4);
    float fh = eg_hash(cell + 11.0);
    if (drift > 0.0 && fh > 1.0 - 0.2 * drift) {
      vec2 q = fract(p / 3.4) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.35;
      float r = length(q);
      vec3 fc = uGC[9 + int(mod(floor(fh * 997.0), 3.0))];
      c = mix(c, mix(fc, fc * vec3(0.86, 0.84, 0.8), smoothstep(0.1, 0.28, r)), ${REAL ? '(1.0 - smoothstep(0.05, 0.09, r)) * 0.85' : '1.0 - smoothstep(0.25, 0.3, r)'});   // (the real look: a speck, as on Level 1)
    }
  }
  // ---- the worn track beside the road, south of the moat: bare earth in the middle, thinning into the grass
  {
    float south = smoothstep(399.0, 405.0, p.y);
    float tx = abs(p.x - 162.0 + sin(p.y / 20.0) * 4.0);
    float worn = south * (1.0 - smoothstep(20.0, 40.0, tx + (eg_noise(p / 7.0 + 2.0) - 0.5) * 18.0));
    float dn = eg_noise(p / 3.0) + eg_noise(p * 0.9 + 17.0) * 0.35;
    vec3 dirt = mix(mix(uGC[5], uGC[6], 0.25 + 0.5 * smoothstep(0.5, 0.9, dn)), uGC[7], 0.5 * smoothstep(0.95, 1.1, dn));
    dirt = mix(dirt, c, 0.25) * vec3(0.9, 0.9, 0.86);
    c = mix(c, dirt, worn * (0.25 + 0.45 * smoothstep(0.3, 0.7, eg_noise(p / 4.5 + 9.0))));
  }
  float dYard = cBox(p, vec2(${X0}.0, ${Y0}.0), vec2(${X1}.0, ${Y1}.0));
  // the grass darkens into the shade at the foot of the walls
  c *= 1.0 - 0.2 * (1.0 - smoothstep(0.0, 10.0, dYard + (eg_noise(p / 5.0) - 0.5) * 4.0));
  // ---- the paved yard, and the flagstones under every block of the castle
  {
    float inYard = 1.0 - smoothstep(-0.9, 0.9, dYard + (eg_noise(p / 3.0 + 3.0) - 0.5) * 1.8);
    if (inYard > 0.0) {
      float row = floor(p.y / 7.0);
      float qx = p.x + mod(row, 2.0) * 4.0;
      vec2 id = vec2(floor(qx / 8.0), row);
      vec2 f = vec2(mod(qx, 8.0), mod(p.y, 7.0));
      float e = min(min(f.x, 8.0 - f.x), min(f.y, 7.0 - f.y));
      float hh = eg_hash(id + 3.7);
      vec3 s = mix(uFlag[1], uFlag[2], smoothstep(0.15, 0.75, hh));
      s = mix(s, uFlag[3], smoothstep(0.78, 1.0, hh) * 0.75);
      // (each slab lit along its upper-left edges, shaded along the others: a soft bevel)
      s *= 1.0 + 0.07 * smoothstep(2.4, 0.7, min(f.x, f.y)) - 0.08 * smoothstep(2.4, 0.7, min(8.0 - f.x, 7.0 - f.y));
      s *= 0.93 + 0.14 * eg_noise(p * 0.7 + id * 5.0);
      float mort = smoothstep(0.1, 0.75, e + (eg_noise(p * 1.7) - 0.5) * 0.35);
      s = mix(uFlag[0] * 0.95, s, mort);
      // grime in broad patches (2D: vnoise(x / 22) < 0.32), warmth where the sun sits
      float gr = eg_fbm(p / 22.0 + 7.0);
      s *= 1.0 - 0.17 * smoothstep(0.48, 0.3, gr);
      s = mix(s, s * vec3(1.06, 1.01, 0.9), smoothstep(0.55, 0.75, gr) * 0.6);
      // moss creeping in from the yard's edge and between the slabs there
      float edgeIn = smoothstep(-30.0, -18.0, dYard);
      // darker footings under the curtain wall (20 px) and the keep, seen once they are down
      float dKeep = cBox(p, vec2(100.0, 104.0), vec2(220.0, 184.0));
      float under = max(smoothstep(-21.5, -19.5, dYard), 1.0 - smoothstep(-0.8, 0.8, dKeep));
      s *= 1.0 - 0.22 * under;
      // contact shade at the foot of the walls and of the keep, on the yard side
      float ao = (smoothstep(-31.0, -20.0, dYard) + (1.0 - smoothstep(0.0, 10.0, dKeep))) * (1.0 - under);
      s *= 1.0 - 0.16 * ao;
      s = mix(s, mix(s, uGC[0], 0.55), (1.0 - mort) * edgeIn * (1.0 - under) * 0.8);
      c = mix(c, s, inYard);
    }
  }
  // ---- the cobbled road from the drawbridge south (and on, past the map's edge, into the town)
  {
    float dRoad = max(abs(p.x - 162.0) - 22.0, 397.0 - p.y);
    float onRoad = 1.0 - smoothstep(-0.8, 1.0, dRoad + (eg_noise(p / 2.5 + 11.0) - 0.5) * 2.2);
    if (onRoad > 0.0) {
      float row = floor(p.y / 3.4);
      float qx = p.x + mod(row, 2.0) * 2.7 + eg_hash(vec2(row, 4.0)) * 1.2;
      vec2 id = vec2(floor(qx / 5.4), row);
      vec2 f = (vec2(mod(qx, 5.4), mod(p.y, 3.4)) - vec2(2.7, 1.7)) / vec2(2.7, 1.7);
      float r = length(f * vec2(0.92, 0.9)) + (eg_noise(p * 2.3) - 0.5) * 0.12;
      float hh = eg_hash(id + 9.1);
      vec3 s = mix(uCob[1], uCob[2], smoothstep(0.2, 0.8, hh));
      s = mix(s, uCob[3], smoothstep(0.8, 1.0, hh) * 0.7);
      s *= 1.0 + 0.1 * smoothstep(0.9, 0.2, length(f + vec2(0.35, 0.4))) - 0.06;
      s = mix(s, uCob[0], smoothstep(0.78, 1.02, r));
      s *= 1.0 - 0.14 * smoothstep(0.5, 0.3, eg_fbm(p / 22.0 + 7.0));
      // a kerb line down each side (2D: the dark edge at x 140 and 183)
      s *= 1.0 - 0.3 * smoothstep(-2.2, -0.4, abs(p.x - 162.0) - 22.0);
      c = mix(c, s, onRoad);
    }
  }
  // ---- the moat: a stone footing under the kerbs, then water (the engine's sheet lies over the map's part of it;
  //      this is what goes on past the map's edges and under the drawbridge)
  {
    float md = abs(p.y - ${(MOAT.y0 + MOAT.y1) / 2}.0) - ${(MOAT.y1 - MOAT.y0) / 2}.0;
    c = mix(c, c * 0.8, 1.0 - smoothstep(3.0, 8.0, md));
    c = mix(c, uFlag[0] * 0.85, 1.0 - smoothstep(2.6, 3.4, md));
    float wn = eg_noise(p * 0.3 + vec2(uTime * 0.12, -uTime * 0.07));
    float shore = clamp(-md / 3.2, 0.0, 1.0);
    vec3 wc = mix(uWat[0], uWat[1], smoothstep(0.82, 0.9, shore + (wn - 0.5) * 0.35));
    float wr = eg_noise(vec2(p.x * 0.22 + uTime * 0.35, p.y * 0.8 - uTime * 0.16));
    wc = mix(wc, uWat[0] * 1.08, smoothstep(0.66, 0.72, wr) * 0.3);
    float wg = eg_noise(vec2(p.x * 0.5 - uTime * 0.5, p.y * 1.9 + uTime * 0.21));
    wc = mix(wc, uWat[2], smoothstep(0.86, 0.88, wg) * 0.4);
    wc = mix(uWat[2], wc, 0.25 + 0.75 * smoothstep(0.0, 0.3 + 0.08 * sin(uTime * 1.3 + p.x * 0.2), shore));
    c = mix(c, wc, 1.0 - smoothstep(-0.4, 0.3, md + (wn - 0.5) * 0.5));
  }`;

// is this spot grass? (tufts, flowers, trees keep off the paving, the moat and the walls' feet)
function grassy(x, y) {
  if (x > X0 - 3 && x < X1 + 3 && y > Y0 - 3 && y < Y1 + 3) return false;
  if (y > MOAT.y0 - 5 && y < MOAT.y1 + 5) return false;
  if (y >= MOAT.y1 && Math.abs(x - 162) < 25) return false;
  if (y > MOAT.y1 && (x < 7 || x > MW - 7) && x > -3 && x < MW + 3) return false;
  return true;
}

// ------------------------------------------------------------------------------------------------ the module

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#642622' },
  storybook: {
    background: '#e9dfc9', fog: '#e6dcc4', sky: ['#6f9fcb', '#b4cfdc', '#f4e7c6'],
    hemi: ['#dbe6f2', '#8f8b66', 1.14], sun: ['#ffe4b4', 2.8], fill: ['#b6c6ee', 0.44],
    beyond: GRASS.storybook[8], hills: true, clouds: true, cloudShadows: 0.85,
    dust: ['#7c766a', '#aaa291', '#d3cab6'], foot: '#ded6c4', clod: '#5c574c', crack: ['#33302a', '#57524a'],
    leaves: ['#8a8574', '#aeac9b', '#6b6c63', '#d2cfbd'], grit: true,
  },
  moonrise: {
    fog: '#283157', hemi: ['#98c9ff','#573555', .96], sun: ['#ffe1b2', 2.81], fill: ['#8bbaff', .54],
    beyond: GRASS.moonrise[8], hills: true, clouds: false, cloudShadows: 0.85,
    dust: ['#7c766a', '#aaa291', '#d3cab6'], foot: '#ded6c4', clod: '#5c574c', crack: ['#33302a', '#57524a'],
    leaves: ['#54617d', '#94a7c2', '#897998', '#eed29f'], grit: true,
  },
};

// The real look (js/look3d.js) is drawn on the Storybook style: its light for this level, over that style's.
// the real look (docs/real-look.md): the same hour, later in its light. A lower, more golden sun and a little
// less sky in the shade, so the walls' long shadows are deep enough for the torches and the lit windows to show
const realLight = REAL ? { ...lighting.storybook, ...{ sun: ['#ffd6a0', 2.8], sunReal: 1.3, hemiReal: 0.38, env: 0.6, exposure: 0.93 } } : null;

export default {
  id: 'castle',
  assets: ['env_castle.glb', 'env_city.glb', 'env_forest.glb', 'critter_city_folk.glb', 'critter_rat.glb'],
  // (one chunk: the scenery is a few hundred instances of a dozen models, and every chunk costs each batch again)
  chunk: 1000,
  // Pale battlements against an indigo horizon.
  get palette() { return realLight || lighting[style]; },
  // the scenery is the same for every game on this level (what differs is drawn from g every frame)
  cacheKey: () => 'castle',

  ground(m, ctx) {
    const c3 = h => new THREE.Color(h);
    return {
      key: 'castle-3',
      uniforms: {
        uSeed: { value: 3.3 }, uGC: { value: GRASS[style].map(c3) },
        uFlag: { value: FLAGS[style].map(c3) }, uCob: { value: COBBLE[style].map(c3) },
        uWat: { value: [c3(WATER.shallow), c3(WATER.deep), c3(WATER.foam)] },
      },
      fragmentHead: MEADOW_HEAD + GROUND_HEAD,
      color: MEADOW_GLSL + GROUND_GLSL,
    };
  },

  decorate(m, ctx) {
    const has = n => ctx.has(n);
    // the drawbridge, the kerbs along both banks (and on past the map's edges), the keep's steps
    if (has('castle_drawbridge')) ctx.place('castle_drawbridge', { x: (BRIDGE.x0 + BRIDGE.x1) / 2, y: (MOAT.y0 + MOAT.y1) / 2 });
    if (has('castle_kerb')) for (let x = -120 + 8; x < MW + 120; x += 16) {
      if (x >= BRIDGE.x0 && x <= BRIDGE.x1) continue;
      ctx.place('castle_kerb', { x, y: MOAT.y0 - 1.5 }, { shadows: false });
      ctx.place('castle_kerb', { x, y: MOAT.y1 + 1.5 }, { shadows: false });
    }
    if (has('castle_keep_steps')) ctx.place('castle_keep_steps', { x: 160, y: Y0 + (KEEP.r1 + 1) * C }, { shadows: false });
    // the city's wall tops down both edges south of the moat (2D sideWall: y 399..452), and on past the bottom
    if (has('castle_sidewall')) for (let k = 0; k < 3; k++) {
      ctx.place('castle_sidewall', { x: 2.5, y: 425.5 + k * 53 });
      ctx.place('castle_sidewall', { x: MW - 2.5, y: 425.5 + k * 53, rot: PI });
    }
    // the town the road runs down into, past the bottom of the map: two rows of roofs either side of the road
    {
      const rows = [[474, 0], [503, 9]], names = ['city_house_n_1', 'city_house_n_3'].filter(has);
      if (names.length) rows.forEach(([y, off], ri) => {
        let i = 0;
        for (let x = 20 + off; x < MW - 14; i++) {
          const name = names[Math.floor(hash(ri * 31 + i, 71) * names.length)], w = /_w_/.test(name) ? 42 : 24;
          const cx = x + w / 2;
          if (Math.abs(cx - 162) > 24 + w / 2 && cx + w / 2 < MW - 8) ctx.place(name, { x: cx, y: y + hash(i, ri + 5) * 4, sx: 0.95 + hash(i, ri + 6) * 0.5 }, { shadows: false });
          x += w + 3 + hash(i, ri + 9) * 7;
        }
      });
    }
    // trees: the wood the castle stands in, north of the map and down both sides (never inside the map: the boss
    // walks every px of it). Near rows are the full models; the far ones are the forest's cheap far trees.
    const far = has('pine_far_1') && has('oak_far_1');
    const tree = (x, y, k, near) => {
      const oak = hash(k, 40) < 0.45, n = 1 + Math.floor(hash(k, 3) * 3), s = 0.95 + hash(k, 8) * 0.45, rot = hash(k, 4) * TAU;
      // (the full oaks are 3 k triangles each: the front row is pines, which cast the shadows; the oaks and
      // everything behind are the forest's far trees)
      if (!far) ctx.place((oak ? 'oak_' : 'pine_') + n, { x, y, rot, s }, { shadows: near });
      else if (near && !oak) ctx.place('pine_' + n, { x, y, rot, s }, { shadows: true });
      else ctx.place((oak ? 'oak_far_' : 'pine_far_') + (1 + (n & 1)), { x, y, rot, s: s * (near ? 1.25 : 1.1) }, { shadows: false });
    };
    let k = 0;
    // (north: rows from the map's top edge back to where the fog takes them; the back rows thin out, hidden anyway)
    for (let row = 0; row < 7; row++) {
      const y = -12 - row * 20;
      for (let x = -70 - row * 14 - (row % 2) * 9; x < MW + 70 + row * 14; x += 18 + hash(row, x) * 10) {
        k++;
        if (row > 1 && hash(k, 77) < 0.2 + row * 0.07) continue;
        tree(x + (hash(k, 1) - 0.5) * 6, y + (hash(k, 2) - 0.5) * 9, k, row < 1);
      }
    }
    // (west and east: from the top down to the moat; and thinner on past it, outside the city's wall)
    for (let col = 0; col < 5; col++) for (const side of [-1, 1]) {
      const x = side < 0 ? -11 - col * 19 : MW + 11 + col * 19;
      for (let y = -4 + (col % 2) * 9; y < MH + 70; y += 18 + hash(col, y + side) * 10) {
        k++;
        if (y > MOAT.y0 - 10 && y < MOAT.y1 + 10) continue;
        if (y > MOAT.y1 && (col === 0 || hash(k, 78) < 0.45)) continue;
        if (col > 0 && hash(k, 77) < 0.12 + col * 0.1) continue;
        tree(x + (hash(k, 1) - 0.5) * 7, y + (hash(k, 2) - 0.5) * 7, k, col < 1);
      }
    }
    // bushes along the tree line, outside the map (seeded)
    for (let i = 0, n = 0; i < 400 && n < 40; i++) {
      const x = -30 + hash(i, 51) * (MW + 60), y = -24 + hash(i, 52) * (MOAT.y0 + 12);
      if (x > -3 && x < MW + 3 && y > -3) continue;
      n++;
      ctx.place('bush_' + (1 + Math.floor(hash(i, 53) * 3)), { x, y, rot: hash(i, 54) * TAU, s: 0.8 + hash(i, 55) * 0.7 }, { shadows: false });
    }
  },

  grass(m, ctx) {
    // (not far past the map's edges: the trees stand there)
    ctx.scatterGrass((x, y) => grassy(x, y) ? 1 : 0, { rate: 0.027, top: 30, side: 26, bottom: 22 });
  },

  props: {
    ...YARD_PROPS,
    castle_wall: { draw: drawBlock },
    castle_keep: { draw: drawBlock },
    castle_tower: { draw: drawTower },
    castle_base: { draw: drawBase },
    castle_plinth: { draw: drawPlinth },
    castle_stump: { draw: drawStump },
    // (flammable: knocked down it is 'down', which 2D draws as nothing; burning it is darkened and aflame)
    castle_gate: {
      yaw: 0, fall: 'squash', tall: WALL_TOP,
      model: (p, g, api) => p.state === 'up' ? first(api, 'castle_gate' + SFX[stageOf(p)], 'castle_gate') : false,
    },
    castle_rubble: {
      model: (p, g, api) => first(api, `castle_rubble_${p.seed % 5 === 0 ? 'big_' : ''}${p.seed % 4 + 1}`, `castle_rubble_${p.seed % 4 + 1}`, `city_rubble_${p.seed % 4 + 1}`),
    },
  },
  critters: YARD_CRITTERS,
  corpses: { ...(CITY_CORPSES || {}) },

  // the moat is the engine's water; the drawbridge's cells (value 2 inside x 144..180) are the deck, not rubble
  water: {
    ...WATER,
    cell(g, i, j, v) {
      const cs = g.water?.cs || 6, x = (i + 0.5) * cs;
      return v === 2 && x > BRIDGE.x0 && x < BRIDGE.x1 ? 0 : v;
    },
  },

  under(g, ctx, dt, t) {
    const now = performance.now(), vw = ctx.view;
    gatherHidden(g);
    cur = { g, ctx, cam: ctx.camera?.position || null, aim: vw && vw.cursor && !vw.bare && vw.mx != null ? vw : null, wdt: Math.min(0.1, (now - lastNow) / 1000), t };
    lastNow = now;
  },

  // called by world3d between its begin() and end(): the level's own instances
  worldSync(g, api, dt, t) {
    const cs = g.cs;
    // ruins under everything, the heaps of fallen towers, towers on their way down
    for (const r of g.ruins || []) if (api.seenBox(r.x, r.y, 30 + Math.max(r.w, r.h))) drawRuin(r, api);
    if (cs?.topples) for (const tp of cs.topples) drawTopple(tp, g, api);
    // the moat filled with shoved rubble, cell by cell (not under the drawbridge)
    const wt = g.water;
    if (wt?.a && api.has('castle_moatfill_1')) {
      const n = wt.cs || 6, j0 = Math.max(0, Math.floor(MOAT.y0 / n)), j1 = Math.min(wt.rows - 1, Math.floor((MOAT.y1 - 1) / n));
      for (let j = j0; j <= j1; j++) for (let i = 0; i < wt.cols; i++) {
        if (wt.a[j * wt.cols + i] !== 2) continue;
        const x = (i + 0.5) * n, y = (j + 0.5) * n;
        if (x > BRIDGE.x0 && x < BRIDGE.x1) continue;
        const hh = hash(i * 7 + 3, j * 13 + 1);
        api.put(`castle_moatfill_${1 + Math.floor(hh * 3)}`, { x, y, h: -0.2, rot: Math.floor(hash(i, j + 40) * 4) * PI / 2 }, NOSHADOW);
      }
    }
    // the keep's door behind the king: there while the two blocks it is set in stand
    if (cs?.cell && api.has('castle_keep_door') && standing(cs, 11, KEEP.r1) && standing(cs, 12, KEEP.r1)) {
      const a = cs.cell[KEEP.r1 * COLS + 11], b = cs.cell[KEEP.r1 * COLS + 12];
      api.put('castle_keep_door', { x: 160, y: Y0 + (KEEP.r1 + 1) * C, fade: Math.min(fades.get(a) ?? 1, fades.get(b) ?? 1) }, NOSHADOW);
      if (REAL && api.seenBox(160, Y0 + (KEEP.r1 + 1) * C, 30)) lightsOf('castle_keep_door', 160, Y0 + (KEEP.r1 + 1) * C, 0, -1, 7);
    }
    const L = api.layers;
    for (const p of g.props) {
      // (real look: the two cressets by the gate's arch, while it stands and is not itself on fire)
      if (REAL && p.kind === 'castle_gate' && p.state === 'up' && !p.burning && api.seenBox(p.x, p.y, 30)) lightsOf('castle_gate', p.x, p.y, 0, -1, 5);
      // a gate knocked flat can still burn: flames on the empty plot (2D drawFlames)
      if (p.kind === 'castle_gate' && p.state === 'down' && p.burning && api.seenBox(p.x, p.y, 40)) {
        for (let i = 0; i < 5; i++) api.flame(p.x + (hash(i, 3) - 0.5) * 16, p.y + (hash(i, 5) - 0.5) * 12, 0.3, (4 + hash(i, 7) * 4) * (0.8 + 0.25 * Math.sin(t * (7 + i) + i * 2.1)), 2.4 + hash(i, 9) * 2, hash(i, 11));
      }
      // the fountain plays while it stands
      if (p.kind === 'city_fountain' && p.state === 'up' && L && api.seenBox(p.x, p.y, 20)) {
        for (let i = 0; i < 7; i++) {
          const k = fract(t * 1.1 + i / 7), a = i * 2.4 + Math.floor(t * 1.1 + i / 7) * 1.7, r = k * 3.6;
          L.NORM.add(p.x + Math.cos(a) * r, 7.3 + Math.sin(k * PI) * 1.6 - k * 3.2, p.y + Math.sin(a) * r, L.C(i % 2 ? '#d9f1fb' : '#9fd2ea'), 0.85 * (1 - k * 0.6), 0.75, L.cells.DOT);
        }
      }
    }
    // the castle's dust (blocks coming down, the plinth caving in): cs.dust, the 2D squares as soft puffs
    if (L && cs?.dust) for (const d of cs.dust) {
      const k = d.t / d.life;
      if (!(k < 1) || !api.seenBox(d.x, d.y, 30)) continue;
      L.NORM.add(d.x, 3 + d.t * 7, d.y, L.C('#c4b594'), (1 - k) * 0.5, 3.5 + d.t * 6, L.cells.PUFF, d.life * 9);
    }
  },

  over(g, ctx, dt, t) {
    const glow = ctx.glow;
    if (!glow) return;
    const s = ctx.seen;
    // lamps: a warm point at each lantern, flickering
    for (const p of g.props) {
      if (p.kind !== 'city_lamp' || p.state !== 'up') continue;
      if (s && (p.x < s.x0 - 20 || p.x > s.x1 + 20 || p.y < s.y0 - 20 || p.y > s.y1 + 20)) continue;
      const fl = 0.75 + 0.25 * Math.sin(t * 9 + p.seed) * Math.sin(t * 5.3 + p.seed * 0.7);
      glow.add(p.x, 7.5, p.y, '#ffd070', 0.85 * fl, 4.2);
    }
    // the king's armour: a white glint now and then (2D: floor(g.t * 2.3 + u.id) % 5 === 0)
    const k = g.cs?.king;
    if (k && !k.dead && !k.gone) {
      const ph = g.t * 2.3 + (k.id || 0);
      if (Math.floor(ph) % 5 === 0) glow.add(k.x + 0.8, 6.2, k.y + 0.6, '#ffffff', Math.sin(fract(ph) * PI) * 0.9, 2.2);
    }
  },
};
