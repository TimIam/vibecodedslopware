// Treads of a Metre a Year: each foot frozen into a small glacier of its own, on gold crampons, with a surveyor's reel where a spur would
// be to prove that it moves. The tape creeps out behind, click by click; a blow (or the end of the year) snaps it home.
// The tape finds the ground for itself: whatever the foot is doing, its hook drags along the floor.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const jag = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

const FLOOR = -.09;                             // the ground, from the ankle
const REEL = [0, -.03, -.172], WIND = .044;     // the reel's axle, and how far under it the tape leaves
const LONG = .36;                               // the tape, all the way out
// the block's outline from above: [out from the ankle, forwards]. The inner side is kept slim: the other foot goes past it
const PLAN = [[.012, .345], [.082, .318], [.13, .24], [.152, .135], [.16, .02], [.14, -.085], [.066, -.142], [-.05, -.142], [-.114, -.085], [-.134, .02], [-.132, .13], [-.106, .235], [-.056, .315]];
const top = z => .078 - .066 * wave(.1, .34, z);      // how high the ice stands over the foot

function helper(k) {
  const T = k.THREE;
  // triangles that all face away from a middle
  const shell = (tris, mid) => {
    const out = [];
    for (const [a, b, c] of tris) {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = typeof mid === 'function' ? mid(a, b, c) : mid;
      out.push(...a, ...(n.reduce((s, v, i) => s + v * ((a[i] + b[i] + c[i]) / 3 - m[i]), 0) < 0 ? [...c, ...b] : [...b, ...c]));
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  };
  const between = (A, B) => A.flatMap((a, i) => { const j = (i + 1) % A.length; return i % 2 ? [[a, A[j], B[j]], [a, B[j], B[i]]] : [[a, A[j], B[i]], [A[j], B[j], B[i]]]; });
  // a spike from b to e, n sided, thick as r at the root, with a shoulder at half way
  const spike = (b, e, r, n = 5, fat = .72, at = .55, bow = [0, 0, 0]) => {
    const d = new T.Vector3(...e).sub(new T.Vector3(...b)).normalize(), s = new T.Vector3(0, 1, 0).cross(d); if (s.lengthSq() < .01) s.set(1, 0, 0); s.normalize(); const u = d.clone().cross(s);
    const loop = (t, q) => Array.from({ length: n }, (_, i) => { const a = (i + .3) / n * Math.PI * 2; return [0, 1, 2].map(j => b[j] + (e[j] - b[j]) * t + (t ? bow[j] : 0) + (s.getComponent(j) * Math.cos(a) + u.getComponent(j) * Math.sin(a)) * q); });
    const A = loop(0, r), B = loop(at, r * fat), mid = b.map((v, i) => v + (e[i] - v) * at * .5 + bow[i] * .5);
    return shell([...between(A, B), ...B.map((v, i) => [v, B[(i + 1) % n], e])], (p, q, c) => c === e ? b.map((v, i) => v + (e[i] - v) * at + bow[i]) : mid);
  };
  return { shell, between, spike };
}

function boot(k) {
  const mix = k.mix, { shell, between, spike } = helper(k), n = PLAN.length;
  const ICE = { surface: 'ice', glow: .14 }, SNOW = { surface: 'snow' }, GOLD = { surface: 'gold' };
  const ring = (s, y, rough, seed) => PLAN.map(([x, z], i) => { const q = s * (1 + rough * jag(i, seed)); return [x * q, typeof y === 'function' ? y(z * q) + .009 * jag(i, seed + 5) : y + .007 * jag(i, seed + 5), .03 + (z - .03) * q]; });

  // ---- the ice: undercut at the foot, a broken cliff all round, a sloping top the leg stands in
  const cliff = y => mix('#052a86', '#0f9ed6', wave(FLOOR, .0, y));
  const ice = (x, y, z, nx, ny) => { const c = cliff(y).lerp(new k.THREE.Color('#5ceaf2'), wave(-.02, .05, y) * .75); if (ny > .3) c.lerp(new k.THREE.Color('#c6fbff'), .35 + ny * .4); return c.lerp(new k.THREE.Color('#0a1a5c'), wave(.19, .1, Math.hypot(x, z - .02))); };
  const R = [ring(.94, FLOOR + .008, .02, 1), ring(1.02, -.045, .05, 2), ring(.98, z => top(z) - .022, .05, 3), ring(.8, z => top(z) + .006, .05, 4)];
  k.add(shell([...between(R[0], R[1]), ...between(R[1], R[2]), ...between(R[2], R[3]), ...R[3].map((p, i) => [p, R[3][(i + 1) % n], [0, .02, .03]]), ...R[0].slice(2).map((p, i) => [R[0][0], R[0][i + 1], p])], [.01, -.04, .06]), { ...ICE, color: ice });
  // the splinters it has pushed up on the way
  for (const [b, e, r] of [[[.12, -.02, .15], [.216, .05, .115], .033], [[.12, -.005, .075], [.246, .088, .015], .045], [[.112, -.01, -.02], [.248, .078, -.105], .045], [[.07, -.02, -.1], [.165, .066, -.205], .04]])
    k.add(spike(b, e, r), { ...ICE, color: (x, y, z, nx, ny) => { const u = Math.hypot(x - b[0], y - b[1], z - b[2]) / Math.hypot(e[0] - b[0], e[1] - b[1], e[2] - b[2]); return mix(mix('#0d74c8', '#48dcf0', u * 1.5 + ny * .2), '#ffffff', wave(.5, 1, u)); } });

  // ---- snow: a fat roll round the ankle, slumping over the edge, and a drift on the toe
  const white = (lo, hi) => (x, y, z, nx, ny) => mix('#6d8fe6', '#ffffff', wave(lo, hi, y) * .55 + ny * .4 + .16);
  const N = 12, slump = [.0, .3, 1, .2, .1, .9, .2, 0, .5, 0, .8, .1], C = [[.93, -.012], [1.02, .03], [1.3, .012], [1.2, -.034]];
  const roll = C.map(([q, y], j) => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = c > 0 ? .124 : .117, f = q * (1 + .04 * jag(i, j)); return [c * w * f, .078 + y - (j > 2 ? .03 * slump[i] : 0) + .005 * jag(i, j + 9), .014 + s * .12 * f]; }));
  k.add(shell([0, 1, 2].flatMap(j => between(roll[j], roll[j + 1])), (a, b, c) => { const m = Math.atan2(a[2] + b[2] + c[2] - .042, a[0] + b[0] + c[0]); return [Math.cos(m) * .135, .066, .014 + Math.sin(m) * .132]; }), { ...SNOW, color: white(.03, .1) });
  const D = [[-.105, .245, 0], [-.085, .3, .034], [-.045, .335, .008], [-.005, .348, .046], [.045, .342, .012], [.09, .312, .036], [.125, .25, .004], [.06, .238, 0], [-.03, .232, 0]].map(([x, z, d]) => [x, top(z) - .004 - d, z]), mid = D.map(([x, , z]) => [.01 + (x - .01) * .72, top(z) + .036, .268 + (z - .268) * .72]);
  k.add(shell([...between(D, mid), ...mid.slice(2).map((p, i) => [mid[0], mid[i + 1], p])], [.01, -.02, .27]), { ...SNOW, color: (x, y, z, nx, ny) => mix(mix('#4f7fe8', '#b8dcff', wave(-.035, .025, y)), '#ffffff', wave(.0, .06, y) * .6 + ny * .4) });

  // ---- the crampon: a frame round the block, claws to the ground, two fangs in front, a red strap over the top
  const gold = (x, y, z, nx, ny) => mix(mix('#c04a04', '#ffb014', wave(FLOOR, -.035, y) * .75 + .25), '#ffe878', Math.max(0, ny) * .7);
  const F = [[1.0, -.026], [1.1, -.034], [1.1, -.056], [1.0, -.062]].map(([s, y]) => PLAN.map(([x, z]) => [x * s, y, .03 + (z - .03) * s]));
  k.add(shell([0, 1, 2].flatMap(j => between(F[j], F[j + 1])), (a, b, c) => { const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3; return [x * .9, -.045, .03 + (z - .03) * .9]; }), { ...GOLD, color: gold });
  for (const [x, z, o] of [[.128, .25, 1], [.158, .13, 1], [.165, .005, 1], [.135, -.1, 1], [-.112, .235, 0], [-.127, .1, 0]]) k.add(spike([x, -.035, z], [x * (o ? 1.2 : 1.03), FLOOR - .003, .03 + (z - .03) * 1.04], .026, 4, .8, .4), { ...GOLD, color: gold });
  for (const x of [.062, -.044]) k.add(spike([x, -.036, .31], [x * 1.25, FLOOR + .004, .425], .027, 4, .85, .5, [0, .02, .012]), { ...GOLD, color: (a, y, z, nx, ny) => mix(mix('#c05a08', '#ffc02a', .5 + ny * .5), '#fff0a0', wave(.37, .425, z)) });
  // strap and buckle
  const S = [[-.128, -.045], [-.122, .03], [-.075, .078], [.015, .088], [.104, .07], [.156, .02], [.17, -.045]], half = .023;
  k.add(shell(S.slice(1).flatMap(([x, y], i) => { const [a, b] = S[i], z = .196, p = (u, v, w) => [u, v, z + w - v * .3]; return [[p(a, b, half), p(x, y, half), p(x, y, -half)], [p(a, b, half), p(x, y, -half), p(a, b, -half)], ...[half, -half].flatMap(w => [[p(a, b, w), p(x, y, w), p(x * .9, y - .02, w)], [p(a, b, w), p(x * .9, y - .02, w), p(a * .9, b - .02, w)]])]; }), [.015, -.02, .19]), { ...GOLD, color: (x, y, z, nx, ny) => mix('#8c0a2e', '#ff4a34', ny * .6 + .42) });

  // ---- the arms that hold the reel
  for (const s of [1, -1]) k.add(k.bend(k.box(.012, .03, .1, 0), v => { v.y *= 1 - .3 * wave(0, -.05, v.z); }), { ...GOLD, at: [s * .062, REEL[1] - .002, -.138], color: gold });
}

