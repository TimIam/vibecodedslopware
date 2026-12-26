// Aisle of the Damned: livestock (docs/FARMING.md). Put a lead on a calm cow or sheep, walk it home, keep it in your yard.
// Rules and movement only, no DOM: js/livestock-view.js draws it. What is yours and what it is ready for is the server's
// (G.farm, G.farmCall); this file holds the walking about.
//
//   G.herd = createHerd(G, { say })
//     step(dt)            once a step, from G.step
//     interactables(out)  the prompts: the lead, the pasture gate, feed / milk / shear
//     use(it)             E on one of them
//     led                 the animal on your lead here and now (a follower), or null
//     pen                 the yard's pasture (createPen), or null
//     ask(animal) -> Promise<name | null>, card(animal)    set by the view: the naming box, the animal's card
//
// The herds in the fields are this client's own, as every field monster is: nothing about them travels between players.
// So one that is caught goes the way a killed one does (off the camp stream, back after RESPAWN.normal), and only when
// the server has said yes to farm_catch. Other players see the animal on your lead, because your position message says
// that you lead one (online.js `ld`); they run it behind your figure themselves.
//
// The animal on the lead is not in world.ents: no fighter, no target, nothing for a monster to notice.
import { FARM, animalState, isFeed, freeSlot, yardCap, yardLayout, inYard } from './farming.js';
import { LIVESTOCK } from './world.js';
import { PLAZA_R } from './scale.js';
import { RESPAWN } from './camps.js';
import { knows as knowsProf } from './crafting.js';
import * as F from './fight.js';

// metres from where it stands to its nose and its tail, half its width; gap: how far behind you it stops
export const BODY = {
  cow: { nose: 1.45, tail: 1.0, r: 0.42, gap: 2.4, walk: 1.2 },
  sheep: { nose: 0.65, tail: 0.55, r: 0.32, gap: 1.8, walk: 1.1 },
};
export const NAMES = {
  cow: ['Buttercup', 'Two Percent', 'Clover', 'Marge', 'Skim', 'Gouda', 'Moolissa', 'Half-and-Half', 'Brisket No Relation', 'Bessmer', 'Pat', 'Curdella', 'Dairy Godmother', 'Checkout', 'Colby', 'Full Fat'],
  sheep: ['Receipt', 'Baa-rcode', 'Fleece Navidad', 'Lint', 'Dolly Two', 'Ramsay', 'Coupon', 'Mutton Jeff', 'Tumble Dry', 'Woolma', 'Itemised', 'Cardigan', 'Shear Khan', 'Ewegene', 'Loose Change', 'Void Slip'],
};
export const CATCH = { secs: 1.3, step: 0.35, shy: { cow: 0.15, sheep: 0.45 }, calmPace: 2.2, slowed: 0.35, hay: 0.2, skitter: { cow: 0.7, sheep: 1.0 } };
export const WORK_SECS = 1.7, REACH = 1.0;
const BACK_AWAY = new Set(['dungeon', 'duel', 'title']);          // it waits outside
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LOOK = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25];

