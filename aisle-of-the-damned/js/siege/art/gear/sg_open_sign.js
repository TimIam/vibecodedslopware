// The Sign That Says Open: the first shop's front door, with the sun coming up in the fanlight over it. The rim is a marquee, the rays are the
// silhouette, and somebody is behind the letterbox. Drawn with its back at z 0, then stood CLEAR in front of the knuckles and LIFT up (down, so the bell misses his nose).
// The lit bulbs and the whole dawn are ONE moving mesh: it only ever turns by whole bulbs, and the dawn has as many points as there are bulbs, so
// nobody sees the sky turn. The others are the flap (hinged on its top edge), the eyes, and the bell.
const D = Math.PI / 180, CLEAR = .1, LIFT = -.015, BULBS = 21, STEP = 360 / BULBS, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const BOX = -.142, HINGE = [0, BOX + .049, .132], HOOK = [.066, .482, .062];      // the letterbox's middle, its hinge, and where the bell hangs

function build(hand) {
  const T = hand.THREE, mix = hand.mix;
  const k = { ...hand, add: (g, o) => hand.add(g, { ...o, at: [o.at?.[0] || 0, (o.at?.[1] || 0) + LIFT, (o.at?.[2] || 0) + CLEAR], color: typeof o.color === 'function' ? (x, y, z, ...n) => o.color(x, y - LIFT, z - CLEAR, ...n) : o.color }) };
  // ---- paints. A bevel faces half sideways: that is where the wear shows
  const bevel = (nx, ny, nz) => nz > .25 && nz < .93 ? .5 + .5 * clamp(ny + .4) : 0;
  const GOLD = { surface: 'gold', color: (x, y, z, nx, ny, nz) => mix(mix('#a4520f', '#ffc33e', .5 + ny * .45 + nz * .2), '#fff3b4', Math.max(0, ny) * .55 + bevel(nx, ny, nz) * .45) };
  const P = { surface: 'paint_worn' }, coat = (lo, hi, edge, y0, y1) => ({ ...P, color: (x, y, z, nx, ny, nz) => mix(mix(lo, hi, wave(y0, y1, y) * .7 + .15 + ny * .25 + nx * .1), edge, bevel(nx, ny, nz) * .6 + clamp(ny - .5) * .5) });
  const iron = { ...P, color: (x, y, z, nx, ny, nz) => mix('#22204a', '#8d9ad8', .3 + ny * .4 + nz * .2) };
  const round = (prof, segs, from, span) => new T.LatheGeometry(prof.map(p => new T.Vector2(...p)), segs, from * D, span * D);      // about z once laid down; 0 is the foot
  const FLAT = [90, 0, 0];

  // ---- the rim: gold, a wine-red channel, gold. It runs into the door posts at the foot
  const A0 = 32, A = 360 - 2 * A0;
  k.add(round([[.312, 0], [.334, .004], [.346, .02], [.346, .064], [.334, .080], [.318, .080], [.311, .056]], 28, A0, A), { ...GOLD, rot: FLAT });
  k.add(round([[.313, .057], [.288, .050], [.262, .057]], 28, A0, A), { ...P, rot: FLAT, color: (x, y) => mix('#5a0726', '#b3163f', wave(-.3, .34, y)) });
  k.add(round([[.265, .056], [.259, .078], [.247, .080], [.240, .064], [.240, .02]], 28, A0, A), { ...GOLD, rot: FLAT });

  // ---- the rays: long gold ones, and short ones in dawn enamel between
  const ray = (deg, r1, w, h, o) => { const g = new T.BufferGeometry(), r0 = .335, m = r0 + (r1 - r0) * .30, v = [[r0, w * .72, 0], [m, w, 0], [r1, 0, 0], [m, -w, 0], [r0, -w * .72, 0]], f = [r0, 0, h], q = [m, 0, h * 1.12], b = [m, 0, -h * .5], p = [], t = (...a) => a.forEach(c => p.push(c[0], c[1], c[2] + .036));
    t(v[2], v[1], q); t(v[3], v[2], q); t(v[1], v[0], f); t(v[1], f, q); t(v[4], v[3], q); t(v[4], q, f); t(v[1], v[2], b); t(v[2], v[3], b); t(v[0], v[1], b); t(v[3], v[4], b); t(v[4], v[0], b);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, { ...o, rot: [0, 0, deg] }); };
  for (let i = -6; i <= 6; i++) { const long = i % 2 === 0, deg = 90 + i * STEP;
    ray(deg, long ? .462 : .408, long ? .047 : .040, .032, long ? { ...P, color: (x, y, z, nx, ny, nz) => mix(mix('#ff8a12', '#ffd829', wave(.34, .43, Math.hypot(x, y))), '#fff6b0', clamp(ny * .7 - nx * .4) * .6) } : { ...P, color: (x, y, z, nx, ny, nz) => mix(mix('#b81448', '#ff6a3a', wave(.33, .41, Math.hypot(x, y))), '#ffc08a', clamp(ny * .6 - nx * .3) * .5) }); }

  // ---- the dawn, and the bulbs that are lit (moves, 1st)
  const DAWN = { part: 'motion', glow: .62 }, star = (r0, r1, z) => { const p = [], c = [0, 0, z + .004]; for (let i = 0; i < BULBS * 2; i++) { const e = j => { const a = (90 + j * STEP / 2) * D, r = j % 2 ? r0 : r1; return [Math.cos(a) * r, Math.sin(a) * r, z]; }; p.push(...c, ...e(i), ...e(i + 1)); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  k.add(new T.RingGeometry(.09, .25, BULBS, 2), { ...DAWN, at: [0, 0, .026], color: (x, y) => mix('#ff5a5e', '#4a22b8', wave(.15, .25, Math.hypot(x, y))) });
  k.add(star(.166, .222, .030), { ...DAWN, color: (x, y) => mix('#ff8a1e', '#ff4f6e', wave(.16, .22, Math.hypot(x, y))) });
  k.add(star(.130, .168, .035), { ...DAWN, color: (x, y) => mix('#ffd02a', '#ffae1a', wave(.12, .17, Math.hypot(x, y))) });
  k.add(k.turn([[.112, 0], [.104, .014], [.07, .028], [0, .036]], BULBS), { ...DAWN, at: [0, 0, .036], rot: FLAT, color: (x, y) => mix('#fffbd2', '#ffe257', wave(.03, .11, Math.hypot(x, y))) });
  const bulb = (deg, r, z, segs, o) => k.add(k.turn([[r * .9, 0], [r, r * .55], [r * .66, r * 1.05], [0, r * 1.25]].filter((p, i) => i || segs > 6), segs), { ...o, at: [Math.cos(deg * D) * .287, Math.sin(deg * D) * .287, z], rot: FLAT });
  for (let i = 0; i < BULBS; i += 3) bulb(90 + i * STEP, .032, .046, 7, { ...DAWN, color: (x, y, z, nx, ny, nz) => mix('#ffc21e', '#fffce0', nz) });
  for (let i = -7; i <= 7; i++) bulb(90 + i * STEP, .028, .044, 6, { ...GOLD, color: (x, y, z, nx, ny, nz) => mix('#ff8a0c', '#ffe080', nz * .65 + ny * .35).multiplyScalar(1.5) });
  // the bars of the fanlight, and two banks of cloud
  for (const a of [30, 60, 90, 120, 150]) k.add(k.box(.142, .014, .016, 0), { ...GOLD, at: [Math.cos(a * D) * .178, Math.sin(a * D) * .178, .046], rot: [0, 0, a] });
  const puff = [[.236, -.004], [.238, .030], [.222, .056], [.198, .060], [.188, .086], [.160, .098], [.134, .086], [.126, .058], [.100, .054], [.082, .034], [.078, -.004]];
  for (const s of [1, -1]) k.add(k.plate(s > 0 ? puff : puff.map(([x, y]) => [-x, y * .8]).reverse(), .03, .009), { ...GOLD, at: [0, 0, .062], color: (x, y, z, nx, ny, nz) => mix(mix('#ff7fa0', '#fff0dc', wave(.0, .055, y)), '#ffffff', wave(.05, .09, y) * .7 + clamp(ny) * .4).multiplyScalar(1.9) });      // gold is a dark metal: over-bright paint makes it pearl

  // ---- the lintel, the posts, the steps
  const cream = coat('#b98a5e', '#ffedc6', '#ffffff', -.5, -.05), step = coat('#8a6a72', '#e9d5bd', '#fff8e6', -.5, -.38);
  k.add(k.box(.482, .044, .110, .010), { ...cream, at: [0, -.006, .078] }); k.add(k.box(.452, .018, .126, .006), { ...GOLD, at: [0, -.036, .078] });
  for (const s of [1, -1]) {
    k.add(k.box(.074, .355, .106, .012), { ...cream, at: [s * .186, -.222, .072] });
    for (const e of [-1, 1]) k.add(k.box(.012, .21, .010, .003), { ...P, at: [s * .186 + e * .013, -.225, .126], color: '#c99b68' });
    k.add(k.box(.094, .034, .142, .009), { ...GOLD, at: [s * .186, -.068, .080] }); k.add(k.box(.092, .040, .140, .009), { ...GOLD, at: [s * .186, -.378, .080] });
  }
  k.add(k.box(.50, .040, .178, .010), { ...step, at: [0, -.414, .089] }); k.add(k.box(.58, .046, .218, .012), { ...step, at: [0, -.454, .109] });
  k.add(k.plate([[-.22, -.474], [-.13, -.512], [-.045, -.525], [0, -.560], [.045, -.525], [.13, -.512], [.22, -.474]], .10, .014), { ...GOLD, at: [0, 0, .06] });

  // ---- the door
  const red = coat('#5e0a2c', '#c5203f', '#ff8a72', -.42, -.02);
  k.add(k.box(.302, .36, .07, .004), { ...P, at: [0, -.215, .053], color: (x, y, z, nx, ny, nz) => nz > .5 ? mix('#3a0620', '#8c1236', wave(-.40, -.05, y)) : '#5a2c1c' });
  const H = [[-.106, BOX - .044], [-.106, BOX + .044], [.106, BOX + .044], [.106, BOX - .044]];
  k.add(k.plate([[-.148, -.392], [.148, -.392], [.148, -.044], [-.148, -.044]], .03, .006, { holes: [H, [[-.112, -.362], [-.112, -.222], [.046, -.222], [.046, -.362]]] }), { ...red, at: [0, 0, .096] });
  k.add(k.box(.128, .110, .03, .012), { ...red, at: [-.033, -.292, .094] });
  // letterbox: the dark behind it, and its frame
  k.add(k.box(.222, .098, .006, 0), { ...P, at: [0, BOX, .090], color: (x, y) => mix('#0b0614', '#2c1240', wave(BOX, BOX - .05, y)) });
  k.add(k.plate([[-.128, BOX - .062], [.128, BOX - .062], [.128, BOX + .062], [-.128, BOX + .062]], .024, .007, { holes: [H.map(([x, y]) => [x * .96, BOX + (y - BOX) * .93])] }), { ...GOLD, at: [0, 0, .118] });
  // knob, plate and keyhole
  k.add(k.plate([[-.02, -.066], [.02, -.066], [.024, 0], [.02, .066], [-.02, .066], [-.024, 0]], .012, .004), { ...GOLD, at: [.097, -.292, .113] });
  k.add(k.turn([[.013, 0], [.013, .012], [.031, .026], [.028, .046], [0, .056]], 8), { ...GOLD, at: [.097, -.272, .115], rot: FLAT });
  k.add(k.turn([[.009, 0], [.009, .003], [0, .003]], 6), { ...P, at: [.097, -.328, .1185], rot: FLAT, color: '#1a0c1c' }); k.add(k.box(.007, .02, .004, 0), { ...P, at: [.097, -.338, .1195], color: '#1a0c1c' });

  // ---- the flap (moves, 2nd), drawn shut
  k.add(k.box(.214, .086, .012, .004), { ...GOLD, color: (x, y, z, nx, ny, nz) => nz < -.5 ? mix('#ffb43a', '#ffe48a', (BOX + .045 - y) * 11).multiplyScalar(1.4) : GOLD.color(x, y, z, nx, ny, nz), part: 'motion', at: [0, BOX + .002, .134] }); k.add(k.rod(.008, .222, 6), { ...GOLD, part: 'motion', at: HINGE, rot: [0, 0, 90] });
  // ---- the eyes (move, 3rd)
  const EYES = { surface: null, part: 'motion' };
  for (const s of [1, -1]) {
    k.add(k.ball(.041, 10, 7), { ...EYES, at: [s * .044, BOX - .002, .092], scale: [1, 1, .62], color: (x, y, z, nx, ny) => mix('#e8c8b8', '#fffdf4', .6 + ny * .5) });
    k.add(k.turn([[.023, 0], [.017, .006], [0, .008]], 9), { ...EYES, at: [s * .042, BOX - .003, .1130], rot: FLAT, color: (x, y) => mix('#0c9c8c', '#52f0b8', (BOX - y) * 30 + .4) });
    k.add(k.turn([[.0145, 0], [0, .004]], 9), { ...EYES, at: [s * .041, BOX - .003, .1207], rot: FLAT, color: '#120a20' });
    k.add(k.gem(.0075), { ...EYES, scale: [1, 1, .4], at: [s * .042 + .008, BOX + .007, .1235], color: '#ffffff' });
  }

  // ---- the bell on its scroll (bell moves, 4th)
  k.add(k.tube([[0, .335, .045], [-.040, .385, .06], [-.042, .450, .062], [.002, .500, .062], [.050, .498, .062], [.068, .468, .062], [.046, .458, .062]], u => .020 - .007 * u, 14, 5), { ...iron });
  k.add(k.turn([[.066, -.106], [.070, -.095], [.050, -.072], [.041, -.036], [.024, -.012], [0, -.004]], 10), { surface: 'brass', part: 'motion', at: HOOK, color: (x, y, z, nx, ny) => mix('#c86a10', '#ffe06a', .5 + ny * .5) });
  k.add(k.turn([[.066, -.106], [.060, -.094], [0, -.094]].reverse(), 10), { surface: 'brass', part: 'motion', at: HOOK, color: '#5a2410' }); k.add(k.ball(.02, 6, 4), { surface: 'brass', part: 'motion', at: [HOOK[0], HOOK[1] - .108, HOOK[2]], color: '#ffd45a' });

  // ---- his side: boards, battens, and the same bar and brackets as any good shield
  { const p = [], n = 8, R = .328; for (let i = 0; i < n; i++) { const a = -R + 2 * R * i / n - .002, b = -R + 2 * R * (i + 1) / n + .002, h = x => Math.sqrt(Math.max(0, R * R - x * x)), m = (a + b) / 2, z = i % 2 * .005, t = (...q) => q.forEach(c => p.push(...c, z));
      t([a, -h(a)], [a, h(a)], [m, h(m)]); t([a, -h(a)], [m, h(m)], [m, -h(m)]); t([m, -h(m)], [m, h(m)], [b, h(b)]); t([m, -h(m)], [b, h(b)], [b, -h(b)]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, { ...P, at: [0, 0, .003], color: (x, y) => mix(mix('#5e2a18', '#b06a34', .5 + .5 * Math.sin(Math.floor((x + R) / R * n / 2 + .001) * 2.4)), '#34141c', wave(.2, .34, Math.abs(y)) * .6) }); }
  for (const y of [.13, -.17]) k.add(k.box(y > 0 ? .52 : .46, .044, .022, .005), { ...GOLD, at: [0, y - LIFT, -.006] });
  hand.add(k.turn(Array.from({ length: 9 }, (_, i) => [i % 2 ? .0265 : .0205, -.105 + i * .02625]), 7), { ...P, color: (x, y, z) => mix('#4a1010', '#c8324a', (Math.hypot(x, z) - .02) * 170) });
  for (const s of [1, -1]) hand.add(k.tube([[0, s * .1, 0], [0, s * .126, .008], [0, s * .142, .035], [0, s * .144, CLEAR]], .024, 4, 6), { ...iron });

  const about = (m, h) => { m.position.set(h[0], h[1] + LIFT, h[2] + CLEAR); m.position.sub(q.copy(m.position).multiply(m.scale).applyQuaternion(m.quaternion)); }, q = new T.Vector3(), S = Math.sin;
  return { pivot: [0, 0, 0], animate({ t, walk, hit, power, pivot }) {
    const [dawn, flap, eyes, bell] = pivot.children;
    dawn.rotation.set(0, 0, -(Math.floor(t * 5 + power * 9) % BULBS) * STEP * D); about(dawn, [0, 0, 0]);
    // whoever it is looks about, blinks, and bangs it shut when hit
    const u = t % 4.3, blink = wave(0, .07, u) * (1 - wave(.13, .24, u)) + wave(.42, .48, u) * (1 - wave(.54, .66, u)), shut = clamp(Math.max(blink, wave(.25, .6, hit)));
    flap.rotation.set(-(1 - shut) * (140 + 3 * S(t * 2.1) + walk * 6 * S(t * 13)) * D, 0, 0); about(flap, HINGE);
    const look = clamp(1.7 * (S(t * .9) + S(t * .53 + 2)) * .5, -1, 1);
    eyes.scale.set(1, 1 + .06 * power, 1); about(eyes, [0, BOX, .095]); eyes.position.x += look * .017; eyes.position.y += .003 * S(t * 1.7);
    bell.rotation.set(walk * .15 * S(t * 9), 0, .09 * S(t * 2.2) + walk * .2 * S(t * 11 + 1) + power * .7 * S(t * 30)); about(bell, HOOK);
  } };
}

export default {
  id: 'sg_open_sign', name: "The Sign That Says Open", base: 'shield', slot: 'off_hand', cls: 'shift_lead',
  note: 'Come in. We have been watching you decide.',
  hold: { turn: 10, tilt: 15 },      // tipped off his nose for the bash
  sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, repeat, mirror, group, star, ink } = K, X = 50, Y = 43, at = (a, r) => (X + Math.cos(a * D) * r).toFixed(1) + ' ' + (Y - Math.sin(a * D) * r).toFixed(1);
    const rays = (r0, r1, w, step, from, n, c, sw) => repeat(n, i => { const a = from + i * step; return path('M' + at(a - w, r0) + 'L' + at(a, r1) + 'L' + at(a + w, r0) + 'Z', c, sw); });
    return group('translate(5.5 8) scale(.89)',
      rays(30, 45, 9, 34, -12 + 17, 6, '#ff5a3c', 2) + rays(30, 50.5, 11, 34, -12, 7, '#ffc628', 2.2) +
      // the bell on its scroll
      line('M44 14Q34 2 44 -2.500Q54 -5 57 2', ink, 7) + line('M44 14Q34 2 44 -2.500Q54 -5 57 2', '#8f9ff0', 3.4) + oval(57, 13.500, 3.2, 3.2, '#ff8a1c', 1.8) + path('M46.500 12.500Q50.500 10 51 4.500Q52 -1 57 -1Q62 -1 63 4.500Q63.500 10 67.500 12.500Z', '#ffd34a', 2.4) + line('M55 3Q54 7 53.500 9', '#fffbd8', 1.8) +
      // the marquee rim, and the dawn inside it
      oval(X, Y, 31.5, 31.5, 'gold', 3) + oval(X, Y, 28.500, 28.500, '#a5123c', 1.6) + oval(X, Y, 20, 20, '#7a35d8', 2) + face('M33 43A17 17 0 0 1 67 43Z', '#f0508c') +
      rays(9, 19.4, 13, 30, 15, 6, '#ff9426', 0) + face('M37.500 43A12.500 12.500 0 0 1 62.500 43Z', '#ffd22e') + face('M41 43A9 9 0 0 1 59 43Z', '#fffbd0') +
      repeat(11, i => { const [x, y] = at(-35 + i * 25, 24.3).split(' '); return oval(x, y, i % 2 ? 3.1 : 3.9, i % 2 ? 3.1 : 3.9, i % 2 ? '#ffa21e' : '#fffbd8', 1.3); }) +
      // the step, the posts, the door
      path('M22 87H78V94H56L50 98 44 94H22Z', '#ffe9c4', 2.8) + face('M24 90.500H76V92.800H24Z', '#cf9a72') + path('M35 47H65V87H35Z', '#cf1f42', 2.4) + face('M36 72H64V86H36Z', '#8c0f36') + path('M39 75H55V84H39Z', '#e2375a', 1.4) + oval(60, 77.500, 2.9, 2.9, 'gold', 1.5) +
      mirror(path('M27 46H36V88H27Z', '#fff0d0', 2.6) + line('M31.500 53V81', '#cf9a68', 1.8)) + path('M24 41H76V48.500H24Z', '#fff0d0', 2.8) + face('M25.500 45.800H74.500V47.500H25.500Z', '#e8a23c') +
      // who is it
      path('M33 52H67V70H33Z', 'gold', 2.4) + path('M36 54.500H64V68H36Z', '#1a0c28', 1.6) + mirror(oval(43.300, 61.300, 6.5, 6.2, '#fffdf4', 1.2)) + repeat(2, i => oval(45.200 + i * 13.400, 61.800, 3.7, 3.9, '#1fc09c', 0) + oval(45.600 + i * 13.400, 61.900, 2.1, 2.4, ink, 0) + oval(46.400 + i * 13.400, 60.600, .9, .9, '#ffffff', 0))
    ) + star(15, 78, .8) + star(86, 74, .7);
  },
  build,
};
