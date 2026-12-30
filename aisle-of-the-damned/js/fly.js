// How a ghost flies (Tim, 30 December 2026: "instead of the ghost walking around, you can actually fly, and it's like twice as fast as
// normal walking speed ... the ceiling shouldn't be very high, but at least 20 meters above the highest point on the map").
//
// Everybody else's height is only drawn (docs/TERRAIN.md). A ghost really has one: G.flight.y, metres over the plain, feet, the
// hills' own scale (landOf(zone).at). The rules still go by (x, z) alone: its body is reached, a road taken and a healer near
// whatever height it has. How it looks is js/ghost-flight.js.
//
//   topOf(zone)       the highest ground of a field zone, measured on its real land. ceilingOf(zone): ABOVE more; a room's own in a room
//   wish(input)       the keys as a direction in space. input: { dx, dz (on the ground), up (-1..1), pitch (up +, null: stay level), ahead: [x, z] }
//   step(f, dt, q)    one step of f = { x, y, z, vx, vy, vz }. q: { want: [x, y, z], speed, at(x, z), top, half: [x, z] }
//   attachFlight(G)   G.flight: { on, y, v, ceiling, allowed, start(), stop(), step(dt) }
//
// Trees, houses, walls and cliffs do not stop a ghost: it goes through what stands on the ground, and over the ground itself. Ground that
// rises in its way (a cliff) turns the flight up along it, at the same speed, so nothing ever holds it and nothing throws it up.
// The zone's outer edge does stop it, and the roads over the border are where they always were (js/crossing.js).
// On a PvP server the server checks the way as well (aotd.field_fly, js/field-session.js); one that has never heard of it has allowed = false,
// and the ghost walks there as before.
// No DOM, no three.

export const FLY = {
  mult: 2,            // times the hero's own walking speed, without songs, trolley or water
  above: 21,          // the ceiling: metres over the highest ground of the zone (20 were asked for)
  room: 2.6,          // the ceiling of a room or a cave without a sky
  low: 0.25,          // as near the ground as the feet come
  wake: 1.3,          // how high it floats up on waking
  quick: 8,           // 1/s: how fast it takes up a new direction
  soft: 4,            // 1/s: how gently the ceiling and the ground stop it
  cruise: 6, look: 24, dive: 1.6,      // by itself (to the body): metres over the ground, how far ahead it looks, the slope it comes down on
};
const flat = () => 0, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const tops = new Map();
export function topOf(zone) {
  const L = zone?.land; if (!L) return 0;
  const key = zone.id ?? zone; if (tops.has(key)) return tops.get(key);
  const H = zone.half, S = 8, best = []; let low = 0;
  for (let x = -H; x <= H; x += S) for (let z = -H; z <= H; z += S) {
    const y = L.at(x, z); if (y <= low) continue;
    best.push([y, x, z]); if (best.length > 60) { best.sort((a, b) => b[0] - a[0]); best.length = 24; low = best[23][0]; }
  }
  let top = 0;
  for (let [y, x, z] of best) {      // from the best of them uphill, in smaller and smaller steps
    for (let s = S / 2; s > 0.2; s /= 2) for (let more = true; more;) { more = false; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const a = clamp(x + i * s, -H, H), b = clamp(z + j * s, -H, H), v = L.at(a, b); if (v > y + 1e-6) { y = v; x = a; z = b; more = true; } } }
    top = Math.max(top, y);
  }
  tops.set(key, top); return top;
}
export const ceilingOf = zone => (zone?.indoor ? FLY.room : topOf(zone) + FLY.above);

export function wish({ dx = 0, dz = 0, up = 0, pitch = null, ahead = null } = {}) {
  let l = Math.hypot(dx, dz), x = l > 1 ? dx / l : dx, z = l > 1 ? dz / l : dz, y = up;
  if (pitch && ahead) { const f = x * ahead[0] + z * ahead[1], c = Math.cos(pitch) - 1; x += ahead[0] * f * c; z += ahead[1] * f * c; y += f * Math.sin(pitch); }      // forward goes where the camera looks, sideways stays level
  l = Math.hypot(x, y, z); return l > 1 ? [x / l, y / l, z / l] : [x, y, z];
}

export function step(f, dt, { want, speed, at = flat, top = Infinity, half = [Infinity, Infinity] }) {
  const k = 1 - Math.exp(-dt * FLY.quick), low = at(f.x, f.z) + FLY.low;
  f.vx += (want[0] * speed - f.vx) * k; f.vz += (want[2] * speed - f.vz) * k; f.vy += (want[1] * speed - f.vy) * k;
  f.vy = clamp(f.vy, Math.min(0, (low - f.y) * FLY.soft * 2), Math.max(0, (top - f.y) * FLY.soft));      // slower and slower toward either end: a soft stop
  let sp = Math.hypot(f.vx, f.vy, f.vz); if (sp > speed) { const s = speed / sp; f.vx *= s; f.vy *= s; f.vz *= s; sp = speed; }
  // the ground comes up ahead: the way turns up along it, no faster
  let l = Math.hypot(f.vx, f.vz);
  if (l > 0.05) {
    const ux = f.vx / l, uz = f.vz / l; let s = 0; for (const d of [0.3, 0.8, 1.5, 2.5, 4]) s = Math.max(s, (at(f.x + ux * d, f.z + uz * d) + FLY.low - f.y) / d);
    if (s > 0 && f.vy < l * s) { const n = sp / Math.hypot(1, s); f.vx = ux * n; f.vz = uz * n; f.vy = n * s; l = n; }
  }
  // the ground may still be higher there than this step can climb (the lip of a cliff): then a shorter step, or only up
  const x0 = f.x, z0 = f.z, y0 = f.y, far = speed * dt * 1.001;
  for (const k of [1, 0.5, 0.2, 0]) {
    f.x = clamp(x0 + f.vx * dt * k, -half[0], half[0]); f.z = clamp(z0 + f.vz * dt * k, -half[1], half[1]);
    f.y = Math.max(k ? Math.min(y0 + f.vy * dt, Math.max(top, y0)) : Math.min(y0 + speed * dt, Math.max(top, y0)), at(f.x, f.z) + FLY.low);
    if (Math.hypot(f.x - x0, f.y - y0, f.z - z0) <= far) break;
  }
  return f;
}

