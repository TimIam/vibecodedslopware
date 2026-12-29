// A Grudge, Frozen: a glacier on a lolly stick, arms folded round the one thing it will not let go of. Somebody once planted a flag
// on its head; their boot is still in the back of it. The whole block is the pivot: it turns away in a huff and looks back sideways.
// Its surfaces move apart from each other (animate() finds them by name): the ember swells, the brows lift, the eyes slide, the icicles bristle.
const AXIS = [0, .29, 0], MID = [0, .492, 0], EMBER = [0, .438, .062], EYE = [.06, .566];
const SNOW = 'snow', SPIKE = 'crystal', COAL = 'wax', KEPT = 'cloth';
const LEAN = { way: -100, write: 52, out: 40, fore: 30 };      // degrees: which way is away from the hero, how far it tips when writing, and out and forward in a swing
const RAD = Math.PI / 180;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- the block's outline, seen from the front: a square-shouldered lolly, chopped about, with a bite out of the corner by his head
const BITES = [[.172, .642, .04], [.124, .69, .042], [.056, .735, .044]];
const chop = a => 1 + .02 * Math.sin(a * 5 + 1) + .02 * Math.sin(a * 9 + 2.6);
let bitten = false;      // whether the last reach() ended in the bite
function reach(a) {
  const c = Math.cos(a), s = Math.sin(a), n = 6.5, w = s < 0 ? .144 : .156, h = s < 0 ? .2 : .218;
  let r = chop(a) * Math.pow(Math.pow(Math.abs(c) / w, n) + Math.pow(Math.abs(s) / h, n), -1 / n);
  bitten = false;
  for (const [x, y, q] of BITES) { const dy = y - MID[1], along = x * c + dy * s, off = x * x + dy * dy - along * along; if (along > 0 && off < q * q) { const e = along - Math.sqrt(q * q - off); if (e < r) { r = e; bitten = true; } } }
  return r;
}
// how far the front (or back) stands out at a point of the face
const RINGS = [[0, .096], [.34, .098], [.64, .096], [.86, .084], [1, .046]];
function skin(x, y) {
  const dx = x, dy = y - MID[1], u = Math.min(1, Math.hypot(dx, dy) / reach(Math.atan2(dy, dx)));
  let i = 1; while (i < RINGS.length - 1 && RINGS[i][0] < u) i++;
  const a = RINGS[i - 1], b = RINGS[i]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
}

