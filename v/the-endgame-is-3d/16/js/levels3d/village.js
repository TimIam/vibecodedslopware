import { stormSky, choirSky, dustSky, brassSky } from '../realms3d.js';
import { sugarSky } from '../sugar3d.js';
import { ashSky } from '../ash3d.js';
// The Endgame is 3D, Level 4: The Villages. A dirt road through five crossroads villages: cobbled squares with a
// well, thatched cottages, an inn, market stalls, cabbage gardens, carts and loose horses that bolt, villagers who
// run with their arms in the air. Everything that the rules know (props, critters) is drawn by world3d.js from
// g.props / g.critters with the mapping below; this file adds the ground (grass, worn greens, the road and the five
// lanes with their ruts, cobbles, dug gardens, door paths), the static dressing beyond the playfield (fields,
// hedges, woods), the chimney smoke, and the three critters whose looks vary per seed (villager, cart, horse).
// What it is in 2D: docs/survey/level-village.md. What it does and how to test it: docs/level-village.md.

import { style } from '../style3d.js';
import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';
import { MEADOW_HEAD, MEADOW_GLSL } from './generic.js';
import { REAL } from '../look3d.js';   // (the stylized-realism look: everything it changes here stands behind this)

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const col = c => new THREE.Color(c);
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const fract = v => v - Math.floor(v);

// ------------------------------------------------------------------------------------------------ the 2D layout
// Copied verbatim from the-endgame-is-me/js/levels/village.js (they are private there and not stored on g.map):
// the main road's centre line, the five crossroads, and the north-south lane through each.

const roadY = x => 96 + Math.sin(x / 140) * 9 + Math.sin(x / 47) * 2;
const VILLAGES = [230, 615, 1000, 1385, 1720];
const lane = (cx, y) => cx + Math.sin(y / 23 + cx) * 3;

// the fields beyond the north edge (dressing only): strips FIELD_W wide from x = FIELD_X0, by turns wheat, meadow
// with haystacks, cabbages, meadow with a copse. The ground shader paints the same strips.
const FIELD_X0 = -70, FIELD_W = 124, FIELD_N = 16, FIELD_Y0 = -62, FIELD_Y1 = -15;

// the meadow's colours here: a hay-meadow green, a touch warmer than the Clearing's (indices as generic.js)
const YARD_COLS = {
  storybook: ['#b39466', '#d6bd8c', '#8c7250', '#b9b070', '#8a8272', '#6e675a', '#6a4c2e', '#4a3420', '#d3b458', '#a5a08e', '#a98f5e', '#567a36'],
  moonrise: ['#9f5441', '#d3924f', '#60353d', '#937451', '#525270', '#31314b', '#5a323f', '#281d35', '#e99349', '#696483', '#a05845', '#235966'],
  ashen: ['#a7522e', '#a2714b', '#563738', '#7c5a45', '#5a4a4d', '#352c37', '#663334', '#271d24', '#e67633', '#584650', '#784543', '#393037'],
  sugar: ['#f4a599', '#ffd7a1', '#cd8a9c', '#badd80', '#d3b4dc', '#9277c4', '#994e78', '#703d70', '#ffda5b', '#e1badf', '#f3978c', '#76cd8b'],
  storm: ['#bf6826', '#f3b34c', '#9b5a28', '#bfb64a', '#7d7a87', '#455874', '#7a3323', '#4d2622', '#ffa922', '#9b9c9d', '#a56740', '#4a6c27'],
  choir: ['#634939', '#8c704c', '#513735', '#676345', '#484847', '#393d45', '#452421', '#352629', '#8a6a37', '#727060', '#63412c', '#484530'],
  brass: ['#6d665f', '#8f877a', '#4b4644', '#707259', '#5f666c', '#363d45', '#5c3527', '#33241f', '#c08d3e', '#7f8587', '#6a5a4b', '#4d5f52'],
  dust: ['#825336', '#ae8055', '#684432', '#7a694b', '#605f52', '#3c514c', '#943d2b', '#584435', '#b1833f', '#797864', '#6b4d38', '#786043'],
};
const VILLAGE_COLS = {
  storybook: ['#4d742f', '#66903f', '#82b062', '#aec95a', '#8a6a44', '#a88456', '#c4a06a', '#d8bb84', '#3f6638', '#efe2bc', '#ece3a6', '#eab6be'],
  moonrise: ['#111d36', '#173b54', '#265e76', '#459384', '#642c37', '#9c523b', '#db893d', '#ffc567', '#111f32', '#ffe299', '#ffb44e', '#ff5939'],
  ashen: ['#2b2934', '#423c42', '#645959', '#82756a', '#382327', '#8e5334', '#ab8052', '#f8bb71', '#25212a', '#ffcda2', '#fb9134', '#c74229'],
  sugar: ['#57b582', '#79cf78', '#9bdd7b', '#ccee86', '#e59aac', '#f7bfa2', '#ffd6ae', '#ffe8c9', '#64bb9e', '#ffffff', '#ffe850', '#ff80bc'],
  storm: ['#29534b', '#72a035', '#9eba31', '#e7c73d', '#77361f', '#b15f28', '#dd9143', '#ffc95c', '#18483c', '#ffeeb1', '#ffca16', '#ff5060'],
  choir: ['#22252d', '#373f40', '#58564e', '#726e56', '#1f171a', '#563e35', '#827053', '#b09766', '#273134', '#bfcd76', '#9dbc52', '#922024'],
  brass: ['#2a3138', '#424b51', '#5d6567', '#7d8381', '#33251f', '#6d4a37', '#a5764a', '#d9b077', '#293137', '#f1e2bd', '#dba23c', '#c4633c'],
  dust: ['#342d26', '#575648', '#8a7964', '#a99978', '#322921', '#745040', '#b18f5f', '#e2c395', '#396053', '#f7ac41', '#95c955', '#a54425'],
};

// how near a point is to a road (negative: on it). The main road is 13 wide, a lane 11.
function roadEdge(x, y) {
  let d = Math.abs(y - roadY(x)) - 6.5;
  for (const cx of VILLAGES) if (Math.abs(x - cx) < 40) d = Math.min(d, Math.abs(x - lane(cx, y)) - 5.5);
  return d;
}
const inEllipse = (e, x, y, k = 1) => ((x - e.x) / (e.rx * k)) ** 2 + ((y - e.y) / (e.ry * k)) ** 2;

// ------------------------------------------------------------------------------------------------ variant geometry
// The critters' skinned meshes arrive merged into one mesh whose vertex colours carry the material colours
// (assets3d.js mergeSkinnedParts; geometry.userData.roleRanges says which vertices came from which material). A
// villager's hat, basket and hoe, a cart's three loads and the saddle horse's tack are all in that mesh. A variant
// is the same geometry with some roles' triangles left out of the index and some roles' colours changed; the
// vertex buffers (but for colour) are shared. Cached per source geometry and key.

