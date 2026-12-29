// A rotisserie on a stick, without the bird: it got down. The oven timer that was never answered is trussed up on the spit in
// its place and goes round over the coals. It glares for a while, rolls right over (there is a second, louder face on the back)
// and glares again; a hit or a cast sets it off, and it whirls and rattles while the fire jumps.
const AX = [0, .77, 0], R = .155, OFF = -.15, FWD = .115;      // the spit runs along x through here, bell and all it needs .2 clear

export default {
  id: 'sg_the_spit', name: "The Spit", base: 'staff', slot: 'main_hand', cls: 'hexer',
  note: 'The bird got down. The timer is taking its turn.',
  hold: { turn: -12, tilt: 0 },
  sky: 'orchid',
  icon(K) {
    const { path, line, face, oval, group, repeat, mirror } = K, ink = K.ink;
    const arm = 'M46 82 Q22 79 21 58 Q21 42 22 30', crown = 'M25 31 27 17 34 25 37 8 45 19 50 3 55 19 63 8 66 25 73 17 75 31';
    return group('translate(6 9.5) rotate(24 50 50) scale(.76)',
      path('M44 92H56L55 134 50 142 45 134Z', 'brass', 2.8) + line('M45 113 55 107 M45 121 55 115 M46 129 54 123', '#5a1f10', 2.8) +
      path('M44 87H56L70 101 63 101 61 107 55 102 50 108 45 102 39 107 37 101 30 101Z', '#fffaf0', 2.8) + line('M47 92 43 99 M50 92V101 M53 92 57 99', '#e0a08c', 1.8) +
      line(crown, ink, 9.4) + line(crown, '#ff5a10', 5.4) + line(crown, '#ffd84a', 2.2) +
      mirror(line(arm, ink, 11) + line(arm, '#4a62b0', 6.4) + line('M46 82 Q25 79 22 63', '#e8702a', 6.4) + line('M19.6 57 Q19.6 44 20.6 33', '#c9d8ff', 1.8) +
        path('M18 31 Q8 24 10 7 Q15 17 21 19 Q20 11 24 5 Q29 20 26 31Z', 'steel', 2.4) + path('M15 28H29V34H15Z', 'gold', 2.2)) +
      path('M28 80 Q22 66 29 58 Q32 65 36 66 Q35 58 41 53 L50 60 59 53 Q65 58 64 66 Q68 65 71 58 Q78 66 72 80Z', '#ff6a14', 2.4) + face('M34 80 Q31 72 33 68 Q39 72 42 66 L50 72 58 66 Q61 72 67 68 Q69 72 66 80Z', '#ffd23c') +
      path('M25 77H75Q70 89 50 89 Q30 89 25 77Z', 'brass', 2.6) +
      repeat(3, i => path('M' + (34 + i * 16) + ' 82 q-4 8 0 10 q4 -2 0 -10Z', '#ffc62e', 1.6)) +
      line('M3 47H22', ink, 9) + line('M4 47H22', '#9fb4ee', 4.6) + path('M8 40 H15 V54 H8Z', 'gold', 2.2) + line('M5 47V35', ink, 8) + line('M5 47V35', '#7f97dd', 4) + oval(4, 32, 5.6, 6.4, '#ff3a30', 2.4) +
      line('M78 47H96', ink, 8) + path('M80 41 97 47 80 53Z', 'gold', 2.2) +
      path('M43 24 Q50 14 57 24Z', 'gold', 2.4) + oval(50, 46, 25.5, 25.5, '#19b7a6', 3) + line('M30 38 Q34 27 45 24.4', '#c8fff0', 2.8) + oval(50, 46.5, 19.5, 19.5, '#ffe6b0', 2.4) + oval(48, 44, 14, 13, '#fff9e4', 0) +
      mirror(line('M27.8 36 V57', ink, 5.6) + line('M27.8 36 V57', '#fff6dc', 3) + line('M27.8 41V45 M27.8 50V54', '#e02a3c', 3)) +
      mirror(oval(41.6, 43.5, 6.2, 6.4, '#ffffff', 1.8) + oval(43.4, 45.4, 2.9, 3.1, ink, 0) + path('M34.5 42 L34 34.5 L48 40.5 L47.5 44.5Z', '#19b7a6', 1.6) + line('M33 34 L48 41', ink, 4.6)) +
      path('M47.6 43 H52.4 L53.4 54.5 H46.6Z', '#f2332c', 1.8) + line('M41 61.5 Q50 53.5 59 61.5', ink, 3.2)) + K.star(82, 82, .8) + K.star(13, 22, .6);
  },
  build(k) {
    const T = k.THREE, { mix } = k, D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const M = { part: 'motion' }, IR = 'iron', CL = 'cloth', WX = null;
    // the whole head sits a little off the shaft, out and forward of the wearer's hood. Everything on it is modelled and painted as if centred
    const add = (g, { at = [0, 0, 0], color, ...o }) => k.add(g, { ...o, at: [at[0] + OFF, at[1], at[2] + FWD], color: typeof color === 'function' ? (x, y, z, a, b, c) => color(x - OFF, y, z - FWD, a, b, c) : color });
    const facet = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
    const lit = (nx, ny, nz) => .5 + ny * .32 + nz * .2 - nx * .12;
    // ---- paint
    // steel that has been over the fire for a hundred years: soot, plum and blue away from it, straw and orange towards it
    const steel = (x, y, z, nx, ny, nz) => {
      const l = lit(nx, ny, nz), hot = sm(.7, .47, y) * sm(.3, .42, y), tip = sm(.98, 1.15, y);
      let c = mix(mix('#222848', '#86a2ea', l), mix('#7a1c10', '#ff8a34', l), hot);
      c = mix(c, mix('#c9703a', '#ffe9b8', l), tip);
      c = mix(c, '#120d22', .6 * (1 - sm(.1, .5, l)));
      return mix(c, '#fff0d6', .6 * sm(.76, 1, l));
    };
    const copper = (x, y, z, nx, ny, nz) => mix(mix('#6e2412', '#ff9a4a', sm(.08, .85, lit(nx, ny, nz))), '#ffe6b0', .75 * sm(.74, 1.02, lit(nx, ny, nz)));
    const brass = (x, y, z, nx, ny, nz) => mix(mix('#7c3b10', '#ffc246', sm(.05, .8, lit(nx, ny, nz))), '#fff6c8', .8 * sm(.72, 1.02, lit(nx, ny, nz)));
    const twine = (x, y, z, nx, ny, nz) => mix('#8c5a35', '#ffe7bd', sm(.1, .85, lit(nx, ny, nz)) * .8 + .2 * Math.sin(y * 420 + Math.atan2(z, x) * 2) ** 2);

    // ---- the shaft: a twisted fire iron, copper where hands and heat have worn it
    const twist = (y0, y1, r, turns, n) => facet(k.bend(k.turn(Array.from({ length: n + 1 }, (_, i) => [r * (1 - .28 * Math.abs(i / n * 2 - 1) ** 6), y0 + (y1 - y0) * i / n]), 4), v => { const a = (v.y - y0) / (y1 - y0) * turns * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); [v.x, v.z] = [v.x * c - v.z * s, v.x * s + v.z * c]; }));
    const bar = (x, y, z, nx, ny, nz) => mix(copper(x, y, z, nx, ny + .25 * Math.sin(y * 60), nz), '#3a2350', .55 * sm(-.3, -.8, y) + .3 * sm(.35, .5, y));
    k.add(twist(-.8, -.135, .038, 1.5, 15), { surface: IR, color: bar });
    k.add(k.bend(twist(.135, .395, .042, .5, 6), v => { const u = sm(.1, .4, v.y); v.x += OFF * u; v.z += FWD * u; }), { surface: IR, color: bar });
    // the grip: a wooden core bound in butcher's twine
    k.add(k.turn([[.024, -.14], ...Array.from({ length: 11 }, (_, i) => [.0225 + (i % 2) * .005, -.125 + i * .025]), [.024, .14]], 7), { surface: CL, color: twine });
    const collar = (y, r, h) => k.add(k.turn([[r - .018, -h / 2], [r, -h / 4], [r, h / 4], [r - .018, h / 2]], 8), { surface: IR, color: brass, at: [0, y, 0] });
    collar(-.142, .046, .042); collar(.142, .046, .042); collar(-.79, .052, .046);
    // the foot: the sharp end of the old spit
    k.add(facet(k.turn([[0, -1.02], [.026, -.9], [.03, -.86], [.047, -.835], [.03, -.8]], 6)), { surface: IR, color: steel });

    // ---- the paper frill off the drumstick, worn as a ruff
    const FY = .322, FH = .105, n = 12;
    for (const inner of [0, 1]) {
      const g = new T.CylinderGeometry(.05, .13, FH, n * 2, 2, true);
      k.bend(g, v => { const d = .5 - v.y / FH, w = Math.cos(Math.atan2(v.z, v.x) * n), o = 1 + .13 * d * w + .55 * d * (1 - d); v.x *= o; v.z *= o; v.y -= .02 * d * w; });
      if (inner) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]]; }
      add(facet(g), { surface: CL, at: [0, FY, 0], scale: inner ? .97 : 1, color: (x, y, z) => { const d = .5 - (y - FY) / FH, w = Math.cos(Math.atan2(z, x) * n); return inner ? '#a8606e' : mix(mix('#e8c6a8', '#ffffff', sm(0, .4, d) * .4 + .6 * sm(-1, .6, w)), '#ff3a30', sm(.8, .95, d) * .8); } });
    }

    // ---- the drip pan and the cradle
    add(k.turn([[.03, .355], [.055, .385], [.05, .41], [.135, .447], [.16, .492], [.146, .497], [0, .462]], 14), { surface: IR, color: (x, y, z, ...m) => mix(copper(x, y, z, ...m), '#5a1408', y < .496 && Math.hypot(x, z) < .15 && m[1] > .3 ? .6 : 0) });
    for (const s of [-1, 1]) {
      add(facet(k.tube([[s * .05, .425, 0], [s * .15, .455, 0], [s * .228, .545, 0], [s * .25, .66, 0], [s * .25, .8, 0], [s * .243, .9, 0], [s * .252, .97, 0]], u => .038 - .008 * u, 11, 5)), { surface: IR, color: steel });
      // carving-fork horns
      add(facet(k.tube([[s * .25, .95, 0], [s * .298, 1.0, 0], [s * .328, 1.06, 0], [s * .318, 1.17, 0]], u => .028 * (1 - u * .96), 5, 4)), { surface: IR, color: steel });
      add(facet(k.tube([[s * .25, .94, 0], [s * .24, 1.0, 0], [s * .246, 1.05, 0], [s * .268, 1.13, 0]], u => .024 * (1 - u * .96), 4, 4)), { surface: IR, color: steel });
      add(k.turn([[.03, -.022], [.044, 0], [.03, .022]], 8), { surface: IR, color: brass, at: [s * .248, .945, 0], rot: [0, 0, -s * 6] });
      // the bearing the spit turns in
      add(k.turn([[.02, -.036], [.062, -.024], [.062, .024], [.02, .036]], 11), { surface: IR, color: brass, at: [s * .25, AX[1], 0], rot: [0, 0, 90] });
    }

    // ---- the heating element: one long glowing coil thrown up into a crown
    const el = [[-.25, .852, -.012]], N = 7; for (let i = 0; i <= N * 6; i++) { const u = i / (N * 6), a = (156 - 132 * u) * D, w = .5 - .5 * Math.cos(u * N * 2 * Math.PI), big = .5 + .5 * Math.sin(u * Math.PI), r = .216 + (.035 + .09 * big) * w; el.push([Math.cos(a) * r * 1.03, AX[1] + Math.sin(a) * r, -.012]); }
    el.push([.25, .852, -.012]);
    add(facet(k.tube(el, .0145, N * 6, 4)), { glow: .9, color: (x, y, z) => mix('#ff360a', '#ffb02e', sm(.22, .335, Math.hypot(x, y - AX[1]))) });
    // hot fat, gone to jewels along the rim of the pan
    for (const [a, r, l] of [[84, .024, .1], [32, .017, .07], [140, .02, .08], [-90, .024, .095]]) { const q = a * D; add(k.turn([[0, -l], [r * .9, -l + r * .6], [r * .8, -l + r * 1.6], [r * .4, 0]], 6), { glow: .9, at: [Math.cos(q) * .152, .49, Math.sin(q) * .152], color: (x, y, z, nx, ny, nz) => mix(mix('#b84a04', '#ffb81c', lit(nx, ny, nz)), '#fff2a8', sm(.75, 1.05, lit(nx, ny, nz))) }); }

    // ---- two feathers it left behind, done to a crisp
    const feather = (at, rot, s) => {
      const L = .3, pts = [[-.004, 0], [.004, 0], [.03, .055], [.044, .12], [.036, .135], [.046, .19], [.03, .205], [.026, .255], [0, L], [-.022, .25], [-.034, .17], [-.026, .15], [-.034, .1], [-.022, .045]];
      add(k.bend(k.plate(pts, .012, 0), v => { v.x += v.y * v.y * .9; v.z += v.y * v.y * 1.1 - Math.abs(v.x) * .2; }), { surface: CL, at, rot, scale: s, color: (x, y, z) => { const d = Math.hypot(x - at[0], y - at[1], z - at[2]) / (L * s); return mix(mix('#fff0a0', '#ffa42a', sm(.05, .55, d)), '#a83410', sm(.6, 1, d)); } });
      add(k.bend(k.plate([[-.006, -.02], [.006, -.02], [.002, .24], [-.002, .24]], .022, 0), v => { v.x += v.y * v.y * .9; v.z += v.y * v.y * 1.1; }), { surface: CL, at, rot, scale: s, color: '#fff3cc' });
    };
    feather([-.02, .275, .03], [-8, 0, 92], 1); feather([-.02, .262, .0], [6, 0, 124], .85);

    // ==== what turns: spit, forks, gear and crank (iron), the timer (smooth enamel)
    const turnX = [0, 0, 90];
    add(k.rod(.018, .66, 7), { ...M, surface: IR, color: steel, at: [-.02, AX[1], 0], rot: turnX });
    add(facet(k.turn([[.018, -.012], [.032, .004], [0, .06]], 6)), { ...M, surface: IR, color: steel, at: [.292, AX[1], 0], rot: [0, 0, -90] });
    for (const s of [-1, 1]) {
      add(k.turn([[.017, -.018], [.036, 0], [.017, .018]], 7), { ...M, surface: IR, color: brass, at: [s * .196, AX[1], 0], rot: turnX });
      for (const a of [45, 135, 225, 315]) { const c = Math.cos(a * D), m = Math.sin(a * D); add(facet(k.tube([[s * .196, AX[1] + c * .02, m * .02], [s * .19, AX[1] + c * .07, m * .062], [s * .172, AX[1] + c * .086, m * .07], [s * .125, AX[1] + c * .08, m * .064]], u => .013 - .004 * u, 3, 3)), { ...M, surface: IR, color: steel }); }
    }
    const teeth = [], Z = 9; for (let i = 0; i < Z; i++) for (const [o, r] of [[-.3, .06], [-.16, .088], [.16, .088], [.3, .06]]) { const a = (i + o) / Z * 2 * Math.PI; teeth.push([Math.cos(a) * r, Math.sin(a) * r]); }
    add(k.plate(teeth, .034, 0), { ...M, surface: IR, color: (x, y, z, ...m) => mix(mix('#a85a14', '#ffd05a', sm(.05, .088, Math.hypot(y - AX[1], z))), brass(x, y, z, ...m), .5), at: [-.312, AX[1], 0], rot: [0, 90, 0] });
    add(k.plate([[-.024, -.03], [.024, -.03], [.017, .13], [-.017, .13]], .026, .006), { ...M, surface: IR, color: steel, at: [-.348, AX[1], 0], rot: [0, 90, 0] });
    add(k.turn([[.014, 0], [.016, .02], [.033, .04], [.027, .082], [.031, .1], [0, .118]], 8), { ...M, surface: IR, color: (x, y, z, nx, ny, nz) => mix(mix('#7a0f1c', '#ff5a3a', sm(.1, .8, lit(nx, ny, nz))), '#ffe0b0', .6 * sm(.78, 1, lit(nx, ny, nz))), at: [-.35, AX[1] + .108, 0], rot: [0, 0, 90] });

    // ---- the timer
    const enamel = (x, y, z, nx, ny, nz) => { const l = lit(nx, ny * .8, Math.abs(nz) * 1.2); return Math.hypot(x, y - AX[1]) < .127 && Math.abs(z) > .066 ? '#7a3a1c' : mix(mix('#08555f', '#45dcc4', sm(.12, .85, l)), '#f2fff0', .7 * sm(.82, 1.08, l)); };
    add(k.turn([[.118, -.08], [.126, -.07], [.136, -.084], [.149, -.072], [R, -.035], [R, .035], [.149, .072], [.136, .084], [.126, .07], [.118, .08]], 18), { ...M, surface: WX, color: enamel, at: AX, rot: [90, 0, 0] });
    const dome = (w, h, d, a, b) => new T.SphereGeometry(1, a, b, 0, 2 * Math.PI, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(w, h, d);
    for (const back of [0, 1]) {
      const O = { ...M, surface: WX, at: AX, rot: [0, back * 180, 0] }, put = (g, color, x, y, z, r = 0) => { g.rotateZ(r * D); g.translate(x, y, z); add(g, { ...O, color }); };
      put(new T.CircleGeometry(.119, 18), (x, y) => mix('#fffdf0', '#ffb558', sm(.03, .125, Math.hypot(x, y - AX[1])) * .8), 0, 0, .079);
      for (let i = 0; i < 12; i++) { const a = i * 30 * D; put(new T.PlaneGeometry(i % 3 ? .009 : .016, .02), i ? '#5a2030' : '#e0202c', Math.sin(a) * .104, Math.cos(a) * .104, .0815, -i * 30); }
      for (const s of [-1, 1]) {
        const e = back ? 1.12 : 1, ex = s * .046, ey = .03;
        put(dome(.036 * e, .039 * e, .027, 8, 3), (x, y, z, nx, ny) => mix('#e9c9b0', '#ffffff', .6 + ny * .5), ex, ey, .078);
        put(new T.CircleGeometry(back ? .012 : .0165, 7), '#1c0c24', ex - s * (back ? 0 : .007), ey - (back ? 0 : .009), .1065 - (back ? 0 : .001));
        if (!back) { const lid = new T.SphereGeometry(.0405, 8, 3, 0, 2 * Math.PI, 0, Math.PI * .47).scale(1, 1.08, .82); lid.rotateX(12 * D); put(lid, (x, y, z, nx, ny, nz) => mix('#0f7a7c', '#5ff0d0', lit(nx, ny, nz)), ex, ey + .003, .079, s * 16); }
        put(k.plate([[-.048, -.01], [.044, -.014], [.048, .006], [-.044, .012]], .028, .006), (x, y, z, nx, ny) => mix('#2a1024', '#8a3a3c', sm(-.2, 1, ny)), ex + s * .004, back ? .09 : .071, .096, s * (back ? -14 : 24));
      }
      // the knob is its nose
      put(k.plate([[-.015, -.032], [.015, -.032], [.011, .034], [-.011, .034]], .044, .008), (x, y, z, nx, ny, nz) => mix('#9c0f1e', '#ff5638', sm(-.2, 1, nz + ny * .5)), 0, -.01, .097);
      if (back) { put(dome(.034, .031, .008, 10, 2), '#3a0a1c', 0, -.068, .079); put(new T.CircleGeometry(.02, 7).scale(1, .6, 1), '#ff6a5c', 0, -.083, .089); }
      else put(k.tube([[-.048, -.086, 0], [-.024, -.064, .002], [.012, -.062, .002], [.046, -.081, 0]], u => .0095 * (1 - .4 * Math.abs(u * 2 - 1) ** 3), 5, 4), '#3a0a1c', 0, 0, .081);
    }
    // the bell on its head, and the twine it is trussed with
    add(k.turn([[.05, 0], [.054, .01], [.036, .032], [.013, .04], [0, .046]], 8), { ...M, surface: WX, color: brass, at: [0, AX[1] + R - .006, 0] });
    for (const s of [-1, 1]) add(k.ring(1, .15, 16, 3), { ...M, surface: WX, color: (x, y, z) => Math.sin(Math.atan2((y - AX[1]) / .127, z / .092) * 4 + .4) > 0 ? '#fff6dc' : '#e02a3c', at: [s * .1, AX[1], 0], rot: [0, 90, 0], scale: [.092, .127, .1] });

    // ---- the fire: tongues out of the pan, short enough to let the timer by
    const tongue = (a, r, h, w) => { const q = a * D, x = Math.cos(q) * r, z = Math.sin(q) * r; add(k.bend(k.turn([[w * .7, 0], [w, h * .25], [w * .62, h * .58], [0, h]], 5), v => { const u = clamp(v.y / h); v.x += Math.cos(q) * .035 * u * u + .014 * Math.sin(u * 5 + a); v.z += Math.sin(q) * .035 * u * u; }), { ...M, glow: 1, at: [x, .478, z], color: (px, y) => mix(mix('#fff08a', '#ff9a18', sm(.49, .53, y)), '#ff3a0c', sm(.53, .47 + h, y)) }); };
    for (let i = 0; i < 8; i++) { const a = 22.5 + i * 45, side = Math.abs(Math.cos(a * D)); tongue(a, .11, (i % 2 ? .13 : .1) + .06 * side, .036); }

    const FIRE = .478;
    return {
      pivot: [OFF, AX[1], FWD],
      animate({ t, walk, power, pivot }) {
        // glare for most of five seconds, then roll right over; the crank and the gear are on the same spit
        const n = Math.floor(t / 5), f = t / 5 - n, u = clamp((f - .52) / .48), roll = n + u * u * (3 - 2 * u);
        const a = roll * Math.PI * 2 + .1 * Math.sin(t * 1.7) * (1 - u) + power * Math.PI * 4 + power * .16 * Math.sin(t * 46);
        const [spit, timer, fire] = pivot.children;
        for (const m of [spit, timer]) if (m) { m.rotation.x = a; m.position.set(-OFF, FWD * Math.sin(a) - AX[1] * Math.cos(a), -AX[1] * Math.sin(a) - FWD * Math.cos(a)); }
        if (fire) { const s = 1 + .1 * Math.sin(t * 9) + .06 * Math.sin(t * 14.3) + power * .9, w = 1 + power * .15; fire.scale.set(w, s, w); fire.position.set(-OFF * w, (FIRE - AX[1]) - FIRE * s, -FWD * w); }
      },
    };
  },
};
