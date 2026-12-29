// The oven wyrm called Self-Cleaning Cycle, worn as a breastplate: its iron head is the chest, its open mouth is the firebox, its
// brows run out into horns and its flue stands crooked behind the left shoulder. The iron is coloured the way nine hundred degrees
// colours it: straw at the lip, then crimson, violet and blue. The dial on its chin is stuck past the end. A blow makes it snap.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const IRON = 'iron', TRIM = 'gold', D = Math.PI / 180;

// ---- the two outlines of the front, right half, crown to foot: the plate's edge and the mouth
const OUT = [[0, .205], [.06, .212], [.115, .236], [.15, .268], [.215, .264], [.238, .2], [.243, .13], [.268, .07], [.275, 0], [.252, -.07], [.195, -.125], [.1, -.155], [0, -.162]];
const WIN = [[0, .058], [.035, .062], [.07, .068], [.1, .067], [.135, .058], [.165, .04], [.19, .016], [.202, -.012], [.194, -.044], [.165, -.074], [.12, -.095], [.06, -.106], [0, -.108]];
const both = L => [...L, ...L.slice(1, -1).reverse().map(([x, y]) => [-x, y])], EDGE = both(OUT), MOUTH = both(WIN);
const face = (x, y) => .27 - 1.1 * x * x - 1.6 * Math.max(0, y - .08) ** 2;      // how far forward the plate stands
const MID = [0, -.02];

function tools(k) {
  const T = k.THREE, { mix } = k;
  // rings of matching points -> a skin. open: the rings do not close. caps: shut both ends. flat: a hard edge at every face.
  // Which way is out is worked out here: away from the middle of a shut shape, away from the wearer for an open one
  const loft = (rings, { open = false, caps = false, flat = false } = {}) => {
    const n = rings[0].length, p = rings.flat(2), ix = [], m = open ? n - 1 : n, f = (a, b, c) => ix.push(a, b, c);
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < m; i++) { const a = r * n + i, b = r * n + (i + 1) % n; f(a, a + n, b); f(b, a + n, b + n); }
    if (caps) for (let i = 1, e = (rings.length - 1) * n; i < n - 1; i++) { f(0, i, i + 1); f(e, e + i + 1, e + i); }
    let out = 0; const O = [0, 1, 2].map(j => caps ? p.reduce((q, v, i) => q + (i % 3 === j ? v : 0), 0) * 3 / p.length : 0), V = i => new T.Vector3(p[i * 3] - O[0], p[i * 3 + 1] - O[1], p[i * 3 + 2] - O[2]);
    for (let i = 0; i < ix.length; i += 3) { const a = V(ix[i]), b = V(ix[i + 1]), c = V(ix[i + 2]), q = b.clone().sub(a).cross(c.clone().sub(a)); out += caps ? q.dot(a) : q.x * a.x + q.z * a.z; }
    if (out < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); if (flat) g = g.toNonIndexed(); g.computeVertexNormals(); return g;
  };
  // the colours of heat: 0 at the lip, 1 where the iron stayed cool
  const RUN = [[0, '#ffb52e'], [.1, '#ff5f14'], [.27, '#c2142c'], [.48, '#641a86'], [.72, '#2a2c86'], [1, '#1c1e4c']];
  const heat = t => { t = Math.min(1, Math.max(0, t)); const i = Math.max(1, RUN.findIndex(r => r[0] >= t)), [a, c] = RUN[i - 1], [b, d] = RUN[i]; return mix(c, d, (t - a) / (b - a)); };
  const lit = (c, nx, ny, nz) => c.lerp(new T.Color('#0e0b20'), .55 * Math.max(0, -ny)).lerp(new T.Color('#a9b4ff'), .2 * Math.max(0, ny));
  const brass = (x, y, z, nx, ny, nz) => mix('#7e3410', '#ffd566', .45 + .5 * ny + .25 * nz);
  const ivory = (y0, y1) => (x, y) => mix('#c0703a', '#fff6dc', wave(y0, y1, y));
  const fang = (x, y, z, len, r, lean, o) => k.add(k.tube([[x, y, z], [x + lean * .3, y + len * .5, z + .014], [x + lean, y + len, z + .004]], u => r * (1 - u) ** .7 + .0015, 3, 4), { surface: IRON, color: ivory(y, y + len * .55), ...o });
  return { T, mix, loft, heat, lit, brass, fang };
}

