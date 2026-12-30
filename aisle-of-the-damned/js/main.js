// Aisle of the Damned: the browser client. Renders game.js with three.js (isometric camera), wires input,
// the HUD and panels, and exposes window.__ad test hooks.
import * as THREE from 'three';
import { spawn, preload, heroFile, release, status as modelStatus } from './models.js';
import { driveAnim, heavyStep } from './monanim.js';
import * as Opening from './ui-opening.js';
import { createGame, standingIn, TOWN, CITY, shopToWorld, worldToShop } from './game.js';
import { standing } from './clearance.js';
import { topOf as rockTop } from './perch.js';
import * as City from './city.js';
import { TRADES } from './market.js';
import { marketFigure } from './market-view.js';
import * as UIBack from './ui-buyback.js';     // the Buy back page of a shop counter (js/buyback.js)
import * as UIProp from './ui-property.js';   // the property panel and the Property page (js/ui-property.js)
import * as D from './data.js';
import * as Shop from './shop.js';
import { ECON, hireFee, rentPerDay, wagesPerDay, PROPERTY } from './economy.js';
import * as ShopView from './shop-view.js';
import * as YardView from './yard-view.js';      // the yard behind your building (js/yard.js: its rules)
import { backDoor } from './yard.js';
import * as Bag from './bag.js';
import * as Cart from './cart.js';
import * as Corpse from './corpse.js';
import * as Home from './home.js';
import * as F from './fight.js';
import { createVfx } from './vfx.js';
import * as W from './world.js';
import * as I from './items.js';
import * as Craft from './crafting.js';
import { TILE } from './dungeon.js';
import * as Net from './online.js';
import { connectField, exposed } from './field-session.js';
import { ghostFigure, OVER_GROUND } from './ghost-view.js';
import { createGhostFlight } from './ghost-flight.js';      // how a ghost flies, to look at (js/fly.js: the rules)
import { PLAZA_R } from './zone.js';
import { lakeRadius } from './water.js';
import { resolvePin, exitToward } from './questnav.js';
import { createForward } from './forward.js';   // the auto-run key (~): keep running
import { attachFollow, FOLLOW as FOLLOW_RULES } from './follow.js';
import { attachAutoRun, pickFor, turnToward } from './autorun.js';   // a click on the quest arrow runs there
import { questMobs, spawnHint, distanceToSpawn, RESPAWN } from './camps.js';
import { COMBAT, otherVersion } from './classes.js';
import { localChart } from './ui-local-map.js';
import { caveMap } from './ui-cave-map.js';
import { init as initPvP } from './pvp.js';
import { fieldBar, hasSight, sneakMove } from './field-kits.js';
import { moveIcon, moveHint, moveStats } from './ui-pvp.js';
import * as UI from './ui.js';
import * as Env from './scenery.js';
import { directions } from './map-coast.js';
import { dressCity, houseModel, cityFloor, cityWalls } from './scenery-city.js';
import { createPortraits } from './ui-portraits.js';   // live unit-frame portraits (render-to-texture head shots)
import * as Chars from './chars.js';        // the fight's events pose the characters (which skill, which blow)
import * as Cave from './cave.js';
import { wayOut, wayOff, touches } from './cam-solid.js';
import { createRig, MODES } from './camrig.js';   // the camera rig: from above, behind the hero, through its eyes
import * as UIOrders from './ui-orders.js';      // the order wheel and the marks (js/orders.js)
import * as UIWay from './ui-waypoints.js';      // the pins of the waypoints (js/waypoints.js)
import * as UIHover from './ui-hover.js';      // the pointer over somebody, and skills cast on them
import { createOrdersView } from './orders-view.js';
import { createLook } from './cam-input.js';     // turning the camera with the mouse
import { createFpBody } from './fp-body.js';     // the hero's own hands in first person
import { Body, flightAt, landing as kneesFor, topOf as crest, FAR as PUT, DOWN_AT } from './leap-view.js';      // over the edge of a cliff: how high everybody is drawn
import * as Jump from './jump.js';               // the jump: its height, its moments (the game's rules for it: G.jump)
import { under } from './pick.js';                // what is under the pointer, seen from the ground
import { outdoorSurface } from './nav.js';
import { createQuestView } from './dungeon-quests-view.js';      // the jobs of a dungeon: their things in the world
import { createCrossingView } from './crossing-view.js';      // walking over a border, as it looks
import * as UIJobs from './ui-dungeon-quests.js';                 // ... and on the screen
import { createAudio } from './audio.js';
import { createSiegeUI } from './siege/ui.js';      // the siege endgame (docs/SIEGE.md): windows and HUD,
import { createSiegeView } from './siege/view.js';      // portals, keeps, warbands and the Understock as they look,
import { attachAdmin } from './siege/admin.js';      // and the developer's menu for it (local world only)
import * as UIDebug from './ui-debug.js';     // F9 debug menu with ?debug: look sliders, teleports, cheats (js/ui-debug.js)
import { createLandView } from './land-view.js';
import { createFolkView } from './townsfolk-view.js';   // townsfolk and gate guards near the camera (js/townsfolk.js)
import * as UIGoods from './ui-goods.js';   // the words on farm goods and wood, supplies and dishes in groups
import * as UIFish from './ui-fishing.js';   // Fishing and Cooking: the panel, the eating bar, the craft window's pages (js/ui-fishing.js)
import { createStockView, farmSection } from './livestock-view.js';
UIFarm.sections.animals = farmSection;
import { Track, legsFor, wrap as wrapAngle } from './strafe.js';
import { createSwimView, surfaceOf, dip } from './swim-view.js';
import { lieAt } from './footing.js';
import { createFishingView } from './fishing-view.js';   // the rod, the bobber, the camp fire (js/fishing-view.js)
import * as UIFarm from './ui-farm.js';       // the card at a bed, the seed picker, the Farming page (js/ui-farm.js)
import { createFarmView } from './farm-view.js';   // what grows in the yard (js/farm-view.js)
import { isCart, rollCart } from './cart-rig.js';   // the Cart Golem rolls and steers like a shopping cart
import { createZoneCover } from './zone-cover.js';
import * as Warm from './warm.js';             // a new place waits for its shaders instead of freezing
import * as Simple from './simple.js';                    // a crowd's simpler figures
import * as Lod from './lod.js';                          // scenery's
import * as Details from './lod-models.js';               // houses' and monsters'
import * as Batches from './lod-batch.js';                // what fills a town
import { initWildView, WILD_KINDS } from './wild-view.js';
import { NODE_LOOK } from './wild.js';
import { hasGood, groundGood } from './farm-goods.js';
import { buildPatch, buildMushroom } from './mushroom-models.js';   // the wild mushrooms on the ground
import { hashStr } from './rng.js';
import * as UITrade from './ui-trade.js';
import * as UIWork from './ui-commission.js';   // the crafting orders of the agents
import { createSocial } from './social.js';      // groups, whispers, friends, syndicates (js/ui-social.js draws them)
import * as Social from './ui-social.js';
import { createCrew } from './group.js';      // your group as one list, players and companions alike (js/ui-group.js draws it)
import * as Group from './ui-group.js';
import * as Plan from './ui-plan.js';      // "what are we doing?" (js/group-plan.js)
import * as UITravel from './ui-travel.js';   // the Loading Dock window and the trolley under the hero (js/ui-travel.js)   // sound: the adaptive score, ambience and every effect, all synthesized (js/audio*.js)

const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

UI.init();
// Local development and render tests use the offline world by default.
if (['vibecodedslopware.com', 'www.vibecodedslopware.com', 'vibecodedslopware.vercel.app'].includes(location.hostname)) {
  window.AOTD_SUPABASE = {
    url: 'https://rnvbhpuuefctidhzckzd.supabase.co',
    key: 'sb_publishable_62M8DbLWk6FHGopl4NLiXg_j08SGsqj',
  };
}
await Net.init();
const URLP = new URLSearchParams(location.search);   // tests: ?seed=N fixes the game seed, ?frozen starts with the real-time sim held (see __ad.freeze)
const G = createGame({ seed: Number(URLP.get('seed')) || (Date.now() % 100000) + 1 });
window.addEventListener('pagehide', G.saveLocal);
document.addEventListener('visibilitychange', () => { if (document.hidden) G.saveLocal(); G.share.hide(document.hidden); });      // a shared dungeon does not wait for a page nobody looks at
window.addEventListener('pagehide', () => G.share.quit());
G.ui = null;
UIProp.init({ G, num: UI.num, confirm: confirmBox });

// ---------------------------------------------------------------- three setup
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });      // only the finished picture is drawn to the canvas: its edges are smoothed before that (scenery-post.js)
renderer.debug.checkShaderErrors = !window.AOTD_SUPABASE && !/[?&]nolog\b/.test(location.search);      // reading every program's log back is a wait of its own: the tests do it, players need not
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const VIEW = 24;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
const RIG = createRig({ camera, view: VIEW });   // js/camrig.js. RIG.zoom = the player's wheel zoom, RIG.fightZoom = extra zoom-out for a framed fight
const CAM_DIR = RIG.dir;
// How much of the straight way between two points is open, 0..1: the rock and the roof of a cave, the buildings outdoors
// (trees and rocks only thin out in front of the hero: scenery-scatter.js seeThrough).
// (housesOf: is this spot clear of them by a hand's breadth?; .wide: by a head's)
const HOUSE_H = 5.5, roofH = () => (G.mode !== 'field' || !G.zone?.siege ? HOUSE_H : G.zone.indoor ? 60 : 12), houses = new WeakMap(), housesOf = zone => { let f = houses.get(zone); if (!f) { const boxes = (zone.boxes || []).filter(b => !b.low && !b.cliff && !(b.thin && b.h < 2)); houses.set(zone, f = outdoorSurface([], 1e5, 1e5, 0.2, { boxes })); f.wide = outdoorSurface([], 1e5, 1e5, 0.32, { boxes }); } return f; };
const inOpen = () => G.mode === 'field' || G.mode === 'town' || (G.mode === 'yard' && !!G.yard), solidZone = () => (G.mode === 'town' ? CITY : G.mode === 'yard' ? G.yard.zone : G.zone);      // the yard's own house is a building like any other
RIG.clear = (x0, y0, z0, x1, y1, z1, plan) => {
  const cave = G.mode === 'dungeon' && G.floor?.cave ? G.floor : null, out = !cave && inOpen() ? housesOf(solidZone()) : null;
  if (!cave && !out) return 1;
  const land = out ? LANDV.open(x0, y0, z0, x1, y1, z1) : 1;      // a hillside, the face of a cliff
  if (out && G.flight.on) return land;      // a ghost goes through houses, and the camera with it
  if (out && out.clearLine(x0, z0, x1, z1)) return land;
  const n = Math.max(6, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / (out ? 0.1 : 0.3)));
  // the great things of a cave (a throne, a furnace) are walls to a camera as well; the small ones only thin out
  const big = cave ? cave.props.filter(p => p.r >= 1.2 && Math.hypot(p.x - x0, p.z - z0) > p.r && Math.min(Math.hypot(p.x - x0, p.z - z0), Math.hypot(p.x - x1, p.z - z1)) < p.r + 8) : [];
  // rock may lean over the way: a look can say how much room there really is at a spot, metres (free() in its build), and the camera stays on this side of it
  const room = cave && !plan && env.S.cave?.free, tight = room ? Math.min(0.5, Math.max(0.12, room(x0, y0, z0) - 0.15)) : 0;
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), flat = cave?.screens?.filter(p => Math.min(Math.hypot(p.x - x0, p.z - z0), Math.hypot(p.x - x1, p.z - z1)) < 9) || [];      // shelves in rows are, too, but never nearer than over the shoulder
  const solid = cave && !plan && env.S.cave?.solid, far = solid ? wayOut(solid, x0, y0, z0, x1, y1, z1) : 1, edge = solid ? 0.1 : 0.35;      // the walls as they are drawn, not as the plan has them (cam-solid.js)
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
    if (cave ? Cave.rockAt(cave, x, z) < edge || Cave.ceilingAt(cave, x, z) - 0.35 < y || (room && t * len > 0.8 && room(x, y, z) < tight) || big.some(p => y < p.r * 2.4 && Math.hypot(p.x - x, p.z - z) < p.r + 0.3) || (t * len > 2.2 && flat.some(p => { const a = x - p.x, b = z - p.z; return y < p.h && Math.abs(a * p.c - b * p.s) < p.hx + 0.15 && Math.abs(a * p.s + b * p.c) < p.hz + 0.15; })) : y < roofH() + LANDV.at(x, z) && !out(x, z)) return Math.min(far, land, (i - 1) / n);
  }
  return Math.min(far, land);
};
RIG.inside = (x, y, z) => {
  if (G.mode === 'dungeon' && G.floor?.cave) { const solid = env.S.cave?.solid; return Cave.rockAt(G.floor, x, z) < 0.1 || Cave.ceilingAt(G.floor, x, z) - 0.2 < y || (!!solid && touches(solid, x, y, z)); }
  const up = LANDV.at(x, z); if (up && y < up + 0.1) return true;
  return inOpen() && !G.flight.on && y < roofH() + up && !housesOf(solidZone())(x, z);
};
RIG.off = (x, y, z) => {
  if (G.mode === 'dungeon') { const solid = G.floor?.cave && env.S.cave?.solid; return solid ? wayOff(solid, x, y, z, Cave.gradient(G.floor, G.floor.rock, x, z)) : null; }
  const out = inOpen() && !G.flight.on && housesOf(solidZone()).wide; if (!out || out(x, z)) return null;
  for (let t = 0.1; t <= 0.6; t += 0.05) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, dx = Math.sin(a) * t, dz = Math.cos(a) * t; if (out(x + dx, z + dz)) return [dx, dz]; }      // (in town one can stand with his nose on a house)
  return null;
};
RIG.ground = (x, z) => (inOpen() ? (env.heightAt?.(x, z) || 0) + LANDV.at(x, z) : 0);
const inPlace = () => RIG.lens !== 'classic';      // seen from the ground, not from above
/** Is this point behind a wall, seen from the camera? (Only from the ground: from above the rock is cut away.) */
const walled = (x, y, z) => inPlace() && RIG.clear(camera.position.x, camera.position.y, camera.position.z, x, y + LANDV.at(x, z), z, true) < 0.97;
const hemi = new THREE.HemisphereLight(0xfff2dd, 0x40304a, 1.6);
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(20, 40, 10);
scene.add(hemi, sun, sun.target);
const env = Env.init({ renderer, scene, camera, hemi, sun, whoIn: standingIn });   // frame pipeline, light, time of day, scenery (scenery.js)
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  RIG.project();
}
addEventListener('resize', resize); resize();

const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
let zone = null, zoneMode = null, zoneKey = '';
const objs = new Map();      // entity/customer id -> Object3D
const heroObj = () => objs.get('e' + G.hero?.id), bodyOf = o => o?.userData.body;
const extras = new Map();    // ground loot, chests, nodes, corpses ...
// hills and cliffs: play is flat, the picture is not (js/land-view.js, docs/TERRAIN.md)
const LANDV = createLandView({ scene, G, roots: () => [zone, scene.getObjectByName('wild')] }); camera.userData.grounded = true;
const SIEGEV = createSiegeView({ THREE, scene, camera, G, landAt: (x, z) => LANDV.at(x, z), env, RIG });
env.aloft = () => (G.flight.on ? Math.max(0, G.flight.over) : 0);
env.landUnder = (x, z) => { const b = bodyOf(heroObj()); return b?.air ? b.y : LANDV.at(x, z); };
{ const draw = env.render; env.render = (dt, hero, live) => { LANDV.up(hero); try { return draw.call(env, dt, hero, live); } finally { LANDV.down(); } }; }      // everything stands on its hill for the picture, whoever asks for it
const FX = createVfx({ scene, camera, G, objOf: id => objs.get('e' + id), landAt: LANDV.at, quality: () => (env.rich ? 'high' : 'low'), amount: () => env.gfx().fx });   // js/vfx.js: every effect, floating text, shake, hitstop
const FP = createFpBody({ scene, camera, renderer });      // the hero's own hands in first person (js/fp-body.js)
const PORT = createPortraits({ renderer, objOf: id => objs.get('e' + id), soft: !!env.state?.().software });
const FOLKV = createFolkView({ scene, heightAt: (x, z) => env.heightAt?.(x, z) || 0 });
const SWIMV = createSwimView({ scene, env, G, objOf: id => objs.get('e' + id), sound: (id, x, z, gain) => AUD.play(id, { x, z, gain }) });      // bodies in the water: how deep they sit, wakes, rings, splashes
const FISHV = createFishingView({ scene, G, camera, env, viewOf: () => (inPlace() ? camera.top - camera.bottom : VIEW / RIG.effective) });
const CROSSV = createCrossingView({ G, env, RIG, renderer, scene, camera, spawn, release, town: TOWN });      // over a border on foot (js/crossing-view.js)
const JOBSV = createQuestView({ scene, G, spawn, release, camera, mode: () => RIG.mode, twist: () => objs.get('e' + G.hero?.id)?.userData.char?.twist || 0, sees: (x, z) => env.S.cave?.sees(x, z) ?? true });
const FISHUI = UIFish.init({ G, UI, project: toScreen, bobber: v => FISHV.bobber(v) });
const FARMV = createFarmView({ G }), FARMUI = UIFarm.init({ G, UI, confirm: (...a) => confirmBox(...a) });
const AUD = createAudio({ G, camera, env, Prefs: UI.Prefs, shopToWorld });   // listens to G.fx, the log, the zone and the till (js/audio.js); window.__aud
UI.Settings.init({ env, rescale: UI.applyScale, feel: o => FX.setFeel(o) });   // settings window: graphics tier, UI size, shake and hit-pause strength, nameplates, keys (js/ui-settings.js)
const STOCKV = createStockView({ scene, G, objs, camera, env, landAt: LANDV.at, viewOf: () => (inPlace() ? camera.top - camera.bottom : VIEW / RIG.effective), confirm: (...a) => confirmBox(...a) });   // cows and sheep on leads and in the yard (js/livestock.js)
const SOC = G.social = createSocial(G, Net, { onChat: m => UI.Chat.receive(m) });
G.crew = createCrew(G, SOC, { ask: (...a) => confirmBox(...a), seen: id => G.others.find(o => o.id === id && visiblePeer(o)) || null });
Net.setTagSource(() => SOC.syndicate?.tag);
UI.Chat.init({ G, Net, S: SOC, where: () => zoneTitle(), social: t => Social.show(t), follow: { get on() { return FOLLOW.on; }, get name() { return FOLLOW.name; }, start: p => FOLLOW.start(p), stop: m => FOLLOW.stop(m) }, peers: () => peersHere(), folk: () => folkHere(), nearestFoe: () => pickTab(), gesture: (id, g) => gesture(id, g), orderOf: m => G.commissions?.keyOf(m), onOrder: k => openOrder(k), onName: (n, ev) => { const p = SOC.find(n); if (p) Social.menu(p, ev); else G.say(`${n} is not online.`, 'sys'); } });  // chat input and slash commands (js/ui-chat.js)
let fixGroup = null, fixSig = '', otherRockMesh = null;
// Characters, round 3 (js/chars.js). Everyone shows what they wear: your look goes out with your position, other
// players' come back with theirs, group members wear their real kit and the duel bot one for its level.
Net.setLookSource(() => G.char ? { ...G.char.equip, legendBag: G.hasLegendary('leg_bag_holding_on') } : null);
// In a fight, or about to swing at something: chars.js stands them in their combat stance.
function onGuard(e) {
  if (!e?.alive || e.kind === 'monster' || e.isPet) return false;
  if (G.world.t - (e.lastCombatAt ?? -99) < 4 || (e === G.hero && G.pvp?.active)) return true;
  const foe = e.autoTarget != null ? G.world.byId(e.autoTarget) : null;
  return !!foe?.alive && foe.team !== e.team && Math.hypot(foe.x - e.x, foe.z - e.z) < 16;
}
const knownOthers = new Map(Net.companions().map(c => [c.id, c])), wornLooks = new WeakMap(), npcObjs = new Map();   // player id -> last seen in town; fighter -> its look; interactable id -> its townsperson
function wornBy(e) {
  if (e.puppet) return e.gear;                   // a groupmate in a shared dungeon: what they told us they wear
  let l = wornLooks.get(e)?.[e.level];
  if (!l) { l = knownOthers.get(e.partyId)?.look || (e.gear && Object.keys(e.gear).length ? e.gear : Chars.classLook(e.cls, e.kind === 'bot' ? Math.min(3, Math.floor(((e.level || 1) + 1) / 6)) : 1, (e.id | 0) * 7919 + (e.level | 0))); if (l) wornLooks.set(e, { [e.level]: l }); }      // (a new level is new gear: js/growth.js)
  return l || null;
}
// Staff, customers and townsfolk are mostly the race whose capital (or whose capital's store) this is, a mix elsewhere.
function homeRace() { const z = W.ZONE[G.zoneId], c = z?.city; return (c && W.RACES.find(r => r.city === c)?.id) || null; }
function folkRace(key) { const home = homeRace(); return home ? Chars.npcRace(key, home) : Chars.npcRace(key, W.RACES.find(r => r.region === W.ZONE[G.zoneId]?.region)?.id, 0.4); }
// A name sits on its owner's own head: the model's measured height (short glimmerfae, tall tusklings, hats, helmets).
// How big somebody is drawn: their own size, and smaller in a dungeon whose halls are narrow for its look (floor.folk, js/zone.js).
const folkSize = () => (G.mode === 'dungeon' && G.floor?.folk) || 1, drawnSize = e => (e?.scale || 1) * folkSize();
const topOf = (o, fallback, gap = 0.32) => { const c = o?.userData.char; return (o?.userData.over || 0) + surfaceOf(o, c ? c.height() + (c.lift || 0) + gap : fallback) + (o?.userData.swim ? gap * o.userData.swim.W : 0); };

function clearZone() {
  SIEGEV.clear();
  // free what this file put in the zone (models, rings, the shop room); scenery.js frees its own in env.begin()
  if (zone) { for (const c of zone.children) if (c.userData.model || c.userData.own || c.name.startsWith('shop-')) release(c); scene.remove(zone); }
  zone = new THREE.Group(); scene.add(zone);
  for (const o of objs.values()) { release(o); scene.remove(o); }
  objs.clear(); npcObjs.clear();
  for (const o of extras.values()) { release(o); scene.remove(o); }
  extras.clear();
  fixGroup = null; fixSig = ''; otherRockMesh = null;
}
function put(name, x, z, opts = {}) {
  const o = spawn(name, opts);
  o.position.set(x, opts.y || 0, z);
  if (opts.rot) o.rotation.y = opts.rot;
  (opts.parent || zone).add(o);
  return o;
}
function plane(w, d, color, x = 0, z = 0, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  zone.add(m); return m;
}
function disc(r, color, x, z, y = 0.02) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat(color)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); zone.add(m); return m; }
function rock(x, z, s = 1.2, color = '#7d7468') {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(color));
  m.position.set(x, s * 0.6, z); m.scale.y = 0.7; m.rotation.y = x;
  zone.add(m); return m;
}
function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 1.4 * s, 6), mat('#5a3e28')); trunk.position.y = 0.7 * s; g.add(trunk);
  const top = new THREE.Mesh(new THREE.ConeGeometry(1.3 * s, 3.2 * s, 7), mat('#3d6b34')); top.position.y = 2.7 * s; g.add(top);
  g.position.set(x, 0, z); zone.add(g); return g;
}
function npcRing(x, z, color) { const r = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 24), new THREE.MeshBasicMaterial({ color })); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.03, z); r.userData.own = true; zone.add(r); }

// A city's buildings (js/city.js): every plot a stand-in model chosen by its tier, stretched to its footprint
// (Codex makes the real shells: docs/MASSIVE-WORLD.md section 8), the civic buildings, the walls and the fountain.
// Signs (for sale, to let, whose store) are labels over the doors near you (the label loop below).
function buildCity(city) {
  const y = (x, z) => env.heightAt?.(x, z) || 0;   // the ground under each building (scenery.js)
  for (const p of city.plots) { const o = put(houseModel(p, city), p.x, p.z, { rot: p.rot, y: y(p.x, p.z) }); o.scale.set(...p.mscale); o.userData.plot = p.id; }
  for (const cv of city.civic) if (cv.model && cv.w) { const o = put(cv.model, cv.x, cv.z, { rot: cv.rot, y: y(cv.x, cv.z) }); o.scale.set(...cv.mscale); }
  dressCity(city, { zone, y, people: [...(G.mode === 'field' ? G.zone.npcs : TOWN.spots.filter(s => !s.w)), ...G.interactables().filter(i => i.model)], who: standing(standingIn(G.mode === 'field' ? G.zone : null)), lots: id => G.props.get(id) });   // walls, gates, lamps, the plaza, the streets (js/scenery-city.js)
}
function buildFountain() {}   // js/scenery-city.js draws it with the rest of the square
// Kept for the tools that look for it: the neighbours' stores are city buildings now (buildCity).
function syncHouses() { zone.userData.houses ||= []; }

function buildTown() {
  env.town(TOWN, CITY);                           // ground, the city's streets, squares and river, trees, light (scenery.js)
  buildCity(CITY);
  for (const s of TOWN.spots) {
    if (s.pvpOnly && G.char.ruleset !== 'pvp') continue;
    if (s.kind === 'fountain') { buildFountain(CITY.civic.find(c => c.id === 'fountain')); continue; }
    if (s.w || s.kind === 'gate') continue;       // buildings and the gate: buildCity
    const o = put(s.kind === 'cellar' ? 'bld_cellar_hatch' : s.model, s.x, s.z, { rot: s.rot, race: s.kind === 'vendor' || s.kind === 'lettings' ? folkRace(s.id) : undefined });
    if (s.kind === 'vendor' || s.kind === 'lettings') { o.rotation.y = 0; npcObjs.set(s.id, o); npcRing(s.x, s.z, '#9ecbff'); }
    if (s.kind === 'duel') { const r = new THREE.Mesh(new THREE.RingGeometry(2.6, 3, 32), new THREE.MeshBasicMaterial({ color: '#ff4a3a' })); r.rotation.x = -Math.PI / 2; r.position.set(s.x, 0.03, s.z - 1); r.userData.own = true; zone.add(r); }
    if (s.kind === 'cellar') npcRing(s.x, s.z, '#ff9a40');
  }
  syncHouses();
  for (const it of G.interactables()) if (it.model) { npcObjs.set(it.id, put(it.model, it.x, it.z, { race: folkRace(it.id) })); npcRing(it.x, it.z, it.kind === 'story' ? '#ffcf4a' : '#9ecbff'); }
}
// A building's sign over its door: what the street can see.
function plotSign(id) {
  const pr = G.props.get(id), pl = City.plotById(id);
  if (G.store?.id === id) return `<b>Your store</b> ${esc(pl.name)}`;
  if (!pr || (pr.mode === 'city' && !pr.occupant)) return `${esc(pl.name)}<br><small class="for-sale">For sale ${UI.num(pl.price)}g · to let ${pl.rentDay * PROPERTY.dayMult}g a day</small>`;
  const who = pr.occupant === 'npc' ? pr.npc_name : pr.occupant_name;
  const tag = pr.for_rent ? `<small class="for-rent">To let ${pr.rent_per_day ?? pr.rent}g a day</small>` : pr.for_sale ? `<small class="for-sale">For sale ${UI.num(pr.sale_price)}g</small>` : who ? `<small>${esc(who)}${pr.occupant === 'npc' ? ' (merchant)' : ''}</small>` : `<small>${esc(pr.owner_name || '')}'s, empty</small>`;
  return `${esc(pl.name)}<br>${tag}`;
}
function buildField(Zn) {
  if (fieldSession && Zn.city) {
    const line = new THREE.Mesh(new THREE.RingGeometry(PLAZA_R - .09, PLAZA_R + .09, 112), havenMaterial);
    line.rotation.x = -Math.PI / 2;
    line.position.y = .065;
    line.userData.own = true;
    zone.add(line);
  }
  const sc = env.field(Zn);                        // terrain, roads, water, plants, landmarks, exits, light (scenery.js)
  if (Zn.cityLayout) buildCity(Zn.cityLayout);     // a race capital's buildings (js/city.js); Brindlemarket is a map of its own
  for (const e of Zn.exits) npcRing(e.x, e.z, e.to === 'town' ? '#ffcf4a' : '#7aff6a');
  for (const d of Zn.dungeons) npcRing(d.x, d.z, '#ff9a40');
  for (const n of Zn.npcs) {
    if (n.kind === 'story' && G.LATE_CAST.has(n.id) && !G.storyNeeds(n.id)) continue;
    const model = n.kind === 'store' ? 'fix_sign_price' : n.kind === 'vendor' ? 'staff_janitor' : n.kind === 'supplies' ? 'staff_stocker' : n.kind === 'story' ? 'customer_adventurer' : 'customer_villager';
    const o = put(model, n.x, n.z, { race: folkRace('npc:' + n.id) }); npcObjs.set('npc:' + n.id, o); if (W.NPC[n.id]?.outfit != null) o.userData.outfit = W.NPC[n.id].outfit; npcRing(n.x, n.z, n.kind === 'story' ? '#ffcf4a' : n.kind === 'giver' ? '#9ecbff' : '#cccccc');
  }
  for (const it of G.interactables()) if (it.kind === 'home') { npcObjs.set(it.id, put(it.model, it.x, it.z, { rot: Math.PI })); npcRing(it.x, it.z, '#ffd27a'); }   // the Studio Flats door (js/home.js)
  for (const it of G.interactables()) if (it.kind === 'stable') { npcObjs.set(it.id, put(it.model, it.x, it.z, { rot: it.rot, race: folkRace(it.id) })); npcRing(it.x, it.z, '#ffb347'); }   // the stablehand (js/travel.js)
  SIEGEV.build(Zn, zone);                          // the portal, a keep, the Understock (js/siege/view.js)
  otherRockMesh = sc.otherRock;                    // the Two Rocks: Other Rock is the one that gets dragged
}
function buildDungeon(floor) { env.dungeon(floor, G.mode === 'dungeon' ? G.inst?.id : null); }   // tiles, walls, rock, props, torches (scenery.js)
// The shop interior (room, light, decor, stock on the shelves, lively customers) lives in shop-view.js.
const daylight = () => 1 - (env.S?.dayNight ?? 1);          // what the shop's windows show: the clock outside when you came in
function buildShopRoom(shop, mine) { ShopView.buildRoom({ scene, zone, hemi, sun, renderer, day: daylight(), shop, mine, owner: mine ? G.char?.name : G.visit?.name, race: homeRace() }); }
function fixtureSig(shop) { return shop.fixtures.map(f => `${f.id}:${f.x},${f.z},${f.rot}:${f.slots.map(s => s.item ? s.item.uid + (s.item.qty || 1) : '-').join('')}`).join('|') + (shop.cashier ? 'C' : ''); }
function buildFixtures(shop) { fixGroup = ShopView.syncFixtures(shop); }

const havenMaterial = new THREE.MeshBasicMaterial({ color: 0x71ffd4, transparent: true, opacity: .7, depthWrite: false });
function ensureZone(entering = false) {
  const key = G.mode + ':' + (G.zoneId || '') + ':' + (G.floor?.seed ?? '') + '.' + (G.floor?.rev || 0) + ':' + (G.inst?.id || '') + ':' + (G.visit?.ownerId ?? '') + (G.mode === 'shop' ? 'd' + Object.values(backDoor(G.shop) || {}).join() : '') + ':' + [...G.LATE_CAST].filter(G.storyNeeds).join();
  if (G.mode === zoneMode && G.world === ensureZone.world && key === zoneKey) {
    if (G.mode === 'town') syncHouses();
    // Online, G.start awaits a save after entering the world, so the frame loop can build the zone before join()
    // gets here. The zone is already up; still swap "Finding a server" for the zone title and fade it out.
    if (entering && !COVER.on) { UI.Loading.last = null; UI.Loading.zone(zoneTitle()); if (!UI.Prefs.get('fade')) UI.Loading.done(0); }
    return;
  }
  ensureZone.world = G.world;
  zoneMode = G.mode; zoneKey = key;
  const came = CROSSV.leaving(objs);              // walked over a border: whoever came along keeps their model
  clearZone();
  came?.(objs);
  env.begin(G.mode, zone);
  if (G.mode === 'town' || G.mode === 'field') ShopView.prepareRoom({ renderer, camera, shop: G.shop,
    race: homeRace(), owner: G.char?.name, customerRace: id => folkRace('cust' + id), target: () => env.post.rt });
  if (G.mode === 'town') buildTown();
  else if (G.mode === 'field') buildField(G.zone);
  else if (G.mode === 'dungeon' || G.mode === 'duel') buildDungeon(G.floor);
  else if (G.mode === 'shop') buildShopRoom(G.shop, true);
  else if (G.mode === 'visit') buildShopRoom(G.visit.shop, false);
  else if (G.mode === 'yard') YardView.buildYard({ zone, env, plan: G.yard, G });
  else if (G.mode === 'loft') ShopView.buildLoft({ scene, zone, hemi, sun, renderer, day: daylight(), room: G.loft, owner: G.char?.name, race: homeRace() });
  if (G.mode === 'town') env.prepareTerrain('middling_wood');
  else if (entering && G.mode === 'field') env.prepareTerrain('town', TOWN);
  Warm.place(!!came); CROSSV.arrive(!!came);
  build.type = null; ghost.visible = false;
  closePanels(['fixture', 'visit', 'vendor', 'hire', 'ledger', 'party', 'npc']);
  if (G.mode === 'visit' && !G.visit.merchant) openPanel('visit');
  renderHud(true);
  // Joining has a real loading screen, including a saved game in town. Once in
  // the world, the zone heading updates without another full-screen pause.
  if ((entering && !COVER.on) || UI.Loading.force) {
    if (entering) UI.Loading.last = null;
    UI.Loading.zone(zoneTitle());
    if (entering && !UI.Prefs.get('fade')) UI.Loading.done(0);
  }
  COVER.built(entering);
}

