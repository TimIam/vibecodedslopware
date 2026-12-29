// The Swine Who Found It, cast in gold and hung on a belt as a door knocker: the buckle is its face, the ring in its nose swings and
// knocks. The hide strap still grows moss, the hips wear rose enamel plates, what it found rides in a pouch, and its tail is at the back.
// Angles go round the hips: 0 in front, 90 the hero's left, 180 behind. Above y 0 the forearms pass at .29 or so: the sides stay flat there.
const D = Math.PI / 180, wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = i => { const s = Math.sin(i * 127.1 + 4.7) * 43758.5453; return s - Math.floor(s); };
const polar = (a, r, y) => [Math.sin(a * D) * r, y, Math.cos(a * D) * r];
const ROUND = [.262, .276, .292, .289, .283, .245, .22];      // the strap, every 30 degrees from front to back: tight behind, a cape hangs there
const R = a => { const q = off(a) / 30, i = Math.min(5, Math.floor(q)), t = q - i; return ROUND[i] + (ROUND[i + 1] - ROUND[i]) * t; };
const off = a => Math.abs(((a + 540) % 360) - 180), up = a => .014 * wave(75, 20, off(a)), foot = a => -.016 * wave(75, 0, off(a)) + .03 * wave(115, 160, off(a));      // how much the top and the foot of it rise

// Under a cape (the Shift Lead's) the whole girdle is worn a notch tighter and further forward, or the cloth hangs through it.
function tighten(pivot) {
  const node = pivot.parent; if (node.userData.tight) return;
  let o = node.parent; while (o && !o.isBone) o = o.parent;
  if (!o) return;      // standing in the shop window, or not put on yet
  node.userData.tight = true; while (o.parent?.isBone) o = o.parent;
  if (o.getObjectByName('sp_cape_1')) { node.scale.set(.96, 1, .92); node.position.z += .016; }
}

function smith(k) {
  const T = k.THREE, mix = k.mix;
  // a sheet from f(i, j) -> [x, y, z], i going round to the left and j up: it looks outwards. joined: the last i meets the first
  const sheet = (ni, nj, f, { flip = false, joined = false } = {}) => {
    const p = [], ix = [], off = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) > 1e-6;
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) p.push(...f(i, j));
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = i * (nj + 1) + j, b = a + nj + 1; if (off(a, b)) ix.push(...(flip ? [a, a + 1, b] : [a, b, a + 1])); if (off(a + 1, b + 1)) ix.push(...(flip ? [b, a + 1, b + 1] : [b, b + 1, a + 1])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    if (joined) { const N = g.attributes.normal, v = new T.Vector3(); for (let j = 0; j <= nj; j++) { const e = ni * (nj + 1) + j; v.set(N.getX(j) + N.getX(e), N.getY(j) + N.getY(e), N.getZ(j) + N.getZ(e)).normalize(); N.setXYZ(j, v.x, v.y, v.z); N.setXYZ(e, v.x, v.y, v.z); } }
    return g;
  };
  // gold: burnt where it is deep (0..1), pale where it is rubbed
  const gold = (deep, bright) => mix(mix('#ffb727', '#8a3a10', deep), '#fff2ac', bright);
  const rose = (deep, bright) => mix(mix('#dc2a5c', '#54103c', deep), '#ffb0b8', bright);
  return { T, mix, sheet, gold, rose, V: (x, y, z) => new T.Vector3(x, y, z) };
}

