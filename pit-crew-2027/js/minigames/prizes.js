import { pi, v, gem, cone, sin, cos, white, black, gold } from './holiday.js';
import { FLOOR, CHUTE, segments } from './crane.js';

const steel = '#b5bfd4',
  pink = '#ff7799';
export function prize(G, p, x = p.x, y = p.y, z = p.z, scale = 0.445) {
  const { d, color, yaw, roll } = p;
  G.local(x, y, z, yaw, roll, () => {
    G.base.scale(v(scale, scale, scale));
    if (d === 2) {
      G.soft('#039b96', 0, -2, 0, 44, 18, 27);
      G.soft('#006370', 0, 7, -2, 32, 18, 21);
      G.soft('#8bbbd9', -1, 7, 1, 30, 14, 23);
      G.box(white, -15, 7, 3, 13, 1, 6);
      G.box(white, -22, 0, 3, 1, 13, 6);
      G.box('#0a4548', 1, 8, 12.8, 2, 12, 1);
      for (const s of [-1, 1]) {
        G.part('disk', black, 13 * s, -8, -11, 14, 7, 14, pi / 2);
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
      const c = ['#fc2151', '#393bfa', '#ffae17'][color];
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
        ? ['#d456eb', '#fb7027', '#ffbccc'][color]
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

export function machine(G, c, session, cutaway) {
  const lit=!c.powerOff;
  const light = (col, ...args) => G.box(lit?col:'#21182e', ...args, 0, 0, 0, lit?'glow':'satin');
  const violet = '#4c1a84',
    neon = '#ff4cac',
    cyan = '#54eaff';
  // Rear service panel and recessed rocker on the prize-wall side.
  G.box('#151120',74.5,85,-27,2,28,18);
  G.box('#bd363c',76,85,-27,4,13,9,0,0,lit ? .28 : -.28);
  light('#7cff60',77,95,-27,2,2,4);
  G.box(violet, 0, 20, 0, 147, 40, 88);
  G.box('#321a56', -17, FLOOR - 1, 0, 107, 2, 85);
  G.box('#131235', CHUTE, FLOOR - 3, 0, 33, 2, 83);
  G.box('#9755c9', 36, FLOOR + 9, 0, 2, 19, 85);
  light(cyan, 36, FLOOR + 19, 0, 2, 1, 85);
  G.box('#0a0823', 49, 19, 44, 36, 19, 3);
  G.text('PRIZE', lit ? gold : '#514236', 49, 20, 46, 25, 8);
  if (!cutaway)
    for (let i = 0; i < 3; i++)
      for (const d of [-1, 1]) G.box(lit?gold:'#291922', 53 + d * 3, 56 + i * 9, -40, 8, 2, 2, 0, 0, d * 0.5, lit ? 'glow' : 'satin');
  G.text('DROP', lit ? gold : '#514236', 53, FLOOR + 0.1, 0, 26, 10, -pi / 2);
  for (const s of [-1, 1]) {
    G.box('#321244', s * 72, 96, 0, 4, 114, 87);
    for (const side of [-1, 1]) {
      G.box('#cc83d6', s * 72, 96, side * 43, 5, 114, 5);
      light(side > 0 ? neon : cyan, s * 72, 96, side * 46, 2, 114, 1);
    }
    light(neon, 0, 40, s * 44, 148, 3, 2);
    light(cyan, 0, 5, s * 44, 148, 2, 2);
  }
  if (!cutaway) {
    G.box(violet, 0, 163, 0, 150, 23, 90);
    light(neon, 0, 174, 46, 149, 2, 2);
    light(cyan, 0, 151, 46, 149, 2, 2);
    G.text('CLAW & ORDER',lit?white:'#38273d', 0, 163, 46, 117, 15);
    G.text('CLAW & ORDER',lit?pink:'#372344',-20,15,45,78,10);
  }
  {
    G.soft('#351852',-20,30,55,98,8,30);
    G.box('#7350a1',-20,34,55,97,1.2,29);
    light(neon,-20,31,70,96,1.6,1);
    // Raised, tilted display moulded into the control shelf.
    G.local(-18,42,59,0,0,()=>{
      G.soft('#100c23',0,0,0,21,21,6,-.48);
      const digit=Math.ceil(c.seconds),bars=segments(digit);
      for(let i=0;i<7;i++){
        const x=[0,-4.6,4.6][i%3], y=[7,3.5,3.5,0,-3.5,-3.5,-7][i];
        G.box(lit && bars&(1<<i)?(digit<4?'#ff5837':cyan):'#351a37',x,y*.887+1.52,2.93-y*.462,x?1.55:8,x?5.8:1.6,.45,-.48,0,0,lit?'glow':'satin');
      }
    });
    G.part('disk',black,-47,35,56,16,3,16);
    G.part('rod',steel,-47,41,56,3,13,3);
    G.ball('#ff2144',-47,48,56,12,12,12);
    G.part('disk',black,10,35,59,20,3,20);
    G.part('disk',lit?gold:'#514236',10,c.phase==='lower'?36:38,59,16,4,16,0,0,0,lit?'glow':'satin');
  }
  if (!cutaway) {
    G.box(steel, 0, 146, c.z, 138, 3, 4);
    G.box('#563e86', c.x, 146, c.z, 12, 7, 9);
  }
  for (const p of session.heap) {
    if (p.y < FLOOR + 12) G.part('label', white, p.x, FLOOR + 0.14, p.z, 25, 25, 1, -pi / 2, 0, 0, 'shadow');
    prize(G, p);
  }
  if (c.held) prize(G, c.held);
  const { x, y, z, open } = c;
  const head = y + 19;
  if (!cutaway) {
    G.link(v(x, 146, z), v(x, head, z), 2.4, black);
    for (let i = 0; i < 9; i++)
      G.part('rod', i % 2 ? steel : black, x, head + (146 - head) * (i / 9), z, 3.8, 1.3, 3.8);
    G.part('rod', steel, x, head, z, 12, 10, 12, 0, 0, 0, 'paint');
    G.part('rod', '#362251', x, head - 3, z, 13, 2, 13);
    G.ball(lit ? neon : '#401732', x, head + 1, z + 6, 2, 2, 2, 0, 0, 0, lit ? 'glow' : 'satin');
  }
  if (!cutaway || c.phase !== 'aim') {
    for (let i = 0; i < 3; i++) {
      const a = (2 * pi * i) / 3 + 0.28;
      const joint = (r, h) => v(x + cos(a) * r, y + h, z + sin(a) * r);
      const elbow = joint(10 + open * 7, 7),
        tip = joint(8 + open * 7, -4);
      G.link(joint(3, 15), elbow, 3, steel, 'paint', 'block');
      G.link(elbow, tip, 2.5, steel, 'paint', 'block');
      G.link(tip, joint(4 + open * 9, -6), 2, black, 'satin', 'block');
      G.ball(white, elbow.x, elbow.y, elbow.z, 3.5, 3.5, 3.5);
    }
  }
  if (lit && c.phase === 'aim') {
    const h = FLOOR + 31;

    if (!cutaway) G.link(v(x, y - 9, z), v(x, h, z), 0.43, '#ff7282', 'glow');
  }
}
