import { v, pi, clamp, ease, black, steel, white, gold } from './stage.js';
import { wheel } from './formula.js';
import { COMPOUNDS } from './data.js';

import { skeleton, muscle } from './rig.js';
import { mix } from './motion.js';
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
    0.12 * Math.sin(t * 1.8) + twist,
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
    const { root: top, joint: knee, end: foot } = leg,
      footX = foot.x;
    muscle(G, leg, 0.204, black);
    muscle(G, arm, 0.164, c);
    G.link(top, knee, 0.204, black, 'cloth', 'round', 0.191);
    G.link(top.clone().add(v(0, 0, 0.094 * s)), knee.clone().add(v(0, 0, 0.082 * s)), 0.042, c);
    G.ball(black, knee.x, knee.y, knee.z, 0.214, 0.229, 0.195);
    G.link(knee, foot, 0.166, black, 'cloth', 'round', 0.148);
    G.link(foot, foot.clone().lerp(knee, 0.22), 0.176, c);
    G.soft(black, footX + 0.061, foot.y - 0.037, foot.z, 0.322, 0.129, 0.16);
    G.soft('#555f70', footX + 0.071, foot.y - 0.073, foot.z, 0.317, 0.043, 0.16);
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
    ? ease(st.clock / 0.24) * ease(1 - Math.abs(st.offset) / 13)
    : st?.phase === 'leave'
      ? 1
      : 0;
  const deploy = show ? 1 : ease(form.deploy),
    ready = show ? 1 : ease(form.ready);
  const reset = st?.phase === 'arrive' ? 1 - ease((st.t - 0.32) / 0.42) : 0;
  const side = show
    ? 0
    : front
      ? Math.max(1 - deploy, st ? withdraw : 0, reset * (form.previous ? 1 : 0))
      : Math.max(1 - approach, withdraw);
  const turned = front && (j?.st === 'drop' || j?.st === 'down') ? 1 - ease((st.release.t - 0.02) / 0.29) : lift;
  const pivot = front ? (show ? 0.47 : turned * 0.48 + side * 0.26) : -0.23 * side;
  const out = show ? 0.16 : side * 0.48 + (1 - lift) * 0.065;
  const base = front ? 2.408 : 2.22;
  const offset = st && front && st.carX > 256 && st.phase !== 'leave' && !st.done ? (st.carX - 256) / 14 : 0;
  const z = side * (front ? 1.62 : 1.67) + (1 - deploy) * (front ? 0.86 : 0.42);
  const walking = Math.min(1, 4 * (deploy * (1 - deploy) + side * (1 - side) + lift * (1 - lift)));
  G.local(dir * (base + out) + offset, 0, z, (front ? 0 : pi) - pivot, 0, () => {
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
    const bend = 0.25 * ready + 0.628 * lift,
      reach = 0.631 + 0.12 * lift;
    G.local(x + reach, 0, 0, pi, 0, () =>
      person(
        G,
        team,
        t + (front ? 1 : 2),
        bend,
        reach,
        y,
        0.202,
        0.062 * lift,
        front ? 'FRONT' : 'REAR',
        0.38 * (1 - deploy) * Math.sin(t),
        { walk: walking, sideStep: 0.8 },
      ),
    );
  });
}

