// Ties the game together: menu -> session -> (input, bodies, balls, sound, camera, picture) once a frame.
//
// `app` is the one object everybody shares (window.__sb on localhost):
//   engine session stage level world state  me (your slot, -1 behind the menu)  views[16] (latest view of every slot, or null)  myView
//   now (ms) time (s) dt  playing (a match is on screen)  joining (queueing or connecting, menu still up)  paused (alone, this stops the world)
//   watching (the slot the camera follows)  input camera hud menu audio music settings
//   app.play({ mode: 'solo' | 'online', name, look, code, private })   app.leave(why?)   app.setQuality(q)
//   app.session.status .queue .room .roster .rtt and its events: see session.js
//
// HOW MAIN CALLS THE OTHER MODULES. Everything marked ? is optional. A missing module or a fault in one is reported once and played around.
//   input.js   createInput(canvas, app)       -> { update?(dt, app), sample() -> { mx, mz, yaw, pitch, btn }, enable(bool) }
//              sample() is asked once a frame while playing. enable(true) when a match appears, enable(false) when it goes
//   camera.js  createCameraRig(engine, app)   -> { update(dt, app), event?(e, ctx), first }     moves engine.camera, sets app.watching.
//              first = true while the eye is in your own head: main then calls setFirstPerson on your body
//   hud.js     createHud(#ui, app)            -> { show(bool), update(dt, app), event?(e, ctx) }
//   menu.js    createMenu(#ui, app)           -> { show(screen, message?), hide(), update?(dt, app) }     show('main') at the start and after a match; message says
//              why you are back. hide() when the match is on screen. Esc in a match is the menu's own business: it sets app.paused itself
//   vfx.js     createVfx(engine, level, app)  -> { event?(e, ctx), ball(b), update(dt, app), dispose(), ready? }     ball(b): once a frame for every ball in the air
//   walls.js   createWalls(engine, level, app)-> { set(session.walls), event?(e, ctx), update(dt, app), dispose(), ready? }     set() is called every frame with the live list
//   levels/<id>.js  build(engine, level, kit) -> { group, update?(dt, t, state), event?(e, ctx), dispose?() } or a promise of it. kit: see buildStage.
//              Hang up as many PointLights as you like: engine.js lights only those that matter from here
//   snow.js sky.js rig.js audio.js music.js: as in docs/SPEC.md and their own headers
//   Things a module adds to engine.scene while a level is being built are thrown away with that level.
// Footprints, roll furrows, craters under dead balls and snow angels are pressed into the snow here (prints()); vfx.js only makes the powder fly.
// Here too: engine.fx (storm from the sim; frost when the clock runs out; grey and a white flash when you are hit).
// `ctx` for events: { app, me, state, camera, level, world, view(slot), isMe(slot) }.
import * as THREE from 'three';
import { createEngine, webglOk, PRESETS } from './render/engine.js';
import * as assets from './render/assets.js';
import { TEAMS } from './shared/tune.js';
import { LEVELS as LAYOUTS } from './shared/levels/index.js';

const Q = new URLSearchParams(location.search), LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(location.hostname);
const SHOT = Q.has('shot'), $ = s => document.querySelector(s);
const LEVELS = Object.keys(LAYOUTS);

// ---- modules that may not exist yet ----
const missing = new Set();
async function load(path) {
  try { return await import(path); }
  catch (e) { missing.add(path); console.warn(`[snow] ${path}: ${e.message}`); return null; }
}
const guard = {};      // one bad frame in one module must not stop the picture; report each fault once
function safe(name, fn, back) { try { return fn(); } catch (e) { const k = name + e.message; if (!guard[k]) { guard[k] = 1; console.error(`[snow] ${name}`, e); } return back; } }
const make = (mod, name, ...a) => mod?.[name] ? safe(name, () => mod[name](...a), null) : null;

