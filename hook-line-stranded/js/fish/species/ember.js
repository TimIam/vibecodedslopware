// The Ember Isles: five blue-water pelagics over the volcanic drop-off, and the coelacanth that lives in the lava caves.
// Schema: docs/FISH.md. Lengths are body lengths (snout tip to tail base = 1); y = 0 is snout level.
// Billfish: t = 0 is the tip of the LOWER jaw, the bill is extra in front of it (how billfish are measured).

// three keels on a scombrid tail stalk: the big one in the middle, two small ones converging behind it
const keels = (big, t0 = 0.86, t1 = 0.95) => (t, v, { gauss, smooth }) => big * gauss(v - 0.5, 0.075) * smooth(t0, t1, t) * (1 - 0.75 * smooth(0.985, 1, t));
const twoKeels = big => (t, v, { gauss, smooth }) => big * (gauss(v - 0.40, 0.045) + gauss(v - 0.60, 0.045)) * smooth(0.925, 0.965, t) * (1 - 0.6 * smooth(0.99, 1, t));

// melt the bill into the head: wherever the two surfaces come close, the bill swells to meet the skull at a tangent
const bill = k => ({ hi, B, skin, smooth, lerp, clamp }) => {
  const X = B.S.extras[0], n = hi ? 41 * 21 : 9 * 7, end = skin.p.length / 3, yb = X.y;
  for (let i = end - n; i < end; i++) {
    const x = skin.p[i * 3], y = skin.p[i * 3 + 1] - yb, t = skin.p[i * 3 + 2], r = Math.hypot(x, y); if (t < 0.002 || r < 1e-5) continue;
    const s = x / r, c = y / r, up = smooth(-0.25, 0.15, c), inside = q => { const Y = yb + c * q; return Y < B.top(t) && Y > B.bot(t) && Math.abs(s * q) < B.at(t, B.angleAt(t, Y))[0]; };
    let lo = 0, h = 0.2; for (let j = 0; j < 16; j++) { const m = (lo + h) / 2; inside(m) ? lo = m : h = m; }
    const d = clamp(1 - Math.abs(r - lo) / k), grown = Math.max(r, lo) + k * d * d / 4 - 0.0008 * smooth(-k, k, lo - r), q = lerp(r, grown, up), w = smooth(0, 0.05, t);
    skin.p[i * 3] = s * q; skin.p[i * 3 + 1] = yb + c * q; skin.uv[i * 2] = lerp(skin.uv[i * 2], t, w); skin.uv[i * 2 + 1] = lerp(skin.uv[i * 2 + 1], B.V(t, clamp(yb + c * q, B.bot(t), B.top(t))), w * up);
  }
};
// the coelacanth's limbs: turn the engine's round stalks into flat fleshy paddles that thin out into the fan, wearing real scales from the tail stalk
const paddles = n => ({ hi, skin, smooth, lerp }) => {
  const nu = hi ? 14 : 4, nv = hi ? 16 : 6, first = hi ? 231 * 106 : 25 * 16, size = (nu + 1) * (nv + 1); if (skin.p.length / 3 !== first + n * size) return console.error('coelacanth: limb layout changed');
  for (let k = 0; k < n; k++) for (let i = 0; i <= nu; i++) {
    const o = first + k * size + i * (nv + 1), a = i / nu, P = j => [0, 1, 2].map(q => skin.p[(o + j) * 3 + q]), C = [0, 0, 0]; for (let j = 0; j < nv; j++) P(j).forEach((v, q) => C[q] += v / nv);
    const W = P(0).map((v, q) => v - C[q]), l = Math.hypot(...W) || 1, root = lerp(1.3, 1, smooth(0.2, 0.55, a)), fw = root * lerp(1, 0.9, a), fn = root * lerp(1, 0.3, smooth(0.4, 0.95, a));
    for (let j = 0; j <= nv; j++) {
      const d = P(j).map((v, q) => v - C[q]), w = d.reduce((z, v, q) => z + v * W[q] / l, 0), c = j / nv; for (let q = 0; q < 3; q++) { const e = W[q] / l * w; skin.p[(o + j) * 3 + q] = C[q] + e * fw + (d[q] - e) * fn; }
      skin.uv[(o + j) * 2] = 0.79 + 0.125 * a + 0.004 * k; skin.uv[(o + j) * 2 + 1] = 0.54 + 0.38 * (c < 0.5 ? 2 * c : 2 - 2 * c);
    }
  }
};
// billfish pelvics are a few fused rays: a whip, not a fan
const whip = (from, to, sag, color) => ({ type: 'tube', color, flex: 0.03, flat: 0.7, sides: 8, radii: [0.0055, 0.0046, 0.0038, 0.0028, 0.0012], path: Array.from({ length: 12 }, (_, i) => { const q = i / 11; return from.map((v, k) => v + (to[k] - v) * q - (k === 1 ? sag * Math.sin(q * Math.PI) : 0)); }) });
// the tiny scales of a tuna or wahoo vanish into the skin: keep a trace on the back, none on the belly
const fineScales = p => p.shade([[0, '#8a8a8a'], [0.4, '#606060'], [0.6, '#1c1c1c'], [1, '#0c0c0c']], { on: 'scale', comp: 'multiply' });

