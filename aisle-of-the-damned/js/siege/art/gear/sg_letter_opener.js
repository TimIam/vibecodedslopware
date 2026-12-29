// The Letter Opener: the shop's first postmaster, an owl in a burgundy cap, sits where the guard should be with a letter in
// his beak. His wings are the post he has not delivered yet, the blade stands in his cap, and the pommel is his wax seal.
// The owl is drawn at one size and put on the haft at another: B times bigger, standing on the perch at y = FOOT.
const HEAD = [0, .247, 0], EYE = [.037, .252, .054], WING = [.05, .165, -.012], B = 1.18, FOOT = .09, big = ([x, y, z]) => [x * B, FOOT + (y - FOOT) * B, z * B];
const UP = 15;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TEAL = ['#034a5c', '#059a96', '#6cf0d4'], WINE = ['#4a0626', '#a00c38', '#f04a62'], GOLD = ['#a8520c', '#f7b52c', '#fff3b8'];

// The blade, root to tip: [y, half width, half thickness]
const LEAF = [[.389, .028, .018], [.412, .04, .024], [.435, .07, .029], [.463, .092, .032], [.503, .104, .034], [.543, .101, .033], [.583, .089, .029], [.625, .069, .024], [.67, .045, .018], [.71, .023, .011], [.748, .001, .002]];

