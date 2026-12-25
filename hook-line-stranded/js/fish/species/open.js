// The Open Blue: seven pelagics and the deep-rig grouper. Schema: docs/FISH.md. Owner: fish:open.
// All lengths are in body lengths (snout tip to tail base = 1); y = 0 is the level of the snout.

// thick, rayless fins (sharks, mola) and the stiff blades of tunas and billfish
const SOLID = { alpha: [1, 1], thin: 0, notch: [0, 0], rayWidth: 0.03, rayTone: 1, relief: 0.06, segments: 0, fray: 0.004, rip: [0.5, 0.008] };
const BLADE = { alpha: [0.97, 1], thin: 0.05, notch: [0, 0], fray: 0.006, segments: 0.05, relief: 0.28, rayTone: 0.8, rayWidth: 0.2, rip: [0.6, 0.012] };
// the caudal keel: one big blade on the side of the wrist, plus two small ones running onto the tail
const keel = (t0, size) => (t, v, { gauss, smooth }) => size * gauss(v - 0.5, 0.075) * smooth(t0, t0 + 0.07, t) * (1 - smooth(0.925, 0.982, t));

// many small marks of one colour as a single path: blurring them one by one costs seconds
const rash = (p, marks, col, o) => {
  const P = new Path2D(); for (const [t, y, r, ry = r, rot = 0, rag = 0.2] of marks) { const n = 11, c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, k = 1 + rag * (p.r() - 0.5) * 2, x = Math.cos(a) * r * k, z = Math.sin(a) * ry * k, q = p.xy(t + x * c - z * s, y + x * s + z * c); i ? P.lineTo(q[0], q[1]) : P.moveTo(q[0], q[1]); } P.closePath(); }
  return p.put(P, col, o);
};
// n marks scattered over the body: size [a, b], flatness, colour, look
const strew = (p, n, area, size, flat, rag, layers) => { const m = []; p.scatter(n, area, (t, y, r) => { const s = size[0] + r() * (size[1] - size[0]); m.push([t, y, s, s * (flat + r() * (1 - flat)), r() * 3, rag]); }); for (const [col, o] of layers) rash(p, m, col, o); };
// a tuna's or billfish's nostril is a short dark slit
const slitNose = (p, t, y) => p.ribbon([[t, y + 0.0035], [t + 0.0015, y], [t + 0.001, y - 0.003]], [0.0004, 0.0016, 0.0004], '#05070b', { alpha: 0.85, blur: 1 });

const flying_fish = {
  seed: 41,
  profile: [[0, 0.001, -0.003, 0], [0.014, 0.021, -0.018, 0.019], [0.05, 0.043, -0.039, 0.041], [0.13, 0.056, -0.058, 0.053], [0.23, 0.07, -0.078, 0.067], [0.38, 0.076, -0.089, 0.073], [0.56, 0.072, -0.085, 0.068], [0.73, 0.056, -0.063, 0.048], [0.88, 0.033, -0.036, 0.022], [1, 0.037, -0.038, 0.011]],
  mid: [[0, -0.001], [0.3, 0.002], [1, 0]], roundTop: [[0, 1], [0.12, 0.72], [0.6, 0.78], [1, 1]], roundBot: [[0, 1], [0.2, 0.84], [0.7, 0.85], [1, 1]],
  gill: { t: 0.245, v: [0.24, 0.92], vc: 0.58, bulge: 0.04, lift: 0.004 },
  mouth: { line: [[0, -0.001], [0.015, -0.002], [0.034, -0.012]], open: 0.55, jut: 0.005, lip: { h: 0.0015, w: 0.004 }, inside: ['#d9b4a8', '#7a3a34', '#1a0808'] },
  eye: { t: 0.1, y: 0.01, r: 0.0385, iris: ['#f4f2e4', '#c9d2d0', '#6f7f88'], pupil: 0.47, metal: 0.8, shadeTop: 0.7, lid: '#28405a', white: '#23405c', bulge: 0.0, socket: 0.06, face: 0 },
  headLines: { pre: 0.5, maxilla: 0.4, cheek: 0.25, nostrilAt: [0.052, 0.026], nostril: 0.4, gillColor: '#33212a', pores: 0.05 },
  scale: { size: 0.0205, aspect: 1.2, relief: 0.55, glint: 0.9, edge: 0.2, rim: 0.05, pocket: 0.12, vary: 0.22, quant: 0.7, edgeColor: '#1c3a5c', nape: 0.17, striae: 0.4 },
  lateral: { path: [[0.25, -0.066], [0.5, -0.073], [0.75, -0.048], [1, -0.022]], dark: 0.12, relief: 0.6 },
  skin: { silverRough: 0.2, irid: 0.6, iridNm: 420, wet: 0.8, speckle: 0.04, noise: 0.1 },
  swim: { style: 'carangiform', fin: 0.07, finRate: 0.9 },
  fins: {
    dorsal: { base: [0.735, 0.875], n: 14, rows: [[0, 0.055, 60], [0.12, 0.075, 54], [0.5, 0.05, 46], [1, 0.032, 14]], color: ['#7d92a4', '#a9b8c2'], alpha: [0.3, 0.85], notch: [0, 0.08] },
    anal: { base: [0.725, 0.87], n: 14, rows: [[0, 0.04, -60], [0.12, 0.06, -54], [0.5, 0.042, -44], [1, 0.03, -14]], color: ['#c5ced2', '#dfe4e4'], alpha: [0.22, 0.75], notch: [0, 0.08] },
    caudal: { n: 18, rows: [[0, 0.255, 40], [0.05, 0.23, 37], [0.12, 0.2, 33], [0.3, 0.13, 20], [0.48, 0.075, 2], [0.68, 0.17, -20], [0.88, 0.285, -34], [0.96, 0.34, -38], [1, 0.375, -40]], color: ['#5d7488', '#7f93a2', '#6d8090'], alpha: [0.55, 0.95], thin: 0.15, fray: 0.004, notch: [0, 0.008] },
    pectoral: { at: [0.252, 0.043], span: 0.05, baseAngle: -22, n: 15, out: [60, 26], cup: -4, tuck: 0.95, res: 1024, cols: 90, steps: 18, flex: 0.8, rows: [[0, 0.44, 30, -12], [0.07, 0.66, 28, -12], [0.16, 0.74, 24, -12], [0.32, 0.66, 17, -10], [0.6, 0.48, 7, -8], [0.82, 0.36, -4, -4], [1, 0.17, -14, 0]], color: ['#3a5f82', '#547691', '#7291a6', '#b4c5cf'], alpha: [0.6, 0.97], thin: 0.2, fray: 0.004, notch: [0, 0.004], rayWidth: 0.13, rayTone: 0.5, rayColor: '#1d3347', branch: 0.45, rip: [1.1, 0.02],
      paint(g, a) { a.across(s => 0.985, 90, '#dbe6ea', 0.75, 30); const q = g.createLinearGradient(620, 0, 1000, 0); q.addColorStop(0, 'rgba(205,220,226,0)'); q.addColorStop(1, 'rgba(205,220,226,.75)'); g.fillStyle = q; g.fillRect(600, 0, 400, 1000); } },
    pelvic: { at: [0.37, -0.082], span: 0.02, baseAngle: 0, n: 6, out: 12, rows: [[0, 0.10, -26], [0.4, 0.09, -20], [1, 0.035, -8]], color: ['#d5dcdd', '#e6eae8'], alpha: [0.28, 0.8] },
  },
  paint(p) {
    p.shade([[0, '#07152e'], [0.14, '#0b2348'], [0.27, '#14406f'], [0.36, '#3a78a0'], [0.43, '#a3c0cc'], [0.52, '#dde5e6'], [0.8, '#eef0ee'], [1, '#f1efea']]);
    p.shade([[0, '#1a1a1a'], [0.2, '#3a3a3a'], [0.33, '#7a7a7a'], [0.44, '#e0e0e0'], [0.8, '#ebebeb'], [1, '#a8a8a8']], { on: 'silver' });
    p.mottle(40, 0.05, ['#2b6ea8', '#0a1c3c'], { alpha: 0.2, v: [0, 0.35] });
    p.ribbon([[0.23, 0.02], [0.5, 0.021], [0.8, 0.011], [1, 0.008]], [0.012, 0.018, 0.012, 0.006], '#3f93bd', { alpha: 0.55, blur: 12 });
    p.patch([[-0.01, 0.0], [0.03, 0.012], [0.08, 0.02], [0.08, 0.05], [0.03, 0.03]], '#0f2a4c', { alpha: 0.7, blur: 12 });
    p.patch([[0.14, 0.0], [0.21, 0.01], [0.235, -0.03], [0.2, -0.066], [0.14, -0.05]], '#f2f4f2', { alpha: 0.5, blur: 16 });
  },
};

