// The First Coin Ever Taken: one worn copper coin, bent and bitten, in a royal pavilion somebody built round it afterwards. The first
// shopkeeper kneels on the till on one side and the first customer, who still has the turnip, on the other. The crown is a counter bell.
// The moving meshes share one still pivot and are told apart by their glow: COIN, KEEPER, BUYER.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const D = Math.PI / 180, COIN = .14, KEEPER = .1, BUYER = .08;
const R = .132, C = [0, .424, .042], TILL = .252, KNEE = [.147, TILL + .004, .072];                          // coin's radius and middle, top of the till, where they kneel

function build(k) {
  const T = k.THREE, mix = k.mix;
  const gold = t => mix(mix('#8c3510', '#f5a21c', wave(0, .55, t)), '#fff0a0', wave(.55, 1, t));
  const lit = (x, y, z, nx, ny, nz) => gold(.5 + ny * .32 + nz * .1 - nx * .06);
  const wine = t => mix(mix('#3d0618', '#b5123a', wave(0, .55, t)), '#ff7f8c', wave(.55, 1, t));
  const royal = t => mix(mix('#24075c', '#7a24dc', wave(0, .55, t)), '#d79bff', wave(.55, 1, t));
  const still = (g, o) => k.add(g, { surface: 'iron', color: lit, ...o }), velvet = (g, o) => k.add(g, { surface: 'cloth', ...o });
  const wood = (x, y, z, nx, ny, nz) => mix(mix('#4a1c10', '#b5622a', .5 + .5 * Math.sin(y * 90 + Math.sin(x * 40 + z * 30) * 1.5)), '#f0a85c', Math.max(0, ny) * .4 + .1);

  // ---- the haft: walnut worn by one hand, wine enamel, gold
  still(k.turn([[.019, -.115], [.0245, -.1], [.022, 0], [.0245, .1], [.02, .125]], 8), { color: (x, y, z, nx, ny, nz) => mix(wood(x, y, z, nx, 0, nz), '#e09a55', wave(.07, .0, Math.abs(y)) * .4) });
  still(k.turn([[0, -.225], [.02, -.205], [.036, -.192], [.045, -.17], [.036, -.146], [.026, -.138], [.034, -.128], [.02, -.108]], 9), { color: (x, y, z, nx, ny, nz) => y > -.196 && y < -.145 ? wine(.5 + ny * .35 + nz * .15) : lit(x, y, z, nx, ny, nz) });
  still(k.turn([[.02, .1], [.034, .11], [.026, .126], [.062, .153], [.1, .163], [.108, .173]], 8), { rot: [0, 13, 0], scale: [1.45, 1, .82], color: (x, y, z, nx, ny, nz) => y > .13 && y < .16 ? wine(.42 + nz * .22 - ny * .1) : lit(x, y, z, nx, ny, nz) });
  for (const s of [1, -1]) still(k.tube([[s * .03, .122, .03], [s * .085, .115, .035], [s * .125, .135, .035], [s * .13, .162, .035], [s * .108, .163, .035], [s * .106, .148, .035]], u => .0135 - .005 * u, 6, 4));

  // ---- the till: a drawer, its rails, and the front with its pull
  still(k.box(.35, .066, .16, 0), { at: [0, .211, 0], color: wood });
  for (const [y, w, d] of [[.182, .372, .182], [.244, .366, .176]]) still(k.box(w, .017, d, .006), { at: [0, y, 0] });
  still(k.box(.28, .045, .014, 0), { at: [0, .213, .083], color: (x, y, z, nx, ny, nz) => wine(.38 + (y - .19) * 8 + nz * .06) });
  still(k.turn([[.031, 0], [.03, .008], [.014, .012], [.02, .026], [0, .036]], 8), { at: [0, .213, .088], rot: [90, 0, 0] });
  for (const s of [1, -1]) { still(k.gem(.017), { at: [s * .095, .213, .092], scale: [1.3, .9, .6], color: (x, y, z, nx, ny) => royal(.62 + ny * .5) }); still(k.ball(.019, 6, 4), { at: [s * .168, .17, .068] }); }

  // ---- the cushion
  velvet(k.bend(k.ball(1, 12, 5), p => { const q = Math.abs(p.x * p.z) * 2; p.y *= .032 * (1 - .4 * q); p.x *= .092 * (1 + .3 * q); p.z *= .068 * (1 + .3 * q); p.y -= .012 * Math.exp(-(p.x * p.x) / .0012); }), { at: [0, TILL + .026, .03], color: (x, y, z, nx, ny, nz) => wine(.38 + ny * .34 + nz * .1) });
  for (const x of [1, -1]) still(k.gem(.015), { at: [x * .088, TILL + .024, .094] });

  pavilion(k, { gold, lit, wine, royal, still, velvet, mix });
  coin(k, mix); kneelers(k, { gold, lit, wine, mix });

  const v = new T.Vector3(), find = (pivot, g) => pivot.children.find(m => m.material.userData.glow === g);
  const pin = (m, p, to = p) => { v.set(...p).applyEuler(m.rotation); m.position.set(to[0] - v.x - C[0], to[1] - v.y - C[1], to[2] - v.z - C[2]); };
  return { pivot: C, animate({ t, walk, hit, cast, pivot }) {
    const c = find(pivot, COIN), keeper = find(pivot, KEEPER), buyer = find(pivot, BUYER); if (!c || !keeper || !buyer) return;
    // it spins on its edge, slows, nearly falls over, and stands. A hit tosses it: up on the way in, down on the way out
    const beat = t % 7, S = 1.5, calm = 1 - Math.max(wave(0, .15, hit), cast), spin = beat < S ? (1 - (1 - beat / S) ** 2) * Math.PI * 6 : 0;
    const fade = beat < S ? 0 : wave(S + 1.9, S, beat), wob = fade * Math.sin((beat - S) * 13);
    const s = pivot.userData; if (hit !== s.last) { s.down = hit < (s.last || 0); s.last = hit; }
    const turn = (s.down ? 1 - hit / 2 : hit / 2) * Math.PI * 4, up = Math.sin(hit * Math.PI / 2), hover = cast * (1 - up) * (.035 + Math.sin(t * 4) * .008);
    c.rotation.set(-turn, spin * calm + wob * .35 * calm + cast * (1 - up) * ((t * 5) % (Math.PI * 2)), wob * .2 * calm + Math.sin(t * 8.5) * walk * .07, 'YXZ');
    const low = R * (1 - Math.cos(wob * .2 * calm)) * .5; pin(c, C, [C[0] - Math.sin(wob * .2) * .02 * calm, C[1] + up * .2 + hover - low, C[2] + up * .11]);
    // one bows; the other keeps looking up to see whether it has fallen
    const awe = Math.max(hit, cast), peek = wave(3.6, 4, beat) * wave(5.6, 5.1, beat), worry = beat < S ? 1 : fade;
    keeper.rotation.set(0, 0, ((Math.sin(t * 1.6) * 5 - 7) * (1 - worry) + worry * (7 + Math.sin(t * 15) * 2)) * (1 - awe) * D + awe * 17 * D); pin(keeper, [-KNEE[0], KNEE[1], KNEE[2]]);
    buyer.rotation.set(0, 0, -((-9 + peek * 17) * (1 - worry) + worry * (9 + Math.sin(t * 17) * 2)) * (1 - awe) * D - awe * 17 * D); pin(buyer, KNEE);
  } };
}