// ---- loading screen ----
const loading = (() => {
  const el = $('#loading'), bar = el.querySelector('i'), place = el.querySelector('.place'), tag = el.querySelector('.tag'), c = el.querySelector('canvas'), g = c.getContext('2d');
  let on = true, part = 0, raf = 0, still = null;
  const flakes = Array.from({ length: 150 }, () => [Math.random(), Math.random(), Math.random()]);
  // three ridges, some pines, one window still lit
  const scene = (w, h) => {
    const o = document.createElement('canvas'), q = o.getContext('2d'); o.width = w; o.height = h; const u = Math.min(w, h * 1.7) / 1000;
    const ridge = (k, x) => h * [.60, .70, .82][k] + (Math.sin(x / u * [.0061, .0048, .0034][k] + k * 2.1) * 26 + Math.sin(x / u * [.017, .013, .0083][k] + k * 5) * 9) * u;
    const pine = (x, y, s) => { q.beginPath(); for (let i = 0; i < 4; i++) { const t = y - s + s * i * .22, r = s * (.13 + i * .055); q.moveTo(x, t); q.lineTo(x + r, t + s * .33); q.lineTo(x - r, t + s * .33); } q.fill(); };
    for (let k = 0; k < 3; k++) {
      q.fillStyle = ['#5d6796', '#3f5284', '#2c406e'][k]; for (let i = 0; i < 46; i++) { const r = Math.sin(i * 91.7 + k * 17) * .5 + .5, x = (i + r) / 46 * w; if (Math.sin(i * 1.3 + k) > -.2) pine(x, ridge(k, x) + 6 * u, (34 + 40 * r) * u * (1 + k * .55)); }
      const c = q.createLinearGradient(0, h * .55, 0, h); c.addColorStop(0, ['#a9a5cf', '#8b98cf', '#b9c8ee'][k]); c.addColorStop(1, ['#7c86bb', '#5f76b4', '#4b659f'][k]); q.fillStyle = c;
      q.beginPath(); q.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) q.lineTo(x, ridge(k, x)); q.lineTo(w, h); q.fill();
      if (k === 1) { const x = w * .72, y = ridge(1, x) + 8 * u, s = 34 * u; q.fillStyle = '#2b3558'; q.fillRect(x - s, y - s, s * 2, s * 1.1); q.fillStyle = '#eef3ff'; q.beginPath(); q.moveTo(x - s * 1.35, y - s * .9); q.lineTo(x, y - s * 2.1); q.lineTo(x + s * 1.35, y - s * .9); q.fill();
        const g = q.createRadialGradient(x - s * .3, y - s * .4, 0, x - s * .3, y - s * .4, s * 3); g.addColorStop(0, 'rgba(255,200,110,.55)'); g.addColorStop(1, 'rgba(255,200,110,0)'); q.fillStyle = g; q.fillRect(x - s * 4, y - s * 4, s * 8, s * 8); q.fillStyle = '#ffd98c'; q.fillRect(x - s * .55, y - s * .65, s * .5, s * .5); }
    }
    return o;
  };
  const paint = () => {
    if (!on) return; raf = requestAnimationFrame(paint);
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; still = scene(w, h); }
    g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.drawImage(still, 0, 0);
    const t = performance.now() / 1000; g.fillStyle = '#fff';
    for (const [x, y, z] of flakes) { const r = 1 + z * z * 5, px = ((x + Math.sin(t * .4 + y * 20) * .012 + t * .012 * (z + .4)) % 1) * w, py = ((y + t * (.03 + z * .09)) % 1) * h; g.globalAlpha = .25 + z * .55; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); }
  };
  paint();
  return {
    show(title, line) { place.textContent = title; tag.textContent = line || ''; part = 0; this.set(.03); el.classList.remove('gone'); if (!on) { on = true; paint(); } },
    set(p) { part = Math.max(part, p); bar.style.width = (4 + part * 96) + '%'; },
    hide() { bar.style.width = '100%'; el.classList.add('gone'); on = false; cancelAnimationFrame(raf); },
    get on() { return on; },
  };
})();
function sorry(title, text, again = () => location.reload()) { const el = $('#sorry'); el.querySelector('h2').textContent = title; el.querySelector('p').textContent = text; el.querySelector('button').onclick = again; el.hidden = false; }

// ---- the shared object ----
const app = {
  THREE, Q, SHOT, LOCAL, TEAMS, assets, missing,
  engine: null, session: null, demo: null, stage: null, level: null, world: null, state: null, me: -1, myView: null, watching: -1, views: new Array(16).fill(null), now: 0, time: 0, playing: false, paused: false, joining: false,
  input: null, camera: null, hud: null, menu: null, audio: null, music: null, settings: {}, look: Q.get('look') || null, autoplay: false,
};
const mods = {};
const ctx = { app, get me() { return app.me; }, get state() { return app.state; }, get camera() { return app.engine.camera; }, get level() { return app.level; }, get world() { return app.world; }, view: s => app.views[s], isMe: s => s === app.me };

