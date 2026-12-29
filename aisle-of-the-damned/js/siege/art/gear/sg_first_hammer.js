// The First Hammer: a claw hammer that has just drawn a glowing nail, with a length of the first shelf still on its haft.
// The nail, the tape and the things on the shelf are three meshes on the pivot, told apart by their glow.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NAIL = 0.75, TAPE = 0.02, STOCK = 0.03;                                // glow of each moving mesh: also its name
const BIG = 1.17, LOAD = 1.28, H = 0.65, SHELF = 0.215, BITE = [0.235, H + 0.02, 0], SLOT = [0.03, -0.222, 0];      // head height, shelf top, where the claw holds the nail, where the tape comes out

function build(kit) {
  const T = kit.THREE, mix = kit.mix, D = Math.PI / 180;
  const bake = (g, at, rot, scale) => (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(a => a * D))), new T.Vector3(...(Array.isArray(scale) ? scale : [scale, scale, scale]))));
  // built with the face on +X, then the whole thing is turned about, so that at a hip the claw and its hot nail point away from the wearer
  const k = { ...kit, add: (g, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, ...o }) => kit.add(bake(g, at, rot, scale), { ...o, rot: [0, 180, 0], color: typeof color === 'function' ? (x, y, z, nx, ny, nz) => color(-x, y, -z, -nx, ny, -nz) : color }) };
  const gold = (y0, h) => (x, y, z, nx, ny) => mix(mix('#a34d12', '#ffd257', (y - y0) / h), '#fff6c4', Math.max(0, ny) * .55);
  const steel = (x, y, z, nx, ny, nz) => {      // cold blue below, bright on top and along the worn face
    const u = wave(H - .13, H + .1, y), c = mix(mix('#132a63', '#5f8cc9', u), '#e6f4ff', wave(.25, .95, ny) * .8 + Math.abs(nz) * .06);
    if (nx < .9 || x < .2) return mix(c, '#ffffff', wave(.225, .25, x) * .7);
    const q = Math.hypot((y - H) / BIG, z / BIG); return q < .0495 ? '#f4fbff' : q < .0775 ? '#2f66b4' : '#dcefff';      // the face, polished by what it has hit
  };
  const head = (g, { at = [0, 0, 0], rot = [0, 0, 0], ...o }) => { k.add(bake(g, at, rot, 1), { ...o, at: [0, H * (1 - BIG), 0], scale: [1.04, BIG, BIG] }); };
  const nailAt = (x, y, z, r, rot) => k.add(k.turn([[r, 0], [r * .8, r * .5], [0, r * .75]], 6), { surface: 'iron', at: [x, y, z], rot, color: '#ffe08a' });

  // ---- the head: cheeks round the eye, an eight-sided neck, a wide polished face
  head(k.plate([[-.085, -.052], [-.06, -.088], [.06, -.088], [.088, -.05], [.088, .05], [.06, .078], [-.06, .078], [-.085, .058]], .142, .018), { surface: 'iron', at: [0, H, 0], color: (x, y, z, nx, ny, nz) => mix(mix('#0a4fae', '#38b4f5', wave(H - .1, H + .08, y)), '#d8f6ff', Math.max(0, ny) * .55 + (Math.abs(nz) > .3 && Math.abs(nz) < .95 ? .4 : 0)) });      // sky-blue enamel, worn pale at the edges
  head(k.turn([[.066, .07], [.056, .1], [.058, .13]], 8), { surface: 'iron', at: [0, H, 0], rot: [0, 0, -90], color: steel });
  head(k.turn([[.06, .122], [.079, .127], [.079, .146], [.06, .151]], 12), { surface: 'iron', at: [0, H, 0], rot: [0, 0, -90], color: gold(H - .08, .13) });
  head(k.turn([[.062, .148], [.098, .172], [.112, .19], [.112, .232], [.1, .246], [.078, .25], [.077, .247], [.05, .247], [.049, .252], [0, .255]], 16), { surface: 'iron', at: [0, H, 0], rot: [0, 0, -90], color: steel });
  // on each cheek a cream price tag in a gold rim, with the shelf drawn on it
  const tag = s => [[-.07, 0], [-.036, .05], [.062, .05], [.062, -.05], [-.036, -.05]].map(p => [p[0] * s + (1 - s) * .012, p[1] * s]);
  for (const s of [1, -1]) {
    head(k.plate(tag(1.06), .02, .006), { surface: 'iron', at: [0, H - .004, s * .072], color: gold(H - .055, .1) });
    head(k.plate(tag(.8), .012, .003), { surface: 'iron', at: [0, H - .004, s * .081], color: (x, y) => mix('#e2b980', '#fffbe6', (y - H + .045) * 11) });
    head(k.ring(.0105, .005, 8, 4), { surface: 'iron', at: [-.034, H - .004, s * .088], color: '#c7343f' });
    for (const [y, w] of [[.016, .046], [-.006, .046], [-.028, .046]]) head(new T.BoxGeometry(w, .009, .006), { surface: 'iron', at: [.022, H + y, s * .088], color: '#7a1230' });      // three shelves, drawn once
  }
  // the claw: two horns either side of the nail
  const claw = u => { const a = u * 1.72; return [-.06 - .235 * Math.sin(a) - .02 * u, H + .022 + .02 * Math.sin(u * 3.1) - .165 * (1 - Math.cos(a)) * (.35 + .65 * u)]; };
  for (const s of [1, -1]) {
    const N = 9, p = [], ix = [], M = 6;
    for (let i = 0; i <= N; i++) {
      const u = i / N, [x, y] = claw(u), [a, b] = claw(Math.min(1, u + .02)), [c, d] = claw(Math.max(0, u - .02)), l = Math.hypot(a - c, b - d), tx = (a - c) / l, ty = (b - d) / l;
      const th = .062 * (1 - u) ** .75 + .004, w = .034 * (1 - u * .78), z = s * (.034 + .026 * wave(0, .5, u) - .006 * u);      // half thickness, half width, how far apart
      for (const [q, r] of [[-1, .5], [-.35, 1], [.45, 1], [1, .45], [1, -.45], [-1, -.5]]) p.push(x - ty * th * q * -1, y + tx * th * q * -1, z + s * w * r);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = a + M, d = b + M; ix.push(...(s > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); }
    const e = N * M; for (let j = 1; j < M - 1; j++) ix.push(...(s > 0 ? [e, e + j, e + j + 1] : [e, e + j + 1, e + j]));
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g = g.toNonIndexed(); g.computeVertexNormals();
    head(g, { surface: 'iron', color: (x, y, z, nx, ny, nz) => mix(mix(steel(x, y, z, nx, ny, nz), '#f4fbff', wave(-.24, -.35, x) * .6), '#ff8a2a', z * nz < 0 ? wave(-.08, -.2, x) * .75 : 0) });
  }

  // ---- the haft: walnut, swelling to the head, pale where one hand wore it
  const walnut = (x, y, z) => { const g = .5 + .5 * Math.sin(Math.atan2(x, z) * 3 + y * 7), c = mix('#4a1c12', '#b05a28', g * .8); return mix(c, '#e09a56', wave(.13, .02, Math.abs(y)) * .7); };
  k.add(k.turn([[.024, -.125], [.0225, -.09], [.0255, -.05], [.024, 0], [.0255, .05], [.0235, .1], [.029, .17], [.034, .28], [.031, .4], [.036, .5], [.036, .56]], 12), { surface: 'timber', color: walnut });
  k.add(k.turn([[.03, H + .07], [.034, H + .09], [.026, H + .108], [0, H + .112]], 8), { surface: 'timber', scale: [1.5, 1, 1.1], color: '#c9813f' });
  k.add(k.box(.07, .014, .016, .004), { surface: 'iron', at: [0, H + .112, 0], rot: [0, 28, 0], color: '#ffe08a' });      // the wedge
  // burgundy collar with gold edges, and straps down the haft
  k.add(k.turn([[.038, .435], [.049, .445], [.051, .5], [.049, .552], [.04, .56]], 10), { surface: 'iron', color: (x, y) => mix('#5a0a22', '#d02a4c', (y - .43) * 8) });
  for (const y of [.44, .553]) k.add(k.turn([[.04, y - .014], [.056, y - .008], [.056, y + .008], [.04, y + .014]], 10), { surface: 'iron', color: gold(y - .014, .028) });

  // ---- a length of the first shelf, for a crossguard
  const board = (pts, d, o) => k.add(k.plate(pts, d, .007), { surface: 'timber', rot: [-90, 0, 0], ...o });
  board([[-.235, -.07], [.21, -.07], [.196, -.034], [.23, -.008], [.202, .022], [.22, .07], [-.206, .07], [-.194, .034], [-.232, .008], [-.212, -.026]], .04,
    { at: [0, SHELF - .02, 0], color: (x, y, z, nx, ny) => mix(mix('#55200f', '#a9552a', .5 + .5 * Math.sin(z * 90 + Math.sin(x * 14) * 1.6)), '#f0b06a', wave(.17, .23, Math.abs(x)) * .75 + Math.max(0, ny) * .1) });
  for (const s of [1, -1]) {
    k.add(k.plate([[-.175, -.014], [.175, -.014], [.175, .014], [-.175, .014]], .012, .003), { surface: 'iron', at: [0, SHELF - .02, s * .073], color: (x, y) => mix('#c99a5a', '#fff3d0', (y - SHELF + .03) * 38) });      // the price rail
    k.add(k.plate([[-.026, -.03], [.026, -.03], [.026, .014], [-.026, .014]], .01, .003), { surface: 'iron', at: [s * -.09, SHELF - .024, s * .081], rot: [0, 0, 5], color: (x, y) => mix('#1470cf', '#6fe0ff', (y - SHELF + .05) * 18) });
  }
  for (const s of [1, -1]) {
    k.add(k.tube([[s * .15, SHELF - .036, 0], [s * .1, SHELF - .046, 0], [s * .052, SHELF - .068, 0], [s * .03, SHELF - .105, 0]], u => .013 + .004 * Math.sin(u * 3.1), 6, 5), { surface: 'iron', color: gold(SHELF - .12, .09) });
    nailAt(s * .045, SHELF, .034, .012, [0, 0, 0]);
  }
  k.add(k.turn([[.024, SHELF - .118], [.034, SHELF - .112], [.034, SHELF - .092], [.026, SHELF - .086]], 10), { surface: 'iron', color: gold(SHELF - .118, .03) });
  k.add(k.turn([[.03, SHELF - .002], [.045, SHELF], [.043, SHELF + .014], [.031, SHELF + .022]], 10), { surface: 'iron', color: gold(SHELF, .02) });

  // ---- what still stands on it: a plant and a jar of jam
  const stand = (g, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], ...o }) => { const c = o.color; k.add(bake(g, [at[0], at[1] - SHELF, at[2]], rot, scale), { ...o, at: [0, SHELF, 0], scale: LOAD, color: typeof c === 'function' ? (x, y, z) => c(x / LOAD, SHELF + (y - SHELF) / LOAD, z / LOAD) : c }); };      // everything on it a size up, feet on the board
  const S = { part: 'motion', glow: STOCK, surface: 'wax' };
  stand(k.turn([[0, 0], [.028, 0], [.04, .05], [.047, .052], [.047, .07], [.038, .07], [.034, .06], [0, .06]], 10), { ...S, at: [.115, SHELF, 0], color: (x, y) => y > SHELF + .058 && Math.hypot(x - .115, 0) < .03 ? '#4a2417' : mix('#0d5fc0', '#7fe6ff', (y - SHELF) * 14) });
  const leaf = (ry, tip, l, w) => stand(k.bend(new T.SphereGeometry(1, 6, 5), p => { const u = (p.y + 1) / 2; p.x *= w * (1.15 - u * .5); p.z = p.z * .008 + .34 * l * u * u; p.y = u * l; }), { ...S, at: [.115, SHELF + .056, 0], rot: [tip, ry, 0], color: (x, y) => mix('#0c6b3a', '#a6f04e', (y - SHELF - .06) * 9) });
  for (let i = 0; i < 5; i++) leaf(i * 72 + 20, 28, .105, .026);
  stand(k.tube([[.115, SHELF + .06, 0], [.118, SHELF + .11, .004], [.112, SHELF + .148, .012]], .006, 3, 4), { ...S, color: '#58b43a' });
  for (let i = 0; i < 6; i++) stand(k.gem(1), { ...S, at: [.112 + Math.sin(i * 1.047) * .023, SHELF + .152 + Math.cos(i * 1.047) * .023, .02], rot: [0, 0, -i * 60], scale: [.0135, .021, .009], color: '#fffbe8' });
  stand(k.ball(.0145, 6, 4), { ...S, at: [.112, SHELF + .152, .024], color: '#ffb322' });
  stand(k.turn([[0, 0], [.034, 0], [.038, .01], [.038, .056], [.03, .066]], 10), { ...S, at: [-.118, SHELF, 0], color: (x, y) => mix('#7d0420', '#ff4a5c', (y - SHELF) * 16) });
  stand(k.turn([[.03, .06], [.05, .054], [.046, .07], [.032, .082], [0, .086]], 10), { ...S, at: [-.118, SHELF, 0], color: (x, y, z) => (Math.round(Math.atan2(x + .118, z) * 5 / Math.PI) & 1) ? '#58c8ff' : '#fff4da' });
  for (const s of [1, -1]) stand(k.plate([[-.02, -.014], [.02, -.014], [.02, .014], [-.02, .014]], .008, .002), { ...S, at: [-.118, SHELF + .032, s * .037], color: '#fff0cc' });

  // ---- the pommel: a tape measure
  const P = -.172, box = s => [[-.05, -.052], [.052, -.052], [.052, .012], [.036, .04], [.01, .052], [-.026, .052], [-.05, .032]].map(p => [p[0] * s, p[1] * s]);
  k.add(k.plate(box(1), .062, .01), { surface: 'iron', at: [0, P, 0], color: (x, y, z, nx, ny) => mix(mix('#5a0a22', '#d02a4c', (y - P + .05) * 9), '#ff8d8d', Math.max(0, ny) * .5) });
  for (const s of [1, -1]) {
    k.add(k.turn([[.037, 0], [.037, .006], [.031, .011], [.026, .006], [0, .006]], 12), { surface: 'iron', at: [0, P, s * .03], rot: [s * 90, 0, 0], color: (x, y, z) => Math.hypot(x, y - P) < .027 ? mix('#1470cf', '#7fe6ff', (y - P + .026) * 19) : mix('#b35c17', '#ffe59a', (y - P + .037) * 13) });
    k.add(k.turn([[.009, 0], [.007, .006], [0, .008]], 6), { surface: 'iron', at: [0, P, s * .035], rot: [s * 90, 0, 0], color: '#fff3b8' });
  }
  k.add(k.turn([[.024, -.128], [.034, -.122], [.034, -.108], [.025, -.1]], 10), { surface: 'iron', color: gold(-.128, .03) });
  const Q = { part: 'motion', glow: TAPE, surface: 'paper' };
  for (let i = 0; i < 6; i++) k.add(new T.BoxGeometry(.01, .012, .03), { ...Q, at: [SLOT[0], SLOT[1] + .036 - i * .012, 0], color: i % 2 ? '#2b2030' : '#ffd52e' });
  k.add(new T.BoxGeometry(.03, .006, .036), { ...Q, at: [SLOT[0] - .006, SLOT[1] - .032, 0], color: '#f0f6ff' });

  // ---- the nail, still hot
  const hot = (x, y) => mix(mix('#ff4a00', '#ff9a08', wave(H - .27, H - .06, y)), '#ffc93a', wave(H - .04, H + .12, y));
  k.add(k.tube([[-.235, H + .1, 0], [-.235, H + .02, 0], [-.23, H - .07, 0], [-.238, H - .15, 0], [-.275, H - .225, 0], [-.345, H - .27, 0]], u => u < .86 ? .022 : .022 * (1 - u) / .14 + .001, 16, 7), { part: 'motion', glow: NAIL, color: hot });
  k.add(k.turn([[0, -.02], [.02, -.018], [.058, -.004], [.061, .014], [.048, .026], [0, .031]], 12), { part: 'motion', glow: NAIL, at: [-.235, H + .125, 0], rot: [0, 0, 8], color: hot });

  return { pivot: BITE, animate({ t, walk, hit, cast, pivot }) {
    const by = g => pivot.children.find(m => m.material.userData.glow === g), home = m => m.position.fromArray(BITE).negate();
    const nail = by(NAIL), tape = by(TAPE), stock = by(STOCK); if (!nail) return;
    // the nail rings: a quick shiver that dies away, big on a blow, a small one now and then
    const beat = t % 4.6, ting = Math.exp(-beat * 5) * .35, ring = Math.max(hit, cast * .5, ting);
    nail.rotation.set(Math.sin(t * 61) * ring * .16, 0, Math.sin(t * 47) * ring * .1);
    home(nail).applyEuler(nail.rotation); nail.position.y += hit * .035;
    // the tape shoots out and snaps home
    const out = 1 + 2.5 * Math.sin(Math.min(1, hit * 1.1) * Math.PI / 2) + cast * (1 + Math.sin(t * 7)) + .18 * (1 + Math.sin(t * 1.3));
    home(tape); tape.scale.set(1, out, 1); tape.position.y += (SLOT[1] + .042) * (1 - out);
    // the plant and the jam jump, and land where they were
    const hop = hit * .035 + cast * .012 * Math.abs(Math.sin(t * 9)) + walk * .006 * Math.abs(Math.sin(t * 9)) + ting * .02 * Math.abs(Math.sin(t * 25));
    home(stock); stock.position.y += hop;
  } };
}

