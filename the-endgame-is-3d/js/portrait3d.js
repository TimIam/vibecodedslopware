// The Endgame is 3D: portraits for the Humanstiary. One thing of the game, alone, as the 3D game draws it: the same
// model, class colours, level tints, outlines and sizes, standing still in a three-quarter view on the meadow green
// of the book's picture frames. docs/humanstiary.md is the manual.
//
//   thingPortrait(canvas2d, spec, { size }) -> true      painted (the canvas was resized to size × size)
//                                           -> false     cannot be shown in 3D (no WebGL, no model): leave the sketch
//                                           -> Promise   its files are being fetched; resolves when they have landed
//                                                        (or failed): call again
//   spec: { type: 'unit', cls } | { type: 'rider' } | { type: 'horse' } | { type: 'critter', kind }
//       | { type: 'rock', other } | { type: 'prop', kind }
//   portraitReady(spec) -> bool        nothing of it is still to fetch
//   loadPortraits(specs) -> Promise    fetches what those need, in one batch (one rebuild of the game's views)
//
// How it stays true to the game without touching it: its own small WebGL context and scene (the game's renderer and
// any game in progress are left alone), but the game's own builders. Heroes, pets, the rider and the horse come from
// render3d's `actorKit` (the makers the game uses). Props, critters, the wall and the rocks are drawn by a private
// instance of world3d.js, fed a specimen game that holds that one thing and the spec tables of the level module the
// thing lives in, so names, variants, tints, scales and a module's own `draw` / `sync` code are the game's.
// Nothing is written to a game that is being played: the specimens are this file's own (createGame, addProp), and
// they are only read through a stand-in object laid over them.

import * as THREE from 'three';
import { realm, moonrise, style as artStyle } from './style3d.js';
import { lightPortrait } from './woodcut.js';
import { PAL } from '/the-endgame-is-me/js/art.js';
import { CLASS, createGame, jumpToLevel } from '/the-endgame-is-me/js/world.js';
import { KINDS, CRITTERS, addProp } from '/the-endgame-is-me/js/props.js';
import { models, registry, SHARED, loadFiles, filesReady } from './assets3d.js';
import { actorKit, hooks } from './render3d.js';
import { createWorld3D } from './world3d.js';
import { LEVELS3D, LEVEL_IDS, levelsReady } from './levels3d/index.js';
import { REAL } from './look3d.js';
import { realStudio } from './real3d.js';

// ------------------------------------------------------------------------------------------------ what lives where

// which level module shows a kind (its spec tables: tint, scale, model names, draw code), and so which files hold it
const PROP_LEVEL = {
  pine: 'forest', oak: 'forest', bush: 'forest',
  wheat: 'farms', cabbage: 'farms', hay: 'farms', fence: 'farms', hut: 'farms', barn: 'farms',
  cottage: 'village', inn: 'village', well: 'village', stall: 'village',
};
const CRITTER_LEVEL = { cow: 'farms', pig: 'farms', chicken: 'farms', villager: 'village', cart: 'village', horse: 'village', city_folk: 'city', rat: 'city' };
// the secret level's creatures are not in the book
const SECRET = new Set(['evil_cow', 'fen_steer', 'fen_mino']);
function levelOfProp(kind) {
  if (PROP_LEVEL[kind]) return PROP_LEVEL[kind];
  if (kind.startsWith('wl_')) return 'wall';
  if (kind.startsWith('city_') || kind.startsWith('cf_')) return 'city';
  if (kind.startsWith('castle_')) return 'castle';
  // a kind added later: the first level whose module says something about it
  return LEVEL_IDS.find(id => id !== 'fen' && LEVELS3D[id]?.props?.[kind]) || null;
}
const levelOfCritter = kind => CRITTER_LEVEL[kind] || LEVEL_IDS.find(id => id !== 'fen' && LEVELS3D[id]?.critters?.[kind]) || null;

