// The look of a shop interior (yours and the neighbours'): the room shell, light, decor, the fixtures with their
// stock and price tags on show, and customers that move like people. View only: shop.js stays the rules.
// main.js calls buildRoom() when the zone is built, update() every frame and framing() for the camera.
// Models come from tools/art/shop.py (fix_*, good_*, shop_*); textures are drawn here on canvases.
import * as THREE from 'three';
import { loadLegends, legendModel } from './legend-models.js';
import { spawn, preload, release, keep, heroFile } from './models.js';   // release(): free what leaves the room; keep(): geometry shared by every tag
import { shopToWorld } from './game.js';
import * as D from './data.js';
import * as Shop from './shop.js';
import { rng, hashStr } from './rng.js';
import { LOFT } from './home.js';
import { doorOf } from './yard.js';                             // where the door to the yard is
import { buildShell, deptSigns, styleOf, SCHEMES, WALL_H, canvasTex, texRug, texBlob, texSoftRect, texGlow, texFeet, texSign, decal, prop, tick } from './shop-room.js';   // the room itself: walls, windows, decor, street
import { Batch, Tags } from './shop-batch.js';                 // shelves, stock and price tags, drawn together
import { receiptPrinter } from './shop-receipt.js';
import { dressAll } from './shop-labels.js';                   // preload + the printed labels
import { buildCatch } from './fish-models.js';
import { buildGood, hasGood } from './farm-goods.js';
import { buildDish } from './dish-models.js';
import { castersOf } from './cull.js';
import { holding } from './warm.js';
import { carry as carryInHands, npcRace } from './chars.js';   // a rigged customer holds what it picked in its two hands; staff come in every race

const STRIP = 0.8;        // decor strip behind the back walls' grid edge (nobody walks there)
const LAMP_Y = 4.3;       // the light of a lantern comes from well above it: a head or a rack right under it must not burn out
const LAMP_POOL = 6;      // real hanging-lamp lights in a big room (the nearest lanterns get them); a stall has three
const SHOP_ZOOM = 1.15;   // a floor too big to show whole at this zoom is followed instead (framing)
const BG = '#0c0a11';
// stock without a model of its own: what it is made of decides the package (tint part in its own colour)
const GEN = { dry: ['good_gen_box', 'good_gen_sack', 'good_gen_can', 'good_gen_jar'], chilled: ['good_gen_bottle', 'good_gen_carton', 'good_gen_jar'], produce: ['good_gen_crate'] };
const MAT_LOOK = [[/^myco_|mushroom/, 'shroom'], [/pine|wood$|bark$|_oak/, 'wood'], [/_ore$|coil|rebar|scrap$(?<!linen_scrap|burlap_scrap|velvet_scrap)/, 'ore'], [/ingot|_bar$/, 'bar'], [/quartz|amber|opal|garnet|sapphire|crystal|enamel/, 'gem'], [/hide|sinew|membrane/, 'hide'], [/_scrap|silk|weave|thread/, 'cloth'],
  [/thyme|sage|bloom|leaf|mint/, 'herb'], [/dust|essence|powder|salt|flux/, 'dust'], [/oil|varnish|vial|gel/, 'bottle'], [/stock$|^trade_/, 'crate'], [/flour/, 'sack']];
const GOOD_TINT = [[/^boneash_wood$/, '#ddd2bc'], [/^ember_oak$/, '#9a3414'], [/^lanternwood$/, '#f0c040'], [/honey|cider|oil|nectar|amber/, '#f0a418'], [/thyme|sage|bark|gill/, '#7fb04c'], [/pine|wood|oak/, '#c08850'], [/copper|garnet|ember|phoenix|cinder/, '#e8602c'], [/tin|iron|silver|quartz|enamel|bone/, '#c8d0dc'], [/frost|sapphire|snow|mint/, '#78c4f0'], [/grave|velvet|puff|indigo/, '#9a6ad0'], [/salt/, '#5fa0e0'], [/flour|linen|sinew|burlap/, '#e8cf8a'], [/moon|silk|gossamer|glimmer/, '#d0a8f4'], [/slime/, '#8ad84a'], [/spore/, '#b06ad8'], [/ecto/, '#58e0c8'], [/pepper/, '#e03a20'], [/truffle|button|morel|bracket/, '#a8703c'], [/chanterelle/, '#f0a030']];
const ARMOR_TINT = { cloth: '#8468c8', leather: '#a06c38', mail: '#8ea2bc', plate: '#d6dce6' };
const ROOM_MODELS = ['shop_wainscot', 'shop_crown', 'shop_post_hearthfolk', 'shop_window', 'shop_cabinet', 'shop_wallshelf', 'shop_barrel', 'shop_sacks', 'shop_crates', 'shop_baskets', 'shop_plant', 'shop_gumball', 'shop_clock', 'shop_menu', 'shop_poster_a', 'shop_poster_b', 'shop_poster_c', 'shop_poster_d', 'shop_pendant', 'shop_cauldron', 'shop_streetlamp', 'shop_planter', 'shop_sandwich', 'shop_corral', 'fix_cart', 'fix_door'];

// ---------------------------------------------------------------- state
let S = null;       // the room in view

