// The Board only sits when enough of it turns up, so the hauberk brings the whole boardroom. The wearer is the chair: oxblood leather,
// deep-buttoned, with the winged back standing behind the shoulders and the scrolled arms on the hero's own. On the breast hangs the
// table on its chain of office, twelve seats round the baize; one of them is ivory, and it is somebody else's turn in it every few
// seconds. At a blow the whole Board pushes back its seats. The members' name badges hang round the hem.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sum = (...l) => [0, 1, 2].map(i => l.reduce((s, [v, k]) => s + v[i] * k, 0));
const PI = Math.PI, TAU = PI * 2;

// ---- the body under it: by height, half width, front and back. a goes round it: 0 at the front, + to the left, PI behind
const TRUNK = [[-.26, .296, .262, .204], [-.1, .29, .252, .194], [.05, .29, .25, .176], [.13, .286, .262, .174], [.22, .276, .246, .168], [.31, .21, .178, .145]];
const HIPS = [[-.24, .318, .28, .256], [-.1, .302, .258, .234], [.08, .298, .246, .222]];      // as wide as the widest who wears it: not fitted
const WAIST = [[-.135, .212, .208, .214], [.07, .212, .216, .198]];
const ARM = [[-.24, .125, .125, .125], [-.1, .12, .12, .12], [.1, .108, .108, .108]];
const skin = (rows, e = .86) => (a, y) => {
  let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const t = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), [, w, f, b] = rows[i].map((v, j) => v + (rows[i + 1][j] - v) * t);
  const s = Math.sin(a), c = Math.cos(a), q = x => Math.sign(x) * Math.abs(x) ** e; return [q(s) * w, y, q(c) * (c > 0 ? f : b)];
};
const MEMBERS = ['#2f8cf0', '#ffb52e', '#38c46a', '#a259e8', '#ff7a2e', '#26bcc4'];      // the colour of each badge
const HIDE = 'rubber';      // the smoothest of the surfaces: polished leather, enamel and card
const SEAT = [0, .045, .27];      // the middle of the table

function joiner(k) {
  const { mix, THREE: T } = k;
  // triangles of [point, colour, normal?]
  const add = (tri, o) => { const p = [], n = [], c = [], own = tri[0][2]; for (const q of tri) { p.push(...q[0]); c.push(q[1]); if (own) n.push(...q[2]); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (own) g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); else g.computeVertexNormals(); let i = 0; k.add(g, { ...o, color: () => c[i++] }); };
  const slim = g => { g = g.toNonIndexed(); const p = g.attributes.position.array, n = g.attributes.normal.array, P = [], N = []; for (let i = 0; i < p.length; i += 9) { const q = [0, 3, 6].map(j => [p[i + j], p[i + j + 1], p[i + j + 2]]); if (Math.hypot(...cross(sub(q[1], q[0]), sub(q[2], q[0]))) > 1e-8) { P.push(...p.slice(i, i + 9)); N.push(...n.slice(i, i + 9)); } } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return o; };
  const hide = (l, y = 0) => mix(mix('#38051f', '#b8153c', l), '#ff7466', wave(.7, 1.15, l) * .62 + y);
  // deep-buttoned leather over S(u, v): nu by nv diamonds, a gold button wherever four of them meet
  const tuft = (S, nu, nv, { puff = .02, side = 1, keep = () => 1, round = 0, stud = .013, nail = () => 1, lit = () => 0 } = {}) => {
    const e = 1e-3, cl = x => Math.min(1, Math.max(0, x)), P = (i, j) => S(round ? i / 2 / nu : cl(i / 2 / nu), cl(j / 2 / nv)), skinN = (i, j) => { const u = round ? i / 2 / nu : Math.min(1 - e, Math.max(e, i / 2 / nu)), v = Math.min(1 - e, Math.max(e, j / 2 / nv)); return unit(cross(sub(S(u + e, v), S(u - e, v)), sub(S(u, v + e), S(u, v - e)))).map(q => q * side); };
    const tri = [], nails = [];
    for (let j = 0; j <= 2 * nv; j++) for (let i = 0; i <= 2 * nu - (round ? 1 : 0); i++) {
      if (!keep(P(i, j), i / 2 / nu, j / 2 / nv)) continue; const n = skinN(i, j), here = P(i, j);
      if ((i + j) % 2) { if (stud && nail(here) && j && j < 2 * nv && (round || i && i < 2 * nu)) { const r = unit(cross([0, 1, 0], n)), up = cross(n, r), q = [[0, -1.15], [1, .6], [-1, .6]].map(([x, y]) => sum([here, 1], [r, x * stud * 1.15], [up, y * stud * 1.15], [n, .001])), top = [sum([here, 1], [n, stud]), '#fff3b8']; for (let m = 0; m < 3; m++) nails.push([q[m], m === 1 ? '#ffc648' : '#b8601a'], [q[(m + 1) % 3], m < 2 ? '#ffc648' : '#b8601a'], top); } continue; }
      const edge = !j || j === 2 * nv || !round && (!i || i === 2 * nu), mid = sum([here, 1], [n, edge ? puff * .5 : puff]), y = lit(here);
      const C = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, z]) => P(i + x, j + z));
      for (let m = 0; m < 4; m++) { const a = C[m], b = C[(m + 1) % 4], f = cross(sub(a, mid), sub(b, mid)); if (Math.hypot(...f) < 1e-6) continue; const lean = q => unit(sum([n, 1], [unit(sub(q, here)), Math.hypot(...sub(q, here)) < 1e-5 ? 0 : 1.05])), A = [a, hide(.12, y), lean(a)], B = [b, hide(.12, y), lean(b)], M = [mid, hide(.95, y), n]; tri.push(M, ...(dot(f, n) > 0 ? [A, B] : [B, A])); }
    }
    add(tri, { surface: HIDE }); if (nails.length) add(nails, { surface: 'gold' });
  };
  const gilt = (x, y, z, nx, ny, nz) => mix('#a8501a', '#ffe88e', .42 + .42 * ny + .25 * Math.abs(nz));
  return { add, slim, hide, tuft, gilt, mix };
}

