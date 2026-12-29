// What the Count wore to dinner: winter itself, sliced thin and fanned round the body like cold cuts on a platter, each slice blue
// ice with its rind of pink. A Count's high collar, lined with ham; an ermine roll under it; a rose folded out of the best slices,
// that turns like the blade of a slicer and opens at a blow; two meat hooks to hold it all up, and a chop's paper frill on each arm.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sum = (...l) => [0, 1, 2].map(i => l.reduce((s, [v, k]) => s + v[i] * k, 0));

// ---- the body under the slices: by height, half width, front and back. a goes round it: 0 at the front, + to the left, PI behind
const TRUNK = [[-.26, .288, .262, .204], [-.1, .28, .252, .194], [.05, .282, .25, .172], [.13, .282, .246, .17], [.22, .265, .218, .165], [.31, .2, .165, .14]];
const HIPS = [[-.24, .312, .272, .25], [-.1, .3, .255, .232], [.08, .278, .228, .205]];      // as wide as the widest who wears it: not fitted
const ARM = [[-.24, .125, .125, .125], [-.1, .118, .118, .118], [.1, .108, .108, .108]];
const skin = (rows, e = .86) => (a, y) => {
  let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const t = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), [, w, f, b] = rows[i].map((v, j) => v + (rows[i + 1][j] - v) * t);
  const s = Math.sin(a), c = Math.cos(a), q = x => Math.sign(x) * Math.abs(x) ** e; return [q(s) * w, y, q(c) * (c > 0 ? f : b)];
};

function counter(k) {
  const T = k.THREE, { mix } = k;
  // triangles with a tag at each corner, and a colour that is told the tag: crisp rinds
  const add = (tri, color, o) => { const p = [], L = []; for (const c of tri) { p.push(...c[0]); L.push(c[1]); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (o.smooth) smooth(g); else g.computeVertexNormals(); let n = 0; const { smooth: _, ...rest } = o; k.add(g, { surface: 'ice', ...rest, color: (...q) => color(L[n++], ...q) }); };
  const smooth = g => { g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, m = new Map(), key = i => [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e4)).join(); for (let i = 0; i < P.count; i++) { const q = m.get(key(i)) || [0, 0, 0]; q[0] += N.getX(i); q[1] += N.getY(i); q[2] += N.getZ(i); m.set(key(i), q); } for (let i = 0; i < P.count; i++) N.setXYZ(i, ...unit(m.get(key(i)))); };
  // a slice laid on a body: R big, at angle a and height y. It leans out to its lower edge and, like a dealt card, to one side
  const RIM = [0, 27, 54, 83, 128, 232, 277, 306, 333].map(d => (d - 90) * Math.PI / 180), SEG = RIM.length, BACK = 4;      // from the lowest point round; BACK: the hidden top
  const slice = (on, a0, y0, R, { lift = .012, tilt = .22, fan = .1, seed = 0, wide = 1, dark = 0, o = {} } = {}) => {
    const e = .02, rho = Math.hypot(...sub(on(a0 + e, y0), on(a0 - e, y0))) / (2 * e), at = (x, y, up) => { const a = a0 + x / rho, p = on(a, y0 + y), n = unit(cross(sub(on(a + e, y0 + y), on(a - e, y0 + y)), sub(on(a, y0 + y + e), on(a, y0 + y - e)))); return sum([p, 1], [n, lift + up + tilt * (R - y) * .5 + fan * x]); };
    const ring = (f, up) => Array.from({ length: SEG }, (_, i) => { const q = RIM[i], r = R * f * (1 + .035 * hash(i, seed) + .05 * Math.cos(2 * q + seed)); const s = Math.sin(q); return at(Math.cos(q) * r * wide, s * r * (s > 0 ? .68 : 1), up - (i > 2 && i < SEG - 2 ? .011 : 0)); });
    const mid = at(0, 0, .006), A = ring(.8, .003), B = ring(1, 0), C = ring(.97, -.014), tri = [];
    for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; if (i !== BACK) tri.push([mid, 0], [A[i], 1], [A[j], 1]); if (i !== BACK && i !== 3 && i !== 5) tri.push([A[i], 2], [B[i], 3], [A[j], 2], [A[j], 2], [B[i], 3], [B[j], 3]); if (i < 2 || i > 6) tri.push([B[i], 4], [C[i], 4], [B[j], 4], [B[j], 4], [C[i], 4], [C[j], 4]); }
    const cool = hash(seed, 5) * .5 + .5;
    add(tri, (t, x, y) => { const v = wave(y0 + R * .5, y0 - R * .35, y); return mix(t === 0 ? (seed % 4 ? mix('#1764d8', '#35a2f4', cool) : new T.Color('#ff6d9c')) : t === 1 ? '#bfeaff' : t === 2 ? '#ff6f9d' : t === 3 ? '#e02660' : '#ffa3b8', '#1a3796', .85 * (1 - v) + dark); }, { smooth: 1, ...o });
  };
  return { add, smooth, slice, mix };
}

