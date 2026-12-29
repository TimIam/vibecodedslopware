// Aisle of the Damned: agents, the computer-run players of an agent server. This file is who they are and where each of
// them is at any moment; js/agents-play.js is what they do near you, js/agent-talk.js what they say.
//
// An agent server always holds COUNT characters: the people who are on it, and agents in the seats left over (the highest
// numbers leave first as people join). The server stores nothing about them. Who agent 17 of server 3 is, and where it is at
// a given second, is drawn from (server, agent, time) alone, so every client works out the same crowd by itself, and one
// that is out of sight costs a few lookups.
// The level here is the one they start at: what they earned beside you is kept with your character (js/growth.js).
//
//   createCast(serverId)                         -> [{ i, id, name, cls, race, level, pk, chatty }] x COUNT
//   turnOf(a, t)                                 -> { n, start, end }: the stretch of time a spends in one place (seconds)
//   placeOf(a, n, humanZones)                    -> { zone: 'town' | zone id, part: 'streets' | 'roads' }
//   planStreets(plan, seed, secs)                -> a timeline over a town's walk graph (js/townsfolk.js buildPlan)
//   planRoads(zone, a, seed, secs)               -> a timeline along a zone's roads, stopping to hunt at camps of its level
//   at(timeline, t)                              -> { x, z, face, moving, act, hunt }, t in seconds from its start
//
// Pure: no DOM, no three, no clock of its own.
import { rng, hashStr } from './rng.js';
import { ZONES, ZONE } from './world.js';
import { CLASSES } from './classes.js';
import { RACES } from './data.js';
import { PLAZA_R } from './scale.js';

export const COUNT = 128;
export const TURN = 840;                       // seconds in one place before an agent goes somewhere else
export const RULES = { town: 0.24, streets: 0.28, near: 0.7, run: 5.4, lane: 1.1 };      // near: how often one who could be where people are, is
export const LEVELS = [[1, 5, 34], [6, 10, 28], [11, 15, 22], [16, 20, 18], [21, 23, 10], [24, 25, 16]];       // how many of the 128 are in each band
export const isAgent = id => typeof id === 'string' && id.startsWith('agent:');

const NAMES = ('Dorrit,Kelmo,Vashti,Bramwell,Oona,Tuck,Sable,Perrin,Yolande,Grubwick,Marrow,Fennick,Lunette,Cobb,Isolde,Rusk,Wendeline,Hark,Tamsin,Oslo,Bettany,Quill,Jorvik,Merriweth,Pim,Sorrel,Dunstan,Araminta,'
  + 'Clove,Hester,Bodkin,Nettle,Ivo,Cassia,Thrupp,Lark,Mungo,Odette,Fitch,Rowena,Caspian,Bix,Elspeth,Garrick,Juniper,Zeb,Philippa,Orrin,Maudlin,Teasel,Ruskin,Halloran,Vesper,Dibble,Corvin,Saffron,'
  + 'Wulfric,Tansy,Ignatz,Belladonna,Crispin,Mavis,Torvald,Hyacinth,Snick,Leopold,Bryony,Ambrose,Gwendol,Pock,Severin,Marigold,Tobiah,Winifred,Kestrel,Barnaby,Zelda,Hodge,Celandine,Rafferty,Peony,Egbert,'
  + 'Lucinda,Thane,Bramble,Cedric,Ottoline,Finch,Desmond,Willa,Gorm,Clementine,Piper,Balthazar,Myrtle,Stoat,Evander,Rosalind,Klaxon,Dahlia,Hobart,Mirabel,Tolliver,Agnes,Rook,Seraphine,Gideon,Petra,Nib,Lavinia,'
  + 'Magnus,Poppy,Sigrid,Alaric,Beatrix,Wick,Cordelia,Thistle,Roderick,Hazel,Edmund,Freya,Jasper,Ursula,Linus,Edith,Boswell,Minerva,Ezra,Imogen,Casper,Delphine,Phineas,Ingrid').split(',');

