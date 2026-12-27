// The Perpetual Noon's sun helmet. The brim is a golden sundial with nothing falling across it, the gnomon is the crest, and the neck
// cloth is a shop awning. The missing shadow is in the hat: it holds the crown's lid ajar, peeps out, and pulls it shut when there is
// trouble (the lid is the moving part, hinged at the back).
// The seat: heads end anywhere from .37 (bare hair) to .52 (a hood over a glimmerfae), and a mushroom cap is .30 wide in front and .41
// behind, so the crown is hollow to .53, the belt covers the mushroom, a sweat band closes the gap to bare hair and the awning billows.
const D = Math.PI / 180, ZC = -.01, RIM = .515, HINGE = [0, RIM + .004, ZC - .262];
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const round = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r + ZC];      // a: 0 in front, 90 degrees at the hero's left
const along = (list, v) => { const f = v * (list.length - 1), j = Math.min(list.length - 2, Math.floor(f)), t = f - j; return list[j].map((q, i) => q + (list[j + 1][i] - q) * t); };
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;

// the dial: u 0 at the crown, 1 at the edge; shorter over the face, longer and lower behind
const brim = (a, u) => { const c = Math.cos(a), r1 = .392 - .03 * Math.max(0, c) ** 2 + .02 * Math.max(0, -c); return round(a, .27 + (r1 - .27) * u, .415 - (.062 + .024 * (1 - c) / 2) * u ** 1.25); };

