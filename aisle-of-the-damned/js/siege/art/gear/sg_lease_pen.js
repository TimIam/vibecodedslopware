// The Pen That Signed the Lease: the shop's first quill, grown to a phoenix plume, standing in the ink it was dipped in. The
// signature never dried: it hangs in the air round the plume, and on a blow it runs off and writes itself again. The seal on the
// bottle has horns; nobody asked. The ink is one tube, drawn corner by corner from the first stroke to the last, so animate() only
// says how much of it to draw (set round each draw, as the shape is shared by every copy of the pen).
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NECK = [0, .285, 0], SEAL = [0, .194, .115], INK = .62, STROKE = 108, AROUND = 4;
// the quill's spine, from the bottle's mouth up and over, away from the hero
const SPINE = [[0, .2, 0], [.014, .33, -.004], [.05, .45, -.014], [.078, .56, -.02], [.062, .67, -.004], [-.01, .735, .04], [-.092, .715, .092], [-.138, .635, .125], [-.122, .56, .135]];
// the signature on a drum round the plume: [degrees from the front, height, radius]
const SIGN = [[-150, .288, .04], [-128, .335, .1], [-100, .4, .16], [-74, .5, .19], [-52, .565, .19], [-34, .54, .195], [-40, .46, .19], [-58, .392, .185], [-52, .356, .185], [-30, .37, .195], [-12, .44, .2], [-4, .49, .2], [-15, .5, .19], [-17, .44, .185], [-6, .378, .19], [9, .4, .2], [19, .455, .2], [10, .47, .19], [7, .42, .185], [18, .373, .19], [33, .395, .2], [42, .44, .195], [33, .448, .185], [32, .4, .185], [48, .372, .19], [78, .41, .19], [118, .45, .17], [160, .43, .16], [202, .375, .17], [244, .33, .18], [286, .31, .195], [330, .325, .205], [366, .318, .21], [398, .33, .21], [424, .375, .215], [438, .43, .22]];
const LEAN = { way: -100, write: 54, out: 50, fore: 40 };      // degrees: which way is away from the hero, how far when writing, and out and forward in a swing