// ---- a level on screen ----
function plainGround(level) {       // until snow.js draws the real thing
  const g = new THREE.PlaneGeometry(level.size.w + 40, level.size.l + 40, 74, 90).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, level.height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe9f0f7, roughness: .9 })); m.receiveShadow = true; return m;
}

async function buildStage(id) {
  const { engine } = app, level = LAYOUTS[id], stage = { id, level, dead: false, root: new THREE.Group(), world: null, snow: null, sky: null, vfx: null, walls: null, scenery: null, props: null };
  stage.root.name = 'stage:' + id; engine.scene.add(stage.root);
  // Modules may add to the scene themselves; whatever appears during the build belongs to the stage and leaves with it.
  const before = new Set(engine.scene.children);
  engine.setMood(level.light); engine.setArea({ w: level.size.w, l: level.size.l });
  if (mods.world?.makeWorld) stage.world = safe('makeWorld', () => mods.world.makeWorld(level, []), null);
  app.level = level; app.world = stage.world; app.stage = stage;
  const kit = { THREE, assets, app, loadProp: assets.loadProp, instanced: assets.instanced, batch: assets.batch, dress: mods.surfaces?.dress, surfaces: mods.surfaces, track: assets.track, world: stage.world, rng: mods.rng?.rng, preset: engine.preset };
  const wait = [];
  wait.push(assets.batch(level.props, level.colliders).then(g => { stage.props = g; stage.root.add(g); }));
  stage.sky = make(mods.sky, 'createSky', engine, level);
  stage.snow = make(mods.snow, 'createSnow', engine, level);
  if (stage.snow?.mesh) { if (!stage.snow.mesh.parent) stage.root.add(stage.snow.mesh); stage.snow.mesh.renderOrder ||= 2; }      // the dearest pixels last: whatever stands in front hides them
  if (!stage.snow) stage.root.add(plainGround(level));
  stage.vfx = make(mods.vfx, 'createVfx', engine, level, app);
  stage.walls = make(mods.walls, 'createWalls', engine, level, app);
  const scene = await load(`./levels/${id}.js`), build = scene?.build || scene?.default?.build || scene?.default;
  if (build) wait.push((async () => { stage.scenery = await build(engine, level, kit); if (stage.scenery?.group && !stage.scenery.group.parent) stage.root.add(stage.scenery.group); })().catch(e => console.error(`[snow] levels/${id}.js`, e)));
  for (const k of ['sky', 'snow', 'vfx', 'walls']) if (stage[k]?.ready?.then) wait.push(assets.track(stage[k].ready));
  await Promise.allSettled(wait); await assets.settled();
  stage.lamps = engine.poolLights(engine.scene);
  stage.extra = engine.scene.children.filter(o => !before.has(o) && o !== stage.root);
  return stage;
}
function dropStage(stage) {
  if (!stage || stage.dead) return; stage.dead = true;
  for (const k of ['scenery', 'vfx', 'walls', 'snow', 'sky']) safe('dispose ' + k, () => stage[k]?.dispose?.());
  for (const o of stage.extra || []) if (o.parent && !o.userData.keep) assets.disposeTree(o);
  assets.disposeTree(stage.root); app.engine.poolLights(null); app.engine.scene.environment = null;
}

let building = null, wanted = null;
// Swap to a level; calls that arrive while one is loading just change the destination.
async function goLevel(id, { quiet = false } = {}) {
  if (!LAYOUTS[id]) throw new Error('no such level: ' + id);
  wanted = id; if (building) return building;
  return building = (async () => {
    while (wanted) {
      const now = wanted, asked = app.state?.levelId; wanted = null; const { engine } = app; engine.hold = true;
      const lv = LAYOUTS[now]; if (!quiet) loading.show(lv.name, lv.tagline);
      await new Promise(r => setTimeout(r, quiet ? 0 : 30));
      dropStage(app.stage); app.stage = null;
      assets.trim(lv.props.map(p => p.m)); assets.resetProgress();
      const off = assets.onProgress(p => loading.set(p.part * .85));
      try { const stage = await buildStage(now); await bodiesReady(); stamp = app.state?.levelId === asked ? stampOf(app.state) : '';      // the match moved on while we loaded: the next frame goes after it
        if (stage.snow) safe('snow', () => stage.snow.update(0, engine.camera)); loading.set(.9); await engine.prewarm(); }
      finally { off(); }
      loading.set(1); engine.hold = false;
    }
    building = null; loading.hide();
  })().catch(e => { building = null; app.engine.hold = false; loading.hide(); console.error('[snow] level', e); });
}

