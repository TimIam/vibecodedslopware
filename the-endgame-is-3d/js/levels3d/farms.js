import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
// The Endgame is 3D, Level 3: The Farms. Eight small holdings strung along a rutted cart track: tilled fields of
// wheat and cabbages, a timber barn and a round mud farmhouse in a trodden yard on every farm, haystacks, a pen with
// pigs, cows on the grass, hens in the yard. The rules build all of it (g.map.fields / yards / spurs, g.props,
// g.critters); this module paints the ground they stand on from the same numbers, dresses the country beyond the
// 2D window (more fields, hedgerows, windmills, far farmsteads, a treeline), says how each prop kind and animal is
// shown, and adds the chimney smoke and the turning sails. Nothing here touches g. (Interface: docs/engine-core.md;
// what this level is in 2D: docs/survey/level-farms.md; this module: docs/level-farms.md.)

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { MEADOW_HEAD, MEADOW_GLSL } from './generic.js';
import { REAL } from '../look3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const col = c => new THREE.Color(c);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);

// the cart track's centre line (the-endgame-is-me/js/levels/farms.js keeps it private: the same formula)
export const trackY = x => 98 + Math.sin(x / 95) * 20 + Math.sin(x / 37 + 1) * 4;
const trackD = (x, y) => { const s = Math.cos(x / 95) * 20 / 95 + Math.cos(x / 37 + 1) * 4 / 37; return Math.abs(y - trackY(x)) / Math.sqrt(1 + s * s); };

// ------------------------------------------------------------------------------------------------ colours

// the meadow (as generic.js's uGC: four greens dark to light, four earths, forest shadow, three flowers): a little
// warmer and yellower than the Clearing's, high summer
const FARM_GREENS = {
  storybook: ['#547d2e', '#6c9840', '#86b354', '#b2cc5e', '#8a6a44', '#a88456', '#c4a06a', '#d8bb84', '#35543a', '#f4ecd2', '#f0dc6a', '#eeaac4'],
  moonrise: ['#121c3a', '#143f51', '#236e76', '#6b927a', '#692f36', '#964737', '#db8349', '#ffc55b', '#14203a', '#fff0a7', '#ffb25a', '#f6613f'],
  ashen: ['#2b2934', '#423c42', '#645959', '#82756a', '#382327', '#8e5334', '#ab8052', '#f8bb71', '#25212a', '#ffcda2', '#fb9134', '#c74229'],
  sugar: ['#57b582', '#79cf78', '#9bdd7b', '#ccee86', '#e59aac', '#f7bfa2', '#ffd6ae', '#ffe8c9', '#64bb9e', '#ffffff', '#ffe850', '#ff80bc'],
  storm: ['#29534b', '#72a035', '#9eba31', '#e7c73d', '#77361f', '#b15f28', '#dd9143', '#ffc95c', '#18483c', '#ffeeb1', '#ffca16', '#ff5060'],
  choir: ['#22252d', '#373f40', '#58564e', '#726e56', '#1f171a', '#563e35', '#827053', '#b09766', '#273134', '#bfcd76', '#9dbc52', '#922024'],
  brass: ['#34423c', '#50604d', '#6f7a56', '#948f58', '#36271f', '#76503a', '#ab7b4c', '#dfb67c', '#2a3833', '#f1e2bd', '#dba23c', '#c4633c'],
  dust: ['#342d26', '#575648', '#8a7964', '#a99978', '#322921', '#745040', '#b18f5f', '#e2c395', '#396053', '#f7ac41', '#95c955', '#a54425'],
};
// yard earth (dark, mid, pale); field soil (furrow, ridge, a third brown); stubble (wheat straw, cabbage leaf);
// track (worn earth dark, light, rut); the far country
const FARM_EARTH = {
  storybook: ['#a88a5c', '#c2a676', '#d8c090', '#5f4229', '#8f6a44', '#7a583a', '#cdb060', '#5f8a3c', '#9c7e52', '#bea072', '#5e4630', '#6f9a58'],
  moonrise: ['#885042', '#bc7742', '#f2a852', '#321e30', '#6a3835', '#552937', '#d5833a', '#23645e', '#763331', '#c96c38', '#421e29', '#347068'],
  ashen: ['#683625', '#955839', '#b58c55', '#45252d', '#63332e', '#51252a', '#ad6537', '#573a36', '#582722', '#a54822', '#311d27', '#483231'],
  sugar: ['#e5a390', '#f7b18e', '#ffdc96', '#a45876', '#c87e84', '#bb6c70', '#ffd357', '#79cc85', '#ef987e', '#ffc276', '#936090', '#89d98b'],
  storm: ['#a25325', '#d98835', '#f8be60', '#643628', '#974623', '#643024', '#eeb12e', '#708a29', '#b96024', '#dd954c', '#663123', '#76972b'],
  choir: ['#615347', '#786759', '#9a8152', '#39272a', '#6b3d2f', '#543732', '#928344', '#596034', '#5c4436', '#826f51', '#403935', '#5b5a3a'],
  brass: ['#7a5c45', '#9b7753', '#c49a62', '#3b2a24', '#6d4332', '#54342a', '#c0903f', '#587060', '#6a4836', '#a57a4c', '#43312b', '#5f7a66'],
  dust: ['#796643', '#a3865e', '#c19b52', '#533c31', '#924c33', '#704531', '#b59c45', '#776a39', '#765a39', '#c29859', '#725942', '#8c743d'],
};
const PERIOD = 3.5;                 // furrows: one every 3.5 px, so a ridge runs under every crop row (rows are 7 apart)

// ------------------------------------------------------------------------------------------------ the plan
// Everything this module adds to the rules' map, worked out once per map: the fields beyond the edges, the mills,
// the far farmsteads, and three small grids (what is field, yard, path) that the ground shader, the grass and the
// scenery all read, so they agree.

