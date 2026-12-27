// We Never Close: the first shop on the end of its own front-door key. The blade is the shop's steel shutter, painted with the
// night, and it has been trying to come down since opening day. The cat sits in the way. A hit sends the shutter up.
// The shop's front has the cat's face; its back has the rest of the cat. The ground edge is to -x, away from the hero.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PI = Math.PI, TAU = PI * 2;
const OFF = [-.135, .10], lean = y => OFF[0] * wave(.09, .31, y), reach = y => OFF[1] * wave(.09, .31, y);      // the shop stands off, clear of hat and helm

// ---- the shutter: slats, each standing proud in the middle
const SLAT = .07, FOOT = .585, RIB = [[0, .018], [.2, .040], [.8, .040], [1, .018]];
const rib = y => { const f = (((y - FOOT) / SLAT) % 1 + 1) % 1; for (let i = 0; i < 3; i++) if (f <= RIB[i + 1][0]) { const [a, p] = RIB[i], [b, q] = RIB[i + 1]; return p + (q - p) * (f - a) / (b - a); } return .018; };
const L = -.150, R = .138, top = x => 1.125 + .245 * Math.pow(Math.max(0, R - x) / (R - L), 1.3);                          // left, right, and the slanting cut across the top

function build(kit) {
  const T = kit.THREE, mix = kit.mix, D = PI / 180;
  const add = (geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, head, by, ...o }) => {
    const g = geo.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale]; if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(rot[0] * D, rot[1] * D, rot[2] * D)), new T.Vector3(...s)));
    const p = g.attributes.position, X = y => head ? OFF[0] : lean(by || y), Z = y => head ? OFF[1] : reach(by || y);      // head: move it with the shop. by: move it whole, as the haft is at that height
   
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + X(y)); p.setZ(i, p.getZ(i) + Z(y)); }
    kit.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, ...n) => color(x - X(y), y, z - Z(y), ...n) : color });       // colours are asked on a straight haft
  };
  // flat faces, each corner [x, y, z, colour]; a face with no size is left out
  const soup = () => { const p = [], c = [], a = new T.Vector3(), b = new T.Vector3(); return {
    tri(...v) { a.set(v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]); b.set(v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]); if (a.cross(b).length() < 1e-8) return; for (const q of v) { p.push(q[0], q[1], q[2]); c.push(q[3]); } },
    quad(f, q, r, s, t) { if (f > 0) { this.tri(q, r, s); this.tri(q, s, t); } else { this.tri(q, s, r); this.tri(q, t, s); } },      // f: 1 as drawn, -1 turned over
    done(o) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); let i = 0; add(g, { ...o, color: () => c[i++] }); } }; };
  const gold = (x, y, z, nx = 0, ny = 0) => mix(mix('#a8541a', '#ffc53d', .55 + .45 * Math.sin(y * 37 + x * 21)), '#fff0b0', Math.max(0, ny) * .55);
  const walnut = (x, y, z) => mix('#4a1f1c', '#a65a30', .5 + .5 * Math.sin(y * 29 + Math.atan2(z, x) * 2));
  const GOLD = { surface: 'gold', color: gold }, HEAD = { head: true };

  // ---- blade
  { const s = soup(), cols = [0, .22, .5, .78, 1].map(u => L + .034 + (R - .012 - L - .034) * u), rows = [];
    for (let i = 0; i < 12; i++) for (const [f] of RIB.slice(0, 3)) rows.push(FOOT + (i + f) * SLAT);
    const night = (x, y, f) => { const h = wave(.62, 1.3, y), e = Math.abs((x + .006) / .13); let c = mix('#4a5cf0', '#1a2aa0', h).lerp(new T.Color('#7a3fd8'), wave(.86, .70, y) * .55); c = c.lerp(new T.Color('#0c1254'), wave(.55, 1.05, e) * .45); return c.lerp(new T.Color(f < .1 ? '#070a38' : f < .3 ? '#0f1a78' : '#8fb0ff'), f < .1 ? .75 : f < .3 ? .15 : .42); };
    for (const f of [1, -1]) for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < cols.length - 1; j++) {
      const v = (x, r) => { const y = Math.min(rows[r], top(x) - .03); return [x, y, f * rib(y), night(x, y, r % 3 === 0 ? 0 : r % 3 === 1 ? .2 : .8)]; };
      s.quad(f, v(cols[j], i), v(cols[j + 1], i), v(cols[j + 1], i + 1), v(cols[j], i + 1));
    }
    // the steel round it: a raised lip, then ground away to an edge
    const edge = [[R, FOOT, .012, 0], [R, .72, .012, 0], [R, .9, .012, 0], [R, top(R) - .008, .014, .3]];
    for (let i = 1; i <= 7; i++) { const x = R + (L - R) * i / 7; edge.push([i === 7 ? x - .012 : x, i === 7 ? 1.405 : top(x), .036, 1]); }
    const cuts = [[1.33, .030, 0], [1.27, .040, 0], [1.245, .040, .020], [1.215, .041, 0], [1.13, .038, 0], [1.03, .026, 0], [1.005, .022, .016], [.975, .018, 0], [.88, 0, 0], [.76, 0, 0], [FOOT, 0, 0]];      // [y, belly, nick]
    for (const [y, b, n] of cuts) edge.push([L - b + n, y, 0, 1]);
    const inner = ([x, y, w], i) => i <= 3 ? [x - w, Math.min(y, top(x) - .034)] : i < 10 ? [x + .004, y - w - .004] : [L + .036, Math.min(y, top(L) - .055)];
    for (const f of [1, -1]) for (let i = 0; i < edge.length - 1; i++) {
      const a = edge[i], b = edge[i + 1], p = inner(a, i), q = inner(b, i + 1), za = .046, fine = (a[3] + b[3]) / 2;
      const lip = (m, z, c) => [m[0], m[1], f * z, c], sharp = m => [m[0], m[1], f * (m[3] ? .002 : .03), m[3] ? '#ffffff' : '#7f93c8'];
      s.quad(f, lip(p, .014, '#0a1048'), lip(p, za, '#5e78c0'), lip(q, za, '#5e78c0'), lip(q, .014, '#0a1048'));
      s.quad(f, lip(p, za, fine ? '#c4dcff' : '#7f9be0'), sharp(a), sharp(b), lip(q, za, fine ? '#c4dcff' : '#7f9be0'));
      if (!a[3] || !b[3]) s.quad(1, [a[0], a[1], .03, '#5e74b0'], [a[0], a[1], -.03, '#5e74b0'], [b[0], b[1], -.03, '#5e74b0'], [b[0], b[1], .03, '#5e74b0']);
    }
    s.done({ surface: 'paint_worn', part: 'motion', ...HEAD });
    add(kit.box(R - L + .004, .034, .108, .012), { surface: 'paint_worn', part: 'motion', at: [(R + L) / 2, FOOT + .008, 0], color: (x, y, z, nx, ny) => mix('#7d90c4', '#f2f7ff', .35 + ny * .5), ...HEAD });
    for (const f of [1, -1]) add(kit.box(.07, .018, .03, .007), { surface: 'paint_worn', part: 'motion', at: [0, FOOT + .008, f * .062], color: '#ffffff', ...HEAD });
  }
  // the moon and stars painted on it, following the slats
  { const s = soup(), mx = -.008, my = .975, mr = .102, ix = .050, iy = .998, ir = .083, ys = [my - mr, my - .099, my - .09, my - .075, my - .05, my, my + .05, my + .075, my + .09, my + .099, my + mr];
    for (let i = 0; i < 12; i++) for (const [f] of RIB.slice(0, 3)) { const y = FOOT + (i + f) * SLAT; if (Math.abs(y - my) < mr - .002) ys.push(y); }
    ys.sort((a, b) => a - b);
    const ends = y => { const h = Math.sqrt(Math.max(0, mr * mr - (y - my) ** 2)), q = ir * ir - (y - iy) ** 2, r = mx + h; return [mx - h, q > 0 ? Math.min(r, ix - Math.sqrt(q)) : r]; };
    const tone = (x, y) => mix('#ffb52a', '#fff6b8', .5 + (y - my) / mr * .5 - (x - mx) * 2);
    for (const f of [1, -1]) {
      for (let i = 0; i < ys.length - 1; i++) { const [a, b] = [ys[i], ys[i + 1]], [al, ar] = ends(a), [bl, br] = ends(b), v = (x, y) => [x, y, f * (rib(y) + .006), tone(x, y)]; s.quad(f, v(al, a), v(ar, a), v(br, b), v(bl, b)); }
      for (const [x, n, r] of [[-.075, 9.5, .030], [.088, 4.5, .023], [-.086, 3.5, .018], [.092, 6.5, .016]]) { const y = FOOT + n * SLAT, z = f * .047; for (let q = 0; q < 4; q++) { const a = q * PI / 2, c = Math.cos(a), d = Math.sin(a), w = r * .24, tip = [x + c * r, y + d * r, z, '#ffe58a'], u = [x + (c - d) * w, y + (d + c) * w, z, '#fff8cc'], v = [x + (c + d) * w, y + (d - c) * w, z, '#fff8cc'], o = [x, y, z + f * .004, '#ffffff']; f > 0 ? (s.tri(o, v, tip), s.tri(o, tip, u)) : (s.tri(o, tip, v), s.tri(o, u, tip)); } }
    }
    s.done({ part: 'motion', glow: .55, ...HEAD }); }

  // ---- the light inside, with the shelves
  { const s = soup(), W = .134, y0 = .325, y1 = .67, warm = (x, y) => mix(mix('#fff3b0', '#ffb62e', Math.hypot(x / .15, (y - .5) / .2)), '#f0701c', wave(.45, .32, y) * .6);
    for (const f of [1, -1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const v = (a, b) => { const x = -W + 2 * W * a / 6, y = y0 + (y1 - y0) * b / 6; return [x, y, f * .004, warm(x, y)]; }; s.quad(f, v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)); }
    for (const f of [1, -1]) for (const [y, list] of [[.445, [[-.112, .05, '#d8263c'], [-.082, .034, '#1f9c8c'], [.084, .046, '#e8541c'], [.114, .034, '#7a35c0']]], [.53, [[-.112, .032, '#1f7fd0'], [-.08, .044, '#e8541c'], [-.02, .034, '#2f9c4c'], [.05, .044, '#d8263c'], [.11, .036, '#1f9c8c']]]]) {
      const flat = (x0, x1, y0, y1, z, c, d) => s.quad(f, [x0, y0, f * z, c], [x1, y0, f * z, c], [x1, y1, f * z, d], [x0, y1, f * z, d]);
      flat(-.133, .133, y - .006, y + .005, .016, '#7a2408', '#c8581a'); for (const [x, h, c] of list) { flat(x - .012, x + .012, y + .005, y + h, .015, mix(c, '#2a0a10', .25), c); flat(x - .007, x + .007, y + h, y + h + .010, .015, '#fff0c0', '#ffffff'); }
    }
    // a round window in each side wall
    for (const q of [1, -1]) for (let i = 0; i < 10; i++) { const p = a => [q * .1785, .50 + Math.sin(a) * .036, Math.cos(a) * .036, '#ff8a1c']; s.quad(q, [q * .1785, .50, 0, '#ffe27a'], p((i + 1) / 10 * TAU), p((i + .5) / 10 * TAU), p(i / 10 * TAU)); }
    s.done({ glow: .5, ...HEAD }); }

  // ---- shopfront: step, sill, two posts, the drum the shutter rolls in
  const red = (x, y, z, nx, ny) => mix(mix('#6a0c2c', '#c81f48', wave(.3, .66, y)), '#ff7a7a', Math.max(0, ny) * .5);
  const WOOD = { surface: 'wood', ...HEAD };
  for (const s of [1, -1]) {
    add(kit.box(.044, .36, .15, .012), { ...WOOD, at: [s * .154, .50, 0], color: (x, y, z, nx) => s * nx < -.6 ? mix('#ffb648', '#c04a1c', Math.abs(z) * 12) : red(x, y, z, 0, 0) });
    for (const f of [1, -1]) add(kit.box(.022, .19, .014, .005), { ...GOLD, ...HEAD, at: [s * .154, .505, f * .077] });
    add(kit.box(.058, .03, .172, .008), { ...GOLD, ...HEAD, at: [s * .154, .366, 0] });
  }
  add(kit.box(.40, .036, .25, .012), { ...WOOD, at: [0, .327, 0], color: (x, y, z, nx, ny) => mix('#7a3a22', '#d98a4a', .35 + ny * .5) });
  add(kit.box(.33, .034, .18, .01), { ...WOOD, at: [0, .296, 0], color: '#8a1536' });
  add(kit.turn([[.074, -.176], [.082, -.168], [.082, .168], [.074, .176]], 10), { ...WOOD, at: [0, .727, 0], rot: [0, 0, 90], color: (x, y, z, nx, ny) => mix(mix('#5a2418', '#b0602f', .5 + .5 * Math.sin(y * 90 + z * 60)), '#ffb070', Math.max(0, ny) * .35) });
  add(kit.box(R - L + .05, .026, .124, .009), { ...GOLD, ...HEAD, at: [(R + L) / 2, .806, 0] });
  for (const s of [1, -1]) { add(kit.turn([[.05, -.012], [.094, -.012], [.094, .012], [.05, .02], [0, .026]], 8), { ...GOLD, ...HEAD, at: [s * .180, .727, 0], rot: [0, 0, -s * 90] }); }

  for (const q of [1, -1]) add(kit.ring(.040, .010, 9, 3), { ...GOLD, ...HEAD, at: [q * .177, .50, 0], rot: [0, 90, 0] });

  // ---- awning, front and back
  { const s = soup(), n = 7, W = .196, col = i => i % 2 ? '#fff1d2' : '#c5173f', dark = i => i % 2 ? '#d9b48e' : '#7c0c30';
    for (const f of [1, -1]) for (let i = 0; i < n; i++) {
      const a = -W + 2 * W * i / n, b = -W + 2 * W * (i + 1) / n, m = (a + b) / 2, w = b - a, v = (x, y, z, c) => [x, y, f * z, c], c = col(i), d = dark(i);
      const T0 = [.725, .078], T1 = [.655, .150], y2 = .628;
      s.quad(f, v(a, T1[0], T1[1], c), v(b, T1[0], T1[1], c), v(b, ...T0, d), v(a, ...T0, d)); s.quad(-f, v(a, T1[0] - .006, T1[1] - .006, d), v(b, T1[0] - .006, T1[1] - .006, d), v(b, T0[0] - .02, T0[1], d), v(a, T0[0] - .02, T0[1], d));
      const rim = [[a, T1[0]], [a, y2], [a + w * .2, y2 - .017], [m, y2 - .024], [b - w * .2, y2 - .017], [b, y2], [b, T1[0]]];
      for (let q = 1; q < rim.length - 1; q++) { const [p0, p1, p2] = [rim[0], rim[q], rim[q + 1]].map(([x, y]) => v(x, y, .151, c)), k = [p0, p1, p2].map(p => [p[0], p[1], p[2] - f * .008, d]); f > 0 ? (s.tri(p0, p1, p2), s.tri(k[0], k[2], k[1])) : (s.tri(p0, p2, p1), s.tri(k[0], k[1], k[2])); }
    }
    for (const f of [1, -1]) for (const q of [1, -1]) { const x = q * W, v = [[x, .655, f * .150, '#8e1034'], [x, .725, f * .078, '#8e1034'], [x, .66, f * .078, '#5a0a28']]; s.tri(...v); s.tri(v[0], v[2], v[1]); }
    s.done(WOOD); }

  // ---- out on the step: oranges one side, a plant the other
  for (const f of [1, -1]) {
    for (const [x, y, z] of [[.118, .361, .094], [.166, .361, .098], [.143, .398, .094]]) add(kit.ball(.026, 6, 4), { ...WOOD, at: [f * x, y, f * z], color: (a, b) => mix('#e0480c', '#ffb02a', (b - y) / .04 + .5) });
    add(kit.turn([[.020, 0], [.031, .042], [.024, .043]], 7), { ...WOOD, at: [-f * .146, .344, f * .096], color: '#3f6cf0' });
    for (const [a, b, c, h] of [[0, 0, 0, .085], [30, 0, 38, .07], [-20, 0, -42, .07], [35, 0, -10, .06]]) add(kit.turn([[.006, 0], [.019, h * .5], [0, h]], 4), { ...WOOD, at: [-f * .146, .38, f * .096], rot: [a * f, b, c], color: (x, y) => mix('#0c7a3c', '#9cf04c', (y - .38) / h) });
  }

  // ---- the key: bit under the shop, shank, bow at the butt
  add(kit.turn([[.027, .115], [.038, .12], [.038, .135], [.028, .145], [.030, .235], [.05, .255], [.056, .285], [.046, .30]], 8), GOLD);
  add(kit.plate([[.012, .188], [-.128, .188], [-.128, .222], [-.100, .222], [-.100, .240], [-.142, .240], [-.142, .272], [.012, .272]].reverse(), .054, .010, { holes: [[[-.075, .212], [-.045, .212], [-.045, .248], [-.075, .248]]] }), { ...GOLD, by: .235 });
  add(kit.turn([[.030, -.66], [.042, -.59], [.036, -.545], [.045, -.465], [.036, -.40], [.046, -.31], [.036, -.21], [.025, -.12], [.025, .118]], 9), { surface: 'wood', color: (x, y, z) => y < -.19 && y > -.42 ? mix('#7c0c30', '#d62a50', wave(.034, .046, Math.hypot(x, z))) : walnut(x, y, z) });
  for (const [y, r, h] of [[-.165, .048, .020], [-.425, .052, .018], [-.585, .056, .026]]) add(kit.turn([[r - .013, -h], [r, -h * .4], [r, h * .4], [r - .013, h]], 8), { ...GOLD, at: [0, y, 0] });
  add(kit.ball(.046, 8, 5), { ...GOLD, at: [0, -.66, 0], scale: [1, 1, .9] });
  for (const [x, y] of [[-.080, -.675], [.080, -.675], [0, -.768]]) add(kit.ring(.050, .021, 10, 4), { ...GOLD, at: [x, y, 0], scale: [1, 1, 1.25] });
  for (const [x, y] of [[-.150, -.675], [.150, -.675], [0, -.838]]) add(kit.gem(.028), { ...GOLD, at: [x, y, 0] });
  for (const f of [1, -1]) add(kit.gem(.03), { surface: 'gold', at: [0, -.66, f * .036], scale: [1, 1, .5], color: (x, y) => mix('#1a2cc0', '#8fd0ff', (y + .68) * 22) });

  // ---- the cat
  const C = { surface: null, part: 'motion', ...HEAD }, coat = (x, y, z, nx = 0, ny = 0) => mix(mix('#1c1440', '#3a2c78', wave(.34, .5, y)), '#8f7ae0', Math.max(0, ny) * .4), F = .345;
  add(kit.ball(.066, 9, 6), { ...C, at: [0, F + .05, -.012], scale: [1.05, .86, 1.35], color: coat });
  add(kit.ball(.034, 6, 4), { ...C, at: [0, F + .046, .066], scale: [1, 1.15, .7], color: '#fff2e0' });
  for (const s of [1, -1]) add(kit.ball(.021, 6, 4), { ...C, at: [s * .027, F + .014, .098], scale: [1, .75, 1.35], color: '#fff2e0' });
  add(kit.ball(.058, 11, 7), { ...C, at: [0, F + .102, .075], scale: [1.22, .95, .92], color: coat });
  for (const s of [1, -1]) {
    add(kit.turn([[.025, 0], [.017, .024], [0, .052]], 4), { ...C, at: [s * .042, F + .134, .072], rot: [0, 45, -s * 20], scale: [1.15, 1, .9], color: coat });
    add(kit.turn([[.015, 0], [0, .034]], 4), { ...C, at: [s * .043, F + .138, .083], rot: [6, 45, -s * 20], color: '#ff8fa8' });
    add(kit.ball(.0215, 8, 5), { ...C, at: [s * .028, F + .108, .116], scale: [1, 1.05, .55], color: '#e8ff5a' });
    add(kit.ball(.010, 6, 4), { ...C, at: [s * .026, F + .108, .1255], scale: [.85, 1.5, .5], color: '#0c0624' });
    add(kit.ball(.017, 6, 4), { ...C, at: [s * .012, F + .078, .121], scale: [1.05, .8, .8], color: '#fff2e0' });
  }
  add(kit.gem(.009), { ...C, at: [0, F + .090, .136], color: '#ff6f8e' });
  add(kit.ball(.014, 6, 4), { ...C, at: [0, F + .050, .100], color: '#ffce3a' });
  add(kit.tube([[0, F + .045, -.062], [.03, F + .035, -.125], [.075, F + .05, -.135], [.095, F + .10, -.128], [.072, F + .14, -.125], [.05, F + .125, -.125]], u => .019 - .005 * u, 11, 5), { ...C, color: (x, y, z) => x < .064 && y > F + .115 ? '#fff2e0' : coat(x, y, z) });

  const MID = [OFF[0], F, OFF[1] - .01], hub = new T.Vector3(), knock = [0, -.022, -.018, -.045, -.04, -.068, -.062, -.085];
  return { pivot: [0, 0, 0], animate({ t, walk, power, pivot }) {
    const [blade, moon, cat] = pivot.children, S = Math.sin, u = (t % 5.6) / 5.6;
    // down it comes, a jolt at a time; sits on the cat's ears, straining; gives up and flies back
    let y = 0, strain = 0;
    if (u > .3 && u < .62) { const q = (u - .3) / .32 * 7, i = Math.min(6, Math.floor(q)); y = knock[i] + (knock[i + 1] - knock[i]) * wave(.55, 1, q - i); }
    else if (u >= .62 && u < .84) { strain = 1; y = -.085 + .0035 * S(t * 47); }
    else if (u >= .84 && u < .93) { const q = (u - .84) / .09; y = -.085 * (1 - q) ** 3 + .028 * S(q * PI); }
    y = y * (1 - power) + power * .135; const tilt = (strain * .010 * S(t * 31) + walk * .006 * S(t * 11)) * (1 - power) + power * .012 * S(t * 60);
    for (const m of [blade, moon]) { m.rotation.z = tilt; m.position.set(tilt * .7, y - tilt * OFF[0], 0); }
    const look = (S(t * .8) + S(t * .47 + 2)) * .5, turn = Math.max(-.32, Math.min(.32, look * .6)) * (1 - power) * (1 - strain * .8), sy = 1 - .10 * strain * (1 - power) + .10 * power + .012 * S(t * 2.4), sx = 1 + .05 * strain * (1 - power);
    cat.rotation.set(0, turn, 0); cat.scale.set(sx, sy, sx); hub.set(...MID).multiply(cat.scale).applyEuler(cat.rotation); cat.position.set(...MID).sub(hub); cat.position.z += power * .035;
  } };
}

