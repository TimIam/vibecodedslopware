// Ground streaming. A zone's ground is cut into CHUNK-metre tiles (js/scale.js); only the tiles within VIEW_R of
// the camera's focus exist, the nearest first, built a slice at a time so no frame waits on them.
//
//   const tiles = createTiles({ renderer, quality: () => 'high', surface: () => 'high' });
//   const ctx = tiles.context(key, () => ({ spec, heightAt, waterMat, dress: { big, small }, dispose }))
//                                       one per zone layout (and quality): cached, rebuilt deterministically
//   tiles.activate(ctx, group)          the zone on screen; tiles.deactivate() before the scene changes
//   tiles.update(focus, hero)           every frame: choose, build, install, evict, feed the near layer
//   tiles.prepare(ctx, x, z)            build the arrival tiles of a zone you are walking toward (idle time)
//   tiles.redress(ctx)                  take the plants off its tiles and let them grow back (the settings changed)
//   tiles.forget(ctx)                   drop every other cached zone
//   tiles.idle() / tiles.stats()        for tools: nothing queued or in flight; per-frame cost
//
// A tile: its mesh (full detail near the focus, half far away, with skirts), its own paint and splat (today's px
// per metre near, a quarter far), its water, its pieces of the paved roads, and its scatter (ctx.dress.big: trees,
// rocks, the border; ctx.dress.small, near tiles only: plants, litter, set dressing, grass). Mesh arrays and paint
// come from the worker (scenery-worker.js) when there is one; everything else is a generator here that yields
// often, run by pump() within a per-frame budget. Every step is timed (stats().maxStep).
import * as THREE from 'three';
import { CHUNK, VIEW_R, PLAZA_R } from './scale.js';
import { tileRange, tileGeometry, tileImages, maskSamplers, tileMaterial, tileMeshes, windowTexture, makeRelief } from './scenery-ground.js';
import { bakeJob, bakePost, bakeAvailable } from './scenery-bake.js';
import { setSurfaceQuality } from './surfaces.js';
import { setSquare } from './scenery-detail.js';
import { still } from './still.js';                    // not walked over again while nothing in it changes

export const NEAR_R = 96;               // a tile closer than this to the focus gets full detail and the small scatter
const IN_FLIGHT = 2;
const SYNC_R = 28;                      // round the hero: what the camera shows at the default zoom                    // worker jobs at once (nearest first when they are sent)
const LIMITS = {                        // per quality: tiles kept (all zones), full-detail tiles kept, zones kept, ms a frame, view radius
  high: { total: 30, lod0: 12, ctx: 4, budget: 4, view: VIEW_R },
  medium: { total: 28, lod0: 10, ctx: 3, budget: 4, view: VIEW_R },
  low: { total: 24, lod0: 9, ctx: 3, budget: 3, view: VIEW_R },
  soft: { total: 16, lod0: 6, ctx: 2, budget: 6, view: Math.min(VIEW_R, 170) },
};
const now = () => performance.now();
// distance from (x, z) to a tile's square (0 inside)
const rectDist = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - CHUNK), Math.max(t.z0 - z, 0, z - t.z0 - CHUNK));