function build(k) {
  const T = k.THREE, mix = k.mix;
  const hard = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
  // rings of points joined into a hard edged skin, closed at both ends, always facing out
  const loft = rings => {
    const out = [], mid = r => [0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / r.length), M = rings.map(mid);
    const tri = (a, b, c, m) => {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const d = n.reduce((s, v, i) => s + v * ((a[i] + b[i] + c[i]) / 3 - m[i]), 0); out.push(...a, ...(d < 0 ? c : b), ...(d < 0 ? b : c));
    };
    for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], m = M[i].map((v, j) => (v + M[i + 1][j]) / 2); for (let j = 0; j < a.length; j++) { const n = (j + 1) % a.length; tri(a[j], a[n], b[n], m); tri(a[j], b[n], b[j], m); } }
    const all = mid(M); for (const [r, m] of [[rings[0], M[0]], [rings.at(-1), M.at(-1)]]) for (let j = 1; j < r.length - 1; j++) tri(r[0], r[j], r[j + 1], m === M[0] ? M[1] : M.at(-2));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  };
  const ICE = { surface: 'ice', glow: .12, part: 'motion' };
  // the ember lights the ice round it: orange, then rose, then violet, then nothing
  const warm = (c, x, y, z, far = 1) => { const d = Math.hypot(x - EMBER[0], y - EMBER[1], (z - EMBER[2]) * .8) / far; return c.lerp(new T.Color(d < .07 ? '#ff6a1c' : d < .11 ? '#f0428a' : '#8a4ae0'), .92 * (1 - wave(.045, .165, d))); };
  const deep = (x, y, z, nx, ny, nz) => {
    const dy = y - MID[1], a = Math.atan2(dy, x), u = Math.hypot(x, dy) / reach(a), bite = bitten;
    if (bite && Math.abs(nz) < .6) return mix('#7fd8f0', '#ffffff', Math.abs(z) * 9 + ny * .25);
    // dark at the heart, sea green on the way out, white where the edge is worn; the sides go dark again between the edges
    const c = u < .55 ? mix('#052468', '#0868ac', u / .55) : mix('#0868ac', '#1fc4d4', (u - .55) / .3); c.lerp(new T.Color('#a8f4f4'), wave(.88, 1, u) * wave(0, .05, Math.abs(z)) * (bite ? .2 : .85));
    c.lerp(new T.Color('#0a2f86'), .5 * (1 - wave(.28, .42, y))).lerp(new T.Color('#8cecf4'), Math.max(0, ny) * .4);
    return warm(c, x, y, z);
  };

  // ---- the block
  const A = []; for (let d = -180; d < 180; d += d >= 24 && d < 84 ? 5 : 12) A.push(d * RAD);
  {
    const p = [], at = (i, j, f) => { const [u, z] = RINGS[i], a = A[j % A.length], r = reach(a) * u, cut = bitten && i > 2 ? [.09, .086][i - 3] : 0, q = i && i < 4 ? .006 * Math.sin(j * 2.3 + i * 4.1) : 0; return [Math.cos(a) * r, MID[1] + Math.sin(a) * r, f * ((cut || z) + q)]; };
    const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let j = 0; j < A.length; j++) {
      for (const f of [1, -1]) for (let i = 0; i < 4; i++) { const a = at(i, j, f), b = at(i + 1, j, f), c = at(i + 1, j + 1, f), d = at(i, j + 1, f); if (i === 0) f > 0 ? p.push(...a, ...b, ...c) : p.push(...a, ...c, ...b); else f > 0 ? quad(a, b, c, d) : quad(a, d, c, b); }
      const e = q => { const a = A[q % A.length], r = reach(a) * (bitten ? .97 : 1.035 + .012 * Math.sin(q * 3.7)); return [Math.cos(a) * r, MID[1] + Math.sin(a) * r, .012 * Math.sin(q * 5.1)]; }, m = e(j), n = e(j + 1);
      quad(at(4, j, 1), m, n, at(4, j + 1, 1)); quad(m, at(4, j, -1), at(4, j + 1, -1), n);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, { ...ICE, color: deep });
  }

  // ---- the face, pushing out of it
  const lit = (lo, hi, a = '#1673c8', b = '#eaffff') => (x, y, z, nx, ny, nz) => warm(mix(a, b, wave(lo, hi, y) * .55 + ny * .4 + nz * .12), x, y, z, .8);
  for (const s of [1, -1]) {
    // dark sockets, white eyes
    const ez = skin(EYE[0], EYE[1]), dome = (r, h, n, o) => k.add(k.turn([[r, 0], [r * .8, h * .6], [r * .42, h * .92], [0, h]], n), { part: 'motion', rot: [90, 0, 0], ...o });
    dome(.047, .012, 10, { ...ICE, at: [s * EYE[0], EYE[1] + .002, ez], color: '#08205f' });
    dome(.0355, .023, 11, { ...ICE, at: [s * EYE[0], EYE[1], ez + .003], color: (x, y) => mix('#9ccfee', '#ffffff', (y - EYE[1] + .03) * 22) });
    // cheeks puffed and flushed
    k.add(hard(k.ball(.036, 7, 5)), { ...ICE, at: [s * .097, .514, skin(.097, .514) - .002], scale: [1, .8, .75], rot: [0, 0, s * 12], color: (x, y, z, nx, ny) => mix('#e0407e', '#ffc4d4', ny * .6 + .35) });
    // the eyes themselves: ember coloured, sliding
    dome(.0195, .008, 9, { surface: KEPT, at: [s * EYE[0], EYE[1] - .006, ez + .0215], color: (x, y) => mix('#ff3a10', '#ffb02a', (EYE[1] + .008 - y) * 40) });
    dome(.0105, .004, 7, { surface: KEPT, at: [s * EYE[0], EYE[1] - .006, ez + .0275], color: '#1a0614' });
    // lids at half mast, under a great shelf of frosted brow
    k.add(k.ball(.0375, 8, 4), { surface: SNOW, part: 'motion', at: [s * EYE[0], EYE[1] + .021, skin(EYE[0], EYE[1]) + .003], rot: [0, 0, s * 15], scale: [1.08, .5, .74], color: (x, y, z, nx, ny) => mix('#2a86cc', '#9ceaf6', ny * .6 + .4) });
    const brow = [[-.006, .574, .016, .036], [.03, .592, .021, .044], [.066, .614, .021, .042], [.092, .628, .017, .034], [s > 0 ? .11 : .126, s > 0 ? .634 : .645, .007, .014]];
    k.add(loft(brow.map(([x, y, h, d]) => { const z = skin(Math.min(x, .12), Math.min(y, .62)) - .006; return [[s * x, y - h, z], [s * x, y - h * .7, z + d], [s * x, y + h * .35, z + d * 1.08], [s * x, y + h * 1.2, z + d * .4], [s * x, y + h, z - .01]]; })), { surface: SNOW, part: 'motion', color: (x, y, z, nx, ny, nz) => mix('#6fb4e8', '#ffffff', ny * .7 + nz * .25 + .42) });
    for (const [x, y, h, rz] of s > 0 ? [[.05, .614, .036, -30], [.084, .628, .032, -58]] : [[.05, .614, .05, -38], [.086, .634, .058, -52], [.112, .638, .062, -70]]) k.add(hard(k.turn([[.015, 0], [.012, h * .5], [0, h]], 5)), { surface: SNOW, part: 'motion', at: [s * x, y, skin(Math.min(x, .11), .62) + .012], rot: [28, 0, s * rz], color: (a, b, c, nx, ny) => mix('#8cc8f0', '#ffffff', ny * .5 + .6) });
  }
  // a snub of a nose, and a mouth clamped shut over a tremendous lower lip
  k.add(loft([[.572, .008, .01], [.55, .014, .024], [.532, .022, .04], [.52, .016, .014]].map(([y, w, d]) => { const z = skin(0, y) - .006; return [[-w, y, z], [-w * .6, y, z + d], [w * .6, y, z + d], [w, y, z]]; })), { ...ICE, color: (x, y, z, nx, ny) => mix('#2a9ee0', '#f4ffff', .5 + ny * .6 + nx * .2) });
  k.add(k.tube([[-.045, .493], [-.025, .508], [0, .513], [.025, .508], [.047, .49]].map(([x, y]) => [x, y, skin(x, y) + .002]), .0068, 8, 5), { ...ICE, color: '#0a1c60' });

  // ---- the arms, folded, and folded again
  const arm = (pts, r) => k.add(hard(k.bend(k.tube(pts, r, 11, 6), v => { const q = 1 + .1 * Math.sin(v.x * 95 + v.y * 60) * Math.sin(v.z * 80 + 1); v.y = .4 + (v.y - .4) * (1 + (q - 1) * .5); v.z *= q; })), { ...ICE, color: (x, y, z, nx, ny, nz) => { const c = mix('#04286c', '#22a8d0', ny * .7 + nz * .22 + .3 + 2.2 * (y - .37)); return warm(c.lerp(new T.Color('#74e4f0'), wave(.35, .85, ny) * .85), x, y, z, ny > .1 ? .8 : .45); } });
  const thick = u => .026 + .02 * Math.sin(Math.min(1, u * 1.15) * 2.6);
  arm([[.13, .5, .01], [.168, .44, .03], [.172, .368, .062], [.11, .342, .108], [.02, .372, .122], [-.075, .416, .116]], thick);
  arm([[-.13, .5, .01], [-.17, .44, .036], [-.174, .366, .078], [-.11, .34, .134], [-.01, .37, .156], [.078, .41, .146]], thick);
  const mitt = (s, x, y, z) => {      // a fist, three fat fingers and a thumb
    k.add(hard(k.ball(.04, 7, 5)), { ...ICE, at: [x, y, z], rot: [0, 0, s * 26], scale: [1.1, .95, .8], color: (a, b, c, nx, ny, nz) => mix('#0a5cb0', '#c4fbff', ny * .7 + nz * .1 + .28) });
    for (let i = 0; i < 3; i++) k.add(hard(k.ball(.0175, 5, 3)), { ...ICE, at: [x + s * (.03 - i * .004), y + .016 - i * .023, z + .021], rot: [0, 0, s * 20], scale: [1.5, .8, .9], color: (a, b, c, nx, ny) => mix('#1470c0', '#d8ffff', ny * .7 + .4) });
  };
  mitt(1, .1, .42, .14); mitt(-1, -.1, .425, .108);

  // ---- what they are folded round
  const HOT = { surface: COAL, glow: .7, part: 'motion' };
  k.add(hard(k.ball(.047, 7, 5)), { ...HOT, at: [0, .427, .108], rot: [10, 20, 14], scale: [1.12, .95, .8], color: (x, y, z, nx, ny, nz) => mix(mix('#b00808', '#ff6a08', nz * .6 + ny * .3 + .25), '#ffe858', wave(.036, .008, Math.hypot(x * 1.1, y - .432))) });
  const crack = (pts, w) => k.add(k.plate([...pts.map(([x, y], i) => [x - w * (1 - i / pts.length) * .5, y + w * (1 - i / pts.length)]), ...pts.slice().reverse().map(([x, y], i) => { const q = 1 - (pts.length - 1 - i) / pts.length; return [x + w * q * .5, y - w * q]; })], .01, 0), { ...HOT, at: [0, -.012, .094], color: (x, y) => mix('#ffb02a', '#ff2a3c', Math.hypot(x, y - .44) * 8) });
  crack([[.03, .45], [.062, .462], [.082, .452], [.118, .47]], .0055); crack([[-.03, .45], [-.058, .47], [-.084, .462], [-.12, .482]], .0055);

  // ---- drips, frozen sideways: it was mid turn
  const spike = (x, y, z, h, r, rz, ry = 0, sag = .12) => k.add(k.bend(hard(k.turn([[r * .6, -.03], [r, 0], [r * .62, h * .55], [0, h]], 5)), v => { const u = Math.max(0, v.y) / h; v.x += u * u * h * sag; }), { surface: SPIKE, glow: .3, part: 'motion', at: [x, y, z], rot: [0, ry, rz], color: (a, b, c) => { const u = Math.hypot(a - x, b - y, c - z) / h; return mix(mix('#1b7fd0', '#7cf0ee', u * 1.5), '#ffffff', wave(.55, 1, u)); } });
  for (const [x, y, z, h, r, rz, ry] of [[-.13, .315, .03, .11, .02, 98, 0], [-.13, .355, -.045, .15, .026, 92, -10], [-.14, .43, -.03, .1, .019, 86, 0], [-.145, .49, .035, .15, .025, 84, 8], [-.14, .56, -.03, .17, .028, 76, -8], [-.13, .615, .03, .1, .02, 68, 10], [-.06, .3, .045, .1, .02, 118, 12], [.02, .3, -.05, .085, .018, 116, -14], [-.172, .372, .07, .075, .02, 128, 0]]) spike(x, y, z, h, r, rz, ry);
  for (const [x, y, z, h, r, rz, ry] of [[.12, .35, -.03, .036, .014, -96, 0], [.125, .43, -.04, .03, .015, -84, 0], [.12, .5, .02, .034, .015, -78, 0], [.02, .64, -.04, .05, .016, -14, 0], [-.04, .64, -.05, .055, .017, 18, 0]]) spike(x, y, z, h, r, rz, ry, 0);      // lying low until it is crossed

  // ---- the summit: a cap of snow, and the flag that started it
  k.add(hard(k.bend(k.ball(.075, 11, 6), v => { const a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z) / .075; v.y *= v.y > 0 ? .5 : .3; v.y -= q * q * (.026 + .02 * Math.sin(a * 4 + .6)); v.x *= 1.2; v.z *= 1.32; })), { surface: SNOW, part: 'motion', at: [-.07, .706, 0], rot: [0, 0, 12], color: (x, y, z, nx, ny) => mix('#5cb0e8', '#ffffff', ny * .75 + .42) });
  const pole = [-.074, .7], top = [-.104, .862];
  k.add(k.tube([[pole[0], pole[1], 0], [-.086, .78, .004], [top[0], top[1], 0]], .0075, 4, 6), { surface: KEPT, part: 'motion', color: (x, y) => mix('#7a3a12', '#ffc26a', wave(.72, .86, y)) });
  k.add(k.ball(.014, 7, 5), { surface: KEPT, part: 'motion', at: [top[0], top[1] + .006, 0], color: (x, y, z, nx, ny) => mix('#d06a08', '#ffec8a', ny * .5 + .5) });
  // frozen stiff in the wind of the day
  k.add(k.bend(k.plate([[0, 0], [-.05, .004], [-.1, -.004], [-.15, .006], [-.112, -.036], [-.146, -.078], [-.1, -.078], [-.05, -.07], [.008, -.08]], .012, .003), v => { v.z += .022 * Math.sin(v.x * 48); }), { surface: KEPT, part: 'motion', at: [top[0] + .002, top[1] - .008, 0], rot: [0, 0, 10], color: (x, y, z, nx) => mix(mix('#c40a2a', '#ff5a2a', .5 + .5 * Math.sin(x * 48 + 1)), '#ffd0a0', wave(-.2, -.245, x) * .5) });

  // ---- and in the back, the owner's boot, sole outward
  const BOOT = { surface: KEPT, part: 'motion' }, bx = .012, by = .5, tilt = 16, place = (z) => ({ at: [bx, by, z], rot: [0, 0, tilt] });
  const sole = [[-.03, .078], [.03, .078], [.04, .05], [.03, .012], [.04, -.03], [.034, -.075], [.008, -.096], [-.026, -.086], [-.044, -.045], [-.034, .01], [-.042, .05]];
  const small = sole.map(([x, y]) => [x * .86, y * .9]);
  k.add(k.plate(small, .1, .008), { ...BOOT, ...place(-.13), color: (x, y, z, nx, ny) => mix(mix('#4a1a10', '#c8641e', ny * .5 + .5), '#ff9a3c', wave(-.15, -.17, z) * .4) });
  k.add(k.plate(sole, .024, .005), { ...BOOT, ...place(-.186), color: (x, y, z, nx, ny, nz) => mix('#3a1420', nz < -.5 ? '#8e4424' : '#e8a050', .75 + ny * .3) });
  for (const [x, y, w] of [[0, .056, .05], [0, .034, .046], [0, -.026, .056], [0, -.048, .056], [-.002, -.07, .04]]) { const a = tilt * RAD; k.add(k.box(w, .011, .012, .003), { ...BOOT, at: [bx + x * Math.cos(a) - y * Math.sin(a), by + x * Math.sin(a) + y * Math.cos(a), -.2], rot: [0, 0, tilt], color: '#ffc05a' }); }
  k.add(hard(k.ring(.062, .016, 9, 4)), { surface: SNOW, part: 'motion', at: [bx, by, -.096], rot: [0, 0, tilt], scale: [.95, 1.6, 1], color: (x, y, z, nx, ny) => mix('#7cc0ee', '#ffffff', ny * .5 + .6) });

  // ---- the stick: birch, stained by ten thousand summers, with the score kept on it
  const ring = (y, w, d) => [[-w, d * .45], [-w * .72, d], [w * .72, d], [w, d * .45], [w, -d * .45], [w * .72, -d], [-w * .72, -d], [-w, -d * .45]].map(([x, z]) => [x, y, z]);
  k.add(loft([[-.238, .014, .012], [-.23, .029, .019], [-.21, .038, .023], [-.17, .041, .024], [-.12, .036, .0235], [-.08, .0275, .023], [0, .0265, .023], [.08, .0275, .023], [.12, .036, .0235], [.2, .04, .024], [.32, .041, .024]].map(r => ring(...r))),
    { surface: 'timber', color: (x, y, z, nx, ny, nz) => { const edge = Math.abs(nz) < .8 ? .5 : 0, c = mix(mix('#b8662a', '#ffd890', wave(-.24, -.14, y) * .55 + .3), '#fff0c0', edge); c.lerp(new T.Color('#a85a24'), .45 * (1 - wave(.05, .11, Math.abs(y)))); return c.lerp(new T.Color('#d81e5c'), wave(.13 + .03 * Math.sin(x * 90), .25, y) * .9); } });
  const cut = (x, y, h, rz, f) => k.add(k.gem(1), { surface: 'timber', at: [f * x, y, f * .0235], rot: [0, 0, f * rz], scale: [.0042, h / 2, .0025], color: '#3c0f10' });
  for (const f of [1, -1]) for (const y of [-.185, -.143, .137, .178]) { for (let i = 0; i < 4; i++) cut(-.0195 + i * .013, y, .037, (i * 37 % 5) - 2, f); cut(0, y, .068, y === .178 && f > 0 ? 0 : 62, f); }
  // where the ice has hold of it
  k.add(loft([[.262, .046, .03], [.274, .066, .05], [.294, .09, .066], [.32, .1, .07]].map(([y, w, d], i) => ring(y, w * (1 + .05 * Math.sin(i * 5)), d))), { ...ICE, color: (x, y, z, nx, ny, nz) => mix('#eaffff', '#2a9ade', wave(.262, .31, y) * .9) });

  const find = new WeakMap(), up = new T.Vector3(0, 1, 0), lean = new T.Quaternion(), turn = new T.Quaternion(), way = new T.Vector3(), nod = new T.Quaternion(), side = new T.Vector3(1, 0, 0);
  // swell one surface about a point of the piece
  const swell = (m, c, sx, sy, sz, dx = 0, dy = 0, dz = 0) => { if (!m) return; m.scale.set(sx, sy, sz); m.position.set(c[0] * (1 - sx) - AXIS[0] + dx, c[1] * (1 - sy) - AXIS[1] + dy, c[2] * (1 - sz) - AXIS[2] + dz); };
  return { pivot: AXIS, animate({ t, hit, cast, power, pivot }) {
    if (!find.has(pivot)) { const by = n => pivot.children.find(m => m.material.name === 'srfw_' + n); find.set(pivot, { snow: by(SNOW), spike: by(SPIKE), coal: by(COAL), kept: by(KEPT) }); }
    const m = find.get(pivot), swing = wave(0, .08, hit), go = wave(.05, .4, power), calm = 1 - go;
    // eleven seconds of not speaking to you: away, slowly; then the eyes come back; then, stiffly, the rest of it
    const f = (t / 11) % 1, away = wave(.18, .5, f) * (1 - wave(.86, .97, f)), peek = wave(.56, .6, f) * (1 - wave(.84, .9, f)), huff = Math.sin(t * 1.7);
    turn.setFromAxisAngle(up, (-.62 * away) * calm + go * .06 * Math.sin(t * 60));
    // chin up, so it can look down on you (and be seen from above)
    turn.multiply(nod.setFromAxisAngle(side, -.24 * (1 - swing) * (1 - cast)));
    // clear of the hat brim when writing, off the shoulder and the face in a swing
    const a = LEAN.way * RAD, out = (cast * LEAN.write + swing * LEAN.out) * RAD, fore = swing * LEAN.fore * RAD;
    way.set(Math.cos(a) * out + fore, 0, -Math.sin(a) * out); const by = way.length(); lean.setFromAxisAngle(by ? way.divideScalar(by) : up, by);
    pivot.quaternion.copy(lean).multiply(turn); pivot.position.applyQuaternion(lean); pivot.parent?.children[0]?.quaternion.copy(lean);
    const s = 1 + .1 * go; pivot.scale.set(s, s * (1 + .008 * huff * calm), s * (1 + .02 * huff * calm));
    swell(m.kept, MID, 1, 1, 1, (.013 * peek - .006 * away * (1 - peek)) * calm, .004 * go, 0);
    swell(m.snow, MID, 1, 1, 1, 0, .019 * go - .004 * peek * calm, .003 * go);
    const e = 1 + .05 * Math.sin(t * 3.1) * calm + .3 * go; swell(m.coal, EMBER, 1 + (e - 1) * .6, e, e);
    const b = 1 + .34 * go; swell(m.spike, MID, b, 1 + .2 * go, b);
  } };
}