function chair(k) {
  const { add, slim, hide, tuft, gilt, mix } = joiner(k), on = skin(TRUNK, .78);
  // ---- the seat's own leather, round the body
  tuft((u, v) => on((u - .5) * TAU, -.25 + v * .555), 11, 4, { round: 1, nail: ([x, y, z]) => !(z < -.1 && y > .05) && !(z > 0 && Math.hypot(x, y - SEAT[1]) < .18) && !(y > .02 && Math.abs(x) > .25), keep: ([x, y, z]) => !(z < -.1 && y > .1 && Math.abs(x) < .16) && !(y > .13 && Math.abs(z) < .08 && Math.abs(x) > .2) && (z < 0 || Math.hypot(x, y - SEAT[1]) > .13), lit: ([, y]) => .1 * wave(.1, .3, y) - .06 * wave(0, -.25, y) });
  // its hem and the roll at the neck
  { const N = 16, t = [], q = (i, y, o, c) => { const g = i / N * TAU, p = on(g, y); return [[p[0] * o, p[1], p[2] * o], c, unit([Math.sin(g), (y + .262) * 26, Math.cos(g)])]; }; for (let i = 0; i < N; i++) for (const [a, b] of [[[-.278, 1.02, '#b8601a'], [-.262, 1.075, '#ffe08a']], [[-.262, 1.075, '#ffe08a'], [-.236, 1.03, '#c8741e']]]) t.push(q(i, ...a), q(i + 1, ...a), q(i, ...b), q(i, ...b), q(i + 1, ...a), q(i + 1, ...b)); add(t, { surface: 'gold' }); }
  { const l = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, c = Math.cos(a); return [Math.sin(a) * .2, .3 - .035 * wave(.3, 1, c), c > 0 ? c * .175 : c * .15]; }); l.push(l[0]); k.add(k.tube(l, .026, 11, 3), { surface: HIDE, color: (x, y, z, nx, ny) => hide(.5 + ny * .55) }); }

  // ---- the back: wings out past the shoulders, low in the middle where hats dip
  const W = y => .245 + .035 * wave(.04, .22, y) + .075 * wave(.2, .36, y), top = x => .402 + .066 * wave(.17, .33, Math.abs(x)), low = x => .03 + .05 * wave(0, .25, Math.abs(x));
  const back = d => (u, v) => { const s = u * 2 - 1, x0 = s * .355, y = low(x0) + v * (top(x0) - low(x0)), x = s * W(y), q = Math.abs(x); return [x, y, -.193 + .036 * wave(.16, .33, q) + .075 * wave(.34, .5, y) * wave(.22, .35, q) - d]; };
  tuft(back(.013), 5, 3, { side: -1, puff: .017, lit: ([, y]) => .1 * wave(.2, .45, y) });
  tuft(back(0), 5, 3, { puff: .018, keep: ([, y]) => y > .26, stud: 0, lit: () => .04 });
  const M = back(.006), rail = [...[0, .3, .62, .9].map(v => M(0, v)), M(0, 1), ...[.14, .3, .5, .7, .86].map(u => M(u, 1)), M(1, 1), ...[.9, .62, .3, 0].map(v => M(1, v)), ...[.75, .5, .25].map(u => M(u, 0))]; rail.push(rail[0]);
  k.add(k.tube(rail, .02, 19, 4), { surface: 'gold', color: gilt });
  for (const u of [0, 1]) { const [x, y, z] = M(u, 1); k.add(slim(k.turn([[.024, 0], [.015, .02], [.034, .044], [.024, .068], [0, .08]], 6)), { surface: 'gold', at: [x, y + .008, z], color: (a, b, c, nx, ny) => mix('#a8501a', '#fff0a4', .5 + .5 * ny + (b - y - .04) * 3) }); }

  // ---- the medal it all hangs from: a green carpet with a gold edge, the table on it, laid with twelve agendas and a bell
  const R = (profile, segs, surface, color) => k.add(slim(k.turn(profile, segs).rotateX(PI / 2)), { surface, at: SEAT, color: (x, y, z) => color(Math.hypot(x, y - SEAT[1]), z - SEAT[2], y - SEAT[1]) });
  R([[.13, -.085], [.186, -.004], [.172, .008]], 16, 'gold', (r, z, y) => mix(z < -.03 ? '#6a2c14' : '#c56f1e', '#fff0a4', z < -.03 ? 0 : .55 + y * 2.6));
  R([[.174, .004], [.1, .004]], 16, HIDE, (r, z, y) => mix('#0b5a34', '#2fae5a', .5 + y * 2.4));
  R([[.102, .004], [.102, .034], [.084, .038]], 14, HIDE, (r, z, y) => z < .01 ? '#3a0a10' : mix('#a83218', '#ff9c56', (r > .09 ? .15 : .7) + y * 3));
  R([[.086, .035], [0, .035]], 14, HIDE, (r, z, y) => r > .05 ? mix('#128040', '#35b862', .5 + y * 5) : '#86e87a');
  const paper = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, q = (x, r) => [[SEAT[0] + Math.sin(a) * r + Math.cos(a) * x, SEAT[1] + Math.cos(a) * r - Math.sin(a) * x, SEAT[2] + .0365], '#fff6df']; paper.push(q(-.0095, .05), q(.0095, .05), q(-.0115, .075), q(-.0115, .075), q(.0095, .05), q(.0115, .075)); } add(paper, { surface: HIDE });
  R([[.032, .034], [.02, .062], [0, .078]], 7, 'gold', (r, z, y) => mix('#c56f1e', '#fff3b0', (z - .034) * 22 + y * 5));

  // ---- the chain of office, over the collar bones
  for (const s of [1, -1]) {
    const path = new k.THREE.CatmullRomCurve3([[s * .1, .185, .275], [s * .15, .235, .262], [s * .19, .285, .19], [s * .215, .325, .07], [s * .215, .325, -.06], [s * .2, .3, -.17]].map(p => new k.THREE.Vector3(...p)));
    for (let i = 0; i < 6; i++) {      // a square link of enamel, a round one of gold, and so on
      const ring = i % 2, u = .035 + i * .122, p = path.getPointAt(u).toArray(), d = path.getTangentAt(u).toArray(), n = unit(sub([p[0], p[1] + .12, p[2] * 1.25], [s * .08, .16, 0])), r = unit(cross(n, d)), l = ring ? .026 : .035, w = ring ? .024 : .032, h = .02, t = [];
      const O = ring ? [[-l, 0], [-l * .4, -w], [l * .4, -w], [l, 0], [l * .4, w], [-l * .4, w]] : [[-l, -w], [l, -w], [l, w], [-l, w]], at = ([a, b], f, c) => sum([p, 1], [d, a * f], [r, b * f], [n, c]), deep = ['#1c9aa8', 0, '#fff3d6', 0, '#2aa858', 0][i];
      O.forEach((a, m) => { const b = O[(m + 1) % O.length]; if (ring) return t.push([at(a, 1, -.006), '#8e4412'], [at(b, 1, -.006), '#8e4412'], [at(a, .78, h), '#ffe07a'], [at(a, .78, h), '#ffe07a'], [at(b, 1, -.006), '#8e4412'], [at(b, .78, h), '#ffe07a'], [at(a, .78, h), '#fff0a4'], [at(b, .78, h), '#fff0a4'], [at([0, 0], 0, h - .006), '#a02038']); t.push([at(a, 1, -.006), '#8e4412'], [at(b, 1, -.006), '#8e4412'], [at(a, .94, h), '#ffe07a'], [at(a, .94, h), '#ffe07a'], [at(b, 1, -.006), '#8e4412'], [at(b, .94, h), '#ffe07a'], [at(a, .94, h), '#fff0a4'], [at(b, .94, h), '#fff0a4'], [at(a, .6, h - .004), '#e08a24'], [at(a, .6, h - .004), '#e08a24'], [at(b, .94, h), '#fff0a4'], [at(b, .6, h - .004), '#e08a24']); });
      const I = O.map(q => [at(q, .6, h - .004), deep]); if (!ring) for (let m = 1; m < 3; m++) t.push(I[0], I[m], I[m + 1]);
      add(t, { surface: 'gold' }); }
  }
}

