// Character art. Portraits for the cinema scenes are painted from a union of ellipsoid
// heightfields: each pixel gets a surface normal, is lit from the upper left, quantised onto a
// 5-step ramp with Bayer dither, and back-lit with a hard rim. That is the Tecmo cut-scene look:
// heavy shading, rim light, black outline.
//
// Gameplay fighters come from the same shader: fighter(spec, pose, k) poses a skeleton (POSES,
// drawn facing right on a 40x56 grid with the feet at y 54), wraps every bone in shaded
// capsules, and adds hair, mask, sash and weapon. k scales the whole thing (0.6 gives a
// 24x34 sprite). Results are cached, so call it every frame.
import { canvas, P, RAMP, rampAt, rect, px, poly, ellipse, outline, spr, mix, line, ring } from './gfx.js';

// ----------------------------------------------------------------- blob shader
const LIGHT = (() => { const v = [-0.5, -0.62, 0.78], l = Math.hypot(...v); return v.map(x => x / l); })();
export function blob(g, parts, ramp, o = {}) {
  const L = o.L || LIGHT, amb = o.amb ?? 0.14, rimT = o.rimT ?? 0.62, bias = o.bias ?? 0;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of parts) { x0 = Math.min(x0, p.x - p.rx); x1 = Math.max(x1, p.x + p.rx); y0 = Math.min(y0, p.y - p.ry); y1 = Math.max(y1, p.y + p.ry); }
  const hAt = (x, y) => {
    let h = -1;
    for (const p of parts) {
      const dx = (x - p.x) / p.rx, dy = (y - p.y) / p.ry, d = dx * dx + (p.ey ? Math.abs(dy) ** p.ey : dy * dy);
      if (d < 1) { const v = (p.h ?? Math.min(p.rx, p.ry)) * Math.sqrt(1 - d) + (p.z || 0); if (v > h) h = v; }
    }
    return h;
  };
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
    const cx = x + 0.5, cy = y + 0.5, h = hAt(cx, cy);
    if (h < 0) continue;
    if (o.clip && !o.clip(x, y)) continue;
    const z = v => Math.max(0, v);
    const gx = (z(hAt(cx + 1, cy)) - z(hAt(cx - 1, cy))) / 2, gy = (z(hAt(cx, cy + 1)) - z(hAt(cx, cy - 1))) / 2;
    let nx = -gx, ny = -gy, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    let v = amb + Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * (1 - amb) + bias;
    let col = rampAt(ramp, v, x, y);
    if (o.rim && nx > rimT) col = o.rim;
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
}

// Paint rim light on the right-hand edge of everything opaque (2px), then outline.
export function rimPass(c, color, side = 1, thin = false) {
  const g = c.getContext('2d'), { width: w, height: h } = c;
  const d = g.getImageData(0, 0, w, h).data;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  g.fillStyle = color;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    if (!on(x + side, y) || (!thin && !on(x + 2 * side, y) && (x + y) % 2 === 0)) g.fillRect(x, y, 1, 1);
  }
}

// ----------------------------------------------------------------- busts
// spec: { skin: 'D'|'M'|'L'|ramp, hair, hairRamp, eyes, brow, mouth, outfit, cloth, rim, beard,
//         mask: ramp (a cloth wrap over nose and mouth), extras: [] }
const BW = 96, BH = 112, HX = 48, HY = 42;
const bustCache = new Map();
export function bust(spec, talk = false) {
  const key = JSON.stringify(spec) + talk;
  let c = bustCache.get(key);
  if (!c) { c = paintBust(spec, talk); bustCache.set(key, c); }
  return c;
}

