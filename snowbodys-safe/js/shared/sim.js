// The whole match, with no DOM and no clock: same seed + same inputs = same match, on every machine.
// One player's browser runs this for everybody; guests import stepPlayer, aimThrow, flyBall and stormAt from here.
import { DT, TICK, TEAM_SIZE, MAX_PLAYERS, TEAMS, MATCH, MOVE, ROLL, THROW, AIM, PACK, WALL, NEAR } from './tune.js';
import { hash } from './rng.js';
import { gradeOf, ballFromPack, ballProps, throwSpeed, makeBall, stepBall, windAt, impact, G } from './physics.js';
import { makeWorld } from './world.js';
import { LEVELS, pickLevel } from './levels/index.js';

export const BTN = {
  fire: 1, cancel: 2, roll: 4, sprint: 8, crouch: 16, pack: 32, build: 64, e1: 128, e2: 256, e3: 512, e4: 1024,
  // Held as long as they are true (not presses): the throw has to know which crosshair the player is looking through.
  first: 2048, left: 4096,
};
const ALL_BTN = 8191;
export const PHASES = ['warmup', 'prep', 'fight', 'whiteout', 'roundEnd', 'matchEnd'];
export const ACTS = ['free', 'windup', 'release', 'follow', 'roll', 'recover', 'pack', 'build', 'out'];
export const LOOKS = ['grandma', 'mailman', 'lumberjack', 'skipro', 'goth', 'goalie', 'kid', 'yeti'];
export const VIEW = { right: 0, first: 1, left: 2 };        // player.view
// What stepPlayer just did, as bits in player.did. Guests can use it for instant sounds; the sim turns it into events.
export const DID = { throw: 1, roll: 2, packed: 4, wall: 8, empty: 16, e1: 32, e2: 64, e3: 128, e4: 256 };
// Every field stepPlayer reads or writes. A guest that corrects itself from a snapshot needs all of them.
export const MOTION = ['team', 'alive', 'x', 'y', 'z', 'vx', 'vz', 'yaw', 'pitch', 'act', 'actT', 'stamina', 'charge', 'q',
  'rollX', 'rollZ', 'cool', 'rollBuf', 'lock', 'crouch', 'ammo', 'builds', 'view', 'seq'];

const EPS = 1e-6;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const isLive = phase => phase === 'fight' || phase === 'whiteout';
const lineShut = phase => phase === 'warmup' || phase === 'prep' || phase === 'fight';
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

// ---------------------------------------------------------------------------------------------------------------- input

export const emptyInput = (yaw = 0) => ({ seq: 0, mx: 0, mz: 0, yaw, pitch: 0, btn: 0 });

// Inputs come from strangers. Anything that is not a sensible number falls back to what we had before.
export function cleanInput(raw, prev = emptyInput()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  let mx = clamp(num(r.mx, 0), -1, 1), mz = clamp(num(r.mz, 0), -1, 1);
  const len = Math.sqrt(mx * mx + mz * mz);
  if (len > 1 + 1e-9) { mx /= len; mz /= len; }             // the hair of slack makes cleaning twice the same as once
  const seq = num(r.seq, prev.seq), btn = num(r.btn, 0);
  return {
    seq: seq >= 0 && seq <= Number.MAX_SAFE_INTEGER ? Math.floor(seq) : prev.seq,
    mx: mx || 0, mz: mz || 0,                                                // || 0 also turns -0 into 0
    yaw: Math.abs(num(r.yaw, Infinity)) < 1e6 ? wrap(r.yaw) || 0 : prev.yaw,
    pitch: clamp(num(r.pitch, prev.pitch), -AIM.maxPitch, AIM.maxPitch) || 0,
    btn: btn >= 0 && btn < 4294967296 ? btn & ALL_BTN : 0,
  };
}

// ------------------------------------------------------------------------------------------------------------ the body

// How tall the target is right now. The same numbers are used for bumping into things and for being hit.
export function bodyHeight(p) {
  switch (p.act) {
    case 'roll': {
      const from = p.crouch ? MOVE.crouchHeight : MOVE.height;
      return from + (MOVE.rollHeight - from) * clamp(p.actT / ROLL.tuck, 0, 1);
    }
    case 'recover': return MOVE.rollHeight + (MOVE.crouchHeight - MOVE.rollHeight) * clamp(p.actT / ROLL.recover, 0, 1);
    case 'pack': case 'build': return MOVE.crouchHeight;                      // down on one knee
    case 'release': case 'follow': return MOVE.height;                        // you have to stand up to throw
    default: return p.crouch ? MOVE.crouchHeight : MOVE.height;
  }
}

export const spawnYaw = team => (TEAMS[team].side < 0 ? 0 : Math.PI);

// Where a wall would go if this player built one now, and whether it may. Also right for drawing the ghost.
export function wallSpot(p, world) {
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), side = TEAMS[p.team].side;
  const x = p.x + fx * WALL.ahead, z = p.z + fz * WALL.ahead, y = world.ground(x, z);
  const spot = { x, y, z, ry: p.yaw, ok: false };
  const hw = WALL.width / 2, ht = WALL.thick / 2, rx = -fz, rz = fx;
  const reachX = Math.abs(rx) * hw + Math.abs(fx) * ht, reachZ = Math.abs(rz) * hw + Math.abs(fz) * ht;
  const size = world.level.size;
  if (Math.abs(x) + reachX > size.w / 2 || Math.abs(z) + reachZ > size.l / 2) return spot;
  if (z * side - reachZ < WALL.lineGap) return spot;                          // keep the centre line walkable
  if (Math.abs(world.ground(x + rx * hw, z + rz * hw) - y) > 0.4 || Math.abs(world.ground(x - rx * hw, z - rz * hw) - y) > 0.4) return spot;
  // Nothing may stand where the snow goes: feel along both faces at knee and chest height.
  const r = 0.12, a = hw - r, b = ht - r, base = y + 0.55;
  for (let k = 0; k < 4; k++) {
    const s = k & 1 ? 1 : -1, h = k & 2 ? base + 0.45 : base;
    const x0 = x - rx * a + fx * b * s, z0 = z - rz * a + fz * b * s, x1 = x + rx * a + fx * b * s, z1 = z + rz * a + fz * b * s;
    if (world.sweep(x0, h, z0, x1, h, z1, r)) return spot;
  }
  if (world.sweep(p.x, base, p.z, x, base, z, r)) return spot;                // not through a hedge
  // Nobody may be walled into a corner for the rest of the round, on either side of it.
  spot.ok = wayOut(p.x, p.z, spot, world) && wayOut(x + fx * (ht + MOVE.radius + 0.04), z + fz * (ht + MOVE.radius + 0.04), spot, world);
  return spot;
}

