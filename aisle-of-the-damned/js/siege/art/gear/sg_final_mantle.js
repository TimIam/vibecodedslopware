// Mantle of the Final Reduction: what the rook wears to a sale. A half cape of its feathers, and behind the neck they stand up and
// spread like a peacock's, only that every eye in the fan is a price tag. Two gold quills pin it shut and hold the newest price.
// It is the cloth of the bow Ninety Percent Off (sg_ninety_off.js): the same feathers, the same red tag.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const sum = (...l) => [0, 1, 2].map(i => l.reduce((s, [v, k]) => s + v[i] * k, 0)), sub = (a, b) => sum([a, 1], [b, -1]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const DARK = '#100f36', CREAM = '#fff3da';
const INKY = { root: DARK, mid: '#191a66', tip: '#0f7db2', rim: '#4cc8ea' }, PLUM = { root: '#140e3c', mid: '#2a1878', tip: '#5b27c8', rim: '#a374f5' }, GILT = { root: '#c4631a', mid: '#ffb52e', tip: '#ffe27a', rim: '#fff6c8' };

function tailor(k) {
  const { mix, THREE: T } = k;
  // corners in threes, each with its own colour; shine is a painted top light, shade the dark below
  const sew = (tris, surface, shine = 0, shade = .3) => {
    const g = new T.BufferGeometry(); let i = 0; g.setAttribute('position', new T.Float32BufferAttribute(tris.flatMap(c => c[0]), 3)); g.computeVertexNormals();
    k.add(g, { surface, color: (x, y, z, nx, ny) => { const c = mix(tris[i++][1], '#0b0726', shade * clamp(-ny)); return ny > 0 ? c.lerp(new T.Color('#ffffff'), shine * ny) : c; } });
  };
  // a feather from `at` along `dir` with its face to `face`: a ridge on top, and one below when it is seen from both sides
  const ROWS = [[0, .5], [.42, 1], [.82, .74], [1, 0]], FINE = [[0, .34], [.34, .82], [.68, 1], [.9, .72], [1, 0]];
  const feather = ({ at, dir, face, L, W, thick = .014, curl = 0, sweep = 0, dye = INKY, both = false, quill = 0, stem = null, surface = 'feather', shade = 0 }) => {
    const d = unit(dir), n = unit(sum([face, 1], [d, -dot(face, d)])), w = cross(n, d), out = [], rows = both ? FINE : ROWS;
    const spot = (t, a, h) => sum([at, 1], [d, L * t], [n, curl * t * t + h], [w, sweep * t * t + a]);
    const paint = (t, edge) => { const c = mix(mix(dye.root, dye.mid, t * 1.7), dye.tip, t * 1.9 - .8); return mix(edge ? mix(c, dye.rim, .16 + .56 * t * t) : c, DARK, shade); };
    const R = rows.map(([t, q]) => { const h = thick * (1 - .6 * t) * (t < 1), ring = [[-W / 2 * q, 0], [0, h], [W / 2 * q, 0]]; if (both) ring.push([0, -h]); return ring.map(([a, b], j) => [spot(t, a, b), paint(t, j !== 1 && j !== 3)]); });
    const m = R[0].length;
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < m; j++) { const e = (j + 1) % m, A = R[i], B = R[i + 1]; out.push(A[j], B[j], A[e]); if (i < R.length - 2) out.push(A[e], B[j], B[e]); }
    sew(out, surface, 0, both ? 0 : .3);
    if (quill) { const q = [], S = [0, .34, .68].map(t => { const h = thick * (1 - .6 * t) + .004, a = quill * (1 - .8 * t), from = stem && !t ? sub(stem, at) : [0, 0, 0]; return [[-a, 0], [0, h], [a, 0], [0, both ? -h : 0]].map(([x, y]) => [sum([spot(t, x, y), 1], [from, 1]), mix('#fff0a0', '#f09a1c', t)]); });
      for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; q.push(S[i][j], S[i + 1][j], S[i][e], S[i][e], S[i + 1][j], S[i + 1][e]); } sew(q, 'gold'); }
    return { spot, d, n, w };
  };
  // a price tag, its point along `up`, its face along `face`; print: 'percent' | 'arrow' | 'both'
  const EDGE = [[0, .68], [-.5, .24], [-.5, -.46], [-.27, -.66], [.27, -.66], [.5, -.46], [.5, .24]];
  const tag = ({ at, up, face, size, sides = [1], print = 'percent', thick = .012, surface = 'cloth' }) => {
    const u = unit(up), n = unit(sum([face, 1], [u, -dot(face, u)])), out = [];
    for (const s of sides) {
      const r = cross(u, n).map(v => v * s), P = (x, y, h, c) => [sum([at, 1], [r, x * size], [u, y * size], [n, h * s]), c], tri = (a, b, c) => out.push(a, b, c);
      const rim = EDGE.map(([x, y]) => P(x, y, 0, '#ffa63e')), lip = EDGE.map(([x, y]) => P(x * .84, y * .84, thick, '#ffe0a0')), red = EDGE.map(([x, y]) => P(x * .84, y * .84, thick, mix('#c20a30', '#ff3a3f', .5 - y * .8)));
      for (let i = 0; i < 7; i++) { const j = (i + 1) % 7; tri(rim[i], rim[j], lip[i]); tri(lip[i], rim[j], lip[j]); if (i > 0 && i < 6) tri(red[0], red[i], red[j]); }
      const H = thick + .005, flat = pts => { for (let i = 1; i < pts.length - 1; i++) tri(P(...pts[0], H, CREAM), P(...pts[i], H, CREAM), P(...pts[i + 1], H, CREAM)); };
      if (print !== 'arrow') {
        const z = print === 'both' ? .8 : 1, oy = print === 'both' ? -.16 : -.06;
        for (const o of [-1, 1]) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = (i + 1) / 6 * Math.PI * 2, q = (t, R) => [z * (o * .21 + Math.cos(t) * R), oy + z * (-o * .23 + Math.sin(t) * R)]; flat([q(a, .15), q(b, .15), q(b, .06), q(a, .06)]); }
        flat([[-.25, .3], [-.13, .34], [.25, -.3], [.13, -.34]].map(([x, y]) => [-x * z, oy + y * z]));
      }
      if (print !== 'percent') { const z = print === 'both' ? .55 : 1.1, oy = print === 'both' ? .38 : .04; flat([[0, .3], [-.3, 0], [.3, 0]].map(([x, y]) => [x * z, oy + y * z])); flat([[-.12, 0], [-.12, -.32], [.12, -.32], [.12, 0]].map(([x, y]) => [x * z, oy + y * z])); }
    }
    sew(out, surface, .06, 0);
  };
  return { sew, feather, tag, mix };
}

