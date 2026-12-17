// Flight models. Plain numbers in, plain numbers out, so the bot can fly them in Node.
// Heading follows three.js: yaw 0 faces -z, forward = (-sin yaw, 0, -cos yaw).
// Input: { roll -1..1 (right +), pitch -1..1 (nose up / pull +), thrust 0..1, ease 0..1, action bool }.

import { World, Body, Vec3 } from '../cannon.module.js';

export const G = 9.81;
export const MAX_TILT = 82*Math.PI/180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, t, rate, dt) => v + clamp(t - v, -rate * dt, rate * dt);

export const SPECS = {
  glider: { name: 'Hang glider', vs: 7.5, cd: .0062, ci: 62, maxBank: .75, bankRate: 1.3, pitchRate: .7, trim: -.09, thrust: 0 },
  plane: { name: 'Gull 150', vs: 21, cd: .0017, ci: 560, maxBank: 1.0, bankRate: 1.8, pitchRate: .55, trim: 0, thrust: 5.2 },
  jetpack: { name: 'Rocket belt', fuel: 100 },
  skydiver: { name: 'Parachute' },
};

export function makeCraft(kind, s, wind = [0,0]) {
  const c = {
    kind, x: s.x, y: s.y, z: s.z, yaw: s.yaw || 0,
    vx: 0, vy: 0, vz: 0,
    v: s.v ?? 0, gamma: s.gamma ?? 0, bank: 0, pitch: 0,
    throttle: s.throttle ?? 0, fuel: s.fuel ?? 100, onGround: !!s.onGround,
    phase: kind === 'skydiver' ? 'freefall' : 'fly', phaseT: 0, brake: 0, stall: 0,
  };
  if (kind === 'skydiver') {
    // Carry some of the jump plane's forward speed out of the door.
    c.vx = s.vx ?? -Math.sin(c.yaw)*12;
    c.vz = s.vz ?? -Math.cos(c.yaw)*12;
    c.vy = s.vy ?? -4;
    c.pitch = -Math.PI/2; // belly to earth
    c.tiltForward = c.tiltRight = 0;
  }
  if (kind === 'glider' || kind === 'plane') syncVel(c);
  if (!c.onGround && kind !== 'jetpack') { c.vx += wind[0]; c.vz += wind[1]; }
  createBody(c);
  return c;
}

function syncVel(c) {
  const ch = Math.cos(c.gamma) * c.v;
  c.vx = -Math.sin(c.yaw) * ch; c.vz = -Math.cos(c.yaw) * ch; c.vy = Math.sin(c.gamma) * c.v;
}


// Cannon integrates the aircraft's centre of mass in metres, seconds and kg.
// The flight controls command attitude, while the island's height sampler and
// landing rules in Run still handle terrain, decks, rooftops and touchdown.
const dynamics = new WeakMap();
const masses = { glider:105, plane:660, jetpack:118, skydiver:88 };

function createBody(c) {
  const world = new World({ gravity:new Vec3(0, -G, 0) });
  const body = new Body({ mass:masses[c.kind], fixedRotation:true, linearDamping:0 });
  world.addBody(body);
  dynamics.set(c, { world, body });
}

// Drag and lift use air-relative velocity. The HUD and landing judge use
// ground velocity. Contacts may correct position and velocity between steps.
export function stepCraft(c, input, env, dt) {
  const { world, body } = dynamics.get(c);
  body.position.set(c.x, c.y, c.z);
  body.velocity.set(c.vx, c.vy, c.vz);
  const windX = env.wind[0], windZ = env.wind[1], up = env.lift(c.x,c.y,c.z);
  const x = c.vx - windX, y = c.vy - up, z = c.vz - windZ;
  const winged = c.kind === 'plane' || c.kind === 'glider';
  // All models specify forces per unit mass. Gravity is applied by Cannon.
  const a = body.force;
  if (winged) {
    if (c.kind === 'plane') c.throttle = clamp(c.throttle + (input.thrust-input.ease)*.6*dt,0,1);
    if (c.onGround) roll(c,input,dt,a,x,z);
    else wing(c,input,dt,a,x,y,z,c.y-env.groundY);
  } else if (c.kind === 'jetpack') jet(c,input,dt,a,x,y,z);
  else sky(c,input,dt,a,x,y,z);
  a.scale(body.mass,a);
  world.step(dt);
  c.x = body.position.x; c.y = body.position.y; c.z = body.position.z;
  c.vx = body.velocity.x; c.vy = body.velocity.y; c.vz = body.velocity.z;
  if (winged && !c.onGround) {
    const horizontal = Math.hypot(c.vx-windX,c.vz-windZ);
    c.v = Math.hypot(horizontal,c.vy-up);
    c.gamma = Math.atan2(c.vy-up,horizontal);
    c.yaw = Math.atan2(windX-c.vx,windZ-c.vz);
    c.pitch = c.gamma + (c.kind === 'glider' ? .08 : .05) + c.stall*.2;
  } else c.v = Math.hypot(c.vx,c.vz);
}