const COVER = createZoneCover({ G, env, CROSSV, Loading: UI.Loading, title: () => zoneTitle(), spawn, release, renderer, scene, camera, wild: () => WILDV.samples() });      // the loading screen between places (js/zone-cover.js)

// ---------------------------------------------------------------- per-frame view sync
const tmp = new THREE.Vector3();
const chainMat = new THREE.LineBasicMaterial({ color: '#c0c0c8' });
// The players a command can find by name, and whoever else stands near (js/ui-chat.js). Only what is drawn: a hidden player is
// not in G.others, and anything else the hero cannot see (combat.js canSee) or that is further off than Tab reaches stays out.
const peersHere = () => (G.mode === 'dungeon' ? G.world.ents.filter(e => e.kind === 'ally' && e.real && e.alive).map(e => ({ id: e.partyId, name: e.name, x: e.x, z: e.z })) : [...G.others.filter(o => visiblePeer(o)), ...G.agents.near()]);
const folkHere = () => (G.world?.ents || []).filter(e => e !== G.hero && e.alive && e.name && (e.kind === 'ally' || (F.C.canSee(G.hero, e) && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 25)))
  .sort((a, b) => Math.hypot(a.x - G.hero.x, a.z - G.hero.z) - Math.hypot(b.x - G.hero.x, b.z - G.hero.z));
// an emote's movement, on you (no id) or on the player who sent it
function gesture(id, name) {
  const e = id == null ? G.hero : G.world?.ents.find(e => e.real && e.partyId === id || e.agentId === id || G.agents.on && e.kind === 'ally' && e.partyId === id);
  objs.get(e ? 'e' + e.id : 'o' + id)?.userData.char?.emote(name);
}
const visiblePeer = o => G.mode === 'town' || (G.mode === 'field' && (o.real || o.agent) && o.zone === G.zoneId && !G.pvp?.hasOpponent(o.id));
// This marker follows the combat heading, independent of camera rotation and mesh easing.
// Local +Z is the enemy's nose. The arc is centred on -Z and matches combat.behind.
const facingGuide = new THREE.Group();
function markerPart(geometry, color, order) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = order;
  facingGuide.add(mesh);
  return mesh;
}
// ---- who is in the air (js/jump.js). The hero's jump is the game's; other players tell theirs (js/online.js) and run
// on their own clock here; the hired computer companions hop along now and then, a moment after the hero.
const calmMq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
Net.setJumpSource(() => G.hop?.live && G.hop.t < 0.95 ? G.hop.n : undefined);
let herdN = 0;
// a low cave roof: no higher than leaves the head clear, here and where he is going
function headroom(x, z, move, speed = 5) {
  if (G.mode !== 'dungeon' || !G.floor?.cave) return 1;
  let top = 9; for (const s of [0, 0.3, 0.6]) top = Math.min(top, Cave.ceilingAt(G.floor, x + (move?.x || 0) * speed * s, z + (move?.y || 0) * speed * s));
  return Math.max(0.3, Math.min(1, (top - 2.45) / Jump.JUMP.high));
}
// ---- over the edge of a cliff (js/leap-view.js). userData.body keeps how high each body is over the plain; while it is off the ground a
// character gets userData.air (js/chars.js draws it so high over the ground beneath it) and everything else userData.over (js/land-view.js).
/** The hero in a leap: exactly where the flight has him, on whatever frame. What the model lagged behind him when it began runs out softly. */
function leapPlace(o) {
  const L = G.leap, U = o.userData; if (!L?.live || !L.to) { U.leap = null; return false; }
  let q = U.leap; if (q?.to !== L.to) q = U.leap = { to: L.to, top: crest(L), from: LANDV.at(L.x0, L.z0), ox: o.position.x - L.x0, oz: o.position.z - L.z0, stand: bodyOf(o)?.air ? 0 : U.stand || 0 };
  if (Math.hypot(q.ox, q.oz) > PUT) q.ox = q.oz = 0;
  const f = q.f = flightAt(L, acc), k = Math.exp(-20 * (L.t + acc)); o.position.x = f.x + q.ox * k; o.position.z = f.z + q.oz * k; return true;
}
const LED = /^mon_(cow|sheep)$/;
function syncAir(o, it, dt) {
  bodyAir(o, it, dt); const U = o.userData, w = U.cull, up = U.air ? U.air.h / (o.scale.y || 1) : 0;
  if (w && up !== (U.airUp || 0)) { if (!U.airUp) w.c = w.c.clone(); w.c.y += up - (U.airUp || 0); U.airUp = up; }      // js/cull.js looks for him where he is drawn, not on the ground below
}
function bodyAir(o, it, dt) {
  const U = o.userData, c = U.char, at = LANDV.land?.at || null, x = o.position.x, z = o.position.z, hero = it.e && it.e === G.hero; U.air = null; U.over = 0;
  if (!at || U.ride || G.mode !== 'field') { U.body = null; return; }
  const B = U.body ||= new Body(), was = B.air, H = U.hop, gap = B.at === at ? Math.hypot(it.x - B.x, it.z - B.z) : 0;      // (from where it was drawn last)
  if (gap > PUT) U.put = true; else if (gap < 1) U.put = false;      // somewhere else all at once: nobody falls on the way there
  if (hero && U.leap) B.fly(dt, at, U.leap.f, x, z, U.leap.top, U.leap.from, U.leap.stand);
  else B.see(dt, at, x, z, { lift: c ? (U.stand || 0) + (H ? Jump.height(H.t, H.high) : 0) : 0, stand: c ? U.stand || 0 : 0, rise: H ? Jump.rising(H.t, H.high) : 0, gone: !!U.put });
  if (!c) { if (B.air) U.over = B.over; return; }
  if (B.air) {
    U.air = { h: B.over, vy: B.vy, rim: !!LANDV.land.edgeNear(x, z, 0.5) };
    if (!U.hop && !was && Math.abs(B.from - B.g) > 0.35) U.hop = U.tumble = { n: (herdN = herdN % 999 + 1), t: Jump.JUMP.coil, high: 1 };      // he walked off it, or was carried
    if (U.hop) U.hop.t = Math.max(Jump.JUMP.coil + 1e-3, Math.min(U.hop.t, Jump.DOWN - 1e-3));                  // his legs stay stretched until there is something under them
  } else if (U.hop && (was || U.leap)) { U.hop.t = Math.max(U.hop.t, Jump.DOWN); if (was) U.hop.high = kneesFor(B.hit); }
}
function syncJump(o, it, dt) {
  const U = o.userData, e = it.e, c = U.char; if (!c) return;
  if (e && e === G.hero) {
    U.stand = G.leap?.live ? 0 : G.perch.lift(G.hop);      // (in a leap it is the flight that says how high)
    if (!G.hop.live) { const T = U.tumble; if (T && (T.t += dt) >= Jump.END) U.tumble = null; U.hop = U.tumble || null; } else {
    U.tumble = null;
    if (U.hop?.n !== G.hop.n) { G.hop.high = headroom(e.x, e.z, e.moving ? e.move : null); U.hop = { n: G.hop.n, t: 0, high: G.hop.high }; }
    U.hop.t = G.hop.air ? Math.min(G.hop.t + acc, Jump.DOWN - 1e-4) : G.hop.t + acc; }      // (between two steps of the game too; it is the game that says he is down)
  } else {
    const id = it.o ? it.o.id : e?.kind === 'rival' ? e.peerId : e?.kind === 'ally' ? e.partyId : null; if (id == null) return;
    const told = Net.jumpOf(id), H = U.hop;
    if (H) { H.t += dt; if (H.t >= Jump.END) U.hop = null; }
    if (told && told.at !== U.jumpAt) {
      U.jumpAt = told.at; const late = (Date.now() - told.at) / 1000; if (late < 0.5) U.hop = { n: (H?.n || 0) + 1, t: Math.min(late, Jump.JUMP.coil), high: headroom(it.x, it.z) };
    } else if (!told && e?.kind === 'ally' && !e.puppet && G.hop.n !== U.herd) {
      const first = U.herd === undefined; U.herd = G.hop.n; U.herdT = !first && G.hop.live && !e.casting && e.autoTarget == null && Math.random() < 0.45 ? 0.12 + Math.random() * 0.4 : 0;
    }
    if (U.herdT > 0 && (U.herdT -= dt) <= 0 && e.alive && !U.hop) U.hop = { n: (herdN = herdN % 999 + 1), t: 0, high: headroom(it.x, it.z) };
  }
  // somebody else up on a rock: drawn on top of it
  if (e !== G.hero && (it.o || e?.kind === 'rival') && G.world?.canStand?.within) {
    const on = G.world.canStand.within(o.position.x, o.position.z), want = on.length ? rockTop(on, o.position.x, o.position.z) : 0, air = U.hop && Jump.inAir(U.hop.t);
    U.stand = air ? Math.max(U.stand || 0, want - Jump.height(U.hop.t, U.hop.high)) : (U.stand || 0) + (want - (U.stand || 0)) * Math.min(1, dt * 12);
    if (U.stand < 0.01) U.stand = 0;
  }
  syncAir(o, it, dt);
  // down again: a little dust
  const up = !!U.hop && Jump.inAir(U.hop.t); if (U.inAir && !up && U.hop && !(e?.stealthed) && Math.hypot(it.x - G.hero.x, it.z - G.hero.z) < 30) FX.landed(it.x, it.z, (G.zone?.ponds || []).some(p => Math.hypot(it.x - p.x, it.z - p.z) < p.r * 0.9) && G.mode === 'field', Math.min(1.8, Math.max(1, (bodyOf(o)?.hit || 0) / DOWN_AT))); U.inAir = up;
}
const arrowShape = new THREE.Shape();
arrowShape.moveTo(0, -2.15);
arrowShape.lineTo(.56, -1.35);
arrowShape.lineTo(0, -1.54);
arrowShape.lineTo(-.56, -1.35);
arrowShape.closePath();
const arrowGeometry = new THREE.ShapeGeometry(arrowShape);
markerPart(arrowGeometry, 0x29150c, 5);
const arrow = markerPart(arrowGeometry, 0xffcb49, 6);
arrow.scale.setScalar(.71); arrow.position.z = .48;
markerPart(new THREE.RingGeometry(1.26, 1.64, 42, 1, Math.PI / 6, 2 * Math.PI / 3), 0x172022, 5);
const rearArc = markerPart(new THREE.RingGeometry(1.34, 1.56, 42, 1, Math.PI / 6, 2 * Math.PI / 3), 0xf7c780, 6);
scene.add(facingGuide);
const lies = (x, z) => (G.mode === 'field' && G.zone && env.heightAt ? lieAt(G.zone, env.heightAt, x, z) : 0);      // what is dropped at the water's edge lies on the bed, and floats where it is deep
// ---- ghosts (js/ghost.js) have a height of their own (js/fly.js): metres over the plain, so js/land-view.js must not lift them
const drop = o => { o.userData.flight?.dispose(); release(o); scene.remove(o); };
const ghostMade = () => { const o = ghostFigure(); o.userData.grounded = true; o.userData.flight = createGhostFlight(o, { scene, calm: () => !!calmMq?.matches }); return o; };
const floorAt = (x, z) => LANDV.at(x, z) + Math.max(0, G.mode === 'field' && env.heightAt?.(x, z) || 0);
const ghostY = it => Math.max(it.e ? (G.flight.on ? G.flight.y : 0) : it.o.y || 0, floorAt(it.x, it.z));
function newGhost(it) { const o = ghostMade(); o.position.y = ghostY(it); o.rotation.y = it.face; o.userData.v = new THREE.Vector3(); return o; }
function ghostSync(o, it, dt) {
  const p = o.position, v = o.userData.v, own = !!it.e, y = ghostY(it), k = 1 - Math.exp(-dt * (own ? 22 : 7)), x0 = p.x, y0 = p.y, z0 = p.z;      // (others are told five times a second: slower, so that it is one flight)
  if (Math.hypot(it.x - p.x, it.z - p.z) > 20) p.set(it.x, y, it.z); else { p.x += (it.x - p.x) * k; p.z += (it.z - p.z) * k; p.y = Math.max(p.y + (y - p.y) * k, floorAt(p.x, p.z)); }
  if (own) v.set(...G.flight.v); else if (dt > 0) { const q = 1 - Math.exp(-dt * 6), far = Math.hypot(p.x - x0, p.z - z0) > 8; v.x += ((far ? 0 : (p.x - x0) / dt) - v.x) * q; v.y += ((far ? 0 : (p.y - y0) / dt) - v.y) * q; v.z += ((far ? 0 : (p.z - z0) / dt) - v.z) * q; }
  o.rotation.y += wrapAngle(it.face - o.rotation.y) * Math.min(1, dt * 9); o.scale.setScalar(it.scale);
  const b = own && G.bodyHere?.(), here = b && b.zone === (G.mode === 'field' ? G.zoneId : 'town');
  o.userData.ent = it.e || null; o.userData.flight.update(dt, { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, face: o.rotation.y, floor: floorAt(p.x, p.z), body: here ? { x: b.x, y: LANDV.at(b.x, b.z), z: b.z } : null });
  if (own) glowUnder(o, p.y - floorAt(p.x, p.z));
}
// a faint light on the ground beneath your ghost says where over the world it is
let pool = null;
function glowUnder(o, over) {
  if (!pool) { pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; uniform float a; void main(){ float r = length(u); gl_FragColor = vec4(0.72, 0.9, 1.0, a * (0.45 * smoothstep(1.0, 0.0, r) + 0.55 * smoothstep(0.7, 0.86, r) * smoothstep(1.0, 0.9, r))); }' })); pool.rotation.x = -Math.PI / 2; pool.renderOrder = OVER_GROUND - 0.3; pool.raycast = () => {}; pool.name = 'ghost-pool'; }
  if (pool.parent !== scene) scene.add(pool);
  pool.visible = over > 1; pool.position.set(o.position.x, 0.06, o.position.z); pool.scale.setScalar(0.7 + Math.min(1.1, over * 0.05)); pool.material.uniforms.a.value = 0.5 * Math.min(1, (over - 1) / 2);
}
// Alive again (G.reentry): the ghost dives into the body on the ground, and the camera comes down with it. { o, t, from, to }
let dive = null, dived = 0; const DIVE = 0.55;
function reenter(dt) {
  const r = G.reentry; if (pool && !G.char?.ghost) pool.visible = false;
  if (r && r.n !== dived) { dived = r.n; if (G.time - r.at < 0.5 && r.zone === (G.mode === 'field' ? G.zoneId : G.mode) && Math.hypot(r.from[0] - r.to[0], r.from[2] - r.to[2]) < 40) { if (dive) drop(dive.o); const o = ghostMade(); o.position.set(...r.from); o.rotation.y = G.hero.face; scene.add(o); dive = { o, t: 0, from: r.from, to: r.to, world: G.world }; const P = q => ({ x: q[0], y: q[1], z: q[2] }); o.userData.flight.enter(P(r.from), P(r.to), DIVE); } }
  if (!dive) return;
  const D = dive, p = D.o.position, x = p.x, y = p.y, z = p.z; D.t += dt; const k = Math.min(1, D.t / DIVE), s = k * k * (3 - 2 * k);
  if (D.t > DIVE + 0.5 || G.world !== D.world) { drop(D.o); dive = null; return; }      // (a moment more for the last wisps)
  p.set(D.from[0] + (D.to[0] - D.from[0]) * s, D.from[1] + (D.to[1] - D.from[1]) * s, D.from[2] + (D.to[2] - D.from[2]) * s);
  D.o.userData.flight.update(dt, { x: p.x, y: p.y, z: p.z, vx: dt > 0 ? (p.x - x) / dt : 0, vy: dt > 0 ? (p.y - y) / dt : 0, vz: dt > 0 ? (p.z - z) / dt : 0, face: D.o.rotation.y, floor: LANDV.at(p.x, p.z), body: { x: D.to[0], y: D.to[1], z: D.to[2] } });
}
const AGENT_BODY = new Map();      // agent -> the key its figure is under in objs
function syncEntities(dt) {
  const t = G.pvp?.aim || G.target, h = G.hero;
  facingGuide.visible = !!(h?.alive && h.stealthed && h.classId === 'shoplifter' && (t?.real || t?.alive && t.team !== h.team));
  if (facingGuide.visible) {
    facingGuide.position.set(t.x, .12 + dip(t.x, t.z), t.z);
    facingGuide.rotation.y = t.face || 0;
    rearArc.material.color.setHex(F.C.behind(h, t) ? 0x48ffaf : 0xe2c0ff);
  }
  const seen = new Set();
  const list = [];
  if (G.world) for (const e of G.world.ents) if (!e.despawn && e.model && !e.siegeDoor) list.push({ key: 'e' + e.id, model: e.model, x: e.x, z: e.z, face: e.face, scale: drawnSize(e), e });
  const shop = G.mode === 'shop' ? G.shop : G.mode === 'visit' ? G.visit.shop : null;
  if (shop) for (const c of shop.customers) { const [x, z] = shopToWorld(c.x, c.z); list.push({ key: 'c' + c.id, model: c.model, x, z, face: c.face, scale: 1, c }); }
  for (const o of G.others) if (visiblePeer(o)) { knownOthers.set(o.id, o); list.push({ key: 'o' + o.id, model: 'hero_' + o.cls, x: o.x, z: o.z, face: o.face, scale: folkSize(), o }); }
  for (const it of list) {
    seen.add(it.key);
    let o = objs.get(it.key);
    // an agent that has just become a fighter, or stopped being one (js/agents-play.js), is the same body still
    const agent = it.e?.agentId || (it.o?.agent ? it.o.id : it.e?.kind === 'ally' && G.agents.get(it.e.partyId) ? it.e.partyId : null);
    if (agent) { const was = AGENT_BODY.get(agent); if (!o && was && was !== it.key && !list.some(x => x.key === was)) { o = objs.get(was); if (o) { objs.delete(was); objs.set(it.key, o); seen.delete(was); } } AGENT_BODY.set(agent, it.key); }
    const spirit = !!it.o?.ghost || it.e === h && !!h?.ghost;      // a ghost (js/ghost.js) is another figure altogether (js/ghost-view.js)
    if (o && !!o.userData.spirit !== spirit) { drop(o); objs.delete(it.key); o = null; }
    if (!o && CROSSV.later(it.x, it.z)) continue;
    if (!o) { o = spirit ? newGhost(it) : spawn(it.model, { tint: it.e?.tint || (it.e?.race ? D.RACES[it.e.race]?.tint : null), race: it.e?.race || it.e?.raceId || it.o?.race || (it.e?.kind === 'ally' ? knownOthers.get(it.e.partyId)?.race : it.c ? folkRace('cust' + it.c.id) : undefined) }); o.userData.spirit = spirit; scene.add(o); objs.set(it.key, o); o.position.set(it.x, 0, it.z); }
    if (spirit) { ghostSync(o, it, dt); continue; }
    if (it.e && it.e === h) [it.face, o.userData.strafe] = bearing(h, o);
    else if (it.o?.real || it.e?.kind === 'rival' || (it.e?.kind === 'ally' && it.e.puppet)) o.userData.strafe = (o.userData.track ||= new Track()).see(dt, it.x, it.z, it.face);
    if (isCart(it.e)) rollCart(o, it.e, dt, it.e.autoTarget != null ? G.world.byId(it.e.autoTarget) : null, G.world.byId(it.e.ownerId));
    else if (it.e && it.e === h && leapPlace(o)) o.rotation.y += wrapAngle(it.face - o.rotation.y) * Math.min(1, dt * 12);
    else if (!heavyStep(o, it, dt)) {
      if (Math.hypot(it.x - o.position.x, it.z - o.position.z) > 20) o.position.set(it.x, o.position.y, it.z);      // put somewhere else, not walked there
      o.position.x += (it.x - o.position.x) * Math.min(1, dt * 20);
      o.position.z += (it.z - o.position.z) * Math.min(1, dt * 20);
      let dy = it.face - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      o.rotation.y += dy * Math.min(1, dt * 12);
    }
    o.scale.setScalar(it.scale);
    const e = it.e;
    o.userData.guard = onGuard(e); o.userData.eyes = e === G.hero && RIG.mode === 'first';      // through its own eyes a raised shield is in the way
    o.userData.ent = e || null;   // chars.js reads the fighter (swing, casting, hp, dead) to pose heroes and townsfolk
    if (e && e === G.hero) {
      o.userData.look = G.opening.armed() ? G.char.equip : { ...G.char.equip, main_hand: null, off_hand: null };
      o.userData.legendBag = G.hasLegendary('leg_bag_holding_on');
    }
    else if (it.o) { o.userData.look = it.o.look || null; o.userData.chopping = it.o.chopping || null; }      // another player: the look they sent (none from an old client = the class kit)
    else if (e?.kind === 'rival') o.userData.look = e.look || null;
    else if (e && (e.kind === 'ally' || e.kind === 'bot' || e.kind === 'agent')) o.userData.look = wornBy(e);   // a group member's real kit, the duel bot's for its level
    if (e) {
      const ghosty = !!e.stealthed;
      if (o.userData.ghost !== ghosty) { o.userData.ghost = ghosty; o.traverse(m => { if (m.isMesh && m.material && !Array.isArray(m.material)) { const mt = m.material, u = mt.userData; if (u.baseT === undefined) { u.baseT = mt.transparent; u.baseO = mt.opacity; } mt.transparent = ghosty || u.baseT; mt.opacity = ghosty ? 0.35 * u.baseO : u.baseO; } }); }   // back to each material's own opacity afterwards (the blob shadow is see-through by design)
      const clips = o.userData.clips?.idle && !e.grubb ? o.userData.clips : null;   // finished monster models bake their own attack and death
      if (e.dead && !clips?.death && !o.userData.char) { o.rotation.z += (Math.PI / 2 - o.rotation.z) * Math.min(1, dt * 6); } else o.rotation.z = 0;
      const bob = e.swing > 0 && !clips?.attack && !o.userData.char ? Math.sin(e.swing * 20) * 0.12 : 0;
      o.children[0] && (o.children[0].position.y = bob > 0 ? bob : 0);
      if (e.grubb) o.userData.play?.(e.state === 'evade' ? 'evade_run' : e.swing > 0 ? 'swipe' : e.state === 'sniff' ? 'idle' : 'walk');
      else if (clips) driveAnim(o, e, it.x, it.z, dt);
      else if (e.boss) o.userData.play?.(e.dead ? 'death' : e.swing > 0 ? 'swipe' : 'walk');
    }
    if (o.userData.char) syncJump(o, it, dt); else syncAir(o, it, dt);
    o.userData.update?.(dt);
  }
  reenter(dt);
  for (const [k, o] of objs) if (!seen.has(k)) { drop(o); objs.delete(k); }   // release: its bone texture and blob (models.js)
  // ground loot, chests, nodes, corpses, hazards, chains
  const want = new Set();
  const warmed = m => { const g = new THREE.Group(); g.add(m); Warm.add(m); return g; };      // built in code, not by models.js: its shaders are made ready before it is drawn (js/warm.js)
  const keep = (k, make) => { want.add(k); if (!extras.has(k)) { const o = make(); scene.add(o); extras.set(k, o); } return extras.get(k); };
  // Stream only the current street. Brindlemarket alone has over 700 jobs.
  for (const p of G.nearMarket(35)) if (!p.inside || !p.trade)
    keep(p.id, () => marketFigure(p,folkRace(p.id),p.inside ? 0 : env.heightAt?.(p.x,p.z) || 0));
  for (const g of G.ground) keep('g' + g.id, () => {
    const grp = new THREE.Group();
    const model = g.item.type === 'good' ? D.GOODS[g.item.id] && 'good_' + g.item.id : g.item.type === 'mat' ? 'good_bone_meal' : 'loot_crate';
    grp.add(g.item.type === 'mat' && (I.isUnidentified(g.item) || I.isMushroom(g.item.id)) ? warmed(buildMushroom(g.item)) : g.item.type === 'mat' && hasGood(g.item.id) ? warmed(groundGood(g.item.id)) : spawn(model || 'loot_crate', { scale: g.item.type === 'gear' ? 0.45 : 1 }));   // a mushroom or a potato lies there as itself, not in a sack
    grp.position.set(g.x, lies(g.x, g.z), g.z); return grp;   // the rarity beam is drawn by js/vfx.js
  });
  for (const c of G.chests) { const o = keep('ch' + c.id, () => { const o = spawn(c.kind === 'chest' ? 'loot_chest' : 'loot_crate'); o.position.set(c.x, 0, c.z); return o; }); o.visible = !c.opened; }
  if (G.mode === 'field' && G.zone) for (const n of G.zone.nodes) {
    if (WILD_KINDS.has(n.kind)) continue;      // trees, crops and fruit: js/wild-view.js
    if (!extras.has('n' + n.id) && CROSSV.later(n.x, n.z)) continue;
    const o = keep('n' + n.id, () => { const m = n.kind === 'mushroom' ? warmed(buildPatch(n.tier, hashStr(G.zoneId + n.id))) : spawn(n.kind === 'herb' ? 'node_herb' : 'node_ore', { scale: n.kind === 'herb' ? 1.7 : 1.25 }); m.position.set(n.x, 0, n.z); m.rotation.y = n.x * 1.7; return m; });
    o.visible = G.nodeReady(n);
  }
  for (const b of G.bodiesShown?.() || []) { const o = keep('body' + b.id, () => bodyMarker(b, b.ghost || G.bodies().includes(b))); o.position.set(b.x, lies(b.x, b.z), b.z); o.userData.fig?.userData.update?.(dt); o.userData.beam.material.opacity = 0.28 + 0.12 * Math.sin(G.time * 3); }
  for (const c of G.corpses) keep('k' + c.id, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 16), new THREE.MeshBasicMaterial({ color: '#d8a060' })); m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.05 + lies(c.x, c.z), c.z); return m; });
  // burning ground (G.world.hazards) is drawn by js/vfx.js: scorch, a pulsing edge at the damage radius, flames
  if (G.enc) {
    if (otherRockMesh) otherRockMesh.position.set(G.enc.other.x, otherRockMesh.position.y, G.enc.other.z);
    for (const r of G.repossessors()) if (r.holding) {
      const line = keep('chain' + r.id, () => new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), chainMat));
      line.geometry.setFromPoints([new THREE.Vector3(r.x, 1, r.z), new THREE.Vector3(G.enc.other.x, 1.2, G.enc.other.z)]);
    }
  }
  if (G.mode === 'dungeon') {
    if (env.S.cave) env.S.cave.cleared = !!G.dungeonCleared;      // (its portal and stairs: js/cave-bits.js)
    else if (!G.floor.cave) {
    const p = keep('portal', () => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.15, 8, 24), new THREE.MeshBasicMaterial({ color: '#60ffff' })); r.position.set(G.portal.x, 1.2, G.portal.z); return r; });
    p.rotation.y += dt;
    if (G.dungeonCleared) keep('exit', () => { const o = spawn('dun_stairs'); o.position.set(G.inst.exit[0], 0, G.inst.exit[1]); return o; });
    }
  }
  for (const [k, o] of extras) if (!want.has(k)) { release(o); scene.remove(o); extras.delete(k); }
  if (shop) { const sig = fixtureSig(shop); if (sig !== fixSig) { fixSig = sig; buildFixtures(shop); } ShopView.update(dt, { shop, objs, visiting: G.mode === 'visit', register: G.mode === 'shop' && G.hasLegendary('leg_register_first_sale') }); }
  if (G.mode === 'yard') YardView.yardTick(dt, { classic: !inPlace(), night: env.S?.dayNight ?? 0, hero: G.hero });
  if (syncEntities.zone !== zone) { syncEntities.zone = zone; syncEntities.hl = zone?.getObjectByName('herolight'); }      // (looked for once: it walks the whole zone)
  const hl = syncEntities.hl; if (hl && G.hero) { const low = RIG.mode !== 'classic', b = low ? 1.5 : 0; hl.position.set(G.hero.x + Math.sin(RIG.yaw) * b, low ? 4.4 : 3, G.hero.z + Math.cos(RIG.yaw) * b); const B = bodyOf(heroObj()); if (B?.air) hl.position.y += B.y - LANDV.at(hl.position.x, hl.position.z); }      // from behind the hero it hangs higher and toward the camera, or it burns out the top of the hat
}
// Boss fights are framed: the camera stays on you and zooms out (down to
// FRAME.minZoom) until everything that matters is on screen. The Two Rocks: Grubb, both rocks (and Other Rock's
// home dent while it is dragged) and every Repossessor. Dungeon bosses: the boss and whatever is fighting.
const FRAME = { bias: 0, margin: 4, minZoom: 0.85, nearRocks: 32, nearBoss: 30 };
function fightFrame() {
  const h = G.hero;
  if (!h || !G.world || !h.alive) return null;
  const pts = [];
  const add = (name, x, z, y = 1) => pts.push({ name, x, z, y });
  const enc = G.enc, g = enc && G.grubb();
  if (g && G.mode === 'field') {
    const c = G.zone?.twoRocks?.center || [(enc.rock.x + enc.other.hx) / 2, (enc.rock.z + enc.other.hz) / 2];
    const fighting = !enc.evading && (enc.phase !== 1 || G.world.t - enc.hitAt < 30);   // not while he walks home
    if (Math.hypot(h.x - c[0], h.z - c[1]) < FRAME.nearRocks || (fighting && Math.hypot(h.x - g.x, h.z - g.z) < 45)) {
      add('Grubb', g.x, g.z, 2); add('Rock', enc.rock.x, enc.rock.z); add('Other Rock', enc.other.x, enc.other.z);
      if (enc.phase === 2) add('Other Rock home', enc.other.hx, enc.other.hz, 0);
      for (const r of G.repossessors()) add(r.name, r.x, r.z);
      return { kind: 'two_rocks', pts };
    }
  }
  if (G.mode === 'dungeon') {
    const lm = G.floor?.landmark, inLm = lm && Math.hypot(h.x - lm.room.cx, h.z - lm.room.cz) < lm.room.r + 1; if (inLm) add('Landmark', lm.x, lm.z, lm.y);      // what a boss room is built round (its look says so)
    const boss = G.world.ents.filter(e => e.alive && e.dungeonBoss && Math.hypot(e.x - h.x, e.z - h.z) < FRAME.nearBoss)
      .sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
    if (boss && (boss.autoTarget != null || Math.hypot(boss.x - h.x, boss.z - h.z) < 16)) {
      add(boss.name, boss.x, boss.z, 2);
      for (const e of G.world.ents) if (e.alive && e !== boss && e !== h && e.kind === 'monster' && e.autoTarget != null && Math.hypot(e.x - boss.x, e.z - boss.z) < 22) add(e.name, e.x, e.z);
      for (const e of G.world.ents) if (e.alive && e.kind === 'ally' && Math.hypot(e.x - h.x, e.z - h.z) < 22) add(e.name, e.x, e.z);
      return { kind: 'dungeon_boss', boss: boss.name, pts };
    }
    if (inLm) return { kind: 'landmark', pts };
  }
  return null;
}
// From first person the camera steps out behind the hero for what it cannot show through its eyes: a rod and its line, a
// meal, the trolley, and its own death. Then it goes back in.
let stepOut = false;
const outside = h => G.fishing || h.chopping || G.eating || G.riding?.() || h.ghost || !h.alive;
let camFrame = null, camUp = 0;
// from above the camera stays level; behind him it goes along a third of the way, softly; through his eyes it lifts and
// dips with him as far as the head bob setting lets it. Somebody who asks for less motion gets none of it.
function camLift(dt, ho, snap) {
  const hop = ho?.userData.hop, still = calmMq?.matches || !hop, first = inEyes();
  const B = bodyOf(ho); if (B?.air) {      // over an edge: the camera's ground (B.level) falls with him, and this is only what he rises above it
    const up = B.y - B.level - B.s, to = B.s + (calmMq?.matches ? 0 : first ? (0.72 * up - (hop ? 0.55 * Jump.sink(hop.t, 0.4, 0, hop.high) : 0)) * Math.min(1, RIG.bob) : 0.36 * up);
    return camUp = snap ? to : camUp + (to - camUp) * (1 - Math.exp(-dt * (first ? 30 : 9)));
  }
  const want = (ho?.userData.stand || 0) + (still ? 0 : first ? Jump.eyeSway(hop.t, hop.high) * Math.min(1, RIG.bob) : 0.36 * Jump.height(hop.t, hop.high));
  camUp = snap || first && hop ? want : camUp + (want - camUp) * (1 - Math.exp(-dt * 9)); return Math.abs(camUp) < 1e-4 ? camUp = 0 : camUp;
}
function camFollow(dt, snap) {
  if (!G.hero) return;
  const cine = UI.Intro.cam(dt); if (cine) { RIG.follow(dt, { ...cine, flat: true }); return; }   // the opening fly-in (js/ui-intro.js)
  const h = G.hero;
  const cave = G.mode === 'dungeon' && env.S.cave, shot = cave && cave.shot; camFrame = shot || fightFrame();      // (a room may ask to be looked at as you come in, whoever wakes up in it)
  if (cave) { cave.foe = G.world.ents.find(e => e.dungeonBoss && e.alive && Math.hypot(e.x - h.x, e.z - h.z) < 30) || null; if (shot?.hold && cave.foe) cave.foe.holdStill = true; }      // (and its boss waits for it to end)
  document.body.classList.toggle('shot', !!shot?.hold);
  const shopCam = (G.mode === 'shop' || G.mode === 'visit' || G.mode === 'loft') && ShopView.framing(h, innerWidth / innerHeight, VIEW);   // the shop is framed whole
  if (G.mode === 'dungeon' && env.S.cave) env.S.cave.things = objs;      // (who is about: a look may press their shadows into its snow)
  if (G.mode === 'dungeon' && env.S.cave) for (const o of objs.values()) if (o.userData.ent && o.userData.ent !== h) { const v = env.S.cave.sees(o.position.x, o.position.z); if (o.userData.hid === v) o.visible = v; o.userData.hid = !v; }      // nobody is drawn round a corner
  const ho = objs.get('e' + h.id), high = ho?.userData.char ? ho.userData.char.height() : 1.75 * drawnSize(h);
  if (ho && Math.hypot(ho.position.x - h.x, ho.position.z - h.z) > 6) ho.position.set(h.x, ho.userData.spirit ? ho.position.y : 0, h.z);      // a jump through a door, not a walk
  const from = !snap && ho && (inPlace() || RIG.mode !== 'classic') && !shopCam ? ho.position : h;            // from the ground the camera rides on the model, or the two would shiver against each other
  const step = G.moveTo && h.moving && h.move ? [h.move.x, h.move.y] : null;
  if (stepOut !== !!outside(h)) { stepOut = !stepOut; if (RIG.mode === (stepOut ? 'first' : 'third') && UI.Prefs.get('camMode') === 'first') RIG.setMode(stepOut ? 'third' : 'first', snap); }
  RIG.shoulder = LOOK.locked ? 0.62 : 0;
  autoTurn(dt);
  const B = bodyOf(ho), air = !!B?.air, aloft = ho?.userData.spirit ? ho.position.y : dive && dive.t < DIVE ? dive.o.position.y : null;
  RIG.follow(dt, { hero: from, eye: SWIMV.eye(ho, inEyes() ? Math.min(2.1, high * 0.93) : Math.min(2.2, high * 0.96 + 0.1), inEyes()), travel: step, land: aloft ?? (B && (air || !snap) ? B.level - B.s : LANDV.at(from.x, from.z)), fall: aloft != null ? 26 : air ? (RIG.lens === 'classic' ? 16 : 36) : 0, vy: air ? B.vy : 0, floor: B?.g || 0, y: camLift(dt, ho, snap), shop: shopCam || null, snap, frame: camFrame && { pts: camFrame.pts, bias: camFrame.bias ?? FRAME.bias, margin: FRAME.margin, minZoom: camFrame.zoom ?? FRAME.minZoom, at: camFrame.at } });
  const eyes = inEyes(), t = Math.max(0, Math.min(1, (RIG.near - 0.4) / 0.6)), least = eyes ? 0 : 0.3;      // with no room anywhere the camera is as good as inside the hero's head: he thins out, he is never gone
  FP.update(dt, ho, { gone: eyes && !RIG.swooping, alpha: inPlace() ? least + (1 - least) * t * t * (3 - 2 * t) : 1, snap, show: eyes && !RIG.swooping && !outside(h), moving: h.moving, look: [RIG.yaw, RIG.pitch] });
}
const inEyes = () => RIG.lens === 'first';
// Seen from the ground, the hero faces where the player looks: always in first person, in third while the mouse turns it.
// A blow or a cast at somebody turns it to them (js/fight.js), and a walk to a click goes its own way.
function faceAhead() {
  const h = G.hero; if (!h?.alive || !inPlace() || G.fishing || h.chopping) return;
  if (!looksAhead() || h.swing > 0 || h.casting || (G.moveTo && !inEyes())) return;
  const [x, z] = RIG.heading; h.face = Math.atan2(x, z);
}
const looksAhead = () => inEyes() || LOOK.locked || (LOOK.turning && !LOOK.alt);
// How the hero is drawn while he runs another way than he faces (js/strafe.js): [the model's facing, how far off that he runs].
// A blow on the run leaves h.face to the keys (js/game.js); in the picture his chest goes to whoever he strikes, or stays where he looks.
function bearing(h, o) {
  let f = h.face; if (!h.alive || !h.moving || !h.move || !inPlace()) return [f, 0];
  const way = Math.atan2(h.move.x, h.move.y);
  if (h.swing > 0 && looksAhead() && !(G.moveTo && !inEyes())) { const t = G.target || (h.autoTarget != null && G.world.byId(h.autoTarget)), [x, z] = RIG.heading; f = t && t !== h && t.alive !== false && Math.hypot(t.x - h.x, t.z - h.z) < 30 ? Math.atan2(t.x - h.x, t.z - h.z) : Math.atan2(x, z); }
  const off = wrapAngle(way - f); if (!G.riding?.()) return [f, off];
  const [turn, rear] = legsFor(off, o?.userData.char?.stf.rear); return [f + turn, rear ? Math.PI : 0];      // the trolley goes where he goes: he turns with it, and pulls it when he backs off
}
/** What to add to a height over the ground at (x, z) for something that hangs on o's body: at an edge the two may stand on different ground. */
const hang = (o, x, z) => (bodyOf(o) ? bodyOf(o).g - LANDV.at(x, z) : 0);
function toScreen(x, y, z) {
  tmp.set(x, y + LANDV.at(x, z), z).project(camera);
  if (tmp.z >= 1 && inPlace()) return [-1e5, -1e5, false];      // behind the camera: a lens would show it mirrored
  return [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight, tmp.z < 1];
}

