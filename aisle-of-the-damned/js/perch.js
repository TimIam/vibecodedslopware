// Standing on things: a rock, a crate, a cart bed. The hero's alone (everybody else walks round them), and his height only:
// where he stands on the map, what reaches him and what he reaches stay flat, exactly as on the ground (js/fight.js).
//
// A wall of js/solids.js that may be stood on has `up`, the height a jump has to make, and `lift`, which model it is and
// how it stands. In the air (or up on something already) he passes over a wall whose `up` is no more than STEP above his
// feet; else it is a wall. He lands on its upper side, walks about on it, jumps from it, and off its edge he falls. At
// the foot of it he may still be nearer than a body stands to a wall: he is pushed clear.
// Pure: tools/solid.test.mjs runs it as it is.
import { JUMP, DOWN, height, rising } from './jump.js';
import { SOLID } from './solid-data.js';

export const STEP = 0.35, FALL = 8 * JUMP.high / JUMP.air ** 2, GRID = 13;
const V0 = 4 * JUMP.high / JUMP.air, LOW = 0.12, RIM = 0.45, SHOVE = 3.5;

/** How high the upper side of w is at (x, z), metres over the ground; 0 beside it. */
export function heightOn(w, x, z) {
  const { name, rot, s } = w.lift, d = SOLID[name], dx = x - w.lift.x, dz = z - w.lift.z, c = Math.cos(rot), n = Math.sin(rot);
  const u = ((dx * c - dz * n) / s + d.e) / (2 * d.e) * (GRID - 1), v = ((dx * n + dz * c) / s + d.e) / (2 * d.e) * (GRID - 1);
  if (u < 0 || v < 0 || u > GRID - 1 || v > GRID - 1) return 0;
  const i = Math.min(GRID - 2, Math.floor(u)), j = Math.min(GRID - 2, Math.floor(v)), a = u - i, b = v - j, T = d.top, k = j * GRID + i;
  const h = ((T[k] * (1 - a) + T[k + 1] * a) * (1 - b) + (T[k + GRID] * (1 - a) + T[k + GRID + 1] * a) * b) / 100 * s;
  return h > 0 ? h + (w.lift.y || 0) : 0;
}
export const topOf = (list, x, z) => { let h = 0; for (const w of list) if (w.up != null) h = Math.max(h, heightOn(w, x, z)); return h; };
/** The way out of w from (x, z), a unit vector. */
export function wayOff(w, x, z) {
  let dx = x - w.x, dz = z - w.z;
  if (w.hw != null) {
    const c = Math.cos(w.rot || 0), s = Math.sin(w.rot || 0), a = dx * c - dz * s, b = dx * s + dz * c;
    let lx = a - Math.max(-w.hw, Math.min(w.hw, a)), lz = b - Math.max(-w.hd, Math.min(w.hd, b));
    if (!lx && !lz) { if (w.hw - Math.abs(a) < w.hd - Math.abs(b)) lx = a < 0 ? -1 : 1; else lz = b < 0 ? -1 : 1; }
    dx = lx * c + lz * s; dz = -lx * s + lz * c;
  }
  const l = Math.hypot(dx, dz); return l > 1e-6 ? [dx / l, dz / l] : [1, 0];
}

export class Perch {
  constructor() { this.clear(); /** the walls he may go over just now (js/nav.js asks) */ this.fixed = false; this.pass = w => w.up != null && !(this.fixed && !w.thin) && (this.on.includes(w) || this.y > LOW && w.up <= this.y + STEP); }
  clear() { this.y = 0; this.base = 0; this.vy = 0; this.on = []; this.n = null; this.falling = false; this.foot = false; }
  /** Is he up on something, or over it? */
  get up() { return this.on.length > 0; }
  /** What to draw him over the ground by, besides the jump's own height (js/chars.js adds that). */
  lift(hop) { return hop.air && !this.falling ? this.base : this.y; }
  /** One step of his: free is the surface (js/nav.js), [dx, dz] the wish. Returns where he comes to. */
  walk(free, x, z, dx, dz) {
    const to = free.step(x, z, dx, dz, this.pass);
    if (this.foot && this.on.some(w => { const [nx, nz] = wayOff(w, x, z); return (to[0] - x) * nx + (to[1] - z) * nz < -1e-6; })) return [x, z];      // at the foot of it: no walking up its side
    return to;
  }
  /** After he moved. Returns [x, z] when he is pushed clear of what he stands against, else null. */
  step(dt, hop, x, z, free) {
    if (hop.live && hop.n !== this.n) { this.n = hop.n; this.base = this.y; this.vy = 0; this.falling = false; }
    if (!this.y && !this.up && !hop.live) return null;
    this.on = (free.within?.(x, z) || []).filter(w => w.up != null && (this.on.includes(w) || this.pass(w)));
    const ground = topOf(this.on, x, z), flying = hop.live && hop.t < DOWN && !this.falling;
    if (flying) {
      this.y = this.base + height(hop.t, hop.high);
      if (hop.t > JUMP.coil && rising(hop.t, hop.high) <= 0 && this.y <= ground) { this.y = ground; hop.t = DOWN; }      // it came up to meet him
    } else if (this.y > ground + 0.02) {
      if (!this.falling) { this.falling = true; this.vy = hop.live && hop.t >= DOWN && hop.t < DOWN + 2 * dt ? V0 : 0; }
      this.vy += FALL * dt; this.y -= this.vy * dt;
      if (this.y <= ground) { this.y = ground; this.vy = 0; this.falling = false; } else if (hop.live) hop.t = DOWN - 1e-4;      // the legs stay stretched until there is something under them
    } else { this.falling = false; this.vy = 0; this.y = Math.min(ground, this.y + 5 * dt); }
    // its side, or beside it: no place to stand, he slips off
    let rim = LOW; if (this.up) { rim = Infinity; for (const w of this.on) rim = Math.min(rim, w.up * RIM); rim = Math.max(LOW, rim); }
    this.foot = !flying && !this.falling && this.up && ground < rim && this.y < rim;
    if (!this.foot) return null;
    const [nx, nz] = wayOff(this.on[0], x, z), to = free.step(x, z, nx * SHOVE * dt, nz * SHOVE * dt, this.pass);
    return to[0] === x && to[1] === z ? null : to;
  }
}
