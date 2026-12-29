// The other half of the Eclipse's umbrella (sg_eclipse_handle): two night gloves whose cuffs are the canopy, half open round the
// forearm, the corona burning in the scallops of its hem. The gold ribs run on past the wrist and come out at the knuckles as claws.
// On the back of each hand a small eclipse is under way: the moon slides off the sun and back, and on a blow it covers it entirely.
// Hand: the haft runs along Z through FIST; the back of the hand is +X, the knuckles are the lower outer edge, the thumb is at +Z.
const TAU = Math.PI * 2, D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const PAINT = { surface: null }, GLOW = { glow: .85 }, G = 6;

function tailor(k) {
  const T = k.THREE, { mix } = k;
  const sew = (P, C, ix, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); let n = 0; k.add(g, { ...o, color: () => C[ix[n++]] }); };
  // f(u, v) over a grid, u across, v down: out is du x dv; inside: seen from the other side
  const grid = (f, nu, nv, paint, o, { inside = false, closed = false } = {}) => {
    const P = [], C = [], ix = [], W = closed ? nu : nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) { P.push(f(i / nu, j / nv)); C.push(paint(i / nu, j / nv)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const i1 = (i + 1) % W, a = j * W + i, b = j * W + i1, c = a + W, d = b + W; for (const t of [[a, b, c], [b, d, c]]) ix.push(...(inside ? [t[0], t[2], t[1]] : t)); }
    sew(P, C, ix, o);
  };
  // loose triangles, each seen from both sides
  const sheet = () => { const P = [], C = []; return { tri(a, b, c, ca, cb, cc) { P.push(a, b, c, a, c, b); C.push(ca, cb, cc, ca, cc, cb); }, done(o) { sew(P, C.map(c => new T.Color(c)), P.map((_, i) => i), o); } }; };
  const lit = (nx, ny, nz) => .5 + ny * .3 + nz * .22 + nx * .18;
  const gold = (x, y, z, ...n) => mix(mix('#a2480e', '#ffc83c', wave(.1, .6, lit(...n))), '#fff8d0', .85 * wave(.66, .95, lit(...n)));
  const fire = e => mix(mix(mix('#ffe68a', '#ffa010', wave(0, .24, e)), '#ff4e0c', wave(.2, .55, e)), '#f0107a', wave(.5, .9, e));
  return { sew, grid, sheet, gold, fire };
}