function paintBust(sp, talk) {
  const [c, g] = canvas(BW, BH);
  const sk = typeof sp.skin === 'string' ? RAMP['skin' + sp.skin] : sp.skin || RAMP.skinM;
  const hr = sp.hairRamp || [P.ink, '#1a1214', '#2c1e1e', '#46302a', '#6a4a3a'];
  const cl = sp.cloth || RAMP.cloth;
  const ex = new Set(sp.extras || []);
  const robot = sp.robot;

  // Behind the head: long hair, wild hair, hoods.
  if (sp.hair === 'afro') blob(g, [{ x: HX, y: HY - 6, rx: 31, ry: 28, h: 26 }], hr);
  if (sp.hair === 'wild') blob(g, [{ x: HX, y: HY - 8, rx: 32, ry: 28, h: 24 }], hr, { clip: (x, y) => { const a = Math.atan2(y - HY + 8, x - HX), r = Math.hypot((x - HX) / 32, (y - HY + 8) / 28); return r < 0.8 + 0.2 * Math.abs(Math.sin(a * 7 + 1)) ** 0.6; } });
  if (sp.hair === 'long') blob(g, [{ x: HX, y: HY + 14, rx: 28, ry: 38, h: 20 }], hr, { clip: (x, y) => y < 96 });
  if (sp.hair === 'bun') blob(g, [{ x: HX + 2, y: HY - 26, rx: 11, ry: 9, h: 10 }, { x: HX, y: HY + 8, rx: 25, ry: 30, h: 18 }], hr, { clip: (x, y) => y < 80 });
  if (sp.hair === 'hood') blob(g, [{ x: HX, y: HY + 4, rx: 27, ry: 31, h: 24 }, { x: HX, y: HY - 18, rx: 18, ry: 16, h: 18, z: 4 }], sp.hoodRamp || cl);

  // Torso, then neck, then head.
  paintTorso(g, sp.outfit || 'jacket', cl, sk, sp);
  blob(g, [{ x: HX, y: HY + 27, rx: 9, ry: 11, h: 8 }], robot ? RAMP.steel : sk, { bias: -0.18 });
  const headParts = [
    { x: HX, y: HY - 4, rx: 19, ry: 20, h: 19 },
    { x: HX, y: HY + 6, rx: 17, ry: 17, h: 19, ey: 4 },
    { x: HX, y: HY + 19, rx: 8, ry: 4.5, h: 5, z: 12 },
    { x: HX - 8, y: HY + 8, rx: 8, ry: 7, h: 6, z: 12 }, { x: HX + 8, y: HY + 8, rx: 8, ry: 7, h: 6, z: 12 },
    { x: HX, y: HY + 7, rx: 2.6, ry: 6, h: 4, z: 18 },
    { x: HX, y: HY - 1, rx: 14, ry: 2.6, h: 2, z: 18 },
    { x: HX - 19.5, y: HY + 4, rx: 3, ry: 5.5, h: 4, z: 6 }, { x: HX + 19.5, y: HY + 4, rx: 3, ry: 5.5, h: 4, z: 6 },
  ];
  blob(g, headParts, robot ? (sp.skinRamp || RAMP.steel) : sk);

  // Hair on top.
  const hairline = x => 21 + Math.max(0, Math.abs(x - HX) - 9) * 0.95;
  if (['short', 'slick', 'afro', 'long', 'wild', 'bun'].includes(sp.hair)) {
    blob(g, [{ x: HX, y: HY - 6, rx: 20.5, ry: 20, h: 21 }], hr, { clip: (x, y) => y < hairline(x) + (sp.hair === 'long' ? 2 : 0) });
    if (sp.hair === 'slick') for (let i = 0; i < 9; i++) px(g, HX - 6 + i, HY - 24 + (i >> 2), hr[4]);
    if (sp.hair === 'long') for (const s of [-1, 1]) blob(g, [{ x: HX + s * 18, y: HY + 10, rx: 6, ry: 22, h: 6, z: 14 }], hr, { clip: (x, y) => y > HY - 14 });
    if (sp.hair === 'wild') for (let i = 0; i < 14; i++) { const a = -2.9 + i * 0.42, x = HX + Math.cos(a) * 22, y = HY - 6 + Math.sin(a) * 22; line(g, x, y, x + Math.cos(a) * 7, y + Math.sin(a) * 7, hr[i % 2 ? 1 : 3]); }
  }
  if (sp.hair === 'braids') {
    blob(g, [{ x: HX, y: HY - 6, rx: 20.5, ry: 20, h: 21 }], hr, { clip: (x, y) => y < hairline(x) });
    for (let x = HX - 16; x <= HX + 16; x += 4) for (let y = HY - 24; y < hairline(x) + HY - 44; y += 2) px(g, x + ((y >> 1) & 1), y, hr[4]);
  }
  if (sp.hair === 'beanie') {
    blob(g, [{ x: HX, y: HY - 9, rx: 22, ry: 19, h: 20 }, { x: HX, y: HY - 29, rx: 5, ry: 4, h: 4, z: 14 }], hr, { clip: (x, y) => y < HY - 7 });
    rect(g, HX - 21, HY - 11, 43, 4, hr[1]); for (let x = HX - 21; x < HX + 22; x += 2) px(g, x, HY - 10, hr[3]);
  }
  if (sp.hair === 'kufi') {
    blob(g, [{ x: HX, y: HY - 12, rx: 20.5, ry: 14, h: 16 }], hr, { clip: (x, y) => y < HY - 10 });
    for (let x = HX - 18; x < HX + 19; x += 3) for (let y = HY - 22; y < HY - 11; y += 3) px(g, x + (y % 2), y, hr[4]);
    rect(g, HX - 20, HY - 12, 41, 2, hr[2]);
  }
  if (sp.hair === 'bandana') {
    blob(g, [{ x: HX, y: HY - 9, rx: 21.5, ry: 18, h: 19 }], hr, { clip: (x, y) => y < HY - 6 + Math.abs(x - HX) * 0.1 });
    for (let i = 0; i < 6; i++) { px(g, HX - 10 + i * 4, HY - 18 + (i % 2) * 3, hr[4]); px(g, HX - 9 + i * 4, HY - 14, P.cream); }
    blob(g, [{ x: HX + 22, y: HY - 10, rx: 4, ry: 3, h: 3, z: 14 }], hr);
    line(g, HX + 23, HY - 8, HX + 30, HY + 4, hr[2]); line(g, HX + 24, HY - 8, HX + 33, HY + 1, hr[3]);
  }
  if (sp.hair === 'cap') {
    blob(g, [{ x: HX, y: HY - 10, rx: 21, ry: 16, h: 18 }], sp.capRamp || cl, { clip: (x, y) => y < HY - 9 });
    poly(g, [[HX - 21, HY - 10], [HX + 21, HY - 10], [HX + 30, HY - 5], [HX - 4, HY - 4]], (sp.capRamp || cl)[1]);
  }
  if (sp.hair === 'hood') {
    // Hood rim framing the face.
    blob(g, [{ x: HX, y: HY + 4, rx: 27, ry: 31, h: 24 }, { x: HX, y: HY - 18, rx: 18, ry: 16, h: 18, z: 4 }], sp.hoodRamp || cl, { clip: (x, y) => ((x - HX) / 20) ** 2 + ((y - HY - 3) / 24) ** 2 > 1 && y < 78 });
    for (const a of [-1.25, 1.25]) line(g, HX + Math.sin(a) * 23, HY - 4, HX + Math.sin(a) * 25, HY + 22, (sp.hoodRamp || cl)[1]);
  }
  if (sp.hair === 'helmet') {
    blob(g, [{ x: HX, y: HY - 8, rx: 23, ry: 20, h: 22 }], RAMP.steel, { clip: (x, y) => y < HY - 4, rim: P.red });
    poly(g, [[HX - 4, HY - 26], [HX, HY - 44], [HX + 4, HY - 26]], P.gold2); line(g, HX, HY - 44, HX, HY - 26, P.gold3);
    for (const s of [-1, 1]) poly(g, [[HX + s * 22, HY - 6], [HX + s * 30, HY + 14], [HX + s * 18, HY + 10]], P.s1);
  }

  // Beard.
  if (sp.beard === 'white') blob(g, [{ x: HX, y: HY + 18, rx: 17, ry: 15, h: 12, z: 6 }, { x: HX, y: HY + 34, rx: 11, ry: 16, h: 9, z: 4 }], [P.s1, P.s2, P.s3, P.s4, P.white], { clip: (x, y) => y > HY + 9 - (Math.abs(x - HX) < 6 ? 0 : 3) });
  if (sp.beard === 'goatee') blob(g, [{ x: HX, y: HY + 21, rx: 5, ry: 5, h: 4, z: 14 }], hr);

  // Face.
  paintFace(g, sp, sk, talk);

  // Mask: a cloth wrap from the nose down, knotted behind.
  if (sp.mask) {
    const mr = sp.mask === true ? RAMP.black : sp.mask;
    blob(g, [{ x: HX, y: HY + 14, rx: 20, ry: 14, h: 15, z: 10 }, { x: HX, y: HY + 26, rx: 14, ry: 8, h: 8, z: 8 }], mr, { clip: (x, y) => y > HY + 8 + (Math.abs(x - HX) > 15 ? -2 : 0) && y < HY + 34 });
    for (let x = HX - 13; x <= HX + 13; x++) px(g, x, HY + 9 + Math.round(Math.abs(x - HX) * 0.15), mr[3]);
    // Folds, which shift while the wearer speaks.
    const k = talk ? 1 : 0;
    line(g, HX - 9, HY + 16 + k, HX - 2, HY + 20 + k, mr[1]); line(g, HX + 2, HY + 20 + k, HX + 10, HY + 15 + k, mr[1]);
    line(g, HX - 6, HY + 25, HX + 6, HY + 25 - k, mr[1]);
  }

  // Eyewear and extras.
  const ey = HY + 4;
  if (sp.eyes === 'shades') {
    poly(g, [[HX - 15, ey - 3], [HX + 15, ey - 3], [HX + 14, ey + 2], [HX + 3, ey + 3], [HX, ey], [HX - 3, ey + 3], [HX - 14, ey + 2]], P.ink);
    rect(g, HX - 17, ey - 3, 34, 1, P.s1);
    for (let i = 0; i < 4; i++) { px(g, HX - 11 + i, ey - 2 + i, P.s3); px(g, HX + 5 + i, ey - 2 + i, P.s2); }
    px(g, HX + 10, ey - 1, P.white);
  }
  if (sp.eyes === 'visor') {
    for (let y = ey - 4; y <= ey + 3; y++) for (let x = HX - 19; x <= HX + 19; x++) { const t = (y - ey + 4) / 7; px(g, x, y, rampAt(sp.visorRamp || RAMP.sea, 0.9 - t * 0.7 + (x - HX) * 0.006, x, y)); }
    rect(g, HX - 19, ey - 5, 39, 1, P.s3); rect(g, HX - 19, ey + 4, 39, 1, P.s1);
  }
  if (sp.eyes === 'glasses') { for (const s of [-1, 1]) { ring(g, HX + s * 8 + 0.5, ey + 0.5, 5.5, P.gold1); px(g, HX + s * 8 - 2, ey - 2, P.white); } rect(g, HX - 3, ey - 1, 6, 1, P.gold1); }
  if (ex.has('headband')) {
    const bc = sp.bandCol || P.red;
    for (let x = HX - 20; x <= HX + 20; x++) { const y = HY - 13 + Math.round(((x - HX) / 20) ** 2 * 2); rect(g, x, y, 1, 4, (x + y) % 5 ? bc : mix(bc, P.white, 0.3)); }
    line(g, HX + 19, HY - 10, HX + 31, HY - 2, bc); line(g, HX + 19, HY - 9, HX + 29, HY + 4, bc); line(g, HX + 20, HY - 11, HX + 33, HY - 6, mix(bc, P.ink, 0.3));
  }
  if (ex.has('earring')) { px(g, HX - 20, HY + 11, P.gold3); px(g, HX - 20, HY + 12, P.gold2); }
  if (ex.has('chain')) for (let a = 0; a <= 1; a += 0.04) { const x = HX - 16 + a * 32, y = 88 + Math.sin(a * Math.PI) * 12; px(g, x, y, (a * 25 | 0) % 2 ? P.gold3 : P.gold2); px(g, x, y + 1, P.gold1); }
  if (ex.has('medallion')) { ellipse(g, HX, 102, 6, 6, P.gold1); ellipse(g, HX, 102, 5, 5, P.gold2); ellipse(g, HX, 102, 2, 2, P.ink); px(g, HX - 2, 99, P.gold3); }
  if (ex.has('beads')) for (let a = 0; a <= 1; a += 0.06) { const x = HX - 18 + a * 36, y = 84 + Math.sin(a * Math.PI) * 18; ellipse(g, x, y, 1.6, 1.6, (a * 17 | 0) % 4 === 0 ? P.red : P.brown2); px(g, x - 1, y - 1, P.tan); }
  if (ex.has('scar')) { line(g, HX - 13, ey - 7, HX - 8, ey + 5, mix(sk[1], P.red, 0.3)); }
  if (ex.has('dots')) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) px(g, HX - 6 + i * 6, HY - 16 + j * 3 - (i === 1 ? 1 : 0), sk[0]);
  if (ex.has('bowtie')) { poly(g, [[HX - 7, 80], [HX, 83], [HX - 7, 86]], P.red); poly(g, [[HX + 7, 80], [HX, 83], [HX + 7, 86]], P.red); rect(g, HX - 1, 82, 3, 3, P.blood); }
  if (ex.has('sword')) { for (let i = 0; i < 70; i++) { const x = HX - 40 + i * 0.55, y = 110 - i * 1.4; px(g, x, y, i < 12 ? P.brown2 : P.s4); px(g, x + 1, y, i < 12 ? P.brown1 : P.s2); } rect(g, HX - 37, 90, 8, 2, P.gold2); }

  rimPass(c, sp.rim || P.amber);
  outline(c, P.ink);
  return c;
}

