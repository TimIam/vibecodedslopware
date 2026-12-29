// The Bulk Bin of Bones sold itself by weight. Each shin is one great brass shop weight, its knob the kneecap, splinted with a thigh
// bone somebody returned; each thigh is a market scale's teal housing held on by ribs. The needle weighs every step and slams over on a blow.
// Angles go round the leg: 0 in front, 90 on the outside, 180 behind; the inner side stays open, the other leg is there.
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const polar = (a, r, y) => [Math.sin(a * D) * r, y, Math.cos(a * D) * r];

function smith(k) {
  const T = k.THREE, mix = k.mix;
  // a sheet from f(i, j) -> [x, y, z]; smooth all over, so an edge that should be hard is two sheets
  const sheet = (ni, nj, f, flip) => {
    const p = [], ix = [];
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) p.push(...f(i, j));
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = i * (nj + 1) + j, b = a + nj + 1; ix.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  // old brass: gold where it is rubbed, burnt orange where it turns away, verdigris down in the grooves (deep 0..1)
  const brass = (deep, bright) => mix(mix(mix('#ffab1f', '#8c3512', deep), '#2f8f7c', wave(.72, 1, deep) * .55), '#fff0a8', bright);
  const ivory = (dirt, edge = 0) => mix(mix('#f6e8c4', '#a4683f', dirt), '#fffbe8', edge);
  return { T, mix, sheet, brass, ivory };
}

// ---- the shin: a shop weight
function shin(k) {
  const { T, sheet, brass, ivory } = smith(k), N = 11, A0 = -54, A1 = 227, ang = i => A0 + (A1 - A0) * i / N;
  const R = a => .153 + .012 * wave(80, 180, a), LIP = a => .032 * wave(160, 60, a) - .01;
  // behind, the lip is lower and the foot is cut away: at a run the heel comes right up to the thigh
  const Y = (a, y) => y + LIP(a) * wave(-.13, -.02, y) + .055 * wave(100, 170, a) * wave(-.14, -.225, y), IN = (a, y) => wave(90, 170, a) * (y > -.03 ? .021 : y > -.05 ? .007 : y < -.23 ? -.009 : 0);
  // the outline from the foot up, [how far out, y, how deep in the shade, how rubbed]; each run starts a new hard edge
  const outline = [
    [[-.014, -.268, .95, 0], [.013, -.27, .6, 0], [.021, -.25, .05, .75], [.012, -.232, .25, .3]],
    [[.012, -.232, .9, 0], [-.004, -.222, 1, 0]],
    [[-.004, -.222, .7, 0], [.001, -.14, .1, .05], [.002, -.078, 0, .4], [-.008, -.044, 0, .95], [-.032, -.014, .5, .1]],
  ];
  for (const run of outline) k.add(sheet(N, run.length - 1, (i, r) => polar(ang(i), R(ang(i)) + run[r][0] + IN(ang(i), run[r][1]), Y(ang(i), run[r][1]))), { surface: 'brass', color: (x, y, z) => {
    const a = (Math.atan2(x, z) / D + 420) % 360 - 60; let q = run[0]; for (const p of run) if (Math.abs(Y(a, p[1]) - y) < Math.abs(Y(a, q[1]) - y)) q = p;
    const side = wave(20, 150, Math.abs(Math.atan2(x, z) / D)); return brass(Math.min(1, q[2] + side * .25), q[3] * (1 - side * .5));
  } });
  k.add(sheet(6, 1, (i, r) => { const a = A0 + (A1 - A0) * i / 6; return polar(a, R(a) - .015, r ? -.05 : Y(a, -.265)); }, true), { surface: 'brass', color: '#2a1420' });      // inside
  for (const [a, f] of [[A0, 0], [A1, 1]]) k.add(sheet(1, 1, (i, r) => polar(a, R(a) + (i ? .001 : -.015), r ? -.05 : Y(a, -.265)), !f), { surface: 'brass', color: '#8a3c18' });

  // the knob is the kneecap: a neck in the shade and a fat button, leaning up a little
  const lean = [70, 0, 0], seat = [0, -.05, .134];
  k.add(k.turn([[.066, -.004], [.046, .012], [.079, .030], [.079, .050], [.053, .068], [0, .075]], 11), { surface: 'brass', at: seat, rot: lean, color: (x, y, z, nx, ny, nz) => {
    const o = (y - seat[1]) * Math.cos(70 * D) + (z - seat[2]) * Math.sin(70 * D); return brass(Math.max(wave(.034, .012, o), wave(-.1, -1, ny) * .45), wave(.04, .06, o) * (.25 + .6 * wave(-.1, .75, ny))); } });
  k.add(new T.CircleGeometry(.079, 7).rotateX(Math.PI / 2), { surface: 'brass', at: [0, seat[1] + .03 * Math.cos(70 * D), seat[2] + .03 * Math.sin(70 * D)], rot: lean, color: '#5a2413' });

  // stamped by the inspector: a ring and a dot, no figures
  for (const [r, o, n, c] of [[.031, .0025, 8, '#7a2a16'], [.022, .005, 8, '#ffcf5c'], [.011, .0075, 6, '#8a3216']]) k.add(new T.CircleGeometry(r, n), { surface: 'brass', at: polar(40, R(40) + o, -.155), rot: [0, 40, 0], color: c });

  // the splint: a big bone up the outside, clamped twice
  const B = 86, r = .18;
  k.add(k.tube([polar(B, r + .002, -.235), polar(B, r - .002, -.12), polar(B, r + .004, .012)], t => .018 + .012 * (2 * t - 1) ** 4, 3, 5), { surface: 'bone', color: (x, y, z, nx) => ivory(wave(.5, -.7, nx) * .8 + .15, wave(.4, 1, nx) * .6) });
  for (const [y, s, da] of [[-.248, .028, 8], [-.246, .026, -8], [.02, .034, 9.5], [.016, .031, -9.5]]) k.add(k.ball(s, 6, 3), { surface: 'bone', at: polar(B + da, r + .002, y), color: (x, yy, z, nx, ny) => ivory(wave(.5, -.8, nx) * .75 + .1, wave(.3, 1, nx + ny * .4) * .7) });
  for (const y of [-.185, -.055]) k.add(k.box(.056, .028, .066, 0), { surface: 'brass', at: polar(B, r - .008, y), rot: [0, B - 90, 0], color: (x, yy, z, nx, ny) => brass(.55 - .4 * nx - .2 * ny, .5 * Math.max(0, nx)) });
}

