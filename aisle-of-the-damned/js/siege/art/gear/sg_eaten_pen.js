// The Pen It Ate: a fountain pen the size of a sword, half swallowed by a mimic crate that is still chewing. The nib is the blade,
// the crate's jaws are the guard, its tongue is the grip. A bead of ink runs down the slit; the eye follows it; the jaws take it.
// Moving parts are three meshes (jaws, eye, ink). The jaws and the ink are moved by morph targets, tied on the first time it is drawn:
// every corner notes how it goes, in the order it is added (TAGS), and an exact turn is (cos - 1) of one target and sin of another.
const D = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const HINGE = [.034, .112], EYE = [-.172, .462, .034], TIP = [0, .968, .004], LOOP = 7;
// The nib, bottom to top: [y, half width, height of the arch]
const NIB = [[.492, .052, .054], [.53, .064, .056], [.57, .092, .056], [.602, .126, .054], [.622, .152, .052], [.645, .133, .051], [.664, .128, .05], [.72, .112, .046], [.79, .086, .037], [.86, .054, .026], [.92, .026, .016], [.955, .012, .01]];
const nib = y => { let i = 1; while (i < NIB.length - 1 && NIB[i][0] < y) i++; const a = NIB[i - 1], b = NIB[i], t = clamp((y - a[0]) / (b[0] - a[0])); return a.map((v, j) => v + (b[j] - v) * t); };
const HOLE = .65;
const track = y => (y > .5 ? nib(y)[2] : .062) + .004;             // how far out the bead runs
let TAGS = null;

