// Frostfang Fjord: seven cold-water fish. Schema: docs/FISH.md. Owner: fish:frostfang.
// All lengths are in body lengths (snout tip to tail base = 1); y = 0 is the level of the snout.

// Hundreds of marks in one path and one blur: painting them singly costs 2 ms each and would hitch the catch.
// Each mark is [t, y, r, ry, rot, rag].
function dots(p, list, col, o = {}) {
  const P = new Path2D(), n = o.n || 11;
  for (const [t, y, rad, ry = rad, rot = 0, rag = 0.3] of list) { const q = [], v = p.V(t, y), g = 2 * Math.max(p.B.girth(t)[v < 0.5 ? 0 : 1], 0.01);  /* laid out along the skin, so marks on the crown do not smear */ for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = 1 + rag * (p.r() - 0.5) * 2, x = Math.cos(a) * rad * k, z = Math.sin(a) * ry * k; q.push([t + x * Math.cos(rot) - z * Math.sin(rot), v - (x * Math.sin(rot) + z * Math.cos(rot)) / g]); } P.addPath(p.path(q, { sub: 2, tv: true })); }
  return p.put(P, col, o);
}
const gather = (p, n, where, fn, groups = 1) => { const out = Array.from({ length: groups }, () => []); p.scatter(n, where, (t, y, r, i, v) => { const m = fn(t, y, r, v); if (m) out[m.g || 0].push(m); }); return out; };

// Fin pigment running up between the ray bases onto the scales, so the tail grows out of the body instead of being capped by it.
const tailRays = (p, col, alpha = 0.7, n = 22) => { const L = p.top(1) - p.bot(1); for (const [k, a, bl] of [[1, 0.45, 9], [0.6, 1, 4]]) { const X = new Path2D(); for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, y = p.bot(1) + L * q, w = L / n * 0.75, d = k * (0.030 + p.r() * 0.022 + 0.018 * Math.abs(2 * q - 1)); X.addPath(p.path([[1.004, y + w], [1 - d * 0.5, y + w * 0.5], [1 - d, y], [1 - d * 0.5, y - w * 0.5], [1.004, y - w]], { sub: 2 })); } p.put(X, col, { alpha: alpha * a, blur: bl }); p.put(X, '#202020', { on: 'silver', alpha: alpha * a, blur: bl }); } };

// NB membranes: the game blends in linear HDR, so 5 % of bright snow outshines a shaded fin. A fin that is solid in life needs alpha 1, not 0.95.
// Told by: plain blue back with no spots, jutting lower jaw, one soft dorsal at mid-body with the pelvics right under it.
const herring = {
  seed: 4,
  profile: [[0, 0.005, 0.0, 0], [0.018, 0.021, -0.020, 0.013], [0.1, 0.05, -0.058, 0.030], [0.2, 0.076, -0.092, 0.043], [0.36, 0.092, -0.120, 0.050], [0.52, 0.089, -0.119, 0.048], [0.7, 0.064, -0.086, 0.036], [0.86, 0.037, -0.046, 0.021], [0.94, 0.032, -0.036, 0.014], [1, 0.037, -0.040, 0.009]],
  mid: [[0, 0.003], [0.3, 0.0], [1, 0]], roundTop: 0.95, roundBot: [[0, 1], [0.3, 1.25], [0.85, 1.2], [1, 1]],
  gill: { t: 0.212, v: [0.2, 0.93], vc: 0.58, bulge: 0.045, lift: 0.004 },
  mouth: { line: [[0, 0.003], [0.025, -0.004], [0.058, -0.026]], open: 0.6, rest: 0, jut: 0.008, gap: -0.0024, lip: { h: 0.0012, w: 0.004 }, inside: ['#dcb8ac', '#7a3a34', '#1a0808'] },
  eye: { t: 0.088, y: 0.014, r: 0.0245, iris: ['#f4f0dc', '#dcd8bc', '#8f938a'], pupil: 0.46, metal: 0.8, shadeTop: 0.7, lid: '#39474c', bulge: 0.02 },
  headLines: { pre: 0.55, maxilla: 0.9, cheek: 0.3, nostril: 0.6, pores: 0.1 },
  scale: { size: 0.0182, aspect: 1.15, relief: 0.6, glint: 1.2, edge: 0.2, rim: 0.05, pocket: 0.18, vary: 0.4, quant: 0.7, edgeColor: '#47565e', nape: 0.17, striae: 0.35 },
  lateral: false,
  skin: { silverRough: 0.2, irid: 0.75, iridNm: 420, wet: 0.7, speckle: 0.15, noise: 0.2 },
  swim: { style: 'subcarangiform' }, tailBlend: 0.3,
  fins: {
    dorsal: { base: [0.455, 0.575], n: 18, rows: [[0, 0.088, 66], [0.1, 0.106, 60], [0.5, 0.066, 48], [1, 0.034, 24]], color: ['#4f5d62', '#66747a', '#4d5a5f'], alpha: [0.6, 0.97], thin: 0.25, notch: [0, 0.05] },
    anal: { base: [0.765, 0.905], n: 17, rows: [[0, 0.026, -62], [0.15, 0.036, -52], [0.8, 0.018, -38], [1, 0.020, -16]], color: ['#c9cfd0', '#dfe2e0'], alpha: [0.5, 0.9], notch: [0, 0.05], res: 384 },
    caudal: { n: 20, rows: [[0, 0.222, 37], [0.1, 0.212, 31], [0.3, 0.135, 17], [0.5, 0.068, 0], [0.7, 0.14, -17], [0.9, 0.222, -31], [1, 0.236, -37]], color: ['#7d8886', '#757f7c', '#4a5354'], alpha: [0.95, 1], thin: 0.04, notch: [0, 0.01], edge: ['#2e373b', 60] },
    pectoral: { at: [0.222, -0.088], span: 0.018, baseAngle: -25, n: 16, out: 10, rows: [[0, 0.142, -8], [0.5, 0.105, -14], [1, 0.042, -22]], color: ['#94a0a2', '#c3cac8'], alpha: [0.5, 0.92], res: 384 },
    pelvic: { at: [0.505, -0.112], span: 0.018, baseAngle: 0, n: 9, out: 14, rows: [[0, 0.068, -26], [1, 0.028, -10]], color: ['#cfd4d2', '#e2e4e0'], alpha: [0.5, 0.9], res: 256 },
  },
  paint(p) {
    p.shade([[0, '#0a1c2e'], [0.12, '#10304a'], [0.22, '#1c4d66'], [0.3, '#4d8288'], [0.38, '#b9c8c4'], [0.5, '#dfe5e6'], [0.8, '#eceef0'], [1, '#efece8']]);
    p.shade([[0, '#121212'], [0.2, '#343434'], [0.3, '#848484'], [0.42, '#e0e0e0'], [0.8, '#eaeaea'], [1, '#9a9a9a']], { on: 'silver' });
    p.ribbon([[0.22, 0.045], [0.5, 0.05], [0.8, 0.024], [1, 0.014]], [0.010, 0.016, 0.011, 0.006], '#3f8f8c', { alpha: 0.5, blur: 14 });         // the green gleam between back and flank
    p.ribbon([[0.24, 0.02], [0.5, 0.018], [0.8, 0.008]], [0.02, 0.026, 0.012], '#d9b8d4', { alpha: 0.28, blur: 22 });                               // and the rosy one below it
    p.patch([[0, 0.004], [0.04, 0.024], [0.1, 0.05], [0.19, 0.074], [0.2, 0.04], [0.12, 0.036], [0.05, 0.014]], '#1b3c4c', { alpha: 0.65, blur: 12 });
    p.patch([[0.12, 0.024], [0.19, 0.03], [0.205, -0.02], [0.185, -0.078], [0.13, -0.062], [0.11, -0.02]], '#d8c99a', { alpha: 0.42, blur: 16 });
    p.patch([[-0.015, 0.0], [0.03, -0.006], [0.055, -0.024], [0.04, -0.03], [0.0, -0.008]], '#5c6b70', { alpha: 0.45, blur: 8 });
    tailRays(p, '#7d8886', 0.75);
  },
};

