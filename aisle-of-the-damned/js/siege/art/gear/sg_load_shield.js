// Load-Bearing Shield: two jack posts, a timber cross and a stone lintel that has cracked and sagged under its load. The load is a snail.
// Drawn with its back at z 0, then stood CLEAR in front of the knuckles and DROP lower, out of his face. Two parts move: the vial strip in the level (it slides
// behind the brass, so only the bubble seems to go anywhere) and the snail's head, which hinges at the neck.
const D = Math.PI / 180, CLEAR = .1, DROP = .03, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const postX = y => .272 - .115 * (.3 - y);      // the posts lean in towards the foot
const LEAN = Math.atan(.115) / D;
const SNAIL = { at: [.03, .372, .045], yaw: 222, size: 1.2 }, NECK = [.052, .022, 0];

function build(hand) {
  const T = hand.THREE, mix = hand.mix;
  const k = { ...hand, add: (g, o) => hand.add(g, { ...o, at: [o.at?.[0] || 0, (o.at?.[1] || 0) - DROP, (o.at?.[2] || 0) + CLEAR], color: typeof o.color === 'function' ? (x, y, z, ...n) => o.color(x, y + DROP, z - CLEAR, ...n) : o.color }) };
  // ---- paints. A bevel faces half sideways: that is where the wear shows
  const bevel = (nx, ny, nz) => nz > .25 && nz < .93 ? .5 + .5 * clamp(ny + .4) : 0;
  const brass = (x, y, z, nx, ny, nz) => mix(mix('#a4520f', '#ffc33e', .5 + ny * .45 + nz * .2), '#fff3b4', Math.max(0, ny) * .55 + bevel(nx, ny, nz) * .45), BR = { surface: 'gold', color: brass };
  const steel = (lo = '#3a3550', hi = '#dfe6f4') => (x, y, z, nx, ny, nz) => mix(lo, hi, .32 + ny * .35 + nz * .25 + nx * .1), blue = (x, y, z, nx, ny, nz) => mix(mix('#0d2f8f', '#1f86f0', .35 + nz * .4 + (y + .4) * .5), '#a5e2ff', Math.max(0, ny) * .6 + bevel(nx, ny, nz) * .4);
  const stone = seed => (x, y, z, nx, ny, nz) => { const low = wave(.47, .29, y); return mix(mix(mix('#ffd184', '#cf7a30', low * .8 + .14 * Math.sin(seed + x * 31)), '#7d4a56', clamp(-ny * .8) + clamp(-nz) * .6 + wave(.05, .0, Math.abs(x)) * .3 * (nz > .9 ? 1 : 0)), '#fffbe6', clamp(ny) * .55 + bevel(nx, ny, nz) * .6); };
  const P = { surface: 'paint_worn' }, W = { surface: 'timber' }, S = { surface: 'stone_smooth' };
  const bolt = (x, y, z, r = .016, o = BR) => k.add(k.turn([[r * 1.25, 0], [r * 1.2, r * .35], [r * .8, r * .8], [0, r]], 5), { ...o, at: [x, y, z], rot: [90, 0, 0] });

  // ---- the pallet: six boards, none of them quite level
  [[.225, 1.5, 0], [.128, -1, 1], [.03, .8, 0], [-.068, -1.6, 1], [-.166, 1.2, 0], [-.264, -.7, 1], [-.345, .6, 0]].forEach(([y, r, up], i) => {
    const w = i > 5 ? .15 : postX(y) + .012; k.add(k.box(w * 2, .092, .034, .008), { ...W, at: [0, y, .017 + up * .004], rot: [0, 0, r], color: (x, b, z, nx, ny, nz) => mix(mix(mix('#8a3f1c', '#b8602a', i % 2 ? .8 : .3), '#43182a', wave(.1, .25, Math.abs(x)) * .75 + clamp(-ny) * .5 + clamp(-nz) * .25), '#f0a45c', bevel(nx, ny, nz) * .55) });
  });
  for (const s of [1, -1]) k.add(k.box(.06, .5, .02, .005), { ...W, at: [s * .125, -.03, -.004], rot: [0, 0, 0], color: (x, y, z, nx, ny, nz) => mix('#a8602c', '#e0a060', .4 + nx * .3 + ny * .3) });

  // ---- the cross: two baulks of new timber, sawn ends out past the posts
  const baulk = (s, z) => { const a = [-s * .235, .262], b = [s * .262, -.318], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) / D, ux = dx / l, uy = dy / l;
    k.add(k.box(l, .084, .046, .01), { ...W, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], rot: [0, 0, ang], color: (x, y, q, nx, ny, nz) => { const u = ((x - a[0]) * ux + (y - a[1]) * uy) / l, v = (x - a[0]) * -uy + (y - a[1]) * ux, grain = .5 + .5 * Math.sin(v * 210 + Math.sin(u * 11 + s) * 1.6);
      return mix(mix(mix('#ffbf5c', '#ee8d2c', wave(.25, .5, Math.abs(u - .5)) * .7 + grain * .25), '#8c3a1a', clamp(-ny) * .55 + clamp(-nz) * .5), '#fff0bd', bevel(nx, ny, nz) * .75 + (Math.abs(nx * ux + ny * uy) > .8 ? .55 : 0)); } });
    return u => [a[0] + dx * u, a[1] + dy * u]; };
  for (const [s, z] of [[1, .054], [-1, .066]]) { const at = baulk(s, z); for (const u of [.09, .885]) bolt(...at(u), z + .022, .021); }

  // ---- the jack posts
  for (const s of [1, -1]) {
    const at = (y, z = .03) => [s * postX(y), y, z], rot = [0, 0, -s * LEAN], set = (prof, segs, y, o) => k.add(k.turn(prof, segs), { ...P, at: at(y), rot, ...o });
    set([[.043, -.4], [.043, -.02], [.05, -.012], [.05, .012], [.043, .02]], 8, .02, { color: blue });
    set(Array.from({ length: 12 }, (_, i) => [i % 2 ? .025 : .039, i * .023]), 7, .045, { color: (x, y, z, nx, ny, nz) => mix(mix('#3b3a63', '#a9c6e8', .5 + ny * .5), '#f6fbff', wave(.025, .04, Math.hypot(x - Math.sign(x) * postX(y), z - .03)) * .8) });      // the thread
    set([[.04, 0], [.061, .008], [.061, .042], [.04, .05]], 8, .036, BR);      // the nut, and the bar that turns it
    k.add(k.rod(.0125, .15, 7), { ...P, at: at(.06, .034), rot: [0, s * 24, 90], color: steel('#4b4664') });
    for (const e of [1, -1]) k.add(k.ball(.024, 7, 5), { ...S, at: [s * postX(.06) + e * .076, .06, .034 - e * s * .031], color: (x, y, z, nx, ny) => mix('#b80f22', '#ff5a3c', .5 + ny * .5) });
    k.add(k.box(.13, .026, .125, .007), { ...P, at: at(.297, .035), color: blue });
    k.add(k.box(.125, .03, .12, .008), { ...P, at: at(-.392, .035), rot, color: blue });
    for (const e of [1, -1]) k.add(k.turn([[.015, 0], [.012, .011], [0, .014]], 5), { ...BR, at: [s * postX(-.38) + e * .043, -.378 - e * s * 0, .07] });
  }

  // ---- yellow and black: a run of slanted blocks between two points
  const hazard = (a, b, w, d, z, n, first) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), step = l / n, ang = Math.atan2(dy, dx) / D, sl = w * .42;
    for (let i = 0; i <= n; i++) { const e = u => clamp(u, 0, l), x0 = i * step, x1 = x0 + step, p = [[e(x0 - sl), -w / 2], [e(x1 - sl), -w / 2], [e(x1 + sl), w / 2], [e(x0 + sl), w / 2]]; if (p[1][0] - p[0][0] + p[2][0] - p[3][0] < 1e-4) continue;
      const q = p.filter((v, j) => Math.hypot(v[0] - p[(j + 1) % 4][0], v[1] - p[(j + 1) % 4][1]) > 1e-4), yel = (i + first) % 2; k.add(k.plate(q, d, 0), { ...P, at: [a[0], a[1], z], rot: [0, 0, ang], color: (x, y, c, nx, ny, nz) => yel ? mix(mix('#e08a08', '#ffd21c', .55 + nz * .35 + ny * .3), '#fff6a0', clamp(ny) * .5) : mix('#17131f', '#5a5470', clamp(ny) * .7 + .1) }); } };
  for (const s of [1, -1]) {
    hazard([s * .212, -.33], [0, -.418], .085, .04, .046, 4, 0);
    hazard([s * .215, .29], [0, .262], .05, .05, .045, 4, 0);
  }
  k.add(k.plate([[-.052, -.352], [0, -.33], [.052, -.352], [.052, -.44], [0, -.485], [-.052, -.44]], .062, .01), { ...BR, at: [0, 0, .044] }); bolt(0, -.408, .074, .02, { ...P, color: steel('#2e2a40') });

  // ---- the lintel: two capstones, and between them a slab that has gone in the middle
  for (const s of [1, -1]) {
    k.add(k.plate([[s * .247, .312], [s * .345, .31], [s * .362, .335], [s * .358, .452], [s * .338, .474], [s * .262, .47], [s * .246, .448]], .17, .013), { ...S, at: [0, 0, .04], color: stone(s * 2) });
    const crack = s > 0 ? [[.006, .39], [.022, .362], [.003, .338], [.018, .315], [.006, .284]] : [[-.004, .288], [.007, .315], [-.009, .338], [.01, .362], [-.006, .388]];
    k.add(k.plate(s > 0 ? [[.244, .428], [.13, .413], ...crack, [.13, .305], [.244, .325]] : [[-.244, .325], [-.13, .303], ...crack, [-.13, .413], [-.244, .43]], .142, .01), { ...S, at: [0, 0, .04], color: stone(s) });
  }
  // the repair: an iron staple over the crack
  k.add(k.plate([[-.062, .012], [.062, .012], [.062, -.012], [-.062, -.012]], .014, .004), { ...P, at: [.006, .342, .117], rot: [0, 0, -7], color: steel('#4a4562') });
  for (const e of [1, -1]) bolt(.006 + e * .046, .342 - e * .006, .122, .012);

  // ---- the level across the middle
  const L = [0, -.022, .114], half = .24, win = .128;
  k.add(k.plate([[-half, -.054], [-half + .02, -.071], [half - .02, -.071], [half, -.054], [half, .054], [half - .02, .071], [-half + .02, .071], [-half, .054]], .06, .01, { holes: [[[-win, -.043], [-win, .043], [win, .043], [win, -.043]]] }), { ...BR, at: L });
  for (const s of [1, -1]) { bolt(s * .183, L[1], L[2] + .028, .022, { ...P, color: steel('#3a3550') }); k.add(k.box(.012, .088, .012, 0), { ...P, at: [s * .055, L[1], L[2] + .024], color: '#1a2030' }); }
  // the vial strip (moves, 1st): longer than its window by the bubble's travel
  const VIAL = { part: 'motion', glow: .55 };
  const strip = new T.CylinderGeometry(.044, .044, .364, 8, 1, true, -Math.PI / 2, Math.PI).rotateZ(90 * D);
  k.add(strip, { ...VIAL, at: [L[0], L[1], L[2] - .02], scale: [1, 1, .85], color: (x, y) => mix('#0a8a2c', '#62ff2a', .45 + (y - L[1]) * 14) });
  k.add(new T.SphereGeometry(1, 7, 6, 0, Math.PI), { ...VIAL, at: [0, L[1] + .006, L[2] + .009], scale: [.054, .031, .014], color: '#0a7a30' });
  k.add(new T.SphereGeometry(1, 7, 6, 0, Math.PI), { ...VIAL, at: [0, L[1] + .006, L[2] + .0125], scale: [.047, .025, .015], color: (x, y) => mix('#c8ff6a', '#ffffff', (y - L[1]) * 30) });

  // ---- the tag on the end: a warning, for anyone still reading
  k.add(k.tube([[.345, .33, .09], [.372, .3, .1], [.372, .24, .09]], .006, 5, 5), { ...P, color: '#c8b49a' });
  const tri = r => [90, 210, 330].flatMap(a => [-13, 13].map(e => [Math.cos((a + e) * D) * r, Math.sin((a + e) * D) * r]));
  k.add(k.plate(tri(.07), .016, .004), { ...P, at: [.372, .19, .09], rot: [0, 0, 6], color: '#1d1828' });
  k.add(k.plate(tri(.053), .02, .003), { ...P, at: [.372, .19, .092], rot: [0, 0, 6], color: (x, y) => mix('#ff9c0c', '#ffe83c', (y - .15) * 12) });
  k.add(k.plate([[-.0075, .026], [.0075, .026], [.004, -.006], [-.004, -.006]], .006, 0), { ...P, at: [.372, .188, .104], rot: [0, 0, 6], color: '#1d1828' }); k.add(k.box(.012, .011, .006, 0), { ...P, at: [.374, .171, .104], rot: [0, 0, 6], color: '#1d1828' });

  // ---- the load. Drawn facing +x in its own frame
  const M = new T.Matrix4().compose(new T.Vector3(...SNAIL.at), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), SNAIL.yaw * D), new T.Vector3(1, 1, 1).multiplyScalar(SNAIL.size)), back = M.clone().invert(), v = new T.Vector3(), n = new T.Vector3();
  const on = (g, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color, ...o }) => k.add(g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(r => r * D))), new T.Vector3(...scale))).applyMatrix4(M), { ...S, ...o,
    color: typeof color === 'function' ? (x, y, z, a, b, c) => { v.set(x, y, z).applyMatrix4(back); n.set(a, b, c).transformDirection(back); return color(v.x, v.y, v.z, n.x, n.y, n.z); } : color });
  const slime = (x, y, z, nx, ny) => mix(mix('#4f8a1e', '#b8e63c', .5 + ny * .45), '#f6ffae', clamp(ny - .3) * .6);
  on(k.tube([[-.135, .006, 0], [-.08, .014, 0], [0, .018, 0], [.05, .02, 0], [.072, .03, 0]], u => .008 + .026 * wave(0, .5, u), 8, 7), { scale: [1, 1, 1.25], color: slime });
  const TURNS = 2.2, C = [-.026, .102], END = -58;      // the last whorl runs down into the back of its neck
  const coil = u => { const a = (END + (1 - u) * 360 * -TURNS) * D, r = .004 + .057 * u ** 1.15; return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r * .97, 0]; };
  on(k.tube(Array.from({ length: 24 }, (_, i) => coil(i / 23)), u => (.016 + .027 * u) * (u > .99 ? .55 : 1), 25, 8), { scale: [1, 1, 1.15], color: (x, y, z, nx, ny, nz) => { const r = Math.hypot(x - C[0], y - C[1]), a = Math.atan2(y - C[1], x - C[0]), band = Math.sin(a * 6 + r * 50) > .3;
    return mix(mix(band ? '#ffe3a4' : '#ff3d4e', band ? '#e8873c' : '#8c0c4c', wave(.75, .2, Math.abs(nz)) + clamp(-ny) * .2), '#fff2d8', clamp(ny) * .25); } });
  // its head and its hat (moves, 2nd)
  const H = { part: 'motion', surface: null }, head = [.108, .088, 0];
  on(k.tube([[.045, .02, 0], [.078, .036, 0], [.1, .062, 0], head], u => .029 - .003 * u, 6, 7), { ...H, color: slime });
  on(k.ball(.036, 9, 7), { ...H, at: head, scale: [1.12, .92, 1.05], color: slime });
  for (const s of [1, -1]) {
    on(k.tube([[.128, .1, s * .018], [.15, .122, s * .032], [.158, .15, s * .038]], .0085, 4, 5), { ...H, color: slime });
    const e = [.16, .162, s * .039]; on(k.ball(.021, 9, 7), { ...H, at: e, color: (x, y, z, nx, ny, nz) => ny > .28 ? mix('#5f9a24', '#c4ee4c', ny) : nx * .82 - nz * .54 - ny * .1 > .74 ? '#120d1c' : '#fffdf2' });
  }
  const hat = (x, y, z, nx, ny, nz) => mix(mix('#e87e08', '#ffd61e', .5 + ny * .5), '#fffbc0', clamp(ny - .4) * .7);
  on(k.turn([[.05, -.004], [.074, -.003], [.074, .005], [.055, .011], [.05, .035], [.033, .054], [0, .062]], 12), { ...H, at: [.088, .112, 0], rot: [0, 0, 14], color: hat });
  on(k.tube([[-.056, .01, 0], [-.041, .045, 0], [0, .065, 0], [.041, .045, 0], [.056, .01, 0]], .0095, 7, 4), { ...H, at: [.088, .112, 0], rot: [0, 0, 14], color: '#ffe95a' });

  // ---- his side: the same bar and brackets as any good shield
  hand.add(k.turn(Array.from({ length: 9 }, (_, i) => [i % 2 ? .0265 : .0205, -.105 + i * .02625]), 7), { ...P, color: (x, y, z) => mix('#4a2010', '#d08440', (Math.hypot(x, z) - .02) * 170) });
  for (const s of [1, -1]) hand.add(k.tube([[0, s * .1, 0], [0, s * .126, .008], [0, s * .142, .035], [0, s * .144, CLEAR]], .024, 4, 6), { ...P, color: steel('#3e3a54') });

  const hinge = new T.Vector3(...NECK).applyMatrix4(M).add(new T.Vector3(0, -DROP, CLEAR)), axis = new T.Vector3(0, 0, 1).transformDirection(M), p = new T.Vector3();
  return { pivot: [0, 0, 0], animate({ t, walk, power, pivot }) {
    const [vial, head] = pivot.children;
    // the bubble never settles
    vial.position.x = clamp(.026 * Math.sin(t * .9) + .012 * Math.sin(t * 2.3) + walk * .034 * Math.sin(t * 7) + power * .05 * Math.sin(t * 34), -.054, .054);
    // the snail nods off, slowly, and catches itself; a blow has it bolt upright
    const u = (t * .19) % 1, nod = wave(.12, .86, u) * (1 - wave(.88, .93, u)), up = Math.max(power, .35 * wave(.88, .93, u) * (1 - wave(.95, 1, u)));
    head.quaternion.setFromAxisAngle(axis, (-26 * nod * (1 - power) + 16 * up + walk * 3 * Math.sin(t * 9)) * D); head.scale.set(1, 1 + .28 * up, 1);
    head.position.copy(hinge).sub(p.copy(hinge).multiply(head.scale).applyQuaternion(head.quaternion));
  } };
}