const MX = 120, MT = 160, MB = 90, CELL = 2;       // how far past the map the plan goes: sides, top, bottom
const plans = new WeakMap();
const SHADOW = { shadow: true }, NOSHADOW = { shadow: false };
export function planFor(m) {
  let P = plans.get(m);
  if (P) return P;
  let s = (Math.floor((m.yards?.[0]?.x ?? 160) * 977 + (m.fields?.[0]?.x0 ?? 7) * 131) % 2147483646 + 2147483646) % 2147483646 + 1;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const w = m.w, h = m.h, X0 = -MX, X1 = w + MX, Y0 = -MT, Y1 = h + MB;
  const patches = [], yards = [], mills = [], steads = [], paddocks = [];

  // the mills stand in the first row of fields north of the map, a screen or so apart
  for (let x = 210 + r() * 120; x < w - 60; x += 400 + r() * 140) mills.push({ x, y: -31 - r() * 6, rot: (r() - 0.5) * 0.7, ph: r() * TAU });
  for (const ml of mills) yards.push({ x: ml.x, y: ml.y + 3, rx: 19, ry: 11 });
  const nearMill = (x0, x1) => mills.some(ml => x1 > ml.x - 24 && x0 < ml.x + 24);

  // a row of fields: patches side by side with a strip of grass between, each wheat, cabbages, bare furrows, a
  // fenced paddock, a farmstead (far rows only) or just meadow
  const row = (yNear, dir, deep, o = {}) => {
    for (let x = X0 + 6 + r() * 20; x < X1 - 30;) {
      const pw = 56 + r() * 52, ph = deep[0] + r() * (deep[1] - deep[0]), k = r();
      const x0 = x, x1 = Math.min(x + pw, X1 - 4), ya = yNear + dir * r() * 4, yb = ya + dir * ph;
      x += pw + 9 + r() * 9;
      if (x1 - x0 < 30) continue;
      const rect = { x0, x1, y0: Math.min(ya, yb), y1: Math.max(ya, yb), off: true };
      if (o.mills && nearMill(x0 - 4, x1 + 4)) {
        // (a field either side of the mill instead)
        for (const ml of mills) if (x1 > ml.x - 24 && x0 < ml.x + 24) {
          if (ml.x - 24 - x0 > 30) patches.push({ ...rect, x1: ml.x - 24, crop: 'wheat' });
          if (x1 - ml.x - 24 > 30) patches.push({ ...rect, x0: ml.x + 24, crop: 'wheat' });
        }
        continue;
      }
      if (o.stead && k > 0.8 && pw > 74) { steads.push({ x: (x0 + x1) / 2, y: (rect.y0 + rect.y1) / 2, flip: r() < 0.5 ? -1 : 1, v: Math.floor(r() * 6) }); yards.push({ x: (x0 + x1) / 2, y: (rect.y0 + rect.y1) / 2, rx: 40, ry: 18 }); continue; }
      if (k < 0.46) patches.push({ ...rect, crop: 'wheat' });
      else if (k < 0.7) patches.push({ ...rect, crop: 'cabbage' });
      else if (k < 0.78) patches.push({ ...rect, crop: 'fallow' });
      else if (k < 0.9 && o.paddock) paddocks.push(rect);
    }
  };
  row(-11, -1, [28, 36], { mills: true, paddock: true });      // north, right behind the verge
  row(-62, -1, [34, 44], { stead: true, paddock: true });      // north again, past the hedgerow
  row(h + 8, 1, [30, 40], {});                                  // south, under the HUD's ability bar
  // the ends of the map: a field either side of the track where it runs on out of the picture
  for (const [xa, xb] of [[X0 + 8, -12], [w + 12, X1 - 8]]) {
    const ty = trackY((xa + xb) / 2);
    patches.push({ x0: xa, x1: xb, y0: 14 + r() * 8, y1: ty - 16 - r() * 6, crop: r() < 0.6 ? 'wheat' : 'cabbage', off: true });
    patches.push({ x0: xa, x1: xb, y0: ty + 17 + r() * 6, y1: h - 14 - r() * 8, crop: r() < 0.5 ? 'wheat' : 'cabbage', off: true });
  }
  for (const f of patches) f.ph = ((f.y0 + 4) / PERIOD) % 1;

  // the grids
  const gw = Math.ceil((X1 - X0) / CELL), gh = Math.ceil((Y1 - Y0) / CELL);
  const data = new Uint8Array(gw * gh * 4);
  const all = [...(m.fields || []).map(f => ({ ...f, ph: ((((f.y0 + 4) / PERIOD) % 1) + 1) % 1 })), ...patches];
  for (const f of all) {
    const code = (f.crop === 'cabbage' ? 0 : 128) + Math.round(((f.ph % 1) + 1) % 1 * 127);
    const i0 = Math.max(0, Math.floor((f.x0 - 5 - X0) / CELL)), i1 = Math.min(gw - 1, Math.ceil((f.x1 + 5 - X0) / CELL));
    const j0 = Math.max(0, Math.floor((f.y0 - 5 - Y0) / CELL)), j1 = Math.min(gh - 1, Math.ceil((f.y1 + 5 - Y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * CELL, y = Y0 + (j + 0.5) * CELL, o = (j * gw + i) * 4;
      const d = Math.min(x - f.x0, f.x1 - x, y - f.y0, f.y1 - y);
      const cv = clamp(Math.round(clamp(d / 3 + 0.34, 0, 1) * 255), 0, 255);
      if (d >= 0 && cv > data[o]) { data[o] = cv; data[o + 3] = code; }
      else if (!data[o]) data[o + 3] = code;     // (the code is laid a little past the edge too, so filtering never blends it)
    }
  }
  for (const yd of [...(m.yards || []), ...yards]) {
    const i0 = Math.max(0, Math.floor((yd.x - yd.rx * 1.2 - X0) / CELL)), i1 = Math.min(gw - 1, Math.ceil((yd.x + yd.rx * 1.2 - X0) / CELL));
    const j0 = Math.max(0, Math.floor((yd.y - yd.ry * 1.2 - Y0) / CELL)), j1 = Math.min(gh - 1, Math.ceil((yd.y + yd.ry * 1.2 - Y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * CELL, y = Y0 + (j + 0.5) * CELL, o = (j * gw + i) * 4 + 1;
      const d = ((x - yd.x) / yd.rx) ** 2 + ((y - yd.y) / yd.ry) ** 2;
      data[o] = Math.max(data[o], clamp(Math.round((1.3 - d) / 1.3 * 255), 0, 255));
    }
  }
  // the spurs from the track up to each yard, with the 2D painter's sideways wobble
  for (const sp of m.spurs || []) {
    const L = Math.hypot(sp.x1 - sp.x0, sp.y1 - sp.y0) || 1, nx = -(sp.y1 - sp.y0) / L;
    for (let q = 0; q <= L; q += 1.5) {
      const t = q / L, px = sp.x0 + (sp.x1 - sp.x0) * t + nx * Math.sin(t * 5 + sp.x0) * 3, py = sp.y0 + (sp.y1 - sp.y0) * t;
      const ci = Math.floor((px - X0) / CELL), cj = Math.floor((py - Y0) / CELL);
      for (let j = cj - 5; j <= cj + 5; j++) for (let i = ci - 5; i <= ci + 5; i++) {
        if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
        const d = Math.hypot(X0 + (i + 0.5) * CELL - px, Y0 + (j + 0.5) * CELL - py), o = (j * gw + i) * 4 + 2;
        data[o] = Math.max(data[o], clamp(Math.round((1 - d / 10) * 255), 0, 255));
      }
    }
  }
  const at = (x, y, k) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((y - Y0) / CELL); return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : data[(j * gw + i) * 4 + k]; };
  P = {
    X0, Y0, X1, Y1, gw, gh, data, patches, yards, mills, steads, paddocks, dress: [], wisps: [],
    field: (x, y) => at(x, y, 0) / 255,                              // 0..1, soft at the headland
    yardD: (x, y) => 1.3 * (1 - at(x, y, 1) / 255),                  // the ellipse's d (1 = its edge)
    pathD: (x, y) => Math.min(trackD(x, y), (1 - at(x, y, 2) / 255) * 10),
    // open meadow: no field, yard or path here
    open: (x, y, pad = 0) => at(x, y, 0) < 40 && 1.3 * (1 - at(x, y, 1) / 255) > 1.05 && Math.min(trackD(x, y), (1 - at(x, y, 2) / 255) * 10) > 6 + pad,
  };

  // ---- the dressing beyond the map: { name, alt, x, y, rot, s | sx, sy, sz, o: { shadow } }, sorted by x
  const put = (name, t, o = SHADOW) => { P.dress.push({ name, o, ...t }); };
  const pick = (base, n) => base + '_' + (1 + Math.floor(r() * n));
  // a scarecrow keeps watch over about every third wheat field
  for (const f of patches) if (f.crop === 'wheat' && f.x1 - f.x0 > 50 && r() < 0.4) put('scarecrow', { x: (f.x0 + f.x1) / 2 + (r() - 0.5) * 20, y: (f.y0 + f.y1) / 2 + 1.5, rot: (r() - 0.5) * 0.5, s: 1.05 });
  // paddocks: a ring of fence (scenery: the rules' fences are all on the map), a haystack or two
  for (const pd of paddocks) {
    const x0 = pd.x0 + 3, x1 = pd.x1 - 3, y0 = pd.y0 + 3, y1 = pd.y1 - 2, nx = Math.max(2, Math.round((x1 - x0) / 8)), ny = Math.max(2, Math.round((y1 - y0) / 8));
    const sx = (x1 - x0) / nx / 8, sy = (y1 - y0) / ny / 8;
    let k = 0;
    for (let i = 0; i < nx; i++) for (const y of [y0, y1]) put('fence_' + (1 + (k++ % 2)), { x: x0 + (i + 0.5) * 8 * sx, y, sx, sy: 1, sz: 1 });
    for (let j = 0; j < ny; j++) for (const x of [x0, x1]) put('fence_' + (1 + (k++ % 2)), { x, y: y0 + (j + 0.5) * 8 * sy, rot: Math.PI / 2, sx: sy, sy: 1, sz: 1 });
    for (let i = 0, nh = 1 + Math.floor(r() * 3); i < nh; i++) put(pick('hay', 3), { x: x0 + 10 + r() * (x1 - x0 - 20), y: y0 + 7 + r() * (y1 - y0 - 12), rot: r() * TAU, s: 0.95 + r() * 0.2 });
  }
  // the mills, a haystack either side
  for (const ml of mills) {
    put('windmill', { x: ml.x, y: ml.y, rot: ml.rot });
    for (let i = 0; i < 2; i++) put(pick('hay', 3), { x: ml.x + (i ? 15 : -14) + r() * 3, y: ml.y + 6 + r() * 4, rot: r() * TAU });
  }
  // far farmsteads in the second row north (seen on taller screens): barn, farmhouse, hay
  for (const st of steads) {
    put('barn_' + (1 + st.v % 3), { x: st.x + st.flip * 17, y: st.y - 3 });
    const hx = st.x - st.flip * 22, hy = st.y + 3;
    put('hut_' + (1 + st.v % 2), { x: hx, y: hy, rot: st.flip * 0.5 });
    P.wisps.push({ x: hx, y: hy, seed: st.v * 37 + 5 });
    for (let i = 0; i < 2; i++) put('hay_' + (1 + (st.v + i) % 3), { x: st.x + st.flip * (4 - i * 9), y: st.y + 11 + r() * 2, rot: r() * TAU });
  }
  // hedgerows: one between the two northern rows of fields, a thin one along the southern edge, and a line of oaks
  // at the back that closes the picture on taller screens
  for (let x = X0 + 4; x < X1 - 4; x += 7 + r() * 9) {
    const y = -55 + Math.sin(x / 61) * 3 + (r() - 0.5) * 5, k = r(), rot = r() * TAU, sc = r();
    if (mills.some(ml => Math.abs(x - ml.x) < 16)) continue;
    if (k < 0.2) put(pick('oak', 3), { x, y: y - 1, rot, s: 0.85 + sc * 0.3 });
    else if (k < 0.86) put(pick('bush', 3), { x, y, rot, s: 1.1 + sc * 0.6 });
  }
  for (let x = X0 + 10; x < X1 - 4; x += 16 + r() * 34) {
    const y = h + 3 + r() * 4, rot = r() * TAU, sc = r();
    if (trackD(x, y) < 12) continue;
    put(pick('bush', 3), { x, y, rot, s: 0.85 + sc * 0.45 });
  }
  for (let rowN = 0; rowN < 2; rowN++) for (let x = X0 - 20, i = 0; x < X1 + 20; x += 13 + r() * 9, i++) {
    put('oak_far_' + (1 + (i + rowN) % 2), { x, y: -118 - rowN * 18 + (r() - 0.5) * 10, rot: r() * TAU, s: 1 + r() * 0.45, alt: 'oak_' + (1 + i % 3) }, NOSHADOW);
  }
  // the grass verge north of the map, the strips between the far fields, the two ends: bushes and the odd oak
  for (let i = 0; i < 150; i++) {
    const x = X0 + 6 + r() * (X1 - X0 - 12), y = -104 + r() * (h + 104 + 20), k = r(), sc = r(), rot = r() * TAU;
    if (x > -8 && x < w + 8 && y > -2 && y < h + 2) continue;          // (inside the map the rules own every tree)
    if (!P.open(x, y, 4) || P.field(x, y) > 0 || paddocks.some(pd => x > pd.x0 - 3 && x < pd.x1 + 3 && y > pd.y0 - 3 && y < pd.y1 + 3)) continue;
    if (mills.some(ml => Math.hypot(x - ml.x, y - ml.y) < 22)) continue;
    if (k < 0.16 && y < -14) put('oak_' + (1 + Math.floor(sc * 3)), { x, y, rot, s: 0.8 + sc * 0.3 });
    else put('bush_' + (1 + Math.floor(sc * 3)), { x, y, rot, s: 0.8 + sc * 0.7 });
  }
  // flowers: clumps in drifts on the open grass, on the map (the 2D meadow's specks) and round it
  for (let k = 0; k < 46; k++) {
    const cx = X0 + 20 + r() * (X1 - X0 - 40), cy = -48 + r() * (h + 60), many = (3 + Math.floor(r() * 5)) * (REAL ? 3 : 1);   // (the real look has no painted dabs: more clumps)
    for (let i = 0; i < many; i++) {
      const a = r() * TAU, q = Math.sqrt(r()) * 12, x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q * 0.7, n = 1 + Math.floor(r() * 3), rot = r() * TAU, sc = r();
      if (P.open(x, y, 3)) put('flowers_' + n, { x, y, rot, s: 0.8 + sc * 0.6 }, NOSHADOW);
    }
  }
  for (const it of P.dress) if (it.name.startsWith('bush_')) it.s *= BUSH_K * 0.85;
  P.dress.sort((p, q) => p.x - q.x);
  plans.set(m, P);
  return P;
}

// ------------------------------------------------------------------------------------------------ helpers

const H = (seed, k) => hash((seed || 0) % 9973, k);
const TINTS = Array.from({ length: 9 }, (_, i) => col('#ffffff').multiplyScalar(0.9 + (i % 3) * 0.07).multiply(col(['#ffffff', '#fff6e0', '#f2ffe6'][Math.floor(i / 3)])));
const cropTint = p => TINTS[(p.seed || 0) % 9];
// Every third cow is the white one with black patches (the 2D COW_PAL2): a tint by role, which the engine paints
// into a copy of the merged body's vertex colours (assets3d.js tintedGeometry).
// (the real look: the white coat is taken down, or the sun burns it out)
const COW_WHITE = { fur: REAL ? '#cfc7b3' : '#ece6d6', fur_head: '#2a2420', fur_spot: '#2a2420', fur_dark: '#2a2420' };
const isWhite = c => (c.seed || 0) % 3 === 0;

// Standing wheat bends in the wind. world3d's prop batches share one rigid material, so the wheat that is simply
// standing (not burning, not just hit, not falling) is drawn here instead, through props.wheat.draw: one instanced
// mesh per look with the grass's sway. The moment a plant is trampled or lit it goes back to world3d (draw returns
// false), which shows the fall, the charring and the flames. The batches are made in decorate() and kept on the plan.
const CROP_CAP = 640, HUB = 25, BUSH_K = 1.6;
const cropM = new WeakMap(), _m4 = new THREE.Matrix4(), _v3 = new THREE.Vector3(), _s3 = new THREE.Vector3();
function wheatBatches(ctx) {
  const out = {};
  for (let v = 1; v <= 4; v++) {
    const name = 'wheat_' + v, root = ctx.has(name) ? ctx.model(name) : null, meshes = [];
    if (!root) continue;
    root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isMesh && !o.userData.outline) meshes.push(o); });
    if (meshes.length !== 1 || Array.isArray(meshes[0].material)) continue;
    const geo = meshes[0].geometry.clone().applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(meshes[0].matrixWorld));
    const mat = ctx.cloneMat(meshes[0].material); mat.side = THREE.DoubleSide; ctx.sway(mat, 5);
    const im = new THREE.InstancedMesh(geo, mat, CROP_CAP);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CROP_CAP * 3).fill(1), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.name = 'farms:' + name;
    ctx.add(im);
    out[name] = { im, n: 0 };
  }
  return out;
}
function drawWheat(p, g) {
  if (p.state !== 'up' || p.burning || p.hitT > 0) return false;
  const cb = plans.get(g.map)?.crops?.['wheat_' + ((p.seed || 0) % 4 + 1)];
  if (!cb || cb.n >= CROP_CAP) return false;
  let m = cropM.get(p);
  if (!m) {
    _m4.compose(_v3.set(p.x, 0, p.y), _q.setFromAxisAngle(_Y, (H(p.seed, 3) - 0.5) * 0.3), _s3.set(1, 0.92 + H(p.seed, 5) * 0.26, 1));
    cropM.set(p, m = new Float32Array(_m4.elements));
  }
  const im = cb.im, c = cropTint(p), i = cb.n++;
  im.instanceMatrix.array.set(m, i * 16);
  im.instanceColor.array[i * 3] = c.r; im.instanceColor.array[i * 3 + 1] = c.g; im.instanceColor.array[i * 3 + 2] = c.b;
  return true;
}

