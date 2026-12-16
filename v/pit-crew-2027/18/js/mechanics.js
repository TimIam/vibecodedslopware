import { v, pi, clamp, ease, black, steel, white, gold } from './stage.js';
import { wheel } from './formula.js';
import { COMPOUNDS } from './data.js';

import { skeleton, muscle } from './rig.js';
import { walk, wander, stroll } from './footwork.js';
import { mix } from './motion.js';
// Slow breathing, head turns and gestures only during idle time. Preserve
// the accumulated phase when a call interrupts a resting pose.
const crewTime = (t, form) => t - 0.58 * (form.idleTime || 0);
export function person(G, team, t, bend, grip, height, span, step = 0, role = '', twist = 0, motion = {}) {
  const { c1: c, c2: a } = team;
  const rig = skeleton(t, bend, grip, height, span, step, motion);
  const hip = rig.pelvis.y,
    angle = rig.angle;
  G.ao(0, 0, 1.17, 0.89);
  G.soft(black, 0, hip, 0, 0.333, 0.274, 0.398, 0, 0, 0, 'cloth');
  G.local(0, hip, 0, 0, -angle, () => {
    G.soft(c, 0, 0.297, 0, 0.333, 0.534, 0.46, 0, 0, 0, 'cloth');
    G.soft(black, -0.028, 0.201, 0, 0.306, 0.245, 0.476, 0, 0, 0, 'cloth');
    G.soft(a, 0, 0.42, 0, 0.339, 0.062, 0.476);
    G.soft(black, 0, 0.539, 0, 0.262, 0.103, 0.293);
    G.text('VCS', white, -0.171, 0.346, 0, 0.303, 0.116, 0, -pi / 2);
    if (role) G.text(role, white, -0.185, 0.229, 0, 0.239, 0.07, 0, -pi / 2);
  });
  G.local(
    rig.neck.x,
    rig.neck.y,
    0,
    0.12 * Math.sin(t * 1.8) + twist + (motion.gait?.look || 0),
    -0.21 - 0.31 * bend + 0.035 * Math.sin(t * 4),
    () => {
      G.ball(c, 0, 0.05, 0, 0.401, 0.408, 0.374, 0, 0, 0, 'paint');
      G.soft(black, 0.107, 0.054, 0, 0.26, 0.183, 0.37);
      G.ball('#16405c', 0.144, 0.062, 0, 0.233, 0.149, 0.372, 0, 0, 0, 'paint');
      G.ball('#79d3ee', 0.154, 0.095, 0, 0.215, 0.039, 0.347);
      G.soft(c, 0.104, -0.046, 0, 0.251, 0.111, 0.316);
      G.soft(black, 0.158, -0.055, 0, 0.16, 0.044, 0.228);
      G.ball(a, -0.041, 0.11, 0, 0.321, 0.311, 0.144);
      G.ball(black, -0.045, 0.046, 0, 0.352, 0.076, 0.389);
      for (const s of [-1, 1]) G.part('disk', a, -0.021, 0.044, s * 0.19, 0.081, 0.013, 0.081, pi / 2);
    },
  );
  for (const { side: s, leg, arm } of rig.limbs) {
    const { root: top, joint: knee, end: foot } = leg;
    muscle(G, leg, 0.204, black);
    muscle(G, arm, 0.164, c);
    G.link(top, knee, 0.204, black, 'cloth', 'round', 0.191);
    G.link(top.clone().add(v(0, 0, 0.094 * s)), knee.clone().add(v(0, 0, 0.082 * s)), 0.042, c);
    G.ball(black, knee.x, knee.y, knee.z, 0.214, 0.229, 0.195);
    G.link(knee, foot, 0.166, black, 'cloth', 'round', 0.148);
    G.link(foot, foot.clone().lerp(knee, 0.22), 0.176, c);
    G.local(foot.x, foot.y, foot.z, motion.gait?.feet[s].yaw || 0, motion.gait?.feet[s].pitch || 0, () => {
      G.soft(black, 0.061, -0.037, 0, 0.322, 0.129, 0.16);
      G.soft('#555f70', 0.071, -0.084, 0, 0.317, 0.043, 0.16);
    });
    const { root: shoulder, joint: elbow, end: hand } = arm;
    G.ball(c, shoulder.x, shoulder.y, shoulder.z, 0.201, 0.185, 0.188);
    G.link(shoulder, elbow, 0.165, c, 'cloth', 'round', 0.158);
    G.link(shoulder.clone().lerp(elbow, 0.28), shoulder.clone().lerp(elbow, 0.45), 0.173, a);
    G.ball(black, elbow.x, elbow.y, elbow.z, 0.157, 0.155, 0.156);
    G.link(elbow, hand, 0.146, black, 'cloth', 'round', 0.135);
    G.link(elbow.clone().lerp(hand, 0.53), elbow.clone().lerp(hand, 0.82), 0.151, c);
    G.link(elbow.clone().lerp(hand, 0.79), elbow.clone().lerp(hand, 0.88), 0.149, white);
    G.soft(black, hand.x, hand.y, hand.z, 0.165, 0.141, 0.129);
    G.soft(a, hand.x + 0.008, hand.y + 0.045, hand.z, 0.122, 0.056, 0.121);
  }
}

