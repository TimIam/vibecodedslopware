// Store Credit: a coin press on a mace haft. It takes a trolley token (the coin in the slot on top drops), refuses it (the rubber
// stamp plunges) and prints the receipt. The head is built facing +Z round its own middle, then set on the haft looking up a little.
// Three things move, each the only motion shapes on their surface: 'gold' the loose coins, 'rubber' the stamp, 'paper' the receipt.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HEAD = [0, 0.475, 0.0], TIP = -18, R = 0.176, ROOT = [0.058, 0.158, 0.015], WAY = 75 * Math.PI / 180;      // the coin roll's middle, how far it looks up, a coin, where the receipt leaves the spool
const HAND = [[.34, -.9], [.53, -.62], [.56, .28], [.51, .39], [.38, .39], [.33, .28], [.32, -.04], [.23, -.04], [.23, .54], [.19, .65], [.07, .65], [.03, .54], [.03, -.02], [-.05, -.02], [-.05, .6], [-.09, .71], [-.21, .71], [-.25, .6], [-.25, -.04],
  [-.34, -.04], [-.34, .44], [-.38, .55], [-.5, .55], [-.54, .44], [-.55, -.26], [-.74, -.02], [-.88, .04], [-1.01, -.08], [-.97, -.26], [-.7, -.66], [-.42, -.9]];

