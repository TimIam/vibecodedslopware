// Flight models. Plain numbers in, plain numbers out, so the bot can fly them in Node.
// Heading follows three.js: yaw 0 faces -z, forward = (-sin yaw, 0, -cos yaw).
// Input: { roll -1..1 (right +), pitch -1..1 (nose up / pull +), thrust 0..1, ease 0..1, action bool }.

export const G = 9.81;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, t, rate, dt) => v + clamp(t - v, -rate * dt, rate * dt);

export const SPECS = {
  glider: { name: 'Hang glider', vs: 7.5, cd: .0062, ci: 62, maxBank: .75, bankRate: 1.3, pitchRate: .7, trim: -.09, thrust: 0 },
  plane: { name: 'Gull 150', vs: 21, cd: .0017, ci: 560, maxBank: 1.0, bankRate: 1.8, pitchRate: .55, trim: 0, thrust: 5.2 },
  jetpack: { name: 'Rocket belt', fuel: 100 },
  skydiver: { name: 'Parachute' },
};

export function makeCraft(kind, s) {
  const c = {
    kind, x: s.x, y: s.y, z: s.z, yaw: s.yaw || 0,
    vx: 0, vy: 0, vz: 0,
    v: s.v ?? 0, gamma: s.gamma ?? 0, bank: 0, pitch: 0,
    throttle: s.throttle ?? 0, fuel: s.fuel ?? 100, onGround: !!s.onGround,
    phase: kind === 'skydiver' ? 'freefall' : 'fly', phaseT: 0, u: 0, brake: 0, stall: 0,
  };
  if (kind === 'skydiver') { c.vx = s.vx ?? 0; c.vz = s.vz ?? 0; c.vy = s.vy ?? -4; }
  if (kind === 'glider' || kind === 'plane') syncVel(c);
  return c;
}

function syncVel(c) {
  const ch = Math.cos(c.gamma) * c.v;
  c.vx = -Math.sin(c.yaw) * ch; c.vz = -Math.cos(c.yaw) * ch; c.vy = Math.sin(c.gamma) * c.v;
}

// env: { wind: [wx, wz], lift(x, y, z) -> vertical air m/s, groundY: ground height below }
export function stepCraft(c, inp, env, dt) {
  const [wx, wz] = env.wind;
  const lift = env.lift(c.x, c.y, c.z);
  if (c.kind === 'glider' || c.kind === 'plane') wing(c, inp, env, lift, dt);
  else if (c.kind === 'jetpack') jet(c, inp, dt);
  else sky(c, inp, lift, dt);
  // Wind drifts anything airborne; a rolling plane is held by its wheels.
  const drift = c.onGround ? 0 : 1;
  c.x += (c.vx + wx * drift) * dt;
  c.z += (c.vz + wz * drift) * dt;
  c.y += c.vy * dt;
}

function wing(c, inp, env, lift, dt) {
  const S = SPECS[c.kind];
  if (c.kind === 'plane') c.throttle = clamp(c.throttle + (inp.thrust - inp.ease) * .6 * dt, 0, 1);
  if (c.onGround) return roll(c, inp, S, dt);
  const stalled = c.v < S.vs;
  c.stall = stalled ? Math.min(1, c.stall + dt * 2) : Math.max(0, c.stall - dt * 2);
  c.bank = approach(c.bank, inp.roll * S.maxBank * (1 - .5 * c.stall), S.bankRate, dt);
  const ground = c.y - env.groundY;
  if (inp.pitch) c.gamma += inp.pitch * S.pitchRate * dt * (inp.pitch > 0 ? 1 - c.stall : 1);
  else c.gamma = approach(c.gamma, S.trim, .25, dt);
  // Lift can only bend the path so hard: slow wings can't pull up.
  const pullMax = (c.v * c.v) / (S.vs * S.vs) * 1.9 - 1;
  if (pullMax < .2 && c.gamma > -1) c.gamma -= (.2 - pullMax) * .9 * dt;
  if (stalled) c.gamma -= (S.vs - c.v) * .12 * dt + .35 * dt;
  c.gamma = clamp(c.gamma, -1.25, .75);
  const turn = Math.tan(c.bank);
  // Ground effect: a cushion in the last few metres.
  const ge = ground < 8 ? .55 + .45 * ground / 8 : 1;
  const drag = S.cd * c.v * c.v + S.ci * ge * (1 + turn * turn) / Math.max(c.v * c.v, 9);
  c.v = Math.max(1, c.v + (S.thrust * c.throttle - G * Math.sin(c.gamma) - drag) * dt);
  c.yaw -= G * turn / Math.max(c.v, 4) * dt;
  syncVel(c);
  c.vy += lift;
  c.pitch = c.gamma + (c.kind === 'glider' ? .08 : .05) + c.stall * .2;
}

