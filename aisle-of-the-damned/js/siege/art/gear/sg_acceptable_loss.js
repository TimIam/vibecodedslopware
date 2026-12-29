// Acceptable Loss: the falling line off the Director's chart, with the chart still behind it. A pawn hangs on to one of the steps by
// its hands and always hangs straight down in the world, whichever way the blade points. A hit drops the arrow, and the pawn, a step.
const W = .05, LINE = [[.04, .12], [-.092, .25], [.1, .367], [-.088, .513]], TIP = [.055, .805];      // the middle of the line, and the point of the arrow
const HUNG = [Math.PI / 2, .07], PAWN = .92, HIP = -.158 * PAWN, DROP = .075, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], unit = a => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l]; }, LAST = LINE[3], RUN = Math.hypot(...sub(TIP, LAST)), D = unit(sub(TIP, LAST)), N = [D[1], -D[0]];
// the corner's outer point: where the edges of two runs of the line meet
const corner = i => { const a = unit(sub(LINE[i], LINE[i - 1])), b = unit(sub(LINE[i + 1] || TIP, LINE[i])), n = unit([a[1] + b[1], -a[0] - b[0]]), m = W / (n[0] * a[1] - n[1] * a[0]); return [n[0] * m, n[1] * m]; };
const PEG = [3, 1].map(i => { const m = corner(i); return [-.207, LINE[i][1] + (m[0] < 0 ? m[1] : -m[1])]; });      // the bars the pawn hangs on: the upper step, the lower one
const KNOT = [-.022, -.128, 0];

