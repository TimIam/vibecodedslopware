// Flight models. Plain numbers in, plain numbers out, so the bot can fly them in Node.
// Heading follows three.js: yaw 0 faces -z, forward = (-sin yaw, 0, -cos yaw).
// Input: { roll -1..1 (right +), pitch -1..1 (nose up / pull +), thrust 0..1, ease 0..1, action bool }.
//
// The nose and the path are separate things. Controls turn the nose; the angle
// between the nose and the oncoming air makes lift and drag; those forces bend
// the path. Nothing sets a velocity directly. Sources for the numbers:
//   plane     JSBSim c172x lift, drag, stall and ground-effect tables, scaled to a 150
//   canopy    XCSoar's paraglider polars, ParaDrone's 12 m/s and 3 m/s sink, and student canopy sizes
//   stall     attached and separated flow blended, as in gasgiant/Aircraft-Physics
//   freefall  belly 54 m/s, head down about 80 m/s, tracking suit glide about 1:1

import { World, Body, Vec3 } from '../cannon.module.js';

export const G = 9.81;
export const MAX_TILT = 82*Math.PI/180;
export const JUMP_SPEED = 38;
// How long tipping back holds at flat before it carries on into the other tilt.
export const FLAT_HOLD = .4;
const RHO = 1.2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, t, rate, dt) => v + clamp(t - v, -rate * dt, rate * dt);
// First-order lag that behaves the same at any step length.
const ease = (v, t, tau, dt) => t + (v - t) * Math.exp(-dt / tau);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// cl = cl0 + slope * alpha up to clMax, cd = cd0 + k * cl^2.
// trim: the speed it settles at hands off (glider), or won't drop below (plane).
export const SPECS = {
  glider: {
    name: 'Hang glider', mass: 105, area: 15.8, span: 9.8, wingY: 2.8,
    cl0: .55, slope: 4, clMax: 1.6, cd0: .044, k: .07, side: .5,
    trim: 11, pitchRate: .55, pitchLag: .22, noseUp: .6, noseDown: -.85,
    maxBank: .78, bankRate: .95, bankLag: .28, deep: -.03, give: 2.6,
  },
  plane: {
    name: 'Gull 150', mass: 660, area: 14.8, span: 10.2, wingY: 1.5,
    cl0: .25, slope: 5.1, clMax: 1.47, cd0: .032, k: .07, side: .35,
    trim: 28, pitchRate: .6, pitchLag: .2, noseUp: .6, noseDown: -.8,
    maxBank: 1.0, bankRate: 1.25, bankLag: .2, deep: .02, give: 1.3,
    static: 3.6, power: 125, // thrust per kg standing still; watts of thrust per kg
  },
  jetpack: { name: 'Rocket belt', mass: 118, fuel: 100, drag: .018, lean: .42 },
  skydiver: { name: 'Parachute', mass: 100, area: 22.3, cl: .546, cd: .21, belly: 54, maxBank: .76 },
};
// q: dynamic pressure per kg at 1 m/s. vs: 1 g stall speed. stallAt: angle of attack at clMax.
for (const s of [SPECS.glider, SPECS.plane]) {
  s.q = RHO * s.area / (2 * s.mass);
  s.vs = Math.sqrt(G / (s.q * s.clMax));
  s.stallAt = (1.2 * s.clMax - s.cl0) / s.slope;
}
SPECS.skydiver.q = RHO * SPECS.skydiver.area / (2 * SPECS.skydiver.mass);

// Cannon integrates the centre of mass in metres, seconds and kg. Attitude is
// ours, and the island's height sampler and landing rules live in Run.
const dynamics = new WeakMap();

