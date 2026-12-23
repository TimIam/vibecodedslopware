// The Grand Closing's upper walls (docs/DUNGEONS-2.md): what hangs on the bulkhead between the shopfronts' white strip and the
// ceiling, for those who walk among it. From above it is all cut away, so nothing here may matter to the way. One mesh a room.
import * as THREE from 'three';
import { Kit, wide, tallC } from './grand_closing-models.js';

const LOW = 4.9, PIPE = '#6a1f16', DUCT = '#7d898a', WIRE = '#0f1214', GLASS = '#16262e';

/** Someone behind the glass: the outline of a mannequin, flat, a hand on the pane. */
function figure(k, x, y, z, s, g, lean) {
  const o = { group: g, m: [1, 0, 0], shade: 0, b: 0 }, C = '#020304'; k.geo(new THREE.CircleGeometry(0.115 * s, 10), C, { ...o, at: [x + lean * 0.1, y + 1.02 * s, z] });
  k.geo(new THREE.ShapeGeometry(new THREE.Shape([[-0.30, 0], [-0.27, 0.62], [-0.2, 0.80], [-0.05, 0.86], [-0.045, 0.94], [0.045, 0.94], [0.05, 0.86], [0.2, 0.80], [0.27, 0.62], [0.30, 0]].map(p => new THREE.Vector2(p[0] * s * 0.8 + lean * 0.1 * p[1], p[1] * s)))), C, { ...o, at: [x, y, z] });
}

