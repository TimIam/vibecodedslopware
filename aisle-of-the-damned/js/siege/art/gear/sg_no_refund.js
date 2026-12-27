// The Refund Refused comes home as shoulders: two wedding presents nobody would take back. On the left a dented mint toaster, its cord
// still on; on the right (single: 'right') a cut crystal punchbowl, still full (it has set), chipped, cracked
// and taped, its cups on the rim.
// Both are chained shut under the red refusal hand of sg_store_credit. The toast is browned with the same hand, and it is the one thing
// that moves: toast and lever rise together, a little now and then, all the way in a blow or a cast.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const D = Math.PI / 180;
const HAND = [[.34, -.9], [.53, -.5], [.54, .32], [.36, .32], [.32, -.04], [.23, -.04], [.21, .62], [.05, .62], [.03, -.02], [-.05, -.02], [-.07, .69], [-.23, .69], [-.25, -.04], [-.34, -.04], [-.36, .5], [-.52, .5], [-.55, -.26], [-.86, .04], [-1.0, -.12], [-.7, -.66], [-.42, -.9]];

// what both sides use: shapes in the pauldron's own upright space, then set on the shoulder
function bench(k, at, tilt) {
  const T = k.THREE, put = (g, o) => k.add(g, { at, rot: [0, 0, tilt], ...o });
  const b = {
    put,
    // points, triangles, a colour a point; mid: the point (or point for a face's middle) every face looks away from; flat: cut facets
    shape(P, ix, C, o = {}, mid, flat) {
      if (mid) for (let i = 0; i < ix.length; i += 3) {
        const [p, q, r] = [P[ix[i]], P[ix[i + 1]], P[ix[i + 2]]], u = q.map((v, j) => v - p[j]), w = r.map((v, j) => v - p[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], c = p.map((v, j) => (v + q[j] + r[j]) / 3), m = typeof mid === 'function' ? mid(c) : mid;
        if (n.reduce((s, v, j) => s + v * (c[j] - m[j]), 0) < 0) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      }
      let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); if (flat) g = g.toNonIndexed(); g.computeVertexNormals();
      let i = 0; put(g, { ...o, color: () => C[ix[i++]] });
    },
    // a thing laid on a skin: its X along the way w runs, its Z out of the skin
    lay(g, skin, w, u, off, o, turn = 0) {
      const p = new T.Vector3(...skin(...w(u), off)), out = new T.Vector3(...skin(...w(u), off + .02)).sub(p).normalize(), run = new T.Vector3(...skin(...w(u + .01), off)).sub(p); run.addScaledVector(out, -run.dot(out)).normalize();
      if (turn) run.applyAxisAngle(out, turn * D);
      put(g.clone().applyMatrix4(new T.Matrix4().makeBasis(run, out.clone().cross(run), out).setPosition(p)), o);
    },
    chain(skin, w, n, off) {
      const link = k.ring(.022, .0085, 6, 3).scale(1.45, 1, 1), side = k.box(.08, .013, .022, 0);
      for (let i = 0; i < n; i++) b.lay(i % 2 ? side : link, skin, w, i / (n - 1), off, { surface: 'gold', color: (x, y, z, nx, ny) => k.mix('#4a5478', '#f2f6ff', wave(-.7, .7, ny)) });
    },
    // parcel tape: a strip along w, h wide, its cut ends toothed
    tape(skin, w, n, h, off) {
      const P = [], C = [], ix = [];
      for (let i = 0; i <= n; i++) for (const s of [-1, 0, 1]) { const [a, y] = w(i / n + (s || i % n ? 0 : i ? -.05 : .05)), [a2, y2] = w(i / n + .02), l = Math.hypot((a2 - a) * .003, y2 - y) || 1; P.push(skin(a - s * h / 2 * (y2 - y) / l / .003, y + s * h / 2 * (a2 - a) * .003 / l, off)); C.push(s ? '#c07a30' : '#ffd08a'); }
      for (let i = 0; i < n; i++) for (const s of [0, 1]) { const q = i * 3 + s; ix.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
      b.shape(P, ix, C, { surface: 'paper' }, [0, .04, 0]);
    },
    seal(skin, w, u, off, turn, r = .07) {
      const o = { surface: 'paper' }, f = r / .07, up = new T.Matrix4().makeRotationX(Math.PI / 2);
      b.lay(k.turn([[.061 * f, -.012], [.07 * f, .004], [.061 * f, .014], [0, .014]], 11).applyMatrix4(up), skin, w, u, off, { ...o, color: (x, y, z, nx, ny, nz) => nz > .6 ? '#e8142c' : k.mix('#7a0a1c', '#ff5a4a', wave(-.6, .8, ny)) }, turn);
      b.lay(new T.RingGeometry(.047 * f, .056 * f, 11, 1), skin, w, u, off + .0165, { ...o, color: '#fff4dc' }, turn);
      b.lay(new T.ShapeGeometry(new T.Shape(HAND.map(([x, y]) => new T.Vector2((x + .23) * .049 * f, (y + .1) * .049 * f)))), skin, w, u, off + .0175, { ...o, color: '#fffaf0' }, turn);
    },
    // two lames down the arm, blue steel with a gold edge
    lames() {
      for (const [y0, y1, r0, r1, half] of [[-.045, -.125, .128, .15, 92], [-.105, -.185, .12, .138, 76]]) { const n = 6, P = [], C = [], ix = [];
        for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, a = u * half * D, up = .026 * u * u; for (const [y, r, c] of [[y0, r0, '#26305c'], [y1 + .018 + up, r1, '#8ea6ee'], [y1 + .018 + up, r1 + .004, '#fff0a0'], [y1 + up, r1 + .004, '#d98a1e'], [y1 + .01 + up, r1 - .012, '#1a1830'], [y0, r0 - .014, '#1a1830']]) { P.push([Math.cos(a) * r, y, Math.sin(a) * r]); C.push(c); } }
        for (let i = 0; i < n; i++) for (const j of [0, 2, 3, 4]) { const q = i * 6 + j; ix.push(q, q + 6, q + 1, q + 1, q + 6, q + 7); }
        let e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); e.setIndex(ix); e.computeVertexNormals(); let i = 0; k.add(e, { surface: 'gold', at: [.02, 0, 0], color: () => C[ix[i++]] }); }
    },
  };
  return b;
}