// ---- bodies ----
const bodies = new Array(16).fill(null);       // { look, team, char, dead }
function capsule(team) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: TEAMS[team].color, roughness: .8 }), b = new THREE.Mesh(new THREE.CapsuleGeometry(.3, 1.1, 6, 16), m); b.position.y = .87; b.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffb36b })); nose.position.set(0, 1.5, .3); g.add(b, nose);
  return { group: g, standIn: true, update(dt, v) { g.position.set(v.x, v.y, v.z); g.rotation.y = v.yaw; g.scale.y = v.act === 'roll' ? .45 : v.crouch ? .65 : 1; }, handWorld: o => o.set(-.3, 1.4, .4).applyMatrix4(g.matrixWorld), headWorld: o => o.set(0, 1.6, 0).applyMatrix4(g.matrixWorld), setFirstPerson(on) { g.visible = !on; }, flash() { }, setTeam(t) { m.color.set(TEAMS[t].color); }, dispose() { b.geometry.dispose(); m.dispose(); nose.geometry.dispose(); nose.material.dispose(); } };
}
function body(slot, look, team) {
  const b = bodies[slot]; if (b && b.look === look) { if (b.team !== team) { b.team = team; if (b.char) safe('setTeam', () => b.char.setTeam(team)); } return b.char; }
  if (b) dropBody(slot);
  const n = bodies[slot] = { look, team, char: null, dead: false };
  const got = make(mods.rig, 'createCharacter', look, team, app.engine);
  const put = c => { if (n.dead) { safe('dispose', () => c?.dispose()); return; } n.char = c || capsule(n.team); n.char.group.userData.slot = slot; if (n.team !== team && c) c.setTeam(n.team); if (!n.char.group.parent) app.engine.scene.add(n.char.group); };
  if (got?.then) n.ready = assets.track(got.then(put, e => { console.warn('[snow] character', look, e); put(null); })); else put(got);
  if (n.char?.ready?.then) n.ready = assets.track(n.char.ready);
  safe('setGround', () => n.char?.setGround?.((x, z) => app.stage?.snow?.heightAt?.(x, z) ?? app.world?.ground(x, z) ?? app.level?.height(x, z) ?? 0));
  return n.char;
}
function dropBody(slot) { const b = bodies[slot]; if (!b) return; b.dead = true; bodies[slot] = null; if (b.char) { b.char.group.removeFromParent(); safe('dispose', () => b.char.dispose()); } }
function clearBodies() { for (let i = 0; i < 16; i++) dropBody(i); }
const bodiesReady = async () => {
  updateRoster(); await Promise.allSettled(bodies.map(b => b?.ready));
  for (const b of bodies) if (b?.char && !b.warm) { b.warm = true; safe('flash', () => b.char.flash()); }        // builds its hit-flash now instead of at the first hit
};
function updateRoster() { const ps = app.state?.players; if (!ps) return; for (let i = 0; i < 16; i++) { const p = ps[i]; if (p && p.on !== false) body(i, p.look, p.team); else dropBody(i); } }