// extra flames for the big burning things (worldSync): tongues, spread (w, d), the height they stand at, their size
// A tongue stands on the model's camera side (south), not inside it: at a height between low and top, where the
// roof, cone or crown is `rad` out from the middle at `low` and narrows by `taper` toward the top (barn: a ridge
// roof `w` long; the others round). Down: scattered over the wreck (w x d).
const BIG_FIRE = {
  barn: { n: 7, w: 30, d: 12, low: 11, top: 22, rad: 11.6, taper: 1, long: true, fh: 9.5, fw: 4.6, time: 11 },
  hut: { n: 4, w: 13, d: 9, low: 7, top: 16.5, rad: 10.5, taper: 0.92, fh: 8, fw: 3.8, time: 9 },
  oak: { n: 4, w: 11, d: 8, low: 8, top: 15, rad: 6.6, taper: 0.5, fh: 8, fw: 3.8, time: 8 },
  hay: { n: 2, w: 5, d: 4, low: 2.5, top: 6.5, rad: 4.4, taper: 0.8, fh: 5.5, fw: 2.8, time: 5 },
};

const SMALL_FIRE = { wheat: 2.6, cabbage: 1.2, fence: 2.2, bush: 2.4 };

// which way a farmhouse's doorway looks (the model's is south, three +Z): to the track on the farms north of it,
// across the yard on the farms south of it (so it is never turned straight away from the camera)
const hutYaw = new WeakMap();
function hutFace(p, g) {
  let a = hutYaw.get(p);
  if (a === undefined) {
    let yd = null;
    for (const y of g.map.yards || []) if (!yd || Math.abs(y.x - p.x) < Math.abs(yd.x - p.x)) yd = y;
    if (!yd) a = 0;
    else if (trackY(p.x) > p.y) a = Math.atan2((yd.x - p.x) * 0.35, 1);
    else a = Math.atan2(yd.x - p.x, 14);
    hutYaw.set(p, a);
  }
  return a;
}

