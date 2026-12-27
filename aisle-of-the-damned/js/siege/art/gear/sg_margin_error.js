// The Margin of Error: the Director's drawing set, strung as a bow. French curves for limbs, a protractor round the fist, and a target
// that rides the protractor with every dart so far stuck in beside it. +Z is the way the arrow goes, so the string is on the -Z side.
// A hit sends the needle after the target, and the target moves along. The limbs, the darts in them and the string bend by one morph.
const D = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const R0 = .1, R1 = .245, SEAT = .25, NEARLY = -27, SAFE = 14;      // the protractor, where the target rides on it, and the resting angles of needle and target
const NOCK = [.575, -.185], PULL = -.45, HANG = [0, -.392, .186], SLIDE = .17;      // the string's end (y, z), how far it is drawn, and the plumb line's nail
const LIMB = [[.15, .012], [.225, .055], [.31, .088], [.395, .07], [.465, .005], [.525, -.085], [.575, -.185]];      // y, z from the grip out
const bend = (y, out) => { const w = clamp((Math.abs(y) - .14) / .39), q = w * w; out[1] = -Math.sign(y) * .05 * q; out[2] = -.105 * q; return out; };
let three, DOWN;

function build(k) {
  const T = three = k.THREE, mix = k.mix, V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
  const CLEAR = { surface: 'glass', glow: .4 }, GOLD = { surface: 'gold', glow: .16 }, PAINT = { surface: 'glass' }, FELT = { surface: 'cloth', part: 'motion' };
  const gold = (x, y, z, nx, ny, nz) => mix(mix('#e06a08', '#ffc02a', ny * .5 + .7), '#fff6b8', clamp(Math.abs(nx) * .5 + nz * .3));
  const aim = (geo, at, dir) => geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())).translate(...at);
  const side = geo => geo.rotateY(-90 * D);      // a flat outline drawn as [z, y]
  const polar = (r, a) => [r * Math.cos(a * D), r * Math.sin(a * D)];

  // ---- the limbs: a ribbon of teal acetate either side of its cut-outs, every edge bound in brass
  const spine = new T.CatmullRomCurve3(LIMB.map(([y, z]) => V(0, y, z)));
  const ROWS = 20, wide = u => lerp(.05, .05, u) + .165 * Math.sin(Math.PI * clamp(u / .86) ** .8) ** 1.6;
  const HOLES = [[.17, .53, .38], [.66, .81, .44]], cut = u => { for (const [a, b, w] of HOLES) if (u > a && u < b) { const t = (u - a) / (b - a); return w * Math.sin(Math.PI * t ** 1.25) ** .7; } return 0; };
  const spot = (u, v, x = 0) => { const p = spine.getPointAt(u), t = spine.getTangentAt(u), n = V(0, -t.z, t.y); return p.addScaledVector(n, wide(u) * (v - .42)).setX(x); };
  const us = []; for (let i = 0; i <= ROWS; i++) us.push(i / ROWS);
  for (const s of [1, -1]) {
    const flip = p => p.clone().setY(p.y * s), tris = [], shade = [];
    const sheet = i => { const u = us[i], c = cut(u) / 2; return [0, .5 - c, .5 + c, 1]; };
    for (let i = 0; i < ROWS; i++) for (const x of [.011, -.011]) for (const c of [0, 2]) {
      const a = sheet(i), b = sheet(i + 1), q = [[us[i], a[c]], [us[i], a[c + 1]], [us[i + 1], b[c + 1]], [us[i + 1], b[c]]], order = (x > 0) === (s > 0) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const j of order) { tris.push(flip(spot(q[j][0], q[j][1], x))); shade.push([q[j][0], Math.abs(q[j][1] - .5) * 2, x]); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flatMap(p => p.toArray()), 3)); g.computeVertexNormals();
    let at = 0; k.add(g, { ...CLEAR, color: () => { const [u, e] = shade[at++], glint = Math.max(0, Math.sin(u * 21 + e * 1.6)) ** 4; return mix(mix(mix('#0086a0', '#00c8c0', e), '#3df0c8', wave(.35, 1, u) * .6), '#dcfff4', glint * .6); } });
    const bind = (pts, r, n, m = 5) => k.add(k.tube(pts.map(p => flip(p).toArray()), r, n, m), { ...GOLD, color: gold });
    for (const v of [0, 1]) bind([0, .12, .25, .38, .5, .62, .75, .88, 1].map(u => spot(u, v)), u => lerp(.014, .0105, u), 14, 4);
    for (const [a, b] of HOLES) { const n = 7, pts = []; for (let i = 0; i <= n; i++) { const u = lerp(a, b, i / n); pts.push(spot(u, .5 - cut(u) / 2)); } for (let i = n - 1; i > 0; i--) { const u = lerp(a, b, i / n); pts.push(spot(u, .5 + cut(u) / 2)); } pts.push(pts[0].clone()); bind(pts, .008, a < .3 ? 14 : 8, 4); }
    // the tip is a point on a chart: a fat red dot, and the bar that says how wrong it may be
    const [y, z] = NOCK;
    k.add(k.ball(.046, 9, 6), { ...PAINT, at: [0, s * y, z], color: (x, Y, Z, nx, ny, nz) => mix(mix('#a10034', '#ff3b3f', ny * .5 + .5), '#ffb08a', clamp(ny + Math.abs(nx) * .4 - .75)) });
    k.add(k.rod(.0125, .25, 5), { ...PAINT, at: [0, s * y, z], color: '#ffe9c0' });
    for (const e of [1, -1]) k.add(k.turn([[0, -.013], [.052, -.011], [.052, .011], [0, .013]], 8), { ...PAINT, at: [0, s * y + e * .125, z], color: (x, Y) => mix('#e8b06a', '#fffbe6', (Y - s * y - e * .125) * 40 + .6) });
    // a brass shoe where the limb meets the riser
    k.add(k.turn([[.02, -.03], [.034, -.024], [.036, 0], [.031, .012], [.026, .03]], 8), { ...GOLD, at: [0, s * .15, .01], rot: [s * 24, 0, 0], color: gold });
  }

  // ---- the riser and grip
  k.add(k.turn([[.021, -.15], [.0245, -.07], [.0225, -.035], [.0245, 0], [.0225, .035], [.0245, .07], [.021, .15]], 8), { ...PAINT, color: (x, y, z) => mix('#0c2a6b', '#2f78e8', Math.sin(y * 150 + Math.atan2(z, x)) * .5 + .5) });

  // ---- the protractor: ivory, with a warm and a cold end, ticks through it, a brass edge
  const arc = (r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => polar(r, lerp(a, b, i / n)));
  const ZONE = [['#e8283c', '#ff7a4a'], ['#ff9a1f', '#ffd24a'], ['#fff0c8', '#fffbe8'], ['#7fd64a', '#d2f07a'], ['#fff0c8', '#fffbe8'], ['#ff9a1f', '#ffd24a']], A0 = -82, SPAN = 164 / 6;
  ZONE.forEach(([a, b], i) => { const p = A0 + i * SPAN, q = p + SPAN; k.add(side(k.plate([...arc(R1, p, q, 3), ...arc(R0, p, q, 3).reverse()], .02, 0)), { ...PAINT, color: (x, y, z) => mix(a, b, wave(R0, R1, Math.hypot(y, z))) }); });
  for (const [r, w, n] of [[R1, .015, 16], [R0, .013, 10]]) k.add(k.tube(arc(r, -84, 84, 12).map(([z, y]) => [0, y, z]), w, n, 4), { ...GOLD, color: gold });
  for (let i = 1; i < 12; i++) { const a = -82 + i * 164 / 12, long = i % 3 === 0; k.add(side(k.box(long ? .07 : .04, .009, .026, 0).translate(long ? .2 : .215, 0, 0).rotateZ(a * D)), { ...PAINT, color: '#2a1650' }); }

  // ---- every dart so far
  const dart = (at, dir, a, b) => {
    const L = V(...dir);
    k.add(aim(k.turn([[.004, -.01], [.016, .018], [.015, .052], [.0065, .1]], 5), at, L), { ...GOLD, color: gold });
    for (const r of [0, 90]) k.add(aim(k.plate([[-.036, .098], [-.036, .15], [0, .134], [.036, .15], [.036, .098], [0, .072]], .006, 0).rotateY(r * D), at, L), { ...PAINT, color: (x, y, z) => mix(a, b, wave(.07, .15, V(x, y, z).sub(V(...at)).dot(L.clone().normalize()))) });
  };
  const SUN = ['#e87a00', '#ffe04a'], VIO = ['#5a1fb0', '#c07aff'];
  const on = (r, a, x = .012) => { const [z, y] = polar(r, a); return [x, y, z]; };
  dart(on(.215, -52), [1, -.1, .4], ...VIO); dart(on(.17, -74), [1, -.35, -.25], ...VIO); dart(on(.2, 74), [1, .3, -.1], ...VIO);
  { const p = spot(.42, .86), q = spot(.33, .12); dart([.012, p.y, p.z], [1, .35, .3], ...SUN); dart([.012, -q.y, q.z], [1, -.2, .5], ...VIO); dart([-.012, p.y - .02, p.z], [-1, .3, .35], ...VIO); }

  // ---- the spirit level across the lower curve; the bubble is not in the middle
  { const c = spot(.3, .5), at = [0, -c.y - .015, c.z];
    k.add(k.turn([[0, -.062], [.026, -.062], [.029, -.02], [.029, .02], [.026, .062], [0, .062]], 7), { ...CLEAR, at, rot: [90, 0, 0], color: (x, y, z, nx, ny) => mix('#7ec800', '#f2ff5a', ny * .5 + .5) });
    k.add(k.ball(.02, 6, 4), { ...CLEAR, at: [0, at[1] + .016, at[2] + .026], scale: [1.25, .9, 1.5], color: '#fbffe0' });
    for (const s of [1, -1]) k.add(k.turn([[.026, -.012], [.037, -.008], [.035, .01], [0, .015]], 7), { ...GOLD, at: [0, at[1], at[2] + s * .062], rot: [s * 90, 0, 0], color: gold }); }

  // ---- the string
  k.add(k.tube([[0, -NOCK[0], NOCK[1]], [0, 0, NOCK[1]], [0, NOCK[0], NOCK[1]]], .0065, 2, 5), { ...PAINT, color: '#fff3cf' });
  k.add(k.rod(.0105, .08, 6), { ...PAINT, at: [0, 0, NOCK[1]], color: '#ff4a3a' });

  // ---- moving: the target, with a face on both sides. It has had a long day
  { const at = [0, 0, SEAT], RING = [[0, .031], [.036, .029], [.036, .029], [.066, .026], [.066, .026], [.094, .021], [.094, .021], [.118, .014]], COL = ['#ffd23a', '#fffaf0', '#f02238', '#fffaf0'], LOW = ['#ff9a10', '#ffdcae', '#c00a30', '#f6cc9a'];
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) k.add(k.turn([RING[i * 2 + 1], RING[i * 2]], 16), { ...FELT, at, rot: [0, 0, -90 * s], color: (x, y) => mix(LOW[i], COL[i], y * 5 + .7) });
    k.add(side(k.ring(.118, .018, 16, 5)), { ...FELT, at, color: (x, y, z, nx, ny) => mix('#8a0628', '#ff3b3f', ny * .5 + .55) });
    for (const s of [1, -1]) {
      for (const e of [-1, 1]) { const y = .042, z = SEAT + e * .037;
        k.add(k.turn([[.042, .001], [.033, .006], [.027, .014], [0, .02]], 8), { ...FELT, at: [s * .024, y, z], rot: [0, 0, -90 * s], scale: [1.12, 1, 1], color: X => Math.abs(X) < .0262 ? '#4a0a2c' : '#ffffff' });
        k.add(k.turn([[.0175, 0], [.012, .008], [0, .009]], 6), { ...FELT, at: [s * .037, y - .013, z - .006], rot: [0, 0, -90 * s], color: '#180b30' });
        k.add(k.box(.014, .013, .05, 0), { ...FELT, at: [s * .034, y + .038, z], rot: [e * 22, 0, 0], color: '#3a0c2c' }); }
      k.add(k.tube([[s * .03, -.05, SEAT - .034], [s * .032, -.062, SEAT - .01], [s * .031, -.052, SEAT + .012], [s * .029, -.064, SEAT + .036]], .0068, 6, 4), { ...FELT, color: '#3a0c2c' });
    } }

  // the needle, on a slider that runs round the inner edge
  k.add(side(k.plate([[R0 - .016, -.026], [R0 + .03, -.02], [.205, -.03], [.205, -.05], [.29, 0], [.205, .05], [.205, .03], [R0 + .03, .02], [R0 - .016, .026]].map(([r, w]) => [r, w * .62]), .056, .006, { holes: [] })), { part: 'motion', color: (x, y, z, nx) => mix(mix('#1b1f8a', '#2f7cff', Math.abs(nx)), '#9fe0ff', wave(.17, .29, Math.hypot(y, z)) * .8) });

  // the plumb line
  k.add(k.rod(.005, .085, 3), { ...GOLD, part: 'motion', at: [0, -.045, 0], color: '#fff0c0' });
  k.add(k.turn([[0, -.27], [.014, -.225], [.043, -.15], [.046, -.132], [.033, -.118], [.033, -.1], [.018, -.088], [0, -.072]], 9), { ...GOLD, part: 'motion', color: (x, y, z, ...n) => Math.abs(y + .109) < .012 ? '#ff3040' : gold(x, y, z, ...n) });
  return { pivot: [0, 0, 0], animate };
}

