// Saint Fluorescent's own vestment: a fiddle-shaped chasuble quilted like a shop ceiling (one tile has the damp stain), two strip
// lights crossed on a rose window at the breast, a collar of little lancet windows and a stole of leaded glass that ends at the knees.
// The light comes from behind the glass. One of the two tubes is always about to go; when it does, all the glass dims with it.
// On the back the one member of the congregation who never misses a service: the moth from the sword, in stained glass.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const table = (rows, x) => { let i = 0; while (i < rows.length - 2 && x < rows[i + 1][0]) i++; const [a, p] = rows[i], [b, q] = rows[i + 1], t = Math.min(1, Math.max(0, (x - a) / (b - a))); return p + (q - p) * t; };
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The chasuble on the chest bone, by height: how far it stands out before and behind, and its half width (a violin's)
const OUT = [[.285, .198], [.225, .238], [.16, .262], [.09, .276], [-.17, .28]];
const BACK = [[.285, -.205], [.225, -.222], [.1, -.215], [.02, -.2], [-.06, -.172], [-.17, -.157]];
const WIDE = [[.285, .228], [.225, .212], [.15, .188], [.08, .184], [0, .2], [-.08, .226], [-.13, .226], [-.158, .19], [-.17, .14]];
const front = (x, y, up = 0) => [x, y, table(OUT, y) + up - .045 * Math.min(1.3, Math.abs(x) / .2) ** 3];
const back = (x, y, up = 0) => [x, y, table(BACK, y) - up + .045 * Math.min(1.3, Math.abs(x) / .2) ** 3];
const HEART = [0, .055], GLASS = { glow: 2.1 }, BAD = { glow: 2 };

// How well the bad tube burns, 0..1: fine, a stutter, out, two tries, and back. Everything that is lit reads the same clock.
const LOOP = 7;
const burn = t => {
  const u = ((t % LOOP) + LOOP) % LOOP;
  if (u < 3.8) return 1 - .1 * Math.max(0, Math.sin(u * 7)) ** 12;
  if (u < 4.6) return .62 + .38 * Math.sin((u - 3.8) * 25);
  if (u < 6.2) return .05 + .75 * Math.max(wave(.07, .02, Math.abs(u - 5.3)), wave(.1, .03, Math.abs(u - 5.75)));
  return .05 + .95 * wave(6.2, 6.4, u);
};
const lit = (node, f) => { for (const m of node?.children || []) if (m.material?.userData.glow) m.material.emissiveIntensity *= f(m.material.userData.glow); };

function shop(k) {
  const T = k.THREE, { mix } = k;
  const gold = (x, y, z, nx, ny, nz) => mix(mix('#b8560a', '#ffb81c', .5 + .5 * ny), '#ffe873', Math.max(0, ny) * .5 + Math.max(0, Math.abs(nz) - .6) * .8).multiplyScalar(1.3);
  // loose triangles, each turned to face the way it is told; hard edged
  const bag = opts => {
    const P = [], C = [];
    const tri = (a, b, c, out, col) => { const f = dot(cross(sub(b, a), sub(c, a)), out) < 0; P.push(...a, ...(f ? c : b), ...(f ? b : c)); const q = Array.isArray(col) ? col : [col, col, col]; C.push(q[0], q[f ? 2 : 1], q[f ? 1 : 2]); };
    const quad = (a, b, c, d, out, col) => { const q = Array.isArray(col) ? col : [col, col, col, col]; tri(a, b, c, out, [q[0], q[1], q[2]]); tri(a, c, d, out, [q[0], q[2], q[3]]); };
    const done = () => { if (!P.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); let i = 0; k.add(g, { ...opts, color: (...q) => { const c = C[i++]; return typeof c === 'function' ? c(...q) : c; } }); };
    return { tri, quad, done };
  };
  // a cloth sheet by rows and columns; color(column, row, x, y, z, nx, ny) cell by cell
  const sheet = (us, vs, at, color, flip) => {
    const p = [], ix = [], n = us.length;
    for (const v of vs) for (const u of us) p.push(...at(u, v));
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; flip ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    let q = 0; k.add(g, { surface: 'cloth', color: (...a) => { const c = Math.floor(q++ / 6); return color(c % (n - 1), Math.floor(c / (n - 1)), ...a); } });
  };
  // A pointed window in its own frame: x across, y from the sill to the point, z out of the glass. rows: [height 0..1, left, right].
  // both: seen from both sides (no lead then).
  const lancet = (M, { W, H, rim, deep, rows, both = false, turn = .55, metal, glass }) => {
    const f = t => (t <= turn ? 1 : Math.max(0, 1 - ((t - turn) / (1 - turn)) ** 1.9)), ts = rows.map(r => r[0]);
    const chev = t => (both || t <= 0 || t >= 1 ? 0 : .024), O = t => [W * f(t), H * t], I = t => [(W - rim) * f(t), rim + (H - 3.2 * rim) * t], mid = t => { const a = O(t), b = I(t); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    const dir = (a, h) => sub(M(a[0] + h[0], a[1] + h[1], h[2]), M(a[0], a[1], 0));
    for (let i = 0; i < ts.length - 1; i++) {
      const a = ts[i], b = ts[i + 1];
      for (const z of both ? [1, -1] : [1]) {
        const n = dir(I((a + b) / 2), [0, 0, z]), g = z * deep * .35;
        for (const s of [1, -1]) {
          const at = (p, h) => M(s * p[0], p[1], h);
          if (both) metal.quad(at(O(a), 0), at(O(b), 0), at(I(b), z * deep), at(I(a), z * deep), n, gold);
          else { metal.quad(at(O(a), -.004), at(O(b), -.004), at(mid(b), deep), at(mid(a), deep), dir(O(a), [s * .01, 0, .006]), gold); metal.quad(at(mid(a), deep), at(mid(b), deep), at(I(b), g), at(I(a), g), n, gold); }
          const c = rows[i][s > 0 ? 2 : 1], hot = mix(c, '#ffd98a', .12).multiplyScalar(.62), cold = mix(c, '#1a0640', .25).multiplyScalar(.46);
          if (!both) metal.quad(at(O(a), -.004), at(O(b), -.004), M(0, O(b)[1], -.004), M(0, O(a)[1], -.004), dir(O(a), [0, 0, -1]), '#2a1020');
          glass.quad(M(0, I(a)[1] + chev(a), z * deep * .8), M(0, I(b)[1] + chev(b), z * deep * .8), at(I(b), g), at(I(a), g), n, [hot, hot, cold, cold]);
        }
if (!both && i) for (const s of [1, -1]) { const [w, y] = I(a), c = y + chev(a), h = deep * .8 + .0025; glass.quad(M(0, c - .004, h), M(s * w, y - .004, g + .0025), M(s * w, y + .004, g + .0025), M(0, c + .004, h), n, '#14061f'); }
      }
    }
    const a = O(0), b = I(0); for (const z of both ? [1, -1] : [1]) metal.quad(M(-a[0], a[1], 0), M(a[0], a[1], 0), M(b[0], b[1], z * deep), M(-b[0], b[1], z * deep), dir(b, [0, -.3, z]), gold);
  };
  return { T, mix, gold, bag, sheet, lancet };
}

// ---- the cloth: a ceiling to wear
const US = [-1, -.62, -.52, -.2, -.15, .15, .2, .52, .62, 1], VS = [.285, .225, .205, .1, .08, -.025, -.045, -.135, -.17];
function cloth(k) {
  const { mix, gold, bag, sheet, lancet } = shop(k), metal = bag({ surface: 'gold' }), glass = bag(GLASS);
  const neck = x => .105 * wave(.125, .03, Math.abs(x));
  const paint = (seed, glowAt) => (c, r, x, y, z, nx, ny) => {
    if (c === 1 || c === 7) return mix('#d07808', '#ffc42a', wave(-.2, .25, y)); if (c > 1 && c < 7 && (c % 2 || (r % 2 && r < 7))) return mix('#2f8fd0', '#9fe6ff', wave(-.2, .25, y));                       // the grid, in gold thread
    const tile = Math.sin(c * 12.9 + r * 78.2 + seed) * 43758.5, own = tile - Math.floor(tile), near = glowAt ? wave(.24, .08, Math.hypot(x, y - HEART[1])) : 0;
    const field = c > 1 && c < 7, base = field ? mix(mix('#06204e', '#1263a6', .15 + .85 * wave(-.2, .28, y)), '#0a6a7c', .5 * own) : mix(mix('#c08a72', '#fff8e4', .35 + .65 * wave(-.2, .15, y) - .12 * own), '#9a78c0', .4 * wave(-.02, -.2, y));
    if (c === (glowAt ? 8 : 0) && r === (glowAt ? 4 : 2)) return mix(base, '#a8601c', .5);                 // the damp one
    return base.lerp(new k.THREE.Color(field ? '#5cb8e8' : '#fffdf0'), near * (field ? .55 : .6));
  };
  const lay = (f, up, nip = 1) => (u, v) => { const x = u * table(WIDE, v) * nip; return f(x, v > .28 ? v - (f === front ? neck(x) : 0) : v > .19 && f === front ? Math.min(v, .285 - neck(x) - .02 - (.285 - v) * .1) : v, up); };
  sheet(US, VS, lay(front, 0), paint(1, true)); sheet(US, VS, lay(back, 0), paint(4, false), true);
  const dark = () => '#4a2412', U2 = [-1, -.5, 0, .5, 1], V2 = [.285, .16, .04, -.08, -.17];
  sheet(U2, V2, lay(front, -.014, .98), dark, true); sheet(U2, V2, lay(back, -.014, .98), dark);
  // over the shoulders
  const HUMP = [[.198, .285], [.135, .352], [0, .376], [-.135, .352], [-.205, .285]];
  const over = (s, drop) => (u, v) => { const [z, y] = HUMP[v], x = .122 + u * .106, e = v === 0 ? front(x, .285)[2] : v === 4 ? back(x, .285)[2] : z * (1 - .1 * u); return [s * x, y - drop - (v % 4 ? .035 * u * u : 0), e]; };
  for (const s of [1, -1]) { sheet([0, .55, .67, 1], [0, 1, 2, 3, 4], over(s, 0), (c, r, x, y, z, nx, ny) => (c === 1 ? '#f0a020' : mix('#a87f86', '#fff2cc', .2 + .8 * Math.max(0, ny))), s > 0); sheet([0, 1], [0, 1, 2, 3, 4], over(s, .012), dark, s < 0); }
  // gold piping round the whole edge
  const down = [.225, .15, .08, 0, -.08, -.13, -.158], edge = s => [...down.map(y => front(s * table(WIDE, y), y, .002)).reverse(), ...[0, 1, 2, 3, 4].map(v => over(s, -.002)(1, v)), ...down.map(y => back(s * table(WIDE, y), y, .002))];
  const loop = [front(0, -.176, .003), ...edge(1), back(0, -.176, .003), ...edge(-1).reverse()]; loop.push(loop[0]);
  k.add(k.tube(loop, .0115, 52, 3), { surface: 'gold', color: gold });

  // ---- the collar: seven lancets standing round the back of the neck, on a gold cord that runs down into the neckline
  const ring = a => { const c = Math.cos(a), b = .5 - .5 * c; return [Math.sin(a) * .178, .25 + .085 * wave(0, .4, b) - .025 * wave(.6, 1, b), c > 0 ? c * .19 : c * .2]; };
  const hues = [['#7a1fd8', '#e0207a'], ['#0e8f8a', '#6fae22'], ['#d8286a', '#e08a14'], ['#3a35d0', '#a024c0'], ['#e06a10', '#d8a820']];
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (i - 4) * .6, b = .5 - .5 * Math.cos(a), base = ring(a), lean = (70 - 22 * wave(.4, .95, b)) * Math.PI / 180, side = [Math.cos(a), 0, -Math.sin(a) * 1.1], up = [Math.sin(a) * Math.sin(lean), Math.cos(lean), Math.cos(a) * Math.sin(lean)], out = [Math.sin(a) * Math.cos(lean), -Math.sin(lean), Math.cos(a) * Math.cos(lean)];
    const H = .1 + .075 * wave(.35, 1, b), h = hues[Math.abs(i - 4)];
    lancet((x, y, z) => [0, 1, 2].map(j => base[j] + side[j] * x * (1 + y * 1.6) + up[j] * y + out[j] * z), { W: .052, H, rim: .0115, deep: .009, rows: [[0, h[0], h[0]], [.5, h[1], h[1]], [.82, h[1], h[1]], [1]], both: true, turn: .45, metal, glass });
  }
  const inner = s => [0, 1, 2, 3].map(v => over(s, -.004)(0, v));
  const nape = Array.from({ length: 5 }, (_, i) => ring(2.5 + (Math.PI * 2 - 5) * i / 4)), dip = s => [[.112, .262], [.075, .228], [.035, .188]].map(([x, y]) => front(s * x, y, .004)), cord = [front(0, .178, .004), ...dip(1).reverse(), ...inner(1), ...nape, ...inner(-1).reverse(), ...dip(-1), front(0, .178, .004)];
  k.add(k.tube(cord, .0135, 34, 3), { surface: 'gold', color: gold });
  for (const s of [1, -1]) k.add(k.tube([front(s * .212, -.1), [s * .244, -.085, .1], [s * .248, -.075, 0], [s * .23, -.075, -.1], back(s * .21, -.09)], .011, 7, 3), { surface: 'gold', color: gold });

  // ---- the moth on the back, wings of glass in gold leading
  const wing = (s, rim, cols) => {
    const at = (p, up) => back(s * p[0] * 1.2, p[1] * 1.25 + .09, up), n = [0, 0, -1], c = rim.reduce((q, p) => [q[0] + p[0] / rim.length, q[1] + p[1] / rim.length], [0, 0]);
    const inn = rim.map(p => [p[0] + (c[0] - p[0]) * .2, p[1] + (c[1] - p[1]) * .2]);
    for (let i = 0; i < rim.length; i++) { const j = (i + 1) % rim.length; metal.quad(at(rim[i], .001), at(rim[j], .001), at(inn[j], .013), at(inn[i], .013), n, gold); glass.tri(at(c, .016), at(inn[i], .011), at(inn[j], .011), n, [cols[0], cols[1 + i % 2], cols[1 + i % 2]]); }
  };
  for (const s of [1, -1]) {
    wing(s, [[.012, .02], [.02, .055], [.075, .095], [.14, .1], [.138, .06], [.1, .012], [.05, .0]], ['#c07a1c', '#b01058', '#8a0c78']);
    wing(s, [[.012, -.002], [.05, -.008], [.098, -.012], [.1, -.05], [.07, -.092], [.04, -.075], [.016, -.04]], ['#b88a18', '#b85006', '#a81250']);
    k.add(k.tube([[s * .006, .165, -.236], [s * .034, .2, -.24], [s * .07, .212, -.236]], .0055, 3, 3), { surface: 'gold', color: gold });
  }
  k.add(k.turn([[0, -.075], [.013, -.05], [.017, -.02], [.013, .012], [.02, .035], [0, .06]], 6), { surface: 'gold', at: [0, .09, -.224], scale: [1.25, 1.25, 1], color: gold });

  // ---- the relic on the breast: a rose window, and two tubes crossed on it (the bad one is a part of its own: it burns by itself)
  const z0 = Z0, N = 12;
  const at = (a, r, z) => [HEART[0] + Math.sin(a) * r, HEART[1] + Math.cos(a) * r, z0 + z - .12 * Math.max(0, r * Math.abs(Math.sin(a)) - .07)], n = [0, 0, 1], R = .098;
  const HUE = ['#5a1cc0', '#c81a86', '#0b7f86', '#d8620e'];
  for (let i = 0; i < N; i++) {
    const a = (i - .5) / N * Math.PI * 2, b = (i + .5) / N * Math.PI * 2, m = (a + b) / 2, q = (b - a) * .09, c = HUE[i % 4], hot = mix(c, '#ffe08a', .3).multiplyScalar(.75), deep = mix(c, '#12043a', .1).multiplyScalar(.6);
    glass.quad(at(a + q, .03, .016), at(b - q, .03, .016), at(b - q, .072, .01), at(a + q, .072, .01), n, [hot, hot, deep, deep]);
    glass.tri(at(a + q, .072, .01), at(b - q, .072, .01), at(m, R - .006, .008), n, deep);
    metal.quad(at(a, R - .012, .008), at(b, R - .012, .008), at(b, R, .022), at(a, R, .022), n, gold); metal.quad(at(a, R, .022), at(b, R, .022), at(b, R + .014, 0), at(a, R + .014, 0), n, gold);
    const L = i % 2 ? .02 : .038; for (const [u, v] of [[a, m], [m, b]]) metal.tri(at(u === a ? a + .06 : m, u === a ? R + .01 : R + .014 + L, u === a ? .001 : .004), at(v === b ? b - .06 : m, v === b ? R + .01 : R + .014 + L, .004), at(m, R + .008, .018), n, gold);
  }
  tube(k, gold, -47, .036, GLASS);
  // where they cross: a light switch, in the ON position
  k.add(k.box(.052, .06, .02, .007), { surface: 'gold', at: [0, HEART[1], z0 + .094], color: gold });
  k.add(k.box(.026, .036, .016, .005), { surface: 'gold', at: [0, HEART[1], z0 + .106], rot: [-14, 0, 0], color: (x, y) => mix('#e8d2ac', '#ffffff', wave(-.02, .02, y - HEART[1])).multiplyScalar(1.4) });
  metal.done(); glass.done();
}

const Z0 = .281, L = .186, R0 = .0215;
function tube(k, gold, deg, z, G) {
  const { mix } = k, bad = G === BAD, O = { at: [0, HEART[1], Z0 + z], rot: [0, 0, deg] }, c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), along = (x, y) => -(x * s) + (y - HEART[1]) * c;
  k.add(k.turn([[R0, -L + .024], [R0, -L + .05], [R0, -.07], [R0, 0], [R0, .07], [R0, L - .05], [R0, L - .024]], 8), { ...G, ...O, color: (x, y, zz, nx, ny, nz) => { const e = L - .024 - Math.abs(along(x, y)); return mix(mix(bad ? '#b096a4' : '#9cb0a4', bad ? '#8a2c80' : '#1c8a7a', Math.max(0, 1 - nz) * .7), bad ? '#2a0f3c' : '#0c5a5a', wave(bad ? .045 : .02, 0, e) * .9); } });
  for (const e of [1, -1]) {
    const M = G === BAD ? BAD : { surface: 'gold' }, col = G === BAD ? (...q) => gold(...q).multiplyScalar(.3) : gold;
    k.add(k.turn([[R0 + .004, L - .034], [R0 + .006, L - .02], [R0 + .006, L - .006], [R0 - .003, L], [0, L]], 8), { ...O, ...M, scale: [1, e, 1], color: col });
    k.add(k.gem(.011), { ...M, at: [-s * e * (L + .01), HEART[1] + c * e * (L + .01), Z0 + z], rot: [0, 0, deg], scale: [1.2, 1.6, 1], color: col });
  }
}