const skipjack = {
  seed: 43, tailBase: 0.016,
  profile: [[0, 0, -0.003, 0], [0.025, 0.018, -0.022, 0.018], [0.08, 0.048, -0.052, 0.043], [0.18, 0.088, -0.09, 0.072], [0.3, 0.115, -0.121, 0.088], [0.43, 0.121, -0.132, 0.092], [0.58, 0.103, -0.112, 0.078], [0.74, 0.061, -0.066, 0.05], [0.87, 0.027, -0.029, 0.025], [0.95, 0.0145, -0.0155, 0.014], [1, 0.0185, -0.0185, 0.01]],
  mid: [[0, -0.001], [0.3, 0.0], [1, 0]], displace: keel(0.86, 0.012),
  gill: { t: 0.285, v: [0.2, 0.93], vc: 0.55, bulge: 0.05, lift: 0.005 },
  mouth: { line: [[0, -0.001], [0.04, -0.011], [0.088, -0.032]], open: 0.5, jut: 0.004, lip: { h: 0.0022, w: 0.005 }, inside: ['#c9a49c', '#5a2a30', '#140608'], teeth: { n: 16, size: 0.002, inset: 0.86, color: '#c8c2b0' } },
  eye: { t: 0.108, y: 0.012, r: 0.0215, iris: ['#eceada', '#c8ccc4', '#5f6a78'], pupil: 0.5, metal: 0.85, lid: '#1c2638', white: '#36424f', bulge: 0.0, socket: 0.05, face: 0.03 },
  headLines: { pre: 0.28, maxilla: 0.9, cheek: 0.15, nostril: 0, pores: 0 },
  scale: { size: 0.0085, iridVary: 0.2, aspect: 1.1, relief: 0.35, glint: 0.45, edge: 0.3, rim: 0.03, pocket: 0.15, vary: 0.25, quant: 0.5, edgeColor: '#1b2433', nape: 0.26, striae: 0.2 },
  lateral: { path: [[0.3, 0.052], [0.5, 0.05], [0.58, 0.036], [0.65, 0.01], [0.72, 0.001], [1, 0]], dark: 0.32, relief: 0.35 },
  skin: { rough: 0.3, silverRough: 0.17, irid: 0.5, iridNm: 300, wet: 1, wetRough: 0.07, speckle: 0.05, noise: 0.14, hue: 0.12, bump: 0.5 },
  swim: { style: 'thunniform' },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.335, 0.575], n: 15, spines: 15, spineR: 0.0017, spineColor: '#8d939c', rows: [[0, 0.125, 60], [0.1, 0.108, 58], [0.25, 0.07, 54], [0.45, 0.042, 46], [0.75, 0.024, 34], [1, 0.012, 16]], color: ['#323d4c', '#4b5765', '#333e4c'], alpha: [0.6, 1], notch: [0.28, 0] },
    dorsal2: { ...BLADE, kind: 'dorsal', base: [0.605, 0.685], n: 14, rows: [[0, 0.072, 50, -14], [0.1, 0.062, 47], [0.35, 0.034, 42], [0.7, 0.02, 32], [1, 0.03, 6]], color: ['#2f3a4c', '#5c6876', '#8c96a0'] },
    anal: { ...BLADE, base: [0.65, 0.72], n: 14, rows: [[0, 0.07, -50, 14], [0.1, 0.06, -47], [0.35, 0.033, -42], [0.7, 0.02, -32], [1, 0.03, -6]], color: ['#aab2b8', '#c5ccd0'] },
    finlet: { ...BLADE, kind: 'dorsal', base: [0.705, 0.925], count: 8, each: 0.012, shrink: 0.7, n: 4, res: 256, rows: [[0, 0.026, 42], [0.5, 0.022, 24], [1, 0.026, 4]], color: ['#2c3646', '#6d7884'] },
    finlet2: { ...BLADE, kind: 'anal', share: 'finlet', base: [0.735, 0.93], count: 7, each: 0.012, shrink: 0.7, n: 4, rows: [[0, 0.025, -42], [0.5, 0.021, -24], [1, 0.026, -4]] },
    caudal: { ...BLADE, n: 22, root: 0.9, bulge: 0.012, cols: 64, rows: [[0, 0.27, 63, -20], [0.08, 0.235, 59, -18], [0.22, 0.12, 48, -8], [0.38, 0.062, 26], [0.5, 0.045, 0], [0.62, 0.062, -26], [0.78, 0.12, -48, 8], [0.92, 0.235, -59, 18], [1, 0.27, -63, 20]], color: ['#26303e', '#333e4c', '#465260'] },
    pectoral: { ...BLADE, at: [0.297, -0.012], span: 0.034, baseAngle: -58, n: 26, out: 14, rows: [[0, 0.15, -4, -12], [0.1, 0.122, -7, -10], [0.3, 0.082, -12, -6], [0.6, 0.05, -20], [1, 0.03, -36]], color: ['#39465a', '#6f7b88', '#8f9aa4'] },
    pelvic: { ...BLADE, at: [0.325, -0.115], span: 0.02, baseAngle: -6, n: 6, out: 9, rows: [[0, 0.1, -24], [0.4, 0.08, -18], [1, 0.03, -6]], color: ['#b4bcc0', '#cdd3d5'] },
  },
  paint(p) {
    p.shade([[0, [[0, '#0b1220'], [0.2, '#16243a'], [0.36, '#53677c'], [0.52, '#c2ccd0'], [1, '#e9ebe8']]], [0.3, [[0, '#0a1226'], [0.2, '#122446'], [0.36, '#2c4a74'], [0.5, '#b2c0c8'], [1, '#eceeeb']]], [0.62, [[0, '#0b1428'], [0.24, '#14284c'], [0.4, '#4a6888'], [0.54, '#c0cbd0'], [1, '#eaecea']]], [1, [[0, '#101a2c'], [0.3, '#1c2c46'], [0.45, '#3f536c'], [0.6, '#8a99a6'], [1, '#c8cfd2']]]]);
    p.shade([[0, '#1c1c1c'], [0.22, '#484848'], [0.38, '#8c8c8c'], [0.52, '#e4e4e4'], [0.85, '#ededed'], [1, '#a4a4a4']], { on: 'silver' });
    p.mottle(36, 0.06, ['#3a4f9a', '#5a3f86', '#0a1022'], { alpha: 0.2, v: [0, 0.36] });
    // naked skin except the corselet behind the head and a strip along the lateral line
    p.shade([[0, '#000'], [1, '#000']], { on: 'scale' });
    p.patch([[0.27, 0.12], [0.36, 0.13], [0.44, 0.095], [0.52, 0.058], [0.46, 0.032], [0.42, -0.005], [0.38, -0.05], [0.33, -0.1], [0.27, -0.12]], '#fff', { on: 'scale', blur: 14 });
    // the belly stripes that name it: four to six, running back from the corselet, bending up behind
    const S = [[[0.36, 0.0], [0.5, 0.004], [0.64, -0.006], [0.78, -0.004], [0.9, -0.002]], [[0.355, -0.028], [0.5, -0.03], [0.65, -0.032], [0.79, -0.019], [0.9, -0.009]], [[0.34, -0.054], [0.48, -0.061], [0.63, -0.056], [0.77, -0.034], [0.87, -0.018]], [[0.33, -0.077], [0.47, -0.088], [0.61, -0.078], [0.74, -0.05], [0.82, -0.032]], [[0.345, -0.099], [0.47, -0.111], [0.59, -0.098], [0.69, -0.07]]];
    S.forEach((s, i) => { const w = [0.004, 0.0135, 0.0145, 0.011, 0.003].map(x => x * (1 - i * 0.07)); p.ribbon(s, w.map(x => x * 1.5), '#5a6a84', { alpha: 0.3, blur: 9 }); p.ribbon(s, w, '#1c2740', { alpha: 0.9, blur: 3.5, rag: 0.1 }); p.ribbon(s, w, '#4a4a4a', { on: 'silver', alpha: 0.85, blur: 4 }); });
    p.patch([[0.0, 0.004], [0.06, 0.03], [0.14, 0.066], [0.26, 0.1], [0.27, 0.05], [0.15, 0.035], [0.06, 0.014]], '#101a2c', { alpha: 0.6, blur: 16 });
    p.ribbon([[0.0, -0.006], [0.05, -0.02], [0.09, -0.038]], 0.012, '#4c5764', { alpha: 0.5, blur: 8 });
    slitNose(p, 0.069, 0.024);
  },
};

