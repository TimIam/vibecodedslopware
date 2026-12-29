// Ninety Percent Off: a rook coming in to land, strung as a bow. Its wings are the limbs, a gold quill runs through both, talons at
// the tips hold the string, and the beak holds the price. +Z is the way the arrow goes, so the string is on the -Z side.
// Everything that bends is a morph target the kit's meshes do not have: put() notes where each corner goes, animate() ties it on.
const BIG = 1.34, NECK = .088, HANG = [0, NECK + (.12 - NECK) * BIG, .238 * BIG], NOCK = [.56, -.17], PULL = -.45, REST = [0, 0, 0];
const KEYS = ['feather|0', 'gold|0', '|0.7', 'cloth|0', 'leather|0'], POSES = 4;      // the moving meshes in the order they are added; poses: bend, ruffle one, ruffle two, face
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const LIMB = [[.075, 0], [.165, .012], [.265, .034], [.365, .014], [.448, -.05], [.512, -.125], [.565, -.168], [.608, -.158], [.622, -.138]];      // y, z from the grip out

let three, moves, big = false;      // key -> [[dx, dy, dz] x POSES for every corner]
function build(k) {
  const T = three = k.THREE, mix = k.mix, V = (x, y, z) => new T.Vector3(x, y, z);
  moves = Object.fromEntries(KEYS.map(n => [n, []]));
  // how far the limbs come back at full draw
  const bend = (x, y, z) => { const w = clamp((Math.abs(y) - .1) / .46, 0, 1.15), q = w * w; return [0, -Math.sign(y) * .05 * q, -.105 * q]; };
  const put = (geo, o = {}, to = {}) => {      // to: { ruffle: 0|1, by(x, y, z, i) -> [x, y, z], bend(..), face(..) }
    const { surface = null, glow = 0, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = o, list = moves[(surface || '') + '|' + glow], add = [], S = big ? BIG : 1;
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); let i = 0;
    g.applyMatrix4(new T.Matrix4().compose(V(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(a => a * Math.PI / 180))), V(...scale)));
    // the head is drawn at bird size and made bigger here; its paint and its moves are asked in its own measure
    k.add(g, { surface, glow, part: 'motion', scale: S, at: [0, NECK - NECK * S, 0], color: (x, y, z, nx, ny, nz) => {
      x /= S; y = NECK + (y - NECK) / S; z /= S; const none = [0, 0, 0], a = [(to.bend || bend)(x, y, z, i), none, none, to.face ? to.face(x, y, z, i) : none]; if (to.by) a[1 + to.ruffle] = to.by(x, y, z, i);
      add.push(a.map(m => m.map(v => v * S))); i++; return typeof o.color === 'function' ? o.color(x, y, z, nx, ny, nz, i - 1) : o.color; } });
    list.push(...add);
  };
  const skin = tris => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flatMap(p => p.isVector3 ? p.toArray() : p), 3)); g.computeVertexNormals(); return g; };
  const quad = (out, a, b, c, d) => out.push(a, b, c, a, c, d);

  // ---- one feather: a ridged leaf from `at` along `dir`, its face turned to `face`; gold: a quill down the ridge
  const ROWS = [[0, .5], [.34, 1], [.68, .95], [.91, .55], [1, 0]];
  const feather = ({ at, dir, face, L, W, thick = .007, curl = 0, sweep = 0, root, mid, tip, rim, set = 0, quill = false, bendAs, amp = .03 }) => {
    const d = dir.clone().normalize(), n = face.clone().addScaledVector(d, -face.dot(d)).normalize(), w = n.clone().cross(d), out = [], along = [], edge = [], rows = [];
    const spot = (t, a, h) => at.clone().addScaledVector(d, L * t).addScaledVector(n, curl * t * t + h).addScaledVector(w, sweep * t * t + a);
    for (const [t, q] of ROWS) { const th = t === 1 ? 0 : thick * (1 - .45 * t); rows.push([t, spot(t, -W / 2 * q, 0), spot(t, 0, th), spot(t, W / 2 * q, 0), spot(t, 0, -th)]); }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 1; j < 5; j++) {
      const m = j % 4 + 1, A = rows[i], B = rows[i + 1], last = i === rows.length - 2;
      for (const [r, c] of last ? [[A, j], [A, m], [B, j]] : [[A, j], [A, m], [B, m], [A, j], [B, m], [B, j]]) { out.push(r[c]); along.push(r[0]); edge.push(c % 2); }
    }
    // the winding follows the turn of the ring: check one face and flip all of them if it looks inwards
    const e = out[1].clone().sub(out[0]).cross(out[2].clone().sub(out[0]));
    if (e.dot(out[0].clone().add(out[1]).add(out[2]).divideScalar(3).sub(spot(.15, 0, 0))) < 0) for (let i = 0; i < out.length; i += 3) { [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]]; [along[i + 1], along[i + 2]] = [along[i + 2], along[i + 1]]; [edge[i + 1], edge[i + 2]] = [edge[i + 2], edge[i + 1]]; }
    const wag = (x, y, z) => { const t = clamp(V(x, y, z).sub(at).dot(d) / L), q = amp * t * t; return [n.x * q, n.y * q, n.z * q]; };
    const open = bendAs || ((x, y, z) => { const b = bend(at.x, at.y, at.z), t = clamp(V(x, y, z).sub(at).dot(d) / L), g = .035 * t * L / .2, s = Math.sign(at.y); return [b[0], b[1] - s * g * .2, b[2] - g]; });
    put(skin(out), { surface: 'feather', color: (x, y, z, nx, ny, nz, i) => { const t = along[i], c = mix(mix(root, mid, t * 1.7), tip, t * 1.9 - .8); return edge[i] ? mix(c, rim, .14 + .56 * t * t) : c; } }, { ruffle: set, by: wag, bend: open });
    if (!quill) return;
    const q = [], R = [0, .4, .84].map((t, i) => { const h = thick * (1 - .45 * t) + .0035, a = [.0055, .0045, .001][i]; return [spot(t, -a, 0), spot(t, 0, h), spot(t, a, 0), spot(t, 0, -h)]; });
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; quad(q, R[i][j], R[i][m], R[i + 1][m], R[i + 1][j]); }
    const f = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])); if (f.dot(q[0].clone().add(q[1]).add(q[2]).divideScalar(3).sub(spot(.2, 0, 0))) < 0) for (let i = 0; i < q.length; i += 3) [q[i + 1], q[i + 2]] = [q[i + 2], q[i + 1]];
    put(skin(q), { surface: 'gold', color: (x, y, z) => mix('#fff0a0', '#f09a1c', V(x, y, z).distanceTo(at) / L) }, { ruffle: set, by: wag, bend: open });
  };

  // ---- the head first (its feathers open the first mesh)
  const still = () => [0, 0, 0], plume = { bendAs: still, amp: .02 }, DARK = '#100f36', BLUE = '#28268a', TEAL = '#1793c6', SHEEN = '#74e2f7'; big = true;
  const head = new T.SphereGeometry(1, 12, 9); k.bend(head, v => { const f = clamp(v.z); v.x *= .064 * (1 - .28 * f); v.y *= .068 * (1 - .22 * f) * (v.y > 0 ? 1.1 : 1); v.z *= v.z > 0 ? .088 : .07; });
  put(head, { surface: 'feather', at: [0, .158, .06], color: (x, y, z, nx, ny) => { const bare = clamp((z - .1 - Math.max(Math.abs(y - .15) * .25, (y - .185) * 4)) / .012); return mix(mix(mix('#131238', '#2b2590', ny * .6 + .35), TEAL, clamp(ny * 1.5 - .75) * .8), mix('#c9b3b0', '#fff4e2', ny * .5 + .5), bare); } }, { bend: still });
  for (let i = 0; i < 5; i++) { const a = i / 4, x = [0, .022, -.022, .03, -.03][i]; feather({ ...plume, at: V(x, [.222, .218, .218, .2, .2][i], [.075, .05, .05, .02, .02][i]), dir: V(x * 9, 1, -1.05 - a * .4), face: V(x * 14, .8, .7), L: [.1, .092, .092, .08, .08][i], W: .04, curl: .016, root: DARK, mid: BLUE, tip: TEAL, rim: SHEEN, set: i % 2 }); }
  for (const s of [-1, 1]) {
    feather({ ...plume, at: V(s * .036, .174, .146), dir: V(s * .3, .36, -1), face: V(s * .45, 1, .1), L: .115, W: .04, thick: .009, curl: -.008, root: '#14123f', mid: '#2c2690', tip: BLUE, rim: '#6a6cf0', amp: .004 });      // the scowl
    for (const [x, y, z, l] of [[.03, .13, .1, .07], [.05, .135, .055, .075]]) feather({ ...plume, at: V(s * x, y, z), dir: V(s * .55, -1, .25), face: V(s, .5, .3), L: l, W: .04, root: DARK, mid: BLUE, tip: '#8a4bf0', rim: SHEEN, set: s > 0 ? 0 : 1, amp: .012 });
    // the lid: its fourth pose folds it away to nothing behind the eye
    const c = V(s * .047, .17, .1), lid = k.turn([[.026, -.004], [.024, .008], [.013, .017], [0, .019]], 8);
    put(lid, { surface: 'feather', at: c.toArray(), rot: [0, -s * 28, -s * 90], color: '#8f86c9' }, { bend: still, face: (x, y, z) => [c.x - s * .012 - x, c.y - y, c.z - z] });
  }

  big = false;

  // ---- gold: the quill through both wings, the talons, the beak
  for (const s of [1, -1]) {
    const path = new T.CatmullRomCurve3(LIMB.map(([y, z]) => V(0, s * y, z))), at = u => path.getPointAt(u);
    put(k.tube(LIMB.map(([y, z]) => [0, s * y, z]), t => (t > .9 ? lerp(.02, .004, (t - .9) * 10) : lerp(.034, .019, t)) * (1 + .13 * Math.max(0, Math.sin(t * 40) - .4)), 14, 6), { surface: 'gold', color: (x, y, z, nx, ny, nz) => mix(mix('#c4631a', '#ffb52e', nz * -.35 + .55 + Math.abs(nx) * .3), '#fff3b0', clamp(Math.abs(y) * 2.6 - 1.05)) });
    for (const [x, back] of [[-.02, 0], [.02, 0], [0, 1]]) put(k.tube(back ? [[0, s * .595, -.17], [0, s * .585, -.214], [0, s * .545, -.226], [0, s * .513, -.196]] : [[x * .5, s * .588, -.156], [x * 1.9, s * .565, -.168], [x * 1.7, s * .528, -.182], [x * .2, s * .506, -.186]], t => lerp(.0145, .002, t * t), 4, 4), { surface: 'gold', color: (x, y) => mix('#ffd75e', '#7a2f14', clamp((.55 - Math.abs(y)) / .045)) });

    // ---- the wing: long feathers with gold quills in the middle, shorter ones over them on both sides
    const LONG = [.2, .235, .255, .265, .25, .215, .165];
    for (let i = 0; i < 7; i++) { const a = i / 6, o = (i % 2 ? 1 : -1), th = lerp(54, -8, a) * Math.PI / 180; feather({ at: at(lerp(.2, .8, a)).add(V(o * .012, 0, 0)), dir: V(o * .12, s * Math.cos(th), Math.sin(th)), face: V(1, 0, o * .2), L: LONG[i], W: .1, thick: .012, curl: o * .014, root: DARK, mid: '#1d1e68', tip: i % 3 === 1 ? '#4a27b4' : TEAL, rim: SHEEN, set: i % 2, quill: true }); }
    for (const o of [-1, 1]) for (let i = 0; i < 4; i++) { const a = i / 3, th = lerp(56, 0, a) * Math.PI / 180; feather({ at: at(lerp(.23, .68, a)).add(V(o * .024, 0, 0)), dir: V(o * .42, s * Math.cos(th), Math.sin(th)), face: V(1, 0, -o * .36), L: lerp(.15, .13, a), W: .096, thick: .011, curl: .012 * o, root: '#140e3c', mid: '#2f1d84', tip: '#6a34d6', rim: '#c39aff', set: (i + 1) % 2, amp: .018 }); }
    put(k.turn([[.02, .06], [.03, .068], [.034, .085], [.03, .102], [.022, .11]].map(([r, y]) => [r, y]), 10), { surface: 'gold', rot: [s > 0 ? 0 : 180, 0, 0], color: (x, y) => mix('#a14a14', '#ffd45a', clamp((Math.abs(y) - .06) / .03)) });
  }
  big = true; const jaw = Math.PI / 180 * 24, open = (x, y, z) => { const Y = y - .142, Z = z - .115; return [0, Y * Math.cos(jaw) - Z * Math.sin(jaw) - Y, Y * Math.sin(jaw) + Z * Math.cos(jaw) - Z]; };
  const horn = (x, y, z, nx, ny) => mix(mix('#b8561a', '#ffc53d', ny * .5 + .62), '#fff6c2', clamp((z - .175) * 9) * .8);
  put(k.tube([[0, .16, .115], [0, .162, .172], [0, .152, .222], [0, .124, .25]], t => lerp(.036, .004, t ** 1.15), 6, 7), { surface: 'gold', scale: [.82, 1, 1], color: horn }, { bend: still });
  put(k.tube([[0, .134, .115], [0, .129, .165], [0, .122, .21]], t => lerp(.026, .003, t), 3, 6), { surface: 'gold', scale: [.82, 1, 1], color: (x, y, z, nx, ny) => mix('#8a3512', '#f0a030', ny * .5 + .55) }, { bend: still, face: open }); big = false;

  // ---- the string, and the eyes it shares its light with
  const pull = (x, y, z) => { const t = clamp(Math.abs(y) / NOCK[0]); return [0, -y * .05 / NOCK[0], lerp(PULL, NOCK[1] - .105, t) - NOCK[1]]; };
  put(k.tube([[0, -NOCK[0], NOCK[1]], [0, 0, NOCK[1]], [0, NOCK[0], NOCK[1]]], .007, 2, 5), { glow: .7, color: '#ffdf8a' }, { bend: pull });
  put(k.rod(.011, .085, 7), { glow: .7, at: [0, 0, NOCK[1]], color: (x, y) => Math.abs(Math.abs(y) - .03) < .02 ? '#ff5a2a' : '#ff7a35' }, { bend: pull });
  big = true; for (const s of [-1, 1]) { const c = V(s * .047, .17, .1), ax = V(s * Math.cos(.49), 0, Math.sin(.49)); put(k.turn([[.021, -.004], [.021, .005], [.0135, .011], [.0125, .0118], [0, .015]], 9), { glow: .7, at: c.toArray(), rot: [0, -s * 28, -s * 90], color: (x, y, z) => { const r = V(x, y, z).sub(c).cross(ax).length(); return r < .013 ? '#12041c' : mix('#ffd83a', '#ff6a10', (r - .0135) / .008); } }, { bend: still }); } big = false;

  // ---- the sale ribbon under the fist, and the reduced stickers on the wings
  const strip = (pts, wide, W, o, to) => { const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), n = o.n || 6, q = [], w0 = wide.clone().normalize(), R = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = c.getPointAt(t), tan = c.getTangentAt(t), w = w0.clone().addScaledVector(tan, -w0.dot(tan)).normalize(), up = tan.clone().cross(w), h = W(t) / 2; return [[-h, .003], [h, .003], [h, -.003], [-h, -.003]].map(([a, b]) => p.clone().addScaledVector(w, a).addScaledVector(up, b)); });
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; quad(q, R[i][j], R[i + 1][j], R[i + 1][m], R[i][m]); }
    put(skin(q), { surface: 'cloth', color: o.color }, to); };
  const red = (x, y, z, nx) => mix(mix('#8e0626', '#ff2f45', Math.abs(nx) * .5 + .45), '#ff8a6a', clamp((Math.abs(x) - .075) * 9));
  put(k.ball(.026, 8, 6), { surface: 'cloth', at: [0, -.128, .034], scale: [1, .9, 1], color: (x, y) => mix('#a30a2c', '#ff4a55', (y + .15) * 22) }, { bend: still });
  for (const s of [-1, 1]) {
    strip([[s * .012, -.128, .04], [s * .06, -.095, .075], [s * .105, -.108, .07], [s * .095, -.145, .055], [s * .012, -.13, .036]], V(0, .25, 1), t => .046 - .02 * Math.abs(2 * t - 1), { color: red, n: 8 }, { bend: still });
    strip([[s * .012, -.135, .04], [s * .055, -.19, .02], [s * .06, -.26, -.02], [s * .085, -.33, -.045], [s * .075, -.4, -.085]], V(0, .35, 1), t => .036 + .026 * t, { color: (x, y) => mix(mix('#c20f30', '#ff3b48', Math.sin(y * 48) * .5 + .5), '#ffd9a0', y < -.392 ? .9 : 0), n: 7 }, { bend: still, ruffle: s > 0 ? 0 : 1, by: (x, y) => { const q = clamp((-y - .13) / .27); return [.022 * q * q, 0, .05 * q * q]; } });
  }
  for (const [s, y, z, x] of [[1, .37, .1, .102], [1, -.3, .118, .092]]) {
    const burst = [], n = 9, P = Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, r = i % 2 ? .036 : .047; return [Math.cos(a) * r, Math.sin(a) * r]; }), f = (p, h) => V(h * s, p[1], -p[0] * s);
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; burst.push(f([0, 0], .007), f(p, .003), f(q, .003), f(p, .003), f(p, -.005), f(q, .003), f(q, .003), f(p, -.005), f(q, -.005)); });
    const arrow = [[[-.008, .026], [-.008, 0], [.008, 0]], [[-.008, .026], [.008, 0], [.008, .026]], [[-.021, .002], [0, -.027], [.021, .002]]].flat().map(p => f(p, .0105)), rot = [0, s * -16, 0], bendTo = (() => { const b = bend(0, y, z); return () => [b[0], b[1], b[2] - .012]; })();
    put(skin(burst), { surface: 'cloth', at: [x, y, z], rot, color: (X, Y, Z, nx) => Math.abs(nx) < .6 ? '#e07a10' : mix('#ffe23a', '#ffb21e', V(X - x, Y - y, Z - z).length() * 12) }, { bend: bendTo });
    put(skin(arrow), { surface: 'cloth', at: [x, y, z], rot, color: '#d4102e' }, { bend: bendTo });
  }

  // ---- the price, on a cord from the beak: it swings by itself
  const tag = { surface: 'leather', rot: [0, 45, 0] }, own = { bend: still }, [, hy, hz] = HANG, cream = (x, y) => mix('#ffe9c2', '#ffffff', (y + .14) * 6);
  put(k.tube([[0, .012, 0], [.012, -.018, 0], [0, -.05, 0], [-.012, -.018, 0], [0, .012, 0]], .005, 6, 3), { ...tag, at: [0, hy, hz], color: '#ffdf9a' }, own);
  const T0 = -.045, shape = [[-.03, 0], [.03, 0], [.085, -.045], [.085, -.2], [0, -.285], [-.085, -.2], [-.085, -.045]].map(([x, y]) => [x, y + T0 + .018]);
  put(k.plate(shape, .02, .006), { ...tag, at: [0, hy, hz], color: (x, y, z, nx, ny, nz) => { const f = Math.abs(nx * .707 + nz * .707); return f < .9 ? mix('#ffb35a', '#c4412a', f) : mix('#ff3a3f', '#c20a30', (hy - .08 - y) * 4.5); } }, own);
  put(k.ring(.014, .0055, 10, 4), { ...tag, at: [0, hy + T0 - .004, hz], scale: [1, 1, 2.2], color: '#ffd25a' }, own);
  const print = (geo, x, y, r = 0) => { for (const f of [0, 180]) put(geo.clone().rotateZ(r).translate(x, y, .0115), { ...tag, rot: [0, 45 + f, 0], at: [0, hy, hz], color: cream }, own); };
  const dot = k.ring(.018, .0085, 9, 3).scale(1, 1, .45);
  print(dot, -.039, -.09); print(dot, .039, -.152); print(k.box(.018, .125, .004, 0), 0, -.121, -.72);
