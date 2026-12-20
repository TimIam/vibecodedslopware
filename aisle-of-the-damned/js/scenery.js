// The look of the world: renderer and frame pipeline, light and time of day, and the three outdoor/underground
// scene builders (the town, a zone field, a dungeon instance). main.js owns the game objects (heroes, NPCs,
// monsters, loot, labels); everything here is set dressing built from zone.js / dungeon.js layouts.
//
//   const env = Env.init({ renderer, scene, camera, hemi, sun });
//   env.begin(mode, zoneGroup)            before a scene is built (resets light, fog, sky for that mode)
//   env.town(G) / env.field(zone) / env.dungeon(floor, dungeonId)
//   env.render(dt, hero)                  instead of renderer.render(scene, camera)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { spawn, status as modelStatus } from './models.js';
import { rng, hashStr } from './rng.js';
import { TILE } from './dungeon.js';
import { PLAZA_R, TOWN_SCENERY, buildZone } from './zone.js';
import { THEMES, TOWN_THEME, DUNGEON_THEMES } from './scenery-themes.js';
import { createSky } from './scenery-sky.js';
import { groundMaterial, nearLayer, uNear, contactBlobs } from './scenery-detail.js';
import { Post } from './scenery-post.js';
import { PAD, paintGround, makeHeight, buildTerrain, paveRibbon, paveDisc, paveRect, groundQuality, updateWater, trackWater, forgetWater, fbm, vnoise, WATER_Y } from './scenery-ground.js';
import { scatter, grassGeometry, MATS, particles, lightPools, cloudShadows, loadAtlas, glowMats, uTime, uWind, uFade, seeThrough } from './scenery-scatter.js';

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
// phase 0..1: morning, noon, afternoon, dusk, night, dawn. Each key: [phase, sun elevation factor, azimuth (deg),
// sun tint, sun gain, sky tint, sky gain, fog/background tint, night amount]
const DAY = [
  [0.00, 0.62, -42, [1.0, 0.86, 0.68], 0.9, [1.0, 0.95, 0.9], 0.95, [1.0, 0.95, 0.9], 0],
  [0.10, 0.85, -36, [1.0, 0.97, 0.9], 1.0, [1, 1, 1], 1.0, [1, 1, 1], 0],
  [0.30, 1.00, -22, [1, 1, 1], 1.0, [1, 1, 1], 1.0, [1, 1, 1], 0],
  [0.50, 0.80, -6, [1.0, 0.95, 0.84], 1.0, [1, 1, 1], 1.0, [1, 1, 1], 0],
  [0.60, 0.48, 6, [1.0, 0.74, 0.5], 0.9, [1.0, 0.86, 0.8], 0.9, [1.0, 0.82, 0.7], 0.15],
  [0.66, 0.26, 14, [1.0, 0.5, 0.34], 0.5, [0.8, 0.66, 0.84], 0.72, [0.72, 0.5, 0.56], 0.55],
  [0.70, 0.9, -30, [0.5, 0.62, 1.0], 0.34, [0.42, 0.52, 0.92], 0.55, [0.2, 0.26, 0.44], 1],
  [0.92, 0.9, -30, [0.5, 0.62, 1.0], 0.34, [0.42, 0.52, 0.92], 0.55, [0.2, 0.26, 0.44], 1],
  [0.97, 0.3, -46, [1.0, 0.6, 0.44], 0.5, [0.8, 0.7, 0.8], 0.72, [0.8, 0.6, 0.6], 0.5],
  [1.00, 0.62, -42, [1.0, 0.86, 0.68], 0.9, [1.0, 0.95, 0.9], 0.95, [1.0, 0.95, 0.9], 0],
];
const FIXED_DAY = [0, 1, -32, [1, 1, 1], 1, [1, 1, 1], 1, [1, 1, 1], 0];
function dayAt(p) {
  p = ((p % 1) + 1) % 1;
  let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] <= p) i++;
  const a = DAY[i], b = DAY[i + 1], t = (p - a[0]) / Math.max(1e-6, b[0] - a[0]), out = [p];
  for (let k = 1; k < a.length; k++) out.push(Array.isArray(a[k]) ? a[k].map((v, j) => lerp(v, b[k][j], t)) : lerp(a[k], b[k], t));
  return out;
}
export const DAY_LENGTH = 24 * 60;         // seconds for a full day and night
const DAY_START = 0.16;

// ---------------------------------------------------------------- model parts for instancing kit pieces
const kitCache = new Map();
function loadKit(name) {
  if (kitCache.has(name)) return kitCache.get(name);
  const p = new Promise(res => new GLTFLoader().load(new URL(`../assets/blockout/${name}.glb`, import.meta.url).href, g => {
    const list = [];
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(m => { if (m.isMesh) list.push({ geometry: m.geometry, material: m.material }); });
    res(list);
  }, undefined, () => res([])));
  kitCache.set(name, p);
  return p;
}