function build(k) {
  const T = k.THREE, mix = k.mix, D = Math.PI / 180;
  const ramp = (c, t) => t < .5 ? mix(c[0], c[1], t * 2) : mix(c[1], c[2], t * 2 - 1);
  const skin = (tris, cols, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(), 3)); g.computeVertexNormals(); let n = 0; k.add(g, { ...o, color: () => cols[n++] }); };
  // a part of the owl: coloured in its own space, then placed by a matrix; s = -1 mirrors it to the other side
  const OWL = new T.Matrix4().makeTranslation(0, FOOT * (1 - B), 0).multiply(new T.Matrix4().makeScale(B, B, B));
  const put = (geo, m, s, o, paint) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, q = g.attributes.normal, cols = [];
    for (let i = 0; i < p.count; i++) cols.push(typeof paint === 'function' ? paint(p.getX(i), p.getY(i), p.getZ(i), q.getX(i), q.getY(i), q.getZ(i)) : paint);
    if (s < 0) for (let i = 0; i < cols.length; i += 3) [cols[i + 1], cols[i + 2]] = [cols[i + 2], cols[i + 1]];
    g.applyMatrix4(OWL.clone().multiply(m)); let n = 0; k.add(g, { ...o, scale: [s, 1, 1], color: () => cols[n++] });
  };
  const place = (at, rot = [0, 0, 0], order = 'XYZ', scale = 1) => new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(rot[0] * D, rot[1] * D, rot[2] * D, order)), new T.Vector3(scale, scale, scale));

  const dome = (r, h, n, top = .7) => { const a = new T.CylinderGeometry(r * top, r, h * .65, n, 1, true).translate(0, h * .325, 0), b = new T.ConeGeometry(r * top, h * .35, n, 1, true).translate(0, h * .825, 0); const g = new T.BufferGeometry(), l = [a.toNonIndexed(), b.toNonIndexed()]; for (const [q, w] of [['position', 3], ['normal', 3]]) g.setAttribute(q, new T.Float32BufferAttribute([...l[0].attributes[q].array, ...l[1].attributes[q].array], w)); return g; };
  const METAL = { surface: 'gold' }, BODY = {}, FACE = { part: 'motion' }, LID = { surface: 'chitin', part: 'motion' };
  const shine = (cy, r) => (x, y, z, nx, ny) => ramp(GOLD, .45 + (y - cy) / r * .28 + ny * .25);

  // ---- the blade: mother-of-pearl, a gold edge all round and a gold spine
  const pearl = (x, y) => { const a = Math.sin(y * 26 + x * 30), b = Math.sin(y * 17 - x * 44 + 1.6); return mix(mix(mix('#fff4e2', '#ffb6dc', Math.max(0, a) * .75), '#7fe9ec', Math.max(0, b) * .75), '#ffffff', wave(.6, .75, y) * .5); };
  const rows = []; LEAF.forEach((p, i) => { rows.push(p); if (i > 2 && i < 5) rows.push(p.map((v, j) => (v + LEAF[i + 1][j]) / 2)); });
  const P = [[], []], E = [[], []], quad = (o, v, c) => { for (const i of [0, 1, 2, 0, 2, 3]) { o[0].push(v[i]); o[1].push(c[i]); } };
  for (const f of [1, -1]) for (const s of [1, -1]) for (let i = 0; i < rows.length - 1; i++) {
    const at = ([y, w, t], u, z) => [s * w * u, y, f * t * z], a = rows[i], b = rows[i + 1], in_ = r => Math.max(0, 1 - .013 / r[1]);
    const strip = (o, ua, za, ub, zb, col) => { const v = [at(a, ua(a), za), at(a, ub(a), zb), at(b, ub(b), zb), at(b, ua(b), za)], c = v.map(col); s * f > 0 ? quad(o, v, c) : quad(o, [v[0], v[3], v[2], v[1]], [c[0], c[3], c[2], c[1]]); };
    strip(P, r => Math.min(in_(r), .009 / r[1]), 1, r => in_(r) * .55, .74, p => pearl(...p));
    strip(P, r => in_(r) * .55, .74, in_, .36, p => pearl(p[0] * 1.3, p[1]));
    strip(E, in_, .4, () => 1, 0, p => ramp(GOLD, Math.abs(p[2]) < .003 ? .9 : .55));
    strip(E, () => 0, 1.3, r => Math.min(1, .009 / r[1]), .96, p => ramp(GOLD, Math.abs(p[0]) < .001 ? 1 : .5));
  }
  skin(P[0], P[1], BODY); skin(E[0], E[1], METAL);
  for (const f of [1, -1]) {
    // a teal stone where the blade is broadest, in a gold setting with two leaves
    k.add(k.turn([[.032, 0], [.03, .008], [.022, .011], [.02, .006]], 9), { ...METAL, at: [0, .507, f * .029], rot: [f * 90, 0, 0], color: shine(.507, .034) });
    k.add(k.turn([[.021, 0], [.016, .009], [0, .013]], 8), { ...BODY, at: [0, .507, f * .035], rot: [f * 90, 0, 0], color: (x, y) => ramp(TEAL, .55 + (y - .507) * 18 - x * 10) });
    for (const s of [1, -1]) k.add(k.tube([[.004 * s, .412, f * .028], [.034 * s, .431, f * .027], [.054 * s, .465, f * .025], [.04 * s, .485, f * .028], [.029 * s, .468, f * .029]], u => .0075 * (1.15 - u * .5), 5, 4), { ...METAL, color: shine(.446, .04) });
  }
  k.add(k.turn([[.042, .335], [.048, .364], [.05, .378], [.036, .386], [.044, .398], [.042, .41], [.022, .416]], 10), { ...METAL, scale: [1, 1, .8], color: shine(.392, .03) });

  // ---- the grip: walnut, a gold wire round it; the pommel: a wax seal, still wet
  k.add(k.turn([[.02, -.115], [.0245, -.08], [.026, -.02], [.0235, .04], [.022, .085]], 10), { ...BODY, color: (x, y, z) => mix('#4a1d12', '#b4602c', .5 + .5 * Math.sin(y * 60 + Math.atan2(z, x) * 2)) });
  { const c = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI * 5; c.push([Math.cos(a) * .0245, -.095 + i / 26 * .175, Math.sin(a) * .0245]); } k.add(k.tube(c, .0045, 25, 3), { ...METAL, color: GOLD[1] }); }
  k.add(k.turn([[.022, -.1], [.033, -.108], [.033, -.118], [.022, -.126], [.026, -.14], [.05, -.152], [.052, -.166], [.044, -.168]], 12), { ...METAL, color: shine(-.135, .035) });
  { const g = k.turn([[0, -.204], [.034, -.202], [.056, -.19], [.06, -.178], [.05, -.166], [.03, -.162]], 11); k.bend(g, v => { const a = Math.atan2(v.z, v.x), q = 1 + .13 * Math.sin(a * 3 + .6) + .07 * Math.sin(a * 5); v.x *= q; v.z *= q; if (v.y < -.185) v.y -= .014 * Math.max(0, Math.sin(a * 3 + .6)); }); k.add(g, { ...BODY, color: (x, y, z, nx, ny) => ramp(WINE, .5 + (y + .182) * 14 + ny * .2) }); }

  // ---- the perch: a gold bar with curled ends, and his feet on it
  k.add(k.tube([[-.105, .142, .012], [-.125, .118, .012], [-.105, .096, .008], [-.055, .092, 0], [0, .098, 0], [.055, .092, 0], [.105, .096, .008], [.125, .118, .012], [.105, .142, .012]], u => .0125 + .006 * Math.sin(u * Math.PI), 14, 5), { ...METAL, color: shine(.105, .03) });
  for (const s of [1, -1]) {
    k.add(k.ball(.0165, 7, 5), { ...METAL, at: [.102 * s, .143, .012], color: shine(.143, .015) });
    for (const x of [-.014, 0, .014]) k.add(k.tube([[s * .03 + x * .6, .116, .03], [s * .03 + x, .112, .04], [s * .03 + x * 1.15, .09, .033]], u => .0105 * (1.1 - u * .75), 3, 4), { ...METAL, color: shine(.1, .02) });
  }

  // ---- the postmaster: a round teal body, cream bib in scallops, feathers down his back
  put(k.turn([[.02, .092], [.05, .102], [.068, .13], [.07, .16], [.06, .19], [.045, .215]], 12).scale(1, 1, .92), place([0, 0, 0]), 1, BODY, (x, y, z, nx, ny, nz) => nz > .55 ? mix('#e8b57c', '#fff4d8', wave(.1, .18, y)) : ramp(TEAL, .28 + (y - .1) * 3 + nx * nx * .15));
  const scale_ = (a, y, r, rz, col) => put(dome(r, .01, 7, .8), place([Math.sin(a * D) * rz, y, Math.cos(a * D) * rz * .92], [82, a, 0], 'YXZ'), 1, BODY, col);
  for (const [y, n, r] of [[.185, 4, .058], [.156, 5, .068], [.127, 4, .066]]) for (let i = 0; i < n; i++) scale_(180 + (i - (n - 1) / 2) * 36, y, .022, r, (x, yy, z) => ramp(TEAL, .45 + (yy > .004 ? .25 : 0) - z * 16));
  for (const [y, n, r] of [[.142, 2, .067], [.118, 3, .063]]) for (let i = 0; i < n; i++) scale_((i - (n - 1) / 2) * 30, y, .016, r, (x, yy, z) => mix('#e0a266', '#fffaf0', .6 - z * 30));

  // ---- the letters: a fan of them on each side for wings (motion meshes 2 and 3: his left, his right)
  const letter = (m, s, o, L, W, rim, wax) => {
    const H = W / 2, page = (x, y) => mix('#e2a566', '#fff8e2', .3 + x / L * .55 + y / W * .7);
    const slab = (x0, y0, w, h, d, col) => put(new T.BoxGeometry(w, h, d).translate(x0 + w / 2, y0 + h / 2, 0), m, s, o, col);
    slab(0, -H, L, W, .01, (x, y) => ramp(rim, .3 + x / L * .4)); slab(.007, -H + .007, L - .014, W - .014, .0145, page);
    for (const f of [1, -1]) {
      // the flap lies on a darker one, which draws its line
      put(k.plate([[.004, H - .003], [L / 2, -H * .38], [L - .004, H - .003]], .004, 0).translate(0, 0, f * .0068), m, s, o, '#a8602e');
      put(k.plate([[.012, H - .003], [L / 2, -H * .2], [L - .012, H - .003]], .005, 0).translate(0, 0, f * .0085), m, s, o, (x, y) => mix('#f2c48a', '#fffdf2', wave(-H * .2, H, y)));
      put(dome(W * wax, .006, 7).rotateX(f * Math.PI / 2).translate(L / 2, -H * .14, f * .0105), m, s, o, (x, y, z) => ramp(WINE, .5 + (y + H * .14) * 14 + Math.abs(z) * 8));
    }
  };
  for (const s of [1, -1]) {
    const o = { surface: 'rubber', glow: s > 0 ? 0 : 1e-4, part: 'motion' };      // the tiny glow only keeps the two apart
    for (const [a, L, W, z] of [[60, .165, .1, -.028], [27, .185, .1, -.004], [-6, .155, .094, .02]])
      letter(place(WING, [0, 24, 0], 'YXZ').multiply(place([0, 0, z], [0, 0, a])).multiply(place([.012, 0, 0])), s, o, L, W, TEAL, .17);
  }

  // ---- his head (motion mesh 0) turns about the blade; everything on it is one mesh
  // he looks up a little (UP degrees), so the cap does not hide his face when the dagger leans forward in the hand
  const lift = place(HEAD).multiply(place([0, 0, 0], [-UP, 0, 0])).multiply(place(HEAD.map(v => -v))), on = (geo, at, rot, col, s = 1) => put(geo, lift.clone().multiply(place(at, rot, 'YXZ')), s, FACE, col);
  on(k.turn([[.03, -.07], [.066, -.056], [.087, -.02], [.09, .008], [.082, .035], [.066, .052]], 12).scale(1, 1, .88), HEAD, [0, 0, 0], (x, y, z) => ramp(TEAL, .36 + y * 4 + (z > .05 ? .1 : 0)));
  for (const s of [1, -1]) {
    on(k.turn([[.05, -.03], [.055, -.004], [.05, .006], [.034, .002]], 12), [EYE[0] + .003, EYE[1] - .004, EYE[2] - .002], [84, 20, 0], (x, y, z) => y < -.01 ? '#e09a50' : mix('#ffc98a', '#fffaf0', wave(.028, .05, Math.hypot(x, z))), s);
    on(new T.SphereGeometry(.031, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), EYE, [90, 0, 0], '#fff8e0', s);
    on(dome(.024, .006, 12, .85), [EYE[0] + .002, EYE[1], EYE[2] + .0225], [90, 4, 0], (x, y, z) => mix('#ffdf3a', '#f26a00', wave(.004, .024, Math.hypot(x, z)) - z * 10), s);
    on(dome(.0135, .004, 9, .8), [EYE[0] + .001, EYE[1], EYE[2] + .0275], [90, 4, 0], '#1a0720', s);
    on(k.gem(.0062).scale(1, 1, .5), [EYE[0] * s + .006, EYE[1] + .008, EYE[2] + .031], [0, 0, 0], '#ffffff');
    // ears, out from under the cap
    on(k.bend(k.rod(.024, .075, 6, .001), v => { v.z *= .6; v.x += (v.y + .037) ** 2 * 3; }), [.078, .315, -.004], [0, 0, -38], (x, y) => ramp(TEAL, .3 + (y + .037) * 9), s);
  }
  on(k.bend(k.rod(.017, .046, 6, .002), v => { v.z *= .9; }), [0, .222, .083], [152, 0, 0], (x, y) => ramp(GOLD, .3 + (.023 - y) * 14));
  // the cap: burgundy, a gold band, a dark peak and a gold post horn
  on(k.turn([[.07, .036], [.076, .04], [.076, .056], [.088, .076], [.086, .088], [0, .1]], 12), HEAD, [0, 0, 0], (x, y, z) => y < .058 ? ramp(GOLD, .5 + (y - .047) * 25) : ramp(WINE, .22 + (y - .056) * 9));
  { const a = [], b = []; for (let i = 0; i <= 8; i++) { const t = (-62 + i * 15.5) * D; a.push([Math.sin(t) * .072, Math.cos(t) * .072]); b.unshift([Math.sin(t) * .09, Math.cos(t) * .072 + .036 * Math.cos(t * 1.25) ** .7]); }
    on(k.bend(k.plate([...a, ...b], .009, .003), v => { v.z += (v.y - .06) * .3; }), [0, HEAD[1] + .04, 0], [90, 0, 0], (x, y) => ramp(WINE, y > .1 ? .5 : .05)); }
  on(dome(.019, .012, 8, .6), [0, .32, .078], [68, 0, 0], (x, y, z) => ramp(GOLD, .45 - z * 22 + y * 14));
  // the letter in his beak, sealed
  { const L = .118, W = .078, m = place([-L / 2, .187, .104], [-12, 0, 0], 'YXZ'); letter(m, 1, FACE, L, W, WINE, .24); }

  // ---- his eyelids (motion mesh 1): two half shells that roll down over the eyes
  for (const s of [1, -1]) put(new T.SphereGeometry(.0385, 10, 4, 0, Math.PI * 2, 0, Math.PI * .5), place(new T.Vector3(...EYE).applyMatrix4(lift).toArray()), s, LID, (x, y) => ramp(TEAL, y < .003 ? .1 : .5 + y * 12));

  const head0 = big(HEAD), eye0 = big(new T.Vector3(...EYE).applyMatrix4(lift).toArray()), wing0 = big(WING);
  return { pivot: head0, animate({ t, walk, hit, power, pivot }) {
    const [left, right, head, lids] = pivot.children;
    const about = (m, c) => m.position.set(c[0] - head0[0], c[1] - head0[1], c[2] - head0[2]).sub(new T.Vector3(...c).applyQuaternion(m.quaternion));
    // he looks from side to side in an owl's jerks, tired; on a hit his eyes fly open and his head goes all the way round
    const look = wave(-.3, -.1, Math.sin(t * .8)) + wave(.1, .3, Math.sin(t * .8)) - 1, y = look * .42 * (1 - power) + wave(.1, 1, hit) * Math.PI * 2;
    head.rotation.set(0, y, 0); about(head, head0);
    const beat = t % 3.7, blink = Math.max(0, 1 - Math.abs(beat - .15) / .13), roll = (-.3 + .1 * Math.sin(t * .5)) * (1 - power) - 1.35 * power;
    lids.quaternion.copy(head.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-UP * D + roll + (1.15 - roll) * blink * (1 - power), 0, 0)));
    lids.position.set(0, eye0[1] - head0[1], eye0[2]).applyQuaternion(head.quaternion).sub(new T.Vector3(0, eye0[1], eye0[2]).applyQuaternion(lids.quaternion));
    // the wings breathe, ruffle on a walk and are thrown up on a hit
    const flap = .05 * Math.sin(t * 1.9) + walk * .09 * Math.sin(t * 11) + power * (.2 + .1 * Math.sin(t * 26));
    [left, right].forEach((w, i) => { const s = i ? -1 : 1; w.rotation.set(0, s * (.07 * Math.sin(t * 1.9 + 1) - power * .25), s * flap); about(w, [wing0[0] * s, wing0[1], wing0[2]]); });
  } };
}

