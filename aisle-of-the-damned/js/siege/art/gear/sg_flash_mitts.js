// Lord Broiler's own oven mitts: quilted, charred, thumbs up. The heat never left the stitching, and one thumb is still alight.
// Hand: the haft runs along Z through FIST, so the mitt is a quilted roll about that line, open at both ends; the thumb stands on the
// wrist side of it. Forearm: a flared cuff, lower at the crook of the elbow, with a steel plate vented like an oven door.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, TAU = Math.PI * 2;
const SEAM = '#ff8a1c', CLOTH = { surface: 'cloth', glow: .55 }, STEEL = { surface: 'iron' };

function tailor(k) {
  const T = k.THREE;
  // vertices with a colour each
  const sew = (P, C, ix, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); let n = 0; k.add(g, { ...o, color: () => C[ix[n++]] }); };
  const lift = (f, u, v, h) => { const e = .01, n = unit(cross(sub(f(u + e, v), f(u - e, v)), sub(f(u, v + e), f(u, v - e)))), p = f(u, v); return p.map((q, i) => q + n[i] * h); };      // f must run so that n points out
  // diamonds round a closed surface f(u 0..1, v 0..1): stitching sunk and hot, pads puffed up
  function quilt(f, nu, nv, puff, paint, o, under = () => false) {
    const P = [], C = [], ix = [], at = new Map(), ember = new T.Color(SEAM);
    const corner = (i, j) => { const key = ((i + nu) % nu) + ',' + j; if (!at.has(key)) { at.set(key, P.length); P.push(lift(f, i / nu, j / nv, -.002)); C.push(paint(i / nu, j / nv, 0).lerp(ember, j % nv ? 1 : .22)); } return at.get(key); };
    for (let j = 0; j <= nv; j++) for (let i = j % 2; i < nu; i += 2) {
      const ring = [[i + 1, j], [i, Math.min(nv, j + 1)], [i - 1, j], [i, Math.max(0, j - 1)]], c = ring.map(q => corner(...q)), n0 = P.length, m = (j + (j === 0 ? .3 : j === nv ? -.3 : 0)) / nv;
      if (under(i, j)) { for (const q of c) { P.push(P[q]); C.push(paint(i / nu, m, .3)); } ix.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); continue; }      // a plate covers this one
      for (const [a, b] of ring) { const u = (i + (a - i) * .74) / nu, v = m + (b / nv - m) * .74; P.push(lift(f, u, v, puff * .62)); C.push(paint(u, v, .35)); }
      P.push(lift(f, i / nu, m, puff)); C.push(paint(i / nu, m, 1));
      for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; ix.push(c[q], c[r], n0 + q, n0 + q, c[r], n0 + r, n0 + q, n0 + r, n0 + 4); }
    }
    sew(P, C, ix, o);
  }
  // a plate that follows f, h proud of it, its edge turned down
  function shell(f, [u0, u1], [v0, v1], nu, nv, h, paint, o, shape = (a, b) => [a, b], skirt = true) {
    const P = [], C = [], ix = [], W = nu + 1, put = (a, b, up) => { const [s, t] = shape(a, b); P.push(lift(f, u0 + (u1 - u0) * s, v0 + (v1 - v0) * t, up)); C.push(paint(s, t, up === h ? 1 : 0)); return P.length - 1; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) put(i / nu, j / nv, h);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; ix.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    if (!skirt) return sew(P, C, ix, o);
    const edge = []; for (let i = 0; i < nu; i++) edge.push([i, 0]); for (let j = 0; j < nv; j++) edge.push([nu, j]); for (let i = nu; i > 0; i--) edge.push([i, nv]); for (let j = nv; j > 0; j--) edge.push([0, j]);
    const hi = edge.map(([i, j]) => put(i / nu, j / nv, h)), lo = edge.map(([i, j]) => put(i / nu, j / nv, -.004));
    edge.forEach((_, q) => { const r = (q + 1) % edge.length; ix.push(hi[q], lo[q], hi[r], hi[r], lo[q], lo[r]); });
    sew(P, C, ix, o);
  }
  // rings of points sewn into a tube; first and last stay open
  function rings(list, paint, o, closed = true) {
    const n = list[0].length, P = list.flat(), C = [], ix = []; list.forEach((r, j) => r.forEach((p, i) => C.push(paint(j, i / n, p))));
    for (let j = 0; j < list.length - 1; j++) for (let i = 0; i < (closed ? n : n - 1); i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); }
    sew(P, C, ix, o);
  }
  return { quilt, shell, rings };
}
const steel = (k, s, t, top) => k.mix(k.mix('#55617c', '#e6eefc', wave(0, 1, t * .75 + .25 * s)), '#fff6e0', top ? 0 : .5);

