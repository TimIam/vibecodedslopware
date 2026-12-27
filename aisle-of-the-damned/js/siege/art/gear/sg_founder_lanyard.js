// The Founder's Own Lanyard: the first staff badge, from when the staff was one man. It is his whole shop, thick gold with the awning out
// and him at the window. The door bell and the key hang under it. On a blow he lifts his hat, because one does.
import { lie, useThree } from './sg_past_pearls.js';
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = [0, .07, .232], W = .071, H = .084, HAT = [0, C[1] + .0135, C[2] + .026], RING = [0, C[1] - H - .004, C[2] + .012];

// ---- the strap: broad, woven, down from the shoulders to the clasp
function strap(k) {
  const T = k.THREE, { mix } = k, pos = [], col = [], V = (x, y, z) => new T.Vector3(x, y, z);
  const quad = (a, b, c, d, n, q) => { if (b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < 0) [b, d] = [d, b]; for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); col.push(new T.Color(q)); } };
  const path = new T.CatmullRomCurve3([V(0, .31, -.125), V(.075, .312, -.095), V(.122, .31, -.02), V(.134, .3, .066), V(.116, .264, .164), V(.072, .22, .23), V(.012, .172, .244)]), N = 13;
  const row = i => {
    const u = i / N, p = path.getPointAt(u), t = path.getTangentAt(u), out = V(p.x * .8, .1 + .6 * wave(.2, .0, p.z), p.z + .02).normalize(), e = t.clone().cross(out).normalize(), n = e.clone().cross(t).normalize(); if (n.dot(out) < 0) n.negate(); if (e.x * p.x + e.z * p.z < 0 || i === 0) e.negate();
    return { p, e, n };
  }, rows = Array.from({ length: N + 1 }, (_, i) => row(i));
  for (let i = 1; i <= N; i++) if (rows[i].e.dot(rows[i - 1].e) < 0) rows[i].e.negate();
  const half = .026;
  for (const s of [1, -1]) for (let i = 0; i < N; i++) {
    const P = (r, v, h = 0) => { const q = r.p.clone().addScaledVector(r.e, v * half).addScaledVector(r.n, h); q.x *= s; return q; }, a = rows[i], b = rows[i + 1], n = V((a.n.x + b.n.x) * s, a.n.y + b.n.y, a.n.z + b.n.z), lit = .35 + .5 * wave(-.05, .22, a.p.z), wine = mix('#7a0a30', '#d4214e', lit);
    quad(P(a, -1), P(a, -.62), P(b, -.62), P(b, -1), n, '#ffd35a'); quad(P(a, .62), P(a, 1), P(b, 1), P(b, .62), n, '#ffd35a');
    quad(P(a, -.62), P(a, .62), P(b, .62), P(b, -.62), n, i % 2 ? wine : mix(wine, '#5c0626', .35));
    quad(P(a, -1), P(a, 1), P(b, 1), P(b, -1), n.clone().negate(), '#6a1232');
    if (i > 3 && i % 2) { const m = (q, r) => P(a, q, .003).lerp(P(b, q, .003), r); quad(m(0, .02), m(.44, .5), m(0, .98), m(-.44, .5), n, '#fff0c8'); }      // woven diamonds
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); let i = 0; k.add(g, { surface: 'cloth', color: () => col[i++] });
}

