// Grandmother's Recipe Book: a fat gingham cook book that Grandmother Underfloor has grown into. The cover is her face, the
// recipe pocket is her lower jaw (lace for teeth), and the wooden spoon tied to the spine is what you hold it by.
// Book space: X, Y from the middle of the cover (C); the front cover stands at front(X, Y), the back one at back(X, Y).
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = [.262, .085], W = .168, H = .21;      // the spoon is at x 0, so the spine clears the knuckles
const pillow = (X, Y) => Math.max(0, 1 - (X / W) ** 4) * Math.max(0, 1 - (Y / H) ** 4);
const front = (X, Y) => .148 + .03 * pillow(X, Y) + .016 * X / W + .01 * (X / W) * (Y / H);
const back = (X, Y) => -.008 - .022 * pillow(X, Y) - .012 * X / W;
// the smile: S is the lower lip, U the upper; both meet at the corners, which are a little too far out
const M = .146, S = X => -.064 + 3.3 * X * X, U = X => S(X) + .05 * (1 - (X / M) ** 2);
const HINGE = [C[0], C[1] - .188, .16], ROOT = [C[0], C[1] - .045, .15];

const F = 1.16, O = [.062, .06, .03], CLEAR = .036;      // the book is drawn at one size, then grown from the spine and stood clear of the cuff