function build(k) {
  const T = k.THREE, mix = k.mix, D = Math.PI / 180, TAU = Math.PI * 2;
  const M = new T.Matrix4().compose(new T.Vector3(...HEAD), new T.Quaternion().setFromEuler(new T.Euler(TIP * D, 0, 0)), new T.Vector3(1, 1, 1)), back = M.clone().invert(), v = new T.Vector3();
  const put = (g, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color, surface = 'gold', part }) => {      // place in the head's own space; colour is asked there too
    g = g.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(r => r * D))), new T.Vector3(...scale))).applyMatrix4(M);
    k.add(g, { surface, part, color: typeof color === 'function' ? (x, y, z, nx, ny, nz) => { v.set(x, y, z).applyMatrix4(back); return color(v.x, v.y, v.z, nx, ny, nz); } : color });
  };
  const brass = (lo, hi) => (x, y, z) => mix('#f39a28', '#fff6a8', (y - lo) / (hi - lo));
  const round = (n, f) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = f(i, a); return [Math.sin(a) * r, Math.cos(a) * r]; });

  // ---- the coins: reeded edges, no two sitting quite true
  const coin = (r, d, n) => { const g = k.turn([[r - .03, -d / 2], [r, -d / 2 + .008], [r, d / 2 - .008], [r - .03, d / 2]], n), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.floor(i / 4) % 2) p.setXYZ(i, p.getX(i) * .962, p.getY(i), p.getZ(i) * .962); const f = g.toNonIndexed(); f.deleteAttribute('normal'); f.computeVertexNormals(); return f.rotateX(Math.PI / 2); };
  const gilt = (r, cx, cy, warm) => (x, y, z) => { const e = Math.hypot(x - cx, y - cy) / r; return e < .9 ? (warm ? '#6b3d0c' : '#2f4d10') : mix(mix(warm ? '#d98a1e' : '#86a81e', warm ? '#ffd23e' : '#dcec4e', wave(-r, r * .8, y)), '#fffcc8', wave(.965, .995, e) * .5); };
  [[-.122, .047, R - .005, 0, 0, 1], [-.073, .045, R + .008, .007, 0, 0], [-.025, .045, R - .014, -.01, 0, 1, 1], [.023, .045, R + .006, .004, 0, 0]].forEach(([z, d, r, x, y, warm, loose], i) =>
    put(coin(r, d, 32), { at: [x, y, z], rot: [0, 0, i * 5], color: gilt(r, x, y, warm), part: loose ? 'motion' : 'body' }));
  put(new T.CylinderGeometry(.147, .147, .19, 14, 1, true), { at: [0, 0, -.05], rot: [90, 0, 0], color: '#5a4310' });
  for (const [z, ry] of [[-.143, 180], [.05, 0]]) put(new T.CircleGeometry(.15, 16), { at: [0, 0, z], rot: [0, ry, 0], color: (x, y) => mix('#eaa024', '#fff27c', wave(-.15, .1, y)) });

  // the trolley on a token, raised
  const trolley = (s, at, rot, part, color) => { const g = (w, h, x, y, tilt = 0) => { const b = new T.BoxGeometry(w * s, h * s, .012); b.rotateZ(tilt * D); b.translate(x * s, y * s, 0); return b; };
    const o = { at, rot, part, color };
    { const p = new T.BoxGeometry(1.1 * s, .55 * s, .012), a = p.attributes.position; for (let i = 0; i < a.count; i++) { const lo = a.getY(i) < 0; a.setXY(i, a.getX(i) * (lo ? .8 : 1.1) + .11 * s, a.getY(i) + .11 * s); } put(p, o); }
    put(g(.13, .95, -.6, .28, 16), o); put(g(.34, .14, -.86, .68), o); put(g(.92, .13, .08, -.44), o);
    for (const x of [-.26, .44]) put(k.rod(.15 * s, .012, s > .08 ? 8 : 5).rotateX(Math.PI / 2), { ...o, at: at.map((q, i) => q + (i === 1 ? -.68 * s : i === 0 && !rot[1] ? x * s : i === 2 && rot[1] ? -Math.sign(rot[1]) * x * s : 0)) }); };
  trolley(.105, [-.006, .012, -.149], [0, 180, 0], 'body', '#0c5a4a');

  // ---- the press: mint enamel jaws front and back, a saddle under and a strap over
  const mint = (x, y, z, nx, ny) => mix(mix('#056454', '#25cfa4', wave(-.24, .1, y)), '#c6fff0', Math.max(0, ny) * .55);
  const E = { surface: 'paint_worn', color: mint };
  const jaw = (hole, z, d) => put(k.plate(round(24, (i, a) => .211 + (i % 3 ? -.005 : .013)), d, .01, { holes: [round(18, () => hole).reverse()] }), { ...E, at: [0, 0, z] });
  jaw(.166, .086, .052); jaw(.138, -.17, .04);
  put(k.turn([[.187, 0], [.174, .013], [.158, 0]], 20), { at: [0, 0, .112], rot: [90, 0, 0], color: brass(-.2, .2) });      // brass lips
  put(k.turn([[.159, 0], [.146, .013], [.13, 0]], 18), { at: [0, 0, -.19], rot: [-90, 0, 0], color: brass(-.2, .2) });
  put(k.box(.13, .075, .27, .012), { ...E, at: [0, -.205, -.04] });
  put(k.box(.075, .034, .28, .01), { ...E, at: [0, .202, -.04] });
  for (const a of [-118, -62, 62, 118]) for (const z of Math.abs(a) > 90 ? [.086] : [.086, -.17]) 
    put(k.turn([[.028, 0], [.023, .018], [0, .046]], 6), { at: [Math.sin(a * D) * .205, Math.cos(a * D) * .205, z], rot: [0, 0, -a], color: (x, y) => mix('#c2701f', '#fff0a8', (Math.hypot(x, y) - .205) * 26) });
  for (const s of [1, -1]) put(k.rod(.012, .24, 6), { at: [s * .152, -.152, -.04], rot: [90, 0, 0], color: '#e8a83a' });

  // ---- the slot on top and the token in it
  put(k.plate([[-.105, 0], [.105, 0], [.092, .03], [.06, .042], [-.06, .042], [-.092, .03]], .062, .009), { at: [0, .214, -.04], rot: [0, 90, 0], color: brass(.2, .26) });
  put(k.plate([[-.1, -.03], [.1, -.03], [.115, .01], [.088, .034], [.062, .026], [.044, .066], [0, .092], [-.044, .066], [-.062, .026], [-.088, .034], [-.115, .01]], .034, .009), { at: [0, .212, .092], color: brass(.12, .27) });      // the register's crest
  put(k.gem(.026), { surface: 'paint_worn', at: [0, .24, .112], scale: [1, 1, .6], color: (x, y) => mix('#8e0a26', '#ff5a5a', (y - .215) * 20) });
  const TK = [0, .302, -.04], tr = .078;
  put(coin(tr, .026, 22), { at: TK, rot: [0, 90, 0], part: 'motion', color: (x, y, z) => { const e = Math.hypot(y - TK[1], z - TK[2]) / tr; return mix(mix('#b98a1c', '#ffd552', wave(-1, 1, (y - TK[1]) / tr)), '#fff8c0', wave(.9, .99, e) * .8); } });
  for (const s of [1, -1]) put(new T.CircleGeometry(tr * .97, 12), { at: [s * .01, TK[1], TK[2]], rot: [0, s * 90, 0], part: 'motion', color: (x, y) => mix('#eaa024', '#fff27c', (y - .24) * 9) });
  for (const s of [1, -1]) trolley(.052, [s * .014, TK[1] + .012, TK[2]], [0, s * 90, 0], 'motion', '#0c5a4a');

  // ---- the stamp
  const ru = { surface: 'rubber', part: 'motion' }, Z = .098;
  put(k.turn([[.05, -.1], [.05, 0], [.15, .0], [.163, .01], [.163, .042], [.152, .054], [0, .056]], 22), { ...ru, at: [0, 0, Z], rot: [90, 0, 0], color: (x, y, z) => { const r = Math.hypot(x, y); return z < Z - .004 ? '#e2a23a' : r > .16 ? '#8c0c24' : mix('#c5102c', '#ff4a42', wave(-.16, .14, y) * .7 + (1 - r / .16) * .3); } });
  const cream = (x, y) => mix('#ffc9a6', '#fffbea', wave(-.13, .06, y));
  put(k.turn([[.149, 0], [.146, .011], [.131, .011], [.128, 0]], 22), { ...ru, at: [0, 0, Z + .053], rot: [90, 0, 0], color: cream });
  put(k.plate(HAND.map(([x, y]) => [(x + .2) * .121, (y + .08) * .121]), .026, .005), { ...ru, at: [0, 0, Z + .06], color: cream });

  // ---- the haft: neck, the paper spool, turned lacquer, a counter bell
  k.add(k.turn([[.03, .205], [.052, .212], [.056, .226], [.044, .238], [.05, .262], [.068, .285]], 10), { surface: 'gold', color: (x, y) => mix('#a5541a', '#ffe388', wave(.2, .245, y)) });
  k.add(k.turn([[.02, .118], [.06, .118], [.063, .122], [.063, .194], [.06, .198], [.02, .204]], 14), { surface: 'paper', color: (x, y, z) => { const r = Math.hypot(x, z); return r < .03 ? '#8a6a52' : mix('#cdbfae', '#fffdf4', wave(.11, .2, y)); } });
  k.add(k.turn([[.024, .092], [.046, .098], [.05, .108], [.042, .119], [.02, .12]], 10), { surface: 'gold', color: (x, y) => mix('#a5541a', '#ffe388', (y - .09) * 32) });
  const lac = (x, y, z) => mix(mix('#4f0a1c', '#c81f38', (Math.hypot(x, z) - .018) * 90), '#ff7a66', wave(.028, .034, Math.hypot(x, z)) * .5);
  k.add(k.turn([[.02, -.115], [.031, -.106], [.031, -.098], [.0235, -.09], [.0255, -.045], [.0265, 0], [.0255, .045], [.0235, .084], [.03, .09], [.024, .097]], 8), { surface: 'paint_worn', color: lac });
  k.add(k.turn([[0, -.25], [.012, -.247], [.013, -.232], [.034, -.226], [.053, -.208], [.06, -.18], [.069, -.177], [.069, -.164], [.03, -.156], [.026, -.13], [.036, -.12], [.024, -.108]], 10), { surface: 'gold', color: (x, y, z) => y < -.23 ? '#ff2f45' : y < -.179 ? mix('#fff6bc', '#e89a34', wave(-.225, -.18, y)) : y < -.16 ? '#0f7a62' : '#f3b444' });

  // ---- the receipt
  const path = new T.CatmullRomCurve3([[0, .158, .066], [-.07, .16, .068], [-.15, .175, .03], [-.23, .15, -.005], [-.275, .07, -.02], [-.262, -.02, -.02], [-.285, -.1, -.02], [-.26, -.172, -.02], [-.205, -.165, -.02], [-.2, -.12, -.02], [-.228, -.118, -.02]].map(p => new T.Vector3(...p).applyAxisAngle(new T.Vector3(0, 1, 0), WAY)));      // forward, so it clears a leg from a hand or a hip
  const N = 34, half = .038, up = new T.Vector3(0, 1, 0), flat = new T.Vector3(.0, .1, -1).normalize().applyAxisAngle(new T.Vector3(0, 1, 0), WAY), frames = [];
  for (let i = 0; i <= N; i++) { const u = i / N, c = path.getPointAt(u), t = path.getTangentAt(u), w = up.clone().lerp(flat, wave(.1, .5, u) * .97); w.addScaledVector(t, -w.dot(t)).normalize(); frames.push([c, w, t.clone().cross(w)]); }
  const at = (u, s, o) => { const f = Math.min(N - .001, u * N), i = Math.floor(f), q = f - i, [a, b] = [frames[i], frames[i + 1]]; return a[0].clone().lerp(b[0], q).addScaledVector(a[1].clone().lerp(b[1], q), s).addScaledVector(a[2].clone().lerp(b[2], q), o); };
  const quads = list => { const p = []; for (const [a, b, c, d] of list) for (const q of [a, c, b, a, d, c]) p.push(q.x, q.y, q.z); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  const strip = (u0, u1, s0, s1, o, n = 1) => { const l = []; for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; l.push([at(a, s0, o), at(a, s1, o), at(b, s1, o), at(b, s0, o)], [at(b, s0, -o), at(b, s1, -o), at(a, s1, -o), at(a, s0, -o)]); } return quads(l); };
  const pp = { surface: 'paper', part: 'motion' };
  k.add(strip(0, 1, -half, half, .0015, N), { ...pp, color: (x, y, z, nx, ny) => mix(mix('#d8c6b4', '#fffdf2', wave(-.2, .1, y)), '#ffffff', Math.max(0, ny) * .5) });
  for (let i = 0; i < 11; i++) k.add(strip((6.2 + i * 2) / N, (6.85 + i * 2) / N, -.028, i % 4 === 3 ? .028 : [.004, .016, -.006][i % 3], .0042), { ...pp, color: i % 4 === 3 ? '#c5102c' : '#4a4a66' });

  const lift = new T.Vector3(0, 1, 0).applyEuler(new T.Euler(TIP * D, 0, 0)), out = new T.Vector3(0, 0, 1).applyEuler(new T.Euler(TIP * D, 0, 0)), home = new T.Vector3(...HEAD), root = new T.Vector3(...ROOT).sub(home), q = new T.Vector3();
  return { pivot: HEAD, animate({ t, walk, hit, cast, pivot }) {
    const find = n => pivot.children.find(m => m.material.name.endsWith(n)), coins = find('gold'), stamp = find('rubber'), slip = find('paper');
    if (!coins || !stamp || !slip) return;
    const beat = t % 6, tick = Math.floor(Math.min(4, Math.max(0, (beat - 1.4) / .22))) / 4 * wave(5.6, 5.3, beat), pay = wave(.6, .8, beat) * wave(1.5, 1.2, beat), power = Math.max(hit, cast * (.5 + .5 * Math.sin(t * 7)));
    const drop = Math.max(wave(0, .55, power), pay * .55), rattle = Math.sin(t * 46) * Math.sin(Math.min(1, power + pay * .3) * Math.PI);
    coins.position.copy(home).negate().addScaledVector(lift, -.038 * drop + .003 * walk * Math.sin(t * 9)); coins.position.x += rattle * .012;
    stamp.position.copy(home).negate().addScaledVector(out, .085 * wave(.35, 1, power) - .012 * wave(0, .3, power) * wave(.6, .3, power) - .008 * pay);
    const long = .1 * tick + .45 * wave(.2, 1, power);
    slip.scale.set(1 + long * .2, 1 + long * .5, 1 + long);
    slip.rotation.set((Math.sin(t * 1.3) * 3 - power * 14 - walk * 5 * Math.abs(Math.sin(t * 9))) * D, (Math.sin(t * 1.7) * 7 + Math.sin(t * 3.9) * 2.5 + walk * 6 * Math.sin(t * 9) + power * Math.sin(t * 24) * 6) * D, 0);
    slip.position.copy(root).sub(q.copy(root).add(home).multiply(slip.scale).applyEuler(slip.rotation));
  } };
}

