"""The head. Not a union of blobs: a table of measured-by-eye cross-sections gives the big planes, two front relief maps
(sculpted with strokes, in millimetres) give nose, lips, folds and creases, and the finest relief (pores, fine lines, lip
grooves) is baked to a small height map with the painted skin colour. Local units: mm, Y measured from the pupils."""
from sdf import *
DEG = math.pi / 180
EYE = v(0.0309, 1.640, 0.0655); EYE_R = 0.0122; Y0 = 1.640; ZC = -0.010
# y: depth z at x = 0 10 20 30 40 50 60 (nose and lips left out), then half width and the z where it is reached
XS = np.array([0, 10, 20, 30, 40, 50, 60.])
LV = [
 (104, [ 12,  10,   3, None, None, None, None], 27, -14), (95, [ 36,  34.5, 29.5, 20, 2, None, None], 46, -14), (82, [ 59, 58, 54, 46.5, 34, 13, None], 62, -14), (68, [ 73, 72.2, 69, 63, 53, 37, 8], 69, -14),
 (54, [ 81, 80.4, 78, 73, 64.5, 50, 26], 71.5, -12), (40, [ 86, 85.6, 83.5, 79.5, 72, 59, 35], 71, -10), (28, [ 88.5, 88.4, 86.8, 83.3, 76.5, 63.5, 38], 69.5, -8), (19, [ 88, 88, 87, 84.5, 78.5, 66, 39], 68.5, -6),
 (12, [ 84.5, 83, 82, 81.5, 77, 66, 40], 68, -5), (4, [ 81, 77, 73.5, 74.5, 72, 63.5, 41], 68, -3), (-4, [ 81.5, 76.5, 72.5, 74, 72, 64, 44], 68.2, 0), (-13, [ 83, 79.5, 75.5, 75.8, 73.8, 66.5, 48.5], 68.6, 4),
 (-22, [ 85, 82.5, 79.5, 78, 75, 67.5, 49.5], 68.2, 5), (-31, [ 87, 85.2, 82, 79, 74.6, 65.5, 45.5], 66.2, 3), (-40, [ 89, 87.5, 83.8, 79, 72.6, 61.5, 37], 63.5, 0), (-50, [ 91, 89.6, 85.2, 78, 68.4, 52.5, 14], 59.6, -3),
 (-60, [ 91, 89.6, 84.4, 75.4, 63, 43.5, None], 57, -5), (-70, [ 89.6, 88, 82.2, 71.8, 57, 33, None], 54.2, -7), (-80, [ 87.4, 86, 79.6, 68, 50.5, 20, None], 50.6, -9), (-90, [ 88.6, 86.8, 78.2, 63.5, 42, None, None], 46.4, -11),
 (-99, [ 89, 85.8, 73.6, 55, 30, None, None], 42, -13), (-106, [ 84.5, 79.8, 64.5, 43, 14, None, None], 38, -14), (-111, [ 73, 67.5, 51, 28, None, None, None], 36, -15), (-117, [ 50, 47, 37, 17, None, None, None], 35, -16), (-126, [ 38, 36, 28, 10, None, None, None], 34, -17),
]
def pchip(x, y, X):
    x, y = np.asarray(x, float), np.asarray(y, float); h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x)); w1 = 2 * h[1:] + h[:-1]; w2 = h[1:] + 2 * h[:-1]
    s = d[1:] * d[:-1] > 0; m[1:-1] = np.where(s, (w1 + w2) / (w1 / np.where(s, d[:-1], 1) + w2 / np.where(s, d[1:], 1)), 0); m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(x, X) - 1, 0, len(h) - 1); t = (X - x[i]) / h[i]; a = y[i]; return a * (1 + 2 * t) * (1 - t) ** 2 + h[i] * m[i] * t * (1 - t) ** 2 + y[i + 1] * t * t * (3 - 2 * t) + h[i] * m[i + 1] * t * t * (t - 1)
def cub(x, y, X):
    """natural-ish cubic through few points, gentle"""
    return pchip(x, y, np.clip(X, x[0], x[-1]))
def blur(A, s, ax):
    n = int(s * 3) + 1; k = np.exp(-.5 * (np.arange(-n, n + 1) / s) ** 2); k /= k.sum(); B = np.moveaxis(A, ax, -1); pad = [(0, 0)] * (B.ndim - 1) + [(n, n)]; B = np.pad(B, pad, mode='edge'); C = np.apply_along_axis(lambda r: np.convolve(r, k, 'valid'), -1, B); return np.moveaxis(C, -1, ax)