function hauberk(k) {
  const { add, slice, mix } = counter(k), on = skin(TRUNK);
  // rows, the hem first: each lies over the one below
  const row = (n, y, R, off, o = {}, keep = () => 1) => { for (let i = 0; i < n; i++) { const a = ((i + off) / n * 2 - 1) * Math.PI; if (keep(Math.abs(a))) slice(on, a, y + .008 * hash(i, y * 50) + (y > .2 && Math.abs(a) > 2 ? .022 : 0), R, { seed: i + Math.round(y * 90) + 40, ...o }); } };
  row(10, -.182, .108, .5, { lift: .006 }); row(10, -.07, .112, 0, { lift: .012 }); row(10, .035, .108, .5, { lift: .018 }); row(10, .13, .108, 0, { lift: .023 }, a => a < 1.3 || a > 1.8);
  row(10, .222, .1, .5, { lift: .023 }, a => a < 1 || a > 2.1);
  // the blue-black coat under them
  const N = 14, ys = [-.255, .05, .2, .31], tri = [], q = (i, j) => { const p = on(i / N * Math.PI * 2, ys[j]); return [j ? p : [p[0] * .98, p[1], p[2] * .985], j]; };
  for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const s = Math.abs(Math.sin((i + .5) / N * Math.PI * 2)); if (j === 1 && s > .93) continue; if (j === 2 && s > .8) continue; tri.push(q(i, j), q(i + 1, j), q(i, j + 1), q(i, j + 1), q(i + 1, j), q(i + 1, j + 1)); }
  add(tri, () => '#1c2a6b', { smooth: 1 });

  // ---- the high collar: ham inside, ice outside, its points at the jaw
  for (const s of [1, -1]) {
    const M = 6, at = (u, v, w) => { const a = .97 + u * (Math.PI - .97), tip = 1 - wave(0, .75, u), h = .1 + .13 * tip, out = .185 + v * (.055 + .085 * tip) + w; return [s * Math.sin(a) * out * 1.12, .295 + .045 * wave(0, .5, u) + v * h, Math.cos(a) * (out * .95) - .012 - v * .03 * tip]; };
    const V = [0, .8, 1], t = []; const put = (a, b, c, d, f) => (f ? t.push(a, b, c, c, b, d) : t.push(a, c, b, b, c, d));
    for (let j = 0; j < 2; j++) for (let i = 0; i < M; i++) for (const w of [0, 1]) { const P = (x, y) => [at(x / M, V[y], w ? .008 : -.006), (w ? 10 : 0) + j * 2 + (y - j)]; put(P(i, j), P(i + 1, j), P(i, j + 1), P(i + 1, j + 1), (w === 1) === (s > 0)); }
    for (let i = 0; i < M; i++) { const P = (x, w) => [at(x / M, 1, w ? .008 : -.006), 20]; put(P(i, 1), P(i + 1, 1), P(i, 0), P(i + 1, 0), s > 0); }
    { const P = (j, w) => [at(0, V[j], w ? .008 : -.006), 20]; for (let j = 0; j < 2; j++) put(P(j, 0), P(j, 1), P(j + 1, 0), P(j + 1, 1), s > 0); }
    add(t, (c, x, y, z) => c === 20 ? '#ffd9e2' : c >= 10 ? [mix('#1f4fb8', '#2a7fe6', .5), '#c9f3ff', '#ff6f9d', '#ff3f78'][c - 10] : ['#8d123f', '#ff5b86', '#fff1ee', '#ffffff'][c], {});
  }

  // ---- the ermine: a fat roll round the neck, down to the rose
  const E = [[0, .175, .272], [.075, .225, .245], [.145, .285, .175], [.185, .322, .06], [.17, .335, -.06], [.1, .335, -.145], [0, .33, -.17]], loop = [...E, ...E.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z])]; loop.push(loop[0]);
  k.add(k.bend(k.tube(loop, u => .045 + .006 * Math.sin(u * 60), 17, 5), v => v), { surface: 'fur', color: (x, y, z, nx, ny, nz) => mix('#8fa0dc', '#fffdf4', wave(-.75, .35, ny + .35 * nz * Math.sign(z))) });

  // its black tails
  const path = new k.THREE.CatmullRomCurve3(loop.map(p => new k.THREE.Vector3(...p))), tail = [];
  for (const u of [.065, .19, .43, .57, .81, .935]) { const c = path.getPointAt(u).toArray(), d = path.getTangentAt(u).toArray(), n = unit([c[0], 0, c[2] * 1.4]), up = [0, 1, 0], b = sum([c, 1], [n, .034], [up, .03]), w = .02, p = [sum([b, 1], [d, w]), sum([b, 1], [d, -w]), sum([b, 1], [n, .024], [up, -.018]), sum([b, 1], [n, .03], [up, -.092])]; tail.push([p[0], 0], [p[2], 0], [p[1], 0], [p[0], 0], [p[3], 0], [p[2], 0], [p[2], 0], [p[3], 0], [p[1], 0]); }
  add(tail, () => '#241a48', {});

  // ---- two meat hooks, over the fur and through the slices
  for (const s of [1, -1]) k.add(k.tube([[s * .112, .25, .235], [s * .122, .238, .3], [s * .124, .165, .312], [s * .128, .1, .327], [s * .155, .068, .345], [s * .188, .088, .347], [s * .193, .13, .34]], u => .0155 * (1 - .85 * wave(.75, 1, u)), 8, 4), { surface: 'ice', color: (x, y, z, nx, ny, nz) => mix('#33457c', '#e6f1ff', .3 + .45 * ny + .3 * nz) });
}