function wing(c, input, dt, a, x, y, z, ground) {
  const s = SPECS[c.kind];
  const horizontal = Math.hypot(x,z), speed = Math.hypot(horizontal,y);
  const gamma = Math.atan2(y,horizontal);
  const stalled = speed < s.vs;
  c.stall = approach(c.stall, stalled ? 1 : 0, 2, dt);
  c.bank = approach(c.bank,input.roll*s.maxBank*(1-.5*c.stall),s.bankRate,dt);

  // An arcade pitch assist commands normal acceleration. Available lift
  // falls with dynamic pressure and banking diverts some of it into the turn.
  // Keep lift through the rotation off the runway even when the controls
  // return to centre as the wheels leave the ground.
  const trim = c.kind === 'plane' && c.rotating ? .08 : s.trim;
  if (c.rotating && (ground > 2 || input.pitch < 0)) c.rotating = false;
  let rate = input.pitch ? input.pitch*s.pitchRate*(input.pitch > 0 ? 1-c.stall : 1)
    : clamp((trim-gamma)/dt,-.25,.25);
  if (stalled) rate -= .35 + (s.vs-speed)*.12;
  const sin = Math.sin(gamma), cos = Math.cos(gamma);
  rate = (clamp(gamma+rate*dt,-1.25,.75)-gamma)/dt;
  const capacity = 1.9*G*(speed/s.vs)**2;
  const normal = clamp(G*cos + speed*rate, -.4*capacity, capacity*Math.cos(c.bank));
  const lateral = Math.min(G,capacity*Math.cos(c.bank))*Math.tan(c.bank)*cos;
  const effect = .55 + .45*clamp(ground/8,0,1);
  const drag = s.cd*speed**2 + s.ci*effect / (Math.max(speed**2,.75*s.vs**2)*Math.cos(c.bank)**2);
  // Remove the small energy gain from integrating a perpendicular force
  // along a tangent over a finite step.
  const curve = ((normal-G*cos)**2+lateral**2)*dt/(2*Math.max(speed,1));
  const along = s.thrust*c.throttle - drag - curve;
  const forward = along*cos - normal*sin;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  a.set(fx*forward - fz*lateral, along*sin + normal*cos, fz*forward + fx*lateral);
}

function roll(c, input, dt, a, x, z) {
  const s = SPECS.plane;
  c.bank = approach(c.bank,0,2,dt);
  c.gamma = 0;
  const brake = c.throttle < .08 ? 3.2 : .35;
  const speed = Math.hypot(c.vx,c.vz);
  const airspeed = -x*Math.sin(c.yaw) - z*Math.cos(c.yaw);
  const drive = s.thrust*c.throttle - brake - s.cd*airspeed*Math.abs(airspeed);
  const next = Math.max(0, speed + drive*dt);
  c.yaw -= input.roll*.35*Math.min(1,speed/10)*dt;
  c.pitch = approach(c.pitch,input.pitch > 0 && speed > s.vs*1.1 ? .12 : 0,.5,dt);
  if (c.pitch > .1 && airspeed > s.vs*1.15) {
    c.onGround = false;
    c.rotating = true;
  }
  // Wheel grip along the runway and the normal reaction until rotation.
  a.set((-Math.sin(c.yaw)*next-c.vx)/dt, G+(c.onGround ? 0 : 4), (-Math.cos(c.yaw)*next-c.vz)/dt);
}