/** hi: the sheet of the raised ceiling (its edge is the bulkhead's line). high(x, z) how high the ceiling is there, room(x, z) whose it is. */
export function dressed({ runs, r, low, floor }, hi, { high, room, add }) {
  const kits = new Map(), kit = n => { let k = kits.get(n); if (!k) kits.set(n, k = new Kit()); return k; };
  for (const run of runs(hi)) {
    // the line again, a post every metre and a half or so
    const raw = run.v.map(v => [hi.pos[v * 2], hi.pos[v * 2 + 1]]); if (run.closed) raw.push(raw[0]); const line = [raw[0]]; let acc = 0; for (let i = 1; i < raw.length; i++) { acc += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); if (acc > 1.45 || i === raw.length - 1) { line.push(raw[i]); acc = 0; } }
    if (line.length < 4) continue; const phase = r.int(0, 6); let loop = 0;
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; const x = (ax + bx) / 2, z = (az + bz) / 2, n = room(x, z), top = high(x, z), k = kit(n); let nx = -(bz - az) / L, nz = (bx - ax) / L; if (nx * (n.cx - x) + nz * (n.cz - z) < 0) { nx = -nx; nz = -nz; }
      const g = new THREE.Matrix4().makeRotationY(Math.atan2(nx, nz)).setPosition(x, 0, z), o = { group: g }, tall = top - LOW, at = i + phase, w = L + 0.1;      // (z in here is out of the wall)
      // a duct under the ceiling all the way round, but for where a length of it came down; the sprinkler main below it
      const gone = at % 13 > 10; if (tall > 1.2) { const h = tall > 2.4 ? 0.5 : 0.36, y = top - h - 0.14; if (!gone) { k.box(w, h, h * 1.05, 0, y, h * 0.55, DUCT, { ...o, m: [0.45, 0.55, 0], shade: 0.45, b: 0.02 }); k.box(0.07, h + 0.07, h * 1.05 + 0.08, -L / 2, y - 0.035, h * 0.55, '#5c6769', { ...o, m: [0.45, 0.6, 0], b: 0 }); if (at % 5 === 2) for (let j = 0; j < 4; j++) k.box(0.62, 0.022, 0.02, 0.1, y + 0.09 + j * 0.075, h * 1.09, '#0c0f10', { ...o, b: 0, shade: 0 }); }
        else if (at % 13 === 11) k.box(1.5, h, h, 0.25, y - 0.5, h * 0.6, DUCT, { ...o, rot: [0.1, 0.12, -0.55], m: [0.45, 0.55, 0], shade: 0.45, b: 0.02 }); }
      const py = tall > 1.2 ? top - (tall > 2.4 ? 0.98 : 0.74) : top - 0.2; k.bar([-w / 2, py, 0.15], [w / 2, py, 0.15], 0.042, PIPE, { ...o, n: 6, m: [0.45, 0.4, 0] }); if (at % 2) { k.bar([0.2, py, 0.15], [0.2, py - 0.17, 0.15], 0.018, PIPE, { ...o, n: 5 }); k.geo(new THREE.ConeGeometry(0.05, 0.05, 6), '#a98a4a', { ...o, at: [0.2, py - 0.19, 0.15], m: [0.3, 0.8, 0] }); } else k.box(0.05, 0.13, 0.17, -0.3, py - 0.05, 0.08, '#2c3436', { ...o, b: 0 });
      // cables on nails, each hanging as it was left; now and then one that is torn, down to the strip light
      if (at % 9 < 7) for (let j = 0; j < (low ? 1 : 2); j++) { const y0 = LOW + 0.30 + j * 0.14, sag = 0.16 + 0.3 * ((loop * 7 + j * 3) % 5) / 5, N = 5; let p = [-L / 2, y0, 0.05]; for (let q = 1; q <= N; q++) { const t = q / N, e = [-L / 2 + L * t, y0 - sag * 4 * t * (1 - t) * (j ? 0.6 : 1), 0.05 + 0.03 * j]; k.bar(p, e, 0.014 + j * 0.006, WIRE, { ...o, n: 4, m: [0.6, 0, 0] }); p = e; } } else if (at % 9 === 7) k.bar([-L / 2, LOW + 0.3, 0.05], [-L / 2 + 0.2, 3.9, 0.12], 0.014, WIRE, { ...o, n: 4 }); loop++;
      // the second floor's windows: offices, dark, and who stands in them. In low rooms a price as big as a door
      const slot = at % 4; if (tall > 2.4 && slot === 1 && L > 1.2) { const y = LOW + (tall > 5 ? 1.5 : 0.42), h = tall > 5 ? 1.7 : 1.12, lit = at % 12 === 5, W = Math.min(1.34, L - 0.08); for (const row of tall > 6 ? [0, 2.6] : [0]) { k.box(W, h, 0.03, 0, y + row, 0.02, lit && !row ? '#2f5a58' : GLASS, { ...o, m: [0.12, 0.1, lit && !row ? 0.42 : 0.10], shade: 0.7, b: 0 }); for (const s of [-1, 1]) k.box(0.08, h + 0.1, 0.12, s * W / 2, y + row - 0.05, 0.05, '#3b4649', { ...o, b: 0 }); for (const e of [-0.05, h]) k.box(W + 0.16, 0.09, 0.15, 0, y + row + e - 0.02, 0.06, '#4c595b', { ...o, b: 0 }); k.box(0.035, h, 0.06, W * 0.17, y + row, 0.04, '#3b4649', { ...o, b: 0 }); if (!row && (lit || at % 3 === 0)) figure(k, -W * 0.14, y, 0.042, h * 0.92, g, at % 2 ? 1 : -1); if (row || at % 8 === 1) for (let j = 0; j < 5; j++) k.box(W - 0.1, 0.05, 0.012, 0, y + row + h - 0.1 - j * 0.085, 0.045, '#59645f', { ...o, rot: [0.5, 0, j === 4 ? 0.09 : 0], b: 0, shade: 0 }); } }
      else if (slot === 3 && L > 1.2) { const y = LOW + (tall > 5 ? 1.8 : tall > 2.4 ? 0.62 : 0.34), h = Math.min(tall > 5 ? 2.1 : 0.92, tall - 1.0), tilt = at % 8 === 3 ? 0.07 : -0.015; if (h > 0.45) { k.box(tall > 5 ? 0.98 : 1.42, h, 0.025, 0, y, 0.05, '#4d100b', { ...o, rot: [0, 0, tilt], m: [0.9, 0, 0.02], shade: 0.35, b: 0 }); k.card(tall > 5 ? 0.9 : 1.34, h - 0.06, 0, y + h / 2, 0.068, '#5d140d', tall > 5 ? tallC([0, 4, 7, 2, 6, 1][(at >> 2) % 6]) : wide([11, 9, 12, 3, 14, 7, 13][(at >> 2) % 7]), { ...o, rot: [0, 0, tilt], m: [0.9, 0, 0.02] }); } }
      // a horn that has said its last
      if (at % 8 === 6) { const y = LOW + (tall > 2.4 ? 0.75 : 0.42); k.box(0.16, 0.2, 0.18, 0, y - 0.02, 0.1, '#2a3234', { ...o, m: [0.5, 0.3, 0], b: 0.01 }); k.geo(new THREE.CylinderGeometry(0.21, 0.05, 0.34, 12, 1, true), '#9aa39c', { ...o, at: [0, y + 0.04, 0.34], rot: [Math.PI / 2 + 0.32, 0, 0], m: [0.5, 0.2, 0], shade: 0 }); k.geo(new THREE.CircleGeometry(0.2, 12), '#07090a', { ...o, at: [0, y - 0.0, 0.47], rot: [0.32, 0, 0], shade: 0 }); }
      // and the ceiling itself, letting go: tiles that hang by one corner, the bare grid where they were
      if (at % 5 === 4) { const q = 0.9 + (at % 3) * 0.5, s = (at % 2) * 0.5 - 0.25; k.box(0.6, 0.02, 0.6, s, top - 0.02, q, '#040506', { ...o, m: [1, 0, 0], b: 0, shade: 0 }); k.box(0.58, 0.024, 0.58, s - 0.12, top - 0.36, q + 0.12, '#8f9a94', { ...o, rot: [0.75, at, 0.65], m: [0.95, 0, 0], b: 0, shade: 0.2 }); k.bar([s - 0.2, top, q], [s - 0.14, top - 0.55, q + 0.1], 0.008, WIRE, { ...o, n: 4 }); }
    }
  }
  for (const [n, k] of kits) add(k.done(), n);
}
