// The painter handed to a species' paint(p). Every canvas is addressed in the same units: x 0..2000 snout to tail base,
// y 0..1000 back to belly. The helpers take side-view body coordinates (t, y in body lengths), so a mark is placed
// where you see it on a side-on photograph and keeps its true proportions. See docs/FISH.md.
import { clamp, lerp, smooth, rng, spline, curve, PI } from './fishShape.js';

// on the page or in the fish worker (fishWorker.js)
export const makeCanvas = (w, h) => globalThis.document ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h);
const canUseFilter = (() => { try { return 'filter' in (globalThis.CanvasRenderingContext2D || globalThis.OffscreenCanvasRenderingContext2D).prototype; } catch { return false; } })();
function layer(w, h, fill, f16) {
  const c = makeCanvas(w, h);
  let g = null; if (f16) try { g = c.getContext('2d', { alpha: false, colorType: 'float16' }); c._f16 = g?.getContextAttributes?.().colorType === 'float16'; } catch { g = null; }
  g ||= c.getContext('2d', { alpha: false }); g.fillStyle = fill; g.fillRect(0, 0, w, h); g.setTransform(w / 2000, 0, 0, h / 1000, 0, 0); g.lineJoin = g.lineCap = 'round'; g._k = w / 2000; return g;
}
export const parse = c => { if (Array.isArray(c)) return c; let h = c.replace('#', ''); if (h.length === 3) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
export const rgba = (c, a = 1) => { const [r, g, b] = parse(c); return `rgba(${r | 0},${g | 0},${b | 0},${a})`; };
export const mix = (a, b, t) => { const p = parse(a), q = parse(b); return '#' + p.map((x, i) => Math.round(lerp(x, q[i], clamp(t))).toString(16).padStart(2, '0')).join(''); };

const stopAt = (S, v) => { let i = 0; while (i < S.length - 2 && v > S[i + 1][0]) i++; const a = S[i], b = S[i + 1] || a; return mix(a[1], b[1], (v - a[0]) / ((b[0] - a[0]) || 1)); };   // a gradient's colour at v

export function painter(B, seed = 1) {
  const S = B.S, r = rng(seed * 7919 + 13);
  const p = {
    B, S, r, rng, mix, rgba, lerp, clamp, smooth, spline, curve, W: 2000, H: 1000,
    color: layer(2048, 1024, '#8a8f90'), silver: layer(1024, 512, '#000'), scale: layer(1024, 512, '#000'), relief: layer(2048, 1024, '#808080', true), gloss: layer(1024, 512, '#000'),
    top: B.top, bot: B.bot, mid: B.mid,
    xy: (t, y) => [t * 2000, B.V(clamp(t), y) * 1000],          // side view -> canvas
    tv: (t, v) => [t * 2000, v * 1000],
    yAt: B.yAt, V: B.V,
  };
  p.path = (pts, { smooth: sm = true, close = true, tv = false, sub = 8 } = {}) => {
    const q = sm ? spline(close ? [...pts, pts[0]] : pts, sub) : pts, P = new Path2D();
    q.forEach(([t, y], i) => { const c = tv ? p.tv(t, y) : p.xy(t, y); i ? P.lineTo(c[0], c[1]) : P.moveTo(c[0], c[1]); }); if (close) P.closePath(); return P;
  };
  const L = l => typeof l === 'string' ? p[l] : l || p.color;
  // blur is in canvas units (2000 across)
  p.put = (path, col, { on, alpha = 1, blur = 0, comp, line } = {}) => {
    for (const g0 of [].concat(on || 'color')) {
      const g = L(g0); g.save(); g.globalAlpha = alpha; if (comp) g.globalCompositeOperation = comp;
      const go = () => { if (line) { g.lineWidth = line; g.strokeStyle = col; g.stroke(path); } else { g.fillStyle = col; g.fill(path); } };
      if (blur && canUseFilter) { g.filter = `blur(${blur * g._k}px)`; go(); }
      else if (blur) { g.globalAlpha = alpha * 0.4; go(); g.lineWidth = blur; g.strokeStyle = col; g.stroke(path); g.lineWidth = blur * 2; g.globalAlpha = alpha * 0.25; g.stroke(path); }
      else go();
      g.restore();
    }
    return p;
  };
  // a filled patch through side-view points
  p.patch = (pts, col, o = {}) => p.put(p.path(pts, o), col, o);
  // a ribbon along side-view points; w: width in body lengths, a number or [w0, w1, ...] spread along it
  p.ribbon = (pts, w, col, o = {}) => {
    const q = o.straight ? pts : spline(pts, o.sub || 8), n = q.length, W = [].concat(w), up = [], dn = [];
    q.forEach((a, i) => { const b = q[Math.max(0, i - 1)], c = q[Math.min(n - 1, i + 1)], dx = c[0] - b[0], dy = c[1] - b[1], l = Math.hypot(dx, dy) || 1, s = i / (n - 1) * (W.length - 1), k = Math.min(W.length - 2, Math.floor(s)), ww = (W.length > 1 ? lerp(W[k], W[k + 1], s - k) : W[0]) / 2 * (1 + (o.rag || 0) * (r() - 0.5)); up.push([a[0] - dy / l * ww, a[1] + dx / l * ww]); dn.push([a[0] + dy / l * ww, a[1] - dx / l * ww]); });
    return p.put(p.path([...up, ...dn.reverse()], { smooth: false }), col, o);
  };
  p.spot = (t, y, rad, col, o = {}) => {
    const ry = o.ry ?? rad, rot = o.rot || 0, n = o.n || 18, rag = o.rag ?? 0.12, pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2, k = 1 + rag * (r() - 0.5) * 2, x = Math.cos(a) * rad * k, z = Math.sin(a) * ry * k; pts.push([t + x * Math.cos(rot) - z * Math.sin(rot), y + x * Math.sin(rot) + z * Math.cos(rot)]); }
    // a mark no bigger than its own blur is a soft dot whatever its outline: draw that directly. A blur filter costs a pass over the canvas each time, and a few hundred of them froze the game for seconds
    const R = Math.min(rad, ry) * 2000;
    if (o.blur && canUseFilter && !o.line && o.blur > 0.4 * R) {
      const [cx, cy] = p.xy(t, y), h = Math.abs(p.xy(t, y + ry)[1] - p.xy(t, y - ry)[1]) / 2, w = rad * 2000, A = 1 - Math.exp(-R * R / (2 * o.blur * o.blur)), v = Math.sqrt(1 / (2 * A));   // peak and width of a blurred disc
      for (const l of [].concat(o.on || 'color')) {
        const g = L(l), q = g.createRadialGradient(0, 0, 0, 0, 0, 1), e = 3 * v, sx = w * e, sy = Math.max(h * e, o.blur); for (let i = 0; i <= 8; i++) { const d = i / 8 * 3; q.addColorStop(i / 8, rgba(col, i < 8 ? A * Math.exp(-d * d / 2) : 0)); }
        g.save(); g.globalAlpha = o.alpha ?? 1; if (o.comp) g.globalCompositeOperation = o.comp; g.translate(cx, cy); g.scale(sx, sy); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
      }
      return p;
    }
    return p.put(p.path(pts, { sub: 3 }), col, o);
  };
  // whole-body shading: stops [[v, colour], ...], or rows [[t, stops], ...] blended along the body (rows may have different numbers of stops)
  p.shade = (stops, o = {}) => {
    const g = L(o.on), alpha = o.alpha ?? 1; g.save(); g.globalAlpha = alpha; if (o.comp) g.globalCompositeOperation = o.comp;
    if (!Array.isArray(stops[0][1])) { const q = g.createLinearGradient(0, 0, 0, 1000); for (const [v, c] of stops) q.addColorStop(clamp(v), c); g.fillStyle = q; g.fillRect(0, 0, 2000, 1000); }
    else { if (stops.length === 1) return g.restore(), p.shade(stops[0][1], o); const n = stops.length; for (let x = 0; x < 2000; x += 4) { const t = (x + 2) / 2000; let i = 0; while (i < n - 2 && t > stops[i + 1][0]) i++; const a = stops[i], b = stops[i + 1], u = smooth(0, 1, (t - a[0]) / (b[0] - a[0])), q = g.createLinearGradient(0, 0, 0, 1000); if (a[1].length === b[1].length) a[1].forEach(([v, c], k) => q.addColorStop(clamp(lerp(v, b[1][k][0], u)), mix(c, b[1][k][1], u))); else for (const v of new Set([...a[1], ...b[1]].map(s => s[0]))) q.addColorStop(clamp(v), mix(stopAt(a[1], v), stopAt(b[1], v), u)); g.fillStyle = q; g.fillRect(x, 0, 4.6, 1000); } }
    g.restore(); return p;
  };
  // cloudy variation: n soft blobs of random colours from the list
  p.mottle = (n, size, cols, o = {}) => {
    const g = L(o.on), [t0, t1] = o.t || [0, 1], [v0, v1] = o.v || [0, 1];
    g.save(); for (let i = 0; i < n; i++) { const x = lerp(t0, t1, r()) * 2000, y = lerp(v0, v1, r()) * 1000, R = size * 2000 * (0.5 + r()), c = cols[Math.floor(r() * cols.length)], q = g.createRadialGradient(0, 0, 0, 0, 0, R), a = (o.alpha ?? 0.2) * (0.5 + r()); q.addColorStop(0, rgba(c, a)); q.addColorStop(0.6, rgba(c, a * 0.5)); q.addColorStop(1, rgba(c, 0)); g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.2); g.scale(1, 0.5 + r() * 0.8); g.fillStyle = q; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore(); } g.restore(); return p;
  };
  p.scatter = (n, { t = [0.3, 0.95], v = [0, 1], min = 0 }, fn) => { const put = []; for (let i = 0, k = 0; i < n && k < n * 20; k++) { const a = lerp(t[0], t[1], r()), b = lerp(v[0], v[1], r()), y = B.yAt(a, b); if (min && put.some(q => Math.hypot(q[0] - a, q[1] - y) < min)) continue; put.push([a, y]); fn(a, y, r, i, b); i++; } return p; };
  // a groove (depth < 0) or ridge in the skin, along side-view points, with a dark line in it
  p.crease = (pts, w, depth = -1, dark = 0.35, col = '#1a1210') => {
    const c = depth < 0 ? '#000' : '#fff', a = Math.min(1, Math.abs(depth)); p.ribbon(pts, w * 2.2, c, { on: 'relief', alpha: a * 0.35, blur: w * 1200 }); p.ribbon(pts, w, c, { on: 'relief', alpha: a * 0.7, blur: w * 500 });
    if (dark) p.ribbon(pts, [w * 0.3, w * 0.8, w * 0.8, w * 0.3], col, { alpha: dark, blur: w * 500 }); return p;
  };
  p.gillLine = (off = 0, v0, v1, n = 16) => { const G = B.gill, a = v0 ?? G.v[0], b = v1 ?? G.v[1]; return Array.from({ length: n }, (_, i) => { const v = lerp(a, b, i / (n - 1)), t = B.gillT(v) + off; return [t, B.yAt(t, v)]; }); };
  // where scales grow: behind the gill opening, thinning out toward the nape; cheek is how scaly the head is
  { const g = p.scale, G = B.gill, sc = S.scale || {}, q = G ? p.path([...p.gillLine(0.008), [G.t + 0.02, B.bot(G.t)], [1, B.bot(1)], [1, B.top(1)], [sc.nape ?? G.t - 0.10, B.top(sc.nape ?? G.t - 0.10)]], { smooth: false }) : null;
    if (sc.kind !== 'none') { if (sc.cheek && G) { p.put(p.path([...p.gillLine(-0.03), [G.t * 0.55, B.mid(G.t * 0.55) - 0.2], [G.t * 0.5, B.mid(G.t * 0.5)]], { smooth: false }), '#fff', { on: 'scale', alpha: sc.cheek, blur: 14 }); } if (q) p.put(q, '#fff', { on: 'scale', blur: 6 }); else { g.fillStyle = '#fff'; g.fillRect(0, 0, 2000, 1000); } } }
  return p;
}

