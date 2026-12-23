// Hull lines. A hull is described by fair curves over s (0 stern .. 1 stem) and planked strake by strake.
import { V, curve, rectProf, roundProf, col } from './boatsKit.js';
import { clamp, lerp, smooth } from '../core/util.js';

export function makeHull(d) {
  const C = {}; for (const k of ['sheer', 'half', 'keel', 'p', 'q']) C[k] = typeof d[k] === 'number' ? () => d[k] : curve(d[k]);
  const { L, rakeB = 0.5, rakeS = 0.15 } = d, N = 44;
  const zAt = s => (s - 0.5) * L;
  function raw(s, t) { // t 0 keel .. 1 sheer
    const a = t * Math.PI / 2, b = C.half(s), yk = C.keel(s), ys = C.sheer(s), x = b * Math.pow(Math.sin(a), C.p(s)), h = 1 - Math.pow(Math.max(0, Math.cos(a)), C.q(s)), y = lerp(yk, ys, h);
    const wb = Math.pow(smooth(0.45, 1, s), 1.6), ws = Math.pow(1 - smooth(0, 0.35, s), 1.5);
    return [x, y, zAt(s) - rakeB * wb * (1 - h) + rakeS * ws * (1 - h)];
  }
  const cache = new Map();
  function section(s) {
    const key = Math.round(s * 4096); if (cache.has(key)) return cache.get(key);
    const p = [], g = [0]; for (let i = 0; i <= N; i++) { p.push(raw(s, i / N)); if (i) g.push(g[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); }
    const r = { p, g, G: g[N] }; cache.set(key, r); return r;
  }
  // v = fraction of girth from keel to sheer
  function pt(s, v) { const S = section(s), t = clamp(v) * S.G; let i = 1; while (i < N && S.g[i] < t) i++; const f = (t - S.g[i - 1]) / (S.g[i] - S.g[i - 1] || 1), a = S.p[i - 1], b = S.p[i]; return V(lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)); }
  function normal(s, v) { const e = 0.012, a = pt(clamp(s - e), v), b = pt(clamp(s + e), v), c = pt(s, clamp(v - 0.02)), f = pt(s, clamp(v + 0.02)); return f.sub(c).cross(b.sub(a)).normalize(); }
  const atY = (s, y) => { const S = section(s); if (y >= S.p[N][1]) return S.p[N]; for (let i = 1; i <= N; i++) if (S.p[i][1] >= y) { const a = S.p[i - 1], b = S.p[i], f = clamp((y - a[1]) / (b[1] - a[1] || 1)); return [lerp(a[0], b[0], f), y, lerp(a[2], b[2], f)]; } return S.p[N]; };
  const lvl = new Map();
  function halfAt(z, y) { // half breadth of the hull skin at a height and position along the boat
    const k = y.toFixed(3); if (!lvl.has(k)) lvl.set(k, Array.from({ length: 73 }, (_, i) => atY(i / 72, y)));
    const T = lvl.get(k); if (z <= T[0][2]) return z < T[0][2] - 0.05 ? 0 : T[0][0]; for (let i = 1; i < 73; i++) if (T[i][2] >= z) { const a = T[i - 1], b = T[i], f = (z - a[2]) / (b[2] - a[2] || 1); return lerp(a[0], b[0], f); } return 0;
  }
  const sOfZ = z => clamp(z / L + 0.5);
  const sheerPts = (n = 40, dx = 0, dy = 0, s0 = 0, s1 = 1, side = 1) => Array.from({ length: n + 1 }, (_, i) => { const s = lerp(s0, s1, i / n), p = pt(s, 1); return V(Math.max(0, p.x + dx) * side, p.y + dy, p.z); });
  return { d, L, pt, normal, halfAt, section, atY, sheerPts, sheerY: z => C.sheer(sOfZ(z)), sOfZ, B: Math.max(...Array.from({ length: 30 }, (_, i) => C.half(i / 29))) * 2 };
}