// ---------------------------------------------------------------- labels and floating text
const labelLayer = $('#labels');
const labels = new Map();
function label(key, html, x, y, z, cls = '') {
  let d = labels.get(key);
  if (!d) { d = el('div', 'lbl ' + cls); labelLayer.appendChild(d); labels.set(key, d); }
  if (d._h !== html) { d.innerHTML = html; d._h = html; }
  const [sx, sy, ok] = toScreen(x, y, z);
  if (ok && inPlace() && (d._look = (d._look || 0) - 1) <= 0) { d._wall = walled(x, Math.min(y, 1.4), z); d._look = 7 + (sx & 3); } else if (!inPlace()) d._wall = false;      // a name is not to be read through a wall
  const on = ok && !d._wall && sx > -100 && sx < innerWidth + 100 && sy > -50 && sy < innerHeight + 50;
  d.style.left = sx + 'px'; d.style.top = sy + 'px'; d.style.display = on ? '' : 'none';
  d._seen = true; d._x = sx; d._y = sy; d._on = on;
  return d;
}
const EMO = { cheap: '😍', fair: '🙂', pricey: '😐', robbery: '😡', notill: '❓', paid: '💰' };
const WILDV = initWildView({ scene, G, toScreen, layer: labelLayer, warm: o => Warm.add(o), heightAt: (x, z) => env.heightAt?.(x, z) || 0 });
// No name without a body: another player's comes up once the model is there, and goes where the haze has all but taken it (LOST: how far into the haze).
const LOST = 0.6;
function bodyThere(p) {
  const o = objs.get('o' + p.id), f = scene.fog; if (!o?.children[0]?.children.length) return false;
  return !inPlace() || !f || Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < f.near + (f.far - f.near) * LOST;
}
function syncLabels() {
  for (const d of labels.values()) d._seen = false;
  if (G.world) for (const e of G.world.ents) {
    if (e === G.hero || e.dead || e.despawn) continue;
    if (Math.hypot(e.x - G.hero.x, e.z - G.hero.z) > 34) continue;
    if (e.kind === 'agent') {      // named like any other player; its health shows once it matters
      const foe = e.team !== G.hero.team, o = objs.get('e' + e.id), top = topOf(o, 2.3) + hang(o, e.x, e.z), words = UI.Chat.sayingOf(e.agentId);
      const d = (label('n' + e.id, `${UIOrders.badge(G, e)}<span style="color:${foe ? '#ff8776' : '#9ecbff'}">${G.picked?.id === e.agentId ? '▸ ' : ''}${foe ? '⚔ ' : ''}${esc(e.name)}</span> <small>L${e.level}</small>${foe || e.hp < e.maxHp ? `<div class="hpb"><i style="width:${(100 * e.hp / e.maxHp).toFixed(0)}%"></i></div>` : ''}`, e.x, top, e.z, foe ? '' : 'ally')); d._e = d._who = e;
      if (words) label('os' + e.agentId, esc(words), e.x, top + 0.9, e.z, 'bubble');
      continue;
    }
    const hp = `<div class="hpb"><i style="width:${(100 * e.hp / e.maxHp).toFixed(0)}%"></i></div>`;
    const col = e.grubb ? '#ffb040' : e.boss ? '#ffb040' : e.rare ? '#e8eef8' : e.champion ? '#7ab0ff' : e.kind === 'bot' ? '#ff6050' : e.team === G.hero.team ? '#9eff9e' : e.def?.livestock && e.autoTarget == null ? '#ffe27a' : '#ffdede';
    const lv = e.kind === 'monster' || e.kind === 'ally' && !e.real ? ` <small>L${e.level}</small>` : '';
    const plate = label('n' + e.id, `${UIOrders.badge(G, e)}<span style="color:${col}">${e.rare ? '<b class="rare-star">&#9733;</b> ' : ''}${esc(e.name)}${lv}${e.rare ? ' <small class="rare-tag">RARE</small>' : ''}${e.kind === 'bot' ? ' [PvP]' : ''}${e.holding ? ' (chained to Other Rock)' : ''}</span>${hp}`, e.x, e.grubb ? 4.8 : e.boss ? Math.max(4.2 * folkSize(), topOf(objs.get('e' + e.id), 4.2 * folkSize())) : topOf(objs.get('e' + e.id), 2.3 * folkSize() * Math.max(0.7, e.scale || 1)) + hang(objs.get('e' + e.id), e.x, e.z), e.z, (e.team === G.hero.team ? 'ally' : '') + (e.grubb || e.boss ? ' boss' : e.rare ? ' elite rare' : e.champion ? ' elite' : '')); plate._e = e; plate._who = e.kind === 'ally' ? e : null;
    const told = e.kind === 'ally' && G.plan.saying(e.partyId); if (told) label('os' + e.id, esc(told), e.x, topOf(objs.get('e' + e.id), 2.3 * folkSize()) + hang(objs.get('e' + e.id), e.x, e.z) + 0.9, e.z, 'bubble');
    if (e.thought) label('t' + e.id, esc(e.thought.text), e.x, 6, e.z, 'bubble');
  }
  const shop = G.mode === 'shop' ? G.shop : G.mode === 'visit' ? G.visit?.shop : null;
  Opening.frame(label);
  if (shop) for (const c of shop.customers) if (c.emote) { const [x, z] = shopToWorld(c.x, c.z); label('m' + c.id, UI.emoteIcon(c.emote.type) || EMO[c.emote.type] || '', x, topOf(objs.get('c' + c.id), 2.4, 0.5), z, 'emote'); }
  if (G.mode === 'town' || G.mode === 'field' || G.mode === 'dungeon' || G.visit?.merchant) {
    const by = G.mode === 'dungeon' && G.nearest()?.id;
    for (const it of G.interactables()) {
      if (Math.hypot(it.x - G.hero.x, it.z - G.hero.z) > 30) continue;
      if (it.plain) continue;      // an ordinary tree: the prompt says it
      if (WILD_KINDS.has(it.of)) { if (!G.hero.chopping && Math.hypot(it.x - G.hero.x, it.z - G.hero.z) < 11) label('p' + it.id, esc(it.label), it.x, it.of === 'crop' ? 1.1 : 2, it.z, 'place'); continue; }      // (there are many: named from close by)
      if (it.kind === 'dq') { if (it.seen && !it.hide && ((it.x - G.hero.x) ** 2 + (it.z - G.hero.z) ** 2) ** 0.5 < 11 && by !== it.id) label('p' + it.id, esc(it.label), it.x, it.y, it.z, 'place'); continue; }      // the prompt says it when you are beside it
      if (it.quiet) continue;      // the prompt says it
      if (it.kind === 'fish') { if (!G.fishing) label('p' + it.id, esc(it.label), it.x, 0.5, it.z, 'place'); continue; }      // on the water; the panel takes over once the line is in
      if (it.figure) {
        const near = Math.hypot(it.x-G.hero.x, it.z-G.hero.z);
        if (near > (it.trade ? 19 : 4)) continue;
        const obj = extras.get(it.id);
        const height = (obj?.position.y || 0) + (it.stall ? 3.1 : topOf(obj?.children[0],2.5,.4));
        label('p'+it.id, esc(it.role), it.x,height,it.z,it.trade ? 'place tradesign' : 'place');
        continue;
      }
      if (it.kind === 'plot' || (it.kind === 'store' && it.plot)) { label('p' + it.id, plotSign(it.plot), it.x, 4.2, it.z, 'place sign'); continue; }
      label('p' + it.id, esc(it.label).replace(/\s*\[!\]/, '<b class="qm">!</b>'), it.x, it.kind === 'node' || it.kind === 'skin' || it.kind === 'chest' ? 1.4 : it.kind === 'store' && G.mode === 'town' ? 3.2 : topOf(npcObjs.get(it.id), 2.6, 0.5), it.z, 'place');
    }
  }
  for (const o of G.others) if (visiblePeer(o) && bodyThere(o)) {
    const pal = SOC.inGroup(o.id), foe = !pal && o.real && fieldSession?.dangerous && exposed(G, o), po = objs.get('o' + o.id), top = po?.userData.spirit ? po.position.y - LANDV.at(o.x, o.z) + 2.2 : topOf(po, 2.3) + hang(po, o.x, o.z);
    label('o' + o.id, `<span style="color:${foe ? '#ff8776' : pal ? '#7dffb0' : '#9ecbff'}">${G.picked?.id === o.id ? '▸ ' : ''}${foe ? '⚔ ' : ''}${esc(o.name)}${o.tag ? ` <span class="tag">&lt;${esc(o.tag)}&gt;</span>` : ''}</span>${o.agent ? ` <small>L${o.level}</small>` : ''}`, o.x, top, o.z)._who = o.real || o.agent ? o : null;
    const words = (o.real || o.agent) && (UI.Chat.sayingOf(o.id) || G.plan.saying(o.id)); if (words) label('os' + o.id, esc(words), o.x, top + 0.9, o.z, 'bubble');
  }
  if (G.enc && G.zone?.twoRocks) { label('rockA', 'Rock', G.enc.rock.x, 3.2, G.enc.rock.z, 'place'); label('rockB', 'Other Rock', G.enc.other.x, 3, G.enc.other.z, 'place'); }
  if (G.mode === 'duel' && G.duel?.over) label('leave', 'Press E to leave', G.hero.x, 2.6, G.hero.z, 'place');
  for (const b of JOBSV.bubbles()) label('dq' + b.id, esc(b.text), b.x, b.y, b.z, 'bubble');
  for (const b of FOLKV.barks()) label('tf' + b.id, esc(b.text), b.x, topOf(b.obj, 2.4, 0.9), b.z, 'bubble');   // townsfolk chatter, a guard's word
  const said = UI.Chat.saying(); if (said && G.hero) label('tsay', esc(said), G.hero.x, topOf(heroObj(), 3.1, 1.1) + hang(heroObj(), G.hero.x, G.hero.z), G.hero.z, 'bubble');
  for (const [k, d] of labels) if (!d._seen) { d.remove(); labels.delete(k); }
  UI.Plates.layout(labels, { hero: G.hero, target: G.target });   // stack, fade and thin out nameplates (js/ui-plates.js)
}
// Floating combat text (damage, heals, crowd control, announcements) is drawn by js/vfx.js from G.fx: FX.frame in render().

// ---------------------------------------------------------------- title / character creation
const pick = { race: 'hearthfolk', cls: null, ruleset: 'pve' };
function buildTitle() {
  const races = $('#races');
  for (const r of W.RACES) {
    const c = el('div', 'card-opt' + (r.id === pick.race ? ' sel' : ''), `<i class="crest">${UI.raceCrest(r.id)}</i><b>${esc(r.name)}</b><small>${esc(W.ZONE[r.startZone].name)}, ${esc(W.REGIONS.find(x => x.id === r.region)?.name)}</small><small class="perk">${esc(r.perk.name)}: ${esc(r.perk.text)}</small>`);
    c.onclick = () => { pick.race = r.id; [...races.children].forEach(x => x.classList.remove('sel')); c.classList.add('sel'); validate(); showPick(); };
    races.appendChild(c);
  }
  const cl = $('#classes');
  for (const [id, c] of Object.entries(G.classes)) {
    const card = el('div', 'card-opt', `<i class="crest">${UI.classCrest(id)}</i><b>${esc(c.name)}</b><small class="roles">${esc((c.roles || []).join(' · '))}</small><small>${esc(c.armorType || '')} armor · ${esc(c.resource || '')}</small>`);
    card.dataset.cls = id;
    card.onclick = () => { pick.cls = id; [...cl.children].forEach(x => x.classList.remove('sel')); card.classList.add('sel'); validate(); showPick(); };
    cl.appendChild(card);
  }
  $('#cname').oninput = validate;
  document.querySelectorAll('input[name=ruleset]').forEach(r => r.onchange = () => { pick.ruleset = r.value; $('#pvp-confirm').classList.toggle('hidden', r.value !== 'pvp'); validate(); showPick(); });
  $('#pvp-ok').onchange = validate;
  $('#join').onclick = () => join();
  showPick();
}
// the strip under the class grid: who you are about to be, and the six skills that come with it
function showPick() {
  UI.Menu.previewNew(pick);      // and the hero itself, on the turntable (js/ui-hero-stage.js)
  const c = pick.cls && G.classes[pick.cls], r = W.RACE[pick.race];
  $('#pick-detail').innerHTML = c
    ? `<div class="pd-top"><b>${esc(r?.name || '')} ${esc(c.name)}</b><span class="pd-meta">${esc(c.armorType || '')} · ${esc(c.resource || '')}</span></div><p>${esc(c.desc || '')}</p><div class="pd-abil">${(c.abilities || []).map(a => `<span title="${esc(a.name)} (level ${a.unlock}): ${esc(a.description || '')}${a.stealthed ? esc(' ' + otherVersion(a)) : ''}">${UI.abilityIcon(a, pick.cls)}</span>`).join('')}<em>six skills by level 20</em></div>`
    : `<div class="pd-top"><b>${esc(r?.name || '')}</b><span class="pd-meta">${esc(W.REGIONS.find(x => x.id === r?.region)?.name || '')}</span></div><p>${esc(r?.lore || '')}</p><div class="pd-abil"><em>Pick a class to see its skills.</em></div>`;
  if (c && pick.ruleset === 'pvp' && Net.isOnline()) {
    $('#pick-detail .pd-abil').innerHTML = fieldBar(pick.cls).map(m => `<span title="${esc(m.title + ' · ' + moveStats(m) + ' — ' + moveHint(m))}">${moveIcon(pick.cls, m)}</span>`).join('') + '<em>Field PvP skills · available immediately</em>';
  }
}
function validate() {
  const name = $('#cname').value.trim();
  const taken = UI.Menu.nameError(name, pick.ruleset);   // '' unless the menu flow says the name or the server is used up (js/ui-menu.js)
  const ok = pick.race && pick.cls && name.length >= 2 && (pick.ruleset === 'pve' || $('#pvp-ok').checked) && !taken;
  $('#join').disabled = !ok; $('#join-status').textContent = taken;
  return ok;
}
let joining = false, fieldSession;
async function join(opts) {
  if (joining) return;
  joining = true;
  $('#join').disabled = true;
  $('#join-error')?.remove();
  const o = opts || { name: $('#cname').value.trim(), race: pick.race, cls: pick.cls, ruleset: pick.ruleset, ...UI.Menu.seat() };
  $('#join-status').textContent = 'Finding a server...';
  UI.Loading.show('Aisle of the Damned', 'Finding a server');
  // the ground's pictures come behind the title screen: wait a moment for them when Play was pressed at once
  await Promise.race([env.groundReady, new Promise(r => setTimeout(r, 1500))]);
  // Give the selected race's actual mesh priority over scenery and later zones.
  preload([heroFile('hero_' + o.cls, o.race)]);
  try {
    if (window.AOTD_SUPABASE && !URLP.has('offline') && Net.netMode() !== 'online') {
      throw new Error('The server is unavailable. Reload to retry or open ?offline for local play.');
    }
    await G.start({ ...o, opening: Opening.wanted() });
    fieldSession?.stop();
    fieldSession = Net.isOnline() && G.char.ruleset === 'pvp'
      ? connectField(G, Net, initPvP, {
        ready: () => !UI.Intro.active() && $('#loading').classList.contains('hidden'),
        warn: fieldWarning,
        onFight: () => {
          closePanels(); UI.hideTip(); UI.Menu.toggleSys(false); document.activeElement?.blur();
          if (!$('#confirm').classList.contains('hidden')) $('#confirm-no').click();
          // Show queued quest text again after the attack so the player can move.
          $('#popup').classList.add('hidden');
        },
      })
      : null;
  } catch (err) {
    UI.Loading.done(0);
    G.char = null;
    $('#join-status').textContent = '';
    const notice = el('div', 'join-error');
    notice.id = 'join-error';
    notice.setAttribute('role', 'alert');
    notice.textContent = err.message || 'Unable to enter this server. Please retry.';
    $('#title').append(notice);
    if (/four characters per server/i.test(err.message)) UI.Menu.showFullRoster();
    setTimeout(() => notice.remove(), 9000);
    return;
  } finally {
    joining = false;
    if (opts) $('#join').disabled = false; else validate();
  }
  $('#join-status').textContent = '';
  $('#title').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  SOC.start(); G.trade.start(); G.commissions.start();
  UI.Menu.entered(o); if (G.popup?.kind === 'story') UI.Intro.play({ G });   // a character's first time in the world: the fly-in, then its story page
  buildSkillbar();
  ensureZone(true); camFollow(0, true);
}

// ---------------------------------------------------------------- HUD
function abilityKind(a) { return a.heal ? 'heal' : a.cc ? a.cc.kind : a.type; }

