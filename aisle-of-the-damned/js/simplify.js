// Fewer triangles for a figure seen small (js/simple.js), with no three.js and no DOM in here, so that a worker and Node can
// run it. Corners are pulled together along edges, the cheapest first, always onto a corner that is there already: every
// corner left keeps the normal, paint, gear slot and bones the artist gave it, so it bends and is dyed as before.
//
//   simplify(part, { error, ratio })   part: { pos, nor, col, uv, si, sw, mat, idx } -> the shorter idx
//   pack(parts, opts)                  [{ key, ...part }] -> one set of corners for all, and which triangles are whose
// error: how far [metres] the surface may move, ratio: the fewest triangles to go down to. metres: its UVs are a tiled
// surface's (js/surfaces.js), not gear slots: a corner may slide along a wall, and not over a seam.
const SPREAD = 0.7;                   // what it costs to move a corner next to another colour
const CELL = 1e4;                     // corners closer than 0.1 mm are one place

export function simplify({ pos, nor, col, uv, si, sw, mat, idx }, { error = 0.009, ratio = 0.2, speck = 0.016, metres = false } = {}) {
  const nv = pos.length / 3, nt = idx.length / 3, place = new Int32Array(nv), ids = new Map(), first = [];
  for (let i = 0; i < nv; i++) {
    const k = Math.round(pos[i * 3] * CELL) + ',' + Math.round(pos[i * 3 + 1] * CELL) + ',' + Math.round(pos[i * 3 + 2] * CELL);
    let p = ids.get(k); if (p === undefined) { ids.set(k, p = first.length); first.push(i); } place[i] = p;
  }
  const np = first.length, P = new Float64Array(np * 3), Q = new Float64Array(np * 10), A = new Float64Array(np), tri = Int32Array.from(idx), alive = new Uint8Array(nt), of = Array.from({ length: np }, () => []), at = Array.from({ length: np }, () => new Set());
  for (let p = 0; p < np; p++) for (let k = 0; k < 3; k++) P[p * 3 + k] = pos[first[p] * 3 + k];
  const n = [0, 0, 0];
  const normal = (a, b, c) => { const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az; n[0] = uy * vz - uz * vy; n[1] = uz * vx - ux * vz; n[2] = ux * vy - uy * vx; const l = Math.hypot(n[0], n[1], n[2]); if (l > 0) { n[0] /= l; n[1] /= l; n[2] /= l; } return l; };
  const plane = (p, x, y, z, d, w) => { const o = p * 10; Q[o] += w * x * x; Q[o + 1] += w * x * y; Q[o + 2] += w * x * z; Q[o + 3] += w * x * d; Q[o + 4] += w * y * y; Q[o + 5] += w * y * z; Q[o + 6] += w * y * d; Q[o + 7] += w * z * z; Q[o + 8] += w * z * d; Q[o + 9] += w * d * d; };
  const shade = (a, b) => Math.abs(col[a * 4] - col[b * 4]) + Math.abs(col[a * 4 + 1] - col[b * 4 + 1]) + Math.abs(col[a * 4 + 2] - col[b * 4 + 2]);
  const edges = new Map(), ek = (a, b) => a < b ? a * np + b : b * np + a;
  let left = 0;
  for (let t = 0; t < nt; t++) {
    const a = place[tri[t * 3]], b = place[tri[t * 3 + 1]], c = place[tri[t * 3 + 2]]; if (a === b || b === c || a === c) continue;
    const area = normal(a, b, c) / 2, d = -(n[0] * P[a * 3] + n[1] * P[a * 3 + 1] + n[2] * P[a * 3 + 2]);
    alive[t] = 1; left++;
    for (const p of [a, b, c]) { of[p].push(t); plane(p, n[0], n[1], n[2], d, area); A[p] += area; for (const v of [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]) if (place[v] === p) at[p].add(v); }
    for (let i = 0; i < 3; i++) {
      const va = tri[t * 3 + i], vb = tri[t * 3 + (i + 1) % 3], u = place[va], v = place[vb], k = ek(u, v), e = edges.get(k); if (!e) { edges.set(k, { u, v, a: va, b: vb, n: 1, x: n[0], y: n[1], z: n[2], line: false }); continue; }
      e.n++; if (metres) { const [p, q] = e.u === u ? [va, vb] : [vb, va]; if (shade(e.a, p) > 0.12 || shade(e.b, q) > 0.12) e.line = true; }
    }
  }
  // an open edge (a hem, a cuff) holds its line: a plane standing on it. So does the line between two stripes of an awning
  for (const e of edges.values()) if (e.n === 1 || e.line) {
    const dx = P[e.v * 3] - P[e.u * 3], dy = P[e.v * 3 + 1] - P[e.u * 3 + 1], dz = P[e.v * 3 + 2] - P[e.u * 3 + 2], x = dy * e.z - dz * e.y, y = dz * e.x - dx * e.z, z = dx * e.y - dy * e.x, l = Math.hypot(x, y, z); if (!l) continue;
    const d = -(x * P[e.u * 3] + y * P[e.u * 3 + 1] + z * P[e.u * 3 + 2]) / l; for (const p of [e.u, e.v]) { plane(p, x / l, y / l, z / l, d, e.line ? l * l * 5 : l * l); }
  }
  const bend = (p, x, y, z) => { const o = p * 10; return Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9]; };
  // paint runs from corner to corner: take the red one beside a white spot away and the white spreads. How sharp it is round each place:
  const K = new Float64Array(np), sharp = (a, b) => Math.max(Math.abs(Math.sqrt(col[a * 4]) - Math.sqrt(col[b * 4])), Math.abs(Math.sqrt(col[a * 4 + 1]) - Math.sqrt(col[b * 4 + 1])), Math.abs(Math.sqrt(col[a * 4 + 2]) - Math.sqrt(col[b * 4 + 2])));
  for (let t = 0; t < nt; t++) if (alive[t]) for (let k = 0; k < 3; k++) { const a = tri[t * 3 + k], b = tri[t * 3 + (k + 1) % 3], s = sharp(a, b); if (s > 0.12) { K[place[a]] = Math.max(K[place[a]], s); K[place[b]] = Math.max(K[place[b]], s); } }
  const main = v => { let b = 0; for (let k = 1; k < 4; k++) if (sw[v * 4 + k] > sw[v * 4 + b]) b = k; return si[v * 4 + b]; };
  // how unlike two corners are, 0 .. 1 and more: paint, direction, gear slot, trim, stuff, bone
  const unlike = (a, b) => {
    let s = 1.5 * (Math.abs(col[a * 4] - col[b * 4]) + Math.abs(col[a * 4 + 1] - col[b * 4 + 1]) + Math.abs(col[a * 4 + 2] - col[b * 4 + 2]));
    s += 0.12 * (1 - (nor[a * 3] * nor[b * 3] + nor[a * 3 + 1] * nor[b * 3 + 1] + nor[a * 3 + 2] * nor[b * 3 + 2]));
    if (metres) { if (Math.hypot(uv[a * 2] - uv[b * 2], uv[a * 2 + 1] - uv[b * 2 + 1]) > 0.02 + 2.5 * Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2])) s += 1; }
    else if (Math.floor(uv[a * 2] * 16) !== Math.floor(uv[b * 2] * 16) || uv[a * 2 + 1] < 0.5 !== uv[b * 2 + 1] < 0.5) s += 0.5;
    if (Math.abs(mat[a * 4] - mat[b * 4]) + Math.abs(mat[a * 4 + 1] - mat[b * 4 + 1]) + Math.abs(mat[a * 4 + 2] - mat[b * 4 + 2]) > 0.05) s += 0.3;
    return main(a) === main(b) ? s : s + 0.35;
  };
  const best = (v, q) => { let b = -1, bs = 1e9; for (const o of at[q]) { const s = unlike(v, o); if (s < bs) { bs = s; b = o; } } return [b, bs]; };
  const cost = (p, q) => {      // of moving p onto q [m^2]
    const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], g = Math.max(0, bend(p, x, y, z) + bend(q, x, y, z)) / Math.max(1e-12, A[p] + A[q]);
    let s = 0; for (const v of at[p]) s = Math.max(s, best(v, q)[1]);
    const len = Math.hypot(P[p * 3] - x, P[p * 3 + 1] - y, P[p * 3 + 2] - z) * Math.max(s * 0.6, K[p] * SPREAD);
    return g + len * len;
  };
  // a heap of [cost, p, q, stamp of p, stamp of q]
  const heap = [], stamp = new Int32Array(np), gone = new Uint8Array(np);
  const push = e => { let i = heap.push(e) - 1; while (i) { const j = i - 1 >> 1; if (heap[j][0] <= e[0]) break; heap[i] = heap[j]; i = j; } heap[i] = e; };
  const pop = () => { const top = heap[0], e = heap.pop(), m = heap.length; if (m) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= m) break; if (j + 1 < m && heap[j + 1][0] < heap[j][0]) j++; if (heap[j][0] >= e[0]) break; heap[i] = heap[j]; i = j; } heap[i] = e; } return top; };
  const max = error * error, offer = (a, b) => { const x = cost(a, b), y = cost(b, a), c = Math.min(x, y); if (c <= max) push(x <= y ? [x, a, b, stamp[a], stamp[b]] : [y, b, a, stamp[b], stamp[a]]); };
  for (const e of edges.values()) offer(e.u, e.v);
  const goal = Math.ceil(left * ratio), near = new Set();
  while (left > goal && heap.length) {
    const [, p, q, s, r] = pop(); if (gone[p] || gone[q] || stamp[p] !== s || stamp[q] !== r) continue;
    // nothing may turn over, or shrink to a line
    let ok = true;
    for (const t of of[p]) {
      if (!alive[t]) continue; const c = [place[tri[t * 3]], place[tri[t * 3 + 1]], place[tri[t * 3 + 2]]]; if (c.includes(q)) continue;
      normal(...c); const x = n[0], y = n[1], z = n[2], l = normal(...c.map(k => k === p ? q : k)); if (l < 1e-9 || x * n[0] + y * n[1] + z * n[2] < 0.25) { ok = false; break; }
    }
    if (!ok) continue;
    const to = new Map(); for (const v of at[p]) to.set(v, best(v, q)[0]);
    for (const t of of[p]) {
      if (!alive[t]) continue; let has = false; for (let k = 0; k < 3; k++) if (place[tri[t * 3 + k]] === q) has = true;
      if (has) { alive[t] = 0; left--; continue; }
      for (let k = 0; k < 3; k++) if (place[tri[t * 3 + k]] === p) tri[t * 3 + k] = to.get(tri[t * 3 + k]);
      of[q].push(t);
    }
    for (let k = 0; k < 10; k++) Q[q * 10 + k] += Q[p * 10 + k]; A[q] += A[p]; K[q] = Math.max(K[q], K[p] * 0.7); gone[p] = 1; of[p] = []; of[q] = of[q].filter(t => alive[t]); stamp[q]++;
    near.clear(); for (const t of of[q]) for (let k = 0; k < 3; k++) near.add(place[tri[t * 3 + k]]); near.delete(q);
    for (const m of near) offer(m, q);
  }
  // a nail head that would be a single pixel goes altogether
  const up = new Int32Array(np).map((_, i) => i), root = p => { while (up[p] !== p) p = up[p] = up[up[p]]; return p; };
  for (let t = 0; t < nt; t++) if (alive[t]) { const a = root(place[tri[t * 3]]); up[root(place[tri[t * 3 + 1]])] = a; up[root(place[tri[t * 3 + 2]])] = root(a); }
  const box = new Map(); for (let p = 0; p < np; p++) if (!gone[p]) { const r = root(p), b = box.get(r) || box.set(r, [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]).get(r); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[p * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[p * 3 + k]); } }
  const out = []; for (let t = 0; t < nt; t++) if (alive[t]) { const b = box.get(root(place[tri[t * 3]])); if (Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= speck) out.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]); }
  return out;
}

const SIZES = { pos: 3, nor: 3, col: 4, uv: 2, si: 4, sw: 4, mat: 4 };
export function pack(parts, opts) {
  const lists = {}, corners = []; let n = 0, was = 0;
  for (const part of parts) {
    const idx = simplify(part, opts), seen = new Map(), list = new Uint32Array(idx.length); was += part.idx.length / 3;
    for (let i = 0; i < idx.length; i++) { let v = seen.get(idx[i]); if (v === undefined) { seen.set(idx[i], v = n++); corners.push([part, idx[i]]); } list[i] = v; }
    lists[part.key] = list;
  }
  const out = { lists, count: n, was, now: Object.values(lists).reduce((s, l) => s + l.length / 3, 0) };
  for (const [k, size] of Object.entries(SIZES)) { const a = out[k] = new Float32Array(n * size); corners.forEach(([p, v], i) => { for (let j = 0; j < size; j++) a[i * size + j] = p[k][v * size + j]; }); }
  return out;
}
