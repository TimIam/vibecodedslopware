import { v, pi, white, gold, black, gem, sin, cos, lerp, hash, reach, sparkle, stroke, disc } from './holiday.js';

function trout(G, x, y, q, t) {
  G.local(x, 288 - y, 0, 0, -0.53 + 0.34 * cos(t * 9), () => {
    const L = 31 + q * 12;
    gem(G, '#dbb37d', 0, 0, 0, L, 12, 9);
    gem(G, '#565347', 1, 3, 0, L * 0.89, 7, 7);
    gem(G, '#dc6345', 0, -0.5, 4, L * 0.79, 2.6, 2);
    gem(G, '#ffe4b4', -2, -3, 1, L * 0.81, 5, 7);
    for (let j = 0; j < 10; j++)
      G.ball('#392e28', L * (hash(j + 5) - 0.5) * 0.64, hash(j) * 3 + 1, 4.5, 1.35, 1.1, 1);
    G.ball(black, -L * 0.33, 1, 4.1, 2, 2, 2);
    G.part('cone', '#d88134', L * 0.55, 0, 0, 12, 12, 3, 0, sin(t * 23), pi / 2, 'facet');
  });
}
export function river(view, g, s) {
  const { G } = view,
    { t, phase, rises, rodA, fx, fy, pt, pow, lx, ly, flightDur, hook } = s;
  view.start(g, view.im, { warm: true });
  for (let i = 0; i < 155; i++) {
    const x = (hash(i) * 512 + 512 - ((t * (6 + hash(i) * 14)) % 512)) % 512,
      y = 152 + 134 * hash(i + 731);
    const k = sin(i * 112.75 + t * 4);
    stroke(g, 'rgba(204,255,255,.35)', 0.68, [x, y], [x + 5 + k * 4, y + 0.8]);
    if (k > 0.92) sparkle(g, x, y, 1.4 + (k - 0.92) * 31);
  }
  const ripple = (x, y, r, a) => {
    g.strokeStyle = 'rgba(255,255,230,' + a + ')';
    g.lineWidth = 1.15;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.28, 0, 0, pi * 2);
    g.stroke();
  };
  for (const q of rises) {
    const j = (q.age + 0.1) % 3.7;
    const lift = Math.max(0, sin(pi * Math.min(1, j / 0.79)));
    if (lift > 0.1) trout(G, q.x + 11 - (22 * j) / 0.79, q.y - lift * 27, q.big, t);
    for (let n = 0; n < 2; n++) {
      const u = (q.age + n * 0.63) % 1.26;
      ripple(q.x, q.y, 5 + u * 15, 1 - u * 0.71);
    }
    if (j < 1)
      for (let i = 0; i < 14; i++)
        disc(g, q.x + (hash(i) - 0.5) * j * 50, q.y - 18 * sin(pi * j) * hash(i + 4), 0.88, white);
  }
  if (phase === 'fight' && !hook.sp.junk) trout(G, fx, fy - 6 - absSin(t * 6) * 12, 0.83, t);
  const skin = '#8d4e2d',
    shirt = '#008887',
    wader = '#88704c',
    bob = 1.4 * sin(t * 2.1);
  const a = rodA * 0.79 + (phase === 'ready' ? 0.064 * sin(1.72 * t) : 0),
    cast = phase === 'fight' ? sin(t * 9) * 0.075 : 0;
  G.local(103, bob, 0, 0.05, -0.054 * rodA, () => {
    for (const side of [-1, 1]) {
      G.link(v(side * 17, 67, 0), v(side * 24, 2, 0), 36, wader, 'facet');
      gem(G, '#967654', side * 20, 28, 2, 38, 30, 38);
    }
    gem(G, wader, 0, 69, 1, 77, 70, 59);
    gem(G, shirt, 0, 121, 0, 76, 88, 53);
    G.part('rod', wader, 0, 89, 1, 73, 33, 55, 0, 0, 0, 'facet');
    G.part('rod', '#493325', 0, 79, 1, 78, 10, 58);
    for (let side of [-1, 1]) {
      G.link(v(side * 9, 97, 27), v(side * 23, 156, 16), 8, '#322329', 'satin', 'block');
    }
    G.box('#241c1f', 0, 126, 28, 32, 7, 4);
    G.link(v(0, 151, 0), v(1, 175, 0), 22, skin);
    G.local(4, 184, 0, -1.19 + 0.09 * sin(t), -0.12, () => {
      gem(G, skin, 0, -3, -4, 43, 50, 45);
      gem(G, '#b2a8ac', 0, 6, 3, 51, 51, 53);
      for (let k = 0; k < 11; k++)
        gem(G, k % 3 ? '#bdb6c1' : '#a19ca9', 17 * cos(k * 2.4), 17 + 4 * sin(k), 15 * sin(k * 2.4), 16, 15, 14);
      gem(G, '#746877', -2, -6, 13, 44, 30, 30);
      gem(G, skin, 21, -4, 2, 8, 13, 8);
      G.part('hoop', gold, 24, -13, 4, 11, 15, 15, 0, 0.63, 0, 'glow');
    });
  });
  const fist = v(152 + 22 * sin(a), 148 + 21 * cos(a), 18),
    butt = v(fist.x - 20 * sin(a), fist.y - 20 * cos(a), 18);
  reach(G, v(81, 141 + bob, -6), v(butt.x - 5, butt.y - 27, -14), v(0, -1, -0.32), 44, 15, shirt, skin);
  reach(G, v(139, 140 + bob, 11), fist, v(1, -1, 0.24), 33, 16, shirt, skin);
  G.link(butt, fist, 6, '#d0934c');
  G.part('disk', black, butt.x + 7, butt.y, 19, 17, 8, 17, pi / 2);
  G.part('hoop', gold, butt.x + 7, butt.y, 24, 13, 13, 10);
  let tip = fist;
  for (let i = 0; i < 18; i++) {
    const angle = a + cast + (0.38 * i) / 18;
    const end = tip.clone().add(v(sin(angle) * 7.7, cos(angle) * 7.7, 0));
    G.link(tip, end, 2.55 - i * 0.102, i % 5 === 0 ? gold : '#221822');
    tip = end;
  }
  view.end(g);
  const sx = tip.x,
    sy = 288 - tip.y;
  let x = fx,
    y = fy,
    cx = (sx + x) * 0.5,
    cy = (sy + y) * 0.5;
  if (phase === 'ready') {
    // A false cast holds the fly clear of the water until the player sets power.
    const swing = 0.5 + 0.5 * sin(t * 1.72);
    x = sx + 117 + 79 * swing;
    y = sy + 26 + 83 * swing;
    cx = sx + 96;
    cy = sy - 31 + 7 * sin(3 * t);
  } else if (phase === 'caught') {
    x = sx + 13 + sin(t * 2) * 6;
    y = sy + 43;
    cx = sx + 14;
    cy = sy + 12;
  } else if (phase === 'power' || phase === 'accuracy') {
    x = sx - 53;
    y = sy + 25;
    cx = sx - 23;
    cy = sy - 12;
  } else if (phase === 'flight') {
    const f = pt / flightDur;
    x = lerp(sx, lx, f);
    y = lerp(sy, ly, f) - sin(pi * f) * (22 + pow * 26);
    cx = (sx + x) * 0.5;
    cy = Math.min(sy, y) - 14;
  } else if (phase === 'drift') {
    cy += 13;
  }
  g.beginPath();
  g.moveTo(sx, sy);
  g.quadraticCurveTo(cx, cy, x, y);
  g.strokeStyle = '#fff196';
  g.lineWidth = 1.05;
  g.stroke();
  disc(g, x, y, 2.5, '#fff');
  disc(g, x, y, 1.54, '#ff3300');
  for (let i = 0; i < 3; i++) ripple(106, 282, 42 + ((t * 10 + i * 10) % 30), 0.64);
}
function absSin(t) {
  return Math.abs(sin(t));
}
