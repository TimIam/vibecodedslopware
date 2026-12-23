// The look of the world: renderer and frame pipeline, light and time of day, and the three outdoor/underground
// scene builders (the town, a zone field, a dungeon instance). main.js owns the game objects (heroes, NPCs,
// monsters, loot, labels); everything here is set dressing built from zone.js / dungeon.js layouts.
//
//   const env = Env.init({ renderer, scene, camera, hemi, sun });
//   env.begin(mode, zoneGroup)            before a scene is built (resets light, fog, sky for that mode)
//   env.town(TOWN, city?) / env.field(zone) / env.dungeon(floor, dungeonId)
//                                         city: a js/city.js buildCity() result (or TOWN.city): the town is then that
//                                         city's size, its streets and squares painted and paved, its plots, civic
//                                         buildings, walls and boxes kept clear, its river dipped, its lamps' pools lit.
//                                         A field's zone.cityLayout (a race capital) is treated the same way.
//   env.render(dt, hero)                  instead of renderer.render(scene, camera)
//   env.heightAt(x, z)                    the ground height of the zone on screen, exact anywhere (built tiles or not)
//   env.tiles                             the ground streamer (scenery-tiles.js): idle(), stats() for tools
// The outdoor ground streams in CHUNK-metre tiles round the camera (scenery-tiles.js, scenery-ground.js); ?half=N
// (tests only) makes a field's terrain N metres in half-size whatever zone.js says.
import * as THREE from 'three';
import { cityQuality, houseGlow, landmarkModel, tickCity } from './scenery-city.js';
import { spawn, status as modelStatus } from './models.js';
import { aim, castersOf, solidOrder } from './cull.js';
import * as Warm from './warm.js';
import { rng, hashStr } from './rng.js';
import { standing } from './clearance.js';
import { TILE } from './dungeon.js';
import { PLAZA_R, TOWN_SCENERY, buildZone } from './zone.js';
import { CHUNK, CAPITAL_R } from './scale.js';
import { createTiles } from './scenery-tiles.js';
import * as Gfx from './gfx.js';
import { setSurfaceQuality } from './surfaces.js';
import { THEMES, TOWN_THEME, DUNGEON_THEMES } from './scenery-themes.js';
import { createSky, hallSky, waterLit, dayAt, FIXED_DAY } from './scenery-sky.js';
import { groundMaterial, nearLayer, nearTiles, uNear, contactBlobs, contactMaterial } from './scenery-detail.js';
import { Post } from './scenery-post.js';
import { PAD, makeHeight, paveRibbon, paveDisc, paveRect, roadPieces, halfXZ, waterMaterial, groundQuality, updateWater, trackWater, forgetWater, fbm, WATER_Y } from './scenery-ground.js';
import { buildBridges } from './bridges.js';
import { loadParts } from './scenery-kit.js';
import { preloadSurfaces, groundLayer } from './surfaces.js';
import { lakeRadius } from './water.js';
import { directions } from './map-coast.js';
import { scatter, grassGeometry, MATS, particles, lightPools, poolMaterial, cloudShadows, loadAtlas, glowMats, uTime, uWind, uFade, seeThrough } from './scenery-scatter.js';

const C = c => new THREE.Color(c);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = t => Math.max(0, Math.min(1, t));
const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const pickW = (r, list) => { let tot = 0; for (const [, w] of list) tot += w; let k = r() * tot; for (const [n, w] of list) { k -= w; if (k <= 0) return n; } return list[0][0]; };
const CAM_PITCH_SIN = 1.35 / Math.hypot(1, 1.35, 1);
const hexOf = c => '#' + c.getHexString();
// one place to push every theme's painted colours: a brighter ground under the grass, paler worn paths
function tuned(T) {
  const up = (c, k) => hexOf(C(c).multiplyScalar(k)), pale = (c, t) => hexOf(C(c).lerp(C('#e2d2b0'), t));
  const dark = (T.night || 0) > 0.5 ? 0.5 : 1;
  if (T.snow) return { ...T };
  return { ...T, ground: T.ground.map(c => up(c, 1.14)), path: pale(T.path, 0.3 * dark), pathEdge: pale(T.pathEdge, 0.14 * dark) };
}

// ---------------------------------------------------------------- time of day
// (what each hour does to the light: scenery-sky.js dayAt)
export const DAY_LENGTH = 24 * 60;         // seconds for a full day and night
const DAY_START = 0.16;

// ---------------------------------------------------------------- model parts for instancing kit pieces
// every part of a one-model file, whatever its nodes are called: [{ geometry, material, glow, src }]
const loadKit = name => loadParts(name).then(m => [...m.values()].flat());

