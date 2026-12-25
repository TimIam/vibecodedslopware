// Aisle of the Damned: townsfolk and gate guards. Pure and deterministic (no DOM, no three.js): js/townsfolk-view.js
// draws them, game.js steps them, tools/logic.test.mjs checks them.
//
// Every city (the five race capitals in their field zones and Brindlemarket in town mode) and every field hub plaza
// gets a walk graph: nodes every few metres along both pavements of every street, a grid over the squares and rings
// round the plaza, joined where the line between them is clear of every building, wall, fountain and NPC (the same
// js/nav.js collision the hero walks on). Townsfolk wander that graph (no A*: at each node they pick a neighbour,
// drifting back toward their own part of town), stop at doors, stalls and the fountain, walk in pairs and stop to
// chat. At night most of them go indoors (they vanish at a door) and the night owls stay out.
//
// Gate guards stand two to a gate facing out (and the two at Brindlemarket's road gate in the Middling Wood), a few
// more patrol the ring road or the main streets. They watch a player who comes near, and a monster that follows
// someone to the gate gets cut down: guards hit it through the hooks game.js passes (strike) for a share of its
// health each blow. They never touch players (towns are PvP-safe anyway) and nothing targets them: they are not
// fighters in the world, just decoration with a sword arm.
//
// The graph knows the town's solid things. What the scenery sets down on top (trees in their pits, stalls, crates,
// benches) and who stands about is told to the sim by avoid(): from then on every leg is walked round it (a search on a
// small grid, once per leg, the first time somebody takes it), and a leg with no way round is closed.
//
//   placeFor({ zone }) | placeFor({ town, npcs })  -> place: { id, kind: 'capital'|'trade'|'hub', home, share, free, inside }
//   buildPlan(place)  -> { nodes: [{ x, z, look, door, w }], adj: [[i...]], posts: [{ x, z, face, gate }], patrols: [[[x, z]...]] }
//   createFolk(place, { seed }) -> sim: { walkers, guards, plan, step(dt, ctx), night }
import { outdoorSurface } from './nav.js';
import { rng, hashStr } from './rng.js';
import { PLAZA_R, BRINDLE_EXIT } from './zone.js';

export const FOLK = {
  // walkers per place, simulated everywhere but drawn only near the camera (js/townsfolk-view.js, the nearest 24):
  // sized so a street on screen has a handful of people (a capital is 70,000 m2, the screen about 2,000 m2).
  // Brindlemarket is four times a capital's area but busy mostly round its square.
  capital: 96, trade: 150, hub: 9,
  spacing: 5, link: 6.6,               // graph node spacing and the longest edge (m)
  kerb: 1.3,                           // pavement: this far in from a street's edge
  radius: 0.45,                        // how wide a walker is for the clear-line checks
  walk: [1.05, 1.5],                   // walking speed range (m/s)
  roam: 70,                            // past this far from home they drift back
  pairs: 0.22, owls: 0.3,              // share walking in pairs, share still out at night
  nightOn: 0.55, nightOff: 0.4,        // env night amount at which most go in, and come back out
  barkEvery: [6, 13], barkR: 20, barkFor: 3.6,
  // zone: (12 m, under the 15 m camps keep clear of a town, so the first fight outside the gate stays the player's) a monster this close to the town's edge (outside a capital's wall, a hub's plaza, Brindlemarket's road gate)
  // is fair game, chasing someone or not; leash: guards never follow one further than this past the edge;
  // per: at most this many guards on one monster (the nearest that can get there).
  guard: { zone: 12, leash: 40, per: 2, reach: 1.6, speed: 4.6, every: 1.0, share: 0.12, min: 14, watch: 10, patrolSpeed: 1.25 },
};
// Tim: a monster pays no XP, coins, drops or kill credit when the guards did this share of its damage or more
// (game.js onMonsterDeath, from combat.js's per-monster dmgBy).
export const GUARD_STEAL = 0.3;
// Townsfolk models: the customers and the off-duty staff (the villager carries a basket, the stocker a box).
const MODELS = [['customer_villager', 28], ['customer_adventurer', 24], ['staff_stocker', 13], ['staff_cashier', 13], ['staff_janitor', 11], ['staff_barker', 11]];
// What each wears (js/chars.js wardrobe): an outfit number, dealt out so that no two of one model and race in a place
// look the same (Tim, 2026-12-25), and the next dozen dealt never repeat a colour of clothes. They differ in height too.
export const FOLK_SIZE = [0.93, 1.07];
const CLOTHES = 12, HATS = 8, HAIRS = 6;
export const outfit = n => { const c = n % CLOTHES, round = Math.floor(n / CLOTHES); return { clothes: c, hat: (c * 5 + round) % HATS, hair: (c + round * 5) % HAIRS }; };
export const OUTFITS = CLOTHES * HATS;
const BARKS = [
  'Two for one? Two for ONE?', 'I came in for milk.', 'They moved the cereal again.', 'Is that price in gold or in tears?',
  'Paper or sack-of-bones?', 'My receipt is longer than my arm.', 'Clean-up on aisle nowhere.', 'I only browse.',
  'Ooh, a sale on regret.', 'Have you seen the queue at the bank?', 'Back in my day, mimics were chests.',
  'Mind the cart, it bites.', 'Smells like fresh bread and dread.', 'Is the Pawnbroker open?', 'I return everything.',
  'Exact change, please. Exact.', 'Lovely weather for haggling.', 'That one keeps a skeleton for a cashier.',
  'Loyalty card? I\'m loyal to nobody.', 'I\'ll just have a look round.',
];
const CHAT = ['Did you hear about the markdown?', 'No! Really?', 'Prices these days...', 'Same time tomorrow?', 'Bring your own bag.', 'Shh, here comes a hero.'];
const GUARD_BARKS = ['Move along.', 'No loitering by the gate.', 'Keep your cart on the road.', 'Stay out of trouble, shopper.', 'Gate\'s open. Mind the monsters.'];
const GUARD_FIGHT = ['Not in my aisle!', 'Halt, pest!', 'Guards! Clean-up at the gate!', 'Back to the wilds with you!'];