// Plane rolling on the ground: brakes when throttle is idle, lifts off past rotation speed.
function roll(c, inp, S, dt) {
  c.bank = approach(c.bank, 0, 2, dt); c.gamma = 0;
  const brake = c.throttle < .08 ? 3.2 : .35;
  c.v = Math.max(0, c.v + (S.thrust * c.throttle - brake - S.cd * c.v * c.v) * dt);
  c.yaw -= inp.roll * .35 * Math.min(1, c.v / 10) * dt;
  c.pitch = approach(c.pitch, inp.pitch > 0 && c.v > S.vs * 1.1 ? .12 : 0, .5, dt);
  if (c.pitch > .1 && c.v > S.vs * 1.15) { c.onGround = false; c.gamma = .08; c.y += .3; }
  syncVel(c); c.vy = c.onGround ? 0 : c.vy;
}

function jet(c, inp, dt) {
  const burn = c.fuel > 0;
  const level = !burn ? 0 : inp.thrust ? 1.55 : inp.ease ? .93 : .3;
  c.fuel = Math.max(0, c.fuel - (inp.thrust ? 2.4 : inp.ease ? 1.15 : .3) * dt);
  c.pitch = approach(c.pitch, -inp.pitch * .42, 1.6, dt); // lean forward on push
  c.bank = approach(c.bank, inp.roll * .3, 2, dt);
  c.yaw -= inp.roll * 1.5 * dt;
  const a = level * G, f = Math.sin(c.pitch);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  c.vx += (a * f * fx - .32 * c.vx) * dt;
  c.vz += (a * f * fz - .32 * c.vz) * dt;
  c.vy += (a * Math.cos(c.pitch) - G - .4 * c.vy) * dt;
  c.v = Math.hypot(c.vx, c.vz);
}

function sky(c, inp, lift, dt) {
  c.phaseT += dt;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  if (c.phase === 'freefall') {
    if (inp.action && c.phaseT > .4) { c.phase = 'deploy'; c.phaseT = 0; c.u = Math.hypot(c.vx, c.vz); return sky(c, { ...inp, action: false }, lift, 0); }
    const track = Math.max(0, -inp.pitch), arch = Math.max(0, inp.pitch);
    const term = 52 - 8 * arch + 4 * track;
    c.yaw -= inp.roll * 1.7 * dt;
    const hv = 6 + 26 * track;
    c.vx += (fx * hv - c.vx) * dt / 1.4;
    c.vz += (fz * hv - c.vz) * dt / 1.4;
    c.vy += (-G + G * (c.vy * c.vy) / (term * term) * Math.sign(-c.vy)) * dt;
    c.pitch = approach(c.pitch, -1.2 + track * .5 - arch * .2, 1.5, dt);
    c.bank = approach(c.bank, inp.roll * .5, 2, dt);
  } else if (c.phase === 'deploy') {
    // The canopy snatches you upright over about two seconds.
    const k = Math.min(1, dt * 1.6);
    c.vy += (-6 - c.vy) * k;
    c.vx += (fx * 9 - c.vx) * k; c.vz += (fz * 9 - c.vz) * k;
    c.pitch = approach(c.pitch, 0, 1.2, dt);
    if (c.phaseT > 2) { c.phase = 'canopy'; c.u = 9; }
  } else {
    // Canopy flight. Brakes slow you; a quick flare trades forward speed for a soft touchdown.
    c.brake = approach(c.brake, Math.max(0, inp.pitch), 4, dt);
    const push = Math.max(0, -inp.pitch);
    const uT = 10 - 6.5 * c.brake + 2.5 * push;
    const before = c.u;
    c.u = approach(c.u, uT, c.u > uT ? 4.5 : 1.8, dt);
    const shed = Math.max(0, before - c.u) / Math.max(dt, 1e-6);
    const sink = 4.6 + 1.6 * c.brake + 1.2 * push - .7 * shed;
    c.yaw -= inp.roll * (.75 + .4 * c.brake) * dt;
    c.vx = fx * c.u; c.vz = fz * c.u;
    c.vy = approach(c.vy, -Math.max(.6, sink) + lift * .7, 9, dt);
    c.bank = approach(c.bank, inp.roll * .35, 1.5, dt);
    c.pitch = approach(c.pitch, -c.brake * .25, 1, dt);
  }
  c.v = Math.hypot(c.vx, c.vz);
}

export function speedOf(c) { return Math.hypot(c.vx, c.vy, c.vz); }
