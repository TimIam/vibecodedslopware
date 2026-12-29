// The Bigger Yeti's own coat: a ruff of thick white locks roped shut with horn toggles, one of its great blue horns still standing
// on the right shoulder. The yeti it was chasing has found the warm spot on the left one and gone to sleep there, one mitten on
// (the other is frozen into the Bigger Axe). It breathes, a bubble at its nose comes and goes, and a blow makes it bounce.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, sum = (...l) => [0, 1, 2].map(i => l.reduce((s, [v, k]) => s + v[i] * k, 0));

// ---- fur: a lock is a bent wedge with a ridge, blue at the root, cream at the tip
function furrier(k) {
  const T = k.THREE;
  const mesh = (p, ix) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  // at the point b, running along d with n up off the hide; drop bends the tip down, sway bends it sideways
  const lock = (b, d, n, len, w, { drop = .3, sway = 0, rows = 3, part = 'body', root = '#5f73cf', tip = '#fff8e8', shade = 0 } = {}) => {
    d = unit(d); const s = unit(cross(d, n)), up = cross(s, d), p = [], ix = [], L = [];
    const at = t => { const q = sum([b, 1], [d, len * t], [up, len * (.34 * t - .42 * t * t)], [s, sway * len * t * t]); q[1] -= drop * len * t * t; return q; };
    for (let r = 0; r < rows; r++) { const t = r / rows, c = at(t), e = w * [.8, 1, .62][rows === 3 ? r : r ? 1 : 0]; p.push(...sum([c, 1], [s, e]), ...sum([c, 1], [up, e * .75]), ...sum([c, 1], [s, -e])); L.push(t * .9, t + .12, t * .9); }
    p.push(...at(1)); L.push(1);
    for (let r = 0; r < rows - 1; r++) for (let j = 0; j < 3; j++) { const a = r * 3 + j, c = r * 3 + (j + 1) % 3; ix.push(a, a + 3, c, c, a + 3, c + 3); }
    for (let j = 0, r = rows * 3 - 3; j < 3; j++) ix.push(r + j, r + 3, r + (j + 1) % 3);
    let i = 0; k.add(mesh(p, ix), { surface: 'fur', part, color: (x, y, z, nx, ny) => { const t = L[ix[i++]]; return k.mix(k.mix(root, '#ffffff', wave(0, .5, t)), tip, wave(.6, 1, t)).lerp(new T.Color('#7e8fd8'), Math.min(.8, shade + .45 * Math.max(0, -ny))); } });
  };
  return { mesh, lock };
}

// ---- the hide on the chest bone: a round the neck (0 behind, 1 and -1 at the front), v from inside the collar to the hem
const HIDE = [[.165, .165, .165, .36, .35, .27], [.235, .23, .222, .425, .375, .295], [.30, .262, .214, .33, .335, .215], [.345, .285, .205, .1, .235, .075]];      // half width, front, back, y behind, y beside, y in front
const GAP = [.42, .3, .15, .1];
function hide(a, v) {
  const f = Math.min(2.999, Math.max(0, v)), i = Math.floor(f), t = f - i, [w, zf, zb, yb, ys, yf] = HIDE[i].map((q, j) => q + (HIDE[i + 1][j] - q) * t), g = GAP[i] + (GAP[i + 1] - GAP[i]) * t;
  const q = a * (Math.PI - g), c = Math.cos(q), s = Math.sin(q), e = 1 - .22 * wave(1, 3, v), box = x => Math.sign(x) * Math.abs(x) ** e;
  return [box(s) * w, c > 0 ? ys + (yb - ys) * c * c : ys + (yf - ys) * c * c, -box(c) * (c > 0 ? zb : zf)];
}

