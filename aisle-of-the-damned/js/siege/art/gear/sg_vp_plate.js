// The Vice President of Everything Must Go, worn as armour: a power suit beaten out of plate. Its lapels are ground like blades and
// stand out past the shoulders, every stripe of its enormous tie is a lame of its own, the sale sign is a pin, the price tag is still
// on the back. The pocket square is the one idea he has (see sg_must_go): an inflatable tube man, who dances and goes wild on a blow.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const STEEL = 'iron', TRIM = 'gold', PAINT = 'rubber', PI = Math.PI, TAU = PI * 2, D = PI / 180, E = .65;

// ---- the shape of the suit: half width, front and back at each height, and a point on it by angle (0 in front, PI behind)
const SHAPE = [[-.14, .268, .282, .197], [-.04, .257, .266, .188], [.04, .262, .268, .186], [.12, .262, .270, .178], [.2, .25, .243, .169], [.29, .215, .208, .158]];
const size = y => { const i = Math.max(1, SHAPE.findIndex((r, j) => j === SHAPE.length - 1 || r[0] >= y)), p = SHAPE[i - 1], q = SHAPE[i], t = Math.min(1, Math.max(0, (y - p[0]) / (q[0] - p[0]))); return [1, 2, 3].map(j => p[j] + (q[j] - p[j]) * t); };
const skin = (s, y, off = 0) => { const [a, b, c] = size(y), u = Math.sin(s), v = Math.cos(s); return [Math.sign(u) * Math.abs(u) ** E * (a + off), y, (v > 0 ? b + off : -c - off) * Math.abs(v) ** E]; };
const angle = (x, y) => Math.asin(Math.min(.97, Math.abs(x) / size(y)[0]) ** (1 / E));      // where the suit is this wide
const front = (x, y, off = 0) => skin(angle(x, y), y, off)[2];

function tools(k) {
  const T = k.THREE, { mix } = k, dark = new T.Color('#0a0c2c'), sky = new T.Color('#cfe0ff');
  const lit = (c, n) => c.lerp(dark, .5 * Math.max(0, -n.y)).lerp(sky, .16 * Math.max(0, n.y));
  // a sheet through rows of points; paint(cell along, cell across, point, normal) colours each cell by itself, so a stripe has a clean
  // edge. It faces away from `from` (a line up the middle of the wearer, or a point); flip turns it round
  const sheet = (rows, paint, { flip = false, from, flat = false, ...o } = {}) => {
    const n = rows[0].length, p = rows.flat(2), ix = [], cell = [], V = i => new T.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); let out = 0;
    const tri = (a, b, c, r, i) => { const A = V(a), q = V(b).sub(A).cross(V(c).sub(A)); if (q.length() < 1e-9) return; out += from ? q.dot(A.sub(new T.Vector3(...from))) : q.x * A.x + q.z * A.z; ix.push(a, b, c); cell.push([r, i]); };
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n - 1; i++) { const a = r * n + i, b = a + 1, c = a + n, d = c + 1; tri(a, c, b, r, i); tri(b, c, d, r, i); }
    if (out < 0 !== flip) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); if (flat) g = g.toNonIndexed(); g.computeVertexNormals(); let q = 0;
    k.add(g, { surface: STEEL, ...o, color: (x, y, z, nx, ny, nz) => { const [r, i] = cell[Math.floor(q++ / 3)]; return paint(r, i, { x, y, z }, { x: nx, y: ny, z: nz }); } });
  };
  const navy = (p, n) => lit(mix('#131a56', '#3350c8', .1 + .75 * wave(-.16, .3, p.y) - .25 * wave(.1, .26, Math.abs(p.x)) + .2 * n.z), n);
  const brass = (x, y, z, nx, ny, nz) => mix('#8a4210', '#ffe07a', .45 + .4 * ny + .3 * nz);
  const steel = (t, n) => lit(mix('#5a78b8', '#ffffff', t), n);
  return { T, mix, lit, sheet, navy, brass, steel };
}
const CHALK = '#b9ccff', LINING = '#7c0526';