// fin skin is never one flat red: darker toward the edge, streaked and clouded
const stain = (g, a) => { for (let i = 0; i < 70; i++) { g.fillStyle = a.rgba(['#5c0c0c', '#d86048', '#74141a', '#c8503c'][i % 4], 0.13); g.beginPath(); g.ellipse(a.r() * 1000, a.r() * 1000, 10 + a.r() * 40, 80 + a.r() * 260, 0, 0, 7); g.fill(); } a.across(0.99, 70, '#4a0a0c', 0.5, 40); };
const opah = {
  seed: 47,
  profile: [[0, -0.02, -0.026, 0], [0.012, 0.018, -0.056, 0.016], [0.05, 0.092, -0.115, 0.038], [0.12, 0.192, -0.196, 0.066], [0.22, 0.286, -0.283, 0.094], [0.34, 0.345, -0.345, 0.114], [0.47, 0.358, -0.362, 0.12], [0.62, 0.31, -0.32, 0.104], [0.77, 0.198, -0.21, 0.068], [0.89, 0.08, -0.086, 0.032], [0.955, 0.047, -0.05, 0.019], [1, 0.053, -0.055, 0.011]],
  mid: [[0, -0.022], [0.3, 0.0], [1, 0]], roundTop: [[0, 1], [0.3, 1.12], [1, 1]], roundBot: [[0, 1], [0.35, 1.15], [1, 1]],
  // the engine sinks the skin under the eye; on so deep a head its mesh is too coarse for that, so fill the pit again
  displace: (t, v, { y, smooth }) => { const d = Math.hypot(t - 0.165, y - 0.038) / 0.046; return d > 1.05 ? 0 : 0.046 * 0.31 * (1 - smooth(0.72, 1, d)); },
  gill: { t: 0.325, v: [0.27, 0.86], vc: 0.53, bulge: 0.075, lift: 0.006 },
  mouth: { line: [[0, -0.023], [0.026, -0.03], [0.052, -0.047]], open: 0.5, lip: { h: 0.0032, w: 0.0075 }, inside: ['#e89a88', '#8a2a24', '#1c0606'] },
  eye: { t: 0.165, y: 0.038, r: 0.046, iris: ['#f7dc8a', '#e0a93a', '#8a4a1a'], pupil: 0.44, metal: 0.7, shadeTop: 0.45, lid: '#6a2a20', white: '#74342a', bulge: 0.03, socket: 0.0, face: 0 },
  headLines: { opercle: 0.8, pre: 0.14, maxilla: 0.5, cheek: 0.2, nostrilAt: [0.085, 0.06], nostril: 0.3, pores: 0 },
  scale: { size: 0.0085, iridVary: 0.2, aspect: 1.1, relief: 0.35, glint: 0.45, edge: 0.16, rim: 0.02, pocket: 0.1, vary: 0.2, quant: 0.15, edgeColor: '#6a2a28', nape: 0.24, cheek: 0.2, striae: 0.1 },
  lateral: { path: [[0.31, 0.085], [0.4, 0.165], [0.5, 0.16], [0.6, 0.09], [0.7, 0.03], [0.82, 0.006], [1, 0]], dark: 0.2, relief: 0.3 },
  skin: { rough: 0.34, silverRough: 0.22, irid: 0.65, iridNm: 420, wet: 0.85, wetRough: 0.13, wetNormal: 0.4, speckle: 0.12, noise: 0.28, hue: 0.16, bump: 0.8 },
  swim: { style: 'labriform', fin: 0.12, finRate: 1.0 },
  fins: {
    dorsal: { ...BLADE, base: [0.37, 0.945], n: 48, cols: 130, res: 768, rows: [[0, 0.30, 64, -30], [0.04, 0.245, 62, -26], [0.1, 0.15, 60, -14], [0.18, 0.08, 56], [0.35, 0.05, 50], [0.6, 0.05, 44], [0.82, 0.075, 38], [0.94, 0.066, 24], [1, 0.03, 6]], color: ['#8c1c16', '#a8241a', '#7e120e'], paint: stain, rayColor: '#560a08', alpha: [0.92, 1] },
    anal: { ...BLADE, base: [0.6, 0.945], n: 36, cols: 90, rows: [[0, 0.012, -30], [0.06, 0.034, -40], [0.25, 0.055, -46], [0.7, 0.075, -38], [0.9, 0.066, -26], [1, 0.03, -6]], color: ['#8c1c16', '#a8241a', '#7e120e'], paint: stain, rayColor: '#560a08', alpha: [0.92, 1] },
    caudal: { ...BLADE, n: 24, root: 0.92, rows: [[0, 0.265, 47, -12], [0.1, 0.235, 41, -8], [0.28, 0.165, 25], [0.5, 0.125, 0], [0.72, 0.165, -25], [0.9, 0.235, -41, 8], [1, 0.265, -47, 12]], color: ['#8c1c16', '#a8241a', '#7e120e'], paint: stain, rayColor: '#560a08', alpha: [0.95, 1] },
    pectoral: { ...BLADE, at: [0.345, -0.05], span: 0.07, baseAngle: -14, n: 24, out: [24, 16], rows: [[0, 0.42, 27, -36], [0.05, 0.345, 23, -33], [0.14, 0.255, 17, -29], [0.32, 0.165, 7, -20], [0.6, 0.095, -6, -10], [1, 0.045, -24]], color: ['#8c1e18', '#ae2a1e', '#861610'], paint: stain, rayColor: '#560a08' },
    pelvic: { ...BLADE, at: [0.5, -0.345], span: 0.045, baseAngle: 3, n: 15, out: 9, rows: [[0, 0.36, -60, 40], [0.05, 0.29, -56, 36], [0.14, 0.205, -51, 30], [0.32, 0.135, -44, 20], [0.6, 0.085, -36, 10], [1, 0.04, -16]], color: ['#8c1e18', '#ae2a1e', '#861610'], paint: stain, rayColor: '#560a08' },
  },
  paint(p) {
    p.shade([[0, [[0, '#6e2424'], [0.25, '#a8443a'], [0.5, '#d86a4c'], [0.75, '#dc5a40'], [1, '#cc4430']]], [0.3, [[0, '#23284a'], [0.2, '#565072'], [0.42, '#b87c80'], [0.7, '#e07a5c'], [1, '#d04a30']]], [0.6, [[0, '#1e2a50'], [0.2, '#4a5078'], [0.42, '#ac7680'], [0.7, '#dc7256'], [1, '#cc452c']]], [1, [[0, '#5a2432'], [0.25, '#98363a'], [0.5, '#c44a3a'], [0.75, '#cc4430'], [1, '#bc3420']]]]);
    p.shade([[0, '#303030'], [0.18, '#747474'], [0.42, '#cccccc'], [0.7, '#b4b4b4'], [1, '#5c5c5c']], { on: 'silver' });
    p.mottle(60, 0.07, ['#8a7ab8', '#f0a070', '#c8342a', '#e8b0a0'], { alpha: 0.16 });
    p.mottle(26, 0.06, ['#4a5a98'], { alpha: 0.24, v: [0, 0.3], t: [0.2, 0.85] });
    // scarlet jaws, gilt cheeks
    p.patch([[-0.01, 0.01], [0.03, 0.02], [0.07, -0.03], [0.1, -0.09], [0.06, -0.13], [-0.01, -0.09]], '#b8261a', { alpha: 0.75, blur: 20 });
    p.patch([[0.21, 0.06], [0.28, 0.1], [0.31, 0.0], [0.28, -0.12], [0.2, -0.13], [0.2, -0.03]], '#eec0a4', { alpha: 0.4, blur: 30 }); p.patch([[0.21, 0.06], [0.28, 0.1], [0.31, 0.0], [0.28, -0.12], [0.2, -0.13], [0.2, -0.03]], '#c8c8c8', { on: 'silver', alpha: 0.6, blur: 30 });
    // the moon's craters: milk-white spots in loose rows, everywhere
    const put = []; let k = 0; for (let j = -10; j <= 10; j++) for (let i = 0; i < 26; i++) { const t = 0.09 + i * 0.036 + (j & 1) * 0.018 + (p.r() - 0.5) * 0.018, y = j * 0.031 + (p.r() - 0.5) * 0.016; if (t > 0.965 || y > p.top(t) - 0.012 || y < p.bot(t) + 0.01 || Math.hypot(t - 0.165, y - 0.038) < 0.066 || (t < 0.12 && y < 0.06) || p.r() < 0.1) continue; put.push([t, y]); k++; }
    const M = put.map(([t, y]) => { const r = (0.0048 + Math.pow(p.r(), 1.6) * 0.0078) * (t < 0.3 ? 0.72 : 1) * (t > 0.85 ? 0.7 : 1); return [t, y, r, r * (0.7 + p.r() * 0.45), p.r() * 3, 0.16]; });
    rash(p, M.map(m => [m[0], m[1], m[2] * 1.5, m[3] * 1.45, m[4], 0.2]), '#f0c0b0', { alpha: 0.32, blur: 8 }); rash(p, M, '#fbf5ee', { alpha: 0.92, blur: 3 }); rash(p, M, '#f0f0f0', { on: 'silver', alpha: 0.7, blur: 4 });
  },
};

