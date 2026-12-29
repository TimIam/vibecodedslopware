// Twelve on the Dot: a sundial on a stick. The sun sits on the fin and says it is noon; the fin's shadow has had enough and is
// leaving down the haft. The ray crown is the pivot (it ticks round, and snaps the long ray to the top on a blow); the shadow is
// the only shape on its own surface, so animate() can find its mesh in the body and make it creep and flinch.
const SUN = [0, .548, .036], DIAL = [0, .335, 0], TIP = 20, SHADOW = 'glass';
const LEAN = { way: -100, write: 45, out: 16, fore: 30 };      // degrees: which way is away from the hero, how far when writing, and out and forward in a swing
const RAD = Math.PI / 180, ct = Math.cos(TIP * RAD), st = Math.sin(TIP * RAD);
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a point given on the tipped dial (x, height above it, z) -> the piece's own space, and its radius back again
const onDial = (x, y, z) => [x, DIAL[1] + y * ct - z * st, y * st + z * ct];
const dialR = (x, y, z) => Math.hypot(x, (z - (y - DIAL[1]) * st / ct) * ct);

function build(k) {
  const T = k.THREE, mix = k.mix;
  // rings of points joined into a hard edged skin, closed at both ends, always facing out
  const loft = rings => {
    const out = [], mid = r => [0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / r.length), M = rings.map(mid);
    const tri = (a, b, c, m) => {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const d = n.reduce((s, v, i) => s + v * ((a[i] + b[i] + c[i]) / 3 - m[i]), 0); out.push(...a, ...(d < 0 ? c : b), ...(d < 0 ? b : c));
    };
    for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], m = M[i].map((v, j) => (v + M[i + 1][j]) / 2); for (let j = 0; j < a.length; j++) { const n = (j + 1) % a.length; tri(a[j], a[n], b[n], m); tri(a[j], b[n], b[j], m); } }
    const all = mid(M); for (const [r, m] of [[rings[0], M[0]], [rings.at(-1), M.at(-1)]]) for (let j = 0; j < r.length; j++) tri(r[j], r[(j + 1) % r.length], m, all);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  };
  const GOLD = { surface: 'gold', glow: .16 };      // everything gold is lit a little by its neighbour
  const gold = (lo, hi) => (x, y, z, nx, ny, nz) => mix(mix('#8a3000', '#ffa210', wave(lo, hi, y)), '#ffc02a', Math.max(0, ny * .7 + nz * .25));

  // ---- the ray crown: twelve flames, uneven, no two neighbours in one plane; number 0 is the long one
  const LEN = [.108, .064, .088, .062, .094, .068, .083, .06, .098, .066, .086, .064], W = [.036, .028, .033, .027, .034, .028, .032, .027, .034, .028, .033, .028];
  const heat = (x, y, z, nx, ny, nz) => {
    const dx = x - SUN[0], dy = y - SUN[1], r = Math.hypot(dx, dy) || 1, u = (r - .082) / .1, side = (nx * -dy + ny * dx) / r;
    return mix(mix(mix('#ffe45a', '#ffa800', wave(0, .4, u)), '#ff4a00', wave(.3, 1, u)), side > 0 ? '#ffdc3a' : '#b81e00', Math.min(.6, Math.abs(side) * (side > 0 ? .6 : .75)));
  };
  for (let i = 0; i < 12; i++) {
    const L = LEN[i], w = W[i], hook = i === 0 ? 0 : i % 2 ? .014 : -.008, lean = i === 0 ? .01 : i % 2 ? .036 : -.012;
    k.add(loft([0, .3, .62, 1].map((u, j) => { const h = w * [.8, 1, .62, .06][j], d = [.022, .027, .019, .002][j], x = hook * u * u * 1.6, y = .072 + u * (L + .012), z = lean * u; return [[x - h, y, z], [x, y, z + d], [x + h, y, z], [x, y, z - d]]; })),
      { surface: 'gold', part: 'motion', glow: .5, at: SUN, rot: [0, 0, -30 * i], color: heat });
  }
  k.add(k.ring(.087, .014, 20, 4), { surface: 'gold', part: 'motion', glow: .5, at: SUN, color: (x, y, z, nx, ny, nz) => mix('#a82c00', '#ffc42a', nz * .6 + .4) });

  // ---- the sun, stern and pleased with himself
  const BIG = 1.09, HOT = { surface: 'wax', glow: .55, scale: BIG }, F = (x, y, z) => [SUN[0] + x * BIG, SUN[1] + y * BIG, SUN[2] + z * BIG];
  const skinZ = (x, y) => .066 * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (.084 * .084)));
  k.add(k.ball(.084 * BIG, 16, 10), { ...HOT, at: SUN, scale: [1, 1, .79], color: (x, y, z) => { const dx = x - SUN[0], dy = y - SUN[1], r = Math.hypot(dx - .012, dy - .018); return mix(mix('#fff8b8', '#ffd01c', wave(0, .06, r)), '#ff7400', wave(.05, .105, r)); } });
  const lump = (x, y, r, sc, rot, color, dz = 0) => k.add(k.ball(r * BIG, 8, 5), { ...HOT, at: F(x, y, skinZ(x, y) + dz), rot, scale: sc, color });
  for (const s of [1, -1]) {
    lump(s * .042, -.017, .021, [1.15, .85, .6], [0, 0, 0], (x, y) => mix('#ff7a10', '#ffe24a', (y - SUN[1] + .034) * 30));      // cheeks
    lump(s * .031, .014, .0165, [1.25, .85, .55], [0, 0, 0], '#fffdf0');
    lump(s * .031 + .005, .011, .0085, [1, 1.1, .6], [0, 0, 0], '#4a0f04', .0065);      // both looking one way, down the nose
    // a heavy lid and a heavier brow
    k.add(k.ball(.0185 * BIG, 8, 5), { ...HOT, at: F(s * .031, .022, skinZ(.031, .022) - .001), rot: [0, 0, s * 10], scale: [1.25, .55, .72], color: '#ff9a14' });
    k.add(loft([[-.004, .0045, .012], [.014, .0085, .014], [.034, .008, .012], [.052, .002, .004]].map(([x, h, d], i) => { const cx = s * (x + .008), cy = [.022, .031, .044, .047][i] + (s > 0 ? .006 * i / 3 : 0), z = skinZ(cx, cy) + .001; return [[cx, cy - h, z], [cx, cy - h * .5, z + d], [cx, cy + h * .7, z + d * .8], [cx, cy + h, z - .004]]; })),
      { ...HOT, at: SUN, color: (x, y, z, nx, ny) => mix('#7a1400', '#d8440a', ny * .7 + .2) });
  }
  k.add(loft([[.026, .006, .006], [.006, .008, .014], [-.012, .0135, .021], [-.02, .008, .008]].map(([y, w, d]) => { const z = skinZ(0, y); return [[-w, y, z - .006], [-w * .5, y, z + d], [w * .5, y, z + d], [w, y, z - .006]]; })), { ...HOT, at: SUN, color: (x, y, z, nx, ny) => mix('#ff8410', '#fff09a', .55 + nx * .5 + ny * .4) });
  k.add(k.tube([[-.026, -.037], [-.01, -.042], [.012, -.04], [.03, -.03], [.038, -.02]].map(([x, y]) => [x, y, skinZ(x, y) + .002]), u => .0035 + .003 * Math.sin(u * 3.14), 8, 4), { ...HOT, at: SUN, color: '#6e1402' });      // the smirk
  lump(.004, -.056, .014, [1.3, .7, .6], [0, 0, 0], '#ffb01c');

  // ---- the fin he sits on, its point always at twelve
  const zy = [0, -90, 0];
  const fin = [[-.016, .31], [-.15, .355], [-.165, .375], [-.153, .4], [-.15, .56], [-.152, .7], [-.128, .73]];
  k.add(k.plate(fin, .042, .01, { holes: [[[-.052, .378], [-.112, .575], [-.132, .575], [-.132, .398]]] }), { ...GOLD, rot: zy, color: (x, y, z, nx) => mix(mix('#b23c00', '#ff9d08', wave(.33, .6, y)), '#ffc02a', Math.abs(nx) < .8 ? .7 : 0) });
  k.add(k.plate([[-.045, .37], [-.108, .585], [-.138, .585], [-.138, .392]], .024, 0), { surface: 'wax', rot: zy, color: (x, y) => mix('#8e1000', '#ff5a08', wave(.37, .6, y)) });
  k.add(k.rod(.02, .07, 8), { ...GOLD, at: [0, SUN[1], -.055], rot: [90, 0, 0], color: '#e07a0a' });
  k.add(k.gem(.024), { ...HOT, at: [0, .742, -.142], scale: [.95, 1.5, .95], color: (x, y, z, nx, ny) => mix('#ff5a00', '#fff3a0', .5 + ny * .5 + nx * .3) });

  // ---- the dial: a fluted cup, a heavy rim and twelve studs, tipped to be read
  const place = { at: DIAL, rot: [TIP, 0, 0] };
  k.add(k.turn([[.1, -.022], [.126, -.02], [.144, -.012], [.15, .002], [.143, .016], [.128, .024], [.112, .022], [.103, .006]], 26), { ...GOLD, ...place, color: (x, y, z, nx, ny, nz) => mix(mix('#7e2800', '#ff9c0c', ny * .6 + .6), '#ffcb38', wave(.35, .95, ny * .8 + nz * .35) * .7) });
  k.add(k.turn([[.106, .009], [.055, .012], [0, .013]], 24), { surface: 'wax', ...place, color: (x, y, z) => mix('#fff0a8', '#f04c04', wave(.02, .105, dialR(x, y, z))) });
  k.add(k.bend(k.turn([[.026, -.092], [.03, -.078], [.047, -.062], [.084, -.04], [.12, -.012]], 24), v => { const a = Math.atan2(v.z, v.x), f = 1 + .07 * Math.sign(Math.cos(a * 12)) * wave(.03, .08, Math.hypot(v.x, v.z)); const q = wave(-.092, -.012, v.y), y = v.y; v.x *= f; v.z *= f; v.y = y; const zz = v.z; v.y = y * (1 + q * (ct - 1)) - zz * st * q; v.z = zz * (1 + q * (ct - 1)) + y * st * q; }),
    { ...GOLD, at: DIAL, color: (x, y, z, nx, ny, nz) => mix('#8a2600', '#ff9a10', wave(.24, .33, y) * .6 + nz * .2 + .25) });
  for (let i = 0; i < 12; i++) {
    const a = i * 30 * RAD, big = i % 3 === 0, r = big ? .019 : .0145;
    k.add(k.turn([[r, 0], [r * .86, r * .75], [0, r * 1.15]], big ? 8 : 6), { ...GOLD, at: onDial(Math.sin(a) * .127, .021, Math.cos(a) * .127), rot: [TIP, 0, 0], color: (x, y, z, nx, ny, nz) => mix('#c84400', '#ffc93a', ny * .6 + nz * .4 + .1) });
    if (i && Math.abs(i - 6) > 1) k.add(k.plate([[-.004, .055], [.004, .055], [.007, .1], [-.007, .1]], .008, 0), { ...GOLD, at: onDial(0, .012, 0), rot: dialRot(T, a), color: '#a83400' });
  }

  // ---- the haft: sunset lacquer, gold ferrules, a plumb bob to keep it honest
  k.add(k.turn([[.0235, -.13], [.026, -.05], [.025, .05], [.0235, .13], [.0235, .25]], 10), { surface: 'wax', color: (x, y, z, nx) => mix(mix('#a81c08', '#ff7d12', wave(-.12, .22, y)), '#ffc24a', Math.max(0, nx * .3)) });
  for (const [y, r, h] of [[.106, .036, .024], [-.114, .036, .026]]) k.add(k.turn([[.024, -h / 2], [r, -h * .3], [r * 1.05, 0], [r, h * .3], [.024, h / 2]], 10), { ...GOLD, at: [0, y, 0], color: gold(y - .014, y + .012) });
  k.add(k.turn([[0, -.232], [.007, -.222], [.024, -.186], [.037, -.158], [.037, -.146], [.026, -.136], [.022, -.124]], 10), { ...GOLD, color: gold(-.225, -.14) });
  k.add(k.ring(.0385, .006, 12, 4), { surface: 'wax', at: [0, -.152, 0], rot: [90, 0, 0], color: '#ff5a0c' });

  // ---- the shadow: lies on the dial where the fin would throw it, slips over the rim and winds down the haft
  const night = (x, y, z, nx, ny, nz) => mix(mix('#04051f', '#1a30c4', ny * .55 + .42), '#6a94ff', wave(.4, 1, ny * .55 + nz * .3 - nx * .35) * .8), DARK = { surface: SHADOW, glow: .3, color: night };
  const p = (deg, r, y) => [Math.sin(deg * RAD) * r, y, Math.cos(deg * RAD) * r];      // 0: front, -90: away from the hero
  const trail = [onDial(-.004, .014, -.03), onDial(-.03, .022, .035), onDial(-.062, .028, .09), onDial(-.085, .03, .126), onDial(-.094, -.002, .148), onDial(-.072, -.046, .118), p(-10, .066, .252), p(60, .042, .234), p(150, .039, .216), p(240, .039, .2), p(330, .039, .183), p(420, .041, .165), p(510, .044, .149), p(590, .07, .142), p(622, .108, .144), p(631, .137, .164), p(631, .14, .194)];
  k.add(k.tube(trail, u => .009 + .013 * wave(0, .2, u) - .004 * wave(.35, .6, u) + .008 * wave(.8, 1, u), 46, 6), DARK);
  const [hx, hy, hz] = trail.at(-1), q = [hx, hy + .012, hz];
  k.add(k.bend(k.turn([[.012, -.034], [.028, -.018], [.034, .002], [.029, .023], [.016, .044], [.007, .062], [0, .076]], 8), v => { const u = wave(0, .076, v.y); v.x += u * u * .036; }), { ...DARK, at: q });      // a hood, blown back
  for (const s of [1, -1]) k.add(k.ball(.0105, 7, 5), { surface: SHADOW, glow: .3, at: [q[0] + .004 + s * .0135, q[1] + .004 + s * .002, q[2] + .029], scale: [.85, 1.25, .6], color: '#eaf6ff' });

  const find = new WeakMap(), up = new T.Vector3(0, 1, 0), lean = new T.Quaternion(), spin = new T.Quaternion(), way = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
  return { pivot: SUN, animate({ t, hit, cast, power, pivot }) {
    // one tick of thirty degrees at a time, with a small recoil; a blow puts the long ray at the top
    const n = t / .9, f = n - Math.floor(n), step = f < .14 ? wave(0, .14, f) * 1.18 : 1 + .18 * (1 - wave(.14, .3, f)), tick = Math.floor(n) + step, noon = Math.round(tick / 12) * 12, go = wave(.05, .45, power);
    spin.setFromAxisAngle(Z, -(tick + (noon - tick) * go) * 30 * RAD);
    // writing brings the fist up under his hat brim, so the wand tips outward in the fingers to miss it; in a swing it
    // tips forward, off his shoulder and then his face (a turn of |way| radians about way)
    const a = LEAN.way * RAD, swing = wave(0, .22, hit), out = (cast * LEAN.write + swing * LEAN.out) * RAD, fore = swing * LEAN.fore * RAD;
    way.set(Math.cos(a) * out + fore, 0, -Math.sin(a) * out); const turn = way.length(); lean.setFromAxisAngle(turn ? way.divideScalar(turn) : up, turn);
    pivot.quaternion.copy(lean).multiply(spin); pivot.position.applyQuaternion(lean); pivot.parent?.children[0]?.quaternion.copy(lean);
    const s = 1 + .2 * wave(.2, .9, power) + .012 * Math.sin(t * 5); pivot.scale.set(s, s, 1 + power * .2);
    // the shadow edges round the haft and out; a flash sends it back
    if (!find.has(pivot)) find.set(pivot, pivot.parent?.children[0]?.children.find(m => m.material.name === 'srfw_' + SHADOW) || null);
    const m = find.get(pivot); if (!m) return;
    const creep = (.5 + .5 * Math.sin(t * 1.1)) * (1 - go), jump = go * Math.sin(t * 46) * .02, w = .98 + creep * .07 - go * .07, h = 1 - go * .1;
    m.rotation.y = (creep - .4) * .16 + go * .12 + jump; m.scale.set(w, h, w); m.position.y = .335 * (1 - h);
  } };
}
// turns a mark lying in the XY plane so it lies on the dial, pointing out at angle a
function dialRot(T, a) {
  const m = new T.Matrix4().makeRotationX(TIP * RAD).multiply(new T.Matrix4().makeRotationY(a)).multiply(new T.Matrix4().makeRotationX(Math.PI / 2)), e = new T.Euler().setFromRotationMatrix(m, 'XYZ');
  return [e.x / RAD, e.y / RAD, e.z / RAD];
}

