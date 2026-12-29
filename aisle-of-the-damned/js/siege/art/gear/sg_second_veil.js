// Baroness Bestbefore's mourning hat: a plum velvet pillbox on a brim swept up at one side, a half veil of black lace falling from the
// other, past the eye and never over it. The rose is past its date and will not hear of it, the bud has given up, and the tag has had
// its first date struck out and a heart put on the second. A moth came for the lace (see the brim) and stayed: its wings are what moves.
// The seat: heads end anywhere from .37 (bare hair) to .52 (a hood over brass), so the crown is hollow to .53, the brim lies at the
// widest place of the hood and the mushroom cap, and a band under it closes the gap down to bare hair.
const D = Math.PI / 180, ZC = -.02;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sum = (...l) => [0, 1, 2].map(i => l.reduce((s, [v, k]) => s + v[i] * k, 0));
const round = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r + ZC];      // a: 0 in front, 90 degrees at the hero's left

// ---- the brim: how far out it goes and how high its edge is, all the way round
const edgeR = a => .36 + .02 * Math.sin(a) ** 2 - .04 * Math.max(0, Math.cos(a)) ** 2;
const edgeY = a => .14 * Math.max(0, Math.cos(a - 80 * D)) ** 1.5 - .03 * Math.max(0, Math.cos(a + 75 * D));
const brim = (a, u) => round(a, .24 + (edgeR(a) - .24) * u, .42 + .018 * Math.max(0, Math.cos(a - 10 * D)) * (1 - .6 * u) + edgeY(a) * u ** 1.7);