// With this wall standing, can one walk WAY metres off from (x, z)? True as well if nobody fits there in the first place.
const WAY = 2.4, STEP = 0.15;
function wayOut(x0, z0, wall, world) {
  const fx = Math.sin(wall.ry), fz = Math.cos(wall.ry), r = MOVE.radius - 0.005;
  const fits = (x, z) => {
    const dx = x - wall.x, dz = z - wall.z, a = Math.max(0, Math.abs(dx * fz - dz * fx) - WALL.width / 2), b = Math.max(0, Math.abs(dx * fx + dz * fz) - WALL.thick / 2);
    return a * a + b * b >= r * r && world.free(x, world.ground(x, z), z, r, MOVE.height);
  };
  if (!fits(x0, z0)) return true;
  const n = Math.ceil(WAY / STEP) + 1, w = 2 * n + 1, seen = new Uint8Array(w * w), todo = [n * w + n];
  seen[todo[0]] = 1;
  while (todo.length) {
    const at = todo.pop(), i = at % w - n, j = Math.floor(at / w) - n;
    for (let k = 0; k < 4; k++) {
      const a = i + (k === 0 ? 1 : k === 1 ? -1 : 0), b = j + (k === 2 ? 1 : k === 3 ? -1 : 0), m = (b + n) * w + a + n;
      if (seen[m]) continue;
      seen[m] = 1;
      if (!fits(x0 + a * STEP, z0 + b * STEP)) continue;
      if ((a * a + b * b) * STEP * STEP >= WAY * WAY) return true;
      todo.push(m);
    }
  }
  return false;
}

function setAct(p, act) { p.act = act; p.actT = 0; }

// Whatever is in the hands when packing stops becomes a snowball, if there was time to make one.
function finishPack(p) {
  if (p.actT + EPS >= PACK.powder && p.ammo.length < PACK.carry) {
    p.ammo.push(ballFromPack(p.actT + EPS >= PACK.ice ? PACK.ice : p.actT));
    p.did |= DID.packed;
  }
}

// One tick of one player. Changes p in place and returns it. Depends on nothing but its arguments, so a guest that
// replays the same inputs over the same world gets the same player. `input` must have been through cleanInput.
export function stepPlayer(p, input, world, phase, dt = DT, tick = 0) {
  const btn = input.btn, live = isLive(phase);
  p.did = 0;
  p.seq = input.seq; p.yaw = input.yaw; p.pitch = input.pitch;
  p.view = btn & BTN.first ? VIEW.first : btn & BTN.left ? VIEW.left : VIEW.right;
  p.lock &= btn;                                   // a locked button works again once it has been let go
  let press = btn & ~p.lock;
  p.actT += dt;

  const e = press & (BTN.e1 | BTN.e2 | BTN.e3 | BTN.e4);
  if (e) {
    p.did |= e & BTN.e1 ? DID.e1 : e & BTN.e2 ? DID.e2 : e & BTN.e3 ? DID.e3 : DID.e4;
    p.lock |= e;
  }
  if (!p.alive) {
    if (p.act !== 'out') setAct(p, 'out');
    p.vx = p.vz = 0; p.charge = 0; p.crouch = 0; p.rollBuf = 0;
    return p;
  }

  p.cool = p.cool - dt > EPS ? p.cool - dt : 0;
  if (press & BTN.roll) { p.rollBuf = ROLL.buffer; p.lock |= BTN.roll; }      // remembered for a moment, so an early press counts
  else if (p.act !== 'release' && p.act !== 'follow') p.rollBuf = p.rollBuf - dt > EPS ? p.rollBuf - dt : 0;     // asked for while the arm comes through: rolls the moment the feet are free

  // Acts that run their course.
  if (p.act === 'roll' && p.actT + EPS >= ROLL.time) setAct(p, 'recover');
  else if (p.act === 'recover' && p.actT + EPS >= ROLL.recover) setAct(p, 'free');
  else if (p.act === 'follow' && p.actT + EPS >= THROW.follow) { setAct(p, 'free'); p.charge = 0; }
  else if (p.act === 'release' && p.actT + EPS >= THROW.release) {
    if (live) { p.ammo.shift(); p.did |= DID.throw; }                         // the round may have ended in mid swing
    setAct(p, 'follow');
  } else if (p.act === 'windup') {
    p.charge = Math.min(1, p.actT / THROW.chargeTime);
    if (!live || press & BTN.cancel) { setAct(p, 'free'); p.charge = 0; p.lock |= btn & (BTN.fire | BTN.cancel); press &= ~p.lock; }      // or it would wind up again this very tick
    else if (!(btn & BTN.fire) && p.actT + EPS >= THROW.minWind) setAct(p, 'release');
  } else if (p.act === 'build') {
    if (phase !== 'prep' || !(btn & BTN.build)) setAct(p, 'free');
    else if (p.actT + EPS >= WALL.build) {
      if (wallSpot(p, world).ok) { p.builds--; p.did |= DID.wall; p.lock |= BTN.build; setAct(p, 'free'); }
      else p.actT = WALL.build;                                               // looked away: goes up as soon as it fits
    }
  } else if (p.act === 'pack') {
    const canPack = live || phase === 'prep';
    const wantsOut = (p.rollBuf > 0 && p.cool === 0) || (live && press & BTN.fire && (p.ammo.length || p.actT + EPS >= PACK.powder));
    if (!canPack) setAct(p, 'free');
    else if (wantsOut || !(btn & BTN.pack)) { finishPack(p); setAct(p, 'free'); }
    else if (p.actT + EPS >= PACK.ice) {                                      // as hard as it gets: start the next one
      finishPack(p);
      setAct(p, p.ammo.length < PACK.carry ? 'pack' : 'free');
    }
  }

  // Wish to move, in world axes.
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const wx = fx * input.mz - fz * input.mx, wz = fz * input.mz + fx * input.mx;
  const wish = Math.sqrt(wx * wx + wz * wz);

  if (p.act === 'free') {
    if (p.rollBuf > 0 && p.cool === 0) {
      setAct(p, 'roll');
      if (wish > 0.2) { p.rollX = wx / wish; p.rollZ = wz / wish; } else { p.rollX = fx; p.rollZ = fz; }
      p.cool = ROLL.cooldown; p.rollBuf = 0; p.did |= DID.roll;
    } else if (live && press & BTN.fire) {
      if (p.ammo.length) {
        setAct(p, 'windup');
        p.charge = 0; p.q = p.ammo[0];
        p.lock |= btn & BTN.cancel;                                           // held for the tighter aim: only a new press cancels
      } else { p.did |= DID.empty; p.lock |= BTN.fire; }
    } else if (press & BTN.pack && (live || phase === 'prep') && p.ammo.length < PACK.carry) setAct(p, 'pack');
    else if (press & BTN.build && phase === 'prep' && p.builds > 0 && wallSpot(p, world).ok) setAct(p, 'build');
  }

  const act = p.act, loose = act === 'free' || act === 'windup';
  if (act !== 'roll') p.crouch = loose && btn & BTN.crouch ? 1 : 0;

  let speed = 0;
  if (act === 'free') speed = p.crouch ? MOVE.crouch : MOVE.run;
  else if (act === 'windup') speed = MOVE.windup;
  else if (act === 'recover') speed = MOVE.run * 0.7;
  else if (act === 'pack') speed = MOVE.pack;

  const sprint = act === 'free' && !p.crouch && press & BTN.sprint && input.mz > 0.3 && wish > 0.5 && p.stamina > 0;
  if (sprint) {
    speed = MOVE.sprint;
    p.stamina -= dt;
    if (p.stamina <= EPS) { p.stamina = 0; p.lock |= BTN.sprint; }
  } else {
    p.stamina = Math.min(MOVE.stamina, p.stamina + MOVE.staminaRegen * dt);
    if (p.stamina >= MOVE.staminaBack) p.lock &= ~BTN.sprint;                 // breath back: no need to press again
  }

  if (act === 'roll') {
    const v = ROLL.speed * (ROLL.burst + (2 - 2 * ROLL.burst) * clamp(p.actT / ROLL.time, 0, 1));
    p.vx = p.rollX * v; p.vz = p.rollZ * v;
  } else {
    const tx = wx * speed, tz = wz * speed, dx = tx - p.vx, dz = tz - p.vz, d = Math.sqrt(dx * dx + dz * dz);
    const grip = world.surface(p.x, p.z) === 'ice' ? MOVE.iceGrip : 1;
    const rate = (tx * tx + tz * tz >= p.vx * p.vx + p.vz * p.vz ? MOVE.accel : MOVE.brake) * grip * dt;
    if (d <= rate) { p.vx = tx; p.vz = tz; } else { p.vx += dx / d * rate; p.vz += dz / d * rate; }
  }

  const ox = p.x, oz = p.z, mx = p.vx * dt, mz = p.vz * dt;
  world.move(p, MOVE.radius, bodyHeight(p), mx, mz);
  keepIn(p, world.level.size, phase);
  // Blocked by something: lose the speed that went into it, so you do not stick to it afterwards.
  const ax = p.x - ox, az = p.z - oz;
  if (Math.abs(ax - mx) + Math.abs(az - mz) > 1e-4 && ax * ax + az * az <= mx * mx + mz * mz + 1e-9) { p.vx = ax / dt; p.vz = az / dt; }
  return p;
}

