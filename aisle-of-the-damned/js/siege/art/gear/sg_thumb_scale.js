// Thumb on the Scale: greengrocer's scales that cheat for themselves. The hand comes out from behind the dial, leans its thumb on
// one end of the beam, and an empty pan outweighs a tomato. The haft is a leek; the weight underneath has a slice missing.
// The moving meshes share one still pivot and are told apart by their glow: BEAM (with the hand on it), LIGHT, EMPTY, TOMATO, NEEDLE.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const D = Math.PI / 180, BEAM = .12, LIGHT = .1, EMPTY = .08, TOMATO = .22, NEEDLE = .06;
const DIAL = [0, .46, 0], B = [0, .33, .04], TILT = 21, ARM = .222;                                      // the dial's middle, the beam's axle, how far it leans, half its length
const X = ARM * Math.cos(TILT * D), RISE = ARM * Math.sin(TILT * D), HI = [-X, B[1] + RISE, B[2]], LO = [X, B[1] - RISE, B[2]], DROP = .16;

function build(k) {
  const T = k.THREE, mix = k.mix;
  const gold = t => mix(mix('#8c3510', '#f5a21c', wave(0, .55, t)), '#fff0a0', wave(.55, 1, t));
  const lit = (x, y, z, nx, ny, nz) => gold(.5 + ny * .32 + nz * .1 - nx * .06);
  const green = t => mix(mix('#053f3a', '#0fa565', wave(0, .55, t)), '#a5f7a0', wave(.55, 1, t));
  const still = (g, o) => k.add(g, { surface: 'iron', color: lit, ...o });

  // ---- the leek: white in the fist, green above it
  still(k.turn([[.02, -.115], [.027, -.1], [.0245, -.06], [.0235, 0], [.0245, .07], [.03, .11], [.036, .15], [.028, .19]], 9), { color: (x, y, z) => { const s = .5 + .5 * Math.sin(Math.atan2(z, x) * 5); return mix(mix('#fff6d2', '#e3efaa', s * .7), '#2f9a3c', wave(.03, .15, y)); } });
  for (const [a, l, w, out] of [[-90, .125, .036, .5], [-25, .1, .03, .5], [28, .1, .03, .5], [90, .08, .026, .3], [150, .11, .032, .5], [210, .11, .032, .5]])
    still(k.bend(k.plate([[-.6 * w, 0], [.6 * w, 0], [w, l * .35], [w * .8, l * .7], [0, l], [-w * .8, l * .7], [-w, l * .35]], .009, 0, { steps: 1 }), p => { const u = p.y / l; p.z += .03 + u * u * out * l * 1.3 - Math.abs(p.x) * .25; p.y -= u * u * u * l * .25; }),
      { at: [0, .1, 0], rot: [0, a, 0], color: (x, y, z, nx, ny) => mix(mix('#b9d96a', '#1f9a4a', wave(.1, .16, y)), '#9df06a', wave(.03, .1, Math.hypot(x, z)) * .5 + Math.max(0, ny) * .2) });
  // the pound weight, a slice short
  const pound = [[.004, .002]]; for (let i = 0; i <= 13; i++) { const a = (57 + i * 23.3) * D; pound.push([Math.cos(a) * .06, Math.sin(a) * .06]); }
  still(k.plate(pound.reverse(), .066, .009), { at: [0, -.197, 0], rot: [-90, 0, -70], color: (x, y, z, nx, ny, nz) => Math.hypot(x, z) < .02 ? '#7a2a10' : gold(.42 + ny * .3 + wave(-.24, -.15, y) * .2) });
  still(k.turn([[.04, -.166], [.027, -.152], [.025, -.138], [.034, -.13], [.034, -.116], [.02, -.108]], 10));
  // ---- the post
  still(k.turn([[.03, .165], [.036, .172], [.036, .19], [.024, .2], [.021, .24], [.024, .29], [.036, .3], [.04, .33], [.034, .36]], 8), { color: (x, y, z, nx, ny, nz) => y > .197 && y < .297 ? green(.4 + nz * .2 - nx * .15) : lit(x, y, z, nx, ny, nz) });
  still(k.rod(.014, .05, 8), { at: [0, B[1], .03], rot: [90, 0, 0] });

  // ---- the dial, and the glory behind it
  still(k.turn([[0, -.032], [.08, -.03], [.108, -.006], [.106, .02], [.094, .032], [.082, .026], [.08, .014]], 18), { at: DIAL, rot: [90, 0, 0], color: (x, y, z, nx, ny, nz) => { const r = Math.hypot(x, y - DIAL[1]); return r > .097 || z < 0 ? green(.42 + ny * .28 + (z > .01 ? .12 : 0)) : lit(x, y, z, nx, ny, nz); } });
  still(k.turn([[.084, 0], [.045, 0], [0, 0]], 18), { at: [0, DIAL[1], .016], rot: [90, 0, 0], color: (x, y) => mix('#fffbe6', '#f0cf8c', wave(.045, .085, Math.hypot(x, y - DIAL[1]))) });
  const clock = (a, r, z = 0) => [Math.sin(a * D) * r, DIAL[1] + Math.cos(a * D) * r, z];
  for (let i = 0; i < 9; i++) { const a = -128 + i * 32, big = i % 4 === 0; still(k.box(big ? .012 : .008, big ? .024 : .016, .006, 0), { at: clock(a, .066, .018), rot: [0, 0, -a], color: i > 6 ? '#e8202f' : i > 4 ? '#f08a12' : '#0b6b4c' }); }
  still(k.gem(.011), { at: clock(142, .068, .02), color: '#ff2038' });                                  // the stop the needle is jammed on
  for (let i = 0; i < 11; i++) { const a = -140 + i * 24, l = i % 2 ? .055 : .1; if (a > 72 && a < 120) continue;
    still(k.gem(1).scale(.027, l, .017), { at: clock(a, .1, -.006), rot: [0, 0, -a], color: (x, y, z, nx, ny, nz) => { const r = Math.hypot(x, y - DIAL[1]) - .1; return gold(.38 + r * 6 + nz * .1); } }); }
  for (const a of [-44, 4, -92, 52]) still(k.plate([[0, 0], [.022, .03], [0, .07], [-.022, .03]], .01, 0), { at: clock(a - 0, .1, -.004), rot: [10, 0, -a - 14], color: (x, y, z) => green(.35 + (Math.hypot(x, y - DIAL[1]) - .1) * 8) });

  hand(k, mix, gold, lit, green); pans(k, mix, gold, lit, green);
  // the needle
  const n = (g, o) => k.add(g, { surface: 'iron', glow: NEEDLE, part: 'motion', ...o });
  n(k.plate([[-.01, -.026], [.01, -.026], [.0095, .03], [.003, .076], [-.003, .076], [-.0095, .03]], .007, 0).rotateZ(-134 * D), { at: [0, DIAL[1], .027], color: (x, y) => mix('#1d1440', '#5a2a8a', wave(.02, .07, Math.hypot(x, y - DIAL[1]))) });
  n(k.turn([[.017, 0], [.015, .008], [0, .013]], 8), { at: [0, DIAL[1], .027], rot: [90, 0, 0], color: '#ffd24a' });

  const v = new T.Vector3(), find = (pivot, g) => pivot.children.find(m => m.material.userData.glow === g), C = [0, .33, 0];
  // put the point that was at `from` at `to`, turned as the mesh is turned
  const pin = (m, from, to) => { v.set(...from).multiply(m.scale).applyEuler(m.rotation); m.position.set(to[0] - v.x - C[0], to[1] - v.y - C[1], to[2] - v.z - C[2]); };
  const turned = (p, a) => { const c = Math.cos(a), s = Math.sin(a), x = p[0] - B[0], y = p[1] - B[1]; return [B[0] + x * c - y * s, B[1] + x * s + y * c, p[2]]; };
  return { pivot: C, animate({ t, walk, hit, cast, pivot }) {
    const beam = find(pivot, BEAM), light = find(pivot, LIGHT), empty = find(pivot, EMPTY), tom = find(pivot, TOMATO), needle = find(pivot, NEEDLE);
    if (!beam || !light || !empty || !tom || !needle) return;
    // the honest end creeps up; the thumb notices and leans on it
    const beat = t % 5, creep = wave(1.6, 3.3, beat) * wave(3.55, 3.4, beat), shove = wave(3.4, 3.55, beat) * wave(4.3, 3.6, beat), press = Math.max(hit, cast * (.45 + .45 * Math.sin(t * 7)));
    const a = (creep * 9 + Math.sin(t * 19) * creep * .7 - shove * 4 + Math.sin(t * 1.5) * .8) * (1 - press) * D - press * 13 * D;
    beam.rotation.set(0, 0, a); pin(beam, B, B);
    const hop = Math.max(press * .042, wave(3.42, 3.6, beat) * wave(3.86, 3.62, beat) * .022), step = Math.sin(t * 8.5) * walk, sway = Math.sin(t * 1.9);
    light.rotation.set((step * 13 + Math.sin(t * 2.3) * 2) * D, 0, (sway * 2.5 + Math.sin(t * 8.5 + 1) * walk * 6 + hit * 9 * Math.sin(t * 24)) * D); pin(light, HI, turned(HI, a));
    empty.rotation.set((-step * 15 + Math.sin(t * 2.1 + 2) * 2) * D, 0, (Math.sin(t * 1.7 + 2) * 3 + Math.sin(t * 8.5 + 2) * walk * 6 - hit * 8 * Math.sin(t * 22)) * D); pin(empty, LO, turned(LO, a));
    tom.rotation.copy(light.rotation); const h = turned(HI, a); pin(tom, HI, [h[0], h[1] + hop, h[2] + hop * .5]);
    needle.rotation.set(0, 0, (Math.sin(t * 31) * 1.6 + creep * 26) * D - hit * Math.PI * 4 - cast * (1 - hit) * 5 * (1 + Math.sin(t * 5))); pin(needle, DIAL, DIAL);
  } };
}

