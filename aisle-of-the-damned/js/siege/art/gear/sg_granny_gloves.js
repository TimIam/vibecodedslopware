// Knitted by Grandmother Underfloor: fat mittens in gingham and garden green, knitted over chain, with one thumb too many. They are not
// finished: the needles are still in the cuff and click away by themselves. Lace at the elbow, a toadstool for a button.
// Hand: the haft runs along Z through FIST, so the mitten is a knitted roll about that line, open at both ends (as in sg_flash_mitts); the
// true thumb stands on the wrist side of the haft, the other one beside it, outwards.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, TAU = Math.PI * 2;
const WOOL = { surface: 'cloth' };
const out = (f, u, v) => { const e = .01; return unit(cross(sub(f(u + e, v), f(u - e, v)), sub(f(u, v + e), f(u, v - e)))); };      // f must run so that this points out
const lift = (f, u, v, h) => { const n = out(f, u, v); return f(u, v).map((q, i) => q + n[i] * h); };

function basket(k) {
  const T = k.THREE;
  const sew = (P, C, ix, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); let n = 0; k.add(g, { ...o, color: () => C[ix[n++]] }); };
  // knitting: every stitch is a V of two plump legs, its lower lip lying over the row below. round: the rows meet again at the end, and lie flat, for a fist
  function knit(f, cols, rows, puff, wool, round) {
    const P = [], C = [], ix = [], keep = v => round ? v : Math.min(1, Math.max(0, v));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (const s of [0, 1]) {
      const n = P.length, a = i + s * .5, c = wool(i, j), dark = k.mix(c, '#4a0a34', round ? .5 : .6), lit = k.mix(c, '#fff4c8', .16), tuck = j === 0 || round ? 0 : -.3;
      for (const [q, lip] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const mid = q !== s;      // the middle of the V stands proud and hangs lower
        P.push(lift(f, (a + q * .5) / cols, keep((j + (lip ? 1 : tuck) + (mid ? .26 : -.1)) / rows), round ? mid ? puff : 0 : (lip ? puff : 0) + (mid ? puff * .5 : -.001)));
        C.push(lip ? mid ? lit : c : mid ? k.mix(c, dark, .35) : dark);
      }
      ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    sew(P, C, ix, WOOL);
  }
  // rings of points sewn into a tube; first and last stay open
  function rings(list, paint, o) {
    const n = list[0].length, P = list.flat(), C = [], ix = []; list.forEach((r, j) => r.forEach((p, i) => C.push(paint(j, i, p))));
    for (let j = 0; j < list.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); }
    sew(P, C, ix, o);
  }
  return { knit, rings };
}
// a toadstool button standing on f, seen from outside
function stool(k, f, u, v, r, cap) {
  const T = k.THREE, n = new T.Vector3(...out(f, u, v)), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n), e = new T.Euler().setFromQuaternion(q), o = { ...WOOL, at: lift(f, u, v, 0), rot: [e.x, e.y, e.z].map(x => x * 180 / Math.PI) };
  const at = new T.Vector3(...o.at), high = (x, y, z) => new T.Vector3(x, y, z).sub(at).dot(n);
  k.add(k.turn([[r * .92, r * .1], [r * .84, r * .62], [0, r * .95]], 8), { ...o, color: (x, y, z) => k.mix(cap[0], cap[1], high(x, y, z) / r * 1.1) });
  const dot = (x, z, y, w, tip) => { const m = new T.CircleGeometry(r * w, 5); m.rotateX(-Math.PI / 2 + tip); m.rotateY(Math.atan2(x, z)); m.translate(x * r, y * r, z * r); k.add(m, { ...o, color: '#fffaf0' }); };
  dot(0, 0, .97, .24, 0); for (let i = 0; i < 4; i++) dot(Math.cos(i * TAU / 4 + .4) * .6, Math.sin(i * TAU / 4 + .4) * .6, .76, .19, .42);
}