const pickFrom = (r, l) => l[Math.floor(r() * l.length)];
export const seedOf = (...parts) => hashStr(parts.join('|'));
function shuffled(l, r) { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

export function createCast(serverId) {
  const r = rng(seedOf('cast', serverId)), names = shuffled(NAMES, r), classes = Object.keys(CLASSES), races = Object.keys(RACES);
  const levels = shuffled(LEVELS.flatMap(([lo, hi, n]) => Array.from({ length: n }, (_, k) => lo + k % (hi - lo + 1))), r);
  const jobs = shuffled(Array.from({ length: COUNT }, (_, i) => classes[i % classes.length]), r);
  return Array.from({ length: COUNT }, (_, i) => ({ i, id: `agent:${serverId}:${i}`, name: names[i], cls: jobs[i], race: pickFrom(r, races), level: levels[i],
    pk: r() < 0.3, chatty: 0.35 + r() * 0.65, shift: Math.floor(r() * TURN), lane: (r() * 2 - 1) * RULES.lane }));
}
/** What it is like: 'lively', 'friendly', 'shy' or 'grumpy'. Its own for good, whoever asks. */
export function temperOf(a) { const u = rng(seedOf('temper', a.id))(); return u < 0.3 ? 'lively' : u < 0.65 ? 'friendly' : u < 0.83 ? 'shy' : 'grumpy'; }
/** How many of the cast are on, with this many people here. */
export const seats = humans => Math.max(0, COUNT - Math.max(1, humans | 0));

export function turnOf(a, t) { const n = Math.floor((t + a.shift) / TURN), start = n * TURN - a.shift; return { n, start, end: start + TURN }; }

const fits = new Map();
export function zonesFor(level) { if (!fits.has(level)) fits.set(level, ZONES.filter(z => z.levels[0] <= level && level <= z.levels[1]).map(z => z.id)); return fits.get(level); }
// People are where the action is: of the agents whose level suits a zone somebody is in, most are in it too.
export function placeOf(a, n, humanZones = []) {
  const r = rng(seedOf('place', a.id, n)), u = r(), v = r(), w = r(), k = r();
  if (u < RULES.town) return { zone: 'town', part: 'streets' };
  const all = zonesFor(a.level), here = all.filter(z => humanZones.includes(z)), l = here.length && v < RULES.near ? here : all;
  return { zone: l[Math.floor(k * l.length)], part: w < RULES.streets ? 'streets' : 'roads' };
}

// ------------------------------------------------------------------ timelines: [{ t0, t1, act, pts, cum } | { t0, t1, act, x, z, face, hunt }]
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function walk(line, pts) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(pts[i], pts[i - 1]));
  const t0 = line.at(-1)?.t1 || 0; if (cum.at(-1) < 0.5) return;
  line.push({ t0, t1: t0 + cum.at(-1) / RULES.run, act: 'walk', pts, cum });
}
function stay(line, secs, [x, z], act, more = {}) { const t0 = line.at(-1)?.t1 || 0; line.push({ t0, t1: t0 + secs, act, x, z, face: 0, ...more }); }

