// Ambient life: who lives where. Models in lifeBirdModels.js / lifeSeaModels.js, movement in lifePose.js and
// lifeActors.js, weather-like particles in lifeParticles.js. Studio page: tools/life-view.html.
// A location may help by returning `life: { perches:[{x,y,z,yaw?}], lamps:[{x,y,z}], haulouts:[{x,y,z,yaw}] }`;
// without it, perches are found by looking straight down on decks, posts and rocks, and lamps by looking for point lights.
import * as THREE from 'three';
import { hypot2, rng } from './lifeUtil.js';
import { herd as getHerd } from './lifeZoo.js';
import { eyeView } from './lifeKit.js';
import * as L from './lifeActors.js';
import { createDrift, createPuffs } from './lifeParticles.js';
import { createScan } from './lifeScan.js';
import { ISLAND_BY_ID } from '../data/islands.js';

const PLACES = {
  castaway: e => ({
    actors: [L.flock(e, 'gull', 9, { cz: e.R * 0.6, r0: 16, r1: 46, y0: 7, y1: 18, sitting: 5, dip: true }), L.flock(e, 'frigate', 3, { r0: 26, r1: 60, y0: 26, y1: 42, perches: false, cz: 14 }), L.crabs(e, 'crabGhost', 13, { hi: 0.85 }), L.turtle(e, 2), L.rays(e, 2), L.dolphins(e, 5, { dist: 58 }), L.whale(e, { first: 45 }),
      L.shoal(e, 'minnow', 80), L.shoal(e, 'minnow', 60, { len: 0.12, lo: 0.9, hi: 3.4, spread: 1.4 }), L.butterflies(e, 'sulphur', 7), L.butterflies(e, 'zebra', 4)],
    fish: [['yellowtail_snapper', 0.38], ['parrotfish', 0.5], ['triggerfish', 0.38], ['bonefish', 0.5]], drift: ['pollen'],
  }),
  mangrove: e => {
    // waders feed in open water: not among the reeds, nor just behind them as seen from where the player arrives
    const shallow = e.spots(60, -0.3, -0.06, { far: 5, deck: 1.6, clear: 0.7 }).filter(p => !e.screened(p.x, p.z)).slice(0, 18).map(p => ({ ...p, walk: [-0.38, 0.12] }));
    return {
      actors: [L.flock(e, 'heron', 1, { ownPerches: shallow, stalk: true, shy: 6.5, stay: 90, fly: 5, sitting: 1, r0: 14, r1: 26, y0: 5, y1: 9 }), L.flock(e, 'egret', 3, { ownPerches: shallow, stalk: true, shy: 5.5, stay: 60, fly: 8, sitting: 3, r0: 14, r1: 30, y0: 6, y1: 11 }), L.gators(e, 2),
        L.crabs(e, 'crabMangrove', 15, { lo: -0.02, hi: 0.9, size: [0.5, 0.9] }), L.dragonflies(e, 9), L.butterflies(e, 'morpho', 7), L.butterflies(e, 'zebra', 5), L.shoal(e, 'minnowDark', 60, { lo: 0.35, hi: 2.2 }), L.turtle(e, 1)],
      fish: [['mangrove_snapper', 0.35], ['sheepshead', 0.42], ['redfish', 0.6]], drift: ['fireflies', 'pollen'],
    };
  },
  frostfang: e => ({
    actors: [L.flock(e, 'puffin', 13, { cz: e.R * 0.6, r0: 18, r1: 55, y0: 4, y1: 13, sitting: 11, stay: 45, fly: 18, shy: 2.6, size: 1.15 }), L.flock(e, 'gull', 5, { cz: e.R * 0.6, r0: 20, r1: 50, y0: 10, y1: 22, sitting: 2, dip: true }), L.seals(e, 4, 2), L.whale(e, { first: 9, dist: 95 }), L.shoal(e, 'minnowDark', 90, { len: 0.16, lo: 1, hi: 5, spread: 1.6 }), L.crabs(e, 'crabShore', 6, { lo: 0, hi: 0.5, burrow: false })],
    fish: [['herring', 0.28], ['arctic_char', 0.5]], drift: ['snow'],
  }),
  lantern: e => ({
    actors: [L.flock(e, 'gull', 8, { cz: e.R * 0.6, r0: 18, r1: 50, y0: 9, y1: 20, sitting: 6, stay: 50, fly: 16 }), L.flock(e, 'heron', 1, { r0: 16, r1: 34, y0: 7, y1: 12, sitting: 1, stay: 80, fly: 8, shy: 6 }), L.moths(e, e.lamps(10), 4), L.crabs(e, 'crabShore', 8, { lo: -0.02, hi: 0.7, burrow: false }), L.shoal(e, 'minnowDark', 80, { len: 0.12, lo: 0.6, hi: 5 }), L.dolphins(e, 3, { dist: 75, first: 30 })],
    fish: [['mackerel', 0.36], ['red_seabream', 0.45]], drift: ['fireflies'], density: 0.35,
  }),
  ember: e => ({
    actors: [L.flock(e, 'frigate', 5, { r0: 28, r1: 75, y0: 22, y1: 44, perches: false, cz: 18 }), L.flock(e, 'gull', 5, { cz: e.R * 0.6, r0: 20, r1: 52, y0: 7, y1: 16, sitting: 3, dip: true }), L.crabs(e, 'crabLava', 18, { lo: -0.02, hi: 1.5, size: [0.8, 1.5], burrow: false }), L.turtle(e, 2), L.rays(e, 3), L.dolphins(e, 5, { dist: 66, first: 16 }), L.whale(e, { first: 30, dist: 210 }), L.shoal(e, 'minnow', 80, { lo: 0.6, hi: 3 })],
    fish: [['mahi_mahi', 0.75], ['yellowfin_tuna', 0.9]], drift: ['embers', 'ash'],
  }),
  open: e => ({
    actors: [L.flock(e, 'gull', 7, { r0: 12, r1: 38, y0: 7, y1: 17, perches: false, follow: true, dip: true }), L.flock(e, 'frigate', 2, { r0: 30, r1: 60, y0: 28, y1: 42, perches: false, follow: true }), Object.assign(L.dolphins(e, 6, { dist: 26, follow: true, first: 18 }), { loud: true }), Object.assign(L.whale(e, { follow: true, dist: 130, first: 28 }), { loud: true })],
    drift: [],
  }),
};

