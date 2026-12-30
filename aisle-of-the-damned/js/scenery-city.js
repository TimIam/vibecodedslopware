// The cities, dressed: walls with towers and gates in the race's own style, a monument for each plaza, and what fills
// the streets between them. js/city.js lays a city out and the server's collision matches it, so nothing here may
// look solid where you can walk. What is drawn is therefore one of four things:
//   - standing where the layout is already solid (the walls, the fountain, the river, against a housefront);
//   - ankle high (rugs, baskets, flower beds, kerbs);
//   - no thicker than a lamp post (masts, notice boards, a monument's stem);
//   - overhead (garlands, awnings, signs), cut away round the hero like any roof (scenery-scatter.js seeThrough).
// Nothing stands on a door, a person or a place you use, nor between one and the camera: clear() and hides().
//
//   dressCity(city, { zone, y, people, lots })    called by main.js buildCity
//   tickCity(...)                                 once a frame from scenery.js: what is near, whose lot is whose, smoke
//
// Models: assets/blockout/cty_*.glb (tools/art/cty.py), plants and props by name from env_props.glb.
import * as THREE from 'three';
import { hashStr, rng } from './rng.js';
import { clashes, floorPlan } from './clearance.js';
import { wallsFor } from './solids.js';
import { SOLID } from './solid-data.js';
import { batcher, loadParts, partMaterial, propParts } from './scenery-kit.js';
import { uTime, lightPools, poolMaterial } from './scenery-scatter.js';
import { fountainWater } from './scenery-fountain.js';

const CHUNK = 90, TILT = 1.28;      // the camera's pitch: something h metres tall hides the ground for TILT * h behind it
const LOOK = {
  hearthfolk: { lamp: 'lamp_post', lights: 'lights_warm', tree: ['tree_apple', 'tree_birch'], low: ['bush_flower', 'flowers', 'wheat'], crop: ['wheat', 'bush_flower'], hedge: 'hedge', yard: ['hay_bale', 'wheat_sheaf', 'beehive'], beast: 'chicken', parasol: ['a', 'c'], stem: '#8d6b45' },
  mosskin: { lamp: 'lamp_post_moss', lights: 'lights_green', tree: ['tree_mush_teal', 'tree_mush_red', 'tree_mush_purple'], low: ['fern', 'mushrooms', 'glowshrooms'], crop: ['mushrooms', 'glowshrooms', 'fern'], hedge: 'fern', yard: ['log', 'spore_pod', 'stump'], beast: 'snail', parasol: ['b', 'd'] },
  brassborn: { lamp: 'lamp_post_brass', lights: 'lights_warm', tree: ['tree_birch', 'tree_pine'], low: ['bush', 'hedge'], crop: ['bush', 'wheat'], hedge: 'hedge', yard: ['cog_pile', 'boiler', 'gear_half'], beast: null, parasol: ['c', 'a'] },
  tuskling: { lamp: 'lamp_post_tusk', lights: 'lights_warm', tree: ['tree_thorn', 'tree_oak_b'], low: ['bush_dry', 'grass_tall'], crop: ['bush_flower', 'wheat', 'bush_dry'], hedge: 'bush_dry', yard: ['drying_rack', 'cook_pot', 'woodpile'], beast: 'chicken', parasol: ['c', 'a'] },
  glimmerfae: { lamp: 'lamp_post_fae', lights: 'lights_cyan', tree: ['tree_willow', 'tree_birch'], low: ['flowers', 'shells', 'reeds'], crop: ['bush_flower', 'fern', 'flowers'], hedge: 'bush_flower', yard: ['net_rack', 'coral_a', 'buoy'], beast: 'gull', parasol: ['b', 'd'] },
};
const RACES = Object.keys(LOOK);
const GLOW = { lights_warm: '#ffb060', lights_green: '#8fe07a', lights_cyan: '#7fd8f0' };
let poolMat = null;

const SMALL = /^(flowers|grass|mushrooms|glowshrooms|shells|wheat|reeds|fern)/;     // too low to be worth a shadow
// More than one look to a building: models with the base's footprint and door (docs/ART-2.md). js/city.js and
// js/zone.js go on naming the base; which look a building wears is chosen here, when it is drawn, by a hash of its id,
// and never the one its nearest neighbours of the same kind already wear.
const VARIANTS = {
  bld_house_hearthfolk: 2, bld_store_hearthfolk: 1, bld_house_brassborn: 2, bld_store_brassborn: 1, town_store: 1,
  bld_house_mosskin: 2, bld_store_mosskin: 1, bld_house_tuskling: 2, bld_store_tuskling: 1, bld_house_glimmerfae: 2, bld_store_glimmerfae: 1,      // how many beside the base: _b, _c
};
const looks = new WeakMap();
function lookOf(list, idOf) {
  const out = new Map(), done = [];
  for (const p of list) {
    const n = (VARIANTS[p.model] || 0) + 1; if (n < 2) continue;
    const near = done.filter(q => q.p.model === p.model).map(q => ({ i: q.i, d: Math.hypot(q.p.x - p.x, q.p.z - p.z) })).filter(q => q.d < 45).sort((u, v) => u.d - v.d), h = hashStr(String(idOf(p))) % n;
    const score = i => { const k = near.findIndex(q => q.i === i); return k < 0 ? 99 : k; };      // the look worn by the nearest is the last choice
    let i = h; for (let t = 1; t < n; t++) { const c = (h + t) % n; if (score(c) > score(i) && score(i) < n - 1) i = c; }
    done.push({ p, i }); out.set(p, p.model + ['', '_b', '_c'][i]);
  }
  return out;
}
// Vane's sign is rare: of the warehouses people can buy, two at most (in the docks, well apart) still wear it, and the
// rest are plain bonded stores.
function bonded(plots, out) {
  const all = plots.filter(p => p.model === 'bld_vane_warehouse'), his = [];
  for (const p of all.filter(q => q.district === 'docks').sort((a, b) => hashStr(String(a.id)) - hashStr(String(b.id)))) if (his.length < 2 && !his.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 70)) his.push(p);
  for (const p of all) if (!his.includes(p)) out.set(p, 'bld_vane_warehouse_b');
  return out;
}
export function houseModel(p, city) { if (!looks.has(city)) looks.set(city, bonded(city.plots, lookOf(city.plots, q => q.id))); return looks.get(city).get(p) || p.model; }
export function landmarkModel(l, all) { if (!looks.has(all)) looks.set(all, lookOf(all, q => Math.round(q.x) + ',' + Math.round(q.z))); return looks.get(all).get(l) || l.model; }

