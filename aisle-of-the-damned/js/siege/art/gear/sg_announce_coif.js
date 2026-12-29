// The Heavenly Tannoy's coif: a horned helmet, and the horns are the loud kind. Four chime bars stand on the crown for the bing and the
// bong, a mallet plays them (the moving part), a microphone waits beside the mouth, and mail hangs to the shoulders.
// The seat: heads reach .25 out and .44 up; a mosskin's cap reaches .36 at the sides from y .2 on, so the horns leave under it, turn up
// outside it, and the chimes stand higher than it is.
const D = Math.PI / 180, ZC = -.022;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const round = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r + ZC];      // a: 0 in front, 90 degrees at the hero's left
const DOME = [[.252, .2], [.243, .29], [.212, .37], [.15, .435], [.075, .468], [0, .478]];
const domeAt = y => { for (let i = 1; i < DOME.length; i++) if (y <= DOME[i][1]) { const [a, b] = [DOME[i - 1], DOME[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return 0; };
const CUP = [.246, .125, .018];      // the ear pieces
const HORN = [[.27, .125, .018], [.325, .118, .018], [.385, .142, .018], [.424, .205, .006], [.44, .285, -.02], [.45, .355, -.03], [.476, .42, .01]];
const FAN = [0, .3, .012], BARS = [[-39, .215], [-13, .185], [13, .155], [39, .125]];      // [lean, length]
const MALLET = [0, .425, .125];

function build(k) {
  const T = k.THREE, { mix } = k, GOLD = { surface: 'gold', glow: .2 }, ENAMEL = { surface: 'bone', glow: .2 }, MAIL = { surface: 'iron' };
  const gild = (lo = '#b8601a', hi = '#ffeb9c') => (x, y, z, nx, ny) => mix(lo, hi, .5 + ny * .42);
  // a sheet of nu by nv squares through f(u, v), seen from outside (side 1) or inside (-1); color(u, v, x, y, z, ny)
  const sheet = (nu, nv, f, color, { side = 1, ...o } = {}) => {
    const p = [], uv = [], ix = [], w = nu + 1; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv, i, j)); uv.push([i / nu, j / nv]); }
    const tri = (a, b, c) => side > 0 ? ix.push(a, b, c) : ix.push(a, c, b), same = (a, b) => Math.hypot(...[0, 1, 2].map(q => p[a * 3 + q] - p[b * 3 + q])) < 1e-6;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + w; if ((i + j) % 2) { tri(a, a + 1, b); if (!same(b, b + 1)) tri(a + 1, b + 1, b); } else { tri(a, a + 1, b + 1); if (!same(b, b + 1)) tri(a, b + 1, b); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu; if (same(a, b)) { const m = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); } }
    k.add(g, { ...o, color: (x, y, z, nx, ny) => color(...uv[ix[n++]], x, y, z, ny) });
  };
  const turnA = u => u * 2 * Math.PI;
  const both = (geo, { at = [0, 0, 0], rot = [0, 0, 0], ...o }) => { geo.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(v => v * D))), new T.Vector3(1, 1, 1))); for (const s of [1, -1]) k.add(geo, { ...o, scale: [s, 1, 1] }); };

  // ---- the dome: royal blue enamel, gold over the crown and from ear to ear
  sheet(18, 5, (u, v, i, j) => round(turnA(u), ...DOME[j]), (u, v, x, y, z, ny) => mix(mix('#0c2f86', '#2f86f0', wave(-.2, .9, ny)), '#8fd0ff', .5 * wave(.75, 1, ny)), ENAMEL);
  const over = f => k.add(k.tube(Array.from({ length: 9 }, (_, i) => { const e = (i / 8 - .5) * 2, y = .478 - .278 * Math.abs(e) ** 2.4, r = Math.min(.252, domeAt(y)) + .004; return f(Math.sign(e) * r * (i === 4 ? 0 : 1), y + .004); }), .018, 10, 3), { ...GOLD, color: gild() });
  over((r, y) => [0, y, r + ZC]); over((r, y) => [r, y, ZC]);

  // ---- the brow band: ivory between two gold beads, dipping to a point over the nose, open for the face below it
  const dip = a => .224 - .014 * Math.max(0, Math.cos(a)) ** 12;
  sheet(24, 2, (u, v, i, j) => { const a = turnA(u); return round(a, [.262, .272, .258][j], [dip(a) - .012, dip(a) + .03, .278][j]); }, (u, v, x, y, z, ny) => mix('#c89a5e', '#fff6dc', .55 + v * .35 + ny * .4), ENAMEL);
  sheet(24, 1, (u, v) => { const a = turnA(u); return round(a, .262 - .03 * v, dip(a) - .012 + .03 * v); }, () => '#0b1638', { side: -1, ...ENAMEL });
  const bead = (y0, y1, r0, r1) => sheet(24, 1, (u, v) => { const a = turnA(u); return round(a, r0 + (r1 - r0) * v, v ? y1(a) : y0(a)); }, (u, v, x, y, z, ny) => mix('#e08a22', '#fff0a8', v * .7 + ny * .5), GOLD);
  bead(a => dip(a) - .024, a => dip(a) + .004, .262, .274); bead(() => .262, () => .292, .277, .249);
  // a small loudspeaker for a jewel
  k.add(k.turn([[0, .022], [.03, .02], [.036, .008], [.052, 0]].reverse(), 8), { ...GOLD, at: [0, .246, .25], rot: [84, 0, 0], color: gild() });
  k.add(k.ball(.031, 7, 4), { ...ENAMEL, at: [0, .248, .264], scale: [1, 1, .6], color: (x, y) => mix('#0d55c8', '#c8f2ff', wave(.224, .272, y)) });

  // ---- mail from cheek to cheek, knitted by pushing every other point out, and longer at the back
  const A0 = 58 * D, A1 = 302 * D, hem = a => -.055 - .06 * Math.max(0, -Math.cos(a)) ** 1.5 - .035 * wave(.35, .52, Math.cos(a));
  const drape = (u, v, off = 0) => { const a = A0 + (A1 - A0) * u, y = .195 + (hem(a) - .195) * v; return round(a, .25 + .05 * wave(.55, 1, v) + off, y); };
  sheet(30, 5, (u, v, i, j) => { const p = drape(u, v, (i + j) % 2 ? .009 : -.004); if (j === 5 && i % 2) p[1] -= .016; return p; }, (u, v) => { const i = Math.round(u * 30), j = Math.round(v * 5); return j === 5 ? new T.Color('#ffd76e') : (i + j) % 2 ? mix('#9fb6dc', '#eef6ff', 1 - v * .6) : new T.Color('#2c3a66'); }, { ...MAIL, side: -1 });
  sheet(12, 1, (u, v) => drape(u, v, -.012), () => '#141a30', MAIL);

  // ---- by the face the mail is bound in gold
  both(k.tube([0, .25, .5, .75, 1].map(v => drape(0, v, .002)), .014, 4, 3), { ...GOLD, color: gild() });

  // ---- ear pieces
  both(k.turn([[.098, -.03], [.104, 0], [.09, .024], [.066, .028], [.05, .052], [0, .054]], 11), { ...ENAMEL, at: CUP, rot: [0, 0, -90], color: (x, y, z) => { const e = Math.abs(x) - CUP[0]; return e > .036 ? '#1c62d8' : mix('#c08a4c', '#fff4d8', .45 + (y - CUP[1]) * 5 + e * 6); } });
  both(k.ring(.098, .015, 11, 3), { ...GOLD, at: [CUP[0] + .012, CUP[1], CUP[2]], rot: [0, 90, 0], color: gild() });

  // ---- the horns
  const path = new T.CatmullRomCurve3(HORN.map(p => new T.Vector3(...p))), ref = new T.Vector3(0, 0, 1);
  const ringAt = (u, r, push = 0) => { const c = path.getPointAt(Math.min(1, u)), t = path.getTangentAt(Math.min(1, u)), n = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), b = t.clone().cross(n); c.addScaledVector(t, push); return a => c.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r).toArray(); };
  const OUT = [[0, .044], [.2, .04], [.365, .0445], [.435, .048], [.7, .07], [.87, .103], [1, .152]], IN = [[1, .15], [.94, .118], [.84, .086], [.72, .05]];
  const hornSheet = (rows, side, color, n = 12) => { const rings = rows.map(([u, r]) => ringAt(u, r)); sheet(n, rows.length - 1, (u, v, i, j) => rings[j](turnA(i % n / n)), color, { side, ...ENAMEL }); };
  for (const s of [1, -1]) {
    const add = k.add; k.add = (g, o) => add(g, { ...o, scale: [s, 1, 1] });
    hornSheet(OUT, 1, (u, v, x, y, z, ny) => mix(v < .4 ? mix('#123f9e', '#4a9cff', .45 + ny * .5) : mix('#c98a45', '#fff5da', wave(.2, .7, v) * .8 + ny * .22 + .1), '#8fb2ee', .4 * wave(-.2, -1, ny)));
    hornSheet(IN, 1, (u, v) => v < .3 ? new T.Color('#ffd983') : mix('#2f8cff', '#0a2a86', wave(.3, 1, v)));
    k.add(k.tube(Array.from({ length: 13 }, (_, i) => ringAt(1, .15, .003)(turnA(i / 12))), .017, 12, 3), { ...GOLD, color: gild('#ec9a2e', '#fff2b0') });
    for (const [u, r] of [[.4, .054]]) k.add(k.tube(Array.from({ length: 10 }, (_, i) => ringAt(u, r - .006)(turnA(i / 9))), .016, 9, 3), { ...GOLD, color: gild() });
    { const c = path.getPointAt(.74), t = path.getTangentAt(.9), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), t); k.add(k.turn([[.05, .0], [.036, .036], [.014, .085], [0, .092]], 7).applyQuaternion(q).translate(c.x, c.y, c.z), { ...GOLD, color: gild('#d98218', '#fff2b0') }); }
    k.add = add;
  }

  // ---- the chimes on their rail, longest first
  const lean = (a, r, z = 0) => [FAN[0] + Math.sin(a * D) * r, FAN[1] + Math.cos(a * D) * r, FAN[2] + z];
  k.add(k.tube([-58, -39, -13, 13, 39, 58].map(a => lean(a, Math.abs(a) > 50 ? .17 : .212)), .02, 9, 3), { ...GOLD, color: gild() });
  for (const [a, len] of BARS) k.add(k.box(.066, len, .03, .008), { ...GOLD, at: lean(a, .215 + len / 2), rot: [0, 0, -a], color: (x, y, z) => { const r = Math.hypot(x, y - FAN[1]); return mix('#ff8f12', '#ffe98c', wave(.2, .24 + len, r)); } });
  for (const [a, len] of BARS) k.add(k.gem(.025), { ...ENAMEL, at: lean(a, .188 + len), rot: [0, 0, -a], scale: [1, 1, 1.35], color: '#2f86f0' });

  // ---- the microphone on its neck
  const boom = [[.262, .07, .075], [.262, .0, .15], [.225, -.045, .235], [.165, -.04, .285]];
  k.add(k.tube(boom, .011, 8, 3), { ...GOLD, color: gild() });
  k.add(k.ball(.038, 7, 5), { ...ENAMEL, at: [.145, -.034, .295], scale: [1.15, 1, 1], color: (x, y, z, nx, ny) => mix('#0f3fa6', '#7cc6ff', .4 + ny * .5) });

  // ---- the mallet
  k.add(k.rod(.008, .15, 5), { ...ENAMEL, part: 'motion', at: [MALLET[0], MALLET[1] + .075, MALLET[2]], color: '#fff0cf' });
  k.add(k.ball(.036, 7, 5), { ...ENAMEL, part: 'motion', at: [MALLET[0], MALLET[1] + .165, MALLET[2]], color: (x, y) => mix('#0d47b8', '#8fe0ff', wave(.55, .62, y)) });
}