const mahi_mahi = {
  seed: 41,
  // a bull: the forehead stands almost straight up off the lip, deepest at the nape, one long taper to a thin stalk
  profile: [[0, -0.022, -0.026, 0], [0.006, 0.026, -0.044, 0.014], [0.02, 0.072, -0.056, 0.025], [0.045, 0.105, -0.068, 0.034], [0.09, 0.127, -0.082, 0.042], [0.17, 0.133, -0.098, 0.048], [0.3, 0.127, -0.104, 0.05], [0.5, 0.102, -0.09, 0.043], [0.7, 0.067, -0.063, 0.03], [0.86, 0.038, -0.037, 0.017], [0.95, 0.028, -0.028, 0.0085], [1, 0.032, -0.032, 0.003]],
  mid: [[0, -0.024], [0.08, 0.004], [0.3, 0.008], [1, 0]], roundTop: [[0, 0.95], [0.1, 1.12], [0.5, 1.12], [1, 1]],
  gill: { t: 0.212, v: [0.26, 0.92], vc: 0.6, bulge: 0.045, lift: 0.0034 },
  mouth: { line: [[0, -0.024], [0.03, -0.0285], [0.07, -0.040]], open: 0.55, jut: 0.004, lip: { h: 0.0035, w: 0.007 }, inside: ['#e8b8a8', '#8a3a34', '#1a0707'], teeth: { n: 16, size: 0.0035, width: 0.22, inset: 0.86 } },
  eye: { white: '#8c9c40', t: 0.0945, y: -0.002, r: 0.0152, iris: ['#f4e8a8', '#d8c05a', '#6d7a3a'], pupil: 0.54, metal: 0.6, lid: '#26402c', shadeTop: 0.7 },
  tailBase: 0.04,
  headLines: { opercle: 0.6, pre: 0.6, maxilla: 0.8, cheek: 0.35, nostrilAt: [0.056, 0.010], nostril: 0.9, pores: 0.12 },
  scale: { size: 0.0062, aspect: 1.1, relief: 0.55, glint: 0.8, edge: 0.18, rim: 0.03, pocket: 0.12, vary: 0.26, quant: 0.6, edgeColor: '#2f6a4a', nape: 0.17, striae: 0 },
  lateral: { path: [[0.21, 0.032], [0.26, 0.044], [0.33, 0.036], [0.42, 0.008], [0.52, 0.001], [1, 0]], dark: 0.22, relief: 1.1 },
  skin: { rough: 0.34, silverRough: 0.26, irid: 0.75, iridNm: 330, wet: 0.95, wetRough: 0.11, bump: 0.6, speckle: 0.08, noise: 0.22, hue: 0.16 },
  finSkin: { rough: 0.6, wet: 0.1, normal: 0.7 },
  swim: { style: 'subcarangiform', amp: 0.06 },
  fins: {
    dorsal: { base: [0.075, 0.915], n: 60, res: 1024, cols: 120, rip: [2.2, 0.05], rows: [[0, 0.045, 72], [0.05, 0.098, 66], [0.12, 0.128, 61], [0.22, 0.125, 57], [0.4, 0.098, 53], [0.7, 0.066, 47], [0.92, 0.046, 38], [1, 0.05, 18]], color: ['#0c7f8c', '#0f6fc0', '#1450b8', '#123a90'], alpha: [1, 1], thin: 0, notch: [0, 0.03], segments: 0, relief: 0.7, rayTone: 0.7, blend: 0.1, paint(g, a) { a.across(s => 0.55, 160, '#1c8ad8', 0.35, 60); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(70,215,230,.45)'; g.beginPath(); g.ellipse((i + 0.5) / 60 * 1000, 660 + 160 * Math.sin(i * 1.7), 3, 60, 0, 0, 7); g.fill(); } } },
    anal: { base: [0.5, 0.915], n: 27, rows: [[0, 0.058, -66], [0.05, 0.066, -60], [0.18, 0.044, -56], [0.5, 0.034, -50], [0.9, 0.028, -38], [1, 0.034, -16]], color: ['#c8c84a', '#8ec26a', '#4aa6a0'], alpha: [0.75, 1], thin: 0.15, notch: [0, 0.04], edge: ['#d8ecf0', 60] },
    caudal: { n: 22, rows: [[0, 0.33, 47, -9], [0.06, 0.28, 45, -8], [0.2, 0.17, 35, -4], [0.36, 0.095, 18, 0], [0.5, 0.062, 0, 0], [0.64, 0.095, -18, 0], [0.8, 0.17, -35, 4], [0.94, 0.28, -45, 8], [1, 0.33, -47, 9]], color: ['#e6cc34', '#e8c81c', '#dcc428', '#a8a838'], alpha: [1, 1], thin: 0, fray: 0.008, notch: [0, 0], rayColor: '#a08c1c', blend: 0 },
    pectoral: { at: [0.216, -0.022], span: 0.02, baseAngle: -70, n: 19, out: 20, tuck: 0.97, fray: 0.01, rows: [[0, 0.145, 0, -26], [0.12, 0.13, -3, -24], [0.4, 0.075, -12, -16], [0.75, 0.035, -24], [1, 0.02, -40]], color: ['#8cc050', '#6cc0a8', '#a8dce0'], alpha: [0.8, 1], thin: 0.15, blend: 0.35 },
    pelvic: { at: [0.232, -0.092], span: 0.018, baseAngle: -4, n: 6, spines: 1, out: 10, fray: 0.01, notch: [0, 0.03], rows: [[0, 0.14, -25, 12], [0.3, 0.115, -21, 10], [1, 0.045, -8]], color: ['#d8c83c', '#2a86a0', '#0f3f68'], alpha: [1, 1], thin: 0 },
  },
  paint(p) {
    p.shade([[0, [[0, '#07445a'], [0.18, '#147a5c'], [0.34, '#6ea834'], [0.52, '#c8c838'], [0.72, '#f4e258'], [0.86, '#fcf0a0'], [1, '#fffae0']]],
      [0.3, [[0, '#042648'], [0.12, '#065a80'], [0.25, '#108a5a'], [0.42, '#a0cc2c'], [0.62, '#ffdf30'], [0.82, '#fff08a'], [1, '#fffae0']]],
      [0.7, [[0, '#04284e'], [0.13, '#065c88'], [0.27, '#148a62'], [0.44, '#98c234'], [0.64, '#ffdc30'], [0.84, '#ffee80'], [1, '#fff8d4']]],
      [1, [[0, '#0a4c66'], [0.18, '#1a8474'], [0.32, '#74a838'], [0.48, '#dccc28'], [0.68, '#f8d428'], [0.84, '#fae468'], [1, '#f6e068']]]]);
    p.shade([[0, '#0c0c0c'], [0.18, '#2a2a2a'], [0.36, '#585858'], [0.6, '#565656'], [0.85, '#484848'], [1, '#303030']], { on: 'silver' });
    p.mottle(60, 0.045, ['#18b0b8', '#f4e23a', '#2a8a3c'], { alpha: 0.17, t: [0.05, 0.95], v: [0.08, 0.7] });
    // the lit-up fish: neon blue wash behind the head and through the back
    p.ribbon([[0.22, 0.085], [0.4, 0.078], [0.65, 0.05], [0.95, 0.018]], [0.03, 0.036, 0.024, 0.01], '#0878c4', { alpha: 0.42, blur: 26 });
    p.patch([[0.225, 0.02], [0.3, 0.03], [0.34, -0.02], [0.29, -0.06], [0.235, -0.05]], '#54c6c8', { alpha: 0.3, blur: 34 });
    // blue-black spots, denser in loose rows, with a few electric ones
    p.scatter(250, { t: [0.2, 0.95], v: [0.14, 0.9], min: 0.0115 }, (t, y, r) => { const s = (0.0018 + r() * r() * 0.0036) * (1 - 0.4 * t); r() < 0.3 ? p.spot(t, y, s * 1.15, '#28c4ec', { alpha: 0.85, blur: 2, rag: 0.25 }) : p.spot(t, y, s, '#0c3a6c', { alpha: 0.88, blur: 1.6, rag: 0.25 }); });
    p.scatter(46, { t: [0.05, 0.2], v: [0.25, 0.85], min: 0.013 }, (t, y, r) => p.spot(t, y, 0.0014 + r() * 0.0016, r() < 0.5 ? '#1c8ec4' : '#15506e', { alpha: 0.7, blur: 1.6 }));
    // forehead: olive to blue-green, lips paler
    p.patch([[-0.01, 0.0], [0.01, 0.06], [0.05, 0.11], [0.13, 0.14], [0.14, 0.11], [0.07, 0.07], [0.03, 0.02]], '#0e6a68', { alpha: 0.6, blur: 30 });
    p.ribbon([[0.115, 0.002], [0.15, 0.006], [0.19, 0.0]], [0.008, 0.007, 0.002], '#1e9cc4', { alpha: 0.6, blur: 7 }); p.ribbon([[0.045, 0.008], [0.03, -0.004], [0.012, -0.014]], [0.006, 0.005, 0.002], '#1e9cc4', { alpha: 0.5, blur: 6 });
    p.ribbon([[0.0, -0.028], [0.035, -0.033], [0.068, -0.044]], 0.009, '#d9d49a', { alpha: 0.55, blur: 5 });
  },
};

const wahoo = {
  seed: 47,
  profile: [[0, 0, -0.003, 0], [0.03, 0.013, -0.0135, 0.0105], [0.07, 0.026, -0.026, 0.02], [0.13, 0.043, -0.04, 0.032], [0.21, 0.057, -0.054, 0.042], [0.36, 0.066, -0.066, 0.049], [0.52, 0.062, -0.062, 0.046], [0.7, 0.045, -0.045, 0.034], [0.85, 0.024, -0.024, 0.0195], [0.94, 0.0125, -0.0125, 0.0125], [1, 0.0155, -0.0155, 0.007]],
  mid: [[0, -0.001], [1, 0]],
  tailBase: 0.018,
  displace: keels(0.0055, 0.875, 0.94),
  gill: { t: 0.222, v: [0.2, 0.94], vc: 0.56, bulge: 0.05, lift: 0.0038 },
  mouth: { line: [[0, -0.0015], [0.045, -0.006], [0.098, -0.0165]], open: 0.5, lip: { h: 0.0016, w: 0.004 }, throat: 0.08, dome: 0.008, inside: ['#d8b0a4', '#6a2a28', '#140505'], teeth: { n: 26, size: 0.0042, width: 0.3, inset: 0.93, range: [0.04, 0.9], flat: 0.4, vary: 0.2, lean: 0.05 } },
  eye: { white: '#3e5262', t: 0.118, y: 0.011, r: 0.0128, iris: ['#cfd0b8', '#8f9a96', '#2c3a44'], pupil: 0.6, metal: 0.65, lid: '#1c2c3a', shadeTop: 0.8 },
  headLines: { opercle: 0.6, pre: 0.7, maxilla: 1, cheek: 0.35, nostrilAt: [0.09, 0.02], nostril: 0.7, pores: 0 },
  scale: { size: 0.0052, aspect: 1.0, relief: 0.26, glint: 0.05, edge: 0.1, rim: 0, pocket: 0.06, vary: 0.06, quant: 0, iridVary: 0, edgeColor: '#3a5060', nape: 0.2, striae: 0 },
  lateral: { path: [[0.22, 0.034], [0.36, 0.036], [0.42, 0.03], [0.46, -0.002], [0.52, -0.011], [0.7, -0.005], [1, 0]], dark: 0.3, relief: 1.3 },
  skin: { rough: 0.3, silverRough: 0.2, irid: 0.5, iridNm: 320, wet: 0.95, wetRough: 0.12, wetNormal: 0.1, bump: 0.35, speckle: 0.05, noise: 0.16 },
  swim: { style: 'thunniform', amp: 0.05 },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.235, 0.6], n: 25, spines: 25, spineR: 0.0011, spineColor: '#2a3c50', rows: [[0, 0.036, 60], [0.06, 0.05, 54], [0.3, 0.046, 48], [0.7, 0.043, 44], [0.92, 0.036, 38], [1, 0.02, 24]], color: ['#2a4a68', '#1f3f66', '#16304e'], alpha: [1, 1], thin: 0, notch: [0.3, 0] },
    dorsal2: { kind: 'dorsal', base: [0.635, 0.69], n: 12, rows: [[0, 0.075, 50, -22], [0.15, 0.062, 47, -16], [0.5, 0.032, 38], [1, 0.024, 10]], color: ['#28465e', '#1a3048', '#14263a'], alpha: [1, 1], thin: 0, notch: [0, 0.02] },
    anal: { base: [0.645, 0.70], n: 12, rows: [[0, 0.07, -50, 22], [0.15, 0.058, -47, 16], [0.5, 0.03, -38], [1, 0.022, -10]], color: ['#6c8494', '#33495c', '#1c2f44'], alpha: [1, 1], thin: 0, notch: [0, 0.02] },
    finlet: { kind: 'dorsal', base: [0.707, 0.93], count: 9, each: 0.011, shrink: 0.65, n: 4, sink: 0.003, rows: [[0, 0.028, 30], [0.4, 0.021, 20], [1, 0.019, 6]], color: ['#28465e', '#16283c'], alpha: [1, 1], thin: 0, notch: [0, 0.03] },
    finlet2: { kind: 'anal', share: 'finlet', base: [0.717, 0.932], count: 9, each: 0.011, shrink: 0.65, n: 4, sink: 0.003, rows: [[0, 0.026, -30], [0.4, 0.02, -20], [1, 0.018, -6]] },
    caudal: { n: 22, rows: [[0, 0.178, 66, -16], [0.09, 0.138, 61, -14], [0.26, 0.082, 44, -6], [0.5, 0.042, 0, 0], [0.74, 0.082, -44, 6], [0.91, 0.138, -61, 14], [1, 0.178, -66, 16]], color: ['#3a5468', '#1d3448', '#122336'], alpha: [1, 1], thin: 0, fray: 0.006, notch: [0, 0], bulge: 0.012 },
    pectoral: { at: [0.236, -0.005], span: 0.014, baseAngle: -55, n: 18, out: 18, tuck: 0.97, fray: 0.01, notch: [0, 0], rows: [[0, 0.102, -6, -12], [0.15, 0.078, -8, -11], [0.5, 0.042, -13], [1, 0.012, -22]], color: ['#4a6478', '#33495c', '#22364a'], alpha: [0.85, 1] },
    pelvic: { at: [0.25, -0.056], span: 0.01, baseAngle: 0, n: 6, spines: 1, out: 9, rows: [[0, 0.055, -22], [1, 0.02, -8]], color: ['#c0ccd2', '#8a9aa4'], alpha: [0.7, 0.95] },
  },
  paint(p) {
    fineScales(p);
    p.shade([[0, [[0, '#0c2032'], [0.2, '#1c3e58'], [0.36, '#6a8496'], [0.52, '#c4ced2'], [0.75, '#f0f3f3'], [1, '#fafaf8']]],
      [0.35, [[0, '#071c36'], [0.18, '#0f3c62'], [0.32, '#3c7490'], [0.47, '#a8bcc6'], [0.66, '#f0f4f5'], [1, '#fbfbf9']]],
      [1, [[0, '#081e36'], [0.2, '#123e60'], [0.36, '#44748c'], [0.52, '#a4b6c0'], [0.72, '#d4dcdf'], [1, '#e8ebea']]]]);
    p.shade([[0, '#0c0c0c'], [0.2, '#2c2c2c'], [0.36, '#707070'], [0.5, '#969696'], [0.7, '#747474'], [1, '#404040']], { on: 'silver' });
    // tiger bars: 27 of them, cobalt, crossing the lateral line; some fork or break
    const r = p.r; let t = 0.232;
    for (let i = 0; i < 27; i++) {
      const w = (0.0085 + r() * 0.0065) * (t > 0.8 ? 0.8 : 1), h = p.top(t), low = -h * (0.42 + r() * 0.42), lean = 0.006 + r() * 0.01, k = (r() - 0.5) * 0.008;
      const pts = [[t - 0.002, h * 1.02], [t + k, h * 0.45], [t + lean * 0.5 - k, -h * 0.05], [t + lean, low]];
      p.ribbon(pts, [w * 1.35, w * 1.1, w, w * 0.35], '#0a2f6e', { alpha: 0.86, blur: 3.5, rag: 0.14 }); p.ribbon(pts, [w * 0.7, w * 0.55, w * 0.4, 0.001], '#1148a0', { alpha: 0.5, blur: 5 });
      p.ribbon(pts, [w * 1.2, w, w * 0.9, w * 0.3], '#383838', { on: 'silver', alpha: 0.75, blur: 5 });
      if (r() < 0.34) p.ribbon([[t + k, h * 0.42], [t + 0.011, h * 0.02], [t + 0.014, low * 0.8]], [w * 0.5, w * 0.7, w * 0.2], '#0c3878', { alpha: 0.75, blur: 3.5, rag: 0.14 });
      t += 0.0245 + r() * 0.0065 + (i % 4 === 2 ? 0.002 : 0);
    }
    p.ribbon([[0.25, 0.05], [0.5, 0.046], [0.8, 0.022]], [0.012, 0.014, 0.006], '#1c7fc4', { alpha: 0.35, blur: 16 });
    p.patch([[-0.01, 0.006], [0.05, 0.022], [0.14, 0.05], [0.21, 0.06], [0.2, 0.03], [0.12, 0.022], [0.04, 0.006]], '#10293e', { alpha: 0.6, blur: 14 });
    p.patch([[0.0, -0.004], [0.05, -0.012], [0.1, -0.022], [0.11, -0.036], [0.04, -0.018]], '#8a9aa2', { alpha: 0.55, blur: 10 });
  },
};

