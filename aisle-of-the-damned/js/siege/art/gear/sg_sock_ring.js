// The Other Sock, as a Ring: the pair of the sock on Something From the Gap (sg_gap_dagger). It has been behind the shelves too long: it
// has found a button and a coin to see with, and it goes round the finger because it is swallowing its own toe. Inside it is the Gap.
// The ring is made standing up (hole along Z, head up +Y, the mouth towards +X, its middle at the origin) and then put on the back of
// the fist by SEAT, at the same place as the other siege rings.
const D = Math.PI / 180, TAU = Math.PI * 2, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const FIST = [0, -.055], DOWN = 20 * D, OUT = .064;      // the haft's line; the head points this far below the back of the hand; the ring's middle stands this far from the haft
const GLOVES = { sg_flash_mitts: .015, sg_granny_gloves: .015, sg_dark_gloves: .028 }, HEAD = [-.014, .038, 0], RED = '#ff3d3a', CREAM = '#fff6dc', BLUE = '#0fa8d0', PLUM = '#3a0830';

// The sock from its lips, back over the head, down round the finger and up into its own mouth: [x, y, half width, half thickness, lean of the cut in degrees]
const SOCK = [[.024, .043, .034, .0255, 12], [.014, .0425, .0335, .0245, 8], [0, .042, .0345, .0245, 3], [-.021, .04, .033, .0235, 0], [-.039, .032, .027, .0185, 0], [-.051, .017, .0195, .0135, 0], [-.053, .001, .0165, .0105, 0], [-.042, -.016, .0155, .0085, 0], [-.02, -.025, .015, .0076, 0],
  [.004, -.025, .015, .0076, 0], [.027, -.0165, .0155, .009, 0], [.041, .001, .0165, .0112, 0], [.0457, .018, .0172, .013, 0], [.041, .0325, .0172, .0134, 0], [.029, .04, .0145, .012, 0], [.012, .042, .006, .005, 0]];