export function makeCraft(kind, s, wind = [0,0]) {
  const c = {
    kind, x: s.x, y: s.y, z: s.z, yaw: s.yaw || 0,
    vx: 0, vy: 0, vz: 0,
    v: s.v ?? 0, gamma: s.gamma ?? 0, bank: 0, pitch: 0, alpha: 0,
    pitchRate: 0, bankRate: 0, yawRate: 0, surge: 0,
    throttle: s.throttle ?? 0, fuel: s.fuel ?? 100, burn: 0, onGround: !!s.onGround, rotation: 0,
    phase: kind === 'skydiver' ? 'freefall' : 'fly', phaseT: 0, brake: 0, stall: 0,
  };
  if (kind === 'skydiver') {
    // Out of the door at the jump plane's own speed.
    c.vx = s.vx ?? -Math.sin(c.yaw)*JUMP_SPEED;
    c.vz = s.vz ?? -Math.cos(c.yaw)*JUMP_SPEED;
    c.vy = s.vy ?? 0;
    c.pitch = -Math.PI/2; // belly to earth
    c.tiltForward = c.tiltRight = 0;
  }
  if (kind === 'glider' || kind === 'plane') {
    const ch = Math.cos(c.gamma) * c.v;
    c.vx = -Math.sin(c.yaw) * ch; c.vz = -Math.cos(c.yaw) * ch; c.vy = Math.sin(c.gamma) * c.v;
    if (!c.onGround && c.v) {
      // Start with the nose where it has to be to carry the weight at this speed.
      const p = SPECS[kind];
      c.alpha = clamp((G/(p.q*c.v*c.v) - p.cl0)/p.slope, -.05, p.stallAt*.8);
      c.pitch = c.gamma + c.alpha;
    }
  }
  if (!c.onGround && kind !== 'jetpack') { c.vx += wind[0]; c.vz += wind[1]; }
  const world = new World({ gravity:new Vec3(0, -G, 0) });
  const body = new Body({ mass:SPECS[kind].mass, fixedRotation:true, linearDamping:0 });
  world.addBody(body);
  dynamics.set(c, { world, body });
  return c;
}

// env: { wind: [x, z], lift(x, y, z) -> rising air m/s, groundY, grade: uphill slope along the wheels }
export function stepCraft(c, input, env, dt) {
  const { world, body } = dynamics.get(c);
  body.position.set(c.x, c.y, c.z);
  body.velocity.set(c.vx, c.vy, c.vz);
  const wx = env.wind[0], wz = env.wind[1], up = env.lift(c.x,c.y,c.z);
  const model = c.kind === 'jetpack' ? belt
    : c.kind === 'skydiver' ? (c.phase === 'freefall' ? fall : canopy)
      : c.onGround ? wheels : wing;
  // Forces act on air-relative velocity. Evaluate them halfway through the step:
  // sampling only at the start feeds energy into every turn and pull-up.
  const air = { x: c.vx - wx, y: c.vy - up, z: c.vz - wz };
  // In the air the Gull's three tyres can still meet the ground, one at a time.
  // Rolling, the tyres are already down and turning: lifting off is not a touchdown.
  if (c.kind === 'plane' && c.onGround && !c.legs?.rolling) c.legs = Object.assign(GEAR.map(() => ({ h: null, spin: 1, on: true })), { rolling: true });
  const legs = c.kind === 'plane' && !c.onGround ? gear(c, env, dt) : null;
  c.gear = legs;
  const flown = model(c, input, dt, air, env);
  const forceAt = legs ? v => { const f = flown(v); return { x: f.x + legs.x, y: f.y + legs.y, z: f.z + legs.z }; } : flown;
  const a = forceAt(air), half = dt / 2;
  const f = forceAt({ x: air.x + a.x*half, y: air.y + (a.y - G)*half, z: air.z + a.z*half });
  body.force.set(f.x*body.mass, f.y*body.mass, f.z*body.mass);
  world.step(dt);
  c.x = body.position.x; c.y = body.position.y; c.z = body.position.z;
  c.vx = body.velocity.x; c.vy = body.velocity.y; c.vz = body.velocity.z;

  if ((c.kind === 'plane' || c.kind === 'glider') && !c.onGround) {
    const y = c.vy - up, level = Math.hypot(c.vx - wx, c.vz - wz), speed = Math.hypot(level, y);
    // Change of airspeed, which a pilot feels and reacts to before the needle moves.
    c.surge = ease(c.surge, (speed - Math.hypot(air.x, air.y, air.z)) / dt, .12, dt);
    c.v = speed;
    c.gamma = Math.atan2(y, level);
  } else c.v = Math.hypot(c.vx, c.vz);
}