// Lit windows. Every glow_ part of a building burns low by day and full at night, and one window in five is dark:
// whoever lives there is out, or asleep, or behind on the candles. A window is an island of the glow mesh (panes within
// half a metre are one window), numbered once per model; the building's place in the world does the rest.
const uHouse = { value: 0.3 };
function numberWindows(geo) {
  if (geo.attributes.aWin) return;
  const p = geo.attributes.position, n = p.count, up = Array.from({ length: n }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map();
  for (let i = 0; i < n; i++) { const k = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2); if (at.has(k)) up[find(i)] = find(at.get(k)); else at.set(k, i); }
  const ix = geo.index; if (ix) for (let i = 0; i < ix.count; i += 3) { up[find(ix.getX(i))] = find(ix.getX(i + 1)); up[find(ix.getX(i + 1))] = find(ix.getX(i + 2)); }
  const sum = new Map(); for (let i = 0; i < n; i++) { const r = find(i), s = sum.get(r) || [0, 0, 0, 0]; s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3]++; sum.set(r, s); }
  const wins = [], id = new Map();
  for (const [r, s] of sum) { const c = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; let w = wins.findIndex(q => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < 0.55); if (w < 0) w = wins.push(c) - 1; id.set(r, w); }
  geo.setAttribute('aWin', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => id.get(find(i)) + 1), 1));
}
export function houseGlow(mesh) {
  const mat = mesh.material; if (!mat.name?.startsWith('glow_') || !mat.isMeshStandardMaterial) return;
  numberWindows(mesh.geometry);
  if (mat.userData.house) return; mat.userData.house = true;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (s, r) {
    prev?.call(this, s, r); s.uniforms.uHouse = uHouse;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWin; varying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLit = step(0.2, fract(sin(dot(vec3(aWin, floor(modelMatrix[3].xz)), vec3(12.9898, 78.233, 37.719))) * 43758.5453));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHouse; varying float vLit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= ' + (mat.name === 'glow_warm' ? 'vLit > 0.5 ? uHouse : 0.05;' : 'uHouse;'));      // only lamplight goes out: signs, beacons and mushrooms do not
  };
  mat.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|house' + (mat.name === 'glow_warm' ? 1 : 0); };
  mat.needsUpdate = true;
}

// 'soft' (software GL): the walls, the monuments, the pitches and the signs, without the planting and the clutter.
const SOFT = /^(bush|fern|flowers|grass|reeds|mushrooms|glowshrooms|coral|wheat|bones|pebbles|rail|traffic_cone|chicken|cow|crab|gull|sheep|snail|ox|spore_pod|bedroll|tidepool|snow_drift)/;      // nobody is stopped by these
let soft = false;
export function cityQuality(q) { soft = q === 'soft'; }
const EXTRA = /^cty_street\/(cat|baskets|crates|barrels|sacks|bench|planter|bed|trolley|drain|hatch|laundry|lights)/;

let cur = null;
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), M = new THREE.Matrix4(), Co = new THREE.Color();

// instances of one model of a kit, in chunks that cull on their own. items: { x, y, z, rot, tilt, sx, sy, sz, color }
function place(group, parts, items, cast) {
  if (!parts?.length || !items.length) return;
  const cells = new Map();
  for (const it of items) { const k = Math.floor(it.x / CHUNK) + ',' + Math.floor(it.z / CHUNK); (cells.get(k) || cells.set(k, []).get(k)).push(it); }
  for (const arr of cells.values()) for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geometry, p.material, arr.length), tint = !p.glow && arr.some(i => i.color);
    arr.forEach((it, i) => {
      E.set(it.tilt || 0, it.rot || 0, it.roll || 0, 'YXZ');
      im.setMatrixAt(i, M.compose(P.set(it.x, it.y || 0, it.z), Q.setFromEuler(E), Sc.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1)));
      if (tint) im.setColorAt(i, Co.set(it.color || '#fff'));
    });
    im.castShadow = cast && !p.glow; im.receiveShadow = true; im.computeBoundingSphere();
    group.add(im);
  }
}

// what the dressing of this city takes up on the ground, for whoever walks about in it; null until it is all there
export const cityFloor = city => (cur?.city === city ? cur.floor || null : null);
// the same for the hero, his company and the monsters: trees, lamps, benches, crates ... as walls (js/solids.js)
export const cityWalls = city => (cur?.city === city ? cur.walls || null : null);