// ---- the jacket: two fronts, a back, shoulder pads
function jacket(k) {
  const { mix, lit, sheet, navy, brass } = tools(k), cloth = stripes => (r, i, p, n) => stripes.includes(i) ? lit(mix('#6f8be6', CHALK, wave(-.1, .25, p.y)), n) : navy(p, n);
  const FRONT = [[.29, .14, 50], [.2, .1, 54], [.12, .062, 63], [.045, .02, 84], [-.04, 0, 90], [-.13, 0, 90]], CUT = [0, .3, .345, .6, .645, .86, .905, 1];
  for (const s of [1, -1]) {
    const rows = FRONT.map(([y, x0, a1]) => { const a0 = angle(x0, y), pts = CUT.map(c => { const [x, , z] = skin(a0 + (a1 * D - a0) * c, y); return [s * x, y, z]; }), c = skin(a1 * D, y, -.03); return [...pts, [s * c[0], y, c[2] - .004]]; });
    sheet([...rows, rows.at(-1).map(([x, y, z]) => [x * .9, y - .004, z * .9])], (r, i, p, n) => r === 5 ? mix('#0c0f36', '#1a2468', .5) : cloth([1, 3, 5])(r, i, p, n));
    sheet(rows.map(r => [r[0], r[3], r[5], r[7]].map(([x, y, z]) => [x * .965, y, z * .965])), () => LINING, { flip: true });
    // a pad: it rides over the shoulder and turns up at the end
    const X = [[.125, .312], [.2, .318], [.258, .334], [.272, .33], [.262, .3]], Z = [[.185, -.04], [.12, -.004], [.0, .008], [-.09, -.006], [-.152, -.05]];
    sheet(Z.map(([z, d]) => X.map(([x, y], i) => [s * (x - (Math.abs(z) > .15 ? .012 : 0)), y + d, z * (1 - i * .04)])), (r, i, p, n) => i === 1 ? mix('#4a66cc', CHALK, .35) : navy({ x: 0, y: -.06, z: 0 }, n), { from: [s * .2, .1, 0] });
    k.add(k.tube(Z.map(([z, d]) => [s * (.268 - (Math.abs(z) > .15 ? .012 : 0)), .336 + d, z * .88]), .012, 6, 4), { surface: TRIM, color: brass });
  }
  const BACK = [[.29, 52], [.2, 58], [.12, 66], [.045, 84], [-.04, 90], [-.13, 90]], cut = [0, .28, .325, .62, .665, .975];
  const across = [...cut.slice().reverse().map(c => [c, -1]), ...cut.map(c => [c, 1])];
  const rows = BACK.map(([y, a]) => across.map(([c, s]) => { const [x, , z] = skin(PI - a * D * c, y); return [s * x, y, z]; })), edge = rows.map(r => [r[0].map((v, i) => i === 1 ? v : v * .9), ...r, r.at(-1).map((v, i) => i === 1 ? v : v * .9)]);
  sheet([...edge, edge.at(-1).map(([x, y, z]) => [x * .9, y - .004, z * .9])], (r, i, p, n) => r === 5 || i === 6 ? mix('#0c0f36', '#1a2468', .5) : cloth([2, 4, 8, 10])(r, i, p, n));
  sheet(rows.map(r => [r[0], r[3], r[8], r.at(-1)].map(([x, y, z]) => [x * .965, y, z * .965])), () => LINING, { flip: true });
}

