// The body as a function: profile rows -> any point of the surface. Units are body lengths (SL: snout tip to tail
// base = 1), t runs 0 (snout) .. 1 (tail base), y is up, x is out to the side.
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const gauss = (x, w) => Math.exp(-(x * x) / (w * w));
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Monotone cubic through rows [[t, a, b, ...]] read by column k. root: interpolate in sqrt(t), so the nose is round.
export function curve(rows, k = 1, root = false) {
  if (typeof rows === 'number') return () => rows;
  if (typeof rows === 'function') return rows;
  const n = rows.length; if (n === 1) return () => rows[0][k];
  const X = rows.map(r => root ? Math.sqrt(Math.max(0, r[0])) : r[0]), Y = rows.map(r => r[k] ?? 0), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / ((X[i + 1] - X[i]) || 1e-6));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 3 * (X[i + 1] - X[i - 1]) / ((2 * X[i + 1] - X[i] - X[i - 1]) / d[i - 1] + (X[i + 1] + X[i] - 2 * X[i - 1]) / d[i]));
  return t => {
    const x = root ? Math.sqrt(Math.max(0, t)) : t; if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1];
    let i = 0; while (i < n - 2 && x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], u = (x - X[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * Y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
// smooth open curve through points [[x,y],...]
export function spline(pts, sub = 8) {
  const out = [], n = pts.length; if (n < 3) return pts.length === 2 ? Array.from({ length: sub + 1 }, (_, i) => [lerp(pts[0][0], pts[1][0], i / sub), lerp(pts[0][1], pts[1][1], i / sub)]) : pts;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
    for (let j = 0; j < sub; j++) { const u = j / sub, u2 = u * u, u3 = u2 * u; out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u3))); }
  }
  out.push(pts[n - 1]); return out;
}

export function shapeOf(S) {
  const rows = S.profile, top = curve(rows, 1, true), bot = curve(rows, 2, true), hw = curve(rows, 3, true);
  const midC = S.mid ? curve(S.mid) : null, mid = t => { const a = top(t), b = bot(t); return midC ? clamp(midC(t), b + (a - b) * 0.12, a - (a - b) * 0.12) : (a + b) / 2; };
  const eT = curve(S.roundTop ?? 1), eB = curve(S.roundBot ?? 1);
  const pw = (x, e) => e === 1 ? x : Math.pow(x, e);
  // angle a: 0 along the back, PI along the belly. v = a / PI is the texture's vertical axis.
  function at(t, a) {
    const c = Math.cos(a), s = Math.sin(a), m = mid(t), up = c >= 0, e = (up ? eT : eB)(t), h = up ? top(t) - m : m - bot(t);
    return [pw(Math.max(0, s), e) * hw(t), m + (up ? 1 : -1) * pw(Math.abs(c), e) * h];      // [x, y]
  }
  function angleAt(t, y) {
    const m = mid(t), up = y >= m, h = up ? top(t) - m : m - bot(t), e = (up ? eT : eB)(t), q = clamp(Math.abs(y - m) / Math.max(h, 1e-6));
    const a = Math.acos(clamp(Math.pow(q, 1 / e))); return up ? a : PI - a;
  }
  const V = (t, y) => angleAt(t, y) / PI;
  const yAt = (t, v) => at(t, v * PI)[1];
  function girth(t) { // arc lengths from the mid line to the back and to the belly
    const N = 14; let g = [0, 0];
    for (const k of [0, 1]) { let p = at(t, PI / 2); for (let i = 1; i <= N; i++) { const q = at(t, PI / 2 + (k ? 1 : -1) * PI / 2 * i / N); g[k] += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } }
    return g;
  }
  const G = S.gill === false ? null : { t: 0.27, v: [0.2, 0.86], bulge: 0.05, lift: 0.006, vc: 0.55, ...S.gill };
  if (G && G.bulge >= 0.035 && !G.exact) { G.bulge *= 1.45; G.v = [lerp(G.v[0], G.vc, 0.2), lerp(G.v[1], G.vc, 0.06)]; }   // a real cover is a rounded flap that starts level with the eye, not a collar
  const gillT = v => { if (!G) return 0; const q = (v - G.vc) / ((v < G.vc ? G.vc - G.v[0] : G.v[1] - G.vc) || 1); return G.t - G.bulge * q * q; };
  const latC = S.lateral === false ? null : S.lateral?.path ? curve(S.lateral.path) : null;
  const latV = t => latC ? V(t, latC(t)) : 0.5;                       // lateral line, given as [[t, y]...]
  const D = S.displace, bump = (t, v, side = 1) => D ? D(t, v, { side, gauss, smooth, top, bot, hw, y: yAt(t, v) }) : 0;
  return { S, top, bot, hw, mid, eT, eB, at, angleAt, V, yAt, girth, gill: G, gillT, latV, hasLat: S.lateral !== false, bump };
}

// what the skin shader needs to know about the body, 512 stations x 4 rows of rgba
export function bodyTable(B) {
  const N = 512, d = new Float32Array(N * 4 * 4), sc = B.S.scale || {}, g = [], sz = sc.taper ?? 0.35; let gm = 0;
  for (let i = 0; i < N; i++) { const k = B.girth(i / (N - 1)); g.push(k); gm = Math.max(gm, k[0] + k[1]); }
  let X = 0; const size = sc.size || 0.02;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), k = g[i], s = size * Math.pow(clamp((k[0] + k[1]) / gm, 0.05), sz); X += 1 / (N - 1) / s;
    const lv = B.latV(t), arc = (lv - 0.5) * 2 * (lv < 0.5 ? k[0] : k[1]), gv = B.gill && clamp(lv, B.gill.v[0], B.gill.v[1]), on = B.hasLat && B.gill && lv > 0.03 && lv < 0.97 ? smooth(B.gillT(gv) + 0.005, B.gillT(gv) + 0.02, t) * (1 - smooth(0.985, 1, t)) : 0;
    d.set([Math.max(k[0], 1e-4), Math.max(k[1], 1e-4), X, s], i * 4); const e = 0.0015, a = clamp(t - e), b = clamp(t + e), sl = f => (f(b) - f(a)) / (b - a), run = Math.hypot(1, (Math.abs(sl(B.top)) + Math.abs(sl(B.bot)) + Math.abs(sl(B.hw))) / 3);   // skin length per unit of t: many times 1 on a blunt snout
    d.set([arc, on, run, 0], (N + i) * 4); const m = B.mid(t); d.set([B.hw(t), m, B.top(t) - m, m - B.bot(t)], (2 * N + i) * 4); d.set([B.eT(t), B.eB(t), 0, 0], (3 * N + i) * 4);
  }
  return d;
}
