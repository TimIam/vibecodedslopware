// Snowball flight from published measurements. Sources, and what is measured, derived or chosen: docs/PHYSICS.md.
// Every machine flies every ball by itself, so everything here gives bit-identical results everywhere: only + - * /
// and Math.sqrt (sin, exp, pow may differ in the last digit between browsers). Per-step code allocates nothing.
import { PACK, TICK } from './tune.js';
import { hash, hash4 } from './rng.js';

export const G = 9.81;
const PI = 3.141592653589793;

// ------------------------------------------------------------------ air

// Dry air at sea level: ideal gas for density, Sutherland's law for viscosity.
export const airDensity = (tempC) => 101325 / (287.05 * (273.15 + tempC));
export function airViscosity(tempC) {                      // kinematic, m2/s
  const T = 273.15 + tempC;
  return 1.458e-6 * T * Math.sqrt(T) / (T + 110.4) / airDensity(tempC);
}
const RHO0 = airDensity(-8), NU0 = airViscosity(-8);       // used when stepBall gets no temperature

// ------------------------------------------------------------------ the ball

export const GRADES = ['powder', 'packed', 'ice'];
// A little under .5 and 1, so that a q squeezed into one byte keeps its grade.
export const gradeIndex = (q) => (q >= 0.96 ? 2 : q >= 0.48 ? 1 : 0);
export const gradeOf = (q) => GRADES[gradeIndex(q)];

const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);      // also turns NaN into 0

// q is 0.2 when the ball first holds together, 0.5 when it is properly packed, 1 when it is ice.
export function ballFromPack(seconds) {
  const s = seconds > 0 ? seconds : 0;
  if (s < PACK.powder) return 0.2 * s / PACK.powder;
  if (s < PACK.packed) return 0.2 + 0.3 * (s - PACK.powder) / (PACK.packed - PACK.powder);
  if (s < PACK.ice) return 0.5 + 0.5 * (s - PACK.packed) / (PACK.ice - PACK.packed);
  return 1;
}

// The first half second only gathers snow; the pressing, and with it the strength, comes after that.
//               q=0     .2      .35     .5      1
const Q_AT    = [0,      0.2,    0.35,   0.5,    1];
const DENSITY = [200,    260,    300,    450,    650];     // kg/m3
const BODY    = [0.0440, 0.0430, 0.0420, 0.0400, 0.0380];  // true radius, m: what the air and the scales feel
const BOND    = [0.0088, 0.0088, 0.0078, 0.0300, 0.1500];  // how much of old, well-frozen snow's strength a fresh ball has
const SHAPE   = [1.55,   1.45,   1.30,   1.10,   1.00];    // extra drag of a lumpy ball over a round one
const SHED    = [0.16,   0.12,   0.08,   0.018,  0.001];   // share of its mass blown off per second at 25 m/s
const LARGER  = 1.5;                                       // drawn and collided this much larger than life

function curve(tab, q) {
  const i = q < 0.2 ? 0 : q < 0.35 ? 1 : q < 0.5 ? 2 : 3;
  return tab[i] + (tab[i + 1] - tab[i]) * (q - Q_AT[i]) / (Q_AT[i + 1] - Q_AT[i]);
}

// Sommerfeld (1971): the strongest snow of a given density breaks in tension at 10^-4.3 rho^3 (in units of 100 Pa).
const TEN_M43 = 5.011872336272725e-5;
const oldSnowStrength = (rho) => TEN_M43 * rho * rho * rho * 100;

// radius = drawn and collided; body = physical radius; cohesion = tensile strength in Pa
export function ballProps(q) {
  q = clamp01(q);
  const density = curve(DENSITY, q), body = curve(BODY, q);
  return {
    radius: body * LARGER, body, density,
    mass: density * 4 / 3 * PI * body * body * body,
    cohesion: oldSnowStrength(density) * curve(BOND, q),
  };
}

// van den Tillaar & Ettema (2004) measured 0.2-0.8 kg balls. Their means fit, within 0.3 m/s, a fixed 236 J shared between
// the ball and 0.607 kg of moving hand and forearm. Wind-up feeds that energy in linearly.
const ARM_J = 236, ARM_KG = 0.607, LAZY = 0.18;
export const armSpeed = (mass) => Math.sqrt(2 * ARM_J / (mass + ARM_KG));
export function throwSpeed(q, charge) {
  return armSpeed(ballProps(q).mass) * Math.sqrt(LAZY + (1 - LAZY) * clamp01(charge));
}

export const BACKSPIN = 50;                                // rad/s off the fingertips at full speed, about 8 turns a second

