// Lantern Harbor: six fish of the night quays. Schema: docs/FISH.md. Owner: fish:lantern.
// All lengths are in body lengths (snout tip to tail base = 1); y = 0 is the level of the snout.
const RAD = Math.PI / 180;
// a dark wall behind the mouth, so a gaping fish does not show the inside of its own skin

// ------------------------------------------------------------------ Atlantic mackerel, Scomber scombrus
// Depth 18 %, head 26 %, D XI + 12 + 5 finlets, A I + 11 + 5 finlets, about 28 bars, white unspotted belly.
const mackerel = {
  seed: 41,
  profile: [[0, 0, -0.002, 0], [0.03, 0.019, -0.021, 0.0145], [0.1, 0.047, -0.049, 0.036], [0.2, 0.073, -0.076, 0.055], [0.34, 0.088, -0.092, 0.065], [0.5, 0.084, -0.09, 0.063], [0.65, 0.064, -0.071, 0.049], [0.8, 0.036, -0.04, 0.029], [0.92, 0.0165, -0.0185, 0.0155], [0.965, 0.015, -0.016, 0.012], [1, 0.019, -0.020, 0.009]],
  mid: [[0, -0.001], [0.3, -0.004], [1, 0]],
  displace(t, v, { gauss, smooth }) { const k = smooth(0.945, 0.968, t) * (1 - smooth(0.99, 1, t)); return 0.0035 * k * (gauss(v - 0.36, 0.05) + gauss(v - 0.64, 0.05)); },
  gill: { t: 0.262, v: [0.17, 0.93], vc: 0.56, bulge: 0.05, lift: 0.0045 },
  mouth: { line: [[0, -0.001], [0.045, -0.007], [0.098, -0.026]], open: 0.62, jut: 0.004, lip: { h: 0.0016, w: 0.005 }, inside: ['#cfb4ac', '#5a2c2c', '#120607'], teeth: { n: 22, size: 0.0028, inset: 0.9 } },
  eye: { t: 0.112, y: 0.0145, r: 0.0235, iris: ['#f4efd6', '#cfcfae', '#6f7868'], pupil: 0.5, metal: 0.85, shadeTop: 0.75, white: '#43524f', lid: '#40504c', bulge: 0.0, socket: 0.05, notch: 0.26 },
  headLines: { opercle: 0.8, pre: 0.6, sub: 0, maxilla: 0.8, cheek: 0.4, nostrilAt: [0.072, 0.021], nostril: 0.6, pores: 0.1 },
  scale: { size: 0.0062, aspect: 1.1, relief: 0.35, glint: 0.7, edge: 0.08, rim: 0.02, pocket: 0.05, vary: 0.12, quant: 0.12, edgeColor: '#33504e', nape: 0.19, striae: 0 },
  lateral: { path: [[0.27, 0.036], [0.45, 0.03], [0.65, 0.016], [0.85, 0.002], [1, 0.0]], dark: 0.35, relief: 0.9 },
  skin: { rough: 0.26, silverRough: 0.17, irid: 0.6, iridNm: 400, wet: 0.9, wetRough: 0.08, speckle: 0.08, noise: 0.2, hue: 0.16 },
  swim: { style: 'carangiform', amp: 0.05, rate: 3.2 },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.335, 0.5], n: 11, spines: 11, spineR: 0.0011, spineColor: '#8d9a90', rows: [[0, 0.092, 60], [0.12, 0.098, 56], [0.35, 0.074, 50], [0.7, 0.035, 38], [1, 0.012, 20]], color: ['#5c6b66', '#7f8e88', '#5f6e68'], alpha: [0.4, 0.95], notch: [0.3, 0] },
    dorsal2: { kind: 'dorsal', base: [0.615, 0.725], n: 12, rows: [[0, 0.056, 50], [0.1, 0.058, 46], [0.35, 0.034, 40], [0.8, 0.019, 32], [1, 0.022, 14]], color: ['#44564f', '#6d7d76', '#51605a'], alpha: [0.6, 0.97], notch: [0, 0.04] },
    finlet: { kind: 'dorsal', base: [0.757, 0.915], count: 5, each: 0.011, shrink: 0.7, n: 5, rows: [[0, 0.026, 26], [0.5, 0.025, 18], [1, 0.022, 8]], color: ['#41544e', '#71817a'], alpha: [0.75, 1], res: 256, notch: [0, 0.03] },
    anal: { base: [0.635, 0.74], n: 12, spines: 1, rows: [[0, 0.05, -52], [0.1, 0.05, -47], [0.35, 0.03, -40], [0.8, 0.018, -32], [1, 0.021, -14]], color: ['#c3cbc4', '#d9ddd6'], alpha: [0.5, 0.92], notch: [0, 0.04] },
    finlet2: { kind: 'anal', base: [0.77, 0.918], count: 5, each: 0.011, shrink: 0.7, n: 5, rows: [[0, 0.025, -26], [0.5, 0.024, -18], [1, 0.021, -8]], color: ['#b4bfb8', '#c9d0c8'], alpha: [0.65, 1], res: 256, notch: [0, 0.03] },
    caudal: { n: 22, rows: [[0, 0.205, 43, -10], [0.1, 0.195, 38, -9], [0.28, 0.115, 25, -3], [0.5, 0.052, 0, 0], [0.72, 0.115, -25, 3], [0.9, 0.195, -38, 9], [1, 0.205, -43, 10]], color: ['#3c4d48', '#5e6e68', '#3f4d49'], alpha: [0.85, 1], thin: 0.12, edge: ['#2c3835', 50] },
    pectoral: { at: [0.283, 0.012], tuck: 0.985, blend: 0.3, span: 0.026, baseAngle: -70, n: 18, out: 20, rows: [[0, 0.112, 4], [0.35, 0.095, -10], [1, 0.035, -38]], color: ['#1c2a2a', '#5e6e6a', '#8a9a94'], alpha: [0.72, 1] },
    pelvic: { at: [0.335, -0.083], span: 0.016, baseAngle: -4, n: 6, spines: 1, out: 12, rows: [[0, 0.075, -26], [1, 0.03, -8]], color: ['#d6dcd6', '#e6e9e4'], alpha: [0.45, 0.9] },
  },
  paint(p) {
    p.shade([[0, [[0, '#10262a'], [0.2, '#24454a'], [0.36, '#7c9490'], [0.55, '#d8dcd6'], [1, '#f1f1ee']]], [0.25, [[0, '#072a3c'], [0.18, '#0f5068'], [0.36, '#4a7f86'], [0.5, '#d6dfe2'], [1, '#fbfdff']]], [1, [[0, '#082a3a'], [0.2, '#104e62'], [0.4, '#4e7e84'], [0.54, '#d4dde0'], [1, '#fafcff']]]]);
    p.shade([[0, '#262626'], [0.18, '#4c4c4c'], [0.34, '#8a8a8a'], [0.46, '#c4c4c4'], [0.62, '#a8a8a8'], [0.8, '#707070'], [1, '#404040']], { on: 'silver' });
    p.mottle(40, 0.04, ['#2c8478', '#2c6a94', '#0c4258', '#4a8a62'], { alpha: 0.26, v: [0.02, 0.36] });
    p.mottle(26, 0.06, ['#f4c4cc', '#ecdcb0', '#b8e0e8'], { alpha: 0.2, v: [0.46, 0.8] });
    // the tiger: near-vertical wavy bars over the back, ending a little below the lateral line, some forked, none equal
    const r = p.r, ink = '#04161c';
    let t = 0.205; for (let i = 0; i < 40 && t < 0.985; i++) {
      const top = p.top(t) * 1.0, lat = 0.034 * (1 - t) + 0.001, end = lat * (0.55 + r() * 0.7) - 0.012 * (1 - 0.7 * t), ph = i * 2.1 + r(), am = (0.0075 + 0.004 * r()) * (1 - 0.45 * t), sl = 0.014 * (r() - 0.35), w = (0.0098 + r() * 0.0036) * (1 - 0.45 * p.smooth(0.55, 1, t));
      const N = 7, pts = Array.from({ length: N }, (_, k) => { const u = k / (N - 1); return [t + sl * u + am * Math.sin(ph + u * 5.6) * (0.35 + u * 0.65), p.lerp(top, end, u)]; });
      p.ribbon(pts, [w * 1.05, w, w * 1.1, w * 0.85, w * 0.95, w * 0.2], ink, { alpha: 0.94, blur: 2.5, rag: 0.18 }); p.ribbon(pts, [w, w, w, w, w * 0.8, w * 0.1], '#1a1a1a', { on: 'silver', alpha: 0.85, blur: 5 });
      if (r() < 0.32) { const a = pts[3]; p.ribbon([a, [a[0] + 0.012, a[1] - 0.012], [a[0] + 0.014, a[1] - 0.024]], [w * 0.8, w * 0.7, w * 0.15], ink, { alpha: 0.9, blur: 2.5, rag: 0.2 }); }
      t += 0.0232 + (r() - 0.5) * 0.006 - 0.004 * t;
    }
    // a thin dusky thread below the bars
    for (let i = 0; i < 18; i++) { const a = 0.3 + i * 0.035; p.ribbon([[a, -0.012 * (1 - a) - 0.004], [a + 0.012, -0.015 * (1 - a) - 0.003], [a + 0.024, -0.012 * (1 - a) - 0.004]], [0.0008, 0.0022, 0.0008], '#4e6a6a', { alpha: 0.45, blur: 3 }); }
    p.ribbon([[0.28099999999999997, 0.016], [0.289, -0.001], [0.303, -0.014]], [0.002, 0.007, 0.002], '#1c2826', { alpha: 0.4, blur: 9 }); // the fold the pectoral grows from
    // skull cap and dusky jaws; gold on the gill cover
    p.patch([[-0.01, 0.004], [0.03, 0.022], [0.1, 0.05], [0.19, 0.075], [0.215, 0.052], [0.16, 0.043], [0.1, 0.036], [0.05, 0.016]], '#06171c', { alpha: 0.85, blur: 12 });
    p.patch([[-0.01, 0.004], [0.03, 0.022], [0.1, 0.05], [0.19, 0.075], [0.2, 0.05], [0.1, 0.034]], '#1c1c1c', { on: 'silver', alpha: 0.8, blur: 12 });
    p.patch([[0.14, 0.03], [0.21, 0.04], [0.24, 0.0], [0.2, -0.01], [0.15, 0.005]], '#2f6468', { alpha: 0.35, blur: 18 });
    p.patch([[0.13, 0.0], [0.23, 0.0], [0.24, -0.045], [0.16, -0.05]], '#e8dcb8', { alpha: 0.14, blur: 26 });
    p.patch([[-0.01, 0.0], [0.02, 0.006], [0.05, 0.006], [0.03, -0.014], [0.0, -0.01]], '#34423f', { alpha: 0.55, blur: 9 });
    p.scatter(26, { t: [0.05, 0.2], v: [0.02, 0.3] }, (a, y, q) => p.spot(a, y, 0.002 + q() * 0.003, '#02090c', { alpha: 0.5, blur: 3, rag: 0.4 }));
  },
};