// who: everybody who stands in this city (js/clearance.js standing): furniture and plants that would stand in one are left out
export function dressCity(city, { zone, y = () => 0, people = [], lots = null, who = null }) {
  const group = new THREE.Group(); group.name = 'city'; group.userData.own = true; zone.add(group);
  const race = city.race || null, L = LOOK[race || 'hearthfolk'], r = rng((city.seed || 77) + 5), trade = city.kind === 'trade';
  const me = cur = { city, zone, group, propOf: lots, lots: null, smoke: null, next: 0, pools: [] };
  const alive = () => cur === me && group.parent;

  // ---- where things may go
  const spots = [...people.filter(n => n.x != null).map(n => [n.x, n.z]), ...Object.values(city.npcSpots || {}), ...city.civic.filter(c => !c.r).map(c => c.door || [c.x, c.z]), ...city.civic.filter(c => !c.w && !c.r).map(c => [c.x, c.z]), city.spawn, city.arrival].filter(Boolean);
  me.spots = spots;
  const doors = [...city.plots.map(p => p.step), ...city.gates.map(g => g.door)];
  const near = (list, x, z, d) => { for (const p of list) { const a = p[0] - x, b = p[1] - z; if (a < d && a > -d && b < d && b > -d && Math.hypot(a, b) < d) return true; } return false; };      // (asked tens of thousands of times: hypot only for what is close)
  const covers = (list, x, z, h, w) => list.some(([a, b]) => { const back = -(a - x + b - z) * Math.SQRT1_2, side = Math.abs(a - x - b + z) * Math.SQRT1_2; return side < w + 0.5 && back > -w && back < h * TILT - 0.6 + w; });
  const inBuilding = (x, z, pad = 0) => boxes.some(b => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); return Math.abs(dx * c - dz * s) < b.hw + pad && Math.abs(dx * s + dz * c) < b.hd + pad; });
  const boxes = [...city.plots.map(p => ({ x: p.x, z: p.z, rot: p.rot, hw: p.w / 2, hd: p.d / 2 })), ...city.civic.filter(c => c.w).map(c => ({ x: c.x, z: c.z, rot: c.rot, hw: c.w / 2, hd: c.d / 2 }))];
  const segs = city.streets.flatMap(st => st.pts.slice(1).map((b, i) => ({ st, a: st.pts[i], b, len: Math.hypot(b[0] - st.pts[i][0], b[1] - st.pts[i][1]) })));
  const street = (x, z, pad = 0) => segs.some(({ st, a, b, len }) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (len * len))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < st.w / 2 + pad; });
  const square = (x, z, pad = 0) => city.squares.some(s => s.r ? Math.hypot(x - s.x, z - s.z) < s.r + pad : Math.abs(x - s.x) < s.hw + pad && Math.abs(z - s.z) < s.hd + pad);
  const taken = [];
  const free = (x, z, d) => { for (const t of taken) { const a = t[0] - x, b = t[1] - z, R = d + t[2]; if (a < R && a > -R && b < R && b > -R && Math.hypot(a, b) < R) return false; } return true; };
  const ok = (x, z, h, w) => !near(spots, x, z, w + 1.7) && !near(doors, x, z, w + 1.1) && !covers(spots, x, z, h, w) && (h < 1 || !covers(doors, x, z, h, w)) && free(x, z, w);
  const kit = new Map(), plants = new Map();             // model -> items; 'file/model'
  const add = (file, name, it) => { const k = file + '/' + name; (kit.get(k) || kit.set(k, []).get(k)).push({ y: y(it.x, it.z), ...it, ...(it.dy ? { y: y(it.x, it.z) + it.dy } : {}) }); };
  const plant = (name, x, z, o = {}) => { if (name) (plants.get(name) || plants.set(name, []).get(name)).push({ x, z, y: y(x, z) - 0.02, rot: r() * 6.28, s: 1, ...o }); };
  const styleOf = p => race || RACES.find(k => p?.model?.endsWith(k)) || 'hearthfolk';
  const S = 'cty_street';

  walls(city, race, add);
  // a trader's pitch: a rug of goods under an awning, or a parasol, or nothing but optimism
  const pitch = (x, z, rot, k) => {
    me.pools.push({ x, z, r: 2.6, color: GLOW[LOOK[k].lights] });
    const w = r(), c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, rot: rot + (r() - 0.5) * 0.4 }), j = (r() - 0.5) * 0.2;
    add(S, 'wares_' + k, { x, z, rot: rot + j }); taken.push([x, z, 2.1]);
    if (w < 0.62) add(S, 'canopy_' + k, { x, z, rot: rot + j, sx: 0.92 + r() * 0.16, sy: 0.92 + r() * 0.16, color: r.pick(['#ffffff', '#e8dcc0', '#ffe9b8', '#d8e4e0']) });
    else if (w < 0.85) add(S, 'parasol_' + r.pick(LOOK[k].parasol), at(-0.4, -0.7));
    add(S, r.pick(['crates_a', 'barrels_a', 'sacks_a', 'baskets_a']), at(-2.0, -0.5)); if (r() < 0.5) add(S, r.pick(['crates_a', 'barrels_a', 'sacks_a', 'cat']), at(2.0, -0.7));
  };

  // ---- lamps: the race's own post, instanced
  for (const [x, z, rot] of city.lamps) { plant(L.lamp, x, z, { rot, y: y(x, z) }); taken.push([x, z, 0.5]); }

  // ---- the plaza
  if (!trade) {
    add('cty_monuments', 'mon_' + race, { x: 0, z: 0, rot: Math.PI / 4 }); taken.push([0, 0, 1.4]);
    const roads = city.gates.map(g => Math.atan2(g.z, g.x)), off = a => Math.min(...roads.map(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))));
    // a ring of eight masts between the roads, garlands from the monument out to them and round
    const a0 = roads[0] + Math.PI / 8, masts = [];
    for (let k = 0; k < 8; k++) { let a = a0 + k * Math.PI / 4, q = 13.2; for (const [da, dq] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 1.4], [0, -1.6]]) if (ok(Math.cos(a + da) * (q + dq), Math.sin(a + da) * (q + dq), 1, 0.2)) { a += da; q += dq; break; } const m = [Math.cos(a) * q, Math.sin(a) * q]; masts.push(m); add(S, 'mast_' + race, { x: m[0], z: m[1], rot: r() * 0.5 - 0.6 }); taken.push([...m, 0.3]); }
    masts.forEach((m, k) => { const n = masts[(k + 1) % 8]; string(add, k % 2 ? L.lights : 'bunting_' + race, [0, 0], m, 4.35, 4.75); string(add, k % 2 ? 'bunting_' + race : L.lights, m, n, 4.7, 4.7); });
    // pitches along the rim, facing in; parasols, beds and benches inside them
    for (let k = 0; k < 30; k++) {
      const a = k / 30 * Math.PI * 2 + 0.07, q = 21.2, x = Math.cos(a) * q, z = Math.sin(a) * q, rot = Math.atan2(-x, -z);
      if (off(a) * q < 7.6 || !ok(x, z, 2.9, 1.9)) continue;
      pitch(x, z, rot, race);
    }
    for (let k = 0; k < 90; k++) {
      const a = r() * 6.28, q = 5.5 + r() * 18, x = Math.cos(a) * q, z = Math.sin(a) * q, w = r(), rot = Math.atan2(-x, -z);
      const [name, h, rad] = w < 0.2 ? ['parasol_' + r.pick(L.parasol), 2.7, 1.5] : w < 0.42 ? ['bed', 0.5, 1.1] : w < 0.58 ? ['bench', 0.9, 0.9] : w < 0.7 ? ['baskets_a', 0.4, 0.8] : w < 0.82 ? ['planter_' + r.pick(['a', 'b']), 0.7, 0.8] : w < 0.9 ? ['crates_a', 0.8, 0.8] : w < 0.94 ? ['cat', 0.3, 0.4] : w < 0.97 ? ['trolley', 1, 0.7] : ['notice', 2.2, 0.9];
      if (off(a) * q < 4.2 && h > 0.35 || !ok(x, z, h, rad)) continue;
      add(S, name, { x, z, rot: rot + (r() - 0.5) * 0.7 }); taken.push([x, z, rad + 0.7]);
      if (name.startsWith('parasol')) { add(S, 'baskets_a', { x: x + 0.7, z: z + 0.5, rot: r() * 6 }); if (r() < 0.6) add(S, 'crates_a', { x: x - 0.8, z: z + 0.4, rot: r() * 6 }); }
    }
    for (let k = 0; k < 5; k++) { const a = r() * 6.28, q = 6 + r() * 16; plant(L.beast, Math.cos(a) * q, Math.sin(a) * q, { s: 0.9 }); }
  } else {
    // Brindlemarket's squares: a pitch of every race in turn round the edge, parasols and beds between
    for (const s of city.squares) if (s.hw) {
      const per = [], wharf = s.id === 'wharf';
      if (!wharf) for (let u = -s.hw + 4; u <= s.hw - 4; u += 6.2) per.push([u, -s.hd + 11, 0], [u, s.hd - 11, Math.PI]);
      if (!wharf) for (let u = -s.hd + 14; u <= s.hd - 14; u += 6.2) per.push([-s.hw + 13, u, Math.PI / 2], [s.hw - 13, u, -Math.PI / 2]);
      per.forEach(([dx, dz, rot], i) => { const x = s.x + dx, z = s.z + dz, k = RACES[i % 5]; if (street(x, z, 1) || inBuilding(x, z, 2) || !ok(x, z, 2.9, 1.9)) return; pitch(x, z, rot, k); });
      const n = Math.min(160, s.hw * s.hd * 4 / 34);
      for (let k = 0; k < n; k++) {
        const x = s.x + (r() * 2 - 1) * (s.hw - 2), z = s.z + (r() * 2 - 1) * (s.hd - 2), w = r();
        const [name, h, rad] = w < 0.16 && !wharf ? ['parasol_' + r.pick(['a', 'b', 'c', 'd']), 2.7, 1.5] : w < 0.34 && !wharf ? ['bed', 0.5, 1.1] : w < 0.48 ? ['bench', 0.9, 0.9] : w < 0.62 ? ['baskets_a', 0.4, 0.8] : w < 0.76 ? ['crates_a', 0.8, 0.8] : w < 0.86 ? ['barrels_a', 0.7, 0.7] : w < 0.92 ? ['sacks_a', 0.8, 0.7] : w < 0.95 ? ['cat', 0.3, 0.4] : w < 0.975 ? ['trolley', 1, 0.7] : ['notice', 2.2, 0.9];
        if (street(x, z, 0.5) && !wharf || inBuilding(x, z, 1.2) || Math.hypot(x, z) < 8.5 || !ok(x, z, h, rad)) continue;
        add(S, name, { x, z, rot: r() * 6.28 }); taken.push([x, z, rad + 0.7]);
      }
    }
    const fo = city.civic.find(c => c.id === 'fountain'), masts = [];
    if (fo) { add('cty_monuments', 'fountain', { x: fo.x, z: fo.z, rot: Math.PI / 4 }); const w = fountainWater(); w.position.set(fo.x, y(fo.x, fo.z), fo.z); w.rotation.y = Math.PI / 4; group.add(w); }
    if (fo) {
      const ring = (q, n, a0) => Array.from({ length: n }, (_, k) => {
        for (const da of [0, 0.12, -0.12, 0.22]) { const a = a0 + k / n * Math.PI * 2 + da, x = fo.x + Math.cos(a) * q, z = fo.z + Math.sin(a) * q; if (!near(spots, x, z, 1.5) && !inBuilding(x, z, 0.6)) { add(S, 'mast_' + RACES[k % 5], { x, z, rot: -0.5 }); return [x, z]; } }
        return null; });
      const A = ring(14, 10, 0.2), B = ring(26, 10, 0.2), link = (a, b, name) => { if (a && b) string(add, name, a, b, 4.7, 4.7); };
      A.forEach((m, k) => { const n = (k + 1) % 10; link(m, A[n], k % 2 ? 'lights_warm' : 'bunting_' + RACES[k % 5]); link(m, B[k], k % 2 ? 'bunting_' + RACES[(k + 2) % 5] : 'lights_warm'); });
    }
    harbour(city, add, r, plant);
  }

  const pits = [], seats = [], patches = [], distSeg = (x, z, { a, b, len }) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (len * len))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };

  // ---- housefronts: the setback between a wall and the street is where people keep things
  const lotItems = [];
  for (const p of city.plots) {
    const k = styleOf(p), c = Math.cos(p.rot), s = Math.sin(p.rot), at = (lx, lz) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c], pr = rng(p.seed || Math.round(p.x * 13 + p.z * 7) + 9001);
    const front = p.d / 2 + (p.model === 'bld_vane_warehouse' ? 1.35 : 0.62), room = p.w / 2 - 0.9;      // (Vane's docks reach out further than the plot)
    for (const sd of [-1, 1]) if (room > 2.2) { const [x, z] = at(sd * (1.9 + pr() * 0.3), front); if (free(x, z, 0.4)) add(S, 'planter_' + (pr() < 0.5 ? 'a' : 'b'), { x, z, rot: p.rot }); }
    for (let i = 0, n = Math.floor((room - 2.8) / 1.9); i < n; i++) for (const sd of [-1, 1]) if (pr() < 0.62) {
      const [x, z] = at(sd * (3.7 + i * 1.9 + pr() * 0.4), front - 0.05), w = pr();
      if (free(x, z, 0.3)) lotItems.push({ id: p.id, name: w < 0.3 ? 'crates_a' : w < 0.5 ? 'barrels_a' : w < 0.68 ? 'sacks_a' : w < 0.84 ? 'baskets_a' : w < 0.95 ? 'bench' : 'cat', bare: w >= 0.84, it: { x, z, y: y(x, z), rot: p.rot + (w < 0.84 ? (pr() - 0.5) * 0.3 : Math.PI) } });
    }
    { const [x, z] = at(room > 2.2 ? -2.9 : -1.75, front + 0.1); lotItems.push({ id: p.id, sale: true, name: 'forsale', it: { x, z, y: y(x, z), rot: p.rot } }); }
    // round the side: cellar flaps, a tree or a hedge in the gap, the yard's own junk
    for (const sd of [-1, 1]) {
      const w = pr(), [x, z] = at(sd * (p.w / 2 + (w < 0.25 ? 0.75 : 1.9)), (pr() - 0.4) * p.d * 0.5);
      if (street(x, z, 0.8) || square(x, z, 0.5) || inBuilding(x, z, 0.35) || !free(x, z, 0.9) || near(doors, x, z, 2.4)) continue;
      taken.push([x, z, 1]);
      if (w < 0.25) add(S, 'hatch', { x, z, rot: p.rot + sd * Math.PI / 2 });
      else if (w < 0.6) { if (!covers(doors, x, z, 5, 1.4)) plant(pr.pick(LOOK[k].tree), x, z, { s: 0.55 + pr() * 0.2 }); for (let i = 0; i < 3; i++) plant(pr.pick(LOOK[k].low), x + (pr() - 0.5) * 2, z + (pr() - 0.5) * 2, { s: 0.7 + pr() * 0.3 }); }
      else if (w < 0.8) for (let i = -1; i < 2; i++) { const [hx, hz] = at(sd * (p.w / 2 + 1.5), i * 1.5); if (!street(hx, hz, 0.4) && !inBuilding(hx, hz, 0.3)) plant(LOOK[k].hedge, hx, hz, { s: 0.75, rot: p.rot + Math.PI / 2 }); }
      else plant(pr.pick(LOOK[k].yard), x, z, { s: 0.7 });
    }
    // behind: a strip of green
    for (let i = 0; i < 3; i++) { const [x, z] = at((pr() - 0.5) * p.w, -p.d / 2 - 0.9 - pr()); if (!street(x, z, 0.5) && !square(x, z, 0.5) && !inBuilding(x, z, 0.3)) plant(pr.pick(LOOK[k].low), x, z, { s: 0.7 + pr() * 0.4 }); }
  }

  // ---- along the streets: strung across them, let into them
  // trees in pits along the pavement, and what has been left on it; low enough, or thin enough, to brush past
  for (const { st, a, b, len } of segs) {
    if (st.kind === 'quay' || st.w < 6) continue;
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, k = race || (st.id.length % 2 ? 'hearthfolk' : 'glimmerfae');
    for (const sd of [-1, 1]) for (let t = 2 + r() * 5; t < len - 1; t += 4.6 + r() * 3) {
      const q = sd * (st.w / 2 - 0.62), x = a[0] + ux * t - uz * q, z = a[1] + uz * t + ux * q, w = r(), rot = Math.atan2(-uz, ux);
      if (square(x, z, 1.5) || segs.some(o => o.st !== st && distSeg(x, z, o) < o.st.w / 2 + 0.6)) continue;
      if (w < 0.4) { if (!ok(x, z, 4, 1.2) || near(doors, x, z, 3)) continue; plant(r.pick(LOOK[k].tree), x, z, { s: 0.5 + r() * 0.14 }); plant(r.pick(LOOK[k].low), x + 0.3, z + 0.2, { s: 0.45 }); pits.push([x, z, rot]); taken.push([x, z, 1.4]); }
      else { const name = w < 0.52 ? 'bench' : w < 0.64 ? 'barrels_a' : w < 0.76 ? 'crates_a' : w < 0.84 ? 'planter_a' : w < 0.92 ? 'planter_b' : w < 0.96 ? 'trolley' : 'cat'; if (!ok(x, z, 0.8, 0.8)) continue; add(S, name, { x, z, rot: rot + (sd > 0 ? Math.PI : 0) }); taken.push([x, z, 0.9]); }
    }
  }
  // the open ground between and behind the houses: kitchen gardens, little orchards, somebody's yard
  const span = trade ? city.half : [city.r - 6, city.r - 6], out = trade ? null : city.r - 7;
  for (let gx = -span[0] + 5; gx < span[0] - 4; gx += 5.2) for (let gz = -span[1] + 5; gz < span[1] - 4; gz += 5.2) {
    const x = gx + (r() - 0.5) * 2, z = gz + (r() - 0.5) * 2, w = r();
    if (out && Math.hypot(x, z) > out || trade && x > span[0] - 62 || street(x, z, 1.6) || square(x, z, 1.8) || inBuilding(x, z, 1.7) || near(doors, x, z, 3.2) || !free(x, z, 1.6)) continue;
    const k = race || RACES[Math.abs(Math.round(x / 60) + Math.round(z / 60) * 2) % 5], G2 = LOOK[k];
    if (w < 0.17) {                                      // a kitchen garden: turned earth, rows, a scarecrow or a hive
      const rot = (nearestRot(x, z) ?? 0) + Math.PI / 2 * Math.round(r()); patches.push([x, z, rot]); for (const q of [-0.9, 0.9]) plant('fence', x - 2 * Math.sin(rot) + q * Math.cos(rot), z - 2 * Math.cos(rot) - q * Math.sin(rot), { s: 0.55, rot }); const low = r.pick(G2.crop);
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) plant(low, x + (i * 1.05) * Math.cos(rot) + j * 0.95 * Math.sin(rot), z - i * 1.05 * Math.sin(rot) + j * 0.95 * Math.cos(rot), { s: 0.42 + r() * 0.14 });
      if (r() < 0.12 && !covers(doors, x, z, 2.4, 0.6)) plant('scarecrow', x + 1.7, z - 1.6, { s: 0.8 });
    } else if (w < 0.3 && !seats.some(([a, b]) => Math.hypot(a - x, b - z) < 34)) {      // a hedged corner with a seat in it, one to a garden
      seats.push([x, z]);
      const rot = nearestRot(x, z) ?? 0; for (let i = -1; i < 2; i++) { plant(G2.hedge, x + i * 1.35 * Math.cos(rot), z - i * 1.35 * Math.sin(rot), { s: 0.7, rot }); if (i) plant(r.pick(G2.low), x + i * 1.2, z + 1.4, { s: 0.7 }); }
      add(S, 'bench', { x: x + 1.0 * Math.sin(rot), z: z + 1.0 * Math.cos(rot), rot });
    } else if (w < 0.72) { if (covers(doors, x, z, 5, 1.6)) continue; plant(r.pick(G2.tree), x, z, { s: 0.62 + r() * 0.3 }); for (let i = 0; i < 4; i++) plant(r.pick(G2.low), x + (r() - 0.5) * 3.4, z + (r() - 0.5) * 3.4, { s: 0.6 + r() * 0.4 }); }
    else if (w < 0.86) { plant(r.pick(G2.yard), x, z, { s: 0.8 }); add(S, r.pick(['crates_a', 'barrels_a', 'sacks_a', 'baskets_a']), { x: x + 1.5, z: z + 0.6, rot: r() * 6 }); plant(G2.beast, x - 1.3, z + 1, { s: 0.9 }); }
    else for (let i = 0; i < 5; i++) plant(r.pick(G2.low), x + (r() - 0.5) * 4, z + (r() - 0.5) * 4, { s: 0.6 + r() * 0.5 });
    taken.push([x, z, 1.8]);
  }

  function nearestRot(x, z) { let best = null, d = 22; for (const b of boxes) { const q = Math.hypot(b.x - x, b.z - z); if (q < d) { d = q; best = b.rot; } } return best; }      // lie square with the nearest house
  const wall = (x, z) => boxes.find(b => { const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0); return Math.abs(dx * c - dz * s) < b.hw && Math.abs(dx * s + dz * c) < b.hd; });
  let n = 0; const decals = [];
  for (const { st, a, b, len } of segs) {
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    if (len > 9) for (let t = 6 + r() * 5; t < len - 4; t += 10 + r() * 5) across(a[0] + ux * t, a[1] + uz * t, -uz, ux, st);
    else if (r() < 0.6) across((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -uz, ux, st);
    for (let t = r() * 6; t < len; t += 5 + r() * 7) { const q = (r() < 0.6 ? (r() < 0.5 ? -1 : 1) * (st.w / 2 - 0.7) : (r() - 0.5) * st.w * 0.7), x = a[0] + ux * t - uz * q, z = a[1] + uz * t + ux * q; if (r() < 0.16) add(S, 'drain', { x, z, rot: Math.atan2(-uz, ux) }); else decals.push([x, z, 1.2 + r() * 2.2, r() * 6.28]); }
  }
  function across(x, z, vx, vz, st) {
    const half = st.w / 2 + 2.1, p0 = [x - vx * half, z - vz * half], p1 = [x + vx * half, z + vz * half];
    if (!wall(...p0) || !wall(...p1)) return;            // both ends need a house to be tied to
    const k = n++ % 7, sign = k === 2 || k === 5, home = race || r.pick(RACES);
    const name = sign ? 'aisle_' + (1 + (n * 3) % 4) : k === 4 && st.kind !== 'avenue' ? 'laundry' : k % 2 ? LOOK[home].lights : 'bunting_' + home;
    string(add, name, p0, p1, 4.9, 4.9, sign);
  }
  if (trade) for (const s of city.squares) for (let i = 0; i < Math.min(60, s.hw * s.hd / 20); i++) decals.push([s.x + (r() * 2 - 1) * s.hw, s.z + (r() * 2 - 1) * s.hd, 1.5 + r() * 3, r() * 6.28]);
  else for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = 3 + r() * 21; decals.push([Math.cos(a) * q, Math.sin(a) * q, 1.5 + r() * 3, r() * 6.28]); }
  group.add(pavements(segs, { square, y, pits, patches, water: city.water || [], other: (x, z, st, pad) => segs.some(o => o.st !== st && distSeg(x, z, o) < o.st.w / 2 + pad) }));

  // ---- draw it all
  if (soft) { plants.clear(); decals.length = 0; for (const k of [...kit.keys()]) if (EXTRA.test(k)) kit.delete(k); lotItems.splice(0, lotItems.length, ...lotItems.filter(l => l.sale)); }
  if (decals.length) stains(group, decals, y);
  poolMat ||= poolMaterial(); me.pools.forEach(p => { p.y = y(p.x, p.z) + 0.1; }); group.add(lightPools(me.pools, poolMat));
  me.smokeAt = city.plots.filter((p, i) => (i * 7) % 5 < 2);
  const files = [...new Set([S, ...[...kit.keys()].map(k => k.split('/')[0])])], low = /^(drain|cat|baskets|wares|bunting|lights|laundry|hatch|planter|bed|bollard)/;
  Promise.all([propParts([...plants.keys()]), ...files.map(async f => [f, await loadParts(f)])]).then(([props, ...list]) => {
    if (!alive()) return;
    const parts = new Map(list), out = batcher(group), [bx, bz] = trade ? city.half : [city.r + 4, city.r + 4], floor = floorPlan([-bx, -bz, bx, bz]);
    const elements = it => M.compose(P.set(it.x, it.y || 0, it.z), Q.setFromEuler(E.set(it.tilt || 0, it.rot || 0, it.roll || 0, 'YXZ')), Sc.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1)).elements;
    const laid = [], walls = [], lay = (model, it, cast, name) => { if (model) { laid.push([model, it]); if (SOLID[name] && !SOFT.test(name) && !it.tilt && !it.roll) walls.push(...wallsFor(name, it.x, it.z, it.rot || 0, it.sx ?? 1)); } return out.add(model, it, cast); };
    const inSomeone = (model, it) => !!model && clashes(who, model.map(p => p.geometry), elements(it), y(it.x, it.z));
    // a lamp is needed where it is: it steps aside instead
    const aside = (m, it) => { for (const d of [0.7, 1.1, 1.5]) for (let k = 0; k < 8; k++) { const x = it.x + Math.cos(k * Math.PI / 4) * d, z = it.z + Math.sin(k * Math.PI / 4) * d, to = { ...it, x, z, y: y(x, z) }; if (!inBuilding(x, z, 0.3) && !inSomeone(m, to)) return to; } return it; };
    const stays = /^(mon_|fountain|mast_|wall|tower|gate|wicket|post|gantry)/;                 // the town itself; market.js keeps off it
    for (const [k, items] of kit) { const [file, name] = k.split('/'), m = parts.get(file).get(name); for (const it of items) if (!k.startsWith(S) || stays.test(name) || !inSomeone(m, it)) lay(m, it, !low.test(name), 'cty_' + name); }
    for (const [name, items] of plants) for (const { s = 1, ...o } of items) { let it = { ...o, sx: s, sy: s, sz: s }; const m = props.get(name), hit = inSomeone(m, it); if (hit && name === L.lamp) it = aside(m, it); if (!hit || name === L.lamp) lay(m, it, !SMALL.test(name), name); }
    // a shop's sign stands clear of whoever works at its door: along the front until it does, and the goods there make room
    for (const l of lotItems) if (l.sale) {
      const { x, z, rot } = l.it, m = parts.get(S).get(l.name), at = d => ({ ...l.it, x: x - d * Math.cos(rot), z: z + d * Math.sin(rot) });
      const d = [0, 0.35, 0.6, 0.9, 1.3, 1.7].find(q => !inSomeone(m, at(q))) ?? 0; if (!d) continue;
      l.it = at(d); for (const o of lotItems) if (o.id === l.id && !o.sale && Math.hypot(o.it.x - l.it.x, o.it.z - l.it.z) < 1.1) o.gone = true;
    }
    me.lots = lotItems.filter(l => !l.gone).filter(l => l.sale || !inSomeone(parts.get(S).get(l.name), l.it)).map(l => ({ ...l, on: true, part: lay(parts.get(S).get(l.name), l.it, !low.test(l.name)) }));
    me.walls = walls; out.build(); me.batch = out; me.next = 0;
    // the floor plan of it all (cityFloor), a few milliseconds at a time: Brindlemarket has 35,000 things
    const survey = i => {
      if (!alive()) return;
      for (const t = performance.now(); i < laid.length && performance.now() - t < 3;) for (let k = 0; k < 40 && i < laid.length; k++, i++) { const [model, it] = laid[i]; floor.add(model.map(p => p.geometry), elements(it), y(it.x, it.z)); }
      if (i < laid.length) setTimeout(survey, 8, i); else me.floor = floor;
    };
    survey(0);
  });
}

