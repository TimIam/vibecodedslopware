// A battlefield: the piece of the map round a point, at full size. Same hills, woods, fields, roads, rivers, towns and farms
// as the campaign map, because it reads the same functions. Used by the battle rules and by the battle's picture.
import { world, buildWorld, MU, RELIEF, PLACES, heightSmooth, forestAt, farmAt, wetAt, parcel, toLine, layout, farmstead, biome } from './world.js';
import { noise, fbm, hash2, clamp, lerp, step } from './rng.js';
import { Heap } from './world.js';
export const HALF = 760, CELL = 10, GN = HALF * 2 / CELL + 1, MC = 4, MN = HALF * 2 / MC, NC = 10, NN = HALF * 2 / NC;
export class Field {
  constructor(cx, cy, { place = null, walls = 0 } = {}) {
    buildWorld(); this.cx = cx; this.cy = cy; this.place = place ? PLACES.find(p => p.id === place) : null; this.wallLv = walls;
    const R = HALF / MU + 1.2, near = (L) => { const o = []; let run = null; for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], [d] = toLine([a, b], cx, cy); if (d < R * 1.5) { if (!run) o.push(run = [this.to(a)]); run.push(this.to(b)); } else run = null; } return o; };
    this.roads = world.roads.flatMap(r => near(r.p)); this.rivers = world.rivers.flatMap(r => near(r.p).map(p => ({ p, w: r.w * MU * 0.62, name: r.name })));
    // a river's surface follows the map's own river level, smoothed along its length
    for (const r of this.rivers) { const src = world.rivers.find(q => q.name === r.name); r.z = r.p.map(q => { const [, i, t] = toLine(src.p, cx + q[0] / MU, cy + q[1] / MU); return lerp(src.z[i], src.z[Math.min(src.z.length - 1, i + 1)], t) * RELIEF; }); for (let k = 0; k < 6; k++) for (let i = 1; i < r.z.length - 1; i++) r.z[i] = (r.z[i - 1] + r.z[i] * 2 + r.z[i + 1]) / 4; }
    this.bridges = world.bridges.map(b => { const [x, z] = this.to([b.x, b.y]); return { x, z, a: b.a, r: this.rivers.find(r => r.name === b.river) }; }).filter(b => b.r && Math.abs(b.x) < HALF + 200 && Math.abs(b.z) < HALF + 200).map(b => ({ ...b, len: b.r.w * 2 + 40, w: 11 }));
    // ---- buildings
    this.b = []; this.walls = []; this.towers = []; this.gates = []; this.plaza = null; this.lanes = [];
    for (const p of PLACES) { const [x, z] = this.to([p.x, p.y]); if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 950) continue; const own = this.place === p, L = layout(p, own ? walls : p.kind === 'city' ? 2 : 0); for (const q of L.b) this.b.push({ ...q, x: q.x + x, z: q.z + z }); if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 400) { for (const w of L.walls) this.walls.push({ ...w, x: w.x + x, z: w.z + z, stone: L.stone, hp: w.gate ? (L.stone ? 420 : 240) : L.stone ? 900 : 330, live: own }); for (const t of L.towers) this.towers.push({ x: t.x + x, z: t.z + z, stone: L.stone, live: own, cd: 0 }); } for (const l of L.lanes) this.lanes.push(l.map(q => [q[0] + x, q[1] + z])); if (own) { this.plaza = { x, z, r: 62 }; this.gates = this.walls.filter(w => w.gate && w.live); this.L = L.L; } }
    for (const f of world.farmsteads) { const [x, z] = this.to([f.x, f.y]); if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 500) for (const q of farmstead(f)) this.b.push({ ...q, x: q.x + x, z: q.z + z }); }
    for (const w of this.walls) { w.max = w.hp; w.id = 0; }
    // ---- the ground: one grid, shared with the picture
    const H = this.h = new Float32Array(GN * GN), F = this.f = new Float32Array(GN * GN), Rd = this.rd = new Float32Array(GN * GN), Wt = this.wt = new Float32Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, q = this.sample(x, z), k = j * GN + i; H[k] = q.h; F[k] = q.f; Rd[k] = q.rd; Wt[k] = q.wt; }
    // ---- what stops a man: 1 wall or house, 2 gate
    this.mask = new Uint8Array(MN * MN); for (const b of this.b) if (!b.soft) this.stamp(b.x, b.z, b.w / 2 - 0.5, b.d / 2 - 0.5, b.r, 1); this.stampWalls();
  }
  to(q) { return [(q[0] - this.cx) * MU, (q[1] - this.cy) * MU]; }
  // everything about one spot, from the map's functions plus detail too fine for the map
  sample(x, z) {
    const mx = this.cx + x / MU, my = this.cy + z / MU; let h = heightSmooth(mx, my) * RELIEF, rd = 0, wt = 0; const gx = (mx * MU), gz = (my * MU);
    let near = 1e9; for (const p of PLACES) { const d = Math.hypot((p.x - mx), (p.y - my)) * MU / ({ city: 480, town: 330, village: 210 }[p.kind]); if (d < near) near = d; }
    h += (fbm(gx / 130, gz / 130, 3, 71) - 0.5) * 15 * step(0.7, 1.6, near);
    let dr = 1e9; for (const r of this.roads) { const d = toLine(r, x, z)[0]; if (d < dr) dr = d; } for (const r of this.lanes) { const d = toLine(r, x, z)[0]; if (d < dr) dr = d; }
    let bd = 1e9; for (const b of this.bridges) bd = Math.min(bd, Math.hypot(b.x - x, b.z - z));
    let level = -999; for (const r of this.rivers) { const [d, i, t] = toLine(r.p, x, z), wl = lerp(r.z[i], r.z[i + 1], t) - 3, wob = r.w * (0.9 + (noise(gx / 60, gz / 60, 8) - 0.5) * 0.35); if (d < wob * 3.2) { const k = step(wob * 3.2, wob * 1.05, d); h = lerp(h, wl + 2.2, k * 0.95); if (d < wob * 1.15) { const q = step(wob * 1.15, wob * 0.55, d); h = lerp(wl + 2.2, wl - 3.1, q); } wt = Math.max(wt, step(wob * 1.02, wob * 0.86, d)); level = wl; } }
    if (level < -900 && h < -1) { wt = 1; level = 0; }
    rd = step(9.5, 6, dr + (noise(gx / 9, gz / 9, 12) - 0.5) * 3);
    const e = (fbm(gx / 46, gz / 46, 3, 33) - 0.5) * 0.9; let f = step(0.42, 0.56, forestAt(mx, my) + e * step(0.05, 0.3, forestAt(mx, my))) * step(9, 20, dr) * (wt > 0.1 ? 0 : 1) * step(0.55, 1, near); if (this.b.some(b => Math.abs(b.x - x) < 30 && Math.abs(b.z - z) < 30)) f = 0;
    return { h, f, rd, wt, level, near, dr };
  }
  farm(x, z) { const mx = this.cx + x / MU, my = this.cy + z / MU, k = farmAt(mx, my); if (k < 0.42) return null; const p = parcel(mx, my); p.edge *= MU; return p; }
  wet(x, z) { return wetAt(this.cx + x / MU, this.cy + z / MU); }
  biome(x, z) { return biome(this.cx + x / MU, this.cy + z / MU); }
  grid(A, x, z) { const u = clamp((x + HALF) / CELL, 0, GN - 1.001), v = clamp((z + HALF) / CELL, 0, GN - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * GN + i; return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + GN] * (1 - f) + A[k + GN + 1] * f) * g; }
  y(x, z) { let h = this.grid(this.h, x, z); for (const b of this.bridges) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 90 || Math.abs(dz) > 90) continue; const c = Math.cos(b.a), s = Math.sin(b.a), u = dx * c + dz * s, v = -dx * s + dz * c; if (Math.abs(u) < b.len / 2 && Math.abs(v) < b.w / 2 + 1) h = Math.max(h, this.deck(b) + 1.6 * (1 - (2 * u / b.len) ** 2)); } return h; }
  deck(b) { if (b.y != null) return b.y; const c = Math.cos(b.a) * b.len / 2, s = Math.sin(b.a) * b.len / 2; return b.y = Math.max(this.grid(this.h, b.x + c, b.z + s), this.grid(this.h, b.x - c, b.z - s)) + 0.3; }
  onBridge(x, z) { for (const b of this.bridges) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) + Math.abs(dz) > 120) continue; const c = Math.cos(b.a), s = Math.sin(b.a); if (Math.abs(dx * c + dz * s) < b.len / 2 && Math.abs(-dx * s + dz * c) < b.w / 2 + 1.5) return true; } return false; }
  wood(x, z) { return this.grid(this.f, x, z); }
  water(x, z) { const w = this.grid(this.wt, x, z); return w > 0.4 && !this.onBridge(x, z) ? w : 0; }
  road(x, z) { return this.grid(this.rd, x, z); }
  stamp(x, z, hw, hd, r, v) { const c = Math.cos(r), s = Math.sin(r), e = Math.hypot(hw, hd) + MC; for (let j = Math.floor((z - e + HALF) / MC); j <= (z + e + HALF) / MC; j++) for (let i = Math.floor((x - e + HALF) / MC); i <= (x + e + HALF) / MC; i++) { if (i < 0 || j < 0 || i >= MN || j >= MN) continue; const dx = (i + 0.5) * MC - HALF - x, dz = (j + 0.5) * MC - HALF - z, u = dx * c - dz * s, w = dx * s + dz * c; if (Math.abs(u) <= hw && Math.abs(w) <= hd) this.mask[j * MN + i] = v; } }
  stampWalls() { for (const w of this.walls) { const on = w.hp > 0; if (w.gate) { this.stamp(w.x, w.z, 21, 4, w.r, 1); this.stamp(w.x, w.z, 8, 5, w.r, on ? 2 : 0); } else this.stamp(w.x, w.z, 21, 4, w.r, on ? 1 : 0); } for (const t of this.towers) this.stamp(t.x, t.z, 12, 12, 0, 1); this.nav = null; }
  solid(x, z, def) { const i = ((x + HALF) / MC) | 0, j = ((z + HALF) / MC) | 0; if (i < 0 || j < 0 || i >= MN || j >= MN) return false; const m = this.mask[j * MN + i]; return m === 1 || (m === 2 && !def); }
  clear(x0, z0, x1, z1, def, pad = 0) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 5), nx = -(z1 - z0) / (d || 1) * pad, nz = (x1 - x0) / (d || 1) * pad; for (let i = 1; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); if (this.solid(x, z, def) || (pad && (this.solid(x + nx, z + nz, def) || this.solid(x - nx, z - nz, def)))) return false; } return true; }
  buildNav() { const N = this.nav = { c: new Float32Array(NN * NN), gate: new Uint8Array(NN * NN) }; for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) { const x = (i + 0.5) * NC - HALF, z = (j + 0.5) * NC - HALF; let m = 0, g = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = this.mask[clamp(((z + b * 4 + HALF) / MC) | 0, 0, MN - 1) * MN + clamp(((x + a * 4 + HALF) / MC) | 0, 0, MN - 1)]; if (q === 1) m++; if (q === 2) g = 1; } const wt = this.water(x, z), k = j * NN + i; N.c[k] = g && m < 9 ? 1 : m > 2 ? Infinity : 1 + m * 0.8 + this.wood(x, z) * 0.5 + (wt ? (this.grid(this.h, x, z) < -6 ? 60 : 2.6) : 0) - this.road(x, z) * 0.15; N.gate[k] = g; } }
  // the way round houses, walls and water
  path(x0, z0, x1, z1, def) {
    x1 = clamp(x1, -HALF + 12, HALF - 12); z1 = clamp(z1, -HALF + 12, HALF - 12); if (!this.nav) this.buildNav(); const N = this.nav, cell = (x, z) => clamp(((z + HALF) / NC) | 0, 0, NN - 1) * NN + clamp(((x + HALF) / NC) | 0, 0, NN - 1), pos = k => [(k % NN + 0.5) * NC - HALF, ((k / NN | 0) + 0.5) * NC - HALF];
    const wetLine = () => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 20); for (let i = 0; i <= n; i++) if (this.water(lerp(x0, x1, i / n), lerp(z0, z1, i / n))) return true; return false; };
    if (this.clear(x0, z0, x1, z1, def, 7) && !wetLine()) return [[x1, z1]];
    const open = k => N.c[k] !== Infinity && (def || !N.gate[k]), free = k => { if (open(k)) return k; for (let r = 1; r < 9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const q = k + b * NN + a; if (q >= 0 && q < NN * NN && open(q)) return q; } return k; };
    const s = free(cell(x0, z0)), t = free(cell(x1, z1)), G = new Float32Array(NN * NN).fill(Infinity), P = new Int32Array(NN * NN).fill(-1), D = new Uint8Array(NN * NN), Q = new Heap(), tx = t % NN, tz = (t / NN) | 0; G[s] = 0; Q.push(0, s); let best = s, bh = 1e9;
    while (Q.n) { const [, k] = Q.pop(); if (D[k]) continue; D[k] = 1; const i = k % NN, j = (k / NN) | 0, hh = Math.hypot(i - tx, j - tz); if (hh < bh) { bh = hh; best = k; } if (k === t) break; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= NN || z >= NN) continue; const n = z * NN + x; if (!open(n) || (a && b && (!open(j * NN + x) || !open(z * NN + i)))) continue; const g = G[k] + N.c[n] * (a && b ? 1.414 : 1); if (g < G[n]) { G[n] = g; P[n] = k; Q.push(g + Math.hypot(x - tx, z - tz), n); } } }
    const L = []; for (let k = best; k >= 0; k = P[k]) L.push(pos(k)); L.reverse(); if (best === t) { L[L.length - 1] = [x1, z1]; if (this.solid(x1, z1, def)) L.pop(); } else L.blocked = true;
    const o = []; let c = [x0, z0], i = 0; while (i < L.length) { let j = Math.min(L.length - 1, i + 14); while (j > i && (!this.clear(c[0], c[1], L[j][0], L[j][1], def, 6) || this.crossWet(c, L[j], L, i, j))) j--; o.push(c = L[j]); i = j + 1; } if (L.blocked) o.blocked = true; return o.length ? o : [[x1, z1]];
  }
  crossWet(a, b, L, i, j) { let w = 0, v = 0; for (let t = 0; t <= 1; t += 0.1) if (this.water(lerp(a[0], b[0], t), lerp(a[1], b[1], t))) w++; if (!w) return false; for (let k = i; k <= j; k++) if (this.water(L[k][0], L[k][1])) v++; return !v; }
  // a place to stand near (x, z): dry, clear of houses
  spot(x, z, def, r = 26) { const bad = (X, Z) => Math.abs(X) > HALF - 30 || Math.abs(Z) > HALF - 30 || [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => this.solid(X + a, Z + b, def) || this.water(X + a, Z + b)); for (let d = 0; d < 330; d += 18) for (let a = 0; a < 6.28; a += d ? Math.max(0.3, 26 / d) : 7) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!bad(X, Z)) return [X, Z]; } return [clamp(x, -HALF + 40, HALF - 40), clamp(z, -HALF + 40, HALF - 40)]; }
}