// the dark coat again at the waist, which shows when he leans back
const WAIST = [[-.135, .222, .213, .222], [.07, .226, .224, .2]];
function waist(k) { const { add } = counter(k), on = skin(WAIST, .8), N = 12, t = [], q = (i, y) => [on(i / N * Math.PI * 2, y), 0]; for (let i = 0; i < N; i++) t.push(q(i, -.135), q(i + 1, -.135), q(i, .07), q(i, .07), q(i + 1, -.135), q(i + 1, .07)); add(t, (c, x, y) => k.mix('#12194a', '#2a3f94', wave(.06, -.1, y)), { smooth: 1 }); }

function rose(k) {
  const { add, mix } = counter(k), t = [], M = { part: 'motion' };
  const petal = (a, r0, r1, z0, z1, w, id) => { const at = (u, v) => { const q = a + (u - .5) * w * (1 - .25 * v * v), r = r0 + (r1 - r0) * v ** .8; const e = 1 - .09 * v * (u * 2 - 1) ** 2 - .1 * v * (u - .5); return [Math.sin(q) * r * e, Math.cos(q) * r * e, z0 - (u - .5) * .022 * v + (z1 - z0) * v - .016 * wave(.7, 1, v) * (u === .5 ? 1.4 : 1)]; }, V = [0, .78, 1]; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const P = (x, y) => [at(x / 2, V[y]), id * 10 + j * 2 + y - j]; t.push(P(i, j + 1), P(i, j), P(i + 1, j + 1), P(i, j), P(i + 1, j), P(i + 1, j + 1)); } };
  for (let i = 0; i < 5; i++) petal(i * 1.257, .03, .092, 0, .014, 1.6, 0);
  for (let i = 0; i < 4; i++) petal(i * 1.571 + .5, .022, .064, .012, .04, 1.9, 1);
  for (let i = 0; i < 3; i++) petal(i * 2.094 + .2, .006, .036, .03, .062, 2.4, 2);
  add(t, c => [['#7d0c38', '#f0386c', '#ffd3dc', '#ffffff'], ['#6e0a34', '#e02c60', '#ffc2d0', '#ffffff'], ['#5c0830', '#c81f55', '#ffb0c4', '#fff4f4']][Math.floor(c / 10)][c % 10], M);
}

function skirt(k) { const { slice } = counter(k), on = skin(HIPS, 1); for (let i = 0; i < 10; i++) slice(on, (i / 10 * 2 - 1) * Math.PI, -.035, .125, { seed: i + 41, tilt: .16, lift: .008 }); }

function sleeve(k) {
  const { add, slice, mix } = counter(k), on = skin(ARM, 1);
  for (const [a, i] of [[.7, 0], [2.35, 1]]) slice(on, a, -.045, .108, { seed: 61 + i, lift: .004, tilt: .2 });
  const N = 16, t = [], P = (i, j) => { const q = i / N * Math.PI * 2, r = [.112, .122, .15][j] + (i % 2 ? .012 * j : 0); return [[Math.sin(q) * r, [-.125, -.165, -.215][j] + (j === 2 && i % 2 ? .012 : 0), Math.cos(q) * r], j * 2 + i % 2]; };
  for (let j = 0; j < 2; j++) for (let i = 0; i < N; i++) t.push(P(i, j + 1), P(i + 1, j + 1), P(i, j), P(i, j), P(i + 1, j + 1), P(i + 1, j));
  add(t, c => ['#c23a5c', '#ff6f8f', '#e9dcc6', '#fff8e8', '#cfc6dc', '#ffffff'][c], {});
}

