// Cut geometry and a CPU copy of the shader's light path, used for picking, for flying the scope to a feature and for the plot.
// Units: girdle radius = 1. Table faces +z. A cut is a convex set of planes [nx,ny,nz,d] (inside: n.p <= d) plus an optional elliptical girdle.
const D = Math.PI / 180;
export const GT = 0.03; // half the girdle's height
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// 3x3 matrices as rows
export const mul = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export const tmul = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
export const mm = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
export const rotX = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
export const rotY = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
export const rotZ = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
export const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export function ortho(m) { const x = norm(m[0]); let y = sub(m[1], x.map((v) => v * dot(x, m[1]))); y = norm(y); return [x, y, cross(x, y)]; }

const planeThrough = (a, b, c) => { let n = norm(cross(sub(b, a), sub(c, a))); if (dot(n, a) < 0) n = n.map((v) => -v); return [...n, dot(n, a)]; };
const polar = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];

function brilliant(ax = 1, crown = 34.5, pav = 40.8, table = 0.57) {
  const P = [], c = crown * D, p = pav * D, s = 21 * D, zt = GT + Math.tan(c) * (1 - table);
  P.push([0, 0, 1, zt]);
  const h = 22.5 * D, bez = Math.sin(c) + Math.cos(c) * GT, ds = Math.sin(s) * table * Math.cos(h) + Math.cos(s) * zt;
  // star tip: where the star meets the two bezels beside it
  const A = Math.cos(h) * Math.sin(c), B = Math.cos(c), C = Math.sin(s), E = Math.cos(s), det = A * E - B * C;
  const rs = (bez * E - B * ds) / det, zs = (A * ds - bez * C) / det;
  const rl = 0.24, zl = (rl * Math.cos(h) * Math.sin(p) - (Math.sin(p) + Math.cos(p) * GT)) / Math.cos(p);
  for (let k = 0; k < 8; k++) {
    const a = k * 45 * D;
    P.push([Math.sin(c) * Math.cos(a), Math.sin(c) * Math.sin(a), Math.cos(c), bez]);
    P.push([Math.sin(s) * Math.cos(a + h), Math.sin(s) * Math.sin(a + h), Math.cos(s), ds]);
    P.push([Math.sin(p) * Math.cos(a), Math.sin(p) * Math.sin(a), -Math.cos(p), Math.sin(p) + Math.cos(p) * GT]);
    for (const g of [-1, 1]) {
      P.push(planeThrough(polar(1, a, GT), polar(1, a + g * h, GT), polar(rs, a + g * h, zs)));
      P.push(planeThrough(polar(1, a, -GT), polar(1, a + g * h, -GT), polar(rl, a + g * h, zl)));
    }
  }
  const planes = P.map(([x, y, z, d]) => { const n = [x / ax, y, z], l = len(n); return [n[0] / l, n[1] / l, n[2] / l, d / l]; });
  return { planes, gird: [1 / (ax * ax), 1], ax };
}
function step(wx = 0.8, wy = 1.06) {
  const P = [], sides = [];
  for (let i = 0; i < 8; i++) { const a = i * 45 * D; sides.push([Math.cos(a), Math.sin(a), i % 2 ? (wx + wy) * 0.7071 * 0.87 : i % 4 ? wy : wx]); }
  const crown = [[0, 47], [0.09, 39], [0.18, 30]], pav = [[0, 52], [0.17, 44], [0.36, 37]];
  const row = (list, sg, stop) => { let z = GT; const out = []; list.forEach(([ins, ang], i) => { out.push([ins, ang * D, z]); const next = list[i + 1]?.[0] ?? stop; z += (next - ins) * Math.tan(ang * D); }); out.end = z; out.sg = sg; return out; };
  const C = row(crown, 1, 0.3), V = row(pav, -1, 0.7);
  P.push([0, 0, 1, C.end]);
  for (const rowset of [C, V]) for (const [ins, a, z] of rowset) for (const [x, y, w] of sides) P.push([x * Math.sin(a), y * Math.sin(a), rowset.sg * Math.cos(a), (w - ins) * Math.sin(a) + z * Math.cos(a)]);
  for (const [x, y, w] of sides) P.push([x, y, 0, w]);
  return { planes: P, gird: null, ax: 1, girdPlanes: P.length - 8 };
}
export const CUTS = { round: brilliant(), oval: brilliant(0.8, 35, 42), step: step() };

// Facet polygons, for the plot on the report.
export function facets(cut) {
  const P = cut.planes, N = P.length, faces = P.map(() => []);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const u = cross(P[i], P[j]); if (len(u) < 1e-5) continue;
    for (let k = j + 1; k < N; k++) {
      const det = dot(u, P[k]); if (Math.abs(det) < 1e-6) continue;
      const a = cross(P[j], P[k]), b = cross(P[k], P[i]);
      const v = [0, 1, 2].map((q) => (a[q] * P[i][3] + b[q] * P[j][3] + u[q] * P[k][3]) / det);
      if (cut.gird && v[0] * v[0] * cut.gird[0] + v[1] * v[1] * cut.gird[1] > 1.002) continue;
      if (P.some((p) => dot(p, v) > p[3] + 1e-5)) continue;
      for (const f of [i, j, k]) if (!faces[f].some((w) => len(sub(w, v)) < 1e-4)) faces[f].push(v);
    }
  }
  if (cut.gird) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { // edges that end on the round girdle
    const u = cross(P[i], P[j]), l2 = dot(u, u); if (l2 < 1e-8) continue;
    const a = cross(P[j], u), b = cross(u, P[i]), o = [0, 1, 2].map((q) => (a[q] * P[i][3] + b[q] * P[j][3]) / l2), [gx, gy] = cut.gird;
    const A = u[0] * u[0] * gx + u[1] * u[1] * gy, B = o[0] * u[0] * gx + o[1] * u[1] * gy, C = o[0] * o[0] * gx + o[1] * o[1] * gy - 1, k = B * B - A * C; if (A < 1e-9 || k < -1e-7) continue;
    for (const s of [-1, 1]) { const v = add(o, u, (-B + s * Math.sqrt(Math.max(0, k))) / A); if (P.some((p) => dot(p, v) > p[3] + 1e-4)) continue; for (const f of [i, j]) if (!faces[f].some((w) => len(sub(w, v)) < 1e-3)) faces[f].push(v); }
  }
  return faces.map((vs, i) => {
    if (vs.length < 3) return null;
    const n = P[i], c = vs.reduce((s, v) => add(s, v), [0, 0, 0]).map((x) => x / vs.length), e = norm(sub(vs[0], c)), f = cross(n, e);
    return { n, pts: vs.slice().sort((a, b) => Math.atan2(dot(sub(a, c), f), dot(sub(a, c), e)) - Math.atan2(dot(sub(b, c), f), dot(sub(b, c), e))) };
  }).filter(Boolean);
}

