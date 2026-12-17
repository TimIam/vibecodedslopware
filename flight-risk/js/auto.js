// Autopilot: flies any test from the Run state alone. Used by tools/sim.mjs to prove every test
// can be passed, and by the title screen's attract mode.
import { RUNWAY } from './terrain.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bearing = (c, x, z) => Math.atan2(-(x - c.x), -(z - c.z));
// Roll toward a heading, and start rolling out before getting there.
const LEAD = { glider: .7, plane: .5, skydiver: .5, jetpack: .25 };
const turnTo = (c, yaw, k) => clamp((-wrap(yaw - c.yaw) - c.yawRate * LEAD[c.kind]) * k, -1, 1);
const steer = (c, x, z, k = 2) => turnTo(c, bearing(c, x, z), k);
// Swing the nose to put the path on a slope; the path trails the nose, so lead that too.
const slope = (c, want, k) => clamp((want - c.gamma - c.pitchRate * .5) * k, -1, 1);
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
  const ring = run.ring;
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
    if (h < 2.2) { inp.pitch = slope(c, (dist > 8 ? -.05 : -.12), 5); inp.roll = steer(c, tx, tz, 1); return inp; }
    // Trimmed, it glides about 1 in 8.5 and then skims a while. If that reaches too
    // far, fly a longer way there: circles when very high, S-turns when a little high.
    const reach = (c.y - ty - 1.5) * 8.3 + 24, calm = !n.tight && run.lift(c.x, c.y, c.z) < .3;
    if (calm && reach > dist + 190) { inp.roll = .9; return inp; }
    weave(c, n, calm ? reach : 0, dist, ap, inp, 1.8);
    if (reach < dist - 15) inp.pitch = 0;
    else if (dist < (n.tight ? 140 : 60) && reach > dist + 12) inp.pitch = clamp((-.2 - c.gamma) * 3, -1, 0);
    return inp;
  } else if (gDes < -.32 && dist > 120 && run.lift(c.x, c.y, c.z) < .3) {
    inp.roll = .9; return inp;
  }
  // Aim through the hoop, not at its middle, so the last few metres stay straight.
  const past = ring && dist < 25 ? 25 : 0;
  inp.roll = steer(c, tx - Math.sin(ring?.yaw || 0) * past, tz - Math.cos(ring?.yaw || 0) * past, 1.8);
  if (h < 12 && ring) gDes = Math.max(gDes, 0);
  inp.pitch = slope(c, clamp(gDes, ring ? -.38 : -.2, .05), 3.5);
  if (c.v < 9.6 && inp.pitch > 0) inp.pitch = 0;
  return inp;
}

function orbit(c, th, R, inp, gamma) {
  const dx = c.x - th.x, dz = c.z - th.z, d = Math.max(1, Math.hypot(dx, dz));
  // Tangent (one way round) plus a pull toward radius R.
  const k = Math.max(-1, Math.min(1, (d - R) / R)) * 1.2;
  const ux = -dz / d - dx / d * k, uz = dx / d - dz / d * k;
  inp.roll = steer(c, c.x + ux * 30, c.z + uz * 30, 2.2);
  inp.pitch = slope(c, gamma, 3);
  return inp;
}

// ── Light plane ─────────────────────────────────────────────
function plane(run, c) {
  const inp = none(), ring = run.ring;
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
      inp.roll = steer(c, aim + s * carrot, RUNWAY.z, 2.5);
      const slopeY = RUNWAY.h + Math.max(0, along - 100) * .087;
      const gDes = h < 6 ? -.03 : clamp(-.087 + (slopeY - c.y) * .01, -.2, .05);
      inp.pitch = slope(c, gDes, 4);
      if (h < 6 || c.v > vWant + 2) inp.ease = 1; else if (c.v < vWant - 1) inp.thrust = 1;
      return inp;
    }
  }
  const d = Math.hypot(tx - c.x, tz - c.z);
  inp.roll = steer(c, tx, tz, 2.4);
  const h = agl(run, c);
  let gDes = clamp(Math.atan2(ty - c.y, d), -.3, .25);
  if (h < 25) gDes = Math.max(gDes, .12);
  inp.pitch = slope(c, gDes, 3);
  if (c.v < vWant - 2) inp.thrust = 1; else if (c.v > vWant + 3) inp.ease = 1;
  return inp;
}

