// Count Coldcut's Slicer: a carving knife grown to a sword, on a deli slicer wearing the Count's high collar.
// The round blades (one each side of the long one) are the moving part; their frost swirl is what shows them turning.
const HUB = [0, 0.242, 0], R = 0.14;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The long blade, root to tip: [y, spine x, edge x, half thickness]
const BLADE = [[.15, -.055, .055, .022], [.30, -.06, .066, .024], [.40, -.062, .074, .024], [.48, -.063, .081, .0235], [.56, -.065, .086, .023], [.64, -.068, .089, .022],
  [.71, -.071, .087, .021], [.78, -.075, .077, .019], [.84, -.08, .058, .016], [.89, -.086, .03, .013], [.93, -.093, -.008, .008], [.965, -.102, -.096, .002]];
const at = y => { let i = 1; while (i < BLADE.length - 1 && BLADE[i][0] < y) i++; const a = BLADE[i - 1], b = BLADE[i], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * t); };

function build(k) {
  const T = k.THREE, mix = k.mix;
  // rings of points joined into a skin, closed at both ends, hard edged, always facing out
  const loft = rings => {
    const out = [], mid = r => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length, s[2] + p[2] / r.length], [0, 0, 0]), M = rings.map(mid);
    const tri = (a, b, c, m) => {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const d = n[0] * ((a[0] + b[0] + c[0]) / 3 - m[0]) + n[1] * ((a[1] + b[1] + c[1]) / 3 - m[1]) + n[2] * ((a[2] + b[2] + c[2]) / 3 - m[2]);
      out.push(...a, ...(d < 0 ? c : b), ...(d < 0 ? b : c));
    };
    for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], m = M[i].map((v, j) => (v + M[i + 1][j]) / 2); for (let j = 0; j < a.length; j++) { const n = (j + 1) % a.length; tri(a[j], a[n], b[n], m); tri(a[j], b[n], b[j], m); } }
    const all = mid(M); for (const [r, m] of [[rings[0], M[0]], [rings.at(-1), M.at(-1)]]) for (let j = 0; j < r.length; j++) tri(r[j], r[(j + 1) % r.length], m, all);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  };
  const hard = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
  const ICE = { surface: 'ice', glow: 0.34 };

  // ---- the long blade: pale steel, a wide ground bevel, blue in the hollow
  k.add(loft(BLADE.map(([y, s, e, t]) => { const w = e - s; return [[e, y, 0], [e - .16 * w, y, t * .34], [e - .46 * w, y, t], [s + .1 * w, y, t], [s, y, t * .5], [s, y, -t * .5], [s + .1 * w, y, -t], [e - .46 * w, y, -t], [e - .16 * w, y, -t * .34]]; })),
    { surface: 'iron', color: (x, y) => { const [, s, e] = at(y), u = (x - s) / Math.max(.004, e - s), c = u > .8 ? mix('#b4e0ff', '#ffffff', (u - .8) * 6) : u > .5 ? mix('#3d8ad6', '#b4e0ff', (u - .5) * 3.3) : mix('#6cb2ee', '#3d8ad6', u * 2); return c.lerp(new T.Color('#143a86'), .6 * (1 - wave(.32, .5, y))); } });
  // the dimples of a slicing knife, down the bevel
  for (let i = 0; i < 5; i++) for (const f of [1, -1]) {
    const y = .5 + i * .074, [, s, e, t] = at(y), w = e - s, cx = e - .29 * w, tilt = Math.atan2(t * .66, w * .3) * 57.3;
    k.add(hard(new T.CylinderGeometry(.55, 1, 1, 9)), { surface: 'iron', at: [cx, y, f * t * .69], rot: [90, f * tilt, 0].map((v, j) => j === 0 ? v * f : v), scale: [w * .105, .004, .029], color: (x, yy) => mix('#1b56b0', '#8fd6ff', (y - yy) / .05 + .5) });
  }
  // ice taken hold of the back of it
  const jag = [.52, .3, .46, .22, .42, .27, .38, .2, .33, .22, .3, .12], ys = [.33, .4, .455, .5, .555, .6, .66, .705, .76, .81, .87, .945];
  k.add(loft(ys.map((y, i) => { const [, s, e, t] = at(y), w = e - s, end = i === ys.length - 1 ? .25 : 1, b = (.013 + .006 * Math.sin(i * 2.4)) * end, z = t + .0065 * end + .002 * Math.sin(i * 1.7), x = s + jag[i] * w; return [[x, y, t * .7], [x - .3 * jag[i] * w, y, z], [s, y, z * .92], [s - b, y, 0], [s, y, -z * .92], [x - .3 * jag[i] * w, y, -z], [x, y, -t * .7]]; })),
    { ...ICE, color: (x, y, z, nx) => { const u = (x - at(y)[1]) / .06; return mix(mix('#2f86dc', '#8fe0ff', wave(.3, .9, y)), '#f2fdff', Math.max(wave(.55, 1, u), nx < -.6 ? .55 : 0)); } });
  const shard = (x, y, z, h, r, rz, rx = 0, o = {}) => k.add(hard(k.turn([[r * .55, 0], [r, h * .22], [r * .72, h * .7], [0, h]], 5)), { ...ICE, at: [x, y, z], rot: [rx, 0, rz], color: (a, b, c, nx, ny) => mix(mix('#1c62c0', '#7fdcff', Math.hypot(a - x, b - y, c - z) / h * 1.3), '#ffffff', Math.max(0, wave(.6, 1, Math.hypot(a - x, b - y, c - z) / h), ny * .5)), ...o });
  for (const [y, h, r, rz, rx] of [[.385, .1, .021, 56, 8], [.44, .15, .027, 40, -7], [.53, .085, .019, 52, 14], [.585, .135, .025, 36, 6], [.69, .08, .018, 48, -12], [.745, .11, .021, 31, 7]]) shard(at(y)[1] + .008, y, rx * .0006, h, r, rz, rx);

  // ---- the round blades: scalloped, with frost blown into a swirl
  const face = [[.044, .010], [.064, .004], [.08, .004], [.098, .004], [.103, .010], [R, 0], [.1, -.006]], N = 30, TWIST = 11;
  const disc = f => {
    const p = [], pt = (i, j) => { const [r, z] = face[i], a = j / N * Math.PI * 2 - TWIST * r, q = i === 5 ? r - .009 * (j % 2) : r; return [HUB[0] + Math.cos(a) * q, HUB[1] + Math.sin(a) * q, f * (.034 + z)]; };
    for (let i = 0; i < face.length - 1; i++) for (let j = 0; j < N; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1); for (const q of f > 0 ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]]) p.push(...q.flat()); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  };
  for (const f of [1, -1]) {
    k.add(disc(f), { part: 'motion', color: (x, y) => { const dx = x - HUB[0], dy = y - HUB[1], r = Math.hypot(dx, dy); if (r > .12) return '#ffffff'; if (r > .101) return '#8fc4ee'; const s = Math.sin((Math.atan2(dy, dx) + TWIST * r) * 5 - .3); return mix(mix('#0f3f9a', '#e2f8ff', s * 1.6 + .5), '#0d2a66', r < .05 ? .6 : 0); } });
    const cap = (prof, n, color) => k.add(k.turn(prof, n), { part: 'motion', at: [HUB[0], HUB[1], f * .044], rot: [f * 90, 0, 0], color });
    cap([[.047, 0], [.047, .008], [.04, .014], [.028, .016]], 18, (x, y, z) => mix('#7c93ad', '#ffffff', (y - HUB[1]) * 9 + .55));
    cap([[.031, .012], [.031, .021], [.024, .027], [0, .027]], 6, (x, y) => mix('#b5641c', '#ffeeb0', (y - HUB[1]) * 16 + .5));      // the nut
  }

  // ---- the machine: cream enamel body, the Count's red collar standing up each side
  const cream = (x, y, z, nx, ny) => mix(mix('#b98a58', '#fff0cf', wave(.085, .135, y)), '#ffffff', Math.max(0, ny) * .5);
  k.add(k.plate([[-.055, .082], [.055, .082], [.092, .098], [.112, .13], [.108, .165], [.085, .178], [.045, .163], [0, .158], [-.045, .163], [-.085, .178], [-.108, .165], [-.112, .13], [-.092, .098]], .118, .014), { surface: 'paint_worn', color: cream });
  for (const s of [1, -1]) {
    // [inner x, y, outer x, y]: each wing is a ridged leaf, dark in the fold, bright along its inner edge
    const wing = [[.07, .15, .075, .097], [.11, .162, .128, .104], [.137, .186, .17, .13], [.156, .222, .206, .172], [.166, .262, .226, .228], [.174, .31, .236, .295], [.199, .372, .256, .368], [.268, .458, .284, .452]];
    k.add(loft(wing.map(([a, b, c, d], i) => { const p = q => [(a + (c - a) * q) * s, b + (d - b) * q], z = [.036, .04, .043, .043, .04, .035, .027, .012][i]; return [[...p(0), z * .3], [...p(.3), z * .62], [...p(.62), z], [...p(1), z * .8], [...p(1), -z * .8], [...p(.62), -z], [...p(.3), -z * .62], [...p(0), -z * .3]]; })),
      { surface: 'paint_worn', color: (x, y, z) => { const lip = wave(.02, .008, Math.abs(z)), fold = wave(.018, .03, Math.abs(z)); return mix(mix(mix('#5a041c', '#d4142a', wave(.1, .28, y)), '#ff4b36', wave(.26, .44, y)), '#ffb08c', lip * .75).lerp(new T.Color('#ff5a40'), fold * .25); } });
    // cream piping up the outer edge, gold tip
    k.add(k.tube([[.09, .096, 0], [.135, .102, 0], [.196, .146, 0], [.229, .215, 0], [.239, .3, 0], [.284, .458, 0]].map(p => [p[0] * s, p[1], 0]), u => .022 - .011 * u, 10, 6), { surface: 'paint_worn', color: (x, y) => mix('#c79a62', '#fff3d6', wave(.09, .3, y)) });
    k.add(k.gem(.016), { surface: 'gold', color: '#ffe9a0', at: [.287 * s, .468, 0], rot: [0, 0, -16 * s], scale: [1.1, 1.7, 1.1] });
    for (const f of [1, -1]) {
      for (const [x, y, r] of [[.09, .143, .013], [.186, .194, .012], [.21, .292, .01]]) k.add(k.turn([[r, 0], [r * .8, .008], [0, .012]], 7), { surface: 'iron', at: [x * s, y, f * (x < .1 ? .057 : y < .25 ? .04 : .033)], rot: [f * 90, 0, 0], color: (a, b) => mix('#6f8aa8', '#ffffff', (b - y) / r * .5 + .6) });
    }
    // icicles off the collar
    for (const [x, y, h, r] of [[.122, .102, .07, .013], [.16, .122, .12, .018], [.2, .158, .08, .014]]) k.add(hard(k.turn([[0, -h], [r * .45, -h * .55], [r, -h * .08], [r * .7, .012]], 6)), { ...ICE, at: [x * s, y, .004 * s], color: (a, b) => mix('#e8fbff', '#4fb4f4', (b - (y - h)) / h) });
  }
  // a chrome band and thumb switch on each face of the body
  for (const f of [1, -1]) {
    k.add(k.plate([[-.062, .1], [.062, .1], [.07, .112], [.062, .124], [-.062, .124], [-.07, .112]], .012, .004), { surface: 'iron', at: [0, 0, f * .06], color: (x, y) => mix('#6b87a8', '#f7fdff', (y - .1) * 42) });
    k.add(k.box(.03, .012, .012, .003), { surface: 'paint_worn', at: [0, .112, f * .068], color: (x, y) => mix('#9a0c1e', '#ff4a3c', (y - .106) * 80) });
  }

  // ---- grip, and the slicer's thickness dial for a pommel
  const coil = []; for (let i = 0; i <= 12; i++) coil.push([i % 2 ? .0255 : .0215, -.112 + i * .0165]);
  k.add(k.turn(coil, 9), { surface: 'leather', color: (x, y, z) => mix('#16264f', '#4a74b8', (Math.hypot(x, z) - .021) * 230) });
  k.add(k.turn([[.02, -.13], [.031, -.124], [.033, -.112], [.026, -.1]], 10), { surface: 'gold', color: (x, y) => mix('#9c4d16', '#ffe08a', (y + .13) * 32) });
  const cog = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 4 < 2 ? .054 : .047; cog.push([Math.cos(a) * r, Math.sin(a) * r]); }
  k.add(k.plate(cog, .05, .007), { surface: 'iron', at: [0, -.172, 0], color: (x, y, z, nx, ny) => mix('#47658c', '#eef8ff', (y + .226) * 8 + ny * .2) });
  for (const f of [1, -1]) {
    k.add(k.turn([[.04, 0], [.038, .006], [.0, .009]], 14), { surface: 'paint_worn', at: [0, -.172, f * .024], rot: [f * 90, 0, 0], color: (x, y) => mix('#e2bd84', '#fff6de', (y + .21) * 14) });
    k.add(k.plate([[-.006, -.026], [.006, -.026], [.008, .012], [0, .03], [-.008, .012]], .01, .003), { surface: 'paint_worn', at: [0, -.172, f * .034], rot: [0, 0, -35], color: '#d8182a' });
  }
  return { pivot: HUB, animate({ t, power, pivot }) { pivot.rotation.z = -t * 7 - power * 2.4; const s = 1 + power * .07; pivot.scale.set(s, s, 1); } };
}