print(k.plate([[-.012, 0], [.012, 0], [.012, -.022], [.03, -.022], [0, -.054], [-.03, -.022], [-.012, -.022]], .004, 0), 0, -.19);

  // ---- the grip
  k.add(k.turn([[.021, -.1], [.0245, -.07], [.0225, -.035], [.0245, 0], [.0225, .035], [.0245, .07], [.021, .1]], 10), { surface: 'leather', color: (x, y, z) => mix('#7c1030', '#d8304a', Math.sin(y * 170 + Math.atan2(z, x)) * .5 + .5) });
  return { pivot: REST, animate };
}

// Morph targets go on the first time a copy moves: the kit's meshes come bare, and every copy shares the geometry.
function tie(mesh, key) {
  const g = mesh.geometry;
  if (!g.morphAttributes.position) {
    const P = Array.from({ length: POSES }, () => new Float32Array(moves[key].length * 3));
    moves[key].forEach((m, i) => m.forEach((v, j) => P[j].set(v, i * 3)));
    g.morphAttributes.position = P.map(a => new three.BufferAttribute(a, 3)); g.morphTargetsRelative = true; delete moves[key];
  }
  mesh.updateMorphTargets();
}
function animate({ t, walk, hit, cast, pivot }) {
  const kids = pivot.children, s = pivot.userData; if (kids.length < KEYS.length) return;
  if (!kids[0].morphTargetInfluences?.length) kids.forEach((m, i) => tie(m, KEYS[i]));
  if (pivot.parent?.parent?.name === 'chest') hit = 0;      // slung on the Wrangler's back, it stays strung while he swings his crook
  // hit climbs while the string comes back and falls once it is let go: which of the two it is needs the last value
  if (hit > (s.was || 0) + 1e-4 || !hit) s.loose = false; else if (hit < s.was - 1e-4) s.loose = true;
  s.was = hit;
  const gone = s.loose ? 1 - hit : 0, draw = s.loose ? (hit > .85 ? (hit - .85) / .15 : -.13 * Math.sin((.85 - hit) * 34) * hit) : hit * (2 - hit);
  const shake = s.loose ? hit * Math.sin(gone * 46) : 0, air = .22 + .35 * walk + .8 * cast;
  const one = air * Math.sin(t * 2.3) + .7 * shake + .5 * cast * Math.sin(t * 17), two = air * Math.sin(t * 1.9 + 2) - .7 * shake + .5 * cast * Math.sin(t * 19 + 1);
  const b = t % 4.1, blink = Math.max(0, 1 - Math.abs(b - 3.9) / .09, b < 3.4 ? 0 : 1 - Math.abs(b - 3.6) / .07), clack = t % 9 < .3 ? Math.abs(Math.sin(t % 9 / .3 * Math.PI * 2)) * .45 : 0;
  kids.forEach((m, i) => { const I = m.morphTargetInfluences; I[0] = draw; I[1] = one; I[2] = two; I[3] = i ? Math.max(clack, s.loose ? Math.min(1, hit * 1.6) : 0) : 1 - Math.min(1, blink); });
  // the price swings on its cord, and flies up at the shot
  const tag = kids[4], [, y, z] = HANG;
  tag.rotation.set(.07 * Math.sin(t * 1.7) + .1 * walk * Math.sin(t * 6) + .3 * (s.loose ? 0 : hit) - .75 * (s.loose ? hit * Math.sin(gone * 9 + .6) : 0), .16 * Math.sin(t * .9) + .9 * shake, .05 * Math.sin(t * 1.3 + 1) + .2 * cast * Math.sin(t * 9));
  tag.position.set(0, -y, -z).applyEuler(tag.rotation); tag.position.y += y; tag.position.z += z;
}

