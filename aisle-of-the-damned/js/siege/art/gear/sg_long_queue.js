// The Longest Queue: a bow with a red carpet along its back, a counter bell over the fist, and a line of customers from either tip.
// +Z is the way the arrow goes, so the string is on the -Z side. The back is one arc, and everybody stands straight up from it,
// so the lower half has been upside down for years. A shot rings the bell, the line closes up, and then it closes back down.
// All of it moves by morph targets the kit's meshes do not have: put() notes where each corner goes, animate() ties it on.
const D = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const R = .71, FRONT = .13, END = 57.7, FIRST = 15.8, GAP = 11.5, BIG = 1.12, SLIDE = .17, PULL = -.45;      // the arc and its foremost point, its end and the places in line (degrees)
const at = (a, h = 0, x = 0) => [x, (R + h) * Math.sin(a * D), FRONT - R + (R + h) * Math.cos(a * D)];
const NOCK = at(END, -.062);
const bend = y => { const w = clamp((Math.abs(y) - .16) / .4, 0, 1.2), q = w * w; return [0, -Math.sign(y) * .05 * q, -.105 * q]; };
const POSES = 8;      // bend, close up x3 (the front of the line goes first), waddle, hop x2, look round
let three, moves;

function build(k) {
  const T = three = k.THREE, mix = k.mix; moves = {};
  const GOLD = { surface: 'gold', glow: .16 }, VELVET = { surface: 'cloth' }, WOOD = { surface: 'timber' }, COAT = { surface: 'cloth', part: 'motion' }, SKIN = { surface: 'wax', part: 'motion' };
  const stand = (a, s = 1) => { const n = a * D, m = new T.Matrix4().makeBasis(new T.Vector3(s, 0, 0), new T.Vector3(0, s * Math.sin(n), Math.cos(n)), new T.Vector3(0, -s * Math.cos(n), Math.sin(n))); const p = at(a); return m.setPosition(0, s * p[1], p[2]); };      // x across, y up from the carpet, z towards the bell
  // colour is asked in the shape's own space, before it is stood in place; its last argument is the middle height of the face, for hard edges
  const put = (geo, { color, ...o }, m = new T.Matrix4(), poses = (l, w) => [bend(w.y)]) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position.array, N = g.attributes.normal.array, p = [], n = [], A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    for (let j = 0; j < P.length; j += 9) { A.fromArray(P, j); B.fromArray(P, j + 3).sub(A); C.fromArray(P, j + 6).sub(A); if (B.cross(C).length() > 1e-9) for (let q = j; q < j + 9; q++) { p.push(P[q]); n.push(N[q]); } }      // a turned shape's points leave empty triangles
    g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
    const list = moves[(o.part || 'body') + '|' + (o.surface || '') + '|' + (o.glow || 0)] ||= [], l = new T.Vector3(), w = new T.Vector3(); let i = 0;
    for (let j = 0; j < p.length; j += 3) { l.fromArray(p, j); w.copy(l).applyMatrix4(m); list.push(poses(l, w)); }
    k.add(g.applyMatrix4(m), { ...o, color: typeof color === 'function' ? () => { const j = i++ * 3; const f = j - j % 9; return color(p[j], p[j + 1], p[j + 2], n[j], n[j + 1], n[j + 2], (p[f + 1] + p[f + 4] + p[f + 7]) / 3); } : color });
  };
  const gold = (x, y, z, nx, ny, nz) => mix(mix('#e06a08', '#ffc02a', ny * .5 + .7), '#fff6b8', clamp(Math.abs(nx) * .45 + nz * .3));
  const walnut = (x, y, z, nx, ny) => mix(mix('#4a1a14', '#a8542a', ny * .5 + .55), '#e09a54', clamp(Math.abs(nx) - .55));

  // ---- the back of the bow: a walnut deck, a gold lip either side, and the carpet
  const ROWS = 18, half = a => lerp(.06, .034, wave(20, END, Math.abs(a))), deep = a => lerp(.05, .024, wave(5, END, Math.abs(a)));
  const sweep = (section, o) => { const v = [];
    for (let i = 0; i < ROWS; i++) { const a = lerp(-END, END, i / ROWS), b = lerp(-END, END, (i + 1) / ROWS), A = section(a).map(([x, h]) => at(a, h, x)), B = section(b).map(([x, h]) => at(b, h, x)); for (let j = 0; j < A.length - 1; j++) v.push(A[j], A[j + 1], B[j + 1], A[j], B[j + 1], B[j]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v.flat(), 3)); g.computeVertexNormals(); put(g, o); };
  const up = (y, z) => Math.hypot(y, z - FRONT + R) - R;
  sweep(a => [[-half(a) + .012, 0], [half(a) - .012, 0]], { ...VELVET, color: (x, y) => mix('#e01c44', '#a00a3a', .5 + .5 * Math.sin(y * 60)) });
  for (const s of [1, -1]) sweep(a => { const w = half(a), q = [[w - .013, -.004], [w - .008, .008], [w + .004, .004], [w + .002, -.018]]; return s > 0 ? q : q.map(([x, h]) => [-x, h]).reverse(); }, { ...GOLD, color: gold });
  sweep(a => { const w = half(a), d = deep(a); return [[w, -.014], [w * .5, -d], [-w * .5, -d], [-w, -.014]]; }, { ...WOOD, color: (x, y, z) => mix('#54201a', '#b8643a', wave(-.045, -.012, up(y, z))) });

  // ---- the grip, and the two brackets that carry the shop in front of the fist
  put(k.turn([[.0225, -.125], [.0245, -.07], [.0225, -.035], [.0245, 0], [.0225, .035], [.0245, .07], [.0225, .125]], 8), { ...VELVET, color: (x, y, z) => mix('#7a0c34', '#e83a58', Math.sin(y * 170 + Math.atan2(z, x)) * .5 + .5) });
  for (const s of [1, -1]) {
    put(k.turn([[.02, -.018], [.034, -.012], [.034, .012], [.02, .018]], 8), { ...GOLD, color: gold }, new T.Matrix4().makeTranslation(0, s * .118, 0));
    const [, y, z] = at(20, -.035); put(k.tube([[0, s * .125, 0], [0, s * .17, .008], [0, s * y, z]], u => lerp(.023, .028, u), 4, 5), { ...GOLD, color: gold });
  }
  put(k.box(.128, .05, .15, .008).translate(0, .024, 0), { ...WOOD, color: (x, y, z, nx, ny, nz) => walnut(x, y, z, nx, y * 30 - .6, nz) }, stand(0));
  put(k.box(.15, .016, .172, .005).translate(0, .053, 0), { ...GOLD, color: gold }, stand(0));

  // ---- the rope barrier: a grand post at either tip that the string is tied to, a pair half way, and velvet between
  for (const s of [1, -1]) {
    put(k.turn([[0, -.078], [.024, -.056], [.042, -.03], [.042, .012], [.014, .036], [.013, .112], [.034, .13], [.034, .162], [0, .188]], 7), { ...GOLD, color: gold }, stand(END, s));
    put(k.box(.13, .02, .02, 0).translate(0, .096, 0), { ...GOLD, color: gold }, stand(END, s));      // the arms the ropes hook on, wide enough to let the last in line stand between them
    for (const x of [1, -1]) {
      const w = (half(FIRST + GAP * 1.5) + .012) * x, mid = FIRST + GAP * 1.5;
      put(k.turn([[0, -.034], [.02, -.014], [.009, .008], [.008, .09], [.021, .108], [0, .13]], 5).translate(w, 0, 0), { ...GOLD, color: gold }, stand(mid, s));
      const rope = (a, b, ha, hb, xa, xb) => put(k.tube([0, .25, .5, .75, 1].map(u => { const p = at(lerp(a, b, u), lerp(ha, hb, u) - .052 * Math.sin(Math.PI * u), lerp(xa, xb, u) + x * .006 * Math.sin(Math.PI * u)); return [p[0], s * p[1], p[2]]; }), .0145, 5, 4), { ...VELVET, color: (X, Y, Z, nx, ny, nz) => mix('#8a0838', '#ff3a5c', clamp(.45 + Math.abs(nx) * .4 + nz * .4)) });
      rope(5.4, mid, .052, .1, .07 * x, w); rope(mid, END, .1, .096, w, .062 * x);
    }
  }

  // ---- the string
  put(k.tube([[0, -NOCK[1], NOCK[2]], [0, 0, NOCK[2]], [0, NOCK[1], NOCK[2]]], .0065, 2, 5), { ...VELVET, color: '#fff3cf' }, undefined, (l, w) => { const u = clamp(Math.abs(w.y) / NOCK[1]), b = bend(NOCK[1]); return [[0, Math.sign(w.y) * b[1] * u, lerp(PULL - NOCK[2], b[2], u)]]; });
  put(k.rod(.0105, .08, 6).translate(0, 0, NOCK[2]), { ...VELVET, color: '#ffb42a' }, undefined, () => [[0, 0, PULL - NOCK[2]]]);

  // ---- the customers. l: { s: which half, i: place in line, coat, hem, skin, hat(..), ... }
  const person = ({ s, i, coat: [dark, lit], trim, skin: [low, high], tall = 1, round = 1, hat, extra, eye = '#1a0c28', look = 0, nose = high, white = true }) => {
    const a = FIRST + GAP * i, S = BIG, m = stand(a, s).multiply(new T.Matrix4().makeScale(S, S, S)), foot = new T.Vector3(...at(a)); foot.y *= s;
    const near = stand(a - [2.6, 4.4, 6.4, 8.2][i], s).multiply(new T.Matrix4().makeScale(S, S, S)), side = (i + (s > 0 ? 0 : 1)) % 2 ? 1 : -1, b = bend(foot.y), v = new T.Vector3(), H = .168 + (tall - 1) * .13;
    const poses = part => (l, w) => { const d = q => q.sub(w).toArray(), none = [0, 0, 0];
      v.copy(l); if (i === 0) v.applyAxisAngle(new T.Vector3(1, 0, 0), 13 * D); const step = d(v.applyMatrix4(near));
      const roll = d(v.copy(l).applyAxisAngle(new T.Vector3(0, 0, 1), side * 9 * D).applyMatrix4(m)), hop = d(v.copy(l).setY(l.y + (part === 'hat' ? .05 : .03)).applyMatrix4(m));
      const turn = look && part ? d(v.copy(l).applyAxisAngle(new T.Vector3(0, 1, 0), look * D).applyMatrix4(m)) : none;
      return [b, i < 2 ? step : none, i === 2 ? step : none, i === 3 ? step : none, roll, side > 0 ? hop : none, side < 0 ? hop : none, turn]; };
    const add = (geo, o, part) => put(geo, o, m, poses(part));
    const body = (geo, color) => add(geo, { ...COAT, color }), head = (geo, color, o = SKIN) => add(geo, { ...o, color }, 'head'), cap = (geo, color) => add(geo, { ...COAT, color }, 'hat');
    add(k.box(.07, .03, .06, 0).translate(0, .012, .014), { ...SKIN, color: (X, Y) => Y > .015 ? '#6a3a2a' : '#2a1420' });
    body(k.turn([[.052 * round, .014], [.05 * round, .034], [.04 * round, .092 * tall], [.024, .122 * tall]], 7), (X, Y, Z, nx, ny, nz, F) => F < .034 ? trim : mix(dark, lit, wave(.02, .1, Y) * .75 + Z * 5));
    body(k.turn([[.026, .108], [.04, .118], [.02, .137]].map(([q, h]) => [q, h + (tall - 1) * .12]), 7), (X, Y, Z) => mix(trim, dark, Z < 0 ? .25 : 0));
    head(k.ball(.047, 7, 5).rotateY(90 * D).translate(0, H, 0), (X, Y, Z) => mix(mix(low, high, (Y - H) * 14 + .6), '#ff6a5a', Z > .012 && Y < H - .004 && Y > H - .03 && Math.abs(X) > .016 ? .4 : 0));
    for (const x of [1, -1]) { if (white) head(k.gem(1).scale(.0165, .021, .011).rotateY(x * 24 * D).translate(x * .021, H + .008, .0375), '#ffffff'); head(k.gem(1).scale(white ? .0085 : .014, white ? .012 : .019, .008).translate(x * .0215, H + .005, white ? .0465 : .04), eye); }
    head(k.gem(.0135).translate(0, H - .012, .048), nose);
    const arm = (x, to, w = .0125) => { body(k.tube([[x * .034, .1 * tall, .004], [x * .047, .078 * tall, .02], to], u => lerp(.018, w + .002, u), 2, 3), (X, Y, Z) => mix(dark, lit, .35 + Z * 6)); head(k.gem(.0155).translate(...to), high); };
    hat({ cap, head, H: H + .006, body }); extra?.({ body, head, arm, H, cap, add });
  };
  const PEACH = ['#e88a5a', '#ffd0a0'], BROWN = ['#7a3a1e', '#c47a48'], GREEN = ['#4a9a2a', '#b4e85a'], PALE = ['#e8b49a', '#ffe8d4'], DEEP = ['#5a2a1c', '#9a5a38'], BONE = ['#c8a87a', '#fff8e0'];
  const box = (w, h, d, p) => k.box(w, h, d, 0).translate(...p);
  const bobble = (a, b, c) => ({ cap, H }) => { cap(k.turn([[.052, .006], [.052, .03], [.038, .058], [0, .072]], 7).translate(0, H, 0), (x, y, z, nx, ny, nz, F) => F < H + .03 ? b : a); cap(k.ball(.023, 5, 3).translate(0, H + .08, 0), c); };
  const topper = (a, band, h = .085, r = .034) => ({ cap, H }) => cap(k.turn([[.028, .022], [.066, .026], [r, .034], [r + .001, .056], [r + .006, .03 + h], [0, .032 + h]], 7).translate(0, H, 0), (x, y, z, nx, ny, nz, F) => F > H + .036 && F < H + .056 ? band : mix(a, '#ffffff', y > H + .06 ? .2 : 0));
  const brim = (a, b) => ({ cap, H }) => cap(k.turn([[.03, .002], [.072, 0], [.043, .022], [.036, .05], [0, .062]], 7).rotateX(-12 * D).translate(0, H + .012, -.004), (x, y) => mix(b, a, (y - H) * 18));
  const bun = (a, b) => ({ cap, H }) => { cap(k.turn([[.051, -.012], [.051, .012], [.036, .04], [0, .053]], 7).rotateX(-24 * D).translate(0, H, -.003), (x, y) => mix(b, a, (y - H) * 16)); cap(k.ball(.026, 5, 3).translate(0, H + .058, -.018), a); };

  // the first in line has her hand on the bell, and has had for some time
  person({ s: 1, i: 0, coat: ['#b0106a', '#ff5ab4'], trim: '#ffe14a', skin: PEACH, hat: bun('#f4f0ff', '#9a8ac8'), extra: ({ arm }) => { arm(1, [.016, .142, .1]); arm(-1, [-.05, .062, .04]); } });
  person({ s: 1, i: 1, coat: ['#1238b0', '#3a9aff'], trim: '#ffffff', skin: BROWN, tall: 1.14, look: 62, hat: bobble('#ffc81e', '#ff8a1a', '#fff6d8'), extra: ({ body, arm }) => { arm(1, [.03, .07, .056]); arm(-1, [-.03, .07, .056]); body(box(.074, .05, .046, [0, .085, .062]), (x, y) => mix('#a85a24', '#f0b060', (y - .06) * 22)); } });
  person({ s: 1, i: 2, coat: ['#d04a06', '#ffa02a'], trim: '#6a1fb0', skin: GREEN, round: 1.1, hat: topper('#6a24c0', '#ffd23a'), extra: ({ head, arm, H }) => { for (const x of [1, -1]) head(k.gem(.03).scale(1, .5, .4).translate(x * .062, H, -.004), GREEN[1]); arm(1, [.056, .05, .02]); arm(-1, [-.056, .05, .02]); } });
  person({ s: 1, i: 3, coat: ['#0a7a5a', '#2ae0a0'], trim: '#ffe9b0', skin: PALE, hat: brim('#ff4a4a', '#b00a3a'), extra: ({ arm, body }) => { arm(1, [.03, .1, .06]); arm(-1, [-.03, .1, .06]); body(box(.1, .066, .006, [0, .118, .07]), (x, y) => Math.abs(x) < .02 ? '#d8c49a' : '#fff6dc'); } });

  person({ s: -1, i: 0, coat: ['#0a80a8', '#3ae8f0'], trim: '#fff0c0', skin: DEEP, tall: 1.1, hat: topper('#22306a', '#ff5a6a', .05, .04), extra: ({ arm }) => { arm(1, [.056, .05, .024]); arm(-1, [-.018, .11, .1]); } });
  person({ s: -1, i: 1, coat: ['#e09a00', '#ffe83a'], trim: '#ff7a1a', skin: PEACH, round: 1.1, hat: brim('#ffe83a', '#f09a00'), extra: ({ arm }) => { arm(1, [.054, .05, .024]); arm(-1, [-.054, .05, .024]); } });
  person({ s: -1, i: 2, coat: ['#b8102a', '#ff5a3a'], trim: '#ffffff', skin: BROWN, look: -62, hat: bobble('#3ad06a', '#0a8a4a', '#ffffff'), extra: ({ head, arm, H }) => { head(k.gem(.036).scale(1, 1, .6).translate(0, H - .032, .034), '#fffaf0', COAT); arm(1, [.05, .06, .03]); arm(-1, [-.05, .06, .03]); } });
  // the last in line has been here longest
  person({ s: -1, i: 3, coat: ['#4a1a90', '#b07aff'], trim: '#ffb42a', skin: BONE, nose: '#3a1a40', white: false, eye: '#2a1038', hat: topper('#2a1a3a', '#e01c44', .095), extra: ({ arm }) => { arm(1, [.054, .05, .024]); arm(-1, [-.054, .05, .024]); } });

  // ---- the counter bell
  const still = () => Array(POSES).fill([0, 0, 0]);
  put(k.turn([[.074, .06], [.075, .071], [.069, .0735], [.067, .1], [.052, .135], [.013, .154], [.013, .17], [.025, .174], [.021, .19], [0, .197]], 11), { ...GOLD, part: 'motion', color: (x, y, z, nx, ny, nz, F) => F > .169 ? '#ff4a5e' : F < .0735 ? '#8a1038' : gold(x, y, z, nx, ny, nz) }, stand(0), still);
  return { pivot: [0, 0, 0], animate };
}

