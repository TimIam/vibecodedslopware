// The Sign Reader's pendant: one heart, two star signs, and the break fits neither of them. The Sun (all mane) and the Crab (all claw)
// glare across the gap; now and then one turns its back, and in a fight both do. They hang on a constellation, which is not taking sides.
import { lie, useThree } from './sg_past_pearls.js';
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const Y = .125, Z = .262;      // the middle of the heart

// ---- a half, drawn for the hero's left side: the break runs up x = 0. m: 1 the hero's left, -1 his right
const HALF = [[.012, .05], [.032, .08], [.064, .091], [.1, .076], [.116, .038], [.107, -.006], [.075, -.054], [.008, -.114]];
function half(k, m, teeth, paint) {
  const pts = [...HALF, ...teeth].map(([x, y]) => [m * x, y]); if (m < 0) pts.reverse();
  k.add(k.plate(pts, .044, .012), { part: 'motion', at: [0, Y, Z], color: paint });
}
// one eye by the break, under a brow that means it, and a mouth to match
function glare(k, m, brow) {
  const M = { part: 'motion' }, [x, y] = [m * .053, Y + .02], cap = (r, w, h, d) => new k.THREE.SphereGeometry(r, 9, 2, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(w, h, d);
  k.add(cap(.028, 1, 1, .5), { ...M, at: [x, y, Z + .02], color: '#fffdf2' });
  k.add(cap(.0135, 1, 1.2, .5), { ...M, at: [x - m * .011, y - .005, Z + .0305], color: '#1a0b22' });
  k.add(new k.THREE.CircleGeometry(.0052, 4), { ...M, at: [x - m * .011 + .004, y + .003, Z + .0378], color: '#ffffff' });
  k.add(k.box(.066, .02, .02, .005), { ...M, at: [x + m * .002, y + .022, Z + .032], rot: [0, 0, m * 22], color: brow });
  k.add(k.box(.034, .012, .01, .002), { ...M, at: [m * .046, Y - .03, Z + .022], rot: [0, 0, m * -20], color: '#2a0a26' });
}
function sun(k) {
  const { mix } = k, C = [.06, .022];
  half(k, 1, [[.03, -.052], [.002, -.02], [.032, .016]], (x, y, z, nx, ny) => mix('#b8143a', '#ff6238', .5 + (y - Y) * 5 + .35 * ny));
  [[76, .068], [44, .068], [12, .058], [-20, .055], [-50, .052]].forEach(([a, r], i) => { const t = a * Math.PI / 180, l = i % 2 ? .036 : .046;
    k.add(k.rod(.026, l, 4, .001).rotateY(Math.PI / 4).scale(1, 1, .7), { part: 'motion', at: [C[0] + Math.cos(t) * (r - .01 + l / 2), Y + C[1] + Math.sin(t) * (r - .01 + l / 2), Z - .002], rot: [0, 0, a - 90], color: (x, y) => mix('#ffa81e', '#fff27a', wave(.055, .085, Math.hypot(x - C[0], y - Y - C[1]))) }); });
  glare(k, 1, '#7a1220');
}
function crab(k) {
  const { mix } = k, m = -1, M = { part: 'motion' };
  half(k, m, [[.002, -.066], [.032, -.034], [.002, .004], [.026, .03]], (x, y, z, nx, ny) => mix('#1b43b4', '#46e4ee', .5 + (y - Y) * 4.5 + .3 * ny));
  const SHELL = (x, y) => mix('#1f5ac8', '#7df6ee', wave(Y - .07, Y + .1, y));
  for (const [y0, x1, y1, x2, y2] of [[.002, .138, .014, .152, -.03], [-.036, .114, -.034, .12, -.076]]) k.add(k.tube([[m * .08, Y + y0, Z - .004], [m * x1, Y + y1, Z], [m * x2, Y + y2, Z + .004]], u => .0165 * (1 - .6 * u), 3, 4), { ...M, color: SHELL });
  k.add(k.rod(.017, .04, 4), { ...M, at: [m * .114, Y + .078, Z], rot: [0, 0, 50], color: SHELL });
  k.add(k.plate([[0, -.042], [.038, -.026], [.05, .014], [.032, .058], [.022, .016], [.004, .008], [-.006, .06], [-.036, .034], [-.04, -.016]].map(([x, y]) => [-x, y]).reverse(), .04, .011), { ...M, at: [m * .146, Y + .112, Z + .004], rot: [0, 0, 24], scale: .92, color: (x, y) => mix('#2f86e0', '#a4fff2', wave(Y + .07, Y + .15, y)) });
  glare(k, m, '#16206c');
}

// ---- the constellation: stars on a midnight cord
const STARS = [[.056, .212, .222, 1.15], [.108, .24, .172, .85], [.144, .266, .09, 1.05]];
function chain(k) {
  const { mix } = k; useThree(k.THREE);
  const all = [...STARS.map(([x, y, z]) => [x, y, z]), [.128, .294, .0], [.08, .302, -.09], [0, .3, -.13]], cord = [...all, ...all.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])];
  k.add(k.tube(cord, .0125, 20, 4), { color: (x, y, z, nx, ny) => mix('#1b1656', '#7a6cf0', .4 + .6 * ny) });
  const pts = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 2 * Math.PI, r = i % 2 ? .4 : 1; return [Math.sin(a) * r, Math.cos(a) * r]; });
  for (const s of [1, -1]) for (const [x, y, z, big] of STARS) {
    const p = []; for (let i = 0; i < 8; i++) { const a = pts[i], b = pts[(i + 1) % 8]; p.push(0, 0, .4, ...b, 0, ...a, 0); }
    const g = new k.THREE.BufferGeometry(); g.setAttribute('position', new k.THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    k.add(g, { glow: .5, at: [s * x, y, z + .012], rot: [-14, s * Math.atan2(x, z + .05) * 57 * .8, s * 10], scale: .036 * big, color: (X, Y0, Z0) => mix('#ffb52e', '#fff6c0', wave(.03, .0, Math.hypot(X - s * x, Y0 - y))) });
  }
}

