// The Tune the Shop Plays: a lute with the shop's first music box still running inside it. The belly is a pear of walnut and
// burgundy staves; the sound hole is open on the brass cylinder, and the key at the tail turns with it (they are one shaft).
// Lute space: +Y runs up the neck from the fist, +Z is the side the strings are on, B is the middle of the belly. Everything
// hangs on the one pivot; pivot.children come in the order they are added: WOOD, GOLD (with the strings), WORKS, CLOTH, DANCE, BELL.
const D = Math.PI / 180, B = -.4, FACE = .05, HOLE = .094, AXLE = -.01, GRAIN = [1.3, .15, .15], STRING = '#fff0b4';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const STAGE = [0, .345, 0], HOOK = [-.15, .33, 0];      // where the dancers' stage and the bell hang, both by their own weight
// the pear, tail (f = 0) to neck (f = 180): [half width, height]
const pear = f => [.19 * Math.sin(f * D) * (1 + .34 * Math.cos(f * D)), B - .24 + .5 * (1 - Math.cos(f * D)) / 2];

function build(k) {
  const T = k.THREE, mix = k.mix;
  const GOLD = { surface: 'gold', part: 'motion' }, WORKS = { surface: 'gold', glow: .3, part: 'motion' }, CLOTH = { surface: 'cloth', part: 'motion' }, DANCE = { surface: 'bone', glow: .22, part: 'motion' }, BELL = { surface: 'gold', glow: .12, part: 'motion' };
  const gild = (lo = '#a84a0e', hi = '#ffd650') => (x, y, z, nx, ny, nz) => mix(lo, hi, .45 + nz * .32 + nx * .16 + ny * .14);
  // the wood is built GRAIN away from where it goes, only so that the knots of the texture fall where they look well
  const wood = (geo, o) => k.add(geo, { surface: 'timber', part: 'motion', ...o, at: (o.at || [0, 0, 0]).map((c, i) => c + GRAIN[i]), color: typeof o.color === 'function' ? (x, y, z, ...n) => o.color(x - GRAIN[0], y - GRAIN[1], z - GRAIN[2], ...n) : o.color });
  // rows of points -> a sheet; flip turns its face round
  const sheet = (rows, flip) => {
    const p = [], ix = [], n = rows[0].length; for (const r of rows) for (const q of r) p.push(...q);
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; ix.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };

  // ---- the bowl: staves of walnut and burgundy, one at a time so that each is flat
  const F = [0, 14, 30, 50, 72, 95, 118, 140, 158, 171], N = 9;
  const bowl = (f, a) => { const [w, y] = pear(f), deep = .112 * Math.pow(Math.sin(Math.max(f, 1) * D), .62); return [w * Math.cos(a), y, FACE - (FACE + deep) * Math.sin(a)]; };
  for (let s = 0; s < N; s++) wood(sheet(F.map(f => [bowl(f, s / N * Math.PI), bowl(f, (s + 1) / N * Math.PI)])), { color: (x, y, z, nx) => mix(s % 2 ? '#7c1030' : '#7a3514', s % 2 ? '#e03a56' : '#dd8436', .42 + nx * .4 + wave(-.2, .2, y - B) * .12) });

  // ---- the belly, painted like the finish it is named after: honey in the middle, burgundy at the edge
  const M = 32, edge = Array.from({ length: M + 1 }, (_, i) => { const u = i % M / M * 2, [w, y] = pear(u <= 1 ? u * 176 : (2 - u) * 176); return [(u <= 1 ? 1 : -1) * w, y]; });
  const belly = [0, .35, .7, 1].map(r => edge.map(([x, y]) => { const a = Math.atan2(y - B, x), hx = Math.cos(a) * HOLE, hy = B + Math.sin(a) * HOLE; return [hx + (x - hx) * r, hy + (y - hy) * r, FACE + .012 * (1 - r)]; }));
  const tint = r => (r < .4 ? mix('#ffd65e', '#ffa02c', r * 2.5) : mix('#ffa02c', '#8f1032', (r - .4) * 1.67));
  wood(sheet(belly, true), { color: (x, y, z) => tint(1 - (z - FACE) / .012) });
  // gold binding round the edge
  k.add(k.tube(Array.from({ length: 21 }, (_, i) => { const [w, y] = pear(4 + Math.abs(i - 10) * 16.6); return [Math.sign(i - 10) * w, y, FACE + .001]; }), .0105, 30, 4), { ...GOLD, color: gild() });
  // the hole: a dark throat, a fat gold ring and the rays
  wood(k.turn([[HOLE, 0], [HOLE - .006, -.07], [0, -.082]], 12).rotateX(90 * D), { at: [0, B, FACE + .012], color: (x, y, z) => mix('#3d0a1c', '#a02a2c', (z + .03) * 9) });
  k.add(k.ring(HOLE + .003, .012, 20, 4), { ...GOLD, at: [0, B, FACE + .014], color: gild() });
  { const p = []; for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * Math.PI * 2, len = i % 2 ? .024 : .044, r0 = HOLE + .009, P = (r, o, z) => [Math.cos(a) * r - Math.sin(a) * o, B + Math.sin(a) * r + Math.cos(a) * o, z];
      const tip = P(r0 + len, 0, FACE + .008), l = P(r0, .0155, FACE + .008), r = P(r0, -.0155, FACE + .008), top = P(r0, 0, FACE + .024); p.push(...top, ...tip, ...l, ...r, ...tip, ...top); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, { ...GOLD, color: gild('#e8891c', '#ffe884') }); }

  // ---- the works: cylinder, pins and key on the one shaft
  k.add(k.turn([[.03, -.096], [.077, -.093], [.077, -.08], [.071, -.077], [.071, .077], [.077, .08], [.077, .093], [.03, .096]], 14), { ...WORKS, at: [0, B, AXLE], color: (x, y, z) => Math.abs(y - B) > .078 ? '#ffd04e' : mix('#c4560e', '#ffb02e', .5 + .5 * Math.sin(Math.atan2(x, z - AXLE) * 3)) });
  const TUNE = [0, 2, 4, 5, 3, 1, 4, 2, 5, 0, 3, 1, 5, 4, 0, 2, 1, 3, 0, 5];      // the tune, a pin at a time
  TUNE.forEach((n, i) => k.add(new T.ConeGeometry(.0105, .017, 4, 1, true).rotateX(90 * D).translate(0, B - .055 + n * .022, .078).rotateY(i / TUNE.length * Math.PI * 4 + (i > 9 ? .3 : 0)), { ...WORKS, at: [0, 0, AXLE], color: '#fff8cc' }));
  k.add(k.turn([[.014, -.32], [.014, -.278], [.03, -.272], [.03, -.256], [.02, -.25]], 8), { ...WORKS, at: [0, B, AXLE], color: '#ffb932' });
  for (const s of [1, -1]) k.add(k.ring(.036, .0135, 11, 4), { ...WORKS, at: [s * .045, B - .328, AXLE], scale: [1.05, .92, 1.1], color: (x, y, z, nx, ny) => mix('#d8700e', '#ffd85e', .5 + ny * .5) });
  // the comb that plays it: teeth cut from one plate, long to short
  k.add(k.plate([[.1, -.07], [.1, .07], ...Array.from({ length: 6 }, (_, i) => { const y = .062 - i * .0225, l = .064 + i * .0022; return [[l, y], [l, y - .014], [.086, y - .016], [.086, y - .0205]]; }).flat()], .006, 0), { ...GOLD, at: [0, B, FACE + .018], rot: [0, 10, 0], color: x => mix('#8a3c12', '#ffc24a', (.1 - x) * 26) });

  // ---- bridge: four till keys, a string to each
  wood(k.box(.142, .024, .022, .005), { at: [0, B - .163, FACE + .012], color: (x, y, z) => mix('#3a0e1c', '#8a2438', (z - FACE) * 40) });
  const KEYS = ['#fff3d2', '#f0304a', '#fff3d2', '#f0304a'], xs = i => (i - 1.5) * .0335, xn = i => (i - 1.5) * .0125, TAIL = B - .15, NUT = .165;
  for (let i = 0; i < 4; i++) k.add(k.turn([[.017, 0], [.0155, .017], [0, .021]], 8).rotateX(90 * D), { ...CLOTH, at: [xs(i), B - .163, FACE + .024], color: (x, y, z) => (z < FACE + .03 ? '#c8751c' : KEYS[i]) });
  for (let i = 0; i < 4; i++) { const a = [xs(i), TAIL, .096], b = [xn(i), NUT, .043]; k.add(k.tube([a, [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * .5), b], .0036, 6, 3), { ...GOLD, color: STRING }); }

  // ---- neck: a haft for the fist, and the shop's ruler on the front of it
  wood(k.turn([[.052, -.2], [.0275, -.14], [.0235, 0], [.0245, .16], [.031, .175]], 9), { at: [0, 0, -.003], color: (x, y, z, nx, ny, nz) => mix('#6a1a1c', '#d87430', .45 + nx * .35 - nz * .15) });
  wood(k.box(.058, .36, .014, .003), { at: [0, -.012, .025], color: (x, y, z, nx, ny, nz) => (nz > .5 ? mix('#3a1c44', '#5c2c5a', (y + .2) * 2.4) : '#ffdf9c') });
  for (let i = 0; i < 7; i++) k.add(k.box(i % 2 ? .029 : .054, .0085, .006, 0), { ...GOLD, at: [i % 2 ? -.0125 : 0, .128 - i * .04, .033], color: '#ffc83e' });
  k.add(k.box(.064, .017, .022, 0), { ...GOLD, at: [0, NUT, .028], color: gild('#d8902c', '#fff2b8') });

  // ---- head: a little shop sign, four volume knobs
  k.add(k.plate([[-.028, .165], [.028, .165], [.056, .185], [.06, .274], [.038, .298], [.017, .312], [.013, .338], [-.013, .338], [-.017, .312], [-.038, .298], [-.06, .274], [-.056, .185]], .036, .008), { ...GOLD, color: gild() });
  wood(k.plate([[-.04, .192], [.04, .192], [.045, .268], [-.045, .268]], .045, .004), { color: (x, y, z, nx, ny, nz) => mix('#8a1230', '#ee3a58', wave(.19, .28, y) * .8 + nz * .15) });
  k.add(k.gem(.02), { ...GOLD, at: [0, .23, .023], scale: [1, 1.3, .6], color: gild('#f0a030', '#fff0a0') });
  for (const s of [1, -1]) for (const y of [.205, .256]) k.add(k.turn([[.011, 0], [.0245, .012], [.0225, .038], [.014, .04], [.012, .048], [0, .049]], 8).rotateZ(-90 * s * D), { ...GOLD, at: [s * .055, y, 0], color: (x, yy, z, nx, ny) => { const h = Math.abs(x) - .055; return h > .039 ? '#ffd24a' : h > .037 ? '#fff3cf' : h > .011 ? mix('#c9a06a', '#fff6e2', .5 + ny * .5) : '#b45a16'; } });
  // the door spring the bell hangs on
  k.add(k.tube([[-.03, .286, 0], [-.068, .312, 0], [-.108, .356, 0], [-.146, .366, 0], [-.166, .342, 0], HOOK], u => .0115 - .0035 * u, 9, 4), { ...GOLD, scale: [1, 1, 1.7], color: gild() });
  k.add(k.turn([[.018, .33], [.02, .337], [.011, .346], [.011, .352], [0, .356]], 7), { ...GOLD, color: gild() });

  // ---- the awning: nine stripes round the shoulders, with a scalloped edge
  const S = 9, WRAP = 84, lid = (q, v, off = 0) => { const a = q * WRAP * D, r = v * v * .25 + v * .75; return [Math.sin(a) * (.05 + .166 * r - off), B + .272 - .135 * v - off * .5, .014 + Math.cos(a) * (.068 + .1 * r - off)]; };
  for (let s = 0; s < S; s++) for (const back of [0, 1]) {
    const q = c => -1 + 2 * (s + c) / S, off = back * .005, red = s % 2 === 0, rows = (back ? [0, 1] : [0, .5, 1]).map(v => [0, .5, 1].map(c => lid(q(c), v, off)));
    for (const h of [.55, 1]) rows.push([0, .5, 1].map(c => { const p = lid(q(.5 + (c - .5) * (h === 1 ? .45 : .95)), 1, off); p[1] -= .052 * h * (c === .5 ? 1.05 : .93); return p; }));
    k.add(sheet(rows, back === 0), { ...CLOTH, color: (x, y) => { const v = (B + .272 - y) / .187; return red ? mix(back ? '#8c1026' : '#ff3a42', back ? '#5c0a1c' : '#cf0f2c', v) : mix(back ? '#e0b880' : '#fffbee', back ? '#a8743c' : '#ffe2a8', v); } });
  }
  k.add(k.tube(Array.from({ length: 9 }, (_, i) => lid(-1 + i / 4, .985, -.004)), .0075, 12, 3), { ...GOLD, color: gild() });
  k.add(k.tube(Array.from({ length: 7 }, (_, i) => lid(-1 + i / 3, .0, -.002)), .0105, 8, 3), { ...GOLD, color: gild() });
  // tail block, round the shaft
  k.add(k.turn([[.024, -.254], [.042, -.25], [.044, -.232], [.056, -.212]], 9), { ...GOLD, at: [0, B, AXLE], color: gild() });

  // ---- the stage and its two shoppers, who have been dancing since the first morning. Made at their own size, set down at BIG times it
  const BIG = 1.32, sy = STAGE[1], put = (g, o) => k.add(g, { ...DANCE, ...o, scale: BIG, at: o.at.map((c, i) => STAGE[i] + c * BIG), color: typeof o.color === 'function' ? (x, y, z, nx, ny, nz) => o.color(x / BIG, (y - sy) / BIG, z / BIG, nx, ny, nz) : o.color });
  put(k.turn([[.012, -.002], [.014, .014], [.05, .024], [.062, .03], [.06, .042], [0, .043]], 13), { at: [0, 0, 0], color: (x, y, z, nx, ny) => (ny > .8 ? '#c21f3c' : mix('#c8640e', '#ffd650', .5 + ny * .3 + y * 6)) });
  const who = (X, lady) => {
    const Y = .042;
    if (lady) { put(k.turn([[.031, 0], [.029, .011], [.017, .042], [.011, .056], [.017, .072], [.01, .086]], 8), { at: [X, Y, 0], color: (x, y) => { const h = y - Y; return h < .008 ? '#fff2cc' : h < .05 ? mix('#0a7f94', '#35dcd4', h * 18) : '#12a0a8'; } });
      put(k.turn([[.032, .098], [.032, .102], [.0145, .106], [.013, .118], [0, .12]], 8), { at: [X, Y, 0], rot: [0, 0, -4], color: (x, y) => (y - Y > .1035 && y - Y < .109 ? '#fffbe8' : '#ffbe2c') });
    } else { put(k.turn([[.013, 0], [.014, .03], [.021, .034], [.016, .055], [.02, .074], [.01, .087]], 8), { at: [X, Y, 0], color: (x, y) => (y - Y < .032 ? '#5b2a7e' : mix('#980f2c', '#ff4a5a', (y - Y - .03) * 16)) });
      put(k.turn([[.025, .106], [.025, .1095], [.0145, .1115], [.015, .1175], [.0178, .139], [0, .14]], 8), { at: [X, Y, 0], color: (x, y) => (y - Y > .11 && y - Y < .1125 ? '#ffce4e' : '#4a1f5c') }); }
    put(k.ball(.0175, 7, 5), { at: [X, Y + .097, 0], color: '#ffd0a0' });
  };
  who(.028, true); who(-.028, false);
  // hand in hand, and the shopping over her other arm
  for (const s of [1, -1]) put(k.tube([[-.014, .113, s * .013], [-.002, .112 + s * .008, s * .037], [.016, .113, s * .013]], .0066, 4, 3), { at: [0, 0, 0], color: x => (x < -.004 ? '#c41c3a' : x < .006 ? '#ffd0a0' : '#12a0a8') });
  put(k.turn([[.01, 0], [.016, .018], [0, .013]], 6), { at: [.054, .074, .004], color: '#ffa02a' }); put(k.ball(.009, 5, 3), { at: [.054, .094, .004], color: '#ff3a30' });

  // ---- the bell, on a coil
  { const [hx, hy, hz] = HOOK, coil = []; for (let i = 0; i <= 12; i++) { const u = i / 12, a = u * Math.PI * 4, r = .013 * Math.sin(Math.min(1, u * 5) * 1.57); coil.push([hx + Math.sin(a) * r, hy - u * .04, hz + Math.cos(a) * r]); }
    k.add(k.tube(coil, .004, 18, 3), { ...BELL, color: '#ffe08a' });
    k.add(k.turn([[.056, -.09], [.059, -.083], [.048, -.068], [.04, -.03], [.028, -.01], [0, 0]], 12), { ...BELL, at: [hx, hy - .037, hz], color: (x, y, z, nx, ny, nz) => mix('#c8640e', '#ffe06a', .4 + nz * .3 + ny * .35 + nx * .1) });
    k.add(k.turn([[0, -.066], [.054, -.089]], 12), { ...BELL, at: [hx, hy - .037, hz], color: '#7a300e' });
    k.add(k.ball(.017, 6, 4), { ...BELL, at: [hx, hy - .13, hz], color: '#ffc23c' }); }

  // ---- how it is held. The fist only has the neck: the belly of the lute goes to the belly of the player, and the neck slides
  // through his fingers, so it follows the arm through every pose. REST / PLAY: where the middle of it goes, in metres left,
  // forward and up of his spine bone; lean tips the strings up at him, in degrees.
  const REST = { at: [.05, .29, -.17], lean: 16 }, PLAY = { at: [-.05, .28, .17], lean: 32 };
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), to = new T.Vector3(), up = new T.Vector3(), m = new T.Matrix4(), n = new T.Matrix4(), q = new T.Quaternion();
  const hold = (pivot, cast, walk) => {
    pivot.quaternion.identity(); up.set(0, 1, 0);
    const node = pivot.parent, hand = node?.parent; if (!/^hand_/.test(hand?.name || '')) return;
    let man = hand; while (man && !man.userData.char) man = man.parent;
    const spine = man?.userData.char.inst?.getObjectByName('spine'); if (!spine) return;
    if (cast > .3) for (const f of man.userData.char.parts?.p_flyers || []) f.visible = false;      // that hand has strings to see to (chars.js shows them again)
    node.updateWorldMatrix(true, false); spine.updateWorldMatrix(true, false);
    m.copy(node.matrixWorld).invert().multiply(spine.matrixWorld);      // his spine, as the fist sees it
    const w = wave(0, 1, cast), run = clamp(walk) * (1 - w), a = [0, 1, 2].map(i => REST.at[i] + (PLAY.at[i] - REST.at[i]) * w), lean = (REST.lean + (PLAY.lean - REST.lean) * w) * D, h = node.scale.x;
    m.extractBasis(X, Y, Z); const s = 1 / X.length(); X.multiplyScalar(s); Y.multiplyScalar(-s); Z.multiplyScalar(s);      // left, forward, up
    to.setFromMatrixPosition(m).addScaledVector(X, a[0]).addScaledVector(Y, a[1] + .035 * run).addScaledVector(Z, a[2] + .065 * run);      // the middle of the lute
    up.copy(Z); Z.multiplyScalar(Math.sin(lean)).addScaledVector(Y, Math.cos(lean));      // the way the strings look
    Y.copy(to).negate(); const reach = Y.length(); Y.divideScalar(reach); to.addScaledVector(Y, reach - clamp(reach, .37, .52)); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
    pivot.quaternion.setFromRotationMatrix(n.makeBasis(X, Y, Z)); pivot.position.copy(to).addScaledVector(Y, -B);
    up.applyQuaternion(q.copy(pivot.quaternion).invert());      // which way is up, in lute space
  };
  const e = new T.Euler(), v = new T.Vector3(), r = new T.Quaternion(), YY = new T.Vector3(0, 1, 0);
  const about = (mesh, p, quat, s = 1) => { mesh.matrixAutoUpdate = false; mesh.matrix.compose(v.set(...p), quat, to.set(1, s, 1)).multiply(n.makeTranslation(-p[0], -p[1], -p[2])); mesh.matrixWorldNeedsUpdate = true; };
  const ready = gold => {      // the strings can shiver: every other one the other way, most in the middle
    const g = gold.geometry; if (!g.morphAttributes.position) {
      const p = g.attributes.position, c = g.attributes.color, tag = new T.Color(STRING), off = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) if (Math.abs(c.getX(i) - tag.r) + Math.abs(c.getY(i) - tag.g) + Math.abs(c.getZ(i) - tag.b) < 1e-4) { const u = clamp((p.getY(i) - TAIL) / (NUT - TAIL)); off[i * 3] = Math.sin(u * Math.PI) * .009 * (Math.round((p.getX(i) / (.0335 - .021 * u)) + 1.5) % 2 ? 1 : -1); }
      g.morphAttributes.position = [new T.BufferAttribute(off, 3)]; g.morphTargetsRelative = true; }
    gold.updateMorphTargets();
  };
  return { pivot: [0, 0, 0], animate({ t, walk, hit, cast, power, pivot }) {
    const [wooden, gold, works, , dance, bell] = pivot.children; wooden.position.set(-GRAIN[0], -GRAIN[1], -GRAIN[2]); if (!gold.morphTargetInfluences) ready(gold);
    hold(pivot, cast, walk);
    gold.morphTargetInfluences[0] = Math.sin(t * 71) * (.06 + power);
    q.setFromAxisAngle(YY, t * .9 + hit * 1.6); about(works, [0, B, AXLE], q);
    r.setFromUnitVectors(YY, up); q.setFromEuler(e.set(Math.sin(t * 1.7) * 3 * D, t * 1.1 + power * (t * 9 % (Math.PI * 2)), Math.sin(t * 1.3) * (3 + walk * 4) * D)); about(dance, STAGE, q.premultiply(r));
    q.setFromEuler(e.set((Math.sin(t * 1.9) * 5 + Math.sin(t * 21) * 26 * power) * D, 0, (Math.sin(t * 2.3) * 6 + Math.sin(t * 9) * walk * 9 + Math.sin(t * 24) * 34 * power) * D)); about(bell, HOOK, q.premultiply(r), 1 + .05 * Math.sin(t * 3.1) + .22 * power * Math.abs(Math.sin(t * 13)));
  } };
}