function build(k) {
  const T = k.THREE, { mix } = k, n = new T.Vector3(Math.cos(DOWN), -Math.sin(DOWN), 0);
  const seat = new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), n, new T.Vector3(Math.sin(DOWN), Math.cos(DOWN), 0)).setPosition(n.x * OUT, FIST[1] + n.y * OUT, 0);
  const col = c => (c.isColor ? c : new T.Color(c));
  // triangles with a colour for each corner, made on the standing ring
  const sew = (P, C, ix, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); g.applyMatrix4(seat); let i = 0; k.add(g, { ...o, color: () => col(C[ix[i++]]) }); };
  // a kit shape set on the standing ring by a matrix and painted in its own space
  const put = (g, m, color, o) => { g = g.index ? g.toNonIndexed() : g.clone(); const P = g.attributes.position, N = g.attributes.normal, C = []; for (let i = 0; i < P.count; i++) C.push(col(typeof color === 'function' ? color(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : color)); let i = 0; k.add(g.applyMatrix4(m).applyMatrix4(seat), { ...o, color: () => C[i++] }); };

  // ---- the sock
  const A = 10, cut = (i, wide = 1, thick = 1, on = 0) => {
    const [x, y, w, h, lean] = SOCK[i], a = SOCK[Math.max(0, i - 1)], b = SOCK[Math.min(SOCK.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) + lean * D, up = [Math.sin(t), -Math.cos(t)], go = [(b[0] - a[0]) / l * on, (b[1] - a[1]) / l * on];
    return Array.from({ length: A }, (_, j) => { const q = (j + .5) / A * TAU, s = Math.sin(q) * h * thick; return [x + go[0] + up[0] * s, y + go[1] + up[1] * s, Math.cos(q) * w * wide]; });
  };
  const ribs = r => r.map((p, j) => j % 2 ? p : p.map((v, d) => v + ([SOCK[0][0], SOCK[0][1], 0][d] - v) * .1));
  { // every band of colour has its own corners, so the stripes stay sharp
    const P = [], C = [], ix = [], rows = [ribs(cut(0, 1.1, 1.1, .001)), ribs(cut(0, 1.12, 1.12, .008)), ...SOCK.slice(2).map((_, i) => cut(i + 2))];
    for (let i = 0; i < rows.length - 1; i++) {
      const heel = i === 4, m = heel ? RED : i === 0 ? RED : i > 10 ? RED : i % 2 ? CREAM : BLUE, base = P.length;
      for (const r of [rows[i], rows[i + 1]]) for (const p of r) { P.push(p); const deep = wave(.016, -.03, p[1]) * .4 + (i === 1 && r === rows[1] ? .3 : 0) + (r === rows[14] ? .4 : r === rows[15] ? .9 : 0); C.push(mix(m, PLUM, deep)); }
      for (let j = 0; j < A; j++) { const a = base + j, b = base + (j + 1) % A, c = a + A, d = b + A; ix.push(a, b, c, b, d, c); }
    }
    // smooth over the bands: the normals are taken from the whole tube
    const g = new T.BufferGeometry(), whole = new T.BufferGeometry(), WI = []; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A; WI.push(a, b, a + A, b, b + A, a + A); }
    whole.setAttribute('position', new T.Float32BufferAttribute(rows.flat().flat(), 3)); whole.setIndex(WI); whole.computeVertexNormals(); const WN = whole.attributes.normal, N = [];
    for (let i = 0; i < rows.length - 1; i++) for (const r of [i, i + 1]) for (let j = 0; j < A; j++) N.push(WN.getX(r * A + j), WN.getY(r * A + j), WN.getZ(r * A + j));
    g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(ix); g.applyMatrix4(seat); let i = 0; k.add(g, { surface: 'cloth', color: () => col(C[ix[i++]]) });
  }
  // the lip rolls in, and behind it is the Gap with its stars
  { const P = [...ribs(cut(0, 1.1, 1.1, .001)), ...cut(0, .86, .84, .001), ...cut(1, .8, .8), ...cut(2, .55, .55)], c = ['#ff7a5a', '#ff2bb4', '#4a10b0', '#0a0326'], C = P.map((_, i) => c[Math.floor(i / A)]), ix = []; for (let i = 0; i < 3; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A; ix.push(a, a + A, b, b, a + A, b + A); }
    const e = P.length; P.push([.002, .042, 0]); C.push('#04011c'); for (let j = 0; j < A; j++) ix.push(3 * A + j, e, 3 * A + (j + 1) % A);
    sew(P, C, ix, { glow: .75 }); }
  for (const [x, y, z, r] of [[.031, .0605, .004, .008], [.028, .054, -.015, .0055], [.028, .049, .0215, .0065], [.029, .038, -.023, .0065], [.03, .034, .0225, .005]])
    for (const w of [[.28, 1, .28], [.28, .28, 1]]) put(k.gem(r), new T.Matrix4().makeTranslation(x - .0115, y, z).scale(new T.Vector3(...w)), '#ffffff', { glow: .75 });

  // ---- a button and a coin to see with
  const eye = (z, r, tilt, roll) => new T.Matrix4().makeTranslation(...HEAD).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt * D, 0, roll * D, 'ZXY'))).multiply(new T.Matrix4().makeTranslation(0, r, 0));
  const EYE = { part: 'motion', surface: 'gold' }, big = eye(1, .0322, 38, -7), small = eye(-1, .0318, -40, -9);
  put(k.turn([[.017, -.006], [.0215, .001], [.0205, .0065], [.0155, .007], [.0135, .004], [0, .004]], 12), big, (x, y, z) => { const r = Math.hypot(x, z); return r > .0145 ? mix('#d8103e', '#ff8a8a', wave(-.002, .0065, y)) : mix('#f0244c', '#a00832', wave(.004, .015, r)); }, EYE);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(k.turn([[.0036, 0], [0, .0006]], 5).translate(x * .0054, .0043, z * .0054), big, '#24031c', EYE);
  for (const q of [45, -45]) put(k.box(.0175, .0022, .0034, 0).rotateY(q * D).translate(0, .0055, 0), big, CREAM, EYE);
  put(k.turn([[.0135, -.006], [.0168, .001], [.0155, .006], [.0118, .0062], [.0105, .0038], [0, .0038]], 10), small, (x, y, z) => { const r = Math.hypot(x, z); return r > .0115 ? mix('#e07a10', '#fff0a0', wave(-.002, .006, y)) : mix('#ffd24a', '#d8700c', wave(.002, .011, r)); }, EYE);
  put(k.turn([[.0052, .0036], [.004, .0062], [0, .0068]], 6), small, '#24031c', EYE);

  const home = new T.Vector3(...HEAD).applyMatrix4(seat), side = new T.Vector3(1, 0, 0).transformDirection(seat), wide = new T.Vector3(0, 0, 1).transformDirection(seat), q = new T.Quaternion();
  return { pivot: home.toArray(), animate({ t, power, pivot }) {
    pose(k, seat, seat, pivot, 24, -38);
    // it glances about: forward, back, and up at whoever is wearing it. At a blow its eyes jump
    const at = [0, 0, .15, -.07, -.07, 0, .12, 0], i = Math.floor(t / .9) % 8, f = wave(0, .16, t / .9 % 1), look = (a, b) => a + (b - a) * f;
    pivot.quaternion.setFromAxisAngle(wide, look(at[(i + 7) % 8], at[i]) * (1 - power)).multiply(q.setFromAxisAngle(side, look(at[(i + 4) % 8], at[(i + 5) % 8]) * .5 * (1 - power)));
    pivot.position.addScaledVector(n, .009 * power);
  } };
}
// on a hand it lies as it was seated, further out if there is a big glove under it; by itself (shop window, bag) the ring stands up
// and leans back to show its face. frame: which way it faces; seat: which way is out of the hand (its Y)
function pose(k, seat, frame, pivot, lean, turn) {
  const node = pivot.parent; if (!node) return; const T = k.THREE, hand = node.parent?.parent, worn = /^hand_/.test(hand?.name || ''); if (node.userData.worn === worn) return; node.userData.worn = worn;
  if (!worn) { node.quaternion.setFromEuler(new T.Euler(lean * D, turn * D, 0)).multiply(new T.Quaternion().setFromRotationMatrix(frame).invert()); return; }
  let far = 0; for (const h of hand.children) for (const n of h.children) far = Math.max(far, GLOVES[n.name.split('#')[0]] || 0);      // the eclipse on the dark gloves stands out furthest
  node.quaternion.identity(); node.position.set(0, 1, 0).transformDirection(seat).multiplyScalar(far);
}

