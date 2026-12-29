// The Grand Greengrocer's own apron, cut from the awning of his stall: broad stripes, gold piping, the scalloped valance for a skirt.
// A cabbage-leaf ruff at the neck, a First Prize rosette he judged himself, and three medals for service to vegetables, a carrot, a
// sprout and a radish, that swing as he walks and jump at a blow. The straps cross flat on the back, under boxes and sacks.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const table = (rows, x) => { let i = 0; while (i < rows.length - 2 && x < rows[i + 1][0]) i++; const [a, p] = rows[i], [b, q] = rows[i + 1], t = Math.min(1, Math.max(0, (x - a) / (b - a))); return p + (q - p) * t; };

// the bib on the chest bone: how far it stands out in the middle, and its half width, by height
const OUT = [[.30, .165], [.27, .182], [.20, .228], [.13, .26], [.07, .267], [0, .264], [-.08, .264], [-.15, .276]];
const WIDE = [[.27, .125], [.205, .13], [.15, .155], [.09, .195], [.03, .222], [-.05, .235], [-.1, .222], [-.132, .186], [-.15, .12]];
const face = (x, y, up = 0) => [x, y, table(OUT, y) + up - .038 * Math.min(1.35, Math.abs(x) / .21) ** 3];
const CLOTH = 'cloth';
const GREEN = ['#1c4d1f', '#58a52c'], CREAM = ['#c9b978', '#fff7d0'], RED = ['#8e0f33', '#ff3f3a'], GOLD = ['#dc861c', '#ffdf70'];

function tailor(k) {
  const T = k.THREE, { mix } = k;
  const mesh = (p, ix) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  // a sheet: at(u, v) for u, v in 0..1; color(column, row, x, y, z, nx, ny, nz) cell by cell, so a stripe has a clean edge
  const sheet = (nu, nv, at, color, o = {}) => {
    const p = [], ix = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...at(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; o.flip ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
    let n = 0; k.add(mesh(p, ix), { surface: CLOTH, ...o, color: (...q) => { const c = Math.floor(n++ / 6); return color(c % nu, Math.floor(c / nu), ...q); } });
  };
  // a flat band through [point, outward normal, half width?], thick enough to have an edge
  const band = (pts, w, thick, color, o = {}) => {
    const p = [], ix = [], L = pts.length;
    pts.forEach(([c, n, k2 = 1], i) => { const a = pts[Math.max(0, i - 1)][0], b = pts[Math.min(L - 1, i + 1)][0], N = unit(n), s = unit(cross(unit([0, 1, 2].map(q => b[q] - a[q])), N)); for (const [e, h] of [[-1, 0], [-1, 1], [1, 1], [1, 0]]) p.push(...[0, 1, 2].map(q => c[q] + s[q] * e * w * k2 + N[q] * h * thick)); });
    for (let i = 0; i < L - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); }
    ix.push(0, 2, 1, 0, 3, 2); const e = L * 4 - 4; ix.push(e, e + 1, e + 2, e, e + 2, e + 3);
    k.add(mesh(p, ix).toNonIndexed(), { surface: CLOTH, ...o, color });
  };
  const flat = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
  return { sheet, band, flat, mix };
}
const gold = k => (x, y, z, nx, ny, nz) => k.mix(GOLD[0], GOLD[1], .45 + .4 * ny + .3 * nz);