const moving = (x) => 4 * x * (1 - x);
const drift = (t, seed) => 0.5 - 0.5 * Math.cos(t * 0.94 + seed);
export function corner(G, team, t, w, st, show, form) {
  const rear = w.id[0] === 'R',
    s = w.id[1] === 'L' ? -1 : 1;
  if (show && s === 1) return;
  const x = rear ? -1.68 : 1.62,
    z = 0.822 * s,
    width = rear ? 0.405 : 0.33;
  const phase = t + x * 1.8 + s,
    seed = (rear ? 1 : 0) + (s > 0 ? 2 : 0);
  const deploy = show ? 1 : ease((form.deploy - 0.041 * seed) / 0.867);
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
    const pace = drift(phase, 0),
      walk = moving(deploy);
    const muzzle = 0.226 + gap + recoil + idle * (0.03 + 0.35 * pace);
    const h = mix(1.025, 0.668, ready) + engage * (0.362 + lift - 0.668) + 0.255 * back;
    const lean = mix(0.046, 0.685, ready) + 0.249 * engage - 0.24 * back;
    G.local(
      -muzzle - 0.915,
      0,
      idle * (rear ? -s : s) * (0.36 + 0.34 * pace),
      idle * 1.07 * Math.sin(0.74 * phase),
      0,
      () => {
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
          idle * 0.41 * Math.sin(phase),
          { walk: walk + idle * 0.29 * Math.abs(Math.sin(phase)) },
        );
        const a = 0.915 - 0.195 * (1 - ready);
        G.link(v(a, h, 0), v(a - 0.352, h, 0), 0.115, steel);
        G.soft(gold, a - 0.228, h, 0, 0.237, 0.179, 0.145);
        G.link(v(a - 0.25, h, 0), v(a - 0.319, h - 0.193, 0), 0.084, black);
        G.link(v(a - 0.319, h - 0.193, 0), v(-0.34, 0.025, 0.286), 0.039, black);
      },
    );
    for (const side of [-1, 1]) {
      const old = side < 0,
        sign = s * side;
      const a = phase + side * 2.8;
      const roam = drift(a, 1.88);
      const relay = turnover ? moving(returning) : 0;
      const bodyZ =
        sign * (0.975 - 0.158 * engage + idle * (0.085 + 0.16 * roam)) +
        idle * (rear ? -s : s) * (0.36 + 0.34 * roam);
      const reach = mix(0.44, 0.53, ready) + engage * 0.089;
      const bx =
        -1.21 -
        gap * 0.48 +
        back * 0.23 -
        idle * (s > 0 ? 0.18 + 0.94 * roam : -0.56 + 0.84 * roam) -
        0.65 * relay;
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
      const handoff = turnover ? (old ? 1 - ease((returning - 0.2) / 0.32) : ease((returning - 0.46) / 0.31)) : 1;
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
      const yaw = sign * (0.14 + 0.22 * ready + 0.39 * atHub) + idle * 0.93 * Math.sin(a * 0.9);
      const h = mix(0.82, 0.602, ready) - 0.139 * engage;
      const d = ease(transfer * 1.85),
        u = ease((transfer - 0.18) / 0.82);
      const ax = mix(0, bx + reach * Math.cos(yaw) + 0.062, d);
      const ay = mix(0.362 + lift, mix(0.363, h, handoff), d);
      const az = (bodyZ - reach * Math.sin(yaw)) * u;
      const px = bx + 0.28 * atHub,
        pz = bodyZ - sign * 0.214 * atHub;
      const hands = {};
      for (const side of [-1, 1]) {
        const dx = ax - px - width * 0.49,
          dz = az - pz + 0.258 * side;
        const grip = v(
          dx * Math.cos(yaw) - dz * Math.sin(yaw),
          ay + 0.122,
          dx * Math.sin(yaw) + dz * Math.cos(yaw),
        );
        hands[side] = v(reach, h + 0.076, side * 0.25).lerp(grip, carry ? 1 : atHub);
      }
      G.local(px, 0, pz, yaw, 0, () => {
        const relax = carry ? 0 : idle;
        person(
          G,
          team,
          a,
          bend + 0.115 * atHub,
          reach,
          h + 0.076,
          0.25,
          0,
          old ? 'OFF' : 'ON',
          idle * 0.42 * Math.sin(a),
          {
            hands: carry || atHub ? hands : null,
            relax,
            walk: clamp(walk + relay + 0.34 * idle * Math.abs(Math.sin(a))),
          },
        );
      });
      if (carry) {
        const compound = old
          ? outgoing && turnover
            ? outgoing.oldCompound
            : st.oldCompound
          : st?.phase === 'leave'
            ? form.compound
            : st?.compound || form.compound;
        G.ao(ax, az, 0.6, 0.94);
        G.local(ax, ay, az, (-s * pi) / 2, 0, () =>
          wheel(G, 0, 0, 0, s, COMPOUNDS[compound || 'soft'].color, width, 0, true),
        );
      }
    }
  });
}

