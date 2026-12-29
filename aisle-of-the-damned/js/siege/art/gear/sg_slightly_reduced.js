// Slightly Reduced: a grand wizard's wand that shrank in the wash, still in the display box it was sold in. The tray keeps the
// hole of the size it used to be. Everything of the box is drawn square, then put through warp(): it slopes back, stands a little
// crooked, and has one corner stoved in. The tiny wand and the star it throws are the moving part, on two materials so
// animate() can find each and size it on its own.
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LOW = .15, TOP = .575, HALF = .172, FRONT = .1, BACK = -.07;      // the box: bottom, top, half width, front, back
const STAR = [0, .405], WAND = [0, .392, .06];                          // the hole the big star left; the middle of the small one
const AWAY = { way: -100, write: 48, out: 40, fore: 30 };                 // degrees: which way is away from the hero, how far, in a cast and in a swing
const DENT = [HALF, TOP, FRONT];
const lean = y => 1 - .3 * wave(LOW, TOP + .1, y);
function warp(v) {
  const dx = v.x - DENT[0], dy = v.y - DENT[1], dz = v.z - DENT[2], far = Math.hypot(dx, dy, dz * .7), q = Math.max(0, 1 - far / .15);
  if (q > 0) { const crumple = Math.sin(v.x * 190 + v.y * 60) * Math.cos(v.y * 170 - v.z * 90) * .009 * wave(0, .4, q); v.x -= q * .052 - crumple; v.y -= q * .062 + crumple; v.z -= q * .03 + crumple; }
  if (v.z > 0) v.z *= lean(v.y);
  const h = Math.max(0, v.y - LOW); v.x += -.03 * h + .05 * h * h * Math.sign(v.x) * Math.min(1, Math.abs(v.x) / .1);
}
// a star outline of n points, first point up
const starry = (n, R, r, x = 0, y = 0, spin = 0) => Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * TAU + spin, d = i % 2 ? r : R; return [x + Math.sin(a) * d, y + Math.cos(a) * d]; });
// an outline with extra points along its edges where they pass within .17 of (x, y), so that corner can be stoved in
const dense = (pts, step, x, y) => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); return Array.from({ length: n }, (_, j) => [p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]).filter((a, j) => !j || Math.hypot(a[0] - x, a[1] - y) < .17); });