function bib(k) {
  const { sheet, band, flat, mix } = tailor(k), S = 5, ys = [.27, .225, .175, .12, .065, .005, -.055, -.105, -.132, -.15], R = ys.length - 1;
  const at = (up, w = 1) => (u, v) => { const y = ys[Math.round(v * R)]; return face((u * 2 - 1) * table(WIDE, y) * w, y, up); };
  sheet(S * 2, R, at(0), (c, r, x, y, z) => { const [a, b] = (c >> 1) % 2 ? CREAM : GREEN; return mix(a, b, .25 + .75 * wave(-.2, .12, y) - .55 * wave(.15, .24, Math.abs(x))); });
  sheet(4, R, at(-.014, .98), () => '#1d2413', { flip: true });
  // the piping, all the way round
  const side = [.27, .2, .14, .085, .02, -.055, -.102, -.134].map(y => face(table(WIDE, y), y, .002)), edge = [face(0, .262, .004), ...side, face(.07, -.153, .002)];
  const loop = [...edge, face(0, -.155, .003), ...edge.slice(1).reverse().map(([x, y, z]) => [-x, y, z])]; loop.push(loop[0]);
  k.add(k.tube(loop, .0125, 34, 4), { surface: 'gold', color: gold(k) });

  // ---- the straps: over the shoulders, crossed low on the back, round the ribs to the bib again
  const strap = (x, y, z, nx, ny) => mix('#173f1d', '#4d9430', .45 + .4 * ny + .2 * nx * Math.sign(x));
  for (const s of [1, -1]) {
    band([[[s * .1, .245, .2], [0, .2, 1]], [[s * .115, .305, .16], [0, .7, .8]], [[s * .125, .338, .06], [0, 1, .2]], [[s * .125, .333, -.06], [0, 1, -.3]], [[s * .115, .285, -.158], [0, .4, -1]], [[s * .06, .165, -.17], [0, 0, -1]], [[s * -.015, .035, -.17 - (s > 0 ? .008 : 0)], [0, 0, -1]], [[s * -.1, -.05, -.155], [-s * .2, 0, -1]], [[s * -.185, -.095, -.125], [-s * .7, 0, -1]], [[s * -.262, -.09, -.01], [-s, 0, 0]], [[s * -.255, -.07, .09], [-s, 0, .4]], [[s * -.215, -.06, .175], [-s * .6, 0, 1]]], .026, .015, strap);
  }

  // ---- the ruff: one great cabbage leaf each side of the neck, laid over the straps, a gold stud where they meet
  for (const s of [1, -1]) {
    const at = (u, v) => {
      const q = .03 + u * 2.05, f = Math.cos(u * 25) * v ** 1.5, open = .72 + .28 * wave(0, .25, u) - .35 * wave(.75, 1, u), r = v * .135 * open + f * .012, n = Math.sin(q), c = Math.cos(q);
      return [s * n * (.1 + r), .292 + .055 * wave(.1, .6, u) + (.034 * Math.sin(v * 2.1) - .05 * v * v * (1 - .5 * wave(.2, .6, u))) + f * .016, c * (.15 + r * .85) + .012];
    };
    const paint = (v, u, ny) => { const rib = wave(.55, 1, Math.cos(u * 25)); return mix(mix('#2c8430', '#a9dd4c', wave(.1, .8, v) * .8 + .2 * ny), '#f8ffcf', Math.max(.7 * rib * (1 - .5 * v), .85 * wave(.8, 1, v))); };
    const L = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) for (const [a, b] of s > 0 ? [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) L.push([(i + a) / 14, (j + b) / 3]);
    let n = 0; sheet(14, 3, at, (c, r, x, y, z, nx, ny) => { const [u, v] = L[n++]; return paint(v, u, ny); }, { flip: s < 0 });
    sheet(10, 1, (u, v) => { const p = at(u, v); p[1] -= .009; return p; }, (c, r, x, y, z) => mix('#0f3b20', '#4f9a38', wave(.14, .25, Math.hypot(x, z))), { flip: s > 0 });
  }
  k.add(flat(k.turn([[.017, -.006], [.026, 0], [.016, .012], [0, .015]], 7)), { surface: 'gold', at: [0, .262, .215], rot: [70, 0, 0], color: gold(k) });

  // ---- First Prize, on the heart
  const C = face(.1, .13, .02), lean = [4, 16, -8], N = 14;
  const pleat = (r0, r1, z, dz, a) => { const p = [], ix = []; for (let i = 0; i <= N * 2; i++) { const q = i / N * Math.PI, h = i % 2 ? dz : 0, e = i % 2 ? 1 : .9; p.push(Math.sin(q) * r0, Math.cos(q) * r0, z + .008, Math.sin(q) * r1 * e, Math.cos(q) * r1 * e, z + h); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } const g = new k.THREE.BufferGeometry(); g.setAttribute('position', new k.THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix.reverse()); return flat(g); };
  const dye = (p, r0, r1) => (x, y, z, nx, ny, nz) => mix(p[0], p[1], .2 + .55 * wave(r0, r1, Math.hypot(x - C[0], y - C[1])) + .45 * nx + .3 * ny);
  for (const [s, a] of [[-1, .1], [1, .32]]) band([[[C[0] + s * .012, C[1] - .04, C[2] - .008], [0, 0, 1]], [[C[0] + s * .03, C[1] - .1, C[2] + .004], [s * .3, 0, 1]], [[C[0] + s * .045, C[1] - .14 - a * .04, C[2] + .006], [s * .1, 0, 1]]], .022, .008, (x, y) => mix(RED[0], RED[1], wave(C[1] - .02, C[1] - .15, y)));
  k.add(pleat(.03, .086, -.004, .02), { surface: CLOTH, at: C, rot: lean, color: dye(RED, .05, .09) });
  k.add(pleat(.026, .062, .012, .015), { surface: CLOTH, at: C, rot: lean, color: dye(CREAM, .03, .06) });
  k.add(k.turn([[.036, 0], [.041, .012], [.032, .015], [.03, .011], [0, .012]], 12), { surface: 'gold', at: [C[0] + .005, C[1], C[2] + .017], rot: [90 + lean[0], 0, -lean[1]], color: gold(k) });
  k.add(k.plate([[-.012, -.021], [.013, -.021], [.013, -.013], [.006, -.013], [.006, .021], [-.002, .021], [-.012, .012], [-.009, .007], [-.004, .01], [-.004, -.013], [-.012, -.013]], .012, 0), { surface: CLOTH, at: [C[0] + .009, C[1] + .001, C[2] + .033], rot: lean, color: RED[0] });

  // ---- the pocket, and a savoy leaf for a handkerchief
  const PX = -.012, pocket = (u, v) => { const y = -.045 - v * .074, x = PX + (u * 2 - 1) * (.076 - .012 * v * v); return face(x, y, .006 + .02 * Math.sin(Math.PI * u) ** .5 * (1 - v * .7)); };
  sheet(6, 2, pocket, (c, r, x, y) => mix('#173f1d', '#3e8229', wave(-.14, -.05, y)));
  k.add(k.tube([0, .25, .5, .75, 1].map(u => pocket(u, 0)), .009, 8, 4), { surface: 'gold', color: gold(k) });
  const HX = PX - .006, leaf = (u, v) => { const a = u * 2 - 1, f = Math.cos(u * 25); return [HX + a * (.03 + .05 * Math.sin(v * 2.2)), -.055 + v * .098 * (1 - .42 * a * a) + f * v * .005, table(OUT, 0) + .008 + .026 * (1 - a * a) + f * v * .007 - .012 * v * v]; };
  sheet(8, 3, leaf, (c, r, x, y) => mix(mix('#47a03a', '#cdf268', wave(-.05, .02, y)), '#fcffdc', Math.max(.5 * wave(.009, .002, Math.abs(x - HX)), .8 * wave(.02, .04, y + 6 * (x - HX) ** 2))), { flip: true });
}

