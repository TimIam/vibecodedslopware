import { v, pi, clamp, ease, black, steel, white, gold } from './stage.js';
import { wheel } from './formula.js';
import { COMPOUNDS } from './data.js';

// Bend the two segments toward the pole, reaching a precise grip or boot.
function joint(a, b, pole, length) {
  const d = b.clone().sub(a),
    h = Math.sqrt(Math.max(0.001, length * length - d.lengthSq() * 0.25));
  d.normalize();
  pole.addScaledVector(d, -d.dot(pole)).normalize();
  return a.clone().lerp(b, 0.5).addScaledVector(pole, h);
}
// Mechanic faces local +X. Both hands are targeted in this space.
function person(G, team, t, bend, grip, height, span, step = 0, role = '', twist = 0) {
  const { c1: c, c2: a } = team;
  const hip = 0.915 - 0.436 * bend + 0.012 * Math.sin(t * 3.1);
  const angle = 0.18 + bend * 0.57,
    dx = Math.sin(angle),
    dy = Math.cos(angle);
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
    dx * 0.65,
    hip + dy * 0.65,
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
  for (const s of [-1, 1]) {
    const footX = 0.066 + s * (0.134 + 0.151 * bend + step);
    const top = v(0, hip, 0.116 * s),
      foot = v(footX, 0.106, 0.19 * s);
    const knee = joint(top, foot, v(1, -0.15, s * 0.35), 0.458);
    G.link(top, knee, 0.204, black, 'cloth', 'round', 0.191);
    G.link(top.clone().add(v(0, 0, 0.094 * s)), knee.clone().add(v(0, 0, 0.082 * s)), 0.042, c);
    G.ball(black, knee.x, knee.y, knee.z, 0.214, 0.229, 0.195);
    G.link(knee, foot, 0.166, black, 'cloth', 'round', 0.148);
    G.link(foot, foot.clone().lerp(knee, 0.22), 0.176, c);
    G.soft(black, footX + 0.061, 0.069, foot.z, 0.322, 0.129, 0.16);
    G.soft('#555f70', footX + 0.071, 0.033, foot.z, 0.317, 0.043, 0.16);
    const shoulder = v(dx * 0.461, hip + dy * 0.461, 0.227 * s),
      hand = v(grip, height, s * span);
    const elbow = joint(shoulder, hand, v(-0.75, -1, s * 0.99), 0.342);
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
export function jack(G, team, t, front, st, show) {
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
  const side = show ? 0 : front ? withdraw : Math.max(1 - approach, withdraw);
  const turned = front && (j?.st === 'drop' || j?.st === 'down') ? 1 : lift;
  const pivot = front ? (show ? 0.47 : turned * 0.48 + side * 0.26) : -0.23 * side;
  const out = show ? 0.16 : side * 0.48 + (1 - lift) * 0.065;
  const base = front ? 2.408 : 2.22;
  const offset = st && front && st.carX > 256 && st.phase !== 'leave' && !st.done ? (st.carX - 256) / 14 : 0;
  const z = side * (front ? 1.62 : 1.77) * (front ? 1 : -1);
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
    const bend = 0.25 + 0.628 * lift,
      reach = 0.631 + 0.12 * lift;
    G.local(x + reach, 0, 0, pi, 0, () =>
      person(G, team, t + (front ? 1 : 2), bend, reach, y, 0.202, 0.062 * lift, front ? 'FRONT' : 'REAR'),
    );
  });
}

