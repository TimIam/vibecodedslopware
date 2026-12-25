// Aisle of the Damned: how monsters (and companions) walk to something without grinding into a pillar.
//
// The AI in js/fight.js used to move straight at its target, and the game's mover slid along whatever was hit. That
// slides off one side of a round rock but wedges a monster for good behind a pillar dead ahead, in the notch between
// two buildings, or on the inside corner of an L-shaped dungeon corridor. Tim found one standing on a pillar.
//
//   steer(w, e, tx, tz, s, move, range = 0)  ->  seconds e has been stuck (0 while it makes progress)
//     Walk e a distance s toward (tx, tz) with the caller's collision-aware move(e, dx, dz), the same mover as before.
//     range: how close it means to get (a monster's reach): the straight-line test stops that far short.
//     w.swim (js/swim.js createSwim) where a place has water: each kind of body has its own ground, and its own cache
//   sees(w, e, t)  ->  is the straight line from e to t clear (cached a quarter of a second): ranged monsters close in
//     until it is, instead of shooting into a pillar.
//   navReset(e)    forget e's route (after a teleport).
//
// How it works, cheapest first:
//   - the straight line (w.canStand.clearLine, the field's spatial hash; a sampled walk elsewhere) is tested when a
//     re-plan is due: every 0.5-0.8 s per walker (spread by id), or at once when the target moved more than
//     max(1.5 m, 30% of the way). Clear: walk straight, as before. Nothing else runs for the common open-field chase.
//   - blocked: js/nav.js pathTo (A* on the 1 m grid, the 4 m grid first beyond 40 m), capped at MAX_NODES cells, and
//     the walker follows its way points. A* is rationed per world tick (PLAN_PER_TICK searches and PLAN_MS of them,
//     whichever comes first); a walker that misses the ration keeps its old route and asks again a few ticks later,
//     so a whole camp pulled round one rock never plans in the same frame. The cells canStand answered are kept on
//     the canStand function itself (a navCache), so the same rock is not asked about twice.
//   - stuck: it walked less than a quarter of what it tried over two half-second windows. It re-plans at once and
//     side-steps for half a second (alternate sides each time). A walker standing inside a blocker (pushed or spawned
//     there) walks out of it ignoring collision. The seconds stuck are returned: fight.js sends a monster home
//     (evade) after STUCK_EVADE s of a stuck chase, and puts it home after STUCK_HOME s of a stuck walk home.
//
// Pure: no DOM, no three. Per-walker state lives on e.nav.
import { pathTo, navCache, clearLine } from './nav.js';

export const MAX_NODES = 1500;        // 1 m cells per monster search (about a 40 m square): rounds a building, not a maze
export const PLAN_PER_TICK = 3, PLAN_MS = 1.5;
export const STUCK_EVADE = 4, STUCK_HOME = 3;
const REPLAN = 0.5, WINDOW = 0.5;
const now = () => globalThis.performance?.now?.() ?? Date.now();

const lineClear = (cs, x, z, tx, tz) => cs.clearLine ? cs.clearLine(x, z, tx, tz) : clearLine(cs, x, z, tx, tz);
const jitter = e => ((e.id * 0.6180339887) % 1 + 1) % 1;

export function navReset(e) { e.nav = null; }

function state(w, e) {
  let n = e.nav;
  if (!n) n = e.nav = { path: null, gx: NaN, gz: NaN, next: 0, forced: false, last: -1, wt: w.t, wx: e.x, wz: e.z, win: 0, bad: 0, stuck: 0, sideT: -1, side: e.id % 2 ? 1 : -1, losT: -1, los: true, losId: null };
  return n;
}

// The A* ration for this world tick.
function ration(w) {
  if (w._navT !== w.t) { w._navT = w.t; w._navN = 0; w._navMs = 0; }
  return w._navN < PLAN_PER_TICK && w._navMs < PLAN_MS;
}

// Only a trunk in the way, with room beside it and open ground behind: one way point next to it, and no search. In a wood
// that is nearly every time (js/solids.js marks trunks and dressing thin).
function round(e, n, cs, tx, tz, d) {
  const b = d > 1e-6 && cs.bump?.(e.x, e.z, tx, tz); if (!b || !b.thin || b.r == null) return false;
  const ux = (tx - e.x) / d, uz = (tz - e.z) / d, off = b.r + 0.6, near = (b.x - e.x) * uz - (b.z - e.z) * ux > 0 ? -1 : 1;
  for (const side of [near, -near]) {
    const x = b.x + uz * side * off, z = b.z - ux * side * off, on = Math.min(2.5, Math.max(0, d - Math.hypot(x - e.x, z - e.z)));
    if (cs(x, z) && cs.clearLine(e.x, e.z, x, z) && cs.clearLine(x, z, x + ux * on, z + uz * on)) { n.path = [[x, z]]; return true; }
  }
  return false;
}