// ------------------------------------------------------------------ red sea bream (madai), Pagrus major
// Depth 41 %, D XII,10, A III,8, long pointed pectoral, blue flecks and blue eye shadow, dark rear edge on the tail.
const red_seabream = {
  seed: 47,
  profile: [[0, 0, -0.005, 0], [0.013, 0.03, -0.027, 0.019], [0.05, 0.08, -0.052, 0.038], [0.1, 0.136, -0.082, 0.054], [0.18, 0.198, -0.12, 0.07], [0.28, 0.236, -0.15, 0.081], [0.38, 0.242, -0.166, 0.084], [0.52, 0.215, -0.162, 0.077], [0.68, 0.148, -0.123, 0.056], [0.82, 0.077, -0.077, 0.033], [0.92, 0.046, -0.05, 0.02], [1, 0.052, -0.056, 0.012]],
  mid: [[0, -0.003], [0.15, 0.02], [0.4, 0.025], [0.75, 0.004], [1, -0.002]], roundTop: [[0, 1], [0.3, 1.16], [0.7, 1.12], [1, 1]],
  gill: { t: 0.325, v: [0.22, 0.87], vc: 0.5, bulge: 0.05, lift: 0.007 },
  mouth: { line: [[0, -0.003], [0.045, -0.018], [0.098, -0.044]], open: 0.5, gap: 0.0008, lip: { h: 0.0065, w: 0.012 }, inside: ['#e4a89c', '#7a2a28', '#180606'], teeth: [{ n: 14, jaw: 'upper', sizes: [[0, 0.0125], [0.18, 0.0105], [0.32, 0.0042], [1, 0.003]], width: 0.24, inset: 0.86, color: '#f3ecd8' }, { n: 15, jaw: 'lower', sizes: [[0, 0.011], [0.25, 0.009], [0.4, 0.004], [1, 0.003]], width: 0.24, inset: 0.86, color: '#f3ecd8', seed: 4 }] },
  eye: { t: 0.176, y: 0.082, r: 0.0345, iris: ['#f7dc98', '#d9a45a', '#7c2c2c'], pupil: 0.5, metal: 0.55, white: '#6e2c2e', lid: '#4a2430' },
  headLines: { opercle: 0.9, pre: 0.9, maxilla: 1.1, cheek: 0.7, nostrilAt: [0.112, 0.098], nostril: 0.8, pores: 0.15 },
  scale: { size: 0.0178, aspect: 1.12, kind: 'ctenoid', relief: 0.72, glint: 0.85, edge: 0.32, rim: 0.09, pocket: 0.22, vary: 0.26, quant: 0.35, cheek: 0.6, edgeColor: '#9a3a44', rimColor: '#ffe6e0', nape: 0.15, striae: 0.12 },
  lateral: { path: [[0.33, 0.14], [0.5, 0.138], [0.7, 0.088], [0.85, 0.035], [1, 0.004]], dark: 0.3, relief: 1.2 },
  skin: { rough: 0.34, silverRough: 0.24, irid: 0.6, iridNm: 320, wet: 0.85, wetRough: 0.1, speckle: 0.08, noise: 0.25, hue: 0.1 },
  swim: { style: 'carangiform' },
  fins: {
    dorsal: { base: [0.3, 0.855], n: 22, spines: 12, spineR: 0.0026, spineColor: '#e2a49c', rows: [[0, 0.05, 72], [0.05, 0.085, 68], [0.13, 0.128, 62], [0.3, 0.122, 57], [0.52, 0.09, 52], [0.6, 0.088, 50], [0.85, 0.084, 42], [1, 0.04, 14]], color: ['#c8444e', '#e07872', '#d2565a'], alpha: [0.82, 1], notch: [0.2, 0.05], paint(g, a) { a.spots(26, 13, '#58b8ee', 0.6, 0.05, 0.5); a.across(0.1, 60, '#4aa0dc', 0.35, 20); } },
    anal: { base: [0.64, 0.825], n: 11, spines: 3, spineR: 0.0036, spineColor: '#f4d4cc', rows: [[0, 0.045, -66], [0.12, 0.085, -62], [0.35, 0.088, -56], [0.8, 0.068, -42], [1, 0.034, -14]], color: ['#eca6a0', '#f0a49c', '#e88884'], alpha: [0.5, 0.95], notch: [0.25, 0.05] },
    caudal: { n: 20, rows: [[0, 0.335, 41, -6], [0.1, 0.32, 36, -5], [0.28, 0.21, 22, 0], [0.5, 0.135, 0, 0], [0.72, 0.21, -22, 0], [0.9, 0.31, -36, 5], [1, 0.32, -41, 6]], color: ['#e06468', '#e8706e', '#d4545a'], alpha: [0.85, 1], thin: 0.1, edge: ['#3a1a24', 75], paint(g) { const q = g.createLinearGradient(860, 0, 1000, 0); q.addColorStop(0, 'rgba(255,226,220,0)'); q.addColorStop(1, 'rgba(255,232,226,.85)'); g.fillStyle = q; g.fillRect(860, 0, 140, 1000); } },
    pectoral: { at: [0.338, -0.028], tuck: 0.985, blend: 0.28, span: 0.045, baseAngle: -62, n: 15, out: 20, rows: [[0, 0.34, -12, -10], [0.15, 0.345, -14, -10], [0.4, 0.22, -22, -6], [0.7, 0.11, -34, 0], [1, 0.05, -52, 0]], color: ['#e8807a', '#f0a8a0', '#f2b4ac'], alpha: [0.62, 0.97] },
    pelvic: { at: [0.375, -0.163], span: 0.028, baseAngle: -4, n: 6, spines: 1, spineR: 0.003, spineColor: '#f4d4cc', out: 16, rows: [[0, 0.16, -38], [0.3, 0.175, -32], [1, 0.06, -12]], color: ['#f0b4ac', '#ee9c94', '#e88884'], alpha: [0.6, 0.96] },
  },
  paint(p) {
    p.shade([[0, [[0, '#8c2832'], [0.2, '#b84850'], [0.4, '#dc7c78'], [0.6, '#eeb0a6'], [0.8, '#f4d0c8'], [1, '#fbece6']]], [0.35, [[0, '#8a2030'], [0.18, '#bc3e48'], [0.4, '#e07c78'], [0.6, '#f4c4bc'], [0.8, '#fbeae6'], [1, '#fffaf8']]], [1, [[0, '#a02c3a'], [0.22, '#c84c52'], [0.45, '#e48480'], [0.64, '#f4b8b0'], [0.8, '#fadcd6'], [1, '#fef0ec']]]]);
    p.shade([[0, '#141414'], [0.18, '#343434'], [0.42, '#7a7a7a'], [0.56, '#b4b4b4'], [0.72, '#8a8a8a'], [0.88, '#5c5c5c'], [1, '#3c3c3c']], { on: 'silver' });
    p.mottle(46, 0.05, ['#f4a08c', '#a82c40', '#f8c8b0'], { alpha: 0.16, v: [0.05, 0.75] });
    // cobalt flecks, one per scale, in loose rows over the upper flank
    for (let row = 0; row < 11; row++) for (let i = 0; i < 34; i++) {
      const t = 0.3 + i * 0.0205 + (row % 2) * 0.01 + (p.r() - 0.5) * 0.007, v = 0.08 + row * 0.044 + (p.r() - 0.5) * 0.016; if (t > 0.98 || p.r() < 0.3 + row * 0.045) continue;
      const y = p.yAt(t, v), k = 0.0021 + p.r() * p.r() * 0.0026; p.spot(t, y, k * 1.9, '#5a6cc0', { alpha: 0.3, blur: 5 }); p.spot(t, y, k, '#2fb4ff', { alpha: 1, blur: 1, ry: k * 0.8, rag: 0.25 }); p.spot(t, y, k, '#8a8a8a', { on: 'silver', blur: 3 });
    }
    p.ribbon([[0.336, -0.024], [0.34400000000000003, -0.049], [0.35800000000000004, -0.07]], [0.002, 0.007, 0.002], '#7c2430', { alpha: 0.4, blur: 9 }); // the fold the pectoral grows from
    // blue eye shadow, dark nape, coppery cheek, pale throat
    p.ribbon([[0.122, 0.118], [0.15, 0.127], [0.185, 0.129], [0.218, 0.118]], [0.003, 0.011, 0.012, 0.003], '#4a7cc0', { alpha: 0.6, blur: 9, rag: 0.5 }); for (let i = 0; i < 14; i++) p.spot(0.12 + i * 0.0076, 0.124 + 0.008 * Math.sin(i * 0.24) + (p.r() - 0.5) * 0.01, 0.002 + p.r() * 0.0025, '#3a9ae8', { alpha: 0.75, blur: 2, rag: 0.5 });
    p.ribbon([[0.09, 0.052], [0.13, 0.043], [0.17, 0.037], [0.21, 0.045]], [0.002, 0.006, 0.006, 0.002], '#5aa8dc', { alpha: 0.45, blur: 6 });
    p.patch([[0.02, 0.045], [0.08, 0.115], [0.18, 0.2], [0.24, 0.225], [0.22, 0.17], [0.12, 0.115], [0.06, 0.06]], '#6e1a2a', { alpha: 0.55, blur: 20 });
    p.patch([[0.06, 0.02], [0.13, 0.03], [0.2, 0.02], [0.23, -0.05], [0.14, -0.075]], '#e88c70', { alpha: 0.18, blur: 22 });
    p.patch([[0.23, 0.1], [0.29, 0.09], [0.305, 0.0], [0.27, -0.08], [0.245, 0.0]], '#f4c4b0', { alpha: 0.4, blur: 18 });
    p.ribbon(p.gillLine(-0.006).slice(3, 11), [0.004, 0.011, 0.012, 0.003], '#7c1420', { alpha: 0.6, blur: 7 });
    p.ribbon([[0.0, 0.004], [0.05, -0.01], [0.1, -0.036]], 0.02, '#e07a78', { alpha: 0.7, blur: 7 }); p.ribbon([[0.0, -0.014], [0.05, -0.032], [0.095, -0.054]], 0.016, '#f4c0b4', { alpha: 0.7, blur: 7 });
    p.scatter(24, { t: [0.05, 0.26], v: [0.08, 0.36] }, (t, y, r) => p.spot(t, y, 0.0015 + r() * 0.0015, '#46a8ee', { alpha: 0.7, blur: 2.5 }));
  },
};

