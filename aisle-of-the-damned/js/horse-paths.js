// Aisle of the Damned: horse paths, the rules (docs/ROADS.md HORSES). No DOM, no three: the game (js/travel.js), the
// window and map (js/ui-travel.js), the tools and the tests all read them here, and the server's copy
// (supabase/migrations/20261225190000_aotd_horses.sql) is checked against them.
//
// A place is 'town' (Brindlemarket) or a zone's id (its town: a race capital, a hub, or the Middling Wood's green).
// Every place has a stable with a stablehand. The five capitals and Brindlemarket are on everybody's list from the
// start; any other place is found by walking into it, once, for good. From any stable you ride to any place on the list.
import * as W from './world.js';
import { PLAZA_R } from './scale.js';

export const PLACES = ['town', ...W.ZONES.map(z => z.id)];
export const HOME_TOWNS = W.CITIES.filter(c => c.race).map(c => c.zone);
export const FREE = new Set(['town', ...HOME_TOWNS]);           // known to all, and free to ride to: nobody is ever stranded
export const RIDE = { perZone: 10, most: 45, speed: 11.5, reach: 5, near: 14, found: PLAZA_R + 4 };
export const RECALL = { cast: 6, cooldown: 600, drift: 0.6 };

// ---- the stable, seen from its own middle: the open front toward +z (js/horse-stable.js draws it)
export const FOOT = { w: 3.9, back: 2.6, front: 3.6 };          // the ground it needs: half its width, and how far back and front
export const HAND = [-1.7, 2.3];                                // the stablehand
export const HORSE_AT = [1.55, 2.0];                            // the saddled horse at the rail
export const OUT = [0.4, 5.2];                                  // where a ride starts and ends
export const toWorld = ([x, z, rot], u, v) => { const s = Math.sin(rot), c = Math.cos(rot); return [+(x + u * c + v * s).toFixed(3), +(z - u * s + v * c).toFixed(3)]; };
export const arriveAt = site => toWorld(site, ...OUT);
export const handAt = site => toWorld(site, ...HAND);

// ---- the road network: world.js CONNECTIONS, plus Brindlemarket off the Middling Wood
export function neighbors(id) {
  if (id === 'town') return ['middling_wood'];
  const out = (W.ZONE[id]?.neighbors || []).map(n => n.zone);
  if (id === 'middling_wood') out.push('town');
  return out;
}
// the places a ride goes through, both ends included; null: no road
export function route(from, to) {
  if (!PLACES.includes(from) || !PLACES.includes(to)) return null;
  const via = new Map([[from, null]]); let ring = [from];
  while (ring.length && !via.has(to)) { const next = []; for (const a of ring) for (const b of neighbors(a)) if (!via.has(b)) { via.set(b, a); next.push(b); } ring = next; }
  if (!via.has(to)) return null;
  const out = []; for (let p = to; p; p = via.get(p)) out.unshift(p);
  return out;
}
export const hops = (from, to) => { const r = route(from, to); return r ? r.length - 1 : Infinity; };
// a gold or two a road at level 1, nine a road at 25; the home towns and Brindlemarket cost nothing
export const fare = (roads, level, to) => (FREE.has(to) || !(roads > 0) || !isFinite(roads) ? 0 : roads * (1 + Math.ceil(Math.max(1, level) / 3)));

const cityOf = id => (id === 'middling_wood' ? null : W.CITIES.find(c => c.zone === id && c.race)?.name || null);
export const placeName = id => (id === 'town' ? 'Brindlemarket' : cityOf(id) || W.ZONE[id]?.hub || W.ZONE[id]?.name || id);
export const placeIn = id => (id === 'town' ? 'the grand market' : W.ZONE[id]?.name || '');
export const levelsOf = id => (id === 'town' ? null : W.ZONE[id]?.levels || null);
export const fits = (id, level) => { const l = levelsOf(id); return !!l && level >= l[0] && level <= l[1]; };

/**
 * The list a stablehand reads from. known: the places found (the free ones are added); from: where you stand (null: nowhere
 * near a stable). Rows: { to, name, zone, levels, known, roads, fare, right, toward }.
 * right: made for your level. When no such place is known yet, the known one with the fewest roads to one is marked
 * instead: toward = that zone's id and how many roads are left to walk.
 */
export function board(known, from, level) {
  const has = new Set([...FREE, ...(known || [])]);
  const rows = PLACES.map(to => { const roads = from ? hops(from, to) : null; return { to, name: placeName(to), zone: placeIn(to), levels: levelsOf(to), known: has.has(to), roads, fare: from ? fare(roads, level, to) : 0, right: fits(to, level), toward: null }; });
  if (!rows.some(r => r.right && r.known)) {
    let best = null;
    for (const t of rows) if (t.right) for (const r of rows) if (r.known) { const n = hops(r.to, t.to), far = from ? r.roads : 0; if (!best || n < best.n || (n === best.n && far < best.far)) best = { n, far, r, t }; }
    if (best) best.r.toward = { zone: best.t.to, name: placeIn(best.t.to), roads: best.n };
  }
  return rows;
}
/** The place somebody at x, z of a map has walked into: its green or plaza, or the stable. site: [x, z, turn]. */
export function placeAt(map, x, z, site) {
  if (!PLACES.includes(map)) return null;
  if (map === 'town' || Math.hypot(x, z) <= RIDE.found) return map;
  const h = site && handAt(site); return h && Math.hypot(x - h[0], z - h[1]) <= RIDE.near ? map : null;
}
/** Seconds a ride through n places takes: the whole of it, and each of them. */
export const rideTime = n => { const each = Math.min(RIDE.perZone, RIDE.most / Math.max(1, n)); return { each, all: each * n }; };

// ---- a line to ride along
export const lengthOf = pts => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
/** The point d metres along pts and which way it runs there, looked a little ahead so corners are ridden round. */
export function along(pts, d, out = {}) {
  let i = 1, left = Math.max(0, d);
  for (; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (left <= l || i === pts.length - 1) { const t = l ? Math.min(1, left / l) : 0; out.x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t; out.z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; return out; } left -= l; }
  out.x = pts[0][0]; out.z = pts[0][1]; return out;
}
/** The first `m` metres of a line (from the end when back). */
export function cut(pts, m, back = false) {
  const p = back ? [...pts].reverse() : pts, out = [p[0]]; let left = m;
  for (let i = 1; i < p.length && left > 0; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (l > left) { const e = along([p[i - 1], p[i]], left); out.push([e.x, e.z]); break; } out.push(p[i]); left -= l; }
  return back ? out.reverse() : out;
}