// ---------------------------------------------------------------- init
// whoIn(zone, null for Brindlemarket): everybody who stands there, for js/clearance.js
export function init({ renderer, scene, camera, hemi, sun, whoIn = () => [] }) {
  const params = new URLSearchParams(location.search);
  const gpu = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch { return ''; } })();
  const software = /swiftshader|llvmpipe|software/i.test(gpu);
  // What to draw with: js/gfx.js has the presets and what each option's levels mean. `quality` is the name of the one
  // in use ('soft' is for software GL: no graphics card, headless test runs; 'custom' is the player's own mix). E is
  // one object for good, changed in place by applyGfx(), so whoever holds it always reads the current numbers.
  let quality = params.get('gfx') || (software ? 'soft' : 'high'), gfxHeld = false, beforeScene = null;
  const E = Gfx.resolve(Gfx.preset(quality), quality), view = () => ({ w: innerWidth, h: innerHeight, dpr: window.devicePixelRatio || 1 });
  const q = () => E, groundKey = () => (E.soft ? 'soft' : E.paint + 'x' + E.cells);      // what a zone's cached ground depends on
  const HALF_OVR = Math.max(0, Number(params.get('half')) || 0);
  const tiles = createTiles({ renderer, quality: () => E.stream, surface: () => E.surface });
  const post = new Post(renderer);
  renderer.shadowMap.enabled = true; renderer.setOpaqueSort(solidOrder);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.045; sun.shadow.radius = 2.5;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 260; castersOf(sun);
  // A shop interior is lit by shop-view.js's own lights and turns this sun down to zero. A light at zero still gets
  // its shadow map drawn (the whole room again, into 2048 px, every frame), so the sun casts nothing indoors.
  let indoors = false;
  let shadowTurn = 0;       // E.half: the shadows are drawn every other frame (they are half of all draw calls); a frame's lag does not show
  function applyQuality() {
    renderer.shadowMap.autoUpdate = !E.half; shadowTurn = 0;
    renderer.shadowMap.enabled = E.shadow > 0; sun.castShadow = E.shadow > 0 && !indoors;
    pixels();
    post.samples = E.samples; post.bloomOn = E.bloom; post.taps = E.shade; post.thin = Math.max(0.4, E.fx); post.soft = E.soft; groundQuality.simple = E.soft; setSurfaceQuality(E.surface);
    shadowSize(sun, E.shadow);
  }
  // the canvas in the settings' resolution; again when the window or the browser zoom changes
  function pixels() {
    const r = Gfx.ratioOf(E, view());
    if (r !== renderer.getPixelRatio()) renderer.setPixelRatio(r);
    renderer.setSize(innerWidth, innerHeight, false);
  }
  function shadowSize(light, want) {
    const n = Math.min(want, renderer.capabilities.maxTextureSize);
    if (n && light.shadow.mapSize.x !== n) { light.shadow.mapSize.set(n, n); light.shadow.map?.dispose(); light.shadow.map = null; }
  }
  // A shop is lit by a light of its own (shop-view.js), which says what size its shadow map has at High
  function indoorShadows() {
    S.group?.traverse(o => { const full = o.isDirectionalLight && o.userData.shadowFull; if (!full) return; o.castShadow = E.shadow > 0; if (E.shadow) shadowSize(o, Math.min(4096, full * E.shadow / 2048)); });
  }
  applyQuality();
  addEventListener('resize', pixels);

  // Change what is drawn, now, in the scene on screen. s: js/gfx.js resolve(). Most of it is flags and target sizes.
  // Only what the ground carries has to be made again: plants are taken off and grow back tile by tile (the tiles under
  // the hero in the same frame), and a change of ground pictures or vertices builds the zone's ground anew.
  function applyGfx(s, name = 'custom', held = false) {
    const was = { ...E }, ground = groundKey(), diff = (...keys) => keys.some(k => was[k] !== s[k]);
    Object.assign(E, s); quality = name; gfxHeld = held;
    applyQuality();
    const swap = ground !== groundKey(), plants = diff('grass', 'clutter', 'border');
    if (swap || plants) { tiles.forget(S.ctx); prepared.clear(); }      // the other zones' ground was dressed the old way
    if (!S.group) return;      // between two scenes: the next one is built this way from the start
    if (S.ctx) S.ctx.blobMat.opacity = blobShade();
    if (indoors) indoorShadows();
    if (diff('shadow') && E.shadow === 0) scene.traverse(o => { if (o.name === 'char_blob') o.visible = true; });      // js/chars.js hides them for good when it sees shadow maps
    if (S.ctx && swap) {
      const id = S.ctxId; for (const m of S.ctx.nearMeshes) m.removeFromParent();
      forgetWater(); tiles.deactivate(); S.ctx = null;
      const ctx = S.remake(); showCtx(ctx, id); tiles.forget(ctx);
      if (S.pools && S.poolMat) S.pools.material = S.poolMat;
    } else if (S.ctx && plants) {
      const c = S.ctx; for (const m of c.nearMeshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
      c.nearMeshes.length = 0; nearMeshes(c.spec, c.near, c.nearMeshes); for (const m of c.nearMeshes) add(m);
      tiles.redress(c);
    }
    if (diff('fx', 'soft') && S.air) airborne(S.air);
  }
  const blobShade = () => (E.shadow ? 0.28 : 0.45);

  // what the current scene looks like; `look` is what render() eases toward
  const S = { mode: null, group: null, theme: null, managed: false, clock: null, time: 0, torches: [], torchLights: [], pools: null, fx: null, clouds: null, night: 0, shadowR: 0,
    look: null, flashT: 0, built: 0, trash: [], air: null, remake: null };
  const cur = { exposure: 1, sat: 1.1, contrast: 1.04, vignette: 0.26, bloom: 0.5, tint: [1, 1, 1], threshold: 1.0 };
  const fog = new THREE.Fog(0x000000, 50, 120);
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), tmpV = new THREE.Vector3(), focus = new THREE.Vector3(), sunDir = new THREE.Vector3(), lr = new THREE.Vector3(), lu = new THREE.Vector3();
  // Fetched behind the title screen, one picture at a time and in this order: the ground of the five first fields and of
  // the town, then what their houses are made of, then a dungeon's walls. Anything later comes when it is first dressed.
  // (groundLayer() puts each one at the head of the queue: hence backwards. No more names than this: with what a first
  // field asks for itself, one more would grow the texture arrays by another dozen layers.)
  for (const n of ['stone_block', 'brick', 'tile_clay', 'thatch', 'plaster', 'timber', 'stone_smooth', 'gnd_grass', 'gnd_gravel', 'gnd_moss', 'pave_band', 'pave_cobble', 'gnd_rock', '_drift', 'gnd_litter', 'gnd_soil', 'gnd_meadow']) groundLayer(n);
  const groundReady = preloadSurfaces();
  const sky = createSky(renderer), skySun = new THREE.Color(), bounce = new THREE.Color();
  const waterLight = new THREE.Color(), waterSun = new THREE.Color();
  const SHOP_LOOK = { sky: '#1a1820', fogTop: 0, fog: '#1a1820', hemi: ['#fff2dd', '#40304a', 1.5], sun: ['#ffffff', 1.2], sunEl: 62, exposure: 1.0, sat: 1.0, contrast: 1.0, tint: [1, 1, 1], vignette: 0.22, bloom: 0.3, aces: 0, tod: 0, night: 0, clouds: 0 };   // shops keep their own light: no tone map

  function setLook(T, managed) {
    S.theme = T; S.managed = managed; S.look = T;
    scene.background = C(T.sky || T.bg);
    scene.fog = T.fogTop > 0 ? fog : null;
    fog.color.set(T.fog || T.sky);
    hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2];
    sun.color.set(T.sun ? T.sun[0] : T.key[0]); sun.intensity = T.sun ? T.sun[1] : T.key[1];
    Object.assign(cur, { exposure: T.exposure, sat: T.sat, contrast: T.contrast, vignette: T.vignette, bloom: T.bloom, tint: [...T.tint], aces: T.aces ?? 1 });
  }

  // ------------------------------------------------------------ begin a scene
  function begin(mode, group) {
    // free what the last scene made for itself (shared atlas and kit geometry stays)
    // Detach the streamed ground before the old group is swept: its tiles and near layer stay cached (scenery-tiles.js)
    if (S.ctx) { for (const m of S.ctx.nearMeshes) m.removeFromParent(); S.ctx = null; S.ctxId = null; S.poolMat = null; }
    shadowTurn = 0; tiles.deactivate();
    S.group?.traverse(o => { if (o.isInstancedMesh || o.isBatchedMesh) o.dispose(); });
    for (const d of S.trash) d.dispose?.();
    S.trash = []; S.group = null;
    beforeScene?.(mode); cityQuality(quality);
    indoors = mode === 'shop' || mode === 'visit' || mode === 'loft'; sun.castShadow = E.shadow > 0 && !indoors;
    S.mode = mode; S.group = group; S.torches = []; S.torchLights = []; S.pools = null; S.fx = null; S.fxNight = null; S.clouds = null; S.air = null; S.keyFound = false; S.built++;
    sky.off(scene); S.dressing = 0;
    S.pending = null; S.exits = null;
    forgetWater(); S.fadeSeen = -1; S.tick = 0;
    setLook(SHOP_LOOK, false);
    sun.position.set(20, 40, 10); sun.target.position.set(0, 0, 0);
  }
  const add = o => { S.group.add(o); Warm.add(o); return o; };
  const own = o => { if (o.geometry) S.trash.push(o.geometry); return o; };            // a mesh whose geometry dies with the scene
  const live = () => { const t = S.built; return () => S.built === t; };              // is the scene that asked still the one on screen?
  const put = (name, x, z, rot = 0, s = 1, y = 0) => { const o = spawn(name); o.position.set(x, y, z); o.rotation.y = rot; if (s !== 1) o.scale.setScalar(s); S.group.add(o); return o; };

  // ------------------------------------------------------------ shared outdoor dressing
  // keep: circles nothing may stand in. Returns free(x, z, rad).
  function occupancy(keep) {
    const cell = 6, grid = new Map();
    for (const k of keep) for (let ix = Math.floor((k.x - k.r) / cell); ix <= Math.floor((k.x + k.r) / cell); ix++) for (let iz = Math.floor((k.z - k.r) / cell); iz <= Math.floor((k.z + k.r) / cell); iz++) {
      const key = ix * 4096 + iz; let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(k);
    }
    const free = (x, z, rad = 0) => {
      const x0 = Math.floor((x - rad) / cell), x1 = Math.floor((x + rad) / cell), z0 = Math.floor((z - rad) / cell), z1 = Math.floor((z + rad) / cell);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const a = grid.get(ix * 4096 + iz); if (a) for (const k of a) if (Math.hypot(x - k.x, z - k.z) < k.r + rad) return false; }
      return true;
    };
    free.add = (x, z, r) => { const k = { x, z, r }; for (let ix = Math.floor((x - r) / cell); ix <= Math.floor((x + r) / cell); ix++) for (let iz = Math.floor((z - r) / cell); iz <= Math.floor((z + r) / cell); iz++) { const key = ix * 4096 + iz; let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(k); } };
    return free;
  }
  const GLOW_OF = { lamp_post: ['#ffc070', 7], lamp_post_fae: ['#70e8ff', 6.5], lamp_post_shadow: ['#b890ff', 6.5], lamp_lot: ['#e8f0ff', 11], campfire: ['#ff9040', 6], signpost: ['#ffc070', 4.5], shrine: ['#ffd080', 5],
    stall_a: ['#ffc070', 4], stall_b: ['#ffc070', 4], stall_c: ['#ffc070', 4], slag_heap: ['#ff7a30', 4.5], burnt_frame: ['#ff7a30', 5], tree_crystal: ['#60ffd0', 5], glass_shards: ['#60ffb0', 2.6], standing_stone: ['#70e8ff', 3],
    tree_mush_teal: ['#60f0e0', 6], tree_mush_purple: ['#b890ff', 5], glowshrooms: ['#60f0ff', 2.2], gate_arch: ['#ffc070', 5], shadow_house: ['#b890ff', 5], crypt: ['#b890ff', 4], d_brazier: ['#ff9040', 6], mine_frame: ['#ffc070', 4],
    coral_c: ['#60f0ff', 2.4], tree_burnt: ['#ff7a30', 2.5], buoy: ['#70e8ff', 3],
    lamp_post_moss: ['#8dff7a', 6.5], lamp_post_brass: ['#ffc070', 7], lamp_post_tusk: ['#ff9040', 6.5], stall_moss: ['#8dff7a', 4], stall_brass: ['#ffc070', 4], stall_tusk: ['#ff9040', 3.5], stall_fae: ['#70e8ff', 4],
    boiler: ['#ff7a30', 3.5], chimney_stack: ['#ff7a30', 4], freezer_chest: ['#a8e4ff', 3.5], frost_banner: ['#a8e4ff', 2.2] };

  // ------------------------------------------------------------ streamed ground and its scatter
  // A zone's layout becomes a context for the streamer (scenery-tiles.js): the ground spec, the height function,
  // what must stay clear, the zone's own trees / rocks / props sorted by tile, the road pieces by tile, and two
  // dressing passes a tile runs when it is built (big: trees, rocks, the border; small, near tiles only: plants,
  // litter, set dressing, grass). Every count is a density (today's count over today's 120 m field), every random
  // stream is the tile's own, so a tile is the same whenever and in whatever order it is built.
  const tileKey = (x, z) => Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
  const byTile = list => { const m = new Map(); for (const it of list) { const k = tileKey(it.x, it.z); let a = m.get(k); if (!a) m.set(k, a = []); a.push(it); } return m; };
  const REF = 60;                                         // the field size today's counts were tuned on
  const tileSeed = (seed, pass, t) => (Math.imul(seed + pass * 7919, 73856093) ^ Math.imul(t.tx + 4096, 19349663) ^ Math.imul(t.tz + 4096, 83492791)) >>> 0;
  const clipTo = (t, ax, az) => { const x0 = Math.max(t.x0, -ax), x1 = Math.min(t.x0 + CHUNK, ax), z0 = Math.max(t.z0, -az), z1 = Math.min(t.z0 + CHUNK, az); return x1 > x0 && z1 > z0 ? [x0, z0, x1, z1] : null; };
  const areaOf = c => c ? (c[2] - c[0]) * (c[3] - c[1]) : 0;
  const howMany = (r, n) => Math.floor(n) + (r() < n - Math.floor(n) ? 1 : 0);
  const inTile = (t, x, z, m) => x - m >= t.x0 && x + m <= t.x0 + CHUNK && z - m >= t.z0 && z + m <= t.z0 + CHUNK;
  const solidTex = (r, g, b, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  // o: { T, spec, seed, free (what must stay clear), vital, decor, props, roads to pave [{ kind, pts, w }], near, inner, extraTrees, wild (x, z) -> may a tree grow here, extra: {...} }
  function makeCtx(o) {
    const { T, spec, seed, free, vital } = o, [hx, hz] = halfXZ(spec), [ex, ez] = [hx + PAD, hz + PAD], heightAt = makeHeight(spec);
    const near = o.near || [1, 1], inner = o.inner || null, Q = q();
    const ground = C(T.ground[0]);
    const fallback = { paint: solidTex(ground.r * 255, ground.g * 255, ground.b * 255, true), splat: solidTex(0, 0, 0, false), nearSplat: solidTex(0, 255, 0, false) };
    const ctx = { spec, T, heightAt, fallback, extra: o.extra || {}, waterMat: waterMaterial(T.water, T.frozen && !spec.river),
      poolMat: Q.soft ? null : poolMaterial(), blobMat: contactMaterial(blobShade()) };
    // the near layer: blades, flowers, pebbles in a box round the camera, fed the 2 x 2 tiles under it
    ctx.near = nearTiles(fallback.paint, fallback.nearSplat, [hx, hz], CHUNK);
    ctx.nearMeshes = [];
    nearMeshes(spec, ctx.near, ctx.nearMeshes);
    const shade = (r, base, lo = 0.84, hi = 1.12) => { const k = lo + r() * (hi - lo); const c = base ? base.clone() : new THREE.Color(1, 1, 1); c.multiplyScalar(k); c.r *= 0.96 + r() * 0.08; c.b *= 0.96 + r() * 0.08; return c; };
    const treeTint = T.treeTint ? C(T.treeTint) : null, rockTint = T.rockTint && T.rockTint !== '#ffffff' ? C(T.rockTint) : null;
    const openView = (x, z) => !vital || (vital(x - 2, z - 2, 1.2) && vital(x - 4.2, z - 4.2, 1.2) && vital(x - 6.4, z - 6.4, 1.0) && !(Math.hypot(x, z) < PLAZA_R + 9 && x + z > -6));
    // the zone's own trees and rocks: decided once for the whole zone (rocks are blockers: they must be where zone.js
    // says; a tree that would stand in something is dropped), each with its own random look
    const decor = [];
    (o.decor || []).forEach((d, i) => {
      const r = rng(seed * 7 + 3 + i * 7919);
      if (d.type === 'rock') { const name = r.pick(T.rocks), big = name === 'rock_l' ? 1.75 : name === 'rock_spire' ? 1.7 : 1.15; decor.push({ name, x: d.x, z: d.z, rot: r() * 6.28, s: 1.1 * d.s / big * 1.15, color: shade(r, rockTint, 0.9, 1.08) }); free.add(d.x, d.z, 1.1 * d.s + 0.4); }
      else { if (!free(d.x, d.z, 0.9) || !openView(d.x, d.z)) return; decor.push({ name: pickW(r, T.trees), x: d.x, z: d.z, rot: r() * 6.28, s: lerp(T.treeS[0], T.treeS[1], (d.s - 0.8) / 0.9), color: shade(r, treeTint) }); free.add(d.x, d.z, 0.9); }
    });
    const decorBy = byTile(decor), propsBy = byTile(o.props || []);
    // paving: each road's run of points through each tile
    const paveBy = new Map();
    for (const rd of o.roads || []) for (const [k, runs] of roadPieces(rd.pts)) { let a = paveBy.get(k); if (!a) paveBy.set(k, a = []); for (const range of runs) a.push({ rd, range }); }
    ctx.pave = t => {
      for (const { rd, range } of paveBy.get(t.key) || []) { const m = paveRibbon(rd.kind, rd.pts, rd.w, { heightAt, range, tint: rd.tint || [1, 1, 1] }); m.userData.ground = true; t.root.add(m); t.own.push(m.geometry); }
    };
    // ---- a tile's scatter
    const begin = t => { t.free ||= occupancy([]); t.pools ||= []; t.contacts ||= []; return { bins: new Map() }; };
    const ok = (t, x, z, rad) => free(x, z, rad) && t.free(x, z, rad);
    const push = (t, st, name, it) => {
      if (it.y === undefined) it.y = Math.max(0, heightAt(it.x, it.z));
      let a = st.bins.get(name); if (!a) st.bins.set(name, a = []); a.push(it);
      const g = GLOW_OF[name]; if (g) t.pools.push({ of: it, x: it.x, z: it.z, y: (it.y || 0) + 0.07, r: g[1] * 0.72 * (it.s || 1), color: g[0] });
    };
    // instance what a pass placed (one call per prop name, the grass a 24 m column at a time) and refresh the tile's pools
    function* finish(t, st) {
      ctx.who ||= standing(o.who?.() || []);
      for (const [name, items] of st.bins) {
        if (name === 'grass') {
          const cols = new Map(); for (const it of items) { const k = Math.floor(it.x / 24); let a = cols.get(k); if (!a) cols.set(k, a = []); a.push(it); }
          for (const list of cols.values()) { const g = scatter('grass', list, { cast: false, geometry: grassGeometry(), material: MATS.grass, chunk: 24, who: ctx.who }); t.root.add(g); Warm.add(g); yield; }
        } else { const g = scatter(name, items, { cast: !/^(flowers|pebbles|lilypad|shells|glowshrooms|mushrooms|fern)$/.test(name), who: ctx.who }); t.root.add(g); Warm.add(g); yield; }
      }
      t.pools = t.pools.filter(p => !p.of?.gone);
      if (ctx.poolMat && t.pools.length) {
        if (t.poolMesh) { t.poolMesh.removeFromParent(); t.poolMesh.geometry.dispose(); t.own.splice(t.own.indexOf(t.poolMesh.geometry), 1); t.poolMesh.dispose(); }
        const pm = lightPools(t.pools, ctx.poolMat); pm.frustumCulled = true; pm.computeBoundingSphere(); t.poolMesh = pm; t.root.add(pm); t.own.push(pm.geometry);
      }
    }
    // the border: trees and rocks beyond the playable square (kept low on the two sides nearest the camera)
    const ringE = (x, z) => Math.hypot(Math.max(Math.abs(x) - hx, 0), Math.max(Math.abs(z) - hz, 0));
    const RING_REF = (2 * (REF + PAD - 2)) ** 2 - (2 * (REF + 0.8)) ** 2;
    const ringArea = t => areaOf(clipTo(t, ex - 2, ez - 2)) - areaOf(clipTo(t, hx + 0.8, hz + 0.8));
    const ringPoint = (t, r) => { const c = clipTo(t, ex - 2, ez - 2); if (!c) return null; for (let k = 0; k < 24; k++) { const x = c[0] + r() * (c[2] - c[0]), z = c[1] + r() * (c[3] - c[1]), e = ringE(x, z); if (e > 0.8) return [x, z, e]; } return null; };
    const nearSide = (x, z) => (x > hx && near[0]) || (z > hz && near[1]);
    // Frame the actual walking boundary, including on low graphics. The
    // decorative ring may extend much farther, especially around Brindlemarket.
    function rim(t, st) {
      const city = o.extra?.city, zone = o.extra?.zone;
      if (!city && !zone) return;
      const [w,d] = city ? cityHalf(city) : [hx,hz];
      const gates = city ? city.gates : zone.exits;
      for (const [side,[dx,dz]] of directions.entries()) {
        const coast = zone?.coasts[side], r = rng(tileSeed(seed, 17 + side, t));
        const normal = dx ? t.x0 : t.z0, edge = dx ? dx*(w+1) : dz*(d+1);
        if (edge < normal || edge >= normal + CHUNK) continue;
        const limit = dx ? d : w, start = dx ? t.z0 : t.x0;
        const nearCamera = dx + dz > 0;
        for (let p = Math.max(start,-limit); p < Math.min(start+CHUNK,limit); p += 1.8 + r()*.8) {
          const inset = .72 + r()*.8;
          const x = dx ? dx*(w+inset) : p, z = dz ? dz*(d+inset) : p;
          if (gates.some(g => Math.hypot(x-g.x,z-g.z) < (city ? 10 : 8))) continue;
          if (coast) {
            if (r() < .19) {
              const size = .7 + r()*.75;
              push(t,st,'rock_m',{ x,z,rot:r()*6.28,s:size,sy:.68,y:heightAt(x,z)-.05 });
              push(t,st,'rock_s',{ x:x+dz*.9,z:z+dx*.9,rot:r()*6.28,s:size,y:WATER_Y-.18 });
            }
            if (r() < .28) {
              const off = inset + 3.2 + r()*1.8;
              const px = x-dx*off, pz = z-dz*off;
              if (heightAt(px,pz) >= -.1) push(t,st,'pebbles',{ x:px,z:pz,rot:r()*6.28,s:.65+r()*.65 });
            }
            continue;
          }
          if (heightAt(x-dx*inset,z-dz*inset) < -.16) continue; // a river outlet
          const green = city || T.border === 'forest' || T.border === 'hills';
          const stone = T.border === 'ice' ? 'rock_snow' : green ? 'rock_mossy' : 'rock_m';
          const size = .92 + r()*.48, rot = r()*6.28;
          push(t,st,stone,{ x,z,y:heightAt(x,z)-.15,rot,s:size,sy:nearCamera ? .8 : 1.15,color:shade(r,rockTint,.83,1.11) });
          if (green && r() < .61) push(t,st,'bush',{ x:x-.55*dx+dz,z:z-.55*dz+dx,y:0,rot,s:.8+r()*.5 });
          else if (!nearCamera && r() < .32) push(t,st,stone,{ x:x+dx,z:z+dz,y:.3,rot:rot+1,s:size*1.55 });
        }
      }
    }
    function* big(t) {
      const st = begin(t);
      rim(t, st);
      for (const d of decorBy.get(t.key) || []) { push(t, st, d.name, { ...d }); t.free.add(d.x, d.z, 0.9); }
      for (const p of propsBy.get(t.key) || []) push(t, st, p.name, { x: p.x, z: p.z, rot: p.rot, s: p.s, y: p.y });
      yield;
      // more trees inside the field (they don't block: kept clear of camps, nodes, roads)
      if (o.extraTrees !== false) {
        const r = rng(tileSeed(seed, 1, t));
        if (T.treeGrid) {          // orchard rows (a lattice point belongs to the tile it falls in)
          const G = T.treeGrid, i0 = Math.ceil((Math.max(t.x0, -hx + 6) + hx - 6) / G), i1 = Math.floor((Math.min(t.x0 + CHUNK, hx - 4) - 1e-6 + hx - 6) / G);
          const j0 = Math.ceil((Math.max(t.z0, -hz + 6) + hz - 6) / G), j1 = Math.floor((Math.min(t.z0 + CHUNK, hz - 4) - 1e-6 + hz - 6) / G);
          for (let i = i0; i <= i1; i++) { for (let j = j0; j <= j1; j++) {
            const X = -hx + 6 + i * G + (r() - 0.5) * 1.6, Z = -hz + 6 + j * G + (r() - 0.5) * 1.6; if (r() < 0.2 || !ok(t, X, Z, 1.6) || !openView(X, Z)) continue;
            push(t, st, pickW(r, T.trees), { x: X, z: Z, rot: r() * 6.28, s: 0.9 + r() * 0.4, color: shade(r, treeTint) }); t.free.add(X, Z, 1.0);
          } yield; }
        } else {
          const c = clipTo(t, hx - 3, hz - 3), n = howMany(r, T.treeN / (2 * (REF - 3)) ** 2 * areaOf(c));
          for (let i = 0, tries = 0; c && i < n && tries < n * 30; tries++) {
            if ((tries & 31) === 31) yield;
            // clumps: bias toward spots where a slow noise is high
            const x = c[0] + r() * (c[2] - c[0]), z = c[1] + r() * (c[3] - c[1]);
            if (fbm(x * 0.045, z * 0.045, seed + 9, 2) < 0.42 + r() * 0.2 || !inTile(t, x, z, 1.1) || !ok(t, x, z, 1.7) || !openView(x, z) || (o.wild && !o.wild(x, z))) continue;
            push(t, st, pickW(r, T.trees), { x, z, rot: r() * 6.28, s: lerp(T.treeS[0], T.treeS[1], r()), color: shade(r, treeTint) }); t.free.add(x, z, 1.1); i++;
          }
        }
      }
      const RA = ringArea(t);
      if (RA > 0) {
        const r = rng(tileSeed(seed, 2, t)), B = T.border, bt = T.borderTreesList || T.trees;
        const nT = howMany(r, 560 * (T.borderTrees || 0) * Q.border / RING_REF * RA), nR = howMany(r, 240 * (T.borderRocks || 0) * Q.border / RING_REF * RA);
        for (let i = 0, tries = 0; i < nT && tries < nT * 8; tries++) {
          if ((tries & 31) === 31) yield;
          const p = ringPoint(t, r); if (!p) break;
          const [x, z, e] = p, h = heightAt(x, z);
          if (h < WATER_Y + 0.25 || r() > 1.15 - e / (PAD * 0.9)) continue;
          if (nearSide(x, z) && e < 9) continue;
          if (!inTile(t, x, z, 1.0) || !ok(t, x, z, 1.2)) continue;
          push(t, st, pickW(r, bt), { x, z, y: h - 0.15, rot: r() * 6.28, s: lerp(T.treeS[0], T.treeS[1], r()) * (1 + Math.min(0.35, e / 60)), color: shade(r, treeTint, 0.72, 1.05) }); t.free.add(x, z, 1.0); i++;
        }
        for (let i = 0, tries = 0; i < nR && tries < nR * 8; tries++) {
          if ((tries & 31) === 31) yield;
          const p = ringPoint(t, r); if (!p) break;
          const [x, z, e] = p, h = heightAt(x, z);
          if (h < WATER_Y - 0.9 || !ok(t, x, z, 1.6)) continue;
          if (nearSide(x, z) && e < 6) { if (r() < 0.5) push(t, st, 'rock_s', { x, z, y: h - 0.05, rot: r() * 6.28, s: 0.8 + r(), color: shade(r, rockTint, 0.85, 1.05) }); i++; continue; }
          const bigOne = (B === 'cliff' || B === 'ice') && e > 5 && r() < 0.4;
          if (!inTile(t, x, z, bigOne ? 3.5 : 1.4)) continue;
          const name = bigOne ? 'cliff' : B === 'ice' ? r.pick(['rock_snow', 'ice_chunk', 'ice_spike']) : r.pick(T.rocks.concat(['rock_l', 'rock_m']));
          const cc = T.cliffColor ? C(r.pick(T.cliffColor)).multiplyScalar(1.5) : rockTint;
          push(t, st, name, { x, z, y: h - (bigOne ? 1.0 : 0.2), rot: r() * 6.28, s: bigOne ? 0.8 + r() * 0.7 : 0.9 + r() * 1.1, color: shade(r, B === 'ice' && bigOne ? C('#c8e4f8') : cc, 0.8, 1.06) }); t.free.add(x, z, bigOne ? 3.5 : 1.4); i++;
        }
      }
      yield* finish(t, st);
    }
    function* small(t) {
      const st = begin(t), { bareAt, colorAt } = t.masks;
      const play = (ax, az) => inner ? clipTo(t, Math.min(ax, inner[0]), Math.min(az, inner[1])) : clipTo(t, ax, az);
      // set dressing (landmarks, animals in herds): off objectives, paths and water
      if (T.dressing?.length) {
        const roll = rng(tileSeed(seed, 3, t)), c = clipTo(t, hx - 4, hz - 4), len = T.dressing.length;
        const radii = { billboard: 2.5, fallen_tree: 2.4, tusk_arch: 2.6, scaffold: 2.2, wagon_wreck: 2, rowboat: 2, ribcage: 2, obelisk: 1.6 };
        const animal = /^(chicken|crab|gull|snail)$/;
        const total = howMany(roll, 5 * len / (2 * (REF - 4)) ** 2 * areaOf(c)), off = Math.floor(roll() * len);
        for (let k = 0; c && k < total; k++) {
          const name = T.dressing[(k + off) % len], herd = animal.test(name), radius = radii[name] || (herd ? 0.55 : 1.25);
          if (5 * k / total >= 3 && radius >= 2) continue;
          let anchor;
          for (let tries = 0, n = herd ? 3 : 1; tries < 36 && n; tries++) {
            const angle = roll() * 6.28, distance = 1.4 + roll() * 1.8;
            const x = anchor ? anchor.x + Math.cos(angle) * distance : c[0] + roll() * (c[2] - c[0]);
            const z = anchor ? anchor.z + Math.sin(angle) * distance : c[1] + roll() * (c[3] - c[1]);
            if (!inTile(t, x, z, radius) || !ok(t, x, z, radius) || (vital && !vital(x, z, radius)) || heightAt(x, z) < -0.015 || bareAt(x, z)) continue;
            if (radius > 1 && !openView(x, z)) continue;
            const s = 0.85 + roll() * 0.24;
            push(t, st, name, { x, z, rot: roll() * 6.28, s });
            t.free.add(x, z, radius);
            t.contacts.push({ x, z, r: radius * s });
            anchor ||= { x, z }; n--;
          }
          yield;
        }
        t.dressN = t.contacts.length;
        if (t.contacts.length) { const b = contactBlobs(t.contacts, 0, ctx.blobMat); t.root.add(b); t.own.push(b.geometry); }
      }
      // bushes and plants, in drifts
      { const r = rng(tileSeed(seed, 4, t)), c = play(hx - 1.5, hz - 1.5), n = howMany(r, Q.clutter * T.bushN / (2 * (REF - 1.5)) ** 2 * areaOf(c));
        for (let i = 0, tries = 0; c && i < n && tries < n * 10; tries++) {
          if ((tries & 63) === 63) yield;
          const x = c[0] + r() * (c[2] - c[0]), z = c[1] + r() * (c[3] - c[1]);
          if (fbm(x * 0.07, z * 0.07, seed + 21, 2) < 0.4 + r() * 0.15 || !ok(t, x, z, 0.9) || heightAt(x, z) < -0.03 || bareAt(x, z)) continue;
          push(t, st, pickW(r, T.bushes), { x, z, rot: r() * 6.28, s: 0.75 + r() * 0.6, color: shade(r, null, 0.86, 1.1) }); i++;
        } }
      // litter: flowers, pebbles, mushrooms
      T.litter.forEach(([name, cnt, colors], li) => {
        const r = rng(tileSeed(seed, 10 + li, t)), c = play(hx - 1, hz - 1), n = howMany(r, Q.clutter * cnt / (2 * (REF - 1)) ** 2 * areaOf(c));
        for (let i = 0, tries = 0; c && i < n && tries < n * 8; tries++) {
          const x = c[0] + r() * (c[2] - c[0]), z = c[1] + r() * (c[3] - c[1]);
          if (!ok(t, x, z, 0.5) || heightAt(x, z) < -0.03 || (bareAt(x, z) && !/pebbles|rock_s|rubble|shells/.test(name))) continue;
          if (name === 'flowers' && fbm(x * 0.09, z * 0.09, seed + 33, 2) < 0.5) continue;
          push(t, st, name, { x, z, rot: r() * 6.28, s: 0.8 + r() * 0.6, color: colors ? C(r.pick(colors)) : shade(r, name.startsWith('rock') || name === 'pebbles' ? rockTint : null, 0.88, 1.1) }); i++;
        }
      });
      yield;
      // undergrowth along the border
      { const RA = ringArea(t), r = rng(tileSeed(seed, 5, t)), n = RA > 0 ? howMany(r, 420 * Q.border / RING_REF * RA) : 0;
        for (let i = 0; i < n; i++) { if ((i & 63) === 63) yield; const p = ringPoint(t, r); if (!p) break; const [x, z, e] = p, h = heightAt(x, z); if (e > 26 || h < WATER_Y + 0.2 || !ok(t, x, z, 0.7)) continue; push(t, st, pickW(r, T.bushes), { x, z, y: h - 0.05, rot: r() * 6.28, s: 0.8 + r() * 0.8, color: shade(r, null, 0.75, 1.05) }); } }
      // grass: tufts tinted by the ground they stand on
      if (T.grassN && Q.grass) {
        const r = rng(tileSeed(seed, 6, t)), c = clipTo(t, hx + 14, hz + 14), g0 = T.grass.map(C), gc = new THREE.Color();
        const n = howMany(r, (2 * REF) ** 2 * T.grassN * 1.5 * Q.grass / (2 * (REF + 14)) ** 2 * areaOf(c));
        for (let i = 0, tries = 0; c && i < n && tries < n * 4; tries++) {
          if ((tries & 127) === 127) yield;
          const x = c[0] + r() * (c[2] - c[0]), z = c[1] + r() * (c[3] - c[1]);
          if (fbm(x * 0.13, z * 0.13, seed + 41, 2) < 0.36 + r() * 0.16) continue;
          const h = heightAt(x, z); if (h < -0.02 || h > 6) continue;
          if (bareAt(x, z)) continue;
          colorAt(x, z, gc);
          const pick = g0[Math.floor(r() * g0.length)], col = gc.clone().lerp(pick, T.grassOwn ?? 0.24).multiplyScalar(0.9 + r() * 0.13);     // close to the ground they grow from
          push(t, st, 'grass', { x, z, y: h, rot: r() * 6.28, s: (1.0 + r() * 0.8) * (0.75 + 0.25 * T.grassH), sy: T.grassH * (0.75 + r() * 0.6), color: col }); i++;
        }
      }
      yield* finish(t, st);
    }
    ctx.dress = { big, small };
    ctx.dispose = () => {
      for (const m of ctx.nearMeshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
      ctx.waterMat.dispose(); ctx.poolMat?.dispose(); ctx.blobMat.dispose();
      for (const tex of Object.values(fallback)) tex.dispose();
    };
    return ctx;
  }
  // put a context on screen
  function showCtx(ctx, id) {
    tiles.activate(ctx, S.group);
    S.ctx = ctx; S.ctxId = id; S.poolMat = ctx.poolMat; ctx.blobMat.opacity = blobShade();
    for (const m of ctx.nearMeshes) add(m);
    trackWater(ctx.waterMat);
  }

  function atmosphere(T, pools) {
    if (pools.length && !E.soft) { S.pools = lightPools(pools, S.poolMat || null); add(own(S.pools)); if (!S.poolMat) S.trash.push(S.pools.material); }
    airborne(S.air = T);
    if (T.clouds > 0 && !E.soft) { S.clouds = cloudShadows(); own(S.clouds); S.trash.push(S.clouds.material); S.clouds.material.uniforms.uAmt.value = 0.34 * T.clouds; add(S.clouds); }
    uWind.value = T.wind ?? 1;
  }
  // what drifts in the air (again when the player changes how much of it there is)
  function airborne(T) {
    for (const o of [S.fx, S.fxNight]) if (o) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); S.trash = S.trash.filter(d => d !== o.geometry && d !== o.material); }
    S.fx = S.fxNight = null;
    if (T.fx && T.fxN) { S.fx = particles(T.fx, T.fxColor, T.fxN * E.fx); add(own(S.fx)); S.trash.push(S.fx.material); }
    // fireflies come out after dark wherever the clock runs (not over snow)
    if (T.tod && !T.snow && T.fx !== 'fireflies' && !E.soft) { S.fxNight = particles('fireflies', '#f4ffa0', 44 * E.fx); S.fxNight.material.uniforms.uGain.value = 0; add(own(S.fxNight)); S.trash.push(S.fxNight.material); }
  }

  // The detail layer wraps a camera-sized patch in world space. The paint and splat maps of the tiles under it keep
  // the tufts off paths and out of water without CPU scattering.
  function nearMeshes(spec, tilesU, meshes) {
    if (spec.simple) return;
    const T = spec.theme, surface = T.surf?.[0] || 'grass';
    const layer = (kind, count, opts) => {
      const mesh = nearLayer({ kind, count: Math.round(count * (kind === 'grass' ? E.grass : E.clutter)), seed: spec.seed + count, tiles: tilesU, uTime, uWind, ...opts });
      meshes.push(mesh);
    };
    if (T.grassN && /^(grass|meadow|moss)$/.test(surface)) {
      if (E.grass) layer('grass', 4250, { colors: T.grass, size: [0.5, 1.1], height: T.grassH, density: 0.66, wind: 0.8 });
      const flowers = T.litter.find(([k]) => k === 'flowers');
      if (flowers) layer('flowers', 320, { colors: flowers[2], size: [0.67, 1.2], density: 0.27, wind: 0.65 });
      else layer('leaves', 1100, { colors: T.fleck, size: [0.8, 1.8], own: 0.65, density: 0.45 });
    }
    layer('pebbles', 1120, { colors: T.cliffColor || T.ground, size: [0.65, 2.0], density: 0.57, dirt: [0.55, 1.1] });
  }

  // Zone layouts and their ground are deterministic. The streamer keeps a few zones' contexts and a bounded number
  // of tiles (scenery-tiles.js); the zone you walk toward gets its arrival tiles built in idle time.
  const prepared = new Set();
  function prepareTerrain(id, townData) {
    const key = groundKey() + ':' + id;
    if (!globalThis.requestIdleCallback || software || S.pending === key || prepared.has(key)) return;
    const current = live(), from = S.ctxId;
    S.pending = key;
    requestIdleCallback(deadline => {
      if (!current() || S.pending !== key) return;
      S.pending = null;
      if (deadline.timeRemaining() < 5) return;
      let ctx, at = [0, 0];
      if (id === 'town') { ctx = townCtx(townData, townData?.city || null); const g = (townData?.spots || []).find(s => s.kind === 'gate'); if (g) at = [g.x, g.z]; }
      else { ctx = fieldCtx(id); const e = ctx.extra.zone?.exits.find(x => x.to === from); if (e) at = [e.x, e.z]; }
      if (tiles.prepare(ctx, at[0], at[1]) >= 0) prepared.add(key);
    }, { timeout: 2000 });
  }

  // ------------------------------------------------------------ a zone field
  function fieldCtx(idOrZone) {
    const id = typeof idOrZone === 'string' ? idOrZone : idOrZone.id;
    return tiles.context(groundKey() + ':' + id + ':' + HALF_OVR, () => {
      const Zn = typeof idOrZone === 'string' ? buildZone(id) : idOrZone;
      const T = tuned(THEMES[Zn.theme] || THEMES.wood), half = HALF_OVR ? Math.max(Zn.half, HALF_OVR) : Zn.half, seed = hashStr(Zn.id) % 100000, r = rng(seed + 5);
      const keep = [...(Zn.keep || [])], city = Zn.cityLayout || null;
      for (const herd of Zn.herds || []) keep.push({ x: herd.x, z: herd.z, r: 4.5 });
      if (city) keep.push(...cityKeep(city));
      keep.push(...cityKeep({ boxes: Zn.boxes || [], blockers: Zn.blockers || [] }));      // buildings and solids: nothing grows in them
      const free = occupancy(keep);
      // crop fields (farm themes) and parking lots: painted, so they go where nothing else is (as many per m² as before)
      const rows = [], lots = [], k9 = Math.max(1, ((half - 12) / (REF - 12)) ** 2), k14 = Math.max(1, ((half - 10) / (REF - 10)) ** 2);
      if (T.rows) for (let i = 0, tries = 0; i < 9 * k9 && tries < 200 * k9; tries++) { const w = 12 + r() * 10, d = 9 + r() * 8, x = (r() * 2 - 1) * (half - 12), z = (r() * 2 - 1) * (half - 12); if (!free(x, z, Math.max(w, d) * 0.42)) continue; rows.push({ x, z, w, d, rot: r() < 0.5 ? 0 : Math.PI / 2, alt: r() < 0.4 ? '#8fb04a' : null }); free.add(x, z, 2); i++; }
      if (T.lot) for (let i = 0; i < 14 * k14; i++) { const l = { x: (r() * 2 - 1) * (half - 10), z: (r() * 2 - 1) * (half - 10), rot: r() < 0.5 ? 0 : Math.PI / 2, n: 4 + Math.floor(r() * 5) }; if (!Zn.water || [-1, 0, 1].every(k => Zn.water.depth(l.x + (l.rot ? 0 : k * l.n * 1.3), l.z + (l.rot ? k * l.n * 1.3 : 0)) < -4)) lots.push(l); }
      // reeds in clumps along the banks, lily pads on still water (not on ice, salt or slag)
      const banks = [], wet = Zn.water;
      if (wet && !T.frozen && !/salt|slag|mines|lots|mesa|shadow/.test(Zn.theme)) {
        const rb = rng(seed + 77), atBridge = (x, z) => wet.bridges.some(b => Math.hypot(b.x - x, b.z - z) < b.len / 2 + 4);
        const clump = (x, z, nx, nz) => { for (let k = 2 + Math.floor(rb() * 4); k > 0; k--) { const px = x + nx * (rb() * 1.2 - 0.1) - nz * (rb() - 0.5) * 3, pz = z + nz * (rb() * 1.2 - 0.1) + nx * (rb() - 0.5) * 3; if (!atBridge(px, pz) && Math.abs(wet.depth(px, pz) + 0.4) < 1) banks.push({ name: 'reeds', x: px, z: pz, rot: rb() * 6.28, s: 0.8 + rb() * 0.5 }); } };
        for (const rv of wet.rivers) for (let i = 1; i < rv.pts.length; i++) for (const e of [-1, 1]) { if (rb() > 0.3) continue; const [x, z, hw] = rv.pts[i], [ax, az] = rv.pts[i - 1], l = Math.hypot(x - ax, z - az) || 1, nx = -(z - az) / l * e, nz = (x - ax) / l * e; if (Math.max(Math.abs(x), Math.abs(z)) < half) clump(x + nx * hw, z + nz * hw, nx, nz); }
        for (const l of wet.lakes) {
          for (let i = 0; i < l.r * 1.2; i++) { const a = rb() * 6.28, R = lakeRadius(l, a); clump(l.x + Math.cos(a) * R, l.z + Math.sin(a) * R, Math.cos(a), Math.sin(a)); }
          for (let i = 0; i < l.r * 0.6; i++) { const a = rb() * 6.28, R = lakeRadius(l, a) - 2 - rb() * 5; banks.push({ name: 'lilypad', x: l.x + Math.cos(a) * R, z: l.z + Math.sin(a) * R, rot: rb() * 6.28, s: 0.8 + rb() * 0.6, y: WATER_Y + 0.02 }); }
        }
      }
      const spec = { half, theme: T, seed, roads: Zn.roads, ponds: Zn.ponds, bays: Zn.bays, water: Zn.water && { rivers: Zn.water.rivers, lakes: Zn.water.lakes }, plaza: { x: 0, z: 0, r: PLAZA_R }, camps: Zn.camps.map(c => [c.x, c.z]), twoRocks: Zn.twoRocks, rows, lots,
        sea: Zn.coasts.some(Boolean), coasts: Zn.coasts, border: T.border, patches: [], relief: T.relief, flat: Zn.landmarks.map(l => ({ x: l.x, z: l.z, r: 5 })),
        knolls: Zn.decor.filter(d => d.type === 'rock').map(d => ({ x: d.x, z: d.z, r: 1.1 * d.s + 1.8, h: 0.34 * d.s })) };
      spec.bare = [];
      for (const l of Zn.landmarks) { spec.patches.push({ x: l.x, z: l.z, r: 8, color: T.path, a: 0.5 }); spec.bare.push({ x: l.x, z: l.z, r: 4.6 }); }
      if (city) cityPaint(spec, T, city);
      spec.size = q().paint; spec.cells = q().cells; spec.simple = E.soft;
      // props: the zone's own, the trodden-earth plaza's ring of stones, dungeon doors, what stands by each exit
      const props = [...Zn.props, ...banks];
      const plazaKind = Zn.city ? T.plaza : (T.hubPlaza || 'dirt');
      if (plazaKind === 'dirt' && Zn.city) for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2 + 0.1; props.push({ name: k % 2 ? 'rock_s' : 'pebbles', x: Math.cos(a) * (PLAZA_R + 0.2), z: Math.sin(a) * (PLAZA_R + 0.2), rot: a * 3, s: k % 2 ? 0.5 + (k % 3) * 0.12 : 1 }); }      // a ring of stones marks a trodden-earth plaza
      props.push(...Zn.landmarks.filter(l => l.model === 'dun_entrance' || l.model === 'crypt').map(l => ({ name: l.model, x: l.x, z: l.z, rot: l.rot, s: l.s })));
      for (const e of Zn.exits) {
        if (e.to === 'town') continue;                       // the Brindlemarket gate is a landmark
        const [ox, oz] = e.out || [0, 1], rot = Math.atan2(ox, oz), sx = -oz, sz = ox;
        if (e.kind === 'ferry') props.push({ name: 'crates', x: e.x + sx * 3.2, z: e.z + sz * 3.2, rot: rot + 0.4, s: 1 });
        else if (e.kind === 'rail lift') { props.push({ name: 'mine_frame', x: e.x + ox * 4.5, z: e.z + oz * 4.5, rot: rot + Math.PI, s: 1.15 }); for (let k = -1; k < 2; k++) props.push({ name: 'rail', x: e.x + ox * (k * 2 + 0.5), z: e.z + oz * (k * 2 + 0.5), rot, s: 1 }); props.push({ name: 'minecart', x: e.x - ox * 2.4 + sx * 0.05, z: e.z - oz * 2.4 + sz * 0.05, rot, s: 1 }); }
        else props.push({ name: 'gate_arch', x: e.x + ox * 1.6, z: e.z + oz * 1.6, rot, s: 1 });
        props.push({ name: 'signpost', x: e.x - ox * 1.5 - sx * 3.1, z: e.z - oz * 1.5 - sz * 3.1, rot: rot + 0.6, s: 1 });
      }
      const vital = occupancy([...Zn.npcs.map(n => ({ x: n.x, z: n.z, r: 1.2 })), ...Zn.exits.map(e => ({ x: e.x, z: e.z, r: 2.2 })), ...Zn.dungeons.map(d => ({ x: d.x, z: d.z, r: 2.4 })), ...Zn.nodes.map(n => ({ x: n.x, z: n.z, r: 0.9 })),
        ...Zn.camps.flatMap(c => c.members.map(m => ({ x: m.x, z: m.z, r: 1.4 })))]);
      const roads = [...(T.road !== 'dirt' ? Zn.roads.map(rd => ({ kind: T.road, pts: rd.pts, w: rd.w - 0.5 })) : []), ...(city ? cityPave(city, T) : [])];
      return makeCtx({ T, spec, seed, free, vital, who: () => whoIn(Zn), decor: Zn.decor, props, roads, extra: { zone: Zn } });
    });
  }
  function field(Zn, planning = false) {
    const ctx = fieldCtx(Zn);
    if (planning) return ctx;
    const { T, spec } = ctx, seed = spec.seed;
    setLook(T, true); S.clock = T.tod ? null : -1; S.exits = Zn.exits;
    S.remake = () => fieldCtx(Zn); showCtx(ctx, Zn.id);
    // paving: the plaza (the roads are paved tile by tile)
    const plazaKind = Zn.city ? T.plaza : (T.hubPlaza || 'dirt');          // a capital is paved; a wayside hub is trodden earth
    if (plazaKind !== 'dirt') add(own(paveDisc(plazaKind, 0, 0, PLAZA_R - 0.3, { seed, feather: 0.6, tint: T.paveTint || [1, 1, 1] })));
    const city = Zn.cityLayout || null;
    if (city) for (const m of citySquares(city, T)) add(own(m));
    // landmarks (single models) and the exits
    const pools = [];
    for (const l of Zn.landmarks) { if (l.model === 'dun_entrance' || l.model === 'crypt') continue; put(landmarkModel(l, Zn.landmarks), l.x, l.z, l.rot, l.s, 0); if (/capital|store|warehouse|house/.test(l.model)) pools.push({ x: l.x, z: l.z, r: /house/.test(l.model) ? 6 : 9, color: l.model.includes('mosskin') ? '#70ffb0' : l.model.includes('glimmer') ? '#70e8ff' : l.model.includes('tusk') ? '#ff9040' : '#ffc070' }); }
    for (const e of Zn.exits) {
      if (e.to !== 'town' && e.kind === 'ferry') { const [ox, oz] = e.out || [0, 1]; put('bld_ferry_dock', e.x + ox * 4.2, e.z + oz * 4.2, Math.atan2(ox, oz), 1, -0.4); pools.push({ x: e.x + ox * 6, z: e.z + oz * 6, r: 6, color: '#70e8ff' }); }
    }
    if (city) pools.push(...cityPools(city));
    // the Two Rocks
    let otherRock = null;
    if (Zn.twoRocks) {
      const t = Zn.twoRocks;
      put('rock_a', t.rock[0], t.rock[1], Math.PI / 2, 2.1);
      otherRock = put('rock_b', t.otherRock[0], t.otherRock[1], -Math.PI / 2, 2.0);
      const dent = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.5, 24), new THREE.MeshStandardMaterial({ color: '#3a2e20', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }));
      dent.rotation.x = -Math.PI / 2; dent.position.set(t.otherRock[0], 0.04, t.otherRock[1]); dent.receiveShadow = true; add(own(dent)); S.trash.push(dent.material);
    }
    const spans = buildBridges(Zn.water?.bridges, T, { simple: E.soft });
    if (spans) { add(spans); if (E.soft) own(spans.children[0]); }      // the soft box is this field's own; the kit pieces are shared
    atmosphere(T, pools);
    return { otherRock, heightAt: ctx.heightAt };
  }

  // ------------------------------------------------------------ cities (js/city.js buildCity): ground under D's buildings
  // A city object paints and paves its streets and squares, keeps its plots, civic buildings, walls and boxes clear of
  // trees and plants, dips its river, and lights its lamps' pools. The buildings themselves are placed by main.js.
  const cityHalf = c => Array.isArray(c.half) ? c.half : [c.half ?? c.r ?? CAPITAL_R, c.half ?? c.r ?? CAPITAL_R];
  function cityKeep(c) {
    const keep = [];
    const box = (x, z, hw, hd, rot = 0, pad = 0.6) => { const cs = Math.cos(rot), sn = Math.sin(rot), n = Math.max(1, Math.ceil(Math.max(hw, hd) * 2 / 3)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const lx = (i / n * 2 - 1) * hw, lz = (j / n * 2 - 1) * hd; keep.push({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs, r: Math.min(hw, hd, 1.6) + pad }); } };
    for (const p of c.plots || []) box(p.x, p.z, p.w / 2, p.d / 2, p.rot || 0, 0.8);
    for (const v of c.civic || []) if (v.w) box(v.x, v.z, v.w / 2, (v.d || v.w) / 2, v.rot || 0, 0.8); else keep.push({ x: v.x, z: v.z, r: 3 });
    for (const b of c.boxes || []) box(b.x, b.z, b.hw, b.hd, b.rot || 0, 0.4);
    for (const b of c.blockers || []) keep.push({ x: b.x, z: b.z, r: b.r + 0.4 });
    for (const st of c.streets || []) { const w = (st.w || 6) / 2 + 0.6; for (let i = 1; i < st.pts.length; i++) { const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2.5)); for (let k = 0; k <= n; k++) keep.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, r: w }); } }
    for (const s of c.squares || []) if (s.r) keep.push({ x: s.x, z: s.z, r: s.r + 1 }); else box(s.x, s.z, s.hw, s.hd, s.rot || 0, 0.6);
    for (const wl of c.walls || []) { const L = Math.hypot(wl.x1 - wl.x0, wl.z1 - wl.z0), n = Math.max(1, Math.ceil(L / 2.5)); for (let k = 0; k <= n; k++) keep.push({ x: wl.x0 + (wl.x1 - wl.x0) * k / n, z: wl.z0 + (wl.z1 - wl.z0) * k / n, r: 1.6 }); }
    return keep;
  }
  function cityPaint(spec, T, c) {
    spec.roads = [...(spec.roads || []), ...(c.streets || []).map(st => ({ kind: st.kind === 'lane' ? 'path' : 'road', w: st.w || 6, pts: st.pts }))];
    spec.rects ||= [];
    for (const p of c.plots || []) spec.rects.push({ x: p.x, z: p.z, w: p.w + 1.2, d: p.d + 1.2, rot: -(p.rot || 0), color: T.path, a: 0.55 });
    for (const v of c.civic || []) if (v.w) spec.rects.push({ x: v.x, z: v.z, w: v.w + 1.2, d: (v.d || v.w) + 1.2, rot: -(v.rot || 0), color: T.path, a: 0.55 });
    for (const s of c.squares || []) if (s.r) spec.patches.push({ x: s.x, z: s.z, r: s.r * 1.15, color: T.path, a: 0.9 }); else spec.rects.push({ x: s.x, z: s.z, w: s.hw * 2 + 1.5, d: s.hd * 2 + 1.5, rot: -(s.rot || 0), color: T.path, a: 0.9 });
    spec.waters = (c.water || []).map(w => ({ x: w.x, z: w.z, hw: w.hw, hd: w.hd, rot: w.rot || 0 }));
    spec.flat = [...(spec.flat || []), ...(c.districts || []).map(d => ({ x: d.x, z: d.z, r: d.r }))];
  }
  function cityPave(c, T) {
    const kindOf = st => st.kind === 'quay' ? 'plank' : st.kind === 'lane' ? 'pave' : (T.plaza && T.plaza !== 'dirt' ? T.plaza : 'cobble');
    return (c.streets || []).filter(st => st.pts?.length > 1).map(st => ({ kind: kindOf(st), pts: st.pts, w: Math.max(1.5, (st.w || 6) - 0.8) }));
  }
  function citySquares(c, T) {
    const kind = T.plaza && T.plaza !== 'dirt' ? T.plaza : 'cobble';
    return (c.squares || []).map((s, i) => s.r ? paveDisc(kind, s.x, s.z, s.r, { seed: 3 + i, feather: 0.8, y: 0.018 }) : paveRect(kind, s.x, s.z, s.hw * 2, s.hd * 2, { rot: s.rot || 0, feather: 0.9, y: 0.018 }));
  }
  const cityPools = c => (c.lamps || []).map(([x, z]) => ({ x, z, r: GLOW_OF.lamp_post[1] * 0.72, color: GLOW_OF.lamp_post[0] }));

  // ------------------------------------------------------------ Brindlemarket
  // Old layout (game.js TOWN, half 34) unless a city is given: env.town(TOWN, buildCity('brindlemarket')), or
  // TOWN.city set to one. With a city the town is the city's size and its streets, squares, plots and river.
  function townCtx(TOWN, city) {
    return tiles.context(groundKey() + ':town' + (city ? ':' + (city.id || 'city') : ''), () => city ? cityTownCtx(TOWN, city) : oldTownCtx(TOWN));
  }
  // Outside the walls: a ring of countryside (CITY_RING m of farmland, copses and hedgerow trees) before the
  // wooded hills of the border begin; the river runs on out of the map, and a dirt road leaves every gate.
  const CITY_RING = 72;
  function cityTownCtx(TOWN, c) {
    const T = tuned(TOWN_THEME), seed = 4711, [hx, hz] = cityHalf(c), r = rng(seed + 5);
    const HX = hx + CITY_RING, HZ = hz + CITY_RING, EX = HX + PAD, EZ = HZ + PAD;
    const keep = cityKeep(c), free = occupancy(keep);
    const inCity = (x, z, m = 0) => Math.abs(x) < hx + m && Math.abs(z) < hz + m;
    const spec = { half: [HX, HZ], theme: { ...T, rows: ['#c8a84a', '#8a6a3c'] }, seed, roads: [], ponds: [], bays: [], plaza: null, camps: [], rows: [], border: 'hills', relief: { amp: 0.7 }, flat: [], patches: [], rects: [] };
    cityPaint(spec, T, c);
    // the river leaves the map at both ends (a box that stops at the town edge would end in a cliff of grass)
    for (const w of spec.waters) if (!w.rot && (Math.abs(w.z) + w.hd >= hz - 1)) { const z0 = Math.max(w.z - w.hd, -hz) <= -hz + 1 ? -EZ - 10 : w.z - w.hd, z1 = Math.min(w.z + w.hd, hz) >= hz - 1 ? EZ + 10 : w.z + w.hd; w.z = (z0 + z1) / 2; w.hd = (z1 - z0) / 2; }
    const wet = (x, z, m) => spec.waters.some(w => { const dx = x - w.x, dz = z - w.z, cs = Math.cos(w.rot || 0), sn = Math.sin(w.rot || 0); return Math.abs(cs * dx - sn * dz) < w.hw + m && Math.abs(sn * dx + cs * dz) < w.hd + m; });
    // a dirt road out of every gate, straight to the edge of the map (cuts a pass through the hills)
    for (const g of c.gates || []) {
      const [ox, oz] = Math.abs(g.z) >= hz - 6 ? [0, Math.sign(g.z)] : [Math.sign(g.x) || 1, 0];
      const pts = [[g.x, g.z], ox ? [ox * (EX + 20), g.z] : [g.x, oz * (EZ + 20)]];
      spec.roads.push({ kind: 'road', w: 4, pts });
      for (let k = 0; k <= 40; k++) keep.push({ x: pts[0][0] + (pts[1][0] - pts[0][0]) * k / 40, z: pts[0][1] + (pts[1][1] - pts[0][1]) * k / 40, r: 3.4 });
    }
    // farmland in the ring: striped crop fields between the walls and the hills
    const ringFree = occupancy(keep);
    for (let i = 0, tries = 0; i < 34 && tries < 900; tries++) {
      const w = 14 + r() * 12, d = 10 + r() * 10, x = (r() * 2 - 1) * (HX - 10), z = (r() * 2 - 1) * (HZ - 10), rad = Math.max(w, d) * 0.6;
      if (inCity(x, z, rad + 6) || wet(x, z, rad + 4) || !ringFree(x, z, rad)) continue;
      spec.rows.push({ x, z, w, d, rot: r() < 0.5 ? 0 : Math.PI / 2, alt: r() < 0.4 ? '#8fb04a' : null }); ringFree.add(x, z, rad + 2); free.add(x, z, rad); i++;
    }
    spec.size = q().paint; spec.cells = q().cells; spec.simple = E.soft;
    return makeCtx({ T: { ...T, treeN: 40, trees: [['tree_oak', 4], ['tree_birch', 2]] }, spec, seed, free, vital: null, who: () => whoIn(null), decor: [], props: [], roads: cityPave(c, T),
      wild: (x, z) => !inCity(x, z, 4) && !wet(x, z, 3), extra: { city: c } });
  }
  function oldTownCtx(TOWN) {
    const T = tuned(TOWN_THEME), half = 34, seed = 4711, r = rng(seed);
    const keep = [];
    for (const s of TOWN.spots) keep.push({ x: s.x, z: s.z, r: Math.max(s.r, 1.6) + 0.6 });
    for (const [hx, hz] of TOWN.houses) keep.push({ x: hx, z: hz, r: 5.4 });
    for (const b of TOWN_SCENERY.blockers) keep.push({ x: b.x, z: b.z, r: b.r + 0.4 });
    for (const st of TOWN_STREETS) for (let x = -st.w / 2; x <= st.w / 2; x += 2.5) for (let z = -st.d / 2; z <= st.d / 2; z += 2.5) keep.push({ x: st.x + x, z: st.z + z, r: 1.9 });
    const free = occupancy(keep);
    const dock = TOWN_SCENERY.dock, river = TOWN_SCENERY.river;
    const roads = [{ kind: 'road', w: 4, pts: [[0, 21], [0, 34.5]] }, { kind: 'road', w: 4, pts: [[0, 34.5], [0, 34.5 + 60]] }, { kind: 'path', w: 2.4, pts: [[24, 4], [29, 8], [dock.x - 1, dock.z]] }];
    const rows = [{ x: -52, z: -18, w: 20, d: 16, rot: 0 }, { x: -50, z: 8, w: 16, d: 20, rot: Math.PI / 2, alt: '#8fb04a' }, { x: -20, z: -54, w: 22, d: 14, rot: 0 }, { x: 22, z: -56, w: 18, d: 14, rot: Math.PI / 2, alt: '#8fb04a' }];
    const TT = { ...T, rows: ['#c8a84a', '#8a6a3c'] };
    const spec = { half, theme: TT, seed, roads, ponds: [], bays: [], plaza: null, camps: [], rows, border: 'forest', river, relief: { amp: 0.7 }, flat: [{ x: 0, z: 2, r: 15 }, { x: 0, z: -14, r: 10 }, { x: 0, z: 20, r: 8 }, { x: -20, z: 2, r: 9 }, { x: 20, z: 2, r: 9 }],
      rects: TOWN_STREETS.map(st => ({ x: st.x, z: st.z, w: st.w + 1.5, d: st.d + 1.5, color: T.path, a: 0.9 })),
      patches: [{ x: 0, z: 2, r: 13, color: T.path, a: 0.9 }] };
    for (let z = -70; z <= 70; z += 5) { spec.patches.push({ x: river.x0 - 1.5, z, r: 5, color: T.shore, a: 0.8 }); spec.patches.push({ x: (river.x0 + river.x1) / 2, z, r: 8, color: T.water[1], a: 0.9 }); spec.patches.push({ x: river.x1 + 1.5, z, r: 5, color: T.shore, a: 0.8 }); }
    for (const s of TOWN.spots) if (s.r > 1) spec.patches.push({ x: s.x, z: s.z, r: s.r + 2.5, color: T.path, a: 0.55 });
    spec.size = q().paint; spec.cells = q().cells; spec.simple = E.soft;
    const heightAt = makeHeight(spec);
    // dressing from zone.js, the mill on the hill, garden edges
    const props = TOWN_SCENERY.props.map(p => ({ ...p }));
    props.push({ name: 'windmill', x: -50, z: -42, rot: 0.6, s: 1.2, y: heightAt(-50, -42) - 0.3 });      // a mill on the hill behind the town
    // low walls and hedges round the town (low on the camera's side, taller hedges at the back)
    const edge = (x, z, rot, name = 'fence_stone', s = 1) => { if (free(x, z, 0.8)) props.push({ name, x, z, rot, s }); };
    for (let x = -31; x <= 31; x += 2) { if (Math.abs(x) > 7.6) edge(x, 27.6, 0); edge(x, -27.6, 0, 'hedge', 1.5); }
    for (let z = -27; z <= 27; z += 2) { if (Math.abs(z - dock.z) > 3) edge(31.6, z, Math.PI / 2); edge(-31.6, z, Math.PI / 2, 'hedge', 1.5); }
    // trees and flower beds inside the walls, where nobody walks
    const inTown = [[-27, -12], [-27, 0], [-14, -22], [14, -22], [27, -12], [-27, 20], [27, 20], [-9, -24], [9, -24], [-16, 22], [16, 22], [-28, 8], [-13, 5], [14, 13]];
    for (const [x, z] of inTown) if (free(x, z, 1.2)) { props.push({ name: r.pick(['tree_oak', 'tree_birch', 'tree_oak']), x, z, rot: r() * 6.28, s: 0.85 + r() * 0.3 }); free.add(x, z, 1.4); }
    for (const s of TOWN.spots) if (s.r > 3) for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = s.r - 0.9 + r() * 0.6, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (z > s.z + 1.5 || Math.abs(x) < 8.5) continue; props.push({ name: r.pick(['bush_flower', 'bush', 'barrel', 'bush_flower']), x, z, rot: r() * 6.28, s: 0.8 + r() * 0.4 }); }
    for (const [hx, hz] of TOWN.houses) for (const sx of [-1, 1]) props.push({ name: 'bush_flower', x: hx + sx * 4.6, z: hz + (hz > 0 ? -3.4 : 3.4), rot: r() * 6, s: 0.9 });
    return makeCtx({ T, spec, seed, free, vital: null, decor: [], props, roads: [], inner: [31, 27], extraTrees: false, extra: { town: TOWN } });
  }
  const TOWN_STREETS = [{ x: 0, z: 0.5, w: 15, d: 46 }, { x: 0, z: 2, w: 56, d: 10 }];
  function town(TOWN, city = null) {
    city ||= TOWN.city || null;
    const ctx = townCtx(TOWN, city), T = ctx.T;
    setLook(T, true); S.clock = null; S.exits = null;
    S.remake = () => townCtx(TOWN, city); showCtx(ctx, 'town');
    const pools = [];
    if (city) {
      for (const m of citySquares(city, T)) add(own(m));
      pools.push(...cityPools(city));
    } else {
      for (const st of TOWN_STREETS) add(own(paveRect('cobble', st.x, st.z, st.w, st.d, { feather: 1.0, tint: [0.96, 0.95, 0.94] })));
      add(own(paveDisc('cobble', 0, 2, 10.5, { y: 0.018, tint: [1.08, 1.03, 0.95], seed: 3 })));
      add(own(paveDisc('pave', 4.2, 3.6, 2.8, { y: 0.024, feather: 0.5, seed: 5 })));
      const dock = TOWN_SCENERY.dock;
      put('bld_ferry_dock', dock.x + 3.2, dock.z, dock.rot, 1, -0.4);
      for (const s of TOWN.spots) if (s.r > 3) pools.push({ x: s.door[0], z: s.door[1], r: 6, color: '#ffc070' });
      for (const [hx, hz] of TOWN.houses) pools.push({ x: hx, z: hz + (hz > 0 ? -4 : 4), r: 5, color: '#ffc070' });
    }
    atmosphere(T, pools);
    return { heightAt: ctx.heightAt };
  }

  // ------------------------------------------------------------ a dungeon instance
  function dungeon(floor, dungeonId) {
    const T = DUNGEON_THEMES[dungeonId] || DUNGEON_THEMES.default, r = rng((floor.seed || 1) * 13 + 5);
    setLook({ ...T, sky: T.bg, sun: T.key, sunEl: 58, tod: 0, night: 1, clouds: 0 }, true); S.clock = -1;
    const has = (x, z) => floor.tiles.has(x + ',' + z);
    const tiles = [...floor.tiles].map(k => k.split(',').map(Number));
    const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const fTint = C(T.floor), wTint = C(T.wall), rockC = C(T.rock).multiplyScalar(3.0);
    const vary = (base, a = 0.1) => base.clone().multiplyScalar(1 - a + r() * a * 2);
    // floor
    const fl = tiles.map(([x, z]) => ({ x: x * TILE + TILE / 2, z: z * TILE + TILE / 2, rot: Math.floor(r() * 4) * Math.PI / 2, color: vary(fTint, 0.07) }));
    const here = live();
    // all of a kit piece's parts, each in the material its file asks for (a glow casts no shadow)
    const kit = (name, items, opts = {}, mat = p => p.material) => loadKit(name).then(parts => { if (here()) for (const p of parts) add(scatter(name, items, { chunk: 40, ...opts, ...(p.glow ? { cast: false } : {}), geometry: p.geometry, material: mat(p) })); });
    kit('dun_floor', fl, { cast: false });
    // walls: full height on the far sides, a kerb on the two sides nearest the camera
    const tall = [], low = [], torches = [];
    for (const w of floor.walls) {
      const cx = w.x * TILE + TILE / 2, cz = w.z * TILE + TILE / 2, [dx, dz] = DIRS[w.d], front = dx > 0 || dz > 0;
      (front ? low : tall).push({ x: cx + dx * TILE / 2, z: cz + dz * TILE / 2, rot: dx ? Math.PI / 2 : 0, color: vary(wTint, 0.06) });
      if (w.torch && !front) torches.push({ x: cx + dx * (TILE / 2 - 0.62), z: cz + dz * (TILE / 2 - 0.62), rot: dx ? Math.PI / 2 : 0, lx: cx + dx * 0.9, lz: cz + dz * 0.9 });
    }
    kit('dun_wall', tall);
    add(scatter('d_wall_low', low, { chunk: 40 }));
    // the rock the dungeon is cut from: solid to the back, a low ledge to the front, then the dark
    rockC.multiplyScalar(1 / 3);
    const rockT = [], rockL = [], seen = new Set();
    const nearFloor = (X, Z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (has(X + a, Z + b)) return true; return false; };
    for (const [x, z] of tiles) for (let ix = -2; ix <= 2; ix++) for (let iz = -2; iz <= 2; iz++) {
      const X = x + ix, Z = z + iz, k = X + ',' + Z;
      if (seen.has(k) || has(X, Z)) continue; seen.add(k);
      const frontOf = has(X - 1, Z) || has(X, Z - 1) || has(X - 1, Z - 1);
      // one dark tone, fading into the void a tile further out
      (frontOf ? rockL : rockT).push({ x: X * TILE + TILE / 2, z: Z * TILE + TILE / 2, color: vary(rockC, 0.035).multiplyScalar(nearFloor(X, Z) ? 0.5 : 0.22) });
    }
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const boxT = new THREE.BoxGeometry(TILE, 3.14, TILE).translate(0, 1.57, 0), boxL = new THREE.BoxGeometry(TILE, 0.74, TILE).translate(0, 0.37, 0);
    S.trash.push(boxT, boxL, rockMat);
    add(scatter('rock', rockT, { geometry: boxT, material: rockMat, cast: false, chunk: 60 }));
    add(scatter('rock', rockL, { geometry: boxL, material: rockMat, cast: false, chunk: 60 }));
    // pillars in the far corners, props along the far walls, doors where a corridor enters a room: all laid out by
    // zone.js dressFloor (the rules need to know what is solid), drawn here
    const props = (floor.props || []).map(p => ({ ...p })), pillars = (floor.pillars || []).map(p => ({ x: p.x, z: p.z, color: vary(wTint, 0.05) }));
    const doors = (floor.doors || []).map(d => ({ x: d.x, z: d.z, rot: d.rot, color: vary(wTint, 0.04) }));
    kit('dun_door', doors, { chunk: 60 });
    // what lies about on the floor: stains, cracks, spills (flat decals) and small litter you walk over
    const busy = [[floor.start[0], floor.start[1], 2.5], [floor.stairs[0], floor.stairs[1], 3], ...floor.chests.map(c => [c.x, c.z, 1.2])];
    const clear = (x, z, rad) => !busy.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br + rad);
    const decals = new Map(), dk = T.decals || DUN_DECALS, dtint = C(T.decalTint || '#ffffff');
    for (const [x, z] of tiles) {
      const inRoom = floor.rooms.some(rm => x >= rm.x && x < rm.x + rm.w && z >= rm.z && z < rm.z + rm.h), n = (inRoom ? 1 : 0) + (r() < 0.75 ? 1 : 0) + (r() < 0.3 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const kind = pickW(r, dk), px = x * TILE + 0.5 + r() * (TILE - 1), pz = z * TILE + 0.5 + r() * (TILE - 1), big = kind === 'crack' ? 1.5 + r() * 1.6 : 0.9 + r() * 1.5;
        let a2 = decals.get(kind); if (!a2) decals.set(kind, a2 = []);
        a2.push({ x: px, z: pz, y: 0.012 + a2.length % 7 * 0.0012, rot: r() * 6.28, s: big, color: kind === 'spill' || kind === 'frost' ? vary(C(T.spill || '#e8dcc0'), 0.1) : vary(dtint, 0.12) });
      }
      if (inRoom && r() < 0.34) { const px = x * TILE + 0.6 + r() * (TILE - 1.2), pz = z * TILE + 0.6 + r() * (TILE - 1.2); if (clear(px, pz, 0.6)) props.push({ name: pickW(r, T.litter || DUN_LITTER), x: px, z: pz, rot: r() * 6.28, s: 0.55 + r() * 0.35 }); }
    }
    for (const [kind, items] of decals) add(scatter('decal:' + kind, items, { geometry: decalGeo(kind), material: decalMat(), cast: false, chunk: 60 }));
    kit('dun_pillar', pillars, { chunk: 60 });
    // boss room: braziers by the far wall
    const last = floor.rooms[floor.rooms.length - 1];
    if (last) for (const sx of [-1, 1]) { const x = last.cx + sx * (last.w * TILE / 2 - 1.6), z = last.cz - (last.h * TILE / 2 - 1.4); if (has(Math.floor(x / TILE), Math.floor(z / TILE))) { props.push({ name: 'd_brazier', x, z, rot: 0, s: 1.1 }); torches.push({ x, z, lx: x, lz: z + 0.6, brazier: true }); } }
    const bins = new Map(), pools = [];
    for (const p of props) { let a = bins.get(p.name); if (!a) bins.set(p.name, a = []); a.push(p); const g = GLOW_OF[p.name]; if (g) pools.push({ x: p.x, z: p.z, r: g[1] * 0.8, color: g[0] }); }
    for (const [name, items] of bins) add(scatter(name, items, { chunk: 60, cast: !/^(pebbles|bones|mushrooms|glowshrooms|d_roots|snow_drift)$/.test(name) }));
    // torches: the model, a soft halo, a pool of light on the floor, and real lights for the ones near the hero
    kit('dun_torch', torches.filter(t => !t.brazier), { cast: false, chunk: 60 }, p => p.glow ? torchGlow(p.src, T.torch) : p.material);
    for (const t of torches) pools.push({ x: t.lx, z: t.lz, r: 5.2, color: T.torch });
    pools.push({ x: floor.start[0], z: floor.start[1], r: 2.2, color: '#4fb8c0' });
    S.torches = torches.map(t => ({ ...t, seed: r() * 100 }));
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(T.torch, 0, 15, 1.5); l.position.set(0, -50, 0); add(l); S.torchLights.push(l); }
    S.torchBase = T.torchI;
    const hl = new THREE.PointLight(T.hero[0], T.hero[1], 15, 1.2); hl.name = 'herolight'; add(hl);
    const pl = new THREE.PointLight(0x9fe8e0, 1.2, 5, 1.8); pl.position.set(floor.start[0], 2, floor.start[1]); add(pl);
    // halos
    const halo = new THREE.SpriteMaterial({ map: haloTex(), color: T.torch, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 });
    S.trash.push(halo);
    for (const t of torches) { const s = new THREE.Sprite(halo); s.position.set(t.x, t.brazier ? 1.9 : 2.55, t.z); s.scale.setScalar(t.brazier ? 3.4 : 2.6); s.renderOrder = 5; add(s); }
    atmosphere({ ...T, clouds: 0, wind: 0.3 }, pools);
    if (S.pools) S.pools.material.opacity = 0.34;
    return {};
  }
  // floor decals: one small atlas (stain, crack, spill, puddle, scorch, moss, frost, straw), one flat quad per kind
  const DECAL_KINDS = ['stain', 'crack', 'spill', 'puddle', 'scorch', 'moss', 'frost', 'straw'];
  const DUN_DECALS = [['stain', 4], ['crack', 4], ['spill', 1], ['puddle', 1], ['straw', 1]], DUN_LITTER = [['pebbles', 3], ['d_rubble', 1], ['bones', 1]];
  let _decalMat = null; const _decalGeo = new Map();
  function decalMat() {
    if (_decalMat) return _decalMat;
    const N = 4, CS = 256, c = document.createElement('canvas'); c.width = CS * N; c.height = CS * 2;
    const g = c.getContext('2d'), rr = rng(909);
    DECAL_KINDS.forEach((kind, i) => {
      g.save(); g.translate((i % N) * CS + CS / 2, Math.floor(i / N) * CS + CS / 2);
      const blot = (n, rad, col, a, spread) => { for (let k = 0; k < n; k++) { const ang = rr() * 6.28, d = rr() * spread, x = Math.cos(ang) * d, y = Math.sin(ang) * d, q = rad * (0.4 + rr() * 0.8), gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(0.7, col.replace('A', a * 0.6)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2); } };
      if (kind === 'stain') blot(22, 64, 'rgba(24,16,12,A)', 0.17, 60);
      else if (kind === 'puddle') { blot(12, 60, 'rgba(14,26,34,A)', 0.26, 44); blot(5, 26, 'rgba(190,220,235,A)', 0.16, 34); }
      else if (kind === 'scorch') { blot(16, 62, 'rgba(8,5,4,A)', 0.3, 50); blot(4, 22, 'rgba(120,50,20,A)', 0.2, 20); }
      else if (kind === 'moss') blot(34, 30, 'rgba(60,110,50,A)', 0.4, 78);
      else if (kind === 'spill' || kind === 'frost') { blot(18, 44, 'rgba(255,255,255,A)', kind === 'frost' ? 0.3 : 0.42, 50); for (let k = 0; k < 90; k++) { const ang = rr() * 6.28, d = 30 + rr() * 80; g.fillStyle = 'rgba(255,255,255,' + (0.25 + rr() * 0.4) + ')'; g.fillRect(Math.cos(ang) * d, Math.sin(ang) * d, 1.5 + rr() * 3, 1.5 + rr() * 3); } }
      else if (kind === 'straw') { g.lineCap = 'round'; for (let k = 0; k < 70; k++) { const ang = rr() * 6.28, d = rr() * 80, x = Math.cos(ang) * d, y = Math.sin(ang) * d, a2 = rr() * 3.14, l = 10 + rr() * 22; g.strokeStyle = 'rgba(' + (200 + rr() * 40 | 0) + ',' + (170 + rr() * 30 | 0) + ',90,' + (0.5 + rr() * 0.4) + ')'; g.lineWidth = 1.5 + rr() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a2) * l, y + Math.sin(a2) * l); g.stroke(); } }
      else {                                               // crack: a branching dark line with a lighter lip
        const walk = (x, y, ang, len, w) => { for (const [dx2, col] of [[1.5, 'rgba(255,255,255,0.12)'], [0, 'rgba(8,6,8,0.8)']]) { let px = x + dx2, py = y + dx2, a3 = ang; g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); g.moveTo(px, py); const sd = rng(Math.floor(x * 7 + y * 13 + len)); for (let k = 0; k < len; k++) { a3 += (sd() - 0.5) * 1.1; px += Math.cos(a3) * 12; py += Math.sin(a3) * 12; g.lineTo(px, py); } g.stroke(); } };
        const a0 = rr() * 6.28; walk(-Math.cos(a0) * 90, -Math.sin(a0) * 90, a0, 15, 2.6); walk(-10, 6, a0 + 1.2, 7, 1.8); walk(20, -12, a0 - 1.0, 6, 1.5);
      }
      g.restore();
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    _decalMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    return _decalMat;
  }
  function decalGeo(kind) {
    if (_decalGeo.has(kind)) return _decalGeo.get(kind);
    const i = Math.max(0, DECAL_KINDS.indexOf(kind)), g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), uv = g.attributes.uv, pad = 0.004;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 4) + pad + uv.getX(k) * (1 - 2 * pad)) / 4, 1 - (Math.floor(i / 4) + pad + (1 - uv.getY(k)) * (1 - 2 * pad)) / 2);
    _decalGeo.set(kind, g);
    return g;
  }
  const torchMats = new Map();
  function torchGlow(src, color) { const k = src.name + color; if (!torchMats.has(k)) { const m = src.clone(); m.emissiveIntensity = src.userData.base ?? src.emissiveIntensity; m.emissive = C(color); if (/warm/.test(src.name)) m.emissive.lerp(C('#ffffff'), 0.5); m.color = m.emissive.clone(); torchMats.set(k, m); } return torchMats.get(k); }
  let _halo = null;
  function haloTex() { if (_halo) return _halo; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); _halo = new THREE.CanvasTexture(c); return _halo; }

  // ------------------------------------------------------------ per frame
  // buildings and big rocks (single models, placed here and by main.js) get the see-through window as they load
  const FADE_RX = /^(town_|bld_|rock_[ab]$|dun_(?!floor))/;
  function sweepFade() {
    if (!S.group || (modelStatus.loaded.length === S.fadeSeen && S.tick > 240)) return;
    S.fadeSeen = modelStatus.loaded.length;
    for (const o of S.group.children) if (FADE_RX.test(o.userData.model || '')) o.traverse(m => { if (m.isMesh && !m.isSkinnedMesh) { for (const mt of [].concat(m.material)) seeThrough(mt); if (/^(town_|bld_)/.test(o.userData.model) && !Array.isArray(m.material)) houseGlow(m); } });
  }
  function update(dt, hero) {
    S.time += dt; uTime.value = S.time;
    if (hero && S.exits && S.tick % 30 === 0 && !S.pending) {
      const road = S.exits.find(e => e.to !== 'town' && Math.hypot(hero.x - e.x, hero.z - e.z) < 14);
      if (road) prepareTerrain(road.to);
    }
    if (indoors && !S.keyFound) { S.keyFound = true; indoorShadows(); }
    if (S.tick++ < 8 || S.tick % 20 === 0) sweepFade();
    // the window round the hero: where the hero's chest is in view space
    uFade.value.w = hero && S.managed ? 1 : 0;
    if (hero) { camera.updateMatrixWorld(); tmpV.set(hero.x, 1.0, hero.z).applyMatrix4(camera.matrixWorldInverse); uFade.value.x = tmpV.x; uFade.value.y = tmpV.y; uFade.value.z = tmpV.z; }
    // where the camera is looking on the ground, and how much it sees
    camera.getWorldDirection(tmpV);
    const t = tmpV.y < -1e-4 ? -camera.position.y / tmpV.y : 60;
    focus.copy(camera.position).addScaledVector(tmpV, t);
    uNear.center.value.set(focus.x, focus.z);
    // stream the ground round the view (time-sliced); a zoomed-out camera (an overview) widens the radius to what it sees
    tiles.update(focus, hero, Math.max(camera.right - camera.left, (camera.top - camera.bottom) / CAM_PITCH_SIN) * 0.6);
    if (S.tick % 10 === 0) S.dressing = tiles.dressing();
    const viewH = camera.top - camera.bottom, viewW = camera.right - camera.left, T = S.look;
    if (!T) return;
    let day = FIXED_DAY;
    if (S.managed) {
      const phase = S.clock === -1 ? null : (S.clock ?? (DAY_START + S.time / DAY_LENGTH));
      if (phase != null && T.tod) day = dayAt(phase);
      const night = Math.max(day[8], T.night || 0); S.night = night; S.dayNight = cur.night = day[8]; cur.dusk = day[9] || 0;   // the clock alone, not a dark theme (js/townsfolk.js: who is out at night)
      const el = (T.sunEl || 50) * day[1] * Math.PI / 180, az = day[2] * Math.PI / 180;
      sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      const sc = T.sun || T.key;
      sun.color.set(sc[0]); sun.color.r *= day[3][0]; sun.color.g *= day[3][1]; sun.color.b *= day[3][2]; sun.intensity = sc[1] * day[4] * (T.key ? 1 : 0.85);
      hemi.color.set(T.hemi[0]); hemi.color.r *= day[5][0]; hemi.color.g *= day[5][1]; hemi.color.b *= day[5][2]; hemi.intensity = T.hemi[2] * day[6] * (T.key ? 1 : 1.6);      // outdoors the sky fills the shadows
      tmpC.set(T.sky || T.bg); tmpC.r *= day[7][0]; tmpC.g *= day[7][1]; tmpC.b *= day[7][2]; scene.background.copy(tmpC);
      tmpC.set(T.fog || T.sky); tmpC.r *= day[7][0]; tmpC.g *= day[7][1]; tmpC.b *= day[7][2]; fog.color.copy(tmpC);
      if (!T.key && !E.soft) {
        skySun.copy(sun.color).multiplyScalar(sun.intensity * 0.36);
        bounce.copy(hemi.groundColor).lerp(tmpC2.set(0.42, 0.38, 0.32), 0.4).multiplyScalar(day[6]);
        sky.update(scene, { zenith: scene.background, horizon: fog.color, ground: bounce, sun: skySun,
          sunDir, clouds: (T.clouds || 0) * (1 - night * 0.8) }, S.time, !scene.environment);
        scene.environmentIntensity = 0.48;
        hemi.intensity *= 0.8;
      } else if (T.key && !E.soft) { sky.update(scene, hallSky(T), S.time, !scene.environment); scene.environmentIntensity = 0.48; }
      else { if (scene.environment) sky.off(scene); hemi.intensity *= T.key ? 1.25 : 1.8; }      // no sky to mirror on the soft setting: the fill does its work
      // glows burn brighter after dark, light pools come up
      for (const m of glowMats.values()) m.emissiveIntensity = m.userData.base * (m.name === 'glow_warm' ? 0.4 + night * 1.25 : 0.75 + night * 0.9);      // lamps and candles are out of a job by day
      const pm = S.poolMat || S.pools?.material;
      if (pm && S.mode !== 'dungeon' && S.mode !== 'duel') pm.opacity = 0.04 + night * 0.32;
      if (S.clouds) S.clouds.material.uniforms.uAmt.value = 0.34 * (T.clouds || 0) * (1 - night * 0.7);
      if (T.sun) waterLit(T, day, waterLight, waterSun);
      updateWater(S.time, waterLight, waterSun, sunDir);
    } else sunDir.set(20, 40, 10).normalize();
    // the sun follows the view; its shadow box covers what the camera sees, snapped to shadow texels
    const R = Math.max(26, Math.max(viewW / 2, viewH / 2 / CAM_PITCH_SIN) * 1.12 + 7);
    if (Math.abs(R - S.shadowR) > 0.5) { S.shadowR = R; const c = sun.shadow.camera; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.updateProjectionMatrix(); }
    lr.set(0, 1, 0).cross(sunDir).normalize(); lu.copy(sunDir).cross(lr).normalize();
    const texel = 2 * S.shadowR / sun.shadow.mapSize.x, fx = focus.dot(lr), fy = focus.dot(lu);
    tmpV.copy(focus).addScaledVector(lr, Math.round(fx / texel) * texel - fx).addScaledVector(lu, Math.round(fy / texel) * texel - fy);
    sun.target.position.copy(tmpV); sun.position.copy(tmpV).addScaledVector(sunDir, 110); sun.target.updateMatrixWorld();
    // haze toward the top of the view
    if (scene.fog) { const hd = viewH * 0.5 / CAM_PITCH_SIN * 0.724; fog.near = 60 - hd * 0.25; fog.far = fog.near + hd * 1.25 / Math.max(0.05, T.fogTop); }
    if (S.fx) { const u = S.fx.material.uniforms; u.uCenter.value.copy(focus); const span = Math.max(46, viewW * 1.25); u.uBox.value.x = span; u.uBox.value.z = span; u.uScale.value = renderer.getPixelRatio() * Math.min(1.6, 24 / viewH) ; u.uGain.value = S.mode === 'dungeon' || S.mode === 'duel' ? 0.3 : 0.55 + S.night * 0.7; }
    if (S.fxNight) { const u = S.fxNight.material.uniforms; u.uCenter.value.copy(focus); const span = Math.max(46, viewW * 1.25); u.uBox.value.x = span; u.uBox.value.z = span; u.uScale.value = renderer.getPixelRatio() * Math.min(1.6, 24 / viewH); u.uGain.value = smooth((S.night - 0.3) / 0.6) * 1.2; S.fxNight.visible = S.night > 0.3; }
    if (S.clouds) S.clouds.position.set(focus.x, 0, focus.z);
    tickCity(S.time, S.night, renderer.domElement.height / viewH, focus, viewW / 2, viewH / CAM_PITCH_SIN / 2);
    // torches: the six nearest the hero burn as real lights, fading out with distance so they never pop
    if (S.torchLights.length) {
      const hx = hero ? hero.x : focus.x, hz = hero ? hero.z : focus.z;
      const near = S.torches.map(tc => ({ tc, d: Math.hypot(tc.lx - hx, tc.lz - hz) })).sort((a, b) => a.d - b.d);
      S.torchLights.forEach((l, i) => {
        const n = near[i];
        if (!n || n.d > 30) { l.intensity = 0; return; }
        const fl = 0.86 + 0.1 * Math.sin(S.time * 9 + n.tc.seed) + 0.07 * Math.sin(S.time * 23 + n.tc.seed * 3);
        l.position.set(n.tc.lx, n.tc.brazier ? 2.2 : 2.5, n.tc.lz); l.intensity = S.torchBase * fl * smooth((30 - n.d) / 12);
      });
    }
  }
  // The debug menu's look sliders (js/ui-debug.js): multipliers on what the theme and the clock chose, put on for the
  // frame and taken off again, so nothing compounds and 1 everywhere is the game's own look. aces: null keeps the theme's.
  const LOOK0 = { exposure: 1, sat: 1, contrast: 1, bloom: 1, vignette: 1, threshold: 1, sun: 1, hemi: 1, env: 1, fog: 1, aces: null };
  const tweak = { ...LOOK0 };
  const tweaked = () => Object.keys(LOOK0).some(k => tweak[k] !== LOOK0[k]);
  Warm.setup({ renderer, scene, camera, target: () => post.target(), on: () => quality !== 'soft' });
  function render(dt, hero, live = false) {
    update(Math.min(0.1, dt || 0), hero);
    if (Warm.flush(live)) return;      // the shaders of a new place are still being made: keep the last picture (warm.js)
    if (!renderer.shadowMap.autoUpdate) renderer.shadowMap.needsUpdate = shadowTurn++ % 2 === 0;
    aim(camera, S.managed ? sunDir : null, renderer.shadowMap.enabled);
    if (!tweaked()) { post.render(scene, camera, cur); }
    else {
      const s0 = sun.intensity, h0 = hemi.intensity, e0 = scene.environmentIntensity, fn = fog.near, ff = fog.far;
      sun.intensity *= tweak.sun; hemi.intensity *= tweak.hemi; scene.environmentIntensity = e0 * tweak.env;
      fog.far = fog.near + (fog.far - fog.near) * tweak.fog;
      post.render(scene, camera, { ...cur, exposure: cur.exposure * tweak.exposure, sat: cur.sat * tweak.sat, contrast: cur.contrast * tweak.contrast, bloom: cur.bloom * tweak.bloom,
        vignette: cur.vignette * tweak.vignette, threshold: (cur.threshold ?? 1) * tweak.threshold, aces: tweak.aces ?? cur.aces });
      sun.intensity = s0; hemi.intensity = h0; scene.environmentIntensity = e0; fog.near = fn; fog.far = ff;
    }
    aim(null);
  }

  // Submit the common outdoor shader variants from the title screen. compileAsync
  // uses parallel shader compilation where available. No hidden frame is drawn.
  function prepareOutdoors() {
    if (S.built || E.soft || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
    const stage = new THREE.Scene(), key = sun.clone();
    stage.add(key, hemi.clone());
    stage.fog = fog;
    // Use the real filtered sky so the renderer compiles the same reflection
    // variant the outdoor scenes will use, including the platform's mip count.
    const T = THEMES.farm;
    sky.update(stage, { zenith: C(T.sky), horizon: C(T.fog), ground: C(T.hemi[1]), sun: C(T.sun[0]),
      sunDir: new THREE.Vector3(1, 1, 0), clouds: T.clouds }, -2);
    const geom = grassGeometry(), tint = new THREE.Color();
    for (const [name, mat] of Object.entries(MATS)) {
      if (name === 'water') continue;
      const mesh = new THREE.InstancedMesh(geom, mat, 1);
      mesh.setColorAt(0, tint);
      stage.add(mesh);
    }
    // Cover both tinted trees and untinted props.
    for (const mat of [MATS.env, MATS.env_ds, MATS.plant]) stage.add(new THREE.InstancedMesh(geom, mat, 1));
    const paint = new THREE.Texture(), ground = groundMaterial({ paint, splat: paint, surf: ['meadow','soil'], pathColor: '#c2a880' });
    stage.add(new THREE.Mesh(new THREE.PlaneGeometry(), ground), paveDisc('cobble', 0, 0, 1));
    for (const kind of ['grass','pebbles']) stage.add(nearLayer({ kind, count: 1, tiles: nearTiles(paint, paint),
      size: [1,1], uTime, uWind }));
    const old = renderer.getRenderTarget(), rt = new THREE.WebGLRenderTarget(1, 1);
    try {
      renderer.setRenderTarget(rt);
      renderer.compileAsync(stage, camera).catch(e => console.warn('Outdoor shader warmup failed', e));
    } finally { renderer.setRenderTarget(old); rt.dispose(); }
  }
  loadAtlas();
  if (globalThis.requestIdleCallback) requestIdleCallback(prepareOutdoors);
  else setTimeout(prepareOutdoors, 0);
  return {
    begin, field, town, dungeon, render, prepareTerrain, tiles, groundReady,
    heightAt: (x, z) => tiles.heightAt(x, z),
    // The settings (js/ui-gfx.js) use applyGfx. setQuality(name) puts a preset on by hand (the debug menu, tools) and
    // holds it: Auto keeps its hands off until the player chooses something in the settings.
    get quality() { return quality; }, setQuality(name) { if (Gfx.known(name)) applyGfx(Gfx.resolve(Gfx.preset(name), name), name, true); },
    applyGfx, gfx: () => ({ ...E, ratio: renderer.getPixelRatio(), name: quality }), get gfxHeld() { return gfxHeld; }, gpu, software, maxSamples: renderer.capabilities.maxSamples,
    get built() { return S.built; }, set beforeScene(f) { beforeScene = f; }, get rich() { return !E.soft && !indoors; },      // beforeScene: called when one scene is gone and the next not yet begun
    // time of day: 0..1 (0.3 noon, 0.62 dusk, 0.8 night); null runs the clock
    setClock(p) { S.clock = p; }, get clock() { return S.clock; },
    // debug look: tweakLook({ exposure: 1.2, sun: 0.8, ... }) multiplies; tweakLook(null) puts the game's look back
    tweakLook(o) { Object.assign(tweak, o === null ? LOOK0 : o); return { ...tweak }; }, lookTweak: () => ({ ...tweak }), LOOK0,
    // what the frame uses before the sliders (for the debug menu's readout)
    lookBase: () => ({ exposure: +cur.exposure.toFixed(3), sat: +cur.sat.toFixed(3), contrast: +cur.contrast.toFixed(3), bloom: +cur.bloom.toFixed(3), vignette: +cur.vignette.toFixed(3), aces: cur.aces, sun: +sun.intensity.toFixed(3), hemi: +hemi.intensity.toFixed(3), env: +(scene.environmentIntensity ?? 1).toFixed(3), fog: scene.fog ? [Math.round(fog.near), Math.round(fog.far)] : null, mode: S.mode }),
    state:() => ({ mode: S.mode, night: +S.night.toFixed(2), quality, dressing: S.dressing, sky: !!scene.environment, torches: S.torches.length, software }),
    post, S,
  };
}