export default {
  id: 'sg_never_close', name: "We Never Close", base: 'great_weapon', slot: 'main_hand', cls: 'butcher',
  note: 'It would like to close. The cat is in the way.',
  hold: { turn: -14, tilt: 2 }, sky: 'ruby',
  icon: K => {
    const { path, face, line, oval, repeat, mirror, star, group, ink } = K, ear = s => path('M' + (50 + s * 4) + ' 63 ' + (50 + s * 13) + ' 52 ' + (50 + s * 14) + ' 68Z', '#4a34a0', 2.2) + face('M' + (50 + s * 8) + ' 62 ' + (50 + s * 11.8) + ' 56.5 ' + (50 + s * 12.3) + ' 65Z', '#ff8fa8');
    return group('translate(19.500 19) scale(.61) rotate(22 50 50)',
      // the key: shank and bow
      path('M45 90H55V106H45Z', 'gold', 2.8) +
      repeat(3, i => '<circle cx="' + [39, 61, 50][i] + '" cy="' + [108, 108, 119][i] + '" r="7.6" fill="none" stroke="' + ink + '" stroke-width="10.5"/>') + repeat(3, i => '<circle cx="' + [39, 61, 50][i] + '" cy="' + [108, 108, 119][i] + '" r="7.6" fill="none" stroke="#ffc53d" stroke-width="5.6"/>') + oval(50, 107, 5, 5, 'azure', 2) +
      // the shutter
      path('M30 34V6Q23 -6 26 -25Q47 -10 70 -9V34Z', 'steel', 3.6) + face('M31.500 32V5Q25.500 -6 27.600 -21Q32 -17.500 36 -15.500V32Z', '#f6fbff') +
      face('M36 34V-14.500Q51 -6.500 67 -5.500V34Z', '#2c49e0') + repeat(4, i => face('M36 ' + (-6 + i * 10) + 'H67V' + (-3 + i * 10) + 'H36Z', '#101a72')) + face('M36 -14.500V-8Q51 0 67 1V-5.500Q51 -6.500 36 -14.500Z', '#7f9cff') +
      path('M55 -1Q40 0 39.500 13Q40 27 55 28Q61 27.500 64 23Q52 24 50.500 13.500Q50 4 55 -1Z', '#ffd84a', 2) + star(61, 7, .5) +
      // the shop
      path('M23 44H77V88H23Z', '#c81f48', 3.2) + path('M29 48H71V88H29Z', '#ffc53a', 2.4) + face('M30 49H70V62H30Z', '#fff3b0') + repeat(2, i => face('M' + [31.5, 61][i] + ' 56H' + [35.5, 65][i] + 'V63H' + [31.5, 61][i] + 'ZM' + [37, 66][i] + ' 58H' + [40, 69][i] + 'V63H' + [37, 66][i] + 'Z', ['#1f9c8c', '#e8541c'][i])) +
      // the cat
      path('M35 88Q33 74 50 74Q67 74 65 88Z', '#33217c', 2.4) + ear(-1) + ear(1) + oval(50, 71.500, 15.500, 11.500, '#4a34a0', 2.4) + face('M37 69Q40 62.500 50 62Q60 62.500 63 69Q56 65.500 50 65.500Q44 65.500 37 69Z', '#7f66e0') +
      mirror(oval(43, 70.500, 5.2, 5.6, '#e8ff5a', 1.8) + oval(43.600, 70.800, 1.9, 4.1, ink, 0)) + oval(50, 78, 5.4, 3.6, '#fff2e0', 0) + face('M47.800 75.500H52.200L50 78Z', '#ff6f8e') + oval(44, 87, 4.4, 3.4, '#fff2e0', 1.8) + oval(56, 87, 4.4, 3.4, '#fff2e0', 1.8) +
      path('M18 87H82V95H18Z', '#d98a4a', 3) + face('M20 88.500H80V90.500H20Z', '#ffc488') +
      // awning, and the drum over it
      repeat(5, i => path('M' + (24 + i * 10.4) + ' 38H' + (34.4 + i * 10.4) + 'L' + (30 + i * 13.3).toFixed(1) + ' 52Q' + (23.4 + i * 13.3).toFixed(1) + ' 60 ' + (16.7 + i * 13.3).toFixed(1) + ' 52Z', i % 2 ? '#fff1d2' : '#e3264c', 2.4)) +
      path('M22 28H78V40H22Z', '#a85a30', 3) + face('M24 29.500H76V33H24Z', '#e59a5c') + path('M17 26H25V42H17Z', 'gold', 2.6) + path('M75 26H83V42H75Z', 'gold', 2.6)) +
      star(17, 24, .85) + star(84, 76, .8);
  },
  build,
};
