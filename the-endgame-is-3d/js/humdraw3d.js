// The Endgame is 3D: the Humanstiary's pictures. The book is the 2D game's module (the-endgame-is-me/js/humanstiary.js,
// made inside the 2D menu.js: it cannot be handed anything, and this port does not edit it). The page's import map
// gives that one module this file where it asks for './render.js' (a `scopes` entry in index.html), and this file
// hands it the real render.js with two names wrapped: `drawThing` and `createRenderer`, the two the book draws its
// portraits with. Nothing else in the page sees this file; every other module gets the real render.js.
//
// The wrappers still draw the 2D sketch (so every frame has a picture at once) and note what was asked for, in order.
// When the book has finished laying a page out, the notes are paired with the page's frames, and each frame is
// painted over with the 3D model the game shows (js/portrait3d.js). A frame whose model is not loaded keeps its
// sketch while the file is fetched, and is painted when it lands if the same page is still up. A frame that cannot
// be shown in 3D at all (no WebGL, no model) keeps its sketch for good. docs/humanstiary.md is the manual.

import * as real from '/the-endgame-is-me/js/render.js';
export * from '/the-endgame-is-me/js/render.js';

// (loaded on its own: if the 3D side of this cannot start, the book still works, in 2D)
let P = null;
const ready = import('./portrait3d.js').then(m => { P = m; }, e => { console.warn('[endgame3d] the Humanstiary keeps its 2D sketches', e?.message || e); });

let notes = [], queued = false, turn = 0, warned = false;
function note(spec) {
  notes.push(spec);
  // (the book draws a whole page in one go: by the time this runs, the page is laid out and every frame is in it)
  if (!queued) { queued = true; queueMicrotask(flush); }
}

// which of the level's props the book pointed its 2D renderer at (humanstiary.js sceneShot stands the boss 400 px
// south of it and the camera 160 px west)
function sceneKind(g) {
  const b = g?.boss, props = g?.props || [];
  const p = props.find(q => q.x === b?.x && q.y + 400 === b?.y) || props.find(q => Math.round(q.x - 160) === g?.cam?.x && q.w);
  return p?.kind || null;
}

const what = {
  unit: (c, u) => ({ type: 'unit', cls: u?.cls }),
  rider: () => ({ type: 'rider' }),
  horse: () => ({ type: 'horse' }),
  critter: (c, cr) => ({ type: 'critter', kind: cr?.kind }),
  rock: (c, x, y, other) => ({ type: 'rock', other: !!other }),
  prop: (c, p) => ({ type: 'prop', kind: p?.kind }),
};
export const drawThing = new Proxy(real.drawThing, {
  get(t, k) {
    const f = t[k];
    if (typeof f !== 'function') return f;
    return (...a) => {
      try { note(what[k] ? what[k](...a) : { type: String(k) }); } catch { /* the sketch is drawn all the same */ }
      return f.apply(t, a);
    };
  },
});
export function createRenderer(...a) {
  const r = real.createRenderer(...a), w = Object.create(r);
  w.render = (g, view) => {
    try { note({ type: 'prop', kind: sceneKind(g) }); } catch { /* as above */ }
    return r.render(g, view);
  };
  return w;
}

// ------------------------------------------------------------------------------------------------ painting them over

const tick = () => new Promise(r => { let did = false; const go = () => { if (!did) { did = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 80); });
const local = (() => { try { return /^(localhost|127\.|\[::1\])/.test(location.hostname); } catch { return false; } })();
// (tests on localhost: what the last page asked for and how far it has got)
const state = { page: 0, specs: [], painted: 0, kept: 0, waiting: 0, busy: false };
if (local) window.__hum3d = state;

function flush() {
  queued = false;
  const specs = notes; notes = [];
  const frames = [...document.querySelectorAll('#humBody .hum canvas')];
  const my = ++turn;
  // (not a page of the book, or not all of it: leave the sketches alone)
  if (!frames.length || frames.length !== specs.length) return;
  Object.assign(state, { page: my, specs, painted: 0, kept: 0, waiting: 0, busy: true });
  run(specs, frames, my).catch(e => { if (!warned) { warned = true; console.warn('[endgame3d] Humanstiary portraits', e); } }).finally(() => { if (my === turn) state.busy = false; });
}

async function run(specs, frames, my) {
  if (!P) await ready;
  if (!P || my !== turn) return;
  const size = 72 * Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  const live = i => my === turn && frames[i].isConnected;
  const one = i => {
    let ok = false;
    try { ok = P.thingPortrait(frames[i], specs[i], { size }) === true; }
    catch (e) { if (!warned) { warned = true; console.warn('[endgame3d] Humanstiary portrait', e); } }
    if (ok) { frames[i].classList.add('hum3d'); state.painted++; } else state.kept++;
  };
  // what is here is painted now, one frame a tick so the page stays live; what must be fetched is asked for in one
  // batch (one rebuild of the game's views when it lands) and painted after
  const later = [];
  for (let i = 0; i < specs.length; i++) if (!P.portraitReady(specs[i])) later.push(i);
  state.waiting = later.length;
  const fetched = later.length ? P.loadPortraits(later.map(i => specs[i])) : null;
  for (let i = 0; i < specs.length; i++) {
    if (later.includes(i)) continue;
    if (!live(i)) return;
    // (a picture made before is only copied: a page turned back to is whole at once)
    const t0 = performance.now();
    one(i);
    if (performance.now() - t0 > 2) await tick();
  }
  if (!fetched) return;
  await fetched;
  for (const i of later) {
    if (!live(i)) return;
    state.waiting--;
    if (P.portraitReady(specs[i])) one(i); else state.kept++;
    await tick();
  }
}
