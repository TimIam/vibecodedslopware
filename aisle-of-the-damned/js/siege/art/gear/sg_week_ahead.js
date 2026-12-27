// Your Week Ahead: a horoscope held open at the reader, with a brass orrery standing up out of the fold. Sunday is the sun in the
// middle; Monday (the moon) to Saturday (Saturn) go round it on one ring, and Wednesday is a small thundercloud.
// Book space: a leaf point is L(side, u, y, h): u out from the spine along the board, h up off the board towards the reader.
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const OPEN = 21 * D, X0 = .02, Z0 = .09, W = .238, LO = -.215, HI = .165, MID = (LO + HI) / 2, HH = (HI - LO) / 2, BT = .02;
const L = (s, u, y, h) => [s * (X0 + u * Math.cos(OPEN) - h * Math.sin(OPEN)), y, Z0 + u * Math.sin(OPEN) + h * Math.cos(OPEN)];
const PW = W - .016, swell = u => .006 + .054 * (1 - Math.exp(-(u + X0) * 24)) * (1 - .5 * (u / PW) ** 2);      // how high the pages stand
// the orrery: AX is its axle, HUB where the sun sits, E1/E2 the plane the days go round in
const LEAN = 43 * D, AX = [0, Math.cos(LEAN), Math.sin(LEAN)], E2 = [0, -Math.sin(LEAN), Math.cos(LEAN)], FOOT = [0, .055, .1], POST = .262, HUB = FOOT.map((c, i) => c + AX[i] * POST), R = .2;
const orbit = (a, r = R, e = 0) => [Math.sin(a) * r, AX[1] * e + E2[1] * Math.cos(a) * r, AX[2] * e + E2[2] * Math.cos(a) * r];      // from the hub; a = 0 is nearest the reader
const DAY = i => (-38 + (i - 2) * 60) * D;      // 0 Monday .. 5 Saturday, Wednesday at the front to begin with