function mantle(k) {
  const { mesh, lock } = furrier(k), { mix } = k, NA = 13;
  for (const inside of [0, 1]) {
    const p = [], ix = [], rows = inside ? [0, 1.02, 3] : [0, 1, 1.9, 3], C = [];
    rows.forEach(v => { for (let i = 0; i <= NA; i++) { const q = hide(i / NA * 2 - 1, v); p.push(q[0] * (inside ? .965 : 1), q[1] - (inside && v ? .012 : 0), q[2] * (inside ? .965 : 1)); C.push(v); } });
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < NA; i++) { const a = r * (NA + 1) + i, b = a + NA + 1; inside ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, a + 1, b, a + 1, b + 1, b); }
    let n = 0; k.add(mesh(p, ix), { surface: 'fur', color: () => { const v = C[ix[n++]]; return inside ? '#2b2f66' : mix(mix('#39407f', '#dfe6ff', wave(0, .9, v)), '#6b7bc8', wave(1, 2.2, v)); } });
  }
  const back = a => 1 - Math.min(1, Math.abs(a) * 1.25);
  const row = (n, v, len, w, flare, o = {}, from = 0, skip = () => 0) => { for (let i = 0; i < n; i++) {
    const a = ((i + .5 + from) / n * 2 - 1) * .985, j = hash(i, v * 9), b = hide(a, v), e = .02, dv = unit(sub(hide(a, v + .15), hide(a, v))), da = unit(sub(hide(a + e, v), hide(a - e, v))), out = unit(cross(da, dv)); if (skip(a)) continue;
    lock(sum([b, 1], [out, -.012]), sum([dv, 1], [out, flare * (1 - .45 * back(a))], [da, .16 * j]), out, len(a) * (1 + .16 * j), w, { sway: .2 * hash(i + 5, v), ...o });
  } };
  row(15, 2.45, a => .17 + .05 * back(a), .064, .3, { drop: .12, shade: .2 }, 0, a => Math.abs(Math.abs(a) - .53) < .08);
  row(13, 1.65, a => .165 + .03 * back(a), .064, .45, { drop: .2, shade: .07 }, .5);
  row(12, 1.02, a => .135 + .035 * back(a), .058, .75, { drop: .16 });

  // ---- the rope and its two horn toggles
  const rope = (x, y, z) => mix('#b04a18', '#ffcf58', .5 + .5 * Math.sin((x * 1.2 + y * 1.4 + z) * 105));
  for (const [y, s] of [[.185, 1], [.105, -1]]) {
    k.add(k.tube([[-.13, y + .012, .285], [-.07, y - .008, .318], [0, y - .018, .322], [.07, y - .006, .318], [.13, y + .012, .285]], .017, 8, 4), { surface: 'bone', color: rope });
    k.add(k.tube([[s * .044, y + .024, .345], [s * .044, y - .035, .348], [s * .018, y - .095, .338]], u => .033 * (1 - u) ** .55 + .003, 4, 5), { surface: 'bone', color: (x, yy) => mix('#b6f6ff', '#1a5fd2', wave(y - .09, y - .01, yy)) });
    k.add(k.tube([[s * .033, y + .068, .332], [s * .04, y + .045, .34], [s * .045, y + .01, .346]], u => .029 + .011 * u, 2, 5), { surface: 'bone', color: (x, yy) => mix('#d27a1c', '#ffe88c', wave(y + .005, y + .06, yy)) });
  }

  // ---- the great horn
  const H = [[-.27, .25, -.09], [-.36, .33, -.13], [-.455, .41, -.135], [-.505, .52, -.105], [-.475, .635, -.06]];
  k.add(k.tube(H, u => .08 * (1 - u) ** .62 * (1 + .1 * Math.sin(u * 34)) + .003, 12, 6), { surface: 'bone', color: (x, y, z, nx, ny) => mix(mix('#123c9c', '#35b4f4', wave(.28, .5, y)), '#e9fcff', wave(.5, .63, y)).lerp(new k.THREE.Color('#ffffff'), .28 * Math.max(0, ny) + .12 * Math.sin(y * 120)) });
  for (let i = 0; i < 5; i++) { const a = i * 72 * Math.PI / 180, d = [-.72, .62, -.2], u = unit(cross(d, [0, 0, 1])), w = cross(unit(d), u), o = sum([u, Math.cos(a)], [w, Math.sin(a)]); lock(sum([[-.335, .285, -.115], 1], [o, .05]), sum([o, 1], [d, .55]), d, .12, .054, { drop: .25, rows: 2 }); }

  // ---- the sleeper's arm, hung down the front, and its mitten
  k.add(k.tube([[.37, .30, .13], [.335, .245, .27], [.27, .185, .335], [.215, .145, .352]], u => .046 - .008 * u, 5, 6), { surface: 'fur', color: (x, y) => mix('#93a3ea', '#ffffff', wave(.12, .27, y)) });
  const RED = (x, y, z, nx, ny) => mix('#a30f3a', '#ff4a34', wave(-.6, .8, ny + (y - .1) * 4)), MIT = { surface: 'bone', rot: [0, 0, -38] };
  k.add(k.ball(.058, 7, 5), { ...MIT, at: [.168, .092, .362], scale: [.92, 1.25, .62], color: RED });
  k.add(k.ball(.025, 5, 4), { ...MIT, at: [.221, .07, .372], scale: [1, 1.7, .9], color: RED });
  k.add(k.turn([[.03, -.02], [.052, -.017], [.052, .017], [.03, .02]], 7), { surface: 'bone', at: [.207, .14, .354], rot: [0, 0, -52], color: (x, y) => mix('#c9b9d8', '#fff6e2', wave(.1, .15, y)) });
}