class Relief:
    """a map over the front of the face, x -88..88, y -124..96 mm, 0.4 mm per cell; strokes add clay (+) or cut (-)"""
    H = .4
    def __init__(s):
        s.x = np.arange(-88, 88.01, s.H); s.y = np.arange(-124, 96.01, s.H); s.X, s.Y = np.meshgrid(s.x, s.y, indexing='ij'); s.D = np.zeros_like(s.X)
    def stroke(s, pts, amp, sig, taper=.25, ridge=0.0, wob=0.0, seed=0, smooth=True):
        """gaussian stroke along a polyline (mm). amp and sig may be per point. ridge: fraction pushed up beside a cut"""
        p = np.asarray(pts, float); n = max(2, len(p) * 7) if smooth and len(p) > 2 else max(2, len(p)); q = catmull(p, n) if len(p) > 2 else p; t = np.linspace(0, 1, len(q)); k = np.linspace(0, 1, len(p)); A = np.interp(t, k, np.broadcast_to(np.asarray(amp, float), len(p))); G = np.interp(t, k, np.broadcast_to(np.asarray(sig, float), len(p)))
        if taper: A = A * np.clip(np.minimum(t, 1 - t) / taper, 0, 1) ** .7
        if wob: q = q + np.random.RandomState(seed).normal(0, wob, q.shape)
        g = G.max() * (3.2 if not ridge else 6); a, b = q.min(0) - g, q.max(0) + g; ix = slice(*np.searchsorted(s.x, (a[0], b[0]))); iy = slice(*np.searchsorted(s.y, (a[1], b[1]))); X, Y = s.X[ix, iy], s.Y[ix, iy]
        if not X.size: return s
        best = np.full(X.shape, 1e9); T_ = np.zeros(X.shape)
        for i in range(len(q) - 1):
            ab = q[i + 1] - q[i]; u = np.clip(((X - q[i, 0]) * ab[0] + (Y - q[i, 1]) * ab[1]) / max(ab @ ab, 1e-9), 0, 1); d = np.hypot(X - q[i, 0] - u * ab[0], Y - q[i, 1] - u * ab[1]); m = d < best; best = np.where(m, d, best); T_ = np.where(m, (i + u) / (len(q) - 1), T_)
        a_, g_ = np.interp(T_, t, A), np.interp(T_, t, G); r = a_ * np.exp(-(best / g_) ** 2)
        if ridge: r = r - a_ * ridge * np.exp(-((best - 2.1 * g_) / (1.3 * g_)) ** 2)
        s.D[ix, iy] += r; return s
    def pair(s, pts, amp, sig, asym=.12, rs=None, **k):
        """the same stroke on both sides, never quite equal"""
        for q in (1, -1):
            j = 1 + asym * (rs.rand() * 2 - 1 if rs is not None else q); p = np.asarray(pts, float) + (rs.normal(0, .35, (1, 2)) if rs is not None else 0); s.stroke(p * (q, 1), np.asarray(amp) * j, sig, seed=(5 if q > 0 else 9) + int(abs(p[0, 1])), **k)
        return s
    def blob(s, x, y, sx, sy, amp, rot=0.0):
        X, Y = s.X - x, s.Y - y; c, d = math.cos(rot), math.sin(rot); s.D += amp * np.exp(-((X * c + Y * d) / sx) ** 2 - ((Y * c - X * d) / sy) ** 2); return s
    def blobs(s, x, y, sx, sy, amp, rot=0.0, asym=(0, 0)): s.blob(x, y, sx, sy, amp * (1 + asym[0]), rot); s.blob(-x, y, sx, sy, amp * (1 + asym[1]), -rot); return s
    def at(s, x, y):
        """sample at metres (head space)"""
        fx = np.clip((np.asarray(x, F) * F(1000) - F(s.x[0])) / F(s.H), 0, len(s.x) - 1.01); fy = np.clip(((np.asarray(y, F) - F(Y0)) * F(1000) - F(s.y[0])) / F(s.H), 0, len(s.y) - 1.01); i = fx.astype(np.int32); j = fy.astype(np.int32); a, b = fx - i, fy - j; D = s.f
        return ((D[i, j] * (1 - a) + D[i + 1, j] * a) * (1 - b) + (D[i, j + 1] * (1 - a) + D[i + 1, j + 1] * a) * b)
    def bake(s, sm_=.0): s.f = ((blur(blur(s.D, sm_, 0), sm_, 1) if sm_ else s.D) / 1000).astype(F); return s

