// The Rotisserie That Walks got down off its spit and took the Sunday joint with it. Each shoulder is a honey-glazed ham scored in
// diamonds, on a paper doily over tooled leather, with a pineapple ring for a boss. The right one keeps its shank and paper frill;
// on the left a gravy boat stands and does the basting: it tips, a fat drop swells at the lip, falls and runs in. A blow or a cast tips it hard.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const D = Math.PI / 180, HAM = { at: [.03, -.005, 0], r: [.158, .15, .165], tilt: -20 };

// a mesh from points, triangles and a colour for every point; with a middle given, every face is turned away from it
function shaper(k) {
  const T = k.THREE;
  return (P, ix, C, o = {}, mid) => {
    if (mid) for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [P[ix[i]], P[ix[i + 1]], P[ix[i + 2]]], u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (n.reduce((s, v, j) => s + v * ((a[j] + b[j] + c[j]) / 3 - mid[j]), 0) < 0) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals();
    let i = 0; k.add(g, { ...o, color: () => C[ix[i++]] });
  };
}
const quad = (ix, a, b, c, d) => ix.push(a, b, c, b, d, c);
// a point on the ham: th from the crown, ph round it (0 outward, 90 to the front), f how far out
const on = (th, ph, f = 1) => [Math.sin(th * D) * Math.cos(ph * D) * HAM.r[0] * f, Math.cos(th * D) * HAM.r[1] * f, Math.sin(th * D) * Math.sin(ph * D) * HAM.r[2] * f];

function ham(k) {
  const shape = shaper(k), { mix } = k, put = { at: HAM.at, rot: [0, 0, HAM.tilt] }, GLAZE = { surface: 'wax', ...put };
  // ---- the crust: every diamond is a little cushion, dark in the cuts
  { const N = 9, TH = [20, 38, 56, 74, 91, 107], R = TH.length - 1, P = [], C = [], ix = [], id = (r, i) => r * N + (i % N + N) % N, ang = (r, i) => (i + r % 2 / 2) / N * 360;
    for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) { P.push(on(TH[r], ang(r, i))); C.push(mix('#b4430c', '#74200a', wave(60, 105, TH[r]))); }
    for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) {
      const m = P.length, l = id(r, i), q = id(r, i + 1), j = r % 2 ? i + 1 : i, th = TH[r]; P.push(on(th, ang(r, i + .5), [.95, 1.03, 1.1, 1.1, 1.1, 1.03][r])); C.push(mix(mix('#fff09a', '#ffc23a', wave(35, 80, th)), '#f07a18', wave(85, 108, th)));
      if (r > 0) ix.push(m, l, id(r - 1, j), m, id(r - 1, j), q); if (r < R) ix.push(m, l, id(r + 1, j), m, id(r + 1, j), q);
    }
    for (const r of [2, 3]) for (let i = 0; i < N; i++) { const a = ang(r, i + .5), q = P.length; P.push(on(TH[r] - 5, a, 1.06), on(TH[r], a + 5.5, 1.06), on(TH[r] + 5, a, 1.06), on(TH[r], a - 5.5, 1.06), on(TH[r], a, 1.19)); C.push('#3a1208', '#3a1208', '#3a1208', '#3a1208', '#7a3a1c'); for (let j = 0; j < 4; j++) ix.push(q + j, q + (j + 1) % 4, q + 4); }
    shape(P, ix, C, GLAZE, [0, 0, 0]); }
  // ---- gravy over the crown, running down between the diamonds
  { const LEN = [70, 92, 58, 80, 62, 76], P = [on(0, 0, 1.17)], C = ['#8a3510'], ix = [], n = LEN.length * 4;
    for (let i = 0; i < n; i++) { const L = LEN[i >> 2], j = i % 4, th = [40, L - 11, L, L - 11][j], ph = ((i >> 2) + [-.5, -.17, 0, .17][j]) / LEN.length * 360 + 62;
      P.push(on(th * .6, ph, 1.165), on(th - 3, ph, j ? 1.2 : 1.14), on(th + 2.5, ph, 1.04)); C.push('#702408', j === 2 ? '#b85018' : '#6a2008', '#2a0a06'); }
    for (let i = 0; i < n; i++) { const a = 1 + i * 3, b = 1 + (i + 1) % n * 3; ix.push(0, a, b); quad(ix, a, a + 1, b, b + 1); quad(ix, a + 1, a + 2, b + 1, b + 2); }
    shape(P, ix, C, GLAZE, [0, 0, 0]); }
  // ---- the paper doily under it, pleated, dark behind
  for (const under of [0, 1]) { const n = 26, P = [], C = [], ix = [];
    for (let i = 0; i < n; i++) { const a = i / n * 360, z = i % 2, d = under ? -.007 : 0, q = (f, y) => [Math.cos(a * D) * HAM.r[0] * f, y + d, Math.sin(a * D) * HAM.r[2] * f]; P.push(q(.86, -.03), q(z ? 1.36 : 1.2, z ? -.048 : -.078)); C.push(under ? '#6a4a5a' : '#c9b2b4', under ? '#a08a98' : z ? '#ffffff' : '#e2cfd0'); }
    for (let i = 0; i < n; i++) { const a = i * 2, b = (i + 1) % n * 2; quad(ix, a, a + 1, b, b + 1); }
    shape(P, ix, C, { surface: 'leather', ...put }, [0, under ? 9 : -9, 0]); }
  // ---- the leather it hangs on: five tongues, gold at the edge
  for (let f = 0; f < 5; f++) { const a = (f - 2) * 42, P = [], C = [], ix = [], long = [.135, .175, .19, .175, .135][f];
    const at = (u, v, d) => { const an = (a + u * 24) * D, r = .137 + .034 * v + d + (f % 2 ? .008 : 0); return [Math.cos(an) * r * .97, -.035 - v * long, Math.sin(an) * r]; };
    const edge = [[-1, 0], [-1, .6], [-.62, .88], [0, 1], [.62, .88], [1, .6], [1, 0]], add = (l, c) => l.forEach(q => { P.push(at(...q)); C.push(typeof c === 'function' ? c(q[1]) : c); });
    const inner = edge.map(([u, v]) => [u * .72, v * .86, .003]), field = v => mix('#0a5a66', '#22c4b0', v);
    add(edge.map(([u, v]) => [u, v, 0]), '#d98a1e'); add(inner, '#ffe27a'); add(inner, field); add([[0, .42, .014]], () => '#4fe0c4'); add(edge.map(([u, v]) => [u, v, -.013]), '#1a2038');
    for (let e = 0; e < 6; e++) { quad(ix, e, e + 7, e + 1, e + 8); ix.push(21, e + 15, e + 14); quad(ix, e, e + 1, e + 22, e + 23); } ix.push(21, 14, 20);
    for (let e = 1; e < 6; e++) ix.push(22, 22 + e, 23 + e);
    shape(P, ix, C, { surface: 'leather', at: [HAM.at[0] - .008, 0, 0] }); }
  // ---- a pineapple ring and its cherry
  { const c = on(66, 58, 1.13), F = { surface: 'wax', at: [HAM.at[0] + c[0] * .96 + c[1] * .33, HAM.at[1] + c[1] * .92 - c[0] * .34, c[2]], rot: [-14, 28, 0] };
    k.add(k.ring(.047, .024, 10, 5), { ...F, color: (x, y, z, nx, ny, nz) => mix('#f58a00', '#ffdc2a', wave(-.3, .7, nz)) });
    k.add(k.ball(.03, 7, 5), { ...F, at: [F.at[0] + .006, F.at[1], F.at[2] + .012], color: (x, y, z, nx, ny) => mix('#8e0a1e', '#ff4a48', wave(-.5, .8, ny)) }); }
}