// Compile the actual room light/material combinations while the player is outdoors.
// The staging scene never receives a frame and never replaces the active shop.
let prepared = false, staging = false;
// a room that is gone: free its instance buffers and keep late models out of it
function retire(room) { if (!room || room.dead) return; room.dead = true; for (const m of room.inst) m.dispose(); room.inst = []; room.batch?.dispose(); room.tags?.dispose(); }
export function prepareRoom({ renderer, camera, shop, race, owner, customerRace, target }) {
  if (prepared || !shop || !renderer.compileAsync) return;
  prepared = true;
  const idle = fn => globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 20);
  const queue = [() => texRug(styleOf(0, race, true)), () => texGlow(), () => texSoftRect()];
  const models = [...ROOM_MODELS, ...(race ? ['shop_post_' + race] : []), ...shop.fixtures.map(f => f.type), 'fix_sign_price', ...Object.keys(D.GOODS).map(id => 'good_' + id), 'customer_disguised', 'customer_villager__glimmerfae'];
  for (let i = 0; i < 4; i++) for (const base of ['customer_villager', 'customer_adventurer']) {
    models.push(heroFile(base, customerRace(shop.nextCust + i)));
  }
  const ready = dressAll(models);          // with their labels: goods, doors and signs outdoors use the same materials
  const next = () => {
    if (queue.length) { queue.shift()(); idle(next); return; }
    ready.then(async () => {
      const scene = new THREE.Scene(), zone = new THREE.Group();
      const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
      scene.add(zone, hemi, sun);
      const previous = S; let stage = null;
      staging = true;
      try { buildRoom({ scene, zone, hemi, sun, renderer, shop, mine: true, owner, race }); stage = S; }
      finally { S = previous; staging = false; }
      // The double-sided wings use a different character shader from a regular
      // shopper. Warm both variants before a customer reaches the door.
      zone.add(spawn('customer_villager', { race: 'glimmerfae' }), spawn('customer_disguised'));
      await new Promise(res => setTimeout(res)); // let models already in the GLB cache attach
      { const now = S; S = stage; try { syncFixtures(shop); } finally { S = now; } }        // and the stock on their slots
      await new Promise(res => setTimeout(res));
      while (holding()) await new Promise(res => setTimeout(res, 60)); await new Promise(res => setTimeout(res, 1500)); while (holding()) await new Promise(res => setTimeout(res, 60));      // the place you are entering comes first (warm.js)
      const old = renderer.getRenderTarget();
      let compiled;
      try { renderer.setRenderTarget(target()); compiled = renderer.compileAsync(scene, camera); }
      finally { renderer.setRenderTarget(old); }
      await compiled;
      release(zone); retire(stage);
    }).catch(e => console.warn('Shop shader warmup failed', e));
  };
  idle(next);
}