// ---- a sleeve of fur on each upper arm
function sleeve(k) {
  const { lock } = furrier(k), { mix } = k, g = k.ball(.127, 7, 5);
  k.add(k.bend(g, v => { if (v.y < 0) { v.y *= 1.05; } v.x += v.x < 0 ? .03 : 0; }), { surface: 'fur', at: [.012, -.005, 0], color: (x, y) => mix('#5f70c0', '#e6ecff', wave(-.08, .13, y)) });
  const ring = (n, y, r, len, w, d, drop, off) => { for (let i = 0; i < n; i++) { const a = ((i + off) / n * 1.5 - .75) * Math.PI, c = Math.cos(a), s = Math.sin(a), j = hash(i, y * 77), o = [c, .35, s]; lock([.012 + c * r, y, s * r], [c * d, -1, s * d + .18 * j], unit(o), len * (1 + .16 * j), w, { drop, shade: y < 0 ? .16 : 0, sway: .2 * hash(i, 3) }); } };
  ring(7, -.03, .095, .19, .064, .42, .1, .5); ring(6, .05, .085, .175, .064, .85, .3, .5); ring(4, .105, .035, .15, .06, 1.8, .55, .5);
}

// ---- the smaller yeti, about the middle of its head
const NOSE = [-.03, -.02, .18];
function sleeper(kit) {
  const { mix } = kit, S = 1.17, k = { ...kit, add: (g, { at = [0, 0, 0], scale = 1, color, ...o }) => kit.add(g, { ...o, at: at.map(v => v * S), scale: [0, 1, 2].map(i => (scale[i] ?? scale) * S), color: typeof color === 'function' ? (x, y, z, ...n) => color(x / S, y / S, z / S, ...n) : color }) };
  const { lock } = furrier(k), M = { part: 'motion', surface: 'fur' };
  k.add(k.ball(.125, 10, 7), { ...M, scale: [1.08, .94, .92], color: (x, y, z) => mix('#8b9be4', '#ffffff', wave(-.12, .05, y)) });
  // face: one soft blue mask, a muzzle, shut eyes, cheeks
  k.add(k.ball(.09, 10, 6), { ...M, at: [0, -.008, .062], scale: [1.14, .92, .84], color: (x, y, z) => mix(mix('#2f74d8', '#86ccff', wave(-.07, .05, y)), '#ff8fb8', .85 * wave(.036, .008, Math.hypot(Math.abs(x) - .07, y + .03))) });
  k.add(k.ball(.045, 7, 4), { ...M, at: [0, -.04, .12], scale: [1.2, .72, .66], color: (x, y) => mix('#7fc0f4', '#dcf4ff', wave(-.06, -.02, y)) });
  k.add(k.ball(.021, 5, 4), { ...M, at: [0, -.012, .15], scale: [1.3, .75, .7], color: '#1b1c54' });
  for (const s of [1, -1]) {
    k.add(k.tube([[s * .078, .026, .108], [s * .06, .004, .128], [s * .038, .004, .134], [s * .022, .024, .13]], .0115, 4, 3), { ...M, color: '#141040' });
    k.add(k.tube([[s * .085, .075, 0], [s * .125, .112, .006], [s * .135, .165, .012], [s * .112, .2, .018]], u => .032 * (1 - u) ** .6 + .002, 4, 5), { ...M, color: (x, y) => mix('#1c5fd0', '#c9f6ff', wave(.08, .19, y)) });
    for (let i = 0; i < 2; i++) { const a = [0, -.7][i]; lock([s * Math.cos(a) * .1, Math.sin(a) * .1, .035], [s * Math.cos(a), Math.sin(a) - .25, -.1], [0, .2, 1], .11, .052, { ...M, rows: 2, drop: .25 }); }
  }
  k.add(k.turn([[0, -.001], [.01, 0], [0, .024]], 4), { ...M, at: [.024, -.062, .142], color: '#fffbe6' });
  for (const [x, l, r] of [[-.03, .07, -.7], [.006, .1, .1], [.04, .07, .8]]) lock([x, .1, .02], [r, 1, .25], [0, 0, 1], l, .04, { ...M, rows: 2, drop: .35 });
  // the bubble
  k.add(k.ball(.037, 6, 5), { part: 'motion', surface: 'ice', at: [-.05, -.035, .178], color: (x, y, z, nx, ny) => mix('#59c4ff', '#f4feff', wave(-.3, .9, ny * .8 - nx * .5)) });
}

