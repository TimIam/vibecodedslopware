// The Tusk That Found It: one huge boar tusk, cracked and mended with gold, swung as a pick. Its root is still in the mossy
// muzzle it grew from, and that still works: it sniffs about, and snorts spores on a hit. No eyes: mushrooms grow there now.
// The tusk sweeps out to -x and forward to +z, so it reads from the front, the side and over the shoulder.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const HEAD = [-.13, .82, .06], NOSE = [-.13, .80, .225];          // middle of the muzzle; where the snout joins it

function build(k) {
  const T = k.THREE, mix = k.mix, D = Math.PI / 180, V = (x, y, z) => new T.Vector3(x, y, z), h = p => [HEAD[0] + p[0], HEAD[1] + p[1], HEAD[2] + p[2]];
  // a sheet from f(i 0..n, j 0..m) -> [x, y, z]; joined: the last row meets the first without a seam
  const sheet = (n, m, f, joined = false) => {
    const p = [], ix = [], off = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) > 1e-6;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) p.push(...f(i, j));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; if (off(a, a + 1) && off(a, b)) ix.push(a, a + 1, b); if (off(b, b + 1) && off(a + 1, b + 1)) ix.push(b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    if (joined) { const N = g.attributes.normal; for (let j = 0; j <= m; j++) { const e = n * (m + 1) + j, v = V(N.getX(j) + N.getX(e), N.getY(j) + N.getY(e), N.getZ(j) + N.getZ(e)).normalize(); N.setXYZ(j, v.x, v.y, v.z); N.setXYZ(e, v.x, v.y, v.z); } }
    return g;
  };
  const aim = dir => { const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...dir).normalize())); return [e.x / D, e.y / D, e.z / D]; };      // turns +y to look along dir
  const GLOW = { surface: 'mushroom_cap', glow: .42 };

  // ---- the tusk, and a way to put things on it: skin(u along, a round (0 the outer curve, 90 the front), lift)
  const path = new T.CatmullRomCurve3([[.03, -.06, .04], [-.12, -.055, .10], [-.27, .035, .145], [-.41, .105, .19], [-.535, .075, .24], [-.61, -.07, .29], [-.615, -.24, .325], [-.565, -.40, .34]].map(p => V(...h(p))));
  const side = V(.38, 0, .92).normalize(), fat = u => .003 + .104 * Math.pow(1 - u, .62) * (1 - .12 * Math.exp(-(((u - .1) / .1) ** 2)));
  const skin = (u, a, lift = 0) => {
    const t = path.getTangentAt(Math.min(1, u)), o = V().crossVectors(t, side).normalize(), f = V().crossVectors(o, t).normalize(), c = Math.cos(a * D), s = Math.sin(a * D);
    const r = fat(u) * (1 + .10 * Math.cos(3 * a * D)) + lift, p = path.getPointAt(Math.min(1, u));
    return { p: p.addScaledVector(o, c * r).addScaledVector(f, s * r).toArray(), n: V().addScaledVector(o, c).addScaledVector(f, s).toArray(), t: t.toArray() };
  };
  const NU = 20, NA = 8;
  k.add(sheet(NA, NU, (i, j) => skin(j / NU, i / NA * 360).p, true), { surface: 'bone', color: (x, y, z, nx, ny) => {
    const along = Math.min(1, Math.hypot(x - HEAD[0], z - HEAD[2]) / .72), grain = .5 + .5 * Math.sin((x * 60 + y * 38) + 3 * Math.sin(z * 30));
    let c = mix(mix('#a8703a', '#f6d9a0', wave(.12, .42, along)), '#fffaea', wave(.35, .85, along));
    c = c.lerp(new T.Color('#c98a4a'), grain * .2 * (1 - along * .8)); return c.lerp(new T.Color('#7c4a5c'), wave(.1, -.9, ny) * .42).lerp(new T.Color('#fffdf0'), wave(.5, 1, ny) * .3);
  } });
  // mended: two gold bands with a rolled lip, and gold run into the cracks between them
  const gold = (x, y, z, nx, ny) => mix('#b4600f', '#ffe48c', ny * .55 + .5);
  for (const [u, w, l] of [[.335, .028, .014], [.60, .024, .012]]) k.add(sheet(8, 5, (i, j) => skin(u + w * [-1, -.9, -.45, .45, .9, 1][j], i * 45, [-.004, l, l * .45, l * .45, l, -.004][j]).p, true), { surface: 'gold', color: gold });
  // a crack: a straight-edged ribbon from [u, angle, half width] to the next, its middle raised
  const seam = pts => k.add(sheet(2, pts.length - 1, (i, j) => { const [u, a, w] = pts[j]; return skin(u, a + (i - 1) * w / fat(u) / D, i === 1 ? .009 : -.002).p; }), { surface: 'gold', color: (x, y, z, nx, ny) => mix('#e8931c', '#fff3ac', ny * .5 + .55) });
  seam([[.35, 88, .012], [.39, 58, .014], [.425, 96, .014], [.47, 54, .014], [.51, 92, .014], [.55, 60, .013], [.60, 84, .011]]);
  seam([[.425, 96, .011], [.455, 128, .009], [.49, 146, .002]]); seam([[.47, 54, .011], [.485, 18, .009], [.53, -4, .002]]);
  seam([[.33, 84, .011], [.28, 112, .009], [.23, 104, .002]]);
  seam([[.60, 268, .011], [.54, 292, .013], [.49, 256, .013], [.43, 290, .013], [.38, 258, .013], [.34, 274, .011]]);

  // ---- the haft: a root that took its time, wrapped in hide, the end of it closed round one more truffle
  const calm = y => wave(.10, .3, Math.abs(y)), wx = y => calm(y) * .014 * Math.sin(y * 11 + .4) + HEAD[0] * wave(.12, .62, y), wz = y => calm(y) * .015 * Math.sin(y * 8.5 + 2) + HEAD[2] * .6 * wave(.12, .62, y);
  const knots = [-.30, .22, .47], thick = y => .0238 + calm(y) * (.013 + .014 * knots.reduce((m, q) => m + Math.exp(-(((y - q) / .035) ** 2)), 0)) + .02 * wave(.55, .75, y);
  k.add(sheet(7, 18, (i, j) => { const y = -.66 + j * (1.40 / 18), a = -i / 7 * Math.PI * 2, r = thick(y) * (1 + calm(y) * .17 * Math.sin(a * 3 + y * 15)); return [wx(y) + Math.cos(a) * r, y, wz(y) - Math.sin(a) * r]; }, true), { surface: 'fur', color: (x, y, z) => {
    const a = Math.atan2(z - wz(y), x - wx(y)), g = .5 + .5 * Math.sin(a * 3 + y * 15 + 1.2); let c = mix('#3f2030', '#b87444', g * .85);
    return c.lerp(new T.Color('#7ea03c'), wave(.35, .7, y) * .55 * (1 - g * .5)).lerp(new T.Color('#7a4128'), (1 - calm(y)) * .8);
  } });
  const root = (pts, r) => k.add(k.tube(pts, t => r * (1 - .7 * t), 5, 4), { surface: 'fur', color: (x, y, z, nx, ny) => mix('#4a2433', '#c08150', ny * .4 + .45) });
  for (let i = 0; i < 4; i++) { const a = i * 90 * D + .5, at = (r, y, tw = 0) => [wx(-.66) + Math.cos(a + tw) * r, y, wz(-.66) + Math.sin(a + tw) * r]; root([at(.012, -.62), at(.050, -.68, .1), at(.068, -.745, .3), at(.048, -.81, .6), at(i % 2 ? .012 : .038, i % 2 ? -.852 : -.855, i % 2 ? .9 : 1.1)], .021); }
  root([[wx(.24), .23, wz(.24)], [wx(.24) + .06, .30, .02], [wx(.34) + .07, .39, .045], [wx(.44) + .045, .45, .07]], .017);

  // ---- truffles: warty, black, lit from inside where the skin splits
  const truffle = (at, r, seed = 1, a = 9, b = 7) => {
    const n = [], g = k.bend(k.ball(r, a, b), v => { const q = Math.round(Math.atan2(v.z, v.x) / Math.PI / 2 * a + a) % a, w = Math.round(Math.acos(Math.max(-1, Math.min(1, v.y / r))) / Math.PI * b), up = w === 0 || w === b ? .8 : hash(q * 3 + seed, w * 5 + seed); n.push(up); v.multiplyScalar(.86 + .24 * wave(.1, .6, up)); });
    const ix = g.index.array; let i = 0; k.add(g, { ...GLOW, at, color: (x, y, z, nx, ny) => { const up = n[ix[i++]]; return mix(mix('#f08cff', '#3b1f26', wave(.03, .13, up)), '#a8735c', wave(.5, 1, up) * .75 + Math.max(0, ny) * .3 * wave(.2, .4, up)); } });
  };
  truffle(path.getPointAt(.775).toArray(), .098, 4, 12, 9);
  truffle([wx(-.66), -.757, wz(-.66)], .058, 7, 8, 6);
  { const s = skin(.215, 48, .0); truffle(s.p, .058, 2, 8, 6); }

  // ---- leaves: folded down the middle, two faces
  const leaf = (at, dir, face, len, wide, hue = 0) => {
    const y = V(...dir).normalize(), z = V(...face).addScaledVector(y, -V(...face).dot(y)).normalize(), x = V().crossVectors(y, z), W = [.12, .8, 1, .62, 0], E = [0, .27, .52, .78, 1];
    for (const f of [1, -1]) k.add(sheet(4, 2, (i, j) => { const s = (f > 0 ? j - 1 : 1 - j), w = wide * W[i] * s, up = Math.abs(s) * wide * W[i] * .45 + len * .28 * E[i] ** 2 + f * .002; return V(...at).addScaledVector(y, len * E[i] * (s ? .97 : 1)).addScaledVector(x, w).addScaledVector(z, up).toArray(); }), { surface: 'fur', color: (px, py, pz) => { const q = V(px - at[0], py - at[1], pz - at[2]), e = Math.abs(q.dot(x)) / wide, t = q.dot(y) / len; return mix(mix('#f2ff9a', hue ? '#8ad83c' : '#4cc04a', wave(0, .4, e)), hue ? '#ffe45a' : '#b8f05a', wave(.3, 1, t) * .7); } });
  };
  // the prize: a rosette of leaves behind the truffle the point went through
  { const u = .70, c = path.getPointAt(u), t = path.getTangentAt(u); for (let i = 0; i < 7; i++) { const s = skin(u, i / 7 * 360 + 10, 0); leaf(c.clone().addScaledVector(V(...s.n), .02).toArray(), V(...s.n).addScaledVector(t, .28).toArray(), t.clone().negate().toArray(), .145, .044, i % 2); } }

  // ---- the muzzle
  const mossy = (x, y, z, nx, ny) => { const n = .5 + .5 * Math.sin(x * 47 + z * 31 + 2 * Math.sin(y * 43)), up = wave(-.35, .75, ny + (n - .5) * .9); return mix(mix('#5a3044', '#a0643c', n), mix('#3f9440', '#c8ee58', n * .7 + ny * .3), up); };
  k.add(k.bend(k.ball(1, 12, 8), v => { const f = wave(-.2, 1, v.z); v.set(v.x * (.178 - .04 * f), v.y * (.18 - .045 * f) - .01 * f, v.z * .195); }), { surface: 'fur', at: HEAD, color: mossy });
  // locks of bristle: a bent three-sided spike each
  const lock = (at, dir, len, wide, sag, tip) => { const d = V(...dir).normalize(), x = V(0, 1, 0).cross(d); if (x.length() < .1) x.set(1, 0, 0); x.normalize(); const y = V().crossVectors(d, x), s = V(...at);
    k.add(sheet(3, 2, (i, j) => { const t = [0, .55, 1][j], a = i * 120 * D + Math.PI / 2, w = wide * [1, .8, 0][j]; return s.clone().addScaledVector(d, len * t).addScaledVector(x, Math.cos(a) * w).addScaledVector(y, Math.sin(a) * w * .6).add(V(0, -sag * len * t * t, 0)).toArray(); }), { surface: 'fur', color: (px, py, pz) => mix('#4a2a3a', tip, wave(.15, .95, Math.hypot(px - at[0], py - at[1], pz - at[2]) / len)) }); };
  // the mane, from the crown down the back of the haft
  for (let i = 0; i < 8; i++) { const u = i / 7, y = HEAD[1] + .15 - .42 * u, z = HEAD[2] - .115 - .05 * Math.sin(u * 3) + .10 * wave(.45, .9, u); for (const s of i === 5 || i === 7 ? [-1, 1] : [0]) lock([HEAD[0] * (1 - .25 * u) + s * .055, y, z], [s * .9, s ? -1 : 1.2 - 1.3 * u, s ? -.5 : -.8], .21 - .06 * u, .044, .1, i % 3 ? '#f0a23c' : '#ffd27a'); }
  // the beard, and hide cuffs
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 38 * D; lock(h([Math.sin(a) * .10, -.115, Math.cos(a) * .10 + .01]), [Math.sin(a) * .7, -1, Math.cos(a) * .7], .14, .045, .1, '#a9cf4a'); }
  const cuff = (y, w, n) => { k.add(k.turn([[thick(y) - .002, y - w], [thick(y) + .013, y - w * .8], [thick(y) + .010, y], [thick(y) + .013, y + w * .8], [thick(y) - .002, y + w]], 9), { surface: 'fur', at: [wx(y), 0, wz(y)], color: (x, py) => mix('#6a2f2a', '#dc8a48', (py - y) / w * .5 + .5) }); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; lock([wx(y) + Math.cos(a) * .03, y - w * .7, wz(y) + Math.sin(a) * .03], [Math.cos(a) * .75, -1, Math.sin(a) * .75], .075, .022, 0, '#ffc874'); } };
  cuff(-.17, .038, 7); cuff(-.50, .045, 7);
  // the other tusk: a stump, gold on the end
  k.add(k.tube([h([.08, -.065, .11]), h([.14, -.06, .145]), h([.17, -.005, .17])], u => .040 - .009 * u, 4, 7), { surface: 'bone', color: (x, y) => mix('#a8682f', '#fff0cc', (y - .74) * 14) });
  k.add(k.turn([[.034, -.02], [.038, -.008], [.035, .014], [.02, .03], [0, .034]], 7), { surface: 'gold', at: h([.172, .0, .172]), rot: aim([.35, 1, .3]), color: gold });

  // ---- mushrooms: a frilled violet cap, or a trumpet
  const shroom = (at, dir, r, tall, kind = 0, n = 14, waves = 7) => {
    const P = kind ? [[.26, -.25], [.27, .3], [.6, .78], [1, 1.0], [.6, .84], [0, .4]] : [[.3, -.25], [.28, .48], [1, .5], [.88, .86], [.45, 1.08], [0, 1.12]], N = [];
    k.add(sheet(n, P.length - 1, (i, j) => { const a = i / n * Math.PI * 2, [q, y] = P[j], rim = wave(.45, 1, q), f = Math.cos(a * waves); N.push(q); const R = r * q * (1 + (kind ? .11 : .06) * rim * f); return [Math.cos(a) * R, y * tall + rim * f * r * (kind ? .17 : .13), Math.sin(a) * R]; }, true), { ...GLOW, at, rot: aim(dir), color: (x, y, z) => {
      const d = V(x - at[0], y - at[1], z - at[2]), w = V(...dir).normalize(), up = d.dot(w) / tall, out = Math.sqrt(Math.max(0, d.lengthSq() - (up * tall) ** 2)) / r;
      if (kind) return up < .5 && out > .1 ? mix('#e9c8ff', '#8a3fe0', wave(.2, .7, out)) : mix('#7a2fd8', '#f7b6ff', wave(.45, 1.05, out));
      return up < .5 ? mix('#fbe6ff', '#c77bf2', wave(.2, .9, out)) : mix('#8a35ee', '#ffb8f4', wave(.72, 1.02, out)).lerp(new T.Color('#5a1fc0'), wave(.5, 0, out) * .5);
    } });
  };
  const onTusk = (u, a, r, tall, kind, n, w, tip = 0) => { const s = skin(u, a, -.004); shroom(s.p, V(...s.n).addScaledVector(V(...s.t), tip).toArray(), r, tall, kind, n, w); };
  { const at = h([-.01, .125, .07]), up = [-.05, 1, .42], q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...up).normalize()); shroom(at, up, .16, .135, 0, 20, 5);
    for (const [a, d, e] of [[62, .60, .024], [118, .74, .017], [5, .74, .018], [100, .28, .016], [185, .66, .021], [285, .62, .022]]) { const n = V(Math.cos(a * D) * d, 1, Math.sin(a * D) * d).normalize(), c = V(Math.cos(a * D) * d * .16, (.152 - .05 * d ** 2.4), Math.sin(a * D) * d * .16).applyQuaternion(q); k.add(k.ball(1, 6, 3), { ...GLOW, at: [at[0] + c.x, at[1] + c.y, at[2] + c.z], rot: aim(n.applyQuaternion(q).toArray()), scale: [e, .008, e], color: '#ffe0fb' }); } }            // the cap over its eyes
  shroom(h([.10, .115, -.02]), [.5, 1, -.1], .08, .11, 0, 12, 4);
  onTusk(.21, -14, .088, .125, 0, 12, 4, -.1); onTusk(.275, 8, .07, .10, 1, 12, 4, .1); onTusk(.40, -4, .088, .12, 1, 15, 5, .1); onTusk(.485, 6, .058, .085, 0, 9, 3, .2); onTusk(.555, -8, .045, .07, 1, 9, 3, .2);

  // ---- the snout (sniffs) with its ring, and the ears (prick)
  const M = { surface: 'skin', part: 'motion' }, n0 = p => [NOSE[0] + p[0], NOSE[1] + p[1], NOSE[2] + p[2]], tilt = -14;
  const wet = (x, y, z, nx, ny, nz) => mix(mix('#b83a5c', '#ff9aa6', ny * .5 + .55), '#ffd9d6', wave(.35, .95, ny) * .7);
  const barrel = [[.112, -.06], [.108, .01], [.094, .032], [.102, .05], [.092, .072], [.122, .098], [.126, .122], [.110, .138], [0, .132]];
  k.add(k.bend(k.turn(barrel, 12), v => { v.set(v.x * 1.1, -v.z * (v.z > 0 ? .8 : .92), v.y); }), { ...M, at: NOSE, rot: [tilt, 0, 0], color: wet });
  const onNose = (x, y, z) => { const q = V(x, y, z).applyEuler(new T.Euler(tilt * D, 0, 0)); return n0([q.x, q.y, q.z]); };
  for (const s of [1, -1]) k.add(k.ball(1, 8, 4), { ...M, at: onNose(s * .052, .010, .134), rot: [tilt, 0, s * -14], scale: [.026, .038, .010], color: (x, y) => mix('#7a1c40', '#2a0716', (y - onNose(0, .010, .134)[1]) * 26 + .3) });
  k.add(k.ring(.056, .012, 12, 5), { ...M, at: onNose(0, -.066, .142), rot: [18, 0, 0], color: (x, y, z, nx, ny) => mix('#c06a10', '#fff0a0', ny * .55 + .5) });
  for (const s of [1, -1]) { const dir = V(s * 1.15, 1, -.05).normalize(), x = V(1, 0, -s * .75).addScaledVector(dir, -dir.dot(V(1, 0, -s * .75))).normalize(), z = V().crossVectors(x, dir), at = V(...h([s * .125, .075, .0]));
    for (const f of [1, -1]) k.add(sheet(4, 2, (i, j) => { const q = (j - 1) * f, t = i / 4, w = .078 * [.6, 1, .9, .55, 0][i]; return at.clone().addScaledVector(dir, .20 * t).addScaledVector(x, w * q).addScaledVector(z, Math.abs(q) * w * .75 + .05 * t * t - (f > 0 ? 0 : .012 * (1 - t))).toArray(); }), { ...M, color: (px, py, pz) => { const t = V(px, py, pz).sub(at).dot(dir) / .20, e = Math.abs(V(px, py, pz).sub(at).dot(x)) / .07; return f > 0 ? mix('#ff7890', '#ffd0c8', t).lerp(new T.Color('#5a3034'), wave(.65, 1, e)) : mix('#5f8a34', '#6a3a34', wave(.1, .7, t)); } }); }

  // ---- spores, two streams of them, waiting in the nostrils
  for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, d = .03 + .021 * i, a = hash(i, 3) * 6.28, w = .008 + d * .34; k.add(new T.IcosahedronGeometry(.012 + .012 * hash(i, 8), 0), { surface: null, glow: .5, part: 'motion', at: onNose(s * (.052 + d * .35) + Math.cos(a) * w, .02 + Math.sin(a) * w, .12 + d), color: i % 3 ? '#b04cf5' : '#ff9cf0' }); }

  return { pivot: NOSE, animate({ t, walk, power, pivot }) {
    const [nose, puff] = pivot.children, c = t % 3.4, sniff = wave(0, .1, c) * wave(1.15, .95, c) * (1 - power), q = Math.sin(c * 21) * sniff;       // three quick sniffs, then a small sneeze of spores
    const put = (m, rx, ry, rz, x, y, z) => { m.rotation.set(rx, ry, rz); m.scale.set(x, y, z); m.position.fromArray(NOSE).multiply(m.scale).applyEuler(m.rotation).negate(); };      // turn and stretch about the root of the snout
    const ry = .13 * Math.sin(t * .8) + .10 * sniff * Math.sin(t * 1.9);
    put(nose, -.12 * sniff - .30 * power, ry, .05 * Math.sin(t * 1.3) + .03 * walk * Math.sin(t * 9), 1 + .06 * q + .10 * power, 1 + .08 * q + .16 * power, 1 - .07 * q + .28 * power);
    const out = Math.max(0, 1 - Math.abs(c - 1.55) / .45) * .55 * (1 - power), z = Math.max(out, Math.min(1, power * 1.25)), g = .35 + z;
    puff.visible = z > .02; put(puff, -.12 - .2 * power, ry, .15 * Math.sin(t * 5), g, g, g);
  } };
}

