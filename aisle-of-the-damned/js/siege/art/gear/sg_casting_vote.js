// The Casting Vote: a boardroom gavel on a mace haft, with the whole Board growing out of the baize, hands up. Eleven are in favour.
// The twelfth is in red, sits over the rest and is against, until a blow lands: then it turns over too, last.
// The gavel lies along X in its own space (hold.turn brings a striking face forward). Three things move, each the only motion
// shapes on their surface: 'cloth' the front row, 'canvas' the back row, 'rubber' the casting hand.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HUB = [0, 0.405, 0], FIST = [0, 0.855, 0.05];      // the middle of the gavel, the middle of the casting hand

function build(k) {
  const T = k.THREE, mix = k.mix, D = Math.PI / 180, TAU = Math.PI * 2;
  const M = (at, rot = [0, 0, 0], s = 1) => new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(r => r * D))), Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s));
  const v = new T.Vector3();
  // place in a frame of its own; the colour is asked in that frame
  const inn = (frame, o) => { const back = frame.clone().invert(); return (g, { at = [0, 0, 0], rot, scale, color }) => { g = g.clone().applyMatrix4(M(at, rot, scale)).applyMatrix4(frame); k.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, nx, ny, nz) => { v.set(x, y, z).applyMatrix4(back); return color(v.x, v.y, v.z, nx, ny, nz); } : color }); }; };
  const gilt = (lo, hi) => (x, y) => mix('#b8601a', '#ffe58e', (y - lo) / (hi - lo));

  // ---- the gavel: mahogany bells either side of a baize belly, gold between
  const slim = g => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position.array, n = g.attributes.normal.array, P = [], N = [], A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(); for (let i = 0; i < p.length; i += 9) { A.fromArray(p, i); B.fromArray(p, i + 3).sub(A); C.fromArray(p, i + 6).sub(A); if (B.cross(C).lengthSq() > 1e-16) { P.push(...p.slice(i, i + 9)); N.push(...n.slice(i, i + 9)); } } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return o; };      // drops the empty triangles at a pole
  const lie = (profile, segs, surface, color) => { for (const s of [1, -1]) k.add(slim(k.turn(profile, segs)), { surface, at: HUB, rot: [0, 0, -90 * s], color }); };
  const ring = (x, y, z, nx, ny) => mix('#b8601a', '#fff0a4', .5 + ny * .5);
  lie([[.112, 0], [.108, .088]], 14, 'cloth', (x, y, z, nx, ny) => mix(mix('#0b4a2a', '#2f9a4a', ny * .5 + .5), '#8fdc6a', Math.max(0, ny) * .35));
  lie([[.108, .078], [.126, .085], [.126, .1], [.104, .106]], 14, 'gold', ring);
  lie([[.102, .102], [.108, .128], [.144, .166], [.146, .184]], 14, 'timber', (x, y, z, nx, ny) => { const q = Math.abs(x), g = .5 + .5 * Math.sin(Math.atan2(z, y - HUB[1]) * 7); return mix(mix(mix('#4a0f12', '#b0351e', ny * .5 + .5), '#ff8a4a', wave(.13, .17, q) * (.25 + .45 * Math.max(0, ny))), '#2c070e', g * .22); });
  lie([[.144, .18], [.158, .187], [.158, .203], [.132, .21]], 14, 'gold', ring);
  lie([[.136, .203], [.048, .214]], 14, 'cloth', (x, y, z, nx, ny) => { const r = Math.hypot(y - HUB[1], z); return mix(mix('#0a4a2c', '#36a850', wave(.14, .05, r)), '#9be070', wave(-.05, .14, y - HUB[1]) * .3); });
  lie([[.05, .21], [.05, .222], [0, .236]], 8, 'gold', (x, y) => mix('#c56f1e', '#fff0a4', (y - HUB[1] + .05) * 10));

  // ---- eleven hands up: a sleeve, a white cuff, a cartoon glove; built up +Y with the palm to +Z
  const palm = slim(k.ball(1, 6, 4)).scale(.045, .04, .025).translate(0, .262, 0);
  const finger = (r, l) => slim(k.turn([[r * .9, 0], [r * 1.08, l * .62], [r * .72, l * .9], [0, l]], 5));
  const F = [[-.028, .278, .0165, .07, 17], [0, .285, .0172, .078, 0], [.028, .278, .0165, .068, -17]].map(([x, y, r, l, a]) => [finger(r, l), { at: [x, y, 0], rot: [0, 0, a] }]).concat([[finger(.0165, .066), { at: [.03, .25, .004], rot: [0, 0, -66] }]]);
  const sleeve = k.turn([[.028, .06], [.041, .212]], 6), cuff = k.turn([[.043, .198], [.051, .206], [.046, .234]], 7);
  const hand = (surface, tilt, lean, reach, size, twist) => {
    const put = inn(M(HUB).multiply(M([0, 0, 0], [lean, 0, 0])).multiply(M([0, 0, 0], [0, 0, -tilt])).multiply(M([0, reach, 0], [0, twist, 0], size)), { surface, part: 'motion' });
    put(sleeve, { color: (x, y, z) => mix(Math.sin(Math.atan2(x, z) * 7) > .6 ? '#6a3ab8' : '#2a1458', '#8a52d8', wave(.1, .2, y) * .6) });
    put(cuff, { color: (x, y) => mix('#f0a02e', '#fff0a4', wave(.2, .228, y)) });
    const glove = (x, y, z, nx, ny, nz) => mix(mix('#d09a68', '#fff4dc', wave(.225, .285, y)), '#ffffff', wave(.3, .35, y) * .8);
    put(palm, { color: glove }); for (const [g, o] of F) put(g, { ...o, color: glove });
  };
  [[-46, 28, .0, 1, 10], [-17, 31, -.005, 1, -8], [17, 31, -.015, 1, 10], [46, 28, .008, 1, -12]].forEach(a => hand('cloth', ...a));
  [[-60, -4, .012, 1, -6], [-41, -14, .05, 1, 8], [-21, -9, .082, 1, 12], [0, -26, .03, 1, 0], [21, -9, .076, 1, -8], [41, -14, .055, 1, 6], [60, -4, .008, 1, 8]].forEach(a => hand('canvas', ...a));

  // ---- the casting hand, on its stem: built as a thumb up, hung as a thumb down
  k.add(k.turn([[.03, .5], [.04, .54], [.02, .57], [.017, .66], [.03, .68], [.017, .7], [.016, .875]], 7), { surface: 'timber', at: [0, 0, -.02], color: (x, y) => mix('#2a0c34', '#5a2468', wave(.55, .85, y)) });
  const G = inn(M(FIST, [0, 0, 180], 1.22), { surface: 'rubber', part: 'motion' });
  const cast = (x, y, z, nx, ny, nz) => mix(mix('#a80a26', '#f5283c', wave(-.07, .06, -y)), '#ff9a80', Math.max(0, -ny) * .5 + Math.max(0, nz) * .12);
  G(slim(k.bend(k.ball(1, 10, 7), p => { p.x = Math.sign(p.x) * Math.abs(p.x) ** .7 * .062; p.y = Math.sign(p.y) * Math.abs(p.y) ** .7 * .064; p.z *= .046; })), { at: [-.004, 0, -.008], color: cast });
  const curl = slim(k.bend(k.ball(1, 6, 4).rotateZ(Math.PI / 2), p => { p.x = Math.sign(p.x) * Math.abs(p.x) ** .8 * .042; p.y *= .0185; p.z *= .028; }));
  for (let i = 0; i < 4; i++) G(curl, { at: [.022 - Math.abs(i - 1.2) * .005, .046 - i * .031, .026], color: (x, y, z, ...n) => mix(cast(x, y, z, ...n), '#6a0418', wave(.011, .017, Math.abs(y - .046 + i * .031)) * .85) });
  G(slim(k.tube([[-.024, .02, .014], [-.024, .07, .014], [-.01, .11, .01], [-.02, .15, .004]], u => .0295 - .003 * u, 5, 7)), { color: cast });
  G(slim(k.ball(.027, 7, 5)), { at: [-.02, .15, .004], color: cast });
  G(slim(k.turn([[.042, .046], [.056, .05], [.06, .078], [.05, .086], [0, .084]], 10)), { at: [0, -.002, -.006], rot: [0, 0, 90], color: (x, y) => mix('#e08a24', '#fff0a4', wave(.05, -.05, y)) });

  // ---- the chain of office, from bell to bell under the belly, and its badge: one cross on a ballot
  const drape = new T.CatmullRomCurve3([[-.094, .37, .122], [-.085, .29, .125], [-.045, .236, .108], [0, .222, .098], [.045, .236, .108], [.085, .29, .125], [.094, .37, .122]].map(p => new T.Vector3(...p)));
  for (let i = 0; i <= 10; i++) if (i !== 5) { const p = drape.getPointAt(i / 10), d = drape.getTangentAt(i / 10); k.add(i % 2 ? k.gem(.019) : k.ring(.0165, .006, 6, 3), { surface: 'gold', at: p.toArray(), rot: [0, 0, Math.atan2(d.y, d.x) / D], scale: [1.35, 1, 1], color: i % 2 ? '#ffe98c' : '#f0a02e' }); }

  const badge = Array.from({ length: 6 }, (_, i) => [Math.sin(i * TAU / 6) * .05, Math.cos(i * TAU / 6) * .056]);
  k.add(k.plate(badge, .024, .008), { surface: 'gold', at: [0, .192, .1], color: (x, y, z, nx, ny, nz) => Math.abs(nz) > .9 ? mix('#8e0a28', '#f03a4a', wave(.15, .235, y)) : mix('#c56f1e', '#fff0a4', wave(.14, .24, y)) });
  for (const a of [40, -40]) k.add(new T.BoxGeometry(.013, .066, .008), { surface: 'gold', at: [0, .192, .113], rot: [0, 0, a], color: '#fffdf0' });

  // ---- neck, haft, baize grip, and the sounding block for a pommel
  k.add(k.turn([[.026, .168], [.05, .178], [.052, .192], [.034, .204], [.034, .25], [.066, .31]], 9), { surface: 'gold', color: gilt(.17, .28) });
  k.add(k.turn([[.024, .1], [.032, .125], [.026, .15], [.028, .175]], 9), { surface: 'timber', color: (x, y, z) => mix('#5a1414', '#d8532a', (Math.hypot(x, z) - .02) * 80) });
  k.add(k.turn([[.024, .088], [.034, .094], [.034, .104], [.024, .11]], 9), { surface: 'gold', color: gilt(.086, .1) });
  const coil = []; for (let i = 0; i <= 8; i++) coil.push([i % 2 ? .0265 : .0232, -.092 + i * .023]);
  k.add(k.turn(coil, 8), { surface: 'cloth', color: (x, y, z) => mix('#0a4a2a', '#3fae54', (Math.hypot(x, z) - .0215) * 220) });
  k.add(k.turn([[.03, -.125], [.036, -.112], [.036, -.1], [.024, -.09]], 9), { surface: 'gold', color: gilt(-.125, -.095) });
  k.add(k.turn([[.068, -.186], [.066, -.15], [.05, -.13], [.028, -.12]], 10), { surface: 'timber', color: (x, y) => mix('#4a0f12', '#e0622e', (y + .19) * 15) });
  k.add(k.turn([[0, -.204], [.066, -.202], [.074, -.193], [.072, -.182], [.06, -.178]], 10), { surface: 'gold', color: gilt(-.21, -.18) });

  const hub = new T.Vector3(...HUB), fist = new T.Vector3(...FIST), q = new T.Vector3();
  return { pivot: HUB, animate({ t, walk, hit, cast: spell, pivot }) {
    const find = n => pivot.children.find(m => m.material.name.endsWith(n)), front = find('cloth'), rear = find('canvas'), gold = find('rubber');
    if (!front || !rear || !gold) return;
    const power = Math.max(hit, spell * (.62 + .38 * Math.sin(t * 7)));
    const row = (m, bob, up, rx, rz) => { const s = 1 + bob + up * .2; m.scale.set(1 + up * .1, s, 1 + up * .1); m.rotation.set(rx * D, 0, rz * D); m.position.copy(q.copy(hub).multiply(m.scale).applyEuler(m.rotation)).negate(); };
    const go = wave(0, .5, power), jig = power * Math.sin(t * 30) * 2;
    row(front, -.035 + .03 * Math.sin(t * 2.1) + walk * .02 * Math.sin(t * 9), go, Math.sin(t * 1.3) * 2 - go * 6, Math.sin(t * 1.7) * 2.2 + jig);
    row(rear, -.035 + .03 * Math.sin(t * 2.1 + 2.6) + walk * .02 * Math.sin(t * 9 + 2), go, Math.sin(t * 1.1 + 1) * 2 + go * 6, -Math.sin(t * 1.5 + 1) * 2.2 - jig);
    // the last one: it wavers, then holds out, then turns over
    const beat = t % 5, doubt = wave(1.2, 1.6, beat) * wave(3, 2.6, beat), late = wave(.5, .95, power);
    gold.rotation.set(0, 0, (Math.sin(t * 1.9) * 4 + doubt * (32 + Math.sin(t * 13) * 5) + late * 180) * D);
    gold.position.copy(fist).sub(hub).sub(q.copy(fist).applyEuler(gold.rotation)); gold.position.y += late * .02 + go * .015;
  } };
}