// Morph targets go on the first time a copy moves: the kit's meshes come bare, and every copy shares the geometry.
function tie(mesh, key) {
  const g = mesh.geometry;
  if (!g.morphAttributes.position) {
    const list = moves[key], P = list[0].map(() => new Float32Array(list.length * 3)); list.forEach((m, i) => m.forEach((v, j) => P[j].set(v, i * 3)));
    g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius += .3;      // before the poses, or their sizes would all be added up
    g.morphAttributes.position = P.map(a => new three.BufferAttribute(a, 3)); g.morphTargetsRelative = true; moves[key] = null;
  }
  mesh.updateMorphTargets();
}
const keys = part => Object.keys(moves).filter(n => n.startsWith(part));

function animate({ t, walk, hit, cast, pivot }) {
  const s = pivot.userData, body = pivot.parent?.children[0]; if (!body) return;
  if (!s.tied) { s.tied = true; keys('body').forEach((n, i) => tie(body.children[i], n)); keys('motion').forEach((n, i) => tie(pivot.children[i], n)); s.crowd = pivot.children.slice(0, 2); s.bell = pivot.children[2]; s.step = [0, 0, 0]; s.rung = -99; s.last = t; }
  // slung on the Wrangler's back, it stays strung while he swings his crook, and sits lower so the tip clears his hat, a little off his coat
  const slung = pivot.parent.parent?.name === 'chest', low = slung ? -SLIDE : 0; if (slung) hit = 0;
  body.position.set(slung ? .025 : 0, low, 0); pivot.position.add(body.position);
  // hit climbs while the string comes back and falls once it is let go: which of the two it is needs the last value
  if (hit > (s.was || 0) + 1e-4 || !hit) s.loose = false; else if (hit < s.was - 1e-4) { if (!s.loose) s.rung = t; s.loose = true; }
  s.was = hit;
  const draw = s.loose ? (hit > .85 ? (hit - .85) / .15 : -.13 * Math.sin((.85 - hit) * 34) * hit) : hit * (2 - hit);
  for (const m of body.children) m.morphTargetInfluences[0] = draw;
  // the bell goes, the line closes up from the front, waits, and then thinks better of it. Now and then it does so for no reason
  const dt = clamp(t - s.last, 0, .1), idle = t % 9 - 6; s.last = t;
  const since = t - s.rung >= 0 && t - s.rung < 3 ? t - s.rung : cast > .3 ? .6 : idle, ring = since >= 0 && since < 1.2 && since !== idle ? Math.exp(-since * 3.5) : 0, jig = Math.max(cast, ring);
  let busy = 0; s.step.forEach((v, i) => { const want = since > i * .13 && since < 1.15 + i * .16 ? 1 : 0; s.step[i] = v + (want - v) * (1 - Math.exp(-dt * 11)); busy = Math.max(busy, Math.min(1, Math.abs(want - v) * 2)); });
  const look = wave(1.2, 1.5, t % 5.3) - wave(2.9, 3.2, t % 5.3), hop = (p, f) => Math.max(0, Math.sin(t * f + p));
  for (const m of s.crowd) { const I = m.morphTargetInfluences;
    I[0] = draw; I[1] = s.step[0]; I[2] = s.step[1]; I[3] = s.step[2];
    I[4] = (.22 + .5 * walk) * Math.sin(t * (walk > .1 ? 7 : 1.7)) + busy * .9 * Math.sin(t * 22) + .3 * jig * Math.sin(t * 26);
    I[5] = 1.1 * jig * hop(0, 19) + .25 * walk * hop(0, 7); I[6] = 1.1 * jig * hop(3.1, 19) + .25 * walk * hop(3.1, 7); I[7] = Math.max(look, s.loose ? 0 : hit); }
  const q = jig * .3 * Math.sin(t * 38), z = FRONT + .06; s.bell.rotation.set(q, 0, 0); s.bell.position.set(0, z * Math.sin(q), z - z * Math.cos(q) + jig * .006 * Math.abs(Math.sin(t * 38)));
}