// by itself (no hero over it) the pair stands a little further apart than wear.js puts it: the blocks are wider than feet
const wearer = new WeakMap();
function apart(node) {
  if (wearer.has(node)) return wearer.get(node);
  let g = node.parent; while (g && !g.userData.char) g = g.parent;
  if (!g && node.position.x) node.position.x = Math.sign(node.position.x) * .195;
  if (g || node.position.x) wearer.set(node, g);
  return g;
}

function reel(k) {
  const mix = k.mix, { shell, spike } = helper(k), M = { part: 'motion' }, [, Y, Z] = REEL;
  // the drum, full of tape: red cheeks, a crank on the outer one
  const seg = 10, prof = [[0, -.052], [.02, -.05], [.026, -.04], [.058, -.036], [.058, -.024], [.04, -.024], [.04, .024], [.058, .024], [.058, .036], [.026, .04], [.02, .05], [0, .052]];
  k.add(k.turn(prof, seg), { ...M, surface: 'paint_worn', at: REEL, rot: [0, 0, -90], color: (x, y, z) => { const r = Math.hypot(y - Y, z - Z), a = Math.round(Math.atan2(y - Y, z - Z) / (Math.PI * 2) * seg + 20); return r < .023 ? '#ffd85a' : r < .03 ? '#8c0a24' : r < .05 ? (a % 2 ? '#ffc81e' : '#d98a08') : a % 2 ? '#ff5a34' : '#d8122e'; } });
  k.add(k.rod(.012, .03, 4), { ...M, surface: 'paint_worn', at: [.054, Y + .04, Z], rot: [0, 0, 90], color: '#ffe27a' });
  // the tape: a shallow gutter, numbered in ticks, a hook at the end
  const T = { ...M, surface: 'paper', glow: .3 }, y0 = Y - WIND, w = .034, n = 6, at = i => { const u = i / n; return [y0 + .034 * Math.sin(u * Math.PI) ** .8, Z - u * LONG]; };
  const up = [], tick = [], back = [];
  for (let i = 0; i < n; i++) {
    const [a, za] = at(i), [b, zb] = at(i + 1);
    for (const s of [1, -1]) up.push([[s * w, a + .006, za], [s * w, b + .006, zb], [0, b, zb]], [[s * w, a + .006, za], [0, b, zb], [0, a, za]]);
    back.push([[w, a + .004, za], [-w, b + .004, zb], [w, b + .004, zb]], [[w, a + .004, za], [-w, a + .004, za], [-w, b + .004, zb]]);
    for (const [q, l] of [[.5, i % 2 ? .95 : .5]]) { const m = za + (zb - za) * q, h = a + (b - a) * q + .008; tick.push([[w, h, m], [w, h, m - .014], [w * (1 - 2 * l), h, m - .014]], [[w, h, m], [w * (1 - 2 * l), h, m - .014], [w * (1 - 2 * l), h, m]]); }
  }
  const under = [0, -9, Z]; k.add(shell(up, under), { ...T, color: (x, y, z) => mix('#ffb400', '#ffe632', Math.abs(x) / w) });
  k.add(shell(back, [0, 9, Z]), { ...T, color: '#d98a08' });
  k.add(shell(tick, under), { ...T, color: '#2a1030' });
  const [e, ze] = at(n); k.add(k.box(.084, .034, .014, 0), { ...T, at: [0, e + .012, ze - .004], color: (x, y) => mix('#c01430', '#ff5c3c', (y - e + .005) * 34) });
}