// ---- the medals, hung from a gold bar on the other breast; about the middle of the bar
function medals(kit) {
  const K2 = 1.22, k = { ...kit, add: (g, { at = [0, 0, 0], scale = 1, color, ...o }) => kit.add(g, { ...o, at: at.map(v => v * K2), scale: [0, 1, 2].map(i => (scale[i] ?? scale) * K2), color: typeof color === 'function' ? (x, y, z, ...n) => color(x / K2, y / K2, z / K2, ...n) : color }) };
  const { band, flat, mix } = tailor(k), M = { part: 'motion', surface: 'bone' };
  k.add(k.box(.142, .02, .016, .005), { ...M, at: [0, 0, 0], color: (x, y, z, nx, ny) => mix(GOLD[0], '#ffe07a', .6 + .4 * ny) });
  const ribbon = (x, a, b, l) => { for (const [d, w, c, z] of [[0, .02, a, 0], [0, .007, b, .003]]) band([[[x + d, -.004, .003 + z], [0, 0, 1]], [[x + d, -l, .007 + z], [0, 0, 1]]], w, .006, (_, y) => mix(c[0], c[1], wave(-l, 0, y)), M); };
  const tuft = (x, y, z, n, len, w, c) => { for (let i = 0; i < n; i++) { const q = n > 1 ? i / (n - 1) * 2 - 1 : 0; k.add(k.tube([[0, 0, 0], [q * len * .45, len * .6, .004], [q * len * .95, len * (1 - .25 * q * q), 0]], u => w * Math.sin(Math.PI * (.2 + .78 * u)), 2, 4), { ...M, at: [x, y, z], color: (_, yy) => mix(c[0], c[1], wave(y, y + len, yy)) }); } };
  // carrot
  ribbon(-.048, ['#143a9c', '#3f8dff'], ['#e9f4ff', '#ffffff'], .042);
  k.add(k.turn([[.002, -.092], [.011, -.06], [.021, -.022], [.024, -.004], [.016, .008], [0, .01]], 7), { ...M, at: [-.048, -.066, .02], color: (x, y, z, nx, ny) => mix('#d9430c', '#ffa62b', wave(-.16, -.06, y) * .7 + .3 * nx + .12 * Math.sin(y * 260)) });
  tuft(-.048, -.062, .02, 3, .036, .011, ['#2a8a2c', '#a6ea4a']);
  // sprout, on a gold plate
  ribbon(.002, RED, ['#ffe08a', '#fff3b8'], .03);
  k.add(flat(k.turn([[0, 0], [.032, 0], [.035, .006], [.027, .011], [0, .008]], 10)), { ...M, at: [.002, -.058, .006], rot: [90, 0, 0], color: (x, y, z, nx, ny) => mix(GOLD[0], '#ffe07a', .6 + .5 * ny) });
  k.add(k.ball(.021, 7, 5), { ...M, at: [.002, -.057, .023], color: (x, y, z, nx, ny) => mix('#3f8f2c', '#c8f56a', .5 + .5 * ny) });
  for (const s of [1, -1]) k.add(k.ball(.02, 5, 4), { ...M, at: [.002 + s * .011, -.063, .029], scale: [.62, .95, .7], rot: [0, 0, s * 24], color: (x, y, z, nx, ny) => mix('#2f7d2a', '#e4ffa0', .45 + .5 * ny) });
  // radish
  ribbon(.05, ['#5a1a9a', '#b765ff'], ['#ffd766', '#fff0a8'], .046);
  k.add(k.turn([[.002, -.062], [.004, -.042], [.02, -.026], [.026, -.006], [.018, .012], [0, .015]], 7), { ...M, at: [.05, -.072, .02], color: (x, y, z, nx, ny) => mix('#fff4f0', mix('#b80f5c', '#ff5f9c', .5 + .5 * ny), wave(-.108, -.092, y)) });
  tuft(.05, -.064, .02, 2, .034, .013, ['#2a8a2c', '#a6ea4a']);
}