// ---- the cape on the chest bone: a round the neck (0 behind, 1 and -1 at the front), v from inside the collar to the hem
const HIDE = [[.205, .195, .18, .335, .325, .262], [.255, .25, .222, .355, .342, .272], [.31, .292, .232, .29, .30, .19], [.345, .30, .215, .15, .21, .08]];      // half width, front, back, y behind, y beside, y in front
const GAP = [.3, .22, .12, .1];
function hide(a, v) {
  const f = clamp(v, 0, 2.999), i = Math.floor(f), t = f - i, [w, zf, zb, yb, ys, yf] = HIDE[i].map((q, j) => q + (HIDE[i + 1][j] - q) * t), g = GAP[i] + (GAP[i + 1] - GAP[i]) * t;
  const q = a * (Math.PI - g), c = Math.cos(q), s = Math.sin(q), e = 1 - .22 * wave(1, 3, v), box = x => Math.sign(x) * Math.abs(x) ** e;
  return [box(s) * w, c > 0 ? ys + (yb - ys) * c * c : ys + (yf - ys) * c * c, -box(c) * (c > 0 ? zb : zf)];
}
const PIN = [0, .165, .335];

function cape(k) {
  const { sew, feather, tag, mix } = tailor(k), NA = 14, back = a => 1 - Math.min(1, Math.abs(a) * 1.25);
  // the cloth: dark outside, crimson within
  for (const inside of [0, 1]) {
    const rows = inside ? [0, 1, 3] : [0, 1, 1.9, 3], out = [], P = rows.map(v => Array.from({ length: NA + 1 }, (_, i) => { const q = hide(i / NA * 2 - 1, v), s = inside ? .965 : 1; return [[q[0] * s, q[1] - (inside && v ? .012 : 0), q[2] * s], inside ? mix('#d3143c', '#3a0524', v * .8) : mix('#2b2a86', DARK, v / 2)]; }));
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < NA; i++) { const a = P[r][i], b = P[r][i + 1], c = P[r + 1][i], d = P[r + 1][i + 1]; inside ? out.push(a, c, b, b, c, d) : out.push(a, b, c, b, d, c); }
    sew(out, inside ? 'cloth' : 'feather');
  }
  const row = (n, v, len, w, flare, o, from = 0) => { for (let i = 0; i < n; i++) {
    const a = ((i + .5 + from) / n * 2 - 1) * .985; if (Math.abs(a) > 1) continue;
    const j = hash(i, v * 9), b = hide(a, v), dv = unit(sub(hide(a, v + .15), hide(a, v))), da = unit(sub(hide(a + .02, v), hide(a - .02, v))), out = unit(cross(da, dv));
    feather({ at: sum([b, 1], [out, -.004]), dir: sum([dv, 1], [out, flare * (1 - .4 * back(a))], [da, .1 * j]), face: out, L: len(a) * (1 + .08 * j), W: w, curl: -.022, sweep: .012 * hash(i + 5, v), ...o, dye: (o.dyes || [INKY])[i % (o.dyes?.length || 1)] });
  } };
  row(12, 2.3, a => .205 + .13 * back(a), .142, .26, { dyes: [INKY], shade: .1 });
  row(12, 1.65, a => .165 + .05 * back(a), .118, .4, { dyes: [PLUM], shade: .05 });
  row(11, 1.05, a => .135 + .03 * back(a), .112, .62, { dyes: [INKY] });

  // the gold torc the fan is set in
  k.add(k.tube(Array.from({ length: 9 }, (_, i) => { const q = hide((i / 8 * 2 - 1) * .96, .98); return [q[0], q[1] + .008, q[2]]; }), u => .021 + .007 * Math.sin(u * Math.PI), 12, 4), { surface: 'gold', color: (x, y, z, nx, ny) => mix('#b8561a', '#ffd75e', ny * .6 + .5) });

  // the fan: it leans well back and then curls up, round the point of a hood
  for (let i = -4; i <= 4; i++) {
    const s = i / 4, f = Math.abs(s), eye = i % 2 === 0, b = hide(s * .5, .95), th = s * 1.26, L = (eye ? .6 : .54) - .12 * f * f, mid = 1 - wave(.2, .8, f), lean = .58 + 1.7 * mid;
    const dir = [Math.sin(th), Math.cos(th), -lean], face = [-.45 * Math.sin(th), 1.6 - .9 * f, 1];
    const q = feather({ at: sum([b, 1], [[0, -.022, (eye ? -.07 : -.098) * mid - (eye ? 0 : .012)], 1]), dir, face, L, W: eye ? .172 : .14, thick: .013, curl: .12 + .14 * mid, dye: eye ? INKY : PLUM, both: true, quill: .011, stem: b });
    if (eye) { const t = .74, up = unit(sub(q.spot(.86, 0, 0), q.spot(.62, 0, 0))); tag({ at: q.spot(t, 0, 0), up, face: q.n, size: .134, sides: [1, -1], thick: .02 }); }
  }

  // two gold quills through the front
  for (const s of [1, -1]) {
    const tip = [s * -.125, PIN[1] - .05, PIN[2] - .012 + s * .008], d = unit([s * 1, .42, -.16]), at = t => sum([tip, 1], [d, t]);
    k.add(k.tube([at(0), at(.05), at(.075), at(.2)], u => u < .3 ? .003 + .045 * u : .0125, 5, 5), { surface: 'gold', color: (x, y) => mix(y < tip[1] + .016 ? '#ff3a3f' : '#e08a1e', '#ffe68a', wave(tip[1], tip[1] + .07, y)) });
    feather({ at: at(.155), dir: sum([d, 1], [[0, .1, 0], 1]), face: [0, .1, 1], L: .2, W: .088, thick: .014, sweep: s * .035, dye: GILT, both: true, surface: 'gold' });
  }
  k.add(k.ball(.03, 6, 4), { surface: 'cloth', at: [PIN[0], PIN[1], PIN[2] + .004], scale: [1, 1, .7], color: (x, y) => mix('#a30a2c', '#ff5a5f', (y - PIN[1]) * 18 + .5) });
}