// Sections of the city wall and of the castle front are part of their level, and the castle's blocks are dressed by
// their neighbours (battlements on an outer side): those are taken from the level as the rules build it.
const WALL_KINDS = new Set(['wl_curtain', 'wl_tower', 'wl_gate']);
const FROM_LEVEL = {
  cf_wall: [6, mid], cf_tower: [6, mid], cf_gate: [6, mid],
  // a block of the south face; a round tower with a roof on (else one with a banner, else any but the keep's own)
  castle_wall: [7, list => south(list.filter(p => p.gc != null))],
  castle_keep: [7, list => south(list.filter(p => p.gc != null))],
  castle_tower: [7, list => list.find(p => p.roof === 'cone' && !p.donjon) || list.find(p => p.banner && !p.donjon) || list.find(p => !p.donjon)],
};
function mid(list) { return list[Math.floor(list.length / 2)]; }
function south(list) {
  if (!list.length) return null;
  const y = Math.max(...list.map(p => p.y)), row = list.filter(p => p.y === y).sort((a, b) => a.x - b.x);
  return row[Math.floor((row.length - 1) / 2)];
}

// which look of a critter the book shows (the rules give every critter a seed; the level modules dress them by it):
// a brown cow standing (not grazing), a villager with his straw hat and hoe, a grey loose horse, a cart of sacks
const CRITTER_SEED = { cow: 4, pig: 4 };

// the files a spec needs beyond what the game loads at boot (names as in assets/manifest.json)
function filesOf(spec) {
  if (spec.type === 'unit') return spec.cls === 'king' ? ['hero_king.glb'] : [];
  if (spec.type === 'critter') {
    const k = spec.kind, lv = levelOfCritter(k), model = LEVELS3D[lv]?.critters?.[k]?.model || k;
    if (k === 'horse') return [];                                  // (the riders' horse, untacked: a boot file)
    return k === 'chicken' ? ['critter_chicken.glb', 'env_farms.glb'] : [`critter_${model}.glb`];   // (the hen's rigid body is the farms')
  }
  if (spec.type === 'prop') { const lv = levelOfProp(spec.kind); return lv ? [`env_${lv}.glb`] : []; }
  return [];
}

// ------------------------------------------------------------------------------------------------ the stage

const FILL = 0.84;        // how much of the frame the thing may take (the rest is margin)
const MIN_HALF = 2.9;     // world px: the frame never shows less than twice this, so a hen stays smaller than a cow
const PITCH = 36 * Math.PI / 180;   // (the game looks down at 52°; a little lower shows faces and fronts)
const TURN = { actor: 52 * Math.PI / 180, prop: 22 * Math.PI / 180 };   // how far round to the east the camera stands
const AT = { x: -3000, y: -3000 };   // where specimens stand: far from anywhere a game's boss or camera can be

let stage = null, broken = false;
function getStage() {
  if (stage || broken) return stage;
  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    canvas.addEventListener('webglcontextlost', () => { broken = true; stage = null; });
    const scene = new THREE.Scene();
    // the game's light (render3d.js PALETTE0), the sun brought round to the front left so faces and fronts are lit
    const hemi = new THREE.HemisphereLight(); scene.add(hemi);
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25; sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight();
    lightPortrait(hemi, sun, fill);
    scene.add(fill, fill.target);
    if (REAL) realStudio(renderer, scene);
    // the backdrop is the frame's flat blue (painted on the 2D canvas); this only catches the thing's shadow
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#080c21', opacity: 0.34 }));
    ground.receiveShadow = true;
    scene.add(ground);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    camera.layers.enable(1);   // (layer 1: the characters' outlines, as in the game's camera)
    const actors = new THREE.Group(), effects = new THREE.Group();
    scene.add(actors, effects);
    // views asked for by world3d and the level modules (critters): one per specimen, thrown away after the picture
    const views = [];
    const view = (obj, kind, make) => {
      let v = views.find(q => q.obj === obj && q.kind === kind)?.v;
      if (!v) { v = make(); if (!v) return v; v.fresh = true; views.push({ obj, kind, v }); actors.add(v.root); }
      v.root.visible = true;
      return v;
    };
    const S = { canvas, renderer, scene, camera, sun, fill, ground, actors, effects, views, size: 0, L3: null, lctx: null, world: null };
    S.world = createWorld3D({
      THREE, models, PAL, quality: 'low', kit: actorKit.kit, actors, effects, glow: { add() {} }, count() {}, hooks, view,
      fromModel: actorKit.fromModel, tintView: actorKit.tintView, animate: actorKit.animate, track: actorKit.track, heading: actorKit.heading,
      boss: null, camera, level: () => S.L3, levelCtx: () => S.lctx, fx: () => null, fxApi: () => null,
    });
    S.scratch = document.createElement('canvas');
    stage = S;
  } catch (e) { broken = true; stage = null; console.warn('[endgame3d] portraits: no WebGL for them', e); }
  return stage;
}