function build(hand) {
  const grow = (p, f = F) => p.map((c, i) => O[i] + (c - O[i]) * f), out = p => { const q = grow(p); q[2] += CLEAR; return q; };
  const k = { ...hand, add: (g, o) => hand.add(g, { ...o, at: out(o.at || [0, 0, 0]), scale: (Array.isArray(o.scale) ? o.scale : [o.scale || 1, o.scale || 1, o.scale || 1]).map(c => c * F), color: typeof o.color === 'function' ? (x, y, z, ...n) => o.color(...grow([x, y, z - CLEAR], 1 / F), ...n) : o.color }) };
  const T = k.THREE, mix = k.mix;
  // ---- helpers
  const grid = (nu, nv, fn, flip) => {      // fn(u, v) in 0..1, seen from +Z when u runs right and v up
    const p = [], idx = [], g = new T.BufferGeometry();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1; idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const cells = (nu, pick, shade) => { let n = 0; return (x, y, z, ...r) => { const q = Math.floor(n++ / 6); return shade(pick(q % nu, Math.floor(q / nu)), x - C[0], y - C[1], z, ...r); }; };
  const P = (X, Y, z) => [C[0] + X, C[1] + Y, z];
  const CLOTH = { surface: 'cloth' }, WOOD = { surface: 'paper' }, GOLD = { surface: 'gold' }, JAW = { surface: 'cloth', part: 'motion' }, LICK = { part: 'motion' }, SHROOM = { surface: 'mushroom_cap', part: 'motion' };
  // ---- paints
  const brass = (x, y, z, nx, ny, nz) => mix(mix('#b0601a', '#ffcf50', ny * .4 + nz * .25 + .5), '#fff6c8', Math.max(0, ny) * .55);
  const lace = (x, y, z, nx, ny, nz) => mix('#e2bd8e', '#fffaea', .55 + ny * .4 + Math.abs(nz) * .25);
  const gingham = (i, j) => (i + j) % 2 ? '#f0705a' : i % 2 ? '#fff3da' : '#c81a24';
  const worn = (c, X, Y) => mix(mix(c, '#5a0d2a', .34 * wave(-.1, -.215, Y) + .2 * wave(.12, .17, Math.abs(X))), '#fff0c0', .16 * wave(0, .2, Y));

  // ---- the covers: padded gingham in front and behind, lace round both
  for (const [f, s] of [[front, 1], [back, -1]]) {
    const at = (u, v) => { const X = -W + 2 * W * u, Y = -H + 2 * H * v; return P(X, Y, f(X, Y)); };
    k.add(grid(7, 9, at, s < 0), { ...CLOTH, color: cells(7, gingham, worn) });
    const rim = []; const nx = 7, ny = 9;
    for (let i = 0; i < nx; i++) rim.push([-W + 2 * W * i / nx, -H]); for (let i = 0; i < ny; i++) rim.push([W, -H + 2 * H * i / ny]);
    for (let i = 0; i < nx; i++) rim.push([W - 2 * W * i / nx, H]); for (let i = 0; i < ny; i++) rim.push([-W, H - 2 * H * i / ny]);
    const n = rim.length, wall = grid(n, 1, (u, v) => { const [X, Y] = rim[Math.round(u * n) % n]; return P(X, Y, f(X, Y) - s * .02 * (1 - v)); }, s < 0);
    k.add(wall, { ...CLOTH, color: '#a3142a' });
    k.add(grid(1, 1, (u, v) => { const [x, y, z] = at(u, v); return [x, y, f(-W + 2 * W * u, -H + 2 * H * v) - s * .02 - s * .03 * pillow(-W + 2 * W * u, -H + 2 * H * v)]; }, s > 0), { ...CLOTH, color: '#8a5a38' });
    // scallops
    for (let i = 0; i < n; i++) {
      const a = rim[i], b = rim[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), o = [d[1] / l, -d[0] / l]; if (a[0] < -W + .001 && b[0] < -W + .001) continue;
      const pt = (t, e) => { const X = a[0] + d[0] * t + o[0] * e, Y = a[1] + d[1] * t + o[1] * e; return P(X, Y, f(a[0] + d[0] * t, a[1] + d[1] * t) + s * (e < 0 ? .004 : -.002)); };
      const ring = [pt(0, -.012), pt(1, -.012), pt(1, .006), pt(.76, .027), pt(.24, .027), pt(0, .006)], g = new T.BufferGeometry(), v = [];
      for (let j = 1; j < 5; j++) for (const q of s > 0 ? [0, j + 1, j] : [0, j, j + 1]) v.push(...ring[q]);
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      if (g.attributes.normal.getZ(0) * s < 0) { const q = g.attributes.position.array; for (let e = 0; e < q.length; e += 9) for (let c = 0; c < 3; c++) { const h = q[e + 3 + c]; q[e + 3 + c] = q[e + 6 + c]; q[e + 6 + c] = h; } g.computeVertexNormals(); }
      k.add(g, { ...CLOTH, color: (x, y) => { const X = Math.abs(x - C[0]) - W, Y = Math.abs(y - C[1]) - H; return mix('#f0cfa2', '#fffcf0', Math.max(X, Y) * 40 + .5); } });
    }
  }

  // ---- the pages: swollen with damp, no two the same width
  { const n = 11, seed = [0, .6, .2, .9, .3, 1, .4, .8, .1, .7, .25], z0 = (X, Y) => back(X, Y) + .018, z1 = (X, Y) => front(X, Y) - .018, tone = i => i % 2 ? '#fff4d4' : '#dba868';
    const pg = (i, X, Y) => P(X, Y, z0(X, Y) + (z1(X, Y) - z0(X, Y)) * i / n), hw = i => W - .024 + .014 * seed[i % n], hh = i => H - .024 + .014 * seed[(i + 4) % n];
    for (let i = 0; i < n; i++) {
      const c = (x, y) => mix(tone(i), i % 3 ? '#fff9e6' : '#b9c46a', .3 * seed[i] + (i % 3 ? 0 : .3 * wave(.2, -.1, y)));
      const w = X => .004 * Math.sin(X * 60 + i);
      k.add(grid(1, 4, (u, v) => { const Y = -hh(i) + 2 * hh(i) * v; return pg(i + 1 - u, hw(i) + w(Y), Y); }), { ...WOOD, color: c });
      k.add(grid(4, 1, (u, v) => { const X = -W + .01 + (W + hw(i) - .01) * u; return pg(i + 1 - v, X, hh(i) + w(X)); }), { ...WOOD, color: c });
      k.add(grid(2, 1, (u, v) => { const X = -W + .01 + (W + hw(i) - .01) * u; return pg(i + v, X, -hh(i)); }), { ...WOOD, color: c });
    } }
  // cards and cuttings stuffed in anywhere
  const card = (X, Y, z, w, h, r, tilt, c) => {
    k.add(k.box(w, h, .005, 0), { ...WOOD, at: P(X, Y, z), rot: [tilt, 0, r], color: (x, y, e, nx, ny) => mix(c, '#fffdf0', .35 + ny * .3) });
    for (const j of [0, 1]) k.add(new T.PlaneGeometry(w * .7, .007), { ...WOOD, at: P(X - Math.sin(r / 57.3) * (h * .5 - .016 - j * .015), Y + Math.cos(r / 57.3) * (h * .5 - .016 - j * .015), z + .0035), rot: [tilt, 0, r], color: j ? '#8a6a5c' : '#d0322c' });
  };
  card(.1, .2, .118, .11, .12, -9, 0, '#ffe08a'); card(-.075, .195, .092, .1, .12, 8, 0, '#bfe6a0'); card(.03, .19, .05, .12, .11, -4, 0, '#ffc9a0');
  card(.16, -.12, .06, .12, .1, -78, 0, '#ffe08a'); card(.155, .02, .1, .1, .1, -97, 0, '#bfe6a0');

  // ---- the spine: plump green cloth with bands
  k.add(grid(6, 8, (u, v) => { const a = Math.PI * (1 - u), Y = -H + 2 * H * v, puff = .034 + .006 * Math.cos(v * Math.PI * 8), z0 = back(-W, Y), z1 = front(-W, Y); return P(-W + .006 - Math.sin(a) * puff, Y, (z0 + z1) / 2 + Math.cos(a) * -(z1 - z0) / 2 * 1.02 * -1); }), { ...CLOTH, color: cells(6, (i, j) => j === 1 || j === 6 ? '#ffd77a' : (i + j) % 2 ? '#2f7d34' : '#4b9e36', (c, X, Y, z, nx, ny) => mix(mix(c, '#12381f', .5 * wave(.0, -.21, Y)), '#e6f58a', .12 + Math.max(0, ny) * .3)) });

  // ---- the spoon: the grip, the bowl on top, a taste of something in it
  hand.add(k.turn([[0, -.2], [.021, -.193], [.027, -.17], [.0225, -.12], [.0215, .1], [.019, .24], [.016, .27], [.018, .315]], 8), { ...WOOD, color: (x, y, z, nx, ny, nz) => mix(mix('#8a4a1c', '#e0a050', wave(-.2, .1, y) * .5 + .3 + nx * -.15 + nz * .2), '#5a2c14', .5 * wave(-.15, -.2, y)) });
  hand.add(k.ball(1, 10, 6), { ...WOOD, at: [0, .348, 0], scale: [.05, .07, .024], color: (x, y, z, nx, ny, nz) => mix('#a35e26', '#f3bd6c', ny * .3 + nz * .3 + .5) });
  hand.add(k.ball(1, 8, 4), { ...WOOD, at: [0, .351, .01], scale: [.037, .052, .02], color: (x, y) => mix('#c8201c', '#ff7a3a', (y - .313) * 14) });
  // crochet loops hold it to the spine
  for (const y of [-.112, -.094, .1, .236, .254]) hand.add(k.tube([[-.026, y, 0], [0, y + .004, .028], [.03, y, .038], [.078, y, .085], [.08, y - .002, .04], [.032, y, -.022], [0, y - .004, -.028], [-.026, y, 0]], .0085, 7, 4), { ...CLOTH, color: lace });

  // ---- her face: spectacles, button eyes, a nose, cheeks
  const EY = .078, EX = .064;
  for (const s of [1, -1]) {
    const z = front(s * EX, EY) + .012, e = P(s * EX, EY, z);
    k.add(k.ring(.055, .0092, 14, 4), { ...GOLD, at: [e[0], e[1], z + .006], rot: [0, s * 5, 0], color: brass });
    k.add(k.turn([[.05, -.012], [.036, .002], [0, .009]], 14), { ...CLOTH, at: e, rot: [90, 0, 0], color: (x, y) => mix('#f1c99c', '#fffdf4', .75 - (y - e[1]) * 8) });
    k.add(k.turn([[.031, 0], [.0305, .01], [.022, .013], [0, .01]], 11), { ...GOLD, at: [e[0] - s * .006, e[1] - .008, z + .005], rot: [90, 0, 0], color: (x, y) => mix('#1b0a14', '#7a3a2a', (y - e[1]) * 12 + .25) });
    for (const q of [1, -1]) k.add(k.ball(.0052, 4, 3), { ...CLOTH, at: [e[0] - s * .006 + q * .0085, e[1] - .008, z + .0155], color: '#ffd9a0' });
    k.add(k.ball(.0095, 5, 3), { ...CLOTH, at: [e[0] - s * .006 + .012, e[1] + .008, z + .017], scale: [1, 1, .5], color: '#ffffff' });
    // a kind, heavy lid
    k.add(k.turn([[.052, 0], [.041, .014], [0, .021]], 12), { ...CLOTH, at: [e[0], e[1] + .038, z - .004], rot: [90, s * -15, 0], scale: [1, 1, .36], color: (x, y) => mix('#c45a48', '#ffc3a0', (y - e[1] - .015) * 26) });
    k.add(k.ball(1, 7, 4), { ...CLOTH, at: P(s * .134, .018, front(s * .134, .018) + .002), scale: [.025, .021, .012], color: '#ff8a86' });
  }
  k.add(k.tube([P(-.018, EY + .008, front(0, EY) + .018), P(0, EY + .018, front(0, EY) + .024), P(.018, EY + .008, front(0, EY) + .018)], .0075, 4, 5), { ...GOLD, color: brass });
  k.add(k.turn([[.012, -.012], [.026, 0], [.022, .017], [0, .026]], 9), { ...CLOTH, at: P(0, .036, front(0, .036) + .006), rot: [78, 0, 0], color: (x, y) => mix('#e0a070', '#fff3dc', (y - C[1] - .02) * 34) });

  // a blue rinse of mould, set in curls
  for (const [X, Y, r] of [[-.112, .192, .034], [-.062, .207, .036], [0, .212, .031], [.062, .207, .036], [.112, .19, .034], [-.152, .16, .026], [.152, .156, .026]]) k.add(k.ball(r, 7, 4), { ...CLOTH, at: P(X, Y, front(X, Y) + .006), rot: [0, 0, X * 400], scale: [1, 1, .8], color: (x, y, z, nx, ny, nz) => mix('#5f9fb0', '#f2fffb', ny * .45 + nz * .3 + .42) });

  // ---- the mouth behind the pocket, the upper lip and its lace teeth
  const along = (n, m = M) => Array.from({ length: n }, (_, i) => -m + 2 * m * i / (n - 1));
  const jz = (X, Y, t) => front(X, Y) + .008 + (.036 * Math.sin(Math.PI * (.12 + .7 * t))) * (1 - (X / M) ** 4);
  const jaw = (u, t) => { const X = -M + 2 * M * u, B = -.19 + 14 * Math.max(0, Math.abs(X) - .085) ** 2, Y = B + (S(X) - B) * t; return [X, Y - .034 * t * (X / M) ** 6, jz(X, Y, t)]; };
  k.add(grid(10, 3, (u, v) => { const [X, B] = jaw(.02 + .96 * u, .04), Y = B + (U(X) - B) * v; return P(X, Y, front(X, Y) + .003); }), { ...CLOTH, color: (x, y) => mix('#2a0616', '#7a1020', (y - C[1] + .16) * 3) });
  k.add(k.tube(along(9).map(X => P(X, U(X), front(X, U(X)) + .008)), u => .006 + .009 * Math.sin(Math.PI * u) ** .5, 12, 5), { ...CLOTH, color: (x, y, z, nx, ny) => mix('#b3122a', '#ff6a5a', ny * .5 + .45) });
  const tooth = (X, y, h, up, z, o) => k.add(grid(3, 2, (u, v) => { const x = 2 * u - 1, e = 2 * v - 1; return P(X + x * .0192 * (v > .9 ? .88 : 1), y + up * h * (e - (v > .9 ? .3 * x * x : 0)), z + .009 * (1 - x * x) * (v > .9 ? .5 : 1)); }, up < 0), { ...o, color: (a, b, c, nx, ny) => mix('#ecc792', '#fffdf2', .8 + ny * up * .4 - Math.abs(nx) * .5) });
  for (const X of along(7, .115)) { const g = U(X) - S(X); tooth(X, U(X) - .006 - g * .22, g * .32 + .003, -1, front(X, U(X)) + .008, CLOTH); }

  // ---- the jaw: the recipe pocket, hinged at the foot of the cover (moves, 1st)
  k.add(grid(10, 4, (u, t) => P(...jaw(u, t))), { ...JAW, color: (x, y, z, nx, ny, nz) => mix(mix('#8e0f26', '#e5342c', wave(-.2, -.04, y - C[1])), '#ff8a5c', Math.max(0, ny) * .6) });
  k.add(grid(10, 1, (u, v) => { const [X, Y, z] = jaw(u, 1); return P(X, Y + .002 * v, z + (front(X, Y) + .004 - z) * v); }), { ...JAW, color: '#ff7a60' });
  k.add(grid(10, 1, (u, v) => { const [X, Y] = jaw(u, v); return P(X, Y, front(X, Y) + .004); }, true), { ...JAW, color: '#5a0c1c' });
  for (const X of along(7, .115)) { const g = U(X) - S(X); tooth(X, S(X) + g * .16, g * .3 + .003, 1, jz(X, S(X), 1) - .006, JAW); }
  // running stitch and a heart-shaped patch
  for (const X of along(9, .12)) { const [a, Y, z] = jaw((X + M) / 2 / M, .8); k.add(new T.PlaneGeometry(.019, .0065), { ...JAW, at: P(a, Y, z + .0035), rot: [0, 0, Math.atan(7.8 * .8 * X) * 57.3], color: '#ffe9b8' }); }

  { const sewn = (pts, color) => { const g = new T.ShapeGeometry(new T.Shape(pts.map(q => new T.Vector2(...q)))), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const X = q.getX(i), Y = q.getY(i); q.setXYZ(i, ...P(X, Y, jz(X, Y, (Y + .19) / (S(X) + .19)) + .004)); } g.computeVertexNormals(); k.add(g, { ...JAW, color }); };
    sewn([[0, -.168], [.031, -.137], [.028, -.118], [.012, -.115], [0, -.127], [-.012, -.115], [-.028, -.118], [-.031, -.137]], (x, y) => mix('#f4c98e', '#fffbea', (y - C[1] + .165) * 22));
    for (const e of [1, -1]) sewn([[.036, -.142], [.054, -.127], [.082, -.133], [.058, -.147]].map(([a, b]) => [a * e, b]), (x, y) => mix('#5aa832', '#c4ea5c', (y - C[1] + .15) * 40)); }

  // ---- the tongue: a ribbon bookmark that licks (moves, 2nd)
  { const line = [[0, .0, -.0], [0, .012, .05], [0, .006, .1], [0, -.03, .135], [0, -.075, .14], [0, -.11, .125]];
    k.add(grid(2, 5, (u, v) => { const q = line[Math.round(v * 5)], w = .034 - .006 * v; return [ROOT[0] + (u - .5) * 2 * w, ROOT[1] + q[1] + (v === 1 && u === .5 ? .024 : 0), ROOT[2] + q[2] + (u === .5 ? -.006 : 0)]; }, true), { ...LICK, color: (x, y, z) => mix('#d02a62', '#ff86a4', (z - ROOT[2]) * 8) });
    k.add(grid(2, 5, (u, v) => { const q = line[Math.round(v * 5)], w = .034 - .006 * v; return [ROOT[0] + (u - .5) * 2 * w, ROOT[1] + q[1] - .006 + (v === 1 && u === .5 ? .024 : 0), ROOT[2] + q[2] - .006]; }), { ...LICK, color: '#a01c4c' }); }

  // ---- toadstools for a bun (move, 3rd)
  const stool = (x, y, z, r, h, rx, rz, c, dots) => {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx / 57.3, 0, rz / 57.3)), o = { ...SHROOM, at: [x, y, z], rot: [rx, 0, rz] }, up = (a, b, d) => new T.Vector3(a, b, d).applyMatrix4(m).add(new T.Vector3(x, y, z)).toArray();
    k.add(k.turn([[r * .34, -.05], [r * .3, h * .5], [r * .24, h]], 6), { ...o, color: (a, b) => mix('#d9b184', '#fff3d6', (b - y) / h) });
    k.add(k.turn([[r * .2, h * .9], [r * .95, h - r * .05], [r * .97, h + r * .22], [r * .6, h + r * .64], [0, h + r * .8]], r > .05 ? 12 : 9), { ...o, color: (a, b, d, nx, ny) => ny < -.2 ? '#f6dcae' : mix(c[0], c[1], ny * .7 + .25) });
    for (const [a, e, s] of dots) { const q = r * (e < .3 ? .2 : .74), hh = e < .3 ? r * .79 : r * .54; k.add(k.turn([[1, -.5], [0, .7]], 6), { ...SHROOM, at: up(Math.cos(a) * q, h + hh, Math.sin(a) * q), scale: [s * r, s * r * .45, s * r], rot: [rx, 0, rz], color: '#fff6e2' }); }
  };
  const ring = (n, a = .5, s = .2) => [[0, 0, s * 1.15], ...Array.from({ length: n }, (_, i) => [a + i * 6.283 / n, 1, i % 2 ? s * .75 : s])];
  stool(C[0] + .005, C[1] + H - .01, .088, .088, .075, 4, -4, ['#a80f22', '#ff4a30'], ring(5));
  stool(C[0] - .118, C[1] + H - .01, .07, .046, .05, -6, 16, ['#b0561a', '#ffb648'], ring(4, 1, .19));
  stool(C[0] + .115, C[1] + H - .01, .06, .04, .038, -10, -20, ['#a80f22', '#ff5a34'], ring(3, 1.2, .2));
  stool(C[0] + W - .02, C[1] + .1, .04, .034, .05, 0, -62, ['#b0561a', '#ffc25a'], []);

  // ---- behind: a doily of mycelium, spun out from one little cap
  { const D = [0, .0], at = (a, r) => { const X = Math.cos(a) * r, Y = Math.sin(a) * r * 1.2; return [X, Y]; }, up = (X, Y, e = .004) => P(X, Y, back(X, Y) - e), A = 12;
    const strip = (a, b, w) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w]; k.add(grid(1, 1, (u, v) => { const q = v ? b : a, s = u ? 1 : -1; return up(q[0] + n[0] * s, q[1] + n[1] * s); }), { ...CLOTH, color: lace }); };
    for (let i = 0; i < A; i++) { const a = i / A * 6.283, b = (i + 1) / A * 6.283, m = (a + b) / 2; strip(at(a, .03), at(a, .078), .0045); strip(at(a, .078), at(m, .125), .004); strip(at(b, .078), at(m, .125), .004); strip(at(a, .05), at(b, .05), .004); strip(at(a, .08), at(b, .08), .0045); }
    k.add(k.turn([[.036, 0], [.03, .014], [0, .022]], 10), { ...CLOTH, at: up(0, 0), rot: [-90, 0, 0], color: (x, y) => mix('#a80f22', '#ff5a34', (y - C[1] + .03) * 16) }); }

  // ---- animation
  const place = (m, at, rx, s = [1, 1, 1]) => { const h = out(at), v = new T.Vector3(...h).multiply(new T.Vector3(...s)).applyEuler(new T.Euler(rx, 0, 0)); m.rotation.x = rx; m.scale.set(...s); m.position.set(h[0] - v.x, h[1] - v.y, h[2] - v.z); };
  return { pivot: [0, 0, 0], animate({ t, power, pivot }) {
    const [jaw, lick, caps] = pivot.children, talk = Math.max(0, Math.sin(t * 1.1)) * Math.abs(Math.sin(t * 7)) * .22;
    place(jaw, HINGE, .03 + talk + power * .72);
    const l = Math.max(.02, power); place(lick, ROOT, 0, [.6 + .4 * l, l, l]);
    place(caps, [C[0], C[1] + H - .03, .08], 0, [1 + .03 * Math.sin(t * 2.2), 1 - .04 * Math.sin(t * 2.2) + power * .35, 1]);
  } };
}