function build(k) {
  const T = k.THREE, mix = k.mix;
  const CARD = { surface: 'paper', glow: .16 }, GOLD = { surface: 'gold', glow: .2 }, BRIGHT = { surface: null, glow: .3 };
  // placed first, then bent, so every piece of the box bends together
  const add = (g, { at = [0, 0, 0], rot = [0, 0, 0], ...o }, bent = true) => {
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(rot[0] * RAD, rot[1] * RAD, rot[2] * RAD)), new T.Vector3(1, 1, 1)));
    k.add(bent ? k.bend(g, warp) : g, o);
  };
  const scar = (x, y, z) => Math.max(0, 1 - Math.hypot(x - DENT[0] + .04, y - DENT[1] + .04, (z - .06) * .7) / .1);
  // printed card: violet to midnight, worn pale on the folds and where it was dropped
  const card = (x, y, z, nx, ny, nz) => {
    const fold = Math.max(Math.abs(nx * nz), Math.abs(ny * nz), Math.abs(nx * ny)) > .2 ? 1 : 0, u = wave(LOW, TOP, y);
    const c = mix(mix('#2a0fa0', '#9a35ff', u), '#e05cff', Math.max(0, ny) * .55 + wave(.12, .19, Math.abs(x)) * .18);
    return c.lerp(mix('#ffd9ff', '#fff4e0', .5), Math.min(.85, fold * .4 + scar(x, y, z) * .75 * (Math.sin(x * 240 + y * 170) > -.1 ? 1 : .25)));
  };
  const gold = (x, y, z, nx, ny, nz) => mix(mix('#a33c00', '#ffac14', wave(.1, .5, y) * .4 + .45 + nz * .2), '#fff0a0', Math.max(0, ny * .55 + nz * .15));

  // ---- the box
  const arch = (w, lo, hi, n = 8) => [[-w, lo], [w, lo], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [Math.cos(a) * w, hi - w * .62 + Math.sin(a) * w * .62]; })];
  const win = arch(.122, .2, .532);
  const face = dense([[-HALF, LOW], [HALF, LOW], [HALF, TOP], [-HALF, TOP]], .036, HALF, TOP);
  add(k.plate(face, .014, .004, { holes: [win.slice().reverse()] }), { ...CARD, at: [0, 0, FRONT - .007], color: card });
  const deep = FRONT - BACK, side = dense([[BACK, LOW], [FRONT, LOW], [FRONT, TOP], [BACK, TOP]], .038, FRONT, TOP);
  for (const s of [1, -1]) add(k.plate(side, .014, .004), { ...CARD, at: [s * (HALF - .007), 0, 0], rot: [0, -90, 0], color: card });
  add(k.plate(dense([[-HALF, -deep / 2], [HALF, -deep / 2], [HALF, deep / 2], [-HALF, deep / 2]], .04, HALF, deep / 2), .014, .004), { ...CARD, at: [0, TOP - .007, (FRONT + BACK) / 2], rot: [90, 0, 0], color: card });
  add(k.box(HALF * 2, deep, .014, .004), { ...CARD, at: [0, LOW + .007, (FRONT + BACK) / 2], rot: [90, 0, 0], color: card });

  const big = (R, r, w, lo) => { const s = starry(5, R, r, STAR[0], STAR[1]); const y = STAR[1] - r - .004; return [...s.slice(0, 5), [w, y], [w, lo + .05], [w * 1.5, lo + .034], [w * 1.5, lo + .012], [w * .7, lo], [-w * .7, lo], [-w * 1.5, lo + .012], [-w * 1.5, lo + .034], [-w, lo + .05], [-w, y], ...s.slice(6)]; };
  // the backing card, cut to a flourish, with the slot it hung from; gold behind it, so it is edged in gold
  const crest = (g) => { const r = [[HALF + .022, LOW - .012], [HALF + .022, .53], [HALF + .036, .575], [HALF + .012, .612], [.128, .615], [.105, .64], [.092, .7], [.07, .738], [.03, .752]]; const out = r.map(([x, y]) => [x + g, y + (y > .6 ? g : y < .2 ? -g : 0)]); return [...out, ...out.map(([x, y]) => [-x, y]).reverse()]; };
  const slot = [[-.052, .672], [-.02, .672], [-.014, .66], [.014, .66], [.02, .672], [.052, .672], [.058, .684], [.052, .696], [.02, .696], [.014, .71], [-.014, .71], [-.02, .696], [-.052, .696], [-.058, .684]];
  add(k.plate(crest(0), .024, .006, { holes: [slot] }), { ...CARD, at: [0, 0, BACK - .004], color: (x, y, z, nx, ny, nz) => (nz < -.8 ? mix('#fff0c8', '#ffb45c', wave(.6, .12, y)) : y > TOP ? mix(mix('#ff3f9e', '#ffb02e', wave(.6, .75, y)), '#fff3c0', Math.abs(nz) < .8 ? .6 : 0) : card(x, y, z, nx, ny, nz)) });
  add(k.plate(crest(.012), .02, .005, { holes: [slot] }), { ...GOLD, at: [0, 0, BACK - .012], color: gold });
  add(k.plate(crest(-.008), .01, .003, { holes: [slot] }), { ...CARD, at: [0, 0, BACK - .022], color: (x, y, z, nx, ny, nz) => Math.abs(nz) < .8 ? '#ffd9ff' : mix(mix('#2a0fa0', '#8a30f0', wave(.15, .55, y)), '#ff4a9e', wave(.56, .75, y)) });
  add(k.plate(arch(.135, .19, .56), .01, .003), { ...CARD, at: [0, 0, BACK - .028], color: (x, y, z, nx, ny, nz) => Math.abs(nz) < .8 ? '#ffb52a' : mix('#ffcf80', '#fff6d8', wave(.2, .5, y)) });
  add(k.plate(big(.105, .05, .016, .215), .012, .003), { ...GOLD, at: [0, 0, BACK - .036], color: gold });

  // ---- the window: gold frame, turquoise tray, and the hole a proper wand used to fill
  add(k.plate(arch(.139, .183, .548), .026, .006, { holes: [win.slice().reverse()] }), { ...GOLD, at: [0, 0, FRONT + .003], color: gold });
  add(k.plate(arch(.15, .165, .55), .02, .003, { holes: [big(.118, .054, .019, .196).reverse()] }), { ...BRIGHT, at: [0, 0, .034], color: (x, y, z, nx, ny, nz) => nz > .8 ? mix('#0560b8', '#5cffe0', wave(.17, .56, y)) : '#c8fff4' });
  add(k.plate(arch(.15, .165, .55), .01, 0), { ...BRIGHT, at: [0, 0, .008], color: (x, y) => mix('#080430', '#1c1064', wave(.2, .55, y)) });

  // ---- the tiny wand, perfect and very proud
  const [wx, wy, wz] = WAND, small = { surface: 'gold', part: 'motion', glow: .75 };
  const pt = starry(5, .042, .0195), tri = [];
  for (let i = 0; i < 10; i++) { const a = pt[i], b = pt[(i + 1) % 10]; tri.push(...a, 0, 0, 0, .018, ...b, 0, ...b, 0, 0, 0, -.018, ...a, 0); }
  const cut = new T.BufferGeometry(); cut.setAttribute('position', new T.Float32BufferAttribute(tri, 3)); for (let i = 0; i < tri.length; i += 9) { const u = tri.slice(i, i + 9), n = (u[3] - u[0]) * (u[7] - u[1]) - (u[4] - u[1]) * (u[6] - u[0]), mid = u[2] + u[5] + u[8]; if (n * mid < 0) for (let j = 0; j < 3; j++) { const p = cut.attributes.position.array, s = p[i + 3 + j]; p[i + 3 + j] = p[i + 6 + j]; p[i + 6 + j] = s; } } cut.computeVertexNormals();
  const [sx, sy, sz] = [wx, wy + .034, lean(wy) * wz + .012];
  k.add(cut, { ...small, at: [sx, sy, sz], color: (x, y, z, nx, ny) => mix('#ffb400', '#fffbd0', .45 + nx * -.5 + ny * .5) });
  k.add(k.turn([[.0065, -.062], [.0075, -.03], [.006, .02]], 7), { ...small, at: [sx, sy - .035, sz], color: (x, y, z, nx) => mix('#ff7a1a', '#ffe680', .5 - nx * .5) });
  for (const y of [-.032, -.098]) k.add(k.ball(.011, 8, 5), { ...small, at: [sx, sy + y, sz], scale: [1, .8, 1], color: '#fff2a0' });

  // what is left of its size: on a blow the old star comes out of the window, full grown, for a moment
  const BLAST = { surface: null, part: 'motion', glow: .95 }, blast = (n, R, r, d, x, y, spin, o) => {
    const p = starry(n, R, r, 0, 0, spin), out = [];
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; out.push(...b, 0, ...a, 0, 0, 0, d, ...a, 0, ...b, 0, 0, 0, -d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); k.add(g, { ...BLAST, at: [sx + x, sy + y, sz], ...o });
  };
  blast(5, .2, .092, .055, 0, 0, 0, { color: (x, y, z, nx, ny) => { const u = Math.hypot(x - sx, y - sy) / .2; return mix(mix('#fffde0', '#ffc21a', wave(0, .55, u)), '#ff6a00', wave(.45, 1, u)).lerp(mix('#ff8a00', '#fff6b0', .5 + ny * .8 - nx * .5), .3); } });
  for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * TAU; blast(4, .05, .013, .012, Math.sin(a) * .2, Math.cos(a) * .2, 0, { color: '#c8fff0' }); }

  // ---- the shine on the bubble: two bars that bow out from the frame's top edge to its left one
  for (const [x0, y0, x1, y1, w] of [[-.045, .535, -.128, .415, .0105], [-.012, .54, -.13, .368, .004]]) {
    const N = 6, segs = [];
    const at = u => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, FRONT + .008 + .026 * Math.sin(u * Math.PI)], L = Math.hypot(x1 - x0, y1 - y0), px = -(y1 - y0) / L * w, py = (x1 - x0) / L * w;
    for (let i = 0; i < N; i++) { const a = at(i / N), b = at((i + 1) / N), q = (p, s) => [p[0] + px * s, p[1] + py * s, p[2]]; for (const f of [1, -1]) { const v = [q(a, 1), q(a, -1), q(b, -1), q(b, 1)]; segs.push(...(f > 0 ? [v[0], v[1], v[2], v[0], v[2], v[3]] : [v[0], v[2], v[1], v[0], v[3], v[2]]).flat()); } }
    const bar = new T.BufferGeometry(); bar.setAttribute('position', new T.Float32BufferAttribute(segs, 3)); bar.computeVertexNormals(); add(bar, { ...BRIGHT, color: (x, y) => mix('#9ff4ff', '#ffffff', wave(.36, .5, y)) });
  }

  // ---- three stickers, each sure it is the last: orange, then red, then yellow with an arrow going down
  const scallop = (R, n) => Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * TAU, d = i % 2 ? R : R * .92; return [Math.sin(a) * d, Math.cos(a) * d]; });
  const sticker = (R, n, x, y, z, spin, c0, c1, peel) => add(k.bend(k.plate(scallop(R, n), .012, .0025), v => { const u = Math.max(0, (v.x * peel[0] + v.y * peel[1]) / R - .35); v.z += u * u * .06; }), { ...BRIGHT, at: [x, y, z], rot: [0, 0, spin], color: (px, py, pz, nx, ny, nz) => Math.abs(nz) < .8 ? '#fff6d8' : mix(c0, c1, wave(-R, R, (py - y) - (px - x) * .5)) });
  sticker(.06, 12, -.098, .262, FRONT + .023, 10, '#e84a00', '#ffa024', [-.7, .7]);
  sticker(.062, 12, -.176, .252, FRONT + .034, 25, '#b0002c', '#ff3a48', [-.9, .4]);
  sticker(.071, 13, -.138, .196, FRONT + .046, 0, '#ffb300', '#fff04a', [-.7, -.7]);
  add(k.plate([[-.017, .044], [.017, .044], [.017, .002], [.042, .002], [0, -.05], [-.042, .002], [-.017, .002]], .012, .003), { ...BRIGHT, at: [-.134, .199, FRONT + .056], rot: [0, 0, -12], color: (x, y, z, nx, ny, nz) => nz > .8 ? mix('#c4001e', '#ff2a3a', wave(.15, .25, y)) : '#7a0016' });

  // ---- printing: a big star on the lid for whoever looks down, a moon and stars on the sides, the wand as it was on the back
  const mark = (pts, o) => add(new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p)))).toNonIndexed(), { ...GOLD, color: (x, y, z) => mix('#ffb01c', '#fff0a0', wave(-.1, .1, x * .6 + z * .4) * .7), ...o });
  mark(starry(5, .058, .026), { at: [-.045, TOP + .004, .02], rot: [-90, 0, 0] });
  for (const s of [1, -1]) { mark(starry(5, .05, .022), { at: [s * (HALF + .004), .4, .01], rot: [0, s * 90, 0] }); mark(starry(4, .028, .009), { at: [s * (HALF + .004), .3, .045], rot: [0, s * 90, 0] }); mark(starry(4, .022, .007), { at: [s * (HALF + .004), .27, -.03], rot: [0, s * 90, 0] }); }
  for (const s of [1, -1]) mark(starry(4, .03, .01), { at: [s * .14, .59, BACK + .012] });
  mark(starry(5, .03, .0135), { at: [0, .632, BACK + .012] });

  // ---- the handle: rolled card with a gold stripe, on a gold foot
  k.add(k.turn([[.0235, -.12], [.0255, -.05], [.0245, .05], [.024, .16]], 10), { ...CARD, color: (x, y, z, nx) => mix(mix('#3c12b8', '#b03cff', wave(-.12, .14, y)), '#ff8ae8', Math.max(0, nx * .35)) });
  k.add(k.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU * 2; return [Math.cos(a) * .0245, -.1 + i / 12 * .2, Math.sin(a) * .0245]; }), .005, 24, 3), { ...GOLD, color: gold });
  k.add(k.turn([[.024, .092], [.034, .098], [.036, .11], [.05, .128], [.085, .142], [.09, .152], [.02, .155]], 12), { ...GOLD, color: gold });
  k.add(k.turn([[0, -.196], [.018, -.19], [.036, -.168], [.04, -.15], [.034, -.13], [.026, -.118], [.022, -.108]], 10), { ...GOLD, color: (x, y, z, nx, ny, nz) => gold(x, y + .4, z, nx, ny, nz) });
  k.add(k.gem(.026), { ...BRIGHT, at: [0, -.2, 0], scale: [1, 1.2, 1], color: (x, y, z, nx, ny) => mix('#0a86c8', '#a8ffee', .5 + ny * .5 + nx * .3) });

  // ---- each part finds its own mesh by the light it gives
  const find = new WeakMap(), look = pivot => { if (!find.has(pivot)) find.set(pivot, { wand: pivot.children.find(m => m.material.userData.glow === .75), star: pivot.children.find(m => m.material.userData.glow === .95) }); return find.get(pivot); };
  const HOME = [sx, sy, sz], size = (m, s, x, y, z) => { m.scale.setScalar(s); m.position.set(x - HOME[0] * s, y - HOME[1] * s, z - HOME[2] * s); };
  const Q = new T.Quaternion(), S = new T.Quaternion(), way = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
  return { pivot: HOME, animate({ t, hit, cast, power, pivot }) {
    const { wand, star } = look(pivot), n = t / 2.3, f = n - Math.floor(n), shake = f < .22 ? Math.sin(f / .22 * Math.PI) : 0;      // now and then it wants out
    const kick = wave(.05, .6, power);
    size(wand, 1 - .34 * kick, shake * Math.sin(t * 47) * .017, shake * Math.abs(Math.sin(t * 31)) * .014 - .02 * kick, 0);

    // the box is wide: writing or swinging, it tips out and forward in the fingers, clear of his hat (a turn of |way| radians about way)
    const a = AWAY.way * RAD, swing = wave(-.05, .12, hit) * wave(0, .02, hit), out = (cast * AWAY.write + swing * AWAY.out) * RAD, fore = swing * AWAY.fore * RAD;
    way.set(Math.cos(a) * out + fore, 0, -Math.sin(a) * out); const turn = way.length(); if (turn) Q.setFromAxisAngle(way.divideScalar(turn), turn); else Q.identity();
    S.setFromAxisAngle(Z, .1 * Math.sin(t * 1.3) + shake * Math.sin(t * 39) * .3);
    pivot.quaternion.copy(Q).multiply(S); pivot.position.applyQuaternion(Q); pivot.parent?.children[0]?.quaternion.copy(Q);
    const s = Math.max(wave(.1, .9, hit) * 1.15, cast * (.62 + .06 * Math.sin(t * 9)));
    star.visible = s > .02; size(star, Math.max(.01, s), 0, 0, .05 + .1 * Math.min(1, s));
  } };
}