// Body axes for a yaw, pitch and right bank (the same order the models are drawn in).
function axes(yaw, pitch, bank) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), sb = Math.sin(bank), cb = Math.cos(bank);
  return {
    nose: { x: -sy*cp, y: sp, z: -cy*cp },
    up: { x: sy*sp*cb + cy*sb, y: cp*cb, z: cy*sp*cb - sy*sb },
    right: { x: cy*cb - sy*sp*sb, y: -cp*sb, z: -sy*cb - cy*sp*sb },
  };
}
const dot = (a, b) => a.x*b.x + a.y*b.y + a.z*b.z;

// JSBSim's ground-effect tables against wing height over span: [height, lift, induced drag].
const CUSHION = [[0,1.2,.48],[.1,1.127,.515],[.15,1.09,.629],[.2,1.073,.709],[.3,1.046,.815],[.5,1.019,.928],[.8,1.004,1],[1.1,1,1]];
function cushion(h) {
  if (h >= 1.1) return [1, 1];
  let i = 1;
  while (CUSHION[i][0] < h) i++;
  const [a, b] = [CUSHION[i-1], CUSHION[i]], t = clamp((h - a[0])/(b[0] - a[0]), 0, 1);
  return [a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t];
}

// Lift and drag coefficients. The curve bends over as it nears clMax, then the
// flow lets go and the wing behaves like a flat plate.
export function coefficients(s, alpha, stall = 0, [liftGain, induced] = [1, 1]) {
  const knee = .8*s.clMax, line = s.cl0 + s.slope*alpha;
  const over = clamp((line - knee)/(.4*s.clMax), 0, 1);
  const attached = line < knee ? Math.max(-.8, line) : knee + .4*s.clMax*(over - over*over/2);
  const plate = 1.2*Math.sin(2*alpha);
  const cl = (attached*(1 - stall) + plate*stall)*liftGain;
  const cd = s.cd0 + s.k*induced*attached*attached + stall*1.5*Math.sin(alpha)**2;
  return [cl, cd];
}

const thrustOf = (s, c, speed) => s.static ? c.throttle / Math.hypot(1/s.static, speed/s.power) : 0;

// Aerodynamic force per kg on a wing held at this attitude, for any airflow.
function airfoil(c, s, { nose, up, right }, height) {
  const cush = cushion((height + s.wingY)/s.span);
  return v => {
    const speed = Math.max(.01, Math.hypot(v.x, v.y, v.z)), q = s.q*speed*speed;
    const ahead = dot(v, nose), slip = dot(v, right)/speed;
    const [cl, cd] = coefficients(s, Math.atan2(-dot(v, up), ahead), c.stall, cush);
    // Lift is square to the airflow, so take the part of "up" along it away.
    const rise = dot(up, v)/speed, square = Math.max(.05, Math.sqrt(Math.max(0, 1 - rise*rise)));
    const lift = q*cl/square, drag = q*(cd + s.side*slip*slip)/speed, side = q*s.side*slip*4;
    // At idle the propeller is a windmill, and windmills are brakes.
    const pull = thrustOf(s, c, Math.max(0, ahead)) - (s.static ? q*.016*Math.max(0, 1 - 5*c.throttle) : 0);
    const along = k => (up[k] - v[k]/speed*rise)*lift - v[k]*drag - right[k]*side + nose[k]*pull;
    return { x: along('x'), y: along('y'), z: along('z') };
  };
}