// ---- the cuff: g the gore, s -1..1 across it, v 0 at the hem .. 1 at the wrist
const A0 = 30 * D, hemY = a => -.066 - .042 * Math.max(0, Math.sin(a)) + .012 * Math.max(0, -Math.sin(a));
const room = a => 1 - .5 * Math.max(0, -Math.cos(a)) - .3 * Math.max(0, Math.sin(a));      // less of everything towards the ribs and in the crook of the elbow
function canopy(g, s, v, off = 0) {
  const a = A0 + (g + s / 2 + .5) / G * TAU, b = 1 - s * s, t = 1 - v, top = hemY(a) - .04 * b, y = top + (-.252 - top) * v;
  const r = .099 + (.03 + .04 * room(a)) * Math.sin(t * 1.45) ** .85 - .012 * b * t + off;
  return [r * Math.cos(a), y, r * Math.sin(a)];
}
function cuff(k) {
  const { grid, sheet, gold, fire } = tailor(k), { mix } = k;
  for (let g = 0; g < G; g++) {
    const [lo, hi] = g % 2 ? ['#260c66', '#7c34e8'] : ['#080314', '#2c1270'];
    grid((u, v) => canopy(g, u * 2 - 1, v), 4, 2, (u, v) => mix(mix(lo, hi, .25 + .75 * (1 - (u * 2 - 1) ** 2) * (1 - .5 * v)), '#ff5a3a', v ? 0 : .3), PAINT);
    grid((u, v) => canopy(g, u * 2 - 1, v * .8, -.008), 2, 1, (u, v) => v ? '#1a0840' : '#e8501c', GLOW, { inside: true });
    k.add(k.tube([1, .66, .3, 0].map(v => canopy(g, -1, v, .004)), u => .0085 + .004 * u, 3, 3), { ...PAINT, color: gold });
  }
  k.add(k.turn([[.092, -.268], [.118, -.247], [.096, -.222]], 8), { ...PAINT, color: gold });
  // the corona: pale crescents in the scallops, and tongues off them, long on the outside of the arm
  const S = sheet(), N = G * 4, inn = [], out = [];
  const edge = (a, h, e = 0) => { const r = .172 - .036 * (1 - room(a)) / .5 + h, y = hemY(a) + .004 + e; return [r * Math.cos(a), y, r * Math.sin(a)]; };
  for (let i = 0; i < N; i++) { inn.push(canopy(Math.floor(i / 4), (i % 4) / 2 - 1, .03, -.002)); out.push(edge(A0 + i / N * TAU, 0)); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; S.tri(inn[i], out[i], out[j], fire(0), fire(.2), fire(.2)); S.tri(inn[i], out[j], inn[j], fire(0), fire(.2), fire(0)); }
  const M = 12; for (let i = 0; i < M; i++) {
    const a = (i + .5) / M * TAU, w = TAU / M * .56, l = (.03 + .06 * room(a)) * [1, .62][i % 2] * (room(a) < .8 ? .7 : 1), p0 = edge(a - w, -.006), p1 = edge(a + w, -.006), tip = edge(a + w * 1.5, l, l * .55), mid = edge(a + w * .35, l * .4, l * .3 + .008);
    S.tri(p0, mid, p1, fire(.15), fire(.4), fire(.15)); S.tri(p0, tip, mid, fire(.15), fire(1), fire(.4)); S.tri(mid, tip, p1, fire(.4), fire(1), fire(.15));
  }
  S.done(GLOW);
  // the night on the cloth: one star to a dark gore
  const P = [], C = [], star = (g, s, v, h) => { const at = (x, y) => canopy(g, s + x * 5.5, v - y * 5, .006), n = P.length, w = h * .24; for (const [x, y] of [[0, h], [w, 0], [0, -h], [-w, 0], [h * .75, 0], [0, w], [-h * .75, 0], [0, -w]]) { P.push(at(x, y)); C.push(new k.THREE.Color('#fff6d8')); } return [n, n + 2, n + 3, n, n + 1, n + 2, n + 4, n + 6, n + 5, n + 4, n + 7, n + 6]; };
  tailor(k).sew(P, C, [[0, .1, .5, .04], [2, -.1, .62, .034], [4, .1, .5, .04]].flatMap(a => star(...a)), GLOW);
}

