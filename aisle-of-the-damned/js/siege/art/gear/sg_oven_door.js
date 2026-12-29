// The Oven Door Itself: the door of Lord Broiler's furnace, still lit, with his dinner still turning on the spit inside.
// The shell is one run of matching rings (OUT, the shield's edge; WIN, the window's), stepped inwards from the rim to the glass.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bolts = oval => [[22.6, 50], [23, 62], [29, 76], [69.4, 50], [69, 62], [63, 76]].map(([x, y]) => oval(x, y, 1.5, 1.5, 'gold', .8)).join('');
const N = 36, MID = [0, .005];
// the right half of the edge, from the foot up to the crown: a heater shield with horned shoulders
const EDGE = [[0, -.465], [.045, -.45], [.13, -.395], [.215, -.305], [.275, -.195], [.302, -.07], [.306, .06], [.308, .18], [.32, .28], [.343, .365], [.362, .44], [.29, .418], [.21, .402], [.11, .402], [0, .41]];
const LOOP = [...EDGE, ...EDGE.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
const curve = (x, y) => .168 - .55 * x * x - .1 * (y - .02) * (y - .02);      // how far forward the face stands

const CLEAR = .046;      // the door is drawn against its own back, then stood this far in front of the knuckles

function build(hand) {
  const k = { ...hand, add: (g, o) => hand.add(g, { ...o, at: [o.at?.[0] || 0, o.at?.[1] || 0, (o.at?.[2] || 0) + CLEAR], color: typeof o.color === 'function' ? (x, y, z, ...n) => o.color(x, y, z - CLEAR, ...n) : o.color }) };
  const T = k.THREE, mix = k.mix;
  // ---- rings
  const OUT = [], len = [0]; for (let i = 0; i < LOOP.length; i++) { const a = LOOP[i], b = LOOP[(i + 1) % LOOP.length]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  { // keep every corner, share the rest out by length
    const total = len.at(-1), n = LOOP.map((_, i) => Math.max(1, Math.round((len[i + 1] - len[i]) / total * N))); let extra = n.reduce((a, b) => a + b) - N;
    while (extra) { const i = extra > 0 ? n.indexOf(Math.max(...n)) : n.indexOf(Math.min(...n)); n[i] -= Math.sign(extra); extra -= Math.sign(extra); }
    LOOP.forEach((a, i) => { const b = LOOP[(i + 1) % LOOP.length]; for (let j = 0; j < n[i]; j++) OUT.push([a[0] + (b[0] - a[0]) * j / n[i], a[1] + (b[1] - a[1]) * j / n[i]]); });
  }
  const WIN = OUT.map(([x, y]) => { const a = Math.atan2((y - MID[1]) * .82, x), c = Math.cos(a), s = Math.sin(a), w = .188, h = s > 0 ? .172 : .185, n = s > 0 ? 2.9 : 5, r = 1 / Math.pow(Math.pow(Math.abs(c) / w, n) + Math.pow(Math.abs(s) / h, n), 1 / n); return [c * r, MID[1] + s * r]; });
  const push = (ring, d) => ring.map((p, i) => { const a = ring[(i + N - 1) % N], b = ring[(i + 1) % N], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [p[0] - y / l * d, p[1] + x / l * d]; });
  const up = (ring, dz) => ring.map(([x, y]) => [x, y, curve(x, y) + dz]), flat = (ring, z) => ring.map(([x, y]) => [x, y, z]);
  const skin = (rings, back) => {      // rings from the outside in, seen from the front
    const g = new T.BufferGeometry(), idx = [];
    g.setAttribute('position', new T.Float32BufferAttribute(rings.flat(2), 3));
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + (i + 1) % N, c = b + N, d = a + N; idx.push(...(back ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const blend = (a, b, t) => a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * t));
  // ---- paints
  const iron = (lo = '#1c1620', hi = '#a79caf') => (x, y, z, nx, ny, nz) => mix(mix(lo, '#453c4c', wave(-.5, .5, y)), hi, Math.max(0, ny) * .55 + Math.max(0, nx) * .1);
  const brass = (x, y, z, nx, ny) => mix(mix('#a85a14', '#ffc94a', wave(-.5, .1, y) * .5 + .35 + ny * .3), '#fff0a8', Math.max(0, ny) * .6);
  const BR = { surface: 'gold', color: brass };
  const red = (x, y, z) => {
    const c = mix(mix('#6d0716', '#d81f22', wave(-.45, .0, y)), '#ff5a34', wave(.05, .36, y) * .55);
    const soot = wave(.09, .0, Math.abs(y - .22)) * wave(.26, .05, Math.abs(x)); return c.lerp(new T.Color('#2a0610'), soot * .6);
  };

  // ---- the shell: rim, brass bead, enamel, window frame, the way in
  const I1 = push(OUT, .012), I2 = push(OUT, .034), I3 = push(OUT, .046), F1 = push(WIN, -.046), F2 = push(WIN, -.036), F3 = push(WIN, -.012);
  k.add(skin([flat(push(OUT, .01), .052), up(OUT, -.008), up(I1, .014), up(I2, .014), up(I3, -.004)]), { surface: 'iron', color: iron() });
  const E0 = up(I3, -.004), E1 = up(F1, .0); k.add(skin([E0, up(blend(I3, F1, .25), .008), up(blend(I3, F1, .7), .01), E1]), { surface: 'paint_worn', color: red });
  k.add(skin([up(F1, 0), up(F2, .025), up(push(WIN, -.024), .014)]), BR);
  k.add(skin([up(push(WIN, -.024), .014), up(F3, .02), up(WIN, .006), flat(push(WIN, .002), .064)]), { surface: 'iron', color: (x, y, z, nx, ny, nz) => z < curve(x, y) - .02 ? '#ff7a1e' : iron()(x, y, z, nx, ny, nz) });
  // back of the door: a dished iron pan with a rolled lip
  const B = f => blend(OUT, OUT.map(() => [0, -.01]), f);
  k.add(skin([flat(push(OUT, .01), .052), flat(push(OUT, .036), .036), flat(push(OUT, .058), .054), flat(B(.999), .056)], true), { surface: 'iron', color: (x, y, z) => mix('#8b8090', Math.hypot(x, y) < .1 ? '#5a4c56' : '#2c2430', wave(.04, .054, z) * .9 - y * .4) });

  // ---- fire (moves, 1st): the back wall of the oven and two rows of flame
  const FIRE = { part: 'motion', glow: .8 };
  k.add(skin([flat(push(WIN, -.02), .064), flat(blend(WIN, WIN.map(() => [0, -.12]), .999), .064)]), { ...FIRE, color: (x, y) => mix('#f8740e', '#b81c08', wave(-.12, .17, y)) });
  const flame = (x, y, h, w, z, lean, hot) => k.add(new T.ShapeGeometry(new T.Shape([[-w, 0], [w, 0], [w * .95, h * .3], [w * .35 + lean * .5, h * .66], [lean, h], [-w * .45 + lean * .3, h * .62], [-w, h * .28]].map(p => new T.Vector2(...p)))), { ...FIRE, at: [x, y, z], color: (a, b) => mix(hot ? '#fff6b0' : '#ffc832', hot ? '#ffae1c' : '#ff7a10', (b - y) / h) });
  for (const [x, h, l] of [[-.14, .2, -.02], [-.075, .27, .02], [0, .235, -.02], [.07, .28, .015], [.14, .21, .025]]) flame(x, -.19, h, .042, .07 + Math.abs(x) * .01, l, false);
  for (const [x, h, l] of [[-.15, .09, .01], [-.095, .13, -.015], [-.035, .085, .012], [.03, .12, .015], [.09, .085, -.012], [.148, .115, .01]]) flame(x, -.19, h, .032, .164 - .6 * x * x, l, true);
  // up the flue: hidden under the lid until it claps open
  const FLUE = [0, .455, .098];
  for (const [x, z, h] of [[0, -.004, .11], [-.026, .008, .085], [.027, .006, .092]]) k.add(k.turn([[.02, 0], [.018, h * .55], [0, h]], 6), { ...FIRE, at: [x, .418, FLUE[2] + z], color: (a, b) => mix('#fff3a0', '#ff7a12', (b - .45) / h * 1.4) });

  // ---- dinner (moves, 2nd): one small roast bird on the spit
  const D = [0, -.005, .115], crisp = (x, y, z, nx, ny, nz) => { const r = Math.hypot(y - D[1], z - D[2]); return mix(mix('#7a2a08', '#cf6512', wave(.0, .055, r)), '#ffc257', Math.max(0, Math.sin(x * 38 + 1.2)) * .35); };
  const bird = (g, o) => k.add(g, { part: 'motion', color: crisp, ...o });
  bird(k.ball(1, 10, 7), { at: [-.018, D[1] + .004, D[2]], scale: [.094, .053, .046] });
  bird(k.ball(1, 8, 5), { at: [-.04, D[1] + .012, D[2]], scale: [.058, .044, .044] });
  for (const s of [1, -1]) {
    bird(k.tube([[.012, D[1] - .012, D[2] + s * .026], [.055, D[1] + .004, D[2] + s * .03], [.098, D[1] + .014, D[2] + s * .028]], u => .029 - .017 * u, 4, 6), {});
    bird(k.rod(.0085, .035, 5), { at: [.112, D[1] + .018, D[2] + s * .026], rot: [0, 0, -75], color: '#fff0cf' });
    bird(k.ball(.014, 6, 4), { at: [.131, D[1] + .024, D[2] + s * .024], color: '#fff6e0' });
    bird(k.tube([[-.06, D[1] + .02, D[2] + s * .036], [-.03, D[1] - .008, D[2] + s * .042], [-.062, D[1] - .024, D[2] + s * .034]], u => .015 - .005 * u, 3, 5), {});
  }
  bird(k.rod(.0075, .42, 6), { at: [0, D[1], D[2]], rot: [0, 0, 90], color: '#3c3444' });

  // ---- the flue lid (moves, 3rd)
  const LID = { part: 'motion', surface: 'iron' }, HINGE = [0, .478, .04];
  k.add(k.turn([[.058, .0], [.069, .0], [.071, .012], [.056, .036], [.028, .052], [0, .056]], 12), { ...LID, at: [0, .476, FLUE[2]], color: (x, y, z, nx, ny) => mix(y < .489 ? '#e79a2a' : '#3a3040', y < .489 ? '#fff0a8' : '#c4b8cc', ny) });
  k.add(k.turn([[.058, 0], [0, .001]], 12), { ...LID, at: [0, .477, FLUE[2]], rot: [180, 0, 0], color: '#ff8a2a' });
  k.add(k.turn([[.009, 0], [.017, .012], [0, .028]], 7), { ...LID, at: [0, .528, FLUE[2]], color: (x, y) => mix('#b5641c', '#ffe59a', (y - .526) * 45) });

  // ---- flue collar standing on the crown
  k.add(k.turn([[.09, -.05], [.09, -.03], [.062, -.012], [.06, .012]], 12), { surface: 'iron', at: FLUE, color: iron('#2a2230') });
  k.add(k.turn([[.06, -.002], [.072, .008], [.06, .02], [.046, .008], [0, .002]], 12), { ...BR, at: FLUE, color: (x, y, z, nx, ny, nz) => Math.hypot(x, z - FLUE[2]) < .05 ? '#ff7a18' : brass(x, y, z, nx, ny, nz) });
  k.add(k.rod(.013, .07, 7), { ...BR, at: HINGE, rot: [0, 0, 90] });

  // ---- the control panel: cream enamel, three knobs
  const cream = (x, y, z, nx, ny) => mix(mix('#c08a4c', '#ffeec8', wave(.27, .345, y)), '#ffffff', Math.max(0, ny) * .4);
  { const xs = [-.27, -.2, -.1, 0, .1, .2, .27], g = new T.BufferGeometry(), p = [], idx = [], sec = [[-.034, -.002], [-.032, .02], [.032, .02], [.034, -.002]];
    for (const x of xs) for (const [dy, dz] of sec) { const e = Math.abs(x) > .25 ? .8 : 1, y = .332 + dy * e + .12 * x * x; p.push(x, y, curve(x, y) + dz * (e < 1 ? .85 : 1)); }
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 4; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    const e = (xs.length - 1) * 4; idx.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); const h = g.toNonIndexed(); h.computeVertexNormals(); k.add(h, { surface: 'paint_worn', color: cream }); }
  for (const [x, a] of [[-.19, 40], [0, -10], [.19, 130]]) {
    const y = .332 + .12 * x * x, z = curve(x, y) + .018, tip = Math.atan(1.1 * x) * 57.3;
    k.add(k.turn([[.044, 0], [.032, .04], [0, .044]], 9), { surface: 'iron', at: [x, y, z], rot: [90, 0, 0], color: (a, b, c, nx, ny) => mix('#201824', '#9a8ea4', (b - y) * 10 + .35 + ny * .3) });
    k.add(k.box(.016, .054, .018, 0), { ...BR, at: [x, y, z + .046], rot: [0, tip, a] });
  }

  // ---- the towel rail
  const RY = .243, rail = [-.33, -.29, -.2, 0, .2, .29, .33].map(x => [x, RY, .262 - .3 * x * x]);
  k.add(k.tube(rail, .025, 7, 8), { ...BR, color: (x, y, z, nx, ny, nz) => mix(mix('#b0601a', '#ffd35a', ny * .5 + .55), '#fffbe0', wave(.55, .95, ny * .8 + nz * .5)) });
  for (const s of [1, -1]) {
    k.add(k.ball(.037, 8, 6), { ...BR, at: [s * .335, RY, .229] });
    const x = s * .252, z = curve(x, RY);
    k.add(k.tube([[x, RY + .004, z - .01], [x, RY + .004, z + .035], [x, RY, .243]], u => .029 - .004 * u, 3, 6), { surface: 'iron', color: iron('#2e2632') });
    k.add(k.turn([[.03, -.016], [.036, 0], [.03, .016]], 8), { surface: 'iron', at: [x, RY, .243], rot: [0, 0, 90], color: iron('#2e2632', '#cfc4d6') });
  }

  // ---- the heat dial under the window, needle hard over
  const G = [0, -.287], gz = curve(...G) + .006;
  k.add(k.turn([[.086, 0], [.077, .026], [.063, .012]], 16), { ...BR, at: [...G, gz], rot: [90, 0, 0] });
  // its face is lit from the oven, so it goes with the fire
  k.add(k.turn([[.068, .012], [.044, .0125]], 18), { ...FIRE, at: [...G, gz], rot: [90, 0, 0], color: (x, y) => { const a = Math.atan2(y - G[1], x); return a > -1.2 && a < .75 ? '#e80c0c' : a > .75 && a < 2.2 ? '#ff8c12' : '#e9c078'; } });
  k.add(k.turn([[.044, .0125], [0, .013]], 18), { ...FIRE, at: [...G, gz], rot: [90, 0, 0], color: '#ffe2a0' });
  k.add(k.plate([[-.024, -.008], [0, -.012], [.056, 0], [0, .012], [-.024, .008]], .008, 0), { surface: 'iron', at: [...G, gz + .02], rot: [0, 0, 14], color: '#2a2436' });
  k.add(k.ball(.013, 6, 4), { ...BR, at: [...G, gz + .022] });

  // ---- glare on the glass: two slanting strips
  for (const [x, y, w, h] of [[-.118, .085, .011, .085], [-.09, .083, .005, .07]]) k.add(new T.ShapeGeometry(new T.Shape([[-w - h * .3, -h / 2], [w - h * .3, -h / 2], [w + h * .3, h / 2], [-w + h * .3, h / 2]].map(p => new T.Vector2(...p)))), { ...FIRE, at: [x, y, curve(x, y)], rot: [0, 6, 0], color: '#ffb868' });

  // ---- bolts round the rim, horn caps, a shod foot
  const bolt = (x, y, r = .015, z = curve(x, y) + .01) => k.add(k.turn([[r, 0], [r * .75, r * .75], [0, r]], 5), { ...BR, at: [x, y, z], rot: [90, 0, 0] });
  for (const s of [1, -1]) {
    for (const [x, y] of [[.283, .09], [.28, -.06], [.232, -.235], [.15, -.345]]) bolt(s * x, y);
    k.add(k.gem(.03), { ...BR, at: [s * .345, .423, curve(.345, .42) + .012], rot: [0, 0, s * 20], scale: [.8, 1.2, .7] });
  }
  k.add(k.plate([[0, -.485], [.06, -.448], [.105, -.408], [.075, -.392], [.03, -.412], [0, -.395], [-.03, -.412], [-.075, -.392], [-.105, -.408], [-.06, -.448]], .09, .01), { ...BR, at: [0, 0, .112] });

  // ---- hinges on the outer side, wrenched off the wall, and the bit of wall that came too
  const strap = (pts, w, t, o) => {      // a flat bar through points [x, y, z, twist]
    const p = [], idx = []; for (const [x, y, z, a = 0, f = 1] of pts) { const c = Math.cos(a) * w * f, s = Math.sin(a) * w * f, u = Math.sin(a) * t, v = Math.cos(a) * t; for (const [i, j] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) p.push(x, y + i * c + j * -u, z + i * s + j * v); }
    const n = pts.length; for (let i = 0; i < n - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; idx.push(a, a + 4, b + 4, a, b + 4, b); }
    const e = (n - 1) * 4; idx.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); k.add(g, { surface: 'iron', color: (x, y, z, nx, ny, nz) => mix(mix('#3a303e', '#8d8296', nz * .5 + .4), '#e2d8e8', Math.max(0, ny) * .6), ...o });
  };
  for (const [y, tall] of [[.15, .05], [-.12, .046]]) {
    strap([[.235, y, curve(.235, y) + .02, 0, .7], [.265, y, curve(.265, y) + .022], [.32, y, curve(.32, y) + .02]], tall * .55, .008);
    k.add(k.rod(.021, tall * 2, 8), { surface: 'iron', at: [.334, y, .108], color: iron('#2e2632', '#d8cede') });
    for (const e of [1, -1]) k.add(k.turn([[.026, 0], [.021, .014], [0, .022]], 6), { ...BR, at: [.334, y + e * tall, .108], rot: [e > 0 ? 0 : 180, 0, 0] });
    bolt(.262, y, .013, curve(.262, y) + .028);
  }
  strap([[.334, .15, .11], [.37, .152, .125, .12], [.41, .158, .128, .25], [.455, .165, .118, .3], [.475, .168, .112, .3, .7]], .03, .008);
  strap([[.334, -.12, .11], [.365, -.122, .13, .35], [.39, -.13, .165, .9, 1], [.4, -.15, .2, 1.4, .85], [.385, -.175, .215, 1.7, .5], [.37, -.185, .21, 1.8, .12]], .026, .008);
  const brick = (x, y, w, h, z, d, r, c) => k.add(k.box(w, h, d, .009), { surface: 'paint_worn', at: [x, y, z], rot: [0, 0, r], color: (a, b, e, nx, ny, nz) => mix(mix(c, '#5c1c12', wave(.02, -.05, e - z)), '#ffb487', Math.max(0, ny) * .5 + Math.max(0, nz) * .12) });
  k.add(k.plate([[.372, .075], [.44, .068], [.482, .1], [.49, .17], [.47, .245], [.4, .25], [.365, .2]], .07, 0), { surface: 'paint_worn', at: [0, 0, .082], color: (x, y, z, nx, ny) => mix('#a08a80', '#f2dfc6', ny * .4 + .4) });
  brick(.412, .216, .085, .044, .078, .092, 3, '#c94f2c'); brick(.478, .208, .034, .042, .078, .086, -4, '#a83a22'); brick(.392, .16, .04, .046, .076, .084, 0, '#b0412a'); brick(.458, .156, .078, .046, .08, .092, 2, '#d85f34'); brick(.425, .102, .084, .044, .078, .092, -3, '#b8452a');
  bolt(.415, .16, .015, .134); bolt(.452, .166, .015, .128);

  // ---- his side: grip bar, bracket and straps
  hand.add(k.turn(Array.from({ length: 9 }, (_, i) => [i % 2 ? .0265 : .0205, -.105 + i * .02625]), 7), { surface: 'paint_worn', color: (x, y, z) => mix('#4a2010', '#d08440', (Math.hypot(x, z) - .02) * 170) });
  for (const s of [1, -1]) {
    hand.add(k.tube([[0, s * .1, 0], [0, s * .126, .008], [0, s * .142, .035], [0, s * .144, .05 + CLEAR]], .024, 4, 6), { surface: 'iron', color: iron('#3e3442', '#d0c6d8') });
    k.add(k.box(.42, .05, .016, .005), { surface: 'paint_worn', at: [0, s * .175, .052], color: (x, y, z, nx, ny) => mix('#5c2c14', '#b06a34', ny * .5 + .4 + Math.abs(x)) });
    for (const x of [-.18, .18]) k.add(k.turn([[.018, 0], [0, .012]], 6), { ...BR, at: [x, s * .175, .05], rot: [-90, 0, 0] });
  }

  const H = new T.Vector3(), V = new T.Vector3(), about = (m, h, rx = 0, sy = 1) => { m.scale.y = sy; m.rotation.x = rx; H.fromArray(h).setZ(h[2] + CLEAR); V.set(H.x, H.y * sy, H.z).applyEuler(m.rotation); m.position.copy(H).sub(V); };
  return { pivot: [0, 0, 0], animate({ t, power, pivot }) {
    const [fire, bird, lid] = pivot.children;
    about(fire, [0, -.21, .1], 0, 1 + .012 * Math.sin(t * 9) + .008 * Math.sin(t * 15.7) + power * .05);
    about(bird, D, .6 + t * 1.5 + power * 2.6);
    about(lid, HINGE, -(Math.max(0, Math.sin(t * 2.1)) ** 12 * (.16 + .1 * Math.sin(t * 40)) + power * 1.5));
  } };
}

export default {
  id: 'sg_oven_door', name: 'The Oven Door Itself', base: 'shield', slot: 'off_hand', cls: 'bouncer',
  note: 'Do not open. Dinner has twenty minutes left. It always has.',
  hold: { turn: 0, tilt: 0 },
  sky: 'ocean', icon: K => {
    const { path, face, line, oval, star, group } = K;
    const shell = (c, w) => path('M46 93Q24 81 20.5 62L20 40Q20 26 15 14Q30 21 46 20Q62 21 77 14Q72 26 72 40L71.5 62Q68 81 46 93Z', c, w);
    const knob = (x, y, a) => oval(x, y, 4.7, 4.7, '#3a2c40', 1.5) + group('rotate(' + a + ' ' + x + ' ' + y + ')', path('M' + (x - 1.3) + ' ' + (y - 4.6) + 'H' + (x + 1.3) + 'V' + (y + 2.4) + 'H' + (x - 1.3) + 'Z', 'gold', .7));
    return group('translate(5.5 9.5) scale(.9) rotate(-5 50 50)',
      // the hinges, and the wall that came with them
      path('M77 35 91 32 94 40 93 52 85 57 77 54Z', '#ead7be', 2.4) + path('M77 33.5 87 32 88 38.5 77 40Z', '#dd5a30', 1.3) + path('M83 41.5 94.5 40 95 46.5 84 48Z', '#c4472a', 1.3) + path('M77 50 87 49 87 56 78 56.5Z', '#dd5a30', 1.3) + face('M78 34.5 86.5 33.2V34.8L78 36Z M84 42.7 94 41.4V42.8L84 44Z', '#ffb387') +
      path('M66 41.5 90 42.5V48L66 48.5Z', '#8d8296', 1.8) + line('M68 43.3 88 44', '#ddd2e4', 1.2) + oval(85.5, 45.2, 1.5, 1.5, 'gold', .8) + path('M72 37H78V53H72Z', '#5a4e62', 1.8) + path('M71 34.5H79V38H71Z M71 52H79V55.5H71Z', 'gold', 1.4) +
      path('M66 65 78 65.5Q90 66 87 78Q83 75 78 71.5L66 71Z', '#8d8296', 1.8) + line('M69 66.8 78 67.3Q85 67.5 86 73', '#ddd2e4', 1.1) + path('M72 62H78V74H72Z', '#5a4e62', 1.6) + path('M71 60H79V63.4H71Z', 'gold', 1.4) +
      // the flue, clapping open
      path('M39 13Q36 4 41 6Q41 -1 46 -4Q48 1 51 1Q56 6 53 13Z', '#ff7a14', 1.8) + face('M42 13Q40 8 43.5 8Q44 4 46.5 2Q48 6 50 7Q52 10 50 13Z', '#fff0a0') +
      group('rotate(-52 37 11)', path('M36 9Q37 0 46 -1Q55 0 56 9Z', '#6b5d74', 2) + path('M35 8.5H57V11.5H35Z', 'gold', 1.4) + face('M40 6Q41 2 46 1.5Q42 4 42.5 7Z', '#dcd0e4')) +
      path('M36 12.5H56V17L59 23H33L36 17Z', '#3a2c40', 2) + path('M35 11.5H57V15.5H35Z', 'gold', 1.4) +
      // rim, bead, enamel
      shell('#6a5b77', 2.8) + line('M18.5 18Q31 23.5 46 23 M22.5 60 22 40Q22 28 18.5 18', '#d0c2dc', 1.5) +
      path('M46 87.5Q28 77 25.3 61L25 40Q25 29.5 22 22Q33 25 46 24.5Q59 25 70 22Q67 29.5 67 40L66.7 61Q64 77 46 87.5Z', '#e02222', 1.8) + face('M46 86Q29.5 76 26.8 61L26.5 57 28 70 46 74 64 70 65.4 57 65.2 61Q62.5 76 46 86Z', '#a30d1c') + line('M26.8 38 67 38', '#ff6a45', 2) +
      // the control panel and its knobs
      path('M23.5 23.5Q34 26 46 25.6Q58 26 68.5 23.5L66.5 34Q56 35.6 46 35.4Q36 35.6 25.5 34Z', '#ffedc6', 1.5) + face('M25.3 31.5Q46 34.5 66.7 31.5L66 33.4Q46 36 26 33.4Z', '#d9a35e') + knob(32, 29.6, -40) + knob(46, 30.2, 8) + knob(60, 29.6, 60) +
      // the window, the fire, the dinner
      group('translate(-5.5 -7.6) scale(1.12)', path('M46 42.5Q64 42.5 64 53V66Q64 72.5 57 72.5H35Q28 72.5 28 66V53Q28 42.5 46 42.5Z', 'gold', 2) + path('M46 45Q61.4 45 61.4 54V65.4Q61.4 70 56.4 70H35.6Q30.6 70 30.6 65.4V54Q30.6 45 46 45Z', '#ff5210', 1.4) +
      face('M31.5 69V61L35 56 37.5 62 42 53 45.5 61 50 54 53.5 61 57.5 55.5 60.5 61V69Z', '#ffb01e') + face('M31.7 69 32 65 35 62.5 38 66 41.5 62.5 45 66.5 49 62.5 52.5 66 56.5 62 60 65.5 60.3 69Z', '#fff8b8') +
      line('M31 57H61', '#2a1c2c', 2) + path('M52 55 57.5 52.8 58.6 54.6 54 57.6 M52 60 57.5 61.4 58.4 59.4 54 57.4', '#fff6e0', 1.1) + path('M34 57Q34.5 50.5 42.5 50.5Q48 50.5 51 53L55 54Q55.5 57 52 57.6L55 60Q52 63.4 48 62Q44 63.8 40 63Q34 61.6 34 57Z', '#d9741a', 1.7) +
      face('M36 55.6Q37.5 52 42.5 52Q46.5 52 48.5 53.6Q42 53.4 39.5 57Q37 58 36 55.6Z', '#ffd98a') + line('M43.5 57.5Q46.5 60.5 49.5 58', '#7a2c0a', 1.2) + face('M33 54Q33.5 48.8 39 47L36 54Z', '#ffe9b888')) +
      // the towel rail
      path('M27.5 36.5H31.5V42H27.5Z M60.5 36.5H64.5V42H60.5Z', '#3a2c40', 1.5) + path('M19 37.6H73V42.2H19Z', 'gold', 2) + line('M22 39H70', '#fffbe0', 1.2) + oval(18.5, 39.9, 3.6, 3.6, 'gold', 1.8) + oval(73.5, 39.9, 3.6, 3.6, 'gold', 1.8) +
      // the heat dial
      group('translate(0 2.6)', oval(46, 79, 6.4, 6.4, 'gold', 1.6) + oval(46, 79, 4.4, 4.4, '#fff3d2', .9) + face('M46 79 50.2 77A4.6 4.6 0 0 1 49.2 82.2Z', '#ec1c1c') + line('M46 79 49.4 78.6', '#1c1220', 1.6)) +
      bolts(oval)) + star(86, 85, .8) + star(13, 60, .6);
  },
  build,
};