export default {
  id: 'sg_long_queue', name: "The Longest Queue", base: 'bow', slot: 'ranged', cls: 'stocker',
  note: 'You are ninth. You were ninth yesterday.',
  hold: { turn: -44, tilt: 0, grip: 'bow' }, sky: 'mint',
  icon: K => {
    const { path, line, face, group, oval, ink } = K, C = [81, 83], R0 = 43;
    const on = (a, r) => { const q = a * D; return (C[0] + r * Math.sin(q)).toFixed(1) + ' ' + (C[1] - r * Math.cos(q)).toFixed(1); }, arc = (a, b, r) => 'M' + on(a, r) + ' A' + r + ' ' + r + ' 0 0 1 ' + on(b, r);
    const stand = (a, b, r = R0) => group('translate(' + on(a, r) + ') rotate(' + a + ')', b), A = -104, B = 14, tie = a => on(a, R0 - 6);
    // f: which way the bell is
    const who = (f, coat, lit, skin, hat, eye = oval(1.5, -23, 2.1, 2.7, ink, 0) + oval(6, -23, 1.7, 2.5, ink, 0)) => group('scale(' + f + ' 1)', path('M-9.500 2 L-6 -13 Q0 -19 6 -13 L9.500 2Z', coat, 2.8) + face('M1 0 L2 -14 Q5 -14 5.500 -11 L8 0Z', lit) + oval(0, -22.500, 8.6, 8.4, skin, 2.6) + eye + hat);
    const swag = (a, b) => { const d = 'M' + on(a, R0 + 10) + ' Q' + on((a + b) / 2, R0 - 3) + ' ' + on(b, R0 + 10); return line(d, ink, 8) + line(d, '#e01c44', 4.6) + line(d, '#ff8a98', 1.2); };
    const post = a => stand(a, line('M0 2V-11', ink, 6.4) + line('M0 2V-11', '#ffc23a', 3) + oval(0, -13.500, 4.2, 4.2, 'gold', 2.4));
    return group('translate(10 9.5) scale(.845)', line('M' + tie(A) + ' L' + tie(B), ink, 5.4) + line('M' + tie(A) + ' L' + tie(B), '#fff0c8', 2.6) +
      stand(-87, who(1, '#7a35d8', '#c79aff', '#fff4d6', path('M-13 -28 H13 V-31.500 H6.500 L7.500 -41 H-7.500 L-6.500 -31.500 H-13Z', '#2c2040', 2.4) + face('M-6.500 -31.500 H6.500 L6.900 -35.500 H-6.900Z', '#ff3355'), oval(.5, -22.500, 2.6, 3.4, ink, 0) + oval(6, -22.500, 2, 3.2, ink, 0))) +
      stand(-66, who(1, '#ff8a1a', '#ffc45a', '#a8e04e', path('M-12 -25.500 Q-8 -28 -7 -33 Q0 -39 7 -33 Q8 -28 13 -26 Q0 -30 -12 -25.500Z', '#ffe23a', 2.4))) +
      stand(-21.500, who(-1, '#f0309a', '#ff9ad4', '#ffd0a0', path('M-9 -23 Q-10 -33 0 -33 Q8 -33 8.800 -26 Q2 -30 -9 -23Z', '#f2ecff', 2.4) + oval(-4, -35, 4.6, 4.4, '#f2ecff', 2.4))) +
      stand(1, who(-1, '#1f6cf0', '#7cc0ff', '#c47a48', path('M-9.500 -24.500 Q-10 -36 0 -36 Q10 -36 9.500 -24.500Z', '#ffc81e', 2.4) + oval(0, -37.500, 4, 4, '#ffffff', 2.4))) +
      line(arc(A, B, R0), ink, 11.5) + line(arc(A, B, R0 - 1.5), '#b05a2a', 5) + line(arc(A, B, R0 + 2), '#ffd45a', 3) +
      swag(A + 2, -57) + swag(-33, B - 2) + post(A + 1) + post(B - 1) +
      stand(-45, path('M-13 3 H13 V-4 H-13Z', 'gold', 2.6) + path('M-11.500 -4 Q-11.500 -21 0 -21 Q11.500 -21 11.500 -4Z', '#ffc52e', 2.8) + face('M-8 -6 Q-8 -16 -1 -18 Q-4 -13 -4 -6Z', '#fff6c0') + face('M4 -6 H9.500 Q9.500 -13 6 -16.500Z', '#e08014') + oval(0, -23.500, 4, 3.4, '#ff3a50', 2.4)));
  },
  build,
};