export default {
  id: 'sg_ninety_off', name: "Ninety Percent Off", base: 'bow', slot: 'ranged', cls: 'stocker',
  note: 'It says a number at dusk. Always lower. Today it is you.',
  hold: { turn: -44, tilt: 0, grip: 'bow' }, sky: 'sun',
  icon: K => {
    const { path, line, face, group, oval } = K;
    const plume = (x, y, a, l, c, hi, w = 7) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M-3 3 Q' + -w + ' ' + -l * .45 + ' ' + -w * .7 + ' ' + -l * .78 + ' L0 ' + -l + ' ' + w * .7 + ' ' + -l * .78 + ' Q' + w + ' ' + -l * .45 + ' 3 3Z', c, 2.4) + face('M0 2 V' + (1.5 - l) + ' L' + -w * .62 + ' ' + -l * .77 + ' Q' + -w * .85 + ' ' + -l * .45 + ' -2 2Z', hi) + line('M0 0V' + -l * .8, '#ffc247', 1.5));
    const wing = s => group('translate(0 50) scale(1 ' + s + ')', [[70, -39, -24, 17], [64, -33, -40, 23], [59, -26, -53, 27], [56, -18, -66, 27]].map(([x, y, a, l], i) => plume(x, y, a, l, i % 2 ? '#26207c' : '#171a58', i % 2 ? '#8a4df2' : '#1fa3d2', 8)).join('') +
      line('M58 -2 Q53 -26 71 -36 Q79 -41 84 -36', K.ink, 9) + line('M58 -2 Q53 -26 71 -36 Q79 -41 84 -36', '#c4651a', 6) + line('M57 -4 Q52 -26 71 -37 Q79 -41 84 -36', '#ffd458', 2.8));
    return group('translate(8.5 7) scale(.85)', group('rotate(9 50 50)', line('M79 13V87', K.ink, 4.4) + line('M79 13V87', '#fff0b8', 2.2) + wing(1) + wing(-1) + path('M54 48H64V66H54Z', 'velvet', 2.2) + line('M54 54L64 51M54 60L64 57', '#ffb08a', 1.6)) +
      group('translate(3 -1)', path('M62 27 L72 24 66 34 74 36 65 42Z', '#26207c', 2.2) + oval(52, 41, 15, 15, '#1c1c62', 2.6) + face('M41 34 Q50 24 62 33 Q52 30 41 38Z', '#36b6e0') + face('M38 38 Q46 34 47 44 Q46 52 40 50Z', '#ffeedd') +
        path('M42 36 Q26 34 15 51 Q28 47 42 49Z', 'gold', 2.4) + path('M42 48 Q31 47 25 52 Q34 55 43 53Z', '#c4651a', 1.8) + line('M39 39Q28 39 21 46', '#fffbd8', 2) + oval(52, 40, 5.6, 5.6, '#ffc51f', 2) + oval(51, 40.5, 2.2, 2.6, K.ink, 0) + line('M43 32.500L59 36', K.ink, 4)) +
      line('M19 50 V58', K.ink, 3.4) + line('M19 50 V58', '#ffe9b0', 1.6) +
      group('translate(23 74) rotate(8)', path('M-7 -18H7L16 -9V11L0 25 -16 11V-9Z', '#fff0cf', 2.6) + path('M-6 -15H6L13 -8V10L0 21.500 -13 10V-8Z', 'velvet', 0) + oval(0, -12, 2, 2, '#fff0cf', 1) + line('M6 -7L-6 9', '#fff', 3.6) + '<circle cx="-6.500" cy="-4" r="3" fill="none" stroke="#fff" stroke-width="2.800"/><circle cx="6.500" cy="6.500" r="3" fill="none" stroke="#fff" stroke-width="2.800"/>'));
  },
  build,
};
