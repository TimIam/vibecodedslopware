// Things Off the Top Shelf: a broken end of shelf carried like a tray, and on it a tin, a teapot, a jar of something, one egg
// and an anvil. Every object stands in its own frame on the one below (STACK), and is its own surface/glow pair, so the pile can
// sway as a chain and come apart for a moment on a throw. pivot.children, in the order added: tin, teapot, jar, anvil, tape end.
const D = Math.PI / 180, TOP = .147, FAT = [1.13, .95, 1.13];      // FAT: everything on the shelf is drawn true, then made chunkier
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// where each foot stands in the frame below it, and how it is tipped there: [x, y, z], [rx, ry, rz] in degrees
const STACK = [
  { at: [-.02, TOP, .0], rot: [0, 0, -6] },            // tin, on the board
  { at: [.026, .11, .004], rot: [2, -24, 15] },         // teapot, on the tin
  { at: [-.014, .127, 0], rot: [-2, 24, 5] },           // jar, on the teapot's knob
  { at: [.01, .182, .002], rot: [3, -28, -25] },        // anvil, on the egg on the jar
];
const TIN = [[0, .003], [.072, 0], [.077, .004], [.077, .011], [.072, .015], [.072, .1], [.077, .104], [.077, .111], [.071, .115], [0, .109]];
const POT = [[0, .002], [.036, 0], [.044, .003], [.043, .011], [.064, .026], [.077, .047], [.077, .064], [.064, .084], [.048, .094]];
const JAR = [[0, 0], [.052, .001], [.061, .009], [.063, .02], [.063, .078], [.057, .093], [.049, .1]];
const radius = (prof, y) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1] && prof[i][1] > prof[i - 1][1]) { const [r, a] = prof[i - 1], [q, b] = prof[i]; return r + (q - r) * clamp((y - a) / (b - a)); } return prof.at(-1)[0]; };