// ---- the cuff
const rimY = a => -.06 - .034 * Math.max(0, Math.sin(a)) + .014 * Math.max(0, -Math.sin(a));
const cuffAt = (u, v) => { const a = u * TAU, t = wave(0, 1, v), R = .136 - .034 * t, y0 = rimY(a); return [R * Math.cos(a), y0 + (-.236 - y0) * v, R * Math.sin(a)]; };
const CLICK = lift(cuffAt, .13, .3, .02), NORMAL = out(cuffAt, .13, .3);
function cuff(k) {
  const { knit, rings } = basket(k), { mix } = k, N = 24;
  const rows = ['#ffb91e', '#2c9a38', '#ff62a0', '#2c9a38'];
  knit(cuffAt, 9, 4, .017, (i, j) => rows[j]);
  rings([0, 1].map(v => Array.from({ length: 9 }, (_, i) => cuffAt((i + .5) / 9, v))), () => '#3a1230', WOOL);      // what shows under the lips
  // lace, dark inside
  const ring = (r, dy, w = 0, wy = 0) => Array.from({ length: N }, (_, i) => { const a = i / N * TAU, s = i % 3 ? 1 : 0, R = r + w * s; return [R * Math.cos(a), rimY(a) + dy + wy * s, R * Math.sin(a)]; });
  const hem = ring(.15, .02, .03, .012), edge = i => i % 3 ? '#fffef6' : '#e9b98c';
  k.add(k.bend(k.turn([[.128, .008], [.09, -.07]], 10), p => { p.y += rimY(Math.atan2(p.z, p.x)); }), { ...WOOL, color: (x, y) => mix('#1c0a20', '#8a5a50', wave(-.12, -.05, y)) });
  rings([ring(.126, .008), hem], (j, i) => j ? edge(i) : '#f1d3a8', WOOL);
  rings([hem, ring(.136, -.02)], (j, i) => j ? '#cf9880' : edge(i), WOOL);
  // the chain it is knitted over, at the wrist
  k.add(k.turn([[.05, -.236], [.12, -.266], [.1, -.205]], 9), { surface: 'iron', color: (x, y, z) => mix('#2c3148', '#c9d6f6', wave(.07, .118, Math.hypot(x, z)) * wave(-.2, -.255, y)) });
  stool(k, cuffAt, .06, .68, .054, ['#a80f22', '#ff4a30']);
}
// two needles crossed in the last row, each a mesh of its own
function needles(k) {
  const T = k.THREE, n = new T.Vector3(...NORMAL), down = new T.Vector3(0, -1, 0), y = down.clone().addScaledVector(n, -down.dot(n)).normalize(), x = new T.Vector3().crossVectors(y, n);
  const line = (a, l, h) => { const d = Math.cos(a), e = Math.sin(a); return new T.Vector3(...CLICK).addScaledVector(x, d * l).addScaledVector(y, e * l).addScaledVector(n, h + l * .52).toArray(); };
  for (const [a, o, h, c, knob] of [[-2.7, { surface: 'gold', part: 'motion' }, .004, ['#c86a12', '#ffe070'], ['#1a7fa0', '#7fe8f0']], [-.2, { surface: 'cloth', part: 'motion' }, .026, ['#a02a6a', '#ff8ac0'], ['#d88a10', '#ffe45a']]]) {
    const L = a < -1 ? .185 : .165, p = line(a, L, h), col = (x, y, z, nx, ny, nz) => k.mix(c[0], c[1], .5 + .5 * (nz * .7 + ny * .5));
    k.add(k.tube([line(a, -.075, h), p], u => .0135 * Math.min(1, .2 + u * 3.4), 2, 4), { ...o, color: col });
    k.add(k.ball(.032, 6, 4), { ...o, at: p, color: (x, y, z, nx, ny, nz) => k.mix(knob[0], knob[1], .45 + .4 * nz + .4 * ny) });
  }
}

// ---- the mitten
const FIST = [0, -.055];
const fistAt = (u, v) => { const a = -u * TAU, q = v * 2 - 1, r = .36 + .64 * Math.max(0, 1 - Math.abs(q) ** 2.8) ** .5; return [FIST[0] + .1 * r * Math.cos(a), FIST[1] + .096 * r * Math.sin(a), -.104 * q]; };
const palm = (a, b) => fistAt(b, 1 - a);      // the rows run from the wrist over the back of the hand
function mitten(k) {
  const { knit } = basket(k), { mix } = k;
  knit(palm, 5, 8, .012, (i, j) => (i + j) % 2 ? '#ff866e' : i % 2 ? '#fff3da' : '#a90c1e', true);
  for (const s of [1, -1]) k.add(new k.THREE.CircleGeometry(.045, 6), { ...WOOL, at: [0, FIST[1], s * .09], rot: [0, s > 0 ? 0 : 180, 0], color: '#3a0a1c' });
  const Y = new k.THREE.Vector3(0, 1, 0), thumb = (root, tip, r, bow, a, b) => {
    const d = new k.THREE.Vector3(...sub(tip, root)), L = d.length(), e = new k.THREE.Euler().setFromQuaternion(new k.THREE.Quaternion().setFromUnitVectors(Y, d.normalize())); let n = 0;
    k.add(k.bend(k.turn([[.6, 0], [.88, .3], [.99, .52], [1, .74], [.74, .93], [0, 1]].map(([q, h]) => [q * r, h * L]), 6), p => { p.x += bow * Math.sin(p.y / L * Math.PI); }), { ...WOOL, at: root, rot: [e.x, e.y, e.z].map(x => x * 180 / Math.PI), color: (x, y, z, nx, ny, nz) => mix(mix(Math.floor(n++ / 6) % 5 % 2 ? a : b, '#3a0a34', .3 * Math.max(0, -nx - nz)), '#fff4c8', .25 * Math.max(0, nz)) });
  };
  thumb([-.012, -.02, .04], [-.032, .045, .215], .045, -.006, '#ffb91e', '#2c9a38');
  thumb([.036, -.054, .035], [.145, -.022, .2], .044, .01, '#29b4d4', '#ff62a0');
}

