// The Hollow Gourd of the Unordered: a goblet drum that is still, underneath, a marrow nobody ordered. Its neck is the grip, its
// belly has a face, and it would like somebody to sign for it. Everything hangs on the one pivot, so the whole vegetable can squash
// on a beat; pivot.children come in the order they are added: SKIN, HEAD (the drum hide), FACE, GREENS, SEEDS, SLIP.
const D = Math.PI / 180, RIBS = 9, HOME = [0, .06, 0];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const noise = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
// the belly from the neck to the drum: [x, y, z, radius, how far the ring has tipped over towards the drum]
const BELLY = [[0, .092, 0, .03, 0], [-.003, .12, .001, .045, 0], [-.012, .148, .004, .088, 0], [-.026, .184, .009, .134, .03], [-.039, .23, .012, .159, .1], [-.045, .28, .013, .166, .22], [-.038, .33, .017, .16, .42], [-.021, .376, .021, .143, .68], [-.003, .412, .027, .127, 1]];
const TIP = [24, 0, -21], TOP = .124;                                        // which way the drum looks (degrees), and its radius
const EYE = .545;                                              // how far up the belly the eyes and the mouth are

function shape(T) {
  const tip = new T.Quaternion().setFromEuler(new T.Euler(TIP[0] * D, 0, TIP[2] * D)), flat = new T.Quaternion(), q = new T.Quaternion(), rows = BELLY.length - 1;
  const at = (v, i) => { const f = clamp(v) * rows, a = Math.min(rows - 1, Math.floor(f)), t = f - a, p = n => BELLY[clamp(n, 0, rows)][i], [w, x, y, z] = [p(a - 1), p(a), p(a + 1), p(a + 2)]; return x + .5 * t * (y - w + t * (2 * w - 5 * x + 4 * y - z + t * (3 * (x - y) + z - w))); };
  // a point on the skin: v up the belly, a round it (0 is the front, + is the hero's left), off the skin by so much
  const raw = (v, a, off = 0) => {
    const calm = 1 - .85 * wave(1.15, .75, Math.abs(a)) * wave(.12, .25, v), rib = Math.cos(a * RIBS) * .055 * calm * wave(0, .25, v) * (1 - .6 * wave(.8, 1, v));
    const lop = 1 + .12 * Math.sin(a - 1.9) * wave(.1, .4, v) * wave(1, .7, v), r = at(v, 3) * (1 + rib) * lop + off;
    return new T.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r).applyQuaternion(q.slerpQuaternions(flat, tip, at(v, 4))).add(new T.Vector3(at(v, 0), at(v, 1), at(v, 2)));
  };
  const normal = (v, a) => { const e = .02, x = raw(v, a + e).sub(raw(v, a - e)), y = raw(Math.min(1, v + e), a).sub(raw(Math.max(0, v - e), a)); return y.cross(x).negate().normalize(); };
  const skin = (v, a, off = 0) => raw(v, a).addScaledVector(normal(v, a), off);
  const lid = new T.Vector3(...BELLY.at(-1).slice(0, 3)), drum = (x, y, z) => new T.Vector3(x, y, z).applyQuaternion(tip).add(lid);      // the drum's own space: +Y out of it
  return { raw, normal, skin, drum, girth: v => at(v, 3), lid, axis: new T.Vector3(0, 1, 0).applyQuaternion(tip) };
}

