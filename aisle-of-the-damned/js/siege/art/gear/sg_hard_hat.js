// Calcium drank his milk; this is how he did it with both hands full. A builder's hat in site orange, braced over the crown with a
// spine and ribs, a milk tooth for a lamp, a pint each side and a straw from each to the corner of the mouth. The milk is the moving
// part: it goes down a gulp at a time and comes back up (a skin of milk just outside the glass, pulled down to its foot).
// The seat: hair ends about .40 up and .25 out, a mosskin's cap is .32 in front and beside and .36 behind at y .32, so the
// shell is that wide, deeper at the back, and a quilted band closes the gap to a smaller head.
const D = Math.PI / 180, ROOT = .325, RISE = .235, WIDE = .322;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const deep = c => c > 0 ? 1 : 1.16;      // the back of the hat is longer than the front
const at = (a, r, y) => { const c = Math.cos(a); return [Math.sin(a) * r, y, c * r * deep(c)]; };      // a: 0 in front, 90 degrees at the hero's left
const girth = p => WIDE * Math.max(0, Math.cos(p)) ** .62, high = p => ROOT + RISE * Math.sin(p);      // p: 0 at the brim, 90 degrees on the crown
const shell = (a, p, off = 0) => at(a, girth(p) + off * Math.cos(p), high(p) + off * Math.sin(p));
const brim = (a, v) => { const c = Math.cos(a), r1 = .43 - .012 * Math.max(0, c) ** 2; return at(a, WIDE + (r1 - WIDE) * v, ROOT - (.066 + .016 * c * c) * v ** .8); };
const PINT = [.402, .272, -.005], FULL = .168;      // where the left bottle stands, and how high its milk