function keepIn(p, size, phase) {
  const r = MOVE.radius, hw = size.w / 2 - r, hl = size.l / 2 - r;
  p.x = clamp(p.x, -hw, hw); p.z = clamp(p.z, -hl, hl);
  if (lineShut(phase)) {
    if (TEAMS[p.team].side < 0) p.z = Math.min(p.z, -r); else p.z = Math.max(p.z, r);
  }
}

// ------------------------------------------------------------------------------------------------------------- aiming

// THE CROSSHAIR. A ray that passes a fixed point beside the player's head, along the look direction:
//     point = feet + up * aimHeight + right * AIM.side      (minus side after a shoulder swap, no side in first person)
//     dir   = (sin yaw cos pitch, sin pitch, cos yaw cos pitch)
// The camera must sit ON this ray: camera = point - dir * distance, looking along dir. Any distance is right, so pulling the
// camera in because of a wall behind you never moves the crosshair. In first person the camera is at `point` itself.
// Winding up lifts a crouched player's ray to standing height, because you stand up to throw. Ease that with the camera
// (about 0.12 s); the throw happens later than that.
export function aimRay(p, out = {}) {
  const cp = Math.cos(p.pitch), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
  const throwing = p.act === 'windup' || p.act === 'release' || p.act === 'follow';
  const low = !throwing && (p.crouch || p.act === 'pack' || p.act === 'build' || p.act === 'roll');
  const stand = p.view === VIEW.first ? AIM.firstY : AIM.y;
  const h = low ? stand + AIM.crouchY - AIM.y : stand;
  const s = p.view === VIEW.first ? 0 : p.view === VIEW.left ? -AIM.side : AIM.side;
  out.x = p.x - cy * s; out.y = p.y + h; out.z = p.z + sy * s;
  out.dx = sy * cp; out.dy = Math.sin(p.pitch); out.dz = cy * cp;
  return out;
}

// How far above the crosshair line a throw starts, so that it is back on the line some 12 metres out (THROW.zero without air).
export function aimLoft(q, charge) {
  const v = throwSpeed(q, charge);
  return Math.min(THROW.maxArc, 0.5 * Math.asin(Math.min(1, G * THROW.zero / (v * v))));
}

function launchFrom(out, pitchLook, q, charge) {
  const dx = out.tx - out.x, dy = out.ty - out.y, dz = out.tz - out.z;
  const flat = Math.sqrt(dx * dx + dz * dz);
  out.yaw = Math.atan2(dx, dz);
  out.pitch = Math.min(1.5, Math.atan2(dy, flat) + aimLoft(q, charge) * Math.cos(pitchLook));
  const c = Math.cos(out.pitch);
  out.dx = Math.sin(out.yaw) * c; out.dy = Math.sin(out.pitch); out.dz = Math.cos(out.yaw) * c;
  return out;
}