// ---------------------------------------------------------------- the room
export function buildRoom({ scene, zone, hemi, sun, renderer, shop, mine, owner, race, loft = false, weather = null, day = 0 }) {
  scene.background = new THREE.Color(BG);
  hemi.intensity = 0; sun.intensity = 0;            // the shop brings its own light (removed with the zone)
  const si = mine ? 0 : 1 + hashStr(String(owner || shop.owner || 'n')) % (SCHEMES.length - 1), st = styleOf(si, race, mine);
  const sd = hashStr(String(owner || shop.owner || 'shop')) + 3, r = rng(sd);
  const wx = weather ?? { mosskin: 1, tuskling: 0, glimmerfae: 2, brassborn: 1 }[race] ?? [1, 0, 2][sd % 3];      // what falls outside: 0 nothing, 1 rain, 2 snow
  const [x0, z0] = shopToWorld(0, 0), [x1, z1] = shopToWorld(shop.w, shop.d);
  const xW = x0 - STRIP, zN = z0 - STRIP, W = x1 - xW, Dp = z1 - zN;
  const root = new THREE.Group(); root.name = 'shop-room'; zone.add(root);
  if (!staging) retire(S);
  S = { printed: Shop.chargeCount(shop), inst: [], dead: false, put: null, signs: null, signSpots: null, signKey: null, st, shop, mine, zone, root, t: 0, fix: new Map(), fixGroup: null, lamps: [], spots: null, pool: [], focus: null, blobs: new Map(), cashier: null, cashierId: null, openSign: null, openState: null, x0, z0, x1, z1, queue: [], queueKey: null, motes: null, get shadows() { return !!renderer?.shadowMap?.enabled; }, race: race || null };   // race: whose capital the store stands in

  // ---- light: violet ambient, a warm key from the front left, a cold moon rim from the windows
  // big: how much bigger than a stall's 12 x 10 floor this one is across (1 for a stall, 4 for a grand house)
  const big = Math.max(1, Math.sqrt(shop.w * shop.d / 120)), half = Math.hypot(W, Dp) / 2 + 2;
  const amb = new THREE.HemisphereLight(0xb0a6e0, 0x4a3840, (big > 1.6 ? 1.75 : 2.0) + 0.45 * day); root.add(amb);
  const key = new THREE.DirectionalLight(0xffdfb4, big > 1.6 ? 1.75 : 2.5); key.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  key.position.copy(key.target.position).add(new THREE.Vector3(-5, 14, 9).setLength(Math.max(17.5, half + 6))); root.add(key, key.target);
  {      // the shadow box holds the whole floor (a stall's was 22 m across)
    const e = Math.max(11, half), c = key.shadow.camera;
    castersOf(key).castShadow = S.shadows; key.userData.shadowFull = big > 2 ? 4096 : 2048;      // the map's size at High: scenery.js fits it to the settings
    key.shadow.mapSize.set(big > 2 ? 4096 : 2048, big > 2 ? 4096 : 2048);
    c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 1; c.far = Math.max(40, key.position.distanceTo(key.target.position) + half + 4);
    key.shadow.bias = -0.0015; key.shadow.normalBias = 0.03;
  }
  const rim = new THREE.DirectionalLight(day > 0.5 ? 0xd4e0ff : 0x8fa6ff, 1.2 + 0.7 * day); rim.position.set((x0 + x1) / 2 + 9, 7, (z0 + z1) / 2 - 6); rim.target.position.copy(key.target.position); root.add(rim, rim.target);

  // ---- the room and the street (js/shop-room.js), and the way out to the yard (js/yard.js)
  const back = mine ? doorOf(shop, loft) : null;
  const [dx] = shopToWorld(shop.door + 0.5, 0), stall = shop.w * shop.d < 200;
  const { hot } = buildShell({ S, root, shop, st, r, xW, zN, x0, z0, x1, z1, dx, loft, weather: wx, day, back });
  if (back) yardDoor(root, back, { xW, zN, x0, z0 }, day);

  // ---- door, sign, the street (the loft upstairs has none: buildLoft puts the stairs there)
  if (!loft) {
  prop(root, 'fix_door', dx, 0, z1 + 0.15);
  const name = String(owner || shop.owner || 'YOUR').toUpperCase().slice(0, 14);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.46), new THREE.MeshBasicMaterial({ map: texSign([name + "'S", 'DAMNED GOODS'], { w: 512, h: 128, bg: '#3a2416', fg: '#f4dc98' }), color: 0xd8d0c0 }));
  sign.position.set(dx, 2.98, z1 + 0.15 + 0.112); root.add(sign);
  S.openSign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.3), new THREE.MeshBasicMaterial({ transparent: true })); S.openSign.position.set(dx - 0.48, 1.72, z1 + 0.15 + 0.06); root.add(S.openSign);
  decal(root, texRug(st), 1.8, 3.6, dx, z1 - 2.0, 0.012, { order: 2 }).material.color.set(0xd0c6bc);
  const mat = decal(root, texSign(['WELCOME', '(no refunds)'], { w: 256, h: 128, bg: '#3a2a22', fg: '#d8c090' }), 1.3, 0.62, dx, z1 + 0.86, -0.045, { order: 2 }); mat.material.color.set(0x9088a0);
  const special = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.82), new THREE.MeshBasicMaterial({ map: texSign(['BAT', 'WINGS', '2 for 5g'], { w: 192, h: 288, bg: null, fg: '#f4eed8', font: '"Comic Sans MS", "Segoe Print", cursive' }), transparent: true, opacity: 0.92 }));
  const sw = new THREE.Group(); sw.position.set(dx + 1.75, -0.06, z1 + 1.25); sw.rotation.y = -0.3; root.add(sw);
  special.position.set(0, 0.55, 0.165); special.rotation.x = -0.244; sw.add(special);
  const street = new THREE.PointLight(0xffb060, 9, 7, 1.8); street.position.set(dx - 2.5, 2.6, z1 + 1.7); root.add(street);
  }
  // a studio flat's shop: the stairs up to the loft in its back right corner (js/home.js HOME.stairs)
  if (shop.stairs) {
    const [sx, sz] = shopToWorld(shop.stairs[0] + 0.5, shop.stairs[1] + 0.2);
    prop(root, 'shop_stairs', sx, 0, z0 + 0.15, 0);
    const t = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.36), new THREE.MeshBasicMaterial({ map: texSign(['UPSTAIRS', '(home)'], { w: 256, h: 76, bg: '#3a2416', fg: '#f4dc98' }) }));
    t.position.set(sx - 1.15, 2.2, zN + 0.05); root.add(t);
  }

  // ---- lamp light: hanging lanterns with real light, sconces and cursed things with painted glow. A stall hangs
  // three; a bigger floor hangs one every ~11 m, every one with its pool of light on the floor, and a few real
  // lights (LAMP_POOL) go to the lanterns nearest the player (update()), so the shader stays the same size.
  const lampAt = (lx, lz, y, color, power, dist, pool) => {
    const l = new THREE.PointLight(color, power, dist, 1.7); l.position.set(lx, y, lz); root.add(l);
    const d = pool ? decal(root, texGlow(), pool, pool, lx, lz, 0.008, { color, opacity: 0.13, add: true }) : null;
    S.lamps.push({ l, d, base: power, ph: r() * 10, op: 0.13 });
  };
  const hang = loft ? [[0.32, 0.5], [0.76, 0.5]].map(([fx, fz]) => [x0 + shop.w * fx, z0 + shop.d * fz]) : stall ? [[0.24, 0.42], [0.74, 0.42], [0.5, 0.78]].map(([fx, fz]) => [x0 + shop.w * fx, z0 + shop.d * fz]) : [];
  if (!hang.length) {
    const cols = Math.max(2, Math.round(shop.w / 11)), rows = Math.max(2, Math.round(shop.d / 11));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) hang.push([x0 + shop.w * (i + 0.5) / cols, z0 + shop.d * (j + 0.45) / rows]);
  }
  for (const [lx, lz] of hang) S.put.add('shop_pendant', lx, 2.75, lz, r() * 3, 0.76);
  if (hang.length <= 3) for (const [lx, lz] of hang) lampAt(lx, lz, LAMP_Y, st.lamp, 30, 12, 6.5);
  else {          // every bigger floor has the same six lights (one shader for all of them)
    S.spots = hang.map(([lx, lz]) => ({ x: lx, z: lz, ph: r() * 10, d: decal(root, texGlow(), 6.5, 6.5, lx, lz, 0.008, { color: st.lamp, opacity: 0.2, add: true }), light: null }));
    for (let i = 0; i < LAMP_POOL; i++) { const l = new THREE.PointLight(st.lamp, 0, 12, 1.7); l.position.set(hang[i % hang.length][0], LAMP_Y, hang[i % hang.length][1]); root.add(l); S.pool.push({ l, spot: null, k: 0 }); }
  }
  if (hot) { lampAt(hot[0], hot[1], 1.3, hot[2], hot[2] === 0x66ff6a ? 4 : 6, 5.5, 3.4); S.lamps.at(-1).op = 0.2; }      // the hearth, or the cauldron
  // a big floor hangs a board over each department (syncFixtures words it by what stands under it)
  if (shop.w * shop.d > 400) {
    const cols = Math.max(2, Math.round(shop.w / 10)), rows = Math.max(1, Math.round(shop.d / 11)), cw = shop.w / cols, cd = shop.d / rows; S.signSpots = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const sx = x0 + cw * (i + 0.5), sz = z0 + cd * (j + 0.45) - 2.2; S.signSpots.push([sx, sz, cw, cd]); S.put.add('shop_deptsign', sx, 2.62, sz); }
  }
  S.put.done();

  // ---- dust in the air (more of it on a bigger floor, up to 400 motes)
  const n = Math.min(400, Math.round(90 * shop.w * shop.d / 120)), pos = new Float32Array(n * 3), seed = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = xW + r() * W; pos[i * 3 + 1] = 0.4 + r() * 2.6; pos[i * 3 + 2] = zN + r() * Dp; seed.push(r() * 6.28, 0.2 + r() * 0.5); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  S.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: texGlow(), color: 0xffe2b0, size: 0.07, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  S.motes.userData = { seed, base: pos.slice() }; S.motes.renderOrder = 5; root.add(S.motes);

  S.fixGroup = new THREE.Group(); S.fixGroup.name = 'shop-fixtures'; zone.add(S.fixGroup);
  S.batch = new Batch(S.fixGroup); S.tags = new Tags(S.fixGroup);
  syncFixtures(shop);
  return root;
}

