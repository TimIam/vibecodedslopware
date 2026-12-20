// Aisle of the Damned VFX: the two texture atlases every effect is drawn from, painted on a canvas at load
// (no image files). Sprites are white-on-transparent shapes that the particle shader tints, so one sheet serves
// every ability colour; a dark outline baked into the icon shapes keeps them readable on bright ground.
// The "K" sprites (slashK, burst, spark, ringK, pow) are the impact kit for pale ground: a dark rim around a
// white body, so drawn mostly normal-blended they read on sunlit cobbles and on a dungeon floor alike (the
// rim costs nothing when a sprite is drawn fully additive: dark adds no light).
//   SP  8x8 cells of 128 px: camera-facing sprites (glows, sparks, icons, projectile heads)
//   DC  4x4 cells of 256 px: ground decals (rings, runes, cones, puddles)
import * as THREE from 'three';

const TAU = Math.PI * 2;

export const SP = { glow: 0, dot: 1, flare: 2, ring: 3, smoke: 4, streak: 5, star: 6, slash: 7,
  plus: 8, note: 9, leaf: 10, flake: 11, spiral: 12, skull: 13, shield: 14, paper: 15,
  coin: 16, drop: 17, bang: 18, mute: 19, fear: 20, shard: 21, arrow: 22, zzz: 23,
  smile: 24, crate: 25, can: 26, beam: 27, rays: 28, pct: 29, cross: 30, feather: 31,
  bubble: 32, claw: 33, flame: 34, chevron: 35, rope: 36, web: 37, sign: 38, heart: 39,
  sparkle: 40, bolt: 41, ring2: 42, hex: 43, stamp: 44, gear: 45, bag: 46, vine: 47,
  horn: 48, tag: 49, pallet: 50, goo: 51, puff: 52, line: 53, wisp: 54, chain: 55,
  slashK: 56, burst: 57, spark: 58, fire1: 59, glowK: 60, ringK: 61, pow: 62, fire3: 63 };
export const SP_GRID = 8;

export const DC = { disc: 0, ring: 1, shock: 2, rune: 3, vines: 4, frost: 5, crack: 6, cone: 7,
  spiral: 8, splat: 9, reticle: 10, hex: 11, scorch: 12, wave: 13, arrows: 14, mat: 15 };
export const DC_GRID = 4;

// deterministic pseudo-random for the painters (the art must not change between loads)
function prng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0), ((s >>> 8) & 0xffff) / 0x10000); }