const giant_grouper = {
  seed: 53,
  profile: [[0, -0.012, -0.018, 0], [0.015, 0.028, -0.054, 0.036], [0.055, 0.068, -0.091, 0.068], [0.14, 0.116, -0.131, 0.096], [0.25, 0.16, -0.165, 0.115], [0.38, 0.186, -0.182, 0.122], [0.5, 0.188, -0.184, 0.116], [0.64, 0.163, -0.16, 0.094], [0.79, 0.114, -0.112, 0.06], [0.91, 0.08, -0.079, 0.034], [1, 0.084, -0.083, 0.018]],
  mid: [[0, -0.015], [0.25, -0.012], [1, 0]], roundTop: [[0, 1], [0.15, 0.9], [0.5, 1.02], [1, 1]], roundBot: [[0, 1], [0.15, 0.84], [0.5, 0.9], [1, 1]],
  displace: (t, v, { gauss, y }) => 0.007 * gauss(t - 0.235, 0.035) * gauss(v - 0.18, 0.07) - 0.004 * gauss(t - 0.19, 0.02) * gauss(v - 0.22, 0.08) + 0.006 * gauss(t - 0.15, 0.03) * gauss(y + 0.02, 0.02),
  gill: { t: 0.395, v: [0.24, 0.9], vc: 0.45, bulge: 0.075, lift: 0.009 },
  mouth: { line: [[0, -0.015], [0.05, -0.027], [0.12, -0.058], [0.17, -0.085]], open: 0.62, rest: 0, jut: 0.011, lip: { h: 0.0075, w: 0.013 }, throat: 0.11, dome: 0.03, inside: ['#8e6a5e', '#7a443e', '#1c0a0a'], teeth: [{ n: 22, size: 0.0036, inset: 0.82, range: [0.05, 0.8], vary: 0.9, color: '#cfc6ae' }, { n: 18, size: 0.003, inset: 0.76, row: 0.004, range: [0.06, 0.7], vary: 0.9, color: '#cfc6ae', seed: 4 }] },
  eye: { t: 0.132, y: 0.066, r: 0.0165, iris: ['#d8b060', '#8a6a34', '#3a2c1a'], pupil: 0.46, metal: 0.25, socket: 0.22, bulge: 0.12, face: 0.2, white: '#2c2a1e' },
  headLines: { opercle: 1, pre: 0.8, sub: 0.3, maxilla: 1.4, cheek: 0.8, nostrilAt: [0.092, 0.064], nostril: 0.9, pores: 0 },
  scale: { size: 0.0105, kind: 'ctenoid', aspect: 1.1, relief: 0.65, glint: 0.35, edge: 0.32, rim: 0.04, pocket: 0.2, vary: 0.3, quant: 0.6, edgeColor: '#1c1a14', nape: 0.24, cheek: 0.45, striae: 0.2 },
  lateral: { path: [[0.2, 0.0], [0.3, 0.05], [0.39, 0.105], [0.55, 0.108], [0.75, 0.055], [0.86, 0.014], [1, 0.002]], dark: 0.24, relief: 0.4 },
  skin: { rough: 0.56, irid: 0.06, wet: 0.55, wetRough: 0.27, speckle: 0.4, noise: 0.5, hue: 0.14, bump: 1.5 },
  swim: { style: 'subcarangiform', amp: 0.045, rate: 1.7, fin: 0.18 },
  fins: (() => {
    const dots = (n, r, k) => (g, a) => { // r: spot radius in thousandths of the fin's height, k: how much wider than high the fin is
      const put = (m, z, c, al) => { for (let i = 0; i < m; i++) { const f = z * (0.45 + a.r() * 0.9); g.fillStyle = a.rgba(c, al * (0.55 + a.r() * 0.45)); const x = a.r() * 1000, y = 30 + a.r() * 940; g.beginPath(); for (let j = 0; j < 3; j++) { const u = f * (0.5 + a.r() * 0.5), px = x + (a.r() - 0.5) * f * 0.9 / k, py = y + (a.r() - 0.5) * f * 0.9; g.moveTo(px + u / k, py); g.ellipse(px, py, u / k, u * (0.75 + a.r() * 0.5), 0, 0, 7); } g.fill(); } };
      put(n * 0.35, r * 2.6, '#8a8058', 0.2); put(n * 0.35, r * 2.4, '#26241a', 0.24); put(n * 1.3, r * 0.68, '#14120c', 0.85); put(n * 1.6, r * 0.3, '#14120c', 0.7); };
    return {
      dorsal: { base: [0.355, 0.875], n: 26, spines: 11, spineR: 0.004, spineColor: '#6a6246', rows: [[0, 0.03, 66], [0.08, 0.062, 64], [0.2, 0.076, 60], [0.38, 0.068, 56], [0.46, 0.085, 58], [0.62, 0.128, 54], [0.8, 0.14, 44], [0.93, 0.115, 26], [1, 0.05, 4]], color: ['#45412f', '#5c5638', '#655d36', '#403a22'], alpha: [0.93, 1], thin: 0.1, notch: [0.32, 0.03], paint: dots(230, 42, 4) },
      anal: { base: [0.665, 0.86], n: 11, spines: 3, spineR: 0.004, spineColor: '#6a6246', rows: [[0, 0.035, -68], [0.25, 0.1, -62], [0.5, 0.145, -54], [0.8, 0.13, -34], [1, 0.055, -6]], color: ['#45412f', '#625b38', '#6a6032', '#403a22'], alpha: [0.93, 1], thin: 0.1, notch: [0.2, 0.03], paint: dots(90, 42, 1.6) },
      caudal: { n: 17, bulge: 0.04, rows: [[0, 0.135, 28], [0.15, 0.185, 23], [0.5, 0.215, 0], [0.85, 0.185, -23], [1, 0.135, -28]], color: ['#585238', '#5f593a', '#6e6434', '#463f22'], alpha: [0.98, 1], thin: 0.05, notch: [0, 0.025], paint: dots(150, 30, 1.2) },
      pectoral: { at: [0.405, -0.055], span: 0.075, baseAngle: -72, n: 18, out: 34, rows: [[0, 0.13, 22], [0.25, 0.19, 8], [0.55, 0.19, -12], [0.85, 0.14, -34], [1, 0.08, -48]], color: ['#45412f', '#625b3a', '#746a36', '#4a4325'], alpha: [0.98, 1], thin: 0.03, notch: [0, 0.03], paint: dots(100, 32, 1) },
      pelvic: { at: [0.42, -0.168], span: 0.035, baseAngle: -4, n: 6, spines: 1, out: 18, rows: [[0, 0.09, -40], [0.35, 0.125, -34], [1, 0.05, -12]], color: ['#45412f', '#5c5638', '#403a22'], alpha: [0.98, 1], thin: 0.03, paint: dots(40, 45, 0.7) },
    };
  })(),
  paint(p) {
    p.shade([[0, [[0, '#2e2c20'], [0.35, '#4c4834'], [0.65, '#6e684e'], [1, '#97907a']]], [0.5, [[0, '#26251c'], [0.35, '#454231'], [0.65, '#6a644b'], [1, '#a09984']]], [1, [[0, '#2c2a1e'], [0.35, '#464230'], [0.65, '#5e593f'], [1, '#7d7756']]]]);
    p.shade([[0, '#080808'], [1, '#161616']], { on: 'silver' }); p.shade([[0, '#101010'], [1, '#181818']], { on: 'gloss' });
    // sea-floor camouflage: pale and dark clouds over each other, breaking into blotches
    p.mottle(70, 0.045, ['#8e8866', '#1c1b14', '#a39b78', '#2a281c'], { alpha: 0.42 });
    strew(p, 46, { t: [0.05, 0.97], v: [0.1, 0.85], min: 0.05 }, [0.012, 0.034], 0.55, 0.45, [['#a49c78', { alpha: 0.40, blur: 9 }]]);
    strew(p, 50, { t: [0.05, 0.97], v: [0.08, 0.8], min: 0.04 }, [0.010, 0.030], 0.55, 0.45, [['#17160f', { alpha: 0.5, blur: 8 }]]);
    strew(p, 300, { t: [0.02, 0.98], v: [0.05, 0.85] }, [0.0014, 0.0040], 0.6, 0.35, [['#12110b', { alpha: 0.55, blur: 1.5 }]]); strew(p, 110, { t: [0.02, 0.98], v: [0.05, 0.85] }, [0.0014, 0.0042], 0.6, 0.35, [['#c2b98e', { alpha: 0.5, blur: 1.5 }]]);
    strew(p, 120, { t: [0.03, 0.3], v: [0.15, 0.9] }, [0.0008, 0.0014], 0.8, 0.1, [['#0c0b07', { alpha: 0.5 }], ['#000', { on: 'relief', alpha: 0.2, blur: 1.5 }]]);
    // three dusky rays from the eye
    for (const l of [[[0.155, 0.05], [0.22, 0.02], [0.29, -0.02]], [[0.15, 0.062], [0.22, 0.07], [0.3, 0.05]], [[0.145, 0.04], [0.19, -0.02], [0.24, -0.07]]]) p.ribbon(l, [0.004, 0.012, 0.004], '#15140d', { alpha: 0.5, blur: 7, rag: 0.4 });
    p.ribbon([[0.0, -0.022], [0.05, -0.036], [0.12, -0.066], [0.17, -0.092]], 0.016, '#8f8060', { alpha: 0.4, blur: 8 });
  },
};