// Jack origin is the pickup point. The head stays under the chassis while the
// front handle swings outboard. Pull the cradle clear before stepping aside.
export function jack(G, team, t, front, st, show, form) {
  const key = front ? 'd' : 'a',
    j = st?.jacks[key],
    dir = front ? 1 : -1;
  const lift = st?.lift[front ? 1 : 0] || 0;
  const elapsed = (j?.t || 0) + (st?.release.t || 0);
  const away = !st || st.done || j.st === 'down',
    withdraw = away ? (!st || st.done || st.keepTyres ? 1 : ease(elapsed / 0.31)) : 0;
  const approach = st?.working
    ? ease(st.clock / 0.24) * (st.offset < 0 ? 1 : ease(1 - st.offset / 13))
    : st?.phase === 'leave'
      ? 1
      : 0;
  const deploy = show ? 1 : ease(form.deploy),
    ready = show ? 1 : ease(form.ready);
  const reset = st?.phase === 'arrive' ? 1 - ease((st.t - 0.32) / 0.42) : 0;
  const side = show
    ? 0
    : front
      ? Math.max(st ? withdraw : 0, reset * (form.previous ? 1 : 0))
      : Math.max(1 - approach, withdraw);
  const turned =
    front && (j?.st === 'drop' || j?.st === 'down') ? 1 - ease((st.release.t - 0.02) / 0.29) : lift;

  const base = front ? 2.408 : 2.22;
  // Use the same approach scale as the broadcast car. Only the pushing end travels.
  const pushing = st?.settle > 0 && dir * st.offset > 0;
  const offset = front && st && st.carX>256 && st.phase!=='leave' && !st.done
    ? (st.carX-256)/14 : pushing ? st.offset*.412/14 : 0;
  const handle = (q) => 0.526 + 1.029 * Math.cos(1.313 - 0.78 * q) + 0.631 + 0.12 * q;
  const length = handle(lift);
  const dock = (away, up, turn) => {
    const pivot = front ? (show ? 0.47 : turn * 0.48 + away * 0.26) : -0.23 * away;
    const out = show ? 0.16 : away * 0.48 + (1 - up) * 0.065;
    const facing = (front ? pi : 0) - pivot;
    return [
      dir * (base + out) + offset*(1-away) - handle(up) * Math.cos(facing),
      away * (front ? 1.62 : 1.67) + handle(up) * Math.sin(facing),
      facing,
    ];
  };
  const off = !show && form.deploy < 1 ? wander(form, [dir * 4.89, 2.35], 0.24) : null;
  const standby = [dir * 4.85, 2.35, front ? 2.92 : 0.23];
  const park = clamp((form.pack || 0) / 0.4);
  const collect = park ? park : deploy;
  const pose = park
    ? walk(standby, [dir * 4.89, 3.27, -pi / 2], clamp((park - 0.17) / 0.83))
    : deploy < 1
      ? walk(standby, dock(front ? 0 : 1, 0, 0), clamp((deploy - 0.17) / 0.83))
      : side
        ? walk(dock(0, 0, turned), dock(1, 0, turned), side)
        : walk(dock(0, 0, turned - lift), dock(0, 1, turned - lift + 1), lift);
  if (pushing && !side && Math.abs(st.startOffset)>4) {
    const from = dock(0,0,0), to = [...from];
    to[0] -= offset;
    from[0] = to[0] + st.startOffset*(front?1:.412)/14;
    const gait = walk(from,to,1-st.offset/st.startOffset);
    pose.feet=gait.feet;
    pose.bob=gait.bob;
  }
  if (park === 1) {
    const back = stroll(
      [dir * 4.89, 3.27, -pi / 2],
      [dir * 5.59, 12.8, -pi / 2],
      clamp((form.pack - 0.4) / 0.6),
    );
    returningCrew(G, team, t, back);
  } else if (collect < 0.17 && off) {
    returningCrew(G, team, t, collect ? stroll([off.x, off.z, off.yaw], standby, collect / 0.17) : off);
  }
  // Handle and hands follow one transform during the roll to and from the wall.
  G.local(
    pose.x + length * Math.cos(pose.yaw),
    0,
    pose.z - length * Math.sin(pose.yaw),
    pose.yaw - pi,
    0,
    () => {
      G.ao(0.55, 0, 1.61, 0.69);
      const h = (front ? 0.095 : 0.139) + lift * 0.194;
      for (const s of [-1, 1]) {
        G.part('disk', black, 0.526, 0.11, 0.225 * s, 0.219, 0.095, 0.219, pi / 2);
        G.part('disk', steel, 0.526, 0.11, 0.278 * s, 0.119, 0.024, 0.119, pi / 2);
        G.part('disk', black, 0.196, 0.055, 0.141 * s, 0.102, 0.07, 0.102, pi / 2);
        G.link(v(0.544, 0.115, 0.154 * s), v(0, h - 0.043, 0.139 * s), 0.077, gold, 'paint', 'block');
        G.box(black, 0.027, h - 0.015, 0.134 * s, 0.175, 0.034, 0.077);
      }
      G.box(steel, 0, h - 0.043, 0, 0.105, 0.051, 0.31);
      G.soft(black, 0, h - 0.013, 0, 0.21, 0.055, 0.265);
      G.link(v(0.526, 0.118, 0), v(0.081, h - 0.037, 0), 0.071, steel);
      G.box(black, 0.526, 0.117, 0, 0.16, 0.139, 0.48);
      const angle = 1.313 - 0.78 * lift;
      const x = 0.526 + 1.029 * Math.cos(angle),
        y = 0.129 + 1.029 * Math.sin(angle);
      for (const s of [-1, 1]) {
        G.link(v(0.526, 0.129, s * 0.166), v(x, y, s * 0.11), 0.062, gold, 'paint');
        G.link(v(x, y, s * 0.085), v(x, y, s * 0.299), 0.059, black);
      }
      G.link(v(x, y, -0.31), v(x, y, 0.31), 0.04, steel);
      G.link(v(0.526, 0.128, 0), v(x, y, 0), 0.045, black);
      const bend = 0.25 * ready + 0.628 * lift + (pushing ? .16*Math.sin(pi*clamp(st.settle/st.pushTime)) : 0),
        reach = 0.631 + 0.12 * lift;
      if (collect < 0.17 || park === 1) return;
      G.local(x + reach, 0, 0, pi, 0, () =>
        person(
          G,
          team,
          crewTime(t, form) + (front ? 1 : 2),
          bend,
          reach,
          y,
          0.202,
          0.062 * lift,
          front ? 'FRONT' : 'REAR',
          (1 - deploy) * (front ? 0.07 : 1.18) + 0.13 * Math.sin(crewTime(t, form)),
          { gait: pose, relax: ease((park - 0.79) / 0.21) },
        ),
      );
    },
  );
}

