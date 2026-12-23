// How a shopping cart rolls (the Wrangler's Cart Golem; js/cart-rig.js draws it). No three.js here, so tests can run it.
//
// The fight rules (combat.js stepPet) move the golem as a point, in straight lines. This turns that point into a cart:
//   - the two back wheels are fixed: the rear axle only ever rolls along the way the cart points, never sideways, and
//     the cart can swing round it (one back wheel forward, the other back)
//   - the two front wheels are casters: each swivels freely about its own pivot and trails behind it, wherever the
//     pivot is dragged. Backing up makes them flip round, as they do in a car park
// The nose of the cart goes where the point goes. It is only looks: the golem's place in the fight is the point.
export const CART = { rearZ: -0.46, frontZ: 0.36, half: 0.2, r: 0.085, trail: 0.055 };   // metres, in the model's own space (+z = forward)
const L = CART.frontZ - CART.rearZ;
const TURN = 6, FAST = 1.7, BACK = 1.6;                   // rad/s round the axle; catching up (times the golem's own speed); backing up, m/s
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (dt, k) => 1 - Math.exp(-dt * k);

export function createRoll(x, z, face = 0) {
  const s = { x: 0, z: 0, face, v: 0, w: 0, rear: [0, 0], casters: [], speed: 0 };
  let ax, az, px, pz, going = false;                      // the rear axle, and where the point was
  const pivot = side => [ax + Math.sin(s.face) * L + Math.cos(s.face) * CART.half * side, az + Math.cos(s.face) * L - Math.sin(s.face) * CART.half * side];
  s.place = (x, z, face) => {
    s.face = face; s.v = s.w = 0; going = false; px = x; pz = z;
    ax = x - Math.sin(face) * L; az = z - Math.cos(face) * L;
    s.casters = [-1, 1].map(side => { const [cx, cz] = pivot(side); return { side, x: cx, z: cz, tx: cx - Math.sin(face) * CART.trail, tz: cz - Math.cos(face) * CART.trail, swivel: 0, roll: 0 }; });
    out();
  };
  function out() { s.ax = ax; s.az = az; s.x = ax - Math.sin(s.face) * CART.rearZ; s.z = az - Math.cos(s.face) * CART.rearZ; }
  // (x, z): the golem in the fight. foe: { x, z } it is fighting, or null.
  s.step = (dt, x, z, foe = null) => {
    if (!(dt > 0)) return s;
    if (Math.hypot(x - ax, z - az) > 12) { s.place(x, z, Math.hypot(x - px, z - pz) > 0.01 ? Math.atan2(x - px, z - pz) : s.face); return s; }   // a teleport
    const pace = Math.hypot(x - px, z - pz) / dt; px = x; pz = z;
    s.speed += (Math.min(pace, 20) - s.speed) * ease(dt, 12);
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) sub(h, x, z, foe, pace);
    out();
    return s;
  };
  function sub(h, x, z, foe, pace) {
    let sn = Math.sin(s.face), cs = Math.cos(s.face);
    const tx = x - ax, tz = z - az, far = Math.hypot(tx, tz), along = tx * sn + tz * cs - L;
    if (pace > 0.3) going = true; else if (going && Math.hypot(tx - sn * L, tz - cs * L) < 0.2) going = false;
    if (going && pace <= 0.3 && Math.abs(along) < 0.05) going = false;      // beside the spot: a cart cannot step sideways onto it
    let turn = 0;
    if (going) { if (far > 0.3) turn = wrap(Math.atan2(tx, tz) - s.face); }
    else if (foe) turn = wrap(Math.atan2(foe.x - ax, foe.z - az) - s.face);
    const w = Math.max(-TURN, Math.min(TURN, turn * 9));
    s.w += (w - s.w) * ease(h, 16);
    // roll on when it points about the right way; otherwise swing round first (backing off a little, if the spot is behind)
    const ahead = Math.max(0, Math.min(1, (Math.cos(turn) - 0.1) / 0.7));
    let v = along > 0 ? Math.min((going ? s.speed : 0) + along * 6, Math.max(3, s.speed * FAST, along * 4)) * ahead : Math.max(-BACK, along * 4 + (going ? s.speed * ahead : 0));
    if (!going && Math.abs(along) < 0.04) v = 0;
    s.v += (v - s.v) * ease(h, 14);
    const mid = s.face + s.w * h / 2;                       // the axle rolls along the heading, and nowhere else
    ax += Math.sin(mid) * s.v * h; az += Math.cos(mid) * s.v * h;
    s.face = wrap(s.face + s.w * h);
    sn = Math.sin(s.face); cs = Math.cos(s.face);
    s.rear[0] += (s.v + s.w * CART.half) * h / CART.r; s.rear[1] += (s.v - s.w * CART.half) * h / CART.r;     // left (-x), right (+x)
    for (const c of s.casters) {                            // each caster's wheel is dragged behind its pivot
      const [cx, cz] = pivot(c.side), gone = Math.hypot(cx - c.x, cz - c.z);
      let dx = cx - c.tx, dz = cz - c.tz;
      if (gone > 1e-6) { dx += -dz * 0.004 * c.side; dz += dx * 0.004 * c.side; }                          // never balanced dead against its trail
      const d = Math.hypot(dx, dz) || 1e-9; dx /= d; dz /= d;
      c.roll += ((cx - c.x) * dx + (cz - c.z) * dz) / CART.r;
      c.x = cx; c.z = cz; c.tx = cx - dx * CART.trail; c.tz = cz - dz * CART.trail;
      c.swivel = wrap(Math.atan2(dx, dz) - s.face);
    }
  }
  s.place(x, z, face);
  return s;
}
