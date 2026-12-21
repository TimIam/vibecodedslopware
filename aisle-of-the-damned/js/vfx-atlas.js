// Aisle of the Damned VFX: the two texture atlases every effect is drawn from, painted in code at load
// (no image files). Three kinds of cell, told apart by CELLS / DCELLS (the per-cell defaults js/vfx-pool.js reads):
//   icons      white shapes with a dark outline, tinted flat (status icons, glows, flares)
//   painted    a grey VALUE painting (smoke, fire, splashes, bursts). The shader maps value to colour: dark to a cool
//              shade of the tint, middle to the tint, light to a hot highlight, so one cell has form in any colour
//   printed    full-colour things from the shop (receipts, coupons, price tags, a wet-floor sign), lit by the scene
//   SP  16x8 cells of 128 px; an id of BIG + n is a 256 px cell (2x2). DC  8x4 cells of 256 px, ground decals.
import * as THREE from 'three';

const TAU = Math.PI * 2;

export const BIG = 1000;
const B = n => BIG + 64 + n * 2;      // the n-th big cell: rows 4 and 5
export const SP = { glow: 0, dot: 1, flare: 2, ring: 3, smoke: B(1), streak: 5, star: 6, slash: 7,
  plus: 8, note: 9, leaf: 10, flake: 11, spiral: 12, skull: 13, shield: 14, paper: 15,
  coin: 16, drop: 17, bang: 18, mute: 19, fear: 20, shard: 21, arrow: 22, zzz: 23,
  smile: 24, crate: 25, can: 26, beam: 27, rays: 28, pct: 29, cross: 30, feather: 31,
  bubble: 32, claw: 33, flame: 34, chevron: 35, rope: 36, web: 37, sign: 38, heart: 39,
  sparkle: 40, bolt: 41, ring2: 42, hex: 43, stamp: 44, gear: 45, bag: 46, vine: 47,
  horn: 48, tag: 49, pallet: 50, goo: 51, puff: 52, line: 53, wisp: 54, chain: 55,
  slashK: 56, burst: B(0), spark: 58, fire1: B(3), glowK: 60, ringK: 61, pow: 62, fire3: B(4),
  smokeB: B(2), splash: B(5), cut: B(6), speech: B(7),
  // printed goods (rows 6 and 7)
  receipt: 96, coupon: 97, ptag: 98, badge: 99, canlabel: 100, crateface: 101, board: 102, wet: 103,
  letter: 104, slip: 105, clip: 106, calendar: 107, cookie: 108, donut: 109, jam: 110, milk: 111,
  barcode: 112, hook: 113, fist: 114, curl: 115, white: 116, hardhat: 117, clock: 118, sandwich: 119,
  steak: 120, lunch: 121, gavel: 122, confetti: 123, cleaver: 124, phone: 125, spatter: 126, snail: 127 };
export const SP_COLS = 16, SP_ROWS = 8;

export const DC = { disc: 0, ring: 1, shock: 2, rune: 3, vines: 4, frost: 5, crack: 6, cone: 7,
  spiral: 8, splat: 9, reticle: 10, hex: 11, scorch: 12, wave: 13, arrows: 14, mat: 15,
  splatB: 16, puddle: 17, jam: 18, gash: 19, dust: 20, ink: 21, mallet: 22, barcode: 23,
  cloth: 24, mildew: 25, stamp: 26, ledger: 27, shadow: 28, grind: 29, coupons: 30, tape: 31 };
export const DC_COLS = 8, DC_ROWS = 4;
// per-cell defaults: [painted (value to colour), how much of the fade is a paint-like dissolve, lit by the scene]
const WET = [1, 0.9, 0.9], PRINT = [0, 0, 1];
export const CELLS = { [SP.smoke]: [1, 1, 0.95], [SP.smokeB]: [1, 1, 0.95], [SP.burst]: [1, 0.5, 0], [SP.fire1]: [1, 1, 0], [SP.fire3]: [1, 1, 0], [SP.splash]: WET, [SP.cut]: [1, 0.8, 0], [SP.speech]: [0, 0, 0.25],
  [SP.goo]: [1, 0.3, 0.9], [SP.drop]: [1, 0, 0.85], [SP.shard]: [1, 0, 1], [SP.claw]: [1, 0.7, 0.2], [SP.leaf]: [1, 0, 1], [SP.curl]: [1, 0.8, 0.7], [SP.spatter]: WET, [SP.web]: [0, 0.4, 0.7], [SP.vine]: [0, 0, 0.8], [SP.rope]: [0, 0, 1], [SP.chain]: [0, 0, 1],
  [SP.paper]: PRINT, [SP.receipt]: PRINT, [SP.coupon]: PRINT, [SP.ptag]: PRINT, [SP.badge]: PRINT, [SP.canlabel]: PRINT, [SP.crateface]: PRINT, [SP.board]: PRINT, [SP.wet]: PRINT, [SP.letter]: PRINT, [SP.slip]: PRINT, [SP.clip]: PRINT, [SP.calendar]: PRINT,
  [SP.cookie]: PRINT, [SP.donut]: PRINT, [SP.jam]: PRINT, [SP.milk]: PRINT, [SP.hook]: PRINT, [SP.fist]: [0, 0, 0.3], [SP.steak]: PRINT, [SP.confetti]: PRINT, [SP.crate]: PRINT, [SP.can]: PRINT, [SP.pallet]: PRINT, [SP.cleaver]: PRINT, [SP.sandwich]: PRINT, [SP.lunch]: PRINT, [SP.hardhat]: PRINT, [SP.phone]: PRINT, [SP.gavel]: PRINT, [SP.coin]: [0, 0, 0.5], [SP.feather]: [0, 0, 0.6] };
export const DCELLS = { [DC.splat]: [1, 0.8, 1], [DC.splatB]: [1, 0.8, 1], [DC.puddle]: [1, 0.7, 0.9], [DC.jam]: [1, 0.6, 1], [DC.gash]: [1, 0.6, 1], [DC.dust]: [1, 1, 1], [DC.ink]: [1, 0.6, 1], [DC.mallet]: [1, 0.6, 1], [DC.mildew]: [1, 0.8, 1], [DC.crack]: [1, 0.5, 1], [DC.scorch]: [1, 0.8, 1],
  [DC.mat]: PRINT, [DC.cloth]: [0, 0.6, 1], [DC.tape]: [0, 0.4, 1], [DC.vines]: [0, 0.3, 0.8], [DC.grind]: [1, 0.8, 0.8], [DC.stamp]: [0, 0.6, 0.6], [DC.ledger]: [0, 0.5, 0], [DC.shock]: [0, 0.7, 0], [DC.frost]: [0, 0.6, 0.5] };

// deterministic pseudo-random for the painters (the art must not change between loads)
function prng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0), ((s >>> 8) & 0xffff) / 0x10000); }

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// value noise, -1..1, and three octaves of it: the brush the painted cells share
const NT = (() => { const r = prng(4242), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r() * 2 - 1; return a; })();
function noise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), n = (a, b) => NT[(a & 63) * 64 + (b & 63)]; return (n(ix, iy) * (1 - u) + n(ix + 1, iy) * u) * (1 - v) + (n(ix, iy + 1) * (1 - u) + n(ix + 1, iy + 1) * u) * v; }
const fbm = (x, y) => noise(x, y) * 0.58 + noise(x * 2.1 + 9, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 5) * 0.14;
// a round-lump relief: height of a pile of balls [x, y, r]; the value is the light on it from the upper left
function lumps(balls, soft = 1) {
  return (x, y) => {
    const wx = x + fbm(x * 3 + 3, y * 3) * 0.13 * soft, wy = y + fbm(x * 3, y * 3 + 7) * 0.13 * soft;
    // a soft maximum over the balls, so neighbouring lumps run into each other instead of meeting in a crease
    let W = 0, z = 0, nx = 0, ny = 0;
    for (const [a, b, r] of balls) { const dx = wx - a, dy = wy - b, q = r * r - dx * dx - dy * dy; if (q <= 0) continue; const h = Math.sqrt(q), w = q * q * q * 900 + 1e-6; W += w; z += h * w; nx += dx / r * w; ny += dy / r * w; }
    if (!W) return [0, 0];
    z /= W; nx /= W; ny /= W;
    const lit = clamp01((-nx * 0.55 - ny * 0.8) * 0.6 + 0.52);
    return [0.16 + lit * 0.72 + fbm(x * 7, y * 7) * 0.1, smooth(0, 0.16 * soft + 0.02, z)];
  };
}
// a glossy spill or splash: blobs [x, y, r] melted together, a dark rim, a wet highlight along the upper-left edges
function wet(blobs, body = 0.42, shine = 1) {
  return (x, y) => {
    let v = 0, gx = 0, gy = 0;
    for (const [a, b, r] of blobs) { const dx = x - a, dy = y - b, d = dx * dx + dy * dy + 1e-4, q = r * r / d; v += q; gx -= q / d * dx; gy -= q / d * dy; }
    if (v < 0.9) return [0, 0];
    const l = Math.hypot(gx, gy) || 1, edge = smooth(1.0, 1.9, v), t = (gx * 0.55 + gy * 0.83) / l;
    const rim = smooth(1.05, 1.25, v) * (1 - smooth(1.5, 2.4, v)), hi = rim * smooth(0.45, 0.95, t) * shine, lo = rim * smooth(0.2, 0.9, -t);
    const gloss = shine * smooth(0.35, 0.6, fbm(x * 2.4 + 2, y * 5 - x * 2)) * smooth(2.5, 5, v) * 0.3;
    return [0.2 + (body - 0.2) * edge + hi * 0.75 - lo * 0.16 + gloss + fbm(x * 5, y * 5) * 0.05, smooth(0.95, 1.06, v)];
  };
}