// Where the ball leaves the hand and which way: from the hand towards the point AIM.converge metres down the crosshair ray,
// plus the small loft above. Returns { x,y,z (hand), dx,dy,dz (unit), yaw, pitch (of the launch), tx,ty,tz (that point) }.
// After a shoulder swap the ball leaves on the left. The sim uses exactly this, so a preview drawn from it is honest.
export function aimThrow(p, q = p.q, charge = p.charge, out = {}) {
  aimRay(p, out);
  const c = AIM.converge, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), side = p.view === VIEW.left ? -THROW.handSide : THROW.handSide;
  // Measured from beside the head, not from the camera. Steep down-looks converge under the ground, which is harmless.
  out.tx = out.x + out.dx * c; out.ty = out.y + out.dy * c; out.tz = out.z + out.dz * c;
  out.x = p.x + sy * THROW.handFwd - cy * side;
  out.y = p.y + THROW.handY;
  out.z = p.z + cy * THROW.handFwd + sy * side;
  return launchFrom(out, p.pitch, q, charge);
}

// The other way round, for bots: which yaw and pitch must this player look along to launch at launchYaw, launchPitch?
export function lookFor(p, launchYaw, launchPitch, q = p.q, charge = p.charge) {
  const look = { x: p.x, y: p.y, z: p.z, view: p.view, act: 'windup', crouch: 0, yaw: launchYaw, pitch: launchPitch }, a = {};
  for (let i = 0; i < 4; i++) {
    aimThrow(look, q, charge, a);
    look.yaw = wrap(look.yaw + wrap(launchYaw - a.yaw));
    look.pitch = clamp(look.pitch + launchPitch - a.pitch, -AIM.maxPitch, AIM.maxPitch);
  }
  return { yaw: look.yaw, pitch: look.pitch };
}

// --------------------------------------------------------------------------------------------------------------- balls

// How hard it is blowing, 0..1. Exact for any tick of a whiteout; otherwise what is left of the last one.
export function stormAt(state) {
  if (state.phase === 'whiteout') {
    const since = MATCH.whiteout * TICK - (state.phaseEnd - state.tick);
    return clamp(since / (MATCH.stormRise * TICK), 0, 1);
  }
  const s = state.storm - 1 / (MATCH.stormFade * TICK);
  return s > EPS ? s : 0;
}

const gust = { x: 0, y: 0, z: 0 };
// One tick of flight. `tick` is the tick being computed: a ball thrown at tick T is at the hand at T and first flies at T + 1.
export function flyBall(ball, level, tick, storm) {
  stepBall(ball, DT, windAt(level, tick, ball.x, ball.y, ball.z, storm, gust));
  return ball;
}

// First touch of a moving sphere on an upright capsule standing on the origin. Returns 0..1 along the way, or -1.
function sweepCapsule(x0, y0, z0, x1, y1, z1, R, lo, hi) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, a = dx * dx + dz * dz;
  const mid = clamp(y0, lo, hi);
  if (x0 * x0 + z0 * z0 + (y0 - mid) * (y0 - mid) <= R * R) return 0;
  let best = 2;
  if (a > 1e-12) {
    const b = x0 * dx + z0 * dz, c = x0 * x0 + z0 * z0 - R * R, disc = b * b - a * c;
    if (disc < 0) return -1;                                                   // misses even an endless pole
    const t = (-b - Math.sqrt(disc)) / a, y = y0 + dy * t;
    if (t >= 0 && t <= 1 && y >= lo && y <= hi) best = t;
  }
  const aa = a + dy * dy;
  if (aa > 1e-12) {
    for (let k = 0; k < 2; k++) {
      const cy = y0 - (k ? hi : lo), b = x0 * dx + cy * dy + z0 * dz, c = x0 * x0 + cy * cy + z0 * z0 - R * R, disc = b * b - aa * c;
      if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) / aa;
      if (t >= 0 && t <= 1 && t < best) best = t;
    }
  }
  return best <= 1 ? best : -1;
}

// ------------------------------------------------------------------------------------------------------------- people

const BOT_NAMES = ['Gus', 'Marge', 'Big Dale', 'Tilly', 'Uncle Ron', 'Bev', 'Sven', 'Dot', 'Earl', 'Mittens', 'Nan', 'Chip', 'Olga',
  'Hank', 'Peaches', 'Clive', 'Wanda', 'Moose', 'Ingrid', 'Skeeter', 'Doreen', 'Fitz', 'Barb', 'Otis'];
const STATS = ['outs', 'hits', 'throws', 'rollsDodged', 'near', 'heads', 'friendly', 'saves', 'packed', 'longest', 'firstOut', 'fastest'];

const cleanName = (name, fallback) => {
  const s = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '').trim() : '';
  return [...s].slice(0, 16).join('').trim() || fallback;
};
const zeroStats = p => { for (const s of STATS) p[s] = 0; };

function newPlayer(slot, team, entry, seed) {
  const h = hash(seed, 77, slot), bot = entry ? !!entry.bot : true;
  const p = {
    slot, team, bot,
    name: cleanName(entry && entry.name, BOT_NAMES[(hash(seed, 78) + slot * 7) % BOT_NAMES.length]),
    look: entry && LOOKS.includes(entry.look) ? entry.look : LOOKS[(slot * 3 + (h >>> 8) % 8) % 8],
    skill: entry && Number.isFinite(entry.skill) ? clamp(entry.skill, 0, 1) : 0.3 + (h % 1000) / 2000,
    on: true, alive: true, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, act: 'free', actT: 0, stamina: MOVE.stamina,
    charge: 0, q: 0, rollX: 0, rollZ: 1, cool: 0, rollBuf: 0, lock: 0, crouch: 0, ammo: [], builds: 0, view: 0, seq: 0, did: 0,
    outBy: -1, roundHits: 0, rolledAt: -9999,
  };
  zeroStats(p);
  return p;
}

