import { v, pi, ease, white } from './stage.js';
import { person } from './mechanics.js';
import { walk as travel, wander, stroll } from './footwork.js';

export function driverVisit(G, team, t, st, form) {
  const d = st?.driver;
  const walk = ease(d?.walk || 0);
  const late = d?.st === 'gone',
    after = d?.after || 0,
    react = !!d && (d.st === 'done' || late);
  const reach = react ? ease(after / 0.19) * (1 - ease((after - 0.34) / 0.3)) : 0;
  const lift = ((st?.lift[0] || 0) + (st?.lift[1] || 0)) * 0.097;
  const h = lift + 0.843;
  const waiting = wander(form, [0.07, 1.86], 0.38);
  const standby = [waiting.x, waiting.z, waiting.yaw],
    ready = [0, -2.87, -pi / 2];
  const gait =
    !form.pack && !form.deploy
      ? waiting
      : form.pack
        ? stroll(standby, [-0.47, 12.8, -pi / 2], Math.min(1, form.pack * 1.23))
        : walk
          ? travel(ready, [0, -1.067, -pi / 2], walk)
          : stroll(standby, ready, form.deploy || 0);
  const { x, z, yaw } = gait;
  const bend = 0.06 + 0.65 * walk;
  const bump = d?.kind === 'FIST BUMP',
    water = d?.kind === 'DRINK';
  const wave = Math.sin(Math.min(1, after / 0.51) * pi * 3);
  // Work in cockpit space. The driver and attendant share a contact target.
  const meet = v(0.202, h + 0.31, -0.312);
  const hand = v(0.229, 0.98 + (0.144 + lift) * walk, z + 0.386 + 0.187 * walk);
  if (bump) hand.lerp(meet, reach);
  else if (water) hand.lerp(v(0.314, h + 0.268 + (late ? 0.097 : 0.0), -0.385), reach);
  else if (late) hand.lerp(v(0.268, h + 0.212, -0.476), reach);
  else {
    hand.lerp(v(0.261, h + 0.058 + wave * 0.033, -0.081), reach);
    // Clear the cockpit rail on both the inward and return arcs.
    hand.y += 0.191 * Math.sin(pi * reach);
  }
  const k = t * 0.93;
  const local = v(hand.z - z, hand.y, x - hand.x);
  const rest = 1 - walk;

  const arms = { [-1]: local, 1: v(0.28 + 0.22 * walk, 0.89 + 0.145 * walk, 0.271) };
  G.local(x, 0, z, yaw, 0, () =>
    person(G, team, k, bend, 0.24, 0.88, 0.31, 0, 'DRIVER', rest * 0.43 * Math.sin(t), {
      hands: walk ? arms : null,
      gait,
      relax: rest,
    }),
  );
  if (!d || walk < 0.012) return;
  if (water) {
    const cap = hand.clone().add(v(-0.024, 0.179 - 0.185 * reach, 0.167 * reach));
    G.link(hand.clone().add(v(0.019, -0.16, -0.069)), cap, 0.112, '#20ceff', 'paint');
    const tip = cap.clone().add(v(-0.042, -0.039, 0.076));
    G.link(cap, tip, 0.038, white);
    G.link(tip, tip.clone().lerp(v(0.24, h - 0.022, -0.069), late ? 0 : reach), 0.026, '#9fffff');
    if (late && after > 0.14 && after < 0.83) {
      for (let i = 0; i < 26; i++) {
        const u = (after - 0.14 - i * 0.011) * 2.73;
        if (u < 0 || u > 1) continue;
        G.ball(
          i % 3 ? '#30ccff' : white,
          0.266 + u * (0.37 + 0.21 * Math.cos(i)),
          h + 0.308 + 0.32 * u - 1.03 * u * u,
          -0.151 + 0.292 * Math.sin(i * 28) * u,
          0.042,
          0.079,
          0.043,
          0,
          0,
          0,
          'glow',
        );
      }
    }
  } else if (!bump) {
    G.soft('#e8f9ff', hand.x - 0.012, hand.y - 0.035, hand.z + 0.043, 0.074, 0.128, 0.139, 0, 0, 0.27 * wave);
  }
  if (react && (bump || (late && !water)) && reach > 0) {
    const shoulder = v(0.004, h - 0.193, -0.154);
    const palm = bump ? meet.clone().add(v(0, late ? 0.073 : 0, 0.135)) : v(0.294, h + 0.012, -0.056);
    const to = v(0.21, h - 0.169, -0.119).lerp(palm, reach);
    const elbow = v(0.296, h - 0.117 + 0.118 * reach, -0.148);
    G.link(shoulder, elbow, 0.124, team.c1);
    G.link(elbow, to, 0.102, team.c2);
    G.soft(white, to.x, to.y, to.z, 0.129, 0.13, 0.121);
    if (late && bump) {
      for (let i = 0; i < 4; i++)
        G.soft(white, to.x - 0.055 + 0.034 * i, to.y + 0.094, to.z, 0.029, 0.146, 0.044);
      G.soft(white, to.x + 0.089, to.y + 0.02, to.z, 0.082, 0.037, 0.051, 0, 0, 0.47);
    }
  }
}
export function reaction(d) {
  if (!d) return '';
  if (d.st === 'show') return d.kind;
  if ((d.after || 0) > 0.86 || !d.after) return '';
  return d.st === 'done'
    ? { DRINK: 'HYDRATED', VISOR: 'VISOR CLEAR', 'FIST BUMP': 'BUMP!' }[d.kind]
    : { DRINK: 'SPILLED IT!', VISOR: 'I GOT IT', 'FIST BUMP': 'HIGH FIVE?' }[d.kind];
}