function returningCrew(G, team, t, pose) {
  place(G, pose, () => person(G, team, t, 0.03, 0.22, 0.89, 0.22, 0, 'CREW', 0, { gait: pose, relax: 1 }));
}
const moving = (x) => 4 * x * (1 - x);
function place(G, pose, fn) {
  G.local(pose.x, 0, pose.z, pose.yaw, 0, fn);
}
export function corner(G, team, t, w, st, show, form) {
  const rear = w.id[0] === 'R',
    s = w.id[1] === 'L' ? -1 : 1;
  if (show && s === 1) return;
  const x = rear ? -1.68 : 1.62,
    z = 0.822 * s,
    width = rear ? 0.405 : 0.33;
  const phase = crewTime(t, form) + x * 1.8 + s,
    seed = (rear ? 1 : 0) + (s > 0 ? 2 : 0);
  const deploy = show ? 1 : clamp(((form.deploy || 0) - 0.041 * seed) / 0.867);
  const pack = form.pack || 0;
  // Convert a garage mark to this hub's local coordinates.
  const mark = (X, Z, Y) => [0.822 - s * Z, s * (X - x), Y - (s * pi) / 2];
  const row = s > 0 ? 3.14 : 1.46;
  const facing = 2.63 + seed * 0.075;

  const ready = show ? 1 : ease(form.ready),
    idle = 1 - deploy;
  const engage = ease(w.pose || 0),
    back = ease(w.clear || 0);
  const lift = (st?.lift[rear ? 0 : 1] || 0) * 0.194;
  const outgoing = form.previous;
  const turnover = outgoing && form.turnaround < 1 && (!st || st.phase === 'leave' || st.phase === 'arrive');
  const q = turnover
    ? outgoing.keepTyres
      ? 0
      : 1
    : st?.phase === 'leave'
      ? 0
      : w.st === 'swap'
        ? ease(w.t / 0.32)
        : ['on', 'warm', 'done'].includes(w.st)
          ? 1
          : 0;
  const returning = turnover ? ease(form.turnaround) : 0;
  const recoil = w.st === 'off' ? 0.021 * Math.sin(65 * t) : 0;
  const gap = (show ? 0.72 : 0.39) - engage * 0.38 + back * 0.45;
  G.local(x, 0, z, (s * pi) / 2, 0, () => {
    // Kneel only once the car is in the lane. The tool comes back before
    // either carrier crosses the spindle, then seats on the fresh nut.
    const muzzle = 0.226 + gap;
    const rack = ease((pack - 0.32) / 0.14);
    const stationX = rear ? -2.35 : 2.16;
    const idleGun = wander(form, [stationX, row + 0.12], 0.34, mark);
    const gunHome = [idleGun.x, idleGun.z, idleGun.yaw];
    const hook = mark(stationX + (s < 0 ? (rear ? -0.77 : 0.77) : 0), 3.56, -pi / 2);
    // The far row crosses the empty box facing forward, then turns in
    // place on the lane side. Keep loaded wheels clear of the gun operators.
    const cross = (from, to, q) => {
      if (s > 0 || show || pack) return walk(from, to, q);
      const face = [from[0], from[1], pi];
      const across = [to[0], to[1], pi];
      if (q < 0.14) return walk(from, face, q / 0.14);
      if (q < 0.76) return walk(face, across, (q - 0.14) / 0.62);
      return walk(across, to, (q - 0.76) / 0.24);
    };
    const gun =
      !pack && !deploy
        ? idleGun
        : pack
          ? walk(gunHome, hook, clamp(pack / 0.34))
          : back
            ? walk([-muzzle - 0.915 + back * 0.45, 0, 0], [-muzzle - 1.365 + back * 0.45, 0, 0], back)
            : engage
              ? walk([-1.531, 0, 0], [-1.151, 0, 0], engage)
              : cross(gunHome, [-muzzle - 0.915, 0, 0], deploy);
    const h = mix(mix(1.025, 0.668, ready) + engage * (0.362 + lift - 0.668) + 0.255 * back, 0.84, rack);
    const lean = mix(0.046, 0.685, ready) + 0.249 * engage - 0.24 * back;
    if (rack === 1) {
      const X = stationX + (s < 0 ? (rear ? -0.77 : 0.77) : 0);
      const back = stroll(hook, mark(X + (rear ? 0.47 : -0.47), 12.8, -pi / 2), clamp((pack - 0.46) / 0.54));
      returningCrew(G, team, t, back);
    }
    place(G, gun, () => {
      if (rack < 1)
        person(
          G,
          team,
          phase,
          lean,
          0.709 - 0.195 * (1 - ready),
          h,
          0.093,
          0,
          'GUN',
          idle * 0.22 * Math.sin(phase),
          { gait: gun, relax: rack },
        );
      const a = 0.915 - 0.195 * (1 - ready) + recoil;
      G.link(v(a, h, 0), v(a - 0.352, h, 0), 0.115, steel);
      G.soft(gold, a - 0.228, h, 0, 0.237, 0.179, 0.145);
      G.link(v(a - 0.25, h, 0), v(a - 0.319, h - 0.193, 0), 0.084, black);
      G.link(v(a - 0.319, h - 0.193, 0), v(-0.34, 0.025, 0.286), 0.039, black);
      if (rack) {
        G.box(black, a - 0.2, 0.707, 0, 0.38, 0.086, 0.45);
        G.box(steel, a - 0.2, 0.35, 0, 0.13, 0.7, 0.39);
      }
    });
    for (const side of [-1, 1]) {
      const old = side < 0,
        sign = s * side;
      const a = phase + side * 2.8;
      const relay = turnover ? moving(returning) : 0;
      const bodyZ = sign * (0.975 - 0.158 * engage);
      const reach = mix(0.44, 0.53, ready) + engage * 0.089;
      const bx = -1.21 - gap * 0.48 + back * 0.23 - 0.65 * relay;
      const bend = 0.058 + 0.312 * ready + 0.44 * engage;
      // Clear the used tyre outboard before the fresh one swings across the hub.
      const transfer = turnover
        ? old
          ? q
          : 1
        : w.st === 'swap'
          ? old
            ? ease(w.t / 0.205)
            : 1 - ease((w.t - 0.115) / 0.205)
          : old
            ? q
            : 1 - q;
      const allow =
        ((!!st && st.phase !== 'leave') || form.compound !== 'none' || old) &&
        (turnover ? (old ? !outgoing.keepTyres : st?.phase === 'leave' || !st?.keepTyres) : !st?.keepTyres);
      const handoff = turnover
        ? old
          ? 1 - ease((returning - 0.2) / 0.32)
          : ease((returning - 0.46) / 0.31)
        : 1;
      const carry = allow && (transfer > 0 || w.st === 'swap') && handoff > 0;
      // Plant the inside foot and turn the shoulders in before the hub is exposed.
      const atHub = old
        ? w.st === 'off'
          ? ease((w.mash / w.need) * 1.6)
          : w.st === 'swap'
            ? 1 - transfer
            : 0
        : w.st === 'swap'
          ? 1 - transfer
          : w.st === 'on' || w.st === 'warm'
            ? 1 - ease(w.t / 0.19)
            : 0;
      const yaw = sign * (0.14 + 0.22 * ready + 0.39 * atHub);
      const work = [bx + 0.28 * atHub, bodyZ - sign * 0.214 * atHub, yaw];
      const aisle = rear ? -1.14 : 3.63;
      const offX = rear ? -3.83 : 1.08;
      const stand = wander(form, [old ? offX : aisle, row + (rear ? 0.04 : -0.12)], old ? 0.42 : 0.25, mark);
      const home = [stand.x, stand.z, stand.yaw];
      const prep = pack ? clamp((pack - (s < 0 ? 0.21 : 0)) / 0.41) : deploy;
      const grip = old || !allow ? 1 : ease((prep - 0.22) / 0.18);
      const crouch = old || !allow ? 0 : ease(prep / 0.21) * (1 - grip);
      const collect = mark(aisle - 0.09, row - 0.18, 2.04);
      let pose;
      if (!prep) pose = stand;
      else if (old) {
        pose = pack
          ? stroll(home, mark(offX, 12.8, -pi / 2), clamp((pack - (s < 0 ? 0.22 : 0.03)) / 0.74))
          : cross(home, work, prep);
      } else if (pack || allow) {
        const exit = mark(aisle, 12.8, -pi / 2);
        const travel = pack ? clamp((pack - (s < 0 ? 0.38 : 0.17)) / 0.59) : clamp((deploy - 0.4) / 0.6);
        pose =
          prep < 0.4
            ? walk(home, collect, clamp(prep / 0.21))
            : pack
              ? travel < 0.21
                ? walk(collect, mark(aisle, row, -pi / 2), travel / 0.21)
                : walk(mark(aisle, row, -pi / 2), exit, (travel - 0.21) / 0.79)
              : cross(collect, work, travel);
      } else pose = cross(home, work, deploy);
      if (deploy === 1 && !show) {
        const baseZ = sign * (0.975 - 0.158 * engage);
        const pivot = sign * (0.14 + 0.22 * ready);
        const rest = [-1.3972, sign * 0.975, pivot];
        const reachHub = [-1.2148, sign * 0.817, pivot];
        if (atHub)
          pose = walk([bx, baseZ, pivot], [bx + 0.28, baseZ - sign * 0.214, pivot + sign * 0.39], atHub);
        else if (relay) pose = walk(rest, [rest[0] - 0.65, rest[1], pivot], relay);
        else if (engage) pose = walk(rest, reachHub, engage);
      }
      const { x: px, z: pz, yaw: turn } = pose;
      const h = mix(0.82, 0.602, ready) - 0.139 * engage;
      const d = ease(transfer * 1.85),
        u = ease((transfer - 0.18) / 0.82);
      const service = show ? 1 : ease((deploy - 0.967) / 0.033);
      const wheelPose = grip ? [px, pz, turn] : collect;
      const angle = wheelPose[2] - Math.atan2(Math.sin(wheelPose[2]), Math.cos(wheelPose[2])) * service;
      const ax = mix(
        wheelPose[0] + 0.57 * Math.cos(wheelPose[2]),
        mix(0, bx + reach * Math.cos(yaw) + 0.062, d),
        service,
      );
      const ay = mix(mix(0.363, h, grip), mix(0.362 + lift, mix(0.363, h, handoff), d), service);
      const az = mix(
        wheelPose[1] - 0.57 * Math.sin(wheelPose[2]),
        (bodyZ - reach * Math.sin(yaw)) * u,
        service,
      );
      const hands = {};
      for (const hand of [-1, 1]) {
        const dx = ax - px - width * 0.49 * Math.cos(angle) + 0.258 * hand * Math.sin(angle);
        const dz = az - pz + width * 0.49 * Math.sin(angle) + 0.258 * hand * Math.cos(angle);
        const target = v(
          dx * Math.cos(turn) - dz * Math.sin(turn),
          ay + 0.122,
          dx * Math.sin(turn) + dz * Math.cos(turn),
        );
        hands[hand] = v(reach, h + 0.076, hand * 0.25).lerp(target, carry ? Math.max(crouch, grip) : atHub);
      }
      place(G, pose, () =>
        person(
          G,
          team,
          a,
          bend + 0.115 * atHub + 0.79 * crouch,
          reach,
          h + 0.076,
          0.25,
          0,
          old ? 'OFF' : 'ON',
          idle * 0.24 * Math.sin(a),
          {
            hands: (carry && (grip || crouch)) || atHub ? hands : null,
            fold: old && !carry && !atHub ? stand.fold * (1 - ease(prep / 0.22)) : 0,
            relax: carry ? 1 - Math.max(grip, crouch) : idle,
            gait: pose,
          },
        ),
      );
      if (carry) {
        const compound = old
          ? outgoing && turnover
            ? outgoing.oldCompound
            : st.oldCompound
          : st?.phase === 'leave'
            ? form.compound
            : st?.compound || form.compound;
        G.ao(ax, az, 0.6, 0.94);
        G.local(ax, ay, az, angle + (-s * pi) / 2, 0, () =>
          wheel(G, 0, 0, 0, s, (COMPOUNDS[compound] || COMPOUNDS.soft).color, width, 0, true),
        );
      }
    }
  });
}