// Sixteen seats, eight a side. Seats asked for are honoured if they are free; people are spread evenly; bots fill the rest.
function seatEverybody(roster, seed) {
  const seats = new Array(MAX_PLAYERS).fill(null), teams = new Array(MAX_PLAYERS).fill(-1), waiting = [];
  const list = (Array.isArray(roster) ? roster : []).filter(e => e && typeof e === 'object').slice(0, 64);
  list.sort((a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0));                     // people first, or bots would take their seats
  const count = t => teams.filter(x => x === t).length;
  for (const e of list) {
    if (Number.isInteger(e.slot) && e.slot >= 0 && e.slot < MAX_PLAYERS && !seats[e.slot]) {
      const half = e.slot < TEAM_SIZE ? 0 : 1, want = e.team === 0 || e.team === 1 ? e.team : half;
      seats[e.slot] = e; teams[e.slot] = count(want) < TEAM_SIZE ? want : 1 - want;
    } else waiting.push(e);
  }
  const people = t => seats.filter((e, i) => e && !e.bot && teams[i] === t).length;
  for (const e of waiting) {
    let t = e.team === 0 || e.team === 1 ? e.team : people(1) < people(0) ? 1 : 0;
    if (count(t) >= TEAM_SIZE) t = 1 - t;
    let slot = seats.findIndex((s, i) => !s && (i < TEAM_SIZE ? 0 : 1) === t);
    if (slot < 0) slot = seats.indexOf(null);
    if (slot < 0) break;
    seats[slot] = e; teams[slot] = t;
  }
  for (let i = 0; i < MAX_PLAYERS; i++) {
    if (teams[i] < 0) { const half = i < TEAM_SIZE ? 0 : 1; teams[i] = count(half) < TEAM_SIZE ? half : 1 - half; }
  }
  return seats.map((e, i) => newPlayer(i, teams[i], e, seed));
}

// --------------------------------------------------------------------------------------------------------------- match

const AWARDS = [
  { id: 'dodge', title: 'Barrel Roll Model', stat: 'rollsDodged', min: 2, line: v => `Rolled under ${v} snowballs. Knees will hear about it tomorrow.` },
  { id: 'long', title: 'The Long Arm of the Thaw', stat: 'longest', min: 15, line: v => `Hit somebody from ${Math.round(v)} metres. They were minding their own business.` },
  { id: 'head', title: 'Brain Freeze', stat: 'heads', min: 2, line: v => `${v} to the head. That is not a warm hat any more.` },
  { id: 'friendly', title: 'Friendly Fire Marshal', stat: 'friendly', min: 2, line: v => `Hit ${v} teammates. Will be seated separately at dinner.` },
  { id: 'first', title: 'Cold Open', stat: 'firstOut', min: 2, line: v => `First one out, ${v} times. Got the good seat on the bench.` },
  { id: 'wall', title: 'Department of Public Works', stat: 'saves', min: 3, line: v => `Their wall ate ${v} snowballs. No planning permission.` },
  { id: 'near', title: 'Draughty', stat: 'near', min: 4, line: v => `${v} snowballs went past close enough to feel. Still here.` },
  { id: 'pack', title: 'Cottage Industry', stat: 'packed', min: 10, line: v => `Packed ${v} snowballs. Has a small business now.` },
  { id: 'fast', title: 'Special Delivery', stat: 'fastest', min: 20, line: v => `Landed one at ${Math.round(v * 3.6)} km/h. Signature required.` },
  { id: 'magnet', title: 'Snow Magnet', stat: 'outs', min: 3, line: v => `Out ${v} times. The snow has a favourite.` },
];

function pickAwards(players, mvp) {
  const all = [];
  for (const a of AWARDS) {
    let best = null;
    for (const p of players) if (p[a.stat] >= a.min && (!best || p[a.stat] > best[a.stat] || (p[a.stat] === best[a.stat] && best.bot && !p.bot))) best = p;
    if (best) all.push({ id: a.id, title: a.title, line: a.line(best[a.stat]), slot: best.slot, name: best.name, value: best[a.stat] });
  }
  // People would rather read about each other than about bots, and nobody should win everything.
  const out = [], used = new Set([mvp]);
  for (const pass of [a => !players[a.slot].bot && !used.has(a.slot), a => !used.has(a.slot), () => true]) {
    for (const a of all) if (out.length < 4 && !out.includes(a) && pass(a)) { out.push(a); used.add(a.slot); }
  }
  const m = players[mvp];
  return [{ id: 'mvp', title: 'Most Valuable Snowperson', line: `${m.hits} ${m.hits === 1 ? 'hit' : 'hits'}, ${m.outs} ${m.outs === 1 ? 'nap' : 'naps'} on the bench. Insufferable until spring.`, slot: mvp, name: m.name, value: m.hits }, ...out];
}

function matchMvp(players, winner) {
  let best = 0, top = -Infinity;
  for (const p of players) {
    const s = p.hits * 3 + p.rollsDodged - p.friendly * 2 - p.outs * 0.5 + (p.team === winner ? 1 : 0) + (p.bot ? 0 : 0.25);
    if (s > top) { top = s; best = p.slot; }
  }
  return best;
}

export function createSim(opts = {}) {
  const seed = Number.isFinite(opts.seed) ? opts.seed >>> 0 : 1;
  const levelId = Object.hasOwn(LEVELS, opts.levelId || '') ? opts.levelId : pickLevel(hash(seed, 5) / 4294967296);
  const state = {
    tick: 0, levelId, seed, phase: 'warmup', phaseEnd: MATCH.warmup * TICK, round: 1, score: [0, 0],
    players: seatEverybody(opts.roster, seed), balls: [], walls: [], storm: 0, matchNo: 1, nextId: 1, draws: 0,
  };
  const sim = build(state, null);
  sim._begin();
  return sim;
}

// Takes over a match from serialize(), for instance because the host closed the laptop. Throws if it makes no sense.
createSim.from = function from(json) {
  const j = typeof json === 'string' ? JSON.parse(json) : JSON.parse(JSON.stringify(json));
  const s = j && j.state, int = Number.isInteger, num = Number.isFinite;
  // The save comes from another player's machine, so every field must be there and be what it claims to be.
  const like = newPlayer(0, 0, null, 1), same = (p, k) => (typeof like[k] === 'number' ? num(p[k]) : typeof p[k] === typeof like[k]);
  const numbers = (list, keys) => Array.isArray(list) && list.length <= 400 && list.every(o => o && keys.every(k => num(o[k])));
  const good = s && typeof s.levelId === 'string' && Object.hasOwn(LEVELS, s.levelId) && PHASES.includes(s.phase)
    && [s.tick, s.phaseEnd, s.round, s.matchNo, s.nextId, s.draws, s.seed].every(int) && s.phaseEnd >= s.tick && s.phaseEnd - s.tick <= MATCH[s.phase] * TICK
    && num(s.storm) && Array.isArray(s.score) && s.score.length === 2 && s.score.every(int)
    && Array.isArray(s.players) && s.players.length === MAX_PLAYERS && s.players.every((p, i) => p && Object.keys(like).every(k => same(p, k))
      && p.slot === i && ACTS.includes(p.act) && LOOKS.includes(p.look) && Array.isArray(p.ammo) && p.ammo.length <= PACK.carry && p.ammo.every(num))
    && s.players.filter(p => p.team === 0).length === TEAM_SIZE && s.players.every(p => p.team === 0 || p.team === 1)
    && numbers(s.balls, ['id', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'q', 'tick', 'mass', 'radius', 'body', 'cohesion', 'near', 'ox', 'oz'])
    && s.balls.every(o => s.players[o.owner] && (o.team === 0 || o.team === 1))
    && numbers(s.walls, ['id', 'x', 'y', 'z', 'ry', 'hp']) && s.walls.every(w => s.players[w.slot]);
  if (!good) throw new Error('bad saved match');
  for (const p of s.players) p.name = cleanName(p.name, 'Snowbody');
  return build(s, j.inputs);
};