// a view is one clone of a model: its materials and bone textures are its own, its geometry is the registry's
function dropView(S, v) {
  if (!v?.root) return;
  S.actors.remove(v.root);
  v.root.traverse(o => { if (o.isSkinnedMesh) o.skeleton?.dispose?.(); });
  for (const m of v.mats || []) m.dispose?.();
}
function clearStage(S) {
  for (const q of S.views) dropView(S, q.v);
  S.views.length = 0;
  S.world.reset();   // (its batches are emptied: the next picture must not find this one's models on the stage)
  S.L3 = null; S.lctx = null;
}

// ------------------------------------------------------------------------------------------------ specimens

let lab = null;                       // a spare game to stand single props and critters in; never stepped, never drawn
const levelGames = new Map();         // level number → a game on that level (dropped again when the stage goes quiet)
let dropTimer = 0;
function levelGame(n) {
  let g = levelGames.get(n);
  if (!g) { g = createGame(5); jumpToLevel(g, n); levelGames.set(n, g); }
  clearTimeout(dropTimer);
  dropTimer = setTimeout(() => levelGames.clear(), 4000);
  return g;
}
// What world3d is given: a stand-in laid over a specimen game. It answers with one thing and nothing else that
// moves; everything not named here (the map, the castle's cells, the look) is read from the game underneath.
function standIn(base, over, bossAt) {
  const boss = Object.assign(Object.create(base.boss), { x: bossAt.x, y: bossAt.y + 5000, carry: null, arrows: [], pin: null, pinned: 0, z: 0 });
  return Object.assign(Object.create(base), {
    props: [], critters: [], units: [], adds: [], corpses: [], ashes: [], craters: [], shots: [], stuck: [], ruins: [],
    water: null, smoke: null, scene: null, t: 0, boss,
  }, over);
}
// the spec tables of a level module, without its scenery, weather or per-frame code
function tables(id, worldSync) {
  const L = LEVELS3D[id] || {};
  return { id: id || 'generic', props: L.props, critters: L.critters, corpses: L.corpses, adds: L.adds, water: false, smoke: false, craters: false, worldSync };
}