// a thing 8 m long hung from a to b
function string(add, name, a, b, ya, yb, sign = false) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  // it would hang in front of somebody's face: leave it out
  if (cur) for (let t = 0.04; t < 1; t += 0.04) { const x = a[0] + dx * t, z = a[1] + dz * t, h = ya + (yb - ya) * t - Math.sin(t * Math.PI) * 0.7; if (cur.spots.some(([sx, sz]) => { const back = -(sx - x + sz - z) * Math.SQRT1_2, side = Math.abs(sx - x - sz + z) * Math.SQRT1_2; return side < 0.75 && back > (h - 2.2) * TILT && back < (h + 0.2) * TILT; })) return; }
  let rot = Math.atan2(-dz, dx); if (sign && Math.sin(rot) + Math.cos(rot) < 0) rot += Math.PI;      // a sign's face is its +z: turn it to the camera
  if (name.startsWith('lights') && cur) for (const t of [0.25, 0.75]) cur.pools.push({ x: a[0] + dx * t, z: a[1] + dz * t, r: 3.4, color: GLOW[name] });
  add('cty_street', name, { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dy: (ya + yb) / 2, rot, roll: sign ? 0 : Math.atan2(yb - ya, len), sx: len / 8, sy: Math.min(1.25, len / 8), sz: 1 });
}

