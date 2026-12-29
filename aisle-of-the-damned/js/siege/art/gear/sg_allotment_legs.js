// Kneeling is most of gardening, so these trousers have a flowerpot on each knee, planted. The left one grows something nobody can name
// (its label only says ?). In the right one sits the vegetable nobody ordered, who looks about and ducks into his soil at a blow.
// Denim guards on the thighs, laced on with garden twine: a packet of carrot seed in the left pocket, a trowel in the right loop.
// The knee bends backwards only, so all that is planted stands in FRONT of the thigh, and the backs of thigh and calf stay bare.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const DENIM = ['#17306e', '#4f8fe6'], HIDE = ['#6b2f16', '#e08a3c'], TWINE = ['#a8742c', '#ffe79a'], CLAY = ['#96321a', '#ff8d4a'], LEAF = ['#1d7a34', '#b8f04e'];

function shed(k) {
  const T = k.THREE, { mix } = k;
  const mesh = (p, ix) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  // a sheet: at(u, v), u to his left, v down; color(column, row, x, y, z, nx, ny, nz) cell by cell
  const sheet = (nu, nv, at, color, { flip, ...o } = {}) => {
    const p = [], ix = []; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...at(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; flip ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
    k.add(mesh(p, ix), { ...o, color: (...q) => { const c = Math.floor(n++ / 6); return color(c % nu, Math.floor(c / nu), ...q); } });
  };
  // a leaf from b along d, n its upper side: a folded blade with a pale rib, seen from both sides
  const blade = (b, d, n, len, w, { curl = .3, o = {}, c = LEAF } = {}) => {
    d = unit(d); const s = unit(cross(d, n)), up = cross(s, d), L = [[0, .12], [.3, .85], [.65, 1], [1, 0]], p = [], ix = [];
    const at = (t, e, lift) => [0, 1, 2].map(i => b[i] + d[i] * len * t + up[i] * (len * curl * (t - 1.5 * t * t) + lift) + s[i] * e);
    for (const [t, e] of L) p.push(...at(t, -w * e, w * .35 * e), ...at(t, 0, 0), ...at(t, w * e, w * .35 * e));
    for (let i = 0; i < 3; i++) for (const j of [0, 1]) { const a = i * 3 + j; if (i < 2) ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); else ix.push(a, a + 1, 10); }
    const all = [...ix]; for (let i = 0; i < ix.length; i += 3) all.push(ix[i], ix[i + 2], ix[i + 1]);
    k.add(mesh(p, all).toNonIndexed(), { surface: 'leaf', ...o, color: (x, y, z) => { const q = [x - b[0], y - b[1], z - b[2]], t = Math.hypot(...q) / len, e = Math.abs(q[0] * s[0] + q[1] * s[1] + q[2] * s[2]) / w; return mix(mix(c[0], c[1], .15 + .85 * wave(0, .9, t)), '#f4ffb8', .45 * wave(.22, .04, e) * wave(1, .3, t)); } });
  };
  const flat = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
  return { mesh, sheet, blade, flat, mix };
}

// round the thigh: a from the front, positive outwards
const round = (a, y, up = 0) => [Math.sin(a) * (.133 + up), y, Math.cos(a) * ((Math.cos(a) > 0 ? .134 : .152) + up)];
const FROM = -.85, TO = 2.35, top = a => -.045 + .065 * wave(-.2, 1.3, a) - .035 * wave(1.6, 2.35, a), low = a => -.15 - .035 * wave(-.2, 1.2, a) + .06 * wave(1.4, 2.35, a);