function animate({ t, walk, hit, cast, pivot }) {
  const [target, needle, bob] = pivot.children, s = pivot.userData, body = pivot.parent?.children[0]; if (!bob || !body) return;
  // the body bends by one morph, worked out from where each corner is; the string's own corners come back to the hand instead
  if (!s.bent) { s.bent = body.children; for (const m of s.bent) { const g = m.geometry;
    if (!g.morphAttributes.position) { const p = g.attributes.position, a = new Float32Array(p.count * 3), o = [0, 0, 0];
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); bend(y, o); if (Math.abs(z - NOCK[1]) < .014 && Math.abs(p.getX(i)) < .014 && Math.abs(y) < NOCK[0] - .04 || Math.abs(Math.abs(y) - NOCK[0]) < 1e-4 && Math.abs(z - NOCK[1]) < .008) { const q = clamp(Math.abs(y) / NOCK[0]); o[1] = -y * .05 / NOCK[0]; o[2] = lerp(PULL - NOCK[1], -.105, q); } a.set(o, i * 3); }
      g.morphAttributes.position = [new three.BufferAttribute(a, 3)]; g.morphTargetsRelative = true; }
    m.updateMorphTargets(); } }
  // slung on the Wrangler's back, it stays strung while he swings his crook, and sits lower so the tip clears his hat
  const slung = pivot.parent.parent?.name === 'chest', low = slung ? -SLIDE : 0; if (slung) hit = 0;
  body.position.y = low; pivot.position.y += low;
  // hit climbs while the string comes back and falls once it is let go: which of the two it is needs the last value
  if (hit > (s.was || 0) + 1e-4 || !hit) s.loose = false; else if (hit < s.was - 1e-4) s.loose = true;
  s.was = hit;
  const gone = s.loose ? 1 - hit : 0, draw = s.loose ? (hit > .85 ? (hit - .85) / .15 : -.13 * Math.sin((.85 - hit) * 34) * hit) : hit * (2 - hit);
  for (const m of s.bent) m.morphTargetInfluences[0] = draw;
  // the needle takes aim while the string comes back, goes for the target, and the target is somewhere else
  const go = s.loose ? Math.min(1, gone * 7) * wave(0, .35, hit) : 0, aimed = s.loose ? 1 - Math.min(1, gone * 7) : wave(0, 1, hit), busy = Math.max(aimed, cast);
  const n = NEARLY + 2.2 * Math.sin(t * 2.1) + 1.2 * Math.sin(t * 5.3) - 24 * aimed + go * (30 + 8 * Math.sin(gone * 40)) + cast * 9 * Math.sin(t * 13);
  const T = SAFE + 1.5 * Math.sin(t * .9) + go * 27 + cast * (10 + 7 * Math.sin(t * 13 - .7)) + 1.4 * aimed * Math.sin(t * 60);
  target.rotation.set(-T * D, 0, 0); needle.rotation.set(-n * D, 0, 0);
  bob.position.set(...HANG); bob.position.z += -.105 * draw * .2;
  // the plumb line is the one part that is right: straight down in the world, however the bow is held
  const e = pivot.parent.matrixWorld.elements; s.down ||= new three.Vector3(); s.sway ||= new three.Quaternion(); s.turn ||= new three.Euler();
  bob.quaternion.setFromUnitVectors(DOWN ||= new three.Vector3(0, -1, 0), s.down.set(-e[1], -e[5], -e[9]).normalize());
  s.turn.set(.07 * Math.sin(t * 1.9) + .14 * walk * Math.sin(t * 6) + .5 * (s.loose ? hit * Math.sin(gone * 9) : 0) + .12 * busy * Math.sin(t * 9), 0, .06 * Math.sin(t * 1.4 + 1));
  bob.quaternion.multiply(s.sway.setFromEuler(s.turn));
}