const orElse = (v, d) => (Number.isFinite(v) ? v : d);

// Leave wx,wy,wz out and the ball gets the natural backspin of an overarm throw.
export function makeBall(o) {
  const q = clamp01(o.q), p = ballProps(q), seed = (o.seed | 0) >>> 0;
  const { vx, vy, vz } = o;
  const flat = Math.sqrt(vx * vx + vz * vz), v = Math.sqrt(flat * flat + vy * vy);
  const s = flat > 1e-6 ? BACKSPIN * v / 25 / flat : 0;
  return {
    id: o.id, owner: o.owner, team: o.team, tick: o.tick,
    x: o.x, y: o.y, z: o.z, vx, vy, vz,
    wx: orElse(o.wx, -vz * s), wy: orElse(o.wy, 0), wz: orElse(o.wz, vx * s),
    q, seed,
    mass: p.mass, radius: p.radius, body: p.body, cohesion: p.cohesion,
    shape: curve(SHAPE, q), shed: curve(SHED, q),
    // Brittle snow fails at its worst flaw, so no two balls give up at the same moment.
    limit: 0.030 + 0.055 * (hash(seed, 77) / 4294967296),
    strain: 0, age: 0, burst: false,
  };
}

// ------------------------------------------------------------------ drag

// Drag coefficient against Reynolds number for rough spheres, read off the figure in Munson, Young & Okiishi.
// Pairs of Re/10^4, Cd. Roughness/diameter 0.0125 is a hand-packed ball, 0.005 an ice ball. The dip is the drag crisis.
const ROUGH = [0, .445, .1, .445, 1, .46, 2.3, .48, 4, .495, 4.7, .5, 5.95, .47, 6.55, .42, 7, .335, 7.5, .275, 8, .225,
  8.55, .2, 9.1, .225, 9.75, .265, 10.8, .297, 13, .33, 20, .358, 38, .386, 74, .397, 400, .4];
const FINE = [0, .445, .1, .445, 1, .46, 2.3, .48, 4, .495, 7.5, .51, 9.5, .485, 10.8, .42, 11.3, .3, 11.5, .19, 12.3, .148,
  13.6, .18, 15.5, .245, 20, .297, 38, .357, 74, .385, 400, .4];
const DIP_ROUGH = 85500, DIP_FINE = 123000;                // where each curve bottoms out

// Resampled against Re/dip, so that blending two roughnesses moves the crisis instead of making two of them.
const CD_STEP = 0.02, CD_N = 256;
function resample(pts, dip) {
  const out = new Float64Array(CD_N + 1);
  for (let i = 0, k = 0; i <= CD_N; i++) {
    const re = i * CD_STEP * dip / 1e4;
    while (k + 4 < pts.length && pts[k + 2] < re) k += 2;
    out[i] = pts[k + 1] + (pts[k + 3] - pts[k + 1]) * (re - pts[k]) / (pts[k + 2] - pts[k]);
  }
  return out;
}
const CD_A = resample(ROUGH, DIP_ROUGH), CD_B = resample(FINE, DIP_FINE);

export function dragCd(re, q) {
  const u = q > 0.5 ? (q - 0.5) * 2 : 0;
  let s = re / (DIP_ROUGH + (DIP_FINE - DIP_ROUGH) * u) / CD_STEP;
  if (s > CD_N - 1) s = CD_N - 1;
  const i = Math.floor(s), f = s - i;
  const a = CD_A[i] + (CD_A[i + 1] - CD_A[i]) * f;
  return a + (CD_B[i] + (CD_B[i + 1] - CD_B[i]) * f - a) * u;
}

// ------------------------------------------------------------------ flight

let ax = 0, ay = 0, az = 0;                                // answer of accel(), kept here so nothing is allocated

function accel(b, vx, vy, vz, wind, rho, nu) {
  const ux = vx - wind.x, uy = vy - wind.y, uz = vz - wind.z;
  const v = Math.sqrt(ux * ux + uy * uy + uz * uz);
  ax = 0; ay = -G; az = 0;
  if (v < 1e-9) return;
  const k = 0.5 * rho * PI * b.body * b.body / b.mass;     // times v squared = acceleration per unit of coefficient
  const d = k * v * dragCd(2 * b.body * v / nu, b.q) * b.shape;
  ax -= d * ux; ay -= d * uy; az -= d * uz;
  // Magnus: along spin x velocity. Lift coefficient from Sawicki, Hubbard & Stronge (2003), checked by Nathan (2006).
  const cx = b.wy * uz - b.wz * uy, cy = b.wz * ux - b.wx * uz, cz = b.wx * uy - b.wy * ux;
  const c = Math.sqrt(cx * cx + cy * cy + cz * cz);
  if (c < 1e-9) return;
  const S = b.body * c / (v * v);                          // only the spin across the flight counts
  const cl = S < 0.1 ? 1.5 * S : S < 1 ? 0.09 + 0.6 * S : 0.69;
  const l = k * cl * v * v / c;
  ax += l * cx; ay += l * cy; az += l * cz;
}