/** Where to steer for a spot on the ground by itself: high over what lies between, and down to it at the end. */
export function toward(f, goal, { at = flat, top = Infinity, climb = true }) {
  const dx = goal.x - f.x, dz = goal.z - f.z, d = Math.hypot(dx, dz) || 1e-6, ux = dx / d, uz = dz / d; if (!climb) return [ux, 0, uz];
  let ground = at(f.x, f.z); for (let s = 4; s <= Math.min(FLY.look, d); s += 4) ground = Math.max(ground, at(f.x + ux * s, f.z + uz * s));
  const end = at(goal.x, goal.z) + FLY.wake, y = Math.min(top, ground + FLY.cruise, Math.max(end, end + (d - 3) / FLY.dive)), dy = Math.max(y, d < 10 ? end : -1e9) - f.y;
  const v = [ux, clamp(dy / Math.min(d, 7), -2, 2), uz], l = Math.hypot(...v); return v.map(q => q / l);
}

export function attachFlight(G, { town = [300, 240] } = {}) {
  const f = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; let world = null, was = FLY.wake;      // was: how high over the ground it was a moment ago
  const at = (x, z) => (G.mode === 'field' && G.zone?.land ? G.zone.land.at(x, z) : 0);
  const half = () => { const h = G.mode === 'field' ? [G.zone.half, G.zone.half] : town; return [h[0] - 0.42, h[1] - 0.42]; };
  const S = G.flight = {
    on: false, allowed: true, f, at,
    get y() { return f.y; }, get over() { return f.y - at(f.x, f.z); }, get speed() { return FLY.mult * (G.hero?.speed || 0); }, get v() { return [f.vx, f.vy, f.vz]; },
    get ceiling() { return G.mode === 'field' ? ceilingOf(G.zone) : G.mode === 'town' ? FLY.above : FLY.room; },
    start() {
      const h = G.hero; if (!h || !S.allowed) return false;
      const over = S.on && world !== G.world ? Math.max(FLY.wake, was) : FLY.wake;      // over a border: as high over the ground as it was
      S.on = true; world = G.world; f.x = h.x; f.z = h.z; f.y = Math.min(at(h.x, h.z) + over, S.ceiling); const l = Math.hypot(f.vx, f.vz);
      if (l > 0.5 && h.move) { const m = Math.hypot(h.move.x, h.move.y) || 1; f.vx = h.move.x / m * l; f.vz = h.move.y / m * l; } else f.vx = f.vy = f.vz = 0;
      G.leap?.clear(); G.perch?.clear?.(); G.hop?.stop(); return true;
    },
    stop() { S.on = false; f.vx = f.vy = f.vz = 0; world = null; was = FLY.wake; },
    /** The hero's own part of a step of the game. False: no flight, he goes on foot. */
    step(dt) {
      const h = G.hero; if (!G.char?.ghost || !h?.alive || !S.allowed || G.mode !== 'field' && G.mode !== 'town') { if (S.on) S.stop(); return false; }
      if (!S.on || G.world !== world) S.start(); else if (Math.hypot(h.x - f.x, h.z - f.z) > 0.01) { const o = Math.max(FLY.wake, was); f.x = h.x; f.z = h.z; f.y = Math.min(at(h.x, h.z) + o, S.ceiling); }      // put somewhere else
      h.wet = 0; h.swimming = h.deck = false; h.waterPace = 1;
      const env = { at, top: S.ceiling, half: half() }, i = G.input, keys = i.dx || i.dz || i.up; let want = [0, 0, 0], speed = S.speed;
      if (keys) { G.moveTo = null; G.pending = null; want = wish(i); }
      else if (G.moveTo) {
        const m = G.moveTo; if (m.follow) { if (!m.follow.alive) { G.moveTo = G.pending = null; } else { m.x = m.follow.x; m.z = m.follow.z; } }
        if (G.moveTo) {
          const d = Math.hypot(m.x - f.x, m.z - f.z), auto = !!(m.auto || m.follow || G.pending), range = Math.max(m.range ?? 0.4, 0.4);
          if (d <= range) { G.moveTo = null; const p = G.pending; G.pending = null; if (p?.interact) { h.moving = false; h.move = null; G.interact(p.interact); return true; } }
          else { want = toward(f, m, { ...env, climb: auto }); if (d - range < 3) speed *= Math.max(0.3, (d - range) / 3); }
        }
      }
      const x = f.x, y = f.y, z = f.z, before = { ...f };
      step(f, dt, { ...env, want, speed });
      if ((f.x !== x || f.z !== z) && G.fieldStep?.(h, f.x, f.z) === false) { Object.assign(f, before); f.vx = f.vy = f.vz = 0; }      // the server has not answered for a while: it waits
      was = f.y - at(f.x, f.z); h.x = f.x; h.z = f.z;
      const l = Math.hypot(want[0], want[2]); h.moving = l > 0.05; h.move = h.moving ? { x: want[0] / l, y: want[2] / l } : null; if (h.moving) h.face = Math.atan2(want[0], want[2]);
      return true;
    },
  };
  return S;
}