// A town: from one spot on the pavements to another by the shortest way, and a while at each.
export function planStreets(plan, seed, secs = TURN) {
  const { nodes: N, adj: A } = plan, r = rng(seed), line = []; if (!N.length) return null;
  const weigh = () => { let best = 0, bw = -1; for (let k = 0; k < 5; k++) { const i = Math.floor(r() * N.length), w = (N[i].w || 1) * (0.4 + r()); if (w > bw) { bw = w; best = i; } } return best; };      // squares and big streets first
  let from = weigh(); stay(line, 4 + r() * 25, [N[from].x, N[from].z], 'stand', { face: r() * 6.28 });
  while (line.at(-1).t1 < secs) {
    const to = weigh(), way = route(A, from, to, 260); if (!way) { from = weigh(); continue; }
    walk(line, way.map(i => [N[i].x, N[i].z])); from = to;
    const { x, z, look } = N[to]; stay(line, 6 + r() * r() * 70, [x, z], 'stand', { face: look ? Math.atan2(look[0] - x, look[1] - z) : r() * 6.28 });      // (look: the point it looks at)
  }
  return line;
}
function route(A, from, to, cap) {
  if (from === to) return null;
  const prev = new Map([[from, -1]]), q = [from];
  for (let i = 0; i < q.length && i < 6000; i++) {
    if (q[i] === to) { const way = []; for (let v = to; v !== -1; v = prev.get(v)) way.push(v); return way.length <= cap ? way.reverse() : null; }
    for (const u of A[q[i]]) if (!prev.has(u)) { prev.set(u, q[i]); q.push(u); }
  }
  return null;
}

// ---- the roads of a zone. Each starts at the middle or somewhere on another road: ways() follows them back, and lists the camps beside them.
const wayCache = new Map();
export function ways(zone) {
  if (wayCache.has(zone.id)) return wayCache.get(zone.id);
  const roads = zone.roads.filter(r => r.kind !== 'ferry' && r.pts.length > 8), root = zone.cityLayout ? zone.cityLayout.r : PLAZA_R, half = zone.half - 14;
  const back = (r, k = 0) => {
    const s = r.pts[0]; if (Math.hypot(...s) < root + 45 || k > 4) return r.pts;
    let best = null, bd = 12, bi = 0;
    for (const o of roads) if (o !== r) o.pts.forEach((p, i) => { const d = len(p, s); if (d < bd) { bd = d; best = o; bi = i; } });
    return best ? [...back(best, k + 1).slice(0, bi + 1), ...r.pts] : r.pts;
  };
  const list = roads.map(r => {
    const pts = back(r).filter(p => Math.hypot(...p) > root + 5 && Math.abs(p[0]) < half && Math.abs(p[1]) < half); if (pts.length < 12) return null;
    const spots = [];
    for (const c of zone.camps) {
      if (c.champion || c.elite || c.herd || c.water || !c.members.length) continue;
      let bd = 24, bi = -1; for (let i = 0; i < pts.length; i++) { const d = len(pts[i], [c.x, c.z]); if (d < bd) { bd = d; bi = i; } }
      if (bi < 0 || bd < 5) continue;
      if (zone.twoRocks && len(zone.twoRocks.center, [c.x, c.z]) < 70) continue;
      const lv = Math.max(...c.members.map(m => m.level)), p = pts[bi], k = Math.max(0, bd - 5) / bd;
      spots.push({ i: bi, level: lv, mon: c.members[0].def, x: p[0] + (c.x - p[0]) * k, z: p[1] + (c.z - p[1]) * k });
    }
    return { to: r.to || r.id || null, pts, spots: spots.sort((a, b) => a.i - b.i) };
  }).filter(Boolean);
  if (wayCache.size > 8) wayCache.delete(wayCache.keys().next().value);
  wayCache.set(zone.id, list); return list;
}