const STILL = { x: 0, y: 0, z: 0 };

// One fixed step. `wind` is what windAt() filled in (it also carries the air's density and viscosity).
export function stepBall(b, dt, wind) {
  const w = wind || STILL, rho = w.rho || RHO0, nu = w.nu || NU0;
  const x0 = b.vx, y0 = b.vy, z0 = b.vz;
  // Heun's method: exact for plain gravity, second order for the air
  accel(b, x0, y0, z0, w, rho, nu);
  const bx = ax, by = ay, bz = az;
  accel(b, x0 + bx * dt, y0 + by * dt, z0 + bz * dt, w, rho, nu);
  b.vx = x0 + 0.5 * (bx + ax) * dt;
  b.vy = y0 + 0.5 * (by + ay) * dt;
  b.vz = z0 + 0.5 * (bz + az) * dt;
  b.x += 0.5 * (x0 + b.vx) * dt;
  b.y += 0.5 * (y0 + b.vy) * dt;
  b.z += 0.5 * (z0 + b.vz) * dt;
  b.age++;

  const ux = b.vx - w.x, uy = b.vy - w.y, uz = b.vz - w.z;
  const v2 = ux * ux + uy * uy + uz * uz, v = Math.sqrt(v2), r2 = b.body * b.body;

  // Spin dies slowly (Smits & Smith and Tavares, golf balls, scaled by mass over radius squared as Nathan does)
  const keep = 1 - 0.094 * rho * r2 * v / b.mass * dt;     // pi * 0.012 / 0.4
  b.wx *= keep; b.wy *= keep; b.wz *= keep;

  // The wind of flight brushes loose snow off
  const lost = b.shed * v2 / 625 * dt;
  b.mass *= 1 - lost;
  b.body *= 1 - lost / 3;
  b.radius *= 1 - lost / 3;

  // Pulled apart by the pressure difference front to back and by its own spin. A weak ball lasts only a moment.
  const density = b.mass / (4 / 3 * PI * r2 * b.body);
  const spin2 = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz;
  const stress = 0.75 * rho * v2 + 0.35 * density * spin2 * r2;
  if (stress > b.cohesion) {
    b.strain += (stress / b.cohesion - 1) * dt;
    if (b.strain > b.limit) b.burst = true;
  }
}

// ------------------------------------------------------------------ wind

const smooth = (t) => t * t * (3 - 2 * t);

// Value noise in [-1, 1] on an integer lattice
function noise(x, y, z, salt) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = smooth(x - xi), fy = smooth(y - yi), fz = smooth(z - zi);
  const a = hash4(xi, yi, zi, salt), b = hash4(xi + 1, yi, zi, salt);
  const c = hash4(xi, yi + 1, zi, salt), d = hash4(xi + 1, yi + 1, zi, salt);
  const e = hash4(xi, yi, zi + 1, salt), f = hash4(xi + 1, yi, zi + 1, salt);
  const g = hash4(xi, yi + 1, zi + 1, salt), h = hash4(xi + 1, yi + 1, zi + 1, salt);
  const p = a + (b - a) * fx, q = c + (d - c) * fx, r = e + (f - e) * fx, s = g + (h - g) * fx;
  const lo = p + (q - p) * fy, hi = r + (s - r) * fy;
  return (lo + (hi - lo) * fz) / 2147483647.5 - 1;
}

// Logarithmic wind profile over snow (roughness length 5 mm), 1 at a height of 2 m
const LOG_Y = [0, 0.1, 0.5, 1, 2, 5, 10, 20], LOG_F = [0.3, 0.5, 0.769, 0.884, 1, 1.153, 1.269, 1.384];
function profile(y) {
  if (!(y > 0)) return 0.3;
  if (y >= 20) return 1.384;
  let i = 0;
  while (y >= LOG_Y[i + 1]) i++;
  return LOG_F[i] + (LOG_F[i + 1] - LOG_F[i]) * (y - LOG_Y[i]) / (LOG_Y[i + 1] - LOG_Y[i]);
}