// planking, keel, stem, transom, inner skin, gunwale and rubbing strake
export function buildHull(k, h, o = {}) {
  const { strakes = 9, clinker = false, ns = 34, mat = 'wood', color = 0xffffff, paint = 1, wear = 0.4, lap = 0.016, sheerColor, sheerN = 1, inner = {}, trim = {}, transom = {} } = o;
  const tone = Array.from({ length: strakes }, () => 0.94 + k.r() * 0.12), end = 0.995, R = clinker ? [[0, 1], [0.33, 0.67], [0.67, 0.33], [1, 0]] : [[0, -0.35], [0.05, 0], [0.5, 0], [0.95, 0], [1, -0.35]];
  for (const side of [1, -1]) for (let q = 0; q < strakes; q++) {
    const c = col(q >= strakes - sheerN && sheerColor !== undefined ? sheerColor : color).map(x => x * tone[q]), w = [wear * (0.8 + k.r() * 0.4), wear * (0.8 + k.r() * 0.4)];
    const P = (i, v, off) => { const s = i / ns * end, vv = (q + v) / strakes, p = h.pt(s, vv), n = h.normal(s, vv); if (n.x < 0) n.negate(); const taper = clinker ? off * smooth(1, 0.93, s) : off; p.addScaledVector(n, taper * lap); return [p.x * side, p.y, p.z, p.z, vv * h.section(s).G]; };
    k.grid(mat, ns, R.length - 1, (i, j) => P(i, R[j][0], R[j][1]), { flip: side > 0, colorFn: () => c, surfFn: i => [paint, lerp(w[0], w[1], i / ns), 1, 1], jitter: 0 });
    if (clinker && q) k.grid(mat, ns, 1, (i, j) => { const p = P(i, 0, j); p[5] = 0.6; return p; }, { flip: side > 0, colorFn: () => c, surfFn: () => [paint, wear, 1, 0.6], shade: 1, jitter: 0 });
  }
  // transom
  const tn = transom.boards || 4; if (h.section(0).p[44][0] > 0.05) for (let q = 0; q < tn; q++) k.grid(transom.mat || mat, 10, 6, (i, j) => { const v = (q + [0, 0.05, 0.12, 0.22, 0.34, 0.48, 0.62, 0.76, 0.88, 0.95, 1][i]) / tn, yk = h.pt(0, 0).y, y = lerp(yk, h.pt(0, 1).y, v), p = h.atY(0, y), x = (p[0] + lap * 0.6) * (j / 3 - 1); return [x, y, p[2] - 0.006 + (i === 0 || i === 10 ? 0.007 : 0), x, y]; }, { color: transom.color ?? color, paint: transom.paint ?? paint, wear: transom.wear ?? wear, hull: 1, surf: [transom.paint ?? paint, transom.wear ?? wear, 1, 1] });
  // keel and stem as one swept timber
  const kc = trim.keel ?? 0.07, line = []; for (let i = 0; i <= 26; i++) line.push(h.pt(i / 26, 0)); for (let i = 1; i <= 14; i++) line.push(h.pt(1, i / 14)); line.push(h.pt(1, 1).add(V(0, trim.stemUp ?? 0.10, 0.03)));
  const ko = { color: trim.keelColor ?? color, paint: trim.keelPaint ?? paint, wear: Math.min(1, wear + 0.15), hull: 1, surf: [trim.keelPaint ?? paint, Math.min(1, wear + 0.15), 1, 1] };
  { const T = kc, X = V(1, 0, 0); // profile in the centre plane: half outside the skin
    const pos = line.map((p, i) => { const t = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize(); return { p, n: V(0, 0, 0).crossVectors(t, X).multiplyScalar(-1).normalize(), l: 0 }; }); let l = 0; pos.forEach((q, i) => { if (i) l += q.p.distanceTo(pos[i - 1].p); q.l = l; }); if (pos[3].n.y > 0) pos.forEach(q => q.n.negate());
    const ring = [[-T / 2, -T * 0.6], [-T / 2, T * 0.75], [-T / 4, T], [T / 4, T], [T / 2, T * 0.75], [T / 2, -T * 0.6]];
    for (let e = 0; e < 5; e++) k.grid(mat, pos.length - 1, 1, (i, j) => { const a = ring[e + j], q = pos[i]; return [a[0], q.p.y + q.n.y * a[1], q.p.z + q.n.z * a[1], q.l, e * T + j * T]; }, { ...ko, jitter: 0, flip: true });
    const top = pos[pos.length - 1]; k.at(0, top.p.y, top.p.z + T * 0.25); k.box(mat, T, 0.02, T * 1.8, ko); k.end(); }
  // inner skin, seen above the sole
  if (inner.y !== undefined) { const t = inner.t ?? 0.03; for (const side of [1, -1]) k.grid(mat, ns, 5, (i, j) => { const s = lerp(0.0, 1, i / ns), S = h.section(s), a = h.atY(s, inner.y - 0.04), y = lerp(a[1], h.pt(s, 1).y, j / 5), p = h.atY(s, y); return [Math.max(0.0, p[0] - t) * side, y, p[2] + (i === 0 ? t : 0), p[2], y]; }, { flip: side < 0, color: inner.color ?? color, paint: inner.paint ?? paint, wear: inner.wear ?? wear });
    if (h.section(0).p[44][0] > 0.05) k.grid(mat, 3, 4, (i, j) => { const y = lerp(inner.y - 0.04, h.pt(0, 1).y, i / 3), p = h.atY(0, y), x = p[0] * (j / 2 - 1); return [x, y, p[2] + t + 0.012, x, y]; }, { flip: true, color: inner.color ?? color, paint: inner.paint ?? paint, wear: inner.wear ?? wear }); }
  // frames
  if (inner.ribs) for (let i = 0; i < inner.ribs; i++) { const s = lerp(0.06, 0.93, i / (inner.ribs - 1)); for (const side of [1, -1]) { let prev = null; for (let j = 0; j <= 4; j++) { const y = lerp(inner.y - 0.02, h.pt(s, 1).y - 0.01, j / 4), p = h.atY(s, y), q = V((p[0] - (inner.t ?? 0.03) - 0.012) * side, y, p[2]); if (prev && q.x * side > 0.03) k.beam(mat, prev.clone(), q.clone(), inner.ribW ?? 0.035, inner.ribW ?? 0.035, { color: inner.ribColor ?? inner.color ?? color, paint: inner.ribPaint ?? inner.paint ?? paint, wear: 0.4, over: 0.01, bevel: 0.006, up: V(0, 0, 1) }); prev = q; } } }
  // gunwale cap and rubbing strake
  const cw = trim.capW ?? 0.075, ch = trim.capH ?? 0.035, tc = { color: trim.color ?? 0x8a5a30, paint: trim.paint ?? 0, wear: trim.wear ?? 0.3 };
  for (const side of [1, -1]) {
    k.sweep(trim.mat || 'wood', h.sheerPts(40, -cw * 0.22, ch * 0.45, 0, 0.997, side), rectProf(cw, ch), tc);
    if (trim.rub !== 0) k.sweep(trim.mat || 'wood', h.sheerPts(40, (trim.rub ?? 0.03) * 0.5, -(trim.rubDrop ?? 0.10), 0, 0.99, side), trim.rubRound ? roundProf(trim.rub ?? 0.03, 7) : rectProf(trim.rub ?? 0.03, 0.05, 0.01), { ...tc, color: trim.rubColor ?? tc.color, paint: trim.rubPaint ?? tc.paint });
  }
  const p0 = h.pt(0, 1); if (p0.x > 0.05) k.sweep(trim.mat || 'wood', [V(-p0.x - 0.02, p0.y + ch * 0.45, p0.z), V(p0.x + 0.02, p0.y + ch * 0.45, p0.z)], rectProf(cw, ch), tc);
}