function build(k) {
  const T = k.THREE, mix = k.mix, { raw, normal, skin, drum, girth, lid, axis } = shape(T);
  const SKIN = { surface: 'wax', part: 'motion' }, HEAD = { surface: 'hide', part: 'motion' }, FACE = { glow: .85, part: 'motion' }, GREENS = { surface: 'leaf', glow: .22, part: 'motion' }, SEEDS = { surface: 'bone', part: 'motion' }, SLIP = { surface: 'paper', part: 'motion' };
  // triangles with a colour at every corner: corners are [position, colour, normal?]
  const soft = tris => { const seen = new Map(), key = v => v.toArray().map(x => x.toFixed(5)).join(); for (const t of tris) { const n = t[1][0].clone().sub(t[0][0]).cross(t[2][0].clone().sub(t[0][0])); for (const c of t) { const q = key(c[0]); if (!seen.has(q)) seen.set(q, new T.Vector3()); seen.get(q).add(n); } } for (const n of seen.values()) n.normalize(); for (const t of tris) for (const c of t) c[2] = seen.get(key(c[0])); return tris; };
  const paint = (tris, o) => { const p = [], c = [], n = []; for (const t of tris) for (const [v, col, nor] of t) { p.push(v.x, v.y, v.z); c.push(col); if (nor) n.push(nor.x, nor.y, nor.z); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (n.length) g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); let i = 0; k.add(g, { ...o, color: () => c[i++] }); };
  const place = (g, p, n, up = new T.Vector3(0, 1, 0)) => { const z = n.clone().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); return g.applyMatrix4(new T.Matrix4().makeBasis(x, y, z).setPosition(p)); };      // +Z of the shape along n

  // ---- the skin: nine ribs, green in the grooves, cream and hot orange along the crests; quiet and green where the face is
  const cols = []; for (let i = 0; i < RIBS; i++) for (const d of [-.5, -.19, .19]) cols.push((i + d) / RIBS * Math.PI * 2);
  const ROWS = 11, near = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const hue = (v, a, kind, rib, row) => {
    const face = wave(1.02, .74, near(a)) * wave(.1, .22, v) * wave(.93, .8, v), low = wave(.32, .0, v), high = wave(.72, 1, v);
    const green = mix(mix('#0c5a3a', '#1f9a45', noise(rib, row) * .8 + .1), '#063d38', low * .5 + high * .4), crest = rib % 3 === 1 ? mix('#ff7a1c', '#ffb12e', wave(.75, .35, v)) : mix(mix('#fff0b8', '#ffd878', noise(row, rib) * .7), '#ff8a26', low * .8 + high * .55);
    return (kind ? green : crest).lerp(new T.Color(mix('#127a45', '#37b04c', wave(.15, .75, v))), face * (kind ? .8 : .93));
  };
  const tris = [];
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < cols.length; j++) {
    const rib = Math.floor(j / 3), kind = j % 3 !== 1, a = cols[j], b = j + 1 < cols.length ? cols[j + 1] : cols[0] + Math.PI * 2, corner = (r, w) => [raw(r / ROWS, w), hue(r / ROWS, w, kind, rib, r + (kind ? j : 0)), normal(r / ROWS, w)];
    const [p, q, r, s] = [corner(i, a), corner(i, b), corner(i + 1, b), corner(i + 1, a)]; tris.push([p, q, r], [p, r, s]);
  }
  paint(tris, SKIN);
  // the neck: the grip, then a crook, then the stalk it was cut from
  const neck = [[0, .112, 0], [0, .06, 0], [0, -.03, 0], [0, -.1, .002], [-.018, -.155, .008], [-.062, -.17, .016], [-.092, -.135, .022]];
  { const g = k.tube(neck, u => u < .55 ? .0255 + .012 * wave(.12, 0, u) : .0255 + .009 * wave(.55, .85, u), 12, 9).toNonIndexed(); let i = 0;
    k.add(g, { ...SKIN, color: (x, y) => { const j = Math.floor(i++ / 6) % 9; return j % 3 === 1 ? mix('#ffcf6a', '#ff7a1c', wave(-.08, -.16, y)) : j % 3 ? mix('#0f6a40', '#2fa84a', wave(-.16, .1, y)) : mix('#fff0b8', '#e8c869', wave(.0, -.15, y)); } }); }
  k.add(k.tube([[-.088, -.142, .021], [-.1, -.115, .024], [-.104, -.085, .026], [-.118, -.055, .03]], u => .032 - .013 * wave(0, .4, u) + .013 * wave(.55, 1, u), 6, 5), { ...SKIN, color: (x, y) => mix('#6d7a2a', '#c9b45a', wave(-.13, -.06, y)) });
  k.add(k.rod(.027, .006, 6), { ...SKIN, at: [-.119, -.054, .03], rot: [0, 0, 24], color: '#f4e3a2' });
  // warts
  for (const [v, a, s] of [[.3, 1.35, .021], [.5, 1.62, .026], [.68, 1.3, .017], [.42, 2.15, .018], [.62, 2.5, .024], [.3, 2.8, .022], [.5, -2.9, .019], [.7, -2.55, .017], [.34, -2.3, .024], [.55, -1.95, .021], [.4, -1.45, .025], [.66, -1.3, .016], [.23, -.98, .014], [.24, .95, .015]])
    k.add(place(k.ball(1, 6, 3).scale(s, s * .92, s * .72), skin(v, a, -.002), normal(v, a)), { ...SKIN, color: (x, y, z) => { const d = new T.Vector3(x, y, z).distanceTo(skin(v, a, s * .7)); return mix('#ffe08a', noise(v, a) > .5 ? '#f0641a' : '#2f9a3c', d / s / 1.1); } });
  // the hoop, the pegs and the vine it is laced with
  k.add(k.ring(TOP + .008, .0125, 24, 4).rotateX(90 * D), { ...SKIN, at: drum(0, -.016, 0).toArray(), rot: TIP, color: (x, y, z, nx, ny) => mix('#5a7a1e', '#b8d84a', .45 + ny * .5) });
  const PEG = .83, LACE = 9;
  for (let i = 0; i < LACE; i++) {
    const a = (i + .5) / LACE * Math.PI * 2, v = PEG + .02 * (i % 2), n = normal(v, a), p = skin(v, a, 0);
    k.add(place(k.turn([[.0105, -.012], [.0165, .018], [.0135, .031], [0, .034]], 5).rotateX(90 * D), p, n.clone().add(new T.Vector3(0, -.45, 0))), { ...SKIN, color: (x, y, z) => mix('#8a3f16', '#ffc06a', new T.Vector3(x, y, z).sub(p).dot(n) * 32) });
    for (const s of [-.5, .5]) { const b = a + s / LACE * Math.PI * 2; k.add(k.tube([skin(v, a, .012), skin((v + 1) / 2, (a + b) / 2, .011), drum(Math.sin(b) * (TOP + .013), -.004, Math.cos(b) * (TOP + .013))].map(q => q.toArray()), .0062, 2, 3), { ...SKIN, color: (x, y, z, nx, ny) => mix('#6f9a28', '#e2f07a', .5 + ny * .4) }); }
  }
  // where it was dropped, and what somebody kind did about it
  for (const [turn, l, up] of [[36, .098, .0055], [-46, .09, .0085]]) { const c = Math.cos(turn * D), e = Math.sin(turn * D), out = [], q = (u, w, mid)  => { const x = u * l * c - w * e, y = u * l * e + w * c; return [skin(.5 + y / .28, .93 + x / .16, up), mid ? '#ffffff' : mix('#ffb48c', '#ffe3bd', .5 + u * .8), normal(.5 + y / .28, .93 + x / .16)]; };
    const us = [-.5, -.42, -.17, .17, .42, .5], ws = [.009, .0165, .0165, .0165, .0165, .009]; for (let i = 0; i < 5; i++) { const m = i === 2; out.push([q(us[i], -ws[i], m), q(us[i + 1], -ws[i + 1], m), q(us[i + 1], ws[i + 1], m)], [q(us[i], -ws[i], m), q(us[i + 1], ws[i + 1], m), q(us[i], ws[i], m)]); } paint(out, SKIN); }

  // ---- the hide: a lid that laps over the hoop and is cut in points between the pegs
  const N = 27, hide = [], ring = (r, y) => Array.from({ length: N }, (_, j) => { const a = j / N * Math.PI * 2, dip = r > TOP + .01 ? .024 * (.5 + .5 * Math.cos(a * LACE)) : 0; return drum(Math.sin(a) * r, y - dip * (y < -.01 ? 1 : 0), Math.cos(a) * r); });
  const RINGS = [[.035, .017], [.075, .014], [.104, .0085], [TOP + .001, .004], [TOP + .0185, -.004], [TOP + .0235, -.018], [TOP + .022, -.034]].map(([r, y]) => ring(r, y)), crown = drum(0, .018, 0);
  const tan = i => i < 0 ? '#ffb765' : [mix('#ffbf72', '#ff9f4a', .4), '#fff0c8', '#fff3d2', '#ffe2a6', '#f5bd74', '#d98a48', '#a4522a'][i];
  for (let j = 0; j < N; j++) { const l = (j + 1) % N, dab = (col, i, saw) => i === 1 ? (saw ? mix('#f2661c', '#ffa02e', noise(j, 3)) : col) : i === 0 ? mix('#fff2cc', '#ffd98e', .5) : col;
    hide.push([[crown, '#ff9a30'], [RINGS[0][j], '#e8541a'], [RINGS[0][l], '#e8541a']]); for (let i = 0; i < RINGS.length - 1; i++) hide.push([[RINGS[i][j], dab(tan(i), i, 1)], [RINGS[i + 1][j], dab(tan(i + 1), i, 1)], [RINGS[i + 1][l], dab(tan(i + 1), i, 1)]], [[RINGS[i][j], dab(tan(i), i)], [RINGS[i + 1][l], dab(tan(i + 1), i)], [RINGS[i][l], dab(tan(i), i)]]); }
  paint(soft(hide), HEAD);

  // ---- the face, cut right through, with the light on inside. Each corner also knows where it goes when it sings.
  const shut = [], open = [], on = (x, y) => { const v = EYE + y / .265; return [v, x / Math.max(.1, girth(v))]; }, F = (x, y, off) => skin(...on(x, y), off), FN = (x, y) => normal(...on(x, y));
  const cut = (pts, o = {}) => {      // pts: triangles of [x, y, colour, off, eyes shut [x, y], singing [x, y]]
    const out = []; for (const t of pts) { const c3 = t.map(([x, y, col, off, s0, m0]) => { const s = s0 || [x, y], m = m0 || [x, y], p = F(x, y, off); shut.push(...F(s[0], s[1], off).sub(p).toArray()); open.push(...F(m[0], m[1], off).sub(p).toArray()); return [p, col, FN(x, y)]; }); out.push(c3); } paint(out, FACE); };
  const blob = (cx, cy, rings, n, go) => {      // rings from the outside in: [scale, colour, off]
    const out = [], c = (r, j) => { const [s, col, off] = rings[r], a = j / n * Math.PI * 2, [p, q, w] = go(Math.cos(a), Math.sin(a), s); return [cx + p[0], cy + p[1], typeof col === 'function' ? col(Math.sin(a)) : col, off, q && [cx + q[0], cy + q[1]], w && [cx + w[0], cy + w[1]]]; };
    for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < n; j++) out.push([c(r, j), c(r, j + 1), c(r + 1, j + 1)], [c(r, j), c(r + 1, j + 1), c(r + 1, j)]);
    const l = rings.length - 1; for (let j = 0; j < n; j++) out.push([c(l, j), c(l, j + 1), [cx, cy, rings[l][1], rings[l][2], [cx, cy + (go.mid?.[0] || 0)], [cx, cy + (go.mid?.[1] || 0)]]]); cut(out); };
  const flesh = s => mix('#a9c04e', '#fff6c4', .55 - s * .55);
  for (const s of [1, -1]) {
    const cx = s * .0525, w = .0345, h = s > 0 ? .045 : .042, slope = s * -.22;      // the outer corners droop
    const arch = (x, y, k0) => [x * w * 1.02 * (.8 + .2 * k0), .012 - x * x * .026 + y * .0105 * k0 + .004];
    const go = (x, y, k0) => [[x * w * k0, y * h * k0 * (y > 0 ? .9 : .88) + x * w * k0 * slope * (y > 0 ? 1.9 : .15)], arch(x, y, k0)]; go.mid = [.016, 0];
    blob(cx, .008, [[1.24, '#063a2c', .002], [1.14, flesh, .009], [.96, flesh, .007], [.88, '#ff7a10', .002], [.45, '#fff07a', .002]], 14, go);
    const pup = (x, y, k0) => [[x * .021 * k0, y * .026 * k0], [x * .02 * k0, .016 + y * .0015]]; pup.mid = [.016, 0];
    blob(cx - s * .004, .012, [[1, '#0b3b2a', .0055], [.7, '#062218', .008]], 10, pup);
    const dot = (x, y, k0) => [[x * .0085 * k0, y * .0095 * k0], [0, 0]]; blob(cx - s * .004 + .008, .023, [[1, '#fffef0', .0105]], 6, dot);
    // brows: up in the middle
    const brow = []; const bw = (u, e) => { const x = cx + s * (.034 - u * .062), y = .056 + u * .026 - (1 - u) * (1 - u) * .004 + e * .006 * (1 - .4 * Math.abs(u - .5)); return [x, y, e > 0 ? '#dfe88a' : '#fff6c4', .007, [x, y - .004], [x, y + .006]]; };
    for (let i = 0; i < 3; i++) { const u = i / 3, v = (i + 1) / 3, q = [bw(u, 1), bw(u, -1), bw(v, -1), bw(v, 1)], f = s > 0; brow.push(f ? [q[0], q[2], q[1]] : [q[0], q[1], q[2]], f ? [q[0], q[3], q[2]] : [q[0], q[2], q[3]]); } cut(brow);
  }
  { // a small brave smile, a little higher on one side, that opens into a proper one
    const cy = -.071, bow = x => x * x * .027 + x * .006, go = (x, y, k0) => { const e = (1 - x * x) ** .5; return [[x * (.043 + (k0 - .9) * .011), bow(x) + y * (.007 + (k0 - .9) * .0085) * (.55 + .45 * e)], null, [x * .036 * (1 - (1 - k0) * .3), -.006 + y * .026 * k0]]; }; go.mid = [0, -.006];
    blob(0, cy, [[2, '#063a2c', .002], [1.65, flesh, .009], [1.05, flesh, .006], [.9, '#ff9416', .002], [.4, '#ffe45a', .002]], 14, go);
  }

  // ---- greens: the quiff, a small leaf, a flower and three tendrils
  const root = drum(-.075, -.012, -.108), leaf = (len, wide, bend, m, shade) => {      // a lobed leaf, folded along its rib, that grows up and curls to +Z
    const rows = [[0, .14], [.1, .6], [.22, .86], [.34, .8], [.46, 1], [.6, .9], [.75, .66], [.9, .3], [1, 0]], out = [], c = (i, x) => { const [u, w] = rows[i], fold = Math.abs(x) * .26 * wide * w, th = bend * u * u, px = x * wide * w, drop = Math.abs(x) * -.13 * len * w;
      const y = (len * Math.sin(th + .0001) / (bend * 1.0 * u + .0001) * 1) * (u ? 1 : 0) + drop * Math.cos(th), z = len * u * (1 - Math.cos(th)) * .75 + fold; const vein = Math.abs(x) < .12 ? 1 : 0;
      return [new T.Vector3(px, y, z).applyMatrix4(m), vein ? mix('#d6ef6a', '#f3ff9e', u) : mix(shade[0], shade[1], wave(0, 1, u) * .6 + (Math.abs(x) > .8 ? .4 : 0))]; };
    const xs = [-1, -.55, -.1, .1, .55, 1]; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 5; j++) { const [a, b, d, e] = [c(i, xs[j]), c(i, xs[j + 1]), c(i + 1, xs[j + 1]), c(i + 1, xs[j])]; out.push([a, b, d], [a, d, e]); }
    soft(out); const back = out.map(t => [t[0], t[2], t[1]].map(([p, col, n]) => [p, new T.Color(col).lerp(new T.Color('#4cc86a'), .35), n.clone().negate()])); paint([...out, ...back], GREENS); };
  const M = (p, r) => new T.Matrix4().makeRotationFromEuler(new T.Euler(r[0] * D, r[1] * D, r[2] * D, 'YXZ')).setPosition(p);
  leaf(.25, .115, 1.7, M(root, [-12, 22, 12]), ['#1d8f3c', '#7be03f']);
  leaf(.13, .055, 1.1, M(drum(.02, -.014, -.135), [-34, 12, -34]), ['#2a9a3c', '#a6ea4e']);
  const curl = (p, dir, r, turns, len, w = .0065) => { const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, a = u * turns * Math.PI * 2, q = r * (1 - u * .45) * wave(0, .3, u); pts.push([p.x + dir[0] * len * u + Math.cos(a) * q * .8, p.y + dir[1] * len * u + Math.sin(a) * q, p.z + dir[2] * len * u + Math.cos(a) * q * .6]); } k.add(k.tube(pts, u => w * (1.15 - .75 * u), 15, 3), { ...GREENS, color: (x, y, z, nx, ny) => mix('#4c9a22', '#d8f45a', .5 + ny * .45) }); };
  curl(drum(-.138, -.02, -.02), [-.75, .5, .2], .026, 2, .1); curl(drum(.09, -.012, -.105), [.35, .85, -.4], .02, 1.75, .1);
  { const p = drum(-.118, .006, .068), n = new T.Vector3(-.42, .42, .8).normalize(), out = [], m = new T.Matrix4(), z = n, x = new T.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); m.makeBasis(x, y, z).setPosition(p);
    const c = (a, r, h, col) => [new T.Vector3(Math.sin(a) * r * 1.2, Math.cos(a) * r * 1.2, h * 1.2).applyMatrix4(m), col];
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + .2, w = Math.PI / 5, base = c(a, .012, .0, '#ff7a10'), l = c(a - w * .92, .04, .012, '#ffc21a'), r = c(a + w * .92, .04, .012, '#ffc21a'), mid = c(a, .045, .02, '#ffb010'), t = c(a, .078, .006, '#fff06a');
      for (const q of [[base, mid, l], [base, r, mid], [l, mid, t], [mid, r, t]]) out.push(q); }
    paint([...soft(out), ...out.map(q => [q[0], q[2], q[1]].map(([p, col, n]) => [p, col, n.clone().negate()]))], GREENS); k.add(k.ball(.0135, 6, 4), { ...GREENS, at: p.clone().addScaledVector(n, .016).toArray(), color: '#ff6a12' }); }

  // ---- the jingle: its own seeds, dried and strung round its neck, with a gold bead between
  { const y = .116, r = .05, n = 10; k.add(k.ring(r, .007, 14, 3).rotateX(90 * D), { ...SEEDS, at: [0, y, 0], color: '#e08a2a' });
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.add(k.bend(k.ball(1, 6, 3), q => { const f = 1 - .35 * wave(0, 1, -q.y); q.x *= .0195 * f; q.z *= .008; q.y *= .029; }).rotateX((90 + 24) * D).translate(0, -.008, r + .022).rotateY(a), { ...SEEDS, at: [0, y, 0], color: (x, yy, z) => mix('#f0a94a', '#fff6d6', wave(r, r + .036, Math.hypot(x, z))) }); } }

  // ---- the delivery slip, on its string. One box is still empty.
  const HOOK = skin(.2, -1.25, .012), X = HOOK.x - .012, Y = HOOK.y - .052, Z = HOOK.z + .02, W = .044, H = .118;
  k.add(k.tube([[HOOK.x + .016, HOOK.y + .008, HOOK.z - .004], [HOOK.x - .008, HOOK.y - .012, HOOK.z + .014], [X, Y - .008, Z]], .0036, 4, 4), { ...SLIP, color: '#ff5a3c' });
  { const g = (x, y) => new T.Vector3(X + x, Y - y, Z + Math.sin(y * 46 + x * 14) * .006 + x * x * 2.2), out = [], put = (x0, x1, y0, y1, col, off = 0, nx = 1, ny = 1) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const c = (a, b) => { const u = x0 + (x1 - x0) * a / nx, v = y0 + (y1 - y0) * b / ny, q = g(u, v); q.z += off; return [q, typeof col === 'function' ? col(u, v) : col]; }, [p, q, r, s] = [c(i, j), c(i, j + 1), c(i + 1, j + 1), c(i + 1, j)]; out.push(off < 0 ? [p, r, q] : [p, q, r], off < 0 ? [p, s, r] : [p, r, s]); } };
    const sheet = (x, y) => mix(mix('#fffaf0', '#ffe2a8', wave(.03, .12, y)), '#d9a765', wave(.034, .046, Math.abs(x)) * .8);
    put(-W, W, 0, H, sheet, .0012, 3, 6); put(-W, W, 0, H, (x, y) => mix('#f6cf8e', '#d99a5a', y * 6), -.0012, 3, 6);
    put(-W + .004, W - .004, .016, .03, '#1f8f4a', .0035, 2, 1);
    for (const [y, l] of [[.04, .066], [.05, .052], [.06, .06]]) put(-W + .01, -W + .01 + l, y, y + .0045, '#7a5a6a', .003, 2, 1);
    const box = [-.033, .033, .074, .106], e = .0042; put(box[0], box[1], box[2], box[2] + e, '#e0301e', .003, 2, 1); put(box[0], box[1], box[3] - e, box[3], '#e0301e', .003, 2, 1); put(box[0], box[0] + e, box[2], box[3], '#e0301e', .003, 1, 2); put(box[1] - e, box[1], box[2], box[3], '#e0301e', .003, 1, 2);
    paint(out, SLIP); }

  // ---- how it moves
  const a = new T.Matrix4(), b = new T.Matrix4(), e = new T.Euler(), hv = new T.Vector3(...HOME);
  const about = (mesh, p, rx, ry, rz, s = 1) => { mesh.matrixAutoUpdate = false; a.makeTranslation(p.x - hv.x, p.y - hv.y, p.z - hv.z).multiply(b.makeRotationFromEuler(e.set(rx * D, ry * D, rz * D))).multiply(b.makeScale(s, s, s)).multiply(b.makeTranslation(-p.x, -p.y, -p.z)); mesh.matrix.copy(a); mesh.matrixWorldNeedsUpdate = true; };
  const ready = (head, face) => {
    if (!head.geometry.morphAttributes.position) {
      const p = head.geometry.attributes.position, dent = [], v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(lid); const h = v.dot(axis), r = Math.sqrt(Math.max(0, v.lengthSq() - h * h)), d = h > .003 ? -.062 * (1 - (r / TOP) ** 2) : 0; dent.push(axis.x * d, axis.y * d, axis.z * d); }
      head.geometry.morphAttributes.position = [new T.Float32BufferAttribute(dent, 3)]; head.geometry.morphTargetsRelative = true;
      face.geometry.morphAttributes.position = [new T.Float32BufferAttribute(shut, 3), new T.Float32BufferAttribute(open, 3)]; face.geometry.morphTargetsRelative = true;
    }
    head.updateMorphTargets(); face.updateMorphTargets();
  };
  const neckAt = new T.Vector3(0, .116, 0);
  return { pivot: HOME, animate({ t, walk, hit, cast, pivot }) {
    const [, head, face, greens, seeds, slip] = pivot.children; if (!head.morphTargetInfluences) ready(head, face);
    const drumming = cast * Math.abs(Math.sin(t * 10)) ** 1.5, beat = Math.max(hit ** 1.5, drumming), stir = Math.max(hit, cast), breath = Math.sin(t * 2.1);
    const sq = beat * .17 - (stir - beat) * .07 + breath * .012; pivot.scale.set(1 + sq * .62, 1 - sq, 1 + sq * .62); pivot.rotation.set((hit * 14 + cast * 5) * D, 0, (hit * 15 + cast * 8) * D);      // out of his face while he turns
    head.morphTargetInfluences[0] = beat;
    const blink = wave(.12, .0, Math.abs(t % 4.3 - 2)); face.morphTargetInfluences[0] = Math.max(blink, wave(.1, .5, stir)); face.morphTargetInfluences[1] = Math.max(wave(.1, .6, hit), cast * (.35 + .65 * Math.abs(Math.sin(t * 10))));
    about(greens, lid, Math.sin(t * 1.7) * 3 + beat * 13, 0, Math.sin(t * 1.3 + 1) * 3.5 + Math.sin(t * 9) * walk * 4 + Math.sin(t * 20) * stir * 4);
    about(seeds, neckAt, Math.sin(t * 2.3) * 5 + Math.sin(t * 31) * stir * 13, Math.sin(t * .8) * 14 + Math.sin(t * 24) * stir * 22, Math.cos(t * 2.3) * 5 + Math.cos(t * 27) * stir * 13);
    about(slip, HOOK, Math.sin(t * 1.9) * 7 - walk * 10 + Math.sin(t * 15) * stir * 16, Math.sin(t * 1.1) * 12 + Math.sin(t * 11) * stir * 14, Math.sin(t * 1.5) * 5 - 4 - beat * 16);
  } };
}