// The back door, on the wall between the bays: the staff door's own model, with a sign and the light of the yard under it.
function yardDoor(root, back, { xW, zN, x0, z0 }, day) {
  const g = new THREE.Group(), n = back.wall === 'n'; g.position.set(n ? x0 + back.at : xW, 0, n ? zN : z0 + back.at); g.rotation.y = n ? 0 : Math.PI / 2; root.add(g);
  prop(g, 'shop_staffdoor', 0, 0, 0.02); dressAll(['shop_staffdoor']);
  const t = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.32), new THREE.MeshBasicMaterial({ map: texSign(['THE YARD'], { w: 256, h: 84, bg: '#2f4a24', fg: '#f0ecc4' }) })); t.position.set(0, 2.5, 0.1); g.add(t);
  decal(root, texRug({ rug: '#5a7a3c', rug2: '#d9c27a' }), 1.1, 0.7, ...(n ? [x0 + back.at, zN + 0.95] : [xW + 0.95, z0 + back.at]), 0.013, { order: 2 });
  decal(root, texGlow(), 2.2, 2.2, ...(n ? [x0 + back.at, zN + 0.7] : [xW + 0.7, z0 + back.at]), 0.014, { color: day > 0.5 ? 0xffefc0 : 0x8fa6e0, opacity: 0.2, add: true });
}

// ---------------------------------------------------------------- the loft upstairs in a studio flat (js/home.js)
// The shop room's walls, floor and lamps on the loft's small floor (no door or street: the stairs come up at the front),
// with a bed against the back wall, a desk and the bank chest. 
export function buildLoft({ scene, zone, hemi, sun, renderer, room, owner, race, weather = null, day = 0 }) {
  const root = buildRoom({ scene, zone, hemi, sun, renderer, shop: room, mine: true, owner, race, loft: true, weather, day });
  const at = (cx, cz) => shopToWorld(cx, cz);
  const [bx, bz] = at(LOFT.bed[0] + 1, LOFT.bed[1] + 1);           // the bed covers 2 x 2 cells
  const bed = new THREE.Group(); bed.position.set(bx, 0, bz); root.add(bed);
  bed.add(spawn('shop_bed'));
  const [cx, cz] = at(LOFT.chest[0] + 0.5, LOFT.chest[1] + 0.5);
  prop(root, 'shop_bank_chest', cx, 0, cz - 0.05, 0, 1.05); dressAll(['shop_bank_chest']);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34), new THREE.MeshBasicMaterial({ map: texSign(['BANK', 'CHEST'], { w: 256, h: 78, bg: '#3a2416', fg: '#f4dc98' }) }));
  const [, zN] = at(0, 0); tag.scale.setScalar(0.86); tag.position.set(cx + 0.2, 1.42, zN - STRIP + 0.1); root.add(tag);
  const [dx, dz] = at(LOFT.desk[0] + 0.5, LOFT.desk[1] + 0.5);
  prop(root, 'shop_desk', dx, 0, dz - 0.1, 0);
  const [px, pz] = at(LOFT.plant[0] + 0.5, LOFT.plant[1] + 0.5); prop(root, 'shop_plant', px, 0, pz, 0, 0.9);
  const [sx, sz] = at(room.door + 0.5, room.d);
  prop(root, 'shop_stairwell', sx, 0, sz + 0.55, Math.PI);                   // the stairs down to the shop
  const rug = decal(root, texRug(S.st), 1.7, 2.9, ...at(room.w / 2, room.d / 2 + 0.4), 0.012, { order: 2 }); rug.rotation.z = Math.PI / 2; rug.material.color.set(0xd0c6bc);
  return root;
}

