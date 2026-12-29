// Greenfly Proboscis: Aphid Prime's head on a rose stem, with its drinking straw for a blade. The bead of honeydew at the tip is
// slurped down the straw on a hit, goes through the head, and the drop at the pommel swells.
const EYE = [.074, .183, 0], CUP = -.112, HANG = .05, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The middle line of the straw, 0 at the snout, 1 at the lip: x and y. And its half width there, without the joints.
const mid = s => [-.004 + .034 * Math.sin(s * 2.7) - .062 * s * s, .222 + .43 * s], fat = s => .061 - .02 * s;
const JOINTS = [0, .2, .4, .6, .8];

function build(k) {
  const T = k.THREE, mix = k.mix;
  // rows of points as one smooth skin; paint(row, column) colours each face, or each corner when it returns a function
  const skin = (rows, paint, o = {}, closed = true) => {
    const n = rows[0].length, g = new T.BufferGeometry(), idx = [], cols = [], m = closed ? n : n - 1;
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m; j++) {
      const a = [i, j], b = [i, (j + 1) % n], c = [i + 1, j], d = [i + 1, (j + 1) % n], col = paint(i, j);
      for (const [r, q] of [a, b, d, a, d, c]) { idx.push(r * n + q); cols.push(typeof col === 'function' ? col(r, q) : col); }
    }
    let vol = 0; const P = rows.flat(); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [P[idx[i]], P[idx[i + 1]], P[idx[i + 2]]], o = P[0]; vol += (a[0] - o[0]) * ((b[1] - o[1]) * (c[2] - o[2]) - (b[2] - o[2]) * (c[1] - o[1])) - (a[1] - o[1]) * ((b[0] - o[0]) * (c[2] - o[2]) - (b[2] - o[2]) * (c[0] - o[0])) + (a[2] - o[2]) * ((b[0] - o[0]) * (c[1] - o[1]) - (b[1] - o[1]) * (c[0] - o[0])); }
    if (closed && vol < 0) for (let i = 0; i < idx.length; i += 3) { [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; [cols[i + 1], cols[i + 2]] = [cols[i + 2], cols[i + 1]]; }      // always outside out
    g.setIndex(idx); g.computeVertexNormals(); let at = 0; k.add(g, { ...o, color: () => cols[at++] });
  };
  const SHELL = { surface: 'glass' }, LEAF = { surface: 'leaf' };

  // ---- the straw: five cups, each standing in the one below, with a candy stripe wound round it
  const N = 12, rows = [], info = [], put = (s, r, kind, slant = 0) => {
    const [x, y] = mid(s);
    rows.push(Array.from({ length: N }, (_, j) => {
      const a = -(j / N) * Math.PI * 2 - s * 4.4, up = (1 - Math.sin(a)) / 2, h = slant * up, thin = 1 - .86 * (slant ? up ** 2.2 : 0);      // the lip is cut on the slant, low side to the front
      return [x + Math.cos(a) * r * 1.12 * thin - h * .16, y + h, Math.sin(a) * r * .95 * (slant ? .5 + .5 * thin : 1)];
    })); info.push([s, kind]);
  };
  for (const [n, s] of JOINTS.entries()) {
    const r = fat(s), e = s + .2;
    if (n) put(s + .004, r * .8, 'cup');
    else put(0, r * 1.05, 'cup');
    put(s + .07, r * .9, 'cup'); put(s + .135, r * 1.02, 'cup');
    if (n < 4) { put(e - .028, r * 1.16, 'gold'); put(e - .008, r * 1.24, 'gold'); put(e + .002, r * 1.12, 'in'); }
  }
  put(.955, .0385, 'cup', .06); put(1, .036, 'lip', .13); put(1.002, .029, 'honey', .118);
  const stripe = (i, j) => { const [s, kind] = info[i];
    return (r, q) => { const [x, y, z] = rows[r][q], l = (x - mid(info[r][0])[0]) / .06, shine = Math.max(0, 1 - Math.abs(l + .38) * 3.2) * .55, dark = kind === 'in' ? .6 : r === i && kind === 'cup' && JOINTS.some(q => q && Math.abs(q + .004 - s) < .001) ? .42 : 0;
      if (kind === 'gold') return mix(mix('#ff9d0a', '#fff2a0', (r - i) * .8), '#ffffff', shine * .5);
      if (kind === 'lip') return '#fff6b8';
      const base = j % 4 < 2 ? mix('#008f63', '#10c04e', s) : mix('#b4f61e', '#eaff5c', s); return mix(mix(base, '#e4ff9a', shine), '#004a4a', dark); }; };
  skin(rows, stripe, SHELL);
  { const r = rows.length - 1, c = rows[r].reduce((a, p) => a.map((v, i) => v + p[i] / N), [0, 0, 0]); c[2] += .012; skin([rows[r], rows[r].map(() => c)], () => (a, q) => a ? '#fff0a0' : '#ffae12', SHELL); }
  // the edge: a wavy fin down both sides, a point at every joint
  for (const d of [1, -1]) {
    const fin = [];
    for (const s of [0, .2, .4, .6]) { const w = 1 - s * .35; fin.push([s + .03, .004], [s + .09, .013 * w], [s + .15, .03 * w], [s + .215, .05 * w], [s + .222, .008]); }
    const line = fin.map(([s, out], i) => { const c = Math.min(s, 1), [x, y] = mid(c), r = fat(c) * 1.02, up = i % 5 === 3 ? .034 : 0; return [[x + d * r * .6, y, .014], [x + d * (r + out), y + up, 0], [x + d * r * .6, y, -.014]]; });
    skin(d > 0 ? line : line.map(r => [...r].reverse()), i => (r, q) => q === 1 ? (r % 5 === 3 ? '#f2ff7a' : '#a8ec2a') : '#00a45c', SHELL, false);
  }

  // ---- the head
  const jade = (x, y, z, nx, ny, nz) => mix(mix('#2cae44', '#b8f43c', wave(.1, .21, y)), '#f2ffb0', Math.max(0, ny) * .35);
  k.add(k.turn([[.02, .088], [.05, .096], [.074, .118], [.084, .148], [.08, .178], [.068, .205], [.062, .222], [.066, .232], [.06, .242], [.044, .244]], 14), { ...SHELL, scale: [1, 1, .92], color: (x, y, z, nx, ny, nz) => y > .223 ? mix('#ff8f0a', '#fff0a0', (y - .223) * 50) : jade(x, y, z, nx, ny, nz) });
  for (const f of [1, -1]) {
    k.add(k.tube([[-.034, .129, .071], [-.018, .142, .077], [0, .146, .079], [.018, .142, .077], [.034, .129, .071]], u => .0055 + .002 * Math.sin(u * Math.PI), 6, 5), { ...SHELL, scale: [1, 1, f], color: '#0c3a34' });
    for (const s of [1, -1]) k.add(k.ball(.014, 7, 5), { ...SHELL, at: [.05 * s, .128, .058 * f], scale: [1.2, .8, .6], color: '#ff7aa0' });
  }
  // compound eyes: cut like rubies, with the dark spot that always looks at you
  for (const s of [1, -1]) {
    const g = new T.IcosahedronGeometry(.06, 2); g.deleteAttribute('normal'); g.computeVertexNormals(); const p = g.attributes.position; let n = 0;
    k.add(g, { ...SHELL, at: [EYE[0] * s, EYE[1], 0], scale: [1, 1.06, 1.3], color: () => {
      const i = Math.floor(n++ / 3) * 3, c = [0, 1, 2].reduce((a, q) => [a[0] + p.getX(i + q) * s, a[1] + p.getY(i + q), a[2] + Math.abs(p.getZ(i + q))], [0, 0, 0]).map(v => v / .18);
      const spot = Math.hypot(c[0] + .12, c[1] + .12), hot = Math.hypot(c[0] * s + .34, c[1] - .3);
      if (c[2] > .6 && hot < .22) return '#ffffff'; if (c[2] > .6 && spot < .34) return '#4a0024';
      return mix(mix('#d4003c', '#ff2f4e', c[1] * .7 + .6), '#ff9a6a', Math.max(0, .15 - c[1]) * .7 + (i * 7 % 5) * .05);
    } });
  }

  // ---- rose stem, thorns, the sepals that hold the head, and the cup that holds the drop
  const stem = []; for (let i = 0; i <= 10; i++) stem.push([[.0245, .0225, .0215, .023, .027, .0235][i % 5 === 0 ? 4 : i % 5], -.112 + i * .0212]);
  k.add(k.turn(stem, 8), { ...LEAF, color: (x, y, z) => mix(mix('#c02a58', '#5fc83a', wave(-.11, -.02, y)), '#dcff8a', Math.max(0, Math.hypot(x, z) - .0225) * 160) });
  for (const [y, s] of [[-.096, 1], [.082, -1], [-.07, -1]]) k.add(k.plate([[0, -.016], [.014, -.006], [.03, .02], [.008, .012], [0, .018]], .016, .006), { ...LEAF, at: [.019 * s, y, 0], scale: [s, 1, 1], color: x => mix('#d8245c', '#ffb0b8', (Math.abs(x) - .02) * 36) });
  // a leaf: root at [r, y], going out and along; petals round the haft
  const leaves = (n, turn, path, w, inner, tip) => { for (let q = 0; q < n; q++) {
    const a = turn + q / n * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
    const line = path.map(([r, y], i) => { const h = w[i]; return [[-h, 0], [0, .008], [h, 0], [0, -.004]].map(([side, lift]) => { const R = r + lift; return [sa * R + ca * side, y, ca * R - sa * side]; }); });
    skin(path[0][1] < path[path.length - 1][1] ? line : line.map(r => [...r].reverse()), i => (r, c) => mix(mix(inner, tip, r / (path.length - 1)), '#f6ffb0', c === 1 && r < path.length - 1 ? .5 : 0), LEAF);
  } };
  leaves(6, .52, [[.022, .078], [.058, .086], [.086, .108], [.106, .136]], [.014, .024, .018, .001], '#1f9c46', '#9af04a');
  leaves(5, 0, [[.02, CUP + .012], [.05, CUP - .004], [.068, CUP - .04], [.088, CUP - .078]], [.012, .03, .024, .001], '#159048', '#9af23c');

  // ---- moving: 0 the drop
  k.add(k.turn([[0, -.292], [.028, -.287], [.05, -.27], [.063, -.243], [.066, -.214], [.058, -.183], [.042, -.155], [.024, -.13], [.012, -.108]], 12), { part: 'motion', glow: .45, color: (x, y, z, nx, ny, nz) => {
    const rim = Math.max(0, 1 - Math.abs(nz)) * .35; return mix(mix('#ffd83a', '#ff8a00', wave(-.17, -.285, y) * .8 + rim), '#c04a00', Math.max(0, rim - .2)); } });
  for (const f of [1, -1]) k.add(k.turn([[.017, 0], [0, .004]], 7), { part: 'motion', glow: .45, at: [-.027, -.198, f * .0545], rot: [f * 82, 0, 32], scale: [.8, 1, 1.35], color: '#fffdf0' });
  // 1 the bead that is on its way down
  k.add(k.turn([[0, -1], [.5, -.84], [.86, -.5], [1, -.05], [.92, .4], [.62, .78], [0, 1]], 12), { part: 'motion', glow: .6, at: mid(1).concat(0).map((v, i) => v + [0, .03, .028][i]), scale: .04, color: (x, y, z, nx, ny) => mix('#ff9a08', '#ffe24a', ny * .5 + .55) });
  for (const f of [1, -1]) k.add(k.turn([[.011, 0], [0, .003]], 7), { part: 'motion', glow: .6, at: mid(1).concat(0).map((v, i) => v + [-.016, .044, .028 + f * .0325][i]), rot: [f * 74, 0, 40], scale: [.8, 1, 1.3], color: '#fffdf0' });
  // 2 the wings, veined like leaves
  const WING = { part: 'motion', glow: .2 };
  const wing = (s, root, ang, len, wide, veins) => {
    const ca = Math.cos(ang), sa = Math.sin(ang), half = [0, .45, 1], list = [], vein = [];
    for (let i = 0; i <= veins; i++) for (const e of i < veins ? [0, .2] : [0]) { list.push((i + e) / veins); vein.push(e === 0); }
    const at = (u, v) => { const U = Math.min(1, u + Math.abs(v) * .13 * (1 - u)), w = wide * Math.sin(Math.PI * Math.min(1, .1 + U * .9) ** .8) ** .75 + .003, X = U * len, Y = v * w; return [s * (root[0] + X * ca - Y * sa), root[1] + X * sa + Y * ca, -.05 * U * U - Y * .55]; };
    for (const f of [1, -1]) {
      const r = list.map((u, i) => { const o = [-1, -.45, 0, .45, 1].map(v => { const p = at(u, v * (vein[i] && Math.abs(v) === 1 ? 1.12 : 1)); p[2] += f * (v === 0 ? .007 : Math.abs(v) < 1 ? .0045 : 0); return p; }); return f * s > 0 ? o : o.reverse(); });
      skin(r, i => vein[i] && i < list.length - 1 ? '#0fae7a' : (row, c) => mix(mix('#d8fff0', '#8af0e0', row / list.length), '#ff9ed0', c === 0 || c === 4 ? .55 : 0), WING, false);
    }
  };
  for (const s of [1, -1]) { wing(s, [.05, .135], .3, .205, .058, 5); wing(s, [.045, .112], -.3, .145, .04, 3); }
  // 3 the lids and the feelers, on one hinge through both eyes
  const FACE = { surface: 'glass', part: 'motion' };
  for (const s of [1, -1]) {
    const A = 12, lid = [[.02, 1.13], [.5, 1.13], [.95, 1.13], [1.32, 1.16], [1.42, 1.2], [1.5, 1.02]].map(([th, q]) => Array.from({ length: A }, (_, j) => { const a = -j / A * Math.PI * 2, x = Math.sin(th) * Math.cos(a) * .06 * q, y = Math.cos(th) * .0636 * q, z = Math.sin(th) * Math.sin(a) * .078 * q, c = Math.cos(.44 * s), n = Math.sin(.44 * s); return [EYE[0] * s + x * c - y * n * .9, EYE[1] + x * n + y * c, z]; }));
    skin(lid, i => i > 2 ? '#eaff7a' : mix('#d4ff5a', '#35c04a', i / 3), FACE);
    k.add(k.tube([[.075 * s, .235, 0], [.095 * s, .285, .012], [.128 * s, .335, .02], [.172 * s, .358, .016], [.2 * s, .33, .004], [.186 * s, .302, -.004]], u => .0125 - .004 * u, 13, 6), { ...FACE, color: (x, y) => mix('#28b84e', '#e6ff6a', (Math.abs(x) - .08) * 9) });
    k.add(k.ball(.021, 8, 6), { ...FACE, at: [.18 * s, .297, -.005], color: (x, y, z, nx, ny) => mix('#e0104a', '#ff9aa8', ny * .6 + .4) });
  }

  return { pivot: [0, EYE[1], 0], animate({ t, walk, hit, cast, pivot }) {
    // on a belt it hangs with a wing in front and one behind, so none goes through the leg
    const body = pivot.parent?.children[0], hung = /hip/.test(pivot.parent?.parent?.name || ''); if (body) { body.rotation.y = pivot.rotation.y = hung ? -Math.PI / 2 : 0; body.position.x = pivot.position.x = hung ? HANG : 0; }
    const [drop, bead, wings, face] = pivot.children, Q = pivot.position.y, was = pivot.userData;
    // the slurp: down as the blow lands and after it; over and over in a cast; a sip now and then
    if (hit > (was.hit || 0)) was.down = false; else if (hit < was.hit) was.down = true; was.hit = hit;
    let go = 0; const sip = t % 6.5 / 1.1;
    if (hit > .001) go = was.down ? 1 - hit * .5 : hit * .5; else if (cast > .2) go = t * 1.5 % 1; else if (sip < 1) go = sip;
    if (go > .7 || was.end > t) was.end = t;      // the last swallow: the drop goes down again from here
    const busy = Math.max(hit, cast), s = 1 - go * 1.05, thin = 1 - .75 * wave(.84, .97, go), on = Math.max(0, s), [x, y] = mid(on), full = wave(0, .16, go), born = go ? 1 : hit || cast ? 1 : wave(1.1, 3, t % 6.5), r = fat(on);
    const X = full * r * 1.6 * thin + (1 - full) * .029 * born, Y = full * .055 + (1 - full) * .034 * born, Z = full * r * 1.5 * thin + (1 - full) * .029 * born, home = [mid(1)[0], mid(1)[1] + .03, .028];
    const scale = [X, Y, Z].map(v => Math.max(.001, v) / .04); bead.scale.set(...scale);
    const to = [x, y + (1 - full) * .03, (1 - full) * .028];
    bead.position.set(to[0] - home[0] * scale[0], to[1] - Q - (home[1]) * scale[1], to[2] - home[2] * scale[2]);
    const gulp = go > .7 ? wave(.72, .96, go) : Math.exp(-(t - (was.end ?? -9)) * 2.2), big = 1 + gulp * .3 + busy * .08 + .025 * Math.sin(t * 2.2);
    drop.scale.set(big, 1 + (big - 1) * .55 + .02 * Math.sin(t * 2.2 + 1), big); drop.position.set(0, (CUP) * (1 - drop.scale.y) - Q, 0);
    // wings: a shiver, and a proper buzz when there is work
    const buzz = Math.max(busy, wave(.75, 1, Math.sin(t * .8 + 1))); wings.scale.set(1, 1 + .12 * buzz * Math.sin(t * 47), 1 + .9 * buzz * Math.sin(t * 47)); wings.position.set(0, -.125 * (wings.scale.y - 1) - Q, 0);
    // it glares; the feelers twitch
    const beat = t % 3.7, blink = Math.max(0, 1 - Math.abs(beat - .15) / .12), tw = wave(.55, .95, Math.sin(t * 1.3)) * Math.sin(t * 17) * .07;
    face.rotation.set(-.2 + .08 * Math.sin(t * 1.7) + tw - busy * .16 + walk * .06 * Math.sin(t * 9), 0, 0); face.position.set(0, -.022 * blink + .008 + .01 * busy, 0).sub(new T.Vector3(0, Q, 0).applyEuler(face.rotation));
  } };
}