// ---- the toaster: rounded boxes one on another. [height, half along X, half along Z, colour]
const LOAF = [[-.045, .162, .132, '#0a7a6a'], [.065, .167, .137, '#2ccfaa'], [.115, .16, .13, '#5fe8c4'], [.15, .14, .109, '#a4ffe2'], [.168, .112, .082, '#dcfff2']];
const box = (a, y, off = 0, whole) => {      // a: 0 outward, 90 to the front
  let i = 0; while (i < LOAF.length - 2 && y > LOAF[i + 1][0]) i++; const p = LOAF[i], q = LOAF[i + 1], f = (y - p[0]) / (q[0] - p[0]), c = Math.cos(a * D), s = Math.sin(a * D), pw = v => Math.sign(v) * Math.sqrt(Math.abs(v));
  const X = p[1] + (q[1] - p[1]) * f + off, Z = p[2] + (q[2] - p[2]) * f + off, dent = whole ? 0 : .055 * Math.exp(-((c - .82) ** 2 * 7 + (s - .5) ** 2 * 7 + ((y - .125) / .05) ** 2));
  return [pw(c) * (X - dent), y - dent * .5, pw(s) * (Z - dent)];
};
const SET = { at: [.05, .03, 0], tilt: -13 };
function toaster(k) {
  const b = bench(k, SET.at, SET.tilt), { mix } = k, n = 20, M = { surface: 'paint_worn' };
  { const P = [], C = [], ix = [];
    for (const [y, , , c] of LOAF) for (let i = 0; i < n; i++) { const a = i / n * 360 + 9, hurt = Math.exp(-(((a - 32) / 26) ** 2 + ((y - .118) / .03) ** 2)); P.push(box(a, y)); C.push(mix(c, '#5c6c84', hurt * .8)); }
    for (let j = 0; j < LOAF.length - 1; j++) for (let i = 0; i < n; i++) { const p = j * n + i, q = j * n + (i + 1) % n; ix.push(p, q, p + n, q, q + n, p + n); }
    b.shape(P, ix, C, M, [0, .04, 0]); }
  // the plinth it stands on, dark inside, and the plate on top
  { const P = [], C = [], ix = [], R = [[.03, .1, .1, '#141226'], [-.082, .172, .142, '#7a4414'], [-.05, .182, .152, '#ffe58a'], [-.036, .158, .128, '#c98420']];
    R.forEach(([y, x, z, c]) => { for (let i = 0; i < n; i++) { const a = (i / n * 360 + 9) * D, pw = v => Math.sign(v) * Math.sqrt(Math.abs(v)); P.push([pw(Math.cos(a)) * x, y, pw(Math.sin(a)) * z]); C.push(c); } });
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const p = j * n + i, q = j * n + (i + 1) % n; ix.push(p, p + n, q, q, p + n, q + n); }
    b.shape(P, ix, C, { surface: 'gold' }); }
  { const P = [[0, .172, 0]], C = ['#ffe9a0'], ix = []; for (let i = 0; i < n; i++) { const q = box(i / n * 360 + 9, .168); P.push([q[0], q[1] + .001, q[2]]); C.push('#e0a02c'); ix.push(0, 1 + (i + 1) % n, 1 + i); } b.shape(P, ix, C, { surface: 'gold' }, [0, 0, 0]); }
  for (const z of [.036, -.036]) { const P = [], C = [], ix = []; [[.104, .025, .171, '#b87820'], [.1, .022, .181, '#fffbd8'], [.093, .016, .181, '#ffd860'], [.09, .014, .174, '#ff7a1e']].forEach(([x, w, y, c]) => { for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { P.push([i * x, y, z + j * w]); C.push(c); } });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const p = r * 4 + i, q = r * 4 + (i + 1) % 4; ix.push(p, p + 4, q, q, p + 4, q + 4); } ix.push(12, 14, 13, 12, 15, 14); b.shape(P, ix, C, { surface: 'gold' }); }
  // the end: the lever's groove and the browning knob
  b.put(k.box(.02, .1, .02, .004).translate(.158, .088, -.035), { ...M, color: '#12303a' });
  // ---- toast, browned with the hand; the lever goes up with it
  const S = { surface: 'paper', part: 'motion' }, crust = [[-.077, -.1], [.077, -.1], [.078, -.004], [.1, .026], [.093, .06], [.052, .082], [-.052, .082], [-.093, .06], [-.1, .026], [-.078, -.004]];
  for (const [z, y, r] of [[.036, .176, 2], [-.036, .186, -3]]) {
    const tr = g => g.rotateZ(r * D).translate(0, y, z);
    b.put(tr(k.plate(crust, .026, .007)), { ...S, color: (x, yy, zz, nx, ny, nz) => Math.abs(nz) > .95 ? '#ffd27a' : mix('#7a3a10', '#d9832c', wave(-.3, .9, ny)) });
    const h = new k.THREE.ShapeGeometry(new k.THREE.Shape(HAND.map(([p, q]) => new k.THREE.Vector2((p + .23) * .052, (q + .1) * .052 + .012)))); if (z < 0) h.rotateY(Math.PI); h.translate(0, 0, z > 0 ? .0142 : -.0142);
    b.put(tr(h), { ...S, color: '#8a3c10' });
  }
  b.put(k.box(.05, .026, .056, .008).translate(.19, .06, -.035), { ...S, color: (x, y, z, nx, ny) => mix('#c0142c', '#ff6a54', wave(-.4, .8, ny)) });
  // ---- tape over the corner, chain, seal
  b.tape((a, y, off) => box(a, y, off, true), u => [150 - u * 118, -.02 + u * .13], 8, .05, .01);
  b.chain(box, u => [136 - u * 272, .008 + .02 * Math.cos(u * 6.28)], 11, .011);
  b.seal(box, u => [96 - u * 10, .045], 0, .024, 8);
  b.lames();
  // ---- the cord, out at the back, and its plug
  k.add(k.tube([[.1, .02, -.13], [.13, .0, -.19], [.16, -.09, -.2], [.11, -.17, -.185], [.05, -.13, -.18], [.05, -.2, -.175]], .0115, 11, 3), { ...M, color: (x, y, z) => Math.floor((y + 1) * 46) % 2 ? '#fff0d0' : '#e02a3c' });
  k.add(k.turn([[0, -.058], [.022, -.05], [.026, -.02], [.01, .014]], 6), { ...M, at: [.05, -.21, -.175], color: (x, y, z, nx, ny) => mix('#2a2440', '#8a86b0', wave(-.4, .9, ny)) });
  for (const s of [1, -1]) k.add(k.box(.007, .034, .012, 0), { surface: 'gold', at: [.05 + s * .01, -.276, -.175], color: '#ffe08a' });
}

