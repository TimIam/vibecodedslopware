// The slip that came with Goods Inward, a mimic in a crate. The clip of the board is its brass jaw, and it has not let go of the paper:
// signed once, signed again larger, signed a third time by somebody losing patience. It feeds the slip in, a bite at a time.
// The corner went first, board and all. The pen is on a chain so that nobody eats it.
const D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TILT = -18 * D, YAW = 20 * D;            // it hangs on the slope of the hip and looks a little up and out
const SIZE = .93, INK = '#4a1ad0';

function build(k) {
  const T = k.THREE, { mix } = k, M = new T.Matrix4().makeRotationY(YAW).multiply(new T.Matrix4().makeRotationX(TILT)).multiply(new T.Matrix4().makeScale(SIZE, SIZE, SIZE)), back = M.clone().invert(), v = new T.Vector3(), n = new T.Vector3();
  // everything is modelled flat, facing +Z, and leant over here; colours are asked in the flat
  const put = (geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, ...o }) => {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale], g = geo.clone().applyMatrix4(M.clone().multiply(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(a => a * D))), new T.Vector3(...s))));
    k.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, a, b, c) => { v.set(x, y, z).applyMatrix4(back); n.set(a, b, c).transformDirection(back); return color(v.x, v.y, v.z, n.x, n.y, n.z); } : color });
  };
  const skin = tri => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tri.flat(), 3)); g.computeVertexNormals(); return g; };
  // three round bites between four points, seen from the corner that is gone
  const bites = C => C.slice(1).flatMap((b, i) => { const a = C[i], n = [b[1] - a[1], a[0] - b[0]].map(q => -q); return [0, 1, 2].map(j => { const u = j / 3, h = Math.sin(u * Math.PI) * .42; return [a[0] + (b[0] - a[0]) * u + n[0] * h, a[1] + (b[1] - a[1]) * u + n[1] * h]; }); });
  const brass = (x, y, z, a, b, c) => mix('#8a3a10', '#ffdc6a', .42 + .5 * b + .3 * c);

  // ---- the board, a corner bitten off it
  put(k.plate([[-.056, .062], [.056, .062], [.061, .056], [.061, -.078], [.055, -.085], [.0, -.085], ...bites([[-.061, -.026], [-.044, -.047], [-.024, -.067], [0, -.085]]).slice(1).reverse(), [-.061, -.026], [-.061, .056]], .016, .003), { surface: 'timber', at: [0, 0, -.008], color: (x, y, z, a, b, c) => mix('#6a2a10', '#e08a34', .5 * clamp(c) + .35 * clamp(b) + .3).lerp(new T.Color('#ffe0a8'), .85 * wave(-.064, -.084, x + y) * wave(-.002, -.008, z + (c > .5 ? -.02 : 0))) });
  put(k.plate([[.034, -.09], [.066, -.09], [.066, -.058], [.057, -.056], [.032, -.081]], .024, .004), { surface: 'gold', at: [0, 0, -.008], color: brass });

  // ---- the jaw: a brass clip that bites, two eyes riveted on for handles
  put(k.plate([[-.05, .044], [.05, .044], [.054, .06], [.04, .083], [.018, .09], [-.018, .09], [-.04, .083], [-.054, .06]], .034, .009), { surface: 'gold', at: [0, 0, .012], color: brass });
  const teeth = []; for (let i = 0; i < 6; i++) { const x = -.0375 + i * .015, w = .0082, l = i === 1 || i === 4 ? .029 : .02, y = .05, z = .031, tip = [x, y - l, z - .001]; teeth.push([x - w, y, z - .006], tip, [x, y, z + .007], [x, y, z + .007], tip, [x + w, y, z - .006]); }
  put(skin(teeth), { color: (x, y) => mix('#fffbe8', '#f0b070', wave(.032, .052, y)) });
  for (const s of [1, -1]) {
    put(k.ball(.0185, 7, 5), { at: [s * .026, .09, .02], color: '#fffaf0' });
    put(k.ball(.0105, 6, 4), { at: [s * .026 + .002, .087, .0335], scale: [1, 1.15, .75], color: (x, y, z) => mix('#3a14b0', '#12063c', wave(.034, .041, z)) });
    put(k.turn([[.0215, -.003], [.02, .009], [.011, .0185], [0, .022]], 7), { surface: 'gold', at: [s * .026, .092, .019], rot: [-14, 0, s * -16], color: brass });
  }
  // ---- the strap over the belt
  const S = [[.06, -.012], [.122, -.012], [.134, -.03], [.12, -.065]], bar = []; for (let i = 0; i < 3; i++) for (const [q, f] of [[.004, 0], [-.004, 1]]) { const [a, b] = [S[i], S[i + 1]], A = [-.02, a[0] + q * (i > 1 ? 1 : 0), a[1] + q], B = [.02, A[1], A[2]], C = [-.02, b[0] + q * (i > 0 ? 1 : 0), b[1] + q], E = [.02, C[1], C[2]]; bar.push(...(f ? [A, C, B, B, C, E] : [A, B, C, B, E, C])); }
  put(skin(bar), { surface: 'gold', color: brass });

  // ---- the pen on its chain, off the outer corner
  const px = .073;
  put(k.tube([[.044, .06, .014], [.066, .062, .012], [.077, .045, .008], [px, .016, .005]], .0036, 5, 4), { surface: 'gold', color: brass });
  for (const p of [[.058, .0635, .013], [.075, .052, .01], [.0755, .032, .007]]) put(k.gem(.0078), { surface: 'gold', at: p, color: brass });
  put(k.turn([[0, -.105], [.0045, -.096], [.0115, -.077], [.0085, -.066]], 6), { surface: 'gold', at: [px, 0, .005], color: (x, y, z, a, b, c) => y < -.093 ? INK : brass(x, y, z, a, b, c) });
  put(k.turn([[.0105, -.067], [.012, -.045], [.0115, .0], [.007, .015], [0, .019]], 6), { at: [px, 0, .005], color: (x, y, z, a, b, c) => mix('#02584a', '#2ee0a0', .3 + .45 * c + .3 * b) });

  // ---- the slip: down the board, off it, and rolled up at the foot; its left edge is where it has been bitten
  const ROLL = [.013, -.066], bit = bites([[-.047, -.004], [-.03, -.026], [-.012, -.046], [.006, -.064]]), lie = y => .007 + .012 * wave(-.01, -.066, y);
  const rows = [[-.047, .052], [-.047, .024], ...bit.slice(0, 8), [.008, -.066]].map(([x, y]) => [x, y, lie(y)]), z0 = lie(ROLL[1]) + ROLL[0];
  for (let i = 1; i <= 8; i++) { const a = i / 8 * 300 * D, r = ROLL[0] * (1 - i * .03); rows.push([.008 + i * .0012, ROLL[1] - Math.sin(a) * r, z0 - Math.cos(a) * r]); }
  const sheet = off => {
    const p = rows.flatMap(([x, y, z], i) => { const a = Math.max(0, i - 10) / 8 * 300 * D, q = [Math.sin(a) * off, Math.cos(a) * off]; return [0, .5, 1].flatMap(u => [x + (.047 - x) * u, y + q[0], z + q[1]]); }), ix = [];
    for (let i = 0; i + 1 < rows.length; i++) for (const j of [0, 1]) { const a = i * 3 + j, q = off < 0 ? [a, a + 1, a + 3, a + 1, a + 4, a + 3] : [a, a + 3, a + 1, a + 1, a + 3, a + 4]; ix.push(...q); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const P = { part: 'motion', surface: 'paper' }, edge = y => { let i = 0; while (i < 11 && rows[i][1] > y) i++; return rows[i][0]; };
  put(sheet(0), { ...P, color: (x, y, z) => mix('#fffaf0', '#ffe2ac', wave(-.045, -.075, y)).lerp(new T.Color('#c8803c'), y < .0 && z < z0 - .004 ? .75 * wave(.008, .0, x - edge(y)) : 0) });
  put(sheet(-.0014), { ...P, color: (x, y, z) => mix('#c08a4c', '#f6cf90', wave(z0, z0 + .012, z)) });
  // what is written on it
  const zAt = y => lie(y) + .0016;
  const pen = (pts, w, color) => { const t = []; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w], c = [[a[0] + q[0], a[1] + q[1]], [a[0] - q[0], a[1] - q[1]], [b[0] + q[0], b[1] + q[1]], [b[0] - q[0], b[1] - q[1]]].map(([x, y]) => [x, y, zAt(y)]); t.push(c[0], c[1], c[2], c[2], c[1], c[3]); } put(skin(t), { ...P, color }); };
  pen([[-.04, .0185], [.04, .0185]], .0045, '#f0203a');
  pen([[-.038, .003], [-.033, .011], [-.029, .001], [-.022, .009], [-.018, .003], [-.004, .006]], .0021, INK);
  pen([[-.03, -.013], [-.024, .0], [-.017, -.014], [-.008, -.002], [-.004, -.012], [.022, -.006]], .0027, INK);
  pen([[-.002, -.043], [.008, -.014], [.014, -.04], [.024, -.018], [.028, -.038], [.041, -.012]], .0038, INK); pen([[.004, -.053], [.043, -.044]], .003, INK);

  const hinge = [0, .06, .008], pivot = new T.Vector3(...hinge).applyMatrix4(M), up = new T.Vector3(0, 1, 0).transformDirection(M), across = new T.Vector3(1, 0, 0).transformDirection(M);
  return { pivot: pivot.toArray(), animate({ t, walk, hit, power, pivot }) {
    // three bites in, each with a tug, then it slides back out; a step or a blow lifts it off the board
    const u = (t * .45) % 1, fed = [.0, .12, .24].reduce((a, s) => a + wave(s, s + .05, u), 0) / 3 * wave(.95, .6, u), tug = u < .36 ? Math.sin(u / .12 * Math.PI) ** 2 : 0;
    pivot.position.addScaledVector(up, fed * .014);
    pivot.quaternion.setFromAxisAngle(across, -(.03 + tug * .07 + walk * .1 * (1 + Math.sin(t * 11)) + power * .5 + hit * .12 * Math.sin(t * 34)));
  } };
}

