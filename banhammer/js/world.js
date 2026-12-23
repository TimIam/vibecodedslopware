// The server map: 96 x 96 x 44 blocks. No rendering in here, so Node can run it.
export const W = 96, H = 44, GROUND = 24, MINE_Y = 6;
export const B = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COAL: 4, IRON: 5, DIAMOND: 6, LOG: 7, LEAF: 8, PLANK: 9, COBBLE: 10, SAND: 11, BEDROCK: 12, GLASS: 13, TORCH: 14, PATH: 15, BRICK: 16, RED: 17, BLUE: 18, CHEST: 19 };
export const isOre = b => b >= B.COAL && b <= B.DIAMOND;
export const isAir = b => b === B.AIR || b === B.TORCH;

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + f() * (hi - lo);
  f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.chance = p => f() < p;
  f.shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return f;
}

export const TOWN = { x: 48, z: 48 };
export const ARENA = { x: 52, z: 80, r: 6.4 };
// Each old shaft: where the stairs start, which way they go, and the hub at the bottom.
export const SHAFTS = [{ x: 12, z: 22, d: 1 }, { x: 12, z: 74, d: 1 }, { x: 88, z: 48, d: -1 }].map(s => ({ ...s, hub: { x: s.x + s.d * 19, z: s.z } }));
export const POSTS = [{ x: 12, z: 48, name: 'West post' }, { x: 48, z: 12, name: 'North post' }, { x: 80, z: 18, name: 'Hill post' }, { x: 80, z: 78, name: 'South post' }];
export const PLOTS = [{ x: 28, z: 38 }, { x: 64, z: 28 }];

export class World {
  constructor(seed) {
    this.seed = seed;
    this.b = new Uint8Array(W * W * H);
    this.dugBy = new Int8Array(W * W * H).fill(-1);
    this.feet = new Int16Array(W * W);
    this.blocked = new Uint8Array(W * W);
    this.veins = [];
    this.gen(rng(seed ^ 0x51ab));
  }
  i(x, y, z) { return x + z * W + y * W * W; }
  get(x, y, z) { return x < 0 || z < 0 || y < 0 || x >= W || z >= W ? B.BEDROCK : y >= H ? B.AIR : this.b[x + z * W + y * W * W]; }
  set(x, y, z, v) { if (x >= 0 && z >= 0 && y >= 0 && x < W && z < W && y < H) this.b[x + z * W + y * W * W] = v; }

  gen(r) {
    const N = 16, g = Array.from({ length: N * N }, () => r());
    const s = t => t * t * (3 - 2 * t);
    const noise = (x, z) => {
      const xi = Math.floor(x), zi = Math.floor(z), u = s(x - xi), v = s(z - zi), q = (a, b) => g[(a & 15) + (b & 15) * N];
      return (q(xi, zi) * (1 - u) + q(xi + 1, zi) * u) * (1 - v) + (q(xi, zi + 1) * (1 - u) + q(xi + 1, zi + 1) * u) * v;
    };
    const flats = [[TOWN.x, TOWN.z, 15], [ARENA.x, ARENA.z, 11], ...POSTS.map(p => [p.x, p.z, 4]), ...PLOTS.map(p => [p.x, p.z, 6])];
    const flat = (x, z) => {
      let k = 0;
      for (const [fx, fz, fr] of flats) k = Math.max(k, 1 - Math.max(0, Math.hypot(x - fx, z - fz) - fr) / 9);
      for (const sh of SHAFTS) { const a = Math.min(sh.x, sh.hub.x) - 3, c = Math.max(sh.x, sh.hub.x) + 3; const dx = Math.max(a - x, 0, x - c), dz = Math.max(Math.abs(z - sh.z) - 3, 0); k = Math.max(k, 1 - Math.hypot(dx, dz) / 9); }
      return Math.max(0, k);
    };
    const top = new Int16Array(W * W);
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
      const n = (noise(x / 15, z / 15) - .42) * 11 + (noise(x / 8 + 5, z / 8 + 9) - .5) * 2;
      const h = Math.round(GROUND + n * s(1 - flat(x, z)));
      top[x + z * W] = h; this.feet[x + z * W] = h + 1;
      for (let y = 0; y <= h; y++) this.b[this.i(x, y, z)] = y === 0 ? B.BEDROCK : y === h ? B.GRASS : y > h - 4 ? B.DIRT : B.STONE;
      if (x < 1 || z < 1 || x > W - 2 || z > W - 2) this.blocked[x + z * W] = 1;
    }
    const blob = (type, cx, cy, cz, n, y0, y1) => {
      const cells = []; let x = cx, y = cy, z = cz;
      for (let k = 0; k < n * 5 && cells.length < n; k++) {
        if (x > 3 && z > 3 && x < W - 4 && z < W - 4 && y >= y0 && y <= y1 && this.get(x, y, z) === B.STONE) { this.set(x, y, z, type); cells.push([x, y, z]); }
        const a = r.int(0, 2), d = r.chance(.5) ? 1 : -1; if (a === 0) x += d; else if (a === 1) y = Math.max(y0, Math.min(y1, y + d)); else z += d;
      }
      return cells;
    };
    this.addVein = (x, z) => { const c = blob(B.DIAMOND, x, r.int(6, 8), z, r.int(2, 4), 6, 8); if (c.length) this.veins.push({ cells: c, bait: false }); };
    // Diamonds first, spaced out so a straight line between two of them means something.
    for (let k = 0, t = 0; k < 46 && t < 900; t++) {
      const x = r.int(6, W - 7), z = r.int(6, W - 7);
      if (this.veins.some(v => Math.hypot(v.cells[0][0] - x, v.cells[0][2] - z) < 8)) continue;
      this.addVein(x, z); k++;
    }
    for (let k = 0; k < 260; k++) blob(B.COAL, r.int(4, W - 5), r.int(6, 19), r.int(4, W - 5), r.int(3, 7), 6, 20);
    for (let k = 0; k < 190; k++) blob(B.IRON, r.int(4, W - 5), r.int(6, 15), r.int(4, W - 5), r.int(2, 5), 6, 16);

