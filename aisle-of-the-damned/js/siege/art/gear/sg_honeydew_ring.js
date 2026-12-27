// Aphid Prime's own ring: a rose stem bent round, thorns and all, holding in its leaves the largest drop of honeydew ever kept back.
// A ladybird has found it. She will not let go: she walks round and round it, and slides right about at a blow.
// The ring is made standing up (hole along Z, stone up +Y, its middle at the origin) and then put on the back of the fist by SEAT.
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FIST = [0, -.055], DOWN = 20 * D, OUT = .064;      // the haft's line; the stone points this far below the back of the hand; the ring's middle stands this far from the haft
const mirror2 = oval => [1, -1].map(s => oval(s * 5.8, -3, 2.6, 2.8, '#1a0a1e', 0) + oval(s * 4.8, 5.4, 2.4, 2.500, '#1a0a1e', 0)).join('');      // her spots, on the icon
const GLOVES = /^sg_(flash_mitts|dark_gloves|granny_gloves)#/, DROP = [0, .046, 0], R = .034;

function bench(k) {
  const T = k.THREE, n = new T.Vector3(Math.cos(DOWN), -Math.sin(DOWN), 0);
  const seat = new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), n, new T.Vector3(Math.sin(DOWN), Math.cos(DOWN), 0)).setPosition(n.x * OUT, FIST[1] + n.y * OUT, 0);
  // k.add for the standing ring: placed and painted there, then seated on the fist
  const put = (geo, { color, at = [0, 0, 0], rot = [0, 0, 0], scale = 1, flat, ...rest }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (flat) g.deleteAttribute('normal'); if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(v => v * D))), new T.Vector3(...[scale].flat(), ...(Array.isArray(scale) ? [] : [scale, scale]))));
    const P = g.attributes.position, N = g.attributes.normal, C = []; for (let i = 0; i < P.count; i++) C.push(new T.Color(typeof color === 'function' ? color(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : color));
    let i = 0; k.add(g.applyMatrix4(seat), { ...rest, color: () => C[i++] });
  };
  // rings of points sewn into a skin, always facing out; loop: the last ring joins the first
  const skin = (rows, { loop = false, cap = false } = {}) => {
    const m = rows[0].length, P = rows.flat(), ix = [], R = rows.length;
    for (let j = 0; j < (loop ? R : R - 1); j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = (j + 1) % R * m + i, d = (j + 1) % R * m + (i + 1) % m; ix.push(a, b, c, b, d, c); }
    if (cap) { const top = rows[R - 1], q = P.length; P.push([0, 1, 2].map(v => top.reduce((s, p) => s + p[v] / m, 0))); for (let i = 0; i < m; i++) ix.push((R - 1) * m + i, (R - 1) * m + (i + 1) % m, q); }
    const O = P.reduce((s, p) => s.map((v, i) => v + p[i] / P.length), [0, 0, 0]); let vol = 0;
    for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [0, 1, 2].map(v => P[ix[i + v]].map((q, w) => q - O[w])); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    if (vol < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  return { put, skin, seat };
}
// on a hand it lies as it was seated, further out if there is a big glove under it; by itself (shop window, bag) the ring stands up
// and leans back to show its stone
function pose(k, seat, pivot, lean = 38, turn = -16) {
  const node = pivot.parent; if (!node) return; const T = k.THREE, hand = node.parent?.parent, worn = /^hand_/.test(hand?.name || ''); if (node.userData.worn === worn) return; node.userData.worn = worn;
  if (!worn) { node.quaternion.setFromEuler(new T.Euler(lean * D, turn * D, 0)).multiply(new T.Quaternion().setFromRotationMatrix(seat).invert()); return; }
  const glove = hand.children.some(h => h.children.some(n => GLOVES.test(n.name))); node.quaternion.identity(); node.position.set(0, 1, 0).transformDirection(seat).multiplyScalar(!glove ? 0 : hand.children.some(h => h.children.some(n => /^sg_dark_gloves/.test(n.name))) ? .028 : .015);
}

// on the drop: turn a point standing on its top (y up) to `down` degrees from the top, `round` degrees about it
const onDrop = (k, down, round) => new k.THREE.Matrix4().makeTranslation(...DROP).multiply(new k.THREE.Matrix4().makeRotationY(round * D)).multiply(new k.THREE.Matrix4().makeRotationZ(-down * D)).multiply(new k.THREE.Matrix4().makeTranslation(0, R, 0));

function build(k) {
  const { put, skin, seat } = bench(k), { mix } = k, LEAF = { surface: 'wax' }, HONEY = { glow: .5 }, HERE = { part: 'motion' };

  // ---- the band: a stem with a knuckle at every joint, and a tendril wound round it
  const N = 16, ring = (a, r, z = 0) => [Math.sin(a) * (.0345 + r), -Math.cos(a) * (.0305 + r), z], around = (a, r, t, n, turn = 0) => Array.from({ length: n }, (_, i) => { const q = i / n * 2 * Math.PI + turn; return ring(a, r + Math.cos(q) * t, Math.sin(q) * t * 1.15); });
  put(skin(Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI, up = (1 - Math.cos(a)) / 2; return around(a, 0, .0062 + .0036 * up + (i % 5 === 3 ? .0022 : 0), 5); }), { loop: true }),
    { ...LEAF, color: (x, y, z) => { const r = Math.hypot(x / .0345, y / .0305); return mix(mix('#0c6a3c', '#3fc044', wave(.9, 1.1, r)), '#d6ff62', .85 * wave(1.1, 1.26, r)); } });
  const M = 22; put(skin(Array.from({ length: M }, (_, i) => { const a = i / M * 2 * Math.PI, w = a * 4 + Math.PI, t = .0088 + .0036 * (1 - Math.cos(a)) / 2, c = ring(a, Math.cos(w) * t), z = Math.sin(w) * t * 1.15; return [0, 1, 2].map(j => { const q = j / 3 * 2 * Math.PI, p = ring(a, Math.cos(w) * t + Math.cos(q) * .0028); return [p[0], p[1], z + Math.sin(q) * .0028]; }); }), { loop: true }),
    { ...LEAF, color: (x, y) => mix('#a6e62e', '#f2ff9a', wave(-.03, .03, y)) });
  for (const [a, z, s] of [[62, .004, 1], [-48, -.004, 1.1], [104, .005, .85]]) { const at = ring(a * D, .005, z); put(k.turn([[.0068, 0], [.003, .007], [0, .0165]], 4), { ...LEAF, at, rot: [z * -2500, 0, a - 180 + 14], scale: s, color: (x, y) => mix('#c8184e', '#ffb4b4', wave(.004, .016, Math.hypot(x - at[0], y - at[1]))) }); }

  // ---- the leaves that hold it, tips turned out
  const leaf = (q, s, path, w, tip) => {
    const c = Math.cos(q * D), n = Math.sin(q * D), at = (r, y, side) => [c * r - n * side, y, (n * r + c * side) * .88];
    put(skin(path.map(([r, y], i) => [at(r * s, y, -w[i]), at(r * s + .005 * (w[i] > .004), y - .003 * (w[i] > .004), 0), at(r * s, y, w[i]), at(r * s - .0014, y + .001, 0)])),
      { ...LEAF, flat: 1, color: (x, y, z) => { const r = Math.hypot(x, z / .88), e = Math.abs(-n * x + c * z / .88) / .02; return mix(mix('#0f8c30', tip, wave(.018, .06, y)), '#d4ff3e', Math.max(.7 * wave(.3, .75, e), wave(.044, .051, r) * .8)); } });
  };
  for (const [q, s] of [[90, .98], [18, 1.04], [162, 1.04], [-54, .98], [-126, .98]]) leaf(q, s, [[.006, .014], [.03, .021], [.0405, .041], [.0395, .056], [.05, .074]], [.006, .0175, .0185, .0125, .0006], '#62e026');

  // ---- the drop: dark where it is deep, alight where the sun comes through, a window in its shoulder
  const honey = (x, y, z, nx, ny, nz) => mix(mix(mix('#c24600', '#ff9a00', wave(.014, .034, y)), '#ffc21a', wave(.034, .062, y)), '#fff46a', .9 * wave(.35, .95, .1 * nx - .2 * ny + .95 * nz) + .5 * wave(.4, .95, .8 * nx + .5 * ny)).lerp(new k.THREE.Color('#ff8a00'), .55 * wave(.45, .95, .7 * ny - .65 * nz));
  put(k.turn([[0, .012], [.02, .017], [.0305, .029], [R, .044], [.0322, .058], [.0245, .07], [.0115, .0785], [0, .0845]], 12), { ...HONEY, color: honey });
  const pane = (down, round, w, h) => { const g = new k.THREE.PlaneGeometry(w, h, 2, 2).rotateX(-90 * D), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, .0012 - (P.getX(i) ** 2 + P.getZ(i) ** 2) / (2 * R)); g.deleteAttribute('normal'); put(g.applyMatrix4(onDrop(k, down, round)), { ...HONEY, color: '#fffdf0' }); };
  pane(44, 118, .013, .021); pane(68, 98, .006, .009);
  // one that got away, running down the stem
  { const at = ring(-74 * D, .008, .006); put(k.turn([[0, -.0095], [.0068, -.0055], [.0062, .001], [0, .013]], 7), { ...HONEY, at, color: (x, y) => mix('#ff8c00', '#ffe04a', wave(-.012, .012, y - at[1])) }); }

  // ---- the ladybird, made standing on the origin, walking towards -Z
  const on = onDrop(k, 44, -20), bug = (g, o) => { const C = o.color, back = on.clone().invert(), v = new k.THREE.Vector3(); put(g.applyMatrix4(on), { ...HERE, ...o, color: typeof C === 'function' ? (x, y, z) => { v.set(x, y, z).applyMatrix4(back); return C(v.x, v.y, v.z); } : C }); };
  const S = [.0135, .0135, .0155], shell = (down, round, up = 0) => { const a = down * D, b = round * D; return [Math.sin(a) * Math.sin(b) * (S[0] + up), .0005 + Math.cos(a) * (S[1] + up), .001 + Math.sin(a) * Math.cos(b) * (S[2] + up)]; };
  bug(skin([[90, 1.0], [62], [32]].map(([d]) => Array.from({ length: 10 }, (_, i) => shell(d, i * 36 + 18))), { cap: true }), { color: (x, y, z) => mix('#a80626', '#ff3a34', wave(.001, .011, y)) });
  const spot = (down, round, r) => { const c = shell(down, round, .0006), n = 5; bug(skin([Array.from({ length: n }, (_, i) => { const q = i / n * 2 * Math.PI; return shell(down + Math.cos(q) * r, round + Math.sin(q) * r / Math.sin(Math.max(20, down) * D), .0004); })], { cap: true }), { color: '#1a0a1e' }); };
  for (const s of [1, -1]) { spot(46, s * 118, 15); spot(58, s * 52, 14); }
  bug(skin([[90, 0], [60, 0], [28, 0], [6, 0], [28, 180], [60, 180], [88, 180]].map(([d, r]) => { const c = shell(d, r, .0007); return [[-.0009, c[1], c[2]], [.0009, c[1], c[2]], [0, c[1] - .003, c[2]]]; })), { color: '#1a0a1e' });
  bug(new k.THREE.SphereGeometry(.0085, 7, 4).translate(0, .0045, -.0145), { color: (x, y) => mix('#120818', '#4a3560', wave(.006, .013, y)) });
  for (const s of [1, -1]) bug(k.gem(.0038).translate(s * .0055, .0075, -.0195), { color: '#fffaf0' });

  const home = new k.THREE.Vector3(...DROP).applyMatrix4(seat), n = new k.THREE.Vector3(0, 1, 0).transformDirection(seat);
  return { pivot: home.toArray(), animate({ t, power, pivot }) {
    pose(k, seat, pivot);
    const lap = t * .32 + .22 * Math.sin(t * 1.9);      // stops to drink, then goes on
    pivot.quaternion.setFromAxisAngle(n, lap + .03 * Math.sin(t * 11) + power * 2.6);
  } };
}

