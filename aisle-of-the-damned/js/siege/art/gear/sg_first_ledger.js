// The First Ledger: the shop's first set of books, which is also its first adding machine. A burgundy ledger bound between marble
// pillars, with a counting barrel in the cover (it has never got to 100), an abacus pulled out of the pages and the takings on top.
// Book space: X, Y from the middle of the cover (C), z as it stands. The walnut handle is at x 0, so the pillars clear the knuckles.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, C = [.284, .05], W = .17, H = .214, ZB = .035, ZF = .228;
const pillow = (X, Y) => (1 - Math.abs(X / W) ** 5) * (1 - Math.abs(Y / H) ** 5);
const R = .098, HUB = [C[0], C[1] + .061, ZF - .022], CELL = .086, STEP = TAU / 6;      // the counting barrel: six numbers round it
const NUMBERS = ['099', '100', '095', '096', '097', '098'];
const arc = (cx, cy, rx, ry, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
const DIGIT = {      // strokes in a box one high
  0: [arc(0, 0, .25, .37, 0, TAU, 10)],
  1: [[[-.16, .2], [.04, .39], [.04, .12], [.04, -.14], [.04, -.4]], [[-.18, -.38], [.26, -.38]]],
  5: [[[.24, .37], [-.2, .37], [-.22, .02], [.08, .08], [.25, -.12], [.1, -.35], [-.24, -.33]]],
  6: [arc(0, -.15, .24, .23, 0, TAU, 8), [[-.23, -.13], [-.17, .17], [-.03, .33], [.15, .41]]],
  7: [[[-.26, .37], [.24, .37], [.1, .08], [0, -.16], [-.08, -.42]]],
  8: [arc(0, .19, .2, .18, 0, TAU, 8), arc(0, -.19, .24, .19, 0, TAU, 8)],
  9: [arc(0, .15, .24, .23, 0, TAU, 8), [[.23, .13], [.17, -.17], [.03, -.33], [-.15, -.41]]],
};

function build(k) {
  const T = k.THREE, mix = k.mix, P = (X, Y, z) => [C[0] + X, C[1] + Y, z];
  const HIDE = { surface: 'hide' }, PALE = { surface: 'paper' }, GOLD = { surface: 'gold' }, DRUM = { surface: 'paper', part: 'motion' }, BEAD = { part: 'motion' }, COIN = { surface: 'gold', part: 'motion', glow: .22 };
  // ---- helpers
  const grid = (nu, nv, fn, flip) => {      // fn(u, v) in 0..1, seen from +Z when u runs right and v up
    const p = [], idx = [], g = new T.BufferGeometry();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1; idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const crisp = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('normal'); q.computeVertexNormals(); return q; };
  const loops = (pts, rings, flip) => crisp(grid(pts.length, rings.length - 1, (u, v) => { const [x, y] = pts[Math.round(u * pts.length) % pts.length], [e, z] = rings[Math.round(v * (rings.length - 1))]; return P(x + Math.sign(x) * e, y + Math.sign(y) * e, z); }, flip));
  // ---- paints
  const brass = (x, y, z, nx, ny, nz) => mix(mix('#a8480e', '#ffca2e', ny * .42 + Math.abs(nz) * .32 + .5), '#fff4b0', Math.max(0, ny) * .55 + Math.max(0, nz) * .12);
  const wine = (x, y, z, nx, ny, nz) => { const X = (x - C[0]) / W, Y = (y - C[1]) / H, e = Math.max(Math.abs(X), Math.abs(Y)); return mix(mix(mix('#5e062e', '#bc1040', .66 + Y * .34 + ny * .3), '#3c0428', .5 * wave(.5, .85, e)), '#ff5648', .45 * wave(.93, 1, e)); };
  const marble = (x, y, z, nx, ny, nz) => { const v = Math.abs(Math.sin(y * 31 + x * 40 + Math.sin(z * 60 + y * 17) * 1.6)); return mix(mix(mix('#c9a68e', '#fffdf0', .72 + ny * .3 + nz * .3), '#7a86c8', .5 * (1 - wave(0, .3, v))), '#d99a70', .3 * wave(-.02, -.16, y)); };
  const walnut = (x, y, z, nx, ny, nz) => mix(mix('#5a2512', '#b8652c', .45 + nz * .25 + nx * .15 + .2 * Math.sin(y * 90 + x * 120)), '#f0a860', .25 * wave(-.1, .06, y) * (ny + .6));

  // ---- the covers, padded, with a brass rule let into each
  const box = (w, h) => [[-w, -h], [w, -h], [w, h], [-w, h]];
  for (const [z, s] of [[ZF, 1], [ZB, -1]]) {
    const f = (X, Y) => z + s * .012 * pillow(X, Y);
    k.add(grid(5, 6, (u, v) => { const X = -W + 2 * W * u, Y = -H + 2 * H * v; return P(X, Y, f(X, Y)); }, s < 0), { ...HIDE, color: wine });
    k.add(loops(box(W, H), [[0, z - s * .024], [0, z]], s < 0), { ...HIDE, color: (x, y, z1, nx, ny) => mix('#7c0c30', '#f0485a', .4 + ny * .45) });
    k.add(grid(1, 1, (u, v) => P(-W + 2 * W * u, -H + 2 * H * v, z - s * .024), s > 0), { ...HIDE, color: '#5c0626' });
    k.add(loops(box(W - .03, H - .03), [[.007, z + s * .003], [.001, z + s * .016], [-.008, z + s * .003]], s < 0), { ...GOLD, color: brass });
    for (const a of [1, -1]) for (const b of [1, -1]) {
      const g = k.plate([[.008, .008], [-.076, .008], [-.062, -.022], [-.022, -.062], [.008, -.076]], .044, .007);
      k.add(g, { ...GOLD, at: P(a * W, b * H, z - s * .007), scale: [a, b, 1], color: brass });
      if (s > 0) k.add(k.turn([[.014, -.002], [0, .011]], 6), { ...GOLD, at: P(a * (W - .017), b * (H - .017), z + s * .013), rot: [s * 90, 0, 0], color: '#ffe9a0' });
    }
  }

  // ---- the pages
  { const n = 7, w = W - .014, h = H - .016, z0 = ZB + .02, z1 = ZF - .02, at = i => z0 + (z1 - z0) * i / n, tone = (i, d) => (x, y) => mix(i % 2 ? '#fff6da' : '#d9a366', '#fffdf0', d + .25 * wave(-.1, .3, y));
    for (let i = 0; i < n; i++) {
      k.add(grid(1, 2, (u, v) => P(w + (i % 2) * .003, -h + 2 * h * v, at(i + 1 - u))), { ...PALE, color: tone(i, .1) });
      k.add(grid(2, 1, (u, v) => P(-w + 2 * w * u, h + (i % 2) * .003, at(i + 1 - v))), { ...PALE, color: tone(i, .2) });
      k.add(grid(1, 1, (u, v) => P(-w + 2 * w * u, -h, at(i + v))), { ...PALE, color: tone(i, 0) });
    } }

  // ---- the spine: a burgundy back between two marble pillars, on one gold step and under one gold beam
  const XP = C[0] - W - .018, PR = .041, LO = C[1] - H - .012, HI = C[1] + H + .012;
  k.add(grid(3, 3, (u, v) => [C[0] - W + .012 - Math.sin(Math.PI * u) * .034, LO + (HI - LO) * v, ZB + .02 + (ZF - ZB - .04) * u]), { ...HIDE, color: (x, y, z, nx, ny) => mix('#5c0626', '#d02048', .3 + wave(LO, HI, y) * .6) });
  for (const Y of [-.1, .1]) k.add(k.box(.036, .032, ZF - ZB - .05, .005), { ...GOLD, at: [C[0] - W - .02, C[1] + Y, (ZB + ZF) / 2], color: brass });
  for (const z of [ZF - .02, ZB + .024]) {
    const shaft = k.turn([[PR, -H + .03], [PR * .97, 0], [PR * .88, H - .03]], 14), q = shaft.attributes.position;
    for (let i = 0; i < q.count; i++) if (Math.round(Math.atan2(q.getZ(i), q.getX(i)) / (TAU / 14)) % 2) { q.setX(i, q.getX(i) * .84); q.setZ(i, q.getZ(i) * .84); }
    k.add(crisp(shaft), { ...PALE, at: [XP, C[1], z], color: marble });
    for (const e of [1, -1]) k.add(k.turn([[PR * .95, -.05], [PR * 1.2, -.036], [PR * 1.02, -.03], [PR * 1.3, -.006]], 9), { ...GOLD, at: [XP, C[1] + e * H, z], rot: [e > 0 ? 0 : 180, 0, 0], color: brass });
  }
  for (const e of [1, -1]) {
    const g = k.plate([[-.036, .02], [-.02, .036], [.024, .036], [.066, -.008], [.166, -.008], [.166, -ZF - .034], [.052, -ZF - .034], [-.036, -.03]], .03, .008);
    k.add(g, { ...GOLD, at: [0, C[1] + e * (H + .006), 0], rot: [-90, 0, 0], color: (x, y, z, nx, ny, nz) => mix(brass(x, y, z, nx, ny, nz), '#c0621a', .55 * wave(.1, -.03, x) * Math.abs(ny)) });
  }
  for (const z of [ZF - .02, ZB + .024]) k.add(k.turn([[.024, 0], [.031, .012], [.021, .027], [0, .033]], 7), { ...GOLD, at: [XP, C[1] + H + .02, z], color: brass });

  // ---- the handle: walnut between the step and the beam
  k.add(k.turn([[.03, C[1] - H], [.0225, -.1], [.0225, .11], [.018, .135], [.031, .195], [.021, C[1] + H]], 8), { ...PALE, color: walnut });
  for (const y of [-.106, .108]) k.add(k.turn([[.022, -.013], [.036, 0], [.022, .013]], 8), { ...GOLD, at: [0, y, 0], color: brass });

  // ---- the counter: cheeks, rings between the wheels, and the bars you read it through
  const disc = (x, r, w, rim) => { const n = 9, at = (u, q, e) => { const a = (u - .5) * Math.PI * .98; return [HUB[0] + x + e, HUB[1] + Math.sin(a) * q, HUB[2] + Math.cos(a) * q]; }, side = (e, f) => k.add(grid(n, 1, (u, v) => at(u, v ? r : rim, e), f), { ...GOLD, color: brass });
    k.add(grid(n, 1, (u, v) => at(u, r, (v - .5) * w), true), { ...GOLD, color: brass }); if (rim < .05) { side(w / 2, false); side(-w / 2, true); } };
  for (const s of [1, -1]) { disc(s * (CELL * 1.5 + .011), R + .014, .024, .02); disc(s * CELL * .5, R + .006, .008, R - .004); k.add(k.turn([[.03, 0], [.02, .015], [0, .017]], 6), { ...GOLD, at: [HUB[0] + s * (CELL * 1.5 + .022), HUB[1], HUB[2] + .045], rot: [0, 0, -s * 90], color: '#ffe08a' }); }
  for (const s of [1, -1]) k.add(k.box(CELL * 3 + .03, .013, .014, .004), { ...GOLD, at: [HUB[0], HUB[1] + Math.sin(s * STEP / 2) * (R + .006), HUB[2] + Math.cos(STEP / 2) * (R + .006)], rot: [-s * 30, 0, 0], color: brass });
  for (const s of [1, -1]) k.add(k.box(CELL * 3 + .05, .02, .03, 0), { ...GOLD, at: [HUB[0], HUB[1] + s * (R + .008), ZF + .012], color: brass });

  // ---- the combination lock: a dial and a three-armed handle
  { const at = P(0, -.113, ZF + .01), up = (g, o) => k.add(g, { ...GOLD, at, rot: [90, 0, 0], color: brass, ...o });
    up(k.turn([[.069, 0], [.066, .017], [.056, .017], [.052, .008]], 15));
    up(k.turn([[.056, .009], [0, .01]], 15), { ...PALE, color: (x, y) => mix('#1c0a3a', '#5a2a86', (y - at[1]) * 9 + .5) });
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.add(new T.PlaneGeometry(.006, i % 3 ? .009 : .015), { ...PALE, at: [at[0] + Math.sin(a) * .046, at[1] + Math.cos(a) * .046, at[2] + .0125], rot: [0, 0, -a * 360 / TAU], color: i ? '#ffe9b8' : '#ff4a48' }); }
    for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * TAU / 3, c = Math.cos(a), s = Math.sin(a); k.add(k.rod(.011, .05, 5, .007), { ...GOLD, at: [at[0] + c * .028, at[1] + s * .028, at[2] + .034], rot: [0, 0, a * 360 / TAU - 90], color: brass }); k.add(k.ball(.0165, 6, 4), { ...GOLD, at: [at[0] + c * .056, at[1] + s * .056, at[2] + .034], color: brass }); }
    up(k.turn([[.016, 0], [.024, .034], [.018, .048], [0, .053]], 8)); }

  // ---- behind: the first tally, in gold. The last gate is one short
  [[-.072, .085], [.072, .085], [-.072, -.085], [.072, -.085]].forEach(([X, Y], g) => {
    const mark = (a, b, w) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = [-d[1] / l * w, d[0] / l * w], c = [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]]];
      k.add(loops0(c), { ...GOLD, color: (x, y, z, nx, ny) => mix('#ffb52e', '#fff0a8', ny * .5 + wave(-.14, .3, y) * .6) }); };
    const loops0 = c => { const m = (i, e) => { const q = c[i], o = c[3 - i]; return P(-(X + q[0] + (o[0] - q[0]) * e), Y + q[1] + (o[1] - q[1]) * e, ZB - (e ? .021 : .008)); };
      const v = []; const quad = (a, b, d, e) => v.push(...a, ...b, ...d, ...a, ...d, ...e); const lo = [0, 1, 3, 2].map(i => m(i, 0)), hi = [0, 1, 3, 2].map(i => m(i, .06)); quad(...hi); for (let i = 0; i < 4; i++) quad(lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]);
      const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(v, 3)); h.computeVertexNormals(); return h; };
    for (let i = 0; i < 4; i++) mark([-.042 + i * .028 + .004 * Math.sin(g * 3 + i), -.055], [-.042 + i * .028, .055 - .006 * (i % 2)], .0075);
    if (g < 3) mark([-.062, -.034], [.062, .036], .0075);
  });

  // ---- the abacus: a frame drawn out of the page edges
  const X1 = W + .128, ROWS = 5, PITCH = .066, rowY = i => (2 - i) * PITCH, ZA = (ZB + ZF) / 2;
  k.add(k.box(.024, PITCH * 4 + .1, .046, .008), { ...GOLD, at: P(X1, 0, ZA), color: brass });
  for (const s of [1, -1]) { k.add(k.box(X1 - W + .03, .022, .036, .007), { ...GOLD, at: P((X1 + W - .03) / 2, s * (PITCH * 2 + .04), ZA), color: brass }); k.add(k.ball(.019, 7, 5), { ...GOLD, at: P(X1, s * (PITCH * 2 + .056), ZA), color: brass }); }
  for (let i = 0; i < ROWS; i++) k.add(new T.CylinderGeometry(.0062, .0062, X1 - W + .03, 3, 1, true), { ...GOLD, at: P((X1 + W - .03) / 2, rowY(i), ZA), rot: [0, 0, 90], color: '#d98a24' });

  // ---- the takings, stacked in the page edges
  const TOP = C[1] + H - .02, stack = (X, z, r, n, lean) => {      // coins that do not quite line up
    for (let i = 0; i < n; i++) k.add(crisp(k.turn([[r - .003, 0], [r, .016], ...(i === n - 1 ? [[0, .016]] : [[r * .8, .017]])], 9)), { ...GOLD, at: [C[0] + X + lean * i * .019 + .003 * Math.sin(i * 2.4 + X * 50), TOP + i * .0195, z + .003 * Math.cos(i * 3.1)], rot: [0, i * 47, 0], color: (a, b, c, nx, ny, nz) => mix('#8a3c10', brass(a, b, c, nx, ny, nz), .45 + .55 * wave(0, .01, b - TOP - i * .0195)) });
    return [C[0] + X + lean * n * .019, TOP + n * .0195, z];
  };
  const tops = [stack(-.082, ZA - .012, .046, 5, .1), stack(.018, ZA + .014, .044, 3, -.06), stack(.104, ZA - .01, .042, 4, .12)];

  // ---- a ribbon to keep the place
  for (const f of [false, true]) k.add(grid(1, 3, (u, v) => { const y = v * .1, w = .5 * Math.sin(v * 3); return P(.07 + (u - .5) * .036 + .012 * Math.sin(v * 4), -H + .02 - y - (v === 1 ? Math.abs(u - .5) * .03 : 0), ZA + .02 + (u - .5) * .036 * w + (f ? -.0012 : 0)); }, !f), { ...PALE, color: (x, y) => mix('#0a7a78', '#3fe0c0', wave(-.24, -.12, y)) });

  // ---- the wheels of the counter (move, 1st): all six numbers are there, and 100 is always the next one up
  for (let c = 0; c < 3; c++) {
    const x0 = HUB[0] + (c - 1) * CELL, last = c === 2;
    k.add(new T.CylinderGeometry(R, R, CELL - .004, 18, 1, true).rotateZ(-Math.PI / 2).translate(x0, HUB[1], HUB[2]), { ...DRUM, color: (x, y, z) => { const a = Math.atan2(y - HUB[1], z - HUB[2]) / STEP, e = Math.abs(a - Math.round(a)); return last ? mix('#e8243c', '#8e0a2c', e * 1.7) : mix('#fffbe8', '#e6b878', e * 1.7); } });
    NUMBERS.forEach((num, i) => { for (const pts of DIGIT[num[c]]) {
      const shut = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < .001, n = pts.length, hw = .078, S = .098;
      const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
      const side = pts.map((p, j) => { const a = j ? dir(pts[j - 1], p) : shut ? dir(pts[n - 2], p) : dir(p, pts[1]), b = j < n - 1 ? dir(p, pts[j + 1]) : shut ? dir(p, pts[1]) : a, m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1, cs = Math.max(.6, l / 2); return [-m[1] / l * hw / cs, m[0] / l * hw / cs]; });
      k.add(grid(n - 1, 1, (u, v) => { const j = Math.round(u * (n - 1)), s = v ? 1 : -1, X = pts[j][0] + side[j][0] * s, Y = pts[j][1] + side[j][1] * s, a = i * STEP + Y * S / R; return [x0 + X * S * 1.02, HUB[1] + Math.sin(a) * (R + .0035), HUB[2] + Math.cos(a) * (R + .0035)]; }), { ...DRUM, color: last ? '#fff6dc' : '#3a0a2c' });
    } });
  }
  // ---- the beads (move, 2nd): the bottom row is one short
  const HUE = [['#c0182c', '#ff5a48'], ['#d9780a', '#ffc93a'], ['#128a4a', '#5fe07a'], ['#1464c0', '#4fc4ff'], ['#6a2cc0', '#c48aff']];
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < (i === 4 ? 1 : 2); j++) k.add(k.turn([[.009, -.021], [.03, -.005], [.03, .005], [.009, .021]], 8), { ...BEAD, at: P(W + .021 + j * .043, rowY(i), ZA), rot: [0, 0, 90], color: (x, y, z, nx, ny, nz) => mix(mix(HUE[i][0], HUE[i][1], ny * .5 + nz * .25 + .5), '#ffffff', .75 * wave(.55, 1, ny * .8 + Math.abs(nz) * .4)) });
  // ---- loose change (moves, 3rd)
  const MID = [C[0] + .01, TOP + .09, ZA];
  tops.forEach(([x, y, z], i) => k.add(crisp(k.turn([[0, 0], [.044, 0], [.046, .015], [.036, .017], [0, .009]], 11)), { ...COIN, at: [x + [.004, -.006, .004][i], y + .001, z], color: (a, b, c, nx, ny, nz) => mix(brass(a, b, c, nx, ny, nz), '#fff0a0', .35) }));

  // ---- animation
  const v = new T.Vector3(), turn = (m, h, e, off = [0, 0, 0], s = 1) => { m.rotation.set(...e); m.scale.setScalar(s); v.set(...h).multiplyScalar(s).applyEuler(m.rotation); m.position.set(h[0] - v.x + off[0] - HUB[0], h[1] - v.y + off[1] - HUB[1], h[2] - v.z + off[2] - HUB[2]); };
  return { pivot: HUB, animate({ t, power, pivot }) {
    const [drum, beads, coins] = pivot.children, go = power * power * (3 - 2 * power), c = (t + 1.2) % 5.2;
    // creeps up to 100, holds its breath, and slips back to 99
    const up = c < 2 ? 0 : c < 3.2 ? wave(2, 3.2, c) : c < 3.9 ? 1 - .03 * Math.abs(Math.sin(c * 22)) : 0, slip = c >= 3.9 ? Math.exp(-(c - 3.9) * 7) * Math.cos((c - 3.9) * 26) : 0;
    turn(drum, HUB, [STEP * ((up + slip * .55) * (1 - go) + go) + TAU * 2 * go, 0, 0]);
    beads.position.set(-HUB[0] + .034 * Math.max(go, up * .5 + slip * .3), -HUB[1], -HUB[2]);
    turn(coins, MID, [Math.sin(go * Math.PI * 2) * .5, go * 2.2, Math.sin(go * 5) * .2], [.07 * go, .15 * go + .006 * Math.max(0, slip), .06 * go], 1 + .16 * go);
  } };
}