// level.wind = { x, z: mean m/s at 2 m; gust: strongest extra m/s in a gust; turb: size of small eddies, m/s }. storm 0..1.
export function windAt(level, tick, x, y, z, storm, out) {
  const w = level && level.wind, seed = (level && level.seed | 0) || 0;
  const st = clamp01(storm), t = tick / TICK;
  let mx = (w && w.x) || 0, mz = (w && w.z) || 0;
  let mean = Math.sqrt(mx * mx + mz * mz);
  if (mean > 0.05) { mx /= mean; mz /= mean; } else { mx = seed & 1 ? 1 : -1; mz = 0; mean = 0; }
  const carry = mean + 2;
  mean += 5 * st;
  const gust = ((w && w.gust) || 0) + 3.5 * st, turb = ((w && w.turb) || 0) + 1.2 * st;
  // Gusts are patches some 16 m across, carried along by the wind. Their speed must not depend on the storm: hours of
  // drift times a changing speed would whip the whole pattern past in a moment.
  const px = x - mx * carry * t, pz = z - mz * carry * t;
  const n = noise(px / 16, t / 5, pz / 16, seed + 1);
  const g = gust * (n > 0 ? n : 0.4 * n);
  // The whole wind veers slowly, up to 14 degrees either way, 24 in a storm
  const veer = (0.25 + 0.2 * st) * noise(t / 9, 0.5, 0.5, seed + 2);
  const f = profile(y), along = (mean + g) * f, side = along * veer;
  const ex = px / 4, ey = y / 4 + t / 2.5, ez = pz / 4;
  const e = turb * f;
  out.x = mx * along - mz * side + e * noise(ex, ey, ez, seed + 3);
  out.y = 0.5 * e * noise(ex, ey, ez, seed + 4);
  out.z = mz * along + mx * side + e * noise(ex, ey, ez, seed + 5);
  const c = level && level.tempC;
  if (out.tempC !== c || !out.rho) {                       // the air itself, worked out once per out object
    out.tempC = c;
    out.rho = airDensity(Number.isFinite(c) ? c : -8);
    out.nu = airViscosity(Number.isFinite(c) ? c : -8);
  }
  return out;
}

// ------------------------------------------------------------------ impact

const PACKED_MAX = 700;                                    // kg/m3 that a hard blow squeezes snow to: a guess inside Mellor's shock data

// For effects only. energy in joules; splat 0..1 how completely it bursts; stick 0..1 share that stays on the surface.
export function impact(ball, nx, ny, nz, targetKind) {
  const v2 = ball.vx * ball.vx + ball.vy * ball.vy + ball.vz * ball.vz, v = Math.sqrt(v2);
  const vn = Math.abs(ball.vx * nx + ball.vy * ny + ball.vz * nz);
  const energy = 0.5 * ball.mass * v2;
  const density = ball.mass / (4 / 3 * PI * ball.body * ball.body * ball.body);
  // Plane-wave impact (Mellor): stress = rho v^2 / (1 - rho/rhoMax). Snow targets give way and halve it.
  const give = targetKind === 'ground' || targetKind === 'wall' ? 0.5 : targetKind === 'player' ? 0.7 : 1;
  const stress = density * vn * vn / (1 - density / PACKED_MAX) * give;
  const over = stress / (8 * ball.cohesion);
  const splat = clamp01(over / (over + 0.5) + 0.1);
  const glance = v > 1e-6 ? vn / v : 1;
  // Soft balls stick, ice does not; a glancing blow or a ceiling leaves less behind
  const stick = clamp01((0.95 - 0.8 * ball.q * ball.q) * (0.25 + 0.75 * glance) * (ny < -0.5 ? 0.5 : 1));
  return { energy, splat, stick, fragments: Math.round(5 + 34 * splat * (0.35 + 0.65 * clamp01(vn / 25))) };
}

// ------------------------------------------------------------------ aiming, for bots

const probeWind = { x: 0, y: 0, z: 0, rho: 0, nu: 0, tempC: undefined };
let missY = 0, missSide = 0, passT = 0, passD = 0, passBurst = false;    // answer of fly()

