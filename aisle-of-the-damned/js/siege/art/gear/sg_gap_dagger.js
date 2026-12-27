// Something From the Gap: a torn-off piece of the void behind the shelves, held between two bent shelf brackets.
// Something in there looks out. A coin, a button and the lost jigsaw piece go round it; one odd sock is tied to the pommel.
const EYE = [0, .315, 0], NECK = [0, -.128, 0];
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The tear, root to tip: [left x, left y, right x, right y, half thickness]. The two sides are torn differently.
const TEAR = [[-.045, .085, .045, .085, .026], [-.068, .15, .062, .14, .031], [-.076, .205, .07, .195, .033], [-.134, .305, .079, .245, .034], [-.086, .285, .086, .3, .035], [-.09, .335, .096, .335, .035],
  [-.094, .375, .142, .43, .034], [-.113, .43, .088, .405, .031], [-.074, .418, .083, .445, .028], [-.08, .465, .1, .505, .026], [-.108, .56, .06, .488, .023], [-.05, .53, .055, .53, .018], [-.034, .575, .052, .57, .013], [.034, .668, .038, .665, .003]];

function build(k) {
  const T = k.THREE, mix = k.mix;
  const skin = (tris, cols, o = {}) => {      // triangles with a colour for each corner
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(), 3)); g.computeVertexNormals();
    let n = 0; k.add(g, { ...o, color: () => cols[n++] });
  };
  const VOID = { surface: null, glow: .75 };

  // ---- the blade: a proud torn rim, and inside it a hole with a sky in it
  const rows = [];
  for (let i = 0; i < TEAR.length; i++) { rows.push(TEAR[i]); if (i > 1 && i < TEAR.length - 2) rows.push(TEAR[i].map((v, j) => (v + TEAR[i + 1][j]) / 2)); }
  const rim = (x, y, hot) => mix(mix('#00b4ff', '#ff1fae', wave(-.07, .06, x + (y - .33) * .25 + .02 * Math.sin(y * 34))), '#ffffff', hot);
  const deep = (x, y) => { const a = Math.sin(x * 31 + y * 17) * Math.sin(y * 23 - x * 12 + 1); return mix(mix('#04011c', '#3a0ca0', a * .9 + .12), '#c01fd0', Math.max(0, Math.sin(x * 24 - y * 27 + 2) - .62) * 1.2); };
  const cross = ([lx, ly, rx, ry, t], f, i) => {
    const w = rx - lx, a = Math.min(.02, w * .26) / w, b = Math.min(.033, w * .42) / w;
    return [[0, .12, i % 2 ? .08 : .4], [a, 1 - (i % 3) * .14, 0], [b, .38, -1], [b + (.5 - b) * .5, .3, -1], [.5, .26, -1], [1 - b - (.5 - b) * .5, .3, -1], [1 - b, .38, -1], [1 - a, .86 + (i % 3) * .07, 0], [1, .12, i % 2 ? .08 : .4]].map(([u, z, hot]) => {
      const x = lx + w * u, y = ly + (ry - ly) * u; return { p: [x, y, f * t * 1.25 * z], c: hot < 0 ? (z > .35 ? mix(deep(x, y), rim(x, y, 0), .28) : deep(x, y)) : rim(x, y, hot) };
    });
  };
  const tris = [], cols = [], tri = (a, b, c) => { tris.push(...a.p, ...b.p, ...c.p); cols.push(a.c, b.c, c.c); };
  for (const f of [1, -1]) for (let i = 0; i < rows.length - 1; i++) { const a = cross(rows[i], f, i), b = cross(rows[i + 1], f, i + 1); for (let j = 0; j < 8; j++) { if (f > 0) { tri(a[j], a[j + 1], b[j + 1]); tri(a[j], b[j + 1], b[j]); } else { tri(a[j], b[j + 1], a[j + 1]); tri(a[j], b[j], b[j + 1]); } } }
  for (let i = 0; i < rows.length - 1; i++) for (const j of [0, 8]) { const a = cross(rows[i], 1, i)[j], b = cross(rows[i + 1], 1, i + 1)[j], c = cross(rows[i], -1, i)[j], d = cross(rows[i + 1], -1, i + 1)[j]; if (j) { tri(a, c, d); tri(a, d, b); } else { tri(a, d, c); tri(a, b, d); } }
  skin(tris, cols, VOID);
  // stars
  for (const [x, y, r] of [[-.035, .215, .013], [.04, .235, .008], [-.066, .255, .007], [.066, .27, .009], [-.05, .385, .015], [.03, .392, .008], [.07, .365, .011], [-.08, .37, .007], [.005, .43, .011], [-.045, .455, .008], [.04, .46, .007], [-.01, .495, .012], [.005, .55, .009], [.012, .19, .007]])
    for (const f of [1, -1]) for (const s of r > .01 ? [[.28, 1, .3], [1, .28, .3]] : [[.7, 1, .4]]) k.add(k.gem(r), { ...VOID, at: [x, y, f * .015], scale: s, color: r > .01 ? '#ffffff' : '#bff4ff' });

  // ---- two shelf brackets, bent round it by whoever got it out
  const enamel = (x, y, z, nx, ny, nz) => mix(mix('#c24a08', '#ffc400', wave(.05, .21, y + Math.abs(x) * .25)), '#fff3b0', Math.max(0, ny) * .55 + (Math.abs(nz) < .9 && Math.abs(nz) > .3 ? .45 : 0));
  const zinc = (cy, r) => (x, y) => mix('#5d7596', '#ffffff', (y - cy) / r * .5 + .55);
  for (const s of [1, -1]) {
    // [x, y] along the under side: the right one has sagged, the left one is kinked
    const low = s > 0 ? [[.012, .066], [.08, .06], [.15, .072], [.196, .094], [.216, .15]] : [[.012, .066], [.08, .064], [.152, .055], [.2, .1], [.2, .17]], [, , a, b, c] = low;
    const web = [low[0], low[1], a, b, [b[0] - .012, b[1] + .02], [.112, .262], [.104, .274], [.056, .274], [.05, .15], [.012, .115]];
    k.add(k.plate(web, .04, .008, { holes: [[[.09, .092], [a[0] + .008, .098], [.106, .214], [.09, .214]]] }), { surface: 'paint_worn', scale: [s, 1, 1], color: enamel });
    k.add(k.plate([...low, [c[0] - .019, c[1] + .003], [b[0] - .018, b[1] + .012], [a[0] - .002, a[1] + .017], [.08, .08], [.012, .084]], .09, .006), { surface: 'paint_worn', scale: [s, 1, 1], color: enamel });
    // the upright, with the slots a shelf hangs from
    k.add(k.box(.046, .172, .098, .011), { surface: 'paint_worn', at: [.081 * s, .19, 0], rot: [0, 0, -5 * s], color: enamel });
    for (const f of [1, -1]) {
      for (const y of [.158, .222]) k.add(k.box(.013, .03, .004, 0), { surface: 'paint_worn', at: [(.081 + (y - .19) * .09) * s, y, f * .0485], rot: [0, 0, -5 * s], color: (x, yy) => mix('#2a0d2c', '#7a2a10', (y - yy) / .03 + .5) });
      for (const [x, y, z, r] of [[.081, .19, .048, .0155], [.087, .257, .048, .011]]) k.add(k.turn([[r, 0], [r * .85, .008], [0, .0095]], 7), { surface: 'paint_worn', at: [x * s, y, f * z], rot: [f * 90, 0, 0], color: zinc(y, .013) });
    }
  }
  k.add(k.turn([[.024, .058], [.036, .064], [.04, .078], [.04, .1], [.034, .114], [.02, .116]], 8), { surface: 'paint_worn', scale: [1.2, 1, 1], color: (x, y, z, nx, ny) => mix('#2c3a66', '#b9cbe8', (y - .058) * 14 + ny * .4) });

  // ---- grip: parcel string; pommel: the screw-in foot off a shelf
  const coil = []; for (let i = 0; i <= 12; i++) coil.push([i % 2 ? .0275 : .0225, -.112 + i * .0145]);
  k.add(k.turn(coil, 9), { surface: 'cloth', color: (x, y, z) => mix('#a04a1e', '#ffd28a', (Math.hypot(x, z) - .022) * 220) });
  k.add(k.turn([[.018, -.14], [.018, -.105]], 8), { surface: 'paint_worn', color: '#8fa6c4' });

  // ---- the eye (motion mesh 0), the same on both faces
  const LOOK = { part: 'motion', glow: .55 };
  for (const f of [1, -1]) {
    const N = 16, ring = (q, z, c) => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, s = Math.sin(a); return { p: [Math.cos(a) * .066 * q, EYE[1] + s * Math.abs(s) ** .35 * .043 * q, f * z], c }; });
    const rs = [ring(1.18, .008, '#1a0348'), ring(1.05, .024, '#ff3cc8'), ring(.93, .024, '#ff9a3c'), ring(.62, .03, '#fff6c0'), ring(.02, .034, '#fffbe0')], t = [], c = [];
    for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < N; j++) { const a = rs[i][j], b = rs[i][(j + 1) % N], d = rs[i + 1][j], e = rs[i + 1][(j + 1) % N]; for (const q of f > 0 ? [[a, b, e], [a, e, d]] : [[a, e, b], [a, d, e]]) for (const v of q) { t.push(...v.p); c.push(v.c); } }
    skin(t, c, LOOK);
    const disc = (r, z, col, sx = 1, at = [0, 0]) => k.add(k.turn([[r, 0], [0, .004]], 12), { ...LOOK, at: [at[0], EYE[1] + at[1], f * z], rot: [f * 90, 0, 0], scale: [sx, 1, 1], color: col });