function front(k) {
  const { T, mix, loft, heat, lit, brass, fang } = tools(k), FIRE = { glow: 1.1 };
  const lerp = (t, z) => EDGE.map(([x, y], i) => { const q = [x + (MOUTH[i][0] - x) * t, y + (MOUTH[i][1] - y) * t]; return [...q, z(...q)]; });
  const rows = [lerp(-.02, (x, y) => face(x, y) - .09), lerp(0, (x, y) => face(x, y) - .004), lerp(.1, (x, y) => face(x, y) + .014), lerp(.55, (x, y) => face(x, y) + .036), lerp(.88, () => .334), lerp(1, () => .326)];
  const away = (x, y) => Math.max(0, Math.hypot(x * .86, (y + .02) * (y > 0 ? 1.15 : 1.5)) - .1) / .185;
  k.add(loft(rows), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(heat(away(x, y)).lerp(new T.Color('#160f28'), .8 * wave(.052, .02, Math.hypot((Math.abs(x) - .118) * .7, y - .138)) + .7 * wave(.22, .16, z)), nx, ny, nz) });
  // the firebox: a throat, a bed of coals and two rows of flame
  k.add(loft([MOUTH.map(([x, y]) => [x, y, .328]), MOUTH.map(([x, y]) => [x * .96, MID[1] + (y - MID[1]) * .94, .262])]), { ...FIRE, color: (x, y, z) => mix('#4a0610', '#e0340c', wave(.33, .262, z)) });
  k.add(new T.ShapeGeometry(new T.Shape(MOUTH.map(([x, y]) => new T.Vector2(x * .97, MID[1] + (y - MID[1]) * .95)))), { ...FIRE, at: [0, 0, .262], color: (x, y) => mix('#ff9a1c', '#d01c08', wave(-.06, .07, y)) });
  const blaze = (pts, z, a, b) => k.add(new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p)))), { ...FIRE, at: [0, 0, z], color: (x, y) => mix(a, b, wave(-.09, .04, y)) });
  blaze([[-.18, -.06], [-.12, -.092], [0, -.105], [.12, -.092], [.18, -.06], [.178, .012], [.15, -.022], [.118, .044], [.085, -.012], [.052, .058], [.012, .0], [-.03, .062], [-.066, -.008], [-.1, .046], [-.132, -.02], [-.172, .016]], .272, '#ffd23c', '#ff8a14');
  blaze([[-.15, -.07], [0, -.103], [.15, -.07], [.142, -.028], [.112, -.052], [.08, .004], [.045, -.04], [.014, .022], [-.026, -.036], [-.062, .008], [-.098, -.046], [-.136, -.022]], .282, '#fffbd0', '#ffe25a');

  // ---- the snout, its nostrils, the brows that turn into horns, the eyes
  const SN = [[.225, .205, .034, .02], [.185, .272, .05, .036], [.14, .318, .056, .044], [.1, .35, .07, .044], [.07, .352, .076, .034], [.05, .325, .068, .02]];
  k.add(loft(SN.map(([y, z, w, h], i) => Array.from({ length: 8 }, (_, j) => { const a = (j + .5) / 8 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [c * w * (Math.abs(s) > .7 ? .8 : 1), y + s * h * (i > 2 ? .5 : .75), z + s * h * .85]; })), { caps: true, flat: true }), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(heat(.1 + (y - .05) * 5), nx, ny * .8, nz) });
  for (const s of [1, -1]) {
    k.add(k.turn([[.024, 0], [.031, .014], [.015, .023]], 6), { surface: TRIM, at: [s * .043, .092, .378], rot: [68, 0, s * -24], color: brass });
    k.add(k.turn([[.02, .02], [0, .016]], 6), { ...FIRE, at: [s * .043, .092, .378], rot: [68, 0, s * -24], color: '#ff7a10' });
    const B = [[.02, .162, .318], [.075, .168, .328], [.135, .194, .312], [.195, .23, .272], [.25, .284, .24], [.285, .355, .222], [.286, .435, .23]];
    k.add(k.tube(B.map(([x, y, z]) => [s * x, y, z]), u => (.018 + .028 * wave(0, .28, u)) * (1 - wave(.35, 1, u) * .95), 9, 6), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(y > .24 ? heat(1 - (y - .24) * 5.6) : heat(.45 + (y - .15) * 5), nx, ny, nz) });
    const eye = [[.052, .118], [.095, .1], [.145, .112], [.172, .142], [.176, .182], [.11, .16], [.062, .142]];
    k.add(new T.ShapeGeometry(new T.Shape((s > 0 ? eye : eye.map(([x, y]) => [-x, y]).reverse()).map(p => new T.Vector2(...p)))), { ...FIRE, at: [0, 0, .327], color: (x, y) => mix('#ff5a00', '#fff48a', wave(.1, .14, y)) });
    k.add(k.gem(.012), { surface: IRON, at: [s * .112, .134, .329], scale: [.5, 2.1, .5], rot: [0, 0, s * -20], color: '#140a1c' });
    // teeth of the upper jaw
    fang(s * .04, .066, .335, -.045, .015, 0); fang(s * .1, .074, .328, -.088, .024, s * .006); fang(s * .16, .048, .325, -.048, .016, s * .004);
    // gills: slots in the cheek with the fire behind them
    for (const [x, y, l] of [[.203, .088, .062], [.236, .078, .062]]) k.add(k.box(.014, l, .03, 0), { ...FIRE, at: [s * x, y, face(x, y) + .018], rot: [0, 0, s * 14], color: '#ff8a1c' });
    for (const [x, y] of [[.256, .0], [.222, -.085], [.13, -.137]]) k.add(k.turn([[.016, 0], [.011, .012], [0, .014]], 5), { surface: TRIM, at: [s * x, y, face(x, y) + .004], rot: [90, 0, 0], color: brass });
  }
}

