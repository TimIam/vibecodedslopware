// Aisle of the Damned: the way a group member leads you (js/group-plan.js), round the enemies beside it. The way itself is the
// one any click would take (js/nav.js, js/swim.js); this looks a stretch ahead of it for whoever would notice the group there,
// and bends that stretch round them when the detour is worth it. Pure: no DOM, no clock, and no numbers: they come in as o (LEAD).
//
//   dangers(w, team, at, far, o, { skip, big })  -> [{ m, x, z, r, core }]   who would attack near at. r: with the berth, core: without
//   settle(list, at, floor)                      -> the same for somebody who stands at `at` already
//   risky(w, list, x, z, core = false)           -> the first of them that would notice somebody there, or null
//   ahead(w, list, way, from, to)                -> { s0, s1, who } the first stretch of the way in somebody's sight, or null.
//                                                   s1: where it is clear again, null when that is not before `to`
//   round(w, list, a, b, most, nodes)            -> [[x, z], ...] from a to b out of everybody's sight, or null
//   searching(..., slice)                        -> the same in slices, a generator: that many cells at each next(), so no step of the game is long
//
// Where an enemy stands is where it is, and where it is going: one on its way home is at its home too.
import { noticeR } from './threat.js';
import { clearLine } from './nav.js';

const H = Math.hypot, CELL = 2, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Would it go for somebody who walks past on dry land? */
export const minds = m => m.kind === 'monster' && m.alive && !m.puppet && m.ai !== 'scripted' && !m.def?.livestock && m.def?.water !== 'fish';
export const groundOf = w => w.canWalk || w.canStand;

export function dangers(w, team, at, far, o, { skip = () => false, big = () => false } = {}) {
  const out = [];
  for (const m of w.ents) {
    if (!minds(m) || m.team === team || Math.abs(m.x - at.x) > far || Math.abs(m.z - at.z) > far || skip(m)) continue;
    const core = noticeR(m), r = core + (big(m) ? o.wide : o.berth), away = m.home && H(m.x - m.home[0], m.z - m.home[1]) > 2;
    if (!m.evading) out.push({ m, x: m.x, z: m.z, r, core }); if (away || m.evading) out.push({ m, x: m.home[0], z: m.home[1], r, core });
  }
  return out;
}
/** Seen from `at`, where you stand already: whoever is that near gets no more room than you have (floor: metres past its notice distance). */
export const settle = (list, at, floor) => list.flatMap(d => { const l = H(d.x - at[0], d.z - at[1]); return l >= d.r ? [d] : l <= d.core ? [] : [{ ...d, r: Math.min(d.r, Math.max(d.core + Math.min(floor, (l - d.core) / 2), l - 1)) }]; });
export function risky(w, list, x, z, core = false) {
  for (const d of list) { const r = core ? d.core : d.r, dx = d.x - x, dz = d.z - z; if (dx * dx + dz * dz < r * r && !w.cliff?.(d.x, d.z, x, z)) return d; }
  return null;
}
export function ahead(w, list, way, from, to) {
  if (!list.length) return null;
  let s0 = null, clear = 0; const who = new Set(), end = Math.min(way.len, to);
  for (let s = from; ; s += 1.5) {
    const at = Math.min(s, end), [x, z] = way.at(at); let hit = false;
    for (const d of list) { const dx = d.x - x, dz = d.z - z; if (dx * dx + dz * dz < d.r * d.r && !w.cliff?.(d.x, d.z, x, z)) { hit = true; who.add(d.m); } }
    if (hit) { s0 ??= at; clear = 0; } else if (s0 != null && (clear += 1.5) >= 3) return { s0, s1: at, who: [...who] };
    if (at >= end) return s0 == null ? null : { s0, s1: null, who: [...who] };
  }
}
// The same question asked thousands of times over: only whoever is near the spot is looked at.
function watch(w, list) {
  const B = 6, cells = new Map(), k = (i, j) => (i + 4096) * 8192 + j + 4096;
  for (const d of list) for (let i = Math.floor((d.x - d.r) / B); i <= Math.floor((d.x + d.r) / B); i++) for (let j = Math.floor((d.z - d.r) / B); j <= Math.floor((d.z + d.r) / B); j++) { const c = cells.get(k(i, j)); if (c) c.push(d); else cells.set(k(i, j), [d]); }
  return (x, z) => { const c = cells.get(k(Math.floor(x / B), Math.floor(z / B))); return c ? !!risky(w, c, x, z) : false; };
}
// A* on a 2 m grid. An edge is only looked at when its turn comes, so a search costs about one line of sight a cell. Whoever
// already sees the start is passed over: from there the way out is the thing.
export function round(...a) { const s = searching(...a); for (;;) { const r = s.next(); if (r.done) return r.value; } }
export function* searching(w, list, a, b, most, nodes, slice = 1e9) {
  const free = groundOf(w); if (!free) return null;
  const seen = watch(w, list.filter(d => H(d.x - a[0], d.z - a[1]) >= d.r)); if (seen(b[0], b[1])) return null;
  const ok = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096, X = i => a[0] + i * CELL, Z = j => a[1] + j * CELL;
  const stand = (i, j) => { const k = key(i, j); let v = ok.get(k); if (v === undefined) ok.set(k, v = !!free(X(i), Z(j)) && !seen(X(i), Z(j))); return v; };
  const h = (i, j) => H(X(i) - b[0], Z(j) - b[1]), g = new Map(), from = new Map(), heap = [[h(0, 0), 0, 0, 0, null]];
  const push = n => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  let end = null;
  for (let n = 0; heap.length && n < nodes;) {
    const [f, c, i, j, p] = pop(), k = key(i, j); if (g.has(k)) continue; if (f > most) return null;
    if (p && !clearLine(free, X(p[0]), Z(p[1]), X(i), Z(j))) continue;
    if (++n % slice === 0) yield; g.set(k, c); from.set(k, p);
    if (h(i, j) <= CELL * 1.5 && clearLine(free, X(i), Z(j), b[0], b[1])) { end = [i, j]; break; }
    for (const [di, dj] of DIRS) { const x = i + di, y = j + dj; if (g.has(key(x, y)) || !stand(x, y)) continue; const d = c + (di && dj ? 1.4142 : 1) * CELL; push([d + h(x, y), d, x, y, [i, j]]); }
  }
  if (!end) return null;
  yield; const cells = [b]; for (let c = end; c; c = from.get(key(...c))) cells.push([X(c[0]), Z(c[1])]); cells.reverse();
  // long straight legs, as far as they stay out of sight
  const open = (p, q) => { if (!clearLine(free, p[0], p[1], q[0], q[1])) return false; const l = H(q[0] - p[0], q[1] - p[1]); for (let s = 1.5; s < l; s += 1.5) if (seen(p[0] + (q[0] - p[0]) * s / l, p[1] + (q[1] - p[1]) * s / l)) return false; return true; };
  const out = [a]; for (let i = 0; i < cells.length - 1;) { let j = Math.min(cells.length - 1, i + 24); while (j > i + 1 && !open(cells[i], cells[j])) j -= j - i > 8 ? 4 : 1; out.push(cells[j]); i = j; if (slice < 1e9) yield; }
  return out;
}