function wing(c, input, dt, air, env) {
  const s = SPECS[c.kind];
  if (c.kind === 'plane') c.throttle = clamp(c.throttle + (input.thrust-input.ease)*.6*dt, 0, 1);
  const frame = axes(c.yaw, c.pitch, c.bank);
  const speed = Math.max(1, Math.hypot(air.x, air.y, air.z)), level = Math.max(1, Math.hypot(air.x, air.z));
  c.alpha = Math.atan2(-dot(air, frame.up), dot(air, frame.nose));
  // Flow separates quickly and takes a moment to settle again.
  const loose = smooth(s.stallAt - .03, s.stallAt + .07, c.alpha);
  c.stall = ease(c.stall, loose, loose > c.stall ? .12 : .45, dt);

  // Roll: the stick asks for a bank, and the wing rolls toward it at a rate that needs airspeed.
  const bite = clamp(speed/(1.25*s.vs), .25, 1);
  const bankGoal = input.roll*s.maxBank*(1 - .5*c.stall);
  // Weight on the wheels hands the attitude over to the struts and tyres.
  const legs = c.gear, load = legs?.load || 0;
  c.bankRate = ease(c.bankRate, clamp((bankGoal - c.bank)*2.5, -s.bankRate, s.bankRate)*bite, s.bankLag*(1 + 6*load), dt) + (legs ? legs.roll*dt : 0);
  c.bank += c.bankRate*dt;

  // Pitch: the stick swings the nose. A slow wing has little authority, a fast one a g limit.
  const reach = Math.min(s.pitchRate, 2.8*G/speed)*clamp((speed/s.vs)**2*.75, .15, 1);
  // Nor can it hold the wing far past the stall: full back stick mushes, it doesn't loop.
  const left = clamp((s.stallAt + s.deep - c.alpha)/.15, 0, 1);
  const stick = input.pitch*reach*(input.pitch > 0 ? left : 1);
  // Hands off, both craft look after their speed, as a stable aircraft does. The surge
  // term is the pilot damping out the long porpoise that would otherwise follow.
  const trim = s.trim/Math.sqrt(Math.max(.4, Math.cos(c.bank)));
  let steady = .5*(speed - trim)/trim + .9*c.surge/G;
  // With speed to spare the Gull's pilot holds level; short of speed, the nose comes down.
  // Just off the ground with the power up, they hold a climb instead.
  const height = env.groundY === undefined ? 1e3 : c.y - env.groundY;
  if (c.kind === 'plane') steady = Math.min(steady, .9*((c.throttle > .7 && height < 30 ? .08 : 0) - c.gamma));
  let rate = stick + (1 - Math.abs(input.pitch))*clamp(steady, -.3, .3);
  // Past the stall the wing pitches itself back toward the airflow: the stall break.
  rate -= 8*Math.max(0, c.alpha - s.stallAt - .02);
  // And a pilot holding the nose up gives some back as the speed runs out of a zoom.
  if (input.pitch > 0) rate += input.pitch*Math.min(0, s.give*(c.surge/G + .12));
  rate = clamp(rate, (s.noseDown - c.pitch)*3, (s.noseUp - c.pitch)*3);
  c.pitchRate = ease(c.pitchRate, rate, s.pitchLag*(1 + 1.5*load), dt) + (legs ? legs.pitch*dt : 0);
  c.pitch += c.pitchRate*dt;

  // Yaw: the fin keeps the nose in the airflow while the banked lift turns the path.
  const force = airfoil(c, s, frame, height)(air);
  const turn = (air.x*force.z - air.z*force.x)/(level*level);
  const slip = Math.atan2(dot(air, frame.right), Math.abs(dot(air, frame.nose)) + .01);
  c.yawRate = ease(c.yawRate, turn + clamp(slip, -.6, .6)*2.4*bite, .08*(1 + 10*load), dt) + (legs ? legs.yaw*dt : 0);
  c.yaw -= c.yawRate*dt;
  return airfoil(c, s, axes(c.yaw, c.pitch, c.bank), height);
}

// The Gull's undercarriage: spring-steel mains either side and a nosewheel on an oleo,
// measured from the point on the ground line under the centre of mass. k and damp are
// per kg of aeroplane: the mains settle about 4 cm under the weight and, lightly
// damped, a firm arrival bounces. Inertias per kg (m²) are the c172x's, scaled.
export const GEAR = [
  { id: 'L', lat: -1.15, fwd: -.25, k: 100, damp: 1.9 },
  { id: 'R', lat: 1.15, fwd: -.25, k: 100, damp: 1.9 },
  { id: 'N', lat: 0, fwd: 1.65, k: 40, damp: 1.2 },
];
const INERTIA = { roll: 1.1, pitch: 1.6, yaw: 2.4 }, CG_HEIGHT = 1.1;
const ROLLING = .03, SPIN_UP = .55, SIDE_GRIP = .75;