function backAndFlue(k) {
  const { mix, loft, heat, lit, brass } = tools(k);
  // ---- the back plate
  // (it lies close: the Shift Lead's cape hangs a finger's breadth off his back)
  const rows = [[.262, [0, .168], [.1, .153], [.15, .125], [.186, .098]], [.2, [0, .182], [.1, .168], [.16, .142], [.208, .11]], [.1, [0, .194], [.11, .183], [.17, .155], [.224, .112]], [0, [0, .202], [.11, .19], [.17, .162], [.218, .118]], [-.09, [0, .182], [.1, .176], [.15, .155], [.19, .115]]];
  const spread = R => [...R.slice(1).reverse().map(([x, z]) => [-x, z]), ...R];
  k.add(loft(rows.map(([y, ...R]) => spread([...R, [R[3][0] + .004, .05]]).map(([x, z]) => [x, y, -z])), { open: true }), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(heat(.95 - .6 * wave(.13, .03, Math.hypot(x - .13, y - .2)) - .3 * wave(.0, -.09, y)), nx, ny, nz) });
  k.add(loft(spread([[0, .194], [.1, .185], [.16, .16], [.21, .122]]).map(([x, z]) => [[x, -.058, -z], [x, -.044, -z - .014], [x, -.03, -z]]), { flat: true, caps: true }), { surface: TRIM, color: brass });
  // ---- the collar, open at the throat, with a rolled brass lip
  const C = Array.from({ length: 11 }, (_, i) => { const a = (i / 10 * 2 - 1) * 128 * D, c = Math.cos(a), s = Math.sin(a); return [s * .185, .29 - .035 * wave(.2, -.6, c), -c * (c > 0 ? .172 : .3)]; });
  k.add(loft(C.map(([x, y, z]) => { const l = Math.hypot(x, z), q = [x / l, z / l], P = (r, h) => [x + q[0] * r, y + h, z + q[1] * r]; return [P(.045, -.05), P(.028, .018), P(.012, .02), P(.014, -.05)]; }), { flat: true, caps: true }), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(heat(.62 + (nx * nx + nz * nz) * .2), nx, ny, nz) });
  k.add(k.tube(C.map(([x, y, z]) => { const l = Math.hypot(x, z); return [x + x / l * .022, y + .021, z + z / l * .022]; }), .0145, 12, 4), { surface: TRIM, color: brass });
  for (const s of [1, -1]) k.add(k.ball(.026, 6, 4), { surface: TRIM, at: [s * .162, .272, .206], color: brass });
  // ---- straps: over the shoulder, and round the ribs
  for (const s of [1, -1]) {
    const bar = (pts, w) => k.add(loft(pts.map(([x, y, z, nx, ny]) => [[-w, 0], [-w * .8, 1], [w * .8, 1], [w, 0]].map(([a, b]) => nx === 0 ? [s * (x + a), y + b * .016 * ny, z] : [s * (x + b * .014), y + a, z])), { flat: true, caps: true }), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(heat(.8), nx, ny, nz) });
    bar([[.183, .268, .19, 0, 1], [.19, .318, .1, 0, 1], [.19, .33, 0, 0, 1], [.185, .3, -.1, 0, 1], [.17, .25, -.17, 0, 1]], .034);
    bar([[.262, -.02, .16, 1, 0], [.262, -.03, .05, 1, 0], [.25, -.04, -.06, 1, 0], [.215, -.045, -.15, 1, 0]], .032);
  }
  // ---- the flue
  const P = [[.12, .19, -.18], [.165, .235, -.245], [.225, .3, -.285], [.29, .4, -.29], [.3, .56, -.285]];
  k.add(k.tube(P, .048, 8, 7), { surface: IRON, color: (x, y, z, nx, ny, nz) => lit(heat(1.02 - (y - .19) * 2.4), nx, ny, nz) });
  const band = (at, r, rot, h = .02) => k.add(k.turn([[r - .008, -h], [r + .01, 0], [r - .008, h]], 8), { surface: TRIM, at, rot, color: brass });
  band([.137, .205, -.205], .056, [-58, 0, -40]); band([.262, .35, -.29], .05, [0, 0, -34]); band([.3, .558, -.285], .054, [0, 0, -3], .016);
  k.add(k.turn([[.1, 0], [.095, .016], [.04, .052], [.016, .06], [0, .092]], 8), { surface: IRON, at: [.302, .632, -.285], rot: [6, 0, -9], color: (x, y, z, nx, ny, nz) => lit(heat(.2 + (y - .63) * 9), nx, ny, nz) });
  k.add(k.turn([[.05, -.075], [.056, -.025], [.03, .008]], 6), { glow: 1.1, at: [.302, .632, -.285], color: (x, y) => mix('#fff2a0', '#ff6a10', wave(.57, .62, y)) });
  for (let i = 0; i < 3; i++) { const a = (i * 120 + 30) * D, x = .302 + Math.cos(a) * .058, z = -.285 + Math.sin(a) * .058; k.add(k.box(.014, .085, .014, 0), { surface: TRIM, at: [x, .595, z], rot: [0, -i * 120 - 30, 0], color: brass }); }
}