const turned = (m, look) => ({ t, power, pivot, home }) => {
  lie(pivot, { pendant: true });
  const off = Math.max(look(t), power), shake = (1 - off) * Math.max(0, Math.sin(t * 1.3 + m)) ** 10 * .06 * Math.sin(t * 30);      // seethes, then turns its back
  pivot.rotation.set(0, m * .68 * off + shake, m * .2 * off); pivot.position.z = home[2] + .02 * off;
};
const spell = (t, at, long) => { const p = ((t + 18 - at) % 9 + 9) % 9; return wave(0, .5, p) * wave(long + .6, long, p); };

export default {
  id: 'sg_poor_match', name: "Pendant of Poor Compatibility", base: 'neck', slot: 'neck', cls: 'auditor',
  note: 'The stars foresaw this. They sold it as a set anyway.',
  sky: 'ocean',
  icon({ path, face, line, oval, repeat, star, group, ink }) {
    const eye = (x, y, m) => oval(x, y, 8.4, 8.4, '#fffdf2', 2.4) + oval(x + m * 3.6, y + 1.4, 3.6, 4.4, ink, 0) + oval(x + m * 4.6, y - .4, 1.2, 1.4, '#ffffff', 0);
    const brow = (x, y, m, c) => group('translate(' + x + ' ' + y + ') rotate(' + m * 24 + ')', path('M-11 -3.4Q0 -5.4 11 -3.4V3.4H-11Z', c, 2.2));
    const spark = (x, y, k) => group('translate(' + x + ' ' + y + ') scale(' + k + ')', path('M0 -11Q1.6 -1.6 11 0Q1.6 1.6 0 11Q-1.6 1.6 -11 0Q-1.6 -1.6 0 -11Z', '#ffe36a', 2.2));
    const ray = (a, l) => group('translate(71 46) rotate(' + a + ')', path('M-8 -20L0 ' + -l + 'L8 -20Z', '#ffd23e', 2.4));
    return group('translate(3.5 3) scale(.93)', line('M8 9Q24 23 37 25M92 9Q76 23 64 25', ink, 8) + line('M8 9Q24 23 37 25M92 9Q76 23 64 25', '#7d6cf5', 4) +
      // the sun
      ray(-6, 33) + ray(34, 30) + ray(72, 32) + ray(108, 28) + ray(142, 32) +
      path('M55 34Q60 20 73 21Q90 24 89 44Q87 63 57 92L65 77L53 65L65 53Z', '#f5483a', 2.8) + face('M59 34Q63 24 73 24.4Q83 26 85.6 36Q72 28 62 42Z', '#ff9268') + face('M86.6 47Q84 63 62 85L67.4 76Q80 65 86.6 47Z', '#a81440') + eye(72, 47, -1) + brow(72, 37.5, -1, '#6e0c26') + line('M66 65Q71 60.5 77 62.5', '#5a0c18', 3.2) +
      // the crab
      line('M14 50Q4 51 3.5 62M19 63Q9 66 9.5 77M28 75Q20 79 21 87', ink, 8) + line('M14 50Q4 51 3.5 62M19 63Q9 66 9.5 77M28 75Q20 79 21 87', '#3aa8ea', 4) + line('M20 31L15 24', ink, 10) + line('M20 31L15 24', '#3aa8ea', 5.4) +
      path('M12 28Q2 24 4 13Q7 5 15 4L13.5 14L21 7Q28 14 24 22Q20 29 12 28Z', '#74eef0', 2.6) + face('M12 25.6Q5 22 6.4 14Q9 21 21.6 21Q18 26 12 25.6Z', '#2b8fdc') +
      path('M45 33Q39 19 27 21Q11 24 12 44Q14 62 44 91L36 75L48 60L35 47L47 38Z', '#2fb2ee', 2.8) + face('M41 34Q37 24 27 24.4Q17 26 14.8 36Q28 28 38 40Z', '#84f6f4') + face('M14.6 47Q17 63 38 84L33.4 74Q20 63 14.6 47Z', '#1d4cc0') + eye(27, 46, 1) + brow(27, 36.5, 1, '#1a2a86') + line('M33 63.5Q28 59 22 61', '#0c1450', 3.2) +
      spark(38, 24, .82) + spark(63, 23, .82) + spark(80, 14, .62) + spark(50, 80, .4)) + star(88, 82, .7);
  },
  wear: [
    { on: 'chest', build(k) { chain(k); return { animate({ pivot }) { lie(pivot); } }; } },
    { on: 'chest', build(k) { useThree(k.THREE); sun(k); return { pivot: [.056, Y + .08, Z], animate: turned(1, t => spell(t, 2, 2.6)) }; } },
    { on: 'chest', build(k) { crab(k); return { pivot: [-.056, Y + .08, Z], animate: turned(-1, t => spell(t, 3.4, 2.6)) }; } },
  ],
};