function paintTorso(g, kind, cl, sk, sp) {
  const parts = [{ x: HX - 24, y: 100, rx: 22, ry: 15, h: 13 }, { x: HX + 24, y: 100, rx: 22, ry: 15, h: 13 }, { x: HX, y: 99, rx: 26, ry: 25, h: 19 }, { x: HX, y: 82, rx: 21, ry: 9, h: 8, z: 8 }];
  const clip = (x, y) => y < BH;
  if (kind === 'armor') {
    blob(g, parts, RAMP.steel, { clip });
    for (const s of [-1, 1]) blob(g, [{ x: HX + s * 30, y: 88, rx: 14, ry: 9, h: 9, z: 10 }], RAMP.gold, { clip });
    for (let y = 92; y < 112; y += 4) rect(g, HX - 18, y, 36, 1, P.s1);
    ellipse(g, HX, 98, 4, 4, P.red); px(g, HX - 1, 97, P.pink);
    return;
  }
  const ramp = kind === 'suit' ? (sp.cloth || [P.ink, P.s0, P.s1, P.s2, P.s3]) : kind === 'tux' ? [P.ink, P.ink, P.s0, P.s1, P.s2] : cl;
  blob(g, parts, ramp, { clip });
  if (kind === 'jacket' || kind === 'hoodie') {
    poly(g, [[HX - 9, 80], [HX + 9, 80], [HX, 100]], mix(ramp[1], P.ink, 0.3));
    line(g, HX, 100, HX, 111, ramp[1]);
    if (kind === 'jacket') { poly(g, [[HX - 9, 80], [HX - 16, 86], [HX - 3, 104]], ramp[3]); poly(g, [[HX + 9, 80], [HX + 16, 86], [HX + 3, 104]], ramp[2]); }
    if (kind === 'hoodie') { line(g, HX - 4, 84, HX - 5, 98, P.s3); line(g, HX + 4, 84, HX + 5, 98, P.s3); }
  }
  if (kind === 'tux' || kind === 'suit') {
    poly(g, [[HX - 10, 79], [HX + 10, 79], [HX, 106]], P.white);
    poly(g, [[HX - 10, 79], [HX - 2, 106], [HX - 15, 90]], ramp[2]); poly(g, [[HX + 10, 79], [HX + 2, 106], [HX + 15, 90]], ramp[1]);
    if (kind === 'suit') { poly(g, [[HX - 2, 82], [HX + 2, 82], [HX + 3, 100], [HX, 104], [HX - 3, 100]], sp.tie || P.red); }
  }
  if (kind === 'gi' || kind === 'robe') {
    // Crossover collar, left over right, and a sash.
    poly(g, [[HX - 9, 79], [HX + 1, 79], [HX + 12, 108], [HX + 4, 111]], sk[2]);
    poly(g, [[HX - 12, 80], [HX - 6, 79], [HX + 14, 104], [HX + 10, 110]], ramp[3]);
    line(g, HX - 7, 80, HX + 12, 106, ramp[4]);
    poly(g, [[HX + 8, 79], [HX + 14, 81], [HX - 2, 101], [HX - 6, 96]], ramp[2]);
    if (kind === 'robe') for (const s of [-1, 1]) line(g, HX + s * 20, 92, HX + s * 18, 111, ramp[1]);
  }
  if (kind === 'sweater') { blob(g, [{ x: HX, y: 80, rx: 11, ry: 5, h: 4, z: 14 }], ramp); for (let y = 90; y < 111; y += 4) for (let x = HX - 20; x < HX + 20; x += 4) px(g, x + (y >> 2) % 2 * 2, y, ramp[3]); }
}