// ---- the punchbowl, still full: clear above the punch, red below it
const PROF = [[-.07, .135], [-.035, .158], [.02, .186], [.06, .193], [.1, .194], [.14, .206]];
const round = (a, y, off = 0) => { let i = 0; while (i < PROF.length - 2 && y > PROF[i + 1][0]) i++; const p = PROF[i], q = PROF[i + 1], r = p[1] + (q[1] - p[1]) * (y - p[0]) / (q[0] - p[0]), t = Math.atan2(p[1] - q[1], q[0] - p[0]); return [Math.cos(a * D) * (r + off * Math.cos(t)), y + off * Math.sin(t), Math.sin(a * D) * (r + off * Math.cos(t))]; };
const LEAN = { at: [.075, .02, 0], tilt: -12 };
function bowl(k) {
  const b = bench(k, LEAN.at, LEAN.tilt), { mix } = k, G = { surface: 'crystal' }, N = 10, P = [], C = [], ix = [], under = [], CHIP = 1;
  const p = (a, y, r, c) => { C.push(c); return P.push([Math.cos(a * D) * r, y, Math.sin(a * D) * r]) - 1; }, core = p(0, .104, 0, '#ff6a5e');
  for (let i = 0; i < N; i++) {
    const m = i * 36 + 18, chip = i === CHIP, mid = p(m, .02, .192, '#ff8aa4'), tip = p(m, chip ? .07 : .09, .197, '#f4fbff'), low = p(m, -.06, .137, '#c81440');
    for (const s of [1, -1]) {
      const S = p(m + s * 12.5, .05, .187, '#ffe2ea'), B = p(m + s * 12.5, -.035, .156, '#ff4a6c'), L = p(m + s * 18, -.06, .128, '#7a0626'), V = p(m + s * 18, .02, .168, '#b00c38'), U = p(m + s * 18, .098, .184, '#7fa6e6');
      const lip = p(m, chip ? .07 : .158, chip ? .196 : .216, '#ffffff'), e = p(m + s * 18, chip ? .122 : .13, .2, '#cfe4ff'), n = p(m + s * 9, chip ? .092 : .15, chip ? .196 : .212, '#ffffff');
      ix.push(mid, B, S, mid, S, tip, mid, low, B, low, L, B, B, L, V, B, V, S, S, V, U, S, U, tip); if (chip) ix.push(U, e, n); else ix.push(tip, U, n, tip, n, lip, U, e, n);
      const d = p(m, chip ? .078 : .14, .186, '#a8c4f0'), f = p(m + s * 18, .115, .182, '#7f9fdc'), w = p(m, .098, .18, '#a00826'), x = p(m + s * 18, .098, .176, '#a00826');
      under.push(lip, n, d, n, d, f, n, e, f, d, f, w, w, f, x, w, x, core);
    }
  }
  b.shape(P, ix, C, G, c => [0, c[1] - .01, 0], true); b.shape(P, under, C, G, c => [c[0] * 3, c[1] - .2, c[2] * 3], true);
  b.put(k.turn([[.128, -.086], [.146, -.076], [.136, -.055]], 13), { surface: 'gold', color: (x, y, z, nx, ny) => mix('#b06a18', '#fff0a0', wave(-.7, .7, ny)) });
  // ---- fruit: one slice on the lip, one afloat
  const slice = (M, both) => { const t = g => g.applyMatrix4(M), O = { surface: 'paper' };
    b.put(t(new k.THREE.CylinderGeometry(.056, .056, .014, 14, 1, true)), { ...O, color: '#ff9a14' });
    for (const s of both ? [1, -1] : [1]) { const g = new k.THREE.CircleGeometry(.056, 14), q = g.attributes.position, sun = i => i ? i % 2 ? '#ffc42a' : '#fff3b8' : '#fff6cc', col = Array.from(g.index.array, sun); let i = 0; b.put(t(g.rotateX(-s * 90 * D).translate(0, s * .007, 0)), { ...O, color: () => col[i++] }); } };
  const T = k.THREE, set = (at, rot) => new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(r => r * D))), new T.Vector3(1, 1, 1));
  slice(set([Math.cos(-1.75) * .226, .172, Math.sin(-1.75) * .226], [96, 0, 0]), true); slice(set([.06, .108, .06], [6, 20, -5]));
  // ---- the ladle
  k.add(k.tube([[-.03, .1, -.02], [.0, .19, -.08], [.03, .275, -.13], [.055, .305, -.17], [.07, .285, -.2]], u => u > .99 ? .001 : .013 + .008 * wave(.7, .86, u), 7, 5), { surface: 'gold', at: LEAN.at, color: (x, y, z, nx, ny) => mix('#b06a18', '#fff6b8', wave(-.6, .6, ny)) });
  // ---- cups hung on the lip
  for (const a of [20, -52]) { const M = new T.Matrix4().makeRotationY(-a * D).setPosition(Math.cos(a * D) * .246, .03, Math.sin(a * D) * .246);
    b.put(k.turn([[.02, 0], [.043, .03], [.046, .066], [.037, .066], [0, .05]], 7).applyMatrix4(M), { ...G, color: (x, y, z, nx, ny) => ny > .75 ? '#d4123a' : mix('#6f98e0', '#ffffff', wave(-.8, .3, ny)) });
    b.put(k.ring(.026, .008, 5, 3).translate(-.026, .098, 0).applyMatrix4(M), { surface: 'gold', color: (x, y, z, nx, ny) => mix('#c07818', '#fff0a0', wave(-.7, .7, ny)) }); }
  // ---- the crack down from the chip, taped over; chain, seal, lames
  { const W = [[54, .078], [45, .05], [61, .026], [48, 0], [58, -.026], [52, -.056]], Q = [], K = [], t = []; W.forEach(([a, y], i) => { const w = [8, 6, 5.4, 4.6, 3.6, 0][i]; Q.push(round(a - w, y, .008), round(a, y, .008), round(a + w * .8, y, .008)); K.push('#1c1030', '#1c1030', '#ffffff'); });
    for (let i = 0; i < 5; i++) { const q = i * 3; for (const s of [0, 1]) t.push(q + s, q + s + 1, q + s + 3, q + s + 1, q + s + 4, q + s + 3); } b.shape(Q, t, K, { surface: 'paper' }, [0, 0, 0]); }
  b.tape(round, u => [30 + u * 46, .042 - u * .05], 6, .034, .013);
  b.chain(round, u => [134 - u * 268, -.03 + .012 * Math.cos(u * 6.28)], 11, .012);
  b.seal(round, u => [111 - u * 10, .02], 0, .02, -8);
  b.lames();
}

