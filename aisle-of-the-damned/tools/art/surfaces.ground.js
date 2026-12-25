// The ground tiles: what lies under your feet (js/scenery-detail.js lays them). Same brushes and rules as
// surfaces.paint.js, painted as seen from straight above: x runs east, y south. In a paving tile the mask (M) is not an
// under-colour but a random number per stone or board, from which the shader gives every repeat its own tones and lets
// single stones go missing where the paving frays out.
import { clamp, mix, ss, hash, rng } from './surfaces.kit.js';
const h3 = (id, s) => hash(id, 91, s);

export function groundRecipes({ courses, rrect }) {
  const G = {};
  const grit = (t, n, a = 0.3) => t.scatter(n, (x, y, r) => { const q = 0.004 + r() * 0.008; t.dab(x, y, q * 2, q * 1.7, r() * 3, { v: r() < 0.6 ? a : -a, h: 0.1 }, 0, 0); });
  // stones lying loose, big ones first, each with a lit crown; z0 how deep they sit
  const stones = (t, n, a, b, o = {}) => t.scatter(n, (x, y, r, q) => {
    const R = a + Math.pow(r(), o.pow ?? 2) * (b - a), sq = 0.6 + r() * 0.4, id = q * 13 + (o.s || 0) * 999, z0 = (o.z ?? 0.3) + r() * 0.2, v0 = (o.v ?? 0) + (r() - 0.5) * (o.vary ?? 0.8), w0 = (o.w ?? 0) + (r() - 0.5) * 0.22, k = 3 + (id % 3);
    t.stamp(x, y, R * 1.2, R * 1.2, r() * 6.3, (lx, ly, p) => {
      const an = Math.atan2(ly, lx), edge = R * (1 + 0.09 * Math.sin(an * k + id) + 0.06 * Math.sin(an * (k + 3) + id * 2)), d = Math.hypot(lx, ly / sq) / edge; if (d > 1) return null;
      const dome = Math.sqrt(1 - d * d * 0.9), plane = (lx * (h3(id, 1) - 0.5) + ly * (h3(id, 2) - 0.5)) / R; p.v = v0 - 0.25 + dome * 0.4 + plane * 0.45; p.w = w0; p.r = 0.85; p.m = 0; return z0 + dome * Math.min(0.5, R * (o.rise ?? 9)) + plane * 0.06;
    });
  });
  // blades of grass in tufts: dark at the root, light at the tip, no two tufts leaning the same way
  const tufts = (t, n, o = {}) => t.scatter(n, (x, y, r, q) => {
    const N = 6 + Math.floor(r() * 7), lean = r() * 6.3, v0 = (r() - 0.5) * 0.45, w0 = (r() - 0.5) * 0.16, z = 0.1 + r() * 0.3;
    for (let b = 0; b < N; b++) {
      const a = lean + (r() - 0.5) * (o.fan ?? 3.4), L = (o.len ?? 0.075) * (0.55 + r() * 0.8), w = (o.wid ?? 0.0062) * (0.7 + r() * 0.7), bend = (r() - 0.5) * L * 0.5, dry = r() < 0.07 ? 0.25 : 0, rx = (r() - 0.5) * 0.05, ry = (r() - 0.5) * 0.05, z1 = z + r() * 0.12, v1 = v0 + (r() - 0.5) * 0.4;
      t.stamp(x + rx + Math.cos(a) * L / 2, y + ry + Math.sin(a) * L / 2, L / 2, w * 1.3 + Math.abs(bend), a, (lx, ly, p) => {
        const u = lx / L + 0.5, c = (ly - bend * u * u) / (w * (1 - Math.pow(u, 1.8) * 0.92)); if (c < -1 || c > 1) return null;
        p.v = v1 - 0.72 + u * 1.05 + (c < 0 ? 0.14 : -0.1); p.w = w0 + u * 0.07 + dry; p.r = 0.92; return z1 + u * 0.34 + (1 - c * c) * 0.04;
      });
    }
  });
  const leaf = (t, x, y, R, a, v, w, g, z, mask = 0) => t.stamp(x, y, R, R * 0.5, a, (lx, ly, p) => {
    const u = lx / R, half = 0.46 * R * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - u * 0.35); if (Math.abs(ly) > half) return null;
    const rib = ss(0.0035, 0.001, Math.abs(ly)); p.v = v + (ly < 0 ? 0.2 : -0.16) - rib * 0.3 + u * 0.1; p.w = w; p.g = g; p.r = 0.75; p.m = mask; return z + Math.abs(ly) * 1.6;
  });

  // ---------------------------------------------------------------- living ground
  const turf = (t, dark = -1.0) => t.each((x, y, i) => { const b = t.fbm(x, y, 0.3, 0.3, 1); t.H[i] = 0.02 + b * 0.02; t.V[i] = dark + b * 0.2; t.W[i] = 0.1; t.R[i] = 0.97; });
  const lay = (t, a = 0.3) => t.each((x, y, i) => { t.V[i] += t.fbm(x, y, 0.6, 0.6, 21) * a; t.W[i] += t.fbm(x, y, 0.9, 0.9, 22) * 0.07; });
  G.gnd_grass = { depth: 0.05, edge: 0.3, cav: 0.8, r: 0.03, top: 0.1, k: 0, paint(t) { turf(t); tufts(t, 2900); lay(t); } };
  G.gnd_meadow = { depth: 0.05, edge: 0.3, cav: 0.8, r: 0.03, top: 0.1, k: 0, paint(t) {
    turf(t); tufts(t, 2100, { len: 0.085 });
    const r = t.r; for (let c = 0; c < 26; c++) { const cx = r() * t.sx, cy = r() * t.sy; for (let q = 0; q < 26; q++) { const a = r() * 6.3, d = Math.sqrt(r()) * 0.26, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, s = 0.011 + r() * 0.008, v = (r() - 0.3) * 0.5; for (let l = 0; l < 3; l++) { const b = a + l * 2.1; leaf(t, x + Math.cos(b) * s * 0.9, y + Math.sin(b) * s * 0.9, s, b, v, -0.03, 0.03, 0.72); } } }        // clover
    for (let q = 0; q < 60; q++) { const x = r() * t.sx, y = r() * t.sy, s = 0.008 + r() * 0.006; for (let l = 0; l < 5; l++) { const b = l * 1.257 + q; leaf(t, x + Math.cos(b) * s, y + Math.sin(b) * s, s, b, 1.05, r() < 0.5 ? 0.1 : -0.12, -0.05, 0.86); } t.dab(x, y, s * 1.6, s * 1.6, 0, { v: 0.2, w: 0.3 }, 0, 0); }
    lay(t);
  } };
  G.gnd_moss = { depth: 0.05, edge: 0.45, cav: 1.2, r: 0.04, top: 0.2, k: 0, paint(t) {
    turf(t, -0.65); const c = {};
    t.scatter(1050, (x, y, r, q) => { const R = 0.04 + Math.pow(r(), 1.8) * 0.13, sq = 0.75 + r() * 0.25, id = q * 31, z0 = r() * 0.2, v0 = (r() - 0.5) * 0.5, w0 = (r() - 0.45) * 0.2; t.stamp(x, y, R * 1.15, R * 1.15, r() * 3, (lx, ly, p) => { const an = Math.atan2(ly, lx), d = Math.hypot(lx, ly / sq) / (R * (1 + 0.08 * Math.sin(an * 3 + id) + 0.05 * Math.sin(an * 7 + id))); if (d > 1) return null; const m = Math.sqrt(1 - d * d * 0.95); p.v = v0 - 0.5 + m * 0.65; p.w = w0 + m * 0.05; p.r = 0.97; return z0 + m * (0.2 + R * 2.2); }); });
    t.each((x, y, i) => { t.cell(x, y, 0.02, 0.02, 0.95, 5, c); const tip = 1 - clamp(c.d / 0.012); t.H[i] += tip * 0.05; t.V[i] += (tip - 0.4) * 0.34; });
    tufts(t, 420, { len: 0.09, fan: 2.4 }); t.scatter(90, (x, y, r) => leaf(t, x, y, 0.016 + r() * 0.014, r() * 6.3, 0.1 + r() * 0.4, 0.2 + r() * 0.25, -0.03, 0.9)); lay(t);
  } };

  // ---------------------------------------------------------------- bare ground
  G.gnd_soil = { depth: 0.03, edge: 0.6, cav: 1.1, r: 0.04, top: 0.2, k: 4, paint(t) {
    const a = {}; t.each((x, y, i) => { const b = t.fbm(x, y, 0.8, 0.8, 1), m = t.fbm(x, y, 0.22, 0.22, 2), wx = x + m * 0.04; t.cell(wx, y, 0.09, 0.08, 0.95, 3, a); const crumb = ss(0.1, 0.6, m) * ss(0.002, 0.016, a.e); t.H[i] = 0.4 + b * 0.24 + m * 0.12 + crumb * 0.16; t.V[i] = b * 0.24 + m * 0.2 + crumb * (0.08 + (a.id - 0.5) * 0.4); t.W[i] = -b * 0.05 + (a.id2 - 0.5) * 0.05 * crumb; t.R[i] = 0.95; });
    stones(t, 260, 0.007, 0.034, { z: 0.5, v: 0.3, pow: 3 });
    t.scatter(90, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.09, 0.005, r() * 3.1, { v: r() < 0.6 ? 0.55 : -0.5, w: 0.08, h: 0.12 }, (r() - 0.5) * 0.02, 0)); grit(t, 900, 0.26);
  } };
  G.gnd_earth = { depth: 0.035, edge: 0.7, cav: 1.3, r: 0.035, top: 0.25, k: 4, paint(t) {                                                  // baked plates that curl at the rim, big cracks and fine ones
    const a = {}, c = {}; t.each((x, y, i) => {
      const wx = x + t.fbm(x, y, 0.4, 0.4, 1) * 0.12, wy = y + t.fbm(x, y, 0.4, 0.4, 2) * 0.12, zone = ss(-0.45, 0.35, t.fbm(x, y, 1.3, 1.3, 9)); t.cell(wx, wy, 0.5, 0.42, 0.95, 3, a); t.cell(wx, wy, 0.19, 0.16, 0.95, 4, c);
      const f = mix(1, ss(0.002, 0.018, a.e), zone), g = mix(1, 0.6 + 0.4 * ss(0, 0.008, c.e), zone), lip = ss(0.05, 0.016, a.e) * f * zone, b = t.fbm(x, y, 0.3, 0.3, 5);
      t.H[i] = f * (0.4 + lip * 0.12 + (a.id - 0.5) * 0.2) * g + b * 0.1; t.V[i] = (f - 1) * 1.1 + (g - 1) * 1.1 + (a.id - 0.5) * 0.34 * zone + (c.id - 0.5) * 0.16 * zone + lip * 0.18 + b * 0.2; t.W[i] = (a.id2 - 0.5) * 0.08 + (1 - f) * 0.04; t.R[i] = 0.93;
    }); stones(t, 110, 0.007, 0.026, { z: 0.5, v: 0.2, pow: 3 }); grit(t, 500, 0.22);
  } };
  G.gnd_gravel = { depth: 0.045, edge: 0.5, cav: 1.3, r: 0.03, top: 0.3, k: 0, paint(t) {
    t.each((x, y, i) => { const b = t.fbm(x, y, 0.4, 0.4, 1); t.H[i] = 0.04 + b * 0.05; t.V[i] = -0.7 + b * 0.2; t.W[i] = 0.08; t.R[i] = 0.97; });
    stones(t, 7000, 0.009, 0.034, { z: 0.05, vary: 0.55, pow: 2 }); stones(t, 170, 0.034, 0.066, { z: 0.14, v: 0.06, vary: 0.5, s: 1, rise: 5 }); lay(t, 0.34);
  } };
  G.gnd_sand = { depth: 0.022, edge: 0.4, cav: 0.7, r: 0.05, top: 0.35, k: 2, paint(t) {                                                  // wind ripples that fork and die out, shells and grit in the troughs
    t.each((x, y, i) => { const w = t.fbm(x, y, 1.05, 1.05, 1) * 0.42 + t.fbm(x, y, 0.5, 0.5, 3) * 0.1, n = 30, ph = (y / t.sy) * n + w * 5.5 + Math.sin(x / t.sx * 6.2832) * 0.8, f = ph - Math.floor(ph), rip = f < 0.68 ? f / 0.68 : (1 - f) / 0.32, amp = ss(-0.5, 0.4, t.fbm(x, y, 1.05, 0.8, 5)), b = t.fbm(x, y, 0.5, 0.5, 7); t.H[i] = 0.35 + ss(0, 1, rip) * 0.36 * amp + b * 0.14; t.V[i] = (rip - 0.5) * 0.3 * amp + b * 0.15; t.W[i] = -b * 0.03 - (1 - rip) * 0.04 * amp; t.R[i] = 0.92; });
    grit(t, 1500, 0.2); stones(t, 70, 0.006, 0.02, { z: 0.6, v: 0.45, pow: 3 });
  } };
  G.gnd_snow = { depth: 0.05, edge: 0.3, cav: 0.5, r: 0.09, top: 0.35, k: 3, paint(t) {                                                    // wind crust: long overlapping lips, soft hollows, glitter
    t.each((x, y, i) => { const b = t.fbm(x, y, 1.25, 0.8, 1), w = t.fbm(x, y, 0.8, 0.8, 4) * 0.5, ph = (y / t.sy) * 9 + (x / t.sx) * 4 + w * 2.6, f = ph - Math.floor(ph), id = 0, lip = ss(0, 0.86, f) * ss(1, 0.9, f), amp = ss(-0.1, 0.55, t.fbm(x, y, 1.0, 0.7, 6)), s = t.n(x + y, y, 0.05, 0.5, 8); t.H[i] = 0.4 + b * 0.3 + lip * 0.3 * amp + s * 0.03; t.V[i] = b * 0.12 + (lip - 0.4) * 0.17 * amp + s * 0.03; t.W[i] = b * 0.05 + (lip - 0.5) * 0.07 * amp; t.R[i] = 0.8; });
    t.scatter(500, (x, y, r) => { const q = 0.003 + r() * 0.004; t.dab(x, y, q * 2, q * 2, 0, { v: 0.4, r: -0.45 }, 0, 0); }); t.scatter(40, (x, y, r) => { const q = 0.014 + r() * 0.025; t.dab(x, y, q * 2.4, q * 1.8, r() * 3, { h: 0.2, v: 0.08 }, 0, 0.2); });
  } };
  G.gnd_asphalt = { depth: 0.012, edge: 0.6, cav: 1.1, r: 0.03, top: 0.2, k: 0, paint(t) {
    const a = {}; t.each((x, y, i) => { const b = t.fbm(x, y, 1, 1, 1), m = t.fbm(x, y, 0.25, 0.25, 2); t.cell(x, y, 0.022, 0.02, 0.95, 3, a); const st = ss(0.001, 0.006, a.e); t.H[i] = 0.42 + b * 0.16 + st * (0.08 + a.id * 0.14); t.V[i] = b * 0.24 + m * 0.12 + (st - 1) * 0.4 + (a.id > 0.86 ? 0.55 : (a.id2 - 0.5) * 0.4) * st; t.W[i] = (a.id3 - 0.5) * 0.07 - b * 0.03; t.R[i] = 0.9 - ss(0.2, 0.8, b) * 0.12; });
    t.scatter(7, (x, y, r) => t.crack(x, y, r() * 6.3, 0.5 + r() * 0.9, 0.007, { dark: 1.5, cut: 0.6, wander: 0.7, fork: 0.7, lip: 0.15 }));
  } };
  // cliffs and risers, seen from the side: beds of rock that step back, broken by joints
  G.gnd_rock = { depth: 0.16, edge: 0.8, cav: 1.4, r: 0.09, top: 0.55, k: 6, paint(t) {
    const c = {}, d = {}; const beds = 9; t.each((x, y, i) => {
      const w = t.fbm(x, y, 1.3, 0.5, 1) * 0.22, Y = (y + w) / t.sy * beds, row = Math.floor(Y), f = Y - row, id = ((row % beds) + beds) % beds; t.cell(x + h3(id, 1) * 4, y + w, 0.5 + h3(id, 2) * 0.01, t.sy / beds * 1.6, 0.95, 3, c); t.cell(x, y + w, 0.24, 0.16, 0.95, 4, d);
      const jx = ss(0.0, 0.05, c.e), under = ss(1, 0.8, f), brow = ss(0, 0.12, f), fac = (d.id - 0.5) * 0.3 + d.cy * (d.id2 - 0.5) * 1.6; t.H[i] = (0.35 + h3(id, 3) * 0.34 + (c.id - 0.5) * 0.26 + fac * 0.5) * (0.55 + 0.45 * under) * (0.7 + 0.3 * brow) * (0.6 + 0.4 * jx); t.V[i] = (h3(id, 4) - 0.5) * 0.5 + (c.id2 - 0.5) * 0.4 + fac * 0.7 - (1 - under) * 0.7 - (1 - jx) * 0.5 + ss(0.24, 0.02, f) * 0.28 + t.fbm(x, y, 0.3, 0.3, 7) * 0.2; t.W[i] = (h3(id, 5) - 0.45) * 0.22 + (c.id3 - 0.5) * 0.1; t.R[i] = 0.93;
    }); t.scatter(14, (x, y, r) => t.crack(x, y, 1.57 + (r() - 0.5) * 0.8, 0.3 + r() * 0.5, 0.008, { dark: 1.2, cut: 0.4 }));
  } };

  // ---------------------------------------------------------------- paving (M = one random number per stone)
  const joint = (t, x, y) => ({ h: 0.1 + t.n(x, y, 0.03, 0.03, 40) * 0.05 + t.fbm(x, y, 0.5, 0.5, 41) * 0.05, v: -0.95 + t.n(x, y, 0.025, 0.025, 42) * 0.3 });
  G.pave_cobble = { depth: 0.05, edge: 0.7, cav: 1.4, r: 0.04, top: 0.3, k: 4, paint(t) {
    const a = {}, c = {}; t.each((x, y, i) => {
      const wx = x + t.fbm(x, y, 0.5, 0.5, 1) * 0.05, wy = y + t.fbm(x, y, 0.5, 0.5, 2) * 0.05; t.cell(wx, wy, 0.31, 0.25, 0.5, 100, a); t.cell(x, y, 0.13, 0.11, 0.95, 4, c);
      const id = Math.floor(a.id * 1e6), rag = t.n(x, y, 0.05, 0.05, 6) * 0.005, f = ss(0.007, 0.024, a.e + rag), dome = ss(0, 0.105, a.e), fac = (c.id - 0.5) * 0.12 + c.cy * (c.id2 - 0.5) * 0.9, j = joint(t, x, y), tilt = a.cx * (h3(id, 1) - 0.5) + a.cy * (h3(id, 2) - 0.5);
      t.H[i] = mix(j.h, 0.4 + dome * 0.32 + (h3(id, 3) - 0.5) * 0.14 + fac * 0.5 + tilt * 0.8, f); t.V[i] = mix(j.v, (h3(id, 4) - 0.5) * 0.36 + dome * 0.16 + fac * 0.9 + tilt * 0.9 + t.fbm(x, y, 0.14, 0.14, 7) * 0.14, f); t.W[i] = mix(0.12, (h3(id, 5) - 0.45) * 0.12, f); t.R[i] = mix(0.98, 0.8, f); t.M[i] = h3(id, 6);
    }); grit(t, 260, 0.2);
  } };
  G.pave_flag = { depth: 0.04, edge: 0.85, cav: 1.4, r: 0.035, top: 0.25, k: 5, paint(t) {
    const c = {}; courses(t, 0.62, 0.5, 1.15, 23, (i, x, y, lx, ly, hw, hh, id0) => {
      let id = id0; if (h3(id, 20) < 0.28 && hw > 0.3) { const cut = (h3(id, 21) - 0.5) * hh * 0.7; if (ly < cut) { ly -= (cut - hh) / 2; hh = (cut + hh) / 2; id += 5000; } else { ly -= (cut + hh) / 2; hh = (hh - cut) / 2; id += 9000; } }              // some slabs are laid as two
      const wob = t.fbm(x, y, 0.2, 0.2, 1) * 0.013 + t.n(x, y, 0.05, 0.05, 2) * 0.004, e = rrect(lx, ly, hw - 0.012, hh - 0.012, 0.03 + h3(id, 9) * 0.03) + wob; t.cell(x, y, 0.24, 0.2, 0.95, 4, c);
      const chip = ss(0.55, 0.95, t.n(x, y, 0.17, 0.17, 8)) * ss(0.1, 0, e), f = ss(0.0, 0.022, e - chip * 0.05), fac = (c.id - 0.5) * 0.12 + (c.cx * (c.id2 - 0.5) + c.cy * (c.id3 - 0.5)) * 0.7, tilt = lx * (h3(id, 1) - 0.5) * 0.5 + ly * (h3(id, 2) - 0.5) * 0.5, j = joint(t, x, y);
      t.H[i] = mix(j.h, 0.68 + (h3(id, 3) - 0.5) * 0.2 + fac * 0.45 + tilt - chip * 0.3, f); t.V[i] = mix(j.v, (h3(id, 4) - 0.5) * 0.34 + fac * 0.9 + tilt * 0.5 + t.fbm(x, y, 0.35, 0.35, 6) * 0.2, f); t.W[i] = mix(0.12, (h3(id, 5) - 0.45) * 0.12 + t.fbm(x, y, 0.5, 0.5, 9) * 0.05, f); t.R[i] = mix(0.98, 0.78, f); t.M[i] = h3(id, 6);
    }, 0.45);
    t.scatter(12, (x, y, r) => t.crack(x, y, r() * 6.3, 0.25 + r() * 0.5, 0.005, { dark: 1.1, cut: 0.4, wander: 0.6 })); t.scatter(200, (x, y, r) => t.dab(x, y, 0.04 + r() * 0.1, 0.008, r() * 3.1, { h: -0.03, v: r() < 0.5 ? 0.16 : -0.16 }, 0, 0.3)); grit(t, 240, 0.18);
  } };
  G.pave_plank = { depth: 0.045, edge: 0.8, cav: 1.5, r: 0.03, top: 0.2, k: 3, paint(t) {
    courses(t, 0.267, 1.3, 2.4, 31, (i, x, y, lx, ly, hw, hh, id) => {
      const e = rrect(lx, ly, hw - 0.004, hh - 0.011, 0.012) + t.n(x, y, 0.2, 0.03, 2) * 0.004, f = ss(0, 0.011, e), sag = t.fbm(x + h3(id, 7) * 3, y, 0.7, 0.05, 3), gr = t.n(x + h3(id, 8) * 3, y, 0.5, 0.012, 4), knot = ss(0.62, 0.8, t.n(x + id, y, 0.22, 0.09, 5)), end = ss(0.1, 0, hw - Math.abs(lx)), nail = ss(0.013, 0.009, Math.hypot(hw - 0.07 - Math.abs(lx), hh * 0.5 - Math.abs(ly)));
      t.H[i] = f * (0.7 + (h3(id, 1) - 0.5) * 0.2 + sag * 0.07 + gr * 0.05 - knot * 0.05) - nail * 0.12; t.V[i] = f * ((h3(id, 2) - 0.5) * 0.4 + sag * 0.24 + gr * 0.2 - knot * 0.5 - end * 0.2) - (1 - f) * 1.8 - nail * 1.2; t.W[i] = f * ((h3(id, 3) - 0.5) * 0.12 + knot * 0.06); t.R[i] = 0.86; t.M[i] = h3(id, 6);
    });
    t.scatter(60, (x, y, r) => t.crack(x, y, (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.06, 0.15 + r() * 0.4, 0.004, { dark: 1.1, cut: 0.35, wander: 0.12, fork: 0 }));
  } };
  // one course of dressed setts, 6 to a tile: bent into the rings, borders and spokes of a square
  G.pave_band = { depth: 0.04, edge: 0.9, cav: 1.4, r: 0.03, top: 0.2, k: 4, paint(t) {
    const c = {}, n = 6, w = t.sx / n; t.each((x, y, i) => {
      const id = Math.floor(x / w), lx = x - (id + 0.5) * w, ly = y - t.sy / 2, e = rrect(lx, ly, w / 2 - 0.012, t.sy / 2 - 0.016, 0.035) + t.fbm(x, y, 0.15, 0.15, 1) * 0.008, f = ss(0, 0.022, e); t.cell(x, y, 0.16, 0.15, 0.95, 4, c); const fac = (c.id - 0.5) * 0.14 + c.cy * (c.id2 - 0.5) * 0.8, j = joint(t, x, y);
      t.H[i] = mix(j.h, 0.72 + (h3(id, 3) - 0.5) * 0.14 + fac * 0.5, f); t.V[i] = mix(j.v, (h3(id, 4) - 0.5) * 0.3 + fac + t.fbm(x, y, 0.3, 0.3, 6) * 0.18, f); t.W[i] = mix(0.12, (h3(id, 5) - 0.5) * 0.08, f); t.R[i] = mix(0.98, 0.76, f); t.M[i] = h3(id, 6);
    });
  } };
  // what the wind leaves on a square: leaves, petals, straw, a twig. M = where something lies; colour is laid on a mid brown
  G.gnd_litter = { depth: 0.02, edge: 0.2, cav: 0.4, r: 0.02, top: 0.1, k: 0, paint(t) {
    t.each((x, y, i) => { t.H[i] = 0.05; t.R[i] = 0.9; }); const r = rng(77);
    for (let c = 0; c < 46; c++) { const cx = r() * t.sx, cy = r() * t.sy, n = 1 + Math.floor(Math.pow(r(), 2.2) * 13), spread = 0.05 + n * 0.022; for (let q = 0; q < n; q++) { const kind = r(), x = cx + (r() - 0.5) * 2 * spread, y = cy + (r() - 0.5) * 2 * spread; leaf(t, x, y, 0.036 + r() * 0.03, r() * 6.3, (r() - 0.4) * 1.0, kind < 0.55 ? 0.12 + r() * 0.3 : kind < 0.8 ? -0.05 : 0.45, kind > 0.55 && kind < 0.8 ? 0.22 : 0, 0.4 + r() * 0.3, 1); } }
    for (let q = 0; q < 34; q++) t.dab(r() * t.sx, r() * t.sy, 0.07 + r() * 0.13, 0.008, r() * 3.1, { h: 0.4, v: r() < 0.5 ? 0.7 : -0.7, m: 1 }, (r() - 0.5) * 0.03, 0);
  } };
  return G;
}