// js/chars.js npcRace, copied here so this file stays free of three.js (node tests): the same key gives the same race.
const NPC_RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
export function npcRace(key, home, share = 0.72) {
  const s = String(key);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
  if (home && NPC_RACES.includes(home) && (h & 0xffff) / 65536 < share) return home;
  return NPC_RACES[(h >>> 16) % NPC_RACES.length];
}

// ------------------------------------------------------------------ places
// A field zone (a capital's city or a hub's plaza) or Brindlemarket in town mode. npcs: [[x, z]] who stand about
// (quest givers, vendors): walkers keep a step off them and stop beside them.
export function placeFor({ zone, town, npcs = [] }) {
  const pad = (list) => list.map(([x, z]) => ({ x, z, r: 0.9 }));
  if (town) {
    const c = town, spots = [...npcs, ...Object.values(c.npcSpots || {}), ...c.civic.filter(cv => cv.npc).map(cv => [cv.x, cv.z])];
    const [hx, hz] = c.half;
    return { id: c.id, kind: 'trade', city: c, home: null, share: 0.4, npcs: spots, gates: c.gates.map(g => ({ id: g.id, x: g.x, z: g.z, door: g.door, out: [0, 1] })),
      free: outdoorSurface([...c.blockers, ...pad(spots)], hx, hz, { radius: FOLK.radius, boxes: c.boxes }),
      inside: (x, z, m = 6) => Math.abs(x) < hx - m && Math.abs(z) < hz - m,
      edge: () => -1 };                                        // town mode has no monsters
  }
  const city = zone.cityLayout, spots = [...npcs, ...zone.npcs.map(n => [n.x, n.z])];
  const free = outdoorSurface([...zone.blockers, ...pad(spots)], zone.half, zone.half, { radius: FOLK.radius, boxes: zone.boxes });
  if (city) {
    const R = city.r;
    return { id: city.id, kind: 'capital', city, home: city.race, share: 0.72, npcs: spots, free, wall: R,
      gates: city.gates.map(g => { const l = Math.hypot(g.x, g.z) || 1, o = [g.x / l, g.z / l]; return { id: g.id, x: g.x, z: g.z, door: g.door, out: o, outer: [o[0] * (R + 7), o[1] * (R + 7)] }; }),
      inside: (x, z, m = 6) => Math.hypot(x, z) < R - m,
      edge: (x, z) => Math.hypot(x, z) - R };                     // metres outside the wall (negative: in town)
  }
  // a hub: two guards at the plaza's edge on the side of the first road out (and in the Middling Wood two more at
  // Brindlemarket's road gate at the zone's edge)
  const ex = zone.exits[0], ea = ex ? Math.atan2(ex.z, ex.x) : 0, eo = [Math.cos(ea), Math.sin(ea)];
  const gates = [{ id: 'plaza', x: eo[0] * PLAZA_R, z: eo[1] * PLAZA_R, door: [eo[0] * (PLAZA_R - 1), eo[1] * (PLAZA_R - 1)], out: eo }];
  const brindle = zone.id === 'middling_wood';
  if (brindle) gates.push({ id: 'brindle_road', x: BRINDLE_EXIT[0], z: BRINDLE_EXIT[1], door: [BRINDLE_EXIT[0], BRINDLE_EXIT[1] - 7], out: [0, -1], outside: true });
  return { id: 'hub:' + zone.id, kind: 'hub', zoneId: zone.id, home: zone.homeRace || null, share: 0.4, npcs: spots, free, gates,
    inside: (x, z, m = 1.5) => Math.hypot(x, z) < PLAZA_R - m,
    edge: (x, z) => Math.min(Math.hypot(x, z) - PLAZA_R, brindle ? Math.hypot(x - BRINDLE_EXIT[0], z - BRINDLE_EXIT[1]) - 6 : Infinity) };
}