function badge(k) {
  const T = k.THREE, { mix } = k, [cx, cy, cz] = C, V = (x, y, z) => new T.Vector3(x, y, z);
  const brass = (x, y, z, nx, ny, nz) => mix(mix('#9c4614', '#ffc93a', .48 + .42 * ny + .22 * nz), '#fff8cc', .75 * wave(.35, 1, ny) + .12 * Math.max(0, nz)), GOLD = { surface: 'gold', color: brass }, P = {};
  // the frame, thick, round shoulders, open at the front
  const ring = (w, h, c, z) => [[w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h]].map(([x, y]) => [cx + x, cy + y, cz + z]);
  const loops = [ring(W - .006, H - .006, .018, -.008), ring(W, H, .018, .002), ring(W, H, .018, .022), ring(W - .008, H - .008, .014, .031), ring(W - .017, H - .017, .009, .026), ring(W - .019, H - .019, .008, .004)], p = [];
  for (let r = 0; r < loops.length - 1; r++) for (let i = 0; i < 8; i++) { const a = loops[r][i], b = loops[r][(i + 1) % 8], c = loops[r + 1][(i + 1) % 8], d = loops[r + 1][i]; p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  for (let i = 1; i < 7; i++) p.push(...loops[0][0], ...loops[0][i + 1], ...loops[0][i]);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, GOLD);
  // the clasp: where both ends of the strap go in
  k.add(k.box(.05, .03, .03, .006), { ...GOLD, at: [0, cy + H + .027, cz + .012] });
  // him: sky behind, a white coat, burgundy tie, a face, that moustache
  const flat = (pts, z, color) => { const s = new T.ShapeGeometry(new T.Shape(pts.map(q => new T.Vector2(q[0], q[1])))); k.add(s, { ...P, at: [cx, cy, cz + z], color }); };
  flat([[-.054, -.068], [.054, -.068], [.054, .068], [-.054, .068]], .005, (x, y) => mix('#1f7fe0', '#a4ecff', wave(cy + .05, cy - .03, y)));
  const HY = cy - .014, HZ = cz + .02;
  k.add(new T.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), { ...P, at: [cx, cy - .0665, cz + .014], scale: [.05, .035, .02], color: (x, y, z, nx, ny) => mix('#bfa58c', '#fffbea', .55 + .5 * ny) });
  k.add(k.ball(1, 8, 6), { ...P, at: [cx, HY, HZ], scale: [.0315, .036, .024], color: (x, y, z, nx, ny, nz) => mix(mix('#c8623c', '#ffcb9c', .5 + .4 * ny + .25 * nz), '#ff7a5c', .6 * wave(.0165, .006, Math.hypot(Math.abs(x) - .02, y - HY + .008))) });
  for (const s of [1, -1]) {
    k.add(k.gem(1), { ...P, at: [cx + s * .0165, HY - .013, HZ + .024], rot: [0, 0, -s * 16], scale: [.0195, .0095, .008], color: (x, y) => mix('#3a1410', '#a8542a', wave(HY - .02, HY - .002, y)) });
    k.add(k.gem(1), { ...P, at: [cx + s * .034, HY - .004, HZ + .014], rot: [0, 0, s * 38], scale: [.009, .005, .005], color: '#8a4020' });      // the curled ends
    k.add(k.gem(1), { ...P, at: [cx + s * .0115, HY + .0095, HZ + .0225], scale: [.0042, .0062, .004], color: '#1c0f2a' });
    k.add(k.gem(1), { ...P, at: [cx + s * .011, cy - .056, cz + .034], scale: [.012, .0085, .006], color: '#c8143c' });
  }
  k.add(k.gem(1), { ...P, at: [cx, HY + .0005, HZ + .027], scale: [.0065, .0075, .008], color: '#ffa27c' });
  // the awning: five stripes, a scallop on each
  const s = [], sc = [], T0 = cy + H + .014, Y1 = cy + H - .014, ZT = cz + .012, ZB = cz + .064, w0 = W + .004, w1 = W + .016, tri = (a, b, c, q) => { s.push(...a, ...b, ...c); sc.push(q, q, q); };
  for (let i = 0; i < 5; i++) {
    const a = -1 + i * .4, b = a + .4, m = a + .2, q = i % 2 ? '#fff4da' : '#d0163f', lo = i % 2 ? '#f2cf9a' : '#a00c34', A = [a * w0, T0, ZT], B = [b * w0, T0, ZT], E = [a * w1, Y1, ZB], F = [b * w1, Y1, ZB], G = [(a + .06) * w1, Y1 - .012, ZB], I = [(b - .06) * w1, Y1 - .012, ZB], J = [m * w1, Y1 - .017, ZB];
    tri(A, E, F, q); tri(A, F, B, q); tri(E, G, I, lo); tri(E, I, F, lo); tri(G, J, I, lo);
  }
  for (const e of [1, -1]) { const a = [e * w0, T0, ZT], b = [e * w1, Y1, ZB], c = [e * W, Y1 - .006, cz + .012]; e > 0 ? tri(b, c, a, '#a00c34') : tri(a, c, b, '#a00c34'); }
  tri([-w0, T0, ZT], [w0, T0, ZT], [w0 * .9, T0 - .004, cz - .006], '#a00c34'); tri([-w0, T0, ZT], [w0 * .9, T0 - .004, cz - .006], [-w0 * .9, T0 - .004, cz - .006], '#a00c34');
  tri([w1, Y1, ZB], [-w1, Y1, ZB], [-W, Y1 + .01, cz + .02], '#6a0a2c'); tri([w1, Y1, ZB], [-W, Y1 + .01, cz + .02], [W, Y1 + .01, cz + .02], '#6a0a2c');
  const ag = new T.BufferGeometry(); ag.setAttribute('position', new T.Float32BufferAttribute(s, 3)); ag.computeVertexNormals(); let j = 0; k.add(ag, { ...P, color: () => sc[j++] });

  // ---- what moves. His boater
  k.add(k.turn([[.0, -.002], [.041, -.001], [.041, .004], [.026, .005], [.026, .015], [.025, .023], [0, .025]], 9), { part: 'motion', surface: 'canvas', at: HAT, rot: [10, 0, 0], scale: [1, 1, .8], color: (x, y, z, nx, ny) => { const h = y - HAT[1] + (z - HAT[2]) * .18, q = Math.hypot(x, (z - HAT[2]) / .8); return q < .03 && h > .003 && h < .018 ? '#c8143c' : mix('#d99a3c', '#fff0b8', .5 + .5 * ny); } });
  // the bell and the key
  const M = { ...GOLD, part: 'motion' }, [rx, ry, rz] = RING;
  k.add(k.tube([[rx + .03, ry + .008, rz], [rx + .03, ry - .008, rz], [rx + .03, ry - .02, rz]], .0035, 2, 4), M);
  k.add(k.turn([[.027, 0], [.0285, .005], [.0195, .014], [.0165, .03], [.009, .039], [0, .041]], 9), { ...M, at: [rx + .03, ry - .055, rz] });
  k.add(k.gem(.0095), { ...M, at: [rx + .03, ry - .059, rz], color: '#b5601c' });
  k.add(k.ring(.0145, .0052, 8, 4), { ...M, at: [rx - .03, ry - .01, rz] }); k.add(k.rod(.0055, .05, 5), { ...M, at: [rx - .03, ry - .047, rz] });
  for (const [y, l] of [[-.052, .015], [-.066, .019]]) k.add(new T.BoxGeometry(l, .009, .009), { ...M, at: [rx - .03 - l / 2, ry + y, rz] });
}