// ---- shirt, collars, lapels
function lapels(k) {
  const { mix, lit, sheet, steel } = tools(k), white = (r, i, p, n) => lit(mix('#8c98d8', '#ffffff', .25 + .8 * wave(-.02, .22, p.y) - .5 * wave(.05, .13, Math.abs(p.x))), n);
  sheet([[.295, .15], [.2, .12], [.1, .08], [-.03, .03]].map(([y, w]) => [-1, -.5, 0, .5, 1].map(f => [f * w, y, front(f * w, y) - .008])), white);
  // the shirt's collar, then the coat's, lying outside it
  const round = (from, to, n, f) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * D; return f(Math.sin(a), Math.cos(a)); });
  sheet(round(-180, 180, 12, (s, c) => { const h = .318 - .018 * c, z = c > 0 ? .188 : .15; return [[s * .15, h - .05, c * z], [s * .146, h, c * (z - .004)], [s * .134, h - .006, c * (z - .018)], [s * .134, h - .05, c * (z - .018)]]; }), white);
  sheet(round(52, 308, 10, (s, c) => { const h = .322 - .022 * c, z = c > 0 ? .205 : .172, w = .25 + .75 * wave(.62, .2, c), P = (r, y) => [s * (.166 + r), h + y, c * (z + r)]; return [P(-.012, -.05), P(-.004, .004), P(.01, .008), P(.01 + .042 * w, .008 - .046 * w), P(.006 + .04 * w, -.05)]; }), (r, i, p, n) => i === 1 ? steel(.95, n) : i === 3 ? steel(.6, n) : lit(mix('#131a56', '#3350c8', .3 + .4 * n.y), n));
  for (const s of [1, -1]) {
    k.add(k.plate([[.004, .04], [.09, .052], [.105, -.03], [.066, -.062]], .02, .006), { surface: STEEL, at: [0, .272, .215], rot: [-24, s * 17, 0], scale: [s, 1, 1], color: (x, y, z, nx, ny, nz) => lit(mix('#a3b0e8', '#ffffff', (y - .19) * 11), { y: ny }) });
    // a lapel: from the fold at the shirt to the ground edge; the fourth row runs out into the peak
    const L = [[[0, -.045], [.022, -.06]], [[.022, .035], [.112, .045]], [[.06, .12], [.186, .14]], [[.09, .19], [.35, .372]], [[.112, .245], [.178, .232]], [[.13, .285], [.176, .272]]];
    const at = (x, y, off) => [s * x, y, (x > .2 ? front(.2, Math.min(.2, y)) + .012 - (x - .2) * .16 : front(x, y)) + off];
    const rows = L.map(([[x0, y0], [x1, y1]], r) => { const q = r === 3 ? [.0, .06, .5, .86, 1] : [0, .16, .5, .8, 1]; return q.map((f, i) => at(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, [.004, .03, .034, .026, .010][i])); });
    sheet(rows, (r, i, p, n) => i === 3 ? steel(.75 + .3 * wave(0, .35, p.y), n) : lit(mix('#7c0526', '#f8203a', .15 + .8 * wave(-.05, .33, p.y) + (i === 0 ? .3 : 0)), n), { from: [0, .1, 0], flat: true });
    sheet(rows.map(r => [r[0], r[2], r[4]].map(([x, y, z]) => [x, y, z - .006])), () => '#7c0526', { from: [0, .1, 0], flip: true, flat: true });
  }
}