// ---- the belt, and all that hangs on it
function belt(k) {
  const { T, mix, sheet, gold, rose, V } = smith(k), N = 15, step = 360 / N;
  // hide below, a roll of moss above that closes on the waist
  const strap = [[-.004, -.052], [.006, -.02], [.004, .062]], roll = [[0, .056], [.021, .070], [.014, .110], [-.026, .128], [-.085, .108]];
  const tuft = (i, j) => (j === 1 || j === 2 ? (hash((i % N) * 3 + j) - .5) * .02 : 0);
  k.add(sheet(N, 2, (i, j) => polar(i * step, R(i * step) + strap[j][0], strap[j][1] + (j === 2 ? up(i * step) + .004 : foot(i * step))), { joined: true }), { surface: 'hide', color: (x, y, z) => { const a = Math.atan2(x, z) / D, n = .5 + .5 * Math.sin(a * .31 + 2 * Math.sin(a * .11)); return mix(mix('#b4552c', '#7a2d25', n * .7), '#43182a', wave(.02, .06, y) * .8 + wave(-.03, -.06, y) * .5); } });
  k.add(sheet(N, 4, (i, j) => polar(i * step, R(i * step) + roll[j][0] * (j < 3 ? 1 - .6 * wave(120, 165, off(i * step)) : 1) + tuft(i, j) * wave(165, 120, off(i * step)), roll[j][1] + up(i * step) + tuft(i + 7, j)), { joined: true }), { surface: 'fur', color: (x, y, z, nx, ny) => { const n = .5 + .5 * Math.sin(x * 47 + z * 39 + 2 * Math.sin(z * 23)); return mix(mix('#2f6b3a', '#6fae3a', n), '#dcf26a', wave(.1, .95, ny) * (.45 + .4 * n)).lerp(new T.Color('#1d4038'), wave(-.1, -.8, ny) * .7); } });
  k.add(sheet(N, 1, (i, j) => polar(i * step, R(i * step) + (j ? roll[4][0] : -.005), j ? roll[4][1] + up(i * step) : -.056 + foot(i * step)), { flip: true }), { surface: 'hide', color: '#24101f' });          // inside
  k.add(sheet(N, 2, (i, j) => polar(i * step, R(i * step) + [-.006, .015, .003][j] * (1 - .5 * wave(120, 165, off(i * step))), [-.062, -.049, -.030][j] + foot(i * step)), { joined: true }), { surface: 'gold', color: (x, y, z, nx, ny) => gold(wave(.2, -.7, ny) * .8, wave(.1, .9, ny) * .7) });

  // it walked over the strap: gold trotter prints
  for (const a of [47, 135]) for (const s of [1, -1]) k.add(k.gem(.021), { surface: 'gold', at: polar(a + s * 2.7, R(a) + .004, .012), rot: [0, a, s * -9], scale: [.62, 1.15, .5], color: (x, y, z, nx, ny) => gold(.1, .35 + .4 * ny) });

  // the plates: rose enamel in a gold rim, the upper over the lower
  const lame = (mid, half, r0, r1, top, low, side) => {
    const n = 5, at = (i, v, o = 0) => { const u = i / n * 2 - 1, foot = low + (side - low) * Math.abs(u) ** 2.2; return polar(mid + u * half, r0 + (r1 - r0) * wave(top, low, foot + (top - foot) * v) + o, foot + (top - foot) * v); };
    k.add(sheet(n, 2, (i, j) => at(i, j / 2, j === 1 ? .008 : 0)), { surface: 'gold', color: (x, y, z, nx, ny) => { const v = (y - low) / (top - low); return rose(wave(.45, 1, v) * .75 + wave(.25, 0, v) * .25, wave(.25, .5, v) * wave(.8, .5, v) * .55); } });
    k.add(sheet(n, 2, (i, j) => { const p = at(i, 0, [-.014, .012, .008][j]); p[1] += [-.004, -.006, .014][j]; return p; }), { surface: 'gold', color: (x, y, z, nx, ny) => gold(wave(.1, -.8, ny) * .8, wave(0, .9, ny) * .8) });
    k.add(sheet(1, 1, (i, j) => at(i * n, j, -.012), { flip: true }), { surface: 'gold', color: '#3a1028' });
  };
  for (const s of [1, -1]) { lame(s * 92, 30, .312, .338, -.03, -.138, -.075); lame(s * 92, 36, .297, .33, .034, -.062, -.012); }

  // the pouch on the right, and what it found
  const A = -80, P = polar(A, .3, 0), along = (d, r, y) => { const p = polar(A, r, y); return [p[0] + Math.cos(A * D) * d, y, p[2] - Math.sin(A * D) * d]; };
  k.add(k.turn([[0, -.150], [.062, -.138], [.094, -.085], [.078, -.022], [.052, .012], [.074, .046]], 8), { surface: 'hide', at: P, rot: [0, A, 0], scale: [1, 1, .62], color: (x, y, z, nx, ny) => mix(mix('#d98240', '#8a3d2a', wave(.1, -.14, y)), '#ffcf86', wave(.1, .8, ny) * .5).lerp(new T.Color('#4a1c26'), wave(.03, 0, Math.abs(y - .012)) * .7) });
  k.add(k.ring(.055, .009, 7, 3), { surface: 'gold', at: [P[0], .012, P[2]], rot: [90, 0, 0], scale: 1, color: (x, y, z, nx, ny) => gold(.2, .3 + .5 * ny) });
  const truffle = (at, r, a, b, seed) => { const up = [], g = k.bend(k.ball(r, a, b), v => { const q = Math.round(Math.atan2(v.z, v.x) / Math.PI / 2 * a + a) % a, w = Math.round(Math.acos(Math.max(-1, Math.min(1, v.y / r))) / Math.PI * b), h = w === 0 || w === b ? .7 : hash(q * 3 + w * 17 + seed); up.push(h); v.multiplyScalar(.85 + .25 * h); }), ix = g.index.array; let i = 0;
    k.add(g, { surface: 'mushroom_cap', glow: .42, at, color: (x, y, z, nx, ny) => { const h = up[ix[i++]]; return mix(mix('#ee7dff', '#3b1f26', wave(.22, .42, h)), '#b57a5e', wave(.4, 1, h) * .6 + Math.max(0, ny) * .3); } }); };
  truffle(along(-.012, .312, .072), .052, 7, 5, 3); truffle(along(.046, .305, .052), .034, 5, 4, 9);

  // violet mushrooms in the moss
  const shroom = (at, dir, r, tall, n = 6) => { const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...dir).normalize()), e = new T.Euler().setFromQuaternion(q);
    k.add(k.turn([[.3, -.3], [.28, .45], [1, .5], [.78, .92], [0, 1.1]].map(p => [p[0] * r, p[1] * tall]), n), { surface: 'mushroom_cap', glow: .42, at, rot: [e.x / D, e.y / D, e.z / D], color: (x, y, z) => { const d = V(x - at[0], y - at[1], z - at[2]).applyQuaternion(q.clone().invert()), u = d.y / tall, o = Math.hypot(d.x, d.z) / r; return u < .55 ? mix('#fbe6ff', '#c77bf2', wave(.3, .95, o) * wave(.4, .52, u)) : mix('#7a2be4', '#ffb4f2', wave(.7, 1.0, o)); } }); };
  shroom(polar(58, .285, .075), [.6, 1, .5], .058, .075, 9); shroom(polar(74, .28, .085), [.7, 1, .1], .036, .05); shroom(polar(-50, .275, .075), [-.4, 1, .5], .038, .055);

  // eyes for the buckle (they glow, so they are made here)
  for (const s of [1, -1]) k.add(k.gem(.019), { surface: 'mushroom_cap', glow: .42, at: grown([s * .058, -.014, .344]), rot: [0, s * 20, s * 22], scale: [1.7, 1, .8], color: (x, y) => mix('#a03cf0', '#ffd0ff', wave(-.03, -.005, y)) });

  // behind: the tail, one curl of it, flat enough for a cape
  k.add(k.tube([[0, .0, -.212], [.012, .026, -.228], [.034, .052, -.232], [.056, .032, -.236], [.040, .006, -.240], [.012, .014, -.244], [-.012, .046, -.240], [-.042, .058, -.236]], u => .0145 * (1 - .5 * u), 9, 4), { surface: 'gold', color: (x, y, z, nx, ny) => rose(wave(.1, -.9, ny) * .6, wave(.1, 1, ny) * .6) });
  return { pivot: [0, 0, 0], animate({ pivot }) { tighten(pivot); } };
}