// ---- crown, curtains, ermine and glory
function pavilion(k, { gold, lit, wine, royal, still, velvet, mix }) {
  const T = k.THREE;
  // a pleated hanging: rows [x, y, z, half width, half depth], n folds
  const hang = (rows, folds, around = 14) => { const steps = rows.length, cv = new T.CatmullRomCurve3(rows.map(r => new T.Vector3(r[0], r[1], r[2]))), cw = new T.CatmullRomCurve3(rows.map(r => new T.Vector3(r[3], r[4], 0))), P = [], I = [];
    for (let i = 0; i <= steps; i++) { const c = cv.getPoint(i / steps), w = cw.getPoint(i / steps); for (let j = 0; j < around; j++) { const a = j / around * Math.PI * 2, f = 1 + .2 * Math.cos(a * folds); P.push(c.x + Math.cos(a) * w.x * f, c.y, c.z + Math.sin(a) * w.y * f); } }
    for (let i = 0; i < steps; i++) for (let j = 0; j < around; j++) { const a = i * around + j, b = i * around + (j + 1) % around, c = a + around, d = b + around; I.push(a, b, c, b, d, c); }
    const n = P.length / 3, m = steps * around; P.push(P[m * 3] - rows.at(-1)[3], rows.at(-1)[1] + .006, rows.at(-1)[2]); for (let j = 0; j < around; j++) I.push(m + j, m + (j + 1) % around, n);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  // the back: dark inside, royal outside
  const W = y => .075 + .125 * wave(.62, .42, y), back = [[W(.24), .24], [W(.42), .42], [W(.52), .52], [W(.61), .61]], ring = back.concat(back.slice().reverse().map(p => [-p[0], p[1]]));
  velvet(k.plate(ring, .02, 0), { at: [0, 0, -.082], color: (x, y, z, nx, ny, nz) => nz > .5 ? mix('#4a1290', '#1c0648', wave(.06, .17, Math.hypot(x, y - C[1]))) : royal(.36 + (y - .25) * .7) });
  for (let i = -2; i <= 2; i++) velvet(k.tube([[i * .028, .6, -.088], [i * .055, .5, -.094], [i * .078, .4, -.094], [i * .08, .238, -.096]], .034, 3, 5), { color: (x, y, z, nx, ny, nz) => royal(.36 - nz * .22 - nx * .1 + (y - .25) * .3) });
  for (const s of [1, -1]) {
    velvet(hang([[s * .062, .612, -.03, .05, .036], [s * .115, .54, -.032, .056, .038], [s * .172, .46, -.03, .045, .036], [s * .2, .405, -.026, .025, .026], [s * .217, .34, -.028, .042, .036], [s * .226, .27, -.028, .052, .042], [s * .23, .205, -.028, .058, .044]], 5),
      { color: (x, y, z, nx, ny, nz) => y < .222 ? gold(.95 + nz * .2) : royal(.4 + nz * .24 + ny * .3 - nx * .14 - wave(.05, .0, Math.abs(y - .405)) * .12) });
    // ermine down the open edge
    const E = [[s * .03, .585, .012], [s * .078, .533, .016], [s * .128, .47, .014], [s * .17, .418, .006]];
    velvet(k.tube(E, u => .0205 - .004 * u, 5, 6), { color: (x, y, z, nx, ny) => mix('#b9a6d8', '#fffaf0', .62 + ny * .5) });
    const cv = new T.CatmullRomCurve3(E.map(p => new T.Vector3(...p))); for (const u of [.16, .4, .64, .88]) { const p = cv.getPointAt(u); velvet(k.gem(1).scale(.0052, .012, .005), { at: [p.x, p.y, p.z + .0165], rot: [0, 0, s * 42], color: '#1a0a30' }); }
    // the tie and its tassel
    still(k.ring(.0265, .0095, 9, 4), { at: [s * .2, .405, -.026], rot: [84, 0, 0], scale: [1.05, 1.05, 1.2] });
    still(k.ball(.0165, 6, 4), { at: [s * .2, .4, .008] });
    still(k.turn([[.021, -.06], [.0115, -.018], [.015, -.011], [.006, 0]], 6), { at: [s * .203, .388, .013], rot: [-10, 0, s * 5], color: (x, y, z, nx, ny, nz) => y < .372 ? gold(.4 + .22 * Math.cos(Math.atan2(z - .02, x - s * .203) * 4) + nz * .15) : lit(x, y, z, nx, ny, nz) });
  }
  // the glory behind the coin
  for (let i = 0; i < 9; i++) { const a = -88 + i * 22, l = i % 2 ? .04 : .062; k.add(k.gem(1).scale(.0155, l, .009), { surface: 'iron', glow: .3, at: [Math.sin(a * D) * .122, C[1] - .004 + Math.cos(a * D) * .122, -.05], rot: [0, 0, -a], color: (x, y) => mix('#ff9a1c', '#fff2a0', wave(.12, .165, Math.hypot(x, y - C[1]))) }); }

  // the crown
  const Q = [0, .6, -.034], sq = [1, 1, .74];
  velvet(k.turn([[.104, .03], [.1, .068], [.045, .092]], 12), { at: Q, scale: sq, color: (x, y, z, nx, ny, nz) => wine(.32 + ny * .32 + nz * .14 + .1 * Math.cos(Math.atan2(z - Q[2], x) * 6)) });
  still(k.turn([[.098, -.014], [.121, -.012], [.112, -.001], [.112, .02], [.121, .028], [.1, .036]], 16), { at: Q, scale: sq });
  for (let i = 0; i < 8; i++) { const a = i * 45 * D, x = Math.sin(a) * .114, z = Math.cos(a) * .114 * sq[2] + Q[2];
    still(k.plate([[-.024, 0], [.024, 0], [.013, .03], [.02, .044], [0, .066], [-.02, .044], [-.013, .03]], .014, 0), { at: [x, Q[1] + .026, z], rot: [0, i * 45, 0], color: (px, y, pz, nx, ny, nz) => gold(.42 + (y - Q[1]) * 5 + ny * .2) });
    if (z > Q[2] - .01) still(k.gem(.0135), { at: [x * 1.02, Q[1] + .009, z + Math.cos(a) * .003], rot: [0, i * 45, 0], scale: [1, .85, .6], color: (px, y, pz, nx, ny) => i % 2 ? mix('#d8c8e8', '#ffffff', .5 + ny * .5) : royal(.7 + ny * .4) }); }
  // a counter bell, for attention
  still(k.turn([[.052, .084], [.058, .092], [.048, .1], [.043, .12], [.026, .135], [.01, .139], [.0165, .154], [0, .166]], 9), { at: Q, color: (x, y, z, nx, ny, nz) => gold(.5 + ny * .34 + nz * .14 - nx * .1) });
}

// ---- the coin: worn, bent by somebody checking, and bitten by somebody else
function coin(k, mix) {
  const warp = p => { const s = p.x * .62 + p.y * .78; if (s > .035) p.z += (s - .035) ** 2 * 2.6; if (s < -.06) p.z += (s + .06) ** 2 * 2; };
  const at = [C[0], C[1], C[2]], cu = t => mix(mix('#4c120e', '#d85a1c', wave(0, .5, t)), '#ffbe78', wave(.5, 1, t));
  const put = (g, x, y, z, color, rot = 0) => k.add(k.bend(g.rotateZ(rot * D).translate(x, y, z), warp), { surface: 'iron', glow: COIN, part: 'motion', at, color });
  // the rim's corners crowd together at the bite, so the tooth marks stay sharp
  const N = 26, disc = k.turn([[.06, -.012], [.108, -.012], [.114, -.021], [.126, -.02], [R, 0], [.126, .02], [.114, .021], [.108, .012], [.06, .012]], N).rotateX(Math.PI / 2);
  put(k.bend(disc, p => { const i = Math.round((Math.atan2(p.y, p.x) / D + 90) / 360 * N + N) % N, a = 110 + (i <= 8 ? i * 7 : 56 + (i - 8) * 304 / 18), tooth = (m, w, d) => d + .034 * ((a - m) / w) ** 2, r = Math.min(Math.hypot(p.x, p.y), tooth(125, 13, .098), tooth(150, 13, .104)); p.x = Math.cos(a * D) * r; p.y = Math.sin(a * D) * r; }), 0, 0, 0,
    (x, y, z, nx, ny, nz) => { const X = x - C[0], Y = y - C[1], r = Math.hypot(X, Y), green = r > .1 && r < .111 ? wave(.1, .9, Math.sin(Math.atan2(Y, X) * 2 + 2.4)) : 0; return mix(cu(r > .1115 ? .72 + ny * .3 - nx * .16 : r < .09 ? .26 : .34 + Y), '#35b89c', green * .75); });
  for (let i = 0; i < 8; i++) { const a = i * 45, l = i % 2 ? .026 : .032; put(k.gem(1).scale(.022, l, .023), Math.sin(a * D) * .072, Math.cos(a * D) * .072, 0, (x, y, z, nx, ny) => cu(.92 + ny * .2 - nx * .08), -a); }
  put(k.ball(1, 12, 7).scale(.072, .072, .029), 0, 0, 0, (x, y, z, nx, ny, nz) => cu(.76 + ny * .26 - nx * .08 + (Math.abs(nz) - .6) * .2));
  // heads: a face pleased to be here
  const DARK = '#4a1410', arc = (pts, r) => k.tube(pts, r, 4, 4);
  for (const s of [1, -1]) { put(arc([[-.0145, -.005, -.002], [0, .008, .0015], [.0145, -.005, -.0035]].map(q => [q[0] * s, q[1], q[2]]), .0062), s * .0255, .016, .0258, DARK); put(k.ball(1, 6, 3).scale(.0125, .0095, .006), s * .043, -.0095, .0215, '#ff8e5a'); }
  put(k.ball(1, 6, 4).scale(.0095, .011, .009), 0, .0, .029, cu(.86));
  put(k.tube([[-.032, .004, -.0065], [-.018, -.0155, 0], [0, -.023, .001], [.018, -.0155, 0], [.032, .004, -.0065]], .0064, 6, 4), 0, -.0165, .0245, DARK);
  // tails: the back of the same head
  put(k.tube([[.038, -.01, .008], [.015, .034, -.001], [-.028, .022, .001], [-.025, -.021, .001], [.008, -.02, -.003], [.005, .005, -.004]], u => .0095 - .004 * u, 9, 4), 0, 0, -.026, (x, y, z, nx, ny) => mix(DARK, '#a8441e', .4 + ny * .4));
}

// ---- they kneel facing it. The shopkeeper is on its left hand, the customer on its right
function kneelers(k, { gold, lit, wine, mix }) {
  for (const s of [-1, 1]) {
    const shop = s < 0, F = -s, glow = shop ? KEEPER : BUYER, at = [s * KNEE[0], KNEE[1], KNEE[2]], put = (g, p, o) => k.add(g.translate(p[0], p[1], p[2]), { surface: 'cloth', glow, part: 'motion', at, scale: [F, 1, 1], ...o });
    const coat = t => shop ? wine(t) : mix(mix('#06364a', '#1a9a9c', wave(0, .55, t)), '#a5f5dc', wave(.55, 1, t)), skin = (x, y, z, nx, ny) => mix('#d9764a', '#ffd9b0', .5 + ny * .5);
    put(k.ball(1, 7, 4).scale(.038, .026, .032), [-.012, .021, 0], { color: (x, y, z, nx, ny, nz) => shop ? mix('#8a4f3a', '#f3dcb0', .55 + ny * .4) : mix('#5a2e18', '#b8763a', .5 + ny * .5) });
    put(k.ball(1, 5, 3).scale(.017, .01, .024), [-.043, .009, 0], { color: '#3a1a18' });
    put(k.tube([[-.018, .02, 0], [-.014, .045, 0], [-.002, .078, 0]], u => .031 - .009 * u, 3, 7), [0, 0, 0], { color: (x, y, z, nx, ny, nz) => shop && nx * F > .5 ? mix('#e8cf9c', '#fffaf0', .5 + ny * .5) : coat(.42 + nz * .2 + ny * .3) });
    put(k.ball(.029, 8, 5), [.012, .104, 0], { color: skin });
    put(k.ball(.009, 5, 3), [.042, .102, 0], { color: '#f08a62' });
    for (const z of [1, -1]) { put(k.gem(.0048), [.0355, .1115, z * .0115], { color: '#1b1030' });
      put(k.tube([[-.004, .074, z * .02], [.014, .056, z * .026], [.035, .066, z * .012], [.041, .079, z * .006]], u => .01 - .002 * u, 3, 4), [0, 0, 0], { color: (x, y, z2, nx, ny) => (x - at[0]) * F > .031 ? skin(x, y, z2, nx, ny) : coat(.5 + ny * .35) }); }
    if (shop) { put(k.turn([[.0305, -.005], [.033, .004], [.0275, .014]], 8), [.004, .1, 0], { color: (x, y, z, nx, ny) => mix('#b8b0d8', '#ffffff', .6 + ny * .4) }); put(k.ball(1, 5, 3).scale(.011, .014, .019), [.034, .089, 0], { color: '#ffffff' }); }
    else { put(k.bend(k.turn([[.035, 0], [.035, .01], [.024, .03], [0, .054]], 8), p => { p.x -= p.y * p.y * 9; }), [.004, .108, 0], { color: (x, y, z, nx, ny) => y < KNEE[1] + .118 ? '#ffd24a' : coat(.55 + ny * .4) });
      // the turnip
      put(k.turn([[0, -.03], [.018, -.008], [.021, .003], [0, .015]], 7), [.052, .088, 0], { color: (x, y, z, nx, ny) => mix('#fff6ea', '#e0348c', wave(-.004, .008, y - KNEE[1] - .088)) });
      for (const a of [-28, 0, 28]) put(k.gem(1).scale(.0055, .017, .008).rotateZ(a * D), [.052 - Math.sin(a * D) * .015, .113, 0], { color: '#5fd048' }); }
  }
}

export default {
  id: 'sg_first_coin', name: "The First Coin Ever Taken", base: 'relic', slot: 'off_hand', cls: 'mender',
  note: 'Taken in good faith, for a turnip. The change is still owed.',
  hold: { turn: 0, tilt: -8, grip: 'lute' }, sky: 'sun',
  icon: K => {
    const { path, face, line, oval, star, group } = K, INK = '#140c1f', P = '#7a24dc', CU = '#e0702e';
    const side = path('M46 24Q30 27 17 45Q11 52 13 56Q5 68 5 86H27Q29 70 22 57Q33 45 49 38Z', P, 3) + face('M41 28Q28 33 18 49Q17 51 18 53Q30 38 44 33Z', '#c07aff') + face('M15 62Q10 72 10 83H14Q14 72 18 62Z', '#c07aff') + face('M21 63Q23 72 21 83H25Q26 72 23 64Z', '#4a0f98') + path('M5 82H27.500V88H5Z', 'brass', 2.2) + line('M46 38Q32 43 23.500 53', INK, 8.400) + line('M46 38Q32 43 23.500 53', '#fff8ea', 5) + line('M42 39.500L39 41 M33 44.500L30.500 46.500', INK, 2.2) + path('M11 54H24.500V60H11Z', 'brass', 2.4);
    return group('translate(1.500 1.500) scale(.97)',
      path('M22 80Q16 40 50 30Q84 40 78 80Z', '#2a0a5e', 2.8) + side + group('translate(100 0) scale(-1 1)', side) +
      // the crown, which is a bell
      path('M30 33L26 15 36 21 41 11 50 19 59 11 64 21 74 15 70 33Z', 'brass', 3) + face('M32 30L29.500 19.500 36 24 41 16Q39 25 39.500 30Z', '#fff2a8') + path('M42 14Q42 6 50 6Q58 6 58 14Z', '#ffd23a', 2.6) + oval(50, 4, 2.600, 2.400, '#ffd23a', 2) + path('M28 28H72V35H28Z', '#ffc02c', 2.600) + oval(50, 31.500, 3, 2.800, '#ff3560', 1.800) + oval(37, 31.500, 2.200, 2.200, P, 1.600) + oval(63, 31.500, 2.200, 2.200, P, 1.600) +
      // the till and the cushion
      path('M19 84H81V97H19Z', '#c21a44', 3) + line('M23 87.500H42 M58 87.500H77', '#ff8a9c', 2) + oval(50, 90.500, 4.400, 4.400, '#ffd23a', 2.200) + path('M27 77Q50 73 73 77Q78 82 73 86Q50 89 27 86Q22 82 27 77Z', '#e8295a', 2.8) + line('M31 80Q36 78.500 40 78.500', '#ffb0c0', 2) +
      // the coin
      path('M50 34.500Q59 34.500 65.500 41Q72 47.500 72 57Q72 66 65.500 72.500Q59 79 50 79Q41 79 34.500 72.500Q28 66 28 57Q28 51 31 46.500L35 47.500 35.500 42.500 40 43 41.500 36.500Q45.500 34.500 50 34.500Z', CU, 3.200) + line('M33.500 66Q31.500 61 32 55', '#ffc08a', 2.600) + line('M52 75Q63 74.500 67.500 63', '#8f3216', 2.600) + line('M61 41.500Q67 46 68 53', '#45c0a4', 2.600) +
      oval(50, 57, 14, 14, '#f59a52', 2.2) + face('M38.500 54Q41 45.500 50 45.200Q44 48 41.500 56Z', '#ffd9ae') + line('M41.500 55.500Q44 51.500 46.500 55.500 M53.500 55.500Q56 51.500 58.500 55.500', INK, 2.600) + line('M42.500 60.500Q50 69 57.500 60.500', INK, 2.800)) +
      star(10, 24, .8) + star(91, 26, .6);
  },
  build,
};
