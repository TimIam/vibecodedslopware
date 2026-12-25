import {
  T,
  pi,
  v,
  sin,
  cos,
  abs,
  gem,
  cone,
  hash,
  clamp,
  white,
  black,
  gold,
  reach,
  disc,
  ease,
  lerp,
} from './holiday.js';
import { trail, land, ground, grade, channel, ford, summit, terrain, vista, water } from './highlands.js';

const skin = '#aa5529',
  shirt = '#009090',
  rust = '#e15309',
  khaki = '#bd915c';
function dev(G, s, speed) {
  const { x: px, clock, dist, yaw } = s,
    py = -s.p;
  const step = dist * 0.176,
    bob = 0.49 * sin(step * 2) * speed + 0.09 * cos(clock * 2.45);
  G.local(px, ground(px, s.p) + 0.28, py, yaw, 0, () => {
    G.ao(0, 0, 23, 13);
    for (const sd of [-1, 1]) {
      const march = (2 / pi) * Math.asin(sin(step)) * sd * speed,
        up = Math.max(0, -cos(step) * sd) * speed;
      const foot = v(2.39 * sd, 1 + up * 2.72, 4.45 * march);
      const knee = v(2.56 * sd, 7.25 + 0.79 * up, 2.49 * march - 1.2 - 3 * up);
      G.link(v(2.21 * sd, 14 + bob, 0), knee, 4.31, khaki, 'facet');
      G.link(knee, foot, 3.42, '#92663e', 'facet');
      gem(G, khaki, knee.x, knee.y, knee.z, 4, 4, 4);
      G.soft('#41262b', foot.x, foot.y, foot.z - 0.71, 3.77, 2.61, 6.18);
      G.box(black, foot.x, foot.y - 0.79, foot.z - 0.74, 3.97, 0.88, 6.21);
      G.soft('#aa7441', 3.77 * sd, knee.y + 3.6, knee.z * 0.6, 1.4, 3.21, 3.22);
    }
    G.local(0, bob, 0, 0, 0.034 * sin(step) * speed, () => {
      G.soft(khaki, 0, 14, 0, 9.6, 5.4, 6.1);
      G.soft('#513025', 0, 15.34, 0, 9.8, 2, 6.4);
      G.soft(shirt, 0, 20.51, -0.62, 10.15, 10.82, 6.9, -0.18);
      G.link(v(0, 24, -1.16), v(0, 28, -1.46), 4.27, skin);
      G.local(0, 29.32, -1.75, -0.13 + 0.19 * sin(clock * 0.86), 0.015, () => {
        gem(G, skin, 0, 0, 0, 7.59, 9.13, 7.89);
        gem(G, '#180f19', -0.27, 2.76, 0.64, 8.68, 6.78, 9.02, 0.13);
        gem(G, '#18131f', 0, 0.61, 2.12, 8.42, 6.64, 6.17);
        gem(G, skin, 0.24, -0.35, -3.68, 1.74, 1.73, 1.7);
        for (const sd of [-1, 1]) {
          gem(G, skin, sd * 3.68, -0.53, -0.25, 1.41, 2.37, 1.48);
          G.link(v(sd * 3.81, 0.09, -0.23), v(sd * 3.25, 0.13, -3.84), 0.31, black);
          G.part('hoop', black, sd * 1.79, 0.03, -3.96, 3, 2.94, 6);
          G.ball('#281718', sd * 1.69, 0.01, -3.61, 0.54, 0.7, 0.6);
        }
        G.box(black, 0, 0.1, -4, 1.56, 0.31, 0.24);
      });
      // Framed pack with a rolled mat, cinch straps and hip buckle.
      G.soft('#ac3905', 0, 20.16, 4.24, 10.24, 12.78, 7.82, -0.21);
      G.soft('#ff6514', 0, 20, 5.37, 10.28, 11.72, 7.29, -0.21);
      G.soft('#fe7221', 0, 17.45, 8.55, 8.11, 5.74, 2.71, -0.19);
      G.part('rod', '#ffb315', 0, 27, 4.8, 4.88, 14, 4.88, 0, 0, pi / 2, 'facet');
      for (const sd of [-1, 1]) {
        G.part('disk', '#aa5605', sd * 7.06, 27, 4.8, 3.69, 0.21, 3.69, 0, 0, pi / 2);
        G.part('disk', gold, sd * 7.18, 27, 4.8, 2.31, 0.21, 2.31, 0, 0, pi / 2);
        G.part('disk', '#412820', sd * 4.15, 27, 4.8, 5.15, 1.04, 5.15, 0, 0, pi / 2);
        G.box('#40242a', sd * 3.36, 21.11, 8.62, 0.98, 9.11, 0.79, -0.21);
        G.soft('#eca537', sd * 3.36, 21.62, 9, 1.63, 1.35, 1);
        G.link(v(sd * 3.36, 25.33, 4.16), v(sd * 3.88, 25.53, -4.22), 1.71, '#26323a');
        G.link(v(sd * 3.88, 25.53, -4.22), v(sd * 3.37, 16.41, -3.69), 1.69, '#26323a');
        const march = sin(step) * speed * sd,
          hand = v(sd * 8.5, 16 + 0.86 * march, -5.61 - 5 * march);
        reach(G, v(sd * 4.87, 23, -1.19), hand, v(sd * 0.2, -0.2, 1), 6.44, 2.71, shirt, skin);
        G.link(hand, v(sd * 9, -bob + 1.25 * speed * Math.max(0, sd * cos(step)), hand.z + 1.9), 0.51, '#371c19');
        G.part('rod', black, hand.x, hand.y + 1.5, hand.z, 1.24, 2.54, 1.24);
        G.part('rod', gold, hand.x, hand.y - 2, hand.z + 0.21, 0.65, 1.5, 0.65);
      }
    });
  });
}
function stag(G,a,t){
  const coat='#a7572a', mane='#5d321f',cream='#f1ca95',bone='#dfbb89';
  const run=a.s==='flee', phase=t*11+a.origin;
  const nod=run ? .13+.04*sin(phase) : .72+.25*sin(t*.97+a.origin);
  G.local(a.x,land(a.x,a.p),-a.p,a.flip?pi:0,0,()=>{
    G.ao(0,0,30,13);
    const high=15+(run?.9*sin(phase*2):0);
    gem(G,coat,0,high,0,22,10,8);
    gem(G,'#c77b42',-7,high+.4,0,10,11,8.4);
    gem(G,cream,-11,high+1,0,3,6,5);
    gem(G,mane,7,high,0,9,12,8);
    for(const side of [-1,1])for(const end of [-1,1]){
      const z=side*2.5, swing=run?sin(phase+side*.9)*end:side*.12;
      const hip=v(end*7,high,z),knee=v(end*7+end*1.3+swing*3,8,z);
      const foot=v(end*7+swing*6,1+(run?3*Math.max(0,cos(phase+side*.9)*end):0),z);
      G.link(hip,knee,end<0?3.7:2.55,coat,'facet');
      G.link(knee,foot,1.3,mane,'facet');
      gem(G,black,foot.x+.4,foot.y,foot.z,2.4,2,1.7);
    }
    const head=v(8+9*sin(nod*2.2),high+10*cos(nod*2.55),0);
    G.link(v(6,high+2,0),head,5.5,mane,'facet');
    G.local(head.x,head.y,0,0,-nod*.8,()=>{
      gem(G,coat,0,0,0,7,6,5);
      gem(G,'#c18852',3,-1,0,5,3.8,3.6);
      gem(G,black,5.1,-1,0,1.9,1.8,3);
      for(const s of [-1,1]){
        gem(G,mane,-2,2,s*3,4.4,1.7,3.5,.3*s);
        gem(G,black,1,.4,s*2.3,1,1.1,.74);
        let last=v(-1,2,s);
        for(let k=1;k<=4;k++){
          const q=v(-1-k*1.2,2+2.15*k,s*(1+1.25*k));
          G.link(last,q,1.22-.16*k,bone,'facet');
          if(k<4)G.link(q,v(q.x+2.6,q.y+3.2,q.z+s*.84),.64,cream,'facet');
          last=q;
        }
      }
    });
  });
}
function animal(G, a, t, sheep) {
  if(!sheep)return stag(G,a,t);
  const fur = sheep ? '#f4e4bb' : '#ae6331',
    step = a.s === 'graze' ? 0 : sin(t * 14);
  G.local(a.x, land(a.x, a.p), -a.p, a.flip ? pi : 0, 0, () => {
    G.ao(1, 0, 29, 16);
    gem(G, fur, 0, 9, 0, 18, 11, 9);
    const h = a.s === 'graze' ? 7 + 5 * sin(t + a.x) : 17;
    G.link(v(5, 10, 0), v(10, h, 0), 4.6, fur, 'facet');
    gem(G, sheep ? black : '#84421d', 11, h, 0, 6, 5, 4.3);
    for (const side of [-1, 1]) {
      gem(G, sheep ? white : '#dab177', 9, h + 2, side * 2, 3, 1.42, 2);
      gem(G, black, 10, h + 1, side * 2.37, 1.76, 1.75, 1.09);
      for (const end of [-1, 1])
        G.link(
          v(end * 5, 8, side * 2),
          v(end * 5 + 3 * step * end * side, 0, side * 2),
          1.51,
          sheep ? black : fur,
        );
    }
  });
}