// ---- the lower jaw: it hangs from the corners of the mouth, and the dial is bolted to its chin
const JAW = [0, .0, .22];
function jaw(k) {
  const { T, mix, loft, heat, lit, brass, fang } = tools(k), M = { part: 'motion', surface: IRON };
  const R = [[.226, .016, .262, .5], [.222, -.022, .3, .8], [.188, -.075, .335, 1], [.115, -.112, .358, 1.1], [.045, -.124, .372, 1.25]], S = [...R, ...R.slice().reverse().map(([x, ...q]) => [-x, ...q])];
  k.add(loft(S.map(([x, y, z, f]) => [[.024, -.024], [.03, .004], [.018, .03], [-.004, .036], [-.045, .014], [-.066, -.022]].map(([dy, dz]) => [x * (1 + dz * .7), y + dy * f, z + dz * f])), { caps: true }), { ...M, color: (x, y, z, nx, ny, nz) => lit(heat(.02 + (-.055 - y + Math.abs(x) * .32) * 3.4), nx, ny * .8, nz) });
  for (const s of [1, -1]) {
    fang(s * .062, -.098, .372, .058, .017, 0, M); fang(s * .135, -.085, .352, .078, .022, s * .006, M); fang(s * .19, -.05, .33, .045, .015, s * .003, M);
    k.add(k.turn([[.036, 0], [.03, .018], [0, .024]], 7), { ...M, at: [s * .226, .012, .275], rot: [90, s * 28, 0], color: brass });
  }
  // the dial
  const G = [0, -.165, .408], O = { ...M, at: G, rot: [84, 0, 0] };
  k.add(k.turn([[.05, -.06], [.078, -.02], [.084, .004], [.072, .02], [.06, .006]], 12), { ...O, color: brass });
  k.add(k.turn([[.064, .008], [.04, .0085]], 18), { ...O, color: (x, y) => { const a = Math.atan2(y - G[1], x); return a > -.75 && a < .7 ? '#ff1f1f' : a > .7 && a < 1.7 ? '#ff9a1c' : '#fff0cc'; } });
  k.add(k.turn([[.041, .0085], [0, .009]], 9), { ...O, color: '#fff3d6' });
  k.add(k.plate([[-.024, -.009], [0, -.014], [.062, 0], [0, .014], [-.024, .009]], .008, 0), { ...M, at: [0, G[1] + .003, G[2] + .016], rot: [-12, 0, -46], color: '#1a1026' });
  k.add(k.gem(.018), { ...M, at: [0, G[1] + .004, G[2] + .02], color: brass });
}