function paintFace(g, sp, sk, talk) {
  const ey = HY + 4, dark = sk[0], mid = sk[1];
  const eyes = sp.eyes || 'normal';
  if (!sp.robot && eyes !== 'visor' && eyes !== 'shades') {
    for (const s of [-1, 1]) {
      const x = HX + s * 8;
      if (eyes === 'closed') { rect(g, x - 3, ey, 7, 1, dark); px(g, x - 3 * s, ey + 1, dark); continue; }
      if (eyes === 'narrow') { rect(g, x - 3, ey, 7, 2, P.cream); rect(g, x - (s < 0 ? 0 : 1), ey, 2, 2, sp.iris || P.ink); rect(g, x - 4, ey - 1, 9, 1, dark); continue; }
      rect(g, x - 3, ey - 1, 7, 3, P.cream);
      rect(g, x - (s < 0 ? 0 : 1), ey - 1, 2, 3, sp.iris || P.brown1);
      if (eyes === 'wide') { rect(g, x - 3, ey - 2, 7, 1, P.cream); px(g, x - (s < 0 ? 0 : 1), ey, P.ink); }
      px(g, x - (s < 0 ? 0 : 1), ey - 1, P.white);
      rect(g, x - 4, ey - (eyes === 'wide' ? 3 : 2), 9, 1, dark);
      px(g, x + 4 * s, ey - 1, dark);
      rect(g, x - 3, ey + 2, 7, 1, mid);
    }
  }
  if (sp.robot) {
    for (const s of [-1, 1]) { rect(g, HX + s * 8 - 4, ey - 2, 9, 5, P.ink); rect(g, HX + s * 8 - 3, ey - 1, 7, 3, sp.eyeCol || P.red); px(g, HX + s * 8 - 2, ey - 1, P.white); }
    for (let i = 0; i < 5; i++) rect(g, HX - 7 + i * 3, HY + 17, 2, talk ? 4 : 2, P.ink);
    return;
  }
  // Brows.
  const bw = sp.brow || 'flat', by = ey - 5;
  for (const s of [-1, 1]) {
    const x = HX + s * 8;
    if (eyes === 'visor') break;
    for (let i = -4; i <= 4; i++) {
      const dy = bw === 'angry' ? Math.round((i * s) * 0.45) : bw === 'up' ? -Math.round((i * s) * 0.4) - 1 : bw === 'sad' ? -Math.round((i * s) * 0.45) : 0;
      px(g, x + i, by + dy, sp.browCol || P.ink); px(g, x + i, by + dy + 1, sp.browCol || P.ink);
    }
  }
  if (sp.mask) return;
  // Mouth.
  const my = HY + 19;
  const m = talk ? 'open' : sp.mouth || 'line';
  if (m === 'line') { rect(g, HX - 5, my, 11, 1, dark); rect(g, HX - 3, my + 2, 7, 1, sk[3]); }
  if (m === 'smirk') { rect(g, HX - 5, my, 9, 1, dark); px(g, HX + 4, my - 1, dark); px(g, HX + 5, my - 2, dark); rect(g, HX - 3, my + 2, 7, 1, sk[3]); }
  if (m === 'frown') { rect(g, HX - 4, my, 9, 1, dark); px(g, HX - 5, my + 1, dark); px(g, HX + 5, my + 1, dark); }
  if (m === 'grin') { rect(g, HX - 7, my - 1, 15, 4, dark); rect(g, HX - 6, my - 1, 13, 2, P.white); rect(g, HX - 4, my + 2, 9, 1, P.red); }
  if (m === 'open') { ellipse(g, HX, my + 1, 4.5, 2.8, dark); rect(g, HX - 3, my - 1, 7, 1, P.cream); rect(g, HX - 2, my + 2, 5, 1, P.red); }
  if (m === 'o') { ellipse(g, HX, my + 1, 2.5, 3, dark); }
  if (sp.blush) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) px(g, HX + s * 11 + i - 2, ey + 6 + (i % 2), mix(sk[3], P.pink, 0.6)); }
}