export default {
  id: 'sg_coldcut_slicer', name: "Count Coldcut's Slicer", base: 'sword', slot: 'main_hand', cls: 'shift_lead',
  note: 'By the slice, by the pound, by the visitor.',
  hold: { turn: -90, tilt: 0 },
  sky: 'orchid', icon: K => {
    const { path, face, line, oval, gem, star, repeat, mirror, group } = K;
    return group('translate(16 22) scale(.7) rotate(48 50 50)',
      // grip and dial
      path('M45.5 80H54.5V99H45.5Z', '#2b4c92', 2.2) + repeat(4, i => line('M46.5 ' + (87 + i * 3.6) + ' 53.5 ' + (84.5 + i * 3.6), '#0f1f4a', 1.8)) + path('M43 97H57V101H43Z', 'gold') +
      repeat(8, i => group('rotate(' + i * 45 + ' 50 108)', path('M46.4 96H53.6V104H46.4Z', '#b9dcf6', 1.8))) + oval(50, 108, 7.6, 7.6, '#fff0d2', 1.6) + path('M50 102.4 52.4 107 51.6 113H48.4L47.6 107Z', '#e8202c', .9) +
      // the long blade, ice up its back
      path('M38 58 36 4Q34 -14 26 -27Q53 -20 62 -2Q67 20 61 58Z', 'steel', 3) + face('M53 58 55 8Q50 -11 30 -25Q53 -18 60.5 -1Q65 20 59.5 58Z', 'edge') +
      repeat(4, i => oval(55.5 - (i === 3 ? 1.5 : 0), 33 - i * 12, 2.1, 4, '#3f86cf', .9)) +
      path('M38 58 34 46 25 38 35 37 34 25 24 14 35 16 33 3 25 -8 33 -8 26 -27 38 -11 42 5 39 14 45 22 40 31 47 40 42 48 46 58Z', 'azure', 2.2) +
      face('M36 52 34 40 28 39 36 39 35 25 28 17 36 19 35 3 29 -6 35 -6 30 -20 38 -7 39 8 36 16 39 24 37 33 41 42Z', '#ffffffb0') +
      // icicles, the collar
      mirror(path('M27 71 29.5 85 33 74Z M34 77 37.5 95 41 79Z', '#c8f4ff', 1.5) +
        path('M41 81Q22 80 19 58Q17 46 8 29Q24 35 28 47Q30 69 43 73Z', '#ffeccb', 2.8) + path('M41 77Q26 75 24 58Q22 46 14.5 35.5Q25 40 28.5 50Q31 69 43 72Z', 'velvet', 1.2) + face('M24 57Q22 46 15 36Q23 41 26 50L27 60Z', '#ffb08a99') + path('M8 23 11.5 29 8 34 4.5 29Z', 'gold', 1.6)) +
      // the round blade
      path(repeat(20, i => { const a = i * Math.PI / 10, b = a + .22, q = (t, r) => (50 + Math.cos(t) * r).toFixed(1) + ' ' + (57 + Math.sin(t) * r).toFixed(1); return (i ? 'L' : 'M') + q(a, 20.5) + 'L' + q(b, 17.6); }) + 'Z', '#f6fdff', 2.6) +
      oval(50, 57, 14.4, 14.4, '#2b62b8', 1.5) + repeat(5, i => group('rotate(' + i * 72 + ' 50 57)', face('M50 57Q47 48 53 43Q60.5 44.5 62.5 50.5Q55 49 50 57Z', '#d2f4ff'))) +
      oval(50, 57, 7, 7, 'steel', 1.6) + path('M50 52.6 53.8 54.8V59.2L50 61.4 46.2 59.2V54.8Z', 'gold', 1.4) +
      // the machine
      path('M31 68Q40 75 50 75Q60 75 69 68L72 74 66 83H34L28 74Z', '#fff0d2', 2.8) + face('M28.8 74.5 34.6 82H65.4L71.2 74.5Q50 84 28.8 74.5Z', '#d9a871') + path('M39 77H61V80.5H39Z', 'steel', 1.1) + path('M46.5 77H53.5V80.5H46.5Z', '#e8202c', 1) + oval(34.5, 75, 1.7, 1.7, 'steel', .9) + oval(65.5, 75, 1.7, 1.7, 'steel', .9)) +
      star(88, 60, .8) + star(22, 56, .6);
  },
  build,
};