// Spring, damper and tyre forces per kg on the airframe, and the turning they cause.
// A wheel that meets the ground first drags back and sideways on its own side: land
// on the left wheel and the nose swings left while the left strut throws the right
// wheel down onto the runway.
function gear(c, env, dt) {
  const frame = axes(c.yaw, c.pitch, c.bank), floor = env.floor || (() => env.groundY ?? -1e9);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  const prev = c.legs || (c.legs = GEAR.map(() => ({ h: null, spin: 0, on: false })));
  prev.rolling = false;
  const out = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0, load: 0, hits: [], wheels: [] };
  GEAR.forEach((w, i) => {
    const p = prev[i];
    const ox = frame.right.x*w.lat + frame.nose.x*w.fwd, oz = frame.right.z*w.lat + frame.nose.z*w.fwd;
    const oy = frame.right.y*w.lat + frame.nose.y*w.fwd;
    const h = c.y + oy - floor(c.x + ox, c.z + oz);
    const rate = p.h === null ? 0 : (h - p.h)/dt;
    p.h = h;
    out.wheels.push(h);
    if (h >= 0) { p.on = false; p.spin = 0; return; }
    if (!p.on) out.hits.push({ id: w.id, speed: Math.max(0, -rate) });
    p.on = true;
    const n = Math.max(0, -h*w.k - rate*w.damp);
    // A stopped tyre meeting a fast runway skids until it spins up.
    p.spin = Math.min(1, p.spin + dt/.2);
    const ahead = c.vx*fx + c.vz*fz;
    const yawing = c.yawRate*w.fwd, sideways = c.vx*rx + c.vz*rz + yawing;
    const back = Math.sign(ahead)*n*(ROLLING + SPIN_UP*(1 - p.spin));
    const side = -n*SIDE_GRIP*Math.tanh(sideways/.6);
    out.x += -fx*back + rx*side; out.z += -fz*back + rz*side; out.y += n;
    out.load += n;
    // Up-forces either side roll it; ahead of or behind the centre of mass they pitch it;
    // tyre drag low down tips the nose forward; drag and side-grip swing the heading.
    out.roll += -n*w.lat/INERTIA.roll;
    out.pitch += (n*w.fwd - back*CG_HEIGHT)/INERTIA.pitch;
    out.yaw += (back*w.lat + side*w.fwd)/INERTIA.yaw;
  });
  out.load = clamp(out.load/G, 0, 1);
  return out;
}

// On the wheels: the same wing, with the tyres carrying whatever it doesn't.
// It leaves the ground when lift beats weight, not at a scripted speed.
function wheels(c, input, dt, air, env) {
  const s = SPECS.plane, slope = Math.atan(env.grade || 0);
  c.throttle = clamp(c.throttle + (input.thrust-input.ease)*.6*dt, 0, 1);
  c.bankRate = c.pitchRate = c.surge = c.gamma = 0;
  c.bank = ease(c.bank, 0, .2, dt);
  c.stall = ease(c.stall, 0, .3, dt);
  const speed = Math.hypot(c.vx, c.vz);
  // Enough air over the tail to lift the nosewheel, up to the tail-strike angle.
  const goal = input.pitch > 0 && speed > .6*s.vs ? .2*input.pitch : 0;
  c.rotation = approach(c.rotation, goal, goal > c.rotation ? .3 : .22, dt);
  c.alpha = c.rotation;
  c.pitch = c.rotation + slope;
  // Nosewheel steering, limited by how hard the tyres can push sideways.
  c.yawRate = input.roll*Math.min(.6*Math.min(1, speed/5), .45*G/Math.max(speed, 1));
  c.yaw -= c.yawRate*dt;
  const foil = airfoil(c, s, axes(c.yaw, c.pitch, c.bank), 0), f = foil(air);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const weight = G*Math.cos(slope) - f.y;
  if (weight <= 0) { c.onGround = false; return foil; }
  const tyres = (c.throttle < .08 ? .34 : .035)*weight;
  const drive = f.x*fx + f.z*fz - G*Math.sin(slope);
  // Tyre drag stops the roll but never pushes it backward.
  const next = Math.max(0, speed + (drive - (speed > .1 ? tyres : clamp(drive, -tyres, tyres)))*dt);
  // The tyres hold it on its heading and the ground holds it up.
  const held = { x: (fx*next - c.vx)/dt, y: G, z: (fz*next - c.vz)/dt };
  return () => held;
}

