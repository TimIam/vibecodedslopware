// Geometry: the lofted body with a real mouth slit, gill flap and eye sockets, rayed fins, eyes, teeth, barbels, scutes.
// Everything is placed in body lengths (x out, y up, T toward the tail) and turned into the final mesh (nose +Z, total
// length 1, centred) at the end. aW = (jaw, gill, fin flex, phase) drives the vertex shader in fishMat.js.
import * as THREE from '../../vendor/three/build/three.core.js'; // by path: the fish worker has no import map
import { clamp, lerp, smooth, gauss, curve, rng, spline, PI, TAU } from './fishShape.js';
import { parse } from './fishPaint.js';

const RAD = PI / 180, lin = c => { const k = new THREE.Color(`rgb(${parse(c).map(Math.round).join(',')})`); return [k.r, k.g, k.b]; };
class Bucket {
  constructor() { this.p = []; this.uv = []; this.w = []; this.c = []; this.i = []; }
  v(x, y, T, u, v, w, c) { this.p.push(x, y, T); this.uv.push(u, v); this.w.push(w?.[0] || 0, w?.[1] || 0, w?.[2] || 0, w?.[3] || 0); const k = c || [1, 1, 1]; this.c.push(k[0], k[1], k[2]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  grid(nu, nv, fn, flip) { const s = this.p.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) this.v(...fn(i / nu, j / nv, i, j)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = s + i * (nv + 1) + j, b = a + nv + 1; flip ? (this.tri(a, a + 1, b), this.tri(b, a + 1, b + 1)) : (this.tri(a, b, a + 1), this.tri(b, b + 1, a + 1)); } return s; }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const WHITE = [0.75, 0.5];   // plain, wet; u toward 0.99 takes the wet film away

export function buildGeo(B, { hi = true, cells = {}, eyeWhite } = {}) {
  const S = B.S, skin = new Bucket(), fins = new Bucket(), bits = new Bucket(), M = S.mouth, E = S.eye;
  const NR = hi ? (S.rings || 230) : 24, NU = hi ? 56 : 8, NL = hi ? 48 : 6;
  // ---- the mouth line: seam between the upper and lower sheets
  const ts = M ? M.line[0][0] : 0, tc = M ? M.line[M.line.length - 1][0] : 0, ym = M ? curve(M.line) : () => 0, gap = M?.gap || 0, inferior = ts > 0.002;
  const mg = t => gap * (1 - smooth(tc * 0.55, tc, t));
  const seam = (t, s = 0) => {
    if (!M || !hi) return PI * 0.5;
    if (t < ts) return PI;
    if (t <= tc) return B.angleAt(t, ym(t) + s * mg(t));
    return lerp(B.angleAt(tc, ym(tc)), PI * 0.5, smooth(tc, Math.min(0.95, tc + 0.22), t));
  };
  const jawW = (t, q) => { if (!M || !hi) return 0; const a = lerp(tc * 0.72, tc * 0.92, q), b = lerp(tc, tc + (M.throat ?? 0.07), q); return 1 - smooth(a, b, t); };   // q: 0 at the lip .. 1 under the chin
  const lip = { h: 0.004, w: 0.009, ...M?.lip }, H = [M?.hinge?.[0] ?? tc + 0.02, M?.hinge?.[1] ?? (M ? ym(tc) : 0)], jut = M?.jut || 0;
  const G = B.gill;
  const headW = G ? clamp(B.hw(G.t) / 0.065, 0.1, 1.15) : 1, lift = S.gill?.lift ?? 0.006 * headW;   // a narrow head has a small cover
  const gillLift = (t, v) => { if (!G) return 0; const e = smooth(lerp(G.v[0], G.vc, 0.3), lerp(G.v[0], G.vc, 1.05), v) * (1 - smooth(lerp(G.v[1], G.vc, 0.85), lerp(G.v[1], G.vc, 0.1), v));   // only where the edge runs across the rings: on the slant the mesh would saw it, and there the relief map does the work
     if (e <= 0) return 0; const x = t - B.gillT(v); return e * lift * (x <= 0 ? Math.exp(x / 0.05) : lerp(1, -0.45, smooth(0, 0.011, x)) * (x > 0.011 ? Math.exp(-(x - 0.011) / 0.02) : 1)); };
  const gillW = (t, v) => { if (!G) return 0; const e = smooth(G.v[0], lerp(G.v[0], G.vc, 0.85), v) * (1 - smooth(lerp(G.v[1], G.vc, 0.75), G.v[1] - 0.02, v)), x = t - B.gillT(v); return 0.85 * headW * e * smooth(-0.095, 0, x) * (1 - smooth(0, 0.018, x)); };   // hinged in front, widest at mid height, eased over a few rings behind the slit so its edge never shows as a saw
  // angle from the lip, eased where the two flanks meet: a plain |a - sm| has a kink on the midline, and it folded the middle of the upper lip
  const fromLip = (a, sm) => { const up = a <= sm, x = up ? a : PI - a, m = Math.max(up ? sm : PI - sm, 1e-3), e = 0.4 * m; return m - Math.sqrt(x * x + e * e) * m / Math.sqrt(m * m + e * e); };
  const lipH = (t, a, sm) => { if (!M || !hi || t > tc + 0.012 || t < ts) return 0; const R = Math.max(0.004, (B.top(t) - B.bot(t)) / 2), d = lerp(Math.min(R * PI, Math.abs(B.at(t, a)[1] - B.at(t, sm)[1])), fromLip(a, sm) * R, inferior ? 1 : smooth(0.008, 0.035, t)), w = lip.w, f = 1 - smooth(tc - 0.004, tc + 0.012, t); return f * lip.h * (gauss(d - w * 0.5, w * 0.55) - 0.4 * gauss(d - w * 1.7, w * 0.4)); };
  const eyes = E ? [E, ...(S.moreEyes || [])] : [];
  const eyeH = (t, y, side) => { let h = 0; if (hi) for (const e of eyes) if (!e.oneSide || e.oneSide === side) h += eyeH1(e, t, y); return h; };
  const eyeH1 = (E, t, y) => { const d = Math.hypot(t - E.t, y - E.y) / E.r; if (d > 2.4) return 0; return E.r * ((E.socket ?? 0.10) * gauss(d - 1.22, 0.2) - (E.depth ?? 0.34) * (1 - smooth(0.72, 1.0, d)) - 0.05 * gauss(d - 1.7, 0.25)); };

  // ---- body
  const tb = S.tailBase ?? 0.04, ends = S.tailThin ?? 0.05;
  const pt = (t, a, side) => { const [x, y] = B.at(t, a); return [x * side * (tb ? lerp(1, ends, smooth(0.9, 1, t)) : 1), y]; };
  const stretch = (t, y) => { if (!tb || t < 0.93) return 0; const h = (B.top(t) - B.bot(t)) / 2 || 1, q = clamp((y - (B.top(t) + B.bot(t)) / 2) / h, -1, 1); return tb * smooth(0.93, 1, t) * (1 - 0.8 * q * q) ; };
  // the nose is round (its height grows with the root of t), so the first rings must start as u squared: spaced evenly in t, the whole lip fell between ring 0 and ring 1 and showed as a folded fan
  const tOf = u => hi ? Math.pow(Math.sqrt(u * u * 1.06 + 0.0009) - 0.03, (S.ringPow || 1.45) - 0.15) : Math.pow(u, 1.25);
  // behind a beak the lip stands off the mouth line, so the skin starts where the profile is deep enough to reach it: no thread of skin across the teeth
  const tLip = [1, -1].map(s => { if (!M?.beak || !hi) return 0; let t = 0; while (t < tc * 0.6 && (s > 0 ? B.top(t) - ym(t) - mg(t) : ym(t) - mg(t) - B.bot(t)) < 0) t += 0.00005; return t; });
  const sheet = (N, upper) => {
    const s0 = skin.p.length / 3, id = [];
    for (let i = 0; i <= NR; i++) {
      const t = Math.max(tOf(i / NR), upper ? tLip[0] : tLip[1]), am = seam(t, upper ? 1 : -1);
      for (let j = 0; j <= N; j++) {
        const q0 = 2 * j / N - 1, side = q0 < 0 ? -1 : 1, q = Math.abs(q0), f = 1 - Math.pow(1 - q, 1.35), a = upper ? am * f : PI - (PI - am) * f, v = a / PI, [x, y] = pt(t, a, q0 === 0 ? 0 : side);
        const jw = upper ? 0 : jawW(t, 1 - q), T = t + stretch(t, y) - (upper ? 0 : jut * jw * (1 - t / (tc + 0.07)));
        id.push(skin.v(x, y, T, t, v, [jw, gillW(t, v), 0, 0]));
      }
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < N; j++) { const a = s0 + i * (N + 1) + j, b = a + N + 1; upper ? (skin.tri(a, a + 1, b), skin.tri(b, a + 1, b + 1)) : (skin.tri(a, b, a + 1), skin.tri(b, b + 1, a + 1)); }
    // close the tail end under the caudal fin
    const e0 = s0 + NR * (N + 1); if (!tb) for (let j = 0; j < N; j++) { const a = e0 + j, y1 = skin.p[a * 3 + 1], y2 = skin.p[a * 3 + 4], c = skin.v(0, y1 * 0.97, skin.p[a * 3 + 2] + 0.004, 0.995, skin.uv[a * 2 + 1]), d = skin.v(0, y2 * 0.97, skin.p[a * 3 + 5] + 0.004, 0.995, skin.uv[a * 2 + 3]); upper ? (skin.tri(a, a + 1, c), skin.tri(c, a + 1, d)) : (skin.tri(a, c, a + 1), skin.tri(c, d, a + 1)); }
    return [s0, id];
  };
  const [u0] = sheet(NU, true), [l0] = sheet(NL, false), bodyN = skin.p.length / 3;
  // displace along the normal (inward here, because T runs opposite to z): lips, gill cover, eye socket, and whatever the species adds
  {
    const g = toGeo(skin), n = g.attributes.normal.array; weld(skin.p, n, bodyN);
    for (let k = 0; k < bodyN; k++) { const t = skin.uv[k * 2], v = skin.uv[k * 2 + 1], y = skin.p[k * 3 + 1], up = k < l0, sd = skin.p[k * 3] < 0 ? -1 : 1, e = -lipH(t, v * PI, seam(t, up ? 1 : -1)) - smooth(0, 0.004, t) * (gillLift(t, v) + eyeH(t, y, sd) + B.bump(t, v, sd)); if (!e) continue; skin.p[k * 3] += n[k * 3] * e; skin.p[k * 3 + 1] += n[k * 3 + 1] * e; skin.p[k * 3 + 2] += n[k * 3 + 2] * e; }
  }
  // the same surface for anything that sits on it: point and outward normal at (t, y)
  const surf = (t, y, side = 1) => { const a = B.angleAt(t, y), e = 0.004, p = B.at(t, a), du = B.at(clamp(t + e), a), dv = B.at(t, clamp(a + 0.03, 0, PI)), dv0 = B.at(t, clamp(a - 0.03, 0, PI)); const Tu = V3(du[0] - p[0], du[1] - p[1], e), Tv = V3(dv[0] - dv0[0], dv[1] - dv0[1], 0), n = new THREE.Vector3().crossVectors(Tu, Tv).normalize(); if (n.x < 0) n.negate(); return { p: V3(p[0] * side, p[1], t), n: V3(n.x * side, n.y, n.z), v: a / PI }; };

  // ---- a tapering tube through points [x, y, T]; col or skin [t, v] decides the material
  function tube(pts, radii, { col, skin: sk, sides = hi ? 8 : 4, w, flat = 1, up: upv, uvLen = 0.05, cap = true } = {}) {
    if (!hi && pts.length > 7) { const all = pts; pts = Array.from({ length: 7 }, (_, i) => all[Math.round(i / 6 * (all.length - 1))]); }
    const bk = sk ? skin : bits, C = pts.map(p => V3(...p)), n = C.length, k = col && lin(col), R = q => { const s = q * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(s)); return radii.length < 2 ? radii[0] : lerp(radii[i], radii[i + 1], s - i); };
    let U = upv ? V3(...upv) : V3(0, 1, 0);
    return bk.grid(n - 1, sides, (a, b, i) => { const q = V3().subVectors(C[Math.min(n - 1, i + 1)], C[Math.max(0, i - 1)]).normalize(), A = V3().crossVectors(q, Math.abs(q.dot(U)) > 0.95 ? V3(1, 0, 0) : U).normalize(), D = V3().crossVectors(A, q), r = i === n - 1 && cap ? R(1) * 0.15 : R(a), c = C[i], ca = Math.cos(b * TAU) * r, sa = Math.sin(b * TAU) * r * flat; return [c.x + A.x * ca + D.x * sa, c.y + A.y * ca + D.y * sa, c.z + A.z * ca + D.z * sa, ...(sk ? [sk[0] + a * uvLen, sk[1] + (b < 0.5 ? b : 1 - b) * 0.04] : WHITE), w ? w(a, c) : null, k]; }, false);
  }

  // ---- fins
  const TT = { spines: [] };
  function rayFn(F, rootAt) {   // -> ray(s) = list of points root to tip
    const L = curve(F.rows, 1), A = curve(F.rows, 2), C = F.rows[0].length > 3 ? curve(F.rows, 3) : () => F.curl || 0, out = [].concat(F.out ?? 0), cup = F.cup || 0, rip = F.rip || [1.2, 0.035], side = F._side || 1;
    return (s, Q) => { const o = rootAt(s), len = L(s) * (F.jag ? 1 - F.jag * rng(Math.floor(s * F.n) + 7)() : 1), th = A(s), cu = C(s), ob = (out.length > 1 ? lerp(out[0], out[1], s) : out[0]), P = [o.clone()], c = o.clone(); for (let k = 1; k <= Q; k++) { const q = (k - 0.5) / Q, a = (th + cu * q) * RAD, b = (ob + cup * q) * RAD, d = len / Q; c.x += side * Math.sin(b) * d; c.y += Math.cos(b) * Math.sin(a) * d; c.z += Math.cos(b) * Math.cos(a) * d; const z = Math.sin(s * rip[0] * TAU + q * 2.2 + (F.seed || 0)) * rip[1] * len * (k / Q) * (k / Q), p = c.clone(); if (F._paired) { p.y += z * Math.sin(b) ; p.x += side * z * Math.cos(b); } else p.x += z; P.push(p); } P.len = len; return P; };
  }
  function finMesh(F, rootAt, cell) {
    const ray = rayFn(F, rootAt), n = F.n || 14, cols = hi ? Math.max(24, Math.min(F.cols || n * 2, 160)) : (F.lowCols || (F.kind === 'caudal' ? 12 : 7)), Q = hi ? (F.steps || 12) : (F.lowSteps || (F.kind === 'caudal' ? 3 : 2)), P = []; for (let i = 0; i <= cols; i++) P.push(ray(!hi && F.base && !F.count ? Math.pow(i / cols, 1.7) : i / cols, Q));
    const flex = F.flex ?? 1, ph = F.phase ?? 2.5;
    fins.grid(cols, Q, (s, q, i, j) => { if (!hi && F.base && !F.count) s = Math.pow(s, 1.7); const p = P[i][j]; return [p.x, p.y, p.z, cell[0] + (cell[2] * (0.004 + 0.992 * s)), cell[1] + cell[3] * (0.997 - 0.993 * q), [0, 0, (F._paired ? -1 : 1) * P[i].len * q * q * flex + (F._paired ? -1e-5 : 0), s * ph + (F.at ? F.at[0] : F.base ? F.base[0] : 1) * 5]]; });
    if (hi && F.spineR && F.spines) for (let i = 0; i < F.spines; i++) { const s = (i + 0.5) / n, p = ray(s, 10); tube(p.map(v => [v.x, v.y, v.z]), [F.spineR, F.spineR * 0.75, F.spineR * 0.45, F.spineR * 0.12], { col: F.spineColor || '#c9c2a8', sides: 7, w: a => [0, 0, (F._paired ? -1 : 1) * p.len * a * a * flex, s * ph + (F.at ? F.at[0] : F.base ? F.base[0] : 1) * 5] }); }
  }
  function lobed(F, rootAt, side) { // fleshy base (coelacanth, bichir-like), then the fan from its end
    const Lb = F.lobe, o = rootAt(0.5), A = curve(F.rows, 2)(0.5) * RAD, b = [].concat(F.out ?? 0)[0] * RAD, D = V3(side * Math.sin(b), Math.cos(b) * Math.sin(A), Math.cos(b) * Math.cos(A)), W = V3().subVectors(rootAt(1), rootAt(0)), w0 = W.length() / 2; W.normalize(); const N = V3().crossVectors(D, W).normalize(), v = B.V(clamp(o.z), o.y), e = o.clone().addScaledVector(D, Lb.len), st = o.clone().addScaledVector(D, -Lb.len * 0.35), th = Lb.thick || Lb.r * 0.6;
    skin.grid(hi ? 14 : 4, hi ? 16 : 6, (a, c) => { const r = Math.sqrt(Math.max(0, 1 - Math.pow(clamp((a - 0.72) / 0.28), 2))), w = lerp(w0, Lb.r, smooth(0, 0.6, a)) * Math.max(r, 0.02), h = th * lerp(1.5, 1, a) * Math.max(r, 0.02), p = st.clone().addScaledVector(V3().subVectors(e, st), a * 1.06).addScaledVector(W, Math.cos(c * TAU) * w).addScaledVector(N, Math.sin(c * TAU) * h); return [p.x, p.y, p.z, clamp(o.z + a * Lb.len * 0.9), clamp(v + (c < 0.5 ? c : 1 - c) * 0.12), [0, 0, 0, 0]]; }, side > 0);
    return s => { const k = 2 * s - 1; return e.clone().addScaledVector(W, k * Lb.r * 0.92).addScaledVector(D, -Lb.len * 0.28 * k * k - Lb.len * 0.08); };
  }
  for (const [key, F0] of Object.entries(S.fins || {})) for (const F1 of [].concat(F0)) {
    const F = { ...F1, rows: F1.rows.some(r => r.length > 3) ? F1.rows.map(r => [r[0], r[1], r[2], r[3] ?? F1.curl ?? 0]) : F1.rows, kind: F1.kind || key.replace(/\d+$/, '') }, cell = cells[F1._cell ?? key] || [0, 0, 1, 1], sink = F.sink ?? 0.006;
    if (F.kind === 'caudal') {
      const y0 = B.top(1), y1 = B.bot(1), k = F.root ?? 0.97, ins = F.inset ?? 0.02, bl = Math.min(F.bulge ?? 0.03, tb + ins - 0.002);   // never behind the end of the flesh
      let R = s => V3(0, lerp(y0, y1, 0.5 + (s - 0.5) * k), 1 - ins + bl * (1 - Math.pow(2 * s - 1, 2)));
      finMesh(F, R, cell);
    } else if (F.at) {
      for (const side of (F.single ? [1] : [1, -1])) {
        const ba = (F.baseAngle ?? -65) * RAD, sp = F.span ?? 0.04, tuck = F.tuck ?? 0.88;
        let R = s => { const t = F.at[0] + Math.cos(ba) * sp * s, y = F.at[1] + Math.sin(ba) * sp * s, yy = clamp(y, B.bot(t) * 0.995, B.top(t) * 0.995); return V3(F.single ? 0 : B.at(t, B.angleAt(t, yy))[0] * tuck * side + (F.x || 0) * side, yy, t); };
        const f = { ...F, _paired: !F.single, _side: side }; if (F.lobe) R = lobed(F, R, side); finMesh(f, R, cell);
      }
    } else {
      const down = F.kind === 'anal' || F.side === -1, one = (b0, b1, f) => { let R = s => { const t = lerp(b0, b1, s); return V3(0, down ? B.bot(clamp(t)) + sink : B.top(clamp(t)) - sink, t); }; if (f.lobe) R = lobed(f, R, 1); finMesh(f, R, cell); };
      if (F.count) for (let i = 0; i < F.count; i++) { const k = F.count > 1 ? i / (F.count - 1) : 0, c = lerp(F.base[0], F.base[1], k), z = lerp(1, F.shrink ?? 0.6, k); one(c, c + (F.each || 0.012) * z, { ...F, lowCols: 2, lowSteps: 1, cols: 12, rows: F.rows.map(r => [r[0], r[1] * z, ...r.slice(2)]) }); }
      else one(F.base[0], F.base[1], F);
    }
  }

  // ---- eyes
  if (hi) for (const E of eyes) for (const side of E.oneSide ? [E.oneSide] : [1, -1]) {
    const ey = side < 0 && E.other ? { ...E, ...E.other } : E, { p, n } = surf(ey.t, ey.y, side), out = V3(side, 0, 0), N = n.clone().lerp(out, ey.face ?? 0.35).normalize(), cap = 68 * RAD, Rs = ey.r / Math.sin(cap), fl = ey.flat ?? 0.78;
    const X = V3(0, 0, 1).addScaledVector(N, -N.z).normalize(), Y = V3().crossVectors(N, X); if (Y.y < 0) Y.negate(); const c = p.clone().addScaledVector(n, ((ey.bulge ?? 0.05) - Math.max(0, (ey.depth ?? 0.34) - 0.34)) * ey.r - Rs * Math.cos(cap) * fl);
    bits.grid(14, 32, (a14, b) => { const a = Math.min(1, a14 * 14 / 12), sk = Math.max(0, a14 * 14 - 12) * 0.32 * ey.r, th = a * cap, ph = b * TAU, r = Math.sin(th) * Rs, h = Math.cos(th) * Rs * fl - sk, q = c.clone().addScaledVector(X, Math.cos(ph) * r).addScaledVector(Y, Math.sin(ph) * r).addScaledVector(N, h), k = Math.sin(th) / Math.sin(cap) * 0.5; return [q.x, q.y, q.z, 0.25 - Math.cos(ph) * k * 0.5, 0.5 - Math.sin(ph) * k, null, [1, 1, 1]]; }, side < 0);
  }

  // ---- inside of the mouth
  let inner = () => 0;
  if (M && hi) {
    const back = tc + (M.deep ?? 0.05), K = 22, I = 54, A = 0.72, cl = M.inside || ['#d8a096', '#5a1c1a', '#1a0606'], c3 = cl.map(lin), lipOut = gap < 0 ? 0 : lip.h * 0.62, t0 = M.beak ? tc * 0.22 : Math.max(ts, 0.0005);   // behind a beak the flesh starts further in
    // beyond the corner of the mouth the palate and the floor round off into a wide, low gullet that narrows to nothing: no hole to look into the body through
    const xC = B.at(tc, seam(tc))[0], yC = B.at(tc, seam(tc))[1], dm = M.dome ?? 0.018, wB = xC * 0.985 * 0.72, tB = Math.min(back, 0.9), hB = clamp(wB * 0.55, dm, Math.max(dm, 0.6 * Math.min(B.top(tB) - yC, yC - B.bot(tB)))), deep = clamp(wB * 1.6, 0.012, 0.07);
    const rim = (t, up) => B.at(t, seam(t, up ? 1 : -1)), rest = Math.min(1, dm / 0.012);
    // how far the vault of the palate or the trough of the floor lies from the rim at xi (-1 .. 1 across): a flat gum the teeth stand on, then a steep wall; never deeper than the jaw is
    inner = (t, xi, up) => { const [x0, y0] = rim(t, up), room = Math.abs((up ? B.top(t) : B.bot(t)) - y0), u = clamp((t - t0) / (back - t0)); return Math.min(room * (up ? 0.55 : 0.68), Math.max(dm, x0 * (up ? 0.5 : 0.72) * rest)) * smooth(-0.12, 0.4, u) * (1 - smooth(0.3, 0.97, Math.abs(xi))); };
    for (const up of [true, false]) {
      const s = up ? 1 : -1;
      bits.grid(I, K, (a, b) => {
        const g = clamp((a - A) / (1 - A)), t = a < A ? lerp(t0, back, a / A) : back + deep * Math.sin(g * PI / 2), r = Math.sqrt(Math.max(0, 1 - g * g * 0.999999)), tt = Math.min(t, tc), [x0, y0] = rim(tt, up), xi = b * 2 - 1, q = smooth(tc, back, t), u = Math.min(1, a / A), w = Math.min(1, x0 / 0.02);
        const jw = up ? 0 : jawW(tt, 0) * (t > tc ? 0 : 1), d = lerp(inner(tt, xi, up), hB * Math.sqrt(Math.max(0, 1 - xi * xi)), q) * r, tg = up || M.tongue === 0 ? 0 : (M.tongue ?? 1) * (1 - smooth(0.7, 0.98, u)) * (1 - smooth(0.5, 1.1, Math.hypot(xi / 0.42, Math.max(0, 0.44 - u) / 0.24)));
        const h = s * (d - tg * Math.min(0.012 * w, 0.6 * inner(tt, 0, up)));
        // light dies slowly on the way in: pale gums, red walls, the bars of the gill arches at the back, and only then the dark
        const arch = smooth(0.5, 0.66, u) * smooth(0.18, 0.5, Math.abs(xi)) * (0.5 + 0.5 * Math.cos(u * 62 + 3 * Math.abs(xi))), fold = 1 - 0.38 * arch - (up ? 0.16 * smooth(0.1, 0.3, u) * (1 - smooth(0.7, 1, u)) * (0.5 + 0.5 * Math.cos(xi * 22)) : 0);
        const ao = 1 - 0.5 * clamp((d - tg * 0.012) / Math.max(0.008, x0 * 0.7)), shade = 0.86 * fold * ao * (1 + 0.25 * tg) * lerp(1, 0.55, u) * lerp(1, 0.4, g), k = clamp(0.95 * smooth(0, 0.95, u) - 0.12 * tg + 0.25 * g + 0.22 * (1 - Math.abs(xi)) * u) * 0.86, cc = (k < 0.5 ? c3[0].map((v, i) => lerp(v, c3[1][i], k * 2)) : c3[1].map((v, i) => lerp(v, lerp(c3[2][i], v, 0.16), k * 2 - 1))).map(v => v * shade);
// it never leaves the head, and its rim follows the inside of the lip, which is lifted off the profile
        const in0 = M.beak ? lerp(0.9, 0.985, smooth(tc * 0.6, tc, tt)) : 0.985, px = Math.min(x0 * Math.abs(xi) * in0 * lerp(1, 0.72, q) * r, (in0 - 0.06 * smooth(0, 0.006, d)) * B.at(tt, B.angleAt(tt, clamp(y0 + h, B.bot(tt), B.top(tt))))[0] || 0) + lipOut * (1 - q) * lerp(1, 0.2, smooth(tc * 0.8, tc, tt)) * smooth(0.8, 1, Math.abs(xi)) * w * (M.beak ? smooth(tc * 0.45, tc * 0.8, tt) : 1);
        return [px * Math.sign(xi), y0 + h, t - (M.beak ? 0 : lipOut) * (1 - smooth(0, 0.08, a)) - (up ? 0 : jut * jw * (1 - tt / (tc + 0.07))), 0.8 + 0.19 * smooth(0.1, 0.65, u), 0.5, [jw, 0, 0, 0], cc];
      }, !up);
    }
    // fused beak plates
    if (M.beak) for (const up of [true, false]) for (const side of [1, -1]) {
      const bk = M.beak, s = up ? 1 : -1, tb = tc * (bk.reach ?? 0.85), c0 = lin(bk.color || '#cfe6dc'), c1 = lin(bk.root || bk.color || '#7fb5ae');
      const y0 = ym(0.0004), front = d => { let lo = 0, hi2 = tb; for (let i = 0; i < 14; i++) { const m = (lo + hi2) / 2; if (B.top(m) > y0 + s * d && B.bot(m) < y0 + s * d) hi2 = m; else lo = m; } return hi2; };   // where the profile is deep enough to carry the plate
      bits.grid(26, 10, (a, b) => { const t = lerp(Math.max(0.0004, front(b * (mg(0.0004) + 0.003))), tb, a * a), yl = ym(t), ser = (bk.serrate ?? 0.0012) * Math.abs(Math.sin(a * 24)) * smooth(0.25, 0.5, a), y = yl + s * (ser + b * (mg(t) + 0.003)), an = B.angleAt(t, y), p = B.at(t, an), k = lerp(1.02, 0.99, b); return [(p[0] * k + lip.h * 0.5 * b) * side * Math.min(1, a * 13), y, t - (up ? 0 : jut * jawW(t, 0)) - 0.003 * (1 - b) + 0.005 * b * b, ...WHITE, [up ? 0 : jawW(t, 0), 0, 0, 0], c0.map((v, i) => lerp(v, c1[i], b))]; }, up === side > 0);
    }
    for (const D of [].concat(M.teeth || [])) for (const up of (D.jaw === 'upper' ? [true] : D.jaw === 'lower' ? [false] : [true, false])) for (const side of [1, -1]) {
      const n = D.n || 16, r = rng((D.seed || 1) * 17 + (up ? 3 : 0) + (side > 0 ? 50 : 0)), s = up ? -1 : 1, [a0, a1] = D.range || [0.02, 0.85], sz = curve(D.sizes || [[0, D.size || 0.006], [1, (D.size || 0.006) * 0.7]]);
      for (let i = 0; i < n; i++) {
        const q = (i + (up ? 0.5 : 0)) / n, tt = Math.max(ts, lerp(a0, a1, q) * tc), L = sz(q) * (1 + (D.vary ?? 0.4) * (r() - 0.5)), [x0, y0] = B.at(tt, seam(tt, -s)), wd = L * (D.width ?? 0.2), jw = up ? 0 : jawW(tt, 0), x = x0 * (D.inset ?? 0.9) - (D.row || 0), dT = -jut * jw * (1 - tt / (tc + 0.07)), lean = (D.lean ?? 0.12) * L;
        const base = [x * side, y0 - s * (L * 0.25 + Math.min(L * 1.2, inner(tt, x / Math.max(x0, 1e-4), up))), tt + dT + 0.002], tip = [(x - L * (D.in ?? 0.08)) * side, y0 + s * L, tt + dT + lean], w = () => [jw, 0, 0, 0];
        if (D.shape === 'incisor') bits.grid(3, 8, (a, b) => { const e = Math.pow(Math.abs(Math.cos(b * TAU)), 0.6) * Math.sign(Math.cos(b * TAU)) * wd * 1.4 * lerp(0.8, 1.05, a), f = Math.sin(b * TAU) * wd * lerp(0.8, 0.25, a), nz = clamp(x0 / 0.02); return [lerp(base[0], tip[0], a) + (e * (1 - nz) + f * nz) * side, lerp(base[1], tip[1], a), lerp(base[2], tip[2], a) + e * nz - f * (1 - nz), ...WHITE, w(), lin(D.color || '#e9e2cc')]; });
        else tube([0, 0.4, 0.75, 1].map(a => [lerp(base[0], tip[0], a), lerp(base[1], tip[1], a), lerp(base[2], tip[2], a * a)]), [wd, wd * 0.72, wd * 0.4, wd * 0.06], { col: D.color || '#efe9d6', sides: 6, w, flat: D.flat ?? 1, up: [1, 0, 0] });
      }
    }
  }

  // ---- extras
  for (const X of S.extras || []) {
    if (X.type === 'barbel') for (const side of X.single ? [0] : [1, -1]) {   // grows out of the skin: the root starts inside the head and flares, so there is no cut end to see
      const f = surf(X.at[0], X.at[1], side || 1), n = hi ? 20 : 5, r0 = X.r || 0.004, P = [], a0 = X.angle ?? -40, curl = X.curl ?? 50, o = X.out ?? 35; if (!side) f.n.setX(0).normalize(); const c = f.p.clone().addScaledVector(f.n, -r0 * (X.sink ?? 1.4)); if (!side) c.x = 0;
      for (let i = 0; i <= n; i++) { P.push([c.x, c.y, c.z]); const q = i / n, a = (a0 + curl * q + (X.wave || 0) * Math.sin(q * 5) + side * (X.skew || 0)) * RAD, b = o * (1 - 0.65 * q) * RAD, d = X.len / n; c.x += side * Math.sin(b) * d; c.y += Math.cos(b) * Math.sin(a) * d; c.z += Math.cos(b) * Math.cos(a) * d; }
      tube(P, Array.from({ length: 12 }, (_, i) => { const q = i / 11; return r0 * (hi ? 1 : 1.25) * (i ? 1 - 0.86 * q + 0.45 * (1 - smooth(0.05, 0.3, q)) : hi ? 0.05 : 1); }), { ...(X.color ? { col: X.color } : { skin: X.skin || [X.at[0], f.v] }), uvLen: 0.03, sides: hi ? 10 : 3, up: side ? undefined : [1, 0, 0], w: q => [X.jaw && hi ? jawW(X.at[0], 0.6) : 0, 0, (side ? -1 : 1) * X.len * q * q * (X.sway ?? 0.9), X.at[1] * 20] });
    }
    if (X.type === 'bill') {
      const t0 = X.root ?? 0.035, yb = X.y ?? (B.top(t0) + ym(t0)) / 2, hh = X.h || (B.top(t0) - ym(t0)) / 2, ww = X.w || B.at(t0, B.angleAt(t0, yb))[0], n = hi ? 40 : 8, tw = curve(X.taper || [[0, 1], [0.12, 0.72], [0.6, 0.36], [1, 0.03]]), th = curve(X.taperH || X.taper || [[0, 1], [0.12, 0.7], [0.6, 0.33], [1, 0.03]]);
      skin.grid(n, hi ? 20 : 6, (a, b) => { const c = Math.cos(b * TAU), s = Math.sin(b * TAU), e = X.flat ?? 1, y = yb + (X.droop || 0) * a * a + c * hh * th(a), x = s * Math.pow(Math.abs(s), e - 1 || 0) * ww * tw(a); return [x, y, lerp(t0, -X.len, a), lerp(0.03, 0.002, a), 0.02 + (b < 0.5 ? b : 1 - b) * (X.vSpan ?? 0.9), null]; }, false);
    }
    if (X.type === 'scutes') for (const side of X.single ? [0] : [1, -1]) {
      const n = X.n || 20; for (let i = 0; i < n; i++) {
        const q = i / (n - 1), t = lerp(X.from, X.to, q), y = typeof X.y === 'function' ? X.y(t) : X.y === 'top' ? B.top(t) : X.y === 'lateral' ? B.yAt(t, B.latV(t)) : X.y, f = surf(t, clamp(y, B.bot(t) + 1e-4, B.top(t) - 1e-4), side || 1), N = side ? f.n : V3(0, X.down ? -1 : 1, 0), z = curve(X.sizes || [[0, X.size], [1, X.size]])(q), T = V3(0, 0, 1).addScaledVector(N, -N.z).normalize(), U = V3().crossVectors(N, T), o = f.p; if (!side) o.x = 0; if (!hi && (i & 1)) continue;
        const wd = (X.wide ?? 0.8) * z, hg = (X.high ?? 0.35) * z, m = hi ? 8 : 2, col = X.color && lin(X.color), bk = col ? bits : skin;
        bk.grid(m, m, (a, b) => { const u = a * 2 - 1, v = b * 2 - 1, l = 1 - Math.abs(v), sh = Math.max(0, (1 - Math.abs(v) * (0.72 + 0.28 * Math.abs(u)))), k = Math.pow(Math.max(0, l), 0.8) * (0.35 + 0.65 * smooth(-1, 0.55, u)) * (1 - smooth(0.7, 1.02, u)) , pu = u * z * 0.62 * (1 - 0.45 * v * v), p = o.clone().addScaledVector(T, pu).addScaledVector(U, v * wd * 0.5 * (1 - 0.25 * u * u)).addScaledVector(N, hg * k * sh ** 0.2 - 0.0008); return [p.x, p.y, p.z, ...(col ? WHITE : [clamp(t + u * 0.01), clamp(f.v + v * 0.01)]), null, col || undefined]; }, (U.clone().cross(T).dot(N) > 0) === true);
      }
    }
    if (X.type === 'tube') for (const side of X.single ? [1] : [1, -1]) tube(X.path.map(([x, y, t]) => [x * side, y, t]), X.radii, { col: X.color, skin: X.skin, flat: X.flat, sides: hi ? X.sides || 10 : 4, w: X.flex ? q => [0, 0, X.flex * q * q, X.phase || 0] : null });
  }
  S.build?.({ hi, B, skin, fins, bits, tube, surf, lin, lerp, clamp, smooth, gauss, curve, rng, V3, WHITE, jawW, THREE });

  // ---- to the final frame: nose +Z, total length 1, origin at the middle of the body
  let a = 1e9, b = -1e9; for (const k of [skin, fins, bits]) for (let i = 2; i < k.p.length; i += 3) { a = Math.min(a, k.p[i]); b = Math.max(b, k.p[i]); }
  if (S.extent) { a = S.extent[0]; b = S.extent[1]; }
  const K = 1 / (b - a), Tm = (a + b) / 2, yc = S.centre ?? B.mid(0.4), out = {};
  for (const [name, k] of Object.entries({ skin, fins, bits })) {
    if (!k.i.length) continue; for (let i = 0; i < k.p.length; i += 3) { k.p[i] *= K; k.p[i + 1] = (k.p[i + 1] - yc) * K; k.p[i + 2] = (Tm - k.p[i + 2]) * K; } for (let i = 2; i < k.w.length; i += 4) k.w[i] *= K;
    out[name] = toGeo(k, true); if (name === 'skin') { weld(k.p, out[name].attributes.normal.array, k.p.length / 3); }
    out[name].boundingBox = new THREE.Box3().setFromBufferAttribute(out[name].attributes.position); out[name].boundingSphere = new THREE.Sphere(V3(0, 0, 0), 0.75);
  }
  out.info = { K, Tm, yc, hinge: [(H[1] - yc) * K, (Tm - H[0]) * K], z: t => (Tm - t) * K, y: y => (y - yc) * K, eye: E && [(E.y - yc) * K, (Tm - E.t) * K], mouth: M && [(ym(ts) - yc) * K, (Tm - ts) * K] };
  return out;
}

function toGeo(k, final) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(k.p, 3)); g.setIndex(k.i);
  if (final) { const uv = new Float32Array(k.uv.length); for (let i = 0; i < uv.length; i += 2) { uv[i] = k.uv[i]; uv[i + 1] = 1 - k.uv[i + 1]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(k.c, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(k.w, 4)); }
  g.computeVertexNormals(); return g;
}
// share normals between vertices at the same place, so the seam between the sheets never shows
function weld(p, n, count) {
  const m = new Map(); for (let i = 0; i < count; i++) { const k = `${Math.round(p[i * 3] * 5e4)},${Math.round(p[i * 3 + 1] * 5e4)},${Math.round(p[i * 3 + 2] * 5e4)}`, a = m.get(k); if (a) a.push(i); else m.set(k, [i]); }
  for (const a of m.values()) if (a.length > 1) { let x = 0, y = 0, z = 0; for (const i of a) { x += n[i * 3]; y += n[i * 3 + 1]; z += n[i * 3 + 2]; } const l = Math.hypot(x, y, z); if (l < 1e-3) continue; for (const i of a) { n[i * 3] = x / l; n[i * 3 + 1] = y / l; n[i * 3 + 2] = z / l; } }
}
