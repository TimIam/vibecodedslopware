// The Prize-Winning Hoe: a true hoe (gooseneck, blade across the haft) grown to the size of a halberd. The haft is still alive,
// a show carrot is the butt spike, three cultivator claws hang behind, and the First Prize rosette is a pinwheel.
const TILT = -25, ROOT = [0, 1.0, .1];                       // the blade's own plane: x across, -y towards the edge, +z off its face
const A = TILT * Math.PI / 180, CA = Math.cos(A), SA = Math.sin(A);
const out = (x, y, z) => [x + ROOT[0], y * CA - z * SA + ROOT[1], y * SA + z * CA + ROOT[2]];
const back = (x, y, z) => { y -= ROOT[1]; z -= ROOT[2]; return [x, y * CA + z * SA, -y * SA + z * CA]; };
const NORMAL = [0, -SA, CA];
const ROSE = [0, -.155, .05];                                 // the rosette's middle, in the blade's plane

export default {
  id: 'sg_prize_hoe', name: "The Prize-Winning Hoe", base: 'great_weapon', slot: 'main_hand', cls: 'butcher',
  note: 'First Prize, Large Tools. The other entrants are compost.',
  hold: { turn: 0, tilt: 0 },
  sky: 'mint', icon(K) {
    const { path, line, face, oval, group, mirror, repeat, star } = K, lf = (x, y, r, z = 1, c = '#5cc23a') => group(`translate(${x} ${y}) rotate(${r}) scale(${z})`, path('M0 0 Q-8 -7 0 -20 Q8 -7 0 0Z', c, 1.9) + face('M0 -1 Q6 -8 0 -18Z', '#c8f56a') + line('M0 -1V-15', '#1f6a2c', 1));
    const frill = (n, r0, r1, c, edge) => path('M' + repeat(n * 2, i => { const a = i * Math.PI / n, r = i & 1 ? r0 : r1; return (i ? 'L' : '') + (r * Math.sin(a)).toFixed(1) + ' ' + (-r * Math.cos(a)).toFixed(1); }) + 'Z', c, 1.7) + line(repeat(n, i => { const a = i * 2 * Math.PI / n; return `M${(r0 * .5 * Math.sin(a)).toFixed(1)} ${(-r0 * .5 * Math.cos(a)).toFixed(1)}L${(r1 * .9 * Math.sin(a)).toFixed(1)} ${(-r1 * .9 * Math.cos(a)).toFixed(1)}`; }), edge, .9);
    return group('translate(4.5 7.5) scale(.9) rotate(39 50 50)',
      mirror(path('M48 5 Q30 -8 25 14 Q31 3 46 14Z', 'steel', 2.2)) +
      lf(50, 2, -34, .95) + lf(50, 2, 34, .95) + lf(50, 3, 0, 1.05, '#7fd644') +
      path('M46 24 Q44 42 46.5 54 Q44 66 46 80 H54 Q56 66 53.5 54 Q56 42 54 24Z', 'hide', 2.6) + line('M48 34 Q47 46 49 56 Q47 68 49 78', '#ffb066', 1.5) +
      line('M54 42 Q42 46 46 51 M46 51 Q58 54 54 60 M54 60 Q43 65 46 70', '#174d22', 4.4) + line('M54 42 Q42 46 46 51 M46 51 Q58 54 54 60 M54 60 Q43 65 46 70', '#8fe04a', 2.3) +
      lf(54, 58, 62, .85) + lf(46, 68, -62, .8) +
      lf(47, 82, -48, .8) + lf(53, 82, 48, .8) +
      path('M39 84 Q39 78 50 80 Q61 78 61 84 Q61 95 51 113 Q40 97 39 84Z', '#ff8420', 2.6) + face('M54 81 Q61 80 60 85 Q59 96 51 111 Q56 94 54 81Z', '#d2430d') + face('M42 83 Q44 81 46 82 Q44 90 47 98 Q41 90 42 83Z', '#ffd07a') + line('M41 90H46 M53 94H57 M45 100H49', '#8f2808', 1.5) + lf(50, 83, -14, .7, '#7fd644') + lf(50, 83, 16, .66) +
      path('M43 3 Q50 -2 57 3 L59 15 H41Z', 'steel', 2.4) +
      path('M42 9 H58 Q61 21 87 24 Q75 43 50 46 Q25 43 13 24 Q39 21 42 9Z', 'steel', 3) +
      face('M42.5 13 Q39 23 19 25.5 Q28 35 50 37 L50 12Z', '#9fd0f055') +
      path('M14 25 Q28 34 50 36.5 Q72 34 86 25 Q75 43 50 45.5 Q25 43 14 25Z', 'edge', 1) +
      mirror(line('M43 12 Q39 22 26 28', '#7a3c0c', 3) + line('M43 12 Q39 22 26 28', '#ffd35c', 1.7)) + line('M17 26 Q30 34 50 36 Q70 34 83 26', '#7a3c0c', 3) + line('M17 26 Q30 34 50 36 Q70 34 83 26', '#ffd35c', 1.7) +
      path('M42 8H58V12.500H42Z', 'gold', 1.6) +
      path('M46 27 L38 51 43 49.5 46 54 53 30Z', '#ffc93c', 1.9) + path('M50 28 L55 54 58.5 49 63 50 56 26Z', '#d3122f', 1.9) +
      group('translate(50 24.5) rotate(-39)', frill(13, 12, 14.8, '#d3122f', '#ff8f78') + frill(11, 8.2, 9.6, '#ffedbd', 'none') + oval(0, 0, 6.2, 6.2, '#ffc93c', 1.3) + path('M-2.6 -2 L.6 -4.4 H1.8 V4.4 H-1.4 V-1.2Z', '#a30428', .5, '#5e0016'))) + star(83, 47, .9) + star(24, 22, .7);
  },
  build(k) {
    const { THREE } = k, { mix } = k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const wob = (x, y, z) => .5 + .25 * Math.sin(x * 41 + y * 23) + .25 * Math.sin(z * 37 - y * 31 + x * 11);

    // ---- the blade
    const side = t => { const u = 1 - t; return [u * u * .066 + 2 * u * t * .10 + t * t * .415, -(2 * u * t * .30 + t * t * .225)]; };
    const L = .47, nick = { 4: .010, 12: .013 };
    const blade = (t0, t1, rows, th0, th1, cols = 16) => k.bend(new THREE.BoxGeometry(1, 1, 1, cols, rows, 1), v => {
      const t = t0 + (t1 - t0) * (.5 - v.y), a = Math.abs(v.x) * 2, [sx, sy] = side(t), col = Math.round((v.x + .5) * cols), w = Math.sign(v.z);
      const edge = t > .995 ? nick[col] || 0 : 0, f = (t - t0) / (t1 - t0), th = (th0 + (th1 - th0) * f) * (1 - .55 * a ** 4);
      v.set(Math.sign(v.x) * sx * a, -L * t * (1 - a * a) + sy * a * a + edge, w * th - .04 * a * a * t);
    });
    const onBlade = (geo, o) => k.add(geo, { ...o, at: ROOT, rot: [TILT, 0, 0], color: (x, y, z) => o.color(...back(x, y, z)) });
    onBlade(blade(0, .77, 5, .042, .028), { surface: 'iron', color: (x, y, z) => {
      const d = -y / L, far = clamp(Math.abs(x) / .4);
      let c = mix('#1f3f68', '#4f86c4', sm(.1, .75, d) * .7 + .3 * wob(x, y, z));
      c = mix(c, '#2c7a6a', (1 - sm(.0, .55, d)) * .35); return mix(c, '#8a6fd0', far * .4);
    } });
    onBlade(blade(.77, 1, 2, .028, .002), { surface: 'iron', color: (x, y) => { const e = sm(.0, .09, -y - (.36 - .62 * x * x)); return mix('#a9c8e4', '#ffffff', e); } });
    // gold ribs, so the blade is also a leaf
    const rib = (n, at, r, segs) => { const pts = []; for (let i = 0; i <= n; i++) { const [x, t] = at(i / n), a = Math.abs(x), [sx, sy] = side(t), th = (.042 - .014 * t / .77) * (1 - .55 * a ** 4); pts.push([Math.sign(x) * sx * a, -L * t * (1 - a * a) + sy * a * a, th - .04 * a * a * t + .002]); }
      onBlade(k.tube(pts, r, segs, 4), { surface: 'gold', color: (x, y) => mix('#c9741a', '#ffdf80', .5 + .5 * Math.sin(x * 19 + y * 13 + 1)) }); };
    rib(12, u => [(u * 2 - 1) * .985, .755], u => .0085 - .004 * Math.abs(u * 2 - 1), 16);
    for (const s of [-1, 1]) { rib(5, u => [s * (.75 + .13 * u), .05 + .68 * u], u => .010 - .003 * u, 7); rib(5, u => [s * (.30 + .30 * u), .30 + .44 * u], u => .009 - .003 * u, 5); }

    // the clasp that holds blade to neck, with a rivet at each end
    const clasp = (x, y, z) => mix('#b8631a', '#ffdc78', clamp(.45 + z * 5 + y * 6));
    onBlade(k.plate([[-.10, -.035], [-.085, .03], [-.05, .045], [.05, .045], [.085, .03], [.10, -.035], [.05, -.05], [-.05, -.05]], .125, .014), { surface: 'gold', color: clasp });
    for (const x of [-.074, .074]) onBlade(k.bend(k.gem(.017), v => { v.x += x; v.z += .064; }), { surface: 'gold', color: (a, b, z) => mix('#a5541a', '#fff0b0', (z - .06) * 50) });

    // ---- the iron head: socket, gooseneck, claws
    const steel = (x, y, z, nx, ny) => mix(mix('#26384c', '#7690ab', clamp(ny * .5 + .5)), '#c9defa', sm(.55, .95, ny) * .5);
    k.add(k.turn([[.03, .76], [.05, .77], [.054, .80], [.045, .83], [.047, .93], [.058, .96], [.062, 1.0], [.05, 1.045], [.03, 1.055]], 10), { surface: 'iron', color: steel });
    k.add(k.tube([[0, 1.0, -.03], [0, 1.035, .03], [0, 1.03, .09], [0, .975, .135]], u => .052 - .008 * u, 8, 8), { surface: 'iron', scale: [1.25, 1, 1], color: steel });
    for (const [s, dx] of [[-1, .15], [0, 0], [1, .15]]) k.add(k.tube([[s * .02, .985, -.02], [s * (.04 + dx * .4), 1.05, -.13], [s * dx, 1.01, -.24], [s * dx * 1.12, .83, -.305]], u => .038 * (1 - u) ** .75 + .003, 8, 5), {
      surface: 'iron', color: (x, y, z, nx, ny) => mix(steel(x, y, z, nx, ny), '#f0f8ff', sm(.93, .80, y) * sm(-.2, -.3, z)) });
    for (const [y, r] of [[.785, .054], [.945, .06]]) k.add(k.ring(r, .015, 10, 5), { surface: 'gold', color: (x, y2, z, nx, ny) => mix('#b8631a', '#ffd970', ny * .5 + .5), at: [0, y, 0], rot: [90, 0, 0] });

    // ---- the living haft
    const calm = y => sm(.11, .3, Math.abs(y)), wx = y => calm(y) * .017 * Math.sin(y * 11 + .6), wz = y => calm(y) * .014 * Math.sin(y * 9 + 2);
    const haft = []; for (let i = 0; i <= 22; i++) { const y = -.60 + i * (1.42 / 22); haft.push([wx(y) * sm(.8, .65, y), y, wz(y) * sm(.8, .65, y)]); }
    const knots = [-.38, .30, .57], fat = y => .0235 + calm(y) * (.014 + .013 * knots.reduce((m, q) => m + Math.exp(-(((y - q) / .035) ** 2)), 0));
    const wood = (x, y, z) => { const r = Math.hypot(x - wx(y), z - wz(y)) / fat(y); let c = mix('#4c2415', '#b46a33', clamp(r * 1.9 - 1.15) * .6 + wob(x * 2, y * .4, z * 2) * .5); c = mix(c, '#7f9a3a', sm(.45, .8, y) * .45); return mix(c, '#7a3b22', 1 - calm(y)); };
    k.add(k.bend(k.tube(haft, u => fat(-.60 + u * 1.42), 25, 8), v => { const c = calm(v.y), x = v.x - wx(v.y), z = v.z - wz(v.y), a = Math.atan2(z, x), m = 1 + c * .16 * Math.sin(a * 3 + v.y * 16); v.x = wx(v.y) + x * m; v.z = wz(v.y) + z * m; }), { surface: 'bark', color: wood });
    // a shoot winds up it
    const vine = []; for (let i = 0; i <= 18; i++) { const u = i / 18, y = .15 + u * .60, a = u * 12.5 + 1, r = fat(y) + .009; vine.push([wx(y) + Math.cos(a) * r, y, wz(y) + Math.sin(a) * r]); }
    const green = (x, y, z, nx, ny) => mix('#2f7a2a', '#a8e04a', ny * .5 + .5);
    k.add(k.tube(vine, u => .013 - .005 * u, 20, 4), { surface: 'leaf', color: green });

    // ---- leaves: a cupped blade with a pale rib
    const leaf = (at, rot, len = .13, wide = .05, hue = 0) => {
      const g = k.bend(new THREE.BoxGeometry(1, 1, 1, 2, 4, 1), v => { const t = v.y + .5, a = Math.abs(v.x) * 2, w = wide * Math.sin(Math.PI * t ** .72) ** .8 + .003, zz = v.z * .008; v.set(v.x * 2 * w, t * len, zz - a * w * .4 + len * .5 * t * t); });
      const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot.map(d => d * Math.PI / 180))), new THREE.Vector3(1, 1, 1)).invert(), q = new THREE.Vector3();
      k.add(g, { surface: 'leaf', at, rot, color: (x, y, z) => { q.set(x, y, z).applyMatrix4(M); const e = Math.abs(q.x) / wide, t = q.y / len; return mix(mix('#d8f27a', hue ? '#4fb02e' : '#2f9a3c', sm(0, .5, e)), hue ? '#e9e24a' : '#8fe04a', t * .55); } });
    };
    const onHaft = (y, deg, lean, len, w, hue) => { const a = deg * Math.PI / 180, r = fat(y); leaf([wx(y) + Math.sin(a) * r, y, wz(y) + Math.cos(a) * r], eul(lean, deg), len, w, hue); };
    const eul = (lean, deg) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(lean * Math.PI / 180, deg * Math.PI / 180, 0, 'YXZ'))); return [e.x, e.y, e.z].map(v => v * 180 / Math.PI); };
    onHaft(.30, 70, 35, .15, .05, 1); onHaft(.43, -80, 32, .17, .055); onHaft(.58, 115, 30, .17, .055);
    // it comes out through the top of the socket
    for (const [d, l, n, h] of [[65, 20, .23, 0], [-70, 26, .21, 1], [180, 14, .20, 1], [0, 4, .15, 0]]) { const a = d * Math.PI / 180; leaf([Math.sin(a) * .02, 1.035, Math.cos(a) * .02 - .015], eul(l, d), n, .055, h); }

    // ---- the show carrot
    const C = -.56, prof = [[.004, -.44], [.024, -.34], [.034, -.29], [.05, -.21], [.053, -.20], [.069, -.13], [.071, -.12], [.092, -.06], [.102, -.02], [.09, .018], [.055, .03], [.02, .02]];
    k.add(k.bend(k.turn(prof, 12), v => { const d = clamp(-v.y / .44); v.x += .03 * d * d; v.z += .018 * Math.sin(d * 3); }), { at: [0, C, 0], color: (x, y, z, nx, ny) => {
      const d = clamp((C - y) / .44), groove = [.29, .205, .125].some(g => Math.abs(C - y - g) < .008); let c = mix('#ffa02e', '#f2540f', sm(.0, .7, d)); if (groove) c = mix(c, '#a52c08', .5); c = mix(c, '#7fae35', sm(-.005, .025, y - C) * .8); return mix(c, '#7a2406', clamp(-ny) * .4); } });
    for (let i = 0; i < 6; i++) { const d = i * 60 + 15, a = d * Math.PI / 180; leaf([Math.sin(a) * .035, C + .02, Math.cos(a) * .035], eul(i % 2 ? 50 : 14, d), i % 2 ? .15 : .20, .036, i % 2); }

    // ---- the rosette (turns)
    const rose = (geo, color, lift = 0, rot = 0) => k.add(geo, { surface: 'cloth', part: 'motion', at: out(ROSE[0], ROSE[1], ROSE[2] + lift), rot: [TILT, 0, rot], color: (x, y, z) => { const p = back(x, y, z); return color(Math.hypot(p[0] - ROSE[0], p[1] - ROSE[1]), Math.atan2(p[1] - ROSE[1], p[0] - ROSE[0]), p); } });
    const frill = (r0, r1, n, deep) => { const g = new THREE.RingGeometry(r0, r1, n * 2, 2); let i = 0; return k.bend(g, v => { const r = Math.hypot(v.x, v.y), f0 = (r - r0) / (r1 - r0), f = f0 > .3 && f0 < .7 ? .86 : f0, up = Math.round(Math.atan2(v.y, v.x) / Math.PI * n) & 1; const s = (r0 + f * (r1 - r0)) / r * (1 + (up ? .05 : -.02) * f); v.set(v.x * s, v.y * s, (up ? deep : -deep) * f - f * f * .012); }); };
    const pleat = (dark, light, r0, r1) => (r, a) => { const f = clamp((r - r0) / (r1 - r0)); return f > .925 ? '#ffe7b0' : mix(dark, light, f); };
    rose(frill(.045, .118, 16, .011), pleat('#5e0016', '#d80f2c', .045, .118));
    rose(frill(.035, .086, 13, .008), pleat('#a8641f', '#ffe6a4', .035, .086), .014);
    rose(frill(.02, .062, 10, .005), pleat('#5e0016', '#d80f2c', .02, .062), .026);
    for (const [s, len] of [[-1, .30], [1, .26]]) {
      const g = k.bend(new THREE.BoxGeometry(1, 1, 1, 2, 7, 1), v => { const t = .5 - v.y, w = .026 + .014 * t, cut = t > .99 ? (Math.abs(v.x) < .1 ? .035 : 0) : 0; v.set(v.x * 2 * w, -.05 - t * len + cut, v.z * .007 + .012 * Math.sin(t * 9 + s) * t - .006); });
      rose(g, (r, a, p) => mix(mix(s > 0 ? '#7d0420' : '#d98a12', s > 0 ? '#e31c36' : '#ffcb3d', .5 + .5 * Math.sin(r * 34 + s)), '#fff6dc', 0), 0, s * 17);
    }
    const gold = o => (x, y, z, nx, ny) => mix('#c9731c', '#ffe58e', clamp(ny * .7 + .3 + (o || 0)));
    const pin = (geo, lift, o) => k.add(geo, { surface: 'cloth', part: 'motion', at: out(ROSE[0], ROSE[1], ROSE[2] + lift), rot: [TILT, 0, 0], color: typeof o === 'string' ? o : gold(o) });
    pin(k.bend(k.turn([[.04, 0], [.04, .012], [.034, .018], [0, .02]], 16), v => { const y = v.y; v.y = -v.z; v.z = y; }), .026);
    pin(k.plate([[-.012, -.022], [.014, -.022], [.014, -.015], [.007, -.015], [.007, .023], [-.001, .023], [-.013, .014], [-.009, .008], [-.003, .011], [-.003, -.015], [-.012, -.015]], .008, .001), .048, '#8c0420');

    const home = out(...ROSE), axis = new THREE.Vector3(...NORMAL), lean = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
    return { pivot: home, animate({ t, walk, hit, power, pivot }) {
      const p = Math.max(hit, power * .6), whirl = p * p * (3 - 2 * p);
      pivot.quaternion.setFromAxisAngle(axis, Math.sin(t * 2.1) * .10 + Math.sin(t * 7) * (.03 + .1 * walk) + whirl * Math.PI * 2);
      lean.setFromAxisAngle(X, Math.sin(t * 3.3) * .03); pivot.quaternion.multiply(lean); pivot.scale.setScalar(1 + .22 * whirl);
    } };
  },
};