// Rocket belt: one thrust line along the spine. To go anywhere, or to stop, the
// pilot has to lean. Hands off, they lean against the drift.
function belt(c, input, dt) {
  const s = SPECS.jetpack;
  const level = c.fuel <= 0 ? 0 : input.thrust ? 1.7 : input.ease ? .95 : .3;
  c.fuel = Math.max(0, c.fuel-(input.thrust ? 2.4 : input.ease ? 1.15 : .3)*dt);
  c.burn = ease(c.burn, level, .09, dt);
  const ahead = -c.vx*Math.sin(c.yaw) - c.vz*Math.cos(c.yaw), side = c.vx*Math.cos(c.yaw) - c.vz*Math.sin(c.yaw);
  const free = Math.max(0, 1 - 3*Math.abs(input.pitch));
  const lean = -input.pitch*s.lean + free*clamp(-ahead*.07, -.36, .36);
  const tip = input.roll*.1 + clamp(-side*.1, -.45, .45);
  c.pitchRate = ease(c.pitchRate, clamp((lean - c.pitch)*6, -2.2, 2.2), .06, dt);
  c.bankRate = ease(c.bankRate, clamp((tip - c.bank)*6, -2.2, 2.2), .06, dt);
  c.pitch += c.pitchRate*dt;
  c.bank += c.bankRate*dt;
  c.yawRate = ease(c.yawRate, input.roll*1.7/(1 + Math.abs(ahead)/14), .12, dt);
  c.yaw -= c.yawRate*dt;
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), t = c.burn*G;
  const fwd = t*Math.sin(c.pitch)*Math.cos(c.bank), over = t*Math.sin(c.bank), rise = t*Math.cos(c.pitch)*Math.cos(c.bank);
  return v => {
    const d = s.drag*Math.hypot(v.x, v.y, v.z);
    return { x: -sin*fwd + cos*over - d*v.x, y: rise - d*v.y, z: -cos*fwd - sin*over - d*v.z };
  };
}

// Freefall force per kg for the current body tilt.
function bodyForce(c) {
  // Rotate the downhill direction into world space without turning the jumper.
  const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), f = c.tiltForward, r = c.tiltRight;
  const angle = Math.hypot(f, r), tilt = Math.min(angle, MAX_TILT);
  const dx = (r*cos - f*sin)/(angle || 1), dz = (-r*sin - f*cos)/(angle || 1);
  // A few degrees only drifts; about 35 to 45 degrees is a full track near 1:1.
  // Near vertical, the suit cuts through the air and the glide goes again.
  const vertical = Math.sin(tilt)**2;
  const area = 1 - .56*vertical, ratio = 1.05*Math.sin(2*tilt)**1.5;
  const k = G*area/(SPECS.skydiver.belly**2*Math.hypot(1, ratio));
  return v => {
    // Drag opposes the full relative wind. Lift exchanges downward speed for
    // travel along the tilt, perpendicular to the airflow even in a crosswind.
    const drag = k*Math.hypot(v.x, v.y, v.z), lift = drag*ratio;
    const along = v.x*dx + v.z*dz;
    return { x: -drag*v.x - lift*v.y*dx, y: lift*along - drag*v.y, z: -drag*v.z - lift*v.y*dz };
  };
}

function fall(c, input, dt, air) {
  c.phaseT += dt;
  if (input.action && c.phaseT > .4) {
    c.phase = 'deploy';
    c.phaseT = 0;
    return canopy(c, input, dt, air);
  }
  // Tilt is a two-axis angle from belly-down in the jumper's frame.
  // A centred stick holds the pose. The circular limit also applies to diagonals.
  // Tipping back the other way stops at flat, belly to earth, until that key is let
  // go, or held on for a beat: levelling out is one press, not a guess at how long.
  const lock = c.flatLock || (c.flatLock = { f: 0, r: 0 });
  if (!input.pitch) lock.f = 0;
  if (!input.roll) lock.r = 0;
  if (input.pitch || input.roll) {
    const rate = (Math.PI/2)*dt/Math.max(1, Math.hypot(input.pitch, input.roll));
    const detent = (v, d, axis) => {
      if (lock[axis] > 0) { lock[axis] -= dt; return 0; }
      const next = v + d;
      if (v && Math.sign(next) !== Math.sign(v)) { lock[axis] = FLAT_HOLD; return 0; }
      return next;
    };
    const f = detent(c.tiltForward, -input.pitch*rate, 'f'), r = detent(c.tiltRight, input.roll*rate, 'r');
    const angle = Math.hypot(f, r), fit = angle ? Math.min(angle, MAX_TILT)/angle : 0;
    c.tiltForward = f*fit;
    c.tiltRight = r*fit;
  }
  return bodyForce(c);
}