// ---- the beam, and the hand that leans on it. One solid piece: it turns about the axle and nobody sees the shoulder.
function hand(k, mix, gold, lit, green) {
  const add = (g, o) => k.add(g, { surface: 'iron', glow: BEAM, part: 'motion', color: lit, ...o });
  add(k.plate([[-.19, -.011], [-.1, -.015], [-.045, -.03], [0, -.034], [.045, -.03], [.1, -.015], [.19, -.011], [.19, .011], [.1, .015], [.045, .026], [0, .03], [-.045, .026], [-.1, .015], [-.19, .011]], .034, .007), { at: B, rot: [0, 0, -TILT],
    color: (x, y, z, nx, ny, nz) => Math.abs(nz) > .9 ? green(.5 + (y - B[1] + x * .404) * 8) : lit(x, y, z, nx, ny, nz) });
  add(k.turn([[.034, 0], [.034, .01], [.022, .018], [0, .022]], 9), { at: [0, B[1], B[2] + .014], rot: [90, 0, 0] });
  add(k.ball(.02, 7, 4), { at: HI });
  add(k.turn([[0, -.018], [.02, -.016], [.046, .012], [.04, .017], [0, .01]], 11), { at: LO });

  // the fist, knuckles outward and little finger on top: it is upside down
  const F = [LO[0] + .014, .498, .004], ROW = .0425, skin = (x, y, z, nx, ny, nz) => { const f = ((y - F[1]) / ROW + 2) % 1, crease = Math.min(f, 1 - f); return gold(.42 + ny * .2 + nz * .16 + wave(0, .32, crease) * .26 - wave(.03, -.01, z) * .1); };
  add(k.bend(k.ball(1, 8, 6), p => { const q = v => Math.sign(v) * Math.abs(v) ** .7; p.x = q(p.x) * .078 - .012; p.y = q(p.y) * .087; p.z = q(p.z) * .055; }), { at: F, color: (x, y, z, nx, ny, nz) => gold(.42 + ny * .3 + Math.abs(nz) * .14) });
  for (let i = 0; i < 4; i++) { const y = F[1] + (i - 1.5) * ROW, s = [.96, 1.03, 1.03, .92][i], e = [.97, 1.03, 1, .9][i];
    add(k.tube([[F[0] - .02, y, F[2] - .04], [F[0] + .055 * e, y, F[2] - .05], [F[0] + .092 * e, y, F[2] - .008], [F[0] + .078 * e, y, F[2] + .05], [F[0] + .03, y, F[2] + .068], [F[0] - .026 * e, y, F[2] + .057]], u => .0248 * s * (.9 + .15 * Math.abs(Math.cos(u * 9.4))) * (u > .99 ? .4 : u > .87 ? .92 : 1), 8, 6), { color: skin }); }
  // the thumb: short, fat, and very sure of itself
  const P = [[F[0] - .026, F[1] - .04, .03], [F[0] - .02, F[1] - .09, .05], [F[0] - .014, F[1] - .13, .058], [LO[0] + .002, LO[1] + .06, .054], [LO[0] - .002, LO[1] + .012, .042]];
  add(k.tube(P, u => u < .5 ? .05 - .009 * wave(.15, .5, u) : .041 + .0095 * wave(.5, .74, u) - .016 * wave(.86, 1, u), 10, 10), { color: (x, y, z, nx, ny, nz) => gold(.5 + nz * .22 - nx * .16 + ny * .12) });
  const nail = [LO[0] + .002, LO[1] + .056, .0965];
  add(k.bend(k.ball(1, 10, 5), p => { p.z = p.z * .011 - p.x * p.x * .02 + .002; p.y = (p.y + (p.y < 0 ? -.15 * (1 - p.x * p.x) : 0)) * .036; p.x *= .034; }), { at: nail, rot: [3, 0, 0], color: (x, y, z, nx, ny) => y < nail[1] - .02 ? '#fff6ee' : mix('#e01463', '#ff8fbe', .35 + (y - nail[1]) * 14 + ny * .3) });
  add(k.plate([[-.0035, -.012], [.0035, -.009], [.0035, .012], [-.0035, .009]], .004, 0), { at: [nail[0] - .012, nail[1] + .007, nail[2] + .0095], color: '#ffffff' });
  // its ring
  add(k.ring(.0445, .0115, 12, 5), { at: [LO[0] - .001, F[1] - .124, .057], rot: [84, 0, 0] });
  add(k.gem(.031), { at: [LO[0], F[1] - .124, .11], scale: [1, .85, .6], color: (x, y, z, nx, ny) => mix('#04693f', '#b4ffcf', .5 + ny * .5 - nx * .3) });
  // the cuff: velvet, a gold band and a great deal of lace
  add(k.turn([[.018, -.045], [.021, .032], [.055, .041], [.063, .052]], 10), { at: [.068, F[1] - .01, -.008], rot: [0, 0, -82], color: (x, y, z, nx, ny, nz) => green(.3 + ny * .3 + nz * .16) });
  add(k.turn([[.062, 0], [.069, .003], [.069, .014], [.062, .017]], 10), { at: [.11, F[1] - .005, -.006], rot: [0, 0, -82] });
  add(k.bend(k.turn([[.05, 0], [.078, .004], [.097, .022], [.055, .02]], 20), p => { const a = Math.atan2(p.z, p.x), w = wave(.055, .097, Math.hypot(p.x, p.z)); p.y += Math.cos(a * 7) * .011 * w; }), { at: [.124, F[1] - .003, -.004], rot: [0, 0, -84], color: (x, y, z) => mix('#8f9fe0', '#ffffff', wave(.055, .084, Math.hypot(y - F[1], z))) });
  // the back of the hand wears a plate and a stone
  add(k.plate([[-.042, -.044], [.022, -.058], [.048, 0], [.022, .058], [-.042, .044]], .018, .006), { at: [F[0] - .004, F[1], F[2] - .068], color: (x, y, z, nx, ny) => gold(.6 + ny * .3) });
  add(k.gem(.026), { at: [F[0] - .002, F[1], F[2] - .078], scale: [1, 1, .6], color: (x, y, z, nx, ny) => mix('#067a4a', '#9dffc0', .5 + ny * .5) });
}