// Told by: three rounded dorsals, two anals, the chin whisker, the white lateral line arching over the pectoral.
const cod = {
  seed: 11,
  profile: [[0, 0.004, -0.014, 0], [0.018, 0.030, -0.038, 0.028], [0.09, 0.066, -0.075, 0.054], [0.19, 0.107, -0.112, 0.072], [0.31, 0.127, -0.136, 0.078], [0.44, 0.116, -0.132, 0.071], [0.6, 0.083, -0.094, 0.050], [0.75, 0.047, -0.052, 0.031], [0.88, 0.026, -0.028, 0.017], [0.95, 0.024, -0.026, 0.012], [1, 0.031, -0.033, 0.008]],
  mid: [[0, -0.004], [0.15, -0.006], [0.4, -0.012], [1, 0]], roundTop: 0.94, roundBot: 0.92,
  gill: { t: 0.292, v: [0.22, 0.9], vc: 0.55, bulge: 0.055, lift: 0.006 },
  mouth: { line: [[0, -0.007], [0.035, -0.021], [0.075, -0.034], [0.112, -0.05]], open: 0.62, rest: 0.06, jut: -0.014, lip: { h: 0.0055, w: 0.010 }, throat: 0.09, inside: ['#ecd2c6', '#a4625a', '#1c0a0a'], teeth: { n: 26, size: 0.0048, jaw: 'upper', inset: 0.80, range: [0.16, 0.85] } },
  eye: { t: 0.127, y: 0.041, r: 0.0235, iris: ['#e6d9a8', '#b9a468', '#5a4a2c'], pupil: 0.47, metal: 0.4, face: 0.3, lid: '#241d12' },
  headLines: { pre: 0.7, maxilla: 0.8, cheek: 0.5, nostrilAt: [0.082, 0.031], nostril: 0.8, pores: 0.4 },
  scale: { size: 0.0078, aspect: 1.05, relief: 0.4, glint: 0.4, edge: 0.18, rim: 0.05, pocket: 0.1, vary: 0.16, quant: 0.3, edgeColor: '#4a3f26', nape: 0.18, cheek: 0.25, striae: 0.1 },
  lateral: { path: [[0.29, 0.072], [0.38, 0.076], [0.47, 0.062], [0.56, 0.032], [0.64, 0.010], [0.75, 0.001], [1, 0]], dark: 0, relief: 1.2 },
  skin: { rough: 0.40, silverRough: 0.30, irid: 0.25, iridNm: 300, wet: 0.9, wetRough: 0.11, speckle: 0.35, speckColor: '#2c2413', noise: 0.38, hue: 0.14 },
  swim: { style: 'subcarangiform', amp: 0.055 },
  fins: {
    dorsal1: { kind: 'dorsal', base: [0.305, 0.425], n: 14, rows: [[0, 0.098, 70], [0.15, 0.127, 63], [0.32, 0.132, 58], [0.65, 0.085, 46], [1, 0.022, 18]], color: ['#5e5230', '#6f6440', '#7d7350'], alpha: [1, 1], thin: 0, notch: [0, 0.03], edge: ['#a89f7c', 24], res: 384, paint: (g, a) => a.spots(26, 34, '#3e3318', 0.4) },
    dorsal2: { kind: 'dorsal', base: [0.468, 0.665], n: 19, rows: [[0, 0.066, 68], [0.12, 0.088, 60], [0.28, 0.092, 54], [0.65, 0.054, 44], [1, 0.018, 18]], color: ['#5e5230', '#6f6440', '#7d7350'], alpha: [1, 1], thin: 0, notch: [0, 0.03], edge: ['#a89f7c', 24], res: 448, paint: (g, a) => a.spots(34, 32, '#3e3318', 0.4) },
    dorsal3: { kind: 'dorsal', base: [0.712, 0.868], n: 18, rows: [[0, 0.052, 66], [0.14, 0.07, 58], [0.35, 0.074, 50], [0.7, 0.046, 40], [1, 0.018, 16]], color: ['#5e5230', '#6f6440', '#7d7350'], alpha: [1, 1], thin: 0, notch: [0, 0.03], edge: ['#a89f7c', 24], res: 384, paint: (g, a) => a.spots(26, 34, '#3e3318', 0.4) },
    anal1: { kind: 'anal', base: [0.5, 0.685], n: 20, rows: [[0, 0.04, -70], [0.15, 0.076, -60], [0.35, 0.078, -53], [0.7, 0.046, -42], [1, 0.018, -18]], color: ['#b3a582', '#94885f', '#a49a78'], alpha: [1, 1], thin: 0, notch: [0, 0.03], edge: ['#d9d2b8', 30], res: 384 },
    anal2: { kind: 'anal', base: [0.722, 0.868], n: 17, rows: [[0, 0.036, -68], [0.15, 0.062, -56], [0.4, 0.064, -50], [0.7, 0.042, -40], [1, 0.018, -16]], color: ['#a89a72', '#8a7f56', '#a49a78'], alpha: [1, 1], thin: 0, notch: [0, 0.03], edge: ['#d9d2b8', 30], res: 384 },
    caudal: { n: 24, bulge: 0.02, rows: [[0, 0.158, 25], [0.12, 0.158, 20], [0.3, 0.146, 11], [0.5, 0.140, 0], [0.7, 0.146, -11], [0.88, 0.158, -20], [1, 0.158, -25]], color: ['#5e5230', '#665b38', '#5a5032'], alpha: [0.95, 1], thin: 0.04, notch: [0, 0.03], edge: ['#a89f7c', 24], res: 640 },
    pectoral: { at: [0.305, -0.022], span: 0.042, baseAngle: -78, n: 18, out: [24, 32], rows: [[0, 0.125, 8], [0.25, 0.138, -2], [0.6, 0.115, -18], [1, 0.05, -44]], color: ['#7c6c40', '#8f8052', '#a3966c'], alpha: [1, 1], thin: 0, res: 448 },
    pelvic: { at: [0.262, -0.116], span: 0.020, baseAngle: -6, n: 6, out: 14, rows: [[0, 0.07, -38], [0.22, 0.108, -30], [0.6, 0.07, -22], [1, 0.03, -10]], color: ['#cfc4a4', '#ded6bc'], alpha: [0.95, 1], thin: 0.04, res: 256 },
  },
  extras: [{ type: 'barbel', at: [0.052, -1], single: true, jaw: true, len: 0.058, r: 0.0026, angle: -66, curl: 30, color: '#8a7a56' }],
  paint(p) {
    p.shade([[0, [[0, '#33301a'], [0.25, '#4c4626'], [0.45, '#7a6d42'], [0.62, '#c0b28c'], [0.78, '#ece5d2'], [1, '#f4f0e6']]], [0.35, [[0, '#2c2a16'], [0.24, '#4a4424'], [0.42, '#7b6c3e'], [0.6, '#b8a97e'], [0.76, '#ebe3cf'], [1, '#f6f2e9']]], [1, [[0, '#322e18'], [0.3, '#4f4826'], [0.5, '#766a40'], [0.7, '#a89a70'], [0.86, '#d6ccb0'], [1, '#e8e0cc']]]]);
    p.shade([[0, '#0c0c0c'], [0.4, '#1c1c1c'], [0.62, '#3a3a3a'], [0.8, '#4a4a4a'], [1, '#2a2a2a']], { on: 'silver' });
    p.mottle(70, 0.035, ['#262010', '#8d7c46', '#5a4c24'], { alpha: 0.24, v: [0, 0.55] });
    // the leopard: dense ochre-brown freckles from crown to tail, fading out on the white belly
    gather(p, 640, { t: [0.03, 0.99], v: [0.02, 0.64], min: 0.0085 }, (t, y, r, v) => { const k = 0.0032 + r() * 0.0044, m = [t, y, k, k * (0.7 + r() * 0.3), r() * 3, 0.4]; m.g = v > 0.56 ? 3 : v > 0.48 ? 2 : r() < 0.35 ? 1 : 0; return m; }, 4).forEach((l, g) => dots(p, l, ['#43330f', '#2c220b', '#43330f', '#5a4820'][g], { alpha: [0.82, 0.85, 0.55, 0.28][g], blur: 3 }));
    dots(p, gather(p, 120, { t: [0.05, 0.97], v: [0.06, 0.5], min: 0.02 }, (t, y, r) => [t, y, 0.004 + r() * 0.003])[0], '#b09c5e', { alpha: 0.34, blur: 5 });
    // the pale lateral line
    const L = [[0.29, 0.072], [0.38, 0.076], [0.47, 0.062], [0.56, 0.032], [0.64, 0.010], [0.75, 0.001], [1, 0]];
    p.ribbon(L, [0.018, 0.018, 0.014], '#3a3016', { alpha: 0.35, blur: 9 }); p.ribbon(L, [0.0058, 0.0062, 0.0052, 0.004], '#e2d8b6', { alpha: 0.8, blur: 3.5 });
    p.patch([[0.0, -0.012], [0.06, -0.034], [0.11, -0.052], [0.2, -0.06], [0.24, -0.1], [0.12, -0.085], [0.03, -0.04]], '#f1e9da', { alpha: 0.55, blur: 16 });
    p.ribbon([[0.004, -0.004], [0.04, -0.018], [0.105, -0.042]], 0.012, '#a08c62', { alpha: 0.5, blur: 6 });
    tailRays(p, '#5e5230', 0.6);
  },
};