// twelve seats, seen from above; the ivory one is the Chair's
function board(k) {
  const { add, hide, mix } = joiner(k), t = [];
  const O = [[.025, .106], [.036, .148], [.022, .17], [-.022, .17], [-.036, .148], [-.025, .106]], I = [[.014, .106], [.021, .143], [.012, .154], [-.012, .154], [-.021, .143], [-.014, .106]];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, first = !i, at = ([x, r], z) => [SEAT[0] + Math.sin(a) * r + Math.cos(a) * x, SEAT[1] + Math.cos(a) * r - Math.sin(a) * x, SEAT[2] + z], up = q => .022 + .024 * wave(.11, .155, q[1]), rim = '#ffd45e', seat = first ? ['#fffdf0', '#ffe9b8'] : ['#ff5f70', '#cc1c48'];
    for (let m = 0; m < 5; m++) { const p = O[m], q = O[m + 1], A = at(p, up(p)), B = at(q, up(q)), C = at(I[m], up(p)), E = at(I[m + 1], up(q)); t.push([A, rim], [B, rim], [C, '#c8741e'], [C, '#c8741e'], [B, rim], [E, '#c8741e']); if (m && m < 4) t.push([at(p, 0), '#7a3410'], [at(q, 0), '#7a3410'], [A, '#e89a2c'], [A, '#e89a2c'], [at(q, 0), '#7a3410'], [B, '#e89a2c']); }
    const S = I.map((q, m) => [at(q, .016 + (m > 1 && m < 4 ? .016 : 0)), seat[m > 0 && m < 5 ? 1 : 0]]); for (let m = 1; m < 5; m++) t.push(S[0], S[m], S[m + 1]);
  }
  add(t, { surface: HIDE, part: 'motion' });
}