// the square in the middle of the place on show: whose town it is, how wide, and where its streets come in
function squareOf(ctx) {
  const { zone, city: town } = ctx.extra || {}, c = town || zone?.cityLayout || null, s = c?.squares?.find(q => Math.hypot(q.x, q.z) < 0.5);
  const R = s ? s.r || Math.min(s.hw, s.hd) : PLAZA_R - 0.3, lanes = [];
  for (const { pts } of (c ? c.streets : zone?.roads) || []) for (const p of [pts[0], pts[pts.length - 1]]) if (Math.hypot(p[0], p[1]) < R * 1.45 && Math.hypot(p[0], p[1]) > 4) lanes.push([+p[0].toFixed(1), +p[1].toFixed(1)]);
  if (!c) for (const e of zone?.exits || []) if (lanes.length < 6) lanes.push([+(e.x / 20).toFixed(1), +(e.z / 20).toFixed(1)]);
  lanes.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  return { style: c?.race || (c ? 'market' : 'hub'), R, lanes, seed: ctx.spec.seed || 0 };
}
export function createTiles({ renderer, quality, surface }) {
  const ctxs = new Map();               // key -> ctx, least recently used first
  let active = null, held = null, frame = 0, inflight = 0, taskSerial = 0;
  const tasks = [];                     // { tile, kind, pri, it }
  const stats = { maxKind: '', maxStep: 0, lastFrame: 0, maxFrame: 0, built: 0, evicted: 0, worker: 0, workerMs: 0, sync: 0, syncMs: 0, steps: 0 };
  const L = () => LIMITS[quality()] || LIMITS.high;
  let wantKey = '', want = [], wantSet = new Set();
  const fx = { x: 0, z: 0 }, hx = { x: 0, z: 0, on: false };

  // ------------------------------------------------------------ zones
  function context(key, make) {
    let ctx = ctxs.get(key);
    if (ctx) { ctxs.delete(key); ctxs.set(key, ctx); return ctx; }
    ctx = make();
    Object.assign(ctx, { key, tiles: new Map(), range: tileRange(ctx.spec), posted: false, rel: null });
    ctxs.set(key, ctx);
    while (ctxs.size > L().ctx) {
      const old = [...ctxs.values()].find(c => c !== active && c !== ctx && c !== held);
      if (!old) break;
      dropContext(old);
    }
    return ctx;
  }
  function dropContext(ctx) {
    for (const t of [...ctx.tiles.values()]) dispose(t);
    ctxs.delete(ctx.key);
    ctx.dispose?.();
  }
  function forget(keep) { for (const c of [...ctxs.values()]) if (c !== keep) dropContext(c); }
  // Everything a dressing pass put on a tile comes off; the ground, its water and its paving stay. update() dresses it
  // again (the tiles under the hero in that same frame). A tile still being dressed by prepare() is simply made again.
  function redress(ctx) {
    for (const t of [...ctx.tiles.values()]) {
      if (!t.big && !t.small) continue;
      if (t.queued.has('install')) { dispose(t); continue; }
      for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].tile === t && (tasks[i].kind === 'big' || tasks[i].kind === 'small')) { t.queued.delete(tasks[i].kind); tasks.splice(i, 1); }
      for (const o of t.root.children.filter(o => o !== t.mesh && o !== t.water && !o.userData.ground)) {
        o.removeFromParent();
        o.traverse(m => { if (m.isInstancedMesh || m.isBatchedMesh) m.dispose(); const i = m.geometry ? t.own.indexOf(m.geometry) : -1; if (i >= 0) { t.own.splice(i, 1); m.geometry.dispose(); } });
      }
      t.big = t.small = false; t.free = t.pools = t.contacts = null; t.poolMesh = null; t.dressN = 0;
    }
  }
  function activate(ctx, group) {
    if (!ctx.spec.simple) setSquare(squareOf(ctx));
    active = ctx; if (held === ctx) held = null; ctx.group = group; wantKey = ''; hx.on = false;
    ctxs.delete(ctx.key); ctxs.set(ctx.key, ctx);
  }
  function deactivate() {
    if (active) for (const t of active.tiles.values()) t.root.removeFromParent();
    active = null; want = []; wantSet = new Set(); wantKey = '';
    // queued work carries on at low priority: a half-built tile is finished, not abandoned (or it is evicted)
  }

  // ------------------------------------------------------------ tiles
  function tileOf(ctx, tx, tz) {
    const key = tx + ',' + tz;
    let t = ctx.tiles.get(key);
    if (!t) {
      const root = still(new THREE.Group()); root.name = 'tile:' + key;
      t = { ctx, tx, tz, key, x0: tx * CHUNK, z0: tz * CHUNK, root, geoLod: -1, paintLod: -1, mesh: null, water: null, mat: null, paint: null, splat: null,
        masks: null, big: false, small: false, job: false, queued: new Set(), own: [], dressN: 0, last: frame, dead: false, pave: false };
      ctx.tiles.set(key, t);
    }
    t.last = frame;
    return t;
  }
  function dispose(t) {
    t.dead = true;
    t.root.removeFromParent();
    t.root.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    for (const g of t.own) g.dispose();
    t.mesh?.geometry.dispose(); t.water?.geometry.dispose();
    t.mat?.dispose();
    for (const tex of [t.paint, t.splat]) if (tex) { tex.image?.close?.(); tex.dispose(); }
    t.ctx.tiles.delete(t.key);
    for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].tile === t) tasks.splice(i, 1);
    stats.evicted++;
  }
  // put a computed mesh and paint into the tile (each a step of its own: the texture uploads are the slow part)
  function* install(t, geo, images, color, bare) {
    const ctx = t.ctx;
    if (!t.mat) t.mat = tileMaterial(ctx.spec, ctx.fallback.paint, ctx.fallback.splat);
    // a late reply never takes a tile back down a level (the tile may have been built here meanwhile)
    if (geo && t.geoLod >= 0 && geo.lod >= t.geoLod) geo = null;
    if (images && t.paintLod >= 0 && images.lod >= t.paintLod) { images.paint.close?.(); images.splat.close?.(); images = null; }
    if (geo) {
      const old = [t.mesh, t.water];
      const m = tileMeshes(geo, t.mat, ctx.waterMat);
      t.mesh = m.mesh; t.water = m.water; t.geoLod = geo.lod;
      t.root.add(t.mesh); if (t.water) t.root.add(t.water);
      for (const o of old) if (o) { o.removeFromParent(); o.geometry.dispose(); }
      if (!t.pave) { t.pave = true; ctx.pave?.(t); }
      yield;
    }
    if (images) {
      const paint = windowTexture(images.paint, true), splat = windowTexture(images.splat, false);
      if (renderer) { renderer.initTexture(paint); yield; renderer.initTexture(splat); }
      const old = [t.paint, t.splat];
      t.paint = paint; t.splat = splat; t.paintLod = images.lod;
      if (t.mat.userData.uniforms) { t.mat.map = paint; t.mat.userData.uniforms.uSplat.value = splat; }
      else t.mat.map = paint;
      for (const tex of old) if (tex) { tex.image?.close?.(); tex.dispose(); }
      yield;
    }
    if (color && !t.masks) t.masks = maskSamplers(t.tx, t.tz, color, bare);
    stats.built++;
  }
  // the work done here when there is no worker (or for the tiles under the hero right now)
  function* buildHere(t, geoLod, paintLod, masks) {
    const ctx = t.ctx;
    ctx.rel ||= makeRelief(ctx.spec);
    const geo = geoLod >= 0 ? tileGeometry(ctx.spec, ctx.heightAt, ctx.rel, t.tx, t.tz, geoLod) : null;
    if (geo) yield;
    const img = paintLod >= 0 ? tileImages(ctx.spec, t.tx, t.tz, paintLod, masks) : null;
    if (img) yield;
    yield* install(t, geo, img && { paint: img.paint, splat: img.splat, lod: paintLod }, img?.color, img?.bare);
  }
  function send(t, geoLod, paintLod, masks) {
    const ctx = t.ctx;
    if (!ctx.posted) ctx.posted = bakePost({ type: 'zone', zone: ctx.key, spec: ctx.spec });
    t.job = true; inflight++; stats.worker++;
    const sent = bakeJob({ type: 'tile', zone: ctx.key, tx: t.tx, tz: t.tz, geo: geoLod, paint: paintLod, masks }, data => {
      inflight--; t.job = false;
      if (data?.ms) stats.workerMs += data.ms;
      if (t.dead) { for (const b of data?.images || []) b.close?.(); return; }
      if (!data || (geoLod >= 0 && !data.geo) || (paintLod >= 0 && !data.images)) { ctx.posted = false; stats.fallback = (stats.fallback || 0) + 1; queue(t, 'here', buildHere(t, geoLod, paintLod, masks)); return; }
      queue(t, 'install', install(t, data.geo, data.images && { paint: data.images[0], splat: data.images[1], lod: paintLod }, data.color, data.bare));
    });
    if (!sent) { inflight--; t.job = false; stats.worker--; queue(t, 'here', buildHere(t, geoLod, paintLod, masks)); }
  }
  function queue(t, kind, it) {
    t.queued.add(kind);
    const task = { tile: t, kind, it, pri: 0, n: ++taskSerial };
    const wrapped = (function* () { try { yield* it; } finally { t.queued.delete(kind); } })();
    task.it = wrapped;
    tasks.push(task);
  }
  const busy = t => t.job || t.queued.size > 0;

  // ------------------------------------------------------------ choosing
  function computeWant(ctx) {
    const R = viewR(), r = ctx.range, out = [];
    for (let tx = r.x0; tx <= r.x1; tx++) for (let tz = r.z0; tz <= r.z1; tz++) {
      const x0 = tx * CHUNK, z0 = tz * CHUNK, t = { x0, z0 };
      let d = rectDist(t, fx.x, fx.z);
      if (hx.on) d = Math.min(d, rectDist(t, hx.x, hx.z));
      if (d <= R) out.push({ tx, tz, d });
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  }
  // what a tile still needs, in order: mesh and paint at its level, the big scatter, then (near) the small scatter
  function advance(t, d) {
    if (busy(t)) return;
    const need = d <= NEAR_R ? 0 : 1;
    const needGeo = t.geoLod < 0 || t.geoLod > need, needPaint = t.paintLod < 0 || t.paintLod > need;
    if (needGeo || needPaint) {
      if (inflight >= IN_FLIGHT && bakeAvailable()) return;
      if (bakeAvailable()) send(t, needGeo ? need : -1, needPaint ? need : -1, !t.masks);
      else queue(t, 'here', buildHere(t, needGeo ? need : -1, needPaint ? need : -1, !t.masks));
      return;
    }
    if (!t.big && t.masks) { t.big = true; queue(t, 'big', t.ctx.dress.big(t)); return; }
    if (need === 0 && t.big && !t.small && t.masks) { t.small = true; queue(t, 'small', t.ctx.dress.small(t)); }
  }
  // the tiles under the hero have to be there now (zone entry, a teleport): build them in this frame
  function ensureNow(ctx, x, z, r = SYNC_R) {
    const t0 = now();
    for (let tx = Math.floor((x - r) / CHUNK); tx <= Math.floor((x + r) / CHUNK); tx++) for (let tz = Math.floor((z - r) / CHUNK); tz <= Math.floor((z + r) / CHUNK); tz++) {
      if (tx < ctx.range.x0 || tx > ctx.range.x1 || tz < ctx.range.z0 || tz > ctx.range.z1) continue;
      const t = tileOf(ctx, tx, tz);
      if (t.geoLod === 0 && t.paintLod >= 0 && t.big && t.small) { attach(t); continue; }
      // whatever is queued for it runs to the end now, in order (a worker reply still in flight installs later)
      const mine = tasks.filter(k => k.tile === t).sort((a, b) => a.n - b.n);
      for (const k of mine) tasks.splice(tasks.indexOf(k), 1);
      for (const k of mine) for (const _ of k.it);
      // the full mesh and a quick paint (a quarter size) here; the full paint follows from the worker
      if (t.geoLod !== 0 || t.paintLod < 0) for (const _ of buildHere(t, t.geoLod === 0 ? -1 : 0, t.paintLod < 0 ? 1 : -1, !t.masks));
      if (!t.big && t.masks) { t.big = true; for (const _ of t.ctx.dress.big(t)); }
      if (!t.small && t.masks) { t.small = true; for (const _ of t.ctx.dress.small(t)); }
      attach(t);
      stats.sync++;
    }
    const ms = now() - t0; stats.syncMs += ms;
    return ms;
  }
  function attach(t) { if (t.ctx === active && t.mesh && t.root.parent !== active.group) active.group.add(t.root); }

  // ------------------------------------------------------------ every frame
  function pump(limit) {
    const t0 = now();
    if (tasks.length > 1) for (const k of tasks) k.pri = (k.tile.ctx === active ? 0 : 1e6) + rectDist(k.tile, fx.x, fx.z) + (k.kind === 'small' ? 30 : 0);
    tasks.sort((a, b) => a.pri - b.pri || a.n - b.n);
    while (tasks.length && now() - t0 < limit) {
      const k = tasks[0], s = now();
      const r = k.it.next();
      const d = now() - s; stats.steps++;
      if (d > stats.maxStep) { stats.maxStep = d; stats.maxKind = k.kind + '#' + (k.step = (k.step || 0) + 1); } else k.step = (k.step || 0) + 1;
      if (r.done) { tasks.shift(); if (k.tile.ctx === active) attach(k.tile); }
    }
    return now() - t0;
  }
  let seen = 0;                          // how far the camera itself sees from the focus (an overview sees a lot)
  const viewR = () => Math.max(L().view, seen + 24);
  function update(focus, hero, sees = 0, close = focus) {      // close: where the ground is seen from near by (scenery-detail.js uNear), if that is not the focus: from the ground the focus lies far ahead
    frame++;
    setSurfaceQuality(surface());      // the models' surfaces step down with everything else
    if (Math.abs(sees - seen) > 8) { seen = sees; wantKey = ''; }
    let spent = 0;
    if (active) {
      fx.x = focus.x; fx.z = focus.z;
      if (hero) { hx.x = hero.x; hx.z = hero.z; hx.on = true; }
      // the ground round the hero is never missing (zone entry, a teleport): any tile within SYNC_R without its mesh
      // or its big scatter is built in this frame
      if (hx.on) {
        const r = active.range;
        let miss = false;
        for (let tx = Math.floor((hx.x - SYNC_R) / CHUNK); tx <= Math.floor((hx.x + SYNC_R) / CHUNK) && !miss; tx++) for (let tz = Math.floor((hx.z - SYNC_R) / CHUNK); tz <= Math.floor((hx.z + SYNC_R) / CHUNK); tz++) {
          if (tx < r.x0 || tx > r.x1 || tz < r.z0 || tz > r.z1) continue;
          const t = active.tiles.get(tx + ',' + tz);
          if (!t || t.geoLod < 0 || t.paintLod < 0 || !t.big) { miss = true; break; }
        }
        if (miss) spent += ensureNow(active, hx.x, hx.z);
      }
      const key = Math.round(fx.x / 6) + ',' + Math.round(fx.z / 6) + ',' + Math.round(hx.x / 6) + ',' + Math.round(hx.z / 6);
      if (key !== wantKey || frame % 30 === 0) {
        wantKey = key; want = computeWant(active); wantSet = new Set(want.map(w => w.tx + ',' + w.tz));
        for (const t of active.tiles.values()) if (!wantSet.has(t.key) && t.root.parent) {
          if (rectDist(t, fx.x, fx.z) > viewR() + 40 && (!hx.on || rectDist(t, hx.x, hx.z) > viewR() + 40)) t.root.removeFromParent();
        }
        evict();
      }
      for (const w of want) { const t = tileOf(active, w.tx, w.tz); attach(t); advance(t, w.d); }
    }
    spent += pump(api.hurry ? 24 : L().budget);      // hurry: behind the loading screen nobody sees a slow frame
    if (active) nearBlock(close);              // after pump(): a paint it has just replaced is gone, and drawing with it would upload it again for good
    stats.lastFrame = spent; if (spent > stats.maxFrame) stats.maxFrame = spent;
  }
  // feed the near layer the 2 x 2 tiles round the focus
  function nearBlock(at) {
    const N = active.near; if (!N) return;
    const bx = Math.floor((at.x - CHUNK / 2) / CHUNK), bz = Math.floor((at.z - CHUNK / 2) / CHUNK);
    N.block.value.set(bx * CHUNK, bz * CHUNK, CHUNK);
    for (let i = 0; i < 4; i++) {
      const t = active.tiles.get((bx + (i & 1)) + ',' + (bz + (i >> 1)));
      N.p[i].value = t?.paint || active.fallback.paint; N.s[i].value = t?.splat || active.fallback.nearSplat;
    }
  }
  function evict() {
    const all = [];
    for (const c of ctxs.values()) for (const t of c.tiles.values()) all.push(t);
    const lim = { ...L() }; lim.total = Math.max(lim.total, want.length + 4);       // never evict what the view needs
    const far = t => t.ctx !== active ? 1e9 + (frame - t.last) : (wantSet.has(t.key) ? 0 : 1e6) + rectDist(t, fx.x, fx.z);
    let n = all.length; const kept = held ? held.tiles.size : 0; lim.total += kept; lim.lod0 += kept;
    if (n > lim.total) {
      const cand = all.filter(t => t.ctx !== held && (t.ctx !== active || !wantSet.has(t.key))).sort((a, b) => far(b) - far(a));
      for (const t of cand) { if (n <= lim.total) break; dispose(t); n--; }
    }
    const full = all.filter(t => !t.dead && (t.geoLod === 0 || t.paintLod === 0));
    if (full.length > lim.lod0) {
      const cand = full.filter(t => t.ctx !== held && t.ctx !== active || t.ctx === active && rectDist(t, fx.x, fx.z) > NEAR_R).sort((a, b) => far(b) - far(a));
      for (const t of cand.slice(0, full.length - lim.lod0)) dispose(t);
    }
  }
  // the zone you are walking into: its arrival tiles, built at full detail in the background (worker only)
  function prepare(ctx, x, z, r = 40) {
    if (!bakeAvailable()) return 0;
    let n = 0;
    for (let tx = Math.floor((x - r) / CHUNK); tx <= Math.floor((x + r) / CHUNK); tx++) for (let tz = Math.floor((z - r) / CHUNK); tz <= Math.floor((z + r) / CHUNK); tz++) {
      if (tx < ctx.range.x0 || tx > ctx.range.x1 || tz < ctx.range.z0 || tz > ctx.range.z1) continue;
      const t = tileOf(ctx, tx, tz);
      if (t.geoLod === 0 && t.paintLod === 0 || busy(t)) continue;
      // one worker job each: the reply's install and both scatters run as low-priority work
      t.job = true; inflight++; stats.worker++;
      if (!ctx.posted) ctx.posted = bakePost({ type: 'zone', zone: ctx.key, spec: ctx.spec });
      const sent = bakeJob({ type: 'tile', zone: ctx.key, tx, tz, geo: 0, paint: 0, masks: true }, data => {
        inflight--; t.job = false;
        if (t.dead || !data?.geo || !data.images) { for (const b of data?.images || []) b.close?.(); return; }
        queue(t, 'install', (function* () {
          yield* install(t, data.geo, { paint: data.images[0], splat: data.images[1], lod: 0 }, data.color, data.bare);
          if (!t.big) { t.big = true; yield* t.ctx.dress.big(t); }
          if (!t.small) { t.small = true; yield* t.ctx.dress.small(t); }
        })());
      });
      if (!sent) { inflight--; t.job = false; return n; }
      n++;
    }
    return n;
  }
  // the zone at the end of the road (scenery.js approach): not put away before you get there. has: is what prepare() makes all there?
  function hold(ctx) { held = ctx; }
  const heldRoots = { traverse(fn) { if (held) for (const t of held.tiles.values()) if (t.mesh) t.root.traverse(fn); } };
  function has(ctx, x, z, r = 40) {
    if (!bakeAvailable()) return true;
    for (let tx = Math.floor((x - r) / CHUNK); tx <= Math.floor((x + r) / CHUNK); tx++) for (let tz = Math.floor((z - r) / CHUNK); tz <= Math.floor((z + r) / CHUNK); tz++) {
      if (tx < ctx.range.x0 || tx > ctx.range.x1 || tz < ctx.range.z0 || tz > ctx.range.z1) continue;
      const t = ctx.tiles.get(tx + ',' + tz); if (!t || busy(t) || t.geoLod !== 0 || t.paintLod !== 0 || !t.big || !t.small) return false;
    }
    return true;
  }
  const api = {
    hurry: false, context, activate, deactivate, update, prepare, hold, has, heldRoots, redress, forget,
    get active() { return active; },
    heightAt: (x, z) => active ? active.heightAt(x, z) : 0,
    plainAt: (x, z) => active ? (active.heightAt.plain || active.heightAt)(x, z) : 0,
    // tools: is everything the view wants built and nothing in flight?
    idle() {
      if (tasks.length || inflight) return false;
      if (!active) return true;
      for (const w of want) { const t = active.tiles.get(w.tx + ',' + w.tz), need = w.d <= NEAR_R ? 0 : 1; if (!t || t.geoLod < 0 || t.geoLod > need || t.paintLod < 0 || t.paintLod > need || !t.big || (!need && !t.small)) return false; }
      return true;
    },
    stats(reset = false) {
      const out = { ...stats, tasks: tasks.length, inflight, zones: ctxs.size, live: 0, lod0: 0, attached: 0, want: want.length };
      for (const c of ctxs.values()) for (const t of c.tiles.values()) { out.live++; if (t.geoLod === 0 || t.paintLod === 0) out.lod0++; if (t.root.parent) out.attached++; }
      if (reset) Object.assign(stats, { maxKind: '', maxStep: 0, lastFrame: 0, maxFrame: 0, built: 0, evicted: 0, worker: 0, workerMs: 0, sync: 0, syncMs: 0, steps: 0 });
      return out;
    },
    dressing: () => { let n = 0; if (active) for (const t of active.tiles.values()) n += t.dressN; return n; },
    tilesOf: ctx => [...(ctx || active)?.tiles.values() || []],
    // tools: throw a tile of the zone on screen away (it is rebuilt when next wanted), and a fingerprint of what a
    // tile holds (vertex heights, every instance's place and size) to check a rebuilt tile is the same tile
    drop(key) { const t = active?.tiles.get(key); if (t) { dispose(t); wantKey = ''; } return !!t; },
    signature(key) {
      const t = active?.tiles.get(key); if (!t) return null;
      const out = { lod: t.geoLod, paint: t.paintLod, verts: 0, h: 0, items: {} };
      if (t.mesh) { const p = t.mesh.geometry.attributes.position.array; out.verts = p.length / 3; for (let i = 1; i < p.length; i += 3) out.h += p[i]; out.h = +out.h.toFixed(3); }
      t.root.traverse(o => {
        if (!o.isInstancedMesh) return;
        const name = o.parent?.name || o.name, a = o.instanceMatrix.array;
        let sum = 0; for (let i = 0; i < o.count * 16; i++) sum += a[i] * ((i % 16) + 1);
        const e = out.items[name] ||= [0, 0]; e[0] += o.count; e[1] = +(e[1] + sum).toFixed(2);
      });
      return out;
    },
  };
  return api;
}