export function fueler(G, team, t, st, form) {
  const deploy = form.deploy || 0,
    ready = ease(form.ready || 0);
  const on = ease(st?.fuel.pose || 0);
  const pack = clamp((form.pack || 0) / 0.41);
  const waiting = wander(form, [0.01, 3.56], 0.27);
  const start = [waiting.x, waiting.z, waiting.yaw],
    end = [-0.062, 2.66, pi / 2];
  const pose =
    !pack && !deploy
      ? waiting
      : pack
        ? walk(start, [0.01, 3.56, -pi / 2], pack)
        : on
          ? walk(end, [-0.14, 1.588, pi / 2], on)
          : walk(start, end, deploy);
  const h = 1.028 - 0.238 * ready;
  const grip = 0.456 + 0.184 * ready;
  place(G, pose, () => {
    if (pack < 1)
      person(G, team, crewTime(t, form), 0.047 + 0.523 * ready, grip, h, 0.116, 0, 'FUEL', 0.44 * (1 - deploy), {
        gait: pose,
        relax: ease((pack - 0.78) / 0.22),
      });
    G.link(v(grip - 0.11, h, 0), v(grip + 0.307, h - 0.113, 0), 0.126, steel);
    G.soft(gold, grip - 0.042, h, 0, 0.237, 0.206, 0.268);
  });
  const x = pose.x + grip * Math.cos(pose.yaw),
    z = pose.z - grip * Math.sin(pose.yaw);
  let prev = v(x, h, z);
  for (let i = 1; i <= 16; i++) {
    const u = i / 16,
      p = v(
        mix(x, 0.14, u) + 0.341 * Math.sin(pi * u),
        0.071 + (h - 0.071) * Math.exp(-u * 11),
        mix(z, 4.43, u),
      );
    G.link(prev, p, 0.079, i % 5 === 0 ? gold : black);
    prev = p;
  }
  if (pack === 1)
    returningCrew(
      G,
      team,
      t,
      stroll([0.01, 3.56, -pi / 2], [0.56, 12.8, -pi / 2], clamp((form.pack - 0.41) / 0.59)),
    );
  if (pack === 1) G.box(steel, 0.01, 0.46, 4.01, 0.22, 0.918, 0.21);
}