// ---- the cuff
const rimY = a => -.062 - .034 * Math.max(0, Math.sin(a)) + .014 * Math.max(0, -Math.sin(a));
const cuffAt = (u, v) => { const a = u * TAU, t = wave(0, 1, v), R = .138 - .037 * t + .006 * Math.sin(v * Math.PI), y0 = rimY(a); return [R * Math.cos(a), y0 + (-.248 - y0) * v, R * Math.sin(a)]; };
function cuff(k) {
  const { quilt, shell, rings } = tailor(k), { mix } = k;
  const red = (u, v, up) => mix(mix('#4d0a14', '#d92a2c', up), '#2a0d14', .55 * wave(.55, 1.05, v) * (1 - .4 * up));
  quilt(cuffAt, 8, 3, .02, red, CLOTH, (i, j) => j === 2 && i === 2);
  // the bound edge, and the dark inside
  const N = 10, ring = (dr, dy) => Array.from({ length: N }, (_, i) => { const a = i / N * TAU, r = .136 + dr; return [r * Math.cos(a), rimY(a) + dy, r * Math.sin(a)]; });
  rings([ring(-.05, -.09), ring(-.014, .008), ring(.002, .02), ring(.018, .004), ring(.002, -.026)], j => ['#140508', '#5a2c16', '#e8bf7c', '#d9a65c', '#5a1a14'][j], CLOTH);
  // the strap at the wrist
  k.add(k.turn([[.09, -.262], [.112, -.254], [.112, -.226], [.1, -.214]], 8), { ...STEEL, color: (x, y) => mix('#2e2b3e', '#7c86a4', wave(-.258, -.218, y)) });
  // the oven-door plate
  const A = [.03, .30];
  shell(cuffAt, A, [.2, .84], 3, 2, .034, (s, t, up) => steel(k, s, 1 - t, up), STEEL, (a, b) => [.5 + (a - .5) * (1 - .3 * b), b]);
  for (const t of [.34, .5, .66]) shell(cuffAt, [.03 + .27 * .2, .03 + .27 * .8], [t - .04, t + .04], 3, 1, .043, a => mix('#ffdc5a', '#ff8a1c', Math.abs(a - .5) * 2), CLOTH, undefined, false);
  // and the loop it hangs by
  k.add(k.ring(.03, .01, 7, 3), { ...STEEL, at: [.02, -.03, -.146], rot: [10, 20, 0], color: '#ffc75a' });
}

// ---- the mitt
const FIST = [0, -.055];
const fistAt = (u, v) => { const a = -u * TAU, q = v * 2 - 1, r = .36 + .64 * Math.max(0, 1 - Math.abs(q) ** 2.8) ** .5; return [FIST[0] + .1 * r * Math.cos(a), FIST[1] + .096 * r * Math.sin(a), -.1 * q]; };
function mitt(k) {
  const { quilt, shell, rings } = tailor(k), { mix } = k;
  quilt(fistAt, 8, 4, .014, (u, v, up) => { const y = fistAt(u, v)[1]; return mix(mix('#4d0a14', '#d92a2c', up), '#2a0d14', .6 * wave(-.03, -.15, y)); }, CLOTH, (i, j) => j > 0 && j < 4 && i < 3);
  for (const s of [1, -1]) k.add(k.turn([[0, 0], [.036, 0]], 6), { ...CLOTH, at: [0, FIST[1], s * .092], rot: [s * -90, 0, 0], color: '#1c0609' });
  // the thumb, up beside the haft, burnt at the tip
  k.add(k.tube([[-.014, -.02, .05], [-.026, .008, .105], [-.028, .032, .165], [-.016, .05, .235]], u => (.046 + .008 * Math.sin(u * 5)) * Math.max(0, 1 - Math.max(0, (u - .62) / .38) ** 2.6) ** .5 + .001 * (1 - u), 6, 6), { ...CLOTH, color: (x, y, z) => z > .222 ? mix('#d23a0a', '#ff9a2a', wave(.222, .235, z)) : mix(mix('#8c1420', '#e2312e', wave(.07, .12, z)), '#1a090e', wave(.15, .185, z)) });
  // steel over the back of the hand and the knuckles
  for (const [a, b, h] of [[.92, 1.07, .024], [.04, .2, .019], [.17, .32, .014]]) shell(fistAt, [a, b], [.2, .8], 1, 3, h, (s, t, up) => mix(mix('#4b5672', '#eef4ff', 1 - s), '#fff6e0', up ? 0 : .5), STEEL);
}