// ---------------------------------------------------------------- what stands on a slot
const sceneCache = new Map();     // model name -> loaded scene (so stock can be cloned in the same frame)
const isFood = name => name.startsWith('fish_') || name.startsWith('dish_') || hasGood(name);
// a catch, a cooked dish or something off the farm: the models of js/fish-models.js, js/dish-models.js and js/farm-goods.js, laid down at shelf size
function foodScene(id) {
  const o = hasGood(id) ? buildGood(id) : id.startsWith('dish_') ? buildDish(id) : buildCatch(id), g = new THREE.Group(), box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), k = 0.34 / Math.max(size.x, size.z, size.y * 1.3, 0.01), c = box.getCenter(new THREE.Vector3());
  o.position.set(-c.x * k, -box.min.y * k, -c.z * k); o.scale.setScalar(k); g.add(o); g.traverse(m => { if (m.isMesh) { keep(m.geometry); m.castShadow = true; } });
  return g;
}
// the loaded scene of a model, now if it is here, else when it comes
function withScene(name, fn) {
  if (isFood(name) && !sceneCache.has(name)) sceneCache.set(name, foodScene(name));
  if (sceneCache.has(name)) { if (sceneCache.get(name)) fn(sceneCache.get(name)); return; }
  dressAll([name]).then(([res]) => {
    const other = !res.ok && name.startsWith('shop_gear_') && gearFallback(name);
    if (other) return withScene(other, scene => { sceneCache.set(name, scene); fn(scene); });
    sceneCache.set(name, res.ok ? res.scene : null); if (res.ok) fn(res.scene);
  });
}
const retint = (m, tint, tint2) => { const c = m.name === 'tint' ? tint : m.name === 'tint2' ? tint2 : null; return c ? tinted(m, c) : m; };
function unit(name, tint, tint2) {
  const g = new THREE.Group();
  withScene(name, scene => { const inst = scene.clone(true); if (tint || tint2) inst.traverse(m => { if (m.isMesh) m.material = retint(m.material, tint, tint2); }); g.add(inst); });
  return g;
}
const tintCache = new Map();
function tinted(m, color) { const k = m.uuid + color; if (!tintCache.has(k)) { const c = m.clone(); c.color.set(color); tintCache.set(k, c); } return tintCache.get(k); }
const GEAR_PIECE = { head: 'helm', feet: 'boots', ring_1: 'ring', ring_2: 'ring' }, SHELF_PIECE = /^(helm|shoulders|chest|hands|waist|legs|boots|neck|ring|trinket|sword|mace|dagger|great_weapon|wand|staff|shield|tome|relic|bow|thrown|lute|horn|drum)$/;
function gearModel(it) { const m = it.weaponType || GEAR_PIECE[it.slot] || it.slot || '', tier = Math.min(5, Math.max(1, Math.ceil((it.level || 1) / 5))); if (!SHELF_PIECE.test(m)) return 'bundle'; return m + (it.armorType ? (it.armorType === 'plate' ? '' : '_' + it.armorType) : tier > 1 ? '_' + tier : ''); }
// a display piece that has no file: the plain piece of its kind
const GEAR_OLD = { shoulders: 'chest', hands: 'bundle', waist: 'bundle', legs: 'bundle', neck: 'jewel', ring: 'jewel', trinket: 'jewel', tome: 'jewel', relic: 'jewel', sword: 'blade', mace: 'blade', dagger: 'blade', great_weapon: 'blade', thrown: 'blade', wand: 'staff', horn: 'lute', drum: 'lute' };
const gearFallback = name => { const p = name.slice('shop_gear_'.length), base = p.replace(/_(cloth|leather|mail|[2-5])$/, ''); return base !== p ? 'shop_gear_' + base : GEAR_OLD[p] ? 'shop_gear_' + GEAR_OLD[p] : null; };
function goodLook(item) {
  if (item.type === 'gear') {
    const m = gearModel(item);
    return { name: 'shop_gear_' + m, tint: D.RARITY[item.rarity]?.color || '#ffffff', tint2: ARMOR_TINT[item.armorType] || '#b9c2d0', gear: true };
  }
  const id = String(item.id || item.name || 'x'), g = D.GOODS[id], h = hashStr(id);
  if (isFood(id)) return { name: id, food: true };
  if (g) return { name: 'good_' + id };
  const of = item.type === 'mat' && MAT_LOOK.find(([rx]) => rx.test(id)), hit = GOOD_TINT.find(([rx]) => rx.test(id));
  return { name: of ? 'good_gen_' + of[1] : GEN.dry[h % GEN.dry.length], tint: hit ? hit[1] : '#' + new THREE.Color().setHSL((h % 360) / 360, 0.6, 0.58).getHexString() };
}
// where units and the tag sit, in the slot's own frame (x across, y up, z toward the customer)
const STACKS = { good_gen_can: 0.215, good_gen_cloth: 0.17, good_gen_bar: 0.095, good_gen_wood: 0.15, good_gen_crate: 0.16 };      // flat on top: a full slot piles a second layer
const LAYOUT = {
  fix_shelf: { spots: [[-0.105, 0.09], [0.105, 0.09], [-0.105, -0.1], [0.105, -0.1]], tag: [0, -0.054, 0.268], tilt: -0.35 },
  fix_fridge: { spots: [[-0.1, 0], [0.1, 0]], tag: [0, -0.05, 0.331], tilt: 0, tagScale: 0.8 },
  fix_bin: { spots: [[-0.09, 0.08], [0.09, 0.08], [-0.09, -0.09], [0.09, -0.09], [0, 0, 0.12]], pick: true, turn: true },
  fix_endcap: { spots: [[0, 0.05], [-0.16, -0.05], [0.16, -0.05]], pick: true },
  fix_armor_rack: { spots: [[0, 0]], tag: [0, -0.04, 0.13], tilt: 0, tags: { 2: [0, -0.04, 0.19], 3: [0, -0.04, 0.19] } },
};
// one soft patch, for the batch: made once per picture and look (its geometry is kept, so a new one a visit would pile up)
const patches = new Map();
const flatDecal = (tex, o) => {
  const k = tex.name + JSON.stringify(o || null); let g = patches.get(k);
  if (!g) { g = new THREE.Group(); decal(g, tex(), 1, 1, 0, 0, 0, o); keep(g.children[0].geometry); patches.set(k, g); }
  return fn => fn(g);
};
const stick = (() => { const g = new THREE.Group(), m = new THREE.Mesh(keep(new THREE.BoxGeometry(0.012, 0.3, 0.012)), new THREE.MeshStandardMaterial({ color: '#7a5030' })); g.add(m); return fn => fn(g); })();
// one slot's units and price tag, placed in the store by the slot's own frame (base)
function stockSlotView(sid, type, idx, s, base) {
  const it = s.item, L = LAYOUT[type] || LAYOUT.fix_shelf, look = goodLook(it), at = (o, m) => { o.updateMatrix(); return new THREE.Matrix4().multiplyMatrices(m || base, o.matrix); };
  const rr = rng(hashStr(String(it.uid || it.id)) + idx * 7);
  const spots = look.food ? [[0, 0.05], [0.01, -0.07, 0.02]] : L.spots, pile = !L.turn && STACKS[look.name], cap = pile ? spots.length * 2 : spots.length;
  const n = look.gear ? 1 : Math.max(1, Math.min(cap, it.qty || 1)), o = new THREE.Object3D(), ms = [];
  for (let k = 0; k < n; k++) {
    const sp = look.gear ? [0, 0] : spots[k % spots.length];
    o.position.set(sp[0] + (rr() - 0.5) * 0.02, (sp[2] || 0) + (k >= spots.length ? pile : 0), sp[1] + (rr() - 0.5) * 0.02);
    o.rotation.set(0, L.turn ? rr() * 6.28 : (rr() - 0.5) * 0.3, L.turn && k < 4 ? (rr() - 0.5) * 0.3 : 0);
    o.scale.setScalar(look.gear || look.food ? 1 : 0.92 + rr() * 0.06); ms.push(at(o));
  }
  S.batch.set(sid, look.name + (look.tint || '') + (look.tint2 || ''), ms, fn => withScene(look.name, fn), { material: m => retint(m, look.tint, look.tint2) });
  const band = it.type === 'gear' ? (D.RARITY[it.rarity]?.color || '#c8402f') : '#c8402f', t = new THREE.Object3D();
  if (L.pick) { t.position.set(0.12, 0.15, -0.025); S.batch.set(sid + 's', 'stick', [at(t)], stick); t.position.set(0.12, 0.34, -0.02); }
  else { const p = L.tags?.[idx] || L.tag; t.position.set(p[0], p[1], p[2]); t.rotation.x = L.tilt; t.scale.setScalar(L.tagScale || 1); }
  S.tags.set(sid, s.price + 'g', band, at(t));
}
function clearSlotView(sid) { S.batch.drop(sid); S.batch.drop(sid + 's'); S.tags.drop(sid); }