// ---- the tie: a knot, then one lame a stripe, each lapping over the next
function tie(k) {
  const { mix, lit, sheet, brass } = tools(k), hw = y => .036 + .052 * wave(.24, -.13, y), out = y => .262 + .052 * wave(.22, .06, y) - .004 * wave(-.05, -.2, y), SL = .55, TIP = -.215;
  const O = { surface: PAINT, flat: true, from: [0, 0, .2] };
  const B = [['#1f45dc', .05], ['#fff6de', .034], ['#1f45dc', .05], ['#e0122c', .02], ['#1f45dc', .046], ['#fff6de', .036], ['#1f45dc', .054], ['#e0122c', .022], ['#1f45dc', .05], ['#fff6de', .038], ['#1f45dc', .09]];
  let y = .262;
  const spot = (y0, side, lift, grow) => { let yy = y0; for (let i = 0; i < 4; i++) yy = y0 + side * hw(yy) * SL; const tip = Math.min(1, Math.max(0, (yy - TIP) / .075)), w = hw(yy) * tip * grow; return [side * w, Math.max(TIP, y0 + side * w * SL), out(yy) + lift + (side ? 0 : .012)]; };
  for (const [c, h] of B) {
    const up = [-1, 0, 1].map(s => spot(y, s, 0, 1)), lo = [-1, 0, 1].map(s => spot(y - h - .004, s, .009, 1.05)); y -= h;
    const skirt = (r, d) => r.map(([x, yy, z]) => [x * .96, yy, z - d]), wrap = r => [[r[0][0] * .94, r[0][1], r[0][2] - .024], ...r, [r[2][0] * .94, r[2][1], r[2][2] - .024]];
    sheet([wrap(up), wrap(lo), wrap(skirt(lo, .014))], (r, i, p, n) => lit(mix(c, r === 1 || i === 0 || i === 3 ? '#0b1048' : '#ffffff', r === 1 ? .55 : i === 0 || i === 3 ? .4 : i === 1 ? .07 : 0), n), O);
  }
  k.add(k.plate([[-.030, -.038], [.030, -.038], [.052, .022], [.040, .036], [-.040, .036], [-.052, .022]], .05, .016), { surface: PAINT, at: [0, .260, .252], rot: [-10, 0, 0], color: (x, yy, z, nx, ny) => lit(mix('#1534b4', '#4a74ff', (yy - .22) * 11), { y: ny }) });
  for (const [x, yy] of [[.155, .0], [.165, -.085]]) for (const s of [1, -1]) k.add(k.turn([[.021, 0], [.018, .011], [0, .009]], 6), { surface: TRIM, at: [s * x, yy, front(x, yy) - .001], rot: [90, 0, 0], color: brass });
}

// ---- the sale sign, pinned on
const N = 12, PIN = [-.158, .072];
function sign(k) {
  const { mix, sheet } = tools(k), at = [PIN[0], PIN[1], front(-PIN[0], PIN[1]) + .034], turn = [4, -24, 0];
  // rings of [radius at a point, radius in a valley, height at a point, height in a valley, colour, colour]
  const burst = (rings, surface, half = 0) => { const rows = rings.map(([rt, rv, zt, zv]) => Array.from({ length: N * 2 + 1 }, (_, j) => { const a = (j + half) / (N * 2) * TAU + PI / 2, tip = j % 2 === 0, r = tip ? rt : rv; return [Math.cos(a) * r, Math.sin(a) * r, tip ? zt : zv]; }));
    sheet(rows, (r, i) => rings[r][4], { surface, from: [0, 0, -1], flat: true, at, rot: turn }); };
  burst([[.118, .092, -.034, -.034, '#33406e'], [.128, .098, -.004, -.004, '#ffffff'], [.105, .086, .008, .004, '#c4560a']], STEEL);
  burst([[.110, .090, .002, .002, '#c4560a'], [.108, .088, .014, .011, '#ffd52e'], [.066, .066, .024, .021, '#ffb41e']], PAINT);
  burst([[.080, .069, .014, .014, '#7c0526'], [.078, .067, .030, .027, '#ff5a3c'], [.068, .060, .036, .033, '#e3172b'], [0, 0, .040, .040, '#e3172b']], PAINT, 1);
  const T = k.THREE, on = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(turn[0] * D, turn[1] * D, 0)), new T.Vector3(1, 1, 1));
  const put = (g, x, y, z, r, color) => { g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(r[0] * D, r[1] * D, r[2] * D)).setPosition(x, y, z)).applyMatrix4(on); k.add(g, { surface: PAINT, color }); };
  put(k.box(.019, .098, .014, 0), 0, 0, .043, [0, 0, -38], '#ffffff');
  for (const s of [1, -1]) { put(k.turn([[.0225, 0], [.0205, .009], [0, .010]], 8), s * -.031, s * .025, .036, [90, 0, 0], '#ffffff'); put(k.turn([[.0095, 0], [0, .001]], 6), s * -.031, s * .025, .0465, [90, 0, 0], '#7c0526'); }
}