const GEO = new WeakMap(), SRC = new WeakMap();
function variantGeo(src, key, hide, tint) {
  let per = GEO.get(src);
  if (!per) GEO.set(src, per = new Map());
  let g = per.get(key);
  if (g) return g;
  const ranges = src.userData.roleRanges || [];
  g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, k === 'color' && tint ? src.attributes[k].clone() : src.attributes[k]);
  const hid = ranges.filter(r => hide.includes(r.role));
  if (hid.length && src.index) {
    const idx = src.index.array, out = [];
    const groups = src.groups.length ? src.groups : [{ start: 0, count: idx.length, materialIndex: 0 }];
    for (const gr of groups) {
      const s = out.length;
      for (let i = gr.start; i < gr.start + gr.count; i += 3) { const v = idx[i]; if (!hid.some(r => v >= r.start && v < r.start + r.count)) out.push(v, idx[i + 1], idx[i + 2]); }
      g.addGroup(s, out.length - s, gr.materialIndex);
    }
    g.setIndex(out);
  } else { g.setIndex(src.index); for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex); }
  if (tint) {
    const c = g.attributes.color;
    for (const r of ranges) {
      const t = tint[r.role];
      if (!t || !r.baked || !c) continue;
      // (the vertex colour is COLOR_0 × the material's colour: swap the material's part of it)
      const k = [t[0].r / t[1].r, t[0].g / t[1].g, t[0].b / t[1].b];
      for (let i = r.start; i < r.start + r.count; i++) c.setXYZ(i, c.getX(i) * k[0], c.getY(i) * k[1], c.getZ(i) * k[2]);
    }
  }
  g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
  g.userData = src.userData;
  per.set(key, g);
  return g;
}
// puts a variant on a view (its skinned mesh and the outline hull that shares its geometry)
function dress(v, key, hide, tint) {
  if (v.vlgKey === key) return;
  v.vlgKey = key;
  v.inst?.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    let src = SRC.get(o);
    if (!src) SRC.set(o, src = o.geometry);
    o.geometry = variantGeo(src, key, hide, tint);
  });
}
// [new colour, the material's own colour in the GLB] per role
const swap = (to, lin) => [col(to), new THREE.Color().setRGB(lin[0], lin[1], lin[2])];

// villagers: tunic by seed % 6, hair by seed % 5, a straw hat when seed % 4 === 0, a basket or a hoe in the hand
// when seed % 3 === 0 and not running (the 2D rules of drawVillager). The tunics are the asset's brighter set.
const TUNIC = ['#c9a66b', '#7d9a5a', '#c2704e', '#8f7aa8', '#d8c9a0', '#6f8fa8'];
const HAIR = ['#2a1d14', '#6e4a2a', '#c8a064', '#3a2a1a', '#8a8a80'];
const V_CLOTH = [0.4793, 0.3231, 0.1384], V_HAIR = [0.1559, 0.0685, 0.0232];   // (linear, from the GLB)
function villagerLook(seed, carry) {
  const hide = [];
  if (seed % 4 !== 0) hide.push('hat');
  const hand = carry && seed % 3 === 0 ? (seed % 2 ? 'basket' : 'tool') : null;
  if (hand !== 'basket') hide.push('basket');
  if (hand !== 'tool') hide.push('tool');
  return { key: `v${seed % 6}${seed % 5}${hide.join('')}`, hide, tint: { cloth_main: swap(TUNIC[seed % 6], V_CLOTH), hair: swap(HAIR[seed % 5], V_HAIR) } };
}
const CART_LOADS = ['load_sacks', 'load_hay', 'load_barrels'];
const cartLook = seed => ({ key: 'c' + seed % 3, hide: CART_LOADS.filter((_, i) => i !== seed % 3), tint: null });
// the loose horse is the riders' horse without its tack; one in three is a grey
const TACK = ['cloth_trim', 'leather', 'brass'];
const GREY = { fur: swap('#c8b8a0', [0.2016, 0.0844, 0.0369]), muzzle: swap('#8a7a68', [0.1022, 0.0423, 0.0194]), mane: swap('#5e5448', [0.0232, 0.0116, 0.006]), ear_in: swap('#9a8a78', [0.0423, 0.0194, 0.0091]) };
const horseLook = seed => seed % 3 === 0 ? { key: 'hg', hide: TACK, tint: GREY } : { key: 'hb', hide: TACK, tint: null };