function shank(k) {
  const shape = shaper(k), { mix } = k, A = [.08, .085, 0], B = [.235, .205, -.012], U = [.79, .61, -.06];
  k.add(k.tube([A, [.155, .15, -.004], B], u => .1 - .05 * wave(0, .85, u), 4, 8), { surface: 'wax', color: (x, y, z, nx, ny) => mix(mix('#ffc648', '#e8640f', wave(.15, .24, x * .79 + y * .61)), '#7e2206', wave(.21, .3, x * .79 + y * .61) + .4 * Math.max(0, -ny)) });
  for (const [e, q, t] of [[.36, .083, 6], [.52, .07, -7]]) k.add(k.ring(q, .012, 9, 4), { surface: 'bone', at: A.map((v, i) => v + (B[i] - v) * e), rot: [0, 90, 37.7 + t], color: (x, y, z, nx, ny) => mix('#c08a52', '#fff0cc', wave(-.7, .5, ny)) });      // butcher's twine
  // the bone and its two knuckles
  k.add(k.tube([B, [.335, .282, -.018]], .028, 2, 6), { surface: 'bone', color: '#f3dcb4' });
  for (const s of [1, -1]) k.add(k.ball(.04, 7, 5), { surface: 'bone', at: [.348 - s * .019, .293 + s * .024, -.018], scale: [1, 1, .95], color: (x, y, z, nx, ny) => mix('#d9a878', '#fffbe8', wave(-.6, .5, ny)) });
  // the frill: two rings of cut paper
  const V = [-U[1], U[0], 0], W = [0, .08, 1];
  for (const [o, r, l, n] of [[-.005, .052, .062, 10], [.036, .042, .062, 10]]) for (const back of [0, 1]) { const P = [], C = [], ix = [], c = B.map((v, i) => v + U[i] * (o - .02));
    for (let i = 0; i < n; i++) for (const [h, a] of [[0, i], [1, i], [0, i + .5]]) { const q = a / n * Math.PI * 2, e = h ? r + .042 : r; P.push(c.map((v, j) => v + U[j] * h * l + (V[j] * Math.cos(q) + W[j] * Math.sin(q)) * e)); C.push(back ? h ? '#fff4f0' : '#c9a9b4' : h ? '#ffffff' : '#f0dcdc'); }
    for (let i = 0; i < n; i++) { const a = i * 3, b = (i + 1) % n * 3, t = back ? [a, a + 1, a + 2, a + 2, a + 1, b + 1, a + 2, b + 1, b] : [a, a + 2, a + 1, a + 2, b + 1, a + 1, a + 2, b, b + 1]; ix.push(...t); }
    shape(P, ix, C, { surface: 'bone' }); }
}

