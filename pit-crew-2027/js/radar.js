import { canvas } from './gfx.js';
import { racingLine } from './scene.js';
const regions = {
  porto: ['#a6c691','#e2e2bf', .33,'coast','Borgo','Marina'],
  kessel: ['#82b994','#c3d9ab',-.35,'river','Ostwald','Kessel'],
  qasr: ['#efcc9d','#f7e6cc',-.19,'sand','Al Mina','Jabal'],
  givre: ['#b0c6bd','#eff1e9',.57,'lake','Mont Val','Les Pins'],
  neon: ['#a2bfb1','#e0e4da',.18,'bay','Kitahama','Minato'],
  isla: ['#91bd81','#d6e4ae',-.49,'island','Las Flores','Bahía'],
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
  const [dark, pale, angle, region, west, east] = regions[track.id],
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
  const waterMask = new Path2D();
  g.fillStyle = dark;
  g.fillRect(0, 0, 320, 180);
  for (let x = 0; x < 320; x += 2)
    for (let y = 0; y < 180; y += 2) {
      const relief =
        0.64 * noise(x / 43, y / 32 + 10 * angle) + 0.26 * noise(x / 9, y / 10) + 0.1 * hash(x, y);
      const shore = 12 * Math.sin(x * 0.06) + 20 * (relief - 0.5);
      const water =
        region === 'river'
          ? Math.abs(y - 62 - 30 * Math.cos(x / 45) - shore * 0.4) < 3
          : region === 'bay'
            ? y > 170 - x * 0.19 + shore
            : region === 'lake'
              ? Math.hypot((x - 253) * 0.55, y - 51) < 24 + shore * 0.54
              : region === 'island'
                ? Math.hypot((x - 161) * 0.56, y - 91) > 74 + shore
                : region === 'coast'
                  ? y > 122 + shore + x * 0.07
                  : false;
      if (water) waterMask.rect(x,y,2,2);
      g.fillStyle = pale;
      g.globalAlpha = water ? 0.96 : Math.floor(relief * 9) / 10;
      g.fillRect(x, y, 2, 2);
    }
  g.globalAlpha = 1;
  // Linked street grids on either side of a loop road around the circuit.
  const bend = angle * 36;
  g.lineJoin='round';
  function road(pts, width, color='#fffdf5', edge='#b3afa3') {
    path(g,pts,edge,width+1);
    path(g,pts,color,width);
  }
  for (const [i,x,y] of [[0,60,94+bend],[1,259,91-bend],[2,163,30-bend*.5],[3,156,150+bend*.4]]) {
    g.save();
    g.translate(x,y);
    g.rotate(angle*(i%2?-.7:.55));
    for(let u=-6;u<6;u++) for(let v=-6;v<6;v++) {
      if(Math.hypot(u+.5,v+.5)>5.7+hash(u,v+angle)*2) continue;
      g.fillStyle = hash(u,v+i)>.9 ? '#accc9d':'#e7e2d8';
      g.fillRect(u*10,v*7,10,7);
      g.fillStyle='#d7d0c6';
      g.fillRect(u*10+1,v*7+1,6,3);
      path(g,[[u*10,v*7+7],[u*10,v*7],[u*10+10,v*7]],'#fffef7',1.15);
    }
    for(const k of [-30,0,30]) road([[k,-43],[k,43]],1.65);
    for(const k of [-21,0,21]) road([[-67,k],[67,k]],1.55);
    g.restore();
  }
  const belt = [[103,92],[115,56+bend*.33],[161,47],[204,54],[219,85],[205,123],[162,132],[117,125],[103,92]];
  road(belt,2.5);
  road([[-5,137-bend],[48,97+bend],[103,92]],2.6);
  road([[219,85],[258,98-bend],[331,72+bend]],2.6);
  road([[161,47],[160+bend,-2]],2);
  road([[162,132],[169-bend,184]],2);
  g.fillStyle='#83c4e3';
  g.fill(waterMask);
  const motorway=[[-5,50+bend],[37,51+bend],[69,62+bend],[108,37],[158,29],[207,38],[236,65-bend],[265,71-bend],[330,18]];
  road(motorway,3.4,'#ffd875','#cd9350');
  path(g,motorway,'#fff5bc',.82);
  g.font='bold 12px Arial';
  g.textAlign='center';
  for(const [name,x,y] of [[west,58,98+bend],[east,262,95-bend]]) {
    g.lineWidth=3;
    g.strokeStyle='#fffef0';
    g.strokeText(name,x,y);
    g.fillStyle='#484445';
    g.fillText(name,x,y);
  }
  for (let R = 40; R < 160; R += 40) {
    g.strokeStyle = '#53617f47';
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
  return function draw(ctx, scan, wet, canSwap=true) {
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

    }
    f.fillStyle='#071933';
    f.fillRect(241,159,79,21);
    f.fillStyle='#ffdc59';
    f.fillText(canSwap?'[W] TRACK':'RADAR',248,174);
    ctx.drawImage(frame, 348, 15, 161, 91);
  };
}
