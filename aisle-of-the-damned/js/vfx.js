// Aisle of the Damned: VFX and game feel. Everything the fight shows that is not a model or the HUD:
// ability effects (cast glows, projectiles, impacts, heals, buffs, ground decals), danger zones, crowd-control visuals,
// hit flashes, squash and knock-back on the model, hitstop, camera shake, floating combat text, loot beams by rarity,
// level-up, quest, craft and gathering bursts, death and resurrection, the PvP corpse marker and the screen vignette.
//
// It is a pure view of the game: it reads G.fx (the renderer events fight.js makes from combat.js), G.world and a
// few lists (G.ground, G.chests, G.log, zone nodes, hazards) and never changes combat state. What draws it:
//   js/vfx-pool.js    two instanced batches: sprites and ground decals, from the painted atlases (js/vfx-atlas.js)
//   js/vfx-ribbon.js  blade smears, ropes, receipts, tape and trails (one draw call)
//   js/vfx-mesh.js    solids that tumble and bounce (crates, cans, paper, coins) and light shells (domes, skirts)
//   js/vfx-zones.js   danger zones, exact to the rules' shape and time (one draw call)
//   js/vfx-skills.js  what each class skill looks like, by ability id; js/vfx-styles.js keeps the data every ability
//                     has (monsters' too), which js/audio.js also reads
// Everything is pooled and bounded; an idle scene draws nothing extra.
//
// Readability rules: nothing may rely on adding light alone, because half the game is fought on sunlit cobbles and pale
// dungeon stone, so shapes have a dark rim, a saturated body and a small hot core. Crowds: `amt()` scales every particle
// count by how busy the screen is and by whether the hero is part of the event; added light is held under a budget
// (POOL_U.uAdd); blows on the hero add up into one number. A danger zone is drawn above every other ground mark.
// Camera shake and hitstop live in js/vfx-feel.js (tuned with tools/vfx-feel-sim.mjs).
//
//   const FX = createVfx({ scene, camera, G, objOf });   objOf(entityId) -> the entity's Object3D (or undefined)
//   FX.frame(dt)        once per rendered frame, after the entities are synced
//   FX.camPre() / FX.camPost(dt)   around the camera follow: removes / applies the shake offset
//   FX.hitstop(dt)      true while the simulation should hold still for a hit
//   FX.setFeel({ shake, hitstop })   strength multipliers for the settings window (1 = as tuned, 0 = off, up to 1.5);
//                       also exported as setFeel() and reachable as window.__vfx.setFeel / window.__ad.fxFeel
// window.__vfx is the same object (tests and the screenshot tool use manual / advance / stats).
import { NODE_LOOK } from './wild.js';
import * as THREE from 'three';
import { dip, inWater, swimTall } from './swim-view.js';
import { Pool, POOL_U, cR, cG, cB } from './vfx-pool.js';
import { SP, DC, SP_COLS, SP_ROWS, DC_COLS, DC_ROWS, CELLS, DCELLS, paintSprites, paintDecals } from './vfx-atlas.js';
import { ABILITY, BASIC, PET_TURRET, PET_MELEE, MON_MELEE, MON_RANGED, AURA, CC, COL, derive } from './vfx-styles.js';
import { createRibbons, RS } from './vfx-ribbon.js';
import { createSolids } from './vfx-mesh.js';
import { createZones } from './vfx-zones.js';
import { createSkills } from './vfx-skills.js';
import { createFeel, FEEL } from './vfx-feel.js';
import { flightTime } from './projectiles.js';
import { createGroundFx } from './hazards-view.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const rs = a => (Math.random() * 2 - 1) * a;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fr = v => v - Math.floor(v);
const hash = (a, b, c) => fr(Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453);
const NOP = () => {};
for (const k in ABILITY) ABILITY[k].id = k;
for (const k in BASIC) BASIC[k].id = 'basic_' + k;
PET_TURRET.id = 'basic_stocker';

const RARITY_C = { poor: 0x9d9d9d, common: 0xffffff, uncommon: 0x3cff28, rare: 0x2a8cff, epic: 0xb850ff, legendary: 0xff8a1a, masterwork: 0xf0d070 };
const RARITY_T = { poor: 0, common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, masterwork: 4 };
const BEAM_H = [0, 0, 1.9, 3.2, 4.6, 6.4];
const HAZ = 0xff3a12;   // danger zones
let live = null;        // the running instance, for the exported setFeel()
// strength of camera shake and hitstop: setFeel({ shake: 0.5 }) halves the shake, setFeel({ hitstop: 0 }) turns hitstop off
export function setFeel(o) { return live ? live.setFeel(o) : null; }

const CSS = `
#vfx-screen, #vfx-text { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
#vfx-screen { z-index: 2; } #vfx-text { z-index: 4; }
#vfx-screen i { position: absolute; inset: 0; opacity: 0; will-change: opacity; }
#vfx-screen .v-red { background: radial-gradient(ellipse at center, rgba(160,0,0,0) 42%, rgba(170,8,8,.5) 78%, rgba(120,0,0,.92) 100%); }
#vfx-screen .v-green { background: radial-gradient(ellipse at center, rgba(60,255,120,0) 55%, rgba(60,230,110,.38) 100%); }
#vfx-screen .v-gold { background: radial-gradient(ellipse at center, rgba(255,220,120,.16) 0%, rgba(255,200,60,.12) 50%, rgba(255,190,40,.5) 100%); }
#vfx-screen .v-cc { background: radial-gradient(ellipse at center, rgba(120,60,200,0) 38%, rgba(90,40,170,.5) 80%, rgba(40,10,90,.85) 100%); }
#vfx-screen .v-cc.stun { background: radial-gradient(ellipse at center, rgba(255,255,255,0) 40%, rgba(255,240,170,.34) 80%, rgba(255,225,120,.6) 100%); }
#vfx-screen .v-cc.mez { background: radial-gradient(ellipse at center, rgba(255,150,240,0) 36%, rgba(230,120,240,.4) 80%, rgba(170,60,200,.75) 100%); }
#vfx-screen .v-cc.stealth { background: radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(10,6,24,.5) 85%, rgba(6,2,16,.8) 100%); }
.vfx-ft { position: absolute; left: 0; top: 0; white-space: nowrap; will-change: transform, opacity; font: 700 24px/1 "Barlow Condensed", "Arial Narrow", Arial, sans-serif; letter-spacing: .4px;
  color: #fff; -webkit-text-stroke: 4px #170f0a; paint-order: stroke fill; text-shadow: 0 2px 0 #170f0a, 0 3px 6px rgba(0,0,0,.5); }
.vfx-ft.dmg { color: #fff6da; }
.vfx-ft.crit { font-size: 38px; color: #ffd83a; -webkit-text-stroke: 6px #4a1500; text-shadow: 0 3px 0 #4a1500, 0 0 14px rgba(255,150,30,.7); }
.vfx-ft.other { font-size: 17px; color: #cfd4dc; -webkit-text-stroke: 3px #14161a; }
.vfx-ft.tick { font-size: 18px; color: #f0d8ff; -webkit-text-stroke: 3px #1c1024; }
.vfx-ft.hurt { font-size: 25px; color: #ff6450; -webkit-text-stroke: 5px #2a0404; text-shadow: 0 2px 0 #2a0404; }
.vfx-ft.hurt.big { font-size: 34px; color: #ff4a36; }
.vfx-ft.heal { color: #7dff8c; -webkit-text-stroke: 4px #06260c; }
.vfx-ft.heal.small { font-size: 17px; -webkit-text-stroke: 3px #06260c; }
.vfx-ft.xp { font-size: 18px; color: #cfb0ff; -webkit-text-stroke: 3px #1c0f33; }
.vfx-ft.cc { font-size: 19px; letter-spacing: 1.2px; }
.vfx-ft.txt { font-size: 19px; color: #ffcf4a; letter-spacing: 1.2px; -webkit-text-stroke: 4px #2a1a00; }
.vfx-ft.miss { font-size: 18px; color: #dfe5f0; letter-spacing: 1.2px; }
.vfx-ft.proc { font-size: 21px; color: #ffe08a; letter-spacing: 1.4px; -webkit-text-stroke: 5px #6a1230; text-shadow: 0 2px 0 #6a1230; }
.vfx-ft.warn { font-size: 23px; color: #ff8a4a; letter-spacing: 1.6px; -webkit-text-stroke: 5px #2a0a00; text-shadow: 0 2px 0 #2a0a00, 0 0 12px rgba(255,90,20,.6); }
.vfx-ft.level { font-size: 54px; color: #ffe27a; letter-spacing: 3px; -webkit-text-stroke: 7px #5a2c00; text-shadow: 0 3px 0 #5a2c00, 0 0 22px rgba(255,200,60,.9); }
`;