// ---------------------------------------------------------------- walls
// Runs of 4 m modules over the solid strip, a tower at every joint. A gateway is a gap in the runs: slim posts carry
// the gantry over the road, wickets fill what is left out to the towers at the ends of the wall.
function walls(city, race, add) {
  const file = 'cty_walls_' + (race || 'brindle'), ends = [];
  const face = rot => Math.sin(rot) + Math.cos(rot) < 0 ? rot + Math.PI : rot;
  for (const w of city.walls) {
    const dx = w.x1 - w.x0, dz = w.z1 - w.z0, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, rot = face(Math.atan2(-dz, dx)), n = Math.max(1, Math.round(len / 4)), step = len / n;
    for (let i = 0; i < n; i++) add(file, i % 5 === 2 || i % 5 === 4 && n > 20 ? 'wall_b' : 'wall', { x: w.x0 + ux * step * (i + 0.5), z: w.z0 + uz * step * (i + 0.5), rot, sx: step / 4 * 1.004 });
    const towers = Math.max(1, Math.round(len / 28));
    for (let i = 0; i <= towers; i++) { const x = w.x0 + dx * i / towers, z = w.z0 + dz * i / towers; if (!ends.some(e => Math.hypot(e[0] - x, e[1] - z) < 2)) { ends.push([x, z]); add(file, 'tower', { x, z, rot }); } }
  }
  for (const g of city.gates) {
    // the road's direction out through the gate, and the two wall ends either side of it
    const ox = Math.sin(g.rot), oz = Math.cos(g.rot), out = race ? 1 : -1, tx = -oz, tz = ox;
    let lo = null, hi = null;
    for (const w of city.walls) for (const [x, z] of [[w.x0, w.z0], [w.x1, w.z1]]) { const u = (x - g.x) * tx + (z - g.z) * tz, v = Math.abs((x - g.x) * ox + (z - g.z) * oz); if (v > 9 || Math.abs(u) > 24) continue; if (u < 0 && (!lo || u > lo[2])) lo = [x, z, u]; if (u > 0 && (!hi || u < hi[2])) hi = [x, z, u]; }
    if (!lo || !hi) continue;
    const dx = hi[0] - lo[0], dz = hi[1] - lo[1], gap = Math.hypot(dx, dz), ux = dx / gap, uz = dz / gap, rot = face(Math.atan2(-dz, dx)), road = -lo[2] / (hi[2] - lo[2]) * gap;
    const at = s => ({ x: lo[0] + ux * s, z: lo[1] + uz * s, rot });
    if (!race) { add(file, 'gate', { ...at(gap / 2), sx: gap / 18 }); continue; }
    const c = Math.max(6.2, Math.min(gap - 6.2, road));
    add(file, 'gate', at(c)); add(file, 'post', at(c - 5.45)); add(file, 'post', at(c + 5.45));
    for (const [s0, s1] of [[1.1, c - 5.6], [c + 5.6, gap - 1.1]]) if (s1 - s0 > 1.2) { const k = Math.max(1, Math.round((s1 - s0) / 4)), l = (s1 - s0) / k; for (let i = 0; i < k; i++) add(file, 'fill', { ...at(s0 + l * (i + 0.5)), sx: l / 4 }); }
  }
}