// Bones and openings every bony fish has. Runs after the species' own paint. S.headLines tunes or switches off parts.
export function headDetail(p, side = 1) {
  const { B, S } = p, G = B.gill, H = { opercle: 1, pre: 1, maxilla: 1, nostril: 1, cheek: 1, pores: 0.2, dark: '#15100e', ...S.headLines };
  if (S.headLines === false) return;
  const E = S.eye?.oneSide && S.eye.oneSide !== side ? null : S.eye, hd = B.top(0.15) - B.bot(0.15);
  if (G && H.opercle) {
    const L = p.gillLine(0), k = H.opercle;
    const tp = (w, a = 0.25, b = 0.2) => [w * a, w * 0.9, w, w, w * 0.9, w * b];
    p.ribbon(p.gillLine(0.005), tp(0.0048), H.gillColor || '#2a0d0c', { alpha: 0.55 * k, blur: 3.5 });                // the slit itself, blood dark
    p.ribbon(p.gillLine(0.012), tp(0.02), H.dark, { alpha: 0.2 * k, blur: 18 });                                    // shadow it throws on the shoulder
    p.ribbon(p.gillLine(-0.003), tp(0.004), '#ffffff', { alpha: 0.18 * k, blur: 3 });                                 // thin bright flap edge
    p.ribbon(p.gillLine(-0.018), tp(0.016), H.dark, { alpha: 0.10 * k, blur: 10 });
    p.ribbon(p.gillLine(0.006), tp(0.007), '#000', { on: 'relief', alpha: 0.42 * k, blur: 5 }); p.ribbon(p.gillLine(-0.012), tp(0.018), '#fff', { on: 'relief', alpha: 0.2 * k, blur: 9 });
  }
  if (G && H.pre) {                                                                                                   // preopercle: a hockey stick in front of the gill cover
    const x = H.preT ?? lerp(E ? E.t : G.t * 0.4, G.t, 0.52), y0 = lerp(B.mid(x), B.top(x), 0.45), y1 = lerp(B.mid(x), B.bot(x), 0.62), c = [[x + 0.004, y0], [x + 0.010, lerp(y0, y1, 0.4)], [x + 0.006, lerp(y0, y1, 0.8)], [x - 0.02, y1 - hd * 0.05], [x - 0.07, y1 - hd * 0.02]];
    p.crease(c, 0.006, -0.55 * H.pre, 0.22 * H.pre, H.dark); p.ribbon(c.map(([a, b]) => [a - 0.008, b]), 0.006, '#fff', { on: 'relief', alpha: 0.22 * H.pre, blur: 5 });
    if (H.sub) { const s = [[x + 0.02, lerp(y0, y1, 0.62)], [lerp(x, G.t, 0.7), lerp(y0, y1, 0.9)], [G.t - 0.03, lerp(y0, y1, 1.02)]]; p.crease(s, 0.004, -0.3 * H.sub, 0.1 * H.sub, H.dark); }      // subopercle seam
  }
  const m = S.mouth;
  if (m && H.maxilla) {                                                                                               // upper lip roll and the maxilla that slides under the cheek
    const f = m.line, a = f[0], c = f[f.length - 1], up = hd * 0.055;
    // near the tip these lines would run off the profile and gather at the pole of the map, a dark wedge in the middle of the lip: start each where there is skin on both sides of it, and from nothing
    const clear = (pts, m = 0.7) => { const q = spline(pts, 12), i = q.findIndex(([t, y]) => t > 0.004 && B.top(t) - y > up * m && y - B.bot(t) > up * m), d = q.slice(Math.max(0, i)); return d.length > 3 ? d.filter((_, k) => k % 4 === 0 || k === d.length - 1) : pts; };
    const groove = (pts, w, depth, dark) => { const q = clear(pts), a = Math.abs(depth), W = k => [0, w * k * 0.7, w * k, w * k, w * k, w * k * 0.5]; p.ribbon(q, W(2.2), '#000', { on: 'relief', alpha: a * 0.35, blur: w * 1200 }); p.ribbon(q, W(1), '#000', { on: 'relief', alpha: a * 0.7, blur: w * 500 }); if (dark) p.ribbon(q, W(0.8), H.dark, { alpha: dark, blur: w * 500 }); };
    groove([...f.map(([t, y], i) => [t, y + up * (0.5 + 0.5 * i / (f.length - 1))]), [c[0] + 0.012, c[1] - up * 0.4]], 0.0045, -0.5 * H.maxilla, 0.25 * H.maxilla);
    p.ribbon(clear(f, 0.25), [0, 0.0024, 0.0028, 0.003], mix(H.dark, '#4a1a16', 0.65), { alpha: 0.62 }); groove([...f.map(([t, y]) => [t + 0.004, y - up * 0.8]), [c[0] + 0.006, c[1] - up * 0.6]], 0.004, -0.35 * H.maxilla, 0.16 * H.maxilla);
  }
  if (E && H.nostril) for (const [k, s] of [[0.42, 1], [0.30, 0.8]]) {
    const t = H.nostrilAt ? H.nostrilAt[0] + (s < 1 ? -E.r * 0.55 : 0) : E.t - E.r * (1.05 + (0.42 - k) * 5), y = H.nostrilAt ? H.nostrilAt[1] : E.y + E.r * 0.55, q = E.r * 0.17 * s * H.nostril;
    p.spot(t, y, q * 2, '#fff', { on: 'relief', alpha: 0.35, blur: 5 }); p.spot(t, y, q, '#000', { on: 'relief', alpha: 0.95, blur: 2 }); p.spot(t, y, q, '#0c0807', { alpha: 0.85, ry: q * 0.8, blur: 1.5 });
  }
  if (E && H.cheek) {                                                                                                 // bone under the eye
    const c = []; for (let i = 0; i <= 8; i++) { const a = lerp(-2.7, 0.1, i / 8), k = E.r * (1.42 + 0.12 * Math.sin(i)); c.push([E.t + Math.cos(a) * k, E.y + Math.sin(a) * k]); } p.crease(c, 0.004, -0.4 * H.cheek, 0.12 * H.cheek, H.dark);
  }
  if (E && H.pores) for (let i = 0; i < 26; i++) { const a = p.r() * 6.28, k = E.r * (1.5 + p.r() * 1.6), t = E.t + Math.cos(a) * k, y = E.y + Math.sin(a) * k; if (t < 0.01 || y > B.top(t) || y < B.bot(t)) continue; p.spot(t, y, 0.0011, '#000', { alpha: 0.35 * H.pores }); p.spot(t, y, 0.0016, '#000', { on: 'relief', alpha: 0.5 * H.pores, blur: 1 }); }
  for (const E of S.eye ? [S.eye, ...(S.moreEyes || [])] : []) if (!E.oneSide || E.oneSide === side) { p.spot(E.t, E.y, E.r * 1.16, E.lid || '#120e0c', { alpha: 0.55, rag: 0, blur: E.r * 260, n: 28 }); p.spot(E.t, E.y, E.r * (E.pit ?? 0.92), '#0b0807', { rag: 0, n: 28 }); p.spot(E.t, E.y, E.r * 1.3, '#000', { on: 'scale', rag: 0, blur: 6 }); }
}