// ---- the thigh: a market scale on ribs
const FACE = 52, HUB = [.184, -.106];
function thigh(k) {
  const { T, mix, sheet, brass, ivory } = smith(k);
  // the housing: teal enamel in a gilt frame, cut away towards the knee behind
  const A = [22, 38, 56, 80, 108, 138], foot = a => -.205 + .125 * wave(60, 138, a), top = a => -.006 - .022 * wave(40, 0, a) - .01 * wave(90, 138, a);
  const at = (a, v, o) => polar(a, .15 + o + .012 * wave(85, 150, a), foot(a) + (top(a) - foot(a)) * v), n = A.length - 1;
  k.add(sheet(n, 2, (i, j) => at(A[i], j / 2, j === 1 ? .012 : .006)), { color: (x, y, z) => {
    const a = Math.atan2(x, z) / D, v = (y - foot(a)) / (top(a) - foot(a)); return mix(mix('#07505f', '#1fd0ac', wave(-.05, 1, v)), '#0a3558', wave(75, 138, a) * .55); } });
  const loop = [...A.map(a => [a, 0]), [A[n], .5], ...A.slice().reverse().map(a => [a, 1]), [A[0], .5]], m = loop.length;
  k.add(sheet(m, 2, (i, j) => { const [a, v] = loop[(m - i) % m], c = 70, s = a < c ? 1 : -1, d = j ? 0 : 1, end = a === A[0] || a === A[n]; return at(a + (d && end ? s * 5 : 0), v === .5 ? .5 : v ? 1 - d * .1 : d * .1, [.013, .013, -.012][j]); }), { color: (x, y, z, nx, ny) => mix(mix('#8a3f14', '#f0a02a', wave(-.9, .1, ny)), '#ffe89a', wave(.1, .9, ny)) });
  k.add(sheet(3, 1, (i, j) => at(A[0] + (A[n] - A[0]) * i / 3, j, -.012), true), { color: '#1c1428' });

  // the dial
  const c = polar(FACE, ...HUB), turn = [0, FACE, 0], wide = [.94, 1, 1], on = (g, o) => k.add(g, { at: c, rot: turn, scale: wide, ...o });
  const out = (x, z) => (x - c[0]) * Math.sin(FACE * D) + (z - c[2]) * Math.cos(FACE * D);
  on(k.turn([[.092, -.034], [.099, -.002], [.089, .013], [.077, .003]], 13).rotateX(Math.PI / 2), { surface: 'brass', color: (x, y, z) => { const o = out(x, z); return brass(o < -.02 ? .85 : o > 0 && o < .006 ? .6 : .1, o > .008 ? .35 + .6 * wave(-.05, .09, y - c[1]) : o > -.01 ? .15 : 0); } });
  on(new T.CircleGeometry(.08, 13).translate(0, 0, .003), { color: (x, y) => mix('#ffffff', '#ffedc4', wave(.05, -.08, y - c[1])) });
  // the marks, and the red end of the scale
  const arc = (a, b, r0, r1, z, q = 1) => sheet(q, 1, (i, j) => { const u = (a + (b - a) * i / q) * D, r = j ? r1 : r0; return [Math.sin(u) * r, Math.cos(u) * r, z]; });
  on(arc(50, 140, .048, .077, .0055, 3), { color: '#e8233c' });
  for (const u of [-135, -90, -45, 0]) on(arc(u - 9, u + 9, .052, .077, .006), { color: '#3a2038' });
  on(k.plate([[-.014, -.03], [.014, -.03], [.009, .02], [0, .07], [-.009, .02]], .006, 0).translate(0, 0, .013), { part: 'motion', color: '#a80d2a' });
  on(k.turn([[.02, .012], [.014, .026], [0, .029]], 6).rotateX(Math.PI / 2), { part: 'motion', color: (x, y, z, nx, ny) => mix('#b8651a', '#ffe68c', .5 + .5 * ny) });

  // the ribs that hold it on: a long one round the back of the leg, a short one curling up under it, out of the heel's way
  for (const [y, len, drop, w] of [[-.026, 224, .004, .018], [-.074, 166, -.022, .017]]) k.add(k.tube([0, 1, 2, 3].map(i => polar(118 + (len - 118) * i / 3, .164 + .007 * Math.sin(i / 3 * Math.PI), y - drop * (i / 3) ** 1.5)), t => w * (1 - .5 * t ** 3), 4, 5), { color: (x, yy, z, nx, ny) => ivory(wave(.5, -.9, ny) * .8 + .1, wave(.2, 1, ny) * .5) });

  const axis = new T.Vector3(Math.sin(FACE * D), 0, Math.cos(FACE * D));
  return { pivot: c, animate({ t, walk, hit, cast, pivot }) {
    const rest = 62 + 4 * Math.sin(t * 1.7) + 1.5 * Math.sin(t * 6.1), step = Math.abs(Math.sin(t * 7)) * 95 * Math.min(1, walk), over = Math.max(hit, cast);
    pivot.quaternion.setFromAxisAngle(axis, ((rest - step) * (1 - over) - (118 + 5 * Math.sin(t * 47)) * over) * D);
  } };
}