function build(k) {
  const T = k.THREE, { mix } = k, ENAMEL = { surface: 'bone', glow: .2 }, GOLD = { surface: 'gold', glow: .2 }, SHELL = { surface: 'paint_worn', glow: .15 };
  const gilt = (x, y, z, nx, ny) => mix('#b8601a', '#fff0a4', .48 + ny * .45), IVORY = (x, y, z, nx, ny) => mix('#b98a62', '#fffbe9', .52 + ny * .5);
  // a sheet of nu by nv squares through f(u, v), bottom row first, seen from outside (side 1) or inside (-1)
  const sheet = (nu, nv, f, color, { side = 1, ...o } = {}) => {
    const p = [], uv = [], ix = [], w = nu + 1; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv, i, j)); uv.push([i / nu, j / nv]); }
    const tri = (a, b, c) => side > 0 ? ix.push(a, b, c) : ix.push(a, c, b), same = (a, b) => Math.hypot(...[0, 1, 2].map(q => p[a * 3 + q] - p[b * 3 + q])) < 1e-4;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + w; tri(a, a + 1, b); if (!same(b, b + 1)) tri(a + 1, b + 1, b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu; if (same(a, b)) { const m = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); } }
    k.add(g, { ...o, color: (x, y, z, nx, ny) => color(...uv[ix[n++]], x, y, z, ny) });
  };
  const both = (geo, { at: q = [0, 0, 0], rot = [0, 0, 0], ...o }) => { geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...q), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(v => v * D))), new T.Vector3(1, 1, 1))); for (const s of [1, -1]) k.add(geo, { ...o, scale: [s, 1, 1] }); };
  const turnA = u => u * 2 * Math.PI, hoop = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(turnA(i / n + .25)));

  // ---- the shell, and the brim it stands on
  const ORANGE = (x, y, z, ny) => mix(mix('#a81c08', '#ff6a10', wave(-.35, .55, ny)), '#ffb23c', .75 * wave(.72, 1, ny));
  sheet(18, 4, (u, v, i, j) => shell(turnA(u), [0, 24, 47, 69, 90][j] * D), (u, v, x, y, z, ny) => ORANGE(x, y, z, ny), SHELL);
  sheet(20, 2, (u, v) => brim(turnA(u), 1 - v), (u, v, x, y, z, ny) => mix('#ff8a22', '#b32408', wave(.25, 1, v)), SHELL);
  sheet(20, 1, (u, v) => { const q = brim(turnA(u), 1 - v); q[1] -= .012 + .01 * v; return q; }, (u, v) => mix('#a3280e', '#4a1020', v), { side: -1, ...SHELL });
  k.add(k.tube(hoop(20, a => { const q = brim(a, 1); q[1] -= .005; return q; }), .018, 20, 3), { ...SHELL, color: (x, y, z, nx, ny) => mix('#c23408', '#ffc25a', .5 + ny * .5) });
  k.add(k.tube(hoop(16, a => at(a, WIDE + .004, ROOT + .008)), .018, 16, 3), { ...GOLD, color: gilt });
  // the quilted band round the head
  sheet(20, 1, (u, v, i, j) => at(turnA(u), [.225, .288][j] + (i % 2 ? .006 : -.004), [.2, .318][j]), (u, v) => mix('#2f7df0', '#102a78', v), ENAMEL);
  sheet(12, 1, (u, v) => at(turnA(u), .222 + .05 * v, .2 + .1 * v), () => '#0b1638', { side: -1, ...ENAMEL });

  // ---- spine over the crown, ribs down to the band
  const crest = (q, off) => q < 90 ? shell(0, q * D, off) : shell(Math.PI, (180 - q) * D, off);
  [52, 78, 104, 130, 156].forEach((q, i) => {
    const s = [.9, 1.12, 1.18, 1.05, .85][i], o = { ...ENAMEL, at: crest(q, .01), rot: [q - 90, 0, 0], color: IVORY };
    k.add(k.ball(.056 * s, 7, 4), { ...o, scale: [1.3, .72, .8] });
    const knob = [new T.CylinderGeometry(.026, .032, .1, 5, 1, true).translate(0, .045, -.012)]; for (const d of [1, -1]) knob.push(k.ball(.036, 6, 4).translate(d * .027, .1, -.02));      // the end of any good bone
    for (const g of knob) k.add(g, { ...o, scale: s });
  });
  for (const [q, z1] of [[64, .2], [91, .03], [121, -.15]]) {
    const z0 = crest(q, 0)[2], p0 = (q < 90 ? q : 180 - q) * D, pts = [];
    for (let i = 0; i <= 5; i++) { const p = p0 + (5 * D - p0) * (i / 5) ** .85, z = z0 + (z1 - z0) * i / 5; pts.push(shell(i ? Math.acos(Math.max(-1, Math.min(1, z / deep(z) / girth(p)))) : z0 > 0 ? 0 : Math.PI, p, .004)); }
    both(k.tube(pts, u => .032 - .01 * u, 6, 3), { ...ENAMEL, color: IVORY });
  }

  // ---- the lamp: a milk tooth
  { const o = { at: [0, .408, .312], rot: [-15, 0, 0] };
    k.add(k.turn([[.092, -.03], [.098, .014], [.076, .03], [.066, .01]], 11).rotateX(Math.PI / 2), { ...GOLD, ...o, color: gilt });
    k.add(k.turn([[.072, .01], [0, .02]], 9).rotateX(Math.PI / 2), { ...ENAMEL, ...o, color: (x, y) => mix('#0f3fc0', '#48a8ff', wave(.33, .46, y)) });
    k.add(k.plate([[-.03, -.056], [-.012, -.05], [0, -.014], [.012, -.05], [.03, -.056], [.046, -.006], [.05, .03], [.032, .052], [0, .04], [-.032, .052], [-.05, .03], [-.046, -.006]], .05, .013).translate(0, 0, .03), { ...ENAMEL, ...o, color: (x, y) => mix('#ffd98a', '#fffdf0', wave(.35, .43, y)) }); }

  // ---- a pint each side: gold shoe and clasp, glass, blue foil
  both(k.turn([[.04, -.022], [.09, -.01], [.102, .014], [.088, .04]], 9), { ...GOLD, at: PINT, color: gilt });
  both(k.turn([[.084, .01], [.084, .17], [.076, .2], [.046, .238], [.043, .275]], 9), { ...ENAMEL, at: PINT, color: (x, y, z, nx, ny) => mix(mix('#1f78d6', '#8fdcff', wave(-.6, .9, nx * Math.sign(x) * .5 + nz(z) * .4 + ny)), '#ffffff', .5 * wave(.44, .5, y)) });
  both(k.turn([[.043, .26], [.064, .266], [.058, .3], [0, .312]], 9), { ...ENAMEL, at: PINT, color: (x, y, z, nx, ny) => mix('#0f37a8', '#5cb4ff', .35 + ny * .6) });
  both(k.ring(.09, .014, 9, 3), { ...GOLD, at: [PINT[0], PINT[1] + .142, PINT[2]], rot: [90, 0, 0], color: gilt });
  both(k.turn([[.0885, .012], [.0885, FULL], [.07, FULL]], 9), { ...ENAMEL, part: 'motion', at: PINT, color: (x, y, z, nx, ny) => mix('#b9c8ee', '#ffffff', wave(PINT[1] - .02, PINT[1] + .09, y)) });

  // ---- the straws, with a loop in each for speed
  const L = [.42, .485, .24], loop = (g, dx = 0) => [L[0] + dx, L[1] + Math.cos(g * D) * .066, L[2] + Math.sin(g * D) * .066];
  const straw = [[PINT[0], .56, PINT[2]], [PINT[0], .63, .005], [.404, .655, .06], [.406, .62, .13], loop(-30, -.02), loop(45, -.02), loop(120, -.01), loop(195), loop(270, .012), loop(345, .022), [.432, .505, .325], [.42, .39, .35], [.405, .22, .33], [.335, .07, .31], [.215, -.005, .3], [.11, .012, .28], [.045, .045, .232]];
  let n; const seg = 34, round = 3, order = k.tube(straw, .0175, seg, round);
  for (const s of [1, -1]) { n = 0; k.add(order, { ...ENAMEL, scale: [s, 1, 1], color: () => { const face = Math.floor(n++ / 6), ring = Math.floor(face / round); return Math.floor(ring / 2) % 2 ? '#ffffff' : '#f0203c'; } }); }
}
const nz = z => z > 0 ? .6 : 0;