function sheet(S, NX, NY) {
  const cv = document.createElement('canvas'); cv.width = S * NX; cv.height = S * NY;
  const g = cv.getContext('2d');
  // draw into cell i with the origin at its middle, clipped to it (a big cell is painted at twice the scale)
  const cell = (i, fn) => {
    const big = i >= BIG; if (big) i -= BIG;
    const Z = big ? S * 2 : S;
    g.save(); g.translate((i % NX) * S + Z / 2, Math.floor(i / NX) * S + Z / 2);
    g.beginPath(); g.rect(-Z / 2 + 2, -Z / 2 + 2, Z - 4, Z - 4); g.clip();
    if (big) g.scale(2, 2);
    g.lineJoin = 'round'; g.lineCap = 'round';
    fn(); g.restore();
  };
  // paint cell i pixel by pixel: fn(x, y) with x, y in -1..1 (y down) gives [value, alpha], both 0..1
  const tmp = document.createElement('canvas');
  const pix = (i, fn) => {
    const big = i >= BIG; if (big) i -= BIG;
    const Z = big ? S * 2 : S; tmp.width = tmp.height = Z;
    const c = tmp.getContext('2d'), im = c.createImageData(Z, Z), d = im.data;
    for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) {
      const px = (x + 0.5) / Z * 2.1 - 1.05, py = (y + 0.5) / Z * 2.1 - 1.05, r = fn(px, py), o = (y * Z + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = clamp01(r[0]) * 255; d[o + 3] = clamp01(r[1]) * 255;
    }
    c.putImageData(im, 0, 0);
    g.drawImage(tmp, (i % NX) * S, Math.floor(i / NX) * S);
  };
  const rad = (r, stops, x = 0, y = 0) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, a, l = 255] of stops) gr.addColorStop(o, `rgba(${l},${l},${l},${a})`); return gr; };
  const lin = (x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); for (const [o, a, l = 255] of stops) gr.addColorStop(o, `rgba(${l},${l},${l},${a})`); return gr; };
  const K = 'rgba(30,22,34,0.96)';
  // outlined white shape: path() must begin its own path
  const icon = (path, lw = 7, fill = '#fff') => { g.lineWidth = lw; g.strokeStyle = K; path(); g.stroke(); g.fillStyle = fill; path(); g.fill();
    if (fill === '#fff') { g.save(); path(); g.clip(); const gr = g.createLinearGradient(-22, -34, 26, 40); gr.addColorStop(0, 'rgba(120,110,130,0)'); gr.addColorStop(0.5, 'rgba(120,110,140,0.12)'); gr.addColorStop(1, 'rgba(90,80,120,0.5)'); g.fillStyle = gr; g.fillRect(-70, -70, 140, 140); g.restore(); } };
  const stroke2 = (path, lw, under = 5) => { g.lineWidth = lw + under; g.strokeStyle = K; path(); g.stroke(); g.lineWidth = lw; g.strokeStyle = '#fff'; path(); g.stroke(); };
  const rr = (x, y, w, h, r) => { g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); };
  const poly = pts => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  const text = (s, px, y = 0, fill = '#fff', lw = 7) => { g.font = `900 ${px}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (lw) { g.lineWidth = lw; g.strokeStyle = K; g.strokeText(s, 0, y); } g.fillStyle = fill; g.fillText(s, 0, y); };
  return { cv, g, cell, pix, rad, lin, icon, stroke2, rr, poly, text, K };
}

function texOf(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  return t;
}

export function paintSprites() {
  const { cv, g, cell, pix, rad, lin, icon, stroke2, rr, poly, text, K } = sheet(128, SP_COLS, SP_ROWS);
  const R = 56, box = () => g.fillRect(-R - 4, -R - 4, 2 * R + 8, 2 * R + 8);
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const G = l => `rgb(${l},${l},${l})`;

  cell(SP.glow, () => { g.fillStyle = rad(R, [[0, 1], [0.18, 0.78], [0.45, 0.3], [0.75, 0.07], [1, 0]]); box(); });
  cell(SP.dot, () => { g.fillStyle = rad(R * 0.92, [[0, 1], [0.32, 1], [0.55, 0.42], [0.8, 0.1], [1, 0]]); box(); });
  cell(SP.flare, () => {
    g.globalCompositeOperation = 'lighter';
    for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); g.scale(1, 0.085); g.fillStyle = rad(R, [[0, 1], [0.35, 0.55], [1, 0]]); circ(0, 0, R); g.fill(); g.restore(); }
    for (const a of [Math.PI / 4, -Math.PI / 4]) { g.save(); g.rotate(a); g.scale(0.55, 0.05); g.fillStyle = rad(R, [[0, 0.7], [0.4, 0.3], [1, 0]]); circ(0, 0, R); g.fill(); g.restore(); }
    g.fillStyle = rad(R * 0.42, [[0, 1], [0.45, 0.45], [1, 0]]); box();
  });
  cell(SP.ring, () => { g.shadowColor = '#fff'; g.shadowBlur = 7; g.strokeStyle = '#fff'; g.lineWidth = 5; circ(0, 0, R * 0.82); g.stroke(); });
  cell(SP.streak, () => { g.save(); g.scale(0.15, 1); g.fillStyle = rad(R, [[0, 1], [0.3, 0.75], [0.7, 0.2], [1, 0]]); circ(0, 0, R); g.fill(); g.restore(); });
  cell(SP.star, () => icon(() => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * TAU / 10, r = k % 2 ? R * 0.4 : R * 0.88; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }));
  cell(SP.slash, () => {
    const A = R * 0.96;
    g.fillStyle = rad(A, [[0, 0], [0.5, 0], [0.74, 0.35], [0.9, 1], [0.97, 0.9], [1, 0]]); circ(0, 0, A); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; circ(0.36 * A, 0, 0.9 * A); g.fill();
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = lin(0, -A, 0, A, [[0, 1], [0.35, 0.95], [0.75, 0.4], [1, 0]]); box();
  });
  cell(SP.plus, () => icon(() => { g.beginPath(); rr(-R * 0.24, -R * 0.74, R * 0.48, R * 1.48, 9); rr(-R * 0.74, -R * 0.24, R * 1.48, R * 0.48, 9); }));
  cell(SP.note, () => icon(() => {
    g.beginPath(); g.ellipse(-R * 0.22, R * 0.48, R * 0.34, R * 0.25, -0.35, 0, TAU);
    g.moveTo(R * 0.04, R * 0.48); g.lineTo(R * 0.04, -R * 0.72); g.lineTo(R * 0.2, -R * 0.72); g.lineTo(R * 0.2, R * 0.48); g.closePath();
    g.moveTo(R * 0.2, -R * 0.74); g.bezierCurveTo(R * 0.34, -R * 0.42, R * 0.74, -R * 0.36, R * 0.56, R * 0.06); g.bezierCurveTo(R * 0.58, -R * 0.2, R * 0.38, -R * 0.24, R * 0.2, -R * 0.3); g.closePath();
  }, 6));
  cell(SP.flake, () => stroke2(() => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6, c = Math.cos(a), s = Math.sin(a); g.moveTo(0, 0); g.lineTo(c * R * 0.84, s * R * 0.84); for (const q of [0.45, 0.66]) { const bx = c * R * q, by = s * R * q; g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + 0.9) * R * 0.2, by + Math.sin(a + 0.9) * R * 0.2); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a - 0.9) * R * 0.2, by + Math.sin(a - 0.9) * R * 0.2); } } }, 4.5, 4));
  cell(SP.spiral, () => stroke2(() => { g.beginPath(); for (let k = 0; k <= 90; k++) { const t = k / 90, a = t * TAU * 2.6, r = R * 0.86 * t; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }, 7, 5));
  cell(SP.skull, () => {
    icon(() => { g.beginPath(); g.arc(0, -R * 0.14, R * 0.62, 0, TAU); rr(-R * 0.36, R * 0.22, R * 0.72, R * 0.5, 8); });
    g.fillStyle = K; circ(-R * 0.25, -R * 0.14, R * 0.18); g.fill(); circ(R * 0.25, -R * 0.14, R * 0.18); g.fill();
    poly([[0, R * 0.08], [-R * 0.09, R * 0.26], [R * 0.09, R * 0.26]]); g.fill();
    g.lineWidth = 3.5; g.strokeStyle = K; g.beginPath(); for (const x of [-0.16, 0, 0.16]) { g.moveTo(R * x, R * 0.46); g.lineTo(R * x, R * 0.7); } g.stroke();
  });
  cell(SP.shield, () => {
    const p = () => { g.beginPath(); g.moveTo(-R * 0.64, -R * 0.72); g.lineTo(R * 0.64, -R * 0.72); g.lineTo(R * 0.64, -R * 0.05); g.quadraticCurveTo(R * 0.6, R * 0.55, 0, R * 0.86); g.quadraticCurveTo(-R * 0.6, R * 0.55, -R * 0.64, -R * 0.05); g.closePath(); };
    icon(p); g.save(); p(); g.clip(); g.fillStyle = G(196); g.fillRect(-R * 0.1, -R, R * 0.2, 2 * R); g.fillRect(-R, -R * 0.36, 2 * R, R * 0.2); g.restore();
  });
  cell(SP.bang, () => icon(() => { g.beginPath(); g.moveTo(-R * 0.24, -R * 0.84); g.lineTo(R * 0.24, -R * 0.84); g.lineTo(R * 0.13, R * 0.26); g.lineTo(-R * 0.13, R * 0.26); g.closePath(); g.moveTo(R * 0.2, R * 0.64); g.arc(0, R * 0.64, R * 0.2, 0, TAU); }, 8));
  cell(SP.mute, () => {
    icon(() => { g.beginPath(); rr(-R * 0.78, -R * 0.62, R * 1.56, R * 1.0, 16); g.moveTo(-R * 0.3, R * 0.36); g.lineTo(-R * 0.46, R * 0.8); g.lineTo(R * 0.02, R * 0.36); g.closePath(); }, 7);
    g.strokeStyle = 'rgb(150,40,40)'; g.lineWidth = 11; g.beginPath(); g.moveTo(-R * 0.3, -R * 0.4); g.lineTo(R * 0.3, R * 0.14); g.moveTo(R * 0.3, -R * 0.4); g.lineTo(-R * 0.3, R * 0.14); g.stroke();
  });
  cell(SP.fear, () => {
    icon(() => { g.beginPath(); g.moveTo(-R * 0.6, R * 0.8); g.lineTo(-R * 0.6, -R * 0.2); g.bezierCurveTo(-R * 0.6, -R * 1.0, R * 0.6, -R * 1.0, R * 0.6, -R * 0.2); g.lineTo(R * 0.6, R * 0.8); g.lineTo(R * 0.3, R * 0.58); g.lineTo(0, R * 0.8); g.lineTo(-R * 0.3, R * 0.58); g.closePath(); }, 7);
    g.fillStyle = K; g.beginPath(); g.ellipse(-R * 0.24, -R * 0.3, R * 0.12, R * 0.18, 0, 0, TAU); g.ellipse(R * 0.24, -R * 0.3, R * 0.12, R * 0.18, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0, R * 0.18, R * 0.17, R * 0.26, 0, 0, TAU); g.fill();
  });
  cell(SP.arrow, () => icon(() => poly([[0, -R * 0.86], [R * 0.66, -R * 0.1], [R * 0.26, -R * 0.1], [R * 0.26, R * 0.8], [-R * 0.26, R * 0.8], [-R * 0.26, -R * 0.1], [-R * 0.66, -R * 0.1]]), 7));
  cell(SP.zzz, () => { g.save(); g.translate(-R * 0.26, R * 0.22); text('Z', R * 1.05); g.restore(); g.save(); g.translate(R * 0.42, -R * 0.42); text('z', R * 0.7, 0, '#fff', 6); g.restore(); });
  cell(SP.smile, () => { icon(() => circ(0, 0, R * 0.76), 7); g.fillStyle = K; circ(-R * 0.27, -R * 0.2, R * 0.1); g.fill(); circ(R * 0.27, -R * 0.2, R * 0.1); g.fill(); g.strokeStyle = K; g.lineWidth = 7; g.beginPath(); g.arc(0, R * 0.02, R * 0.44, 0.25, Math.PI - 0.25); g.stroke(); });
  cell(SP.beam, () => {
    g.fillStyle = lin(0, R, 0, -R, [[0, 1], [0.12, 0.9], [0.55, 0.42], [1, 0]]); box();
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = lin(-R, 0, R, 0, [[0, 0], [0.28, 0.14], [0.44, 0.7], [0.5, 1], [0.56, 0.7], [0.72, 0.14], [1, 0]]); box();
  });
  cell(SP.rays, () => { for (let k = 0; k < 14; k++) { g.rotate(TAU / 14); const w = R * (k % 2 ? 0.085 : 0.05), l = R * (k % 2 ? 1 : 0.72); g.fillStyle = rad(l, [[0, 0.95], [0.5, 0.4], [1, 0]]); poly([[0, 0], [l, -w], [l, w]]); g.fill(); } });
  cell(SP.pct, () => text('%', R * 1.5, R * 0.04));
  cell(SP.cross, () => { g.rotate(Math.PI / 4); icon(() => { g.beginPath(); rr(-R * 0.2, -R * 0.86, R * 0.4, R * 1.72, 8); rr(-R * 0.86, -R * 0.2, R * 1.72, R * 0.4, 8); }, 8); });
  cell(SP.feather, () => { g.rotate(0.6); icon(() => { g.beginPath(); g.moveTo(0, -R * 0.88); g.bezierCurveTo(R * 0.5, -R * 0.5, R * 0.42, R * 0.3, R * 0.06, R * 0.62); g.lineTo(R * 0.04, R * 0.9); g.lineTo(-R * 0.04, R * 0.9); g.lineTo(-R * 0.06, R * 0.62); g.bezierCurveTo(-R * 0.42, R * 0.3, -R * 0.5, -R * 0.5, 0, -R * 0.88); }, 5); g.strokeStyle = G(165); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -R * 0.7); g.lineTo(0, R * 0.6); for (let k = 0; k < 4; k++) { const y = -R * 0.4 + k * R * 0.25; g.moveTo(0, y); g.lineTo(R * 0.24, y - R * 0.14); g.moveTo(0, y); g.lineTo(-R * 0.24, y - R * 0.14); } g.stroke(); });
  cell(SP.bubble, () => { g.fillStyle = rad(R * 0.8, [[0, 0.04], [0.7, 0.16], [0.95, 0.5], [1, 0]]); circ(0, 0, R * 0.8); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; circ(0, 0, R * 0.78); g.stroke(); g.lineWidth = 7; g.beginPath(); g.arc(0, 0, R * 0.55, -2.5, -1.7); g.stroke(); });
  cell(SP.flame, () => { g.save(); g.beginPath(); g.moveTo(0, -R * 0.92); g.bezierCurveTo(R * 0.2, -R * 0.4, R * 0.72, -R * 0.1, R * 0.56, R * 0.4); g.bezierCurveTo(R * 0.44, R * 0.9, -R * 0.44, R * 0.9, -R * 0.56, R * 0.4); g.bezierCurveTo(-R * 0.7, 0, -R * 0.3, -R * 0.2, -R * 0.26, -R * 0.5); g.bezierCurveTo(-R * 0.1, -R * 0.4, -R * 0.06, -R * 0.6, 0, -R * 0.92); g.clip(); g.fillStyle = rad(R * 1.1, [[0, 1], [0.35, 0.92], [0.7, 0.55], [1, 0.15]], 0, R * 0.36); box(); g.restore(); });
  cell(SP.chevron, () => stroke2(() => { g.beginPath(); g.moveTo(-R * 0.6, R * 0.2); g.lineTo(0, -R * 0.4); g.lineTo(R * 0.6, R * 0.2); g.moveTo(-R * 0.6, R * 0.66); g.lineTo(0, R * 0.06); g.lineTo(R * 0.6, R * 0.66); }, 10, 5));
  cell(SP.rope, () => { g.save(); g.beginPath(); g.rect(-R * 0.24, -R - 4, R * 0.48, 2 * R + 8); g.clip(); g.fillStyle = G(236); box(); g.strokeStyle = G(128); g.lineWidth = 5; g.beginPath(); for (let y = -R - 16; y < R + 16; y += 13) { g.moveTo(-R * 0.3, y); g.lineTo(R * 0.3, y + 13); } g.stroke(); g.restore(); g.strokeStyle = K; g.lineWidth = 3; g.beginPath(); g.moveTo(-R * 0.24, -R - 4); g.lineTo(-R * 0.24, R + 4); g.moveTo(R * 0.24, -R - 4); g.lineTo(R * 0.24, R + 4); g.stroke(); });
  cell(SP.chain, () => { g.strokeStyle = K; g.lineWidth = 12; for (let k = -2; k <= 2; k++) { g.beginPath(); g.ellipse(0, k * R * 0.42, k % 2 ? R * 0.1 : R * 0.2, R * 0.27, 0, 0, TAU); g.stroke(); } g.strokeStyle = '#fff'; g.lineWidth = 6; for (let k = -2; k <= 2; k++) { g.beginPath(); g.ellipse(0, k * R * 0.42, k % 2 ? R * 0.1 : R * 0.2, R * 0.27, 0, 0, TAU); g.stroke(); } });
  cell(SP.web, () => { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 3; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * TAU / 8; g.moveTo(0, 0); g.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9); } g.stroke(); for (const q of [0.3, 0.56, 0.82]) { g.beginPath(); for (let k = 0; k <= 8; k++) { const a = k * TAU / 8, a2 = a - TAU / 16; if (k) g.quadraticCurveTo(Math.cos(a2) * R * q * 0.82, Math.sin(a2) * R * q * 0.82, Math.cos(a) * R * q, Math.sin(a) * R * q); else g.moveTo(R * q, 0); } g.stroke(); } });
  cell(SP.sign, () => { icon(() => poly([[-R * 0.56, R * 0.84], [R * 0.56, R * 0.84], [R * 0.24, -R * 0.84], [-R * 0.24, -R * 0.84]]), 7); g.fillStyle = K; poly([[-R * 0.07, -R * 0.42], [R * 0.07, -R * 0.42], [R * 0.045, R * 0.2], [-R * 0.045, R * 0.2]]); g.fill(); circ(0, R * 0.42, R * 0.08); g.fill(); g.fillRect(-R * 0.4, R * 0.62, R * 0.8, R * 0.07); });
  cell(SP.heart, () => icon(() => { g.beginPath(); g.moveTo(0, R * 0.78); g.bezierCurveTo(-R * 1.1, R * 0.05, -R * 0.62, -R * 0.92, 0, -R * 0.34); g.bezierCurveTo(R * 0.62, -R * 0.92, R * 1.1, R * 0.05, 0, R * 0.78); }, 7));
  cell(SP.sparkle, () => { g.fillStyle = rad(R * 0.9, [[0, 1], [0.5, 0.95], [1, 0.5]]); g.beginPath(); const q = R * 0.1; g.moveTo(0, -R * 0.92); g.quadraticCurveTo(q, -q, R * 0.92, 0); g.quadraticCurveTo(q, q, 0, R * 0.92); g.quadraticCurveTo(-q, q, -R * 0.92, 0); g.quadraticCurveTo(-q, -q, 0, -R * 0.92); g.fill(); g.fillStyle = rad(R * 0.36, [[0, 0.9], [1, 0]]); box(); });
  cell(SP.bolt, () => icon(() => poly([[R * 0.16, -R * 0.9], [-R * 0.46, R * 0.06], [-R * 0.06, R * 0.06], [-R * 0.22, R * 0.9], [R * 0.46, -R * 0.14], [R * 0.06, -R * 0.14]]), 6));
  cell(SP.ring2, () => { g.fillStyle = rad(R, [[0, 0], [0.5, 0], [0.68, 0.55], [0.8, 1], [0.9, 0.55], [1, 0]]); box(); });
  cell(SP.hex, () => { const p = r => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }; g.fillStyle = 'rgba(255,255,255,0.14)'; p(R * 0.84); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; p(R * 0.84); g.stroke(); g.lineWidth = 2.5; p(R * 0.56); g.stroke(); });
  cell(SP.stamp, () => { g.rotate(-0.22); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); rr(-R * 0.84, -R * 0.44, R * 1.68, R * 0.88, 8); g.stroke(); g.lineWidth = 2.5; g.beginPath(); rr(-R * 0.72, -R * 0.33, R * 1.44, R * 0.66, 4); g.stroke(); g.font = `900 ${R * 0.4}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('PAST', 0, -R * 0.13); g.fillText('DUE', 0, R * 0.17); });
  cell(SP.gear, () => { icon(() => { g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * TAU / 16, r = (k % 2 ? R * 0.58 : R * 0.82); g.lineTo(Math.cos(a - 0.1) * r, Math.sin(a - 0.1) * r); g.lineTo(Math.cos(a + 0.1) * r, Math.sin(a + 0.1) * r); } g.closePath(); }, 6); g.fillStyle = K; circ(0, 0, R * 0.24); g.fill(); });
  cell(SP.bag, () => { icon(() => { g.beginPath(); g.moveTo(-R * 0.2, -R * 0.42); g.lineTo(-R * 0.36, -R * 0.8); g.lineTo(R * 0.36, -R * 0.8); g.lineTo(R * 0.2, -R * 0.42); g.bezierCurveTo(R * 0.95, R * 0.1, R * 0.8, R * 0.84, 0, R * 0.84); g.bezierCurveTo(-R * 0.8, R * 0.84, -R * 0.95, R * 0.1, -R * 0.2, -R * 0.42); }, 7); g.strokeStyle = G(120); g.lineWidth = 6; g.beginPath(); g.moveTo(-R * 0.24, -R * 0.42); g.lineTo(R * 0.24, -R * 0.42); g.stroke(); text('$', R * 0.8, R * 0.26, G(110), 0); });
  cell(SP.vine, () => { stroke2(() => { g.beginPath(); g.moveTo(0, R * 0.9); g.bezierCurveTo(R * 0.6, R * 0.5, -R * 0.6, R * 0.1, 0, -R * 0.3); g.bezierCurveTo(R * 0.36, -R * 0.5, R * 0.3, -R * 0.84, -R * 0.04, -R * 0.78); }, 8, 5); for (const [x, y, a] of [[R * 0.26, R * 0.5, 0.9], [-R * 0.3, R * 0.14, -1], [R * 0.24, -R * 0.42, 0.8]]) { g.save(); g.translate(x, y); g.rotate(a); icon(() => { g.beginPath(); g.ellipse(R * 0.18, 0, R * 0.22, R * 0.11, 0, 0, TAU); }, 4); g.restore(); } });
  cell(SP.horn, () => { icon(() => poly([[-R * 0.8, -R * 0.16], [-R * 0.36, -R * 0.2], [R * 0.3, -R * 0.62], [R * 0.3, R * 0.62], [-R * 0.36, R * 0.2], [-R * 0.8, R * 0.16]]), 7); g.strokeStyle = '#fff'; g.lineWidth = 6; for (const q of [0.22, 0.44]) { g.beginPath(); g.arc(R * 0.3, 0, R * (0.3 + q), -0.7, 0.7); g.stroke(); } });
  cell(SP.tag, () => { g.rotate(-0.5); icon(() => poly([[-R * 0.8, 0], [-R * 0.42, -R * 0.42], [R * 0.74, -R * 0.42], [R * 0.74, R * 0.42], [-R * 0.42, R * 0.42]]), 7); g.fillStyle = K; circ(-R * 0.44, 0, R * 0.1); g.fill(); g.strokeStyle = G(130); g.lineWidth = 5; g.beginPath(); g.moveTo(-R * 0.14, -R * 0.14); g.lineTo(R * 0.52, -R * 0.14); g.moveTo(-R * 0.14, R * 0.12); g.lineTo(R * 0.3, R * 0.12); g.stroke(); });
  cell(SP.puff, () => icon(() => { g.beginPath(); for (const [x, y, q] of [[-0.42, 0.14, 0.34], [-0.1, -0.22, 0.42], [0.36, -0.04, 0.38], [0.12, 0.3, 0.36], [-0.2, 0.34, 0.3]]) { g.moveTo(R * (x + q), R * y); g.arc(R * x, R * y, R * q, 0, TAU); } }, 6));
  cell(SP.line, () => { g.fillStyle = lin(-R, 0, R, 0, [[0, 0], [0.25, 1], [0.75, 1], [1, 0]]); g.fillRect(-R, -3.5, 2 * R, 7); });
  cell(SP.wisp, () => { g.save(); g.beginPath(); g.moveTo(0, -R * 0.9); g.bezierCurveTo(R * 0.5, -R * 0.3, -R * 0.1, R * 0.1, R * 0.34, R * 0.5); g.bezierCurveTo(R * 0.4, R * 0.94, -R * 0.5, R * 0.94, -R * 0.42, R * 0.4); g.bezierCurveTo(-R * 0.5, -R * 0.1, -R * 0.1, -R * 0.3, 0, -R * 0.9); g.clip(); g.fillStyle = rad(R, [[0, 1], [0.4, 0.8], [1, 0.1]], 0, R * 0.4); box(); g.restore(); });
  // ---- the impact kit: dark-rimmed shapes that read on any ground
  cell(SP.slashK, () => {   // a thick solid crescent: the ink under a slash and the body of a heavy one
    const A = R * 0.98;
    g.fillStyle = rad(A, [[0, 0], [0.42, 0], [0.6, 0.85], [0.9, 1], [0.985, 1], [1, 0]]); circ(0, 0, A); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; circ(0.42 * A, 0, 0.9 * A); g.fill();
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = lin(0, -A, 0, A, [[0, 1], [0.45, 1], [0.8, 0.55], [1, 0]]); box();
  });
  cell(SP.spark, () => {    // a streak with a dark fringe
    g.save(); g.scale(0.2, 1); g.fillStyle = rad(R, [[0, 0.75, 20], [0.55, 0.6, 20], [0.85, 0.25, 20], [1, 0, 20]]); circ(0, 0, R); g.fill(); g.restore();
    g.save(); g.scale(0.1, 0.9); g.fillStyle = rad(R, [[0, 1], [0.45, 1], [0.8, 0.5], [1, 0]]); circ(0, 0, R); g.fill(); g.restore();
  });
  cell(SP.glowK, () => { g.fillStyle = rad(R, [[0, 1], [0.2, 0.9], [0.4, 0.6, 190], [0.66, 0.42, 30], [0.86, 0.16, 20], [1, 0, 20]]); box(); });   // a burst of light with ink at its edge
  cell(SP.ringK, () => {    // a ring with ink on both sides
    g.strokeStyle = 'rgba(24,20,30,0.8)'; g.lineWidth = 15; circ(0, 0, R * 0.8); g.stroke();
    g.shadowColor = '#fff'; g.shadowBlur = 3; g.strokeStyle = '#fff'; g.lineWidth = 7; circ(0, 0, R * 0.8); g.stroke();
  });
  // ---------------------------------------------------------------- painted cells (value paintings; the shader colours them)
  const ring = (n, d, r, seed, jit = 0.3) => { const q = prng(seed), a = []; for (let k = 0; k < n; k++) { const t = (k + q() * 0.6) * TAU / n, e = d * (1 - q() * jit); a.push([Math.cos(t) * e, Math.sin(t) * e, r * (0.75 + q() * 0.5)]); } return a; };
  pix(SP.smoke, lumps([[0, 0.05, 0.5], ...ring(7, 0.5, 0.33, 11), ...ring(5, 0.24, 0.4, 19)]));
  pix(SP.smokeB, lumps([[0.05, 0.1, 0.42], ...ring(9, 0.58, 0.25, 37, 0.45), ...ring(4, 0.3, 0.36, 71)], 1.3));
  // the hit star: a torn, uneven burst, white heart, a body in the tint and a dark ragged edge
  { const r = prng(23), sp = []; for (let k = 0; k < 13; k++) sp.push([(k + (r() - 0.5) * 0.55) * TAU / 13, 0.5 + (k % 2 ? 0.1 : 0.42) * (0.75 + r() * 0.35), 0.075 + r() * 0.07]);
    pix(SP.burst, (x, y) => {
      const d = Math.hypot(x, y), a = Math.atan2(y, x); let R = 0.36 + 0.03 * Math.sin(a * 5);
      for (const [t, l, w] of sp) { let q = Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))); const u = q * Math.max(d, 0.3) / w; if (u < 1) R = Math.max(R, 0.34 + (l - 0.34) * (1 - Math.pow(u, 0.8))); }
      const e = R - d + fbm(x * 8, y * 8) * 0.012; if (e < 0) return [0.08, 0];
      const k = d / R; return [e < 0.045 ? 0.1 + e * 3 : 1.05 - Math.pow(k, 1.5) * 0.62 + fbm(a * 3, d * 9) * 0.12, smooth(0, 0.02, e)];
    }); }
  // fire: licking tongues, hot low in the middle, torn at the tips
  const fire = (id, seed, lean) => pix(id, (x, y) => {
    const h = (1 - y) / 2, w = 0.62 * Math.pow(Math.max(0, 1 - h), 0.55) * Math.min(1, 0.45 + h * 2.4), n = fbm(x * 2.6 + seed, y * 2.1 + seed * 2);
    const cx = lean * h * h * 0.5 + n * 0.34 * h, d = Math.abs(x - cx) / Math.max(0.02, w) + Math.max(0, (y - 0.72) * 2.2) + Math.max(0, h - 0.62) * (0.9 + fbm(x * 6 + seed, 3) * 1.6), t = 1 - d;
    if (t <= 0) return [0, 0];
    const core = clamp01(1.25 - Math.hypot((x - cx) / 0.5, (y - 0.36) / 0.72));
    return [0.2 + t * 0.4 + core * 0.55 + fbm(x * 5, y * 4 + seed) * 0.16, smooth(0, 0.2, t)];
  });
  fire(SP.fire1, 3, 0.4); fire(SP.fire3, 29, -0.35);
  // a splash seen from above and a little to the side: a wet body throwing drops
  { const r = prng(61), b = [[0, 0, 0.24], [0.12, 0.08, 0.16], [-0.12, 0.05, 0.17]]; for (let k = 0; k < 11; k++) { const a = (k + r() * 0.7) * TAU / 11, l = 0.42 + r() * 0.4; for (let q = 1; q <= 5; q++) { const u = q / 5; b.push([Math.cos(a) * l * u, Math.sin(a) * l * u, 0.085 * (1 - u) + 0.022 + (q === 5 ? 0.035 + r() * 0.03 : 0)]); } } pix(SP.splash, wet(b, 0.46)); }
  // a cut: a lens-shaped gash of light with a dark lip
  pix(SP.cut, (x, y) => { const w = 0.17 * Math.pow(Math.max(0, 1 - y * y), 1.6) * (1 + fbm(3, y * 7) * 0.35), c = 0.1 * (y * y - 0.4), e = 1 - Math.abs(x - c) / Math.max(0.004, w); if (e < 0) return [0, 0]; return [e < 0.28 ? 0.06 + e * 0.6 : 0.45 + e * 0.6, smooth(0, 0.12, e)]; });
  pix(SP.goo, wet([[0, 0, 0.42], [0.24, 0.14, 0.24], [-0.26, 0.1, 0.24], [0.05, -0.26, 0.24], [-0.1, 0.34, 0.16]], 0.5, 1.2));
  pix(SP.drop, wet([[0, 0.22, 0.4], [0, -0.12, 0.2], [0, -0.38, 0.1], [0, -0.58, 0.045]], 0.5, 1.2));
  pix(SP.spatter, wet([[0, 0.5, 0.16], [0.02, 0.2, 0.1], [0, -0.05, 0.07], [0.01, -0.3, 0.045], [0, -0.55, 0.03], [0.22, 0.32, 0.06], [-0.2, 0.05, 0.05], [0.16, -0.3, 0.035]], 0.48, 1.1));
  // three claw gouges: dark lips, a hot groove
  pix(SP.claw, (x, y) => { let v = 0, al = 0; for (const k of [-1, 0, 1]) { const c = k * 0.4 + 0.18 * y + 0.08 * y * y, w = 0.115 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y + k * 0.05), 2.2)), 0.9) * (1 + fbm(k * 5, y * 6) * 0.4), e = 1 - Math.abs(x - c) / Math.max(0.004, w); if (e > 0) { al = Math.max(al, smooth(0, 0.15, e)); v = Math.max(v, e < 0.3 ? 0.08 + e * 0.8 : 0.42 + e * 0.62); } } return [v, al]; });
  pix(SP.curl, (x, y) => { // a curl of steam
    const u = (1 - y) / 2, c = 0.3 * Math.sin(u * 5.2 + 0.4) * (0.3 + u), w = 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.04)) * (1 - u * 0.35), d = Math.abs(x - c) / Math.max(0.01, w), t = 1 - d; return t <= 0 ? [0, 0] : [0.5 + 0.4 * t * (x < c ? 1 : 0.7), smooth(0, 0.7, t) * 0.9]; });
  cell(SP.shard, () => { const f = (p, l) => { g.fillStyle = `rgb(${l},${l},${l})`; poly(p); g.fill(); }; const o = [[-R * 0.24, -R * 0.84], [R * 0.68, R * 0.04], [R * 0.12, R * 0.8], [-R * 0.6, R * 0.3]]; g.strokeStyle = K; g.lineWidth = 7; poly(o); g.stroke(); f(o, 128); f([o[0], [R * 0.06, R * 0.02], o[3]], 214); f([o[0], o[1], [R * 0.06, R * 0.02]], 160); f([o[2], [R * 0.06, R * 0.02], o[1]], 66); });
  cell(SP.leaf, () => { g.rotate(0.5); const p = () => { g.beginPath(); g.moveTo(0, -R * 0.86); g.bezierCurveTo(R * 0.76, -R * 0.38, R * 0.6, R * 0.5, 0, R * 0.84); g.bezierCurveTo(-R * 0.6, R * 0.5, -R * 0.76, -R * 0.38, 0, -R * 0.86); }; g.strokeStyle = G(30); g.lineWidth = 6; p(); g.stroke(); g.fillStyle = G(120); p(); g.fill(); g.save(); p(); g.clip(); g.fillStyle = G(176); g.fillRect(-R, -R, R, 2 * R); g.strokeStyle = G(78); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -R); g.lineTo(0, R); for (let k = -2; k < 3; k++) { g.moveTo(0, k * 16 + 8); g.lineTo(R * 0.5, k * 16 - 8); g.moveTo(0, k * 16 + 8); g.lineTo(-R * 0.5, k * 16 - 8); } g.stroke(); g.restore(); });
  cell(SP.coin, () => { icon(() => circ(0, 0, R * 0.78), 7); g.strokeStyle = 'rgb(150,120,110)'; g.lineWidth = 5; circ(0, 0, R * 0.58); g.stroke(); text('$', R * 0.95, R * 0.04, 'rgb(120,86,70)', 0); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R * 0.68, 3.5, 4.9); g.stroke(); });
  cell(SP.pow, () => { const r = prng(41); for (let k = 0; k < 11; k++) { g.save(); g.rotate(k * TAU / 11 + (r() - 0.5) * 0.36); const l0 = R * (0.34 + r() * 0.16), l1 = R * (0.7 + r() * 0.28), w = R * (0.05 + r() * 0.06); icon(() => poly([[l0, -w * 0.4], [l0 + (l1 - l0) * 0.3, -w], [l1, 0], [l0 + (l1 - l0) * 0.3, w], [l0, w * 0.4]]), 5); g.restore(); } });

  // ---------------------------------------------------------------- printed goods, in their own colours
  const FNT = (px, w = 900) => { g.font = `${w} ${px}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };
  // a printed shape: dark edge, flat colour, then painted light (warm upper left, cool lower right)
  const pr = (path, fill, lw = 6, inside) => {
    g.lineWidth = lw; g.strokeStyle = K; path(); g.stroke(); g.fillStyle = fill; path(); g.fill(); g.save(); path(); g.clip(); if (inside) inside();
    const q = g.createLinearGradient(-R * 0.6, -R * 0.8, R * 0.6, R * 0.8); q.addColorStop(0, 'rgba(255,248,214,0.34)'); q.addColorStop(0.45, 'rgba(255,248,214,0)'); q.addColorStop(1, 'rgba(40,24,80,0.34)'); g.fillStyle = q; g.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4); g.restore();
  };
  const say = (s, px, x, y, c, w = 900) => { FNT(px, w); g.fillStyle = c; g.fillText(s, x, y, s.length * px * 0.47); };
  const lines = (x0, x1, y0, dy, n, c, lw = 3, seed = 7) => { const r = prng(seed); g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'butt'; g.beginPath(); for (let k = 0; k < n; k++) { const e = x0 + (x1 - x0) * (0.55 + r() * 0.25); g.moveTo(x0, y0 + k * dy); g.lineTo(e, y0 + k * dy); g.moveTo(x1 - 12, y0 + k * dy); g.lineTo(x1, y0 + k * dy); } g.stroke(); g.lineCap = 'round'; };
  const bars = (x0, x1, y0, y1, c, seed = 3) => { const r = prng(seed); g.fillStyle = c; for (let x = x0; x < x1;) { const w = 1.5 + Math.floor(r() * 3) * 1.4; g.fillRect(x, y0, Math.min(w, x1 - x), y1 - y0); x += w + 1.5 + r() * 3; } };
  const box2 = (w, h, q = 5) => () => { g.beginPath(); rr(-w, -h, 2 * w, 2 * h, q); };
  const torn = (w, h, seed) => () => { const r = prng(seed); g.beginPath(); g.moveTo(-w, -h); for (let x = -w; x <= w; x += 7) g.lineTo(x, -h + (Math.round((x + w) / 7) % 2 ? 5 : 0)); g.lineTo(w, h); for (let x = w; x >= -w; x -= 7) g.lineTo(x, h - (Math.round((x + w) / 7) % 2 ? 6 : r() * 2)); g.closePath(); };
  cell(SP.paper, () => { g.rotate(-0.12); pr(() => poly([[-R * 0.54, -R * 0.74], [R * 0.28, -R * 0.74], [R * 0.54, -R * 0.48], [R * 0.54, R * 0.74], [-R * 0.54, R * 0.74]]), '#fffaf0', 5, () => { lines(-R * 0.38, R * 0.38, -R * 0.34, 12, 6, '#7f7a96', 3.4); g.fillStyle = '#d8cfc4'; poly([[R * 0.28, -R * 0.74], [R * 0.54, -R * 0.48], [R * 0.28, -R * 0.48]]); g.fill(); }); });
  cell(SP.receipt, () => { g.rotate(0.06); pr(torn(R * 0.42, R * 0.92, 5), '#fffdf2', 5, () => { say('RECEIPT', 17, 0, -R * 0.7, '#2c2740'); lines(-R * 0.33, R * 0.33, -R * 0.48, 9, 7, '#565070', 3); g.strokeStyle = '#2c2740'; g.lineWidth = 3; g.beginPath(); g.moveTo(-R * 0.33, R * 0.3); g.lineTo(R * 0.33, R * 0.3); g.stroke(); say('$$$', 18, R * 0.12, R * 0.44, '#c92f3c'); bars(-R * 0.3, R * 0.3, R * 0.58, R * 0.78, '#2c2740'); }); });
  cell(SP.coupon, () => { g.rotate(-0.1); pr(box2(R * 0.88, R * 0.5, 6), '#ffd23a', 6, () => { g.fillStyle = '#e2354a'; g.fillRect(-R, -R, R * 0.5, 2 * R); say('OFF', 22, R * 0.2, R * 0.24, '#7a1f5e'); say('50%', 34, R * 0.2, -R * 0.12, '#7a1f5e'); g.fillStyle = '#fff2c0'; circ(-R * 0.74, 0, 8); g.fill(); g.setLineDash([7, 6]); g.strokeStyle = '#7a1f5e'; g.lineWidth = 3; g.beginPath(); rr(-R * 0.79, -R * 0.41, R * 1.58, R * 0.82, 4); g.stroke(); g.setLineDash([]); }); });
  cell(SP.ptag, () => { g.rotate(-0.35); pr(() => poly([[-R * 0.88, 0], [-R * 0.5, -R * 0.46], [R * 0.82, -R * 0.46], [R * 0.82, R * 0.46], [-R * 0.5, R * 0.46]]), '#fff4d2', 6, () => { g.fillStyle = '#e63a46'; g.fillRect(-R * 0.36, -R * 0.46, R * 1.3, R * 0.22); say('$9.99', 27, R * 0.2, R * 0.1, '#2a2440'); }); g.fillStyle = K; circ(-R * 0.52, 0, 6); g.fill(); g.strokeStyle = '#b98a4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(-R * 0.52, 0); g.quadraticCurveTo(-R * 0.9, -R * 0.2, -R * 0.96, -R * 0.6); g.stroke(); });
  cell(SP.badge, () => { pr(box2(R * 0.84, R * 0.52, 9), '#fffaf0', 7, () => { g.fillStyle = '#f0a51e'; g.fillRect(-R, -R * 0.52, 2 * R, R * 0.42); say('HELLO', 19, 0, -R * 0.29, '#fff8e0'); g.strokeStyle = '#27335c'; g.lineWidth = 5; g.beginPath(); g.moveTo(-R * 0.5, R * 0.26); g.bezierCurveTo(-R * 0.3, -R * 0.1, -R * 0.2, R * 0.5, 0, R * 0.16); g.bezierCurveTo(R * 0.2, -R * 0.05, R * 0.2, R * 0.46, R * 0.52, R * 0.18); g.stroke(); }); });
  // two that wrap solids: a can's paper label and a crate's planks (they fill their cells edge to edge)
  cell(SP.canlabel, () => { g.fillStyle = '#d8343f'; g.fillRect(-64, -64, 128, 128); g.fillStyle = '#fff3d8'; g.fillRect(-64, -64, 128, 14); g.fillRect(-64, 50, 128, 14); g.fillStyle = '#ffd25a'; circ(-18, 0, 27); g.fill(); g.fillStyle = '#5aa63c'; g.beginPath(); g.ellipse(-18, -4, 9, 18, 0.5, 0, TAU); g.fill(); say('BEANS', 24, 32, 2, '#fff3d8'); });
  cell(SP.crateface, () => { const r = prng(77); for (let k = 0; k < 4; k++) { const l = 150 + r() * 34; g.fillStyle = `rgb(${l + 26},${l * 0.78 | 0},${l * 0.46 | 0})`; g.fillRect(-64, -64 + k * 32, 128, 32); g.strokeStyle = 'rgba(70,36,20,0.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-64, -64 + k * 32); g.lineTo(64, -64 + k * 32); g.stroke(); g.strokeStyle = 'rgba(90,50,26,0.35)'; g.lineWidth = 1.6; for (let q = 0; q < 3; q++) { const y = -58 + k * 32 + r() * 22; g.beginPath(); g.moveTo(-60, y); g.bezierCurveTo(-20, y + r() * 6 - 3, 20, y + r() * 6 - 3, 60, y); g.stroke(); } } g.fillStyle = '#8c5a30'; for (const [x, y, w, h] of [[-64, -64, 128, 15], [-64, 49, 128, 15], [-64, -64, 15, 128], [49, -64, 15, 128]]) g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(255,220,160,0.5)'; g.lineWidth = 2; g.strokeRect(-62, -62, 124, 124); g.strokeStyle = 'rgba(50,24,14,0.7)'; g.strokeRect(-48, -48, 96, 96); });
  cell(SP.board, () => { g.fillStyle = '#cf9d61'; g.fillRect(-64, -64, 128, 128); g.fillStyle = '#e4cfa0'; g.fillRect(-11, -64, 22, 128); g.fillStyle = 'rgba(120,70,30,0.35)'; g.fillRect(-64, -2, 128, 4); g.strokeStyle = '#8b5a2c'; g.lineWidth = 5; g.strokeRect(-61, -61, 122, 122); g.strokeStyle = '#7c4a24'; g.lineWidth = 5; for (const x of [32, 48]) { g.beginPath(); g.moveTo(x, 50); g.lineTo(x, 22); g.moveTo(x - 6, 30); g.lineTo(x, 20); g.lineTo(x + 6, 30); g.stroke(); } say('FRAGILE', 15, -37, 40, '#a33a28'); });
  cell(SP.wet, () => pr(() => poly([[-R * 0.62, R * 0.9], [R * 0.62, R * 0.9], [R * 0.3, -R * 0.9], [-R * 0.3, -R * 0.9]]), '#ffd21c', 6, () => { say('CAUTION', 13, 0, -R * 0.66, '#1d1a26'); g.fillStyle = '#1d1a26'; poly([[0, -R * 0.5], [R * 0.34, R * 0.12], [-R * 0.34, R * 0.12]]); g.fill(); say('!', 26, 0, -R * 0.1, '#ffd21c'); say('WET', 21, 0, R * 0.36, '#1d1a26'); say('FLOOR', 19, 0, R * 0.68, '#1d1a26'); }));
  cell(SP.letter, () => { g.rotate(0.1); pr(box2(R * 0.66, R * 0.86, 3), '#fff6e6', 6, () => { g.fillStyle = '#c4202e'; g.fillRect(-R, -R * 0.86, 2 * R, R * 0.4); say('FINAL', 20, 0, -R * 0.66, '#fff6e6'); lines(-R * 0.48, R * 0.48, -R * 0.26, 10, 4, '#6b6480', 3); g.save(); g.translate(0, R * 0.48); g.rotate(-0.25); g.strokeStyle = '#d6293a'; g.lineWidth = 4; g.strokeRect(-R * 0.5, -10, R, 20); say('NOTICE', 17, 0, 1, '#d6293a'); g.restore(); }); });
  cell(SP.slip, () => { g.rotate(-0.08); pr(torn(R * 0.62, R * 0.84, 9), '#ff9dbf', 6, () => { say('WRITE-UP', 19, 0, -R * 0.56, '#6a1238'); lines(-R * 0.46, R * 0.46, -R * 0.26, 11, 4, '#a33a68', 3); g.strokeStyle = '#c41f3c'; g.lineWidth = 7; g.beginPath(); g.moveTo(-R * 0.3, R * 0.34); g.lineTo(R * 0.3, R * 0.68); g.moveTo(R * 0.3, R * 0.34); g.lineTo(-R * 0.3, R * 0.68); g.stroke(); }); });
  cell(SP.clip, () => { pr(box2(R * 0.66, R * 0.88, 7), '#9a5f30', 7, () => { g.fillStyle = '#fffaf0'; g.fillRect(-R * 0.52, -R * 0.62, R * 1.04, R * 1.34); lines(-R * 0.26, R * 0.44, -R * 0.36, 14, 5, '#6b6480', 3.4); g.strokeStyle = '#2ea05a'; g.lineWidth = 4.5; for (let k = 0; k < 4; k++) { const y = -R * 0.36 + k * 14; g.beginPath(); g.moveTo(-R * 0.46, y); g.lineTo(-R * 0.4, y + 4); g.lineTo(-R * 0.32, y - 5); g.stroke(); } }); pr(box2(R * 0.24, R * 0.13, 4), '#c8cfda', 5); g.save(); g.translate(0, -R * 0.8); pr(box2(R * 0.28, R * 0.12, 4), '#c8cfda', 5); g.restore(); });
  cell(SP.calendar, () => { g.rotate(0.06); pr(box2(R * 0.74, R * 0.76, 6), '#fffaf0', 7, () => { g.fillStyle = '#d93a3a'; g.fillRect(-R, -R, 2 * R, R * 0.6); say('MEETING', 18, 0, -R * 0.56, '#fff6e6'); g.fillStyle = '#8c86a4'; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) g.fillRect(-R * 0.56 + x * 17, -R * 0.22 + y * 18, 11, 11); g.strokeStyle = '#e8842a'; g.lineWidth = 5; circ(-R * 0.56 + 39.5, -R * 0.22 + 23.5, 12); g.stroke(); }); });
  cell(SP.cookie, () => { pr(() => { g.beginPath(); g.arc(0, 0, R * 0.8, -0.1, 4.9); g.arc(R * 0.3, -R * 0.72, R * 0.22, 3.3, 1.2, true); g.arc(R * 0.62, -R * 0.36, R * 0.24, 3.7, 1.5, true); g.closePath(); }, '#d8964a', 7, () => { g.fillStyle = '#5a2e1c'; const r = prng(8); for (let k = 0; k < 9; k++) { const a = r() * TAU, d = r() * R * 0.6; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, 6.5, 5.5, a, 0, TAU); g.fill(); } }); });
  cell(SP.donut, () => { pr(() => { g.beginPath(); g.arc(0, 0, R * 0.82, 0, TAU); g.moveTo(R * 0.27, 0); g.arc(0, 0, R * 0.27, 0, TAU, true); g.closePath(); }, '#d99a55', 7, () => { g.strokeStyle = '#ff7fc2'; g.lineWidth = R * 0.42; circ(0, -2, R * 0.55); g.stroke(); const r = prng(12); for (let k = 0; k < 22; k++) { const a = r() * TAU, d = R * (0.4 + r() * 0.3); g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(r() * 3); g.fillStyle = ['#fff4c0', '#7ce0ff', '#ffe05a', '#ffffff'][k % 4]; g.fillRect(-4, -1.6, 8, 3.2); g.restore(); } }); });
  cell(SP.jam, () => { pr(box2(R * 0.56, R * 0.62, 14), '#d2283c', 7, () => { g.fillStyle = 'rgba(255,160,150,0.55)'; g.fillRect(-R * 0.42, -R * 0.5, 8, R); g.fillStyle = '#fff3d8'; g.fillRect(-R * 0.4, -R * 0.14, R * 0.8, R * 0.42); say('JAM', 20, 0, R * 0.08, '#a81e34'); }); g.save(); g.translate(0, -R * 0.72); pr(box2(R * 0.52, R * 0.17, 5), '#f3e2b0', 6, () => { g.fillStyle = '#d2483c'; for (let k = -3; k < 4; k += 2) g.fillRect(k * 8 - 4, -20, 8, 40); }); g.restore(); });
  cell(SP.milk, () => { pr(() => poly([[-R * 0.5, -R * 0.3], [-R * 0.26, -R * 0.82], [R * 0.26, -R * 0.82], [R * 0.5, -R * 0.3], [R * 0.5, R * 0.86], [-R * 0.5, R * 0.86]]), '#e6f0c8', 7, () => { g.fillStyle = '#7fae3a'; g.fillRect(-R, R * 0.36, 2 * R, R); say('EXP', 21, 0, -R * 0.1, '#53702a'); say('OLD', 21, 0, R * 0.18, '#c4322e'); }); });
  cell(SP.barcode, () => { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(-R, -R * 0.66, 2 * R, R * 1.32); bars(-R * 0.94, R * 0.94, -R * 0.62, R * 0.62, '#fff', 9); });
  cell(SP.hook, () => { const p = () => { g.beginPath(); g.moveTo(0, -R * 0.84); g.lineTo(0, 0); g.bezierCurveTo(0, R * 0.9, R * 0.86, R * 0.8, R * 0.6, -R * 0.02); }; g.strokeStyle = K; g.lineWidth = 21; p(); g.stroke(); g.strokeStyle = '#9fb0c4'; g.lineWidth = 12; p(); g.stroke(); g.strokeStyle = '#f2f8ff'; g.lineWidth = 4; g.translate(-3, -1); p(); g.stroke(); });
  cell(SP.fist, () => { icon(() => { g.beginPath(); rr(-R * 0.72, -R * 0.42, R * 0.36, R * 0.62, 11); rr(-R * 0.35, -R * 0.52, R * 0.36, R * 0.7, 11); rr(R * 0.02, -R * 0.5, R * 0.36, R * 0.68, 11); rr(R * 0.38, -R * 0.38, R * 0.34, R * 0.56, 11); rr(-R * 0.72, -R * 0.02, R * 1.44, R * 0.7, 17); }, 7); g.strokeStyle = K; g.lineWidth = 5; g.beginPath(); for (const x of [-0.355, 0.005, 0.37]) { g.moveTo(R * x, -R * 0.3); g.lineTo(R * x, R * 0.12); } g.moveTo(-R * 0.6, R * 0.2); g.quadraticCurveTo(0, R * 0.06, R * 0.24, R * 0.3); g.stroke(); });
  cell(SP.white, () => { g.fillStyle = '#fff'; g.fillRect(-64, -64, 128, 128); });
  cell(SP.hardhat, () => { pr(() => { g.beginPath(); g.moveTo(-R * 0.66, R * 0.3); g.arc(0, R * 0.2, R * 0.66, Math.PI, 0); g.lineTo(R * 0.92, R * 0.3); g.lineTo(R * 0.92, R * 0.52); g.lineTo(-R * 0.92, R * 0.52); g.lineTo(-R * 0.92, R * 0.3); g.closePath(); }, '#ff9420', 7, () => { g.fillStyle = '#ffc060'; g.fillRect(-R * 0.13, -R, R * 0.26, R * 1.3); g.fillStyle = '#fff3d0'; g.fillRect(-R, R * 0.3, 2 * R, 5); }); });
  cell(SP.clock, () => { pr(() => circ(0, 0, R * 0.82), '#fff8ea', 8, () => { g.strokeStyle = '#c43038'; g.lineWidth = 9; circ(0, 0, R * 0.74); g.stroke(); g.strokeStyle = '#2a2440'; g.lineWidth = 5; for (let k = 0; k < 12; k++) { const a = k * TAU / 12; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5); g.lineTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6); g.stroke(); } g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R * 0.44); g.moveTo(0, 0); g.lineTo(R * 0.32, R * 0.14); g.stroke(); }); });
  cell(SP.sandwich, () => { const layer = (y, h, c, w = 0.8) => { g.save(); g.translate(0, y); pr(box2(R * w, h, 7), c, 5); g.restore(); }; layer(R * 0.5, 9, '#e2a55a'); layer(R * 0.24, 6, '#c8583c', 0.84); layer(R * 0.06, 5, '#ffd24a', 0.9); layer(-R * 0.1, 5, '#74bf48', 0.92); pr(() => { g.beginPath(); g.moveTo(-R * 0.82, -R * 0.2); g.bezierCurveTo(-R * 0.8, -R * 0.95, R * 0.8, -R * 0.95, R * 0.82, -R * 0.2); g.closePath(); }, '#eab065', 6, () => { g.fillStyle = '#fff0c4'; const r = prng(4); for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse((r() - 0.5) * R * 1.2, -R * (0.35 + r() * 0.3), 3.4, 2.2, r() * 3, 0, TAU); g.fill(); } }); });
  cell(SP.steak, () => { pr(() => { g.beginPath(); g.moveTo(-R * 0.7, -R * 0.1); g.bezierCurveTo(-R * 0.7, -R * 0.8, R * 0.3, -R * 0.86, R * 0.7, -R * 0.36); g.bezierCurveTo(R * 0.98, R * 0.1, R * 0.4, R * 0.3, R * 0.26, R * 0.66); g.bezierCurveTo(R * 0.06, R * 0.94, -R * 0.66, R * 0.7, -R * 0.7, -R * 0.1); }, '#ffe3d2', 7, () => { g.save(); g.scale(0.8, 0.78); g.beginPath(); g.moveTo(-R * 0.7, -R * 0.1); g.bezierCurveTo(-R * 0.7, -R * 0.8, R * 0.3, -R * 0.86, R * 0.7, -R * 0.36); g.bezierCurveTo(R * 0.98, R * 0.1, R * 0.4, R * 0.3, R * 0.26, R * 0.66); g.bezierCurveTo(R * 0.06, R * 0.94, -R * 0.66, R * 0.7, -R * 0.7, -R * 0.1); g.fillStyle = '#d23a44'; g.fill(); g.restore(); g.strokeStyle = '#ffb8a8'; g.lineWidth = 3; g.beginPath(); g.moveTo(-R * 0.3, -R * 0.3); g.quadraticCurveTo(0, -R * 0.1, R * 0.3, -R * 0.36); g.moveTo(-R * 0.36, R * 0.14); g.quadraticCurveTo(-R * 0.1, R * 0.1, 0, R * 0.36); g.stroke(); pr(() => circ(R * 0.2, -R * 0.02, 9), '#fff6e6', 3); }); });
  cell(SP.lunch, () => { g.fillStyle = '#3f8fd0'; g.fillRect(-64, -64, 128, 128); g.fillStyle = '#ffd24a'; g.fillRect(-64, -8, 128, 9); g.strokeStyle = '#1f4f86'; g.lineWidth = 6; g.strokeRect(-61, -61, 122, 122); g.fillStyle = '#dfe8f2'; g.fillRect(-13, -14, 26, 21); g.fillStyle = '#ff7a70'; g.beginPath(); g.arc(0, 32, 14, 0, TAU); g.fill(); g.fillStyle = '#5fbf4a'; g.fillRect(-2, 12, 9, 7); });
  cell(SP.gavel, () => { g.rotate(-0.6); g.save(); g.translate(0, R * 0.34); pr(box2(R * 0.12, R * 0.52, 5), '#b87a40', 6); g.restore(); g.save(); g.translate(0, -R * 0.38); pr(box2(R * 0.66, R * 0.3, 7), '#9a5c2c', 7, () => { g.fillStyle = '#ffd24a'; g.fillRect(-R * 0.48, -R, 7, 2 * R); g.fillRect(R * 0.36, -R, 7, 2 * R); }); g.restore(); });
  cell(SP.confetti, () => pr(() => poly([[-R * 0.6, -R * 0.44], [R * 0.52, -R * 0.62], [R * 0.64, R * 0.4], [-R * 0.46, R * 0.6]]), '#ffffff', 6));
  cell(SP.cleaver, () => { g.rotate(-0.5); g.save(); g.translate(R * 0.1, R * 0.64); pr(box2(R * 0.12, R * 0.34, 5), '#8a4c28', 6); g.restore(); pr(() => { g.beginPath(); rr(-R * 0.6, -R * 0.86, R * 0.9, R * 1.2, 6); }, '#cfd8e6', 7, () => { g.fillStyle = '#f6fbff'; g.fillRect(-R * 0.6, -R, 11, 2 * R); g.fillStyle = K; circ(R * 0.12, -R * 0.64, 5); g.fill(); }); });
  cell(SP.phone, () => { g.rotate(-0.5); pr(() => { g.beginPath(); g.moveTo(-R * 0.86, -R * 0.1); g.bezierCurveTo(-R * 0.8, -R * 0.72, R * 0.8, -R * 0.72, R * 0.86, -R * 0.1); g.lineTo(R * 0.82, R * 0.24); g.lineTo(R * 0.4, R * 0.24); g.lineTo(R * 0.36, -R * 0.12); g.quadraticCurveTo(0, -R * 0.26, -R * 0.36, -R * 0.12); g.lineTo(-R * 0.4, R * 0.24); g.lineTo(-R * 0.82, R * 0.24); g.closePath(); }, '#4f7fe0', 7); });
  cell(SP.snail, () => { icon(() => { g.beginPath(); g.moveTo(-R * 0.86, R * 0.6); g.lineTo(R * 0.56, R * 0.6); g.bezierCurveTo(R * 0.86, R * 0.4, R * 0.62, R * 0.1, R * 0.8, -R * 0.4); g.lineTo(R * 0.5, -R * 0.4); g.bezierCurveTo(R * 0.4, R * 0.2, R * 0.2, R * 0.3, -R * 0.86, R * 0.6); }, 7); icon(() => circ(-R * 0.14, R * 0.02, R * 0.48), 7); g.strokeStyle = K; g.lineWidth = 6; g.beginPath(); for (let k = 0; k <= 40; k++) { const t = k / 40, a = t * 9 + 2, q = R * 0.38 * t; g.lineTo(-R * 0.14 + Math.cos(a) * q, R * 0.02 + Math.sin(a) * q); } g.stroke(); });
  cell(SP.crate, () => { g.save(); g.scale(0.86, 0.86); g.rotate(0.06); g.strokeStyle = K; g.lineWidth = 9; g.strokeRect(-58, -58, 116, 116); g.drawImage(cv, (SP.crateface % SP_COLS) * 128, Math.floor(SP.crateface / SP_COLS) * 128, 128, 128, -58, -58, 116, 116); g.restore(); });
  cell(SP.can, () => { pr(box2(R * 0.5, R * 0.74, 10), '#d8343f', 7, () => { g.fillStyle = '#d6dee8'; g.fillRect(-R, -R * 0.76, 2 * R, 15); g.fillRect(-R, R * 0.5, 2 * R, 15); g.fillStyle = '#fff3d8'; circ(0, 0, 17); g.fill(); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(-R * 0.36, -R, 6, 2 * R); }); });
  cell(SP.pallet, () => { for (const y of [0.34, -0.02]) for (const x of y > 0 ? [-0.7, 0, 0.7] : [0]) { g.save(); g.translate(R * x, R * y); pr(box2(R * (y > 0 ? 0.17 : 0.92), R * (y > 0 ? 0.2 : 0.16), 4), y > 0 ? '#a26a34' : '#d09a58', 6); g.restore(); } g.save(); g.translate(0, R * 0.6); pr(box2(R * 0.92, R * 0.1, 4), '#c08a4c', 6); g.restore(); });
  // the auditor's "!": a torn speech burst
  cell(SP.speech, () => { const r = prng(15), p = []; for (let k = 0; k < 26; k++) { const a = k * TAU / 26, q = k % 2 ? R * 0.6 : R * (0.8 + r() * 0.16); p.push([Math.cos(a) * q * 1.04, Math.sin(a) * q * 0.86]); } g.lineWidth = 9; g.strokeStyle = K; poly(p); g.stroke(); g.fillStyle = '#fff8ea'; poly(p); g.fill(); g.save(); g.scale(0.84, 0.82); g.fillStyle = '#e02a34'; poly(p); g.fill(); g.restore(); g.rotate(-0.1); text('!', R * 1.18, R * 0.04, '#fff8ea', 7); });
  return texOf(cv);
}

export function paintDecals() {
  const { cv, g, cell, pix, rad, lin, rr, poly, K } = sheet(256, DC_COLS, DC_ROWS);
  const R = 118, box = () => g.fillRect(-R - 6, -R - 6, 2 * R + 12, 2 * R + 12);
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const W = a => `rgba(255,255,255,${a})`;

  cell(DC.disc, () => { g.fillStyle = rad(R, [[0, 0.95], [0.45, 0.7], [0.8, 0.25], [1, 0]]); box(); });
  cell(DC.ring, () => { g.strokeStyle = 'rgba(16,14,20,0.55)'; g.lineWidth = 15; circ(0, 0, R * 0.9); g.stroke(); g.shadowColor = '#fff'; g.shadowBlur = 8; g.strokeStyle = '#fff'; g.lineWidth = 6; circ(0, 0, R * 0.9); g.stroke(); g.shadowBlur = 0; g.fillStyle = rad(R * 0.9, [[0, 0], [0.78, 0.02], [1, 0.12]]); circ(0, 0, R * 0.9); g.fill(); });
  cell(DC.vines, () => {
    g.strokeStyle = W(0.9); g.lineWidth = 7; circ(0, 0, R * 0.8); g.setLineDash([26, 14]); g.stroke(); g.setLineDash([]);
    for (let k = 0; k < 9; k++) {
      g.save(); g.rotate(k * TAU / 9);
      const p = () => { g.beginPath(); g.moveTo(R * 0.94, 0); g.bezierCurveTo(R * 0.7, R * 0.34, R * 0.46, -R * 0.2, R * 0.3, R * 0.1); g.bezierCurveTo(R * 0.2, R * 0.26, R * 0.36, R * 0.34, R * 0.4, R * 0.22); };
      g.lineWidth = 15; g.strokeStyle = K; p(); g.stroke(); g.lineWidth = 9; g.strokeStyle = '#fff'; p(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(R * 0.66, R * 0.26, R * 0.11, R * 0.05, 0.9, 0, TAU); g.ellipse(R * 0.5, -R * 0.12, R * 0.1, R * 0.05, -0.8, 0, TAU); g.fill();
      g.restore();
    }
  });
  cell(DC.frost, () => {
    g.fillStyle = rad(R * 0.9, [[0, 0.5], [0.6, 0.3], [1, 0]]); box();
    for (let k = 0; k < 16; k++) { g.save(); g.rotate(k * TAU / 16 + (k % 2) * 0.07); const l = R * (k % 2 ? 0.96 : 0.7), w = R * (k % 2 ? 0.075 : 0.055); g.fillStyle = lin(R * 0.1, 0, l, 0, [[0, 0.25], [0.5, 0.95], [1, 0.6]]); poly([[R * 0.12, -w], [l, 0], [R * 0.12, w]]); g.fill(); g.restore(); }
    g.strokeStyle = W(0.8); g.lineWidth = 3; circ(0, 0, R * 0.5); g.stroke();
  });
  cell(DC.cone, () => {
    g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - Math.PI / 3, -Math.PI / 2 + Math.PI / 3); g.closePath(); g.clip();
    g.fillStyle = rad(R, [[0, 0], [0.1, 0.3], [0.7, 0.55], [0.93, 1], [1, 0.2]]); box();
    g.globalCompositeOperation = 'destination-out'; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 5; for (const q of [0.4, 0.62, 0.8]) { circ(0, 0, R * q); g.stroke(); }
    g.restore();
    g.strokeStyle = W(0.9); g.lineWidth = 4; g.beginPath(); for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * Math.PI / 3; g.moveTo(Math.cos(a) * R * 0.1, Math.sin(a) * R * 0.1); g.lineTo(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98); } g.stroke();
  });
  cell(DC.spiral, () => { g.shadowColor = '#fff'; g.shadowBlur = 8; g.strokeStyle = '#fff'; for (const off of [0, Math.PI]) { g.beginPath(); for (let k = 0; k <= 80; k++) { const t = k / 80, a = off + t * TAU * 1.6, r = R * (0.08 + 0.84 * t); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.lineWidth = 9; g.stroke(); } });
  cell(DC.reticle, () => {
    g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6; g.lineWidth = 7;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, R * 0.86, k * TAU / 4 + 0.22, (k + 1) * TAU / 4 - 0.22); g.stroke(); }
    g.shadowBlur = 0; g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * TAU / 4); poly([[R * 0.72, -R * 0.1], [R * 0.52, 0], [R * 0.72, R * 0.1]]); g.fill(); g.restore(); }
    g.fillStyle = rad(R * 0.82, [[0, 0], [0.6, 0.03], [1, 0.14]]); circ(0, 0, R * 0.82); g.fill();
  });
  cell(DC.hex, () => { const p = (r, o = 0) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + o; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }; g.fillStyle = W(0.12); p(R * 0.92); g.fill(); g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 7; g.lineWidth = 8; p(R * 0.92); g.stroke(); g.lineWidth = 3.5; p(R * 0.6, Math.PI / 6); g.stroke(); g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; g.moveTo(Math.cos(a + Math.PI / 6) * R * 0.6, Math.sin(a + Math.PI / 6) * R * 0.6); g.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); } g.stroke(); });
  cell(DC.wave, () => { g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6; g.lineWidth = 6; g.beginPath(); for (let k = 0; k <= 180; k++) { const a = k * TAU / 180, r = R * (0.82 + 0.07 * Math.sin(a * 12)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.lineWidth = 2.5; circ(0, 0, R * 0.64); g.stroke(); });
  cell(DC.arrows, () => { g.strokeStyle = '#fff'; g.lineWidth = 10; g.shadowColor = '#fff'; g.shadowBlur = 5; for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * TAU / 8); g.beginPath(); g.moveTo(R * 0.9, -R * 0.13); g.lineTo(R * 0.72, 0); g.lineTo(R * 0.9, R * 0.13); g.moveTo(R * 0.66, -R * 0.1); g.lineTo(R * 0.52, 0); g.lineTo(R * 0.66, R * 0.1); g.stroke(); g.restore(); } });
  const say = (s, px, x, y, c) => { g.font = `900 ${px}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y, s.length * px * 0.47); };
  const around = (s, r, px, a0, span) => { for (let k = 0; k < s.length; k++) { g.save(); g.rotate(a0 + (k + 0.5) * span / s.length); g.translate(0, -r); say(s[k], px, 0, 0, '#fff'); g.restore(); } };
  // spills: seeded blobs with thrown drops
  const spill = (seed, n, arms, core = 0.26) => { const r = prng(seed), b = [[0, 0, core]]; for (let k = 0; k < n; k++) { const a = r() * TAU, d = 0.14 + r() * 0.26; b.push([Math.cos(a) * d, Math.sin(a) * d, 0.1 + r() * 0.12]); } for (let k = 0; k < arms; k++) { const a = (k + r() * 0.8) * TAU / arms, l = 0.55 + r() * 0.36; b.push([Math.cos(a) * l * 0.72, Math.sin(a) * l * 0.72, 0.035 + r() * 0.03], [Math.cos(a) * l, Math.sin(a) * l, 0.03 + r() * 0.05]); } return b; };
  pix(DC.splat, wet(spill(31, 6, 11), 0.44)); pix(DC.splatB, wet(spill(87, 5, 14, 0.2), 0.44));
  pix(DC.jam, wet(spill(53, 9, 7, 0.36), 0.42, 1.5));
  pix(DC.ink, wet(spill(19, 4, 17, 0.24), 0.3, 0.5));
  { const f = wet([[0, 0, 0.44], [0.34, 0.12, 0.28], [-0.36, -0.06, 0.28], [0.1, -0.32, 0.24], [-0.14, 0.34, 0.24], [0.62, -0.1, 0.1], [-0.6, 0.3, 0.08]], 0.5, 1.4); pix(DC.puddle, (x, y) => { const q = f(x, y); return q[1] ? [q[0] + 0.16 * smooth(0.2, 0.5, fbm(x * 1.6 + 4, y * 4.5)), q[1] * (0.5 + 0.5 * smooth(0.45, 0.9, Math.abs(q[0] - 0.5) * 2))] : q; }); }
  // mildew: fuzzy blotches that thicken toward the edge of the patch, spotted
  pix(DC.mildew, (x, y) => { const d = Math.hypot(x, y) / 0.94, n = fbm(x * 4 + 5, y * 4), s = noise(x * 13, y * 13); if (d > 1) return [0, 0]; const a = smooth(-0.35, 0.25, n + d * 0.35 - 0.1) * smooth(1, 0.93, d); return [0.3 + n * 0.35 + (s > 0.35 ? 0.3 : 0) + smooth(0.8, 1, d) * 0.18, a * 0.95]; });
  pix(DC.scorch, (x, y) => { const d = Math.hypot(x, y) * (1 + fbm(x * 3, y * 3 + 2) * 0.5), a = Math.atan2(y, x), ray = noise(a * 5 + 20, 3) * 0.16; return [0.22 + smooth(0.3, 0.75, d) * 0.3 + fbm(x * 9, y * 9) * 0.22, smooth(0.95 + ray, 0.3, d) * 0.95]; });
  // cracked ground: dark clefts with a lit lip on the lower right
  { const r = prng(77), seg = []; for (let k = 0; k < 9; k++) { let a = k * TAU / 9 + r() * 0.4, x = 0, y = 0, w = 0.05; const n = 5 + Math.floor(r() * 3); for (let s = 0; s < n; s++) { a += (r() - 0.5) * 1.0; const d = 0.1 + r() * 0.09, nx = x + Math.cos(a) * d, ny = y + Math.sin(a) * d; seg.push([x, y, nx, ny, w]); if (r() < 0.4) { const b = a + (r() < 0.5 ? 0.9 : -0.9), l = 0.08 + r() * 0.12; seg.push([nx, ny, nx + Math.cos(b) * l, ny + Math.sin(b) * l, w * 0.5]); } x = nx; y = ny; w *= 0.8; } }
    const D = (x, y) => { let m = 9; for (const [a, b, c, d, w] of seg) { const vx = c - a, vy = d - b, t = clamp01(((x - a) * vx + (y - b) * vy) / (vx * vx + vy * vy)), q = Math.hypot(x - a - vx * t, y - b - vy * t) / w; if (q < m) m = q; } return m; };
    pix(DC.crack, (x, y) => { const wx = x + fbm(x * 9, y * 9) * 0.03, wy = y + fbm(y * 9, x * 9) * 0.03, d = D(wx, wy), l = D(wx - 0.022, wy - 0.022); return d < 1 ? [0.04 + d * 0.1, 1] : l < 1.1 ? [0.78, 0.75] : [0.2, smooth(4.5, 1, d) * 0.42 * smooth(0.9, 0.4, Math.hypot(x, y))]; }); }
  pix(DC.gash, (x, y) => { const w = 0.11 * Math.pow(Math.max(0, 1 - y * y), 1.2) * (1 + fbm(4, y * 9) * 0.8), c = 0.06 * Math.sin(y * 4), d = Math.abs(x - c) / Math.max(0.004, w); if (d < 1) return [0.05 + 0.2 * d, 1]; if (d < 1.7 && x > c) return [0.72, 0.8]; return [0.24, smooth(3.4, 1, d) * 0.5]; });
  // a kicked-up ring of dust, thick outside
  pix(DC.dust, (x, y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) + fbm(x * 4, y * 4) * 0.1 + 0.04 * Math.sin(a * 7), t = 1 - Math.abs(d - 0.74) / 0.2; return t <= 0 ? [0.4, smooth(0.8, 0.5, d) * 0.12] : [0.34 + t * 0.34 + fbm(x * 8, y * 8) * 0.3 - y * 0.1, smooth(0, 0.8, t) * 0.85]; });
  // the grinder's ring: concentric scored cuts, swirling out
  pix(DC.grind, (x, y) => { const d = Math.hypot(x, y), a = Math.atan2(y, x), s = Math.sin(a * 3 + d * 26 + fbm(x * 3, y * 3) * 2.4), n = noise(a * 9, d * 20); return [0.3 + s * 0.3 + n * 0.25, smooth(0.96, 0.88, d) * smooth(0.16, 0.4, d) * smooth(0.05, 0.6, s + n * 0.6) * 0.9]; });
  // a meat mallet's waffle print
  pix(DC.mallet, (x, y) => { const q = Math.max(Math.abs(x), Math.abs(y)); if (q > 0.86) return [0.2, smooth(1.02, 0.86, q) * 0.5]; const fx = Math.abs(((x + 1.075) / 0.43 % 1) - 0.5) * 2, fy = Math.abs(((y + 1.075) / 0.43 % 1) - 0.5) * 2, e = Math.max(fx, fy); return [e > 0.82 ? 0.7 : 0.14 + e * 0.3 - y * 0.05, 0.92]; });
  cell(DC.shock, () => { // a painted shock ring: a bright front edge, broken streaks behind it
    const r = prng(5); g.fillStyle = rad(R, [[0, 0, 16], [0.66, 0, 16], [0.84, 0.42, 16], [0.955, 0.6, 16], [1, 0, 16]]); box(); g.fillStyle = rad(R, [[0, 0], [0.6, 0.0], [0.82, 0.34], [0.9, 1], [0.95, 0.9], [0.985, 0]]); box();
    g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 70; k++) { const a = r() * TAU, w = 0.006 + r() * 0.018, r0 = R * (0.55 + r() * 0.2), r1 = R * (0.8 + r() * 0.1); g.fillStyle = `rgba(0,0,0,${0.35 + r() * 0.5})`; g.beginPath(); g.arc(0, 0, r1, a - w * 0.4, a + w * 0.4); g.arc(0, 0, r0, a + w, a - w, true); g.fill(); } });
  // the store's own magic circle: barcode ticks, small print round the rim, price-tag points
  cell(DC.rune, () => {
    g.fillStyle = rad(R * 0.94, [[0, 0.16], [0.75, 0.07], [1, 0.02]]); circ(0, 0, R * 0.94); g.fill(); g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 5;
    g.lineWidth = 6; circ(0, 0, R * 0.95); g.stroke(); g.lineWidth = 3; circ(0, 0, R * 0.72); g.stroke();
    g.shadowBlur = 2; around('FINAL SALE * NO RETURNS * FINAL SALE * NO RETURNS * ', R * 0.835, 26, 0, TAU);
    const r = prng(9); g.fillStyle = '#fff'; for (let a = 0; a < TAU - 0.03;) { const w = 0.012 + Math.floor(r() * 3) * 0.013; g.beginPath(); g.arc(0, 0, R * 0.69, a, a + w); g.arc(0, 0, R * 0.55, a + w, a, true); g.fill(); a += w + 0.018 + r() * 0.04; }
    g.lineWidth = 4; for (let k = 0; k < 5; k++) { g.save(); g.rotate(k * TAU / 5); g.beginPath(); g.moveTo(0, -R * 0.5); g.lineTo(R * 0.13, -R * 0.36); g.lineTo(R * 0.13, -R * 0.12); g.lineTo(-R * 0.13, -R * 0.12); g.lineTo(-R * 0.13, -R * 0.36); g.closePath(); g.stroke(); circ(0, -R * 0.37, R * 0.026); g.fill(); g.restore(); }
  });
  // the auditor's: a clock face ruled like a ledger
  cell(DC.ledger, () => {
    g.strokeStyle = '#fff'; g.fillStyle = W(0.08); circ(0, 0, R * 0.95); g.fill(); g.shadowColor = '#fff'; g.shadowBlur = 5; g.lineWidth = 6; circ(0, 0, R * 0.95); g.stroke(); g.lineWidth = 3; circ(0, 0, R * 0.8); g.stroke(); circ(0, 0, R * 0.2); g.stroke(); g.shadowBlur = 2;
    for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * TAU / 4); say('Q' + (k + 1), 46, R * 0.38, -R * 0.38, '#fff'); g.lineWidth = 5; g.beginPath(); g.moveTo(R * 0.2, 0); g.lineTo(R * 0.8, 0); g.stroke(); g.restore(); }
    g.lineWidth = 2; for (let k = 0; k < 60; k++) { const a = k * TAU / 60, q = k % 5 ? 0.86 : 0.81; g.beginPath(); g.moveTo(Math.cos(a) * R * q, Math.sin(a) * R * q); g.lineTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93); g.stroke(); }
  });
  cell(DC.mat, () => { const p = () => { g.beginPath(); rr(-R * 0.96, -R * 0.62, R * 1.92, R * 1.24, 10); }; g.strokeStyle = K; g.lineWidth = 9; p(); g.stroke(); g.fillStyle = '#b9824a'; p(); g.fill(); g.save(); p(); g.clip(); const r = prng(3); for (let k = 0; k < 900; k++) { const x = (r() - 0.5) * R * 2, y = (r() - 0.5) * R * 1.3, l = r(); g.strokeStyle = l < 0.4 ? 'rgba(90,52,24,0.5)' : 'rgba(236,190,120,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 6 - 3, y - 7); g.stroke(); } g.restore();
    g.strokeStyle = '#6a2e22'; g.lineWidth = 8; g.beginPath(); rr(-R * 0.82, -R * 0.48, R * 1.64, R * 0.96, 6); g.stroke(); say('WELCOME', R * 0.4, 0, R * 0.02, '#4a1c18'); });
  cell(DC.cloth, () => { // a picnic cloth, round, checked
    g.save(); circ(0, 0, R * 0.96); g.clip(); g.fillStyle = '#fff6ea'; box(); g.fillStyle = 'rgba(214,52,58,0.62)'; for (let k = -4; k < 5; k++) if (k % 2) { g.fillRect(k * 30 - 15, -R - 6, 30, 2 * R + 12); g.fillRect(-R - 6, k * 30 - 15, 2 * R + 12, 30); } g.restore(); g.strokeStyle = '#fff6ea'; g.lineWidth = 9; g.setLineDash([16, 9]); circ(0, 0, R * 0.93); g.stroke(); g.setLineDash([]); });
  cell(DC.barcode, () => { const r = prng(9); g.fillStyle = '#fff'; for (let x = -R * 0.95; x < R * 0.95;) { const w = 3 + Math.floor(r() * 4) * 3; g.fillRect(x, -R * 0.55, w, R * 1.1); x += w + 4 + r() * 8; } });
  cell(DC.stamp, () => { g.rotate(-0.16); const r = prng(21); g.strokeStyle = '#fff'; g.lineWidth = 13; g.beginPath(); rr(-R * 0.94, -R * 0.44, R * 1.88, R * 0.88, 14); g.stroke(); g.lineWidth = 4; g.beginPath(); rr(-R * 0.83, -R * 0.33, R * 1.66, R * 0.66, 8); g.stroke(); say('PAST DUE', R * 0.5, 0, R * 0.02, '#fff'); g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 160; k++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.6})`; circ((r() - 0.5) * R * 2, (r() - 0.5) * R, r() * 4.4); g.fill(); } });
  cell(DC.shadow, () => { g.fillStyle = rad(R, [[0, 1], [0.6, 0.9], [0.85, 0.45], [1, 0]]); box(); });
  cell(DC.coupons, () => { // a ring of clipped coupons
    g.strokeStyle = '#fff'; g.lineWidth = 6; for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * TAU / 8); g.translate(0, -R * 0.78); g.rotate((k % 3 - 1) * 0.16); g.setLineDash([11, 7]); g.strokeRect(-R * 0.24, -R * 0.13, R * 0.48, R * 0.26); g.setLineDash([]); say('%', 34, 0, 2, '#fff'); g.restore(); } g.lineWidth = 4; circ(0, 0, R * 0.56); g.stroke(); });
  cell(DC.tape, () => { // loops of red tape thrown on the floor
    const r = prng(14); for (let k = 0; k < 7; k++) { const a = r() * TAU, d = R * (0.1 + r() * 0.3), q = R * (0.36 + r() * 0.2), a0 = r() * TAU; for (const [w, c] of [[25, K], [18, '#d9303c'], [5, '#ff8a80']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, q, q * (0.6 + 0.3 * Math.sin(k)), a, a0, a0 + 4.4); g.stroke(); } } });
  return texOf(cv);
}
