import { pi, white, black, disc, stroke, sin, cos, clamp } from './holiday.js';
import { text } from '../font.js';
function ball(G, x, y, r, c, z) {
  G.ball(c, x, 288 - y, z, 2 * r, 2 * r, 2 * r, 0, 0, 0, 'satin');
  G.ball(
    '#fffcef',
    x - r * 0.29,
    288 - y + r * 0.47,
    z + r * 0.858,
    0.28 * r,
    0.17 * r,
    0.12 * r,
    0,
    0,
    0,
    'glow',
  );
}
function felt(g, pockets, cushions) {
  const light = g.createRadialGradient(220, 138, 0, 256, 175, 224);
  light.addColorStop(0, '#48a04b');
  light.addColorStop(0.57, '#167333');
  light.addColorStop(1, '#033b27');
  g.fillStyle = '#341614';
  g.fillRect(61, 66, 390, 210);
  g.strokeStyle = '#c37a38';
  g.lineWidth = 2;
  g.strokeRect(62, 67, 388, 208);
  g.fillStyle = light;
  g.fillRect(69, 75, 374, 194);
  for (const poly of cushions) {
    g.fillStyle = '#0a4421';
    g.beginPath();
    for (const p of poly) g.lineTo(...p);
    g.closePath();
    g.fill();
    stroke(g, '#63a351', 1, poly[1], poly[2]);
  }
  stroke(g, '#c9da9c', 0.65, [148, 82], [148, 262]);
  g.beginPath();
  g.arc(148, 172, 30, pi / 2, 1.5 * pi);
  g.stroke();
  for (const [x, y, r] of pockets) {
    disc(g, x, y, r + 1.3, '#bb884b');
    disc(g, x, y, r, '#080c09');
  }
}
export function pub(view, g, s) {
  const { G } = view,
    { t, balls, aim, white: cue, cast, power, sinks, low, spots, pockets, cushions, drawAim, drawCue, state } = s;
  const color = (b) => (b.k === 'white' ? '#fff5dc' : b.k === 'red' ? '#e90819' : spots[b.k][3]);
  view.start(g, view.im, { warm: true });
  for (let i = 0; i < 38; i++) {
    const x = 344 + ((i * 23.7) % 159),
      y = 17 + ((i * 24.52 + t * 39) % 81);
    stroke(g, '#9cb9fa40', 0.62, [x, y], [x - 1, y + 4]);
  }
  if (low) {
    // Project the live layout into a camera looking back towards the bridge hand.
    const X = 282 + power * 13,
      Y = 176 + power * 4;
    const c = cos(aim),
      u = sin(aim),
      scale = 2.35;
    const project = (x, y) => {
      const dx = x - cue.x,
        dy = y - cue.y,
        z = c * dx + u * dy,
        h = u * dx - c * dy;
      const f = scale / Math.max(0.2, 1 - (z - 0.38 * h) / 333);
      return [X + (z * 0.4 + h) * f, Y + (z - 0.38 * h) * 0.25 * f, f, z - 0.38 * h];
    };
    const grad = g.createLinearGradient(0, 165, 0, 288);
    grad.addColorStop(0, '#239a2300');
    grad.addColorStop(0.75, '#147c2d8e');
    grad.addColorStop(1, '#00301c8c');
    g.fillStyle = grad;
    g.fillRect(0, 164, 512, 124);
    if (cast)
      for (let i = 8; i < cast.d; i += 4) {
        const [x, y, f] = project(cue.x + i * c, cue.y + i * u);
        disc(g, x, y + 4 * f, 0.74 * f, '#fffde6', 0.58);
      }
    for (const b of balls)
      if (b.on) {
        const [x, y, f, z] = project(b.x, b.y);
        if (x < -30 || x > 550 || z < -36 || y > 326) continue;
        const r = f * 5.25;
        disc(g, x + r * 0.34, y + r * 0.89, r * 1.21, '#00190eb2', 0.33);
        ball(G, x, y, r, color(b), z);
      }
    view.end(g);
    g.fillStyle = '#0a0808bb';
    g.fillRect(316, 25, 191, 99);
    g.save();
    g.translate(284, -11);
    g.scale(0.495, 0.495);
    felt(g, pockets, cushions);
    for (const b of balls) if (b.on) disc(g, b.x, b.y, 4.8, color(b));
    drawAim(t);
    g.restore();
    g.fillStyle = '#07090edc';
    g.fillRect(10, 257, 152, 11);
    const bar = g.createLinearGradient(12, 0, 160, 0);
    bar.addColorStop(0, '#26de5b');
    bar.addColorStop(0.7, '#ffdb1e');
    bar.addColorStop(0.96, '#ff361d');
    g.fillStyle = bar;
    g.fillRect(12, 259, Math.max(1, 148 * power), 7);
  } else {
    g.fillStyle = '#110813b0';
    g.fillRect(0, 0, 512, 288);
    felt(g, pockets, cushions);
    for (const b of balls) if (b.on) disc(g, b.x + 1.6, b.y + 2, 4.5, '#00120499', 0.79);
    if (state === 'aim') drawAim(t);
    for (const b of sinks) {
      const f = clamp(b.t / 0.22);
      if (f < 1) disc(g, b.x + (b.px - b.x) * f, b.y + (b.py - b.y) * f, 4 - 3 * f, b.col);
    }
    for (const b of balls) if (b.on) ball(G, b.x, b.y, 4, color(b), 1);
    if (state === 'aim') drawCue();
    view.end(g);
  }
  g.fillStyle = '#0d1918ed';
  g.fillRect(6, 4, 94, 59);
  g.strokeStyle = '#ad7e48';
  g.lineWidth = 1;
  g.strokeRect(6, 4, 94, 59);
  if (state === 'aim') text(g, low ? 'V   TABLE VIEW' : 'V   CUE VIEW', 113, 9, '#ffeaab', { outline: black });
}