// Ram-air canopy: a wing on strings. Brakes raise lift and drag together, so a
// flare from full speed holds you up for about a second and then runs out, and
// a hard turn leans the lift over and dives.
const OPENING = 2.2;
function canopy(c, input, dt, air) {
  const s = SPECS.skydiver;
  c.phaseT += dt;
  const opening = c.phase === 'deploy';
  const spread = opening ? Math.min(1, c.phaseT/OPENING)**3 : 1;
  c.brake = ease(c.brake, Math.max(0, input.pitch), .45, dt);
  const dive = Math.max(0, -input.pitch);
  c.bankRate = ease(c.bankRate, clamp((input.roll*s.maxBank*spread - c.bank)*2.6, -1.2, 1.2), .15, dt);
  c.bank += c.bankRate*dt;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  // Until the cells are full it is mostly a bag in the wind: all drag, little lift.
  const shape = opening ? spread*spread : 1;
  const cl = s.cl*(1 + 1.45*c.brake - .3*dive)*shape, cd = s.cd + .55*c.brake**2 + .01*dive + .9*(1 - shape);
  const body = opening ? bodyForce(c) : null, sb = Math.sin(c.bank), cb = Math.cos(c.bank);
  const forceAt = v => {
    const speed = Math.max(.01, Math.hypot(v.x, v.y, v.z)), q = s.q*speed*speed*spread;
    // Lift is square to the airflow, in the plane of the heading, leaned over by the bank.
    const square = (x, y, z) => {
      const d = (x*v.x + y*v.y + z*v.z)/speed**2;
      x -= d*v.x; y -= d*v.y; z -= d*v.z;
      const len = Math.hypot(x, y, z) || 1;
      return [x/len, y/len, z/len];
    };
    const [ux, uy, uz] = square(.6*fx, 1, .6*fz), [rx, ry, rz] = square(-fz, 0, fx);
    const lift = q*cl, drag = q*cd/speed, slip = (-fz*v.x + fx*v.z)*s.q*speed*2.5*spread;
    let x = (ux*cb + rx*sb)*lift - v.x*drag + fz*slip;
    let y = (uy*cb + ry*sb)*lift - v.y*drag;
    let z = (uz*cb + rz*sb)*lift - v.z*drag - fx*slip;
    if (body) {
      // The slider holds the opening shock to a few g. What hasn't opened yet still falls.
      const load = Math.hypot(x, y, z), fit = Math.min(1, 3.6*G/(load || 1)), b = body(v), left = 1 - spread;
      x = x*fit + b.x*left; y = y*fit + b.y*left; z = z*fit + b.z*left;
    }
    return { x, y, z };
  };
  const pull = forceAt(air);
  if (opening) {
    c.pitch = approach(c.pitch, 0, 1.2, dt);
    if (c.phaseT >= OPENING - 1e-9) c.phase = 'canopy';
  } else {
    // The canopy weathercocks into its own airflow.
    const level = Math.max(3, Math.hypot(air.x, air.z));
    const turn = (air.x*pull.z - air.z*pull.x)/(level*level);
    const slip = Math.atan2(-fz*air.x + fx*air.z, Math.abs(fx*air.x + fz*air.z) + 1);
    c.yawRate = ease(c.yawRate, turn + 1.6*slip, .1, dt);
    c.yaw -= c.yawRate*dt;
    // The jumper hangs along the line of pull, so a flare swings them forward.
    c.pitch = ease(c.pitch, clamp(Math.atan2(-(pull.x*fx + pull.z*fz), Math.max(1, pull.y)), -.6, .7), .35, dt);
  }
  return forceAt;
}