function sheet(S, N) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S * N;
  const g = cv.getContext('2d');
  const cell = (i, fn) => {
    g.save(); g.translate((i % N) * S + S / 2, Math.floor(i / N) * S + S / 2);
    g.beginPath(); g.rect(-S / 2 + 2, -S / 2 + 2, S - 4, S - 4); g.clip();
    g.lineJoin = 'round'; g.lineCap = 'round';
    fn(); g.restore();
  };
  const rad = (r, stops, x = 0, y = 0) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, a, l = 255] of stops) gr.addColorStop(o, `rgba(${l},${l},${l},${a})`); return gr; };
  const lin = (x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); for (const [o, a, l = 255] of stops) gr.addColorStop(o, `rgba(${l},${l},${l},${a})`); return gr; };
  const K = 'rgba(34,30,40,0.95)';
  // outlined white shape: path() must begin its own path
  const icon = (path, lw = 7, fill = '#fff') => { g.lineWidth = lw; g.strokeStyle = K; path(); g.stroke(); g.fillStyle = fill; path(); g.fill(); };
  const stroke2 = (path, lw, under = 5) => { g.lineWidth = lw + under; g.strokeStyle = K; path(); g.stroke(); g.lineWidth = lw; g.strokeStyle = '#fff'; path(); g.stroke(); };
  const rr = (x, y, w, h, r) => { g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); };
  const poly = pts => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  const text = (s, px, y = 0, fill = '#fff', lw = 7) => { g.font = `900 ${px}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (lw) { g.lineWidth = lw; g.strokeStyle = K; g.strokeText(s, 0, y); } g.fillStyle = fill; g.fillText(s, 0, y); };
  return { cv, g, cell, rad, lin, icon, stroke2, rr, poly, text, K };
}

function texOf(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  return t;
}

export function paintSprites() {
  const { cv, g, cell, rad, lin, icon, stroke2, rr, poly, text, K } = sheet(128, SP_GRID);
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
  cell(SP.smoke, () => { const r = prng(11); for (let k = 0; k < 9; k++) { const a = k * 0.78 + r(), d = k ? R * (0.2 + r() * 0.22) : 0, q = R * (0.42 + r() * 0.16); g.fillStyle = rad(q, [[0, 0.5], [0.55, 0.3], [1, 0]], Math.cos(a) * d, Math.sin(a) * d); box(); } });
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
  cell(SP.leaf, () => { g.rotate(0.5); icon(() => { g.beginPath(); g.moveTo(0, -R * 0.84); g.bezierCurveTo(R * 0.74, -R * 0.38, R * 0.6, R * 0.5, 0, R * 0.84); g.bezierCurveTo(-R * 0.6, R * 0.5, -R * 0.74, -R * 0.38, 0, -R * 0.84); }, 6); g.strokeStyle = G(150); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -R * 0.6); g.lineTo(0, R * 0.7); g.stroke(); });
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
  cell(SP.paper, () => {
    g.rotate(-0.12);
    icon(() => { g.beginPath(); g.moveTo(-R * 0.52, -R * 0.72); g.lineTo(R * 0.28, -R * 0.72); g.lineTo(R * 0.52, -R * 0.48); g.lineTo(R * 0.52, R * 0.72); g.lineTo(-R * 0.52, R * 0.72); g.closePath(); }, 6);
    g.fillStyle = G(190); poly([[R * 0.28, -R * 0.72], [R * 0.52, -R * 0.48], [R * 0.28, -R * 0.48]]); g.fill();
    g.strokeStyle = G(120); g.lineWidth = 4; g.beginPath(); for (let k = 0; k < 5; k++) { const y = -R * 0.34 + k * R * 0.21; g.moveTo(-R * 0.36, y); g.lineTo(R * (k === 4 ? 0.05 : 0.36), y); } g.stroke();
  });
  cell(SP.coin, () => { icon(() => circ(0, 0, R * 0.74), 7); g.strokeStyle = G(170); g.lineWidth = 5; circ(0, 0, R * 0.56); g.stroke(); text('$', R * 0.95, R * 0.04, G(120), 0); });
  cell(SP.drop, () => icon(() => { g.beginPath(); g.moveTo(0, -R * 0.84); g.bezierCurveTo(R * 0.6, -R * 0.1, R * 0.56, R * 0.74, 0, R * 0.74); g.bezierCurveTo(-R * 0.56, R * 0.74, -R * 0.6, -R * 0.1, 0, -R * 0.84); }, 6));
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
  cell(SP.shard, () => { g.fillStyle = lin(-R, -R, R, R, [[0, 1], [0.5, 1, 215], [1, 1, 150]]); poly([[-R * 0.2, -R * 0.8], [R * 0.66, R * 0.1], [R * 0.1, R * 0.74], [-R * 0.58, R * 0.3]]); g.fill(); g.strokeStyle = 'rgba(40,36,44,0.7)'; g.lineWidth = 4; g.stroke(); });
  cell(SP.arrow, () => icon(() => poly([[0, -R * 0.86], [R * 0.66, -R * 0.1], [R * 0.26, -R * 0.1], [R * 0.26, R * 0.8], [-R * 0.26, R * 0.8], [-R * 0.26, -R * 0.1], [-R * 0.66, -R * 0.1]]), 7));
  cell(SP.zzz, () => { g.save(); g.translate(-R * 0.26, R * 0.22); text('Z', R * 1.05); g.restore(); g.save(); g.translate(R * 0.42, -R * 0.42); text('z', R * 0.7, 0, '#fff', 6); g.restore(); });
  cell(SP.smile, () => { icon(() => circ(0, 0, R * 0.76), 7); g.fillStyle = K; circ(-R * 0.27, -R * 0.2, R * 0.1); g.fill(); circ(R * 0.27, -R * 0.2, R * 0.1); g.fill(); g.strokeStyle = K; g.lineWidth = 7; g.beginPath(); g.arc(0, R * 0.02, R * 0.44, 0.25, Math.PI - 0.25); g.stroke(); });
  cell(SP.crate, () => {
    g.rotate(0.08);
    icon(() => { g.beginPath(); rr(-R * 0.7, -R * 0.7, R * 1.4, R * 1.4, 6); }, 7, G(232));
    g.strokeStyle = G(120); g.lineWidth = 5; g.strokeRect(-R * 0.5, -R * 0.5, R, R);
    g.strokeStyle = G(170); g.lineWidth = 9; g.beginPath(); g.moveTo(-R * 0.48, -R * 0.48); g.lineTo(R * 0.48, R * 0.48); g.moveTo(R * 0.48, -R * 0.48); g.lineTo(-R * 0.48, R * 0.48); g.stroke();
  });
  cell(SP.can, () => {
    icon(() => { g.beginPath(); rr(-R * 0.42, -R * 0.66, R * 0.84, R * 1.32, 9); }, 7, G(240));
    g.fillStyle = G(150); g.fillRect(-R * 0.42, -R * 0.56, R * 0.84, R * 0.1); g.fillRect(-R * 0.42, R * 0.46, R * 0.84, R * 0.1);
    g.fillStyle = G(96); g.fillRect(-R * 0.42, -R * 0.24, R * 0.84, R * 0.48); g.fillStyle = G(250); circ(0, 0, R * 0.17); g.fill();
  });
  cell(SP.beam, () => {
    g.fillStyle = lin(0, R, 0, -R, [[0, 1], [0.12, 0.9], [0.55, 0.42], [1, 0]]); box();
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = lin(-R, 0, R, 0, [[0, 0], [0.28, 0.14], [0.44, 0.7], [0.5, 1], [0.56, 0.7], [0.72, 0.14], [1, 0]]); box();
  });
  cell(SP.rays, () => { for (let k = 0; k < 14; k++) { g.rotate(TAU / 14); const w = R * (k % 2 ? 0.085 : 0.05), l = R * (k % 2 ? 1 : 0.72); g.fillStyle = rad(l, [[0, 0.95], [0.5, 0.4], [1, 0]]); poly([[0, 0], [l, -w], [l, w]]); g.fill(); } });
  cell(SP.pct, () => text('%', R * 1.5, R * 0.04));
  cell(SP.cross, () => { g.rotate(Math.PI / 4); icon(() => { g.beginPath(); rr(-R * 0.2, -R * 0.86, R * 0.4, R * 1.72, 8); rr(-R * 0.86, -R * 0.2, R * 1.72, R * 0.4, 8); }, 8); });
  cell(SP.feather, () => { g.rotate(0.6); icon(() => { g.beginPath(); g.moveTo(0, -R * 0.88); g.bezierCurveTo(R * 0.5, -R * 0.5, R * 0.42, R * 0.3, R * 0.06, R * 0.62); g.lineTo(R * 0.04, R * 0.9); g.lineTo(-R * 0.04, R * 0.9); g.lineTo(-R * 0.06, R * 0.62); g.bezierCurveTo(-R * 0.42, R * 0.3, -R * 0.5, -R * 0.5, 0, -R * 0.88); }, 5); g.strokeStyle = G(165); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -R * 0.7); g.lineTo(0, R * 0.6); for (let k = 0; k < 4; k++) { const y = -R * 0.4 + k * R * 0.25; g.moveTo(0, y); g.lineTo(R * 0.24, y - R * 0.14); g.moveTo(0, y); g.lineTo(-R * 0.24, y - R * 0.14); } g.stroke(); });
  cell(SP.bubble, () => { g.fillStyle = rad(R * 0.8, [[0, 0.04], [0.7, 0.16], [0.95, 0.5], [1, 0]]); circ(0, 0, R * 0.8); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; circ(0, 0, R * 0.78); g.stroke(); g.lineWidth = 7; g.beginPath(); g.arc(0, 0, R * 0.55, -2.5, -1.7); g.stroke(); });
  cell(SP.claw, () => { for (const k of [-1, 0, 1]) { const x = k * R * 0.42, p = () => { g.beginPath(); g.moveTo(x - R * 0.3, -R * 0.86); g.quadraticCurveTo(x + R * 0.3, -R * 0.1, x + R * 0.16, R * 0.86); g.quadraticCurveTo(x - R * 0.02, -R * 0.05, x - R * 0.3, -R * 0.86); }; g.strokeStyle = 'rgba(30,14,18,0.85)'; g.lineWidth = 7; p(); g.stroke(); g.fillStyle = lin(0, -R * 0.85, 0, R * 0.85, [[0, 0.5], [0.25, 1], [0.75, 1], [1, 0.4]]); p(); g.fill(); } });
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
  cell(SP.pallet, () => { icon(() => { g.beginPath(); rr(-R * 0.9, -R * 0.5, R * 1.8, R * 0.62, 5); rr(-R * 0.86, R * 0.12, R * 0.3, R * 0.34, 3); rr(-R * 0.15, R * 0.12, R * 0.3, R * 0.34, 3); rr(R * 0.56, R * 0.12, R * 0.3, R * 0.34, 3); }, 6, G(232)); g.strokeStyle = G(130); g.lineWidth = 4; g.beginPath(); for (const x of [-0.45, 0, 0.45]) { g.moveTo(R * x, -R * 0.46); g.lineTo(R * x, R * 0.08); } g.moveTo(-R * 0.86, -R * 0.2); g.lineTo(R * 0.86, -R * 0.2); g.stroke(); });
  cell(SP.goo, () => { const r = prng(5); icon(() => { g.beginPath(); for (let k = 0; k <= 48; k++) { const a = k * TAU / 48, q = R * (0.64 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2.2)); const x = Math.cos(a) * q, y = Math.sin(a) * q; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); }, 6); g.fillStyle = 'rgba(255,255,255,1)'; g.strokeStyle = G(170); g.lineWidth = 5; g.beginPath(); g.arc(-R * 0.06, -R * 0.04, R * 0.36, 3.5, 4.9); g.stroke(); });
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
  cell(SP.burst, () => {    // comic impact star
    const r = prng(23), pts = [];
    for (let k = 0; k < 16; k++) { const a = k * TAU / 16 + (r() - 0.5) * 0.14, q = k % 2 ? R * (0.5 + r() * 0.06) : R * (0.72 + r() * 0.16); pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
    icon(() => poly(pts), 9);
    g.save(); poly(pts); g.clip(); g.fillStyle = rad(R * 0.9, [[0, 0], [0.45, 0], [1, 0.3, 120]]); box(); g.restore();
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
  cell(SP.pow, () => {      // radial impact wedges
    const r = prng(41);
    for (let k = 0; k < 9; k++) {
      g.save(); g.rotate(k * TAU / 9 + (r() - 0.5) * 0.3);
      const l0 = R * (0.3 + r() * 0.1), l1 = R * (0.74 + r() * 0.2), w = R * (0.07 + r() * 0.04);
      icon(() => poly([[l0, -w * 0.5], [l1, 0], [l0, w * 0.5]]), 6);
      g.restore();
    }
  });
  // fire: soft lobed tongues with a hot heart (the heart is brighter, so one tint gives a body and a core)
  const tongue = (seed, tall) => {
    const r = prng(seed), lobes = [];
    for (let k = 0; k < 7; k++) { const u = k / 6; lobes.push([(r() - 0.5) * R * (0.9 - u * 0.75), R * (0.52 - u * (tall ? 1.36 : 1.1)), R * (0.5 - u * 0.36) * (tall ? 0.72 : 1)]); }
    for (const [x, y, q] of lobes) { g.fillStyle = rad(q, [[0, 0.55, 150], [0.6, 0.34, 120], [1, 0, 110]], x, y); box(); }
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, q] of lobes.slice(0, 5)) { g.fillStyle = rad(q * 0.62, [[0, 0.6], [0.5, 0.28], [1, 0]], x * 0.6, y + q * 0.12); box(); }
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = rad(R * 1.02, [[0, 1], [0.8, 1], [1, 0]]); box();
  };
  cell(SP.fire1, () => tongue(3, false));
  cell(SP.fire3, () => tongue(29, true));
  return texOf(cv);
}

export function paintDecals() {
  const { cv, g, cell, rad, lin, rr, poly, K } = sheet(256, DC_GRID);
  const R = 118, box = () => g.fillRect(-R - 6, -R - 6, 2 * R + 12, 2 * R + 12);
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const W = a => `rgba(255,255,255,${a})`;

  cell(DC.disc, () => { g.fillStyle = rad(R, [[0, 0.95], [0.45, 0.7], [0.8, 0.25], [1, 0]]); box(); });
  cell(DC.ring, () => { g.strokeStyle = 'rgba(16,14,20,0.55)'; g.lineWidth = 15; circ(0, 0, R * 0.9); g.stroke(); g.shadowColor = '#fff'; g.shadowBlur = 8; g.strokeStyle = '#fff'; g.lineWidth = 6; circ(0, 0, R * 0.9); g.stroke(); g.shadowBlur = 0; g.fillStyle = rad(R * 0.9, [[0, 0], [0.78, 0.02], [1, 0.12]]); circ(0, 0, R * 0.9); g.fill(); });
  cell(DC.shock, () => { g.fillStyle = rad(R, [[0, 0, 16], [0.6, 0, 16], [0.8, 0.5, 16], [0.94, 0.62, 16], [1, 0, 16]]); box(); g.fillStyle = rad(R, [[0, 0], [0.5, 0.02], [0.76, 0.3], [0.9, 1], [0.96, 0.8], [1, 0]]); box(); });
  cell(DC.rune, () => {
    g.fillStyle = rad(R * 0.92, [[0, 0.2], [0.8, 0.1], [1, 0.02]]); circ(0, 0, R * 0.92); g.fill();
    g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6;
    g.lineWidth = 6; circ(0, 0, R * 0.92); g.stroke(); g.lineWidth = 3; circ(0, 0, R * 0.74); g.stroke(); circ(0, 0, R * 0.3); g.stroke();
    g.lineWidth = 3.5; g.beginPath(); for (let k = 0; k < 24; k++) { const a = k * TAU / 24, r0 = R * (k % 2 ? 0.8 : 0.77), r1 = R * 0.89; g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); } g.stroke();
    for (const off of [0, Math.PI / 3]) { g.beginPath(); for (let k = 0; k < 3; k++) { const a = off + k * TAU / 3 - Math.PI / 2; g.lineTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72); } g.closePath(); g.stroke(); }
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6 - Math.PI / 2; circ(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72, R * 0.05); g.fillStyle = '#fff'; g.fill(); }
    g.lineWidth = 3; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6, x = Math.cos(a) * R * 0.5, y = Math.sin(a) * R * 0.5; g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); } g.stroke();
  });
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
  cell(DC.crack, () => { const r = prng(77); g.strokeStyle = '#fff'; for (let k = 0; k < 8; k++) { let a = k * TAU / 8 + r() * 0.4, x = 0, y = 0, lw = 7; g.beginPath(); g.moveTo(0, 0); const n = 4 + Math.floor(r() * 3); for (let s = 0; s < n; s++) { a += (r() - 0.5) * 0.9; const d = R * (0.12 + r() * 0.12); x += Math.cos(a) * d; y += Math.sin(a) * d; g.lineTo(x, y); } g.lineWidth = lw * (0.5 + r() * 0.5); g.stroke(); } g.fillStyle = rad(R * 0.3, [[0, 0.9], [1, 0]]); box(); });
  cell(DC.cone, () => {
    g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - Math.PI / 3, -Math.PI / 2 + Math.PI / 3); g.closePath(); g.clip();
    g.fillStyle = rad(R, [[0, 0], [0.1, 0.3], [0.7, 0.55], [0.93, 1], [1, 0.2]]); box();
    g.globalCompositeOperation = 'destination-out'; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 5; for (const q of [0.4, 0.62, 0.8]) { circ(0, 0, R * q); g.stroke(); }
    g.restore();
    g.strokeStyle = W(0.9); g.lineWidth = 4; g.beginPath(); for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * Math.PI / 3; g.moveTo(Math.cos(a) * R * 0.1, Math.sin(a) * R * 0.1); g.lineTo(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98); } g.stroke();
  });
  cell(DC.spiral, () => { g.shadowColor = '#fff'; g.shadowBlur = 8; g.strokeStyle = '#fff'; for (const off of [0, Math.PI]) { g.beginPath(); for (let k = 0; k <= 80; k++) { const t = k / 80, a = off + t * TAU * 1.6, r = R * (0.08 + 0.84 * t); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.lineWidth = 9; g.stroke(); } });
  cell(DC.splat, () => { const r = prng(31); g.fillStyle = '#fff'; g.beginPath(); for (let k = 0; k <= 22; k++) { const a = k * TAU / 22, q = R * (0.5 + 0.2 * Math.sin(k * 1.7) + 0.14 * r()); const x = Math.cos(a) * q, y = Math.sin(a) * q; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); for (let k = 0; k < 9; k++) { const a = r() * TAU, d = R * (0.7 + r() * 0.22); circ(Math.cos(a) * d, Math.sin(a) * d, R * (0.03 + r() * 0.06)); g.fill(); } g.globalCompositeOperation = 'destination-out'; g.fillStyle = rad(R * 0.6, [[0, 0.35], [1, 0]], -R * 0.1, -R * 0.1); box(); });
  cell(DC.reticle, () => {
    g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6; g.lineWidth = 7;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, R * 0.86, k * TAU / 4 + 0.22, (k + 1) * TAU / 4 - 0.22); g.stroke(); }
    g.shadowBlur = 0; g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * TAU / 4); poly([[R * 0.72, -R * 0.1], [R * 0.52, 0], [R * 0.72, R * 0.1]]); g.fill(); g.restore(); }
    g.fillStyle = rad(R * 0.82, [[0, 0], [0.6, 0.03], [1, 0.14]]); circ(0, 0, R * 0.82); g.fill();
  });
  cell(DC.hex, () => { const p = (r, o = 0) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + o; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }; g.fillStyle = W(0.12); p(R * 0.92); g.fill(); g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 7; g.lineWidth = 8; p(R * 0.92); g.stroke(); g.lineWidth = 3.5; p(R * 0.6, Math.PI / 6); g.stroke(); g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; g.moveTo(Math.cos(a + Math.PI / 6) * R * 0.6, Math.sin(a + Math.PI / 6) * R * 0.6); g.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); } g.stroke(); });
  cell(DC.scorch, () => { const r = prng(9); for (let k = 0; k < 12; k++) { const a = r() * TAU, d = k ? R * (0.15 + r() * 0.4) : 0, q = R * (0.3 + r() * 0.22); g.fillStyle = rad(q, [[0, 0.55], [0.6, 0.3], [1, 0]], Math.cos(a) * d, Math.sin(a) * d); box(); } });
  cell(DC.wave, () => { g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6; g.lineWidth = 6; g.beginPath(); for (let k = 0; k <= 180; k++) { const a = k * TAU / 180, r = R * (0.82 + 0.07 * Math.sin(a * 12)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.lineWidth = 2.5; circ(0, 0, R * 0.64); g.stroke(); });
  cell(DC.arrows, () => { g.strokeStyle = '#fff'; g.lineWidth = 10; g.shadowColor = '#fff'; g.shadowBlur = 5; for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * TAU / 8); g.beginPath(); g.moveTo(R * 0.9, -R * 0.13); g.lineTo(R * 0.72, 0); g.lineTo(R * 0.9, R * 0.13); g.moveTo(R * 0.66, -R * 0.1); g.lineTo(R * 0.52, 0); g.lineTo(R * 0.66, R * 0.1); g.stroke(); g.restore(); } });
  cell(DC.mat, () => {
    g.fillStyle = 'rgb(236,236,236)'; g.strokeStyle = K; g.lineWidth = 8; g.beginPath(); rr(-R * 0.94, -R * 0.6, R * 1.88, R * 1.2, 12); g.fill(); g.stroke();
    g.strokeStyle = 'rgb(120,120,120)'; g.lineWidth = 6; g.beginPath(); rr(-R * 0.8, -R * 0.46, R * 1.6, R * 0.92, 6); g.stroke();
    g.font = `900 ${R * 0.3}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgb(70,70,70)'; g.fillText('WELCOME', 0, R * 0.02);
  });
  return texOf(cv);
}
