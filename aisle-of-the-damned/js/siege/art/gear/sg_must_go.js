// Everything Must Go: a starburst sale sign with a ground steel edge, wearing the Vice President's collar and tie. On top, over a
// fan, stands the one idea he has: an inflatable tube man. The big points reach to -x, away from the hero.
// The tube man, the tie and the price tag are one cloth mesh, posed by morph targets tied on the first time a copy moves.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SKIN = 'rubber', PI = Math.PI, TAU = PI * 2, N = 14;                                    // points of the burst
const lean = y => -.165 * wave(.12, .42, y) - .045 * wave(-.2, -.62, y), reach = y => .075 * wave(.12, .42, y);      // the head stands off, clear of hat and helm
const C = [-.115, .625];                                                     // the middle of the sign, on a straight haft

// ---- the tube man: drawn standing straight at the origin, arms out along x, then put in a pose
const TALL = .36, SHOULDER = .185, ARM = .20, WIDE = .062;
const REST = { sway: .10, wave: .2, L: [.35, .4], R: [.35, .4], tall: 1, fwd: 0 };
const pose = p => {
  const STEPS = 24, at = [[0, 0]], th = s => p.sway * s * 1.6 + p.wave * Math.sin(s * TAU * .95) * (.35 + .65 * s);
  for (let i = 0; i < STEPS; i++) { const a = th((i + .5) / STEPS), d = TALL * p.tall / STEPS; at.push([at[i][0] - Math.sin(a) * d, at[i][1] + Math.cos(a) * d]); }
  const body = (x, y, z) => {
    const s = y / TALL, q = Math.min(1, Math.max(0, s)), f = Math.min(STEPS - 1e-6, q * STEPS), i = Math.floor(f), u = f - i, a = th(q), c = Math.cos(a), n = Math.sin(a), over = (s - q) * TALL;
    return [at[i][0] + (at[i + 1][0] - at[i][0]) * u + x * c - over * n, at[i][1] + (at[i + 1][1] - at[i][1]) * u + x * n + over * c, z + p.fwd * q * q];
  };
  return (tag, x, y, z) => {
    if (tag === 'body') return body(x, y, z);
    const s = tag === 'L' ? 1 : -1, [a0, a1] = p[tag], d = x * s, n = 8; let px = 0, py = 0;      // x: how far down the sleeve, y across it
    const an = u => a0 + a1 * Math.sin(u * 4.2) * (.4 + u); for (let i = 0; i < n; i++) { const a = an((i + .5) / n * Math.min(1.35, d / ARM)); px += Math.cos(a) * d / n; py += Math.sin(a) * d / n; }
    const a = an(d / ARM), q = th(SHOULDER / TALL), c = Math.cos(q), m = Math.sin(q), o = body(0, SHOULDER, z), X = s * (WIDE * .42 + px - y * Math.sin(a)), Y = py + y * Math.cos(a); return [o[0] + X * c - Y * m, o[1] + X * m + Y * c, o[2]];
  };
};
// Each bend is a pose either side of rest. Two morphs, driven by w and w * w, pass through all three, so nothing swells or shrinks on the way.
const SWING = 1.2, BENDS = [[{ sway: -.55 }, { sway: .75 }], [{ wave: -.75 }, { wave: 1.15 }], [{ L: [REST.L[0] - SWING, .9] }, { L: [REST.L[0] + SWING, -.3] }], [{ R: [REST.R[0] - SWING, .9] }, { R: [REST.R[0] + SWING, -.3] }]];