// A salmonid's body plan: one soft dorsal at mid-back, adipose, pelvics under the dorsal, short anal, stout tail stalk.
const whiteLead = (w = 70, ink = '#2a1812') => (g, a) => { for (const [x, ww, c] of [[w, w * 0.9, ink], [0, w, '#fbf7ee']]) { g.save(); g.globalAlpha = c === ink ? 0.55 : 1; g.fillStyle = c; g.fillRect(x, 0, ww, 1000); g.restore(); } };

// Told by: burning orange belly, pale (never dark) spots, and pure white leading edges on the lower fins.
const arctic_char = {
  seed: 17,
  profile: [[0, 0.002, -0.004, 0], [0.025, 0.021, -0.025, 0.017], [0.09, 0.056, -0.056, 0.037], [0.18, 0.090, -0.089, 0.053], [0.34, 0.121, -0.122, 0.064], [0.5, 0.116, -0.121, 0.060], [0.68, 0.083, -0.090, 0.045], [0.83, 0.050, -0.054, 0.028], [0.93, 0.043, -0.045, 0.019], [1, 0.051, -0.053, 0.012]],
  mid: [[0, -0.001], [1, 0]],
  gill: { t: 0.222, v: [0.2, 0.92], vc: 0.55, bulge: 0.045, lift: 0.005 },
  mouth: { line: [[0, -0.001], [0.04, -0.010], [0.085, -0.021], [0.124, -0.036]], open: 0.6, jut: 0.004, lip: { h: 0.004, w: 0.007 }, throat: 0.08, inside: ['#f0d8cc', '#b06a5c', '#1c0a08'], teeth: { n: 16, size: 0.0048, inset: 0.78, range: [0.16, 0.8] } },
  eye: { t: 0.096, y: 0.027, r: 0.0185, iris: ['#ead9a0', '#b08c4a', '#3f3220'], pupil: 0.47, metal: 0.35, face: 0.35, lid: '#1c1a14' },
  headLines: { pre: 0.6, maxilla: 1.1, cheek: 0.45, nostril: 0.8 },
  scale: { size: 0.0066, aspect: 1.05, relief: 0.45, glint: 0.6, edge: 0.16, rim: 0.03, pocket: 0.1, vary: 0.18, quant: 0.3, edgeColor: '#33342a', nape: 0.18, striae: 0.1 },
  lateral: { path: [[0.24, 0.018], [0.5, 0.008], [1, 0]], dark: 0.14, relief: 0.7 },
  skin: { rough: 0.36, silverRough: 0.28, irid: 0.35, iridNm: 320, wet: 0.95, wetRough: 0.10, speckle: 0.18, noise: 0.28, hue: 0.12 },
  swim: { style: 'subcarangiform' }, tailBlend: 0.3,
  fins: {
    dorsal: { base: [0.415, 0.545], n: 14, rows: [[0, 0.108, 64], [0.1, 0.130, 60], [0.4, 0.108, 53], [1, 0.05, 28]], color: ['#3c4434', '#4b5140', '#5d5f4c'], alpha: [0.98, 1], thin: 0.02, notch: [0, 0.05] },
    adipose: { kind: 'dorsal', base: [0.796, 0.824], n: 5, rows: [[0, 0.036, 50], [0.2, 0.052, 40], [0.45, 0.058, 30], [0.7, 0.052, 19], [0.9, 0.036, 8], [1, 0.022, 0]], color: ['#414738', '#5a5542', '#8a6a4c'], alpha: [1, 1], thin: 0, notch: [0, 0], relief: 0.12, rayWidth: 0.05, res: 256 },
    anal: { base: [0.715, 0.812], n: 12, rows: [[0, 0.094, -64], [0.1, 0.112, -59], [0.4, 0.085, -52], [1, 0.038, -22]], color: ['#e0602a', '#dc5524', '#c8542c'], alpha: [0.95, 1], thin: 0.04, notch: [0, 0.04], paint: whiteLead(80), blend: 0.12 },
    caudal: { n: 30, rows: [[0, 0.192, 31], [0.1, 0.186, 26], [0.3, 0.146, 14], [0.5, 0.118, 0], [0.7, 0.146, -14], [0.9, 0.186, -26], [1, 0.192, -31]], color: ['#4c4a38', '#565040', '#4a4438'], alpha: [1, 1], thin: 0, notch: [0, 0.010], paint(g) { const q = g.createLinearGradient(480, 0, 960, 0); q.addColorStop(0, 'rgba(206,92,46,0)'); q.addColorStop(1, 'rgba(206,92,46,.7)'); g.fillStyle = q; g.fillRect(480, 0, 520, 1000); g.fillStyle = '#f4ead8'; g.fillRect(964, 0, 36, 1000); }, edge: ['#b08a68', 26] },
    pectoral: { at: [0.228, -0.066], span: 0.028, baseAngle: -38, n: 14, out: [16, 22], rows: [[0, 0.152, -10], [0.25, 0.145, -16], [0.6, 0.105, -26], [1, 0.045, -42]], color: ['#e0682e', '#e2602a', '#cf5c30'], alpha: [0.82, 1], thin: 0.12, paint: whiteLead(80), blend: 0.1 },
    pelvic: { at: [0.522, -0.116], span: 0.026, baseAngle: 2, n: 9, out: 14, rows: [[0, 0.112, -34], [0.4, 0.092, -28], [1, 0.038, -12]], color: ['#e4662c', '#e25c26', '#cf5a2e'], alpha: [0.95, 1], thin: 0.04, paint: whiteLead(120), blend: 0.1 },
  },
  paint(p) {
    p.shade([[0, [[0, '#1c251f'], [0.24, '#31402f'], [0.42, '#6a6a48'], [0.56, '#a88a5c'], [0.72, '#e0a070'], [1, '#f0c8a4']]], [0.22, [[0, '#18231f'], [0.22, '#2c3d34'], [0.4, '#55644e'], [0.54, '#b0804a'], [0.70, '#e67a32'], [1, '#ee8a40']]], [0.55, [[0, '#16211f'], [0.22, '#293b35'], [0.4, '#4d5f4e'], [0.53, '#b67a40'], [0.66, '#e8641e'], [1, '#ea6a22']]], [1, [[0, '#1c2622'], [0.24, '#33433a'], [0.44, '#59654e'], [0.6, '#a87844'], [0.76, '#df6c2c'], [1, '#e87838']]]]);
    p.shade([[0, '#101010'], [0.24, '#303030'], [0.45, '#5c5c5c'], [0.62, '#3c3c3c'], [1, '#262626']], { on: 'silver' });
    p.mottle(50, 0.04, ['#1a2622', '#7e8a62', '#c8743a'], { alpha: 0.12, v: [0, 0.6] });
    // pale salmon-pink spots, biggest along the lateral line, each one a little halo
    const pale = gather(p, 175, { t: [0.2, 0.97], v: [0.07, 0.64], min: 0.0205 }, (t, y, r, v) => { const big = 1 - Math.abs(v - 0.43) * 2.4, k = (0.0026 + Math.pow(r(), 1.6) * 0.0044) * (0.75 + 0.5 * big), m = [t, y, k, k * (0.8 + r() * 0.25), r() * 3, 0.13]; m.g = v < 0.3 ? 0 : v < 0.5 ? 1 : 2; return m; }, 3);
    pale.forEach((l, g) => { dots(p, l.map(m => [m[0], m[1], m[2] * 1.5]), '#e8b48c', { alpha: 0.2, blur: 6 }); dots(p, l, ['#b9ae8c', '#efc4a2', '#f9c79c'][g], { alpha: [0.7, 0.85, 0.8][g], blur: 2.6 }); });
    // dusky mask and lips over a paler cheek
    p.patch([[-0.01, 0.0], [0.03, 0.022], [0.1, 0.056], [0.19, 0.088], [0.2, 0.05], [0.13, 0.044], [0.05, 0.018]], '#1f2a24', { alpha: 0.6, blur: 14 });
    p.ribbon([[0.0, 0.002], [0.05, -0.007], [0.12, -0.028]], 0.011, '#5a563c', { alpha: 0.55, blur: 5 });
    p.patch([[0.02, -0.018], [0.08, -0.03], [0.13, -0.045], [0.2, -0.05], [0.2, -0.088], [0.1, -0.056]], '#f2b88c', { alpha: 0.6, blur: 14 });
    p.patch([[0.13, 0.01], [0.19, 0.02], [0.212, -0.02], [0.19, -0.05], [0.14, -0.035]], '#c89a5c', { alpha: 0.4, blur: 14 });
    tailRays(p, '#6a4a30', 0.35);
  },
};