const yellowfin_tuna = {
  seed: 53,
  profile: [[0, 0, -0.004, 0], [0.03, 0.026, -0.03, 0.022], [0.08, 0.058, -0.058, 0.046], [0.16, 0.094, -0.09, 0.073], [0.27, 0.121, -0.119, 0.094], [0.4, 0.131, -0.133, 0.1], [0.54, 0.118, -0.121, 0.088], [0.7, 0.076, -0.08, 0.058], [0.83, 0.038, -0.041, 0.032], [0.92, 0.0175, -0.019, 0.0185], [0.965, 0.0145, -0.0155, 0.014], [1, 0.022, -0.022, 0.008]],
  mid: [[0, -0.002], [0.4, 0.004], [1, 0]],
  tailBase: 0.02,
  displace: keels(0.012, 0.87, 0.945),
  gill: { t: 0.285, v: [0.2, 0.93], vc: 0.54, bulge: 0.055, lift: 0.0045 },
  mouth: { line: [[0, -0.002], [0.045, -0.014], [0.092, -0.036]], open: 0.5, lip: { h: 0.003, w: 0.007 }, inside: ['#d8b0a6', '#7a3230', '#160606'], teeth: { n: 18, size: 0.0028, width: 0.25, inset: 0.88 } },
  eye: { white: '#465052', t: 0.118, y: 0.008, r: 0.0205, iris: ['#d2c894', '#8f8a68', '#28323a'], pupil: 0.6, metal: 0.6, lid: '#18222c', shadeTop: 0.8, bulge: 0.0, socket: 0.05 },
  headLines: { opercle: 0.6, pre: 0.6, maxilla: 0.9, cheek: 0.3, nostrilAt: [0.082, 0.028], nostril: 0.6, pores: 0 },
  scale: { size: 0.0058, aspect: 1.05, relief: 0.24, glint: 0.05, edge: 0.1, rim: 0, pocket: 0.06, vary: 0.05, quant: 0, iridVary: 0, edgeColor: '#38424c', nape: 0.24, striae: 0 },
  lateral: { path: [[0.28, 0.062], [0.36, 0.066], [0.46, 0.045], [0.6, 0.018], [0.8, 0.002], [1, 0]], dark: 0.22, relief: 0.8 },
  finSkin: { rough: 0.3, wet: 0.7 },
  skin: { rough: 0.27, silverRough: 0.22, irid: 0.6, iridNm: 310, wet: 0.95, wetRough: 0.12, wetNormal: 0.1, bump: 0.35, speckle: 0.04, noise: 0.16, hue: 0.1 },
  swim: { style: 'thunniform' },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.295, 0.515], n: 13, spines: 13, spineR: 0.0018, spineColor: '#a89a4c', rows: [[0, 0.115, 58], [0.08, 0.108, 54], [0.25, 0.07, 48], [0.55, 0.04, 42], [1, 0.014, 24]], color: ['#8c8a58', '#a89a3c', '#7a7440'], alpha: [0.95, 1], thin: 0.05, notch: [0.18, 0] },
    // the golden sickles
    dorsal2: { kind: 'dorsal', base: [0.545, 0.605], n: 14, steps: 20, rows: [[0, 0.30, 70, -48], [0.12, 0.245, 68, -44], [0.3, 0.125, 62, -30], [0.6, 0.045, 48, -10], [1, 0.026, 14]], color: ['#c9a01c', '#f0c41c', '#f8d028', '#f4c41c'], alpha: [1, 1], thin: 0, fray: 0.006, notch: [0, 0], blend: 0.08, rayTone: 0.85 },
    anal: { base: [0.6, 0.655], n: 14, steps: 20, rows: [[0, 0.30, -72, 50], [0.12, 0.245, -70, 46], [0.3, 0.125, -64, 32], [0.6, 0.045, -50, 10], [1, 0.026, -14]], color: ['#dcb42c', '#f2c820', '#f8d22c', '#f4c41c'], alpha: [1, 1], thin: 0, fray: 0.006, notch: [0, 0], blend: 0.08, rayTone: 0.85 },
    finlet: { kind: 'dorsal', base: [0.622, 0.925], count: 9, each: 0.016, shrink: 0.5, n: 4, sink: 0.003, rows: [[0, 0.04, 34], [0.4, 0.03, 22], [1, 0.027, 6]], color: ['#e8b818', '#f8d01c', '#f8cc18'], alpha: [1, 1], thin: 0, notch: [0, 0.02], edge: ['#1a1a14', 120], blend: 0 },
    finlet2: { kind: 'anal', share: 'finlet', base: [0.672, 0.928], count: 9, each: 0.016, shrink: 0.5, n: 4, sink: 0.003, rows: [[0, 0.038, -34], [0.4, 0.029, -22], [1, 0.026, -6]] },
    caudal: { n: 24, steps: 18, rows: [[0, 0.255, 72, -26], [0.08, 0.205, 68, -24], [0.22, 0.12, 54, -10], [0.5, 0.045, 0, 0], [0.78, 0.12, -54, 10], [0.92, 0.205, -68, 24], [1, 0.255, -72, 26]], color: ['#20272c', '#33301c', '#5c5018', '#3c3414'], alpha: [1, 1], thin: 0, fray: 0.006, notch: [0, 0], bulge: 0.012, blend: 0.1 },
    pectoral: { at: [0.296, 0.012], span: 0.03, baseAngle: -62, n: 24, steps: 18, out: 27, cup: -16, tuck: 0.98, fray: 0.006, notch: [0, 0], rows: [[0, 0.30, 2, -18], [0.1, 0.27, 0, -17], [0.35, 0.13, -7, -8], [0.7, 0.055, -20], [1, 0.02, -36]], color: ['#4a5560', '#56605a', '#7a7848', '#8c8444'], alpha: [1, 1], thin: 0 },
    pelvic: { at: [0.315, -0.118], span: 0.018, baseAngle: 0, n: 6, spines: 1, out: 10, rows: [[0, 0.095, -20], [0.4, 0.08, -15], [1, 0.03, -6]], color: ['#c8ccc4', '#d8c868', '#b8a850'], alpha: [1, 1], thin: 0 },
  },
  paint(p) {
    fineScales(p);
    p.shade([[0, [[0, '#0a141e'], [0.22, '#16262f'], [0.36, '#5a6468'], [0.52, '#b4b8b6'], [0.75, '#e8eae8'], [1, '#f4f4f0']]],
      [0.3, [[0, '#050f20'], [0.2, '#0b2138'], [0.34, '#2c4a58'], [0.48, '#a4a48c'], [0.62, '#d4d8d8'], [1, '#fafaf6']]],
      [0.7, [[0, '#06101f'], [0.22, '#0d2236'], [0.36, '#3c5058'], [0.5, '#a8a88e'], [0.66, '#d4d8d6'], [1, '#f2f2ec']]],
      [1, [[0, '#101c28'], [0.25, '#1c2c38'], [0.42, '#48565c'], [0.6, '#7c8688'], [0.8, '#a4aaa8'], [1, '#b4b8b4']]]]);
    p.shade([[0, '#0a0a0a'], [0.2, '#262626'], [0.34, '#606060'], [0.48, '#a0a0a0'], [0.7, '#868686'], [1, '#4c4c4c']], { on: 'silver' });
    // the live fish's gold stripe, eye to tail, with a blue edge above it
    const s = [[0.13, 0.03], [0.24, 0.052], [0.4, 0.056], [0.6, 0.036], [0.78, 0.016], [0.94, 0.004]];
    p.ribbon(s.map(([t, y]) => [t, y + 0.022 * (1 - t * 0.7)]), [0.008, 0.014, 0.018, 0.014, 0.01, 0.003], '#1c64b0', { alpha: 0.55, blur: 13 });
    p.ribbon(s, [0.006, 0.026, 0.036, 0.03, 0.018, 0.006], '#d8ac28', { alpha: 0.5, blur: 22 }); p.ribbon(s, [0.003, 0.012, 0.018, 0.015, 0.009, 0.002], '#f0c42c', { alpha: 0.5, blur: 11 });
    // belly: about twenty broken, near-vertical lines of pale dashes and dots
    for (let i = 0; i < 21; i++) { const t0 = 0.33 + i * 0.0245, b = p.bot(t0); let y = 0.004 - i * 0.0006 - p.r() * 0.012; for (let k = 0; y > b * 0.86 && k < 14; k++) { const dash = i % 2 ? 0.0028 : 0.0085; p.ribbon([[t0 + (0.006 - y) * 0.16, y], [t0 + (0.006 - y + dash) * 0.16, y - dash]], [0.0034, 0.0042, 0.003], '#ffffff', { alpha: 0.5 + 0.4 * p.r(), blur: 3, straight: true }); p.ribbon([[t0 + 0.004 + (0.006 - y) * 0.16, y], [t0 + 0.004 + (0.006 - y + dash) * 0.16, y - dash]], 0.004, '#6c7c88', { alpha: 0.1, blur: 5, straight: true }); y -= dash + 0.0045; } }
    p.patch([[-0.01, 0.006], [0.06, 0.05], [0.16, 0.1], [0.26, 0.12], [0.24, 0.07], [0.13, 0.045], [0.05, 0.012]], '#0a1620', { alpha: 0.75, blur: 18 });
    p.patch([[0.0, -0.006], [0.05, -0.022], [0.1, -0.045], [0.12, -0.075], [0.04, -0.034]], '#8a9094', { alpha: 0.55, blur: 14 });
    p.patch([[0.15, 0.03], [0.24, 0.045], [0.26, -0.02], [0.23, -0.07], [0.16, -0.05]], '#c4b88c', { alpha: 0.3, blur: 26 });
  },
};