// ------------------------------------------------------------------ the walk graph
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Is the straight line clear (sampled every 0.5 m) and inside the place?
export function lineFree(place, ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 0.5));
  for (let k = 0; k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (!place.inside(x, z) || !place.free(x, z)) return false; }
  return true;
}
const planCache = new Map();
export function buildPlan(place) {
  if (planCache.has(place.id)) return planCache.get(place.id);
  const raw = [];        // { x, z, w, seq, street }
  const add = (x, z, w, seq, street = null) => { if (place.inside(x, z) && place.free(x, z)) raw.push({ x, z, w, seq, street }); };
  const c = place.city;
  let seq = 0;
  const crossings = [];
  if (c) {
    for (const st of c.streets) {
      const off = st.w / 2 - FOLK.kerb, w = st.kind === 'avenue' || st.kind === 'ring' ? 2 : st.kind === 'road' || st.kind === 'quay' ? 1.5 : 1;
      const sides = {};
      for (const side of [1, -1]) {
        const s = seq++; sides[side] = s;
        for (let i = 1; i < st.pts.length; i++) {
          const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
          const nx = -dz * side, nz = dx * side, n = Math.max(1, Math.round(len / FOLK.spacing));
          for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = len * k / n; add(ax + dx * t + nx * off, az + dz * t + nz * off, w, s, st.id); }
        }
      }
      crossings.push([sides[1], sides[-1], st.w + 1]);
    }
    for (const sq of c.squares) {
      if (sq.r != null) { rings(sq.x, sq.z, sq.r - 1.5, seq++); continue; }
      const s = seq++;
      for (let x = -sq.hw + 2; x <= sq.hw - 2; x += FOLK.spacing) for (let z = -sq.hd + 2; z <= sq.hd - 2; z += FOLK.spacing) add(sq.x + x, sq.z + z, 3, s);
    }
  } else rings(0, 0, PLAZA_R - 2, seq++);
  function rings(cx, cz, R, s) {
    for (let r = 5; r <= R + 0.01; r += FOLK.spacing) {
      const n = Math.max(6, Math.round(Math.PI * 2 * r / FOLK.spacing));
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + r; add(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 3, s); }
    }
  }
  // merge near duplicates (street ends meeting a square, a crossroads)
  const nodes = [], grid = new Map(), cell = FOLK.link, key = (i, j) => i * 73856093 ^ j * 19349663;
  const near = (x, z, r, fn) => { const i0 = Math.floor((x - r) / cell), i1 = Math.floor((x + r) / cell), j0 = Math.floor((z - r) / cell), j1 = Math.floor((z + r) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const k of grid.get(key(i, j)) || []) fn(k); };
  for (const p of raw) {
    let dup = false;
    near(p.x, p.z, 1.6, k => { if (!dup && dist(nodes[k], p) < 1.6) dup = true; });
    if (dup) continue;
    const id = nodes.length; nodes.push({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), w: p.w, seq: p.seq, street: p.street, look: null, door: false });
    const gk = key(Math.floor(p.x / cell), Math.floor(p.z / cell)); let a = grid.get(gk); if (!a) grid.set(gk, a = []); a.push(id);
  }
  const adj = nodes.map(() => []);
  const link = (a, b) => { if (a === b || adj[a].includes(b)) return; if (!lineFree(place, nodes[a].x, nodes[a].z, nodes[b].x, nodes[b].z)) return; adj[a].push(b); adj[b].push(a); };
  nodes.forEach((n, i) => near(n.x, n.z, FOLK.link, k => { if (k > i && dist(n, nodes[k]) <= FOLK.link) link(i, k); }));
  // cross the wide streets now and then (lanes are narrow enough to be crossed by the links above)
  for (const [s1, s2, w] of crossings) {
    const a = nodes.map((n, i) => n.seq === s1 ? i : -1).filter(i => i >= 0), b = nodes.map((n, i) => n.seq === s2 ? i : -1).filter(i => i >= 0);
    for (let k = 3; k < a.length; k += 7) {
      let best = -1, bd = w + 2;
      for (const j of b) { const d = dist(nodes[a[k]], nodes[j]); if (d < bd) { bd = d; best = j; } }
      if (best >= 0) link(a[k], best);
    }
  }
  // what is worth stopping for: a door, a stall, the fountain, an NPC
  const looks = [];
  if (c) {
    for (const p of c.plots) looks.push({ x: p.door[0], z: p.door[1], r: p.tier === 'stall' ? 4.5 : 3.6, door: true, at: [p.x, p.z] });
    for (const cv of c.civic) {
      if (cv.kind === 'fountain') looks.push({ x: cv.x, z: cv.z, r: cv.r + 4.5, at: [cv.x, cv.z] });
      else if (cv.door) looks.push({ x: cv.door[0], z: cv.door[1], r: 4, door: !!cv.w, at: [cv.x, cv.z] });
    }
  }
  for (const [x, z] of place.npcs) looks.push({ x, z, r: 3.4, at: [x, z] });
  for (const n of nodes) {
    let best = null, bd = Infinity;
    for (const l of looks) { const d = Math.hypot(l.x - n.x, l.z - n.z); if (d < l.r && d < bd) { bd = d; best = l; } }
    if (best) { n.look = best.at; n.door = !!best.door; }
  }
  // keep the biggest connected piece
  const comp = new Int32Array(nodes.length).fill(-1); let bestC = -1, bestN = 0;
  for (let i = 0, cc = 0; i < nodes.length; i++) {
    if (comp[i] >= 0) continue;
    const stack = [i]; comp[i] = cc; let n = 0;
    while (stack.length) { const v = stack.pop(); n++; for (const u of adj[v]) if (comp[u] < 0) { comp[u] = cc; stack.push(u); } }
    if (n > bestN) { bestN = n; bestC = cc; }
    cc++;
  }
  const remap = new Int32Array(nodes.length).fill(-1), keep = [];
  nodes.forEach((n, i) => { if (comp[i] === bestC) { remap[i] = keep.length; keep.push(n); } });
  const kadj = keep.map(() => []);
  nodes.forEach((n, i) => { if (remap[i] >= 0) kadj[remap[i]] = adj[i].map(u => remap[u]).filter(u => u >= 0); });
  const plan = { nodes: keep, adj: kadj, toDoor: doorward(keep, kadj), posts: guardPosts(place), patrols: patrolRoutes(place) };
  planCache.set(place.id, plan);
  return plan;
}