// ---- the buckle: a boar who has been polished by nervous hands
const GROW = 1.14, grown = p => [p[0] * GROW, (p[1] + .04) * GROW - .04, p[2]], NOSE = grown([0, -.106, .428]);       // the face is drawn small and made larger
function boar(bench) {
  const T0 = bench.THREE, k = { ...bench, add(geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, ...o }) {
    const g = geo.clone().applyMatrix4(new T0.Matrix4().compose(new T0.Vector3(...at), new T0.Quaternion().setFromEuler(new T0.Euler(...rot.map(a => a * D))), new T0.Vector3(...[scale].flat(), ...(Array.isArray(scale) ? [] : [scale, scale]))));
    const q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, ...grown([q.getX(i), q.getY(i), q.getZ(i)]));
    bench.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, ...n) => color(x / GROW, (y + .04) / GROW - .04, z, ...n) : color });
  } };
  const { T, mix, sheet, gold, rose, V } = smith(k), M = { surface: 'gold' }, C = [0, -.03];
  // the mane stands round the face like the rays of a sun, longest on the crown
  const spike = (from, to, tip, w, bright) => { const a = V(...from), d = V(...to).sub(a), x = V(0, 0, 1).cross(d).normalize(), y = V().crossVectors(d, x).normalize();
    k.add(sheet(3, 2, (i, j) => { const u = -i * 120 * D - Math.PI / 2, q = [1, .82, 0][j] * w, c = j === 2 ? V(...tip) : j ? V(...to) : a.clone(); return c.addScaledVector(x, Math.cos(u) * q).addScaledVector(y, Math.sin(u) * q * .7).toArray(); }), { ...M, color: (px, py, pz, nx, ny, nz) => { const o = Math.hypot(px, py - C[1]); return gold(wave(.12, .07, o) * .85 + wave(.3, -.6, nz) * .3, wave(.12, .19, o) * bright); } }); };
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 36, c = Math.cos(a * D), s = Math.sin(a * D), L = .168 + .03 * wave(.4, 1, c) - .016 * (i % 2); spike([s * .08, C[1] + c * .075, .275], [s * .122, C[1] + c * .112, .298], [s * L * 1.02 + s * .01, C[1] + c * L * .95 + .012, .272], .034, .9); }
  // the head: half a dome, wide at the cheeks, a hard brow
  const ring = [[1, .262], [.97, .305], [.76, .338], [.42, .352], [0, .354]];
  k.add(sheet(12, 4, (i, j) => { const a = i * 30 * D, [q, z] = ring[j], c = Math.cos(a), s = Math.sin(a); return [c * q * (.106 + .014 * wave(.3, -.6, s)), C[1] + s * q * .104, z + (j === 2 ? .012 * wave(.2, .8, s) - .006 * wave(.8, 1, s) : 0)]; }, { joined: true }), { ...M, color: (x, y, z, nx, ny, nz) => gold(wave(.32, .27, z) * .8 + wave(0, -.9, ny) * .55 + .7 * Math.exp(-(((Math.abs(x) - .05) / .03) ** 2) - (((y + .012) / .022) ** 2)), wave(.2, .85, ny) * .6) });
  for (const s of [1, -1]) {
    k.add(k.ball(1, 5, 3), { ...M, at: [s * .056, .024, .343], rot: [0, s * 16, s * 24], scale: [.056, .0165, .027], color: (x, y, z, nx, ny) => gold(wave(.1, -.7, ny), wave(0, .9, ny) * .9) });       // it frowns
    // ears: folded, rose inside
    const at = [s * .078, .045, .29], dir = V(s * .95, .85, .1).normalize(), x = V(s * .5, -.6, 0).addScaledVector(dir, -V(s * .5, -.6, 0).dot(dir)).normalize(), z = V(0, 0, 1).addScaledVector(dir, -dir.z).normalize();
    for (const f of [1, -1]) k.add(sheet(2, 3, (i, j) => { const t = j / 3, w = .04 * [.7, 1, .72, 0][j], q = i - 1; return V(...at).addScaledVector(dir, .105 * t).addScaledVector(x, q * w).addScaledVector(z, Math.abs(q) * w * .7 + .02 * t * t - (f < 0 ? .007 * (1 - t) : 0)).toArray(); }, { flip: f * s > 0 }), { ...M, color: (px, py, pz, nx, ny) => (f > 0 ? rose(wave(.10, .05, Math.abs(px)) * .8, wave(.12, .16, Math.abs(px)) * .4) : gold(.35, .4 * Math.max(0, ny))) });
    // tusks out of the corners of the mouth, up past the cheeks
    k.add(k.tube([[s * .045, -.118, .352], [s * .098, -.128, .385], [s * .142, -.088, .392], [s * .150, -.028, .378], [s * .132, .022, .366]], u => .003 + .0235 * (1 - u) ** .6, 6, 5), { ...M, color: (px, py, pz, nx, ny) => Math.abs(px) < .085 ? gold(.3, .5 * Math.max(0, ny)) : mix(mix('#d9a565', '#fff3d6', wave(-.125, -.05, py)), '#ffffff', wave(0, .9, ny) * .5) });
  }
  // the snout, tipped up a little to be looked down on; the end of it is enamel
  const tilt = 12, along = p => { const v = V(...p).applyEuler(new T.Euler((90 - tilt) * D, 0, 0)); return [v.x, v.y - .078, v.z + .372]; }, up = V(0, Math.sin(tilt * D), Math.cos(tilt * D)), far = (x, y, z) => (y + .078) * up.y + (z - .372) * up.z;
  k.add(k.turn([[.076, -.045], [.058, .002], [.064, .014], [.056, .028], [.072, .046], [.072, .060], [.060, .068], [0, .065]], 10), { ...M, at: [0, -.078, .372], rot: [90 - tilt, 0, 0], scale: [1.14, 1, .94], color: (x, y, z, nx, ny, nz) => { const o = far(x, y, z), e = Math.hypot(x, y + .092); return o > .062 ? rose(wave(.05, .075, e) * .35, wave(-.12, -.05, y) * .55) : gold(wave(.018, .003, Math.abs(o - .028)) * .8 + wave(.1, -.9, ny) * .6, wave(.1, .95, ny) * .8 * wave(.0, .012, o)); } });
  for (const s of [1, -1]) k.add(new T.CircleGeometry(1, 7), { ...M, at: along([s * .027, .0695, -.006]), rot: [-tilt, 0, s * -16], scale: [.0135, .021, 1], color: '#3a0a22' });
  k.add(k.ball(1, 6, 3), { ...M, at: [0, -.133, .345], scale: [.058, .028, .045], color: (x, y, z, nx, ny) => gold(.45 + wave(.2, -.8, ny) * .5, 0) });       // the lower jaw
  // the ring, and the plate it knocks on
  k.add(k.ring(.044, .0105, 11, 4), { ...M, part: 'motion', at: [0, -.146, .428], color: (x, y, z, nx, ny, nz) => gold(wave(.2, -.8, ny) * .5, .25 + .6 * wave(-.1, .9, ny + nz * .4)) });
  return { pivot: NOSE, animate({ t, walk, hit, cast, pivot }) {
    tighten(pivot);
    const knock = t % 7 < 1.1 ? Math.abs(Math.sin(t % 7 / 1.1 * Math.PI * 2)) : 0, power = Math.max(hit, cast);       // twice, and it waits
    pivot.rotation.set(-(.06 + .5 * knock * (1 - power) + Math.min(1, walk) * .28 * Math.abs(Math.sin(t * 9)) + 1.15 * power), 0, .07 * Math.sin(t * 1.6) + .12 * Math.min(1, walk) * Math.sin(t * 9));
  } };
}