const sailfish = {
  seed: 59,
  profile: [[0, 0.004, -0.004, 0], [0.03, 0.0165, -0.0145, 0.0125], [0.08, 0.034, -0.032, 0.0225], [0.14, 0.057, -0.05, 0.031], [0.21, 0.078, -0.066, 0.038], [0.34, 0.083, -0.078, 0.042], [0.52, 0.073, -0.073, 0.038], [0.7, 0.05, -0.052, 0.028], [0.85, 0.028, -0.029, 0.017], [0.95, 0.018, -0.019, 0.0125], [1, 0.024, -0.024, 0.009]],
  mid: [[0, 0], [1, 0]],
  displace: twoKeels(0.0055),
  gill: { t: 0.218, v: [0.2, 0.93], vc: 0.56, bulge: 0.05, lift: 0.004 },
  mouth: { line: [[0, 0.001], [0.06, -0.005], [0.128, -0.0215]], open: 0.42, lip: { h: 0.0014, w: 0.004 }, throat: 0.07, dome: 0.006, inside: ['#c8a49a', '#5a2624', '#120505'] },
  eye: { white: '#6c8aa0', t: 0.126, y: 0.0145, r: 0.0148, iris: ['#c8cab8', '#80908e', '#1c2c3a'], pupil: 0.62, metal: 0.6, lid: '#101c2c', shadeTop: 0.8 },
  headLines: { opercle: 0.65, pre: 0.6, maxilla: 0.8, cheek: 0.3, nostrilAt: [0.095, 0.0225], nostril: 0.7, pores: 0 },
  scale: { size: 0.0085, aspect: 0.5, relief: 0.36, glint: 0.35, edge: 0.14, rim: 0.03, pocket: 0.08, vary: 0.2, quant: 0.4, edgeColor: '#24384c', nape: 0.2, striae: 0 },
  lateral: { path: [[0.215, 0.03], [0.32, 0.034], [0.4, 0.016], [0.5, 0.0], [1, 0]], dark: 0.2, relief: 0.9 },
  finSkin: { rough: 0.58, wet: 0.12, normal: 0.6 },
  skin: { rough: 0.3, silverRough: 0.22, irid: 0.5, iridNm: 320, wet: 0.95, wetRough: 0.12, wetNormal: 0.12, bump: 0.4, speckle: 0.05, noise: 0.18, hue: 0.1 },
  build: bill(0.010),
  swim: { style: 'thunniform', amp: 0.055 },
  extras: [{ type: 'bill', root: 0.075, y: 0.0085, h: 0.0118, w: 0.0135, len: 0.26, vSpan: 0.42, droop: 0.004, taper: [[0, 1], [0.16, 0.8], [0.4, 0.52], [0.8, 0.2], [1, 0.03]], taperH: [[0, 1], [0.16, 0.74], [0.4, 0.46], [0.8, 0.2], [1, 0.03]] }, whip([0.007, -0.068, 0.252], [0.024, -0.098, 0.60], 0.012, '#16243e')],
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.185, 0.755], n: 44, spines: 0, res: 1024, cols: 132, steps: 20, rip: [1.6, 0.05], flex: 0.6, rows: [[0, 0.15, 88, -12], [0.05, 0.225, 85, -12], [0.14, 0.285, 80, -12], [0.28, 0.33, 74, -10], [0.42, 0.34, 69, -10], [0.56, 0.30, 64, -10], [0.7, 0.215, 59, -8], [0.84, 0.115, 53, -4], [0.94, 0.05, 44], [1, 0.02, 30]], color: ['#0e2f86', '#1546b4', '#1a50c4', '#123a9c'], alpha: [1, 1], thin: 0, notch: [0, 0.035], jag: 0.02, rayTone: 0.55, rayColor: '#0a1c54', rayWidth: 0.09, segments: 0, relief: 0.6, fray: 0.02, blend: 0.04, branch: 1,
      paint(g, a) { const r = a.r; for (let i = 0; i < 44; i++) { const x = (i + 0.5) / 44 * 1000, k = 0.4 + 0.6 * r(); g.fillStyle = `rgba(48,130,232,${0.20 * k})`; g.fillRect(x + 6, 0, 9, 1000); }
        for (let i = 0; i < 43; i++) for (let j = 0; j < 9; j++) { if (r() < 0.42) continue; const x = (i + 1) / 44 * 1000 + (r() - 0.5) * 5, y = 960 - j * 104 - r() * 60, s = 3.2 + r() * 4; g.fillStyle = `rgba(5,10,38,${0.6 + r() * 0.35})`; g.beginPath(); g.ellipse(x, y, s, s * 2.0, 0, 0, 7); g.fill(); }
        a.across(0.02, 90, '#081848', 0.5, 40); } },
    dorsal2: { kind: 'dorsal', base: [0.855, 0.905], n: 7, rows: [[0, 0.036, 46], [0.5, 0.026, 28], [1, 0.045, 6]], color: ['#16306c', '#122858'], alpha: [1, 1], thin: 0 },
    anal: { base: [0.655, 0.75], n: 14, rows: [[0, 0.085, -56, 10], [0.12, 0.082, -52, 8], [0.45, 0.042, -44], [1, 0.02, -16]], color: ['#3c5a8c', '#1c3a78', '#122858'], alpha: [1, 1], thin: 0, notch: [0.02, 0.02] },
    anal2: { kind: 'anal', base: [0.845, 0.895], n: 7, rows: [[0, 0.036, -46], [0.5, 0.026, -28], [1, 0.045, -6]], color: ['#3a5078', '#1a2f58'], alpha: [1, 1], thin: 0 },
    caudal: { n: 24, steps: 18, rows: [[0, 0.30, 62, -10], [0.07, 0.25, 59, -10], [0.2, 0.14, 47, -4], [0.36, 0.07, 26, 0], [0.5, 0.045, 0, 0], [0.64, 0.07, -26, 0], [0.8, 0.14, -47, 4], [0.93, 0.25, -59, 10], [1, 0.30, -62, 10]], color: ['#1a2c4c', '#13223e', '#0d1a32'], alpha: [1, 1], thin: 0, fray: 0.006, notch: [0, 0], bulge: 0.014 },
    pectoral: { at: [0.232, -0.034], span: 0.022, baseAngle: -55, n: 19, out: 18, tuck: 0.95, fray: 0.005, notch: [0, 0], rows: [[0, 0.19, -14, -10], [0.15, 0.155, -16, -10], [0.5, 0.075, -20], [1, 0.015, -32]], color: ['#3a4e6c', '#1e3050', '#14243e'], alpha: [1, 1], thin: 0 },
  },
  paint(p) {
    p.shade([[0, [[0, '#081a34'], [0.24, '#102c50'], [0.4, '#4a6884'], [0.55, '#a8b4bc'], [0.78, '#e6eaea'], [1, '#f4f4f2']]],
      [0.3, [[0, '#04184c'], [0.2, '#0a3484'], [0.34, '#2c66a0'], [0.47, '#92a8b4'], [0.64, '#e8eded'], [1, '#fafaf8']]],
      [1, [[0, '#061c4a'], [0.22, '#0e3678'], [0.38, '#3a6890'], [0.52, '#94a6b0'], [0.72, '#ccd3d4'], [1, '#e0e3e1']]]]);
    p.shade([[0, '#0a0a0a'], [0.22, '#2a2a2a'], [0.38, '#686868'], [0.52, '#949494'], [0.75, '#747474'], [1, '#424242']], { on: 'silver' });
    // bronze flush along the shoulder
    p.ribbon([[0.2, 0.03], [0.4, 0.026], [0.65, 0.016], [0.9, 0.006]], [0.014, 0.026, 0.018, 0.006], '#9a7c40', { alpha: 0.32, blur: 22 });
    // some twenty bars, each a column of powder-blue dots
    for (let i = 0; i < 20; i++) { const t0 = 0.25 + i * 0.0345, h = p.top(t0), b = p.bot(t0) * 0.62; let k = 0; for (let y = h * 0.8; y > b; y -= 0.0092, k++) { const t = t0 + (h * 0.8 - y) * 0.1 + (p.r() - 0.5) * 0.002; p.spot(t, y, 0.0034, '#7cc4f0', { ry: 0.0036, alpha: 0.86 - 0.35 * k * 0.0092 / (h - b), blur: 2.2, rag: 0.2 }); } p.ribbon([[t0, h * 0.85], [t0 + 0.006, 0], [t0 + 0.01, b]], [0.009, 0.008, 0.003], '#3c86d0', { alpha: 0.36, blur: 8 }); }
    p.patch([[-0.01, 0.008], [0.05, 0.026], [0.13, 0.055], [0.21, 0.08], [0.215, 0.05], [0.13, 0.034], [0.06, 0.012]], '#081a38', { alpha: 0.8, blur: 14 });
    p.patch([[-0.02, 0.04], [0.06, 0.04], [0.085, 0.022], [0.05, 0.004], [-0.02, 0.0]], '#0c1624', { alpha: 0.92, blur: 26 });
    p.patch([[0.04, 0.04], [0.11, 0.06], [0.105, 0.028], [0.07, 0.006], [0.04, 0.0]], '#132c4c', { alpha: 0.65, blur: 22 }); p.patch([[-0.02, 0.06], [0.08, 0.06], [0.105, 0.05], [0.095, 0.026], [0.07, 0.008], [0.05, 0.001], [-0.02, -0.002]], '#0e0e0e', { on: 'silver', alpha: 0.95, blur: 26 });
    p.patch([[-0.02, 0.0], [0.05, -0.004], [0.125, -0.02], [0.13, -0.032], [0.05, -0.02], [0.0, -0.008]], '#33445a', { alpha: 0.7, blur: 9 });
  },
};

