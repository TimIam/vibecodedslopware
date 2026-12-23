// Tall narrow harbour houses, tiled roofs with fishtail ridge ends, gate, bell pavilion, lighthouse, stalls.
import { rng } from '../../core/util.js';
export const TIMBER = [0.3, 0.215, 0.165], RED = [0.34, 0.25, 0.24], TILE = [0.62, 0.72, 0.85], STONE = [0.72, 0.76, 0.8];
export const AMBER = [1, 0.5, 0.17], GOLD = [1, 0.62, 0.26], EMBER = [1, 0.27, 0.09], CREAM = [1, 0.74, 0.44], JADE = [0.35, 1, 0.68];
const PLASTERS = [[1, 0.95, 0.84], [0.92, 0.82, 0.66], [0.78, 0.5, 0.36], [0.62, 0.66, 0.66], [0.98, 0.9, 0.78], [0.86, 0.66, 0.42]];

// one tiled slope in the current frame: ridge along X, side s = +1 (towards +Z) or -1
export function slope(K, { W, run, rise, y, s = 1, lift = 0.22, half = 0, z0 = 0, verge = false, cols = Math.max(4, Math.round(W / 0.27)), courses = Math.max(2, Math.round(Math.hypot(run, rise) / 0.36)) }) {
  const prof = t => rise * (0.6 * t + 0.4 * t * t), q = s < 0 && W > 5 ? 2 : 4, bump = q === 2 ? [0, 0.07] : [0, 0.052, 0.07, 0.052], shade = K.R() * 9;
  K.grid('tile', cols * q, courses * 2, (u, v, i, j) => {
    const x = (u - 0.5) * W; let t, l;
    if (j === 0) { t = 0; l = -0.07; } else { const c = (j - 1) >> 1, odd = (j - 1) & 1; t = Math.min(1, (c + (odd ? 0.96 : 0)) / courses); l = odd ? 0 : 0.045; }
    const e = Math.abs(2 * u - 1), wob = Math.sin(x * 1.7 + shade) * 0.012 + Math.sin(t * 9 + x * 0.6 + shade) * 0.01;
    return [x, y + prof(t) + l + (j === 0 ? 0 : bump[i % q]) + lift * Math.pow(e, 6) * (1 - t) * (1 - t) + wob, z0 + s * run * (1 - t)];
  }, { flip: s < 0, uvf: (u, v) => [u * W, v * run * 1.15], col: K.tint(TILE, 0.12), colf: (u, v) => { const c = Math.floor(u * cols), r = Math.floor(v * courses); const h = Math.sin(c * 12.9 + r * 78.2 + shade) * 43758.5; return 0.72 + 0.42 * (h - Math.floor(h)) - (v < 0.02 ? 0.25 : 0); } });
  // soffit + rafters
  const up = (x, t) => lift * Math.pow(Math.abs(x) * 2 / W, 6) * (1 - t) * (1 - t), ns = W > 5 ? 8 : 6;
  K.grid('timber', ns, 3, (u, v) => { const x = Math.sin((u - 0.5) * Math.PI) * W / 2; return [x, y + prof(v) - 0.09 + up(x, v), z0 + s * run * (1 - v)]; }, { flip: s > 0, uv: [W, run], col: TIMBER.map(c => c * 0.75) });
  const n = Math.max(2, Math.round(W / 0.5)), a = Math.atan2(prof(0.45), run * 0.45);
  for (let i = 0; i <= n; i++) K.box('timber', 0.065, 0.09, run * 0.5, { x: (i / n - 0.5) * (W - 0.16), y: y + prof(0.2) - 0.13 + up((i / n - 0.5) * (W - 0.16), 0.2), z: z0 + s * run * 0.78, rx: s * a }, TIMBER, 0.008);
  if (verge) for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const t0 = i / 4, t1 = (i + 1) / 4, ya = prof(t0) + up(W / 2, t0), yb = prof(t1) + up(W / 2, t1), za = run * (1 - t0), zb = run * (1 - t1); K.box('timber', 0.05, 0.17, Math.hypot(za - zb, yb - ya) + 0.03, { x: e * W / 2, y: y + (ya + yb) / 2 - 0.03, z: z0 + s * (za + zb) / 2, rx: s * Math.atan2(yb - ya, za - zb) }, TIMBER, 0.01); }
  return prof;
}
export function fishtail(K, x, y, z, dir, k = 1) {
  const c = [0.62, 0.7, 0.8]; k *= 0.86; const p = (a, b, d = 0) => K.world(x + dir * a * k, y + b * k, z + d * k);
  K.tube('tile', [p(-0.35, 0), p(-0.05, 0.03), p(0.14, 0.14), p(0.2, 0.32), p(0.14, 0.47)], 0.1 * k, 8, { col: c, rf: v => (0.17 - 0.1 * v) * k });
  for (const d of [-1, 1]) K.tube('tile', [p(0.15, 0.4), p(0.13, 0.51, d * 0.07), p(0.05, 0.6, d * 0.18), p(0.03, 0.66, d * 0.25)], 0.07 * k, 6, { col: c, rf: v => (0.03 + 0.085 * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.12))) * k });
}
export function ridge(K, W, y, k = 1) {
  K.box('tile', W, 0.12 * k, 0.3 * k, { y: y + 0.05 }, [0.42, 0.48, 0.56], 0.02); K.box('tile', W - 0.05, 0.1 * k, 0.22 * k, { y: y + 0.15 * k + 0.01 }, [0.55, 0.62, 0.72], 0.02);
  K.tube('tile', [-0.5, -0.4, -0.2, 0, 0.2, 0.4, 0.5].map(t => K.world(t * W, y + 0.23 * k + Math.pow(Math.abs(t * 2), 4) * 0.1, 0)), 0.09 * k, 7, { col: [0.48, 0.55, 0.64] });
  fishtail(K, W / 2 - 0.05, y + 0.24 * k, 0, 1, k); fishtail(K, -W / 2 + 0.05, y + 0.24 * k, 0, -1, k);
}
export function win(K, w, h, x, y, z, cell, br = 1, { frame = true, power = 1, u0 = 0, u1 = 1 } = {}) {
  const cx = cell % 4, cy = cell < 4 ? 1 : 0;
  K.grid('window', 1, 1, (u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * h, z], { col: [br, br * (0.9 + K.R() * 0.12), br * (0.82 + K.R() * 0.2)], uvf: (u, v) => [(cx + 0.012 + (u0 + (u1 - u0) * u) * 0.976) / 4, (cy + 0.012 + v * 0.976) / 2] });
  if (frame) { const f = 0.07; K.box('timber', w + f * 2.6, f * 1.3, 0.13, { x, y: y + h / 2 + f / 2, z: z + 0.02 }, TIMBER); K.box('timber', w + f * 3, f, 0.2, { x, y: y - h / 2 - f / 2, z: z + 0.05 }, TIMBER); for (const s of [-1, 1]) K.box('timber', f, h, 0.11, { x: x + s * (w / 2 + f / 2), y, z: z + 0.02 }, TIMBER); }
  if (br > 0.25 && power) K.lamp(x, y - h * 0.1, z + 0.75, GOLD, 0.55 * w * h * br * power, 6);
}
export function noren(K, w, h, x, y, z, k, strips = 3) {
  const sw = w / strips;
  K.box('timber', w + 0.3, 0.05, 0.05, { x, y: y + 0.01, z }, [0.7, 0.5, 0.32], 0.012);
  for (let i = 0; i < strips; i++) { const ph = K.R() * 6; K.grid('cloth', 5, 5, (u, v) => [x - w / 2 + (i + 0.02 + u * 0.96) * sw, y - v * h, z + 0.02 + Math.sin(u * 7 + ph) * 0.025 * (0.3 + v) + v * v * 0.05 * Math.sin(ph)], { flip: true, both: true, uvf: (u, v) => [(k + 0.01 + 0.98 * (i + u) / strips) / 4, 1 - v], col: K.tint([1, 1, 1], 0.08) }); }
}