export default {
  id: 'sg_no_refund', name: "Pauldrons, Non-Refundable", base: 'plate_shoulders', slot: 'shoulders', cls: 'bouncer',
  note: 'The punch has set. So has the shop\u2019s position.',
  sky: 'ruby',
  icon(K) {
    const { path, line, face, oval, repeat, star, group } = K, ink = K.ink;
    const hand = (x, y, q) => 'M' + HAND.map(p => (x + (p[0] + .23) * q).toFixed(1) + ' ' + (y - (p[1] + .1) * q).toFixed(1)).join(' ') + 'Z';
    const toast = (x, y, a) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-14 22V2Q-19 -3 -16 -9Q-13 -14 0 -14Q13 -14 16 -9Q19 -3 14 2V22Z', '#b5621c', 2.8) + face('M-11 22V0Q-15.5 -4 -13 -7.5Q-10 -11 0 -11Q10 -11 13 -7.5Q15.5 -4 11 0V22Z', '#ffd27a'));
    const loop = (x, y, a, b, c, w) => line('M' + (x - a) + ' ' + y + 'a' + a + ' ' + b + ' 0 1 0 ' + 2 * a + ' 0a' + a + ' ' + b + ' 0 1 0 ' + -2 * a + ' 0', c, w);
    const chain = pts => pts.map(([x, y, a, on]) => on ? loop(x, y, 4.6, 3.2, ink, 5.4) + loop(x, y, 4.6, 3.2, '#e4ecfa', 2.4) : group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-4 -1.6H4V1.6H-4Z', '#aab6d0', 1.8))).join('');
    return group('translate(1 3.5) scale(.94)', line('M31 47L20 21Q17 13 10 17', ink, 8) + line('M31 47L20 21Q17 13 10 17', '#ffc63e', 3.8) + oval(38, 34, 11, 11, '#ff9a14', 2.8) + oval(38, 34, 8, 8, '#fff0b0', 0) + line('M38 27V41M31.5 30.5L44.5 37.5M44.5 30.5L31.5 37.5', '#ffb01e', 2) +
      // the bowl
      path('M17 81H43V87H17Z', 'gold', 2.4) + path('M6 44Q9 74 19 82H41Q51 74 54 44Z', '#e6264e', 2.8) + face('M8 52Q10 72 19 80H25Q15 66 14.5 52ZM25 52Q24 68 29 80H33Q37 68 36 52Z', '#ff8ea2') + face('M41 80Q50 72 52.5 52L47 52Q46 68 36 80Z', '#a00a34') +
      path('M4 37L10 41 15 35 21 41 27 35.5 33 41 39 35.5 45 41 50 35 56 37 54 54 48 58 42 53.5 36 58 30 53.5 24 58 18 53.5 12 58 6 54Z', '#eef6ff', 2.6) + face('M9 42L15 38 20 44 16 52 11 55 7 52ZM28 40L33 43.5 32 53 25 55Z', '#b3cdf6') + path('M9.5 40.5Q30 34 51 40.5Q46 47 30 47Q14 47 9.5 40.5Z', '#f0284a', 2) + face('M14 40.6Q28 36.5 40 38.6Q28 40 20 43Z', '#ff8a86') +
      line('M15 56L20 63 14 68 19 75', '#2c0a20', 2.6) +
      // the toaster
      toast(75, 27, 5) + toast(66, 30, -3) + path(hand(66.4, 30.5, 11.5), '#8a3c10', 0, '#8a3c10') + path('M90 55H97V62H90Z', '#ff3a4c', 2.4) + path('M46 83V62Q46 46 62 46H78Q93 46 93 62V83Z', '#23c49e', 3) + face('M49 66V62Q49 49 62 49H78Q86 49 89 55Q76 52 65 54Q53 56 49 66Z', '#a9ffe4') + face('M91.5 64V81H76Q90 78 91.5 64Z', '#0b7a68') +
      path('M54 44.5H86V49.5H54Z', 'gold', 2.4) + path('M78 47.5L94 66 92 77 69.5 48.5Z', '#e8b06a', 2) + path('M42 81H97V88.5H42Z', 'gold', 2.8) +
      // chained, and refused
      chain([[8, 60, 60, 0], [13, 66, 0, 1], [21, 69.5, 18, 0], [28.5, 71.5, 0, 1]]) + chain([[91, 69, -50, 0], [85, 74, 0, 1], [77, 75.5, -8, 0], [70, 75.5, 0, 1]]) +
      oval(49, 72, 17, 17, '#ee2438', 3) + loop(49, 72, 13.4, 13.4, '#fff3dc', 2) + face('M36 67Q40 58 49 58Q57 58 61.5 65Q55 61.500 48 62Q41 62.500 36 67Z', '#ff7a66') + path(hand(49.6, 72.5, 11.5), '#fffaf0', .8, '#7d0a20')) + star(91, 14, .6);
  },
  wear: [
    { on: 'upperarm_L', single: true, build(k) { toaster(k); const up = new k.THREE.Vector3(0, 1, 0).applyAxisAngle(new k.THREE.Vector3(0, 0, 1), SET.tilt * D);
      return { pivot: SET.at, animate({ t, walk, power, pivot }) { const u = t / 5.5 % 1, hop = wave(.7, .73, u) * (1 - wave(.8, .97, u)) * .3 + .02 * walk * Math.abs(Math.sin(t * 9)); pivot.position.addScaledVector(up, .085 * Math.max(hop, wave(0, .5, power)) + .002 * Math.sin(t * 40) * wave(.55, .7, u) * (1 - wave(.7, .72, u))); } }; } },
    { on: 'upperarm_L', single: 'right', build(k) { bowl(k); return {}; } },
  ],
};