export default {
  id: 'sg_founder_lanyard', name: "The Founder's Own Lanyard", base: 'neck', slot: 'neck', cls: 'greeter',
  note: 'Employee of the month. There was only the one.',
  sky: 'ember',
  icon(K) {
    const { path, line, face, oval, group, repeat, mirror, star, ink } = K;
    return group('translate(7 6) scale(.86)', mirror(path('M6 2 H22 L52 27 47 36Z', 'gold', 3) + path('M11 4 H18 L50 30 47 33Z', '#c4123e', 1) + face('M20 9 25 10 25 15 20 14ZM30 17 35 18 35 23 30 22Z', '#fff0c8')) +
      // the bell and the key
      line('M66 82V88', ink, 5) + path('M57 95 Q61 92 61 87 Q62 82 66 82 Q70 82 71 87 Q71 92 75 95 L74 98 H58Z', 'gold', 2.6) +
      oval(35, 86, 5.4, 5.4, 'gold', 2.6) + oval(35, 86, 1.8, 1.8, '#4a1220', 1) + path('M33 91 H37.4 V99 H27 V95.6 H33Z', 'gold', 2.2) +
      // the shop
      path('M27 36 H73 L77 41 V77 L71 83 H29 L23 77 V41Z', 'gold', 3.2) + path('M31 42 H69 V72 L66 75 H34 L31 72Z', '#48b4f8', 2.6) + face('M31 60 H69 V72 L66 75 H34 L31 72Z', '#a8ecff') +
      // him
      path('M34 75 Q36 66 50 66 Q64 66 66 75Z', '#fffbea', 2) + path('M50 71 43 67 V75Z M50 71 57 67 V75Z', '#e01c44', 1.6) +
      path('M39 55 Q39 47 50 47 Q61 47 61 55 Q61 68 50 68 Q39 68 39 55Z', '#ffc496', 2.4) + oval(45, 55, 1.7, 2.3, ink, 0) + oval(55, 55, 1.7, 2.3, ink, 0) +
      path('M50 58.5 Q43 57 39 61 Q36 63 34 60 Q35 67.5 42 67 Q48 66.500 50 62.5 Q52 66.500 58 67 Q65 67.5 66 60 Q64 63 61 61 Q57 57 50 58.5Z', '#7a3416', 2) +
      // the awning
      repeat(5, i => path('M' + (26 + i * 9.6) + ' 29 H' + (35.6 + i * 9.6) + ' L' + (30 + i * 13.4 - i * .6) + ' 45 Q' + (24 + i * 12.8) + ' 51.500 ' + (17.4 + i * 12.8) + ' 45Z', i % 2 ? '#fff4da' : '#e01c44', 2.4)) +
      path('M42 23 H58 V31 H42Z', 'gold', 2.6) + line('M45 26H54', '#fff8d0', 1.6)) + star(86, 47, .8) + star(14, 62, .6);
  },
  wear: [
    { on: 'chest', build(k) { useThree(k.THREE); strap(k); return { animate({ pivot }) { lie(pivot); } }; } },
    { on: 'chest', build(k) { useThree(k.THREE); badge(k); const V = new k.THREE.Vector3(); return { pivot: RING, animate({ t, walk, hit, power, pivot }) {
      lie(pivot, { pendant: true });
      const [hat, bell] = pivot.children; if (!hat || !bell) return;
      const nod = wave(.9, 1, Math.sin(t * .9)) * (1 - power), up = Math.max(power, nod * .35);      // now and then for passers-by, properly on a blow
      hat.rotation.set(-.1 * up, 0, -.5 * up); V.set(...HAT).applyEuler(hat.rotation); hat.position.set(HAT[0] - V.x + .016 * up - RING[0], HAT[1] - V.y + .018 * up - RING[1], HAT[2] - V.z + .05 * up - RING[2]);
      bell.rotation.set(0, 0, 0); bell.position.set(-RING[0], -RING[1], -RING[2]); const a = .07 * Math.sin(t * 2.3) + walk * .16 * Math.sin(t * 9) + power * .35 * Math.sin(t * 26); bell.rotation.z = a; V.set(...RING).applyEuler(bell.rotation); bell.position.set(-V.x, -V.y, -V.z);
    } }; } },
  ],
};