function build(state, savedInputs) {
  let level = LEVELS[state.levelId], world = makeWorld(level, state.walls), events = [];
  const inputs = state.players.map((p, i) => cleanInput(savedInputs && savedInputs[i], emptyInput(p.yaw)));
  const emit = (type, data) => { events.push({ type, tick: state.tick, ...data }); };
  const wallsChanged = () => world.setWalls(state.walls);

  function toSpawn(p) {
    const mates = state.players.filter(o => o.team === p.team && o.slot < p.slot).length;
    const s = level.spawns[p.team][mates % level.spawns[p.team].length];
    p.x = s.x; p.z = s.z; p.y = world.ground(s.x, s.z);
    p.vx = p.vz = 0; p.yaw = spawnYaw(p.team); p.pitch = 0;
    inputs[p.slot].yaw = p.yaw; inputs[p.slot].pitch = 0;
    setAct(p, 'free');
    p.alive = true; p.outBy = -1; p.stamina = MOVE.stamina; p.charge = 0; p.q = 0; p.cool = 0; p.rollBuf = 0; p.lock = 0; p.crouch = 0;
    p.rollX = 0; p.rollZ = 1; p.roundHits = 0; p.rolledAt = -9999;
    p.ammo = Array.from({ length: PACK.start }, () => ballFromPack(PACK.packed));
    p.builds = WALL.perPlayer;
  }
  function resetField() {
    state.balls = []; state.walls = []; wallsChanged();
    for (const p of state.players) toSpawn(p);
  }
  function setPhase(phase, seconds) {
    state.phase = phase; state.phaseEnd = state.tick + Math.round(seconds * TICK);
    emit('phase', { phase, round: state.round, end: state.phaseEnd, levelId: state.levelId, matchNo: state.matchNo });
  }

  // Same people, new teams: equal numbers of people a side, and a one-sided match trades its best pair.
  function evenTeams() {
    const ps = state.players, strength = p => (p.bot ? p.skill * 2 : 1.5 + p.hits - p.outs * 0.5);
    const gap = () => ps.reduce((s, p) => s + (p.team ? -1 : 1) * strength(p), 0);
    const people = t => ps.filter(p => !p.bot && p.team === t).length;
    const swapBest = (pickA, pickB) => {
      let best = null, bestGap = Infinity;
      const g = gap();
      for (const a of ps) if (a.team === 0 && pickA(a)) for (const b of ps) if (b.team === 1 && pickB(b)) {
        const after = Math.abs(g - 2 * (strength(a) - strength(b)));
        if (after < bestGap - EPS) { bestGap = after; best = [a, b]; }
      }
      if (best) { best[0].team = 1; best[1].team = 0; }
      return best;
    };
    while (Math.abs(people(0) - people(1)) > 1) {
      const more = people(0) > people(1);
      if (!swapBest(p => p.bot !== more, p => p.bot === more)) break;
    }
    if (Math.abs(state.score[0] - state.score[1]) >= 2) {
      const before = Math.abs(gap()), teams = ps.map(p => p.team);
      swapBest(p => !p.bot, p => !p.bot);
      if (Math.abs(gap()) >= before) ps.forEach((p, i) => { p.team = teams[i]; });
    }
  }

  function nextMatch() {
    evenTeams();
    state.matchNo++;
    state.levelId = pickLevel(hash(state.seed, state.matchNo, 5) / 4294967296, state.levelId);
    level = LEVELS[state.levelId]; world = makeWorld(level, []);
    state.score = [0, 0]; state.round = 1; state.draws = 0; state.storm = 0;
    for (const p of state.players) zeroStats(p);
    resetField();
    setPhase('warmup', MATCH.warmup);
  }

  function endRound(team) {
    let mvp = -1;
    for (const p of state.players) {
      if (p.roundHits > 0 && (mvp < 0 || p.roundHits > state.players[mvp].roundHits
        || (p.roundHits === state.players[mvp].roundHits && p.alive && !state.players[mvp].alive))) mvp = p.slot;
    }
    if (team >= 0) { state.score[team]++; state.draws = 0; } else state.draws++;
    emit('roundWon', { team, score: [...state.score], mvp });                 // team -1 = a draw: the round is played again
    if (team >= 0 && state.score[team] >= MATCH.winRounds) {
      const best = matchMvp(state.players, team);
      emit('matchWon', { team, score: [...state.score], mvp: best, awards: pickAwards(state.players, best) });
      setPhase('matchEnd', MATCH.matchEnd);
    } else setPhase('roundEnd', MATCH.roundEnd);
  }

  const standing = t => { let n = 0; for (const p of state.players) if (p.team === t && p.alive) n++; return n; };

  function advancePhase() {
    switch (state.phase) {
      case 'warmup': setPhase('prep', MATCH.prep); break;
      case 'prep': setPhase('fight', MATCH.fight); break;
      case 'fight': setPhase('whiteout', MATCH.whiteout); break;
      case 'whiteout': { const a = standing(0), b = standing(1); endRound(a > b ? 0 : b > a ? 1 : -1); break; }
      case 'roundEnd':
        if (!state.draws) state.round++;
        resetField(); setPhase('prep', MATCH.prep); break;
      default: nextMatch();
    }
  }

  function throwBall(p) {
    const q = p.q, r = ballProps(q).radius, a = aimThrow(p);
    // The hand may be inside the hedge you are hugging. Start the ball where the arm got to, still aimed at the same point.
    const block = world.sweep(p.x, a.y, p.z, a.x, a.y, a.z, r + 0.02);
    if (block) {
      const t = Math.max(0, block.t - 0.03);
      a.x = p.x + (a.x - p.x) * t; a.z = p.z + (a.z - p.z) * t;
      launchFrom(a, p.pitch, q, p.charge);
    }
    const id = state.nextId++, h = hash(state.seed, state.tick, p.slot), v = throwSpeed(q, p.charge);
    const tilt = ((h & 1023) / 1023 - 0.5) * 8;                               // nobody's wrist is perfect: a touch of sideways spin, rad/s
    const ball = makeBall({
      id, owner: p.slot, team: p.team, tick: state.tick, x: a.x, y: a.y, z: a.z, vx: a.dx * v, vy: a.dy * v, vz: a.dz * v,
      wy: tilt, q, seed: h,                                                   // backspin is the physics' own
    });
    ball.ox = a.x; ball.oz = a.z; ball.near = 0;                              // for the length of the throw; who has felt it pass
    state.balls.push(ball);
    p.throws++;
    emit('throw', { slot: p.slot, ball: { ...ball } });
  }

  function raiseWall(p) {
    const s = wallSpot(p, world);
    const wall = { id: state.nextId++, slot: p.slot, team: p.team, x: s.x, y: s.y, z: s.z, ry: s.ry, hp: WALL.hp };
    state.walls.push(wall);
    wallsChanged();
    // Anybody standing there is shoved to the side they were on.
    const sn = Math.sin(wall.ry), cs = Math.cos(wall.ry), keepX = WALL.width / 2 + MOVE.radius, keepZ = WALL.thick / 2 + MOVE.radius + 0.02;
    for (const o of state.players) {
      const dx = o.x - wall.x, dz = o.z - wall.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (!o.alive || Math.abs(lx) >= keepX || Math.abs(lz) >= keepZ) continue;
      const push = (lz < 0 ? -keepZ : keepZ) - lz;
      o.x += sn * push; o.z += cs * push;
      world.move(o, MOVE.radius, bodyHeight(o), 0, 0);
      keepIn(o, level.size, state.phase);
    }
    emit('wallUp', { wall: { ...wall } });
  }

  function knockOut(p, by, ball, x, y, z, part) {
    const first = state.players.every(o => o.alive);
    p.alive = false; p.outBy = by; p.outs++; if (first) p.firstOut++;
    setAct(p, 'out');
    p.vx = p.vz = 0; p.charge = 0; p.crouch = 0; p.rollBuf = 0;
    const o = state.players[by], dist = Math.sqrt((x - ball.ox) ** 2 + (z - ball.oz) ** 2);
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy + ball.vz * ball.vz);
    // The thrower may have left and a newcomer be sitting there; they get the point, which is a nice welcome.
    o.hits++; o.roundHits++; if (part === 'head') o.heads++;
    o.longest = Math.max(o.longest, dist); o.fastest = Math.max(o.fastest, speed);
    emit('hit', { slot: p.slot, by, ball: ball.id, x, y, z, vx: ball.vx, vy: ball.vy, vz: ball.vz, part, dist, speed, q: ball.q });
  }

  function splat(ball, x, y, z, nx, ny, nz, kind, id) {
    const i = impact(ball, nx, ny, nz, kind) || {};
    emit('splat', { id: ball.id, x, y, z, nx, ny, nz, kind, splat: i.splat ?? 1, energy: i.energy ?? 1, vx: ball.vx, vy: ball.vy, vz: ball.vz, q: ball.q });
    if (kind !== 'wall') return;
    const wall = state.walls.find(w => w.id === id), hurt = { powder: 0, packed: 1, ice: 2 }[gradeOf(ball.q)] ?? 1;
    if (!wall) return;
    const owner = state.players[wall.slot];
    if (ball.team !== wall.team && owner.team === wall.team && isLive(state.phase)) owner.saves++;
    if (!hurt) return;                                                        // powder just makes it prettier
    wall.hp -= hurt;
    if (wall.hp > 0) emit('wallHit', { id: wall.id, hp: wall.hp, x, y, z });
    else {
      state.walls = state.walls.filter(w => w !== wall);
      wallsChanged();
      emit('wallDown', { id: wall.id, x: wall.x, y: wall.y, z: wall.z });
    }
  }

  // Did this ball just pass somebody closely? Counted at the moment it starts moving away again.
  function nearMiss(ball, p, x0, y0, z0, x1, y1, z1, h) {
    const bit = 1 << p.slot;
    if (ball.near & bit) return;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, dd = dx * dx + dy * dy + dz * dz;
    if (dd < 1e-12) return;
    const my = clamp((y0 + y1) / 2, MOVE.hitRadius, Math.max(MOVE.hitRadius, h - MOVE.hitRadius));
    const t = -(x0 * dx + (y0 - my) * dy + z0 * dz) / dd;
    if (t > 1 || t < -1) return;
    const u = clamp(t, 0, 1), cx = x0 + dx * u, cy = y0 + dy * u - my, cz = z0 + dz * u;
    if (cx * cx + cy * cy + cz * cz > (NEAR.dist + MOVE.hitRadius) ** 2) return;
    ball.near |= bit;
    p.near++;
    const rolled = p.act === 'roll' || state.tick - p.rolledAt <= NEAR.rollGrace * TICK;
    if (rolled) p.rollsDodged++;
    emit('near', { slot: p.slot, by: ball.owner, rolled });
  }

  // Returns true while the ball is still flying. `before` holds where everybody stood a tick ago.
  function moveBall(ball, before) {
    const x0 = ball.x, y0 = ball.y, z0 = ball.z, live = isLive(state.phase);
    flyBall(ball, level, state.tick, state.storm);
    const x1 = ball.x, y1 = ball.y, z1 = ball.z, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const stop = world.sweep(x0, y0, z0, x1, y1, z1, ball.radius);
    let t = stop ? stop.t : 1.000001, who = null, height = 0;
    for (const p of state.players) {
      if (!p.alive || p.slot === ball.owner) continue;
      const b = before[p.slot], h = bodyHeight(p), R = MOVE.hitRadius + ball.radius;
      // In the player's own frame, so somebody rolling past is hit where they really were.
      const ax = x0 - b.x, ay = y0 - b.y, az = z0 - b.z, bx = x1 - p.x, by = y1 - p.y, bz = z1 - p.z;
      if (Math.abs(ax) > 3 || Math.abs(az) > 3) continue;
      const k = sweepCapsule(ax, ay, az, bx, by, bz, R, MOVE.hitRadius, Math.max(MOVE.hitRadius, h - MOVE.hitRadius));
      if (k >= 0 && k < t) { t = k; who = p; height = (ay + (by - ay) * k) / h; }
    }
    if (live) {
      for (const p of state.players) {
        if (!p.alive || p === who || p.team === ball.team || t < 1) continue;
        const b = before[p.slot];
        if (Math.abs(x0 - p.x) < 2.5 && Math.abs(z0 - p.z) < 2.5) nearMiss(ball, p, x0 - b.x, y0 - b.y, z0 - b.z, x1 - p.x, y1 - p.y, z1 - p.z, bodyHeight(p));
      }
    }
    if (who) {
      const x = x0 + dx * t, y = y0 + dy * t, z = z0 + dz * t;
      if (live && who.team !== ball.team) {
        knockOut(who, ball.owner, ball, x, y, z, who.act === 'roll' ? 'body' : height > 0.8 ? 'head' : height < 0.46 ? 'legs' : 'body');
      } else {
        if (live) { state.players[ball.owner].friendly++; }
        emit('friendly', { slot: who.slot, by: ball.owner, ball: ball.id, x, y, z, vx: ball.vx, vy: ball.vy, vz: ball.vz, q: ball.q });
      }
      return false;
    }
    if (stop) {
      splat(ball, x0 + dx * t, y0 + dy * t, z0 + dz * t, stop.nx, stop.ny, stop.nz, stop.kind, stop.id);
      return false;
    }
    const s = level.size;
    if (ball.burst || state.tick - ball.tick > 10 * TICK || y1 < -30 || Math.abs(x1) > s.w / 2 + 60 || Math.abs(z1) > s.l / 2 + 60) {
      emit('burst', { id: ball.id, x: x1, y: y1, z: z1, vx: ball.vx, vy: ball.vy, vz: ball.vz });
      return false;
    }
    return true;
  }

  const before = state.players.map(() => ({ x: 0, y: 0, z: 0 }));

  const sim = {
    state,
    get world() { return world; },
    get level() { return level; },
    setInput(slot, input) { if (Number.isInteger(slot) && inputs[slot]) inputs[slot] = cleanInput(input, inputs[slot]); },
    getInput: slot => inputs[slot],

    step() {
      state.tick++;
      if (state.tick >= state.phaseEnd) advancePhase();
      state.storm = stormAt(state);

      const throwers = [];
      for (const p of state.players) {
        const b = before[p.slot];
        b.x = p.x; b.y = p.y; b.z = p.z;
        stepPlayer(p, inputs[p.slot], world, state.phase, DT, state.tick);
        const did = p.did;
        if (!did) { if (p.act === 'roll') p.rolledAt = state.tick; continue; }
        if (did & DID.throw) throwers.push(p);
        if (did & DID.roll) { p.rolledAt = state.tick; emit('roll', { slot: p.slot }); }
        if (did & DID.packed) { p.packed++; emit('packed', { slot: p.slot, q: p.ammo[p.ammo.length - 1] }); }
        if (did & DID.wall) raiseWall(p);
        if (did & DID.empty) emit('empty', { slot: p.slot });
        if (did >= DID.e1) emit('emote', { slot: p.slot, n: did & DID.e1 ? 1 : did & DID.e2 ? 2 : did & DID.e3 ? 3 : 4 });
      }

      if (state.balls.length) state.balls = state.balls.filter(b => moveBall(b, before));
      for (const p of throwers) throwBall(p);                                 // after the others moved: it is still at the hand
      if (isLive(state.phase)) {
        const a = standing(0), b = standing(1);
        if (!a || !b) endRound(a ? 0 : b ? 1 : -1);
      }
    },

    drain() { const e = events; events = []; return e; },

    // A person takes a bot's place, body and all. Returns the slot, or -1 when all sixteen are people.
    join(entry = {}) {
      const e = entry && typeof entry === 'object' ? entry : {};
      const people = t => state.players.filter(p => !p.bot && p.team === t).length, n = [people(0), people(1)];
      const cost = p => (p.slot === e.slot ? -1000 : 0) + (p.team === e.team ? -200 : 0) + n[p.team] * 20
        + (state.score[p.team] > state.score[1 - p.team] ? 5 : 0) + (p.alive ? 0 : 2) + p.slot * 0.01;
      let seat = null;
      for (const p of state.players) if (p.bot && (!seat || cost(p) < cost(seat))) seat = p;
      if (!seat) return -1;
      seat.bot = false; seat.on = true;
      seat.name = cleanName(e.name, 'Snowbody');
      if (LOOKS.includes(e.look)) seat.look = e.look;
      zeroStats(seat); seat.roundHits = 0;
      seat.seq = 0;
      if (seat.act === 'windup' || seat.act === 'pack' || seat.act === 'build') { setAct(seat, 'free'); seat.charge = 0; }
      inputs[seat.slot] = emptyInput(seat.yaw);
      emit('join', { slot: seat.slot, name: seat.name, look: seat.look, team: seat.team });
      return seat.slot;
    },

    // The person goes, a bot carries on from the same spot.
    leave(slot) {
      const p = state.players[slot];
      if (!p || p.bot) return false;
      const name = p.name, h = hash(state.seed, state.tick, slot, 9), taken = new Set(state.players.map(o => o.name));
      p.bot = true; p.skill = 0.3 + (h % 1000) / 2000;
      for (let i = 0; i < BOT_NAMES.length; i++) { p.name = BOT_NAMES[(h + i) % BOT_NAMES.length]; if (!taken.has(p.name)) break; }
      p.seq = 0;
      if (p.act === 'windup') { setAct(p, 'free'); p.charge = 0; }
      inputs[slot] = emptyInput(p.yaw);
      emit('leave', { slot, name, bot: p.name });
      return true;
    },

    // Everything needed to carry on elsewhere. Take it between steps; undrained events are not part of it.
    serialize: () => JSON.parse(JSON.stringify({ v: 1, state, inputs })),

    _begin() { resetField(); setPhase('warmup', MATCH.warmup); },
  };
  return sim;
}