// ---------------------------------------------------------------- fixtures, kept in step with the shop without rebuilding what did not change
const slotSig = s => s.item ? `${s.item.uid}|${s.item.id || s.item.slot}|${s.item.qty || 1}|${s.price}|${s.item.rarity}` : '';
function addFixture(shop, f, key) {
  const fp = Shop.footprint(f.type, f.rot), [wx, wz] = shopToWorld(f.x + fp.w / 2, f.z + fp.d / 2);
  const rec = { key, id: f.id, sigs: [], slotM: [], ready: false, obj: null, extra: [], n: f.slots.length }, o = new THREE.Object3D();
  o.position.set(wx, 0, wz); o.rotation.y = f.rot * Math.PI / 2; o.updateMatrix(); const base = o.matrix.clone();
  const slotsOf = inst => {
    if (inst) inst.updateMatrixWorld(true);
    for (let i = 0; i < f.slots.length; i++) {
      const node = inst?.getObjectByName('slot_' + String(i + 1).padStart(2, '0'));
      if (node) rec.slotM[i] = new THREE.Matrix4().multiplyMatrices(base, node.matrixWorld);
      else { const n = f.slots.length, per = n > 4 ? n / 2 : n, row = n > 4 ? Math.floor(i / per) : 0, col = i % per; rec.slotM[i] = new THREE.Matrix4().makeTranslation(((col + 0.5) / per - 0.5) * D.FIXTURES[f.type].w * 0.85, 0.5 + row * 0.55, 0).premultiply(base); }
    }
    rec.ready = true;
  };
  if (f.type === 'fix_checkout') {                 // the tills are objects of their own (things get put on them); everything else is drawn in the batch
    const t = spawn(f.type, { onLoad: () => { rec.ready = true; } }); t.position.copy(o.position); t.rotation.y = o.rotation.y; t.userData.fixId = f.id; S.fixGroup.add(t); rec.obj = t; dressAll([f.type]);
  } else S.batch.set('f' + f.id, f.type, [base], fn => withScene(f.type, fn), { shadow: true }), withScene(f.type, slotsOf);
  const patch = (k, tex, w, d, x, z, y, look) => { o.position.set(x, y, z); o.rotation.y = 0; o.scale.set(w, 1, d); o.updateMatrix(); S.batch.set(k + f.id, k, [o.matrix.clone()], flatDecal(tex, look)); };
  patch('shade', texSoftRect, fp.w + 0.75, fp.d + 0.75, wx + 0.1, wz - 0.12, 0.016, { opacity: S.shadows ? 0.5 : 0.85, order: 3 });   // contact shade; the key light adds the cast shadow when shadow maps are on
  const [ox, oz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][f.rot % 4];
  if (f.type === 'fix_fridge') patch('chill', texGlow, 2.4, 2.4, wx + ox * 0.9, wz + oz * 0.9, 0.018, { color: 0x58e8ff, opacity: 0.2, add: true, order: 4 });
  if (f.type === 'fix_checkout') patch('till', texGlow, 3.2, 3.2, wx + ox * 0.3, wz + oz * 0.3, 0.018, { color: 0xffc070, opacity: 0.2, add: true, order: 4 });
  return rec;
}
function dropFixture(rec) {
  for (let i = 0; i < rec.n; i++) clearSlotView(rec.id + ':' + i);
  for (const k of ['f', 'shade', 'chill', 'till']) S.batch.drop(k + rec.id);
  if (rec.obj) { release(rec.obj); S.fixGroup.remove(rec.obj); }
}
export const debugRoom = () => S;          // tools/art/shop-shots2.mjs
export function syncFixtures(shop) {
  if (!S || S.shop !== shop) return S?.fixGroup || null;
  const seen = new Set();
  for (const f of shop.fixtures) {
    seen.add(f.id);
    const key = `${f.type}:${f.x},${f.z},${f.rot}`;
    let rec = S.fix.get(f.id);
    if (rec && rec.key !== key) { dropFixture(rec); rec = null; }
    if (!rec) { rec = addFixture(shop, f, key); S.fix.set(f.id, rec); }
    if (!rec.ready) continue;
    for (let i = 0; i < f.slots.length; i++) {
      const sig = slotSig(f.slots[i]);
      if (rec.sigs[i] === sig) continue;
      rec.sigs[i] = sig;
      const sid = f.id + ':' + i; clearSlotView(sid);
      if (f.slots[i].item) stockSlotView(sid, f.type, i, f.slots[i], rec.slotM[i]);
    }
  }
  for (const [id, rec] of S.fix) if (!seen.has(id)) { dropFixture(rec); S.fix.delete(id); }
  S.batch.flush(); S.tags.flush();
  if (S.signSpots) { const k = shop.fixtures.map(f => f.type + f.x + ',' + f.z).join(); if (k !== S.signKey) { S.signKey = k; deptSigns(S, shop, S.signSpots); } }
  // painted feet on the floor where the queue for the first till stands (shop.js queueSpot)
  const co0 = Shop.checkouts(shop)[0], qk = co0 ? shop.fixtures.map(f => `${f.type}${f.x},${f.z},${f.rot}`).join() : '';
  if (qk !== S.queueKey) {
    S.queueKey = qk;
    for (const m of S.queue) { release(m); S.fixGroup.remove(m); }
    S.queue = [];
    const acc = co0 && Shop.accessCell(shop, co0);
    const occ = Shop.occupied(shop);
    if (acc) for (let n = 0; n < 4 && acc[1] + n < shop.d && !occ.has(acc[0] + ',' + (acc[1] + n)); n++) { const [wx, wz] = shopToWorld(acc[0] + 0.5, acc[1] + 0.5 + n); S.queue.push(decal(S.fixGroup, texFeet(), 0.56, 0.56, wx, wz, 0.014, { opacity: 0.55 - n * 0.09, order: 2 })); }
  }
  // A clerk greets visitors. Only a real hire can run a player's own till.
  const clerk = shop.cashier || (!S.mine && {id:'visitor-clerk',model:'staff_cashier'});
  const co = clerk ? Shop.checkouts(shop)[0] : null, cid = co ? `${clerk.id}:${co.x},${co.z},${co.rot}` : null;
  if (cid !== S.cashierId) {
    if (S.cashier) { release(S.cashier); S.fixGroup.remove(S.cashier); S.cashier = null; }
    S.cashierId = cid;
    if (co) {
      const fp = Shop.footprint(co.type, co.rot), angle = co.rot * Math.PI / 2;
      const [wx, wz] = shopToWorld(co.x + fp.w / 2, co.z + fp.d / 2);
      // Stand behind the keys in the same local frame as the receipt slot.
      const dx = 0.103, dz = -0.79;
      S.cashier = spawn(clerk.model || 'staff_cashier', { race: npcRace('staff:' + clerk.id, S.race) }); S.cashier.position.set(wx + dx * Math.cos(angle) + dz * Math.sin(angle), 0, wz + dz * Math.cos(angle) - dx * Math.sin(angle));
      S.cashier.rotation.y = angle + 0.21;
      S.fixGroup.add(S.cashier);
    }
  }
  return S.fixGroup;
}