const LIP = [.17, .118, 0];
function boat(k) {
  const shape = shaper(k), { mix } = k, M = { part: 'motion' }, n = 14, P = [], C = [], ix = [];
  // rings from the foot up, over the rim and down to the gravy
  const L = [[.062, -.022, '#c98a1c'], [.044, .014, '#ffd45c'], [.09, .04, '#bcd6e4'], [.106, .075, '#fffdf2'], [.1, .1, '#0f9a98'], [.112, .134, '#fff3a0'], [.096, .134, '#d0901c'], [.086, .108, '#6a2208']];
  L.forEach(([r, y, c], j) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, x = Math.cos(a), up = wave(2, 5, j), spout = Math.max(0, x) ** 4 * up; P.push([x * r * (1 + .06 * up) + spout * .06, y + up * (.012 * x * x) - spout * .012, Math.sin(a) * r * .72 * (1 - .3 * Math.max(0, x) * up)]); C.push(c); } });
  for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; quad(ix, a, a + n, b, b + n); }
  const m = P.push([0, .112, 0]) - 1, last = (L.length - 1) * n; C.push('#a8480f'); for (let i = 0; i < n; i++) ix.push(m, last + (i + 1) % n, last + i);
  shape(P, ix, C, M);
  k.add(k.tube([[-.09, .12, 0], [-.145, .155, 0], [-.178, .11, 0], [-.15, .05, 0], [-.085, .055, 0]], u => .0155 + .005 * Math.sin(u * 3.14), 8, 5), { ...M, color: (x, y) => mix('#c98a1c', '#ffe07a', wave(.05, .15, y)) });
  k.add(k.turn([[0, -.04], [.018, -.033], [.024, -.017], [.015, .006], [0, .03]], 7), { part: 'motion', surface: 'wax', at: LIP, color: (x, y, z, nx, ny) => mix('#7a2a0a', '#ff9a3a', wave(-.4, .9, ny)) });
}