class Head:
    """mixed into Person: needs s.p (parameters), s.skin"""
    # ---- eye opening. t runs -1 at the nose side to 1 at the temple side; offsets in mm from the eye centre
    IN, OUT = 14.4, 13.9
    def lidline(s, t, up, q=1):
        p = s.p; t = np.asarray(t); k = p['open'] * (1 + .035 * q * p['asym']); tl = p['tilt'] * 14
        if up: pk = -.10; w = np.where(t < pk, (pk - t) / (1 + pk), (t - pk) / (1 - pk)); h = (4.55 + .45 * p['fem']) * k * (1 - np.abs(w) ** (2.15 - .35 * p['epi'])) ** .86
        else: pk = .16; w = np.where(t < pk, (pk - t) / (1 + pk), (t - pk) / (1 - pk)); h = -5.1 * (1 - .10 * p['smile']) * (1 - np.abs(w) ** 2.1) ** .95
        return h + tl * t + .5 * t - np.where(t < -.75, (t + .75) * -1.6, 0) * .9     # the inner corner dips
    def lidx(s, t): t = np.asarray(t); return np.where(t < 0, t * s.IN, t * s.OUT)
    def fissure(s, x, y, z):
        """>0 inside the opening (metres)"""
        sg = np.where(x > 0, 1, -1); X = (x * sg - F(EYE[0])) * F(1000); Yy = (y - F(EYE[1])) * F(1000); t = np.where(X < 0, X / F(s.IN), X / F(s.OUT)); tc = np.clip(t, -1, 1)
        if not hasattr(s, '_lid'): T_ = np.linspace(-1, 1, 401); s._lid = {(u, q): s.lidline(T_, u, q).astype(F) for u in (0, 1) for q in (1, -1)}
        fi = (tc + 1) * 200; i = np.minimum(fi.astype(np.int32), 399); a = (fi - i).astype(F); L = lambda u, q: s._lid[u, q][i] * (1 - a) + s._lid[u, q][i + 1] * a
        yu = np.where(sg > 0, L(1, 1), L(1, -1)); yl = np.where(sg > 0, L(0, 1), L(0, -1)); fu, fl = yu - Yy, Yy - yl; s.eyeup = (fl - fu) * .5; f = np.minimum(np.minimum(fu, fl) * F(.93), (1 - np.abs(t)) * F(9.0)); f = np.where(z < .055, F(-9), f)
        r = np.sqrt((x * sg - F(EYE[0])) ** 2 + (y - F(EYE[1])) ** 2 + (z - F(EYE[2])) ** 2); return f * F(.001), fu < fl, r, t
    def lidpt(s, t, up, q, r=.0141):
        """a point on the lid margin"""
        X, Yy = s.lidx(t) / 1000, s.lidline(t, up, q) / 1000; z = np.sqrt(np.maximum(r * r - X * X - Yy * Yy, (.0055) ** 2)); return np.stack([q * (EYE[0] + X), EYE[1] + Yy, EYE[2] + z], -1)
    # ---- mouth lines (mm, y from the pupils)
    def lipline(s, x):
        p = s.p; mw = 24.5 * p['mouth_w']; X = np.asarray(x); t = np.clip(np.abs(X) / mw, 0, 1); L = p['lips']; sk = p['asym'] * .035 * X * 1.0 * t
        yp = s.ys + p['corner'] * t ** 2.4 + .7 * np.exp(-((np.abs(X) - 6.5) / 4) ** 2) - .5 * np.exp(-(X / 3.2) ** 2) + sk
        up = np.interp(t, np.linspace(0, 1, 60), pchip([0, .21, .48, .75, 1], [6.3, 7.7, 5.9, 3.1, .15], np.linspace(0, 1, 60))) * L * p['lipu']; lo = np.interp(t, np.linspace(0, 1, 60), pchip([0, .3, .6, .82, 1], [8.8, 8.5, 6.4, 3.5, .15], np.linspace(0, 1, 60))) * L
        return yp, yp + up, yp - lo, t, mw
    def lipmask(s, P, soft=.55):
        x = P[:, 0] * 1000 - s.mx; y = (P[:, 1] - Y0) * 1000; yp, yu, yl, t, mw = s.lipline(x); return sm(-soft, soft, np.minimum(yu - y, y - yl)) * (np.abs(x) < mw + .3) * (P[:, 2] > .07)

    def table(s):
        p = s.p; fem, fat, W = p['fem'], p['fat'], p['face_w']; ys = np.array([l[0] for l in LV], float); th = np.linspace(0, math.pi, 181); R = []
        for y, zs, w, zw in LV:
            low = sm(-45, -75, y); br = p['fem'] * math.exp(-((y - 22) / 9) ** 2); fh = p['fem'] * math.exp(-((y - 52) / 16) ** 2); jaw = 1 + (p['jaw'] * (1 - .06 * fem) - 1) * low; wd = w * (1 + (W - 1)) * (1 - .048 * fem) * jaw + fat * 3.2 * math.exp(-((y + 62) / 26) ** 2) + p['zyg'] * 1.6 * math.exp(-((y + 16) / 12) ** 2)
            sx = wd / w; pts = [(x * sx * (1 + (p['chin'] - 1) * sm(-84, -98, y) * (x < 45)), z - 2.3 * br * (.45 + .55 * (x > 5)) + 1.2 * fh) for x, z in zip(XS, zs) if z is not None and x * sx < wd - 2] + [(wd, zw)]
            e2 = 1 - ((y - 27 - 0) / 86.5) ** 2                                                       # back of the skull
            if y > -52 and e2 > .02: a, b = 74.5 * math.sqrt(e2), 98 * math.sqrt(e2); f = sm(-52, -20, y); pts += [(min(a, wd * 1.02) * .93, -14 - b * .37), (a * .70, -14 - b * .72), (0, -14 - b)] if f > .5 else [(wd * .86, -34), (wd * .55, -58), (0, -62)]
            else: pts += [(wd * .84, -30), (wd * .5, -48), (0, -52)] if y < 0 else [(wd * .8, -40), (0, -14 - 98 * math.sqrt(max(e2, .03)))]
            q = np.array(pts); a = np.arctan2(q[:, 0], q[:, 1] - ZC * 1000); r = np.hypot(q[:, 0], q[:, 1] - ZC * 1000); o = np.argsort(a); a, r = a[o], r[o]; k = np.concatenate([[True], np.diff(a) > .02]); a, r = a[k], r[k]; a[-1] = math.pi
            am = np.concatenate([-a[2:0:-1], a]); rm = np.concatenate([r[2:0:-1], r]); R.append(pchip(am, rm, th))
        Yf = np.arange(-126, 104.01, .5); R = np.array(R); ys = np.where(ys < -45, -45 + (ys + 45) * (1 - .055 * fem - p['short']), ys); o = np.argsort(ys); T_ = np.stack([pchip(ys[o], R[o, i], Yf) for i in range(len(th))], 1)
        T_ = np.concatenate([T_[:, 8:0:-1], T_, T_[:, -2:-10:-1]], 1); T_ = blur(blur(T_, 2.5, 1), 4.0, 0); T_ = T_[:, 8:-8]
        gy = np.gradient(T_, .5, axis=0); gt = np.gradient(T_, DEG, axis=1) / T_; c = 1 / np.sqrt(1 + gy ** 2 + gt ** 2); c = np.maximum(blur(c, 3, 0), .3); s.Tb, s.Tc = (T_ / 1000).astype(F), c.astype(F)
    def body(s, x, y, z):
        dz = s.R1.at(x, y) * np.clip(z * F(40), 0, 1); fz = np.maximum(s.R1c.at(x, y) * F(1000), F(.35)); z = z - dz; th = np.arctan2(np.abs(x), z - F(ZC)); r = np.sqrt(x * x + (z - F(ZC)) ** 2)
        fy = (np.asarray(y, F) - F(Y0)) * F(1000); out = np.maximum(np.maximum(fy - F(103.5), F(-125.5) - fy), 0) * F(.001); a = np.clip((fy + F(126)) * 2, 0, len(s.Tb) - 1.01); b = np.clip(th * F(180 / math.pi), 0, 179.99); i, j = a.astype(np.int32), b.astype(np.int32); a, b = a - i, b - j
        f = lambda T_: (T_[i, j] * (1 - b) + T_[i, j + 1] * b) * (1 - a) + (T_[i + 1, j] * (1 - b) + T_[i + 1, j + 1] * b) * a
        d = (r - f(s.Tb)) * np.minimum(f(s.Tc), fz); return np.where(out > 0, np.maximum(d, out), d)

    def head(s):
        p = s.p; h = s.skin.at(np.eye(4), 'head'); fem, old, fat = p['fem'], p['old'], p['fat']; rs = np.random.RandomState(p['seed'] + 100); W = p['face_w']; A = p['asym']; nw, nl = p['nose_w'], p['nose_l']
        s.ys = ys = -66.5 - 1.5 * p['lowface'] + 1.6 * fem; s.mx = .7 * A; s.mouthY = Y0 + ys / 1000; s.table()
        # ================ relief 1: pushes forward along z (nose)
        r1 = s.R1 = Relief(); Y, X = r1.Y, r1.X; bend = A * 1.3 * np.exp(-((Y + 22) / 14) ** 2) * (1 if p['seed'] % 2 else -1); Xn = X - bend; tipy = -36 - (nl - 1) * 26 + p['tipup'] * 2.0; tipz = 110.5 + (nl - 1) * 34 - 2.0 * fem + p['tipz']; s.tipy, s.tipz = tipy, tipz; k = (tipy + 36)
        hy = [-52, -46 + k, tipy - 6, tipy - 1, tipy + 5, tipy + 12, -15, -7, 0, 6, 11, 18, 27]; hz = [0, 1.2, 8, tipz - 90.6, tipz - 91.4, tipz - 92.6 + p['bridge'] * .7, 14.2 + p['bridge'] - 1.3 * fem, 10.6 + p['bridge'] - 1.0 * fem, 7.0 + p['bridge'] * .6 + p['nasion'] * .5, 4.8 + p['nasion'], 3.2 + p['nasion'] * .8, 1.6, 0]
        w_ = [12, 15 * nw, 15.5 * nw, 16 * nw, 16.3 * nw, 16 * nw, 14.6, 13.2, 11.8, 11.4, 12.5, 16, 20]
        top = [1.5, 1.5, 3.4 * nw, 4.4 * nw, 4.6 * nw, 3.6 * nw, 3.4 + .5 * nw, 3.6 + .6 * nw, 2.8, 2.2, 2.2, 3, 4]        # half width of the flat of the bridge
        o = np.argsort(hy); f1 = lambda a: pchip(np.array(hy)[o], np.array(a)[o], np.clip(r1.y, -52, 27)); Hn, Wn, Tn = [blur(f1(a), 3, 0)[None, :] for a in (hz, w_, top)]
        u = np.clip((np.abs(Xn) - Tn * .55) / np.maximum(Wn - Tn * .55, 1), 0, 1); prof = (1 - u) ** 1.25 * (1 + 1.25 * u) - .10 * np.sin(np.pi * u) * u; r1.D += Hn * np.clip(prof, 0, 1); r1.bake(1.6)
        gx, gy = np.gradient(r1.D, r1.H); s.R1c = Relief(); s.R1c.D = 1 / np.sqrt(1 + (gx ** 2 + gy ** 2) * .8); s.R1c.bake(2.5)
        # ================ solids
        n = (0.675 if fem else .86) * p['neck']; g = fat * .006; h.tag = 'neck'
        h.cone((0, 1.40, -0.028), (0, 1.585, -0.014), 0.062 * n, 0.054 * n + g * .5, 0.0); h.cone((0, 1.47, -0.038), (0, 1.6, -0.035), 0.05 * n, 0.052 * n, 0.03)
        for q in (1, -1):
            h.bez((q * 0.054, 1.602, -0.03), (q * 0.0605 * n, 1.525, 0.010), (q * 0.017, 1.445, 0.048), 0.0105, 0.0070, 8, 0.016); h.cone((q * 0.045, 1.50, -0.045), (q * 0.13, 1.435, -0.034), 0.030, 0.028, 0.038)
            if old > .55: h.bez((q * 0.012, 1.535, 0.040), (q * 0.015, 1.50, 0.045), (q * 0.024, 1.45, 0.052), 0.0032, 0.002, 6, 0.012)
        if not fem: h.ell((0, 1.497, 0.034), (0.011, 0.016, 0.012), 0.018)
        if fat > .3: h.ell((0, 1.531, 0.034), (0.040, 0.014 + g, 0.034 + g), 0.03)
        h.tag = 'head'; h._add(lambda x, y, z: s.body(x, y, z), (0, 1.632, -.01), .128, .012)
        ex = EYE[0]
        for q in (1, -1):
            h.ell((q * (ex + 0.0003), 1.6405, 0.0880), (0.0190, 0.0110, 0.0125), 0.012, mode='sub')
            h.sph((q * ex, EYE[1], EYE[2]), 0.0142, 0.0050)
        tip = v(0, Y0 + tipy / 1000, tipz / 1000); B = p['bulb']
        h.sph(tip + v(0, .0005, -.0092 * B), 0.0092 * B, 0.0065)
        for q in (1, -1):
            h.sph(tip + v(q * 0.0040 * nw, -.0006, -.0088 * B), 0.0072 * B, 0.005)
            h.ell((q * 0.0121 * nw, Y0 + (tipy - 3.8) / 1000, tip[2] - 0.0160), (0.0046, 0.0062, 0.0098), 0.0042, (0.12, q * 0.42, -q * .10))
        h.cone(tip + v(0, -0.0052, -0.0062), tip + v(0, -0.0092, -0.0160), 0.0034, 0.0042, 0.005)
        # ================ relief 2: along the surface normal
        r = s.R2 = Relief(); X, Y = r.X, r.Y; xm = X - s.mx; yp, yu, yl, t, mw = s.lipline(xm); vol = (1 - np.clip(t, 0, 1) ** 2.2) ** .75; pr = p['lipz']
        su = (Y - yp) / np.maximum(yu - yp, .6); sl = (yp - Y) / np.maximum(yp - yl, .6); gu = np.interp(su, [0, .10, .3, .55, .85, 1.0, 1.12, 1.6, 2.4], [.10, .62, 1, .97, .70, .55, .48, .22, 0]); gl = np.interp(sl, [0, .10, .3, .55, .85, 1.05, 1.5, 2.1], [.10, .66, 1, 1, .72, .42, .12, 0]); inl = np.abs(xm) < mw
        r.D += np.where(Y >= yp, 4.1 * gu, 4.7 * gl) * vol * inl * pr * (.55 + .45 * p['lips']); r.D = blur(blur(r.D, 1.1, 0), 1.1, 1)
        r.D -= 1.9 * np.exp(-((Y - yp) / .85) ** 2) * sm(1.03, .93, np.abs(xm) / mw)                              # the parting
        cy = ys + p['corner']; sm_ = p['smile']
        r.pair([(mw - .5, cy + .1), (mw + 1.8, cy - .2)], -1.5, 1.7, rs=rs, taper=0); r.blobs(mw + 5.5, cy + .5, 4.5, 7, 1.3 + .6 * fat + .7 * sm_)               # corner tuck and the pad beside it
        r.pair([(3.6, -47 + k * .5), (4.6, -52), (5.4, ys + 8.4 * p['lips'])], [.5, .8, .7], 1.7, rs=rs, taper=0); r.stroke([(0, -48 + k * .5), (0, -52), (0, ys + 8)], [-.5, -.8, -.4], 2.2, taper=0)       # philtrum
        r.stroke([(-13, ys - 14.5), (0, ys - 13.8), (13, ys - 14.5)], -1.1, 4.0); r.blob(0, -95 + 3.5 * fem, 11 * p['chin'], 9, 1.6 + 1.3 * p['chinz'])
        if p['cleft']: r.stroke([(0, -90), (.3, -99)], -p['cleft'], 2.2)
        if not fem: r.blobs(9, -98, 7, 7, .8)
        # brow, socket
        b = p['brow']; r.pair([(8, 17.5), (18, 19.5), (30, 21), (42, 17.5), (50, 10)], np.array([1.0, 1.6, 1.8, 1.8, 1.0]) * b, [5, 5.5, 5.5, 5, 5], rs=rs, taper=.12); r.blob(0, 18, 8, 6, 1.0 * b)
        r.blobs(46, 30, 9, 12, -.9 - .5 * old)
        # cheekbone, hollow, jowl, apple
        ck = p['cheek']; r.pair([(30, -23), (42, -19), (54, -12)], np.array([1.2, 2.2, 1.4]) * ck, [8, 8, 7], rs=rs, taper=.1); r.blobs(27, -31, 11, 10, 1.3 * p['apple'] + .8 * sm_, asym=(.08 * A, -.08 * A)); r.blobs(45, -48, 9, 14, -2.2 * p['hollow'], rot=-.35)
        r.blobs(31, -83, 9, 9, 1.8 * p['jowl'], asym=(.12, -.1)); r.pair([(22, -80), (22.5, -90), (19, -98)], -1.3 * p['jowl'], 3.0, rs=rs)
        # lids: crease, fold over it, lower lid, trough
        T_ = np.linspace(-1, 1, 11); xl = ex * 1000 + s.lidx(T_); epi, hood, bag = p['epi'], p['hood'], p['bags']
        for q in (1, -1):
            U = s.lidline(T_, 1, q); L_ = s.lidline(T_, 0, q); c = 2.9 - 1.0 * hood + .3 * epi; rise = np.interp(T_, [-1, -.7, 0, .7, 1], [.8, .9, 1, .85, .35 - .9 * hood])
            r.stroke(np.stack([q * xl[1:], (U + c * rise)[1:]], 1), -1.25 * (1 - .60 * epi), [.95], taper=.12); r.stroke(np.stack([q * (xl + 1.0), U + (c + 2.7) * rise + .3], 1), np.interp(T_, [-1, -.5, .4, 1], [.4, .8, 1.2, 1.0]) * (.35 + 1.15 * hood), 2.0, taper=.1)
            if epi: r.stroke([(q * 16.0, 4.5), (q * 15.2, .2), (q * 17.0, -4.6)], .9 * epi, 1.5)
            r.stroke(np.stack([q * xl, L_ - 1.4], 1), .35, 1.2, taper=.15); r.stroke(np.stack([q * xl, L_ - 3.2], 1), -.35 - .25 * old, .9, taper=.2)
            r.stroke([(q * 19, -7.5), (q * 27, -11.5), (q * 37, -11.0), (q * 44, -7)], .30 + 1.15 * bag, 2.7); r.stroke([(q * 14.5, -6.5), (q * 20, -13.5), (q * 28, -18.0), (q * 38, -17.5)], [-1.0 - .5 * bag, -1.2 - .6 * bag, -.8 - .5 * bag, -.4], [2.0, 2.3, 2.6, 3], taper=.12)
        # folds
        N = p['folds']; ax, ay = 17.0 * nw, tipy - 1.5
        r.pair([(ax, ay), (ax + 5.5, ay - 9), (mw + 4.6, ay - 18), (mw + 7.4, cy - 1)], np.array([-1.1, -1.5, -1.2, -.4]) * N, [1.8, 2.2, 2.4, 2.6], rs=rs, ridge=.42, taper=.10)
        if old > .4: r.pair([(mw + 2, cy - 3), (mw + 3.2, cy - 10), (mw + 1.2, cy - 18)], np.array([-.8, -.9, -.4]) * old, 1.7, rs=rs, ridge=.35)
        r.pair([(ax - .6, ay + 6.5), (ax + 1.3, ay + 1), (ax - .8, ay - 5.5)], -.9, 1.4, rs=rs)                    # behind the wing of the nose
        rise = p['lines']                                                                                   # big lines carry into the shape
        if rise > .3:
            for i, yy in enumerate((37, 45.5, 54)): r.stroke([(-34 + 5 * i, yy - 2 + rs.normal(0, .8)), (-16, yy + 1.0), (rs.normal(0, 2), yy - 1.2), (17, yy + 1.1), (35 - 5 * i, yy - 1.6)], -.65 * rise * (1 - .15 * i), 1.25, ridge=.45)
            r.pair([(5.2, 9), (6.4, 16), (7.2, 25)], -.75 * rise, 1.25, rs=rs, asym=.3, ridge=.4); r.stroke([(-7, 7.5), (0, 6.6), (7, 7.5)], -.5 * rise, 1.1, ridge=.3)
        for f in p['extra']: f(r)
        r.bake(.8)
        def rel(x, y, z, d): return d - s.R2.at(x, y) * np.clip((z - F(.012)) * F(45), 0, 1)
        h.post(rel, (0, 1.626, 0.05), 0.125)
        for q in (1, -1):                                                                                   # nostrils, after the relief so nothing closes them
            h.ell((q * (0.0064 * nw + .0002), Y0 + (tipy - 8.8) / 1000, tip[2] - 0.0142), (0.0030 * (.6 + .4 * nw), 0.0044, 0.0058), 0.0022, (0.35, q * 0.40, 0), 'sub')
        def lids(x, y, z, d):
            f, upm, rr, t = s.fissure(x, y, z); cut = np.minimum(f, z - F(.0672)); k = F(.0008); return np.maximum(d, cut) + np.maximum(k - np.abs(d - cut), 0) ** 2 / (4 * k)
        for q in (1, -1): h.post(lids, (q * ex, EYE[1], EYE[2] + .008), 0.0215)
        for q in (1, -1): h.ell((q * (ex - .0131), EYE[1] - .0009, 0.0698), (.0027, .0022, .0026), .0012)                  # caruncle
        # ears
        for q in (1, -1):
            er = p['ear'] * (1 - .06 * fem); M = T(0.0722 * W * (1 - .03 * fem), 1.630, -0.016) @ Ry(-17 * DEG) @ S(er)
            if q < 0: M = S(-1, 1, 1) @ M
            e = s.skin.at(M, 'ear')
            e.ell((0.000, 0, -0.004), (0.0030, 0.030, 0.0165), 0.004); e.ell((-0.005, -0.002, 0.007), (0.009, 0.020, 0.008), 0.006); e.ell((-0.007, 0.002, -0.002), (0.0085, 0.022, 0.0115), 0.006); e.ell((0.0012, -0.012, -0.0095), (0.0026, 0.019, 0.0105), 0.004)
            a = np.arange(-55, 178, 12) * DEG; e.tube(np.stack([np.full(len(a), .0042) + .001 * np.sin(a), .0292 * np.cos(a), -.0035 - .0163 * np.sin(a)], 1), np.linspace(.0030, .0021, len(a)), 0.0018)
            a = np.arange(12, 150, 12) * DEG; e.tube(np.stack([np.full(len(a), .0040), .0165 * np.cos(a) - .003, -.003 - .0090 * np.sin(a)], 1), .0021, 0.0024)
            e.ell((0.0060, -0.0045, 0.0015), (0.0062, 0.0085, 0.0056), 0.0026, mode='sub'); e.ell((0.001, -0.0275, 0.0012), (0.0042, 0.0092, 0.0074), 0.004); e.sph((0.0030, -0.005, 0.0112), 0.0038, 0.003)

    # ---- fine relief, only in the height map (mm)
    def fine(s):
        p = s.p; r = Relief(); r.H = .4; rs = np.random.RandomState(p['seed'] + 7); old = p['lines']; o2 = p['old']; ex = EYE[0] * 1000
        def ln(pts, a, w=.55): r.pair(pts, -a, w, rs=rs, asym=.35, ridge=.3, wob=.08, taper=.3)
        if old > .05:
            for i in range(8): yy = 32 + i * 5.2 + rs.normal(0, 1.0); x0 = rs.uniform(-34, -12); x1 = rs.uniform(12, 34); r.stroke([(x0, yy - 1), ((x0 + x1) / 2 - 9, yy + .8), ((x0 + x1) / 2, yy - .6), ((x0 + x1) / 2 + 9, yy + .9), (x1, yy - .8)], -.20 * old * rs.uniform(.3, 1), .7, ridge=.3, wob=.10, seed=i)
            for a, l in ((34, 13), (18, 15), (3, 16), (-13, 15), (-28, 13), (-42, 10)):
                a *= DEG; x0, y0 = ex + 16.0, -.5 + p['tilt'] * 14; ln([(x0 + 1.5 * math.cos(a), y0 + 3.2 * math.sin(a)), (x0 + l * .5 * math.cos(a), y0 + l * .55 * math.sin(a) - .6), (x0 + l * math.cos(a), y0 + l * math.sin(a) - 1.8)], .27 * old * rs.uniform(.5, 1), .7)
            for i in range(5): f = i / 4; ln([(ex - 11 + 3 * f, -7.6 - 2.5 * i), (ex, -9.6 - 2.3 * i), (ex + 12, -7.6 - 1.9 * i)], .11 * (.2 + o2) * rs.uniform(.4, 1), .55)
            for i in range(7): x = 3 + i * 2.9 + rs.normal(0, .5); ln([(x, s.ys + 9 + rs.rand()), (x * 1.06, s.ys + 14 + 2 * rs.rand())], .22 * max(0, o2 - .35) * 1.6, .5)
            for i in range(4): ln([(26 + 4.2 * i, -44 - 3 * i), (31 + 4.6 * i, -56 - 2 * i), (32.5 + 4.4 * i, -68 - 2 * i)], .12 * max(0, o2 - .3) * 1.5, 1.0)
        for i in range(3): r.stroke([(ex - 11, 5.3 + i * 1.2), (ex, 7.4 + i * 1.2), (ex + 11, 5.2 + i)], -.10, .4, wob=.1); r.stroke([(-ex + 11, 5.3 + i * 1.2), (-ex, 7.4 + i * 1.2), (-ex - 11, 5.2 + i)], -.10, .4, wob=.1)
        return r.bake(0)