export default {
  id: 'sg_letter_opener', name: 'The Letter Opener', base: 'dagger', slot: 'main_hand', cls: 'shoplifter',
  note: 'Everything is delivered eventually. This one is for you.',
  hold: { turn: 14, tilt: 5 }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, star, mirror, group } = K, wine = '#a50d3a', teal = '#0aa79c';
    const letter = (at, w, h, rim, wax) => group(at, path(`M0 0H${w}V${h}H0Z`, rim, 2.6) + face(`M2 2H${w - 2}V${h - 2}H2Z`, '#fff0cf') + face(`M2 ${h - 2}H${w - 2}V${h * .62}L${w / 2} ${h * .8}Z`, '#f0c48c') + line(`M2 2 ${w / 2} ${h * .56} ${w - 2} 2`, '#8a4a20', 1.8) + oval(w / 2, h * .56, wax, wax, wine, 1.3));
    return group('translate(5.5 9.5) scale(.86) rotate(16 50 50)',
      // wings of letters
      mirror(letter('translate(63 53) rotate(-46)', 29, 18, teal, 3.2) + letter('translate(65 60) rotate(-10)', 30, 18, teal, 3.2)) +
      // grip and wax seal
      path('M45.5 80H54.5L55 92H45Z', '#94481f', 2.4) + line('M46 87 54 83 M46 91.5 54 87.5', '#ffc94a', 1.6) + path('M42 90H58L60 94H40Z', 'gold', 2) + path('M38 94H62Q66 99 60 101 57 105 52 101.5 46 105 42 101 34 100 38 94Z', wine, 2.4) + face('M41 95.5H54Q48 98 41 98Z', '#ff6a7c') +
      // blade
      path('M50 -8Q66 12 64 24 62 33 54 38H46Q38 33 36 24 34 12 50 -8Z', 'gold', 3) + face('M48.6 1V35Q41 31 39.5 23.5 39 14 48.6 1Z', '#ffe9f4') + face('M51.4 1V35Q59 31 60.5 23.5 61 14 51.4 1Z', '#9fe9ee') + face('M48.6 9V24L41 27Q39 18 48.6 9Z', '#ffb9dc') + face('M51.4 1V14L59 17Q57 9 51.4 1Z', '#fff8ea') + oval(50, 27, 4.6, 4.6, 'gold', 1.6) + oval(50, 27, 2.5, 2.5, teal, .8) +
      // owl
      mirror(path('M66 50 78 40 73 58Z', teal, 2.4)) + path('M50 44Q73 44 73 61 73 82 50 84 27 82 27 61 27 44 50 44Z', '#078a8c', 3) + face('M34 74Q50 86 66 74L62 80Q50 85 38 80Z', '#034a5c') +
      mirror(oval(61, 60, 11.6, 11.6, '#fff1d6', 1.6) + oval(60, 60, 8, 8, '#ff9a1f', 1.6) + oval(59.4, 60.4, 4.7, 5, '#1a0720', 0) + face('M51 55Q60 47.5 69.5 56L68 59Q60 53 52 58.5Z', '#056a74')) + oval(43, 58.4, 1.6, 1.6, '#fff', 0) + oval(61.8, 58.4, 1.6, 1.6, '#fff', 0) +
      // cap
      path('M31 44Q50 39 69 44V52Q50 46 31 52Z', 'gold', 2.2) + path('M25 36Q50 27 75 36 76 43 69 45 50 40 31 45 24 43 25 36Z', wine, 2.8) + face('M28 36.6Q50 29.6 66 34 48 33 30 40Z', '#f25a70') + path('M35 50.5Q50 44.5 65 50.5 60 55.5 50 54 40 55.5 35 50.5Z', '#6a062a', 2) + oval(50, 44.4, 3.4, 3.4, 'gold', 1.4) +
      // the letter in his beak
      letter('translate(35.5 69) rotate(-2)', 29, 18, wine, 4) + path('M46.2 60Q50 57.5 53.8 60L50 73Z', 'gold', 2)) + star(15, 20, .8) + star(86, 84, .55);
  },
  build,
};