export default {
  id: 'sg_load_shield', name: 'Load-Bearing Shield', base: 'shield', slot: 'off_hand', cls: 'shift_lead',
  note: 'Rated for one snail. Do not let anything else land on it.',
  hold: { turn: 10, tilt: 9 },      // tipped off his nose for the bash
  sky: 'ocean', icon: K => {
    const { path, face, line, oval, star, group, mirror } = K, bolt = (x, y) => oval(x, y, 2, 2, 'gold', 1);
    return group('translate(4.2 4.6) scale(.92)',
      // boards and posts
      path('M25 40H75L69 82H31Z', '#7a3420', 2.4) + line('M28 60H72 M30 72H70', '#3a1524', 2) + face('M27 42H73V46H27Z', '#2a1020') +
      mirror(path('M18.5 42H27L29 53H21Z', 'steel', 1.8) + line('M20.4 46 27.6 45 M21.4 50 28.4 49', '#26366a', 1.4) + path('M20 52H32L36.5 86H26Z', '#1f7cf0', 2.4) + line('M24.4 56 29.4 84', '#9adfff', 2) + path('M20.5 84.5H37V90H21.5Z', '#1f7cf0', 2)) +
      // the cross
      path('M27.5 45.5 34 41.5 76 76 69 82Z', '#f08d2a', 2.4) + line('M33.4 44.6 72.6 77', '#ffd58a', 1.6) + path('M72.5 45.5 66 41.5 24 76 31 82Z', '#ffa63c', 2.4) + line('M66.6 44.6 27.4 77', '#ffe2a0', 1.6) + bolt(30.6, 76.4) + bolt(69.4, 76.4) +
      // the striped toe
      path('M33 79 50 83.5 67 79V88.5L50 97 33 88.5Z', '#ffcf1c', 2.6) + face('M37.5 80.6 42.5 82 39.5 91.2 34.5 88.8Z M57.5 82 62.5 80.6 65.5 88.8 60.5 91.2Z', '#1b1524') + path('M44.5 81 50 82.6 55.5 81V93L50 95.6 44.5 93Z', 'gold', 1.8) +
      // the level
      path('M20 53H80L82 55V67L80 69H20L18 67V55Z', 'gold', 2.8) + line('M22 55.4H78', '#fff6c8', 1.4) + path('M29 57H71V65.6H29Z', '#2fd62c', 2) + face('M30 57.8H70V60.4H30Z', '#b4ff6a') + face('M30 63H70V64.8H30Z', '#0e8a2a') + oval(53.5, 61, 7, 3.3, '#f6ffcf', 1.3) + line('M42.5 57V65.6 M61.5 57V65.6', '#140c1f', 2) + oval(23.6, 61.2, 2, 2, 'steel', 1) + oval(76.4, 61.2, 2, 2, 'steel', 1) +
      // the lintel, gone in the middle
      path('M22 30 49 35.5 51.5 39 48.5 41.5 51 46 22 42Z', '#eeb060', 2.4) + path('M78 30 50.5 35.5 53 39 50 41.5 52.6 46 78 42Z', '#eeb060', 2.4) + line('M25 32.6 48 37 M75 32.6 54 37', '#fff0c4', 1.8) +
      mirror(path('M9.5 26 12.5 23H23L26 26V41L23 44H12.5L9.5 41Z', '#ffd084', 2.8) + face('M11.5 25.6 13.5 24.4H22.4L24 26.4 22 29H13.4Z', '#fff6d8') + face('M11.4 37.4 24.5 35.4V40.5L22.4 42.6H13.2L11.4 40.7Z', '#d98a3e')) +
      // the load
      path('M37 35Q30 34 33.5 28L31 20Q38 14 44 20L46 28 58 30Q68 32 73 35.5Q60 38.5 50 37Z', '#8fd02c', 2.4) + line('M37 23Q37 31 45 33.4L56 34', '#e2ff8e', 1.8) +
      oval(58.5, 21, 13.5, 13, '#ff4a52', 2.6) + face('M58.5 21 51.7 10.8 58 9.2Z M58.5 21 66.4 11.4 70 15.4Z M58.5 21 70.8 22.6 68.6 28.4Z M58.5 21 61 32.6 54.8 32.4Z M58.5 21 46.8 25.4 46.4 19.2Z', '#ffe0a0') + line('M58 21.5Q61 18 63.5 22Q63 27.5 57 27Q51 25.5 52.5 18.5Q56 12 63 14.5', '#8c0c3c', 2.2) +
      line('M34.5 21 29 12 M42 20 43 10.5', '#140c1f', 5) + line('M34.5 21 29 12 M42 20 43 10.5', '#8fd02c', 2.4) +
      path('M26 20.5Q29 7.5 39 7.5Q49 8.5 50 20.5L53 23.4Q39 20 23 23.4Z', '#ffc71e', 2.4) + line('M38 8.2V19', '#fff3a0', 2.4) + line('M30 17Q31 12.5 34 11', '#fff3a0', 1.6) +
      oval(27.5, 10, 5.3, 5.3, '#fffdf2', 2) + oval(43.5, 7.4, 5.3, 5.3, '#fffdf2', 2) + face('M22.7 9.4A5 5 0 0 1 32.3 9.4Z M38.7 6.8A5 5 0 0 1 48.3 6.8Z', '#8fd02c') + oval(26.4, 11.8, 1.8, 2, '#140c1f', 0) + oval(42.4, 9.2, 1.8, 2, '#140c1f', 0)
    ) + star(88, 74, .75) + star(11, 62, .6);
  },
  build,
};