export default {
  id: 'sg_metre_treads', name: "Treads of a Metre a Year", base: 'mail_feet', slot: 'feet', cls: 'wrangler',
  note: 'On schedule. The schedule is geological.',
  sky: 'ocean',
  icon(K) {
    const { path, face, line, oval, repeat, star, group, ink } = K;
    const claw = x => path('M' + (x - 6.4) + ' 43H' + (x + 6.4) + 'L' + (x + 2) + ' 60Z', '#ffc63a', 2.4) + face('M' + (x - 4) + ' 44H' + (x + .5) + 'L' + (x + 1.6) + ' 56Z', '#fff0a8');
    const tread = path('M7 13 9 51H72Q82 42 77 29L58 15 44 8H14Z', '#1f9fe0', 3) + face('M9.5 33 10.5 50H71.5Q78 43 77 35Q50 41 9.5 33Z', '#1669c8') + face('M42 11 56 17 58 30 46 27Z', '#8ff2fb') +
      // splinters, swept back
      path('M45 41 15 13Q20 33 27 43Z', 'azure', 2.4) + path('M31 42 -1 14Q5 34 12 44Z', 'azure', 2.4) + face('M42 38 19 18 32 38Z M27 39 4 20 17 40Z', '#f4ffffe0') +
      // strap, frame, claws
      line('M46 9Q56 22 53 43', ink, 10) + line('M46 9Q56 22 53 43', '#ff3b30', 6) + line('M48 13Q55 25 52.6 38', '#ff9a78', 1.8) +
      claw(17) + claw(33) + claw(49) + claw(64) + path('M70 43 82 40Q92 45 92 60Q84 52 73 51Z', '#ffc63a', 2.4) + path('M6 38.5H80V46H6Z', '#ffa51e', 2.6) + face('M8 39.8H78.5V42H8Z', '#ffe98e') +
      // snow: toe and ankle
      path('M55 13Q73 10 81 26Q83 31 79 34L74 28 69.5 34 64.5 26 59.5 31Q54 24 55 13Z', '#ffffff', 2.6) + face('M58 21Q71 21 79.5 29.5L78.5 31 74 25.5 69.5 31 64.5 23.5 60 27.5Z', '#a9cdf8') +
      path('M4 8Q3 -4 25 -5Q47 -4 47 8Q48 16 41 15L36 21 31 15 22 17 16 24 12 16Q4 16 4 8Z', '#ffffff', 2.8) + face('M6 10Q25 17 45 9Q46 14 41 13L36 18 31 13 22 15 16 20 12 14Q6 14 6 10Z', '#a9cdf8') + path('M10 3Q12 -1.5 25 -1.5Q39 -1.5 41 3Q37 8 25 8Q13 8 10 3Z', '#101c5e', 1.8);
    const drum = oval(0, 0, 13, 13, '#e8152e', 3) + face('M-9 -3Q-7 -10 1 -10.5L0 -7Q-5 -7 -6.5 -2Z', '#ff9a78') + oval(0, 0, 6, 6, 'gold', 2);
    const tape = 'M20 72Q10 74 12 81Q14 87.5 24 87.5H78';
    return group('translate(35 11) scale(.64)', tread) +
      // the year's work so far
      line(tape, ink, 13) + line(tape, '#ffdc1e', 8.6) + line(repeat(6, i => 'M' + (28 + i * 9) + ' 91.5V' + (i % 2 ? 87 : 84.5)), ink, 2.2) + path('M77 81H84V94H77Z', '#ff3b30', 2.4) +
      group('translate(16 32.5) scale(.82)', tread) + group('translate(20 67.5) scale(.85)', drum) + star(19, 21, 1) + star(90, 70, .5);
  },
  wear: [
    { on: 'foot_L', build(k) { boot(k); return { animate({ pivot }) { apart(pivot.parent); } }; } },
    { on: 'foot_L', build(k) {
      reel(k);
      const T = k.THREE, P = new T.Vector3(), h = REEL;
      return { pivot: REEL, animate({ t, walk, hit, cast, pivot }) {
        // a year is nine seconds long: out in twelve clicks, home in one
        const u = t / 9 % 1, c = Math.min(1, u / .9) * 12, step = (Math.floor(c) + wave(.55, 1, c % 1)) / 12, year = u < .9 ? step : 1 - wave(.9, .93, u) + .12 * Math.sin(wave(.93, 1, u) * Math.PI);
        const out = (.42 + .58 * Math.max(year, wave(0, .4, walk) * .8)) * (1 - .55 * wave(0, .5, hit)), L = LONG * out;
        // which way is down: turn the tape until its hook is on the ground
        let turn = 0;
        const foot = pivot.parent, hero = apart(foot);
        if (hero) {
          foot.updateWorldMatrix(true, false); const E = foot.matrixWorld.elements;
          P.set(...h).applyMatrix4(foot.matrixWorld);
          const A = E[9], B = E[5], r = Math.hypot(A, B) * Math.hypot(L, WIND), C = (P.y - hero.matrixWorld.elements[13] - .012) / r;
          turn = Math.atan2(B, A) - Math.acos(Math.min(1, Math.max(-1, C))) - Math.atan2(WIND, L);
          turn = Math.min(1.9, Math.max(-.5, turn));
        }
        pivot.rotation.x = -turn;
        const [drum, tape] = pivot.children, spin = out * 9, cs = Math.cos(spin), sn = Math.sin(spin);
        if (tape) { tape.scale.z = out; tape.position.z = -h[2] * out; drum.rotation.x = spin; drum.position.set(-h[0], -(h[1] * cs - h[2] * sn), -(h[1] * sn + h[2] * cs)); }
      } };
    } },
  ],
};