export default {
  id: 'sg_weight_greaves', name: "Greaves Sold by Weight", base: 'plate_legs', slot: 'legs', cls: 'bouncer',
  note: 'The dial weighs every step. It has not approved of one yet.',
  sky: 'orchid',
  icon(K) {
    const { path, face, line, oval, star, group, mirror } = K, mark = a => group('translate(50 33) rotate(' + a + ')', line('M0 -16.5V-11', '#3a2038', 3));
    return group('translate(3.5 3) scale(.93)',
      // the housing and its ribs
      path('M50 13Q74 12 90 22Q92 33 86 42Q70 52 50 52Q30 52 14 42Q8 33 10 22Q26 12 50 13Z', '#ffb62e', 3) + face('M50 17Q72 16 86 25Q87 33 82.5 39Q69 48 50 48Q31 48 17.5 39Q13 33 14 25Q28 16 50 17Z', '#0c6d76') + face('M50 17Q72 16 86 25L86 30Q70 22 50 22Q30 22 14 30L14 25Q28 16 50 17Z', '#2fdcb6') +
      mirror(
        // a shop weight: drum, foot, lip
        path('M11 58Q12 50 21 49H36Q45 50 46 58L47 86H10Z', 'gold', 3) + face('M13 60Q13 52 21 51.5H25Q19 60 19 84H12.5Z', '#fff3b066') + face('M37 52Q43.5 53 44 60L45 84H36Q39 66 37 52Z', '#a8480f88') +
        path('M7 85Q7 81.5 11 81.5H46Q49.5 81.5 49.5 85V89Q49.5 93 46 93H11Q7 93 7 89Z', 'gold', 2.8) + line('M11.5 85H45', '#fff6c4', 1.8) +
        // the knob
        path('M22 62H35V55H22Z', '#8a3812', 2.2) + oval(28.5, 50, 12.5, 10.5, 'gold', 3) + face('M19.5 48Q21 42 28 42Q33 42 35 44Q27 45 23 51Q20 51 19.5 48Z', '#fffbdc') +
        oval(29, 73, 5.2, 5.2, '#8a3216', 1.6) + oval(29, 73, 2, 2, '#ffd866', 0) +
        // the splint
        path('M4.2 57Q0 53 2.5 49.5Q5.5 46.5 8.5 49.5Q11.5 46.5 14.5 49.5Q17 53 12.8 57L12.3 81Q17 85 14.5 88.5Q11.5 91.5 8.5 88.5Q5.5 91.5 2.5 88.5Q0 85 4.7 81Z', '#fff2d2', 2.6) + face('M9.5 57H12L11.5 81Q15 85 13.5 87.5Q11.5 89 9.5 87Z', '#c98d5c') + path('M2.8 64H14.4V69.5H2.8Z', '#e8901c', 2)) +
      // the dial
      oval(50, 33, 24, 24, 'gold', 3.2) + oval(50, 33, 18.6, 18.6, '#fff8e2', 1.8) + face('M50 33 64.5 23A17.6 17.6 0 0 1 61 47Z', '#e8233c') + oval(50, 33, 10, 10, '#fff8e2', 0) + mark(-135) + mark(-90) + mark(-45) + mark(0) +
      path('M46 37 61 20 54.5 40Z', '#c10f2e', 2.2) + oval(50, 35, 4.6, 4.6, 'gold', 2)) + star(84, 13, .8) + star(12, 14, .6);
  },
  wear: [{ on: 'thigh_L', build: thigh }, { on: 'shin_L', build(k) { shin(k); return { pivot: [0, 0, 0] }; } }],
};