// Each builder puts the thing on the stage and answers { turn, check() } or null (cannot be shown).
const builders = {
  // a hero or a pet, in its class colours and gear, standing idle
  unit(S, { cls }) {
    const c = CLASS[cls];
    if (!c) return null;
    if (cls === 'rider') return builders.rider(S);
    const pet = c.pet || c.role === 'pet';
    if (pet ? !models.pet[cls] : !(models.hero[cls] || (cls !== 'king' && models.heroBase))) return null;
    const v = (pet ? actorKit.makers.pet(cls) : actorKit.makers.hero(cls))();
    if (!v || v.placeholder) return null;
    S.views.push({ obj: v, kind: 'unit', v }); S.actors.add(v.root);
    v.root.position.set(AT.x, 0, AT.y);
    pose(v, 'idle');
    // (the imp's flame shows only while it throws, as in the game)
    if (cls === 'imp') for (const m of v.mats) if (m.userData.role === 'flame') m.visible = false;
    return { turn: TURN.actor };
  },
  // the quiet man as he arrives: in the saddle (render3d's syncRider: he sits in the horse's `seat`)
  rider(S) {
    if (!models.rider || !models.horse) return null;
    const hv = builders.horse(S) && S.views[S.views.length - 1].v;
    const v = actorKit.makers.rider()();
    if (!hv || !v || v.placeholder) return null;
    S.views.push({ obj: v, kind: 'rider', v }); S.actors.add(v.root);
    pose(v, 'ride', ['idle']);
    const seat = hv.inst?.scene.getObjectByName('seat');
    hv.root.updateMatrixWorld(true);
    if (seat) { seat.getWorldPosition(v.root.position); seat.getWorldQuaternion(v.root.quaternion); }
    else v.root.position.set(AT.x, 4.81, AT.y);
    return { turn: TURN.actor };
  },
  horse(S) {
    if (!models.horse) return null;
    const v = actorKit.makers.horse()();
    if (!v || v.placeholder) return null;
    S.views.push({ obj: v, kind: 'horse', v }); S.actors.add(v.root);
    v.root.position.set(AT.x, 0, AT.y);
    pose(v, 'idle');
    return { turn: TURN.actor };
  },
  // a bystander, through world3d and its level's spec (model, scale, coat, a module's own sync)
  critter(S, { kind }) {
    const d = CRITTERS[kind];
    if (!d || SECRET.has(kind)) return null;
    lab ||= createGame(7);
    const c = { id: 1, kind, x: AT.x, y: AT.y, hx: AT.x, hy: AT.y, hp: d.hp, r: d.r, dead: false, gone: false, walk: 0, fx: 1, moving: false,
      tx: AT.x, ty: AT.y, scared: 0, hitT: 0, seed: CRITTER_SEED[kind] ?? 0, face: 0 };
    S.L3 = tables(levelOfCritter(kind));
    return shoot(S, standIn(lab, { critters: [c] }, AT), AT, TURN.actor);
  },
  // the two rocks of Level 1, as clearing.js places them
  rock(S, { other }) {
    const name = other ? 'rockB' : 'rockA';
    lab ||= createGame(7);
    S.L3 = tables('clearing', (g, api) => { api.put(name, { x: AT.x, y: AT.y, rot: other ? 2.1 : 0.4 }); });
    return shoot(S, standIn(lab, {}, AT), AT, TURN.prop);
  },
  prop(S, { kind }) {
    if (!KINDS[kind]) return null;
    const lv = levelOfProp(kind);
    // one section of the city wall: the level's own worldSync draws it from g.map.wall; only what belongs to that
    // section is let through (not its neighbours, the moat or the town behind it)
    if (WALL_KINDS.has(kind)) {
      const g = levelGame(5), p = mid(g.props.filter(q => q.kind === kind)), real = LEVELS3D.wall?.worldSync;
      if (!p || !real) return null;
      const s = (g.map.wall || []).find(q => q.prop === p);
      const x = s ? (Math.max(0, s.x0) + s.x1) / 2 : p.x, hw = (s ? s.x1 - Math.max(0, s.x0) : p.w || 40) / 2;
      S.L3 = tables('wall', (gg, api, dt, t) => {
        const { put, splat, flame } = api;
        api.put = (n, tr, o) => Math.abs(tr.x - x) <= hw + 1 && tr.y < 50 ? put(n, tr, o) : false;
        api.splat = api.flame = () => {};
        try { real(gg, api, dt, t); } finally { api.put = put; api.splat = splat; api.flame = flame; }
      });
      return shoot(S, standIn(g, {}, { x, y: p.y }), { x, y: p.y, hw: hw + 2 }, TURN.prop);
    }
    S.L3 = tables(lv);
    const from = FROM_LEVEL[kind];
    if (from) {
      const g = levelGame(from[0]), p0 = from[1](g.props.filter(q => q.kind === kind && q.state === 'up'));
      if (p0) {
        // (the castle's blocks know their place by cell, not by x and y: the copy stands out of everyone's way)
        const p = lv === 'castle' ? { ...p0, x: AT.x, y: AT.y } : p0;
        return shoot(S, standIn(g, { props: [p] }, p), p, TURN.prop);
      }
    }
    // anything else: one of it, standing, in the lab (the first look of the kind: seed 0)
    lab ||= createGame(7);
    let p0 = null;
    try { p0 = addProp(lab, kind, 100, 100); } catch { p0 = null; }
    lab.props.length = 0;
    if (!p0) return null;
    const p = { ...p0, x: AT.x, y: AT.y, seed: 0 };
    return shoot(S, standIn(lab, { props: [p] }, AT), AT, TURN.prop);
  },
};