function build(kit) {
  const T = kit.THREE, mix = kit.mix, D = PI / 180, moving = [];
  const slim = g => { const p = g.attributes.position, ix = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i), keep = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();      // a lathe closes on its axis with empty triangles
    for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); if (b.sub(a).cross(c.sub(a)).length() > 1e-9) keep.push(ix[i], ix[i + 1], ix[i + 2]); }
    g.setIndex(keep); return g; };
  const place = (geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }) => {
    const g = geo.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale]; if (!g.attributes.normal) g.computeVertexNormals();
    return slim(g).applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(rot[0] * D, rot[1] * D, rot[2] * D)), new T.Vector3(...s)));
  };
  // drawn on a straight haft, then leaned; colours are asked on the straight one. rigid: move it whole (the sign and all on it)
  const add = (geo, { at, rot, scale, color, rigid, ...o }) => {
    const g = place(geo, { at, rot, scale }), p = g.attributes.position, L = y => rigid ? lean(1) : lean(y), R = y => rigid ? reach(1) : reach(y);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + L(y)); p.setZ(i, p.getZ(i) + R(y)); }
    kit.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, ...n) => color(x - L(y), y, z - R(y), ...n) : color });
  };
  // triangles, each corner with its own colour
  const soup = () => { const p = [], c = []; return { p, tri(...v) { for (const q of v) { p.push(q[0], q[1], q[2]); c.push(q[3]); } }, quad(a, b, d, e) { this.tri(a, b, d); this.tri(a, d, e); },
    done(o) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); let i = 0; add(g, { ...o, color: () => c[i++] }); } }; };

  // ---- the sign, as rings of [radius at a point, radius in a valley, height at a point, height in a valley, colour, colour]
  const burst = (rings, o, half = 0) => { const s = soup();
    for (const f of [1, -1]) for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N * 2; i++) {
      const spot = (q, j) => { const [rt, rv, zt, zv, ct, cv] = rings[q], a = (j + half) / (N * 2) * TAU + PI, tip = j % 2 === 0, w = (1 - Math.cos(a)) / 2, R = tip ? rt : rv, d = typeof R === 'function' ? R(w) : R; return [C[0] + Math.cos(a) * d, C[1] + Math.sin(a) * d, f * (tip ? zt : zv), tip ? ct : cv]; };
      const a = spot(r, i), b = spot(r, i + 1), c = spot(r + 1, i + 1), d = spot(r + 1, i);      // outer pair, inner pair
      const A = i % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const [x, y, z] of A) { if (Math.hypot(y[0] - z[0], y[1] - z[1]) < 1e-6) continue; f > 0 ? s.tri(x, y, z) : s.tri(x, z, y); }
    }
    s.done({ rigid: true, ...o }); };
  const big = w => Math.pow(w, 2.2);
  burst([
    [w => .352 + .135 * big(w), w => .285 + .06 * big(w), .0008, .0008, '#ffffff', '#ffffff'],
    [w => .325 + .10 * big(w), w => .268 + .045 * big(w), .017, .009, '#b4cdec', '#7f9ccb'],
    [.235, .235, .034, .014, '#4c6896', '#2b3d6c'],
  ], { surface: 'iron' });
  burst([
    [.332, .262, .004, .002, '#c4560a', '#a03c08'], [.327, .259, .040, .030, '#fff6a8', '#ffb02a'], [.312, .250, .050, .037, '#ffe94a', '#ffc021'], [.200, .200, .062, .052, '#ffc81e', '#ff9410'],
  ], { surface: SKIN });
  burst([
    [.246, .214, .046, .042, '#7c0526', '#7c0526'], [.243, .211, .070, .066, '#ff7a55', '#e8203a'], [.229, .200, .079, .075, '#ff3a24', '#d8122c'], [0, 0, .087, .087, '#d8122c', '#d8122c'],
  ], { surface: SKIN }, 1);
  for (const f of [1, -1]) {
    // the picture of a percentage: round, stroke, round
    const pct = (g, w, z, color) => { for (const s of [1, -1]) add(g.o, { surface: SKIN, rigid: true, at: [C[0] - f * s * .098, C[1] + s * .080, f * z], rot: [f * 90, 0, 0], color });
      add(g.s, { surface: SKIN, rigid: true, at: [C[0], C[1], f * (z + .004)], rot: [0, 0, -f * 38], color }); };
    pct({ o: kit.turn([[.073, 0], [0, .005]], 12), s: kit.box(.076, .36, .018, 0) }, 1, .083, '#5c0428');
    pct({ o: kit.turn([[.063, 0], [.058, .024], [.031, .024], [.024, .004]], 12), s: kit.box(.054, .335, .048, .010) }, 1, .086, (x, y, z) => Math.abs(z) < .0935 && Math.hypot(Math.abs(x - C[0]) - .098, Math.abs(y - C[1]) - .080) < .032 ? '#5c0428' : mix('#ffd98a', '#ffffff', .72 + (y - C[1]) * 2.4));
    // lamps on the points
    for (let i = 0; i < N; i++) { const a = i / N * TAU + PI; add(kit.turn([[.0175, 0], [.0135, .013], [0, .019]], 5), { glow: .9, rigid: true, at: [C[0] + Math.cos(a) * .272, C[1] + Math.sin(a) * .272, f * .052], rot: [f * 90, 0, 0], color: (x, y, z) => mix('#ffb43a', '#fff6cf', (Math.abs(z) - .052) * 70) }); }
  }

  // ---- the haft: a tie wound round it, blue with a cream stripe and a red one
  { const s = soup(), prof = [[-.70, .040], [-.55, .037], [-.35, .034], [-.18, .035], [-.13, .026], [.11, .026], [.18, .036], [.3, .040], [.42, .040]], rows = 19, SIDE = 9;
    const rad = y => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) { const [a, r] = prof[i - 1], [b, q] = prof[i]; return r + (q - r) * (y - a) / (b - a); } return prof.at(-1)[1]; };
    const P = (i, j, c) => { const y = -.70 + 1.12 * i / rows, a = j / SIDE * TAU + y * 13, r = rad(y); return [Math.cos(a) * r, y, Math.sin(a) * r, c]; };
    const COL = [['#1a2f9c', '#2c50d8'], ['#2c50d8', '#1a2f9c'], ['#fff3d6', '#e9d3b4']];
    for (let i = 0; i < rows; i++) for (let j = 0; j < SIDE; j++) { const [a, b] = COL[j % 3], dark = c => mix(c, '#160a3a', .45 * wave(.22, .4, -.70 + 1.12 * i / rows)); s.quad(P(i, j, dark(a)), P(i + 1, j, dark(b)), P(i + 1, j + 1, dark(b)), P(i, j + 1, dark(a))); }
    s.done({ surface: 'cloth' }); }
  const gold = (x, y, z, nx, ny) => mix('#b05c14', '#ffe284', .5 + ny * .45 + Math.sin(x * 40 + z * 30) * .12);
  for (const [y, r, h] of [[-.155, .046, .020], [-.64, .054, .026], [.138, .045, .018]]) add(kit.turn([[r - .012, -h], [r, -h * .45], [r, h * .45], [r - .012, h]], 10), { surface: 'gold', at: [0, y, 0], color: gold });

  // ---- a loud hailer for a butt
  add(kit.turn([[.036, 0], [.047, -.03], [.052, -.09], [.070, -.15], [.106, -.215]].reverse(), 12), { surface: SKIN, at: [0, -.655, 0], scale: [1.14, 1.06, 1.14], color: (x, y) => y < -.848 ? '#fff0cf' : y < -.785 ? '#ff4a2c' : mix('#a80a28', '#ff3a26', (y + .81) * 8) });
  add(kit.turn([[.106, -.215], [.119, -.222], [.119, -.236], [.100, -.234], [.05, -.13], [0, -.12]].reverse(), 12), { surface: 'gold', at: [0, -.655, 0], scale: [1.14, 1.06, 1.14], color: (x, y, z) => Math.hypot(x, z) < .10 ? '#3a0a20' : gold(x, y, z, 0, .3) });

  // ---- collar and tie
  const NECK = .255, worn = (geo, { at = [0, 0, 0], rot, scale, color, ...o }) => { const g = place(place(geo, { at: [at[0], at[1] - NECK, at[2]], rot, scale }), { at: [lean(NECK), NECK, reach(NECK)], rot: [0, 0, 13] }); kit.add(g, { ...o, color }); };
  worn(kit.turn([[.044, .210], [.058, .220], [.066, .285], [.048, .298]], 10), { surface: 'cloth', color: (x, y) => mix('#c9cdf0', '#ffffff', (y - .2) * 12) });
  for (const f of [1, -1]) {
    for (const s of [1, -1]) worn(kit.plate([[.004, .036], [.060, .040], [.078, -.012], [.040, -.060]], .016, .004), { surface: 'cloth', at: [0, .272, f * .066], rot: [f * 6, 0, 0], scale: [s, 1, 1], color: (x, y) => mix('#b9bfec', '#ffffff', (y - .19) * 11) });
    worn(kit.plate([[-.034, .032], [.034, .032], [.022, -.034], [-.022, -.034]], .036, .010), { surface: 'cloth', at: [0, .240, f * .070], color: (x, y) => mix('#1a2f9c', '#4a72ff', (y - .2) * 14) });
  }

  // ---- the fan he stands on
  const top = .905;
  add(kit.turn([[.034, -.03], [.040, .0], [.066, .012], [.074, .022], [.074, .036], [.066, .042]], 12), { surface: 'gold', rigid: true, at: [0, top, 0], color: gold });
  add(kit.turn([[.064, .040], [.060, .080], [.070, .092], [.070, .104], [.056, .108], [.05, .09]], 12), { surface: SKIN, rigid: true, at: [0, top, 0], color: (x, y) => y > top + .086 ? '#ffd52e' : y > top + .06 ? '#2a1450' : '#4a2a86' });

  // ---- everything that moves, all cloth: `where` gives the shape in each pose
  const cloth = (geo, tag, color, poses, o = {}) => {
    let g = place(geo, o); const src = g.attributes.position.array.slice(), n = g.attributes.position.count, all = poses.map(f => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(f(tag, src[i * 3], src[i * 3 + 1], src[i * 3 + 2]), i * 3); return a; });
    const cols = Array.from({ length: n }, (_, i) => new T.Color(typeof color === 'function' ? color(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]) : color));
    g.setAttribute('position', new T.BufferAttribute(all[0], 3)); g.computeVertexNormals();
    const ix = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i); let i = 0;
    kit.add(g, { surface: 'cloth', part: 'motion', color: () => cols[ix[i++]] });
    moving.push({ ix, all });
  };
  const FOOT = [lean(1), top + .10, reach(1)], shape = o => { const f = pose({ ...REST, ...o }); return (...a) => { const v = f(...a); return [v[0] + FOOT[0], v[1] + FOOT[1], v[2] + FOOT[2]]; }; };
  const rest = shape({}), man = [rest], blend = (a, b, p, q) => (...v) => { const A = a(...v), B = b(...v), O = rest(...v); return O.map((o, i) => o + p * (B[i] - A[i]) / 2 + q * ((A[i] + B[i]) / 2 - o)); };
  for (const [a, b] of BENDS) { const A = shape(a), B = shape(b); man.push(blend(A, B, 1, 0), blend(A, B, 0, 1)); }
  man.push(shape({ tall: 1.2 }), shape({ fwd: .10 }));
  const wear = (geo, tag, color, o) => cloth(geo, tag, color, [...man, rest, rest, rest], o);
  const skin = (x, y) => mix(mix('#0c9fc0', '#22e0d6', wave(-.02, .2, y)), '#a4ffe4', wave(.24, .4, y));
  { const g = kit.turn(Array.from({ length: 13 }, (_, i) => { const s = i / 12, puff = i % 2 ? 1.07 : .95; return [i === 12 ? .048 : WIDE * puff * (.86 + .26 * wave(.55, .8, s)), s * TALL]; }).concat([[0, TALL + .012]]), 10); wear(g, 'body', skin); }
  for (const [tag, s] of [['L', 1], ['R', -1]]) {
    const g = kit.bend(kit.turn(Array.from({ length: 8 }, (_, i) => [(i === 7 ? .016 : i ? .033 : .020) * (i % 2 ? 1.07 : .93), i / 7 * ARM]), 7), v => { const y = v.y; v.y = -s * v.x; v.x = s * y; }); wear(g, tag, x => mix('#12a9b8', '#7dfbe0', Math.abs(x) / ARM));
    for (const q of [-1, 0, 1]) wear(kit.bend(kit.rod(.015, .09, 3, .004), v => { const y = v.y; v.y = -s * v.x + q * (.010 + (y + .04) * .38); v.x = s * (y + ARM + .032); }), tag, x => mix('#ff8a12', '#ffe23a', (Math.abs(x) - ARM) * 14));
  }
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .3, r = .032; wear(kit.bend(kit.rod(.020, .10, 3, .004), v => { const u = v.y / .10 + .5, o = r + u * u * .055; v.set(v.x + Math.cos(a) * o, TALL - .008 + u * .085, v.z + Math.sin(a) * o); }), 'body', (x, y) => mix('#ff6a12', '#ffe23a', (y - TALL) * 14)); }
  // one face each side
  for (const f of [1, -1]) {
    const face = z => ({ at: [0, 0, f * z], rot: [0, f > 0 ? 0 : 180, 0] });
    for (const s of [1, -1]) { const ex = s * .027, ey = s > 0 ? .300 : .292, r = s > 0 ? .030 : .025;
      wear(kit.turn([[r, 0], [r * .8, r * .5], [0, r * .8]], 8), 'body', '#ffffff', { at: [f * ex, ey, f * .054], rot: [f * 90, 0, 0], scale: [1, 1, 1.2] });
      wear(kit.turn([[r * .5, 0], [r * .4, r * .22], [0, r * .3]], 6), 'body', '#1a0a34', { at: [f * (ex - s * .003), ey - .002, f * (.054 + r * .62)], rot: [f * 90, 0, 0], scale: [1, 1, 1.2] }); }
    const grin = (w, h, y0, z, n = 8) => { const p = []; for (let i = 0; i < n; i++) { const X = q => -w + 2 * w * q / n, up = x => y0 + .010 * (x / w) ** 2, dn = x => up(x) - h * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)), Z = x => z - x * x * 8, a = X(i), b = X(i + 1); p.push(a, up(a), Z(a), a, dn(a), Z(a), b, dn(b), Z(b), a, up(a), Z(a), b, dn(b), Z(b), b, up(b), Z(b)); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return g; };
    wear(grin(.050, .062, .252, .0735), 'body', '#5c0428', face(0)); wear(grin(.044, .020, .249, .0755, 6), 'body', '#ffffff', face(0));
  }

  // the end of the tie, in the wind of the fan; the price tag on its string
  const TIE = [-.012, .232, .074], tie = (a, b, k = 1) => (tag, u, v, z) => { const x = -u * .36, w = (Math.sin(u * 5.2 + a) * .026 * u + b * u * u) * k; return [TIE[0] + x + lean(.24), TIE[1] - u * .13 + v + w + .05 * u * u, TIE[2] + reach(.24) + z + Math.cos(u * 4.4 + a) * .03 * u * k]; };
  const HOOK = [-.058, -.17, .02], tag = a => (_, x, y, z) => { const c = Math.cos(a), s = Math.sin(a); return [HOOK[0] + (x * c - y * s) * 1.28, HOOK[1] + (x * s + y * c) * 1.28, HOOK[2] + z * 1.2]; };
  const same = f => Array(man.length).fill(f), tieP = [...same(tie(0, 0, 0)), tie(0, 0), tie(PI / 2, 0), tie(0, 0, 0)], tagP = [...same(tag(-.10)), tag(-.10), tag(-.10), tag(.25)];
  { const p = [], hw = u => u > .84 ? (.056 * (1 - u) / .16) : .020 + .036 * u / .84, U = [0, .14, .28, .42, .56, .70, .84, 1];
    for (const f of [1, -1]) for (let i = 0; i < U.length - 1; i++) { const a = U[i], b = U[i + 1], z = f * .005, q = [[a, hw(a), z], [a, -hw(a), z], [b, -hw(b), z], [b, hw(b), z]]; for (const j of f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) p.push(...q[j]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); let i = 0; const cols = []; for (const f of [1, -1]) for (let s = 0; s < U.length - 1; s++) for (let j = 0; j < 6; j++) cols.push(s % 3 === 1 ? '#fff3d6' : s % 3 ? '#2442c4' : '#2f55e6'); cloth(g, 'tie', () => cols[i++], tieP); }
  cloth(kit.tube([[.02, .004, -.02], [0, -.02, 0], [0, -.07, 0]], .005, 4, 4), 'tag', '#ffe9b8', tagP);
  cloth(kit.plate([[-.055, -.255], [.055, -.255], [.055, -.115], [.026, -.070], [-.026, -.070], [-.055, -.115]], .020, .005), 'tag', (x, y) => mix('#f0a83c', '#ffe9a8', (y + .26) * 6), tagP);
  for (const f of [1, -1]) cloth(kit.plate([[0, -.238], [.040, -.180], [.017, -.180], [.017, -.112], [-.017, -.112], [-.017, -.180], [-.040, -.180]], .008, .002), 'tag', '#d8122c', tagP, { at: [0, 0, f * .011] });

  const ready = mesh => {
    const g = mesh.geometry;
    if (!g.morphAttributes.position) {
      const n = g.attributes.position.count, count = moving[0].all.length - 1; g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius += .3; g.morphTargetsRelative = true;
      g.morphAttributes.position = Array.from({ length: count }, (_, m) => { const a = new Float32Array(n * 3); let o = 0; for (const { ix, all } of moving) for (const q of ix) { for (let j = 0; j < 3; j++) a[o + j] = all[m + 1][q * 3 + j] - all[0][q * 3 + j]; o += 3; } return new T.BufferAttribute(a, 3); });
    }
    mesh.updateMorphTargets();
  };
  return { pivot: [0, 0, 0], animate({ t, walk, power, pivot }) {
    const m = pivot.children[0]; if (!m.morphTargetInfluences?.length) ready(m);
    const v = m.morphTargetInfluences, S = Math.sin, calm = 1 - .75 * power, set = (i, w) => { w = Math.max(-1.05, Math.min(1.05, w)); v[i * 2] = w; v[i * 2 + 1] = w * w; };
    set(0, calm * (.55 * S(t * 1.7) + .35 * S(t * 2.9 + 1)) + power * .85 * S(t * 17));
    set(1, calm * (.6 * S(t * 2.3 + 2) + .3 * S(t * 4.1)) + power * .8 * S(t * 23 + 1));
    set(2, calm * (.35 + .55 * S(t * 2.6 + 1)) + power * S(t * 21));
    set(3, calm * (.1 + .75 * S(t * 3.1 + 2.6)) + power * S(t * 19 + 2));
    v[8] = power * .9 + .12 * S(t * 3.7); v[9] = S(t * 1.3) * .5 + walk * .4;
    const a = t * 5; v[10] = Math.cos(a) * (1 + power * .8); v[11] = S(a) * (1 + power * .8);
    v[12] = .5 + .5 * S(t * 2.2) + walk * .5 * S(t * 9) + power * S(t * 14);
  } };
}