const blue_marlin = {
  seed: 61,
  // shoulders: the nape climbs steeply to a hump under the dorsal, then a long powerful taper
  profile: [[0, 0.004, -0.005, 0], [0.03, 0.021, -0.0185, 0.0165], [0.08, 0.046, -0.042, 0.033], [0.13, 0.085, -0.069, 0.049], [0.19, 0.124, -0.093, 0.061], [0.27, 0.132, -0.113, 0.071], [0.42, 0.118, -0.12, 0.072], [0.6, 0.086, -0.093, 0.055], [0.76, 0.053, -0.055, 0.035], [0.88, 0.029, -0.03, 0.021], [0.955, 0.02, -0.021, 0.0155], [1, 0.028, -0.028, 0.0105]],
  mid: [[0, 0], [0.2, 0.004], [1, 0]], roundTop: [[0, 1], [0.12, 1.1], [0.25, 1.18], [0.5, 1.05], [1, 1]],
  displace: twoKeels(0.007),
  gill: { t: 0.225, v: [0.2, 0.93], vc: 0.57, bulge: 0.05, lift: 0.0055 },
  mouth: { line: [[0, 0.001], [0.06, -0.0075], [0.132, -0.031]], open: 0.45, lip: { h: 0.002, w: 0.005 }, throat: 0.07, dome: 0.008, inside: ['#cfa89c', '#5e2826', '#140505'] },
  eye: { white: '#4a6e90', t: 0.1335, y: 0.0175, r: 0.0162, iris: ['#c4c8b4', '#74868c', '#14263a'], pupil: 0.62, metal: 0.6, lid: '#0c1828', shadeTop: 0.8 },
  headLines: { opercle: 0.65, pre: 0.7, maxilla: 0.9, cheek: 0.35, nostrilAt: [0.1, 0.027], nostril: 0.8, pores: 0 },
  scale: { size: 0.0095, aspect: 0.42, relief: 0.55, glint: 0.4, edge: 0.18, rim: 0.05, rimColor: '#a8c4d8', pocket: 0.1, vary: 0.24, quant: 0.45, edgeColor: '#1a3048', nape: 0.19, striae: 0 },
  lateral: { path: [[0.22, 0.045], [0.33, 0.042], [0.44, 0.015], [0.55, 0.0], [1, 0]], dark: 0.10, relief: 0.4 },
  finSkin: { rough: 0.55, wet: 0.15, normal: 0.6 },
  skin: { rough: 0.29, silverRough: 0.23, irid: 0.6, iridNm: 330, wet: 0.95, wetRough: 0.12, wetNormal: 0.12, bump: 0.4, speckle: 0.06, noise: 0.2, hue: 0.1 },
  build: bill(0.013),
  swim: { style: 'thunniform', amp: 0.055 },
  extras: [{ type: 'bill', root: 0.08, y: 0.0115, h: 0.0165, w: 0.0185, len: 0.27, vSpan: 0.42, droop: 0.002, taper: [[0, 1], [0.16, 0.85], [0.4, 0.6], [0.75, 0.33], [1, 0.07]], taperH: [[0, 1], [0.16, 0.82], [0.4, 0.57], [0.75, 0.31], [1, 0.07]] }, whip([0.010, -0.104, 0.252], [0.030, -0.158, 0.47], 0.008, '#16243e')],
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.172, 0.755], n: 41, res: 1024, cols: 120, steps: 16, rip: [1.6, 0.04], fray: 0.012, segments: 0, rows: [[0, 0.195, 67, -26], [0.03, 0.18, 64, -26], [0.075, 0.14, 60, -20], [0.14, 0.088, 57, -10], [0.24, 0.058, 53], [0.45, 0.046, 48], [0.8, 0.036, 42], [1, 0.016, 24]], color: ['#0c2664', '#12388c', '#0f2c70'], alpha: [1, 1], thin: 0, notch: [0, 0.05], rayTone: 0.55, rayColor: '#081640', blend: 0.05, paint(g, a) { for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(6,12,40,${0.3 + a.r() * 0.4})`; g.beginPath(); g.ellipse(a.r() * 1000, 200 + a.r() * 700, 5 + a.r() * 5, 30 + a.r() * 40, 0, 0, 7); g.fill(); } } },
    dorsal2: { kind: 'dorsal', base: [0.862, 0.912], n: 7, rows: [[0, 0.04, 48], [0.5, 0.027, 30], [1, 0.046, 6]], color: ['#14285a', '#0f2048'], alpha: [1, 1], thin: 0 },
    anal: { base: [0.628, 0.755], n: 15, rows: [[0, 0.135, -60, 22], [0.08, 0.125, -57, 20], [0.25, 0.07, -51, 8], [0.55, 0.034, -44], [1, 0.016, -18]], color: ['#33507c', '#1a3468', '#0f2350'], alpha: [1, 1], thin: 0, notch: [0.02, 0.02], blend: 0.05 },
    anal2: { kind: 'anal', base: [0.852, 0.902], n: 7, rows: [[0, 0.04, -48], [0.5, 0.027, -30], [1, 0.046, -6]], color: ['#33486c', '#182c50'], alpha: [1, 1], thin: 0 },
    caudal: { n: 26, steps: 20, rows: [[0, 0.36, 67, -18], [0.07, 0.285, 64, -18], [0.19, 0.155, 52, -8], [0.35, 0.075, 28, 0], [0.5, 0.05, 0, 0], [0.65, 0.075, -28, 0], [0.81, 0.155, -52, 8], [0.93, 0.285, -64, 18], [1, 0.36, -67, 18]], color: ['#16294a', '#101f3c', '#0b1830'], alpha: [1, 1], thin: 0, fray: 0.006, notch: [0, 0], bulge: 0.016 },
    pectoral: { at: [0.242, -0.05], span: 0.03, baseAngle: -48, n: 21, steps: 16, out: 16, fray: 0.005, notch: [0, 0], rows: [[0, 0.265, -20, -14], [0.12, 0.24, -21, -14], [0.4, 0.115, -25, -6], [0.75, 0.05, -34], [1, 0.02, -44]], color: ['#33486a', '#182c4e', '#0f2040'], alpha: [1, 1], thin: 0 },
  },
  paint(p) {
    p.shade([[0, [[0, '#06142a'], [0.24, '#0c2648'], [0.4, '#3c5a78'], [0.55, '#a0b0ba'], [0.78, '#e4e9ea'], [1, '#f2f3f1']]],
      [0.3, [[0, '#03123e'], [0.2, '#06297a'], [0.35, '#1656a4'], [0.48, '#7c9cb0'], [0.64, '#e6ecee'], [1, '#fafaf8']]],
      [0.7, [[0, '#041444'], [0.22, '#082c7c'], [0.37, '#1a58a0'], [0.5, '#80a0b2'], [0.66, '#e0e7e9'], [1, '#f6f6f4']]],
      [1, [[0, '#06163a'], [0.24, '#0c2a64'], [0.42, '#2c5484'], [0.56, '#7c94a4'], [0.76, '#b4bfc4'], [1, '#ccd2d2']]]]);
    p.shade([[0, '#080808'], [0.22, '#262626'], [0.38, '#606060'], [0.52, '#909090'], [0.75, '#727272'], [1, '#424242']], { on: 'silver' });
    // the fifteen stripes: lavender-blue, wavering, brightest over the shoulder, breaking up toward the belly
    for (let i = 0; i < 15; i++) {
      const t0 = 0.255 + i * 0.0455, h = p.top(t0), b = p.bot(t0) * 0.74, w = 0.0125 * (1 - i * 0.02) * (0.8 + 0.4 * p.r()), a = 0.62 - i * 0.012, j = () => (p.r() - 0.5) * 0.009;
      const pts = [[t0, h * 0.9], [t0 + 0.005 + j(), h * 0.4], [t0 + 0.012 + j(), 0], [t0 + 0.018 + j(), b * 0.55], [t0 + 0.022, b]];
      p.ribbon(pts, [w * 1.2, w * 1.5, w * 1.5, w, w * 0.4], '#3f8fe0', { alpha: a * 0.55, blur: 9, rag: 0.2 }); p.ribbon(pts, [w * 0.6, w * 0.8, w * 0.7, w * 0.4, 0.001], '#8cc8f4', { alpha: a, blur: 4, rag: 0.4 });
    }
    p.ribbon([[0.22, 0.05], [0.4, 0.042], [0.7, 0.022], [0.92, 0.008]], [0.02, 0.022, 0.014, 0.005], '#1e7ad8', { alpha: 0.35, blur: 26 });
    p.patch([[-0.01, 0.01], [0.05, 0.034], [0.13, 0.08], [0.2, 0.12], [0.215, 0.07], [0.14, 0.042], [0.06, 0.014]], '#06142e', { alpha: 0.8, blur: 18 });
    p.patch([[0.15, 0.03], [0.21, 0.045], [0.22, -0.01], [0.2, -0.05], [0.15, -0.035]], '#5a86ac', { alpha: 0.35, blur: 24 });
    p.patch([[-0.02, 0.05], [0.07, 0.05], [0.095, 0.03], [0.055, 0.004], [-0.02, 0.0]], '#0a1322', { alpha: 0.93, blur: 28 });
    p.patch([[0.04, 0.05], [0.12, 0.09], [0.115, 0.036], [0.075, 0.006], [0.04, 0.0]], '#132c4c', { alpha: 0.7, blur: 24 }); p.patch([[-0.02, 0.06], [0.08, 0.06], [0.115, 0.05], [0.105, 0.026], [0.07, 0.008], [0.05, 0.001], [-0.02, -0.002]], '#0e0e0e', { on: 'silver', alpha: 0.95, blur: 26 });
    p.patch([[-0.02, 0.0], [0.05, -0.006], [0.13, -0.028], [0.14, -0.045], [0.06, -0.03], [0.0, -0.012]], '#2c3c4e', { alpha: 0.75, blur: 10 });
  },
};

const coelacanth = {
  seed: 67,
  // the body runs on as a fleshy axis to t = 1; the upper and lower tail lobes sit along it, the little third lobe on its end
  profile: [[0, -0.022, -0.028, 0], [0.012, 0.010, -0.052, 0.024], [0.045, 0.040, -0.085, 0.045], [0.11, 0.080, -0.119, 0.066], [0.2, 0.113, -0.142, 0.08], [0.34, 0.138, -0.152, 0.086], [0.5, 0.134, -0.148, 0.08], [0.65, 0.113, -0.122, 0.064], [0.77, 0.086, -0.091, 0.046], [0.87, 0.057, -0.06, 0.028], [0.95, 0.031, -0.034, 0.014], [1, 0.017, -0.02, 0.007]],
  mid: [[0, -0.025], [0.2, -0.006], [1, -0.001]], roundTop: 0.94, roundBot: 0.92, tailBase: 0.02,
  gill: { t: 0.262, v: [0.27, 0.9], vc: 0.58, bulge: 0.04, lift: 0.009 },
  mouth: { line: [[0, -0.025], [0.04, -0.040], [0.09, -0.066], [0.128, -0.084]], open: 0.5, rest: 0.05, lip: { h: 0.005, w: 0.010 }, throat: 0.09, inside: ['#c9a79c', '#6a3a38', '#160808'], teeth: { n: 9, sizes: [[0, 0.007], [0.4, 0.008], [1, 0.004]], width: 0.22, inset: 0.86, range: [0.06, 0.8], vary: 0.7 } },
  eye: { white: '#10141c', t: 0.128, y: 0.030, r: 0.0255, iris: ['#f2f6c8', '#a8c070', '#3a5a48'], pupil: 0.62, metal: 0.9, lid: '#0a0d12', shadeTop: 0.45, bulge: 0.04, socket: 0.14 },
  headLines: { opercle: 1, pre: 0.5, maxilla: 0.8, cheek: 0.7, pores: 0.5, nostrilAt: [0.052, 0.008], nostril: 0.8 },
  scale: { size: 0.031, aspect: 1.1, kind: 'cycloid', relief: 1.3, glint: 0.8, edge: 0.6, rim: 0.10, rimColor: '#6a7a90', pocket: 0.4, vary: 0.35, quant: 0.35, edgeColor: '#05070b', nape: 0.19, striae: 0.8, taper: 0.45 },
  lateral: { path: [[0.26, 0.035], [0.45, 0.022], [0.7, 0.004], [1, -0.001]], dark: 0.35, relief: 1.8 },
  finSkin: { rough: 0.85, wet: 0, normal: 0.7 },
  skin: { rough: 0.5, irid: 0.4, iridNm: 420, wet: 0.6, wetRough: 0.2, speckle: 0.2, noise: 0.4, hue: 0.12, bump: 1.4 },
  build: paddles(6),
  swim: { style: 'labriform', fin: 0.24, finRate: 0.7 },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.385, 0.475], n: 8, spines: 8, spineR: 0.0034, spineColor: '#3a4150', rows: [[0, 0.135, 82], [0.2, 0.165, 72], [0.5, 0.165, 58], [0.8, 0.135, 42], [1, 0.075, 26]], color: ['#1c222e', '#2a3140', '#232a38'], alpha: [1, 1], thin: 0, notch: [0.09, 0], paint: (g, a) => a.spots(16, 14, '#c8ccd0', 0.5) },
    dorsal2: { kind: 'dorsal', base: [0.612, 0.668], lobe: { len: 0.07, r: 0.026, thick: 0.017 }, n: 26, rows: [[0, 0.07, 84], [0.35, 0.1, 58], [0.65, 0.105, 38], [1, 0.06, 6]], color: ['#1c222e', '#2c3444', '#28303e'], alpha: [1, 1], thin: 0, notch: [0, 0.05], blend: 0, paint: (g, a) => a.spots(14, 14, '#c8ccd0', 0.5) },
    anal: { base: [0.665, 0.72], lobe: { len: 0.07, r: 0.026, thick: 0.017 }, n: 26, rows: [[0, 0.07, -84], [0.35, 0.1, -58], [0.65, 0.105, -38], [1, 0.06, -6]], color: ['#1c222e', '#2c3444', '#28303e'], alpha: [1, 1], thin: 0, notch: [0, 0.05], blend: 0 },
    pectoral: { at: [0.285, -0.058], span: 0.055, baseAngle: -76, lobe: { len: 0.095, r: 0.03, thick: 0.02 }, n: 30, out: 34, rows: [[0, 0.085, 22], [0.35, 0.135, -12], [0.65, 0.13, -34], [1, 0.07, -72]], color: ['#1c222e', '#2c3444', '#28303e'], alpha: [1, 1], thin: 0, notch: [0, 0.05], blend: 0, paint: (g, a) => a.spots(18, 13, '#c8ccd0', 0.5) },
    pelvic: { at: [0.49, -0.122], span: 0.045, baseAngle: -14, lobe: { len: 0.08, r: 0.026, thick: 0.018 }, n: 28, out: 17, rows: [[0, 0.075, -78], [0.35, 0.12, -54], [0.65, 0.115, -34], [1, 0.065, -4]], color: ['#1c222e', '#2c3444', '#28303e'], alpha: [1, 1], thin: 0, notch: [0, 0.05], blend: 0 },
    tailTop: { kind: 'dorsal', base: [0.765, 0.945], n: 25, res: 640, rows: [[0, 0.055, 58], [0.18, 0.135, 48], [0.45, 0.175, 36], [0.75, 0.15, 25], [1, 0.075, 12]], color: ['#1a202c', '#2a3242', '#262e3c'], alpha: [1, 1], thin: 0, notch: [0, 0.05], blend: 0, paint: (g, a) => a.spots(26, 12, '#c8ccd0', 0.5) },
    tailLow: { kind: 'anal', base: [0.765, 0.945], n: 25, share: 'tailTop', res: 640, rows: [[0, 0.055, -58], [0.18, 0.135, -48], [0.45, 0.175, -36], [0.75, 0.15, -25], [1, 0.075, -12]] },
    caudal: { n: 16, bulge: 0.012, inset: 0.03, rows: [[0, 0.12, 26], [0.25, 0.17, 14], [0.5, 0.185, 0], [0.75, 0.17, -14], [1, 0.12, -26]], blend: 0, color: ['#1a202c', '#2c3444', '#28303e'], alpha: [1, 1], thin: 0, notch: [0, 0.06] },
  },
  paint(p) {
    p.shade([[0, [[0, '#0b0e15'], [0.3, '#151a25'], [0.6, '#1f2532'], [1, '#2a2e38']]], [0.35, [[0, '#090c14'], [0.3, '#141a28'], [0.6, '#1d2434'], [1, '#262b38']]], [1, [[0, '#0a0d14'], [0.3, '#131826'], [0.6, '#1a2130'], [1, '#222836']]]]);
    p.mottle(70, 0.045, ['#2c3a5a', '#05070c', '#33304a'], { alpha: 0.3 });
    p.shade([[0, '#0a0a0a'], [0.4, '#2c2c2c'], [1, '#262626']], { on: 'silver' }); p.shade([[0, '#1a1a1a'], [1, '#1a1a1a']], { on: 'gloss' });
    // the flecks: every coelacanth's pattern is its own, and divers tell them apart by it
    const fleck = (t, y, r, s) => { const a = 0.6 + r() * 0.35, c = r() < 0.3 ? '#d8c4bc' : r() < 0.5 ? '#c4ccd4' : '#e2e2dc'; p.spot(t, y, s, c, { ry: s * (0.55 + r() * 0.6), rot: r() * 3, rag: 0.34, alpha: a, blur: 2.4, n: 11 }); if (r() < 0.45) p.spot(t + s * (0.8 + r()), y + s * (r() - 0.5) * 1.6, s * 0.45, c, { rag: 0.5, alpha: a * 0.85, blur: 2 }); };
    p.scatter(78, { t: [0.24, 0.97], v: [0.05, 0.95], min: 0.026 }, (t, y, r) => { if (y < -0.1 && t > 0.46 && t < 0.6) return; fleck(t, y, r, 0.0035 + r() * r() * 0.0105); });
    p.scatter(24, { t: [0.05, 0.25], v: [0.1, 0.9], min: 0.022 }, (t, y, r) => { if (Math.hypot(t - 0.128, y - 0.03) > 0.036) fleck(t, y, r, 0.0025 + r() * 0.005); });
  },
  paintOver(p) { // sensory canals and pits on the skull, the joint across it, and the heavy gular plate under the jaw
    p.crease([[0.168, 0.095], [0.175, 0.06], [0.172, 0.03]], 0.005, -0.6, 0.35, '#04060a');
    p.crease([[0.03, 0.012], [0.06, 0.034], [0.10, 0.060], [0.15, 0.074]], 0.005, -0.16, 0.1, '#04060a');
    for (let i = 0; i < 9; i++) { const t = 0.03 + i * 0.022, y = p.B.bot(t) * 0.80; p.spot(t, y, 0.0024, '#000', { on: 'relief', blur: 2 }); p.spot(t, y, 0.0018, '#020305', { alpha: 0.9, blur: 1.5 }); }
    for (let i = 0; i < 7; i++) { const t = 0.03 + i * 0.02, y = p.B.top(t) * 0.72; p.spot(t, y, 0.002, '#000', { on: 'relief', blur: 2 }); p.spot(t, y, 0.0015, '#020305', { alpha: 0.9, blur: 1.5 }); }
  },
};

const all = { mahi_mahi, wahoo, yellowfin_tuna, sailfish, blue_marlin, coelacanth };
// a fin whose rows give a curl anywhere needs one on every row: missing ones mean "straight"
for (const f of Object.values(all)) for (const F of Object.values(f.fins)) if (F.rows.some(r => r.length > 3)) F.rows = F.rows.map(r => r.length > 3 ? r : [...r, 0]);
export default all;