function build(k) {
  const T = k.THREE, mix = k.mix, RED = '#f0322c', WHITE = '#fff8ea';
  const mat = (at, rot) => new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(r => r * D))), new T.Vector3(1, 1, 1));
  const REST = []; STACK.forEach((s, i) => REST.push(mat([s.at[0], s.at[1] * (i ? FAT[1] : 1), s.at[2]], s.rot).premultiply(i ? REST[i - 1] : new T.Matrix4())));
  // shapes for object i, given and painted in its own frame
  const on = (i, look) => { const M = REST[i].clone().multiply(new T.Matrix4().makeScale(...FAT)), back = M.clone().invert(), R = new T.Matrix3().setFromMatrix4(back), v = new T.Vector3(), n = new T.Vector3();
    return (g, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color }) => { const s = Array.isArray(scale) ? scale : [scale, scale, scale], m = mat(at, rot).multiply(new T.Matrix4().makeScale(...s)).premultiply(M);
      k.add(g.clone().applyMatrix4(m), { ...look, part: 'motion', color: typeof color === 'function' ? (x, y, z, a, b, c) => { v.set(x, y, z).applyMatrix4(back); n.set(a, b, c).applyMatrix3(R); return color(v.x, v.y, v.z, n.x, n.y, n.z); } : color }); }; };
  // hazard tape: quads between two edges, red and white by turns. edge(u) -> [[x, y, z], [x, y, z]], lower then upper
  const tape = (put, n, edge, { both = false, round = false, shade = () => 1 } = {}) => { for (let c = 0; c < 2; c++) {
    const p = []; for (let i = c; i < n; i += 2) { const [a, b] = edge(i / n), [d, e] = edge((i + 1) / n), q = [a, d, e, a, e, b]; for (const v of q) p.push(...v); if (both) for (const v of q.reverse()) p.push(...v); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); if (round) { const N = g.attributes.normal, l = new T.Vector3(); for (let j = 0; j < N.count; j++) { l.set(p[j * 3], 0, p[j * 3 + 2]).normalize(); N.setXYZ(j, l.x, .6 * N.getY(j), l.z); } g.normalizeNormals(); }
    put(g, { color: (x, y, z, nx, ny, nz) => mix(c ? '#c9b8c6' : '#93102c', c ? WHITE : RED, shade(x, y, z, nx, ny, nz)) }); } };
  // tape hugging a turned shape: a0..a1 degrees round it (0 is the front, 90 is +x), climbing y0..y1; the stripes slant
  const wrap = (put, prof, n, a0, a1, y0, y1, off = .003, w = .021) => tape(put, n, u => { const a = (a0 + (a1 - a0) * u) * D, y = y0 + (y1 - y0) * u, up = a + .16; return [[a, y - w / 2], [up, y + w / 2]].map(([q, h]) => { const r = radius(prof, h) + off; return [Math.sin(q) * r, h, Math.cos(q) * r]; }); }, { round: true, shade: (x, y, z, nx, ny, nz) => .85 + ny * .3 });

  // ---- the shelf: a post for a grip, a scrolled bracket each side, and a board broken off at both ends
  const P = { surface: 'paint_worn' };
  // the grip is all tape: each turn starts where the last one ends, nine stripes round, so they run on as a barber's pole
  tape((g, o) => k.add(g, { ...P, ...o }), 45, u => { const a = u * Math.PI * 10, y = -.108 + u * .18; return [[a, y], [a + Math.PI / 4.5, y + .036]].map(([q, h]) => [Math.sin(q) * .0245, h, Math.cos(q) * .0245]); }, { round: true, shade: (x, y, z, nx, ny, nz) => .75 + nz * .3 });
  k.add(k.turn([[0, -.134], [.02, -.133], [.034, -.126], [.034, -.108], [.026, -.1], [.02, -.092]], 6), { ...P, color: (x, y, z, nx, ny) => mix('#b1501a', '#ffe07c', (y + .15) * 17 + nx * .2) });
  k.add(k.turn([[.022, .078], [.034, .084], [.034, .096], [.026, .104], [.03, .12], [.05, .124]], 9), { ...P, color: (x, y) => mix('#b1501a', '#ffe07c', (y - .08) * 26) });
  for (const s of [1, -1]) k.add(k.tube([[s * .026, .068, 0], [s * .062, .066, 0], [s * .102, .09, 0], [s * .108, .117, 0], [s * .085, .115, 0], [s * .08, .1, 0]], u => .0115 - .004 * u, 9, 4), { ...P, scale: [1, 1, 1.5], color: (x, y, z, nx, ny) => mix('#b1501a', '#ffdc74', .45 + ny * .5) });
  const board = [[-.1, -.083], [-.03, -.088], [.05, -.085], [.13, -.088], [.152, -.06], [.128, -.045], [.168, -.012], [.136, .012], [.158, .046], [.126, .058], [.138, .086], [.04, .088], [-.05, .085], [-.098, .087], [-.122, .07], [-.102, .05], [-.13, .02], [-.108, -.004], [-.128, -.034], [-.104, -.052]];
  k.add(k.plate(board, .03, .006), { ...P, at: [0, .133, 0], rot: [-90, 0, 0], color: (x, y, z, nx, ny, nz) => {
    const raw = wave(.106, .126, Math.abs(x - .012) + (x < 0 ? .008 : .012) + .008 * Math.sin(z * 90)), grain = .5 + .5 * Math.sin(z * 170 + Math.sin(x * 40) * 2);
    return mix(mix(mix('#14559c', '#3fc2ee', ny > .3 ? .85 : .3 + (y - .118) * 18), '#c4f4ff', ny > .2 && ny < .95 ? .7 : 0), mix('#b5561e', '#ffd487', .35 + grain * .45 + (ny > .5 ? .2 : 0)), raw); } });
  for (const [x, z, l, a, t] of [[.128, -.03, .05, 84, 14], [.13, .034, .056, 100, -10], [-.103, .036, .036, -92, 10], [-.1, -.02, .034, -84, -12]]) k.add(k.rod(.012, l, 4, .001), { ...P, at: [x + Math.sign(x) * l * .4, .132, z], rot: [t, 0, -a], color: '#ffc878' });
  // the price rail along its front, and the ticket (an arrow pointing down, which is where it is all going)
  k.add(k.box(.216, .034, .012, .004), { ...P, at: [.012, .131, .092], rot: [-8, 0, 0], color: (x, y, z, nx, ny, nz) => mix('#d97712', '#ffe566', (y - .114) * 26 + ny * .3) });
  k.add(new T.BoxGeometry(.062, .042, .008), { ...P, at: [-.052, .129, .1], rot: [-8, 0, 5], color: (x, y) => mix('#e6c9a2', '#fffdf0', (y - .11) * 40) });
  k.add(k.plate([[-.008, .013], [.008, .013], [.008, 0], [.017, 0], [0, -.016], [-.017, 0], [-.008, 0]], .004, 0), { ...P, at: [-.052, .129, .1055], rot: [-8, 0, 5], color: RED });

  // ---- tin: yellow label, one tomato, one dent
  const tin = on(0, { surface: 'paint_worn' }), dent = p => { const d = Math.exp(-(((Math.atan2(p.x, p.z) - 1.05) / .34) ** 2 + ((p.y - .078) / .026) ** 2)); p.x *= 1 - .24 * d; p.z *= 1 - .24 * d; return d; };
  const wall = []; wall.push(...TIN.slice(0, 5)); for (const [r, y] of [[.0745, .019], [.0745, .029], [.0745, .055], [.0745, .078], [.0745, .097]]) wall.push([r, y]); wall.push(...TIN.slice(6));
  tin(k.bend(k.turn(wall, 16), dent), { color: (x, y, z, nx, ny) => { const a = Math.atan2(x, z), d = Math.exp(-(((a - 1.05) / .34) ** 2 + ((y - .078) / .026) ** 2));
    if (y < .0165 || y > .098) return mix('#6d7fae', '#f6fbff', .5 + ny * .4 + .25 * Math.sin(a * 5));
    if (y < .03 || y > .088) return mix('#b51530', '#ff5140', .5 + y * 5); return mix(mix('#ffab1c', '#ffee58', wave(.02, .06, y)), '#b8561a', d * .5); } });
  const label = (g, x, y, sx, sy, sz, rot, color) => { g = g.clone().scale(sx, sy, sz).rotateZ(rot * D).translate(x, y, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / .074, r = .074 + p.getZ(i); p.setX(i, Math.sin(a) * r); p.setZ(i, Math.cos(a) * r); } g.computeVertexNormals(); return tin(g, { color }); };
  for (const side of [0, Math.PI * .074 * 1.04]) {
    label(k.ball(1, 11, 6), side - .004, .053, .032, .026, .013, 0, (x, y, z, nx, ny) => mix('#b80f28', '#ff5a36', .35 + (y - .04) * 14 + ny * .2));
    for (const a of [-70, -24, 24, 70]) label(k.ball(1, 5, 3).translate(0, .9, 0), side - .004, .078, .0062, .0118, .0145, a + 180, (x, y) => mix('#1b8a3a', '#6fe04a', (y - .056) * 40));
    label(k.ball(1, 5, 3), side - .02, .06, .005, .0075, .014, -25, '#ffd9c0');
  }
  wrap(tin, TIN.slice(1, 9), 15, 62, 268, .028, .09, .0055);

  // ---- teapot: blue-and-white china, its cracks mended in gold
  const pot = on(1, { surface: 'bone', glow: .1 }), china = (x, y, z, nx, ny) => mix(mix('#0d2a96', '#2b8cff', wave(.0, .07, y)), '#8ad2ff', Math.max(0, ny) * .75);
  pot(k.turn(POT, 18), { color: china });
  pot(k.turn([[.05, .09], [.052, .096], [.046, .1], [.03, .109], [.012, .1125]], 14), { color: (x, y) => y < .1 ? mix('#0f2f9c', '#3f8cf6', (y - .088) * 80) : mix('#ffffff', '#cfe0fa', (y - .1) * 60) });
  pot(k.turn([[.008, .11], [.013, .115], [.015, .121], [.011, .127], [0, .1285]], 7), { color: (x, y) => mix('#cf6a14', '#ffe27a', (y - .11) * 55) });
  pot(k.tube([[.066, .034, 0], [.092, .044, 0], [.106, .068, 0], [.12, .09, 0], [.134, .096, 0]], u => .021 - .0115 * u, 7, 7), { color: (x, y, z, nx, ny) => mix('#1238a8', '#58b0ff', y * 7 + ny * .3) });
  pot(k.ring(.0105, .0042, 7, 3), { at: [.135, .0965, 0], rot: [0, 90, -25], color: '#ffc63e' }); pot(k.ball(1, 6, 3), { at: [.1345, .0962, 0], rot: [0, 0, -25], scale: [.002, .0095, .0095], color: '#0a1c52' });
  pot(k.tube([[-.062, .08, 0], [-.094, .09, 0], [-.121, .076, 0], [-.118, .046, 0], [-.094, .03, 0], [-.066, .03, 0]], u => .0088 + .003 * Math.sin(u * 3.1), 9, 5), { color: (x, y, z, nx, ny) => mix('#a9c0ee', '#ffffff', .5 + ny * .5) });
  // gold seams: down from the lid, forking
  for (const [flip, line] of [[0, [[-.62, .091], [-.5, .08], [-.66, .07], [-.46, .058], [-.56, .045], [-.4, .034]]], [0, [[-.46, .058], [-.2, .053], [-.06, .04]]], [1, [[-.3, .09], [-.1, .078], [-.3, .062], [-.05, .05], [-.16, .036]]], [1, [[-.05, .05], [.24, .056], [.42, .044]]]])
    pot(k.tube(line.map(([a, y]) => { const r = radius(POT, y) + .0008; a += flip * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), .0032, line.length * 2 - 2, 3), { color: '#ffb81f' });
  wrap(pot, POT, 20, 196, 544, .046, .08, .0052);

  // ---- the jar, and the one thing in it, which has seen the anvil
  const jar = on(2, { surface: 'glass', glow: .32 });
  jar(k.turn(JAR, 16), { color: (x, y, z, nx, ny, nz) => { const a = Math.atan2(x, z), rim = Math.abs(nz) < .45 ? .3 : 0; if (y < .008 || y > .09) return '#cffbd0'; return y > .083 ? mix('#e9ffb0', '#ffffff', .4) : mix(mix('#3f9a1e', '#c8f23c', wave(.0, .08, y)), '#eaffb8', rim * (.6 + .4 * Math.sin(a * 2))); } });
  jar(k.turn([[.05, .098], [.056, .1], [.058, .105], [.058, .117], [.053, .1215], [.0, .1225]], 14), { color: (x, y, z) => { const a = Math.atan2(x, z); return y > .119 ? mix('#ff8d3a', '#d8371c', Math.hypot(x, z) / .055) : mix('#8c1420', '#f2542a', .5 + .5 * Math.sin(a * 16)); } });
  const pickle = (x, y, z, sx, sy, sz, tip, col) => jar(k.bend(k.ball(1, z > 0 ? 10 : 6, z > 0 ? 7 : 5), p => { const b = 1 + .1 * Math.sin(p.y * 9 + p.x * 7) * Math.sin(p.x * 8 + 1); p.x = p.x * b + .1 * p.y * p.y; p.z *= b; }), { at: [x, y, z], rot: [0, Math.atan2(x, z) / D, tip], scale: [sx, sy, sz], color: col });
  const green = (x, y, z, nx, ny) => mix(mix('#0e4a22', '#2f8f2c', wave(.01, .07, y)), '#7fd13a', Math.max(0, ny) * .7);
  pickle(.002, .043, .044, .034, .04, .03, 6, green); pickle(-.03, .04, -.045, .018, .033, .014, 14, green); pickle(.032, .046, -.043, .017, .034, .014, -10, green);
  for (const s of [1, -1]) { jar(k.ball(1, 9, 6), { at: [s * .0165, .061, .067], scale: [.0175, .02, .013], color: (x, y) => mix('#c9e8d8', '#ffffff', (y - .045) * 40) }); jar(k.ball(1, 6, 4), { at: [s * .0165 + .003, .0685, .0772], scale: [.0082, .0092, .0045], color: '#1a0d2a' });
    jar(k.ball(1, 5, 3), { at: [s * .041, .036, .049], rot: [0, s * 40, 0], scale: [.0095, .0075, .006], color: '#5fb52e' }); for (const a of [-40, 0, 40]) jar(k.ball(1, 4, 3), { at: [s * .041 + Math.sin(a * D) * .0095, .036 + Math.cos(a * D) * .011, .05], rot: [0, 0, -a], scale: [.0034, .0066, .005], color: '#7fd13a' }); }
  jar(k.ball(1, 7, 4), { at: [.002, .034, .0725], scale: [.0085, .0065, .0036], color: '#1a0d2a' });
  for (const [a, y, h] of [[-52, .05, .056], [142, .05, .052]]) jar(new T.BoxGeometry(.009, h, .006), { at: [Math.sin(a * D) * .063, y, Math.cos(a * D) * .063], rot: [0, a, 0], color: '#fbfff0' });
  wrap(jar, JAR, 14, 74, 252, .03, .076, .0045);
  jar(k.bend(k.ball(1, 10, 6), p => { const f = 1 - .16 * p.y; p.x *= f; p.z *= f; }), { at: [.008, .152, .002], scale: [.0245, .0325, .0245], color: (x, y, z, nx, ny) => mix('#c98a62', '#fff3dc', .4 + ny * .5) });

  // ---- anvil
  const anvil = on(3, { surface: 'iron', glow: .02 });
  const side = [[-.066, .002], [-.06, 0], [.06, 0], [.066, .004], [.064, .018], [.04, .03], [.03, .044], [.034, .058], [.052, .068], [.09, .076], [.124, .09], [.138, .1], [.128, .104], [.09, .106], [.058, .106], [.056, .115], [-.088, .115], [-.09, .084], [-.05, .072], [-.034, .058], [-.03, .044], [-.04, .03], [-.064, .018]];
  anvil(k.bend(k.plate(side, .086, .006, { steps: 1 }), p => { const waist = 1 - .42 * wave(.012, .034, p.y) * wave(.082, .062, p.y); p.z *= waist * (1 - .9 * wave(.05, .15, p.x) * wave(.06, .075, p.y)); }), { color: (x, y, z, nx, ny, nz) => {
    const worn = Math.max(y > .108 && Math.abs(nz) < .9 ? (ny > .95 ? .45 : .85) : 0, wave(.09, .14, x) * .55, ny > .55 && ny < .95 ? .4 : 0); return mix(mix(mix('#17103a', '#464a96', wave(0, .11, y)), '#7a70d0', Math.max(0, nx) * .4), '#dfe9ff', worn); } });
  // its own sticker, both sides: this way up, handle with care (a wine glass)
  for (const s of [1, -1]) { const q = { rot: [0, s > 0 ? 0 : 180, 0] };
    anvil(new T.BoxGeometry(.05, .031, .006), { ...q, at: [-.02, .0945, s * .0435], color: '#fff6e0' });
    anvil(k.plate([[-.009, .012], [.009, .012], [.0065, .001], [.002, -.002], [.002, -.008], [.008, -.0115], [-.008, -.0115], [-.002, -.008], [-.002, -.002], [-.0065, .001]], .004, 0), { ...q, at: [-.02, .0945, s * .0462], color: '#e0212c' }); }
  // tape twice round the waist, then away
  const hoop = [[-.034, -.028], [.034, -.028], [.034, .028], [-.034, .028]].reverse(), loop = (u, d) => { const f = ((u * 4 % 4) + 4) % 4, i = Math.floor(f), a = hoop[i], b = hoop[(i + 1) % 4], t = f - i; return [(a[0] + (b[0] - a[0]) * t) * (1 + d), (a[1] + (b[1] - a[1]) * t) * (1 + d)]; };
  tape((g, o) => anvil(g, o), 12, u => { const a = loop(u, .06), b = loop(u, .06); return [[a[0], .034, a[1]], [b[0], .058, b[1]]]; });
  const KNOT = [.036, .046, .012], end = new T.Vector3(...KNOT).applyMatrix4(REST[3]);
  const fly = u => [end.x + .125 * u + .018 * Math.sin(u * 7), end.y - .02 - .16 * u * u + .024 * Math.sin(u * 8.5), end.z + .012 - .05 * u + .02 * Math.sin(u * 6)];
  tape((g, o) => k.add(g, { surface: 'cloth', part: 'motion', ...o }), 12, u => { const p = fly(u), q = fly(u + .02), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, w = .015, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; return [[p[0] - nx * w, p[1] - ny * w, p[2] - .006], [p[0] + nx * w, p[1] + ny * w, p[2] + .006]]; }, { both: true, shade: (x, y, z, nx, ny, nz) => .75 + .25 * nz });

  // ---- a pile that is always going to fall
  const back = REST.map(m => m.clone().invert()), A = REST.map(() => new T.Matrix4()), step = new T.Matrix4(), rot = new T.Matrix4(), e = new T.Euler(), v = new T.Vector3();
  const q = new T.Quaternion(), aim = new T.Quaternion(), lean = new T.Quaternion(), LEAN = new T.Euler();
  // Thrown from behind the ear, the fist would tip the pile through his cap and into his boxes. He is better than that: whatever
  // the arm does it stays upright in the hero's own frame, leaning out past his cheek and into the throw. Only a fall ends it.
  const level = (pivot, w, hit) => { const node = pivot.parent, body = node?.children[0]; pivot.quaternion.identity(); if (!body) return; body.quaternion.identity();
    let man = node.parent; while (man && !man.userData.char) man = man.parent; if (!man) return;
    LEAN.set((2 + 8 * w + 22 * hit) * D, 0, (-11 - 5 * w) * D); node.updateWorldMatrix(true, false); node.getWorldQuaternion(q).invert(); man.getWorldQuaternion(aim).premultiply(q); body.quaternion.slerp(aim.multiply(lean.setFromEuler(LEAN)), 1 - (man.userData.char.deadW || 0)); pivot.quaternion.copy(body.quaternion); };
  return { pivot: [0, 0, 0], animate({ t, walk, hit, cast, power, pivot }) {
    level(pivot, wave(0, .4, power), hit);
    const kids = pivot.children, big = 1 + walk * .5 + cast * .8, set = (m, a) => { if (!m) return; m.matrixAutoUpdate = false; m.matrix.copy(a); m.matrixWorldNeedsUpdate = true; };
    for (let i = 0; i < 4; i++) {
      // the wave runs up the pile; on a throw each one leaves the one below, the top first, and they land in order from the bottom
      const swing = [1.1, 2.6, 3.4, 5.2][i] * big, a = Math.sin(t * 2.1 - i * 1.15), up = wave(.2 - i * .05, 1, hit) * [.006, .018, .022, .034][i] + cast * .004 * i * Math.abs(Math.sin(t * 8 - i));
      rot.makeRotationFromEuler(e.set((Math.sin(t * 1.5 - i) * swing * .5 + hit * [0, 4, -7, 9][i]) * D, (Math.sin(t * .8 + i) * 3 * i / 3 + hit * [0, 8, -14, 20][i]) * D, (a * swing + hit * [0, -5, 8, -11][i]) * D));
      A[i].copy(i ? A[i - 1] : step.identity()).multiply(step.makeTranslation(...v.set(0, up, 0).toArray())).multiply(REST[i]).multiply(rot).multiply(back[i]);
      set(kids[i], A[i]);
    }
    rot.makeRotationFromEuler(e.set(Math.sin(t * 5.2) * 9 * D, (Math.sin(t * 3.7) * 12 - hit * 25) * D, (Math.sin(t * 4.4) * 8 + hit * 42) * D));
    set(kids[4], A[4] = (A[4] || new T.Matrix4()).copy(A[3]).multiply(step.makeTranslation(end.x, end.y, end.z)).multiply(rot).multiply(step.makeTranslation(-end.x, -end.y, -end.z)));
  } };
}