export default {
  id: 'sg_basting_pads', name: "Self-Basting Shoulderpads", base: 'leather_shoulders', slot: 'shoulders', cls: 'stocker',
  note: 'Serves six. Rest for twenty minutes before battle.',
  sky: 'ember',
  icon(K) {
    const { path, line, face, oval, repeat, star, group } = K, ink = K.ink;
    const tongue = (x, a, h) => group('translate(' + x + ' 6) rotate(' + a + ')', path('M-7.4 -2V' + h * .6 + 'L0 ' + h + ' 7.4 ' + h * .6 + 'V-2Z', 'gold', 2.4) + face('M-4 0V' + h * .52 + 'L0 ' + (h - 5.4) + ' 4 ' + h * .52 + 'V0Z', '#18b5a2'));
    const pad = tongue(-14.5, 9, 23) + tongue(14.5, -9, 23) + tongue(0, 0, 27) +
      path('M-24 1L-29 11 -21 10 -18.5 18 -12 12 -7 20 0 13 7 20 12 12 18.5 18 21 10 29 11 24 1Q0 -6 -24 1Z', '#fffaf2', 2.4) +
      path('M-22.5 6Q-26 -21 0 -22Q26 -21 22.5 6Q0 14 -22.5 6Z', '#ffab2c', 2.8) + face('M-20 5Q-10 -2 -2 9.5Q-12 9 -20 5ZM20 5Q12 9 4 9.5Q10 0 20.5 -4Z', '#e8620f') +
      line('M-22 -5L-7 10M-20 -14L6 10.5M-10 -20L18 7.5M4 -21L23 -4M-22 0L-8 -14M-15 8L12 -19M-2 10.5L20 -13M11 9.5L23 -3', '#a8320a', 2) +
      path('M-21.5 -9Q-19 -22 0 -22Q19 -22 21.5 -9Q22 -1 18.5 -1.5Q15 -2 15 -8Q12 -13 9.5 -8.5Q9 -4 6 -4.5Q2.5 -5 2.5 -10Q-1 -14 -4 -9.5Q-4 6 -8 6Q-12 6 -11.5 -7Q-14 -11 -16 -7Q-17 -2 -19.5 -3Q-21.5 -4 -21.5 -9Z', '#7c270c', 2.4) + line('M-15 -14Q-9 -19 1 -18.5', '#e88a4a', 2.6);
    const ring = (x, y) => oval(x, y, 8.6, 8.6, '#ffe033', 2.4) + line('M' + (x - 5.4) + ' ' + (y - 2.5) + 'Q' + (x - 3) + ' ' + (y - 6) + ' ' + (x + 1) + ' ' + (y - 6), '#fffbd0', 1.8) + oval(x, y, 4.2, 4.2, '#f0243a', 2);
    return group('translate(69.5 65) rotate(7) scale(.87)', pad) +
      group('translate(31.5 65) rotate(-5) scale(.87)',
        line('M-9 -30L-16 -47', ink, 11) + oval(-20.5, -47.5, 6, 5.6, '#fff3da', 2.6) + oval(-12, -51, 6, 5.6, '#fff3da', 2.6) + line('M-9 -30L-15.5 -45.5', '#fff3da', 6.4) +
        path('M-15 -10Q-21 -22 -14.5 -31L-5 -35Q3 -27 12 -13Z', '#ff9a22', 2.8) + face('M-15 -13Q-19 -22 -14 -29L-10 -31Q-13 -21 -8 -12Z', '#ffd45c') +
        path('M-17 -27L-24 -36 -18.5 -36 -19 -43 -13 -39 -9.5 -45.5 -6.5 -39.5 0 -43 -1 -36 5 -34.5 -3 -31Q-10 -32 -17 -27Z', '#ffffff', 2.4) + pad + ring(-1, 1.5)) +
      group('translate(65 31.5) rotate(15) scale(.93)',
        line('M-15 -8Q-27 -13 -26 -3Q-25 5 -12 5', ink, 8.4) + line('M-15 -8Q-27 -13 -26 -3Q-25 5 -12 5', '#ffc63e', 4.2) +
        path('M-7 11H7L10 18H-10Z', 'gold', 2.4) + path('M-17 -9Q-18 13 0 13.5Q15 13 26 -9Z', '#fffdf4', 2.8) + face('M-15.8 -2Q-14.5 5 -11 7.5Q4 10 14 3L18.5 -2Q0 4 -15.8 -2Z', '#18b5a2') +
        path('M-18 -9Q-10 -15 5 -14Q17 -13.5 28 -10Q18 -4 4 -4Q-11 -4 -18 -9Z', 'gold', 2.4) + face('M-13 -9.2Q-6 -12 5 -11.5Q15 -11 22 -9.5Q14 -6.5 4 -6.5Q-7 -6.5 -13 -9.2Z', '#8a2f0c')) +
      path('M90 35Q97.5 47 90 51Q82.5 47 90 35Z', '#c0541a', 2.2) + star(88, 17, .6);
  },
  wear: [
    { on: 'upperarm_L', build(k) { ham(k); return {}; } },
    { on: 'upperarm_L', single: 'right', build(k) { shank(k); return {}; } },
    { on: 'chest', at: [.396, .385, -.05], build(k) { boat(k); const v = new k.THREE.Vector3(); return { pivot: [0, 0, 0], animate({ t, walk, hit, power, pivot }) {
      const u = t / 3.6 % 1, tip = wave(.05, .4, u) * (1 - wave(.62, .85, u));
      pivot.rotation.set(0, -1, -.06 - .34 * tip * (1 - power) - power * .5 + walk * .06 * Math.sin(t * 9), 'YXZ');
      const m = pivot.children[1]; if (!m) return;      // the drop: it swells at the lip, falls straight down and is gone in the gravy (none in a blow: the ham has swung away)
      const s = Math.max(.001, wave(.2, .5, u) * (1 - wave(.64, .7, u)) * (1 - wave(0, .5, power))), f = Math.max(0, u - .52) / .13;
      m.scale.setScalar(s); m.position.set(...LIP).multiplyScalar(1 - s).add(v.set(0, -.16 * f * f, 0).applyQuaternion(pivot.quaternion.clone().invert()));
    } }; } },
  ],
};