// Only list other players, never the decorative wanderers. Keep focused buttons
// in place as position updates arrive and recheck range on click.
const nearby = $('#pvp-nearby');
const warning = $('#pvp-warning');
function fieldWarning(danger, zone) {
  warning.hidden = !zone && G.mode !== 'town';
  warning.dataset.danger = String(danger);
  const inTown = G.mode === 'town' || !exposed(G);
  warning.innerHTML = danger
    ? '<b>⚔ Open PvP</b><span>Anyone can attack. Unlocked items drop on death.</span>'
    : G.char?.ghost ? '<b>You are a ghost</b><span>Nobody can attack you. Fly back to your body.</span>'
    : inTown ? '<b>Safe town</b><span>Outside town, anyone can attack you.</span>' : '<b>Entering PvP territory</b>';
  for (const animation of warning.getAnimations()) animation.currentTime = 0;
  if (danger) G.say(`Open PvP. Right-click a player within ${G.pvp.range} m to attack. Death drops unlocked items.`, 'warn');
}
function opponents() {
  if (!fieldSession?.dangerous || !exposed(G) || !G.hero.alive || G.popup || G.deathReport) return [];
  return G.pvp.fieldPeers().filter(o => o.real && !SOC.inGroup(o.id) && o.zone === G.zoneId && exposed(G, o) && Math.hypot(o.x - G.hero.x, o.z - G.hero.z) <= G.pvp.range);
}
function showOpponents() {
  const peers = opponents();
  const clear = peers.map(o => hasSight(G.zone, G.hero, o));
  const verb = G.pvp?.hidden ? 'Backstab' : 'Attack';
  const rear = peers.map(o => G.pvp.hidden && F.C.behind(G.hero,o));
  const ids = verb + peers.map((o, i) => o.id + ':' + clear[i] + ':' + rear[i]).join(',');
  if (nearby.dataset.ids === ids) return;
  nearby.dataset.ids = ids;
  nearby.hidden = !peers.length;
  nearby.innerHTML = peers.map((o, i) => `<button data-attack="${esc(o.id)}" class="${rear[i] && clear[i] ? 'rear-ready' : ''}" aria-label="${verb} ${esc(o.name)}"${clear[i] ? '' : ' disabled title="Move around the obstacle to attack"'}><i>${UI.classCrest(o.cls)}</i><span>${esc(o.name)}</span><b>${!clear[i] ? 'Blocked' : G.pvp.hidden && !rear[i] ? 'Move behind' : verb}</b></button>`).join('');
}
nearby.onclick = ev => {
  const id = ev.target.closest('[data-attack]')?.dataset.attack;
  const peer = opponents().find(o => o.id === id);
  if (peer) G.pvp.attack(peer);
  else G.say(`Move within ${G.pvp.range} m of the player outside town.`, 'warn');
};
function abilityLines(a) {
  const m = G.pvp?.aim && sneakMove(a.id);
  if (m) return [
    { text: m.title + ' · PvP', color: '#ffd36b' }, { text: moveHint(m), cls: 'desc' },
    { row: ['Range', m.range + ' m'] }, { row: ['Cooldown', m.cd + 's'] },
  ];
  const other = otherVersion(a);
  const ccTxt = a.cc ? `${a.cc.kind}: ${a.cc.duration}s on players, ${a.cc.duration * F.CC_PVE_MULT}s on monsters` : '';
  return [{ text: a.name, color: '#ffd36b' }, { text: `${a.type}${a.cast ? ` · ${a.cast}s cast` : ' · instant'}`, color: '#ccc' }, { text: a.description || '', cls: 'desc' }, ccTxt && { text: ccTxt, cls: 'gold' }, other && { text: other, color: a.open ? '#ffcf8a' : '#c3a6ff' }, { rule: true },
    { row: ['Cost', `${a.cost || 0} ${G.hero?.resName || ''}`.trim()] }, { row: ['Cooldown', `${a.cooldown || 0}s`] }, { row: ['Learned at', `level ${a.unlock}`], cls: 'dim' }].filter(Boolean);
}
function paintSkill(s, a, i) {
  s.innerHTML = `<span class="k">${esc(UI.Keys.label(a.key || 'skill' + (i + 1)))}</span>${UI.abilityIcon(a, G.char.cls)}<div class="cd"></div><div class="cdn"></div><i class="lk">${UI.menuIcon('lock')}</i>`;
  s.dataset.skill = a.name;
  if (s.dataset.kind) s.classList.remove(s.dataset.kind);
  s.classList.add(s.dataset.kind = 'kind-' + abilityKind(a));
  s.classList.toggle('from-stealth', !!a.open);
  s.setAttribute('aria-label', a.name + '. ' + a.description);
  s.onmouseenter = ev => {
    s.hoverEvent = ev;
    showTip(ev, abilityLines(a), { icon: UI.abilityIcon(a, G.char.cls), foot: a.key ? `key ${UI.Keys.label(a.key)}` : `skill ${i + 1}` });
  };
  if (s.hoverEvent) s.onmouseenter(s.hoverEvent);
}
const skillSlots = () => [...$('#skillbar').children, ...$('#raisebar').children];      // one for each of G.abilityList(), in its order: the resurrection is last
function buildSkillbar() {
  const bar = $('#skillbar'), end = $('#raisebar'); bar.innerHTML = end.innerHTML = '';
  G.abilityList().forEach((a, i) => {
    const s = el('div', 'slot');
    paintSkill(s, a, i);
    s.dataset.lv = 'Lv ' + a.unlock;
    s.onclick = () => G.cast(i);
    s.onmouseleave = () => { s.hoverEvent = null; hideTip(); };
    (a.resurrect ? end : bar).appendChild(s);
  });
}
function setBar(sel, v, max, text) { const b = typeof sel === 'string' ? $(sel) : sel; if (!b) return; b.querySelector('i').style.width = (100 * Math.max(0, v) / Math.max(1, max)).toFixed(1) + '%'; const s = b.querySelector('span'); if (s) s.textContent = text ?? UI.pair(Math.round(v), Math.round(max)); }
let hudT = 0, lastLevel = 0, lastZoneTitle = '';
function zoneTitle() {
  if (G.mode === 'town') return 'Brindlemarket';
  if (G.mode === 'field') return `${G.zone?.name} (${[...new Set(G.zone?.levels)].join('-')})${G.zone?.contested ? ' - contested' : ''}`;
  if (G.mode === 'dungeon') return `${G.inst?.name} (dungeon, level ${G.inst?.level})`;
  if (G.mode === 'shop') return G.home && G.store?.id === G.home.id ? 'Your studio flat (the shop)' : 'Your store';
  if (G.mode === 'loft') return 'Your studio flat (upstairs)';
  if (G.mode === 'yard') return 'Your yard';
  if (G.mode === 'visit') return `${G.visit?.name}'s shop`;
  if (G.mode === 'duel') return 'Duel arena (PvP rules)';
  return '';
}
let askedRaise = null;
function askRaise() {      // a healer's offer (js/raise.js)
  const o = G.raiseOffer; if (o === askedRaise || o && !$('#confirm').classList.contains('hidden')) return;
  if (!o && askedRaise && $('#confirm-title').textContent === 'Come back to life?') $('#confirm-no').click();      // it has run out
  askedRaise = o; if (!o) return;
  confirmBox('Come back to life?', `${o.from} is bringing you back. You get up where they are, with some of your health.`, () => { $('#death').classList.add('hidden'); G.acceptRaise(); }, 'Come back');
}
function renderHud(force) {
  askRaise();
  showOpponents();
  if (!G.hero || !G.char) return;
  const h = G.hero, c = G.char, w = G.world;
  if (c.level !== lastLevel || skillSlots().length !== G.abilityList().length) {
    const was = lastLevel; lastLevel = c.level; buildSkillbar();
    if (was && c.level > was) { if (UI.automated) { const ns = G.abilityList().filter(a => a.unlock > was && a.unlock <= c.level).map(a => a.name); UI.banner(`Level ${c.level}`, ns.length ? `New skill${ns.length > 1 ? 's' : ''}: ${ns.join(', ')}` : '', 'gold'); } else UI.Toasts.levelUp(was); }   // the level-up card: what grew, new skills, what opens (js/ui-toasts.js)
  }
  $('#me .fname').innerHTML = `<span>${esc(c.name)}</span><span>${esc(G.clsDef().name)}</span>`;
  hudPortrait('#me', c.cls, () => UI.classCrest(c.cls), c.level);
  PORT.attach($('#me .pic'), h, { every: 0.3 }); UI.Auras.sync($('#me-auras'), w, h);
  setBar('#me .hp', h.hp, h.maxHp);
  $('#hud').classList.toggle('lowhp', h.hp > 0 && h.hp < h.maxHp * 0.3);
  const rb = $('#me .res'); rb.className = 'bar res ' + (h.res.type || '');
  const rage = h.res.type === 'rage';
  setBar('#me .res', h.res.cur, h.res.max, `${rage ? Math.floor(h.res.cur) : Math.round(h.res.cur)} ${h.resName || ''}`);
  combatInfo(w,h);
  setBar('#me .xp', c.xp, G.xpToNext(c.level));
  setBar('#xpbar', c.xp, G.xpToNext(c.level));
  $('#gold').textContent = UI.fmtPurse(c.gold);
  const srv = G.server;
  $('#server').innerHTML = `<span class="${c.ruleset}">${esc(srv?.name || '')}</span> &nbsp;${srv?.pop ?? '?'}/${srv?.cap ?? 128}${G.agents.on ? ` + ${G.agents.count()} agents` : ''}<br><small>${c.ruleset === 'pvp' ? `<span class="pvp">${srv?.online ? (fieldSession?.dangerous ? 'Open PvP' : 'Protected') : 'Practice'}</span>` : '<span class="pve">PvE: safe</span>'}${srv?.online ? ' - online' : srv?.backend === 'offline' ? ' - local world' : ' - offline'}</small>`;
  const zt = zoneTitle(); $('#zone').textContent = zt;
  if (zt && zt !== lastZoneTitle) { lastZoneTitle = zt; UI.zoneBanner(zt); }
  // skills
  const slots = skillSlots();
  G.abilityList().forEach((a, i) => {
    const s = slots[i]; if (!s) return;
    if (s.dataset.skill !== a.name) paintSkill(s, a, i);
    const peer = G.pvp?.aim, move = peer && sneakMove(a.id);
    s.classList.toggle('rear-ready', !!a.rearOnly && (peer ? !G.pvp.backstabIssue(peer) : F.C.canUse(w, h, a.id, G.target?.id).ok));
    const locked = c.level < a.unlock && !move;
    s.classList.toggle('locked', locked);
    const cd = locked ? 0 : G.pvp?.canHide && a.stealth && !a.vanish ? G.pvp.cooldown : move ? G.pvp.moveCooldown(a.id) : F.cooldownLeft(w, h, a.id);
    s.querySelector('.cd').style.setProperty('--p', locked ? '0' : Math.min(1, cd / Math.max(0.01, move ? move.cd : a.cooldown || 1)).toFixed(3));
    s.querySelector('.cdn').textContent = cd > 0.5 && !locked ? Math.ceil(cd) : '';
    s.classList.toggle('oom', !move && !locked && (h.res.cur < (a.cost || 0) || !!(a.oncePerStealth && h.sneaked?.[a.id]) || !!(a.stealth && !a.vanish && !h.stealthed && G.noHiding())));
  });
  UI.Pet.sync(); UI.Meter.sync();
  // cast bar
  const cb = $('#castbar');
  cb.classList.toggle('hidden', !h.casting);
  if (h.casting) { const tot = h.casting.ab.cast, left = h.casting.endsAt - w.t; setBar(cb, tot - left, tot, `${h.casting.ab.name} ${left.toFixed(1)}s`); }
  // target
  const t = G.target && G.target.alive ? G.target : null;
  $('#targetframe').classList.toggle('hidden', !t);
  if (!t) { PORT.attach($('#targetframe .pic'), null); UI.Auras.sync($('#target-auras'), w, null); }
  if (t) {
    $('#targetframe .fname').innerHTML = `<span>${UIOrders.badge(G, t)}${esc(t.name)}</span><span>${t.kind === 'agent' ? 'agent' : t.kind === 'bot' ? 'PvP ' : ''}${t.rare ? 'rare' : t.champion ? 'champion' : t.boss ? 'boss' : esc(W.FAMILIES[t.def?.family]?.name || '')}</span>`;
    hudPortrait('#targetframe', t.id, () => UI.mobIcon(t), t.level || 1);
    PORT.attach($('#targetframe .pic'), t, { every: 0.12, side: -1 }); UI.Auras.sync($('#target-auras'), w, t);
    const tf = $('#targetframe'); tf.classList.toggle('boss', !!(t.boss || t.grubb)); tf.classList.toggle('elite', !!t.champion && !t.boss); tf.classList.toggle('rare', !!t.rare); tf.classList.toggle('hostile', t.team !== h.team); const human = !!personOf(t); if (tf.classList.contains('person') !== human) { tf.classList.toggle('person', human); if (human) { tf.setAttribute('role', 'button'); tf.tabIndex = 0; tf.setAttribute('aria-label', 'Menu: trade, whisper, invite'); } else { tf.removeAttribute('role'); tf.removeAttribute('tabindex'); tf.removeAttribute('aria-label'); } }
    setBar('#targetframe .hp', t.hp, t.maxHp);
    const tcb = $('#targetframe .bar.cast');
    tcb.classList.toggle('hidden', !t.casting);
    if (t.casting) { const tot = t.casting.ab.cast, left = t.casting.endsAt - w.t; setBar(tcb, tot - left, tot, `${t.casting.ab.name} (interrupt!)`); }
    $('#targetframe .ccline').textContent = t.grubb && G.enc ? `lap ${G.enc.laps} (+${Math.round(G.enc.laps * 5)}% damage)${G.enc.evading ? ' EVADING' : ''}` : '';   // crowd control now shows as icons in the aura row
    $('#targetframe .thought').textContent = t.def?.livestock ? 'Livestock · XP at level 1 only' : t.thought?.text || '';
  }
  // the Two Rocks encounter frame
  const enc = G.enc, g = enc && G.grubb();
  const near = g && Math.hypot(g.x - h.x, g.z - h.z) < 45;
  $('#encounter').classList.toggle('hidden', !near);
  if (near) {
    const st = G.encounterStatus();
    const hpBar = `<div class="bar hp"><i style="width:${Math.max(st.hpPct > 0 ? 0.6 : 0, st.hpPct).toFixed(1)}%"></i><span>Grubb ${st.hpLabel} (${st.hp} / ${st.maxHp})</span></div>`;
    const html = enc.phase === 1
      ? `<b>The Two Rocks</b> - Phase 1, the Patrol: lap ${st.laps} (+${st.lapBonus}% damage)${st.evading ? ' <span class="warn">EVADING</span>' : ''}${st.calm ? ' - calm' : ''}${hpBar}`
      : enc.phase === 2
        ? `<b>The Two Rocks</b> - Phase 2, Other Rock${hpBar}<div class="bar drag"><i style="width:${st.dragPct.toFixed(1)}%"></i><span>Other Rock dragged ${st.dragged.toFixed(1)} / ${st.dragOut} m${st.pulling ? ` - ${st.pulling} pulling` : ''}</span></div><div class="repos">Repossessors left <b>${st.reposLeft}</b> / ${st.reposTotal} ${'<i class="pip on"></i>'.repeat(st.reposLeft)}${'<i class="pip"></i>'.repeat(Math.max(0, st.reposTotal - st.reposLeft))} - wave ${st.wave}/${st.waves}</div>`
        : `<b>The Two Rocks</b> - Other Rock slides home${hpBar}`;
    if ($('#encounter')._h !== html) { $('#encounter').innerHTML = html; $('#encounter')._h = html; }
  }
  // party
  Social.tick(); Group.tick(w, h); Plan.tick();

  // log
  UI.Chat.render(G.log);

  // quest tracker
  const ql = G.questLog();
  UI.hudTick(G, ql);   // toasts, handbook tips, changing tooltips (js/ui.js)
  const pin = pinOf(c.flags.questPin, ql);
  if (!pin) delete c.flags.questPin;
  const tr = trackerRows(ql,pin);
  const bod = G.bodyHere?.(), here = G.mode === 'field' ? G.zoneId : G.mode;
  const trB = bod ? `<div class="t body">${c.ghost ? 'You are a ghost: fly to your body' : 'Your body'}${bod.items.length ? ` (${bod.items.length} stack${bod.items.length > 1 ? 's' : ''})` : ''}</div><div class="s">${esc(G.zoneName(bod.zone))}${bod.zone === here && G.hero ? ', ' + Math.round(Math.hypot(bod.x - G.hero.x, bod.z - G.hero.z)) + ' m' : ''} · ${Corpse.clock(bod)} left${bod.ruleset === 'pvp' ? ' · anyone can loot it' : ''}</div>` : '';
  UIJobs.tick();
  const trEl = $('#tracker'), trH = trB + UIJobs.tracker() + tr; if (trEl._h !== trH) { trEl.innerHTML = trH; trEl._h = trH; }
  // prompt
  const nr = G.nearest();
  const pr = $('#prompt');
  pr.classList.toggle('hidden', !nr); pr.classList.toggle('fish', nr?.kind === 'fish');
  if (nr) { const ph = `<kbd>${esc(UI.Keys.label('interact'))}</kbd>${esc(nr.label)}`; if (pr._h !== ph) { pr.innerHTML = ph; pr._h = ph; } }
  { const g = G.flight.on, fh = $('#flyhint'); if (g && flyHint.of !== G.char.ghost.at) { flyHint.of = G.char.ghost.at; flyHint.till = G.time + 25; }      // a ghost is told its keys while they are new to it
    const on = g && G.time < flyHint.till && !G.deathReport; fh.classList.toggle('hidden', !on); if (on) { const t = flyKeys(); if (fh._h !== t) fh.innerHTML = fh._h = t; } }
  FARMUI.tick();
  // shop bar
  const inShop = G.mode === 'shop';
  $('#shopbar').classList.toggle('hidden', !inShop);
  if (inShop) {
    const s = G.shop;
    const sh = `<b class="neon ${s.open ? 'on' : ''}">${s.open ? 'OPEN' : 'CLOSED'}</b><span class="st"><b>${s.customers.length}</b> in store · <b>${Shop.stockCount(s)}</b> stocked · <b>${s.sales.length}</b> sold${s.cashier ? ' · ' + esc(s.cashier.name) : ''}${G.playerAtTill() ? ' · you are at the till' : ''}</span>`;
    if ($('#shopstat')._h !== sh) { $('#shopstat').innerHTML = sh; $('#shopstat')._h = sh; }
    $('#btn-open').textContent = s.open ? 'Close doors' : 'Open doors';
    $('#btn-open').classList.toggle('on', s.open);
    [...$('#buildbtns').children].forEach(b => b.classList.toggle('on', build.type === b.dataset.type));
  }
  renderPanels(force);
  questArrow(pin);
  drawCompass();
  if (G.deathReport && ($('#death').classList.contains('hidden') || $('#death')._sig !== deathSig(G.deathReport))) showDeath(G.deathReport);   // again when the server's body comes back
  if (G.popup && UI.Cards.story(G.popup)) { G.popup = UI.Cards.reading(); if (!G.popup) $('#popup').classList.add('hidden'); }   // in a fight a story page waits as a card (js/ui-cards.js)
  if (G.popup?.fly) { delete G.popup.fly; UI.Intro.play({ G }); }      // first time outside, after the first sale (js/opening.js)
  if (G.popup && !G.pvp?.active && $('#popup').classList.contains('hidden') && !UI.Intro.active()) showPopup(G.popup);
}
// A body to run back to (js/corpse-run.js): the character as it was when it fell (b.look: class, race, gear) lying on a ring,
// under a tall beam seen from far off. Yours is blue-white, another player's (PvP) is red. A spilled cart lies on its side.
function bodyFigure(b) {
  const h = [...String(b.id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7), turn = new THREE.Group();
  turn.rotation.y = b.face ?? h % 628 / 100;
  if (b.kind === 'cart') { const o = spawn('fix_cart'); o.rotation.z = Math.PI / 2; o.position.set(0.45, 0.35, 0); turn.add(o); return { turn, fig: null }; }
  const l = b.look, cls = G.classes[l?.cls] ? l.cls : 'bouncer', onBack = h % 3 > 0;
  const fig = spawn('hero_' + cls, { race: l?.race, tint: D.RACES[l?.race]?.tint, onLoad: () => { const c = fig.userData.char; if (c) { c.deadDir = onBack ? -1 : 1; c.deadT = 9; } } });      // long down: no falling over when you come into sight of it
  fig.position.z = onBack ? 0.8 : -0.8;                                  // the middle of the body on the middle of the ring, not the feet
  Object.assign(fig.userData, { ent: { dead: true, id: 0, hp: 0, maxHp: 1, classId: cls }, look: l?.gear || null, legendBag: !!l?.bag });
  turn.add(fig); return { turn, fig };
}
function bodyMarker(b, mine) {
  const col = mine ? '#c8e8ff' : '#ff8a8a', g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 14, 14, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = 8.1;      // from above the body up: it does not wash out what they wore
  const { turn, fig } = bodyFigure(b);
  g.add(turn, ring, beam); g.userData.beam = beam; g.userData.fig = fig;
  return g;
}
function hudPortrait(sel, key, make, lvl) {
  const p = $(sel + ' .portrait'); if (!p) return;
  if (p._k !== key) { p._k = key; p.querySelector('.pic').innerHTML = make(); }
  const l = p.querySelector('.lvl'); if (l.textContent !== String(lvl)) l.textContent = lvl;
}
function combatInfo(w,h) {
  const lines = [];
  if (h.alive && !G.pvp?.active && (G.mode === 'field' || G.mode === 'dungeon')) {
    const enemy = G.target?.kind === 'monster' && G.target.alive;
    if (h.stealthed && h.classId === 'shoplifter') {
      const peer = G.pvp?.aim, t = peer || G.target, key = UI.Keys.label('skill1');
      const reason = peer ? G.pvp.backstabIssue(peer) : F.C.canUse(w, h, 'backstab', t?.id).reason;
      if (G.pvp?.hidden) lines.push(`Hidden · ${G.pvp.remaining}s${peer ? ' · ' + peer.name : ''}`);
      lines.push(`[${key}] Backstab · ${!reason ? 'Ready' : reason === 'range' ? 'Move within 3 m' : reason === 'cover' ? 'Move around cover' :
        reason === 'behind' ? 'Move behind the target' : reason === 'bad target' ? 'Select an enemy' :
        reason === 'resource' ? `Needs ${G.abilityList()[0].cost} energy` : 'Not ready'}`);
      if (peer || t?.alive && t.team !== h.team) lines.push('Arrow faces forward · Strike from the rear arc');
    } else if (enemy && h.res.type === 'rage') {
      const cut = G.abilityList()[0];
      if (h.res.cur < cut.cost) lines.push('Right-click to swing · Deal or take damage for Rage',
        `Prime Cut needs ${Math.ceil(cut.cost-h.res.cur)} more Rage`);
      else if (!F.cooldownLeft(w,h,cut.id)) lines.push(`[${UI.Keys.label('skill1')}] Prime Cut ready`);
    } else if (G.canChime() && G.char.level < 4 && (enemy || !G.char.kills)) {
      lines.push(`[${UI.Keys.label('skill7')}] Door Chime · Solo ranged attack`);
    }
    if (h.hp < h.maxHp) {
      const left = Math.ceil(F.recoveryDelay(w,h));
      lines.push(left ? `Healing in ${left}s without combat` : `Recovering ${COMBAT.healRate*100}% health per second`);
    }
  }
  const box = $('#combat-info'), text = lines.join('\n');
  if (box.textContent !== text) box.textContent = text;
}
function drawCompass() {
  const cv = $('#compass'), cx = cv.getContext('2d'), Wd = 120, R = 56;
  cx.setTransform(cv.width / Wd, 0, 0, cv.width / Wd, 0, 0);
  cx.clearRect(0, 0, Wd, Wd);
  cx.save(); cx.translate(Wd / 2, Wd / 2);
  const dirOf = (wx, wz) => RIG.onScreen(wx, wz);
  const mark = (wx, wz, color, txt) => { const [dx, dy] = dirOf(wx, wz); cx.fillStyle = color; cx.font = 'bold 11px sans-serif'; cx.textAlign = 'center'; cx.fillText(txt, dx * (R - 9), dy * (R - 9) + 4); };
  const scale = R / 30;
  if (G.mode === 'dungeon' && G.floor?.cave) { caves.step(G.floor, G.hero.x, G.hero.z); caves.mini(cx, G.hero.x, G.hero.z, dirOf, scale, R); }
  mark(0, -1, '#fff', 'N');
  // Match the ring to the nearest defeated monster's home, even after a chase.
  const camp = $('#camp-info');
  let info = '', waiting = null, best = 30;
  if (G.mode === 'field' && !G.pvp?.active) {
    for (const rs of G.respawns) {
      const d = distanceToSpawn(G.hero,rs.m);
      if (d <= best) { best = d; waiting = rs; }
    }
    const nearby = new Set();
    cx.save(); cx.beginPath(); cx.arc(0,0,R,0,Math.PI*2); cx.clip();
    const ring = (p,r,color) => {
      const d = distanceToSpawn(G.hero,p), [x,z] = dirOf(p.x-G.hero.x,p.z-G.hero.z);
      cx.beginPath(); cx.arc(x*d*scale,z*d*scale,r*scale,0,Math.PI*2);
      cx.fillStyle = color+'22'; cx.fill(); cx.strokeStyle = color; cx.lineWidth = 1.2; cx.stroke();
    };
    for (const e of G.world.ents) {
      const c = e.spawn?.camp;
      if (!e.alive || !c || c.fill || nearby.has(c) || distanceToSpawn(G.hero,c)>30) continue;
      nearby.add(c);
      ring(c,5,'#ec8268');
    }
    if (waiting) {
      const color = best < RESPAWN.clearance ? '#ffbe55' : '#9ee790';
      ring(waiting.m,RESPAWN.clearance,color);
      ring(waiting.m,1.9,color);
      const name = W.creature(waiting.m.def)?.name || 'Monster';
      info = name+' · '+Math.round(best)+' m\n'+spawnHint(waiting,G.hero,G.time);
    } else if (nearby.size) {
      info = 'Monster camp'+(nearby.size>1?'s':'')+' nearby · Red rings on map';
    }
    cx.restore();
  }
  if (camp.textContent !== info) camp.textContent = info;
  const dot = (x, z, col, r = 2.5) => { const dx = x - G.hero.x, dz = z - G.hero.z; if (Math.hypot(dx, dz) > 30) return; const [sx, sy] = dirOf(dx, dz); const l = Math.hypot(dx, dz) * scale; cx.fillStyle = col; cx.beginPath(); cx.arc(sx * l, sy * l, r, 0, 7); cx.fill(); };
  for (const p of G.nearMarket(30)) if (p.trade) dot(p.x,p.z,'#ffcb61',2.2);
  // a chevron on the rim pointing at something farther than the map shows (at the spot itself when it is on the map)
  const arrow = (x, z, col, txt) => {
    const dx = x - G.hero.x, dz = z - G.hero.z, d = Math.hypot(dx, dz); if (d < 3) return;
    const [sx, sy] = dirOf(dx, dz), r = Math.max(15, Math.min(R - 7, d * scale)), a = Math.atan2(sy, sx);   // never on top of you
    cx.save(); cx.translate(sx * r, sy * r); cx.rotate(a);
    cx.fillStyle = col; cx.strokeStyle = '#000'; cx.lineWidth = 1.6; cx.lineJoin = 'round';
    cx.beginPath(); cx.moveTo(7, 0); cx.lineTo(-5, -6); cx.lineTo(-2, 0); cx.lineTo(-5, 6); cx.closePath(); cx.stroke(); cx.fill();
    cx.restore();
    if (txt) { cx.font = 'bold 9px sans-serif'; cx.textAlign = 'center'; cx.lineWidth = 2.5; cx.strokeStyle = '#000c'; const lr = r > 30 ? r - 14 : r + 13, lx = sx * lr, ly = sy * lr + 3; cx.strokeText(txt, lx, ly); cx.fillStyle = col; cx.fillText(txt, lx, ly); }
  };
  // the quest arrow's target: a gold diamond with a "!" on the map, a gold chevron on the rim when it is farther
  const quest = t => {
    const dx = t.x - G.hero.x, dz = t.z - G.hero.z, d = Math.hypot(dx, dz);
    if (d * scale > R - 8) { arrow(t.x, t.z, '#ffe14a', 'quest'); return; }
    const [sx, sy] = dirOf(dx, dz), px = sx * d * scale, py = sy * d * scale;
    cx.save(); cx.translate(px, py); cx.rotate(Math.PI / 4); cx.fillStyle = '#ffe14a'; cx.strokeStyle = '#000'; cx.lineWidth = 1.6; cx.fillRect(-4.5, -4.5, 9, 9); cx.strokeRect(-4.5, -4.5, 9, 9); cx.restore();
    cx.fillStyle = '#3a2200'; cx.font = 'bold 8px sans-serif'; cx.textAlign = 'center'; cx.fillText('!', px, py + 3);
  };
  if (G.mode === 'town') { const g = TOWN.spots.find(x => x.id === 'gate'); arrow(g.x, g.z, '#7aff6a', 'wood'); if (G.store?.city === 'brindlemarket') arrow(G.store.door[0], G.store.door[1], '#ffd84a', 'store'); else { const l = TOWN.spots[0]; arrow(l.x, l.z, '#ffd84a', 'lettings'); } for (const o of G.others) dot(o.x, o.z, SOC.inGroup(o.id) ? '#7dffb0' : '#9ecbff'); }
  if (G.mode === 'field' && G.zone) {
    if (G.zone.land) compassCliffs(cx, G.zone.land, dirOf, scale, R);
    if (G.zone.water || Math.max(Math.abs(G.hero.x), Math.abs(G.hero.z)) > G.zone.half - 32) compassWater(cx, G.zone.water, dirOf, scale, R);
    SIEGE.mini(cx, dirOf, scale, R);
    for (const o of G.pvp?.fieldPeers() || G.others) if ((o.real || o.agent) && o.zone === G.zoneId) dot(o.x, o.z, SOC.inGroup(o.id) ? '#7dffb0' : o.real && fieldSession && exposed(G, o) ? '#ff6961' : '#9ecbff');
    if (G.zone.twoRocks) arrow(G.zone.twoRocks.center[0], G.zone.twoRocks.center[1], '#ffb040', 'rocks');
    const town = townMark(G.zone);   // gone while you are in the town itself
    if (town && !town.inside(G.hero.x, G.hero.z)) arrow(town.x, town.z, '#ffd84a', town.label);
    for (const e of G.world.ents) if (e.kind === 'agent' && e.alive) dot(e.x, e.z, e.team === G.hero.team ? '#9ecbff' : '#ff6961');
    for (const e of G.world.ents) if (e.kind === 'monster' && e.alive) dot(e.x, e.z, e.grubb ? '#ffb040' : e.rare ? '#f2f6ff' : e.champion ? '#7ab0ff' : e.def?.livestock && e.autoTarget == null ? '#f2d24a' : '#ff4a4a', e.rare ? 4 : 2.5);
    for (const e of G.world.ents) if (e.rare && e.alive && e.rareSeen && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) > 30) arrow(e.x, e.z, '#f2f6ff', 'rare');   // a rare you spotted stays pointed at
    for (const n of G.zone.nodes) if (Math.abs(n.x - G.hero.x) < 31 && Math.abs(n.z - G.hero.z) < 31 && G.nodeReady(n)) dot(n.x, n.z, (NODE_LOOK[n.kind] || NODE_LOOK.ore).dot, 2);
    for (const e of G.zone.exits) dot(e.x, e.z, '#ffffff', 3);
  }
  const bd = G.bodyHere?.();      // corpse runs: your body (js/corpse-run.js)
  if (bd && (G.mode === 'field' || G.mode === 'town')) {
    if (bd.zone === (G.mode === 'field' ? G.zoneId : 'town')) { arrow(bd.x, bd.z, '#c8e8ff', 'body'); dot(bd.x, bd.z, '#c8e8ff', 4); }
    else { cx.fillStyle = '#c8e8ff'; cx.font = 'bold 8px sans-serif'; cx.textAlign = 'center'; cx.fillText('body: ' + G.zoneName(bd.zone).replace(/^The /, '').slice(0, 18), 0, R - 14); }
  }
  for (const o of G.otherBodies || []) if (G.mode === 'field' && o.zone === G.zoneId) dot(o.x, o.z, '#ff9a9a', 3);
  if (G.mode === 'dungeon' && G.floor) { const b = G.floor.rooms.at(-1); if (!G.dungeonCleared) arrow(b.cx, b.cz, '#ff9a40', 'boss'); arrow(G.portal.x, G.portal.z, '#60ffff', 'portal'); if (G.dungeonCleared) arrow(G.inst.exit[0], G.inst.exit[1], '#ffd84a', 'exit'); const cm = caveMarks(); for (const q of cm.quests) if (!q.done && Math.hypot(q.x - G.hero.x, q.z - G.hero.z) * scale <= R - 8) quest(q); for (const m of cm.mates) dot(m.x, m.z, '#7dffb0', 3); for (const e of G.world.ents) if (e.kind === 'monster' && e.alive) dot(e.x, e.z, e.boss ? '#ffb040' : '#ff4a4a'); for (const g of G.ground) dot(g.x, g.z, D.RARITY[g.item.rarity]?.color || '#fff', 1.5); }
  const qt = QA.on && !G.pvp?.active && !/^(hint|body)$/.test(QA.target?.kind) && QA.target;
  if (qt && (G.mode === 'field' || G.mode === 'town')) quest(qt);
  const jt = QA.on && G.mode === 'dungeon' && G.dq.target(); if (jt) quest({ x: jt.gx, z: jt.gz });
  UIOrders.minimap(cx, G, dirOf, scale, R);
  UIWay.minimap(cx, G, dirOf, scale, R);
  cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, 0, 3, 0, 7); cx.fill();
  cx.restore();
}
// Cliffs on the minimap: the edge, and a pale band on the side it falls to.
function compassCliffs(cx, land, dirOf, scale, R) {
  const hx = G.hero.x, hz = G.hero.z, [ax, ay] = dirOf(1, 0), [bx, by] = dirOf(0, 1), P = (x, z) => [((x - hx) * ax + (z - hz) * bx) * scale, ((x - hx) * ay + (z - hz) * by) * scale];
  const near = land.edges.filter(e => Math.max(e.ha, e.hb) > 1 && Math.abs(e.ax - hx) < 48 && Math.abs(e.az - hz) < 48); if (!near.length) return;
  cx.save(); cx.beginPath(); cx.arc(0, 0, R - 1, 0, 7); cx.clip(); cx.lineCap = 'round';
  for (const [off, w, col] of [[1.1, 3.4, '#cbb48a70'], [0, 1.8, '#d9c39a']]) { cx.beginPath(); for (const e of near) { cx.moveTo(...P(e.ax + e.nx * off, e.az + e.nz * off)); cx.lineTo(...P(e.bx + e.nx * off, e.bz + e.nz * off)); } cx.lineWidth = w; cx.strokeStyle = col; cx.stroke(); }
  cx.restore();
}
// Rivers, lakes and bridges on the minimap (30 m round you), clipped to its rim.
function compassWater(cx, w, dirOf, scale, R) {
  const hx = G.hero.x, hz = G.hero.z, [ax, ay] = dirOf(1, 0), [bx, by] = dirOf(0, 1), P = (x, z) => [((x - hx) * ax + (z - hz) * bx) * scale, ((x - hx) * ay + (z - hz) * by) * scale];
  cx.save(); cx.beginPath(); cx.arc(0, 0, R - 1, 0, 7); cx.clip();
  for (const [side,[dx,dz]] of directions.entries()) {
    const d = G.zone.half - dx*hx - dz*hz;
    if (d > 32) continue;
    const x = hx+dx*d, z = hz+dz*d;
    const sea = G.zone.coasts?.[side];
    cx.beginPath();
    for (const [u,v] of [[-44,0],[44,0],[44,44],[-44,44]]) cx.lineTo(...P(x+dx*v-dz*u,z+dz*v+dx*u));
    cx.fillStyle = sea ? '#31758c' : '#564837';
    cx.fill(); cx.lineWidth = 1.8; cx.strokeStyle = sea ? '#bcece4' : '#ae9669'; cx.stroke();
  }
  if (!w) { cx.restore(); return; }
  cx.strokeStyle = cx.fillStyle = G.zone.siege?.lava ? '#e2601e' : '#3f7fb4'; cx.lineCap = 'butt'; cx.lineJoin = 'round';
  for (const rv of w.rivers) {
    let on = false; cx.beginPath();
    for (const [x, z] of rv.pts) { if (Math.abs(x - hx) > 48 || Math.abs(z - hz) > 48) { on = false; continue; } const p = P(x, z); if (on) cx.lineTo(...p); else cx.moveTo(...p); on = true; }
    cx.lineWidth = rv.pts[rv.pts.length >> 1][2] * 2 * scale; cx.stroke();
  }
  for (const l of w.lakes) { if (Math.hypot(l.x - hx, l.z - hz) > l.r + 45) continue; cx.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r = lakeRadius(l, a); cx.lineTo(...P(l.x + Math.cos(a) * r, l.z + Math.sin(a) * r)); } cx.fill(); }
  cx.strokeStyle = '#e8c890';
  for (const b of w.bridges) { if (Math.hypot(b.x - hx, b.z - hz) > 48) continue; cx.lineWidth = b.w * scale; cx.beginPath(); cx.moveTo(...P(b.x - b.ux * b.len / 2, b.z - b.uz * b.len / 2)); cx.lineTo(...P(b.x + b.ux * b.len / 2, b.z + b.uz * b.len / 2)); cx.stroke(); }
  cx.restore();
}
// The town of a zone for the minimap: a capital (its walls, radius cityR) or a hub (its plaza) at the zone's
// centre; in the Middling Wood, Brindlemarket is down its road (the exit). inside(x, z): you are in it.
function townMark(zone) {
  if (!zone || !(zone.city || zone.hub)) return null;
  if (zone.city && !zone.city.race) { const e = zone.exits.find(x => x.to === 'town'); if (e) return { x: e.x, z: e.z, label: 'town', inside: () => false }; }
  const r = zone.cityR || PLAZA_R + 8;
  return { x: 0, z: 0, label: zone.city ? 'town' : 'hub', inside: (x, z) => Math.hypot(x, z) < r };
}

// ---------------------------------------------------------------- quest arrow (TomTom-style)
// Points to pickQuestTarget's pick (js/questnav.js): rotates with the camera (up is up the screen), turns green
// when you are walking toward it and red when it is behind you, shows the name and the distance in metres.
// The caret folds it down to the arrow and the distance, and opens it again (remembered); it never goes away by a click.
// J (rebindable) and Settings > Interface turn it off and on.
// A click on the card runs the hero there (js/autorun.js).
const QA = { el: $('#questarrow'), at: -1e9, key: '', target: null, ctx: null, on: true, h: '' };
function questCtx(pin) {
  const zone = G.mode === 'town' ? 'town' : G.mode === 'field' && G.zone ? G.zoneId : null;
  if (!zone || !G.char) return null;
  const its = G.interactables(), npcs = [], exits = [], dungeons = [], nodes = [];
  const storeZone = G.store?.city === 'brindlemarket' ? 'town' : W.CITIES.find(c=>c.id===G.store?.city)?.zone;
  let store = null;
  for (const o of its) {
    if (o.npc) npcs.push({ id: o.npc, x: o.x, z: o.z });
    else if (o.kind === 'vendor') npcs.push({id:'vendor', x:o.x, z:o.z});
    else if (o.kind === 'store' || (o.kind==='home' && G.store?.id===G.home?.id)) store = {x:o.x,z:o.z};
    else if (o.kind === 'exit' && o.to) exits.push({ to: o.to, x: o.x, z: o.z });
    else if (o.kind === 'gate') exits.push({ to: 'middling_wood', x: o.x, z: o.z });
    else if (o.kind === 'dungeon') dungeons.push({ dungeon: o.dungeon, x: o.x, z: o.z });
  }
  if (G.mode === 'field') {
    for (const n of G.zone.nodes) if (G.nodeReady(n)) nodes.push({ mat:n.mat, prof:n.prof, x:n.x, z:n.z });
  }
  const mobs = G.zone ? questMobs(G.zone,G.world.ents,G.respawns) : [];
  return { pin, level: G.char.level, quests: G.char.quests, prof: G.char.prof, counts: G.counts(), zone, x: G.hero.x, z: G.hero.z, npcs, mobs, nodes, exits, dungeons, pois: G.mode === 'field' ? G.zone.pois : null, store, storeZone,
    portal: G.siege.portal(), keep: G.siege.plan ? { id: G.siege.plan.id, x: G.siege.plan.flag.x, z: G.siege.plan.flag.z } : null };
}
function questArrow(pin) {
  QA.on = UI.Prefs.get('questArrow') !== false;
  const where = [G.mode, G.zoneId, G.char.name, pin?.id, pin?.hint, G.respawns.length].join('|'), now = performance.now();
  if (QA.on && (now - QA.at > 400 || QA.key !== where)) { QA.at = now; QA.key = where; try { const c = QA.ctx = questCtx(pin); QA.target = bodyGoal(c) || pickFor(c, AUTO.goal || G.hero, AUTO.quest); } catch (e) { console.error(e); QA.target = QA.ctx = null; } }
  const jobs = G.mode === 'dungeon';                          // the jobs of a dungeon have their own way finding (js/dungeon-quests-run.js)
  const t = !QA.on ? null : jobs ? G.dq.target() : (G.mode === 'field' || G.mode === 'town') && !G.pvp?.active ? QA.target : null;
  QA.el.classList.toggle('hidden', !t);
  if (jobs) pin = null;
  QA.el.classList.toggle('pinned', !!pin);
  QA.el.dataset.quest = t?.questId || '';
  QA.el.classList.toggle('running', AUTO.on);
  QA.go.disabled = !t || t.kind === 'hint';
  if (t?.kind === 'hint') {
    QA.el.classList.remove('waiting');
    QA.h = '';
    QA.el.dataset.kind = 'hint';
    QA.el.querySelector('.qa-name').textContent = t.quest;
    QA.el.querySelector('.qa-sub').textContent = t.label;
    QA.el.querySelector('.qa-dist').textContent = 'Pinned · No map marker';
    return;
  }
  if (!t) return;
  const dx = t.x - G.hero.x, dz = t.z - G.hero.z, l = Math.hypot(dx, dz) || 1, d = t.d ?? Math.hypot(dx, dz);      // t.d: the length of the real way there
  const [ax, ay] = RIG.onScreen(dx / l, dz / l), deg = Math.atan2(ax, -ay) * 180 / Math.PI;
  const off = Math.abs(((Math.atan2(dx, dz) - (G.hero.face || 0)) * 180 / Math.PI + 540) % 360 - 180);   // 0 ahead .. 180 behind
  const tone = d < 4 ? 'here' : off < 35 ? 'ahead' : off > 120 ? 'behind' : 'side';
  QA.el.querySelector('.qa-rot').setAttribute('transform', `rotate(${deg.toFixed(1)})`);
  const what = t.kind === 'body' ? 'fly there' : t.kind === 'explore' ? 'look around' : t.kind === 'dungeon' ? 'job' : t.kind === 'turnin' ? 'Ready to hand in' : t.kind === 'offer' ? 'New quest for your level' : 'Objective';
  const wait = t.respawn && d <= 30 ? spawnHint(t.respawn,G.hero,G.time) : '';
  QA.el.classList.toggle('waiting', !!wait);
  const h = [tone,t.kind,t.label,t.quest,t.via?.to,Math.round(d),pin?.id,wait,AUTO.on].join('|');
  if (QA.h === h) return;
  QA.h = h;
  QA.el.dataset.tone = tone; QA.el.dataset.kind = t.kind;
  QA.el.querySelector('.qa-name').textContent = t.label;
  const route = t.via ? ' · road to '+(t.via.to === 'town' ? 'Brindlemarket' : W.ZONE[t.via.to]?.name || t.via.to) : '';
  QA.el.querySelector('.qa-sub').textContent = (pin ? 'Pinned · ' : '') + t.quest + (route || ' · '+what.toLowerCase());
  QA.el.querySelector('.qa-dist').textContent = wait || (d >= 4 ? `${Math.round(d)} m` : t.via ? 'Take the road' : 'You are here');
  const tip = AUTO.on ? 'Running there. Click to stop.' : 'Click to run there';
  if (QA.go.title !== tip) QA.go.title = tip;
  QA.go.setAttribute('aria-label', (AUTO.on ? 'Stop running to ' : 'Run to ') + t.label);
  QA.go.setAttribute('aria-pressed', AUTO.on);
}
// What the arrow points at for the auto-run; undefined until the card knows the place it is in.
function autoTarget(from, quest) {
  if (!QA.on || G.pvp?.active) return null;
  if (G.mode === 'dungeon') { const t = G.dq.target(); return t && { ...t, x: t.gx, z: t.gz, spot: t.kind === 'explore' ? 'room' : 'job' }; }
  if (G.mode !== 'field' && G.mode !== 'town') return null;
  if (QA.ctx?.zone !== (G.mode === 'town' ? 'town' : G.zoneId)) return undefined;
  return bodyGoal(QA.ctx) || pickFor(QA.ctx, from, quest);
}
// A ghost has one errand: the arrow, and a click on it, lead to its body, by the roads if it lies in another zone.
function bodyGoal(ctx) {
  const b = ctx && G.char?.ghost && G.bodyHere(); if (!b) return null;
  const at = { kind: 'body', spot: 'npc', label: 'Your body', name: 'your body', quest: 'Come back to life', questId: null }; if (b.zone === ctx.zone) return { ...at, x: b.x, z: b.z };
  const e = exitToward(b.zone, ctx); return e && { ...at, x: e.x, z: e.z, ...(e.via ? { via: e.via } : { spot: 'dungeon' }) };
}
// The same for the group's plan (js/group-plan.js): what the arrow has just looked up, or a look of its own when the arrow is off.
function planCtx() { const zone = G.mode === 'town' ? 'town' : G.zoneId; return QA.on && QA.ctx?.zone === zone && performance.now() - QA.at < 900 ? { ...QA.ctx, x: G.hero.x, z: G.hero.z } : questCtx(resolvePin(G.questLog(), G.char.flags.questPin)); }
// From above: inside the picture with the hero in the middle of it, clear of the bars. The other cameras turn to it.
function inPicture(x, z) {
  if (RIG.lens !== 'classic') return true;
  const [hx, hy] = toScreen(G.hero.x, 0, G.hero.z), [sx, sy] = toScreen(x, 0.6, z), dy = (sy - hy) / innerHeight;
  return Math.abs(sx - hx) < innerWidth * 0.42 && dy > -0.36 && dy < 0.34;
}
const flyHint = { of: null, till: 0 };
const AUTO = attachAutoRun(G, { target: autoTarget, inPicture, face: (x, z) => { AIM.x = x; AIM.z = z; AIM.t = 0.9; } });
const FOLLOW = attachFollow(G, { others: peersHere, before: () => { AUTO.stop(); FORWARD.stop(); }, zoneOf: id => Net.players().find(p => p.id === id)?.zone || null });      // /follow and the player menu (js/follow.js)
// Through the hero's eyes the camera looks the way of the run (from behind it drifts there by itself, js/camrig.js); both
// look at the goal when it is over. Not while the player turns it by hand, nor with the camera's own turning switched off.
const AIM = { x: 0, z: 0, t: 0, used: 0, hand: 9 };
function autoTurn(dt) {
  AIM.hand = LOOK.used !== AIM.used || LOOK.turning ? 0 : AIM.hand + dt; AIM.used = LOOK.used; AIM.t -= dt;
  if (RIG.lens === 'classic' || !RIG.turn || AIM.hand < 1.5) return;
  const h = G.hero, over = AIM.t > 0 && !h.moving, on = (AUTO.on || FOLLOW.on) && RIG.lens === 'first' && h.moving && h.move;
  const yaw = over ? turnToward(RIG.yaw, AIM.x - h.x, AIM.z - h.z, dt) : on ? turnToward(RIG.yaw, h.move.x, h.move.y, dt, 0.15, 4) : RIG.yaw;
  if (yaw !== RIG.yaw) RIG.face(yaw);
}
QA.go = QA.el.querySelector('.qa-go');
QA.go.addEventListener('click', () => { AUTO.toggle(); QA.h = ''; questArrow(pinOf(G.char.flags.questPin)); });
QA.go.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation(); });      // the button's, not the chat's
function toggleQuestArrow(on = UI.Prefs.get('questArrow') === false) {
  UI.Prefs.set('questArrow', on);
  QA.at = -1e9; QA.h = '';
  if (!on) AUTO.stop();
  G.say(on ? 'Quest arrow on.' : `Quest arrow hidden. ${UI.Keys.label('questArrow')} or Settings brings it back.`);
}
QA.fold = QA.el.querySelector('.qa-x');
function foldQuestArrow(small) {
  QA.el.classList.toggle('small', small);
  QA.fold.title = small ? 'Show the details' : 'Make it small';
  QA.fold.setAttribute('aria-expanded', !small);
}
foldQuestArrow(!!UI.Prefs.get('questArrowSmall'));
QA.fold.addEventListener('click', ev => { ev.stopPropagation(); const small = !QA.el.classList.contains('small'); UI.Prefs.set('questArrowSmall', small); foldQuestArrow(small); });
QA.fold.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation(); });