function build(k) {
  const T = k.THREE, mix = k.mix, jaws = [], inks = []; TAGS = { jaws, inks };
  const corners = g => (g.index ? g.index.count : g.attributes.position.count);
  const tris = (P, f) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
  // rings of points joined into a skin, closed at both ends, hard edged, always facing out
  const loft = rings => {
    const out = [], mid = r => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length, s[2] + p[2] / r.length], [0, 0, 0]), M = rings.map(mid);
    const tri = (a, b, c, m) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], d = n.reduce((s, v, i) => s + v * ((a[i] + b[i] + c[i]) / 3 - m[i]), 0); out.push(...a, ...(d < 0 ? c : b), ...(d < 0 ? b : c)); };
    for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], m = M[i].map((v, j) => (v + M[i + 1][j]) / 2); for (let j = 0; j < a.length; j++) { const n = (j + 1) % a.length; tri(a[j], a[n], b[n], m); tri(a[j], b[n], b[j], m); } }
    const all = mid(M); for (const r of [rings[0], rings.at(-1)]) for (let j = 1; j < r.length - 1; j++) tri(r[0], r[j], r[j + 1], all);
    return tris(out);
  };
  const metal = (dark, light, top) => (y0, h) => (x, y, z, nx, ny, nz) => mix(mix(dark, light, (y - y0) / h * .7 + .3), top, Math.max(0, ny) * .55 + Math.max(0, Math.abs(nz) - .6) * .7).multiplyScalar(1.4);
  const gold = metal('#b04e04', '#ffb20c', '#ffe35a'), GOLD = { surface: 'gold' }, LACQ = { surface: null }, FLESH = { surface: 'skin' };

  // ---- the nib: gold in the middle, a line engraved round it, a steel edge; the slit is a real groove
  const lift = (u, y, a) => (u < .01 ? (y > HOLE ? a - .013 : a) : u <= .1 ? a : u <= .66 ? a * (1 - .32 * ((u - .1) / .56) ** 1.5) : a * .68 * (1 - (u - .66) / .34));
  const strip = (us, side, front, color, opt = GOLD, rows = NIB, off = 0) => {
    const P = [];
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < us.length - 1; j++) {
      const c = (r, u) => { const [y, w, a] = rows[r]; return [side * (w + off) * u, y, front ? lift(u, y, a) + off : -.012 * (1 - u) - off]; }, a = c(i, us[j]), b = c(i, us[j + 1]), d = c(i + 1, us[j]), e = c(i + 1, us[j + 1]);
      P.push(...(side > 0 === front ? [a, b, e, a, e, d] : [a, e, b, a, d, e]).flat());
    }
    k.add(tris(P), { ...opt, color }); return P.length / 3;
  };
  const inked = (y, x) => wave(.80, .90, y + .03 * Math.sin(x * 70));
  const plateGold = (x, y, z, nx, ny, nz) => { const [, w] = nib(y), u = Math.abs(x) / w; return mix(mix('#e07a06', '#ffc21e', wave(.5, .72, y)), '#fff08a', wave(.35, .05, u) * .5 + Math.max(0, nx) * .25).lerp(new T.Color('#8a3c08'), wave(.53, .49, y) * .7).multiplyScalar(1.35); };
  const steel = (x, y, z, nx) => { const u = Math.abs(x) / nib(y)[1]; return mix(mix('#7f8fc0', '#dfeaff', wave(.55, .8, y) * .6 + .4 * u), '#ffffff', u > .9 ? .8 : Math.max(0, -nx) * .4).multiplyScalar(1.35); };
  for (const s of [1, -1]) {
    strip([0, .1], s, true, (x, y) => (y > HOLE ? mix('#2410a0', '#4a22e0', wave(.65, .9, y)) : plateGold(x, y, 0, 0, 0, 0)));
    strip([.1, .38, .66], s, true, plateGold);
    strip([.66, .74], s, true, () => '#6b2c08');
    strip([.74, 1], s, true, steel);
    strip([.6, 1], s, false, steel); strip([0, .6], s, false, (x, y) => mix('#8a3c08', '#f0a010', wave(.5, .8, y)));
    // scrolls worked into the shoulders
    const c = (x, y, up = .003) => { const [, w, a] = nib(y); return [x * s, y, lift(Math.abs(x) / w, y, a) + up]; }, curl = [];
    for (let i = 0; i <= 7; i++) { const q = i / 7, a = (200 - q * 420) * D, r = .028 * (1 - q * .72); curl.push(c(.064 + Math.cos(a) * r, .61 + Math.sin(a) * r)); }
    k.add(k.tube([c(.02, .505), c(.028, .55), ...curl], u => .006 * (1.2 - u * .5), 11, 3), { ...GOLD, color: (x, y, z, nx, ny) => mix('#c05a04', '#fff6b0', .55 + ny * .5).multiplyScalar(1.4) });
  }
  // the breather hole: a heart, dark, with a raised rim
  const heart = r => [[0, -1.25], [.62, -.5], [1, .2], [.86, .78], [.42, .92], [0, .52], [-.42, .92], [-.86, .78], [-1, .2], [-.62, -.5]].map(([x, y]) => [x * r, y * r]);
  k.add(k.plate(heart(.03), .016, .005), { ...GOLD, at: [0, HOLE, .0505], rot: [-4, 0, 0], color: (x, y, z, nx, ny, nz) => mix('#d07006', '#fff2a0', nz * .6 + ny * .4).multiplyScalar(1.4) });
  k.add(new T.ShapeGeometry(new T.Shape(heart(.019).map(q => new T.Vector2(...q)))), { ...LACQ, at: [0, HOLE, .0595], rot: [-4, 0, 0], color: '#1c0a52' });
  // the feed behind it: a black comb with ink in its teeth
  const F = [[.49, .046, .058], [.53, .046, .06]]; for (let i = 0; i < 5; i++) { const y = .546 + i * .046, w = .05 - i * .0062, d = .062 - i * .0066; F.push([y, w * .7, d * .68], [y + .01, w, d], [y + .031, w * .95, d * .95]); } F.push([.776, .015, .024], [.85, .004, .013]);
  k.add(loft(F.map(([y, w, d]) => [[w, y, -.006], [w, y, -d * .62], [w * .5, y, -d], [-w * .5, y, -d], [-w, y, -d * .62], [-w, y, -.006]])), { ...LACQ, color: (x, y, z, nx, ny, nz) => { const r = F.some(f => Math.abs(f[0] - y) < 1e-4 && f[1] === Math.abs(x)); return mix(r || Math.abs(x) > .02 ? '#3a2a86' : '#241a5c', '#8f86f0', Math.max(0, ny) * .6 + Math.max(0, -nz) * .28); } });

  // ---- the barrel: marbled emerald, bitten; it goes down the crate's throat and comes out at the pommel
  const marble = (x, y, z) => { const a = Math.atan2(x, z), q = Math.sin(a * 2 + y * 34 + 1.6 * Math.sin(y * 21 + a * 3)) * .5 + .5, v = Math.pow(1 - Math.abs(Math.sin(a * 1.5 - y * 27 + 1.4 * Math.sin(a * 2 + y * 15))), 5); return mix(mix('#025a4a', '#0cc58c', q), '#d8ffc4', v * .85); };
  const girth = y => .051 + .011 * Math.sin(clamp((y - .1) / .37) * Math.PI), BANDS = [[.55, 0], [.16, 2], [.42, 1], [.34, 0], [.1, 3], [.62, 1], [.3, 0], [.2, 2], [.5, 1], [.44, 0], [.12, 2], [.36, 1]], HUES = [['#02493f', '#0a8f6c'], ['#069c72', '#1fdc9a'], ['#7df0b4', '#e6ffd0'], ['#e08a10', '#ffd84a']], all = BANDS.reduce((n, b) => n + b[0], 0);
  { const P = [], C = [], ys = [.18, .3, .322, .344, .366, .388, .412, .45]; let from = 0;
    const at = (a, y) => { const q = a + y * 9 + .32 * Math.sin(y * 31 + a * 2), r = girth(y); return [Math.sin(q) * r, y, Math.cos(q) * r]; };
    for (const [w, h] of BANDS) { const a = from / all * Math.PI * 2, b = (from += w) / all * Math.PI * 2, [lo, hi] = HUES[h];
      for (let i = 0; i < ys.length - 1; i++) { const c = [at(a, ys[i]), at(b, ys[i]), at(b, ys[i + 1]), at(a, ys[i + 1])]; for (const j of [0, 1, 2, 0, 2, 3]) { P.push(...c[j]); C.push(mix(lo, hi, wave(.2, .43, c[j][1]))); } } }
    let n = 0; const g = tris(P), N = g.attributes.normal, Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const l = Math.hypot(Q.getX(i), Q.getZ(i)), f = .75, v = new T.Vector3(N.getX(i) * (1 - f) + Q.getX(i) / l * f, N.getY(i) * (1 - f), N.getZ(i) * (1 - f) + Q.getZ(i) / l * f).normalize(); N.setXYZ(i, v.x, v.y, v.z); }      // nearly round
    k.add(g, { ...LACQ, color: () => C[n++] }); }
  k.add(k.turn([[.05, .436], [.064, .442], [.066, .454], [.057, .462], [.064, .472], [.06, .488], [.03, .508]], 12), { ...GOLD, color: gold(.436, .07) });
  // where it has been bitten: two arcs of punctures
  for (const [a, y, q] of [[-38, .352, 1], [-14, .336, 1.15], [12, .343, .9], [22, .412, 1.1], [44, .402, .85], [186, .35, 1.1], [208, .362, .9]]) for (const [r, o, c] of [[.0125, .0012, '#e6ffd8'], [.0082, .0026, '#04473a']]) { const e = girth(y) + o; k.add(new T.CircleGeometry(r * q, 6), { ...LACQ, at: [Math.sin(a * D) * e, y - o * .8, Math.cos(a * D) * e], rot: [0, a, 18], scale: [1, 1.35, 1], color: c }); }
  // the tail of the pen
  k.add(k.turn([[.02, -.1], [.034, -.108], [.034, -.12], [.027, -.126]], 8), { ...GOLD, color: gold(-.126, .03) });
  k.add(k.turn([[.018, -.182], [.03, -.168], [.034, -.142], [.027, -.124]], 9), { ...LACQ, color: marble });
  k.add(k.turn([[0, -.212], [.012, -.202], [.023, -.19], [.016, -.176]], 7), { ...GOLD, color: gold(-.212, .04) });
  // the bank's bead chain, and nothing on the end of it
  const chain = new T.CatmullRomCurve3([[0, -.214, 0], [.018, -.246, .004], [.02, -.285, .008], [-.004, -.322, .01], [-.034, -.342, .01]].map(p => new T.Vector3(...p)));
  for (let i = 0; i <= 5; i++) { const p = chain.getPointAt(i / 5); k.add(new T.IcosahedronGeometry(.0145, 0), { ...GOLD, at: p.toArray(), color: (x, y, z, nx, ny) => mix('#8c98c8', '#ffffff', .5 + ny * .5).multiplyScalar(1.3) }); }

  // ---- the grip: the core, and the tongue wound round it, out over the lip and lolling off the end
  k.add(new T.CylinderGeometry(.0185, .0185, .21, 7, 1, true), { ...LACQ, at: [0, 0, 0], color: '#04604e' });
  k.add(k.turn([[.02, .088], [.042, .092], [.046, .104], [.036, .116]], 8), { ...GOLD, color: gold(.088, .03) });
  const tongue = [[.004, .175, .074], [.006, .152, .092], [.014, .122, .092], [.03, .098, .066], [.0385, .086, .03]]; for (let i = 0; i <= 17; i++) { const a = (15 - i * 72) * D, r = .0195; tongue.push([Math.cos(a) * r, .066 - i * .0092, Math.sin(a) * r]); } tongue.push([-.03, -.1, .022], [-.052, -.112, .036], [-.072, -.134, .04], [-.074, -.158, .034]);
  k.add(k.tube(tongue, u => (u < .2 ? .021 - u * .045 : u > .82 ? .012 + .009 * Math.sin(clamp((u - .82) / .18) * Math.PI * .86) : .012), 42, 5), { ...FLESH, color: (x, y, z, nx, ny, nz) => { const r = Math.hypot(x, z) || 1, out = (nx * x + nz * z) / r; return mix(mix('#b8104e', '#ff5f92', out * .6 + .45), '#ffc2cf', Math.max(0, ny) * .35); } });
  // the throat it is all going down
  k.add(k.turn([[.034, .1], [.06, .118], [.082, .15], [.086, .185], [.07, .2], [.056, .18]], 10), { ...FLESH, scale: [1, 1, .74], color: (x, y, z, nx, ny) => mix(mix('#6e0a34', '#e02860', (y - .1) * 9), '#ff8fa6', Math.max(0, ny) * .6) });
  // the stalk
  k.add(k.tube([[-.066, .18, -.006], [-.092, .28, -.012], [-.128, .345, 0], [-.166, .378, .02], [-.176, .43, .028]], u => .0155 - .004 * Math.sin(u * Math.PI), 7, 5), { ...FLESH, color: (x, y, z, nx, ny) => mix(mix('#8a1450', '#ff6a9a', wave(.22, .42, y)), '#ffd0da', Math.max(0, ny) * .5) });

  // ---- the jaws: a packing crate split down the middle, plank by plank; brass on the corners, broken board ends for teeth
  const JAW = { surface: 'timber', part: 'motion' };
  for (const s of [1, -1]) {
    const add = (g, o) => { jaws.push([s, corners(g)]); k.add(g, { ...JAW, ...o }); };
    const wood = i => (x, y, z, nx, ny, nz) => mix(mix(['#8a4616', '#a85a1e', '#96501a'][i], ['#e89a48', '#f6b45e', '#eaa650'][i], wave(.04, .15, Math.abs(x)) * .6 + .25 * Math.sin(y * 90 + i)), '#ffe0a0', Math.max(0, ny) * .55 + (Math.abs(nz) < .7 && Math.abs(nx) > .5 ? .25 : 0)).lerp(new T.Color('#3a1408'), wave(.06, .035, Math.abs(z)) * (nx * s < 0 ? .7 : 0));
    const flip = pts => (s > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse());
    const BOARDS = [[[.018, .102], [.07, .096], [.126, .128], [.142, .158], [.046, .16]], [[.05, .165], [.144, .163], [.158, .2], [.16, .226], [.056, .228]], [[.06, .233], [.161, .231], [.158, .27], [.166, .304], [.128, .291], [.104, .312], [.066, .3]]];
    for (const f of [1, -1]) BOARDS.forEach((b, i) => add(k.plate(flip(b), .022, f > 0 ? .005 : 0), { at: [0, 0, f * (.071 + (i === 1 ? .003 : 0))], color: wood(i) }));
    // the outer wall
    for (const [i, [a, b]] of [[[.068, .094], [.134, .136]], [[.136, .14], [.163, .21]], [[.163, .215], [.16, .292]]].entries()) {
      const n = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(...n), nx = n[0] / l * .018, ny = n[1] / l * .018, q = (p, o, z) => [(p[0] - nx * o) * s, p[1] - ny * o, z], ring = z => [q(a, 0, z), q(b, 0, z), q(b, 1, z), q(a, 1, z)];
      add(loft([ring(-.066), ring(.066)]), { color: wood((i + 1) % 3) });
    }
    // brass corners with a nail through each
    for (const f of [1, -1]) for (const [pts, nx, ny] of [[[[.172, .312], [.118, .306], [.13, .284], [.146, .28], [.15, .24], [.172, .236]], .156, .292], [[[.15, .172], [.104, .15], [.104, .13], [.074, .118], [.066, .088], [.136, .124]].reverse(), .12, .14]]) {
      const P = s > 0 ? pts.slice().reverse() : pts.slice().reverse().map(([x, y]) => [-x, y]).reverse();
      if (f > 0 || ny > .2) add(k.plate(P, .014, 0), { at: [0, 0, f * .083], color: (x, y, z, nx, ny, nz) => mix(mix('#b85a06', '#ffc02a', .5 + ny * .5), '#fff0a0', Math.abs(nz) * .3 + Math.max(0, ny) * .4) });
      if (f > 0) add(k.gem(.011), { at: [nx * s, ny, .092], scale: [1, 1, .6], color: (x, y) => mix('#8a3a06', '#fff6c0', (y - ny + .01) * 50) });
    }
    // the teeth: they close past one another
    for (const f of [1, -1]) for (let i = 0; i < 3; i++) {
      const y = (s > 0 ? .176 : .2) + i * .047, L = [.066, .058, .07][(i + (s > 0 ? 0 : 1)) % 3], x0 = .066, h = .021, z = f * .076, ring = (x, h0, t, dy = 0) => [[x, -h0 + dy, -t], [x, h0 + dy, -t], [x, h0 * .8 + dy, t], [x, -h0 * .8 + dy, t]].map(([a, b, c]) => [a * s, y + b, z + c * f]);
      add(loft([ring(x0 + .012, h, .013), ring(x0 - L * .55, h * .82, .0125, .002), ring(x0 - L, h * .3, .007, .006)]), { color: (x, yy, zz, nx, ny, nz) => mix(mix('#c98a48', '#fff4d2', wave(.07, .035, Math.abs(x))), '#ffffff', Math.max(0, ny) * .4).lerp(new T.Color('#5a30c0'), i === 2 ? .5 * wave(.012, .0, x * s) : 0) });
    }
    if (s < 0) continue;
    // the delivery docket, spiked on a nail: sign here, here and here. Somebody did, twice.
    const X = .142, Y = .236, W = .046, H = .124, R = -9 * D, P = [], C = [], pt = (u, v, o) => { const x = u * Math.cos(R) - -v * Math.sin(R), y = u * Math.sin(R) + -v * Math.cos(R); return [X + x, Y + y, .1 + .02 * (v / H) ** 2 * 1.4 - .003 * (u / W) ** 2 + o]; };
    const quad = (u0, u1, v0, v1, col, o = .0012, both = false) => { const a = pt(u0, v0, o), b = pt(u1, v0, o), c = pt(u1, v1, o), d = pt(u0, v1, o); P.push(...a, ...c, ...b, ...a, ...d, ...c); C.push(...Array(6).fill(col)); if (both) { P.push(...a, ...b, ...c, ...a, ...c, ...d); C.push(...Array(6).fill('#d8a868')); } };
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) quad(-W + i * W, i * W, -.012 + j * (H + .012) / 4, -.012 + (j + 1) * (H + .012) / 4, j % 2 ? '#fff3d2' : '#fffaf0', 0, true);
    quad(-W + .005, W - .005, .008, .024, '#e03a20', .004);
    const cross = (u, v, r) => { for (const q of [1, -1]) { const a = pt(u - r - .003, v - q * r, .0026), b = pt(u - r + .003, v - q * r, .0026), c = pt(u + r + .003, v + q * r, .0026), d = pt(u + r - .003, v + q * r, .0026); P.push(...(q > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat()); C.push(...Array(6).fill('#e02a1a')); } };
    for (let i = 0; i < 3; i++) { const v = .044 + i * .027; cross(-W + .016, v, .0075); quad(-W + .03, W - .007, v + .007, v + .0105, '#5a4660', .002); if (i < 2) quad(-W + .034, W - .016, v - .006, v + .003, '#4422d8', .003); }
    const g = tris(P); let n = 0; add(g, { color: () => C[n++] });
    add(k.turn([[0, 0], [.011, .002], [.011, .007], [0, .013]], 6), { at: [X + .001, Y - .001, .099], rot: [90, 0, 0], color: '#ffc42e' });
  }

  // ---- the eye, looking along +Z until it is told where to look
  const lids = [], R = .05, ball = (how, g, o) => { lids.push([how, corners(g)]); k.add(g, { surface: null, part: 'motion', at: EYE, ...o }); }, cap = (r, deg) => new T.SphereGeometry(r, 10, 2, 0, Math.PI * 2, 0, deg * D).rotateX(90 * D); TAGS.lids = lids;
  ball('still', new T.SphereGeometry(R, 10, 7), { color: (x, y, z, nx, ny, nz) => mix('#fffbea', '#ff9a9a', wave(.1, -.7, nz)) });
  ball('still', cap(R + .0014, 43), { color: '#b8480a' });
  ball('still', cap(R + .0026, 36), { color: (x, y, z, nx, ny) => mix('#ff9a10', '#ffee50', .5 - ny * .9) });
  ball('still', cap(R + .004, 22), { color: '#140a24' });
  ball('still', new T.CircleGeometry(.0105, 6), { at: [EYE[0] - .012, EYE[1] + .017, EYE[2] + R + .0014], rot: [-18, -12, 0], color: '#ffffff' });
  // a heavy lid that sags to one side; it comes down to meet the lower one
  ball('lid', new T.SphereGeometry(R + .0095, 11, 4, 0, Math.PI * 2, 0, 82 * D), { rot: [-17, 0, 13], color: (x, y, z, nx, ny, nz) => mix('#b01c60', '#ff7aa6', ny * .8 + nz * .3) });
  ball('still', new T.SphereGeometry(R + .006, 10, 2, 0, Math.PI * 2, 128 * D, 52 * D), { rot: [6, 0, 0], color: (x, y, z, nx, ny) => mix('#8a1450', '#f0588a', .9 + ny) });

  // ---- the ink: what coats the point, the bead that runs, the splash
  const INK = { surface: null, glow: .22, part: 'motion' }, ink = (how, g, o) => { inks.push([how, corners(g)]); k.add(g, { ...INK, ...o }); };
  const wet = (x, y, z, nx, ny, nz) => mix(mix('#2a12b8', '#5a2cf0', wave(.8, .96, y)), '#b9a2ff', Math.max(0, ny) * .35 + Math.max(0, -nx) * Math.max(0, nz) * .5);
  for (const s of [1, -1]) for (const front of [true, false]) {
    const us = [0, .1, .42, .72, 1], low = front ? (s > 0 ? [.79, .775, .83, .8, .765] : [.79, .775, .81, .845, .81]) : [.84, .85, .83, .845, s > 0 ? .765 : .81], P = [], rows = 5;
    const c = (r, j) => { const y = low[j] + (.957 - low[j]) * r / rows, [, w, a] = nib(y), e = .004 * wave(-.4, .8, r / rows * 4); return [s * (w * us[j] + e * us[j]), y, front ? lift(us[j], y, a) + e + (us[j] < .05 ? .004 : 0) : -.012 * (1 - us[j]) - e]; };
    for (let i = 0; i < rows; i++) for (let j = 0; j < 4; j++) { const a = c(i, j), b = c(i, j + 1), d = c(i + 1, j), e = c(i + 1, j + 1); P.push(...(s > 0 === front ? [a, b, e, a, e, d] : [a, e, b, a, d, e]).flat()); }
    ink('still', tris(P), { color: wet });
  }
  ink('still', k.ball(.0155, 6, 4), { at: TIP, scale: [1, 1.1, 1], color: wet });
  const bead = (r, a = 7) => k.bend(k.ball(r, a, 5), v => { if (v.y > 0) { const q = 1 - .75 * v.y / r; v.x *= q; v.z *= q; v.y *= 2.1; } });
  for (const [x, y, r] of [[-.088, .752, .013], [.09, .735, .0105]]) ink('still', bead(r, 5), { at: [x, y, lift(Math.abs(x) / nib(y)[1], y, nib(y)[2]) + .002], color: wet });
  ink('bead', bead(.019, 7), { at: [TIP[0], TIP[1], 0], color: wet });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7 * 360 + 14) * D, b = a + 180 / 7 * D, dir = (q, r, y) => [Math.cos(q) * r, y, Math.sin(q) * r * .85], h = [.09, .062, .078, .068, .088, .06, .074][i], w = .34;
    ink('crown', loft([[.03, .9], [.056, .935], [.08, .955 + h * .3], [.1, .945 + h]].map(([r, y], j) => [dir(a - w * [1.3, 1.25, .6, .16][j], r, y), dir(a, r + .008, y), dir(a + w * [1.3, 1.25, .6, .16][j], r, y), dir(a, r - .006, y)])), { color: wet });
    ink('crown', k.ball(.0145 - (i % 3) * .0015, 5, 3), { at: dir(a, .104, .955 + h), color: wet });
    if (i % 2) ink('crown', k.gem(.012), { at: dir(b, .15, .99 + h * .5), color: wet });
  }
  return { animate: live(T) };
}

