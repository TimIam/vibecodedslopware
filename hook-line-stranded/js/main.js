// Boot, mode switching and the frame loop. Every module is loaded on its own so that one broken file only turns
// that part off instead of blanking the game. See docs/CONTRACT.md.
import * as THREE from 'three';
import { createEvents } from './core/events.js';
import { createInput } from './core/input.js';
import { createState } from './core/state.js';
import { ISLAND_BY_ID } from './data/islands.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.debug.checkShaderErrors = /[?&]shadercheck\b/.test(location.search); // each check waits on the driver: several seconds of a cold start

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 5000);
camera.layers.enable(1); // layer 1: seen by the player, left out of water reflections
const events = createEvents();
const ctx = {
  THREE, params, canvas, renderer, scene, camera, events,
  LAYER_NOREFLECT: 1,
  input: createInput(canvas),
  state: createState(events, { persist: !params.has('nosave') }),
  time: { t: 0, dt: 0 }, mode: 'boot', ready: false, errors: [],
  pending: new Set(), // things still being made (vendors, shore fish): the warm-up waits for them
};
window.__hls = ctx;

const LOCKING = ['walk', 'fish', 'sail'];
ctx.setMode = mode => {
  if (mode === ctx.mode) return;
  const prev = ctx.mode; ctx.mode = mode;
  ctx.input.setWantLock(LOCKING.includes(mode));
  events.emit('mode', { mode, prev });
};

const noop = () => {};
const nothing = () => new Proxy({}, { get: (_, k) => k === 'then' ? undefined : noop });
const MODULES = [
  ['audio', './audio/audio.js', 'createAudio'],
  ['surfaces', './world/surfaces.js', 'createSurfaces'],
  ['flora', './world/flora.js', 'createFlora'],
  ['sky', './render/sky.js', 'createSky'],
  ['water', './render/water.js', 'createWater'],
  ['fx', './render/effects.js', 'createEffects'],
  ['pipeline', './render/pipeline.js', 'createPipeline'],
  ['ui', './ui/ui.js', 'createUI'],
  ['world', './world/world.js', 'createWorld'],
  ['player', './player/player.js', 'createPlayer'],
  ['fishing', './fishing/fishing.js', 'createFishing'],
  ['sea', './sea/sea.js', 'createSea'],
  ['tournament', './sea/tournament.js', 'createTournament'],
  ['life', './world/life.js', 'createLife'],
  ['lod', './render/lod.js', 'createLod'],
];
const broken = new Set();
function fail(name, e) {
  console.error(`[${name}]`, e);
  ctx.errors.push(`${name}: ${e?.stack || e}`);
  broken.add(name);
}
const call = (name, fn, ...args) => {
  try { ctx[name]?.[fn]?.(...args); }
  catch (e) { if (!broken.has(name)) fail(name, e); }
};

function resize() {
  const box = canvas.parentElement, w = box.clientWidth || 1, h = box.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  call('pipeline', 'resize', w, h);
}

ctx.travelTo = async id => {
  // The title screen already stands in the saved place, so building it again is only a black wait. The Open Blue is
  // always rebuilt (its spawn and water map follow where the ship was built), and so is an island built for the other
  // phase: phase 2 relabels its boat and anchors your ship off it, which must not carry into a new game.
  const here = ctx.world.current;
  if (here?.id !== id || id === 'open' || here.phase !== ctx.state.data.phase) await ctx.world.load(id);
  if (ISLAND_BY_ID[id] || id === 'open') ctx.state.setLocation(id);
  ctx.world.spawn();
  ctx.setMode('walk');
};
const home = () => ctx.state.data.island || 'castaway';

function titleCamera(t) {
  const r = (ctx.world.current && ISLAND_BY_ID[ctx.world.current.id]?.radius) || 36, a = 0.45 + t * 0.035;
  camera.position.set(Math.sin(a) * r * 1.55, r * 0.28 + 2, Math.cos(a) * r * 1.55);
  camera.lookAt(0, 3, 0);
}

function tick(dt) {
  ctx.time.dt = dt; ctx.time.t += dt;
  const t = ctx.time.t;
  if (['walk', 'fish', 'sail'].includes(ctx.mode)) ctx.state.tick(dt);
  call('ui', 'update', dt, t);
  if (ctx.mode === 'title') titleCamera(t);
  call('player', 'update', dt, t);
  call('sea', 'update', dt, t);
  call('fishing', 'update', dt, t);
  call('tournament', 'update', dt, t);
  call('world', 'update', dt, t);
  call('flora', 'update', dt, t);
  call('life', 'update', dt, t);
  call('sky', 'update', dt, t);
  call('water', 'update', dt, t);
  call('fx', 'update', dt, t);
  call('audio', 'update', dt, t);
  // nothing is drawn while a place is warming up: one early frame would compile every shader on the spot
  if (!warming) draw(dt);
  ctx.input.endFrame();
}
function draw(dt) {
  if (ctx.pipeline?.render && !broken.has('pipeline')) {
    try { ctx.pipeline.render(dt); } catch (e) { fail('pipeline', e); renderer.setRenderTarget(null); }
  } else { try { renderer.render(scene, camera); } catch (e) { if (!broken.has('render')) fail('render', e); } }
}