// ---------------------------------------------------------------- tooltips
const tip = $('#tooltip');
const itemMeta = it => { const b = it?.base && I.BASE[it.base]; return { kind: D.GOODS[it?.id]?.kind, source: I.MATERIALS[it?.id]?.source, slot: b?.slot, weaponType: b?.weaponType, jewel: b?.jewel, armorType: b?.armorType }; };
// Mycology (items.js): an unknown mushroom looks the same to everyone; a mycologist's eye adds what it really is.
function mushroomLines(it) {
  if (!I.isUnidentified(it)) {
    const m = I.MATERIALS[it.id];
    return [{ text: it.name + ((it.qty || 1) > 1 ? ` x${it.qty}` : ''), color: m.myco === 'rare' ? '#ffb040' : '#fff' }, { text: `Mushroom · tier ${m.tier} · ${m.myco}`, color: '#ccc' }, { text: I.MYCO_CLASSES[m.myco].text, cls: 'dim' }];
  }
  const lines = [{ text: it.name, color: '#fff' }, { text: 'Mushroom · picked wild · never stacks', color: '#ccc' }, { text: I.UNIDENTIFIED_TEXT, cls: 'dim' }];
  const eye = G.mycoEye(it);
  if (!Craft.knows(G.char.prof, 'mycology')) lines.push({ text: 'Only a mycologist can tell what it is.', cls: 'dim' });
  else if (eye?.known) lines.push({ text: `Your eye: ${eye.name} (${eye.cls}), worth about ${eye.fair}g`, color: '#c890ff' });
  else lines.push({ text: `Your eye: ${eye?.reason || 'you cannot make this one out'}`, color: '#c890ff' });
  if (Craft.knows(G.char.prof, 'mycology') && G.char.bag.slots.includes(it)) lines.push({ text: 'Double-click to identify', color: '#9eff9e' });
  return lines;
}
const goldText = n => `${UI.num(n)}g`;
const shelfPrice = it => Math.round(D.fairPriceOf(it) * (it.type === 'gear' ? 1 : it.qty || 1));
// The money at the foot of an item's tip: what it costs here (o.price, o.label), or what it would fetch.
function priceRows(it, o = {}) {
  if (o.price != null) return [['You have', goldText(G.char.gold), G.char.gold < o.price ? 'dim short' : 'dim'], [o.label || 'Price', goldText(o.price), 'total']];
  return [['Vendor pays', goldText(G.vendorPrice(it)), 'dim'], ['On a shop shelf', '~' + goldText(shelfPrice(it)), 'total']];
}
// Everything but gear (js/ui-compare.js draws that beside what you wear).
function itemLines(it, o = {}) {
  let lines;
  if (it.type === 'consumable') { try { lines = I.itemTooltip(it).filter(l => !/^Fair price /.test(l.text)); } catch { lines = null; } }
  if (it.type === 'mat' && (I.isUnidentified(it) || I.isMushroom(it.id))) lines = mushroomLines(it);
  if (it.type === 'mat' && I.isFish(it.id)) lines = UIFish.fishLines(it);
  if (it.type === 'mat') lines ||= UIGoods.goodsLines(it);
  if (!lines) {
    lines = [{ text: it.name + ((it.qty || 1) > 1 ? ` x${it.qty}` : ''), color: D.RARITY[it.rarity]?.color || '#fff' }];
    if (it.type === 'good') lines.push({ text: `Shop good · ${D.GOODS[it.id]?.kind || ''}`, color: '#ccc' });
    else if (it.type === 'mat') lines.push({ text: `Crafting material · tier ${I.MATERIALS[it.id]?.tier ?? '-'} · ${I.MATERIALS[it.id]?.source || ''}`, color: '#ccc' });
  }
  if (lines[1] && lines[1].color === '#ccc') lines[1] = { ...lines[1], text: `${D.RARITY[it.rarity]?.name || ''} · ${lines[1].text}` };
  if (o.price != null) { lines.push({ rule: true }, ...priceRows(it, o).map(([a, b, cls]) => ({ row: [a, b], cls }))); return lines; }
  if (it.type === 'consumable') {
    const binding = G.quickSlots().find(q => q.id === it.id);
    lines.push({ text: (I.isDish(it) ? 'Eat: click' : 'Double-click to use') + (binding ? ' · ' + UI.Keys.label('quick' + binding.slot) : ''), color: '#9eff9e' });
    lines.push({ text: 'Drag onto a quick slot to assign', cls: 'dim' });
  }
  const guess = Shop.ledgerGuess(G.shop?.ledger || {}, it);
  lines.push({ rule: true }, { row: ['Vendor pays', `${UI.num(G.vendorPrice(it))}g`], cls: 'dim' });
  if (it.type === 'good') lines.push({ row: guess ? ['Your ledger', `~${guess}g ea`] : ['Label printer', `${D.stickerOf(it)}g ea`], cls: 'total' });
  else if (I.isUnidentified(it)) lines.push({ row: ['Really worth', 'nobody can say'], cls: 'total' });
  else lines.push({ row: ['On a shop shelf', '~' + goldText(shelfPrice(it))], cls: 'total' });
  return lines;
}
function showTip(ev, lines, o) {
  hideTip();
  tip.innerHTML = UI.receipt(lines, o);
  tip.classList.remove('hidden');
  UI.placeTip(tip, ev);
}
// An item's tip stands still beside the window the item is in, clear of its row and the button on it (ui-compare.js
// spot). o: { price, label } what it costs here, { tab } what it is called, { hint } a line of help.
let tipGone = 0;
let tipOn = null;      // { el, it, x, y }: what it belongs to, and where the pointer was
function itemTip(ev, it, o = {}) {
  if (dragging || (lastDrop && ev.clientX === lastDrop.x && ev.clientY === lastDrop.y)) return;
  const row = ev.currentTarget, icon = x => UI.itemIcon(x, itemMeta(x));
  if (tipOn?.el === row && tipOn.it === it && !tip.classList.contains('hidden')) return;
  tip.classList.toggle('next', !tip.classList.contains('hidden') || performance.now() - tipGone < 200);      // from one row to the next: no fade in between
  hideTip();
  tip.innerHTML = it.type === 'gear' ? UI.Compare.cardHtml(G.char, it, { icon, tab: o.tab, hint: o.hint, foot: priceRows(it, o) }) : UI.receipt(itemLines(it, o), { icon: icon(it), foot: 'never binds' });
  tip.classList.remove('hidden');
  tipOn = { el: row, it, x: ev.clientX, y: ev.clientY };
  row.classList.add('tipped');
  row.querySelector('button')?.setAttribute('aria-describedby', 'tooltip');
  const s = UI.getScale(), [x, y] = UI.Compare.spot(row.getBoundingClientRect(), (row.closest('.panel') || row).getBoundingClientRect(), tip.getBoundingClientRect(), { w: innerWidth, h: innerHeight });
  tip.style.left = x / s + 'px'; tip.style.top = y / s + 'px';
}
function moveTip(ev) { if (tipOn) { tipOn.x = ev.clientX; tipOn.y = ev.clientY; } else UI.placeTip(tip, ev); }
function hideTip() {
  if (!tip.classList.contains('hidden')) tipGone = performance.now();
  tip.classList.add('hidden');
  if (!tipOn) return;
  tipOn.el.classList.remove('tipped'); tipOn.el.querySelector('button')?.removeAttribute('aria-describedby');
  tipOn = null;
}
// A list was drawn again under the pointer: the tip goes to the row that is there now, or away.
function keepTip() {
  if (!tipOn) return;
  if (tipOn.el.closest('.panel.hidden')) return hideTip();      // its window was closed
  if (tipOn.el.isConnected && tipOn.el.offsetParent) return;
  const { x, y } = tipOn, now = x == null ? null : document.elementFromPoint(x, y)?.closest('[data-tipped]');
  if (now) now.onmouseenter({ currentTarget: now, clientX: x, clientY: y }); else hideTip();
}
// A row of a list with an item in it: the tip comes with the pointer, a tap, or the keyboard on its button.
function tipRow(row, it, o) {
  row.dataset.tipped = '';
  row.onmouseenter = ev => itemTip(ev, it, typeof o === 'function' ? o() : o); row.onmousemove = moveTip; row.onmouseleave = hideTip;
  row.addEventListener('focusin', ev => { if (ev.target.matches(':focus-visible')) row.onmouseenter({ currentTarget: row }); });
  row.addEventListener('focusout', () => { if (tipOn?.el === row && tipOn.x == null) hideTip(); });
}

// ---------------------------------------------------------------- panels
const panels = ['bag', 'char', 'vendor', 'fixture', 'visit', 'hire', 'ledger', 'party', 'trade', 'help', 'quests', 'npc', 'map', 'craft', 'settings', 'stable', 'debug'];
const panelSig = {};
function openPanel(p) { $('#panel-' + p).classList.remove('hidden'); panelSig[p] = ''; renderPanels(true); }
function closePanels(list = panels) { for (const p of list) $('#panel-' + p).classList.add('hidden'); keepTip(); if (list.includes('fixture')) selFix = null; }
function togglePanel(p) { const e = $('#panel-' + p); if (e.classList.contains('hidden')) openPanel(p); else { e.classList.add('hidden'); keepTip(); } }
document.querySelectorAll('.panel .x').forEach(x => x.onclick = () => { x.closest('.panel').classList.add('hidden'); keepTip(); if (x.closest('#panel-fixture')) selFix = null; });
document.querySelectorAll('#menubar button').forEach(b => b.onclick = () => togglePanel(b.dataset.panel));
const isOpen = p => !$('#panel-' + p).classList.contains('hidden');
let selFix = null, dragging = null, selRecipe = null, recipeFilter = 'all', craftPage = 'craft', ateAt = -1e9;      // craftPage: craft | cooking | fishing (js/ui-fishing.js)
// Rebuilding the grid on drop can detach the drag source before dragend and
// synthesize a fresh mouseenter over the item that just landed.
let lastDrop = null;
document.addEventListener('drop', ev => {
  if (!dragging) return;
  lastDrop = { x: ev.clientX, y: ev.clientY };
  hideTip();
  dragging = null;
});
document.addEventListener('mousemove', ev => {
  if (lastDrop && (ev.clientX !== lastDrop.x || ev.clientY !== lastDrop.y)) lastDrop = null;
}, true);