// Told by: small head, slim wrist to the tail, chrome flank with a few black x-marks above the lateral line, clean tail.
const atlantic_salmon = {
  seed: 23,
  profile: [[0, 0.002, -0.008, 0], [0.018, 0.020, -0.026, 0.017], [0.09, 0.050, -0.056, 0.035], [0.18, 0.082, -0.087, 0.051], [0.34, 0.112, -0.122, 0.063], [0.5, 0.109, -0.121, 0.060], [0.68, 0.080, -0.089, 0.045], [0.83, 0.046, -0.050, 0.027], [0.92, 0.036, -0.038, 0.018], [1, 0.046, -0.048, 0.011]],
  mid: [[0, -0.003], [1, 0]],
  gill: { t: 0.212, v: [0.2, 0.92], vc: 0.55, bulge: 0.045, lift: 0.005 },
  mouth: { line: [[0, -0.003], [0.04, -0.012], [0.08, -0.020], [0.106, -0.028]], open: 0.6, rest: 0, jut: 0.002, lip: { h: 0.0035, w: 0.007 }, throat: 0.08, inside: ['#ecd2c8', '#96544e', '#180808'], teeth: { n: 16, size: 0.0055, inset: 0.80, range: [0.14, 0.8] } },
  eye: { t: 0.092, y: 0.022, r: 0.0165, iris: ['#eee6c4', '#c2b585', '#55503c'], pupil: 0.48, metal: 0.6, face: 0.35, lid: '#262a2c' },
  headLines: { pre: 0.65, maxilla: 1.1, cheek: 0.45, nostril: 0.8 },
  scale: { size: 0.0090, aspect: 1.1, relief: 0.8, glint: 0.95, edge: 0.24, rim: 0.05, pocket: 0.16, vary: 0.28, quant: 0.3, edgeColor: '#55606a', nape: 0.17, striae: 0.15 },
  lateral: { path: [[0.23, 0.012], [0.5, 0.004], [1, 0]], dark: 0.2, relief: 0.8 },
  skin: { silverRough: 0.22, irid: 0.3, iridNm: 330, wet: 0.8, wetRough: 0.11, speckle: 0.1, noise: 0.2 },
  swim: { style: 'subcarangiform' }, tailBlend: 0.3,
  fins: {
    dorsal: { base: [0.425, 0.545], n: 13, rows: [[0, 0.102, 64], [0.1, 0.124, 60], [0.4, 0.1, 53], [1, 0.046, 28]], color: ['#48535a', '#5a666b', '#4a5459'], alpha: [1, 1], thin: 0, notch: [0, 0.05], paint: (g, a) => a.spots(9, 26, '#14181a', 0.6, 0.05, 0.4) },
    adipose: { kind: 'dorsal', base: [0.800, 0.827], n: 5, rows: [[0, 0.033, 50], [0.2, 0.048, 40], [0.45, 0.053, 30], [0.7, 0.048, 19], [0.9, 0.033, 8], [1, 0.020, 0]], color: ['#4c5a62', '#5e6a70', '#6d777a'], alpha: [1, 1], thin: 0, notch: [0, 0], relief: 0.12, rayWidth: 0.05, res: 256 },
    anal: { base: [0.72, 0.808], n: 11, rows: [[0, 0.088, -64], [0.12, 0.106, -59], [0.4, 0.08, -52], [1, 0.034, -22]], color: ['#c9ced0', '#b9c0c2', '#a9b0b2'], alpha: [0.93, 1], thin: 0.15, notch: [0, 0.04] },
    caudal: { n: 30, rows: [[0, 0.198, 34], [0.1, 0.192, 28], [0.3, 0.142, 15], [0.5, 0.104, 0], [0.7, 0.142, -15], [0.9, 0.192, -28], [1, 0.198, -34]], color: ['#4b565c', '#3a4448', '#252c30'], alpha: [1, 1], thin: 0, notch: [0, 0.008] },
    pectoral: { at: [0.218, -0.066], span: 0.027, baseAngle: -38, n: 14, out: [14, 20], rows: [[0, 0.148, -10], [0.25, 0.14, -15], [0.6, 0.1, -25], [1, 0.042, -40]], color: ['#8b979c', '#67737a', '#3c464b'], alpha: [0.93, 1], thin: 0.12 },
    pelvic: { at: [0.525, -0.117], span: 0.025, baseAngle: 2, n: 9, out: 12, rows: [[0, 0.098, -32], [0.4, 0.082, -26], [1, 0.034, -12]], color: ['#d5dadb', '#c5cbcc', '#aab2b5'], alpha: [0.93, 1], thin: 0.12 },
  },
  extras: [{ type: 'tube', path: [[0.0085, -0.1185, 0.523], [0.0125, -0.1255, 0.545], [0.0145, -0.129, 0.566]], radii: [0.0035, 0.0032, 0.0006], skin: [0.52, 0.85], flat: 0.6 }],
  paint(p) {
    p.shade([[0, [[0, '#17242c'], [0.2, '#2c3f49'], [0.36, '#7c8c92'], [0.52, '#cdd4d6'], [1, '#f1f1ee']]], [0.35, [[0, '#101f29'], [0.18, '#23404e'], [0.32, '#6d8892'], [0.46, '#cfd8db'], [1, '#f6f6f4']]], [1, [[0, '#15242d'], [0.2, '#2f4753'], [0.36, '#81949c'], [0.52, '#d0d7da'], [1, '#f0f0ee']]]]);
    p.shade([[0, '#101010'], [0.18, '#343434'], [0.32, '#9c9c9c'], [0.5, '#e0e0e0'], [0.7, '#b4b4b4'], [0.88, '#8c8c8c'], [1, '#5c5c5c']], { on: 'silver' });
    p.ribbon([[0.24, 0.03], [0.5, 0.03], [0.8, 0.012]], [0.02, 0.026, 0.014], '#c8a6c0', { alpha: 0.2, blur: 24 });
    // black x-shaped marks, nearly all above the lateral line
    const X = new Path2D(), under = [];
    p.scatter(50, { t: [0.225, 0.9], v: [0.07, 0.43], min: 0.025 }, (t, y, r) => { const s = 0.0064 + r() * 0.0040, a = r() * 0.8, w = 0.0022 + r() * 0.0010, arm = () => s * (0.45 + 0.6 * r()); under.push([t, y, s * 0.9]); for (const k of r() < 0.3 ? [0] : [0, 1]) { const b = a + 0.75 + k * 1.5 + (r() - 0.5) * 0.4, c = Math.cos(b), d = Math.sin(b); X.addPath(p.path((([m, n]) => [[t - c * m - d * w * 0.5, y - d * m + c * w * 0.5], [t - d * w, y + c * w], [t + c * n - d * w * 0.5, y + d * n + c * w * 0.5], [t + c * n + d * w * 0.4, y + d * n - c * w * 0.4], [t + d * w, y - c * w], [t - c * m + d * w * 0.4, y - d * m - c * w * 0.4]])([arm(), arm()]), { sub: 3 })); } });
    p.put(X, '#070c0f', { blur: 1.4 }); dots(p, under, '#1c1c1c', { on: 'silver', blur: 3 }); dots(p, under, '#22323a', { alpha: 0.3, blur: 5 });
    // cheek spots: round, two or three of them
    for (const [t, y, r] of [[0.158, 0.026, 0.0052], [0.182, 0.008, 0.0045], [0.171, 0.046, 0.004], [0.128, 0.047, 0.0032], [0.196, 0.034, 0.0036]]) p.spot(t, y, r, '#0d1417', { alpha: 0.9, blur: 2.4, rag: 0.25 });
    p.patch([[-0.01, 0.0], [0.03, 0.018], [0.1, 0.052], [0.18, 0.08], [0.19, 0.05], [0.12, 0.036], [0.04, 0.008]], '#1d3039', { alpha: 0.55, blur: 14 });
    p.patch([[0.125, 0.02], [0.185, 0.03], [0.205, -0.02], [0.185, -0.06], [0.13, -0.045]], '#dcdcd8', { alpha: 0.4, blur: 16 });
    p.ribbon([[0.0, 0.0], [0.05, -0.008], [0.105, -0.026]], 0.009, '#6e7b80', { alpha: 0.45, blur: 5 });
    tailRays(p, '#465056', 0.85);
  },
};