// A stretch in the fields: out along a road, a few camps of its own level on the way, and back.
export function planRoads(zone, a, seed, secs = TURN) {
  const r = rng(seed), all = ways(zone); if (!all.length) return null;
  const fit = w => w.spots.filter(s => s.level <= a.level + 1 && s.level >= a.level - 5), good = all.filter(w => fit(w).length > 1), w = pickFrom(r, good.length ? good : all);
  const P = w.pts, side = (p, q) => { const d = len(p, q) || 1; return [p[0] - (q[1] - p[1]) / d * a.lane, p[1] + (q[0] - p[0]) / d * a.lane]; };
  const along = (i, j) => { const out = [], s = i <= j ? 1 : -1; for (let k = i; k !== j + s; k += s) out.push(side(P[k], P[Math.max(0, Math.min(P.length - 1, k + 1))])); return out; };
  // two to four stops that lie together, so it is out hunting more than it is running
  const S = fit(w), stops = []; if (S.length) { const mid = Math.floor(r() * S.length), n = 2 + Math.floor(r() * 3); for (let k = 0; k < 12 && stops.length < n; k++) { const s = S[Math.max(0, Math.min(S.length - 1, mid + Math.floor((r() - 0.5) * 24)))]; if (!stops.some(o => len([o.x, o.z], [s.x, s.z]) < 14)) stops.push(s); } stops.sort((p, q) => p.i - q.i); }
  const line = []; let i = Math.max(0, Math.min(P.length - 1, (stops[0]?.i ?? Math.floor(r() * P.length)) - 8 - Math.floor(r() * 30)));
  if (!stops.length) {
    stay(line, 2, P[i], 'stand');
    while (line.at(-1).t1 < secs) { const j = Math.floor(r() * P.length); if (Math.abs(j - i) < 10) { stay(line, 3, P[i], 'stand', { face: r() * 6.28 }); continue; } walk(line, along(i, j)); i = j; stay(line, 5 + r() * 15, P[i], 'stand', { face: r() * 6.28 }); }
    return line;
  }
  let k = 0, dir = 1;
  while ((line.at(-1)?.t1 || 0) < secs) {
    const s = stops[k]; if (i !== s.i) walk(line, along(i, s.i)); i = s.i;
    walk(line, [side(P[i], P[Math.min(P.length - 1, i + 1)]), [s.x, s.z]]);
    stay(line, 60 + r() * 90, [s.x, s.z], 'hunt', { hunt: s, seed: Math.floor(r() * 1e9) });
    walk(line, [[s.x, s.z], side(P[i], P[Math.min(P.length - 1, i + 1)])]);
    if (stops.length > 1) { if (k + dir < 0 || k + dir >= stops.length) dir = -dir; k += dir; }
  }
  return line;
}

const step = (seed, k) => { const h = hashStr(seed + ':' + k), a = (h % 6283) / 1000, d = 1.5 + (h >>> 13) % 50 / 10; return [Math.cos(a) * d, Math.sin(a) * d]; };
export function at(line, t) {
  if (!line?.length) return null;
  let lo = 0, hi = line.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (line[m].t1 <= t) lo = m + 1; else hi = m; }
  const s = line[lo], u = Math.max(0, Math.min(t, s.t1) - s.t0);
  if (s.act === 'walk') {
    const d = Math.min(s.cum.at(-1), u * RULES.run); let a = 0, b = s.cum.length - 1; while (a < b) { const m = (a + b) >> 1; if (s.cum[m + 1] <= d) a = m + 1; else b = m; } a = Math.min(a, s.pts.length - 2);
    const p = s.pts[a], q = s.pts[a + 1], k = (d - s.cum[a]) / (s.cum[a + 1] - s.cum[a] || 1);
    return { x: p[0] + (q[0] - p[0]) * k, z: p[1] + (q[1] - p[1]) * k, face: Math.atan2(q[0] - p[0], q[1] - p[1]), moving: t < s.t1, act: 'walk', hunt: null };
  }
  if (s.act === 'hunt') {      // from one spot to the next, every seven seconds
    const n = Math.floor(u / 7), p = n ? step(s.seed, n - 1) : [0, 0], q = step(s.seed, n), d = len(p, q), k = Math.min(1, (u - n * 7) * 4 / (d || 1));
    return { x: s.x + p[0] + (q[0] - p[0]) * k, z: s.z + p[1] + (q[1] - p[1]) * k, face: Math.atan2(q[0] - p[0], q[1] - p[1]), moving: k < 1, act: 'hunt', hunt: s.hunt };
  }
  return { x: s.x, z: s.z, face: s.face, moving: false, act: 'stand', hunt: null };
}
/** Which zone somebody is in, in words the game's lists use. */
export const zoneKnown = id => id === 'town' || !!ZONE[id];