// ---- the folded wing on each upper arm
function sleeve(k) {
  const { feather, tag, mix } = tailor(k);
  k.add(k.bend(k.ball(.124, 7, 5), v => { v.x += v.x < 0 ? .03 : 0; }), { surface: 'feather', at: [.012, -.005, 0], color: (x, y) => mix(DARK, '#2b2a86', wave(-.08, .13, y)) });
  const ring = (n, y, r, len, w, d, dye, off) => { for (let i = 0; i < n; i++) { const a = ((i + off) / n * 1.4 - .7) * Math.PI, c = Math.cos(a), s = Math.sin(a), j = hash(i, y * 77), o = [c, .3, s]; feather({ at: [.012 + c * r, y, s * r], dir: [c * d, -1, s * d + .1 * j], face: o, L: len * (1 + .3 * c), W: w, curl: -.02, dye }); } };
  ring(6, -.02, .11, .185, .128, .3, INKY, .5); ring(5, .05, .09, .16, .115, .62, PLUM, .5); ring(4, .1, .04, .145, .11, 1.35, INKY, .5);
  tag({ at: [.18, -.075, 0], up: [.16, -1, 0], face: [1, .1, 0], size: .115, print: 'arrow', surface: 'feather' });
}

function price(k) {
  const { tag, mix } = tailor(k);
  k.add(k.tube([[0, 0, 0], [.014, -.03, .006], [0, -.062, .01], [-.014, -.03, .006], [0, 0, 0]], .006, 6, 3), { surface: 'cloth', part: 'motion', color: '#ffdf9a' });
  tag({ at: [0, -.155, .012], up: [0, -1, 0], face: [0, 0, 1], size: .175, print: 'both', thick: .018 });
}