function live(T) {
  const m = new T.Matrix4(), q = new T.Quaternion(), look = new T.Vector3(), eye = new T.Vector3(...EYE), one = new T.Vector3(), O = new T.Vector3(), UP = new T.Vector3(0, 1, 0), back = new T.Matrix4().makeTranslation(-EYE[0], -EYE[1], -EYE[2]);
  const tie = (mesh, tags, n, how) => {
    const g = mesh.geometry;
    if (!g.morphAttributes.position) {
      const p = g.attributes.position, to = Array.from({ length: n }, () => new Float32Array(p.count * 3)); let i = 0;
      for (const [tag, count] of tags) for (let e = i + count; i < e; i++) how(tag, p.getX(i), p.getY(i), p.getZ(i)).forEach((d, j) => d && to[j].set(d, i * 3));
      g.morphAttributes.position = to.map(a => new T.BufferAttribute(a, 3)); g.morphTargetsRelative = true;
      const at = new T.Vector3(), rest = new T.Box3(), all = new T.Box3(); i = 0; for (const [tag, count] of tags) for (let e = i + count; i < e; i++) { at.fromBufferAttribute(p, i); all.expandByPoint(at); if (tag !== 'crown') rest.expandByPoint(at); }
      g.boundingBox = rest; g.boundingSphere = all.expandByScalar(.1).getBoundingSphere(new T.Sphere());      // as it stands at rest, not as far as a target could ever pull it
    }
    mesh.updateMorphTargets();
  };
  const tags = TAGS;
  return ({ t, walk, hit, cast, power, pivot }) => {
    const [jaw, ball, ink] = pivot.children; if (!ink) return;
    if (!jaw.morphTargetInfluences?.length) {
      tie(jaw, tags.jaws, 2, (s, x, y) => { const a = x - s * HINGE[0], b = y - HINGE[1]; return [[a, b, 0], [s * b, -s * a, 0]]; });      // each half opens outwards about its hinge
      tie(ball, tags.lids, 2, (how, x, y, z) => { const b = y - EYE[1], c = z - EYE[2]; return how === 'lid' ? [[0, b, c], [0, -c, b]] : [null, null]; });      // the lid turns down over the front
      tie(ink, tags.inks, 4, (how, x, y, z) => (how === 'crown' ? [null, null, null, [-x, .9 - y, -z]] : how === 'bead' ? [[0, 1, 0], [0, 0, 1], [TIP[0] - x, TIP[1] - y, -z], null] : [null, null, null, null]));
    }
    // one bead of ink: it swells at the point, runs down the slit in fits and starts, and is eaten
    const u = ((t + 1.6) % LOOP + LOOP) % LOOP, run = clamp((u - 1.1) / 2.7), go = clamp(run + .035 * Math.sin(run * Math.PI * 6)), y = TIP[1] - .02 * wave(.6, 1.1, u) - (TIP[1] - .35) * go * go * (1.6 - .6 * go);
    const size = u < 1.1 ? wave(0, 1, u) : u < 3.86 ? 1 : 0, gape = wave(3.0, 3.62, u) * (u < 3.8 ? 1 : wave(3.9, 3.8, u)), chew = u > 4.05 && u < 6 ? Math.abs(Math.sin((u - 4.05) * Math.PI / .65)) * wave(6, 5.2, u) : 0;
    const snap = wave(.6, .92, hit), open = 3 + gape * 17 + chew * 8 + walk * 2 * Math.abs(Math.sin(t * 9)) + snap * 27 + cast * (6 + 9 * Math.abs(Math.sin(t * 11)));
    jaw.morphTargetInfluences[0] = Math.cos(open * D) - 1; jaw.morphTargetInfluences[1] = Math.sin(open * D);
    const I = ink.morphTargetInfluences, splash = Math.max(wave(.12, .75, hit), cast * .55 * Math.abs(Math.sin(t * 5.5)));
    I[0] = (y - TIP[1]) * size; I[1] = track(y) * size; I[2] = 1 - size; I[3] = 1 - splash * (1 + .06 * Math.sin(t * 40));
    // the chain hangs, and is always a little late
    const metal = pivot.parent?.children[0]?.children[0];
    if (metal) { if (!metal.morphTargetInfluences?.length) tie(metal, [['any', metal.geometry.attributes.position.count]], 2, (how, x, y) => { const d = Math.max(0, -.214 - y); return d ? [[d, d * d, 0], [0, d * d, d]] : [null, null]; }); metal.morphTargetInfluences[0] = Math.sin(t * 1.9) * .22 + hit * .7; metal.morphTargetInfluences[1] = Math.sin(t * 2.3 + 1) * .2 + walk * .35 * Math.sin(t * 9) - cast * .3; }
    // the eye: on the bead while there is one, shut while it chews, then a glance at you, and back to the point
    const bliss = wave(3.8, 3.95, u) * wave(5.7, 5.5, u), glance = wave(5.7, 5.85, u) * wave(6.7, 6.5, u), wide = Math.max(snap, gape * .6);
    look.set(0, (u < 3.86 ? y : TIP[1]), .05).sub(eye).normalize(); look.z += .8; look.x *= .8; look.lerp(one.set(.25 + .1 * Math.sin(t * .7), -.05, 1), glance * (1 - power)).normalize();
    q.setFromRotationMatrix(m.lookAt(look, O, UP));
    const blink = wave(.09, .02, Math.abs(u - 2.1)), s = 1 + .16 * wide, shut = (67 * Math.max(bliss * (1 - power), blink) - 20 * wide) * D; ball.morphTargetInfluences[0] = Math.cos(shut) - 1; ball.morphTargetInfluences[1] = Math.sin(shut);
    ball.matrixAutoUpdate = false; ball.matrix.compose(one.set(EYE[0] + .003 * Math.sin(t * 2.3), EYE[1] + .004 * Math.sin(t * 1.7) + chew * .008, EYE[2]), q, look.set(s, s, s)).multiply(back); ball.matrixWorldNeedsUpdate = true;
  };
}

