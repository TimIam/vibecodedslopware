// The loading screen between places. A place you have not seen since the page was opened is built, fetched and drawn a few
// times behind it, and it lifts when nothing is left to come: no freeze in view, and nothing that pops up while you walk.
//
//   createZoneCover({ G, env, CROSSV, Loading, title, spawn, release, renderer, scene, camera })
//                       wild(): promise of functions, each building one kind of wild tree or crop (js/wild-view.js)
//     frame(now)     first thing every frame. True: draw and step nothing now (the screen is just coming up: it has to be on
//                    the glass before the place is built, which takes one long frame)
//     moved(now)     the same question after the game has stepped: a step can go over a border
//     built(joining) js/main.js ensureZone: a new place stands
//     on             the game holds still
//     stats          { ms, parts, why } of the last one (tools/zone-load-check.mjs)
//
// When: a first visit, a dungeon and each of its floors, and any jump between far places. Never into or out of a house or
// your shop, and never on foot into a place that is known: that walk stays without a seam (js/crossing-view.js).
// Tests that drive the game by hand get no screen (Loading.auto) and so none of this.
import * as THREE from 'three';
import * as Warm from './warm.js';
import { surfaceState } from './surfaces.js';

export const COVER = { most: 15000, quiet: 4, smooth: 50, settle: 1500, atOnce: 6 };      // ms at most; so many frames in a row under so many ms, waited for this long; models made ready at a time
const FAR = new Set(['field', 'town', 'dungeon']);

/** Does this change of place want the screen? was: the mode before; walked: over a border on foot. */
export const wants = ({ mode, was, known, walked }) => FAR.has(mode) && (mode === 'dungeon' || !known || (!walked && FAR.has(was)));

export function createZoneCover({ G, env, CROSSV, Loading, title, spawn, release, renderer, scene, camera, wild = async () => [] }) {
  const known = new Set(), V = { on: false, stats: null, frame, moved, built };
  let state = null, shown = null, was = null, n = 0, t0 = 0, last = 0, L = null;
  const keyOf = () => G.mode + ':' + (G.mode === 'field' ? G.zoneId : '');
  function up() {
    const m = /^(.*?)\s*\((.*?)\)\s*(?:-\s*(.*))?$/.exec(title() || ''), name = m ? m[1] : title();
    Loading.last = title();
    return Loading.show(name || '', m ? [/^\d+-\d+$/.test(m[2]) ? 'Levels ' + m[2] : m[2], m[3]].filter(Boolean).join(' · ') : '');
  }
  function start(s) { state = s; n = 0; V.on = true; CROSSV.hurry = env.tiles.hurry = true; Loading.progress(0); }
  function end(why) {
    if (L?.stage) { for (const o of [...L.stage.children]) release(o); L.stage.clear(); }
    if (state !== 'up') known.add(keyOf());
    V.stats = { ms: Math.round(performance.now() - t0), parts: L?.total || 0, why, waits: L?.waits, drawn: L?.from ? Math.round(performance.now() - L.from) : 0 }; L = null; state = null; V.on = false; CROSSV.hurry = env.tiles.hurry = false; Loading.progress(1); Loading.done(120);
  }
  function moved(now) {      // the game is somewhere else already; the picture is not
    if (state || !shown || !G.world || G.world === shown || !Loading.wanted) return false;      // (Settings: Loading screens)
    const X = G.crossing.last, walked = !!X && X.world === G.world;
    if (!wants({ mode: G.mode, was, known: known.has(keyOf()), walked }) || !up()) return false;
    t0 = now; start('up'); return true;
  }
  function frame(now) {
    if (G.mode === 'title' || !G.world) { if (V.on) end('left'); shown = was = null; return false; }
    moved(now);
    if (state === 'up') return ++n <= 2;
    if (state === 'load') { try { step(now); } catch (e) { console.error('zone cover', e); end('error'); } }
    return false;
  }
  function built(joining = false) {
    const fresh = G.world !== shown, first = !shown; shown = G.world; was = G.mode;
    if ((joining || first) && !state      /* online the frame loop may build the place before the joining is over */ && FAR.has(G.mode) && Loading.visible()) { t0 = performance.now(); up(); start('up'); }
    if (state !== 'up' && !(state && fresh)) return;
    if (!FAR.has(G.mode)) { end('left'); return; }
    if (L?.stage) for (const o of [...L.stage.children]) release(o);
    state = 'load'; Warm.patient(COVER.most); last = 0; n = 0;
    L = { stage: new THREE.Group(), list: everyone(), wild: null, plants: new THREE.Group(), at: 0, total: 0, cave: false, from: 0 }; const mine = L; L.total = L.list.length;
    Promise.resolve(env.S?.caveReady).catch(() => {}).then(() => { mine.cave = true; });
    wild().catch(() => []).then(w => { mine.wild = w; });
  }
  function everyone() { try { return CROSSV.cast().filter(m => m?.model); } catch (e) { console.error('zone cover: who is here', e); return []; } }      // (without them they come as you meet them, as before)
  const has = o => o.children[0]?.children.length > 0;
  const uploaded = new WeakSet();
  function pictures() {      // the first use of a picture sends it to the graphics card: here, a few a frame
    let k = 0; for (const g of [L.stage, L.plants]) g.traverse(m => { for (const mat of [m.material].flat()) if (mat) for (const v of Object.values(mat)) if (v?.isTexture && v.image && !uploaded.has(v) && k < 6) { uploaded.add(v); renderer.initTexture(v); k++; } }); return !k;
  }
  function step(now) {
    const gap = last ? now - last : 99; last = now;
    if (now - t0 > COVER.most) { end('long enough'); return; }
    // everything that lives or stands anywhere in the place, whether it is near you or not
    let away = Warm.coming() ? L.stage.children.filter(o => !has(o)).length : 0;      // (one whose file is missing never gets a body)
    while (L.at < L.list.length && away < COVER.atOnce) { const m = L.list[L.at++]; L.stage.add(spawn(m.model, m.tint ? { tint: m.tint } : {})); away++; }
    if (L.wild?.length) { const o = L.wild.pop()(); if (o) L.plants.add(o); }      // one a frame. Their shapes are shared with the ones out there: never released
    const cast = L.at >= L.list.length && !away && L.wild && !L.wild.length && Warm.ready(L.stage, scene, camera, env.post.target(), true) && Warm.ready(L.plants, scene, camera, env.post.target(), true) && pictures();
    const world = L.cave && !Warm.holding() && !Warm.coming() && !Warm.late(), ground = env.tiles.idle() && !surfaceState().waiting;
    const made = L.stage.children.length - away; Loading.progress(0.1 + 0.6 * (L.total ? made / L.total : 1) + (world ? 0.15 : 0) + (ground ? 0.1 : 0));
    const w = L.waits ||= {}, note = (k, no) => { if (no) w[k] = Math.round(now - t0); };      // what it was still waiting for, and until when
    note('models', L.at < L.list.length || away); note('cast', !cast); note('cave', !L.cave); note('holding', Warm.holding()); note('coming', Warm.coming()); note('late', Warm.late()); note('tiles', !env.tiles.idle()); note('surfaces', surfaceState().waiting);
    if (!cast || !world || !ground) { n = 0; L.from = 0; return; }
    // and a few whole pictures of it, until they come smoothly
    L.from ||= now; n = gap < COVER.smooth ? n + 1 : 0;
    if (n >= COVER.quiet || now - L.from > COVER.settle) end('ready');
  }
  return V;
}
