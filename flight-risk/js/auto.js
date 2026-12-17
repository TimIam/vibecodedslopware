// Autopilot: flies any test from the Run state alone. Used by tools/sim.mjs to prove every test
// can be passed, and by the title screen's attract mode.
import { RUNWAY } from './terrain.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bearing = (c, x, z) => Math.atan2(-(x - c.x), -(z - c.z));
const steer = (c, x, z, k = 2) => clamp(-wrap(bearing(c, x, z) - c.yaw) * k, -1, 1);
const none = () => ({ roll: 0, pitch: 0, thrust: 0, ease: 0, action: false });

export function autopilot(run) {
  const c = run.craft;
  if (run.state === 'rollout') return none();
  return ({ glider, plane, jetpack: jet, skydiver: sky })[c.kind](run, c);
}

function agl(run, c) { return c.y - run.groundAt(c.x, c.z)[0]; }

// ── Hang glider ─────────────────────────────────────────────
function glider(run, c) {
  const inp = none(), n = run.next;
  const ring = run.rings.find(r => !r.done);
  const h = agl(run, c);
  const tx = n.x, tz = n.z, ty = ring ? ring.y : run.target.y;
  const dist = Math.hypot(tx - c.x, tz - c.z);
  // Too low for the next ring? Climb in the best thermal first.
  // Leave once comfortably above the glide line; come back only if we can no longer make it.
  const ap = run.ap || (run.ap = { climbing: false });
  if (ring) {
    const line = ring.y + dist / 8;
    ap.climbing = ap.climbing ? c.y < line + 25 : c.y < line - 3;
    const th = ap.climbing && run.thermals.filter(t => t.top > ring.y).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
    if (th) {
      // Top of the thermal reached: go anyway.
      if (c.y > th.top - 75 && c.vy < .4) ap.climbing = false;
      else return orbit(c, th, 28, inp, -.1);
    }
  }
  let gDes = Math.atan2(ty - c.y, dist);
  if (!ring) {
    // Final approach: lose surplus height in circles away from the target, then glide in and flare.
    const surplus = (c.y - ty) - dist * .14;
    if (surplus > 12 && dist < 260 && run.lift(c.x, c.y, c.z) < .3) { inp.roll = .9; inp.pitch = clamp((-.1 - c.gamma) * 3, -1, 1); return inp; }
    if (h < 2.6) { inp.pitch = clamp((-.05 - c.gamma) * 5, -1, 1); inp.roll = steer(c, tx, tz, 1); return inp; }
    gDes = Math.atan2(ty - c.y + 1, Math.max(1, dist - 18));
  } else if (gDes < -.32 && dist > 120 && run.lift(c.x, c.y, c.z) < .3) {
    inp.roll = .9; inp.pitch = clamp((-.1 - c.gamma) * 3, -1, 1); return inp;
  }
  inp.roll = steer(c, tx, tz, 1.8);
  if (h < 12 && ring) gDes = Math.max(gDes, 0);
  inp.pitch = clamp((clamp(gDes, ring ? -.38 : -.2, .05) - c.gamma) * 3.5, -1, 1);
  if (c.v < 9.4 && inp.pitch > 0) inp.pitch = -.3;
  return inp;
}

function orbit(c, th, R, inp, gamma) {
  const dx = c.x - th.x, dz = c.z - th.z, d = Math.max(1, Math.hypot(dx, dz));
  // Tangent (one way round) plus a pull toward radius R.
  const k = Math.max(-1, Math.min(1, (d - R) / R)) * 1.2;
  const ux = -dz / d - dx / d * k, uz = dx / d - dz / d * k;
  inp.roll = steer(c, c.x + ux * 30, c.z + uz * 30, 2.2);
  inp.pitch = clamp((gamma - c.gamma) * 3, -1, 1);
  return inp;
}

// ── Light plane ─────────────────────────────────────────────
function plane(run, c) {
  const inp = none(), ring = run.rings.find(r => !r.done);
  if (c.onGround) return inp;
  let tx, tz, ty, vWant = 36;
  if (ring) {
    tx = ring.x; tz = ring.z; ty = ring.y;
    // Aim a little past a ring along its facing so we cross it straight.
    const d = Math.hypot(tx - c.x, tz - c.z);
    if (ring.kind === 'ring' && d > 120) { tx -= Math.sin(ring.yaw) * 60; tz -= Math.cos(ring.yaw) * 60; }
  } else {
    // Runway, landing eastbound off the sea: get to a fix 1.2 km out, then pure-pursue the
    // centreline down a 5° slope, cut power and flare.
    const ap = run.ap || (run.ap = { final: false });
    const s = -1, aim = RUNWAY.x + s * (RUNWAY.len / 2 - 130);
    const along = (c.x - aim) * s, fix = aim + s * 900;
    if (!ap.final) {
      tx = fix; tz = RUNWAY.z; ty = RUNWAY.h + 115;
      // Approach the fix from further out so we arrive pointing at the runway.
      if (along < 800) { tx = fix + s * 400; tz = RUNWAY.z + (c.z > RUNWAY.z ? 350 : -350); }
      const lined = along > 150 && along < 1500 && Math.abs(c.z - RUNWAY.z) < along * .2 + 30;
      if (lined && Math.abs(wrap(c.yaw + Math.PI / 2)) < .6) ap.final = true;
    } else {
      vWant = 29;
      const h = agl(run, c);
      const carrot = Math.max(along - 350, -300);
      inp.roll = clamp(-wrap(bearing(c, aim + s * carrot, RUNWAY.z) - c.yaw) * 3 - c.bank * .4, -1, 1);
      const slopeY = RUNWAY.h + Math.max(0, along) * .087;
      const gDes = h < 6 ? -.03 : clamp(-.087 + (slopeY - c.y) * .01, -.2, .05);
      inp.pitch = clamp((gDes - c.gamma) * 4, -1, 1);
      if (h < 6 || c.v > vWant + 2) inp.ease = 1; else if (c.v < vWant - 1) inp.thrust = 1;
      return inp;
    }
  }
  const d = Math.hypot(tx - c.x, tz - c.z);
  inp.roll = steer(c, tx, tz, 2.4);
  const h = agl(run, c);
  let gDes = clamp(Math.atan2(ty - c.y, d), -.3, .25);
  if (h < 25) gDes = Math.max(gDes, .12);
  inp.pitch = clamp((gDes - c.gamma) * 3, -1, 1);
  if (c.v < vWant - 2) inp.thrust = 1; else if (c.v > vWant + 3) inp.ease = 1;
  return inp;
}