function build(k) {
  const T = k.THREE, { mix } = k, LEATHER = { surface: 'leather' }, GOLD = { surface: 'gold' }, CLOTH = { surface: 'cloth' }, turnA = u => u * 2 * Math.PI;
  // a sheet of nu by nv squares through f(u, v); sides 1 or -1 for one face, 2 for both. color(u, v, face)
  const skin = (nu, nv, f, color, { sides = 1, ...o } = {}) => { for (const s of sides === 2 ? [1, -1] : [sides]) {
    const p = [], uv = [], ix = [], w = nu + 1; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push([i / nu, j / nv]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + w, tip = same(f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv)); if (s > 0) ix.push(a, a + 1, b); else ix.push(a, b, a + 1); if (!tip) s > 0 ? ix.push(a + 1, b + 1, b) : ix.push(a + 1, b, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const N = g.attributes.normal, add = (l) => { const m = new T.Vector3(); for (const i of l) m.add(new T.Vector3().fromBufferAttribute(N, i)); m.normalize(); for (const i of l) N.setXYZ(i, m.x, m.y, m.z); };
    for (let j = 0; j <= nv; j++) if (same(f(0, j / nv), f(1, j / nv))) same(f(0, j / nv), f(.4, j / nv)) ? add(Array.from({ length: w }, (_, i) => j * w + i)) : add([j * w, j * w + nu]);      // no seam where a sheet closes on itself
    k.add(g, { ...o, color: () => color(...uv[ix[n++]], s) });
  } };
  const gilt = (x, y, z, nx, ny) => mix('#b9601c', '#fff0a8', .42 + .62 * ny);

  // ---- the dial
  skin(32, 2, (u, v) => brim(turnA(u), v), (u, v) => mix('#c0651c', '#ffd65e', wave(0, .75, v)), { ...GOLD, sides: -1 });
  skin(28, 1, (u, v) => { const p = brim(turnA(u), v); p[1] -= .016; return p; }, (u, v) => mix('#f09a3a', '#ffe58c', v), { ...GOLD });      // no shadow under this one: the underside is as bright as the top
  k.add(k.tube(Array.from({ length: 25 }, (_, i) => { const p = brim(turnA(i / 24 + .5), 1); p[1] -= .006; return p; }), .02, 24, 4), { ...GOLD, color: gilt });
  // hours: raised wedges in the shadow's own blue, all the same length. It is always noon
  for (let i = 1; i < 12; i++) {
    const a = turnA(i / 12), w = i % 3 ? .085 : .13, P = (s, u, up) => { const p = brim(a + s * w, u); p[1] += up; return p; };
    const v = [], low = [P(-1.1, .93, -.004), P(1.1, .93, -.004), P(0, .2, -.004)], top = [P(-.85, .88, .02), P(.85, .88, .02), P(0, .32, .018)];
    v.push(...top[0], ...top[1], ...top[2]); for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; v.push(...low[e], ...low[f], ...top[f], ...low[e], ...top[f], ...top[e]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); k.add(g, { ...LEATHER, color: (x, y, z, nx, ny) => ny > .85 ? '#4a43e0' : '#1d1668' });
  }
  { const p = brim(0, .6), at = [0, p[1], p[2]], rot = [20, 0, 0]; k.add(k.turn([[.062, -.012], [.06, .014], [.046, .024], [.04, .016]], 8), { ...GOLD, at, rot, color: gilt }); k.add(k.ball(.045, 7, 3), { ...LEATHER, at, rot, scale: [1, .85, 1], color: (x, y, z, nx, ny) => mix('#c0102f', '#ff8a5c', wave(.55, 1, ny)) }); }

  // ---- crown: sweat band, wall, belt, and a dark floor over the head
  skin(14, 1, (u, v) => round(turnA(u), .212 + .062 * v, .275 + .13 * v), (u, v) => mix('#c9743a', '#7a3a22', v), LEATHER);
  skin(28, 1, (u, v) => round(turnA(u), .272 - .012 * v, .41 + (RIM - .41) * v), (u, v) => mix('#dca86e', '#fff6de', v), CLOTH);
  skin(14, 2, (u, v) => { const [r, y] = along([[.262, RIM], [.24, RIM - .006], [0, RIM + .01]], v); return round(turnA(u), r, y); }, (u, v) => v < .1 ? new T.Color('#e8944a') : mix('#5a2a5a', '#0f0a35', v * 1.6 - .6), CLOTH);
  skin(24, 2, (u, v) => { const [r, y] = along([[.279, .396], [.302, .425], [.27, .457]], v); return round(turnA(u), r, y); }, (u, v) => mix('#7c3218', '#e07c33', v), LEATHER);
  // the belt's buckle, over the hero's left temple
  k.add(k.bend(k.plate([[-.05, -.036], [.05, -.036], [.05, .036], [-.05, .036]], .024, .006, { holes: [[[-.026, -.016], [-.026, .016], [.026, .016], [.026, -.016]]] }), p => { p.set(...round(38 * D + p.x / .3, .303 + p.z, .426 + p.y)); }), { ...GOLD, color: gilt });

  // ---- the awning behind: five stripes, scalloped, blown out a little
  const A0 = 116 * D, SPAN = 128 * D, N = 5;
  const cloth = (u, v) => { const a = A0 + SPAN * u, mid = Math.sin(Math.PI * u), s = Math.abs(Math.sin(Math.PI * u * N)); return round(a, along([[.345], [.395], [.412], [.418]], v)[0] - .02 * (1 - mid) + .012 * s * v, .352 - (.185 + .03 * mid) * v - .036 * s ** .6 * wave(.6, 1, v)); };
  for (let i = 0; i < N; i++) skin(3, 3, (u, v) => cloth((i + u) / N, v), (u, v, s) => { const c = i % 2 ? mix('#ffe2b0', '#fffaf0', v * 2) : mix('#c92a1c', '#ff7a45', v); return s < 0 ? c : mix(c, '#7a2a5a', .3); }, { ...CLOTH, sides: 2 });
  k.add(k.tube(Array.from({ length: 16 }, (_, i) => cloth(i / 15, 1)), .0095, 15, 3), { ...GOLD, color: '#ffd76e' });

  // ---- the shadow, up to its eyes: ink all through, one wisp of it standing up, and eyes that have heard something
  const INK = (x, y) => mix('#0c0738', '#2f27a8', wave(RIM + .02, RIM + .13, y));
  k.add(k.ball(1, 12, 5), { ...CLOTH, at: [0, RIM + .012, .1], scale: [.15, .1, .115], color: INK });
  k.add(k.tube([[-.012, RIM + .085, .1], [.004, RIM + .122, .1], [-.022, RIM + .148, .105], [-.052, RIM + .138, .11]], u => .036 * (1 - u) + .003, 5, 5), { ...CLOTH, color: INK });
  for (const s of [1, -1]) {
    const eye = [s * .062, RIM + .058, .176], rot = [-12, s * 14, s * -20];
    k.add(k.ball(.053, 8, 6), { ...CLOTH, at: eye, rot, scale: [.72, 1.15, .6], color: (x, y, z, nx, ny, nz) => mix('#5fd8ff', '#fdffe0', wave(.35, .75, nz)) });
    k.add(k.ball(.02, 6, 3), { ...CLOTH, at: [eye[0] + .01, eye[1] - .004, eye[2] + .028], rot, scale: [.75, 1.35, .6], color: '#0c0738' });
    for (let i = 0; i < 3; i++) { const a = s * (45 + i * 14) * D, y = RIM - .036 + .008 * Math.abs(i - 1), c = (x, y) => mix('#160f5c', '#4038c8', wave(RIM - .05, RIM + .03, y)); k.add(k.tube([round(a, .215, RIM - .02), round(a, .25, RIM + .021), round(a, .283, RIM + .006), round(a, .286, y)], .0215, 3, 5), { ...CLOTH, color: c }); k.add(k.ball(.0215, 5, 3), { ...CLOTH, at: round(a, .286, y), color: c }); }
  }

  // ---- the lid and its crest (they move)
  const M = { part: 'motion' }, LID = [[.264, 0], [.258, .042], [.215, .098], [.12, .135], [0, .147]].map(([r, y]) => [r, RIM + .008 + y]);
  skin(28, 4, (u, v) => round(turnA(u), ...along(LID, v)), (u, v) => mix('#e3a765', '#fff8e4', wave(-.05, .3, v)), { ...CLOTH, ...M });
  skin(16, 2, (u, v) => round(turnA(u), ...along([[.262, RIM + .008], [.2, RIM + .09], [0, RIM + .125]], v)), (u, v) => mix('#ff9a3c', '#ffe27a', v), { ...CLOTH, ...M, sides: -1 });      // lined in noon, so there is nowhere darker than the lodger
  k.add(k.tube(Array.from({ length: 23 }, (_, i) => round(turnA(i / 22 + .5), .266, RIM + .014)), .019, 22, 4), { ...CLOTH, ...M, color: (x, y, z, nx, ny) => mix('#8a3512', '#ee8a3c', .5 + .6 * ny) });
  for (const a of [45, 90, 135, -45, -90, -135]) k.add(k.tube([.02, .25, .5, .75, .92].map(v => { const [r, y] = along(LID, v); return round(a * D, r + .005, y + .006); }), .0155, 4, 3), { ...CLOTH, ...M, color: (x, y, z, nx, ny) => mix('#a84a1c', '#f0913f', .4 + .6 * ny) });
  // the gnomon: a pierced fin, wide at the foot, its long edge the one that ought to throw the shadow
  const FIN = [[.17, .108], [.2, .128], [-.12, .325], [-.165, .32], [-.168, .28], [-.145, .215], [-.18, .15], [-.215, .096], [-.1, .134], [.08, .134]], HOLE = [[.06, .165], [-.105, .265], [-.088, .215], [-.112, .165]];
  k.add(k.bend(k.plate(FIN, .056, .013, { holes: [HOLE] }), p => { p.z *= 1.7 - 2.6 * (p.y - .09); }), { ...GOLD, ...M, at: [0, RIM + .008, ZC], rot: [0, -90, 0], color: (x, y, z, nx, ny) => mix(mix('#b8591a', '#ffd35a', wave(RIM + .1, RIM + .3, y)), '#fff6c0', Math.abs(nx) > .9 ? 0 : .55 * Math.max(0, ny + .2)) });
  k.add(k.ball(.036, 7, 5), { ...GOLD, ...M, at: [0, RIM + .352, ZC - .148], color: gilt });
  k.add(k.rod(.018, .1, 6), { ...GOLD, ...M, at: [0, HINGE[1], HINGE[2] - .008], rot: [0, 0, 90], color: gilt });

  return { pivot: HINGE, animate({ t, power, pivot }) {
    const look = .5 + .5 * Math.sin(t * .9), start = Math.max(0, Math.sin(t * .53 + 1)) ** 40;      // peeps higher and lower, and now and then thinks better of it
    pivot.rotation.set(-D * (5 + (12 + 7 * look) * (1 - start) * (1 - Math.min(1, power * 1.4))), 0, 0);
  } };
}

export default {
  id: 'sg_no_shadow_cap', name: "Cap Without a Shadow", base: 'leather_head', slot: 'head', cls: 'shoplifter',
  note: 'Nothing falls across the dial. Something is living in the hat.',
  sky: 'ocean',
  icon(K) {
    const { path, face, line, oval, repeat, star, group } = K, X = [18, 30, 43, 57, 70, 82];
    const finger = (x, y, h) => path('M' + (x - 3.2) + ' ' + y + 'q3.2 -5 6.4 0v' + h + 'q-3.2 4.6 -6.4 0Z', '#4a43e0', 2.2), hands = [[25, 41.5, 7], [32, 43.5, 8.5], [39, 45, 7.5]];
    const eye = (x, s) => group('translate(' + x + ' 36.5) rotate(' + s * 14 + ')', oval(0, 0, 6, 8.2, '#fdffe0', 2.2) + oval(.8, 1.2, 2.6, 4.4, K.ink, 0));
    const tick = (a, w) => { const p = (d, k) => (50 + Math.sin(a + d) * 43 * k).toFixed(1) + ' ' + (67.5 + Math.cos(a + d) * 13 * k).toFixed(1); return face('M' + p(-w, .92) + 'L' + p(w, .92) + 'L' + p(0, .68) + 'Z', '#2a2199'); };
    return group('translate(50 52.5) rotate(-6) scale(.93) translate(-50 -50)',
      // the awning
      repeat(5, i => path('M' + X[i] + ' 66V85Q' + (X[i] + X[i + 1]) / 2 + ' 97 ' + X[i + 1] + ' 85V66Z', i % 2 ? '#fff4dc' : '#ff5a34', 2.6)) + face('M18 66H82V79Q50 90 18 79Z', '#5a123055') +
      // the dial
      oval(50, 67.5, 44, 14, 'gold', 2.8) + path('M8.5 66Q12 78 50 78Q88 78 91.5 66', 'none', 1.6, '#fff0a8') + [.42, .84, 1.24].map(a => tick(a, .13) + tick(-a, .13)).join('') +
      // the lid, its lining, the gnomon
      group('rotate(-6 50 24)', path('M67 13L33 -2.500L36 14Z', 'gold', 2.6) + path('M54 10.500L39.5 4L41 10.500Z', '#8a3512', 1.8) + oval(32.5, -2, 4, 4, 'gold', 2.2) +
        path('M20 27Q22 9 50 8Q78 9 80 27Z', '#fff2d2', 2.8) + face('M58 10Q75 12 77.5 25L66 22Q65 14 58 10Z', '#edc083') + line('M50 9V19M34 11Q28 16 27 23M66 11Q72 16 73 23', '#e07c33', 3) +
        oval(50, 26, 31, 9.5, '#e07c33', 2.6) + oval(50, 27, 26.5, 6.6, '#ffc94f', 1.6)) +
      // the lodger
      path('M31 54Q29 27 45 25.500Q42 17 52 16Q49 20 55 25.500Q71 27 69 54Z', '#1d1573', 2.8) + face('M34 42Q33 30 43 28.500Q37 33 37.5 42Z', '#4a43e0') + eye(42.5, 1) + eye(57.5, -1) +
      // crown, belt, hands, the noon stone
      path('M21 42Q50 54 79 42L81 62Q50 74 19 62Z', '#fff2d2', 2.8) + face('M66 48.500Q73 47 77.5 45L79.5 61L68 64Z', '#edc083') + path('M18.5 55.500Q50 67 81.5 55.500L82.5 63.500Q50 75.5 17.5 63.500Z', '#c9602a', 2.6) + line('M21 58.500Q50 68.5 79 58.5', '#f59a55', 1.8) +
      hands.map(([x, y, h]) => finger(x, y, h) + finger(100 - x, y, h)).join('') +
      oval(50, 75, 7.4, 6, 'gold', 2.2) + oval(50, 74.5, 4.6, 3.6, '#e8203c', 1.4) + face('M47 73.500Q49 71.8 51.5 72.200L49 74.500Z', '#ffc0a8')) + star(89, 24, .8) + star(11, 44, .55);
  },
  wear: [{ on: 'head', build }],
};
