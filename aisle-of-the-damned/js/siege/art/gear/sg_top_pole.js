// The grabbing pole that finally got to the top shelf, and came down with the shelf. Two padded shop gloves on a gold scissor linkage
// mind the one tin that was ever up there. They pat it, it tips, they steady it; on a hit it leaps out of their hands and they snatch it back.
const OFF = -.2, FWD = .18, CY = .82, R = .132, H = .135, D = Math.PI / 180;      // the head stands off the shaft, clear of the hood

export default {
  id: 'sg_top_pole', name: "The Pole for the Top Shelf", base: 'staff', slot: 'main_hand', cls: 'hexer',
  note: 'It did reach the top shelf. The shelf came too.',
  hold: { turn: -12, tilt: 0 }, sky: 'ruby',
  icon(K) {
    const { path, line, face, oval, group, repeat, mirror, star } = K, ink = K.ink;
    const ring = 'M28 14 Q28 7 50 7 Q72 7 72 14 Q72 21 50 21 Q28 21 28 14Z';
    return group('translate(5.5 4) scale(.89)',
      line(ring, ink, 9.6) + line(ring, '#ffd84a', 5.2) +
      path('M43 84H57V106H43Z', '#a8552a', 2.8) + path('M39 93H61V99H39Z', 'gold', 2.4) +
      mirror(line('M48 92 Q18 95 14 75', ink, 10.5) + line('M48 92 Q18 95 14 75', '#ffbe3c', 5.6)) +
      path('M27 32 V74 H73 V32Z', '#16c79a', 3) + path('M25 28H75V36H25Z', 'gold', 2.6) + path('M26 69H74V76H26Z', 'gold', 2.4) +
      path('M50 45 Q64 39 66 52 Q66 67 50 68 Q34 67 34 52 Q36 39 50 45Z', '#ff8428', 2.8) + face('M38 53 Q39 45 46 46.5 Q41 50 41 59Z', '#ffe48c') + path('M50 45 Q52 34.5 65 38 Q61 47 50 45Z', '#2fc45e', 2.2) +
      path('M16 76H84V83H16Z', '#a8552a', 2.8) + repeat(5, i => path('M' + (17 + i * 13.2) + ' 82 h13.2 q0 9.5 -6.6 9.5 q-6.6 0 -6.6 -9.5Z', '#7dffce', 2.3)) +
      mirror(path('M3 65 23 62 25 79 7 82Z', '#c0143e', 2.8) + path('M5 77 25 74.5 25.500 80 6.500 83Z', 'gold', 2) +
        path('M4 62 Q-2 47 4 34 Q8 20 20 19 Q31 19.500 29 27 Q23 29 21 38 L27 39 Q34 42 29.500 47 Q36 50 31.500 55 Q34 60 28 63 L23 66 Z', '#fffdf6', 3) +
        line('M29 47.500 H19 M31 55.500 H19', ink, 2.6) + line('M7 43 8 57 M13 41 13.500 57', '#7a5fc0', 2.8))) + star(90, 15, .7) + star(9, 92, .5);
  },
  build(k) {
    const T = k.THREE, { mix } = k, clamp = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const add = (g, { at = [0, 0, 0], color, ...o }) => k.add(g, { ...o, at: [at[0] + OFF, at[1], at[2] + FWD], color: typeof color === 'function' ? (x, y, z, a, b, c) => color(x - OFF, y, z - FWD, a, b, c) : color });
    const lit = (nx, ny, nz) => .5 + ny * .32 + nz * .2 - nx * .1, G = 'gold', W = 'timber', M = { part: 'motion' };
    // ---- paint
    const ramp = (lo, mid, hi, a = .05, b = .75) => (x, y, z, nx, ny, nz) => { const l = lit(nx, ny, nz); return mix(mix(lo, mid, sm(a, b, l)), hi, .8 * sm(.72, 1, l)); };
    const gold = ramp('#a04f14', '#ffcf4a', '#fff8cc'), burg = ramp('#5a0626', '#d81c48', '#ffa08c'), mint = ramp('#0a7a6a', '#4bf0b8', '#eafff2');
    const walnut = (x, y, z, nx, ny, nz) => { const l = lit(nx, ny, nz), g = .5 + .5 * Math.sin(Math.atan2(z, x) * 5 + y * 13 + Math.sin(y * 31)); return mix(mix(mix('#3e1720', '#b05a2c', sm(.05, .85, l)), '#e8964e', .45 * g * l), '#ffd49a', .6 * sm(.76, 1, l)); };
    const knob = (y, r, h, c = gold, n = 9) => k.add(k.turn([[r * .6, -h / 2], [r, -h * .22], [r, h * .22], [r * .6, h / 2]], n), { surface: G, at: [0, y, 0], color: c });
    // a round limb through points, with rings only where I ask for them (us, 0..1) and closed, blunt ends where the radius falls to 0
    const limb = (points, us, r, n = 6) => {
      const c = new T.CatmullRomCurve3(points.map(q => new T.Vector3(...q))), pos = [], idx = [], X = new T.Vector3(), Y = new T.Vector3(), up = new T.Vector3();
      us.forEach((u, i) => {
        const q = c.getPointAt(u), d = c.getTangentAt(u); if (!i) up.set(Math.abs(d.y) > .8 ? 1 : 0, Math.abs(d.y) > .8 ? 0 : 1, 0);
        X.crossVectors(up, d).normalize(); Y.crossVectors(d, X); up.copy(Y); const w = Math.max(typeof r === 'function' ? r(u) : Array.isArray(r) ? r[i] : r, .0004);
        for (let j = 0; j < n; j++) { const a = j / n * 2 * Math.PI, e = q.clone().addScaledVector(X, Math.cos(a) * w).addScaledVector(Y, Math.sin(a) * w); pos.push(e.x, e.y, e.z); if (i) { const A = (i - 1) * n + j, B = (i - 1) * n + (j + 1) % n; idx.push(A, B, B + n, A, B + n, A + n); } }
      });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const even = n => Array.from({ length: n + 1 }, (_, i) => i / n), FIN = [0, .28, .55, .78, .93, 1], BLUNT = [.7, 1.04, .98, 1.03, .76, 0].map(v => v * .034);

    // ---- the pole: three lengths that slide into each other, walnut in gold collars
    k.add(k.turn([[.03, -.86], [.037, -.8], [.04, -.6], [.035, -.52]], 9), { surface: W, color: walnut });
    k.add(k.turn([[.03, -.52], [.036, -.46], [.036, -.24], [.027, -.15]], 9), { surface: W, color: walnut });
    knob(-.52, .056, .07); knob(-.142, .046, .045); knob(.142, .046, .045);
    k.add(k.turn([[.052, -.5], [.054, -.485], [.054, -.468], [.04, -.455]], 10), { surface: G, color: burg });
    k.add(k.turn([[0, -1.0], [.04, -.985], [.066, -.945], [.066, -.915], [.045, -.885]], 10), { surface: G, color: burg });
    knob(-.865, .06, .06);
    // the grip: burgundy leather, wound
    k.add(k.turn([[.024, -.135], ...Array.from({ length: 7 }, (_, i) => [.0225 + (i % 2) * .005, -.12 + i * .04]), [.024, .135]], 7), { surface: W, color: (x, y, z, nx, ny, nz) => mix(mix('#5a1030', '#c23a4c', sm(.1, .85, lit(nx, ny, nz))), '#ffb08a', .35 * (Math.sin(y * 105 + Math.atan2(z, x)) > .6)) });
    // the neck, leaning out to where things are kept
    k.add(limb([[0, .13, 0], [0, .185, 0], [OFF * .45, .245, FWD * .45], [OFF * .95, .31, FWD * .95], [OFF, .37, FWD], [OFF, .6, FWD]], even(7), u => .031 + .012 * sm(.3, .8, u), 8), { surface: W, color: walnut });

    // ---- the trigger in its guard, under the hand, and the knob the cords run to
    k.add(limb([[-.028, -.168, .012], [-.092, -.172, .036], [-.128, -.225, .05], [-.108, -.305, .042], [-.032, -.345, .012]], even(8), .0145, 5), { surface: G, color: gold });
    k.add(limb([[-.026, -.195, .01], [-.062, -.212, .024], [-.074, -.25, .029], [-.058, -.3, .023]], [0, .35, .65, .92, 1], [.016, .017, .015, .013, 0], 5), { surface: G, color: burg });
    const KNOT = [-OFF * .28, .292, -FWD * .28 + .042];
    add(k.turn([[.03, -.014], [.034, .006], [0, .02]], 8), { surface: G, at: KNOT, rot: [78, 0, 0], color: gold });

    // ---- the scissor linkage
    for (const s of [-1, 1]) {
      const z = s * .052;
      add(limb([[-s * .115, .325, z], [-s * .06, .39, z], [0, .44, z], [s * .1, .475, z], [s * .19, .505, z * .6], [s * .237, .565, z * .15], [s * .238, .63, 0]], even(8), .026), { surface: G, color: gold });
      add(k.ring(.026, .0105, 8, 4), { surface: G, at: [-s * .125, .31, z], color: burg });
      // cuffs: enamel, gold lipped, a mint stud
      const T0 = { surface: G, at: [s * .236, .6, 0], rot: [0, 0, s * 4] };
      add(k.turn([[.024, -.045], [.046, -.036], [.06, .036], [.05, .04]], 9), { ...T0, color: burg });
      add(k.turn([[.056, .022], [.069, .03], [.069, .045], [.05, .05]], 9), { ...T0, color: gold });
      add(k.gem(.021), { surface: G, at: [s * .238, .598, .058], color: mint });
      // the cord, from the tail of each arm to the pulley
      add(k.tube([[-s * .125, .32, z], [(-s * .125 + KNOT[0]) / 2, .245, (z + KNOT[2]) / 2 + .02], KNOT], .0105, 6, 4), { surface: G, color: mint });
    }
    add(k.turn([[.02, -.075], [.05, -.07], [.05, .07], [.02, .078]], 8), { surface: G, at: [0, .44, 0], rot: [90, 0, 0], color: gold });
    add(k.turn([[.036, 0], [.03, .018], [0, .026]], 8), { surface: G, at: [0, .44, .07], rot: [90, 0, 0], color: mint });

    // ---- the shelf, with some of the wall
    const ST = CY - H - .002, SH = .042, flat = (pts, d, b) => k.plate(pts, d, b).rotateX(90 * D);
    const back = [[.172, -.13], [.125, -.16], [.1, -.14], [.06, -.172], [.022, -.155], [-.03, -.168], [-.062, -.15], [-.11, -.17], [-.172, -.14]];
    add(flat([[-.172, .1], [-.12, .16], [.12, .16], [.172, .1], ...back], SH, 0), { surface: W, at: [0, ST - SH / 2, 0], color: (x, y, z, nx, ny, nz) => mix(mix(walnut(x, y, z, nx, ny, nz), '#ffd9a0', .75 * sm(-.13, -.19, z)), '#2c0f20', .4 * sm(.17, .1, Math.hypot(x, z)) * (ny > .5)) });
    add(k.turn([[.045, -.1], [.054, -.075], [.075, -.045], [.12, -.02], [.125, 0]], 10), { surface: W, at: [0, ST - SH, 0], color: walnut });
    // lace edging, the enamelled kind
    const edge = [[-.176, -.07], [-.176, .02], [-.176, .102], [-.123, .165], [-.041, .165], [.041, .165], [.123, .165], [.176, .102], [.176, .02], [.176, -.07]];
    for (let i = 0; i < edge.length - 1; i++) {
      const [a, b] = [edge[i], edge[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], w = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx) / D, mid = [(a[0] + b[0]) / 2, ST - .012, (a[1] + b[1]) / 2];
      add(k.plate([[-w / 2, .012], [-w / 2, -.028], [-w * .36, -.052], [0, -.066], [w * .36, -.052], [w / 2, -.028], [w / 2, .012]], .014, 0), { surface: G, at: mid, rot: [0, ry, 0], color: (x, y, z, ...n) => mix(mint(x, y, z, ...n), '#fffdf0', .75 * sm(ST - .03, ST - .005, y)) });
    }

    // ---- the tin
    const Q = { ...M, at: [0, CY, 0] }, tinGold = gold;
    add(k.turn([[0, -H], [R - .012, -H], [R, -H + .01], [R, -H + .03], [R - .008, -H + .036], [R - .008, H - .036], [R, H - .03], [R, H - .01], [R - .012, H], [R - .024, H - .012], [.03, H - .012], [0, H - .012]], 16), { ...Q, color: (x, y, z, ...n) => { const h = y - CY; return Math.abs(h) > H - .034 ? tinGold(x, y, z, ...n) : mix(mint(x, y, z, n[0], n[1] + .2, n[2]), '#0b8d86', .5 * sm(.05, -.09, h)); } });
    const wrap = (g, lift) => k.bend(g, v => { const r = R - .008 + lift + v.z, a = v.x / R; v.x = Math.sin(a) * r; v.z = Math.cos(a) * r; }), round = g => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const h = Math.hypot(p.getX(i), p.getZ(i)); n.setXYZ(i, p.getX(i) / h, 0, p.getZ(i) / h); } return g; };
    const slim = g => { const q = g.toNonIndexed(), p = q.attributes.position, o = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); if (b.clone().sub(a).cross(c.clone().sub(a)).length() > 1e-9) for (const e of [a, b, c]) o.push(e.x, e.y, e.z); } const n = new T.BufferGeometry(); n.setAttribute('position', new T.Float32BufferAttribute(o, 3)); return n; };
    const at = (g, x, y) => g.translate(x, y, 0);
    for (const turn of [0, 180]) {
      const O = { ...Q, rot: [0, turn, 0] }, disc = (r, n, sx, sy, x, y, lift, color, r0 = 0) => add(round(wrap(at(slim(new T.RingGeometry(r0, r, n, r0 ? 1 : 2)).scale(sx, sy, 1), x, y), lift)), { ...O, color });
      disc(.094, 16, 1, .97, 0, 0, .006, burg, .078); disc(.081, 16, 1, .97, 0, 0, .007, (x, y) => mix('#ffe2a6', '#fffbe8', sm(-.08, .05, y - CY)));
      const peach = (x, y, z) => { const u = (turn ? -x : x) + .022, v = y - CY - .012; return mix(mix('#fff0a0', '#ff9a30', sm(.0, .05, Math.hypot(u, v))), '#e8323c', sm(.045, .095, Math.hypot(u, v))); };
      disc(.045, 10, 1, 1.12, .018, -.012, .011, peach); disc(.045, 10, 1, 1.12, -.018, -.012, .014, peach);
      add(wrap(at(k.plate([[0, 0], [.02, .028], [.056, .03], [.045, .008], [.02, -.004]], .008, 0), -.004, .03), .014), { ...O, color: (x, y) => mix('#0c7a48', '#5fe07a', sm(.03, .06, y - CY)) });
    }

    // ---- the gloves: padded, white, best behaviour. The right one glows by next to nothing: that gives it a mesh of its own to move
    const GX = .236, GY = .62;
    for (const s of [-1, 1]) {
      const O = { ...M, surface: 'rubber', glow: s < 0 ? 0 : .001 };
      const white = (x, y, z, nx, ny, nz) => { const l = lit(nx * .6 - s * nx * .1, ny, nz); return mix(mix(mix('#8f7ccc', '#fff6e6', sm(-.05, .5, l)), '#ffffff', sm(.6, .9, l)), '#8a6cc0', .6 * sm(R + .03, R + .006, Math.hypot(x, z)) * (y < CY + H)); };
      const P = (phi, r, y) => [s * Math.cos(phi * D) * r, CY + y, Math.sin(phi * D) * r];
      for (let i = 0; i < 3; i++) { const y = -.072 + i * .064, f = (i - 1) * .006, reach = [40, 47, 43][i]; add(limb([P(-22, R + .046, y - .012), P(-4, R + .046, y - .004), P(16, R + .034, y + f), P(reach, R + .024, y + f + .004)], FIN, BLUNT, 6), { ...O, color: white }); }
      add(k.ball(1, 9, 6), { ...O, at: [s * (R + .045), CY - .02, -.045], scale: [.047, .118, .083], color: white });
      add(limb([[s * .185, CY - .02, -.03], [s * .2, CY + .075, -.02], [s * .186, CY + .145, -.004], [s * .145, CY + .178, .01], [s * .1, CY + .17, .018]], [0, .22, .4, .58, .76, .9, .97, 1], [.036, .041, .038, .041, .043, .036, .021, 0], 6), { ...O, color: white });
      add(limb([[s * GX, GY - .02, 0], [s * .228, GY + .05, -.012], [s * .19, GY + .11, -.03]], even(3), u => .046 + .01 * u, 8), { ...O, color: white });
      add(k.ring(.05, .02, 10, 5), { ...O, at: [s * GX, GY + .034, 0], rot: [90, s * 6, 0], color: white });
      for (const z of [-.085, -.047, -.009]) add(limb([[s * .214, CY - .075, z], [s * .226, CY - .02, z], [s * .21, CY + .045, z]], even(3), [.003, .0085, .0085, .003], 4), { ...O, color: '#7258c4' });
    }

    // ---- the halo
    const HY = CY + .285;
    add(k.ring(.13, .018, 18, 5), { ...M, glow: 1, at: [0, HY, 0], rot: [78, 0, 0], color: (x, y, z) => mix('#ffb020', '#ffe88a', .5 + z * 3) });

    // ---- somebody tried a ladder first
    const L = (g, o) => add(g, { surface: G, color: burg, ...o });
    for (const x of [-.032, .032]) L(k.box(.014, .235, .016, 0), { at: [x, ST + .108, -.152], rot: [8, 0, 0] });
    for (let i = 0; i < 4; i++) L(k.box(.062, .013, .012, 0), { at: [0, ST + .035 + i * .05, -.162 + i * .007], rot: [8, 0, 0], color: gold });

    const E = new T.Euler(), qn = new T.Quaternion(), v = new T.Vector3();
    // turn a mesh about a point of the head (w) and then move it
    const pose = (m, w, rot, by, home) => { m.quaternion.copy(qn.setFromEuler(E.set(...rot))); v.set(w[0] + OFF, w[1], w[2] + FWD); m.position.copy(v).sub({ x: home[0], y: home[1], z: home[2] }); v.applyQuaternion(qn); m.position.sub(v); m.position.x += by[0]; m.position.y += by[1]; m.position.z += by[2]; };
    return {
      pivot: [OFF, CY, FWD],
      animate({ t, power, pivot, home }) {
        const [tin, gl, gr, halo] = pivot.children; if (!halo) return;
        // every five seconds the tin tips one way and then the other, and is patted straight
        const f = (t % 5) / 5, tip = f > .62 ? Math.sin((f - .62) / .38 * Math.PI * 3) * .17 * Math.sin((f - .62) / .38 * Math.PI) * (1 - power) : 0;
        const open = sm(0, .4, power), hop = sm(.2, 1, power), pat = (1 - power) * (tip ? .3 : 1);
        const s = tip > 0 ? -1 : 1;      // the edge it rocks on
        pose(tin, hop ? [0, CY, 0] : [s * R, CY - H, 0], [0, hop * Math.PI * 2, tip], [0, hop * (.14 + .012 * Math.sin(t * 7)), 0], home);
        for (const [m, q] of [[gl, -1], [gr, 1]]) {
          const lean = Math.max(0, -q * tip);      // the side it leans to gives way
          pose(m, [q * GX, GY, 0], [.03 * Math.sin(t * 2.1 + q) * pat, 0, -q * (.05 * Math.max(0, Math.sin(t * 2.6 + q * 1.57)) * pat + lean * .8 + open * (.42 + .05 * Math.sin(t * 24 + q)))], [0, 0, 0], home);
        }
        pose(halo, [0, HY, 0], [.06 * Math.sin(t * 1.4), 0, .05 * Math.sin(t * 1.1) + tip * .9], [-tip * .25, .008 * Math.sin(t * 2) + hop * .1, 0], home);
      },
    };
  },
};