// front faces +Z in the current frame, origin at ground centre of the footprint
export function house(K, o) {
  const { w = 5, d = 6, floors = 2, shop = false, seed = 1, cloth = 0, balcony = false, side = true, back = false } = o, r = rng(seed * 977 + 5), P = o.plaster || PLASTERS[Math.floor(r() * PLASTERS.length)];
  const T = K.tint(TIMBER, 0.2), H0 = 2.75, H1 = 2.45, ph = 0.32, pick = () => r() < 0.17 ? 7 : [0, 1, 2, 3, 4][Math.floor(r() * 5)], br = () => 0.65 + r() * 0.5;
  // plinth of dressed stone
  for (const [L, z, yaw] of [[w + 0.3, d / 2, 0], [w + 0.3, -d / 2, 0], [d - 0.2, w / 2, 1], [d - 0.2, -w / 2, 1]]) { let x = -L / 2; while (x < L / 2 - 0.05) { const l = Math.min(L / 2 - x, 0.6 + r() * 0.6); K.box('stone', l - 0.015, ph + 0.5, 0.34, yaw ? { x: z, y: ph / 2 - 0.25, z: x + l / 2, ry: Math.PI / 2 } : { x: x + l / 2, y: ph / 2 - 0.25, z }, K.tint(STONE.map(c => c * 0.8), 0.18), 0.03); x += l; } }
  K.box('timber', w, 0.1, d, { y: ph - 0.03 }, T, 0.01);
  let y = ph;
  const total = ph + H0 + (floors - 1) * H1;
  for (let f = 0; f < floors; f++) {
    const h = f ? H1 : H0, inset = f ? 0.0 : 0, W = w - inset * 2;
    for (let s = 0; s < 4; s++) {
      const L = s % 2 ? d : W, off = s % 2 ? W / 2 : d / 2;
      K.push({ ry: s * Math.PI / 2 }).push({ y, z: off });
      const nb = Math.max(2, Math.round(L / 1.55)), bw = L / nb, front = s === 0;
      // wall: subdivided panels, stained towards the bottom
      if (!(front && f === 0 && shop)) K.grid('plaster', nb * 2, 4, (u, v) => [(u - 0.5) * L, v * h, -0.05], { uv: [L, h], col: P, colf: (u, v) => { const e = Math.min(v * h, (1 - v) * h); return (0.72 + 0.28 * Math.min(1, e / 0.7)) * (0.93 + 0.07 * Math.sin(u * 17 + seed * 3 + v * 4)); } });
      for (let i = 0; i <= nb; i++) if (!(front && f === 0 && shop) || i % nb === 0) K.box('timber', 0.15, h, 0.15, { x: (i / nb - 0.5) * (L - 0.12), y: h / 2 }, K.tint(T, 0.15), 0.018);
      K.box('timber', L + 0.12, 0.2, 0.18, { y: h - 0.1 }, T, 0.02); K.box('timber', L, 0.12, 0.16, { y: 0.06 }, T, 0.015);
      // wainscot of upright boards
      if (f === 0 && !front) { const n = Math.round(L / 0.24); for (let i = 0; i < n; i++) K.box('timber', L / n - 0.012, 0.95, 0.04, { x: ((i + 0.5) / n - 0.5) * L, y: 0.55, z: -0.02 }, K.tint(T.map(c => c * 1.1), 0.25), 0.006); K.box('timber', L, 0.07, 0.1, { y: 1.06 }, T); }
      if (front && f === 0) {
        if (shop) {
          // open shopfront: lit room set back behind a counter
          { const k = seed % 2, m = r() < 0.5; K.grid('shop', 1, 1, (u, v) => [(u - 0.5) * (L - 0.3), 0.18 + v * (h - 0.35), -1.15], { col: [1, 0.96, 0.92], uvf: (u, v) => [(k + 0.004 + 0.992 * (m ? 1 - u : u)) / 2, v] }); } K.grid('timber', 1, 1, (u, v) => [(u - 0.5) * (L - 0.2), h - 0.17, 0.05 - v * 1.2], { col: TIMBER, both: true, uv: [L, 1.2] }); K.lamp(0, 1.7, 0.5, GOLD, 5, 8); K.lamp(0, 1.9, -0.5, GOLD, 2.2, 4);
          for (const sx of [-1, 1]) K.grid('plaster', 1, 2, (u, v) => [sx * (L / 2 - 0.08), v * h, -1.15 + u * 1.15], { flip: sx < 0, uv: [1.15, h], col: P });
          K.box('timber', L - 0.3, 0.06, 0.55, { y: 0.85, z: -0.1 }, [0.75, 0.55, 0.38], 0.015); K.box('timber', L - 0.35, 0.8, 0.06, { y: 0.43, z: 0.08 }, T, 0.01);
          for (let i = 0; i < 7; i++) goods(K, (i / 6 - 0.5) * (L - 0.9), 0.89, -0.16 + r() * 0.12, r);
          noren(K, L - 0.7, 0.62, 0, h - 0.28, 0.12, cloth, 4);
        } else {
          const dx = (r() < 0.5 ? -1 : 1) * (L / 2 - 1.0);
          win(K, 1.25, 2.15, dx, 1.16, 0.02, 6, br()); K.box('stone', 1.6, 0.18, 0.55, { x: dx, y: -0.17, z: 0.42 }, STONE, 0.03);
          win(K, L - 2.7, 1.25, -dx * 0.62 * (L > 4.5 ? 1 : 1.1), 1.5, 0.03, pick(), br());
          if (r() < 0.6) noren(K, 1.2, 0.5, dx, 2.32, 0.14, Math.floor(r() * 4), 2);
        }
      } else if (front || (side && s % 2 && r() < 0.75) || (back && s === 2)) {
        const n = front ? (L > 5 ? 2 : 1 + (r() < 0.5)) : 1;
        for (let i = 0; i < n; i++) { const c = front && r() < 0.85 ? Math.floor(r() * 5) : pick(), ww = front ? Math.min(1.9, L / n - 0.7) : 1.1; win(K, ww, front ? 1.3 : 1.0, ((i + 0.5) / n - 0.5) * L * 0.96, 1.32, 0.03, c, c === 7 ? 1 : br()); }
        if (front && (balcony || r() < 0.35)) {
          const bL = L - 0.2; K.box('timber', bL, 0.08, 0.75, { y: 0.1, z: 0.45 }, T); for (const by of [0.45, 0.85]) K.box('timber', bL, 0.05, 0.06, { y: by, z: 0.78 }, [0.6, 0.3, 0.22]);
          const nb2 = Math.round(bL / 0.22); for (let i = 0; i <= nb2; i++) K.box('timber', 0.04, 0.75, 0.04, { x: (i / nb2 - 0.5) * bL, y: 0.48, z: 0.78 }, [0.6, 0.3, 0.22], 0.006);
          if (r() < 0.6) { const cw = 0.7 + r() * 0.5, cx = (r() - 0.5) * (bL - 1.2), c = Math.floor(r() * 4); K.grid('cloth', 4, 6, (u, v) => { const a = (v - 0.4) * 0.75, over = v > 0.4; return [cx + (u - 0.5) * cw, 0.89 - Math.abs(a) * (over ? 1 : 1.2) + Math.sin(u * 6) * 0.006, 0.78 + (over ? 0.05 : -0.04) + Math.sin(u * 9) * 0.014]; }, { flip: true, both: true, uvf: (u, v) => [(c + 0.05 + u * 0.4) / 4, 1 - v], col: [1, 1, 1] }); }
        }
      } else if (s % 2 && f > 0) for (const sx of [-1, 1]) K.box('timber', 0.1, Math.hypot(h, bw) * 0.92, 0.1, { x: sx * (L / 2 - bw / 2), y: h / 2, z: -0.01, rz: sx * Math.atan2(bw, h) }, T);
      // brackets
      if (front) for (const sx of [-1, 1]) K.box('timber', 0.09, 0.6, 0.09, { x: sx * (L / 2 - 0.1), y: h - 0.42, z: 0.22, rx: 0.8 }, T);
      K.pop().pop();
    }
    y += h;
    if (f === 0 && floors > 1) { slope(K, { W: w + 0.7, run: 1.15, rise: 0.5, y: y - 0.18, s: 1, z0: d / 2 - 0.05, lift: 0.1 }); K.box('tile', w + 0.5, 0.14, 0.16, { y: y + 0.36, z: d / 2 + 0.02 }, [0.5, 0.56, 0.66], 0.03); }
  }
  // roof
  const ov = 0.75, run = d / 2 + ov, rise = run * (0.62 + r() * 0.12), W = w + 1.1, y0 = total - 0.42;
  let prof; for (const s of [1, -1]) prof = slope(K, { W, run, rise, y: y0, s });
  ridge(K, W, y0 + rise);
  for (const s of [-1, 1]) {
    K.grid('plaster', 8, 4, (u, v) => { const z = (u - 0.5) * d, t = 1 - Math.abs(z) / run; return [s * (w / 2 - 0.04), total - 0.05 + v * Math.max(0, y0 + prof(t) - total - 0.06), z]; }, { flip: s > 0, uv: [d, rise], col: P.map(c => c * 0.85) });
    for (let i = 0; i < 3; i++) K.box('timber', 0.13, 0.13, Math.max(0.3, d * (0.92 - i * 0.33)), { x: s * w / 2, y: total + 0.05 + i * rise * 0.24 }, T); K.box('timber', 0.13, rise * 0.72, 0.13, { x: s * w / 2, y: total + rise * 0.33 }, T);
    if (floors > 1 || r() < 0.5) K.push({ ry: s * Math.PI / 2 }).push({ z: w / 2 }) && (win(K, 0.7, 0.55, 0, total + 0.75, 0.09, 4, 0.8), K.pop().pop());
    for (const q of [1, -1]) for (let i = 0; i < 4; i++) { const t0 = i / 4, t1 = (i + 1) / 4, za = q * run * (1 - t0), zb = q * run * (1 - t1), ya = prof(t0), yb = prof(t1), L = Math.hypot(za - zb, yb - ya); K.box('timber', 0.07, 0.24, L + 0.05, { x: s * (W / 2 - 0.03), y: y0 + (ya + yb) / 2 - 0.06 + (i === 0 ? 0.07 : 0), z: (za + zb) / 2, rx: q * Math.atan2(yb - ya, Math.abs(za - zb)) }, T, 0.012); }
  }
  if (r() < 0.5) { const cx = (r() - 0.5) * w * 0.5; K.box('stone', 0.5, 1.5, 0.45, { x: cx, y: y0 + rise * 0.75 + 0.4, z: -run * 0.35 }, [0.5, 0.42, 0.38]); K.box('tile', 0.68, 0.08, 0.62, { x: cx, y: y0 + rise * 0.75 + 1.3, z: -run * 0.35 }, TILE); }
  return { w, d, total, front: d / 2 };
}
// small things on counters and shelves
export function goods(K, x, y, z, r) {
  const k = r(), h = 0.12 + r() * 0.2;
  if (k < 0.35) { const c = [[0.42, 0.52, 0.46], [0.16, 0.24, 0.36], [0.46, 0.22, 0.12], [0.62, 0.56, 0.46]][Math.floor(r() * 4)], w = 0.8 + r() * 0.5; K.lathe('ceramic', [[0, 0], [0.05, 0], [0.078, h * 0.16], [0.094, h * 0.38], [0.088, h * 0.6], [0.06, h * 0.78], [0.038, h * 0.87], [0.04, h * 0.95], [0.052, h], [0.03, h * 0.97]].map(a => [a[0] * w, a[1]]), 14, { at: { x, y, z }, col: c, colf: (u, v) => v < 0.2 ? [0.9, 0.62, 0.48] : 0.8 + 0.35 * v }); }
  else if (k < 0.7) { K.lathe('straw', [[0, 0.02], [0.13, 0], [0.17, 0.09], [0.15, 0.09], [0.12, 0.03], [0, 0.03]], 12, { at: { x, y, z }, col: [0.85, 0.65, 0.42] }); const c = [[0.72, 0.2, 0.05], [0.42, 0.05, 0.04], [0.22, 0.3, 0.07], [0.62, 0.36, 0.09]][Math.floor(r() * 4)]; for (let i = 0; i < 6; i++) K.lathe('ceramic', [[0, 0.004], [0.026, 0.008], [0.041, 0.028], [0.04, 0.05], [0.024, 0.07], [0, 0.072]], 9, { at: { x: x + Math.cos(i * 1.05) * 0.075 * (i ? 1 : 0), y: y + 0.03 + (i ? 0 : 0.05), z: z + Math.sin(i * 1.05) * 0.075 * (i ? 1 : 0) }, col: K.tint(c, 0.2) }); }
  else { K.push({ x, y, z, ry: (r() - 0.5) * 0.7 }); const c = K.tint([0.62, 0.44, 0.3], 0.3), b = r() * 0.05; K.box('timber', 0.24, 0.075 + b, 0.17, { y: 0.0375 + b / 2 }, c, 0.008); K.box('timber', 0.252, 0.022, 0.182, { y: 0.088 + b }, c, 0.006); const q = K.tint([[0.42, 0.08, 0.06], [0.1, 0.17, 0.3], [0.5, 0.42, 0.28]][Math.floor(r() * 3)], 0.1); K.box('rope', 0.04, 0.102 + b, 0.186, { y: 0.051 + b / 2 }, q, 0); K.box('rope', 0.256, 0.102 + b, 0.022, { y: 0.051 + b / 2 }, q, 0); K.pop(); }
}