// ------------------------------------------------------------------ red lionfish, Pterois volitans
// D XIII,11 with free quills, 14 plumed pectoral rays, zebra bars alternately broad and thin, tentacles over the eyes.
const LF = { dor: { base: [0.235, 0.565], n: 13, rows: [[0, 0.20, 88], [0.1, 0.31, 84], [0.3, 0.42, 76], [0.55, 0.42, 66], [0.8, 0.32, 54], [0.94, 0.19, 44], [1, 0.12, 40]] } };
const bandFin = (n, a, b, w, al = 0.92, jit = 0.02) => (g, api) => { for (let i = 0; i < n; i++) { const q = 0.04 + i / n * 0.97; api.across(s => q + jit * Math.sin(s * 40 + i * 2) + jit * Math.sin(s * 17 + i), w * (i % 2 ? 0.62 : 1), a, al, 6); if (b) api.across(s => q + jit * Math.sin(s * 40 + i * 2) + jit * Math.sin(s * 17 + i), w * 0.25, b, 0.6, 5); } };
const rowDots = (n, col) => (g, api) => { for (let k = 0; k < 7; k++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 1000 + (api.r() - 0.5) * 14, y = 1000 * (1 - (0.14 + k * 0.125 + (api.r() - 0.5) * 0.03)); g.fillStyle = api.rgba(col, 0.7 + api.r() * 0.3); g.beginPath(); g.ellipse(x, y, 300 / n, 26 + api.r() * 12, 0, 0, 7); g.fill(); } };
const leaf = ({ hi, bits, surf, lin, WHITE, V3, curve, lerp, jawW }, { at, len, w, a, curl = 0, out = 25, rings = 2, ph = 0, jaw }) => { const c0 = lin('#6a2a1c'), c1 = lin('#b88a70'), N = hi ? 32 : 5, wf = curve([[0, 0.55], [0.15, 0.42], [0.45, 0.75], [0.72, 1], [0.9, 0.7], [1, 0.03]]);
  for (const s of [1, -1]) { const f = surf(at[0], at[1], s), c = V3(f.p.x * 0.95, f.p.y, f.p.z), P = [c.clone()]; for (let i = 0; i < N; i++) { const q = i / N, e = (a + curl * q) * RAD, o = out * (1 - 0.6 * q) * RAD; c.add(V3(s * Math.sin(o), Math.cos(o) * Math.sin(e), Math.cos(o) * Math.cos(e)).multiplyScalar(len / N)); P.push(c.clone()); }
    bits.grid(N, hi ? 12 : 3, (q, b, i) => { const d = V3().subVectors(P[Math.min(N, i + 1)], P[Math.max(0, i - 1)]).normalize(), W = V3().crossVectors(d, f.n).normalize(), T = V3().crossVectors(W, d), x = Math.cos(b * 6.2832), z = Math.sin(b * 6.2832), k = w * wf(q) * (1 + 0.16 * Math.sin(q * len * 420 + (x > 0 ? 1.3 : 0)) * Math.min(1, q * 3)), p = P[i].clone().addScaledVector(W, x * k).addScaledVector(T, z * Math.min(0.0011, k)), m = Math.min(1, Math.max(0, 0.5 + 1.6 * Math.sin(q * rings * 6.2832 + ph))); return [p.x, p.y, p.z, ...WHITE, [jaw ? jawW(at[0], 0.6) : 0, 0, -len * q * q * 1.2, ph + at[1] * 20], c0.map((v, j) => lerp(v, c1[j], m))]; }); }
};
const lionfish = {
  seed: 53,
  profile: [[0, 0, -0.012, 0], [0.018, 0.028, -0.046, 0.032], [0.06, 0.06, -0.086, 0.058], [0.12, 0.103, -0.121, 0.08], [0.2, 0.146, -0.15, 0.092], [0.3, 0.17, -0.166, 0.09], [0.43, 0.165, -0.164, 0.077], [0.58, 0.135, -0.138, 0.056], [0.75, 0.09, -0.096, 0.035], [0.9, 0.056, -0.06, 0.02], [1, 0.055, -0.058, 0.012]],
  mid: [[0, -0.006], [0.2, -0.01], [1, 0]], roundTop: [[0, 1], [0.12, 0.86], [0.3, 1.05], [1, 1]], roundBot: [[0, 0.95], [0.2, 0.88], [0.5, 1], [1, 1]],
  displace(t, v, { y, gauss, smooth }) { // brow ridge, cheek ridge, and the notch behind the eyes
    return 0.013 * gauss(v - 0.215, 0.045) * smooth(0.1, 0.13, t) * (1 - smooth(0.19, 0.24, t)) + 0.009 * gauss(y + 0.02 + 0.10 * (t - 0.1), 0.011) * smooth(0.1, 0.15, t) * (1 - smooth(0.24, 0.29, t)) - 0.010 * gauss(t - 0.215, 0.022) * (1 - smooth(0.1, 0.24, v)) + 0.006 * gauss(v - 0.16, 0.04) * gauss(t - 0.265, 0.035);
  },
  gill: { t: 0.352, v: [0.26, 0.88], vc: 0.5, bulge: 0.055, lift: 0.008 },
  mouth: { line: [[0, -0.007], [0.035, -0.0205], [0.08, -0.043], [0.122, -0.071]], open: 0.62, rest: 0.03, jut: 0.006, lip: { h: 0.006, w: 0.012 }, inside: ['#e6c0b0', '#7a3430', '#160606'], teeth: { n: 26, size: 0.0035, inset: 0.86 } },
  eye: { t: 0.152, y: 0.066, r: 0.0275, iris: ['#e8c070', '#a8442c', '#4a1812'], pupil: 0.44, metal: 0.3, face: 0.3, bulge: 0.14, socket: 0.22, bar: '#5a1a12', white: '#6a2a1c', lid: '#3a120c' },
  headLines: { opercle: 0.8, pre: 0.8, sub: 0.6, maxilla: 1, cheek: 0.6, nostrilAt: [0.092, 0.062], nostril: 0.6, pores: 0.4 },
  scale: { size: 0.0098, kind: 'cycloid', aspect: 1.1, relief: 0.6, glint: 0.35, edge: 0.2, rim: 0.05, pocket: 0.2, vary: 0.16, quant: 0.35, edgeColor: '#4a1810', cheek: 0.7, nape: 0.24, striae: 0 },
  lateral: { path: [[0.36, 0.09], [0.6, 0.07], [0.85, 0.02], [1, 0.0]], dark: 0.2 },
  skin: { rough: 0.5, irid: 0.1, wet: 0.6, wetRough: 0.2, speckle: 0.5, noise: 0.55, hue: 0.2 },
  swim: { style: 'labriform', amp: 0.022, fin: 0.12, finRate: 0.7 },
  fins: {
    quills: { kind: 'dorsal', ...LF.dor, spines: 13, rip: [1, 0], flex: 0.35, res: 768, cols: 104, steps: 14, notch: [0.9, 0.9], rayWidth: 0.1, alpha: [0.95, 1], thin: 0, fray: 0.05, color: ['#e8cdb8', '#efdccb'], blend: 0.05, paint: bandFin(10, '#5e1a10', '#8a3420', 74, 0.95, 0.012) },
    dorsal2: { kind: 'dorsal', base: [0.575, 0.875], n: 11, rows: [[0, 0.12, 66], [0.25, 0.2, 56], [0.6, 0.21, 42], [1, 0.12, 16]], color: ['#d8b49c', '#e8d4c0', '#efe0d0'], alpha: [0.28, 0.85], rayColor: '#c89878', notch: [0, 0.08], paint: rowDots(11, '#5e1a12') },
    anal: { base: [0.63, 0.855], n: 10, spines: 3, spineR: 0.0035, spineColor: '#d8a890', rows: [[0, 0.09, -70], [0.22, 0.17, -64], [0.6, 0.22, -46], [1, 0.12, -16]], color: ['#d8b49c', '#e8d4c0', '#efe0d0'], alpha: [0.28, 0.85], rayColor: '#c89878', notch: [0.25, 0.08], paint: rowDots(10, '#5e1a12') },
    caudal: { n: 14, rows: [[0, 0.215, 24], [0.2, 0.255, 15], [0.5, 0.27, 0], [0.8, 0.255, -15], [1, 0.215, -24]], color: ['#d8b49c', '#e8d4c0', '#efe0d0'], alpha: [0.28, 0.85], rayColor: '#c89878', notch: [0, 0.05], paint: rowDots(14, '#5e1a12') },
    pectoral: { at: [0.345, 0.0], span: 0.115, baseAngle: -76, n: 14, out: [44, 30], cup: 10, res: 1024, cols: 112, steps: 16, flex: 0.45, rows: [[0, 0.46, 50, -26], [0.2, 0.54, 30, -22], [0.45, 0.55, 5, -12], [0.7, 0.45, -22, -4], [0.88, 0.34, -45, 4], [1, 0.25, -62, 8]], rip: [3, 0.03], notch: [0, 0.62], rayWidth: 0.1, branch: 1.2, alpha: [0.93, 1], thin: 0, fray: 0.05, color: ['#c98a70', '#e2bfa8', '#efdccb'], rayColor: '#e8cdb8', paint: bandFin(13, '#581810', '#84301c', 60, 0.95, 0.014) },
    pelvic: { at: [0.375, -0.155], span: 0.05, baseAngle: -8, n: 6, spines: 1, spineR: 0.004, spineColor: '#d8a890', out: [30, 12], cup: 6, rows: [[0, 0.24, -62], [0.35, 0.31, -46], [0.75, 0.24, -30], [1, 0.12, -14]], notch: [0.1, 0.16], color: ['#4a1812', '#38120e', '#2a0e0c'], alpha: [0.94, 1], thin: 0.05, paint(g, a) { for (let k = 0; k < 6; k++) for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(240,222,206,.9)'; g.beginPath(); g.ellipse((i + 0.5) / 6 * 1000 + (a.r() - 0.5) * 40, 930 - k * 150 + (a.r() - 0.5) * 40, 26, 17, 0, 0, 7); g.fill(); } } },
  },
  build(api) { // the thirteen venomous quills: hard, round, ringed in step with the bands on the skin behind them
    const { hi, bits, B, curve, lerp, lin, smooth, WHITE } = api;
    // skin tassels: flat, frilled, banded like the rest. Over the eye, on the snout, along the upper lip and chin
    leaf(api, { at: [0.146, 0.106], len: 0.085, w: 0.0062, a: 88, curl: -70, out: 24, rings: 4 });
    if (hi) {
    leaf(api, { at: [0.058, 0.05], len: 0.026, w: 0.0042, a: 70, curl: 20, out: 34, rings: 2 });
    leaf(api, { at: [0.052, -0.024], len: 0.026, w: 0.0052, a: -80, curl: 40, out: 30, rings: 2 });
    leaf(api, { at: [0.095, -0.046], len: 0.034, w: 0.0066, a: -72, curl: 50, out: 28, rings: 2, ph: 1 });
    leaf(api, { at: [0.128, -0.06], len: 0.024, w: 0.005, a: -66, curl: 50, out: 26, rings: 1, ph: 2 });
    leaf(api, { at: [0.03, -0.05], len: 0.02, w: 0.0044, a: -75, curl: 30, out: 16, rings: 1, jaw: 1 });
    leaf(api, { at: [0.2, -0.105], len: 0.026, w: 0.006, a: -40, curl: 20, out: 26, rings: 2, ph: 3 }); }
    const { base, n, rows } = LF.dor, L = curve(rows, 1), A = curve(rows, 2), a0 = lin('#5e1a10'), b0 = lin('#e4c8b4'), pale = (q, s) => { let k = 1; for (let j = 0; j < 10; j++) { const c = 0.04 + j / 10 * 0.97 + 0.012 * Math.sin(s * 40 + j * 2) + 0.012 * Math.sin(s * 17 + j), w = 0.037 * (j % 2 ? 0.62 : 1); k = Math.min(k, smooth(w - 0.008, w + 0.008, Math.abs(q - c))); } return k; };
    for (let i = 0; i < n; i++) { const s = (i + 0.5) / n, t = lerp(base[0], base[1], s), len = L(s), a = A(s) * RAD, y0 = B.top(t) - 0.006;
      bits.grid(hi ? 60 : 10, hi ? 7 : 3, (q, b) => { const r = (hi ? 0.0052 : 0.0062) * Math.pow(1 - q, 0.62) + 0.0004, c = Math.cos(b * 6.2832) * r, d = Math.sin(b * 6.2832) * r, k = pale(q, s); return [d, y0 + Math.sin(a) * len * q + Math.cos(a) * c, t + Math.cos(a) * len * q - Math.sin(a) * c, ...WHITE, [0, 0, len * q * q * 0.35, s * 2.5 + base[0] * 5], a0.map((v, j) => lerp(v, b0[j], k))]; }); }
  },
  paint(p) {
    p.shade([[0, '#a87c66'], [0.25, '#c8a48c'], [0.55, '#dcc0ac'], [1, '#e8d4c4']]);
    p.shade([[0, '#000'], [1, '#0a0a0a']], { on: 'silver' });
    p.mottle(70, 0.03, ['#b87860', '#f4e8de', '#a8705a'], { alpha: 0.28 });
    const dk = '#48160f', rd = '#8a4430';
    const bar = (pts, w, a = 0.97) => { const W = [].concat(w); p.ribbon(pts, W.map(x => x * 1.12), rd, { alpha: 0.75 * a, blur: 4, rag: 0.1 }); p.ribbon(pts, W, dk, { alpha: a, blur: 3, rag: 0.14 }); p.ribbon(pts, W.map(x => x * 0.4), '#7e2c1a', { alpha: 0.5, blur: 9 }); };
    // flank: broad bar, thin bar, broad bar, each leaning and waving a little
    const B = [[0.335, 0.026, 1], [0.372, 0.007, 0], [0.408, 0.028, 1], [0.446, 0.007, 0], [0.482, 0.027, 1], [0.519, 0.0065, 0], [0.553, 0.026, 1], [0.588, 0.006, 0], [0.621, 0.025, 1], [0.655, 0.006, 0], [0.687, 0.023, 1], [0.719, 0.0055, 0], [0.75, 0.022, 1], [0.78, 0.005, 0], [0.81, 0.02, 1], [0.839, 0.005, 0], [0.868, 0.019, 1], [0.896, 0.005, 0], [0.924, 0.017, 1], [0.95, 0.005, 0], [0.976, 0.014, 1]];
    B.forEach(([t, w, big], i) => { const T = p.top(t) * 1.0, D = p.bot(t), j = () => (p.r() - 0.5) * 0.009; const m = (T + D) / 2; bar([[t - 0.016 + j(), T], [t + j(), (T + m) / 2], [t + 0.007 + j(), m], [t + 0.004 + j(), (m + D) / 2], [t - 0.012 + j(), D]], (big ? [w, w * 1.08, w * 0.95, w, w * 0.55] : [w, w * 1.1, w, w, w * 0.7]).map(x => x * (big ? 1.2 : 1.12)), big ? 0.97 : 0.85); });
    // head: bars fan out from the eye
    bar([[0.2, 0.146], [0.17, 0.105], [0.152, 0.066], [0.158, 0.03], [0.178, -0.02], [0.186, -0.075], [0.17, -0.13]], [0.024, 0.026, 0.034, 0.028, 0.03, 0.026, 0.012]);
    bar([[0.292, 0.17], [0.272, 0.11], [0.258, 0.05], [0.262, -0.01], [0.276, -0.075], [0.26, -0.155]], [0.028, 0.028, 0.026, 0.028, 0.028, 0.014]);
    bar([[0.243, 0.158], [0.222, 0.105], [0.21, 0.05], [0.218, -0.01], [0.232, -0.07], [0.222, -0.14]], [0.007, 0.009, 0.008, 0.009, 0.008, 0.005], 0.9);
    bar([[0.125, 0.105], [0.105, 0.07], [0.097, 0.03], [0.112, -0.012], [0.126, -0.05]], [0.018, 0.02, 0.018, 0.018, 0.01]); bar([[0.082, 0.078], [0.064, 0.045], [0.058, 0.012], [0.068, -0.02]], [0.008, 0.011, 0.01, 0.007], 0.9); bar([[0.045, 0.05], [0.028, 0.026], [0.022, 0.002], [0.026, -0.014]], [0.012, 0.014, 0.013, 0.008]);
    for (const [a, b, c, d, w] of [[0.052, -0.012, 0.06, -0.03, 0.013], [0.094, -0.034, 0.1, -0.052, 0.014], [0.028, -0.026, 0.034, -0.036, 0.01], [0.072, -0.05, 0.078, -0.062, 0.012], [0.11, -0.074, 0.116, -0.088, 0.011]]) bar([[a, b], [c, d]], [w * 0.8, w, w * 0.6], 0.9); // the bars run over the lips
    const hair = (pts, w) => p.ribbon(pts, [w * 0.6, w, w, w * 0.5], '#7c3322', { alpha: 0.7, blur: 3, rag: 0.4 });
    hair([[0.315, 0.165], [0.299, 0.1], [0.296, 0.03], [0.302, -0.05], [0.298, -0.14]], 0.0042); hair([[0.266, 0.168], [0.246, 0.11], [0.234, 0.05], [0.239, -0.01], [0.252, -0.07]], 0.0032); hair([[0.215, 0.15], [0.197, 0.1], [0.189, 0.04], [0.196, -0.02], [0.206, -0.08]], 0.0036);
    hair([[0.14, 0.02], [0.142, -0.01], [0.153, -0.05], [0.155, -0.09]], 0.0034); hair([[0.082, 0.03], [0.083, 0.0], [0.095, -0.032]], 0.003); hair([[0.044, 0.02], [0.042, 0.0], [0.048, -0.02]], 0.0026);
    bar([[0.02, -0.03], [0.035, -0.05], [0.04, -0.075]], [0.01, 0.013, 0.006]); bar([[0.075, -0.06], [0.09, -0.08], [0.092, -0.105]], [0.01, 0.013, 0.007]); bar([[0.13, -0.085], [0.14, -0.105], [0.138, -0.125]], [0.008, 0.011, 0.006]);
    p.scatter(40, { t: [0.02, 0.32], v: [0.55, 0.98] }, (t, y, r) => p.spot(t, y, 0.0025 + r() * 0.003, dk, { alpha: 0.4, blur: 3, rag: 0.4 }));
    p.shade([[0, '#1a1a1a'], [1, '#1a1a1a']], { on: 'gloss' });
  },
};

// ------------------------------------------------------------------ green moray, Gymnothorax funebris
// All muscle: swollen nape, no scales, no paired fins, a round gill hole, mouth always working, one long fleshy fin.
const moray_eel = {
  seed: 59,
  profile: [[0, 0.0, -0.005, 0], [0.008, 0.0105, -0.0135, 0.0095], [0.03, 0.021, -0.0215, 0.0175], [0.055, 0.034, -0.0275, 0.0235], [0.085, 0.0525, -0.036, 0.031], [0.12, 0.066, -0.047, 0.0385], [0.155, 0.0635, -0.0505, 0.0405], [0.23, 0.0515, -0.0495, 0.037], [0.4, 0.0435, -0.0475, 0.033], [0.6, 0.0375, -0.042, 0.0265], [0.8, 0.027, -0.0305, 0.0165], [0.93, 0.0135, -0.0155, 0.007], [1, 0.0016, -0.002, 0.0008]],
  mid: [[0, -0.003], [0.08, 0.0], [0.2, -0.002], [1, 0]], roundTop: [[0, 1], [0.1, 1.12], [0.2, 1.05], [1, 1.1]], roundBot: [[0, 0.95], [0.3, 0.92], [1, 1]],
  displace(t, v, { gauss, smooth }) { // jaw muscles bulge behind the eye, throat folds
    return 0.007 * gauss(t - 0.105, 0.032) * gauss(v - 0.42, 0.16) + 0.00028 * (Math.sin(t * 330 + v * 9) + 0.6 * Math.sin(t * 521 - v * 14)) * smooth(0.52, 0.72, v) * smooth(0.075, 0.095, t) * (1 - smooth(0.15, 0.2, t));
  },
  gill: false, rings: 300, ringPow: 1.7,
  mouth: { line: [[0, -0.003], [0.03, -0.0035], [0.06, -0.006], [0.082, -0.0125]], open: 0.62, rest: 0.5, jut: 0.002, throat: 0.06, dome: 0.008, lip: { h: 0.0018, w: 0.005 }, inside: ['#a88c74', '#7c4a40', '#1e0a09'], tongue: 0.4,
    teeth: [{ jaw: 'upper', n: 10, sizes: [[0, 0.0075], [0.2, 0.0085], [0.5, 0.0052], [1, 0.003]], width: 0.17, inset: 0.86, range: [0.06, 0.88], lean: 0.55, vary: 0.7, color: '#ded8c0', seed: 2 }, { jaw: 'lower', n: 9, sizes: [[0, 0.007], [0.2, 0.0078], [0.5, 0.0046], [1, 0.003]], width: 0.17, inset: 0.84, range: [0.1, 0.88], lean: 0.55, vary: 0.7, color: '#ded8c0', seed: 7 }] },
  eye: { t: 0.041, y: 0.0135, r: 0.0066, iris: ['#c8b868', '#5e6630', '#28300f'], pupil: 0.52, metal: 0.3, white: '#3c4420', lid: '#262c12', bulge: 0.1, socket: 0.12, shadeTop: 0.5 },
  headLines: { opercle: 0, pre: 0, maxilla: 0.5, cheek: 0.6, nostril: 0, pores: 0 },
  scale: { kind: 'none' }, lateral: false,
  skin: { rough: 0.46, irid: 0.05, wet: 0.85, wetRough: 0.17, wetNormal: 0.16, speckle: 0.5, speckColor: '#1c220c', noise: 0.6, hue: 0.05, bump: 1.1, lowRough: 0.36 }, finSkin: { rough: 0.55, wet: 0.35, normal: 0.7 },
  swim: { style: 'anguilliform', amp: 0.075, sag: 0.26 },
  tailBase: 0.012,
  fins: {
    dorsal: { base: [0.092, 0.996], n: 90, res: 1024, cols: 160, rows: [[0, 0.005, 24], [0.05, 0.011, 38], [0.14, 0.021, 48], [0.26, 0.027, 52], [0.6, 0.029, 50], [0.9, 0.027, 34], [1, 0.034, 9]], alpha: [1, 1], thin: 0, notch: [0, 0.004], fray: 0.01, relief: 0.35, rayWidth: 0.3, rayTone: 0.85, blend: 0.45, rip: [5, 0.09], phase: 14, color: ['#383e1c', '#414822', '#50562c'], edge: ['#70753c', 30], paint(g, a) { for (let i = 0; i < 90; i++) { const x = i * 11.2 + a.r() * 6; g.strokeStyle = `rgba(28,40,8,${0.08 + a.r() * 0.16})`; g.lineWidth = 2 + a.r() * 1.5; g.beginPath(); g.moveTo(x, 1000); g.lineTo(x + 7, 200); g.stroke(); } } },
    anal: { base: [0.5, 0.996], n: 60, res: 768, cols: 120, rows: [[0, 0.004, -40], [0.1, 0.014, -48], [0.6, 0.02, -46], [0.9, 0.024, -34], [1, 0.034, -9]], alpha: [1, 1], thin: 0, notch: [0, 0.004], fray: 0.01, relief: 0.35, rayWidth: 0.3, rayTone: 0.85, blend: 0.45, rip: [3, 0.09], phase: 8, color: ['#383e1c', '#424822', '#50562c'], edge: ['#70753c', 34] },
    caudal: { n: 12, rows: [[0, 0.026, 7], [0.5, 0.031, 0], [1, 0.026, -7]], inset: 0.004, bulge: 0, alpha: [1, 1], thin: 0, notch: [0, 0.01], relief: 0.35, rayTone: 0.85, color: ['#414822', '#50562c'], edge: ['#70753c', 50], res: 256 },
  },
  build({ hi, tube, bits, B, V3, surf, lin, WHITE }) { // front nostrils are little tubes at the very tip of the snout
    if (!hi) return; for (const s of [1, -1]) { const f = surf(0.0062, 0.004, s), a = f.p, d = V3(0.55 * s, 0.45, -0.7).normalize(); tube([0, 0.3, 0.65, 1].map(q => [a.x + d.x * (0.0068 * q - 0.001), a.y + d.y * (0.0068 * q - 0.001), a.z + d.z * (0.0068 * q - 0.001)]), [0.0021, 0.0015, 0.0012, 0.0014], { skin: [0.02, 0.2], sides: 10, uvLen: 0.004, cap: false }); }
  },
  paint(p) {
    p.shade([[0, [[0, '#4a5028'], [0.35, '#5e6432'], [0.65, '#6e723e'], [1, '#84844e']]], [0.2, [[0, '#30361a'], [0.35, '#454b22'], [0.65, '#555a2c'], [1, '#6c6e40']]], [1, [[0, '#2a3016'], [0.35, '#3c421e'], [0.65, '#4a5026'], [1, '#5a5e32']]]]);
    p.shade([[0, '#080808'], [1, '#101010']], { on: 'silver' });
    p.mottle(150, 0.022, ['#2a3414', '#7c8238', '#343e18', '#8a8c42'], { alpha: 0.3 });
    p.mottle(700, 0.007, ['#262f10', '#8c9046', '#38421a', '#9a9a50'], { alpha: 0.26 });
    // thick, loose skin: fine creases round the body, deepest on the throat and where it bends
    p.scatter(900, { t: [0.05, 0.99], v: [0.04, 0.96] }, (t, y, r) => p.spot(t, y, 0.0006 + r() * 0.0007, r() < 0.7 ? '#000' : '#fff', { on: 'relief', ry: 0.003 + r() * 0.006, alpha: 0.12 + r() * 0.2, blur: 1.5, rag: 0.4 }));
    p.scatter(320, { t: [0.0, 1], v: [0.02, 0.98] }, (t, y, r) => p.spot(t, y, 0.0015 + r() * 0.0032, r() < 0.8 ? '#242c10' : '#80844a', { alpha: 0.15 + r() * 0.2, blur: 4, rag: 0.5 }));
    // the gill opening: a dark round hole, wrinkles running into it
    p.spot(0.168, -0.004, 0.0125, '#3a4a12', { ry: 0.0095, alpha: 0.8, blur: 8 }); p.spot(0.168, -0.004, 0.012, '#fff', { on: 'relief', ry: 0.009, alpha: 0.4, blur: 6 }); p.spot(0.168, -0.004, 0.0078, '#0c0f05', { ry: 0.0054, blur: 3 }); p.spot(0.168, -0.004, 0.0075, '#000', { on: 'relief', ry: 0.005, blur: 4 });
    // sensory pores along the jaws, darker lips
    for (let i = 0; i < 5; i++) { p.spot(0.012 + i * 0.013, 0.005 + 0.0005 * i, 0.0011, '#161e06', { alpha: 0.9, blur: 1 }); p.spot(0.012 + i * 0.013, 0.005 + 0.0005 * i, 0.0012, '#000', { on: 'relief', blur: 1 }); p.spot(0.014 + i * 0.012, -0.0125 - 0.001 * i, 0.0011, '#161e06', { alpha: 0.9, blur: 1 }); p.spot(0.014 + i * 0.012, -0.0125 - 0.001 * i, 0.0012, '#000', { on: 'relief', blur: 1 }); }
    p.spot(0.033, 0.0185, 0.0013, '#161e06', { alpha: 0.9, blur: 1.5 });
    p.shade([[0, '#505050'], [1, '#3a3a3a']], { on: 'gloss' });
  },
};

// ------------------------------------------------------------------ greater amberjack, Seriola dumerili
// Olive "fighter" bar from the lip through the eye to the nape, amber racing stripe, short first dorsal, no scutes.
const amberjack = {
  seed: 61,
  profile: [[0, 0, -0.004, 0], [0.018, 0.027, -0.027, 0.018], [0.06, 0.063, -0.054, 0.038], [0.14, 0.108, -0.086, 0.06], [0.25, 0.14, -0.114, 0.075], [0.38, 0.153, -0.136, 0.082], [0.5, 0.146, -0.136, 0.078], [0.65, 0.107, -0.108, 0.058], [0.8, 0.054, -0.06, 0.033], [0.91, 0.0245, -0.028, 0.0205], [0.96, 0.0215, -0.0235, 0.017], [1, 0.029, -0.031, 0.011]],
  mid: [[0, -0.002], [0.3, 0.004], [1, -0.001]],
  displace(t, v, { gauss, smooth }) { return 0.005 * gauss(v - 0.5, 0.055) * smooth(0.89, 0.94, t) * (1 - smooth(0.985, 1, t)) - 0.004 * gauss(t - 0.9, 0.012) * (gauss(v, 0.07) + gauss(v - 1, 0.07)); }, // fleshy keel, and the grooves above and below the tail stalk
  gill: { t: 0.272, v: [0.18, 0.91], vc: 0.52, bulge: 0.05, lift: 0.006 },
  mouth: { line: [[0, -0.002], [0.05, -0.014], [0.112, -0.037]], open: 0.6, jut: 0.002, lip: { h: 0.0045, w: 0.01 }, inside: ['#e0b8a8', '#7a3430', '#170606'], teeth: { n: 28, size: 0.003, inset: 0.88 } },
  eye: { t: 0.131, y: 0.0265, r: 0.0205, iris: ['#f3e4b4', '#c9a862', '#5a4a2a'], pupil: 0.5, metal: 0.7, white: '#46422c', lid: '#2c2a1a' },
  headLines: { opercle: 0.85, pre: 0.7, sub: 0, maxilla: 1.3, cheek: 0.5, nostrilAt: [0.082, 0.038], nostril: 0.7, pores: 0.1 },
  scale: { size: 0.0072, aspect: 1.1, relief: 0.6, glint: 0.8, edge: 0.2, rim: 0.02, pocket: 0.14, vary: 0.18, quant: 0.5, edgeColor: '#5a5a48', cheek: 0.5, nape: 0.18, striae: 0 },
  lateral: { path: [[0.275, 0.06], [0.4, 0.058], [0.6, 0.026], [0.75, 0.004], [1, -0.001]], dark: 0.3, relief: 1.2 },
  skin: { rough: 0.3, silverRough: 0.21, irid: 0.5, iridNm: 330, wet: 0.85, wetRough: 0.1, speckle: 0.1, noise: 0.25, hue: 0.14 },
  swim: { style: 'carangiform', amp: 0.05 },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.335, 0.435], n: 7, spines: 7, spineR: 0.0016, spineColor: '#8a805a', rows: [[0, 0.02, 58], [0.35, 0.05, 48], [0.7, 0.04, 36], [1, 0.015, 18]], color: ['#6a6448', '#8a8260'], notch: [0.35, 0], alpha: [0.65, 1] },
    dorsal: { base: [0.455, 0.872], n: 33, rows: [[0, 0.132, 48, -8], [0.04, 0.118, 46, -8], [0.14, 0.08, 44, -4], [0.3, 0.052, 42, 0], [0.85, 0.032, 34, 0], [1, 0.045, 9, 0]], color: ['#5a5444', '#645c48', '#484234'], alpha: [0.85, 1], thin: 0.1, notch: [0, 0.02], res: 768, edge: ['#b8a878', 45] },
    anal: { base: [0.615, 0.872], n: 21, rows: [[0, 0.102, -47, 8], [0.05, 0.090, -45, 8], [0.18, 0.058, -43, 4], [0.38, 0.038, -40, 0], [0.85, 0.028, -34, 0], [1, 0.042, -9, 0]], color: ['#6c6450', '#766c54', '#565040'], alpha: [0.85, 1], thin: 0.1, notch: [0, 0.02], edge: ['#a89e82', 40] },
    caudal: { n: 22, rows: [[0, 0.325, 45, -10], [0.08, 0.315, 41, -10], [0.25, 0.185, 27, -4], [0.5, 0.078, 0, 0], [0.75, 0.185, -27, 4], [0.92, 0.315, -41, 10], [1, 0.325, -45, 10]], color: ['#5e5644', '#4c4638', '#38342c'], alpha: [0.95, 1], thin: 0.05, edge: ['#2c281c', 40], paint(g) { const q = g.createLinearGradient(900, 0, 1000, 0); q.addColorStop(0, 'rgba(214,200,150,0)'); q.addColorStop(1, 'rgba(190,176,136,.45)'); g.fillStyle = q; g.fillRect(900, 0, 100, 1000); } },
    pectoral: { at: [0.29, -0.03], tuck: 0.985, blend: 0.36, span: 0.034, baseAngle: -64, n: 20, out: 18, rows: [[0, 0.12, 2, -8], [0.15, 0.145, -3, -8], [0.4, 0.135, -12, -4], [0.75, 0.085, -28, 0], [1, 0.045, -46, 0]], color: ['#6e6852', '#8e866a', '#a29a80'], alpha: [0.78, 1] },
    pelvic: { at: [0.315, -0.122], span: 0.022, baseAngle: -5, n: 6, spines: 1, out: 13, rows: [[0, 0.155, -30], [0.3, 0.15, -26], [1, 0.05, -10]], color: ['#a89a68', '#8c8054', '#e0d8bc'], alpha: [0.8, 1] },
  },
  paint(p) {
    p.shade([[0, [[0, '#383a32'], [0.2, '#585a48'], [0.38, '#9a9684'], [0.58, '#dcdad2'], [1, '#f2f1ec']]], [0.35, [[0, '#25282a'], [0.18, '#42443e'], [0.36, '#827e74'], [0.55, '#dcd9d4'], [1, '#fafaf8']]], [1, [[0, '#242a26'], [0.2, '#41473c'], [0.4, '#857f72'], [0.58, '#d6d2ca'], [1, '#f4f3f0']]]]);
    p.shade([[0, '#141414'], [0.2, '#2c2c2c'], [0.38, '#7c7c7c'], [0.55, '#b8b8b8'], [0.72, '#949494'], [0.88, '#606060'], [1, '#3c3c3c']], { on: 'silver' });
    p.mottle(40, 0.05, ['#a89474', '#707884', '#d8c8c0', '#86788c'], { alpha: 0.18, v: [0.15, 0.8] });
    p.ribbon([[0.288, -0.026], [0.296, -0.046], [0.31, -0.062]], [0.002, 0.007, 0.002], '#4a463c', { alpha: 0.4, blur: 9 }); // the fold the pectoral grows from
    // the amber stripe, eye to tail
    const s = [[0.15, 0.028], [0.25, 0.04], [0.4, 0.042], [0.58, 0.026], [0.75, 0.008], [0.9, 0.0], [1, 0.0]];
    p.ribbon(s, [0.02, 0.034, 0.042, 0.04, 0.03, 0.022, 0.024], '#a4824c', { alpha: 0.42, blur: 24 }); p.ribbon(s, [0.012, 0.019, 0.024, 0.024, 0.02, 0.015, 0.018], '#a87c38', { alpha: 0.36, blur: 16 }); p.ribbon(s, [0.01, 0.016, 0.02, 0.02, 0.016, 0.01, 0.01], '#6c6c6c', { on: 'silver', alpha: 0.6, blur: 9 });
    // the fighter bar
    const f = [[0.03, 0.002], [0.075, 0.012], [0.131, 0.03], [0.18, 0.066], [0.225, 0.098], [0.262, 0.126], [0.28, 0.146]];
    p.ribbon(f, [0.018, 0.03, 0.042, 0.04, 0.036, 0.034, 0.03], '#3a3a1c', { alpha: 0.4, blur: 12 }); p.ribbon(f, [0.01, 0.018, 0.028, 0.027, 0.025, 0.022, 0.018], '#2c2c14', { alpha: 0.88, blur: 6 }); p.ribbon(f, [0.016, 0.026, 0.036, 0.034, 0.03, 0.028, 0.024], '#161616', { on: 'silver', alpha: 0.85, blur: 9 });
    p.patch([[-0.005, 0.004], [0.03, 0.036], [0.08, 0.075], [0.16, 0.115], [0.19, 0.1], [0.11, 0.05], [0.05, 0.02]], '#42422f', { alpha: 0.45, blur: 20 });
    p.patch([[0.07, 0.0], [0.16, 0.0], [0.24, 0.02], [0.25, -0.05], [0.16, -0.075]], '#e6d8c8', { alpha: 0.35, blur: 24 });
    p.ribbon([[0.0, -0.002], [0.05, -0.012], [0.105, -0.032]], 0.016, '#a8987c', { alpha: 0.6, blur: 7 });
    p.patch([[0.88, 0.03], [1, 0.035], [1, -0.035], [0.9, -0.03]], '#7a6c40', { alpha: 0.35, blur: 20 });
  },
};