function build(k) {
  const T = k.THREE, mix = k.mix;
  // rows of points as a closed skin, every facet flat unless soft; paint(row, column, corner's row, corner's column)
  const loft = (rows, paint, o = {}, soft = false) => {
    const n = rows[0].length, tri = [], cols = [], P = [];
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = [i, j], b = [i, (j + 1) % n], c = [i + 1, j], d = [i + 1, (j + 1) % n]; for (const t of [[a, b, d], [a, d, c]]) { const q = t.map(([r, s]) => rows[r][s]); if ([[0, 1], [1, 2], [2, 0]].some(([x, y]) => Math.hypot(...q[x].map((v, i) => v - q[y][i])) < 1e-6)) continue; tri.push(t.map(([r, s]) => [r, s, i, j])); } }
    const O = rows[0][0]; let vol = 0;
    for (const t of tri) { const [a, b, c] = t.map(([r, s]) => rows[r][s].map((v, i) => v - O[i])); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    for (const t of tri) for (const [r, s, i, j] of vol < 0 ? [...t].reverse() : t) { P.push(r * n + s); cols.push(paint(i, j, r, s)); }
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(P); if (!soft) g = g.toNonIndexed(); g.computeVertexNormals();
    let at = 0; k.add(g, { ...o, color: () => cols[at++] });
  };
  const GLOSS = { surface: 'glass' }, GOLD = { surface: 'gold' };
  const gold = (x, y, z, nx, ny, nz) => mix(mix('#ff8a00', '#ffcf2e', ny * .4 + .6), '#fff08a', Math.abs(nz) * .3 + Math.max(0, ny - .6));
  // the enamel: deep at the hilt, hot at the point, one side of the ridge in the light
  const red = (y, lit) => lit ? mix('#f0123a', '#ff5a2c', wave(.2, .8, y)) : mix('#a80030', '#e0162c', wave(.15, .8, y)), steel = (y, lit) => lit ? mix('#c4d8ee', '#ffffff', wave(.1, .8, y)) : '#7f9cc4';

  // ---- the chart: a gold frame, ivory, and its grid
  const half = y => .094 - .046 * (y - .13) / .52, frame = e => [[-half(.12) - e, .12], [half(.12) + e, .12], [half(.56) + e, .56], [.03, .628 + e], [-.03, .628 + e], [-half(.56) - e, .56]];
  k.add(k.plate(frame(.011), .03, .006), { ...GOLD, color: gold });
  { const ys = [.125, .195, .26, .325, .39, .455, .52, .56, .625], xs = [-1, -.5, 0, .5, 1];
    loft([ys[0], ...ys, ys[8]].map((y, r) => { const h = r === 0 || r === 10 ? 0 : y > .59 ? .028 : half(y) - .002; return [...xs.map(x => [x * h, y, .021 * (r === 0 || r === 10 ? 0 : 1)]), ...[...xs].reverse().map(x => [x * h, y, -.021 * (r === 0 || r === 10 ? 0 : 1)])]; }),
      (i, j, r, s) => { const c = s % 5, side = c === 0 || c === 4; return mix(mix('#fff3cf', '#e9b987', (side ? .55 : 0) + wave(.3, .1, ys[Math.min(8, Math.max(0, r - 1))]) * .5), '#fffdf2', i % 2 ? .5 : 0); }, GLOSS);
    for (const y of ys.slice(1, 8)) k.add(k.box(half(y) * 2, .0075, .047, 0), { ...GOLD, at: [0, y, 0], color: '#ffa812' });
    for (const x of [-.5, .5]) k.add(k.box(.0065, .43, .0465, 0), { ...GOLD, at: [x * .137, .35, 0], rot: [0, 0, x * 5.2], color: '#ffa812' }); }

  // ---- the line: steel, ground to an edge, with a fat ridge of red enamel let into both faces
  const SECTION = [[-1, 0], [-.72, .03], [-.6, .044], [0, .056], [.6, .044], [.72, .03], [1, 0], [.72, -.03], [.6, -.044], [0, -.056], [-.6, -.044], [-.72, -.03]];
  const bandPaint = ys => (i, j, r) => { const y = ys[r], c = j % 6; return c === 0 || c === 5 ? steel(y, (c === 0) === (j < 6)) : c === 1 || c === 4 ? '#6d0020' : red(y, j < 6 ? c === 2 : c === 3); };
  {
    const mids = [], END = .128;
    LINE.forEach((p, i) => { const next = LINE[i + 1] || [LAST[0] + D[0] * END, LAST[1] + D[1] * END], m = i ? corner(i) : [N0()[0] * W, N0()[1] * W], m2 = LINE[i + 1] ? corner(i + 1) : [N[0] * W, N[1] * W];
      for (const f of [0, .34, .67]) mids.push([[p[0] + (next[0] - p[0]) * f, p[1] + (next[1] - p[1]) * f], [m[0] + (m2[0] - m[0]) * f, m[1] + (m2[1] - m[1]) * f]]);
      if (i === 3) mids.push([next, m2]); });
    function N0() { const a = unit(sub(LINE[1], LINE[0])); return [a[1], -a[0]]; }
    const rows = mids.map(([c, m]) => SECTION.map(([u, z]) => [c[0] + m[0] * u, c[1] + m[1] * u, z])), ys = mids.map(m => m[0][1]), cap = i => SECTION.map(() => [...mids[i][0], 0]);
    loft([cap(0), ...rows, cap(mids.length - 1)], bandPaint([ys[0], ...ys, ys[ys.length - 1]]), GLOSS);
    // the collar the arrow slides out of
    const at = [LAST[0] + D[0] * (END - .008), LAST[1] + D[1] * (END - .008), 0], turn = -Math.atan2(D[0], D[1]) * 180 / Math.PI;
    k.add(k.turn([[.8, -.012], [1.02, -.012], [1.12, 0], [1.02, .012], [.6, .012]].map(([r, y]) => [r * .054, y]), 8), { ...GOLD, at, rot: [0, 0, turn], scale: [1, 1, 1.2], color: gold });
  }
  // a stud on every point of the chart, and the bars that stick out at two of them
  for (const [i, x] of [[1, -.012], [2, .012], [3, -.012]]) for (const f of [1, -1]) k.add(k.turn([[.023, 0], [.018, .011], [0, .017]], 7), { ...GOLD, at: [LINE[i][0] + x, LINE[i][1], .05 * f], rot: [90 * f, 0, 0], color: gold });
  for (const [x, y] of PEG) { k.add(k.rod(.0115, .115, 6), { ...GOLD, at: [x + .012, y, 0], rot: [0, 0, 90], color: gold }); k.add(k.ball(.019, 7, 5), { ...GOLD, at: [x - .05, y, 0], color: gold }); }

  // ---- the guard: the Director's pen, and the year so far standing on it
  const PEN = { at: [0, .117, 0], rot: [0, 0, 90] };
  k.add(k.turn([[0, -.185], [.018, -.184], [.021, -.174], [.029, -.166], [.03, -.03], [.036, -.027], [.037, -.004], [.03, 0]], 12), { ...GOLD, ...PEN, color: gold });
  k.add(k.turn([[.03, -.002], [.03, .07], [.026, .1], [.021, .104]], 12), { ...GLOSS, ...PEN, color: (x, y, z, nx, ny) => mix('#1238b8', '#6fc4ff', ny * .6 + .25) });
  k.add(k.turn([[.021, .1], [.025, .104], [.025, .112], [.015, .115]], 8), { ...GOLD, ...PEN, color: gold });
  k.add(k.turn([[.014, .113], [.021, .122], [.016, .143], [0, .177]], 6), { ...GLOSS, ...PEN, scale: [1, 1, 1.1], color: (x, y, z, nx, ny) => mix(mix('#6f8ec0', '#f6fbff', ny * .5 + .55), '#ffb52e', wave(-.14, -.118, x)) });
  for (const f of [1, -1]) { k.add(k.plate([[.165, -.009], [.165, .009], [.06, .006], [.05, 0], [.06, -.006]], .012, .003), { ...GOLD, at: [0, .117, .038 * f], color: gold }); k.add(k.ball(.0125, 6, 4), { ...GOLD, at: [.06, .117, .037 * f], color: '#ffe48a' }); }
  for (const [x, h] of [[.158, .168], [.112, .118], [-.108, .072], [-.15, .042]]) k.add(k.box(.038, h, .046, .006), { ...GLOSS, at: [x, .134 + h / 2, 0], color: (px, y, z, nx, ny, nz) => ny > .5 ? '#c8f6ff' : mix(mix('#0b48c8', '#22b8f4', (y - .13) / .16), '#9deaff', Math.abs(nz) < .9 ? .4 : 0) });

  // ---- the grip: a pinstriped tie wound round it, and its knot
  const cloth = (stripe, lit, low) => stripe ? mix('#d8ecff', '#ffffff', lit) : mix(mix('#1430a0', '#3a6cf0', lit), '#0c1c66', low);
  { const A = 12, wrap = [[-.112, .02], [-.1, .023]]; for (let i = 0; i < 5; i++) wrap.push([-.084 + i * .035, .0264], [-.061 + i * .035, .0234]); wrap[wrap.length - 1] = [.088, .024];
    loft(wrap.map(([y, r]) => Array.from({ length: A }, (_, j) => { const a = (Math.floor(j / 2) + (j % 2 ? .22 : 0)) / 6 * Math.PI * 2 - y * 22; return [Math.cos(a) * r, y, Math.sin(a) * r]; })), (i, j, r) => cloth(j % 2 === 0, r % 2 ? .1 : .75, 0), GLOSS, true);
    k.add(k.turn([[.02, .078], [.031, .08], [.033, .088], [.026, .094]], 10), { ...GOLD, color: gold });
    loft([[-.098, .001, .001], [-.098, .03, .026], [-.108, .046, .036], [-.128, .04, .033], [-.15, .024, .022], [-.156, .001, .001]].map(([y, a, b]) => Array.from({ length: A }, (_, j) => { const q = (Math.floor(j / 2) + (j % 2 ? .24 : 0)) / 6 * Math.PI * 2 - y * 14; return [Math.cos(q) * a, y + Math.cos(q) * a * .18, Math.sin(q) * b]; })), (i, j, r) => cloth(j % 2 === 0, [0, .3, 1, .7, .2, 0][r], 0), GLOSS, true); }
  // the pommel: Employee of the Year, in crystal
  k.add(k.turn([[.018, -.176], [.03, -.168], [.032, -.158], [.022, -.15], [.02, -.142]], 10), { ...GOLD, color: gold });
  { const c = -.212, pts = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .033 : .068; return [Math.cos(a) * r, c + Math.sin(a) * r]; });
    loft([pts.map(() => [0, c, .034]), pts.map(([x, y]) => [x, y, .008]), pts.map(([x, y]) => [x, y, -.008]), pts.map(() => [0, c, -.034])], (i, j, r) => i === 1 ? '#e6fbff' : mix(j % 2 ? '#38b4f0' : '#e8fcff', j % 2 ? '#8ce0ff' : '#a8ecff', r === 1 || r === 2 ? 0 : 1), GLOSS); }

  // ---- moving: 0 the arrow
  const on = (s, u, z) => [LAST[0] + D[0] * s + N[0] * u, LAST[1] + D[1] * s + N[1] * u, z], ARROW = { part: 'motion' };
  loft([.02, .02, .06, .1, .14, .18].map((s, r) => SECTION.map(([u, z]) => on(s, r ? u * .037 : 0, r ? z * .74 : 0))), (i, j) => [0, 5].includes(j % 6) ? '#8fa8cc' : i % 2 ? '#ffffff' : '#f2b030', ARROW);
  { const S = [[1, 0], [.82, .24], [0, 1], [-.82, .24], [-1, 0], [-.82, -.24], [0, -1], [.82, -.24]], neck = .168, rows = [S.map(([u, z]) => on(neck, u * .036, z * .036))];
    for (const q of [0, .3, .62, 1]) rows.push(S.map(([u, z]) => { const back = neck - .068 * Math.abs(u); return on(back + (RUN - back) * q, u * .138 * (1 - q), z * .07 * (1 - q)); }));
    loft(rows, (i, j, r) => { if (!i) return '#7c0824'; const y = .55 + r * .07, edge = [0, 3, 4, 7].includes(j); return edge ? steel(.8, j === 3 || j === 7) : mix(red(y, j === 2 || j === 6), '#ff8a3c', r === 4 ? .5 : 0); }, ARROW); }

  // 1 the pawn, hanging from the origin; 2 its legs, from the hip
  const WOOD = { surface: 'wax', part: 'motion', scale: PAWN }, LEGS = { ...WOOD, surface: 'bone' }, skin = (x, y, z, nx, ny, nz) => mix(mix('#ffc400', '#fff27a', ny * .5 + .5), '#ff8a00', wave(-.1, -.17, y / PAWN) * .7 + Math.max(0, -ny) * .3);
  k.add(k.ball(.038, 11, 8), { ...WOOD, at: [0, -.066 * PAWN, 0], color: skin });
  k.add(k.turn([[0, -.176], [.024, -.174], [.034, -.162], [.031, -.145], [.02, -.118], [.017, -.108], [.029, -.104], [.028, -.097], [.01, -.094]], 9), { ...WOOD, color: skin });
  for (const s of [1, -1]) {
    k.add(k.tube([[.014 * s, -.122, 0], [.044 * s, -.098, .002], [.052 * s, -.05, .003], [.04 * s, -.004, 0]], .0105, 6, 5), { ...WOOD, color: skin });
    k.add(k.ball(.0175, 7, 5), { ...WOOD, at: [.039 * s * PAWN, 0, 0], color: '#ffe95c' });
    k.add(k.tube([[.014 * s, 0, 0], [.024 * s, -.03, s * .008], [.03 * s, -.048, s * .004], [.026 * s, -.076, -s * .014]], .0125, 5, 5), { ...LEGS, color: (x, y) => mix('#ff9a00', '#ffe04a', wave(0, -.05, y)) });
    k.add(k.ball(.018, 7, 5), { ...LEGS, at: [.03 * s * PAWN, -.08 * PAWN, (.006 - s * .014) * PAWN], scale: [.8 * PAWN, .62 * PAWN, 1.25 * PAWN], color: '#d81838' });
    for (const f of [1, -1]) { k.add(k.ball(.0132, 7, 5), { ...WOOD, at: [.0148 * s * PAWN, -.059 * PAWN, .032 * f * PAWN], scale: [.9, 1.15, .55], color: '#ffffff' }); k.add(k.ball(.0068, 6, 4), { ...WOOD, at: [.0125 * s * PAWN, -.063 * PAWN, .0388 * f * PAWN], scale: [.9, 1.15, .5], color: '#140c1f' }); }
  }
  for (const f of [1, -1]) {
    k.add(k.ball(.0085, 6, 4), { ...WOOD, at: [0, -.0845 * PAWN, .0335 * f * PAWN], scale: [1.25, .9, .5], color: '#8a1030' });
    k.add(k.plate([[-.006, -.108], [.006, -.108], [.0105, -.146], [0, -.16], [-.0105, -.146]], .008, .002), { ...WOOD, at: [0, 0, .0265 * f], rot: [-13 * f, 0, 0], color: '#e01c3c' });
  }

  // 3 the end of the tie, hanging from the knot
  { const R = 8, U = [-1, -.7, -.52, -.1, .1, .52, .7, 1], C = U.length, rows = [];
    for (let i = 0; i <= R; i++) { const f = i / R, w = f < .8 ? .012 + .026 * f : .033 * (1 - (f - .8) / .2) + .001, x = -.052 * f - .014 * Math.sin(f * 5), y = -.215 * f, z = .02 * Math.sin(f * 6.5);
      const pt = (u, s) => [x + u * w, y - u * w * .22, z + s * .0055 + .005 * Math.sin(u * 3 + i * .6)]; rows.push([...U.map(u => pt(u, 1)), ...[...U].reverse().map(u => pt(u, -1))]); }
    const end = r => rows[r].map(() => rows[r].reduce((a, p) => a.map((v, i) => v + p[i] / rows[r].length), [0, 0, 0]));
    loft([end(0), ...rows, end(R)], (i, j, r) => cloth([1, 3, 5].includes(j < C ? j : 2 * C - 2 - j), .35 + .5 * Math.sin(r * 1.1) ** 2, 0), { surface: 'cloth', part: 'motion' }); }

  const q = new T.Quaternion(), qx = new T.Quaternion(), X = new T.Vector3(1, 0, 0), g = new T.Vector3(), e = new T.Euler();
  return { pivot: [0, 0, 0], animate({ t, walk, hit, cast, pivot }) {
    const [arrow, pawn, legs, tie] = pivot.children, body = pivot.parent?.children[0], bone = pivot.parent?.parent?.name || '', was = pivot.userData;
    const hung = /hip/.test(bone); if (body) { body.rotation.y = pivot.rotation.y = bone === 'hand_L' ? Math.PI : hung ? HUNG[0] : 0; body.position.x = pivot.position.x = hung ? HUNG[1] : 0; }      // the pawn is always on the outside; on a belt the chart lies along the leg
    // which way is down, seen from the blade
    pivot.getWorldQuaternion(q); g.set(0, -1, 0).applyQuaternion(q.invert());
    const down = Math.hypot(g.y, g.z) > .15 ? Math.atan2(-g.z, -g.y) : was.down || 0, step = t - (was.t ?? -9), jump = !(step >= 0 && step < .5), busy = Math.max(hit, cast), rising = hit > (was.hit || 0);
    if (jump) { was.a = was.b = down; was.w = was.v = 0; was.p = hit; was.at = hit ? t : -9; }
    if (rising && !was.up) was.w += 13;      // the jolt sends it round the bar
    was.up = rising; was.hit = hit; was.t = t; was.down = down;
    for (let i = 0, dt = jump ? 0 : Math.min(step, .06) / 3; i < 3; i++) { was.w += (-95 * Math.sin(was.a - down - .16 * Math.sin(t * 2.3)) - 3.4 * was.w) * dt; was.a += was.w * dt; was.v += (-60 * Math.sin(was.b - down) - 5 * was.v) * dt; was.b += was.v * dt; }
    // the slip: down to the next step as the blow lands, and after a while one good jump back up, passing in front of the bar
    if (hit > .01) { was.at = t; was.p = Math.max(was.p, hit); }
    const since = t - was.at, climb = wave(1.5, 1.95, since), p = g.y > .2 ? 0 : was.p * (1 - climb); if (since > 2) was.p = 0;
    const slide = Math.max(hit, was.p * wave(1.5, .5, since)) * DROP + cast * .5 * DROP * (1 + .5 * Math.sin(t * 13)); arrow.position.set(D[0] * slide, D[1] * slide, 0);
    pawn.position.set(PEG[0][0], PEG[0][1] + (PEG[1][1] - PEG[0][1]) * p, .085 * Math.sin(p * Math.PI));
    qx.setFromAxisAngle(X, was.a); pawn.quaternion.copy(qx);
    const fast = busy > .05 || since < 1 ? 15 : since < 2 ? 10 : 4.6; was.k = (was.k || 0) + (jump ? 0 : step * fast);
    legs.position.set(0, HIP, 0).applyQuaternion(qx).add(pawn.position); legs.quaternion.copy(qx).multiply(q.setFromEuler(e.set(.3 * Math.sin(was.k * .5), .95 * Math.sin(was.k), .3 * Math.sin(was.k + .9))));
    tie.position.fromArray(KNOT); tie.quaternion.copy(qx.setFromAxisAngle(X, was.b + .16 * Math.sin(t * 2.1) + walk * .15 * Math.sin(t * 9))).multiply(q.setFromEuler(e.set(0, .35 * Math.sin(t * 2.9), -.1 + .12 * Math.sin(t * 1.7) - busy * .5)));
  } };
}