function guard(k) {
  const { sheet, mix } = shed(k), C = { surface: 'cloth' };
  const at = (up, e = 0) => (u, v) => { const a = FROM + e + u * (TO - FROM - 2 * e), t = top(a) - e * .1, b = low(a) + e * .1; return round(a, t + (b - t) * v, up + .008 * Math.sin(Math.PI * v)); };
  sheet(8, 3, at(.028), (c, r, x, y, z, nx) => mix(mix(DENIM[0], DENIM[1], .25 + .75 * wave(-.19, 0, y)), '#a9d2ff', .3 * wave(.1, .15, z)), C);
  sheet(4, 1, at(.012, .03), () => '#0d1838', { ...C, flip: true });
  // the hem, a rolled strip of hide
  const loop = []; for (let i = 0; i <= 4; i++) loop.push([i / 4, 0]); loop.push([1, .5]); for (let i = 4; i >= 0; i--) loop.push([i / 4, 1]); loop.push([0, .5], [0, 0]);
  k.add(k.tube(loop.map(([u, v]) => at(.028)(u, v)), .012, 18, 3), { ...C, color: (x, y, z, nx, ny, nz) => mix(HIDE[0], HIDE[1], .45 + .35 * ny + .25 * nz) });
  // a patch off the tablecloth
  const P = (u, v) => round(-.55 + .74 * u + .05 * v, -.06 - .072 * v + .012 * u, .04);
  sheet(3, 3, P, (c, r) => (c + r) % 2 ? '#fff3d2' : '#e8283a', C);
  // garden twine round the back, twice, and its knot
  for (const [y, d] of [[-.022, -.01], [-.105, .012]]) k.add(k.tube([[TO - .15, 0], [2.9, .4], [3.6, .7], [4.4, 1], [2 * Math.PI + FROM + .12, 1]].map(([a, t]) => round(a, y + d * t, .015)), .009, 5, 3), { ...C, color: (x, yy, z, nx, ny) => mix(TWINE[0], TWINE[1], .5 + .5 * ny) });
}

// ---- left pocket: carrots, says the packet
function packet(k) {
  const { sheet, flat, mix } = shed(k), A = .86, P = { surface: 'paper' }, R = [3, A * 180 / Math.PI, -7];
  const place = (g, at, o) => { const m = new k.THREE.Matrix4().makeRotationFromEuler(new k.THREE.Euler(...R.map(d => d * Math.PI / 180))); g.translate(...at); g.applyMatrix4(m); g.translate(...round(A, -.05, .05)); k.add(g, { ...P, ...o }); };
  place(k.box(.112, .15, .018, .005), [0, 0, 0], { color: (x, y, z, nx, ny, nz) => mix('#e8a21f', '#fff0a0', .35 + .5 * wave(-.12, .03, y) + .2 * nz) });
  place(k.box(.116, .036, .024, 0), [0, .062, 0], { color: (x, y) => mix('#a3122c', '#ff4a42', wave(-.01, .05, y)) });
  place(flat(k.turn([[.001, -.052], [.016, -.026], [.026, .008], [0, .021]], 5).scale(1, 1, .5)), [0, -.012, .008], { color: (x, y) => mix('#e0480c', '#ff9c2e', wave(-.09, -.03, y)) });
  for (const s of [-1, 0, 1]) place(k.gem(.013).scale(.8, 1.7, .5).rotateZ(-s * .75), [s * .013, .026, .013], { color: s ? '#2f9a34' : '#7ed63e' });
  const pocket = (u, v) => round(A + (u * 2 - 1) * (.62 - .1 * v * v), -.085 - .092 * v + .02 * Math.abs(u * 2 - 1), .039 + .034 * Math.sin(Math.PI * u) ** .6 * (1 - .75 * v * v));
  sheet(5, 2, pocket, (c, r, x, y, z) => mix(HIDE[0], HIDE[1], .2 + .8 * wave(-.17, -.06, y)), P);
  k.add(k.tube([0, .25, .5, .75, 1].map(u => pocket(u, 0)), .009, 4, 3), { ...P, color: (x, y, z, nx, ny) => mix(TWINE[0], TWINE[1], .5 + .5 * ny) });
}