// ------------------------------------------------------------------ giant oarfish, Regalecus glesne
// A polished ribbon. Crimson fin from the brow to the tail, a crown of plumed streamers, two oar-tipped pelvic rays.
const RED = '#d8141c', J = [0, 0.5, -0.6, 0.3, -0.2, 0.8, -0.7, 0.2, 0.6, -0.5, 0.1], CREST = Array.from({ length: 11 }, (_, i) => { const q = i / 10; return { t: 0.021 + q * 0.042, len: (i < 5 ? 0.262 - 0.014 * i : 0.185 - 0.021 * (i - 5)) * (1 + 0.06 * J[i]), a: 101 - q * 43 + J[(i + 3) % 11] * 2, curl: -76 + q * 16 + J[(i + 5) % 11] * 9, r: 0.00078, k: 0.8 + 0.28 * J[(i + 7) % 11] }; });
const seg = (a, b, k, rows, ex = {}) => ({ kind: 'dorsal', base: [a, b], n: 62, cols: 160, steps: 8, rows, rip: [3, 0.10], seed: 3, phase: 5 * (b - a) + 6.2832 * k, flex: 1.6, notch: [0, 0.10], alpha: [0.8, 1], thin: 0.2, branch: 1.3, segments: 0, rayWidth: 0.2, rayColor: '#a81218', rayTone: 0.9, color: ['#780a12', '#b41a22', '#d6443e'], blend: 0.03, ...ex });
const oarfish = {
  seed: 67,
  profile: [[0, 0.002, -0.004, 0], [0.003, 0.0095, -0.0105, 0.0034], [0.012, 0.0165, -0.0185, 0.0072], [0.026, 0.0275, -0.0265, 0.0096], [0.046, 0.0355, -0.0315, 0.0106], [0.1, 0.0375, -0.0345, 0.0104], [0.22, 0.0375, -0.036, 0.0100], [0.45, 0.0335, -0.033, 0.0086], [0.7, 0.0255, -0.0255, 0.0062], [0.88, 0.0165, -0.0165, 0.0038], [0.97, 0.009, -0.009, 0.0026], [1, 0.0055, -0.0055, 0.0015]],
  mid: [[0, -0.001], [0.05, 0.001], [1, 0]], roundTop: [[0, 1], [0.05, 1.05], [0.2, 1.15], [1, 1.1]], roundBot: [[0, 1], [0.1, 1.1], [1, 1.1]],
  gill: false, // drawn by hand below: the engine's gill flare is wider than this whole head
  displace(t, v, { gauss, smooth }) { const g = 0.0625 - 0.011 * Math.pow((v - 0.56) / 0.34, 2), e = smooth(0.2, 0.32, v) * (1 - smooth(0.82, 0.92, v)); return e * (0.0013 * gauss(t - g + 0.003, 0.0045) * (t < g ? 1 : 0.2) - 0.0007 * gauss(t - g - 0.0022, 0.0016)); },
  mouth: { line: [[0, 0.001], [0.0035, -0.005], [0.0085, -0.0135]], open: 0.7, jut: 0.001, lip: { h: 0.001, w: 0.0022 }, throat: 0.02, deep: 0.014, dome: 0.003, inside: ['#d8b0b0', '#5a1c22', '#120406'] },
  eye: { t: 0.0255, y: 0.0055, r: 0.0081, iris: ['#f6f4e6', '#d2dadc', '#7a8a94'], pupil: 0.46, metal: 0.9, shadeTop: 0.5, white: '#6a7e8a', lid: '#39505e', bulge: 0.03, socket: 0.06 },
  headLines: { opercle: 0, pre: 0, sub: 0, maxilla: 0, cheek: 0.2, nostril: 0.4, pores: 0 },
  scale: { kind: 'none' },
  lateral: false,
  skin: { rough: 0.3, silverRough: 0.17, irid: 0.75, iridNm: 400, wet: 0.95, wetRough: 0.09, wetNormal: 0.08, speckle: 0.05, noise: 0.16, hue: 0.1, bump: 0.8 }, reliefDepth: 0.0032, finSkin: { rough: 0.78, wet: 0, normal: 0.6 },
  rings: 420, ringPow: 1.35, tailBase: 0.004, tailBlend: false,
  swim: { style: 'ribbon', amp: 0.03, k: 12.5, fin: 0.16, finRate: 1.2, sag: 0.2 },
  fins: {
    dorsal1: seg(0.056, 0.29, 2, [[0, 0.026, 70], [0.08, 0.034, 67], [0.4, 0.038, 66], [1, 0.040, 64]], { res: 1024 }),
    dorsal2: seg(0.29, 0.525, 2, [[0, 0.040, 64], [1, 0.039, 62]], { share: 'dorsal1' }),
    dorsal3: seg(0.525, 0.76, 2, [[0, 0.039, 62], [1, 0.034, 56]], { share: 'dorsal1' }),
    dorsal4: seg(0.76, 0.995, 2, [[0, 0.034, 56], [0.6, 0.026, 46], [1, 0.02, 18]], { share: 'dorsal1' }),
    crest: { kind: 'dorsal', base: [0.0195, 0.0655], n: 11, spines: 11, cols: 88, steps: 16, rip: [1, 0], flex: 0.8, rows: [[0, 0.115, 100, -34], [0.45, 0.09, 81, -30], [1, 0.045, 57, -34]], notch: [0.72, 0.72], alpha: [0.62, 1], thin: 0.1, segments: 0, rayWidth: 0.12, color: ['#7e0810', '#b01018', '#cc2420'], rayColor: '#d83a2c', blend: 0.03, lowCols: 14, lowSteps: 4 },
    caudal: { n: 5, res: 256, bulge: 0.0, inset: 0.012, rows: [[0, 0.04, 14], [0.5, 0.045, -4], [1, 0.03, -20]], notch: [0, 0.35], alpha: [0.9, 1], thin: 0.1, color: ['#8c0812', '#c81e1c'] },
    pectoral: { at: [0.0685, -0.0165], tuck: 0.985, blend: 0.12, span: 0.009, baseAngle: -20, n: 12, out: 24, res: 256, rows: [[0, 0.021, 48], [0.4, 0.024, 34], [1, 0.012, 6]], color: ['#8c2a30', '#b8343a', '#c85a58'], alpha: [0.75, 1] },
  },
  build({ hi, bits, B, lin, lerp, smooth, curve, V3, WHITE, surf }) {
    const c0 = lin('#780a12'), c1 = lin('#b0141a'), c2 = lin('#ec6a5c');
    // a flat streamer: width w(q) in the plane (dir, D), thin across it
    const plume = (P, w0, th, D, wt, lop = 0, w = hi ? w0 : q => Math.max(0.0021, 1.35 * w0(q))) => bits.grid(P.length - 1, hi ? 14 : 4, (a, b, i) => { const c = P[i], n = P[Math.min(P.length - 1, i + 1)], m = P[Math.max(0, i - 1)], d = V3(n[0] - m[0], n[1] - m[1], n[2] - m[2]).normalize(), A = V3().crossVectors(D, d).normalize(), x = (Math.cos(b * 6.2832) + lop * smooth(0.0011, 0.003, w(a))) * w(a) * (1 + 0.16 * Math.sin(a * 90 + 3 * Math.sin(a * 23)) * smooth(0.6, 0.8, a)), z = Math.sin(b * 6.2832) * Math.min(hi ? th : Math.max(th, 0.0016), w(a)), k = smooth(0.55, 0.95, a); return [c[0] + A.x * x + D.x * z, c[1] + A.y * x + D.y * z, c[2] + A.z * x + D.z * z, ...WHITE, wt(a), c0.map((v, j) => lerp(lerp(v, c1[j], smooth(0, 0.35, a)), c2[j], k * 0.45 * Math.abs(Math.cos(b * 6.2832))))]; });
    // the crown: each ray ends in a feathered flap
    CREST.forEach((r, i) => {
      const P = [], N = hi ? 64 : 12, c = [0, B.top(r.t) - 0.004, r.t]; for (let k = 0; k <= N; k++) { P.push([...c]); const q = k / N, a = (r.a + r.curl * q) * RAD; c[1] += Math.sin(a) * r.len / N; c[2] += Math.cos(a) * r.len / N; c[0] += Math.sin(i * 2.4 + q * 5) * 0.012 * q / N * 1.8 * (i % 2 ? 1 : -1); }
      const wf = curve([[0, r.r * 1.5], [0.3, r.r], [0.56, r.r * 0.9], [0.68, 0.0013 * r.k], [0.8, 0.0024 * r.k], [0.89, 0.0044 * r.k], [0.94, 0.0042 * r.k], [0.98, 0.0019 * r.k], [1, 0.0002]]); plume(P, wf, r.r * 0.8, V3(1, 0, 0), q => [0, 0, r.len * q * q * 0.8, i * 0.22 + 0.1], 0.55);
    });
    // the oars: one long pelvic ray each side, a flap half way and a paddle at the end
    for (const s of [1, -1]) {
      const f = surf(0.0745, -0.029, s), N = hi ? 80 : 14, L = 0.29, P = [], c = [f.p.x * 0.8, f.p.y, f.p.z]; for (let k = 0; k <= N; k++) { P.push([...c]); const q = k / N, a = (-78 + 62 * q + 10 * Math.sin(q * 6)) * RAD, o = (26 - 22 * q) * RAD * s; c[0] += Math.sin(o) * L / N; c[1] += Math.cos(o) * Math.sin(a) * L / N; c[2] += Math.cos(o) * Math.cos(a) * L / N; }
      const wf = curve([[0, 0.0022], [0.1, 0.0012], [0.42, 0.001], [0.48, 0.003], [0.55, 0.001], [0.81, 0.001], [0.86, 0.0038], [0.91, 0.0072], [0.955, 0.0072], [0.985, 0.004], [1, 0.0004]]); plume(P, wf, 0.0009, V3(s, 0, 0), q => [0, 0, -L * q * q * 0.6, 3 + s]);
    }
  },
  paint(p) {
    p.shade([[0, [[0, '#23384a'], [0.18, '#4a6a80'], [0.38, '#a4b8c4'], [0.62, '#d4dee2'], [1, '#c4d0d6']]], [0.07, [[0, '#2c4658'], [0.16, '#6c8a9c'], [0.34, '#c4d4de'], [0.62, '#f0f4f8'], [1, '#d0dae2']]], [1, [[0, '#33505f'], [0.18, '#84a0ae'], [0.36, '#ccd8e0'], [0.62, '#f0f4f8'], [1, '#d0dae2']]]]);
    p.shade([[0, '#404040'], [0.1, '#686868'], [0.24, '#a0a0a0'], [0.4, '#d0d0d0'], [0.66, '#c0c0c0'], [0.86, '#8c8c8c'], [1, '#606060']], { on: 'silver' });
    p.mottle(60, 0.03, ['#9ab8e0', '#e8c8d8', '#b8e0e0'], { alpha: 0.2, t: [0.06, 1] });
    { const L = [[0.066, -0.002], [0.12, -0.013], [0.25, -0.0215], [0.6, -0.018], [0.9, -0.0085], [1, -0.002]]; p.ribbon(L, 0.0016, '#24405a', { alpha: 0.4, blur: 3 }); p.ribbon(L, 0.0028, '#fff', { on: 'relief', alpha: 0.55, blur: 4 }); }
    // four bony ridges the length of the ribbon, and rows of tubercles between them
    for (const v of [0.2, 0.33, 0.46, 0.60]) { const L = Array.from({ length: 24 }, (_, i) => { const t = 0.08 + i / 23 * 0.9; return [t, p.yAt(t, v)]; }); p.ribbon(L, 0.003, '#fff', { on: 'relief', alpha: 0.22, blur: 9 }); p.ribbon(L.map(([t, y]) => [t, y - 0.0025]), 0.002, '#000', { on: 'relief', alpha: 0.14, blur: 7 }); }
    { const g = p.relief; g.save(); for (let i = 0; i < 2600; i++) { const t = 0.075 + p.r() * 0.92, v = 0.08 + p.r() * 0.86, y = v * 1000, k = 0.8 + p.r() * 1.2; g.fillStyle = `rgba(255,255,255,${0.015 + p.r() * 0.03})`; g.beginPath(); g.ellipse(t * 2000, y, k * 1.6, k * 5, 0, 0, 7); g.fill(); } g.restore(); }
    // guanine: the mirror is brushed on in thousands of fine upright strokes, some worn thin
    for (let i = 0; i < 420; i++) { const t = 0.066 + p.r() * 0.92, y = p.yAt(t, 0.2 + p.r() * 0.6), h = (p.top(t) - p.bot(t)) * (0.05 + p.r() * 0.16), q = [[t, y + h], [t + 0.0015, y], [t + 0.0006, y - h]], a = 0.08 + p.r() * 0.14, d = p.r() < 0.5; p.ribbon(q, [0.0004, 0.0016 + p.r() * 0.0024, 0.0004], d ? '#6a8294' : '#ffffff', { alpha: a * 0.8, straight: true }); if (i % 2) p.ribbon(q, [0.0004, 0.003, 0.0004], d ? '#404040' : '#ffffff', { on: 'silver', alpha: a * 1.5, straight: true }); }
    // blue-black squiggles and dots, dense behind the head, breaking up toward the tail
    const ink = '#14283c';
    for (let i = 0, t = 0.088; t < 0.86; i++, t += 0.0125 + p.r() * 0.0085) {
      const T = p.top(t), D = p.bot(t), y0 = p.lerp(T, D, 0.08 + p.r() * 0.34), l = (T - D) * (0.2 + p.r() * 0.5) * (1 - 0.55 * p.smooth(0.3, 0.85, t)), a = 0.85 * (1 - 0.65 * p.smooth(0.35, 0.86, t)), sl = 0.006 + 0.008 * p.r(), w = 0.0026 + p.r() * 0.0026, m = (p.r() - 0.5) * 0.006;
      const q = [[t, y0], [t + sl * 0.4 + m, y0 - l * 0.35], [t + sl * 0.5 - m, y0 - l * 0.7], [t + sl, y0 - l]]; p.ribbon(q, [w * 0.4, w, w * 0.9, w * 0.3], ink, { alpha: a, blur: 2, rag: 0.35 }); p.ribbon(q, [w * 0.5, w, w, w * 0.4], '#404040', { on: 'silver', alpha: a, blur: 3 });
      if (p.r() < 0.6) p.spot(t + 0.008, p.lerp(T, D, 0.15 + p.r() * 0.75), 0.0011 + p.r() * 0.0016, ink, { alpha: a * 0.9, blur: 1.5, rag: 0.4 });
    }
    p.patch([[0.972, 0.012], [1, 0.012], [1, -0.012], [0.98, -0.012], [0.988, 0]], '#a01018', { alpha: 0.95, blur: 14 }); p.patch([[0.965, 0.014], [1, 0.012], [1, -0.012], [0.965, -0.014]], '#000', { on: 'silver', blur: 14 });
    // dark blue face, silver cheek, blush of red under the crown
    p.patch([[-0.005, 0.0], [0.005, 0.015], [0.02, 0.027], [0.045, 0.036], [0.056, 0.034], [0.04, 0.02], [0.024, 0.0175], [0.012, 0.006], [0.006, -0.004]], '#13293c', { alpha: 0.85, blur: 7 }); p.patch([[-0.005, 0.0], [0.005, 0.015], [0.02, 0.027], [0.045, 0.036], [0.054, 0.033], [0.03, 0.02], [0.012, 0.006]], '#2a2a2a', { on: 'silver', alpha: 0.8, blur: 7 });
    p.patch([[0.0, -0.004], [0.008, -0.006], [0.012, -0.014], [0.01, -0.02], [0.0, -0.014]], '#1c3448', { alpha: 0.8, blur: 5 });
    p.patch([[0.018, 0.027], [0.04, 0.037], [0.066, 0.038], [0.062, 0.031], [0.035, 0.026]], '#b8202a', { alpha: 0.5, blur: 6 });
    p.ribbon([[0.018, -0.004], [0.026, -0.009], [0.04, -0.008]], [0.001, 0.0025, 0.001], '#7a94a8', { alpha: 0.6, blur: 3 });
    // gill cover: a long smooth plate, a thin dark slit behind it
    const slit = o => Array.from({ length: 14 }, (_, i) => { const v = 0.24 + i / 13 * 0.65, t = 0.0625 - 0.011 * Math.pow((v - 0.56) / 0.34, 2) + o; return [t, p.yAt(t, v)]; });
    p.ribbon(slit(0.0012), [0.0004, 0.0018, 0.0022, 0.0018, 0.0004], '#2a1014', { alpha: 0.75, blur: 1.5 }); p.ribbon(slit(0.003), [0.001, 0.005, 0.005, 0.001], '#1c3040', { alpha: 0.3, blur: 5 }); p.ribbon(slit(0.0014), 0.002, '#000', { on: 'relief', alpha: 0.6, blur: 2 });
    p.crease([[0.0405, 0.012], [0.0425, 0.0], [0.040, -0.012], [0.033, -0.021], [0.024, -0.0225]], 0.0012, -0.45, 0.3, '#1c3040');
    p.crease([[0.0035, 0.004], [0.0085, -0.003], [0.0135, -0.0115], [0.0125, -0.0165], [0.0085, -0.0145]], 0.0009, -0.5, 0.45, '#14283a');
    p.scatter(16, { t: [0.035, 0.06], v: [0.35, 0.85] }, (t, y, r) => p.spot(t, y, 0.0007 + r() * 0.0009, ink, { alpha: 0.6, blur: 1.5 }));
  },
};

export default { mackerel, red_seabream, lionfish, moray_eel, amberjack, oarfish };