// ---------------------------------------------------------------- every frame: flicker, dust, customers, the door sign
const MOVING = new Set(['enter', 'walk', 'out']);
export function update(dt, { shop, objs, visiting = false, register = false }) {
  if (!S || S.shop !== shop) return;
  S.t += dt;
  const t = S.t;
  syncFixtures(shop);
  // The queue and both payment lanes use the first checkout (shop.js).
  const till = shop.fixtures.find(f => f.type === 'fix_checkout');
  const charges = Shop.chargeCount(shop);
  if (!till) S.printed = charges;
  for (const f of shop.fixtures) if (f.type === 'fix_checkout') {
    const rec = S.fix.get(f.id);
    if (!rec || !rec.ready) continue;
    const due = f === till ? charges - S.printed : 0;
    if (due > 0) {
      rec.print ||= receiptPrinter(rec.obj);
      S.printed = charges;
    }
    rec.print?.(dt, due);
    if (register && !rec.till) {
      rec.till = legendModel('leg_register_first_sale');
      if (!rec.till) { loadLegends(); continue; }
      // Fits over the baked register and stays in the counter's local frame.
      rec.till.node.position.set(.56, .92, -.02);
      rec.obj.add(rec.till.node);
    }
    if (rec.till) {
      rec.till.node.visible = register;
      if (register) rec.till.animate(t);
    }
  }
  const flicker = ph => 1 + 0.05 * Math.sin(t * 9 + ph) + 0.035 * Math.sin(t * 23.7 + ph * 3) + 0.03 * Math.sin(t * 3.1 + ph);
  for (const L of S.lamps) { const f = flicker(L.ph); L.l.intensity = L.base * f; if (L.d) L.d.material.opacity = L.op * f; }
  if (S.spots) {          // a big floor: the six real lights go to the lanterns nearest the player and fade in where they land
    if (!(S.nearT > 0)) {
      S.nearT = 0.25;
      const [fx, fz] = S.focus || [(S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2];
      const near = S.spots.map(s => [Math.hypot(s.x - fx, s.z - fz), s]).sort((a, b) => a[0] - b[0]).slice(0, LAMP_POOL).map(x => x[1]);
      const keep = new Set(near), lit = new Set(S.pool.filter(p => p.spot && keep.has(p.spot)).map(p => p.spot));
      const idle = S.pool.filter(p => !p.spot || !keep.has(p.spot));
      for (const s of near) if (!lit.has(s)) { const p = idle.shift(); if (!p) break; p.spot = s; p.k = 0; p.l.position.set(s.x, LAMP_Y, s.z); }
    }
    S.nearT -= dt;
    for (const p of S.pool) { p.k = p.spot ? Math.min(1, p.k + dt * 2) : 0; p.l.intensity = p.spot ? 46 * flicker(p.spot.ph) * p.k : 0; }
    for (const s of S.spots) s.d.material.opacity = 0.24 * flicker(s.ph);
  }
  tick(t);                 // the weather behind the panes and on the street
  if (S.motes) {
    const p = S.motes.geometry.attributes.position, { seed, base } = S.motes.userData;
    for (let i = 0; i < p.count; i++) { const ph = seed[i * 2], sp = seed[i * 2 + 1]; p.array[i * 3] = base[i * 3] + Math.sin(t * sp * 0.5 + ph) * 0.35; p.array[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * sp * 0.33 + ph * 2) * 0.25; p.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * sp * 0.4 + ph) * 0.35; }
    p.needsUpdate = true;
  }
  const open = visiting || shop.open;
  if (S.openState !== open) {
    S.openState = open;
    S.openSign.material.map = texSign([open ? 'OPEN' : 'CLOSED'], { w: 256, h: 128, bg: '#1a1410', fg: open ? '#9dff8a' : '#ff6a5a', glow: open ? '#4dff5a' : '#ff3020' });
    S.openSign.material.needsUpdate = true;
  }
  if (S.cashier) { const h = S.cashier.children[0]; if (h) h.rotation.y = 0.14 * Math.sin(t * 0.6); if (!S.cashier.userData.char) S.cashier.userData.update?.(dt); }
  // customers: a step in their walk, a lean at the shelf, what they picked in their hands
  const live = new Set();
  for (const c of shop.customers) {
    const o = objs.get('c' + c.id); if (!o) continue;
    live.add('c' + c.id);
    const h = o.children[0], a = o.userData.sv || (o.userData.sv = { ph: (c.id * 1.7) % 6.28, walk: 0, lean: 0, hop: 0 });
    const moving = (MOVING.has(c.state) || c.state === 'queue' || c.state === 'toQueue') && c.path && c.path.length > 0;
    const rigged = !!o.userData.char;                    // chars.js walks and idles the rigged ones; here only what the shop adds
    a.walk += ((moving && !rigged ? 1 : 0) - a.walk) * Math.min(1, dt * 10);
    a.lean += ((c.state === 'look' ? 1 : 0) - a.lean) * Math.min(1, dt * 6);
    a.hop = c.emote?.type === 'paid' || c.emote?.type === 'cheap' ? Math.min(1, a.hop + dt * 6) : Math.max(0, a.hop - dt * 4);
    a.ph += dt * (moving ? 10.5 : 2.2);
    o.position.y = a.walk * Math.abs(Math.sin(a.ph)) * 0.07 + a.hop * Math.abs(Math.sin(t * 9)) * 0.14;      // a happy hop (the group, not the holder: chars.js reads the holder)
    if (h) {
      h.rotation.z = a.walk * Math.sin(a.ph) * 0.07 + (c.state === 'queue' && !moving ? 0.03 * Math.sin(t * 0.9 + c.id) : 0);
      h.rotation.x = a.lean * (0.13 + 0.05 * Math.sin(t * 3 + c.id)) + (c.emote?.type === 'robbery' ? -0.12 : 0);
      h.rotation.y = a.lean * 0.3 * Math.sin(t * 1.3 + c.id * 2);
    }
    if (!rigged) o.userData.play?.(moving ? 'walk' : 'idle');
    const carryKey = c.carrying ? String(c.carrying.uid || c.carrying.id) : null;
    if (a.carryKey !== carryKey) {
      if (a.carry) { if (a.inHands) carryInHands(o, null); a.carry.parent?.remove(a.carry); a.carry = null; a.inHands = false; }
      a.carryKey = carryKey;
      if (c.carrying) { const look = goodLook(c.carrying); a.carry = unit(look.name, look.tint, look.tint2); a.carry.position.set(0.02, 0.86, 0.36); a.carry.scale.setScalar(0.85); (h || o).add(a.carry); }
    }
    if (a.carry && rigged && !a.inHands) a.inHands = carryInHands(o, a.carry);   // into the hands once the model is in (the spot at the chest above is the stand-in until then)
  }
  // soft shadows under everyone on the floor
  for (const [k, o] of objs) {
    if ((k[0] === 'c' && !live.has(k)) || o.userData.char || S.shadows) continue;      // rigged characters bring their own; shadow maps replace the rest
    let b = S.blobs.get(k);
    if (!b) { b = decal(S.root, texBlob(), 1.25, 1.25, 0, 0, 0.02, { order: 3 }); S.blobs.set(k, b); }
    b.position.x = o.position.x + 0.05; b.position.z = o.position.z - 0.05; b.visible = o.visible;
  }
  for (const [k, b] of S.blobs) if (!objs.has(k) || S.shadows) { release(b); S.root.remove(b); S.blobs.delete(k); }
}

