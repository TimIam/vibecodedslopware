import { v, pi, ease, loft, black, rubber, steel, white, gold } from './stage.js';

loft('tub', [
  [-2.32, 0.28, 0, 0.09, 0.07],
  [-2.05, 0.31, 0, 0.19, 0.19],
  [-1.36, 0.35, 0, 0.24, 0.26],
  [-0.7, 0.39, 0, 0.29, 0.37],
  [-0.24, 0.4, 0, 0.3, 0.39],
  [0.42, 0.39, 0, 0.28, 0.38],
  [0.82, 0.4, 0, 0.23, 0.33],
  [1.38, 0.41, 0, 0.16, 0.23],
  [1.91, 0.35, 0, 0.121, 0.17],
]);
loft('nose', [
  [1.91, 0.35, 0, 0.121, 0.17],
  [2.44, 0.259, 0, 0.095, 0.13],
  [2.56, 0.24, 0, 0.08, 0.11],
  [2.63, 0.24, 0, 0.02, 0.03],
  [2.64, 0.24, 0, 0.001, 0.001],
]);
loft('fin', [
  [-2.1, 0.51, 0, 0.014, 0.02],
  [-1.71, 0.59, 0, 0.12, 0.095],
  [-1.06, 0.72, 0, 0.198, 0.19],
  [-0.6, 0.83, 0, 0.29, 0.22],
  [-0.45, 0.845, 0, 0.308, 0.227],
  [-0.38, 0.853, 0, 0.282, 0.2],
  [-0.36, 0.81, 0, 0.14, 0.1],
]);
for (const s of [-1, 1])
  loft('pod' + s, [
    [-1.91, 0.25, 0.26 * s, 0.025, 0.04],
    [-1.37, 0.29, 0.33 * s, 0.133, 0.16],
    [-0.82, 0.36, 0.42 * s, 0.204, 0.27],
    [-0.31, 0.403, 0.51 * s, 0.248, 0.31],
    [0.39, 0.43, 0.544 * s, 0.25, 0.316],
    [0.59, 0.448, 0.55 * s, 0.222, 0.27],
    [0.64, 0.49, 0.55 * s, 0.15, 0.2],
    [0.65, 0.49, 0.55 * s, 0.012, 0.01],
  ]);

