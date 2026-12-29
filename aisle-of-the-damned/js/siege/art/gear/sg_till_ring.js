// The Ring of the First Till: the till the First Coin went into, small enough to be sworn on. Walnut and gold, a mint window, and a drawer
// that never quite stays shut. A blow rings up a sale: the drawer springs, and a coin of light comes up out of it.
// The ring is made standing up (hole along Z, the till's face up +Y, its top towards +X, its middle at the origin) and then put on the back
// of the fist by SEAT, at the same place as the other siege rings, turned a little so the till stands upright when a weapon is held.
const D = Math.PI / 180, TAU = Math.PI * 2, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const FIST = [0, -.055], DOWN = 20 * D, OUT = .064, TWIST = 8 * D;      // the haft's line; the face points this far below the back of the hand; the ring's middle stands this far from the haft
const GLOVES = { sg_flash_mitts: .015, sg_granny_gloves: .015, sg_dark_gloves: .042 }, DRAWER = [0, -.032, .05];

function build(k) {
  const T = k.THREE, { mix } = k, n = new T.Vector3(Math.cos(DOWN), -Math.sin(DOWN), 0);
  const seat = new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), n, new T.Vector3(Math.sin(DOWN), Math.cos(DOWN), 0)).setPosition(n.x * OUT, FIST[1] + n.y * OUT, 0).multiply(new T.Matrix4().makeRotationY(-TWIST));
  // the till's own frame: x to its right, y up, z out of its face. Colours are asked there
  const till = new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)), face = till.clone().setPosition(-.004, -.0035, 0).scale(new T.Vector3(.9, .9, .9)), I = new T.Matrix4();
  const put = (g, { color, at = [0, 0, 0], rot = [0, 0, 0], frame = face, flat, ...o }) => {
    g = g.index ? g.toNonIndexed() : g.clone(); if (flat) g.deleteAttribute('normal'); if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot.map(v => v * D))).setPosition(...at));
    const P = g.attributes.position, N = g.attributes.normal, C = []; for (let i = 0; i < P.count; i++) C.push(new T.Color(typeof color === 'function' ? color(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : color));
    let i = 0; k.add(g.applyMatrix4(frame).applyMatrix4(seat), { ...o, color: () => C[i++] });
  };
  const METAL = { surface: 'iron' }, LIGHT = { glow: .8 }, MOVE = { ...METAL, part: 'motion' };
  const gold = t => mix(mix('#8c3510', '#f5a21c', wave(0, .55, t)), '#fff0a0', wave(.55, 1, t));
  const lit = (x, y, z, nx, ny, nz) => gold(.52 + ny * .32 + nz * .16 - nx * .06);
  const wood = (x, y, z, nx, ny, nz) => mix(mix('#4a1c10', '#b5622a', .5 + .5 * Math.sin(y * 420 + Math.sin(x * 130) * 1.4)), '#f0a85c', Math.max(0, ny) * .35 + Math.max(0, nz) * .15);
  const wine = t => mix(mix('#3d0618', '#b5123a', wave(0, .55, t)), '#ff7f8c', wave(.55, 1, t));

  // ---- the band: thin under the finger, broad shoulders that run up under the till, wine enamel down the middle
  const N = 15, rows = Array.from({ length: N }, (_, i) => {
    const a = i / N * TAU, up = (1 - Math.cos(a)) / 2, w = .009 + .014 * wave(.2, .9, up), t = .004 + .0035 * wave(.3, 1, up), S = Math.sin(a), C = -Math.cos(a), p = (r, z) => [S * (.035 + r), Math.min(C * (.03 + r), .024), z];      // flat where the till stands on it
    return [p(-t, w * .85), p(-t, -w * .85), p(t, -w), p(t * 1.35, 0), p(t, w)];
  });
  { const P = rows.flat(), ix = [], m = 5; for (let j = 0; j < N; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = (j + 1) % N * m + i, d = (j + 1) % N * m + (i + 1) % m; ix.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix);
    put(g, { ...METAL, frame: I, flat: 1, color: (x, y, z, nx, ny, nz) => { const l = Math.hypot(x, y) || 1, o = (x * nx + y * ny) / l; return o < -.3 ? '#5a2410' : gold(.45 + .3 * ny + .2 * o + .15 * nz); } }); }

  // ---- the till: a wide drawer, the keys stepped back over it, a round head. From the side: [out, up]
  const slim = p => { p.x *= 1 - .17 * wave(-.02, .03, p.y); }, side = (pts, w, bevel, at = 0) => k.bend(k.plate(pts, w, bevel).rotateY(-90 * D).translate(at, 0, 0), slim);
  put(k.box(.077, .03, .04, .002), { ...METAL, at: [0, -.0325, .0405], color: wood });
  put(side([[.021, -.02], [.056, -.02], [.041, .011], [.041, .036], [.021, .036]], .066, 0), { ...METAL, flat: 1, color: (x, y, z, ...m) => mix(wood(x, y, z, ...m), '#3a1020', .35) });
  for (const s of [1, -1]) put(side([[.021, -.019], [.0605, -.019], [.0595, -.012], [.0465, .012], [.0485, .036], [.043, .046], [.021, .046]], .0085, .0022, s * .0365), { ...METAL, color: (x, y, z, nx, ny, nz) => (Math.abs(nx) > .97 ? wood(x, y, z, 0, .3, .4) : lit(x, y, z, nx, ny, nz)) });
  put(k.plate([[-.042, .02], [-.042, .051], [-.034, .0655], [.034, .0655], [.042, .051], [.042, .02]], .0085, .0022).rotateX(90 * D), { ...METAL, at: [0, -.0485, 0], color: lit });      // the foot
  put(k.plate([[-.0415, .02], [-.0415, .05], [-.0335, .0645], [.0335, .0645], [.0415, .05], [.0415, .02]], .007, .002).rotateX(90 * D), { ...METAL, at: [0, -.0185, 0], color: lit });      // the shelf over the drawer
  put(k.box(.062, .0055, .007, 0), { ...METAL, at: [0, .0135, .044], color: lit });      // under the window
  for (const [x, y] of [[-1.5, 0], [-.5, 0], [.5, 0], [1.5, 0], [-1, 1], [0, 1], [1, 1]]) put(k.turn([[.0072, 0], [.0078, .0068], [0, .0078]], 6), { ...METAL, flat: 1, at: [x * .0158, -.0095 + y * .0128, .0505 - y * .0062], rot: [64, 0, 0], color: (px, py, pz, nx, ny, nz) => (x === 1 ? mix('#a00c30', '#ff4a60', nz * .8 + ny * .4) : ny * .44 + nz * .9 > .8 ? '#fff6dc' : mix('#6a3414', '#ffc04a', .5 + ny * .5)) });

  // ---- the window, lit mint, with a price standing in it, and the round crest over it
  { const g = new T.BufferGeometry(), q = [[-.0275, .0145], [.0275, .0145], [.0275, .0365], [-.0275, .0365]]; g.setAttribute('position', new T.Float32BufferAttribute([...q, [0, .0255]].flatMap(p => [...p, .0425]), 3)); g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
    put(g, { ...LIGHT, color: x => (Math.abs(x) < .001 ? '#c8ffe4' : '#02b47e') }); }
  put(k.box(.0165, .0135, .003, 0), { ...METAL, at: [-.0085, .0215, .0445], rot: [0, 0, 4], color: '#fff6dc' });
  const crest = [[-.0375, .035], [.0375, .035], [.0385, .044], [.031, .0475], [.0275, .056], [.0165, .0635], [0, .0665], [-.0165, .0635], [-.0275, .056], [-.031, .0475], [-.0385, .044]];
  put(k.plate(crest, .029, .003), { ...METAL, at: [0, 0, .0365], color: (x, y, z, nx, ny, nz) => (nz > .8 ? wine(.62 - 9 * Math.hypot(x, y - .047)) : lit(x, y, z, nx, ny, nz)) });
  // a rising sun of a shell, as they used to cast them
  for (const a of [-72, -36, 0, 36, 72]) put(k.gem(1).scale(.0042, .0088, .0028), { ...METAL, at: [Math.sin(a * D) * .0125, .0425 + Math.cos(a * D) * .0125, .0512], rot: [0, 0, -a], color: (x, y, z, nx, ny, nz) => gold(.72 + ny * .3) });
  put(k.gem(.0066), { ...LIGHT, at: [0, .0435, .0515], color: (x, y, z, nx, ny) => mix('#0aa878', '#dcfff0', .5 + ny * .5) });

  // ---- the drawer (moves), and the coin of light in it
  put(k.box(.07, .0195, .03, .003), { ...MOVE, at: DRAWER, color: (x, y, z, nx, ny, nz) => (nz > .5 ? wine(.42 + (y - DRAWER[1]) * 14) : ny > .5 ? '#2a0a10' : wood(x, y, z, nx, ny, nz)) });
  put(k.turn([[.0082, 0], [.0062, .0045], [0, .0068]], 7), { ...MOVE, at: [0, DRAWER[1], .064], rot: [90, 0, 0], color: lit });
  for (const s of [1, -1]) put(k.gem(.0052), { ...MOVE, at: [s * .0225, DRAWER[1], .065], color: lit });
  put(k.turn([[0, -.0028], [.0125, -.0028], [.0142, 0], [.0125, .0028], [0, .0028]], 10), { ...LIGHT, part: 'motion', at: DRAWER, rot: [90, 0, 0], color: (x, y) => mix('#fffbe0', '#ffc21a', wave(.004, .014, Math.hypot(x, y - DRAWER[1]))) });

  const full = seat.clone().multiply(face), stand = seat.clone().multiply(till), home = new T.Vector3(...DRAWER).applyMatrix4(full), out = new T.Vector3(0, 0, 1).transformDirection(full), up = new T.Vector3(0, 1, 0).transformDirection(full), c = new T.Vector3();
  return { pivot: home.toArray(), animate({ t, hit, power, pivot }) {
    pose(k, seat, stand, pivot, 12, 44);
    const drawer = pivot.children.find(m => !m.material.userData.glow), coin = pivot.children.find(m => m.material.userData.glow); if (!drawer || !coin) return;
    // it creeps open and is caught at it
    const b = t % 5, creep = wave(2.2, 4, b) * (1 - wave(4.3, 4.4, b)), open = Math.max(.005 * creep, .017 * wave(0, .35, power));
    const place = (m, o, u) => m.position.copy(home).negate().addScaledVector(out, o).addScaledVector(up, u);
    place(drawer, open, 0);
    const s = wave(.15, .55, power) * 1.2, up1 = .012 + .02 * wave(.3, 1, power);      // the coin stands up over the open drawer, rocking
    coin.visible = s > .02; coin.scale.setScalar(Math.max(.01, s)); coin.quaternion.setFromAxisAngle(up, .35 * Math.sin(t * 9));
    c.copy(home).multiplyScalar(-Math.max(.01, s)).applyQuaternion(coin.quaternion); coin.position.copy(c).addScaledVector(out, .021).addScaledVector(up, up1);
  } };
}
// on a hand it lies as it was seated, further out if there is a big glove under it; by itself (shop window, bag) the ring stands up
// and leans back to show the till. frame: which way it faces; seat: which way is out of the hand (its Y)
function pose(k, seat, frame, pivot, lean, turn) {
  const node = pivot.parent; if (!node) return; const T = k.THREE, hand = node.parent?.parent, worn = /^hand_/.test(hand?.name || ''); if (node.userData.worn === worn) return; node.userData.worn = worn;
  if (!worn) { node.quaternion.setFromEuler(new T.Euler(lean * D, turn * D, 0)).multiply(new T.Quaternion().setFromRotationMatrix(frame).invert()); return; }
  let far = 0; for (const h of hand.children) for (const n of h.children) far = Math.max(far, GLOVES[n.name.split('#')[0]] || 0);      // the eclipse on the dark gloves stands out furthest
  node.quaternion.identity(); node.position.set(0, 1, 0).transformDirection(seat).multiplyScalar(far);
}