export default {
  id: 'sg_found_tusk', name: "The Tusk That Found It", base: 'great_weapon', slot: 'main_hand', cls: 'butcher',
  note: 'It can still smell truffles. It cannot stop smelling truffles.',
  hold: { turn: 0, tilt: 0 }, sky: 'mint',
  icon: K => {
    const { path, face, line, oval, group, repeat, star } = K;
    const leaf = (x, y, a, z) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + z + ')', path('M0 1Q-8 -8 0 -22Q8 -8 0 1Z', '#58c23c', 2) + face('M0 -1Q6 -9 0 -19Z', '#c8f56a'));
    const trumpet = (x, y, a, z) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + z + ')', path('M-3.500 2Q-3 -8 -12 -17Q-6 -21 0 -18Q6 -21 12 -17Q3 -8 3.500 2Z', '#c07bff', 2.4) + path('M-12 -17Q-7 -23 -3 -20Q0 -24 4 -20Q8 -23 12 -17Q6 -13 0 -15Q-6 -13 -12 -17Z', '#ffc4fa', 2));
    const head = b => group('translate(17.500 12) scale(.78)', b);
    return group('translate(5.5 6) scale(.91)',
      head(
      // haft, mane, ears, beard, the mossy head
      path('M60 62Q66 82 80 112L93 108Q80 80 76 60Z', '#a4582c', 3) + face('M64 66Q70 86 82 109L86 107Q74 84 70 66Z', '#e29a55') + path('M67 84 85 78 88 86 71 92Z', '#ffc469', 2.400) +
      path('M74 20 90 10 87 23 98 24 91 34 99 42 88 45 94 56 80 56Z', '#e79a35', 2.4) +
      path('M82 32Q86 16 98 13Q100 30 88 42Z', '#ff96a6', 2.6) + face('M87 33Q90 23 95.500 18Q96 29 89 37Z', '#c73f63') +
      leaf(50, 60, 208, .85) + leaf(80, 61, 152, .85) + leaf(58, 65, 192, .9) + leaf(72, 65, 168, .9) +
      path('M42 44Q44 22 66 22Q90 22 91 44Q90 66 67 67Q44 66 42 44Z', '#3f9a3c', 2.8) + face('M46 42Q48 27 66 26Q86 27 87 42Q76 32 66 33Q54 32 46 42Z', '#a5e04c')) +
      // the tusk, out to its point
      path('M58 64C44 66 41 45 33 42C25 40 21 52 23 64Q23 78 16 93Q8 78 7 60C5 34 16 13 33 13C49 13 52 27 60 34Z', '#fff4d6', 3.2) +
      face('M58 62C44 63 43 42 34 39.500C24 37 19 50 20.500 64Q20.500 76 16 88Q15 76 15.500 62C16 44 22 31 34 32C46 34 48 47 60 52Z', '#e2ab62') + face('M10 56C10 34 19 17 33 16.500Q41 17 45 22Q36 19.500 29 23C18 29 14 42 13.500 58Z', '#ffffff') +
      line('M42 15.500Q36 27 40 45', '#8a4a10', 7) + line('M42 15.500Q36 27 40 45', '#ffc93c', 4) + line('M8 45Q15 45 23 50', '#8a4a10', 6) + line('M8 45Q15 45 23 50', '#ffc93c', 3.400) +
      line('M38 27 32 21 30 31 23 25 21 36 14 33 14 45', '#8a4a10', 4) + line('M38 27 32 21 30 31 23 25 21 36 14 33 14 45', '#ffd957', 2.200) +
      // the prize
      leaf(9, 58, -72, .72) + leaf(21, 58, 72, .72) + leaf(12, 57, -28, .66) + leaf(18, 57, 28, .66) +
      path('M15 54Q20 53 22 57Q27 58 26 63Q29 68 25 71Q24 77 18 76Q13 80 9 76Q3 76 4 70Q0 65 4 61Q5 55 10 56Q12 53 15 54Z', '#4a2430', 2.8) + face('M7 61Q12 56 18 58Q21 60 20 63Q13 61 9 66Q6 65 7 61Z', '#96604f') + line('M11 71 15 66 19 70 22 65 M15 66 14 62', '#e27bff', 2.200) +
      // mushrooms
      trumpet(27, 17.500, -14, .82) + trumpet(12.500, 27, -48, .56) +
      head(path('M61 24H73V34H61Z', '#f4d8ff', 2) +
      path('M35 30Q36 6 66 4Q95 6 96 30Q91 36 85 31Q79 38 73 32Q66 39 59 32Q52 38 46 31Q40 36 35 30Z', '#8f3df0', 3) + face('M39 29Q41 10 64 8Q50 14 47 28Q43 32 39 29Z', '#e3a0ff') + face('M50 28Q53 13 68 9Q60 18 60 29Q55 33 50 28Z', '#b566ff') + line('M37 29Q41 32 46 27Q52 34 59 28Q66 35 73 28Q79 34 85 27Q91 32 94 29', '#ffc4fa', 2.600) + oval(78, 15, 4, 3, '#ffd9fb', 0) + oval(86, 22, 2.400, 2, '#ffd9fb', 0) +
      // the snout
      oval(66, 51, 21, 17, '#ff8fa0', 3.2) + face('M48 47Q52 36.500 66 36.500Q80 36.500 84 47Q76 40.500 66 40.500Q56 40.500 48 47Z', '#ffd0d0') + face('M47 55Q52 66 66 66Q80 66 85 55Q78 62 66 62Q54 62 47 55Z', '#d14a70') +
      group('translate(58 50) rotate(12)', oval(0, 0, 4, 6, '#3a0a20', 1)) + group('translate(74 50) rotate(-12)', oval(0, 0, 4, 6, '#3a0a20', 1)) +
      line('M61 58C52 72 80 72 71 58', '#140c1f', 7.500) + line('M61 58C52 72 80 72 71 58', '#ffc93c', 4) + line('M60 64Q61 68 65 68.500', '#fffad2', 1.600))) +
      star(41, 80, .95) + star(88, 16, .6);
  },
  build,
};