// which critter a body was (a corpse carries only kind, x, y, fx): the dead one of that kind that lay nearest
const lastSeen = new WeakMap();   // g → Map(critter → kind)
const bodyOf = new WeakMap();     // corpse → seed
function note(g, c) { let m = lastSeen.get(g); if (!m) lastSeen.set(g, m = new Map()); m.set(c, c.kind); }
function seedOfBody(g, c) {
  let s = bodyOf.get(c);
  if (s !== undefined) return s;
  const m = lastSeen.get(g);
  let best = null, bd = 12 * 12;
  if (m) for (const [k, kind] of m) {
    if (k.gone) { m.delete(k); continue; }
    if (!k.dead || kind !== c.critter) continue;
    const d = (k.x - c.x) ** 2 + (k.y - c.y) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  if (best) m.delete(best);
  s = best ? best.seed : Math.abs(Math.round(c.x * 7 + c.y * 13));
  bodyOf.set(c, s);
  return s;
}

// one living critter as an animated actor (what world3d's own path does, plus the look)
const FLASH0 = { flash: 0 };
function actor(c, g, api, dt, t, kind, rec, look, o) {
  const v = api.view(c, 'vlg:' + kind, () => api.fromModel(rec, { outline: o.outline ?? 0.1 }, null, o.scale || 1));
  if (!v?.inst) return null;
  dress(v, look.key, look.hide, look.tint);
  const st = api.track(v, c.x, c.y, g);
  let yaw;
  if (c.face != null) yaw = st.yaw = (st.yaw ?? c.face) + angD(c.face, st.yaw ?? c.face) * Math.min(1, dt * (o.yawRate || 8));
  else yaw = api.heading(v, c.x, c.y, c.x + (c.fx || 1), c.y, dt, 10);
  v.root.position.set(c.x, 0, c.y);
  v.root.rotation.set(0, -yaw, 0);
  const zap = c.zapT > g.t, zf = zap ? Math.floor(t * 18) % 2 : 0;
  api.animate(v, zap ? { clip: 'idle', loop: true, speed: 6, fade: 0.05 } : o.clip(c, st, v), dt);
  if (zap) api.tintView(v, zf ? { flash: 0.9 } : { tint: '#14100c', tintK: 0.9 });
  else api.tintView(v, c.hitT > 0 ? { flash: 0.4 } : FLASH0);
  const L = api.layers;
  if (zap && L) L.ADD.add(c.x + (hash(c.id, Math.floor(t * 20)) - 0.5) * 4, 2 + hash(c.id + 3, Math.floor(t * 20)) * 4, c.y, L.C('#fff07a'), 0.9, 1.4, L.cells.STAR, t * 9);
  return v;
}
// a walk cycle pinned to the rules' own gait phase (one loop per `stride` of c.walk), as the 2D frames are
const paced = (v, c, name, stride, alt) => {
  const dur = v.inst.byName?.get(name)?.duration;
  return dur ? { clip: name, alt, loop: true, sync: fract((c.walk || 0) / stride) * dur, fade: 0.12 } : { clip: name, alt, loop: true };
};

// one body as the model's `death` clip on the corpse's own clock (it holds the last frame)
function body(c, g, api, kind, rec, look, scale, squash = 1) {
  const a = c.t > 30 ? Math.max(0, (40 - c.t) / 10) : 1;
  const v = api.view(c, 'vlg:' + kind + ':dead', () => {
    const nv = api.fromModel(rec, {}, null, scale);
    nv.inst?.scene.traverse(o => { if (o.isMesh) o.castShadow = false; });
    return nv;
  });
  if (!v?.inst) return a;
  dress(v, look.key, look.hide, look.tint);
  if (v.fresh) { v.fresh = false; v.deathT = -1; }
  if (v.inst.mixer) {
    if (!v.inst.cur || v.inst.curName !== 'death') v.inst.play('death', { loop: false, fade: 0, alt: ['idle'] });
    const cur = v.inst.cur, dur = cur?.getClip().duration || 0, at = Math.min(c.t, dur - 0.001);
    if (cur && v.deathT !== at) { v.deathT = at; cur.time = Math.max(0, at); cur.paused = false; cur.enabled = true; v.inst.mixer.update(0); }
  }
  const sd = Math.round(c.x * 7 + c.y * 13) & 1023;
  v.root.position.set(c.x, -0.05, c.y);
  v.root.rotation.set(0, ((c.fx || 1) > 0 ? 0 : Math.PI) + (hash(sd, 1) - 0.5) * 1.1, 0);
  v.root.scale.set(c.squish ? 1.4 : 1, (c.squish ? 0.3 : 1) * squash, c.squish ? 1.4 : 1);
  api.tintView(v, { char: c.charred ? 0.88 : 0, alpha: Math.min(0.9, a), dead: true });
  return a;
}
const pool = (c, api, a, r, k = 1) => { if (!c.charred && a > 0) { const grow = Math.min(1, 0.35 + c.t * 0.9); api.splat(c.x, c.y + 0.3, r * 1.25 * grow, r * grow, 0.4, '#8f1e19', k * a, 0.08); } };

// ------------------------------------------------------------------------------------------------ the yards
// Only the game knows where the houses stand, and a level is built before its first frame, so the ground's "yard"
// texture starts empty and is painted the first time under() sees the game: R = bare earth (an apron at each door
// and a footpath from it to the nearest road or lane), G = the soft shade round the foot of a building.

const MASK_CELL = 2;
function paintYards(g, ctx) {
  const m = g.map, tex = ctx.state.yard;
  if (!tex) return;
  const w = tex.image.width, h = tex.image.height, data = tex.image.data;
  const houses = g.props.filter(p => p.kind === 'cottage' || p.kind === 'inn' || p.kind === 'well' || p.kind === 'stall');
  const stamp = (ch, x, y, v) => { const i = Math.floor(x / MASK_CELL), j = Math.floor(y / MASK_CELL); if (i > 0 && j > 0 && i < w - 1 && j < h - 1) { const o = (j * w + i) * 4 + ch; data[o] = Math.max(data[o], Math.round(clamp(v, 0, 1) * 255)); } };
  const seg = (ax, ay, bx, by, r, k) => {
    const x0 = Math.min(ax, bx) - r - 2, x1 = Math.max(ax, bx) + r + 2, y0 = Math.min(ay, by) - r - 2, y1 = Math.max(ay, by) + r + 2;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    for (let y = y0; y <= y1; y += MASK_CELL) for (let x = x0; x <= x1; x += MASK_CELL) {
      const u = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), d = Math.hypot(x - ax - dx * u, y - ay - dy * u);
      stamp(0, x, y, k * (1 - clamp((d - r * 0.4) / (r * 0.9), 0, 1)));
    }
  };
  // is a straight walk clear of every other house and garden?
  const clear = (ax, ay, bx, by, self) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2);
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n;
      for (const p of houses) { if (p === self) continue; const hw = (p.w || p.r * 2) / 2 + 2, hh = (p.h || p.r * 2) / 2 + 2; if (Math.abs(x - p.x) < hw && y > p.y - hh - (p.kind === 'stall' || p.kind === 'well' ? 0 : 5) && y < p.y + hh) return false; }
      for (const gd of m.gardens || []) if (x > gd.x0 - 3 && x < gd.x1 + 3 && y > gd.y0 - 3 && y < gd.y1 + 3) return false;
    }
    return true;
  };
  for (const p of houses) {
    const hw = (p.w || p.r * 2) / 2, hh = (p.h || p.r * 2) / 2;
    // the shade at the foot of the walls
    for (let y = p.y - hh - 4; y <= p.y + hh + 4; y += MASK_CELL) for (let x = p.x - hw - 4; x <= p.x + hw + 4; x += MASK_CELL) {
      const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - hw), Math.max(0, Math.abs(y - p.y) - hh));
      stamp(1, x, y, 1 - d / 3.6);
    }
    if (p.kind === 'well') { for (let a = 0; a < TAU; a += 0.3) seg(p.x, p.y, p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 4, 3, 0.55); continue; }
    if (p.kind === 'stall') { seg(p.x - 5, p.y + 5.5, p.x + 5, p.y + 5.5, 3.2, 0.6); continue; }
    // the door: cottages 1, 2 have it east of the middle, 3, 4 west (README-village.md); the inn's is in the middle
    const v = p.seed % 4, dx = p.kind === 'inn' ? 0 : v < 2 ? 4.2 : -4.2, door = { x: p.x + dx, y: p.y + hh + 1.2 };
    seg(door.x - 2, door.y + 1.5, door.x + 2, door.y + 1.5, 4.2, 0.8);
    // a footpath: south to the main road if the house stands north of it, else round the nearer end to the lane
    const ry = roadY(door.x);
    const cx = VILLAGES.reduce((b, c) => Math.abs(c - p.x) < Math.abs(b - p.x) ? c : b, VILLAGES[0]);
    const step = { x: door.x, y: door.y + 4 };
    const routes = [];
    if (ry > door.y) routes.push([step, { x: door.x, y: ry - 5 }]);
    const lx = lane(cx, step.y);
    if (Math.abs(lx - door.x) < 95) routes.push([step, { x: lx + Math.sign(door.x - lx) * 4, y: step.y }]);
    if (ry < door.y) { const sx = p.x + (lx < p.x ? -1 : 1) * (hw + 4); routes.push([step, { x: sx, y: step.y }, { x: sx, y: ry + 5 }]); }
    routes.sort((a, b) => len(a) - len(b));
    for (const r of routes) {
      let ok = true;
      for (let i = 1; i < r.length; i++) if (!clear(r[i - 1].x, r[i - 1].y, r[i].x, r[i].y, p)) ok = false;
      if (!ok) continue;
      seg(door.x, door.y, step.x, step.y, 2.6, 0.75);
      for (let i = 1; i < r.length; i++) seg(r[i - 1].x, r[i - 1].y, r[i].x, r[i].y, 2.6, 0.62);
      break;
    }
  }
  tex.needsUpdate = true;
}
const len = r => { let l = 0; for (let i = 1; i < r.length; i++) l += Math.hypot(r[i].x - r[i - 1].x, r[i].y - r[i - 1].y); return l; };

// ------------------------------------------------------------------------------------------------ chimneys
// where the smoke leaves: east, north (world −y) and up from the prop's position (README-village.md)
const CHIMNEY = {
  cottage: [[6.4, 1.6, 21.4], [-6.4, 1.6, 21.4], [6.4, 1.6, 21.4], null],
  inn: [[11, 2.6, 29.8], [-11, 2.6, 29.8], [11, 2.6, 29.8], [-11, 2.6, 29.8]],
};
const _c = new THREE.Color();

// ------------------------------------------------------------------------------------------------ review additions
// A walk for the loose horse. horse.glb is the riders' mount (idle, gallop, death): a gallop slowed to the wander's
// 5 px/s floats along with its legs tucked. Until that file has a walk of its own, one is made here from the rig's
// rest pose: the four legs swing about the model's sideways axis in a lateral-sequence four-beat (hind left, fore
// left, hind right, fore right), the lower legs fold while they come forward, the neck nods twice a stride. The
// riders' record is not touched: the loose horses get a copy of it with the extra clip (and none is made if the
// file already has a `walk`).
const WALK_RECS = new WeakMap();
function horseRec(rec) {
  let r = WALK_RECS.get(rec);
  if (r) return r;
  r = rec;
  try {
    if (!rec.clips.some(c => /(^|[|_.])walk(\.\d+)?$/i.test(c.name))) { const clip = horseWalkClip(rec.scene); if (clip) r = { ...rec, clips: [...rec.clips, clip] }; }
  } catch (e) { r = rec; }
  WALK_RECS.set(rec, r);
  return r;
}
function horseWalkClip(scene) {
  scene.updateMatrixWorld(true);
  const N = 24, D = 1, times = [], side = new THREE.Vector3(), wq = new THREE.Quaternion(), dq = new THREE.Quaternion(), q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) times.push(i / N * D);
  const tracks = [];
  // (a rotation of `ang` about the model's sideways axis, +Z: positive swings a hanging bone forward, to +X)
  const swing = (name, ang) => {
    const b = scene.getObjectByName(name);
    if (!b) return false;
    side.set(0, 0, 1).applyQuaternion(b.getWorldQuaternion(wq).invert()).normalize();
    const vals = [];
    for (let i = 0; i <= N; i++) { q.copy(b.quaternion).multiply(dq.setFromAxisAngle(side, ang(i / N))); vals.push(q.x, q.y, q.z, q.w); }
    tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, vals));
    return true;
  };
  for (const [id, ph, hind] of [['HL', 0, 1], ['FL', 0.25, 0], ['HR', 0.5, 1], ['FR', 0.75, 0]]) {
    if (!swing('leg_' + id, k => (hind ? 0.26 : 0.3) * Math.sin(TAU * (k + ph)))) return null;
    // the lower leg folds while the leg comes forward: the knee of a foreleg back, the hock of a hind leg forward
    swing('shin_' + id, k => { const lift = Math.max(0, Math.cos(TAU * (k + ph))); return (hind ? 0.42 : -0.62) * lift * lift; });
  }
  swing('neck', k => 0.05 * Math.sin(TAU * 2 * k));
  swing('tail', k => 0.08 * Math.sin(TAU * k + 1));
  return new THREE.AnimationClip('walk', D, tracks);
}

