// Aisle of the Damned: the trees to fell, the wild crops and the wild fruit trees, as they stand in a field (js/wild.js is
// the rules, js/zone.js says where). The models are tree-models.js, crop-models.js and orchard-models.js; while one of
// those is missing or slow a plain stand-in is drawn in its place.
//
//   const V = initWildView({ scene, G, toScreen, layer, warm });  V.sync(dt, reach)   once a frame, before the picture
//
// Only what is near the hero is in the scene (reach metres; a field has six hundred or so). A tree shakes under each blow,
// goes over away from whoever felled it, lies a moment, and leaves its stump until it has grown back. A picked patch is
// gone until then, a picked fruit tree stays and is bare. Leaves and trunks open the same window round the hero as the
// scenery's trees do (scenery-scatter.js seeThrough).
import * as THREE from 'three';
import { seeThrough, UNDER_TREE, shapesOf } from './scenery-scatter.js';
import { groundPlan } from './solids.js';
import { SOLID } from './solid-data.js';
import { standOn } from './stand.js';
import { hashStr } from './rng.js';
import { CHOP } from './wild.js';
import * as Wood from './forest-view.js';
import { knows } from './crafting.js';

export const WILD_KINDS = new Set(['tree', 'crop', 'fruit']);
const SHAKE = 0.35;                               // seconds a blow is felt
const M = { tree: null, crop: null, fruit: null };
let fallSecs = 1.6;                               // js/chop-time.js FELL.secs: a tree is down after this, and has sunk away after as long again
const files = Promise.allSettled([
  import('./tree-models.js').then(m => { if (m.buildChopTree && m.buildStump) M.tree = m; }),
  import('./chop-time.js').then(m => { fallSecs = m.FELL?.secs || fallSecs; }),
  import('./crop-models.js').then(m => { if (m.buildWildCrop) M.crop = m; }),
  import('./orchard-models.js').then(m => { if (m.buildWildFruitTree) M.fruit = m; }),
]);