// lengthwise deck planks clipped to an outline hw(z); y flat. skip(x,z) leaves openings
export function deckPlanks(k, hw, y, z0, z1, o = {}) {
  const w = o.w ?? 0.115, c = 0.006, B = Math.max(...Array.from({ length: 30 }, (_, i) => hw(lerp(z0, z1, i / 29)))), n = Math.ceil(B / w), step = o.step ?? 0.3, base = { color: o.color ?? 0xa9855c, paint: o.paint ?? 0, wear: o.wear ?? 0.45 };
  for (let i = -n; i < n; i++) { const xa = i * w, xb = xa + w; let z = z0 + (k.r() - 1) * 1.6;
    while (z < z1) { const e = Math.min(z1, z + 1.8 + k.r() * 1.8), s = Math.max(z0, z); if (e - s > 0.02 && e - s < 9) { const m = Math.max(1, Math.ceil((e - s) / step)), dy = (k.r() - 0.5) * 0.003; let any = false;
        const row = j => { const zz = clamp(lerp(s, e, j / m), s + 0.0015, e - 0.0015), H = Math.max(0, hw(zz)); const a = clamp(xa, -H, H), b = clamp(xb, -H, H); if (b - a > 0.01) any = true; return [zz, a, b]; }, rows = Array.from({ length: m + 1 }, (_, j) => row(j)); const sk = o.skip && o.skip((xa + xb) / 2, (s + e) / 2);
        if (any && !sk) { k.grid('wood', m, 3, (a, b) => { const [zz, x0, x1] = rows[a], x = b === 0 ? x0 : b === 1 ? Math.min(x0 + c, (x0 + x1) / 2) : b === 2 ? Math.max(x1 - c, (x0 + x1) / 2) : x1; return [x, y + dy - (b === 0 || b === 3 ? 0.009 : 0), zz, zz, x, b === 0 || b === 3 ? 0.35 : 1]; }, { ...base, shade: 1, jitter: 0.10 });
          for (const zz of [rows[0], rows[m]]) if (zz[2] - zz[1] > w * 0.8 && o.bungs !== false) for (const x of [0.25, 0.75]) k.at(lerp(zz[1], zz[2], x), y + dy + 0.0012, zz[0] + (zz === rows[0] ? 0.05 : -0.05)).push('metal', [0, 0, 0, .006, 0, 0, .003, 0, .0052, -.003, 0, .0052, -.006, 0, 0, -.003, 0, -.0052, .003, 0, -.0052], Array(7).fill([0, 1, 0]).flat(), Array(14).fill(0), [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4, 0, 6, 5, 0, 1, 6], { color: 0x3a3028, paint: 1, wear: 0.5 }).end(); } }
      z = e; } }
  // dark bed under the seams
  if (o.bed !== false) { const N = 24; k.grid('wood', N, 1, (i, j) => { const zz = lerp(z0, z1, i / N), H = Math.max(0, hw(zz)); return [j ? H : -H, y - 0.02, zz, zz, j]; }, { color: 0x1c1510, paint: 1, wear: 0 }); }
}
// walkable rectangles that stay inside the outline
export function deckRects(hw, y, z0, z1, n = 6, margin = 0.12) {
  const out = []; for (let i = 0; i < n; i++) { const a = lerp(z0, z1, i / n), b = lerp(z0, z1, (i + 1) / n), w = 2 * (Math.min(hw(a), hw(b), hw((a + b) / 2)) - margin); if (w > 0.35) out.push({ x: 0, z: (a + b) / 2, w, l: b - a + 0.02, y }); } return out;
}
