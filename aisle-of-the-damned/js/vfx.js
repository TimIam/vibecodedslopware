// Aisle of the Damned: VFX and game feel. Everything the fight shows that is not a model or the HUD:
// ability effects (cast glows, projectiles, impacts, heals, buffs, ground decals), crowd-control visuals, hit
// flashes, squash and knock-back on the model, hitstop, camera shake, floating combat text, loot beams by rarity,
// level-up, gathering sparkles, death and resurrection, the PvP corpse marker and the screen vignette.
//
// It is a pure view of the game: it reads G.fx (the renderer events fight.js makes from combat.js), G.world and a
// few lists (G.ground, G.chests, zone nodes, hazards) and never changes combat state. Two instanced batches
// (js/vfx-pool.js) draw every particle and decal in two draw calls from two painted atlases (js/vfx-atlas.js);
// the look of each ability is data in js/vfx-styles.js. Nothing is allocated per frame.
//
// Readability rule (round 2): nothing may rely on adding light alone, because half the game is fought on sunlit
// cobbles and pale dungeon stone. Hits, cuts, rings and spells in flight are drawn from the inked "K" sprites
// (js/vfx-atlas.js) mostly normal-blended: a dark rim, a saturated body, then a small additive white-hot core.
// Camera shake and hitstop live in js/vfx-feel.js (tuned with tools/vfx-feel-sim.mjs).
//
//   const FX = createVfx({ scene, camera, G, objOf });   objOf(entityId) -> the entity's Object3D (or undefined)
//   FX.frame(dt)        once per rendered frame, after the entities are synced
//   FX.camPre() / FX.camPost(dt)   around the camera follow: removes / applies the shake offset
//   FX.hitstop(dt)      true while the simulation should hold still for a hit
//   FX.setFeel({ shake, hitstop })   strength multipliers for the settings window (1 = as tuned, 0 = off, up to 1.5);
//                       also exported as setFeel() and reachable as window.__vfx.setFeel / window.__ad.fxFeel
// window.__vfx is the same object (tests and the screenshot tool use manual / advance / stats).
import * as THREE from 'three';
import { Pool, cR, cG, cB } from './vfx-pool.js';
import { SP, DC, SP_GRID, DC_GRID, paintSprites, paintDecals } from './vfx-atlas.js';
import { ABILITY, BASIC, PET_TURRET, PET_MELEE, MON_MELEE, MON_RANGED, AURA, CC, COL, derive } from './vfx-styles.js';
import { createFeel, FEEL } from './vfx-feel.js';
import { flightTime } from './projectiles.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const rs = a => (Math.random() * 2 - 1) * a;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fr = v => v - Math.floor(v);
const hash = (a, b, c) => fr(Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453);