export default {
  id: 'sg_aphid_dagger', name: 'Greenfly Proboscis', base: 'dagger', slot: 'main_hand', cls: 'shoplifter',
  note: 'It drank the bucket. It has asked about the pond.',
  hold: { turn: 12, tilt: 0 }, sky: 'orchid',
  icon: K => {
    const { path, face, line, oval, star, repeat, mirror, group } = K;
    // the straw, from the snout up: [y, half width at the foot, half width at the rim]
    const cups = [[44, 10.5, 14], [31, 9.5, 12.6], [18.5, 8.4, 11.2]];
    return group('translate(2.5 .5) translate(50 50) rotate(38) scale(.72) translate(-50 -42)',
      // wings and feelers
      mirror(path('M44 64Q30 70 17 80Q12 71 22 64Q34 57 44 60Z', '#a8f4e0', 3) + path('M42 60Q22 65 3 56Q2 45 16 42Q32 40 44 52Z', '#d6fff2', 3) + line('M41 56 Q24 53 6 54 M31 42 27 54 31 62 M20 43 16 54 20 61 M30 62 26 69', '#10b482', 2.2) +
        line('M41 40Q38 22 27 22Q19 23 21 32', '#140c1f', 7) + line('M41 40Q38 22 27 22Q19 23 21 32', '#a4ee2c', 3.4) + oval(21, 33, 4.6, 4.6, '#ff5078', 2.2)) +
      // the drop in its leaf cup, and the stem
      path('M50 82Q66 99 64 109Q61 121 50 121Q39 121 36 109Q34 99 50 82Z', '#ffb014', 3.2) + face('M50 119.4Q61 119 62.4 109Q63 105 59 98Q58 113 38.4 111Q41 119 50 119.4Z', '#f07a08') + oval(44.5, 105, 2.8, 4.6, '#fffbe0', 0) +
      path('M45 66H55V88H45Z', '#58c83a', 2.8) + face('M46.4 68H49.4V86H46.4Z', '#c4f860') + mirror(path('M45.4 80 38 74 45.4 73Z', '#ff5a80', 2)) + path('M42 86H58L68 99 57 96 50 107 43 96 32 99Z', '#2cb84a', 2.6) + face('M44 87.6H50V102L44.6 94 37 96Z', '#90ee3e') +
      // the straw: a wavy edge, three cups and the cut tip with the honeydew in it
      cups.map(([y, a, b]) => path(`M${50 - a} ${y}L${50 - b} ${y - 6} ${50 - b - 7} ${y - 17} ${50 - b + 2} ${y - 13}H${50 + b - 2}L${50 + b + 7} ${y - 17} ${50 + b} ${y - 6} ${50 + a} ${y}Z`, '#c8f836', 2.8)).join('') +
      path('M42 7Q40 -6 45 -17 50 -27 56 -34 60 -20 59 -8L58 7Z', '#0cae5c', 3) + face('M43.6 6Q42 -4 45 -12L52 6Z', '#c8f836') + path('M46 -5Q43 -14 54 -29Q58 -16 54 -7Q50 -1 46 -5Z', '#ffc21c', 1.8, '#fff6c0') + face('M47.6 -8Q47 -14 52.6 -22Q50 -13 50.4 -6Z', '#fff2a0') +
      cups.map(([y, a, b]) => path(`M${50 - a} ${y}L${50 - b} ${y - 12}H${50 + b}L${50 + a} ${y}Z`, '#0a9c58', 1.8) + face(`M${50 - a + 1} ${y - 1}L${50 - b + 1.6} ${y - 11}H${50 - b * .45}L${50 - a * .05} ${y - 1}Z M${50 + a * .5} ${y - 1}L${50 + b * .12} ${y - 11}H${50 + b * .62}L${50 + a - 1} ${y - 3}Z`, '#d2fa3c') + path(`M${50 - b - 1} ${y - 14.4}H${50 + b + 1}V${y - 11}H${50 - b - 1}Z`, '#ffc02a', 1.6)).join('') +
      // the face
      path('M50 41Q70 41 69 57Q67 73 50 74Q33 73 31 57Q30 41 50 41Z', '#5fd038', 3.2) + face('M50 43Q61 43 64 48Q50 56 36 48Q39 43 50 43Z', '#c6f94a') + line('M43.5 70Q50 63 56.5 70', '#140c1f', 3) + mirror(oval(39.5, 69, 3, 2.2, '#ff7aa0', 0)) +
      mirror(oval(33.5, 55, 11.6, 11.6, '#ff2448', 3) + face('M23.6 57Q25 65.4 33 65.4Q42 65 43.6 57Q38 62 33 61.6Q27 61.6 23.6 57Z', '#b00038') + oval(37, 57, 4.2, 4.6, '#3c0420', 0) + path('M20 50Q24 40 34 40Q44 42 47.4 55.6L43 57Q34 48.6 20.6 53.4Z', '#b4f22e', 2.8) + face('M24 48Q28 42.4 34 42.6Q39 43.6 42 48Q34 43.8 24 48Z', '#efff9c')) +
      oval(31, 54.4, 1.9, 1.9, '#fff', 0) + oval(64.4, 54.4, 1.9, 1.9, '#fff', 0)) +
      star(17, 26, .7) + star(82, 72, .6);
  },
  build,
};