// ---- a session: solo, hosting or joined ----
// app.demo is the match of bots behind the menu, app.session yours. The demo keeps the picture alive until yours has something to show.
let heard = [], tries = 0;
const options = o => ({ level: Q.get('level') || undefined, seed: Q.has('seed') ? +Q.get('seed') : undefined, net: Q.get('net') || undefined, ...o });
const live = () => app.session?.state && !(app.joining && app.demo) ? app.session : app.demo;
function drop(s) { if (s) safe('leave', () => s.leave()); }
async function startSession(opts) {
  const mine = ++tries; drop(app.session); app.session = null; heard = [];
  const s = await mods.session.createSession(options(opts));
  if (mine !== tries) { drop(s); return null; }
  app.session = s; app.opts = opts;
  s.on('event', e => { if (app.session === s) heard.push(e); });
  s.on('close', why => { if (app.session === s) endSession(why); });
  return s;
}
function endSession(why) {
  tries++; const s = app.session; app.session = null; app.joining = false; drop(s); heard = []; setPlaying(false);
  const f = app.engine.fx; f.storm = f.frost = f.grey = f.flash = 0; app.engine.busy = false;
  safe('menu', () => app.menu?.show?.('main', why)); if (!SHOT) attract();
}
function setPlaying(on) {
  app.playing = on; app.paused = false; app.watching = on ? app.me : -1; document.body.classList.toggle('playing', on); app.engine.resize();
  safe('hud', () => app.hud?.show?.(on)); safe('input', () => app.input?.enable?.(on)); if (on) safe('menu', () => app.menu?.hide?.());
}
// Called by the menu. While we queue or connect the menu stays up (app.joining, app.session.status, .queue, .room); it goes when the match is on screen.
app.play = async opts => {
  app.joining = true;
  try {
    const s = await startSession(opts); if (!s) return;
    while (app.session === s && !s.state?.levelId) await new Promise(r => setTimeout(r, 50));
    if (app.session !== s) return;
    drop(app.demo); app.demo = null; clearBodies(); app.state = s.state; app.me = s.me; await goLevel(s.state.levelId);
    if (app.session === s) { app.joining = false; setPlaying(true); }
    setTimeout(() => assets.warm(LEVELS.flatMap(id => LAYOUTS[id].props.map(p => p.m)), () => app.session === s && !building), 15000);
  } catch (e) { console.error('[snow] play', e); endSession('Could not get into a game. Try again.'); }
};
app.leave = why => endSession(typeof why === 'string' ? why : undefined);
app.setQuality = q => { app.engine.setQuality(q); try { localStorage.setItem('sbs.quality', q); } catch { } };

// Behind the menu: sixteen bots fight it out on a random level and the camera wanders.
async function attract() {
  if (app.demo || app.session || !mods.session) return;
  const s = app.demo = await mods.session.createSession({ mode: 'solo', name: 'Nobody', level: Q.get('level') || app.level?.id });
  if (s.side?.sim) { s.side.sim.leave(s.side.me); s.side.me = -1; }           // your seat goes to a bot as well
  s.on('event', e => { if (live() === s) heard.push(e); });
  if (app.session) return; app.state = s.state; clearBodies(); await goLevel(s.state.levelId);
}