// ---- the ends of the stole, one on each thigh
function stole(k) {
  const { bag, lancet } = shop(k), metal = bag(GLASS), glass = bag(GLASS);
  const soft = { ...metal, quad: (a, b, c, d, o, f) => metal.quad(a, b, c, d, o, (x, y, z, nx, ny, nz) => k.mix('#5a2002', '#9a5c06', .4 + .4 * ny + .35 * nz)) };
  const rows = [[0, '#d8820e', '#d8820e'], [.15, '#d8286a', '#e0560e'], [.31, '#a01cb0', '#d8286a'], [.47, '#4a22cc', '#a01cb0'], [.63, '#0b6f9c', '#4a22cc'], [.79, '#16a06a', '#0b7f86'], [.91, '#8ab022', '#8ab022'], [1]];
  lancet((x, y, z) => [-x * (.8 + y * 1.0), .125 - y, .234 + y * .08 + z], { W: .064, H: .47, rim: .0125, deep: .014, rows, turn: .7, metal: soft, glass });
  metal.done(); glass.done();
}

export default {
  id: 'sg_flicker_robe', name: "Robe of the Flickering Saint", base: 'cloth_chest', slot: 'chest', cls: 'hexer',
  note: 'Blessed are the maintenance staff, for they are not coming.',
  sky: 'orchid',
  icon(K) {
    const { path, face, line, oval, repeat, mirror, group, star, ink } = K, IV = '#fff4dc', BL = '#1560a8';
    const arch = (x, y, a, k, c, d) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + k + ')', path('M-8.500 6V-10Q-8 -19 0 -26Q8 -19 8.500 -10V6Z', 'gold', 2.6) + path('M-4.800 6V-9.500Q-4.500 -15 0 -19.500Q4.500 -15 4.800 -9.500V6Z', c, 1.4) + face('M-4.200 -4.500H4.200V6H-4.200Z', d) + line('M-4.500 -4.500H4.500', ink, 1.3) + line('M-2.600 -9Q-2.400 -12.500 0 -15.500', '#ffffffaa', 1.3));
    const BODY = 'M15 22Q32 25 41 20L50 33 59 20Q68 25 85 22Q88 36 82 46Q81 54 88 67Q88 73 80 73.500Q50 78 20 73.500Q12 73 12 67Q19 54 18 46Q12 36 15 22Z';
    const tube = (a, c, d, e) => group('translate(50 48) rotate(' + a + ')', path('M-33 -5H33V5H-33Z', c, 2.8) + face('M-31 -3.700H31V.8H-31Z', d) + face('M-31 1.800H31V3.700H-31Z', e) + repeat(2, i => group('scale(' + (i ? -1 : 1) + ' 1)', path('M28.500 -6H34L36 -4V4L34 6H28.500Z', 'gold', 2.4) + path('M36 -1.700H39.500V1.700H36Z', 'gold', 1.5))));
    const end = (m) => group(m, path('M30 73H45.500L46.500 88 38 98.500 29 88Z', 'gold', 2.6) + path('M32.500 75H43.300L44 87.300 38 94.500 31.700 87.300Z', '#e8327a', 1.2) + face('M32.300 80 38 83.500 43.600 80 43.900 85.500 38 89 32 85.500Z', '#7a35ff') + face('M31.900 85.500 38 89 44 85.500V87.300L38 94.500 31.700 87.300Z', '#19b89a') + line('M32.300 80 38 83.500 43.600 80M32 85.500 38 89 44 85.500', ink, 1.3));
    return group('translate(4.500 7) scale(.91)',
      arch(27, 20, -50, .92, '#c62ae0', '#4a35e0') + arch(73, 20, 50, .92, '#c62ae0', '#4a35e0') + arch(37, 16, -24, .92, '#9ade3a', '#12a08a') + arch(63, 16, 24, .92, '#9ade3a', '#12a08a') + arch(50, 14, 0, .84, '#ff4f92', '#8a3cff') + path('M30 20Q50 8 70 20L62 24Q50 17 38 24Z', '#5a2a18', 2) +
      end('') + end('translate(100 0) scale(-1 1)') +
      path(BODY, IV, 5) + mirror(face('M15 24Q12.500 36 18 46Q19 54 12 67Q13 71 18 72.500Q24 56 20.500 43Q18 32 20 23Z', '#d8b2cc')) +
      path('M31 23Q36 23.500 41 20L50 33 59 20Q64 23.500 69 23Q62 48 71 74Q50 77.500 29 74Q38 48 31 23Z', BL, 0) + face('M30.500 66Q50 71 69.500 66L71 74Q50 77.500 29 74Z', '#0b2f66') + line('M43 26V75M57 26V75M34 64Q50 67 66 64', '#7fd8ff', 1.4) +
      mirror(line('M31 23Q38 48 29 74', ink, 5) + line('M31 23Q38 48 29 74', '#ffbe2e', 2.8)) +
      path(BODY, 'none', 6.6) + path(BODY, 'none', 3.6, 'gold') +
      group('translate(50 47.500) scale(.8) translate(-50 -48)',
        path('M' + repeat(24, i => { const a = i * 15 * Math.PI / 180, r = i % 2 ? 18.5 : i % 4 ? 21.5 : 26; return (i ? 'L' : '') + (50 + Math.sin(a) * r).toFixed(1) + ' ' + (48 - Math.cos(a) * r).toFixed(1); }) + 'Z', 'gold', 2.8) + oval(50, 48, 16, 16, ink, 1) +
        repeat(8, i => group('rotate(' + (i * 45) + ' 50 48)', face('M50 45 45.300 36.500Q45.600 33.400 50 32.600Q54.400 33.400 54.700 36.500Z', ['#ff3f8a', '#9a4aff', '#20c8b8', '#ff9a2a'][i % 4]))) +
        tube(43, '#c9f7e6', '#ffffff', '#3cc8a8') + tube(-43, '#ffd9f4', '#ffffff', '#d85ac0') +
        path('M43.500 40.500H56.500V55.500H43.500Z', 'gold', 2.6) + path('M47 43.500H53V52.500H47Z', '#fffaf0', 1.4) + face('M47.700 48.500H52.300V51.800H47.700Z', '#d9b48a'))) +
      star(83, 36, .7) + star(13, 60, .5);
  },
  wear: [
    { on: 'chest', build(k) { cloth(k); return { animate({ t, hit, pivot }) { const b = Math.max(hit, burn(t)); lit(pivot.parent?.children[0], () => .72 + .28 * b); } }; } },
    { on: 'chest', build(k) { tube(k, shop(k).gold, 47, .072, BAD); return { animate({ t, hit, pivot }) { const b = Math.max(hit, burn(t)); lit(pivot.parent?.children[0], () => b); } }; } },
    { on: 'thigh_L', build(k) { stole(k); return { animate({ t, hit, pivot }) { const b = Math.max(hit, burn(t)); lit(pivot.parent?.children[0], () => .72 + .28 * b); } }; } },
  ],
};