// ---- right loop: the trowel, blade down (made for the left, worn on the right)
function trowel(k) {
  const { mesh, mix } = shed(k), I = { surface: 'iron' }, A = .9, ROWS = [[-.075, .3], [-.1, .95], [-.14, 1], [-.18, .72], [-.225, .02]], W = .33;
  const at = (e, y, up) => { const p = round(A + e * W, y, .043 + up - .02 * (1 - Math.abs(e))); return p; }, p = [], ix = [];
  for (const [y, w] of ROWS) p.push(...at(-w, y, .012), ...at(0, y, .03), ...at(w, y, .012));
  for (let i = 0; i < 4; i++) for (const j of [0, 1]) { const a = i * 3 + j; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  const back = p.length / 3; for (let i = 0; i < back; i++) p.push(p[i * 3] * .93, p[i * 3 + 1], p[i * 3 + 2] * .93);
  for (let i = 0; i < 4; i++) for (const [a, b] of [[i * 3, i * 3 + 3], [i * 3 + 5, i * 3 + 2]]) ix.push(a, a + back, b, b, a + back, b + back);
  k.add(mesh(p, ix).toNonIndexed(), { ...I, color: (x, y, z) => { const e = Math.abs(Math.atan2(x, z) - A) / W; return mix(mix('#6f8fc0', '#f6fbff', wave(-.2, -.08, y) * .55 + .45 * wave(.3, .9, e)), '#5b3a22', .75 * wave(-.165, -.205, y)); } });
  const q = (y, up) => round(A, y, up);
  k.add(k.tube([q(-.1, .056), q(-.06, .072), q(-.03, .066)], .0095, 3, 4), { ...I, color: '#a9c2e6' });
  k.add(k.tube([q(-.036, .066), q(-.005, .068), q(.035, .07), q(.07, .074)], u => u > .99 ? .004 : .0145 + .009 * Math.sin(Math.PI * (.12 + u * .8)), 4, 6), { ...I, color: (x, y, z, nx, ny, nz) => y < -.025 || y > .05 ? '#ffcf58' : mix('#a01226', '#ff5a48', .4 + .3 * nx + .3 * nz) });
  k.add(k.tube([round(A - .4, -.066, .028), round(A - .2, -.058, .068), round(A, -.054, .09), round(A + .2, -.058, .068), round(A + .4, -.066, .028)], .013, 5, 3), { ...I, color: (x, y, z, nx, ny) => mix(HIDE[0], HIDE[1], .5 + .5 * ny) });
}

// ---- the pots: the knee stands in the back of them
const CZ = .09, CY = .056, TURN = 7;      // middle of the pot, top of the soil, degrees outwards
function pot(k) {
  const { flat, mix } = shed(k), T = k.THREE, C = { surface: 'plaster', at: [.014, 0, CZ], rot: [0, TURN, 0] }, SPAN = 4.3;
  const cut = (rows, n) => new T.LatheGeometry(rows.map(p => new T.Vector2(...p)), n, -SPAN / 2, SPAN);
  const clay = (x, y, z, nx, ny, nz) => mix(mix(mix(CLAY[0], CLAY[1], .3 + .6 * wave(-.16, .05, y) + .25 * ny), '#ffd0a0', .55 * wave(.055, .076, y) * wave(.2, .9, ny + .4)), '#e9e2cf', .4 * wave(-.08, -.11, y + .012 * Math.sin(x * 70)));
  k.add(cut([[.055, -.122], [.086, -.115], [.114, .024]], 9), { ...C, color: clay });
  k.add(flat(cut([[.112, .014], [.131, .02], [.136, .064], [.126, .076], [.108, .066]], 9)), { ...C, color: (x, y, z, nx, ny, nz) => (ny < .3 && nz * (z - CZ) + nx * x < 0) ? '#5a1d14' : clay(x, y, z, nx, ny, nz) });
  k.add(cut([[.113, CY], [.082, CY + .03], [.02, CY + .05]], 8), { ...C, color: (x, y, z) => mix('#2b1512', '#7a4526', .5 + .5 * Math.sin(x * 160 + z * 90)) });
  // the strap round the calf
  k.add(k.tube([[.1, -.045, .05], [.1, -.05, 0], [.073, -.052, -.082], [0, -.053, -.115], [-.073, -.052, -.082], [-.1, -.05, 0], [-.09, -.045, .05]], .0125, 7, 3), { surface: 'plaster', color: (x, y, z, nx, ny) => mix(HIDE[0], HIDE[1], .5 + .5 * ny) });
}
const FRONT = CZ + .07;

function seedling(k) {
  const { blade, mix } = shed(k), G = { surface: 'leaf' }, Z = FRONT + .005, X = .018;
  k.add(k.tube([[X, .07, Z], [X - .008, .13, Z + .008], [X + .004, .185, Z + .018]], u => .012 - .004 * u, 4, 4), { ...G, color: (x, y) => mix('#3f8a2c', '#d2f56a', wave(.08, .18, y)) });
  const t = [X + .002, .18, Z + .016]; blade(t, [1, .5, .25], [-.35, 1, .5], .125, .048); blade(t, [-.9, .75, .25], [.45, 1, .5], .11, .045);
  blade(t, [.1, 1, .3], [0, -.2, 1], .085, .03, { c: ['#5fb53a', '#eaff8a'] }); blade([.06, .07, Z - .02], [.9, .8, .4], [-.4, 1, .3], .1, .04);
  // the label
  const L = { ...G, rot: [-6, -4, 10] }, P = [-.058, .125, Z + .012];
  k.add(k.plate([[-.008, -.075], [.008, -.075], [.008, -.02], [.034, -.014], [.034, .038], [-.034, .038], [-.034, -.014], [-.008, -.02]], .009, 0), { ...L, at: P, color: (x, y) => mix('#b9a27a', '#fffbe8', wave(.05, .11, y)) });
  k.add(k.plate([[-.016, .02], [-.006, .033], [.01, .032], [.017, .019], [.006, .008], [.005, .001], [-.005, .001], [-.005, .012], [.005, .02], [-.005, .023]], .007, 0), { ...L, at: [P[0], P[1], P[2] + .005], color: '#d3172e' });
  k.add(k.box(.01, .008, .007, 0), { ...L, at: [P[0] + .001, P[1] - .008, P[2] + .005], color: '#d3172e' });
}

// ---- the vegetable: made facing front on the left knee; about the soil it stands in
function veg(k) {
  const { blade, mix } = shed(k), G = { surface: 'leaf', part: 'motion' }, Z = FRONT - .006, Y = .122;
  k.add(k.turn([[.045, -.045], [.068, -.012], [.066, .024], [.042, .05], [0, .058]], 9), { ...G, at: [0, Y, Z], color: (x, y, z, nx, ny) => mix(mix('#fff6df', '#f3cfdc', wave(.09, .12, y)), mix('#7a1b8f', '#d95fd6', .4 + .6 * ny), wave(.118, .136, y + .008 * Math.sin(x * 90))) });
  for (const s of [1, -1]) {
    k.add(k.ball(.026, 6, 4), { ...G, at: [s * .029, Y + .01, Z + .05], scale: [1, 1.1, .6], color: (x, y) => mix('#b9b4d8', '#ffffff', wave(Y - .02, Y, y)) });
    k.add(k.ball(.0125, 5, 3), { ...G, at: [s * .029 + .004, Y + .006, Z + .0635], scale: [1, 1.2, .5], color: '#16081e' });
    k.add(k.box(.044, .013, .016, 0), { ...G, at: [s * .03, Y + .042 + (s > 0 ? .009 : 0), Z + .056], rot: [-15, 0, s > 0 ? 14 : 12], color: '#3f0c50' });
  }
  const t = [0, Y + .052, Z]; blade(t, [-.75, 1, .3], [.6, .6, .5], .115, .042, { o: G }); blade(t, [.8, 1, .3], [-.6, .6, .5], .105, .041, { o: G }); blade(t, [.05, 1, .35], [0, .2, 1], .12, .042, { o: G, c: ['#2f9438', '#dcff74'] });
}

export default {
  id: 'sg_allotment_legs', name: "Trousers of the Allotment", base: 'leather_legs', slot: 'legs', cls: 'stocker',
  note: 'Kneel twice a week. Do not overwater the knees.',
  sky: 'mint',
  icon(K) {
    const { path, face, line, oval, mirror, group } = K, ink = K.ink, D = '#3f78d8', H = '#b55a22';
    const pot = path('M14 66H44L39.500 91Q29 95 18.500 91Z', '#e0602c', 3) + face('M37 67H43L38.500 91Q36 92.500 33 93Z', '#8e2c1688') + face('M18 67H23L25 92 21 91Z', '#ffb27a99') +
      path('M10 56Q29 61 48 56L46.500 68Q29 73 11.500 68Z', '#f27a3c', 3) + line('M13.500 59.500Q29 63.500 44.500 59.500', '#ffd0a0', 2.2);
    const leaf = (d, r, c = '#5cc23a') => path(d, c, 2.4) + line(r, '#efff9a', 1.7);
    const cuff = path('M12 87.500H45V95H11Z', H, 2.6) + line('M15 90H42', '#ffb765', 1.5);
    return path('M25 8Q50 12 75 8L88 44 89 91 55 91 51.500 36H48.500L45 91 11 91 12 44Z', D, 4.4) + face('M25 10 33 11 22 88H13.500L14.500 44Z', '#9cc8ff77') + face('M75 10 68 11 78 88H86.500L85.500 44Z', '#142c6b77') + mirror(cuff) +
      path('M24 6Q50 10.500 76 6L77.500 15Q50 20 22.500 15Z', H, 2.8) + line('M26 9.500Q50 13.500 74 9.500', '#ffb765', 1.5) + path('M45 8.500H55V18.500H45Z', 'gold', 2) +
      // the packet, the trowel
      group('translate(4 1) rotate(9 77 30)', path('M68 15H86V42H68Z', '#ffd95a', 2.4) + path('M67 13H87V21H67Z', '#ee3338', 2.2) + path('M73.500 26H80.500L77 38Z', '#ff7a1e', 1.6) + path('M64.500 33Q77 37 89.500 33L87 48H67Z', H, 2.4)) +
      group('translate(-5 -1) rotate(9 23 28)', path('M19.500 6H26.500V22H19.500Z', '#ee3338', 2.2) + path('M21.500 21H24.500V30H21.500Z', 'steel', 1.6) + path('M14.500 30H31.500Q33 40 23 50Q13 40 14.500 30Z', 'steel', 2.4) + path('M12 23.500H34V28.500H12Z', H, 2)) +
      // the vegetable
      group('translate(8.500 13) scale(.83)', leaf('M29 36Q12 34 11 20Q25 19 29 36Z', 'M15 23Q24 26 28 34') + leaf('M29 36Q46 35 48 21Q34 19 29 36Z', 'M44 24Q35 26 30 34') + leaf('M29 37Q20 25 29 13Q39 25 29 37Z', 'M29 18V34', '#8fdc48') +
      path('M29 33Q47 34 47 49Q46 62 29 66Q12 62 11 49Q11 34 29 33Z', '#a932b4', 3) + face('M13 53Q29 48 45 53Q43 62 29 65Q15 62 13 53Z', '#fff0dc') + face('M15 46Q16 37 27 35.500Q19 39 18 47Z', '#ffb5f6') +
      oval(22, 48, 5.8, 6.6, '#fff', 2) + oval(36, 48, 5.8, 6.6, '#fff', 2) + oval(23.500, 50, 2.6, 3.2, ink, 0) + oval(37.500, 50, 2.6, 3.2, ink, 0) + line('M15 41 27 43.500', ink, 3) + line('M31 40 43 38', ink, 3) +
      // the seedling and its label
      line('M73 58Q70 48 73 38', ink, 7) + line('M73 58Q70 48 73 38', '#8fdc48', 3.6) + leaf('M73 40Q87 42 94 29Q78 23 73 40Z', 'M90 30Q80 32 75 38') + leaf('M73 40Q58 40 54 26Q70 23 73 40Z', 'M58 28Q67 31 71 38') +
      path('M58 54V66H62V54Z', '#fff3cf', 1.8) + path('M51.500 41H68.500V56.500H51.500Z', '#fff9e2', 2.4) + line('M57 46.500Q57.500 43.800 60.200 43.900Q63.300 44.300 62.600 47Q60 48.800 60.100 51', '#d3172e', 2.5) + face('M58.800 52.500H61.400V55H58.800Z', '#d3172e') +
      pot + group('translate(42 0)', pot));
  },
  wear: [
    { on: 'thigh_L', build(k) { guard(k); return {}; } },
    { on: 'thigh_L', single: true, build(k) { packet(k); return {}; } },
    { on: 'thigh_L', single: 'right', build(k) { trowel(k); return {}; } },
    { on: 'shin_L', build(k) { pot(k); return {}; } },
    { on: 'shin_L', single: true, build(k) { seedling(k); return {}; } },
    { on: 'shin_L', single: 'right', build(k) {
      veg(k); return { pivot: [0, .08, FRONT - .006], animate({ t, walk, power, pivot, home }) {
        pivot.position.y = home[1] - .055 * power + .004 * Math.sin(t * 2.1); pivot.scale.setScalar(1 - .34 * power); pivot.rotation.set(.05 * Math.sin(t * 1.7), .35 * Math.sin(t * .7) * (1 - power), .07 * Math.sin(t * (2.1 + 6 * walk)));
      } };
    } },
  ],
};