// ----------------------------------------------------------------- the cast
// The Clan appear as the nine masked swordsmen of Shaolin: hooded, wrapped from the nose
// down, each with their own colours. Everyone else in the story is made up for the game.
const GOLD = [P.gold0, P.gold1, P.gold2, P.gold3, P.cream];
const SAFFRON = [P.brown1, '#8a4a0c', P.orange, P.amber, P.cream];
const JADE = [P.ink, P.forest, P.teal, P.cyan, P.ice];
const CRIMSON = ['#2a0608', P.blood, P.red, '#ff6a52', P.pink];
const MASK = RAMP.black;
export const CAST = {
  disciple: { name: 'THE DISCIPLE', skin: 'M', hair: 'short', eyes: 'normal', brow: 'angry', mouth: 'line', outfit: 'hoodie', cloth: RAMP.black, rim: P.amber, extras: ['headband'], bandCol: P.amber },
  elder: { name: 'THE ELDER', skin: 'L', hair: 'bald', beard: 'white', eyes: 'closed', brow: 'flat', outfit: 'robe', cloth: SAFFRON, rim: P.amber, extras: ['beads', 'dots'] },
  rza: { name: 'RZA', skin: 'D', hair: 'hood', hoodRamp: GOLD, eyes: 'narrow', brow: 'flat', mask: MASK, outfit: 'gi', cloth: RAMP.black, rim: P.amber, extras: ['beads'] },
  gza: { name: 'GZA', skin: 'D', hair: 'kufi', hairRamp: [P.ink, P.deep, P.s0, P.s1, P.s2], eyes: 'narrow', brow: 'flat', mask: MASK, outfit: 'gi', cloth: JADE, rim: P.cyan },
  odb: { name: "OL' DIRTY BASTARD", skin: 'D', hair: 'wild', hairRamp: [P.ink, '#120c0a', '#22160f', '#3a2618', '#5a3a24'], eyes: 'wide', brow: 'up', mask: CRIMSON, outfit: 'jacket', cloth: RAMP.denim, rim: P.red },
  deck: { name: 'INSPECTAH DECK', skin: 'D', hair: 'beanie', hairRamp: [P.ink, P.deep, P.navy, P.indigo, P.violet], eyes: 'normal', brow: 'angry', mask: MASK, outfit: 'hoodie', cloth: [P.ink, P.deep, P.navy, P.indigo, P.violet], rim: P.ice },
  raekwon: { name: 'RAEKWON', skin: 'D', hair: 'bandana', hairRamp: CRIMSON, eyes: 'narrow', brow: 'angry', mask: MASK, outfit: 'jacket', cloth: RAMP.khaki, rim: P.orange, extras: ['chain'] },
  ghost: { name: 'GHOSTFACE KILLAH', skin: 'D', hair: 'hood', hoodRamp: [P.ink, P.s0, P.s1, P.s3, P.white], eyes: 'normal', brow: 'angry', mask: [P.s1, P.s2, P.s3, P.s4, P.white], outfit: 'robe', cloth: [P.s1, P.s2, P.s3, P.s4, P.white], rim: P.white, extras: ['chain'] },
  meth: { name: 'METHOD MAN', skin: 'M', hair: 'cap', capRamp: [P.ink, P.forest, P.green, P.lime, P.cream], eyes: 'narrow', brow: 'up', mask: MASK, outfit: 'hoodie', cloth: [P.ink, P.forest, P.green, P.lime, P.cream], rim: P.lime },
  ugod: { name: 'U-GOD', skin: 'D', hair: 'braids', hairRamp: [P.ink, '#120c0a', '#22160f', '#3a2618', '#6a4a30'], eyes: 'normal', brow: 'flat', mask: MASK, outfit: 'gi', cloth: [P.ink, '#2a1a3a', P.violet, P.purple, P.pink], rim: P.purple },
  masta: { name: 'MASTA KILLA', skin: 'D', hair: 'bald', eyes: 'closed', brow: 'flat', mask: [P.ink, '#2a1608', P.brown2, P.brown3, P.tan], outfit: 'robe', cloth: SAFFRON, rim: P.cream, extras: ['beads'] },
  payola: { name: 'LORD PAYOLA', skin: 'L', hair: 'slick', hairRamp: [P.s0, P.s1, P.s2, P.s3, P.s4], eyes: 'shades', brow: 'angry', mouth: 'smirk', outfit: 'suit', cloth: [P.ink, '#1a1430', '#2a2050', '#3c3070', '#5a4a90'], tie: P.amber, rim: P.red, extras: ['chain', 'medallion'] },
  exec: { name: 'THE IRON EXECUTIVE', skin: 'L', hair: 'helmet', eyes: 'visor', visorRamp: RAMP.fire, outfit: 'armor', rim: P.red, mask: RAMP.steel },
  anr: { name: 'A&R ASSASSIN', skin: 'M', hair: 'slick', hairRamp: [P.ink, P.s0, P.s1, P.s2, P.s3], eyes: 'shades', brow: 'angry', mask: [P.s0, P.s1, P.s2, P.s3, P.s4], outfit: 'suit', tie: P.magenta, rim: P.magenta },
  neighbor: { name: 'MRS. ALVAREZ', skin: 'M', hair: 'bun', hairRamp: [P.s1, P.s2, P.s3, P.s4, P.white], eyes: 'glasses', brow: 'up', mouth: 'smirk', outfit: 'sweater', cloth: CRIMSON, rim: P.pink },
};