export default {
  id: 'sg_shop_tune', name: "The Tune the Shop Plays", base: 'lute', slot: 'instrument', cls: 'greeter',
  note: 'It has played since the first morning. There is no switch.',
  hold: { turn: 0, tilt: 0, grip: 'lute' }, sky: 'orchid',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, INK = '#140c1f', f1 = v => v.toFixed(1), pt = (a, r) => f1(50 + Math.cos(a) * r) + ' ' + f1(66 + Math.sin(a) * r);
    // the awning, a stripe at a time, each with its scallop
    const top = q => f1(50 + q * 9) + ' ' + f1(31 + q * q * 1.5), low = q => f1(50 + q * 32) + ' ' + f1(49 - q * q * 5), stripe = (i, n = 7) => { const a = i / n * 2 - 1, b = (i + 1) / n * 2 - 1, m = (a + b) / 2; return path('M' + top(a) + 'L' + low(a) + 'Q' + f1(50 + (a * .75 + m * .25) * 32) + ' ' + f1(59 - m * m * 5) + ' ' + f1(50 + m * 32) + ' ' + f1(58.500 - m * m * 5) + 'Q' + f1(50 + (b * .75 + m * .25) * 32) + ' ' + f1(59 - m * m * 5) + ' ' + low(b) + 'L' + top(b) + 'Z', i % 2 ? '#fff4d6' : '#f5283c', 1.7); };
    const knob = (x, y) => oval(x, y, 4.6, 4, '#fff0cf', 1.9) + oval(x + (x < 50 ? -2.2 : 2.2), y, 1.5, 2, '#f2a62c', 0);
    return group('translate(-3 5) rotate(35 50 50) translate(14 15.500) scale(.72)',
      // key
      path('M46 90H54V99H46Z', 'gold', 2.2) + repeat(2, i => { const x = i ? 60 : 40; return '<ellipse cx="' + x + '" cy="100.500" rx="7" ry="5.600" fill="none" stroke="' + INK + '" stroke-width="8.600"/>'; }) + repeat(2, i => { const x = i ? 60 : 40; return '<ellipse cx="' + x + '" cy="100.500" rx="7" ry="5.600" fill="none" stroke="#ffb92e" stroke-width="4.600"/>'; }) + line('M35 98Q38 95 42 96 M55 98Q58 95 62 96', '#fff6b8', 1.4) +
      // neck and head
      path('M44.500 12H55.500V34H44.500Z', '#4a2154', 2.6) + repeat(2, i => line('M46 ' + (22 + i * 5) + 'H54', '#ffc83e', 1.8)) +
      path('M38 0Q28 -10 20 -4Q14 1 17 7', 'none', 6.4) + line('M40 2Q28 -10 20.500 -4Q14.500 1 17 7', '#ffc344', 3) +
      group('translate(17 7) rotate(-30) scale(1.12)', path('M0 0Q7 1 7.500 9Q8 14 12 17.500H-12Q-8 14 -7.500 9Q-7 1 0 0Z', 'gold', 2.4) + oval(0, 19.500, 3.200, 2.800, '#ffb92e', 1.8) + line('M-3.500 5Q-5 9 -5.500 13', '#fffbd8', 1.7)) +
      // two shoppers, dancing on the end of it
      group('translate(51 -2.500) rotate(-35) scale(1.1)', path('M-13 -3H15L12 2H-10Z', '#d3223e', 2) + path('M4 -3Q8 -9 6 -14H11Q10 -9 15 -3Z', '#1fbcc0', 1.9) + path('M-10 -3 -9 -14H-1L-1 -3Z', '#f5384c', 1.9) + oval(8.500, -17, 3.500, 3.600, '#ffd3a2', 1.7) + oval(-5, -17, 3.500, 3.600, '#ffd3a2', 1.7) + path('M2.500 -18.500H14.500L11.500 -23H5.500Z', '#ffc93c', 1.6) + path('M-11 -18.500H1V-20.500H-1.500V-26.500H-8.500V-20.500H-11Z', '#54247a', 1.6) + line('M-1.500 -11.500 6 -11.500', INK, 3.400) + line('M-1.500 -11.500 6 -11.500', '#ffd3a2', 1.6)) +
      knob(36.500, 9) + knob(63.500, 9) + path('M40 -1H60L62 13 57 19H43L38 13Z', 'gold', 2.6) + path('M44 3H56V13H44Z', '#d01f40', 1.5) + face('M50 4 53.500 8 50 12 46.500 8Z', '#ffe27a') +
      // the belly: honey to burgundy, gold bound
      path('M50 33Q66 36 72 50Q80 66 72 80Q64 92 50 92Q36 92 28 80Q20 66 28 50Q34 36 50 33Z', 'gold', 3) + face('M50 36Q64 39 69 51Q76 66 69 78Q62 88 50 88Q38 88 31 78Q24 66 31 51Q36 39 50 36Z', '#b51f34') + face('M50 40Q61 42 66 53Q71 66 65 76Q59 84 50 84Q41 84 35 76Q29 66 34 53Q39 42 50 40Z', '#f57a22') + oval(50, 66, 17, 16, '#ffb43a', 0) +
      // sunburst, hole, cylinder
      path(repeat(14, i => { const a = (i + .5) / 14 * Math.PI * 2, s = Math.PI / 14; return (i ? 'L' : 'M') + pt(a - s, 12) + 'L' + pt(a, i % 2 ? 17 : 20.5); }) + 'Z', '#ffd34a', 1.5) + oval(50, 66, 12.6, 12.6, 'gold', 1.8) + oval(50, 66, 9.8, 9.8, '#5a0f22', 1.4) + face('M42.500 60Q50 53.500 57.500 60V72Q50 78.500 42.500 72Z', '#ffa526') + face('M52 57Q56 58 57.500 60V72Q55 74.500 52 75Z', '#d8660f') +
      repeat(6, i => oval([45, 50, 55, 47, 53, 49][i], [61, 59.5, 64, 67.5, 70, 73][i], 1.3, 1.3, '#fffbe0', 0)) +
      // strings and till keys
      line('M44 40V82 M48 40V82 M52 40V82 M56 40V82', '#fff3bc', 1.1) + path('M39 80H61V85H39Z', '#5a1026', 1.4) + repeat(4, i => oval(42.4 + i * 5, 82, 2.4, 2.4, i % 2 ? '#ff3a4e' : '#fff3d6', 1.2)) +
      repeat(7, i => stripe(i)) + line('M18.500 44.500Q50 54 81.500 44.500', INK, 4.4) + line('M18.500 44.500Q50 54 81.500 44.500', '#ffc344', 2.4) + path('M40 28.500Q50 26.500 60 28.500L60.500 33.500Q50 31.500 39.500 33.500Z', 'gold', 2)) +
      star(20, 20, .85) + star(86, 80, .8);
  },
  build,
};