// plain leather at the waist, which shows when he leans back
function sash(k) { const { add, hide } = joiner(k), on = skin(WAIST, .8), N = 12, t = [], q = (i, y) => [on(i / N * TAU, y), hide(.1 + .3 * wave(-.13, .05, y))]; for (let i = 0; i < N; i++) t.push(q(i, -.135), q(i + 1, -.135), q(i, .07), q(i, .07), q(i + 1, -.135), q(i + 1, .07)); add(t, { surface: HIDE }); }

// the members' badges: a gold frame, a stripe in the member's colour, a name nobody can read
function badges(k) {
  const { add, mix } = joiner(k), on = skin(HIPS, 1), t = [], N = 12;
  for (let i = 0; i < N; i++) { const q = (j, y) => [on((j + .5) / N * TAU, y), y < 0 ? '#2a0518' : '#6a0c28']; t.push(q(i, -.15), q(i + 1, -.15), q(i, .08), q(i, .08), q(i + 1, -.15), q(i + 1, .08)); }
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, e = .03, y0 = .035, p = on(a, y0), r = unit(sub(on(a + e, y0), on(a - e, y0))), n = unit(cross(r, [0, 1, 0])).map(v => -v), out = dot(n, [p[0], 0, p[2]]) < 0 ? -1 : 1, up = [0, 1, 0], w = .069, h = .195;
    const tip = .07 * Math.sin(i * 2.7), at = (x, y, z) => sum([p, 1], [r, x + y * h * tip], [up, -y * h + x * tip], [n, out * (.02 + z + .038 * y)]), Q = (x0, x1, a0, a1, z, c, c2 = c) => t.push([at(x0, a1, z), c2], [at(x1, a1, z), c2], [at(x0, a0, z), c], [at(x0, a0, z), c], [at(x1, a1, z), c2], [at(x1, a0, z), c]);
    const F = [[-w, 0], [-w, 1], [w, 1], [w, 0]], I = [[-w + .012, .075], [-w + .012, .925], [w - .012, .925], [w - .012, .075]];
    F.forEach((f, m) => { const g = F[(m + 1) % 4], A = I[m], B = I[(m + 1) % 4], c = m === 1 ? '#ffe08a' : m === 3 ? '#fff0a4' : '#f0a02e'; t.push([at(...f, .012), c], [at(...g, .012), c], [at(...A, .012), c], [at(...A, .012), c], [at(...g, .012), c], [at(...B, .012), c]); if (m < 3) t.push([at(...f, -.012), '#7a3410'], [at(...g, -.012), '#7a3410'], [at(...f, .012), '#c8741e'], [at(...f, .012), '#c8741e'], [at(...g, -.012), '#7a3410'], [at(...g, .012), '#c8741e']); });
    const c = MEMBERS[i % 6]; Q(-w + .012, w - .012, .075, .4, .01, mix(c, '#ffffff', .25), c); Q(-w + .012, w - .012, .4, .925, .01, '#fffaf0', '#f0dcc0'); Q(-w + .024, w - .03 - .014 * (i % 3), .52, .61, .014, '#3a1c3a'); Q(-w + .024, .012 * (i % 3) - .004, .7, .77, .014, '#a07890');
  }
  add(t, { surface: HIDE });
}

