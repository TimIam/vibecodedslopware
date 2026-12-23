// What you see past the water: low mangrove cays, a drowned church steeple, a leaning channel marker.
import * as THREE from 'three';
import { rng, fbm, noise2, lerp } from '../../core/util.js';
import { Batch, V, xf, along, canvasTex, instanced } from './mangrove_kit.js';
import { geom } from './mangrove_trees.js';

// A mangrove cay seen side on: prop roots, then rows of separate domed crowns, each built from leaf dabs that are lit
// from above and dark beneath, so the skyline is made of trees and not of cauliflower.
function treeline(seed, wide = 2048) {
  return canvasTex(wide, 256, (g, w, h) => {
    const r = rng(seed); g.clearRect(0, 0, w, h);
    const env = x => { const t = Math.min(1, Math.max(0, x / w)); return Math.pow(Math.sin(Math.PI * t), 0.5) * (0.34 + 0.62 * fbm(t * 7 + seed, 3, 4)) * h; };
    g.strokeStyle = 'rgb(58,50,40)'; for (let x = 40; x < w - 40; x += 5 + r() * 9) { g.lineWidth = 1 + r() * 2.4; const H = Math.min(env(x) * 0.7, 26 + r() * 22); g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (r() - 0.5) * 6, h - H, x + (r() - 0.5) * 34, h - H - 10); g.stroke(); }
    g.fillStyle = 'hsl(78 26% 8%)'; g.beginPath(); g.moveTo(10, h - 24); for (let x = 10; x <= w - 10; x += 12) g.lineTo(x, h - Math.max(24, env(x) * 0.84 - 6)); g.lineTo(w - 10, h - 24); g.fill();
    for (let row = 0; row < 4; row++) for (let x = 16 + r() * 20; x < w - 16; x += 13 + r() * 22) {
      const E = env(x), top = Math.max(18, E * (1 - row * 0.2) * (0.92 + r() * 0.15)), R = 17 + r() * 22 * Math.min(1, top / 90), ry = R * (0.5 + r() * 0.35), cy = h - top + ry, hue = 66 + r() * 30, base = 9 + row * 3.4, warm = r() < 0.1 ? 12 : 0;
      if (!row && r() < 0.5) { g.strokeStyle = 'rgb(48,42,34)'; g.lineWidth = 1.5 + r() * 2; g.beginPath(); g.moveTo(x, h - 12); g.lineTo(x + (r() - 0.5) * 10, cy); g.stroke(); }
      g.fillStyle = `hsl(${hue} 30% ${base * 0.8}%)`; g.beginPath(); g.ellipse(x, cy + ry * 0.2, R * 0.86, ry * 0.7, 0, 0, 7); g.fill(); g.fillRect(x - R * 0.7, cy, R * 1.4, Math.max(0, h - 26 - cy));
      for (let i = 0; i < 74; i++) { const a = r() * 6.283, q = Math.sqrt(r()), dx = Math.cos(a) * q, dy = Math.sin(a) * q, up = -dy * 0.5 + 0.5, s = 1.6 + r() * 3.4; g.fillStyle = `hsl(${hue - up * 14 - warm} ${26 + r() * 16}% ${base + up * 15 + r() * 7}%)`; g.beginPath(); g.ellipse(x + dx * R * 1.06, cy + dy * ry * 1.08, s * 1.5, s * 0.8, (r() - 0.5) * 1.2, 0, 7); g.fill(); }
    }
  });
}
export function horizon(ctx, time) {
  const group = new THREE.Group(), r = rng(88);
  const mats = [[3], [9], [21], [33, 1024], [14, 1024]].map(s => new THREE.MeshStandardMaterial({ map: treeline(...s), alphaTest: 0.45, roughness: 1, side: THREE.DoubleSide }));
  // each cay: three crossed-over curved strips so it keeps depth as you move
  const cay = (x, z, L, hgt, k) => {
    const face = Math.atan2(-x, -z);
    for (let s = 0; s < 3; s++) {
      const pos = [], nor = [], uv = [], idx = [], N = 14, dz = (s - 1) * L * 0.07, len = L * (1 - Math.abs(s - 1) * 0.2);
      for (let i = 0; i <= N; i++) for (const t of [0, 1]) { const u = i / N, a = (u - 0.5) * 2; pos.push(a * len / 2, t * hgt * (s === 0 ? 1.1 : 0.85) - 0.9, dz - a * a * L * 0.09); nor.push(a * 0.35, 0.75, 0.55); uv.push(u + s * 0.0, t); if (i && t) { const q = i * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
      const m = new THREE.Mesh(geom(pos, nor, uv, null, idx), L < 60 ? mats[3 + (k + s) % 2] : mats[(k + s) % 3]); m.position.set(x, 0, z); m.rotation.y = face; group.add(m);
    }
  };
  [[-150, 250, 130, 15], [120, 330, 170, 17], [290, 190, 150, 16], [-300, 120, 170, 17], [-60, 460, 240, 19], [-270, -160, 210, 19], [230, -200, 200, 18], [0, -330, 260, 21], [400, 20, 190, 18], [-420, 330, 220, 19], [72, 128, 34, 8.5], [-104, 66, 44, 9.5], [118, -30, 48, 10]].forEach((c, i) => cay(...c, i));

  // the drowned steeple: slate cone, louvred belfry, leaning, tide-stained
  const b = new Batch(61), S = ctx.surfaces;
  b.at(xf(-52, -1.6, 92, 0.05, 0.5, -0.1), () => {
    const W = 3.4, Hh = 6.2; for (let f = 0; f < 4; f++) b.at(xf(0, 0, 0, 0, f * Math.PI / 2), () => {
      for (let i = 0; i < 26; i++) { const y = 0.12 + i * 0.24, open = y > 3.3 && y < 5.3; if (!open) { if (r() > 0.05) b.board('clap', xf(0, y, W / 2, (r() - 0.5) * 0.02 - (r() < 0.07 ? 0.09 : 0), Math.PI / 2, 0).multiply(xf(0, 0, 0, 0, 0, 0.16)), 0.035, 0.26, W, { jit: 0.01, vary: 0.14 }); } else for (const s of [-1, 1]) b.board('clap', xf(s * (W / 2 - 0.42), y, W / 2, 0, Math.PI / 2).multiply(xf(0, 0, 0, 0, 0, 0.16)), 0.035, 0.26, 0.86, { vary: 0.14 }); }
      for (let i = 0; i < 8; i++) if (r() > 0.2) b.board('dark', xf((r() - 0.5) * 0.06, 3.45 + i * 0.24, W / 2 - 0.1, (r() - 0.5) * 0.1, Math.PI / 2, 0).multiply(xf(0, 0, 0, 0, 0, 0.7)), 0.02, 0.2, W - 1.7, {});
      b.board('clap', xf(W / 2, Hh / 2, W / 2, Math.PI / 2), 0.24, 0.24, Hh); b.board('clap', xf(0, Hh, W / 2 + 0.12, 0, Math.PI / 2), 0.4, 0.2, W + 0.7);
      // slated spire face
      const T = 8.4; for (let i = 0; i < 14; i++) { const t = i / 14, w = (W / 2 + 0.25) * (1 - t), y = Hh + 0.1 + t * T; for (let k = 0, m = Math.max(1, Math.round(w * 2 / 0.55)); k < m; k++) if (r() > 0.012 && noise2(k * 0.8 + f * 9, i * 0.7 + f * 5) < 0.8) b.board('slate', xf((k + 0.5) / m * w * 2 - w, y + 0.2, w + 0.01, Math.PI / 2 - 0.22 + (r() - 0.5) * 0.05), w * 2 / m - 0.02, 0.022, 0.74, { vary: 0.25, c: 0.004 }); }
    });
    b.geo('dark', xf(0, 10.2, 0, 0, Math.PI / 4), new THREE.ConeGeometry(2.3, 8.2, 4)); b.geo('dark', xf(0, 1.6, 0), new THREE.BoxGeometry(3.3, 3.2, 3.3));
    b.tube('irn', [V(0, 14.4, 0), V(0.05, 16.4, 0)], 0.05, { sides: 6 }); b.tube('irn', [V(0.03, 15.7, -0.5), V(0.03, 15.74, 0.5)], 0.045, { sides: 6 }); 
    b.lathe('irn', xf(0, 3.75, 0), [[0.62, 0], [0.6, 0.06], [0.46, 0.3], [0.38, 0.62], [0.28, 0.8], [0, 0.88]], { sides: 18, tint: [0.35, 0.36, 0.34] }); b.board('dark', xf(0, 4.8, 0, 0, Math.PI / 2), 0.16, 0.2, W);
  });
  // channel marker, crooked, near enough to read
  b.at(xf(15, -5.4, 74, 0.05, 0.3, 0.12), () => { b.tube('irn', [V(0, 0, 0), V(0, 8.2, 0)], 0.09, { sides: 8 }); b.board('mark', xf(0, 7.7, 0.1, 0, 0, Math.PI / 4), 0.8, 0.8, 0.03, { c: 0.01, tint: [0.9, 0.24, 0.14] }); b.board('mark', xf(0, 7.7, 0.12, 0, 0, Math.PI / 4), 0.56, 0.56, 0.03, { c: 0.01, tint: [0.95, 0.9, 0.8] }); });
  group.add(b.finish(n => ({
    clap: { material: S.get('painted', { vertexColors: true, color: 0xcfc8b4 }), age: 1 }, dark: { material: new THREE.MeshStandardMaterial({ color: 0x1d1813, roughness: 1 }), age: 0 },
    slate: { material: S.get('granite', { vertexColors: true, color: 0x5b625e }), age: 0.3 }, irn: { material: S.get('rust', { vertexColors: true }), age: 0.4 }, mark: { material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), age: 0.3 },
  }[n])));
  return group;
}