export default {
  id: 'sg_noon_wand', name: 'Twelve on the Dot', base: 'wand', slot: 'main_hand', cls: 'auditor',
  note: 'Right all day. Your shadow would like a word.',
  hold: { turn: -15, tilt: -10, grip: 'wand' }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, repeat, star, group, ink } = K, at = (a, r) => (50 + Math.sin(a * RAD) * r).toFixed(1) + ' ' + (28 - Math.cos(a * RAD) * r).toFixed(1);
    const blue = '#2b4df0', creep = d => line(d, ink, 11.5) + line(d, blue, 7.5) + line(d, '#8fb4ff', 1.5);
    return group('translate(20.5 16.5) scale(.67) rotate(38 50 50)',
      // the fin behind, its point past the rays
      path('M42 60 74 60 77 -9 71 -9Z', 'gold', 3) + path('M56 55H69.5L71 18Z', '#c8300a', 1.8) + path('M74 -20 79 -11 74 -2 69 -11Z', '#fff0a0', 2.2) +
      // haft, ferrules and plumb bob
      path('M45 74H55V112H45Z', '#ff6a14', 2.6) + face('M50.5 75H54V111H50.5Z', '#b32806') + path('M42.5 94H57.5V99H42.5Z', 'gold', 2) + path('M42.5 109H57.5L59 115 50 129 41 115Z', 'gold', 2.4) + line('M42 114.5H58', '#8e2606', 1.6) +
      // the dial
      path('M23 62Q30 72 43 75L45 80H55L57 75Q70 72 77 62Z', 'brass', 2.6) + oval(50, 61, 30, 11.5, 'gold', 3) + oval(50, 60, 21.5, 6.8, '#ffe9a0', 1.8) + line('M33 62.5 37 61.5 M42 65.6 44 63 M58 65.6 56 63 M67 62.5 63 61.5', '#d2380a', 2) +
      repeat(7, i => { const a = (-90 + i * 30) * RAD; return oval((50 + Math.sin(a) * 25.8).toFixed(1), (61.4 + Math.cos(a) * 9.2).toFixed(1), 2.5, 2.3, '#fff3a6', 1.3); }) +
      // the shadow over the rim and off down the haft
      creep('M47 63Q41 70 38 74Q38 81 50 81Q61 82 59 87Q55 91 42 89Q31 87 27 94') +
      path('M27 105Q15 104 15 93Q16 82 31 74Q30 82 36 89Q38 104 27 105Z', blue, 2.8) + face('M18 93Q19 85 27 80Q24 87 22 97Z', '#8fb4ff') + oval(24.5, 94, 2.5, 3.6, '#fff', 1) + oval(31.5, 94.5, 2.5, 3.6, '#fff', 1) + oval(25.4, 92.8, 1, 1.5, ink, 0) + oval(32.3, 93.3, 1, 1.5, ink, 0) +
      // twelve rays, uneven, and the face
      path(repeat(12, i => { const L = [44, 32, 39, 32, 40, 32, 38, 32, 40, 32, 39, 32][i], b = i * 30; return (i ? 'L' : 'M') + at(b - 14.5, 18) + 'L' + at(b - 10, 18 + (L - 18) * .42) + 'L' + at(b + (i % 2 ? 4 : 0), L) + 'L' + at(b + 10, 18 + (L - 18) * .42) + 'L' + at(b + 14.5, 18); }) + 'Z', '#ff6a00', 2.6) +
      face(repeat(12, i => { const L = [42, 30, 37, 30, 38, 30, 36, 30, 38, 30, 37, 30][i], b = i * 30; return 'M' + at(b - 13, 18) + 'L' + at(b - 8.5, 18 + (L - 18) * .42) + 'L' + at(b + (i % 2 ? 4 : 0), L) + 'L' + at(b + 1, 18) + 'Z'; }), '#ffd83a') +
      oval(50, 28, 20, 20, '#ffcf24', 2.6) + face('M50 47A19 19 0 0 0 67 19Q67 38 45 46Z', '#ff8a10') + oval(43, 20, 8, 5, '#fff7b4', 0) +
      oval(42.5, 27.5, 5, 3.8, '#fffdf0', 1.4) + oval(58.5, 27.5, 5, 3.8, '#fffdf0', 1.4) + oval(44, 28, 2, 2.6, ink, 0) + oval(60, 28, 2, 2.6, ink, 0) +
      line('M35.5 20 47.5 26', '#7a1400', 4.4) + line('M53.5 26 66 18', '#7a1400', 4.4) + path('M50 27 46.5 35Q50 38 54 35Z', '#ff9a14', 1.4) + line('M41 40Q51 44.5 61 36.5', '#7a1400', 3)) +
      star(20, 27, .85) + star(80, 77, .65);
  },
  build,
};
