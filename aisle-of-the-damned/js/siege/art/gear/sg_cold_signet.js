// Count Coldcut's own seal: a slab of the Freezer set in silver, held at its corners by four little meat hooks, and frozen into it,
// lying in state, the family crest: a ham with a crown on. The ham is still cold: it shivers, and jumps at a blow.
// The ring is made standing up (hole along Z, stone up +Y, its middle at the origin) and then put on the back of the fist by SEAT.
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FIST = [0, -.055], DOWN = 20 * D, OUT = .064;      // the haft's line; the stone points this far below the back of the hand; the ring's middle stands this far from the haft
const GLOVES = /^sg_(flash_mitts|dark_gloves|granny_gloves)#/, HAM = [.002, .062, -.002];

function bench(k) {
  const T = k.THREE, n = new T.Vector3(Math.cos(DOWN), -Math.sin(DOWN), 0);
  const seat = new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), n, new T.Vector3(Math.sin(DOWN), Math.cos(DOWN), 0)).setPosition(n.x * OUT, FIST[1] + n.y * OUT, 0);
  // k.add for the standing ring: placed and painted there, then seated on the fist
  const put = (geo, { color, at = [0, 0, 0], rot = [0, 0, 0], scale = 1, flat, ...rest }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (flat) g.deleteAttribute('normal'); if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(v => v * D))), new T.Vector3(...[scale].flat(), ...(Array.isArray(scale) ? [] : [scale, scale]))));
    const P = g.attributes.position, N = g.attributes.normal, C = []; for (let i = 0; i < P.count; i++) C.push(new T.Color(typeof color === 'function' ? color(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : color));
    let i = 0; k.add(g.applyMatrix4(seat), { ...rest, color: () => C[i++] });
  };
  // rings of points sewn into a skin, always facing out; loop: the last ring joins the first
  const skin = (rows, { loop = false, cap = false } = {}) => {
    const m = rows[0].length, P = rows.flat(), ix = [], R = rows.length;
    for (let j = 0; j < (loop ? R : R - 1); j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = (j + 1) % R * m + i, d = (j + 1) % R * m + (i + 1) % m; ix.push(a, b, c, b, d, c); }
    if (cap) { const top = rows[R - 1], q = P.length; P.push([0, 1, 2].map(v => top.reduce((s, p) => s + p[v] / m, 0))); for (let i = 0; i < m; i++) ix.push((R - 1) * m + i, (R - 1) * m + (i + 1) % m, q); }
    const O = P.reduce((s, p) => s.map((v, i) => v + p[i] / P.length), [0, 0, 0]); let vol = 0;
    for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [0, 1, 2].map(v => P[ix[i + v]].map((q, w) => q - O[w])); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    if (vol < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  return { put, skin, seat };
}
// on a hand it lies as it was seated, further out if there is a big glove under it; by itself (shop window, bag) the ring stands up
// and leans back to show its stone
function pose(k, seat, pivot, lean = 38, turn = -16) {
  const node = pivot.parent; if (!node) return; const T = k.THREE, hand = node.parent?.parent, worn = /^hand_/.test(hand?.name || ''); if (node.userData.worn === worn) return; node.userData.worn = worn;
  if (!worn) { node.quaternion.setFromEuler(new T.Euler(lean * D, turn * D, 0)).multiply(new T.Quaternion().setFromRotationMatrix(seat).invert()); return; }
  const glove = hand.children.some(h => h.children.some(n => GLOVES.test(n.name))); node.quaternion.identity(); node.position.set(0, 1, 0).transformDirection(seat).multiplyScalar(!glove ? 0 : hand.children.some(h => h.children.some(n => /^sg_dark_gloves/.test(n.name))) ? .028 : .015);
}

function build(k) {
  const { put, skin, seat } = bench(k), { mix } = k, SILVER = { surface: 'iron' }, ICE = { surface: 'ice', glow: .42 }, HERE = { part: 'motion', glow: .28 };
  const silver = (u, ny = 0) => mix(mix('#3c4a72', '#b9cbe8', wave(0, .6, u)), '#ffffff', wave(.55, 1, u) * .9 + ny * .2);

  // ---- the band: thin under the finger, broad shoulders, a groove down the middle
  const N = 18, band = Array.from({ length: N }, (_, i) => {
    const a = i / N * 2 * Math.PI, up = (1 - Math.cos(a)) / 2, w = .008 + .012 * wave(.2, .9, up), t = .0035 + .0035 * wave(.3, 1, up), S = Math.sin(a), C = -Math.cos(a), p = (r, z) => [S * (.034 + r), C * (.03 + r), z];
    return [p(-t, -w * .8), p(t * .4, -w), p(t * 1.2, -w * .62), p(t * .5, 0), p(t * 1.2, w * .62), p(t * .4, w), p(-t, w * .8)];
  });
  put(skin(band, { loop: true }), { ...SILVER, color: (x, y, z, nx, ny, nz) => { const r = Math.hypot(x / .034, y / .03), e = Math.abs(z) / (.008 + .012 * wave(.2, .9, (y / .03 + 1) / 2)); return r < .98 ? '#27325a' : mix(silver(.35 + .65 * wave(.3, .65, e), ny), '#8fe6ff', .5 * wave(0, .03, y) * wave(.4, 1, e)); } });

  // ---- the setting: a square cup, red enamel in the Count's colours under a bright lip
  const sq = (h, y, c = .62, dy = 0) => [[1, -c], [1, c], [c, 1], [-c, 1], [-1, c], [-1, -c], [-c, -1], [c, -1]].map(([x, z], i) => [x * h, y + dy * (i % 2), z * h * .94]);
  put(skin([sq(.0005, .013), sq(.02, .0145), sq(.034, .027), sq(.0385, .0285), sq(.0395, .034), sq(.036, .037), sq(.031, .033)]), { ...SILVER, flat: 1, color: (x, y, z, nx, ny) => y < .0275 ? mix('#5e0420', '#f0283c', wave(.015, .028, y)) : mix('#7c92c0', '#e4edfc', wave(.028, .036, y)) });

  // ---- the ice: a slab with knocked-off corners, blue in the heart, white along its edges
  const ice = (x, y, z, nx, ny) => ny > .8 ? mix('#1690ea', '#7fdcff', wave(.012, .042, Math.hypot(x, z))) : ny > .3 ? '#d4f6ff' : mix('#0c46bc', '#4cc8ff', wave(.03, .058, y));
  put(skin([sq(.031, .03), sq(.0355, .042, .6, .003), sq(.0345, .055, .58, -.002), sq(.029, .061, .5)], { cap: true }), { ...ICE, flat: 1, color: ice });
  // icicles off the lip
  for (const [x, z, h, r] of [[.031, .014, .03, .0065], [.034, -.012, .019, .0055], [-.033, .008, .025, .006], [-.029, -.018, .016, .005]])
    put(k.turn([[0, -h], [r, -.003], [r * .5, .004]], 5), { ...ICE, flat: 1, at: [x, .03, z], color: (a, y) => mix('#eefcff', '#3fb0f6', wave(.03 - h, .03, y)) });

  // ---- four meat hooks for claws
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const at = (r, y) => [sx * r * .74, y, sz * r * .7];
    put(k.tube([at(.041, .026), at(.05, .04), at(.0485, .056), at(.038, .066), at(.029, .061)], u => .0052 * (1 - u ** 3) + .0006, 5, 4), { ...SILVER, color: (x, y, z, nx, ny) => mix(mix('#2c3a68', '#8fa4d0', wave(.026, .058, y)), '#ffffff', .8 * wave(.35, .95, ny)) });
  }

  // ---- the crest: laid from corner to corner. Along its own Y: the bone below, the crown on the fat end
  const L = 58, crest = (g, o) => { const e = new k.THREE.Matrix4().makeRotationFromEuler(new k.THREE.Euler(-90 * D, 0, 0)).premultiply(new k.THREE.Matrix4().makeRotationY(-L * D)); g = g.clone().applyMatrix4(e); const c = o.color; const back = e.clone().invert(), v = new k.THREE.Vector3(); put(g, { ...HERE, ...o, at: HAM, color: typeof c === 'function' ? (x, y, z, nx, ny, nz) => { v.set(x - HAM[0], y - HAM[1], z - HAM[2]).applyMatrix4(back); return c(v.x, v.y, v.z, ny); } : c }); };
  const meat = (x, y, z, up) => y < -.0125 ? mix('#e8c4a0', '#fffaf0', .6 + up * .5) : mix(mix('#b82a58', '#ff7c96', .45 + up * .6), '#ffd8cc', .8 * wave(.8, 1, up));
  crest(k.turn([[.0075, -.0225], [.0125, -.0185], [.0155, -.0125], [.0158, -.012], [.021, .001], [.021, .012], [.012, .021], [0, .0225]], 9), { color: meat });
  crest(k.turn([[.0058, -.041], [.0048, -.02]], 5), { color: '#fff3d8' });
  for (const s of [1, -1]) crest(k.gem(.0095).translate(s * .0062, -.042, 0), { color: (x, y, z, up) => mix('#cfae84', '#fffdf2', .6 + up * .5) });
  // the crown
  const spikes = 5, wall = (r, y, b) => Array.from({ length: spikes * 2 }, (_, i) => { const a = i / spikes * Math.PI, tip = b && !(i % 2), q = tip ? r * 1.35 : r; return [Math.sin(a) * q, y + (tip ? .0165 : 0), Math.cos(a) * q]; });
  const gold = (x, y, z, up) => y < .0165 ? '#b0480a' : mix(mix('#ff9a08', '#ffd21e', .6 + up * .6), '#fff2a0', wave(.03, .038, y));
  crest(skin([wall(.0135, .0125), wall(.0172, .015), wall(.0165, .0225, 1), wall(.0135, .022, 1), wall(.011, .017)]), { flat: 1, color: gold });
  crest(k.gem(.006).translate(0, .0195, .0165), { color: '#ff2f4a' });

  const home = new k.THREE.Vector3(...HAM).applyMatrix4(seat), n = new k.THREE.Vector3(0, 1, 0).transformDirection(seat);
  return { pivot: home.toArray(), animate({ t, power, pivot }) {
    pose(k, seat, pivot);
    const cold = wave(.55, .8, Math.sin(t * 1.25)), shake = cold * (1 - power) * Math.sin(t * 46);      // a shiver every five seconds
    pivot.position.addScaledVector(n, .013 * power + .0012 * Math.abs(shake)); pivot.quaternion.setFromAxisAngle(n, .09 * shake + .5 * power * Math.sin(power * 5));
  } };
}