const AIM = [-58, -21, 21, 58];
export default {
  id: 'sg_announce_coif', name: "Coif of the Announcement", base: 'mail_head', slot: 'head', cls: 'mender',
  note: 'Bing, bong. Would the owner of this head please come forward.',
  sky: 'ruby',
  icon: K => {
    const { path, face, line, oval, repeat, star, group, mirror } = K;
    const horn = path('M27 66Q12 68 8 56Q5 47 4 34L25 28Q24 41 27 48Q29 53 33 54Z', '#fff1d2', 2.8) + face('M8.6 52Q6.4 44 5.5 37Q9 47 16 50Z', '#dba05c') + face('M26.6 64.6Q13 66.6 9.3 55.6L8.4 52Q18 53 27 48.5Q28.4 53.6 31 55Z', '#2f86f0') + face('M26.6 64.6Q13 66.6 9.3 55.6Q17 61 29 58Z', '#0d3c9c') + path('M5.6 48Q14 50 26.5 43L28 48.5Q16 55 7 53.5Z', '#ffc344', 1.8) +
      group('translate(14.5 30) rotate(-17)', oval(0, 0, 14.5, 10, 'gold', 2.6) + oval(0, .4, 11.2, 7, '#1f74ea', 1.4) + face('M-10 1Q-7 7 0 7Q7 7 10 1Q6 4 0 4Q-6 4 -10 1Z', '#6fc0ff') + path('M-3.6 3.4 0 -4 3.6 3.4Q0 5.4 -3.6 3.4Z', '#ffd257', 1.3));
    const bar = (deg, len) => group('rotate(' + deg + ' 50 47)', path('M45.6 ' + (24 - len) + 'H54.4V27H45.6Z', 'gold', 2.4) + oval(50, 28.4 - len, 1.9, 1.9, '#2f86f0', 1));
    const mail = 'M27 58H40V76Q39 84 41 92L36.5 88 33 93 29 88 24.5 91 21 86Q26 74 27 58Z';
    return group('translate(4.5 5) scale(.91)',
      bar(-42, 19) + bar(-15, 17) + bar(15, 13.5) + bar(42, 9.5) + mirror(horn) +
      // the dark inside, the mail each side of it
      face('M33 56H67V84Q50 90 33 84Z', '#0b1638') + line('M36 86Q50 91 64 86', K.ink, 2.6) +
      mirror(path(mail, '#b9cdee', 2.6) + repeat(3, i => line('M' + [27, 26, 24][i] + ' ' + [62, 71, 80][i] + 'L' + [38, 39, 39][i] + ' ' + [71, 80, 89][i] + 'M39 ' + [61, 70, 79][i] + 'L' + [26, 24, 23][i] + ' ' + [71, 80, 88][i], '#3a4c84', 1.9)) + line('M39.4 58V77Q38.6 84 40.4 90', K.ink, 5.4) + line('M39.4 58V77Q38.6 84 40.4 90', '#ffc344', 3)) +
      // dome, ribs, band
      path('M26 50Q26 22 50 22Q74 22 74 50Z', '#1f6fe4', 2.8) + face('M29 47Q30 27 47 25Q37 33 37 47Z', '#7cc6ff') + face('M58 25.5Q72 31 72 48H63Q64 35 58 25.5Z', '#0d3c9c') + line('M50 23V48', K.ink, 6.4) + line('M50 23V48', '#ffc344', 3.6) +
      path('M23 47Q50 40 77 47V58Q63 54.5 50 60Q37 54.5 23 58Z', '#fff1d2', 2.8) + face('M25 54Q38 50.5 50 56Q62 50.5 75 54V56Q62 52.5 50 58Q38 52.5 25 56Z', '#dba05c') + line('M25 48.6Q50 42 75 48.6', '#ffb52e', 2) +
      oval(50, 51, 6.4, 6.4, 'gold', 2.2) + oval(50, 51, 3.2, 3.2, 'azure', 1.2) + mirror(oval(27, 62, 8.2, 8.2, 'gold', 2.4) + oval(27, 62, 5.2, 5.2, '#fff4d8', 0) + oval(27, 62, 3.4, 3.4, '#1f74ea', 0)) +
      // the microphone and the mallet
      line('M73 68Q73 82 60 79', K.ink, 5) + line('M73 68Q73 82 60 79', '#ffcf56', 2.6) + oval(57, 78, 5.4, 4.8, '#2f86f0', 2.2) + line('M54.5 76Q56.5 74.5 59 75.5', '#bfe9ff', 1.6) +
      line('M53 40L64 21', K.ink, 4.8) + line('M53 40L64 21', '#fff4d8', 2.4) + oval(65, 18.5, 5.2, 5.2, '#2f86f0', 2.4) + oval(63.5, 17, 1.7, 1.7, '#d8f4ff', 0)) + star(91, 82, .8) + star(9, 80, .6);
  },
  wear: [{ on: 'head', build(k) { build(k); return { pivot: MALLET, animate({ t, power, pivot }) {
    const beat = t % 5.2 / .42, i = Math.floor(beat), playing = i < 4 || power > .05, n = power > .05 ? Math.floor(t * 7) % 4 : i, f = power > .05 ? t * 7 % 1 : beat % 1;
    const from = AIM[(n + 3) % 4], to = AIM[n], first = n === 0 && power <= .05 ? 0 : from, sweep = playing ? first + (to - first) * wave(0, .5, f) : AIM[3] * wave(1, 0, beat - 4);
    pivot.rotation.set((playing ? 26 - 40 * Math.max(0, Math.sin((f - .5) * 2 * Math.PI)) : 26) * D, 0, -sweep * D, 'ZXY');
  } }; } }],
};