export default {
  id: 'sg_till_ring', name: "The Ring of the First Till", base: 'ring', slot: 'ring', cls: 'greeter',
  note: 'You are now legally a branch.',
  sky: 'ember',
  icon: ({ path, face, line, oval, star, repeat, group }) =>
    // the band, behind and below
    path('M18 63A32 30 0 1 0 82 63A32 30 0 1 0 18 63Z M31 63A19 18 0 1 1 69 63A19 18 0 1 1 31 63Z', 'gold', 3) + face('M22 70Q28 91 50 91Q72 91 78 70Q70 84 50 84.500Q30 84 22 70Z', '#a04a10') + line('M25 61Q26 50 31 44', '#fff3b0', 2.6) + group('translate(15.500 2) scale(.69)',
    // the head: wine shell with a gold sun in it, on a gold arch
    path('M24 36V26Q26 21 31 20Q34 5 50 5Q66 5 69 20Q74 21 76 26V36Z', 'gold', 3) + path('M31 27Q34 11 50 11Q66 11 69 27Z', '#b5123a', 2) + repeat(5, i => '<g transform="rotate(' + (i * 36 - 72) + ' 50 27)">' + face('M50 13.5L52.600 20 50 25 47.400 20Z', '#ffd75a') + '</g>') + oval(50, 26, 3.4, 3.4, '#4cf0b4', 1.6) +
    // walnut cheeks, the window
    path('M25 32H75L78 48 86 64H14L22 48Z', '#8a4420', 3) + face('M27 34H31L27 50 21 62H17L24 48Z M73 34H69L73 50 79 62H83L76 48Z', '#ffc83c') +
    path('M32 31H68V43H32Z', '#1fe0a0', 2.4) + face('M34 33H66L60 37H34Z', '#c8ffe6') + path('M38 34.500H48V43H38Z', '#fff6dc', 1.800) +
    // keys
    repeat(3, i => oval(37 + i * 13, 49.500, 4.6, 3.8, i === 2 ? '#ff3a52' : '#fff6dc', 2.2)) + repeat(4, i => oval(30.500 + i * 13, 58, 5, 4, '#fff6dc', 2.2)) +
    // the drawer, sprung, with the coin of light over it
    path('M12 63H88V69H12Z', 'brass', 2.6) + path('M15 69H85V84H15Z', '#6a2e16', 2.8) + path('M18 72H82L87 77H13Z', '#2a0a10', 2) + path('M11 77H89V92H11Z', '#d81a44', 3) + line('M14.500 80.500H85.500', '#ff8a9c', 2) + oval(50, 85, 5, 4.6, 'gold', 2.2) + face('M27 81.500L31 85 27 88.500 23 85Z M73 81.500L77 85 73 88.500 69 85Z', '#ffd75a') +
    oval(68, 67, 10.5, 10.5, '#ffd21e', 2.8) + oval(68, 67, 6, 6, '#fffbd0', 0)) + star(84, 24, .8) + star(15, 34, .6),
  wear: [{ on: 'hand_L', single: true, build }],
};