// ----------------------------------------------------------------- fighters
// Joints, facing right, on a 40x56 grid, feet at y 54.
const BASE = { hd: [21, 9], nk: [20, 15], ch: [20, 21], pv: [20, 31], sF: [22, 18], eF: [27, 23], hF: [31, 18], sB: [17, 18], eB: [15, 25], hB: [20, 22], hipF: [22, 32], kF: [27, 42], fF: [29, 53], hipB: [18, 32], kB: [14, 43], fB: [12, 53] };
const pz = o => Object.assign({}, BASE, o);
const CROUCH = { hd: [22, 18], nk: [21, 24], ch: [21, 29], pv: [20, 38], hipF: [22, 39], kF: [29, 44], fF: [29, 53], hipB: [18, 39], kB: [13, 46], fB: [12, 53] };
const LUNGE = { hd: [24, 9], nk: [23, 15], ch: [22, 21], pv: [20, 31], hipF: [22, 32], kF: [29, 42], fF: [32, 53], hipB: [18, 32], kB: [13, 43], fB: [9, 53] };
// sw: blade angle in radians (0 = forward, -PI/2 = straight up) for poses holding a sword.
export const POSES = {
  guard: BASE,
  breath: pz({ hd: [21, 10], nk: [20, 16], ch: [20, 22], sF: [22, 19], eF: [27, 24], hF: [31, 19], sB: [17, 19], eB: [15, 26], hB: [20, 23] }),
  walk1: pz({ kF: [26, 43], fF: [27, 53], kB: [15, 43], fB: [14, 53] }),
  walk2: pz({ hd: [21, 8], nk: [20, 14], ch: [20, 20], pv: [20, 30], kF: [23, 42], fF: [21, 53], kB: [19, 41], fB: [22, 51] }),
  run1: pz({ hd: [24, 10], nk: [23, 16], ch: [22, 22], pv: [20, 31], sF: [23, 18], eF: [20, 25], hF: [23, 30], sB: [20, 18], eB: [26, 22], hB: [31, 18], hipF: [21, 32], kF: [28, 39], fF: [30, 48], hipB: [19, 32], kB: [14, 42], fB: [7, 47] }),
  run2: pz({ hd: [24, 9], nk: [23, 15], ch: [22, 21], pv: [20, 30], sF: [23, 17], eF: [28, 21], hF: [32, 16], sB: [20, 17], eB: [17, 24], hB: [20, 29], hipF: [21, 31], kF: [21, 42], fF: [17, 52], hipB: [19, 31], kB: [26, 38], fB: [24, 47] }),
  punch: pz({ ...LUNGE, sF: [25, 18], eF: [31, 18], hF: [38, 18], sB: [19, 18], eB: [14, 24], hB: [18, 28] }),
  cross: pz({ ...LUNGE, sF: [24, 18], eF: [27, 25], hF: [25, 20], sB: [21, 18], eB: [29, 18], hB: [37, 17] }),
  uppercut: pz({ hd: [22, 7], nk: [21, 13], ch: [21, 19], pv: [20, 30], sF: [23, 16], eF: [29, 15], hF: [30, 5], sB: [18, 16], eB: [14, 23], hB: [18, 26], kF: [27, 41], fF: [29, 53], kB: [16, 42], fB: [13, 53] }),
  kick: pz({ hd: [15, 11], nk: [16, 17], ch: [18, 23], pv: [20, 32], sF: [19, 19], eF: [23, 23], hF: [26, 18], sB: [15, 19], eB: [10, 23], hB: [7, 20], hipF: [22, 32], kF: [30, 29], fF: [39, 25], hipB: [19, 33], kB: [18, 43], fB: [17, 53] }),
  lowkick: pz({ hd: [18, 10], nk: [18, 16], ch: [19, 22], pv: [20, 32], sF: [21, 18], eF: [26, 22], hF: [29, 17], sB: [16, 18], eB: [12, 24], hB: [16, 26], hipF: [22, 33], kF: [30, 39], fF: [38, 46], hipB: [19, 33], kB: [17, 43], fB: [16, 53] }),
  sweep: pz({ hd: [17, 25], nk: [17, 30], ch: [17, 35], pv: [19, 43], sF: [19, 32], eF: [24, 37], hF: [27, 42], sB: [15, 32], eB: [11, 38], hB: [9, 45], hipF: [21, 44], kF: [29, 49], fF: [38, 52], hipB: [17, 44], kB: [11, 49], fB: [15, 53] }),
  blockHigh: pz({ hd: [21, 10], sF: [22, 18], eF: [27, 12], hF: [24, 5], sB: [17, 18], eB: [19, 10], hB: [27, 7] }),
  blockMid: pz({ sF: [22, 18], eF: [27, 25], hF: [28, 16], sB: [17, 18], eB: [23, 26], hB: [25, 17] }),
  blockLow: pz({ ...CROUCH, sF: [23, 26], eF: [29, 31], hF: [31, 37], sB: [18, 26], eB: [23, 33], hB: [27, 38] }),
  crouch: pz({ ...CROUCH, sF: [23, 26], eF: [28, 30], hF: [30, 24], sB: [18, 26], eB: [17, 33], hB: [23, 29] }),
  dodgeL: pz({ hd: [13, 12], nk: [15, 18], ch: [17, 24], pv: [20, 32], sF: [19, 20], eF: [24, 23], hF: [25, 17], sB: [14, 21], eB: [12, 27], hB: [17, 25] }),
  hit: pz({ hd: [15, 11], nk: [16, 17], ch: [17, 23], pv: [19, 32], sF: [19, 19], eF: [24, 15], hF: [28, 12], sB: [14, 19], eB: [9, 16], hB: [6, 12], hipF: [21, 33], kF: [25, 43], fF: [27, 53], hipB: [18, 33], kB: [15, 43], fB: [12, 53] }),
  ko: pz({ hd: [5, 48], nk: [10, 48], ch: [15, 48], pv: [25, 49], sF: [14, 46], eF: [17, 41], hF: [21, 38], sB: [13, 49], eB: [8, 52], hB: [3, 52], hipF: [26, 48], kF: [32, 44], fF: [38, 51], hipB: [25, 50], kB: [32, 52], fB: [38, 53] }),
  jump: pz({ hd: [21, 6], nk: [20, 12], ch: [20, 18], pv: [20, 27], sF: [22, 14], eF: [27, 17], hF: [30, 12], sB: [17, 14], eB: [14, 19], hB: [19, 19], hipF: [22, 28], kF: [28, 31], fF: [25, 39], hipB: [18, 28], kB: [14, 34], fB: [17, 41] }),
  flykick: pz({ hd: [13, 10], nk: [15, 15], ch: [17, 20], pv: [21, 28], sF: [18, 17], eF: [23, 13], hF: [27, 10], sB: [14, 17], eB: [9, 21], hB: [6, 17], hipF: [23, 29], kF: [30, 34], fF: [38, 41], hipB: [19, 29], kB: [15, 36], fB: [20, 41] }),
  victory: pz({ sF: [22, 18], eF: [25, 11], hF: [26, 3], sB: [17, 18], eB: [12, 24], hB: [16, 29], kF: [24, 43], fF: [26, 53], kB: [16, 43], fB: [14, 53] }),
  bow: pz({ hd: [22, 10], sF: [22, 18], eF: [26, 24], hF: [27, 19], sB: [17, 18], eB: [22, 25], hB: [27, 20], hipF: [21, 32], kF: [22, 43], fF: [23, 53], hipB: [19, 32], kB: [18, 43], fB: [18, 53] }),
  stand: pz({ sF: [22, 18], eF: [23, 26], hF: [23, 33], sB: [18, 18], eB: [17, 26], hB: [17, 33], hipF: [21, 32], kF: [22, 43], fF: [23, 53], hipB: [19, 32], kB: [18, 43], fB: [18, 53] }),
  crane: pz({ hd: [20, 9], sF: [22, 17], eF: [29, 13], hF: [35, 9], sB: [17, 17], eB: [10, 13], hB: [4, 9], hipF: [22, 32], kF: [28, 31], fF: [27, 40], hipB: [19, 32], kB: [19, 43], fB: [19, 53] }),
  swordReady: pz({ sF: [22, 18], eF: [26, 24], hF: [29, 22], sB: [17, 18], eB: [21, 26], hB: [27, 23], sw: -1.1 }),
  swordHigh: pz({ hd: [20, 9], sF: [22, 18], eF: [23, 10], hF: [21, 4], sB: [17, 18], eB: [17, 10], hB: [20, 5], sw: -2.5 }),
  swordSlash: pz({ ...LUNGE, sF: [24, 18], eF: [30, 22], hF: [35, 25], sB: [19, 18], eB: [25, 25], hB: [33, 26], sw: 0.3 }),
  swordThrust: pz({ ...LUNGE, sF: [25, 18], eF: [31, 19], hF: [37, 19], sB: [19, 18], eB: [26, 21], hB: [35, 19], sw: 0 }),
  swordBlockHigh: pz({ hd: [21, 10], sF: [22, 18], eF: [27, 11], hF: [29, 6], sB: [17, 18], eB: [20, 9], hB: [27, 6], sw: Math.PI + 0.12 }),
  swordBlockMid: pz({ sF: [22, 18], eF: [27, 24], hF: [30, 22], sB: [17, 18], eB: [23, 26], hB: [28, 23], sw: -Math.PI / 2 }),
  swordBlockLow: pz({ ...CROUCH, sF: [23, 26], eF: [28, 31], hF: [31, 33], sB: [18, 26], eB: [24, 33], hB: [29, 34], sw: 1.25 }),
};

const LIMB = { ua: [2.9, 2.5], fa: [2.5, 2.2], th: [3.9, 3.3], sh: [3.2, 2.6] };
function capsule(a, b, r0, r1, k) {
  const out = [], d = Math.hypot(b[0] - a[0], b[1] - a[1]) * k, n = Math.max(2, Math.ceil(d / 1.4) + 1);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = (r0 + (r1 - r0) * t) * k;
    out.push({ x: (a[0] + (b[0] - a[0]) * t) * k + 1, y: (a[1] + (b[1] - a[1]) * t) * k + 1, rx: r, ry: r, h: r });
  }
  return out;
}