// the way in at night: from every node, the neighbour one step nearer a door (one search from all the doors)
function doorward(nodes, adj) {
  const to = new Int32Array(nodes.length).fill(-1), seen = new Uint8Array(nodes.length), queue = [];
  nodes.forEach((n, i) => { if (n.door) { seen[i] = 1; queue.push(i); } });
  for (let q = 0; q < queue.length; q++) for (const u of adj[queue[q]]) if (!seen[u]) { seen[u] = 1; to[u] = queue[q]; queue.push(u); }
  return to;
}

// Two at each gate, either side of the road just inside it, facing out (out: the way out of town).
export function guardPosts(place) {
  const posts = [];
  for (const g of place.gates) {
    const [ox, oz] = g.out, px = -oz, pz = ox;     // across the road
    for (const s of [1, -1]) {
      let best = null;
      search: for (const back of [5, 4, 6, 3, 1.5]) for (const lat of [3.6, 3.1, 4.2, 2.7, 4.8]) {
        const x = g.door[0] + px * lat * s - ox * back, z = g.door[1] + pz * lat * s - oz * back;
        if (place.free(x, z) && (g.outside || place.inside(x, z, 2))) { best = [x, z]; break search; }
      }
      if (best) posts.push({ x: +best[0].toFixed(2), z: +best[1].toFixed(2), face: +Math.atan2(ox, oz).toFixed(4), gate: g.id });
    }
  }
  return posts;
}
// Patrols: capitals walk the ring road (two of them) and one road out and back; Brindlemarket walks Merchant Row,
// Crook Street and round the Market Square. Each route is a list of points whose every leg is clear.
function patrolRoutes(place) {
  const c = place.city;
  if (!c) return [];
  const along = (st, side, off) => {
    const out = [];
    for (let i = 0; i < st.pts.length; i++) {
      const a = st.pts[Math.max(0, i - 1)], b = st.pts[Math.min(st.pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      out.push([st.pts[i][0] - dz / l * side * off, st.pts[i][1] + dx / l * side * off]);
    }
    return out;
  };
  const clean = pts0 => {      // every 8 m along it, dropping points that are blocked or whose leg is not clear
    const pts = [], out = [];
    for (let i = 1; i < pts0.length; i++) {
      const [ax, az] = pts0[i - 1], [bx, bz] = pts0[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 8));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    for (const p of pts) if (place.free(...p) && place.inside(...p) && (!out.length || lineFree(place, ...out[out.length - 1], ...p))) out.push(p);
    return out.length >= 2 ? out.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]) : null;
  };
  const routes = [];
  if (place.kind === 'capital') {
    const ring = c.streets.find(s => s.kind === 'ring'), road = c.streets.find(s => s.id === 'road_0');
    const r = ring && clean(along(ring, 1, 1.6));
    if (r) { routes.push({ pts: r, loop: true, start: 0 }, { pts: r, loop: true, start: Math.floor(r.length / 2) }); }
    const rd = road && clean(along(road, -1, 2));
    if (rd) routes.push({ pts: rd, loop: false, start: 0 });
  } else {
    for (const [id, side] of [['merchant_row', 1], ['crook_street', -1]]) { const st = c.streets.find(s => s.id === id); const r = st && clean(along(st, side, st.w / 2 - 1.6)); if (r) routes.push({ pts: r, loop: false, start: 0 }); }
    const sq = c.squares.find(s => s.id === 'market_square');
    if (sq) { const m = 2.2, r = clean([[sq.x - sq.hw + m, sq.z + sq.hd - m], [sq.x + sq.hw - m, sq.z + sq.hd - m], [sq.x + sq.hw - m, sq.z - sq.hd + m], [sq.x - sq.hw + m, sq.z - sq.hd + m], [sq.x - sq.hw + m, sq.z + sq.hd - m]]); if (r) routes.push({ pts: r, loop: true, start: 0 }); }
  }
  return routes;
}