export default {
  id: 'sg_honeydew_ring', name: "Ring of Honeydew", base: 'ring', slot: 'ring', cls: 'shoplifter',
  note: 'The ladybird was here first. She has the paperwork.',
  sky: 'orchid',
  icon: ({ path, face, line, oval, star, mirror, group }) =>
    // the stem bent round, its thorns, its tendril
    group('translate(0 1)', path('M22 72L10 72L24 82Z M78 72L90 72L76 82Z M37 90L33 98L45 93Z M63 90L67 98L55 93Z', '#ff5a80', 2.4) +
    path('M20 67A30 26 0 1 0 80 67A30 26 0 1 0 20 67Z M31.500 66A18.500 16.500 0 1 1 68.500 66A18.500 16.500 0 1 1 31.500 66Z', '#35b83e', 3) + face('M23 72Q30 91 50 91.500Q70 91 77 72Q69 86 50 86.500Q31 86 23 72Z', '#0c7038') +
    line('M22 66Q35 70 28 79Q40 77 42 91Q52 82 59 91Q62 78 73 79Q66 70 78 66', '#140c1f', 5) + line('M22 66Q35 70 28 79Q40 77 42 91Q52 82 59 91Q62 78 73 79Q66 70 78 66', '#dcff5a', 2.6)) +
    group('translate(9.500 5) scale(.81)',
    // the leaves behind, the drop, the leaves before it
    mirror(path('M38 58Q12 52 5 18Q29 20 40 44Z', '#1f9c46', 3) + face('M34 50Q15 42 9 22Q21 32 36 44Z', '#7ce04a')) +
    path('M50 0Q56 14 69 23Q82 33 81 46Q78 69 50 69Q22 69 19 46Q18 33 31 23Q44 14 50 0Z', '#ffa50e', 3.4) + face('M21 50Q27 60 50 60Q73 60 79 48Q77 67 50 67.500Q24 67 21 50Z', '#e05e00') + face('M57 57Q75 53 75 35Q80 47 74 56Q68 65 52 65Q50 59 57 57Z', '#ffee4a') + face('M50 6Q53 14 60 20Q48 25 41 20Q48 14 50 6Z', '#ffdc3a') +
    face('M26 44Q25 31 37 25Q44 24 41 31Q33 35 33 45Q30 50 26 44Z', '#fffbe0') +
    mirror(path('M49 73Q17 73 7 47Q29 46 45 59Z', '#48c83e', 3.2) + face('M40 65Q20 60 12 50Q29 51 43 61Z', '#c8f84a')) + path('M50 77Q36 68 43 54L50 43L57 54Q64 68 50 77Z', '#48c83e', 3.2) + face('M50 72Q42 66 46 56L50 49Z', '#c8f84a') +
    // the ladybird
    group('translate(65 28) rotate(40) scale(1.25)', path('M-6 -11Q-6 -19 0 -19Q6 -19 6 -11Z', '#1a0a1e', 2) + oval(-3.8, -14.500, 1.7, 2, '#fff', 0) + oval(3.8, -14.500, 1.7, 2, '#fff', 0) + oval(0, 0, 12, 12.500, '#f0202e', 2.6) + face('M-9 -5Q-6 -10 -1.500 -10.500V-7Q-6 -6 -9 -5Z', '#ff9a8a') + line('M0 -12V12', '#1a0a1e', 2.2) + mirror2(oval))) +
    star(14, 60, .5) + star(88, 58, .5),
  wear: [{ on: 'hand_L', single: true, build }],
};
