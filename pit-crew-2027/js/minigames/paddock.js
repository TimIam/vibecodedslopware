import { v, sin, cos, pi, gem, ease, lerp } from './holiday.js';

export const readyAt = 4.2,
  sipTime = 1.28;
const silver = '#b8ccda',
  brass = '#dbac57',
  cream = '#fff1c8';
const phase = (t, a, b) => ease((t - a) / (b - a));

// All tool, wrist and glass coordinates are in the bar's local frame.
// The rim is at 130, the back edge of the counter at z=-236 and the
// counter top at 104. Only the stream and spoon enter the glass.
export function service(G, s) {
  const { order, service: t, sip = 0 } = s;
  const kind = order?.recipe ?? 0;
  const hands = {};
  for (const d of [-1, 1]) hands[d] = v(d * 37, 113, -244);
  const glassZ = -216;
  function pour(d, start, finish, shaker, color) {
    const u = (t - start) / (finish - start);
    const grip = phase(u, 0, 0.15) * (1 - phase(u, 0.87, 1));
    const lift = phase(u, 0.14, 0.32) * (1 - phase(u, 0.72, 0.88));
    const tilt = phase(u, 0.36, 0.48) * (1 - phase(u, 0.64, 0.74));
    const shake = shaker ? lift * sin(58 * u) * sin(pi * phase(u, 0.17, 0.37)) : 0;
    const angle = d * (tilt * 2.06 + 0.34 * shake);
    const neck = shaker ? 20 : 26;
    const x = d * lerp(55, neck * sin(2.06), tilt) + shake * 5;
    const y = lerp(119, shaker ? 151 : 155, lift) + shake * 6;
    const z = lerp(-220, glassZ, lift);
    const nozzle = v(x - sin(angle) * neck, y + cos(angle) * neck, z);
    const center = v(x, y, z);
    G.local(x, y, z, 0, angle, () => {
      if (shaker) {
        G.part('rod', silver, 0, -2, 0, 15, 26, 15, 0, 0, 0, 'paint');
        G.part('rod', brass, 0, 9, 0, 16, 2, 16);
        gem(G, silver, 0, 11, 0, 15, 10, 15);
        G.part('rod', silver, 0, 17, 0, 7, 6, 7);
      } else {
        G.part('rod', color, 0, -3, 0, 13, 24, 13);
        gem(G, color, 0, 9, 0, 13, 10, 13);
        G.part('rod', color, 0, 17, 0, 5, 13, 5);
        G.part('rod', brass, 0, 24.5, 0, 6, 3, 6);
        G.part('rod', cream, 0, -5, 0, 13.3, 8, 13.3);
      }
    });
    // Grip the rear of the tool, leaving the front label and nozzle clear.
    const wrist = center.clone().add(v(-d * 10 * cos(angle), -10 * d * sin(angle), -8));
    hands[d].lerp(wrist, grip);

    if (order && u > 0.48 && u < 0.64) {
      const bottom = v(0, 114 + 12 * level, glassZ);
      G.link(nozzle, bottom, 1.45, order.color, 'glow');
    }
  }
  const servings =
    kind === 2
      ? [
          [1, 0, 2.12, false, '#61234a'],
          [-1, 1.52, 3.48, false, '#ae512c'],
        ]
      : kind === 1
        ? [[-1, 0, 2.12, false, '#1a7958']]
        : [[1, 0, 3.36, true, silver]];
  const level = order
    ? servings.reduce(
        (f, [, start, end]) => f + phase((t - start) / (end - start), 0.48, 0.64) / servings.length,
        0,
      )
    : 0;
  if (order) {
    for (const args of servings) pour(...args);
    if (kind === 1) {
      // Lower the long spoon through the rim, stir, and withdraw vertically.
      const grip = phase(t, 1.28, 1.54) * (1 - phase(t, 3.46, 3.71));
      const lift = phase(t, 1.84, 2.08) * (1 - phase(t, 2.95, 3.18));
      const stir = phase(t, 2.1, 2.23) * (1 - phase(t, 2.84, 2.94));
      const u = phase(t, 1.52, 1.79) * (1 - phase(t, 3.2, 3.45));
      const x = lerp(43, 0, lift) + sin(t * 24) * 3 * stir;
      const z = glassZ + cos(t * 24) * 3 * stir;
      const y = lerp(106, 137, u) - 19 * stir;
      G.part('rod', '#3d483f', 43, 109, glassZ, 9, 10, 9);
      G.link(v(x, y, z), v(x, y + 23, z), 1.3, brass);
      gem(G, silver, x, y, z, 3.5, 4, 2);
      hands[1].lerp(v(x + 3, y + 21, z - 4), grip);
    }
  }
  const send = order ? phase(t, 3.56, 4.15) : 0;
  const reach = order ? phase(t, 3.22, 3.53) * (1 - phase(t, 3.76, 4.1)) : 0;
  hands[kind === 2 ? 1 : -1].lerp(v(kind === 2 ? 9 : -9, 120, glassZ - 13 + send * 38), reach);
  const up = phase(sip, 0.15, 0.52) * (1 - phase(sip, 0.84, 1.13));
  const drain = phase(sip, 0.38, 0.92);
  const z = glassZ + send * 44 + up * 66;
  const y = 104 + up * 46;
  const tilt = 0.78 * phase(sip, 0.31, 0.65) * (1 - phase(sip, 0.78, 1.04));
  const filled = level * (1 - drain);
  // A dark coaster gives the glass a definite landing point.
  G.part('disk', '#55302a', 0, 104.35, -172, 25, 0.62, 25);
  if (order) {
    const base = y + 0.72 * phase(send, 0, 0.36);
    if (sip > 0) {
      // First-person grip. Approach the stem from the guest side of the bar.
      const grip = phase(sip, 0, 0.15) * (1 - phase(sip, 1.13, sipTime));
      const palm = v(
        7 * cos(tilt) - 6 * sin(tilt) + 36 * (1 - grip),
        base + 7 * sin(tilt) + 6 * cos(tilt),
        z + 6 + 83 * (1 - grip),
      );
      const cuff = palm.clone().add(v(13, 2, 19));
      G.link(palm, cuff, 10, '#e7b289');
      const sleeve = cuff.clone().add(v(4, 0, 8));
      const elbow = sleeve.clone().add(v(47, -13, 97));
      G.link(cuff, sleeve, 14, '#fff5de');
      G.link(sleeve, elbow, 15, '#23273a', 'cloth');
      G.link(elbow, elbow.clone().add(v(16, -48, 64)), 18, '#23273a', 'cloth');
      gem(G, '#e7b289', palm.x, palm.y, palm.z, 12, 11, 13);
      G.link(palm, palm.clone().add(v(-6, 0, -4)), 4.6, '#e7b289');
    }
    G.local(0, base, z, 0, tilt, () => {
      G.part('rod', silver, 0, 1, 0, 14, 2, 14);
      G.part('rod', silver, 0, 5.5, 0, 2, 8, 2);
      for (const d of [-1, 1]) G.link(v(d * 6, 10, 0), v(d * 9, 26, 0), 0.94, silver);
      for (const h of [10, 26]) G.part('hoop', cream, 0, h, 0, h === 10 ? 13 : 19, h === 10 ? 13 : 19, 11, pi / 2);
      if (filled > 0.001) {
        G.part('rod', order.color, 0, 10 + 6 * filled, 0, 12 + filled * 2, 12 * filled, 12 + filled * 2);
        G.part(
          'disk',
          kind === 2 ? '#d97991' : '#ffdfb3',
          0,
          10.3 + 12 * filled,
          0,
          12 + filled * 2,
          0.55,
          12 + filled * 2,
        );
      }
      if (t > 3.48) {
        const size = phase(t, 3.48, 3.64);
        if (kind === 2) {
          G.link(v(7, 22, 0), v(11, 32, 0), 0.61, brass);
          gem(G, '#ce233e', 9, 27, 0, 6 * size, 6 * size, 6 * size);
        } else {
          G.part('disk', kind === 1 ? '#7bc74f' : '#ff9a27', 9, 26, 0, 11 * size, 2, 11 * size, pi / 2);
          G.part('disk', kind === 1 ? '#c4ec77' : '#ffcb59', 9, 26, 1.1, 8 * size, 0.4, 8 * size, pi / 2);
        }
      }
    });
  }
  return hands;
}