const fighterCache = new Map();
// spec: { skin, top, pants, shoes, sash, sleeves: 'long'|'short'|'none', head, hair (ramp),
//         band (headband colour), mask (colour), rim, weapon: 'sword'|'staff'|null, eye }
// head: 'bald' | 'short' | 'hood' | 'wild' | 'cap' | 'kufi' | 'bandana' | 'beanie' | 'helmet' | 'braids'
export function fighter(spec, pose = 'guard', k = 1) {
  const key = JSON.stringify(spec) + '|' + pose + '|' + k;
  let c = fighterCache.get(key);
  if (!c) { c = paintFighter(spec, POSES[pose] || BASE, k); fighterCache.set(key, c); }
  return c;
}
// The canvas size fighter() returns at scale k, and where the feet sit in it.
export const fighterSize = (k = 1) => ({ w: Math.ceil(40 * k) + 2, h: Math.ceil(56 * k) + 2, feet: Math.round(54 * k) + 1 });

function paintFighter(sp, J, k) {
  const { w, h } = fighterSize(k);
  const [c, g] = canvas(w, h);
  const sk = typeof sp.skin === 'string' ? RAMP['skin' + sp.skin] : sp.skin || RAMP.skinM;
  const top = sp.top || RAMP.black, pants = sp.pants || RAMP.black, hairR = sp.hair || [P.ink, '#141010', '#241a16', '#3a2a22', '#5a4030'];
  const X = v => v * k + 1;
  const arm = (s, e, hd, bias) => {
    const upper = sp.sleeves === 'none' ? sk : top, fore = sp.sleeves === 'long' || !sp.sleeves ? top : sk;
    blob(g, capsule(s, e, ...LIMB.ua, k), upper, { bias });
    blob(g, capsule(e, hd, ...LIMB.fa, k), fore, { bias });
    blob(g, [{ x: X(hd[0]), y: X(hd[1]), rx: 2.6 * k, ry: 2.6 * k, h: 2.6 * k }], sk, { bias });
  };
  const leg = (hp, kn, ft, bias) => {
    blob(g, capsule(hp, kn, ...LIMB.th, k), pants, { bias });
    blob(g, capsule(kn, ft, ...LIMB.sh, k), pants, { bias });
    const dir = ft[0] >= kn[0] - 1 ? 1 : -1;
    blob(g, [{ x: X(ft[0] + dir * 1.6), y: X(ft[1] - 1), rx: 3.4 * k, ry: 1.9 * k, h: 1.9 * k }], sp.shoes ? [P.ink, mix(sp.shoes, P.ink, 0.6), mix(sp.shoes, P.ink, 0.3), sp.shoes, mix(sp.shoes, P.white, 0.4)] : RAMP.black, { bias });
  };
  const blade = (hand, a) => {
    const dx = Math.cos(a), dy = Math.sin(a), L = 21;
    const pt = d => [X(hand[0] + dx * d), X(hand[1] + dy * d)];
    if (sp.weapon === 'staff') { const [x0, y0] = pt(-16), [x1, y1] = pt(18); line(g, x0, y0, x1, y1, P.brown2); line(g, x0 + 1, y0, x1 + 1, y1, P.brown1); return; }
    const [hx0, hy0] = pt(-4), [hx1, hy1] = pt(1);
    line(g, hx0, hy0, hx1, hy1, P.brown2);
    const [gx, gy] = pt(2); line(g, gx - dy * 2.5 * k, gy + dx * 2.5 * k, gx + dy * 2.5 * k, gy - dx * 2.5 * k, P.gold2);
    const [bx0, by0] = pt(3), [bx1, by1] = pt(L);
    line(g, bx0, by0, bx1, by1, P.s4);
    if (k >= 0.8) line(g, bx0 + (dy > 0 ? 1 : 0), by0 + (dy > 0 ? 0 : 1), bx1 + (dy > 0 ? 1 : 0), by1 + (dy > 0 ? 0 : 1), P.s2);
    px(g, bx1, by1, P.white);
  };
  const behindSword = J.sw != null && Math.cos(J.sw) < -0.3;
  if (sp.weapon && J.sw != null && behindSword) blade(J.hF, J.sw);
  // Far side, darker.
  leg(J.hipB, J.kB, J.fB, -0.22);
  arm(J.sB, J.eB, J.hB, -0.22);
  // Torso and hips.
  const tor = [...capsule(J.ch, J.pv, 6.2, 5.2, k), { x: X(J.ch[0]), y: X(J.ch[1] - 1), rx: 6.6 * k, ry: 5.6 * k, h: 6 * k }];
  blob(g, tor, top);
  blob(g, [{ x: X(J.pv[0]), y: X(J.pv[1] + 0.5), rx: 5.6 * k, ry: 3.8 * k, h: 4 * k }], pants);
  if (sp.sash) {
    const mx = J.ch[0] + (J.pv[0] - J.ch[0]) * 0.78, my = J.ch[1] + (J.pv[1] - J.ch[1]) * 0.78;
    const ang = Math.atan2(J.pv[1] - J.ch[1], J.pv[0] - J.ch[0]) + Math.PI / 2;
    for (let i = -5.5; i <= 5.5; i += 0.5) { const x = X(mx + Math.cos(ang) * i), y = X(my + Math.sin(ang) * i); rect(g, x, y, Math.max(1, Math.round(k)), Math.max(1, Math.round(2 * k)), sp.sash); }
    line(g, X(mx - 5), X(my), X(mx - 8), X(my + 6), sp.sash);
  }
  blob(g, capsule(J.nk, [J.nk[0], J.nk[1] + 3], 2.4, 2.6, k), sk, { bias: -0.15 });
  // Head and hair.
  const hx = J.hd[0], hy = J.hd[1], fwd = J.hd[0] >= J.nk[0] - 2 ? 1 : -1;
  const headPart = [{ x: X(hx), y: X(hy), rx: 4.8 * k, ry: 5.3 * k, h: 5 * k }];
  const hood = sp.head === 'hood';
  if (hood) blob(g, [{ x: X(hx - 1), y: X(hy + 0.5), rx: 6.2 * k, ry: 6.6 * k, h: 6 * k }], top);
  if (sp.head === 'wild') blob(g, [{ x: X(hx - 1.5), y: X(hy - 2), rx: 7.5 * k, ry: 6.5 * k, h: 6 * k }], hairR, { clip: (x, y) => { const a = Math.atan2(y - X(hy - 2), x - X(hx - 1.5)); return Math.hypot((x - X(hx - 1.5)) / (7.5 * k), (y - X(hy - 2)) / (6.5 * k)) < 0.75 + 0.25 * Math.abs(Math.sin(a * 5)); } });
  blob(g, headPart, sk);
  const capClip = (lim) => (x, y) => y < X(hy + lim);
  if (sp.head === 'short' || sp.head === 'braids') blob(g, [{ x: X(hx - 0.6), y: X(hy - 1.2), rx: 5.2 * k, ry: 5.1 * k, h: 5 * k }], hairR, { clip: (x, y) => y < X(hy - 1.6) || x < X(hx - 2.2) && y < X(hy + 1.5) });
  if (sp.head === 'kufi') blob(g, [{ x: X(hx), y: X(hy - 1.6), rx: 5 * k, ry: 4.2 * k, h: 4 * k }], hairR, { clip: capClip(-2) });
  if (sp.head === 'beanie') blob(g, [{ x: X(hx - 0.3), y: X(hy - 1.4), rx: 5.4 * k, ry: 5.4 * k, h: 5 * k }], hairR, { clip: capClip(-1.2) });
  if (sp.head === 'bandana') { blob(g, [{ x: X(hx - 0.3), y: X(hy - 1.2), rx: 5.2 * k, ry: 5 * k, h: 5 * k }], hairR, { clip: capClip(-1.4) }); line(g, X(hx - 4.5 * fwd), X(hy - 1.5), X(hx - 8 * fwd), X(hy + 2), hairR[2]); }
  if (sp.head === 'cap') { blob(g, [{ x: X(hx - 0.3), y: X(hy - 1.6), rx: 5.3 * k, ry: 4.6 * k, h: 5 * k }], hairR, { clip: capClip(-1.8) }); rect(g, X(hx + 1.5 * fwd - (fwd < 0 ? 5 : 0)), X(hy - 2.2), Math.round(5 * k), Math.max(1, Math.round(1.4 * k)), hairR[1]); }
  if (sp.head === 'helmet') { blob(g, [{ x: X(hx), y: X(hy - 1), rx: 5.8 * k, ry: 5.6 * k, h: 6 * k }], RAMP.steel, { clip: capClip(0.5) }); line(g, X(hx), X(hy - 6.5), X(hx - 2 * fwd), X(hy - 10), P.gold2); }
  if (hood) blob(g, [{ x: X(hx - 1), y: X(hy + 0.5), rx: 6.2 * k, ry: 6.6 * k, h: 6 * k }], top, { clip: (x, y) => ((x - X(hx + 1.6 * fwd)) / (3.6 * k)) ** 2 + ((y - X(hy + 0.8)) / (4.4 * k)) ** 2 > 1 });
  if (sp.mask) { blob(g, [{ x: X(hx + 0.6 * fwd), y: X(hy + 2.6), rx: 4.9 * k, ry: 2.9 * k, h: 4 * k, z: 1 }], [P.ink, mix(sp.mask, P.ink, 0.6), mix(sp.mask, P.ink, 0.3), sp.mask, mix(sp.mask, P.white, 0.35)], { clip: (x, y) => y >= X(hy + 0.6) }); }
  if (sp.band) { for (let i = -4.8; i <= 4.8; i += 0.5) rect(g, X(hx + i), X(hy - 2.4 + Math.abs(i) * 0.1), 1, Math.max(1, Math.round(0.9 * k)), sp.band); line(g, X(hx - 4.6 * fwd), X(hy - 2), X(hx - 9 * fwd), X(hy + 1), sp.band); }
  // Eye: a glint on the forward side.
  if (sp.head !== 'helmet' || true) {
    const ex = X(hx + 2.4 * fwd), eyy = X(hy - 0.4);
    if (k >= 0.9) { px(g, ex, eyy, sp.eye || P.white); px(g, ex + fwd, eyy, P.ink); } else px(g, ex, eyy, sp.eye || P.ink);
  }
  // Near side.
  leg(J.hipF, J.kF, J.fF, 0);
  arm(J.sF, J.eF, J.hF, 0);
  if (sp.weapon && J.sw != null && !behindSword) blade(J.hF, J.sw);
  rimPass(c, sp.rim || P.amber, 1, true);
  outline(c, P.ink);
  return c;
}