// the chair's arm on the hero's: a buttoned sleeve, studs at its hem, a scroll in front
function arm(k) {
  const { add, slim, hide, tuft, mix } = joiner(k), on = skin(ARM, 1);
  tuft((u, v) => on((u - .5) * TAU, -.17 + v * .22), 6, 1, { round: 1, stud: 0, puff: .022 });
  const N = 10, t = [], q = (i, [y, r, c]) => { const a = i / N * TAU; return [[Math.sin(a) * r, y, Math.cos(a) * r], c]; }, H = [[-.2, .122, '#a8501a'], [-.186, .142, '#ffe08a'], [-.16, .128, '#c8741e']]; for (let j = 0; j < 2; j++) for (let i = 0; i < N; i++) t.push(q(i, H[j]), q(i + 1, H[j]), q(i, H[j + 1]), q(i, H[j + 1]), q(i + 1, H[j]), q(i + 1, H[j + 1]));
  add(t, { surface: HIDE });
  const C = [.012, -.07, .13];
  k.add(slim(k.turn([[.074, -.06], [.076, .012], [0, .024]], 8).rotateX(PI / 2)), { surface: HIDE, at: C, color: (x, y, z) => hide(z < C[2] ? .2 : .55 + (y - C[1]) * 4) });
  k.add(k.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU * 1.4 - .6, r = .07 - .058 * (i / 8); return [C[0] + Math.sin(a) * r, C[1] + Math.cos(a) * r, C[2] + .022]; }), .0115, 10, 3), { surface: HIDE, color: (x, y, z, nx, ny) => mix('#c8741e', '#fff0a4', .5 + ny * .5) });
}