// Who a roof hides. The camera looks north and down at 52 degrees, so a strip north of a house is behind its roof.
// The engine fades a house in front of the boss or the aim point; props[kind].fadeFor (world3d.js) lets a level
// add reasons of its own. Here: a living hero or add in that strip always (the fight must not hide behind a
// cottage); a horse tied up behind its inn, a cart or a villager only while the boss is about (in 2D they show
// over the roof line; a house standing half see-through all level long for a tethered horse would look broken).
let hidG = null, hidT = -1;
const hidFight = [], hidFolk = [];
function roofHides(p, g, reach) {
  if (hidG !== g || hidT !== g.t) {
    hidG = g; hidT = g.t; hidFight.length = 0; hidFolk.length = 0;
    for (const u of g.units || []) if (!u.dead && !u.gone) hidFight.push(u.x, u.y);
    for (const a of g.adds || []) if (!a.dead) hidFight.push(a.x, a.y);
    for (const c of g.critters || []) if (!c.dead && !c.gone && c.kind !== 'chicken') hidFolk.push(c.x, c.y);
  }
  const hw = p.w / 2 + 1.5, y1 = p.y + p.h / 2 - 1, y0 = p.y - p.h / 2 - reach;
  for (let i = 0; i < hidFight.length; i += 2) if (Math.abs(hidFight[i] - p.x) < hw && hidFight[i + 1] > y0 && hidFight[i + 1] < y1) return 0.42;
  const b = g.boss;
  if (b && Math.abs(b.x - p.x) < 120) for (let i = 0; i < hidFolk.length; i += 2) if (Math.abs(hidFolk[i] - p.x) < hw && hidFolk[i + 1] > y0 && hidFolk[i + 1] < y1) return 0.55;
  return 1;
}

// Fire on the roofs. The engine's tongues stand inside a burning prop's footprint, which for a house is indoors:
// most of them are behind the walls and under the thatch, and a village on fire read as a few sparks. These stand
// on the roof itself (the south slope and the ridge, which is what the camera sees), few at first and more as the
// fire takes hold, as tall as the 2D flecks are thick. [roof w, roof d, eave h, ridge h, tongues, burnTime, size]
const ROOF = {
  cottage: [22.3, 14, 7.9, 17.4, 9, 9, 1],
  inn: [34.2, 20, 13.5, 25.2, 16, 13, 1.35],
  stall: [15, 6.4, 7.6, 9.9, 4, 4, 0.7],
  well: [9.8, 5.8, 10, 13, 3, 5, 0.6],
};
function roofFire(g, ctx, t) {
  const W = ctx.world;
  if (!W?.flame) return;
  const s = ctx.seen, L = ctx.fx;
  for (const p of g.props) {
    if (!p.burning || p.state !== 'up') continue;
    const R = ROOF[p.kind];
    if (!R || p.x < s.x0 - 30 || p.x > s.x1 + 30 || p.y < s.y0 - 30 || p.y > s.y1 + 50) continue;
    const [rw, rd, eave, ridge, max, bt, size] = R, sd = p.seed % 991;
    const k = clamp(p.burnT / bt, 0, 1), grow = clamp(p.burnT / 0.6, 0, 1), die = k > 0.85 ? (1 - k) / 0.15 : 1;
    const pow = grow * (0.4 + 0.6 * die), n = Math.ceil(max * (0.3 + 0.7 * clamp(k * 2.4, 0, 1)));
    for (let j = 0; j < n; j++) {
      const u = hash(sd, j + 40) - 0.5, v = hash(sd, j + 60) * 0.95 - 0.2;       // v: -0.2 (just over the ridge) .. 0.75 (near the eave)
      const dx = u * rw * 0.86, dz = v * rd * 0.5;
      // (a hipped roof: the height falls to the eave toward the long sides and toward the ends)
      const up = Math.min(1 - Math.abs(dz) / (rd * 0.5), (rw * 0.5 - Math.abs(dx)) / (rd * 0.5));
      const base = eave + (ridge - eave) * clamp(up, 0, 1) - 0.4;
      const fl = 0.78 + 0.26 * Math.sin(t * (6.5 + (j % 5)) + j * 2.3 + sd);
      const fh = (3.4 + 4.6 * hash(sd, j + 80)) * size * fl * pow, fw = (2.3 + 2.4 * hash(sd, j + 90)) * size;
      W.flame(p.x + dx, p.y + dz, base, fh, fw, hash(sd, j + 100), 0.95 * Math.min(1, pow * 1.5));
    }
    if (L) L.ADD.add(p.x, ridge + 2, p.y + 1, L.C('#ff9a2e'), 0.22 * pow, rw * 1.25, L.cells.SOFT);
  }
}

// ------------------------------------------------------------------------------------------------ the module

const lighting = {
  storm: stormSky, choir: choirSky, dust: dustSky, brass: brassSky,
  sugar: sugarSky,
  ashen: { ...ashSky, fog: '#673325' },
  storybook: {
    background: '#dbe6dc', fog: '#e2e8d2', sky: ['#6ea8d8', '#a8cde0', '#f3ecd2'],
    hemi: ['#d4e6f2', '#7c9450', 1.16], sun: ['#ffecc4', 2.78], fill: ['#bcd2f4', 0.42],
    beyond: VILLAGE_COLS.storybook[8],
    dust: ['#8c7858', '#bfa57a', '#e0cba0'], foot: '#eadfc4', clod: '#6a5238', crack: ['#42321f', '#665038'],
    leaves: ['#a7c957', '#7fb069', '#d8bb6a', '#e8d8a0', '#4f772d', '#c8a064'],
  },
  moonrise: {
    fog: '#303256', hemi: ['#89c6ff', '#553257', 0.92], sun: ['#ffe1b0', 2.8], fill: ['#8bbaff', .54],
    beyond: VILLAGE_COLS.moonrise[8],
    dust: ['#8c7858', '#bfa57a', '#e0cba0'], foot: '#eadfc4', clod: '#6a5238', crack: ['#42321f', '#665038'],
    leaves: ['#d53d31', '#f47827', '#983347', '#ffc865', '#ad412b'],
  },
};

// The real look (js/look3d.js) is drawn on the Storybook style: its light for this level, over that style's.
// (real look only: the sun stands behind the houses as the camera sees them, so their fronts and the south
// slopes of their roofs are lit by the sky alone: more of it, and a soft fill from the camera's side, or
// thatch and timber in natural colours go to mud. See docs/real-look.md)
const realLight = REAL ? { ...lighting.storybook, ...{ env: 0.8, hemiReal: 0.5, sunReal: 1.22, exposure: 0.96, fill: ['#efe6d2', 3.4] } } : null;