export default {
  id: 'sg_final_mantle', name: "Mantle of the Final Reduction", base: 'cloth_shoulders', slot: 'shoulders', cls: 'hexer',
  note: 'The rook was reduced to this. It would like you to know.',
  sky: 'sun',
  icon(K) {
    const { path, line, face, group, oval, repeat, mirror } = K;
    const plume = (x, y, a, l, w, c, hi, gold) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-2.500 2Q' + -w * 1.1 + ' ' + -l * .5 + ' ' + -w * .8 + ' ' + -l * .8 + 'L0 ' + -l + ' ' + w * .8 + ' ' + -l * .8 + 'Q' + w * 1.1 + ' ' + -l * .5 + ' 2.500 2Z', c, 2.4) + face('M0 1V' + (2 - l) + 'L' + -w * .66 + ' ' + -l * .78 + 'Q' + -w * .85 + ' ' + -l * .5 + ' -1.500 1Z', hi) + (gold ? line('M0 0V' + -l * .8, '#ffc247', 1.7) : ''));
    const blue = ['#1c3f9e', '#22aedb'], plum = ['#35208a', '#8a4df2'];
    const label = (x, y, a, k, body) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + k + ')', path('M-6 -12H6L12 -7V8L0 18 -12 8V-7Z', '#fff0cf', 2.6 / k ** .4) + path('M-5 -9.500H5L9.500 -5.500V7L0 14.700 -9.500 7V-5.500Z', 'velvet', 0) + body);
    const eye = line('M4 -6L-4 7', '#fff', 3.2) + oval(-4.6, -3.6, 2.4, 2.4, '#fff', 0) + oval(4.6, 4.6, 2.4, 2.4, '#fff', 0);
    const price = line('M4.200 -6.500L-4.200 5.500', '#fff', 2.6) + '<circle cx="-4.600" cy="-4" r="2.200" fill="none" stroke="#fff" stroke-width="2"/><circle cx="4.600" cy="3.200" r="2.200" fill="none" stroke="#fff" stroke-width="2"/>' + face('M-3.500 8H3.500L0 12.500Z', '#fff');
    const fan = a => { const r = a * Math.PI / 180; return plume(50 + Math.sin(r) * 13, 53 - Math.cos(r) * 6, a, 43 - Math.abs(a) * .06, 9.5, ...blue, 1) + label(50 + Math.sin(r) * 41, 53 - Math.cos(r) * 34, a + 180, .62, eye); };
    const pin = group('translate(50 68) rotate(38)', plume(0, -4, 0, 19, 4.6, 'gold', '#fff3b0') + path('M-2 -5H2L2 10 0 19 -2 10Z', 'gold', 2) + face('M-1.600 12H1.600L0 18Z', '#e3234b'));
    return group('translate(6 5.500) scale(.88)', mirror(plume(60, 50, 62, 37, 7.5, ...plum, 1) + plume(56, 48, 20, 39, 7.5, ...plum, 1)) + [-84, 84, -41, 41, 0].map(fan).join('') +
      // the cape: dark cloth, the crimson inside, three rows of feathers
      path('M22 53Q50 42 78 53L88 74Q50 86 12 74Z', '#15143f', 2.6) + oval(50, 53, 27, 10.5, '#3c0a2c', 2) + face('M25 53Q28 43.500 50 43.500Q72 43.500 75 53Q50 47 25 53Z', '#b01440') +
      mirror(repeat(4, i => plume([14, 24, 34, 43][i], [67, 70, 72, 73][i], [200, 190, 184, 180][i], 21, 6.4, ...blue)) + repeat(3, i => plume([19, 29.5, 40][i], [61, 65, 67.5][i], [202, 192, 186][i], 17, 6.2, ...plum))) +
      line('M23 53Q25 61 50 66Q75 61 77 53', K.ink, 7.5) + line('M23 53Q25 61 50 66Q75 61 77 53', '#f0a02a', 4.6) + line('M24.500 54Q28 60 48 64', '#fff0a8', 1.6) +
      mirror(pin) + label(50, 82, 0, 1, price) + oval(50, 68, 4.2, 4, '#ff3a48', 2.2) + oval(48.8, 66.8, 1.2, 1.1, '#ffd0c0', 0));
  },
  wear: [
    { on: 'chest', build(k) { cape(k); return {}; } },
    { on: 'upperarm_L', build(k) { sleeve(k); return {}; } },
    { on: 'chest', at: PIN, build(k) { price({ ...k, add: (g, o) => k.add(g, { ...o, part: 'motion' }) }); return { pivot: [0, 0, 0], animate({ t, walk, hit, cast, pivot }) {
      pivot.rotation.set(.05 * Math.sin(t * 1.7) - .08 * walk * (1 + Math.sin(t * 9)) - .7 * hit - .2 * cast, .14 * Math.sin(t * .9) + .5 * hit, .06 * Math.sin(t * 1.3 + 1) + .1 * cast * Math.sin(t * 9));
    } }; } },
  ],
};