export default {
  id: 'sg_first_hammer', name: "The First Hammer in the First Shelf", base: 'mace', slot: 'main_hand', cls: 'bouncer',
  note: 'The shelf is still level. Please do not lean on it.',
  hold: { turn: 152, tilt: -5 }, sky: 'ember',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K;
    return group('translate(51 51.5) rotate(16) scale(.67) translate(-49 -43)',
      // haft and pommel
      path('M43 40H57L56 88H44Z', 'hide', 3) + path('M37 84H58L64 90V108H37Z', 'velvet', 3.2) + oval(50.5, 96, 7, 7, '#54cfff', 2.6) +
      // the shelf and what stands on it
      path('M50 90 Q48 79 25 77H75Q52 79 50 90Z', 'gold', 2.6) + path('M10 66H95L90 71.5 95 78H9L14 72Z', '#c9682f', 3.2) + line('M16 69.500H88', '#ffd09a', 2.6) +
      path('M20 50H41V66H20Z', '#e8263f', 3.2) + face('M23.5 55H28V64H23.500Z', '#ffa0a0') + path('M16 51Q17 41 30.5 41Q44 41 45 51Z', '#fff4da', 3) + line('M26 43V49 M36 43V49', '#38aef0', 3.8) +
      path('M76 53Q61 49 62 35Q75 38 76 53Q75 36 90 34Q93 48 76 53Z', '#74dc3e', 3) + path('M64 51H89L84 66H69Z', '#38b4f5', 3.2) +
      // collar
      path('M42 28H58V44H42Z', 'velvet', 3) + path('M39 41H61V47H39Z', 'gold', 2.6) +
      // far horn, nail, near horn
      path('M42 0Q4 -4 -5 32Q12 14 42 20Z', '#4470bd', 3) +
      path('M11 -8H23V18Q23 46 -9 62Q8 42 11 20Z', '#ff8a10', 3.2) + face('M14.5 -4H18.500V18Q18 34 6 47Q14 32 14.5 18Z', '#ffe36a') + path('M-1 -17Q17 -24 35 -17L31 -6H3Z', '#ffc92e', 3.2) + line('M6 -13.500Q17 -17 28 -13.5', '#fffbd0', 3) +
      path('M44 4Q14 3 3 38Q20 24 44 28Z', '#86b2ea', 3.2) + face('M42 20Q22 19 9 32Q22 23 42 26.500Z', '#31549f') + line('M40 9Q22 9 12 25', '#ffffff', 3.4) +
      // neck, face, cheek
      path('M62 6H78V30H62Z', '#5b86c8', 2.8) + path('M72 1H79V35H72Z', 'gold', 2.6) + path('M79 1 87 -8H96Q102 -4 102 18Q102 40 96 44H87L79 35Z', '#8fb9ee', 3.2) + face('M80.5 24H100Q99 38 95.5 42.500H88L80.5 34Z', '#31549f') + face('M92 -6H95.500Q100 -2 100 18Q100 38 95.5 42.500H92Q96 34 96 18Q96 2 92 -6Z', '#ffffff') +
      path('M37 -4H64L69 3V28L64 36H37L32 28V3Z', '#22a2f2', 3.2) + line('M38 -.500H63', '#d2f6ff', 3) + path('M36 16 44 6H65V27H44Z', '#fff6da', 2.8) + line('M49 11.500H60 M49 16.500H60 M49 21.500H60', '#8a1636', 2.6)) +
      star(15, 74, .85) + star(84, 14, .7);
  },
  build,
};