export default {
  id: 'sg_frozen_grudge', name: 'A Grudge, Frozen', base: 'wand', slot: 'main_hand', cls: 'auditor',
  note: 'It remembers the flag. It still has the boot.',
  hold: { turn: 0, tilt: 4, grip: 'wand' }, sky: 'ruby',
  icon: K => {
    const { path, face, line, oval, star, repeat, group, ink } = K;
    const arm = (d, c) => line(d, ink, 15.5) + line(d, c, 11), fist = (x, y, s) => group('translate(' + x + ' ' + y + ') scale(' + s + ' 1)', path('M-6 -6Q3 -10 8 -5Q12 3 6 9Q-3 11 -7 5Z', '#d4fbff', 2.2) + line('M3 -3 9 -2 M3 1.5 9.5 2.5 M2 6 7 7', '#1a5ca8', 1.8));
    return group('translate(51.5 52) scale(.69) rotate(14) translate(-41 -48.5)',
      // stick, with the score
      path('M41 72H59V92Q61 96 60 104Q58 113 50 113Q42 113 40 104Q39 96 41 92Z', '#ffcf86', 3) + face('M41.5 74H58.5V84Q50 90 41.5 83Z', '#e8306a') + face('M54 85 58.5 82V93Q60.5 98 58.5 104L55 110Z', '#c9803c') +
      line('M44.5 92V103 M48.3 92V103 M52 92V103 M55.8 92V103 M42.5 101 57.5 94', '#4a1212', 2.1) +
      // drips, frozen sideways
      path('M27 22 -5 15 25 35Z M26 37 -13 38 24 51Z M26 53 -6 62 28 66Z', 'azure', 2.6) + face('M26 24 2 17 25 29Z M25 39 -6 39 24 44Z', '#ffffffb0') +
      // the flag that started it
      line('M37 9 32.5 -13', ink, 7.5) + line('M37 9 32.5 -13', '#ffc25a', 4) + group('translate(1.5 5)', path('M31 -18Q20 -23 13 -17 6 -14 -1 -18L5 -8 1 1Q10 4 17 -1 25 -5 34 -1Z', '#ff3b22', 2.6) + face('M31 -16Q20 -21 13 -15 8 -12 3 -14L6 -9Q15 -8 19 -11 26 -14 32 -11Z', '#ff8a4a') + oval(31, -20, 3.6, 3.6, '#ffe38a', 1.8)) +
      // the block, bitten
      path('M23 66Q19 42 22 22Q24 9 38 8L57 8Q54 18 64 19Q62 28 72 29Q71 37 80 38Q81 54 77 67Q74 77 50 77Q26 77 23 66Z', '#25c0d6', 3.4) +
      face('M29 62Q26 40 29 27Q33 17 45 17L54 18Q56 26 62 28Q62 35 70 38Q73 52 70 64Q62 71 48 71Q32 70 29 62Z', '#0f8fd0') + face('M57 9.8Q54 18 64 19Q62 28 72 29Q71 37 79 38L74 43Q67 41 66 33Q57 33 57 23Q49 20 51 10Z', '#e2fdff') +
      face('M25 63Q21 42 24.5 24Q26 15 32 12Q27 25 28 42Q28 56 31 68Q27 68 25 63Z', '#b4f7f6') +
      // his temper
      oval(50, 66, 21, 13, '#c35ad8', 0) + oval(50, 67, 16, 10, '#ff5a8a', 0) +
      path('M21 17Q22 4 36 3Q49 2 53 9Q50 15 44 12Q41 19 35 14Q29 21 21 17Z', '#ffffff', 2.6) +
      // eyes, sliding round to look at you; brows
      oval(36.5, 37, 10.5, 10, '#ffffff', 2.6) + oval(62.5, 37.5, 10.5, 10, '#ffffff', 2.6) + oval(41, 40, 5, 5.6, '#ff6a00', 0) + oval(67, 40.5, 5, 5.6, '#ff6a00', 0) + oval(41.8, 40.3, 3, 4, ink, 0) + oval(67.8, 40.8, 3, 4, ink, 0) +
      path('M49.5 41 48 30 33 21 17 15 23 24 19 28 30 32 43 40Z', '#ffffff', 2.4) + path('M49.5 41 52 30 65 24 79 18 75 28 80 32 69 34 56 40Z', '#ffffff', 2.4) + face('M43 38.8 30 31 23 28 32 28.8 47.5 37Z M56 38.8 68 33 76 31 66 30.5 51.5 37Z', '#9cd6f2') +
      oval(28.5, 52, 5.6, 4.4, '#ff8fb0', 1.8) + oval(72, 52.5, 5.6, 4.4, '#ff8fb0', 1.8) + line('M38.5 55.5Q50 45 61.5 55.5', ink, 4.8) +
      // the thing itself, and the arms round it
      path('M43 62.5 53 60.5 61 64.5 63 73 50 80 38 73 38 67Z', '#ff3c08', 2.8) + face('M44 65 53 63 58.5 66 60 73 50 76 40.5 72Z', '#ff9a1c') + face('M47 66.5 54 65.5 56 73 46 73Z', '#fff08a') +
      arm('M80 58Q91 80 70 81Q54 81 34 71', '#1487c4') + arm('M20 58Q9 82 30 83Q48 83 66 72', '#2fc4dc') + line('M14 70Q14 80 30 79.5Q46 79.5 62 70.5', '#c4fbff', 2.4) +
      fist(72, 66, 1) + fist(28, 66, -1)) +
      star(84, 20, .75) + star(83, 85, .55);
  },
  build,
};