function build(k) {
  const T = k.THREE, mix = k.mix;
  const HIDE = { surface: 'cloth' }, PAPER = { surface: 'paper' }, GOLD = { surface: 'gold' }, SKY = { part: 'motion', glow: .26 }, STORM = { part: 'motion', glow: .3 }, ZAP = { part: 'motion', glow: 1.7 };
  const grid = (nu, nv, fn, flip) => {
    const p = [], idx = [], g = new T.BufferGeometry();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1; idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const brass = (x, y, z, nx, ny, nz) => mix(mix('#a8541a', '#ffc83c', ny * .35 + Math.abs(nz) * .4 + .5), '#fff6c4', Math.max(0, ny) * .6 + Math.abs(nz) * .15);
  const on = (s, u, y, h) => ({ at: L(s, u, y, h), rot: [0, -s * OPEN / D, 0] });

  // ---- the boards: midnight blue, brighter at the worn edges, a gold rail round each
  const night = (x, y, z, nx, ny, nz) => { const e = Math.max(Math.abs(y - MID) / HH, Math.abs(Math.abs(x) - .13) / .12); return mix(mix('#141a6e', '#2a48d0', wave(LO, HI, y) * .7 + ny * .2), '#6f9cff', .4 * wave(.8, 1.02, e)); };
  for (const s of [1, -1]) {
    k.add(k.box(W, HH * 2, BT, .006), { ...HIDE, ...on(s, W / 2, MID, -BT / 2), color: night });
    const rail = [[0, HI], [W, HI], [W, LO], [0, LO]].map(([u, y]) => L(s, u, y, -BT / 2));
    for (let i = 0; i < rail.length - 1; i++) { const a = rail[i], b = rail[i + 1], d = [0, 1, 2].map(c => b[c] - a[c]), l = Math.hypot(...d), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...d).divideScalar(l))); k.add(k.rod(.013, l + .006, 5), { ...GOLD, at: a.map((c, j) => (c + b[j]) / 2), rot: [q.x / D, q.y / D, q.z / D], color: brass }); }
    // corner cups with a crystal ball in each
    for (const y of [HI, LO]) { const at = L(s, W, y, -BT / 2), e = y > 0 ? 1 : -1;
      k.add(k.turn([[.012, -.022], [.03, -.004], [.026, .006]], 8), { ...GOLD, at, rot: [0, 0, -s * (e > 0 ? 45 : 135)], color: brass });
      k.add(k.ball(.0285, 7, 4), { ...GOLD, at: [at[0] + s * .011, y + e * .011, at[2]], color: (x, Y, z, nx, ny, nz) => mix(mix('#1a55c8', '#5fe6ff', ny * .45 + nz * .3 + .4), '#ffffff', wave(.75, 1, ny * .6 + nz * .6 - nx * .3)) }); }
  }

  // ---- the pages: two swollen halves, gilt at the edge
  const page = (x, y, z) => { const u = Math.abs(x) / .23, v = Math.abs(y - MID) / HH; return mix(mix(mix('#d08a5c', '#fff3cf', wave(.02, .3, u)), '#fffdf0', wave(.3, .6, u) * .6), '#f0b878', .55 * wave(.72, 1.02, Math.max(u, v))); };
  for (const s of [1, -1]) {
    const top = HI - .014, low = LO + .014, y = v => low + (top - low) * v, U = u => (PW + X0) * u ** 1.35 - X0;
    k.add(grid(8, 2, (u, v) => L(s, U(u), y(v), swell(U(u))), s < 0), { ...PAPER, color: page });
    const leaf = (j, x, Y, z) => mix(j % 2 ? '#fff0c0' : '#e09a3c', '#fffbe8', .25);
    for (const [Y, f] of [[top, s > 0], [low, s < 0]]) for (let j = 0; j < 3; j++) k.add(grid(6, 1, (u, v) => L(s, U(u), Y, swell(U(u)) * (j + v) / 3), !f), { ...PAPER, color: (...a) => leaf(j, ...a) });
    for (let j = 0; j < 4; j++) k.add(grid(1, 1, (u, v) => L(s, PW + .002 * (j % 2), y(u), swell(PW) * (j + v) / 4), s > 0), { ...PAPER, color: (...a) => leaf(j, ...a) });
  }
  // print on a page, in the reader's own x and y from its middle
  const print = (s, cx, cy, pts, color, lift = .003) => {
    const g = new T.ShapeGeometry(new T.Shape(pts.map(q => new T.Vector2(...q)))), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const u = s * cx + s * q.getX(i); q.setXYZ(i, ...L(s, u, cy + q.getY(i), swell(u) + lift)); }
    g.computeVertexNormals(); k.add(g, { ...PAPER, color });
  };
  const disc = (r, n, sq = 1, o = 0) => Array.from({ length: n }, (_, i) => [Math.cos(o + i * 2 * Math.PI / n) * r, Math.sin(o + i * 2 * Math.PI / n) * r * sq]);
  const burst = (r, n, inner = .45, o = Math.PI / 2) => Array.from({ length: n * 2 }, (_, i) => { const q = i % 2 ? r * inner : r; return [Math.cos(o + i * Math.PI / n) * q, Math.sin(o + i * Math.PI / n) * q]; });
  const stroke = (a, b, w) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w]; return [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]; };
  // the left page: tonight's sky, and the constellation is a shopping trolley
  { const c = [-.128, -.085], r = .083;
    for (const [q, w, col] of [[r, 0, '#d98a1e'], [r - .008, .0015, null]]) k.add(grid(16, 2, (a, v) => { const x = Math.cos(a * 2 * Math.PI) * q * v, y = Math.sin(a * 2 * Math.PI) * q * v, u = -(c[0] + x); return L(-1, u, c[1] + y, swell(u) + .002 + w); }, true), { ...PAPER, color: col || ((x, y) => mix('#2a1e86', '#3f6cf0', wave(-.17, 0, y))) });
    const P = [[-.058, .04], [-.04, .038], [-.024, -.018], [.04, -.012], [.054, .03], [-.036, .024]], lines = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]];
    for (const [a, b] of lines) print(-1, ...c, stroke(P[a], P[b], .0032), '#ffe9a0', .0065);
    for (const q of [P[0], P[2], P[3], P[4], [-.018, -.042], [.034, -.038]]) print(-1, ...c, burst(.0135, 4, .42).map(([x, y]) => [x + q[0], y + q[1]]), '#fffbe0', .009); }
  // the right page: the week, a line a day. Wednesday has been crossed out
  ['#f3e9ff', '#ff4a35', '#4b4d78', '#ff9a34', '#ff5fae', '#25c9b6', '#ffc21e'].forEach((c, i) => {
    const y = .006 - i * .03, x = .075;
    print(1, x, y, disc(.0128, 8), i ? c : '#a99be0');
    print(1, x, y, stroke([.026, 0], [[.095, .115, .12, .085, .12, .105, .11][i], 0], .0052), i === 2 ? '#9a94b0' : '#4a58b8');
    if (i === 2) { print(1, x, y, stroke([.05, -.017], [.092, .017], .0058), '#f0261c', .005); print(1, x, y, stroke([.05, .017], [.092, -.017], .0058), '#f0261c', .006); }
  });

  // ---- the spine, the handle on it, and the pop-up at the foot of the post
  k.add(grid(4, 1, (u, v) => { const a = (u - .5) * Math.PI; return [Math.sin(a) * -(X0 + .012), LO + .004 + (HI - LO - .008) * v, Z0 - .004 - Math.cos(a) * .024]; }), { ...HIDE, color: (x, y) => mix('#2a1b7e', '#5a3fe0', wave(LO, HI, y)) });
  k.add(k.rod(.0225, .25, 10), { ...HIDE, at: [0, 0, 0], color: (x, y) => mix(Math.sin(y * 150 + Math.atan2(x, .02) * 1.2) > 0 ? '#c22a78' : '#8f1a62', '#ff86b8', .2 * wave(-.1, .1, y)) });
  for (const e of [1, -1]) {
    k.add(k.turn([[.02, -.012], [.03, -.006], [.03, .006], [.022, .014], [.012, .03], [0, .036]], 8), { ...GOLD, at: [0, e * .128, 0], rot: [e > 0 ? 0 : 180, 0, 0], color: brass });
    k.add(k.tube([[0, e * .128, 0], [0, e * .134, .035], [0, e * .128, .075]], u => .013 + .005 * Math.sin(u * Math.PI), 4, 6), { ...GOLD, color: brass });
  }
  // a pleated paper night, glued across the fold
  { const n = 8, r = .14, at = (a, q, e) => [Math.cos(a) * q, FOOT[1] - .035 + Math.sin(a) * q, FOOT[2] + .045 + .03 * (q / r) + e];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI, b = (i + 1) / n * Math.PI, e = i % 2 ? .016 : -.004, f = i % 2 ? -.004 : .016, c = (x, y) => mix(i % 2 ? '#5a2cd0' : '#3a1ea0', i % 2 ? '#c06cff' : '#8a4af0', wave(.03, .15, Math.hypot(x, y - FOOT[1] + .035)));
      for (const fl of [false, true]) { const o = fl ? -.002 : 0; k.add(grid(1, 1, (u, v) => at(u ? a : b, .012 + (r - .024) * v, (u ? e : f) * v + o), fl), { ...PAPER, color: c }); k.add(grid(1, 1, (u, v) => at(u ? a : b, r - .014 + .02 * v, (u ? e : f) + o), fl), { ...PAPER, color: i % 2 ? '#ffd45a' : '#f2a92e' }); } } }

  // ---- ribbon and tea bag, for a second opinion
  { const line = [[0, LO + .03, .125], [.004, LO - .01, .128], [-.008, LO - .045, .13], [.004, LO - .082, .132]];
    for (const f of [false, true]) k.add(grid(1, 3, (u, v) => { const q = line[Math.round(v * 3)]; const w = v * 1.9; return [q[0] + (u - .5) * .032 * Math.cos(w), q[1], q[2] + (u - .5) * .032 * Math.sin(w) + (f ? -.001 : 0)]; }, !f), { ...PAPER, color: (x, y) => mix('#a80f3c', '#ff3f5e', wave(-.29, -.2, y)) });
    k.add(k.plate([[-.012, .036], [.012, .036], [.032, .016], [.03, -.036], [-.03, -.036], [-.032, .016]],   .034, .012), { ...PAPER, at: [.004, LO - .106, .132], rot: [0, 0, 4], color: (x, y) => mix('#8a4a1c', '#fff4d6', wave(LO - .135, LO - .095, y)) }); }

  // ---- behind: four signs of the grocer's zodiac in gold, and stars
  const back = (s, u, y, pts, c = '#ffd257', holes = []) => { const sh = new T.Shape(pts.map(q => new T.Vector2(...q))); for (const h of holes) sh.holes.push(new T.Path(h.map(q => new T.Vector2(...q)))); k.add(new T.ShapeGeometry(sh), { ...GOLD, at: L(s, u, y, -BT - .004), rot: [0, 180 - s * OPEN / D, 0], color: c }); };
  { const ringAt = (s, u, y) => k.add(k.ring(.06, .008, 12, 3), { ...GOLD, ...on(s, u, y, -BT), color: brass }), B = [[1, .14, .075], [1, .14, -.125], [-1, .14, .075], [-1, .14, -.125]];
    for (const b of B) ringAt(...b);
    const move = (pts, x, y) => pts.map(q => [q[0] + x, q[1] + y]);
    // trolley, cheese, fish, scales
    back(...B[0], [[.045, .03], [.03, .032], [.024, .02], [-.036, .016], [-.026, -.012], [.012, -.014], [.02, .008]]); for (const x of [-.02, .008]) back(...B[0], move(disc(.0085, 6), x, -.03));
    back(...B[1], [[-.038, -.024], [.036, -.024], [.036, .006], [-.02, .03]], '#ffd257', [disc(.009, 6).map(([x, y]) => [x + .016, y - .008]), disc(.006, 5).map(([x, y]) => [x - .012, y + .006])]);
    back(...B[2], [[-.04, 0], [-.02, .02], [.006, .018], [.022, .004], [.042, .024], [.036, 0], [.042, -.024], [.022, -.004], [.006, -.018], [-.02, -.02]]);
    back(...B[3], [[-.04, .02], [0, .034], [.04, .02], [.04, .012], [.005, .022], [.006, -.026], [.018, -.034], [-.018, -.034], [-.006, -.026], [-.005, .022], [-.04, .012]]); for (const x of [-.034, .034]) back(...B[3], [[x - .016, -.004], [x + .016, -.004], [x + .008, -.015], [x - .008, -.015]]);
    for (const [s, u, y, r] of [[1, .05, -.025, .014], [1, .21, -.03, .02], [-1, .05, -.025, .014], [-1, .21, -.03, .02], [1, .215, .135, .013], [-1, .215, .135, .013], [1, .06, .14, .012], [-1, .06, .14, .012]]) back(s, u, y, burst(r * 1.15, 5), '#ffe58a'); }
  // the clasp: a crescent moon on the outer edge, and the strap it closes on
  { const c = []; for (let i = 0; i <= 9; i++) { const a = (40 + i * 280 / 9) * D; c.push([Math.cos(a) * .06, Math.sin(a) * .06]); } for (let i = 1; i < 7; i++) { const a = (-52 - (i - 0) * 256 / 7) * D; c.push([.021 + Math.cos(a) * .042, Math.sin(a) * .042]); }
    k.add(k.plate(c, .03, .006), { ...GOLD, at: L(1, W + .046, MID, -BT / 2), rot: [0, -OPEN / D, 8], color: (x, y, z, nx, ny, nz) => mix(brass(x, y, z, nx, ny, nz), '#ffe684', .6) });
    k.add(k.box(.075, .036, .012, .004), { ...HIDE, ...on(-1, W + .012, MID, -BT / 2), color: (x, y, z, nx, ny) => mix('#a80f3c', '#ff5a6e', ny * .4 + .4) });
    k.add(k.gem(.024), { ...GOLD, at: L(-1, W + .045, MID, -BT / 2), scale: [1, 1.2, .7], color: brass }); }

  // ---- the post out of the fold
  const lay = [LEAN / D, 0, 0], up = d => FOOT.map((c, i) => c + AX[i] * d);
  k.add(k.turn([[.03, 0], [.03, .012], [.018, .022], [.0145, .06], [.0145, .1], [.022, .106], [.022, .122], [.0125, .128]], 9), { ...GOLD, at: up(.0), rot: lay, color: brass });

  // ---- the orrery (moves, 1st): everything here turns about AX
  const abs = q => q.map((c, i) => c + HUB[i]), sky = (g, q, o = {}) => k.add(g, { ...SKY, rot: lay, ...o, at: abs(q) });
  const wire = (x, y, z, nx, ny, nz) => mix(mix('#a8541a', '#ffc232', ny * .4 + nz * .3 + .5), '#fff3b0', Math.max(0, ny) * .5);
  sky(k.turn([[.0085, -.19], [.0085, -.07], [.024, -.064], [.03, -.05], [.02, -.042], [.034, -.038], [.05, -.02]], 9), [0, 0, 0], { color: wire });
  sky(k.ball(.07, 12, 8), [0, 0, 0], { color: (x, y, z, nx, ny, nz) => mix(mix('#ff6a0a', '#ffc814', ny * .6 + nz * .3 + .6), '#fff6b0', wave(.35, 1, ny * .75 + nz * .45)).multiplyScalar(1.35) });
  sky(k.ring(R, .009, 28, 3), [0, 0, 0], { rot: [LEAN / D + 90, 0, 0], color: wire });
  for (let i = 0; i < 6; i++) { const a = DAY(i), p = orbit(a, .055, -.045), q = orbit(a, .13, -.05), r = orbit(a, R, -.004); k.add(k.tube([p, q, r].map(abs), .0068, 3, 3), { ...SKY, color: wire }); }
  const shade = (dark, mid, hi) => (x, y, z, nx, ny, nz) => mix(mix(dark, mid, ny * .55 + nz * .25 + .55), hi, .8 * wave(.55, 1, ny * .75 + nz * .45));
  const at = (i, e = 0) => orbit(DAY(i), R, e), spot = (i, r, az, el, s, c) => { const n = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], o = at(i), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...n))); k.add(k.turn([[s, -s * .3], [0, s * .14]], 7), { ...SKY, at: abs(o.map((c, j) => c + n[j] * r)), rot: [q.x / D, q.y / D, q.z / D], color: c }); };
  // Monday: the moon, and it is blue cheese
  sky(k.ball(.049, 10, 7), at(0), { color: shade('#a48ae0', '#efe4d0', '#fffdf0') }); for (const [az, el, s] of [[.5, .5, .015], [-.6, .1, .011], [2.2, .3, .015], [-2.2, .5, .013], [.2, -.3, .008]]) spot(0, .0475, az, el, s * 1.15, '#5f7fd8');
  // Tuesday: Mars, and it is a tomato
  sky(k.ball(.05, 10, 7), at(1), { scale: [1.05, .9, 1.05], color: shade('#a50a28', '#ff3a28', '#ffb088') }); { const g = k.turn([[.036, -.004], [.014, .005], [0, .022]], 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) + .004) < .001) { const a = Math.round(Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI / 5)); if (a % 2) { p.setX(i, p.getX(i) * .35); p.setZ(i, p.getZ(i) * .35); } else p.setY(i, -.012); } g.computeVertexNormals(); sky(g, at(1, .046), { color: (x, y, z, nx, ny) => mix('#2f8a2a', '#a4ec4a', ny) }); }
  // Thursday: Jupiter, all stripes
  { let n = 0; const rows = 7, prof = Array.from({ length: rows + 1 }, (_, i) => [Math.sin(i / rows * Math.PI) * .063, -Math.cos(i / rows * Math.PI) * .06]);
    sky(k.turn(prof, 11), at(3), { color: (...q) => { const b = Math.floor(n++ / 6) % rows; return shade(...(b % 2 ? ['#b8431c', '#ff7a22', '#ffc58a'] : ['#e0935a', '#ffe0a4', '#fffbe6']))(...q); } }); spot(3, .06, .6, -.1, .017, '#e02a20'); spot(3, .06, 3.6, -.1, .017, '#e02a20'); }
  // Friday: Venus, and it is a lollipop
  { let n = 0; const rows = 6, prof = Array.from({ length: rows + 1 }, (_, i) => [Math.sin(i / rows * Math.PI) * .049, -Math.cos(i / rows * Math.PI) * .047]);
    sky(k.turn(prof, 12), at(4), { color: (...q) => { const c = Math.floor(n++ / 6), b = (Math.floor(c / rows) + c % rows) % 4 < 2; return shade(...(b ? ['#98106c', '#ff3fa4', '#ff9ad4'] : ['#d878b4', '#ffd6ee', '#ffffff']))(...q); } }); }
  // Saturday: Saturn, in a hoop
  sky(k.ball(.045, 10, 7), at(5), { color: shade('#0b7a8c', '#2fdcc0', '#e2fff4') }); sky(k.turn([[.056, -.003], [.084, 0], [.056, .003]], 16), at(5), { rot: [LEAN / D - 24, 0, 18], color: (x, y, z, nx, ny) => ny > 0 ? '#ffd84a' : '#d9862a' });

  // ---- Wednesday (moves, 2nd): modelled at the hub, carried round by animate
  const puff = (x, y, z, r, a = 7, b = 5) => k.add(k.ball(r, a, b), { ...STORM, at: abs([x, y, z]), scale: [1, .92, 1], color: (X, Y, Z, nx, ny, nz) => mix(mix('#2a2458', '#7f86c4', ny * .55 + .5 + (Y - HUB[1]) * 5), '#eef0ff', .85 * wave(.35, 1, ny + nz * .15)) });
  puff(0, .016, 0, .053, 9, 6); puff(-.05, -.004, .004, .038); puff(.052, -.002, 0, .04); puff(.014, -.006, .036, .037); puff(-.012, -.004, -.034, .036);
  k.add(k.plate([[-.004, .02], [.022, .02], [.01, -.012], [.026, -.012], [-.012, -.066], [-.002, -.028], [-.02, -.028]].map(([x, y]) => [x * 1.3, y * 1.3]), .022, .004), { ...STORM, at: abs([0, -.036, .014]), color: (x, y) => mix('#ff9a10', '#fff04a', wave(-.11, -.05, y - HUB[1])).multiplyScalar(1.4) });

  // ---- the spark between it and whoever is next (moves, 3rd): one metre long along X
  { const jag = [[0, 0], [.2, .13], [.28, -.02], [.5, .12], [.62, -.1], [.82, .05], [1, 0]], half = .055;
    k.add(k.plate([...jag.map(([x, y]) => [x, y + half * (1.3 - x)]), ...jag.slice(1, -1).reverse().map(([x, y]) => [x + .02, y - half * (1.3 - x)])], .05, 0), { ...ZAP, at: HUB, color: '#fff27a' });
    k.add(k.plate([...jag.map(([x, y]) => [x, y + half * (1.3 - x)]), ...jag.slice(1, -1).reverse().map(([x, y]) => [x + .02, y - half * (1.3 - x)])], .05, 0), { ...ZAP, at: HUB, rot: [90, 0, 0], color: '#fff27a' }); }

  // ---- animation
  const v = new T.Vector3(), h = new T.Vector3(...HUB), ax = new T.Vector3(...AX), X = new T.Vector3(1, 0, 0), q = new T.Quaternion();
  const put = (m, target, s) => { m.scale.setScalar(s); m.position.copy(target).sub(v.copy(h).multiplyScalar(s).applyQuaternion(m.quaternion)); };
  return { pivot: HUB, animate({ t, power, pivot }) {
    const [days, storm, zap] = pivot.children, go = power * power * (3 - 2 * power), turn = t * .34 + go * 4.2, grow = 1 + .04 * go, lift = ax.clone().multiplyScalar(.055 * go);
    days.quaternion.setFromAxisAngle(ax, turn); put(days, lift, grow);
    // the bad day: grumbles along on the ring, then comes down on top of Sunday
    const rumble = Math.max(0, Math.sin(t * 1.9)) ** 6, a = DAY(2) + turn, seat = new T.Vector3(...orbit(a, R, .012)).multiplyScalar(grow).add(lift), top = new T.Vector3(0, .112 + .06 * Math.sin(Math.PI * go), .03).add(lift);
    const c = seat.lerp(top, go); c.x += Math.sin(t * 47) * .003 * rumble; c.y += Math.sin(t * 39) * .003 * rumble;
    storm.rotation.set(0, 0, Math.sin(t * 31) * .06 * rumble); put(storm, c, 1 + .1 * rumble + .45 * go);
    const next = new T.Vector3(...orbit(DAY(3) + turn)).multiplyScalar(grow).add(lift), way = next.sub(c), l = way.length();
    zap.quaternion.copy(q.setFromUnitVectors(X, way.normalize())); put(zap, c, Math.max(.001, l * ((rumble > .5 && Math.sin(t * 53) > -.3) || (go > .6 && Math.sin(t * 41) > -.2) ? 1 : 0)));
  } };
}