// ---------------------------------------------------------------- init
export function init({ renderer, scene, camera, hemi, sun }) {
  const params = new URLSearchParams(location.search);
  const software = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software/i.test(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch { return false; } })();
  // quality tiers. 'soft' is for software GL (no GPU, headless test runs): no shadows, sparse scatter, a plain ground.
  let quality = params.get('gfx') || (software ? 'soft' : 'high');
  const Q = {
    soft: { dpr: 1, shadow: 0, samples: 0, bloom: false, grass: 0, border: 0.3, fx: 0.4, extras: false, cells: 80, paint: 1024 },
    low: { dpr: 1, shadow: 1024, samples: 0, bloom: false, grass: 0.4, border: 0.6, fx: 0.6, extras: true, cells: 128, paint: 1024 },
    medium: { dpr: 1.25, shadow: 2048, samples: 2, bloom: true, grass: 0.7, border: 1, fx: 1, extras: true, cells: 176, paint: 2048 },
    high: { dpr: 2, shadow: 2048, samples: 4, bloom: true, grass: 1, border: 1, fx: 1, extras: true, cells: 176, paint: 2048 },
  };
  const q = () => Q[quality] || Q.high;
  const post = new Post(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.045; sun.shadow.radius = 2.5;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 260;
  // A shop interior is lit by shop-view.js's own lights and turns this sun down to zero. A light at zero still gets
  // its shadow map drawn (the whole room again, into 2048 px, every frame), so the sun casts nothing indoors.
  let indoors = false;
  function applyQuality() {
    const q = Q[quality] || Q.high;
    renderer.shadowMap.enabled = q.shadow > 0; sun.castShadow = q.shadow > 0 && !indoors;
    renderer.setPixelRatio(Math.min(q.dpr, window.devicePixelRatio || 1));
    renderer.setSize(innerWidth, innerHeight, false);
    post.samples = q.samples; post.bloomOn = q.bloom; groundQuality.simple = quality === 'soft';
    if (q.shadow && sun.shadow.mapSize.x !== q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  }
  applyQuality();

  // what the current scene looks like; `look` is what render() eases toward
  const S = { mode: null, group: null, theme: null, managed: false, clock: null, time: 0, torches: [], torchLights: [], pools: null, fx: null, clouds: null, night: 0, shadowR: 0,
    look: null, flashT: 0, frames: 0, slow: 0, built: 0, trash: [] };
  const cur = { exposure: 1, sat: 1.1, contrast: 1.04, vignette: 0.26, bloom: 0.5, tint: [1, 1, 1], threshold: 1.0 };
  const fog = new THREE.Fog(0x000000, 50, 120);
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), tmpV = new THREE.Vector3(), focus = new THREE.Vector3(), sunDir = new THREE.Vector3(), lr = new THREE.Vector3(), lu = new THREE.Vector3();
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
    if (S.surface) {
      // Detach before caching. Holding a child keeps its entire parent zone alive.
      for (const mesh of S.surface.meshes) mesh.removeFromParent();
      S.surface.grass?.removeFromParent();
      S.surface = null;
    }
    S.group?.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    for (const d of S.trash) d.dispose?.();
    S.trash = [];
    indoors = mode === 'shop' || mode === 'visit'; sun.castShadow = q().shadow > 0 && !indoors;
    S.mode = mode; S.group = group; S.torches = []; S.torchLights = []; S.pools = null; S.fx = null; S.fxNight = null; S.clouds = null; S.built++;
    sky.off(scene); S.dressing = 0;
    S.pending = null; S.exits = null;
    forgetWater(); S.fadeSeen = -1; S.tick = 0;
    setLook(SHOP_LOOK, false);
    sun.position.set(20, 40, 10); sun.target.position.set(0, 0, 0);
  }
  const add = o => { S.group.add(o); return o; };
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

  // Everything that grows or lies about: grass, plants, litter, extra trees, the wooded / rocky border.
  function dress({ T, half, seed, free, heightAt, colorAt, bareAt, decor = [], props = [], near = [1, 1], inner = null, extraTrees = true, vital = null }) {
    const r = rng(seed * 7 + 3), bins = new Map(), pools = [];
    const push = (name, it) => { if (it.y === undefined) it.y = Math.max(0, heightAt(it.x, it.z)); let a = bins.get(name); if (!a) bins.set(name, a = []); a.push(it); const g = GLOW_OF[name]; if (g) pools.push({ x: it.x, z: it.z, y: (it.y || 0) + 0.07, r: g[1] * 0.72 * (it.s || 1), color: g[0] }); };
    const treeTint = T.treeTint ? C(T.treeTint) : null, rockTint = T.rockTint && T.rockTint !== '#ffffff' ? C(T.rockTint) : null;
    const shade = (base, lo = 0.84, hi = 1.12) => { const k = lo + r() * (hi - lo); const c = base ? base.clone() : new THREE.Color(1, 1, 1); c.multiplyScalar(k); c.r *= 0.96 + r() * 0.08; c.b *= 0.96 + r() * 0.08; return c; };
    const openView = (x, z) => !vital || (vital(x - 2, z - 2, 1.2) && vital(x - 4.2, z - 4.2, 1.2) && vital(x - 6.4, z - 6.4, 1.0) && !(Math.hypot(x, z) < PLAZA_R + 9 && x + z > -6));
    const inPlay = (x, z) => inner ? (Math.abs(x) <= inner[0] && Math.abs(z) <= inner[1]) : (Math.abs(x) <= half && Math.abs(z) <= half);
    // the zone's own trees and rocks (rocks are blockers: they must be where zone.js says)
    for (const d of decor) {
      if (d.type === 'rock') { const name = r.pick(T.rocks), big = name === 'rock_l' ? 1.75 : name === 'rock_spire' ? 1.7 : 1.15; push(name, { x: d.x, z: d.z, rot: r() * 6.28, s: 1.1 * d.s / big * 1.15, color: shade(rockTint, 0.9, 1.08) }); free.add(d.x, d.z, 1.1 * d.s + 0.4); }
      else { if (!free(d.x, d.z, 0.9) || !openView(d.x, d.z)) continue; push(pickW(r, T.trees), { x: d.x, z: d.z, rot: r() * 6.28, s: lerp(T.treeS[0], T.treeS[1], (d.s - 0.8) / 0.9), color: shade(treeTint) }); free.add(d.x, d.z, 0.9); }
    }
    for (const p of props) push(p.name, { x: p.x, z: p.z, rot: p.rot, s: p.s, y: p.y });
    // more trees inside the field (they don't block: kept clear of camps, nodes, roads)
    if (extraTrees) {
      if (T.treeGrid) {          // orchard rows
        for (let x = -half + 6; x < half - 4; x += T.treeGrid) for (let z = -half + 6; z < half - 4; z += T.treeGrid) {
          const X = x + (r() - 0.5) * 1.6, Z = z + (r() - 0.5) * 1.6; if (r() < 0.2 || !free(X, Z, 1.6) || !openView(X, Z)) continue;
          push(pickW(r, T.trees), { x: X, z: Z, rot: r() * 6.28, s: 0.9 + r() * 0.4, color: shade(treeTint) }); free.add(X, Z, 1.0);
        }
      } else for (let i = 0, tries = 0; i < T.treeN && tries < T.treeN * 30; tries++) {
        // clumps: bias toward spots where a slow noise is high
        const x = (r() * 2 - 1) * (half - 3), z = (r() * 2 - 1) * (half - 3);
        if (fbm(x * 0.045, z * 0.045, seed + 9, 2) < 0.42 + r() * 0.2 || !free(x, z, 1.7) || !openView(x, z)) continue;
        push(pickW(r, T.trees), { x, z, rot: r() * 6.28, s: lerp(T.treeS[0], T.treeS[1], r()), color: shade(treeTint) }); free.add(x, z, 1.1); i++;
      }
    }
    // Keep the new landmarks off objectives, paths and water. A separate seed keeps
    // the road dressing stable across quality tiers. Group animals around a shared spot.
    if (T.dressing) {
      const roll = rng(seed + 702), contacts = [];
      const radii = { billboard: 2.5, fallen_tree: 2.4, tusk_arch: 2.6, scaffold: 2.2, wagon_wreck: 2, rowboat: 2, ribcage: 2, obelisk: 1.6 };
      const animal = /^(sheep|chicken|crab|gull|snail)$/;
      for (let pass = 0; pass < 5; pass++) for (const name of T.dressing) {
        const herd = animal.test(name), radius = radii[name] || (herd ? 0.55 : 1.25);
        if (pass >= 3 && radius >= 2) continue;
        let anchor;
        for (let tries = 0, n = herd ? 3 : 1; tries < 36 && n; tries++) {
          const angle = roll() * 6.28, distance = 1.4 + roll() * 1.8;
          const x = anchor ? anchor.x + Math.cos(angle) * distance : (roll() * 2 - 1) * (half - 4);
          const z = anchor ? anchor.z + Math.sin(angle) * distance : (roll() * 2 - 1) * (half - 4);
          if (!free(x, z, radius) || !vital(x, z, radius) || heightAt(x, z) < -0.015 || bareAt(x, z)) continue;
          if (radius > 1 && !openView(x, z)) continue;
          const s = 0.85 + roll() * 0.24;
          push(name, { x, z, rot: roll() * 6.28, s });
          free.add(x, z, radius);
          contacts.push({ x, z, r: radius * s });
          anchor ||= { x, z }; n--;
        }
      }
      S.dressing = contacts.length;
      if (contacts.length) {
        const blobs = add(own(contactBlobs(contacts, q().shadow ? 0.28 : 0.45)));
        S.trash.push(blobs.material);
      }
    }
    // bushes and plants, in drifts
    for (let i = 0, tries = 0; i < T.bushN && tries < T.bushN * 10; tries++) {
      const x = (r() * 2 - 1) * (half - 1.5), z = (r() * 2 - 1) * (half - 1.5);
      if (!inPlay(x, z) && inner) continue;
      if (fbm(x * 0.07, z * 0.07, seed + 21, 2) < 0.4 + r() * 0.15 || !free(x, z, 0.9) || heightAt(x, z) < -0.03 || bareAt(x, z)) continue;
      const name = pickW(r, T.bushes);
      push(name, { x, z, rot: r() * 6.28, s: 0.75 + r() * 0.6, color: shade(null, 0.86, 1.1) }); i++;
    }
    // litter: flowers, pebbles, mushrooms
    for (const [name, n, colors] of T.litter) for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
      const x = (r() * 2 - 1) * (half - 1), z = (r() * 2 - 1) * (half - 1);
      if (inner && !inPlay(x, z)) continue;
      if (!free(x, z, 0.5) || heightAt(x, z) < -0.03 || (bareAt(x, z) && !/pebbles|rock_s|rubble|shells/.test(name))) continue;
      if (name === 'flowers' && fbm(x * 0.09, z * 0.09, seed + 33, 2) < 0.5) continue;
      push(name, { x, z, rot: r() * 6.28, s: 0.8 + r() * 0.6, color: colors ? C(r.pick(colors)) : shade(name.startsWith('rock') || name === 'pebbles' ? rockTint : null, 0.88, 1.1) }); i++;
    }
    // the border: trees and rocks beyond the playable square (kept low on the two sides nearest the camera)
    const B = T.border, ext = half + PAD, bt = T.borderTreesList || T.trees;
    const ringPoint = () => { for (;;) { const x = (r() * 2 - 1) * (ext - 2), z = (r() * 2 - 1) * (ext - 2); const e = Math.hypot(Math.max(Math.abs(x) - half, 0), Math.max(Math.abs(z) - half, 0)); if (e > 0.8) return [x, z, e]; } };
    const nearSide = (x, z) => (x > half && near[0]) || (z > half && near[1]);
    const nT = Math.round(560 * (T.borderTrees || 0) * q().border), nR = Math.round(240 * (T.borderRocks || 0) * q().border);
    for (let i = 0, tries = 0; i < nT && tries < nT * 8; tries++) {
      const [x, z, e] = ringPoint(), h = heightAt(x, z);
      if (h < WATER_Y + 0.25 || r() > 1.15 - e / (PAD * 0.9)) continue;
      if (nearSide(x, z) && e < 9) continue;
      if (!free(x, z, 1.2)) continue;
      push(pickW(r, bt), { x, z, y: h - 0.15, rot: r() * 6.28, s: lerp(T.treeS[0], T.treeS[1], r()) * (1 + Math.min(0.35, e / 60)), color: shade(treeTint, 0.72, 1.05) }); free.add(x, z, 1.0); i++;
    }
    for (let i = 0, tries = 0; i < nR && tries < nR * 8; tries++) {
      const [x, z, e] = ringPoint(), h = heightAt(x, z);
      if (h < WATER_Y - 0.9 || !free(x, z, 1.6)) continue;
      if (nearSide(x, z) && e < 6) { if (r() < 0.5) push('rock_s', { x, z, y: h - 0.05, rot: r() * 6.28, s: 0.8 + r(), color: shade(rockTint, 0.85, 1.05) }); i++; continue; }
      const big = (B === 'cliff' || B === 'ice') && e > 5 && r() < 0.4;
      const name = big ? 'cliff' : B === 'ice' ? r.pick(['rock_snow', 'ice_chunk', 'ice_spike']) : r.pick(T.rocks.concat(['rock_l', 'rock_m']));
      const cc = T.cliffColor ? C(r.pick(T.cliffColor)).multiplyScalar(1.5) : rockTint;
      push(name, { x, z, y: h - (big ? 1.0 : 0.2), rot: r() * 6.28, s: big ? 0.8 + r() * 0.7 : 0.9 + r() * 1.1, color: shade(B === 'ice' && big ? C('#c8e4f8') : cc, 0.8, 1.06) }); free.add(x, z, big ? 3.5 : 1.4); i++;
    }
    // undergrowth along the border too
    for (let i = 0; i < 420 * q().border; i++) { const [x, z, e] = ringPoint(), h = heightAt(x, z); if (e > 26 || h < WATER_Y + 0.2 || !free(x, z, 0.7)) continue; push(pickW(r, T.bushes), { x, z, y: h - 0.05, rot: r() * 6.28, s: 0.8 + r() * 0.8, color: shade(null, 0.75, 1.05) }); }
    for (const [name, items] of bins) add(scatter(name, items, { cast: !/^(flowers|pebbles|lilypad|shells|glowshrooms|mushrooms|fern)$/.test(name) }));
    // The static grass matrices are expensive to rebuild (up to 21,600
    // height samples). They travel with the cached ground and near layers.
    if (S.surface.grass) { add(S.surface.grass); return pools; }
    // grass: tufts tinted by the ground they stand on
    const gq = q().grass, area = (2 * half) ** 2, n = Math.round(area * T.grassN * 1.5 * gq), tufts = [], g0 = T.grass.map(C), gc = new THREE.Color();
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const x = (r() * 2 - 1) * (half + 14), z = (r() * 2 - 1) * (half + 14);
      if (fbm(x * 0.13, z * 0.13, seed + 41, 2) < 0.36 + r() * 0.16) continue;
      const h = heightAt(x, z); if (h < -0.02 || h > 6) continue;
      if (bareAt(x, z)) continue;
      colorAt(x, z, gc);
      const pick = g0[Math.floor(r() * g0.length)], c = gc.clone().lerp(pick, T.grassOwn ?? 0.24).multiplyScalar(0.9 + r() * 0.13);     // close to the ground they grow from
      tufts.push({ x, z, y: h, rot: r() * 6.28, s: (1.0 + r() * 0.8) * (0.75 + 0.25 * T.grassH), sy: T.grassH * (0.75 + r() * 0.6), color: c }); i++;
    }
    if (tufts.length) S.surface.grass = add(scatter('grass', tufts, { cast: false, geometry: grassGeometry(), material: MATS.grass, chunk: 24 }));
    return pools;
  }

  function atmosphere(T, pools) {
    if (pools.length && q().extras) { S.pools = lightPools(pools); add(own(S.pools)); S.trash.push(S.pools.material); }
    if (T.fx && T.fxN) { S.fx = particles(T.fx, T.fxColor, T.fxN * q().fx); add(own(S.fx)); S.trash.push(S.fx.material); }
    // fireflies come out after dark wherever the clock runs (not over snow)
    if (T.tod && !T.snow && T.fx !== 'fireflies' && q().extras) { S.fxNight = particles('fireflies', '#f4ffa0', 44 * q().fx); S.fxNight.material.uniforms.uGain.value = 0; add(own(S.fxNight)); S.trash.push(S.fxNight.material); }
    if (T.clouds > 0 && q().extras) { S.clouds = cloudShadows(); own(S.clouds); S.trash.push(S.clouds.material); S.clouds.material.uniforms.uAmt.value = 0.34 * T.clouds; add(S.clouds); }
    uWind.value = T.wind ?? 1;
  }

  // The detail layer wraps a camera-sized patch in world space. The paint and
  // splat maps keep the tufts off paths and out of water without CPU scattering.
  function nearMeshes(spec, paint, meshes) {
    if (spec.simple) return;
    const T = spec.theme, surface = T.surf?.[0] || 'grass';
    const layer = (kind, count, opts) => {
      const mesh = nearLayer({ kind, count: Math.round(count * q().grass), seed: spec.seed + count,
        paint: paint.map, splat: paint.splat, ext: paint.ext, half: spec.half, uTime, uWind, ...opts });
      meshes.push(mesh);
    };
    if (T.grassN && /^(grass|meadow|moss)$/.test(surface)) {
      layer('grass', 4250, { colors: T.grass, size: [0.5, 1.1], height: T.grassH, density: 0.66, wind: 0.8 });
      const flowers = T.litter.find(([k]) => k === 'flowers');
      if (flowers) layer('flowers', 320, { colors: flowers[2], size: [0.67, 1.2], density: 0.27, wind: 0.65 });
      else layer('leaves', 1100, { colors: T.fleck, size: [0.8, 1.8], own: 0.65, density: 0.45 });
    }
    layer('pebbles', 1120, { colors: T.cliffColor || T.ground, size: [0.65, 2.0], density: 0.57, dirt: [0.55, 1.1] });
  }

  // Zone maps and their terrain are deterministic. Reuse the last outdoor
  // surfaces across shop visits instead of painting and uploading them again.
  const surfaces = new Map();
  // A single speculative surface at a time. Never evict the visible scene
  // or commit work after the player has moved to a different world.
  function prepareTerrain(id, townData) {
    const key = quality + ':' + id;
    if (!globalThis.requestIdleCallback || software || S.pending === key || surfaces.has(key)) return;
    const current = live();
    S.pending = key;
    requestIdleCallback(deadline => {
      if (!current() || S.pending !== key) return;
      S.pending = null;
      if (deadline.timeRemaining() < 5 || surfaces.has(key)) return;
      const spec = id === 'town' ? town(townData, true) : field(buildZone(id), true);
      const paint = paintGround(spec);
      requestIdleCallback(() => {
        if (!current() || key !== quality + ':' + id || surfaces.has(key)) { paint.dispose(); return; }
        terrain(id, spec, paint);
      }, { timeout: 500 });
    });
  }
  function terrain(id, spec, prepared = null) {
    const key = quality + ':' + id;
    let entry = surfaces.get(key);
    if (entry) surfaces.delete(key);
    else {
      const paint = prepared || paintGround(spec), heightAt = makeHeight(spec), terr = buildTerrain(spec, paint, heightAt);
      const meshes = terr.water ? [terr.mesh, terr.water] : [terr.mesh];
      nearMeshes(spec, paint, meshes);
      entry = { paint, heightAt, meshes, water: terr.water };
    }
    surfaces.set(key, entry);
    while (surfaces.size > (quality === 'high' ? 3 : 2)) {
      const [oldKey, old] = [...surfaces].find(([, value]) => value !== S.surface);
      surfaces.delete(oldKey);
      old.grass?.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
      old.paint.dispose();
      for (const mesh of old.meshes) { mesh.geometry.dispose(); mesh.material.dispose(); }
    }
    if (prepared) return;
    S.surface = entry;
    for (const mesh of entry.meshes) add(mesh);
    if (entry.water) trackWater(entry.water.material);
    return entry;
  }

  // ------------------------------------------------------------ a zone field
  function field(Zn, planning = false) {
    const T = tuned(THEMES[Zn.theme] || THEMES.wood), half = Zn.half, seed = hashStr(Zn.id) % 100000, r = rng(seed + 5);
    if (!planning) { setLook(T, true); S.clock = T.tod ? null : -1; S.exits = Zn.exits; }
    const keep = Zn.keep || [], free = occupancy(keep);
    // crop fields (farm themes) and parking lots: painted, so they go where nothing else is
    const rows = [], lots = [];
    if (T.rows) for (let i = 0, tries = 0; i < 9 && tries < 200; tries++) { const w = 12 + r() * 10, d = 9 + r() * 8, x = (r() * 2 - 1) * (half - 12), z = (r() * 2 - 1) * (half - 12); if (!free(x, z, Math.max(w, d) * 0.42)) continue; rows.push({ x, z, w, d, rot: r() < 0.5 ? 0 : Math.PI / 2, alt: r() < 0.4 ? '#8fb04a' : null }); free.add(x, z, 2); i++; }
    if (T.lot) for (let i = 0; i < 14; i++) lots.push({ x: (r() * 2 - 1) * (half - 10), z: (r() * 2 - 1) * (half - 10), rot: r() < 0.5 ? 0 : Math.PI / 2, n: 4 + Math.floor(r() * 5) });
    const spec = { half, theme: T, seed, roads: Zn.roads, ponds: Zn.ponds, bays: Zn.bays, plaza: { x: 0, z: 0, r: PLAZA_R }, camps: Zn.camps.map(c => [c.x, c.z]), twoRocks: Zn.twoRocks, rows, lots,
      sea: T.border === 'sea', border: T.border, patches: [], relief: T.relief, flat: Zn.landmarks.map(l => ({ x: l.x, z: l.z, r: 5 })),
      knolls: Zn.decor.filter(d => d.type === 'rock').map(d => ({ x: d.x, z: d.z, r: 1.1 * d.s + 1.8, h: 0.34 * d.s })) };
    spec.bare = [];
    for (const l of Zn.landmarks) { spec.patches.push({ x: l.x, z: l.z, r: 8, color: T.path, a: 0.5 }); spec.bare.push({ x: l.x, z: l.z, r: 4.6 }); }
    spec.size = q().paint; spec.cells = q().cells; spec.simple = quality === 'soft';
    if (planning) return spec;
    const { paint, heightAt } = terrain(Zn.id, spec);
    // paving
    const props0 = [];
    const plazaKind = Zn.city ? T.plaza : (T.hubPlaza || 'dirt');          // a capital is paved; a wayside hub is trodden earth
    if (plazaKind !== 'dirt') add(own(paveDisc(plazaKind, 0, 0, PLAZA_R - 0.3, { seed, feather: 0.6, tint: T.paveTint || [1, 1, 1] })));
    else if (Zn.city) for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2 + 0.1; props0.push({ name: k % 2 ? 'rock_s' : 'pebbles', x: Math.cos(a) * (PLAZA_R + 0.2), z: Math.sin(a) * (PLAZA_R + 0.2), rot: a * 3, s: k % 2 ? 0.5 + (k % 3) * 0.12 : 1 }); }      // a ring of stones marks a trodden-earth plaza
    if (T.road !== 'dirt') for (const rd of Zn.roads) add(own(paveRibbon(T.road, rd.pts, rd.w - 0.5, { heightAt })));
    // landmarks (single models) and the exits
    const pools = [];
    for (const l of Zn.landmarks) { if (l.model === 'dun_entrance' || l.model === 'crypt') continue; put(l.model, l.x, l.z, l.rot, l.s, 0); if (/capital|store|warehouse|house/.test(l.model)) pools.push({ x: l.x, z: l.z, r: /house/.test(l.model) ? 6 : 9, color: l.model.includes('mosskin') ? '#70ffb0' : l.model.includes('glimmer') ? '#70e8ff' : l.model.includes('tusk') ? '#ff9040' : '#ffc070' }); }
    const props = [...Zn.props, ...props0, ...Zn.landmarks.filter(l => l.model === 'dun_entrance' || l.model === 'crypt').map(l => ({ name: l.model, x: l.x, z: l.z, rot: l.rot, s: l.s }))];
    for (const e of Zn.exits) {
      if (e.to === 'town') continue;                       // the Brindlemarket gate is a landmark
      const [ox, oz] = e.out || [0, 1], rot = Math.atan2(ox, oz), sx = -oz, sz = ox;
      if (e.kind === 'ferry') { put('bld_ferry_dock', e.x + ox * 4.2, e.z + oz * 4.2, rot, 1, -0.4); pools.push({ x: e.x + ox * 6, z: e.z + oz * 6, r: 6, color: '#70e8ff' }); props.push({ name: 'crates', x: e.x + sx * 3.2, z: e.z + sz * 3.2, rot: rot + 0.4, s: 1 }); }
      else if (e.kind === 'rail lift') { props.push({ name: 'mine_frame', x: e.x + ox * 4.5, z: e.z + oz * 4.5, rot: rot + Math.PI, s: 1.15 }); for (let k = -1; k < 2; k++) props.push({ name: 'rail', x: e.x + ox * (k * 2 + 0.5), z: e.z + oz * (k * 2 + 0.5), rot, s: 1 }); props.push({ name: 'minecart', x: e.x - ox * 2.4 + sx * 0.05, z: e.z - oz * 2.4 + sz * 0.05, rot, s: 1 }); }
      else props.push({ name: 'gate_arch', x: e.x + ox * 1.6, z: e.z + oz * 1.6, rot, s: 1 });
      props.push({ name: 'signpost', x: e.x - ox * 1.5 - sx * 3.1, z: e.z - oz * 1.5 - sz * 3.1, rot: rot + 0.6, s: 1 });
    }
    // the Two Rocks
    let otherRock = null;
    if (Zn.twoRocks) {
      const t = Zn.twoRocks;
      put('rock_a', t.rock[0], t.rock[1], Math.PI / 2, 2.1);
      otherRock = put('rock_b', t.otherRock[0], t.otherRock[1], -Math.PI / 2, 2.0);
      const dent = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.5, 24), new THREE.MeshStandardMaterial({ color: '#3a2e20', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }));
      dent.rotation.x = -Math.PI / 2; dent.position.set(t.otherRock[0], 0.04, t.otherRock[1]); dent.receiveShadow = true; add(own(dent)); S.trash.push(dent.material);
    }
    const vital = occupancy([...Zn.npcs.map(n => ({ x: n.x, z: n.z, r: 1.2 })), ...Zn.exits.map(e => ({ x: e.x, z: e.z, r: 2.2 })), ...Zn.dungeons.map(d => ({ x: d.x, z: d.z, r: 2.4 })), ...Zn.nodes.map(n => ({ x: n.x, z: n.z, r: 0.9 })),
      ...Zn.camps.flatMap(c => c.members.map(m => ({ x: m.x, z: m.z, r: 1.4 })))]);
    pools.push(...dress({ T, half, seed, free, heightAt, colorAt: paint.colorAt, bareAt: paint.bareAt, decor: Zn.decor, props, vital }));
    atmosphere(T, pools);
    return { otherRock, heightAt };
  }

  // ------------------------------------------------------------ Brindlemarket
  function town(TOWN, planning = false) {
    const T = tuned(TOWN_THEME), half = 34, seed = 4711, r = rng(seed);
    if (!planning) { setLook(T, true); S.clock = null; }
    const keep = [];
    for (const s of TOWN.spots) keep.push({ x: s.x, z: s.z, r: Math.max(s.r, 1.6) + 0.6 });
    for (const [hx, hz] of TOWN.houses) keep.push({ x: hx, z: hz, r: 5.4 });
    for (const b of TOWN_SCENERY.blockers) keep.push({ x: b.x, z: b.z, r: b.r + 0.4 });
    const streets = [{ x: 0, z: 0.5, w: 15, d: 46 }, { x: 0, z: 2, w: 56, d: 10 }];
    for (const st of streets) for (let x = -st.w / 2; x <= st.w / 2; x += 2.5) for (let z = -st.d / 2; z <= st.d / 2; z += 2.5) keep.push({ x: st.x + x, z: st.z + z, r: 1.9 });
    const free = occupancy(keep);
    const gateRoad = [[0, 21], [0, 34.5], [0, 90]], dock = TOWN_SCENERY.dock, river = TOWN_SCENERY.river;
    const roads = [{ kind: 'road', w: 4, pts: [[0, 21], [0, 34.5]] }, { kind: 'road', w: 4, pts: [[0, 34.5], [0, 34.5 + 60]] }, { kind: 'path', w: 2.4, pts: [[24, 4], [29, 8], [dock.x - 1, dock.z]] }];
    const rows = [{ x: -52, z: -18, w: 20, d: 16, rot: 0 }, { x: -50, z: 8, w: 16, d: 20, rot: Math.PI / 2, alt: '#8fb04a' }, { x: -20, z: -54, w: 22, d: 14, rot: 0 }, { x: 22, z: -56, w: 18, d: 14, rot: Math.PI / 2, alt: '#8fb04a' }];
    const TT = { ...T, rows: ['#c8a84a', '#8a6a3c'] };
    const spec = { half, theme: TT, seed, roads, ponds: [], bays: [], plaza: null, camps: [], rows, border: 'forest', river, relief: { amp: 0.7 }, flat: [{ x: 0, z: 2, r: 15 }, { x: 0, z: -14, r: 10 }, { x: 0, z: 20, r: 8 }, { x: -20, z: 2, r: 9 }, { x: 20, z: 2, r: 9 }],
      rects: streets.map(st => ({ x: st.x, z: st.z, w: st.w + 1.5, d: st.d + 1.5, color: T.path, a: 0.9 })),
      patches: [{ x: 0, z: 2, r: 13, color: T.path, a: 0.9 }] };
    for (let z = -70; z <= 70; z += 5) { spec.patches.push({ x: river.x0 - 1.5, z, r: 5, color: T.shore, a: 0.8 }); spec.patches.push({ x: (river.x0 + river.x1) / 2, z, r: 8, color: T.water[1], a: 0.9 }); spec.patches.push({ x: river.x1 + 1.5, z, r: 5, color: T.shore, a: 0.8 }); }
    for (const s of TOWN.spots) if (s.r > 1) spec.patches.push({ x: s.x, z: s.z, r: s.r + 2.5, color: T.path, a: 0.55 });
    spec.size = q().paint; spec.cells = q().cells; spec.simple = quality === 'soft';
    if (planning) return spec;
    const { paint, heightAt } = terrain('town', spec);
    for (const st of streets) add(own(paveRect('cobble', st.x, st.z, st.w, st.d, { feather: 1.0, tint: [0.96, 0.95, 0.94] })));
    add(own(paveDisc('cobble', 0, 2, 10.5, { y: 0.018, tint: [1.08, 1.03, 0.95], seed: 3 })));
    add(own(paveDisc('pave', 4.2, 3.6, 2.8, { y: 0.024, feather: 0.5, seed: 5 })));
    // dressing from zone.js, the river landing, garden edges
    const props = TOWN_SCENERY.props.map(p => ({ ...p }));
    put('bld_ferry_dock', dock.x + 3.2, dock.z, dock.rot, 1, -0.4);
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
    const pools = dress({ T, half, seed, free, heightAt, colorAt: paint.colorAt, bareAt: paint.bareAt, decor: [], props, inner: [31, 27], extraTrees: false });
    for (const s of TOWN.spots) if (s.r > 3) pools.push({ x: s.door[0], z: s.door[1], r: 6, color: '#ffc070' });
    for (const [hx, hz] of TOWN.houses) pools.push({ x: hx, z: hz + (hz > 0 ? -4 : 4), r: 5, color: '#ffc070' });
    atmosphere(T, pools);
    return { heightAt };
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
    loadKit('dun_floor').then(parts => { if (parts.length && here()) add(scatter('dun_floor', fl, { cast: false, geometry: parts[0].geometry, material: MATS.env, chunk: 40 })); });
    // walls: full height on the far sides, a kerb on the two sides nearest the camera
    const tall = [], low = [], torches = [];
    for (const w of floor.walls) {
      const cx = w.x * TILE + TILE / 2, cz = w.z * TILE + TILE / 2, [dx, dz] = DIRS[w.d], front = dx > 0 || dz > 0;
      (front ? low : tall).push({ x: cx + dx * TILE / 2, z: cz + dz * TILE / 2, rot: dx ? Math.PI / 2 : 0, color: vary(wTint, 0.06) });
      if (w.torch && !front) torches.push({ x: cx + dx * (TILE / 2 - 0.62), z: cz + dz * (TILE / 2 - 0.62), rot: dx ? Math.PI / 2 : 0, lx: cx + dx * 0.9, lz: cz + dz * 0.9 });
    }
    loadKit('dun_wall').then(parts => { if (parts.length && here()) add(scatter('dun_wall', tall, { geometry: parts[0].geometry, material: MATS.env, chunk: 40 })); });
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
    loadKit('dun_door').then(parts => { if (here()) for (const p of parts) add(scatter('dun_door', doors, { geometry: p.geometry, material: MATS.env, chunk: 60 })); });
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
    loadKit('dun_pillar').then(parts => { if (parts.length && here()) add(scatter('dun_pillar', pillars, { geometry: parts[0].geometry, material: MATS.env, chunk: 60 })); });
    // boss room: braziers by the far wall
    const last = floor.rooms[floor.rooms.length - 1];
    if (last) for (const sx of [-1, 1]) { const x = last.cx + sx * (last.w * TILE / 2 - 1.6), z = last.cz - (last.h * TILE / 2 - 1.4); if (has(Math.floor(x / TILE), Math.floor(z / TILE))) { props.push({ name: 'd_brazier', x, z, rot: 0, s: 1.1 }); torches.push({ x, z, lx: x, lz: z + 0.6, brazier: true }); } }
    const bins = new Map(), pools = [];
    for (const p of props) { let a = bins.get(p.name); if (!a) bins.set(p.name, a = []); a.push(p); const g = GLOW_OF[p.name]; if (g) pools.push({ x: p.x, z: p.z, r: g[1] * 0.8, color: g[0] }); }
    for (const [name, items] of bins) add(scatter(name, items, { chunk: 60, cast: !/^(pebbles|bones|mushrooms|glowshrooms|d_roots|snow_drift)$/.test(name) }));
    // torches: the model, a soft halo, a pool of light on the floor, and real lights for the ones near the hero
    loadKit('dun_torch').then(parts => { if (here()) for (const p of parts) add(scatter('dun_torch', torches.filter(t => !t.brazier), { geometry: p.geometry, material: p.material.name?.startsWith('glow_') ? torchGlow(p.material, T.torch) : MATS.env, cast: false, chunk: 60 })); });
    for (const t of torches) pools.push({ x: t.lx, z: t.lz, r: 5.2, color: T.torch });
    pools.push({ x: floor.start[0], z: floor.start[1], r: 5, color: '#60f0ff' });
    S.torches = torches.map(t => ({ ...t, seed: r() * 100 }));
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(T.torch, 0, 15, 1.5); l.position.set(0, -50, 0); add(l); S.torchLights.push(l); }
    S.torchBase = T.torchI;
    const hl = new THREE.PointLight(T.hero[0], T.hero[1], 15, 1.2); hl.name = 'herolight'; add(hl);
    const pl = new THREE.PointLight(0x80ffff, 5, 9, 1.5); pl.position.set(floor.start[0], 2, floor.start[1]); add(pl);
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
  function torchGlow(src, color) { const k = src.name + color; if (!torchMats.has(k)) { const m = src.clone(); m.emissive = C(color); if (/warm/.test(src.name)) m.emissive.lerp(C('#ffffff'), 0.5); m.color = m.emissive.clone(); torchMats.set(k, m); } return torchMats.get(k); }
  let _halo = null;
  function haloTex() { if (_halo) return _halo; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); _halo = new THREE.CanvasTexture(c); return _halo; }

  // ------------------------------------------------------------ per frame
  // buildings and big rocks (single models, placed here and by main.js) get the see-through window as they load
  const FADE_RX = /^(town_|bld_|rock_[ab]$|dun_(?!floor))/;
  function sweepFade() {
    if (!S.group || (modelStatus.loaded.length === S.fadeSeen && S.tick > 240)) return;
    S.fadeSeen = modelStatus.loaded.length;
    for (const o of S.group.children) if (FADE_RX.test(o.userData.model || '')) o.traverse(m => { if (m.isMesh && !m.isSkinnedMesh) for (const mt of [].concat(m.material)) seeThrough(mt); });
  }
  function update(dt, hero) {
    S.time += dt; uTime.value = S.time;
    if (hero && S.exits && S.tick % 30 === 0 && !S.pending) {
      const road = S.exits.find(e => e.to !== 'town' && Math.hypot(hero.x - e.x, hero.z - e.z) < 14);
      if (road) prepareTerrain(road.to);
    }
    if (S.tick++ < 8 || S.tick % 20 === 0) sweepFade();
    // the window round the hero: where the hero's chest is in view space
    uFade.value.w = hero && S.managed ? 1 : 0;
    if (hero) { camera.updateMatrixWorld(); tmpV.set(hero.x, 1.0, hero.z).applyMatrix4(camera.matrixWorldInverse); uFade.value.x = tmpV.x; uFade.value.y = tmpV.y; uFade.value.z = tmpV.z; }
    // where the camera is looking on the ground, and how much it sees
    camera.getWorldDirection(tmpV);
    const t = tmpV.y < -1e-4 ? -camera.position.y / tmpV.y : 60;
    focus.copy(camera.position).addScaledVector(tmpV, t);
    uNear.center.value.set(focus.x, focus.z);
    const viewH = camera.top - camera.bottom, viewW = camera.right - camera.left, T = S.look;
    if (!T) return;
    let day = FIXED_DAY;
    if (S.managed) {
      const phase = S.clock === -1 ? null : (S.clock ?? (DAY_START + S.time / DAY_LENGTH));
      if (phase != null && T.tod) day = dayAt(phase);
      const night = Math.max(day[8], T.night || 0); S.night = night;
      const el = (T.sunEl || 50) * day[1] * Math.PI / 180, az = day[2] * Math.PI / 180;
      sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      const sc = T.sun || T.key;
      sun.color.set(sc[0]); sun.color.r *= day[3][0]; sun.color.g *= day[3][1]; sun.color.b *= day[3][2]; sun.intensity = sc[1] * day[4] * (T.key ? 1 : 0.85);
      hemi.color.set(T.hemi[0]); hemi.color.r *= day[5][0]; hemi.color.g *= day[5][1]; hemi.color.b *= day[5][2]; hemi.intensity = T.hemi[2] * day[6] * (T.key ? 1 : 1.6);      // outdoors the sky fills the shadows
      tmpC.set(T.sky || T.bg); tmpC.r *= day[7][0]; tmpC.g *= day[7][1]; tmpC.b *= day[7][2]; scene.background.copy(tmpC);
      tmpC.set(T.fog || T.sky); tmpC.r *= day[7][0]; tmpC.g *= day[7][1]; tmpC.b *= day[7][2]; fog.color.copy(tmpC);
      if (!T.key && q().extras) {
        skySun.copy(sun.color).multiplyScalar(sun.intensity * 0.36);
        bounce.copy(hemi.groundColor).lerp(tmpC2.set(0.42, 0.38, 0.32), 0.4).multiplyScalar(day[6]);
        sky.update(scene, { zenith: scene.background, horizon: fog.color, ground: bounce, sun: skySun,
          sunDir, clouds: (T.clouds || 0) * (1 - night * 0.8) }, S.time, !scene.environment);
        scene.environmentIntensity = 0.48;
        hemi.intensity *= 0.8;
      } else if (scene.environment) sky.off(scene);
      // glows burn brighter after dark, light pools come up
      for (const m of glowMats.values()) m.emissiveIntensity = m.userData.base * (0.75 + night * 0.9);
      if (S.pools && S.mode !== 'dungeon' && S.mode !== 'duel') S.pools.material.opacity = 0.05 + night * 0.19;
      if (S.clouds) S.clouds.material.uniforms.uAmt.value = 0.34 * (T.clouds || 0) * (1 - night * 0.7);
      waterLight.copy(hemi.color).lerp(tmpC2.set(1, 1, 1), 0.45).multiplyScalar(hemi.intensity * 0.3).add(tmpC2.copy(sun.color).multiplyScalar(sun.intensity * 0.16));
      waterSun.copy(sun.color).multiplyScalar(sun.intensity * 0.5);
      updateWater(S.time, waterLight, waterSun);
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
  function render(dt, hero) {
    update(Math.min(0.1, dt || 0), hero);
    post.render(scene, camera, cur);
    // drop a quality step if frames are slow for a while (never on an explicit ?gfx=)
    if (!params.get('gfx') && !software && quality !== 'low') {
      S.frames++; if (dt > 0.034) S.slow++;
      if (S.frames >= 240) { if (S.slow > 150 && quality !== 'low') { quality = quality === 'high' ? 'medium' : 'low'; applyQuality(); } S.frames = 0; S.slow = 0; }
    }
  }

  // Submit the common outdoor shader variants from the title screen. compileAsync
  // uses parallel shader compilation where available. No hidden frame is drawn.
  function prepareOutdoors() {
    if (S.built || !q().extras || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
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
    for (const kind of ['grass','pebbles']) stage.add(nearLayer({ kind, count: 1, paint, splat: paint,
      ext: 1, half: 1, size: [1,1], uTime, uWind }));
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
    begin, field, town, dungeon, render, prepareTerrain,
    get quality() { return quality; }, setQuality(q) { quality = q; applyQuality(); },
    // time of day: 0..1 (0.3 noon, 0.62 dusk, 0.8 night); null runs the clock
    setClock(p) { S.clock = p; }, state: () => ({ mode: S.mode, night: +S.night.toFixed(2), quality, dressing: S.dressing, sky: !!scene.environment, torches: S.torches.length, software }),
    post, S,
  };
}