export default {
  id: 'sg_store_credit', name: "Store Credit", base: 'mace', slot: 'main_hand', cls: 'bouncer',
  note: 'Cannot be exchanged for cash. Can be exchanged for blows.',
  hold: { turn: 0, tilt: 9 }, sky: 'orchid',      // tilted off the mender's face in the wind-up
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, MINT = '#1fc79c', DEEP = '#0b7762';
    const cog = (x, y, R, c, w) => path('M' + Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, q = i % 2 ? R * .93 : R * 1.05; return (x + Math.sin(a) * q).toFixed(1) + ' ' + (y - Math.cos(a) * q).toFixed(1); }).join(' ') + 'Z', c, w);
    const hand = (x, y, k) => 'M' + HAND.map(p => (x + (p[0] + .2) * k).toFixed(1) + ' ' + (y - (p[1] + .08) * k).toFixed(1)).join(' ') + 'Z';
    return group('translate(12.5 14.5) scale(.755) rotate(24 50 50)',
      // bell, lacquer, the spool
      path('M44 107H56V112H44Z', '#ff3a4c', 2.4) + path('M36 98H64Q62 109 50 109Q38 109 36 98Z', 'gold', 2.6) + path('M33 94H67V99H33Z', DEEP, 2.4) + path('M45 70H55V94H45Z', '#d2223c', 2.6) + line('M47.6 73V92', '#ff8f7c', 2) + path('M43 87H57V92H43Z', 'gold', 2) +
      path('M42 66Q24 62 21 74Q19 82 23 90Q26 99 17 101L9 99Q5 93 10 91Q13 95 14 91Q10 81 11 71Q14 53 42 56Z', '#fffaf0', 2.8) + line('M31 59 30.5 64 M24 61 26 65 M13 70 20 71 M12 77 18 77.5 M14 84 20 83.5', '#4a4a66', 2.2) + line('M17 64.5 22.5 68 M15 90 22 89', '#e0243c', 2.6) +
      path('M39 54H61V68H39Z', '#fffdf6', 2.8) + face('M55 55.5H60V66.5H55Z', '#d9cbbd') + path('M40 68H60V73H40Z', 'gold', 2.2) +
      // the press from behind forward: back jaw, coins, strap
      cog(73, 24, 27, DEEP, 3) + repeat(4, i => oval(69 - i * 5.5, 25 + i * 1.4, 24.5, 25.5, ['#e09a22', '#9cbc2a', '#ffc93c', '#c4dc3e'][i], 2.4)) + repeat(4, i => line('M' + (81 - i * 5.5) + ' ' + (5.5 + i * 1.4) + ' Q' + (93.5 - i * 5.5) + ' 14 ' + (91.5 - i * 5.5) + ' ' + (30 + i * 1.4), '#fffbc4', 1.8)) +
      oval(63, -8, 12, 13, '#ffd650', 2.8) + line('M55 -14.5H58L60 -6', DEEP, 2.2) + path('M59 -12H71L69 -5.5H60.5Z', DEEP, 1, DEEP) + oval(62.5, -2.3, 1.6, 1.6, DEEP, 0) + oval(67.5, -2.3, 1.6, 1.6, DEEP, 0) + path('M36 6 34 -3 41 -1 46 -9 51 -2 74 -1 72 6Z', 'gold', 2.6) +
      // front jaw and the stamp
      cog(44, 33, 31, MINT, 3.2) + face('M17 27 21 14 33 5 45 3 40 9Q24 13 20 30Z', '#b4ffe6') +
      repeat(5, i => group('rotate(' + [-112, -68, 68, 112, 180][i] + ' 44 33)', i < 4 ? path('M40.5 2.5 44 -7 47.5 2.5Z', 'gold', 2.2) : '')) +
      oval(44, 33, 26.5, 26.5, 'gold', 2.4) + oval(44, 33, 23, 23, '#fff3dc', 1.8) + oval(44, 33, 19.6, 19.6, '#ee2438', 0) + face('M25.5 28Q29 14 44 13.4Q57 14 62 26Q53 17 43 17.5Q31 18 25.5 28Z', '#ff7a66') +
      path(hand(44.5, 33.5, 18.6), '#fffaf0', 1.2, '#7d0a20')) + star(18, 20, .8) + star(86, 76, .7);
  },
  build,
};