function build(k) {
  const T = k.THREE, mix = k.mix;
  const GOLD = { surface: 'gold', glow: .16 }, WAX = { surface: 'wax' }, GLASS = { surface: 'glass', glow: .22 }, WOOD = { surface: 'timber' }, PLUME = { surface: 'feather', glow: .14, part: 'motion' };
  const hard = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
  // rings of points joined into a hard edged skin, closed at both ends, facing out; note(ring, corner) is called for every corner laid
  const loft = (rings, note) => {
    const out = [], mid = r => [0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / r.length), M = rings.map(mid), tag = rings.map((r, i) => r.map((p, j) => [i, j]));
    const tri = (A, B, C, m) => {
      const [a, b, c] = [A, B, C].map(([i, j]) => rings[i][j]), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const d = n.reduce((s, v, i) => s + v * ((a[i] + b[i] + c[i]) / 3 - m[i]), 0), f = d < 0; out.push(...a, ...(f ? c : b), ...(f ? b : c)); if (note) for (const q of [A, f ? C : B, f ? B : C]) note(...q);
    };
    for (let i = 0; i < rings.length - 1; i++) { const a = tag[i], b = tag[i + 1], m = M[i].map((v, j) => (v + M[i + 1][j]) / 2); for (let j = 0; j < a.length; j++) { const n = (j + 1) % a.length; tri(a[j], a[n], b[n], m); tri(a[j], b[n], b[j], m); } }
    const all = mid(M); for (const r of [tag[0], tag.at(-1)]) for (let j = 1; j < r.length - 1; j++) tri(r[0], r[j], r[j + 1], all);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  };
  const gold = (lo, hi) => (x, y, z, nx, ny, nz) => mix(mix('#8a3000', '#ffa814', wave(lo, hi, y) * .6 + .3 + nz * .15), '#ffe890', Math.max(0, ny * .6 + nz * .25));

  // ---- the plume: barbs in tongues down both sides of the spine, cupped, and turned a little as it goes over
  const path = new T.CatmullRomCurve3(SPINE.map(p => new T.Vector3(...p))), V = () => new T.Vector3();
  const frame = (s, roll = 0) => {
    const p = path.getPointAt(s), t = path.getTangentAt(s), f = new T.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize(), n = V().crossVectors(t, f).normalize(), a = (18 - 52 * s + roll) * RAD;
    return { p, t, n: n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)), f: f.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, -Math.sin(a)) };
  };
  const barb = (s, side, L, w, sweep, cup, thick, paint, roll) => {
    const { p, t, n, f } = frame(s, roll), C = [], rows = [[0, .5, 1], [.42, 1, 1], [.8, .8, .75], [1, .16, .2]];
    const at = u => p.clone().addScaledVector(n, side * L * (u - .12 * u * u)).addScaledVector(t, L * (sweep * u + .3 * u * u * u)).addScaledVector(f, L * cup * u * u);
    const rings = rows.map(([u, q, h]) => {
      const c = at(u), d = at(Math.min(1, u + .05)).sub(at(Math.max(0, u - .05))).normalize(), e = V().crossVectors(d, f).normalize(), up = V().crossVectors(e, d);
      return [c.clone().addScaledVector(e, w * q), c.clone().addScaledVector(up, thick * h), c.clone().addScaledVector(e, -w * q), c.clone().addScaledVector(up, -thick * h)].map(v => v.toArray());
    });
    const R = [], g = loft(rings, (i, j) => { C.push(paint(rows[i][0], j % 2 ? 1 : 0)); const c = [0, 1, 2].map(x => rings[i].reduce((m, q) => m + q[x] / 4, 0)); R.push(new T.Vector3(...rings[i][j].map((v, x) => v - c[x])).normalize()); }), B = g.attributes.normal; let n0 = 0;
    for (let i = 0; i < R.length; i++) { const v = new T.Vector3().fromBufferAttribute(B, i).lerp(R[i], .55).normalize(); B.setXYZ(i, v.x, v.y, v.z); }      // softer than cut card
     k.add(g, { ...PLUME, color: () => C[n0++] });
  };
  const hue = s => mix(mix(mix('#6a0428', '#c80a36', wave(.22, .52, s)), '#ff4a10', wave(.5, .76, s)), '#ffb81a', wave(.7, .96, s));
  const N = 12;
  for (let i = 0; i < N; i++) for (const side of [1, -1]) {
    const q = (i + (side > 0 ? .5 : 0)) / N, s = .22 + q * .74, bow = Math.sin(Math.min(1, q * 1.1 + .1) * Math.PI * .88), L = (side > 0 ? .085 + .08 * bow : .08 + .055 * bow) * [1, 1.1, .94][i % 3];
    barb(s, side, L, side > 0 ? .036 + .014 * wave(.35, .6, q) : .034, .85 + q * .2, .46, .014, (u, ridge) => mix(hue(s - .1 + u * .16), mix('#ff9a18', '#ffe27a', q), wave(.66, 1.02, u) * .85).lerp(mix('#ff5a5a', '#fff2b0', q), ridge * .25));
  }
  // a shorter coat that stands out before and behind, so it is a plume and not a leaf from the side; and the last tongue at the tip
  for (let i = 0; i < 7; i++) for (const side of [1, -1]) { const q = (i + (side > 0 ? .5 : 0)) / 7, s = .26 + q * .62; barb(s, side, .085 + .035 * Math.sin(q * Math.PI), .031, .95, .2, .018, (u, ridge) => mix(hue(s - .22), hue(s + .08), u).lerp(mix('#ff3a5a', '#ffd860', q), ridge * .35 + u * .15), i % 2 ? 58 : -58); }
  barb(.98, 1, .075, .026, 1.8, .1, .014, (u, r) => mix('#ffa51c', '#fff6c0', u * .7 + r * .3));
  // down at the foot of it, stained by the bottle
  for (const [s, side, L] of [[.15, 1, .08], [.13, -1, .085], [.19, -1, .085]]) barb(s, side, L, .023, .5, .5 * side, .014, (u, r) => mix(mix('#4a10c0', '#ff9ac8', wave(.1, 1, u)), '#ffd8f0', r * .3));
  k.add(k.tube(Array.from({ length: 12 }, (_, i) => path.getPointAt(.06 + i / 11 * .93).toArray()), u => .0155 * (1 - u * .72), 20, 6), { ...PLUME, color: (x, y, z, nx) => mix(mix('#fff4d8', '#ffd24a', wave(.45, .8, y)), '#ffffff', Math.max(0, -nx) * .3) });

  // ---- the ink: a flat nib's line, thick going down and thin going up
  const sign = SIGN.map(([a, y, r]) => [.012 + Math.sin(a * RAD) * r, y, Math.cos(a * RAD) * r * .92]), run = new T.CatmullRomCurve3(sign.map(p => new T.Vector3(...p)));
  k.add(k.tube(sign, u => { const d = run.getTangentAt(Math.min(1, Math.max(0, u))); return (.01 + .0095 * wave(.5, -.8, d.y) + .004 * wave(.72, .8, u)) * wave(1.01, .93, u); }, STROKE, AROUND),
    { surface: null, glow: INK, color: (x, y, z, nx, ny, nz) => mix(mix('#3a08d8', '#8a1cff', wave(.3, .54, y)), '#e6a8ff', Math.max(0, ny * .55 + nz * .1)) });

  for (const [a, y, d, q] of [[6, .548, .195, .0155], [449, .392, .225, .014]]) k.add(k.ball(q, 7, 5), { surface: null, glow: INK, at: [.012 + Math.sin(a * RAD) * d, y, Math.cos(a * RAD) * d * .92], color: (x, y1, z, nx, ny) => mix('#6a14f0', '#e6a8ff', Math.max(0, ny) * .6) });      // the dot and the full stop land last

  // ---- the bottle: cut glass, full to the shoulder, in a walnut cup
  k.add(hard(k.turn([[.066, .112], [.1, .128], [.106, .155], [.104, .23], [.086, .254], [.05, .267], [.044, .284]], 10)), { ...GLASS, color: (x, y, z, nx, ny, nz) => (y > .235 ? mix('#a878ff', '#e2ccff', wave(.235, .27, y)) : mix('#2a0a9c', '#7a2cff', wave(.12, .23, y))).lerp(new T.Color('#e6ccff'), Math.max(0, nx * -.5 + ny * .3 + nz * .1) * .7) });
  k.add(k.turn([[.044, .262], [.06, .268], [.065, .281], [.059, .296], [.045, .3], [.036, .284]], 13), { ...GOLD, color: gold(.262, .297) });
  k.add(k.turn([[.03, .096], [.056, .101], [.094, .116], [.111, .138], [.104, .146]], 12), { ...WOOD, color: (x, y, z, nx, ny) => mix(mix('#4a1a0c', '#a85424', wave(.1, .145, y)), '#f0a860', Math.max(0, ny) * .6) });
  k.add(k.turn([[.103, .134], [.116, .138], [.117, .148], [.105, .154]], 14), { ...GOLD, color: gold(.13, .157) });

  // ---- the lease, what fits of it: a strip round the bottle, close written, and an X where it matters
  const R = .113, wrap = (g, o) => k.add(k.bend(g, v => { const a = v.x / R, r = R + v.z; v.x = Math.sin(a) * r; v.z = Math.cos(a) * r; }), o), H = .038;
  wrap(loft(Array.from({ length: 13 }, (_, i) => { const x = -.27 + i / 12 * .54, y0 = .194 - H + (i % 3 === 1 ? .006 : 0), y1 = .194 + H - (i % 4 === 2 ? .006 : 0), out = .012 * wave(10, 12, i) + .012 * wave(2, 0, i); return [[x, y0, -.004 + out], [x, y0, .004 + out], [x, y1, .004 + out], [x, y1, -.004 + out]]; })),
    { ...WAX, color: (x, y, z) => mix('#e8a050', '#fff6dc', wave(.15, .195, y) * .7 + wave(-.06, .06, z) * .3) });
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) for (const [x0, x1] of i === 3 ? [[.08, .15]] : [[.08, .12], [.132, .176 + (i % 2) * .03]]) wrap(new T.ShapeGeometry(new T.Shape([[x0, 0], [(x0 + x1) / 2, 0], [x1, 0], [x1, .0085], [(x0 + x1) / 2, .0085], [x0, .0085]].map(([x, y]) => new T.Vector2(s > 0 ? x : x - x0 - x1, .216 - i * .0165 + y)))).translate(0, 0, .0062), { ...WAX, color: '#5a24c8' });

  // ---- the seal, with horns, very happy with the terms
  const [sx, sy, sz] = SEAL, red = (x, y, z, nx, ny, nz) => mix(mix('#7a0420', '#f0183a', .45 + nz * .3 + ny * .3), '#ff9a90', Math.max(0, ny * .5 + nz * .3 - nx * .2) * .5), BIG = 1.2, seal = (g, o) => k.add(g.scale(BIG, BIG, BIG), { ...WAX, color: red, ...o, at: [sx + o.at[0] * BIG, sy + o.at[1] * BIG, sz + o.at[2] * BIG] });
  seal(k.bend(k.turn([[.052, -.006], [.057, .004], [.053, .015], [.043, .018], [.039, .013], [0, .016]], 16), v => { const a = Math.atan2(v.z, v.x), f = 1 + .07 * Math.sin(a * 3 + 1) + .05 * Math.sin(a * 5); v.x *= f; v.z *= f; }), { at: [0, 0, 0], rot: [90, 0, 0] });
  for (const s of [1, -1]) {
    seal(k.tube([[s * .026, .032, .004], [s * .05, .058, .012], [s * .056, .084, .018], [s * .042, .108, .02]], u => .0165 * (1 - u * .88), 7, 6), { at: [0, 0, 0], color: (x, y, z, nx, ny) => mix(mix('#c00c2c', '#ffb21c', wave(.232, .262, y)), '#fff2b0', Math.max(0, ny * .5 - nx * .3) + wave(.28, .32, y) * .5) });
    seal(k.plate([[-.014, .009], [.013, -.003], [.009, -.011], [-.004, -.01]].map(([x, y]) => [x * -s, y]).slice()[s > 0 ? 'reverse' : 'slice'](), .008, .002), { at: [s * .018, .012, .018], color: '#ffe86a' });
  }
  seal(k.tube([[-.025, -.008, .016], [-.014, -.021, .018], [.004, -.024, .019], [.02, -.014, .018], [.028, -.001, .015]], u => .0025 + .004 * Math.sin(u * 3.14), 8, 4), { at: [0, 0, 0], color: '#4a0214' });
  seal(k.ball(.011, 7, 5), { at: [.03, -.058, 0], scale: [1, 1.5, .8] });

  // ---- the haft: walnut worn by one hand, and the nib that did it
  k.add(k.turn([[.022, -.11], [.0255, -.06], [.0245, 0], [.0262, .055], [.024, .1]], 10), { ...WOOD, color: (x, y, z, nx) => mix(mix('#5e240e', '#c06a30', .4 + .3 * Math.sin(y * 60 + x * 60) + nx * -.2), '#f0b070', wave(.05, 0, Math.abs(y)) * .35) });
  for (const [y, r, h] of [[.093, .036, .024], [-.108, .035, .026]]) k.add(k.turn([[.022, -h / 2], [r, -h * .28], [r * 1.05, 0], [r, h * .28], [.022, h / 2]], 10), { ...GOLD, at: [0, y, 0], color: gold(y - .014, y + .012) });
  const nib = (rows, e, o) => k.add(loft(rows.map(([y, w, d]) => [[-w - e, y, -d * .3], [-w * .5, y, d + e], [0, y, d * .8 + e], [w * .5, y, d + e], [w + e, y, -d * .3], [0, y, -d - e]])), o);
  nib([[-.118, .024, .021], [-.14, .034, .024], [-.168, .05, .026], [-.188, .049, .024], [-.232, .028, .017], [-.274, .006, .008]], 0, { ...GOLD, color: (x, y, z, nx, ny, nz) => mix(mix('#ffb014', '#c65200', wave(-.13, -.2, y) * .5 + (Math.abs(x) < .002 && nz > 0 ? .5 : 0)), '#ffe470', Math.max(0, nz * .35 - nx * .4)) });
  k.add(new T.ShapeGeometry(new T.Shape([[0, -.222], [-.003, -.186], [-.011, -.176], [-.012, -.166], [-.005, -.157], [.005, -.157], [.012, -.166], [.011, -.176], [.003, -.186]].reverse().map(q => new T.Vector2(...q)))), { ...GLASS, at: [0, 0, .0285], color: '#3a0c5a' });
  nib([[-.214, .037, .02], [-.236, .027, .0165], [-.278, .005, .007]], .0035, { ...GLASS, color: (x, y, z, nx, ny, nz) => mix('#4a12d8', '#c890ff', Math.max(0, nz * .5 - nx * .4)) });
  k.add(k.bend(k.ball(.013, 7, 6), v => { if (v.y > 0) { v.x *= 1 - v.y * 55; v.z *= 1 - v.y * 55; v.y *= 1.9; } }), { ...GLASS, at: [0, -.297, 0], color: (x, y, z, nx, ny) => mix('#4a12d8', '#d8b0ff', .4 + ny * .4 - nx * .3) });

  // ---- how much of the signature is drawn, for this copy
  const find = new WeakMap(), up = new T.Vector3(0, 1, 0), lean = new T.Quaternion(), sway = new T.Quaternion(), e = new T.Euler(), way = new T.Vector3();
  const look = pivot => {
    if (find.has(pivot)) return find.get(pivot);
    const m = pivot.parent?.children[0]?.children.find(c => c.material.userData.glow === INK), it = { from: 0, to: 1, was: 0, m };
    if (m) { const cut = () => { const a = Math.round(it.from * STROKE), b = Math.round(it.to * STROKE); m.geometry.setDrawRange(a * AROUND * 6, it.to < 1 ? Math.max(0, b - a) * AROUND * 6 : Infinity); }, whole = () => m.geometry.setDrawRange(0, Infinity); m.onBeforeRender = m.onBeforeShadow = cut; m.onAfterRender = m.onAfterShadow = whole; }
    find.set(pivot, it); return it;
  };
  return { pivot: NECK, animate({ t, hit, cast, power, pivot }) {
    const it = look(pivot);
    // a blow: the old signature runs off the end, the new one is written; it stays when the arm comes back. A cast signs and signs
    it.from = 0; it.to = 1;
    const u = cast > .05 ? (t * .75) % 1 * 1.35 : hit > .01 && hit >= it.was - 1e-6 ? hit : 2;
    if (u < .22) it.from = wave(0, .22, u); else if (u < 1) it.to = (u - .22) / .78;
    it.was = hit < .01 ? 0 : hit;
    const a = LEAN.way * RAD, swing = wave(-.05, .1, hit) * wave(0, .02, hit), out = (cast * LEAN.write + swing * LEAN.out) * RAD, fore = swing * LEAN.fore * RAD;
    way.set(Math.cos(a) * out + fore, 0, -Math.sin(a) * out); const turn = way.length(); lean.setFromAxisAngle(turn ? way.divideScalar(turn) : up, turn);
    sway.setFromEuler(e.set((2.2 * Math.sin(t * 1.7) - 13 * hit) * RAD, (5 * Math.sin(t * 1.1) + cast * 6 * Math.sin(t * 9)) * RAD, (3 * Math.sin(t * 1.3 + 1) + cast * 5 * Math.sin(t * 9 + 1)) * RAD));
    pivot.quaternion.copy(lean).multiply(sway); pivot.position.applyQuaternion(lean); pivot.parent?.children[0]?.quaternion.copy(lean);
    pivot.scale.set(1, 1 + .07 * hit, 1);
  } };
}