// ---- the valance on the hips, its strings and the bow behind
function skirt(k) {
  const { sheet, band, mix } = tailor(k), S = 7;
  const at = up => (u, v) => { const a = (u * 2 - 1) * 1.1, m = Math.abs((u * S + .001) % 1 * 2 - 1), tongue = .045 * Math.sqrt(Math.max(0, 1 - m * m)), y = .036 - v * .165 - (v > .99 ? tongue : 0), t = (.036 - y) / .2; return [Math.sin(a) * (.222 + .05 * t + up), y, Math.cos(a) * (.198 + .078 * t + up)]; };
  const col = (c, r, x, y) => { const [a, b] = (c >> 2) % 2 ? CREAM : GREEN; return mix(a, b, .2 + .8 * wave(.05, -.12, y)); };
  sheet(S * 4, 2, at(0), col); sheet(S * 4, 1, at(-.012), () => '#1d2413', { flip: true });
  const run = (v, up) => Array.from({ length: 9 }, (_, i) => { const p = at(up)(i / 8, v); return p; });
  k.add(k.tube(run(.78, .004), .009, 14, 3), { surface: 'gold', color: gold(k) }); k.add(k.tube(run(0, 0), .0125, 12, 4), { surface: 'gold', color: gold(k) });
  const string = (x, y, z, nx, ny) => mix(RED[0], RED[1], .45 + .5 * ny);
  for (const s of [1, -1]) {
    band([[[s * .197, .02, .09], [s, 0, .5]], [[s * .225, .018, .0], [s, 0, 0]], [[s * .185, .014, -.12], [s, 0, -1]], [[s * .09, .01, -.182], [0, 0, -1]], [[0, .008, -.192], [0, 0, -1]]], .016, .01, string);
    const loop = [[.0, .008], [.06, .05], [.125, .062], [.158, .03], [.142, -.012], [.07, -.018], [.0, .002]];
    band(loop.map(([x, y], i) => { const n = [[0, 1], [-.5, 1], [.1, 1], [1, .2], [.4, -1], [0, -1], [0, -1]][i]; return [[s * x, y, -.212 - .16 * Math.max(0, x) * (.6)], [s * n[0], n[1], 0], .8 + .5 * Math.sin(i / 6 * Math.PI)]; }), .034, .009, (x, y, z, nx, ny, nz) => mix(RED[0], RED[1], .35 + .45 * wave(.02, .15, Math.abs(x)) + .3 * ny));
    band([[[s * .008, -.004, -.212], [0, 0, -1]], [[s * .04, -.07, -.226], [0, .1, -1]], [[s * .075, -.15 - (s > 0 ? .02 : 0), -.222], [0, 0, -1], 1.3]], .023, .009, (x, y) => mix(RED[0], RED[1], wave(0, -.16, y)));
  }
  k.add(k.box(.05, .052, .034, .011), { surface: CLOTH, at: [0, .006, -.222], color: (x, y, z, nx, ny) => mix('#c02038', '#ff7a5a', .4 + .5 * ny) });
}