// ---- the frame ----
let stamp = '', orbit = 0;
const stampOf = st => st ? st.levelId + ':' + st.matchNo : '';
function advance(dt, now) {
  const { engine } = app; app.now = now; app.time += dt; app.dt = dt;
  if (app.input) safe('input', () => app.input.update?.(dt, app));
  const mine = app.session, solo = mine?.mode === 'solo';
  if (mine) {
    if (app.playing) { const i = app.autoplay ? app.autopilot?.() : app.input && safe('input', () => app.input.sample(), null); if (i) safe('sendInput', () => mine.sendInput(i)); }
    if (!(solo && (app.paused || building))) safe('session', () => mine.update(now, dt));                // alone, the world waits for you
  }
  const s = live(); if (s && s !== mine && !building) safe('demo', () => s.update(now, dt));
  app.state = s?.state ?? null; app.me = s && s === mine ? s.me : -1;
  const st = app.state;
  if (st?.levelId && !app.joining) {
    const k = stampOf(st); if (k !== stamp && !building) { stamp = k; if (st.levelId !== app.level?.id || !app.stage) goLevel(st.levelId); else safe('snow', () => app.stage.snow?.clear?.()); }
  }
  const stage = app.stage; if (!stage || building) { heard.length = 0; return; }

  if (st) {
    updateRoster();
    for (let i = 0; i < 16; i++) {
      const v = safe('view', () => s.view(i, now), null), c = bodies[i]?.char; app.views[i] = v || null; if (!v || !c) continue;
      v.bench = app.level.bench?.[v.team];
      if (i === app.me) safe('first', () => c.setFirstPerson(!!(app.playing && app.camera?.first && v.alive && app.watching === i && !app.freeCam)));
      safe('character', () => c.update(dt, v)); safe('prints', () => prints(i, v, c));
    }
    app.myView = app.me >= 0 ? app.views[app.me] : null;
    const w = s.walls; if (w) { safe('setWalls', () => app.world?.setWalls?.(w)); safe('walls', () => stage.walls?.set?.(w)); }
    for (const e of heard.splice(0)) event(e);
    if (stage.vfx?.ball) for (const b of safe('balls', () => s.balls(now), null) || []) safe('ball', () => stage.vfx.ball(b));
    mood(st, dt);
  }
  safe('vfx', () => stage.vfx?.update?.(dt, app)); safe('walls', () => stage.walls?.update?.(dt, app));
  safe('scenery', () => stage.scenery?.update?.(dt, app.time, st));
  if (app.freeCam) placeFree(); else if (app.camera) safe('camera', () => app.camera.update(dt, app)); else wander(dt);
  engine.camera.updateMatrixWorld();
  safe('snow', () => stage.snow?.update?.(dt, engine.camera)); safe('sky', () => stage.sky?.update?.(dt, app.time, engine.fx.storm, engine.camera, st?.tick));
  if (app.playing) safe('hud', () => app.hud?.update?.(dt, app)); else safe('menu', () => app.menu?.update?.(dt, app));
  safe('audio', () => { app.audio?.listener?.(engine.camera); app.audio?.update?.(dt, app); }); safe('music', () => app.music?.update?.(dt, app));
}
// Boots and tumbles leave their mark. feet: where each foot was last printed.
const tracks = Array.from({ length: 16 }, () => ({ feet: [new THREE.Vector3(), new THREE.Vector3()], x: 0, z: 0 })), at = new THREE.Vector3();
function prints(i, v, c) {
  const snow = app.stage.snow, k = tracks[i]; if (!snow?.stamp || !v.alive) return;
  if (v.act === 'roll') { if (Math.hypot(v.x - k.x, v.z - k.z) > .15) { k.x = v.x; k.z = v.z; snow.stamp(v.x, v.z, .30, .07, v.rollX, v.rollZ, 'furrow'); } return; }
  if (c.stepped && c.footWorld) for (let f = 0; f < 2; f++) { c.footWorld(f, at); if (at.distanceToSquared(k.feet[f]) > .05 && at.y < v.y + .16) { k.feet[f].copy(at); snow.stamp(at.x, at.z, .11, v.act === 'free' ? .05 : .06, Math.sin(v.yaw), Math.cos(v.yaw), 'boot'); break; } }
}
// What the state of the match does to the picture.
let outFor = 0;
function mood(st, dt) {
  const { fx } = app.engine, fighting = st.phase === 'fight' || st.phase === 'whiteout', me = app.myView;
  app.engine.busy = app.playing && fighting; fx.storm = st.storm || 0;
  const out = app.playing && fighting && me && !me.alive; outFor = out ? outFor + dt : 0;
  fx.grey = out ? outFor < 2.2 ? 1 : .3 : 0;
  const left = (st.phaseEnd - st.tick) / 60;
  fx.frost = app.playing && fighting ? Math.max(left < 12 ? (1 - left / 12) * .55 : 0, out && outFor < 2.2 ? .7 : 0, fx.storm * .22) : 0;
}
function event(e) {
  const { stage } = app;
  if (e.type === 'phase' && (e.phase === 'prep' || e.phase === 'warmup')) safe('snow', () => stage.snow?.clear?.());         // a fresh round, fresh snow
  if (e.type === 'hit') { safe('flash', () => bodies[e.slot]?.char?.flash?.()); if (e.slot === app.me) app.engine.fx.flash = .3; }
  if (e.type === 'splat' && e.kind === 'ground') safe('crater', () => stage.snow?.stamp?.(e.x, e.z, .10 + .14 * (e.splat ?? .5), .06, 0, 0, 'crater'));
  if (e.type === 'emote' && e.n === 4) { const v = app.views[e.slot]; if (v) safe('angel', () => stage.snow?.stamp?.(v.x, v.z, .9, .07, -Math.sin(v.yaw), -Math.cos(v.yaw), 'angel')); }
  for (const k of ['vfx', 'walls', 'scenery']) if (stage[k]?.event) safe(k + '.event', () => stage[k].event(e, ctx));
  if (app.playing) safe('hud.event', () => app.hud?.event?.(e, ctx));
  safe('audio.event', () => app.audio?.event?.(e, ctx)); safe('music.event', () => app.music?.event?.(e, ctx)); safe('camera.event', () => app.camera?.event?.(e, ctx));
}
function placeFree() { const f = app.freeCam, c = app.engine.camera; c.position.set(f[0], f[1], f[2]); c.up.set(0, 1, 0); c.lookAt(f[3], f[4], f[5]); if (f[6] && c.fov !== f[6]) { c.fov = f[6]; c.updateProjectionMatrix(); } }
function wander(dt) {      // the slow look around behind the menu; while there is no camera.js, a plain one behind your back
  const me = app.playing && app.myView; if (me) { const c = app.engine.camera, s = Math.sin(me.yaw), k = Math.cos(me.yaw); c.position.set(me.x - s * 3.4 - k * .6, me.y + 2.1, me.z - k * 3.4 + s * .6); c.lookAt(me.x + s * 8 - k * .6, me.y + 1.2 + Math.tan(me.pitch) * 8, me.z + k * 8 + s * .6); app.watching = app.me; return; }
  orbit += dt * .035; const { camera: c } = app.engine, { w, l } = app.level.size, a = orbit + 2.4, y = 4.2 + Math.sin(orbit * 2.1) * 1.3;
  c.position.set(Math.sin(a) * w * .62, y + app.level.height(0, 0), Math.cos(a) * l * .5); c.lookAt(0, 1.1, 0); if (c.fov !== 50) { c.fov = 50; c.updateProjectionMatrix(); }
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (app.manual) return;
  const dt = Math.min((now - (last || now)) / 1000, .1); last = now; app.engine.clock(now);
  advance(dt, now); if (app.stage && !building) app.engine.render(dt);
}