export default {
  id: 'sg_lease_pen', name: "The Pen That Signed the Lease", base: 'wand', slot: 'main_hand', cls: 'hexer',
  note: 'Nobody read clause nine. Clause nine has read everybody.',
  hold: { turn: 14, tilt: -10, grip: 'wand' }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, star, group, ink } = K;
    const script = (d, w = 1) => line(d, ink, 9.5 * w) + line(d, '#7a22ff', 5.8 * w) + line(d, '#e2b4ff', 1.6 * w);
    return group('translate(27.5 24) scale(.5) rotate(27 50 50)',
      // the ink that goes round behind
      script('M96 52Q88 40 58 44Q20 46 6 60') +
      // the plume
      path('M50 66Q78 56 84 36L77 36Q87 20 82 2L75 6Q78 -14 64 -28L59 -20Q50 -38 28 -38L30 -29Q12 -36 -4 -20L3 -15Q-14 -4 -10 14L-3 11Q-8 26 0 36Q10 34 13 24L18 28Q26 18 24 8Q32 6 34 14L30 18Q38 26 36 34L32 36Q40 52 50 66Z', '#d3123a', 3.4) +
      face('M50 63Q74 54 80 39L70 38Q78 24 78 10Q70 22 60 24Q58 44 50 63Z', '#8a0630') + face('M61 -17Q50 -34 32 -35L34 -25Q14 -32 0 -20L8 -14Q-10 -2 -7 9L0 7Q-5 22 1 32Q9 30 11 19L17 23Q23 12 21 4Q34 -2 46 8Q56 0 72 -4Q72 -16 65 -24Z', '#ff6a18') + face('M34 -25Q14 -32 0 -20L8 -14Q-10 -2 -7 9L0 7Q-5 22 1 32Q9 30 11 19L17 23Q23 12 21 4Q12 0 14 -8Q22 -16 34 -14Z', '#ffc62a') +
      line('M50 66Q62 34 54 8Q46 -14 26 -14Q8 -12 4 10', '#fff2c8', 4) + line('M60 38 73 31 M59 22 76 14 M54 4 69 -8 M42 -10 46 -26 M24 -14 18 -26 M10 -6 -2 -8', '#5c0424', 2) +
      // haft and nib
      group('translate(0 -13)', path('M43 98H57V122H43Z', '#b05a28', 2.8) + face('M51 99.500H55.500V121H51Z', '#6a2a10') + path('M44 124H56Q68 134 65 143L50 168 35 143Q32 134 44 124Z', 'gold', 3) + path('M36 145Q44 150 50 145Q56 150 64 145L50 170Z', '#7a22ff', 2.6) + line('M50 130V145', '#7a2c08', 2.8) + path('M38 117H62V126H38Z', 'gold', 2.6)) +
      // the bottle and its strip of lease
      path('M30 66H70Q80 70 80 80V92Q78 102 66 104H34Q22 102 20 92V80Q20 70 30 66Z', '#6a24f0', 3.4) + face('M31 68H69Q74 70 76 74H24Q26 70 31 68Z', '#dcc4ff') + path('M17 78H83V95H17Z', '#fff0cc', 2.6) + line('M20 84H27 M20 89H26 M73 84H80 M74 89H80', '#6a24f0', 2.4) + path('M23 98H77Q74 106 64 108H36Q26 106 23 98Z', '#b05a28', 2.8) + path('M36 58H64V67H36Z', 'gold', 2.8) +
      // the seal
      path('M36 78Q22 72 24 56Q32 66 43 68Z', '#ffc62a', 2.6) + path('M64 78Q78 72 76 56Q68 66 57 68Z', '#ffc62a', 2.6) + path('M50 65Q62 64 67 74Q73 84 67 94Q64 102 60 101Q58 112 54 103Q42 107 35 97Q28 88 33 77Q38 66 50 65Z', '#ee1838', 3) + face('M37 80Q40 70 50 69Q42 74 41 82Z', '#ff9a90') +
      path('M37 79 48 85 40 88Z', '#fff07a', 1.6) + path('M63 79 52 85 60 88Z', '#fff07a', 1.6) + path('M39 92Q50 98 62 90Q58 101 49 100Q42 99 39 92Z', '#4a0214', 0) +
      // and the name, still wet
      script('M6 60Q0 28 18 26Q30 28 22 44Q14 58 26 58Q38 56 42 40Q44 32 38 34Q34 44 42 54Q52 58 58 44Q60 34 54 36Q50 46 60 54Q74 58 88 44')) +
      star(86, 74, .85) + star(17, 24, .65);
  },
  build,
};