export default {
  id: 'sg_casting_vote', name: "The Casting Vote", base: 'mace', slot: 'main_hand', cls: 'shift_lead',
  note: 'The motion is carried. Shortly, so are you.',
  hold: { turn: 20, tilt: 8 }, sky: 'orchid',      // keeps the hands out of the mender's face in the wind-up
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, PLUM = '#5a2cb0', GLOVE = '#fff6e4', RED = '#ee2440';
    const hand = (r, l, s = 1) => group('translate(50 46) rotate(' + r + ') translate(0 ' + -l + ') scale(' + s + ')', path('M-5.5 0H5.5L4.5 26H-4.5Z', PLUM, 2.6) + path('M-6 -4H6V2H-6Z', 'gold', 2) +
      path('M-7 -4 -8 -11 -13.5 -15Q-16 -19 -12 -20L-7.5 -18 -8.5 -26Q-7 -31 -3.8 -27L-2.6 -21 -2.4 -30Q0 -34.5 2.4 -30L2.6 -21 4.4 -27Q8 -30.5 8.8 -26L7.6 -13 7 -4Z', GLOVE, 2.6));
    return group('translate(20.5 27.6) scale(.585) rotate(22 50 50)',
      // block, baize grip, neck
      path('M33 112H67L62 99H38Z', '#b2341e', 3) + path('M30 110H70V117H30Z', 'gold', 2.8) + path('M43 74H57V100H43Z', '#1f8a44', 3) + repeat(2, i => line('M45 ' + (93 + i * 6) + ' 55 ' + (89 + i * 6), '#7fe07a', 2.4)) + path('M40 74H60V80H40Z', 'gold', 2.4) +
      // the Board, hands up
      [[-34, 36, 1.2], [34, 36, 1.2], [-66, 33, 1.25], [66, 33, 1.25]].map(a => hand(...a)).join('') +
      // the gavel
      path('M26 38H74V66H26Z', '#1f9a48', 3) + face('M28 39.5H72V46H28Z', '#86e06a') + path('M10 32 28 38V66L10 72Z M90 32 72 38V66L90 72Z', '#b2341e', 2.8) + face('M12 34 26.5 39.5V46L12 43Z M88 34 73.5 39.5V46L88 43Z', '#ff8a52') +
      path('M23 34H31V70H23Z M69 34H77V70H69Z', 'gold', 2.4) + path('M3 28H12V76H3Z M88 28H97V76H88Z', 'gold', 2.8) +
      line('M27 62Q50 92 73 62', '#140c1f', 7) + line('M27 62Q50 92 73 62', '#ffcf56', 3.4) + path('M50 66 60 72V83L50 89 40 83V72Z', RED, 2.6, 'gold') + line('M46 73.5 54 81.5M54 73.5 46 81.5', '#fffdf0', 2.8) +
      // the last vote
      path('M46 -2H54V40H46Z', '#2a1040', 2.4) +
      group('translate(-7 1) scale(1.14)', path('M37 -26Q37 -30 42 -30H62Q68 -30 67.5 -24Q71 -21 68 -17Q71 -13 67.5 -9.5Q70 -5 66 -2Q64 1 58 1H55Q58 10 55.5 20Q53 27 47 24Q43 21 44.5 13Q44 7 37 1Z', RED, 3.2) + face('M40 -27H60Q55 -24 42 -23.5L40 -8Z', '#ff8f86') + line('M56 -23.5H67 M56 -16.5H68 M56 -9.5H67.5', '#8a0a26', 2.4) + path('M28 -30H37V2H28Z', 'gold', 2.8))) + star(15, 47, .62) + star(85, 80, .7);
  },
  build,
};