export function corner(G, team, t, w, st, show) {
  const rear = w.id[0] === 'R',
    s = w.id[1] === 'L' ? -1 : 1;
  const x = rear ? -1.68 : 1.62,
    z = 0.822 * s,
    width = rear ? 0.405 : 0.33;
  const fresh = COMPOUNDS[st?.compound || 'soft'].color,
    old = COMPOUNDS[st?.oldCompound || 'medium'].color;
  const work = st?.working && !st.keepTyres;
  const active = work && st.jacks[w.end].st !== 'wait' && w.st !== 'done';
  const lift = (st?.lift[rear ? 0 : 1] || 0) * 0.194;
  const q = w.st === 'swap' ? ease(w.t / 0.32) : ['on', 'warm', 'done'].includes(w.st) ? 1 : 0;
  const recoil = w.st === 'off' ? 0.026 * Math.sin(65 * t) : 0;
  const engage = active ? ease(st.clock / 0.24) : 0;
  const gap = show ? 0.71 : 0.39 - engage * 0.38;
  // Near side remains open on the beauty shot.
  if (show && s === 1) return;
  G.local(x, 0, z, (s * pi) / 2, 0, () => {
    const muzzle = 0.226 + gap + recoil,
      h = active ? 0.362 + lift : 0.668;
    G.local(-muzzle - 0.915, 0, 0, 0, 0, () =>
      person(G, team, t, active ? 0.936 : 0.685, 0.709, h, 0.086, 0, 'GUN'),
    );
    G.link(v(-muzzle, h, 0), v(-muzzle - 0.352, h, 0), 0.115, steel);
    G.soft(gold, -muzzle - 0.228, h, 0, 0.237, 0.179, 0.145);
    G.link(v(-muzzle - 0.25, h, 0), v(-muzzle - 0.319, h - 0.193, 0), 0.084, black);
    G.link(v(-muzzle - 0.319, h - 0.193, 0), v(-1.52, 0.025, 0.325), 0.039, black);
    for (const side of [-1, 1]) {
      const oldSide = side < 0;
      const travel = oldSide ? q : 1 - q;
      const slide = active ? 0.19 : 0.0;
      const bodyZ = s * side * (0.91 - slide);
      const held = oldSide ? q > 0 : q < 1;
      const bend = active ? 0.81 : 0.37;
      G.local(-1.12 - gap * 0.63, 0, bodyZ, -s * side * 0.55, 0, () =>
        person(
          G,
          team,
          t + side,
          bend,
          active ? 0.679 : 0.521,
          active ? 0.633 : 0.882,
          0.25,
          0,
          oldSide ? 'OFF' : 'ON',
        ),
      );
      if (held && !st?.keepTyres) {
        const d = ease(travel * 1.66),
          u = ease((travel - 0.26) * 1.36);
        const ax = -d * (0.535 + gap * 0.4),
          ay = 0.362 + lift * (1 - d) + d * (active ? 0.07 : 0.185),
          az = bodyZ * u;
        G.ao(ax, az, 0.6, 0.922);
        G.local(ax, ay, az, (-s * pi) / 2, 0, () => wheel(G, 0, 0, 0, s, oldSide ? old : fresh, width, 0, true));
      }
    }
  });
}

export function fueler(G, team, t, st) {
  if (st?.fuel.st === 'skip') return;
  const on =
    st?.working &&
    st.phase !== 'release' &&
    (['ready', 'fill'].includes(st.fuel.st) || (st.fuel.st === 'idle' && st.fuel.level < st.fuel.lo));
  const z = on ? 1.622 : 2.62;
  G.local(-0.452, 0, z, pi / 2, 0, () => person(G, team, t, 0.57, 0.64, 0.79, 0.123, 0, 'FUEL'));
  G.link(v(-0.452, 0.79, z - 0.501), v(-0.452, 0.68, z - 0.973), 0.126, steel);
  G.soft(gold, -0.452, 0.784, z - 0.566, 0.268, 0.206, 0.237);
  let prev = v(-0.452, 0.79, z - 0.58);
  for (let i = 1; i <= 16; i++) {
    const u = i / 16,
      p = v(-0.452 + 0.553 * Math.sin(pi * u), 0.071 + 0.719 * Math.exp(-u * 11), z - 0.58 + 4.4 * u);
    G.link(prev, p, 0.079, i % 5 === 0 ? gold : black);
    prev = p;
  }
}