const RARITY_C = { poor: 0x9d9d9d, common: 0xffffff, uncommon: 0x3cff28, rare: 0x2a8cff, epic: 0xb850ff, legendary: 0xff8a1a, masterwork: 0xf0d070 };
const RARITY_T = { poor: 0, common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, masterwork: 4 };
const BEAM_H = [0, 1.3, 2.2, 3.3, 4.6, 6.4];
const INK = 0x1c1016;   // the dark under-layer that keeps bright effects readable on pale ground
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
.vfx-ft { position: absolute; left: 0; top: 0; white-space: nowrap; will-change: transform, opacity; font: 900 19px/1 "Trebuchet MS", "Segoe UI", Arial, sans-serif; letter-spacing: .3px;
  color: #fff; -webkit-text-stroke: 4px #170f0a; paint-order: stroke fill; text-shadow: 0 2px 0 #170f0a, 0 3px 6px rgba(0,0,0,.55); }
.vfx-ft.dmg { color: #fff6da; }
.vfx-ft.crit { font-size: 30px; color: #ffd83a; -webkit-text-stroke: 5px #4a1500; text-shadow: 0 2px 0 #4a1500, 0 0 14px rgba(255,150,30,.85); }
.vfx-ft.other { font-size: 14px; color: #cfd4dc; -webkit-text-stroke: 3px #14161a; }
.vfx-ft.tick { font-size: 15px; color: #f0d8ff; -webkit-text-stroke: 3px #1c1024; }
.vfx-ft.hurt { color: #ff5a48; -webkit-text-stroke: 4px #2a0404; }
.vfx-ft.hurt.big { font-size: 28px; color: #ff3a2a; text-shadow: 0 2px 0 #2a0404, 0 0 12px rgba(255,40,20,.8); }
.vfx-ft.heal { color: #7dff8c; -webkit-text-stroke: 4px #06260c; }
.vfx-ft.heal.small { font-size: 14px; -webkit-text-stroke: 3px #06260c; }
.vfx-ft.xp { font-size: 15px; color: #cfb0ff; -webkit-text-stroke: 3px #1c0f33; }
.vfx-ft.cc { font-size: 16px; font-style: italic; letter-spacing: 1px; }
.vfx-ft.txt { font-size: 16px; color: #ffcf4a; font-style: italic; letter-spacing: 1px; -webkit-text-stroke: 4px #2a1a00; }
.vfx-ft.miss { font-size: 15px; color: #dfe5f0; font-style: italic; letter-spacing: 1px; }
.vfx-ft.warn { font-size: 19px; color: #ff7a3a; font-style: italic; letter-spacing: 1.5px; -webkit-text-stroke: 4px #2a0a00; text-shadow: 0 2px 0 #2a0a00, 0 0 12px rgba(255,90,20,.7); }
.vfx-ft.level { font-size: 44px; color: #ffe27a; letter-spacing: 3px; -webkit-text-stroke: 6px #5a2c00; text-shadow: 0 3px 0 #5a2c00, 0 0 22px rgba(255,200,60,.95); }
`;

export function createVfx({ scene, camera, G, objOf }) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PD = new Pool({ cap: 360, imm: 420, map: paintDecals(), grid: DC_GRID, order: 4, bias: 0 });
  const PS = new Pool({ cap: 3800, imm: 900, map: paintSprites(), grid: SP_GRID, order: 9, bias: 0.9 });
  scene.add(PD.mesh, PS.mesh);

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
    f.x = x; f.y = y; f.z = z; f.t = 0; f.dur = dur; f.rise = rise; f.pop = pop; f.hold = hold;
    lane = (lane + 1) % 5;
    f.ox = (lane - 2) * 15 + rs(5); f.oy = -(lane % 2) * 9; f.vx = rs(14); f.rot = pop > 1.7 ? rs(7) : 0;
    stepFloater(f, 0);
  }
  function stepFloater(f, dt) {
    f.t += dt;
    const u = f.t / f.dur;
    if (u >= 1) { f.on = false; f.d.style.display = 'none'; return; }
    _v.set(f.x, f.y, f.z).project(camera);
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
  const Q = []; for (let i = 0; i < 96; i++) Q.push({ on: false, at: 0, ev: null });          // deferred events (projectile travel)
  const U = []; for (let i = 0; i < 32; i++) U.push({ src: -1, t: -1, ab: '', d: 0 }); let uN = 0;   // abilities used this step
  const PR = []; for (let i = 0; i < 40; i++) PR.push({ on: false, t: 0, dur: 0, st: null, big: 1, tid: -1, x0: 0, y0: 0, z0: 0, tx: 0, ty: 0, tz: 0, x: 0, y: 0, z: 0, arc: 0, rot: 0, em: 0, side: 0, homing: false });

  const ent = id => { if (id == null || !world) return null; const a = world.ents; for (let i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; };
  const recOf = id => recs.get(id);
  const mine = e => !!e && !!hero && (e === hero || (e.isPet && e.ownerId === hero.id));
  const humanoid = e => !e.model || /^(hero|customer|staff)_/.test(e.model);
  const tall = e => { const R = recs.get(e.id); if (R && R.h > 0) return R.h; return e.grubb ? 4.2 : e.boss ? 3.6 : (humanoid(e) ? 1.85 : 1.1) * clamp(e.scale || 1, 0.5, 3); };
  const chestY = e => tall(e) * 0.56;
  const headY = e => tall(e) + 0.3;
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
  function noteUse(src, t, ab, d) { const u = U[uN]; uN = (uN + 1) % U.length; u.src = src; u.t = t; u.ab = ab; u.d = d; }
  function useDelay(src, t, ab) { for (let i = 0; i < U.length; i++) { const u = U[i]; if (u.src === src && u.t === t && (ab == null || u.ab === ab)) return u.d; } return -1; }

  // ---------------------------------------------------------------- primitives
  const spr = (cell, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a, add) => PS.spawn(cell, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a, add);
  const dec = (cell, x, z, life, d0, d1, c0, c1, a, add) => { const i = PD.spawn(cell, x, 0.06, z, 0, 0, 0, life, d0, d1, c0, c1, a, add); PD.mode[i] = 2; return i; };
  // a burst of light. Below add 1 it is drawn with SP.glowK (ink at its edge, a body that covers what is behind
  // it), so it reads on sunlit cobbles as well as in a dungeon; add 1 is pure light.
  function flash(x, y, z, size, c, life = 0.16, a = 0.85, add = 0.55) { const i = spr(add >= 1 ? SP.glow : SP.glowK, x, y, z, 0, 0, 0, life, size * 0.45, size, c, c, a, add); PS.grow[i] = 3; PS.fin[i] = 0; PS.fout[i] = 1; return i; }
  // a comic impact mark: an inked shape that pops and is gone (SP.burst star, SP.pow wedges)
  function burst(x, y, z, size, c, life = 0.17, cell = SP.burst, add = 0.15) { const i = spr(cell, x, y, z, 0, 0, 0, life, size * 0.5, size, lite(c), c, 1, add); PS.rot[i] = rnd(TAU); PS.grow[i] = 4; PS.fin[i] = 0; PS.fout[i] = 0.35; return i; }
  function flare(x, y, z, size, c, life = 0.24) { const i = spr(SP.flare, x, y, z, 0, 0, 0, life, size * 0.35, size, 0xffffff, c, 1, 1); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(2.5); PS.grow[i] = 3; PS.fin[i] = 0; PS.fout[i] = 0.9; return i; }
  function ringB(x, y, z, d0, d1, c, life = 0.3, a = 0.8, cell = SP.ringK) { const i = spr(cell, x, y, z, 0, 0, 0, life, d0, d1, c, c, a, cell === SP.ringK ? 0.45 : 1); PS.grow[i] = 2.5; PS.fin[i] = 0; PS.fout[i] = 0.8; return i; }
  function ringG(x, z, d0, d1, c, life = 0.42, a = 0.8, cell = -1, add = 0.5) {
    if (cell < 0) cell = Math.max(d0, d1) > 5.5 ? DC.ring : DC.shock; const i = dec(cell, x, z, life, d0, d1, c, c, a, add); PD.grow[i] = 2.5; PD.fin[i] = 0; PD.fout[i] = 0.7; return i; }
  // streak sparks; (dx, dz) pushes the cone away from the attacker
  function sparks(x, y, z, n, c0, c1, speed, size = 0.11, life = 0.36, dx = 0, dz = 0, grav = -14) {
    for (let k = 0; k < n; k++) {
      const a = rnd(TAU), up = rnd(-0.2, 1), sp = speed * rnd(0.35, 1);
      const i = spr(SP.spark, x, y, z, (Math.cos(a) * 0.8 + dx) * sp, up * sp * 0.85, (Math.sin(a) * 0.8 + dz) * sp, life * rnd(0.6, 1), size * 1.5, size * 0.5, c0, c1, 1, 0.6);
      PS.mode[i] = 1; PS.str[i] = 0.034; PS.grav[i] = grav; PS.drag[i] = 2.4; PS.fin[i] = 0; PS.fout[i] = 0.5;
    }
  }
  function puffs(x, y, z, n, c, size, life, spread = 0.6, rise = 0.6, a = 0.5, delay = 0) {
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), d = rnd(spread), cs = Math.cos(an), sn = Math.sin(an);
      const i = spr(SP.smoke, x + cs * d, y + rnd(0.3), z + sn * d, cs * spread * rnd(0.6, 1.6), rise * rnd(0.5, 1.5), sn * spread * rnd(0.6, 1.6), life * rnd(0.7, 1.2), size * 0.45, size * rnd(1, 1.5), c, c, a, 0);
      PS.rot[i] = rnd(TAU); PS.vr[i] = rs(1.2); PS.drag[i] = 2.2; PS.grow[i] = 2; PS.fin[i] = 0.08; PS.fout[i] = 0.7; PS.age[i] = -delay;
    }
  }
  function debris(x, y, z, n, cell, c, speed, size, life = 0.9, add = 0, delay = 0, c1 = c) {
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), sp = speed * rnd(0.3, 1);
      const i = spr(cell, x, y, z, Math.cos(an) * sp, rnd(2.6, 6.2) * (0.5 + speed * 0.12), Math.sin(an) * sp, life * rnd(0.7, 1), size * rnd(0.6, 1.15), size * 0.55, c, c1, 1, add);
      PS.rot[i] = rnd(TAU); PS.vr[i] = rs(13); PS.grav[i] = -19; PS.bnc[i] = 1; PS.drag[i] = 0.4; PS.fin[i] = 0; PS.fout[i] = 0.3; PS.age[i] = -delay;
    }
  }
  // slow fluttering sheets and leaves
  function flutter(x, y, z, n, cell, c, spread, size, life = 1.2, add = 0) {
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), sp = spread * rnd(0.4, 1);
      const i = spr(cell, x, y, z, Math.cos(an) * sp, rnd(1.5, 4), Math.sin(an) * sp, life * rnd(0.7, 1), size * rnd(0.7, 1.1), size * 0.8, c, c, 1, add);
      PS.rot[i] = rnd(TAU); PS.vr[i] = rs(7); PS.grav[i] = -5.5; PS.drag[i] = 1.6; PS.fin[i] = 0; PS.fout[i] = 0.35; PS.asp[i] = rnd(0.5, 1);
    }
  }
  // motes that rise around a point (id >= 0: they ride along with that fighter)
  function rise(x, z, n, cell, c, radius, y0, y1, size, life, id = -1, add = 1, speed = 1.6) {
    for (let k = 0; k < n; k++) {
      const an = rnd(TAU), d = radius * rnd(0.35, 1);
      const i = spr(cell, x + Math.cos(an) * d, rnd(y0, y1), z + Math.sin(an) * d, 0, speed * rnd(0.6, 1.4), 0, life * rnd(0.7, 1.1), size * rnd(0.7, 1.2), size * 0.3, c, c, 1, add);
      PS.fol[i] = id; PS.age[i] = -rnd(0.25); PS.fin[i] = 0.2; PS.fout[i] = 0.5; PS.drag[i] = 0.8;
    }
  }
  function iconPop(cell, x, y, z, c, size, life = 0.9, add = 0, id = -1) { const i = spr(cell, x, y, z, 0, 0.55, 0, life, size * 0.2, size, c, c, 1, add); PS.grow[i] = 6; PS.fin[i] = 0; PS.fout[i] = 0.3; PS.drag[i] = 1; PS.fol[i] = id; return i; }
  // a static stretched sprite between two points (ropes, beams, speed lines)
  function line(cell, x0, y0, z0, x1, y1, z1, width, c, life, a = 1, add = 1) {
    const i = spr(cell, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, life, width, width * 0.5, c, c, a, add);
    PS.mode[i] = 3; PS.ax[i] = (x1 - x0) / 2; PS.ay[i] = (y1 - y0) / 2; PS.az[i] = (z1 - z0) / 2; PS.fin[i] = 0; PS.fout[i] = 0.7;
    return i;
  }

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
    if (R.h === 0 && sig > 0 && e.alive) {      // measure the loaded model once: effects sit at its real chest and head
      _box.setFromObject(o);
      const h = _box.max.y - _box.min.y;
      if (h > 0.15 && h < 40) { R.h = h; R.r = clamp(Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z) * 0.42, 0.4, 3.6); } else R.h = -1;
    }
    if (R.fl > 0.004 || tint > 0.004 || R.lit) {
      if (sig !== R.sig || !R.mats) { R.sig = sig; gather(R, o); }
      const f = R.fl;
      light(R, R.tr + R.fr * f, R.tg + R.fg * f, R.tb + R.fb * f);
      R.lit = f > 0.004 || tint > 0.004;
      R.fl = f > 0.004 ? f * Math.max(0, 1 - dt * 15) - dt * 0.5 : 0;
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

  // ---------------------------------------------------------------- effect routines
  function slashFx(x, y, z, f, size, c, flip = 1, life = 0.2) {
    // three layers: ink under the cut (so it reads on bright ground), the solid tinted blade, a white-hot edge
    const set = (i, out) => { PS.mode[i] = 2; PS.asp[i] = flip; PS.rot[i] = f - Math.PI / 2 - 0.75 * flip; PS.vr[i] = 7.5 * flip; PS.grow[i] = 2; PS.fin[i] = 0; PS.fout[i] = out; };
    set(spr(SP.slashK, x, y, z, 0, 0, 0, life * 1.1, size * 0.98, size * 1.31, INK, INK, 0.8, 0), 0.45);
    set(spr(SP.slashK, x, y + 0.03, z, 0, 0, 0, life, size * 0.9, size * 1.2, c, c, 0.96, 0.22), 0.55);
    set(spr(SP.slash, x, y + 0.06, z, 0, 0, 0, life * 0.85, size * 0.82, size * 1.1, 0xffffff, c, 1, 1), 0.6);
  }
  function stabFx(x, y, z, c, c2, big) {
    const a0 = rnd(0.5, 1);
    burst(x, y, z, 0.9 * big, c, 0.15);
    for (let k = 0; k < 2; k++) {
      const rot = (k ? -a0 : a0) + rs(0.15);
      for (let q = 0; q < 2; q++) {   // an inked cut, then its bright heart
        const i = spr(q ? SP.streak : SP.spark, x, y, z, 0, 0, 0, 0.2, (q ? 0.42 : 0.66) * big, (q ? 0.12 : 0.2) * big, q ? c2 : c, c, 1, q ? 1 : 0.25);
        PS.asp[i] = q ? 7 : 5; PS.rot[i] = rot; PS.age[i] = -k * 0.06; PS.fin[i] = 0; PS.fout[i] = 0.6; PS.grow[i] = 2;
      }
    }
    flash(x, y, z, 1.1 * big, c, 0.16, 0.6, 1);
  }
  function clawFx(x, y, z, c, size) {
    burst(x, y, z, size * 0.6, c, 0.14);
    const i = spr(SP.claw, x, y, z, 0, 0, 0, 0.24, size * 0.7, size * 1.1, 0xfff4ec, c, 1, 0.2);
    PS.rot[i] = rs(0.7); PS.grow[i] = 4; PS.fin[i] = 0; PS.fout[i] = 0.5;
  }
  function bluntFx(x, y, z, c, c2, big) {
    burst(x, y, z, 1.35 * big, c, 0.18); burst(x, y, z, 2.1 * big, c, 0.2, SP.pow, 0.3);
    flare(x, y, z, 1.9 * big, c, 0.2); ringB(x, y, z, 0.3, 2.1 * big, c, 0.24, 0.9);
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + rnd(0.6), i = spr(SP.line, x + Math.cos(a) * 0.5 * big, y + Math.sin(a) * 0.5 * big, z, Math.cos(a) * 5 * big, Math.sin(a) * 5 * big, 0, 0.18, 0.7 * big, 0.25 * big, c2, c, 1, 1); PS.rot[i] = a; PS.drag[i] = 6; PS.fin[i] = 0; PS.fout[i] = 0.6; }
  }
  function meleeFx(src, tgt, st, big) {
    const d = Math.hypot(tgt.x - src.x, tgt.z - src.z) || 1, dx = (tgt.x - src.x) / d, dz = (tgt.z - src.z) / d, f = Math.atan2(dx, dz);
    const y = st.low ? chestY(tgt) * 0.45 : chestY(tgt), b = big * (st.big || 1);
    const R = recs.get(src.id), flip = R ? (R.swing = -(R.swing || 1)) : 1;
    switch (st.k) {
      case 'stab': stabFx(tgt.x - dx * 0.2, y, tgt.z - dz * 0.2, st.c, st.c2 || 0xffffff, b); break;
      case 'claw': clawFx(tgt.x - dx * 0.3, y, tgt.z - dz * 0.3, st.c, clamp(tall(src) * 0.8, 0.7, 2.6) * b); break;
      case 'blunt': bluntFx(tgt.x - dx * 0.3, y, tgt.z - dz * 0.3, st.c, st.c2 || 0xffffff, b); if (st.paper) flutter(tgt.x, y, tgt.z, 4, SP.paper, COL.paper, 3, 0.3); break;
      default: slashFx(tgt.x - dx * 0.6, y * 1.15, tgt.z - dz * 0.6, f, 3 * b, st.c, flip);
    }
    if (st.blood) debris(tgt.x, y, tgt.z, 5, SP.drop, 0xe02848, 3.5, 0.16, 0.6);
    if (st.goo) { debris(tgt.x, y, tgt.z, 5, SP.goo, st.c, 3, 0.2, 0.7); const i = dec(DC.splat, tgt.x, tgt.z, 2.2, 0.6, 1.5, st.c, st.c, 0.75, 0.1); PD.grow[i] = 5; PD.rot[i] = rnd(TAU); }
    if (st.coin) debris(tgt.x, y, tgt.z, 4, SP.coin, COL.gold, 3, 0.24, 0.8);
    if (st.shake) shake(st.shake * 0.6, tgt.x, tgt.z);
  }
  function laserFx(src, tgt, c) {
    const y0 = chestY(src) * 1.1, y1 = chestY(tgt);
    line(SP.streak, src.x, y0, src.z, tgt.x, y1, tgt.z, 0.34, c, 0.16, 0.9); line(SP.streak, src.x, y0, src.z, tgt.x, y1, tgt.z, 0.12, 0xffffff, 0.12, 1);
    flash(tgt.x, y1, tgt.z, 1, c, 0.16); flash(src.x, y0, src.z, 0.6, c, 0.12);
    for (let k = 0; k < 3; k++) { const i = spr(SP.line, tgt.x, y1 + (k - 1) * 0.16, tgt.z, 0, 0, 0, 0.16, 0.7, 0.9, c, c, 0.9, 1); PS.fin[i] = 0; }
  }
  function dashFx(x0, z0, x1, z1, c, y = 1) {
    const d = Math.hypot(x1 - x0, z1 - z0); if (d < 1) return;
    const n = Math.min(10, Math.ceil(d / 1.6)), ux = (x1 - x0) / d, uz = (z1 - z0) / d;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n, px = x0 + (x1 - x0) * u, pz = z0 + (z1 - z0) * u, w = rs(0.45);
      const i = line(SP.streak, px - ux * 1.5 - uz * w, y + rs(0.5), pz - uz * 1.5 + ux * w, px + ux * 1.5 - uz * w, y + rs(0.5), pz + uz * 1.5 + ux * w, 0.8, c, 0.32, 0.85);
      PS.age[i] = -u * 0.06;
      if (k % 2 === 0) puffs(px, 0.1, pz, 1, COL.dust, 1, 0.5, 0.2, 0.4, 0.35, u * 0.05);
    }
    puffs(x0, 0.1, z0, 4, COL.dust, 1.3, 0.6, 0.5, 0.5, 0.45);
    ringG(x0, z0, 0.6, 2.6, COL.dust, 0.35, 0.5, DC.shock, 0.2);
  }
  function leapFx(x0, z0, x1, z1, st) {
    puffs(x0, 0.1, z0, 6, st.magic ? st.c : COL.dust, 1.4, 0.6, 0.6, 0.7, 0.5); ringG(x0, z0, 0.5, 3, st.magic ? st.c : COL.dust, 0.4, 0.55, DC.shock, st.magic ? 0.8 : 0.2);
    const d = Math.hypot(x1 - x0, z1 - z0);
    for (let k = 0; k < 7; k++) { const u = (k + 0.5) / 7, i = spr(SP.glow, x0 + (x1 - x0) * u, 1 + Math.sin(u * Math.PI) * Math.min(2.2, d * 0.2), z0 + (z1 - z0) * u, 0, 0, 0, 0.3, 0.9, 0.2, st.c, st.c, 0.5, 1); PS.age[i] = -u * 0.1; }
    puffs(x1, 0.1, z1, 4, COL.dust, 1.1, 0.5, 0.5, 0.4, 0.4, 0.12); ringG(x1, z1, 0.4, 2.2, COL.dust, 0.35, 0.45, DC.shock, 0.2);
    if (st.paper) { flutter(x0, 1.2, z0, 14, SP.paper, COL.paper, st.r || 4, 0.34, 1.6); const i = dec(DC.frost, x0, z0, 1.1, 2, (st.r || 5) * 2, 0xdff4ff, 0x9fe4ff, 0.6, 0.6); PD.grow[i] = 4; }
    if (st.magic) { flare(x0, 1, z0, 2.4, st.c); flare(x1, 1, z1, 2, st.c); sparks(x1, 1, z1, 8, 0xffffff, st.c, 5, 0.1, 0.4, 0, 0, -4); flutter(x0, 1.2, z0, 3, SP.paper, COL.paper, 2, 0.3); }
  }
  function tetherFx(src, tgt, st) {
    const y0 = chestY(src), y1 = chestY(tgt) * 0.7;
    const i = line(st.cell || SP.rope, src.x, y0, src.z, tgt.x, y1, tgt.z, (st.w || 0.16) * 3, st.c, 0.55, 1, 0); PS.fout[i] = 0.35; PS.s1[i] = PS.s0[i];
    line(SP.streak, src.x, y0, src.z, tgt.x, y1, tgt.z, 0.9, st.c, 0.25, 0.6);
    const j = ringB(tgt.x, y1, tgt.z, 2.6, 0.9, st.c, 0.4, 0.95, SP.ring); PS.asp[j] = 0.5;
    if (st.loop) { const k = spr(SP.ring, tgt.x, headY(tgt) + 0.6, tgt.z, 0, -6, 0, 0.3, 1.6, 1.1, st.c, st.c, 1, 0.2); PS.asp[k] = 0.4; PS.drag[k] = 5; }
    sparks(tgt.x, y1, tgt.z, 5, 0xffffff, st.c, 4, 0.09, 0.3);
  }
  function buffFx(e, st, big = 1) {
    const x = e.x, z = e.z, r = bodyR(e), h = tall(e);
    ringG(x, z, r * 1.5, r * 5 * big, st.c, 0.5, 0.75);
    rise(x, z, 12, SP.sparkle, st.c, r * 1.5, 0.1, h * 0.6, 0.34, 0.8, e.id, 1, 2.4);
    flash(x, chestY(e), z, 2.6 * big, st.c, 0.3, 0.55);
    if (st.icon != null) iconPop(st.icon, x, headY(e) + 0.5, z, st.c, 0.95, 1, 0, e.id);
    react(e, 0.32, st.c, 0, 0, 0.1);
    if (st.rage) { for (let k = 0; k < 9; k++) { const a = rnd(TAU), i = spr(SP.flame, x + Math.cos(a) * r, 0.2, z + Math.sin(a) * r, 0, rnd(2.5, 4.5), 0, rnd(0.4, 0.7), 0.5, 1, 0xffd060, st.c, 0.95, 1); PS.fol[i] = e.id; PS.fout[i] = 0.7; } shake(0.1, x, z); }
    if (st.dome) { const i = ringB(x, chestY(e), z, h * 0.6, h * 1.7, st.c, 0.5, 0.8, SP.hex); PS.fol[i] = e.id; const j = dec(DC.hex, x, z, 0.7, r * 2, r * 5.5, st.c, st.c, 0.8, 0.7); PD.grow[j] = 4; }
  }
  function smokeFx(e, st) {
    const b = st.big || 1, x = e.x, z = e.z;
    puffs(x, 0.6, z, Math.round(9 * b), st.c, 1.9 * b, 0.9, 0.7 * b, 0.9, 0.8);
    puffs(x, 1.2, z, Math.round(4 * b), 0x8a70b8, 1.2 * b, 0.6, 0.5, 1.2, 0.4);
    ringG(x, z, 0.6, 3.4 * b, 0x6a50a0, 0.4, 0.5, DC.shock, 0.5);
    rise(x, z, 6, SP.sparkle, 0xc8a8ff, 0.9, 0.3, 1.6, 0.26, 0.6, -1, 1, 1);
  }
  function healFx(e, c, amt, big) {
    const x = e.x, z = e.z, r = bodyR(e), h = tall(e), n = clamp(3 + Math.round(amt * 14), 3, 9);
    for (let k = 0; k < n; k++) { const a = rnd(TAU), d = r * rnd(0.4, 1.2), i = spr(SP.plus, x + Math.cos(a) * d, rnd(0.3, h * 0.7), z + Math.sin(a) * d, 0, rnd(1.4, 2.6), 0, rnd(0.7, 1), 0.34, 0.16, 0xffffff, c, 1, 0.55); PS.fol[i] = e.id; PS.age[i] = -rnd(0.2); PS.fin[i] = 0.15; PS.fout[i] = 0.5; PS.drag[i] = 0.8; }
    rise(x, z, 6, SP.sparkle, c, r * 1.4, 0.1, h * 0.5, 0.26, 0.8, e.id, 1, 2);
    flash(x, chestY(e), z, 2.2 * big, c, 0.3, 0.4);
    ringG(x, z, r * 1.2, r * 4.6 * big, c, 0.5, 0.7);
    const i = line(SP.beam, x, 0.05, z, x, h * 2.2, z, 1.5 * r + 0.5, c, 0.45, 0.4); PS.fol[i] = e.id;
    react(e, 0.28, c, 0, 0, 0.06);
  }
  function resFx(x, z, e) {
    const c = 0xfff0b0;
    line(SP.beam, x, 0, z, x, 9, z, 2.6, c, 1.3, 0.7); line(SP.beam, x, 0, z, x, 7, z, 0.9, 0xffffff, 1, 0.8);
    ringG(x, z, 1, 7, c, 0.8, 0.85); const j = ringG(x, z, 0.8, 5, 0xffffff, 0.7, 0.6); PD.age[j] = -0.18;
    const k = dec(DC.rune, x, z, 1.6, 2.5, 4.2, c, c, 0.9, 0.85); PD.vr[k] = 1.6; PD.grow[k] = 4; PD.fout[k] = 0.4;
    flare(x, 1.2, z, 5, c, 0.5); flash(x, 1.2, z, 5, c, 0.5, 0.7);
    for (let n = 0; n < 12; n++) { const a = rnd(TAU), d = rnd(0.3, 1.6), i = spr(SP.feather, x + Math.cos(a) * d, rnd(2.5, 5.5), z + Math.sin(a) * d, rs(0.5), -rnd(0.7, 1.5), rs(0.5), rnd(1.3, 2), 0.42, 0.36, 0xffffff, c, 1, 0.3); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(2.2); PS.age[i] = -rnd(0.3); PS.fin[i] = 0.15; PS.fout[i] = 0.4; }
    rise(x, z, 16, SP.sparkle, c, 1.4, 0.1, 1.2, 0.36, 1.2, e ? e.id : -1, 1, 3);
    if (e) react(e, 0.9, c, 0, 0, 0.14);
  }
  function levelUpFx() {
    const e = hero, x = e.x, z = e.z, c = 0xffd24a;
    line(SP.beam, x, 0, z, x, 10, z, 3, c, 1.5, 0.75); line(SP.beam, x, 0, z, x, 8, z, 1, 0xffffff, 1.1, 0.85);
    ringG(x, z, 1, 9, c, 0.7, 0.95); let j = ringG(x, z, 1, 12, 0xffffff, 0.9, 0.55); PD.age[j] = -0.15; j = ringG(x, z, 1, 6, c, 0.8, 0.8, DC.rune); PD.vr[j] = 2.5;
    flare(x, chestY(e), z, 6.5, c, 0.55); flash(x, chestY(e), z, 6, c, 0.5, 0.8);
    for (let k = 0; k < 14; k++) { const a = k * TAU / 14 + rnd(0.3), i = spr(SP.star, x, 1.2, z, Math.cos(a) * rnd(3, 6), rnd(4, 8), Math.sin(a) * rnd(3, 6), rnd(0.9, 1.3), 0.5, 0.2, 0xfff6c8, c, 1, 0.35); PS.grav[i] = -11; PS.vr[i] = rs(9); PS.drag[i] = 0.8; PS.fin[i] = 0; PS.fout[i] = 0.4; }
    rise(x, z, 26, SP.sparkle, 0xfff0a8, 1.6, 0.1, 1.5, 0.4, 1.5, e.id, 1, 3.4);
    ov.gold.v = 1; shake(0.22); react(e, 0.9, c, 0, 0, 0.16);
  }
  function deathFx(e, x, z, killer) {
    const boss = e && (e.boss || e.grubb || e.dungeonBoss), champ = e && e.champion, r = e ? bodyR(e) : 0.6, y = e ? chestY(e) : 0.8;
    const b = boss ? 2.4 : champ ? 1.5 : clamp(r / 0.6, 0.7, 1.6);
    if (e && e.kind === 'pet') { debris(x, y, z, 7, SP.shard, COL.wood, 4, 0.3); debris(x, y, z, 2, SP.gear, 0xc8ccd4, 3, 0.36); puffs(x, 0.4, z, 5, COL.dust, 1.4, 0.7); return; }
    burst(x, y, z, 1.8 * b, 0xffd070, 0.2); flash(x, y, z, 2.2 * b, 0xffe2a8, 0.2, 0.8, 1);
    puffs(x, y * 0.6, z, Math.round(5 * b), 0x3a3440, 1.5 * b, 0.9, 0.5 * b, 0.9, 0.6);
    puffs(x, y * 0.6, z, Math.round(3 * b), 0xd8d0c8, 1.1 * b, 0.6, 0.4 * b, 0.6, 0.5);
    sparks(x, y, z, Math.round(8 * b), 0xffffff, 0xffc060, 7 * Math.sqrt(b), 0.11, 0.45);
    debris(x, y, z, Math.round(4 * b), SP.shard, 0xe8e0d0, 3.5, 0.2 * Math.sqrt(b));
    ringG(x, z, r, r * 6 * Math.sqrt(b), 0xfff0d0, 0.4, 0.6);
    // the soul leaves
    const s = spr(SP.wisp, x, y, z, rs(0.3), 2.6, rs(0.3), 1.2, 0.5 * b, 1.1 * b, 0xe8f8ff, 0x8ab8ff, 0.75, 0.9); PS.drag[s] = 0.6; PS.fin[s] = 0.1; PS.rot[s] = rs(0.3);
    if (e && e.kind === 'monster' && !e.noLoot && killer != null && hero) {
      debris(x, y, z, boss ? 12 : champ ? 6 : 3, SP.coin, COL.gold, 3.2, 0.2, 1);
      if (nearHero(x, z, 30)) for (let k = 0; k < (boss ? 9 : 4); k++) orb(x + rs(0.5), y + rs(0.4), z + rs(0.5), hero, 0.35 + k * 0.06);
    }
    if (boss) {
      for (let k = 0; k < 3; k++) { const i = ringG(x, z, 1, 14 + k * 5, k ? 0xffc060 : 0xffffff, 0.8 + k * 0.2, 0.8); PD.age[i] = -k * 0.14; }
      flare(x, y, z, 9, 0xffd890, 0.6); const i = spr(SP.rays, x, y, z, 0, 0, 0, 1.1, 3, 10, 0xfff0c0, 0xffa030, 0.8, 1); PS.vr[i] = 1.2; PS.grow[i] = 3;
      const k = dec(DC.crack, x, z, 5, r * 3, r * 4, 0x18100c, 0x18100c, 0.8, 0); PD.fout[k] = 0.3; PD.rot[k] = rnd(TAU);
      feel.onKill('killBoss', nearK(x, z));
    } else if (mine(ent(killer)) || (killer != null && hero && killer === hero.id)) feel.onKill(champ ? 'killChampion' : 'kill', nearK(x, z));
  }
  // xp orbs: fly from a kill to the hero
  function orb(x, y, z, to, dur) { const p = slot(); p.st = ORB; p.big = 1; p.tid = to.id; p.x0 = x; p.y0 = y; p.z0 = z; p.tx = to.x; p.ty = chestY(to); p.tz = to.z; p.dur = dur; p.arc = rnd(1, 2.4); p.side = rs(2.2); p.homing = true; p.x = x; p.y = y; p.z = z; }
  const ORB = { k: 'proj', head: SP.dot, ha: 1, c: 0xd0b0ff, glow: 0x9060ff, size: 0.26, imp: 'orb', trail: 0xa070ff, ease: 1 };

  function impact(kind, x, y, z, st, big, dx, dz) {
    const c = st.c, c2 = st.c2 || st.trail || c;
    switch (kind) {
      case 'orb': flash(x, y, z, 0.9, c2, 0.2, 0.6); break;
      case 'wood': debris(x, y, z, Math.round(8 * big), SP.shard, COL.wood, 4.5, 0.3); puffs(x, y, z, 3, 0xd4c2a0, 1.2, 0.5); flash(x, y, z, 1.4 * big, 0xffe8c0); break;
      case 'tin': sparks(x, y, z, 5, 0xffffff, 0xc8d4e0, 6, 0.08, 0.25, -dx * 0.4, -dz * 0.4); debris(x, y, z, 1, st.head, c, 3, st.size * 0.8, 0.7); break;
      case 'paper': flutter(x, y, z, Math.round(7 * big), SP.paper, COL.paper, 3.5, 0.32); flash(x, y, z, 1.8 * big, c2); flare(x, y, z, 2.4 * big, c2); ringB(x, y, z, 0.4, 2.6 * big, c2, 0.28); break;
      case 'splash': { debris(x, 0.3, z, 9, SP.drop, c2, 3.5, 0.2, 0.7, 0.3); const i = dec(DC.splat, x, z, 3, 0.8, 2.6, c2, c2, 0.6, 0.35); PD.grow[i] = 5; PD.fout[i] = 0.3; ringG(x, z, 0.5, 3.2, 0xd8f0ff, 0.4, 0.7); iconPop(SP.sign, x, 0.6, z, c, 1, 1.2); break; }
      case 'magic': flash(x, y, z, 2 * big, c); flare(x, y, z, 2.6 * big, c); ringB(x, y, z, 0.4, 2.6 * big, c2, 0.28); sparks(x, y, z, Math.round(8 * big), 0xffffff, c2, 7, 0.1, 0.4, dx * 0.3, dz * 0.3, -5); break;
      case 'ice': { debris(x, y, z, 6, SP.shard, 0xd8f4ff, 4, 0.22, 0.7, 0.5); flash(x, y, z, 1.8, 0x9fe4ff); const i = dec(DC.frost, x, z, 1.4, 0.8, 2.8, 0xdff6ff, 0x9fe4ff, 0.75, 0.6); PD.grow[i] = 5; PD.rot[i] = rnd(TAU); puffs(x, y, z, 3, 0xe8f8ff, 1, 0.5, 0.4, 0.3, 0.35); break; }
      case 'fire': { for (let k = 0; k < 7; k++) { const i = spr(k & 1 ? SP.fire1 : SP.fire3, x + rs(0.4), y + rs(0.3), z + rs(0.4), rs(1.4), rnd(1.5, 3.5), rs(1.4), rnd(0.32, 0.58), 0.6, 1.4, 0xffd45a, 0xc81e06, 0.95, 0.5); PS.fout[i] = 0.6; PS.asp[i] = k & 2 ? 1.25 : -1.25; PS.rot[i] = rs(0.4) + (k & 2 ? 0 : Math.PI); } burst(x, y, z, 1.3, 0xff9a20, 0.16); flash(x, y, z, 2, 0xffb040, 0.16, 0.8, 1); sparks(x, y, z, 8, 0xffe0a0, 0xff5010, 6, 0.09, 0.5, 0, 0, -3); const i = dec(DC.scorch, x, z, 3, 1, 1.8, 0x140a06, 0x140a06, 0.7, 0); PD.fout[i] = 0.4; break; }
      case 'goo': { debris(x, y, z, 7, SP.goo, c, 3.2, 0.24, 0.8); const i = dec(DC.splat, x, z, 3.2, 0.7, 2.6, c, c, 0.85, 0.12); PD.grow[i] = 5; PD.rot[i] = rnd(TAU); PD.fout[i] = 0.3; flash(x, y, z, 1.4, c, 0.18, 0.5); break; }
      case 'mez': { const i = spr(SP.spiral, x, y + 0.6, z, 0, 0, 0, 0.5, 0.4, 1.8, 0xffffff, c, 1, 0.5); PS.vr[i] = 12; PS.grow[i] = 3; rise(x, z, 6, SP.note, c, 0.8, 0.6, 1.6, 0.34, 0.9, -1, 0); flash(x, y, z, 1.8, c, 0.25, 0.6); break; }
      case 'web': { const i = dec(DC.frost, x, z, 1.2, 0.8, 2.4, 0xffffff, 0xe8e8e8, 0.5, 0.2); PD.grow[i] = 5; const j = spr(SP.web, x, y, z, 0, 0, 0, 0.6, 0.8, 2.2, 0xffffff, 0xe8e8e8, 0.95, 0.1); PS.grow[j] = 5; break; }
      default: sparks(x, y, z, Math.round(6 * big), 0xffffff, c, 6, 0.1, 0.3, dx * 0.4, dz * 0.4); flash(x, y, z, 1.1 * big, c);
    }
    if (st.shake) shake(st.shake * 0.5, x, z);
  }
  function slot() {
    let p = PR[0];
    for (let i = 0; i < PR.length; i++) { if (!PR[i].on) { p = PR[i]; break; } if (PR[i].t / PR[i].dur > p.t / p.dur) p = PR[i]; }
    p.on = true; p.start = now; p.t = 0; p.em = 0; p.rot = rnd(TAU); p.side = 0; p.homing = false; p.arc = 0;
    return p;
  }
  // throw st's projectile from src to tgt; returns the travel time (the hit lands then)
  function launch(src, tgt, st, big = 1, flight = 0) {
    const d = Math.hypot(tgt.x - src.x, tgt.z - src.z) || 1, p = slot();
    p.st = st; p.big = big * (st.big || 1); p.tid = tgt.id; p.dur = flight || flightTime(d, st.speed || 26);
    p.x0 = src.x + (tgt.x - src.x) / d * 0.5; p.y0 = chestY(src) * 1.1; p.z0 = src.z + (tgt.z - src.z) / d * 0.5;
    p.tx = tgt.x; p.ty = chestY(tgt); p.tz = tgt.z; p.arc = (st.arc || 0) * Math.min(1, d / 9); p.side = st.wob ? 1 : 0;
    p.x = p.x0; p.y = p.y0; p.z = p.z0;
    flash(p.x0, p.y0, p.z0, 1 * p.big, st.glow || st.c, 0.12, 0.6);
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
      if (u0 >= 1) { p.on = false; impact(st.imp, p.tx, p.ty, p.tz, st, p.big, dx / l, dz / l); continue; }
      const s = st.size * p.big, gc = st.glow === 0 ? 0 : (st.glow || st.c);
      if (gc) PS.imm(SP.glowK, p.x, p.y, p.z, s * 3, s * 3, 0, gc, 0.8, 0.5);   // inked glow: a spell in flight reads on pale ground too
      if (st.dart) PS.immLine(SP.streak, lx - dx / l * 0.8, ly, lz - dz / l * 0.8, p.x, p.y, p.z, 0.2, st.c, 1, 1);
      else { p.rot += (st.spin || 0) * dt; PS.imm(st.head, p.x, p.y, p.z, s, s, p.rot, st.c, 1, st.ha ? 1 : 0); }
      p.em += dt * 190;
      const ne = Math.floor(p.em); p.em -= ne;
      for (let q = 0; q < ne; q++) {
        const w = (q + Math.random()) / ne, tx = lx + (p.x - lx) * w, ty = ly + (p.y - ly) * w, tz = lz + (p.z - lz) * w;
        const i = spr(gc ? SP.glowK : SP.glow, tx + rs(0.06), ty + rs(0.06), tz + rs(0.06), rs(0.3), rs(0.3), rs(0.3), 0.3, s * (gc ? 1 : 0.6), 0.04, st.trail || st.c, st.trail || st.c, gc ? 0.5 : 0.22, gc ? 0.55 : 1); PS.fin[i] = 0; PS.fout[i] = 1;
        if (st.notes && Math.random() < 0.3) { const j = spr(SP.note, p.x, p.y, p.z, rs(0.8), rnd(0.5, 1.5), rs(0.8), 0.7, 0.3, 0.2, st.c, st.c, 1, 0); PS.rot[j] = rs(0.4); }
      }
    }
  }

  // ---------------------------------------------------------------- events
  function basicStyle(e) {
    if (e.isPet) return /turret/i.test(e.name || '') ? PET_TURRET : PET_MELEE;
    const cid = e.classId || e.cls;
    if (cid && BASIC[cid]) return BASIC[cid];
    if (e.ranged || (e.basic && e.basic.range > 6)) { if (e.tint) { let s = e._fxRanged; if (!s) { const c = cssInt(e.tint); s = e._fxRanged = { ...MON_RANGED, c, glow: c, trail: c }; } return s; } return MON_RANGED; }
    return MON_MELEE;
  }
  function onDmg(ev, late) {
    const tgt = ent(ev.id), src = ev.src != null ? ent(ev.src) : null;
    if (!late) {
      const used = ev.ability === 'basic' ? -1 : useDelay(ev.src, ev.t, ev.ability);
      const ab = ev.ability === 'basic' ? null : findAb(src, ev.ability);
      ev.tick = ev.ability !== 'basic' && used < 0 && (src ? !!(ab && ab.dot) || ev.ability === 'burn' : true);
      if (ev.ability === 'basic' && src && tgt && src !== tgt && nearHero(tgt.x, tgt.z)) {
        const st = basicStyle(src);
        if (st.k === 'laser') { laserFx(src, tgt, st.c); }
        else if (st.k === 'proj' && Math.hypot(tgt.x - src.x, tgt.z - src.z) > 3.2) { defer(ev, launch(src, tgt, st, 0.85)); return; }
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
      if (meTgt) num('-' + ev.amount, ev.crit || frac > 0.2 ? 'hurt big' : 'hurt', x, hy, z, 1, 40, ev.crit ? 1.9 : 1.5, ev.crit ? 1.25 : 1);
      else if (meSrc && ev.tick) num(String(ev.amount), 'tick', x, hy, z, 0.8, 44, 1.3, 1);
      else if (meSrc && ev.crit) num(ev.amount + '!', 'crit', x, hy + 0.2, z, 1.25, 74, 2.1, 1.3);
      else if (meSrc) num(String(ev.amount), 'dmg', x, hy, z, 0.95, 58, 1.5, 1);
      else num(String(ev.amount), 'other', x, hy, z, 0.8, 40, 1.25, 1);
    }
    if (ev.tick) {
      const au = AURA[ev.ability], c = au ? au.c : 0xe03858;
      flash(x, y, z, 0.9, c, 0.2, 0.45);
      for (let k = 0; k < 3; k++) { const i = spr(au && au.cell != null ? au.cell : SP.drop, x + rs(0.4), y + rs(0.4), z + rs(0.4), rs(1), rnd(1, 2.4), rs(1), 0.55, 0.22, 0.12, c, c, 1, 0.25); PS.grav[i] = -8; }
      if (tgt) react(tgt, 0.3, c, 0, 0, 0.03);
      if (meTgt) ov.red.v = Math.max(ov.red.v, 0.18 + frac * 2);
      return;
    }
    const big = (ev.crit ? 1.5 : 1) * clamp(0.75 + frac * 5, 0.75, 1.7);
    // an inked impact mark first (it is what reads on pale ground), then the light and the sparks
    burst(x - dx * 0.25, y, z - dz * 0.25, (ev.crit ? 1.7 : 0.95) * big * (meTgt ? 0.8 : 1), meTgt ? 0xff4a34 : ev.crit ? 0xffc21e : 0xffd870, ev.crit ? 0.22 : 0.15);
    sparks(x, y, z, Math.round(clamp(4 + frac * 46, 4, 12) * (ev.crit ? 1.5 : 1)), 0xffffff, meTgt ? 0xff5a40 : 0xffd070, 6.5 * Math.sqrt(big), 0.1 * big, 0.34, dx * 0.7, dz * 0.7);
    flash(x - dx * 0.2, y, z - dz * 0.2, 0.9 * big, meTgt ? 0xff7050 : 0xffe9b8, 0.13, 0.8, 1);
    if (ev.crit) { burst(x, y, z, meTgt ? 1.7 : 2.8, meTgt ? 0xff4a34 : 0xffb010, 0.24, SP.pow, 0.3); flare(x, y, z, meTgt ? 2 : 3, meTgt ? 0xff9a80 : 0xffe080, 0.26); ringB(x, y, z, 0.4, meTgt ? 2.4 : 3.2, meTgt ? 0xff5a40 : 0xffc840, 0.3, 0.9); const i = spr(SP.star, x, y + 0.2, z, dx * 2, 4, dz * 2, 0.6, 0.55, 0.3, 0xfff4b0, 0xffb030, 1, 0.3); PS.grav[i] = -12; PS.vr[i] = 10; }
    if (tgt) {
      const heavy = tgt.boss || tgt.grubb || tgt.stationary ? 0.25 : 1, kn = clamp(0.1 + frac * 1.6, 0.1, 0.34) * (ev.crit ? 1.4 : 1) * heavy;
      react(tgt, meTgt ? 0.3 : ev.crit ? 0.9 : 0.6, meTgt ? 0xff8a70 : 0xffffff, dx * kn, dz * kn, clamp(0.06 + frac * 0.9, 0.06, 0.2) * (ev.crit ? 1.4 : 1));
    }
    if (meTgt) { ov.red.v = Math.max(ov.red.v, clamp(0.25 + frac * 3.2, 0, 1)); feel.onHurt(dx, dz, frac, ev.crit); }
    else if (meSrc) { const sty = ev.ability !== 'basic' ? ABILITY[ev.ability] : null; feel.onDealt(dx, dz, frac, ev.crit, !!(sty && sty.shake >= 0.15), nearK(x, z)); }
  }
  function onHeal(ev, late) {
    const tgt = ent(ev.id), src = ev.src != null ? ent(ev.src) : null;
    if (!tgt || !nearHero(tgt.x, tgt.z)) return;
    const st = ABILITY[ev.ability], c = st ? st.c : COL.heal;
    if (!late && src && src !== tgt && Math.hypot(tgt.x - src.x, tgt.z - src.z) > 2.5) {
      // a mote of the heal crosses over first
      const p = slot(), d = clamp(Math.hypot(tgt.x - src.x, tgt.z - src.z) / 30, 0.1, 0.4);
      p.st = HEAL_MOTE[c] || (HEAL_MOTE[c] = { k: 'proj', head: SP.sparkle, ha: 1, c: 0xffffff, glow: c, size: 0.5, spin: 6, imp: 'orb', trail: c });
      p.big = 1; p.tid = tgt.id; p.x0 = src.x; p.y0 = chestY(src) * 1.2; p.z0 = src.z; p.tx = tgt.x; p.ty = chestY(tgt); p.tz = tgt.z; p.dur = d; p.arc = 1.2; p.x = p.x0; p.y = p.y0; p.z = p.z0;
      defer(ev, d); return;
    }
    const me = tgt === hero || mine(src);
    num('+' + ev.amount, me ? 'heal' : 'heal small', tgt.x, headY(tgt), tgt.z, 1, 52, 1.5, 1);
    healFx(tgt, c, ev.amount / Math.max(1, tgt.maxHp), me ? 1 : 0.8);
    if (tgt === hero) ov.green.v = Math.max(ov.green.v, 0.55);
    if (st && st.icon === SP.smile) iconPop(SP.smile, tgt.x, headY(tgt) + 0.6, tgt.z, c, 0.9, 1, 0, tgt.id);
  }
  const HEAL_MOTE = {};
  function ccBurst(e, kind) {
    const x = e.x, z = e.z, y = chestY(e), hy = headY(e), r = bodyR(e), c = CC[kind] ? CC[kind].c : 0xffffff;
    switch (kind) {
      case 'stun':
        flare(x, hy, z, 2.6, c, 0.3); ringB(x, hy, z, 0.3, 2.4, c, 0.3, 0.9);
        for (let k = 0; k < 6; k++) { const a = k * TAU / 6, i = spr(SP.star, x, hy, z, Math.cos(a) * 3, rnd(2, 4), Math.sin(a) * 3, 0.7, 0.42, 0.2, 0xfff8c0, c, 1, 0.3); PS.grav[i] = -12; PS.vr[i] = rs(10); PS.fin[i] = 0; }
        react(e, 0.6, c, 0, 0, 0.16); break;
      case 'root': {
        const i = dec(DC.vines, x, z, 0.5, r * 1.2, r * 3.8, 0xb8ff8a, c, 0.9, 0.5); PD.grow[i] = 4; PD.vr[i] = 2;
        for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + rnd(0.5), j = spr(SP.vine, x + Math.cos(a) * r * 0.9, 0.5, z + Math.sin(a) * r * 0.9, 0, 1.2, 0, 0.5, 0.3, 1.2, 0xa8f080, c, 1, 0); PS.grow[j] = 4; PS.drag[j] = 4; PS.rot[j] = rs(0.3); PS.fout[j] = 0.3; }
        flutter(x, 0.6, z, 7, SP.leaf, 0x8ee060, 2.6, 0.26, 1); puffs(x, 0.1, z, 3, 0x6a5a3a, 1, 0.5, 0.5, 0.3, 0.35); react(e, 0.45, c, 0, 0, 0.08); break;
      }
      case 'snare': {
        const i = dec(DC.frost, x, z, 0.6, r * 1.2, r * 3.8, 0xffffff, c, 0.9, 0.7); PD.grow[i] = 4; PD.rot[i] = rnd(TAU);
        for (let k = 0; k < 6; k++) { const a = rnd(TAU), j = spr(SP.flake, x + Math.cos(a) * r, rnd(0.2, 0.9), z + Math.sin(a) * r, Math.cos(a) * 1.5, rnd(0.6, 1.8), Math.sin(a) * 1.5, 0.7, 0.36, 0.16, 0xffffff, c, 1, 0.7); PS.vr[j] = rs(4); PS.drag[j] = 2; }
        puffs(x, 0.2, z, 3, 0xdff4ff, 1.1, 0.6, 0.5, 0.25, 0.3); react(e, 0.45, c, 0, 0, 0.06); break;
      }
      case 'mez': {
        const i = spr(SP.spiral, x, hy + 0.3, z, 0, 0, 0, 0.5, 0.3, 1.9, 0xffffff, c, 1, 0.5); PS.vr[i] = -13; PS.grow[i] = 3;
        const j = dec(DC.spiral, x, z, 0.7, r * 1.5, r * 5, c, 0xd070ff, 0.8, 0.8); PD.vr[j] = 5; PD.grow[j] = 3;
        rise(x, z, 8, SP.sparkle, c, r * 1.4, 0.3, y * 1.4, 0.3, 0.8, -1, 1, 1.2); react(e, 0.5, c); break;
      }
      case 'silence': iconPop(SP.mute, x, hy + 0.5, z, 0xffffff, 1.3, 0.7, 0, e.id); ringB(x, hy, z, 0.4, 2.2, c, 0.3, 0.7); react(e, 0.4, c); break;
      case 'fear': {
        iconPop(SP.fear, x, hy + 0.5, z, 0xd8c0ff, 1.4, 0.7, 0, e.id);
        puffs(x, y, z, 6, 0x3a2060, 1.5, 0.7, 0.6, 0.6, 0.6); ringG(x, z, r, r * 5, c, 0.4, 0.7);
        debris(x, hy, z, 3, SP.drop, 0xa8d8ff, 2, 0.16, 0.6); react(e, 0.5, c, 0, 0, 0.14); break;
      }
    }
  }
  function onCC(ev, late) {
    const tgt = ent(ev.id);
    // thrown crowd control: the burst and the held look (statuses) both wait for the projectile to arrive
    if (!late) {
      const d = useDelay(ev.src, ev.t, null), effect = tgt?.cc?.[ev.kind];
      if (d > 0) {
        if (!effect || effect.src !== ev.src) return;
        arrivals.set(effect, now + d);
        defer({ ...ev, effect }, d);
        return;
      }
    }
    if (ev.effect && (tgt?.cc?.[ev.kind] !== ev.effect || ev.effect.until <= world.t)) return;
    if (!tgt || !nearHero(tgt.x, tgt.z)) return;
    const s = CC[ev.kind] || { c: 0xe9a0ff, label: String(ev.kind).toUpperCase() };
    num(`${s.label} ${ev.dur}s${ev.dr ? ` (DR ${['', '\u00bd', '\u00bc'][ev.dr] || ''})` : ''}`, 'cc', tgt.x, headY(tgt) + 0.45, tgt.z, 1.3, 40, 1.5, 1, '#' + s.c.toString(16).padStart(6, '0'));
    ccBurst(tgt, ev.kind);
    if (tgt === hero) shake(0.2);
  }
  function onCCEnd(ev) {
    const e = ent(ev.id); if (!e || !e.alive || ev.why !== 'broken' || !nearHero(e.x, e.z)) return;
    const c = CC[ev.kind] ? CC[ev.kind].c : 0xffffff, x = e.x, z = e.z, y = chestY(e);
    if (ev.kind === 'root') { flutter(x, 0.5, z, 8, SP.leaf, 0x8ee060, 3, 0.26, 0.9); debris(x, 0.5, z, 4, SP.vine, c, 3, 0.4, 0.6); }
    else if (ev.kind === 'mez') { ringB(x, headY(e), z, 0.5, 2.6, c, 0.3, 0.8); sparks(x, headY(e), z, 8, 0xffffff, c, 5, 0.09, 0.4, 0, 0, -4); }
    else if (ev.kind === 'snare') debris(x, 0.4, z, 6, SP.shard, 0xd8f4ff, 3.5, 0.2, 0.6, 0.5);
    else { ringB(x, y, z, 0.5, 2.4, c, 0.3, 0.7); sparks(x, y, z, 6, 0xffffff, c, 5, 0.09, 0.4); }
  }
  function onText(ev) {
    if (ev.x == null || !nearHero(ev.x, ev.z)) return;
    const e = ent(ev.id), t = String(ev.text), x = e ? e.x : ev.x, z = e ? e.z : ev.z, hy = e ? headY(e) : 2.2, y = e ? chestY(e) : 1;
    if (/^\+\d+ XP/.test(t)) { num(t, 'xp', ev.x, 2.9, ev.z, 1.3, 46, 1.3, 1); return; }
    if (t === 'DODGE') { num('DODGE', 'miss', x, hy, z); for (let k = 0; k < 3; k++) { const i = spr(SP.line, x + rs(0.3), y + (k - 1) * 0.35, z + rs(0.3), 0, 0, 0, 0.22, 1.2, 2, 0xdff8ff, 0x60f0ff, 0.8, 1); PS.fin[i] = 0; } if (e) react(e, 0, 0, rs(0.3), rs(0.3), 0); return; }
    if (t === 'GUARDED') {
      num('GUARDED', 'miss', x, hy, z, 0.95, 58, 1.45, 1, '#9cd0ff'); iconPop(SP.shield, x, y + 0.2, z, 0x8ac4ff, 1.2, 0.5, 0.2); sparks(x, y, z, 6, 0xffffff, 0x8ac4ff, 6, 0.1, 0.3);
      const au = e && e.auras, ga = au && au.find(a => a.key === 'guarded'), gd = ga ? ent(ga.src) : null;
      if (gd && gd.alive) {   // the blow lands on the guardian's shield instead
        const gy = chestY(gd); line(SP.streak, x, y, z, gd.x, gy, gd.z, 0.7, 0x8ac4ff, 0.22, 0.9);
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
    if (/^EXPIRED/.test(t)) { num('EXPIRED!', 'warn', x, 2, z, 1.2, 50, 1.9, 1); ringG(x, z, 1, 8, COL.poison, 0.45, 0.9); puffs(x, 0.6, z, 9, 0x7ab030, 2.2, 0.9, 1.6, 0.8, 0.6); debris(x, 0.8, z, 9, SP.goo, COL.poison, 5, 0.26, 0.9); flash(x, 1, z, 4.5, COL.poison, 0.25); shake(0.3, x, z); return; }
    if (/^ROAR/.test(t)) { for (let k = 0; k < 3; k++) { const i = ringG(x, z, 2, 22, 0xa050e0, 0.7, 0.8); PD.age[i] = -k * 0.12; } shake(0.45, x, z); }
    else if (t === 'FIRE BREATH') shake(0.3, x, z);
    else if (t === 'SWAT') { if (e) bluntFx(x + Math.sin(e.face || 0) * 3, 1.2, z + Math.cos(e.face || 0) * 3, 0xffe0b0, 0xffffff, 1.8); shake(0.5, x, z); }
    else if (/^CALLS FOR HELP/.test(t)) { for (let k = 0; k < 2; k++) { const i = ringB(x, hy, z, 0.5, 3.5, 0xffd060, 0.45, 0.7, SP.ring); PS.age[i] = -k * 0.15; } iconPop(SP.bang, x, hy + 0.5, z, 0xffd060, 1, 0.9); }
    else if (/^FLEES/.test(t)) debris(x, hy, z, 4, SP.drop, 0xa8d8ff, 2, 0.16, 0.6);
    else if (/SLIDES HOME/.test(t)) puffs(ev.x, 0.2, ev.z, 8, COL.dust, 2, 1, 1.5, 0.5, 0.5);
    num(t, /REPOSSESSORS|ENRAGE|LAP|ROAR|FIRE BREATH|SWAT/.test(t) ? 'warn' : 'txt', ev.x, e ? hy + 0.4 : 2.4, ev.z, 1.5, 46, 1.6, 1);
  }
  const RAGE = { k: 'buff', c: 0xff2a18, rage: 1, icon: SP.flame };
  function onCast(ev) {
    const e = ent(ev.id); if (!e || !nearHero(e.x, e.z)) return;
    const st = styleOf(ev.ability, findAb(e, ev.ability));
    ringG(e.x, e.z, bodyR(e) * 4.5, bodyR(e) * 1.6, st.c, 0.35, 0.6, DC.ring);
    flash(e.x, chestY(e) * 1.1, e.z, 1.2, st.c, 0.2, 0.5);
  }
  function onUse(ev) {
    const src = ent(ev.id); if (!src) return;
    const ab = findAb(src, ev.ability), st = styleOf(ev.ability, ab), tgt = ev.tgt != null ? ent(ev.tgt) : null;
    if (!nearHero(src.x, src.z, 55)) { noteUse(ev.id, ev.t, ev.ability, 0); return; }
    const R = recs.get(src.id), sx = src.x, sz = src.z, sy = chestY(src), c = st.c;
    let delay = 0, dx = 0, dz = 0, dist = 0;
    if (tgt && tgt !== src) { dist = Math.hypot(tgt.x - sx, tgt.z - sz) || 1; dx = (tgt.x - sx) / dist; dz = (tgt.z - sz) / dist; }
    switch (st.k) {
      case 'slash': case 'stab': case 'claw': case 'blunt':
        if (tgt && tgt !== src) { if (dist > 6 && R) dashFx(R.px, R.pz, sx, sz, c, sy); meleeFx(src, tgt, st, 1); }
        break;
      case 'spin': {
        const d = (st.r || 5) * 1.25 / 0.84;
        for (let k = 0; k < 3; k++) { const i = spr(SP.slash, sx, sy * 0.9, sz, 0, 0, 0, 0.42, d * 0.7, d, k === 1 ? 0xffffff : c, c, k === 1 ? 0.6 : 0.7, k === 1 ? 1 : 0.75); PS.mode[i] = 2; PS.rot[i] = k * TAU / 3; PS.vr[i] = -15; PS.fin[i] = 0; PS.fout[i] = 0.6; PS.grow[i] = 3; PS.fol[i] = src.id; }
        ringG(sx, sz, 2, (st.r || 5) * 2.05, c, 0.4, 0.9, DC.ring); ringG(sx, sz, 1, (st.r || 5) * 1.6, 0xffffff, 0.3, 0.5); puffs(sx, 0.1, sz, 6, COL.dust, 1.4, 0.6, 2, 0.4, 0.4); if (st.shake) shake(st.shake, sx, sz);
        break;
      }
      case 'dash':
        if (R) dashFx(R.px, R.pz, sx, sz, c, sy);
        if (tgt) { bluntFx(tgt.x - dx * 0.3, chestY(tgt), tgt.z - dz * 0.3, c, 0xffffff, 1.3); puffs(tgt.x, 0.2, tgt.z, 4, COL.dust, 1.3, 0.5, 0.7, 0.4, 0.4); }
        if (st.shake) shake(st.shake, sx, sz);
        break;
      case 'leap': if (R) leapFx(R.px, R.pz, sx, sz, st); break;
      case 'pull':
        if (tgt) {
          const T = recs.get(tgt.id);
          if (T) dashFx(T.px, T.pz, tgt.x, tgt.z, c, chestY(tgt));
          line(SP.streak, sx, sy, sz, T ? T.px : tgt.x, chestY(tgt), T ? T.pz : tgt.z, 0.55, c, 0.3, 0.8);
          const i = dec(DC.arrows, sx, sz, 0.4, 7, 2.4, c, c, 0.9, 0.8); PD.grow[i] = 2;
          iconPop(SP.horn, sx, headY(src) + 0.5, sz, c, 1, 0.8, 0, src.id); shake(0.15, sx, sz);
        }
        break;
      case 'proj': if (tgt) {
        const travel = launch(src, tgt, st, 1, ev.flight);
        delay = ev.flight ? 0 : travel;  // simulation-timed hits already arrive on the impact beat
      } break;
      case 'laser': if (tgt) { laserFx(src, tgt, c); delay = 0.03; } break;
      case 'tether': if (tgt) { tetherFx(src, tgt, st); delay = 0.06; } break;
      case 'vine': if (tgt) { line(SP.streak, sx, 0.3, sz, tgt.x, 0.3, tgt.z, 0.5, c, 0.4, 0.8); for (let k = 0; k < 5; k++) { const u = (k + 0.5) / 5, i = spr(SP.vine, sx + (tgt.x - sx) * u, 0.4, sz + (tgt.z - sz) * u, 0, 1, 0, 0.5, 0.3, 0.9, 0xa8f080, c, 1, 0); PS.age[i] = -u * 0.12; PS.grow[i] = 4; PS.drag[i] = 4; } delay = 0.12; } break;
      case 'mark':
        if (tgt) {
          const i = spr(st.icon, tgt.x, headY(tgt) + 1.8, tgt.z, 0, -9, 0, 0.75, 1.9, 1, 0xffffff, c, 1, 0.1); PS.drag[i] = 7; PS.fin[i] = 0; PS.fout[i] = 0.3; PS.rot[i] = rs(0.25);
          const j = ringB(tgt.x, chestY(tgt), tgt.z, 3, 0.6, c, 0.3, 0.8, SP.ring); PS.age[j] = -0.08;
          rise(tgt.x, tgt.z, 7, st.icon === SP.pct ? SP.pct : SP.sparkle, c, bodyR(tgt) * 1.3, 0.2, chestY(tgt) * 1.5, 0.3, 0.8, tgt.id, st.icon === SP.pct ? 0.2 : 1, 1.3);
          const k = dec(DC.rune, tgt.x, tgt.z, 0.7, 1.4, bodyR(tgt) * 4.4, c, c, 0.8, 0.8); PD.vr[k] = -3; PD.grow[k] = 4;
          flash(sx, sy * 1.1, sz, 1.2, c, 0.18, 0.6); delay = 0.12;
        }
        break;
      case 'implode':
        if (tgt) {
          const y = chestY(tgt);
          for (let k = 0; k < 2; k++) { const i = ringB(tgt.x, y, tgt.z, 3.6, 0.3, c, 0.34, 0.9, SP.ring2); PS.age[i] = -k * 0.1; PS.grow[i] = 1; PS.fin[i] = 0.3; PS.fout[i] = 0.2; }
          const j = dec(DC.arrows, tgt.x, tgt.z, 0.45, 5, 1.2, c, c, 0.9, 0.8); PD.grow[j] = 1.5;
          for (let k = 0; k < 10; k++) { const a = rnd(TAU), d = rnd(1.4, 2.2), i = spr(SP.dot, tgt.x + Math.cos(a) * d, y + rs(0.8), tgt.z + Math.sin(a) * d, -Math.cos(a) * d * 3.2, 0, -Math.sin(a) * d * 3.2, 0.3, 0.26, 0.06, 0xffffff, c, 1, 1); PS.fin[i] = 0.2; PS.fout[i] = 0.2; }
          react(tgt, 0.5, c, 0, 0, 0.26); flash(sx, sy * 1.1, sz, 1.2, c, 0.18, 0.6); delay = 0.1;
        }
        break;
      case 'spikes':
        if (tgt) {
          const r = bodyR(tgt);
          for (let k = 0; k < 7; k++) { const a = k * TAU / 7, i = spr(SP.streak, tgt.x + Math.cos(a) * r * 1.1, 0.2, tgt.z + Math.sin(a) * r * 1.1, Math.cos(a) * 0.6, rnd(9, 13), Math.sin(a) * 0.6, 0.4, 0.34, 0.2, 0xfff0b0, c, 1, 1); PS.mode[i] = 1; PS.str[i] = 0.09; PS.drag[i] = 6; PS.age[i] = -k * 0.012; PS.fin[i] = 0; PS.fout[i] = 0.5; }
          debris(tgt.x, 0.6, tgt.z, 5, SP.coin, COL.gold, 3, 0.24, 0.9); ringG(tgt.x, tgt.z, r, r * 5, c, 0.4, 0.85); flash(tgt.x, chestY(tgt), tgt.z, 2.4, st.c2 || c, 0.25, 0.6);
          iconPop(SP.tag, tgt.x, headY(tgt) + 0.5, tgt.z, c, 1, 0.9, 0, tgt.id); flash(sx, sy * 1.1, sz, 1.2, c, 0.18, 0.6); delay = 0.08;
        }
        break;
      case 'mez': if (tgt) { impact('mez', tgt.x, chestY(tgt), tgt.z, st, 1, 0, 0); line(SP.streak, sx, sy * 1.1, sz, tgt.x, headY(tgt), tgt.z, 0.3, c, 0.25, 0.6); flash(sx, sy * 1.1, sz, 1.2, c, 0.18, 0.6); delay = 0.08; } break;
      case 'stamp':
        if (tgt) {
          const hy = headY(tgt), i = spr(SP.bang, tgt.x, hy + 0.3, tgt.z, 0, 0, 0, 0.55, 3, 1.1, 0xffffff, c, 1, 0.15); PS.grow[i] = 6; PS.fin[i] = 0; PS.fout[i] = 0.35; PS.fol[i] = tgt.id;
          ringB(tgt.x, chestY(tgt), tgt.z, 0.5, 3.2, c, 0.28, 0.9); bluntFx(tgt.x, chestY(tgt), tgt.z, c, 0xffffff, 1.2);
          line(SP.streak, sx, sy * 1.1, sz, tgt.x, chestY(tgt), tgt.z, 0.4, c, 0.18, 0.7); shake(0.14, tgt.x, tgt.z);
        }
        break;
      case 'mat':
        if (tgt) {
          const i = dec(DC.mat, tgt.x, tgt.z, 1.6, 0.6, bodyR(tgt) * 5 + 1.2, c, c, 1, 0); PD.asp[i] = 0.66; PD.rot[i] = Math.atan2(dx, dz); PD.grow[i] = 6; PD.fout[i] = 0.25;
          flutter(tgt.x, 0.4, tgt.z, 5, SP.leaf, 0x8ee060, 2.4, 0.24, 0.9); line(SP.streak, sx, sy, sz, tgt.x, 0.2, tgt.z, 0.4, 0xffe0a0, 0.22, 0.6); delay = 0.06;
        }
        break;
      case 'aoeT':
        if (tgt) {
          const r = st.r || 6, i = dec(DC.rune, tgt.x, tgt.z, 1, r * 1.2, r * 2.1, 0xffffff, c, 0.95, 0.85); PD.vr[i] = 2; PD.grow[i] = 4; PD.fout[i] = 0.5;
          ringG(tgt.x, tgt.z, 1, r * 2.2, c, 0.5, 0.9); const j = dec(DC.spiral, tgt.x, tgt.z, 0.9, r * 0.8, r * 1.9, c, c, 0.6, 0.9); PD.vr[j] = -5; PD.grow[j] = 3;
          for (let k = 0; k < 16; k++) { const a = rnd(TAU), d = rnd(1, r), q = spr(SP.paper, tgt.x + Math.cos(a) * d, rnd(0.6, 2.4), tgt.z + Math.sin(a) * d, -Math.sin(a) * 4, rnd(0.5, 2), Math.cos(a) * 4, rnd(0.7, 1.1), 0.34, 0.26, COL.paper, c, 1, 0.1); PS.vr[q] = rs(8); PS.drag[q] = 1.5; PS.rot[q] = rnd(TAU); }
          flash(tgt.x, 1.2, tgt.z, r * 1.4, c, 0.3, 0.5); shake(0.2, tgt.x, tgt.z);
        }
        break;
      case 'drop':
        if (tgt) {
          const r = st.r || 4, T = 0.3, x = tgt.x, z = tgt.z;
          const i = dec(DC.disc, x, z, T, 1.2, r * 1.9, 0x0a0806, 0x0a0806, 0.75, 0); PD.fin[i] = 0.5; PD.fout[i] = 0.1; PD.grow[i] = 1;
          const k = dec(DC.reticle, x, z, T, r * 2.4, r * 2, 0xff5030, 0xff5030, 0.9, 0.6); PD.vr[k] = 3; PD.fout[k] = 0.1;
          for (let q = 0; q < 3; q++) { const j = spr(q ? SP.crate : SP.pallet, x + (q ? rs(1.2) : 0), 11 + q * 1.2, z + (q ? rs(1.2) : 0), 0, -36, 0, T + q * 0.012, q ? 1.3 : 3.6, q ? 1.3 : 3.6, st.c, st.c, 1, 0); PS.fin[j] = 0.1; PS.fout[j] = 0.02; PS.rot[j] = rs(0.2); }
          const j = ringG(x, z, 1, r * 2.3, 0xfff0d0, 0.45, 0.9); PD.age[j] = -T;
          const cr = dec(DC.crack, x, z, 4, r * 1.2, r * 1.6, 0x140e08, 0x140e08, 0.8, 0); PD.age[cr] = -T; PD.fout[cr] = 0.3; PD.rot[cr] = rnd(TAU);
          debris(x, 0.4, z, 16, SP.shard, COL.wood, 6.5, 0.34, 1, 0, T); debris(x, 0.4, z, 3, SP.crate, st.c, 4, 0.5, 1, 0, T);
          puffs(x, 0.2, z, 10, 0xd4c2a0, 2.2, 0.9, r * 0.5, 0.7, 0.55, T); const f = flash(x, 0.8, z, r * 1.6, 0xffe8c0, 0.2, 0.7); PS.age[f] = -T;
          defer({ type: 'shake', v: 0.42, x, z }, T); delay = T;
        }
        break;
      case 'taunt':
        if (tgt) {
          const i = spr(SP.bang, tgt.x, headY(tgt) + 0.4, tgt.z, 0, 0, 0, 0.9, 2.2, 1, 0xffffff, c, 1, 0.1); PS.grow[i] = 6; PS.fin[i] = 0; PS.fout[i] = 0.3; PS.fol[i] = tgt.id;
          ringG(sx, sz, 1, 9, c, 0.4, 0.8); line(SP.streak, tgt.x, chestY(tgt), tgt.z, sx, sy, sz, 0.4, c, 0.3, 0.7); flare(sx, sy * 1.3, sz, 2.2, c, 0.25);
          react(tgt, 0.5, c);
        }
        break;
      case 'guard': {
        const a = tgt || src;
        iconPop(SP.shield, a.x, headY(a) + 0.5, a.z, c, 1.2, 1, 0.1, a.id); ringG(a.x, a.z, 0.8, 4, c, 0.45, 0.8, DC.hex);
        if (tgt && tgt !== src) { line(SP.chain, sx, sy, sz, tgt.x, chestY(tgt), tgt.z, 0.8, 0x9fd0ff, 0.4, 1, 0); line(SP.streak, sx, sy, sz, tgt.x, chestY(tgt), tgt.z, 0.8, c, 0.35, 0.8); const i = ringB(tgt.x, chestY(tgt), tgt.z, tall(tgt) * 1.9, tall(tgt) * 1.1, c, 0.35, 0.9, SP.bubble); PS.grow[i] = 1; PS.fol[i] = tgt.id; burst(sx, sy, sz, 1.1, c, 0.16); }
        rise(a.x, a.z, 8, SP.sparkle, c, 0.9, 0.1, 1.2, 0.3, 0.8, a.id);
        break;
      }
      case 'buff': buffFx(src, st); break;
      case 'petbuff': { const pet = ent(src.petId); if (pet) buffFx(pet, RAGE_PET, 1.1); flash(sx, sy * 1.1, sz, 1.2, c, 0.18, 0.6); break; }
      case 'petcmd': {
        const pet = ent(src.petId), P = pet && recs.get(pet.id);
        if (pet && P) dashFx(P.px, P.pz, pet.x, pet.z, c, 0.8);
        if (tgt) { const i = dec(DC.reticle, tgt.x, tgt.z, 0.6, bodyR(tgt) * 6, bodyR(tgt) * 3, c, c, 0.95, 0.6); PD.vr[i] = 4; bluntFx(tgt.x, chestY(tgt), tgt.z, c, 0xffffff, 1.2); }
        iconPop(SP.bang, sx, headY(src) + 0.5, sz, c, 1, 0.7, 0, src.id); shake(0.14, sx, sz);
        break;
      }
      case 'chant': case 'song': {
        for (let k = 0; k < 2; k++) { const i = dec(DC.wave, sx, sz, 0.8, 1.5, 11, c, c, 0.55, 0.8); PD.age[i] = -k * 0.2; PD.grow[i] = 2; PD.fout[i] = 0.8; }
        iconPop(st.icon != null ? st.icon : SP.note, sx, headY(src) + 0.6, sz, c, 1.1, 1, 0, src.id);
        rise(sx, sz, 8, st.k === 'song' ? SP.note : SP.sparkle, c, 1.2, 0.8, 2, 0.36, 1.1, src.id, st.k === 'song' ? 0 : 1, 1.3); flash(sx, sy, sz, 2.2, c, 0.3, 0.5);
        break;
      }
      case 'healcast': flash(sx, sy * 1.15, sz, 1.5, c, 0.22, 0.65); flare(sx, sy * 1.15, sz, 1.8, c, 0.22); break;
      case 'healwave': {
        const r = Math.min(st.r || 10, 8);
        for (let k = 0; k < 2; k++) { const i = ringG(sx, sz, 1, r * 2, c, 0.7, 0.6); PD.age[i] = -k * 0.15; }
        rise(sx, sz, 16, SP.plus, c, 3, 0.2, 1.5, 0.3, 1, -1, 0.55, 2); flash(sx, sy, sz, 4, c, 0.35, 0.6);
        break;
      }
      case 'cleanse': {
        const a = tgt || src, x = a.x, z = a.z, h = tall(a);
        for (let k = 0; k < 10; k++) { const an = rnd(TAU), i = spr(st.coin ? SP.coin : SP.bubble, x + Math.cos(an) * 0.6, rnd(0.2, h), z + Math.sin(an) * 0.6, Math.cos(an) * 1.2, rnd(1.5, 3), Math.sin(an) * 1.2, rnd(0.6, 1), st.coin ? 0.26 : 0.2, st.coin ? 0.2 : 0.5, 0xffffff, c, 1, st.coin ? 0.1 : 0.7); PS.drag[i] = 1.2; if (st.coin) PS.vr[i] = rs(9); }
        const i = ringB(x, chestY(a), z, h * 0.5, h * 1.7, c, 0.4, 0.6, SP.bubble); PS.fol[i] = a.id;
        ringG(x, z, 0.8, 5, c, 0.45, 0.85); flare(x, chestY(a), z, 3, c, 0.3); react(a, 0.8, 0xffffff, 0, 0, 0.1);
        if (st.coin) iconPop(SP.shield, x, headY(a) + 0.5, z, c, 1.1, 1, 0.1, a.id);
        break;
      }
      case 'smoke': smokeFx(src, st); break;
      case 'roar': {
        const r = st.r || 8, hy = headY(src);
        for (let k = 0; k < 3; k++) { const i = ringG(sx, sz, 1.5, r * 2.1, c, 0.6, 0.8, k === 1 ? DC.wave : DC.shock); PD.age[i] = -k * 0.1; }
        for (let k = 0; k < 2; k++) { const i = ringB(sx, hy - 0.3, sz, 0.5, 4, c, 0.4, 0.7, SP.ring); PS.age[i] = -k * 0.12; }
        if (st.buff) { rise(sx, sz, 8, SP.flame, c, 1, 0.2, 1.4, 0.4, 0.7, src.id, 1, 3); iconPop(SP.arrow, sx, hy + 0.5, sz, c, 1, 0.9, 0, src.id); }
        puffs(sx, 0.1, sz, 5, COL.dust, 1.3, 0.6, 1.4, 0.3, 0.35); shake(st.shake || 0.2, sx, sz);
        break;
      }
      case 'stomp': {
        const r = st.r || 5;
        ringG(sx, sz, 1, r * 2.2, 0xfff0d8, 0.45, 0.9); const i = dec(DC.crack, sx, sz, 4, r * 0.8, r * 1.5, 0x140e08, 0x140e08, 0.8, 0); PD.fout[i] = 0.3; PD.rot[i] = rnd(TAU);
        puffs(sx, 0.1, sz, 10, COL.dust, 2, 0.9, r * 0.5, 0.6, 0.5); debris(sx, 0.3, sz, 10, SP.shard, 0x8a8074, 6, 0.3, 1); shake(st.shake || 0.3, sx, sz);
        break;
      }
      case 'iceburst': if (tgt) { impact('ice', tgt.x, chestY(tgt), tgt.z, st, 1.3, 0, 0); flare(tgt.x, chestY(tgt), tgt.z, 3, c, 0.3); line(SP.streak, sx, sy, sz, tgt.x, chestY(tgt), tgt.z, 0.4, c, 0.2, 0.7); } break;
      case 'spore': {
        const a = st.r ? src : (tgt || src), r = st.r || 1.6;
        for (let k = 0; k < (st.r ? 14 : 6); k++) { const an = rnd(TAU), d = rnd(r), i = spr(SP.smoke, a.x + Math.cos(an) * d, rnd(0.3, 1.6), a.z + Math.sin(an) * d, rs(0.5), rnd(0.1, 0.5), rs(0.5), st.r ? rnd(2.5, 4) : rnd(0.8, 1.4), 1, 2.4, c, 0x7a9030, 0.5, 0.15); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(0.8); PS.fin[i] = 0.2; PS.fout[i] = 0.5; }
        rise(a.x, a.z, 8, SP.dot, c, r, 0.2, 1.4, 0.14, 1.2, -1, 0.6, 0.6);
        break;
      }
      case 'drain':
        if (tgt) for (let k = 0; k < 9; k++) { const u = k / 9, i = spr(SP.dot, tgt.x + rs(0.3), chestY(tgt) + rs(0.4), tgt.z + rs(0.3), (sx - tgt.x) / 0.45, (sy - chestY(tgt)) / 0.45, (sz - tgt.z) / 0.45, 0.45, 0.3, 0.1, 0xe0b0ff, c, 1, 1); PS.age[i] = -u * 0.4; PS.fin[i] = 0.2; PS.fout[i] = 0.2; }
        break;
      default: break;
    }
    noteUse(ev.id, ev.t, ev.ability, delay);
    if (delay > 0 && tgt && (ab?.debuff || ab?.dot)) {
      for (const aura of tgt.auras || []) {
        if (aura.src === src.id && (aura.key === ab.id || aura.key === ab.debuff?.key)) arrivals.set(aura, now + delay);
      }
    }
  }
  const RAGE_PET = { k: 'buff', c: 0xff4020, rage: 1, icon: SP.gear };
  function onSummon(ev) {
    const e = ent(ev.id); if (!e || !nearHero(e.x, e.z)) return;
    const x = e.x, z = e.z, turret = /turret/i.test(e.name || '');
    if (turret) { const i = spr(SP.crate, x, 7, z, 0, -34, 0, 0.2, 1.2, 1.2, COL.wood, COL.wood, 1, 0); PS.fout[i] = 0.02; PS.fin[i] = 0.2; debris(x, 0.4, z, 8, SP.shard, COL.wood, 4, 0.26, 0.8, 0, 0.2); }
    else iconPop(SP.gear, x, tall(e) + 0.8, z, 0xffc060, 1.1, 1);
    ringG(x, z, 0.6, 5, 0xffe0a0, 0.45, 0.85); puffs(x, 0.2, z, 8, COL.dust, 1.8, 0.8, 1, 0.6, 0.55, turret ? 0.2 : 0);
    const f = flash(x, 0.8, z, 3, 0xffd890, 0.25, 0.7); PS.age[f] = turret ? -0.2 : 0;
    rise(x, z, 8, SP.sparkle, 0xffd890, 1, 0.2, 1.4, 0.3, 0.8);
    shake(0.12, x, z);
  }
  function onArc(ev) {
    if (ev.x == null || !nearHero(ev.x, ev.z)) return;
    const f = (ev.face || 0) + (ev.arc === 'behind' ? Math.PI : 0), r = ev.range || 5, c = ev.fire ? 0xff6a18 : 0xffe8d0;
    if (ev.fire) {
      breath(ev);   // the flames themselves: stepBreath
      const s = dec(DC.scorch, ev.x + Math.sin(f) * r * 0.55, ev.z + Math.cos(f) * r * 0.55, 4.5, r * 0.6, r * 1.3, 0x140a06, 0x140a06, 0.7, 0); PD.fout[s] = 0.4; PD.fin[s] = 0.12; PD.grow[s] = 3; PD.age[s] = -(ev.windup || 0);
    } else {
      const i = dec(DC.cone, ev.x, ev.z, 0.45, r * 1.3, r * 2.05, 0xffffff, c, 0.85, 0.5); PD.rot[i] = f; PD.grow[i] = 3; PD.fin[i] = 0;
      const e = ent(ev.id), y = e ? chestY(e) * 0.7 : 1, d = r * 2 / 0.84;
      const j = spr(SP.slash, ev.x, y, ev.z, 0, 0, 0, 0.3, d * 0.8, d, 0xffffff, c, 0.9, 0.8); PS.mode[j] = 2; PS.rot[j] = f - Math.PI / 2 - 0.8; PS.vr[j] = 6; PS.fin[j] = 0; PS.fout[j] = 0.6;
      puffs(ev.x + Math.sin(f) * r * 0.6, 0.1, ev.z + Math.cos(f) * r * 0.6, 5, COL.dust, 1.5, 0.6, r * 0.4, 0.4, 0.4);
    }
    shake(0.2, ev.x, ev.z);
  }
  function onDeath(ev) {
    const e = ent(ev.id), x = e ? e.x : ev.x, z = e ? e.z : ev.z;
    if (hero && ev.id === hero.id) { heroDied = true; ov.red.v = 1; feel.setTrauma(FEEL.heroDeath.trauma); }
    if (x == null || !nearHero(x, z)) return;
    deathFx(e, x, z, ev.killer);
  }
  function onEvent(ev, late) {
    switch (ev.type) {
      case 'dmg': onDmg(ev, late); break;
      case 'heal': onHeal(ev, late); break;
      case 'cc': onCC(ev, late); break;
      case 'ccEnd': onCCEnd(ev); break;
      case 'text': onText(ev); break;
      case 'use': onUse(ev); break;
      case 'cast': onCast(ev); break;
      case 'death': onDeath(ev); break;
      case 'arc': onArc(ev); break;
      case 'summon': onSummon(ev); break;
      case 'resurrect': { const e = ent(ev.id); if (e) { resFx(e.x, e.z, e); num('RESURRECTED', 'heal', e.x, headY(e) + 0.4, e.z, 1.6, 50, 1.6, 1); } break; }
      case 'shake': shake(ev.v, ev.x, ev.z); break;
      default: break;
    }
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
    b.travel = ev.windup ? (1 - Math.exp(-2.2 * ev.windup)) / 2.2 : FIRE_K;
    for (let k = 0; k < 18; k++) flame(b);
  }
  // one puff; pre = how far through its flight it starts (0 = at the mouth)
  function flame(b, pre = 0) {
    const e = ent(b.id), br = e ? bodyR(e) : 2, h = e ? tall(e) : 4;
    const a = b.f + rs(b.spread) * rnd(0.35, 1), sn = Math.sin(a), cs = Math.cos(a);
    const life = rnd(0.55, 0.75), reach = (b.r - br * 0.9) * rnd(0.5, 1.05), v0 = reach / b.travel, t0 = pre * life;
    const my = h * 0.36, vy0 = (rnd(0.5, 1.5) - my) / FIRE_K;
    const adv = (1 - Math.exp(-2.2 * t0)) / 2.2, vk = Math.exp(-2.2 * t0);
    const x = b.x + Math.sin(b.f) * br * 0.9 + sn * v0 * adv, z = b.z + Math.cos(b.f) * br * 0.9 + cs * v0 * adv, y = my + vy0 * adv;
    const put = (i, grav) => { PS.age[i] = t0 * (PS.life[i] / life); PS.drag[i] = 2.2; PS.grav[i] = grav; return i; };
    const big = 1.9 + reach * 0.36, n = b.n++;
    // the body of the fire
    let i = put(spr(n & 1 ? SP.fire1 : SP.fire3, x, y, z, sn * v0 * vk, vy0 * vk, cs * v0 * vk, life, 0.7, big, 0xffd45a, 0xc81e06, 0.95, 0.5), 3.2);
    PS.rot[i] = rs(0.55) + (n & 2 ? 0 : Math.PI); PS.vr[i] = rs(1.6); PS.asp[i] = n & 2 ? 1.25 : -1.25; PS.grow[i] = 1.7; PS.fin[i] = 0.06; PS.fout[i] = 0.34;   // every other tongue mirrored
    // its white-hot heart, close to the mouth
    if (n % 2 === 0) { i = put(spr(SP.glow, x, y, z, sn * v0 * vk * 0.82, vy0 * vk, cs * v0 * vk * 0.82, life * 0.62, 0.5, big * 0.7, 0xfff4c0, 0xff9a18, 0.62, 1), 1.5); PS.fin[i] = 0.05; PS.fout[i] = 0.7; }
    // smoke that only shows once the puff has slowed and cooled
    if (n % 3 === 0) { i = put(spr(SP.smoke, x, y, z, sn * v0 * vk * 0.9, vy0 * vk, cs * v0 * vk * 0.9, life * 2.3, 0.8, big * 1.35, 0x241a14, 0x54483e, 0.5, 0), 3.4); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(0.9); PS.fin[i] = 0.42; PS.fout[i] = 0.5; PS.grow[i] = 1.6; }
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
      b.em += dt * 170 * env; const n = Math.floor(b.em); b.em -= n;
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
  const SLOT = [0, 0.62, -0.62, 1.24, -1.24];
  function statuses(dt) {
    const ents = world.ents, t = world.t, rx = _right.x, rz = _right.z;
    for (let n = 0; n < ents.length; n++) {
      const e = ents[n]; if (e.despawn) continue;
      const R = recs.get(e.id); if (!R) continue;
      const dxh = e.x - hero.x, dzh = e.z - hero.z;
      let tr = 0, tg = 0, tb = 0;
      if (dxh * dxh + dzh * dzh < 44 * 44) {
        const x = e.x, z = e.z;
        if (e.alive) {
          const h = tall(e), hy = h + 0.3, cy = h * 0.56, br = bodyR(e), cc = e.cc;
          let sl = 0;
          if (cc) {
            if (visibleEffect(cc.stun)) {
              for (let k = 0; k < 3; k++) { const a = now * 5.5 + k * TAU / 3; PS.imm(SP.star, x + Math.cos(a) * (br * 0.7 + 0.15), hy + 0.1 + Math.sin(a * 2) * 0.04, z + Math.sin(a) * (br * 0.7 + 0.15), 0.42, 0.42, a, 0xffe14a, 1, 0); }
              PS.imm(SP.glow, x, hy, z, 1.5, 0.8, 0, 0xffe14a, 0.28, 1);
              const p = 0.07 + 0.05 * Math.sin(now * 14); tr += p; tg += p * 0.85; tb += p * 0.2;
            }
            if (visibleEffect(cc.mez)) {
              PS.imm(SP.spiral, x, hy + 0.4, z, 0.95, 0.95, -now * 4.5, 0xf08cff, 0.95, 0.25);
              PD.immFlat(DC.spiral, x, 0.06, z, br * 3.6, br * 3.6, now * 1.6, 0xd070ff, 0.5, 0.85);
              if (Math.random() < dt * 1.6) { const i = spr(SP.zzz, x + 0.3, hy + 0.5, z, 0.25, 0.7, 0, 1.2, 0.2, 0.55, 0xffffff, 0xf0a0ff, 1, 0); PS.fin[i] = 0.2; PS.fol[i] = e.id; }
              tr += 0.14; tg += 0.03; tb += 0.2; sl++;
            }
            if (visibleEffect(cc.root)) {
              PD.immFlat(DC.vines, x, 0.065, z, br * 3.9, br * 3.9, 0.25 * Math.sin(now * 0.8) + e.id, 0x74d455, 0.95, 0.12);
              for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.6 + e.id, sw = Math.sin(now * 2.2 + k * 1.7) * 0.1, s = clamp(h * 0.42, 0.5, 1.4); PS.imm(SP.vine, x + Math.cos(a) * br * 0.85, s * 0.5, z + Math.sin(a) * br * 0.85, s * (k % 2 ? -1 : 1), s, sw, 0x7bdc5a, 1, 0); }
              tr += 0.02; tg += 0.12; tb += 0.02;
            }
            if (visibleEffect(cc.snare)) {
              PD.immFlat(DC.frost, x, 0.062, z, br * 3.5, br * 3.5, 0.4 + e.id, 0x9fe4ff, 0.85, 0.6);
              for (let k = 0; k < 3; k++) { const a = -now * 1.7 + k * TAU / 3; PS.imm(SP.flake, x + Math.cos(a) * (br + 0.2), 0.4 + 0.14 * Math.sin(now * 3 + k * 2), z + Math.sin(a) * (br + 0.2), 0.34, 0.34, now * 0.8 + k, 0xe4f8ff, 0.95, 0.6); }
              if (Math.random() < dt * 3) { const i = spr(SP.smoke, x + rs(br), 0.2, z + rs(br), 0, 0.4, 0, 0.9, 0.5, 1, 0xdff6ff, 0xdff6ff, 0.25, 0.5); PS.fin[i] = 0.3; }
              tr += 0.03; tg += 0.11; tb += 0.2;
            }
            if (visibleEffect(cc.silence)) { const o = SLOT[sl++ % 5]; PS.imm(SP.mute, x + rx * o, hy + 0.55 + 0.04 * Math.sin(now * 5), z + rz * o, 0.85, 0.85, 0, 0xffffff, 1, 0); }
            if (visibleEffect(cc.fear)) {
              const o = SLOT[sl++ % 5]; PS.imm(SP.fear, x + rx * o + rs(0.03), hy + 0.6 + rs(0.03), z + rz * o, 0.9, 0.9, Math.sin(now * 22) * 0.12, 0xd8c0ff, 1, 0);
              if (Math.random() < dt * 12) { const i = spr(SP.smoke, x + rs(0.3), rnd(0.3, cy * 1.5), z + rs(0.3), 0, 0.5, 0, 0.6, 0.6, 1.2, 0x3a2060, 0x3a2060, 0.45, 0); PS.rot[i] = rnd(TAU); }
              if (Math.random() < dt * 4) { const i = spr(SP.drop, x + rs(0.3), hy, z + rs(0.3), rs(1.5), 2.5, rs(1.5), 0.5, 0.18, 0.1, 0xb8e0ff, 0xb8e0ff, 1, 0.2); PS.grav[i] = -12; }
              tr += 0.1; tb += 0.16;
            }
          }
          if (e.casting && e.casting.ab) {
            const ab = e.casting.ab, st = styleOf(ab.id, ab), c = st.c, p = clamp(1 - (e.casting.endsAt - t) / Math.max(0.1, ab.cast || 1), 0, 1), d = (2.4 + p) * Math.max(1, br / 0.55);
            PD.immFlat(DC.rune, x, 0.06, z, d, d, now * (1.2 + p * 2.4), c, 0.4 + 0.5 * p, 0.8);
            PS.imm(SP.glow, x, cy * 1.25, z, 0.8 + 1.5 * p, 0.8 + 1.5 * p, 0, c, 0.45 + 0.3 * p, 1);
            PS.imm(SP.flare, x, cy * 1.25, z, 0.6 + 1.7 * p, 0.6 + 1.7 * p, now * 3, c, 0.25 + 0.6 * p, 1);
            if (Math.random() < dt * (12 + 26 * p)) { const a = rnd(TAU), rr = rnd(1, 1.7), yy = rnd(0.1, h * 1.2), i = spr(SP.dot, x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr, -Math.cos(a) * rr * 2.6, (cy * 1.25 - yy) * 2.6, -Math.sin(a) * rr * 2.6, 0.36, 0.2, 0.05, 0xffffff, c, 0.95, 1); PS.fin[i] = 0.25; PS.fout[i] = 0.2; PS.fol[i] = e.id; }
            const k = 0.05 + 0.08 * p; tr += cR(c) * k; tg += cG(c) * k; tb += cB(c) * k;
            const dead = ab.resurrect && e.casting.targetId != null ? ent(e.casting.targetId) : null;
            if (dead && !dead.alive) {
              const B = bodyAt(dead), bx = B.x, bz = B.z, q = 2.4 + 1.6 * p, wv = 0.5 + 0.5 * Math.sin(now * 9);
              PD.immFlat(DC.rune, bx, 0.062, bz, q, q, -now * (0.9 + p * 2.2), c, 0.4 + 0.5 * p, 0.7);
              PD.immFlat(DC.disc, bx, 0.06, bz, q * 1.2, q * 1.2, 0, c, 0.14 + 0.2 * p, 1);
              PS.immLine(SP.beam, bx, 0.1, bz, bx, 1.6 + 4.2 * p, bz, 1.1 + 0.6 * p, c, 0.16 + 0.42 * p, 1);
              PS.immLine(SP.rope, x, cy * 1.25, z, bx, 0.45, bz, 0.34, 0xf2cf6a, 0.9, 0.1);                     // a golden thread (reads on pale ground),
              PS.immLine(SP.streak, x, cy * 1.25, z, bx, 0.45, bz, 0.5 + 0.3 * wv, c, 0.3 + 0.45 * p, 1);       // and its glow (reads on dark)
              PS.imm(SP.glowK, bx, 0.6, bz, 1.2 + 1.4 * p, 1.2 + 1.4 * p, 0, c, 0.3 + 0.4 * p, 0.7);
              if (Math.random() < dt * (7 + 16 * p)) { const an = rnd(TAU), d = rnd(0.2, 1.1), i = spr(Math.random() < 0.35 ? SP.feather : SP.sparkle, bx + Math.cos(an) * d, rnd(0.2, 0.6), bz + Math.sin(an) * d, 0, rnd(0.9, 2.2), 0, rnd(0.7, 1.1), 0.3, 0.1, 0xffffff, c, 1, 0.6); PS.fin[i] = 0.2; PS.fout[i] = 0.5; PS.rot[i] = rnd(TAU); PS.vr[i] = rs(2); }
              if (Math.random() < dt * 9) { const u = Math.random(), i = spr(SP.sparkle, x + (bx - x) * u, cy * 1.25 + (0.45 - cy * 1.25) * u, z + (bz - z) * u, (bx - x) * 0.9, 0.3, (bz - z) * 0.9, 0.45, 0.3, 0.08, 0xffffff, c, 1, 0.7); PS.fin[i] = 0.2; }
            }
          }
          const au = e.auras;
          if (au) for (let k = 0; k < au.length; k++) {
            const a = au[k], s = AURA[a.key];
            if (arrivals.get(a) > now) continue;
            if (!s) { if (a.dot && Math.random() < dt * 4) { const i = spr(SP.drop, x + rs(br * 0.7), rnd(cy * 0.6, cy * 1.4), z + rs(br * 0.7), 0, -0.4, 0, 0.6, 0.2, 0.1, a.dot.school === 'magic' ? 0xb060ff : 0xe03040, 0xffffff, 1, 0.2); PS.grav[i] = -5; } continue; }
            const c = s.c;
            switch (s.k) {
              case 'shield':
                for (let q = 0; q < 3; q++) { const an = now * 1.8 + q * TAU / 3; PS.imm(SP.shield, x + Math.cos(an) * (br + 0.55), cy + 0.1 * Math.sin(now * 3 + q), z + Math.sin(an) * (br + 0.55), 0.55, 0.55, 0, c, 0.95, 0.1); }
                PD.immFlat(DC.hex, x, 0.06, z, br * 4.6, br * 4.6, now * 0.5, c, 0.6, 0.75); tr += cR(c) * 0.06; tg += cG(c) * 0.06; tb += cB(c) * 0.06; break;
              case 'guard': {
                const o = SLOT[sl++ % 5]; PS.imm(SP.shield, x + rx * o, hy + 0.55, z + rz * o, 0.6, 0.6, 0, c, 0.95, 0.1);
                const gd = a.src != null && a.src !== e.id ? ent(a.src) : null;
                if (gd && gd.alive) {
                  const d = Math.hypot(gd.x - x, gd.z - z), on = d <= 6, gy = chestY(gd), pu = 0.5 + 0.5 * Math.sin(now * 6);
                  if (d < 30) {
                    PS.immLine(SP.chain, gd.x, gy, gd.z, x, cy, z, 0.7, on ? 0x9fd0ff : 0x7f8794, on ? 0.95 : 0.45, 0);
                    if (on) PS.immLine(SP.streak, gd.x, gy, gd.z, x, cy, z, 0.5 + 0.2 * pu, c, 0.32 + 0.14 * pu, 1);
                  }
                  PD.immFlat(DC.hex, x, 0.061, z, br * 4.2, br * 4.2, now * 0.4, c, on ? 0.6 : 0.22, 0.6);
                  if (on) { PS.imm(SP.shield, gd.x + rx * 0.55, gy + 0.05, gd.z + rz * 0.55, 0.62, 0.62, 0, c, 0.95, 0.1); PS.imm(SP.bubble, x, cy, z, h * 1.2, h * 1.2, 0, c, 0.22 + 0.08 * pu, 0.6); }
                }
                break;
              }
              case 'rage': {
                const b = s.big ? 2 : 1;
                if (Math.random() < dt * 16 * b) { const i = spr(SP.dot, x + rs(br), rnd(0.2, cy * 1.7), z + rs(br), rs(0.4), rnd(1.4, 2.8), rs(0.4), 0.6, 0.16 * b, 0.03, 0xffc050, c, 1, 1); PS.fol[i] = e.id; }
                if (Math.random() < dt * 5 * b) { const i = spr(SP.flame, x + rs(br), rnd(0.2, cy), z + rs(br), 0, rnd(1.5, 2.5), 0, 0.5, 0.4 * b, 0.8 * b, 0xffc050, c, 0.7, 1); PS.fol[i] = e.id; PS.fout[i] = 0.7; }
                PD.immFlat(DC.disc, x, 0.058, z, br * 4 * b, br * 4 * b, 0, c, 0.24 + 0.1 * Math.sin(now * 9), 1);
                tr += 0.09 * b; tg += 0.01; break;
              }
              case 'evade':
                if (Math.random() < dt * 14) { const i = spr(SP.line, x + rs(br * 1.4), rnd(0.3, hy), z + rs(br * 1.4), 0, 0, 0, 0.2, 1, 1.8, 0xffffff, c, 0.75, 1); PS.fin[i] = 0.2; PS.fol[i] = e.id; }
                tr += cR(c) * 0.05; tg += cG(c) * 0.05; tb += cB(c) * 0.05; break;
              case 'up': if (Math.random() < dt * 5) { const i = spr(SP.arrow, x + rs(br * 1.2), rnd(0.2, cy), z + rs(br * 1.2), 0, 2, 0, 0.7, 0.3, 0.2, 0xffffff, c, 1, 0.3); PS.fol[i] = e.id; PS.fin[i] = 0.2; } break;
              case 'chant': case 'song': {
                const ph = fr(now * 0.7 + e.id * 0.37);
                PD.immFlat(DC.wave, x, 0.058, z, 2 + ph * 8, 2 + ph * 8, now * 0.3, c, (1 - ph) * (1 - ph) * 0.4, 0.85);
                PD.immFlat(DC.ring, x, 0.059, z, br * 4.4, br * 4.4, -now * 0.6, c, 0.32, 0.8);
                if (Math.random() < dt * (s.k === 'song' ? 3.5 : 2)) { const i = spr(s.k === 'song' ? SP.note : SP.chevron, x + rs(0.9), hy - 0.2, z + rs(0.9), rs(0.5), 1.1, rs(0.5), 1.3, 0.3, 0.4, 0xffffff, c, 1, 0); PS.rot[i] = rs(0.4); PS.vr[i] = rs(1.2); PS.fin[i] = 0.15; PS.fol[i] = e.id; }
                break;
              }
              case 'bubble': PS.imm(SP.bubble, x, cy, z, h * 1.35, h * 1.35, 0, c, 0.42 + 0.12 * Math.sin(now * 9), 0.8); PS.imm(SP.glow, x, cy, z, h * 1.5, h * 1.5, 0, c, 0.1, 1); tr += cR(c) * 0.1; tg += cG(c) * 0.1; tb += cB(c) * 0.1; break;
              case 'mark': { const o = SLOT[sl++ % 5]; PS.imm(s.icon, x + rx * o, hy + 0.55 + 0.05 * Math.sin(now * 4 + k), z + rz * o, 0.6, 0.6, s.down ? Math.PI : 0, c, 0.95, 0.05); break; }
              case 'link': { const pet = e.petId != null ? ent(e.petId) : null; if (pet && pet.alive) { const py = chestY(pet); PS.immLine(SP.streak, x, cy, z, pet.x, py, pet.z, 0.4, c, 0.45 + 0.2 * Math.sin(now * 11), 1); PS.imm(SP.glow, x, cy, z, 0.9, 0.9, 0, c, 0.5, 1); PS.imm(SP.glow, pet.x, py, pet.z, 0.9, 0.9, 0, c, 0.5, 1); } break; }
              case 'dot': if (Math.random() < dt * 5) { const i = spr(s.cell != null ? s.cell : SP.drop, x + rs(br * 0.7), rnd(cy * 0.6, cy * 1.5), z + rs(br * 0.7), 0, -0.4, 0, 0.7, 0.22, 0.12, c, c, 1, 0.25); PS.grav[i] = -5; PS.fol[i] = e.id; } tr += cR(c) * 0.04; tg += cG(c) * 0.04; tb += cB(c) * 0.04; break;
            }
          }
          if (e.stealthed && Math.random() < dt * 7) { const i = spr(SP.smoke, x + rs(0.4), rnd(0.1, cy), z + rs(0.4), 0, 0.4, 0, 0.7, 0.5, 1.1, 0x2a2438, 0x2a2438, 0.4, 0); PS.rot[i] = rnd(TAU); }
          if (e.kind === 'monster') {
            if (e.boss || e.grubb) PD.immFlat(DC.ring, x, 0.057, z, br * 3.6, br * 3.6, now * 0.25, 0xffa040, 0.4, 0.85);
            else if (e.champion) PD.immFlat(DC.ring, x, 0.057, z, br * 3.8, br * 3.8, now * 0.3, 0x6aa8ff, 0.45, 0.85);
            if (e.fleeT > 0 && Math.random() < dt * 8) { const i = spr(SP.drop, x + rs(0.3), hy - 0.3, z + rs(0.3), rs(1.5), 2.5, rs(1.5), 0.5, 0.18, 0.1, 0xb8e0ff, 0xb8e0ff, 1, 0.2); PS.grav[i] = -12; }
          }
        } else if (e.kind === 'bot' || e.kind === 'player') {
          // the PvP corpse marker: a body someone can loot
          // an outline round the body where it actually lies, the skull and the loot bag hovering just over it
          const B = bodyAt(e), bx = B.x, bz = B.z, bob = Math.sin(now * 2.4) * 0.07, pu = 1 + 0.04 * Math.sin(now * 3);
          PD.immFlat(DC.disc, bx, 0.058, bz, 2.5 * pu, 3.7 * pu, B.a, 0xc01818, 0.32 + 0.08 * Math.sin(now * 3), 1);
          PD.immFlat(DC.ring, bx, 0.06, bz, 2.2 * pu, 3.4 * pu, B.a, 0xff3a30, 0.9, 0.45);
          PS.immLine(SP.beam, bx, 0.25, bz, bx, 2.7, bz, 0.7, 0xff4030, 0.4, 1);
          PS.imm(SP.glowK, bx, 1.3 + bob, bz, 1.5, 1.5, 0, 0xff3020, 0.5, 0.6); PS.imm(SP.skull, bx, 1.3 + bob, bz, 0.8, 0.8, 0, 0xfff0e8, 1, 0);
          PS.imm(SP.bag, bx + rx * 0.62, 0.98 + bob * 0.6, bz + rz * 0.62, 0.46, 0.46, 0.15, 0xffd24a, 1, 0);
        } else if (e.kind === 'ally') {
          const B = bodyAt(e), pu = 1 + 0.04 * Math.sin(now * 2.5);
          PD.immFlat(DC.ring, B.x, 0.06, B.z, 2 * pu, 3.2 * pu, B.a, 0x9ad0ff, 0.7, 0.6); PS.imm(SP.plus, B.x, 1.15 + Math.sin(now * 2.5) * 0.08, B.z, 0.6, 0.6, 0, 0x9ad0ff, 0.95, 0.2);
        }
      }
      R.tr = tr * 0.55; R.tg = tg * 0.55; R.tb = tb * 0.55;   // a wash of colour, never a repaint
      applyObj(R, e, dt);
    }
  }

  // ---------------------------------------------------------------- the world: loot, nodes, chests, hazards, target
  function lootFx(dt) {
    const list = G.ground; lootFrame++;
    for (let n = 0; n < list.length; n++) {
      const g = list[n]; let L = lootRec.get(g);
      if (!L) {
        const it = g.item || {}, tier = RARITY_T[it.rarity] ?? 1;
        L = { x: g.x, z: g.z, t0: now, seen: 0, tier, c: RARITY_C[it.rarity] || 0xffffff, k: dim(RARITY_C[it.rarity] || 0xffffff, 0.22), h: BEAM_H[tier] * (it.type === 'gear' ? 1 : 0.62) };
        lootRec.set(g, L); lootLive.push(L);
        if (worldAge > 0.3 && nearHero(g.x, g.z, 40)) {
          flash(g.x, 0.5, g.z, 1 + tier * 0.5, L.c, 0.25, 0.7); ringG(g.x, g.z, 0.3, 1.4 + tier * 0.7, L.c, 0.4, 0.8);
          if (tier >= 3) { sparks(g.x, 0.5, g.z, 4 + tier * 2, 0xffffff, L.c, 5, 0.1, 0.5, 0, 0, -6); flare(g.x, 0.6, g.z, 1.5 + tier * 0.6, L.c, 0.35); }
          if (tier >= 5) { const i = spr(SP.rays, g.x, 1, g.z, 0, 0, 0, 0.9, 1.5, 6, 0xfff0c0, L.c, 0.8, 1); PS.vr[i] = 1.5; shake(0.12, g.x, g.z); }
        } else L.t0 = now - 2;
      }
      L.seen = lootFrame;
      const dx = g.x - hero.x, dz = g.z - hero.z; if (dx * dx + dz * dz > 44 * 44) continue;
      const u = Math.min(1, (now - L.t0) / 0.45), pop = u < 1 ? 1 - Math.pow(1 - u, 3) + 0.3 * Math.sin(u * Math.PI) : 1, tier = L.tier, c = L.c, pulse = 0.5 + 0.5 * Math.sin(now * 3 + g.x * 1.3);
      PD.immFlat(DC.disc, g.x, 0.055, g.z, 1 + tier * 0.28, 1 + tier * 0.28, 0, c, (0.22 + tier * 0.05) * (0.8 + 0.2 * pulse), 1);
      PD.immFlat(DC.ring, g.x, 0.056, g.z, 1.05 + tier * 0.3, 1.05 + tier * 0.3, now * 0.6 + g.x, c, 0.55 + tier * 0.06, 0.4);   // an inked ring: the drop reads on pale stone
      if (tier >= 1) { PS.immLine(SP.beam, g.x, 0.05, g.z, g.x, L.h * pop, g.z, (0.45 + tier * 0.13) * 1.8, L.k, 0.42, 0);   // a dark sheath, then the light
        PS.immLine(SP.beam, g.x, 0.05, g.z, g.x, L.h * pop, g.z, 0.45 + tier * 0.13, c, (0.4 + tier * 0.07) * (0.85 + 0.15 * pulse), 1); }
      if (tier >= 3) PS.immLine(SP.beam, g.x, 0.05, g.z, g.x, L.h * pop * 0.75, g.z, 0.16 + tier * 0.02, 0xffffff, 0.55, 1);
      if (tier >= 4) { PD.immFlat(DC.rune, g.x, 0.057, g.z, 2.3, 2.3, now * 0.8, c, 0.7, 0.9); PS.imm(SP.rays, g.x, 0.6, g.z, 2 + tier * 0.4, 2 + tier * 0.4, now * 0.5, c, 0.3 + 0.1 * pulse, 1); }
      if (tier >= 2 && Math.random() < dt * (tier - 1) * 1.6) { const i = spr(SP.sparkle, g.x + rs(0.45), rnd(0.2, L.h * 0.5), g.z + rs(0.45), 0, rnd(0.6, 1.5), 0, 0.8, 0.26, 0.04, 0xffffff, c, 1, 1); PS.fin[i] = 0.3; }
    }
    for (let n = lootLive.length - 1; n >= 0; n--) {
      const L = lootLive[n]; if (L.seen === lootFrame) continue;
      lootLive[n] = lootLive[lootLive.length - 1]; lootLive.pop();
      if (!nearHero(L.x, L.z, 3.2)) continue;
      // picked up: the glint flies into the bag
      const ty = chestY(hero);
      for (let k = 0; k < 5; k++) { const T = 0.2 + k * 0.03, i = spr(SP.sparkle, L.x + rs(0.2), 0.4 + rs(0.2), L.z + rs(0.2), (hero.x - L.x) / T, (ty - 0.4) / T + 2, (hero.z - L.z) / T, T, 0.34, 0.12, 0xffffff, L.c, 1, 1); PS.fin[i] = 0; PS.fout[i] = 0.3; PS.grav[i] = -4 / T; }
      const f = flash(hero.x, ty, hero.z, 1.3 + L.tier * 0.25, L.c, 0.22, 0.5); PS.age[f] = -0.2; PS.fol[f] = hero.id;
      ringG(L.x, L.z, 1.2, 0.3, L.c, 0.25, 0.6, DC.ring);
    }
  }
  function worldFx(dt) {
    // gathering nodes: a glint on anything ready to pick, a burst when you pick it
    if (G.mode === 'field' && G.zone && G.zone.nodes) {
      const ns = G.zone.nodes; nodeTick -= dt; const check = nodeTick <= 0; if (check) nodeTick = 0.12;
      for (let n = 0; n < ns.length; n++) {
        const o = ns[n], dx = o.x - hero.x, dz = o.z - hero.z, d2 = dx * dx + dz * dz; if (d2 > 40 * 40) continue;
        let N = nodeRec.get(o);
        if (!N) { N = { ready: G.nodeReady(o) }; nodeRec.set(o, N); }
        else if (check) { const r = G.nodeReady(o); if (N.ready && !r && d2 < 25) gatherFx(o); N.ready = r; }
        if (!N.ready) continue;
        const herb = o.kind === 'herb', c = herb ? 0xdcffa0 : 0xe4f6ff;
        PD.immFlat(DC.disc, o.x, 0.055, o.z, 2, 2, 0, herb ? 0x8cff6a : 0xa8d8ff, 0.2 + 0.07 * Math.sin(now * 2.2 + o.x), 1);
        for (let k = 0; k < 2; k++) {
          const ph = now * 0.85 + hash(o.x, o.z, k) * 3, u = fr(ph) / 0.6; if (u >= 1) continue;
          const sd = Math.floor(ph), s = Math.sin(u * Math.PI);
          PS.imm(SP.sparkle, o.x + (hash(sd, o.x, k) - 0.5) * 1.1, 0.35 + hash(sd, o.z, k + 3) * 0.9, o.z + (hash(o.z, sd, k + 5) - 0.5) * 1.1, 0.5 * s, 0.5 * s, u * 1.5, c, s, 1);
        }
      }
    }
    // skinnable corpses glint too
    const cs = G.corpses;
    if (cs) for (let n = 0; n < cs.length; n++) { const o = cs[n]; if (!nearHero(o.x, o.z, 36)) continue; const ph = now * 0.8 + hash(o.x, o.z, 1) * 3, u = fr(ph) / 0.5; if (u < 1) { const s = Math.sin(u * Math.PI); PS.imm(SP.sparkle, o.x + (hash(Math.floor(ph), o.x, 2) - 0.5), 0.5, o.z, 0.4 * s, 0.4 * s, 0, 0xffe2b0, s, 1); } }
    // chests
    const ch = G.chests;
    if (ch) for (let n = 0; n < ch.length; n++) {
      const o = ch[n]; let N = chestRec.get(o);
      if (!N) { N = { open: !!o.opened }; chestRec.set(o, N); }
      if (o.opened && !N.open) { N.open = true; if (nearHero(o.x, o.z)) { flash(o.x, 0.8, o.z, 4, 0xffd24a, 0.3, 0.8); flare(o.x, 0.8, o.z, 4, 0xffd24a, 0.4); ringG(o.x, o.z, 0.6, 6, 0xffd24a, 0.5, 0.9); debris(o.x, 0.7, o.z, 12, SP.coin, COL.gold, 4, 0.24, 1.1); debris(o.x, 0.7, o.z, 6, SP.shard, COL.wood, 4, 0.26, 0.8); rise(o.x, o.z, 10, SP.sparkle, 0xfff0a8, 1, 0.3, 1.2, 0.34, 1, -1, 1, 2.5); shake(0.15, o.x, o.z); } }
      if (o.opened || !nearHero(o.x, o.z, 36)) continue;
      PD.immFlat(DC.disc, o.x, 0.055, o.z, 2.6, 2.6, 0, 0xffc840, 0.22 + 0.08 * Math.sin(now * 2.5), 1);
      const ph = now * 1.1 + hash(o.x, o.z, 4) * 3, u = fr(ph) / 0.55; if (u < 1) { const sd = Math.floor(ph), s = Math.sin(u * Math.PI); PS.imm(SP.sparkle, o.x + (hash(sd, o.x, 1) - 0.5) * 1.2, 0.5 + hash(sd, o.z, 2) * 0.8, o.z + (hash(o.z, sd, 3) - 0.5) * 1.2, 0.55 * s, 0.55 * s, u, 0xfff0a8, s, 1); }
    }
    // burning ground
    const hz = world.hazards;
    if (hz) for (let n = 0; n < hz.length; n++) {
      const o = hz[n]; if (!nearHero(o.x, o.z)) continue;
      PD.immFlat(DC.scorch, o.x, 0.07, o.z, o.r * 2.5, o.r * 2.5, o.x, 0x120805, 0.75, 0);
      PD.immFlat(DC.disc, o.x, 0.071, o.z, o.r * 2.2, o.r * 2.2, 0, 0xff4a08, 0.3 + 0.1 * Math.sin(now * 7), 1);
      PD.immFlat(DC.ring, o.x, 0.072, o.z, o.r * 2.41, o.r * 2.41, now * 0.4, 0xff7a20, 0.75 + 0.2 * Math.sin(now * 7), 0.9);   // the edge sits on the damage radius
      if (Math.random() < dt * 11 * o.r) { const a = rnd(TAU), d = Math.sqrt(Math.random()) * o.r * 0.9, i = spr(Math.random() < 0.5 ? SP.fire1 : SP.fire3, o.x + Math.cos(a) * d, 0.35, o.z + Math.sin(a) * d, rs(0.3), rnd(1.2, 2.6), rs(0.3), rnd(0.45, 0.8), 0.7, 1.5, 0xffd45a, 0xc81e06, 0.92, 0.5); PS.fout[i] = 0.6; PS.fin[i] = 0.12; const m = Math.random() < 0.5; PS.asp[i] = m ? -1.3 : 1.3; PS.rot[i] = rs(0.3) + (m ? Math.PI : 0); PS.vr[i] = rs(0.8); }
      if (Math.random() < dt * 4 * o.r) { const a = rnd(TAU), d = Math.sqrt(Math.random()) * o.r * 0.7, i = spr(SP.glow, o.x + Math.cos(a) * d, 0.3, o.z + Math.sin(a) * d, 0, rnd(0.8, 1.6), 0, 0.4, 0.5, 1.1, 0xfff0b0, 0xff8a18, 0.5, 1); PS.fout[i] = 0.7; }
      if (Math.random() < dt * 2.2 * o.r) { const a = rnd(TAU), d = Math.random() * o.r * 0.8, i = spr(SP.smoke, o.x + Math.cos(a) * d, 1.1, o.z + Math.sin(a) * d, rs(0.3), rnd(1, 1.8), rs(0.3), rnd(1.2, 1.8), 0.9, 2.2, 0x2a201a, 0x54483e, 0.36, 0); PS.rot[i] = rnd(TAU); PS.vr[i] = rs(0.7); PS.fin[i] = 0.3; PS.fout[i] = 0.6; }
      if (Math.random() < dt * 5 * o.r) { const a = rnd(TAU), d = Math.random() * o.r, i = spr(SP.dot, o.x + Math.cos(a) * d, 0.3, o.z + Math.sin(a) * d, rs(0.5), rnd(2, 4), rs(0.5), 0.8, 0.12, 0.02, 0xffd080, 0xff5010, 1, 1); PS.drag[i] = 0.5; }
    }
    // the current target's ring
    const tg = G.target;
    if (tg && tg.alive && !tg.despawn && tg !== hero) {
      const foe = tg.team !== hero.team, d = bodyR(tg) * 3 + 0.6 + 0.1 * Math.sin(now * 5);
      PD.immFlat(DC.reticle, tg.x, 0.075, tg.z, d, d, now * (foe ? 1.1 : -0.7), foe ? 0xff4a3a : 0x6cf07a, 0.72, 0.45);
    }
    // click-to-move marker
    const mv = G.moveTo;
    if (mv !== lastMove) { lastMove = mv; if (mv && !mv.follow && !G.pending && worldAge > 0.2) { const i = ringG(mv.x, mv.z, 1.7, 0.4, 0xc8ffa8, 0.32, 0.85, DC.ring); PD.grow[i] = 1; const j = dec(DC.arrows, mv.x, mv.z, 0.32, 2.2, 0.9, 0xc8ffa8, 0xc8ffa8, 0.8, 0.6); PD.grow[j] = 1; } }
    // running dust under the hero
    if (hero.alive && hero.moving && !hero.stealthed) { stepT -= dt; if (stepT <= 0) { stepT = 0.2; const i = spr(SP.smoke, hero.x + rs(0.15), 0.12, hero.z + rs(0.15), rs(0.3), 0.5, rs(0.3), 0.5, 0.35, 0.9, COL.dust, COL.dust, 0.26, 0); PS.rot[i] = rnd(TAU); PS.fin[i] = 0.1; } }
  }
  function gatherFx(o) {
    const herb = o.kind === 'herb';
    if (herb) { flutter(o.x, 0.6, o.z, 12, SP.leaf, 0x8ee060, 3.2, 0.28, 1.2); ringG(o.x, o.z, 0.5, 4, 0x9cff7a, 0.45, 0.8); }
    else { debris(o.x, 0.6, o.z, 9, SP.shard, 0xb8c4d8, 4.5, 0.26, 0.9); sparks(o.x, 0.6, o.z, 8, 0xffffff, 0xffd070, 6, 0.1, 0.35); puffs(o.x, 0.3, o.z, 4, 0x9a968c, 1.2, 0.6, 0.5, 0.5, 0.45); ringG(o.x, o.z, 0.5, 4, 0xd8e8ff, 0.45, 0.8); }
    flash(o.x, 0.7, o.z, 2.4, herb ? 0xb8ff8a : 0xe0f0ff, 0.25, 0.7);
    rise(o.x, o.z, 8, SP.sparkle, herb ? 0xdcffa0 : 0xe4f6ff, 0.8, 0.3, 1.2, 0.34, 0.9, -1, 1, 2);
    const ty = chestY(hero);
    for (let k = 0; k < 4; k++) { const T = 0.3 + k * 0.04, i = spr(SP.sparkle, o.x, 0.7, o.z, (hero.x - o.x) / T, (ty - 0.7) / T + 2.5, (hero.z - o.z) / T, T, 0.36, 0.14, 0xffffff, herb ? 0xb8ff8a : 0xd8e8ff, 1, 1); PS.fin[i] = 0; PS.fout[i] = 0.3; PS.grav[i] = -5 / T; PS.age[i] = -0.12; }
  }

  // ---------------------------------------------------------------- the frame
  function reset() {
    PS.clear(); PD.clear(); recs.clear(); lootLive.length = 0; lane = 0; worldAge = 0; lastMove = G.moveTo || null; feel.reset();
    for (const b of BR) b.on = false;
    for (const q of Q) { q.on = false; q.ev = null; }
    for (const p of PR) p.on = false;
    for (const u of U) u.src = -1;
    for (const f of FT) if (f.on) { f.on = false; f.d.style.display = 'none'; }
    seenT = G.fx.length ? G.fx[G.fx.length - 1].t : seenT;
  }
  function newRec(e) { return { lx: e.x, lz: e.z, px: e.x, pz: e.z, dx: 0, dz: 0, seen: 0, obj: null, sig: -1, mats: null, h: 0, r: 0, fl: 0, fr: 1, fg: 1, fb: 1, tr: 0, tg: 0, tb: 0, lit: false, kx: 0, kz: 0, sqT: 1, sqD: 0.32, sqA: 0, off: false, swing: 1 }; }

  const api = {
    manual: false, pools: { PS, PD },
    advance(s) { queued += s; },
    screen(x, y, z) { camera.updateMatrixWorld(); _v.set(x, y, z).project(camera); return [(_v.x + 1) * 0.5 * innerWidth, (1 - _v.y) * 0.5 * innerHeight]; },
    stats() { return { sprites: PS.n, decals: PD.n, drawn: PS.count + PD.count, floaters: FT.filter(f => f.on).length, projectiles: PR.filter(p => p.on).length, deferred: Q.filter(q => q.on).length, recs: recs.size, trauma: +feel.trauma.toFixed(3), stop: +Math.max(0, feel.stop).toFixed(3), breaths: BR.filter(b => b.on).length }; },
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
      const H = camera.isOrthographicCamera ? (camera.top - camera.bottom) / (camera.zoom || 1) : 14;
      _right.set(1, 0, 0).applyQuaternion(camera.quaternion); _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      shakeOff.copy(_right).multiplyScalar(feel.sx * H).addScaledVector(_up, feel.sy * H);   // the rattle, in screen axes
      shakeOff.x += feel.wx * H; shakeOff.z += feel.wz * H;                                  // the kick, along the blow
      camera.position.add(shakeOff);
    },
    frame(dtIn) {
      let dt = api.manual ? queued : dtIn; queued = 0; dt = Math.min(0.1, Math.max(0, dt));
      hero = G.hero;
      if (!hero || !G.world || !G.world.ents) { PS.geo.instanceCount = 0; PD.geo.instanceCount = 0; return; }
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
          if (worldAge > 0.4 && e.kind === 'monster' && e.alive && nearHero(e.x, e.z, 40)) { puffs(e.x, 0.3, e.z, 5, 0x4a4456, 1.5, 0.7, 0.5, 0.7, 0.55); ringG(e.x, e.z, 0.5, 3.4, 0xb090ff, 0.4, 0.6); flash(e.x, 0.8, e.z, 2, 0xb090ff, 0.25, 0.5); }
        }
        R.px = R.lx; R.pz = R.lz; R.dx = e.x - R.lx; R.dz = e.z - R.lz; R.lx = e.x; R.lz = e.z; R.seen = frameNo;
      }
      if (frameNo % 240 === 0) for (const [id, R] of recs) if (R.seen !== frameNo) recs.delete(id);
      // events from the simulation
      const fx = G.fx; let start = fx.length;
      while (start > 0 && fx[start - 1].t > seenT) start--;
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
      PD.step(dt, recOf); PS.step(dt, recOf);
      stepProjectiles(dt);
      stepBreath(dt);
      statuses(dt);
      lootFx(dt);
      worldFx(dt);
      PD.upload(); PS.upload();
      for (let n = 0; n < FT.length; n++) if (FT[n].on) stepFloater(FT[n], dt);
      // the screen
      const hp = hero.alive ? hero.hp / Math.max(1, hero.maxHp) : 1;
      ov.red.v = Math.max(0, ov.red.v - dt * 1.8); ov.green.v = Math.max(0, ov.green.v - dt * 1.6); ov.gold.v = Math.max(0, ov.gold.v - dt * 1.1);
      const low = hp < 0.35 ? (0.35 - hp) / 0.35 * (0.5 + 0.25 * Math.sin(now * 6.5)) : 0;
      setOv(ov.red, calm ? Math.max(low, ov.red.v * 0.4) : Math.max(low, ov.red.v)); setOv(ov.green, ov.green.v * 0.8); setOv(ov.gold, ov.gold.v * 0.8);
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