// ---------------------------------------------------------------- the quay: the river is solid, so its boats are real size
function harbour(city, add, r, plant) {
  const w = city.water[0]; if (!w) return;
  const x0 = w.x - w.hw, H = 'cty_harbour'; let last = null;
  for (let z = w.z - w.hd + 26, i = 0; z < w.z + w.hd - 20; z += 15 + r() * 6, i++) {
    const it = (name, x, dz, o = {}) => add(H, name, { x, z: z + dz, y: -0.3, ...o });
    if (i % 3 === 0) { it('jetty', x0 - 0.1, 0, { y: 0, rot: Math.PI / 2 }); it('rowboat', x0 + 3.6, 3, { rot: 0.1 + r() * 0.3 }); it('rowboat', x0 + 4.2, -3.1, { rot: Math.PI + r() * 0.3 }); }
    else if (i % 3 === 1) it('barge', x0 + 3.0 + r(), 0, { rot: Math.PI / 2 + (r() - 0.5) * 0.08 + (r() < 0.5 ? Math.PI : 0) });
    else { it('crane', x0 + 1.4, 0, { y: 0, rot: -0.3 + r() * 0.6 }); it('rowboat', x0 + 9 + r() * 6, 4, { rot: r() * 6 }); }
    for (const dz of [-5.5, 5.5]) add(H, 'bollard', { x: x0 + 0.35, z: z + dz });
    for (const dz of [-4.2, 6.8, 8.4]) if (r() < 0.8) add('cty_street', r.pick(['crates_a', 'barrels_a', 'sacks_a', 'crates_a']), { x: x0 - 0.95, z: z + dz, rot: r() * 0.6 });
    if (r() < 0.7) plant('net_rack', x0 - 1.1, z + 2.6, { rot: Math.PI / 2, s: 0.8 }); if (r() < 0.5) plant('gull', x0 - 0.6, z - 1.5, {});
    if (i % 2) it('rowboat', x0 + 14 + r() * 18, -4, { rot: r() * 6 }); else if (i % 4 === 0) it('barge', x0 + 20 + r() * 10, 5, { rot: Math.PI / 2 + (r() - 0.5) * 0.3 });
    const m = [x0 - 0.35, z - 7.6], px = last; last = m; add('cty_street', 'mast_' + RACES[i % 5], { x: m[0], z: m[1], rot: -0.4 }); if (px) string(add, i % 3 === 2 ? 'bunting_' + RACES[i % 5] : 'lights_warm', px, m, 4.7, 4.7);
  }
}