function jet(c, input, dt, a, x, y, z) {
  const level = c.fuel <= 0 ? 0 : input.thrust ? 1.55 : input.ease ? .93 : .3;
  c.fuel = Math.max(0,c.fuel-(input.thrust ? 2.4 : input.ease ? 1.15 : .3)*dt);
  c.pitch = approach(c.pitch,-input.pitch*.42,1.6,dt);
  c.bank = approach(c.bank,input.roll*.3,2,dt);
  c.yaw -= input.roll*1.5*dt;
  const thrust = level*G, forward = thrust*Math.sin(c.pitch);
  const resistance = .21 + .012*Math.hypot(x,z);
  a.set(-Math.sin(c.yaw)*forward - resistance*x,
    thrust*Math.cos(c.pitch) - (.31+.019*Math.abs(y))*y,
    -Math.cos(c.yaw)*forward - resistance*z);
}

function sky(c, input, dt, a, x, y, z) {
  c.phaseT += dt;
  if (c.phase === 'freefall' && input.action && c.phaseT > .4) {
    c.phase = 'deploy';
    c.phaseT = 0;
  }
  const track = Math.max(0,-input.pitch), brake = Math.max(0,input.pitch);
  if (c.phase === 'freefall') {
    // Tilt is a two-axis angle from belly-down in the jumper's frame.
    // A centred stick holds the pose. The circular limit also applies to diagonals.
    const rate = (Math.PI/2)*dt/Math.max(1,Math.hypot(input.pitch,input.roll));
    const f = c.tiltForward - input.pitch*rate;
    const r = c.tiltRight + input.roll*rate;
    const angle = Math.hypot(f,r);
    const tilt = Math.min(angle, MAX_TILT);
    if (input.pitch || input.roll) {
      c.tiltForward = angle ? f*(tilt/angle) : 0;
      c.tiltRight = angle ? r*(tilt/angle) : 0;
    }

    // Rotate the downhill direction into world space without turning the camera.
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    const dx = (r*cos - f*sin)/(angle || 1);
    const dz = (-r*sin - f*cos)/(angle || 1);
    const along = x*dx + z*dz;
    const vertical = Math.sin(tilt)**2;
    const area = 1 - .72*vertical;
    // A shallow tilt glides. Near vertical, the suit cuts through the air.
    // Drag opposes the full relative wind. Lift exchanges downward speed for
    // travel along the tilt, perpendicular to the airflow even in a crosswind.
    const ratio = Math.sin(2*tilt)*(1.64 - .96*vertical);
    const drag = G*area*Math.hypot(x,y,z)/(43**2*Math.hypot(1,ratio));
    const lift = drag*ratio;
    a.set(-drag*x - lift*y*dx, lift*along - drag*y, -drag*z - lift*y*dz);
    return;
  }

  // The canopy inflates progressively. Limit the opening shock while its
  // projected area increases, then trade horizontal airspeed for flare lift.
  const opening = c.phase === 'deploy';
  const fill = opening ? Math.min(1,c.phaseT/2) : 1;
  c.brake = approach(c.brake,brake,4,dt);
  c.bank = approach(c.bank,input.roll*.48,2.4,dt);
  c.yaw -= input.roll*(1.08+.4*c.brake)*dt;
  c.pitch = approach(c.pitch,-.08-.25*track+.18*c.brake,2,dt);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const forward = x*fx+z*fz, side = -x*fz+z*fx;
  const cruise = 10-6.5*c.brake+4*track;
  let drive = clamp(.095*(cruise**2-forward*Math.abs(forward)),-6,3);
  let turn = -side*3.8 + input.roll*forward*1.08;
  if (opening) {
    // The inflating canopy catches a sideways or backward glide as well
    // as a forward one. Ramp up line tension and limit the combined pull.
    const pull = Math.min(.15 + 3*fill, 2.5*G/Math.max(1,Math.hypot(cruise-forward,side)));
    drive = (cruise-forward)*pull;
    turn = -side*pull;
  }
  const sink = 4.6 + 1.6*c.brake + 1.45*track;
  const area = (1-fill**3)/52**2 + fill**3/sink**2;
  const drag = clamp(-G*area*y*Math.abs(y),-4*G,4*G);
  const flare = fill*c.brake*clamp(-drive,0,6)*1.84;
  a.set(fx*drive - fz*turn,drag+flare,fz*drive + fx*turn);
  if (opening && c.phaseT >= 2-1e-9) c.phase = 'canopy';
}