// ---- the hand
const FIST = [0, -.058], SUN = [.112, -.046, 0], DISC = .07;
function hand(k) {
  const { sew, grid, sheet, gold, fire } = tailor(k), { mix } = k;
  const f = (u, v) => { const a = -u * TAU, q = v * 2 - 1, r = .5 + .5 * Math.max(0, 1 - Math.abs(q) ** 5) ** .5, fin = (Math.round(v * 8) % 2 ? 1 : 0) * wave(.02, .12, u) * (1 - wave(.6, .75, u)); return [FIST[0] + (.099 + .008 * fin) * r * Math.cos(a), FIST[1] + (.107 + .006 * fin) * r * Math.sin(a), -.08 * q]; };
  grid(f, 8, 8, (u, v) => { const fin = Math.round(v * 8) % 2; return mix(mix('#160a3a', '#6a2cd0', fin ? .85 : .1), '#b45cff', fin && u < .3 ? .35 : 0); }, PAINT, { closed: true });
  for (const v of [0, 1]) { const n = 8, ix = []; for (let i = 0; i < n; i++) ix.push(...(v ? [n, i, (i + 1) % n] : [n, (i + 1) % n, i])); sew([...Array.from({ length: n }, (_, i) => f(i / n, v)), [FIST[0], FIST[1], .08 - .16 * v]], Array(n + 1).fill(new k.THREE.Color('#12072a')), ix, PAINT); }
  k.add(k.tube([[.045, .004, .03], [.024, .014, .082], [-.03, .006, .1], [-.076, -.026, .082]], u => .034 * Math.max(0, 1 - Math.max(0, (u - .6) / .4) ** 2.4) ** .5 + .002, 4, 5), { ...PAINT, color: (x, y, z, nx, ny, nz) => mix('#1c0c4a', '#8a44ee', .5 + ny * .4 + nz * .2) });
  // the claws
  for (let i = 0; i < 4; i++) { const z = (i - 1.5) * .043, e = 1 + .22 * (i === 1 || i === 2 ? 1 : 0);
    k.add(k.tube([[.098, -.035, z * .8], [.1, -.092, z], [.093, -.145, z * 1.08], [.066, -.172 - .03 * e, z * 1.16], [.022, -.18 - .045 * e, z * 1.2]], u => .0185 * (1 - u ** 2.2) + .001, 4, 3), { ...PAINT, color: gold }); }
  // the setting, and the sun in it
  k.add(k.turn([[DISC + .004, -.03], [DISC + .014, .004]], 8), { ...PAINT, at: SUN, rot: [0, 0, -90], color: gold });
  const S = sheet(), at = (a, r, x = 0) => [SUN[0] + x, SUN[1] + r * Math.cos(a), SUN[2] + r * Math.sin(a)], n = 10;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, l = [.036, .02][i % 2]; S.tri(at(a, DISC - .004, .013), at(b + .28, DISC + l, .003), at(b, DISC - .004, .013), fire(.3), fire(1), fire(.3)); }
  S.done(GLOW);
  sew([at(0, 0, .014), ...Array.from({ length: n }, (_, i) => at(i / n * TAU, DISC, .013))], ['#fff0b0', ...Array(n).fill('#ffae1e')].map(c => new k.THREE.Color(c)), Array.from({ length: n }, (_, i) => [0, 1 + i, 1 + (i + 1) % n]).flat(), GLOW);
}
function moon(k) {
  const { sew } = tailor(k), n = 10, P = [[SUN[0] + .034, SUN[1], 0]], C = [new k.THREE.Color('#0b041c')], ix = [];
  for (const [r, x, c] of [[.032, .031, '#12062e'], [DISC - .017, .013, '#7440d8']]) for (let i = 0; i < n; i++) { const a = i / n * TAU; P.push([SUN[0] + x, SUN[1] + r * Math.cos(a), r * Math.sin(a)]); C.push(new k.THREE.Color(c)); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(0, 1 + i, 1 + j, 1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); }
  sew(P, C, ix, { part: 'motion' });
}