export default {
  id: 'village',
  // (env_farms: cabbage, fence, hay and the field rows; env_forest: the fourth tree looks, the fallen and burnt
  // trees, the cheap far trees. env.glb, horse.glb and the heroes load at boot)
  assets: ['env_village.glb', 'env_farms.glb', 'env_forest.glb', 'critter_villager.glb', 'critter_cart.glb', 'critter_chicken.glb'],
  chunk: 512,
  // The light of the fires stands out against the indigo haze.
  get palette() { return realLight || lighting[style]; },

  ground(m, ctx) {
    const sq = m.squares || [], gd = m.gardens || [];
    const v4 = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    // (the yard texture: made empty here, painted in under(); see paintYards)
    const yw = Math.ceil(m.w / MASK_CELL), yh = Math.ceil(m.h / MASK_CELL);
    const yard = ctx.state.yard = new THREE.DataTexture(new Uint8Array(yw * yh * 4), yw, yh, THREE.RGBAFormat);
    yard.magFilter = yard.minFilter = THREE.LinearFilter; yard.needsUpdate = true;
    return {
      key: 'village',
      uniforms: {
        uSeed: { value: ((m.seed ?? 4) % 1000) / 37 }, uGC: { value: VILLAGE_COLS[style].map(col) },
        uLane: { value: v4(5, i => new THREE.Vector2(VILLAGES[i], VILLAGES[i] % TAU)) },
        uSq: { value: v4(5, i => sq[i] ? new THREE.Vector4(sq[i].x, sq[i].y, sq[i].rx, sq[i].ry) : new THREE.Vector4(-9999, -9999, 1, 1)) },
        uGd: { value: v4(12, i => gd[i] ? new THREE.Vector4(gd[i].x0, gd[i].y0, gd[i].x1, gd[i].y1) : new THREE.Vector4(-9999, -9999, -9998, -9998)) },
        uYard: { value: yard },
        uVC: { value: YARD_COLS[style].map(col) },
      },
      fragmentHead: MEADOW_HEAD + /* glsl */`
      uniform vec2 uLane[5]; uniform vec4 uSq[5]; uniform vec4 uGd[12]; uniform sampler2D uYard; uniform vec3 uVC[12];
      float vRoadY(float x) { return 96.0 + sin(x / 140.0) * 9.0 + sin(x / 47.0) * 2.0; }`,
      color: MEADOW_GLSL + /* glsl */`
      // uVC: 0 road dirt, 1 pale dirt, 2 rut, 3 worn green, 4 cobble bed, 5 joint, 6 soil, 7 furrow, 8 stubble,
      //      9 pebble, 10 yard earth, 11 verge green
      float nA = eg_noise(p / 5.0 + 9.0), nB = eg_noise(p / 2.2 + 31.0), nC = eg_noise(p / 17.0 + 3.0);
      // -- the fields beyond the north edge (dressing: strips of stubble gold and dug rows under the crop models)
      {
        float k = floor((p.x - ${FIELD_X0.toFixed(1)}) / ${FIELD_W.toFixed(1)}), fx = p.x - ${FIELD_X0.toFixed(1)} - k * ${FIELD_W.toFixed(1)};
        float ty = mod(k, 4.0);
        float inF = smoothstep(5.0, 9.0, fx + nA * 3.0) * smoothstep(${(FIELD_W - 5).toFixed(1)}, ${(FIELD_W - 9).toFixed(1)}, fx + nA * 3.0)
          * smoothstep(${(FIELD_Y1 + 3).toFixed(1)}, ${(FIELD_Y1 - 1).toFixed(1)}, p.y + nA * 2.0) * smoothstep(${(FIELD_Y0 - 3).toFixed(1)}, ${(FIELD_Y0 + 1).toFixed(1)}, p.y)
          * step(0.0, k) * step(k, ${(FIELD_N - 1).toFixed(1)});
        float rowW = 0.5 + 0.5 * sin(p.y * ${(TAU / 5).toFixed(4)}), rowC = 0.5 + 0.5 * sin(p.y * ${(TAU / 7).toFixed(4)});
        vec3 wheat = mix(uVC[8] * 0.86, uVC[8] * 1.08, rowW) * (0.94 + nB * 0.12);
        vec3 dug = mix(uVC[7], uVC[6], smoothstep(0.15, 0.6, rowC)) * (0.92 + nB * 0.16);
        if (ty < 0.5) c = mix(c, wheat, inF * 0.92);
        else if (ty > 1.5 && ty < 2.5) c = mix(c, dug, inF * 0.9);
        else c = mix(c, uGC[3] * 0.98, inF * 0.35);
      }
      // -- the village greens: worn thin round the houses, most at the crossroads
      float worn = 0.0, cob = 0.0, cobRim = 0.0;
      for (int i = 0; i < 5; i++) {
        vec2 q = (p - uSq[i].xy) / vec2(105.0, 62.0);
        float d = dot(q, q) + (nC - 0.5) * 0.5 + (nA - 0.5) * 0.25;
        worn = max(worn, 1.0 - smoothstep(0.12, 1.0, d));
        vec2 s = (p - uSq[i].xy) / uSq[i].zw;
        float ds = dot(s, s) + (nB - 0.5) * 0.22 + (nA - 0.5) * 0.12;
        cob = max(cob, 1.0 - smoothstep(0.88, 1.08, ds));
        cobRim = max(cobRim, smoothstep(0.62, 1.0, ds) * (1.0 - smoothstep(1.0, 1.5, ds)));
      }
      vec3 wornC = mix(uVC[3], uVC[10], 0.25 + 0.45 * nA);
      c = mix(c, wornC, worn * (0.36 + 0.4 * smoothstep(0.3, 0.75, nA * 0.6 + nB * 0.4)));
      // -- yards: the shade at the foot of the walls, bare earth at the doors, footpaths to the road
      vec2 uvY = p / uEgMap.xy;
      vec4 yard = (uvY.x > 0.0 && uvY.x < 1.0 && uvY.y > 0.0 && uvY.y < 1.0) ? texture2D(uYard, uvY) : vec4(0.0);
      float path = smoothstep(0.18, 0.62, yard.r + (nB - 0.5) * 0.3);
      c = mix(c, mix(uVC[10], uVC[1], 0.25 + 0.5 * nA) * (0.93 + nB * 0.1), path * 0.82);
      // -- the road and the five lanes: packed dirt, two wheel ruts, a paler crown, pebbles, a ragged grassy edge
      float dM = abs(p.y - vRoadY(p.x)), dL = 1e4;
      for (int i = 0; i < 5; i++) dL = min(dL, abs(p.x - (uLane[i].x + sin(p.y / 23.0 + uLane[i].y) * 3.0)));
      float wob = (nA - 0.5) * 2.2 + (nB - 0.5) * 1.0;
      float eM = dM - 6.5 + wob, eL = dL - 5.5 + wob;
      // (the corners of a crossroads are rounded off, as carts cut them)
      float hk = clamp(0.5 + 0.5 * (eL - eM) / 5.0, 0.0, 1.0);
      float edge = mix(eL, eM, hk) - 5.0 * hk * (1.0 - hk);
      float onRoad = 1.0 - smoothstep(-0.9, 0.7, edge);
      float dc = eM < eL ? dM : dL;
      vec3 dirt = mix(uVC[0], uVC[1], 0.3 + 0.5 * smoothstep(0.3, 0.8, nA * 0.55 + nC * 0.45));
      dirt = mix(dirt, uVC[1] * 1.04, (1.0 - smoothstep(0.0, 1.7, dc)) * 0.4);
      float rut = (1.0 - smoothstep(0.35, 1.25, abs(dc - 2.6 + (nC - 0.5) * 0.8))) * (0.55 + 0.45 * nA);
      dirt = mix(dirt, uVC[2], rut * 0.78);
      vec2 pc = floor(p / 1.7); float ph = eg_hash(pc + 5.0);
      if (ph > 0.955) { vec2 q = fract(p / 1.7) - 0.5 - (vec2(eg_hash(pc + 2.0), eg_hash(pc + 8.0)) - 0.5) * 0.4; dirt = mix(dirt, uVC[9] * (0.85 + 0.3 * eg_hash(pc)), 1.0 - smoothstep(0.16, 0.3, length(q))); }
      dirt = mix(dirt, mix(uVC[11], uVC[0], 0.5), smoothstep(-2.4, -0.2, edge) * (0.25 + 0.4 * nB));
      // (a darker, lusher verge where the grass is never trodden)
      c = mix(c, uVC[11] * (0.86 + 0.2 * nA), (1.0 - smoothstep(0.5, 4.5, edge)) * (1.0 - onRoad) * 0.45 * (1.0 - cob));
      c = mix(c, dirt, onRoad);
      // -- the cobbled squares: a stone-grey bed under the setts (the models lie on it), breaking into dirt at the rim
      {
        float row = floor(p.y / 2.8), bx = p.x / 4.2 + mod(row, 2.0) * 0.5;
        vec2 cell = vec2(floor(bx), row), f = vec2(fract(bx), fract(p.y / 2.8));
        float joint = 1.0 - smoothstep(0.03, 0.14, min(min(f.x, 1.0 - f.x) * 1.5, min(f.y, 1.0 - f.y)));
        float kh = eg_hash(cell + 13.0);
        vec3 sett = mix(uVC[4] * 0.9, uVC[4] * 1.14, kh);
        sett = mix(sett, uVC[2], step(0.94, kh) * 0.5);
        sett = mix(sett, uVC[5], joint * 0.85);
        sett = mix(sett, mix(uVC[0], uVC[1], nA), cobRim * step(0.45, nB) * 0.8);
        c = mix(c, sett, cob);
      }
      // -- the cabbage gardens: dug over in rows
      for (int i = 0; i < 12; i++) {
        vec4 g4 = uGd[i];
        vec2 lo = p - g4.xy + 1.6 + (nB - 0.5) * 1.4, hi = g4.zw - p + 1.6 + (nB - 0.5) * 1.4;
        float inG = smoothstep(0.0, 1.4, min(min(lo.x, lo.y), min(hi.x, hi.y)));
        if (inG > 0.0) {
          float fr = 0.5 + 0.5 * sin((p.y - g4.y) * ${(TAU / 3).toFixed(4)});
          c = mix(c, mix(uVC[7], uVC[6], smoothstep(0.1, 0.7, fr)) * (0.9 + nB * 0.2), inG);
        }
      }
      c *= 1.0 - yard.g * 0.2;
      // -- wildflowers in a few drifts on the open meadow, never on a road, a square, a yard or a garden
      {
        float drift = smoothstep(0.66, 0.84, eg_noise(p / 26.0 + uSeed * 1.7 + 5.0)) * (1.0 - worn * 0.8);
        vec2 cell = floor(p / 3.4);
        float fh = eg_hash(cell + 11.0);
        if (drift > 0.0 && fh > 1.0 - 0.2 * drift && edge > 3.0 && cob < 0.01 && path < 0.05 && p.y > ${(FIELD_Y1 + 6).toFixed(1)}) {
          vec2 q = fract(p / 3.4) - 0.5 - (vec2(eg_hash(cell + 3.0), eg_hash(cell + 5.0)) - 0.5) * 0.35;
          float r = length(q);
          vec3 fc = uGC[9 + int(mod(floor(fh * 997.0), 3.0))];
          // (the real look: a speck; the modelled clumps are its flowers)
          c = mix(c, mix(fc, fc * vec3(0.86, 0.84, 0.8), smoothstep(0.1, 0.28, r)), ${REAL ? '(1.0 - smoothstep(0.05, 0.09, r)) * 0.85' : '1.0 - smoothstep(0.25, 0.3, r)'});
        }
      }`,
    };
  },

  decorate(m, ctx) {
    const W = m.w, H = m.h;
    const P = (name, t, o) => ctx.place(name, t, o);
    const NOSH = { shadows: false };
    const offLane = (x, y, pad) => VILLAGES.every(cx => Math.abs(x - lane(cx, y)) > pad);

    // ---- the squares: patches of setts on a staggered grid inside each ellipse (README-village.md)
    let n = 0;
    for (const s of m.squares || []) {
      let row = 0;
      for (let y = s.y - s.ry; y <= s.y + s.ry; y += 5.6, row++) for (let x = s.x - s.rx + (row & 1) * 4.2; x <= s.x + s.rx; x += 8.4) {
        if (inEllipse(s, x, y) > 0.92 + (hash(Math.round(x), Math.round(y)) - 0.5) * 0.2) continue;
        P(n & 1 ? 'cobbles_2' : 'cobbles_1', { x, y, rot: (n >> 1) & 1 ? Math.PI : 0 }, NOSH);
        n++;
      }
    }
    // ---- the gardens: a bed of dug soil under the cabbages (they are all 24 × 16)
    for (const gd of m.gardens || []) P('garden_bed', { x: (gd.x0 + gd.x1) / 2, y: (gd.y0 + gd.y1) / 2 }, NOSH);

    // ---- wildflowers on the open meadow between the villages, in a few drifts
    let fs = 4177;
    const fr = () => (fs = (fs * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 46; k++) {
      const cx = 12 + fr() * (W - 24), cy = 20 + fr() * (H - 36), many = (3 + Math.floor(fr() * 5)) * (REAL ? 3 : 1);   // (real look: the clumps stand in for the painted dabs)
      for (let i = 0; i < many; i++) {
        const a = fr() * TAU, r = Math.sqrt(fr()) * 12, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
        const nm = fr() < 0.5 ? 1 : 3, rot = fr() * TAU, s = 0.9 + fr() * 0.6;
        if (roadEdge(x, y) < 4 || (m.greens || []).some(e => inEllipse(e, x, y) < 0.9)) continue;
        P('flowers_' + nm, { x, y, rot, s }, NOSH);
      }
    }

    // ---- beyond the north edge: a strip of fields between hedges, then the woods
    for (let k = 0; k < FIELD_N; k++) {
      const x0 = FIELD_X0 + k * FIELD_W, ty = k % 4;
      // a hedge down the west side of every strip, a tree or two standing in it
      for (let y = FIELD_Y0, i = 0; y < FIELD_Y1 + 4; y += 10.5, i++) {
        const x = x0 + 1.5 + (hash(k, i + 40) - 0.5) * 3;
        if (!offLane(x, y, 12)) continue;
        P('bush_' + (1 + (k + i) % 2), { x, y, rot: hash(k, i) * TAU, s: 3.3 + hash(i, k + 7) * 1.1 }, NOSH);
      }
      if (offLane(x0 + 2, FIELD_Y0 + 8, 16)) P('oak_far_1', { x: x0 + 2 + (hash(k, 3) - 0.5) * 6, y: FIELD_Y0 + 6 + hash(k, 4) * 26, rot: hash(k, 5) * TAU, s: 0.82 + hash(k, 6) * 0.25 });
      if (ty === 0) {
        // wheat: rows 5 apart, 24 long
        for (let y = FIELD_Y0 + 3, j = 0; y < FIELD_Y1 - 1; y += 5, j++) for (let x = x0 + 20; x < x0 + FIELD_W - 12; x += 24) {
          if (!offLane(x, y, 18) || hash(Math.round(x), j + k * 31) < 0.05) continue;
          P('field_wheat_row', { x: x + (hash(j, k) - 0.5) * 3, y, rot: hash(Math.round(x), j) < 0.5 ? 0 : Math.PI }, NOSH);
        }
      } else if (ty === 2) {
        // cabbages: rows 7 apart, 21 long; a scarecrow keeps watch
        for (let y = FIELD_Y0 + 4, j = 0; y < FIELD_Y1 - 2; y += 7, j++) for (let x = x0 + 19 + (j & 1) * 4; x < x0 + FIELD_W - 12; x += 23) {
          if (!offLane(x, y, 17)) continue;
          P('field_cabbage_row', { x, y, rot: hash(Math.round(x), j + 3) < 0.5 ? 0 : Math.PI }, NOSH);
        }
        { const sx = offLane(x0 + 60, -40, 16) ? x0 + 60 : x0 + 92; P('scarecrow', { x: sx, y: -38, rot: 0.15 }, NOSH); }
        // a rail fence along the field's south side
        for (let x = x0 + 12; x < x0 + FIELD_W - 8; x += 8) if (offLane(x, FIELD_Y1 + 3, 9)) P('fence_1', { x, y: FIELD_Y1 + 3.5 }, NOSH);
      } else if (ty === 1) {
        // a hay meadow: stacks drying
        for (let i = 0; i < 5; i++) {
          const x = x0 + 16 + hash(k, i + 60) * (FIELD_W - 32), y = FIELD_Y0 + 6 + hash(k, i + 70) * 36;
          if (offLane(x, y, 12)) P('hay_1', { x, y, rot: hash(k, i + 80) * TAU, s: 0.9 + hash(i, k) * 0.35 });
        }
      } else {
        // a copse and its undergrowth
        for (let i = 0; i < 6; i++) {
          const x = x0 + 14 + hash(k, i + 90) * (FIELD_W - 28), y = FIELD_Y0 + 4 + hash(k, i + 100) * 34;
          if (!offLane(x, y, 15)) continue;
          P(i % 3 === 0 ? 'pine_far_1' : 'oak_far_1', { x, y, rot: hash(k, i + 110) * TAU, s: 0.7 + hash(i, k + 5) * 0.3 });
          if (i % 3 === 1) P('bush_' + (1 + (i >> 1) % 2), { x: x + 9, y: y + 5, rot: hash(i, k) * TAU, s: 2.4 + hash(i, k + 9) * 0.9 }, NOSH);
        }
      }
    }
    // a broken hedge and a tree now and then right along the map's north edge (their shadows fall into the field)
    for (let x = -60, i = 0; x < W + 60; x += 10.5, i++) {
      const run = hash(Math.floor(x / 58), 77), y = -7.5 + Math.sin(x / 31) * 2.2;
      if (run < 0.42 || !offLane(x, y, 10)) continue;
      if (hash(i, 78) < 0.1) P(hash(i, 79) < 0.5 ? 'oak_far_1' : 'pine_far_1', { x, y: y - 3, rot: hash(i, 80) * TAU, s: 0.72 + hash(i, 81) * 0.2 });
      else P('bush_' + (1 + i % 2), { x, y, rot: hash(i, 82) * TAU, s: 2.9 + hash(i, 83) * 1.0 });
    }
    // the woods: far trees on a jittered grid from the fields to past what the camera shows
    for (let row = 0; row < 4; row++) for (let x = -84 + (row & 1) * 11, i = 0; x < W + 84; x += 22 + row * 2, i++) {
      const y = FIELD_Y0 - 14 - row * 19 + (hash(i, row + 120) - 0.5) * 12, xx = x + (hash(i, row + 130) - 0.5) * 12;
      if (!offLane(xx, y, 9 - row * 1.5) && row < 3) continue;
      const pick = hash(i, row + 140);
      P(pick < 0.34 ? 'pine_far_1' : pick < 0.58 ? 'pine_far_2' : pick < 0.8 ? 'oak_far_1' : 'oak_far_2', { x: xx, y, rot: hash(i, row + 150) * TAU, s: 0.85 + hash(i, row + 160) * 0.35 + row * 0.05 }, NOSH);
    }

    // ---- beyond the south edge (the near side: kept low, so nothing stands between the camera and the field)
    for (let x = -60, i = 0; x < W + 60; x += 8, i++) {
      const run = hash(Math.floor(x / 64), 177), y = H + 9 + Math.sin(x / 27) * 2.5;
      if (!offLane(x, y, 10)) continue;
      if (run > 0.55) { if (i % 2) P('bush_' + (1 + (i >> 1) % 2), { x: x + (hash(i, 181) - 0.5) * 2, y, rot: hash(i, 182) * TAU, s: 2.4 + hash(i, 183) * 0.9 }); }
      else if (run > 0.3) P('fence_1', { x, y: H + 8 }, NOSH);
      if (hash(i, 184) < 0.16) P('flowers_' + (i % 2 ? 1 : 3), { x: x + 2, y: y + 5 + hash(i, 185) * 8, rot: hash(i, 186) * TAU, s: 1 + hash(i, 187) * 0.6 }, NOSH);
    }
    for (let x = -70, i = 0; x < W + 70; x += 23, i++) {
      const xx = x + (hash(i, 190) - 0.5) * 16, y = H + 34 + hash(i, 191) * 30;
      if (!offLane(xx, y, 12) || hash(i, 192) < 0.25) continue;
      const pick = hash(i, 193);
      P(pick < 0.5 ? 'pine_far_1' : 'oak_far_2', { x: xx, y, rot: hash(i, 194) * TAU, s: 0.6 + hash(i, 195) * 0.25 }, NOSH);
    }
    // ---- beyond the ends: the road runs on between trees
    for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
      const x = side < 0 ? -12 - hash(i, 200) * 68 : W + 12 + hash(i, 201) * 68, y = -4 + hash(i, 202) * (H + 30);
      if (Math.abs(y - roadY(x)) < 15) continue;
      const pick = hash(i, 203);
      if (pick < 0.35) P('bush_' + (1 + i % 2), { x, y, rot: hash(i, 204) * TAU, s: 2.2 + hash(i, 205) * 0.9 });
      else P(pick < 0.7 ? 'pine_far_1' : 'oak_far_1', { x, y, rot: hash(i, 206) * TAU, s: 0.7 + hash(i, 207) * 0.3 });
    }
  },

  // swaying tufts on the meadow: none on the roads, the cobbles or the dug earth, thin on the worn greens and in
  // the woods' shade
  grass(m, ctx) {
    const greens = m.greens || [], squares = m.squares || [], gardens = m.gardens || [];
    ctx.scatterGrass((x, y) => {
      if (roadEdge(x, y) < 1.2) return 0;
      if (y < FIELD_Y1 + 2) {
        if (y < FIELD_Y0) return y > FIELD_Y0 - 12 ? 0.4 : 0;
        const k = Math.floor((x - FIELD_X0) / FIELD_W), ty = ((k % 4) + 4) % 4;
        return ty === 0 || ty === 2 ? 0 : 0.7;
      }
      for (const s of squares) if (inEllipse(s, x, y) < 1.25) return 0;
      for (const gd of gardens) if (x > gd.x0 - 3 && x < gd.x1 + 3 && y > gd.y0 - 3 && y < gd.y1 + 3) return 0;
      let d = 1;
      for (const e of greens) { const q = inEllipse(e, x, y); if (q < 1) d = Math.min(d, 0.22 + 0.6 * q); }
      return y > m.h + 22 ? d * 0.5 : d;
    }, { rate: 0.02, size: 1.18 });
  },

  // ---------------------------------------------------------------------------------------------- props
  // Everything resolves by name (docs/engine-world.md): cottage_1..4, inn_1..4, stall_1..3 by p.seed, their __down
  // models, well, barrel, crate; cabbage_1..4, fence_1..2, hay_1..3 from the farms; oak, pine, bush from Level 1 and
  // the Low Wood. Here only what differs from the defaults.
  props: {
    // (buildings sit on their footprint: never turned; they sink into their ruin rather than tip)
    // (and go see-through for whoever their roofs hide: see roofHides)
    // (fire: 'plain': the roofs' fires are this module's own, see roofFire)
    cottage: { fire: 'plain', fall: 'squash', yaw: 0, downYaw: 0, fadeFor: (p, g) => roofHides(p, g, 8) },
    inn: { fire: 'plain', fall: 'squash', yaw: 0, downYaw: 0, fadeFor: (p, g) => roofHides(p, g, 11) },
    well: { fire: 'plain', fall: 'squash', yaw: 0, downYaw: 0 },
    stall: { fire: 'plain', fall: 'squash', yaw: 0, downYaw: 0 },
    // hedges: the 2D bush is a 7 px disc; the Level 1 shrub is half that across
    bush: { scale: p => 1.75 + hash(p.seed % 9973, 5) * 0.5 },
  },

  // ---------------------------------------------------------------------------------------------- critters
  critters: {
    // (the 2D hen is 4 x 5 px and white on dark grass: the farm's model at its own size was lost in the meadow)
    chicken: { scale: 1.35 },
    villager: {
      sync(c, g, api, dt, t) {
        const rec = api.models.critter?.villager;
        if (!rec) return false;
        note(g, c);
        if (!api.seenBox(c.x, c.y, 40)) return true;
        const b = g.boss, run = c.scared > 0 || Math.hypot(b.x - c.x, b.y - c.y) < 40;   // (as the 2D draw code)
        actor(c, g, api, dt, t, 'villager', rec, villagerLook(c.seed, !run), {
          scale: 1.15, yawRate: 9,
          clip: (c, st, v) => run ? (c.moving ? paced(v, c, 'run', 3, ['walk', 'idle']) : { clip: 'run', alt: ['idle'], loop: true, speed: 1.3 })
            : c.moving ? paced(v, c, 'walk', 2, ['idle']) : { clip: 'idle', loop: true, fade: 0.3 },
        });
        return true;
      },
    },
    cart: {
      sync(c, g, api, dt, t) {
        const rec = api.models.critter?.cart;
        if (!rec) return false;
        note(g, c);
        if (!api.seenBox(c.x, c.y, 40)) return true;
        // (the flee weave would shake an 18 px rig: the yaw follows slowly)
        actor(c, g, api, dt, t, 'cart', rec, cartLook(c.seed), {
          yawRate: 2.4,
          clip: (c, st, v) => !c.moving ? { clip: 'idle', loop: true, fade: 0.3 }
            : c.bolting || c.scared > 0 ? { clip: 'run', alt: ['walk', 'idle'], loop: true, speed: clamp(st.pace / 23.6, 0.6, 1.5), fade: 0.15 }
              : { clip: 'walk', alt: ['idle'], loop: true, speed: clamp(st.pace / 4, 0.4, 1.2), fade: 0.2 },
        });
        return true;
      },
    },
    horse: {
      sync(c, g, api, dt, t) {
        const rec = api.models.horse && horseRec(api.models.horse);
        if (!rec) return false;
        note(g, c);
        if (!api.seenBox(c.x, c.y, 40)) return true;
        // (the wander is the walk made in horseWalkClip; a horse.glb without one and without our rig falls back)
        actor(c, g, api, dt, t, 'horse', rec, horseLook(c.seed), {
          scale: 1.08, outline: 0.12, yawRate: 3.2,
          clip: (c, st, v) => !c.moving ? { clip: 'idle', loop: true, fade: 0.3 }
            : c.bolting || c.scared > 0 ? { clip: 'gallop', alt: ['idle'], loop: true, speed: clamp(st.pace / 18, 0.7, 1.5), fade: 0.15 }
              : v.inst.has?.('walk') ? { clip: 'walk', alt: ['idle'], loop: true, speed: 0.95, fade: 0.25 }
                : { clip: 'gallop', alt: ['idle'], loop: true, speed: 0.3, fade: 0.25 },
        });
        return true;
      },
    },
  },

  // ---------------------------------------------------------------------------------------------- corpses
  corpses: {
    // the body wears what it wore alive (2D picks a tunic from its x)
    villager: {
      sync(c, g, api) {
        const rec = api.models.critter?.villager;
        if (!rec) return false;
        const look = villagerLook(seedOfBody(g, c), false);
        pool(c, api, body(c, g, api, 'villager', rec, look, 1.15), c.squish ? 2.6 : 1.5, c.squish ? 0.85 : 0.6);
        return true;
      },
    },
    // on its side where it fell; a grey stays grey
    horse: {
      sync(c, g, api) {
        const rec = api.models.horse;
        if (!rec) return false;
        pool(c, api, body(c, g, api, 'horse', rec, horseLook(seedOfBody(g, c)), 1.08), 4.2, 0.6);
        return true;
      },
    },
    // the wreck at once, as in 2D (no horse in it)
    cart: {
      sync(c, g, api) {
        if (!api.has('cart_wreck')) return false;
        const a = c.t > 30 ? Math.max(0, (40 - c.t) / 10) : 1, sd = Math.round(c.x * 7 + c.y * 13) & 1023;
        const k = c.charred ? 0.17 : 0.9;
        api.put('cart_wreck', { x: c.x, y: c.y, h: 0, rot: ((c.fx || 1) > 0 ? 0 : Math.PI) + (hash(sd, 1) - 0.5) * 0.8, s: 1.05, color: _c.setRGB(k, k * (c.charred ? 0.85 : 1), k * (c.charred ? 0.75 : 1)), fade: a });
        if (!c.charred && a > 0) api.splat(c.x + 2.5, c.y + 1.2, 1.9, 1.3, 0.7, '#8f1e19', 0.45 * a, 0.08);
        return true;
      },
    },
  },

  // the yards, once the game is known (see paintYards)
  under(g, ctx, dt, t) {
    if (ctx.state.yardFor !== g && g.props?.length) { ctx.state.yardFor = g; paintYards(g, ctx); }
  },

  dispose(ctx) { ctx.state.yard?.dispose(); ctx.state.yard = null; },

  // chimney smoke: a slow thread of pale puffs from every standing house that is not on fire (a cottage of the
  // fourth look has no chimney), leaning with the map's wind
  over(g, ctx, dt, t) {
    const L = ctx.fx;
    if (!L) return;
    const s = ctx.seen, wind = g.map.wind || { x: 5, y: -2 };
    const pale = L.C('#e9e3d6'), grey = L.C('#bdb6aa');
    roofFire(g, ctx, t);
    for (const p of g.props) {
      const table = CHIMNEY[p.kind];
      if (!table || p.state !== 'up' || p.burning) continue;
      if (p.x < s.x0 - 30 || p.x > s.x1 + 30 || p.y < s.y0 - 30 || p.y > s.y1 + 60) continue;
      const ch = table[p.seed % 4];
      if (!ch) continue;
      const x0 = p.x + ch[0], y0 = p.y - ch[1], h0 = ch[2] + 0.4, sd = p.seed % 977;
      const n = p.kind === 'inn' ? 7 : 5;
      for (let j = 0; j < n; j++) {
        const k = fract(t * 0.16 + j / n + sd * 0.137), rise = k * (p.kind === 'inn' ? 21 : 16);
        const sway = Math.sin(t * 0.9 + j * 2.1 + sd) * (0.4 + k * 1.6);
        const a = Math.min(1, k * 7) * (1 - k) * (1 - k) * 0.62;
        L.NORM.add(x0 + wind.x * k * k * 0.9 + sway, h0 + rise, y0 + wind.y * k * k * 0.5, k < 0.5 ? pale : grey, a, 1.7 + k * 5.2, L.cells.PUFF, sd + j * 1.7 + k * 0.8);
      }
    }
  },
};
