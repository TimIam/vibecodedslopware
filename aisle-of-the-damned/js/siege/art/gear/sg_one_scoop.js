// One Scoop: a bulk-bin scoop on a mace haft, heaped from the Bulk Bin of Bones. The skull on top is the moving part.
// The jaw is its own mesh (the only shapes on the 'bone' surface with JAW glow) so it can open while the skull hops.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const BASE = 0.322, SEG = 36, JAW = 0.02;                                    // the bowl's underside; columns round it
const SKULL = [0, 0.588, 0.052], TIP = -22, BIG = 1.16, HINGE = [0, -0.045, 0.0];       // where the skull sits, how far it looks up, its size

function build(k) {
  const T = k.THREE, mix = k.mix, D = Math.PI / 180;
  const skin = (nu, nv, f, flip) => {      // a smooth sheet from f(u 0..nu, v 0..nv) -> [x, y, z]
    const p = [], ix = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) p.push(...f(i, j));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const e = nu * (nv + 1) + j, v = [0, 1, 2].map(c => n.array[j * 3 + c] + n.array[e * 3 + c]), l = Math.hypot(...v) || 1; n.setXYZ(j, v[0] / l, v[1] / l, v[2] / l); n.setXYZ(e, v[0] / l, v[1] / l, v[2] / l); }      // no seam
    return g;
  };

  // ---- the scoop: a squared trough, low at the front, a flat broad tongue behind, the lip beaten into blunt teeth
  const LV = [0, .1, .26, .55, .9, 1], LIN = [0, .2, .6, .92, 1], TAU = Math.PI * 2;
  const rise = a => .088 + .30 * wave(.1, .8, (1 - Math.cos(a)) / 2), lip = i => rise(i / SEG * TAU);
  const wall = (i, h, out) => {
    const a = i / SEG * TAU, sn = Math.sin(a), cs = Math.cos(a), r = h < .12 ? Math.sqrt(Math.max(0, 1 - (1 - h / .12) ** 2)) : 1 + .42 * (h - .12);
    const sq = 1 + ((Math.abs(sn) ** 3 + Math.abs(cs) ** 3) ** (-1 / 3) - 1) * wave(0, .12, h) * (cs < 0 ? 1 : .7), o = out * Math.min(1, r * 1.4);
    return [sn * (.151 * r * sq + o), BASE + h - (r < .5 ? out * (1 - r * 2) : 0), cs * (.136 * r * sq + o)];
  };
  const tooth = i => (i - SEG / 2) % 3 === 0 ? 0 : .024 + .012 * (1 - Math.cos(i / SEG * TAU)) / 2;
  const at = (L, i, j) => L[j] * lip(i) + (j === L.length - 1 ? tooth(i) : 0);
  const steel = (x, y, z, inner) => {
    const a = Math.atan2(x, z), top = BASE + rise(a), u = (y - BASE) / (top - BASE), edge = wave(top - .012, top + .014, y), brushed = .5 + .5 * Math.sin(a * 11 + y * 40);
    if (inner) return mix(mix(mix('#0fa08c', '#34539a', wave(.08, .55, u)), '#8fb0dc', wave(.5, 1.05, u) * .8 + brushed * .12), '#ffffff', edge);
    return mix(mix(mix('#16296a', '#6a92d2', wave(0, .7, u) * .8 + brushed * .2), '#c3dcf6', wave(.5, 1, u) * .75), '#ffffff', edge);
  };
  const n = LV.length - 1, m = LIN.length - 1;
  k.add(skin(SEG, n, (i, j) => wall(i, at(LV, i, j), j >= n - 1 ? .018 : .007), false), { surface: 'iron', color: (x, y, z) => steel(x, y, z) });
  k.add(skin(SEG, m, (i, j) => wall(i, at(LIN, i, j) + (j ? 0 : .012), -.007), true), { surface: 'iron', color: (x, y, z) => steel(x, y, z, true) });
  k.add(skin(SEG, 1, (i, j) => wall(i, at(LV, i, n), j ? -.007 : .018), false), { surface: 'iron', color: '#f6fbff' });
  // on its back: the bin's brass label holder, with one tally on the card, and a riveted spine down to the haft
  const lean = -3.4, plate = (g, y, z, color, surface = 'iron', tip = 0) => k.add(g, { surface, at: [0, y, z], rot: [lean, 0, tip], color });
  k.add(k.tube([[0, .325, -.05], [0, .35, -.108], [0, .395, -.139], [0, .54, -.156]], u => .02 - .005 * u, 5, 5), { surface: 'iron', scale: [1.25, 1, 1], color: (x, y) => mix('#2a4590', '#d3e6fa', (y - .34) * 6) });
  plate(k.plate([[-.074, -.034], [-.06, -.048], [.06, -.048], [.074, -.034], [.074, .034], [.06, .048], [-.06, .048], [-.074, .034]], .024, .007), .575, -.156, (x, y) => mix('#a8561c', '#ffe08a', (y - .53) * 11));
  plate(new T.BoxGeometry(.112, .06, .01), .575, -.166, (x, y) => mix('#d9b98a', '#fff6dc', (y - .55) * 18), 'bone');
  plate(new T.BoxGeometry(.014, .044, .008), .575, -.1705, '#0b8f8c', 'cloth', 8);
  for (const s of [1, -1]) k.add(k.turn([[.011, 0], [.008, .008], [0, .01]], 4), { surface: 'iron', at: [s * .066, .575, -.166], rot: [-90, 0, 0], color: '#fff0b8' });

  // ---- mace collar: six flanges gripping the bowl from below
  for (let i = 0; i < 6; i++) k.add(k.plate([[.02, .222], [.066, .236], [.106, .285], [.092, .34], [.02, .35]], .032, .009),
    { surface: 'iron', rot: [0, i * 60 + 30, 0], color: (x, y, z) => { const r = Math.hypot(x, z); return mix(mix('#16296a', '#6d93d0', wave(.02, .09, r)), '#eef6ff', wave(.08, .108, r)); } });
  k.add(k.turn([[.024, .2], [.042, .206], [.046, .222], [.038, .236], [.036, .3], [.05, .33]], 10), { surface: 'iron', color: (x, y) => y < .238 ? mix('#a8561c', '#ffd97c', (y - .196) * 30) : '#3d5a96' });
  // haft, grip wrap, pommel
  k.add(k.turn([[.024, .08], [.024, .2]], 10), { surface: 'iron', color: (x, y) => mix('#9db6d8', '#3b5488', (y - .08) * 8) });
  for (const y of [.112, .172]) k.add(k.turn([[.024, y - .012], [.032, y - .008], [.032, y + .008], [.024, y + .012]], 8), { surface: 'iron', color: (x, yy) => mix('#b5641c', '#ffe08a', (yy - y) * 45 + .5) });
  const coil = []; for (let i = 0; i <= 8; i++) coil.push([i % 2 ? .0265 : .0225, -.1 + i * .02425]);
  k.add(k.turn(coil, 8), { surface: 'cloth', color: (x, y, z) => mix('#064a52', '#1fc0b0', (Math.hypot(x, z) - .021) * 200) });
  // the wrap's loose ends, knotted under the collar
  k.add(k.turn([[.026, .125], [.037, .134], [.037, .148], [.026, .157]], 7), { surface: 'cloth', color: (x, y) => mix('#075a60', '#2ad0bd', (y - .125) * 30) });
  for (const [s, l] of [[1, .15], [-1, .19]]) k.add(k.bend(k.plate([[-.012, 0], [.012, 0], [.026, -l], [0, -l * .84], [-.026, -l]], .01, .003, { steps: 1 }), p => { const u = -p.y / l; p.z += .055 * Math.sin(u * 2.2) + .012; p.x += .02 * s * u; }),
    { surface: 'cloth', at: [0, .145, 0], rot: [0, s > 0 ? 112 : 200, 0], color: (x, y) => mix('#0a6a6e', '#3fe0c8', (.15 - y) * 5) });
  k.add(k.turn([[0, -.152], [.022, -.15], [.036, -.136], [.036, -.118], [.024, -.1]], 10), { surface: 'iron', color: (x, y) => mix('#a8561c', '#ffe08a', (y + .15) * 24) });
  // a chain, and the tally of who has been weighed
  for (const [y, ry] of [[-.158, 0], [-.176, 90]]) k.add(k.ring(.0125, .0042, 8, 4), { surface: 'iron', at: [0, y, 0], rot: [0, ry, 0], scale: [.85, 1.15, 1], color: '#c9d9ee' });
  k.add(k.plate([[-.014, 0], [.014, 0], [.036, -.02], [.034, -.066], [-.034, -.066], [-.036, -.02]], .018, .005), { surface: 'bone', at: [0, -.184, 0], color: (x, y) => mix('#c08f58', '#fff0cc', (y + .25) * 17) });
  for (let i = 0; i < 4; i++) k.add(new T.BoxGeometry(.005, i < 3 ? .028 : .046, .021), { surface: 'bone', at: [i < 3 ? -.013 + i * .013 : 0, -.226, 0], rot: [0, 0, i < 3 ? 4 : 58], color: '#4a2a34' });
  return bones(k, T, mix, D);
}