export default {
  id: 'sg_granny_gloves', name: "Knitted by Grandmother Underfloor", base: 'mail_hands', slot: 'hands', cls: 'mender',
  note: 'Two thumbs up. On each hand. She lost count, dear.',
  sky: 'mint',
  icon: K => {
    const { path, line, face, oval, group, repeat } = K, zig = (x0, y, n, w, up) => Array.from({ length: n * 2 + 1 }, (_, i) => (x0 + i * w / 2).toFixed(1) + ' ' + (y + (i % 2 ? up : 0)).toFixed(1));
    const needle = (x, y, X, Y, c, knob) => line('M' + x + ' ' + y + 'L' + X + ' ' + Y, '#140c1f', 7.4) + line('M' + x + ' ' + y + 'L' + X + ' ' + Y, c, 4) + oval(X, Y, 5.6, 5.6, knob, 2.4) + oval(X - 1.6, Y - 1.8, 1.7, 1.4, '#ffffffc0', 0);
    const thumb = (x, y, a, c, d) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-8.5 6V-20Q-9 -30 0 -30 9 -30 8.5 -20V6Z', c, 2.8) + face('M-7.3 -3 0 .6 7.3 -3V-9L0 -5.4 -7.3 -9Z M-7.3 -15 0 -11.4 7.3 -15V-21L0 -17.4 -7.3 -21Z', d) + line('M-4.6 -25Q-3 -27.4 0 -27.4', '#fff8', 1.8));
    const mitt = own => thumb(29, 52, -38, '#ffb91e', '#2c9a38') + thumb(71, 52, 38, '#ff62a0', '#29b4d4') +
      // the hand, gingham stitch by stitch
      path('M29 64Q25 40 28 24 31 3 50 3 69 3 72 24 75 40 71 64Z', '#c81a24', 2.8) + repeat(5, j => repeat(4, i => { const x = 29.4 + i * 10.3, y = 15 + j * 10; return (i + j) % 2 && !(j === 0 && (i === 0 || i === 3)) ? face('M' + x + ' ' + y + 'l5.15 4 5.15 -4v10l-5.15 4 -5.15 -4Z', i % 2 ? '#fff3da' : '#ff8a70') : ''; })) +
      face('M66 9Q72 15 72 26 74.6 42 71 63H64Q70 38 66 9Z', '#5a0a2a55') + line('M34 17Q38 8 47 7', '#ffd0b8', 2.4) +
      // chain at the wrist, the cuff in stripes, lace
      path('M30 58H70L71 66H29Z', '#8c9ac0', 2.4) + line('M33 61H67', '#eaf1ff', 1.6) +
      path('M27 64H73L79 88H21Z', '#2c9a38', 2.8) + face('M' + zig(25.6, 71, 6, 8.13, 3).join('L') + 'L76 77.6L' + zig(24.4, 77.6, 6, 8.53, 3).reverse().join('L') + 'Z', '#ff62a0') + face('M' + zig(23, 83, 6, 9, 3).join('L') + 'L78.6 88H21.4Z', '#ffb91e') + face('M66 65.6H72.4L77.6 87H70Z', '#0a3a3455') +
      path('M19 87Q50 82 81 87L84 93Q80.500 99 76 95.500 71 101 66 96.500 61 102 55.500 97 50 102 44.500 97 39 102 34 96.500 29 101 24 95.500 19.500 99 16 93Z', '#fffaf0', 2.6) + line('M22 90.6Q50 86 78 90.6', '#e0ae86', 1.6);
    const cap = path('M-10 3Q-11 -9 0 -9.500 11 -9 10 3 0 7 -10 3Z', '#e8222a', 2.4) + oval(-4.6, -2.6, 2.3, 2, '#fff6e2', 0) + oval(4.4, -3.4, 2.3, 2, '#fff6e2', 0) + oval(.4, 2, 2, 1.5, '#fff6e2', 0) + oval(0, -7, 1.7, 1.1, '#fff6e2', 0);
    return group('translate(43 5) scale(.54) rotate(11 50 50)', mitt()) + group('translate(1 12) scale(.84) rotate(-6 50 50)', mitt() + needle(36, 68, 99, 88, '#ffc43c', '#29b4d4') + needle(40, 86, 98, 62, '#e0569a', '#ffd23e') + group('translate(38 75)', cap));
  },
  wear: [
    { on: 'forearm_L', build(k) { cuff(k); needles(k); const ax = new k.THREE.Vector3(...NORMAL); return { pivot: CLICK, animate({ t, power, pivot }) {
      // click, click: they meet, part and meet again; a blow drops a stitch
      const [a, b] = pivot.children; if (!b) return; const c = Math.sin(t * 6) * .13 + Math.sin(t * 1.7) * .05;
      a.quaternion.setFromAxisAngle(ax, c + power * .45); b.quaternion.setFromAxisAngle(ax, -c - power * .45);
    } }; } },
    { on: 'hand_L', build(k) { mitten(k); return {}; } },
  ],
};