// ---- what is still alight: it burns straight up, whichever way the thumb points
const TIP = [-.016, .05, .228];
function flame(k) {
  const M = { part: 'motion', glow: 1.5 }, hot = (x, y) => k.mix(k.mix('#fff2a0', '#ffb01e', wave(-.01, .035, y)), '#ff4a10', wave(.03, .1, y));
  k.add(k.tube([[0, -.02, 0], [.006, .015, 0], [-.006, .055, 0], [.01, .11, 0]], u => .03 * Math.sin(Math.PI * Math.min(1, .16 + u * .84)) ** .8 + .001, 6, 6), { ...M, at: TIP, color: (x, y) => hot(x, y - TIP[1]) });
}

export default {
  id: 'sg_flash_mitts', name: "Mitts of the Flashpoint", base: 'plate_hands', slot: 'hands', cls: 'bouncer',
  note: 'Thumbs up. One of them is still on fire.',
  sky: 'sun',
  icon: K => {
    const { path, line, face, group } = K, mitt = lit =>
      // the thumb, the quilted mitt, the cuff, its vented plate, the strap at the wrist
      path('M36 62 Q13 58 7 40 Q3 25 13 22 Q24 20 28 33 Q31 41 42 40 Z', '#d3222a', 2.6) + face('M8 41 Q3 25 13 22 Q24 20 28 33 Q16 31 8 41Z', '#2a0a12') + line('M11 34 Q10 27 15 26', '#ff8a1c', 2.2) +
      path('M31 64 Q24 38 31 23 Q38 3 55 3 Q74 4 76 26 Q77 46 70 64Z', '#dc2a2e', 2.8) + face('M66 8 Q76 15 76 28 Q76 48 70 64 H61 Q71 36 66 8Z', '#8c1420') + face('M35 24 Q39 10 51 8 Q43 15 42 27Z', '#ff7d5e') +
      line('M28 42 58 4 M34 62 74 17 M56 63 75 43 M71 60 31 25 M49 62 28 40 M75 38 43 8', '#ff9f2a', 2.8) +
      path('M29 64 Q50 58 72 64 L80 88 Q51 96 21 88Z', '#b71d28', 2.8) + face('M65 62 L72 64 80 88 70 91Z', '#6d0f1e') + line('M28 70 24 86 M73 70 77 86', '#ff9f2a', 2.8) +
      path('M36 68 Q50 64 65 68 L68 86 Q51 90 33 86Z', 'steel', 2.2) + line('M41 73 Q51 70 60 73 M40 78.5 Q51 75.5 61 78.5 M39 84 Q51 81 62 84', '#6b1408', 4) + line('M41 73 Q51 70 60 73 M40 78.5 Q51 75.5 61 78.5 M39 84 Q51 81 62 84', '#ffd23e', 2.4) +
      path('M28 56 Q50 50 73 56 L74 65 Q50 59 27 65Z', 'ink', 2.4) + line('M31 58.5 Q50 53 70 58.5', '#8fa0c8', 1.6) +
      path('M17 85 Q50 94 83 85 L85 93 Q50 103 15 93Z', '#f6d39a', 2.4) + line('M21 89 Q50 97 79 89', '#fff6dc', 1.4) +
      (lit ? path('M10 27 Q-5 19 4 6 Q6 12 10 11 Q7 1 17 -7 Q16 3 23 9 Q30 19 20 27 Q15 30 10 27Z', '#ff5a10', 2.4) + face('M12 26 Q4 19 11 13 Q14 16 15 7 Q23 17 18 24 Q16 27 12 26Z', '#ffe46a') : '');
    return group('translate(99 8) scale(-.7 .7) rotate(-14 50 50)', mitt(false)) + group('translate(4 11) scale(.86) rotate(-5 50 50)', mitt(true));
  },
  wear: [
    { on: 'forearm_L', build(k) { cuff(k); return {}; } },
    { on: 'hand_L', build(k) { mitt(k); return {}; } },
    { on: 'hand_L', single: true, build(k) { flame(k); const up = new k.THREE.Vector3(), Y = new k.THREE.Vector3(0, 1, 0), m = new k.THREE.Matrix4(); return { pivot: TIP, animate({ t, power, pivot }) {
      m.copy(pivot.parent.matrixWorld).invert(); up.set(0, 1, 0).transformDirection(m); up.z += .3; up.x += .1 * Math.sin(t * 5.1); up.normalize();
      pivot.quaternion.setFromUnitVectors(Y, up); const s = 1 + .1 * Math.sin(t * 13) + .06 * Math.sin(t * 21.7) + power * .45; pivot.scale.set(1.02 - .06 * Math.sin(t * 13) + power * .15, s, 1 + power * .15);
    } }; } },
  ],
};
