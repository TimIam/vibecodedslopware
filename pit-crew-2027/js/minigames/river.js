import { v, pi, white, gold, black, gem, sin, cos, hash, reach, sparkle, stroke, disc } from './holiday.js';

import { rise, hookedFish } from './fish.js';
import { line } from './fly.js';

export function river(view, g, s) {
  const { G } = view,
    { t, phase, rises, rodA, fx, fy, pt, flightDur, hook } = s;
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
    const j = q.age % 3.7;
    rise(g,q);
    for (let n = 0; n < 2; n++) {
      const u = (q.age + n * 0.63) % 1.26;
      ripple(q.x, q.y, 5 + u * 15, 1 - u * 0.71);
    }
    if (j < 1)
      for (let i = 0; i < 14; i++)
        disc(g, q.x + (hash(i) - 0.5) * j * 50, q.y - 18 * sin(pi * j) * hash(i + 4), 0.88, white);
  }
  s.spray();
  let lift = 0;
  if (phase === 'strike' || phase === 'fight') {
    lift = phase === 'fight' && !hook.sp.junk ? Math.max(0,sin(t*5))*22 : 0;
    ripple(fx,fy,7+4*sin(8*t),.86);
    g.save();
    g.beginPath();g.rect(0,0,512,fy+6);g.clip();
    hookedFish(g,{ ...s, fy:fy-lift });
    g.restore();
  }
  // Surface effects belong behind Mags. The host composites the HUD last.
  for (let i = 0; i < 3; i++) ripple(106, 282, 42 + ((t * 10 + i * 10) % 30), 0.64);
  const skin = '#8d4e2d',
    shirt = '#008887',
    wader = '#88704c',
    bob = 1.4 * sin(t * 2.1);
  const a = rodA + (phase === 'ready' ? 0.04 * sin(1.72 * t) : 0);
  const load = phase === 'fight' ? .78 + sin(t*9)*.18 : phase === 'strike' ? .65
    : phase === 'flight' ? .14 - .46 * sin(pi * Math.min(1,pt / flightDur * 4)) : .14;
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
    const angle = a + load * (i / 18) ** 2;
    const end = tip.clone().add(v(sin(angle) * 6.25, cos(angle) * 6.25, 0));
    G.link(tip, end, 2.55 - i * 0.102, i % 5 === 0 ? gold : '#221822');
    tip = end;
  }
  line(g,tip.x,288-tip.y,{...s, fy:fy-lift});
  view.end(g);
}