// ---- two hoops of iron round the belly
function belly(k) {
  const { loft, heat, lit } = tools(k);
  for (const [y, r, t] of [[.075, .235, .75], [.012, .243, .95]]) {
    const row = (dy, dr) => Array.from({ length: 11 }, (_, i) => { const a = (i / 10 * 2 - 1) * 112 * D, c = Math.cos(a), s = Math.sin(a), e = v => Math.sign(v) * Math.abs(v) ** .8; return [e(s) * (r + dr), y + dy - .02 * (1 - Math.abs(s)), e(c) * (r + dr + .004)]; });
    k.add(loft([row(.034, -.02), row(.036, .002), row(-.03, .02), row(-.032, -.01)], { open: true }), { surface: IRON, color: (x, yy, z, nx, ny, nz) => lit(heat(t - wave(y - .01, y - .034, yy) * .35), nx, ny, nz) });
  }
}

export default {
  id: 'sg_900_plate', name: "Nine Hundred Degree Breastplate", base: 'plate_chest', slot: 'chest', cls: 'shift_lead',
  note: 'The cycle cannot be paused. Do not reach in for anything.',
  sky: 'ember',
  icon(K) {
    const { path, face, line, oval, star, group } = K, twin = body => body + group('translate(92 0) scale(-1 1)', body);
    const fang = (x, y, w, l) => path('M' + (x - w) + ' ' + y + 'L' + x + ' ' + (y + l) + ' ' + (x + w) + ' ' + y + 'Z', '#fff4d8', 1.7);
    return group('translate(12.3 12.5) scale(.82)',
      // the flue, with its lid
      path('M55 32Q62 25 61 11H73Q75 24 68 34Z', '#c2182e', 2.8) + face('M56.5 32Q60 29 61.5 24L72.5 25Q71 30 67 33Z', '#4a2aa0') + line('M70 13Q70.5 19 68.5 23', '#ff8a4a', 1.8) +
      path('M60.5 0H73.5V10H60.5Z', '#ffd84a', 2) + face('M63.5 9Q63 3 67 1Q71 3 70.5 9Z', '#fffbd8') + path('M58 9H76V14H58Z', 'gold', 2) + path('M53 2Q61 -3 65 -11H69Q73 -3 81 2Q67 5 53 2Z', '#7a35b8', 2.6) + line('M60 0Q65 -4 67 -8', '#e0a4ff', 1.6) +
      // the collar and the plate
      path('M22 34Q24 22 46 22Q68 22 70 34Z', '#1d1c4e', 2.6) + line('M24 31Q27 24.5 46 24.5Q65 24.5 68 31', '#ffc33a', 2.6) +
      path('M46 36L27 30 15 36Q10 46 9 58Q8 76 24 84Q46 92 68 84Q84 76 83 58Q82 46 77 36L65 30Z', '#4a2aa0', 3) + face('M46 84Q18 84 14 62Q22 48 46 46Q70 48 78 62Q74 84 46 84Z', '#a3206e') +
      twin(line('M15.5 50 13 58M20 48 17.5 55.5', '#ffb52e', 2.6)) +
      // the firebox
      path('M46 57Q62 57 74 62Q76 80 46 82Q16 80 18 62Q30 57 46 57Z', '#e8380c', 2.6) + face('M20 71 21 65 26 71 31 62 37 70 42 60 47 70 53 61 57 70 63 62 67 71 72 65 72 72Q66 81 46 81Q26 81 20 71Z', '#ffb01e') + face('M25 74 30 69 34 74 40 67 46 74 52 67 57 74 62 69 67 74Q60 80.5 46 80.5Q32 80.5 25 74Z', '#fffbc4') +
      twin(fang(25.5, 60.5, 3, 7.5) + fang(34.5, 58.5, 4, 12.5)) + fang(42.5, 58, 2.6, 6) + fang(49.5, 58, 2.6, 6) +
      // eyes, snout, brows
      twin(path('M21 41Q28 52 40 51Q41 47 37 44Z', '#ffe84a', 2.2) + face('M30.5 44.5 33.5 45.5 33 51 31 50Z', '#1a0b20')) +
      path('M42 34H50L55 52Q57 59 46 59.5Q35 59 37 52Z', '#d8303a', 2.4) + face('M43.5 35.5H48.5L49.5 45H42.5Z', '#6a36c0') + twin(oval(41.5, 54, 3, 2.5, 'gold', 1.5) + oval(41.5, 54, 1.2, 1, '#5a0a10', 0)) +
      twin(path('M43 44Q36 45 28 41Q13 35 12 22Q11 14 6 9Q19 12 22 23Q25 32 43 36Z', '#3b34b0', 2.8) + face('M12 13.5Q17.5 16 19.5 23Q15 21 13.5 19Q13.5 16 12 13.5Z', '#ff7a2a') + line('M21 28Q27 36 39 38.5', '#9a94ff', 1.8)) +
      // the jaw
      path('M8 60Q12 73 27 77Q46 81 65 77Q80 73 84 60Q90 82 68 89Q46 95 24 89Q2 82 8 60Z', '#d61f36', 3) + line('M10.5 69Q15 78 28 81Q46 84.5 64 81Q77 78 81.5 69', '#ff8a5a', 2) +
      twin(group('translate(0 156) scale(1 -1)', fang(20, 82.5, 2.8, 7) + fang(29, 79, 3.6, 10)) + oval(9.5, 61, 3.8, 3.8, 'gold', 2)) +
      // the dial, stuck past the end
      oval(46, 87, 11, 11, 'gold', 2.6) + oval(46, 87, 7.8, 7.8, '#fff3d2', 1.4) + face('M46 87 53.2 84.2A7.7 7.7 0 0 1 49.5 93.8Z', '#f01c1c') + line('M44 85 50.5 91.5', '#1a0b20', 2.8)) + star(11, 90, .7) + star(30, 17, .8);
  },
  wear: [
    { on: 'chest', build(k) { front(k); backAndFlue(k); jaw(k); return { pivot: JAW, animate({ t, walk, hit, power, pivot }) {
      const gasp = Math.max(0, Math.sin(t * 1.7)) ** 3 * .07, chew = walk * .05 * Math.abs(Math.sin(t * 9));
      pivot.rotation.set(gasp + chew + power * .3 + hit * .06 * Math.sin(t * 40), 0, 0);
    } }; } },
    { on: 'spine', build(k) { belly(k); return {}; } },
  ],
};
