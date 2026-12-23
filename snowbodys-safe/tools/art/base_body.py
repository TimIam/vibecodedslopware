"""Building blocks for stylised winter people. See rig.py for coordinates (game space: Y up, facing +Z, T-pose) and export.

Every function returns a LIST of Blender objects, already coloured, UV'd (metres) and weighted, so a character is
    parts = bb.head(H) + bb.eyes(H) + bb.jacket(...) + bb.legs(...) + bb.boots(...) + bb.mittens(...)
`H = bb.Head(skin='#e8b08c', nose=1.2, jaw=1.1, ...)` holds the face shape; pass it to eyes, brows, mouth, hats, hair and beard
so everything sits on that face. Rough triangle costs are in each docstring; the whole character may use 9000.

General tools for your own pieces: tube() (sleeves, scarves, tails, handles), loft() (any stack of rings), blob() (ellipsoids),
clump() (hair and fur locks), decal() (flat shapes laid on the face), shell() (anything that hugs the head), strap().
"""
import math
import numpy as np
import rig
from rig import smooth, srgb, mesh, skin, extra_bone

TAU = math.pi * 2
def rgb(c): return np.array(srgb(c) if isinstance(c, (str, int)) else c, float)
def lerp(a, b, t): return a + (b - a) * t
def curve(keys, x):
    """Smooth interpolation through [(x, y), ...] (monotone cubic, no overshoot)."""
    k = np.array(sorted(keys), float); X, Y = k[:, 0], k[:, 1]; x = np.clip(np.asarray(x, float), X[0], X[-1])
    h = np.diff(X); d = np.diff(Y) / h; m = np.empty(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1): m[i] = 0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])
    i = np.clip(np.searchsorted(X, x, 'right') - 1, 0, len(h) - 1); t = (x - X[i]) / h[i]
    return (2 * t ** 3 - 3 * t ** 2 + 1) * Y[i] + (t ** 3 - 2 * t ** 2 + t) * h[i] * m[i] + (-2 * t ** 3 + 3 * t ** 2) * Y[i + 1] + (t ** 3 - t ** 2) * h[i] * m[i + 1]
def wobble(*a, seed=0.):
    """Cheap smooth noise in -1..1 from any number of coordinate arrays."""
    s = 0.
    for i, (f, g) in enumerate(((1., 1.), (2.13, .5), (4.31, .25))):
        q = seed * 1.7 + i * 2.1
        for j, x in enumerate(a): q = q + np.asarray(x, float) * f * (1 + .37 * j) + 1.3 * np.sin(np.asarray(x, float) * f * .73 + seed + j * 2.4)
        s = s + g * np.sin(q)
    return s / 1.75

# ------------------------------------------------------------------ surfaces from rings
def loft(name, rings, mat, color=(1, 1, 1), closed=True, cap=(False, False), uv0=(0, 0)):
    """rings (R, S, 3): R loops of S points. closed: each loop joins up. cap: fill the first / last loop. Tris = 2*S*(R-1)."""
    V = np.asarray(rings, float); R, S = V.shape[:2]; cols = S if closed else S - 1
    nxt = np.roll(V, -1, 1) if closed else V[:, 1:]; seg = np.linalg.norm(nxt - V[:, :cols], axis=2)
    U = np.concatenate([[0], np.cumsum(seg.mean(0))]); Vv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(V, axis=0), axis=2).mean(1))])
    F, uv = [], []
    for r in range(R - 1):
        for s in range(cols):
            a, b = r * S + s, r * S + (s + 1) % S; F.append((a, b, b + S, a + S))
            uv += [(U[s], Vv[r]), (U[s + 1], Vv[r]), (U[s + 1], Vv[r + 1]), (U[s], Vv[r + 1])]
    P = V.reshape(-1, 3)
    # outward faces: compare a sample of normals with the direction away from each ring's centre
    C = V.mean(1); q = np.array(F); n = np.cross(P[q[:, 1]] - P[q[:, 0]], P[q[:, 3]] - P[q[:, 0]]); mid = P[q].mean(1); cen = np.repeat((C[:-1] + C[1:]) / 2, cols, 0)
    extra = []
    flip = closed and np.sum(n * (mid - cen)) < 0
    for end, r in ((0, 0), (1, R - 1)):
        if not cap[end]: continue
        P = np.vstack([P, C[r]]); ci = len(P) - 1
        for s in range(cols):
            a, b = r * S + s, r * S + (s + 1) % S; f = (b, a, ci) if end == 0 else (a, b, ci); extra.append(f)
            pa, pb = V[r, s], V[r, (s + 1) % S]; q3 = {a: pa, b: pb, ci: C[r]}
            ax = np.argsort(np.ptp(V[r], axis=0))[1:]; uv += [tuple(q3[i][ax]) for i in f]
    F = F + extra
    if flip:
        k = 0; uv2 = []
        for f in F: uv2 += uv[k:k + len(f)][::-1]; k += len(f)
        F = [tuple(reversed(f)) for f in F]; uv = uv2
    uv = np.array(uv) + uv0; c = color(P) if callable(color) else color
    return mesh(name, P, F, mat, c, uv)

def frames(path, up):
    T = np.gradient(path, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); up = np.asarray(up, float)
    U = np.cross(np.broadcast_to(up, T.shape), T); U /= np.maximum(np.linalg.norm(U, axis=1, keepdims=True), 1e-9); return T, U, np.cross(T, U)

def tube_rings(path, ru, rv=None, segs=16, up=(0, 1, 0), power=2., bulge=None):
    path = np.asarray(path, float); n = len(path); ru = np.broadcast_to(ru, n).astype(float); rv = ru if rv is None else np.broadcast_to(rv, n).astype(float)
    T, U, V = frames(path, up); th = np.arange(segs) / segs * TAU; c, s = np.cos(th), np.sin(th)
    k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
    m = np.ones((n, segs)) if bulge is None else bulge(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])[:, None], th[None, :])
    return path[:, None] + U[:, None] * (ru[:, None] * c * k * m)[..., None] + V[:, None] * (rv[:, None] * s * k * m)[..., None]

def tube(name, path, ru, rv=None, segs=16, mat='srf_cloth', color=(1, 1, 1), up=(0, 1, 0), power=2., bulge=None, cap=(True, True)):
    """A tube along a path. ru: half width across, rv: half thickness along `up`. power 2 round .. 5 boxy."""
    return loft(name, tube_rings(path, ru, rv, segs, up, power, bulge), mat, color, cap=cap)