// ------------------------------------------------------------------ round what is in the way
const BODY = 0.3, FINE = 0.35, DETOUR = 3.2;
// ok(x, z): may somebody be there? The nearest such spot within R, or null.
function clearSpot(ok, x, z, R = 2.4) {
  if (ok(x, z)) return [x, z];
  for (let q = 0.3; q <= R; q += 0.3) { const n = Math.max(8, Math.ceil(q * 14)); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (ok(X, Z)) return [X, Z]; } }
  return null;
}
const clearLine = (ok, ax, az, bx, bz) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15)); for (let k = 0; k <= n; k++) if (!ok(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
// From a to b (both clear) as [[x, z]...] without a itself, no further than DETOUR off to the side; null: no way.
export function wayRound(ok, [ax, az], [bx, bz]) {
  if (clearLine(ok, ax, az, bx, bz)) return [[bx, bz]];
  const x0 = Math.min(ax, bx) - DETOUR, z0 = Math.min(az, bz) - DETOUR, w = Math.ceil((Math.abs(ax - bx) + 2 * DETOUR) / FINE) + 1, h = Math.ceil((Math.abs(az - bz) + 2 * DETOUR) / FINE) + 1;
  const px = i => i % w * FINE + x0, pz = i => Math.floor(i / w) * FINE + z0, can = new Int8Array(w * h), g = new Float32Array(w * h).fill(Infinity), from = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h);
  const open = i => can[i] ? can[i] > 0 : (can[i] = ok(px(i), pz(i)) ? 1 : -1) > 0, est = i => Math.hypot(px(i) - bx, pz(i) - bz);
  const list = [];      // cells reached, by estimate: a leg is short, a plain list will do
  const ci = Math.round((ax - x0) / FINE), cj = Math.round((az - z0) / FINE);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const k = j * w + i; if (i >= 0 && j >= 0 && i < w && j < h && open(k) && clearLine(ok, ax, az, px(k), pz(k))) { g[k] = Math.hypot(px(k) - ax, pz(k) - az); list.push(k); } }
  while (list.length) {
    let b = 0, bf = Infinity; for (let q = 0; q < list.length; q++) { const f = g[list[q]] + est(list[q]); if (f < bf) { bf = f; b = q; } }
    const c = list[b]; list[b] = list[list.length - 1]; list.pop(); if (done[c]) continue; done[c] = 1;
    if (est(c) < FINE * 1.5 && clearLine(ok, px(c), pz(c), bx, bz)) {
      const back = [[bx, bz]]; for (let k = c; k >= 0; k = from[k]) back.push([px(k), pz(k)]); back.push([ax, az]); back.reverse();
      const out = []; for (let i = 0; i < back.length - 1;) { let j = back.length - 1; while (j > i + 1 && !clearLine(ok, ...back[i], ...back[j])) j--; out.push(back[j]); i = j; }      // pull the string tight
      return out;
    }
    const i = c % w, j = Math.floor(c / w);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const I = i + di, J = j + dj, k = J * w + I; if (!di && !dj || I < 0 || J < 0 || I >= w || J >= h || done[k] || !open(k)) continue;
      const v = g[c] + FINE * (di && dj ? 1.4142 : 1); if (v >= g[k] || !clearLine(ok, px(c), pz(c), px(k), pz(k))) continue; g[k] = v; from[k] = c; list.push(k);
    }
  }
  return null;
}