// ---------------------------------------------------------------- eye: left half iris/pupil, right half plain white
export function paintEye(E) {
  const N = 256, out = {}, r = rng(E.seed || 5);
  const mk = (bg) => { const c = makeCanvas(N * 2, N); const g = c.getContext('2d', { alpha: false }); g.fillStyle = bg; g.fillRect(0, 0, N * 2, N); return g; };
  const g = mk('#fff'), a = mk('rgb(0,107,0)'), [c0, c1, c2] = E.iris || ['#e8d9a0', '#b89a58', '#4a3a24'], P = (E.pupil ?? 0.46) * 1.12, cx = N / 2;
  { const w = a.createLinearGradient(N * 1.6, 0, N * 1.96, 0); w.addColorStop(0, 'rgb(255,107,0)'); w.addColorStop(1, 'rgb(0,255,0)'); a.fillStyle = w; a.fillRect(N, 0, N, N); }   // right half: wet on the left (teeth), dry on the right (the throat, where no light gets in)
  a.fillStyle = 'rgb(255,29,0)'; a.fillRect(0, 0, N, N); g.fillStyle = E.white || '#1a1512'; g.fillRect(0, 0, N, N);
  const q = g.createRadialGradient(cx, cx, cx * P * 0.9, cx, cx, cx * 0.97); q.addColorStop(0, c0); q.addColorStop(0.15, mix(c0, c1, 0.3)); q.addColorStop(0.5, c1); q.addColorStop(0.84, c2); q.addColorStop(1, E.limbus || '#0c0908');
  g.fillStyle = q; g.beginPath(); g.arc(cx, cx, cx * 0.97, 0, 7); g.fill(); g.save(); g.clip();
  for (let i = 0; i < 420; i++) { const t = r() * 6.283, r0 = cx * lerp(P, 0.7, r()), l = cx * (0.08 + r() * 0.3), w = 0.5 + r() * 1.3; g.strokeStyle = r() < 0.5 ? rgba(mix(c0, '#ffffff', 0.4), 0.05 + r() * 0.22) : rgba(c2, 0.05 + r() * 0.3); g.lineWidth = w; g.beginPath(); g.moveTo(cx + Math.cos(t) * r0, cx + Math.sin(t) * r0); g.lineTo(cx + Math.cos(t + (r() - 0.5) * 0.1) * (r0 + l), cx + Math.sin(t + (r() - 0.5) * 0.1) * (r0 + l)); g.stroke(); }
  for (let i = 0; i < 260; i++) { const t = r() * 6.283, d = cx * lerp(P, 0.95, Math.sqrt(r())); g.fillStyle = r() < 0.6 ? rgba(c0, 0.3) : rgba(c2, 0.35); g.beginPath(); g.arc(cx + Math.cos(t) * d, cx + Math.sin(t) * d, 0.6 + r() * 1.6, 0, 7); g.fill(); }
  // darker above, as every fish eye is
  const s = g.createLinearGradient(0, 0, 0, N); s.addColorStop(0, rgba(E.shade || '#120d0a', E.shadeTop ?? 0.85)); s.addColorStop(0.4, rgba(E.shade || '#120d0a', 0.22)); s.addColorStop(0.7, rgba('#ffffff', 0)); g.fillStyle = s; g.fillRect(0, 0, N, N);
  if (E.bar) { g.fillStyle = rgba(E.bar, 0.7); g.fillRect(cx * 0.72, 0, cx * 0.56, N); }
  g.restore();
  const pup = (k, col, gg = g, al = 1) => { gg.fillStyle = col; gg.globalAlpha = al; gg.beginPath(); const R = cx * P * k, n = E.notch ?? 0.16; for (let i = 0; i <= 48; i++) { const t = i / 48 * 6.2832, rr = R * (1 + n * Math.pow(Math.max(0, Math.cos(t)), 6)) * (E.slit ? 1 - E.slit * Math.pow(Math.abs(Math.cos(t)), 1.5) : 1), x = cx - Math.cos(t) * -rr * (E.flipNotch ? -1 : 1), y = cx + Math.sin(t) * rr; i ? gg.lineTo(x, y) : gg.moveTo(x, y); } gg.fill(); gg.globalAlpha = 1; };
  pup(1.13, mix(c0, '#fff4d0', 0.45), g, 0.5); pup(1.03, '#0a0706'); pup(1, '#020203');
  const metal = Math.round(255 * (E.metal ?? 0.65)); a.fillStyle = `rgb(255,34,${metal})`; a.beginPath(); a.arc(cx, cx, cx * 0.93, 0, 7); a.fill(); pup(1.03, 'rgb(255,8,0)', a);
  out.map = g.canvas; out.aux = a.canvas; return out;
}