def blob(name, at, r, mat, color=(1, 1, 1), segs=14, rings=8, fn=None):
    """Ellipsoid. r: number or (x,y,z). fn(unit directions (n,3)) -> radius multiplier, for lumps."""
    r = np.broadcast_to(r, 3).astype(float); v = np.linspace(0, math.pi, rings + 1)[1:-1]; th = np.arange(segs) / segs * TAU
    D = np.stack([np.sin(v)[:, None] * np.sin(th), np.cos(v)[:, None] * np.ones(segs), np.sin(v)[:, None] * np.cos(th)], -1)
    pole = np.array([[0, 1., 0], [0, -1., 0]]); al = np.vstack([D.reshape(-1, 3), pole]); m = np.ones(len(al)) if fn is None else np.broadcast_to(fn(al), len(al)); P = np.asarray(at) + al * r * m[:, None]
    R, S = len(v), segs; F = []; uv = []; A = r.mean()
    for i in range(R - 1):
        for s in range(S):
            a, b = i * S + s, i * S + (s + 1) % S; F.append((a, a + S, b + S, b)); uv += [(s / S * TAU * A, v[i] * A), (s / S * TAU * A, v[i + 1] * A), ((s + 1) / S * TAU * A, v[i + 1] * A), ((s + 1) / S * TAU * A, v[i] * A)]
    for s in range(S):
        a, b = s, (s + 1) % S; F.append((a, b, R * S)); uv += [(s / S * TAU * A, v[0] * A), ((s + 1) / S * TAU * A, v[0] * A), ((s + .5) / S * TAU * A, 0)]
        a, b = (R - 1) * S + s, (R - 1) * S + (s + 1) % S; F.append((b, a, R * S + 1)); uv += [((s + 1) / S * TAU * A, v[-1] * A), (s / S * TAU * A, v[-1] * A), ((s + .5) / S * TAU * A, math.pi * A)]
    c = color(P) if callable(color) else color
    return mesh(name, P, F, mat, c, uv)

def clump(name, pts, r, mat='srf_hair', color=(.1, .05, .02), flat=.55, segs=6, up=(0, 0, 1), n=6, tipcolor=None):
    """A tapered lock of hair / fur through 3+ points. About 2*segs*n tris."""
    pts = np.asarray(pts, float); t = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, n)
    path = np.stack([curve(list(zip(t, pts[:, i])), T) for i in range(3)], 1); w = r * np.clip(np.sin(np.pi * (T * .80 + .16)) ** .8, .04, 1); w[-1] = r * .05
    c = color
    if tipcolor is not None:
        def c(P, a=np.array(color), b=np.array(tipcolor)): k = smooth(0, 1, np.linalg.norm(P - path[0], axis=1) / max(np.linalg.norm(path[-1] - path[0]), 1e-6)); return a + (b - a) * k[:, None]
    return tube(name, path, w, w * flat, segs, mat, c, up, cap=(False, False))

# ------------------------------------------------------------------ the face, as one smooth solid
def _ell(p, c, r): q = (p - np.array(c)) / np.array(r); k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q / np.array(r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def _cap(p, a, b, ra, rb): a, b = np.array(a), np.array(b); d = b - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def _su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def _ss(a, b, k): h = np.clip(.5 - .5 * (a + b) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h)

class Head:
    """Face shape. All sliders are multipliers around 1 unless noted.
    width, height, depth: skull. jaw: width of the lower face. chin: how far it sticks out. cheeks: fullness. nose: size.
    nose_len, nose_up (metres the tip is lifted, may be negative), brow: heavy brow ridge 0..2. eye: eye size. eye_gap: spacing.
    age 0..1: folds beside the mouth, bags, sunken cheeks. lips 0..2. blush 0..1 cold red cheeks, nose and ears.
    skin: '#rrggbb'. The head centre is at y 1.585, chin about 1.41, crown about 1.755."""
    def __init__(s, skin='#eebb98', width=1., height=1., depth=1., jaw=1., chin=1., cheeks=1., nose=1., nose_len=1., nose_up=0., brow=1.,
                 eye=1., eye_gap=1., age=0., lips=1., blush=.8, smile=.5, ears=1.):
        for k, v in dict(locals()).items():
            if k != 's': setattr(s, k, v)
        s.C = np.array([0, 1.585, 0]); s.eye_r = .0365 * eye; s.eye_c = np.array([.0560 * eye_gap * width, .006, .0985 * depth - (eye - 1) * .030])
        s.mouth_y = -.094 * height
    def sdf(s, p):
        """p relative to the head centre"""
        W, Hh, D = s.width, s.height, s.depth; q = p.copy(); q[..., 0] = np.sqrt(q[..., 0] ** 2 + .007 ** 2) - .0022
        d = _ell(q, (0, .036 * Hh, -.016), (.139 * W, .137 * Hh, .152 * D))
        d = _su(d, _ell(q, (0, -.050 * Hh, .022), (.112 * W * (.5 + .5 * s.jaw), .115 * Hh, .114 * D)), .05)
        d = _su(d, _cap(q, (.082 * W * s.jaw, -.060 * Hh, .015), (.020 * W * s.jaw, -.134 * Hh, .084 * D), .034, .029), .05)     # jaw line
        d = _su(d, np.linalg.norm(q - np.array([0, -.137 * Hh, .092 * D + .014 * (s.chin - 1)]), axis=-1) - .0275 * (.6 + .4 * s.chin), .035)
        ck = .052 * (.55 + .45 * s.cheeks); d = _su(d, np.linalg.norm(q - np.array([.066 * W, -.048 * Hh, .080 * D]), axis=-1) - ck, .035)  # cheeks
        if s.age: d = _ss(d, _cap(q, (.036, -.045, .150 * D), (.060 * W, -.098, .125 * D), .004, .004), .016 * s.age + 1e-4)
        d = _su(d, _cap(q, (.020, .046, .126 * D + .006 * s.brow), (.082 * W, .040, .098 * D + .004 * s.brow), .011 + .008 * s.brow, .010 + .006 * s.brow), .034)
        e = s.eye_c; d = _ss(d, _ell(q, (e[0], e[1] - .001, e[2] + .012), (s.eye_r * 1.10, s.eye_r * .98, s.eye_r * 1.02)), .013)                     # sockets
        n, L = s.nose, s.nose_len; tip = np.array([0, -.044 * L + s.nose_up, .141 * D + .019 * n])
        d = _su(d, _cap(q, (0, .020, .124 * D), tip + np.array([0, .004, -.012]), .010 * n, .0155 * n), .024)
        d = _su(d, np.linalg.norm(q - tip, axis=-1) - .0205 * n, .014)
        d = _su(d, np.linalg.norm(q - tip - np.array([.0165 * n, -.004, -.016]), axis=-1) - .0118 * n, .009)                                      # nostril wings
        my = s.mouth_y; lz = .126 * D
        d = _su(d, _cap(q, (0, my + .006, lz + .008), (.026, my + .006 + .008 * s.smile, lz - .001), .0085 * s.lips + .001, .003), .014)
        d = _su(d, _cap(q, (0, my - .013, lz + .005), (.021, my - .008 + .006 * s.smile, lz - .001), .0095 * s.lips + .001, .003), .013)
        return _ss(d, np.linalg.norm(q - np.array([.050 + .008 * s.smile, my + .011 * s.smile, lz - .006]), axis=-1) - .003, .014)                  # corners
    def cast(s, dirs, off=0., start=.34, origin=(0, -.012, .0)):
        """March inwards along unit dirs to the surface (+off). Returns points relative to the head centre."""
        o = np.array(origin); t = np.full(dirs.shape[:-1], start)
        for _ in range(90): t = t - np.clip((s.sdf(o + dirs * t[..., None]) - off) * .72, -.02, .05)
        return o + dirs * t[..., None]
    def front(s, x, y, off=0.):
        """z of the face at (x, y) relative to the head centre: for laying things on it."""
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); z = np.full(x.shape, .30)
        for _ in range(110): z = z - np.clip((s.sdf(np.stack([x, y, z], -1)) - off) * .6, -.01, .04)
        return z
    def normal(s, p, h=.0015):
        g = np.stack([s.sdf(p + e) - s.sdf(p - e) for e in np.eye(3) * h], -1); return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
    def tint(s, P):
        """Skin colour with cold cheeks, nose and warm shadows. P in game space."""
        p = P - s.C; b = rgb(s.skin); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; W = s.width; g = lambda c, r: np.exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2)) * smooth(.02, .08, z)
        red = b * np.array([1.06, .60, .56]); deep = b * np.array([.80, .56, .48]); lip = b * np.array([.92, .50, .48])
        k = np.clip(.85 * g((.074 * W, -.040), (.038, .030)) + .75 * np.exp(-((x / .024) ** 2 + ((y + .046 * s.nose_len - s.nose_up) / .024) ** 2)) * smooth(.11, .14, z), 0, 1) * s.blush
        c = b * (1 + .05 * smooth(-.1, .12, y))[:, None] * np.ones((len(P), 3)); c = c + (red - c) * k[:, None]
        e = np.exp(-(((x - s.eye_c[0]) / .042) ** 2 + ((y - .002) / .030) ** 2)) * smooth(.04, .09, z) * .42; c = c + (deep - c) * e[:, None]
        l = np.exp(-((x / (.024 + .008 * s.smile)) ** 4 + ((y - s.mouth_y + .004) / .0135) ** 4)) * smooth(.09, .11, z) * .75 * min(1, s.lips); c = c + (lip - c) * l[:, None]
        return c * (1 - .28 * smooth(-.10, -.17, y) * smooth(.12, .02, z))[:, None]