    // Old shafts
    for (const sh of SHAFTS) {
      for (let k = 0; k <= 19; k++) {
        const x = sh.x + sh.d * k, f = GROUND + 1 - k;
        for (let dz = -1; dz <= 1; dz++) for (let y = f; y < f + 4; y++) this.set(x, y, sh.z + dz, B.AIR);
        for (let dz = -1; dz <= 1; dz++) if (k) this.set(x, f - 1, sh.z + dz, B.COBBLE);
        if (k % 5 === 2) this.set(x, f, sh.z + 1, B.TORCH);
        if (k > 0) for (let dz = -1; dz <= 1; dz++) this.blocked[x + (sh.z + dz) * W] = 1;
      }
      for (let y = 0; y < 4; y++) for (const dz of [-2, 2]) { this.set(sh.x, GROUND + 1 + y, sh.z + dz, y === 3 ? B.TORCH : B.LOG); this.blocked[sh.x + (sh.z + dz) * W] = 1; }
    }
    // Town: roads, a well of light in the square, four houses
    for (let d = -15; d <= 15; d++) for (let w = -1; w <= 1; w++) { this.set(TOWN.x + d, GROUND, TOWN.z + w, B.PATH); this.set(TOWN.x + w, GROUND, TOWN.z + d, B.PATH); }
    for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if (Math.hypot(x, z) < 4.6) this.set(TOWN.x + x, GROUND, TOWN.z + z, B.COBBLE);
    for (let y = 1; y <= 5; y++) this.solid(TOWN.x, GROUND + y, TOWN.z, y === 5 ? B.TORCH : y === 4 ? B.GLASS : B.BRICK);
    [[-10, -10, B.PLANK, B.RED], [10, -10, B.BRICK, B.BLUE], [-10, 10, B.COBBLE, B.BLUE], [10, 10, B.PLANK, B.RED]].forEach(([dx, dz, wall, roof]) => this.house(TOWN.x + dx, TOWN.z + dz, wall, roof, dx > 0 ? -1 : 1));
    // Mob arena
    for (let z = -9; z <= 9; z++) for (let x = -9; x <= 9; x++) {
      const d = Math.hypot(x, z), X = ARENA.x + x, Z = ARENA.z + z;
      if (d < 8.6) this.set(X, GROUND, Z, B.SAND);
      if (d >= 7.5 && d < 8.6 && !(Math.abs(x) <= 1 && z < 0)) for (let y = 1; y <= 2; y++) this.solid(X, GROUND + y, Z, (x + z + 40) % 4 ? B.COBBLE : B.RED);
      if (d >= 7.5 && d < 8.6 && (x + z + 40) % 8 === 0 && !(Math.abs(x) <= 1 && z < 0)) this.set(X, GROUND + 3, Z, B.TORCH);
    }
    for (const p of POSTS) { for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) this.set(p.x + x, GROUND, p.z + z, B.PLANK); this.solid(p.x + 1, GROUND + 1, p.z + 1, B.CHEST); for (const [a, c] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { for (let y = 1; y < 4; y++) this.solid(p.x + a, GROUND + y, p.z + c, B.LOG); } for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) this.set(p.x + x, GROUND + 4, p.z + z, B.RED); }
    this.solid(TOWN.x + 3, GROUND + 1, TOWN.z + 3, B.CHEST);
    // Building plots: marked out now, filled in by the couriers during the shift
    this.plots = PLOTS.map((p, n) => {
      const list = [];
      for (let y = 1; y <= 4; y++) for (let z = -2; z <= 2; z++) for (let x = -3; x <= 3; x++) {
        const edge = Math.abs(x) === 3 || Math.abs(z) === 2;
        if (y === 4) list.push([p.x + x, GROUND + y, p.z + z, n ? B.RED : B.BLUE]);
        else if (edge && !(z === 2 && x === 0 && y < 3)) list.push([p.x + x, GROUND + y, p.z + z, y === 2 && (x + z) % 2 === 0 && Math.abs(x) !== 3 ? B.GLASS : n ? B.BRICK : B.PLANK]);
      }
      for (let z = -2; z <= 2; z++) for (let x = -3; x <= 3; x++) { this.set(p.x + x, GROUND, p.z + z, B.COBBLE); this.blocked[p.x + x + (p.z + z) * W] = 1; }
      return { ...p, list, next: 0 };
    });
    // Trees
    for (let k = 0; k < 150; k++) {
      const x = r.int(4, W - 5), z = r.int(4, W - 5);
      if (flat(x, z) > .55 || this.blocked[x + z * W]) continue;
      let near = false; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) if (this.get(x + a, top[x + z * W] + 2, z + c) === B.LOG) near = true;
      if (near) continue;
      const h = top[x + z * W], t = r.int(4, 6);
      for (let y = t - 1; y <= t + 2; y++) { const R = y > t ? 1 : 2; for (let a = -R; a <= R; a++) for (let c = -R; c <= R; c++) if (!(Math.abs(a) === R && Math.abs(c) === R && (y > t || r.chance(.5))) && this.get(x + a, h + y, z + c) === B.AIR) this.set(x + a, h + y, z + c, B.LEAF); }
      for (let y = 1; y <= t; y++) this.set(x, h + y, z, B.LOG);
      this.blocked[x + z * W] = 1;
    }
  }
  solid(x, y, z, v) { this.set(x, y, z, v); this.blocked[x + z * W] = 1; }
  house(cx, cz, wall, roof, face) {
    for (let y = 1; y <= 3; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) {
      const edge = Math.abs(x) === 3 || Math.abs(z) === 3; if (!edge) continue;
      if (x === 3 * face && z === 0 && y < 3) continue;
      const corner = Math.abs(x) === 3 && Math.abs(z) === 3;
      this.solid(cx + x, GROUND + y, cz + z, corner ? B.LOG : y === 2 && (x + z) % 2 === 0 ? B.GLASS : wall);
    }
    for (let k = 0; k <= 3; k++) for (let z = -4 + k; z <= 4 - k; z++) for (let x = -4; x <= 4; x++) this.set(cx + x, GROUND + 4 + k, cz + z, Math.abs(x) === 4 || Math.abs(z) === 4 - k ? roof : k < 3 ? B.AIR : roof);
    for (let k = 0; k < 3; k++) for (let z = -3 + k; z <= 3 - k; z++) for (const x of [-3, 3]) this.set(cx + x, GROUND + 4 + k, cz + z, wall);
    this.set(cx - 2, GROUND + 1, cz - 2, B.TORCH);
  }

  // Surface route, as block centres. Eight directions, one block of climb at a time.
  route(ax, az, bx, bz) {
    ax |= 0; az |= 0; bx |= 0; bz |= 0;
    const n = W * W, cost = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), heap = [], start = ax + az * W, goal = bx + bz * W;
    const push = (k, f) => { let i = heap.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const o = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return o[1]; };
    const free = (x, z) => x > 0 && z > 0 && x < W - 1 && z < W - 1 && (!this.blocked[x + z * W] || x + z * W === goal);
    cost[start] = 0; push(start, 0);
    while (heap.length) {
      const k = pop(); if (k === goal) break;
      const x = k % W, z = (k / W) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const X = x + dx, Z = z + dz; if (!free(X, Z)) continue;
        if (dx && dz && (!free(X, z) || !free(x, Z))) continue;
        const j = X + Z * W; if (Math.abs(this.feet[j] - this.feet[k]) > 1) continue;
        const c = cost[k] + (dx && dz ? 1.414 : 1) + (this.b[this.i(X, this.feet[j] - 1, Z)] === B.PATH ? -.1 : 0);
        if (c < cost[j]) { cost[j] = c; from[j] = k; push(j, c + Math.hypot(X - bx, Z - bz) * .9); }
      }
    }
    if (from[goal] < 0) return null;
    const out = []; for (let k = goal; k !== start; k = from[k]) out.push([k % W + .5, this.feet[k], ((k / W) | 0) + .5]);
    return out.reverse();
  }
  // Route along dug tunnels at mine level.
  tunnelRoute(ax, az, bx, bz) {
    const from = new Int32Array(W * W).fill(-1), start = ax + az * W, goal = bx + bz * W, q = [start]; from[start] = start;
    for (let i = 0; i < q.length && from[goal] < 0; i++) {
      const k = q[i], x = k % W, z = (k / W) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz, j = X + Z * W; if (X < 0 || Z < 0 || X >= W || Z >= W || from[j] >= 0) continue; if (!isAir(this.get(X, MINE_Y, Z)) || !isAir(this.get(X, MINE_Y + 1, Z))) continue; from[j] = k; q.push(j); }
    }
    if (from[goal] < 0) return null;
    const out = []; for (let k = goal; k !== start; k = from[k]) out.push([k % W + .5, MINE_Y, ((k / W) | 0) + .5]);
    return out.reverse();
  }
  stairs(sh, down) { const p = []; for (let k = 0; k <= 19; k++) p.push([sh.x + sh.d * k + .5, GROUND + 1 - k, sh.z + .5]); return down ? p : p.reverse(); }
}