// ------------------------------------------------------------------------------------------------ the module

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#733a25' },
  storybook: {
    background: '#dfe6d2', fog: '#e6e8cf', sky: ['#6fa8d6', '#a9cfe0', '#f1eed8'],
    hemi: ['#d6e8f2', '#8f9a4c', 1.16], sun: ['#ffeec2', 2.8], fill: ['#bcd4f6', 0.42],
    beyond: FARM_EARTH.storybook[11],
    dust: ['#9a7f4c', '#c6aa72', '#e6d4a0'], foot: '#ecdfb4', clod: '#6a4a2a', crack: ['#4a3420', '#6e5232'],
    leaves: ['#e6c860', '#cfae44', '#f2e08e', '#a7c957', '#86b354', '#b8903a'],
  },
  moonrise: {
    fog: '#423454', hemi: ['#a1d6ff','#754358', 1.05], sun: ['#ffe2b5', 2.85], fill: ['#8bbaff', .54],
    beyond: FARM_EARTH.moonrise[11],
    dust: ['#9a7f4c', '#c6aa72', '#e6d4a0'], foot: '#ecdfb4', clod: '#6a4a2a', crack: ['#4a3420', '#6e5232'],
    leaves: ['#d53d31', '#f47827', '#983347', '#ffc865', '#ad412b'],
  },
};