export default {
  id: 'sg_must_go', name: "Everything Must Go", base: 'great_weapon', slot: 'main_hand', cls: 'butcher',
  note: 'Everything must go. It did not say where.',
  hold: { turn: -14, tilt: 2 }, sky: 'ruby',
  icon: K => {
    const { path, face, line, oval, repeat, star, group, ink } = K, X = 43, Y = 58, n = v => v.toFixed(1);
    const at = (i, m, r) => { const a = i / m * TAU + PI; return n(X + Math.cos(a) * r) + ' ' + n(Y + Math.sin(a) * r); }, left = (i, m) => Math.pow((1 - Math.cos(i / m * TAU + PI)) / 2, 2);
    const burst = (m, tip, valley, off = 0) => 'M' + Array.from({ length: m * 2 }, (_, i) => at(i + off, m * 2, i & 1 ? valley(i, m * 2) : tip(i, m * 2))).join('L') + 'Z', arm = (d, c, w) => line(d, ink, w + 4.6) + line(d, c, w);
    const hand = (x, y, a) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-3.4 1-6.5 -9-1.6 -4 0 -11 1.6 -4 6.5 -9 3.4 1Z', '#ffc41f', 1.7));
    return group('translate(12 16.500) scale(.77) rotate(17 50 50)',
      // haft and butt
      path('M50 78H60V98H50Z', '#2f55e6', 2.8) + face('M51.300 90 58.700 84V89.500L51.300 95.500Z', '#fff3d6') + path('M46.500 95H63.500V102H46.500Z', 'gold', 2.6) +
      // the tie, blowing
      path('M52 86Q38 86 28 94Q20 100 11 97L14 109Q26 112 35 104Q43 97 53 97Z', '#2f55e6', 2.8) + face('M42.500 88.500 35 91 38.500 100 45 97.500ZM26 96.500 20.500 99 23 108.500 29 107Z', '#fff3d6') +
      group('translate(0 .5)',
      hand(29, 6, -20) + hand(83, 9, 34) + arm('M50 19Q36 25 31 9', '#3fe6d2', 7) + arm('M58 19Q73 26 80 12', '#3fe6d2', 7) +
      path('M43 -8 36 -17 46 -14 49 -23 54 -15 62 -21 61 -13 71 -14 64 -5Z', '#ffc41f', 2.2) +
      path('M44 32Q47 22 43 10Q38 -3 44 -9Q53 -15 63 -9Q69 -3 65 9Q61 22 64 32Z', '#22d3cb', 3.2) + face('M57 31Q57 21 61.500 9Q64 0 61 -7Q67 -2 63.500 9Q59.500 21 62.300 31Z', '#0f93b0') +
      oval(48.800, -1, 5.4, 6.4, '#ffffff', 2) + oval(59.600, -1.500, 5.4, 6.4, '#ffffff', 2) + oval(50, 0, 2.4, 3, ink, 0) + oval(58.600, -.500, 2.4, 3, ink, 0) + path('M45.500 8Q54 10.500 63 7.500Q62 19 54.500 19Q47 19 45.500 8Z', '#7c0526', 2) + face('M46.700 9Q54 11.300 62 8.700L61.300 12Q54 14.500 47.200 12.200Z', '#ffffff')) +
      path('M41 24H67V36H41Z', 'gold', 2.6) +
      // the sign
      path(burst(13, (i, m) => 35 + 15 * left(i, m), (i, m) => 28 + 5 * left(i, m)), 'steel', 3.4) + face(burst(13, (i, m) => 32 + 11 * left(i, m), (i, m) => 27 + 4 * left(i, m)), '#eef8ff') +
      face(burst(13, () => 32.500, () => 26), '#c85a0a') + face(burst(13, () => 31, () => 25), '#ffd21f') + repeat(13, i => { const [x, y] = at(i, 13, 26.5).split(' '); return oval(x, y, 1.5, 1.5, '#fffbe0', 0); }) +
      oval(X, Y, 23, 23, '#e3172b', 2.4) + face('M' + at(1, 28, 21.5) + 'A21.500 21.500 0 0 1 ' + at(13, 28, 21.5) + 'Q' + X + ' ' + (Y - 9) + ' ' + at(1, 28, 21.5) + 'Z', '#ff5a3c') +
      // the picture
      line('M34 70 52 44', ink, 12) + line('M34 70 52 44', '#ffffff', 7.2) + repeat(2, i => '<circle cx="' + [32, 54][i] + '" cy="' + [49, 65][i] + '" r="5.6" fill="#7c0526" stroke="' + ink + '" stroke-width="9.200"/><circle cx="' + [32, 54][i] + '" cy="' + [49, 65][i] + '" r="5.6" fill="none" stroke="#ffffff" stroke-width="4.800"/>')) +
      star(17, 20, .8) + star(85, 78, .9);
  },
  build,
};