export default {
  id: 'sg_hard_hat', name: "Hard Hat, Extra Hard", base: 'plate_head', slot: 'head', cls: 'bouncer',
  note: 'Hard hats must be worn. Milk must be finished.',
  sky: 'ocean',
  icon(K) {
    const { path, face, line, oval, repeat, star, group, mirror } = K, bone = '#fff6dc', shade = '#d8a878';
    const straw = 'M20 20V13Q19 5 11 7Q2 10 1.5 26V54Q3 82 32 90.5Q40 92.6 43 87';
    const pint = path('M6 38Q6 32 10 29V25H18V29Q22 32 22 38V60H6Z', '#7fd0ff', 2.6) + face('M7.6 42Q14 45 20.4 42V58H7.6Z', '#ffffff') + face('M16.5 44Q19 44 20.4 43V58H16.5Z', '#c3d2f2') + path('M8 20Q14 16.5 20 20L20.6 27H7.4Z', '#2f7df0', 2.4) + face('M9.6 21.4Q12 19.6 14 19.8V22Q12 22 9.6 23.6Z', '#a8dcff') + path('M4.5 56.5H23.5L21.6 62.5Q14 65 6.4 62.5Z', 'gold', 2.2);
    const knob = (x, y, a, k) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + k + ')', path('M-4 8V-1Q-9 -2 -8 -7Q-6 -11.5 0 -8.5Q6 -11.5 8 -7Q9 -2 4 -1V8Z', bone, 2.6) + face('M1 -1H2.6V6.6H1Z', shade));
    return group('translate(5.5 6) scale(.89)', 
      face('M30 62H70V69Q50 77 30 69Z', '#1c4fc4') + line('M30 64V69Q50 77 70 69V64', K.ink, 2.6) + 
      knob(50, 14, 0, 1.25) + mirror(knob(37, 17.5, -20, 1)) +
      group('translate(6 0) scale(.88 1)', path('M21 56Q20 19 50 19Q80 19 79 56Z', '#ff6a10', 2.8) + face('M24 52Q24 26 44 22Q33 30 32 52Z', '#ffb648') + face('M59 21.6Q77 27 76.5 53H69Q69 33 59 21.6Z', '#c22c08') +
      line('M50 20V54', K.ink, 9.4) + mirror(line('M47 27Q31 33 30 55', K.ink, 9)) + mirror(line('M47 27Q31 33 30 55', bone, 5)) + line('M50 20V54', bone, 5.8) + line('M52 21V54', shade, 1.4)) +
      path('M20 51Q50 58 80 51Q88 58 93 65Q70 74.5 50 74.5Q30 74.5 7 65Q12 58 20 51Z', '#ff7a18', 2.8) + face('M20 54.6Q50 62 80 54.6L82.6 57.4Q50 66 17.4 57.4Z', '#ffc85a') + face('M9.4 65Q50 74 90.6 65Q70 73 50 73Q30 73 9.4 65Z', '#b32408') + 
      path('M20 49Q50 56 80 49V54Q50 61.4 20 54Z', 'gold', 2) +
      oval(50, 48, 15.5, 15.5, 'gold', 2.8) + oval(50, 48, 11.4, 11.4, '#1c5fe0', 1.6) +
      path('M42 42.5Q43 38.5 46.5 39.5Q50 41.5 53.5 39.5Q57 38.5 58 42.5Q58.6 47 56.6 50.4L55 56.6Q53 57.6 52.4 55L50 50.4 47.6 55Q47 57.6 45 56.6L43.4 50.4Q41.4 47 42 42.5Z', '#ffffff', 1.8) + face('M54.6 41Q57 41 56.8 45Q56.4 49 54.4 51L53 48Q55.6 45 54.6 41Z', '#ffe2a0') +
      mirror(group('translate(6.5 1)', pint)) + mirror(line(straw, K.ink, 6.4) + line(straw, '#ffffff', 3.6) + '<path d="' + straw + '" fill="none" stroke="#f0203c" stroke-width="3.6" stroke-dasharray="7 7" stroke-linecap="butt"/>')) + star(50, 86, .55);
  },
  wear: [{ on: 'head', build(k) { build(k); return { pivot: [0, PINT[1] + .012, 0], animate({ t, hit, pivot }) {
    const u = t / 7.5 % 1, gulp = u * 7, sip = u < .72 ? Math.floor(gulp / 1.26) + wave(.35, .85, gulp / 1.26 % 1) : 4 * wave(1, .74, u);      // four gulps, then it fills again
    pivot.scale.set(1, Math.max(.2, 1 - .19 * sip - .12 * hit + .02 * Math.sin(t * 6)), 1);
  } }; } }],
};