def head(H, cols=32, rows=23, back=None, neck=True):
    """Skull and face, neck, ears: about 1900 tris at the defaults. back: a height such as 1.62 drops the skull behind the
    face above it (hidden under a hat or hood)."""
    f = np.linspace(-1, 1, cols + 1)[:-1]; ph = np.pi * (np.sign(f) * (.52 * np.abs(f) + .48 * np.abs(f) ** 2.6))         # more columns on the face
    v = np.linspace(0, 1, rows); la = np.pi * curve([(0, .035), (.22, .27), (.40, .40), (.74, .64), (1, .93)], v)          # and more rows from brow to chin
    D = np.stack([np.sin(la)[:, None] * np.sin(ph), np.cos(la)[:, None] * np.ones(cols), np.sin(la)[:, None] * np.cos(ph)], -1)
    P = H.cast(D) + H.C; o = loft('face', P, 'srf_skin', H.tint, cap=(True, True)); out = [skin(o, 'head')]
    if back:
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f_ for f_ in bm.faces if (lambda c: c[2] < .05 and c[1] > back)(rig.to_game(np.array(f_.calc_center_median())))], context='FACES'); bm.to_mesh(o.data); bm.free(); skin(o, 'head')
    if neck:
        y = np.linspace(1.33, 1.475, 4); n = tube('neck', np.stack([y * 0, y, -.012 + y * 0], 1), [.066, .058, .056, .060], None, 12, 'srf_skin', rgb(H.skin) * .8, (0, 0, 1), cap=(False, False)); out.append(skin(n, 'neck'))
    if H.ears:
        for k in (1, -1):
            x0 = H.cast(np.array([[k * 1., .0, -.02]]) / 1.0002)[0]
            def fn(d, k=k): return 1 - .38 * np.exp(-((d[:, 0] * k - 1) ** 2 + d[:, 1] ** 2 * 1.5 + (d[:, 2] - .15) ** 2 * 2.5) * 3)
            e = blob('ear', H.C + x0 + np.array([k * .008, -.010, -.004]), np.array([.017, .036, .023]) * H.ears, 'srf_skin', lambda P: rgb(H.skin) * np.array([1.0, .72, .68]), 9, 6, fn); out.append(skin(e, 'head'))
    return out

def eyes(H, iris='#4a7ba6', lid=.32, lower=.16, slant=0., lash=True, look=(0., 0.), lid_color=None, mat='srf_plastic', tilt=0.):
    """Eyeballs (bones eye.L/R), upper lids that blink (lid.L/R), lower lids: about 620 tris. lid: how far the upper lid covers the eye
    at rest (.2 startled, .32 alert, .5 bored). slant: outer corner up (+) or down (-). tilt: lids angry (+) or worried (-)."""
    out = []; r = H.eye_r; ir = rgb(iris); sk = rgb(lid_color or H.skin)
    for sd, k in (('L', 1), ('R', -1)):
        c = H.C + H.eye_c * np.array([k, 1, 1]); extra_bone('eye.' + sd, 'head', c); extra_bone('lid.' + sd, 'head', c)
        # eyeball: rings around the line of sight, so pupil and iris are crisp circles
        a = np.array([0, .255, .285, .53, .60, .95, 1.5]); S = 14; th = np.arange(S) / S * TAU; yaw = look[0] + k * .06; pit = look[1]
        cr = np.array([ir * .02, ir * .02, ir * .55, ir * 1.35, ir * .30, (.80, .78, .75), (.66, .60, .57)])
        d = np.stack([np.sin(a)[:, None] * np.cos(th), np.sin(a)[:, None] * np.sin(th), np.cos(a)[:, None] * np.ones(S)], -1)
        bump = 1 + .035 * (1 - smooth(.3, .62, a)); R = d * (r * bump)[:, None, None]
        cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pit), math.sin(pit); Rx = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]]); Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); M = Ry @ Rx
        col = np.repeat(cr, S, 0); col[2 * S:4 * S] *= (1.0 - .45 * np.sin(np.tile(th, 2)))[:, None]                        # light pools in the lower iris
        o = loft('eye', (R @ M.T) + c, mat, col); o['ao'] = .3; out.append(skin(o, 'eye.' + sd))
        hc = np.array([-.24, .27, 1.]); hc = hc / np.linalg.norm(hc); u = np.cross((0, 1, 0), hc); u /= np.linalg.norm(u); w = np.cross(hc, u); hh = np.arange(7) / 7 * TAU
        ring = lambda q: (hc + q * (np.cos(hh)[:, None] * u + np.sin(hh)[:, None] * w)); g = np.stack([v_ / np.linalg.norm(v_, axis=1, keepdims=True) for v_ in (ring(.105), ring(.001))]) * r * 1.052
        out.append(skin(loft('glint', g + c, mat, (1.0, 1.0, 1.0)), 'eye.' + sd))
        # lids: slices of a slightly larger ball; the dark rim is the lash line
        def lidmesh(name, el0, el1, bone, dark, rr, rows=5, cols=11):
            # latitude lines run from corner to corner of the eye, so the lid can roll right over the top without folding
            lam = np.linspace(-1.38, 1.38, cols); u = np.linspace(0, 1, rows); e0 = el0 * np.cos(lam * .95) ** .55 + (slant - tilt * .5) * np.sin(lam) * k
            E = e0[None] * (1 - u)[:, None] + el1 * u[:, None]; g = np.stack([np.broadcast_to(np.sin(lam), E.shape), np.cos(lam) * np.sin(E), np.cos(lam) * np.cos(E)], -1)
            q = np.full((rows, cols), rr); q[1:-1] += .0010; G = np.concatenate([g[:1] * (r * .985), g * q[..., None]])
            C_ = np.repeat(np.array([dark, dark] + [sk * .84] + [sk * .95] * (rows - 2)), cols, 0); G = G if el1 > el0 else G[:, ::-1]
            return skin(loft(name, G + c, 'srf_skin', C_, closed=False), bone)
        dk = np.array([.018, .012, .010]) if lash else sk * .45
        out.append(lidmesh('lid', lerp(1.05, -.45, lid), 2.55, 'lid.' + sd, dk, r * 1.075, 6)); out[-1]['ao'] = .35
        out.append(rim(H, k, lower))
    return out