function bones(k, T, mix, D) {
  const ivory = (x, y, z, nx, ny) => mix(mix('#8a5f3c', '#f3dcae', wave(.36, .5, y)), '#fffbe8', Math.max(0, ny) * .6);
  const bone = (a, b, r, o = {}) => {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), len = d.length(), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), e = new T.Euler().setFromQuaternion(q);
    const base = { surface: 'bone', color: ivory, at: a, rot: [e.x / D, e.y / D, e.z / D], ...o };
    k.add(k.turn([[r * 1.25, 0], [r * .74, len * .5], [r * 1.25, len]], 6), base);
    for (const y of [0, len]) for (const s of [1, -1]) k.add(k.ball(r * 1.4, 6, 4).translate(s * r * .95, y, 0), base);
  };
  bone([-.06, .44, -.03], [-.2, .70, .0], .021);
  bone([.05, .44, -.05], [.165, .735, -.045], .019);
  bone([.03, .45, .1], [.2, .515, .1], .019);
  for (const [x, y, z, r, ry] of [[-.105, .47, .095, .03, 20], [-.05, .435, .135, .025, -30], [-.13, .53, .02, .03, 70], [.12, .56, .0, .028, 10]])
    k.add(k.bend(k.ball(1, 7, 5), v => { const w = .72 + .4 * v.x * v.x; v.y *= w; v.z *= w; }), { surface: 'bone', color: ivory, at: [x, y, z], rot: [0, ry, 25], scale: [r * 1.25, r, r] });

  // ---- ghost light under and between them
  k.add(k.ball(1, 12, 5), { glow: .9, at: [0, .4, -.005], scale: [.128, .05, .112], color: (x, y) => mix('#03706a', '#4ff5dc', (y - .39) * 18) });
  for (const p of [[[-.09, .42, -.06], [-.115, .55, -.085], [-.075, .65, -.085], [-.092, .765, -.1]], [[.08, .42, -.07], [.07, .58, -.09], [.095, .66, -.095], [.06, .80, -.1]]])
    k.add(k.tube(p, u => .026 * (1 - u) ** .8 + .001, 7, 5), { glow: .9, color: (x, y) => mix('#0a9c94', '#4ff0d8', (y - .42) * 3.4) });

  // ---- the skull, built facing +Z round its own middle, then set down
  const M = new T.Matrix4().compose(new T.Vector3(...SKULL), new T.Quaternion().setFromEuler(new T.Euler(TIP * D, 0, 0)), new T.Vector3(BIG, BIG, BIG)), back = M.clone().invert(), v = new T.Vector3();
  const put = (g, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color, glow = 0, surface = 'bone' }) => {
    g = g.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(r => r * D))), new T.Vector3(...scale))).applyMatrix4(M);
    k.add(g, { surface, glow, part: 'motion', color: typeof color === 'function' ? (x, y, z, nx, ny, nz) => { v.set(x, y, z).applyMatrix4(back); return color(v.x, v.y, v.z, nx, ny, nz); } : color });
  };
  const EYE = [.041, .002, .083];
  const skullPaint = (x, y, z, nx, ny) => { const e = Math.hypot((Math.abs(x) - EYE[0]) / .036, (y - EYE[1]) / .038), shade = z > .03 ? 1 - wave(.9, 1.2, e) : 0; return mix(mix(mix('#e6bd84', '#fff3d6', wave(-.11, -.02, y)), '#fffdf0', Math.max(0, ny) * .7), '#a87a5a', shade * .6); };
  put(k.bend(k.ball(1, 18, 12), p => {
    const f = wave(-.2, .7, p.z), low = wave(0, -1, p.y);
    const e = Math.hypot((Math.abs(p.x) - .42) / .34, p.y / .36), dip = p.z > .3 ? 1 - wave(.5, 1.15, e) : 0;
    p.x *= .1 * (1 - .42 * low * f); p.y *= .092 * (1 + .12 * low * f) * (1 - .25 * low * (1 - f)); p.z = p.z * .104 * (1 - .06 * low) - dip * .018; const chk = p.z > 0 ? Math.exp(-(((p.y + .036) / .016) ** 2)) * wave(.02, .06, Math.abs(p.x)) : 0; p.x *= 1 + chk * .2; p.z += chk * .007;
  }), { color: skullPaint });
  for (const s of [1, -1]) {
    put(k.ball(1, 9, 5), { at: [s * EYE[0], EYE[1], .071], scale: [.031, .034, .017], rot: [0, s * 18, s * -10], color: (x, y) => mix('#07222e', '#0b4a52', (.02 - y) * 14) });
    put(k.ball(.0105, 7, 5), { surface: null, glow: .9, at: [s * (EYE[0] - .004), EYE[1] - .003, .087], color: '#7dfff0' });
    put(k.tube([[s * .012, .022, .101], [s * .038, .041, .096], [s * .069, .034, .076], [s * .082, .01, .05]], u => .006 + .006 * Math.sin(u * 3.1), 6, 5), { color: (x, y) => mix('#d9b27a', '#fffbe6', (y - .015) * 40) });      // brow
    put(k.ball(1, 5, 4), { at: [s * .0085, -.04, .094], scale: [.0075, .014, .009], rot: [0, 0, s * 20], color: '#3a1f22' });      // nose
  }
  put(k.ball(1, 8, 5), { at: [0, -.085, .034], scale: [.05, .038, .046], color: '#17303a' });      // the dark of the mouth
  const arc = (count, r, y, h, w, o) => { for (let i = 0; i < count; i++) { const a = (i - (count - 1) / 2) * w; put(k.bend(new T.BoxGeometry(.0195, h, .016), p => { if (p.z > 0) { p.x *= .82; p.y *= .9; } }), { at: [Math.sin(a) * r, y + .004 * (1 - Math.cos(a)) * 4, .036 + Math.cos(a) * r], rot: [0, a / D, 0], color: (x, yy) => i === o.gold ? mix('#b8641c', '#ffd35e', (yy - y) / h + .6) : mix('#fffef2', '#d9ab6c', Math.abs(yy - y) / h * 1.1 - .1), ...o }); } };
  arc(6, .053, -.086, .03, .385, { gold: 4 });
  // the jaw
  const J = { glow: JAW };
  put(k.tube([[-.074, -.036, .0], [-.07, -.082, .02], [-.05, -.122, .062], [0, -.132, .086], [.05, -.122, .062], [.07, -.082, .02], [.074, -.036, .0]], u => .0135 + .007 * Math.sin(u * Math.PI) ** 3, 12, 6), { ...J, color: (x, y, z, nx, ny) => mix(mix('#9c6b3e', '#ffe7ba', wave(-.15, -.1, y)), '#fffbe6', Math.max(0, ny) * .5) });
  arc(5, .051, -.112, .024, .385, J);

  const h = new T.Vector3(...HINGE).applyMatrix4(M).sub(new T.Vector3(...SKULL)), hv = new T.Vector3(), home = new T.Vector3(...SKULL);
  return { pivot: SKULL, animate({ t, walk, hit, cast, pivot }) {
    const jawMesh = pivot.children.find(m => m.material.userData.glow === JAW), beat = t % 5.2, idle = wave(0, .1, beat) * wave(1, .85, beat);
    // on a blow: up and wide open, then SNAP at the top of it
    const gape = Math.sin(Math.min(1, hit * 1.18) * Math.PI) * 34, chat = Math.max(idle, cast) * Math.abs(Math.sin(t * 19)) * 17;
    const hop = hit * .055 + cast * .014 * Math.abs(Math.sin(t * 9.5)) + idle * .007 * Math.abs(Math.sin(t * 19)) + walk * .006 * Math.abs(Math.sin(t * 9));
    pivot.position.y += hop; pivot.position.z += hit * .012;
    pivot.rotation.set(-hit * 14 * D, (Math.sin(t * .9) * 5 + idle * 5) * D, (Math.sin(t * 1.4) * 2.5 + idle * Math.sin(t * 38) * 2 + hit * 7) * D);
    if (!jawMesh) return;
    jawMesh.rotation.x = (2 + gape + chat) * D;
    jawMesh.position.copy(h).sub(hv.copy(h).add(home).applyEuler(jawMesh.rotation));
  } };
}