export default {
  id: 'sg_sock_ring', name: "The Other Sock, as a Ring", base: 'ring', slot: 'ring', cls: 'shoplifter',
  note: 'It got lonely, and started on itself.',
  sky: 'mint',
  icon: ({ path, face, line, oval, star, group }) => {
    // the same creature as the model: a hoop of stripes, thin below, with its head at the top right and its toe in its mouth
    const ink = '#140c1f', at = (a, r) => [47 + Math.cos(a * D) * r, 57 + Math.sin(a * D) * r * .93].map(v => v.toFixed(1)).join(' '), wide = a => 7 + 3.5 * wave(200, 250, a) + 3 * wave(70, 0, a);
    const band = (a, b, c) => path('M' + at(a, 32 + wide(a)) + 'Q' + at((a + b) / 2, (32 + wide((a + b) / 2)) * 1.02) + ' ' + at(b, 32 + wide(b)) + 'L' + at(b, 32 - wide(b)) + 'Q' + at((a + b) / 2, (32 - wide((a + b) / 2)) * 1.02) + ' ' + at(a, 32 - wide(a)) + 'Z', c, 2.4);
    return group('translate(4.500 7) scale(.9)', [[208, 236, RED], [184, 208, CREAM], [160, 184, BLUE], [136, 160, CREAM], [112, 136, BLUE], [88, 112, CREAM], [62, 88, BLUE]].map(b => band(...b)).join('') +
      // the head
      path('M26 28Q32 12 52 8L60 7 66 45 58 47Q42 49 36 45Z', CREAM, 3) + face('M41 12Q47 9 53 8L59 46Q52 47.500 46 47Z', BLUE) + face('M36 44Q50 48 58 46L57 42Q46 44 33 39Z', '#3a083044') +
      // the mouth and what is in it
      path('M60 6Q88 8 89 27Q89 46 65 48Q57 28 60 6Z', RED, 3) + path('M65 12Q83 14 83.500 27Q83 40 68 42.500Q62 27 65 12Z', '#2a0a78', 2.2, '#ff2bb4') + star(73, 19, .56) + star(79, 28, .4) + star(68.500, 33, .3) +
      // the toe
      path('M62 87Q90 74 88.500 47Q87 28 75 29Q67 31 69 39Q73 41 73 50Q72 66 54 74Z', RED, 3) + line('M80 34Q84 46 80 58', '#ff9a86', 3.4) +
      // a coin and a button
      oval(56, 10, 8, 7, 'gold', 2.6) + oval(56, 10, 3.2, 3, ink, 0) +
      oval(41, 25, 14, 14, '#ff3a5c', 3) + oval(41, 25, 9.4, 9.4, '#b80a38', 0) + line('M31 20Q34 14 40 13.500', '#ffb0b8', 2.6) + line('M36.500 20.500L45.500 29.500 M45.500 20.500L36.500 29.500', '#fff6dc', 3.6));
  },
  wear: [{ on: 'hand_L', single: true, build }],
};