const swordfish = {
  seed: 59, tailBase: 0.016,
  profile: [[0, -0.008, -0.012, 0], [0.02, 0.008, -0.021, 0.012], [0.07, 0.028, -0.037, 0.03], [0.14, 0.057, -0.06, 0.05], [0.22, 0.086, -0.086, 0.066], [0.31, 0.101, -0.104, 0.074], [0.43, 0.097, -0.106, 0.073], [0.6, 0.075, -0.084, 0.058], [0.76, 0.049, -0.054, 0.041], [0.88, 0.028, -0.031, 0.026], [0.955, 0.0185, -0.02, 0.016], [1, 0.022, -0.023, 0.011]],
  mid: [[0, -0.01], [0.15, 0.0], [1, 0]], roundTop: [[0, 1], [0.12, 0.86], [0.3, 1.0], [1, 1]], displace: keel(0.84, 0.021),
  gill: { t: 0.265, v: [0.24, 0.93], vc: 0.6, bulge: 0.045, lift: 0.005 },
  mouth: { line: [[0, -0.0105], [0.06, -0.014], [0.125, -0.026], [0.152, -0.034]], open: 0.42, lip: { h: 0.0016, w: 0.005 }, inside: ['#b88a84', '#4a2224', '#120506'] },
  eye: { t: 0.128, y: 0.012, r: 0.0275, iris: ['#1a2c3c', '#22405a', '#0e1a28'], pupil: 0.62, metal: 0.45, shadeTop: 0.6, lid: '#171210', white: '#352b27', bulge: 0.04, socket: 0.07, face: 0 },
  headLines: { opercle: 0.9, pre: 0.35, maxilla: 0.5, cheek: 0.35, nostril: 0, pores: 0 },
  scale: { kind: 'none' }, lateral: false,
  skin: { rough: 0.34, silverRough: 0.26, irid: 0.18, iridNm: 330, wet: 1, wetRough: 0.09, speckle: 0.12, noise: 0.2, hue: 0.1, bump: 0.7 },
  swim: { style: 'thunniform' },
  extras: [{ type: 'bill', len: 0.47, root: 0.075, y: 0.005, w: 0.031, h: 0.0195, droop: -0.004, taper: [[0, 1], [0.08, 0.8], [0.2, 0.62], [0.5, 0.5], [0.8, 0.34], [0.95, 0.17], [1, 0.03]], taperH: [[0, 1], [0.08, 0.68], [0.2, 0.38], [0.5, 0.26], [0.85, 0.17], [1, 0.05]] }],
  fins: {
    dorsal: { ...BLADE, base: [0.275, 0.385], n: 34, cols: 70, rows: [[0, 0.255, 72, -30], [0.06, 0.225, 69, -28], [0.18, 0.15, 63, -22], [0.38, 0.082, 54, -8], [0.7, 0.04, 40], [1, 0.03, 12]], color: ['#2a211d', '#1f1a1a', '#171416'] },
    dorsal2: { ...BLADE, kind: 'dorsal', base: [0.865, 0.89], n: 5, res: 256, rows: [[0, 0.036, 50], [0.5, 0.026, 32], [1, 0.03, 8]], color: ['#2a211d', '#1b1718'] },
    anal: { ...BLADE, base: [0.67, 0.765], n: 14, rows: [[0, 0.125, -58, 20], [0.1, 0.1, -55, 16], [0.3, 0.055, -48], [0.65, 0.028, -36], [1, 0.03, -8]], color: ['#4a3f3a', '#2a2424', '#1d191a'] },
    anal2: { ...BLADE, kind: 'anal', share: 'dorsal2', base: [0.86, 0.885], n: 5, rows: [[0, 0.032, -50], [0.5, 0.024, -32], [1, 0.028, -8]] },
    caudal: { ...BLADE, n: 24, root: 0.9, bulge: 0.012, cols: 64, rows: [[0, 0.335, 57, -16], [0.08, 0.30, 53, -14], [0.22, 0.165, 42, -8], [0.38, 0.098, 22], [0.5, 0.08, 0], [0.62, 0.098, -22], [0.78, 0.165, -42, 8], [0.92, 0.30, -53, 14], [1, 0.335, -57, 16]], color: ['#2c2320', '#221c1c', '#181517'] },
    pectoral: { ...BLADE, at: [0.262, -0.066], span: 0.045, baseAngle: 8, n: 17, out: [17, 12], rows: [[0, 0.25, -46, 20], [0.1, 0.205, -44, 18], [0.35, 0.115, -40, 10], [0.7, 0.055, -34], [1, 0.03, -20]], color: ['#3a302c', '#2a2322', '#1c1819'] },
  },
  paint(p) {
    p.shade([[0, [[0, '#17110f'], [0.25, '#2e211a'], [0.42, '#56443a'], [0.6, '#988a80'], [0.8, '#c6beb4'], [1, '#d4ccc2']]], [0.35, [[0, '#130f12'], [0.24, '#261e20'], [0.42, '#4e4244'], [0.56, '#948884'], [0.74, '#cbc4be'], [1, '#e2dcd4']]], [1, [[0, '#141012'], [0.28, '#261f20'], [0.46, '#463c3e'], [0.62, '#7a7070'], [0.8, '#a39b96'], [1, '#bab2aa']]]]);
    p.shade([[0, '#161616'], [0.22, '#3a3a3a'], [0.42, '#7a7a7a'], [0.6, '#bcbcbc'], [0.85, '#b8b8b8'], [1, '#747474']], { on: 'silver' });
    p.mottle(40, 0.07, ['#5a4a70', '#6a4a34', '#0e0b10'], { alpha: 0.22, v: [0, 0.5] });
    p.mottle(24, 0.05, ['#e8e2da'], { alpha: 0.16, v: [0.55, 1] });
    p.ribbon([[0.27, 0.028], [0.5, 0.024], [0.75, 0.012], [0.9, 0.004]], [0.01, 0.022, 0.016, 0.008], '#6a6488', { alpha: 0.35, blur: 20 });
    // the dark mask runs from sword to gill cover
    p.patch([[-0.01, 0.0], [0.04, 0.02], [0.12, 0.05], [0.24, 0.09], [0.25, 0.03], [0.16, 0.012], [0.07, -0.002], [0.0, -0.008]], '#17110f', { alpha: 0.55, blur: 18 });
    p.ribbon([[0.89, 0.0], [0.95, 0.0], [1, 0.0]], [0.006, 0.014, 0.014], '#171315', { alpha: 0.7, blur: 8 });
    slitNose(p, 0.086, 0.021); slitNose(p, 0.092, 0.022);
  },
};