export default {
  id: 'sg_cold_signet', name: "Signet of the Cold Counter", base: 'ring', slot: 'ring', cls: 'shift_lead',
  note: 'The family ham. It was a king once, or beside one.',
  sky: 'ruby',
  icon: ({ path, face, line, oval, mirror, star, group }) =>
    group('translate(5.500 9) scale(.89)',
    // the band, the red cup
    path('M20 67A30 27 0 1 0 80 67A30 27 0 1 0 20 67Z M31 67A19 17 0 1 1 69 67A19 17 0 1 1 31 67Z', 'steel', 3) + face('M23 72Q29 91 50 91.500Q71 91 77 72Q69 84.500 50 85Q31 84.500 23 72Z', '#4a5c94') + face('M31.500 65Q34 51 50 51Q66 51 68.500 65Q63 56 50 56Q37 56 31.500 65Z', '#27325a') +
    path('M17 55H83L70 69H30Z', 'velvet', 2.8) +
    // the slab in its silver lip
    path('M9 42L22 56H78L91 42V50L79 63H21L9 50Z', 'steel', 2.8) +
    path('M10 27L23 42H77L90 27V43L78 57H22L10 43Z', 'azure', 2.8) + face('M12 32L23 45V55L12 43Z M77 45L88 32V42L77 55Z', '#1a55c8') + path('M27 11H73L90 27L77 43H23L10 27Z', '#8fe6ff', 2.4) + face('M29 14H71L84 26Q60 18 16 27Z', '#e8fbff') + line('M23 43H77', '#ffffff', 2.4) +
    path('M20 63L23.500 77L28 63Z M70 63L74 81L79 63Z', '#a8ecff', 2) +
    // the hooks
    mirror(line('M19 62Q6 52 12 38Q15 31 24 34', '#140c1f', 8.5) + line('M19 62Q6 52 12 38Q15 31 24 34', '#7f94c8', 4.4) + line('M12 46Q11 40 14 37', '#eef6ff', 2)) +
    // the late king
    group('translate(47 30) rotate(56) scale(.8)',
      path('M-4.500 20H4.500V36H-4.500Z', '#fff3d8', 2.8) + path('M0 36Q-3 44 -9 42Q-15 38 -10 32Q-5 30 0 33Q5 30 10 32Q15 38 9 42Q3 44 0 36Z', '#fff3d8', 2.8) +
      path('M0 -24C21 -24 26 -6 18 8Q12 18 8 24H-8Q-12 18 -18 8C-26 -6 -21 -24 0 -24Z', '#ff7f98', 3) + face('M19 -8Q22 0 16 9L10 17Q-4 20 -14 12Q8 12 19 -8Z', '#c83a66') + path('M-14.500 13Q0 21 14.500 13L8 25H-8Z', '#fff0d8', 2.4) + line('M-13 -4Q-13 -12 -8 -15', '#ffd6d6', 4) +
      path('M-19 -17L-25 -39L-11 -30L0 -46L11 -30L25 -39L19 -17Q0 -10 -19 -17Z', '#ffc824', 3) + face('M4 -14L0 -42L11 -27L23 -35L18 -18Q10 -14 4 -14Z', '#f09a10') + face('M-17 -18.500L-16 -23Q0 -17 16 -23L17 -18.500Q0 -12.500 -17 -18.500Z', '#c8640c') + oval(0, -25, 3.6, 4.4, '#ff2f4a', 1.8))) +
    star(17, 20, .7) + star(86, 78, .6),
  wear: [{ on: 'hand_L', single: true, build }],
};