export default {
  id: 'sg_grocer_apron', name: "Grand Greengrocer's Apron", base: 'leather_chest', slot: 'chest', cls: 'stocker',
  note: 'First Prize, Best Judge. Judged by the winner.',
  sky: 'mint',
  icon(K) {
    const { path, face, line, oval, repeat, star, group, mirror } = K, G = '#2f8f2c', C = '#fff3c4', RD = '#ec2a35';
    const BIB = 'M29 22Q50 27 71 22Q71 33 78 39Q86 47 84 58Q82 69 50 69Q18 69 16 58Q14 47 22 39Q29 33 29 22Z';
    const X = (i, k) => 50 + (i - 3.5) * 9.2 * k, tongue = i => path('M' + X(i, .96) + ' 70H' + X(i + 1, .96) + 'L' + X(i + 1, 1.16) + ' 86Q' + X(i + .5, 1.18) + ' 95 ' + X(i, 1.16) + ' 86Z', i % 2 ? C : G, 2);
    const leaf = 'M50 21Q46 31 40 30Q37 37 31 33Q25 38 22 32Q14 33 16 26Q10 22 16 18Q17 12 24 14Q28 10 33 14Q43 13 50 21Z';
    return line('M35 26Q30 5.500 50 5.500Q70 5.500 65 26', K.ink, 9) + line('M35 26Q30 5.500 50 5.500Q70 5.500 65 26', '#1f6b2a', 5.4) +
      // the bow, behind
      mirror(path('M24 71Q9 57 6 66Q4 77 22 75Z', RD, 2.2) + path('M19 74 7 86 13 87 15 93 25 78Z', '#c3152f', 2.2)) +
      repeat(7, tongue) + face('M18 70H82L84 76H16Z', '#1c2b1055') +
      path(BIB, G, 5) + mirror(face('M35 24 45 25.500Q45 46 42.500 68L27.500 66Q33 44 35 24Z', C)) + face('M17 59Q50 71 83 59Q80 68 50 68Q20 68 17 59Z', '#17401f55') +
      path(BIB, 'none', 6.6) + path(BIB, 'none', 3.4, 'gold') +
      path('M17 68Q50 73.500 83 68V72.500Q50 78 17 72.500Z', RD, 2.2) + path('M45 67.500H55V77H45Z', 'gold', 2) +
      // the ruff
      group('translate(9.500 6) scale(.81)', mirror(path(leaf, '#74c93a', 2.6) + face('M47.500 21.500Q44 28 39 26.500Q35 32 31 29Q26 33 24 28.500Q19 29 20 24.500Q16 21.500 20 20Q21 16 26 17.500Q29 14 33 17Q42 16 47.500 21.500Z', '#c4f078') + line('M45 21 22 24M36 22 30 17.500M36 22.500 31 29', '#f7ffd2', 1.7)) + oval(50, 23, 4.6, 4.6, 'gold', 2.2)) +
      // medals
      group('translate(-1.500 1)', path('M22 38H47V42H22Z', 'gold', 2) + path('M25 42H32V49H25Z', '#3b7dff', 1.7) + path('M37.500 42H44.500V48H37.500Z', '#a24df0', 1.7) +
        path('M28 50Q21 46 22 42.500Q27 44 28.500 47Q30 42.500 35 43.500Q35 48 29 51Z', '#7ed33c', 1.6) + path('M22 50Q28.500 46 35 50Q34 60 28 68Q23 60 22 50Z', '#ff8a1f', 2.3) + face('M24.500 51Q26 50 27.500 50.500Q27 57 27.800 63Q25 57 24.500 51Z', '#ffd27a') +
        path('M41 48Q37 45 37 42.500Q44.500 42.500 44.500 44.500Q44.500 47 41 48Z', '#7ed33c', 1.5) + path('M41 47Q48 47 47.500 52.500Q46.500 57 42.500 58.500L41 64 39.500 58.500Q35 56.500 34.800 52Q35 47 41 47Z', '#ff4f92', 2.1) + face('M37.300 51Q38 49 40.500 49L39 53Z', '#ffd0e2')) +
      // First Prize
      path('M60 53 56 69 61.500 66 65.500 71 68 55Z', RD, 2.2) + path('M67 53 69 70 73.500 65 79.500 67 75 52Z', '#c3152f', 2.2) +
      group('translate(67.500 45) scale(.94)', path('M' + repeat(24, i => { const a = i * 15 * Math.PI / 180, r = i % 2 ? 12.6 : 15.6; return (i ? 'L' : '') + (Math.sin(a) * r).toFixed(1) + ' ' + (-Math.cos(a) * r).toFixed(1); }) + 'Z', RD, 2.6) + oval(0, 0, 10.6, 10.6, C, 1.6) + oval(0, 0, 7.4, 7.4, 'gold', 1.8) + path('M-3 -2.600 .2 -5.200H2V3H3.500V5H-3V3H-1.200V-1.600L-2.200 -.9Z', '#a30f2c', 0)) +
      star(88, 32, .8) + star(11, 45, .7);
  },
  wear: [
    { on: 'chest', build(k) { bib(k); return {}; } },
    { on: 'chest', at: [-.08, .172, .262], build(k) { medals(k); return { pivot: [0, 0, 0], animate({ t, walk, hit, pivot }) { pivot.rotation.set(-.08 - hit * .75 - walk * .1 * (1 + Math.sin(t * 9)), .12 + hit * .1, .03 * Math.sin(t * 1.7) + walk * .13 * Math.sin(t * 9 + 1)); } }; } },
    { on: 'hips', fit: false, build(k) { skirt(k); return {}; } },
  ],
};