export function createLife(ctx) {
  const root = new THREE.Group(); root.name = 'life'; ctx.scene.add(root);
  const puffs = createPuffs(); puffs.object.layers.set(ctx.LAYER_NOREFLECT ?? 1); root.add(puffs.object);
  const used = new Map(), player = { x: 0, y: 0, z: 0, speed: 0 };
  let env = null, actors = [], drifts = [], rays = [], scan = null, ticket = 0;

  function clear() {
    for (const a of actors) { a.dispose?.(); if (a.object) root.remove(a.object); } for (const d of drifts) { root.remove(d.object); d.dispose(); }
    for (const h of used.values()) { h.begin(); h.end(); root.remove(h.mesh); } used.clear(); actors = []; drifts = []; rays = []; scan = null;
  }
  function makeEnv(id, loc) {
    const rnd = rng(id.length * 7919 + 13), R = ISLAND_BY_ID[id]?.radius || 40, hint = k => loc.life?.[k], perches = [...(hint('perches') || [])].map(p => ({ ...p }));
    let reeds = null;
    const e = {
      ctx, loc, rnd, R, hint, perches, player, puffs, t0: ctx.time.t, h: loc.heightAt, wave: (x, z) => ctx.water?.heightAt?.(x, z) || 0,
      herd(n) { const h = getHerd(n); if (!used.has(n)) { used.set(n, h); root.add(h.mesh); } return h; },
      reedy(x, z, r = 1.6) {
        if (!reeds) { reeds = []; loc.group.traverse(o => { if (o.name !== 'reeds' || !o.isInstancedMesh) return; const M = o.userData.scatter?.M || o.instanceMatrix.array; for (let i = 0; i < M.length; i += 16) reeds.push(M[i + 12], M[i + 14]); }); }
        for (let i = 0; i < reeds.length; i += 2) if (hypot2(reeds[i] - x, reeds[i + 1] - z) < r) return true; return false;
      },
      screened(x, z) {
        const s = loc.spawn || { x: 0, z: 0 }, d = hypot2(s.x - x, s.z - z) || 1;
        return e.reedy(x, z) || [2.2, 3, 3.8, 4.6, 5.4].some(k => k < d && e.reedy(x + (s.x - x) / d * k, z + (s.z - z) / d * k, 0.8));
      },
      blocked(x, z, r = 0.2) { for (const c of loc.colliders) if (hypot2(x - c.x, z - c.z) < c.r + r) return true; return false; },
      onDeck(x, z, pad = 0) { for (const d of loc.decks) { const c = Math.cos(d.yaw || 0), s = Math.sin(d.yaw || 0), dx = x - d.x, dz = z - d.z; if (Math.abs(dx * c - dz * s) < d.w / 2 + pad && Math.abs(dx * s + dz * c) < d.l / 2 + pad) return d; } return null; },
      // up to n places whose terrain height is in lo..hi. near: prefer water by the dock and the front beach
      spots(n, lo, hi, { clear: cl = 0.3, wet = false, far = 0, near = false, range = R * 1.3, deck = 0 } = {}) {
        const out = [];
        for (let k = 0; k < n * 260 && out.length < n; k++) {
          const a = near ? Math.PI / 2 + (rnd() - 0.5) * 2.2 : rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * range, x = Math.cos(a) * r, z = Math.sin(a) * r, y = loc.heightAt(x, z);
          if (y < lo || y > hi || e.blocked(x, z, cl) || e.onDeck(x, z, deck || (wet ? 0.4 : 0.3))) continue;
          if (loc.spawn && hypot2(x - loc.spawn.x, z - loc.spawn.z) < Math.max(2.5, far)) continue;
          if (k < n * 130 && out.some(p => hypot2(p.x - x, p.z - z) < Math.min(R * 0.12, 5))) continue;
          out.push({ x, y, z });
        }
        return out;
      },
      lamps(n) {
        const g = hint('lamps') || []; let list = [...g]; const v = new THREE.Vector3();
        if (!list.length) loc.group.traverse(o => { // paper lanterns drawn as instances
          if (!o.isInstancedMesh || !/lantern/i.test(o.name) || !o.material?.emissive && !o.material?.isShaderMaterial) return; o.updateWorldMatrix(true, false); const m = new THREE.Matrix4();
          for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); if (v.y > 1.2 && v.y < 6 && !list.some(p => Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z) < 1)) list.push({ x: v.x, y: v.y, z: v.z }); }
        });
        if (!list.length) loc.group.traverse(o => { if (o.isPointLight || /lantern|lamp/i.test(o.name) && !o.isInstancedMesh) { o.getWorldPosition(v); if (v.y > 1 && v.y < 6 && !list.some(p => Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z) < 1.2)) list.push({ x: v.x, y: v.y, z: v.z }); } });
        if (!list.length && loc.vendor) list.push({ x: loc.vendor.x, y: loc.heightAt(loc.vendor.x, loc.vendor.z) + 2.4, z: loc.vendor.z });
        const s = loc.spawn || { x: 0, z: 0 }; return list.sort((a, b) => hypot2(a.x - s.x, a.z - s.z) - hypot2(b.x - s.x, b.z - s.z)).slice(0, n);
      },
    };
    // is the spot really bare ground (not under a rock, a hut or a gap in the scenery)? answers a few frames later
    e.check = (p, done) => rays.push({ x: p.x, z: p.z, lo: p.y - 0.25, hi: p.y + 0.16, done });
    let far = 0; for (const d of loc.decks) far = Math.max(far, d.z + d.l / 2); e.seaZ = far || R;
    const sp = loc.spawn || { x: 0, z: 0 }; e.view = { x: sp.x, z: sp.z + 13 }; // first arrivals settle where the player will be looking
    return e;
  }
  // perches: decks, posts and rocks, found by a scan spread over frames (lifeScan.js)
  function findPerches(e) {
    for (const p of e.spots(10, 0.12, 0.9, { clear: 0.5 })) { const q = { ...p, walk: [0.04, 1.3] }; e.check(q, ok => { if (ok) e.perches.push(q); }); }
    const own = e.hint('perches')?.length > 6;
    for (const d of e.loc.decks) {
      if (own || d.y > 4) continue; const c = Math.cos(d.yaw || 0), s = Math.sin(d.yaw || 0), n = Math.min(10, Math.ceil(d.l / 2.5));
      for (let i = 0; i <= n; i++) for (const side of [-1, 1]) { const lx = side * (d.w / 2 - 0.13), lz = (i / n - 0.5) * (d.l - 0.3); rays.push({ x: d.x + lx * c + lz * s, z: d.z - lx * s + lz * c, lo: d.y - 0.1, hi: d.y + 1.6 }); }
    }
    for (const c of own ? [] : e.loc.colliders) { const g = e.h(c.x, c.z); for (let k = 0; k < (c.r > 0.8 ? 3 : 1); k++) { const a = e.rnd() * 6.28, q = c.r > 0.5 ? c.r * 0.5 * e.rnd() : 0; rays.push({ x: c.x + Math.cos(a) * q, z: c.z + Math.sin(a) * q, lo: Math.max(0.25, g + 0.35), hi: Math.max(0, g) + 3.4 }); } }
    rays = rays.filter(q => !q.done).sort(() => e.rnd() - 0.5).slice(0, 110).concat(rays.filter(q => q.done));
    e.casting = rays.length > 0; if (!e.casting) return;
    e.loc.group.updateMatrixWorld(true); const meshes = [];
    e.loc.group.traverse(o => { if (!o.isMesh || !o.visible || o.isSkinnedMesh || o.isInstancedMesh && o.count > 80) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.transparent || m.alphaTest > 0 || m.isShaderMaterial) return; meshes.push(o); });
    scan = createScan(meshes, rays);
  }
  // a few milliseconds of the scan; true once every point has its answer
  function findSome(e, ms) {
    if (!scan) return true; if (!scan.step(ms)) return false;
    for (const q of scan.points) {
      if (q.done) { q.done(q.y > -Infinity && q.y < q.hi); continue; }
      if (q.y === -Infinity || q.y > q.hi || q.up < 0.8) continue;
      if (e.loc.vendor && hypot2(q.x - e.loc.vendor.x, q.z - e.loc.vendor.z) < 2.2) continue;
      if (!e.perches.some(p => hypot2(p.x - q.x, p.z - q.z) < 0.5)) e.perches.push({ x: q.x, y: q.y, z: q.z });
    }
    scan = null; rays = []; e.casting = false; return true;
  }
  async function settle(id) {
    const my = ++ticket; clear(); env = null; const loc = ctx.world?.current; if (!loc || !PLACES[id]) return;
    const e = env = makeEnv(id, loc), low = ctx.state?.data?.settings?.quality === 'low';
    const place = PLACES[id](e); if (id !== 'open') findPerches(e); actors = place.actors.filter(Boolean);
    for (const n of place.drift) { const d = createDrift(n, (place.density || 1) * (low ? 0.45 : 1)); d.object.layers.set(ctx.LAYER_NOREFLECT ?? 1); root.add(d.object); drifts.push(d); }
    if (place.fish) { try { const a = await L.realFish(e, place.fish, low ? 2 : 4, low ? 3 : 4); if (my !== ticket) { a.dispose(); return; } actors.push(a); root.add(a.object); } catch (err) { console.warn('life: no shore fish', err); } }
  }
  ctx.events.on('location', ({ id }) => { const job = settle(id).catch(e => { console.error('[life]', e); ctx.errors.push(`life: ${e.stack || e}`); clear(); }); ctx.pending?.add(job); });

  // test helper: __hls.life.look('crabGhost', 0, 1.2, 0.8, 0.3) parks the camera by animal i (distance, bearing from its
  // nose, height angle) and hides the interface
  function look(name, i = 0, dist = 3, az = 0.7, el = 0.2, lift = 0) {
    const h = used.get(name); if (!h || h.last.length <= i * 4) return `no ${name} ${i}: ${[...used].map(([n, u]) => n + ' ' + u.last.length / 4).join(', ')}`;
    ctx.setMode('photo'); const [x, y, z, yaw] = h.last.slice(i * 4, i * 4 + 4), a = yaw + az, c = ctx.camera; for (const q of ['ui', 'site-topbar']) { const n = document.getElementById(q) || document.querySelector('.' + q); if (n) n.style.display = 'none'; }
    c.position.set(x + Math.sin(a) * Math.cos(el) * dist, y + lift + Math.sin(el) * dist, z + Math.cos(a) * Math.cos(el) * dist); c.lookAt(x, y + lift, z); c.updateMatrixWorld(); return [x, y, z].map(v => +v.toFixed(2));
  }
  return {
    root, look, get env() { return env; }, get actors() { return actors; },
    // for the loading screen: get ahead on the perches; true when there is nothing left to find
    warm(ms = 8) { return !env || findSome(env, ms); },
    update(dt, t) {
      if (!env) return;
      const p = ctx.player?.pos; if (p?.isVector3) { player.x = p.x; player.y = p.y; player.z = p.z; player.speed = ctx.player.speed || 0; }
      if (scan) findSome(env, 1.5);
      const quiet = !!ctx.sea?.voyage && typeof ctx.sea.voyage !== 'function'; // island-to-island voyage: only birds overhead
      const cam = ctx.camera, m = cam.matrixWorld.elements, fl = Math.hypot(m[8], m[10]) || 1, half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.max(1, cam.aspect)) + 0.25;
      Object.assign(eyeView, { on: Math.abs(m[9]) < 0.8, x: cam.position.x, y: cam.position.y, z: cam.position.z, fx: -m[8] / fl, fz: -m[10] / fl, cos: Math.cos(Math.min(1.5, half)) });
      for (const h of used.values()) h.begin();
      for (const a of actors) if (!(quiet && a.loud)) a.update(dt, t);
      for (const h of used.values()) h.end();
      const sun = ctx.sky?.sun, lum = sun?.isLight ? Math.min(1, 0.18 + sun.intensity * 0.3) : 1;
      for (const d of drifts) d.update(t, ctx, lum);
      puffs.u.uLight.value.setScalar(lum); puffs.update(dt, ctx);
    },
  };
}