export default {
  id: 'sg_top_shelf', name: 'Things Off the Top Shelf', base: 'thrown', slot: 'ranged', cls: 'stocker',
  note: 'The egg is fine. The egg has always been fine.',
  hold: { turn: 0, tilt: 0, grip: 'lantern' }, sky: 'sun',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, at = (x, y, r, b) => group('translate(' + x + ' ' + y + ') rotate(' + r + ')', b), R = '#f0322c', W = '#fff8ea';
    // tape: a fat line, then its white blocks as dashes
    const tape = (d, w = 5) => line(d, '#140c1f', w + 3.2) + line(d, R, w) + '<path d="' + d + '" fill="none" stroke="' + W + '" stroke-width="' + w + '" stroke-linecap="butt" stroke-dasharray="4.4 4.4"/>';
    return group('translate(50 50) scale(1.03) translate(-50 -49)',
      // grip, bracket, board
      path('M44.5 86H55.5V99H44.5Z', R, 2.4) + face('M45.6 93 54.4 88V91.6L45.6 96.6Z', W) + face('M45.6 87.4 50 87.2 45.6 89.8Z', W) + path('M42 97H58L60 101 57 104H43L40 101Z', 'gold', 2.2) +
      line('M46 92Q33 95 28 86 M54 92Q67 95 72 86', '#140c1f', 6) + line('M46 92Q33 95 28 86 M54 92Q67 95 72 86', '#ffc646', 3) +
      path('M14 78 86 78 80 81.5 88 84 79 89H20L13 86 19 83Z', '#ffc06a', 2.6) + face('M22 79.4H78V82.4H22Z', '#35b8ee') + path('M22 82.4H77V88H22Z', '#ffd83e', 1.6) + path('M33 81H45V90H33Z', W, 1.5) + face('M37.6 82.4H40.4V85.2H42.6L39 88.8 35.4 85.2H37.6Z', R) +
      // tin
      at(47, 79, 5, path('M-20 -21H20V0H-20Z', '#ffd938', 2.6) + face('M-19 -4H19V-1H-19Z M-19 -19H19V-16.5H-19Z', '#e8332c') + face('M11 -16.5H19V-4H11Z', '#e08a1a') + path('M-22 -23H22V-18.6H-22Z M-22 -2.4H22V1.6H-22Z', 'steel', 2) +
        oval(-3, -9.4, 7.6, 6, R, 1.8) + face('M-3 -17.4 -.8 -14 3 -14.6 -.2 -11.6 -3 -12.6 -5.8 -11.6 -9 -14.6 -5.2 -14Z', '#3fc044') + oval(-6.4, -9.6, 1.5, 1.9, '#ffd0b0', 0)) +
      // teapot
      at(52, 56.5, -7, line('M-18 -14Q-33 -17 -30 -7Q-28 0 -17 -2', '#140c1f', 7.4) + line('M-18 -14Q-33 -17 -30 -7Q-28 0 -17 -2', W, 3.6) + path('M15 -3Q25 -4 27 -14L34 -18 36 -14Q32 0 17 4Z', '#3b9bff', 2.4) + line('M33 -19 37.4 -13.4', '#ffcf4a', 3) +
        path('M-20 -7Q-20 -17 -10 -18H10Q20 -17 20 -7Q20 1 9 3H-9Q-20 1 -20 -7Z', '#2673ee', 2.6) + face('M-18 -10Q-16 -16 -8 -16.6H6Q-10 -14 -14 -6Q-18 -5 -18 -10Z', '#8bd4ff') + face('M18.6 -6Q18 0 8 1.8H-8Q12 0 18.6 -6Z', '#123a9e') +
        line('M-7 -17 -4 -12 -8 -8 -3 -4 -5 1', '#ffc62e', 2) + tape('M-19 -2Q0 5 19 -9', 4.4) + path('M-12 -18Q-9 -23 0 -23Q9 -23 12 -18Z', W, 2.2) + oval(0, -24.4, 3, 2.6, 'gold', 1.8)) +
      // jar
      at(46, 32.5, -10, path('M-14 -17H14Q17 -14 17 -10V-2Q17 1.5 13 1.5H-13Q-17 1.5 -17 -2V-10Q-17 -14 -14 -17Z', '#a8e82c', 2.6) + face('M-15.4 -10Q-15.4 -14 -12 -15.6H12Q15.4 -13 15.4 -9Q4 -14 -15.4 -7Z', '#eaffa8') +
        path('M-9 .6Q-11 -12 0 -13Q11 -12 9 .6Z', '#2a8c33', 1.6) + oval(-4.4, -9.4, 4.7, 5, '#ffffff', 1.6) + oval(5, -9.4, 4.7, 5, '#ffffff', 1.6) + oval(-3.6, -11.4, 2.2, 2.4, '#140c1f', 0) + oval(5.8, -11.4, 2.2, 2.4, '#140c1f', 0) + oval(.4, -1.8, 2.2, 1.9, '#140c1f', 0) + line('M-13.4 -11V-3', '#ffffff', 2.2) +
        path('M-16 -22H16V-16.4H-16Z', '#ff5a30', 2.4) + line('M-9 -20.6V-18 M-2 -20.6V-18 M5 -20.6V-18 M12 -20.6V-18', '#a81a20', 1.8)) +
      // tape end, egg, anvil
      tape('M56 1Q72 4 71 14Q70 24 82 28', 5) + oval(43.5, 7, 5, 6, '#ffe9c9', 2.2) + oval(42, 4.8, 1.5, 2, '#ffffff', 0) +
      at(46, 1.6, 10, path('M-13 0Q-13 -4 -7 -5.4L-6 -9.4Q-9 -13 -20 -13.6V-22H12V-19.6H33Q24 -11.6 9 -10.6L6 -9.4 7 -5.4Q13 -4 13 0Z', '#4a4b9c', 2.8) + face('M-18.6 -20.6H11V-18.6H-18.6Z M12 -18.4H28L23 -16.4H12Z', '#e2ebff') + face('M-18.6 -15.4Q-8 -14 -4 -10H4L9 -12.4 20 -14.6Q10 -9 6.4 -8.6L7 -4.4Q11 -3 11.6 -1.2H-3L-1 -10Z', '#241a55') + path('M-14 -19.4H-3V-10.8H-14Z', W, 1.4) + face('M-11.6 -18H-5.4L-7.4 -14.4V-13L-5.8 -12H-11.2L-9.6 -13V-14.4Z', R) + tape('M-6.4 -7H6.4', 3.6))
    ).replace('translate(50 50) scale(1.03)', 'translate(50 50) scale(.81 .715) translate(-1 10)') + star(16, 30, .8) + star(88, 62, .7);
  },
  build,
};
