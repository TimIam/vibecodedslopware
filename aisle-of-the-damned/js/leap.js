// Jumping up and down cliffs (docs/TERRAIN.md). A cliff stays a wall to whoever walks; a hero who jumps into one goes over it
// when he can: down off any edge, up only where the step is no higher than a jump. He then flies from where he stood to a free
// spot beyond the wall, so nobody ever stands (or is kept by the server) inside one.
//
// THE RULE, crosses(), is the server's too, word for word (aotd.leap_clear in supabase/migrations): change both or neither.
//   A cliff's box (js/land.js walls) has its low side on its own -z and the hill on its +z. The leap goes over the box where it
//   crosses the box's middle line (its x axis, |x| <= hw): up when it goes from -z to +z, down the other way.
//   Up counts as tall where it crosses further than TOL from every stretch of `lows` (land.js: where the step is CLIMB or less).
//   Refused: a leap longer than FAR, one that crosses no middle line, and one that goes up somewhere tall and down nowhere. (The boxes
//   overlap by 0.35 at the corners, so a leap down over a corner may cross the end of one the other way. Such an end never counts as
//   going down: only |x| <= hw - END does.)
//   Both ends must be free to stand on, and everything between that is no cliff clear, as for a walk.
// Pure: tools/leap.test.mjs runs it as it is.
import { JUMP } from './jump.js';

export const FAR = 6, CLIMB = JUMP.high + 0.2, TOL = [0.3, 0.6], END = 0.36, G = 8 * JUMP.high / JUMP.air ** 2;
const REACH = 5.5, NEAR = 1.6, ROOM = 6;

const local = (w, x, z) => { const c = Math.cos(w.rot), s = Math.sin(w.rot), a = x - w.x, b = z - w.z; return [a * c - b * s, a * s + b * c]; };
/** Every middle line the way from a to b goes over: [{ up, x, z, t }]. */
export function crossings(walls, ax, az, bx, bz) {
  const out = [];
  for (const w of walls) {
    if (Math.abs(w.x - ax) > w.hw + FAR + 1 || Math.abs(w.z - az) > w.hw + FAR + 1) continue;
    const [px, pz] = local(w, ax, az), [qx, qz] = local(w, bx, bz); if (pz < 0 === qz < 0) continue;
    const t = pz / (pz - qz), at = Math.abs(px + (qx - px) * t); if (at > w.hw) continue;
    out.push({ up: pz < 0, end: at > w.hw - END, x: ax + (bx - ax) * t, z: az + (bz - az) * t, t });
  }
  return out;
}
export const low = (lows, x, z) => lows.some(l => { if (Math.abs(l.x - x) > l.hw + 1 || Math.abs(l.z - z) > l.hw + 1) return false; const [a, b] = local(l, x, z); return Math.abs(a) <= l.hw + TOL[0] && Math.abs(b) <= TOL[1]; });
export function crosses(land, ax, az, bx, bz) {
  if (Math.hypot(bx - ax, bz - az) > FAR) return false;
  const c = crossings(land.walls, ax, az, bx, bz);
  return c.length > 0 && (c.some(q => !q.up && !q.end) || c.every(q => !q.up || low(land.lows, q.x, q.z)));
}

// is there more to the place than the place itself: can he walk ROOM metres away from it
function roomy(free, x, z) {
  const seen = new Set(['0,0']), Q = [[0, 0]];
  for (let n = 0; n < Q.length && n < 900; n++) {
    const [i, j] = Q[n]; if (Math.hypot(i, j) * 0.5 >= ROOM) return true;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + ',' + (j + b); if (seen.has(k)) continue; seen.add(k); if (free.clearLine(x + i / 2, z + j / 2, x + (i + a) / 2, z + (j + b) / 2)) Q.push([i + a, j + b]); }
  }
  return false;
}
const overCliff = w => !!w.cliff;
/**
 * Where a hero in the air at (x, z), feet y metres up, comes down who pushes along (dx, dz) into a cliff: { x, z, edge: [x, z] } or null.
 * free: the surface he walks on (js/nav.js).
 */
export function landing(land, free, x, z, y, dx, dz) {
  const l = Math.hypot(dx, dz); if (!l || !land?.walls.length || !free(x, z)) return null;
  const a0 = Math.atan2(dz, dx);
  for (const turn of [0, 0.26, -0.26, 0.52, -0.52, 0.79, -0.79]) {
    const ux = Math.cos(a0 + turn), uz = Math.sin(a0 + turn); let tries = 0;
    for (let d = NEAR; d <= REACH && tries < 3; d += 0.2) {
      const X = x + ux * d, Z = z + uz * d; if (!free(X, Z)) continue;
      const over = crossings(land.walls, x, z, X, Z); if (!over.length) continue;
      tries++;
      if (!crosses(land, x, z, X, Z) || !free.clearLine(x, z, X, Z, overCliff)) continue;
      const first = over.reduce((a, b) => b.t < a.t ? b : a), top = land.at(first.x + ux * 0.4, first.z + uz * 0.4);
      if (first.up && top - y > CLIMB + 0.5 || land.at(X, Z) - y > CLIMB + 1.2 || !roomy(free, X, Z)) continue;
      return { x: X, z: Z, edge: [first.x, first.z] };
    }
  }
  return null;
}

/** The flight. Height is in metres over the plain, not over the ground under him, which drops away at the edge. */
export class Leap {
  constructor() { this.clear(); }
  clear() { this.live = false; this.to = null; this.y = 0; this.vy = 0; this.t = 0; }
  /** y, vy: his feet and how fast they rise as he starts; speed: how fast he was going. */
  start(land, x, z, y, vy, to, speed) {
    const dist = Math.hypot(to.x - x, to.z - z), v = Math.max(4.5, Math.min(9, speed)), te = Math.max(0.08, Math.hypot(to.edge[0] - x, to.edge[1] - z) / v);
    let top = -Infinity; for (let i = 1; i <= 16; i++) top = Math.max(top, land.at(x + (to.x - x) * i / 16, z + (to.z - z) * i / 16));
    const need = top > y ? (top + 0.06 - y + G * te * te / 2) / te : -Infinity;      // enough to come over the edge
    Object.assign(this, { live: true, land, x0: x, z0: z, y0: y, v0: Math.max(vy, need), to, dist, v, t: 0, x, z, y, vy: Math.max(vy, need), down: false });
  }
  /** One step. { x, z } where he is now; this.y how high, this.down has he ground under him. Over (live false) when he is there and down. */
  step(dt) {
    this.t += dt; const k = Math.min(1, this.t * this.v / this.dist);
    this.x = k === 1 ? this.to.x : this.x0 + (this.to.x - this.x0) * k; this.z = k === 1 ? this.to.z : this.z0 + (this.to.z - this.z0) * k;
    const ground = this.land.at(this.x, this.z), arc = this.y0 + this.v0 * this.t - G * this.t * this.t / 2;
    this.vy = this.v0 - G * this.t; this.down = this.down && k > 0.5 || this.vy < 0 && arc <= ground;
    this.y = this.down ? ground : Math.max(arc, ground);
    if (k === 1 && this.down) this.live = false;
    return this;
  }
}