// ── Rocket belt ─────────────────────────────────────────────
function jet(run, c) {
  const inp = none();
  const ring = run.rings.find(r => !r.done), pad = run.pads.find(p => !p.done);
  const goal = ring || pad || run.target;
  const landing = !ring;
  const dx = goal.x - c.x, dz = goal.z - c.z, dist = Math.hypot(dx, dz);
  const gy = run.groundAt(c.x, c.z)[0];
  let yWant;
  if (ring) yWant = ring.y;
  else {
    // Cruise high enough to clear roofs on the way, then settle once overhead.
    const cruise = Math.max(goal.y + 10, gy + 10);
    yWant = dist > 4 ? cruise : goal.y - 2;
  }
  // Turn to face the goal, lean in proportion to the speed we still need.
  if (dist > 1.5) inp.roll = steer(c, goal.x, goal.z, 2.5);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const fwd = c.vx * fx + c.vz * fz;
  const vWant = landing ? clamp(dist * .35, 0, 16) : clamp(dist * .5, 6, 16);
  const facing = Math.abs(wrap(bearing(c, goal.x, goal.z) - c.yaw)) < .6 || dist < 3;
  inp.pitch = clamp(-(facing ? vWant - fwd : -fwd) * .25, -1, 1);
  const vyWant = landing && dist <= 4 ? -1.4 : clamp((yWant - c.y) * .7, -4, 6);
  if (c.vy < vyWant - .3) inp.thrust = 1;
  else if (c.vy < vyWant + 1.2) inp.ease = 1;
  return inp;
}

// ── Skydive ─────────────────────────────────────────────────
function sky(run, c) {
  const inp = none(), ring = run.rings.find(r => !r.done), t = run.target;
  const h = agl(run, c);
  if (c.phase === 'freefall') {
    const open = !ring ? h < 520 : h < 260;
    if (open) { inp.action = true; return inp; }
    const g = ring || t;
    const time = Math.max(.6,(ring ? c.y-ring.y : h-500)/Math.max(10,-c.vy));
    // Aim for the velocity needed along each axis, correcting for drift.
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    const control = (dx,dz,tilt) => {
      const need = ((g.x-c.x)*dx + (g.z-c.z)*dz)/time;
      const wind = run.wind[0]*dx + run.wind[1]*dz;
      const speed = c.vx*dx + c.vz*dz;
      const target = clamp((need-wind)/125 + (need-speed)*.034,-.55,.55);
      return clamp((target-tilt)*5,-1,1);
    };
    inp.pitch = -control(-sin,-cos,c.tiltForward);
    inp.roll = control(cos,-sin,c.tiltRight);
    return inp;
  }
  if (c.phase === 'deploy') return inp;
  // Canopy: circle the target (where it will be) until the height left matches the way in.
  const hT = c.y - t.y;
  const lead = t.kind === 'deck' ? Math.min(hT / 4.6, 40) : 0;
  const tx = t.x + (t.vx || 0) * lead, tz = t.z + (t.vz || 0) * lead;
  const [wx, wz] = run.wind;
  const dist = Math.hypot(tx - c.x, tz - c.z);
  if (h < 3.6) { inp.pitch = 1; return inp; }
  const reach = hT * 10 / 4.6;
  const ap = run.ap || (run.ap = {});
  if (!ap.final && reach > dist + 25) { orbit(c, { x: tx, z: tz }, 55, inp, 0); inp.pitch = 0; return inp; }
  ap.final = true;
  // Crab: aim upwind of the target by the drift still to come.
  const tl = Math.min(hT / 4.6, dist / 9);
  inp.roll = steer(c, tx - wx * tl, tz - wz * tl, 1.6);
  if (reach < dist * .9) inp.pitch = -.7;
  else if (reach > dist * 1.25 && dist > 8) inp.pitch = .5;
  return inp;
}