export function createVfx({ scene, camera, G, objOf, quality = null, amount = null, landAt = () => 0 }) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const atlas = paintSprites();
  const PD = new Pool({ cap: 420, imm: 520, map: paintDecals(), cols: DC_COLS, rows: DC_ROWS, cells: DCELLS, order: 4, bias: 0.3, grid: 8 });
  const PS = new Pool({ cap: 3800, imm: 900, map: atlas, cols: SP_COLS, rows: SP_ROWS, cells: CELLS, order: 9, bias: 0.9, grid: 3, onLand: (x, z, i) => { if (PD.n < 230) spot(x, z, PS.s1[i] * 2.4, PS.r0[i], PS.g0[i], PS.b0[i]); } });
  const RB = createRibbons({ order: 8 }), SD = createSolids({ map: atlas, scene }), ZN = createZones({ order: 7 });
  { const flat = PD.immFlat; PD.immFlat = function (cell, x, y, z, a, b, c, d, e, f) { flat.call(this, cell, x, y < 0.1 ? y + dip(x, z) : y, z, a, b, c, d, e, f); }; }      // round somebody in the water a mark lies on it
  scene.add(PD.mesh, ZN.mesh, RB.mesh, PS.mesh);
  const hemi = scene.children.find(o => o.isHemisphereLight), sun = scene.children.find(o => o.isDirectionalLight);
  const lowGfx = () => { const q = quality ? quality() : null; return q === 'low' || q === 'soft' || (!q && sun && !sun.castShadow); };

  // ---------------------------------------------------------------- DOM: floating text + screen vignette
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const screenEl = document.createElement('div'); screenEl.id = 'vfx-screen';
  const textEl = document.createElement('div'); textEl.id = 'vfx-text';
  document.body.append(screenEl, textEl);
  const ov = {};
  for (const k of ['red', 'green', 'gold', 'cc']) { const d = document.createElement('i'); d.className = 'v-' + k; screenEl.appendChild(d); ov[k] = { d, v: 0, shown: 0, cls: '' }; }
  const setOv = (o, v) => { v = clamp(v, 0, 1); if (Math.abs(v - o.shown) > 0.012 || (v === 0 && o.shown !== 0)) { o.shown = v; o.d.style.opacity = v.toFixed(3); } };

  const FT = [];
  for (let i = 0; i < 44; i++) { const d = document.createElement('div'); d.className = 'vfx-ft'; d.style.display = 'none'; textEl.appendChild(d); FT.push({ d, on: false, x: 0, y: 0, z: 0, t: 0, dur: 1, ox: 0, oy: 0, vx: 0, rise: 60, pop: 1.5, hold: 1, rot: 0 }); }
  const _v = new THREE.Vector3(), _box = new THREE.Box3(), _right = new THREE.Vector3(1, 0, 0), _up = new THREE.Vector3(0, 1, 0);
  let lane = 0;
  // text at a world point. kind: css classes; opt: { dur, rise, pop, hold, rot, color }
  function num(text, kind, x, y, z, dur = 0.95, rise = 58, pop = 1.45, hold = 1, color = '') {
    let f = null, old = FT[0];
    for (let i = 0; i < FT.length; i++) { const c = FT[i]; if (!c.on) { f = c; break; } if (c.t / c.dur > old.t / old.dur) old = c; }
    f = f || old;
    f.on = true; f.d.textContent = text; f.d.className = 'vfx-ft ' + kind; f.d.style.color = color; f.d.style.display = '';
    f.tag = 0; f.x = x; f.y = y; f.z = z; f.t = 0; f.dur = dur; f.rise = rise; f.pop = pop; f.hold = hold;
    lane = (lane + 1) % 5;
    f.ox = (lane - 2) * 15 + rs(5); f.oy = -(lane % 2) * 9; f.vx = rs(14); f.rot = pop > 1.7 ? rs(7) : 0;
    stepFloater(f, 0); return f;
  }
  function stepFloater(f, dt) {
    f.t += dt;
    const u = f.t / f.dur;
    if (u >= 1) { f.on = false; f.d.style.display = 'none'; return; }
    _v.set(f.x, f.y + landAt(f.x, f.z), f.z).project(camera); if (!camera.isOrthographicCamera && _v.z >= 1) _v.set(-9, -9, 0);      // behind the eye
    const e = 1 - (1 - u) * (1 - u);
    const sx = (_v.x + 1) * 0.5 * innerWidth + f.ox + f.vx * f.t, sy = (1 - _v.y) * 0.5 * innerHeight + f.oy - f.rise * e;
    const s = f.t < 0.07 ? 0.35 + (f.pop - 0.35) * (f.t / 0.07) : f.t < 0.24 ? f.pop + (f.hold - f.pop) * ((f.t - 0.07) / 0.17) : f.hold;
    f.d.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) translate(-50%,-50%) scale(${s.toFixed(3)}) rotate(${f.rot.toFixed(1)}deg)`;
    f.d.style.opacity = u < 0.68 ? '1' : ((1 - u) / 0.32).toFixed(2);
  }

  // ---------------------------------------------------------------- state
  let world = null, hero = null, now = 0, worldAge = 0, seenT = -1, queued = 0, frameNo = 0;
  const feel = createFeel({ calm });            // camera shake and hitstop (js/vfx-feel.js; tuned with tools/vfx-feel-sim.mjs)
  const shakeOff = new THREE.Vector3();
  let lastChar = null, lastLevel = 0, heroDied = false, lastReport = null, lastMove = null, stepT = 0, nodeTick = 0, lootFrame = 0;
  const recs = new Map();                       // entity id -> per-entity view state
  // Key by effect instance so two incoming projectiles cannot reveal each other's debuffs.
  const arrivals = new WeakMap();
  const visibleEffect = effect => effect && effect.until > world.t && !(arrivals.get(effect) > now);
  const lootRec = new WeakMap(), lootLive = [], nodeRec = new WeakMap(), chestRec = new WeakMap(), origMat = new WeakMap();
  const Q = []; for (let i = 0; i < 160; i++) Q.push({ on: false, at: 0, ev: null });          // deferred events (projectile travel)
  const U = []; for (let i = 0; i < 32; i++) U.push({ src: -1, t: -1, w: -99, ab: '', d: 0 }); let uN = 0;   // abilities used this step
  const W = []; for (let i = 0; i < 48; i++) W.push({ src: -1, w: -99, ab: '' }); let wN = 0;   // and the latest uses of all, noted before the step's events are played (a slow's look comes from the skill that made it)
  const PR = []; for (let i = 0; i < 48; i++) PR.push({ on: false, t: 0, dur: 0, st: null, big: 1, tid: -1, x0: 0, y0: 0, z0: 0, tx: 0, ty: 0, tz: 0, x: 0, y: 0, z: 0, arc: 0, rot: 0, em: 0, side: 0, homing: false, hist: new Float32Array(36), hn: 0, seed: 0, dt: 0 });
  for (const p of PR) {
    p.tail = (st, w, c, c2, add = 0, taper = 1, max = 11) => { const n = p.hn, H = p.hist, k = Math.max(0, n - max); if (n < 1) return; H[n * 3] = p.x; H[n * 3 + 1] = p.y; H[n * 3 + 2] = p.z; RB.trail(k ? H.subarray(k * 3) : H, n + 1 - k, w, st, c, c2, 1, 1, add, taper, p.seed); };   // the ribbon behind it
    p.tick = rate => Math.random() < rate * p.dt * qk;
  }

  const ent = id => { if (id == null || !world) return null; const a = world.ents; for (let i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; };
  const recOf = id => recs.get(id);
  const mine = e => !!e && !!hero && (e === hero || (e.isPet && e.ownerId === hero.id));
  const humanoid = e => !e.model || /^(hero|customer|staff)_/.test(e.model);
  const tall = e => { if (e.swimming) return swimTall(objOf(e.id), tall0(e)); return tall0(e); };
  const tall0 = e => { const R = recs.get(e.id); if (R && R.h > 0) return R.h; return e.grubb ? 4.2 : e.boss ? 3.6 : (humanoid(e) ? 1.85 : 1.1) * clamp(e.scale || 1, 0.5, 3); };
  const liftOf = e => objOf(e.id)?.userData.char?.lift || 0;       // in the middle of a jump: effects go up with the body
  const chestY = e => tall(e) * 0.56 + liftOf(e);
  const headY = e => tall(e) + 0.3 + liftOf(e);
  const bodyR = e => { const R = recs.get(e.id); if (R && R.r > 0) return R.r; return e.grubb ? 2.2 : e.boss ? 1.6 : (humanoid(e) ? 0.5 : 0.6) * clamp(e.scale || 1, 0.6, 3); };
  const nearHero = (x, z, r = 46) => { if (!hero) return false; const dx = x - hero.x, dz = z - hero.z; return dx * dx + dz * dz < r * r; };
  const findAb = (e, id) => { const a = e && e.abilities; if (a) for (let i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; };
  const styleOf = (id, ab) => ABILITY[id] || derive(ab);
  const lite = (c, k = 0.32) => ((c >> 16 & 255) + (255 - (c >> 16 & 255)) * k) << 16 | ((c >> 8 & 255) + (255 - (c >> 8 & 255)) * k) << 8 | ((c & 255) + (255 - (c & 255)) * k) | 0;   // c mixed toward white
  const dim = (c, k = 0.25) => ((c >> 16 & 255) * k) << 16 | ((c >> 8 & 255) * k) << 8 | ((c & 255) * k) | 0;   // c toward black
  const tintC = new Map();
  const cssInt = s => { let v = tintC.get(s); if (v === undefined) { v = new THREE.Color(s).getHex(); tintC.set(s, v); } return v; };

  const nearK = (x, z) => (x == null || !hero ? 1 : clamp(1 - (Math.hypot(x - hero.x, z - hero.z) - 8) / 22, 0, 1));   // shake falls off with distance from the hero
  function shake(v, x, z) { feel.addTrauma(v * nearK(x, z)); }
  function defer(ev, d) { for (let i = 0; i < Q.length; i++) if (!Q[i].on) { Q[i].on = true; Q[i].at = now + d; Q[i].ev = ev; return; } onEvent(ev, true); }
  function noteUse(src, t, ab, d) { const u = U[uN]; uN = (uN + 1) % U.length; u.src = src; u.t = t; u.w = world.t; u.ab = ab; u.d = d; }
  function useDelay(src, t, ab) { for (let i = 0; i < U.length; i++) { const u = U[i]; if (u.src === src && u.t === t && (ab == null || u.ab === ab)) return u.d; } return -1; }

  // ---------------------------------------------------------------- how much to draw
  // qk: quality, reduced motion and how full the screen already is; rel: 1 when the hero is part of the event, less if not
  let qk = 1, rel = 1, tickK = 1;
  const amt = n => Math.max(1, Math.round(n * qk * rel));

  // ---------------------------------------------------------------- primitives
  const spr = (cell, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a, add) => PS.spawn(cell, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a, add);
  const dec = (cell, x, z, life, d0, d1, c0, c1, a, add) => { const i = PD.spawn(cell, x, 0.06 + dip(x, z), z, 0, 0, 0, life, d0, d1, c0, c1, a, add); PD.mode[i] = 2; return i; };
  // a droplet's mark where it lands
  function spot(x, z, d, r, g, b) { const i = dec(Math.random() < 0.5 ? DC.splat : DC.splatB, x, z, rnd(1.6, 3), d * 0.5, d, 0, 0, 0.9, 0); PD.r0[i] = PD.r1[i] = r * 0.8; PD.g0[i] = PD.g1[i] = g * 0.8; PD.b0[i] = PD.b1[i] = b * 0.8; PD.rot[i] = rnd(TAU); PD.grow[i] = 9; PD.fin[i] = 0; PD.fout[i] = 0.4; }
  const stain = (cell, x, z, d, c, life = 3, rot = rnd(TAU), a = 0.95) => { const i = dec(cell, x, z, life, d * 0.45, d, c, c, a, 0); PD.rot[i] = rot; PD.grow[i] = 9; PD.fin[i] = 0; PD.fout[i] = 0.45; return i; };
  // a burst of light. Below add 1 it is drawn with SP.glowK (ink at its edge, a body that covers what is behind
  // it), so it reads on sunlit cobbles as well as in a dungeon; add 1 is pure light.
  function flash(x, y, z, size, c, life = 0.16, a = 0.85, add = 0.55) { const i = spr(add >= 1 ? SP.glow : SP.glowK, x, y, z, 0, 0, 0, life, size * 0.45, size, c, c, a * (calm ? 0.5 : 1), add); PS.grow[i] = 3; PS.fin[i] = 0; PS.fout[i] = 1; return i; }
  // an impact mark: a torn star that pops and is gone (SP.burst), or thrown wedges (SP.pow)
  function burst(x, y, z, size, c, life = 0.17, cell = SP.burst, add = 0.1) { const i = spr(cell, x, y, z, 0, 0, 0, life * 1.15, size * 0.5, size * (cell === SP.burst ? 1.25 : 1), cell === SP.pow ? lite(c, 0.4) : c, c, 1, add); PS.rot[i] = rnd(TAU); PS.grow[i] = 4; PS.fin[i] = 0; PS.fout[i] = 0.5; PS.hot[i] = 1.35; return i; }
  function flare(x, y, z, size, c, life = 0.24) { const i = spr(SP.flare, x, y, z, 0, 0, 0, life, size * 0.35, size, 0xffffff, c, calm ? 0.6 : 1, 1); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(2.5); PS.grow[i] = 3; PS.fin[i] = 0; PS.fout[i] = 0.9; return i; }
  function ringB(x, y, z, d0, d1, c, life = 0.3, a = 0.8, cell = SP.ringK) { const i = spr(cell, x, y, z, 0, 0, 0, life, d0, d1, c, c, a, cell === SP.ringK ? 0.25 : 0.6); PS.grow[i] = 2.5; PS.fin[i] = 0; PS.fout[i] = 0.8; return i; }
  function ringG(x, z, d0, d1, c, life = 0.42, a = 0.8, cell = DC.shock, add = 0.3) { const i = dec(cell, x, z, life, d0, d1, c, c, a, add); PD.grow[i] = 2.5; PD.fin[i] = 0; PD.fout[i] = 0.7; if (cell === DC.shock || cell === DC.dust) PD.rot[i] = rnd(TAU); return i; }
  // streak sparks that skip on the ground; (dx, dz) pushes the cone away from the attacker
  function sparks(x, y, z, n, c0, c1, speed, size = 0.11, life = 0.36, dx = 0, dz = 0, grav = -14) {
    n = amt(n);
    for (let k = 0; k < n; k++) {
      const a = rnd(TAU), up = rnd(-0.2, 1), sp = speed * rnd(0.35, 1);
      const i = spr(SP.spark, x, y, z, (Math.cos(a) * 0.8 + dx) * sp, up * sp * 0.85, (Math.sin(a) * 0.8 + dz) * sp, life * rnd(0.6, 1.15), size * 1.6, size * 0.5, c0, c1, 1, 0.4);
      PS.mode[i] = 1; PS.str[i] = 0.034; PS.grav[i] = grav; PS.drag[i] = 2.4; PS.fin[i] = 0; PS.fout[i] = 0.5; PS.bnc[i] = 1;
    }
  }
  // lumps of smoke or dust: lit by the scene, they swell, slow down and tear apart
  function puffs(x, y, z, n, c, size, life, spread = 0.6, up = 0.6, a = 0.9, delay = 0) {
    if (c === COL.dust && inWater(x, z)) return;      // no dust off the water
    n = amt(n); const c1 = dim(c, 0.72);
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), d = rnd(spread), cs = Math.cos(an), sn = Math.sin(an);
      const i = spr(k & 1 ? SP.smoke : SP.smokeB, x + cs * d, y + rnd(0.3), z + sn * d, cs * spread * rnd(0.8, 2.2), up * rnd(0.5, 1.5), sn * spread * rnd(0.8, 2.2), life * rnd(0.8, 1.35), size * 0.4, size * rnd(1, 1.45), c, c1, Math.min(1, a * 1.35), 0);
      PS.rot[i] = rnd(TAU); PS.vr[i] = rs(1.2); PS.drag[i] = 2.6; PS.grow[i] = 2.4; PS.fin[i] = 0.06; PS.fout[i] = 0.75; PS.age[i] = -delay;
    }
  }
  const dust = (x, z, n = 4, size = 1.1) => puffs(x, 0.12, z, n, COL.dust, size, 0.55, 0.7, 0.5, 0.75);
  const SOLID = { [SP.shard]: 'shard', [SP.coin]: 'coin', [SP.crate]: 'box', [SP.can]: 'can' };
  // things that fly out, bounce and settle. Hard things are real solids, wet things are drops that leave a mark
  function debris(x, y, z, n, cell, c, speed, size, life = 0.9, add = 0, delay = 0, c1 = c) {
    n = amt(n); const sh = SOLID[cell], wetC = cell === SP.drop || cell === SP.goo;
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), sp = speed * rnd(0.3, 1), vy = rnd(2.6, 6.2) * (0.5 + speed * 0.12), s = size * rnd(0.6, 1.15);
      if (sh) { SD.throw(sh, sh === 'box' ? SP.crateface : sh === 'can' ? SP.canlabel : SP.white, x, y, z, Math.cos(an) * sp, vy, Math.sin(an) * sp, sh === 'shard' ? s * 1.5 : s, sh === 'can' || sh === 'box' ? 0xffffff : c, life * rnd(1, 1.6), { delay, spin: 13 }); continue; }
      const i = spr(cell, x, y, z, Math.cos(an) * sp, vy, Math.sin(an) * sp, life * rnd(0.7, 1) * (wetC ? 1.5 : 1), s, size * 0.55, c, c1, 1, wetC ? 0 : add);
      PS.rot[i] = wetC ? 0 : rnd(TAU); PS.vr[i] = wetC ? 0 : rs(13); PS.grav[i] = -19; PS.bnc[i] = wetC ? 2 : 1; PS.drag[i] = 0.4; PS.fin[i] = 0; PS.fout[i] = 0.3; PS.age[i] = -delay; if (cell === SP.drop) { PS.mode[i] = 1; PS.str[i] = 0.026; }
    }
  }
  // sheets, tags and leaves that tumble, flutter down and lie on the ground
  function card(cell, x, y, z, n, spread, up, size, life = 1.4, o = {}) { n = amt(n); for (let k = 0; k < n; k++) { const an = rnd(TAU), sp = spread * rnd(0.4, 1), s = size * rnd(0.8, 1.15); SD.throw('card', cell, x, y, z, Math.cos(an) * sp, up * rnd(0.5, 1.1), Math.sin(an) * sp, s, o.c == null ? 0xffffff : o.c, life * rnd(0.8, 1.2), { flat: 1, spin: o.spin || 7, grav: o.grav, drag: o.drag, sy: o.sy ? s * o.sy : s }); } }
  function flutter(x, y, z, n, cell, c, spread, size, life = 1.2) { card(cell, x, y, z, n, spread, 4, size * 1.25, life * 1.2, { c: cell === SP.paper ? 0xffffff : c }); }
  const chunks = (x, y, z, n, c, speed, size, dx = 0, dz = 0) => { n = amt(n); for (let k = 0; k < n; k++) SD.throw('chunk', SP.white, x, y, z, dx * speed * 0.7 + rs(speed), rnd(0.4, 1) * speed, dz * speed * 0.7 + rs(speed), size * rnd(0.7, 1.3), c, rnd(0.9, 1.4)); };
  // juice, ink, oil: a fan of drops thrown along (dx, dz)
  function spray(x, y, z, dx, dz, n, c, speed, size) {
    n = amt(n); for (let k = 0; k < n; k++) { const sp = speed * rnd(0.4, 1), i = spr(SP.drop, x, y, z, (dx + rs(0.75)) * sp, rnd(0.4, 1.1) * speed * 0.7, (dz + rs(0.75)) * sp, 1.2, size * rnd(0.7, 1.4), size, c, c, 1, 0); PS.mode[i] = 1; PS.str[i] = 0.028; PS.grav[i] = -17; PS.bnc[i] = 2; PS.fin[i] = 0; PS.fout[i] = 0.15; PS.hot[i] = 1.1; }
  }
  function splash(x, y, z, size, c, life = 0.36) { const i = spr(SP.splash, x, y, z, 0, 0, 0, life, size * 0.45, size * 1.15, c, c, 1, 0); PS.rot[i] = rnd(TAU); PS.grow[i] = 5; PS.fin[i] = 0; PS.fout[i] = 0.6; PS.hot[i] = 1.1; return i; }
  // motes that rise around a point (id >= 0: they ride along with that fighter)
  function rise(x, z, n, cell, c, radius, y0, y1, size, life, id = -1, add = 1, speed = 1.6) {
    n = amt(n); if (add > 0.7) add = 0.6;
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), d = radius * rnd(0.35, 1);
      const i = spr(cell, x + Math.cos(an) * d, rnd(y0, y1), z + Math.sin(an) * d, 0, speed * rnd(0.6, 1.4), 0, life * rnd(0.7, 1.1), size * rnd(0.7, 1.2), size * 0.3, c, c, 1, add);
      PS.fol[i] = id; PS.age[i] = -rnd(0.25); PS.fin[i] = 0.2; PS.fout[i] = 0.5; PS.drag[i] = 0.8;
    }
  }
  function iconPop(cell, x, y, z, c, size, life = 0.9, add = 0, id = -1) { const i = spr(cell, x, y, z, 0, 0.55, 0, life, size * 0.2, size, c, c, 1, add * 0.3); PS.grow[i] = 6; PS.fin[i] = 0; PS.fout[i] = 0.25; PS.drag[i] = 1; PS.fol[i] = id; return i; }
  // a static stretched sprite between two points (beams, speed lines)
  function line(cell, x0, y0, z0, x1, y1, z1, width, c, life, a = 1, add = 1) {
    const i = spr(cell, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, life, width, width * 0.5, c, c, a, add);
    PS.mode[i] = 3; PS.ax[i] = (x1 - x0) / 2; PS.ay[i] = (y1 - y0) / 2; PS.az[i] = (z1 - z0) / 2; PS.fin[i] = 0; PS.fout[i] = 0.7;
    return i;
  }
  const beamTo = (x0, y0, z0, x1, y1, z1, c, w = 0.14, life = 0.28, out = 0.06) => RB.path({ x0, z0, x1, z1, y0, y1, st: RS.energy, c, c2: lite(c, 0.8), w, life, out, add: 0.35, fade: 0.6 });
  // light thrown on the ground and on whoever stands close, for a moment
  function lamp(x, y, z, c, k = 1) {
    if (rel < 0.9 && qk < 0.8) return; const i = dec(DC.disc, x, z, 0.34, 4.5 * k + 1.5, 6 * k + 2, c, c, (calm ? 0.2 : 0.42) * k, 1); PD.fin[i] = 0; PD.fout[i] = 0.95; let n = 0;
    for (const e of world.ents) { const dx = e.x - x, dz = e.z - z, d2 = dx * dx + dz * dz; if (d2 < 9 && e.alive && n++ < 8) react(e, 0.3 * k * (1 - Math.sqrt(d2) / 3.4), c); }
  }
  // a thin ring on an effect's true radius, for the effects that have one (never mistaken for a danger zone)
  const MK = []; for (let i = 0; i < 12; i++) MK.push({ on: false });
  function mark(x, z, r, c, life = 0.5) { let m = MK[0]; for (const q of MK) { if (!q.on) { m = q; break; } if (q.t > m.t) m = q; } m.on = true; m.t = 0; m.x = x; m.z = z; m.r = r; m.c = c; m.life = life; }
  const after = (d, fn) => { if (d <= 0) fn(); else defer({ type: 'fn', fn, rel }, d); };

  // ---------------------------------------------------------------- hit reaction on the model
  function react(e, amt, c, kx = 0, kz = 0, sq = 0) {
    const R = recs.get(e.id); if (!R) return;
    if (amt > R.fl) { R.fl = amt; R.fr = cR(c); R.fg = cG(c); R.fb = cB(c); }
    if (kx || kz) { R.kx += kx; R.kz += kz; const l = Math.hypot(R.kx, R.kz); if (l > 0.55) { R.kx *= 0.55 / l; R.kz *= 0.55 / l; } }
    if (sq > 0 && (R.sqT >= R.sqD || sq > R.sqA)) { R.sqT = 0; R.sqA = sq; }
  }
  function gather(R, o) {
    const list = R.mats || (R.mats = []); list.length = 0;
    // chars.js already gives each hero its own materials (and keeps references to them): flash those in place.
    // Everything else shares materials between instances, so the first flash takes a private copy, keeping the
    // shader hooks (the rim light) and their program cache key so nothing recompiles.
    const mineAlready = !!o.userData.char && /^hero_/.test(o.userData.model || '');
    const one = mat => {
      if (!mat || mat.userData.noFlash) return mat;
      let q = origMat.get(mat);
      if (!q) {
        let own = mat;
        if (!mineAlready) { own = mat.clone(); own.onBeforeCompile = mat.onBeforeCompile; own.customProgramCacheKey = mat.customProgramCacheKey; }
        q = { m: own, e: own.emissive ? own.emissive.clone() : null, ei: own.emissiveIntensity ?? 1, c: !own.emissive && own.color && !own.transparent ? own.color.clone() : null };
        origMat.set(own, q); mat = own;
      }
      if (q.e || q.c) list.push(q);
      return mat;
    };
    o.traverse(m => { if (!m.isMesh || !m.material || m.userData.noFlash) return; m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
  }
  function light(R, r, g, b) {
    const L = R.mats; if (!L) return;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      if (q.e) { const ei = q.m.emissiveIntensity; if (ei > 0.001 && q.ei > 0.001) q.m.emissive.setRGB(q.e.r + r / ei, q.e.g + g / ei, q.e.b + b / ei); else { q.m.emissive.setRGB(r, g, b); q.m.emissiveIntensity = r + g + b > 0 ? 1 : q.ei; } }
      else if (q.c) q.m.color.setRGB(q.c.r + r, q.c.g + g, q.c.b + b);
    }
  }
  function applyObj(R, e, dt) {
    const fading = e.kind === 'monster' && !e.alive && e.diedAt != null && world.t - e.diedAt > 2.1;
    const tint = R.tr + R.tg + R.tb;
    if (!(R.fl > 0.004 || tint > 0.004 || R.lit || R.sqT < R.sqD || R.kx !== 0 || R.kz !== 0 || R.off || fading || R.h === 0)) return;
    let o = R.obj;
    if (!o || !o.parent) { o = R.obj = objOf(e.id) || null; R.sig = -1; R.mats = null; }
    if (!o) return;
    const holder = o.children[0], sig = holder ? holder.children.length : 0;
    const body = o.userData.char;
    if (R.h === 0 && sig > 0 && e.alive && body) {      // a character: its own height gives its girth. A box round it would take in its weapon, its siege gear and what is hidden, and its rings grew to 14 m
      R.h = body.height(); R.r = clamp(R.h * 0.27, 0.4, 3.6);
    } else if (R.h === 0 && sig > 0 && e.alive) {      // measure the loaded model once: effects sit at its real chest and head
      o.updateMatrixWorld(); _box.setFromObject(o);      // (its bones are not kept up while it is out of the picture: js/cull.js)
      const h = _box.max.y - _box.min.y;
      if (h > 0.15 && h < 40) { R.h = h; R.r = clamp(Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z) * 0.42, 0.4, 3.6); } else R.h = -1;
    }
    if (R.fl > 0.004 || tint > 0.004 || R.lit) {
      if (sig !== R.sig || !R.mats) { R.sig = sig; gather(R, o); }
      const f = R.fl;
      light(R, R.tr + R.fr * f, R.tg + R.fg * f, R.tb + R.fb * f);
      R.lit = f > 0.004 || tint > 0.004;
      R.fl = f > 0.004 ? Math.max(0, f * Math.max(0, 1 - dt * 15) - dt * 0.5) : 0;      // never below nothing, or the model stays dark after it
    }
    if (R.sqT < R.sqD) {
      const u = R.sqT / R.sqD, k = R.sqA * (1 - u) * Math.cos(u * 10);
      o.scale.y *= 1 - k; o.scale.x *= 1 + k * 0.55; o.scale.z *= 1 + k * 0.55;
      R.sqT += dt;
    }
    if (fading) { const u = clamp((world.t - e.diedAt - 2.1) / 0.85, 0, 1); o.scale.multiplyScalar(Math.max(0.001, 1 - u * u)); }
    if (holder && (R.kx !== 0 || R.kz !== 0 || R.off)) {
      const ry = o.rotation.y, cs = Math.cos(ry), sn = Math.sin(ry), inv = 1 / (o.scale.x || 1);
      holder.position.x = (R.kx * cs - R.kz * sn) * inv; holder.position.z = (R.kx * sn + R.kz * cs) * inv;
      const k = Math.max(0, 1 - dt * 13); R.kx *= k; R.kz *= k;
      R.off = true;
      if (Math.abs(R.kx) + Math.abs(R.kz) < 0.004) { R.kx = 0; R.kz = 0; holder.position.x = 0; holder.position.z = 0; R.off = false; }
    }
  }

  // ---------------------------------------------------------------- effect routines (monsters, pets and anything without its own look)
  const K = { PS, PD, RB, SD, spr, dec, flash, burst, flare, ringB, ringG, sparks, puffs, debris, rise, iconPop, stain, spray, splash, card, chunks, pop: iconPop, dust, after, mark, react, shake, amt, tall, chestY, headY, bodyR, ent, lamp, now: () => now, right: () => _right, rec: id => recs.get(id), zone: (x, z, r, p, c) => ZN.circle(x, z, r, p, c, 0.9, 0.12, now) };
  const SK = createSkills(K), ground = createGroundFx(K, { scene, G, SP, DC });   // what the dungeon floors do (js/hazards-view.js)
  const UC = {};   // the "use" context handed to a skill's look (reused)
  function useCtx(src, tgt, ab, st) {
    const u = UC; u.src = src; u.tgt = tgt && tgt !== src ? tgt : null; u.ab = ab; u.st = st; u.x = src.x; u.z = src.z; u.y = chestY(src); u.R = recs.get(src.id); u.T = u.tgt ? recs.get(tgt.id) : null;
    u.f = src.face || 0; u.dx = Math.sin(u.f); u.dz = Math.cos(u.f); u.dist = 0; u.tx = src.x; u.ty = u.y; u.tz = src.z; u.flip = u.R ? (u.R.swing = -(u.R.swing || 1)) : 1;
    if (u.tgt) { const d = u.dist = Math.hypot(tgt.x - src.x, tgt.z - src.z) || 1; u.dx = (tgt.x - src.x) / d; u.dz = (tgt.z - src.z) / d; u.f = Math.atan2(u.dx, u.dz); const b = Math.min(bodyR(tgt) * 0.6, d * 0.4); u.tx = tgt.x - u.dx * b; u.tz = tgt.z - u.dz * b; u.ty = Math.min(chestY(tgt), u.y * 1.7); }
    return Object.assign({}, u);
  }
  let meT = -9;
  function clawFx(x, y, z, c, size) {
    if (now - meT < 0.22) size *= 0.75;
    const i = spr(SP.claw, x, y, z, 0, 0, 0, 0.3, size * 0.8, size * 1.25, c, c, 1, 0.1); PS.rot[i] = rs(0.7); PS.grow[i] = 5; PS.fin[i] = 0; PS.fout[i] = 0.55; PS.hot[i] = 1.5; if (now - meT > 0.1) burst(x, y, z, size * 0.5, c, 0.12);
  }
  function bluntFx(x, y, z, c, c2, big) { burst(x, y, z, 1.4 * big, c, 0.18); burst(x, y, z, 1.9 * big, c2, 0.2, SP.pow, 0.1); ringB(x, y, z, 0.3, 1.9 * big, c, 0.24, 0.8); }
  function meleeFx(src, tgt, st, big) {
    const u = useCtx(src, tgt, null, st), bs = st.id && st.id.startsWith('basic_') ? SK.basic[st.id.slice(6)] : null;
    if (bs) { bs(u); return; }
    const b = big * (st.big || 1), y = st.low ? u.ty * 0.45 : u.ty;
    switch (st.k) {
      case 'stab': SK.cut(u.tx, y, u.tz, 1.5 * b, 0.8, st.c); SK.cut(u.tx, y, u.tz, 1.5 * b, -0.8, st.c, 0.05); burst(u.tx, y, u.tz, b, st.c, 0.15); break;
      case 'claw': clawFx(u.tx, y, u.tz, st.c, clamp(tall(src) * 0.8, 0.7, 2.6) * b); break;
      case 'blunt': bluntFx(u.tx, y, u.tz, st.c, st.c2 || 0xffffff, b); break;
      default: SK.swing(u, { a0: -1.3 * u.flip, a1: 1 * u.flip, roll: 0.3 * u.flip, w: 0.9 * b, c: st.c, st: RS.smear }); SK.cut(u.tx, y, u.tz, 1.4 * b, u.flip, st.c);
    }
    if (st.blood) spray(u.tx, y, u.tz, u.dx, u.dz, 5, 0xc81e34, 4, 0.15);
    if (st.goo) { spray(u.tx, y, u.tz, u.dx, u.dz, 5, st.c, 3.5, 0.18); stain(DC.splat, tgt.x, tgt.z, 1.5, st.c, 2.4); }
    if (st.coin) debris(tgt.x, y, tgt.z, 4, SP.coin, COL.gold, 3, 0.24, 0.8);
    if (st.shake) shake(st.shake * 0.6, tgt.x, tgt.z);
  }
  function tetherFx(src, tgt, st) {
    RB.path({ A: src, B: tgt, y0: chestY(src), y1: chestY(tgt) * 0.7, st: st.cell === SP.chain ? RS.chain : RS.rope, c: st.c, c2: 0xffffff, w: (st.w || 0.16) * 0.7, out: 0.1, sag: 0.2, wave: 0.4, life: 0.6 });
    burst(tgt.x, chestY(tgt) * 0.7, tgt.z, 1.2, st.c, 0.16); sparks(tgt.x, chestY(tgt) * 0.7, tgt.z, 5, 0xffffff, st.c, 4, 0.09, 0.3);
  }
  function buffFx(e, st, big = 1) {
    const x = e.x, z = e.z, r = bodyR(e), h = tall(e);
    ringG(x, z, r * 1.5, r * 5 * big, st.c, 0.5, 0.85); RB.arc({ e, f: rnd(TAU), y: 0.2, r0: r * 1.1, r1: r * 1.7, a0: 0, a1: 9, c: st.c, c2: lite(st.c, 0.8), st: RS.smear, life: 0.7, sw: 0.6, rise: h * 0.8 });
    rise(x, z, 6, SP.sparkle, st.c, r * 1.5, 0.1, h * 0.6, 0.34, 0.8, e.id, 1, 2.4);
    if (st.icon != null) iconPop(st.icon, x, headY(e) + 0.5, z, st.c, 0.95, 1, 0, e.id);
    react(e, 0.32, st.c, 0, 0, 0.1);
    if (st.rage) { for (let k = 0, n = amt(9); k < n; k++) { const a = rnd(TAU), i = spr(k & 1 ? SP.fire1 : SP.fire3, x + Math.cos(a) * r, 0.5, z + Math.sin(a) * r, 0, rnd(1.5, 3), 0, rnd(0.4, 0.7), 0.6, 1.3, 0xff9428, 0xb81806, 1, 0.12); PS.fol[i] = e.id; PS.fout[i] = 0.7; } shake(0.1, x, z); }
  }
  // healing without a look of its own: a column of green light and crosses
  function healFx(e, c, frac, big, own) {
    const x = e.x, z = e.z, r = bodyR(e), h = tall(e), n = amt(clamp(3 + Math.round(frac * 14), 3, 9));
    for (let k = 0; k < n; k++) { const a = rnd(TAU), d = r * rnd(0.4, 1.2), i = spr(SP.plus, x + Math.cos(a) * d, rnd(0.3, h * 0.7), z + Math.sin(a) * d, 0, rnd(1.4, 2.6), 0, rnd(0.7, 1), 0.4, 0.2, 0xffffff, c, 1, 0.05); PS.fol[i] = e.id; PS.age[i] = -rnd(0.2); PS.fin[i] = 0.15; PS.fout[i] = 0.4; PS.drag[i] = 0.8; }
    ringG(x, z, r * 1.2, r * 4.6 * big, c, 0.5, 0.8);
    if (!own) SD.shell('wall', { e, y: 0, r0: r * 0.7, r1: r * 1.5, h0: 0.4, h1: h * 1.3, c, a: 0.7, life: 0.6, add: 0.45 });
    react(e, 0.28, c, 0, 0, 0.06);
  }
  function resFx(x, z, e) {   // clocked back in: a warm column, feathers, the seal on the floor
    const c = 0xffdc80;
    SD.shell('wall', { x, z, y: 0, r0: 0.5, r1: 1.5, h0: 9, h1: 7, c, a: 0.8, life: 1.3, add: 0.25 }); SD.shell('wall', { x, z, y: 0, r0: 0.2, r1: 0.6, h0: 9, h1: 8, c: 0xfff4d0, a: 0.4, life: 0.7, add: 0.5 });
    ringG(x, z, 1, 7, c, 0.8, 0.9); const k = dec(DC.rune, x, z, 1.8, 2, 4.4, c, c, 1, 0.3); PD.vr[k] = 1.6; PD.grow[k] = 4; PD.fout[k] = 0.4;
    burst(x, 1.2, z, 2.2, c, 0.2); for (let n = 0; n < amt(14); n++) SD.throw('card', SP.feather, x + rs(1.5), rnd(2.5, 5.5), z + rs(1.5), rs(0.6), -0.4, rs(0.6), 0.5, 0xffffff, rnd(1.6, 2.6), { flat: 1, grav: -2.4, spin: 3 });
    rise(x, z, 16, SP.sparkle, c, 1.4, 0.1, 1.2, 0.36, 1.2, e ? e.id : -1, 1, 3); if (e) react(e, 0.9, c, 0, 0, 0.14);
  }
  const CONF = [0xffd23a, 0xff5a7a, 0x5ad0ff, 0x9a5aff, 0x7ae85a];
  const confetti = (x, y, z, n, up = 7, spread = 4.5) => { n = Math.round(n * (calm ? 0.5 : 1)); for (let k = 0; k < n; k++) { const a = rnd(TAU), s = rnd(0.12, 0.2); SD.throw('card', SP.confetti, x, y, z, Math.cos(a) * rnd(spread), rnd(0.55, 1) * up, Math.sin(a) * rnd(spread), s, CONF[k % 5], rnd(1.3, 2.4), { flat: 1, grav: -7.5, drag: 1.7, spin: 15 }); } };
  function levelUpFx(e = hero) {      // somebody else's: the same, without the shake and the gold on your screen
    const mine = e === hero, x = e.x, z = e.z, h = tall(e), c = 0xffc428;
    SD.shell('wall', { e, y: 0, r0: 0.7, r1: 1.7, h0: 2, h1: 8.5, c, a: 0.8, life: 1.7, add: 0.2 });
    for (let k = 0; k < 2; k++) RB.arc({ e, f: k * Math.PI, y: 0.1, r0: 1, r1: 1.8, a0: 0, a1: 16, c, c2: 0xffffff, st: RS.smear, life: 1.4, sw: 0.75, rise: 3.6 });
    ringG(x, z, 1, 9, c, 0.7, 0.95); let j = ringG(x, z, 1, 12, 0xfff2c0, 0.9, 0.6); PD.age[j] = -0.15; j = dec(DC.rune, x, z, 2, 1, 6, c, c, 1, 0.25); PD.vr[j] = 1.6; PD.grow[j] = 5; PD.fout[j] = 0.4; PD.fol[j] = e.id;
    burst(x, h + 0.4, z, 3, c, 0.24); confetti(x, h, z, mine ? 46 : 18, 10, 5.5);
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12, i = spr(SP.star, x, h * 0.8, z, Math.cos(a) * 5, rnd(4, 7), Math.sin(a) * 5, rnd(0.9, 1.3), 0.6, 0.25, 0xfff6c8, c, 1, 0.1); PS.grav[i] = -11; PS.vr[i] = rs(9); PS.drag[i] = 0.8; PS.fin[i] = 0; PS.fout[i] = 0.4; }
    num('LEVEL UP', 'level', x, h + 1.7, z, mine ? 2.3 : 1.5, 40, 1.6, 1);
    rise(x, z, mine ? 22 : 10, SP.sparkle, 0xfff0a8, 1.6, 0.1, 1.5, 0.4, 1.5, e.id, 1, 3.4); if (mine) { ov.gold.v = 1; shake(0.22); } react(e, 0.9, c, 0, 0, 0.16);
  }
  // paperwork filed: a gold seal, thrown receipts; `kind`: quest | accept | chapter | craft | master | learn
  function moment(kind) {
    const e = hero; if (!e || worldAge < 0.6) return; const x = e.x, z = e.z, h = headY(e), id = e.id;
    if (kind === 'accept') { const i = iconPop(SP.paper, x, h + 0.7, z, 0xffffff, 1.1, 1, 0, id); PS.rot[i] = 0; ringG(x, z, 0.8, 3.4, 0xffd870, 0.4, 0.8); rise(x, z, 6, SP.sparkle, 0xffe090, 0.9, 0.2, 1.6, 0.3, 0.8, id); return; }
    if (kind === 'learn') { iconPop(SP.star, x, h + 0.7, z, 0xffe070, 1.2, 1, 0, id); ringG(x, z, 0.8, 4, 0x9ae0ff, 0.45, 0.85); rise(x, z, 10, SP.sparkle, 0x9ae0ff, 1, 0.2, 1.6, 0.32, 0.9, id); return; }
    if (kind === 'craft' || kind === 'master') { const m = kind === 'master', c = m ? 0xffc83a : 0xffa050; burst(x, 1.2, z, m ? 3.2 : 2.2, c, 0.22); sparks(x, 1.2, z, m ? 26 : 14, 0xffffff, c, 8, 0.11, 0.6); iconPop(SP.gear, x, h + 0.7, z, c, m ? 1.6 : 1.1, 1.1, 0, id); ringG(x, z, 0.8, m ? 7 : 4.4, c, 0.5, 0.9); puffs(x, 0.8, z, 4, 0xe8dcc8, 1.1, 0.6); if (m) { confetti(x, h, z, 26); ov.gold.v = Math.max(ov.gold.v, 0.7); } return; }
    const big = kind === 'chapter' ? 1.4 : 1, c = 0xffc83a, i = spr(SP.star, x, h + 0.9, z, 0, 0, 0, 1.4, 0.4, 1.7 * big, 0xfff4c0, c, 1, 0); PS.grow[i] = 9; PS.fin[i] = 0; PS.fout[i] = 0.2; PS.fol[i] = id;
    const r = spr(SP.rays, x, h + 0.9, z, 0, 0, 0, 1.4, 1.5, 4.2 * big, 0xffe080, c, 0.9, 0.4); PS.vr[r] = 1; PS.fol[r] = id; PS.grow[r] = 4; SD.shell('wall', { e, y: 0, r0: 0.5, r1: 1.2 * big, h0: 1, h1: 4.4 * big, c, a: 0.8, life: 1.1, add: 0.45 });
    confetti(x, h, z, 28 * big, 8.5); card(SP.receipt, x, 1.4, z, 5, 3, 6, 0.44, 1.8); ringG(x, z, 1, 6.4 * big, c, 0.55, 0.9); ov.gold.v = Math.max(ov.gold.v, 0.55); react(e, 0.5, c, 0, 0, 0.1);
  }
  let killT = -9, killN = 0;
  function deathFx(e, x, z, killer) {
    const boss = e && (e.boss || e.grubb || e.dungeonBoss), champ = e && e.champion, r = e ? bodyR(e) : 0.6, y = e ? chestY(e) : 0.8;
    const b = boss ? 2.4 : champ ? 1.5 : clamp(r / 0.6, 0.7, 1.6), wasRel = rel; if (killer != null && hero && killer === hero.id) rel = 1;
    if (e && e.kind === 'pet') { debris(x, y, z, 7, SP.shard, COL.wood, 4, 0.3); debris(x, y, z, 2, SP.gear, 0xc8ccd4, 3, 0.36); puffs(x, 0.4, z, 5, COL.dust, 1.4, 0.7); return; }
    if (now - killT > 0.35) { killT = now; killN = 0; } const pile = killN++ > 3 && !boss && !champ;   // a whole pack falling at once shares its smoke
    burst(x, y, z, 2 * b, 0xffb040, 0.2); if (b > 1.2) burst(x, y, z, 2.6 * b, 0xfff0c8, 0.24, SP.pow, 0.05);
    puffs(x, y * 0.5, z, pile ? 1 : Math.round(4 * b), 0x8a7c94, 1.05 * b, 0.65, 0.7 * b, 1.1, 0.6);
    sparks(x, y, z, Math.round(6 * b), 0xffffff, 0xffc060, 7 * Math.sqrt(b), 0.11, 0.45); chunks(x, y, z, Math.round(3 * b), 0xe8dcc8, 4, 0.13 * Math.sqrt(b));
    ringG(x, z, r, r * 5 * Math.sqrt(b), 0xfff0d0, 0.4, 0.7); if (PD.n < 200) stain(DC.scorch, x, z, r * 3.4, 0x4a3a44, 3.4, rnd(TAU), 0.7);
    // the soul leaves
    const s = spr(SP.wisp, x, y, z, rs(0.3), 2.6, rs(0.3), 1.2, 0.5 * b, 1.1 * b, 0xe8f8ff, 0x8ab8ff, 0.8, 0.5); PS.drag[s] = 0.6; PS.fin[s] = 0.1; PS.rot[s] = rs(0.3);
    if (e && e.kind === 'monster' && !e.noLoot && !e.def?.livestock && killer != null && hero) {
      debris(x, y, z, boss ? 14 : champ ? 6 : 3, SP.coin, COL.gold, 3.2, 0.24, 1);
      if (nearHero(x, z, 30)) for (let k = 0, n = boss ? 9 : qk < 0.6 || pile ? 2 : 4; k < n; k++) orb(x + rs(0.5), y + rs(0.4), z + rs(0.5), hero, 0.35 + k * 0.06);
    }
    if (boss) {
      for (let k = 0; k < 3; k++) { const i = ringG(x, z, 1, 14 + k * 5, k ? 0xffc060 : 0xffffff, 0.8 + k * 0.2, 0.8); PD.age[i] = -k * 0.14; } SD.shell('skirt', { x, z, y: 0, r0: 1.5, r1: 9, h0: 3.4, h1: 0.8, top: 1.08, c: 0xffd890, a: 1, life: 0.9, add: 0.3 });
      const i = spr(SP.rays, x, y, z, 0, 0, 0, 1.1, 3, 10, 0xfff0c0, 0xffa030, 0.8, 0.6); PS.vr[i] = 1.2; PS.grow[i] = 3; confetti(x, y + 1, z, 50, 12, 8); chunks(x, y, z, 14, 0xd8c8b0, 8, 0.3);
      const k = dec(DC.crack, x, z, 6, r * 3, r * 4.4, 0x3a2c28, 0x3a2c28, 0.95, 0); PD.fout[k] = 0.3; PD.rot[k] = rnd(TAU); PD.grow[k] = 8; lamp(x, 2, z, 0xffc060, 1.6);
      feel.onKill('killBoss', nearK(x, z));
    } else if (mine(ent(killer)) || (killer != null && hero && killer === hero.id)) feel.onKill(champ ? 'killChampion' : 'kill', nearK(x, z));
    rel = wasRel;
  }
  // xp orbs: fly from a kill to the hero
  function orb(x, y, z, to, dur) { const p = slot(); p.st = ORB; p.big = 1; p.tid = to.id; p.x0 = x; p.y0 = y; p.z0 = z; p.tx = to.x; p.ty = chestY(to); p.tz = to.z; p.dur = dur; p.arc = rnd(1, 2.4); p.side = rs(2.2); p.homing = true; p.x = x; p.y = y; p.z = z; }
  const ORB = { k: 'proj', head: SP.dot, ha: 1, c: 0xd0b0ff, glow: 0x9060ff, size: 0.26, imp: 'orb', trail: 0xa070ff, ease: 1 };

  function impact(kind, x, y, z, st, big, dx, dz, tgt) {
    const own = st.id && SK.hit[st.id]; if (own) { own(x, y, z, dx, dz, tgt, big); if (st.shake) shake(st.shake * 0.5, x, z); return; }
    const c = st.c, c2 = st.c2 || st.trail || c;
    switch (kind) {
      case 'orb': flash(x, y, z, 0.9, c2, 0.2, 0.6); break;
      case 'wood': debris(x, y, z, 8, SP.shard, COL.wood, 4.5, 0.3); dust(x, z, 3); burst(x, y, z, 1.6 * big, 0xffe0b0); break;
      case 'tin': sparks(x, y, z, 5, 0xffffff, 0xc8d4e0, 6, 0.08, 0.25, -dx * 0.4, -dz * 0.4); break;
      case 'paper': card(SP.paper, x, y, z, 6, 3.5, 3.4, 0.4, 1.4); burst(x, y, z, 1.8 * big, c2); break;
      case 'splash': SK.hit.wet_floor(x, y, z, dx, dz, tgt); break;
      case 'magic': SK.hexBurst(x, y, z, 1.1 * big, c); sparks(x, y, z, 6, 0xffffff, c2, 7, 0.1, 0.4, dx * 0.3, dz * 0.3, -5); break;
      case 'ice': for (let k = 0; k < amt(6); k++) { const a = rnd(TAU); SD.throw('shard', SP.white, x, y, z, Math.cos(a) * 4, rnd(2, 5), Math.sin(a) * 4, 0.36, 0xc8f0ff, 1); } burst(x, y, z, 1.7, 0x9fe4ff); { const i = dec(DC.frost, x, z, 1.8, 0.8, 3, 0xdff6ff, 0x9fe4ff, 0.95, 0.2); PD.grow[i] = 5; PD.rot[i] = rnd(TAU); } puffs(x, y, z, 4, 0xe8f8ff, 1, 0.5, 0.5, 0.3, 0.6); break;
      case 'fire': { for (let k = 0; k < amt(7); k++) { const i = spr(k & 1 ? SP.fire1 : SP.fire3, x + rs(0.4), y + rs(0.3), z + rs(0.4), rs(1.4), rnd(1.5, 3.5), rs(1.4), rnd(0.32, 0.58), 0.7, 1.6, 0xff9428, 0xc01806, 1, 0.12); PS.fout[i] = 0.6; PS.rot[i] = rs(0.4); } burst(x, y, z, 1.7, 0xff8a20, 0.18); sparks(x, y, z, 8, 0xffe0a0, 0xff5010, 6, 0.09, 0.5, 0, 0, -3); stain(DC.scorch, x, z, 1.9, 0x2a1a14, 3.4); puffs(x, y + 0.4, z, 2, 0x4a4048, 1, 0.8, 0.3, 1.2, 0.7); lamp(x, y, z, 0xff8030, 0.7); break; }
      case 'goo': splash(x, y, z, 1.7, c); spray(x, y, z, dx, dz, 8, c, 4, 0.2); stain(DC.splatB, x, z, 2.4, c, 3.4); break;
      case 'mez': if (tgt) SK.hypno(tgt); for (let k = 0; k < amt(6); k++) { const a = rnd(TAU), i = spr(SP.note, x, y + 0.4, z, Math.cos(a) * 2, rnd(0.6, 2), Math.sin(a) * 2, 1, 0.35, 0.5, 0xffffff, c, 1, 0); PS.drag[i] = 1.5; PS.rot[i] = rs(0.4); } break;
      case 'web': { const i = dec(DC.frost, x, z, 1.4, 0.8, 2.4, 0xffffff, 0xe8e8e8, 0.7, 0); PD.grow[i] = 5; const j = spr(SP.web, x, y, z, 0, 0, 0, 0.6, 0.8, 2.2, 0xffffff, 0xe8e8e8, 1, 0); PS.grow[j] = 5; PS.fin[j] = 0; break; }
      default: sparks(x, y, z, 6, 0xffffff, c, 6, 0.1, 0.3, dx * 0.4, dz * 0.4); burst(x, y, z, 1.1 * big, c);
    }
    if (st.shake) shake(st.shake * 0.5, x, z);
  }
  function slot() {
    let p = PR[0];
    for (let i = 0; i < PR.length; i++) { if (!PR[i].on) { p = PR[i]; break; } if (PR[i].t / PR[i].dur > p.t / p.dur) p = PR[i]; }
    p.on = true; p.start = now; p.t = 0; p.em = 0; p.rot = rnd(TAU); p.side = 0; p.homing = false; p.arc = 0; p.hn = 0; p.seed = rnd(TAU);
    return p;
  }
  // throw st's projectile from src to tgt; returns the travel time (the hit lands then)
  function launch(src, tgt, st, big = 1, flight = 0) {
    const d = Math.hypot(tgt.x - src.x, tgt.z - src.z) || 1, p = slot();
    p.st = st; p.big = big * (st.big || 1); p.tid = tgt.id; p.dur = flight || flightTime(d, st.speed || 26);
    p.x0 = src.x + (tgt.x - src.x) / d * 0.5; p.y0 = chestY(src) * 1.1; p.z0 = src.z + (tgt.z - src.z) / d * 0.5;
    p.tx = tgt.x; p.ty = chestY(tgt); p.tz = tgt.z; p.arc = (st.arc || 0) * Math.min(1, d / 9); p.side = st.wob ? 1 : 0;
    p.x = p.x0; p.y = p.y0; p.z = p.z0;
    if (st.glow !== 0) flash(p.x0, p.y0, p.z0, 1 * p.big, st.glow || st.c, 0.12, 0.6); else puffs(p.x0, p.y0 * 0.8, p.z0, 1, COL.dust, 0.6, 0.3, 0.2);
    return p.dur;
  }
  function stepProjectiles(dt) {
    for (let n = 0; n < PR.length; n++) {
      const p = PR[n]; if (!p.on) continue;
      const st = p.st, tg = ent(p.tid);
      if (tg) { p.tx = tg.x; p.ty = chestY(tg); p.tz = tg.z; }
      p.t = now - p.start;   // same clock as deferred hit numbers and control effects, even on a slow frame
      const u0 = Math.min(1, p.t / p.dur), u = st.ease ? u0 * u0 : u0;
      const dx = p.tx - p.x0, dz = p.tz - p.z0, l = Math.hypot(dx, dz) || 1, bow = 4 * u0 * (1 - u0);
      let off = 0;
      if (p.homing) off = p.side * bow; else if (p.side) off = Math.sin(u0 * TAU * 1.5) * 0.45 * (1 - u0);
      const lx = p.x, ly = p.y, lz = p.z;
      p.x = p.x0 + dx * u - dz / l * off; p.y = p.y0 + (p.ty - p.y0) * u + p.arc * bow; p.z = p.z0 + dz * u + dx / l * off;
      if (u0 >= 1) { p.on = false; rel = p.tid === (hero && hero.id) || p.mine ? 1 : 0.6; impact(st.imp, p.tx - dx / l * 0.25, p.ty, p.tz - dz / l * 0.25, st, p.big, dx / l, dz / l, tg); rel = 1; continue; }
      p.rot += (st.spin || 0) * dt; p.dt = dt;
      // where it has been, for its trail
      const Hi = p.hist; if (!p.hn || Math.hypot(p.x - Hi[p.hn * 3 - 3], p.y - Hi[p.hn * 3 - 2], p.z - Hi[p.hn * 3 - 1]) > 0.32) { if (p.hn === 11) Hi.copyWithin(0, 3, 33); else p.hn++; Hi[p.hn * 3 - 3] = p.x; Hi[p.hn * 3 - 2] = p.y; Hi[p.hn * 3 - 1] = p.z; }
      const own = st.id && SK.head[st.id]; if (own) { own(p, dt); if (st.arc) PD.immFlat(DC.shadow, p.x, 0.06, p.z, 0.7, 0.7, 0, 0x080410, 0.4, 0); continue; }
      const s = st.size * p.big, gc = st.glow === 0 ? 0 : (st.glow || st.c);
      if (gc) PS.imm(SP.glowK, p.x, p.y, p.z, s * 3, s * 3, 0, gc, 0.8, 0.5);   // inked glow: a spell in flight reads on pale ground too
      PS.imm(st.head, p.x, p.y, p.z, s, s, p.rot, st.c, 1, st.ha ? 0.7 : 0);
      if (p.homing) p.tail(RS.energy, 0.09, st.trail, 0xffffff, 0.6); else p.tail(gc ? RS.smear : RS.smoke, s * 0.55, st.trail || st.c, lite(st.trail || st.c, 0.7), 0);
      if (st.notes && p.tick(9)) { const j = spr(SP.note, p.x, p.y, p.z, rs(0.8), rnd(0.5, 1.5), rs(0.8), 0.7, 0.4, 0.3, st.c, st.c, 1, 0); PS.rot[j] = rs(0.4); }
      if (st.imp === 'goo' && p.tick(14)) { const i = spr(SP.drop, p.x, p.y, p.z, rs(0.5), 0, rs(0.5), 0.6, 0.18, 0.13, st.c, st.c, 1, 0); PS.grav[i] = -9; PS.bnc[i] = 2; }
    }
  }

  // ---------------------------------------------------------------- monster and pet routines used by onUse
  function dashFx(x0, z0, x1, z1, c, y) {
    const d = Math.hypot(x1 - x0, z1 - z0); if (d < 0.8) return; const ux = (x1 - x0) / d, uz = (z1 - z0) / d;
    for (let k = -1; k < 2; k++) RB.path({ x0: x0 + uz * k * 0.4, z0: z0 - ux * k * 0.4, x1: x1 + uz * k * 0.4, z1: z1 - ux * k * 0.4, y0: y + (k ? -0.2 : 0.2), y1: y + (k ? -0.2 : 0.2), st: RS.energy, c, c2: lite(c, 0.7), w: k ? 0.1 : 0.24, life: 0.4, out: 0.08, add: 0.3, cut: 1 });
    for (let k = 0, n = Math.min(6, Math.ceil(d / 1.8)); k < n; k++) puffs(x0 + (x1 - x0) * (k + 0.5) / n, 0.15, z0 + (z1 - z0) * (k + 0.5) / n, 1, COL.dust, 1.3, 0.5, 0.3, 0.5, 0.7, k * 0.012);
  }
  function smokeFx(e, st) { const b = st.big || 1; puffs(e.x, 0.8, e.z, Math.round(10 * b), 0x6a5a88, 1.7 * b, 0.9, 0.8 * b, 0.8, 0.9); ringG(e.x, e.z, 0.6, 3.6 * b, 0xa080d0, 0.4, 0.8, DC.dust, 0); }
  function scanFx(src, tgt, c) { const y0 = chestY(src) * 1.1, y1 = chestY(tgt); beamTo(src.x, y0, src.z, tgt.x, y1, tgt.z, c, 0.12, 0.2, 0.03); burst(tgt.x, y1, tgt.z, 0.9, c, 0.13); }

  // ---------------------------------------------------------------- events
  // how much of an event to draw: all of it when the hero deals it, takes it or stands in it, less for the rest of a crowd
  const relOf = (a, b) => ((a && (a === hero || mine(a))) || (b && b === hero) || (a && (a.boss || a.grubb)) ? 1 : 0.55);
  function basicStyle(e) {
    if (e.isPet) return /turret/i.test(e.name || '') ? PET_TURRET : PET_MELEE;
    const cid = e.classId || e.cls;
    if (cid && BASIC[cid]) return BASIC[cid];
    if (e.ranged || (e.basic && e.basic.range > 6)) { if (e.tint) { let s = e._fxRanged; if (!s) { const c = cssInt(e.tint); s = e._fxRanged = { ...MON_RANGED, c, glow: c, trail: c }; } return s; } return MON_RANGED; }
    return MON_MELEE;
  }
  function onDmg(ev, late) {
    const tgt = ent(ev.id), src = ev.src != null ? ent(ev.src) : null; rel = relOf(src, tgt);
    if (!late) {
      const used = ev.ability === 'basic' ? -1 : useDelay(ev.src, ev.t, ev.ability);
      const ab = ev.ability === 'basic' ? null : findAb(src, ev.ability);
      ev.tick = ev.ability !== 'basic' && used < 0 && (src ? !!(ab && ab.dot) || ev.ability === 'burn' : true);
      if (ev.ability === 'basic' && src && tgt && src !== tgt && nearHero(tgt.x, tgt.z)) {
        const st = basicStyle(src);
        if (st.k === 'proj' && Math.hypot(tgt.x - src.x, tgt.z - src.z) > 3.2) { defer(ev, launch(src, tgt, st, 0.85)); return; }
        if (st.k === 'proj') { const l = Math.hypot(tgt.x - src.x, tgt.z - src.z) || 1; impact(st.imp, tgt.x, chestY(tgt), tgt.z, st, 0.8, (tgt.x - src.x) / l, (tgt.z - src.z) / l, tgt); }
        else meleeFx(src, tgt, st, 0.85);
      } else if (used > 0) { defer(ev, used); return; }
    }
    const x = tgt ? tgt.x : ev.x, z = tgt ? tgt.z : ev.z;
    if (x == null || !nearHero(x, z)) return;
    const y = tgt ? chestY(tgt) : 1, hy = tgt ? tall(tgt) + (tgt === hero ? 0.25 : 0.95) : 2, frac = Math.min(1, ev.amount / Math.max(1, tgt ? tgt.maxHp : 100));
    const meSrc = mine(src), meTgt = tgt === hero;
    let dx = 0, dz = 0;
    if (src && tgt && src !== tgt) { const l = Math.hypot(tgt.x - src.x, tgt.z - src.z) || 1; dx = (tgt.x - src.x) / l; dz = (tgt.z - src.z) / l; }
    if (ev.amount >= 1) {
      if (meTgt) hurtNum(ev.amount, ev.crit || frac > 0.2, x, hy * 0.72, z);
      else if (meSrc && ev.tick) num(String(ev.amount), 'tick', x, hy, z, 0.8, 44, 1.3, 1);
      else if (meSrc && ev.crit) num(ev.amount + '!', 'crit', x, hy + 0.2, z, 1.2, 74, 2, 1.2);
      else if (meSrc) num(String(ev.amount), 'dmg', x, hy, z, 0.9, 58, 1.45, 1);
      else if (qk > 0.6) num(String(ev.amount), 'other', x, hy, z, 0.7, 36, 1.2, 1);
    }
    if (ev.tick) {
      const au = AURA[ev.ability], c = au ? au.c : 0xe03858, own = TICK[ev.ability];
      if (own) own(x, y, z, tgt); else { splash(x, y, z, 0.8, c, 0.25); spray(x, y, z, 0, 0, 3, c, 2.4, 0.12); }
      if (tgt) react(tgt, 0.3, c, 0, 0, 0.03);
      if (meTgt) ov.red.v = Math.max(ov.red.v, 0.18 + frac * 2);
      return;
    }
    const big = (ev.crit ? 1.5 : 1) * clamp(0.75 + frac * 5, 0.75, 1.7);
    // the skill paints the blow; the hit itself only adds what every hit shares: a red smack on the hero, a star on a crit
    if (meTgt && now - meT > 0.22) { meT = now; burst(x - dx * 0.55, y, z - dz * 0.55, 0.75 * big, 0xff4a34, 0.14); sparks(x, y, z, 3 + frac * 12, 0xffc0a0, 0xff4a30, 6, 0.1, 0.3, dx * 0.6, dz * 0.6); }
    else if (!src || ev.ability !== 'basic' && useDelay(ev.src, ev.t, ev.ability) < 0 && !late) { burst(x - dx * 0.25, y, z - dz * 0.25, 0.95 * big, 0xffd870, 0.15); sparks(x, y, z, 5, 0xffffff, 0xffd070, 6, 0.1, 0.34, dx * 0.7, dz * 0.7); }
    else sparks(x, y, z, clamp(1 + frac * 20, 1, 5), 0xffffff, 0xffd070, 6 * Math.sqrt(big), 0.09, 0.3, dx * 0.7, dz * 0.7);
    if (ev.crit) { if (!meTgt || now === meT) burst(x, y, z, meTgt ? 1.4 : 2.5, meTgt ? 0xff4a34 : 0xffb010, 0.2); const i = spr(SP.star, x, y + 0.2, z, dx * 2, 4, dz * 2, 0.7, 0.6, 0.35, 0xfff4b0, 0xffb030, 1, 0.1); PS.grav[i] = -12; PS.vr[i] = 10; PS.fin[i] = 0; if (meSrc) flash(x, y, z, 1.6, 0xffe9b8, 0.12, 0.7, 1); }
    if (tgt) {
      const heavy = tgt.boss || tgt.grubb || tgt.stationary ? 0.25 : 1, kn = clamp(0.1 + frac * 1.6, 0.1, 0.34) * (ev.crit ? 1.4 : 1) * heavy;
      react(tgt, meTgt ? 0.3 : ev.crit ? 0.9 : 0.6, meTgt ? 0xff8a70 : 0xffffff, dx * kn, dz * kn, clamp(0.06 + frac * 0.9, 0.06, 0.2) * (ev.crit ? 1.4 : 1));
    }
    if (meTgt) { ov.red.v = Math.max(ov.red.v, clamp(0.25 + frac * 3.2, 0, 1)); feel.onHurt(dx, dz, frac, ev.crit); }
    else if (meSrc) { const sty = ev.ability !== 'basic' ? ABILITY[ev.ability] : null; feel.onDealt(dx, dz, frac, ev.crit, !!(sty && sty.shake >= 0.15), nearK(x, z)); }
  }
  // twenty monsters hitting at once make one growing number, to the side of the hero, not a red heap over the head
  let hurtF = null, hurtN = 0, hurtSide = 1;
  function hurtNum(v, big, x, y, z) {
    if (hurtF && hurtF.on && hurtF.tag === hurtN && hurtF.t < 0.28) { hurtF.sum += v; hurtF.big = hurtF.big || big; hurtF.d.textContent = '-' + hurtF.sum; if (hurtF.big || hurtF.sum > hero.maxHp * 0.2) hurtF.d.className = 'vfx-ft hurt big'; hurtF.t = Math.max(0.05, hurtF.t * 0.5); return; }
    hurtSide = -hurtSide; hurtF = num('-' + v, big ? 'hurt big' : 'hurt', x, y, z, 0.95, 44, big ? 1.8 : 1.4, 1); hurtF.ox = hurtSide * 58 + rs(8); hurtF.vx = hurtSide * 22; hurtF.tag = ++hurtN; hurtF.sum = v; hurtF.big = big;
  }
  // damage over time, in the material of the skill that put it there
  const TICK = {
    tenderize: (x, y, z) => { splash(x, y, z, 0.9, 0xc81e34, 0.28); spray(x, y, z, 0, 0, 4, 0xc81e34, 2.6, 0.14); },
    expired_goods: (x, y, z) => { puffs(x, y, z, 2, 0xa8cc38, 1, 0.7, 0.4, 0.8, 0.8); spray(x, y, z, 0, 0, 2, 0xb8d84a, 2, 0.13); },
    late_fee: (x, y, z, t) => { const i = spr(SP.coin, x, y * 1.4, z, rs(0.6), 3.4, rs(0.6), 0.6, 0.42, 0.34, 0xffffff, COL.gold, 1, 0); PS.grav[i] = -8; PS.vr[i] = 9; splash(x, y, z, 0.8, 0x9a38f0, 0.26); },
    compound_interest: (x, y, z) => { const i = spr(SP.pct, x + rs(0.3), y * 1.3, z, 0, 2, 0, 0.6, 0.35, 0.65, 0xffffff, 0x30d8a0, 1, 0); PS.drag[i] = 2; PS.grow[i] = 5; PS.fin[i] = 0; ringB(x, y, z, 0.3, 1.3, 0x30d8a0, 0.22, 0.7); },
    ember_burn: (x, y, z) => { const i = spr(SP.fire1, x, y * 0.5, z, 0, 1.4, 0, 0.35, 0.5, 1, 0xff9428, 0xc01806, 1, 0.12); PS.fout[i] = 0.7; },
    spore_burst: (x, y, z) => puffs(x, y, z, 2, 0x90e8b8, 0.9, 0.7, 0.4, 0.6, 0.7),
    static_chain: (x, y, z) => sparks(x, y, z, 5, 0xffffff, 0x70b8ff, 4, 0.08, 0.3),
    burn: (x, y, z) => { const i = spr(SP.fire1, x, y, z, 0, 1.4, 0, 0.4, 0.7, 1.4, 0xff9428, 0xc01806, 1, 0.12); PS.fout[i] = 0.7; },
  };
  function onHeal(ev, late) {
    const tgt = ent(ev.id), src = ev.src != null ? ent(ev.src) : null;
    if (!tgt || !nearHero(tgt.x, tgt.z)) return; rel = relOf(src, tgt);
    const st = ABILITY[ev.ability], c = st ? st.c : COL.heal, own = SK.hit[ev.ability];
    if (!late && src && src !== tgt && Math.hypot(tgt.x - src.x, tgt.z - src.z) > 2.5) {
      // what is served crosses over first
      const p = slot(), d = clamp(Math.hypot(tgt.x - src.x, tgt.z - src.z) / 30, 0.1, 0.4), m = MEAL[ev.ability];
      p.st = HEAL_MOTE[ev.ability] || (HEAL_MOTE[ev.ability] = { k: 'proj', head: m != null ? m : SP.sparkle, ha: m != null ? 0 : 1, c: 0xffffff, glow: c, size: m != null ? 0.6 : 0.5, spin: 6, imp: 'orb', trail: c });
      p.big = 1; p.tid = tgt.id; p.x0 = src.x; p.y0 = chestY(src) * 1.2; p.z0 = src.z; p.tx = tgt.x; p.ty = chestY(tgt); p.tz = tgt.z; p.dur = d; p.arc = 1.2; p.x = p.x0; p.y = p.y0; p.z = p.z0;
      defer(ev, d); return;
    }
    const me = tgt === hero || mine(src);
    if (ev.amount >= 1) num('+' + ev.amount, me ? 'heal' : 'heal small', tgt.x, headY(tgt), tgt.z, 1, 52, 1.5, 1);
    healFx(tgt, c, ev.amount / Math.max(1, tgt.maxHp), me ? 1 : 0.8, !!own);
    if (own) own(tgt.x, chestY(tgt), tgt.z, 0, 0, tgt);
    if (tgt === hero) ov.green.v = Math.max(ov.green.v, 0.55);
  }
  const HEAL_MOTE = {}, MEAL = { snack_break: SP.sandwich, quick_bite: SP.cookie, family_pack: SP.donut, have_a_nice_day: SP.smile, oil_the_wheels: SP.gear };
  // which skill put this effect there (its look follows): the use that made it, or the caster's latest that could have
  const HOW = new WeakMap(), BORN = new WeakMap();
  function originOf(e, kind, effect) {
    let id = HOW.get(effect); if (id !== undefined) return id; id = ''; let best = -99;
    for (const u of W) if (u.src === effect.src && u.w <= world.t + 0.01 && u.w > best && world.t - u.w < 1.6) { const s = ent(u.src), a = findAb(s, u.ab), k = a && a.cc && a.cc.kind; if (k === kind || SK.held[u.ab] && SKCC[u.ab] === kind || (ABILITY[u.ab] && MONCC[u.ab] === kind)) { best = u.w; id = u.ab; } }
    let q = BORN.get(effect); if (q === undefined) BORN.set(effect, q = now);   // the skill's own event may come a step later than the slow it made
    if (id || now - q > 0.5) HOW.set(effect, id); return id;
  }
  const SKCC = { velvet_rope: 'snare', hamstring_hook: 'snare', write_up: 'snare', wet_floor: 'snare', shrinkflation: 'snare', lasso: 'snare', paper_trail: 'snare', sticky_floor: 'root', welcome_mat: 'root' };
  const MONCC = { web: 'root', net_throw: 'root', root_vine: 'root', slow_spit: 'snare', frostbolt: 'snare', freeze: 'snare', shrink: 'snare' };
  function ccBurst(e, kind, how) {
    const x = e.x, z = e.z, y = chestY(e), hy = headY(e), r = bodyR(e), c = CC[kind] ? CC[kind].c : 0xffffff;
    switch (kind) {
      case 'stun':
        burst(x, hy, z, 1.7, c, 0.2); ringB(x, hy, z, 0.3, 2.2, c, 0.28, 0.9);
        for (let k = 0; k < amt(6); k++) { const a = k * TAU / 6, i = spr(SP.star, x, hy, z, Math.cos(a) * 3, rnd(2, 4), Math.sin(a) * 3, 0.7, 0.42, 0.24, 0xfff8c0, c, 1, 0.1); PS.grav[i] = -12; PS.vr[i] = rs(10); PS.fin[i] = 0; }
        react(e, 0.6, c, 0, 0, 0.16); break;
      case 'root':
        if (how === 'sticky_floor') break;
        if (how === 'welcome_mat') { react(e, 0.4, 0xffc070, 0, 0, 0.12); break; }
        if (how === 'web' || how === 'net_throw') { react(e, 0.4, 0xffffff, 0, 0, 0.1); break; }
        for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + rnd(0.5), j = spr(SP.vine, x + Math.cos(a) * r * 0.9, 0.5, z + Math.sin(a) * r * 0.9, 0, 1.2, 0, 0.5, 0.3, 1.2, 0xa8f080, c, 1, 0); PS.grow[j] = 4; PS.drag[j] = 4; PS.rot[j] = rs(0.3); PS.fout[j] = 0.3; }
        flutter(x, 0.6, z, 5, SP.leaf, 0x8ee060, 2.6, 0.26, 1); dust(x, z, 3, 1); react(e, 0.45, c, 0, 0, 0.08); break;
      case 'snare':
        if (how === 'frostbolt' || how === 'freeze') { for (let k = 0; k < amt(5); k++) { const a = rnd(TAU); SD.throw('shard', SP.white, x + Math.cos(a) * r, 0.3, z + Math.sin(a) * r, Math.cos(a) * 2, rnd(2, 4), Math.sin(a) * 2, 0.34, 0xc8f0ff, 0.9); } puffs(x, 0.2, z, 3, 0xdff4ff, 1.1, 0.6, 0.5, 0.25, 0.6); }
        else if (!how) { const i = spr(SP.chevron, x, hy + 0.6, z, 0, -2.2, 0, 0.6, 1, 0.7, 0xffffff, c, 1, 0); PS.rot[i] = Math.PI; PS.fin[i] = 0; }
        react(e, 0.35, c, 0, 0, 0.06); break;
      case 'mez': SK.hypno(e, clamp(r / 0.55, 1, 1.8)); react(e, 0.5, c); break;
      case 'silence': iconPop(SP.mute, x, hy + 0.5, z, 0xffffff, 1.4, 0.7, 0, e.id); ringB(x, hy, z, 0.4, 2.2, c, 0.3, 0.7); react(e, 0.4, c); break;
      case 'fear':
        iconPop(SP.fear, x, hy + 0.5, z, 0xd8c0ff, 1.5, 0.7, 0, e.id);
        puffs(x, y * 0.6, z, 4, 0x6a4aa0, 1.1, 0.6, 0.7, 0.8, 0.65); ringG(x, z, r, r * 5, c, 0.4, 0.7); react(e, 0.5, c, 0, 0, 0.14); break;
    }
  }
  function onCC(ev, late) {
    const tgt = ent(ev.id); rel = relOf(ent(ev.src), tgt);
    // thrown crowd control: the burst and the held look (statuses) both wait for the projectile to arrive
    if (!late) {
      const d = useDelay(ev.src, ev.t, null), effect = tgt?.cc?.[ev.kind];
      if (effect) originOf(tgt, ev.kind, effect);
      if (d > 0) {
        if (!effect || effect.src !== ev.src) return;
        arrivals.set(effect, now + d);
        defer({ ...ev, effect }, d);
        return;
      }
    }
    if (ev.effect && (tgt?.cc?.[ev.kind] !== ev.effect || ev.effect.until <= world.t)) return;
    if (!tgt || !nearHero(tgt.x, tgt.z)) return;
    const eff = tgt.cc && tgt.cc[ev.kind], s = CC[eff?.sleep ? 'sleep' : ev.kind] || { c: 0xe9a0ff, label: String(ev.kind).toUpperCase() };
    if (rel === 1) num(`${s.label} ${ev.dur}s${ev.dr ? ` (DR ${['', '\u00bd', '\u00bc'][ev.dr] || ''})` : ''}`, 'cc', tgt.x, headY(tgt) + 0.45, tgt.z, 1.2, 40, 1.5, 1, '#' + s.c.toString(16).padStart(6, '0'));
    if (!eff?.sleep) ccBurst(tgt, ev.kind, eff ? originOf(tgt, ev.kind, eff) : '');
    if (tgt === hero) shake(0.2);
  }
  function onCCEnd(ev) {
    const e = ent(ev.id); if (!e || !e.alive || ev.why !== 'broken' || !nearHero(e.x, e.z)) return;
    const c = CC[ev.kind] ? CC[ev.kind].c : 0xffffff, x = e.x, z = e.z, y = chestY(e);
    if (ev.kind === 'root') { flutter(x, 0.5, z, 5, SP.leaf, 0x8ee060, 3, 0.24, 0.9); chunks(x, 0.4, z, 4, c, 3, 0.14); }
    else if (ev.kind === 'mez') { ringB(x, headY(e), z, 0.5, 2.6, c, 0.3, 0.8); burst(x, headY(e), z, 1.4, c, 0.18); }
    else if (ev.kind === 'snare') { chunks(x, 0.4, z, 4, 0xd8f4ff, 3, 0.12); ringG(x, z, 1, 3, c, 0.3, 0.6); }
    else { ringB(x, y, z, 0.5, 2.4, c, 0.3, 0.7); sparks(x, y, z, 6, 0xffffff, c, 5, 0.09, 0.4); }
  }
  function onText(ev) {
    if (ev.x == null || !nearHero(ev.x, ev.z)) return;
    const e = ent(ev.id), t = String(ev.text), x = e ? e.x : ev.x, z = e ? e.z : ev.z, hy = e ? headY(e) : 2.2, y = e ? chestY(e) : 1;
    if (/^\+\d+ XP/.test(t)) { num(t, 'xp', ev.x, 2.9, ev.z, 1.3, 46, 1.3, 1); return; }
    if (t === 'DODGE') { num('DODGE', 'miss', x, hy, z); for (const s of [-1, 1]) { const i = spr(SP.wisp, x, y, z, _right.x * s * 6, 0, _right.z * s * 6, 0.3, 1.6, 1.4, 0xe8fbff, 0x60f0ff, 0.7, 0.2); PS.drag[i] = 6; PS.fin[i] = 0; } if (e) react(e, 0, 0, rs(0.3), rs(0.3), 0); return; }
    if (t === 'GUARDED') {
      num('GUARDED', 'miss', x, hy, z, 0.95, 58, 1.45, 1, '#9cd0ff'); iconPop(SP.shield, x, y + 0.2, z, 0x8ac4ff, 1.3, 0.5, 0); sparks(x, y, z, 6, 0xffffff, 0x8ac4ff, 6, 0.1, 0.3);
      const au = e && e.auras, ga = au && au.find(a => a.key === 'guarded'), gd = ga ? ent(ga.src) : null;
      if (gd && gd.alive) {   // the blow lands on the guardian's shield instead
        const gy = chestY(gd); beamTo(x, y, z, gd.x, gy, gd.z, 0x8ac4ff, 0.18);
        burst(gd.x, gy, gd.z, 1.3, 0x8ac4ff, 0.18); ringB(gd.x, gy, gd.z, 0.4, 2.6, 0x8ac4ff, 0.26, 0.9); iconPop(SP.shield, gd.x, gy + 0.3, gd.z, 0xcfe6ff, 1.5, 0.45, 0.15, gd.id); react(gd, 0.5, 0x8ac4ff, 0, 0, 0.1);
      }
      return;
    }
    if (/^IMMUNE/.test(t)) { num(t, 'miss', x, hy, z); ringB(x, y, z, 0.6, 2.4, 0xdfe5f0, 0.25, 0.6, SP.bubble); return; }
    if (t === 'INTERRUPTED') {
      num('INTERRUPTED', 'warn', x, hy + 0.3, z, 1.2, 46, 1.9, 1);
      const i = spr(SP.cross, x, hy - 0.2, z, 0, 0, 0, 0.5, 2.6, 1, 0xff5040, 0xff2020, 1, 0.15); PS.grow[i] = 5; PS.fin[i] = 0; PS.fout[i] = 0.4;
      ringB(x, y, z, 0.4, 2.8, 0xff4030, 0.25, 0.8); sparks(x, y, z, 8, 0xffffff, 0xff4030, 6, 0.1, 0.35);
      if (e) react(e, 0.7, 0xff5040, 0, 0, 0.14);
      shake(0.14, x, z); return;
    }
    if (/^ENRAGE/.test(t)) { num(t, 'warn', x, hy + 0.3, z, 1.6, 50, 1.9, 1); if (e) buffFx(e, RAGE, 1.3); shake(0.25, x, z); return; }
    if (/^EXPIRED/.test(t)) { num('EXPIRED!', 'warn', x, 2, z, 1.2, 50, 1.9, 1); if (!(e && e.wbAdd)) { mark(x, z, 4, COL.poison, 0.6); ringG(x, z, 1, 8.4, COL.poison, 0.45, 0.9); } SK.gas(x, z, 2, 9); splash(x, 0.9, z, 3.4, 0xa8cc38); spray(x, 0.8, z, 0, 0, 12, 0xa8cc38, 6, 0.24); stain(DC.splatB, x, z, 3.4, 0x8aa838, 4); shake(0.3, x, z); return; }
    if (/^ROAR/.test(t)) { for (let k = 0; k < 3; k++) { const i = ringG(x, z, 2, 22, 0xa050e0, 0.7, 0.8); PD.age[i] = -k * 0.12; } shake(0.45, x, z); }
    else if (t === 'FIRE BREATH') shake(0.3, x, z);
    else if (t === 'SWAT') { if (e) bluntFx(x + Math.sin(e.face || 0) * 3, 1.2, z + Math.cos(e.face || 0) * 3, 0xffe0b0, 0xffffff, 1.8); shake(0.5, x, z); }
    else if (/^CALLS FOR HELP/.test(t)) { for (let k = 0; k < 2; k++) { const i = ringB(x, hy, z, 0.5, 3.5, 0xffd060, 0.45, 0.7, SP.ring); PS.age[i] = -k * 0.15; } iconPop(SP.bang, x, hy + 0.5, z, 0xffd060, 1, 0.9); }
    else if (/^FLEES/.test(t)) debris(x, hy, z, 4, SP.drop, 0xa8d8ff, 2, 0.16, 0.6);
    else if (/SLIDES HOME/.test(t)) puffs(ev.x, 0.2, ev.z, 8, COL.dust, 2, 1, 1.5, 0.5, 0.5);
    num(t, /REPOSSESSORS|ENRAGE|LAP|ROAR|FIRE BREATH|SWAT/.test(t) ? 'warn' : 'txt', ev.x, e ? hy + 0.4 : 2.4, ev.z, 1.5, 46, 1.6, 1);
  }
  const RAGE = { k: 'buff', c: 0xff2a18, rage: 1, icon: SP.flame }, RAGE_PET = { k: 'buff', c: 0xff4020, rage: 1, icon: SP.gear };
  function onCast(ev) {
    const e = ent(ev.id); if (!e || !nearHero(e.x, e.z)) return; rel = relOf(e, null);
    const st = styleOf(ev.ability, findAb(e, ev.ability)), r = bodyR(e);
    ringG(e.x, e.z, r * 5, r * 1.6, st.c, 0.35, 0.8, DC.ring); puffs(e.x, 0.1, e.z, 2, COL.dust, 0.8, 0.4, 0.5, 0.3, 0.5);
  }
  function onUse(ev) {
    const src = ent(ev.id); if (!src) return;
    const look = ev.look || ev.ability, ab = findAb(src, ev.ability), st = styleOf(look, ab), tgt = ev.tgt != null ? ent(ev.tgt) : null; rel = relOf(src, tgt);
    if (!nearHero(src.x, src.z, 55)) { noteUse(ev.id, ev.t, ev.ability, 0); return; }
    const R = recs.get(src.id), sx = src.x, sz = src.z, sy = chestY(src), c = st.c, cls = !!(src.classId || src.cls);
    let delay = 0, dx = 0, dz = 0, dist = 0;
    if (tgt && tgt !== src) { dist = Math.hypot(tgt.x - sx, tgt.z - sz) || 1; dx = (tgt.x - sx) / dist; dz = (tgt.z - sz) / dist; }
    const own = tgt && tgt !== src ? SK.useT[look] || (ab && ab.target !== 'enemy' ? SK.useS[look] : null) : SK.useS[look];
    if (own) { delay = own(useCtx(src, tgt, ab, st)) || 0; if (st.shake && cls) shake(st.shake * 0.7, sx, sz); }
    else switch (st.k) {
      case 'slash': case 'stab': case 'claw': case 'blunt':
        if (tgt && tgt !== src) { if (dist > 6 && R) dashFx(R.px, R.pz, sx, sz, c, sy); meleeFx(src, tgt, st, 1); } break;
      case 'dash':
        if (R) dashFx(R.px, R.pz, sx, sz, c, sy);
        if (tgt) { bluntFx(tgt.x - dx * 0.3, chestY(tgt), tgt.z - dz * 0.3, c, 0xffffff, 1.2); dust(tgt.x, tgt.z, 4, 1.3); }
        if (st.shake) shake(st.shake, sx, sz); break;
      case 'leap': if (R) { SK.vault(R.px, R.pz, sx, sz, c); dust(R.px, R.pz, 5, 1.3); dust(sx, sz, 4, 1.1); } break;
      case 'proj': if (tgt) { const travel = launch(src, tgt, st, 1, ev.flight); delay = ev.flight ? 0 : travel; } break;   // simulation-timed hits already arrive on the impact beat
      case 'tether': if (tgt) { tetherFx(src, tgt, st); delay = 0.06; } break;
      case 'vine': if (tgt) { for (let k = 0; k < 6; k++) { const u = (k + 0.5) / 6, i = spr(SP.vine, sx + (tgt.x - sx) * u, 0.4, sz + (tgt.z - sz) * u, 0, 1, 0, 0.6, 0.3, 1, 0xa8f080, c, 1, 0); PS.age[i] = -u * 0.12; PS.grow[i] = 4; PS.drag[i] = 4; PS.fout[i] = 0.4; puffs(sx + (tgt.x - sx) * u, 0.05, sz + (tgt.z - sz) * u, 1, 0x8a7a50, 0.8, 0.4, 0.2, 0.3, 0.7, u * 0.12); } delay = 0.12; } break;
      case 'mark':
        if (tgt) { const i = spr(st.icon, tgt.x, headY(tgt) + 1.8, tgt.z, 0, -9, 0, 0.75, 1.9, 1.1, 0xffffff, c, 1, 0); PS.drag[i] = 7; PS.fin[i] = 0; PS.fout[i] = 0.3; PS.rot[i] = rs(0.25); ringG(tgt.x, tgt.z, 1, bodyR(tgt) * 4, c, 0.4, 0.8); flash(sx, sy * 1.1, sz, 1.2, c, 0.18, 0.6); delay = 0.12; } break;
      case 'implode': if (tgt) delay = SK.useT.shrinkflation(useCtx(src, tgt, ab, st)); break;
      case 'mez': if (tgt) { impact('mez', tgt.x, chestY(tgt), tgt.z, st, 1, 0, 0, tgt); beamTo(sx, sy * 1.1, sz, tgt.x, headY(tgt), tgt.z, c, 0.12); delay = 0.08; } break;
      case 'aoeT': if (tgt) SK.useT.quarterly_review(useCtx(src, tgt, ab, st)); break;
      case 'buff': buffFx(src, st); break;
      case 'healcast': flash(sx, sy * 1.15, sz, 1.6, c, 0.22, 0.7); ringB(sx, sy * 1.15, sz, 0.3, 1.6, c, 0.25, 0.7); break;
      case 'healwave': { const r = Math.min(st.r || 10, 8); for (let k = 0; k < 2; k++) { const i = ringG(sx, sz, 1, r * 2, c, 0.7, 0.7); PD.age[i] = -k * 0.15; } rise(sx, sz, 14, SP.plus, c, 3, 0.2, 1.5, 0.34, 1, -1, 0.1, 2); break; }
      case 'smoke': smokeFx(src, st); break;
      case 'roar': {
        const r = st.r || 8, hy = headY(src);
        for (let k = 0; k < 3; k++) { const i = ringG(sx, sz, 1.5, r * 2.1, c, 0.6, 0.8, k === 1 ? DC.wave : DC.shock); PD.age[i] = -k * 0.1; SD.shell('skirt', { x: sx, z: sz, y: 0.05, r0: 1, r1: r, h0: 1.6, h1: 0.5, top: 1.1, c, a: 0.7, life: 0.6, add: 0.4, delay: k * 0.1 }); }
        if (st.buff) { rise(sx, sz, 8, SP.flame, c, 1, 0.2, 1.4, 0.4, 0.7, src.id, 0.3, 3); iconPop(SP.arrow, sx, hy + 0.5, sz, c, 1, 0.9, 0, src.id); }
        mark(sx, sz, r, c, 0.5); dust(sx, sz, 5, 1.4); shake(st.shake || 0.2, sx, sz); break;
      }
      case 'stomp': {
        const r = st.r || 5; SD.shell('skirt', { x: sx, z: sz, y: 0.02, r0: 0.8, r1: r, h0: 1.7, h1: 0.5, top: 1.12, c: 0xe8d4ac, a: 1, life: 0.5, add: 0.05 });
        ringG(sx, sz, 1, r * 2.1, 0xfff0d8, 0.45, 0.9); const i = dec(DC.crack, sx, sz, 4, r * 0.8, r * 1.5, 0x3a2c28, 0x3a2c28, 0.95, 0); PD.fout[i] = 0.3; PD.rot[i] = rnd(TAU); PD.grow[i] = 8;
        mark(sx, sz, r, 0xffd8a0, 0.5); puffs(sx, 0.1, sz, 9, COL.dust, 2, 0.9, r * 0.5, 0.6, 0.85); chunks(sx, 0.3, sz, 8, 0x8a8074, 6, 0.2); shake(st.shake || 0.3, sx, sz); break;
      }
      case 'iceburst': if (tgt) { impact('ice', tgt.x, chestY(tgt), tgt.z, st, 1.3, 0, 0); beamTo(sx, sy, sz, tgt.x, chestY(tgt), tgt.z, c, 0.14); } break;
      case 'spore': {
        const a = st.r ? src : (tgt || src), r = st.r || 1.6; if (st.r) mark(sx, sz, r, c, 0.8);
        for (let k = 0; k < amt(st.r ? 14 : 6); k++) { const an = rnd(TAU), d = rnd(r), i = spr(k & 1 ? SP.smoke : SP.smokeB, a.x + Math.cos(an) * d, rnd(0.3, 1.6), a.z + Math.sin(an) * d, rs(0.5), rnd(0.1, 0.5), rs(0.5), st.r ? rnd(1.8, 3) : rnd(0.8, 1.4), 1, 2.2, c, 0x7a9030, 0.7, 0); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(0.8); PS.fin[i] = 0.2; PS.fout[i] = 0.6; }
        rise(a.x, a.z, 8, SP.dot, c, r, 0.2, 1.4, 0.14, 1.2, -1, 0.4, 0.6); break;
      }
      case 'drain': if (tgt) { RB.path({ A: tgt, B: src, y0: chestY(tgt), y1: sy, st: RS.energy, c, c2: 0xf0c8ff, w: 0.17, wave: 0.6, out: 0.18, life: 0.55, add: 0.2 }); splash(tgt.x, chestY(tgt), tgt.z, 1, c); } break;
      default:
        if (ZT.lane && ZT.lane.id === src.id && R) { dashFx(ZT.lane.x, ZT.lane.z, sx, sz, 0xffd8a0, 1.2); for (let k = 0; k < 9; k++) { const u = k / 9; puffs(ZT.lane.x + (sx - ZT.lane.x) * u, 0.3, ZT.lane.z + (sz - ZT.lane.z) * u, 2, COL.dust, 2.2, 0.9, 1.4, 0.6, 0.9, u * 0.1); } shake(0.45, sx, sz); }
        break;
    }
    noteUse(ev.id, ev.t, ev.ability, delay);
    if (delay > 0 && tgt && (ab?.debuff || ab?.dot)) {
      for (const aura of tgt.auras || []) {
        if (aura.src === src.id && (aura.key === ab.id || aura.key === ab.debuff?.key)) arrivals.set(aura, now + delay);
      }
    }
  }
  function onSummon(ev) {
    const e = ent(ev.id); if (!e || !nearHero(e.x, e.z)) return; rel = relOf(e, null);
    const x = e.x, z = e.z, turret = /turret/i.test(e.name || ''), T = turret ? 0.2 : 0;
    if (turret) SD.throw('box', SP.crateface, x, 7, z, 0, -34, 0, 0.8, 0xffffff, 0.22, { rx: 0, ry: 0, rz: 0, spin: 0, grav: 0, rest: 0 });
    after(T, () => { ringG(x, z, 0.6, 5, 0xffe0a0, 0.45, 0.85); puffs(x, 0.2, z, 8, COL.dust, 1.8, 0.8, 1, 0.6, 0.85); burst(x, 0.7, z, 2, 0xffd890, 0.2);
      if (turret) { debris(x, 0.4, z, 8, SP.shard, COL.wood, 4, 0.26, 0.8); for (let k = 0; k < amt(4); k++) SD.throw('can', SP.canlabel, x, 0.8, z, rs(3), rnd(3, 5), rs(3), 0.3, 0xffffff, 1.3, { sy: 0.36 }); }
      else { iconPop(SP.gear, x, tall(e) + 0.8, z, 0xffc060, 1.1, 1); for (const s of [-1, 1]) RB.path({ x0: x - 4, z0: z + s * 0.35, x1: x, z1: z + s * 0.35, y0: 0.1, y1: 0.1, st: RS.ink, c: 0x3a3038, c2: 0x6a5a5a, w: 0.08, a: 0.6, life: 0.9, out: 0.12 }); sparks(x, 0.15, z, 10, 0xffffff, 0xffa020, 7, 0.1, 0.5); }
      shake(0.12, x, z); });
  }
  function onArc(ev) {
    if (ev.x == null || !nearHero(ev.x, ev.z)) return; rel = 1;
    const f = (ev.face || 0) + (ev.arc === 'behind' ? Math.PI : 0), r = ev.range || 5, half = ev.halfAngle || Math.PI / 3, c = ev.fire ? 0xff6a18 : 0xffe0c0;
    if (ev.fire) {
      ZT.add({ kind: 'cone', x: ev.x, z: ev.z, f, r, half, t0: ev.t, at: ev.t + (ev.windup || 0), fade: 0.5, id: ev.id });
      breath(ev);   // the flames themselves: stepBreath
      const s = dec(DC.scorch, ev.x + Math.sin(f) * r * 0.55, ev.z + Math.cos(f) * r * 0.55, 4.5, r * 0.6, r * 1.2, 0x2a1a14, 0x2a1a14, 0.8, 0); PD.fout[s] = 0.4; PD.fin[s] = 0.12; PD.grow[s] = 3; PD.age[s] = -(ev.windup || 0);
    } else {   // the blow has landed: a wide smear to the exact reach, dust, and the true edge for a moment
      const e = ent(ev.id), y = e ? chestY(e) * 0.7 : 1;
      RB.arc({ x: ev.x, z: ev.z, f, y, r0: r * 0.45, r1: r, a0: -half, a1: half, c, c2: 0xffffff, st: RS.smear, life: 0.36, sw: 0.35 });
      ZT.add({ kind: 'cone', x: ev.x, z: ev.z, f, r, half, t0: ev.t, at: ev.t, fade: 0.4, mark: 1 });
      for (let k = 0; k < amt(8); k++) { const a = f + rs(half), d = r * rnd(0.5, 0.95); puffs(ev.x + Math.sin(a) * d, 0.1, ev.z + Math.cos(a) * d, 1, COL.dust, 1.5, 0.6, 0.4, 0.4, 0.8); }
    }
    shake(0.2, ev.x, ev.z);
  }
  function onDeath(ev) {
    const e = ent(ev.id), x = e ? e.x : ev.x, z = e ? e.z : ev.z; rel = relOf(ent(ev.killer), e);
    if (hero && ev.id === hero.id) { heroDied = true; ov.red.v = 1; feel.setTrauma(FEEL.heroDeath.trauma); }
    if (x == null || !nearHero(x, z)) return;
    deathFx(e, x, z, ev.killer);
  }

  // ---------------------------------------------------------------- danger zones: the rules' own shapes and times
  const ZT = { list: [], lane: null, add(o) { if (this.list.length > 30) this.list.shift(); this.list.push(o); } };
  function onTelegraph(ev) {
    if (ev.x == null || !nearHero(ev.x, ev.z, 70)) return; rel = 1;
    if (ev.shape === 'line') { const dx = ev.x2 - ev.x, dz = ev.z2 - ev.z, o = { kind: 'lane', x: ev.x, z: ev.z, f: Math.atan2(dx, dz), len: Math.hypot(dx, dz), half: ev.w / 2 + 0.5, t0: ev.t, at: ev.t + ev.dur, fade: 0.35, id: ev.id, charge: 1 }; ZT.lane = o; ZT.add(o); return; }
    if (ev.burst) {   // a crate went off: the blow itself, on its exact radius
      ZT.add({ kind: 'circle', x: ev.x, z: ev.z, r: ev.r, t0: ev.t, at: ev.t, fade: 0.45, mark: 1 }); const x = ev.x, z = ev.z, r = ev.r;
      burst(x, 1, z, 4.2, 0xffa030, 0.24); SD.shell('skirt', { x, z, y: 0.03, r0: 0.6, r1: r, h0: 2.4, h1: 0.6, top: 1.12, c: 0xff8a30, a: 1, life: 0.5, add: 0.3 });
      for (let k = 0; k < amt(12); k++) { const a = k * TAU / 12, i = spr(k & 1 ? SP.fire1 : SP.fire3, x, 0.8, z, Math.cos(a) * 9, rnd(1, 3), Math.sin(a) * 9, rnd(0.4, 0.7), 1, 2.4, 0xff9a30, 0xb81806, 1, 0.14); PS.drag[i] = 4; PS.fout[i] = 0.6; }
      debris(x, 0.8, z, 12, SP.shard, COL.wood, 8, 0.34, 1.1); spray(x, 0.8, z, 0, 0, 8, COL.poison, 6, 0.24); puffs(x, 0.8, z, 6, 0x6a5a50, 2, 1, 1.4, 1, 0.9); stain(DC.scorch, x, z, r * 1.5, 0x2a1a14, 4); lamp(x, 1.4, z, 0xff9030, 1.5); shake(0.35, x, z); return;
    }
    if (world.hazards && world.hazards.some(h => h.x === ev.x && h.z === ev.z && h.r === ev.r)) { ringG(ev.x, ev.z, 0.5, ev.r * 2.1, 0x9ab86a, 0.5, 0.9); splash(ev.x, 0.5, ev.z, 2.4, 0x7a9a58); return; }   // drawn as the hazard it is
    ZT.add({ kind: 'circle', x: ev.x, z: ev.z, r: ev.r, t0: ev.t, at: ev.t + ev.dur, fade: 0.35 });
  }
  function dangers() {
    ZN.begin(); const t = world.t;
    for (let n = ZT.list.length - 1; n >= 0; n--) {
      const o = ZT.list[n], late = t - o.at;
      if (late > o.fade || t < o.t0 - 1) { ZT.list.splice(n, 1); if (ZT.lane === o) ZT.lane = null; continue; }
      if (o.charge && late < 0) { const m = ent(o.id), ch = m && m.wb && m.wb.charge; if (!m || !m.alive || (m.wb && !ch)) { o.at = t; o.off = 1; } }
      const p = late >= 0 ? 1 : clamp((t - o.t0) / Math.max(0.01, o.at - o.t0), 0, 1), a = late > 0 ? Math.pow(1 - late / o.fade, 1.4) * (o.off ? 0.5 : 1) : 1, host = o.mark ? 0 : 1, c = o.mark ? 0xffb060 : HAZ, pu = o.mark ? 0 : 0.5 + 0.5 * Math.sin(now * (6 + p * 12));
      if (o.kind === 'circle') ZN.circle(o.x, o.z, o.r, p, c, a, host, now, pu); else if (o.kind === 'cone') ZN.cone(o.x, o.z, o.f, o.r, o.half, p, c, a, host, now, pu); else ZN.lane(o.x, o.z, o.f, o.len, o.half, 1, p, c, a, host, now, pu);
    }
    for (let n = 0; n < world.ents.length; n++) {
      const e = world.ents[n]; if (!e.alive) continue;
      if (e.fuseAt && nearHero(e.x, e.z)) { const total = 16, left = Math.max(0, e.fuseAt - t); ZN.circle(e.x, e.z, e.fuse.radius, 1 - left / total, HAZ, 0.6 + 0.4 * (1 - left / total), 1, now, left < 4 ? 0.5 + 0.5 * Math.sin(now * 20) : 0); PS.imm(SP.clock, e.x, headY(e) + 0.4, e.z, 0.8 + (left < 4 ? 0.14 * Math.sin(now * 20) : 0), 0.8, -now * 2, 0xffffff, 1, 0); }
      const cs = e.casting; if (!cs || !cs.ab || !cs.ab.radius || cs.ab.heal || cs.ab.resurrect || e.team === hero.team) continue;
      if (!(cs.ab.damage || cs.ab.cc || cs.ab.debuff)) continue;
      const a = cs.ab.target === 'enemy' && cs.targetId != null ? ent(cs.targetId) || e : e; if (!nearHero(a.x, a.z)) continue;
      const p = clamp(1 - (cs.endsAt - t) / Math.max(0.1, cs.ab.cast || 1), 0, 1); ZN.circle(a.x, a.z, cs.ab.radius, p, HAZ, 1, 1, now, 0.5 + 0.5 * Math.sin(now * (6 + p * 12)));
    }
    for (const m of MK) if (m.on) ZN.circle(m.x, m.z, m.r, 1, m.c, clamp((1 - m.t / m.life) * 1.6, 0, 1), 0, now);
  }

  // ---------------------------------------------------------------- weapon powers, ropes across an aisle, flasks, things drunk
  const PROC = { MARKDOWN: [SP.ptag, 0xff6a40], 'WELCOME BACK': [SP.smile, 0xffd83a], EXPIRED: [SP.milk, 0xa8d838], LIFTED: [SP.fist, 0xb080ff], OVERRIDE: [SP.stamp, 0x5ab8ff], 'NOT ON THE LIST': [SP.clip, 0xff4a30], 'ROUND UP': [SP.coin, COL.gold], RETURNS: [SP.receipt, 0xffffff], 'PRICE CHECK': [SP.barcode, 0xff4a40] };
  const PWR = { markdown: 'MARKDOWN', welcome_back: 'WELCOME BACK', expired: 'EXPIRED', lifted: 'LIFTED', override: 'OVERRIDE', not_on_the_list: 'NOT ON THE LIST', round_up: 'ROUND UP', returns: 'RETURNS', price_check: 'PRICE CHECK' };
  function onProc(ev) {
    const e = ent(ev.id) || ent(ev.src); if (!e || !nearHero(e.x, e.z)) return; const s = PROC[PWR[ev.power]] || [SP.star, COL.gold], x = e.x, z = e.z, y = headY(e) + 0.6;
    const i = spr(s[0], x, y, z, 0, 0.6, 0, 0.9, 0.4, 1.25, 0xffffff, s[0] === SP.stamp || s[0] === SP.barcode ? s[1] : 0xffffff, 1, 0); PS.grow[i] = 8; PS.fin[i] = 0; PS.fout[i] = 0.25; PS.fol[i] = e.id;
    const r = spr(SP.rays, x, y, z, 0, 0, 0, 0.6, 1, 2.8, s[1], s[1], 0.8, 0.3); PS.vr[r] = 2; PS.fol[r] = e.id; ringB(x, chestY(e), z, 0.5, 2.6, s[1], 0.3, 0.9); sparks(x, chestY(e), z, 6, 0xffffff, s[1], 6, 0.1, 0.35);
    if (s[0] === SP.coin) debris(x, y - 0.4, z, 5, SP.coin, COL.gold, 3, 0.24); else if (s[0] === SP.receipt || s[0] === SP.ptag) card(s[0], x, y - 0.4, z, 3, 2.6, 3.4, 0.4, 1.2);
  }
  function onRope(ev) {
    if (!nearHero(ev.x1, ev.z1, 60)) return; const n = Math.max(2, Math.round(Math.hypot(ev.x2 - ev.x1, ev.z2 - ev.z1) / 2)), life = ev.dur || 4;
    for (let k = 0; k <= n; k++) { const u = k / n; SD.throw('post', SP.white, ev.x1 + (ev.x2 - ev.x1) * u, 3, ev.z1 + (ev.z2 - ev.z1) * u, 0, -28, 0, 1.2, 0xffc23c, life, { rx: 0, ry: 0, rz: 0, spin: 0, grav: 0, rest: 0, bnc: 0 }); if (k) RB.path({ x0: ev.x1 + (ev.x2 - ev.x1) * (k - 1) / n, z0: ev.z1 + (ev.z2 - ev.z1) * (k - 1) / n, x1: ev.x1 + (ev.x2 - ev.x1) * u, z1: ev.z1 + (ev.z2 - ev.z1) * u, y0: 1.3, y1: 1.3, st: RS.velvet, c: 0xc4122e, c2: 0xff8090, w: 0.1, sag: 0.3, life, delay: 0.12, fade: 0.08 }); }
  }
  function onFlask(ev) { const x = ev.x, z = ev.z, c = 0xff9a30; burst(x, 0.8, z, 2.6, c, 0.22); splash(x, 0.7, z, 2.6, c); mark(x, z, ev.r || 3, c, 0.5); ringG(x, z, 0.6, (ev.r || 3) * 2.1, c, 0.4, 0.9); debris(x, 0.6, z, 8, SP.shard, 0xd8f4ff, 5, 0.22); spray(x, 0.8, z, 0, 0, 10, c, 5, 0.2); puffs(x, 0.6, z, 4, 0xe8d0a8, 1.6, 0.7, 1, 0.8); shake(0.15, x, z); lamp(x, 1, z, c, 0.8); }
  function onConsumable(ev) {
    const e = ent(ev.id); if (!e) return; const x = e.x, z = e.z, s = String(ev.effect || ''), c = /heal|hp|health/.test(s) ? 0xff6a7a : /power|mana|energy|resource/.test(s) ? 0x5ab0ff : /speed|haste/.test(s) ? 0x5ff0ee : 0xffd24a;
    RB.arc({ e, f: 0, y: 0.1, r0: 0.6, r1: 1.15, a0: 0, a1: 10, c, c2: 0xffffff, st: RS.smear, life: 0.7, sw: 0.6, rise: 1.9 }); ringG(x, z, 0.6, 3.6, c, 0.4, 0.85); for (let k = 0; k < amt(8); k++) { const i = spr(SP.bubble, x + rs(0.6), rnd(0.2, 1.2), z + rs(0.6), 0, rnd(1.2, 2.4), 0, rnd(0.6, 1), 0.16, 0.34, 0xffffff, c, 1, 0.2); PS.fol[i] = e.id; PS.age[i] = -rnd(0.2); } react(e, 0.35, c, 0, 0, 0.08);
  }
  function onEvent(ev, late) {
    rel = 1;
    switch (ev.type) {
      case 'fn': rel = ev.rel; ev.fn(); break;
      case 'dmg': onDmg(ev, late); break;
      case 'ground': ground.event(ev); break;
      case 'heal': onHeal(ev, late); break;
      case 'cc': onCC(ev, late); break;
      case 'ccEnd': onCCEnd(ev); break;
      case 'text': onText(ev); break;
      case 'use': onUse(ev); break;
      case 'cast': onCast(ev); break;
      case 'death': onDeath(ev); break;
      case 'arc': onArc(ev); break;
      case 'telegraph': onTelegraph(ev); break;
      case 'proc': onProc(ev); break;
      case 'rope': onRope(ev); break;
      case 'flask': if (nearHero(ev.x, ev.z)) onFlask(ev); break;
      case 'consumable': onConsumable(ev); break;
      case 'summon': onSummon(ev); break;
      case 'resurrect': { const e = ent(ev.id); if (e) { resFx(e.x, e.z, e); num('RESURRECTED', 'heal', e.x, headY(e) + 0.4, e.z, 1.6, 50, 1.6, 1); } break; }
      case 'levelup': { const e = ent(ev.id); if (e?.alive && nearHero(e.x, e.z)) levelUpFx(e); break; }
      case 'shake': shake(ev.v, ev.x, ev.z); break;
      default: break;
    }
    rel = 1;
  }
  // the game log tells of quests, crafts and chapters: celebrate the big ones
  let logN = null, logRef = null;
  function watchLog() {
    const L = G.log; if (!Array.isArray(L)) return; const last = L[L.length - 1];
    if (logRef === null) { logRef = last || {}; return; } if (last === logRef || !last) return;
    let i = L.length - 1, best = ''; const P = { chapter: 5, quest: 4, master: 3, craft: 2, learn: 1, accept: 1 };
    for (let n = 0; i >= 0 && L[i] !== logRef && n < 12; i--, n++) { const m = String(L[i].msg || L[i].text || ''); const k = /^New chapter/.test(m) ? 'chapter' : /^Quest complete|complete: \+|is cleared: /.test(m) ? 'quest' : /^Crafted .*MASTERWORK/i.test(m) ? 'master' : /^Crafted |works? the piece/.test(m) ? 'craft' : /^Learned /.test(m) ? 'learn' : /^Quest accepted|^Accepted: /.test(m) ? 'accept' : ''; if (k && P[k] > (P[best] || 0)) best = k; }
    logRef = last; if (best) moment(best);
  }

  // where a fallen hero's body lies: chars.js tips it over from the feet, and its ground shadow follows the hips
  const lie = { x: 0, z: 0, a: 0 };
  function bodyAt(e) {
    lie.x = e.x; lie.z = e.z; lie.a = 0;
    const o = objOf(e.id), b = o && o.userData.char && o.userData.char.blob;
    if (b) { b.getWorldPosition(_v); const dx = _v.x - e.x, dz = _v.z - e.z; if (dx * dx + dz * dz > 0.02) { lie.x = e.x + dx * 1.12; lie.z = e.z + dz * 1.12; lie.a = Math.atan2(dx, dz); } }
    return lie;
  }

  // ---------------------------------------------------------------- fire breath: a stream of flame, not a stamp
  // Each breath is an emitter along the cone chosen at release for most of a second. A puff is a soft tongue
  // that leaves hot and pale, swells as it slows and dies deep red, with a white-hot heart near the mouth,
  // embers thrown past the end and dark smoke rolling up off the far side: layers that cover each other, so
  // the cone has depth instead of being a flat fan.
  const BR = []; for (let i = 0; i < 3; i++) BR.push({ on: false, t: 0, dur: 0.85, id: -1, x: 0, z: 0, f: 0, r: 8, em: 0, n: 0 });
  const FIRE_K = 0.325;   // how far a puff gets per unit of launch speed (drag 2.2 over its life)
  function breath(ev) {
    let b = BR[0]; for (let i = 0; i < BR.length; i++) if (!BR[i].on) { b = BR[i]; break; }
    b.on = true; b.t = 0; b.id = ev.id; b.x = ev.x; b.z = ev.z; b.f = ev.face || 0; b.r = ev.range || 8; b.em = 0; b.n = 0;
    b.team = ent(ev.id)?.team;
    b.spread = ev.halfAngle || 0.6;
    // Launch the leading edge from the mouth. Invert the same drag used by the pool
    // so the leading embers reach the edge of the cone on the impact beat.
    b.lead = ev.windup || 0.5;   // a tongue burns out soon after it gets there, so the fire stops at the cone's edge
    b.travel = ev.windup ? (1 - Math.exp(-2.2 * ev.windup)) / 2.2 : FIRE_K;
    for (let k = 0; k < 18; k++) flame(b);
  }
  // one puff; pre = how far through its flight it starts (0 = at the mouth)
  function flame(b, pre = 0) {
    const e = ent(b.id), br = e ? bodyR(e) : 2, h = e ? tall(e) : 4;
    const a = b.f + rs(b.spread) * rnd(0.35, 1), sn = Math.sin(a), cs = Math.cos(a);
    const life = clamp(b.lead * rnd(1.15, 1.45), 0.36, 0.75), reach = (b.r - br * 0.9) * rnd(0.45, 0.92), v0 = reach / b.travel, t0 = pre * life;
    const my = h * 0.36, vy0 = (rnd(0.5, 1.5) - my) / FIRE_K;
    const adv = (1 - Math.exp(-2.2 * t0)) / 2.2, vk = Math.exp(-2.2 * t0);
    const x = b.x + Math.sin(b.f) * br * 0.9 + sn * v0 * adv, z = b.z + Math.cos(b.f) * br * 0.9 + cs * v0 * adv, y = my + vy0 * adv;
    const put = (i, grav) => { PS.age[i] = t0 * (PS.life[i] / life); PS.drag[i] = 2.2; PS.grav[i] = grav; return i; };
    const big = 1.3 + reach * 0.2, n = b.n++;   // a tongue at the far end stops on the edge that burns
    // the body of the fire
    let i = put(spr(n & 1 ? SP.fire1 : SP.fire3, x, y, z, sn * v0 * vk, vy0 * vk, cs * v0 * vk, life, 0.7, big, 0xff8a20, 0xa81404, 0.9, 0.05), 1); PS.hot[i] = 0.72;
    PS.rot[i] = rs(0.5) - (n & 2 ? 0 : 0.5); PS.vr[i] = rs(1.6); PS.asp[i] = n & 2 ? 1.2 : 1; PS.grow[i] = 1.7; PS.fin[i] = 0.06; PS.fout[i] = 0.5; PS.er[i] = 1;   // every other tongue mirrored
    // its white-hot heart, close to the mouth
    if (n % 2 === 0) { i = put(spr(SP.glow, x, y, z, sn * v0 * vk * 0.82, vy0 * vk, cs * v0 * vk * 0.82, life * 0.62, 0.5, big * 0.7, 0xfff4c0, 0xff9a18, 0.62, 1), 1.5); PS.fin[i] = 0.05; PS.fout[i] = 0.7; }
    // smoke that only shows once the puff has slowed and cooled
    if (n % 3 === 0) { i = put(spr(SP.smoke, x, y, z, sn * v0 * vk * 0.62, vy0 * vk, cs * v0 * vk * 0.62, life * 1.7, 0.7, big * 1.05, 0x5a4a46, 0x32282c, 0.45, 0), 2.4); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(0.9); PS.fin[i] = 0.42; PS.fout[i] = 0.5; PS.grow[i] = 1.6; }
    // embers thrown past the end
    if (n % 2 === 1) { i = put(spr(SP.spark, x, y, z, sn * v0 * vk * rnd(1, 1.3), vy0 * vk + rnd(0, 3), cs * v0 * vk * rnd(1, 1.3), life * rnd(1.1, 1.7), 0.17, 0.05, 0xfff0b0, 0xff5a10, 1, 1), -3); PS.mode[i] = 1; PS.str[i] = 0.03; PS.drag[i] = 1.5; PS.fout[i] = 0.5; }
  }
  function stepBreath(dt) {
    for (let k = 0; k < BR.length; k++) {
      const b = BR[k]; if (!b.on) continue;
      b.t += dt; if (b.t >= b.dur) { b.on = false; continue; }
      const e = ent(b.id);
      if (!e?.alive || e.team !== b.team || e.evading || e.state === 'evade') { b.on = false; continue; }
      // A turn after release must not sweep the visible flame outside the aimed cone.
      const u = b.t / b.dur, env = Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.22), fl = 0.85 + 0.15 * Math.sin(now * 37) * Math.sin(now * 23);
      b.em += dt * 150 * env * Math.max(0.6, qk); const n = Math.floor(b.em); b.em -= n;
      for (let q = 0; q < n; q++) flame(b, Math.random() * 0.06);
      // the light it throws: on the ground under the cone and on the breather's face
      const br = e ? bodyR(e) : 2, h = e ? tall(e) : 4, sn = Math.sin(b.f), cs = Math.cos(b.f);
      PD.immFlat(DC.disc, b.x + sn * b.r * 0.58, 0.066, b.z + cs * b.r * 0.58, b.r * 1.15, b.r * 1.7, b.f, 0xff5a10, 0.3 * env * fl, 1);
      PS.imm(SP.glow, b.x + sn * br * 0.95, h * 0.36, b.z + cs * br * 0.95, 3.2 * fl, 3.2 * fl, 0, 0xffb040, 0.55 * env, 1);
      PS.imm(SP.flare, b.x + sn * br * 0.95, h * 0.36, b.z + cs * br * 0.95, 2.6 * fl, 2.6 * fl, now * 2, 0xffe6a0, 0.5 * env, 1);
      feel.addTrauma(dt * 1.6 * nearK(b.x, b.z), 0.22);   // a low rumble while it roars
    }
  }

  // ---------------------------------------------------------------- per-frame status visuals
  const SLOT = [0, 0.72, -0.72, 1.44, -1.44];
  const OC = {};   // context for the cast and held looks (reused)
  let tickSeed = 0; const tick = rate => { tickSeed++; return Math.random() < rate * OC.dt * tickK; };
  OC.tick = tick; OC.grow = d => { const u = clamp((now - OC.t0) / d, 0, 1); return u < 1 ? 1 - Math.pow(1 - u, 3) + 0.18 * Math.sin(u * Math.PI) : 1; };
  const SEEN = new WeakMap();
  function ctxOf(e, dt, h, br) { OC.id = e.id; OC.e = e; OC.x = e.x; OC.z = e.z; OC.h = h; OC.cy = h * 0.56; OC.br = br; OC.dt = dt; OC.rx = _right.x; OC.rz = _right.z; OC.f = e.face || 0; OC.near = true; OC.target = null; OC.src = null; OC.p = 0; return OC; }
  // an icon over the head on its own dark-rimmed disc, side by side with the others: readable at a glance in a crowd
  let slN = 0; const ICONQ = [];
  function badge(cell, c, rot = 0, s = 1) { if (slN < 5) { const q = ICONQ[slN] || (ICONQ[slN] = {}); q.cell = cell; q.c = c; q.rot = rot; q.s = s; slN++; } }
  function flushBadges(x, y, z, k) { for (let n = 0; n < slN; n++) { const q = ICONQ[n], o = (n - (slN - 1) / 2) * 0.66 * k; PS.imm(q.cell, x + _right.x * o, y, z + _right.z * o, 0.72 * k * q.s, 0.72 * k * q.s, q.rot, q.c, 1, 0); } slN = 0; }
  // A whole pack slowed at once: the first nine keep the full dressing (tape, rope, jam), the rest wear a thin ring
  // in the same colour and the same badge, so the monsters under it stay readable. The target always has it all.
  const FULL = new WeakSet(); let fullN = 0, fullLast = 0;
  function dressed(fx, e) { if (FULL.has(fx)) { fullN++; return true; } if (e === G.target) return true; if (fullLast >= 9) return false; FULL.add(fx); fullLast++; fullN++; return true; }
  function statuses(dt) {
    const ents = world.ents, t = world.t, rx = _right.x, rz = _right.z; rel = 1; fullLast = fullN; fullN = 0;
    for (let n = 0; n < ents.length; n++) {
      const e = ents[n]; if (e.despawn) continue;
      const R = recs.get(e.id); if (!R) continue;
      const dxh = e.x - hero.x, dzh = e.z - hero.z, d2 = dxh * dxh + dzh * dzh;
      let tr = 0, tg = 0, tb = 0;
      if (d2 < 30 * 30) {
        const x = e.x, z = e.z;
        if (e.alive) {
          const h = tall(e), up = liftOf(e), hy = h + 0.3 + up, cy = h * 0.56 + up, br = bodyR(e), cc = e.cc, bk = clamp(0.85 + br * 0.25, 0.95, 1.7);
          slN = 0; tickK = (e === hero ? 1 : 0.7) * qk;
          if (cc) {
            if (visibleEffect(cc.stun)) {
              for (let k = 0; k < 4; k++) { const a = now * 5.5 + k * TAU / 4; PS.imm(SP.star, x + Math.cos(a) * (br * 0.8 + 0.15), hy + 0.12 + Math.sin(a * 2) * 0.05, z + Math.sin(a) * (br * 0.8 + 0.15), 0.46 * bk, 0.46 * bk, a, 0xffe14a, 1, 0); }
              RB.coil(x, z, hy + 0.1, hy + 0.1, br * 0.8 + 0.15, 1, 0.05, RS.energy, 0xffd040, 0xffffff, 0.7, 1, now * 5.5, 0);
              const p = 0.07 + 0.05 * Math.sin(now * 14); tr += p; tg += p * 0.85; tb += p * 0.2;
            }
            if (visibleEffect(cc.mez) && cc.mez.sleep) {      // asleep (Sweet Dreams): no spirals, just Zs, one after the other
              PD.immFlat(DC.disc, x, 0.06, z, br * 4, br * 4, 0, 0xb890ff, 0.5, 0.2);
              for (let k = 0; k < 3; k++) { const q = (now * 0.45 + k / 3) % 1, a = Math.min(1, q * 5) * Math.min(1, (1 - q) * 3); PS.imm(SP.zzz, x + 0.15 + q * 0.55 + Math.sin(now * 2 + k * 2) * 0.06, hy + 0.1 + q * 1.1, z, (0.4 + q * 0.5) * bk, (0.4 + q * 0.5) * bk, 0.12 * Math.sin(now * 1.6 + k), 0xf2e8ff, a, 0); }
              tr += 0.05; tg += 0.03; tb += 0.12;
            } else if (visibleEffect(cc.mez)) {
              PS.imm(SP.spiral, x, hy + 0.45, z, 1.15 * bk, 1.15 * bk, -now * 4.5, 0xff8ae8, 1, 0); slN += 0;
              PD.immFlat(DC.spiral, x, 0.06, z, br * 4, br * 4, now * 1.6, 0xe070ff, 0.75, 0.25);
              if (Math.random() < dt * 1.6) { const i = spr(SP.zzz, x + 0.3, hy + 0.7, z, 0.25, 0.7, 0, 1.2, 0.25, 0.62, 0xffffff, 0xf0a0ff, 1, 0); PS.fin[i] = 0.2; PS.fol[i] = e.id; }
              tr += 0.14; tg += 0.03; tb += 0.2;
            }
            for (const kind of ['root', 'snare']) if (visibleEffect(cc[kind])) {
              const fx = cc[kind], how = originOf(e, kind, fx), o = ctxOf(e, dt, h, br); let t0 = SEEN.get(fx); if (t0 === undefined) SEEN.set(fx, t0 = now); o.t0 = t0; o.src = fx.src != null ? ent(fx.src) : null;
              if (!how && !HOW.has(fx) && now - t0 < 0.12) continue;
              const lite1 = !dressed(fx, e);
              if (lite1) PD.immFlat(DC.ring, x, 0.061, z, br * 3.2, br * 3.2, e.id, ABILITY[how]?.c || 0x9fe4ff, 0.9, 0.1);
              else if (SK.held[how]) SK.held[how](o);
              else if (how === 'web' || how === 'net_throw') { PD.immFlat(DC.frost, x, 0.062, z, br * 4.4, br * 4.4, e.id, 0xf4f4f4, 0.95, 0); for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + e.id; RB.strand(x + Math.cos(a) * br * 1.7, 0.05, z + Math.sin(a) * br * 1.7, x + Math.cos(a) * br * 0.5, h * (0.35 + 0.12 * (k & 1)), z + Math.sin(a) * br * 0.5, 0.035, RS.rope, 0xf4f4f0, 0xffffff, 1, 1, 0, 0.08, 0, 0, 0, 5); } }
              else if (how === 'frostbolt' || how === 'freeze') { PD.immFlat(DC.frost, x, 0.062, z, br * 4, br * 4, 0.4 + e.id, 0xb8ecff, 0.95, 0.15); for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + e.id; SD.imm('shard', SP.white, x + Math.cos(a) * br, 0.16 * h, z + Math.sin(a) * br, 0.8, 0.36 * h, 0.8, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4, 0xa8e8ff); } tb += 0.16; tg += 0.08; }
              else if (how === 'slow_spit') { PD.immFlat(DC.splatB, x, 0.062, z, br * 4.4, br * 4.4, e.id, 0xc8c040, 0.95, 0); if (tick(3)) { const i = spr(SP.goo, x + rs(br), 0.3, z + rs(br), 0, 0.3, 0, 0.6, 0.14, 0.3, 0xd8d048, 0xd8d048, 1, 0); PS.fout[i] = 0.2; } }
              else if (kind === 'root') { PD.immFlat(DC.vines, x, 0.065, z, br * 4.2, br * 4.2, 0.25 * Math.sin(now * 0.8) + e.id, 0x74d455, 1, 0); for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.6 + e.id, sw = Math.sin(now * 2.2 + k * 1.7) * 0.1, s = clamp(h * 0.42, 0.5, 1.4); PS.imm(SP.vine, x + Math.cos(a) * br * 0.85, s * 0.5, z + Math.sin(a) * br * 0.85, s * (k % 2 ? -1 : 1), s, sw, 0x7bdc5a, 1, 0); } tg += 0.1; }
              else { for (let k = 0; k < 2; k++) { const u = fr(now * 0.9 + k * 0.5); PD.immFlat(DC.arrows, x, 0.062, z, br * (4.4 - 1.8 * u), br * (4.4 - 1.8 * u), e.id, 0x9fe4ff, Math.sin(u * Math.PI) * 0.8, 0.1); } PD.immFlat(DC.ring, x, 0.061, z, br * 3, br * 3, 0, 0x9fe4ff, 0.8, 0.1); }
              if (kind === 'snare') badge(SP.snail, 0xffffff, 0, lite1 ? 0.7 : 0.95);
            }
            if (visibleEffect(cc.silence)) badge(SP.mute, 0xffffff, 0, 1.1);
            if (visibleEffect(cc.fear)) {
              badge(SP.fear, 0xe0c8ff, Math.sin(now * 22) * 0.14, 1.15);
              if (tick(9)) { const i = spr(SP.smoke, x + rs(0.3), rnd(0.3, cy * 1.5), z + rs(0.3), 0, 0.5, 0, 0.6, 0.6, 1.2, 0x6a4aa0, 0x3a2060, 0.8, 0); PS.rot[i] = rnd(TAU); }
              if (tick(4)) { const i = spr(SP.drop, x + rs(0.3), hy, z + rs(0.3), rs(1.5), 2.5, rs(1.5), 0.5, 0.18, 0.12, 0xb8e0ff, 0xb8e0ff, 1, 0); PS.grav[i] = -12; }
              tr += 0.1; tb += 0.16;
            }
          }
          if (e.casting && e.casting.ab) {
            const ab = e.casting.ab, st = styleOf(ab.id, ab), c = st.c, p = clamp(1 - (e.casting.endsAt - t) / Math.max(0.1, ab.cast || 1), 0, 1), o = ctxOf(e, dt, h, br), own = SK.cast[ab.id]; o.p = p; o.target = e.casting.targetId != null ? ent(e.casting.targetId) : null;
            if (own) own(o);
            else {
              const d = (2.4 + p) * Math.max(1, br / 0.55); PD.immFlat(DC.ring, x, 0.06, z, d, d, now * (1.2 + p * 2.4), c, 0.6 + 0.4 * p, 0.15); PD.immFlat(DC.disc, x, 0.058, z, d * (0.3 + 0.7 * p), d * (0.3 + 0.7 * p), 0, c, 0.35, 0.4);
              for (let k = 0; k < 3; k++) { const a = now * (3 + 5 * p) + k * TAU / 3, r = br * (1.6 - 0.5 * p); RB.strand(x + Math.cos(a) * r, cy * 0.6, z + Math.sin(a) * r, x + Math.cos(a + 1) * r * 0.6, cy * 1.7, z + Math.sin(a + 1) * r * 0.6, 0.07, RS.energy, c, 0xffffff, 0.5 + 0.5 * p, 1, 0.2, 0, 0, 0, k, 6); }
              const s = 0.5 + 0.8 * p; PS.imm(SP.glowK, x, hy + 0.35, z, s * 1.6, s * 1.6, 0, c, 0.9, 0.3); PS.imm(st.head != null && st.head !== SP.dot ? st.head : SP.sparkle, x, hy + 0.35, z, s, s, now * 3, 0xffffff, 1, 0.2);
              if (tick(12 + 20 * p)) { const a = rnd(TAU), rr = rnd(1, 1.7) * Math.max(1, br), yy = rnd(0.1, h * 1.2), i = spr(SP.dot, x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr, -Math.cos(a) * rr * 2.6, (hy - yy) * 2.6, -Math.sin(a) * rr * 2.6, 0.36, 0.2, 0.05, 0xffffff, c, 0.95, 0.6); PS.fin[i] = 0.25; PS.fout[i] = 0.2; PS.fol[i] = e.id; }
            }
            const k = 0.04 + 0.07 * p; tr += cR(c) * k; tg += cG(c) * k; tb += cB(c) * k;
            const dead = ab.resurrect && o.target; 
            if (dead && !dead.alive) {
              const B = bodyAt(dead), bx = B.x, bz = B.z, q = 2.4 + 1.6 * p;
              PD.immFlat(DC.rune, bx, 0.062, bz, q, q, -now * (0.9 + p * 2.2), c, 0.6 + 0.4 * p, 0.2); PD.immFlat(DC.disc, bx, 0.06, bz, q * 1.2, q * 1.2, 0, c, 0.14 + 0.2 * p, 1);
              SD.immShell('wall', bx, 0, bz, now, 0.6 + 0.4 * p, 1.6 + 4.2 * p, 1.05, 0xffdc80, 0.35 + 0.6 * p, 1, 0.5);
              RB.strand(x, cy * 1.25, z, bx, 0.45, bz, 0.06, RS.rope, 0xf2c040, 0xfff0c0, 1, 1, 0, 0.3, 0.12, now * 4);
              if (tick(7 + 16 * p)) { const an = rnd(TAU), d = rnd(0.2, 1.1), i = spr(Math.random() < 0.35 ? SP.feather : SP.sparkle, bx + Math.cos(an) * d, rnd(0.2, 0.6), bz + Math.sin(an) * d, 0, rnd(0.9, 2.2), 0, rnd(0.7, 1.1), 0.34, 0.14, 0xffffff, c, 1, 0.3); PS.fin[i] = 0.2; PS.fout[i] = 0.5; PS.rot[i] = rnd(TAU); PS.vr[i] = rs(2); }
            }
          }
          const au = e.auras;
          if (au) for (let k = 0; k < au.length; k++) {
            const a = au[k], s = AURA[a.key];
            if (arrivals.get(a) > now) continue;
            if (!s) { if (a.dot && tick(4)) { const i = spr(SP.drop, x + rs(br * 0.7), rnd(cy * 0.6, cy * 1.4), z + rs(br * 0.7), 0, -0.4, 0, 0.6, 0.2, 0.14, a.dot.school === 'magic' ? 0xb060ff : 0xe03040, a.dot.school === 'magic' ? 0xb060ff : 0xe03040, 1, 0); PS.grav[i] = -5; } continue; }
            const c = s.c;
            switch (s.k) {
              case 'shield':
                if (a.key === 'hold_the_line') { const m = 6, rr = br + 0.62; for (let q = 0; q < m; q++) { const an = now * 0.5 + q * TAU / m, bn = an + TAU / m; SD.imm('post', SP.white, x + Math.cos(an) * rr, 0, z + Math.sin(an) * rr, 0.7, 0.72, 0.7, 0, 0, 0, 0xffc23c); RB.strand(x + Math.cos(an) * rr, 0.76, z + Math.sin(an) * rr, x + Math.cos(bn) * rr, 0.76, z + Math.sin(bn) * rr, 0.055, RS.velvet, 0xc4122e, 0xff8090, 1, 1, 0, 0.2, 0, 0, 0, 6); } }
                else for (let q = 0; q < 3; q++) { const an = now * 1.8 + q * TAU / 3; PS.imm(SP.shield, x + Math.cos(an) * (br + 0.5), cy + 0.1 * Math.sin(now * 3 + q), z + Math.sin(an) * (br + 0.5), 0.6 * bk, 0.6 * bk, 0, c, 1, 0); }
                SD.immShell('dome', x, 0, z, 0, br + 0.75, h * 1.25, 1, c, 0.32 + 0.05 * Math.sin(now * 3), 1, 0.4); tr += cR(c) * 0.05; tg += cG(c) * 0.05; tb += cB(c) * 0.05; break;
              case 'guard': {
                badge(SP.shield, c); const gd = a.src != null && a.src !== e.id ? ent(a.src) : null;
                if (gd && gd.alive) { const d = Math.hypot(gd.x - x, gd.z - z), on = d <= 6; if (d < 30) RB.strand(gd.x, chestY(gd), gd.z, x, cy, z, 0.08, RS.velvet, on ? 0xc4122e : 0x5a4a50, on ? 0xffa0a0 : 0x8a8a8a, on ? 1 : 0.6, 1, 0, 0.35, 0.05, now * 2); if (on) SD.immShell('dome', x, 0, z, 0, br + 0.5, h * 1.15, 1, c, 0.35, 1, 0.4); }
                break;
              }
              case 'rage': {
                const b = s.big ? 1.6 : 1;
                if (tick(9 * b)) { const i = spr(Math.random() < 0.5 ? SP.fire1 : SP.fire3, x + rs(br), rnd(0.2, cy), z + rs(br), 0, rnd(1.4, 2.4), 0, rnd(0.35, 0.55), 0.4 * b, 1 * b * bk, 0xff8a20, 0xb81806, 0.95, 0.12); PS.fol[i] = e.id; PS.fout[i] = 0.7; PS.rot[i] = rs(0.3); }
                if (a.key === 'frenzy' && tick(5)) { const sd = Math.random() < 0.5 ? -1 : 1, i = spr(SP.smoke, x + sd * rx * 0.25, cy * 1.6, z + sd * rz * 0.25, sd * rx * 3.4, 1, sd * rz * 3.4, 0.5, 0.25, 0.9, 0xffffff, 0xd8d0e0, 0.85, 0); PS.drag[i] = 4; PS.fol[i] = e.id; }
                PD.immFlat(DC.ring, x, 0.058, z, br * 3.6 * b, br * 3.6 * b, now, c, 0.75 + 0.2 * Math.sin(now * 9), 0.2); tr += 0.1 * b; tg += 0.01; break;
              }
              case 'evade':
                if (tick(8)) { const sd = rs(1) > 0 ? 1 : -1, i = spr(SP.wisp, x, cy, z, rx * sd * 3, 0, rz * sd * 3, 0.32, h * 0.95, h * 0.8, 0xc8fbff, c, 0.55, 0.2); PS.fin[i] = 0.1; PS.drag[i] = 4; }
                PD.immFlat(DC.ring, x, 0.058, z, br * 3.2, br * 3.2, -now * 3, c, 0.6, 0.2); tr += cR(c) * 0.05; tg += cG(c) * 0.05; tb += cB(c) * 0.05; break;
              case 'stew':      // Slow Cooker: warm steam and small plus signs for as long as it heals
                PD.immFlat(DC.ring, x, 0.058, z, br * 3.2, br * 3.2, now * 0.5, c, 0.4 + 0.12 * Math.sin(now * 4), 0.15);
                if (tick(2.5)) { const i = spr(SP.curl, x + rs(br), rnd(0.4, cy), z + rs(br), 0, rnd(0.8, 1.3), 0, rnd(0.8, 1.2), 0.35, 0.85, 0xffffff, c, 0.75, 0.1); PS.asp[i] = 1.3; PS.fol[i] = e.id; PS.fin[i] = 0.2; }
                if (tick(2)) { const i = spr(SP.plus, x + rs(br * 1.2), 0.3, z + rs(br * 1.2), 0, 1.6, 0, 0.9, 0.3, 0.18, 0xffffff, COL.heal, 1, 0); PS.fol[i] = e.id; }
                break;
              case 'up': for (let q = 0; q < 3; q++) { const an = now * 1.6 + q * TAU / 3, sh = q === 0 ? 'can' : q === 1 ? 'box' : 'jar'; SD.imm(sh, sh === 'can' ? SP.canlabel : sh === 'box' ? SP.board : SP.white, x + Math.cos(an) * (br + 0.5), cy + 0.12 * Math.sin(now * 3 + q * 2), z + Math.sin(an) * (br + 0.5), 0.3, 0.34, 0.3, 0.2, now * 2, 0.15, q === 2 ? 0xe04a4a : 0xffffff); } break;
              case 'chant': case 'song': {
                const ph = fr(now * 0.55 + e.id * 0.37), song = s.k === 'song', me = e === hero || a.src === e.id;
                if (me) PD.immFlat(DC.wave, x, 0.058, z, 1.5 + ph * 3.5, 1.5 + ph * 3.5, now * 0.3, c, (1 - ph) * (1 - ph) * 0.55, 0.3);
                PD.immFlat(DC.ring, x, 0.059, z, br * 3.8, br * 3.8, -now * 0.6, c, 0.6, 0.15);
                if (song && me) RB.coil(x, z, 0.55 + 0.06 * Math.sin(now * 3), 0.75, br + 0.55, 0.82, 0.2, RS.stave, c, 0xffffff, 0.95, 1, now * 1.1);
                if (tick(song ? 2.2 : 1.4)) { const i = spr(song ? SP.note : a.key === 'chant_safety' ? SP.hardhat : SP.horn, x + rs(0.8), hy - 0.2, z + rs(0.8), rs(0.5), 1.1, rs(0.5), 1.3, 0.3, 0.5, 0xffffff, song ? c : 0xffffff, 1, 0); PS.rot[i] = rs(0.4); PS.vr[i] = rs(1.2); PS.fin[i] = 0.15; PS.fol[i] = e.id; }
                break;
              }
              case 'bubble': SD.immShell('dome', x, 0, z, now * 0.2, br + 0.6, h * 1.22, 1, c, 0.4 + 0.07 * Math.sin(now * 9), 1, 0.35); if (a.key === 'store_credit') for (let q = 0; q < 4; q++) { const an = now * 1.6 + q * TAU / 4; SD.imm('card', SP.coupon, x + Math.cos(an) * (br + 0.62), cy + 0.2 * Math.sin(now * 2 + q), z + Math.sin(an) * (br + 0.62), 0.4, 0.4, 1, 0, Math.PI / 2 - an, 0, 0xffffff); } tr += cR(c) * 0.08; tg += cG(c) * 0.08; tb += cB(c) * 0.08; break;
              case 'mark': badge(a.key === 'called_out' ? SP.clip : a.key === 'price_gouge' ? SP.ptag : s.icon, s.icon === SP.arrow ? c : 0xffffff, s.down ? Math.PI : 0.06 * Math.sin(now * 4 + k)); break;
              case 'link': { const pet = e.petId != null ? ent(e.petId) : null; if (pet && pet.alive) RB.strand(x, cy, z, pet.x, chestY(pet), pet.z, 0.08, RS.chain, 0xffc060, 0xffffff, 0.95, 1, 0, 0.3, 0.05, now * 3); break; }
              case 'dot': {
                const D = DOTL[a.key]; if (D) badge(D[0], D[1], 0.08 * Math.sin(now * 5 + k), 0.9);
                if (tick(3.5)) { if (a.key === 'expired_goods' || a.key === 'poison_spit' || a.key === 'sting' || a.key === 'spore_puff') { const i = spr(SP.smokeB, x + rs(br * 0.7), rnd(cy * 0.5, cy * 1.4), z + rs(br * 0.7), 0, 0.7, 0, 0.9, 0.3, 0.8, c, dim(c, 0.6), 0.7, 0); PS.rot[i] = rnd(TAU); PS.fol[i] = e.id; } else { const i = spr(s.cell != null ? s.cell : SP.drop, x + rs(br * 0.7), rnd(cy * 0.6, cy * 1.5), z + rs(br * 0.7), 0, -0.4, 0, 0.8, 0.26, 0.2, c, c, 1, 0); PS.grav[i] = -6; if (s.cell == null) PS.bnc[i] = 2; } }
                tr += cR(c) * 0.04; tg += cG(c) * 0.04; tb += cB(c) * 0.04; break;
              }
            }
          }
          if (slN) flushBadges(x, hy + (cc && (visibleEffect(cc.mez)) ? 1.15 : 0.55) + 0.04 * Math.sin(now * 5 + e.id), z, bk);
          if (e.stealthed && tick(6)) { const i = spr(SP.smokeB, x + rs(0.4), rnd(0.1, cy), z + rs(0.4), 0, 0.4, 0, 0.8, 0.5, 1.1, 0x6a5a90, 0x2a2438, 0.6, 0); PS.rot[i] = rnd(TAU); }
          if (e.kind === 'monster') {
            if (e.boss || e.grubb) PD.immFlat(DC.ring, x, 0.057, z, br * 3.6, br * 3.6, now * 0.25, 0xffa040, G.floor?.gc && !e.casting && !ZT.list.length ? 0.34 : 0.6, 0.3);      // (in the Grand Closing's atrium it is quiet until a blow is announced)
            else if (e.champion) PD.immFlat(DC.ring, x, 0.057, z, br * 3.8, br * 3.8, now * 0.3, 0x6aa8ff, 0.65, 0.3);
            if (e.fleeT > 0 && tick(8)) { const i = spr(SP.drop, x + rs(0.3), hy - 0.3, z + rs(0.3), rs(1.5), 2.5, rs(1.5), 0.5, 0.18, 0.12, 0xb8e0ff, 0xb8e0ff, 1, 0); PS.grav[i] = -12; }
          }
        } else if (e.kind === 'bot' || e.kind === 'player') {
          // the PvP corpse marker: an outline round the body where it actually lies, the skull and the loot bag over it
          const B = bodyAt(e), bx = B.x, bz = B.z, bob = Math.sin(now * 2.4) * 0.07, pu = 1 + 0.04 * Math.sin(now * 3);
          PD.immFlat(DC.disc, bx, 0.058, bz, 2.5 * pu, 3.7 * pu, B.a, 0xc01818, 0.3 + 0.06 * Math.sin(now * 3), 0.8);
          PD.immFlat(DC.ring, bx, 0.06, bz, 2.2 * pu, 3.4 * pu, B.a, 0xff3a30, 0.95, 0.2);
          PS.imm(SP.glowK, bx, 1.3 + bob, bz, 1.6, 1.6, 0, 0xff3020, 0.7, 0.3); PS.imm(SP.skull, bx, 1.3 + bob, bz, 0.85, 0.85, 0, 0xfff0e8, 1, 0);
          PS.imm(SP.bag, bx + rx * 0.66, 0.98 + bob * 0.6, bz + rz * 0.66, 0.5, 0.5, 0.15, 0xffd24a, 1, 0);
        } else if (e.kind === 'ally' || e.kind === 'agent') {
          const B = bodyAt(e), pu = 1 + 0.04 * Math.sin(now * 2.5);
          PD.immFlat(DC.ring, B.x, 0.06, B.z, 2 * pu, 3.2 * pu, B.a, 0x9ad0ff, 0.8, 0.3); PS.imm(SP.plus, B.x, 1.15 + Math.sin(now * 2.5) * 0.08, B.z, 0.6, 0.6, 0, 0x9ad0ff, 1, 0);
        }
      }
      R.tr = tr * 0.55; R.tg = tg * 0.55; R.tb = tb * 0.55;   // a wash of colour, never a repaint
      applyObj(R, e, dt);
    }
    tickK = 1;
  }
  const DOTL = { tenderize: [SP.gavel, 0xffffff], expired_goods: [SP.milk, 0xffffff], late_fee: [SP.stamp, 0xc060ff], compound_interest: [SP.pct, 0x40e8b0], gnaw: [SP.drop, 0xe02038], drain: [SP.drop, 0xb060ff] };

  // ---------------------------------------------------------------- the world: loot, nodes, chests, hazards, target
  // what falls says how good it is before you read it: a glint, a beam, a taller beam with a seal, a pillar of tags
  function lootFx(dt) {
    const list = G.ground; lootFrame++; rel = 1;
    for (let n = 0; n < list.length; n++) {
      const g = list[n]; let L = lootRec.get(g);
      if (!L) {
        const it = g.item || {}, tier = RARITY_T[it.rarity] ?? 1;
        L = { x: g.x, z: g.z, t0: now, seen: 0, tier, c: RARITY_C[it.rarity] || 0xffffff, h: BEAM_H[tier] * (it.type === 'gear' ? 1 : 0.62) };
        lootRec.set(g, L); lootLive.push(L);
        if (worldAge > 0.3 && nearHero(g.x, g.z, 40)) {
          ringG(g.x, g.z, 0.3, 1.6 + tier * 0.7, L.c, 0.4, 0.9); if (tier >= 1) burst(g.x, 0.5, g.z, 0.9 + tier * 0.45, L.c, 0.2);
          if (tier >= 3) { sparks(g.x, 0.5, g.z, 4 + tier * 2, 0xffffff, L.c, 5, 0.1, 0.6, 0, 0, -6); RB.arc({ x: g.x, z: g.z, f: 0, y: 0.1, r0: 0.4, r1: 0.9, a0: 0, a1: 9, c: L.c, c2: 0xffffff, st: RS.smear, life: 0.7, sw: 0.6, rise: L.h * 0.6 }); }
          if (tier >= 4) for (let k = 0; k < 8; k++) SD.throw('card', SP.ptag, g.x, 0.6, g.z, rs(3), rnd(4, 7), rs(3), 0.36, lite(L.c, 0.4), 1.8, { flat: 1 });
          if (tier >= 5) { const i = spr(SP.rays, g.x, 1, g.z, 0, 0, 0, 1.1, 1.5, 6, 0xffe0a0, L.c, 0.9, 0.5); PS.vr[i] = 1.5; SD.shell('skirt', { x: g.x, z: g.z, y: 0.03, r0: 0.5, r1: 4, h0: 1.5, h1: 0.4, top: 1.1, c: L.c, a: 1, life: 0.7, add: 0.4 }); confetti(g.x, 0.8, g.z, 22, 9); lamp(g.x, 1, g.z, L.c, 1.2); shake(0.12, g.x, g.z); }
        } else L.t0 = now - 2;
      }
      L.seen = lootFrame;
      const dx = g.x - hero.x, dz = g.z - hero.z; if (dx * dx + dz * dz > 30 * 30) continue;
      const u = Math.min(1, (now - L.t0) / 0.45), pop = u < 1 ? 1 - Math.pow(1 - u, 3) + 0.3 * Math.sin(u * Math.PI) : 1, tier = L.tier, c = L.c, pulse = 0.5 + 0.5 * Math.sin(now * 3 + g.x * 1.3);
      PD.immFlat(DC.ring, g.x, 0.056, g.z, 1.05 + tier * 0.26, 1.05 + tier * 0.26, now * 0.6 + g.x, c, 0.6 + tier * 0.08, 0.15);   // an inked ring: the drop reads on pale stone
      if (tier >= 2) { PD.immFlat(DC.disc, g.x, 0.055, g.z, 1.4 + tier * 0.3, 1.4 + tier * 0.3, 0, c, 0.16 + tier * 0.05, 0.9); SD.immShell('wall', g.x, 0, g.z, now * 0.3, 0.17 + tier * 0.055, L.h * pop, 1.15, c, (0.5 + tier * 0.1) * (0.88 + 0.12 * pulse), 1, 0.35); }
      if (tier >= 4) { PD.immFlat(DC.rune, g.x, 0.057, g.z, 2.5, 2.5, now * 0.6, c, 0.95, 0.2); SD.immShell('wall', g.x, 0, g.z, -now * 0.5, 0.075, L.h * pop * 1.05, 1, lite(c, 0.6), 0.6, 1, 0.5); for (let k = 0; k < tier - 2; k++) { const a = now * 1.4 + k * TAU / (tier - 2), q = fr(now * 0.35 + k * 0.33); SD.imm('card', SP.ptag, g.x + Math.cos(a) * 0.6, 0.4 + q * L.h * 0.6, g.z + Math.sin(a) * 0.6, 0.3 * Math.sin(q * Math.PI), 0.3 * Math.sin(q * Math.PI), 1, 0, Math.PI / 2 - a, 0, lite(c, 0.45)); } }
      if (tier >= 1) { const ph = now * (0.6 + tier * 0.14) + g.x, v = fr(ph) / 0.5; if (v < 1) { const sd = Math.floor(ph), s = Math.sin(v * Math.PI) * (0.4 + tier * 0.1); PS.imm(SP.sparkle, g.x + (hash(sd, g.x, 1) - 0.5) * 0.7, 0.3 + hash(sd, g.z, 2) * (0.4 + tier * 0.12), g.z + (hash(sd, g.z, 3) - 0.5) * 0.5, s, s, v * 2, lite(c, 0.5), 1, 0.35); } }
      if (tier >= 2 && Math.random() < dt * (tier - 1) * 1.5) { const i = spr(SP.sparkle, g.x + rs(0.45), rnd(0.2, L.h * 0.5), g.z + rs(0.45), 0, rnd(0.6, 1.5), 0, 0.9, 0.34, 0.1, 0xffffff, c, 1, 0.4); PS.fin[i] = 0.3; }
    }
    for (let n = lootLive.length - 1; n >= 0; n--) {
      const L = lootLive[n]; if (L.seen === lootFrame) continue;
      lootLive[n] = lootLive[lootLive.length - 1]; lootLive.pop();
      if (!nearHero(L.x, L.z, 3.2)) continue;
      // picked up: the glint flies into the bag
      const ty = chestY(hero);
      for (let k = 0; k < 5; k++) { const T = 0.2 + k * 0.03, i = spr(SP.sparkle, L.x + rs(0.2), 0.4 + rs(0.2), L.z + rs(0.2), (hero.x - L.x) / T, (ty - 0.4) / T + 2, (hero.z - L.z) / T, T, 0.42, 0.2, 0xffffff, L.c, 1, 0.4); PS.fin[i] = 0; PS.fout[i] = 0.3; PS.grav[i] = -4 / T; }
      const f = ringB(hero.x, ty, hero.z, 0.3, 1.2 + L.tier * 0.25, L.c, 0.24, 0.8); PS.age[f] = -0.2; PS.fol[f] = hero.id;
      ringG(L.x, L.z, 1.4, 0.3, L.c, 0.25, 0.8, DC.ring);
    }
  }
  const glint = (x, y0, y1, z, spread, c, size, n, sp) => { const ph = now * sp + hash(x, z, n) * 3, u = fr(ph) / 0.6; if (u >= 1) return; const sd = Math.floor(ph), s = Math.sin(u * Math.PI) * size; PS.imm(SP.sparkle, x + (hash(sd, x, n) - 0.5) * spread, y0 + hash(sd, z, n + 3) * (y1 - y0), z + (hash(z, sd, n + 5) - 0.5) * spread, s, s, u * 1.5, c, 1, 0.45); };
  function worldFx(dt) {
    rel = 1;
    // gathering nodes: a glint on anything ready to pick, a burst when you pick it
    if (G.mode === 'field' && G.zone && G.zone.nodes) {
      const ns = G.zone.nodes; nodeTick -= dt; const check = nodeTick <= 0; if (check) nodeTick = 0.12;
      for (let n = 0; n < ns.length; n++) {
        const o = ns[n], dx = o.x - hero.x, dz = o.z - hero.z, d2 = dx * dx + dz * dz; if (d2 > 30 * 30) continue;
        let N = nodeRec.get(o);
        if (!N) { N = { ready: G.nodeReady(o) }; nodeRec.set(o, N); }
        else if (check) { const r = G.nodeReady(o); if (N.ready && !r && d2 < 25) gatherFx(o); N.ready = r; }
        if (!N.ready) continue;
        const K = NODE_LOOK[o.kind] || NODE_LOOK.ore, mush = o.kind === 'mushroom' && MUSH[o.tier - 1]; PD.immFlat(DC.ring, o.x, 0.055, o.z, K.wide, K.wide, now * 0.3, mush || K.ring, 0.42 + 0.14 * Math.sin(now * 2.2 + o.x), 0.3);
        for (let k = 0; k < 2; k++) glint(o.x, 0.35, 1.2, o.z, 1.1, mush || K.glint, 0.62, k, 0.85);
      }
    }
    // skinnable corpses glint too
    const cs = G.corpses;
    if (cs) for (let n = 0; n < cs.length; n++) { const o = cs[n]; if (nearHero(o.x, o.z, 30)) glint(o.x, 0.4, 0.7, o.z, 1, 0xffe2b0, 0.5, 1, 0.8); }
    // chests
    const ch = G.chests;
    if (ch) for (let n = 0; n < ch.length; n++) {
      const o = ch[n]; let N = chestRec.get(o);
      if (!N) { N = { open: !!o.opened }; chestRec.set(o, N); }
      if (o.opened && !N.open) { N.open = true; if (nearHero(o.x, o.z)) { const c = 0xffc83a; burst(o.x, 0.9, o.z, 2.8, c, 0.24); SD.shell('wall', { x: o.x, z: o.z, y: 0.3, r0: 0.5, r1: 1.2, h0: 0.8, h1: 3.6, c, a: 0.95, life: 0.9, add: 0.45 }); ringG(o.x, o.z, 0.6, 6, c, 0.5, 0.9); for (let k = 0; k < 16; k++) SD.throw('coin', SP.white, o.x, 0.9, o.z, rs(3), rnd(5, 9), rs(3), 0.24, 0xffc83a, rnd(1.4, 2.2)); debris(o.x, 0.7, o.z, 6, SP.shard, COL.wood, 4, 0.26, 0.9); confetti(o.x, 1, o.z, 16); rise(o.x, o.z, 10, SP.sparkle, 0xfff0a8, 1, 0.3, 1.2, 0.36, 1, -1, 0.4, 2.5); lamp(o.x, 1, o.z, c, 1); shake(0.15, o.x, o.z); } }
      if (o.opened || !nearHero(o.x, o.z, 30)) continue;
      PD.immFlat(DC.ring, o.x, 0.055, o.z, 2.6, 2.6, now * 0.3, 0xffc840, 0.55 + 0.15 * Math.sin(now * 2.5), 0.3);
      glint(o.x, 0.5, 1.3, o.z, 1.2, 0xffe890, 0.7, 4, 1.1); glint(o.x, 0.5, 1.3, o.z, 1.2, 0xffe890, 0.6, 7, 0.8);
    }
    // ground that hurts: flames where it burns, mildew where it is damp; the edge is the rules' edge either way
    const hz = world.hazards;
    if (hz) for (let n = 0; n < hz.length; n++) {
      const o = hz[n]; if (!nearHero(o.x, o.z)) continue; const left = o.until != null ? o.until - world.t : 9; if (left <= 0) continue;
      const damp = /damp|patch|mildew|wet/i.test(o.label || ''), k = clamp(left / 0.4, 0, 1), foe = !(hero && o.src === hero.id); let N = HZN.get(o); if (!N) HZN.set(o, N = { t0: now }); const g = clamp((now - N.t0) / 0.3, 0, 1);
      ZN.circle(o.x, o.z, o.r, 1, foe ? (damp ? 0xb0d020 : HAZ) : 0xffa040, k * (foe ? 0.85 : 0.6), foe ? 1 : 0, now, 0);
      if (damp) { PD.immFlat(DC.mildew, o.x, 0.07, o.z, o.r * 2.15 * g, o.r * 2.15 * g, o.x, 0x6a8a48, k, 0); if (Math.random() < dt * 4 * o.r * qk) { const a = rnd(TAU), d = Math.sqrt(Math.random()) * o.r * 0.9, i = spr(Math.random() < 0.4 ? SP.bubble : SP.smokeB, o.x + Math.cos(a) * d, 0.15, o.z + Math.sin(a) * d, 0, rnd(0.3, 0.9), 0, rnd(0.8, 1.4), 0.25, 0.8, 0xb8d880, 0x6a8a48, 0.75, 0); PS.rot[i] = rnd(TAU); } continue; }
      PD.immFlat(DC.scorch, o.x, 0.07, o.z, o.r * 2.3 * g, o.r * 2.3 * g, o.x, 0x2a1a14, 0.9 * k, 0);
      PD.immFlat(DC.disc, o.x, 0.071, o.z, o.r * 2.1, o.r * 2.1, 0, 0xff4a08, (0.22 + 0.08 * Math.sin(now * 7)) * k, 0.9);
      if (Math.random() < dt * 9 * o.r * qk * k) { const a = rnd(TAU), d = Math.sqrt(Math.random()) * o.r * 0.86, i = spr(Math.random() < 0.5 ? SP.fire1 : SP.fire3, o.x + Math.cos(a) * d, 0.45, o.z + Math.sin(a) * d, rs(0.3), rnd(1, 2), rs(0.3), rnd(0.45, 0.8), 0.7, 1.5, 0xff9428, 0xb81806, 1, 0.12); PS.fout[i] = 0.6; PS.fin[i] = 0.12; if (Math.random() < 0.5) PS.asp[i] = 1.25; PS.rot[i] = rs(0.2); }
      if (Math.random() < dt * 1.6 * o.r * qk) { const a = rnd(TAU), d = Math.random() * o.r * 0.8, i = spr(SP.smoke, o.x + Math.cos(a) * d, 1.1, o.z + Math.sin(a) * d, rs(0.3), rnd(1, 1.8), rs(0.3), rnd(1.2, 1.8), 0.7, 1.9, 0x6a5a58, 0x3a3038, 0.55, 0); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(0.7); PS.fin[i] = 0.3; PS.fout[i] = 0.6; }
      if (Math.random() < dt * 4 * o.r * qk) { const a = rnd(TAU), d = Math.random() * o.r, i = spr(SP.dot, o.x + Math.cos(a) * d, 0.3, o.z + Math.sin(a) * d, rs(0.5), rnd(2, 4), rs(0.5), 0.8, 0.13, 0.04, 0xffd080, 0xff5010, 1, 0.8); PS.drag[i] = 0.5; }
    }
    // the current target's ring
    const tg = G.target;
    if (tg && tg.alive && !tg.despawn && tg !== hero) {
      const foe = tg.team !== hero.team, d = bodyR(tg) * 3 + 0.6 + 0.1 * Math.sin(now * 5);
      PD.immFlat(DC.reticle, tg.x, 0.075, tg.z, d, d, now * (foe ? 1.1 : -0.7), foe ? 0xff4a3a : 0x6cf07a, 0.9, 0.15);
    }
    // click-to-move marker
    const mv = G.moveTo;
    if (mv !== lastMove) { lastMove = mv; if (mv && !mv.follow && !G.pending && worldAge > 0.2) { const i = ringG(mv.x, mv.z, 1.7, 0.4, 0xc8ffa8, 0.32, 0.95, DC.ring); PD.grow[i] = 1; const j = dec(DC.arrows, mv.x, mv.z, 0.32, 2.2, 0.9, 0xc8ffa8, 0xc8ffa8, 0.9, 0.15); PD.grow[j] = 1; } }
    // running dust under the hero
    if (hero.alive && hero.moving && !hero.stealthed && !G.haz?.under && !G.hop?.air && !(hero.wet > 0)) { stepT -= dt; if (stepT <= 0) { stepT = 0.2; const i = spr(SP.smokeB, hero.x + rs(0.15), 0.12, hero.z + rs(0.15), rs(0.3), 0.5, rs(0.3), 0.5, 0.25, 0.7, COL.dust, dim(COL.dust, 0.75), 0.5, 0); PS.rot[i] = rnd(TAU); PS.fin[i] = 0.1; } }
  }
  const HZN = new WeakMap();
  const MUSH = [0xffd8a0, 0xc8a0ff, 0x90ffc0, 0xff9a50, 0x90dcff];     // a mushroom patch glints by its tier
  function gatherFx(o) {
    const mush = o.kind === 'mushroom' && MUSH[o.tier - 1], herb = o.kind === 'herb' || o.kind === 'crop' || o.kind === 'fruit', c = mush || (NODE_LOOK[o.kind] || NODE_LOOK.ore).ring; rel = 1;
    if (o.kind === 'tree') { flutter(o.x, 2.6, o.z, 16, SP.leaf, 0x8ab058, 4.2, 0.3, 1.8); puffs(o.x, 0.3, o.z, 5, 0xb09a78, 1.6, 0.6); return; }      // (the blows and the fall: G.fx 'chop' and 'fell')
    if (mush) { chunks(o.x, 0.3, o.z, 5, 0x6a4a30, 3, 0.1); puffs(o.x, 0.35, o.z, 7, c, 1.3, 0.6); }      // a breath of spores, not splinters of rock
    else if (herb) { flutter(o.x, 0.6, o.z, 12, SP.leaf, 0x8ee060, 3.4, 0.28, 1.4); chunks(o.x, 0.3, o.z, 5, 0x6a4a30, 3, 0.1); puffs(o.x, 0.2, o.z, 3, 0x9a8a60, 1, 0.5); }
    else { for (let k = 0; k < 9; k++) SD.throw(k % 3 ? 'chunk' : 'shard', SP.white, o.x, 0.7, o.z, rs(4), rnd(3, 6), rs(4), k % 3 ? 0.2 : 0.4, k % 3 ? 0x8a90a0 : 0xbfe4ff, rnd(1.2, 1.8)); sparks(o.x, 0.6, o.z, 10, 0xffffff, 0xffd070, 7, 0.1, 0.4); puffs(o.x, 0.3, o.z, 4, 0xb8b2a6, 1.2, 0.6, 0.5, 0.5, 0.9); }
    burst(o.x, 0.7, o.z, 1.9, c, 0.2); ringG(o.x, o.z, 0.5, 4, c, 0.45, 0.9);
    rise(o.x, o.z, 8, SP.sparkle, c, 0.8, 0.3, 1.2, 0.36, 0.9, -1, 0.4, 2);
    const ty = chestY(hero);
    for (let k = 0; k < 4; k++) { const T = 0.3 + k * 0.04, i = spr(SP.sparkle, o.x, 0.7, o.z, (hero.x - o.x) / T, (ty - 0.7) / T + 2.5, (hero.z - o.z) / T, T, 0.46, 0.22, 0xffffff, c, 1, 0.4); PS.fin[i] = 0; PS.fout[i] = 0.3; PS.grav[i] = -5 / T; PS.age[i] = -0.12; }
  }

  // ---------------------------------------------------------------- the frame
  function reset() {
    PS.clear(); PD.clear(); RB.clear(); SD.clear(); ZN.begin(); ZN.upload(); ZT.list.length = 0; ZT.lane = null; hurtF = null; logRef = null; for (const m of MK) m.on = false; recs.clear(); lootLive.length = 0; lane = 0; worldAge = 0; lastMove = G.moveTo || null; feel.reset();
    for (const b of BR) b.on = false;
    for (const q of Q) { q.on = false; q.ev = null; }
    for (const p of PR) p.on = false;
    for (const u of U) u.src = -1;
    for (const f of FT) if (f.on) { f.on = false; f.d.style.display = 'none'; }
    seenT = G.fx.length ? G.fx[G.fx.length - 1].t : seenT;
  }
  function newRec(e) { return { lx: e.x, lz: e.z, px: e.x, pz: e.z, dx: 0, dz: 0, seen: 0, obj: null, sig: -1, mats: null, h: 0, r: 0, fl: 0, fr: 1, fg: 1, fb: 1, tr: 0, tg: 0, tb: 0, lit: false, kx: 0, kz: 0, sqT: 1, sqD: 0.32, sqA: 0, off: false, swing: 1 }; }

  let low = lowGfx(), much = 1; const LK = 0.3;   // LK: how scene light units map to the 0..1 the sprites are lit with
  const api = {
    manual: false, pools: { PS, PD, RB, SD, ZN },
    sizeOf(id, again = false) { const R = recs.get(id); if (R && again) R.h = R.r = 0; return R ? { h: R.h, r: R.r } : null; },      // what the rings round somebody go by (again: measure anew, next frame)
    advance(s) { queued += s; },
    screen(x, y, z) { camera.updateMatrixWorld(); _v.set(x, y + landAt(x, z), z).project(camera); if (!camera.isOrthographicCamera && _v.z >= 1) return [-1e5, -1e5]; return [(_v.x + 1) * 0.5 * innerWidth, (1 - _v.y) * 0.5 * innerHeight]; },
    stats() { return { sprites: PS.n, decals: PD.n, drawn: PS.count + PD.count, floaters: FT.filter(f => f.on).length, projectiles: PR.filter(p => p.on).length, deferred: Q.filter(q => q.on).length, recs: recs.size, trauma: +feel.trauma.toFixed(3), stop: +Math.max(0, feel.stop).toFixed(3), breaths: BR.filter(b => b.on).length, ribbons: RB.stats().live, solids: SD.stats().live, shells: SD.stats().shells, zones: ZN.count, load: +qk.toFixed(2), light: +POOL_U.uAdd.value.toFixed(2) }; },
    // somebody came down from a jump at (x, z): a low ring of dust off the soles, or drops where it is wet
    landed(x, z, wet = false, k = 1) {
      if (wet) { splash(x, 0.12, z, 0.9 * k, 0xdff2ff, 0.3); spray(x, 0.1, z, 0, 0, Math.round(6 * k), 0xdff2ff, 2.4, 0.08); return; }
      const n = amt(7 * k); for (let i = 0; i < n; i++) { const a = rnd(TAU), c = Math.cos(a), s = Math.sin(a), j = spr(i & 1 ? SP.smoke : SP.smokeB, x + c * 0.22, 0.1, z + s * 0.22, c * rnd(1.1, 2), rnd(0.15, 0.45), s * rnd(1.1, 2), rnd(0.35, 0.55), 0.2, rnd(0.5, 0.75), COL.dust, dim(COL.dust, 0.75), 0.5 * k, 0); PS.rot[j] = rnd(TAU); PS.drag[j] = 4; PS.fin[j] = 0.05; PS.fout[j] = 0.7; }
    },
    // true while the simulation should hold for a hit (the renderer and the effects keep running)
    hitstop(dt) { return feel.hold(dt); },
    // strength multipliers for the settings window: 1 = as tuned, 0 = off, up to 1.5
    setFeel(o = {}) { if (o.shake != null) feel.shake = clamp(+o.shake || 0, 0, 1.5); if (o.hitstop != null) feel.hitstop = clamp(+o.hitstop || 0, 0, 1.5); return { shake: feel.shake, hitstop: feel.hitstop }; },
    feel,
    camPre() { camera.position.sub(shakeOff); },
    camPost(dt) {
      feel.step(dt);
      if (!feel.sx && !feel.sy && !feel.wx && !feel.wz) { shakeOff.set(0, 0, 0); return; }
      // the feel is in shares of the view height, so a hit moves the picture the same number of pixels at any zoom
      const H = camera.isOrthographicCamera ? (camera.top - camera.bottom) / (camera.zoom || 1) : Math.hypot(camera.position.x - (hero?.x ?? 0), camera.position.z - (hero?.z ?? 0)) < 1 ? 2.6 : 6.5;      // from the ground: metres in view where the hero is
      _right.set(1, 0, 0).applyQuaternion(camera.quaternion); _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      shakeOff.copy(_right).multiplyScalar(feel.sx * H).addScaledVector(_up, feel.sy * H);   // the rattle, in screen axes
      shakeOff.x += feel.wx * H; shakeOff.z += feel.wz * H;                                  // the kick, along the blow
      camera.position.add(shakeOff);
    },
    frame(dtIn) {
      let dt = api.manual ? queued : dtIn; queued = 0; dt = Math.min(0.1, Math.max(0, dt));
      hero = G.hero;
      if (!hero || !G.world || !G.world.ents) { PS.clear(); PD.clear(); RB.clear(); SD.clear(); SD.upload(); ZN.begin(); ZN.upload(); return; }
      if (G.world !== world) { world = G.world; reset(); }
      now += dt; worldAge += dt; frameNo++;
      camera.updateMatrixWorld();
      _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      const ents = world.ents;
      // where everyone was a frame ago (dashes, leaps and pulls draw from there), and new arrivals
      for (let n = 0; n < ents.length; n++) {
        const e = ents[n]; let R = recs.get(e.id);
        if (!R) {
          R = newRec(e); recs.set(e.id, R);
          if (worldAge > 0.4 && e.kind === 'monster' && e.alive && nearHero(e.x, e.z, 40)) { rel = 0.5; puffs(e.x, 0.3, e.z, 4, 0x8a7a98, 1.3, 0.7, 0.5, 0.7, 0.8); ringG(e.x, e.z, 0.5, 3, 0xb090ff, 0.4, 0.7); rel = 1; }
        }
        R.px = R.lx; R.pz = R.lz; R.dx = e.x - R.lx; R.dz = e.z - R.lz; R.lx = e.x; R.lz = e.z; R.seen = frameNo;
      }
      if (frameNo % 240 === 0) for (const [id, R] of recs) if (R.seen !== frameNo) recs.delete(id);
      // how much there is to draw this frame: quality and reduced motion, then how full the screen already is
      if (frameNo % 60 === 1) { low = lowGfx(); much = amount?.() ?? 1; }
      { const want = (calm || low ? 0.6 : 1) * much * (1 - 0.6 * clamp((PS.n - 700) / 1500, 0, 1)); qk += (want - qk) * (want < qk ? 1 : Math.min(1, dt * 3)); }
      if (hemi && sun) { const L = POOL_U.uLight.value; L.setRGB(hemi.color.r * hemi.intensity + sun.color.r * sun.intensity * 0.75, hemi.color.g * hemi.intensity + sun.color.g * sun.intensity * 0.75, hemi.color.b * hemi.intensity + sun.color.b * sun.intensity * 0.75).multiplyScalar(LK); const m = Math.max(L.r, L.g, L.b, 1e-3), s = clamp(m, 0.62, 1.05) / m; L.multiplyScalar(s); }
      // light added to the picture is held under a budget, so a crowd may flash at once and never whites the screen out
      POOL_U.uAdd.value = Math.min(1, 46 / Math.max(1, PS.energy + PD.energy * 0.5));
      PD.step(dt, recOf); PS.step(dt, recOf); RB.begin(camera); RB.step(dt); SD.step(dt);
      for (const m of MK) if (m.on && (m.t += dt) >= m.life) m.on = false;
      watchLog();
      // events from the simulation
      const fx = G.fx; let start = fx.length;
      while (start > 0 && fx[start - 1].t > seenT) start--;
      for (let n = start; n < fx.length; n++) if (fx[n].type === 'use') { const u = W[wN]; wN = (wN + 1) % W.length; u.src = fx[n].id; u.w = fx[n].t; u.ab = fx[n].ability; }
      for (let n = start; n < fx.length; n++) onEvent(fx[n], false);
      if (fx.length) seenT = Math.max(seenT, fx[fx.length - 1].t);
      for (let n = 0; n < Q.length; n++) { const q = Q[n]; if (q.on && q.at <= now) { q.on = false; const ev = q.ev; q.ev = null; onEvent(ev, true); } }
      // level up, death and coming back
      if (G.char !== lastChar) { lastChar = G.char; lastLevel = G.char ? G.char.level : 0; }
      else if (G.char && G.char.level !== lastLevel) { if (G.char.level === lastLevel + 1 && world.t - (hero.lastCombatAt ?? -99) < 4) levelUpFx(); lastLevel = G.char.level; }
      if (G.deathReport !== lastReport) { lastReport = G.deathReport; if (lastReport && !lastReport.won) { heroDied = true; ov.red.v = 1; feel.setTrauma(FEEL.heroDeath.trauma); } }
      // once the death notice is closed the hero comes back in plain view
      if (heroDied && !G.deathReport && hero.alive && worldAge > 0.1) { heroDied = false; resFx(hero.x, hero.z, hero); ov.gold.v = Math.max(ov.gold.v, 0.6); }
      // draw
      stepProjectiles(dt);
      stepBreath(dt);
      dangers();
      statuses(dt);
      lootFx(dt);
      worldFx(dt); ground.frame(dt);
      PD.upload(); PS.upload(); RB.upload(); SD.upload(); ZN.upload();
      for (let n = 0; n < FT.length; n++) if (FT[n].on) stepFloater(FT[n], dt);
      // the screen
      const hp = hero.alive ? hero.hp / Math.max(1, hero.maxHp) : 1;
      ov.red.v = Math.max(0, ov.red.v - dt * 1.8); ov.green.v = Math.max(0, ov.green.v - dt * 1.6); ov.gold.v = Math.max(0, ov.gold.v - dt * 1.1);
      const lowHp = hp < 0.35 ? (0.35 - hp) / 0.35 * (0.5 + 0.25 * Math.sin(now * 6.5)) : 0;
      setOv(ov.red, calm ? Math.max(lowHp, ov.red.v * 0.4) : Math.max(lowHp, ov.red.v)); setOv(ov.green, ov.green.v * 0.8); setOv(ov.gold, ov.gold.v * 0.8);
      const cc = hero.cc;
      const kind = !hero.alive ? '' : visibleEffect(cc?.fear) ? 'fear' : visibleEffect(cc?.stun) ? 'stun' : visibleEffect(cc?.mez) ? 'mez' : hero.stealthed ? 'stealth' : '';
      if (kind && kind !== ov.cc.cls) { ov.cc.cls = kind; ov.cc.d.className = 'v-cc ' + kind; }
      ov.cc.v += ((kind ? 0.8 : 0) - ov.cc.v) * Math.min(1, dt * 8); setOv(ov.cc, ov.cc.v < 0.01 ? 0 : ov.cc.v);
    },
  };
  live = api;
  if (typeof window !== 'undefined') window.__vfx = api;
  return api;
}