export default {
  id: 'sg_hollow_gourd', name: 'Hollow Gourd of the Unordered', base: 'drum', slot: 'instrument', cls: 'greeter',
  note: 'Some sort of marrow. Sign here, please. Anybody.',
  hold: { turn: 0, tilt: 0 }, sky: 'orchid',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, INK = '#140c1f', f1 = v => v.toFixed(1);
    const belly = 'M29 30Q13 42 14 57Q16 71 32 78Q42 82 43 92H58Q59 82 69 76Q86 64 79 38L75 30Z', neck = 'M52 74V83Q52 93.500 62.500 93.500Q73 93.500 73 85', string = 'M27 62Q19 59 17.500 64';
    const eye = (x, y, s) => group('translate(' + x + ' ' + y + ')', path('M0 ' + (s < 0 ? '-12Q-9 -8 -9.500 1Q-9 11 0 11Q9 11 9 0Q8.500 -13 0 -12Z' : '-12Q9 -8 9.500 1Q9 11 0 11Q-9 11 -9 0Q-8.500 -13 0 -12Z'), '#fff2b8', 2.4) + oval(0, 0, 6.6, 8.6, '#ff9a1c', 0) + oval(0, 1, 5.6, 7, '#ffe04a', 0) + oval(-s * .8, .6, 4.5, 6, '#0b2a20', 0) + oval(-s * .8 + 1.6, -2, 1.7, 2.1, '#ffffff', 0));
    return group('rotate(4 50 50)',
      // neck and stalk, then the slip on its string
      line(neck, INK, 14) + line(neck, '#ffe7a4', 9) + line('M50 76V84Q50 96 62 96Q68 96 71 93.500', '#1a8a48', 3.200) + line('M54.500 78V83Q54.500 90 62 90', '#ff8a26', 2) + path('M66.500 88Q69.500 82 66 74.500L80 72Q77 80 79.500 88Z', '#a5b83e', 2.6) + line('M70.500 77Q73 82 71.500 86', '#e4ee8a', 2) + group('rotate(-10 73 73)', oval(73, 73, 7.4, 2.8, '#f4e3a2', 2.2)) +
      line(string, INK, 4) + line(string, '#ff5a3c', 2.2) + group('translate(5.500 -4.500) rotate(7 14 84) scale(.92 .88)', path('M3 76H24V104H3Z', '#fff3d6', 2.6) + face('M4.500 78H22.500V82.500H4.500Z', '#1f9a4e') + line('M6.500 86.500H20', '#8a6a78', 2) + path('M6.500 91H20.500V100.500H6.500Z', '#fffdf6', 2.2, '#e8301e')) +
      group('translate(12 5.500) scale(.8)',
      // leaves
      path('M40 26Q26 24 20 16Q17 9 21 3Q25 6 28 4Q32 -3 41 -4Q43 2 48 3Q55 7 53 15Q51 23 46 27Z', '#3fc04a', 2.8) + face('M42 25Q40 10 37 -2Q46 4 51 9Q52 18 46 25Z', '#1c8a45') + line('M43 25Q40 12 33 4 M41 16 50 10 M40 14 27 12', '#dcfa7a', 2) +
      path('M62 24Q58 14 66 6Q70 9 74 7Q79 12 76 18Q72 25 64 26Z', '#7ed83e', 2.6) + line('M65 23 71 11', '#e9ff9a', 1.8) + line('M77 24Q88 24 87 15Q84 9 80 14Q81 18 84 16', INK, 4.6) + line('M77 24Q88 24 87 15Q84 9 80 14Q81 18 84 16', '#b6ea4a', 2.4) +
      // the belly
      path(belly, '#128046', 3.4) + face('M27 33Q19 44 20 58Q22 70 33 76Q26 62 34 33Z', '#ff8a22') + face('M20 41Q16 50 17 60Q18 64 20 66Q17 52 23 37Z', '#fff0b8') + face('M71 33Q81 52 68 77Q82 68 80 50Q79 40 75 33Z', '#fff0b8') + face('M34 78Q43 82 44 91H57Q58 82 68 75Q58 80 50 80.500Q42 80 34 78Z', '#075238') + face('M40 38Q52 44 64 39L62 50H44Z', '#2faa52') +
      oval(80.500, 57, 3.6, 3.8, '#ff9a3a', 2) + oval(76.500, 69, 2.9, 3, '#ff9a3a', 1.8) + oval(16, 52, 3, 3.2, '#ffd36a', 1.8) +
      // its face
      eye(39.500, 57, -1) + eye(59.500, 57, 1) + line('M29 47Q33 42.500 39 41 M70 47Q66 42.500 60 41', INK, 4.6) + line('M29 47Q33 42.500 39 41 M70 47Q66 42.500 60 41', '#fff2b8', 2.5) +
      path('M41 70Q49.500 74.500 59 69Q58 78.500 50 78.500Q43 78 41 70Z', '#ffc02a', 2.4) + line('M42.500 71.500Q50 75.500 58 70.500', '#fff6c4', 1.8) +
      // the drum
      path('M22 25Q21 32 25 33L28 39 34 35.500 39 42 46 37.500 52 43.500 58 38 65 42.500 69 36 76 38 78 32Q82 30 81 25Z', '#d98a42', 2.6) + group('rotate(1 51 25)', oval(51.500, 24.500, 30.500, 12, '#fff0c6', 2.8) + oval(51.500, 24.300, 24, 9, '#ff7a1e', 0) + path('M' + repeat(32, i => { const a = i / 32 * Math.PI * 2, q = i % 2 ? 1 : .72; return (i ? 'L' : '') + f1(51.5 + Math.cos(a) * 23 * q) + ' ' + f1(24.3 + Math.sin(a) * 8.6 * q); }) + 'Z', '#fff6da', 0) + oval(51.500, 24.300, 7.5, 3.1, '#f0541a', 0)) + line('M25 20Q34 14.500 48 14', '#ffffff', 1.8) +
      // the flower
      group('translate(24 29)', repeat(5, i => group('rotate(' + (i * 72 - 12) + ')', path('M0 0Q-8 -6 -5 -10Q-2 -12 0 -16.500Q2 -12 5 -10Q8 -6 0 0Z', '#ffd22e', 2.2) + line('M0 -4V-10', '#ff8a1a', 2.2))) + oval(0, 0, 3.6, 3.6, '#ff6a14', 1.6)) +
      // the seeds
      repeat(5, i => group('translate(' + (35.5 + i * 7.5) + ' ' + (88 + (i % 4 ? 1.6 : 0)) + ') rotate(' + (40 - i * 20) + ')', path('M0 -5Q-5.500 3 0 8.500Q5.500 3 0 -5Z', '#fff3cc', 2.2))))) +
      star(90, 42, .7) + star(38, 91, .6);
  },
  build,
};