// The player and the usual crowd, as fighter specs. Stages can tweak copies of these.
export const FIGHTERS = {
  disciple: { skin: 'M', top: RAMP.black, pants: RAMP.black, shoes: P.tan, sash: P.amber, sleeves: 'short', head: 'short', band: P.amber, rim: P.amber },
  monk: { skin: 'L', top: [P.brown1, '#8a4a0c', P.orange, P.amber, P.cream], pants: [P.brown0, P.brown1, '#8a4a0c', P.orange, P.amber], shoes: P.s1, sash: P.brown2, sleeves: 'none', head: 'bald', rim: P.cream },
  clan: { skin: 'D', top: RAMP.black, pants: RAMP.black, shoes: P.s1, sash: P.amber, sleeves: 'long', head: 'hood', mask: '#2a2622', rim: P.amber },
  thug: { skin: 'L', top: [P.ink, '#1a1430', '#2a2050', '#3c3070', '#5a4a90'], pants: [P.ink, P.s0, P.s1, P.s2, P.s3], shoes: P.ink, sleeves: 'long', head: 'short', hair: [P.ink, P.s0, P.s1, P.s2, P.s3], mask: '#3a3733', rim: P.magenta },
  swordsman: { skin: 'L', top: [P.ink, '#2a0608', P.blood, P.red, '#ff6a52'], pants: RAMP.black, shoes: P.s1, sash: P.gold2, sleeves: 'long', head: 'kufi', hair: [P.ink, P.deep, P.s0, P.s1, P.s2], mask: '#1e1c1a', rim: P.red, weapon: 'sword' },
  boxer: { skin: 'L', top: RAMP.skinL, pants: [P.ink, P.blood, P.red, '#ff6a52', P.pink], shoes: P.white, sleeves: 'none', head: 'short', hair: [P.ink, P.brown0, P.brown1, P.brown2, P.brown3], rim: P.red },
};

// ----------------------------------------------------------------- small sprites
export const HEART = spr(`
.rr.rr.
rRRrRRr
rRwRRRr
rRRRRRr
.rRRRr.
..rRr..
...r...
`, { r: P.blood, R: P.red, w: P.pink }, { outline: true });

// A gold coin with a square hole, the old way.
export const COIN = spr(`
.oooo.
oOOOOo
oOkkOo
oOkkOo
oOOOOo
.oooo.
`, { o: P.gold1, O: P.gold2, k: P.ink }, { outline: true });

export const MIC = spr(`
.sss.
sSwSs
sSSSs
.sss.
..k..
..k..
.kkk.
`, { s: P.s1, S: P.s3, w: P.white, k: P.s2 }, { outline: true });