// Smaller silhouette rigs for adjacent garages. Each team reacts to its own car.
export function neighbors(G, team, t, car, state = {}) {
  const deploy = state.deploy || 0;
  const bent = ease((deploy - 0.72) / 0.28) * (car?.state === 'box' ? 1 : 0.55);
  for (const s of [-1, 1])
    for (const x of [-3, -1.92, -0.89, 0.66, 1.62, 2.68]) {
      const k = crewTime(t, state) + x * 3 + s,
        rest = 1 - bent;
      const row = s > 0 ? 3.22 : 1.5;
      const home = [x, row + 0.17 * Math.sin(x * 7 + s), 2.71 + 0.15 * Math.cos(x)];
      const idle = wander(state, home, 0.37);
      const pose = deploy
        ? stroll([idle.x, idle.z, idle.yaw], [x * 0.92, s * 2.04, (s * pi) / 2], deploy)
        : idle;
      place(G, pose, () => {
        const { pelvis, limbs, neck, chest } = skeleton(k, bent * 0.81, 0.62, 0.59, 0.16, 0, {
          fold: Math.abs(x) < 2 ? idle.fold * (1 - ease(deploy / 0.23)) : 0,
          relax: rest,
          gait: pose,
        });
        G.ao(0, 0, 1.08, 0.84);
        // One continuous shoulder surface with a separate belt below it.
        const belt = pelvis.clone().lerp(chest, 0.19);
        G.link(pelvis, belt, 0.355, team.c2, 'cloth', 'block', 0.433);
        G.link(belt, chest, 0.37, team.c1, 'cloth', 'block', 0.48);
        G.ball(team.c1, neck.x, neck.y, 0, 0.414, 0.42, 0.408);
        G.soft(black, neck.x + 0.142, neck.y, 0, 0.222, 0.147, 0.377);
        G.box(team.c2, neck.x + 0.208, neck.y + 0.076, 0, 0.092, 0.035, 0.309);
        for (const { leg, arm, side } of limbs) {
          G.link(leg.root, leg.joint, 0.18, black);
          G.link(leg.joint, leg.end, 0.15, black);
          G.local(leg.end.x, leg.end.y, leg.end.z, pose.feet[side].yaw, 0, () =>
            G.box(black, 0.06, -0.033, 0, 0.28, 0.146, 0.149),
          );
          G.link(arm.root, arm.joint, 0.16, team.c1);
          G.link(arm.joint, arm.end, 0.13, black);
        }
      });
    }
  for (let s of [-1, 1]) {
    const pose = walk([s * 4.37, 2.02, 2.65], [3.69 * s, 0, s < 0 ? 0 : pi], deploy);
    place(G, pose, () => {
      person(G, team, crewTime(t, state) + s, 0.1 + 0.63 * bent, 0.595, 1.094 - 0.417 * bent, 0.18, 0, '', 0, { gait: pose });
      G.link(v(0.595, 1.094 - 0.417 * bent, 0), v(0.93, 0.124, 0), 0.077, gold);
      G.box(gold, 1.16, 0.093, 0, 0.68, 0.085, 0.31);
    });
  }
}