// Told by: bulldog head, a mouthful of fangs, no pelvic fins, one dorsal from nape to tail, dark bars on slate blue.
const WOLF_BARS = [0.235, 0.305, 0.372, 0.44, 0.505, 0.572, 0.635, 0.70, 0.765, 0.825, 0.88, 0.93];
const wolffish = {
  seed: 31,
  profile: [[0, -0.026, -0.038, 0], [0.010, 0.010, -0.064, 0.030], [0.04, 0.047, -0.090, 0.056], [0.09, 0.078, -0.105, 0.072], [0.17, 0.091, -0.112, 0.079], [0.3, 0.084, -0.110, 0.070], [0.45, 0.069, -0.092, 0.055], [0.65, 0.050, -0.062, 0.036], [0.85, 0.030, -0.035, 0.018], [0.95, 0.021, -0.024, 0.010], [1, 0.018, -0.020, 0.007]],
  mid: [[0, -0.033], [0.1, -0.022], [0.3, -0.016], [1, -0.001]], roundTop: [[0, 0.9], [0.2, 0.9], [0.5, 1.05], [1, 1.2]], roundBot: [[0, 0.88], [0.3, 0.9], [0.6, 1.1], [1, 1.2]],
  // knobbly brow, jaw muscles bulging behind the eye, a crease between them
  displace: (t, v, { side, gauss, smooth }) => 0.010 * gauss(t - 0.155, 0.05) * gauss(v - 0.38, 0.15) + 0.006 * gauss(t - 0.085, 0.022) * gauss(v - 0.17, 0.09) - 0.004 * gauss(t - 0.115, 0.016) * gauss(v - 0.25, 0.10) + 0.006 * gauss(t - 0.03, 0.02) * gauss(v - 0.33, 0.12),
  gill: { t: 0.218, v: [0.26, 0.9], vc: 0.6, bulge: 0.035, lift: 0.006 },
  mouth: { line: [[0, -0.036], [0.03, -0.040], [0.07, -0.046], [0.108, -0.056]], gap: 0.008, open: 0.62, rest: 0.24, jut: 0.0, lip: { h: 0.0055, w: 0.013 }, dome: 0.012, throat: 0.10, inside: ['#d3a9a0', '#6a3432', '#140606'],
    teeth: [
      { jaw: 'upper', n: 3, sizes: [[0, 0.027], [0.5, 0.030], [1, 0.018]], width: 0.21, inset: 0.93, range: [0.0, 0.26], lean: -0.30, vary: 0.25, color: '#ece2c4', seed: 3 },
      { jaw: 'lower', n: 3, sizes: [[0, 0.026], [0.4, 0.034], [1, 0.020]], width: 0.21, inset: 0.93, range: [0.03, 0.34], lean: -0.18, vary: 0.25, color: '#e9ddbc', seed: 8 },
      { jaw: 'lower', n: 5, size: 0.009, width: 0.42, inset: 0.82, range: [0.55, 0.9], lean: 0, vary: 0.4, color: '#e0d2ac', seed: 12 },
      { jaw: 'upper', n: 5, size: 0.009, width: 0.42, inset: 0.80, range: [0.42, 0.9], lean: 0, vary: 0.4, color: '#e0d2ac', seed: 15 }] },
  eye: { t: 0.082, y: 0.044, r: 0.0128, iris: ['#d9c98c', '#8f7f52', '#34302a'], pupil: 0.5, metal: 0.25, bulge: 0.22, socket: 0.28, face: 0.3, lid: '#1a1c22' },
  headLines: { opercle: 0.7, pre: 0, maxilla: 0.6, cheek: 0, nostrilAt: [0.043, 0.024], nostril: 0.9, pores: 0.9 },
  scale: { kind: 'none' }, lateral: false,
  skin: { rough: 0.44, irid: 0.18, iridNm: 300, wet: 1, wetRough: 0.12, wetNormal: 0.4, speckle: 0.45, noise: 0.5, bump: 1.8, hue: 0.10 },
  swim: { style: 'anguilliform', amp: 0.055, k: 8.5 },
  fins: {
    dorsal: { base: [0.165, 0.985], n: 74, spines: 0, rows: [[0, 0.035, 72], [0.05, 0.072, 66], [0.15, 0.088, 60], [0.5, 0.084, 57], [0.85, 0.068, 50], [1, 0.034, 30]], color: ['#454b59', '#4c5261', '#3e4350'], alpha: [1, 1], thin: 0, notch: [0.02, 0.035], rayTone: 0.75, res: 1536, cols: 150, edge: ['#23262f', 40], rip: [6, 0.05], blend: 0.3, paint(g) { for (const [d, a] of [[9, 0.25], [5, 0.3], [0, 0.45]]) { g.globalAlpha = a; g.fillStyle = '#15171f'; for (const t of WOLF_BARS) { const x = (t - 0.165) / 0.82 * 1000; g.beginPath(); g.moveTo(x - 9 - d, 1000); g.lineTo(x - 19 - d, 0); g.lineTo(x + 3 + d, 0); g.lineTo(x + 11 + d, 1000); g.fill(); } } g.globalAlpha = 1; } },
    anal: { base: [0.485, 0.985], n: 45, rows: [[0, 0.022, -68], [0.08, 0.048, -62], [0.5, 0.05, -56], [0.88, 0.042, -46], [1, 0.024, -28]], color: ['#4a505e', '#454b59', '#373c48'], alpha: [1, 1], thin: 0, notch: [0, 0.05], rayTone: 0.75, res: 768, cols: 100, edge: ['#23262f', 50], rip: [4, 0.05] },
    caudal: { n: 18, bulge: 0.02, rows: [[0, 0.058, 40], [0.2, 0.085, 22], [0.5, 0.098, 0], [0.8, 0.085, -22], [1, 0.058, -40]], color: ['#454b59', '#3e4350', '#2c303a'], alpha: [1, 1], thin: 0, notch: [0, 0.05], rayTone: 0.75, res: 384, edge: ['#23262f', 50] },
    pectoral: { at: [0.232, -0.034], span: 0.066, baseAngle: -80, n: 20, out: [44, 34], cup: 8, rows: [[0, 0.095, 40], [0.2, 0.135, 20], [0.5, 0.15, -8], [0.8, 0.13, -38], [1, 0.088, -62]], color: ['#4a505f', '#4d5362', '#3b404c'], alpha: [1, 1], thin: 0, notch: [0, 0.07], rayTone: 0.7, res: 640, edge: ['#6d7484', 24], paint: (g, a) => { a.across(0.42, 130, '#262a34', 0.45, 60); a.across(0.8, 110, '#262a34', 0.45, 60); } },
  },
  paint(p) {
    p.shade([[0, [[0, '#3a3f4b'], [0.3, '#4a505d'], [0.6, '#5e626c'], [1, '#7c7d85']]], [0.3, [[0, '#2f3542'], [0.3, '#414858'], [0.6, '#575d6c'], [1, '#7a7b84']]], [1, [[0, '#2e3441'], [0.4, '#3e4453'], [0.7, '#4c5260'], [1, '#5c606c']]]]);
    p.shade([[0, '#000'], [1, '#000']], { on: 'silver' });
    p.mottle(110, 0.03, ['#262a36', '#7e8796', '#5b5566', '#3c4252'], { alpha: 0.24 });
    // broken bars, each made of a few ragged strokes that wander and fork
    const crumbs = []; WOLF_BARS.forEach((t, i) => {
      const k = 1 - i * 0.045, yb = p.bot(t), yt = p.top(t), w = 0.020 * k + 0.004;
      p.ribbon([[t - 0.004, yt], [t + 0.004, p.lerp(yt, yb, 0.3)], [t - 0.003, p.lerp(yt, yb, 0.55)], [t + 0.006, p.lerp(yt, yb, 0.8)]], [w * 1.15, w, w * 0.75, w * 0.2], '#12141c', { alpha: 0.72, blur: 7, rag: 0.55 });
      p.ribbon([[t + 0.018 * k, yt], [t + 0.013 * k, p.lerp(yt, yb, 0.35)], [t + 0.021 * k, p.lerp(yt, yb, 0.66)]], [w * 0.5, w * 0.4, w * 0.1], '#12141c', { alpha: 0.5, blur: 5, rag: 0.7 });
      for (let j = 0; j < 5; j++) crumbs.push([t + (p.r() - 0.5) * 0.04, p.lerp(yt, yb, 0.15 + p.r() * 0.65), 0.003 + p.r() * 0.005, undefined, 0, 0.6]);
    });
    dots(p, crumbs, '#12141c', { alpha: 0.5, blur: 4 });
    gather(p, 420, { t: [0.02, 0.96], v: [0.03, 0.9], min: 0.006 }, (t, y, r) => { const m = [t, y, 0.0011 + Math.pow(r(), 2) * 0.0032, undefined, 0, 0.5]; m.g = r() < 0.72 ? 0 : 1; return m; }, 2).forEach((l, g) => dots(p, l, ['#12141c', '#8f98a8'][g], { alpha: [0.5, 0.28][g], blur: 2 }));
    // the wrinkled face
    for (const [c, w, d] of [[[[0.02, 0.012], [0.035, 0.002], [0.05, -0.016]], 0.004, -0.8], [[[0.05, 0.0], [0.08, -0.008], [0.11, -0.028], [0.122, -0.05]], 0.005, -0.8], [[[0.12, 0.05], [0.128, 0.02], [0.142, -0.01], [0.146, -0.045]], 0.005, -0.7], [[[0.16, 0.045], [0.172, 0.01], [0.176, -0.03]], 0.004, -0.5], [[[0.03, -0.062], [0.07, -0.070], [0.12, -0.078]], 0.004, -0.7], [[[0.05, -0.083], [0.1, -0.092], [0.15, -0.092]], 0.004, -0.5], [[[0.062, 0.062], [0.082, 0.066], [0.102, 0.058]], 0.0035, -0.6]]) p.crease(c, w, d, 0.32, '#0c0e14');
    p.ribbon([[0.0, -0.028], [0.04, -0.032], [0.106, -0.048]], [0.012, 0.012, 0.006], '#8f8f98', { alpha: 0.55, blur: 6 }); p.ribbon([[0.0, -0.046], [0.04, -0.05], [0.1, -0.062]], [0.012, 0.012, 0.006], '#94949c', { alpha: 0.55, blur: 6 });
    dots(p, gather(p, 90, { t: [0.01, 0.2], v: [0.05, 0.95], min: 0.008 }, (t, y, r) => [t, y, 0.0016 + r() * 0.0018])[0], '#fff', { on: 'relief', alpha: 0.28, blur: 3 });
  },
};