export function wheel(G, x, y, z, sign, color, width, spin = 0, simple = false) {
  G.local(x, y, z, 0, spin, () => {
    G.part('tyre', rubber, 0, 0, 0, 1, width, 1, pi / 2, 0, 0, 'cloth');
    G.part('disk', black, 0, 0, 0, 0.499, width, 0.499, pi / 2);
    const a = sign * (width / 2 + 0.004);
    G.part('hoop', color, 0, 0, a, 0.62, 0.62, 1);
    G.part('thin', '#718499', 0, 0, a, 0.478, 0.478, 1);
    if (simple) return;
    G.part('disk', '#323942', 0, 0, a, 0.372, 0.012, 0.372, pi / 2);
    for (let j = 0; j < 10; j++) {
      const ang = (2 * pi * j) / 10;
      G.box(
        black,
        0.128 * Math.cos(ang),
        0.128 * Math.sin(ang),
        a + 0.01 * sign,
        0.175,
        0.032,
        0.021,
        0,
        0,
        ang + 0.13,
      );
    }
    G.part('disk', steel, 0, 0, a + 0.02 * sign, 0.185, 0.033, 0.185, pi / 2);
    G.part('disk', sign > 0 ? '#ec3a31' : '#2281ff', 0, 0, a + 0.042 * sign, 0.108, 0.025, 0.108, pi / 2);
    G.part('disk', black, 0, 0, a + 0.058 * sign, 0.061, 0.012, 0.061, pi / 2);
    for (const k of [-1, 1])
      G.text(
        'APEX',
        color,
        0,
        k * 0.278,
        a + 0.009 * sign,
        0.19,
        0.044,
        0,
        sign > 0 ? 0 : pi,
        k < 0 ? pi : 0,
      );
  });
}
export function chassis(G, team, number, damage = 0, simple = false) {
  const { c1: c, c2: a, c3: b } = team;
  const paint = (id) => G.part(id, c, 0, 0, 0, 1, 1, 1, 0, 0, 0, 'paint');
  G.soft(black, -0.34, 0.096, 0, 3.8, 0.066, 1.65);
  G.box(black, -1.98, 0.158, 0, 0.82, 0.059, 1.16, 0, 0, -0.14);
  paint('tub');
  paint('fin');
  G.soft(black, -0.359, 1.03, 0, 0.088, 0.193, 0.307);
  G.soft(a, -0.49, 1.175, 0, 0.22, 0.043, 0.15);
  G.ball(black, 0.03, 0.683, 0, 0.747, 0.104, 0.54);
  G.ball(team.helmet, 0.004, 0.805, 0, 0.38, 0.395, 0.369, 0, 0, 0, 'paint');
  G.ball(black, 0.075, 0.83, 0, 0.315, 0.165, 0.369);
  G.ball('#5ec6ef', 0.124, 0.862, 0, 0.231, 0.039, 0.301);
  G.link(v(0.54, 0.647, 0), v(0.403, 0.94, 0), 0.047, black);
  G.soft(black, -2.268, 0.605, 0, 0.133, 0.791, 0.16, 0, 0, -0.14);
  G.box(black, -2.277, 0.913, 0, 0.419, 0.075, 1.086, 0, 0, -0.23);
  G.box(a, -2.437, 1.021, 0, 0.15, 0.081, 1.085, 0, 0, -0.39);
  G.box('#fa241a', -2.398, 0.308, 0, 0.05, 0.11, 0.09, 0, 0, 0, 'glow');
  for (const s of [-1, 1]) {
    paint('pod' + s);
    G.soft(black, 0.605, 0.489, 0.57 * s, 0.108, 0.206, 0.469, 0, 0, -0.16);
    G.soft(a, 0.58, 0.599, 0.57 * s, 0.17, 0.038, 0.51);
    G.soft(black, -2.295, 0.82, s * 0.53, 0.5, 0.48, 0.046);
    G.box(c, -2.327, 0.966, s * 0.555, 0.431, 0.145, 0.019);
    G.box(b, -0.264, 0.151, s * 0.798, 2.958, 0.093, 0.069);
    G.box(a, -0.258, 0.196, s * 0.83, 2.844, 0.027, 0.021);
    G.link(v(0.422, 0.941, 0), v(0.286, 0.944, 0.27 * s), 0.064, black);
    G.link(v(0.286, 0.944, 0.27 * s), v(-0.247, 0.885, 0.307 * s), 0.061, black);
    G.link(v(-0.247, 0.885, 0.307 * s), v(-0.351, 0.674, 0.302 * s), 0.081, black);
    G.link(v(0.346, 0.584, 0.319 * s), v(0.37, 0.746, 0.611 * s), 0.028, black);
    G.soft(a, 0.378, 0.753, 0.653 * s, 0.129, 0.086, 0.231);
    for (const x of [-1.68, 1.62]) {
      for (const j of [-1, 1])
        for (const y of [0.21, 0.46])
          G.link(v(x + j * 0.475, y, 0.18 * s), v(x, y + 0.02, 0.793 * s), 0.044, black);
      G.part('disk', '#4b5059', x, 0.362, 0.764 * s, 0.361, 0.17, 0.361, pi / 2);
    }
    if (!simple) {
      G.text(team.short, white, 0.01, 0.431, 0.862 * s, 0.813, 0.162, 0, s < 0 ? pi : 0);
      G.text('VCS', white, -2.32, 0.965, 0.568 * s, 0.318, 0.12, 0, s < 0 ? pi : 0);
      G.text('27', white, -2.324, 0.762, 0.558 * s, 0.238, 0.191, 0, s < 0 ? pi : 0);
      G.box(a, -0.02, 0.552, 0.848 * s, 0.835, 0.023, 0.024);
      G.link(v(-0.44, 0.607, 0.75 * s), v(0.444, 0.627, 0.771 * s), 0.032, a);
      G.link(v(-1.75, 0.719, 0.04 * s), v(-0.513, 1.137, 0.129 * s), 0.033, a);
      for (let i = 0; i < 6; i++)
        G.box(b, -0.6 + i * 0.064, 0.634 + i * 0.003, 0.507 * s, 0.032, 0.024, 0.267, 0, s * 0.32, 0.054);
      G.link(v(0.58, 0.546, 0.293 * s), v(1.91, 0.346, 0.162 * s), 0.041, a);
      G.text('PULSE', black, 1.234, 0.426, 0.268 * s, 0.41, 0.086, 0, s < 0 ? pi : 0, -s * 0.07);
    }
  }
  G.text(String(number), white, 1.742, 0.511, 0, 0.276, 0.29, -pi / 2, 0, -pi / 2);
  G.text(team.short, white, -2.291, 0.976, 0, 0.939, 0.23, -pi / 2, 0, -pi / 2);
  // The broken cone and its flaps are one removable assembly.
  const variant = damage && damage.st !== 'done' ? damage.variant || 1 : 0;
  if (damage?.st === 'fit') {
    const q = damage.t / 0.45;
    G.soft(steel, 1.91, 0.35, 0, 0.044, 0.191, 0.271);
    for (const s of [-1, 1]) G.box(black, 1.95, 0.34, s * 0.085, 0.095, 0.086, 0.061);
    if (q < 0.48) {
      const u = ease(q / 0.48);
      G.local(0.28 * u, 0.6 * u, -2.34 * u * u, 0.22 * u, 0, () => nose(G, team, variant, simple));
    }
    if (q > 0.36) {
      const u = 1 - ease((q - 0.36) / 0.64);
      G.local(0.32 * u, 0.61 * u, 2.46 * u * u, -0.17 * u, 0, () => nose(G, team, 0, simple));
    }
  } else nose(G, team, variant, simple);
}