// ---- warm-up -----------------------------------------------------------------------------------------------------
// Behind the loading screen (or the travel veil): wait for the models, compile the shaders without blocking, then
// draw everything once, unculled, so shadow shaders, textures and buffers are all on the card before play.
let warming = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// lets the loading screen repaint; does not hang in a hidden tab
const breathe = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 80); });
const within = (job, ms) => Promise.race([Promise.resolve(job).catch(e => console.warn('warm-up', e)), sleep(ms)]);

async function compileShaders(report) {
  // the game draws into HDR targets, which take other shader variants than the screen does
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was = renderer.getRenderTarget();
  let job;
  renderer.setRenderTarget(rt);
  try { job = renderer.compileAsync(scene, camera); } finally { renderer.setRenderTarget(was); }
  const watch = setInterval(() => { const list = renderer.info.programs || []; if (list.length) report(list.filter(p => p.isReady()).length / list.length); }, 150);
  try { await within(job, 45000); } finally { clearInterval(watch); rt.dispose(); }
}

async function drawEverything(report, batches = 10) {
  const parts = [];
  scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o !== ctx.water?.mesh && o !== ctx.sky?.dome) parts.push(o); });
  const size = Math.ceil(parts.length / batches) || 1, hidden = () => { // groups that are off for now (the rod, on the title screen)
    const s = new Set(); for (const o of parts) for (let p = o.parent; p; p = p.parent) if (!p.visible) s.add(p); return [...s];
  };
  for (let from = 0; from < parts.length; from += size) {
    const off = hidden(); for (const p of off) p.visible = true;
    const saved = parts.map(o => [o.layers.mask, o.visible, o.frustumCulled, o.geometry?.instanceCount]);
    parts.forEach((o, i) => {
      if (i < from || i >= from + size) { o.layers.mask = 0; return; }
      o.visible = true; o.frustumCulled = false;
      if (o.geometry?.isInstancedBufferGeometry && o.geometry.instanceCount === 0) o.geometry.instanceCount = 1; // an empty herd
    });
    // not draw(): something that is normally hidden failing here must not switch the whole pipeline off
    try { if (ctx.pipeline?.render && !broken.has('pipeline')) ctx.pipeline.render(0); else renderer.render(scene, camera); }
    catch (e) { console.warn('warm-up draw', e); renderer.setRenderTarget(null); }
    finally { for (const p of off) p.visible = false; parts.forEach((o, i) => { [o.layers.mask, o.visible, o.frustumCulled] = saved[i]; if (o.geometry?.isInstancedBufferGeometry) o.geometry.instanceCount = saved[i][3]; }); }
    report(Math.min(1, (from + size) / parts.length));
    await breathe();
  }
}

// report(fraction 0..1, text).
async function warmUp(report = noop) {
  warming++;
  try {
    tick(1 / 60); tick(1 / 60); // sky light, rod, herds and the like are made on the first updates
    report(0, 'Waking the locals…');
    const jobs = [...ctx.pending]; ctx.pending.clear();
    await within(Promise.all(jobs), 10000);
    tick(1 / 60);
    for (let i = 0; i < 200 && ctx.life?.warm?.(12) === false; i++) await breathe();
    ctx.lod?.apply?.(); // before anything is uploaded or compiled
    report(0.1, 'Mixing the colours of the sea…');
    await compileShaders(f => report(0.1 + f * 0.65));
    report(0.75, 'Casting a test line…');
    await drawEverything(f => report(0.75 + f * 0.2));
  } catch (e) { console.warn('warm-up', e); } finally { warming--; }
}

const skeletons = () => { const s = new Set(); scene.traverse(o => { if (o.isSkinnedMesh) s.add(o.skeleton); }); return s; };
// every change of place (travel, the voyage, the title screen) goes through world.load
function warmOnLoad() {
  if (broken.has('world')) return;
  const load = ctx.world.load;
  ctx.world.load = async id => {
    warming++;
    try {
      const before = skeletons(), loc = await load(id);
      if (ctx.ready) await warmUp((f, text) => events.emit('loading:progress', { f, text })); // for the travel veil
      // vendors who were left behind: free their bone textures
      const now = skeletons(); for (const s of before) if (!now.has(s)) s.dispose();
      return loc;
    } finally { warming--; }
  };
}