def rim(H, k, lower):
    """Skin around one eye, from the ball out onto the face: gives a clean almond opening whatever the face mesh does behind it."""
    r, e = H.eye_r, H.eye_c; th = np.arange(18) / 18 * TAU; c, s = np.cos(th), np.sin(th); low = math.sin(-lerp(-1.05, .45, lower)); a = r * 1.03 * np.sign(c) * np.abs(c) ** .9; b = r * np.where(s > 0, .84, low) * s
    ball = lambda x, y: np.sqrt(np.maximum((r * 1.105) ** 2 - x * x - y * y, (r * .30) ** 2)) + e[2]; g = []
    for i, q in enumerate((1., 1.13, 1.48)):
        x, y = a * np.where(c < 0, 1 + (q - 1) * .24, q), b * q + (q - 1) * r * .10 * s; f = H.front(e[0] + x, e[1] + y, (0, .0012, .0004)[i]); z = ball(x, y) if i == 0 else np.maximum(f, ball(x, y) - .004) if i == 1 else f; g.append(np.stack([(e[0] + x) * k, e[1] + y, z], 1))
    g = np.array(g)[:, ::-k]; P = g + H.C; col = H.tint(P.reshape(-1, 3)); col[:18] *= np.array([.80, .60, .55]); o = skin(loft('eyerim', P[::-1], 'srf_skin', col.reshape(3, 18, 3)[::-1].reshape(-1, 3)), 'head'); o['ao'] = .5
    if sum(f.normal[1] * f.area for f in o.data.polygons) > 0: o.data.flip_normals()
    return o

def decal(name, H, line, width, mat='srf_skin', color=(.2, .05, .04), n=9, off=.0016, thick=.0, bone='head', m=2):
    """A flat strip on the face. line(t)->(x,y) relative to the head centre, width(t)-> half height, t 0..1. thick lifts the middle (brows)."""
    t = np.linspace(0, 1, n); L = np.array([line(v) for v in t], float); w = np.array([width(v) for v in t], float); T = np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.stack([-T[:, 1], T[:, 0]], 1)
    rows = np.linspace(-1, 1, m + 1); g = []
    for v in rows:
        q = L + N * (w * v)[:, None]; z = H.front(q[:, 0], q[:, 1], off) + thick * (1 - v * v) * np.minimum(1, w / max(w.max(), 1e-9)); g.append(np.stack([q[:, 0], q[:, 1], z], 1))
    g = np.array(g); a = np.cross(g[0, 1] - g[0, 0], g[1, 0] - g[0, 0]); g = g if a[2] > 0 else g[:, ::-1]
    return [skin(loft(name, g + H.C, mat, color, closed=False), bone)]

def brows(H, color='#3a2416', thick=1., arch=.5, angle=0., y=.050, length=1.):
    """Brows on bones brow.L/R. angle > 0 cross, < 0 worried. 80 tris."""
    out = []; c = rgb(color)
    for sd, k in (('L', 1), ('R', -1)):
        x0, x1 = .024, .024 + .064 * length * H.eye_gap; extra_bone('brow.' + sd, 'head', H.C + np.array([k * (x0 + x1) / 2, y, .12 * H.depth]))
        line = lambda t: (k * lerp(x0, x1, t), y + arch * .020 * math.sin(math.pi * (t * .8 + .12)) + angle * .020 * (t - .5) * 2)
        out += decal('brow', H, line, lambda t: .0068 * thick * (1 - .72 * t ** 2.2) * min(1, .55 + t * 3), 'srf_hair', c, 8, .001, .0065 * thick, 'brow.' + sd)
    return out

def mouth(H, kind='smile', w=1., teeth=True, color='#5b1f1c'):
    """kind: smile (closed line), grin (open, teeth), smirk, flat, frown, o. 60 to 130 tris."""
    y, c = H.mouth_y - .003, rgb(color); X = .040 * w; bend = {'smile': .013, 'grin': .015, 'smirk': .008, 'flat': 0, 'frown': -.010, 'o': 0}[kind]
    skew = .010 if kind == 'smirk' else 0
    if kind == 'o': return decal('mouth', H, lambda t: (lerp(-.014, .014, t), y - .004), lambda t: .015 * math.sqrt(max(0, 1 - (2 * t - 1) ** 2)) + .0004, 'srf_skin', c * .4, 9)
    line = lambda t: (lerp(-X, X, t), y + bend * ((2 * t - 1) ** 2 - .45) * 1.2 + skew * (2 * t - 1))
    if kind != 'grin': return decal('mouth', H, line, lambda t: .0028 * (1 - .75 * abs(2 * t - 1) ** 3), 'srf_skin', c, 11, .0012)
    op = lambda t: .0125 * (1 - abs(2 * t - 1) ** 2.4) + .0006
    out = decal('mouth', H, lambda t: (line(t)[0], line(t)[1] - op(t) * .55), op, 'srf_skin', c * .55, 13, .0014)
    if teeth: out += decal('teeth', H, lambda t: (line(t * .84 + .08)[0], line(t * .84 + .08)[1] + op(t * .84 + .08) * .45 - .0052), lambda t: .0046 * (1 - .5 * abs(2 * t - 1) ** 3), 'srf_plastic', (.86, .83, .76), 10, .0026)
    return out

def freckles(H, n=12, color=None, seed=3):
    rng = np.random.default_rng(seed); out = []; c = rgb(color) if color else rgb(H.skin) * np.array([.62, .42, .34])
    P, F = [], []
    for i in range(n):
        x = rng.uniform(.018, .085) * (1 if i % 2 else -1); y = -.034 + rng.normal(0, .009); r = rng.uniform(.0013, .0024); a = np.arange(5) / 5 * TAU; qx, qy = x + np.cos(a) * r, y + np.sin(a) * r
        F.append(tuple(range(len(P), len(P) + 5))); P += list(np.stack([qx, qy, H.front(qx, qy, .0011)], 1) + H.C)
    return [skin(rig.box_uv(mesh('freckles', P, F, 'srf_skin', c)), 'head')]

def hair(H, color='#5a3a22', side=-.015, back=-.105, front=.085, thick=.012, fringe=5, length=.05, part=.3, under_hat=0., mat='srf_hair', seed=1, cols=20, rows=5):
    """Short hair to go under (or without) a hat: a cap whose edge is at `front` over the forehead, `side` by the ears, `back` at the nape,
    plus `fringe` loose locks over the brow. under_hat .6 leaves out the hidden crown. Heights are relative to the head centre. About 2*cols*rows + 60 per lock."""
    c = rgb(color); b = lambda p: (front * smooth(1.45, .55, abs(p)) + side * (1 - smooth(1.45, .55, abs(p))) * smooth(2.3, 1.7, abs(p)) + back * smooth(1.7, 2.3, abs(p)))
    o = shell('hair', H, lambda v, p: thick * ((.30 + .70 * float(smooth(.68, .92, v))) if under_hat else 1.25) * (1 + .25 * math.sin(p * 9 + seed) * v) * (1 - .45 * v ** 9), b, mat, lambda P: c * (.75 + .35 * smooth(-.1, .15, P[:, 1] - H.C[1]))[:, None], cols, rows, v0=under_hat)
    rng = np.random.default_rng(seed)
    for i in range(fringe):
        x = lerp(-.075, .075, (i + .5) / fringe) * H.width; y0 = front + .012; d = (x / .075 - part) * .02; L = length * rng.uniform(.72, 1.2); pts = [(x, y0 + .012), (x + d, y0 - L * .5), (x + d * 2.2 + rng.normal(0, .004), y0 - L)]
        P = [(px, py, float(H.front(px, py, (.002, .014, .022)[j]))) for j, (px, py) in enumerate(pts)]; out = clump('lock', np.array(P) + H.C, .017, mat, c * rng.uniform(.85, 1.25), .45, 5, (0, 0, 1), 5); o.append(skin(out, 'head'))
    return o