export default {
  id: 'sg_acceptable_loss', name: 'Acceptable Loss', base: 'dagger', slot: 'main_hand', cls: 'shoplifter',
  note: 'He is in the forecast. Page nine, bottom right, holding on.',
  hold: { turn: 12, tilt: 9 }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, INK = '#140c1f';
    const run = 'M-2 -5L15 12.5 28.5 -11.5 43 12.5 57 1', bar = (y, h, c) => path(`M-1 ${y}H${h}V${y + 8}H-1Z`, c, 2.8) + face(`M1 ${y + 1.4}H${h - 1.4}V${y + 3.9}H1Z`, '#c8f8ff');
    // everything but the pawn lies along the fall, from the top left corner to the bottom right
    return group('translate(36 32) rotate(45) scale(.95)',
      // the crystal star and the grip, wound in the tie
      path('M-19.5 0 -24.5 4.4 -25.4 13 -31 6 -39.5 8 -34.6 0 -39.5 -8 -31 -6 -25.4 -13 -24.5 -4.4Z', '#4cc0fa', 2.8) + face('M-29 0 -37.6 7 -34 0ZM-29 0 -37.6 -7 -31 -4.8ZM-29 0 -26.4 -11 -25.4 -4Z', '#f0fdff') +
      path('M-21 -6H-3V6H-21Z', '#2450dc', 2.8) + face('M-18 -4.6H-15L-11 4.6H-14Z M-10.6 -4.6H-7.6L-4.4 4.6H-7Z', '#e2efff') +
      // the chart
      path('M0 -17.5L45 -13 53 0 45 13 0 17.5Z', '#ffb52e', 3) + face('M1.6 -14.8L43.4 -10.8 49.6 0 43.4 10.8 1.6 14.8Z', '#fff3d2') + line('M11 -13.5V13.5 M21 -12.6V12.6 M31 -11.6V11.6 M2 -6H46 M2 6H46', '#eda63a', 1.5) +
      // the year so far, standing on the Director's pen
      bar(-20.5, 13, '#20a8f4') + bar(-30, 21, '#1668e0') +
      path('M-8 -32H1V16L-3.5 27 -8 16Z', '#ffc23a', 3) + face('M-6.4 -30.4H-4V15H-6.4Z', '#fff5c0') + path('M-8 -3H1V12H-8Z', '#2a5cf0', 2.2) + face('M-6.2 -1.4H-3.8V10.4H-6.2Z', '#a8d4ff') +
      // the line and its arrow
      `<g stroke-linejoin="miter" stroke-linecap="butt">${line(run, INK, 17.5)}${line(run, '#eef6ff', 12.2)}${line(run, '#e0142e', 9.2)}${line('M-3.6 -3L15.2 15.6 28.6 -8.2 43 15.4 57 4', '#a00026', 2.8)}${line('M-1 -7.4L14.8 8.8 28.4 -15 43 9 57 -2.4', '#ff7a5a', 2.6)}</g>` +
      path('M82 -7L46 -21 53.5 -2 50 21Z', '#f01c30', 3.4) + face('M79 -6.4L50 -17.4 56 -2.6Z', '#ff8250') + line('M77.4 -8L48.8 -19.2', '#ffffff', 2) + face('M77 -4.6L55.2 1 52.6 17Z', '#b80a2a') +
      oval(28.5, -11.5, 3.8, 3.8, '#ffd24a', 2) + oval(43, 12.5, 3.8, 3.8, '#ffd24a', 2)) +
      // the acceptable loss, hanging from the first step
      line('M7.5 49.5H33', INK, 7.4) + line('M8 49.5H33', '#ffc23a', 3.6) + oval(35.6, 50, 3.8, 3.8, '#ffd24a', 2) +
      line('M29.5 50Q36 65 25.6 75 M12.5 50Q6 65 16.4 75', INK, 7.4) + line('M29.5 50Q36 65 25.6 75 M12.5 50Q6 65 16.4 75', '#ffd324', 3.8) +
      line('M18.6 84Q15 89 9.4 89.6 M23.4 84Q28 87 27 93', INK, 8) + line('M18.6 84Q15 89 9.4 89.6 M23.4 84Q28 87 27 93', '#ffb400', 4.2) +
      path('M21 71Q26.4 73 27.2 82 26.4 87 21 87 15.6 87 14.8 82 15.6 73 21 71Z', '#ffc91a', 2.6) + path('M19.4 74H22.6L24 80.6 21 83.6 18 80.6Z', '#f0203c', 1.5) +
      oval(21, 65.2, 9.6, 9, '#ffdc3a', 2.6) + face('M13 62.6Q15 57.6 21 57.6 25.6 57.6 28 60.4Q20 58.8 13 62.6Z', '#fffac0') + oval(17.2, 64.6, 3.6, 4.2, '#ffffff', .9) + oval(24.8, 64.6, 3.6, 4.2, '#ffffff', .9) + oval(18.2, 65.8, 1.9, 2.4, INK, 0) + oval(23.8, 65.8, 1.9, 2.4, INK, 0) + oval(21, 71, 2.1, 1.8, '#8a1030', 0) +
      oval(12.5, 49.4, 3.2, 3.6, '#ffe860', 2.2) + oval(29.5, 49.4, 3.2, 3.6, '#ffe860', 2.2) +
      star(85, 30, .75) + star(47, 88, .55);
  },
  build,
};