export default {
  id: 'sg_yeti_mantle', name: "Mantle of the Bigger Yeti", base: 'mail_shoulders', slot: 'shoulders', cls: 'wrangler',
  note: 'The smaller yeti is asleep. You are the bigger one now.',
  sky: 'ocean',
  icon(K) {
    const { path, face, line, oval, repeat, star, group, mirror } = K;
    const lock = (x, y, a, l, w, c = '#ffffff') => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M' + -w + ' -4Q' + (-w - 1.5) + ' ' + l * .5 + ' 0 ' + l + 'Q' + (w + 1.5) + ' ' + l * .5 + ' ' + w + ' -4Z', c, 2) + face('M' + -w * .75 + ' -4Q' + -w * .75 + ' ' + l * .4 + ' 0 ' + l * .72 + 'Q-1 ' + l * .3 + ' 0 -4Z', '#a9b9f3'));
    const rope = d => line(d, K.ink, 6.4) + line(d, '#ffb52e', 3.6);
    const toggle = (x, y, a) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-4.6 -2Q-5 9 1 17Q6 8 4.6 -2Z', 'azure', 2) + path('M-5 -9H5V-1H-5Z', 'gold', 2));
    return group('translate(4.5 7.5) scale(.9)', path('M27 53Q7 46 6 27Q5 14 13 4Q13 20 21 27Q32 34 42 41Z', 'azure', 3) + face('M13 8Q9 18 10 28Q12 40 24 47Q15 36 13 26Q11 17 13 8Z', '#e8fdff') + line('M8 25Q13 27 16 22M12 38Q19 38 21 29M21 47Q28 44 30 35', '#173a9c', 2) +
      // the far side of the collar and the dark inside it
      path('M22 52Q24 37 43 37Q62 37 64 52Q60 64 43 74Q26 64 22 52Z', '#dfe6ff', 2.6) + face('M27 53Q30 44 43 44Q56 44 59 53Q54 62 43 71Q32 62 27 53Z', '#23265c') +
      // fur, hem first
      repeat(7, i => lock([13, 24, 34, 43, 53, 65, 80][i], [70, 74, 75, 73, 75, 74, 70][i], [24, 12, 4, 0, -4, -12, -24][i], i === 3 ? 0 : 21, 6.6, '#dbe4ff')) +
      path('M22 50Q8 53 7 70Q18 80 38 78Q43 76 42 70Q30 62 25 51Z', '#ffffff', 2.6) + path('M63 50Q85 48 92 68Q82 80 50 78Q43 76 44 70Q56 62 61 51Z', '#ffffff', 2.6) +
      repeat(4, i => lock([14, 24, 33, 22][i], [62, 68, 72, 57][i], [22, 10, 0, 6][i], 14, 5)) + repeat(3, i => lock([88, 80, 58][i], [62, 70, 73][i], [-26, -14, 0][i], 14, 5)) +
      rope('M31 70Q43 77 56 70') + toggle(40, 74, 8) + toggle(49, 73, -14) +
      // the sleeper, arm down the front
      line('M80 58Q75 72 66 77', K.ink, 13.5) + line('M80 58Q75 72 66 77', '#ffffff', 9) + group('translate(63 80) rotate(42)', path('M5 -5Q13 -7 13.5 -1Q13 6 5 6Z', '#ff3a2c', 2.2) + path('M-7.5 -7Q-10 11 0 12Q10 11 7.5 -7Z', '#ff3a2c', 2.2) + line('M-4 0Q-4.5 6 -1.5 8', '#ffb09a', 2)) + group('translate(67.5 75) rotate(42)', path('M-7.5 -3H7.5V3H-7.5Z', '#fff1e0', 2)) +
      group('translate(70 37) rotate(12)', path('M-15 -13Q-26 -17 -22 -32Q-17 -24 -6 -19Z', 'azure', 2.4) + path('M15 -13Q26 -17 22 -32Q17 -24 6 -19Z', 'azure', 2.4) +
        path('M-20 12-29 11-23 3-29-3-21-7Q-17-21 0-22Q17-21 21-7L29-3 23 3 29 11 20 12Q14 22 0 22Q-14 22 -20 12Z', '#ffffff', 2.8) +
        path('M-17 3Q-17 -10 -6 -9L0 -5 6 -9Q17 -10 17 3Q15 17 0 17Q-15 17 -17 3Z', '#5fb6fb', 2) + oval(0, 9.5, 8.5, 5.5, '#d8f3ff', 0) + oval(-12, 7.5, 3.6, 2.6, '#ff8fb8', 0) + oval(12, 7.5, 3.6, 2.6, '#ff8fb8', 0) +
        line('M-13 0Q-8.5 5.5 -4 0M13 0Q8.5 5.5 4 0', K.ink, 3) + oval(0, 5.5, 3.6, 2.4, '#1b1c54', 0) + face('M2 12H5.5L3.7 16Z', '#ffffff') +
        path('M-6 -20Q-7 -28 -12 -29Q-1 -32 2 -24Q5 -29 10 -28Q6 -25 7 -19Z', '#ffffff', 2)) +
      oval(58, 50, 6.2, 6.2, '#8fe6ff', 2) + face('M54.5 49Q55 46 58 45.4Q57 47.5 56 50Z', '#ffffff') + star(38, 14, .9)) + star(91, 82, .6);
  },
  wear: [
    { on: 'chest', build(k) { mantle(k); return {}; } },
    { on: 'upperarm_L', build(k) { sleeve(k); return {}; } },
    { on: 'chest', at: [.385, .415, .075], build(k) { sleeper(k); const HOME = new k.THREE.Vector3(); return { pivot: [0, -.1, 0], animate({ t, walk, hit, power, pivot, home }) {
      const b = Math.sin(t * 1.5), up = hit * .9;
      pivot.rotation.set(.12 + .05 * b - up * .25, .12, -.3 + .045 * Math.sin(t * .75) + walk * .05 * Math.sin(t * 9) + power * .16);
      pivot.scale.set(1 + .015 * b, 1 + .035 * b + up * .08, 1 + .015 * b);
      const u = t / 4.2 % 1, s = Math.max(.001, (.55 + .6 * wave(0, .82, u)) * (u > .9 ? 0 : 1) * (1 - hit)), m = pivot.children[1];      // the bubble (the ice) fills from the nose, and pops
      if (m) { m.scale.setScalar(s); m.position.set(...NOSE).multiplyScalar(1 - s).sub(HOME.set(...home)); }
    } }; } },
  ],
};