export default {
  id: 'sg_one_scoop', name: 'One Scoop', base: 'mace', slot: 'main_hand', cls: 'mender',
  note: 'Take a scoop. It will.',
  hold: { turn: 0, tilt: 9 },      // tilted off the face: the wind-up of the lob brings it close to the visor
  sky: 'ocean', icon: K => {
    const { path, face, line, oval, star, repeat, mirror, group } = K, B = '#ffeec9';
    const bone = (x, y, r, l) => group('translate(' + x + ' ' + y + ') rotate(' + r + ')', path('M-3.4 0 V' + -l + ' Q-9 ' + (-l - 1) + ' -7.5 ' + (-l - 6) + ' Q-4 ' + (-l - 10) + ' 0 ' + (-l - 5.5) + ' Q4 ' + (-l - 10) + ' 7.5 ' + (-l - 6) + ' Q9 ' + (-l - 1) + ' 3.4 ' + -l + ' V0Z', B, 2.6) + line('M1.6 -2 V' + (-l - 1), '#c98f58', 2));
    return group('translate(18.6 13.4) scale(.67) rotate(36 50 50)',
      // tag, pommel, grip, the wrap's loose end
      line('M50 116V122', '#140c1f', 5) + line('M50 116V122', '#cfe2f6', 2) + path('M45 120H55L61 125V139H39V125Z', B, 2.4) + line('M45 127V135 M49 127V135 M53 127V135 M43 134 57 128', '#5a2f35', 1.7) +
      path('M55 88Q68 92 71 106L64 103 60 109Q60 98 52 94Z', '#23c4b2', 2.2) +
      path('M44.5 84H55.5V112H44.5Z', '#0c7f80', 2.6) + repeat(4, i => line('M45.5 ' + (95 + i * 5) + ' 54.5 ' + (91 + i * 5), '#4fe8d2', 2.4)) + path('M42 110H58Q61 114 57 118H43Q39 114 42 110Z', 'gold', 2.4) +
      // flanges and collar
      path('M43 64 28 66 25 74 35 83 46 84Z M57 64 72 66 75 74 65 83 54 84Z', 'steel', 2.6) + path('M45 66H55L56 80 50 86 44 80Z', '#e9f5ff', 2.2) + path('M40 82H60V89H40Z', 'gold', 2.4) +
      // the tall back of the scoop, lit teal from below
      path('M20 52 15 4 21 -3 28 -4 32 3 37 -5H44L50 2 56 -5H63L68 3 72 -4 79 -3 85 4 80 52 50 66Z', '#f4faff', 3) + path('M24 52 20 8 28 2 32 9 38 2H43L50 8 57 2H62L68 9 72 2 80 8 76 52 50 62Z', '#2d4c9c', 0) + face('M22 30 24 56 50 64 76 56 78 30 66 40H34Z', '#0fbfae') +
      line('M31 40Q24 27 31 18Q34 12 30 4', '#5dfbe6', 4) + line('M69 40Q63 26 70 19Q75 12 69 2', '#5dfbe6', 4) +
      bone(30, 50, -24, 40) + bone(70, 48, 27, 36) + bone(62, 56, 66, 30) +
      // the skull
      path('M31 44Q30 62 50 64Q70 62 69 44L64 40H36Z', '#f3cf98', 2.8) + path('M35 45H65V54Q50 60 35 54Z', '#141c33', 1.4) +
      path('M50 5C32 5 27 17 28 27C28 34 31 37 35 39L36 46Q50 50 64 46L65 39C69 37 72 34 72 27C73 17 68 5 50 5Z', B, 3) + face('M50 8C36 8 30 17 31 25Q38 13 53 12Q64 12 69 21Q66 8 50 8Z', '#fffdf2') + face('M30 31Q36 35 36 45Q50 49 64 45Q64 35 70 31Q68 37 65 39L64 46Q50 50 36 46L35 39Q31 37 30 31Z', '#d79a5c') +
      mirror(oval(41, 28, 7.4, 8, '#0b2c3a', 1.6) + oval(42, 28.5, 3, 3.4, '#6dffec', 0) + line('M31 20 47 24', '#140c1f', 3.4) + face('M50 35 46.4 40.5 49.4 40Z', '#3a1f22')) +
      repeat(6, i => path('M' + (36.6 + i * 4.5) + ' 43.5H' + (41 + i * 4.5) + 'V51H' + (36.8 + i * 4.5) + 'Z', i === 4 ? '#ffb928' : '#fffdf0', 1.2)) + repeat(5, i => path('M' + (39 + i * 4.5) + ' 53H' + (43.2 + i * 4.5) + 'V59H' + (39 + i * 4.5) + 'Z', '#ffefcf', 1.1)) +
      // the front of the bowl
      path('M15 6 20 14Q22 42 33 54L38 58 42 54 47 59H53L58 54 62 58 67 54Q78 42 80 14L85 6Q89 46 75 62Q65 72 50 72Q35 72 25 62Q11 46 15 6Z', 'steel', 3) + face('M22 46Q30 62 50 65Q70 62 78 46Q73 66 50 69Q27 66 22 46Z', '#fff9')) +
      star(16, 24, .8) + star(84, 78, .65);
  },
  build,
};