// The real look (js/look3d.js) is drawn on the Storybook style: its light for this level, over that style's.
// (the real look: the camera looks at the shaded side of every barn and farmhouse, so the sky and the ground's
// bounce (ripe fields and pale yards, not grass) carry more of the light here than in the Clearing)
const realLight = REAL ? { ...lighting.storybook, ...{ hemi: ['#dce8f2', '#b3a27a', 1.16], env: 1.0, hemiReal: 0.74, sunReal: 1.22, exposure: 1.0 } } : null;

export default {
  id: 'farms',
  // (the hedgerow's oaks and bushes fall and burn with the Low Wood's models; the bone cow and bone pig load at boot)
  assets: ['env_farms.glb', 'env_forest.glb', 'critter_cow.glb', 'critter_pig.glb', 'critter_chicken.glb'],
  chunk: 256,
  get palette() { return realLight || lighting[style]; },

  // The ground is this module's own material (not the engine's wrapper, whose fade to one flat colour past the map
  // would wash out the fields beyond it): the summer meadow, then yards, tilled fields, the cart track and the spurs.
  ground(m, ctx) {
    const P = planFor(m);
    const tex = new THREE.DataTexture(P.data, P.gw, P.gh, THREE.RGBAFormat);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    ctx.state.mask = tex;
    const mat = ctx.toon({ color: col('#ffffff') });
    ctx.patchWorld(mat, {
      key: 'ground-farms', ground: true, paving: .32, setts: .28,
      uniforms: {
        uSeed: { value: ((Math.floor(m.yards?.[0]?.x ?? 0) * 13) % 1000) / 37 },
        uGC: { value: FARM_GREENS[style].map(col) }, uFC: { value: FARM_EARTH[style].map(col) },
        uFmMask: { value: tex }, uFmOrg: { value: new THREE.Vector2(P.X0, P.Y0) }, uFmSize: { value: new THREE.Vector2(P.gw * CELL, P.gh * CELL) },
        uFmMap: { value: new THREE.Vector2(m.w, m.h) },
      },
      fragmentHead: MEADOW_HEAD + /* glsl */`
      uniform vec3 uFC[12]; uniform sampler2D uFmMask; uniform vec2 uFmOrg; uniform vec2 uFmSize; uniform vec2 uFmMap;`,
      color: /* glsl */`{
        vec2 p = vEgWorld.xz;
        vec3 c = diffuseColor.rgb;
        ${MEADOW_GLSL}
        vec3 grass = c;
        // every edge is drawn with a loose hand: the mask is read a little off, by a slow noise
        vec2 wob = (vec2(eg_noise(p / 5.0 + 3.1), eg_noise(p / 5.0 + 17.7)) - 0.5) * 3.2;
        vec4 mk = texture2D(uFmMask, (p + wob - uFmOrg) / uFmSize);
        vec4 mk0 = texture2D(uFmMask, (p - uFmOrg) / uFmSize);
        // the cart track's centre line (trackY in the rules) and the spurs up to the yards
        float tsl = cos(p.x / 95.0) * 0.2105 + cos(p.x / 37.0 + 1.0) * 0.1081;
        float dT = abs(p.y - (98.0 + sin(p.x / 95.0) * 20.0 + sin(p.x / 37.0 + 1.0) * 4.0)) / sqrt(1.0 + tsl * tsl);
        float dP = min(dT, (1.0 - mk0.b) * 10.0);

        // trodden yards: pale packed earth, scuffed, with a grassy rim
        float yd = 1.3 * (1.0 - mk.g) + (eg_noise(p / 6.0 + 9.0) - 0.5) * 0.45;
        float yard = 1.0 - smoothstep(0.9, 1.06, yd), core = 1.0 - smoothstep(0.6, 0.96, yd);
        float en = eg_noise(p / 8.0 + 5.0) * 0.7 + eg_noise(p / 2.6 + 1.0) * 0.3;
        vec3 earth = mix(uFC[0], uFC[1], smoothstep(0.25, 0.7, en));
        earth = mix(earth, uFC[2], smoothstep(0.62, 0.9, en) * 0.6 + core * 0.12);
        earth *= 0.96 + 0.07 * eg_noise(vec2(p.x * 0.5 + p.y * 0.2, p.y * 0.9));
        c = mix(c, mix(mix(grass, earth, 0.55), earth, core), yard);

        // tilled fields: furrows running east and west, a ridge under every row of the crop, a soft headland
        float fc = mk.r * smoothstep(4.5, 7.0, dT);
        float code = mk.a * 255.0, wheat = step(127.5, code), fph = mod(code, 128.0) / 127.0;
        float ridge = 1.0 - abs(fract(p.y / ${PERIOD.toFixed(4)} - fph + 0.5 + (eg_noise(vec2(p.x * 0.11, p.y * 0.3)) - 0.5) * 0.22) * 2.0 - 1.0);
        float fur = smoothstep(0.2, 0.8, ridge);
        vec3 soil = mix(uFC[3], uFC[4], fur);
        soil = mix(soil, uFC[5], eg_noise(p / 11.0 + 2.0) * 0.45);
        soil *= 0.93 + 0.12 * eg_noise(vec2(p.x * 0.07, p.y * 0.5) + 31.0);
        float fleck = smoothstep(0.7, 0.8, eg_noise(p * vec2(0.8, 1.7) + 7.0)) * fur;
        soil = mix(soil, mix(uFC[7], uFC[6], wheat), fleck * 0.55);${REAL ? `
        // (the real look's wheat is thin straws, not painted bands: chaff and stubble lie between its rows)
        soil = mix(soil, uFC[6] * vec3(0.9, 0.86, 0.8), wheat * (0.2 + 0.24 * eg_noise(p * vec2(0.5, 1.3) + 23.0)));` : ''}
        float head = smoothstep(0.02, 0.5, fc), inner = smoothstep(0.4, 0.92, fc);
        c = mix(c, mix(mix(grass, soil, 0.55) * 0.94, soil, inner), head);

        // the track and its spurs: two ruts, worn earth either side, grass down the crown
        float wn = eg_noise(p / 7.0 + 11.0);
        float pw = 4.5 + wn * 1.3;
        float onP = 1.0 - smoothstep(pw - 1.4, pw + 0.9, dP);
        vec3 dirt = mix(uFC[8], uFC[9], 0.25 + 0.6 * eg_noise(p / 3.2 + 1.0));
        dirt = mix(dirt, uFC[2], smoothstep(0.6, 0.9, eg_noise(p / 12.0 + 40.0)) * 0.35);
        float rut = 1.0 - smoothstep(0.45, 1.15, abs(dP - 2.1));
        float crown = (1.0 - smoothstep(0.55, 1.5, dP)) * (0.35 + 0.5 * eg_noise(vec2(p.x * 0.22, p.y * 0.8) + 3.0));
        vec3 pc = mix(dirt, uFC[10], rut * 0.7);
        pc = mix(pc, mix(grass, uGC[1], 0.4), crown);
        c = mix(c, pc, onP * (0.8 + 0.2 * wn));

        // wildflowers in a few drifts on the open grass (yellow, cream, pink, as the 2D meadow's specks)
        float open = (1.0 - yard) * (1.0 - head) * (1.0 - onP);
        float drift = smoothstep(0.7, 0.88, eg_noise(p / 26.0 + uSeed * 1.7 + 5.0));
        vec2 cell = floor(p / 3.4);
        float fh = eg_hash(cell + 11.0);
        if (open > 0.9 && drift > 0.0 && fh > 1.0 - 0.2 * drift) {
          vec2 q = fract(p / 3.4) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.35;
          float fr = length(q);
          vec3 flc = uGC[9 + int(mod(floor(fh * 997.0), 3.0))];
          c = mix(c, mix(flc, flc * vec3(0.86, 0.84, 0.8), smoothstep(0.1, 0.28, fr)), ${REAL ? '(1.0 - smoothstep(0.05, 0.09, fr)) * 0.85' : '1.0 - smoothstep(0.25, 0.3, fr)'});   // (the real look: a speck; the modelled clumps are its flowers)
        }
        // far from the map the country cools and flattens into haze
        float egOut = max(max(-p.x, p.x - uFmMap.x), max(-p.y, p.y - uFmMap.y));
        c = mix(c, uFC[11], smoothstep(150.0, 520.0, egOut) * 0.7);
        diffuseColor.rgb = c;
      }`,
    });
    return mat;
  },

  // Static scenery. Only the far fields' rows of crop are placed here (one model a row, bending in the wind);
  // everything else beyond the map (hedges, oaks, paddock fences, haystacks, mills, far farmsteads, scarecrows,
  // flowers) is in the plan's `dress` list and is put into world3d's own prop batches each frame by worldSync()
  // below: those models are baked to one draw call each, and most of them are batches the rules' props use anyway.
  decorate(m, ctx) {
    const P = planFor(m);
    P.crops = ctx.state.crops = null;
    P.hi = ctx.quality !== 'low';
    // (a first build before env_farms.glb has landed: the level is built again when it does)
    if (!ctx.has('field_wheat_row') || !ctx.has('field_cabbage_row')) return;
    P.crops = wheatBatches(ctx);
    ctx.state.crops = P.crops;
    let s = 4242 + Math.floor((m.yards?.[0]?.x ?? 0) * 31);
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // crops are single-sided sheets: drawn from both sides
    const cropMat = tall => src => { const mt = ctx.cloneMat(src); mt.side = THREE.DoubleSide; return ctx.sway(mt, tall); };
    const ROWW = { shadows: false, material: cropMat(5) }, ROWC = { shadows: false, material: cropMat(9) };
    for (const f of P.patches) {
      if (f.crop === 'fallow') continue;
      const wheat = f.crop === 'wheat', n = Math.max(1, Math.round((f.x1 - f.x0 - 3) / 24)), step = (f.x1 - f.x0 - 3) / n;
      for (let y = f.y0 + 4; y <= f.y1 - 2.5; y += 7) for (let i = 0; i < n; i++) {
        const x = f.x0 + 1.5 + (i + 0.5) * step;
        if (trackD(x, y) < 9) continue;
        ctx.place(wheat ? 'field_wheat_row' : 'field_cabbage_row', { x: x + (r() - 0.5), y: y + (r() - 0.5) * 0.8, rot: (r() - 0.5) * 0.05, sx: step / 24, sy: 0.9 + r() * 0.25, sz: 1 }, wheat ? ROWW : ROWC);
      }
    }
  },

  // grass on the meadow only: none in the fields, the yards or on the track
  grass(m, ctx) {
    const P = planFor(m);
    ctx.scatterGrass((x, y) => {
      if (x < P.X0 || x > P.X1 || y < P.Y0 || y > P.Y1) return 1;
      if (P.field(x, y) > 0.3) return 0;
      const yd = P.yardD(x, y);
      if (yd < 0.8) return 0;
      const pd = P.pathD(x, y);
      if (pd < 4.6) return pd < 1.2 ? 0.35 : 0;
      return yd < 1.05 ? 0.5 : 1;
    }, { top: 112, bottom: 40, side: 90 });
  },

  // ---- how the rules' things are shown (world3d.js finds the models by name: <kind>_<seed % n + 1>[__down])
  props: {
    // barns keep their doors to the south, to the camera, as the 2D sprites do (turned to the track, the farms south
    // of it would show a blank back wall); the round farmhouses turn their doorways to the yard
    // (fire: 'plain': the big fires are this module's own, see BIG_FIRE)
    barn: { fire: 'plain', fall: 'squash' },
    oak: { fire: 'plain' },
    hut: { fire: 'plain', yaw: hutFace, fall: 'squash' },
    hay: { fire: 'plain', yaw: p => H(p.seed, 3) * TAU, downYaw: p => -(p.fallA || 0), scale: p => 0.95 + H(p.seed, 5) * 0.15, fall: 'squash' },
    // crops stand along their rows (the clumps are wider that way) and fall the way the boss went
    wheat: { draw: drawWheat, yaw: p => (H(p.seed, 3) - 0.5) * 0.3, downYaw: p => -(p.fallA || 0), scale: p => [1, 0.92 + H(p.seed, 5) * 0.26, 1], tint: cropTint, shadow: false, fade: false, fall: 'squash' },
    cabbage: { yaw: p => (H(p.seed, 3) - 0.5) * 0.3, downYaw: p => -(p.fallA || 0), scale: p => 0.94 + H(p.seed, 5) * 0.16, tint: cropTint, shadow: false, fade: false, fall: 'squash' },
    fence: { fade: false },
    // the hedgerow's bushes at the size of the 2D sprite (about 7 across, the model is about 3.5; world3d's default
    // of 1.15 to 1.45 leaves them no bigger than a grass tuft from the game camera)
    bush: { scale: p => BUSH_K * (1.15 + H(p.seed, 5) * 0.3) },
  },
  critters: {
    // (white cows have their own pool of views; clip() is only used to reach the view: it returns nothing, so the
    // engine's own choice of clip stands. tintRoles is there for the day the engine can tint a merged body by role)
    cow: { variantKey: c => isWhite(c) ? 'white' : '', tintRoles: c => isWhite(c) ? COW_WHITE : null },
  },

  // Called by world3d between its begin() and end(): the plan's dressing that the camera can see goes into the prop
  // batches (one draw call a model), and the mills' sails, which turn with the wind.
  worldSync(g, api, dt, t) {
    const P = planFor(g.map), seen = api.seen, D = P.dress;
    // (the standing wheat that props.wheat.draw gathered this frame)
    for (const k in P.crops || {}) {
      const cb = P.crops[k], im = cb.im;
      im.count = cb.n; im.visible = cb.n > 0;
      if (cb.n) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
      cb.n = 0;
    }
    if (!seen) return;
    const xa = seen.x0 - 46, xb = seen.x1 + 46, ya = seen.y0 - 46, yb = seen.y1 + 30;
    let lo = 0, hi = D.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (D[mid].x < xa) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < D.length && D[i].x <= xb; i++) {
      const it = D[i];
      if (it.y < ya || it.y > yb) continue;
      if (!api.put(it.name, it, it.o) && it.alt) api.put(it.alt, it, it.o);
    }
    // Fire on the big things. world3d spends its flame budget nearest the middle of the picture, one tongue a crop,
    // so with a field alight a burning barn, farmhouse, oak or haystack off to one side got none and only darkened
    // (in 2D every burning prop carries its own flames). These are extra tongues for those four kinds, always drawn.
    // Every second burning crop, fence rail and bush also gets one small tongue of its own, so a whole field alight
    // reads as one out to its edges.
    let fl = 90, sm = P.hi ? 220 : 110;
    for (const p of g.props) {
      if (!p.burning || p.state === 'gone' || p.x < xa || p.x > xb || p.y < ya || p.y > yb) continue;
      const F = BIG_FIRE[p.kind];
      if (!F) {
        const top = SMALL_FIRE[p.kind];
        if (top && sm > 0 && (p.id & 1)) {
          const sd = (p.seed || 0) % 997, pow = clamp(p.burnT / 0.6, 0, 1);
          api.flame(p.x + (H(sd, 2) - 0.5) * 2, p.y + 0.6, p.state === 'up' ? top : 0.3, (3.4 + 2 * H(sd, 8)) * (0.8 + 0.25 * Math.sin(t * 8 + sd)) * pow, 2 + H(sd, 9), H(sd, 20), 0.9 * pow);
          sm--;
        }
        continue;
      }
      if (fl <= 0) continue;
      const up = p.state === 'up', sd = (p.seed || 0) % 997, kb = clamp(p.burnT / F.time, 0, 1);
      const pow = clamp(p.burnT / 0.6, 0, 1) * (0.35 + 0.65 * (kb > 0.85 ? (1 - kb) / 0.15 : 1));
      for (let j = 0; j < F.n && fl > 0; j++, fl--) {
        const u = H(sd + j * 13, 2) - 0.5, v = H(sd + j * 13, 4), fk = 0.8 + 0.25 * Math.sin(t * (6.5 + j) + j * 2.3 + sd);
        let fx = p.x + u * F.w, fy = p.y + (v - 0.25) * F.d, base = 0.4 + v * 1.6;
        if (up) {
          const hh = (j + H(sd + j, 6)) / F.n, rr = F.rad * (1 - hh * F.taper), a = u * 2.3;
          base = F.low + (F.top - F.low) * hh;
          if (F.long) fy = p.y + rr + 0.7; else { fx = p.x + Math.sin(a) * rr; fy = p.y + Math.cos(a) * rr + 0.7; }
        }
        api.flame(fx, fy, base,
          F.fh * (0.7 + 0.5 * H(sd + j, 8)) * fk * pow, F.fw * (0.7 + 0.5 * H(sd + j, 9)), H(sd, j + 20), 0.95 * Math.min(1, pow * 1.6));
      }
    }
    const wd = g.map.wind, k = 0.42 + Math.min(0.5, Math.hypot(wd?.x || 0, wd?.y || 0) * 0.03);
    for (const ml of P.mills) {
      if (ml.x < xa || ml.x > xb) continue;
      // (the sails' model is modelled round its hub, 25 up; the hub is 7.6 out from the tower's axis on its door
      // side. Turning about the hub: the instance is moved back by where the turn carries the hub)
      _q.setFromAxisAngle(_Y, ml.rot).multiply(_q2.setFromAxisAngle(_Z, -(t * k + ml.ph)));
      _v3.set(0, HUB, 0).applyQuaternion(_q);
      api.put('windmill_sails', { x: ml.x + Math.sin(ml.rot) * 7.6 - _v3.x, h: HUB - _v3.y, y: ml.y + Math.cos(ml.rot) * 7.6 - _v3.z, q: _q }, SHADOW);
    }
  },

  // a thread of smoke from every farmhouse's smoke hole while it stands and is not on fire (render-only in 2D too)
  over(g, ctx, dt, t) {
    const L = ctx.fx;
    if (!L?.NORM) return;
    const seen = ctx.seen;
    if (!seen) return;
    const wd = g.map.wind, wx = (wd?.x || 5) * 0.35, wy = (wd?.y || -2) * 0.35;
    const C = L.C ? L.C('#efe9da') : col('#efe9da'), PUFF = L.cells?.PUFF ?? 1;
    const wisp = (x, y, top, seed) => {
      if (x < seen.x0 - 30 || x > seen.x1 + 30 || y < seen.y0 - 30 || y > seen.y1 + 60) return;
      for (let i = 0; i < 5; i++) {
        const q = (t / 3.4 + i / 5 + H(seed, 7)) % 1, sway = Math.sin(t * 1.3 + i * 2.1 + seed) * (0.3 + q * 1.4);
        L.NORM.add(x + wx * q * q * 3 + sway, top + q * 13, y + wy * q * q * 3, C, 0.34 * Math.sin(Math.PI * Math.min(1, q * 1.15)) * (1 - q * 0.6), 1.5 + q * 4.2, PUFF, seed + i);
      }
    };
    for (const p of g.props) if (p.kind === 'hut' && p.state === 'up' && !p.burning) wisp(p.x, p.y, 18.6, p.seed || 0);
    for (const ws of planFor(g.map).wisps) wisp(ws.x, ws.y, 18.6, ws.seed);
  },

  dispose(ctx) {
    ctx.state.mask?.dispose();
    for (const k in ctx.state.crops || {}) { ctx.state.crops[k].im.geometry.dispose(); ctx.state.crops[k].im.material.dispose(); }
  },
};