// ---- the price tag nobody cut off
function tag(k) {
  const { mix } = tools(k), z = y => -size(y)[2] - .003, lean = 13;
  const O = { surface: PAINT, at: [.012, .055, z(.05)], rot: [-1, 180, lean] };
  k.add(k.tube([[-.02, .285, -.166], [.0, .22, z(.22) + .004], [.034, .15, z(.15) + .001]], .005, 3, 3), { surface: PAINT, color: '#ffe9b8' });
  k.add(k.plate([[-.062, -.115], [.062, -.115], [.062, .055], [.03, .098], [-.03, .098], [-.062, .055]], .010, .003), { ...O, color: (x, y) => mix('#f0a83c', '#fff0ba', (y + .06) * 5) });
  k.add(k.plate([[0, -.096], [.046, -.036], [.019, -.036], [.019, .04], [-.019, .04], [-.019, -.036], [-.046, -.036]], .0135, 0), { ...O, color: '#e3172b' });
}

// ---- the pocket square
const POCKET = [.172, .088, .282];
function tubeMan(k) {
  const { mix, lit, brass } = tools(k), M = { part: 'motion', surface: PAINT }, [X, Y, Z] = POCKET, TALL = .235;
  k.add(k.box(.092, .028, .03, .007), { surface: TRIM, at: [X - .004, Y - .012, Z - .012], rot: [0, 28, 7], color: brass });
  const bend = y => Math.sin(y / TALL * 5.2) * .016 + y * .16, body = [.024, .030, .027, .032, .028, .033, .031, .034, .024];
  k.add(k.bend(k.turn([...body.map((r, i) => [r, i / 8 * TALL]), [0, TALL + .008]], 8), v => { v.x += bend(v.y); }), { ...M, at: POCKET, color: (x, y, z, nx, ny) => lit(mix('#0a93b4', '#5cf5df', wave(Y - .02, Y + .2, y)), { y: ny }) });
  for (const [s, up] of [[1, .085], [-1, .062]]) {
    const y0 = .118, x0 = bend(y0), H = [[x0 + s * .018, y0, 0], [x0 + s * .055, y0 + .008, .006], [x0 + s * .078, y0 + up * .6, .008], [x0 + s * .070, y0 + up + .02, .004]];
    k.add(k.tube(H, u => .0165 - .004 * u, 4, 5), { ...M, at: POCKET, color: (x, y) => mix('#10a9bb', '#8dffe6', (y - Y - .11) * 9) });
    for (const q of [-1, 0, 1]) k.add(k.turn([[.009, -.021], [0, .024]], 3), { ...M, at: [X + H[3][0] + q * .012, Y + H[3][1] + .014, Z + .004], rot: [0, 0, q * -32], color: (x, y) => mix('#ff8a12', '#ffe23a', (y - Y - H[3][1]) * 30) });
  }
  const tx = bend(TALL); for (let i = 0; i < 5; i++) { const a = (i - 2) * 24; k.add(k.turn([[.013, -.03], [0, .036]], 3), { ...M, at: [X + tx - Math.sin(a * D) * -.026, Y + TALL + .026 - Math.abs(i - 2) * .006, Z + (i % 2 ? .008 : -.006)], rot: [0, 0, -a], color: (x, y) => mix('#ff6a12', '#ffe23a', (y - Y - TALL) * 18) }); }
  for (const s of [1, -1]) { const x = X + bend(.196) + s * .0145, r = s > 0 ? .0155 : .013; k.add(k.turn([[r, 0], [r * .8, r * .6], [0, r * .85]], 6), { ...M, at: [x, Y + .196, Z + .027], rot: [90, 0, 0], color: '#ffffff' }); k.add(k.turn([[r * .5, 0], [0, r * .3]], 5), { ...M, at: [x - .001, Y + .195, Z + .027 + r * .74], rot: [90, 0, 0], color: '#14082c' }); }
  for (const [w, h, z, c] of [[.021, .026, .031, '#5c0428'], [.017, .008, .036, '#ffffff']]) k.add(k.plate([[-w, 0], [-w * .7, -h * .7], [0, -h], [w * .7, -h * .7], [w, 0]], .008, 0), { ...M, at: [X + bend(.17), Y + .176, Z + z - .004], rot: [0, 0, -6], color: c });
}