// ---------------------------------------------------------------- set into the ground
const geoOf = (pos, nor, col, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g; };
const made = new Map();
const surface = (name, o = {}) => { if (!made.has(name)) made.set(name, partMaterial(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o }), { name }))); return made.get(name); };

// Pavements: flagstones laid one by one down both sides of a street, their kerb and a gutter of flat setts beside
// it, left out at crossings and squares. Tree pits and garden earth are laid with them.
const WALK = 1.35;
function pavements(segs, { square, other, y, pits, patches, water = [] }) {
  const out = new THREE.Group(), r = rng(311), sets = { flag: new Map(), soil: new Map() };
  const cell = (set, x, z) => { const k = Math.floor(x / 96) + ',' + Math.floor(z / 96), m = sets[set]; return m.get(k) || m.set(k, { p: [], n: [], c: [], u: [], i: [] }).get(k); };
  const quad = (g, pts, n, v, tone, uv) => { const i = g.p.length / 3; pts.forEach((q, j) => { g.p.push(...q); g.n.push(...n); g.c.push(v * tone[0], v * tone[1], v * tone[2]); g.u.push(uv[j][0], uv[j][1] + 1); }); 
    const [A, B, C] = pts, ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2], fx = C[0] - A[0], fy = C[1] - A[1], fz = C[2] - A[2];      // wind it to face its normal
    if ((ey * fz - ez * fy) * n[0] + (ez * fx - ex * fz) * n[1] + (ex * fy - ey * fx) * n[2] > 0) g.i.push(i, i + 1, i + 2, i, i + 2, i + 3); else g.i.push(i, i + 2, i + 1, i, i + 3, i + 2); };
  const FLAG = [0.50, 0.45, 0.38], KERB = [0.42, 0.385, 0.33], WET = [0.27, 0.26, 0.25], EARTH = [0.135, 0.085, 0.052];
  for (const { st, a, b, len } of segs) {
    if (st.kind === 'quay' || st.w < 6) continue;
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    for (const sd of [-1, 1]) for (let t = 0; t < len - 0.05;) {
      const l = Math.min(len - t, 0.8 + r() * 0.6) + (len - t < 1.5 ? 0 : 0), t0 = t, t1 = t + l, m = (t0 + t1) / 2; t = t1;
      const e = st.w / 2, i0 = e - WALK, at = (s, q, h) => { const x = a[0] + ux * s - uz * q * sd, z = a[1] + uz * s + ux * q * sd; return [x, y(x, z) + h, z]; };
      const [mx, , mz] = at(m, e - WALK / 2, 0);
      if (square(mx, mz, 0.5) || other(mx, mz, st, 0.15)) continue;
      const g = cell('flag', mx, mz), top = 0.085, k = 0.02, up = [0, 1, 0], cut = 0.45 + r() * 0.35, uo = r() * 3;
      for (const [q0, q1] of [[i0 + 0.24, i0 + 0.24 + (WALK - 0.24) * cut], [i0 + 0.24 + (WALK - 0.24) * cut, e]]) { const v = 0.74 + r() * 0.34, dq = r() * 2; quad(g, [at(t0 + k, q0 + k, top), at(t1 - k, q0 + k, top), at(t1 - k, q1 - k, top), at(t0 + k, q1 - k, top)], up, v, FLAG, [[t0 + uo, q0 + dq], [t1 + uo, q0 + dq], [t1 + uo, q1 + dq], [t0 + uo, q1 + dq]]); }
      const v = 0.8 + r() * 0.3, h = 0.13, nx = [uz * sd, 0, -ux * sd];
      quad(g, [at(t0 + k, i0, h), at(t1 - k, i0, h), at(t1 - k, i0 + 0.22, h), at(t0 + k, i0 + 0.22, h)], up, v, KERB, [[t0 + uo, 0], [t1 + uo, 0], [t1 + uo, 0.22], [t0 + uo, 0.22]]);
      quad(g, [at(t0 + k, i0, 0), at(t1 - k, i0, 0), at(t1 - k, i0, h), at(t0 + k, i0, h)], nx, v * 0.7, KERB, [[t0 + uo, 0.3], [t1 + uo, 0.3], [t1 + uo, 0.3 + h], [t0 + uo, 0.3 + h]]);
      quad(g, [at(t0, i0 - 0.34, 0.045), at(t1, i0 - 0.34, 0.045), at(t1, i0, 0.04), at(t0, i0, 0.04)], up, 0.85 + r() * 0.3, WET, [[t0 + uo, 0], [t1 + uo, 0], [t1 + uo, 0.34], [t0 + uo, 0.34]]);
      quad(g, [at(t0, i0 + 0.2, 0.05), at(t1, i0 + 0.2, 0.05), at(t1, e, 0.05), at(t0, e, 0.05)], up, 0.45, WET, [[t0, 0], [t1, 0], [t1, 1], [t0, 1]]);   // the joints
    }
  }
  for (const w of water) for (let z = w.z - w.hd + 16; z < w.z + w.hd - 16;) {
    const l = 1.1 + r() * 0.7, x = w.x - w.hw, g = cell('flag', x, z), v = 0.8 + r() * 0.4, a = z + 0.02, b = z + l - 0.02; z += l;
    quad(g, [[x - 0.62, 0.12, a], [x + 0.06, 0.12, a], [x + 0.06, 0.12, b], [x - 0.62, 0.12, b]], [0, 1, 0], v, FLAG, [[a, 0], [a, 0.68], [b, 0.68], [b, 0]]);
    quad(g, [[x + 0.06, 0.12, a], [x + 0.06, -0.9, a], [x + 0.06, -0.9, b], [x + 0.06, 0.12, b]], [1, 0, 0], v * 0.75, FLAG, [[a, 1], [a, 0], [b, 0], [b, 1]]);
    quad(g, [[x - 0.62, 0, a], [x - 0.62, 0.12, a], [x - 0.62, 0.12, b], [x - 0.62, 0, b]], [-1, 0, 0], v * 0.6, FLAG, [[a, 0], [a, 0.12], [b, 0.12], [b, 0]]);
  }
  const square4 = (set, x, z, rot, hw, hd, h, tone, v) => { const c = Math.cos(rot), s = Math.sin(rot), y0 = y(x, z) + h, at = (lx, lz) => [x + lx * c + lz * s, y0, z - lx * s + lz * c]; quad(cell(set, x, z), [at(-hw, hd), at(hw, hd), at(hw, -hd), at(-hw, -hd)], [0, 1, 0], v, tone, [[0, 0], [hw * 2, 0], [hw * 2, hd * 2], [0, hd * 2]]); };
  for (const [x, z, rot] of pits) square4('soil', x, z, rot, 0.5, 0.42, 0.1, EARTH, 0.8);
  for (const [x, z, rot] of patches) { square4('soil', x, z, rot, 1.75, 1.6, 0.05, EARTH, 1); }
  for (const [set, name] of [['flag', 'srf_stone_smooth'], ['soil', 'srf_thatch']]) for (const g of sets[set].values()) { const m = new THREE.Mesh(geoOf(g.p, g.n, g.c, g.u, g.i), surface(name)); m.receiveShadow = true; m.name = 'pavement'; out.add(m); }
  return out;
}