const mako_shark = (() => {
  // no two alike: length, lean and bow all wander, the last one short and close to the fin
  const SL = [[0.244, 0.046, -0.074, 0.0045], [0.2635, 0.050, -0.0785, 0.0055], [0.2815, 0.0475, -0.076, 0.004], [0.2985, 0.041, -0.070, 0.005], [0.3135, 0.031, -0.058, 0.0035]];
  const slit = i => { const [t, a, b, w] = SL[i]; return Array.from({ length: 8 }, (_, k) => { const q = k / 7; return [t + 0.0035 * Math.sin(i * 2.3 + q * 5) * 0.35 - w * Math.sin(q * 3.1416) + 0.010 * Math.pow(q, 3) + 0.005 * Math.pow(1 - q, 3), a + (b - a) * q]; }); };
  const lineT = (i, y) => { const p = slit(i); for (let k = 0; k < p.length - 1; k++) if (y <= p[k][1] && y >= p[k + 1][1]) return p[k][0] + (p[k + 1][0] - p[k][0]) * (p[k][1] - y) / (p[k][1] - p[k + 1][1]); return y > p[0][1] ? p[0][0] : p[p.length - 1][0]; };
  return {
    seed: 61, rings: 340, tailBase: 0.022,
    profile: [[0, 0, -0.004, 0], [0.012, 0.0095, -0.0125, 0.010], [0.04, 0.0235, -0.027, 0.0245], [0.09, 0.043, -0.049, 0.043], [0.17, 0.068, -0.071, 0.062], [0.28, 0.090, -0.093, 0.079], [0.4, 0.101, -0.106, 0.087], [0.52, 0.098, -0.101, 0.082], [0.67, 0.073, -0.074, 0.060], [0.81, 0.042, -0.043, 0.037], [0.91, 0.0235, -0.0245, 0.023], [0.965, 0.0205, -0.0205, 0.015], [1, 0.0265, -0.0245, 0.011]],
    mid: [[0, -0.002], [0.3, -0.004], [1, 0]], roundBot: [[0, 1], [0.12, 0.88], [0.4, 0.95], [1, 1]],
    displace(t, v, { gauss, smooth, y }) {
      let h = 0.020 * gauss(v - 0.5, 0.07) * smooth(0.80, 0.90, t) * (1 - smooth(0.92, 0.98, t));
      if (t > 0.21 && t < 0.37) { for (let i = 0; i < 5; i++) { const x = t - lineT(i, y), [, a, b] = SL[i], e = smooth(b, b + 0.03, y) * (1 - smooth(a - 0.03, a, y)); h += e * (0.0015 * gauss(x + 0.0075, 0.0048) - 0.0013 * gauss(x - 0.001, 0.0042)); } }
      return h;
    },
    gill: false,
    mouth: { line: [[0.052, -0.040], [0.057, -0.0305], [0.07, -0.0268], [0.095, -0.0292], [0.13, -0.0425]], open: 0.55, rest: 0.03, gap: 0.0035, deep: 0.06, throat: 0.075, dome: 0.012, tongue: 0.6, lip: { h: 0.0022, w: 0.006 }, inside: ['#d8a8a0', '#8a3c3a', '#1a0708'],
      teeth: [{ jaw: 'upper', n: 7, sizes: [[0, 0.006], [0.15, 0.0085], [0.32, 0.005], [0.5, 0.007], [1, 0.003]], width: 0.27, inset: 0.93, range: [0.44, 0.93], flat: 0.5, lean: 0.35, vary: 0.2, color: '#efeadb' }, { jaw: 'lower', n: 6, sizes: [[0, 0.011], [0.2, 0.0115], [0.5, 0.007], [1, 0.003]], width: 0.25, inset: 0.9, range: [0.49, 0.92], flat: 0.5, lean: 0.4, vary: 0.3, color: '#efeadb', seed: 3 }, { jaw: 'lower', n: 5, size: 0.006, width: 0.2, inset: 0.78, row: 0.002, range: [0.54, 0.84], flat: 0.5, lean: 0.95, color: '#ded7c5', seed: 8 }] },
    eye: { t: 0.086, y: 0.008, r: 0.0135, iris: ['#1a2028', '#0d1014', '#050507'], pupil: 0.78, metal: 0.05, shadeTop: 0.4, lid: '#0f1c2c', white: '#1b3450', bulge: 0.02, socket: 0.08, notch: 0, face: 0.1 },
    headLines: { maxilla: 0.15, cheek: 0, nostrilAt: [0.043, -0.013], nostril: 1.0, pores: 0 },
    scale: { kind: 'none' }, lateral: false,
    skin: { rough: 0.5, silverRough: 0.4, irid: 0.22, iridNm: 330, wet: 0.6, wetRough: 0.24, wetNormal: 0.4, speckle: 0.12, noise: 0.2, hue: 0.05, bump: 1.3, wobble: 0.3 },
    swim: { style: 'thunniform', amp: 0.045, k: 5 },
    fins: {
      dorsal: { ...SOLID, base: [0.45, 0.562], n: 20, rows: [[0, 0.148, 55, 8], [0.04, 0.151, 56, 8], [0.1, 0.146, 57, 8], [0.17, 0.132, 58, 9], [0.28, 0.108, 59, 10], [0.48, 0.074, 57, 14], [0.78, 0.036, 34], [0.94, 0.036, 8], [1, 0.046, -2]], color: ['#1c3350', '#1d3553', '#16283f'] },
      dorsal2: { ...SOLID, kind: 'dorsal', base: [0.888, 0.908], n: 6, res: 256, rows: [[0, 0.030, 46], [0.5, 0.018, 26], [1, 0.026, 2]], color: ['#1c3350', '#16283f'] },
      anal: { ...SOLID, base: [0.9, 0.92], n: 6, res: 256, rows: [[0, 0.028, -46], [0.5, 0.017, -26], [1, 0.026, -2]], color: ['#7f92a6', '#aab6c0'] },
      caudal: { ...SOLID, n: 24, root: 0.94, inset: 0.03, bulge: 0.008, cols: 72, rows: [[0, 0.272, 56, 0], [0.03, 0.262, 55, 0], [0.08, 0.225, 52, 0], [0.18, 0.155, 46, 0], [0.32, 0.098, 32], [0.5, 0.066, 0], [0.68, 0.09, -30], [0.82, 0.145, -46], [0.92, 0.19, -53, 6], [0.97, 0.215, -56, 7], [1, 0.226, -58, 8]], color: ['#1d3553', '#1b314c', '#14253a'] },
      pectoral: { ...SOLID, at: [0.318, -0.062], span: 0.082, baseAngle: -7, n: 22, out: [48, 34], tuck: 0.92, rows: [[0, 0.255, -32, 18], [0.03, 0.253, -31.5, 18], [0.08, 0.232, -30, 18], [0.16, 0.195, -28, 16], [0.3, 0.145, -24, 14], [0.6, 0.082, -20], [0.88, 0.05, -14], [1, 0.05, -8]], color: ['#24466c', '#20406a', '#16283f'], blend: 0.06 },
      pelvic: { ...SOLID, at: [0.69, -0.064], span: 0.045, baseAngle: 10, n: 12, out: 26, rows: [[0, 0.06, -38], [0.3, 0.048, -30], [0.75, 0.034, -16], [1, 0.045, -4]], color: ['#6f879c', '#a7b4be', '#7d92a4'] },
    },
    paint(p) {
      // indigo above, white below, and the line between them is nearly ruled
      p.shade([[0, [[0, '#0e1b2e'], [0.25, '#142740'], [0.42, '#254767'], [0.52, '#5f7f98'], [0.56, '#e4e8e8'], [1, '#f1f1ed']]], [0.1, [[0, '#0b1a30'], [0.25, '#122a48'], [0.44, '#22496f'], [0.54, '#5a7f9c'], [0.6, '#e2e7e8'], [1, '#f2f2ee']]], [0.45, [[0, '#091a34'], [0.25, '#10305a'], [0.42, '#1f5080'], [0.53, '#6f97b2'], [0.6, '#dfe6e8'], [1, '#f3f3ef']]], [0.85, [[0, '#0b1c34'], [0.28, '#133258'], [0.48, '#23507c'], [0.58, '#7b9cb2'], [0.66, '#dde4e6'], [1, '#f0f0ec']]], [1, [[0, '#0d1d33'], [0.3, '#15304f'], [0.55, '#1f4162'], [0.7, '#45647e'], [0.85, '#8a9eae'], [1, '#a4b2bc']]]]);
      p.shade([[0, '#101010'], [0.25, '#242424'], [0.44, '#565656'], [0.55, '#8c8c8c'], [0.64, '#4c4c4c'], [1, '#202020']], { on: 'silver' });
      p.mottle(26, 0.05, ['#2a62a0', '#0a1830'], { alpha: 0.09, v: [0, 0.4] });
      strew(p, 90, { t: [0.1, 0.95], v: [0.5, 0.6] }, [0.003, 0.010], 0.3, 0.4, [['#2a5478', { alpha: 0.13, blur: 6 }]]);
      // each slit is the free edge of a soft flap: a wide shade in the pocket behind it, a dark cut that thins to nothing at both ends, a lit edge in front
      for (let i = 0; i < 5; i++) {
        const s = slit(i), T = w => [0, w * 0.35, w * 0.8, w, w, w * 0.85, w * 0.4, 0], off = d => s.map(([t, y]) => [t + d, y]);
        p.ribbon(off(0.0055), T(0.013), '#0a1a2c', { alpha: 0.42, blur: 9 }); p.ribbon(off(-0.0065), T(0.007), '#ffffff', { alpha: 0.10, blur: 7 });
        p.ribbon(off(0.0012), T(0.0075), '#000', { on: 'relief', alpha: 0.4, blur: 7 }); p.ribbon(off(-0.005), T(0.008), '#fff', { on: 'relief', alpha: 0.22, blur: 8 }); p.ribbon(s, T(0.003), '#000', { on: 'relief', alpha: 0.55, blur: 2.5 });
        p.ribbon(off(0.0008), T(0.0042), '#2a1a22', { alpha: 0.7, blur: 3 }); p.ribbon(s, T(0.0024), '#0c080b', { alpha: 0.95, blur: 1.2, rag: 0.25 }); p.ribbon(off(0.003), T(0.006), '#000', { on: 'silver', alpha: 0.8, blur: 5 });
      }
    },
    paintOver(p) { // ampullae of Lorenzini over the snout
      const m = []; for (let i = 0; i < 70; i++) { const t = 0.012 + p.r() * 0.07, y = p.yAt(t, 0.14 + p.r() * 0.7); if (Math.hypot(t - 0.086, y - 0.008) > 0.018) m.push([t, y, 0.0006 + p.r() * 0.0004]); } rash(p, m, '#0a1018', { alpha: 0.4 });
      p.ribbon([[0.105, -0.031], [0.126, -0.0405], [0.137, -0.046]], [0.001, 0.0022, 0.0005], '#3a4650', { alpha: 0.5, blur: 2 });
    },
  };
})();