function nose(G, team, variant, simple) {
  const { c1: c, c2: a } = team;
  // With both mounts sheared only the fractured bulkhead remains.
  if (variant === 3) {
    G.soft(black, 2.004, 0.342, 0, 0.231, 0.225, 0.309, 0, 0, -0.12);
    G.box(steel, 2.122, 0.325, 0, 0.026, 0.164, 0.224);
    for (const s of [-1, 1]) {
      G.link(v(2.09, 0.353, 0.118 * s), v(2.31, 0.22 + 0.13 * s, 0.181 * s), 0.083, c, 'paint', 'block');
      G.box('#fc4820', 2.145, 0.32, s * 0.066, 0.044, 0.102, 0.029);
    }
    return;
  }
  G.part('nose', c, 0, 0, 0, 1, 1, 1, 0, 0, 0, 'paint');
  for (const s of [-1, 1]) {
    if (!simple) G.link(v(1.91, 0.346, 0.162 * s), v(2.56, 0.249, 0.098 * s), 0.041, a);
    const torn = variant === 1 && s === 1;
    const buckled = variant === 2 && s === -1;
    for (let i = 0; i < 4; i++) {
      const x = 2.602 - i * 0.139,
        y = 0.12 + i * 0.048;
      const span = torn ? [0.21, 0.31, 0.15, 0.25][i] : buckled ? 0.39 : 0.951;
      const paint = i === 0 ? a : i === 3 ? c : black;
      G.box(paint, x, y, (s * span) / 2, 0.173, 0.046, span, 0, 0, -0.2);
      if (torn) {
        G.box(steel, x, y, s * span, 0.153, 0.059, 0.051, 0.39, 0.22, -0.19);
        G.box(black, x + 0.032, y + 0.032, s * (span - 0.07), 0.065, 0.025, 0.16, 0, 0.4, -0.23);
      } else if (buckled) {
        // Delaminated outer carbon sheets fold upwards at different angles.
        const rake = 0.76 + i * 0.17,
          run = 0.55 * Math.cos(rake),
          rise = 0.55 * Math.sin(rake);
        G.link(
          v(x, y, s * span),
          v(x - 0.083, y + rise, s * (span + run)),
          0.121,
          i === 0 ? a : '#353847',
          'satin',
          'block',
          0.039,
        );
        G.box(steel, x - 0.083, y + rise, s * (span + run), 0.127, 0.061, 0.042, 0, 0.27, -0.2);
      }
    }
    if (torn || buckled) continue;
    G.soft(black, 2.377, 0.207, s * 0.949, 0.686, 0.282, 0.046);
    G.box(a, 2.349, 0.293, s * 0.975, 0.55, 0.064, 0.022);
    G.box(c, 2.318, 0.175, s * 0.976, 0.49, 0.119, 0.022);
    if (!simple) G.text('VCS', white, 2.341, 0.176, s * 0.991, 0.273, 0.105, 0, s < 0 ? pi : 0);
  }
}