// what the carts leave behind
let stainMat = null;
function stains(group, list, y) {
  if (!stainMat) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), r = rng(12);
    for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = r() * 34, q = 9 + r() * 22, x = 64 + Math.cos(a) * d, z = 64 + Math.sin(a) * d, gr = g.createRadialGradient(x, z, 0, x, z, q); gr.addColorStop(0, 'rgba(38,28,18,.13)'); gr.addColorStop(1, 'rgba(38,28,18,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
    stainMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  place(group, [{ geometry, material: stainMat, glow: true }], list.map(([x, z, s, rot]) => ({ x, z, y: y(x, z) + 0.05, rot, sx: s, sz: s * 0.8 })), false);
}

// ---------------------------------------------------------------- chimneys
// A few slow puffs a chimney, all in one draw. Where the flue is, in the model's own metres (x, top, z); a model that is
// not in the list has no smoke.
const PUFFS = 7;
const FLUE = {
  bld_house_hearthfolk: [2.38, 5.7, -0.1], bld_house_hearthfolk_b: [-1.15, 5.8, -0.85], bld_house_hearthfolk_c: [1.75, 5.7, -0.75], bld_store_hearthfolk: [-2.9, 7.7, -1.5], bld_store_hearthfolk_b: [-2.9, 7.7, -1.5],
  bld_house_brassborn_b: [0.95, 5.8, -0.95], bld_house_brassborn_c: [-1.95, 5.3, -0.95], town_store: [2.9, 7.1, -2], town_store_b: [2.9, 7.1, -2],
  bld_house_mosskin: [0.75, 6, -0.95], bld_house_mosskin_b: [-1.1, 5.75, -1.35], bld_house_mosskin_c: [0.95, 4.6, -0.55], bld_store_mosskin: [2.35, 5.85, -0.35], bld_store_mosskin_b: [0.6, 7.4, -0.75],
  bld_house_tuskling: [0, 4, 0], bld_house_tuskling_b: [0, 4.4, 0], bld_store_tuskling: [0, 5.6, 0],
};
function smoke(me) {
  const at = [], v = new THREE.Vector3(), byPlot = new Map();
  for (const o of me.zone.children) if (o.userData.plot) byPlot.set(o.userData.plot, o);
  for (const p of me.smokeAt) {
    const o = byPlot.get(p.id); if (!o) continue;
    const f = FLUE[o.userData.model]; if (!f) continue;
    v.set(f[0] * p.mscale[0], f[1] * p.mscale[1], f[2] * p.mscale[2]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, p.rot).add(o.position);
    for (let i = 0; i < PUFFS; i++) at.push(v.x, v.y, v.z, i / PUFFS, (p.x * 0.37 + p.z * 0.11) % 1);
  }
  if (!at.length) return;
  const n = at.length / 5, pos = new Float32Array(n * 3), seed = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { pos.set(at.slice(i * 5, i * 5 + 3), i * 3); seed.set(at.slice(i * 5 + 3, i * 5 + 5), i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const pts = new THREE.Points(g, smokeMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime, uLit: { value: 1 }, uPx: { value: 1 } },
    vertexShader: `attribute vec2 seed; uniform float uTime, uPx; varying float vA; void main(){ float t = fract(uTime * 0.09 + seed.x + seed.y); vec3 p = position + vec3(0.9 * t * t + sin(t * 5.0 + seed.y * 40.0) * 0.16, t * 2.7, 0.45 * t * t);
      vA = smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t); vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = (0.35 + t * 1.1) * uPx * (projectionMatrix[3][3] > 0.5 ? 1.0 : 11.0 * projectionMatrix[1][1] / max(1.0, gl_Position.w)); }`,
    fragmentShader: `uniform float uLit; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.62, 0.60, 0.58) * uLit, smoothstep(1.0, 0.1, d) * vA * 0.42); }` }));
  pts.frustumCulled = false; pts.renderOrder = 5; pts.name = 'smoke'; me.smoke = pts; me.group.add(pts);
}
let smokeMat = null;

// Once a frame (scenery.js). pxPerMetre: how big a metre is on screen; night 0..1; the view is centred on (x, z) and
// reaches hw metres to either side and hd up and down, over the ground.
const SLACK = 5;
export function tickCity(time, night, pxPerMetre, { x, z }, hw, hd, yaw = Math.PI / 4, eye = null) {
  uHouse.value = 0.3 + night * 1.0;
  const me = cur; if (!me) return;
  if (!me.group.parent || !me.zone.parent) { cur = null; return; }
  if (poolMat) poolMat.opacity = 0.03 + night * 0.2;
  if (smokeMat) { smokeMat.uniforms.uLit.value = 1 - night * 0.75; smokeMat.uniforms.uPx.value = pxPerMetre; }
  if (me.batch && (!me.seen || Math.hypot(me.seen.x - x, me.seen.z - z) > SLACK || Math.abs(me.seen.hw - hw) > 1 || Math.abs(Math.atan2(Math.sin(yaw - me.seen.yaw), Math.cos(yaw - me.seen.yaw))) * Math.max(hw, hd) > SLACK * 1.6)) { me.seen = { x, z, hw, yaw }; me.batch.look(x, z, hw + SLACK * 2, hd + SLACK * 2, yaw, eye); }
  if (time < me.next) return;
  me.next = time + 1.5;
  if (!me.smoke) smoke(me);
  if (!me.lots) return;
  // whose lot is whose: a sign outside the empty ones, stock outside the rest
  const seen = new Map(), empty = id => { if (!seen.has(id)) { const p = me.propOf?.(id); seen.set(id, !p || (p.mode === 'city' && !p.occupant) || !!p.for_sale); } return seen.get(id); };
  for (const l of me.lots) { const on = l.sale ? empty(l.id) : l.bare || !empty(l.id); if (on !== l.on) { l.on = on; l.part.show(on); } }
}