export default {
  id: 'sg_slightly_reduced', name: 'Slightly Reduced Wand', base: 'wand', slot: 'main_hand', cls: 'auditor',
  note: 'It was grand before the wash. The box remembers.',
  hold: { turn: -15, tilt: -8, grip: 'wand' }, sky: 'sun',
  icon: K => {
    const { path, face, line, oval, star, group } = K, P = pts => 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z';
    const five = (x, y, R, q) => P(starry(5, R, R * q).map(([a, b]) => [x + a, y - b]));
    const tag = (x, y, r, c) => path(P(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, d = i % 2 ? r : r * .9; return [x + Math.sin(a) * d, y - Math.cos(a) * d]; })), c, 2.6) ;
    return group('translate(9.500 8.500) scale(.83)', group('rotate(9 50 50)',
      // handle
      path('M45 78H55V94H45Z', '#7a2cf0', 2.6) + line('M45.5 86 54.5 82 M45.5 92 54.5 88', '#ffd23a', 2) + path('M41.5 92H58.5L60 97 50 104 40 97Z', 'gold', 2.4) + path('M36 76H64L57 83H43Z', 'gold', 2.4) +
      // backing card with its slot
      path('M17 80V26L13 21 20 13H29Q31 0 40 -4H60Q69 0 71 13H80L87 21 83 26V80Z', 'gold', 3) + path('M21 76V25L18.5 21 22.5 17H32.5Q34 3.500 42 0H58Q66 3.500 67.5 17H77.500L81.500 21 79 25V76Z', '#ff4a9c', 1.4) + face('M32.800 15Q34.500 3.800 42 .7H58Q65.500 3.800 67.200 15Z', '#ffa62e') +
      path('M39 5.500H46Q50 1.800 54 5.500H61V10H54Q50 13.500 46 10H39Z', '#2a1030', 1.8) +
      // the box: lid, side, front with its corner stoved in
      path('M20 27 27 20H76L73 27Z', '#d984ff', 2.4) + path('M22 27H64L70 33 74 32 78 41V78H22Z', '#7a28f0', 3) + face('M23.500 60H76.500V76.500H23.500Z', '#4c14c0') + face('M23.500 28.500H28V76.500H23.500Z', '#b468ff') +
      path('M63 27 70 33 74 32 78 41 71 42Z', '#f0c8ff', 1.8) + line('M66 30 71 41 M70 34 76 39', '#8a3ae0', 1.3) +
      // window, the hole it left, and the wand
      path('M29 73V48Q29 31 50 31 71 31 71 48V73Z', 'gold', 2.6) + path('M33 69.500V48.500Q33 35 50 35 67 35 67 48.500V69.500Z', '#19c8cc', 1.6) + face('M34 69V58H66V69Z', '#0b84c0') +
      face(five(50, 51, 16, .47) + 'M46.500 58H53.500V70H46.500Z', '#140a48') +
      line('M35.500 51Q36 42 45 37.500', '#ffffff', 2.8) +
      line('M50 52V64', '#140c1f', 5.400) + line('M50 52V63.500', '#ffc02a', 2.800) + path(five(50, 50, 9.200, .48), '#fff0a0', 2)) +
      // the stickers, each over the last
      tag(30, 69, 10.500, '#ff8a18') + tag(13, 71, 11.500, '#e8152f') + tag(20, 83, 14, '#ffdf26') + path('M17 74H23V82H28.500L20 92.500 11.500 82H17Z', '#e01028', 1.8)) +
      star(87, 66, .85) + star(13, 32, .7);
  },
  build,
};