// Told by: a flatfish built for speed: long diamond body, big mouth, hollow-edged tail, lateral line humped over the pectoral.
// NB real halibut are right-eyed. The studio, portraits and catch view all show the +x flank with the nose to the left,
// so the eyed side is +x here (a mirror image); set EYED to -1 if the viewers ever learn to turn a fish round.
const EYED = 1, HAL_LAT = [[0.262, 0.024], [0.285, 0.052], [0.32, 0.070], [0.36, 0.066], [0.40, 0.036], [0.44, 0.012], [0.52, 0.003], [1, 0]];
const halUp = p => {
  p.shade([[0, [[0, '#4d4129'], [0.5, '#6c5c3a'], [1, '#544729']]], [0.4, [[0, '#433622'], [0.5, '#625232'], [1, '#4a3d25']]], [1, [[0, '#433622'], [0.5, '#5e4e31'], [1, '#4a3d25']]]]);
  p.shade([[0, '#080808'], [1, '#080808']], { on: 'silver' });
  p.mottle(90, 0.045, ['#1c160c', '#76663e', '#2c2414', '#5c5634'], { alpha: 0.42 });
  p.mottle(170, 0.016, ['#17110a', '#8a7a50', '#6a6040'], { alpha: 0.34 });
  const a = [], b = []; p.scatter(54, { t: [0.16, 0.95], v: [0.07, 0.93], min: 0.05 }, (t, y, r) => { const k = 0.007 + r() * 0.013; a.push([t, y, k, k * (0.4 + r() * 0.5), r() * 3, 0.7]); b.push([t, y, k * 0.45, undefined, 0, 0.6]); });
  dots(p, a, '#8a7c55', { alpha: 0.36, blur: 9 }); dots(p, b, '#a89a72', { alpha: 0.28, blur: 6 });
  dots(p, gather(p, 110, { t: [0.05, 0.96], v: [0.05, 0.95], min: 0.024 }, (t, y, r) => [t, y, 0.004 + r() * 0.009, 0.003 + r() * 0.005, r() * 3, 0.7])[0], '#171008', { alpha: 0.42, blur: 6 });
  dots(p, gather(p, 420, { t: [0.02, 0.98], v: [0.04, 0.96], min: 0.008 }, (t, y, r) => [t, y, 0.0012 + r() * 0.002])[0], '#120c06', { alpha: 0.4, blur: 2.5 });
  p.ribbon(HAL_LAT, 0.012, '#171008', { alpha: 0.35, blur: 7 }); p.ribbon(HAL_LAT, 0.0032, '#a4966c', { alpha: 0.6, blur: 2 });
  p.ribbon([[0, 0.001], [0.05, -0.012], [0.1, -0.034]], 0.012, '#6d5f3e', { alpha: 0.6, blur: 5 });
};
const halDown = p => { p.shade([[0, '#d9d3c6'], [0.12, '#efebe3'], [0.5, '#f7f4ee'], [0.88, '#efebe3'], [1, '#d9d3c6']]); p.shade([[0, '#141414'], [1, '#141414']], { on: 'silver' }); p.mottle(40, 0.05, ['#e8cfc4', '#d8dcdc'], { alpha: 0.22 }); p.ribbon(HAL_LAT, 0.003, '#b9b2a4', { alpha: 0.6, blur: 2 }); p.patch([[0.05, 0.02], [0.2, 0.05], [0.24, 0], [0.2, -0.06], [0.08, -0.04]], '#eccfc4', { alpha: 0.35, blur: 26 }); };
const HALFIN = { color: ['#40351f', '#4c4129', '#3a3120'], alpha: [1, 1], thin: 0, notch: [0, 0.05], rayTone: 0.75, rip: [5, 0.05], cols: 130, edge: ['#8a7d5c', 30] };
const halCloud = n => (g, a) => { a.spots(n, 30, '#1a140a', 0.3); a.spots(n, 20, '#8f8058', 0.22); };
const halibut = {
  seed: 41, roll: EYED * Math.PI / 2,
  profile: [[0, 0.0, -0.005, 0], [0.02, 0.026, -0.030, 0.013], [0.07, 0.064, -0.068, 0.026], [0.14, 0.098, -0.108, 0.037], [0.27, 0.152, -0.160, 0.047], [0.42, 0.182, -0.184, 0.050], [0.52, 0.176, -0.176, 0.047], [0.68, 0.118, -0.118, 0.035], [0.82, 0.058, -0.058, 0.022], [0.91, 0.034, -0.034, 0.014], [0.96, 0.033, -0.033, 0.011], [1, 0.042, -0.042, 0.008]],
  mid: [[0, -0.003], [0.2, 0], [1, 0]], roundTop: 1.12, roundBot: 1.12,
  displace: (t, v, { side, gauss, smooth, hw }) => side === EYED ? 0.004 * gauss(t - 0.11, 0.035) * gauss(v - 0.33, 0.12) : -0.42 * hw(t) * Math.pow(Math.sin(Math.PI * v), 0.8) * smooth(0.03, 0.2, t) * (1 - smooth(0.78, 0.93, t)),   // the blind side is flat
  gill: { t: 0.248, v: [0.2, 0.88], vc: 0.55, bulge: 0.05, lift: 0.004 },
  mouth: { line: [[0, -0.003], [0.03, -0.012], [0.065, -0.026], [0.098, -0.046]], open: 0.55, rest: 0, jut: 0.006, gap: -0.0030, lip: { h: 0.004, w: 0.008 }, throat: 0.08, inside: ['#ecd6ca', '#9c5a50', '#1a0808'], teeth: { n: 13, size: 0.0058, width: 0.2, inset: 0.70, range: [0.12, 0.85] } },
  eye: { t: 0.092, y: 0.0, r: 0.0138, oneSide: EYED, bulge: 0.30, socket: 0.26, iris: ['#b89a54', '#6e5628', '#2a1f0e'], pupil: 0.50, shadeTop: 0.9, metal: 0.3, face: 0.5, slit: 0, lid: '#1c160c' },
  moreEyes: [{ t: 0.106, y: 0.053, r: 0.0138, oneSide: EYED, bulge: 0.30, socket: 0.26, face: 0.5, lid: '#1c160c' }],
  headLines: { pre: 0.6, maxilla: 0.9, cheek: 0.2, nostrilAt: [0.062, 0.026], nostril: 0.8, pores: 0.2 },
  scale: { size: 0.0056, aspect: 1, relief: 0.4, glint: 0.4, edge: 0.2, rim: 0.02, pocket: 0.1, vary: 0.2, quant: 0.35, edgeColor: '#1c160c', nape: 0.15, cheek: 0.5, striae: 0.1 },
  lateral: { path: HAL_LAT, dark: 0.15, relief: 1.3 },
  skin: { rough: 0.42, irid: 0.12, wet: 0.95, wetRough: 0.12, speckle: 0.45, noise: 0.45, hue: 0.12 },
  swim: { style: 'subcarangiform', amp: 0.05, k: 6, fin: 0.10 },
  fins: {
    dorsal: { ...HALFIN, base: [0.105, 0.915], n: 96, rows: [[0, 0.018, 66], [0.12, 0.034, 62], [0.35, 0.062, 60], [0.49, 0.092, 58], [0.56, 0.088, 56], [0.75, 0.05, 50], [1, 0.014, 34]], res: 1024, paint: halCloud(60) },
    anal: { ...HALFIN, base: [0.285, 0.915], n: 74, rows: [[0, 0.02, -66], [0.12, 0.045, -62], [0.32, 0.092, -59], [0.42, 0.088, -57], [0.68, 0.05, -50], [1, 0.014, -34]], res: 1024, paint: halCloud(50) },
    caudal: { n: 20, rows: [[0, 0.172, 33], [0.12, 0.158, 25], [0.32, 0.126, 13], [0.5, 0.114, 0], [0.68, 0.126, -13], [0.88, 0.158, -25], [1, 0.172, -33]], color: ['#40351f', '#463b25', '#332a1a'], alpha: [1, 1], thin: 0, notch: [0, 0.012], edge: ['#8a7d5c', 24], rayTone: 0.75, paint: halCloud(26) },
    pectoral: { at: [0.248, -0.012], span: 0.026, baseAngle: -72, tuck: 0.56, n: 14, out: 27, rows: [[0, 0.160, 16], [0.3, 0.154, 6], [0.7, 0.118, -8], [1, 0.078, -26]], color: ['#30271a', '#453a25', '#5c5138'], alpha: [1, 1], thin: 0, notch: [0, 0.04], res: 384 },
    pelvic: { at: [0.232, -0.140], span: 0.018, baseAngle: -14, n: 6, out: 8, rows: [[0, 0.06, -44], [1, 0.026, -18]], color: ['#463b25', '#574b31'], alpha: [0.95, 1], thin: 0.04, res: 256 },
  },
  paint: p => (EYED > 0 ? halUp : halDown)(p), paintOther: p => (EYED > 0 ? halDown : halUp)(p),
};