export default {
  id: 'sg_sliced_winter', name: "Hauberk of Sliced Winter", base: 'mail_chest', slot: 'chest', cls: 'mender',
  note: 'Cut thin, worn thick. Keep refrigerated.',
  sky: 'ocean',
  icon(K) {
    const { path, face, line, oval, repeat, star, group, mirror } = K, PINK = '#ff3f78', D = 'M-13 -7Q-14 13 0 14Q14 13 13 -7Q0 -13 -13 -7Z';
    const slice = (x, y, k = 1, ham = 0, a = 0) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + k + ')', path(D, PINK, 2.5) + face('M-10.2 -7Q-11 10.2 0 10.8Q11 10.2 10.2 -7Z', '#e9fbff') + face('M-8 -8Q-8.4 7.6 0 8.2Q8.4 7.6 8 -8Z', ham ? '#ff9fc0' : '#4fb4fa') + face('M-8 -8Q-8.4 1 -6 4Q0 -2 8 -3V-8Z', ham ? '#d94f88' : '#1c5fcf'));
    const frill = 'M5 58 1.5 69 7 67 9.5 73 14 68.5 18 73.5 21 68 26 70 26 58Z', fur = 'M24 25Q31 46 50 55Q69 46 76 25';
    return group('translate(0 1.5)', // the collar, ham inside, and the dark of the neck
      path('M27 38 17 5Q33 15 50 15Q67 15 83 5L73 38Z', '#fff0f4', 3) + face('M30 36 21.5 10.5Q35 18.5 50 18.5Q65 18.5 78.5 10.5L70 36Z', PINK) +
      // the sleeves and their paper frills
      mirror(path(frill, '#fffaf0', 2.4) + line('M8.5 62 9 67M15 63 15.5 68M21 62 21 66', '#d8b9a0', 1.5) + slice(15, 49, 1, 0, 10)) +
      // the slices, hem first
      slice(31, 80, 1) + slice(50, 81.5, 1, 1) + slice(69, 80, 1) + slice(40.5, 68, 1.02, 0) + slice(59.5, 68, 1.02) + slice(29, 57, 1.02, 1) + slice(50, 58, 1.02) + slice(71, 57, 1.02) + slice(33, 43, .95) + slice(67, 43, .95, 1) +
      // the ermine
      face('M24 25Q50 32 76 25Q69 46 50 55Q31 46 24 25Z', '#c81e58') + face('M29 35Q50 41 71 35Q65 47 50 55Q35 47 29 35Z', '#8a1040') + line('M27 27.5Q50 34 73 27.5', '#ffd0dd', 1.8) + line(fur, K.ink, 13) + line(fur, '#ffffff', 8.4) + mirror(line('M25.5 30.5 26.3 34M31.5 41.5 33.6 44.4M40.5 49.5 43.3 51.4', '#241a48', 2.8)) +
      // the rose
      group('translate(50 57) scale(.92)', path(Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3, p = (q, r) => (Math.sin(q) * r).toFixed(1) + ' ' + (-Math.cos(q) * r).toFixed(1); return (i ? '' : 'M' + p(a, 11)) + 'Q' + p(a + .25, 16) + ' ' + p(a + .62, 14) + 'T' + p(a + 1.047, 11); }).join('') + 'Z', '#ff2f66', 2.8) + oval(0, 0, 8.4, 8.4, '#ffd9e4', 0) + oval(.6, .5, 7, 7, '#d3164f', 0) + line('M4.6 -1.5Q3 -5 -1 -4.4Q-5 -3 -4 1Q-2.4 4.6 1.4 3.4Q3.6 2 2 0Q.6 -1.4 -.8 .2', '#ffe3ea', 1.8))) + star(90, 36, .8) + star(12, 86, .7);
  },
  wear: [
    { on: 'chest', build(k) { hauberk(k); return {}; } },
    { on: 'chest', at: [0, .15, .315], build(k) { rose(k); return { pivot: [0, 0, 0], animate({ t, hit, power, pivot }) { pivot.rotation.set(-.12, 0, -t * .35 - hit * 2.2); const s = 1 + .03 * Math.sin(t * 1.6) + .28 * power; pivot.scale.set(s, s, 1 + .3 * power); } }; } },
    { on: 'spine', build(k) { waist(k); return {}; } },
    { on: 'hips', fit: false, build(k) { skirt(k); return {}; } },
    { on: 'upperarm_L', build(k) { sleeve(k); return {}; } },
  ],
};