/** A name nobody in the yard has yet, always the same for the same animal. */
export function defaultName(animal, taken = []) {
  const L = NAMES[animal.kind], at = hash(animal.id), used = new Set(taken);
  for (let i = 0; i < L.length; i++) { const n = L[(at + i) % L.length]; if (n.length <= FARM.nameMax && !used.has(n)) return n; }
  return FARM.animals[animal.kind].name.slice(0, FARM.nameMax);
}
// what the server takes for a name (farm_house, farm_rename): letters without their accents, numbers, ' . ! - and spaces
export const cleanName = s => String(s ?? '').normalize('NFD').replace(/\u2019/g, "'").replace(/[^A-Za-z0-9 '.!-]/g, '').replace(/\s+/g, ' ').trim().slice(0, FARM.nameMax);
/** The name somebody gave it, or null: until then the server calls it by its kind ('Dairy Cow'). */
export const givenName = a => (a.name && a.name !== FARM.animals[a.kind].name ? a.name : null);
/** A cow or a sheep that would let you: unhurt, minding nobody, not running. */
export const isCalm = (w, e) => !!(e?.alive && e.def?.livestock && e.autoTarget == null && !e.bolt && !e.evading && !e.casting && e.hp >= e.maxHp && !F.isCCd(w, e));
/** The chance it skips away first. pace: how fast you have been moving, m/s. One that has shied once will not again. */
export const shyChance = (kind, { pace = 0, hay = false, shied = false } = {}) => (shied ? 0 : Math.max(0, CATCH.shy[kind] * (pace > CATCH.calmPace ? 1 : CATCH.slowed) - (hay ? CATCH.hay : 0)));
/** What to feed it from this bag: hay, else the commonest root or crop. Returns the item or null. */
export function feedIn(bag) {
  let best = null, bs = 99;
  for (const it of bag?.slots || []) if (it && it.id && isFeed(it.id)) { const s = it.id === 'hay_bale' ? 0 : 1 + (it.tier || 1); if (s < bs) { bs = s; best = it; } }
  return best;
}
export function clock(ms) { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; }
/** { key: 'ready' | 'hungry' | 'content', text } for prompts, cards and the farm page. */
export function moodOf(a, now) {
  const st = animalState(a, now), K = FARM.animals[a.kind], what = a.kind === 'cow' ? 'milk' : 'wool';
  if (a.resting) return { key: 'resting', text: 'Waiting for a yard with more room' };
  if (a.state === 'led') return { key: 'led', text: 'On your lead' };
  if (st.ready) return { key: 'ready', text: a.kind === 'cow' ? 'Ready to milk' : 'Ready to shear', verb: K.verb };
  if (st.hungry) return { key: 'hungry', text: 'Hungry: no ' + what + ' until it is fed' };
  // a feed that runs out first stops the wait
  return { key: 'content', text: st.left != null && a.ready_at <= a.fed_until ? `Content: ${what} in ${clock(st.left)}` : `Content: needs a feed within ${clock(st.fedLeft)}` };
}

// ---------------------------------------------------------------- walking on a lead
// It walks where you walked: your steps are kept as crumbs a third of a metre apart, and it goes from one to the next,
// always nose first (it turns, then goes; it never slides sideways). Walls are never cut, because you did not cut them.
const N = 160, STEP = 0.34;
export function createFollower(kind, id = null) {
  return { id, kind, x: 0, z: 0, face: 0, v: 0, idle: 0, graze: false, grazeT: 1.5, aside: null, stuck: 0, gait: 'walk', still: 0,
    tx: new Float32Array(N), tz: new Float32Array(N), head: 0, len: 0, hx: 0, hz: 0, cutT: 0, seed: (hash(id) % 1000) / 1000,
    swing: 0, hp: 1, maxHp: 1, dead: false, autoTarget: null };      // the last five: what js/monanim.js reads
}
/** Would its whole body stand clear at x, z facing face? free already keeps about 0.4 m off everything. */
export function fits(free, kind, x, z, face) {
  const B = BODY[kind], s = Math.sin(face), c = Math.cos(face), n = B.nose - 0.38, t = B.tail - 0.38;
  return free(x, z) && free(x + s * n, z + c * n) && free(x - s * t, z - c * t) && (n < 0.7 || free(x + s * n / 2, z + c * n / 2));
}
function crumb(f, x, z) { if (f.len === N) { f.head = (f.head + 1) % N; f.len--; } const i = (f.head + f.len++) % N; f.tx[i] = x; f.tz[i] = z; }
const clear = (free, ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3); for (let i = 1; i <= n; i++) if (!free(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false; return true; };
/** Put it down behind its leader, where it fits. env: { free(x, z), busy?(x, z, r) } */
export function placeBeside(f, h, env) {
  const { free } = env, B = BODY[f.kind]; let ok = null;
  search: for (const strict of [2, 1, 0]) for (const r of [B.gap, B.gap * 1.35, B.gap * 0.75, 1.1]) for (const a of [Math.PI, 2.6, -2.6, 2, -2, 1.4, -1.4, 0.7, -0.7, 0]) {
    const x = h.x + Math.sin((h.face || 0) + a) * r, z = h.z + Math.cos((h.face || 0) + a) * r, to = Math.atan2(h.x - x, h.z - z);
    if (strict ? !fits(free, f.kind, x, z, to) : !free(x, z)) continue;
    if (!clear(free, h.x, h.z, x, z) || strict === 2 && env.busy?.(x, z, B.nose * 0.7)) continue;
    ok = [x, z, to]; break search;
  }
  [f.x, f.z, f.face] = ok || [h.x, h.z, (h.face || 0)];
  settleAt(f, h);
}
function settleAt(f, h) { f.len = 0; f.v = 0; f.stuck = 0; f.aside = null; f.idle = 0; f.graze = false; f.grazeT = 1.2 + f.seed; f.hx = h.x; f.hz = h.z; }
// The way to walk: straight there, or past whatever is in the way of its shoulders.
function heading(f, want, fit) { for (const a of LOOK) { const w = want + a; if (fit(f.x + Math.sin(w) * 0.55, f.z + Math.cos(w) * 0.55, w)) return w; } return want; }
/** One step on the lead behind h ({ x, z, face, moving }). env: { free, busy?, grass, jump? } */
export function stepFollower(f, dt, h, env) {
  const { free } = env, B = BODY[f.kind], jump = Math.hypot(h.x - f.hx, h.z - f.hz);
  if (jump > (env.jump || 7)) { placeBeside(f, h, env); return; }            // you were put somewhere else
  if (jump > 2 && !clear(free, f.hx, f.hz, h.x, h.z)) { placeBeside(f, h, env); return; }
  if (jump >= STEP) {
    // one long stride (a dash): crumbs along it, if it was a way one can walk
    const n = Math.max(1, Math.round(jump / STEP)), ox = f.hx, oz = f.hz;
    for (let i = 1; i <= n; i++) crumb(f, ox + (h.x - ox) * i / n, oz + (h.z - oz) * i / n);
    f.hx = h.x; f.hz = h.z;
  }
  const near = Math.hypot(h.x - f.x, h.z - f.z);
  if ((f.cutT -= dt) <= 0) {                                                // you came back round: straight to you, not the whole lap
    f.cutT = 0.15;
    if (f.len > 3 && (near < B.gap || near < f.len * STEP * 0.6) && clear(free, f.x, f.z, h.x, h.z)) { f.len = 0; if (near >= B.gap) crumb(f, h.x, h.z); }
  }
  while (f.len) {
    const i = f.head, d = Math.hypot(f.tx[i] - f.x, f.tz[i] - f.z);
    if (d < 0.5) { f.head = (i + 1) % N; f.len--; continue; }
    if (f.len > 1) { const j = (i + 1) % N, e = Math.hypot(f.tx[j] - f.x, f.tz[j] - f.z); if (e < d && e < 1.2 && free((f.tx[j] + f.x) / 2, (f.tz[j] + f.z) / 2)) { f.head = j; f.len--; continue; } }
    break;
  }
  const back = f.len ? Math.hypot(f.tx[f.head] - f.x, f.tz[f.head] - f.z) + (f.len - 1) * STEP + Math.hypot(h.x - f.hx, h.z - f.hz) : near;
  if (near > 45) { placeBeside(f, h, env); return; }
  f.still = h.moving ? 0 : f.still + dt;
  let gx, gz, v = 0;
  const going = f.v > 0.2;
  if (f.len && back > B.gap + (going ? 0 : 0.5)) {
    f.aside = null;
    // the crumb most of a metre on: it rounds a corner instead of ticking off points
    const k = (f.head + Math.min(f.len - 1, 1)) % N, far = clear(free, f.x, f.z, f.tx[k], f.tz[k]) ? k : f.head;
    gx = f.tx[far]; gz = f.tz[far];
    f.gait = back > B.gap + (f.gait === 'run' ? 0.5 : 2) ? 'run' : 'walk';
    v = f.gait === 'run' ? Math.min(12, 2.9 + (back - B.gap) * 1.7) : clamp(0.9 + (back - B.gap) * 0.9, 0.9, 2);
  } else if (f.aside) {
    [gx, gz] = f.aside; const d = Math.hypot(gx - f.x, gz - f.z); if (d < 0.25 || (f.asideT -= dt) < 0) f.aside = null; else v = Math.min(1.1, 0.5 + d);
  } else if (f.still > 0.5 && (f.lookT = (f.lookT || 0) - dt) <= 0) {       // standing: is this a fit place to stand?
    f.lookT = 0.7;
    const s = Math.sin(f.face) * 0.3, c = Math.cos(f.face) * 0.3;
    if (near < 0.75 + B.nose * 0.35 || !fits(free, f.kind, f.x, f.z, f.face) || env.busy?.(f.x + s, f.z + c, B.nose * 0.75)) {
      for (let i = 0, a0 = f.face; i < 16 && !f.aside; i++) {
        const a = a0 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.4, r = 1.3 + (i % 3) * 0.5, x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r;
        if (Math.hypot(x - h.x, z - h.z) > 1.4 && Math.hypot(x - h.x, z - h.z) < 5 && fits(free, f.kind, x, z, a) && clear(free, f.x, f.z, x, z) && !env.busy?.(x, z, B.nose * 0.75)) { f.aside = [x, z]; f.asideT = 5; }
      }
    }
  }
  if (v > 0) {
    f.idle = 0; f.graze = false; f.grazeT = 1.4 + f.seed * 1.5;
    const straight = Math.atan2(gx - f.x, gz - f.z), want = heading(f, straight, (x, z, a) => fits(free, f.kind, x, z, a)), off = wrap(want - f.face), turn = (3.6 + f.v * 0.7) * dt;
    f.face = wrap(f.face + clamp(off, -turn, turn));
    if (Math.abs(off) > 0.9) v = Math.min(v, 0.7); else if (Math.abs(off) > 0.45) v = Math.min(v, Math.max(1.6, v * 0.6));
    f.v += clamp(v - f.v, -14 * dt, 7 * dt);
    const s = f.v * dt, x = f.x + Math.sin(f.face) * s, z = f.z + Math.cos(f.face) * s;
    if (free(x, z)) { f.x = x; f.z = z; if (Math.abs(off) < 0.9) f.stuck = Math.max(0, f.stuck - dt * 2); else f.stuck += dt * 0.5; }
    else { f.v = Math.min(f.v, 0.6); f.stuck += dt; f.face = wrap(f.face + clamp(wrap(straight - f.face), -4 * dt, 4 * dt)); }
    if (f.stuck > 1.2) {                                                   // wedged on a corner you walked round: on to your next step
      f.stuck = 0; if (f.aside) f.aside = null; else if (f.len) { f.x = f.tx[f.head]; f.z = f.tz[f.head]; } 
    }
  } else {
    f.v = Math.max(0, f.v - 14 * dt); f.idle += dt;
    if (f.v > 0) { const x = f.x + Math.sin(f.face) * f.v * dt, z = f.z + Math.cos(f.face) * f.v * dt; if (free(x, z)) { f.x = x; f.z = z; } }
    if (!env.grass) f.graze = false;
    else if ((f.grazeT -= dt) <= 0) { f.graze = !f.graze; f.grazeT = f.graze ? 7 + f.seed * 6 : 2 + f.seed * 2; }
  }
}

// ---------------------------------------------------------------- the pasture
// Every animal is a capsule, nose to tail. No step and no turn is taken that would bring two of them, or one and the fence
// or the trough, together: whoever is in the way is waited for or walked round.
export function capGap(ax, az, bx, bz, cx, cz, dx, dz) {                            // nearest distance between two segments
  const ux = bx - ax, uz = bz - az, vx = dx - cx, vz = dz - cz, wx = ax - cx, wz = az - cz, a = ux * ux + uz * uz, b = ux * vx + uz * vz, c = vx * vx + vz * vz, d = ux * wx + uz * wz, e = vx * wx + vz * wz, D = a * c - b * b;
  let s = D > 1e-9 ? clamp((b * e - c * d) / D, 0, 1) : c > 1e-9 || a < 1e-9 ? 0 : clamp(-d / a, 0, 1), t = c > 1e-9 ? (b * s + e) / c : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? clamp(-d / a, 0, 1) : 0; } else if (t > 1) { t = 1; s = a > 1e-9 ? clamp((b - d) / a, 0, 1) : 0; }
  return Math.hypot(wx + s * ux - t * vx, wz + s * uz - t * vz);
}
const ends = (k, x, z, a, o) => { const B = BODY[k], s = Math.sin(a), c = Math.cos(a), n = B.nose - B.r, t = B.tail - B.r; o[0] = x + s * n; o[1] = z + c * n; o[2] = x - s * t; o[3] = z - c * t; return o; };
const E1 = [0, 0, 0, 0], E2 = [0, 0, 0, 0];
/** Metres between the bodies of two animals (below 0: overlapping). */
export function bodyGap(a, b) { ends(a.kind, a.x, a.z, a.face, E1); ends(b.kind, b.x, b.z, b.face, E2); return capGap(...E1, ...E2) - BODY[a.kind].r - BODY[b.kind].r; }
const TROUGH = { half: 0.55, r: 0.32 };

/** posts: [{ x, z, r }] that stand in the pasture (the shelter's, js/yard.js) */
export function createPen(layout, r = Math.random, posts = []) {
  const P = layout.pasture, [tx, tz] = layout.trough, [gx, gz] = layout.gate, agents = [], pen = { agents, layout, night: 0, comers: 0 };
  const inside = (e, r_, m = 0.12) => [0, 2].every(i => Math.abs(e[i] - P.x) < P.hw - r_ - m && Math.abs(e[i + 1] - P.z) < P.hd - r_ - m);
  /** Could this one stand so? */
  function valid(a, x, z, face, margin = 0.08) {
    const B = BODY[a.kind]; ends(a.kind, x, z, face, E1);
    if (!a.entering && !inside(E1, B.r, margin < 0.05 ? 0.03 : 0.12)) return false;
    if (capGap(...E1, tx - TROUGH.half, tz, tx + TROUGH.half, tz) < B.r + TROUGH.r) return false;
    for (const p of posts) if (capGap(...E1, p.x, p.z, p.x, p.z) < B.r + p.r + 0.03) return false;
    for (const o of agents) { if (o === a) continue; ends(o.kind, o.x, o.z, o.face, E2); if (capGap(...E1, ...E2) < B.r + BODY[o.kind].r + margin + (margin > 0.05 ? 0.15 : 0)) return false; }      // room for a head to swing
    return true;
  }
  pen.valid = valid;
  const byGate = (x, z) => Math.hypot(x - gx - 1.2, z - gz) < 2.4;
  const offHero = (a, x, z, f) => { const h = pen.hero; if (!h) return true; ends(a.kind, x, z, f, E1); return capGap(...E1, h.x, h.z, h.x, h.z) > BODY[a.kind].r + 0.3; };
  function spot(a, tries = 24, off = null) {
    for (let i = 0; i < tries; i++) {
      const x = P.x + (r() * 2 - 1) * (P.hw - 0.9), z = P.z + (r() * 2 - 1) * (P.hd - 0.9), d = Math.hypot(x - a.x, z - a.z), f = d > 0.5 ? Math.atan2(x - a.x, z - a.z) : r() * 6.28;
      if (off && (Math.hypot(x - off.x, z - off.z) < BODY[a.kind].nose + 1 || i < tries / 2 && (x - a.x) * (off.x - a.x) + (z - a.z) * (off.z - a.z) > 0)) continue;
      if (d > 1 && (i > tries / 2 || !byGate(x, z)) && valid(a, x, z, f, i < tries / 2 ? 0.45 : 0.15)) return [x, z];
    }
    return null;
  }
  const away = (a, h) => spot(a, 60, h) || spot(a, 60);
  const make = m => ({ id: m.id, kind: m.kind, x: 0, z: 0, face: 0, v: 0, state: 'idle', t: 1 + r() * 4, goal: null, graze: false, down: 0, drink: 0, blocked: 0, back: 0, entering: false, look: null, seen: -99, hold: 0,
    swing: 0, hp: 1, maxHp: 1, dead: false, autoTarget: null });
  function putDown(a) {
    for (let i = 0; i < 400; i++) {
      const x = P.x + (r() * 2 - 1) * (P.hw - 0.5), z = P.z + (r() * 2 - 1) * (P.hd - 0.5), f = r() * 6.283;
      if (valid(a, x, z, f, i < 200 ? 0.35 : 0.02)) { a.x = x; a.z = z; a.face = f; return true; }
    }
    return false;
  }
  /** The animals that live here now. from: { id: { x, z, face } } for one that has just been let in. */
  pen.sync = (list, from = null) => {
    for (let i = agents.length - 1; i >= 0; i--) if (!list.some(m => m.id === agents[i].id)) agents.splice(i, 1);
    for (const m of list) {
      let a = agents.find(o => o.id === m.id);
      if (!a) {
        a = make(m); const s = from?.[m.id];
        if (s && Math.hypot(s.x - gx, s.z - gz) < 7) { a.x = s.x; a.z = s.z; a.face = s.face; a.entering = true; a.enterT = 0; a.way = [[gx - 1.7, gz], [gx + BODY[a.kind].tail + 0.9, gz]]; if (s.x > gx - 0.6) a.way.shift(); }
        else if (!putDown(a)) continue;                                    // no room to stand this moment: next time
        agents.push(a);
      }
      a.data = m;
    }
  };
  function rest(a, secs, graze) { a.goal = null; a.state = 'idle'; a.graze = graze; a.t = secs; a.look = null; }
  // no room to turn about its middle: about its hind legs, or its forelegs, as they do
  function pivot(a, by, m) {
    const f = wrap(a.face + by), B = BODY[a.kind];
    for (const at of [B.r - B.tail, B.nose - B.r]) {
      const x = a.x + (Math.sin(a.face) - Math.sin(f)) * at, z = a.z + (Math.cos(a.face) - Math.cos(f)) * at;
      if (valid(a, x, z, f, m)) { a.x = x; a.z = z; a.face = f; return true; }
    }
    // hemmed in at both ends: small steps to the side as it comes round
    if (m < 0.05) for (let i = 0; i < 8; i++) { const t = f + i * Math.PI / 4, s = Math.abs(by) * 0.8 + 0.002, x = a.x + Math.sin(t) * s, z = a.z + Math.cos(t) * s; if (valid(a, x, z, f, m)) { a.x = x; a.z = z; a.face = f; return true; } }
    return false;
  }
  function walk(a, goal, dt, top) {
    const d = Math.hypot(goal[0] - a.x, goal[1] - a.z), straight = Math.atan2(goal[0] - a.x, goal[1] - a.z);
    const want = a.entering ? straight : heading(a, straight, (x, z, f) => valid(a, x, z, f) && (a.state === 'come' || offHero(a, x, z, f))), off = wrap(want - a.face), k = 1.9 * dt;
    const face = wrap(a.face + clamp(off, -k, k)), v = Math.abs(off) > 0.8 ? (d < 1.6 ? 0.06 : 0.4) : Math.min(top, 0.35 + d);
    a.v += clamp(v - a.v, -4 * dt, 2.2 * dt);
    const m = a.blocked > 0.25 || a.back > 0 || (a.squeeze || 0) > 0 ? 0.015 : 0.08;               // in a tight place it squeezes by
    if (a.back > 0) {                                                      // its nose against the fence: a few steps backward, coming round
      a.back -= dt; const s = 0.45 * dt, x = a.x - Math.sin(a.face) * s, z = a.z - Math.cos(a.face) * s;
      if (valid(a, x, z, a.face, m)) { a.x = x; a.z = z; a.blocked = 0; } else a.back = 0;
      if (valid(a, a.x, a.z, face, m)) a.face = face; else pivot(a, clamp(off, -k / 2, k / 2), m);
      if (Math.abs(off) < 0.5) a.back = 0; a.v = 0; return d;
    }
    const s = a.v * dt, x = a.x + Math.sin(face) * s, z = a.z + Math.cos(face) * s;
    const go = valid(a, x, z, face, m) ? 3 : valid(a, a.x, a.z, face, m) ? 1 : 0;
    if (go === 3 || go && Math.abs(off) > 0.02) { a.face = face; if (go === 3) { a.x = x; a.z = z; } } else if (!a.entering && Math.abs(off) > 0.02 && pivot(a, clamp(off, -k / 2, k / 2), m)) { a.v = 0; a.blocked = Math.max(0, a.blocked - dt); return d; }
    if (go !== 3) { a.v = 0; a.blocked += dt; if (!go && a.blocked > 0.5 && !a.entering) a.back = 2.2; } else a.blocked = Math.max(0, a.blocked - dt);
    return d;
  }
  function turnTo(a, x, z, dt) {
    const off = wrap(Math.atan2(x - a.x, z - a.z) - a.face); if (Math.abs(off) < 0.12) return true;
    const f = wrap(a.face + clamp(off, -1.3 * dt, 1.3 * dt)); if (valid(a, a.x, a.z, f)) a.face = f; else pivot(a, clamp(off, -0.7 * dt, 0.7 * dt)); return false;
  }
  function trough(a) {
    const B = BODY[a.kind];
    for (const s of r() < 0.5 ? [0.58, -0.58] : [-0.58, 0.58]) {            // from the front, one at each end
      const x = tx + s, z = tz + TROUGH.r + B.nose + 0.02;
      if (!agents.some(o => o !== a && o.state === 'drink' && Math.hypot(o.goal?.[0] - x, o.goal?.[1] - z) < 0.6) && valid(a, x, z, Math.PI, 0.1)) return [x, z];
    }
    return null;
  }
  // toward somebody at the fence or inside with feed: noses in, a body's width apart
  function toHero(a, h, k) {
    const B = BODY[a.kind], base = Math.atan2(clamp(a.x, P.x - P.hw + 1, P.x + P.hw - 1) - h.x, clamp(a.z, P.z - P.hd + 1, P.z + P.hd - 1) - h.z);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) for (const out of [B.nose + 0.75, B.nose + 1.5, B.nose + 2.4]) {
      const x = h.x + Math.sin(base + da) * out, z = h.z + Math.cos(base + da) * out;
      if (valid(a, x, z, Math.atan2(h.x - x, h.z - z), 0.12)) return [x, z];
    }
    return null;
  }
  /** ctx: { hero: { x, z } | null, feed: bool (he holds feed), now: ms, night: 0..1 } */
  pen.step = (dt, { hero = null, feed = false, now = 0, night = 0 } = {}) => {
    pen.t = (pen.t || 0) + dt; pen.night = night; pen.hero = hero;
    const atFence = hero && Math.abs(hero.x - P.x) < P.hw + 3.2 && Math.abs(hero.z - P.z) < P.hd + 3.2, entering = agents.some(a => a.entering);
    let comers = 0; for (const a of agents) if (a.state === 'come') comers++;
    for (const a of agents) {
      if (a.squeeze > 0) a.squeeze -= dt;
      const st = a.data && animalState(a.data, now), wants = !!st?.hungry;
      a.drink += ((a.state === 'drink' && !a.goal ? 1 : 0) - a.drink) * Math.min(1, dt * 3);
      const lying = a.state === 'sleep' && !a.goal && !a.hold; a.down = clamp(a.down + (lying ? dt / 1.6 : -dt / 1.1), 0, 1);
      if (!lying && a.down > 0) { a.v = 0; continue; }                     // on its feet first
      if (a.hold > 0) { a.hold -= dt; a.goal = null; a.graze = false; a.v = 0; a.state = 'idle'; a.t = 1.5; continue; }
      if (a.entering) {
        a.graze = false; if (walk(a, a.way[0], dt, 1.5) < 0.35) a.way.shift();
        if (!a.way.length) { a.entering = false; a.blocked = 0; rest(a, 1.5, true); }
        else if ((a.enterT += dt) > 14) { a.entering = false; if (!valid(a, a.x, a.z, a.face)) putDown(a); rest(a, 2, false); }
        continue;
      }
      if (entering && !a.goal && byGate(a.x, a.z)) { a.goal = spot(a); a.state = 'walk'; }
      // somebody stands in its way: it gives way
      if (hero && a.state !== 'come' && !a.goal && !(a.down > 0)) {
        ends(a.kind, a.x, a.z, a.face, E1); if (capGap(...E1, hero.x, hero.z, hero.x, hero.z) < BODY[a.kind].r + 0.18) { a.crowd = (a.crowd || 0) + dt; if (a.crowd > 0.4) { a.crowd = 0; a.goal = away(a, hero); a.state = 'walk'; a.squeeze = 4; } } else a.crowd = 0;
      }
      if (feed && atFence && a.state !== 'come' && comers < 4 && (wants || pen.t - a.seen > 45) && (a.askT = (a.askT || 0) - dt) <= 0) {
        a.askT = 0.6 + r() * 0.5; const g = toHero(a, hero); if (g) { a.goal = g; a.state = 'come'; a.t = 9 + r() * 5; a.graze = false; a.at = [hero.x, hero.z]; comers++; }
      }
      if (a.state === 'come') {
        if (!feed || !atFence || (a.t -= dt) < 0) { a.seen = pen.t; comers--; rest(a, 1 + r() * 2, false); continue; }
        if (Math.hypot(hero.x - a.at[0], hero.z - a.at[1]) > 1.6) { a.at = [hero.x, hero.z]; a.goal = toHero(a, hero) || a.goal; }
      }
      if (a.goal && hero && a.state === 'walk' && Math.hypot(hero.x - a.goal[0], hero.z - a.goal[1]) < BODY[a.kind].nose + 0.5) a.goal = away(a, hero);      // somebody stands where it was going
      if (a.goal) {
        if (a.goal !== a.was) { a.was = a.goal; a.goalT = 0; } else if ((a.goalT += dt) > 25) { a.goal = null; if (a.state !== 'sleep') rest(a, 2, true); continue; }      // it changed its mind
        const d = walk(a, a.goal, dt, a.state === 'come' ? 1.7 : BODY[a.kind].walk);
        if (d < 0.3) { a.goal = null; a.blocked = 0; if (a.state === 'walk') rest(a, 4 + r() * 9, r() < 0.75); else if (a.state === 'drink') a.t = 4 + r() * 4; }
        else if (a.blocked > 0.9) {
          a.blocked = 0; const g = a.state === 'come' ? toHero(a, hero) : spot(a); if (a.state === 'drink' || a.state === 'sleep') a.state = 'walk';
          if (g && r() < 0.8) a.goal = g; else if (a.state === 'come') a.goal = null; else rest(a, 1 + r() * 2, r() < 0.5);
        }
        continue;
      }
      a.v = 0;
      if (a.state === 'come') { turnTo(a, hero.x, hero.z, dt); continue; }
      if (a.state === 'drink') { if (turnTo(a, clamp(a.x, tx - TROUGH.half, tx + TROUGH.half), tz, dt)) a.t -= dt; else a.t -= dt * 0.2; if (a.t < 0) rest(a, 1.5, false); continue; }
      if (a.state === 'sleep') { if (night < 0.35 && (a.t -= dt) < 0) rest(a, 2, false); continue; }
      if ((a.t -= dt) > 0) continue;
      const dice = r();
      if (night > 0.6) { const g = r() < 0.5 && spot(a); a.graze = false; a.state = 'sleep'; a.goal = g || null; a.t = 2 + r() * 14; }
      else if (dice < 0.16 && (a.goal = trough(a))) { a.state = 'drink'; a.graze = false; }
      else if (dice < 0.75 && (a.goal = spot(a))) { a.state = 'walk'; a.graze = false; }
      else rest(a, 4 + r() * 8, r() < 0.7);
    }
  };
  return pen;
}

// ---------------------------------------------------------------- the game's side
export function createHerd(G, { say = () => {} } = {}) {
  const herd = { led: null, away: false, pen: null, night: 0, pace: 0, catching: null, work: null, ask: null, card: null, peers: new Map() };
  let world = null, born = null, px = null, pz = null, penKey = '', from = null, waiting = false;
  const call = (...a) => (G.farmCall ? Promise.resolve(G.farmCall(...a)).catch(() => ({ ok: false })) : Promise.resolve({ ok: false }));
  const now = () => (G.farmNow ? G.farmNow() : Date.now());
  const fx = (phase, o) => { G.fx?.push({ type: 'stock', phase, x: o.x, z: o.z, kind: o.kind, id: o.id, t: G.time }); };
  const knows = () => !!G.char && knowsProf(G.char.prof, 'farming');
  const owned = () => G.farm?.animals || [];
  const ledOne = () => owned().find(a => a.state === 'led') || null;
  const has = id => (G.char?.bag?.slots || []).some(s => s?.id === id);
  const free = (x, z) => (G.world?.canStand ? G.world.canStand(x, z) : true);
  const layoutNow = () => { const g = G.farm?.yard?.grid; return g ? yardLayout(g) : null; };
  // Shorn: the server only says when the wool is ready, so who has been shorn since its last feed can be read from the
  // two clocks, and this browser remembers the rest. A sheep newly brought home has its wool on.
  let shorn = {}; try { shorn = JSON.parse(localStorage.getItem('aotd_shorn')) || {}; } catch { }
  const keepShorn = () => { try { localStorage.setItem('aotd_shorn', JSON.stringify(shorn)); } catch { } };
  herd.isShorn = a => a.kind === 'sheep' && a.state === 'yard' && a.ready_at > now() && (!!shorn[a.id] || a.ready_at - FARM.animals.sheep.hours * 36e5 > a.fed_until - FARM.feedHours * 36e5 + 2000);
  const nameOf = a => givenName(a) || (a.kind === 'cow' ? 'the cow' : 'the sheep');
  Object.assign(herd, { ledOne, now, nameOf, feed: () => feedIn(G.char?.bag) });
  /** Is somebody standing within r of here? */
  function busy(x, z, r) {
    const hit = (o, k) => (o.x - x) ** 2 + (o.z - z) ** 2 < (r + k) ** 2;
    for (const e of G.world?.ents || []) if (e !== G.hero && e.alive && hit(e, 0.45 * Math.min(2, e.scale || 1))) return true;
    if (G.mode === 'field') for (const n of G.zone?.npcs || []) if (hit(n, 0.45)) return true;
    for (const p of G.market || []) if (hit(p, 0.45)) return true;
    return false;
  }
  const grassy = () => G.mode === 'yard' || G.mode === 'field' && !(G.zone && Math.hypot(G.hero.x, G.hero.z) < (G.zone.cityR || PLAZA_R) + 2);
  const env = { free, busy, grass: false, jump: 14 };
  herd.env = env;

  // ---- on the lead: through every door, except where it waits outside
  function stepLed(dt) {
    const a = ledOne(), h = G.hero;
    herd.away = !!a && BACK_AWAY.has(G.mode);
    if (!a || herd.away) { herd.led = null; return; }
    if (!herd.led || herd.led.id !== a.id || world !== G.world) {
      const f = herd.led?.id === a.id ? herd.led : createFollower(a.kind, a.id);
      outOfHerd();
      if (born?.x != null && born.world === G.world && born.kind === a.kind) { f.x = born.x; f.z = born.z; f.face = born.face; settleAt(f, h); } else placeBeside(f, h, env);
      born = null; herd.led = f;
    }
    herd.led.name = a.name;
    env.grass = grassy();
    if (h.alive) stepFollower(herd.led, dt, h, env);
    else { herd.led.v = 0; herd.led.graze = env.grass; }                   // you are down: it stays by you until you are up
  }
  // ---- the yard's pasture
  function stepPen(dt) {
    const L = G.mode === 'yard' && layoutNow();
    if (!L) { herd.pen = null; penKey = ''; return; }
    const key = G.farm.yard.grid.join('x');
    if (!herd.pen || penKey !== key || world !== G.world) { herd.pen = createPen(L, Math.random, (G.yard?.blockers || []).filter(b => b.tag === 'shelter')); penKey = key; from = null; }
    herd.pen.sync(owned().filter(a => a.state === 'yard' && !a.resting && inYard(L.cap, 'animal', a.slot)), from); from = null;
    herd.pen.step(dt, { hero: G.hero, feed: !!herd.feed(), now: now(), night: herd.night });
  }
  // ---- putting the lead on
  // The one just caught leaves the herd as a killed one does, without the killing; the lead takes over where it stood.
  function outOfHerd() {
    const e = born?.e; if (!e || born.world !== G.world || e.despawn) return;
    Object.assign(born, { x: e.x, z: e.z, face: e.face }); if (!e.alive) return;
    e.alive = false; e.despawn = true; if (G.target === e) G.target = null; if (G.looking === e) G.looking = null;
    if (e.spawn) G.respawns.push({ camp: e.spawn.camp, m: e.spawn.m, at: G.time + RESPAWN.normal });
    F.prune(G.world, o => o !== e);
  }
  function quit(why) { const e = herd.catching?.e; herd.catching = null; if (e) e.strollAt = G.world.t + 1; if (why) say(why, 'warn'); }
  function begin(e) {
    if (herd.catching || waiting) return false;
    if (G.inCombat?.()) { say('Not in the middle of a fight.', 'warn'); return false; }
    if (!has('livestock_lead')) { say('You need a Livestock Lead: any supplier sells them.', 'warn'); return false; }
    if (!isCalm(G.world, e)) { say('It is too upset to let you near. Give it a moment.', 'warn'); return false; }
    G.stopFishing?.(null); G.stopEating?.(null);
    const h = G.hero; h.face = Math.atan2(e.x - h.x, e.z - h.z);
    herd.catching = { e, t: 0, x: h.x, z: h.z, taken: h.stats?.dmgTaken || 0, shy: G.r() < shyChance(e.monId, { pace: herd.pace, hay: has('hay_bale'), shied: e.shied }) };
    return true;
  }
  function still(e, h, dt) {                                                 // it stands and looks at you
    e.stroll = null; e.strollAt = G.world.t + 2; e.graze = false;
    const off = wrap(Math.atan2(h.x - e.x, h.z - e.z) - e.face), at = Math.abs(off) < 1.2 ? 0 : Math.sign(off) * (Math.abs(off) - 1.2); e.face += clamp(at, -1.4 * dt, 1.4 * dt);
  }
  function stepCatch(dt) {
    const c = herd.catching; if (!c) return;
    const { e } = c, h = G.hero;
    if (c.world && c.world !== G.world || !h.alive) { herd.catching = null; return; }
    c.world = G.world;
    if (!isCalm(G.world, e)) return quit(e.alive ? 'Something upset it.' : null);
    still(e, h, dt);
    if (c.sent) return;
    if (Math.hypot(h.x - c.x, h.z - c.z) > CATCH.step || (h.stats?.dmgTaken || 0) > c.taken) return quit('You let go of the halter.');
    c.t += dt;
    if (c.shy && c.t > CATCH.secs * 0.45) {
      herd.catching = null; e.shied = true; const away = Math.atan2(e.x - h.x, e.z - h.z);
      e.bolt = { x: e.x - Math.sin(away) * 3, z: e.z - Math.cos(away) * 3, until: G.world.t + CATCH.skitter[e.monId], turn: (G.r() - 0.5) * 0.9 };
      fx('shy', { x: e.x, z: e.z, kind: e.monId });
      say(`The ${e.monId} skips off a few steps, then stops to look at you. It will let you next time.`);
      return;
    }
    if (c.t < CATCH.secs) return;
    c.sent = true; waiting = true;
    const kind = e.monId; born = { world: G.world, kind, e };
    call('catch', kind).then(r => {
      waiting = false; if (herd.catching === c) herd.catching = null;
      if (!r?.ok) { born = null; return; }                                 // (farmCall says why)
      outOfHerd();
      fx('lead', { x: e.x, z: e.z, kind });
      const cap = G.farm?.yard?.grid && yardCap(G.farm.yard.grid), room = cap && freeSlot(cap, G.farm, 'animal') >= 0;
      say(cap && !room ? 'It is on the lead, but your pasture is full. A bigger building has a bigger yard; the farm page lets an animal go.' : 'It is on the lead and walks behind you. The pasture is out of your back door.', 'loot');
    });
  }
  // ---- feeding, milking, shearing: a moment's work beside the animal
  herd.begin = (id, what) => {
    const a = owned().find(o => o.id === id), g = herd.pen?.agents.find(o => o.id === id), h = G.hero;
    if (!a || herd.work || waiting || !h?.alive) return false;
    const item = what === 'feed' ? herd.feed() : null;
    if (what === 'feed' && !item) { say(`${nameOf(a)} wants a feed: hay from a supplier, or any root or crop.`, 'warn'); return false; }
    if (g) {
      // beside it, not in it: a step out to the side you are on
      ends(g.kind, g.x, g.z, g.face, E1); const want = BODY[g.kind].r + 0.5, d = capGap(...E1, h.x, h.z, h.x, h.z);
      if (d < want) { const s = Math.sin(g.face), c = Math.cos(g.face), k = ((h.x - g.x) * c - (h.z - g.z) * s < 0 ? -1 : 1), along = clamp((h.x - g.x) * s + (h.z - g.z) * c, -BODY[g.kind].tail, BODY[g.kind].nose); for (const w of [k, -k]) { const x = g.x + s * along + c * want * w, z = g.z + c * along - s * want * w; if (free(x, z)) { h.x = x; h.z = z; break; } } }
      h.face = Math.atan2(g.x - h.x, g.z - h.z); g.hold = WORK_SECS + 0.6;
    }
    herd.work = { id, what, item: item?.id, kind: a.kind, t: 0, x: h.x, z: h.z, world: G.world };
    fx(what === 'feed' ? 'feed' : a.kind === 'cow' ? 'milk' : 'shear', { ...(g || h), kind: a.kind, id });
    return true;
  };
  function stepWork(dt) {
    const k = herd.work; if (!k || k.sent) return;
    const h = G.hero;
    if (k.world !== G.world || !h.alive || Math.hypot(h.x - k.x, h.z - k.z) > CATCH.step) { herd.work = null; return; }
    if ((k.t += dt) < (k.what === 'feed' ? 0.8 : WORK_SECS)) return;
    k.sent = true; const mine = owned().find(a => a.id === k.id);
    (k.what === 'feed' ? call('feed', k.id, k.item) : call('collect', k.id)).then(r => { if (herd.work === k) herd.work = null; if (!r?.ok) return;
      if (k.what === 'feed') say(`${nameOf(mine)} eats, and approves.`, 'loot'); else if (k.kind === 'sheep') { shorn = Object.fromEntries(Object.entries(shorn).filter(([id]) => owned().some(a => String(a.id) === id))); shorn[k.id] = 1; keepShorn(); }
      fx(k.what === 'feed' ? 'fed' : 'got', { ...(herd.pen?.agents.find(o => o.id === k.id) || h), kind: k.kind, id: k.id }); });
  }
  /** Let the one on the lead into the pasture. name: null for a default. */
  herd.house = async name => {
    const a = ledOne(); if (!a || waiting) return { ok: false };
    waiting = true; const f = herd.led;
    const r = await call('house', a.id, cleanName(name) || givenName(a) || defaultName(a, owned().map(o => o.name)));
    waiting = false;
    if (r?.ok && f) { from = { [a.id]: { x: f.x, z: f.z, face: f.face } }; fx('home', { ...f }); say(`${nameOf(owned().find(o => o.id === a.id) || a)} is home.`, 'loot'); }
    return r || { ok: false };
  };
  herd.rename = (id, name) => { const n = cleanName(name); return n ? call('rename', id, n) : Promise.resolve({ ok: false }); };
  herd.release = id => { const a = owned().find(o => o.id === id); return call('release', id).then(r => { if (r?.ok && a) say(`${nameOf(a)} trots off without looking back.`); return r; }); };

  // ---- prompts. quiet: no label of its own over the animal (js/main.js syncLabels); reach: how far off its middle E works
  herd.interactables = out => {
    const h = G.hero; if (!h?.alive || !G.farm) return;
    if (G.mode === 'field' && knows() && !herd.catching && !waiting && !ledOne()) {
      let best = null, bd = FARM.catchReach;
      for (const e of G.world.ents) if (e.def?.livestock && isCalm(G.world, e)) { const d = Math.hypot(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; best = e; } }
      if (best) out.push({ id: 'stock:e' + best.id, kind: 'stock', what: 'catch', ent: best, quiet: true, reach: 0.9, x: best.x, z: best.z, label: has('livestock_lead') ? `Put the lead on (${best.name})` : `${best.name}: a Livestock Lead would take it home (10g at a supplier)` });
    } else if (G.mode === 'yard' && herd.pen) {
      const L = herd.pen.layout, led = ledOne();
      if (led && !waiting) {
        const slot = freeSlot(L.cap, G.farm, 'animal'), n = L.cap.animals;
        out.push({ id: 'stock:gate', kind: 'stock', what: slot < 0 ? 'full' : 'house', reach: 1, x: L.gate[0] - 0.8, z: L.gate[1], label: slot < 0 ? `The pasture is full (${n} of ${n})` : `Let ${nameOf(led)} into the pasture` });
      }
      if (!herd.work) for (const g of herd.pen.agents) {
        if (g.entering || Math.hypot(g.x - h.x, g.z - h.z) > 4.5) continue;
        const a = g.data, m = moodOf(a, now()), K = FARM.animals[a.kind], feed = m.key === 'hungry' && herd.feed();
        out.push({ id: 'stock:' + a.id, kind: 'stock', what: m.key === 'ready' ? 'collect' : feed ? 'feed' : 'card', animal: a.id, quiet: true, reach: REACH, x: g.x, z: g.z,
          label: m.key === 'ready' ? `${K.verb} ${a.name}` : m.key === 'hungry' ? (feed ? `Feed ${a.name} (${feed.name})` : `${a.name} is hungry (hay, or any root or crop)`) : `${a.name}: ${m.text.replace('Content: ', '')}` });
      }
    }
  };
  herd.use = it => {
    if (it.what === 'catch') return begin(it.ent);
    if (it.what === 'full') { say('The pasture is full. A bigger building has a bigger yard; or let one go on the farm page.', 'warn'); return true; }
    if (it.what === 'house') {
      const a = ledOne(); if (!a) return false;
      if (herd.ask) Promise.resolve(herd.ask({ ...a, name: givenName(a) || defaultName(a, owned().map(o => o.name)) })).then(n => { if (n != null) herd.house(n); }); else herd.house(null);
      return true;
    }
    if (it.what === 'collect' || it.what === 'feed') return herd.begin(it.animal, it.what);
    const a = owned().find(o => o.id === it.animal); if (!a) return false;
    herd.card?.(a); return true;
  };

  // ---- other players' animals: run behind their figures from the kind their position message carries
  function stepPeers(dt) {
    const P = herd.peers; let any = false;
    if (G.mode === 'field' || G.mode === 'town') for (const o of G.others || []) {
      if (!o.real || !LIVESTOCK[o.led] || o.zone && G.mode === 'field' && o.zone !== G.zoneId || Math.hypot(o.x - G.hero.x, o.z - G.hero.z) > 60) continue;
      let f = P.get(o.id); any = true;
      if (!f || f.kind !== o.led || f.world !== G.world) { P.set(o.id, f = createFollower(o.led, o.id)); f.world = G.world; f.lead = { x: o.x, z: o.z, face: o.face, moving: false }; placeBeside(f, f.lead, env); }
      const l = f.lead, d = Math.hypot(o.x - l.x, o.z - l.z), k = d > 14 ? 1 : Math.min(1, dt * 8);
      l.moving = d > 0.15; l.x += (o.x - l.x) * k; l.z += (o.z - l.z) * k; l.face = o.face; f.seen = G.time;
      env.grass = grassy(); stepFollower(f, dt, l, env);
    }
    if (any || P.size) for (const [id, f] of P) if (f.seen !== G.time) P.delete(id);
  }

  herd.step = dt => {
    const h = G.hero; if (!h) return;
    const v = px == null ? 0 : Math.hypot(h.x - px, h.z - pz) / dt; px = h.x; pz = h.z;
    if (v < 20) herd.pace += (v - herd.pace) * Math.min(1, dt * 2.2);
    stepCatch(dt); stepWork(dt);
    for (const a of owned()) if (shorn[a.id] && a.ready_at <= now()) { delete shorn[a.id]; keepShorn(); }      // it has grown back
    stepLed(dt); stepPen(dt); stepPeers(dt);
    world = G.world;
  };
  return herd;
}