const wood = '#734027',
  slate = '#4f4856';
function bridge(G, s) {
  const x = trail(ford);
  G.local(x, 0, -ford, 0, 0, () => {
    for (let i = -16; i <= 16; i++) {
      G.box(i % 3 ? '#995c37' : '#b87945', 0, 24, i * 6, 39, 2, 5.84);
      for (const d of [-1, 1]) G.box(slate, d * 15, 25.12, i * 6, 0.8, 0.25, 0.8);
    }
    for (const d of [-1, 1]) {
      for (let z = -96; z <= 96; z += 24) {
        G.box(wood, 18 * d, 24, z, 2.6, 34, 2.6);
        G.box('#cca875', 18 * d, 40, z, 3, 2, 3);
        if (z < 96) G.link(v(18 * d, 11, z), v(18 * d, 23, z + 24), 3, wood);
      }
      for (const h of [15, 21, 31, 38]) G.box(h < 25 ? '#533125' : '#ae7545', d * 18, h, 0, 2, 2.4, 193);
    }
    for (let i = 0; i < 96; i++) {
      const u = hash(i),
        w = hash(i + 45);
      const a = ((u * 300 + 14 * s.clock) % 300) - 150;
      G.box('#ceffff', a, 4.6, w * 96 - 48, 2 + u * 11, 0.22, 0.69, 0, 0.065, 0, 'glow');
    }
  });
}
function keep(G, x, h, p, k) {
  const stone = '#8a7571';
  G.local(x, h, -p, -0.28, 0, () => {
    for (const d of [-1, 1]) {
      const tall = d === -1 ? 100 : 66;
      G.part('rod', stone, d * 36, k * (tall / 2 - 8), 0, k * 37, k * (tall + 16), k * 37, 0, 0, 0, 'facet');
      for (let i = 0; i < 8; i++) {
        const a = (pi * i) / 4;
        G.box(stone, d * 36 + 15 * k * sin(a), k * (tall + 2), 15 * k * cos(a), 6 * k, 7 * k, 6 * k, 0, a);
      }
      G.part('rod', slate, d * 36, k * (tall - 5), 0, 39 * k, 3 * k, 39 * k);
      for (let j = 0; j < 8; j++)
        G.part('rod', j % 2 ? '#6c5e63' : '#74615b', d * 36, ((j + 1) * (tall - 8)) / 9, 0, 37.4, 0.91, 37.4);
      for (let j = 18; j < tall - 7; j += 23) G.box(black, d * 36, j * k, 18 * k, 3 * k, 10 * k, 2 * k);
    }
    G.box(stone, 0, k * 21, 0, 65, 56 * k, 22 * k);
    for (let j = 0; j < 47; j++)
      G.box(
        j % 2 ? '#735f60' : '#988880',
        hash(j + 20) * 36 - 18,
        29 + hash(j) * 18,
        11.25,
        3 + hash(j + 4) * 4,
        1.88,
        0.42,
      );
    G.box('#2d222a', 0, k * 13, k * 12, 14 * k, 28 * k, 3 * k);
    for (let i = -3; i <= 3; i++) G.box(stone, i * 8, k * 51, 0, 4, 6 * k, 20 * k);
    G.box(wood, -36, 113 * k, 0, k, 32 * k, k);
    G.box('#cf4225', -45, 122 * k, 0, 18, 10 * k, 0.7);
    G.box('#ffc74a', -45, 122 * k, 0.5, 3, 10 * k, 0.7);
  });
}
function loch(G, s) {
  const x = trail(summit);
  function cottage(a, b, k) {
    G.box('#fff4d2', a, 7 * k, b, 23 * k, 16 * k, 16 * k);
    for (const side of [-1, 1]) {
      G.box('#673236', a, 18 * k, b + side * 5 * k, 27 * k, 2 * k, 13 * k, 0.61 * side);
      G.box('#231f26', a + side * 7 * k, 9 * k, b + 8 * k, 4 * k, 6 * k, k);
      G.box('#ffc656', a + side * 7 * k, 9 * k, b + 9 * k, 3 * k, 4 * k, 0.6 * k, 0, 0, 0, 'glow');
    }
    G.box('#412935', a, 5 * k, b + 8 * k, 4 * k, 10 * k, k);
    G.box(slate, a - 7 * k, 21 * k, b - 3 * k, 4 * k, 11 * k, 4 * k);
  }
  function island(a, p, r, id) {
    G.local(x + a, -87, -summit - p, 0, 0, () => {
      for (let i = 0; i < 12; i++) {
        const q = hash(id * 17 + i),
          b = hash(i + 91),
          u = (i / 11 - 0.5) * r * 1.7;
        const height = (0.17 + 0.21 * q) * r * (1.2 - abs(u) / r);
        gem(G, '#35404b', u, -9, b * r * 0.21, 0.64 * r, height * 1.5, 0.84 * r, 0.1, i);
        gem(G, '#647838', u, 1, b * r * 0.21, 0.49 * r, height * 0.98, 0.68 * r, 0.1, i);
        for (let j = 0; j < 4; j++) {
          const k = hash(i * 97 + j + 37),
            y = height * (0.31 + 0.24 * k);
          const w = 14 + 20 * k;
          cone(G, j % 2 ? '#163a36' : '#2d5239', u + j * 6, y + 5, r * b * 0.17 - j * 6, w, 2.23 * w, w, 0.05, i);
        }
      }
      if (id === 0) {
        G.local(-21, 16, 17, 0, 0, () => {
          G.part('rod', '#fff2cd', 0, 44, 0, 33, 99, 33, 0, 0, 0, 'facet');
          for (let i = 0; i < 3; i++) G.part('rod', '#c73824', 0, 21 + 30 * i, 0, 34, 13, 34);
          G.part('rod', black, 0, 97, 0, 41, 7, 41);
          G.part('rod', '#fff176', 0, 108, 0, 22, 18, 22, 0, 0, 0, 'glow');
          cone(G, slate, 0, 123, 0, 38, 17, 38);
          G.box('#fffcaa', 13 * cos(s.clock * 2), 108, 13 * sin(s.clock * 2), 10, 11, 10, 0, 0, 0, 'glow');
        });
        cottage(31, 43, 1.43);
      }
      if (id === 1) {
        for (let i = 0; i < 7; i++)
          G.local(0, 12, 0, 0, 0, () => cottage(i * 37 - 115, 110 + 11 * sin(i * 1.12), 1.37));
        G.box('#f2dcbb', -39, 41, 47, 30, 82, 33);
        cone(G, slate, -39, 107, 47, 44, 57, 44);
        G.box('#422e36', -39, 63, 65, 7, 13, 1);
        G.box('#585044', 0, 4, 106, 276, 17, 53);
        G.box(wood, 0, 4, 147, 72, 7, 37);
      }
    });
  }
  island(-277, 727, 131, 0);
  island(390, 1000, 246, 1);
  island(-950, 1530, 482, 2);
  island(1040, 1470, 364, 3);
  for (let i = 0; i < 7; i++) {
    const a = x - 395 + i * 146 + 38 * sin(i + s.clock * 0.06),
      p = summit + 531 + hash(i + 33) * 310;
    G.box('#44263a', a, -86, -p, 29, 5, 9);
    G.box('#67483d', a, -67, -p, 1.3, 37, 1.3);
    G.part('shard', white, a + 6, -68, -p, 14, 32, 3, 0, 0, 0.18, 'glow');
  }
  for (let i = 0; i < 24; i++)
    if (abs(i - 11) > 5)
      gem(
        G,
        '#454457',
        x - 180 + i * 16,
        land(x - 180 + i * 16, summit + 18),
        -summit - 18,
        26,
        20 + hash(i) * 13,
        36,
        hash(i) * 0.2,
      );
}
function ruin(G) {
  const p = 2440,
    x = trail(p) - 100;
  gem(G, '#5b5557', x, land(x, p) - 11, -p, 143, 52, 127);
  gem(G, '#83833d', x, land(x, p) + 6, -p, 132, 22, 122);
  keep(G, x, land(x, p) + 16, p, 1);
  for (let i = 0; i < 25; i++) {
    const u = x + 52 + hash(i + 90) * 21,
      a = p - 48 + hash(i) * 93;
    G.box('#756568', u, land(u, a), -a, 9, 12, 14, hash(i) * 0.6, hash(i + 4), 0.3);
  }
}
function pine(G, x, p, h, i) {
  const y = land(x, p);
  G.local(x, y, -p, hash(i) * pi, 0, () => {
    G.part('rod', '#59382b', 0, h * 0.25, 0, h * 0.068, h * 0.86, h * 0.068);
    const pal =
      i % 3 ? ['#102d2e', '#1c4737', '#295840', '#477236'] : ['#1d3033', '#28504a', '#356559', '#537d51'];
    for (let j = 0; j < 4; j++) {
      const w = h * (0.56 - 0.098 * j);
      cone(G, pal[j], 0.02 * h * sin(i + j), h * (0.36 + 0.17 * j), 0, w, h * 0.48, w, 0.062 * sin(i + j), i + j);
      if (j < 3)
        cone(G, pal[j + 1], -w * 0.19, h * (0.32 + 0.17 * j), w * 0.18, w * 0.55, h * 0.27, w * 0.52, 0.3, i + j);
    }
  });
}
function wildflowers(G, s) {
  const a = Math.floor(s.x / 7),
    b = Math.floor(s.p / 7);
  for (let i = a - 23; i <= a + 23; i++)
    for (let j = b - 9; j < b + 26; j++) {
      const id = i * 1093 + j,
        x = i * 7 + 7 * hash(id),
        p = j * 7 + 7 * hash(id + 83);
      const d = abs(x - trail(p)),
        h = land(x, p);
      if (abs(x - s.x) > (p - s.p + 111) * 0.86 || channel(p) || p > summit + 12 || h < grade(p) - 20) continue;
      if (d < 12) {
        if (hash(id + 30) > 0.44) gem(G, '#937654', x, h, -p, 1.3 + hash(id + 54) * 2, 0.61, 1.55);
        continue;
      }
      const color = hash(id + 33),
        bloom = sin(x * 0.085 + cos(p * 0.042)) + cos(p * 0.117 - x * 0.024);
      if (bloom < -0.5 && color < 0.8) continue;
      const high = 1.5 + color * 3.1;
      const sway = 0.16 * sin(s.clock * 2 + x * 0.16);
      const leaf = color > 0.4 ? '#5d771c' : '#8c9423';
      for (const side of [-1, 1]) {
        const tilt = side * 0.58 + sway;
        G.part('shard', leaf, x - side, h + high * 0.28, -p, 2.43, high, 2.23, 0, 0, tilt, 'facet');
        if (bloom < 0.33) continue;
        const col = color < 0.13 ? '#ffbf36' : color < 0.49 ? '#9e266d' : '#d344a1';
        const u = x - side - 1.36 * sin(tilt);
        gem(G, col, u, h + high * 0.72, -p, 2.24, high * 0.87, 2.05, tilt);
        gem(G, color < 0.13 ? '#ffeac5' : '#ffaada', u - 0.78 * sin(tilt), h + high * 1.03, -p, 1.34, 1.4, 1.22);
      }
    }
}