export default {
  id: 'sg_quorum_hauberk', name: "Hauberk of the Quorum", base: 'mail_chest', slot: 'chest', cls: 'wrangler',
  note: 'Twelve seats at the table. You are the chair.',
  sky: 'mint',
  icon(K) {
    const { path, face, line, oval, repeat, group, mirror, star, ink } = K, RED = '#b0163e', LIT = '#f04a5e', TUFT = '#4a0622';
    const BACK = 'M15 13Q19 9 25 12Q36 21 50 21Q64 21 75 12Q81 9 85 13L79 46H21Z', BODY = 'M27 34Q38 40 50 40Q62 40 73 34L83 42 77 78H23L17 42Z';
    const pad = (x, y, w = 5.6, h = 5.6) => face('M' + x + ' ' + (y - h) + 'L' + (x + w) + ' ' + y + ' ' + x + ' ' + (y + h) + ' ' + (x - w) + ' ' + y + 'Z', TUFT) + face('M' + x + ' ' + (y - h * .82) + 'L' + (x + w * .82) + ' ' + y + ' ' + x + ' ' + (y + h * .82) + ' ' + (x - w * .82) + ' ' + y + 'Z', RED) + face('M' + x + ' ' + (y - h * .7) + 'L' + (x + w * .62) + ' ' + (y - h * .1) + 'Q' + x + ' ' + (y - h * .25) + ' ' + (x - w * .62) + ' ' + (y - h * .1) + 'Z', LIT);
    const pads = l => l.map(q => pad(...q)).join(''), nail = l => l.map(([x, y]) => oval(x, y, 1.5, 1.5, '#ffd86a', 0)).join('');
    const card = (x, y, a, c) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-7.6 -9H7.6V10H-7.6Z', '#fff6e2', 2.6) + face('M-6.3 -7.7H6.3V-.8H-6.3Z', c) + line('M-3.6 4.2H3.6', '#3a1c3a', 2.3));
    return group('translate(6.5 7.5) scale(.87)',
      // the back, its rail and knobs
      path(BACK, TUFT, 7.4) + pads([[28, 20.5], [28, 32.5], [39.5, 26.5], [50, 32], [60.5, 26.5], [72, 20.5], [72, 32.5]].map(q => [...q, 5.8, 6.4])) + line(BACK, 'gold', 4.2) + mirror(oval(17, 7.5, 5, 5, 'gold', 2.4)) +
      // the body, buttoned
      path(BODY, TUFT, 3) + pads([[28.5, 47], [71.5, 47], [28.5, 59], [71.5, 59], [28.5, 71], [71.5, 71], [40, 72], [60, 72], [50, 78]].map(q => [...q, 5.9, 6.2])) + nail([[34.3, 65], [65.7, 65], [34.3, 77], [65.7, 77]]) + path('M22 76H78V81H22Z', 'gold', 2.2) +
      // the arms, scrolled
      mirror(path('M12 33Q2 34 2 47.5Q2 61 14 61.5Q26 61 26.5 48Q26 34 12 33Z', RED, 3.2) + face('M5 45Q6.5 37 14.5 37Q22.5 37.5 23.5 45Q14.5 38.5 5 45Z', LIT) + line('M7.5 54Q19 60 22 49.5Q22 41 14.5 41Q7.6 42.4 9 48.4Q11.6 53 15.8 48.8', '#ffcf56', 3.6)) +
      // the members
      card(20, 87.5, 8, '#a259e8') + card(80, 87.5, -8, '#ff7a2e') + card(35, 89, -3, '#ffb52e') + card(65, 89, 4, '#38c46a') + card(50, 89.5, 0, '#2f8cf0') +
      // the chain and the table with its twelve seats
      mirror(line('M26.5 31 38 42', ink, 9.6) + line('M26.5 31 38 42', '#f0a02e', 5.8) + group('translate(31.5 36) rotate(45)', path('M-4.8 -4.8H4.8V4.8H-4.8Z', '#22b0b8', 2.2, '#ffe79a'))) +
      oval(50, 55, 22, 22, 'gold', 3) + oval(50, 55, 19.4, 19.4, '#0b5c34', 0) +
      repeat(12, i => group('rotate(' + (i * 30 - 30) + ' 50 55)', path('M47.4 42.5 46.4 37.6Q50 34.6 53.6 37.6L52.6 42.5Z', i ? '#f0304e' : '#fffdf0', 1.5, '#ffd45e'))) +
      oval(50, 55, 13, 13, '#c2441e', 2) + oval(50, 55, 10, 10, '#35b862', 0) + repeat(12, i => group('rotate(' + i * 30 + ' 50 55)', face('M48.6 46.2H51.4L51 49.8H49Z', '#fff6df'))) + oval(50, 55, 3.6, 3.6, 'gold', 1.4)) + star(92, 24, .6) + star(8, 72, .6);
  },
  wear: [
    { on: 'chest', build(k) { chair(k); board(k); return { pivot: SEAT, animate({ t, power, pivot }) {
      const n = Math.floor(t / 2.6), step = n + wave(0, .35, t / 2.6 - n); pivot.rotation.set(0, 0, -(step % 12) * PI / 6); const s = 1 + .17 * power; pivot.scale.set(s, s, 1 + .4 * power);
    } }; } },
    { on: 'spine', build(k) { sash(k); return {}; } },
    { on: 'hips', fit: false, build(k) { badges(k); return {}; } },
    { on: 'upperarm_L', build(k) { arm(k); return {}; } },
  ],
};