function hat(k) {
  const T = k.THREE, { mix } = k, C = { surface: 'cloth' };
  // a sheet of nu by nv squares through f(u, v); sides 1 or -1 for one face, 2 for both. color(u, v, face, normal y)
  const skin = (nu, nv, f, color, { sides = 1, ...o } = {}) => { for (const s of sides === 2 ? [1, -1] : [sides]) {
    const p = [], uv = [], ix = [], w = nu + 1; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push([i / nu, j / nv]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + w; const flat = Math.hypot(...sub(f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv))) < 1e-6; if (s > 0) ix.push(a, a + 1, b); else ix.push(a, b, a + 1); if (!flat) s > 0 ? ix.push(a + 1, b + 1, b) : ix.push(a + 1, b, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu; if (Math.hypot(...sub(p.slice(a * 3, a * 3 + 3), p.slice(b * 3, b * 3 + 3))) < 1e-6) { const m = unit([N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)]); N.setXYZ(a, ...m); N.setXYZ(b, ...m); } }      // no seam where a sheet closes on itself
    k.add(g, { ...C, ...o, color: (x, y, z, nx, ny) => color(...uv[ix[n++]], s, ny) });
  } };
  const turnA = u => u * 2 * Math.PI;

  // ---- velvet: crown, brim, and the band under it
  const PLUM = '#2a0830', WINE = '#7d1750', SHEEN = '#cf4a84';
  const top = (a, r) => .59 + .05 * r / .2 * Math.sin(a - 15 * D);      // the crown leans to the veil's side
  skin(20, 2, (u, v) => { const a = turnA(u), r = .245 - .035 * v ** .7; return round(a, r, .40 + (top(a, r) - .40) * v); }, (u, v) => mix(PLUM, WINE, .1 + v * .8));
  skin(20, 2, (u, v) => { const a = turnA(u), r = .208 * (1 - v); return round(a, r, top(a, r) + .034 * Math.sin(Math.PI * Math.min(1, v * .8)) - .022 * v * v); }, (u, v) => mix(mix(WINE, SHEEN, wave(.75, .2, v) * .55 + .15 * Math.sin(u * 2 * Math.PI * 2)), PLUM, wave(.55, 1, v)));
  k.add(k.tube(Array.from({ length: 13 }, (_, i) => { const a = turnA(i / 12); return round(a, .21, top(a, .21)); }), .014, 18, 3), { surface: 'gold', color: (x, y, z, nx, ny) => mix('#d08a34', '#ffeaa0', .5 + .6 * ny) });
  k.add(k.ball(.024, 5, 3), { surface: 'gold', at: [0, .592, ZC], scale: [1, .6, 1], color: '#ffd76e' });
  skin(27, 3, (u, v) => brim(turnA(u), v), (u, v) => v > .99 ? new T.Color('#f7c65c') : mix(PLUM, SHEEN, wave(.1, 1, v) * .7), { sides: -1 });
  skin(27, 2, (u, v) => sum([brim(turnA(u), v), 1], [[0, -.02 + .014 * v, 0], 1]), (u, v) => mix('#1c0a26', '#6b2358', v));
  skin(14, 2, (u, v) => round(turnA(u), .2 + .03 * v, .285 + .135 * v ** 1.8), (u, v) => v < .1 ? new T.Color('#f0b64a') : mix('#8a2a6c', '#2a0c2c', v * 1.4 - .4));
  skin(14, 1, (u, v) => round(turnA(u), .2 * (1 - v), .285 + .05 * v), () => '#160718', { sides: -1 });

  // ---- old ivory: a gathered ribbon round the crown, a scalloped lace edge the moth has been at
  skin(26, 3, (u, v) => { const a = turnA(u), f = 1 + .02 * Math.cos(a * 13); return round(a, (.25 - .022 * v + .034 * Math.sin(Math.PI * v)) * f, .425 + .065 * v); }, (u, v) => mix(mix('#a4746e', '#fff0cf', Math.sin(Math.PI * v) ** .6), '#d8a58c', .35 * (.5 + .5 * Math.cos(u * 2 * Math.PI * 13))));
  const NS = 18, eaten = a => [[24, 9], [-132, 11], [150, 7]].some(([c, w]) => Math.abs(((a / D - c + 540) % 360) - 180) < w);
  skin(NS * 3, 1, (u, v) => { const a = turnA(u), s = eaten(a) ? .25 : [.35, 1, 1][Math.round(u * NS * 3) % 3], b = brim(a, .97), e = brim(a, 1.2); return v ? sum([b, 1 - 1.75 * s * .5], [e, 1.75 * s * .5], [[0, -1, 0], .012 * s]) : b; }, (u, v, s) => s < 0 ? mix('#dcae86', '#fffbe8', v) : new T.Color('#c49a92'), { sides: 2 });

  // ---- the half veil, from beside the right eye round to the back
  const A0 = -24 * D, A1 = -150 * D, long = s => .05 + .27 * Math.sin(Math.PI * Math.min(1, s * 1.04) ** .85) ** .8;
  const lace = (s, v) => { const a = A0 + (A1 - A0) * s, b = brim(a, .98), q = v + (v > .98 ? .03 * Math.abs(Math.sin(s * Math.PI * 7)) : 0); return [b[0] + Math.sin(a) * .035 * v, b[1] - .008 - long(s) * q, b[2] + Math.cos(a) * .035 * v]; };
  const BLACK = (x, y) => mix('#120817', '#4b2050', wave(.1, .4, y));
  for (let i = -2; i < 7; i++) for (const d of [1, -1]) {
    const s0 = (i + .5) / 7 - (d < 0 ? -.28 : 0), [a, b] = [-s0 / (d * .28), (1 - s0) / (d * .28)].sort((x, y) => x - y), from = Math.max(0, a), to = Math.min(1, b);      // a strand runs from edge to edge
    if (to - from > .05) k.add(k.tube([0, 1, 2, 3].map(j => { const v = from + (to - from) * j / 3; return lace(s0 + d * .28 * v, v); }), .0085, to - from > .4 ? 3 : 2, 3), { ...C, color: BLACK });
  }
  k.add(k.tube(Array.from({ length: 28 }, (_, i) => lace(i / 27, 1)), .0125, 18, 3), { ...C, color: BLACK });
  for (let i = 0; i < 7; i++) k.add(k.gem(.019), { surface: 'gold', at: lace((i + .5) / 7, 1.03), color: '#fff0cf' });

  // ---- roses. A petal is a patch of a turned shape round the bloom's axis; the old ones sag
  const bloom = (c, axis, size, layers) => {
    const A = unit(axis), X = unit(cross([0, 1, 0], A)), Y = cross(A, X);
    layers.forEach(([n, span, prof, sag], L) => { for (let i = 0; i < n; i++) {
      const phi = (i + .37 * L + .12 * hash(i, L)) / n * 2 * Math.PI, wob = 1 + .1 * hash(i, L + 7);
      skin(3, 3, (u, v) => {
        const e = 2 * u - 1, q = v * (1 - .22 * e * e), f = q * (prof.length - 1), j = Math.min(prof.length - 2, Math.floor(f)), t = f - j, [r, h] = [0, 1].map(m => prof[j][m] + (prof[j + 1][m] - prof[j][m]) * t);
        const b = phi + e * span / 2 * D * (.55 + .45 * Math.sin(Math.PI * Math.min(1, v * .75 + .1))), R = r * wob * size, p = sum([c, 1], [X, Math.cos(b) * R], [Y, Math.sin(b) * R], [A, h * size]);
        p[1] -= sag * size * v * v * (.7 + .3 * hash(i, 3)); return p;
      }, (u, v, s) => { const e = Math.abs(2 * u - 1), old = wave(.78, 1, v * .85 + e * e * .2); return mix(mix(s > 0 ? '#5a0726' : '#74102f', s > 0 ? '#f0366c' : '#c81f52', wave(.05, .75, v)), L > 1 ? '#c99a52' : '#ffab96', old * (L > 1 ? .9 : .7)); }, { sides: 2 });
    } });
  };
  bloom([.195, .555, .235], [.45, .5, .75], 1.12, [
    [2, 200, [[.012, 0], [.034, .05], [.016, .105]], 0], [3, 150, [[.012, 0], [.06, .04], [.062, .092]], 0],
    [4, 118, [[.012, -.005], [.09, .022], [.112, .07]], .008], [5, 98, [[.012, -.012], [.105, -.002], [.155, .018]], .045]]);
  // two leaves, going at the edges, and the bud that gave up
  const LEAF = (u, v) => mix(mix('#1f5a35', '#5fae4a', 1 - Math.abs(2 * u - 1)), '#c79a45', wave(.55, 1, v));
  for (const [b, d, n, w, l] of [[[.26, .5, .2], [.9, -.25, .35], [0, 1, .3], .055, .2], [[.13, .60, .13], [-.55, .75, .1], [0, .2, 1], .05, .15]]) { const t = unit(cross(n, d)); skin(2, 3, (u, v) => sum([b, 1], [d, l * v], [t, (2 * u - 1) * w * Math.sin(Math.PI * (.12 + .88 * v)) ** .8], [n, .03 * Math.abs(2 * u - 1) - .06 * v * v]), LEAF, { sides: 2 }); }
  const STEM = [[.2, .5, .04], [.23, .68, .0], [.3, .79, .01], [.375, .77, .04], [.395, .7, .06]];
  k.add(k.tube(STEM, u => .011 + .003 * (1 - u), 6, 4), { ...C, color: (x, y) => mix('#2f6b35', '#9aa84a', wave(.55, .78, y)) });
  k.add(k.turn([[0, -.115], [.028, -.085], [.042, -.045], [.026, .0], [0, .012]], 6), { ...C, at: [.395, .695, .062], rot: [-14, 0, 8], color: (x, y) => y > .675 ? new T.Color('#5f9140') : mix('#c99a52', '#e0305f', wave(.59, .65, y)) });

  // ---- the tag on its pin: the first date struck out, a heart on the second
  const TA = -34 * D, tag = (geo, x, y, z, color, o = {}) => k.add(k.bend(geo, p => { const c = Math.cos(.16), q = Math.sin(.16), X = p.x + x, Y = p.y + y, Z = p.z + z + .03 * (Y + .1), xx = X * c - Y * q, yy = X * q + Y * c, e = round(TA, .298 + Z, .512 + yy); p.set(e[0] + Math.cos(TA) * xx, e[1], e[2] - Math.sin(TA) * xx); }), { surface: 'paper', color, ...o });
  tag(k.plate([[-.062, -.105], [.062, -.105], [.062, .055], [.03, .092], [-.03, .092], [-.062, .055]], .014, .004), 0, 0, 0, (x, y) => mix('#e8952a', '#ffe27a', wave(.4, .56, y)));
  for (const s of [1, -1]) tag(k.plate([[-.042, -.009], [.042, -.009], [.042, .009], [-.042, .009]].map(([x, y]) => [(x - s * y) * .75, (s * x + y) * .75]), .008, 0), 0, .03, .008, '#c3122f');
  tag(k.plate([[0, -.04], [.04, .004], [.034, .03], [.014, .033], [0, .018], [-.014, .033], [-.034, .03], [-.04, .004]], .008, 0), 0, -.052, .008, '#d81e5b');
  tag(k.ball(.021, 6, 5), 0, .078, .012, '#fff0cf', { surface: 'gold' });
}

