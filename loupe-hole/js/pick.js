// What is under the pointer? The same light path as the shader, on the CPU.
import { CUTS, path, aim, dot, sub, add, len, tmul } from "./gem.js";
const inv = (q, v) => { const a = [-q[0], -q[1], -q[2]], c = [a[1] * v[2] - a[2] * v[1] + q[3] * v[0], a[2] * v[0] - a[0] * v[2] + q[3] * v[1], a[0] * v[1] - a[1] * v[0] + q[3] * v[2]]; return [v[0] + 2 * (a[1] * c[2] - a[2] * c[1]), v[1] + 2 * (a[2] * c[0] - a[0] * c[2]), v[2] + 2 * (a[0] * c[1] - a[1] * c[0])]; };
const FLAT = new Set(["feather", "cloud", "silk", "finger", "filled", "three", "plate", "halo"]), FINE = { silk: 18, cloud: 16, finger: 13 };

export function pick(S, x, y) {
  const st = S.stone, cut = CUTS[st.cut], r = path(cut, S.rot, x, y, st.n, S.nOut(), 3); if (!r) return { miss: "off" };
  if (r.girdle && st.inscription && Math.abs(Math.atan2(r.entry[1], r.entry[0]) + Math.PI / 2) < 0.6) return S.mag >= 25 ? { inscription: true } : { miss: "small" };
  const F = 5 - S.focus, fov = S.fov(), tol = fov * 0.012; let best = null;
  r.segs.forEach((s, i) => { for (const f of st.features) {
    const o = inv(f.q, sub(s.p, f.c)), v = inv(f.q, s.d); let t, d, big = Math.max(...f.s), ok;
    if (FLAT.has(f.name)) {
      if (Math.abs(v[2]) < 0.02) continue; t = -o[2] / v[2]; if (t < 0 || t > s.t) continue;
      const h = add(o, v, t), k = Math.hypot(h[0] / (f.s[0] + tol), h[1] / (f.s[1] + tol)); ok = k < 0.92; d = k;
    } else if (f.name === "needle") {
      const dn = 1 - v[0] * v[0]; t = dn < 1e-5 ? 0 : Math.min(s.t, Math.max(0, (o[0] * v[0] - dot(o, v)) / dn)); const u = Math.max(-f.s[0], Math.min(f.s[0], o[0] + t * v[0])); t = Math.min(s.t, Math.max(0, dot(sub([u, 0, 0], o), v)));
      d = len(sub(add(o, v, t), [u, 0, 0])); ok = d < f.s[1] * 1.5 + tol; d /= f.s[1] + tol;
    } else { t = Math.min(s.t, Math.max(0, -dot(o, v))); d = len(add(o, v, t)); ok = d < big * 1.05 + tol; d /= big + tol; }
    if (!ok) continue;
    const blur = Math.abs(s.air + t / st.n - F) * S.aperture(), lim = FLAT.has(f.name) ? Math.max(0.022, big * 0.14) : Math.max(0.012, big * 0.8);
    const px = big * 2 / fov, small = px < 0.022 || S.mag < (FINE[f.name] || 0);
    const cost = (f.name === "needle" ? f.s[1] * 3 : big) * (f.name === "silk" || f.name === "cloud" ? 3 : 1) + i * 0.15 + (blur > lim ? 0.5 : 0) + (small ? 0.3 : 0);
    if (!best || cost < best.cost) best = { f, cost, blurred: blur > lim, small, seg: i };
  } });
  if (best && !best.blurred && !best.small) return { feature: best.f, reflection: best.seg > 0 };
  return { miss: best ? (best.small ? "small" : "blur") : "none", near: best?.f, tilt: Math.acos(Math.max(-1, Math.min(1, tmul(S.rot, [0, 0, 1])[2]))) };
}
// Where a feature sits on screen now, in view units, or null if the table doesn't show it.
export function project(S, f) { const st = S.stone, a = aim(CUTS[st.cut], S.rot, f.c, st.n, S.nOut()); return a && a.err < 0.03 ? a : null; }