// ---- start ----
async function boot() {
  if (!webglOk()) { loading.hide(); return sorry('This one needs a graphics card.', 'Snowbody\'s Safe draws in WebGL 2, and this browser has it switched off or missing. Try a current Chrome, Edge, Firefox or Safari, or turn on hardware acceleration in the browser settings.'); }
  let wish = Q.get('quality'); if (!PRESETS[wish]) try { wish = localStorage.getItem('sbs.quality') || 'auto'; } catch { wish = 'auto'; }
  const engine = app.engine = createEngine($('#view'), SHOT && !Q.get('quality') ? 'high' : wish);
  engine.events.addEventListener('lost', () => loading.show('One moment', 'The graphics card dropped a snowball.'));
  engine.events.addEventListener('restored', () => { const id = app.level?.id; if (id) goLevel(id); });
  loading.set(.06);
  const names = { world: './shared/world.js', rng: './shared/rng.js', surfaces: './render/surfaces.js', snow: './render/snow.js', sky: './render/sky.js', vfx: './render/vfx.js', walls: './render/walls.js', rig: './render/rig.js', camera: './render/camera.js', input: './input.js', session: './session.js', hud: './hud.js', menu: './menu.js', audio: './audio.js', music: './music.js' };
  await Promise.all(Object.entries(names).map(async ([k, p]) => { mods[k] = await load(p); }));
  app.mods = mods;
  if (mods.surfaces?.setSurfaceQuality) { mods.surfaces.setSurfaceQuality(engine.quality); engine.onQuality(q => mods.surfaces.setSurfaceQuality(q)); }
  if (mods.surfaces?.surfacesReady) assets.track(mods.surfaces.surfacesReady());
  const ui = $('#ui');
  if (!SHOT) {
    app.audio = mods.audio?.audio || mods.audio?.default || null; app.music = mods.music?.music || mods.music?.default || null;
    app.input = make(mods.input, 'createInput', $('#view'), app); app.hud = make(mods.hud, 'createHud', ui, app); app.menu = make(mods.menu, 'createMenu', ui, app);
  }
  app.camera = make(mods.camera, 'createCameraRig', engine, app) || make(mods.camera, 'createCamera', engine, app);
  if (LOCAL) { const dev = await load('./dev.js'); dev?.install(app, { advance, goLevel, startSession, placeFree, bodies, loading, building: () => !!building, dropStage }); }
  if (SHOT) { app.manual = true; await goLevel(Q.get('level') || LEVELS[0]); app.shotReady = true; engine.render(0); return; }
  requestAnimationFrame(frame);
  if (Q.has('offline') || !app.menu) app.play({ mode: 'solo', name: 'You', look: app.look || undefined }); else { safe('menu', () => app.menu.show('main')); attract().catch(e => { console.error('[snow] demo', e); loading.hide(); }); }
}

boot().catch(e => { console.error(e); loading.hide(); sorry('That did not work.', 'Something in the snow broke on the way in: ' + e.message); });