// ---------------------------------------------------------------- one fin's colour, root at the bottom, first ray at the left
export function paintFin(F, B, bodyCols) {
  const c = makeCanvas(512, 256); const g = c.getContext('2d', { alpha: false }); g.setTransform(0.512, 0, 0, 0.256, 0, 0);
  const cols = F.color || ['#8a8a80', '#a8a89c'], q = g.createLinearGradient(0, 1000, 0, 0), n = cols.length;
  cols.forEach((k, i) => Array.isArray(k) ? q.addColorStop(k[0], k[1]) : q.addColorStop(n > 1 ? i / (n - 1) : 0, k)); g.fillStyle = q; g.fillRect(0, 0, 1000, 1000);
  const r = rng((F.seed || 3) * 31), api = { g, r, rng, mix, rgba, lerp, clamp, smooth, spline, W: 1000, H: 1000 };
  // helper: a line across the fin at height q(s)
  api.across = (fn, w, col, alpha = 1, blur = 0) => { g.save(); g.globalAlpha = alpha; if (blur && canUseFilter) g.filter = `blur(${blur * 0.3}px)`; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 40; i++) { const s = i / 40, y = 1000 * (1 - (typeof fn === 'function' ? fn(s) : fn)); i ? g.lineTo(s * 1000, y) : g.moveTo(0, y); } g.stroke(); g.restore(); };
  api.spots = (n, rad, col, alpha = 0.8, q0 = 0.05, q1 = 0.95) => { for (let i = 0; i < n; i++) { g.fillStyle = rgba(col, alpha * (0.6 + r() * 0.4)); g.beginPath(); g.ellipse(r() * 1000, 1000 * (1 - lerp(q0, q1, r())), rad * (0.7 + r() * 0.6), rad * (0.7 + r() * 0.6) * (F._asp || 1), 0, 0, 7); g.fill(); } };
  F.paint?.(g, api);
  if (F.edge) { const e = [].concat(F.edge), w = e[1] ?? 60; g.fillStyle = e[0]; const k = g.createLinearGradient(0, 0, 0, w * 1.5); k.addColorStop(0, rgba(e[0], 1)); k.addColorStop(0.6, rgba(e[0], 0.9)); k.addColorStop(1, rgba(e[0], 0)); g.fillStyle = k; g.fillRect(0, 0, 1000, w * 1.5); }
  if (bodyCols && F.blend !== 0) { const b = F.blend ?? 0.2; bodyCols.forEach((k, i) => { const x = i / bodyCols.length * 1000, w = 1000 / bodyCols.length + 2, z = g.createLinearGradient(0, 1000, 0, 1000 - b * 1000); z.addColorStop(0, rgba(k, 1)); z.addColorStop(0.25, rgba(k, 0.85)); z.addColorStop(1, rgba(k, 0)); g.fillStyle = z; g.fillRect(x, 1000 - b * 1000, w, b * 1000); }); }
  return c;
}
