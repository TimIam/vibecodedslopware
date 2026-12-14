import { pi, v, gem, cone, sin, cos, white, black, gold, stroke, sparkle } from './holiday.js';
import { text } from '../font.js';

const steel = '#b5bfd4',
  pink = '#ff7799';
function prize(G, d, x, y, z, angle) {
  G.local(x, y, z, 0.28 * sin(x), angle, () => {
    if (d === 2) {
      G.soft('#039b96', 0, -2, 0, 44, 18, 27);
      G.soft('#006370', 0, 7, -2, 32, 18, 22);
      G.soft('#8bbbd9', -1, 7, 0, 30, 14, 22);
      G.box(white, -15, 7, 3, 13, 1, 6);
      G.box(white, -22, 0, 3, 1, 13, 6);
      G.box('#0a4548', 1, 8, 11, 2, 12, 1);
      for (const s of [-1, 1]) {
        G.part('disk', black, 13 * s, -8, 11, 14, 7, 14, pi / 2);
        G.part('disk', steel, 13 * s, -8, 15, 7, 2, 7, pi / 2);
      }
      G.soft('#fff09e', -21, 1, 10, 5, 5, 6);
      for (let i = 0; i < 4; i++) G.box(white, -5 + i * 3, (i % 2) * 3 - 2, 14, 3, 3, 1);
    } else if (d === 0 || d === 1) {
      G.part('disk', d ? gold : black, 0, 0, 0, 38, 14, 38, pi / 2);
      G.part('hoop', d ? '#fff59e' : gold, 0, 0, 7.4, 30, 30, 30);
      G.part('disk', d ? '#743410' : steel, 0, 0, 7.6, 19, 2, 19, pi / 2);
      G.part('disk', black, 0, 0, 9, 10, 2, 10, pi / 2);
    } else if (d === 8) {
      const c = ['#fc2151', '#393bfa', '#ffae17'][Math.abs(Math.floor(x)) % 3];
      gem(G, c, 0, 0, 0, 44, 39, 40);
      G.soft(c, 0, -9, 6, 39, 15, 33);
      G.soft('#101731', 0, 1, 10, 41, 14, 27);
      G.box('#687dc8', -7, 2, 24, 6, 11, 1, 0, 0, -0.34);
      G.soft(white, 0, 15, 2, 7, 9, 27);
    } else {
      const cat = d === 7,
        duck = d === 4,
        frog = d === 3,
        star = d === 6;
      const c = cat
        ? ['#d456eb', '#fb7027', '#ffbccc'][Math.floor(x) % 3]
        : duck || star
          ? '#ffce10'
          : frog
            ? '#6cc933'
            : '#b6612f';
      if (star)
        for (let i = 0; i < 5; i++) {
          const a = (i * 2 * pi) / 5;
          cone(G, c, -sin(a) * 14, cos(a) * 14, 0, 20, 19, 18, a);
        }
      gem(G, c, 0, 0, 0, star ? 32 : 42, star ? 31 : 35, 34);
      for (const side of [-1, 1]) {
        if (cat) {
          cone(G, c, side * 14, 14, 0, 17, 20, 14, -side * 0.33);
          cone(G, pink, side * 14, 14, 5, 9, 11, 6, -side * 0.33);
        }
        if (frog || d === 5) gem(G, c, side * 12, 13, 4, 15, 16, 15);
        const y = frog ? 12 : 3;
        G.ball(black, side * 8, y, 16, 4, 6, 3);
        G.ball(white, side * 8 - 1, y + 1, 17.4, 1.7, 2, 1);
        gem(G, pink, side * 12, -2, 13, 6, 3, 4);
        if (!duck) G.link(v(0, -6, 17), v(side * 5, -4, 17), 1.7, black);
        if (cat)
          for (let k = 0; k < 2; k++) G.link(v(side * 13, -3 * k, 15), v(side * 20, 2 - 5 * k, 15), 1.3, black);
      }
      if (duck) gem(G, '#f46100', 0, -4, 17, 18, 9, 12);
    }
  });
}
export function machine(view, g, C, session, t) {
  const { G } = view;
  view.start(g, view.im, { warm: true });
  const X = (x) => 3 + 4.73 * x,
    Y = (y) => 284 - y * 3.48;
  const x = X(C.x + C.sway + (C.shake ? sin(t * 71) : 0)),
    y = Y(C.y),
    gap = Math.max(C.open, C.held ? 0.56 : 0);
  for (const p of session.heap)
    prize(G, p.d, X(p.x), Y(p.y), -30 + 0.85 * p.y, 0.25 * cos(p.y + p.x) + p.vx * 0.008);
  if (C.held) prize(G, C.held.d, X(C.held.x), Y(C.held.y), 40, 0.09 * sin(t * 7) - C.sway * 0.08);
  G.link(v(X(C.x), 310, 43), v(x, y, 43), 9, black);
  for (let k = 0; k < 12; k++) G.part('disk', k % 2 ? steel : black, x, y + 13 + k * 3, 43, 13, 3, 13);
  G.part('rod', steel, x, y + 5, 43, 27, 28, 27, 0, 0, 0, 'paint');
  G.part('rod', '#503556', x, y, 43, 28, 4, 28);
  G.ball(pink, x, y + 7, 57, 6, 6, 5, 0, 0, 0, 'glow');
  for (const i of [-1, 1]) {
    const j = v(x + i * (17 + 17 * gap), y - 15, 53),
      end = v(x + i * (7 + 23 * gap), y - 46, 53);
    G.link(v(x + 7 * i, y - 5, 52), j, 7, steel, 'paint', 'block');
    G.link(j, end, 6, steel, 'paint', 'block');
    G.link(end, v(end.x - 6 * i, end.y - 4, 49), 4, black);
    G.ball(white, j.x, j.y, 53, 8, 8, 8);
  }
  view.end(g);
  g.save();
  g.fillStyle = '#231041aa';
  g.fillRect(396, 149, 98, 127);
  stroke(g, '#b7cafe', 2, [396, 151], [396, 268]);
  for (let i = 0; i < 3; i++) {
    const y = 164 + ((t * 22) % 9) + 9 * i;
    stroke(g, '#ffcd33', 2, [438, y], [446, y + 5], [454, y]);
  }
  text(g, 'PRIZE', 446, 204, '#ffe055', { align: 'center', italic: true, outline: black });
  for (let i = 0; i < 6; i++)
    sparkle(g, x + sin(15 * i) * 12, 288 - y + cos(15 * i) * 14, Math.max(0, 3 * sin(t * 4 + i)));
  g.fillStyle = '#0c0935ec';
  g.fillRect(0, 256, 512, 32);
  text(g, 'TOKENS  ' + session.tokens, 10, 266, '#ffd32c', { italic: true, scale: 1.48 });
  text(g, 'WON  ' + session.won.length, 111, 268, '#ff95e1');
  text(g, 'A / D   MOVE      SPACE   DROP      ESC   ARCADE', 492, 268, white, { align: 'right' });
  text(g, 'CLAW & ORDER', 12, 7, '#fff68c', { italic: true, outline: black, scale: 1.4 });
  if (C.msgT > 0) text(g, C.msg, 256, 237, '#ffe636', { align: 'center', scale: 1.38, outline: black });
  g.restore();
}