disc(.034, .0315, '#07302c'); disc(.0295, .0335, (x, y) => mix('#e4ff3a', '#06a058', Math.hypot(x, y - EYE[1]) / .0295 * 1.2 - .2)); disc(.026, .0365, '#08021c', .4); disc(.0075, .039, '#ffffff', 1, [-.013, .014]);
  }

  // ---- lost things going round (motion mesh 1)
  const LOST = { part: 'motion', surface: 'gold' }, put = (a, y, r, fn) => { const t = a * Math.PI / 180, base = [Math.sin(t) * r, y, Math.cos(t) * r]; fn(base, a); };
  put(20, .43, .155, (at, a) => {
    k.add(k.turn([[0, -.007], [.036, -.007], [.04, 0], [.036, .007], [.029, .007], [.027, .003], [0, .003]], 14), { ...LOST, at, rot: [70, a, 0], color: (x, y, z) => mix('#e07a10', '#fff0a0', (y - at[1]) * 14 + .5) });
  });
  put(140, .24, .165, (at, a) => {
    const hole = (x, y) => [[x - .006, y - .006], [x + .006, y - .006], [x + .006, y + .006], [x - .006, y + .006]], o = []; for (let i = 0; i < 12; i++) o.push([Math.cos(i / 6 * Math.PI) * .038, Math.sin(i / 6 * Math.PI) * .038]);
    k.add(k.plate(o, .014, .004, { holes: [hole(.011, .011), hole(-.011, .011), hole(.011, -.011), hole(-.011, -.011)] }), { ...LOST, at, rot: [15, a, 20], color: (x, y) => mix('#c40a3c', '#ff6a78', (y - at[1]) * 14 + .5) });
  });
  put(262, .36, .16, (at, a) => {
    const e = [[-.028, -.028], [-.009, -.028], [-.012, -.018], [0, -.01], [.012, -.018], [.009, -.028], [.028, -.028], [.028, -.009], [.037, -.013], [.046, 0], [.037, .013], [.028, .009], [.028, .028], [.009, .028], [.013, .037], [0, .046], [-.013, .037], [-.009, .028], [-.028, .028], [-.028, .009], [-.018, .012], [-.01, 0], [-.018, -.012], [-.028, -.009]];
    k.add(k.plate(e, .016, .003), { ...LOST, at, scale: 1.15, rot: [-10, a, 25], color: (x, y, z, nx, ny, nz) => Math.abs(nz) > .9 ? mix('#0a9a5c', '#a8ff7a', (y - at[1]) * 12 + .5) : '#19b673' });
  });

  // ---- the odd sock (motion mesh 2), pulled on over the pommel as you would a chair leg, and tied
  const SOCK = { part: 'motion', surface: 'cloth' }, RED = '#ff3d3a', path = new T.CatmullRomCurve3([[.002, -.1], [0, -.128], [.002, -.165], [.004, -.225], [-.012, -.276], [-.062, -.296], [-.115, -.292], [-.168, -.284]].map(p => new T.Vector3(p[0], p[1], 0)));
  const L = [[0, .036], [.05, .034], [.105, .025], [.17, .037], [.3, .042], [.46, .043], [.54, .052], [.62, .05], [.72, .043], [.86, .045], [.94, .036], [.985, .02], [1, .004]], M = 28, A = 10, pts = [];
  const wide = u => { let i = 1; while (L[i][0] < u) i++; return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (u - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); };
  for (let i = 0; i <= M; i++) { const u = i / M, c = path.getPointAt(u), t = path.getTangentAt(u), w = wide(u); pts.push(Array.from({ length: A }, (_, j) => { const a = j / A * Math.PI * 2, q = Math.cos(a) * w * (i < 3 && j % 2 ? .86 : 1); return [c.x - t.y * q, c.y + t.x * q, Math.sin(a) * w * (i < 5 ? .95 : .72)]; })); }
  const paint = (i, j) => { const u = (i + .5) / M, a = (j + .5) / A * Math.PI * 2; if (u > .85 || u < .1) return RED; if (u > .46 && u < .7 && Math.cos(a) > .3) return RED; return (i + 1) % 6 < 3 ? '#fff6dc' : '#0fa8d0'; };
  const st = [], sc = [];
  for (let i = 0; i < M; i++) for (let j = 0; j < A; j++) { const n = (j + 1) % A, a = pts[i][j], b = pts[i][n], d = pts[i + 1][j], e = pts[i + 1][n], c = paint(i, j); for (const v of [a, b, e, a, e, d]) { st.push(...v); sc.push(mix(c, '#3a0830', Math.max(0, -.3 - v[1]) * 9)); } }
  skin(st, sc, SOCK);
  k.add(k.ring(.0265, .0095, 12, 5), { ...SOCK, at: NECK, rot: [90, 0, 0], color: (x, y) => mix('#b05a18', '#ffe6a0', (y - NECK[1]) * 50 + .5) });

  return { pivot: EYE, animate({ t, walk, hit, power, pivot }) {
    const [eye, lost, sock] = pivot.children, hang = (m, c) => m.position.set(c[0] - EYE[0], c[1] - EYE[1], c[2] - EYE[2]).sub(new T.Vector3(...c).multiply(m.scale).applyEuler(m.rotation));
    // it looks about, and blinks; on a hit it stares
    const beat = t % 4.3, shut = Math.max(0, 1 - Math.abs(beat - .12) / .1, 1 - Math.abs(beat - .42) / .1) * (1 - power), look = Math.sin(t * .9) + .6 * Math.sin(t * 2.3);
    const jump = wave(-.4, .4, look) * 2 - 1;
    eye.scale.set(1 + power * .1, (1 - .93 * shut) * (1 + power * .22), 1); hang(eye, EYE); eye.position.x += jump * .012 * (1 - power);
    // the lost things go round, and are pulled in by a hit
    const s = 1 - .82 * wave(.1, .9, power); lost.rotation.set(0, t * .9 + power * 3, 0); lost.scale.set(s, s, s); hang(lost, EYE);
    sock.rotation.set(.12 * Math.sin(t * 1.7) + power * .28, 0, .1 * Math.sin(t * 1.3) + walk * .1 * Math.sin(t * 9)); hang(sock, NECK);
  } };
}