const ocean_sunfish = {
  seed: 67,
  profile: [[0, 0.0, -0.014, 0], [0.012, 0.044, -0.055, 0.03], [0.036, 0.122, -0.118, 0.056], [0.09, 0.222, -0.205, 0.085], [0.19, 0.318, -0.306, 0.112], [0.35, 0.392, -0.39, 0.13], [0.54, 0.41, -0.416, 0.12], [0.74, 0.374, -0.384, 0.088], [0.89, 0.304, -0.314, 0.062], [1, 0.255, -0.262, 0.042]],
  mid: [[0, -0.007], [0.3, 0.0], [1, -0.003]], roundTop: [[0, 1], [0.2, 1.22], [0.7, 1.3], [1, 1.1]], roundBot: [[0, 1], [0.2, 1.22], [0.7, 1.3], [1, 1.1]],
  tailBase: 0.035, tailBlend: 0.45,
  displace: (t, v, { gauss, smooth, y }) => 0.010 * gauss(y - 0.075, 0.028) * gauss(t - 0.13, 0.08) + 0.006 * gauss(y + 0.075, 0.03) * gauss(t - 0.14, 0.08) - 0.006 * gauss(t - 0.30, 0.02) * gauss(y + 0.005, 0.05) ,
  gill: { t: 0.292, v: [0.475, 0.55], vc: 0.51, bulge: 0.008, lift: 0.002 },
  mouth: { line: [[0, -0.007], [0.014, -0.0095], [0.032, -0.014]], gap: 0.013, open: 0.28, rest: 0.55, lip: { h: 0.0045, w: 0.008 }, deep: 0.03, dome: 0.006, beak: { color: '#ece8d8', root: '#b9b29c', serrate: 0.0002, reach: 0.8 }, inside: ['#c8a8a0', '#5a3432', '#140a0a'] },
  eye: { t: 0.145, y: 0.032, r: 0.0205, iris: ['#cfd2cc', '#6c6f70', '#26282c'], pupil: 0.6, metal: 0.3, socket: 0.26, bulge: 0.05, face: 0.2, lid: '#22262a', white: '#5c656c' },
  headLines: { opercle: 0, pre: 0, maxilla: 0.2, cheek: 0.9, nostrilAt: [0.098, 0.036], nostril: 0.35, pores: 0.4 },
  scale: { kind: 'none' }, lateral: false, reliefDepth: 0.02,
  skin: { rough: 0.55, silverRough: 0.42, irid: 0.22, iridNm: 320, wet: 0.8, wetRough: 0.2, wetNormal: 0.5, normal: 1.2, speckle: 0.3, noise: 0.42, hue: 0.08, bump: 3 },
  swim: { style: 'ostraciiform', amp: 0.012, fin: 0.30, finRate: 0.7 },
  fins: (() => {
    const skin = (g, a) => { for (let i = 0; i < 60; i++) { g.fillStyle = a.rgba(['#8f979c', '#3a4148', '#a8aeb0', '#59626a'][i % 4], 0.11); g.beginPath(); g.ellipse(a.r() * 1000, a.r() * 1000, 30 + a.r() * 90, 60 + a.r() * 160, 0, 0, 7); g.fill(); } a.spots(260, 7, '#c4c9c8', 0.35); a.spots(260, 6, '#22282e', 0.35); };
    const K = { ...SOLID, rayWidth: 0.16, rayTone: 0.8, relief: 0.35, fray: 0.012 };
    return {
      dorsal: { ...K, base: [0.735, 0.972], sink: 0.025, n: 17, steps: 18, res: 512, flex: 0.7, phase: 0.6, rows: [[0, 0.40, 74, 4], [0.12, 0.50, 75, 5], [0.35, 0.575, 77, 6], [0.62, 0.575, 80, 6], [0.84, 0.49, 83, 6], [1, 0.27, 86, 4]], color: ['#5a636b', '#4c555e', '#424a53', '#3a4149'], blend: 0.25, paint: skin },
      anal: { ...K, base: [0.74, 0.972], sink: 0.025, n: 16, steps: 18, flex: 0.7, phase: 0.6, rows: [[0, 0.38, -74, -4], [0.12, 0.475, -75, -5], [0.35, 0.54, -77, -6], [0.62, 0.54, -80, -6], [0.84, 0.46, -83, -6], [1, 0.25, -86, -4]], color: ['#7d868c', '#5c656d', '#484f58', '#3c434b'], blend: 0.25, paint: skin },
      caudal: { ...K, n: 12, root: 0.985, bulge: 0.045, inset: 0.03, cols: 96, flex: 0.35, notch: [0, 0.10], rows: [[0, 0.055, 24], [0.12, 0.115, 20], [0.3, 0.15, 11], [0.5, 0.16, 0], [0.7, 0.15, -11], [0.88, 0.115, -20], [1, 0.055, -24]], color: ['#697279', '#5d666d', '#50595f', '#3f474e'], blend: 0.4, paint: skin },
      pectoral: { ...K, at: [0.322, 0.036], span: 0.075, baseAngle: -86, n: 12, out: 24, tuck: 0.97, rows: [[0, 0.095, 48], [0.3, 0.125, 28], [0.6, 0.125, 8], [0.85, 0.1, -12], [1, 0.07, -26]], color: ['#6c757b', '#515a62', '#363d44'], blend: 0.12, notch: [0, 0.03], paint: skin },
    };
  })(),
  paint(p) {
    p.shade([[0, [[0, '#3a424a'], [0.3, '#59626a'], [0.55, '#8d9599'], [0.8, '#b6babb'], [1, '#c6c8c6']]], [0.5, [[0, '#30383f'], [0.3, '#525c65'], [0.55, '#89929a'], [0.8, '#b4babc'], [1, '#c2c6c6']]], [1, [[0, '#363e45'], [0.3, '#4f5860'], [0.55, '#6e777e'], [0.8, '#858d92'], [1, '#939a9d']]]]);
    p.shade([[0, '#101010'], [0.3, '#3a3a3a'], [0.55, '#7c7c7c'], [0.8, '#868686'], [1, '#484848']], { on: 'silver' });
    // clouded hide: pale rafts over grey, broken into a net
    p.mottle(90, 0.045, ['#c4cac9', '#2c333a', '#9aa3a8', '#454e56'], { alpha: 0.26 });
    strew(p, 170, { t: [0.12, 0.99], v: [0.06, 0.96], min: 0.026 }, [0.006, 0.021], 0.5, 0.5, [['#d2d6d3', { alpha: 0.3, blur: 9 }]]);
    strew(p, 90, { t: [0.1, 0.99], v: [0.04, 0.7], min: 0.03 }, [0.006, 0.018], 0.4, 0.5, [['#262c33', { alpha: 0.27, blur: 6 }]]);
    strew(p, 520, { t: [0.05, 0.99], v: [0.03, 0.97] }, [0.0009, 0.0024], 0.7, 0.2, [['#fff', { on: 'relief', alpha: 0.26, blur: 2 }], ['#e0e3e0', { alpha: 0.18 }]]); strew(p, 260, { t: [0.05, 0.99], v: [0.03, 0.97] }, [0.0009, 0.0024], 0.7, 0.2, [['#000', { on: 'relief', alpha: 0.24, blur: 2 }]]);
    // folds where the hide bends: round the face, behind the pectoral, along the clavus hinge
    for (const [q, w, d] of [[[[0.055, 0.075], [0.075, 0.03], [0.07, -0.03], [0.05, -0.075]], 0.006, -0.25], [[[0.2, 0.17], [0.215, 0.08], [0.21, 0.0], [0.205, -0.1], [0.19, -0.18]], 0.007, -0.16], [[[0.255, 0.14], [0.27, 0.05], [0.268, -0.05], [0.25, -0.14]], 0.006, -0.12], [[[0.915, 0.26], [0.935, 0.12], [0.94, 0.0], [0.935, -0.12], [0.915, -0.27]], 0.014, -0.07]]) p.crease(q, w, d, 0.16, '#20262c');
    for (let i = 0; i < 13; i++) { const y = -0.215 + i * 0.036 + (p.r() - 0.5) * 0.014, a = 0.935 + p.r() * 0.02; p.crease([[a, y * 1.02], [0.97, y], [0.998, y * 0.98]], 0.003 + p.r() * 0.004, -0.02 - p.r() * 0.05, 0.03, '#20262c'); }
    // the gill opening is only a hole in front of the fin
    p.spot(0.298, -0.006, 0.0125, '#12090a', { ry: 0.021, alpha: 0.92, blur: 3, rag: 0.05 }); p.spot(0.298, -0.006, 0.014, '#000', { on: 'relief', ry: 0.023, alpha: 0.9, blur: 5 }); p.spot(0.298, -0.006, 0.014, '#000', { on: 'silver', ry: 0.023, blur: 3 });
    p.patch([[-0.01, 0.03], [0.03, 0.045], [0.055, 0.0], [0.04, -0.06], [-0.01, -0.05]], '#aeb2b0', { alpha: 0.45, blur: 16 });
  },
};