def zip_line(ob, y0, y1, mat='srf_rubber', color='#f3ead9', w=.011, x=0., off=.005, how='torso'):
    """A raised zip or placket down the front of a finished jacket: follows every baffle."""
    V = rig.verts_of(ob); lv = V[(np.abs(V[:, 0] - x) < .05) & (V[:, 2] > 0), 1]; y = np.unique(np.round(np.sort(lv), 2)); y = y[(y >= y0) & (y <= y1)]; n = len(y); z = on_surface(ob, np.full(n, x), y); g = np.stack([np.stack([np.full(n, x + a * w), y, z + off * b - .004], 1) for a, b in ((-1.1, 0), (-.7, 1.9), (.7, 1.9), (1.1, 0))]); o = loft('zip', g, mat, rgb(color), closed=False)
    f = o.data.polygons[len(o.data.polygons) // 2]
    if rig.to_game(np.array(f.normal))[2] < 0: o.data.flip_normals()
    return [skin(o, how)]

def shell(name, H, off, brim, mat, color=(1, 1, 1), cols=24, rows=9, top=None, bulge=None, inner=True, bone='head', v0=0.):
    """A cap that hugs the skull: from the crown down to brim(phi) (height relative to the head centre; phi 0 = front, + = left).
    off: thickness, number or f(v 0 crown..1 brim, phi). top(v, phi)-> extra lift (metres up). bulge(v, phi) multiplies. ~2*cols*rows tris."""
    ph = np.arange(cols) / cols * TAU - math.pi; v = np.linspace(v0, 1, rows); b = np.array([brim(p) for p in ph]); P = np.zeros((rows, cols, 3))
    lo = np.full(cols, 0.); hi = np.full(cols, math.pi * .98)          # find the polar angle where the shell crosses the brim height
    f = lambda la: H.cast(np.stack([np.sin(la) * np.sin(ph), np.cos(la), np.sin(la) * np.cos(ph)], -1), 0.)
    for _ in range(18): mid = (lo + hi) / 2; up = f(mid)[:, 1] > b; lo = np.where(up, mid, lo); hi = np.where(up, hi, mid)
    for i, q in enumerate(v):
        la = np.maximum(lo * q, .03); d = np.stack([np.sin(la) * np.sin(ph), np.cos(la), np.sin(la) * np.cos(ph)], -1); o = np.array([off(q, p) if callable(off) else off for p in ph])
        p = H.cast(d, 0.); n = p / np.linalg.norm(p, axis=1, keepdims=True); m = 1 if bulge is None else np.array([bulge(q, a) for a in ph])
        P[i] = p + n * (o * m)[:, None]
        if top is not None: P[i, :, 1] += np.array([top(q, a) for a in ph])
    if inner:
        e = P[-1] - (P[-1] - [0, 0, 0]) * np.array([.09, 0, .09]); P = np.concatenate([P, e[None]])
    return [skin(loft(name, P + H.C, mat, color, cap=(v0 == 0, False)), bone)]

# ------------------------------------------------------------------ hats
def beanie(H, mat='team', color=(1, 1, 1), cuff_mat=None, cuff_color=None, brim=.062, tall=.045, pom='#ffffff', pom_mat='srf_fur', pom_r=.048, back_drop=.035):
    """Knitted hat with a rolled cuff and a wobbling pom-pom (bone jig_pom). About 1150 tris; pom=None drops it."""
    b = lambda p: brim - back_drop * (1 - math.cos(p)) / 2 - .012 * abs(math.sin(p))
    base = np.array(rgb(color)); cc = rgb(cuff_color) if cuff_color is not None else base
    out = shell('beanie', H, lambda v, p: .016 + .006 * math.sin(v * 3.1), b, mat, lambda P: base * (1 - .16 * smooth(.10, .02, P[:, 1] - H.C[1]))[:, None], 22, 8, lambda v, p: tall * (1 - v) ** 1.6 * (1 if v < .9 else 1), lambda v, p: 1 + .22 * math.sin(p * 6 + v * 3) * v * (1 - v) * 2)
    ph = np.arange(24) / 24 * TAU; h = np.array([b(p) for p in ph]); d = np.stack([np.sin(ph), np.zeros(24), np.cos(ph)], 1)
    rim = np.zeros((24, 3)); lo = np.zeros(24); hi = np.full(24, math.pi * .98)
    f = lambda la: H.cast(np.stack([np.sin(la) * np.sin(ph), np.cos(la), np.sin(la) * np.cos(ph)], -1), 0.)
    for _ in range(18): mid = (lo + hi) / 2; up = f(mid)[:, 1] > h; lo = np.where(up, mid, lo); hi = np.where(up, hi, mid)
    rim = f(lo); R = []
    for a in np.linspace(0, TAU, 8)[:-1]:                               # flattened roll, ribbed
        rib = 1 + .10 * np.cos(ph * 12); R.append(H.C + rim + d * (.015 + .0135 * math.cos(a) * rib)[:, None] + np.array([0, 1, 0]) * (.006 + .029 * math.sin(a)))
    R = np.array(R + [R[0]]); out.append(skin(loft('cuff', np.transpose(R, (1, 0, 2))[np.r_[0:24, 0]], cuff_mat or mat, lambda P: cc * np.ones((len(P), 3)), closed=False), 'head'))
    _outward(out[-1], H.C + [0, .06, 0], ring=True)
    if pom:
        at = H.C + np.array([0, .173 * H.height + tall + pom_r * .72, -.018]); extra_bone('jig_pom', 'head', at - [0, pom_r * .8, 0], 1.1); pc = rgb(pom)
        out.append(skin(blob('pom', at, pom_r, pom_mat, lambda P: pc * (.80 + .2 * smooth(-1, 1, (P[:, 1] - at[1]) / pom_r))[:, None], 12, 8, lambda n: 1 + .10 * np.sin(n[:, 0] * 11 + n[:, 1] * 7) * np.sin(n[:, 2] * 12 + 1) ), 'jig_pom'))
    return out

def _outward(ob, center, ring=False):
    """Flip a part whose faces look at `center`. ring: it is a doughnut round center, so test only its outer half."""
    me = ob.data; s = 0.; c0 = np.asarray(center); P = rig.verts_of(ob); rad = np.median(np.linalg.norm((P - c0)[:, [0, 2]], axis=1))
    for f in me.polygons:
        c = rig.to_game(np.array(f.center)) - c0; k = np.linalg.norm(c[[0, 2]])
        if ring and k < rad: continue
        n = rig.to_game(np.array(f.normal)); s += (n[0] * c[0] + n[2] * c[2] if ring else n @ c) * f.area
    if s < 0: me.flip_normals()
    return ob

def pom(at, r, bone_name, parent='head', color='#ffffff', mat='srf_fur', stiff=1.):
    extra_bone(bone_name, parent, np.asarray(at) - [0, r * .8, 0], stiff); return [skin(blob('pom', at, r, mat, rgb(color), 12, 8, lambda n: 1 + .10 * np.sin(n[:, 0] * 11 + n[:, 1] * 7) * np.sin(n[:, 2] * 12 + 1)), bone_name)]

def goggles(H, frame_mat='srf_rubber', frame='#17191d', lens='#ff9a3c', up=0., strap_color='#30343c', on_hat=False):
    """Ski goggles over the eyes (up=0) or pushed up on the forehead (up=.075). About 420 tris."""
    out = []; y0 = .008 + up; S = 28; th = np.arange(S) / S * TAU; x = .098 * H.width * np.sign(np.cos(th)) * np.abs(np.cos(th)) ** .62; y = y0 + .043 * np.sign(np.sin(th)) * np.abs(np.sin(th)) ** .75; notch = np.exp(-((x / .018) ** 2)) * (np.sin(th) < 0) * .017; y = y + notch
    lift = .020 if on_hat else 0; z = H.front(x * .96, y, .003 + lift); bow = .034 - .9 * x * x; zz = np.maximum(z, z.max() * .35) ; fc = rgb(frame)
    def ring(k, dz): return np.stack([x * k, y0 + (y - y0) * k, zz + bow * .55 + dz], 1)
    base = np.stack([x * 1.0, y, z - .012], 1); P = np.array([base, ring(1.03, -.004), ring(1.04, .008), ring(.94, .013), ring(.90, .008)]); out.append(skin(loft('goggles', P + H.C, frame_mat, fc), 'head'))
    L = np.array([ring(.905, .0085), ring(.6, .0155), ring(.25, .0185)]); lc = rgb(lens)
    out.append(skin(loft('lens', L + H.C, 'srf_plastic', lambda Q: lc * (.55 + .75 * smooth(-.04, .045, Q[:, 1] - H.C[1] - y0 + Q[:, 0] * .25))[:, None], cap=(False, True)), 'head'))
    a = np.linspace(.95, TAU - .95, 17); d = np.stack([np.sin(a), np.zeros(17), np.cos(a)], 1); pts = []
    for q in (-.016, .016): p = H.cast(np.concatenate([d[:, :1], np.full((17, 1), 0.) , d[:, 2:]], 1), .004 + lift, origin=(0, y0 + q, 0)); pts.append(p)
    st = loft('strap', np.array(pts) + H.C, 'srf_cloth', rgb(strap_color), closed=False); _outward(st, H.C); out.append(skin(st, 'head')); return out

# ------------------------------------------------------------------ clothes
def baffles(edges, puff, per=4):
    """Ring positions and swell for quilted channels between `edges`. Returns (positions, swell 0..puff)."""
    s, h = [], []; prof = {4: (0, .2, .5, .8), 3: (0, .3, .7), 2: (0, .5)}[per]
    for a, b in zip(edges[:-1], edges[1:]):
        for t in prof: s.append(lerp(a, b, t)); h.append(puff * (1 - abs(2 * t - 1) ** 2.4))
    return np.array(s + [edges[-1]]), np.array(h + [0.])

CHANNEL = .13       # the painted puffer tile has a seam every 13 cm of height (of |x| on sleeves): put quilting edges on multiples of it
def channels(a, b): k0, k1 = math.floor(a / CHANNEL + .35) + 1, math.ceil(b / CHANNEL - .35); return np.array([a] + [k * CHANNEL for k in range(k0, k1)] + [b])
KID = [(.600, .060), (.622, .125), (.67, .186), (.76, .224), (.90, .238), (1.02, .232), (1.14, .212), (1.24, .190), (1.32, .158), (1.375, .118), (1.42, .096)]
ADULT = [(.735, .214), (.80, .210), (.90, .190), (1.02, .172), (1.14, .186), (1.24, .192), (1.31, .172), (1.355, .130), (1.385, .100), (1.42, .086)]
def torso(profile=ADULT, edges=None, puff=.014, belly=.0, depth=.80, mat='team', color=(1, 1, 1), segs=28, per=4, back=1., hem=.45, wrinkle=.12, cap=(False, False), z0=0., name='torso', grow=0.):
    """Jacket or coat body, hem to collar. profile [(y, half width)], edges: heights of the quilting seams (None: 6 plain rings with soft
    folds, e.g. for wool). belly: metres of tummy. ~2*segs*rings tris."""
    ys = [p[0] for p in profile]
    if edges is None: y = np.linspace(ys[0], ys[-1], 15); h = puff * .5 * np.sin(np.linspace(0, 9, 15))
    else: y, h = baffles(edges, puff, per)
    rx = curve(profile, y) + grow; th = np.arange(segs) / segs * TAU; c, s = np.cos(th), np.sin(th); R = []
    for i, yy in enumerate(y):
        n = wobble(th * 2, np.full(segs, i // per * 1.9), seed=.7) * wrinkle; f = belly * math.exp(-((yy - .98) / .15) ** 2); p = 2.35; k = (np.abs(c) ** p + np.abs(s) ** p) ** (-1 / p)
        sw = h[i] * (1 + n * 2); X = (rx[i] * k + sw) * c; Z = (rx[i] * depth * k + sw + np.where(s > 0, f, 0)) * s * np.where(s > 0, 1, back)
        R.append(np.stack([X, np.full(segs, yy) + n * h[i] * .4, Z + z0 - .004], 1))
    return [skin(loft(name, np.array(R), mat, _shade(color, y, h, puff, per), cap=cap), 'torso', hem)]

def _shade(color, s, h, puff, per):
    """Quilt channels each get their own faint tone and darker seams."""
    if callable(color): return color
    b = rgb(color)
    def f(P): return np.ones((len(P), 3)) * b
    return f

def sleeves(r=(.036, .080, .072, .056), edges=None, puff=.010, mat='team', color=(1, 1, 1), segs=16, per=4, start=.085, end=.672, seed=0., drop=.012):
    """Both sleeves. r: radius at shoulder, upper arm, forearm, wrist. ~1000 tris a pair at the defaults."""
    out = []; edges = edges if edges is not None else channels(start, end); s, h = baffles(edges, puff, per); L = end - start
    rr = curve([(start, r[0]), (start + .065, r[1] * .70), (start + .155, r[1]), (start + L * .74, r[2]), (end, r[3])], s); y = 1.33 - drop * 2 * smooth(.27, .09, s)
    for sd, k in (('L', 1), ('R', -1)):
        path = np.stack([s * k, y, 0 * s], 1); th = np.arange(segs) / segs * TAU
        R = tube_rings(path, 1., 1., segs, (0, 1, 0)); C = path[:, None]; n = wobble(np.repeat(np.arange(len(s))[:, None] // per * 1.7, segs, 1), np.tile(th * 2, (len(s), 1)), seed=seed + k)
        # sleeves hang: a touch deeper below than above, and the cloth crowds on the inside of the elbow
        R = C + (R - C) * (rr[:, None] + h[:, None] * (1 + .35 * n))[..., None] * np.array([1, 1.0, .96])
        up = R[..., 1] > y[:, None]; f = lerp(.66, 1, smooth(.13, .33, s))[:, None]; R[..., 1] = np.where(up, y[:, None] + (R[..., 1] - y[:, None]) * f, R[..., 1]); out.append(skin(loft('sleeve.' + sd, R, mat, color), 'arm'))
    return out

def legs(r=(.084, .100, .090, .080), edges=None, puff=.009, mat='team', color=(1, 1, 1), segs=16, per=4, top=.88, bottom=.27, x=.100, seed=2., knee=.008):
    """Two trouser legs, top hidden inside the jacket (keep x + r[0] under the jacket half width). bottom: a little below the top of the boots. r: at the hip, mid thigh, calf, ankle. ~1100 tris a pair."""
    out = []; edges = edges if edges is not None else channels(bottom, top)[::-1]; y, h = baffles(edges, puff, per); L = top - bottom
    rr = curve([(-top, r[0]), (-(top - L * .28), r[1]), (-(top - L * .74), r[2]), (-bottom, r[3])], -y)
    for sd, k in (('L', 1), ('R', -1)):
        cx = x + .008 * smooth(.8, .4, y); path = np.stack([cx * k, y, knee * np.exp(-((y - .46) / .08) ** 2) - .003], 1); th = np.arange(segs) / segs * TAU
        n = wobble(np.repeat(np.arange(len(y))[:, None] // per * 2.3, segs, 1), np.tile(th * 2, (len(y), 1)), seed=seed + k); C = path[:, None]
        R = tube_rings(path, 1., 1., segs, (0, 0, 1)); R = C + (R - C) * (rr[:, None] + h[:, None] * (1 + .35 * n))[..., None]; o = skin(loft('leg.' + sd, R, mat, color), 'leg.' + sd); out.append(o)
    return out

def boots(mat='srf_rubber', color='#3a3f49', sole='#15161a', top=.305, shaft=1., long=1., wide=1., trim='#e8e2d6', trim_mat='srf_fur', lace=None, toe_cap=None, segs=16):
    """Chunky snow boots, about 1050 tris a pair. trim=None drops the fur collar."""
    out = []; bc = rgb(color); ys = np.array([.022, .040, .065, .088, .108, .126, .146, .175, .215, .260, top])
    ys = np.append(ys[:-1][ys[:-1] < top - .012], top)
    zf = curve([(.02, .196), (.04, .207), (.065, .208), (.09, .192), (.108, .166), (.126, .132), (.146, .108), (.175, .094), (.22, .091), (.31, .098 )], ys); zb = curve([(.02, .080), (.05, .087), (.10, .083), (.15, .081), (.22, .086), (.31, .096)], ys)
    w = curve([(.02, .060), (.05, .067), (.09, .066), (.12, .067), (.16, .073), (.22, .082), (.31, .093)], ys); sh = smooth(.10, .18, ys); zf = zf * lerp(long, shaft, sh); zb = zb * lerp(1, shaft, sh); w = w * lerp(wide, shaft, sh)
    th = np.arange(segs) / segs * TAU
    def outline(zf, zb, w, y, x, boxy):
        c, s = np.cos(th), np.sin(th); p = boxy; k = (np.abs(c) ** p + np.abs(s) ** p) ** (-1 / p); mz, hz = (zf - zb) / 2, (zf + zb) / 2; waist = 1 - .13 * np.exp(-((s * k * hz + mz - .02) / .045) ** 2) * (hz > .12)
        return np.stack([x + w * c * k * waist, np.full(segs, y), mz + hz * s * k], 1)
    for sd, kx in (('L', 1), ('R', -1)):
        x = .112 * kx; R = np.array([outline(zf[i], zb[i], w[i], ys[i], x, 2.5 - .5 * sh[i]) for i in range(len(ys))])
        col = lambda P: bc * (.72 + .28 * smooth(.02, .12, P[:, 1]))[:, None] * np.where((P[:, 2] > .135)[:, None] & (toe_cap is not None), rgb(toe_cap or '#ffffff') / np.maximum(bc, 1e-3), 1)
        out.append(skin(loft('boot.' + sd, R, mat, col), 'boot.' + sd)); s0 = np.array([outline(zf[1] + a, zb[1] + a, w[1] + a, y, x, 2.6) for y, a in ((0., -.006), (.004, .007), (.028, .008), (.036, .002))])
        out.append(skin(loft('sole.' + sd, s0, 'srf_rubber', rgb(sole), cap=(True, False)), 'boot.' + sd))
        if lace:
            for j, yy in enumerate((.132, .160, .190)):
                zz = curve(list(zip(ys, zf)), yy) + .004; a = np.linspace(-1, 1, 6); p = np.stack([x + a * .036, yy + .010 * a * (1 if j % 2 else -1), zz - .30 * (a * .036) ** 2 * 30 - .002], 1); out.append(skin(tube('lace', p, .0052, None, 5, 'srf_rope', rgb(lace), cap=(False, False)), 'boot.' + sd))
        if trim:
            ct = np.array([outline(zf[-1], zb[-1], w[-1], top, x, 2.)[:, [0, 2]]]).squeeze(); ce = ct.mean(0); R = []
            for a in np.linspace(0, TAU, 6)[:-1]:
                rad = 1 + (.012 + .020 * math.cos(a) * (1 + .22 * np.sin(np.arange(segs) * 2.4))) / .095; q = ce + (ct - ce) * np.reshape(rad, (-1, 1)); R.append(np.stack([q[:, 0], np.full(segs, top + .022 * math.sin(a) + .004 * math.sin(a * 2)), q[:, 1]], 1))
            R = np.array(R + [R[0]]); o = loft('bootfur', np.transpose(R, (1, 0, 2))[np.r_[0:segs, 0]], trim_mat, rgb(trim), closed=False); _fix_ring(o, np.array([ce[0], top, ce[1]])); out.append(skin(o, 'shin.' + sd))
    return out

def _fix_ring(ob, c):
    """Outward faces for a doughnut lying round a vertical axis through c."""
    P = rig.verts_of(ob); r = np.linalg.norm((P - c)[:, [0, 2]], axis=1); m = (r.min() + r.max()) / 2; s = 0.
    for f in ob.data.polygons:
        q = rig.to_game(np.array(f.center)) - c; n = rig.to_game(np.array(f.normal)); k = math.hypot(q[0], q[2]); s += f.area * ((q[0] * n[0] + q[2] * n[2]) / max(k, 1e-6) * (k - m) + n[1] * q[1])
    if s < 0: ob.data.flip_normals()
    return ob

def fur_ring(name, center, rx, rz, r, mat='srf_fur', color='#efe9dc', segs=20, tilt=0., how='neck', lump=.2, sides=7):
    """A fur trim, collar or snow-boot cuff: a lumpy doughnut round a vertical axis. 2*segs*sides tris."""
    th = np.arange(segs) / segs * TAU; R = []; c = np.asarray(center, float)
    for a in np.linspace(0, TAU, sides + 1)[:-1]:
        q = r * (1 + lump * np.sin(np.arange(segs) * 2.4 + a * 2)); d = np.stack([np.sin(th), np.zeros(segs), np.cos(th)], 1); p = d * np.array([rx, 0, rz]) + d * (q * math.cos(a))[:, None]; p[:, 1] = q * math.sin(a) + tilt * np.cos(th); R.append(p)
    R = np.array(R + [R[0]]); o = loft(name, np.transpose(R, (1, 0, 2))[np.r_[0:segs, 0]] + c, mat, rgb(color), closed=False); return [skin(_fix_ring(o, c), how)]

def mittens(mat='team2', color=(1, 1, 1), size=1., cuff_mat='srf_knit', cuff='#e9e2d4', cuff_r=.060, palm=None, cuff_len=.055):
    """Mittens with a thumb, gently curled so a snowball sits in the palm (hand-local about (.085,-.060,.010)). ~900 tris a pair."""
    out = []; bc = rgb(color)
    for sd, k in (('L', 1), ('R', -1)):
        t = np.array([0, .10, .26, .44, .62, .78, .90, .97, 1.]); x = .672 + t * .176 * size; w = np.array([.036, .042, .050, .054, .053, .047, .035, .021, .004]) * size; h = np.array([.034, .036, .039, .039, .036, .032, .025, .016, .003]) * size
        y = 1.33 - .040 * t ** 2.2; path = np.stack([x * k, y, .002 + 0 * x], 1)
        col = (lambda P: np.where((P[:, 1] < 1.325 - .04 * ((np.abs(P[:, 0]) - .672) / .176) ** 2 - .012)[:, None], rgb(palm), bc)) if palm else bc
        out.append(skin(tube('mitten.' + sd, path, w, h, 12, mat, col, (0, 1, 0), 2.3, cap=(False, True)), 'hand.' + sd))
        a = np.array([(.712, -.004, .026), (.728, -.008, .052), (.750, -.013, .070), (.770, -.018, .080), (.780, -.0205, .0835)]); p = np.stack([k * (.672 + (a[:, 0] - .672) * size), 1.33 + a[:, 1] * size, a[:, 2] * size], 1)
        out.append(skin(tube('thumb.' + sd, p, np.array([.021, .024, .0235, .017, .004]) * size, np.array([.020, .022, .022, .016, .004]) * size, 9, mat, bc, (0, 1, 0), cap=(False, True)), 'hand.' + sd))
        if cuff:
            q = np.linspace(0, 1, 5); cx = .702 - cuff_len + q * cuff_len; cr = cuff_r * np.array([.84, 1.0, 1.02, .95, .72]); c = tube('mcuff.' + sd, np.stack([cx * k, 0 * q + 1.33, 0 * q], 1), cr, None, 12, cuff_mat, rgb(cuff), cap=(False, False)); out.append(skin(c, 'hand.' + sd))
    return out

def scarf(mat='team2', color=(1, 1, 1), stripe=None, r=.032, y=1.405, rx=.090, rz=.086, tail=.27, side=1, tails=1, fringe=True, stiff=.7, front=.165):
    """A fat wrapped scarf with a hanging end on two wobbling bones. About 900 tris."""
    out = []; S = 22; th = np.linspace(0, TAU * 1.0, S + 1); bc = rgb(color); sc = rgb(stripe) if stripe is not None else bc
    def col(P):
        a = np.arctan2(P[:, 0], P[:, 2]); return np.where((np.sin(a * 7) > .45)[:, None], sc, bc)
    for j, (dy, dr, tilt) in enumerate(((0, .0, .010), (.036, -.010, -.010))):
        R = []
        for a in np.linspace(0, TAU, 8)[:-1]:
            fold = 1 + .10 * np.sin(th * 5 + j * 2 + a); q = r * fold; d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); p = d * np.array([rx + dr, 0, rz + dr]) + d * (q * math.cos(a))[:, None]; p[:, 1] = y + dy + q * .84 * math.sin(a) + tilt * np.sin(th + j) - .012 * np.cos(th); R.append(p)
        R = np.array(R + [R[0]]); o = loft('scarf', np.transpose(R, (1, 0, 2)), mat, col, closed=False); out.append(skin(_fix_ring(o, np.array([0, y + dy, 0])), 'neck'))
    for n in range(tails):
        k = side * (1 if n == 0 else -1); T = tail * (1 if n == 0 else .72); nm = f'jig_scarf{"" if n == 0 else "b"}'; x0 = .046 * k + (.035 * k if tails > 1 else 0)
        z = lambda yy: curve([(0, front - .040), (.07, front + .006), (.16, front + .020), (.30, front + .026)], yy)
        s = np.linspace(0, 1, 9); py = y + .008 - s * T; path = np.stack([x0 + .016 * k * s, py, z(s * T)], 1)
        extra_bone(nm + '1', 'chest', path[2], stiff, .8); extra_bone(nm + '2', nm + '1', path[5], stiff * .8, .8)
        cc = lambda P, T=T: np.where(((np.floor((y - P[:, 1]) / .034) % 3) == 2)[:, None], sc, bc)
        o = tube('scarftail', path, np.array([.034, .040, .042, .043, .044, .045, .046, .047, .046]), .0125, 10, mat, cc, (0, 0, 1), 3., cap=(True, True)); out.append(rig.skin_chain(o, [nm + '1', nm + '2'], path[-1], 'chest'))
        if fringe:
            for q in np.linspace(-.034, .034, 5):
                e = path[-1]; o = tube('fringe', np.array([[e[0] + q, e[1] + .004, e[2]], [e[0] + q * 1.05, e[1] - .018, e[2] + .002], [e[0] + q * 1.12, e[1] - .038, e[2]]]), [.0068, .0080, .003], None, 4, mat, sc, (0, 0, 1), cap=(False, True)); out.append(skin(o, nm + '2'))
    return out

def strap(name, pts, w, t, mat, color, how, up=(0, 0, 1), n=10, segs=8):
    """A flat belt / strap through points."""
    pts = np.asarray(pts, float); u = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, n); path = np.stack([curve(list(zip(u, pts[:, i])), T) for i in range(3)], 1); return [skin(tube(name, path, w, t, segs, mat, rgb(color) if isinstance(color, str) else color, up, 4.), how)]

def on_surface(ob, x, y, front=True, off=0.):
    """z of a finished part at (x, y): for laying zips, pockets and badges on a jacket. Arrays welcome."""
    from mathutils import Vector
    x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); out = np.zeros(x.shape); s = 1 if front else -1
    for i in np.ndindex(x.shape):
        hit, loc, *_ = ob.ray_cast(Vector((x[i], -s * 1., y[i])), Vector((0, s, 0))); out[i] = (-loc.y if hit else 0) + s * off
    return out

def patch(ob, name, x, y, w, h, mat, color, thick=.008, front=True, how='torso', nx=5, ny=5, round_=.3, back=.008):
    """A cushion laid on a finished part, e.g. a pocket, a badge or a knee pad. 2*(nx*ny)+edges tris."""
    a = np.linspace(-1, 1, nx); b = np.linspace(-1, 1, ny); A, B = np.meshgrid(a, b); k = 1 - round_ * .30 * (A ** 2) * (B ** 2); X, Y = x + w * A * k, y + h * B * k
    edge = np.maximum(np.abs(A), np.abs(B)); z = on_surface(ob, X, Y, front); s = 1 if front else -1; Z = z + s * np.where(edge > .99, -back, thick); G = np.stack([X, Y, Z], -1); G = G if front else G[:, ::-1]
    return [skin(loft(name, G, mat, rgb(color) if isinstance(color, str) else color, closed=False), how)]