export default {
  id: 'sg_swine_girdle', name: "Girdle of the Swine", base: 'plate_waist', slot: 'waist', cls: 'butcher',
  note: 'Knock twice. It already knows what is in your pockets.',
  sky: 'mint',
  icon(K) {
    const { path, face, line, oval, star, group, mirror } = K;
    const shroom = (x, y, a, z) => group('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + z + ')', path('M-4 0H4V-9H-4Z', '#fbe6ff', 2) + path('M-13 -8Q-12 -22 0 -22Q12 -22 13 -8Q6 -4 0 -7Q-6 -4 -13 -8Z', '#8f3df0', 2.6) + face('M-9 -10Q-8 -18 0 -19Q-4 -15 -4 -9Z', '#dba0ff'));
    return shroom(13, 37, -12, .95) + shroom(88, 36, 14, .85) +
      // the strap, its moss, the plates
      path('M1 38Q50 56 99 38V63Q50 82 1 63Z', '#a8482a', 3) + path('M1 31Q8 26 13 31Q19 28 25 34Q50 40 75 34Q81 28 87 31Q92 26 99 31V44Q50 60 1 44Z', '#4f9a35', 2.6) + face('M3 34Q8 29 13 34Q19 31 25 37V41Q12 38 3 36ZM97 34Q92 29 87 34Q81 31 75 37V41Q88 38 97 36Z', '#c9ee5c') +
      mirror(path('M2 57Q13 62 27 62Q28 78 15 89Q3 81 2 57Z', 'gold', 2.8) + path('M6 62Q14 65 23 65.500Q22 76 15 83Q7 77 6 62Z', '#e8406c', 1.6) + face('M8 64.500Q13 66.500 20 67Q14 71 10.500 75Q8 70 8 64.500Z', '#ffa9b4')) +
      // the head: the mane
      group('translate(8 5) scale(.84)', path('M50 2 56 13 67 5 69 17 82 13 80 25 92 28 84 37 94 46 82 51 86 63 74 64 72 76 50 80 28 76 26 64 14 63 18 51 6 46 16 37 8 28 20 25 18 13 31 17 33 5 44 13Z', '#e88a1c', 3) + face('M50 8 55 18 65 11 67 22 78 18 76 29 86 31 78 38 50 40 22 38 14 31 24 29 22 18 33 22 35 11 45 18Z', '#ffd45a') +
      mirror(path('M31 27Q17 23 12 9Q30 7 40 20Z', 'gold', 2.6) + face('M30 23Q21 20 17.500 12.500Q28 12 35 20Z', '#f0567c')) +
      // the face
      path('M50 17Q74 17 77 38Q80 58 71 68Q61 76 50 76Q39 76 29 68Q20 58 23 38Q26 17 50 17Z', 'gold', 3) + face('M50 20Q70 20 74 36Q62 28 50 31Q38 28 26 36Q30 20 50 20Z', '#fff6c0') +
      mirror(path('M27 44Q35 40 44 48Q38 54 31 51Z', '#5b1fa8', 2) + face('M31 46Q36 44 41 48Q37 51 33 49.500Z', '#f3a8ff') + path('M24 34Q36 33 47 45L44 49Q35 41 25 42Z', '#c9660f', 2.2) +
        path('M34 69Q17 74 12 57Q10 45 17 34Q19 50 24 55Q29 60 36 58Z', '#fff4d6', 2.8) + face('M34 66Q20 69 15.500 57Q14 52 15 46Q19 57 24 60Q29 63 34 62Z', '#e0aa66')) +
      // the snout and the ring
      oval(50, 62, 20.500, 15.500, 'gold', 3) + oval(50, 61.500, 16, 11.500, '#ff7f98', 1.8) + face('M37 58Q41 52 50 52Q59 52 63 58Q56 55 50 55Q44 55 37 58Z', '#ffd2d4') +
      mirror(group('translate(43.500 61) rotate(12)', oval(0, 0, 3.600, 5.200, '#3a0a20', 0))) +
      line('M45 68C31 97 69 97 55 68', '#140c1f', 9.500) + line('M45 68C31 97 69 97 55 68', '#ffc02e', 5.500) + line('M42.500 77Q40 86 47 88', '#fffad2', 1.900)) + star(90, 88, .8) + star(9, 12, .6);
  },
  wear: [{ on: 'hips', build: belt }, { on: 'hips', at: [0, 0, -.012], build: boar }],
};