export default {
  id: 'sg_eaten_pen', name: "The Pen It Ate", base: 'sword', slot: 'main_hand', cls: 'bouncer',
  note: 'Sign here. Here. And here. Mind your fingers.',
  hold: { turn: 14, tilt: 16 }, sky: 'ruby',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, INK = '#140c1f', INKY = '#5a2cf0';
    const half = s => group(s > 0 ? '' : 'translate(100 0) scale(-1 1)',      // one jaw: three boards, brass at the corners, three teeth
      path('M52 113 66 115 88 104 97 86 98 60 88 65 80 57 68 63 62 61 61 94Z', '#e8943a', 3.2) + face('M60 99 52 111 66 113.500 87 103 91 95Z', '#a8561a') + line('M61 98 92 91 M62 80.500 97 77', INK, 2.4) + line('M68 68 79 63 86 70 M66 86 90 82 M66 105 82 101', '#ffd48c', 2) +
      path('M85 62.500 99 56 99 74 90 75 89 69 84 70Z', 'gold', 2.2) + path('M95 84 90 98 78 108 74 101 83 95 86 86Z', 'gold', 2.2) +
      repeat(3, i => { const y = (s > 0 ? 62 : 68) + i * 12.5; return path('M67 ' + y + ' 46 ' + (y + 4.5) + ' 67 ' + (y + 11) + 'Z', '#fff6dc', 2.3); }));
    return group('translate(18 22.500) scale(.58) rotate(40 50 50)',
      // the pommel, the grip and the tongue round it
      path('M44.500 101H55.500V134H44.500Z', '#04604e', 2.4) + path('M43 132H57Q62 139 56 146H44Q38 139 43 132Z', '#12b482', 2.6) + path('M41.500 128.500H58.500V134H41.500Z', 'gold', 2) +
      line('M43 126 57 119', INK, 9.500) + line('M43 126 57 119', '#ff6a98', 5.600) +
      // the eye stalk
      line('M40 70Q24 64 13 41', INK, 9.500) + line('M40 70Q24 64 13 41', '#f0588a', 5.400) +
      // the barrel
      path('M37 100 36 74Q36 62 39 50H61Q64 62 64 74L63 100Z', '#12b482', 2.8) + face('M38 66Q48 62 58 51.500H61L62.500 60Q52 72 37.500 78Z', '#9af5c0') + face('M37.500 84Q54 78 63 66V74Q54 86 38 92Z', '#04705a') + line('M38 60Q46 58 51 52', '#ffd23a', 2) +
      path('M37 43H63L64.500 51H35.500Z', 'gold', 2.5) +
      // the nib: steel edge, gold heart of it, the slit, the ink
      path('M39 44Q37 33 24 22L14 13 24 5Q32 -16 50 -47Q68 -16 76 5L86 13 76 22Q63 33 61 44Z', 'steel', 3.2) + face('M50 -44Q68 -16 75 6L83 13 75 21Q62 32 60 42H56Q58 28 69 13Q64 -6 50 -30Z', '#ffffffa0') +
      path('M42.500 43Q42 30 30 13Q36 -8 50 -32Q64 -8 70 13Q58 30 57.500 43Z', '#ffb41e', 2.2, '#7a2c08') + face('M43.500 42Q43 29 32 13Q38 -7 49 -28V42Z', '#ffd95a') + line('M46 41Q46 28 37 20Q31 13 37 11.500Q41.500 12 39.500 16 M54 41Q54 28 63 20Q69 13 63 11.500Q58.500 12 60.500 16', '#fff6b8', 2.2) +
      path('M50 18Q41 10 42 4.500Q46 0 50 5Q54 0 58 4.500Q59 10 50 18Z', '#1c0a52', 2.2, '#8a3c08') + line('M50 5V-24', '#1c0a52', 3.6) +
      path('M50 -49Q60 -31 67.500 -15Q66 -5 62.500 -12Q59 -18 57 -10Q54 -1 50.500 -9Q48 -18 44.500 -13Q41 2 37.500 -8Q37 -16 32.500 -15Q40 -31 50 -49Z', INKY, 2.8) + face('M48 -40Q41 -28 37.500 -18Q41 -20 44 -21Q46 -32 49 -40Z', '#b9a2ff') +
      path('M29 -3Q35 6 29 9Q23 6 29 -3Z', INKY, 2) +
      // the mouth
      path('M38 84H62V104Q50 118 38 104Z', '#8a0f3c', 2.4) + half(-1) + half(1) +
      path('M43 104Q50 99 57 104Q63 116 59 126Q51 129 46 122Q48 113 43 104Z', '#ff6a98', 2.6) + line('M51 107Q55 115 53.500 122', '#c21f5a', 2)) +
      // the eye itself, upright, gazing up at the point
      group('translate(31.500 34)', oval(0, 0, 10.5, 10.5, '#fffbea', 2.4) + oval(3, -2.800, 6.2, 6.2, '#ffb81e', 1.2) + oval(4.200, -3.900, 3.6, 3.6, INK, 0) + oval(2.600, -5.800, 1.5, 1.5, '#ffffff', 0) + path('M-10.500 0Q-11 -10.500 0 -10.800Q3 -10.800 5 -9.500Q-3 -7 -10.500 0Z', '#ff6a98', 1.8)) +
      star(82, 68, .8) + star(18, 20, .55);
  },
  build,
};
