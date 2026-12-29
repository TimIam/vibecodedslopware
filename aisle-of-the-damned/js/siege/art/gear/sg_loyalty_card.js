// The Founder's Loyalty Card: his own, number one, in a burgundy wallet. Nine visits, nine stars. The tenth place is a heart and has
// glowed ever since. His glove comes round the edge with the stamp, takes aim, trembles, and thinks better of it. On a blow it nearly does.
import { hang, joiner } from './sg_other_business.js';
const D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const HEART = [[0, -13], [12, -1], [13, 7], [8, 12], [3, 11], [0, 7], [-3, 11], [-8, 12], [-13, 7], [-12, -1]], PLACE = [0, -126];
const HOOK = [-.022, .094, -.004], ELBOW = [55, -118, 8];      // where the arm comes round the edge

function card(k) {
  const { mix, tris, quad, loft, rod, spun, brass, spot } = joiner(k, ...HOOK), P = { surface: 'rubber' };
  const gilt = l => mix('#a84c12', '#ffd75c', l), round = (w, y0, y1, r) => [[-w + r, y0], [w - r, y0], [w, y0 + r], [w, y1 - r], [w - r, y1], [-w + r, y1], [-w, y1 - r], [-w, y0 + r]];
  // ---- the wallet: padded, a gold piping round it
  const hide = (x, y, z) => mix(mix('#4c0624', '#c81a48', clamp((y + 160) / 150)), '#ff5a6a', .5 * wave(14, 19, z));
  tris(loft(round(56, -158, -18, 12), [[0, 0, '#3c0420'], [-3, 8, hide], [0, 17, hide], [5, 20, hide]]), P);
  tris(loft(round(56, -158, -18, 12), [[1, 17, gilt(.3)], [3.5, 23, gilt(1)], [7, 19, gilt(.35)]], false), P);
  { const o = round(56, -158, -18, 12).map(([x, y]) => [[-x, y, 0], '#3c0420']); tris([1, 2, 3, 4, 5, 6].flatMap(i => [o[0], o[i], o[i + 1]]), P); }
  // ---- the strap over the belt, and its snap
  const strap = [[-26, 21], [-10, 23], [2, 12], [13, 6], [14, -20], [0, -28]], S = [];
  for (let i = 0; i + 1 < strap.length; i++) { const w = i ? 14 : 10, w2 = 14, c = j => mix('#8a0c34', '#f0405c', [.5, 1, .9, .8, .4, .1][j]), q = (j, u, W) => [[u * W, ...strap[j]], c(j)]; const f = quad(q(i, -1, w), q(i, 1, w), q(i + 1, 1, w2), q(i + 1, -1, w2)); S.push(...f, ...f.map(([p]) => [[p[0], p[1] - 1, p[2] - 1.5], '#5c0626']).reverse()); }
  tris(S, P);
  k.add(spun([[7, 0], [6, 4], [0, 6]], 7), { ...P, at: spot([0, -15, 21.5]), rot: [90, 0, 0], color: brass });
  // ---- the card, slipped a little out of true, one corner thumbed over
  const turn = ([x, y]) => { const a = 3 * D; return [x * Math.cos(a) - (y + 90) * Math.sin(a), x * Math.sin(a) + (y + 90) * Math.cos(a) - 90]; };
  const gold = (x, y) => mix(mix('#ffb21e', '#fff0a0', clamp((y + 150) / 110)), '#ff9a1e', .5 * wave(30, 46, Math.abs(x)));
  const edge = [[-43, -147], [43, -147], [46, -144], [46, -48], [31, -32], [-43, -32], [-46, -35], [-46, -144]].map(turn);
  tris(loft(edge, [[0, 18, '#8a3c10'], [0, 25, '#d8801e'], [2, 27, gold]]), P);
  tris([[46, -48], [31, -32], [30, -49]].map(turn).map(([x, y], i) => [[x, y, i === 2 ? 31 : 27], ['#fffbe8', '#fffbe8', '#e0902c'][i]]), P);
  for (const [x, y, s, q] of [[-46, -147, 1, 1], [46, -147, -1, 1], [-46, -32, 1, -1]]) { const t = [[x - s * 3, y - q * 3], [x + s * 17, y - q * 3], [x - s * 3, y + q * 17]].map(turn); tris((s * q > 0 ? t : t.reverse()).map((p, i) => [[...p, 29], i === 1 ? '#ff4a62' : '#8a0c34']), P); }
  // ---- nine stars, stamped in a hurry over nine years
  const N = [];
  for (let i = 0; i < 9; i++) {
    const c = turn([-27 + (i % 3) * 27, -49 - Math.floor(i / 3) * 22]), a = [8, -14, 20, -9, 4, 16, -20, 12, -5][i] * D, r = 11.5, ink = mix('#c0123e', '#5a0a5e', [0, .5, .15, .7, .3, 0, .4, .1, .8][i]);
    const v = Array.from({ length: 10 }, (_, j) => { const b = a + j * 36 * D, q = j % 2 ? r * .5 : r; return [[c[0] + Math.sin(b) * q, c[1] + Math.cos(b) * q, 28.4], ink]; });
    for (let j = 1; j < 10; j += 2) N.push(v[(j + 2) % 10], v[j + 1 > 9 ? 0 : j + 1], v[j]); N.push(v[5], v[3], v[1], v[7], v[5], v[1], v[9], v[7], v[1]);
  }
  tris(N, P);
  // ---- the tenth
  const at = HEART.map(([x, y]) => [x * 1.25 + PLACE[0], y * 1.05 + PLACE[1]]);
  tris(loft(at, [[-2.5, 26, '#b8601a'], [-1.5, 31, '#fff0a4'], [1.5, 28.5, '#a84c12']], false), P);
  tris(loft(at, [[1, 28.6, '#ff2a9a'], [5, 30.5, '#ff9ade']]), { glow: .9 });
  // ---- the arm: a striped sleeve, a gold link, his white glove, and the stamp it holds
  // Made as it is when it all but lands. In its own space the stamp stands on y 0, handle up, the sleeve leaving to +X
  const T = k.THREE, M = { ...P, part: 'motion' }, U = .0009, [ex, ey, ez] = ELBOW, up = new T.Vector3(.5, -.2, .84).normalize(), side = new T.Vector3(1, -.1, -.5), front = side.clone().cross(up).normalize(); side.copy(up).cross(front);
  const stand = new T.Matrix4().makeBasis(side, up, front).setPosition(PLACE[0] + 3, PLACE[1] - 1, 37), out = p => { const v = new T.Vector3(...p).applyMatrix4(stand); return [v.x, v.y, v.z]; };
  const put = (geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) => {
    const g = geo.toNonIndexed().applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(q => q * D))), new T.Vector3(...scale))), p = g.attributes.position, n = g.attributes.normal, c = []; for (let i = 0; i < p.count; i++) c.push(color(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)));
    let i = 0; k.add(g.applyMatrix4(stand).scale(U, U, U).translate(...HOOK), { ...M, color: () => c[i++] });
  };
  put(k.turn([[0, 0], [15, 0], [15, 5], [17, 6], [16, 12], [6, 16], [5, 34], [7, 50], [11, 58], [8, 66], [0, 68]], 9), (x, y, z, nx, ny) => y < 5.5 ? '#ff4aae' : y < 13 ? mix('#a84c12', '#ffe07a', .6 + .5 * ny) : mix('#7a2c12', '#d8743a', .5 + .5 * ny));
  const glove = (x, y, z, nx, ny, nz) => mix('#b49ac8', '#ffffff', .62 + .3 * ny + .35 * nz);
  put(k.ball(18, 8, 6), glove, { at: [8, 32, -2], scale: [1, .95, .9] });
  for (let i = 0; i < 4; i++) put(k.ball(6.6, 6, 4), glove, { at: [-5 + i * .8, 44 - i * 8, 10], scale: [1.75, .68, 1.25], rot: [0, 24, 0] });
  put(k.ball(6, 6, 4), glove, { at: [-7, 44, -7], scale: [1.9, .9, 1.1], rot: [0, -30, 30] });
  const wrist = out([17, 32, -4]), cuff = out([31, 31, -5]), sleeve = rod([[ex - 6, ey - 2, ez], [ex + 9, ey - 3, ez + 5], [ex + 15, ey - 6, ez + 24], cuff], u => 15 - 1.5 * u, 6, 7); let i = 0;
  k.add(sleeve, { ...M, color: (x, y, z, nx, ny) => { const s = Math.floor(i++ / 42) % 2; return mix(s ? '#c89a90' : '#7c0a30', s ? '#fff6e4' : '#ee2c58', .6 + .5 * ny); } });      // a stripe to each length
  k.add(rod([wrist, cuff], u => 12.5 + 5 * Math.sin(u * Math.PI), 2, 8), { ...M, color: brass });
}