function pans(k, mix, gold, lit, green) {
  for (const [glow, H] of [[LIGHT, HI], [EMPTY, LO]]) {
    const add = (g, o) => k.add(g, { surface: 'iron', glow, part: 'motion', color: lit, ...o }), y = H[1] - DROP;
    add(k.turn([[0, -.036], [.045, -.03], [.08, .001], [.088, .004], [.085, .013], [.076, .012], [.05, -.01], [0, -.02]], 14), { at: [H[0], y, H[2]], color: (x, yy, z, nx, ny, nz) => { const r = Math.hypot(x - H[0], z - H[2]); return r > .074 ? gold(.75 + ny * .25) : ny > 0 ? gold(.35 + wave(.07, .0, r) * .5) : green(.5 + nx * .1 + nz * .2 + ny * .15); } });
    add(k.ring(.012, .005, 7, 4), { at: [H[0], H[1] - .022, H[2]] });
    for (const a of [-32, 90 + 122, 90]) { const e = [Math.cos(a * D) * .08, .01 - DROP, -Math.sin(a * D) * .08];
      const n = 6; for (let i = 0; i < n; i++) { const u = (i + .5) / n, q = k.gem(1).scale(i % 2 ? .0085 : .005, .0155, i % 2 ? .005 : .0085); q.rotateZ(Math.atan2(e[0], .13)); q.rotateX(-Math.atan2(e[2], .13)); add(q, { at: [H[0] + e[0] * u, H[1] - .03 + (e[1] + .03) * u, H[2] + e[2] * u], color: i % 2 ? '#ffe07a' : '#d98a1c' }); } }
  }
  const y = HI[1] - DROP, add = (g, o) => k.add(g, { surface: 'iron', glow: LIGHT, part: 'motion', ...o });
  // the cushion and its little throne, and the ticket on a string
  const back = (e, d, z, color) => add(k.plate([[-.034 - e, 0], [.034 + e, 0], [.047 + e, .062], [.028 + e * .6, .086 + e], [0, .1 + e * 1.4], [-.028 - e * .6, .086 + e], [-.047 - e, .062]], d, 0), { at: [HI[0], y, HI[2] + z], rot: [-6, 0, 0], color });
  back(.009, .012, -.05, (x, yy) => gold(.45 + (yy - y) * 4)); back(0, .01, -.044, (x, yy) => mix('#35107c', '#9a4cff', (yy - y) * 9));
  add(k.bend(k.ball(1, 12, 5), p => { const q = Math.abs(p.x * p.z) * 2; p.y *= .021 * (1 - .35 * q); p.x *= .05 * (1 + .3 * q); p.z *= .05 * (1 + .3 * q); }), { at: [HI[0], y + .004, HI[2]], rot: [0, 12, 0], color: (x, yy, z, nx, ny) => mix('#3d1190', '#a45cff', .4 + ny * .5) });
  add(k.plate([[-.029, -.066], [.029, -.066], [.029, -.008], [.012, .008], [-.012, .008], [-.029, -.008]], .008, 0), { at: [HI[0] - .02, y - .038, HI[2] + .055], rot: [0, 0, 8], color: (x, yy) => mix('#ffd21f', '#fff6b0', (yy - y + .1) * 14) });
  add(k.rod(.017, .014, 9), { at: [HI[0] - .0148, y - .075, HI[2] + .055], rot: [90, 0, 0], color: '#e8202f' });
  const T0 = [HI[0], y + .063, HI[2]], tom = (g, o) => k.add(g, { surface: 'rubber', glow: TOMATO, part: 'motion', ...o });
  tom(k.bend(k.ball(1, 12, 8), p => { const r = Math.hypot(p.x, p.z), dip = p.y > 0 ? .3 * Math.max(0, 1 - r * 2.2) : 0; p.y = (p.y * .9 - dip) * .043; p.x *= .045; p.z *= .045; }), { at: T0, color: (x, yy, z, nx, ny, nz) => mix(mix('#a80a2c', '#ff2a1c', wave(-.8, .2, ny)), '#ff9a5c', wave(.3, 1, ny * .7 + nz * .45 - nx * .4) * .6) });
  for (let i = 0; i < 5; i++) tom(k.plate([[0, 0], [.011, .012], [0, .04], [-.011, .012]], .006, 0).rotateX(-82 * D), { at: [T0[0], T0[1] + .036, T0[2]], rot: [0, i * 72 + 10, 0], color: (x, yy, z) => mix('#0a7a3a', '#7be04a', wave(0, .035, Math.hypot(x - T0[0], z - T0[2]))) });
  tom(k.tube([[0, .03, 0], [.003, .045, 0], [.012, .056, .002]], .0045, 3, 5), { at: T0, color: '#2f9a3c' });
  tom(k.bend(k.ball(1, 7, 4), p => { p.x *= .012; p.y *= .008; p.z *= .004; }), { at: [T0[0] - .017, T0[1] + .019, T0[2] + .036], rot: [-32, -24, 28], color: '#ffffff' });
}