export default {
  id: 'sg_margin_error', name: "The Margin of Error", base: 'bow', slot: 'ranged', cls: 'stocker',
  note: 'Never misses by much. You are in the forecast.',
  hold: { turn: -44, tilt: 0, grip: 'bow' }, sky: 'ocean',
  icon: K => {
    const { path, line, face, group, oval, ink } = K;
    const dart = (x, y, a, c, hi) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', line('M0 0V-13', ink, 6) + line('M0 -1V-13', '#ffd45a', 3) + path('M0 -10 L-7 -15 V-25 L0 -21 7 -25 V-15Z', c, 2.4) + face('M0 -12 L-5 -16 V-21.500 L0 -18Z', hi));
    const limb = path('M69 45 L57 43 Q39 33 42 17 Q46 7 61 8 Q74 9 84 14 Q68 21 69 45Z', '#10b9bd', 6) + path('M69 45 L57 43 Q39 33 42 17 Q46 7 61 8 Q74 9 84 14 Q68 21 69 45Z', '#12bcc0', 2.6, '#ffc247') + face('M45 18 Q48 11 60 11 L50 28 Q44 25 45 18Z', '#8ffbe9') + path('M52 21 Q55 15 63 17 Q60 27 61 38 Q50 31 52 21Z', '#0c4d86', 1.8, '#ffe08a');
    const tip = line('M84 3V25 M77 3H91', ink, 7) + line('M84 3V25 M77 3H91', '#fff3d2', 3.4) + oval(84, 14, 5.6, 5.6, '#ff3040', 2.4) + oval(82.4, 12.2, 1.6, 1.4, '#ffc0a8', 0);
    const low = b => group('translate(0 100) scale(1 -1)', b);
    return group('translate(6.5 6) rotate(8 50 50) scale(.875)', line('M84 14V86', ink, 5) + line('M84 14V86', '#fff0c8', 2.4) + limb + low(limb) + tip + low(tip) +
      path('M66 22 A28 28 0 0 0 66 78 V63 A13 13 0 0 1 66 37Z', '#ffefc6', 3) + face('M64 76 A26 26 0 0 1 43 62 L55 56 A13 13 0 0 0 64 62.500Z', '#ff9a24') + face('M64 76 A26 26 0 0 1 53 71.500 L59 61 A13 13 0 0 0 64 62.500Z', '#f0323c') +
      line('M66 30V70', ink, 11) + line('M66 32V68', '#2f78e8', 6) + line('M65 34V66', '#8cc4ff', 1.8) +
      path('M58 53 L61 60 39 71 42 77 25 74 34 60 36 65Z', '#2f86ff', 2.6) + face('M57 56 L37 66 35 63 29 72Z', '#a8e4ff') +
      dart(43, 16, -84, '#ffc21f', '#fff3a0') + dart(42, 85, -88, '#8b3df0', '#d9b0ff') + dart(62, 75, -142, '#8b3df0', '#d9b0ff') +
      group('translate(-1 3)', oval(31, 44, 22, 22, '#e8162f', 3) + oval(31, 44, 17.500, 17.500, '#fff6e2', 0) + oval(31, 44, 13, 13, '#e8162f', 0) + oval(31, 44, 8.500, 8.500, '#fff6e2', 0) + line('M12.500 40 A19.700 19.700 0 0 1 26 25', '#ff9a8a', 2.4) +
        oval(23.500, 38, 7, 7.600, '#ffffff', 2.2) + oval(38.500, 38, 7, 7.600, '#ffffff', 2.2) + oval(22.500, 41.500, 2.9, 3.2, ink, 0) + oval(37.500, 41.500, 2.9, 3.2, ink, 0) + oval(31, 47.500, 5, 4.6, '#ffc21f', 2) +
        line('M16 31 L26 26.500 M46 31 L36 26.500', ink, 3.4) + line('M23 57 Q27 53 31 56.500 Q35 60 39 55', ink, 3)));
  },
  build,
};