export default {
  id: 'sg_gap_dagger', name: 'Something From the Gap', base: 'dagger', slot: 'main_hand', cls: 'shoplifter',
  note: 'You reached for your coin. It reached for you.',
  hold: { turn: 10, tilt: 0 },
  sky: 'mint', icon: K => {
    const { path, face, line, oval, star, repeat, mirror, group } = K;
    // the same tear as the model's; q pulls it in from both sides
    const X = x => 50 + x * 185, Y = y => 60 - (y - .085) * 140, side = (i, q) => TEAR.map(p => { const w = Math.min(q, (p[2] - p[0]) * 185 * .4); return [X(p[i]) + (i ? -w : w), Y(p[i + 1]) + q * .35]; }), str = a => a.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    const tear = (l, rr) => 'M' + str(l) + 'L' + str([...rr].reverse()) + 'Z', spine = TEAR.map(p => [X((p[0] + p[2]) / 2), Y((p[1] + p[3]) / 2)]);
    return group('translate(13 11) scale(.77) rotate(42 50 50)',
      // the sock
      group('translate(50 84) rotate(-25) scale(-.8 .8) translate(-50 -84)', path('M44 82H56L57.5 100Q60 113 50 116L27 118Q15 118 16 109.5Q18 103 27 103.5L38 102Q43 101 43.5 95Z', '#fff6dc', 3) +
      face('M43.8 87H56.4L56.9 93H43.6Z M31 103 37.5 102 39.5 117 32 117.6Z', '#12b0dc') + path('M27 103.5Q18 103 16 109.5Q15 118 27 118Q30 111 27 103.5Z M57.3 98.5Q60 113 50 116L45.5 116.3Q46 104 57.3 98.5Z', '#ff3d3a', 1.6)) +
      // grip
      group('translate(0 9) scale(1 .85)', path('M44.5 60H55.5V84H44.5Z', '#e79a4a', 2.4) + repeat(4, i => line('M45.5 ' + (68 + i * 4.6) + ' 54.5 ' + (65 + i * 4.6), '#7c3412', 1.8)) + path('M41 80 38 74 46 77 50 75 54 77 62 74 59 80 57 84H43Z', '#ff3d3a', 2) + path('M42.5 80.5H57.5V84.5H42.5Z', 'gold', 1.6)) +
      // the tear: cyan one side, magenta the other, and the hole
      path(tear(side(0, 0), side(2, 0)), '#19c4ff', 3.4) + face(tear(spine, side(2, .7)), '#ff2bb4') + line('M' + str(side(0, 2)), '#c8f6ff', 1.3) + line('M' + str(side(2, 2)), '#ffc4ee', 1.3) +
      path(tear(side(0, 6), side(2, 6)), '#12043c', 1.2, '#5a12c4') + face('M44 56Q42 40 52 44Q63 40 61 24L60 14 56 6 52 14Q58 24 47 30L41 34 43 46Z', '#6a1ad0aa') + face('M47 8 52 -4 55 -8 53 4 46 12Z', '#d02fd488') +
      star(43, 9, .42) + star(57, 47, .36) + star(58, 1, .4) + oval(41, 45, 1, 1, '#fff', 0) + oval(63, 13, 1.1, 1.1, '#fff', 0) + oval(49, 15, 1, 1, '#fff', 0) + oval(50, 54, 1, 1, '#fff', 0) +
      // the eye
      path('M33 29Q50 8 67 29Q50 50 33 29Z', '#ff4fc6', 1.8) + face('M35.5 29Q50 11 64.5 29Q50 47 35.5 29Z', '#fff6c4') + oval(50, 29, 8.6, 8.6, '#0a9a50', 1.6) + oval(50, 29, 6, 6.6, '#c8ff3a', 0) + oval(50, 29, 2.5, 7.4, '#0a0220', 0) + oval(46.6, 25.4, 1.9, 1.9, '#fff', 0) +
      // the brackets
      mirror(path('M50 61H33L16 57 11 45 17 43.5 21 50 32 36 41 35V52L50 56Z M26 53 33 45V54.5Z', '#ffc21a', 2.8) + face('M49 60.4H33.4L17 56.4 15 52 33 56.4 49 57.4Z', '#c4560c') + path('M31.5 34H41V54H33Z', '#ffd44a', 2) + face('M32.6 35H35.5L36 53H33.8Z', '#fff0a0') + path('M36 43.5H39V50H36Z', '#5a1c18', .6) + oval(37, 39, 2.2, 2.2, 'steel', 1)) +
      path('M42 54H58L60 60 56 65H44L40 60Z', 'steel', 2.2)) +
      // lost things
      oval(24, 22, 9, 9, 'gold', 2.4) + oval(24, 22, 5.6, 5.6, '#ffe58a', 1.1) + group('translate(6 2) rotate(20 79 71)', oval(79, 71, 8, 8, '#f0284e', 2.4) + face('M73 68Q79 62 85 68Q79 65.5 73 68Z', '#ff9aa2') + repeat(4, i => oval(76.6 + (i % 2) * 4.8, 69.4 + (i > 1) * 4.4, 1.2, 1.2, '#3a0618', 0))) + star(47, 14, .55) + star(86, 47, .6);
  },
  build,
};