// ---- the moth: its body stays put, its wings (the moving part) are drawn flat round their root
const PERCH = [-.115, .632, .1], LEAN = -.75;
function moth(k) {
  const { mix } = k, on = v => { const c = Math.cos(LEAN), s = Math.sin(LEAN); return [PERCH[0] + v[0], PERCH[1] + v[1] * c - v[2] * s, PERCH[2] + v[1] * s + v[2] * c]; }, C = { surface: 'cloth' };
  k.add(k.tube([[0, -.085, .0], [0, -.03, .012], [0, .035, .012], [0, .075, .004]].map(on), u => .012 + .016 * Math.sin(Math.PI * Math.min(1, u * 1.05)), 6, 5), { ...C, color: (x, y) => mix('#c98a4a', '#fff0cf', .5 + .5 * Math.sin(y * 170)) });
  for (const s of [1, -1]) k.add(k.tube([[0, .06, .01], [s * .03, .1, .02], [s * .065, .115, .02]].map(on), .006, 2, 3), { ...C, color: '#6b2a2a' });
  const wing = (pts, color) => { for (const s of [1, -1]) for (const f of [1, -1]) {
    const T = k.THREE, p = [], n = pts.length, c = [0, 1].map(j => pts.reduce((a, q) => a + q[j], 0) / n), at = ([x, y]) => [PERCH[0] + s * x, PERCH[1] + y, PERCH[2] + .3 * x + .004]; 
    for (let i = 0; i < n; i++) { const t = [at(c), at(pts[i]), at(pts[(i + 1) % n])]; if (s * f > 0) p.push(...t[0], ...t[2], ...t[1]); else p.push(...t[0], ...t[1], ...t[2]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, { ...C, part: 'motion', color: (x, y) => color(Math.abs(x - PERCH[0]), y - PERCH[1]) });
  } };
  const spot = (x, y, r, z, color) => { for (const s of [1, -1]) k.add(k.rod(r, .006, 6), { ...C, part: 'motion', at: [PERCH[0] + s * x, PERCH[1] + y, PERCH[2] + .3 * x + z], rot: [90, 0, 0], color }); };
  wing([[.008, .05], [.08, .1], [.165, .125], [.175, .09], [.14, .02], [.06, -.015], [.008, -.01]], (x, y) => mix('#ffb648', '#fff3d2', wave(.03, .12, x)));
  wing([[.008, .0], [.06, -.005], [.115, -.03], [.11, -.085], [.07, -.115], [.03, -.08], [.008, -.03]], (x, y) => mix('#ff8c42', '#ffd9c2', wave(.02, .1, x)));
  spot(.115, .07, .027, .006, '#5a1238'); spot(.075, -.055, .02, .006, '#5a1238');
}

export default {
  id: 'sg_second_veil', name: "Veil of the Second Date", base: 'cloth_head', slot: 'head', cls: 'hexer',
  note: 'The first date passed. The second is going rather well.',
  sky: 'orchid',
  icon(K) {
    const { path, face, line, oval, repeat, star, group } = K;
    const veil = 'M7 49Q3 73 22 91Q42 88 53 63Z', petal = (a, c, l, w) => group('rotate(' + a + ')', path('M0 0Q' + -w + ' ' + -l * .45 + ' ' + -w * .7 + ' ' + -l * .9 + 'Q0 ' + -l * 1.18 + ' ' + w * .7 + ' ' + -l * .9 + 'Q' + w + ' ' + -l * .45 + ' 0 0Z', c, 2));
    const wing = s => group('scale(' + s + ' 1)', path('M1 -2Q9 -17 25 -16Q27 -5 14 1Q21 4 17 13Q8 16 1 5Z', '#ffe9b8', 2.3) + face('M2 -1Q9 -13 17 -13Q10 -5 11 0Q8 3 2 3Z', '#ffb648') + oval(18.5, -10, 3.3, 3.3, '#6b1445', 0) + oval(12, 8, 2.6, 2.6, '#6b1445', 0));
    return group('translate(1 2)', face(veil, '#f3a4ff55') +
      repeat(4, i => line('M' + [9, 20, 31, 42][i] + ' 55Q' + [6, 12, 22, 34][i] + ' 72 ' + [10, 19, 30, 41][i] + ' ' + [79, 90, 86, 77][i], K.ink, 2.6)) + repeat(4, i => line('M' + [7, 7, 16, 32][i] + ' ' + [68, 54, 53, 56][i] + 'Q' + [14, 22, 32, 42][i] + ' ' + [80, 74, 70, 66][i] + ' ' + [21, 32, 43, 50][i] + ' ' + [90, 84, 75, 66][i], K.ink, 2.6)) +
      line('M7 51Q3 73 22 91Q42 88 53 63', K.ink, 4.4) + repeat(4, i => oval([7, 21, 36, 47][i], [73, 91, 82.5, 71.5][i], 2.4, 2.4, '#fff4d8', 1.4)) +
      // the brim, its lace, the sweep at one side
      path('M3 51Q1 44 14 42L74 28Q90 14 96 22Q100 44 74 57Q44 69 14 60Q5 57 3 51Z', '#fff4d8', 2.8) + path('M8 50Q8 46 18 45L74 32Q89 19 92 25Q93 41 71 52Q44 62 17 55Q8 53 8 50Z', '#8e1f5c', 1.4, '#c98a4a') + face('M12 50Q20 55 42 54Q30 51 22 46Q12 46 12 50Z', '#cf4a84') +
      // crown and ribbon
      path('M22 47Q21 34 26 21Q46 6 68 11Q75 26 77 40Q50 57 22 47Z', '#8a1a60', 2.8) + face('M52 23Q61 22 67 17L75 38Q66 45 55 47Z', '#5a0f48') + face('M25.5 41Q26 31 29 24.5L36 26Q32 36 33 45Z', '#cf4a84') + path('M26 21Q26 13 45 9Q66 5 68 11Q68 19 49 23Q29 27 26 21Z', '#e2659a', 2.4) + line('M27.5 21.5Q31 25.5 49 21.5Q67 17.5 67 11.5', '#ffd76e', 2) +
      path('M21 48Q19 41 22 37Q48 45 76 29Q79 34 78 41Q50 58 21 48Z', '#fff0cf', 2.4) + line('M26 47Q50 53 74 40', '#cf9d86', 2) +
      // the bud that gave up
      line('M69 24Q74 1 86 7Q91 10 90 17', K.ink, 5.4) + line('M69 24Q74 1 86 7Q91 10 90 17', '#7fae48', 2.8) + path('M86 16Q83 26 90 31Q97 26 94 16Q90 13 86 16Z', '#f0366c', 2) + face('M86 16.5Q90 13 94 16.5L92 21L90 17.5L88 21Z', '#5fae4a') +
      // the rose
      group('translate(73 43)', path('M8 8Q22 6 25 20Q12 24 4 12Z', '#4f9c44', 2.2) + repeat(5, i => petal(i * 72 + 20, '#e0305f', 18, 15)) + repeat(5, i => group('rotate(' + (i * 72 + 20) + ')', line('M-6 -17Q0 -20 6 -17', '#ffb07a', 2.2))) + repeat(4, i => petal(i * 90 + 50, '#b8133f', 11.5, 9.5)) + oval(0, 0, 5, 5, '#7d0a2e', 1.8) + line('M-2.4 .6Q0 -3.6 2.6 -.4Q2 2.6 -.6 1.6', '#ff86a4', 1.6)) +
      // the tag and the moth
      group('translate(41 47) rotate(9) scale(.92)', path('M-9 -8L-4 -14H4L9 -8V15H-9Z', '#ffd24f', 2.4) + line('M-4.6 -6.4L4.6 1M4.6 -6.4L-4.6 1', '#c3122f', 3) + face('M0 13Q-7.4 7.6 -5 4.2Q-2.2 2 0 5.4Q2.2 2 5 4.2Q7.4 7.6 0 13Z', '#d81e5b') + oval(0, -10.6, 2, 2, '#fff4d8', 1.2)) +
      group('translate(27 17) rotate(-14) scale(.82)', wing(1) + wing(-1) + line('M-1 -8Q-3 -15 -8 -16M1 -8Q3 -15 8 -16', K.ink, 1.8) + path('M-3 -7Q0 -11 3 -7Q4.4 4 0 13Q-4.4 4 -3 -7Z', '#fff4d8', 2) + line('M-3 -1.5H3M-2.8 3H2.8', '#b9753f', 1.6))) + star(88, 78, .8) + star(66, 84, .5);
  },
  wear: [{ on: 'head', at: [0, -.01, 0], build(k) { hat(k); moth(k); return { pivot: PERCH, animate({ t, power, pivot }) {
    const beat = Math.max(0, Math.sin(t * 1.7)) ** 6 * .5 * (1 - Math.cos(t * 13)), shut = Math.min(1, beat + power * (.5 + .5 * Math.sin(t * 26)));      // rests with its wings out, shivers now and then, and beats when there is trouble
    pivot.rotation.set(LEAN, 0, 0); pivot.scale.set(1 - .62 * shut, 1, 1 + 1.6 * shut);
  } }; } }],
};