export default {
  id: 'sg_loyalty_card', name: "The Loyalty Card", base: 'trinket', slot: 'trinket', cls: 'greeter',
  note: 'Nine stamps. The tenth visit is free. This is always the ninth.',
  sky: 'orchid',
  icon({ path, face, line, oval, repeat, star, group, ink }) {
    const five = (r, q) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, l = i % 2 ? q : r; return (Math.sin(a) * l).toFixed(1) + ' ' + (-Math.cos(a) * l).toFixed(1); }).join('L') + 'Z', S = five(6.6, 3.1), at = (x, y, a, d) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', d);
    const RED = '#c2174a', heart = 'M0 11Q-13 2 -12 -5Q-10 -12 -4 -10.5Q-1 -9.500 0 -6Q1 -9.500 4 -10.5Q10 -12 12 -5Q13 2 0 11Z';
    return group('translate(5 5) scale(.92) rotate(-5 50 50)',
      // the strap, the wallet, the card
      path('M29 13V5Q30 1 35 1H45Q50 1 51 5V13Z', '#e0305c', 2.6) + path('M13 9H67Q75 9 75 17V84Q75 92 67 92H13Q5 92 5 84V17Q5 9 13 9Z', RED, 3) + face('M8 80V84Q8 89 13 89H67Q72 89 72 84V80Q70 85 64 85H16Q10 85 8 80Z', '#6e0a34') + face('M9 20Q9 13 16 12.500H64Q68 12.500 70 15Q40 14.500 12 17Z', '#ff7a90') +
      path('M14 17H57L67 27V84H14Z', 'gold', 2.6) + path('M57 17V27H67Z', '#fffbe8', 2.2) + path('M11 74 24 87H11Z', '#8a0c38', 2.2) + path('M35 6H45V16Q40 20 35 16Z', '#e0305c', 2.2) + oval(40, 12.500, 2.6, 2.6, '#ffe88e', 1.6) +
      // nine
      repeat(9, i => at(25 + (i % 3) * 14, 27 + Math.floor(i / 3) * 12.500, [8, -12, 16, -9, 4, 14, -16, 10, -5][i], face(S, i % 4 === 1 || i === 8 ? '#6a1468' : '#b8103c'))) +
      // and the tenth
      at(33, 71.500, 0, group('scale(.98)', path(heart, '#ff3aa6', 2.6, '#7a2c08') + face('M-8.500 -3Q-9 -8 -4.500 -7.500Q-2 -6 -2.500 -3Q-5 -5 -8.500 -3Z', '#ffd0ee')))) +
      // his arm, the glove, the stamp
      path('M103 62 107 92Q96 97 84 90Q78 82 81 73Q90 64 103 62Z', '#e0305c', 3) + face('M89 68.500 96 65.500 99 92.500 91 91.500Q87 80 89 68.500Z', '#fff2dc') +
      group('translate(75 68) rotate(80) scale(.86)', path('M-6 -9Q-10 -21 0 -22Q10 -21 6 -9L5 9H-5Z', '#b8501f', 2.8) + face('M-4 -12Q-6 -19 0 -19.500Q-2 -12 -2 6H-3Z', '#f59a58') + path('M-13 19Q-13 9 -4 8H4Q13 9 13 19Z', 'gold', 2.6) + path('M-13.500 19H13.500V25H-13.500Z', '#ff3aa6', 2.4)) +
      group('translate(9 -5.500)', path('M81 67Q88 74 84 84Q79 90 71 86Q63 88 62 82Q56 81 58 76Q53 74 56 69.500Q53 65 58 62.500Q66 58 73 61Q78 62 81 67Z', '#fffaf4', 2.8) + line('M58 76Q64 74 69 77M56 69.500Q63 67 69 70M62 82Q66 80.500 70 82.500', '#a58abf', 2.2) + face('M82.500 74Q84 83 77.500 85.500Q73 87 71 84Q79 82 82.500 74Z', '#cdb8dc')) +
      star(88, 16, .85) + star(84, 44, .5);
  },
  wear: [{ on: 'hips', at: [.13, -.045, .215], build(k) { card(k); return { pivot: ELBOW.map((v, i) => v * .0009 + HOOK[i]), animate({ t, hit, pivot }) {
    hang(pivot);
    const u = (t / 6) % 1, aim = wave(.3, .52, u) * wave(.78, .72, u), near = Math.max(aim * .93, hit), nerves = aim * wave(.5, .6, u) * (1 - hit);      // comes round, all but lands, loses its nerve
    pivot.rotation.set(0, (50 * (1 - near) + 2 * Math.sin(t * 2) * (1 - near)) * D + nerves * .035 * Math.sin(t * 46), 0);
  } }; } }],
};
