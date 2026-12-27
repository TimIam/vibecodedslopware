// The Tannoy Itself: a public-address horn that has been promoted. The bell is a lily, and the wing nuts on its yoke took the
// name literally. Horn space: the axis is +Z from C, tipped up by TIP; H() places it. Each moving mesh is its own surface/glow
// pair, so one pivot carries four motions; pivot.children come in the order they are added: left wing, right wing, halo, diaphragm.
const D = Math.PI / 180, C = [0, 0.258, 0], TIP = -8, PETALS = 8;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const cs = Math.cos(TIP * D), sn = Math.sin(TIP * D);
const inHorn = (x, y, z) => { const b = y - C[1], c = z - C[2]; return [x - C[0], b * cs + c * sn, -b * sn + c * cs]; };
// the bell, neck to rim: [z, radius]
const BELL = [[.02, .062], [.09, .078], [.155, .104], [.215, .136], [.266, .174], [.302, .206], [.318, .23]];
const WING = [.118, .004, .0], THROAT = .115;

function build(k) {
  const T = k.THREE, mix = k.mix;
  const H = (geo, o = {}) => k.add(geo, { ...o, at: C, rot: [TIP, 0, 0], color: typeof o.color === 'function' ? (x, y, z, a, b, c) => o.color(...inHorn(x, y, z), a, b * cs + c * sn, -b * sn + c * cs) : o.color });
  const lathe = (prof, n) => k.turn(prof.map(([z, r]) => [r, z]), n).rotateX(Math.PI / 2);
  const grid = (fn, nu, nv, flip) => {
    const p = [], ix = []; for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) p.push(...fn(i, j));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * nv + j, b = a + nv, c = (i + 1) * nv + (j + 1) % nv, d = i * nv + (j + 1) % nv; ix.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  const GOLD = { surface: 'gold' }, ENAMEL = { surface: 'bone', glow: .2 };
  const gild = (lo = '#b8601a', hi = '#ffeb9c') => (x, y, z, nx, ny) => mix(lo, hi, .52 + ny * .42);

  // ---- the bell: eight petals, creased between, the rim cut back at every crease
  const NA = PETALS * 4, petal = a => Math.pow(Math.abs(Math.sin(a * PETALS / 2)), .7);
  const skin = (i, a, off) => { const [z, r] = BELL[i], u = i / (BELL.length - 1), s = petal(a), q = r * (1 - .11 * u * (1 - s)) + .01 * u * s - off; return [Math.cos(a) * q, Math.sin(a) * q, z - .032 * Math.pow(u, 3) * (1 - s) - off * .3]; };
  const ang = j => (j + 2) / NA * Math.PI * 2, crease = (x, y) => 1 - petal(Math.atan2(y, x));
  H(grid((i, j) => skin(i, ang(j), 0), BELL.length - 1, NA, true), { ...ENAMEL, color: (x, y, z, nx, ny) => mix(mix('#b98545', '#fff3d4', wave(.03, .24, z) * .9 + ny * .2), '#c58a45', crease(x, y) * .6).lerp(new T.Color('#9db4ea'), clamp(-ny - .1) * .5) });
  H(grid((i, j) => skin(i, ang(j), .011), BELL.length - 1, NA, false), { ...ENAMEL, color: (x, y, z) => {
    const r = Math.hypot(x, y), c = crease(x, y); return mix(mix('#fff8e6', '#ffc65a', wave(.2, .145, r)), '#1668dc', wave(.142, .115, r)).lerp(new T.Color('#d98218'), c * .7 * wave(.12, .16, r)); } });
  // the rolled rim
  const rim = BELL.length - 1;
  H(grid((i, j) => { const a = ang(j), p = skin(rim, a, .005), t = i / 4 * Math.PI * 2, w = .013; return [p[0] + Math.cos(a) * Math.cos(t) * w, p[1] + Math.sin(a) * Math.cos(t) * w, p[2] + Math.sin(t) * w]; }, 4, NA, false), { ...GOLD, color: (x, y, z, nx, ny, nz) => mix('#cf7a1e', '#fff2b0', .5 + ny * .35 + nz * .3) });
  // gold ribs down the creases, outside
  for (let n = 0; n < PETALS; n++) { const a = n / PETALS * Math.PI * 2; H(k.tube([[Math.cos(a) * .066, Math.sin(a) * .066, .045], ...[2, 3, 4, 5, 6].map(i => skin(i, a, -.001))], u => .012 - .003 * u, 5, 4), { ...GOLD, color: gild() }); }

  // ---- neck collar and driver, back to front
  H(lathe([[.0, .06], [.0, .082], [.012, .094], [.032, .09], [.044, .076], [.062, .074]], 14), { ...GOLD, color: gild() });
  H(lathe([[-.15, .05], [-.146, .08], [-.134, .094], [-.1, .097], [-.094, .084], [-.074, .084], [-.068, .098], [-.03, .096], [.002, .07]], 14), { ...ENAMEL, color: (x, y, z, nx, ny) => { const r = Math.hypot(x, y); return r < .0855 && z > -.13 ? '#1c74dc' : mix('#c08a4c', '#fff4d8', .55 + ny * .5); } });
  H(lathe([[-.172, 0], [-.172, .018], [-.163, .03], [-.158, .056], [-.148, .06], [-.142, .058]], 10), { ...GOLD, color: gild() });

  // ---- the yoke, with a knob each side
  k.add(k.tube([[-.112, C[1] + .012, 0], [-.116, .21, 0], [-.09, .15, 0], [0, .118, 0], [.09, .15, 0], [.116, .21, 0], [.112, C[1] + .012, 0]], .014, 14, 4), { ...GOLD, scale: [1, 1, 2.1], color: gild('#a8551a') });
  for (const s of [1, -1]) k.add(k.turn([[.02, 0], [.02, .035], [.036, .04], [.036, .056], [.022, .066], [0, .068]], 8), { ...GOLD, at: [s * .08, C[1], 0], rot: [0, 0, -90 * s], color: gild() });

  // ---- grip: collar, blue haft, push-to-talk trigger, and the ceiling plate it was pulled off with
  k.add(k.turn([[.025, .088], [.036, .092], [.04, .106], [.03, .122], [.02, .13]], 10), { ...GOLD, color: gild() });
  k.add(k.turn([[.026, -.112], [.0255, -.04], [.0245, .03], [.026, .095]], 9), { ...ENAMEL, color: (x, y, z, nx, ny, nz) => mix('#153f8c', '#57b6ff', .35 + nz * .35 + y * 2) });
  k.add(k.tube([[0, .104, .03], [0, .1, .056], [0, .078, .053], [0, .056, .06], [0, .046, .07]], u => .012 - .003 * u, 6, 5), { ...GOLD, scale: [1.25, 1, 1], color: gild('#b3541a', '#fff0a0') });
  k.add(k.turn([[.03, -.104], [.04, -.11], [.062, -.114], [.066, -.122], [.066, -.134], [.058, -.14], [0, -.14]].reverse(), 12), { ...ENAMEL, color: (x, y, z) => mix('#c08a4c', '#fff4d8', (y + .14) * 26) });
  k.add(k.turn([[.034, -.112], [.034, -.1], [.027, -.094]], 10), { ...GOLD, color: gild() });
  for (let i = 0; i < 3; i++) { const a = (i * 120 + 30) * D, x = Math.cos(a) * .045, z = Math.sin(a) * .045; k.add(k.turn([[0, -.052], [.007, -.036], [.006, 0], [.012, .001], [.012, .008], [0, .011]], 5), { ...GOLD, at: [x, -.122 + .006 * (i % 2), z], rot: [Math.sin(i * 5) * 9, 0, Math.cos(i * 3) * 9], color: gild() }); }

  // ---- the torn cable
  const cable = [[-.012, .262, -.155], [-.03, .25, -.2], [-.085, .215, -.215], [-.135, .16, -.175], [-.155, .12, -.11], [-.168, .135, -.055], [-.185, .18, -.05]];
  k.add(k.tube(cable, .013, 15, 5), { ...ENAMEL, color: (x, y, z, nx, ny) => mix('#17235a', '#4a78d8', .4 + ny * .5) });
  for (const [dx, dz] of [[-.022, .004], [.004, -.026], [.02, .012]]) k.add(k.tube([cable.at(-1), [cable.at(-1)[0] + dx * .4, .2, -.05 + dz * .4], [cable.at(-1)[0] + dx * 1.3, .222, -.05 + dz * 1.3]], u => .006 - .003 * u, 3, 4), { ...GOLD, color: '#ff9a4a' });

  // ---- wings: fat cherub feathers fanned off a short arm, all of it in fours round a flattened section
  const feather = (len, w, th) => {
    const p = [], ix = [], rows = [[0, .4], [.3, .9], [.62, 1.04], [.86, .86], [.97, .5], [1.0, .12]];
    for (const [v, f] of rows) { const y = v * len, b = -.12 * len * v * v, h = th * (1.1 - v * .6); p.push(w * f, y, b, 0, y, b + h, -w * f, y, b, 0, y, b - h); }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; ix.push(a, b, b + 4, a, b + 4, a + 4); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  // [root out, root up, lean outward in degrees, length, half width, layer]
  const PLUMES = [[.07, .1, 12, .175, .032, 0], [.08, .085, 36, .185, .033, 0], [.075, .06, 60, .165, .032, 0], [.055, .03, 84, .13, .03, 0],
    [.055, .08, 24, .115, .033, 1], [.058, .055, 50, .115, .033, 1], [.035, .022, 78, .1, .03, 1]];
  for (const s of [1, -1]) {
    const look = { surface: 'feather', glow: s > 0 ? .16 : .17, part: 'motion' }, m0 = new T.Matrix4().makeTranslation(s * WING[0], WING[1], WING[2]).multiply(new T.Matrix4().makeRotationY(s * 13 * D));
    const put = (g, m, color) => H(g.applyMatrix4(m).applyMatrix4(m0), { ...look, color });
    PLUMES.forEach(([o, u, lean, l0, w, layer], n) => {
      const len = l0 * 1.12;
      const m = new T.Matrix4().makeTranslation(s * o, u, layer * .018 - (n % 2) * .006).multiply(new T.Matrix4().makeRotationZ(-s * lean * D)), root = new T.Vector3(s * o, u, 0).applyMatrix4(m0), back = m.clone().premultiply(m0).invert(), q = new T.Vector3();
      put(feather(len, w, .013), m, (x, y, z) => { const v = Math.hypot(x - root.x, y - root.y, z - root.z) / len, edge = Math.abs(q.set(x, y, z).applyMatrix4(back).x) / w; return mix(layer ? mix('#ffb93c', '#fffaf0', wave(.2, .7, v)) : mix('#5f9fe6', '#ffffff', wave(.45, .85, v)), layer ? '#e9b876' : '#8fbdf2', edge * .55 * wave(1.05, .6, v)); });
    });
    put(k.tube([[0, 0, .006], [s * .028, .045, .014], [s * .065, .09, .012], [s * .08, .112, .004]], u => .025 - .008 * u, 5, 6), new T.Matrix4(), (x, y) => mix('#ffae2c', '#fff6dc', wave(.02, .1, y)));
  }

  // ---- halo
  const HALO = [0, .32, .07];
  H(k.ring(.104, .017, 20, 5).rotateX(-64 * D).translate(...HALO), { surface: 'gold', glow: .45, part: 'motion', color: (x, y, z, nx, ny) => mix('#ff9d18', '#ffe27a', .5 + ny * .5) });

  // ---- the diaphragm: a corrugated cone round a lit dome, stretched along the axis from THROAT when it speaks
  H(lathe([[-.01, .06], [.004, .082], [.024, .07], [.032, .078], [.046, .062], [.052, .066], [.056, .05], [.066, .044], [.08, .026], [.085, 0]].map(([z, r]) => [THROAT + z, r]), 16), { glow: .7, part: 'motion', color: (x, y, z) => {
    const r = Math.hypot(x, y); return r > .0755 ? '#ffd257' : r > .064 && z > THROAT + .045 ? '#ffc23c' : r > .0555 ? '#0d55c8' : mix('#2fa8ff', '#f2feff', wave(.045, .0, r)); } });

  // ---- each mesh's own move, in horn space
  const toHorn = new T.Matrix4().makeTranslation(...C).multiply(new T.Matrix4().makeRotationX(TIP * D)), fromHorn = toHorn.clone().invert(), a = new T.Matrix4(), b = new T.Matrix4(), e = new T.Euler();
  const about = (p, rx, ry, rz, sx, sy, sz, dx = 0, dy = 0, dz = 0) => a.makeTranslation(p[0] + dx, p[1] + dy, p[2] + dz).multiply(b.makeRotationFromEuler(e.set(rx * D, ry * D, rz * D))).multiply(b.makeScale(sx, sy, sz)).multiply(b.makeTranslation(-p[0], -p[1], -p[2]));
  const set = (mesh, m) => { if (!mesh) return; mesh.matrixAutoUpdate = false; mesh.matrix.makeTranslation(-C[0], -C[1], -C[2]).multiply(toHorn).multiply(m).multiply(fromHorn); mesh.matrixWorldNeedsUpdate = true; };
  // Brought to his mouth, the fist lies back until the bell would be in his hat. This horn knows which way is up: when it speaks
  // from a tipped fist it levels itself, by the frame of the hero carrying it, and leans out past his cheek (SPEAK: degrees, and
  // metres the grip slides down through the fist). A fist that is level already is left alone.
  const SPEAK = { rot: [-12, 12, 30], slide: -.045 }, q = new T.Quaternion(), aim = new T.Quaternion(), lean = new T.Quaternion(), up = new T.Vector3();
  // It also gives how far to tuck the wing on his face's side forward, in degrees.
  const level = (pivot, w) => {
    const node = pivot.parent, body = node?.children[0]; if (!body) return 0;
    body.position.set(0, 0, 0); body.quaternion.identity(); pivot.quaternion.identity();
    let man = node.parent; while (man && !man.userData.char) man = man.parent;
    if (!man) return 0; if (w < .01) return 24;
    node.updateWorldMatrix(true, false); node.getWorldQuaternion(q).invert(); man.getWorldQuaternion(aim).premultiply(q);
    w *= wave(.94, .6, up.set(0, 1, 0).applyQuaternion(aim).y); if (w < .01) return 24;
    body.quaternion.slerp(aim.multiply(lean.setFromEuler(e.set(...SPEAK.rot.map(v => v * D)))), w); body.position.set(0, SPEAK.slide * w, 0).applyQuaternion(body.quaternion);
    pivot.quaternion.copy(body.quaternion); pivot.position.applyQuaternion(body.quaternion).add(body.position); return 24 + 8 * w;
  };
  return { pivot: C, animate({ t, power, pivot }) {
    const tuck = level(pivot, wave(0, .2, power));
    const [left, right, halo, cone] = pivot.children, idle = Math.sin(t * 2.6), beat = Math.max(0, Math.sin(t * .9)) ** 6 * Math.sin(t * 17) * 9 * (1 - power);
    const flap = -7 * idle - beat - 30 * power + Math.sin(t * 26) * 5 * power, w = 1 + .14 * power;
    [left, right].forEach((mesh, i) => { const s = i ? -1 : 1; set(mesh, about([s * WING[0], WING[1], WING[2]], 0, s * (4 * idle - 8 * power - (i ? 0 : tuck)), s * flap, w, w, w)); });
    set(halo, about(HALO, 5 * Math.sin(t * 1.7), 0, 6 * Math.sin(t * 1.3), 1 + .16 * power, 1, 1 + .16 * power, 0, .011 * Math.sin(t * 2.1) + .02 * power, 0));
    set(cone, about([0, 0, THROAT], 0, 0, 0, 1, 1, 1 + .05 * Math.sin(t * 5) + power * (1.05 + .3 * Math.sin(t * 34))));
  } };
}

export default {
  id: 'sg_tannoy', name: 'The Tannoy Itself', base: 'horn', slot: 'instrument', cls: 'greeter',
  note: 'Nobody ever found where it was plugged in.',
  hold: { turn: 0, tilt: 0 },
  sky: 'ocean', icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, f1 = v => v.toFixed(1);
    // the mouth: eight petals round a tall oval
    const lily = (x, y, rx, ry, dip, swell) => path(repeat(8, i => { const at = (n, r) => { const a = (n - .5) * Math.PI / 4; return f1(x + Math.cos(a) * rx * r) + ' ' + f1(y + Math.sin(a) * ry * r); }; return (i ? '' : 'M' + at(0, dip)) + 'Q' + at(i + .12, swell) + ' ' + at(i + .5, swell * .985) + 'Q' + at(i + .88, swell) + ' ' + at(i + 1, dip); }) + 'Z', 'rim', 2.6);
    const plume = (deg, len, w, tint) => group('rotate(' + deg + ')', path('M0 0Q' + -w + ' ' + -len * .45 + ' ' + -w * .8 + ' ' + -len * .8 + 'Q0 ' + -len * 1.14 + ' ' + w * .8 + ' ' + -len * .8 + 'Q' + w + ' ' + -len * .45 + ' 0 0Z', '#f7fbff', 1.9) + face('M0 -2Q' + -w * .7 + ' ' + -len * .4 + ' ' + -w * .4 + ' ' + -len * .62 + 'L' + w * .5 + ' ' + -len * .55 + 'Z', tint));
    const wing = plume(-88, 25, 5, '#8cc4f8') + plume(-62, 31, 5.6, '#8cc4f8') + plume(-36, 34, 5.8, '#8cc4f8') + plume(-11, 32, 5.6, '#8cc4f8') + plume(-70, 17, 5, '#ffc95c') + plume(-40, 19, 5.4, '#ffc95c') + plume(-12, 18, 5, '#ffc95c');
    return group('translate(6 7) scale(.89) rotate(-13 50 50)',
      group('translate(47 40) scale(-.8 .8) rotate(16)', wing) +
      // cable
      line('M13 54Q0 56 4 68Q8 78 16 73', '#140c1f', 7.5) + line('M13 54Q0 56 4 68Q8 78 16 73', '#3f73e0', 4) + line('M16 73 20 69 M16 73 21 73 M16 73 19 77', '#ffa04a', 1.8) +
      // grip and ceiling plate
      path('M26 72H37V90H26Z', '#2f86e4', 2.4) + face('M33 73H36V88H33Z', '#134a9c') + path('M37 71Q45 72 42 78Q40 82 44 85', 'none', 5.4) + line('M37 71Q45 72 42 78Q40 82 44 85', '#ffcf56', 2.8) +
      group('translate(0 -6)', path('M19 93H44L46 97 43 101H20L17 97Z', '#fff0cf', 2.4) + path('M24 90H39V94H24Z', 'gold', 1.6) + path('M22 101H26L24 107Z M29.5 101H33.5L31.5 107Z M37 101H41L39 107Z', 'gold', 1.3)) +
      // driver, collar, bell
      path('M12 46H17V60H12Z', 'gold', 2) + path('M17 40Q18 37 22 37H36V69H22Q18 69 17 66Z', '#fff1d2', 2.6) + face('M18 58H35V68H22Q18 68 18 64Z', '#d9a05c') + path('M23.5 37H28.5V69H23.5Z', '#2f86e4', 1.4) +
      path('M36 42Q52 40 66 20L70 84Q54 66 36 64Z', '#fff1d2', 2.8) + face('M37 55Q54 58 68 82L69 72Q56 58 37 55Z', '#dba663') + line('M37 47Q53 44 66 27 M37 53Q54 52 66 46 M37 59Q54 61 68 74', '#f0a52c', 2) + path('M33 40H39L41 43V63L39 66H33Z', 'gold', 2.2) +
      lily(71, 52, 19.5, 32, .95, 1.1) + lily(71, 52, 16.8, 28.6, .95, 1.09).replace('url(#relic-rim)', '#fff4d8').replace('stroke-width="2.6"', 'stroke-width="1.2"') +
      face('M57 35Q71 13 85 35Q71 27 57 35Z', '#e0a96a') + repeat(8, i => { const a = (i - .5) * Math.PI / 4; return line('M' + f1(71 + Math.cos(a) * 11) + ' ' + f1(52 + Math.sin(a) * 18) + 'L' + f1(71 + Math.cos(a) * 15.6) + ' ' + f1(52 + Math.sin(a) * 26.8), '#efa230', 1.8); }) +
      oval(70.6, 52, 13.6, 22.6, '#ffc861', 0) + oval(70.2, 52, 12, 20, '#1f74ea', 0) + oval(69.6, 52, 10.4, 17, '#0a2a78', 0) + oval(69.6, 52, 8.4, 13, '#2f7ff0', 0) + oval(71, 52, 7, 10.6, 'gold', 1.4) + oval(72, 52, 5.4, 8.2, 'azure', 1.2) + oval(71, 48.6, 2.2, 3, '#ffffff', 0) +
      // yoke, wing, halo
      path('M25 53Q22 73 31 74Q41 73 38 53', 'none', 6.8) + line('M25 53Q22 73 31 74Q41 73 38 53', '#ffc344', 3.8) +
      group('translate(31 52) scale(1.04)', wing) + oval(31, 52, 6, 6, 'gold', 2.2) + line('M28.5 50.5Q30 48.5 32 49', '#fffbd8', 1.5) +
      group('rotate(6 52 8)', '<ellipse cx="52" cy="7" rx="17" ry="5.6" fill="none" stroke="#140c1f" stroke-width="7.4"/><ellipse cx="52" cy="7" rx="17" ry="5.6" fill="none" stroke="#ffb92e" stroke-width="4"/>' + line('M36.5 5Q42 1.4 54 1.6', '#fff6b8', 1.5))) +
      star(90, 22, .8) + star(14, 88, .6);
  },
  build,
};