// ---------------------------------------------------------------- camera: hold the whole room, lean toward the player
// A stall (and anything that fits at SHOP_ZOOM) is held whole. A bigger floor would shrink everyone to ants, so the
// camera holds SHOP_ZOOM and follows the player instead, kept inside the room: it never shows more of the dark
// outside than a whole-room view does (the street at the door, a strip past the cut-away walls).
export function framing(hero, aspect, view = 24) {
  if (!S) return null;
  S.focus = [hero.x, hero.z];
  const cx = (S.x0 - STRIP + S.x1) / 2, cz = (S.z0 - STRIP + S.z1) / 2, w = S.x1 - S.x0 + STRIP, d = S.z1 - S.z0 + STRIP;
  const span = (w + d) * Math.SQRT1_2;
  const needW = span + 2.5, needH = span * 0.735 + WALL_H * 0.68 + 3.4;
  const zoom = Math.min(view * aspect / needW, view / needH) * 1.06;
  // up the screen is (-x, -z): shift the aim a little that way so the back walls fit under the top bar
  if (zoom >= SHOP_ZOOM) return { x: cx + (hero.x - cx) * 0.3 - 0.75, z: cz + (hero.z - cz) * 0.3 - 0.75, zoom };
  // screen axes on the floor: right is (x - z) / sqrt 2, up is -(x + z) / sqrt 2 (foreshortened by the pitch: a
  // screen half-height of h metres covers h / 0.735 on the floor, the needH factor above)
  const toU = (x, z) => (x - z) * Math.SQRT1_2, toV = (x, z) => -(x + z) * Math.SQRT1_2;
  const xs = [S.x0 - STRIP, S.x1 + 1.2], zs = [S.z0 - STRIP, S.z1 + 2.2];
  const us = xs.flatMap(x => zs.map(z => toU(x, z))), vs = xs.flatMap(x => zs.map(z => toV(x, z)));
  const hu = view * aspect / SHOP_ZOOM / 2, hv = view / SHOP_ZOOM / 2 / 0.735;
  const clamp = (a, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, a)));
  const u = clamp(toU(hero.x, hero.z), Math.min(...us) + hu, Math.max(...us) - hu);
  const v = clamp(toV(hero.x, hero.z), Math.min(...vs) + hv, Math.max(...vs) - hv + WALL_H);      // the back walls stand up above their floor line
  S.batch.look(u, v, hu * 1.3 + 3, hv * 1.3 + 4);          // only what is near the picture gets drawn (with room for the wheel zoom)
  return { x: (u - v) * Math.SQRT1_2, z: (-u - v) * Math.SQRT1_2, zoom: SHOP_ZOOM };
}