// ------------------------------------------------------------------ the simulation
const turnTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
export function createFolk(place, { seed = 0 } = {}) {
  const plan = buildPlan(place), N = plan.nodes.map(n => ({ ...n }));      // (a node steps aside when something stands on it)
  let A = plan.adj, toDoor = plan.toDoor;
  const r = rng(hashStr(place.id) + seed * 7919 + 1);
  const count = N.length ? FOLK[place.kind] : 0;
  const pickModel = () => { let t = r() * 100; for (const [m, w] of MODELS) if ((t -= w) <= 0) return m; return MODELS[0][0]; };
  // where people start (and call home): heavier on squares and big streets, and in Brindlemarket round the market
  const weights = N.map(n => n.w * (place.kind === 'trade' ? Math.exp(-Math.hypot(n.x, n.z) / 190) * 3 + 0.25 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const pickNode = () => { let t = r() * total; for (let i = 0; i < N.length; i++) if ((t -= weights[i]) <= 0) return i; return N.length - 1; };
  const walkers = [], guards = [], dealt = {}, first = hashStr('clothes:' + place.id);
  for (let k = 0; k < count; k++) {
    const lead = k > 0 && r() < FOLK.pairs && !walkers[k - 1].lead && !walkers[k - 1].mate ? walkers[k - 1] : null;
    const node = lead ? lead.node : pickNode(), n = N[node];
    const w = { id: 'w' + k, kind: 'folk', model: pickModel(), race: npcRace(`folk:${place.id}:${k}`, place.home, place.share), x: n.x, z: n.z, face: r() * 6.28,
      node, prev: -1, next: -1, speed: FOLK.walk[0] + r() * (FOLK.walk[1] - FOLK.walk[0]), state: 'pause', until: r() * 6, look: null,
      home: node, owl: r() < FOLK.owls, hidden: false, lead, mate: null, crumbs: [], say: null };
    const kin = w.model + '|' + w.race; w.outfit = (first + hashStr(kin) + (dealt[kin] = (dealt[kin] ?? -1) + 1)) % OUTFITS;
    w.size = FOLK_SIZE[0] + (hashStr(`size:${place.id}:${k}`) % 1000) / 999 * (FOLK_SIZE[1] - FOLK_SIZE[0]);
    if (lead) { lead.mate = w; w.owl = lead.owl; w.speed = lead.speed; w.x += 0.6; }
    walkers.push(w);
  }
  plan.posts.forEach((p, k) => guards.push({ id: 'g' + k, kind: 'guard', model: 'staff_guard', race: npcRace(`guard:${place.id}:${k}`, place.home, place.home ? 0.9 : 0.4),
    x: p.x, z: p.z, face: p.face, post: p, patrol: null, state: 'post', target: null, cd: 0, swing: 0, scan: r(), say: null, greeted: false }));
  plan.patrols.forEach((pr, k) => { const i = pr.start % pr.pts.length, [x, z] = pr.pts[i];
    guards.push({ id: 'p' + k, kind: 'guard', model: 'staff_guard', race: npcRace(`patrol:${place.id}:${k}`, place.home, place.home ? 0.9 : 0.4),
      x, z, face: 0, post: null, patrol: { ...pr, home: pr.pts, path: null, i, dir: 1, wait: 0 }, state: 'patrol', target: null, cd: 0, swing: 0, scan: r(), say: null, greeted: false }); });
  const sim = { place, plan, walkers, guards, t: 0, night: 0, barkT: 4, scanT: 0, kills: 0, strikes: 0 };

  // ---- what is in the way (see the top). things: { hit(x, z, r) } or null; who: { near(x, z, r) } or null
  let ok = null, ways = new Map();
  const spot = (x, z) => ok && clearSpot(ok, x, z) || [x, z];
  // the way from node a to node b: [[x, z]...], or null when it is shut
  function way(a, b) {
    if (!ok) return [[N[b].x, N[b].z]];
    const k = a * N.length + b; if (ways.has(k)) return ways.get(k);
    const p = [N[a].x, N[a].z], q = [N[b].x, N[b].z], w = ok(...p) && ok(...q) ? wayRound(ok, p, q) : null;
    ways.set(k, w); ways.set(b * N.length + a, w && [...w.slice(0, -1).reverse(), p]);
    return w;
  }
  function shut(a, b) {
    A[a] = A[a].filter(u => u !== b); A[b] = A[b].filter(u => u !== a);
    toDoor = doorward(N, A);
  }
  sim.avoid = ({ things = null, who = null }) => {
    const near = (x, z) => things?.hit(x, z, BODY) || who?.near(x, z, BODY).length > 0;
    ok = (x, z) => place.inside(x, z) && place.free(x, z) && !near(x, z); ways = new Map();
    A = plan.adj.map(l => [...l]); toDoor = plan.toDoor;
    plan.nodes.forEach((n, i) => { [N[i].x, N[i].z] = spot(n.x, n.z); });
    for (const w of walkers) { [w.x, w.z] = spot(w.x, w.z); w.crumbs.length = 0; if (w.state === 'walk' && !w.lead) w.path = wayRound(ok, [w.x, w.z], [N[w.next].x, N[w.next].z]) || [[N[w.next].x, N[w.next].z]]; }
    for (const g of guards) if (g.patrol) { g.patrol.pts = g.patrol.home.map(p => spot(...p)); g.patrol.path = null; if (g.state === 'patrol') [g.x, g.z] = spot(g.x, g.z); }
  };
  sim.way = way;
  sim.route = (p, q) => ok ? wayRound(ok, spot(...p), spot(...q)) : [q];

  // on to the next node, by a way that is open
  function setOff(w) {
    w.state = 'walk';
    for (let k = 0; k < 9; k++) {
      w.next = chooseNext(w); w.path = w.next === w.node ? [[N[w.node].x, N[w.node].z]] : way(w.node, w.next)?.slice();
      if (w.path) { w.prev = w.node; return; }
      shut(w.node, w.next);
    }
    w.prev = -1; w.next = w.node; w.path = [[N[w.node].x, N[w.node].z]];
  }
  // the next node: not straight back unless it is a dead end; drift home when far; at night look for a door
  function chooseNext(w) {
    const nb = A[w.node];
    if (!nb.length) return w.node;
    let opts = nb.length > 1 ? nb.filter(u => u !== w.prev) : nb;
    const goingIn = sim.night > FOLK.nightOn && !w.owl;
    if (goingIn) { const d = opts.filter(u => N[u].door); if (d.length) return d[Math.floor(r() * d.length)]; if (toDoor[w.node] >= 0) return toDoor[w.node]; }
    const h = N[w.home];
    if (Math.hypot(N[w.node].x - h.x, N[w.node].z - h.z) > FOLK.roam && r() < 0.7) return opts.reduce((a, b) => dist(N[a], h) < dist(N[b], h) ? a : b);
    // keep going roughly straight more often than not
    if (w.prev >= 0 && opts.length > 1 && r() < 0.55) {
      const p = N[w.prev], c = N[w.node], hx = c.x - p.x, hz = c.z - p.z;
      return opts.reduce((a, b) => ((N[a].x - c.x) * hx + (N[a].z - c.z) * hz) / (dist(N[a], c) || 1) >= ((N[b].x - c.x) * hx + (N[b].z - c.z) * hz) / (dist(N[b], c) || 1) ? a : b);
    }
    return opts[Math.floor(r() * opts.length)];
  }
  function arrive(w) {
    const n = N[w.node], goingIn = sim.night > FOLK.nightOn && !w.owl;
    if (goingIn && n.door) { w.hidden = true; w.state = 'gone'; w.until = sim.t + 8 + r() * 30; if (w.mate) { w.mate.hidden = true; w.mate.state = 'gone'; } return; }
    if (goingIn) return setOff(w);
    if (n.look && r() < (n.door ? 0.22 : 0.45)) { w.state = 'pause'; w.look = n.look; w.until = sim.t + 2.5 + r() * 6; return; }
    if (w.mate && r() < 0.07) { w.state = 'chat'; w.look = null; w.until = sim.t + 4 + r() * 6; return; }
    if (!w.mate && r() < 0.03) { w.state = 'pause'; w.look = null; w.until = sim.t + 1.5 + r() * 3; return; }
    setOff(w);
  }
  function stepWalker(w, dt) {
    if (w.lead) return stepFollower(w, dt);
    if (w.state === 'gone') {
      if (sim.night < FOLK.nightOff && sim.t > w.until) { w.hidden = false; w.state = 'pause'; w.until = sim.t + 1; if (w.mate) { w.mate.hidden = false; w.mate.state = 'walk'; w.mate.x = w.x; w.mate.z = w.z; w.mate.crumbs.length = 0; } }
      return;
    }
    if (w.state === 'pause' || w.state === 'chat') {
      if (w.look) w.face = turnTo(w.x, w.z, ...w.look);
      else if (w.state === 'chat' && w.mate) w.face = turnTo(w.x, w.z, w.mate.x, w.mate.z);
      if (sim.t >= w.until) { w.look = null; setOff(w); }
      return;
    }
    const [nx, nz] = w.path[0], dx = nx - w.x, dz = nz - w.z, d = Math.hypot(dx, dz), s = w.speed * dt;
    if (d <= s) { w.x = nx; w.z = nz; w.path.shift(); if (!w.path.length) { w.node = w.next; arrive(w); } }
    else { w.x += dx / d * s; w.z += dz / d * s; w.face = Math.atan2(dx, dz); }
    if ((w.crumbT = (w.crumbT || 0) - dt) <= 0 && w.mate) { w.crumbT = 0.2; w.crumbs.push(w.x, w.z); if (w.crumbs.length > 24) w.crumbs.splice(0, 2); }
  }
  // a pair: the second walks the first's footsteps a pace behind, and faces them to chat
  function stepFollower(w, dt) {
    const L = w.lead;
    if (L.hidden) { w.hidden = true; return; }
    w.hidden = false;
    if (L.state === 'chat') { w.face = turnTo(w.x, w.z, L.x, L.z); return; }
    if (L.state === 'pause' && L.look) { w.face = turnTo(w.x, w.z, ...L.look); return; }
    const c = L.crumbs;
    let tx = null, tz = null;
    for (let i = c.length - 2; i >= 0; i -= 2) if (Math.hypot(c[i] - L.x, c[i + 1] - L.z) >= 1.2) { tx = c[i]; tz = c[i + 1]; break; }
    if (tx == null) return;
    const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const s = Math.min(d, (w.speed * (d > 2 ? 1.3 : 1)) * dt);
    w.x += dx / d * s; w.z += dz / d * s; w.face = Math.atan2(dx, dz);
  }

  // ---- guards
  // Every few tenths of a second (assign) each monster within FOLK.guard.zone of the town's edge gets up to `per` guards,
  // the nearest free ones that can get there: past a capital's wall only the gate guards go (out through a gate and
  // round the outside of the wall), the patrols deal with anything that got inside. They chase it no further than
  // `leash` past the edge, kill it and walk back to their posts and rounds.
  const G = FOLK.guard, wall = place.wall || 0;
  const anchor = g => g.post ? [g.post.x, g.post.z] : g.patrol.pts[g.patrol.i];
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const segOrigin = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / l)); return Math.hypot(ax + dx * t, az + dz * t); };
  // The next point on the way to (tx, tz): through a gate when the wall is between, round the outside of the wall
  // when it is in the way, else straight. No path finding: a capital is a ring with four gaps.
  function via(g, tx, tz) {
    if (!wall) return [tx, tz];
    const rg = Math.hypot(g.x, g.z), gin = rg < wall - 1.5, tin = Math.hypot(tx, tz) < wall - 1.5;
    if (gin !== tin) {
      if (!g.gate) {
        let best = null, bc = Infinity;
        for (const q of place.gates) { const c = Math.hypot(g.x - q.door[0], g.z - q.door[1]) + Math.hypot(q.outer[0] - tx, q.outer[1] - tz); if (c < bc) { bc = c; best = q; } }
        g.gate = best;
      }
      // on the gate's line (within 2.5 m of it, between the door and the outer point): carry on along it
      const [dx, dz] = g.gate.door, [ox, oz] = g.gate.outer, [ux, uz] = g.gate.out;
      const onLine = Math.abs(g.x * uz - g.z * ux) < 2.5 && rg > wall - 10 && rg < wall + 8;
      if (gin) return onLine ? [ox, oz] : [dx, dz];
      if (onLine) return [dx, dz];
      tx = ox; tz = oz;
    } else g.gate = null;
    if (gin || segOrigin(g.x, g.z, tx, tz) > wall + 2.5) return [tx, tz];
    // outside, with the wall in the way: walk round it a few metres out
    const rr = wall + 8, a = Math.atan2(g.z, g.x), da = wrapA(Math.atan2(tz, tx) - a), st = Math.sign(da) * Math.min(Math.abs(da), 9 / rr);
    return [Math.cos(a + st) * rr, Math.sin(a + st) * rr];
  }
  function moveGuard(g, tx, tz, speed, dt, canStand) {
    const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return d;
    const s = Math.min(d, speed * dt), mx = dx / d * s, mz = dz / d * s;
    g.face = Math.atan2(dx, dz);
    if (!canStand || canStand(g.x + mx, g.z + mz)) { g.x += mx; g.z += mz; g.stuck = 0; }
    else if (canStand(g.x + mx, g.z)) g.x += mx;
    else if (canStand(g.x, g.z + mz)) g.z += mz;
    else g.stuck = (g.stuck || 0) + dt;
    return d - s;
  }
  const hostile = (e, hero) => e.alive && e.kind === 'monster' && !e.evading && !e.ai && !e.grubb && !e.isPet && !e.def?.livestock && !(hero && e.team === hero.team);
  // which guards may go after a monster here: past a capital's wall only the gate guards
  const canGo = (g, m) => !(wall && !g.post && place.edge(m.x, m.z) > -2);
  function assign(ctx) {
    const { hero, ents } = ctx;
    for (const g of guards) if (g.target != null) {
      const t = ents.find(e => e.id === g.target);
      if (!t || !hostile(t, hero) || place.edge(t.x, t.z) > G.leash || place.edge(g.x, g.z) > G.leash) { g.target = null; if (g.state === 'fight') g.state = 'return'; }
    }
    for (const m of ents) {
      if (!hostile(m, hero) || place.edge(m.x, m.z) >= G.zone) continue;
      let n = 0; for (const g of guards) if (g.target === m.id) n++;
      if (n >= G.per) continue;
      const free = guards.filter(g => g.target == null && canGo(g, m)).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z));
      for (const g of free) {
        if (n >= G.per) break;
        g.target = m.id; g.state = 'fight'; g.stuck = 0; n++;
        if (r() < 0.6) g.say = { text: GUARD_FIGHT[Math.floor(r() * GUARD_FIGHT.length)], until: sim.t + 2.5 };
      }
    }
  }
  function stepGuard(g, dt, ctx) {
    g.swing = Math.max(0, g.swing - dt * 2.5);
    const hero = ctx.hero, ents = ctx.ents, strike = ctx.strike;
    const tgt = g.target != null && ents && strike ? ents.find(e => e.id === g.target) : null;
    if (tgt && tgt.alive) {
      g.state = 'fight';
      const reach = G.reach + (tgt.radius || 0.5), d = Math.hypot(tgt.x - g.x, tgt.z - g.z);
      if (d > reach) moveGuard(g, ...via(g, tgt.x, tgt.z), G.speed, dt, ctx.canStand);
      else g.face = turnTo(g.x, g.z, tgt.x, tgt.z);
      if ((g.cd -= dt) <= 0 && d <= reach + 0.4) {
        g.cd = G.every; g.swing = 1; sim.strikes++;
        const dmg = Math.max(G.min, (tgt.maxHp || 100) * G.share);
        if (strike(tgt, dmg, g) && !tgt.alive) { sim.kills++; g.target = null; }
      }
      if ((g.stuck || 0) > 3) { g.target = null; g.state = 'return'; }       // wedged: let it go
      return;
    }
    if (g.target != null) { g.target = null; if (g.state === 'fight') g.state = 'return'; }
    if (g.state === 'fight' || g.state === 'return') {
      const [ax, az] = anchor(g);
      const [wx, wz] = via(g, ax, az);
      moveGuard(g, wx, wz, G.speed * 0.6, dt, ctx.canStand);
      if (Math.hypot(g.x - ax, g.z - az) < 0.1 || (g.stuck || 0) > 4) { g.x = ax; g.z = az; g.stuck = 0; g.gate = null; g.state = g.post ? 'post' : 'patrol'; if (g.patrol) g.patrol.path = null; }
      return;
    }
    if (g.post) {
      const p = g.post, hd = hero ? Math.hypot(hero.x - g.x, hero.z - g.z) : Infinity;
      g.face = hd < G.watch ? turnTo(g.x, g.z, hero.x, hero.z) : p.face;
      if (hd < 5 && !g.greeted && r() < 0.5) g.say = { text: GUARD_BARKS[Math.floor(r() * GUARD_BARKS.length)], until: sim.t + 3 };
      if (hd < 5) g.greeted = true; else if (hd > 20) g.greeted = false;
      return;
    }
    const P = g.patrol;
    if (P.wait > 0) { P.wait -= dt; return; }
    if (!P.path?.length) P.path = (ok && wayRound(ok, spot(g.x, g.z), P.pts[P.i])) || [P.pts[P.i]];
    if (moveGuard(g, ...P.path[0], G.patrolSpeed, dt, null) < 0.05 && (P.path.shift(), !P.path.length)) {
      let ni = P.i + P.dir;
      if (ni >= P.pts.length || ni < 0) { if (P.loop) ni = (ni + P.pts.length) % P.pts.length; else { P.dir = -P.dir; ni = P.i + P.dir; P.wait = 3; } }
      P.i = ni;
    }
    if (hero && Math.hypot(hero.x - g.x, hero.z - g.z) < 3.5) g.face = turnTo(g.x, g.z, hero.x, hero.z);
  }

  // ctx: { hero, ents, strike(monster, damage, guard) -> dealt, canStand }. strike null: no fighting (PvP, town).
  sim.step = (dt, ctx = {}) => {
    sim.t += dt;
    for (const w of walkers) stepWalker(w, dt);
    if (ctx.strike && ctx.ents && (sim.scanT -= dt) <= 0) { sim.scanT = 0.3; assign(ctx); }
    for (const g of guards) stepGuard(g, dt, ctx);
    // now and then someone near the hero says something
    for (const x of walkers) if (x.say && x.say.until < sim.t) x.say = null;
    for (const g of guards) if (g.say && g.say.until < sim.t) g.say = null;
    if (ctx.hero && (sim.barkT -= dt) <= 0) {
      sim.barkT = FOLK.barkEvery[0] + r() * (FOLK.barkEvery[1] - FOLK.barkEvery[0]);
      const h = ctx.hero, near = walkers.filter(w => !w.hidden && !w.say && Math.hypot(w.x - h.x, w.z - h.z) < FOLK.barkR);
      if (near.length) {
        const w = near[Math.floor(r() * near.length)];
        const chatting = w.state === 'chat' || w.lead?.state === 'chat';
        w.say = { text: (chatting ? CHAT : BARKS)[Math.floor(r() * (chatting ? CHAT : BARKS).length)], until: sim.t + FOLK.barkFor };
      }
    }
  };
  sim.all = () => [...walkers, ...guards];
  return sim;
}

// The place a game mode stands in, or null (dungeons, shops, duels). townNpcs: [[x, z]] who stand in Brindlemarket.
export function placeOfGame(mode, zone, townCity, townNpcs = []) {
  if (mode === 'town' && townCity) return placeFor({ town: townCity, npcs: townNpcs });
  if (mode === 'field' && zone) return placeFor({ zone });
  return null;
}
