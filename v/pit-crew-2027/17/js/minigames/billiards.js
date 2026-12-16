// One table unit is just under a centimetre. +x points to black, +y to yellow.
// Store angular velocity as surface speed (radius * radians per second).
export const X = 24,
  Y = 48,
  W = 380,
  H = 190,
  E = X + W,
  S = Y + H,
  CX = X + W / 2,
  CY = Y + H / 2;
export const R = (W * 52.5) / 3569 / 2,
  BAULK = X + (W * 737) / 3569,
  D = (W * 292) / 3569;
export const colors = {
  white: '#fff9e9',
  red: '#ed1130',
  yellow: '#ffdc24',
  green: '#05c441',
  brown: '#aa5021',
  blue: '#2472fc',
  pink: '#ff94bc',
  black: '#161325',
};
export const spots = {
  yellow: [BAULK, CY + D],
  green: [BAULK, CY - D],
  brown: [BAULK, CY],
  blue: [CX, CY],
  pink: [CX + W / 4, CY],
  black: [E - (W * 324) / 3569, CY],
};
export const pockets = [
  [X - 1, Y - 1, 6.3],
  [CX, Y - 3, 5.7],
  [E + 1, Y - 1, 6.3],
  [X - 1, S + 1, 6.3],
  [CX, S + 3, 5.7],
  [E + 1, S + 1, 6.3],
];
export const cushions = [];
for (const [y, side] of [
  [Y, -1],
  [S, 1],
]) {
  const outer = y + side * 6;
  cushions.push(
    [
      [X + 4, outer],
      [X + 10, y],
      [CX - 7, y],
      [CX - 5, outer],
    ],
    [
      [CX + 5, outer],
      [CX + 7, y],
      [E - 10, y],
      [E - 4, outer],
    ],
  );
}
for (const [x, side] of [
  [X, -1],
  [E, 1],
]) {
  const outer = x + side * 6;
  cushions.push([
    [outer, Y + 4],
    [x, Y + 10],
    [x, S - 10],
    [outer, S - 4],
  ]);
}
const rails = cushions.flatMap((points) =>
  points.slice(1).map(([x, y], i) => {
    const [ax, ay] = points[i],
      dx = x - ax,
      dy = y - ay;
    return { ax, ay, dx, dy, len: dx * dx + dy * dy };
  }),
);
export const limit = (a, min, max) => Math.min(max, Math.max(min, a));
export function stop(b) {
  b.vx = b.vy = b.rollX = b.rollY = b.side = 0;
}
export function ball(k, x, y) {
  const b = { k, x, y, on: true, value: Object.keys(colors).indexOf(k) };
  stop(b);
  return b;
}
export function layout() {
  const balls = [ball('white', BAULK - 15, CY + 14)];
  for (const [k, [x, y]] of Object.entries(spots)) balls.push(ball(k, x, y));
  const gap = R * 2 + 0.045;
  for (let row = 0; row < 5; row++)
    for (let j = 0; j <= row; j++)
      balls.push(ball('red', spots.pink[0] + gap * (1 + row * Math.sqrt(0.75)) + 0.25, CY + (j - row / 2) * gap));
  return balls;
}
// Equal balls have the same mass ratio on contact. Just over twice the rolling
// inertia halves the deceleration from the same cloth resistance.
const INERTIA = 2.05;
const MAX_SPEED = 1052;
export function strike(b, angle, power, tip) {
  // Reserve most of the extra speed for breaks, keeping short shots controllable.
  const speed =
    (21 + 505 * power ** 1.36 + (MAX_SPEED - 526) * power ** 3.5) / (1 + 0.14 * (tip.x ** 2 + tip.y ** 2));
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  // A solid sphere has I = 2mr²/5. Limit the tip to half a radius.
  b.rollX = -1.25 * tip.y * b.vx;
  b.rollY = -1.25 * tip.y * b.vy;
  b.side = -1.25 * tip.x * speed;
}
function cloth(b, h) {
  const sx = b.vx - b.rollX,
    sy = b.vy - b.rollY,
    slip = Math.hypot(sx, sy);
  if (slip > 0.0001) {
    // Sliding friction removes contact slip, exchanging translation and spin.
    const f = Math.min((205 * h) / slip, 1 / 3.5);
    b.vx -= sx * f;
    b.vy -= sy * f;
    b.rollX += 2.5 * sx * f;
    b.rollY += 2.5 * sy * f;
  } else {
    const speed = Math.hypot(b.vx, b.vy),
      f = speed ? Math.max(0, 1 - ((19 + 0.039 * speed) * h) / INERTIA / speed) : 0;
    b.rollX = b.vx *= f;
    b.rollY = b.vy *= f;
  }
  b.side = Math.sign(b.side) * Math.max(0, Math.abs(b.side) - (h * (16 + 0.21 * Math.abs(b.side))) / INERTIA);
}
function collide(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d2 = dx * dx + dy * dy;
  if (d2 >= 4 * R * R) return 0;
  const d = Math.sqrt(d2),
    nx = d ? dx / d : 1,
    ny = d ? dy / d : 0;
  const push = (2 * R - d) * 0.5;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const vx = a.vx - b.vx,
    vy = a.vy - b.vy,
    normal = vx * nx + vy * ny;
  if (normal <= 0) return 0;
  const j = 0.98 * normal;
  const side = limit((-ny * vx + nx * vy + a.side + b.side) / 7, -0.052 * j, 0.052 * j);
  const ix = nx * j - ny * side,
    iy = ny * j + nx * side;
  a.vx -= ix;
  a.vy -= iy;
  b.vx += ix;
  b.vy += iy;
  a.side -= 2.5 * side;
  b.side -= 2.5 * side;
  return normal;
}
function rail(x, y, s) {
  const t = limit(((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len, 0, 1);
  const dx = x - s.ax - t * s.dx,
    dy = y - s.ay - t * s.dy,
    d2 = dx * dx + dy * dy;
  if (d2 >= R * R) return null;
  const d = Math.sqrt(d2) || 0.0001;
  return { nx: dx / d, ny: dy / d, depth: R - d };
}
function bounce(b, { nx, ny, depth }) {
  b.x += nx * depth;
  b.y += ny * depth;
  const speed = -(b.vx * nx + b.vy * ny);
  if (speed <= 0) return 0;
  const j = 1.82 * speed;
  const jt = limit((b.side + b.vx * ny - b.vy * nx) / 3.5, -0.14 * j, 0.14 * j);
  b.vx += nx * j - ny * jt;
  b.vy += ny * j + nx * jt;
  b.side -= 2.5 * jt;
  return speed;
}
function pocket(x, y) {
  for (const p of pockets) if ((x - p[0]) ** 2 + (y - p[1]) ** 2 < p[2] ** 2) return p;
}
function bounds(b, shot) {
  if (b.x > X + R && b.x < E - R && b.y > Y + R && b.y < S - R) return;
  const p = pocket(b.x, b.y);
  if (p) {
    b.on = false;
    stop(b);
    shot.pots.push(b);
    shot.sink?.(b, p);
    return;
  }
  for (const s of rails) {
    const hit = rail(b.x, b.y, s);
    if (hit) shot.rail = Math.max(shot.rail, bounce(b, hit));
  }
}
export function motion(b) {
  return b.on && (b.vx !== 0 || b.vy !== 0 || Math.abs(b.rollX) + Math.abs(b.rollY) > 0.001);
}
export function advance(balls, dt, shot) {
  // Substep fast shots to avoid tunnelling through the rack and cushion jaws.
  const vmax = balls.reduce((m, b) => Math.max(m, Math.hypot(b.vx, b.vy), Math.hypot(b.rollX, b.rollY)), 0);
  const n = Math.max(1, Math.ceil(dt * Math.max(240, vmax / 0.55))),
    h = dt / n;
  shot.impact = shot.rail = 0;
  for (let step = 0; step < n; step++) {
    for (const b of balls)
      if (b.on) {
        b.x += h * b.vx;
        b.y += h * b.vy;
        cloth(b, h);
      }
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (!a.on) continue;
        for (let k = i + 1; k < balls.length; k++) {
          const b = balls[k];
          if (!b.on) continue;
          const impulse = collide(a, b);
          if (impulse > 0) {
            if (!shot.first && a.k === 'white') shot.first = b;
            shot.impact = Math.max(shot.impact, impulse);
          }
        }
        bounds(a, shot);
      }
  }
  if (balls.some(motion)) return true;
  for (const b of balls) stop(b);
  return false;
}
// A guide is a direction preview, not a stopping-distance meter. Each ball
// gets up to one table diagonal, including the distance to each cushion.
export const diagonal = Math.hypot(W, H);
const epsilon = 1e-6;
const levels = [
  { white: 1, object: 1, banks: true },
  { white: 1, object: 0.43, banks: false },
  { white: 0.56, object: 0.15, banks: false },
  { white: 0.22, object: 0, banks: false },
  { white: 0, object: 0, banks: false },
];

function nextContact(b, dx, dy, remaining, balls) {
  let distance = remaining,
    hit = null,
    normal = null,
    pot = false;
  // Ray vs circle, also used for the rounded ends of the cushion jaws.
  function circle(x, y, r) {
    const u = x - b.x,
      v = y - b.y,
      along = u * dx + v * dy,
      q = r * r - (u * dy - v * dx) ** 2;
    if (along <= 0 || q <= 0) return Infinity;
    return Math.max(0, along - Math.sqrt(q));
  }
  for (const a of balls) {
    if (!a.on) continue;
    const d = circle(a.x, a.y, 2 * R);
    if (d < distance) {
      distance = d;
      hit = a;
    }
  }
  for (const s of rails) {
    const len = Math.sqrt(s.len);
    let nx = -s.dy / len,
      ny = s.dx / len;
    if (nx * dx + ny * dy > 0) {
      nx = -nx;
      ny = -ny;
    }
    const closing = -(nx * dx + ny * dy);
    if (closing > epsilon) {
      const gap = (b.x - s.ax) * nx + (b.y - s.ay) * ny - R;
      const d = Math.max(0, gap / closing);
      const u = (b.x + d * dx - s.ax) * s.dx + (b.y + d * dy - s.ay) * s.dy;
      if (gap >= -epsilon && d < distance && u >= 0 && u <= s.len) {
        distance = d;
        normal = { nx, ny, depth: 0 };
        hit = null;
      }
    }
    for (const k of [0, 1]) {
      const x = s.ax + k * s.dx,
        y = s.ay + k * s.dy,
        d = circle(x, y, R);
      if (d < distance) {
        distance = d;
        normal = { nx: (b.x + d * dx - x) / R, ny: (b.y + d * dy - y) / R, depth: 0 };
        hit = null;
      }
    }
  }
  for (const [x, y, r] of pockets) {
    const d = circle(x, y, r);
    if (d < distance) {
      distance = d;
      pot = true;
      normal = hit = null;
    }
  }
  return { distance, hit, normal, pot };
}

// Trace isolated copies. Reuse live friction and impact response for spin,
// cut shots and banks. Extend the last rolling direction on a soft shot.
function trace(b, others, length, banks) {
  const points = [[b.x, b.y]],
    cushions = [];
  let dist = 0,
    hit = null,
    pot = false;
  for (let i = 0; i < 360 && length - dist > epsilon; i++) {
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < epsilon) break;
    const dx = b.vx / speed,
      dy = b.vy / speed;
    // After a bank or a cut, sliding friction bends the path until the
    // ball rolls. Trace short chords only during this part of the shot.
    const slipping = Math.abs(b.rollX * dy - b.rollY * dx) > 0.001 || b.rollX * dx + b.rollY * dy < 0;
    const step = slipping ? Math.min(6, speed / 60) : length - dist;
    const event = nextContact(b, dx, dy, Math.min(step, length - dist), others);
    const d = event.distance;
    b.x += dx * d;
    b.y += dy * d;
    dist += d;
    points.push([b.x, b.y]);
    let travel = d;
    while (travel > epsilon) {
      const v = Math.hypot(b.vx, b.vy);
      if (v < 2 && !slipping) break;
      const h = Math.min(1 / 240, travel / Math.max(v, 0.001));
      cloth(b, h);
      travel -= v * h;
      if (v < 0.001) break;
    }
    hit = event.hit;
    pot = event.pot;
    if (hit || pot) break;
    if (event.normal) {
      if (!banks || cushions.length >= 10) break;
      cushions.push([b.x, b.y]);
      bounce(b, event.normal);
    }
  }
  return { points, cushions, dist, hit, pot, x: b.x, y: b.y };
}
export function guide(balls, angle, tip = { x: 0, y: 0 }, power = 1, drinks = 0) {
  const level = levels[limit(drinks, 0, 4)];
  const cue = { ...balls[0] },
    others = balls.slice(1);
  strike(cue, angle, power || 1, tip);
  const path = trace(cue, others, diagonal * level.white, level.banks);
  if (!path.hit || !level.object) return path;
  const target = { ...path.hit },
    rest = others.filter((o) => o !== path.hit);
  // Put the cloned pair infinitesimally into contact for the same impulse
  // solver used when the two balls actually meet.
  const nx = (target.x - cue.x) / (2 * R),
    ny = (target.y - cue.y) / (2 * R);
  cue.x += nx * epsilon;
  cue.y += ny * epsilon;
  if (!collide(cue, target)) return path;
  path.object = trace(target, rest, diagonal * level.object, true);
  if (level.banks) {
    if (Math.hypot(cue.vx, cue.vy) > 2) path.rebound = trace(cue, rest, diagonal - path.dist, true);
  }
  return path;
}