// ---- the tails of the coat, on the belly
function skirt(k) {
  const { mix, lit, sheet } = tools(k);
  for (const [y, r, t] of [[.07, .236, .3], [.008, .245, .14]]) {
    const row = (dy, dr) => Array.from({ length: 21 }, (_, i) => { const q = Math.floor(i / 2) + (i % 2 ? .86 : 0) + .57, a = (q / 5 - 1) * PI, c = Math.cos(a), s = Math.sin(a), e = v => Math.sign(v) * Math.abs(v) ** .8; return [e(s) * (r + dr), y + dy, e(c) * (c > 0 ? r + dr + .006 : (r + dr) * .77)]; });
    sheet([row(.036, -.016), row(.036, .002), row(-.02, .016), row(-.033, .018), row(-.035, -.01)], (q, i, p, n) => q === 2 ? lit(mix('#d98a1c', '#ffe58a', .5 + .5 * n.z), n) : q === 3 ? new k.THREE.Color('#0c0f36') : i % 2 ? lit(mix('#6f8be6', CHALK, .5), n) : lit(mix('#131a56', '#3350c8', t + .1 * n.z), n));
  }
}

export default {
  id: 'sg_vp_plate', name: "Breastplate of the Vice President", base: 'plate_chest', slot: 'chest', cls: 'butcher',
  note: 'Final reductions apply to whoever is standing in front of it.',
  sky: 'ruby',
  icon(K) {
    const { path, face, line, oval, star, repeat, group, ink } = K, twin = body => body + group('translate(100 0) scale(-1 1)', body), n = v => v.toFixed(1);
    const burst = (m, a, b) => 'M' + Array.from({ length: m * 2 }, (_, i) => { const q = i / m * PI - PI / 2, d = i & 1 ? b : a; return n(Math.cos(q) * d) + ' ' + n(Math.sin(q) * d); }).join('L') + 'Z';
    return group('translate(6 6.500) scale(.87)',
      // the back of the collar, the coat with its pads and stripes
      path('M32 22Q50 8 68 22L64 34H36Z', '#1c2a86', 2.8) + face('M37 21Q50 13 63 21L60 30H40Z', '#7c0526') +
      path('M33 19Q18 20 6 27Q2 33 4 40L14 44Q16 56 13 70Q12 82 14 91Q50 101 86 91Q88 82 87 70Q84 56 86 44L96 40Q98 33 94 27Q82 20 67 19L50 60Z', '#223aa8', 3) +
      face('M14 44Q16 56 13 70Q12 82 14 91Q32 96 50 96.500V62L30 34Z', '#1a2a86') + twin(line('M22 47Q24 62 21 91M35 60Q36 76 35 94', '#8fa8ff', 1.8) + line('M5 37Q5 30 12 26Q20 22 28 21', 'gold', 3)) +
      twin(line('M5.500 38Q4 31 11 27', '#ffd04a', 3.4)) + line('M14 87Q50 97 86 87', '#ffc83a', 2.6) +
      // the shirt, the lapels ground sharp
      path('M35 20 50 27 65 20 68 34 52 74H48L32 34Z', '#ffffff', 2.4) + face('M35 24 40 38 49 62 48 74 32 34Z', '#b9c2f0') +
      twin(path('M34 19 45 44 49 80 35 66 24 47 1 9 27 26Z', '#e3172b', 2.8) + face('M1 9 24 47 35 66 49 80 48.500 74 38 62 28 45 10 17Z', '#eef4ff') + face('M35 23 44 45 46 62 38 44Z', '#ff6a50') + path('M35 17 50 27 41 38 31 24Z', '#ffffff', 2.2)) +
      // the tie
      path('M44 37 56 37 63 82 50 98 37 82Z', '#2f55e6', 2.8) + face('M43 45 57 39 58 46 42 53ZM40.500 62 60 53.500 61 61 39.500 70.500ZM38.500 79 62 69 63 77 40 87Z', '#fff3d6') + face('M41.700 55 58.500 47.700 58.900 50 41.300 57.800ZM39.200 73 61.200 63.500 61.600 66 38.800 75.800Z', '#e8203a') +
      path('M42 26H58L55.500 38H44.500Z', '#4a72ff', 2.6) +
      // the one idea he has, in the pocket
      line('M80 44Q91 42 90 30', ink, 9) + line('M80 44Q91 42 90 30', '#3fe6d2', 5) + line('M74 44Q64 42 64 32', ink, 9) + line('M74 44Q64 42 64 32', '#3fe6d2', 5) +
      path('M70 17 66 8 73 12 76 3 80 11 87 7 84 17Z', '#ffc41f', 2) + path('M70 65Q72 52 69 40Q66 26 69 18Q77 11 85 18Q88 28 85 40Q82 52 84 65Z', '#22d3cb', 2.8) + face('M80 62Q79 50 82 38Q84 26 82 18Q87 22 84.500 38Q81 50 82.500 62Z', '#0f93b0') +
      oval(73.500, 23, 4, 4.700, '#ffffff', 1.7) + oval(81, 22.500, 4, 4.700, '#ffffff', 1.7) + oval(74.500, 23.500, 1.700, 2.200, ink, 0) + oval(80.500, 23, 1.700, 2.200, ink, 0) + path('M70 30Q77 32 84 29.500Q83 38 77 38Q71 38 70 30Z', '#7c0526', 1.7) +
      path('M66 62 89 59 90 66 67 69Z', 'gold', 2.4) + oval(74, 80, 3.200, 3.200, 'gold', 1.8) +
      // the sale sign
      group('translate(23 66) rotate(-6)', path(burst(13, 24.500, 18.500), 'steel', 3) + face(burst(13, 22.300, 17.300), '#ffd21f') + oval(0, 0, 14.800, 14.800, '#e3172b', 2) + line('M-6 9 6 -9', '#ffffff', 4.600) + '<circle cx="-6.6" cy="-4.600" r="3.1" fill="none" stroke="#ffffff" stroke-width="3"/><circle cx="6.6" cy="4.600" r="3.1" fill="none" stroke="#ffffff" stroke-width="3"/>')) +
      star(12, 90, .7) + star(90, 90, .6);
  },
  wear: [
    { on: 'chest', build(k) { jacket(k); lapels(k); tie(k); sign(k); tag(k); tubeMan(k); return { pivot: POCKET, animate({ t, walk, power, pivot }) {
      const S = Math.sin, calm = 1 - power;
      pivot.rotation.set(.05 + .06 * S(t * 2.1) + power * .12 * S(t * 23), calm * (.35 * S(t * 1.9) + .2 * S(t * 3.3)) + power * .9 * S(t * 19), calm * (.13 * S(t * 2.6) + walk * .12 * S(t * 9)) - .06 + power * .32 * S(t * 16));
      pivot.scale.set(1 - power * .08, 1 + .05 * S(t * 3.7) + walk * .05 * S(t * 9 + 1) + power * .28, 1);
    } }; } },
    { on: 'spine', build(k) { skirt(k); return {}; } },
  ],
};