const bluefin_tuna = {
  seed: 71, tailBase: 0.016,
  profile: [[0, 0, -0.003, 0], [0.02, 0.018, -0.022, 0.02], [0.07, 0.052, -0.054, 0.05], [0.15, 0.094, -0.093, 0.08], [0.26, 0.133, -0.134, 0.106], [0.38, 0.15, -0.155, 0.117], [0.5, 0.144, -0.15, 0.111], [0.63, 0.114, -0.119, 0.089], [0.76, 0.07, -0.073, 0.057], [0.875, 0.031, -0.033, 0.029], [0.95, 0.0165, -0.0175, 0.016], [1, 0.0205, -0.0205, 0.011]],
  mid: [[0, -0.001], [0.3, 0.004], [1, 0]], roundTop: [[0, 1], [0.35, 0.94], [1, 1]], roundBot: [[0, 1], [0.35, 0.95], [1, 1]], displace: keel(0.86, 0.017),
  gill: { t: 0.275, v: [0.2, 0.93], vc: 0.55, bulge: 0.05, lift: 0.006 },
  mouth: { line: [[0, -0.001], [0.04, -0.013], [0.092, -0.036]], open: 0.5, jut: 0.005, lip: { h: 0.0026, w: 0.006 }, inside: ['#b8948c', '#5a2c30', '#140607'], teeth: { n: 20, size: 0.0019, inset: 0.86, color: '#c8c2b0' } },
  eye: { t: 0.112, y: 0.017, r: 0.0178, iris: ['#e6e6da', '#b2bcbc', '#4a5866'], pupil: 0.52, metal: 0.85, lid: '#101a28', white: '#222e3c', bulge: 0.0, socket: 0.05, face: 0.03 },
  headLines: { opercle: 1, pre: 0.3, maxilla: 1, cheek: 0.12, nostril: 0, pores: 0 },
  scale: { size: 0.0062, aspect: 1.1, relief: 0.32, glint: 0.25, edge: 0.07, rim: 0.01, pocket: 0.04, vary: 0.05, quant: 0.2, iridVary: 0.1, edgeColor: '#141f30', nape: 0.24, striae: 0 },
  lateral: { path: [[0.29, 0.074], [0.36, 0.062], [0.44, 0.06], [0.55, 0.046], [0.7, 0.017], [0.85, 0.002], [1, 0]], dark: 0.28, relief: 0.3 },
  skin: { rough: 0.28, silverRough: 0.17, irid: 0.5, iridNm: 300, wet: 1, wetRough: 0.06, speckle: 0.04, noise: 0.14, hue: 0.12, bump: 0.5 },
  swim: { style: 'thunniform' },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.315, 0.525], n: 14, spines: 14, spineR: 0.0022, spineColor: '#8a8a78', rows: [[0, 0.092, 60], [0.12, 0.098, 56], [0.35, 0.072, 50], [0.65, 0.043, 40], [1, 0.016, 18]], color: ['#4a5664', '#7a7f78', '#8a8660'], alpha: [0.72, 1], notch: [0.22, 0] },
    dorsal2: { ...BLADE, kind: 'dorsal', base: [0.55, 0.632], n: 14, rows: [[0, 0.158, 58, -30], [0.07, 0.135, 56, -26], [0.22, 0.078, 50, -12], [0.45, 0.038, 42], [0.75, 0.022, 32], [1, 0.032, 6]], color: ['#28303c', '#5a3f38', '#7a4a34'] },
    anal: { ...BLADE, base: [0.6, 0.675], n: 14, rows: [[0, 0.152, -58, 30], [0.07, 0.13, -56, 26], [0.22, 0.075, -50, 12], [0.45, 0.036, -42], [0.75, 0.022, -32], [1, 0.032, -6]], color: ['#8e979c', '#8a7a62', '#9a7a3c'] },
    finlet: { ...BLADE, kind: 'dorsal', base: [0.65, 0.925], count: 9, each: 0.0135, shrink: 0.62, n: 4, res: 256, rows: [[0, 0.03, 38], [0.5, 0.021, 20], [1, 0.026, 3]], color: ['#8f7420', '#c49a22', '#a87f16'], blend: 0.16, paint(g) { for (const [x1, y1] of [[190, 0], [0, 170]]) { const q = g.createLinearGradient(0, 0, x1, y1); q.addColorStop(0, 'rgba(24,22,20,.9)'); q.addColorStop(0.45, 'rgba(24,22,20,.7)'); q.addColorStop(1, 'rgba(24,22,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 1000, 1000); } } },
    finlet2: { ...BLADE, kind: 'anal', share: 'finlet', base: [0.695, 0.93], count: 8, each: 0.0135, shrink: 0.62, n: 4, rows: [[0, 0.029, -38], [0.5, 0.02, -20], [1, 0.026, -3]] },
    caudal: { ...BLADE, n: 24, root: 0.9, bulge: 0.012, cols: 72, rows: [[0, 0.305, 65, -20], [0.07, 0.272, 61, -18], [0.2, 0.138, 50, -8], [0.38, 0.064, 27], [0.5, 0.046, 0], [0.62, 0.064, -27], [0.8, 0.138, -50, 8], [0.93, 0.272, -61, 18], [1, 0.305, -65, 20]], color: ['#1a2230', '#232c39', '#2f3844'] },
    pectoral: { ...BLADE, at: [0.288, -0.004], span: 0.04, baseAngle: -55, n: 32, out: 13, rows: [[0, 0.205, -6, -14], [0.06, 0.178, -7.5, -12], [0.18, 0.13, -10, -9], [0.4, 0.082, -16, -4], [1, 0.032, -36]], color: ['#1e2a3c', '#3a4654', '#5a6670'] },
    pelvic: { ...BLADE, at: [0.315, -0.136], span: 0.024, baseAngle: -4, n: 6, out: 9, rows: [[0, 0.11, -24], [0.4, 0.085, -18], [1, 0.03, -6]], color: ['#a4acb0', '#7c868e'] },
  },
  paint(p) {
    p.shade([[0, [[0, '#070d18'], [0.22, '#0e1a2c'], [0.36, '#33485e'], [0.5, '#b0bcc4'], [0.68, '#dbe0e1'], [1, '#ebecea']]], [0.3, [[0, '#050b18'], [0.2, '#0a1a36'], [0.34, '#173a62'], [0.46, '#8ba2b4'], [0.58, '#d2dadd'], [1, '#f0f1ee']]], [0.65, [[0, '#060c1a'], [0.24, '#0c1e3c'], [0.38, '#1c4066'], [0.5, '#869cac'], [0.64, '#c4ced2'], [1, '#e4e7e5']]], [1, [[0, '#080e1a'], [0.26, '#0e1a2c'], [0.42, '#1a2a3e'], [0.54, '#34465a'], [0.7, '#6a7a88'], [1, '#98a4ac']]]]);
    p.shade([[0, '#1a1a1a'], [0.2, '#404040'], [0.34, '#7c7c7c'], [0.48, '#dadada'], [0.85, '#eaeaea'], [1, '#a0a0a0']], { on: 'silver' });
    p.shade([[0, '#4a4a4a'], [1, '#4a4a4a']], { on: 'scale', comp: 'multiply' });
    p.mottle(40, 0.06, ['#1f5c9a', '#3a3f86', '#03060e'], { alpha: 0.24, v: [0, 0.36] });
    p.mottle(40, 0.05, ['#e8b8c8', '#a8c8d8', '#ffffff'], { alpha: 0.14, v: [0.5, 0.95] });
    // thin gilt line of a live fish between the blue and the silver
    p.ribbon([[0.27, 0.034], [0.45, 0.044], [0.65, 0.03], [0.85, 0.008]], [0.004, 0.009, 0.008, 0.003], '#c8b46a', { alpha: 0.4, blur: 9 });
    // young-fish pattern that stays on the belly: pale bars alternating with rows of pale dots
    { const dots = []; for (let i = 0, t = 0.33; t < 0.88; i++) { t += 0.022 + 0.018 * p.r(); const y0 = -0.035 - 0.022 * p.r(), y1 = p.bot(t) + 0.014 + 0.02 * p.r(), sl = 0.10 + 0.12 * p.r(), at = y => t + (y0 - y) * sl; if (y1 > y0 - 0.012) continue; if (i % 2) p.ribbon([[t, y0], [at((y0 + y1) / 2) + 0.003, (y0 + y1) / 2], [at(y1), y1]], [0.001, 0.0055, 0.0045, 0.001], '#ffffff', { alpha: 0.26 + 0.2 * p.r(), blur: 6, rag: 0.6 }); else for (let y = y0; y > y1; y -= 0.010 + 0.009 * p.r()) dots.push([at(y) + (p.r() - 0.5) * 0.005, y, 0.0024 + 0.002 * p.r(), 0.0022 + 0.0014 * p.r(), 0, 0.3]); } rash(p, dots, '#ffffff', { alpha: 0.5, blur: 4 }); }
    p.patch([[0.0, 0.004], [0.06, 0.034], [0.14, 0.074], [0.25, 0.115], [0.26, 0.06], [0.15, 0.04], [0.06, 0.016]], '#070d18', { alpha: 0.6, blur: 18 });
    p.ribbon([[0.0, -0.007], [0.05, -0.024], [0.095, -0.044]], 0.014, '#3a4654', { alpha: 0.5, blur: 9 });
    p.ribbon([[0.88, 0], [0.94, 0], [1, 0]], [0.004, 0.014, 0.014], '#0c1018', { alpha: 0.85, blur: 6 });
    slitNose(p, 0.072, 0.029);
  },
};

const all = { flying_fish, skipjack, opah, giant_grouper, swordfish, mako_shark, ocean_sunfish, bluefin_tuna };
// white undersides: a second skin a hair below the paired fins, painted from the belly
const pale = ({ hi, fins, skin }) => {
  if (!hi) return; const map = new Map(), at = k => [fins.p[k * 3], fins.p[k * 3 + 1], fins.p[k * 3 + 2]], ok = k => fins.w[k * 4 + 2] < 0 && fins.p[k * 3 + 2] < 0.66;
  const put = k => { if (!map.has(k)) { const [x, y, z] = at(k); map.set(k, skin.v(x, y - 0.0013, z, 0.36 + z * 0.2, 0.93, [0, 0, fins.w[k * 4 + 2], fins.w[k * 4 + 3]])); } return map.get(k); };
  for (let i = 0; i < fins.i.length; i += 3) { const T = [fins.i[i], fins.i[i + 1], fins.i[i + 2]]; if (!T.every(ok)) continue; const [a, b, c] = T.map(at), up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); const q = T.map(put); up > 0 ? skin.tri(q[0], q[1], q[2]) : skin.tri(q[0], q[2], q[1]); }
};
mako_shark.build = pale;
export default all;