export default {
  id: 'sg_week_ahead', name: "Your Week Ahead", base: 'tome', slot: 'off_hand', cls: 'auditor',
  note: 'A fine week. Wednesday has been moved to the top.',
  hold: { turn: 26, tilt: 8, grip: 'clipboard' }, sky: 'orchid',
  icon: ({ path, face, line, oval, star, group, mirror }) => {
    const ink = '#140c1f', wire = d => line(d, ink, 6.4) + line(d, '#ffc83c', 3.2), gleam = (x, y, r) => oval(x - r * .32, y - r * .42, r * .34, r * .24, '#ffffffd0', 0);
    const ball = (x, y, r, dark, c) => oval(x, y, r, r, dark, 2.6) + oval(x - r * .1, y - r * .14, r * .76, r * .74, c, 0) + gleam(x, y, r);
    return group('rotate(-3 50 50)',
      // the book: boards, corner stones, swollen pages
      path('M50 55 9 47V84L50 92 91 84V47Z', '#2746cc', 3) + line('M10.4 48.4V83L50 90.6 89.6 83V48.4', '#ffc83c', 2.2) + mirror(oval(9.4, 84, 4.4, 4.4, '#49cdf5', 2.2) + oval(8.4, 82.6, 1.5, 1.2, '#ffffff', 0)) +
      path('M50 56Q34 44 15 48V79Q35 76 50 86Q65 76 85 79V48Q66 44 50 56Z', 'page', 2.6) + face('M50 57Q40 49 30 48V77Q42 78 50 85Z', '#fffbe2') + face('M50 56.5Q46 53 42 51V80.5Q47 82.5 50 85Q53 82.5 58 80.5V51Q54 53 50 56.5Z', '#b8662c66') + line('M50 57V85', '#7a3a1a', 1.6) +
      // the week on the right
      [['#ff4a35', 60.5], ['#25c9b6', 67.2], ['#ff5fae', 73.9]].map(([c, y]) => oval(61, y + 1.6, 2.4, 2.4, c, 0) + line('M66 ' + (y + .8) + ' 80 ' + (y - .8), '#4a58b8', 2.4)).join('') +
      // tea bag
      line('M50 86V92', ink, 5) + line('M50 86V92', '#ff3f5e', 2.8) +
      // the ring behind, Sunday, the ring in front
      wire('M50 52V44') + wire('M14 34C14 14 86 14 86 34') + ball(33, 20, 7, '#a48ae0', '#f6eeff') + oval(35, 22, 1.7, 1.5, '#5f7fd8', 0) + oval(30.6, 23.2, 1.2, 1.1, '#5f7fd8', 0) +
      ball(67, 20, 6.8, '#0b8a92', '#35e0c4') + group('rotate(-16 67 20)', line('M58 18.6Q55.6 21.4 60 22.8 67 24.6 74 22.8 78.4 21.4 76 18.6', ink, 4.8) + line('M58 18.6Q55.6 21.4 60 22.8 67 24.6 74 22.8 78.4 21.4 76 18.6', '#ffd84a', 2.4)) +
      oval(50, 32, 13, 13, '#ff8a14', 3) + oval(49, 30.6, 10.4, 10.2, '#ffd02a', 0) + oval(47.4, 28.4, 6.4, 5.8, '#fff3a0', 0) +
      wire('M14 34C14 55 86 55 86 34') + ball(86, 33, 7.4, '#a3167c', '#ff66ba') +
      ball(13.6, 33, 7.6, '#b00f28', '#ff4530') + path('M13.6 26 7.8 25.6 11 28.2 10.4 31 13.8 28.8 17.4 31 16.6 28 19.4 25.4Z', '#6cc634', 1.3) +
      ball(70, 48, 9.4, '#c04a1c', '#ffdc9c') + face('M61.6 45.6Q70 49 78.4 45.6L78.9 49.6Q70 53 61.1 49.6Z', '#ff7a22') + face('M64 41.6Q70 43.6 76.4 41.6L74 39.6Q70 40.6 66 39.6Z', '#ff9a4a') + gleam(70, 47.6, 9.4) +
      // Wednesday
      path('M29 58 40 58 35.4 66 42 66 27.4 84 31 71.4 24 71.4Z', '#ffe22e', 2.6) + face('M31 60H35L31 69 27 70Z', '#fffbc0') +
      path('M20 60Q11.6 59.4 13 51.6 14.6 45.6 21.4 46.6 24 36.6 34 37.4 43 38 44.6 46.4 53 45.6 53.4 53 53 60 45.6 60Z', '#4a4688', 3) + face('M15.6 51.4Q17 47.4 23 49 25.6 39.6 34 40 41.4 40.6 42.6 49 50 47.8 50.8 52.4 44 50.4 40 54 34 48.6 28 53.4 21 50 15.6 51.4Z', '#aab0ee') + face('M26.6 45.6Q29 41.6 34 42 38 42.6 39 45.4 32 43.6 26.6 45.6Z', '#f4f5ff')) +
      star(89, 13, .6) + star(10, 14, .55);
  },
  build,
};