export function gate(K, W = 4.6, H = 4.3) {
  for (const s of [-1, 1]) {
    K.cyl('stone', 0.36, 0.3, 0.45, 12, { x: s * W / 2, y: -0.05 }, STONE, 0.04);
    K.push({ x: s * W / 2, rz: s * 0.035 }); K.cyl('red', 0.21, 0.17, H, 14, { y: 0.3 }, RED); K.cyl('metal', 0.225, 0.22, 0.5, 14, { y: 0.35 }, [0.5, 0.42, 0.3]); K.cyl('metal', 0.19, 0.19, 0.1, 14, { y: H - 1.05 }, [0.6, 0.5, 0.3]);
    K.box('red', 0.16, 1.9, 0.16, { y: 0.86, z: 0.44, rx: -0.32 }, RED); K.box('red', 0.16, 1.9, 0.16, { y: 0.86, z: -0.44, rx: 0.32 }, RED); K.pop();
  }
  K.box('red', W + 0.9, 0.24, 0.17, { y: H - 0.72 }, RED, 0.03); K.box('red', W + 1.4, 0.3, 0.3, { y: H + 0.22 }, RED, 0.03);
  for (let i = -2; i <= 2; i++) K.box('red', 0.13, 0.68, 0.13, { x: i * W / 5, y: H - 0.28 }, RED);
  for (let i = -5; i <= 5; i++) K.box('timber', 0.1, 0.13, 1.1, { x: i * (W + 1.1) / 10, y: H + 0.43 }, TIMBER);
  for (const s of [1, -1]) slope(K, { W: W + 2.1, run: 0.95, rise: 0.55, y: H + 0.5, s, lift: 0.3, verge: true });
  ridge(K, W + 2.1, H + 1.05, 1.1);
}
// open bell pavilion, square, roof as four curved slopes
export function pavilion(K, S = 3.4, H = 2.7) {
  K.box('stone', S + 1.16, 0.38, S + 1.16, { y: 0.08 }, STONE.map(c => c * 0.55), 0.03); K.box('stone', S + 1.9, 0.2, S + 1.9, { y: 0 }, STONE, 0.05);
  for (let j = 0, z = -(S + 1.2) / 2; j < 5; j++) { const d = (S + 1.2) / 5; let x = -(S + 1.2) / 2; while (x < (S + 1.2) / 2 - 0.05) { let w = Math.min((S + 1.2) / 2 - x, 0.85 + K.R() * 0.7); if ((S + 1.2) / 2 - x - w < 0.35) w = (S + 1.2) / 2 - x; K.box('stone', w - 0.014, 0.2, d - 0.014, { x: x + w / 2, y: 0.2 + (K.R() - 0.5) * 0.008, z: z + d / 2 }, K.tint([0.72, 0.75, 0.78], 0.2), 0.025, 0.005, '-y'); x += w; } z += d; }
  for (const x of [-1, 1]) for (const z of [-1, 1]) K.cyl('red', 0.15, 0.13, H, 12, { x: x * S / 2, y: 0.3, z: z * S / 2 }, RED);
  for (let s = 0; s < 4; s++) { K.push({ ry: s * Math.PI / 2 }); K.box('red', S + 0.7, 0.22, 0.15, { y: H + 0.05, z: S / 2 }, RED); K.box('red', S, 0.1, 0.1, { y: H - 0.35, z: S / 2 }, RED); for (let i = -4; i <= 4; i++) K.box('red', 0.05, 0.34, 0.05, { x: i * S / 9, y: H - 0.17, z: S / 2 }, RED); hipSlope(K, S / 2 + 1.0, 0.25, 1.75, H + 0.1); K.pop(); }
  K.lathe('metal', [[0, 0], [0.22, 0.02], [0.14, 0.16], [0.26, 0.34], [0.1, 0.56], [0.05, 0.9], [0, 1.0]], 12, { at: { y: H + 1.85 }, col: [0.95, 0.72, 0.35] });
  K.lathe('metal', [[0.36, 0], [0.42, 0.02], [0.38, 0.12], [0.34, 0.5], [0.31, 0.75], [0.2, 0.9], [0, 0.95]], 20, { at: { y: 1.25 }, col: [0.42, 0.5, 0.42] }); K.cyl('timber', 0.05, 0.05, 0.6, 8, { y: 2.18 }, TIMBER);
  K.box('timber', 1.5, 0.16, 0.16, { x: 1.1, y: 1.55 }, [0.7, 0.5, 0.35], 0.04);
}
export function hipSlope(K, half, topHalf, rise, y, up = 0.42) { // slope facing +Z, trapezoid from +-half to +-topHalf
  const cols = Math.round(half * 2 / 0.27), courses = 9, bump = [0, 0.05, 0.068, 0.05], pf = t => rise * (0.42 * t + 0.58 * t * t);
  K.grid('tile', cols * 4, courses * 2, (u, v, i, j) => { let t, l; if (!j) { t = 0; l = -0.07; } else { const c = (j - 1) >> 1, odd = (j - 1) & 1; t = Math.min(1, (c + (odd ? 0.96 : 0)) / courses); l = odd ? 0 : 0.045; }
    const w = half + (topHalf - half) * t, a = Math.abs(2 * u - 1); return [(u - 0.5) * 2 * w, y + pf(t) + l + (j ? bump[i % 4] : 0) + up * Math.pow(a, 5) * (1 - t) ** 2, w + 0.12 * Math.pow(a, 5) * (1 - t)]; },
  { uvf: (u, v) => [u * half * 2, v * 2.4], col: TILE, colf: (u, v) => { const h = Math.sin(Math.floor(u * cols) * 12.9 + Math.floor(v * courses) * 78.2) * 43758.5; return 0.72 + 0.4 * (h - Math.floor(h)); } });
  K.grid('timber', 4, 4, (u, v) => { const w = half + (topHalf - half) * v; return [(u - 0.5) * 2 * w, y + pf(v) - 0.1 + up * Math.pow(Math.abs(2 * u - 1), 5) * (1 - v) ** 2, w]; }, { flip: true, uv: [half * 2, 2], col: TIMBER });
  K.tube('tile', [0, 0.15, 0.3, 0.5, 0.75, 1].map(t => { const w = half + 0.06 + (topHalf - half) * t; return K.world(w, y + pf(t) + up * (1 - t) ** 2 + 0.1, w); }), 0.095, 6, { col: [0.5, 0.57, 0.66] });
}

