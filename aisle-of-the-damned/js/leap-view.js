// How a body is drawn while the ground under it jumps by metres: over the edge of a cliff, up or down (docs/TERRAIN.md).
//
// Play is flat, and a model is lifted by the land under it (js/land-view.js). At a cliff that lift changes in one frame, so
// here every drawn body keeps its height over the PLAIN (Body.y). On a slope that is simply the ground's. When the ground
// drops away it falls, by the same gravity as the hero's flight (js/leap.js); when the ground comes up it goes up in an arc.
// The hero in a leap is not guessed at: flightAt() says where he is between two steps of the game.
// Pure (no DOM, no three): tools/leap-view.test.mjs runs it as it is.
import { G } from './leap.js';
import { JUMP } from './jump.js';

export const EDGE = 0.12;            // metres: less of a step than this is nothing to see
export const FAR = 4.5;              // metres from where it is drawn to where it is: it was put there, it did not walk
export const DOWN_AT = 4 * JUMP.high / JUMP.air;      // m/s: how fast an ordinary jump comes down
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Where a leap (js/leap.js) will be `more` seconds after its last step: { x, z, y, vy, down }. The leap itself stays as it is. */
export function flightAt(L, more = 0) {
  const t = L.t + more, k = Math.min(1, t * L.v / L.dist), x = L.x0 + (L.to.x - L.x0) * k, z = L.z0 + (L.to.z - L.z0) * k;
  const ground = L.land.at(x, z), arc = L.y0 + L.v0 * t - G * t * t / 2, vy = L.v0 - G * t, down = L.down && k > 0.5 || vy < 0 && arc <= ground;
  return { x, z, y: down ? ground : Math.max(arc, ground), vy: down ? 0 : vy, down };
}

/** The highest ground on a leap's way. */
export function topOf(L) { let top = -Infinity; for (let i = 0; i <= 16; i++) top = Math.max(top, L.land.at(L.x0 + (L.to.x - L.x0) * i / 16, L.z0 + (L.to.z - L.z0) * i / 16)); return top; }

/** The height of the edge between two points near each other, + up, 0 on a slope however steep: the way is halved toward the bigger half. */
export function stepBetween(at, x0, z0, x1, z1) {
  let a = at(x0, z0), b = at(x1, z1);
  for (let l = Math.hypot(x1 - x0, z1 - z0); ; l /= 2) {
    if (Math.abs(b - a) < EDGE) return 0;
    if (l < 0.01) return b - a;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, m = at(x, z);
    if (Math.abs(m - a) > Math.abs(b - m)) { x1 = x; z1 = z; b = m; } else { x0 = x; z0 = z; a = m; }
  }
}

export class Body {
  constructor() { this.at = null; this.air = this.under = false; this.hit = this.s = 0; }
  /** It stands at (x, z), lift metres over the ground, and that is that. */
  put(at, x, z, lift = 0) {
    this.at = at; this.x = x; this.z = z; this.g = this.from = this.top = at(x, z); this.y = this.g + lift;
    this.vy = this.hit = this.s = 0; this.air = this.under = false; return this;
  }
  /**
   * It is drawn at (x, z) now. at: the land (the same function as long as it is the same land), lift: how far off the ground its own
   * jump and the rock it stands on have it, stand: the rock's part of that, rise: how fast it rises, gone: it did not walk here.
   */
  see(dt, at, x, z, { lift = 0, stand = 0, rise = 0, gone = false } = {}) {
    if (gone || at !== this.at || Math.hypot(x - this.x, z - this.z) > FAR) return this.put(at, x, z, lift);
    const g = at(x, z), step = Math.abs(g - this.g) < EDGE ? 0 : stepBetween(at, this.x, this.z, x, z);
    this.x = x; this.z = z; this.hit = 0;
    if (step && !this.air) { this.air = true; this.vy = rise; this.from = this.g; this.s = stand; }
    this.g = g;
    if (!this.air) { this.y = g + lift; return this; }
    this.top = Math.max(this.from, g); this.s *= Math.exp(-dt * 6);
    if (step > 0 && this.y < g) { this.under = true; this.vy = Math.max(this.vy, 2.08 * Math.sqrt(G * (g - this.y) / 2)); }      // up over the edge, and a hand's breadth higher for every metre
    if (this.under) this.vy = Math.max(this.vy, Math.sqrt(2 * G * Math.max(0, g + 0.03 - this.y)));      // (whatever the ground does meanwhile, it gets there)
    this.y += this.vy * dt - G * dt * dt / 2; this.vy -= G * dt;
    if (this.under) { if (this.y >= g) this.under = false; }
    else if (this.vy <= 0 && this.y <= g + stand) { this.hit = -this.vy; this.air = false; this.y = g + stand; this.vy = this.s = 0; }
    return this;
  }
  /** The hero in a leap, drawn at (x, z): f is where he is (flightAt), top: the highest ground on his way, from: the ground he left, stand: the rock he was on. */
  fly(dt, at, f, x, z, top, from = top, stand = 0) {
    const was = this.at === at && this.air; top = Math.max(top, from + stand);
    this.s = f.down ? 0 : was ? this.s * Math.exp(-dt * 6) : Math.min(f.y, top) - from;      // (what the camera already had as his rise, not as his ground)
    this.hit = was && f.down ? Math.max(0, -this.vy) : 0; this.at = at; this.x = x; this.z = z; this.g = at(x, z); this.under = false;
    this.air = !f.down; this.y = f.down ? this.g : Math.max(f.y, this.g); this.vy = f.vy; this.from = from; this.top = top;
    return this;
  }
  /** Metres over the ground beneath it (below 0 while it comes up through an edge). */
  get over() { return this.y - this.g; }
  /** The ground as a camera should have it: level while he rises over it, and down with him once he falls past it. (s: the part of it that was no ground when he left it, running out.) */
  get level() { return this.air ? Math.min(this.y, this.top) : this.g; }
}

/** How hard the knees take a landing at v m/s: the `high` of js/jump.js, 1 for an ordinary jump. */
export const landing = v => clamp((v / DOWN_AT) ** 2, 1, 2.7);
/** How much of a body is in the long fall, 0..1: only when it falls faster than out of a jump, and not in the last moment, when the legs make ready. */
export const falling = (vy, over) => ss(DOWN_AT * 0.95, DOWN_AT * 1.55, -vy) * ss(0.05, 0.17, vy < 0 ? over / -vy : 1);
/** The long fall: the legs reach down and tread a little, the arms are out and balance. t: seconds, any clock. Degrees, as pose() in js/jump.js has them. */
export function fallPose(t) {
  const a = Math.sin(t * 7.4), b = Math.cos(t * 7.4), c = Math.sin(t * 5.1);
  return {
    lead: [21 + 6 * c, 27 + 7 * b, 14], rear: [-3 - 6 * c, 31 - 7 * b, 20],
    L: [14 + 17 * a, 70 + 11 * b, 20 + 6 * b], R: [14 - 17 * b, 70 + 11 * a, 20 + 6 * a], lean: 7 + 1.5 * c, sway: 3.5 * a,
  };
}
/** How much of the shadow on the ground is left when the body is h metres over it. */
export const shade = h => (1 - 0.5 * clamp(h)) * (1 - 0.55 * ss(1, 9, h));