export default {
  id: 'sg_signed_slip', name: "Signed-For Slip", base: 'trinket', slot: 'trinket', cls: 'stocker',
  note: 'Received in good order. Most of it.',
  sky: 'sun',
  icon(K) {
    const { path, face, line, oval, star, repeat, group } = K, INKY = '#5a2cf0';
    const eye = x => oval(x, 17, 12, 12, '#fffaf0', 2.8) + oval(x + 1.5, 20, 6.2, 7, '#2a0f7a', 0) + oval(x - 1, 17, 2, 2, '#ffffff', 0) + path('M' + (x - 13.500) + ' 15Q' + (x - 11) + ' 2 ' + x + ' 2Q' + (x + 11) + ' 2 ' + (x + 13.500) + ' 15Q' + x + ' 9 ' + (x - 13.500) + ' 15Z', 'gold', 2.6);
    return group('translate(5 7.500) scale(.875) rotate(-5 50 50)',
      // the board and the bite out of it
      path('M15 35H79V95H49Q50 85 41 85Q39 75 29 76Q28 65 15 66Z', '#c8641c', 3) + face('M18 38H25V73Q23 64 18 63Z', '#f0a04a') + face('M72 38H77.500V93H72Z', '#8a3c10') + path('M79 81V95H63Z', 'gold', 2.4) +
      // the slip
      path('M22 36H72V84H55Q57 75 47.500 74Q46 64 36.500 65Q35 55 22 56Z', '#fffaf0', 2.4) + face('M27 48H69V53.500H27Z', '#f0203a') + face('M66 54H71V82H66Z', '#ecc88e') +
      line('M27.500 60 30.500 56.500 33 60.500 37 57 40 59.500', INKY, 2.4) + line('M39.500 68 43 60 46.500 68 51 58.500', INKY, 3) + line('M50 78 54.500 63 58.500 77 63 64 66 75 71 61', INKY, 4.2) +
      path('M53 81H74Q79 81 79 86Q79 91 74 91H53Q48.500 91 48.500 86Q48.500 81 53 81Z', '#ffe2ac', 2.6) + line('M53 84.500H73', '#ffffff', 2) +
      // the teeth and the jaw
      repeat(6, i => path('M' + (19.5 + i * 9.2) + ' 36 ' + (24.100 + i * 9.2) + ' ' + (i % 3 === 1 ? 51 : 47) + ' ' + (28.700 + i * 9.2) + ' 36Z', '#fff2d0', 2)) +
      path('M13 37Q12 24 24 19H70Q82 24 81 37Q47 42 13 37Z', 'gold', 3) + line('M18 32Q19 25 27 23', '#fffbd0', 2.6) + eye(33) + eye(62) +
      // the pen on its chain
      line('M79 34Q90 33 89 46', '#140c1f', 6.5) + line('M79 34Q90 33 89 46', '#ffc83a', 3) + path('M83 50Q83 45 88.500 45Q94 45 94 50L95.500 76H82Z', '#12b482', 2.8) + line('M86.500 51 86 72', '#a4f7cc', 2.4) + path('M82 75H95.500L89 95Z', 'gold', 2.4) + face('M86 86H92L89 94Z', INKY)) + star(12, 84, .8) + star(91, 14, .6);
  },
  wear: [{ on: 'hips', at: [.13, -.045, .215], build }],
};