function pose(v, clip, alt = []) {
  if (!v.inst?.mixer) return;
  v.inst.play(clip, { loop: true, fade: 0, alt });
  v.inst.mixer.update(0);
}

// one frame of the private world: what it drew is on the stage afterwards
function shoot(S, g, at, turn) {
  const hw = at.hw || 400;
  S.lctx = { seen: { x0: at.x - hw, x1: at.x + hw, y0: at.y - 400, y1: at.y + 400 }, view: { frozen: true, bare: true, cursor: false } };
  const had = Object.prototype.hasOwnProperty.call(window, '__w3d'), was = window.__w3d;
  try { S.world.sync(g, 0, 0); S.world.sync(g, 0, 0); }   // (twice: a view made in the first frame is posed in the second)
  finally { if (had) window.__w3d = was; else { try { delete window.__w3d; } catch { /* a test hook: no matter */ } } }
  const drawn = S.world.debug().batches;
  // a box or a blob means the model is not there: the 2D sketch is the better picture
  if (drawn['#box'] || S.views.some(q => q.v.placeholder)) return null;
  if (!Object.keys(drawn).length && !S.views.length) return null;
  return { turn };
}

// ------------------------------------------------------------------------------------------------ the picture

const _box = new THREE.Box3(), _b2 = new THREE.Box3(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
const _right = new THREE.Vector3(), _up = new THREE.Vector3(), _back = new THREE.Vector3();
function bounds(S) {
  _box.makeEmpty();
  for (const q of S.views) { q.v.root.updateMatrixWorld(true); _box.expandByObject(q.v.root); }
  S.effects.traverse(o => {
    if (!o.isInstancedMesh || !o.visible || !o.count || !o.name.startsWith('batch:')) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m); _box.union(_b2.copy(o.geometry.boundingBox).applyMatrix4(_m)); }
  });
  return _box;
}