export default {
  id: 'sg_recipe_book', name: "Grandmother's Recipe Book", base: 'tome', slot: 'off_hand', cls: 'hexer',
  note: 'Serves everyone, dear. It has been asking about you.',
  hold: { turn: 26, tilt: -10, grip: 'clipboard' }, sky: 'mint',
  icon: ({ path, face, line, oval, star, group, repeat }) => {
    const lens = x => oval(x, 49, 10.6, 10.6, '#fffaf0', 0) + oval(x + (x < 56 ? 1 : -1), 50.5, 6.3, 6.6, '#2a0f1a', 0) + oval(x + (x < 56 ? 3 : 1), 47.6, 2.2, 2.2, '#ffffff', 0) + oval(x + (x < 56 ? -.6 : -2.6), 52.4, .9, .9, '#ffcf8a', 0) + oval(x + (x < 56 ? 2.4 : .4), 52.4, .9, .9, '#ffcf8a', 0) +
      group('rotate(' + (x < 56 ? -14 : 14) + ' ' + x + ' 42)', face('M' + (x - 11) + ' 45Q' + (x - 9) + ' 37 ' + x + ' 37Q' + (x + 9) + ' 37 ' + (x + 11) + ' 45Q' + x + ' 42 ' + (x - 11) + ' 45Z', '#e58870')) + oval(x, 49, 10.6, 10.6, 'none', 5) + '<ellipse cx="' + x + '" cy="49" rx="10.6" ry="10.6" fill="none" stroke="#ffc43c" stroke-width="2.8"/>' + line('M' + (x - 8) + ' 42Q' + (x - 5) + ' 38.6 ' + x + ' 38.6', '#fff3b8', 1.2);
    const cap = (x, y, k, a, c, dots) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + k + ')', path('M-4.5 12Q-3 4 -4 -2H4Q3 4 4.5 12Z', '#ffe7bf', 2.2 / k) + path('M-16 1Q-16 -14 0 -15Q16 -14 16 1Q0 6 -16 1Z', c[0], 2.6 / k) + face('M-14 0Q0 4.4 14 0Q14 -5 11 -8Q8 -1 -4 -1.6Q-11 -2 -14 0Z', c[1]) + dots);
    return group('translate(7 9) scale(.865) rotate(-5 50 50)',
      // pages, spine, cards
      path('M34 27H88L90 91H34Z', 'page', 2.6) + line('M85.5 32 87 88', '#c98a45', 1.3) + path('M80 63 93 66 90 80 80 77Z', '#c9eda6', 1.8) + path('M66 30 69 15 84 18 82 32Z', '#ffe08a', 1.8) + line('M71.5 19.5 80.5 21.4', '#d0322c', 1.8) +
      path('M34 27Q24 28 25 40 23 50 25 60 23 70 25 80 24 91 34 92Z', '#3f9a35', 2.6) + face('M25 37H33V42H25Z M25 77H33V82H25Z', '#ffd77a') +
      cap(40, 22, .62, -14, ['#ffa733', '#d9701c'], oval(-6, -8, 2.6, 2, '#fff6e2', 0) + oval(5, -9, 2.6, 2, '#fff6e2', 0)) + cap(58, 17, 1.12, 2, ['#f0332a', '#b0142a'], oval(-8, -7, 3, 2.6, '#fff6e2', 0) + oval(1, -11, 3.2, 2.2, '#fff6e2', 0) + oval(9, -6, 2.8, 2.6, '#fff6e2', 0) + oval(0, -3.6, 2.4, 1.6, '#fff6e2', 0)) +
      // lace, gingham
      repeat(8, i => oval(35.5 + i * 6.3, 91.5, 3.7, 3.7, '#fff6e2', 1.5) + oval(82.5, 36 + i * 7.4, 3.4, 4, '#fff6e2', 1.5)) +
      path('M31 29H82L82.5 91H31Z', '#fff0d2', 2) + repeat(4, i => face('M' + (32 + i * 14.6) + ' 30H' + Math.min(81.6, 39.3 + i * 14.6) + 'V90H' + (32 + i * 14.6) + 'Z', '#e02a30a6') + face('M32 ' + (30 + i * 16) + 'H81.6V' + (38 + i * 16) + 'H32Z', '#e02a3096')) +
      // the grin and the pocket under it
      path('M31 60Q56 72 81 60Q82 72 78 86Q56 91 35 86Q30 72 31 60Z', '#4a0818', 2) + path('M34 63.6Q56 74.4 78 63.6L74 70.4Q56 79.6 38 70.4Z', '#fffaea', 1.4) + line('M43 66.8 44.6 73 M49.6 68.4 50.4 75.4 M56 69V76 M62.4 68.4 61.6 75.4 M69 66.8 67.4 73', '#c98a62', 1.3) +
      path('M31.5 62Q56 90 80.5 62Q83 74 78 87.5Q56 92 34 87.5Q29 74 31.5 62Z', '#e22c2c', 2.2) + face('M32 72Q32 82 35 86.6Q56 90.6 77 86.6Q80 82 80.4 72Q76 83 56 84Q36 83 32 72Z', '#a80f26') + '<path d="M35 69Q56 84 77 69" fill="none" stroke="#ffe9b8" stroke-width="1.6" stroke-dasharray="3 3"/>' +
      face('M56 88.6 50.6 83.4Q50 79.8 53.2 79.8 55 79.8 56 81.6 57 79.8 58.8 79.8 62 79.8 61.4 83.4Z', '#fff3d6') + face('M48.4 84.6 40 81.6 43.4 85.8Z M63.6 84.6 72 81.6 68.6 85.8Z', '#9be04a') +
      line('M31 60.4Q56 73 81 60.4', '#140c1f', 7) + line('M31 60.4Q56 73 81 60.4', '#ff5a4c', 4) + oval(31, 59.6, 3.6, 3.4, '#ff9a92', 1.6) + oval(81, 59.6, 3.6, 3.4, '#ff9a92', 1.6) +
      // spectacles, nose, blue rinse
      lens(44) + lens(68) + line('M53.6 45.6Q56 43 58.4 45.6', '#140c1f', 4.6) + line('M53.6 45.6Q56 43 58.4 45.6', '#ffc43c', 2.4) + oval(56, 57.2, 4.4, 3.8, '#ffd9a8', 1.6) +
      [[33.5, 37, 4.6], [79.5, 37, 4.6], [39, 31, 5.4], [73.6, 31, 5.4], [47.4, 28.6, 5.4], [65, 28.6, 5.4], [56.2, 28, 5.2]].map(([x, y, q]) => oval(x, y, q, q, '#8fd0dc', 1.8) + oval(x - .8, y - 1.2, q * .55, q * .5, '#ecfffb', 0)).join('') +
      // the spoon, tied on
      path('M11.6 32H17.4L18 92Q14.5 96 11 92Z', '#d98c3c', 2.6) + line('M13.6 34V90', '#ffd08a', 1.3) + oval(14.5, 21, 8.2, 11.6, '#e8a24c', 2.8) + oval(14.5, 21.5, 5, 7.8, '#e8361f', 1.4) + line('M12 18Q12.4 15.6 14.6 15', '#ffb48a', 1.5) +
      repeat(2, i => line('M10 ' + (42 + i * 41) + 'L30 ' + (43 + i * 41) + ' M10 ' + (46 + i * 41) + 'L30 ' + (47 + i * 41), '#140c1f', 4.4) + line('M10 ' + (42 + i * 41) + 'L30 ' + (43 + i * 41) + ' M10 ' + (46 + i * 41) + 'L30 ' + (47 + i * 41), '#fff6e2', 2.4))) + star(90, 47, .6) + star(8, 60, .5);
  },
  build,
};