// Told by: bony diamonds along back and flank, four whiskers ahead of a vacuum-hose mouth, shark tail, dorsal set far back.
const ST_P = [[0, -0.012, -0.018, 0], [0.012, 0.000, -0.028, 0.018], [0.05, 0.018, -0.040, 0.034], [0.11, 0.043, -0.055, 0.050], [0.2, 0.066, -0.075, 0.064], [0.32, 0.076, -0.088, 0.070], [0.5, 0.069, -0.080, 0.061], [0.68, 0.052, -0.058, 0.044], [0.82, 0.036, -0.036, 0.028], [0.92, 0.022, -0.020, 0.017], [1, 0.018, -0.009, 0.011]];
const stLat = [[0.215, 0.010], [0.35, 0.010], [0.6, 0.005], [0.85, 0.002], [1, 0.003]];
const lerpRows = (rows, k) => t => { let i = 0; while (i < rows.length - 2 && t > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); return a[k] + (b[k] - a[k]) * u; };
const stLatY = lerpRows(stLat, 1), stBot = lerpRows(ST_P, 2);
const ST_N = 38, stRnd = i => { const x = Math.sin(i * 127.1 + 3) * 43758.5; return x - Math.floor(x) - 0.5; }, stScute = i => { const q = i / (ST_N - 1), k = 1 + stRnd(i) * 0.22; return [0.236 + 0.715 * q + stRnd(i + 50) * 0.003, (0.0100 - 0.0014 * q) * (1 + stRnd(i + 90) * 0.12), (0.0165 - 0.0085 * q * q) * k]; };   // t, half length, half height
const white_sturgeon = {
  seed: 53,
  profile: ST_P, mid: [[0, -0.015], [0.1, -0.012], [0.25, -0.004], [1, 0.003]],
  roundTop: [[0, 1], [0.2, 1.12], [0.6, 1.15], [1, 1]], roundBot: [[0, 0.8], [0.15, 0.72], [0.4, 0.78], [0.8, 0.9], [1, 1]],
  displace: (t, v, { side, gauss, smooth }) => 0.005 * gauss(v - 0.46, 0.05) * smooth(0.2, 0.3, t) * (1 - smooth(0.85, 0.98, t)) + 0.004 * gauss(t - 0.09, 0.03) * gauss(v - 0.24, 0.1),   // the ridge the side scutes sit on; the brow
  gill: { t: 0.215, v: [0.22, 0.88], vc: 0.52, bulge: 0.03, lift: 0.005 },
  mouth: { line: [[0.104, -0.0535], [0.118, -0.050], [0.140, -0.052]], open: 0.42, rest: 0, lip: { h: 0.003, w: 0.006 }, dome: 0.004, throat: 0.04, deep: 0.02, inside: ['#e2b4a8', '#7e3e3a', '#1a0808'], tongue: 0 },
  eye: { t: 0.086, y: 0.010, r: 0.0082, iris: ['#d8cfa4', '#9a8a58', '#3c382c'], pupil: 0.46, metal: 0.4, socket: 0.2, face: 0.35, lid: '#2a2c2a' },
  headLines: { opercle: 1, pre: 0, maxilla: 0, cheek: 0.25, nostrilAt: [0.064, 0.0], nostril: 1.7, pores: 0.5, gillColor: '#4a1c1a' },
  scale: { kind: 'none' }, lateral: false, reliefDepth: 0.012, tailThin: 0.85, tailBase: 0.006,
  skin: { rough: 0.5, irid: 0.12, wet: 0.85, wetRough: 0.17, wetNormal: 0.45, speckle: 0.3, noise: 0.35, bump: 2.0, hue: 0.06 },
  swim: { style: 'subcarangiform', amp: 0.055, k: 6 },
  fins: {
    dorsal: { base: [0.775, 0.895], n: 34, rows: [[0, 0.04, 62], [0.08, 0.098, 52], [0.3, 0.074, 46], [0.7, 0.04, 36], [1, 0.022, 12]], color: ['#565c5a', '#646a67', '#7a7f7b'], alpha: [1, 1], thin: 0, notch: [0, 0.015], rayWidth: 0.12, rayTone: 0.8, edge: ['#a9aca6', 24] },
    anal: { base: [0.845, 0.915], n: 24, rows: [[0, 0.035, -66], [0.1, 0.086, -56], [0.4, 0.064, -48], [1, 0.02, -18]], color: ['#a9aca4', '#9a9d96', '#b5b7b0'], alpha: [1, 1], thin: 0, notch: [0, 0.015], rayWidth: 0.12, rayTone: 0.85 },
    caudal: { n: 40, bulge: 0.0, inset: 0.05, flex: 0, rip: [1, 0], rows: [[0, 0.300, 19, 19], [0.06, 0.275, 17, 17], [0.16, 0.222, 12, 11], [0.32, 0.152, 2, 4], [0.5, 0.118, -13, 0], [0.7, 0.125, -28, 4], [0.88, 0.165, -42, 6], [1, 0.165, -52, 8]], color: ['#5a605e', '#666c69', '#575d5b'], alpha: [1, 1], thin: 0, notch: [0, 0.015], rayWidth: 0.12, rayTone: 0.8, edge: ['#9ea29d', 20], cols: 80 },
    pectoral: { at: [0.232, -0.052], span: 0.036, baseAngle: -22, n: 32, spines: 1, spineR: 0.0042, spineColor: '#a8a99f', out: [52, 40], cup: 6, rows: [[0, 0.150, -14], [0.12, 0.152, -16], [0.45, 0.115, -20], [0.8, 0.07, -26], [1, 0.035, -34]], color: ['#7d827d', '#8a8f89', '#a5a8a1'], alpha: [1, 1], thin: 0, notch: [0, 0.015], rayWidth: 0.12, rayTone: 0.8, edge: ['#cfd0c8', 30] },
    pelvic: { at: [0.665, -0.052], span: 0.028, baseAngle: 6, n: 22, out: 26, rows: [[0, 0.078, -30], [0.3, 0.072, -26], [1, 0.024, -12]], color: ['#a3a69f', '#a9aca4', '#c2c4bc'], alpha: [1, 1], thin: 0, notch: [0, 0.015], rayWidth: 0.12, rayTone: 0.85, res: 384 },
  },
  extras: [
    { type: 'scutes', from: 0.232, to: 0.755, n: 12, y: 'top', single: true, sizes: [[0, 0.040], [0.25, 0.046], [0.7, 0.040], [1, 0.030]], high: 0.27, wide: 0.80 },
    { type: 'scutes', from: 0.262, to: 0.635, n: 10, y: t => stBot(t) * 0.86, sizes: [[0, 0.026], [0.5, 0.030], [1, 0.022]], high: 0.24, wide: 0.8 },
    { type: 'barbel', at: [0.058, -0.0395], len: 0.036, r: 0.0028, angle: -66, curl: 30, out: 8, color: '#c9bfae' }, { type: 'barbel', at: [0.060, -0.034], len: 0.040, r: 0.0028, angle: -64, curl: 30, out: 18, color: '#c9bfae' },
  ],
  // the backbone turns up into the long top lobe, as in a shark
  build({ skin, curve, hi, surf, V3, smooth }) {
    // the side scutes: upright bony diamonds, each with a keel, riding on the ridge
    for (const side of [1, -1]) for (let i = 0; i < ST_N; i += hi ? 1 : 2) {
      const [t, L, H] = stScute(i), f = surf(t, stLatY(t), side), N = f.n, T = V3(0, 0, 1).addScaledVector(N, -N.z).normalize(), U = V3().crossVectors(N, T), lift = 0.0048 * smooth(0.2, 0.3, t) * (1 - smooth(0.85, 0.98, t)) + 0.0002, m = hi ? 8 : 2, up = Math.sign(U.y) || 1;
      skin.grid(m, m, (a, b) => { const x = a + b - 1, y = a - b, d = 1 - Math.max(Math.abs(x + y), Math.abs(x - y)), h = H * (0.10 * Math.min(1, d * 4) + 0.20 * d + 0.16 * Math.exp(-y * y * 40) * Math.max(0, 1 - Math.abs(x - 0.25))), p = f.p.clone().addScaledVector(N, lift + h - 0.0006).addScaledVector(T, x * L).addScaledVector(U, y * H); return [p.x, p.y, p.z, t + x * L * 0.8, f.v - y * up * H * 4, null]; }, true);
    }
    const y = curve([[0, 0.002], [0.2, 0.006], [0.38, 0.030], [0.56, 0.066], [0.74, 0.106], [0.9, 0.142], [1, 0.166]]), T = curve([[0, 0.945], [0.2, 1.0], [0.38, 1.05], [0.56, 1.10], [0.74, 1.15], [0.9, 1.195], [1, 1.222]]);
    const h = curve([[0, 0.0170], [0.2, 0.0158], [0.5, 0.0105], [0.8, 0.0058], [1, 0.0006]]), w = curve([[0, 0.0125], [0.2, 0.0105], [0.5, 0.0066], [0.8, 0.0034], [1, 0.0004]]);
    skin.grid(hi ? 30 : 6, hi ? 20 : 6, (a, b) => { const c = b * Math.PI * 2, sl = Math.atan2(y(Math.min(1, a + 0.02)) - y(Math.max(0, a - 0.02)), T(Math.min(1, a + 0.02)) - T(Math.max(0, a - 0.02))), k = Math.cos(c) * h(a); return [Math.sin(c) * w(a), y(a) + k * Math.cos(sl), T(a) - k * Math.sin(sl), 0.70 + a * 0.2, b < 0.5 ? b * 2 : 2 - b * 2, null]; });
  },
  paint(p) {
    p.shade([[0, [[0, '#383e3a'], [0.3, '#4a504b'], [0.5, '#7b7e75'], [0.66, '#cfcec5'], [0.8, '#e4e1d8'], [1, '#efece4']]], [0.35, [[0, '#323833'], [0.28, '#454b45'], [0.46, '#6d7067'], [0.62, '#bab9ac'], [0.8, '#ebe9e1'], [1, '#f3f1ea']]], [1, [[0, '#363c37'], [0.3, '#4a504a'], [0.5, '#6b6e66'], [0.66, '#a5a7a0'], [0.8, '#c0c0b8'], [1, '#e0dfd7']]]]);
    p.shade([[0, '#060606'], [0.5, '#141414'], [1, '#141414']], { on: 'silver' });
    p.mottle(70, 0.04, ['#343a38', '#8b908a', '#6a675a'], { alpha: 0.18, v: [0, 0.6] });
    // sandpaper: star-shaped denticles between the scute rows
    const grit = gather(p, 2200, { t: [0.2, 0.99], v: [0.03, 0.8] }, (t, y, r) => [t, y, 0.0006 + r() * 0.0010])[0]; dots(p, grit, '#fff', { on: 'relief', alpha: 0.20, blur: 1.6, n: 6 }); dots(p, grit.slice(0, 700), '#2f3432', { alpha: 0.18, blur: 1, n: 6 });
    // the scutes are paler than the skin and sit in a pale band
    { const q = k => Array.from({ length: ST_N }, (_, i) => { const [t, L, H] = stScute(i); return [t, stLatY(t), L * k, H * k, 0, 0]; }); dots(p, q(1.15), '#2c312d', { alpha: 0.45, blur: 3, n: 4 }); dots(p, q(1), '#8f9387', { alpha: 0.85, blur: 1.5, n: 4 }); dots(p, q(0.5), '#b4b5a8', { alpha: 0.6, blur: 3, n: 4 }); }
    for (let i = 0; i < 12; i++) { const t = 0.232 + 0.523 * i / 11; p.patch([[t - 0.02, p.top(t) + 0.001], [t + 0.022, p.top(t) + 0.001], [t + 0.012, p.top(t) - 0.010], [t - 0.012, p.top(t) - 0.010]], '#83887f', { alpha: 0.3, blur: 8 }); }
    // skull plates: seams and radiating ridges
    for (const [c, w, d] of [[[[0.045, 0.012], [0.09, 0.03], [0.14, 0.036], [0.2, 0.040]], 0.0030, -0.7], [[[0.112, 0.038], [0.126, 0.018], [0.128, 0.0], [0.12, -0.02]], 0.0030, -0.7], [[[0.128, 0.004], [0.16, 0.008], [0.196, 0.006]], 0.0028, -0.6], [[[0.16, 0.055], [0.168, 0.036], [0.166, 0.01]], 0.0026, -0.5]]) p.crease(c, w, d, 0.30, '#20221f');
    for (let i = 0; i < 11; i++) { const a = -2.0 + i * 0.4; const L = 0.018 + p.r() * 0.014; p.crease([[0.160 + Math.cos(a) * 0.004, -0.014 + Math.sin(a) * 0.004], [0.160 + Math.cos(a) * L, -0.014 + Math.sin(a) * L]], 0.0018, 0.11, 0.02, '#20221f'); }
    dots(p, gather(p, 140, { t: [0.01, 0.19], v: [0.04, 0.6] }, (t, y, r) => [t, y, 0.001 + r() * 0.0012])[0], '#000', { on: 'relief', alpha: 0.16, blur: 1.6 });
    p.patch([[-0.01, -0.02], [0.06, -0.036], [0.1, -0.05], [0.16, -0.06], [0.1, -0.034], [0.04, -0.022]], '#e9ddd0', { alpha: 0.5, blur: 9 });
  },
};

export default { herring, atlantic_cod: cod, arctic_char, atlantic_salmon, wolffish, halibut, white_sturgeon };