// where the thing is in the picture just drawn: its box in px (alpha > 0), or null if nothing was drawn
function inked(S, n) {
  const sc = S.scratch;
  if (sc.width !== n) sc.width = sc.height = n;
  const c = sc.getContext('2d', { willReadFrequently: true });
  c.clearRect(0, 0, n, n);
  c.drawImage(S.canvas, 0, 0, n, n);
  const d = c.getImageData(0, 0, n, n).data;
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (d[(y * n + x) * 4 + 3] < 24) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

function draw(S, n, turn, face = null) {
  if (face) return drawFace(S, n, face);
  const box = bounds(S);
  if (box.isEmpty()) return null;
  box.getCenter(_c);
  const rad = Math.max(2, box.getSize(_v).length() / 2);
  if (S.size !== n) { S.renderer.setPixelRatio(1); S.renderer.setSize(n, n, false); S.size = n; }
  const cam = S.camera, far = rad * 6 + 60;
  // the camera stands south of the thing, a little round to the east, looking down at it
  _back.set(Math.sin(turn) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(turn) * Math.cos(PITCH));
  _right.set(Math.cos(turn), 0, -Math.sin(turn));
  _up.crossVectors(_back, _right).normalize();
  let half = rad * 1.15;
  const aim = () => {
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = far * 2 + rad * 4;
    cam.position.copy(_c).addScaledVector(_back, far);
    cam.up.set(0, 1, 0); cam.lookAt(_c);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  };
  // the light: from the upper left and a little in front, as seen from the camera; its shadow box holds the thing
  const sun = S.sun, sh = sun.shadow.camera, e = rad * 1.5;
  sun.target.position.copy(box.getCenter(_v)); sun.target.position.y = 0;
  sun.position.copy(sun.target.position).addScaledVector(_right, -0.62 * rad * 5).addScaledVector(_v.set(0, 1, 0), rad * 5).addScaledVector(_v.set(Math.sin(turn), 0, Math.cos(turn)), 0.42 * rad * 5);
  Object.assign(sh, { left: -e, right: e, top: e, bottom: -e, near: 1, far: rad * 14 }); sh.updateProjectionMatrix();
  S.fill.target.position.copy(sun.target.position);
  S.fill.position.copy(sun.target.position).addScaledVector(_right, 2 * rad).addScaledVector(_v.set(0, 1, 0), rad).addScaledVector(_v.set(Math.sin(turn), 0, Math.cos(turn)), -0.8 * rad);
  S.ground.position.set(_c.x, -0.02, _c.z); S.ground.scale.setScalar(rad * 40);
  sun.target.updateMatrixWorld(); S.fill.target.updateMatrixWorld();
  const cloud = SHARED.uCloud.value;
  SHARED.uCloud.value = 0;   // (no cloud shadow slides over a portrait; the game's own value is put back at once)
  try {
    // find it in the picture, then frame it: twice, as the first look is from far off
    S.ground.visible = false;
    for (let pass = 0; pass < 3; pass++) {
      aim();
      S.renderer.render(S.scene, cam);
      const b = inked(S, n);
      if (!b) return null;
      // (it runs off the picture: the estimate was short; step back and look again)
      if (b.x0 <= 0 || b.y0 <= 0 || b.x1 >= n - 1 || b.y1 >= n - 1) { half *= 1.7; continue; }
      const u = (b.x0 + b.x1 + 1) / n - 1, w = 1 - (b.y0 + b.y1 + 1) / n;
      _c.addScaledVector(_right, u * half).addScaledVector(_up, w * half);
      half = Math.max(MIN_HALF, half * Math.max(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1) / n / FILL);
    }
    S.ground.visible = true;
    aim();
    S.renderer.render(S.scene, cam);
  } finally { SHARED.uCloud.value = cloud; S.ground.visible = true; }
  // onto the frame's blue backdrop
  const out = document.createElement('canvas');
  out.width = out.height = n;
  const c2 = out.getContext('2d');
  c2.fillStyle = realm ? realm.grass[0] : artStyle === 'sugar' ? '#ace982' : artStyle === 'ashen' ? '#473135' : moonrise ? '#20435b' : PAL.grass1; c2.fillRect(0, 0, n, n);
  c2.drawImage(S.canvas, 0, 0, n, n);
  return out;
}

// a straight look at a head, for tools/faces.mjs: { yaw: how far round from dead ahead (radians), pitch: how far
// above, half: half the picture's height in world px }
function drawFace(S, n, { yaw = 0.35, pitch = 0.1, half = 0, part = 'head' }) {
  const box = bounds(S), heads = S.views.filter(q => !q.v.placeholder).map(q => ({ v: q.v, head: q.v.root.getObjectByName(part) })).filter(q => q.head);
  const { v, head } = heads.sort((a, b) => b.head.getWorldPosition(new THREE.Vector3()).y - a.head.getWorldPosition(new THREE.Vector3()).y)[0] || {};   // (the rider's, not his horse's)
  if (!head || box.isEmpty()) return null;
  if (S.size !== n) { S.renderer.setPixelRatio(1); S.renderer.setSize(n, n, false); S.size = n; }
  head.getWorldPosition(_c);
  const top = box.max.y, cam = S.camera, f = new THREE.Vector3(1, 0, 0).transformDirection(v.root.matrixWorld);
  const a = Math.atan2(f.z, f.x) + yaw, h = half || Math.max(1, Math.min(1.9, (box.max.y - box.min.y) * 0.24)) * (REAL ? 0.42 : 1);
  _c.y += h * (REAL ? 0.45 : 0.34);
  _back.set(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
  cam.left = -h; cam.right = h; cam.top = h; cam.bottom = -h; cam.near = 1; cam.far = 200;
  cam.position.copy(_c).addScaledVector(_back, 60); cam.up.set(0, 1, 0); cam.lookAt(_c); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  _right.set(Math.sin(a), 0, -Math.cos(a));
  for (const [l, r, u] of [[S.sun, -18, 30], [S.fill, 20, 8]]) { l.target.position.copy(_c); l.target.updateMatrixWorld(); l.position.copy(_c).addScaledVector(_back, 30).addScaledVector(_right, r); l.position.y += u; }
  Object.assign(S.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 120 }); S.sun.shadow.camera.updateProjectionMatrix();
  S.ground.visible = false;
  S.renderer.render(S.scene, cam);
  S.ground.visible = true;
  const out = document.createElement('canvas'), c = out.getContext('2d');
  out.width = out.height = n; c.fillStyle = '#6f8f9c'; c.fillRect(0, 0, n, n); c.drawImage(S.canvas, 0, 0, n, n);
  return out;
}

// ------------------------------------------------------------------------------------------------ the door

const done = new Map();      // key → the finished picture (a canvas)
const failed = new Map();    // key → the asset epoch it could not be shown at (tried again when more models land)
let settled = false;
levelsReady.then(() => { settled = true; });
const keyOf = (spec, n) => artStyle + '|' + `${spec.type}|${spec.cls ?? spec.kind ?? (spec.other ? 'B' : 'A')}|${n}`;
const sizeOf = o => Math.max(72, Math.min(432, Math.round(o?.size || 72 * Math.min(3, Math.max(2, Math.ceil(globalThis.devicePixelRatio || 1))))));

export function portraitReady(spec) { return settled && filesReady(filesOf(spec)); }
export function loadPortraits(specs) {
  return levelsReady.then(() => loadFiles([...new Set((specs || []).flatMap(filesOf))])).then(() => true, () => true);
}

function paint(canvas2d, pic) {
  if (canvas2d.width !== pic.width) canvas2d.width = pic.width;
  if (canvas2d.height !== pic.height) canvas2d.height = pic.height;
  const c = canvas2d.getContext('2d');
  c.imageSmoothingEnabled = true;
  c.drawImage(pic, 0, 0);
  return true;
}

export function thingPortrait(canvas2d, spec, opts = {}) {
  if (!canvas2d?.getContext || !spec || !builders[spec.type]) return false;
  const n = sizeOf(opts), key = keyOf(spec, n) + (opts.face ? JSON.stringify(opts.face) : '');
  const have = done.get(key);
  if (have) return paint(canvas2d, have);
  if (broken || failed.get(key) === registry.epoch) return false;
  if (!portraitReady(spec)) return loadPortraits([spec]);
  const S = getStage();
  if (!S) return false;
  let pic = null;
  try {
    const shot = builders[spec.type](S, spec);
    if (shot) pic = draw(S, n, shot.turn, opts.face);
  } catch (e) { console.warn('[endgame3d] portrait of', spec.cls || spec.kind || spec.type, 'failed', e); }
  finally { try { clearStage(S); } catch { /* the next one starts clean anyway */ } }
  if (!pic) { failed.set(key, registry.epoch); return false; }
  done.set(key, pic);
  return paint(canvas2d, pic);
}