function loadingBar() {
  const box = document.getElementById('boot'), line = box.querySelector('span'), bar = document.createElement('div'), fill = document.createElement('div');
  bar.className = 'boot-bar';
  bar.style.cssText = 'width:min(280px,60%);height:3px;flex:none;border-radius:2px;background:#ffffff24;overflow:hidden';
  fill.style.cssText = 'height:100%;width:2%;background:#8fd4e8;transition:width .25s';
  bar.append(fill); line.after(bar);
  let at = 0;
  return (f, text) => { at = Math.max(at, f); fill.style.width = `${Math.round(2 + at * 98)}%`; if (text) line.textContent = text; };
}
// test hook: advance by hand (hidden tabs do not get animation frames)
ctx.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) tick(dt); };

// Gear surfaces and the island's fish are made in workers. They are ordered before anything is built here, so that
// the two happen side by side.
function orderFromWorkers() {
  const at = params.get('island') || (params.get('phase') === '2' ? 'open' : home());
  return Promise.all([
    import('./fishing/gearModels-mats.js').then(m => { m.preloadGearTextures(); }),
    Promise.all([import('./fish/fish.js'), import('./data/fish.js')]).then(([m, { FISH }]) => {
      m.startFishWorker();
      for (const f of FISH) if (f.island === at && f.rarity !== 'legendary') m.wantFish(f.id);
    }),
  ]).catch(e => console.warn('worker orders', e));
}

async function boot() {
  const progress = loadingBar(), ordered = orderFromWorkers();
  // fetch them all at once, make them in order
  const fetched = MODULES.map(([, path]) => { const job = import(path); job.catch(() => {}); return job; });
  for (const [i, [name, , fn]] of MODULES.entries()) {
    try { ctx[name] = await (await fetched[i])[fn](ctx); }
    catch (e) { fail(name, e); ctx[name] = nothing(); }
    progress(0.2 * (i + 1) / MODULES.length);
  }
  warmOnLoad();
  if (broken.has('water')) ctx.water = Object.assign(nothing(), { heightAt: () => 0 });
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  events.on('game:start', async ({ fresh } = {}) => {
    if (fresh) ctx.state.reset();
    await ctx.travelTo(home());
    events.emit('game:started', { fresh });
  });
  events.on('game:title', async () => { ctx.setMode('title'); });

  // test URLs: ?autostart &island=frostfang &money=5000 &phase=2 &gear=max &nosave
  if (params.has('money')) ctx.state.data.money = +params.get('money');
  if (params.get('phase') === '2') { const d = ctx.state.data; d.phase = 2; d.island = 'open'; d.boat ||= 'raft'; d.unlocked = ['castaway', 'mangrove', 'frostfang', 'lantern', 'ember', 'open']; }
  if (params.get('gear') === 'max') {
    const { GEAR } = await import('./data/gear.js');
    ctx.state.data.owned = GEAR.map(g => g.id);
    Object.assign(ctx.state.data.equipped, { rod: 'big_game', reel: 'titan', bait: 'teaser' });
  }
  const start = params.get('island');
  if (start) { ctx.state.data.island = start; if (!ctx.state.data.unlocked.includes(start)) ctx.state.data.unlocked.push(start); }

  // made in workers, so ordered before the island is built: the two then happen side by side
  await ordered; // building the island holds this thread for seconds, so the workers' orders must be out first
  call('surfaces', 'prepare', home()); // and its texture shaders asked for, to link meanwhile

  warming++; // until the warm-up below is done
  progress(0.22, `Washing up on ${ISLAND_BY_ID[home()]?.name || 'the Open Blue'}…`);
  await breathe();
  await ctx.world.load(home());
  ctx.world.spawn();
  ctx.setMode(params.has('autostart') ? 'walk' : 'title');
  await warmUp((f, text) => progress(0.4 + f * 0.6, text));
  warming--;
  if (params.has('autostart')) events.emit('game:started', { fresh: false });
  progress(1);

  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    requestAnimationFrame(frame); // first, so one bad frame never stops the loop
    tick(dt);
  };
  tick(1 / 60); // a finished picture under the loading screen as it fades
  if (!params.has('manual')) requestAnimationFrame(frame);
  // so the first catch and first bit of junk do not stall: made ready a piece at a time once the game is up
  setTimeout(async () => {
    await import('./fish/fish.js').then(m => m.prewarmFish?.(ctx)).catch(e => console.warn('fish prewarm', e));
    await import('./fish/junk.js').then(m => m.prewarmJunk?.(ctx)).catch(e => console.warn('junk prewarm', e));
  }, 600);
  const lift = () => { const card = document.getElementById('boot'); card.classList.add('done'); setTimeout(() => card.remove(), 700); };
  ctx.ready = true;
  // pressed on the loading card: straight into the game, and the card stays up until it is there
  if (window.__hlsBegin && !params.has('autostart')) {
    const off = events.on('game:started', () => { off?.(); lift(); });
    events.emit('game:start', { fresh: !ctx.state.hasSave });
  } else lift();
}
boot().catch(e => { console.error(e); document.querySelector('#boot span').textContent = 'Something broke while loading. Refresh to try again.'; });
