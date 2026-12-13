import { canvas } from './gfx.js';
import { racingLine } from './scene.js';
const regions = {
  porto: ['#425843', '#728566', 0.33, 'coast'],
  kessel: ['#254e44', '#508768', -0.35, 'river'],
  qasr: ['#806643', '#bc9e74', -0.19, 'sand'],
  givre: ['#495f78', '#a9bfd2', 0.57, 'lake'],
  neon: ['#424662', '#687492', 0.18, 'bay'],
  isla: ['#335e42', '#829850', -0.49, 'island'],
};
const colors = ['#17b7ff', '#0bc789', '#54ec43', '#e7e331', '#ff9720', '#f94319', '#d31859', '#e494fa'];
const mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y) => {
  const v = Math.sin(127.1 * x + 311.7 * y) * 43758.545;
  return v - Math.floor(v);
};
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j;
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
export function makeRadar(track) {
  const [dark, pale, angle, region] = regions[track.id],
    d = Math.cos(angle),
    s = Math.sin(angle);
  const [base, g] = canvas(320, 180),
    [frame, f] = canvas(320, 180);
  const line = racingLine(track),
    circuit = Array.from({ length: 300 }, (_, i) => {
      const [x, y] = line(i / 300);
      return [160 + (x - 0.5) * 83, 90 + (y - 0.5) * 56];
    });
  const axes = circuit.map(([x, y]) => d * (x - 160) + s * (y - 90)),
    lo = Math.min(...axes),
    hi = Math.max(...axes);
  function path(ctx, points, color, width) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  // Relief, water, arterial roads and populated areas form a static surface map.
  g.fillStyle = dark;
  g.fillRect(0, 0, 320, 180);
  for (let x = 0; x < 320; x += 2)
    for (let y = 0; y < 180; y += 2) {
      const relief =
        0.64 * noise(x / 43, y / 32 + 10 * angle) + 0.26 * noise(x / 9, y / 10) + 0.1 * hash(x, y);
      const shore = 12 * Math.sin(x * 0.06) + 20 * (relief - 0.5);
      const water =
        region === 'river'
          ? Math.abs(y - 75 - 30 * Math.cos(x / 45) - shore * 0.4) < 3
          : region === 'bay'
            ? y > 144 - x * 0.16 + shore
            : region === 'lake'
              ? Math.hypot((x - 232) * 0.55, y - 51) < 24 + shore * 0.54
              : region === 'island'
                ? Math.hypot((x - 161) * 0.56, y - 91) > 74 + shore
                : region === 'coast'
                  ? y > 122 + shore + x * 0.07
                  : false;
      g.fillStyle = water ? '#124468' : pale;
      g.globalAlpha = water ? 0.96 : Math.floor(relief * 9) / 10;
      g.fillRect(x, y, 2, 2);
    }
  g.globalAlpha = 1;
  for (let i = 0; i < 9; i++) {
    const townX = 20 + 280 * hash(i, angle),
      townY = 17 + 146 * hash(i, angle + 1);
    for (let k = 0; k < 55; k++) {
      g.fillStyle = '#dde1da42';
      g.fillRect(townX + hash(i, k) * 27 - 13, townY + hash(k, i) * 16 - 8, 3, 1.6);
    }
    const road = Array.from({ length: 70 }, (_, j) => [
      j * 5,
      townY + Math.sin((j * 5 - townX) / 36) * 16 + (j * 5 - townX) * angle * Math.cos(i),
    ]);
    path(g, road, '#06122389', 2);
    path(g, road, i % 4 ? '#c1c7b579' : '#f5ca76b0', 0.9);
  }
  for (let R = 40; R < 160; R += 40) {
    g.strokeStyle = '#e2f7ff59';
    g.beginPath();
    g.arc(160, 90, R, 0, Math.PI * 2);
    g.stroke();
  }
  path(
    g,
    [
      [160, 0],
      [160, 180],
    ],
    '#ffffff3a',
    1,
  );
  path(
    g,
    [
      [0, 90],
      [320, 90],
    ],
    '#ffffff3a',
    1,
  );
  let last = -1;
  return function draw(ctx, scan, wet) {
    if (last !== scan.tick) {
      last = scan.tick;
      f.drawImage(base, 0, 0);
      for (const cloud of scan.clouds) {
        // Advection keeps precipitation texture moving with the front. The leading
        // and trailing limits use the actual projected extremities of this course.
        const head = cloud.front + lo,
          tail = cloud.back + hi;
        if (head < -200 || tail > 200) continue;
        f.globalAlpha = 0.86;
        for (let x = 0; x < 320; x += 2)
          for (let y = 0; y < 180; y += 2) {
            const a = (x - 160) * d + (y - 90) * s,
              b = (y - 90) * d - (x - 160) * s;
            const along = a - head;
            const n =
              noise(along / 33, b / 36) * 0.49 +
              noise(along / 13, b / 12) * 0.32 +
              noise(along / 4, b / 4) * 0.19;
            const edge = Math.min(-along, a - tail) - Math.max(0, Math.abs(b) - 34) * (1 - n) * 1.36;
            if (edge < 0) continue;
            const dbz = n * 10 - 1.48 - 3.2 * Math.exp(-edge / 13);
            if (dbz < 0 && Math.abs(b) > 30) continue;
            f.fillStyle = colors[Math.min(7, Math.max(0, dbz | 0))];
            f.fillRect(x, y, 2, 2);
          }
        f.globalAlpha = 1;
      }
      path(f, [...circuit, circuit[0]], '#061326', 6);
      path(f, [...circuit, circuit[0]], '#fff', 2.65);
      f.fillStyle = '#071933e6';
      f.fillRect(0, 0, 320, 23);
      f.fillRect(0, 159, 320, 21);
      f.font = 'italic 900 13px Arial';
      f.fillStyle = '#fff';
      f.fillText(track.id.toUpperCase() + '   /   RADAR', 8, 16);
      f.fillText(wet ? 'RAIN' : 'DRY', 165, 16);
      f.fillText('N ↑', 290, 16);
      f.font = 'bold 12px Arial';
      f.fillText('10', 8, 174);
      f.fillText('65 dBZ', 168, 174);
      colors.forEach((c, i) => {
        f.fillStyle = c;
        f.fillRect(26 + i * 17, 165, 17, 10);
      });
      f.fillStyle = '#ffdc59';
      f.fillText('[W] TRACK', 248, 174);
    }
    ctx.drawImage(frame, 348, 15, 161, 91);
  };
}