export function glen(view) {
  const { G, scene } = view,
    lake = water(),
    cam = new T.PerspectiveCamera(49, 16 / 9, 0.5, 7500);
  const fog = new T.Fog('#bad1ec', 357, 2840);
  const trees = [],
    rocks = [],
    solids = [];
  for (let i = 0; i < 1220; i++) {
    const p = hash(i) * 3530 - 90,
      d = (hash(i + 543) > 0.5 ? 1 : -1) * (36 + hash(i + 1211) * 285);
    if (channel(p) || p > 3280 || (abs(p - 2440) < 135 && d < 0)) continue;
    const wood = (p > 535 && p < 945) || (p > 1650 && p < 1860);
    if (!wood && (abs(d) < 83 || hash(i + 810) < 0.55)) continue;
    trees.push({ x: trail(p) + d, p, h: (32 + hash(i + 45) * 69) * (wood ? 1 : 0.82) });
  }
  for (const o of trees) solids.push({ ...o, r: 9 });
  for (let i = 0; i < 405; i++) {
    const p = hash(i + 915) * 3490,
      x = trail(p) + (i % 2 ? -1 : 1) * (41 + hash(i + 521) * 157);
    if (channel(p) || p > summit) continue;
    const r = 5 + hash(i + 621) * 14;
    rocks.push({ x, p, r, i });
    solids.push({ x, p, r: r * 0.81 + 6 });
  }
  const groundMesh = terrain(solids);
  function avoid(x, p) {
    for (const o of solids) {
      if (abs(o.p - p) > o.r || abs(o.x - x) > o.r) continue;
      const dx = x - o.x,
        dp = p - o.p,
        len = Math.hypot(dx, dp) || 0.01;
      if (len < o.r) {
        x = o.x + (dx * o.r) / len;
        p = o.p + (dp * o.r) / len;
      }
    }
    return [x, p];
  }
  function render(g, s) {
    const { p, x, clock, t } = s;
    const frame = s.focus;
    const top = ease((p - summit + 163) / 150);
    const groundY = ground(x, p),
      pitch = Math.tan(Math.atan(0.126 + 0.026 * top - 0.063 * frame + 0.07 * frame * top + s.tilt) + (1-frame)*pi/18);
    const d = 106 + top * 51 - 33 * frame;
    const pan = (trail(p + 126) - trail(p)) * 0.29 * (1 - top) + s.pan;
    const offset = 14 + 8 * cos(p * 0.004);
    const eyeX = x + offset - pan * 0.11;
    const eyeY = groundY + 21 + 16*(1-frame) + pitch * d + top * 29 + frame * 3;
    cam.fov = 49 - 12 * frame;
    cam.updateProjectionMatrix();
    cam.position.set(eyeX, eyeY, d - p);
    cam.lookAt(eyeX + pan, eyeY - d * pitch, -p);
    const focal = 144 / Math.tan((cam.fov * pi) / 360),
      horizon = 144 - (focal * pitch * d) / Math.hypot(pan, d);
    view.start(g, null, { fog });
    const sky = vista(g, s, horizon, (pan * focal) / d);
    fog.color.set(sky);
    const u = groundMesh.material.uniforms;
    u.mist.value.set(sky).convertLinearToSRGB();
    u.clock.value = clock;
    const surface = lake.material.uniforms;
    surface.mist.value.copy(u.mist.value);
    surface.sun.value = ease((t - 0.28) / 0.36);
    surface.clock.value = clock;
    scene.add(groundMesh, lake);
    const visible = (a, b) => b > p - 54 && b < p + 789 && abs(a - x) < (b - p + 120) * 1.23 + 65;
    if (p > summit - 770) loch(G, s);
    if (p > ford - 715 && p < ford + 214) bridge(G, s);
    if (p > 1430 && p < 2600) ruin(G);
    for (const [i, o] of trees.entries())
      if (visible(o.x, o.p)) {
        if (o.p < p + 18 && abs(o.x - x) < 39) continue;
        pine(G, o.x, o.p, o.h * ease((789 + p - o.p) / 145), i);
      }
    for (const { x: b, p: a, r, i } of rocks) {
      if (!visible(b, a)) continue;
      const h = land(b, a);
      gem(G, '#5c5460', b, h, -a, r * 1.62, r * 1.36, r * 1.78, 0.34, i);
      gem(G, '#828838', b - 1, h + r * 0.43, -a, 1.44 * r, 0.53 * r, 1.36 * r, 0.21, i);
    }
    wildflowers(G, s);
    for (const a of s.animals) if (visible(a.x, a.p)) animal(G, a, clock, a.sheep);
    for (let i = 0; i < 6; i++) {
      const a = x + 181 * sin(i * 80 + clock * 0.29),
        b = 218 + 52 * sin(i) + p,
        h = grade(p) + 115 + 31 * sin(i + clock * 0.52);
      for (const side of [-1, 1])
        G.link(v(a, h, -b), v(a + side * 6, h + 3 * sin(clock * 6 + i), -b + 1), 1.3, '#2a2334');
    }
    for (const a of s.hares)
      if (visible(a.x, a.p)) {
        const step = a.flee ? abs(sin(clock * 13)) : 0;
        G.local(a.x, land(a.x, a.p), -a.p, a.side < 0 ? pi : 0, 0, () => {
          G.ao(0, 0, 13, 9);
          const y = 3 + step * 3;
          gem(G, '#ab7750', 0, y, 0, 9, 6, 5);
          gem(G, '#e7ddc1', -4, y, 0, 3, 3, 3);
          gem(G, '#b88b5d', 3, y + 2, 0, 5, 5, 5);
          for (const d of [-1, 1]) {
            gem(G, '#bc9864', 2, y + 5, d, 1.46, 5.5, 1.7, 0.35 + step * 0.5);
            gem(G, black, 4, y + 2.6, 2 * d, 1, 1, 1);
            gem(G, '#886145', d * 3, y - 2, 0, 3, 2, 5);
          }
        });
      }
    if (frame < 0.87) dev(G, s, s.walk);
    view.end(g, cam);
    scene.remove(groundMesh, lake);
    g.save();
    g.fillStyle = 'rgba(235,84,15,' + 0.19 * sin(pi * ease((t - 0.2) / 0.6)) + ')';
    g.fillRect(0, 0, 512, 288);
    g.fillStyle = 'rgba(10,12,60,' + 0.67 * ease((t - 0.55) / 0.45) + ')';
    g.fillRect(0, 0, 512, 288);
    if (t > 0.58)
      for (let i = 0; i < 85; i++) {
        const a = hash(i) * 512 + sin(i + clock) * 15,
          b = 117 + hash(i + 99) * 176 + sin(clock * 1.3 + i) * 15;
        const f = ease((t - 0.58) / 0.18) * (0.54 + 0.46 * sin(i + clock * 2));
        disc(g, a, b, 3 * f, '#b8ff592b');
        disc(g, a, b, 1.08 * f, '#fffc9a');
      }
    g.restore();
  }
  return {
    render,
    avoid,
    dispose() {
      lake.geometry.dispose();
      lake.material.dispose();
      groundMesh.geometry.dispose();
      groundMesh.material.dispose();
    },
  };
}