export function fueler(G, team, t, st, form) {
  const deploy = ease(form.deploy),
    ready = ease(form.ready);
  const on = ease(st?.fuel.pose || 0),
    z = 2.66 - 1.072 * on + (1 - deploy) * 0.69;
  const h = 1.028 - 0.238 * ready;
  const grip = 0.456 + 0.184 * ready;
  const x = -0.062 - 0.078 * on + (1 - deploy) * 0.51 * Math.sin(t * 0.83);
  G.local(x, 0, z, pi / 2, 0, () =>
    person(G, team, t, 0.047 + 0.523 * ready, grip, h, 0.116, 0, 'FUEL', 0.47 * (1 - deploy) * Math.cos(t), {
      walk: clamp(moving(on) + moving(deploy)),
    }),
  );
  G.link(v(x, h, z - grip + 0.11), v(x, h - 0.113, z - grip - 0.307), 0.126, steel);
  G.soft(gold, x, h, z - grip + 0.042, 0.268, 0.206, 0.237);
  let prev = v(x, h, z - grip);
  for (let i = 1; i <= 16; i++) {
    const u = i / 16,
      p = v(x + 0.341 * Math.sin(pi * u), 0.071 + (h - 0.071) * Math.exp(-u * 11), z - grip + 4.4 * u);
    G.link(prev, p, 0.079, i % 5 === 0 ? gold : black);
    prev = p;
  }
}

// Smaller silhouette rigs for adjacent garages. Each team reacts to its own car.
export function neighbors(G, team, t, car) {
  const bent =
    car?.state === 'box' ? ease(car.stateT / 0.4) : car?.state === 'in' ? ease(car.stateT / 2.4) * 0.55 : 0;
  for (const s of [-1, 1])
    for (const x of [-2.5, -1.68, 1.62, 2.51]) {
      const k = t + x * 3 + s,
        rest = 1 - bent;
      G.local(
        x + 0.12 * Math.sin(k) * rest,
        0,
        s * (1.94 + rest * (0.53 + 0.28 * Math.sin(0.9 * k))),
        (s * pi) / 2 + rest * 0.54 * Math.cos(0.65 * k),
        0,
        () => {
          const { pelvis, limbs, neck, chest } = skeleton(k, bent * 0.81, 0.62, 0.59, 0.16, 0, {
            relax: rest,
            walk: 0.21 * rest,
          });
          G.ao(0, 0, 1.08, 0.84);
          G.link(pelvis, chest, 0.37, team.c1, 'cloth', 'block', 0.48);
          G.link(chest.clone().lerp(pelvis, 0.2), chest, 0.392, team.c2, 'cloth', 'block', 0.49);
          G.ball(team.c1, neck.x, neck.y, 0, 0.414, 0.42, 0.408);
          G.box(black, neck.x + 0.093, neck.y, 0, 0.242, 0.122, 0.39);
          for (const { leg, arm } of limbs) {
            G.link(leg.root, leg.joint, 0.18, black);
            G.link(leg.joint, leg.end, 0.15, black);
            G.box(black, leg.end.x + 0.08, 0.076, leg.end.z, 0.28, 0.146, 0.149);
            G.link(arm.root, arm.joint, 0.16, team.c1);
            G.link(arm.joint, arm.end, 0.13, black);
          }
        },
      );
    }
  for (let s of [-1, 1]) {
    G.local(3.69 * s, 0, s * (1.35 - 1.35 * bent), s < 0 ? 0 : pi, 0, () => {
      person(G, team, t + s, 0.1 + 0.63 * bent, 0.595, 1.094 - 0.417 * bent, 0.18);
      G.link(v(0.595, 1.094 - 0.417 * bent, 0), v(0.93, 0.124, 0), 0.077, gold);
      G.box(gold, 1.16, 0.093, 0, 0.68, 0.085, 0.31);
    });
  }
}