// Flies a real ball along (hx, hz) and notes by how much it misses, up and sideways, at the moment it comes level with the
// moving target. "Level" is measured along (dx, dz). False if it lands well short or never gets there.
function fly(from, hx, hz, pitch, speed, target, vx, vy, vz, dx, dz, q, level, tick, storm) {
  const cp = Math.cos(pitch);
  const b = makeBall({ x: from.x, y: from.y, z: from.z, vx: hx * cp * speed, vy: Math.sin(pitch) * speed, vz: hz * cp * speed, q, seed: 1 });
  const dt = 1 / 20, every = storm > 0.1 || pitch > 0.6 ? 1 : 2, floor = Math.min(from.y, target.y) - 6;
  let s0 = (b.x - target.x) * dx + (b.z - target.z) * dz, y0 = b.y - target.y, c0 = (b.x - target.x) * dz - (b.z - target.z) * dx;
  for (let i = 0; i < 120; i++) {
    if (i % every === 0) windAt(level, tick + i * 3, b.x, b.y, b.z, storm, probeWind);
    stepBall(b, dt, probeWind);
    const t = (i + 1) * dt, rx = b.x - target.x - vx * t, rz = b.z - target.z - vz * t;
    const s1 = rx * dx + rz * dz, c1 = rx * dz - rz * dx, y1 = b.y - target.y - vy * t;
    if (s1 >= 0) {
      const f = s1 > s0 ? -s0 / (s1 - s0) : 1;
      missY = y0 + (y1 - y0) * f; missSide = c0 + (c1 - c0) * f; passT = (i + f) * dt; passBurst = b.burst;
      passD = (b.x - from.x) * dx + (b.z - from.z) * dz;
      return true;
    }
    if (b.y < floor) return false;
    s0 = s1; y0 = y1; c0 = c1;
  }
  return false;
}

// Yaw and pitch that bring the ball to a target moving at targetVel, wind included. null when it is out of reach.
// opts (optional): { storm: 0..1, lob: true for the high arc }. `burst` in the answer: the ball would fall apart on the way.
export function solveAim(from, target, targetVel, q, charge, level, tick, opts) {
  const speed = throwSpeed(q, charge), storm = (opts && opts.storm) || 0, lob = !!(opts && opts.lob);
  const vx = (targetVel && targetVel.x) || 0, vy = (targetVel && targetVel.y) || 0, vz = (targetVel && targetVel.z) || 0;
  // First guess: where the target will be, and the arc without air
  const h = target.y - from.y, v2 = speed * speed;
  let dx = 0, dz = 0, dist = 0, pitch = 0, time = 0;
  for (let i = 0; i < 3; i++) {
    dx = target.x + vx * time - from.x; dz = target.z + vz * time - from.z;
    dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.3) return { yaw: Math.atan2(dx, dz), pitch: h > 0 ? 1.4 : -1.4, time: Math.abs(h) / speed, burst: false };
    const disc = v2 * v2 - G * (G * dist * dist + 2 * h * v2), root = disc > 0 ? Math.sqrt(disc) : 0;
    pitch = Math.min(1.5, Math.atan((v2 + (lob ? root : -root)) / (G * dist)));
    time = dist / (speed * Math.cos(pitch));
  }
  dx /= dist; dz /= dist;
  let yaw = Math.atan2(dx, dz), lastPitch = NaN, lastY = 0, steep = 0;
  // Fly it, look by how much it missed, correct, fly again. Usually three or four flights.
  for (let i = 0; i < 16; i++) {
    if (!fly(from, Math.sin(yaw), Math.cos(yaw), pitch, speed, target, vx, vy, vz, dx, dz, q, level, tick, storm)) {
      pitch += lob ? -0.08 : 0.08;                         // fell short
    } else {
      if (Math.abs(missY) < 0.025 && Math.abs(missSide) < 0.025) return { yaw: turn(yaw), pitch, time: passT, burst: passBurst };
      // How fast the height at the target changes with pitch: from the last two flights, at first from the arc without air
      const cp = Math.cos(pitch), ve = passD / (passT * cp);
      let rise = Math.abs(pitch - lastPitch) > 0.004 ? (missY - lastY) / (pitch - lastPitch)
        : passD / (cp * cp) * (1 - G * passD * Math.tan(pitch) / (ve * ve));
      if (lob ? rise > -passD : rise < passD * 0.2) rise = lob ? -passD : passD * 0.2;
      const most = lob ? 0.06 : 0.15;
      lastPitch = pitch; lastY = missY;
      pitch -= Math.max(-most, Math.min(most, missY / rise));
      yaw -= Math.atan(missSide / passD);
      if (pitch > 1.5) { pitch = 1.5; if (++steep > 2) return null; }   // so close that it would have to go straight up
    }
    if (lob ? pitch < 0.6 : pitch > 0.85) return null;     // past the best angle and still short
  }
  return null;
}

const turn = (a) => (a > PI ? a - 2 * PI : a < -PI ? a + 2 * PI : a);