function slotHtml(it) { return it ? UI.itemTile(it, itemMeta(it)) : ''; }
function renderPanels(force) {
  if (dragging && !force) return;
  UIProp.tick();
  if (G.ui === 'vendor') { G.ui = null; vendorPage = G.vendor && !G.vendor.plaza ? 'buy' : 'sell'; G.buyback.refresh(); openPanel('vendor'); openPanel('bag'); }
  if (G.ui === 'party') { G.ui = null; openPanel('party'); }
  if (G.ui === 'craft') { G.ui = null; const w = G.waterNear?.(), at = G.nearest()?.kind; if (w && at === 'fish') craftPage = 'fishing'; else if ((at === 'supplies' || at === 'smithy') && (craftPage === 'farming' || craftPage === 'fishing')) craftPage = 'craft'; openPanel('craft'); }      // a supplier shows what he sells, not the page you had open last
  if (G.ui === 'farm') { G.ui = null; craftPage = 'farming'; openPanel('craft'); }
  if (G.ui === 'npc') { G.ui = null; openPanel('npc'); }
  if (G.ui === 'property') { G.ui = null; UIProp.openBuilding(G.propertyAt); }
  if (G.ui === 'properties') { G.ui = null; UIProp.openPage(); }
  if (G.ui === 'bank') { G.ui = null; openPanel('bag'); }
  const bagSig = JSON.stringify(G.char.bag) + G.mode + JSON.stringify(G.char.cart) + G.cartOpen() + JSON.stringify(G.char.bank) + G.bankOpen();
  if (isOpen('bag') && (force || panelSig.bag !== bagSig)) { panelSig.bag = bagSig; renderBag(); }
  if (isOpen('char')) { const s = JSON.stringify(G.char.equip) + G.char.level + ':' + G.char.wear + ':' + !!(G.nearVendor() || G.nearSmith()); if (force || panelSig.char !== s) { panelSig.char = s; renderChar(); } }
  if (isOpen('vendor')) {
    const v = G.vendor, sig = bagSig + G.char.gold + (v?.id || '') + G.buying + G.buyback.rev;
    if (G.pvp?.active || !G.hero.alive || (v ? Math.hypot(G.hero.x-v.x,G.hero.z-v.z) >= 4 : !G.nearVendor())) closePanels(['vendor']);
    else if (force || panelSig.vendor !== sig) { panelSig.vendor = sig; renderVendor(); }
  }
  if (isOpen('fixture') && selFix != null) { const f = G.shop.fixtures.find(x => x.id === selFix); const s = JSON.stringify(f?.slots) + bagSig; if (force || panelSig.fixture !== s) { panelSig.fixture = s; renderFixture(); } }
  if (isOpen('visit') && G.visit) { const s = JSON.stringify(Shop.listings(G.visit.shop).map(l => l.listingId + l.qty)) + G.char.gold + ':' + (G.mycoRevision || 0); if (force || panelSig.visit !== s) { panelSig.visit = s; renderVisit(); } }
  if (isOpen('hire')) { const s = [G.shop.cashier?.id, ...G.shop.staff.map(x => x.id), G.shop.returnsDesk, G.shop.fixtures.length, G.char.gold].join(); if (force || panelSig.hire !== s) { panelSig.hire = s; renderHire(); } }
  if (isOpen('ledger')) { const s = JSON.stringify(G.shop.ledger); if (force || panelSig.ledger !== s) { panelSig.ledger = s; renderLedger(); } }
  if (isOpen('party')) Social.render(force);
  UITrade.tick(force);
  const qSig = JSON.stringify(G.char.quests) + (G.char.flags.questPin || '') + bagSig;
  if (isOpen('quests') && (force || panelSig.quests !== qSig)) { panelSig.quests = qSig; renderQuests(); }
  if (isOpen('npc') && G.dialog) {
    const npc = G.interactables().find(it => it.npc === G.dialog.npc);
    if (npc && Math.hypot(npc.x - G.hero.x, npc.z - G.hero.z) > 4) closePanels(['npc']);
    else if (force || panelSig.npc !== qSig + G.dialog.npc) { panelSig.npc = qSig + G.dialog.npc; renderNpc(); }
  }
  if (isOpen('map')) {
    const s = G.mode + G.zoneId + G.char.level + JSON.stringify(G.char.quests.active) + JSON.stringify(G.char.quests.story) + (localOpen ? '' : G.waypoints.sig());
    if (force || panelSig.map !== s || G.mode === 'dungeon') { panelSig.map = s; renderMap(); }
    else if (localOpen && G.survey) chart.update(G,QA.on && QA.target);
  }
  if (isOpen('craft')) { const s = JSON.stringify(G.char.prof) + bagSig + selRecipe + recipeFilter + (G.craftResult?.item?.uid || '') + G.char.gold + craftPage + (craftPage === 'fishing' ? JSON.stringify(((w) => w && [w.water, w.tier])(G.waterNear?.()) || 0) : craftPage === 'farming' ? UIFarm.sig(G) : '') + (G.commissions.on ? UIWork.sig(G) : ''); if (force || panelSig.craft !== s) { panelSig.craft = s; renderCraft(); } }
  keepTip();
}
// Destroying: drop a stack from the bag on the bin, or out on the world. A shop floor takes it as stock instead (canvas 'drop').
const PRECIOUS = new Set(['rare', 'epic', 'legendary']);
function askDestroy(i) {
  const it = G.char.bag.slots[i]; if (!it) return;
  hideTip();
  const many = (it.qty || 1) > 1, dear = PRECIOUS.has(it.rarity);
  confirmBox(`Destroy ${it.name}${many ? ' ×' + it.qty : ''}?`, `${many ? 'The whole stack is' : 'It is'} gone for good, and you get nothing for it.${Bag.isProtected(G.char.bag, i) ? ' It lies in a locked slot.' : ''}`,
    () => G.destroyItem(it).then(() => { panelSig.bag = ''; renderPanels(true); }), 'Destroy', dear ? 'DESTROY' : null);
}
function binButton() {
  const b = el('button', 'bag-bin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M9.5 6V3.8h5V6M6 6.5l1 14h10l1-14M10 10.5v6M14 10.5v6"/></svg><span>Drag here to destroy</span>'); b.id = 'bag-bin'; b.type = 'button';
  b.onclick = () => G.say('Drag an item from your bag onto the bin to destroy it.');
  b.ondragover = ev => { if (dragging) { ev.preventDefault(); b.classList.add('over'); } };
  b.ondragleave = () => b.classList.remove('over');
  b.ondrop = ev => { ev.preventDefault(); b.classList.remove('over'); const src = ev.dataTransfer.getData('text/plain'); if (src.startsWith('bag:')) askDestroy(+src.slice(4)); else if (/^(cart|bank):/.test(src)) G.say('Take it into your bag first.', 'warn'); };
  return b;
}
function renderBag() {
  const box = $('#bag'); box.innerHTML = '';
  const bag = G.char.bag, holding = Bag.hasHoldingOn(bag);
  const inactive = bag.goodsSlot != null && !Bag.isProtected(bag, bag.goodsSlot);
  $('#panel-bag h3').textContent = holding ? 'Bag of Holding On' : 'Bag of Saving';
  $('#panel-bag .hint').textContent = inactive
    ? 'Item at risk! Slot ' + (bag.goodsSlot + 1) + ' protects only goods and materials. Move this item to a regular lock.'
    : holding ? 'Right-click to set 6 locks. The seventh protects only goods and materials.'
    : 'Right-click a slot to lock it (6 max). Drag to a shelf to stock. Double-click gear to wear it.';
  const eat = i => { if (performance.now() - ateAt < 600) return; ateAt = performance.now(); G.useConsumable(i); hideTip(); renderPanels(true); };      // the second half of a double-click is not a second helping
  G.char.bag.slots.forEach((it, i) => {
    const locked = Bag.isProtected(bag, i), late = bag.size && i >= bag.size;
    if (late && !it) return;
    const d = el('div', 'islot' + (locked ? ' prot' : '') + (late ? ' late' : '') + (it ? ' has' + UI.rarityClass(it) : ''), slotHtml(it) + (locked ? `<i class="lk">${UI.menuIcon('lock')}</i>` : ''));
    d.dataset.i = i;
    d.oncontextmenu = ev => { ev.preventDefault(); G.toggleProtect(i); panelSig.bag = ''; renderPanels(true); };
    if (it) {
      d.draggable = true;
      d.ondragstart = ev => { dragging = { bag: i }; ev.dataTransfer.setData('text/plain', 'bag:' + i); hideTip(); };
      d.ondragend = () => { dragging = null; hideTip(); renderPanels(true); };
      d.ondblclick = () => { if (it.type === 'gear') { const r = G.equip(i); if (!r.ok) G.say(r.reason, 'warn'); renderPanels(true); } else if (I.isDish(it)) eat(i); else if (it.type === 'consumable') { G.useConsumable(i); renderPanels(true); } else if (I.isUnidentified(it)) { Promise.resolve(G.identify(i)).then(() => { hideTip(); renderPanels(true); }); } };
      d.onclick = ev => { if (isOpen('vendor') && ev.shiftKey) { G.sellToVendor(i); renderPanels(true); } else if (ev.altKey) { G.salvage(i); renderPanels(true); } else if ((ev.ctrlKey || ev.metaKey) && G.bankOpen()) { G.toBank(i); renderPanels(true); } else if ((ev.ctrlKey || ev.metaKey) && G.cartOpen()) { G.toCart(i); renderPanels(true); } else if (I.isDish(it) && !(ev.shiftKey || ev.ctrlKey || ev.metaKey)) eat(i); };
      const about = { tab: 'In your bag', ...(it.type === 'gear' && D.canEquip(G.char.cls, it) ? { hint: 'Double-click to wear it' } : {}) };
      d.onmouseenter = ev => { if (!dragging) itemTip(ev, it, about); };
      d.onmousemove = ev => tip.classList.contains('hidden') ? itemTip(ev, it, about) : moveTip(ev);
      d.onmouseleave = hideTip;
    }
    d.ondragover = ev => { ev.preventDefault(); };
    d.ondrop = ev => { ev.preventDefault(); const src = ev.dataTransfer.getData('text/plain'); if (src.startsWith('bag:')) { G.moveBag(+src.slice(4), i); renderPanels(true); } else if (src.startsWith('bank:')) { G.bankMove('bank', +src.slice(5), 'bag', i); renderPanels(true); } else if (src.startsWith('cart:')) { G.cartMove('cart', +src.slice(5), 'bag', i); renderPanels(true); } };
    box.appendChild(d);
  });
  renderCart(box);
  renderBank(box);
  const prot = bag.protected.length + (bag.goodsSlot != null && !inactive ? 1 : 0);
  const quick = el('div', 'bag-quick');
  for (const q of G.quickSlots()) {
    const key = UI.Keys.label('quick' + q.slot);
    const b = el('button', '', `<kbd>${esc(key)}</kbd> ${esc(q.name)} <b>×${q.count}</b>`);
    b.dataset.quick = q.slot;
    b.title = 'Use ' + q.name + ' or drop a consumable here to assign it';
    b.onclick = () => { G.useQuick(q.slot); renderPanels(true); };
    b.ondragover = e => { if (G.char.bag.slots[dragging?.bag]?.type === 'consumable') e.preventDefault(); };
    b.ondrop = e => {
      e.preventDefault();
      const it = G.char.bag.slots[dragging?.bag];
      if (it?.type === 'consumable') G.setQuick(q.slot, it.id);
      hideTip(); renderPanels(true);
    };
    quick.append(b);
  }
  $('#bag-quick')?.remove();
  quick.id = 'bag-quick';
  quick.append(binButton());
  ($('#bag-bank') || $('#bag-cart') || box).after(quick);
  $('#bagnote').innerHTML = `<div class="bn-top"><span><b>${Bag.freeSlots(bag)}</b> of ${bag.size || bag.slots.length} free</span><span><b>${prot}/${holding ? Bag.MAX_PROTECTED + 1 : Bag.MAX_PROTECTED}</b> slots locked</span></div>${Bag.waiting(bag) ? `<span class="latenote">Your bag is full: ${Bag.waiting(bag)} more waiting for room. Free a slot to keep ${Bag.waiting(bag) > 1 ? 'them' : 'it'}.</span> ` : ''}${G.char.ruleset === 'pvp' ? '<span class="pvpwarn">PvP: a winning rival takes everything in your ' + ((bag.size || bag.slots.length) - prot) + ' unlocked slots.</span>' : 'PvE: you never lose your bag.'} Alt-click salvages (needs Salvaging).`;
}
// The Cart Golem's basket (js/cart.js) under the bag: open while the golem is out, closed (but kept) otherwise.
function renderCart(box) {
  $('#bag-cart')?.remove();
  const cart = G.char.cart; if (!cart) return;
  const open = G.cartOpen(), n = cart.slots.filter(Boolean).length;
  const wrap = el('div', 'bag-cart' + (open ? '' : ' closed'));
  wrap.id = 'bag-cart';
  wrap.innerHTML = `<div class="bc-head"><b>Cart</b><span>${open ? `${Cart.freeSlots(cart)} of ${cart.slots.length} free` : n ? `${n} stack${n > 1 ? 's' : ''} wait inside: Call the Cart to open it` : 'Call the Cart to open it'}</span></div>`;
  const grid = el('div', 'bc-grid');
  cart.slots.forEach((it, k) => {
    const d = el('div', 'islot' + (it ? ' has' + UI.rarityClass(it) : ''), slotHtml(it));
    d.dataset.cart = k;
    if (it) {
      d.draggable = open;
      d.ondragstart = ev => { dragging = { cart: k }; ev.dataTransfer.setData('text/plain', 'cart:' + k); hideTip(); };
      d.ondragend = () => { dragging = null; hideTip(); renderPanels(true); };
      d.ondblclick = () => { G.fromCart(k); renderPanels(true); };
      d.onclick = ev => { if (ev.ctrlKey || ev.metaKey) { G.fromCart(k); renderPanels(true); } };
      d.onmouseenter = ev => { if (!dragging) itemTip(ev, it); };
      d.onmousemove = ev => tip.classList.contains('hidden') ? itemTip(ev, it) : moveTip(ev);
      d.onmouseleave = hideTip;
    }
    d.ondragover = ev => { ev.preventDefault(); };
    d.ondrop = ev => { ev.preventDefault(); const src = ev.dataTransfer.getData('text/plain'); if (src.startsWith('bag:')) G.cartMove('bag', +src.slice(4), 'cart', k); else if (src.startsWith('cart:')) G.cartMove('cart', +src.slice(5), 'cart', k); renderPanels(true); };
    grid.append(d);
  });
  wrap.append(grid);
  wrap.title = 'Drag items in and out, or Ctrl-click. If the golem dies, everything in it falls on the ground.';
  box.after(wrap);
}
// The bank chest in your studio flat (js/home.js), under the bag while you stand at it: 28 slots that keep. Items the
// server overflowed past them (a full bag) show after them, to be taken out.
function renderBank(box) {
  $('#bag-bank')?.remove();
  if (!G.bankOpen()) return;
  const bank = G.char.bank ||= Home.newBank(), own = Home.HOME.bankSlots;
  const wrap = el('div', 'bag-cart bag-bank');
  wrap.id = 'bag-bank';
  wrap.innerHTML = `<div class="bc-head"><b>Bank chest</b><span>${own - bank.slots.slice(0, own).filter(Boolean).length} of ${own} free</span></div>`;
  const grid = el('div', 'bc-grid');
  bank.slots.forEach((it, k) => {
    if (k >= own && !it) return;
    const d = el('div', 'islot' + (it ? ' has' + UI.rarityClass(it) : '') + (k >= own ? ' overflow' : ''), slotHtml(it));
    d.dataset.bank = k;
    if (it) {
      d.draggable = true;
      d.ondragstart = ev => { dragging = { bank: k }; ev.dataTransfer.setData('text/plain', 'bank:' + k); hideTip(); };
      d.ondragend = () => { dragging = null; hideTip(); renderPanels(true); };
      d.onclick = () => { G.fromBank(k); renderPanels(true); };
      d.onmouseenter = ev => { if (!dragging) itemTip(ev, it); };
      d.onmousemove = ev => tip.classList.contains('hidden') ? itemTip(ev, it) : moveTip(ev);
      d.onmouseleave = hideTip;
    }
    if (k < own) {
      d.ondragover = ev => { ev.preventDefault(); };
      d.ondrop = ev => { ev.preventDefault(); const src = ev.dataTransfer.getData('text/plain'); if (src.startsWith('bag:')) G.bankMove('bag', +src.slice(4), 'bank', k); else if (src.startsWith('bank:')) G.bankMove('bank', +src.slice(5), 'bank', k); renderPanels(true); };
    }
    grid.append(d);
  });
  wrap.append(grid);
  wrap.title = 'Your bank: what you put in stays here, safe from PvP. Drag items in and out; click to take one out, Ctrl+click a bag item to put it in.';
  ($('#bag-cart') || box).after(wrap);
}
function repairControl(panel) {
  const wear = G.char.wear || 0;
  const worn = wear >= ECON.repair.wornAt;
  const row = el('div', 'gear-condition');
  const label = el('span', worn ? 'pvpwarn' : '', worn ? 'Worn gear · half stats' : 'Gear condition ' + Math.round(100 * (1 - wear / ECON.repair.wornAt)) + '%');
  row.append(label);
  if (wear && (G.nearVendor() || G.nearSmith())) {
    const button = el('button', '', 'Repair · ' + G.repairCost() + 'g');
    button.dataset.repair = '';
    button.onclick = () => { G.repair(); renderPanels(true); };
    row.append(button);
  } else if (wear) row.append(el('small', '', 'Repair at a vendor or smith'));
  panel.prepend(row);
}
function renderChar() {
  const c = G.char, cls = G.clsDef(), h = G.hero, st = G.gearStats();
  const slots = D.slotsForClass(c.cls);
  const cell = s => {
    const it = c.equip[s], can = slots.includes(s);
    return `<div class="${can ? 'gs' : 'gsx'}${it ? UI.rarityClass(it) : ''}" data-s="${s}"><span class="sic">${it ? UI.itemIcon(it, itemMeta(it)) : UI.slotIcon(s)}</span><span><small>${s.replace(/_\d$/, '').replace('_', ' ')}</small>${it ? `<span class="nm r-${it.rarity}">${esc(it.name)}</span>` : `<span class="nm empty">${can ? 'empty' : 'not for ' + esc(cls.name) + 's'}</span>`}</span></div>`;
  };
  const stat = (k, v, up) => `<div class="${up ? 'up' : ''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  $('#charsheet').innerHTML = `<div class="cs-head"><div class="portrait"><i class="pic">${UI.classCrest(c.cls)}</i><b class="lvl">${c.level}</b></div><div><b>${esc(c.name)}</b><span>${esc(W.RACE[c.race]?.name || c.race)} ${esc(cls.name)} · level ${c.level}/${D.MAX_LEVEL} · ${esc(cls.armorType || '')} armor</span></div></div>
  <div class="cs"><div class="col">${['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet'].map(cell).join('')}</div><div class="col">${['neck', 'ring_1', 'ring_2', 'trinket', 'main_hand', 'off_hand', 'ranged', 'instrument'].map(cell).join('')}</div></div>
  <h4>Attributes</h4><div class="stats">${stat('Health', UI.num(Math.round(h.maxHp)))}${stat(h.resName || 'Resource', UI.num(h.res.max))}${stat('Mitigation', (h.mitigation * 100).toFixed(0) + '%')}${stat('Power', 'x' + h.power.toFixed(2))}${Object.entries(st).map(([k, v]) => stat(I.STAT_NAMES[k] || k, '+' + v, true)).join('')}</div>`;
  PORT.attach($('#charsheet .cs-head .pic'), h, { every: 0.3 });
  repairControl($('#charsheet'));
  const skill = G.legendarySkill();
  if (skill) {
    const use = el('button', 'legend-action', UI.legendaryIcon(skill.legendary) + esc(skill.name) + ' · ' + esc(UI.Keys.label('legendary')));
    use.onclick = () => G.castLegendary();
    $('#charsheet').append(use);
  }
  if (h.powers?.rocks) {
    const rocks = el('div', 'gear-condition');
    for (const [i, label] of ['Set first rock', 'Set second rock', 'Walk the path'].entries()) {
      const b = el('button', '', label);
      b.onclick = () => i === 2 ? G.walkThePath() : G.setRock(i);
      rocks.append(b);
    }
    $('#charsheet').append(rocks);
  }
  document.querySelectorAll('#charsheet .gs').forEach(g => {
    const it = c.equip[g.dataset.s];
    g.onclick = () => { if (G.unequip(g.dataset.s)) { hideTip(); renderPanels(true); } };
    if (it) { g.onmouseenter = ev => itemTip(ev, it); g.onmousemove = moveTip; g.onmouseleave = hideTip; }
    g.ondragover = ev => ev.preventDefault();
    g.ondrop = ev => { ev.preventDefault(); const src = ev.dataTransfer.getData('text/plain'); if (src.startsWith('bag:')) { const r = G.equip(+src.slice(4), g.dataset.s); if (!r.ok) G.say(r.reason, 'warn'); renderPanels(true); } };
  });
}
const itemRowIcon = it => `<td class="ic"><div class="itag sm has${UI.rarityClass(it)}">${slotHtml(it)}</div></td>`;
let vendorPage = 'sell';
function renderVendor() {
  const v = G.vendor, panel = $('#panel-vendor'), dest = $('#vendor');
  panel.querySelector('header h3').textContent = v ? v.role : 'Pawnbroker Quill';
  const hint = panel.querySelector('.hint');
  const town = v && (W.ZONE[v.area]?.hub || W.CITIES.find(city=>city.zone===v.area)?.name || 'Brindlemarket');
  hint.innerHTML = (v ? `<strong>${esc(v.name)}</strong> &middot; ${esc(town)}` : 'Pawnbroker Quill') +
    `<span class="purse">${UI.coins(G.char.gold)}</span>`;
  const tabs = el('div','market-tabs');
  for (const [key,name] of [['buy','Buy'],['sell','Sell'],['back','Buy back'],['find','Find a trade']]) {
    if (key === 'back' && !G.buyback.on()) continue;
    if (!v && key === 'buy') continue;
    if (v?.inside && key === 'find') continue;
    const b = el('button',vendorPage === key ? 'on' : '',name);
    b.dataset.page = key;
    if (key === 'back' && G.buyback.list().length) b.innerHTML = `${name}<b>${G.buyback.list().length}</b>`;
    b.onclick = () => { vendorPage = key; hideTip(); renderVendor(); };
    tabs.append(b);
  }
  if (vendorPage === 'find') {
    const best = new Map();
    for (const p of G.market) if (p.trade) {
      const d = Math.hypot(G.hero.x-p.x,G.hero.z-p.z);
      if (d < (best.get(p.trade)?.d ?? Infinity)) best.set(p.trade,{ p,d });
    }
    dest.innerHTML = '<p class="hint">Choose a trade to walk to its nearest counter.</p>';
    const list = el('div','market-dir');
    for (const trade of Object.keys(TRADES)) {
      const here = best.get(trade);
      if (!here) continue;
      const {p,d} = here;
      const go = el('button','',`<span>${esc(p.role)}</span><small>${Math.ceil(d)} m</small>`);
      go.style.setProperty('--cloth',TRADES[trade].color);
      go.dataset.trade = trade;
      go.onclick = () => {
        closePanels(['vendor','bag']);
        G.pending = {interact:p.id}; G.moveTo = {x:p.x,z:p.z,range:1.5};
        G.say(`Walking to ${p.name}, ${p.role.toLowerCase()}.`);
      };
      list.append(go);
    }
    dest.append(list);
  } else if (v && vendorPage === 'buy') {
    const stock = UIGoods.vendorGroups(v.stock), rows = stock.map(({key,item,price,head}) => {
      const compatible = item.type !== 'gear' || D.canEquip(G.char.cls,item);
      const detail = item.type === 'gear' ? (compatible ? UI.Compare.slotWord(item) : 'Other classes') :
        item.type === 'consumable' ? `${item.effect} +${item.potency}` : item.type === 'good' ? 'Shop goods' : UIGoods.supplyText(item.id);
      return `${head ? `<tr class="suphead"><td colspan="4"><b>${head.name}</b> ${head.text}</td></tr>` : ''}<tr data-product="${key}">${itemRowIcon(item)}<td><span class="r-${item.rarity}">${esc(item.name)}</span>
        <div class="shelf${compatible ? '' : ' other-class'}">${item.level ? 'Lv '+item.level+' &middot; ' : ''}${esc(detail)}${UI.Compare.chip(G.char, item)}</div></td>
        <td class="num">${UI.coins(price)}</td><td><button data-purchase="${key}" ${G.buying || G.char.gold < price ? 'disabled' : ''}>Buy</button></td></tr>`;
    });
    dest.innerHTML = `<div class="market-stock"><table class="list">${rows.join('')}</table></div>`;
    dest.querySelectorAll('[data-product]').forEach((tr,i) => {
      const row = stock[i];
      tipRow(tr, row.item, { price: row.price, tab: 'For sale' });
      tr.querySelector('button').onclick = async () => {
        hideTip();
        const scroll = dest.querySelector('.market-stock')?.scrollTop;
        await G.buyMarket(row.key,v.id);
        renderPanels(true);
        const list = dest.querySelector('.market-stock');
        if (list && scroll && G.vendor === v) list.scrollTop = scroll;
      };
    });
    if (G.char.wear > 0) repairControl(dest);
  } else if (vendorPage === 'back' && G.buyback.on()) UIBack.render(dest, { G, UI, esc, iconCell: itemRowIcon, tipRow, done: () => { if (isOpen('vendor')) renderPanels(true); } });
  else renderVendorSell();
  dest.prepend(tabs);
}
function renderVendorSell() {
  const rows = G.char.bag.slots.map((it, i) => it ? `<tr data-i="${i}">${itemRowIcon(it)}<td><span class="r-${it.rarity}">${esc(it.name)}</span>${Bag.isProtected(G.char.bag, i) ? ' <small>(locked)</small>' : ''}<div class="shelf">a shelf gets ~${Math.round((Shop.ledgerGuess(G.shop.ledger, it) ?? (it.type === 'good' ? D.stickerOf(it) : D.fairPriceOf(it))) * (it.type === 'gear' ? 1 : it.qty || 1))}g</div></td><td class="num">${UI.coins(G.vendorPrice(it))}</td><td><button data-i="${i}">Sell</button></td></tr>` : '').join('');
  $('#vendor').innerHTML = `<p class="say">"I pay ${G.char.race === 'hearthfolk' ? 'sixteen' : 'fifteen'} percent. Your own shelves will do better, if you can wait for customers."</p><table class="list">${rows || '<tr><td>Your bag is empty.</td></tr>'}</table>`;
  $('#vendor').querySelectorAll('button').forEach(b => b.onclick = () => { G.sellToVendor(+b.dataset.i); hideTip(); renderPanels(true); });
  if (G.char.wear > 0) repairControl($('#vendor'));
  $('#vendor').querySelectorAll('tr[data-i]').forEach(tr => { const it = G.char.bag.slots[+tr.dataset.i]; if (it) tipRow(tr, it, { tab: 'In your bag' }); });
}
function renderFixture() {
  const f = G.shop.fixtures.find(x => x.id === selFix);
  if (!f) { $('#panel-fixture').classList.add('hidden'); return; }
  const def = D.FIXTURES[f.type];
  $('#fixname').textContent = def.name;
  if (def.slots) G.opening.saw('shelf');
  const box = $('#fixture'); box.innerHTML = `<p class="hint">Holds ${esc(def.accepts.join(', ') || 'nothing')}.${Net.isOnline() ? ' Set a price for the whole stack.' : ''}</p>`;
  if (!def.slots) { box.innerHTML = '<p>Stand at the till to ring customers up yourself, or hire a cashier.</p>'; }
  const grid = el('div', 'fslots'); box.appendChild(grid);
  f.slots.forEach((s, i) => {
    const d = el('div', 'fslot', s.item ? `<div class="itag has${UI.rarityClass(s.item)}">${slotHtml(s.item)}</div><div class="fn r-${s.item.rarity}">${esc(s.item.name)}</div><span class="pricelabel"><input type="number" min="1" value="${s.price}">g</span><button>Take</button>` : `<div class="emptyslot">slot ${i + 1}<br>drop here</div>`);
    d.ondragover = ev => { ev.preventDefault(); d.classList.add('drop'); };
    d.ondragleave = () => d.classList.remove('drop');
    d.ondrop = async ev => { ev.preventDefault(); const src = ev.dataTransfer.getData('text/plain'); if (src.startsWith('bag:')) { await G.stock(f.id, i, +src.slice(4)); renderPanels(true); } };
    if (s.item) {
      const price = d.querySelector('input');
      price.onchange = async () => {
        price.disabled = true;
        await G.setPrice(f.id, i, +price.value);
        if (Net.isOnline()) renderPanels(true);
        else { price.value = s.price; price.disabled = false; }
      };
      price.onkeydown = ev => {
        if (ev.key !== 'Enter' && ev.key !== 'Escape') return;
        ev.preventDefault(); ev.stopPropagation();
        if (ev.key === 'Escape') price.value = s.price;
        price.blur();
      };
      d.querySelector('button').onclick = async ev => { ev.currentTarget.disabled = true; await G.unstock(f.id, i); hideTip(); renderPanels(true); };
      const tag = d.querySelector('.itag'); tag.onmouseenter = ev => itemTip(ev, s.item); tag.onmousemove = ev => tip.classList.contains('hidden') ? itemTip(ev, s.item) : moveTip(ev); tag.onmouseleave = hideTip;
    }
    grid.appendChild(d);
  });
  const only = G.canSellFixture(f.id).last, rm = el('button', '', only ? 'Your only register: cannot be sold' : `Sell fixture back (${Math.floor(def.cost / 2)}g)`);
  rm.disabled = !!only; if (only) rm.title = 'Customers cannot pay without a register. Place another one first.';
  rm.onclick = () => askSellFixture(f.id);
  box.appendChild(rm);
}
// Every sale of a fixture asks first, whichever way it was started (the button, a right-click on it).
function askSellFixture(id) {
  const may = G.canSellFixture(id); if (!may.ok) { G.say(may.reason, 'warn'); return; }
  const def = D.FIXTURES[may.fixture.type], n = may.fixture.slots.filter(s => s.item).length;
  confirmBox(`Sell the ${def.name}?`, `You get ${may.refund}g back. A new one costs ${def.cost}g.${n ? ` What is on it goes to your bag.` : ''}`, async () => { if (await G.removeFixture(id) && selFix === id) closePanels(['fixture']); renderPanels(true); }, `Sell for ${may.refund}g`);
}
// A mycologist reading the shelf: what an unidentified mushroom really is (nothing for anyone else).
function mycoTag(it) {
  const eye = I.isUnidentified(it) && Craft.knows(G.char.prof, 'mycology') ? G.mycoEye(it) : null;
  if (!eye) return '';
  return eye.known ? ` <small class="myco" style="color:#c890ff">your eye: ${esc(eye.name)} ~${UI.num(eye.fair)}g</small>` : ` <small class="myco dim">${eye.pending ? 'looking...' : esc(eye.reason)}</small>`;
}
function renderVisit() {
  const ls = Shop.listings(G.visit.shop);
  $('#visitname').textContent = `${G.visit.name}'s shop`;
  $('#visit').innerHTML = `<table class="list">${ls.map(l => `<tr>${itemRowIcon({ ...l.item, qty: l.qty })}<td><span class="r-${l.item.rarity}">${esc(l.item.name)}</span>${mycoTag(l.item)}${l.item.type === 'gear' ? `<div class="shelf">Lv ${l.item.level || 1} &middot; ${esc(UI.Compare.slotWord(l.item))}${UI.Compare.chip(G.char, l.item)}</div>` : ''}</td><td class="num"><span class="pricelabel">${UI.num(l.price)}g</span></td><td><button data-l="${l.listingId}" ${G.char.gold < l.price ? 'disabled' : ''}>${G.visit.remote ? 'Buy' : 'Buy 1'}</button></td></tr>`).join('') || '<tr><td>Shelves are bare.</td></tr>'}</table>`;
  $('#visit').querySelectorAll('button').forEach(b => {
    b.onclick = async () => {
      b.disabled = true;
      try { await G.buy(b.dataset.l); }
      finally { hideTip(); renderPanels(true); }
    };
    const l = ls.find(x => x.listingId === b.dataset.l);
    tipRow(b.closest('tr'), l.item, { price: l.price, label: G.visit.remote || l.qty < 2 ? 'Price' : 'Price for one', tab: 'For sale' });
  });
}
function renderHire() {
  const shop = G.shop, board = $('#hire');
  const duties = { guard: 'Stops thieves', barker: 'Attracts shoppers', stocker: 'Speeds up browsing', janitor: 'Raises your rating' };
  board.replaceChildren();
  for (const c of [...Shop.CASHIERS, ...Shop.STAFF]) {
    const hired = c.role ? Shop.staffOf(shop, c.role) : shop.cashier?.id === c.id;
    const cost = c.role ? hireFee(c.role) : c.fee;
    const job = c.role ? duties[c.role] + ' · ' + ECON.wages[c.role] + 'g/day' : c.speed + '× speed · ' + c.wage + 'g/sale';
    const row = el('div', 'staff', `<i>${UI.glyph('person', c.role ? 'green' : 'navy')}</i><div><b>${esc(c.name)}</b><small>${esc(job)}</small></div><span>${hired ? 'On duty' : UI.coins(cost)}</span>`);
    const b = el('button', '', hired ? 'Dismiss' : 'Hire');
    b.dataset.id = c.id;
    b.disabled = !hired && (G.char.gold < cost || (!c.role && !!shop.cashier));
    b.onclick = () => { if (hired) G.fire(c.id); else G.hire(c.id); renderPanels(true); };
    row.append(b); board.append(row);
  }
  const desk = el('button', '', shop.returnsDesk ? 'Close returns desk' : 'Open returns desk');
  desk.dataset.returns = '';
  desk.setAttribute('aria-pressed', String(shop.returnsDesk));
  desk.onclick = () => { G.setReturnsDesk(!shop.returnsDesk); renderPanels(true); };
  board.append(el('p', 'hint', `Daily rent ${shop.rentDay ?? rentPerDay(shop)}g · Daily wages ${wagesPerDay(shop.staff)}g · Rating ${G.storeRating().toFixed(1)}/5`),
    desk, el('p', 'hint', 'Refunds improve your rating. Returns go back on the shelf when there’s space.'));
}
function renderLedger() {
  const rows = Object.entries(G.shop.ledger).map(([k, e]) => { const good = k.startsWith('good:') ? k.slice(5) : null; const name = good ? D.GOODS[good]?.name : k.startsWith('gear:') ? 'a piece of gear' : k; return `<tr>${good ? itemRowIcon({ type: 'good', id: good, rarity: 'common' }) : '<td class="ic"></td>'}<td>${esc(name || k)}</td><td class="num"><span class="pricelabel">${e.lo ? Math.ceil(e.lo) : '?'} - ${e.hi === Infinity || e.hi == null ? '?' : Math.floor(e.hi)}g</span></td><td>${e.seen} looks</td></tr>`; }).join('');
  $('#ledger').innerHTML = `<table class="list">${rows || '<tr><td>No customer has looked at anything yet.</td></tr>'}</table>`;
}
const payLine = q => `Pays ${UI.coins(q.rewards.gold)}${q.rewards.goods.length ? ' + ' + q.rewards.goods.map(([g, n]) => `${n} ${esc(D.GOODS[g]?.name || g)}`).join(', ') : ''}${W.worldQuestXp(q, G.char.level) ? ` · ${UI.short(W.questPay(W.worldQuestXp(q, G.char.level)))} XP` : ''}`;
function pinButton(id,title,content = '') {
  const active = G.char.flags.questPin === id;
  const action = active ? 'Unpin' : 'Pin';
  const label = esc(action+' '+title+(active ? ' and resume automatic navigation' : ' to the quest arrow'));
  return `<button type="button" class="quest-pin" data-pin="${esc(id)}" aria-pressed="${active}" aria-label="${label}"><span class="pin-tag">${content && active ? 'Pinned' : action}</span>${content}</button>`;
}
const tally = q => q.n > 1 ? ` ${q.have}/${q.n}` : '';      // one place, one person, one boss: nothing to count
function trackerRows(log,pin) {
  // A pinned side quest stays visible even if it was below the five-quest cutoff.
  const rows = [...log.story.map(s=>({id:s.id,title:s.title,heading:s.title+' ('+s.stepNo+'/'+s.steps+')',
    text:s.step.text+(s.n>1 ? ' '+s.count+'/'+s.n : '')})),
    ...log.quests.map(q=>({id:q.quest.id,title:q.quest.title,heading:q.quest.title,done:q.done,
      text:q.text+tally(q)+(q.done && !q.quest.objective.talk ? ' · Return to '+q.turnIn : '')}))];
  if (pin) rows.sort((a,b)=>Number(b.id===pin.id)-Number(a.id===pin.id));
  return [...rows.slice(0,log.story.length+5),...G.commissions.rows()].map(row=>pinButton(row.id,row.title,
    `<span class="t">${esc(row.heading)}</span><span class="s${row.done ? ' done' : ''}">${esc(row.text)}</span>`)).join('');
}
const pinOf = (id, log = G.questLog()) => G.commissions.pin(id) || resolvePin(log, id);
function togglePin(id) {
  if (G.char.flags.questPin === id) delete G.char.flags.questPin;
  else {
    G.char.flags.questPin = id;
    if (UI.Prefs.get('questArrow') === false) toggleQuestArrow(true);
  }
  QA.at = -1e9;
  G.saveLocal();
  renderHud(true);
}
for (const panel of [$('#tracker'),$('#questlog')]) panel.addEventListener('click', ev => {
  if (UIJobs.click(ev)) { renderHud(true); return; }
  const button = ev.target.closest('[data-pin]');
  if (!button || !G.char) return;
  const pin = pinOf(button.dataset.pin);
  if (!pin) return;
  togglePin(pin.id);
  if (ev.detail === 0) [...panel.querySelectorAll('[data-pin]')].find(b=>b.dataset.pin===pin.id)?.focus();
});
function renderQuests() {
  const ql = G.questLog();
  $('#questlog').innerHTML = `${UIJobs.log()}${ql.story.map(s => `<div class="qline story">${pinButton(s.id,s.title)}<b>${esc(s.title)}</b><small>Story · step ${s.stepNo} of ${s.steps}</small><div class="obj">${esc(s.step.text)}${s.n > 1 ? ` <b>${s.count}/${s.n}</b>` : ''}</div></div>`).join('')}
  ${ql.quests.map(q => `<div class="qline${q.done ? ' ready' : ''}">${pinButton(q.quest.id,q.quest.title)}<b>${esc(q.quest.title)}</b><small>${esc(W.ZONE[q.quest.zone]?.name || '')} · level ${q.quest.level}</small><div class="obj ${q.done ? 'ok' : ''}">${esc(q.text)}${tally(q)}${q.done && !q.quest.objective.talk ? ` - turn in to ${esc(q.turnIn)}` : ''}</div><div class="pay"><span>${payLine(q.quest)}</span><button data-ab="${q.quest.id}">Abandon</button></div></div>`).join('') || '<p>No quests. Townsfolk with a gold <b>!</b> over their heads have work; finishing it makes them customers of your store.</p>'}
  ${ql.items.length ? `<p style="color:var(--dim)">Story items: ${ql.items.map(id => esc(id.replace(/^qi_/, '').replace(/_/g, ' '))).join(', ')}</p>` : ''}`;
  $('#questlog').querySelectorAll('[data-ab]').forEach(b => b.onclick = () => { G.abandonQuest(b.dataset.ab); renderHud(true); });
}
// what a quest wants you to have learned before you can take it
const needsLine = n => n ? `<span>Needs ${esc(n.text)}${G.char.prof.known.includes(n.profession) ? '' : ': learn it free under Professions'}</span>` : '';
function renderNpc() {
  const id = G.dialog.npc;
  const name = W.NPC[id]?.name || id.replace(/^npc_/, '').replace(/_/g, ' ');
  $('#npcname').textContent = name;
  const b = G.npcBoard(id);
  const legOffers = G.storyOffers(id).map(l => `<div class="qline story"><i class="legend-offer">${UI.legendaryIcon(l.legendary)}</i><b>${esc(l.title)}</b><small>Legendary chain · ${esc(G.legendaryName(l))} · ${l.steps.length} steps</small><div class="obj">${esc(l.steps[0].text)}</div><div class="pay"><span>Level 25</span>${needsLine(G.storyNeedsSkill(l)) || `<button data-accs="${l.id}">Accept</button>`}</div></div>`).join('');
  const story = (G.dialog.story || []).map(x => x.finishedStep ? `<div class="qline story"><b>${esc(x.line.title)}</b><div class="obj">${esc(x.finishedStep.text)}</div></div>` : '').join('');
  const nextStory = G.questLog().story.filter(s => s.step.npc === id || s.step.to === id).map(s => `<div class="qline story"><b>${esc(s.title)}</b><div class="obj">${esc(s.step.text)}</div></div>`).join('');
  $('#npc').innerHTML = `${W.NPC[id]?.role ? `<p class="hint">${esc(W.NPC[id].role)}</p>` : ''}${story}${nextStory}${legOffers}${b.active.map(a => `<div class="qline${a.ready ? ' ready' : ''}"><b>${esc(a.quest.title)}</b><div class="obj ${a.ready ? 'ok' : ''}">${a.quest.objective.talk ? `Sent by ${esc(W.NPC[a.quest.giver]?.name || '')}` : esc(describe(a.quest)) + tally(a)}${a.ready ? '' : ' (not done yet)'}</div>${a.ready ? `<div class="pay"><span>${payLine(a.quest)}</span><button data-ti="${a.quest.id}">Hand in (+${a.quest.rewards.gold}g)</button></div>` : ''}</div>`).join('')}
  ${b.offers.map(q => `<div class="qline"><b>${esc(q.title)}</b> <small style="display:inline">level ${q.level}</small>${q.repeatable ? ' <small style="display:inline">(repeatable' + (q.daily ? ', daily' : '') + ')</small>' : ''}<small>${esc(q.text)}</small><div class="obj">${esc(describe(q))}</div><div class="pay"><span>${payLine(q)}</span><button data-acc="${q.id}">Accept</button></div></div>`).join('')}
  ${b.locked.map(({ quest: q, needs }) => `<div class="qline" style="opacity:.65"><b>${esc(q.title)}</b><small>${esc(q.text)}</small><div class="obj">${esc(describe(q))}</div><div class="pay">${needsLine(needs)}</div></div>`).join('')}
  ${!story && !nextStory && !legOffers && !b.active.length && !b.offers.length && !b.locked.length ? '<p class="say">"Nothing for you today. Come by the shop sometime."</p>' : ''}
  <p style="color:var(--dim)">${W.NPC[id] ? 'Finish their work and they shop at your store.' : ''}</p>`;
  $('#npc').querySelectorAll('[data-acc]').forEach(x => x.onclick = () => { G.acceptQuest(x.dataset.acc); renderPanels(true); });
  $('#npc').querySelectorAll('[data-accs]').forEach(x => x.onclick = () => { G.acceptStory(x.dataset.accs); renderPanels(true); });
  $('#npc').querySelectorAll('[data-ti]').forEach(x => x.onclick = () => { G.turnInQuest(x.dataset.ti, id); renderPanels(true); });
}
const describe = q => { try { return G.describeQuest ? G.describeQuest(q) : ''; } catch { return ''; } };
const chart = localChart($('#localmap'),CITY);
const caves = caveMap(), caveEl = $('#cavemap');      // the map of a dungeon (js/ui-cave-map.js) takes the panel over while you are in one
const caveMarks = () => ({ hero: { x: G.hero.x, z: G.hero.z, a: Math.PI - (G.hero.face || 0) }, portal: [G.portal.x, G.portal.z], exit: G.inst.exit, open: !!G.dungeonCleared, boss: [G.floor.rooms.at(-1).cx, G.floor.rooms.at(-1).cz], chests: G.chests.filter(c => !c.opened),
  quests: G.dq.marks(), mates: [...G.world.ents.filter(e => e.kind === 'ally' && e.alive), ...G.others.filter(o => SOC.inGroup(o.id))], foes: G.world.ents.filter(e => e.kind === 'monster' && e.alive && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 26) });
let localOpen = false;
function showMap(local) {
  localOpen = local && !!G.survey;
  openPanel('map');
}
$('#show-world').onclick = () => showMap(false);
$('#show-local').onclick = () => showMap(true);
$('#compass').onclick = () => showMap(true);
$('#compass').onkeydown = e => {
  if (e.key==='Enter' || e.key===' ') { e.preventDefault(); e.stopPropagation(); showMap(true); }
};
function renderMap() {
  const cave = G.mode === 'dungeon' && G.floor?.cave; $('.map-switch').classList.toggle('hidden', !!cave); caveEl.classList.toggle('hidden', !cave);
  if (cave) { $('#worldmap').classList.add('hidden'); $('#localmap').classList.add('hidden'); $('#panel-map h3').textContent = G.inst.name; caves.render(caveEl, caveMarks()); return; }
  const local = localOpen && !!G.survey;
  $('#show-local').disabled = !G.survey;
  $('#show-local').setAttribute('aria-pressed',String(local));
  $('#show-world').setAttribute('aria-pressed',String(!local));
  $('#worldmap').classList.toggle('hidden',local);
  $('#localmap').classList.toggle('hidden',!local);
  $('#panel-map h3').textContent = local ? G.zone?.name || CITY.name : 'The Long Counter';
  if (local) { chart.update(G,QA.on && QA.target,true); return; }
  $('#map-note').textContent = TRAVEL.mapNote() || 'Click a neighbouring zone to travel out of combat.';
  UI.Map.render($('#worldmap'), { G, onTravel: z => { if (TRAVEL.pick(z)) return; const r = G.travel(z); if (!r.ok) G.say(r.reason, 'warn'); else closePanels(['map']); renderPanels(true); } });
}
function openOrder(key) { UIWork.open(key); craftPage = 'orders'; openPanel('craft'); renderPanels(true); }
function recipeIcon(r) {
  const o = r.output || {};
  if (o.kind === 'dish') return UI.itemIcon({ type: 'consumable', id: o.id });
  if (o.kind === 'consumable') { const c = I.CONSUMABLES[o.id] || {}; return UI.itemIcon({ type: 'consumable', effect: c.effect, stat: c.stat, name: c.name }); }
  if (o.kind === 'trade') return UI.itemIcon({ type: 'mat', id: o.id }, { source: 'craft' });
  const b = I.BASE[o.base] || {};
  return UI.itemIcon({ type: 'gear', slot: b.slot, armorType: b.armorType, weaponType: b.weaponType, jewel: b.jewel });
}
function renderCraft() {
  if (craftPage === 'orders' && !G.commissions.on) craftPage = 'craft';
  const p = G.char.prof, counts = G.counts();
  const pb = (id, attr, on, extra = '') => `<button data-${attr}="${id}" class="${on ? 'on' : ''}" title="${esc(I.PROFESSIONS[id].makes || I.PROFESSIONS[id].gathers || '')}"><i>${UI.profIcon(id)}</i>${esc(I.PROFESSIONS[id].name)}${extra}</button>`;
  const prim = I.PRIMARY.map(id => pb(id, 'prim', p.primary === id)).join('');
  const sec = I.SECONDARY.map(id => pb(id, 'sec', p.known.includes(id), p.known.includes(id) ? ` <em>${p.secondary[id] || 0}</em>` : '')).join('');
  const cooking = craftPage === 'cooking', prof = cooking ? 'cooking' : p.primary;      // the recipe list and its detail serve both
  let recipes = Craft.recipesFor(p, prof);
  if (recipeFilter === 'can') recipes = recipes.filter(r => I.craftSkill(p, prof) >= r.reqSkill);
  const recipeRow = r => { const st = Craft.recipeState(p, r, counts); return `<div class="recipe ${selRecipe === r.id ? 'sel' : ''} ${st.skillOk ? '' : 'dim'} ${st.matsOk && st.skillOk ? 'can' : ''}" data-r="${r.id}"><i>${recipeIcon(r)}</i><b>${esc(r.name)}</b><small>L${r.level} · skill ${r.reqSkill}</small></div>`; }, rows = cooking ? UIGoods.dishHeads(recipes, recipeRow) : recipes.map(recipeRow).join('');
  const sel = selRecipe && I.RECIPE[selRecipe]?.profession === prof && Craft.recipeState(p, I.RECIPE[selRecipe], counts);
  const res = G.craftResult?.ok && (!G.craftResult.recipe || G.craftResult.recipe.profession === prof) ? G.craftResult : null;
  const supplies = UIGoods.suppliesHtml(Craft.SUPPLIES, UI, cooking ? 'kitchen' : null);
  const salv = p.known.includes('salvaging') ? G.char.bag.slots.map((it, i) => it && (it.type === 'gear' || (it.type === 'good' && I.GOOD_REAGENTS[it.id])) ? `<button data-salv="${i}" class="r-${it.rarity}"><i>${UI.itemIcon(it, itemMeta(it))}</i>${esc(it.name)}${(it.qty || 1) > 1 ? ' x' + it.qty : ''}</button>` : '').join('') : '<small>Learn Salvaging to break gear and monster goods into parts.</small>';
  const myco = p.known.includes('mycology') ? G.char.bag.slots.map((it, i) => I.isUnidentified(it) ? `<button data-ident="${i}"><i>${UI.itemIcon(it, itemMeta(it))}</i>Identify (slot ${i + 1})</button>` : '').join('') || '<small>No unidentified mushrooms in your bag. Anyone can pick them in the wild; Sporewood is full of them.</small>' : '<small>Learn Mycology to identify the mushrooms anyone picks, and to see what the ones on other shelves really are.</small>';
  const top = sel?.odds ? Math.max(...Object.values(sel.odds), 0.0001) : 1;      // cooking has no odds: a dish has no quality
  const detail = sel ? `<div class="rd-head"><i>${recipeIcon(sel.recipe)}</i><div><b>${esc(sel.recipe.name)}</b><small>item level ${sel.recipe.level} · needs skill ${sel.recipe.reqSkill}</small></div></div>
    <h4>Materials</h4><div class="mats">${sel.mats.map(m => `<div class="${m.have >= m.qty ? 'have' : 'miss'}"><i>${UI.itemIcon({ type: 'mat', id: m.id }, { source: I.MATERIALS[m.id]?.source })}</i><span>${esc(m.name)}${m.vendor ? ' <small>(supplies)</small>' : ''}</span><b>${m.have}/${m.qty}</b></div>`).join('')}</div>
    ${!sel.odds ? UIFish.dishDetail(sel.recipe, G, UI) : `${sel.recipe.trade ? UIGoods.tradeNote(sel.recipe, W.xpForWork('craft', sel.recipe.level, G.char.level)) : `<p class="trade-note">Pays ${W.xpForWork('craft', sel.recipe.level, G.char.level)} XP.</p>`}
    ${sel.recipe.trade ? "" : `<h4>Quality odds</h4><div class="odds">${Object.entries(sel.odds).map(([q, v]) => `<span style="color:${Craft.qualityColor(+q)}" title="quality ${q}"><em>${(v * 100).toFixed(v < 0.01 ? 1 : 0)}%</em><i style="height:${Math.max(3, 70 * v / top).toFixed(0)}%"></i><b>${q}</b></span>`).join('')}</div>`}`}
    <button id="docraft" ${sel.matsOk && sel.skillOk ? '' : 'disabled'}>${cooking ? 'Cook' : 'Craft'}</button>` : '<p>Pick a recipe.</p>';
  const rolled = res && res.quality == null ? `<div class="qroll" style="color:#7dff6a"><div class="itag has">${slotHtml(res.item)}</div><div><b>${cooking ? 'Cooked' : 'Made'}</b><span>${esc(res.item.name)}</span></div></div>` : res ? `<div class="qroll ${res.masterwork ? 'mw' : ''}" style="color:${Craft.qualityColor(res.quality)}"><div class="itag has${UI.rarityClass(res.item)}">${slotHtml(res.item)}</div><div><b>Quality ${res.quality}${res.masterwork ? ' - MASTERWORK' : ''}</b><span class="r-${res.item.rarity}">${esc(res.item.name)}</span></div></div>` : '';
  const orders = G.craftOrders().map(o => `<div class="qline story"><b>${esc(o.title)}</b><small>Commission · ${esc(o.professionName)}, quality ${o.minQuality} or better</small><div class="obj">${esc(o.text)}</div><div class="pay"><span>${o.self ? 'By your own hands' : `${o.fee}g an attempt`} · ${(o.chance * 100).toFixed(0)}% each try</span><button data-order="${o.line}">${o.self ? 'Make it' : 'Commission'}</button></div></div>`).join('');
  const cols = `<div class="craftcols"><div><label><input type="checkbox" id="rf" ${recipeFilter === 'can' ? 'checked' : ''}> only what my skill allows</label><div class="recipes">${rows}</div></div>
  <div class="rdetail">${detail}${rolled}</div></div>`;
  const others = `<h4>Gathering, fishing and cooking (any number)</h4><div class="profs">${sec}</div>`, tabs = UIFish.tabsHtml(p, craftPage, UI, UIWork.tab(G, craftPage, UI));
  const listAt = $('#craft .recipes')?.scrollTop || 0;
  UIFarm.hold();
  $('#craft').innerHTML = craftPage === 'fishing' ? tabs + UIFish.fishingPage(G, UI) + others
    : craftPage === 'farming' ? tabs + UIFarm.farmPage(G, UI) + others
    : craftPage === 'orders' ? `${tabs}${UIWork.page(G, UI, recipeIcon)}${rolled}<h4>Supplies</h4>${supplies}`
    : cooking ? `${tabs}${Craft.knows(p, 'cooking') ? UIFish.skillBar('Cooking', p.secondary.cooking || 0) + cols : UIFish.cookingIntro(UI)}<h4>Supplies</h4>${supplies}${others}`
    : `${tabs}${orders ? `<h4>Commissions</h4>${orders}` : ''}<h4>Primary craft ${p.primary ? '' : '- pick one'}</h4><div class="profs">${prim}</div>
  ${p.primary ? `<div class="skillline"><span>${esc(I.PROFESSIONS[p.primary].name)} skill</span><div class="bar"><i style="width:${(100 * p.primarySkill / I.MAX_CRAFT_SKILL).toFixed(1)}%"></i><span>${p.primarySkill} / ${I.MAX_CRAFT_SKILL}</span></div></div>` : ''}
  ${others}
  ${p.primary ? cols : '<p>Primary crafts: armorsmith (plate, mail), weaponsmith, tailor (cloth), leatherworker, alchemist (potions, poisons), jeweler (rings, necks, trinkets, relics), luthier (instruments, bows, staves). Crafted gear rolls quality 94 to 101; 100 and 101 are yellow masterwork, and only a maxed crafter can roll 101.</p>'}
  <h4>Supplies</h4>${supplies}<h4>Salvage</h4><div class="supplies">${salv}</div><h4>Mycology${p.known.includes('mycology') ? ` <em>${p.secondary.mycology || 0}</em>` : ''}</h4><div class="supplies">${myco}</div>`;
  // the list stays where you scrolled it, and moves only if the recipe you picked would be out of sight
  const list = $('#craft .recipes'), row = list?.querySelector('.sel');
  if (list) { list.scrollTop = listAt; if (row) { const a = row.offsetTop - list.offsetTop, b = a + row.offsetHeight; if (a < list.scrollTop || b > list.scrollTop + list.clientHeight) list.scrollTop = a - list.clientHeight / 3; } }
  if (G.char.wear > 0 && G.nearSmith()) repairControl($('#craft'));
  $('#craft').querySelectorAll('[data-prim]').forEach(b => b.onclick = () => {
    const id = b.dataset.prim; if (p.primary === id) return;
    const lost = Craft.switchCost(p, id);
    const doIt = () => { G.choosePrimary(id); selRecipe = null; renderPanels(true); };
    if (p.primary) confirmBox(`Become ${/^[AEIOU]/i.test(I.PROFESSIONS[id].name) ? 'an' : 'a'} ${I.PROFESSIONS[id].name}?`, `You can only have one primary craft. Switching from ${I.PROFESSIONS[p.primary].name} throws away your ${lost} skill points in it. This cannot be undone.`, doIt);
    else doIt();
  });
  // Fishing and Cooking have a page of their own: learning one opens it, and a click on a known one goes there
  $('#craft').querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { const id = b.dataset.sec; if (!Craft.knows(p, id)) G.learnSecondary(id); if (UIFish.PAGES.includes(id)) craftPage = id; else if (id === 'lumberjacking') craftPage = 'farming'; renderPanels(true); });
  UIFarm.wire($('#craft'), G, UI, () => renderPanels(true));
  if (craftPage === 'orders') UIWork.wire($('#craft'), { G, craft: (id, cls) => G.craft(id, cls), confirm: confirmBox, redraw: () => renderPanels(true), pin: togglePin });
  $('#craft').querySelectorAll('[data-page]').forEach(b => b.onclick = () => { craftPage = b.dataset.page; renderPanels(true); });
  $('#craft').querySelectorAll('[data-fish]').forEach(b => { b.onmouseenter = ev => itemTip(ev, { type: 'mat', id: b.dataset.fish, name: I.MATERIALS[b.dataset.fish].name, qty: 1, rarity: 'common', fair: I.MATERIALS[b.dataset.fish].fair }); b.onmousemove = moveTip; b.onmouseleave = hideTip; });
  $('#craft').querySelectorAll('[data-order]').forEach(b => b.onclick = () => { G.craftOrder(b.dataset.order); renderPanels(true); });
  $('#craft').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { selRecipe = b.dataset.r; renderPanels(true); });
  $('#craft').querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { G.buySupply(b.dataset.buy, 1); renderPanels(true); });
  $('#craft').querySelectorAll('[data-salv]').forEach(b => b.onclick = () => { G.salvage(+b.dataset.salv); renderPanels(true); });
  $('#craft').querySelectorAll('[data-ident]').forEach(b => b.onclick = () => { Promise.resolve(G.identify(+b.dataset.ident)).then(() => renderPanels(true)); });
  const rf = $('#rf'); if (rf) rf.onchange = () => { recipeFilter = rf.checked ? 'can' : 'all'; renderPanels(true); };
  const dc = $('#docraft'); if (dc) dc.onclick = () => { G.craft(selRecipe); renderPanels(true); };
  if (res) { const tag = $('#craft .qroll .itag'); if (tag) { tag.onmouseenter = ev => itemTip(ev, res.item); tag.onmousemove = moveTip; tag.onmouseleave = hideTip; } }
}
const deathSig = r => `${r.body?.id ?? ''}:${r.lost?.length ?? 0}:${r.kept}`;
function showDeath(r) {
  $('#death').classList.remove('hidden'); $('#death')._sig = deathSig(r);
  const loot = list => list.map(i => `<span class="r-${i.rarity}">${esc(i.name)}</span>`).join(', ');
  if (r.won) { $('#death-title').textContent = 'You won the duel'; $('#death-body').innerHTML = `<p>${esc(r.victim)} drops everything outside their protected slots. You took ${r.lost.length} stacks:</p><p>${loot(r.lost) || 'nothing'}</p>`; }
  else if (r.duel) { $('#death-title').textContent = `Killed by ${r.killer}`; $('#death-body').innerHTML = `<p>The practice rival took everything outside your Bag of Saving:</p><p>${loot(r.lost) || 'nothing (your bag was empty or all locked)'}</p><p>You kept ${r.kept} protected stacks and everything you wear.</p>`; }
  else { $('#death-title').textContent = `Killed by ${r.killer}`; $('#death-body').innerHTML = deathBody(r); }
  $('#death').classList.toggle('won', !!r.won);
}
// The corpse run's card (js/corpse.js): where the body lies, what is in it, how long it waits and who else may take it.
const flyKeys = () => { const k = id => `<kbd>${esc(UI.Keys.label(id))}</kbd>`; return `${k('jump')} up · ${k('mount')} down${inPlace() ? ' · hold the right mouse button: fly where you look' : ''}`; };
function deathBody(r) {
  const loot = list => list.map(i => `<span class="r-${i.rarity}">${esc(i.name)}${(i.qty || 1) > 1 ? ' x' + i.qty : ''}</span>`).join(', ');
  const kept = `<p>You kept ${r.kept} protected stack${r.kept === 1 ? '' : 's'} and everything you wear.</p>`;
  const run = r.ghost ? `<p><b>You are a ghost.</b> Fly back to your body${r.dist != null ? `, ${r.dist} m from here` : ` in ${esc(r.zoneName)}`}, and press ${esc(UI.Keys.label('interact'))} by it to come back to life. Monsters cannot see you on the way.</p>${G.flight.allowed ? `<p>${flyKeys()}</p>` : ''}` : '';
  if (r.ghost && !r.body) return `${run}<p>Your bag held nothing outside its protected slots, so nothing was dropped.</p>${kept}`;
  if (!r.body) return `<p>Your bag held nothing outside its protected slots, so there is nothing to go back for.</p>${kept}`;
  const where = r.dist != null ? `${r.dist} m from here, in ${esc(r.zoneName)}` : `in ${esc(r.zoneName)}`;
  const mins = Math.round(r.secs / 60);
  const rule = r.pvp ? `<p class="warn"><b>PvP:</b> anyone can loot it, you included. Whoever gets there first takes it. In ${mins} minutes it rots away with whatever is still in it.</p>`
    : `<p><b>PvE:</b> only you can recover it. It waits ${mins} minutes; after that the Counting House in Brindlemarket keeps it in its Lost and Found.</p>`;
  return `${run}<p>${r.ghost ? 'It holds' : `Your body lies ${where}, holding`} ${r.lost.length} stack${r.lost.length > 1 ? 's' : ''}:</p><p>${loot(r.lost)}</p>${rule}${kept}<p class="dim">Follow the <b style="color:#1f6d94">body</b> arrow on the minimap; the map marks the zone. ${r.ghost ? '' : `Press ${esc(UI.Keys.label('interact'))} by it to recover it.`}</p>`;
}
$('#death-ok').onclick = () => { $('#death').classList.add('hidden'); G.deathReport = null; };
function showPopup(p) { $('#popup').classList.remove('hidden'); $('#popup-title').textContent = p.title; $('#popup-body').textContent = p.text; }
$('#popup-ok').onclick = () => { $('#popup').classList.add('hidden'); G.popup = null; };
let confirmFn = null;
function confirmBox(title, body, fn, yes = 'Yes', exactName = null) {
  const prompt = $('#confirm-body'), button = $('#confirm-yes');
  confirmFn = fn;
  $('#confirm-title').textContent = title;
  prompt.textContent = body;
  button.textContent = yes;
  button.disabled = !!exactName;
  $('#confirm').classList.remove('hidden');
  if (exactName) {
    const label = el('label', 'confirm-name');
    label.textContent = `Type ${exactName} to confirm.`;
    const input = document.createElement('input');
    input.autocomplete = 'off'; input.spellcheck = false; input.maxLength = 16;
    input.oninput = () => { button.disabled = input.value !== exactName; };
    label.append(input); prompt.append(label); input.focus();
    confirmFn = () => { if (input.value === exactName) fn(input.value); };
  }
}
$('#confirm-yes').onclick = () => { $('#confirm').classList.add('hidden'); const f = confirmFn; confirmFn = null; f?.(); };
$('#confirm-no').onclick = () => { $('#confirm').classList.add('hidden'); confirmFn = null; };