// The lighthouse carries a giant paper-lantern lamp: ribbed glass in a lantern's shape
export function lighthouse(K) {
  const oct = [];
  for (let j = 0; j < 20; j++) { // courses of fitted stone, tapering
    const y = j * 0.5, r = 2.35 - 1.0 * Math.pow(y / 10, 0.75), n = 13; for (let i = 0; i < n; i++) { const a = (i + (j % 2) * 0.5) / n * Math.PI * 2, w = 2 * Math.PI * r / n; const da = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)), st = Math.PI / n; if (j < 5 && Math.abs(da) < st * 2.5) { if (Math.abs(da) > st * 1.5) { const b = Math.PI + Math.sign(da) * st * 2.5; K.box('stone', w / 2 + 0.02, 0.488, 0.42, { x: Math.sin(b) * (r - 0.19), y: y + 0.25, z: Math.cos(b) * (r - 0.19), ry: b }, K.tint([1.02, 1, 0.95], 0.13), 0.045, 0.008, '-z'); } continue; }
      K.box('stone', w + 0.02, 0.488, 0.42, { x: Math.sin(a) * (r - 0.19), y: y + 0.25, z: Math.cos(a) * (r - 0.19), ry: a }, K.tint(j % 6 === 5 ? [0.66, 0.38, 0.3] : [1.02, 1, 0.95], 0.13), 0.045, 0.008, '-z'); } }
  K.cyl('stone', 2.75, 2.65, 0.35, 24, { y: -0.12 }, STONE, 0.06);
  K.push({ ry: Math.PI }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) K.box('stone', 0.52 - (i % 2) * 0.05, 0.82, 0.62, { x: s * (0.86 - (i % 2) * 0.02), y: 0.3 + i * 0.83, z: 1.99 - i * 0.075, ry: s * 0.12 }, K.tint([0.84, 0.85, 0.86], 0.12), 0.04, 0.01); K.box('void', 1.6, 2.6, 0.05, { y: 1.3, z: 1.72 }, [1, 1, 1], 0); K.box('stone', 2.4, 0.46, 0.7, { y: 2.48, z: 1.92 }, [0.86, 0.87, 0.88], 0.05, 0.012); K.box('stone', 1.5, 0.2, 0.5, { y: 0.12, z: 2.3 }, STONE, 0.04); K.push({ z: 1.92 }); win(K, 1.0, 2.1, 0, 1.12, -0.02, 6, 1); K.pop(); for (let i = 0; i < 3; i++) win(K, 0.42, 0.7, 0, 4.1 + i * 2.1, 2.42 - Math.pow((4.1 + i * 2.1) / 10, 0.75), 4, 1.2); K.pop();
  for (let i = 0; i < 2; i++) { K.push({ ry: 0.6 + i * 2.2 }); win(K, 0.42, 0.7, 0, 5.2 + i * 1.6, 2.42 - Math.pow((5.2 + i * 1.6) / 10, 0.75), 4, 1.2); K.pop(); }
  const Y = 10; K.cyl('timber', 1.55, 2.15, 0.35, 16, { y: Y - 0.3 }, TIMBER); K.cyl('timber', 2.2, 2.2, 0.12, 20, { y: Y + 0.05 }, [0.6, 0.45, 0.34]);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; K.cyl('red', 0.035, 0.035, 0.95, 6, { x: Math.sin(a) * 2.1, y: Y + 0.15, z: Math.cos(a) * 2.1 }, RED); K.box('timber', 0.12, 0.7, 0.12, { x: Math.sin(a) * 1.65, y: Y - 0.45, z: Math.cos(a) * 1.65, ry: a, rx: 0.75 }, TIMBER); }
  for (const h of [0.6, 1.08]) { const p = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI * 2; p.push(K.world(Math.sin(a) * 2.1, Y + h, Math.cos(a) * 2.1)); } K.tube('red', p, 0.04, 6, { col: RED }); }
  K.cyl('metal', 0.95, 0.85, 0.3, 20, { y: Y + 0.17 }, [0.3, 0.27, 0.24]);
  // lamp body
  const prof = []; for (let i = 0; i <= 22; i++) { const t = i / 22; prof.push([0.82 + 0.62 * Math.pow(Math.sin(Math.PI * t), 0.62), Y + 0.42 + t * 2.5]); }
  K.lathe('beacon', prof, 32, { col: [1, 1, 1] });
  for (let i = 1; i < 22; i += 2) { const [r, y] = prof[i], p = []; for (let a = 0; a <= 32; a++) p.push(K.world(Math.cos(a / 32 * 6.28319) * (r + 0.02), y, Math.sin(a / 32 * 6.28319) * (r + 0.02))); K.tube('metal', p, 0.028, 5, { col: [0.2, 0.15, 0.12] }); }
  K.cyl('metal', 0.9, 0.95, 0.22, 20, { y: Y + 2.86 }, [0.3, 0.27, 0.24]);
  const cap = [[1.9, -0.05], [2.0, 0.0], [1.5, 0.28], [1.0, 0.62], [0.55, 1.05], [0.2, 1.5], [0, 1.62]]; K.lathe('tile', cap.map(([r, y]) => [r, y + Y + 3.02]), 48, { col: TILE, rFn: (u, j) => 1 + (j < 6 ? 0.018 * Math.cos(u * 24 * Math.PI * 2) + (j < 2 ? 0.05 * Math.cos(u * 8 * Math.PI * 2) : 0) : 0) }); K.lathe('timber', [[0, Y + 3.0], [1.99, Y + 3.0]], 24, { col: TIMBER });
  K.lathe('metal', [[0, 0], [0.12, 0.02], [0.2, 0.2], [0.06, 0.4], [0.03, 1.2], [0, 1.3]], 10, { at: { y: Y + 4.55 }, col: [0.9, 0.7, 0.35] });
  K.lamp(0, Y + 1.7, 0, GOLD, 30, 14); K.lamp(0, 2.7, -2.9, AMBER, 3, 8);
}