export default {
  id: 'sg_first_ledger', name: "The First Ledger", base: 'tome', slot: 'off_hand', cls: 'hexer',
  note: 'Balanced nightly since the shop opened. It is one short.',
  hold: { turn: 26, tilt: -10, grip: 'clipboard' }, sky: 'ember',
  icon: ({ path, face, line, oval, star, group, repeat }) => {
    const ink = '#140c1f', bar = (d, w = 3) => line(d, ink, w + 3) + line(d, '#ffc83c', w) + line(d, '#fff0a0', w * .3);
    const zero = (x, y, c, h = 9) => '<ellipse cx="' + x + '" cy="' + y + '" rx="4" ry="' + (h - 2) + '" fill="none" stroke="' + c + '" stroke-width="3.7"/>', nine = (x, y, c) => '<ellipse cx="' + x + '" cy="' + (y - 3) + '" rx="3.9" ry="4.3" fill="none" stroke="' + c + '" stroke-width="3.6"/>' + line('M' + (x + 3.9) + ' ' + (y - 3) + 'Q' + (x + 3.8) + ' ' + (y + 6) + ' ' + (x - 3) + ' ' + (y + 8), c, 3.6);
    const pile = (x, y, n) => repeat(n, i => path('M' + (x - 7.4) + ' ' + (y - i * 4.6) + 'v-3.4q7.4 -3 14.8 0v3.4q-7.4 3 -14.8 0Z', '#ef9a1c', 2) + face('M' + (x - 6.2) + ' ' + (y - i * 4.6 - 3) + 'q6 -2.2 12.4 0v1.6q-6 2 -12.4 0Z', '#ffd84e')) + oval(x, y - n * 4.6 + 1, 7.4, 2.5, '#fff0a0', 1.8);
    const beads = ['#ff4a3c', '#ffb52a', '#45cc62', '#3aaef5', '#b06cff'], bead = (x, y, c) => path('M' + (x - 3.7) + ' ' + y + 'Q' + (x - 2.4) + ' ' + (y - 5) + ' ' + x + ' ' + (y - 5) + ' ' + (x + 2.4) + ' ' + (y - 5) + ' ' + (x + 3.7) + ' ' + y + ' ' + (x + 2.4) + ' ' + (y + 5) + ' ' + x + ' ' + (y + 5) + ' ' + (x - 2.4) + ' ' + (y + 5) + ' ' + (x - 3.7) + ' ' + y + 'Z', c, 1.7) + oval(x - .7, y - 2.2, 1.3, 1.2, '#ffffffc8', 0);
    return group('translate(3 5) scale(.92) rotate(-4 50 50)',
      // the abacus, pages and ribbon behind
      path('M62 84 63 97 67.4 93.6 72 96 70 84Z', '#22c2aa', 2) + bar('M76 32H94.5V81H76', 3) + repeat(5, i => line('M76 ' + (38.6 + i * 9.2) + 'H94', '#b8651a', 1.6)) + repeat(9, i => bead(83 + (i % 2) * 7, 38.6 + (i >> 1) * 9.2, beads[i >> 1])) +
      path('M70 26H79V88H70Z', 'page', 2) + line('M76.6 28V86', '#c98a45', 1.1) + pile(41, 24.6, 3) + pile(56.4, 24.6, 2) + pile(70, 24.6, 4) +
      // the cover
      path('M27 24H74V90H27Z', '#a80f36', 2.8) + face('M28.4 25.4H72.6V31H28.4Z', '#ff5a5e') + face('M28.4 80H72.6V88.6H28.4Z', '#5e0630') + path('M74 90H62L74 78Z', '#ffc83c', 2) +
      // the lock
      oval(51.4, 76, 10.4, 10.4, '#f2a322', 2.4) + oval(51.4, 76, 7.2, 7.2, '#3c1a72', 1.4) + line('M51.4 76V67.6 M51.4 76 44.4 80.2 M51.4 76 58.4 80.2', ink, 5.4) + line('M51.4 76V67.6 M51.4 76 44.4 80.2 M51.4 76 58.4 80.2', '#ffd44a', 3) + oval(51.4, 76, 3, 3, '#fff0a0', 1.4) +
      // the counter: 099, with 100 peeping over the top
      path('M25.6 34.4Q26 31 29.4 31H73.4Q77 31 77.2 34.4L78 48.4 77.2 62.4Q77 66 73.4 66H29.4Q26 66 25.6 62.4L24.8 48.4Z', '#e8961c', 2.8) + face('M27.4 35Q27.6 32.8 30 32.8H73Q75.2 32.8 75.4 35L75.8 41H27Z', '#ffe27a') +
      path('M30 36H44V61.6H30Z', '#fff6dc', 1.8) + path('M44 36H58.4V61.6H44Z', '#fff6dc', 1.8) + path('M58.4 36H72.8V61.6H58.4Z', '#e8203c', 1.8) + face('M31 37H43V39.6H31Z M45 37H57.4V39.6H45Z', '#d9a86c') + face('M59.4 37H71.8V39.6H59.4Z', '#8e0a2c') + face('M31 58H43V60.6H31Z M45 58H57.4V60.6H45Z', '#e6bd84') + face('M59.4 58H71.8V60.6H59.4Z', '#a80c2e') +
      zero(37, 49, '#2c0a2c', 10) + nine(51.2, 49, '#2c0a2c') + nine(65.6, 49, '#fff6dc') +
      // pillar, handle, beam and step
      path('M8.6 24H15L15.6 90H8Z', '#b5642a', 2.4) + line('M10.8 28V86', '#f0a860', 1.4) + path('M6.8 52H16.8V56.4H6.8Z', '#ffc83c', 1.8) +
      path('M18.6 28H29L30 88H17.6Z', '#fff6ea', 2.6) + line('M21.6 34 21.2 82 M25 34V82', '#c9b2cc', 1.5) + path('M16.4 26H31.2L29.4 33H18.2Z', '#ffc83c', 2) + path('M17.8 82H29.8L31.6 89H16Z', '#ffc83c', 2) +
      path('M4.8 20.6H33.6V27H4.8Z', '#f5ab28', 2.6) + face('M6.2 21.8H32.4V23.6H6.2Z', '#fff0a0') + path('M4.8 87.6H33.6V94H4.8Z', '#f5ab28', 2.6) + face('M6.2 88.8H32.4V90.4H6.2Z', '#fff0a0') + path('M18.6 20.6Q19 15 23.8 15 28.6 15 29 20.6Z', '#ffc83c', 2) + oval(22.4, 17.8, 1.4, 1, '#fffbe0', 0)) + star(90, 14, .7) + star(9, 9, .5);
  },
  build,
};