// shop bar
const build = { type: null, rot: 0, cell: null };
const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#4f4', transparent: true, opacity: 0.4 }));
ghost.visible = false; scene.add(ghost);
for (const [type, f] of Object.entries(D.FIXTURES)) {
  const b = el('button', '', `<i>${UI.fixtureIcon(type)}</i><span>${esc(f.name)}</span>${UI.coins(f.cost)}`); b.dataset.type = type;
  b.onclick = () => { build.type = build.type === type ? null : type; build.rot = 0; ghost.visible = !!build.type; };
  $('#buildbtns').appendChild(b);
}
$('#btn-open').onclick = () => G.setOpen(!G.shop.open);
$('#btn-hire').onclick = () => togglePanel('hire');
$('#btn-ledger').onclick = () => togglePanel('ledger');

// ---------------------------------------------------------------- input
const keys = new Set();
const ray = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), mouse = new THREE.Vector2();
function groundAt(cx, cy) {
  mouse.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const p = new THREE.Vector3(), on = LANDV.land && LANDV.hit(ray.ray.origin, ray.ray.direction), hit = on ? p.set(on[0], 0, on[2]) : ray.ray.intersectPlane(groundPlane, p);
  if (!hit || !inPlace()) return hit ? p : null;
  return G.hero && Math.hypot(p.x - G.hero.x, p.z - G.hero.z) > 60 ? null : p;      // near the horizon a pixel is a street away
}
// Seen from the ground a click counts anywhere on the body, and the nearest one is meant (js/pick.js)
const seenFrom = { project: (x, y, z) => toScreen(x, y, z), eye: camera.position, blocked: walled, get near() { return Math.hypot(camera.position.x - G.hero.x, camera.position.z - G.hero.z) * 0.45; } };      // (near: what stands right at a camera behind the hero is not what he looks at)
const standsAt = (o, x, z, tall) => { const c = o?.userData.char; return [{ x: o?.position.x ?? x, y: o?.position.y || 0, z: o?.position.z ?? z, top: c ? c.height() + (c.lift || 0) : tall }]; };      // (somebody in the air: his body, and the spot he stands on)
function pickBody(cx, cy, friendly) {
  const list = (G.world?.ents || []).filter(e => e !== G.hero && e.alive && (friendly ? e.team === G.hero.team : e.team !== G.hero.team));
  return under(list, cx, cy, { ...seenFrom, bodies: e => [{ x: e.x, z: e.z, top: topOf(objs.get('e' + e.id), 1.8 * drawnSize(e), 0) }] });
}
// How big the things are that E works on: the lid of a chest, the frame of a door [metres high, half its width]. Everybody else is a person.
const SIZE = { node: [0.9, 0.5], tree: [2.8, 0.7], fruit: [2.6, 0.7], crop: [0.6, 0.7], skin: [0.6, 0.6], body: [1.2, 0.6], chest: [1, 0.6], fish: [0.5, 0.8], auction: [2.2, 0.8], duel: [2.2, 0.8], cellar: [1.1, 1], home: [2.7, 0.8] }, DOOR = [2.7, 0.85];
const PEOPLE = new Set(['vendor', 'lettings', 'story', 'giver', 'supplies', 'dock', 'stable']);
function useBodies(it) {
  if (it.hide) return [];
  if (it.figure) { const o = extras.get(it.id); return standsAt(o && { position: o.position, userData: o.children[0].userData }, it.x, it.z, 1.9); }      // (the figure stands in a group with its stall)
  const o = npcObjs.get(it.id); if (o?.userData.char || PEOPLE.has(it.kind) || it.live) return standsAt(o, it.x, it.z, 1.8);
  const [top, wide] = it.plain ? [2.6, 0.4] : SIZE[it.of] || SIZE[it.kind] || (it.kind === 'dq' ? [Math.max(0.8, it.y || 1), 0.6] : DOOR), at = [{ x: it.x, z: it.z, top, wide }];
  // where you stand to use it is not always where it is: the hatch and the post are behind that spot
  const s = G.mode === 'town' && !it.plot && TOWN.spots.find(s => s.id === it.id && !s.w && s.kind !== 'gate'); if (s) at.push({ x: s.x, z: s.z, top, wide }); else if (o) at.push({ x: o.position.x, z: o.position.z, top, wide });
  return at;
}
const FIXED = new Set(['node', 'skin', 'body', 'chest', 'fish']);      // lying about where the fighting is: never taken for an enemy in front of whom they lie
const peerBodies = o => { const m = objs.get('o' + o.id), at = standsAt(m, o.x, o.z, 1.8); if (m?.userData.spirit) at[0].y -= LANDV.at(at[0].x, at[0].z); return at; };      // (a ghost's height is its own)
const pickUse = (cx, cy) => under(G.interactables(), cx, cy, { ...seenFrom, bodies: useBodies, far: 45 });
const pickPeer = (list, cx, cy) => under(list, cx, cy, { ...seenFrom, bodies: peerBodies, far: 60 })?.it || null;
const townPeers = () => (G.mode === 'town' || (G.mode === 'field' && !G.inCombat()) ? G.others.filter(o => visiblePeer(o) && (o.real || o.agent || G.mode === 'town')) : []);
/** The player a right click here attacks (js/pvp.js), and the way out, which is all a left click is for in the middle of such a fight. */
const rivalAt = (cx, cy) => (!fieldSession?.dangerous ? null : inPlace() ? pickPeer(opponents(), cx, cy) : pickNear(opponents(), cx, cy, 36));
const exitAt = (cx, cy) => (inPlace() ? under(G.zone.exits, cx, cy, { ...seenFrom, bodies: useBodies, far: 45 })?.it : pickNear(G.zone.exits, cx, cy)) || null;
/** What a left click here is for, in every lens: one of { foe, loot, use, ally, peer }, or null. */
function whatIsAt(cx, cy) {
  if (G.pvp?.active) { const use = exitAt(cx, cy); return use && { use }; }
  const low = inPlace(), foe = low ? pickBody(cx, cy) : pickEntity(cx, cy);
  if (!low) {
    if (foe) return { foe };
    const loot = pickNear(G.ground, cx, cy, 26); if (loot) return { loot };      // the drop and the skinnable corpse often lie on the same spot: loot first
    const all = G.interactables().filter(o => !o.hide), use = pickNear(all.filter(o => !o.plain), cx, cy) || pickNear(all.filter(o => o.plain), cx, cy, 16); if (use) return { use };      // hide: a prompt for the key only (putting down what you carry)
  } else {
    const use = pickUse(cx, cy); if (foe && !(use && use.d < foe.d - 0.5 && !FIXED.has(use.it.kind))) return { foe: foe.it };
    const loot = under(G.ground, cx, cy, { ...seenFrom, bodies: g => [{ x: g.x, z: g.z, top: 0.7, wide: 0.45 }], far: 45, touch: 26 }); if (loot && !(use && use.d < loot.d - 0.5 && !FIXED.has(use.it.kind))) return { loot: loot.it };
    if (use) return { use: use.it };
  }
  const ally = pickEntity(cx, cy, true); if (ally) return { ally };
  const peer = low ? pickPeer(townPeers(), cx, cy) : pickNear(townPeers(), cx, cy, 24, [0.3, 0.9, 1.5]); return peer ? { peer } : null;
}
// what a skill goes for when nothing is selected: the one under the pointer, or whoever is nearest to where the camera looks
G.sight = range => {
  if (!inPlace() || !G.hero) return null;
  const e = pickBody(...LOOK.at({ clientX: G.pointer?.[0] ?? innerWidth / 2, clientY: G.pointer?.[1] ?? innerHeight / 2 }))?.it; if (e && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < Math.max(range, 25)) return e;
  const [fx, fz] = RIG.heading; let best = null, bs = 1e9;
  for (const o of G.world.ents) {
    if (!o.alive || o.team === G.hero.team || o.kind === 'npc' || o.def?.livestock && o.autoTarget == null || !F.C.canSee(G.hero, o)) continue;
    const dx = o.x - G.hero.x, dz = o.z - G.hero.z, d = Math.hypot(dx, dz) || 1e-6, ahead = (dx * fx + dz * fz) / d; if (d > range || (ahead < 0.55 && d > 2.5) || walled(o.x, 1, o.z)) continue;
    const s = d * (1 + (1 - ahead) * 3); if (s < bs) { bs = s; best = o; }
  }
  return best;
};
function pickEntity(cx, cy, friendly = false) {
  if (inPlace()) return pickBody(cx, cy, friendly)?.it || null;
  let best = null, bd = 34;
  for (const e of G.world?.ents || []) {
    if (e === G.hero || !e.alive || (friendly ? e.team !== G.hero.team : e.team === G.hero.team)) continue;
    const [sx, sy] = toScreen(e.x, 0.9 * drawnSize(e), e.z), d = Math.hypot(sx - cx, sy - cy);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
// heights: where on the body a click counts (metres off the ground)
function pickNear(list, cx, cy, r = 40, heights = [0.6]) { let best = null, bd = r; for (const o of list) for (const y0 of heights) { const y = y0 + (o.real && objs.get('o' + o.id)?.userData.char?.lift || 0), [sx, sy] = toScreen(o.x, y, o.z), d = Math.hypot(sx - cx, sy - cy); if (d < bd && !walled(o.x, y, o.z)) { bd = d; best = o; } } return best; }
function fixtureAtCell(shop, cx, cz) { return shop.fixtures.find(f => Shop.cellsOf(f).some(([x, z]) => x === Math.floor(cx) && z === Math.floor(cz))); }

// js/cam-input.js: Alt, the middle button and a right drag turn the camera; a right click it did not need comes back to press()
const covered = () => SIEGE.isOpen() || UI.Menu.sysOpen() || UI.Intro.active() || UI.Loading.visible() || ['popup', 'death', 'confirm'].some(id => !$('#' + id).classList.contains('hidden'));
/** What an order from this point is about: the enemy and the friend under it, and the ground. */
function orderAt(cx, cy) {
  const p = groundAt(cx, cy) || (inPlace() ? { x: G.hero.x + RIG.heading[0] * 10, z: G.hero.z + RIG.heading[1] * 10 } : null), a = pickEntity(cx, cy, true), mates = G.others.filter(o => visiblePeer(o) && SOC.inGroup(o.id)), o = a?.kind === 'ally' ? null : inPlace() ? pickPeer(mates, cx, cy) : pickNear(mates, cx, cy, 24, [0.3, 0.9, 1.5]);
  const plate = plateAt(cx, cy);
  return { foe: plate && plate.team !== G.hero.team ? plate : pickEntity(cx, cy), friend: a?.kind === 'ally' && a.partyId != null ? { id: a.partyId, name: a.name } : o ? { id: o.id, name: o.name } : null, x: p?.x, z: p?.z };
}
const WHEEL = UIOrders.init({ G, canvas, look: orderAt, scale: () => UI.Prefs.ui.scale || 1, sound: (id, o) => AUD.play(id, o), can: () => !!G.hero?.alive && G.mode !== 'title' && !G.char?.ghost && !G.pvp?.active && !G.rideState?.() && !covered() });
const ORDERSV = createOrdersView({ G, root: () => zone });
const LOOK = createLook({ canvas, rig: RIG, prefs: UI.Prefs, wheel: WHEEL, tap: ev => press(ev),
  busy: () => !G.hero || G.mode === 'title' || Social.menuOpen() || panels.some(isOpen) || SIEGE.isOpen() || UI.Menu.sysOpen() || ['popup', 'death', 'confirm'].some(id => !$('#' + id).classList.contains('hidden')) || !!document.activeElement?.matches('input, textarea, select') || UI.Intro.active() });
canvas.addEventListener('mousedown', ev => { if (!G.hero || G.mode === 'title') return; const [x, y] = LOOK.at(ev); if (!LOOK.down(ev)) press({ clientX: x, clientY: y, button: ev.button }); });
// ---- the menu on a player or an agent (js/ui-social.js): a right click on the figure or the name over it, a left click on the
// name, a tap on a phone, or the target frame. Whoever you can attack at that moment is attacked by a right click instead.
/** The player or agent behind a figure, with what the menu needs, or null (a monster, a computer companion, a townsman). */
function personOf(e) {
  if (!e || e === G.hero) return null;
  const id = e.agentId ?? e.partyId ?? e.id, a = G.agents.get(id)?.a; if (a) return { ...a, agent: true };
  if (!e.real) return null;
  const o = Net.players({ agents: false }).find(p => p.id === id) || SOC.members().find(p => p.id === id); return o ? { ...o, cls: o.cls || o.class } : { id, name: e.name, cls: e.cls || e.classId, level: e.level };
}
const figureOf = who => G.world?.ents.find(e => e.agentId === who.id || (e.kind === 'ally' && e.partyId === who.id)) || G.others.find(o => o.id === who.id) || null;
/** Whose name is at this point: names are drawn over the world and take no clicks themselves. */
function nameAt(cx, cy) {
  for (const d of labels.values()) { if (!d._who || !d._on || d.classList.contains('mini') || +d.style.opacity === 0 && d.style.opacity !== '') continue; const r = d.getBoundingClientRect(); if (cx >= r.left - 4 && cx <= r.right + 4 && cy >= r.top - 3 && cy <= r.bottom + 3) { const w = personOf(d._who); if (w) return w; } }
  return null;
}
/** The player or agent under the pointer, unless a monster is nearer to it. */
function personAt(cx, cy) {
  const all = [...(G.world?.ents || []).filter(e => e !== G.hero && e.alive && e.team === G.hero.team), ...(G.mode === 'town' || G.mode === 'field' ? G.others.filter(visiblePeer) : [])].filter(personOf);
  if (inPlace()) {
    const hit = under(all, cx, cy, { ...seenFrom, bodies: e => (e.agentId || e.kind === 'ally' ? [{ x: e.x, z: e.z, top: topOf(objs.get('e' + e.id), 1.8, 0) }] : peerBodies(e)), far: 60 }), foe = hit && pickBody(cx, cy);
    return hit && !(foe && foe.d < hit.d) ? personOf(hit.it) : null;
  }
  const off = e => Math.min(...[0.3, 0.9, 1.5].map(y => { const [sx, sy] = toScreen(e.x, y, e.z); return Math.hypot(sx - cx, sy - cy); }));
  let best = null, bd = 26; for (const e of all) { const d = off(e); if (d < bd && !walled(e.x, 0.9, e.z)) { bd = d; best = e; } }
  const foe = best && pickEntity(cx, cy); return best && !(foe && off(foe) < bd) ? personOf(best) : null;
}
/** Whose nameplate is at this point: a name counts like the figure under it. */
function plateAt(cx, cy) {
  for (const d of labels.values()) { const e = d._e; if (!e?.alive || e === G.hero || !d._on || d.style.display === 'none' || d.style.opacity !== '' && +d.style.opacity < 0.2) continue; const r = d.getBoundingClientRect(); if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return e; }
  return null;
}
/** Who a skill pressed now would go to (js/ui-hover.js): the plate or the figure at this point, of two the nearer. */
function hoverAt(cx, cy) {
  const rival = rivalAt(cx, cy); if (rival) return rival; if (G.pvp?.active) return null;
  const plate = plateAt(cx, cy); if (plate) return plate;
  const low = inPlace(), off = e => { const [sx, sy] = toScreen(e.x, 0.9 * drawnSize(e), e.z); return Math.hypot(sx - cx, sy - cy); };
  const [f, a] = low ? [pickBody(cx, cy), pickBody(cx, cy, true)] : [false, true].map(friendly => { const e = pickEntity(cx, cy, friendly); return e && { it: e, d: off(e) }; });
  if (f && !(a && a.d < f.d)) return low && !whatIsAt(cx, cy)?.foe ? null : f.it;
  if (!a) return null;
  if (G.inCombat() || a.it.hp < a.it.maxHp) return a.it;      // in peace the herb at their feet comes first, as for a click
  const on = whatIsAt(cx, cy); return on?.use || on?.loot ? null : a.it;
}
const HOVER = UIHover.init({ G, canvas, look: hoverAt, locked: () => LOOK.locked, scale: () => UI.Prefs.ui.scale || 1, boxes: UI.Plates.hudBoxes, slots: skillSlots,
  ok: () => G.mode !== 'title' && !(LOOK.turning && !LOOK.locked) && !WHEEL.on && !G.rideState?.() && !covered() && !Social.menuOpen() });
const canStrike = who => (who.agent ? G.agents.canAttack(who.id) : opponents().some(o => o.id === who.id));
function openMenu(who, ev) { const e = figureOf(who); if (e && e.team === G.hero.team) G.selectTarget(e); G.picked = { id: who.id, name: who.name }; Social.menu(who, ev); }
let byTouch = false; addEventListener('pointerdown', ev => { byTouch = ev.pointerType === 'touch'; }, true);
async function press(ev) {
  const p = groundAt(ev.clientX, ev.clientY), named = nameAt(ev.clientX, ev.clientY);
  if (named && (ev.button === 0 || (ev.button === 2 && !canStrike(named)))) { openMenu(named, ev); return; }
  if (ev.button === 2) { const foe = rivalAt(ev.clientX, ev.clientY) || (named && !named.agent && opponents().find(o => o.id === named.id)); if (foe) { G.pvp.attack(foe); return; } }
  if (G.pvp?.active) {
    const exit = ev.button === 0 && exitAt(ev.clientX, ev.clientY);
    if (exit || (p && ev.button === 0 && !LOOK.locked)) {
      G.moveTo = exit ? { x: exit.x, z: exit.z, range: 1.6 } : { x: p.x, z: p.z };
      G.pending = exit ? { interact: exit.id } : null;
    }
    return;
  }
  if (G.mode === 'shop' && build.type && p) {
    if (ev.button === 2) { build.type = null; ghost.visible = false; return; }
    const [cx, cz] = worldToShop(p.x, p.z), fp = Shop.footprint(build.type, build.rot);
    const r = await G.placeFixture(build.type, Math.round(cx - fp.w / 2), Math.round(cz - fp.d / 2), build.rot);
    if (!r.ok) G.say(r.reason, 'warn');
    return;
  }
  if (ev.button === 2) {
    if (G.mode === 'shop' && p) { const [cx, cz] = worldToShop(p.x, p.z); const f = fixtureAtCell(G.shop, cx, cz); if (f) { askSellFixture(f.id); return; } }
    const who = named || personAt(ev.clientX, ev.clientY); if (who) { if (who.agent && canStrike(who)) G.agents.attack(who.id); else openMenu(who, ev); return; }
    const e = [plateAt(ev.clientX, ev.clientY)].find(o => o && o.team !== G.hero.team) || pickEntity(ev.clientX, ev.clientY); if (e) G.attack(e);
    return;
  }
  const plate = plateAt(ev.clientX, ev.clientY), on = (plate && plate.team !== G.hero.team ? { foe: plate } : whatIsAt(ev.clientX, ev.clientY)) || {}, { loot: g, use: it, peer: o } = on;
  if (on.foe || on.ally) {
    G.selectTarget(on.foe || on.ally);
    const who = on.ally && personOf(on.ally); if (who) { G.picked = { id: who.id, name: who.name }; if (byTouch && !G.inCombat()) Social.menu(who, ev); }
    return;
  }        // left-click only selects; right-click (above) attacks, or opens the menu of a player or agent. A phone has no right click
  if (g) { G.pending = { pickup: g.id }; G.moveTo = { x: g.x, z: g.z, range: 0.9 }; return; }
  if (it?.kind === 'fish') { G.interact(it.id); return; }      // the spot is out on the water: cast or reel from here, do not walk to it
  if (it) { G.pending = { interact: it.id }; G.moveTo = { x: it.x, z: it.z, range: 1.6 }; return; }
  if ((G.mode === 'shop' || G.mode === 'visit') && p) {
    const shop = G.mode === 'shop' ? G.shop : G.visit.shop;
    const [cx, cz] = worldToShop(p.x, p.z);
    const f = fixtureAtCell(shop, cx, cz);
    if (f && G.visit?.merchant) {
      const p = G.visit.merchant;
      if (Math.hypot(p.x-G.hero.x,p.z-G.hero.z)<4) G.interact(p.id);
      else { G.pending = {interact:p.id}; G.moveTo = {x:p.x,z:p.z,range:1.9}; }
      return;
    }
    if (f) { if (G.mode === 'shop') { selFix = f.id; openPanel('fixture'); openPanel('bag'); } else openPanel('visit'); return; }
  }
  if (o) { if (o.real || o.agent) { G.picked = { id: o.id, name: o.name }; if (byTouch) Social.menu(personOf(o) || o, ev); } else openPanel('party'); return; }
  if (p && !LOOK.locked) { G.moveTo = { x: p.x, z: p.z }; G.pending = null; }      // with the pointer taken a click is at the crosshair, and nobody means to walk there
}
canvas.addEventListener('mousemove', ev => {
  G.pointer = [ev.clientX, ev.clientY];
  const p = groundAt(...LOOK.at(ev));
  if (p) G.aim = { x: p.x, z: p.z };
  if (G.mode === 'shop' && build.type && p) {
    const [cx, cz] = worldToShop(p.x, p.z), fp = Shop.footprint(build.type, build.rot);
    const x = Math.round(cx - fp.w / 2), z = Math.round(cz - fp.d / 2);
    const ok = Shop.canPlace(G.shop, build.type, x, z, build.rot).ok && G.char.gold >= D.FIXTURES[build.type].cost;
    const [wx, wz] = shopToWorld(x + fp.w / 2, z + fp.d / 2);
    ghost.scale.set(fp.w, 1.4, fp.d); ghost.position.set(wx, 0.7, wz); ghost.material.color.set(ok ? '#4f4' : '#f44'); ghost.visible = true;
  }
});
canvas.addEventListener('wheel', ev => RIG.wheel(ev.deltaY), { passive: true });
// The player's camera (settings, V, the wheel): one value in the preferences, so all three agree and it is there next time
RIG.onMode = m => UI.Prefs.set('camMode', m);
function camPrefs(k) {
  const P = UI.Prefs;
  if (!k || k === 'camMode') RIG.setMode(P.get('camMode'), !k || !G.hero);
  if (!k || k === 'camFov') RIG.fov = P.get('camFov') * 100;
  if (!k || k === 'camBob') RIG.bob = P.get('camBob');
  if (!k || k === 'camDrift') RIG.turn = P.get('camDrift') !== false;
}
if (!navigator.webdriver || URLP.has('fullflow')) camPrefs(); else { UI.Prefs.set('camMode', 'classic'); camPrefs('camFov'); }
UI.Prefs.onChange(k => { if (/^cam/.test(k)) camPrefs(k); });
function nextCam() {
  if (RIG.lens === 'classic' && G.hero && ['shop', 'visit', 'loft'].includes(G.mode)) { G.say('The camera is fixed indoors. Your own view comes back outside.', 'info'); return; }
  const m = MODES[(MODES.indexOf(UI.Prefs.get('camMode')) + 1) % MODES.length]; UI.Prefs.set('camMode', m);
  G.say({ classic: 'Camera: from above.', third: 'Camera: behind you. Drag with the right button to look around.', first: 'Camera: through your own eyes. Drag with the right button to look around.' }[m], 'info');
}
const CROSS = el('div', 'crosshair'); CROSS.innerHTML = '<i></i>'; $('#hud').appendChild(CROSS);
let crossT = 0;
function crosshair(dt) {
  const on = !!G.hero?.alive && !RIG.swooping && (LOOK.locked || (inEyes() && !G.fishing)) && !UI.Menu.sysOpen();
  if (CROSS._on !== on) CROSS.classList.toggle('on', CROSS._on = on);
  if (!on || (crossT -= dt) > 0) return; crossT = 0.08;
  const mid = [innerWidth / 2, innerHeight / 2], at = whatIsAt(...mid), foe = !!(at?.foe || rivalAt(...mid));      // the very questions a click asks
  CROSS.classList.toggle('foe', foe); const friend = !foe && LOOK.locked && HOVER.mood === 'ally'; CROSS.classList.toggle('friend', friend); CROSS.classList.toggle('use', !!at && !foe && !friend);
}
canvas.addEventListener('dragover', ev => { if (G.mode === 'shop' || dragging?.bag != null) ev.preventDefault(); });
canvas.addEventListener('drop', async ev => {
  ev.preventDefault(); dragging = null;
  const src = ev.dataTransfer.getData('text/plain'); if (!src.startsWith('bag:')) return;
  if (G.mode !== 'shop') { askDestroy(+src.slice(4)); return; }
  const p = groundAt(ev.clientX, ev.clientY); if (!p) return;
  const [cx, cz] = worldToShop(p.x, p.z), f = fixtureAtCell(G.shop, cx, cz);
  if (!f) return;
  const free = f.slots.findIndex(s => !s.item);
  if (free < 0) { G.say('That fixture is full.', 'warn'); return; }
  const r = await G.stock(f.id, free, +src.slice(4));
  if (r.ok && G.mode === 'shop') { selFix = f.id; openPanel('fixture'); }
});
// Tab, not the mouse, brought the focus to a button: the space bar then presses it
let tab = false, tabbing = false;
addEventListener('pointerdown', () => { tab = false; }, true);
addEventListener('keydown', ev => { tab = ev.key === 'Tab'; }, true);
addEventListener('focusin', () => { tabbing = tab; }, true);
function jumpKey(ev) {
  const at = document.activeElement;
  if (ev.target.isContentEditable || ev.target.matches?.('textarea, select') || tabbing && at?.matches('button, a, summary, [role=button], [tabindex]') && at !== canvas) return;
  ev.preventDefault(); if (at && at !== document.body && at !== canvas) at.blur();      // a button that was clicked must not be pressed again
  if (!ev.repeat) G.jump();
}
addEventListener('keydown', ev => {
  if (ev.target.tagName === 'INPUT') return;
  if (UI.modalKeys(ev)) return;            // a modal, the game menu, the opening or a key being rebound has the keyboard (js/ui.js)
  if (!G.hero) return;
  const ch = UI.Keys.chord(ev), cact = ch ? UI.Keys.actionOf(ch) : null;   // a chord binding (Shift+1 ...) wins over the bare key
  if (!cact && (ev.ctrlKey || ev.metaKey)) return;
  if (ev.altKey && ev.key !== 'Alt') ev.preventDefault();      // Alt holds the camera: walking and skills go on under it, the browser's Alt keys do not
  const k = ev.altKey ? UI.Keys.plain(ev) : UI.Keys.norm(ev), act = cact || UI.Keys.actionOf(k);   // which action this key is bound to (js/ui-keys.js; the settings window rebinds)
  if (cact) ev.preventDefault(); else keys.add(k);
  if (!ev.repeat) FORWARD.press(act, RIG);
  if (act === 'autorun') { ev.preventDefault(); if (!ev.repeat) { AUTO.stop(); FOLLOW.stop(); FORWARD.toggle(); } return; }
  if (G.rideState?.()) { if (TRAVEL.key(act, k, ev.repeat)) { ev.preventDefault(); return; } }      // on a horse: a key skips to the end, the rest of you holds the reins
  if (act === 'jump') { jumpKey(ev); return; }
  if (act === 'mount' && G.flight.on) { ev.preventDefault(); return; }      // held: a ghost goes down (readKeys)
  if (G.pvp?.active) {
    const exit = act === 'interact' && G.nearest();
    if (exit?.kind === 'exit') G.interact(exit.id);
    return;
  }
  if (act === 'camera') { if (!ev.repeat) nextCam(); return; }
  if (act && act.startsWith('skill')) { if (inPlace() && !G.target && G.hero.alive && !G.hero.moving) { const [x, z] = RIG.heading; G.hero.face = Math.atan2(x, z); } G.cast(G.skillFor(act), false, HOVER.now()); }
  else if (act === 'attack') { ev.preventDefault(); if (!ev.repeat) G.control.toggle(); }
  else if (act === 'orders') { ev.preventDefault(); if (!ev.repeat) WHEEL.key(ev, ...LOOK.at({ clientX: G.pointer?.[0] ?? innerWidth / 2, clientY: G.pointer?.[1] ?? innerHeight / 2 })); }
  else if (act === 'interact') { const n = G.nearest(); if (n && !(ev.repeat && n.kind === 'fish')) G.interact(n.id); }   // a held key must not cast and reel, cast and reel
  else if (act && panels.includes(act)) togglePanel(act);   // bag, char, quests, map, craft, help, settings
  else if (act === 'rotate' && build.type) build.rot = (build.rot + 1) % 2;
  else if (act === 'mutemusic' && !ev.repeat) { const m = UI.Prefs.get('musicMute') !== true; UI.Prefs.set('musicMute', m); G.say(m ? 'Music muted. N turns it back on.' : 'Music on.'); }
  else if (act?.startsWith('quick') && !ev.repeat) G.useQuick(+act.slice(5));
  else if (act === 'questArrow' && !ev.repeat) toggleQuestArrow();
  else if (act === 'recall' && !ev.repeat) TRAVEL.recall();
  else if (act === 'mount' && !ev.repeat) G.mountUp();   // the Runaway Trolley (js/travel.js)
  else if (act === 'legendary' && !ev.repeat) G.castLegendary(false, HOVER.now());
  else if (act?.startsWith('pet') && !ev.repeat) UI.Pet.action(act);   // the pet bar (js/ui-pet.js)
  else if (act === 'target') { if (UI.focusInUi()) return; ev.preventDefault(); const e = ev.shiftKey ? null : pickTab(); if (e) G.selectTarget(e, { keep: true }); else if (!UI.focusFrontWindow() && ev.shiftKey) UI.Cards.focus(); }   // no enemy in reach (or Shift): Tab walks the front window instead
  else if (k === 'escape') { const busy = [AUTO.stop(), FORWARD.stop(), FOLLOW.stop(`You stopped following ${FOLLOW.name}.`), UIProp.close(), SIEGE.close()].some(Boolean) || panels.some(isOpen) || build.type || G.target || G.fishing || G.hero?.chopping; G.stopChop?.(); if (G.fishing && !panels.some(isOpen)) G.stopFishing?.('stopped'); closePanels(); build.type = null; ghost.visible = false; G.selectTarget(null); UI.hideTip(); if (!busy) UI.Menu.toggleSys(true); }   // nothing left to close: the game menu
});
addEventListener('keyup', ev => { keys.delete(UI.Keys.norm(ev)); keys.delete(UI.Keys.plain(ev)); });
addEventListener('blur', () => keys.clear());
function pickTab() { const s = G.sight(25); if (s && s !== G.target) return s; let best = null, bd = 25; for (const e of G.world?.ents || []) { if (e.dead || e.team === G.hero.team || e.def?.livestock && e.autoTarget == null) continue; const d = Math.hypot(e.x - G.hero.x, e.z - G.hero.z); if (d < bd && e !== G.target) { bd = d; best = e; } } return best; }
const FORWARD = createForward(G), LEVEL = 0.3;      // LEVEL: the pitch the camera stands at behind the hero (js/camrig.js LENS.third)
function readKeys() {
  if (UI.Menu.sysOpen() || document.activeElement?.matches('input, textarea, select')) {
    keys.clear(); [G.input.dx, G.input.dz] = FORWARD.on && !UI.Menu.sysOpen() ? FORWARD.keys(0, 0, RIG) : [0, 0]; G.input.careful = false; G.input.up = 0; return;      // typing does not stop the auto-run
  }
  let sx = 0, sy = 0;
  if (UI.Keys.held('up', keys)) sy -= 1;
  if (UI.Keys.held('down', keys)) sy += 1;
  if (UI.Keys.held('left', keys)) sx -= 1;
  if (UI.Keys.held('right', keys)) sx += 1;
  G.input.careful = UI.Keys.held('careful', keys);
  G.input.up = G.flight.on ? (UI.Keys.held('jump', keys) ? 1 : 0) - (UI.Keys.held('mount', keys) || UI.Keys.held('careful', keys) ? 1 : 0) : 0;      // a ghost flies up and down (js/fly.js)
  // and forward goes where the camera looks while the mouse turns it. From behind him the usual look down counts as level
  { const p = G.flight.on && inPlace() && (inEyes() || LOOK.turning && !LOOK.alt) ? (inEyes() ? 0 : LEVEL) - RIG.pitch : 0; G.input.pitch = Math.abs(p) < 0.12 ? null : p - Math.sign(p) * 0.12; G.input.ahead = RIG.heading; }
  // forward is away from the camera, whichever way it looks (camrig.js)
  [G.input.dx, G.input.dz] = FORWARD.keys(sx, sy, RIG);
}

// ---------------------------------------------------------------- loop
let frozen = URLP.has('frozen'), last = performance.now(), acc = 0;
const DT = 1 / 60;
function frame(now) {
  if (!UI.Gfx.tick(now, G.mode !== 'title' && !UI.Loading.visible())) { requestAnimationFrame(frame); return; }   // the frame rate limit, the FPS counter, automatic graphics (js/ui-gfx.js)
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  if (COVER.frame(now)) { requestAnimationFrame(frame); return; }      // the loading screen is just coming up over a new place
  AUD.frame(real);                              // music, ambience and effects follow the game (the title screen has a theme too)
  if (G.mode !== 'title') {
    fieldSession?.tick();
    LOOK.tick(real); readKeys();
    if (!frozen && !COVER.on && !Warm.holding() && !UI.Intro.active() && !FX.hitstop(real)) { acc += real; while (acc >= DT) { G.step(DT); acc -= DT; } }   // hitstop: the fight holds a few frames on a big hit
    if (COVER.moved(now)) { requestAnimationFrame(frame); return; }      // that step went over a border: cover first, build next
    render(real, true);
    if (!COVER.on && Warm.holding() && UI.Loading.visible()) UI.Loading.done(UI.Prefs.get('fade') ? 420 : 0);      // the cover lifts once there is a picture under it
  }
  requestAnimationFrame(frame);
}
// tests only: frame a span of metres around a point from high up (the same angle as the game camera), or null to stop.
let camOverride = null;
function applyCamOverride() {
  const { x, z, span } = camOverride, a = innerWidth / innerHeight;
  Object.assign(camera, { left: -span * a / 2, right: span * a / 2, top: span / 2, bottom: -span / 2, far: 4000 });
  RIG.setMode('classic'); camera.position.set(x + CAM_DIR.x * 700, CAM_DIR.y * 700, z + CAM_DIR.z * 700); camera.lookAt(x, 0, z); camera.updateProjectionMatrix();
  scene.fog = null;                             // the fog is tuned for the game camera's distance
}
// Who is always drawn whole, however big the crowd: you, your target (either way of choosing one), your group and whoever talks to you.
let crowdFull = null; const wholeSet = new Set();
function wholeOnes() {
  wholeSet.clear(); const add = o => { if (o) wholeSet.add(o); };
  add(objs.get('e' + G.hero?.id)); if (G.target) { add(objs.get('e' + G.target.id)); add(objs.get('o' + G.target.id)); } if (G.looking) { add(objs.get('e' + G.looking.id)); add(objs.get('o' + G.looking.id)); }
  if (G.dialog?.npc) add(npcObjs.get('npc:' + G.dialog.npc) || npcObjs.get(G.dialog.npc)); for (const p of G.party) add(objs.get('o' + p.id));
  for (const e of G.world?.ents || []) if (e.kind === 'ally') add(objs.get('e' + e.id));
  return wholeSet;
}
function render(dt, live = false) {
  ensureZone();
  faceAhead();
  Chars.events(G.fx, id => objs.get('e' + id));   // which skill was used, which blow landed (before the models are posed)
  syncEntities(dt);
  if (G.folk && (render.nightT = (render.nightT || 0) - dt) <= 0) { render.nightT = 1; G.folk.night = env.S?.dayNight || 0; }   // most townsfolk go in at night
  if (G.folk?.place.city) { const things = cityFloor(G.folk.place.city); if (things && G.folk.floor !== things) { G.folk.floor = things; G.folk.avoid({ things, who: G.folkWho }); } }      // they walk round what stands in the streets
  { const c = G.mode === 'town' ? CITY : G.mode === 'field' ? G.zone?.cityLayout : null, walls = c && cityWalls(c); if (walls && G.world.furnished !== walls) { G.world.furnished = walls; G.furnish(walls); } }      // and so does everybody else
  FOLKV.sync(G.mode === 'town' || G.mode === 'field' ? G.folk : null, G.hero, dt);
  WILDV.sync(dt, inPlace() ? 120 : 48);
  SWIMV.sync(dt, G.world?.ents, G.others, id => objs.get('o' + id));
  FISHV.sync(G.hero && objs.get('e' + G.hero.id), dt);      // after the poses, before the picture
  STOCKV.sync(dt);
  if (G.herd?.led || G.herd?.peers?.size) for (const o of scene.children) if (LED.test(o.userData.model) && !o.userData.ent) syncAir(o, o.position, dt);      // a cow on somebody's lead goes over the edge with him
  JOBSV.sync(dt);
  SIEGEV.sync(dt);
  FARMV.sync(zone, dt);
  const shk = UI.Prefs.get('shake');
  if (shk) FX.camPre(); camFollow(dt); FX.camPost(dt); if (!shk) FX.camPre();
  if (camOverride) applyCamOverride();          // tools/city-shots.mjs: a high view over a city (__ad.overview)   // camera shake rides on top of the follow (settings can switch it off: applied, then taken straight back out)
  FX.frame(dt);                                 // effects, hit reactions on the models, floating text
  Simple.pick({ scene, camera, focus: G.hero, full: crowdFull ?? env.gfx().crowd, keep: Details.whole(wholeOnes()) });
  env.render(dt, G.hero, live);                       // scene -> bloom -> tone map and grade (scenery.js)
  if (!Warm.holding()) PORT.frame(dt);                               // at most one live portrait per frame (js/ui-portraits.js)
  CROSSV.frame(dt);
  TRAVEL.sync(G.hero && objs.get('e' + G.hero.id), dt); DEBUG?.tick(); ADMIN.tick(dt);   // the stable, the horse, the recall button, the trolley; the debug menu's place list
  ORDERSV.frame(Math.atan2(-RIG.onScreen(0, 1)[0], RIG.onScreen(1, 0)[0]));
  syncLabels(); FISHUI.frame(); crosshair(dt); HOVER.frame(); UI.Attack.sync(); UI.Items.sync();
  SIEGE.tick(dt);
  hudT -= dt; if (hudT <= 0) { hudT = 0.1; renderHud(); }
}
// a debug jump, not a level-up: no card (__ad.setLevel, the debug menu)
function debugSetLevel(l) { G.char.level = Math.max(1, Math.min(D.MAX_LEVEL, l)); G.rebuildHero(); G.hero.hp = G.hero.maxHp; lastLevel = G.char.level; buildSkillbar(); }
const TRAVEL = UITravel.init({ G, Net, openPanel, closePanels, coins: UI.coins, root: () => zone, heightAt: (x, z) => env.heightAt?.(x, z) ?? 0, night: () => env.S?.night || 0,
  objOf: key => objs.get(key), play: id => AUD.play(id), keyOf: id => UI.Keys.label(id), warm: Warm.add, covered: () => UI.Loading.visible() || Warm.holding() });
const DEBUG = UIDebug.init({ G, env, Net, TOWN, setLevel: debugSetLevel, openPanel: () => openPanel('debug'), snap: () => { render(1 / 60); camFollow(0, true); render(0); renderHud(); } });
const ADMIN = attachAdmin({ G, W, Net, RIG, env, TOWN, setLevel: debugSetLevel, snap: () => { render(1 / 60); camFollow(0, true); render(0); renderHud(); }, heroObj, landAt: (x, z) => LANDV.at(x, z) });
G.noPages = () => ADMIN.used;      // no story pages over a look round
const SIEGE = createSiegeUI({ G, W, D, I, itemCard: itemTip, hideCard: hideTip, online: () => Net.isOnline() });
buildTitle();
// round 3: title -> servers -> characters -> create, the Esc menu, handbook tips, toasts (js/ui-menu.js, ui-tutorial.js, ui-toasts.js)
UI.Menu.init({ G, Net, classes: G.classes, join: o => join(o), validate, confirm: confirmBox, openPanel, showSettings: t => UI.Settings.show(t), loading: (t, s) => UI.Loading.show(t, s),
  stopField: () => fieldSession?.stop(),
  setRuleset: r => { const i = document.querySelector(`input[name=ruleset][value=${r}]`); if (i && !i.checked) { i.checked = true; i.dispatchEvent(new Event('change')); } } });
Opening.init({ G, UI, tile: slotHtml, shopToWorld, clear: () => closePanels() });
UI.Tips.init({ G, canWear: it => D.canEquip(G.char.cls, it), openHandbook: () => openPanel('help') });
UI.Toasts.init({ G });
Plan.init({ G });
G.plan.plug({ on: () => UI.Prefs.get('partyLead') !== false, nerve: () => UI.Prefs.get('partyNerve'), ctx: planCtx, sees: (x, z) => inPicture(x, z) && (RIG.lens !== 'classic' || Math.abs(toScreen(x, 0.6, z)[0] - toScreen(G.hero.x, 0, G.hero.z)[0]) < innerWidth * 0.3), busy: () => covered() || WHEEL.on || panels.some(isOpen) || UI.Chat.active() || !!document.activeElement?.matches('input, textarea, select') });
Group.init({ G, crew: G.crew, zoneName: z => G.zoneName(z), portrait: (pic, e) => PORT.attach(pic, e, { every: 1.2 }) });
Social.init({ G, Net, S: SOC, follow: { get id() { return FOLLOW.id; }, near: id => FOLLOW.id === id || peersHere().some(o => o.id === id && Math.hypot(o.x - G.hero.x, o.z - G.hero.z) <= FOLLOW_RULES.start), toggle: p => (FOLLOW.id === p.id ? FOLLOW.stop(`You stopped following ${p.name}.`) : FOLLOW.start(p)) }, openPanel, openOrder, confirm: confirmBox, zoneName: z => G.zoneName(z) });
UIJobs.init({ G });
$('#targetframe').addEventListener('click', ev => { const who = personOf(G.target); if (!who) return; const r = ev.currentTarget.getBoundingClientRect(); openMenu(who, { clientX: ev.clientX || r.left + 20, clientY: Math.max(ev.clientY, r.bottom), detail: ev.detail }); });
UITrade.init({ G, tile: slotHtml, rarity: UI.rarityClass, crest: UI.classCrest, coins: UI.coins, tipRow, hideTip, confirm: confirmBox, className: id => G.classes[id]?.name || '', open: () => openPanel('trade'), close: () => closePanels(['trade']), isOpen: () => isOpen('trade') });   // trading face to face (js/trade.js)
addEventListener('pagehide', () => { if (G.trade.on) G.trade.cancel('away', true); });
UI.Cards.init({ G, openPanel, showPopup });   // popups that wait while you fight (js/ui-cards.js)
UI.Pet.init({ G, showTip, hideTip, openCart: () => { openPanel('bag'); renderPanels(true); $('#bag-cart')?.classList.add('flash'); setTimeout(() => $('#bag-cart')?.classList.remove('flash'), 900); } });   // the pet bar over the action bar (js/ui-pet.js)
UI.Layout.init();      // places the player chose, and Edit UI (js/ui-layout.js)
UI.Meter.init({ G, showTip, hideTip });      // damage and healing per second (js/ui-meter.js)
UI.Attack.init({ G, showTip, hideTip });      // the attack button at the end of the bar (js/ui-attack.js)
UI.Items.init({ G, showTip, hideTip, dragged: () => G.char?.bag.slots[dragging?.bag], changed: () => { if (isOpen('bag')) renderPanels(true); } });      // the quick items at the other end (js/ui-items.js)
UI.Keys.onChange(() => { if (G.char) buildSkillbar(); });
requestAnimationFrame(frame);

// ---------------------------------------------------------------- test hooks
if (navigator.webdriver || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) window.__ad = {
  G, ready: true, env,
  ui: { UI, PORT, labels, on: UI.on, menu: () => UI.Menu.state(), tips: () => UI.Tips.state(), toasts: () => UI.Toasts.state(), keys: () => UI.Keys.report(), intro: () => UI.Intro.state(), plates: () => UI.Plates.report(labels), windows: () => UI.Win.state(), chat: t => UI.Chat.run(t), auras: id => UI.Auras.list(G.world, id == null ? G.hero : G.world.byId(id)).map(a => ({ id: a.id, type: a.type, name: a.name, left: isFinite(a.left) ? +a.left.toFixed(1) : null, badge: a.badge })), portraits: () => PORT.stats(), pet: () => UI.Pet.state(), map: () => UI.Map.labelReport(), prefs: UI.Prefs },
  modules: { classes: true, items: true, world: true, combat: true, story: true, net: Net.netMode() },
  models: modelStatus, net: Net, wild: WILDV, wheel: WHEEL, ordersView: ORDERSV, hover: HOVER,
  crowd: n => { if (n !== undefined) crowdFull = n; return { ...Simple.stats }; },      // how many are drawn whole (null: as the graphics settings say, Infinity: everybody)
  folk: () => ({ ...FOLKV.stats(), place: G.folk?.place.id || null, kills: G.folk?.kills || 0, strikes: G.folk?.strikes || 0, night: G.folk?.night ?? null }),
  async newChar(o = {}) { await join({ name: o.name || 'Tester', race: o.race || 'hearthfolk', cls: o.cls || 'bouncer', ruleset: o.ruleset || 'pve', agents: !!o.agents }); return this.state(); },
  // a group without a server: pages of one browser that name the same group and each other share dungeons (tools/share-check.mjs)
  group(me, name, others) {
    const bc = new BroadcastChannel('aotd:test-group:' + name), fs = []; bc.onmessage = ({ data }) => fs.forEach(([ev, f]) => ev === data.ev && f(data.p));
    const ch = { on: (ev, f) => fs.push([ev, f]), send: (ev, p) => bc.postMessage({ ev, p: { ...p, c: me } }) };
    G.orders.plug({ me: () => me, channel: () => ch, inGroup: id => Object.hasOwn(others, id), name: id => others[id] }); ch.on('order', m => G.orders.hear(m));
    G.share.plug({ me: () => me, channel: () => ch, inGroup: id => Object.hasOwn(others, id), name: id => others[id] }); return true;
  },
  state() {
    const h = G.hero, s = G.shop, enc = G.enc, g = G.grubb();
    return {
      mode: G.mode, zone: G.zoneId, dungeon: G.inst?.id || null, server: G.server, time: +G.time.toFixed(2),
      hero: h && { x: +h.x.toFixed(2), z: +h.z.toFixed(2), hp: Math.round(h.hp), maxHp: h.maxHp, res: Math.round(h.res.cur), level: G.char.level, xp: G.char.xp, cls: G.char.cls, race: G.char.race },
      gold: G.char?.gold, bag: G.char && { used: G.char.bag.slots.length - Bag.freeSlots(G.char.bag), protected: [...G.char.bag.protected], items: G.char.bag.slots.map(x => x && `${x.name}${x.qty > 1 ? ' x' + x.qty : ''}`) },
      equip: G.char && Object.fromEntries(Object.entries(G.char.equip).map(([k, v]) => [k, v.name])),
      monsters: G.world ? G.world.ents.filter(e => e.kind === 'monster' && e.alive).map(e => ({ id: e.id, name: e.name, level: e.level, x: +e.x.toFixed(1), z: +e.z.toFixed(1), hp: Math.round(e.hp), boss: e.boss, grubb: !!e.grubb })) : [],
      encounter: enc ? { ...G.encounterStatus(), text: $('#encounter').textContent } : null,
      grubb: g && { hp: Math.round(g.hp), maxHp: g.maxHp, alive: g.alive, x: +g.x.toFixed(1), z: +g.z.toFixed(1), state: g.state, team: g.team, phase: enc.phase, laps: enc.laps, lapMult: enc.lapMult, evading: enc.evading, wins: enc.wins, resets: enc.resets, dragged: +(enc.dragged || 0).toFixed(2), repos: G.repossessors().length, holding: G.repossessors().filter(r => r.holding).length, thought: g.thought?.text || enc.lastThought },
      quests: G.char && G.questLog().quests.map(q => `${q.quest.id} ${q.have}/${q.n}`), story: G.char && G.questLog().story.map(s => `${s.id} step ${s.stepNo}`),
      prof: G.char && { primary: G.char.prof.primary, skill: G.char.prof.primarySkill, known: G.char.prof.known, secondary: G.char.prof.secondary },
      ground: G.ground.length, target: G.target?.name || null, party: G.party.map(p => p.name),
      shop: s && { open: s.open, fixtures: s.fixtures.map(f => ({ id: f.id, type: f.type, x: f.x, z: f.z, stocked: f.slots.filter(x => x.item).length })), customers: s.customers.map(c => ({ state: c.state, emote: c.emote?.type })), sales: s.sales.length, cashier: s.cashier?.name || null, ledger: Object.keys(s.ledger).length },
      visit: G.visit && { name: G.visit.name, listings: Shop.listings(G.visit.shop).length },
      duel: G.duel && { over: G.duel.over, bot: G.duel.bot.name, botHp: Math.round(G.duel.bot.hp) }, death: G.deathReport && { ...G.deathReport, body: G.deathReport.body && { id: G.deathReport.body.id, zone: G.deathReport.body.zone, n: G.deathReport.body.items.length } },
      bodies: G.char ? G.bodies().map(b => ({ id: b.id, zone: b.zone, x: +b.x.toFixed(1), z: +b.z.toFixed(1), n: b.items.length, pending: !!b.pending, left: Corpse.clock(b) })) : [], lostFound: G.char?.lostFound?.length || 0,
      net: Net.syncLog.slice(-8).map(x => `${x.fn}:${x.ok ? 'ok' : x.skipped ? 'skip' : 'err'}`),
      log: G.log.slice(-6).map(l => l.msg),
    };
  },
  step(ms = 1000) { const n = Math.round(ms / 1000 / DT); for (let i = 0; i < n; i++) G.step(DT); render(DT); return this.state(); },
  freeze(on = true) { frozen = !!on; },
  // simpler shapes for what is far away (js/lod.js): lod(0) draws everything whole, lod(null) goes back to the graphics level's
  // shadows(false): what stands still is drawn into the light's map every frame again, too (js/shadow-still.js); shadows(true) goes back
  shadows(on) { if (on !== undefined) env.shadows.use(on); return { ...env.shadows.stats }; },
  lod(tol) { if (tol !== undefined) env.lodTol = tol; return { ...Lod.stats, drawn: [...Lod.stats.drawn], ...Lod.count(), models: Details.stats(), town: Batches.stats() }; }, lodTable: () => Lod.table(),
  fxFeel: o => FX.setFeel(o),   // { shake, hitstop } strength multipliers, 0..1.5 (js/vfx.js; the settings window can call this)
  // The framed fight: which points the camera is keeping on screen, and whether each one is.
  camMode(m, yaw, pitch) { RIG.setMode(m); if (yaw != null) RIG.face(yaw, pitch); return RIG.mode; },
  camera() {
    camera.updateMatrixWorld();
    const f = camFrame || fightFrame();
    const pts = [{ name: 'you', x: G.hero.x, z: G.hero.z, y: 1 }, ...(f?.pts || [])].map(p => { const [sx, sy] = toScreen(p.x, p.y, p.z); return { name: p.name, sx: Math.round(sx), sy: Math.round(sy), on: sx >= 0 && sx <= innerWidth && sy >= 0 && sy <= innerHeight }; });
    return { kind: f?.kind || null, boss: f?.boss || null, fightZoom: +RIG.fightZoom.toFixed(3), zoom: RIG.zoom, view: +(VIEW / RIG.effective).toFixed(2), points: pts, allOn: pts.every(p => p.on) };
  },
  frame(dt) { acc += dt; while (acc >= DT) { G.step(DT); acc -= DT; } render(dt, true); },      // one frame as the loop makes it, of any length: nothing snaps (tools/leap-shots.mjs)
  render() { render(1 / 60); camFollow(0, true); render(0); renderHud(); },
  overview(x, z, span) { camOverride = span ? { x, z, span } : null; if (!span) { camera.far = 400; RIG.project(); } },
  auto: AUTO, follow: FOLLOW, crossing: CROSSV, cover: COVER, forward: FORWARD, arrow: () => QA.target,
  jobs: () => JOBSV.info(),      // the dungeon jobs' view (tools/dungeon-quests-check.mjs)
  closeModals() { for (const id of ['popup', 'death', 'confirm']) $('#' + id).classList.add('hidden'); G.popup = null; G.deathReport = null; },
  teleport(where, opts = {}) {
    if (typeof where === 'object') { G.hero.x = where.x; G.hero.z = where.z; return this.state(); }
    if (where === 'dungeon') G.enter('dungeon', { dungeon: opts.dungeon || 'dun_root_cellar', seed: opts.seed });
    else if (where === 'field') G.enter('field', { zone: opts.zone || G.zoneId || 'furrowfield', from: opts.from, grubbHp: opts.grubbHp });
    else if (where === 'visit') G.enter('visit', { ownerId: opts.ownerId || G.neighbors[0]?.ownerId });
    else if (where === 'duel') G.enter('duel', opts);
    else if (where === 'rocks') { G.enter('field', { zone: 'middling_wood', from: 'town', grubbHp: opts.grubbHp }); const t = G.zone.twoRocks; G.hero.x = t.center[0]; G.hero.z = t.center[1] + 5; }
    else if (where === 'boss') { const b = G.world.ents.find(e => e.boss || e.dungeonBoss); if (b) { G.hero.x = b.x + 2; G.hero.z = b.z + 3; } }
    else G.enter(where, opts);
    this.render();
    return this.state();
  },
  travel: z => G.travel(z),
  // walk to the road out of this zone toward z and take it (E at the exit sign)
  takeRoad(z) { const e = G.interactables().find(o => o.kind === 'exit' && o.to === z) || (G.mode === 'town' && z === 'middling_wood' ? G.interactables().find(o => o.id === 'gate') : null); if (!e) return { ok: false, reason: 'no road' }; G.hero.x = e.x; G.hero.z = e.z; const n = G.nearest(); return { ok: !!n && G.interact(n.id), zone: G.zoneId, mode: G.mode }; },
  give(what, qty = 1) {
    if (typeof what === 'object') return G.give(what);
    if (D.GOODS[what]) return G.give(D.makeGood(what, qty));
    if (I.MATERIALS[what]) return G.give(I.makeMat(what, qty));
    if (what === 'gear') { const out = I.rollLoot({ monsterLevel: G.char.level, monsterRank: 'boss', ruleset: G.char.ruleset, rng: G.r, forClass: G.char.cls }); return G.give(out.gear[0]); }
    if (what === 'gold') { G.char.gold += qty; return true; }
    return false;
  },
  cast: i => G.cast(i, true), target(id) { G.target = G.world.byId(id) || null; return !!G.target; },
  attackNearest() { let e = null, bd = 1e9; for (const o of G.world.ents) { if (!o.alive || o.team === G.hero.team || o.grubb) continue; const d = Math.hypot(o.x - G.hero.x, o.z - G.hero.z); if (d < bd) { bd = d; e = o; } } if (e) G.attack(e); return e?.name; },
  hit(id, amount) { const t = G.world.byId(id); if (!t) return null; F.C.dealDamage(G.world, G.hero, t, amount, { direct: false }); return { hp: t.hp, alive: t.alive }; },
  cc(id, kind, duration) { const t = G.world.byId(id); return t ? F.C.applyCC(G.world, G.hero, t, { kind, duration }) : 0; },
  interact: id => G.interact(id), nearest: () => G.nearest(), interactables: () => G.interactables(),
  talk: npc => { G.talkTo(npc); G.ui = 'npc'; renderPanels(true); return G.npcBoard(npc); }, accept: q => G.acceptQuest(q), turnIn: (q, npc) => G.turnInQuest(q, npc),
  storyOffers: npc => G.storyOffers(npc).map(l => l.id), acceptStory: id => G.acceptStory(id), craftOrders: () => G.craftOrders(), craftOrder: id => G.craftOrder(id),
  place: (t, x, z, r) => G.placeFixture(t, x, z, r), stock: (f, s, b, p) => G.stock(f, s, b, p), open: on => G.setOpen(on), hire: id => G.hire(id),
  // round 3 systems: consumables and quick slots, the legendary's skill, repairs, the job board, the returns desk, the pocket rocks
  use: i => G.useConsumable(i), quick: i => (i == null ? G.quickSlots() : G.useQuick(i)), legendary: () => G.castLegendary(true), repair: () => G.repair(), fire: id => G.fire(id), returnsDesk: on => G.setReturnsDesk(on),
  rating: () => G.storeRating(), setRock: i => G.setRock(i), walkThePath: () => G.walkThePath(),
  buy: id => G.buy(id), sell: i => G.sellToVendor(i), protect: i => G.toggleProtect(i), equip: (i, s) => G.equip(i, s), invite: o => G.invite(o || G.others[0]),
  panel(p, on = true) { if (on) openPanel(p); else closePanels([p]); if (p === 'fixture') { selFix = G.shop.fixtures.find(f => D.FIXTURES[f.type].slots)?.id; openPanel('fixture'); } renderPanels(true); },
  selectRecipe(id) { selRecipe = id; craftPage = I.RECIPE[id]?.profession === 'cooking' ? 'cooking' : 'craft'; renderPanels(true); }, craftPage(id) { craftPage = id; renderPanels(true); }, fishView: () => FISHV.stats(), farmView: () => FARMV.stats(),
  confirmYes() { $('#confirm-yes').click(); }, clickPrimary(id) { $(`#craft [data-prim="${id}"]`)?.click(); return !$('#confirm').classList.contains('hidden'); },
  setLevel: l => debugSetLevel(l),
  mount: () => G.mountUp(), mountState: () => G.mountState(), stable: () => G.stableHere(), board: () => G.horseBoard(), ride: to => G.rideTo(to), rideState: () => G.rideState(), skipRide: () => G.skipRide(), recall: () => G.recall(), debug: () => DEBUG, admin: () => ADMIN,
  heal() { G.hero.hp = G.hero.maxHp; G.hero.res.cur = G.hero.res.max; },
  // character-art hooks: where a world point is on screen, the hero's model, the camera rig, a full set of gear of one rarity
  groundAt, eye: () => camera.position, landAt: LANDV.at,      // hills (tools/land-check.mjs)
  project: (x, y, z) => toScreen(x, y, z), heroObj, objOf: key => objs.get(key), rig: RIG, look: LOOK, fp: FP, pick: pickEntity, whatIsAt, useBodies, session: v => (fieldSession = v), groundAt, walled, scene, cam: camera, renderer,
  dress(rarity = 'rare', level = G.char.level, slots) {
    for (const s of slots || I.slotsForClass(G.char.cls)) {
      const cg = I.CLASS_GEAR[G.char.cls], base = cg[s] ? cg[s][0] : I.ARMOR_SLOTS.includes(s) ? `${cg.armor}_${s}` : s.replace(/_\d$/, '');
      if (rarity === 'none') { if (I.ARMOR_SLOTS.includes(s)) delete G.char.equip[s]; continue; }
      if (s === 'off_hand' && I.WEAPON_TYPES[G.char.equip.main_hand?.base]?.hands === 2) continue;
      G.char.equip[s] = I.makeItem(G.r, { base, level, rarity, profile: G.char.cls });
    }
    G.rebuildHero(); return Object.fromEntries(Object.entries(G.char.equip).map(([k, v]) => [k, `${v.rarity} ${v.base}`]));
  },
};