export function inside(cut, p, margin = 0) {
  if (cut.gird && Math.sqrt(p[0] * p[0] * cut.gird[0] + p[1] * p[1] * cut.gird[1]) > 1 - margin) return false;
  return cut.planes.every((q) => dot(q, p) < q[3] - margin);
}
export function enter(cut, o, d) {
  let a = -1e9, b = 1e9, n = null, g = false;
  for (const q of cut.planes) {
    const nd = dot(q, d), h = q[3] - dot(q, o);
    if (Math.abs(nd) < 1e-9) { if (h < 0) return null; continue; }
    const t = h / nd;
    if (nd < 0) { if (t > a) { a = t; n = q; g = cut.girdPlanes != null && cut.planes.indexOf(q) >= cut.girdPlanes; } } else if (t < b) b = t;
  }
  if (cut.gird) {
    const [u, v] = cut.gird, A = d[0] * d[0] * u + d[1] * d[1] * v, B = o[0] * d[0] * u + o[1] * d[1] * v, C = o[0] * o[0] * u + o[1] * o[1] * v - 1, k = B * B - A * C;
    if (A > 1e-9) { if (k < 0) return null; const s = Math.sqrt(k), t0 = (-B - s) / A, t1 = (-B + s) / A; if (t0 > a) { a = t0; const p = add(o, d, t0); n = norm([p[0] * u, p[1] * v, 0]); g = true; } b = Math.min(b, t1); } else if (C > 0) return null;
  }
  return a < b ? { t: a, n, girdle: g } : null;
}
export function leave(cut, p, d) {
  let b = 1e9, n = null, g = false;
  for (const q of cut.planes) { const nd = dot(q, d); if (nd < 1e-7) continue; const t = (q[3] - dot(q, p)) / nd; if (t < b) { b = t; n = q; } }
  if (cut.gird) {
    const [u, v] = cut.gird, A = d[0] * d[0] * u + d[1] * d[1] * v, B = p[0] * d[0] * u + p[1] * d[1] * v, C = p[0] * p[0] * u + p[1] * p[1] * v - 1;
    if (A > 1e-9) { const t = (-B + Math.sqrt(Math.max(0, B * B - A * C))) / A; if (t < b) { b = t; const h = add(p, d, t); n = norm([h[0] * u, h[1] * v, 0]); g = true; } }
  }
  return { t: Math.max(b, 0), n, girdle: g };
}
export function refract(d, n, eta) {
  let c = -dot(n, d), N = n; if (c < 0) { c = -c; N = n.map((x) => -x); }
  const k = 1 - eta * eta * (1 - c * c); if (k < 0) return null;
  return norm([0, 1, 2].map((i) => eta * d[i] + (eta * c - Math.sqrt(k)) * N[i]));
}
export const reflect = (d, n) => add(d, n, -2 * dot(d, n));

// The path under one point of the view. rot is the stone's attitude (stone -> scope). Returns the segments inside the stone;
// `air` is the distance a focal plane has to travel in air to reach the start of the segment.
export function path(cut, rot, x, y, nIn, nOut, bounces = 3) {
  const o = tmul(rot, [x, y, 5]), d0 = tmul(rot, [0, 0, -1]), e = enter(cut, o, d0);
  if (!e) return null;
  let p = add(o, d0, e.t), d = refract(d0, e.n, nOut / nIn) || d0, air = e.t; const segs = [];
  for (let i = 0; i < bounces; i++) {
    const h = leave(cut, p, d); segs.push({ p, d, t: h.t, air });
    if (h.girdle) break;
    p = add(p, d, h.t); air += h.t / nIn; d = reflect(d, h.n);
  }
  return { entry: add(o, d0, e.t), girdle: e.girdle, segs };
}
// Where to put the stage and the focus so that point c sits in the middle of the view, seen directly (not in a reflection).
export function aim(cut, rot, c, nIn, nOut) {
  let [x, y] = mul(rot, c), best = null;
  for (let i = 0; i < 40; i++) {
    const r = path(cut, rot, x, y, nIn, nOut, 1); if (!r) { x *= 0.8; y *= 0.8; continue; }
    const s = r.segs[0], k = Math.min(s.t, Math.max(0, dot(sub(c, s.p), s.d))), e = mul(rot, sub(c, add(s.p, s.d, k))), err = len(e);
    if (!best || err < best.err) best = { x, y, focus: 5 - (s.air + k / nIn), err };
    if (err < 0.002) break;
    x += e[0] * 0.7; y += e[1] * 0.7;
  }
  return best;
}