// ── Rocket belt ─────────────────────────────────────────────
function jet(run, c) {
  const inp = none();
  const ring = run.ring, pad = run.pads.find(p => !p.done);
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
  const inp = none(), ring = run.ring, t = run.target;
  const h = agl(run, c);
  if (c.phase === 'freefall') {
    const open = !ring ? h < 520 : h < 260;
    if (open) { inp.action = true; return inp; }
    let g = ring || t;
    const until = y => Math.max(2,(c.y - y)/(.5*(54 - c.vy)));
    // Nearly through this hoop and on line for it: start moving toward the next one.
    const eta = ring ? (c.y - ring.y)/Math.max(10,-c.vy) : 0;
    const after = ring && run.rings[run.rings.indexOf(ring) + 1];
    if (ring && eta < 1.8 && Math.hypot(c.x + c.vx*eta - ring.x, c.z + c.vz*eta - ring.z) < ring.r*.55) g = after || t;
    const time = until(g === t ? t.y + 430 : g.y);
    // Speed builds toward what a tilt gives over a few seconds. Solve for the tilt
    // whose drift, with the speed already carried, covers the distance in time.
    const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
    const control = (dx,dz,tilt) => {
      const wind = run.wind[0]*dx + run.wind[1]*dz;
      const need = (g.x-c.x)*dx + (g.z-c.z)*dz - wind*time, speed = c.vx*dx + c.vz*dz - wind;
      const carry = 3.2*(1 - Math.exp(-time/3.2));
      const target = clamp((need - speed*carry)/(time - carry)/115,-.55,.55);
      return clamp((target-tilt)*5,-1,1);
    };
    inp.pitch = -control(-sin,-cos,c.tiltForward);
    inp.roll = control(cos,-sin,c.tiltRight);
    return inp;
  }
  if (c.phase === 'deploy') return inp;
  // Canopy: work in the moving air. By touchdown the wind will have carried us, and
  // the ferry itself, this far, so aim for where the target will be in that frame.
  const hT = c.y - t.y, left = hT / 4.05, [wx, wz] = run.wind;
  const goal = { x: t.x + ((t.vx || 0) - wx) * left, z: t.z + ((t.vz || 0) - wz) * left };
  const dist = Math.hypot(goal.x - c.x, goal.z - c.z), need = heightHome(c, goal);
  // Flare for the roof or the deck coming up, not for whatever is still underneath.
  if (h < 2.1 || (hT < 2.1 && hT > -1 && dist < 14)) { inp.pitch = 1; return inp; }
  const ap = run.ap || (run.ap = {});
  // Hold over a point short of the target, on the side we first came from, and leave
  // it when the glide just reaches, allowing for height the turn in will cost.
  if (!ap.final) {
    // The ferry is long and thin, so come up it from astern.
    const from = ap.from ??= t.kind === 'deck' ? -Math.PI/2 * Math.sign(t.vx) : Math.atan2(c.x - goal.x, c.z - goal.z);
    if (hT < need + 11) ap.final = true;
    else { orbit(c, { x: goal.x + Math.sin(from)*75, z: goal.z + Math.cos(from)*75 }, 28, inp, 0); inp.pitch = 0; return inp; }
  }
  // Come in a little high and pull down the front risers to steepen onto the spot.
  // Too high for that, take a longer way.
  const spare = hT - need, facing = Math.abs(wrap(bearing(c, goal.x, goal.z) - c.yaw)) < .5;
  weave(c, goal, spare > dist*.2 + 4 ? dist * (hT - dist*.12) / Math.max(need, 1) : 0, dist, ap, inp, 1.6);
  if (facing && spare > 1 && h > 4) inp.pitch = -clamp(spare / 5, 0, 1);
  return inp;
}

// Height a canopy needs to turn toward a point and glide straight to it. Turns are
// dear: banked over it sinks faster and covers no ground toward the target.
function heightHome(c, goal) {
  const RATE = .62, RADIUS = 17, f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], side = [Math.cos(c.yaw), -Math.sin(c.yaw)];
  let x = c.x, z = c.z, turn = 0;
  for (let i = 0; i < 3; i++) {
    const want = -wrap(Math.atan2(-(goal.x - x), -(goal.z - z)) - c.yaw);
    turn = Math.abs(want);
    const ahead = RADIUS * Math.sin(turn), over = Math.sign(want) * RADIUS * (1 - Math.cos(turn));
    x = c.x + f[0] * ahead + side[0] * over; z = c.z + f[1] * ahead + side[1] * over;
  }
  return 5.2 * turn / RATE + Math.max(0, Math.hypot(goal.x - x, goal.z - z) - 4) / 2.55;
}

// Reach a point exactly with a craft that can only glide: if the glide would carry
// past it, fly a longer way there in S-turns.
function weave(c, goal, reach, dist, ap, inp, k) {
  const here = Math.atan2(-(c.x - goal.x), -(c.z - goal.z));
  const swing = dist > 12 ? Math.acos(clamp(dist / Math.max(reach, 1), .45, 1)) : 0;
  const off = wrap(here - (ap.line ??= here));
  if (Math.abs(off) > .12 + 8 / dist) ap.side = Math.sign(off);
  inp.roll = clamp(turnTo(c, bearing(c, goal.x, goal.z) + (ap.side || 1) * swing, k), -.8, .8);
}