export default {
  id: 'sg_thumb_scale', name: "Thumb on the Scale", base: 'relic', slot: 'off_hand', cls: 'mender',
  note: 'One pound exactly. Please do not look at the thumb.',
  hold: { turn: 0, tilt: -15, grip: 'lute' }, sky: 'mint',
  icon: K => {
    const { path, face, line, oval, star, group } = K, INK = '#140c1f', G = '#ffc83a', RAYS = [-128, -100, -72, -44, -16, 12, 40, 150, 180];
    const pan = (x, y, w) => path('M' + (x - w) + ' ' + y + 'H' + (x + w) + 'Q' + (x + w * .7) + ' ' + (y + 9) + ' ' + x + ' ' + (y + 9) + 'Q' + (x - w * .7) + ' ' + (y + 9) + ' ' + (x - w) + ' ' + y + 'Z', '#12a86a', 2.6) + path('M' + (x - w - 1.5) + ' ' + (y - 2.4) + 'H' + (x + w + 1.5) + 'V' + (y + 1.6) + 'H' + (x - w - 1.5) + 'Z', G, 2.2);
    const chain = (x, y, w, h) => { const d = 'M' + (x - w) + ' ' + (y + h) + 'L' + x + ' ' + y + 'L' + (x + w) + ' ' + (y + h); return line(d, INK, 4.6) + line(d, '#ffe07a', 2); };
    return group('translate(2.6 4) scale(.94)',
      // the leek and the post
      path('M39 79H49L50 101H38Z', '#f6f3cf', 2.6) + line('M42 85V99', '#c9dd94', 2) + path('M40 50H48V80H40Z', '#0fa565', 2.6) + line('M42.400 60V74', '#8df0b0', 1.8) +
      path('M44 86Q33 82 29 70Q38 71 41 77Q42 70 44 66Q46 70 47 77Q50 71 59 70Q55 82 44 86Z', '#43c04c', 2.6) + face('M44 83Q36 79 32 72.500Q39 74 44 83Z', '#b4f28a') +
      // the glory and the dial, its needle hard over
      RAYS.map((a, i) => group('translate(44 35) rotate(' + a + ')', path('M-5.500 -17L0 ' + (i % 2 ? -27 : -32) + ' 5.500 -17Z', i % 2 ? '#43c04c' : 'brass', 2.4))).join('') +
      oval(44, 35, 19, 19, '#0fa565', 2.8) + line('M29 27Q34 19 43 18.500', '#9af5b8', 2.4) + oval(44, 35, 14, 14, '#fff3d0', 2.2) + line('M34.500 35H37 M37.300 28.300L39 30 M44 25.500V28 M50.700 28.300L49 30', '#0b6b4c', 2.2) + line('M53.500 38Q52 43 47.500 44.500', '#ff2a34', 3.4) + line('M44 35L51 42.500', INK, 3.6) + oval(44, 35, 2.8, 2.8, G, 1.6) +
      // the honest side
      chain(13, 47, 11, 25) + path('M4 72Q3 58 13 55Q23 58 22 72Z', '#7a35d8', 2.4) + oval(13, 64.500, 9.600, 8.800, '#ff2f26', 2.6) + face('M6.500 63Q7 58.500 11.500 58.300Q8.500 60.500 8.500 64Z', '#ffd9c4') + path('M13 58.500L6.500 56.500 11 55 13 51 15 55 19.500 56.500Z', '#43c04c', 1.8) + pan(13, 73, 12) +
      // the other side, with nothing in it
      chain(74, 71, 11, 17) + pan(74, 89, 13) +
      // the beam
      path('M11 44.500L42 53 76 67V73L43 65 11 50Z', '#0fa565', 2.8) + line('M15 47.500L42 56 70 67.500', '#9af5b8', 1.800) + oval(12.500, 47, 3.800, 3.800, G, 2.2) + oval(43.500, 58.500, 6, 6, G, 2.4) + face('M40 58Q40.500 55 43.500 54.800Q42 56.500 42 58.500Z', '#fff6c0') +
      // the hand of the house
      path('M55 21L64 18V41L55 38Z', '#0c8f5a', 2.6) + path('M64 13Q69 15 67.500 19.500Q71 23 68.500 27Q71.500 31 68.500 35Q71 40 67 42.500Q64.500 47 61 44Q59 30 60.500 15Q61.500 12.500 64 13Z', '#ffffff', 2.6) + line('M64 20V24 M64.500 31V37', '#a9b8ee', 1.8) +
      path('M68 15Q80 10 92 13Q99 16 97 23Q100.500 28 97.500 32.500Q99 39 94.500 42.500L84.500 44Q82.500 48 83 54Q86 62 82 69Q74.500 74 67 69Q63.500 62 66.500 54Q67 48 66 41Q66 26 68 15Z', G, 3) +
      face('M69 40Q68.500 28 70.500 17Q75 15 78 15Q73.500 28 75 42Q74.500 50 72 55Q69 62 70 67.500Q66 63 68.500 54.500Q70 47 69 40Z', '#fff0a4') + face('M83 45Q82 50 82 54Q85 62 81 68Q79.500 69.500 77.500 70Q81 60 78.500 53Q79 46 83 45Z', '#e08a18') +
      line('M80 21.500H97 M79.500 29.500H98 M80 37.300H97.500', '#8c3510', 2.6) + line('M83 17.500Q89 16 93 17.500 M83 25.500H93 M83 33.300H93', '#fff6c4', 1.9) +
      path('M64.500 48Q75 51.500 85.500 48L85 53Q75 56.500 65 53Z', '#fff0a4', 2) + path('M75 45.500L80.500 51 75 57 69.500 51Z', '#19c97c', 2) + face('M75 47.500V54.500L71.500 51Z', '#c8ffdf') +
      path('M69.500 62.500Q70 58.500 74.500 58.500Q79 58.500 79.500 62.500Q79.500 69 74.500 69.500Q69.500 69 69.500 62.500Z', '#ff4f97', 1.9) + line('M72.300 61.500V65', '#ffffff', 1.8)) +
      star(12, 18, .8) + star(28, 90, .6);
  },
  build,
};