// ---------------------------------------------------------------- stand-ins
const SHARED = new Map();
const once = (k, make) => { if (!SHARED.has(k)) { const o = make(); (o.userData ||= {}).shared = true; SHARED.set(k, o); } return SHARED.get(k); };
const paint = c => once('m' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
const part = (g, c, x, y, z, sx = 1, sy = sx, sz = sx) => { const m = new THREE.Mesh(g, paint(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; return m; };
const cyl = () => once('cyl', () => new THREE.CylinderGeometry(0.16, 0.26, 1, 8).translate(0, 0.5, 0)), ball = () => once('ball', () => new THREE.IcosahedronGeometry(1, 1));
const WOODS = [['#8a6a44', '#5f8a4a'], ['#5a5a3c', '#4c7a56'], ['#cfc6b0', '#8a8f8a'], ['#5a3a30', '#c8562c'], ['#4a5a6a', '#8ad0d8']];
function standInTree(tier, fruit) {
  const g = new THREE.Group(), [bark, leaf] = WOODS[tier - 1] || WOODS[0];
  g.add(part(cyl(), bark, 0, 0, 0, 1, 2.2, 1), part(ball(), leaf, 0, 2.8, 0, 1.05, 0.95, 1.05), part(ball(), leaf, 0.55, 2.3, 0.2, 0.7), part(ball(), leaf, -0.5, 2.4, -0.25, 0.65));
  if (fruit) { const f = new THREE.Group(); for (let k = 0; k < 7; k++) { const a = k * 2.4; f.add(part(ball(), '#d8453a', Math.cos(a) * 0.95, 2.1 + (k % 3) * 0.4, Math.sin(a) * 0.95, 0.13)); } g.add(f); g.userData.fruit = f; }
  return g;
}
const standInCrop = () => { const g = new THREE.Group(); for (let k = 0; k < 5; k++) { const a = k * 2.4, d = k ? 0.42 : 0; g.add(part(ball(), '#6da84a', Math.cos(a) * d, 0.2, Math.sin(a) * d, 0.2, 0.26, 0.2), part(ball(), '#d8a04a', Math.cos(a) * d * 1.2, 0.05, Math.sin(a) * d * 1.2, 0.1)); } return g; };
const standInStump = tier => { const g = new THREE.Group(); g.add(part(cyl(), (WOODS[tier - 1] || WOODS[0])[0], 0, 0, 0, 1.25, 0.32, 1.25)); return g; };

const windowed = o => o.traverse(m => { if (m.isMesh) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) seeThrough(mat, UNDER_TREE); });
const ease = t => t * t * (0.35 + 0.65 * t);

export function initWildView({ scene, G, toScreen, layer, warm = () => {}, heightAt = () => 0 }) {
  const root = new THREE.Group(); root.name = 'wild'; scene.add(root);
  const live = new Map();        // node -> { o, stump, ready, t: seconds since it was felled, shake, dir }
  let zone = null, ready = false, bar = null, fill = null, word = null, said = '';
  files.then(() => { ready = true; });

  function model(n, seed) {
    let o; try { o = n.kind === 'tree' ? M.tree?.buildChopTree(n.tier, seed) : n.kind === 'crop' ? M.crop?.buildWildCrop(n.mat, seed) : M.fruit?.buildWildFruitTree(n.mat, seed); } catch (e) { console.warn('wild model', n.kind, n.mat, e); }
    return o;
  }
  // A vine (n.on, js/zone.js) is drawn on what it climbs, in that thing's own place and lean, and follows its real shape
  const LEAN = new THREE.Euler();
  function vine(n, seed) {
    const at = n.on, it = at.name === 'rock' ? groundPlan(G.zone).rocks.find(k => k.x === at.x && k.z === at.z) : at, geos = it ? shapesOf(it.name) : [], land = G.zone.land; if (!geos.length || !M.crop?.buildVine) return null;
    const d = SOLID[it.name] || {}, o = M.crop.buildVine(n.mat, { key: it.name, geos, s: it.s, a: at.a - it.rot, flat: at.flat, x: d.x || 0, z: d.z || 0 }, seed), s = land ? standOn(land, it.name, it.x, it.z, it.rot, it.s) : null;
    const out = new THREE.Group(); out.add(o); out.position.set(it.x, heightAt(it.x, it.z) + (s ? s.y - land.at(it.x, it.z) : 0), it.z); out.quaternion.setFromEuler(LEAN.set(s?.tilt || 0, it.rot, s?.tiltZ || 0, 'YXZ'));
    return { o, out };
  }
  function make(n) {
    if (n.on) { const v = vine(n, hashStr(G.zoneId + n.id)); if (!v) return null; root.add(v.out); warm(v.out); const w = { ...v, stump: null, ready: G.nodeReady(n), t: 1e9, shake: 0, swing: 0, dir: 0 }; live.set(n, w); show(n, w); return w; }
    const seed = hashStr(G.zoneId + n.id), out = new THREE.Group();
    let o = model(n, seed); o ||= n.kind === 'crop' ? standInCrop() : standInTree(n.tier, n.kind === 'fruit');
    o.rotation.y = seed % 628 / 100;
    out.add(o); out.position.set(n.x, G.zone.groundAt?.(n.x, n.z) || 0, n.z);
    if (n.kind !== 'crop') windowed(o); else if (G.zone.land) { const [gx, gz] = G.zone.land.tilt(n.x, n.z); out.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx, 1, -gz).normalize()); }      // a patch lies along its slope
    root.add(out); warm(out);
    const w = { o, out, stump: null, ready: G.nodeReady(n), t: 1e9, shake: 0, swing: 0, dir: 0 };
    live.set(n, w); show(n, w); return w;
  }
  function stump(n, w) {
    if (w.stump) return;
    try { w.stump = M.tree?.buildStump(n.tier, hashStr(G.zoneId + n.id)); } catch (e) { console.warn('stump model', e); }
    w.stump ||= standInStump(n.tier); w.stump.rotation.y = w.o.rotation.y; windowed(w.stump); w.out.add(w.stump); warm(w.stump);
  }
  // how it stands when nothing is moving
  function show(n, w) {
    if (n.kind === 'fruit') { w.o.visible = true; if (w.o.userData.fruit) w.o.userData.fruit.visible = w.ready; return; }
    w.o.visible = w.ready;
    if (n.kind !== 'tree') return;
    if (!w.ready) stump(n, w);
    if (w.stump) w.stump.visible = !w.ready;
    if (w.ready) lean(w, 0);
  }
  // 0 standing .. 1 on the ground .. 2 gone into it
  function lean(w, t) {
    if (w.o.userData.fell) return w.o.userData.fell(t, w.dir - w.o.rotation.y);
    w.o.quaternion.setFromAxisAngle(AXIS.set(Math.cos(w.dir), 0, -Math.sin(w.dir)), ease(Math.min(1, t)) * 1.5);
    w.o.position.y = -0.9 * Math.max(0, t - 1);
  }
  const AXIS = new THREE.Vector3();
  // The log comes to rest along the slope it falls on, not level: how much higher the ground is d metres that way
  function lieOfLand(n, w) { const L = G.zone.land, y = L?.at(n.x, n.z), s = Math.sin(w.dir), c = Math.cos(w.dir); w.o.userData.over?.(L ? d => L.at(n.x + s * d, n.z + c * d) - y : null); }
  const drop = (n, w) => { root.remove(w.out); live.delete(n); if (n.plain) { if (G.time >= (w.until || 0)) Wood.hide(n.tree, false); w.free(); } };      // geometry and materials are the model files' own, kept for the next

  function step(n, w, dt, job) {
    const up = G.nodeReady(n), h = G.hero;
    if (up !== w.ready) {
      w.ready = up;
      if (!up && n.kind === 'tree') {      // the real tree falls off a stump of its own
        w.t = 0; w.dir = Math.atan2(n.x - h.x, n.z - h.z); lieOfLand(n, w);
        if (w.stump) w.stump.visible = false;
        if (!w.o.userData.fell) { stump(n, w); w.stump.visible = true; }
      } else { w.t = 1e9; show(n, w); }
    }
    if (n.kind !== 'tree') return;
    if (w.t < 2 * fallSecs) {
      w.t += dt; lean(w, Math.min(2, w.t / fallSecs));
      if (w.t >= 2 * fallSecs) show(n, w);
      return;
    }
    if (job?.node === n) { if (job.swing > w.swing) { w.swing = job.swing; w.shake = 1; w.o.userData.toward?.(G.hero.x, G.hero.z); } } else w.swing = 0;
    if (w.shake > 0) {
      w.shake = Math.max(0, w.shake - dt / SHAKE);
      if (w.o.userData.shake) w.o.userData.shake(w.shake); else w.o.rotation.z = Math.sin(w.shake * 26) * 0.035 * w.shake;
    }
  }

  // An ordinary tree (js/forest.js) is drawn by the scenery with the rest of its wood. The one you stand at has a copy of itself
  // made ready, unseen; at the first blow the two change places, and once it stands there whole again they change back.
  function makePlain(n) {
    const c = Wood.takeOut(n.tree, hashStr(n.id), n.tier); if (!c) return;
    const out = new THREE.Group(), hold = new THREE.Group(), up = G.nodeReady(n); hold.add(c.tree, c.stump); out.add(hold); out.position.set(n.x, Wood.y(n.tree), n.z); hold.visible = false;
    out.userData.grounded = true;      // the wood is built at its height on the hills: js/land-view.js must not lift the copy by them a second time (it hung in the air)
    root.add(out); warm(out);
    const w = { o: c.tree, out, hold, stump: c.stump, free: c.free, ready: up, t: 1e9, shake: 0, swing: 0, dir: 0 };
    c.stump.visible = false; live.set(n, w); show(n, w);
  }
  function plain(dt, job, r2, far2) {
    const F = G.forest?.(), h = G.hero; if (!F) return;
    const at = job?.node.plain ? job.node : knows(G.char.prof, 'lumberjacking') ? F.nearest(h.x, h.z, 3.5, G.nodeReady) : null; if (at && !live.has(at)) makePlain(at);
    for (const n of F.down) {
      if (G.nodeReady(n) && !live.has(n)) { Wood.hide(n.tree, false); F.down.delete(n); } else if (!live.has(n) && (n.x - h.x) ** 2 + (n.z - h.z) ** 2 < r2) makePlain(n);
    }
    for (const [n, w] of live) {
      if (!n.plain) continue;
      if ((n.x - h.x) ** 2 + (n.z - h.z) ** 2 > far2) { if (!G.nodeReady(n)) w.until = Infinity; drop(n, w); continue; }
      step(n, w, dt, job);
      const busy = job?.node === n || w.shake > 0 || !w.ready || w.t < 2 * fallSecs;
      w.hold.visible = busy; Wood.hide(n.tree, busy && (w.out.visible || !w.ready));      // (a copy whose shaders are not ready yet waits: the wood shows it till then)
      if (!busy && n !== at) { drop(n, w); F.down.delete(n); }
    }
  }

  function progress(job) {
    if (!job) { if (bar && said) { bar.style.display = 'none'; said = ''; } return; }
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'chopbar';
      bar.style.cssText = 'position:absolute;width:132px;height:15px;transform:translate(-50%,-50%);background:#1a120c;border-radius:4px;overflow:hidden;box-shadow:0 0 0 1px #000,0 0 0 2px #b98a3c,0 3px 10px #000c;pointer-events:none';
      fill = document.createElement('i'); fill.style.cssText = 'position:absolute;inset:0;transform-origin:0 0;background:linear-gradient(#ffdc9a,#c98a3a 45%,#7a4a1c)';
      word = document.createElement('span'); word.style.cssText = 'position:absolute;inset:0;text-align:center;font:bold 11px/15px sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 2px #000;white-space:nowrap';
      bar.append(fill);
      for (const t of CHOP.hits.slice(0, -1)) { const m = document.createElement('b'); m.style.cssText = `position:absolute;top:0;bottom:0;width:1px;background:#0008;left:${100 * t / CHOP.secs}%`; bar.append(m); }
      bar.append(word); layer.append(bar);
    }
    const n = job.node, [x, y, ok] = toScreen((n.x + G.hero.x) / 2, 2.9, (n.z + G.hero.z) / 2);
    if (said !== n.name) { word.textContent = said = n.name; bar.style.display = ''; }
    bar.style.left = Math.round(ok ? Math.min(innerWidth - 80, Math.max(80, x)) : innerWidth / 2) + 'px'; bar.style.top = Math.round(ok ? Math.min(innerHeight - 160, Math.max(60, y)) : innerHeight * 0.35) + 'px';
    fill.style.transform = `scaleX(${job.k})`;
  }

  return {
    root, live, models: M,
    /** One of each that grows in this zone, as functions that build it: painted behind the loading screen (js/zone-cover.js). */
    samples: () => files.then(() => {
      const one = new Map(); if (G.mode === 'field') for (const n of G.zone?.nodes || []) if (WILD_KINDS.has(n.kind)) { const k = n.kind + (n.kind === 'tree' ? n.tier : n.mat); if (!one.has(k)) one.set(k, n); }
      return [...one.values()].map(n => () => { const o = model(n, hashStr(G.zoneId + n.id)); if (o && n.kind !== 'crop') windowed(o); return o; });
    }),
    sync(dt, reach) {
      const on = G.mode === 'field' && G.zone && G.hero && ready, job = on ? G.hero.chopping : null;
      if (zone !== (on ? G.zone : null)) { for (const [n, w] of live) { if (n.plain && !w.ready) w.until = Infinity; drop(n, w); } zone = on ? G.zone : null; }
      progress(job);
      if (!on) return;
      const h = G.hero, r2 = reach * reach, far2 = (reach + 6) ** 2;
      for (const n of G.zone.nodes) {
        if (!WILD_KINDS.has(n.kind)) continue;
        const dx = n.x - h.x, dz = n.z - h.z, d2 = dx * dx + dz * dz; let w = live.get(n);
        if (!w) { if (d2 > r2) continue; if (!(w = make(n))) continue; } else if (d2 > far2) { drop(n, w); continue; }
        step(n, w, dt, job);
      }
      if (M.tree) plain(dt, job, r2, far2);
    },
    stats: () => ({ live: live.size, tree: !!M.tree, crop: !!M.crop, fruit: !!M.fruit }),
  };
}