function plan(w, e, n, cs, tx, tz, range) {
  const d = Math.hypot(tx - e.x, tz - e.z);
  n.forced = false;
  // the rail of a bridge in between (js/swim.js): round its end first
  const via = w.swim && cs !== w.canWalk && !cs.water && e.def?.water !== 'fly' ? w.swim.detour(e, tx, tz, standing(w, e, tx, tz)) : null;
  if (via) { n.path = [via]; n.gx = tx; n.gz = tz; n.next = w.t + REPLAN + 0.3 * jitter(e); return; }
  // straight there (as far as it means to go)? Then no route at all.
  const k = d > range ? (d - range) / d : 0;
  if (lineClear(cs, e.x, e.z, e.x + (tx - e.x) * k, e.z + (tz - e.z) * k)) {
    n.path = null; n.gx = tx; n.gz = tz; n.next = w.t + REPLAN + 0.3 * jitter(e);
    return;
  }
  if (round(e, n, cs, tx, tz, d)) { n.gx = tx; n.gz = tz; n.next = w.t + REPLAN + 0.3 * jitter(e); return; }
  if (!ration(w)) { n.next = w.t + 0.05 + 0.05 * jitter(e); return; }   // keep the old route, ask again in a few ticks
  const t0 = now();
  const p = pathTo(cs, e.x, e.z, tx, tz, range, cs._steerCache ||= navCache(60000), MAX_NODES);
  w._navN++; w._navMs += now() - t0;
  n.gx = tx; n.gz = tz;
  n.next = w.t + REPLAN + 0.3 * jitter(e);
  if (p === null) n.path = null;
  else if (!p.length) { n.path = null; n.next = w.t + 1.2 + 0.3 * jitter(e); }   // no route within the budget: try straight, the stuck rule decides
  else { const v = w.swim && cs !== w.canWalk && !cs.water && e.def?.water !== 'fly' ? w.swim.detour(e, ...p[0]) : null; n.path = v ? [v, ...p] : p; }
}

// whoever e is after, if that is who stands at (x, z): somebody under a deck is not on it
function standing(w, e, x, z) {
  const o = w.byId?.(e.autoTarget ?? e.ownerId);
  return o && Math.abs(o.x - x) + Math.abs(o.z - z) < 0.5 ? o : null;
}
// what this one walks, or swims, on: the ground differs by who asks (js/swim.js)
const groundOf = (w, e) => (w.swim ? w.swim.surface(e, e.def?.water) : w.canStand);

// The nearest standable spot within 3 m (for a walker inside a blocker), or null.
function wayOut(cs, x, z) {
  for (let r = 0.5; r <= 3; r += 0.5) for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (cs(px, pz)) return [px, pz];
  }
  return null;
}

export function steer(w, e, tx, tz, s, move, range = 0) {
  const cs = groundOf(w, e);
  if (!(s > 0)) return e.nav?.stuck || 0;
  const n = state(w, e);
  if (w.t - n.last > 0.25) { n.wt = w.t; n.wx = e.x; n.wz = e.z; n.win = 0; n.bad = 0; n.stuck = 0; }   // it stood still on purpose: a new window
  n.last = w.t;
  let wx = tx, wz = tz, routed = false;
  if (cs) {
    // inside a blocker: walk straight out, through it
    if (!cs(e.x, e.z)) {
      const out = wayOut(cs, e.x, e.z);
      if (out) {
        const dx = out[0] - e.x, dz = out[1] - e.z, l = Math.hypot(dx, dz), k = Math.min(1, s / l);
        e.x += dx * k; e.z += dz * k; e.face = Math.atan2(dx, dz); n.forced = true;
        return n.stuck;
      }
    }
    const d = Math.hypot(tx - e.x, tz - e.z);
    if (n.forced || w.t >= n.next || Math.hypot(tx - n.gx, tz - n.gz) > Math.max(1.5, d * 0.3)) plan(w, e, n, cs, tx, tz, range);
    if (n.path) {
      while (n.path.length > 1 && Math.hypot(n.path[0][0] - e.x, n.path[0][1] - e.z) < 0.4) n.path.shift();
      const [px, pz] = n.path[0];
      if (n.path.length === 1 && Math.hypot(px - e.x, pz - e.z) < 0.3) { n.path = null; n.next = w.t; }   // the end of the route: look again
      else { wx = px; wz = pz; routed = true; }
    }
  }
  let dx = wx - e.x, dz = wz - e.z;
  const l = Math.hypot(dx, dz);
  if (l < 1e-6) return n.stuck;
  dx /= l; dz /= l;
  if (n.sideT > w.t) {   // side-stepping out of a jam: mostly across, a little on
    const sx = -dz * n.side, sz = dx * n.side;
    dx = sx * 0.85 + dx * 0.15; dz = sz * 0.85 + dz * 0.15;
    const m = Math.hypot(dx, dz); dx /= m; dz /= m;
    routed = true;
  }
  move(e, dx * s, dz * s);
  if (routed) e.face = Math.atan2(dx, dz);
  // progress: over each half-second window, did it get at least a quarter of the way it tried?
  n.win += s;
  if (w.t - n.wt >= WINDOW) {
    const got = Math.hypot(e.x - n.wx, e.z - n.wz);
    if (n.sideT > n.wt) { /* a side-step window proves nothing either way: a jam it steps out of and back into still counts */ }
    else if (n.win > 0.3 && got < n.win * 0.25) {
      n.bad++; n.stuck += w.t - n.wt;
      if (n.bad >= 2 && cs) {          // about a second of it: re-plan now and step to a side
        n.bad = 0; n.forced = true; n.path = null;
        n.side = -n.side; n.sideT = w.t + 0.5;
        // the side with room, when only one has it
        const px = -dz * n.side, pz = dx * n.side;
        if (!cs(e.x + px, e.z + pz) && cs(e.x - px, e.z - pz)) n.side = -n.side;
      }
    } else { n.bad = 0; n.stuck = 0; }
    n.wt = w.t; n.wx = e.x; n.wz = e.z; n.win = 0;
  }
  return n.stuck;
}

// Line of sight for a shot (the walker's clearance, so a little strict): cached for a quarter of a second.
export function sees(w, e, t) {
  const cs = w.canStand;
  if (!cs) return true;
  const n = state(w, e);
  if (n.losId !== t.id || w.t - n.losT >= 0.25) { n.losId = t.id; n.losT = w.t; n.los = cs.seeLine ? cs.seeLine(e.x, e.z, t.x, t.z) : lineClear(cs, e.x, e.z, t.x, t.z); }
  return n.los;
}