export default {
  id: 'sg_dark_gloves', name: "Gloves of Total Darkness", base: 'leather_hands', slot: 'hands', cls: 'shoplifter',
  note: 'They match the umbrella. Nobody has seen them do it.',
  sky: 'ocean',
  icon: K => {
    const { path, line, face, oval, group, repeat } = K, ink = K.ink || '#140c1f', D = Math.PI / 180;
    const F = [[34, 40, 28, 22, -15], [45, 36, 42, 14, -5], [57, 36, 59, 14, 5], [68, 40, 74, 22, 15]], thumb = [34, 60, 15, 48, -48];
    const finger = ([x, y, a, b, r]) => line('M' + x + ' ' + y + ' L' + a + ' ' + b, ink, 17.5) + line('M' + x + ' ' + y + ' L' + a + ' ' + b, '#5a22c0', 12.5) + line('M' + (x - 2.6) + ' ' + y + ' L' + (a - 2.6) + ' ' + b, '#a864ff', 3);
    const claw = ([, , a, b, r]) => group('translate(' + a + ' ' + b + ') rotate(' + r + ')', path('M-7.4 2 Q-8 -8 3 -18 Q8.5 -7 7.4 2 Q0 -3 -7.4 2Z', '#ffc23a', 2.4) + face('M1 -1.5 Q3 -9 3 -14 Q7.2 -6 6.2 0Z', '#d9731a'));
    const pt = (a, r, x, y) => (x + Math.sin(a * D) * r).toFixed(1) + ' ' + (y - Math.cos(a * D) * r).toFixed(1);
    const sun = (x, y, r, len) => 'M' + pt(0, r, x, y) + repeat(10, i => { const a = i * 36, l = len * [1, .62][i % 2]; return 'Q' + pt(a + 8, r + l * .5, x, y) + ' ' + pt(a + 34, r + l, x, y) + ' Q' + pt(a + 28, r + l * .4, x, y) + ' ' + pt(a + 36, r, x, y); }) + 'Z';
    const flames = 'M22 82 L8 84 18 90 6 99 22 97 20 109 33 100 38 113 46 101 54 114 60 101 71 111 74 99 89 104 83 92 95 88 80 82Z';
    const glove = top => path(flames, '#f0107a', 2.8) + face('M24 82 L15 86 23 90 17 97 28 95 28 104 37 98 41 107 48 99 54 107 60 98 68 104 71 96 82 98 77 90 86 87 78 82Z', '#ff7a14') +
      face('M24 80 L78 80 80 88 Q70 99 60 92 Q51 101 42 92 Q32 99 21 88Z', '#ffe27a') +
      path('M36 66 Q24 72 20 88 Q29 82 38 92 Q50 84 63 92 Q72 82 82 88 Q78 72 66 66Z', '#0f0626', 2.8) + face('M44 66 Q38 76 38 91 Q50 84 63 91 Q63 76 58 66Z', '#6a2cdc') + line('M43 67 Q38 77 38 91 M59 67 Q64 77 63 91 M36 67 Q24 74 20.5 87 M66 67 Q78 74 81.5 87', '#ffc040', 2.6) +
      finger(thumb) + F.map(finger).join('') + path('M26 42 Q28 33 36 34 Q51 28 66 34 Q74 33 76 42 L70 66 Q51 72 33 66Z', '#4a1cb0', 2.8) + face('M66 35 Q74 34 75 42 L69 65 L59 67 Q70 52 66 35Z', '#260a66') + line('M29.5 43 Q30 37 36 37 Q42 34.5 47 34', '#a864ff', 2.6) + claw(thumb) + F.map(claw).join('') +
      (top ? path(sun(51, 47, 13, 10.5), '#ff7a14', 2.4) + oval(51, 47, 13, 13, '#ffd84a', 0) + oval(51, 47, 10.6, 10.6, '#0d0420', 0) + face('M60 28 Q62 36.5 70 38 Q62 39.5 60 48 Q58 39.5 50 38 Q58 36.5 60 28Z', '#ffffff') : line('M39 52 Q50 46 62 50 M41 59 Q50 60 58 55', '#1c0850', 2.6)) +
      path('M33 62 Q51 69 69 62 L69 69 Q51 76 33 69Z', 'gold', 2.4);
    return group('translate(102 7) scale(-.66 .66) rotate(-22 50 50)', glove(false)) + group('translate(1 7) scale(.82) rotate(-6 50 50)', glove(true));
  },
  wear: [
    { on: 'forearm_L', build(k) { cuff(k); return {}; } },
    { on: 'hand_L', build(k) { hand(k); moon(k); return { pivot: SUN, animate({ t, power, pivot, home }) {
      const off = .024 * (.5 + .5 * Math.sin(t * .8)) * (1 - power);
      pivot.position.set(home[0] + .004 * power, home[1] + off * .7, home[2] + off);
    } }; } },
  ],
};
