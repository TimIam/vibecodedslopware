"""Stuck Fast props, part 2: the ship's rig, frozen sail, tent, dog sledge, barrels, low ridge, penguin, gramophone, iceberg.
Every prop is one function; tools/art/props/<name>.py calls it. Build: node tools/art/make.mjs <name> --mood moonlit
Blender axes: Z up, front -Y (the game's +Z)."""
from kit import *
import kit
from mathutils.geometry import tessellate_polygon

V3 = lambda *a: Vector(a)
X, Y, Z = V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1)
WHITE = '#ffffff'; RIME = lin('#e9f3ff'); CANVAS = '#ecdcb6'; ROPE = '#b48a55'
ICE_DEEP, ICE_MID, ICE_RIM = '#1f8fbb', '#7fd0e6', '#f2fcff'
CV, WD, SN, IC = 'srfw_canvas', 'srf_wood', 'srfw_snow', 'srfw_ice'
PLAIN = dict(wear=0, dirt=0, vary=0)


class Prop(kit.Prop):
    def mesh(self, *a, snow=False, **kw):       # the kit leaves hand-made snow flat shaded; soft snow must not be
        ob = super().mesh(*a, snow=snow, **kw)
        if snow: ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons)); ob.data.set_sharp_from_angle(angle=math.radians(kw.get('smooth', 75)))
        return ob


# ================================================================ tools
def orient(ob):
    """Closed shapes: every face looks outward."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); return ob


def sag(a, b, s=0.0, n=6):
    """Points from a to b hanging s metres low in the middle."""
    a, b = Vector(a), Vector(b); return [a.lerp(b, i / n) - Z * (s * 4 * (i / n) * (1 - i / n)) for i in range(n + 1)]


def curve(P, k=3):
    """A smooth line through the points, k steps between two of them."""
    P = [Vector(q) for q in P]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; o = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for j in range(k): t = j / k; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return o + [P[-2]]


def line(p, pts, r=.035, color=ROPE, rime=.9, mat=CV, taper=1.0, ao=.4):
    """A rope with four sides, one edge up; that edge is white with rime. Lying ropes wear more of it than hanging ones."""
    pts = [Vector(q) for q in pts]; n = len(pts); V, F, C = [], [], []; c = lin(color); a0 = None
    for i, q in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        up = Z - t * t.z
        if up.length < .12: up = (X - t * t.x)
        up.normalize(); sd = t.cross(up); k = rime * (.35 + .65 * math.sqrt(max(0, 1 - t.z * t.z))); rr = r * (1 + (taper - 1) * i / (n - 1))
        V += [q + up * rr * 1.15, q + sd * rr, q - up * rr, q - sd * rr]
        C += [c + (RIME - c) * k, c + (RIME - c) * k * .18, c * .7, c + (RIME - c) * k * .18]
    for i in range(n - 1):
        for k in range(4):
            F.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k))
    F += [(3, 2, 1, 0), tuple(4 * n - 4 + k for k in range(4))]
    return orient(p.mesh(V, F, mat, WHITE, tint=C, smooth=100, ao=ao, uv=None, **PLAIN))


def ring(p, at, axis, r, t=.02, n=8, color=ROPE, mat=CV, sq=1.0, seg=4, a0=0, a1=360, **kw):
    """A loop of rope or a hoop round `axis`."""
    axis = Vector(axis).normalized(); u = axis.cross(Z if abs(axis.z) < .9 else X).normalized(); w = axis.cross(u); full = a1 - a0 >= 360
    P = [Vector(at) + u * r * math.cos(math.radians(a0 + (a1 - a0) * i / n)) + w * r * sq * math.sin(math.radians(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    return p.tube(P, t, mat, color, seg=seg, caps=not full, smooth=80, **{**PLAIN, **kw})


def loaf(p, pts, w, h, seg=5, seed=0.0, lumpy=.25, ends=True):
    """A long loaf of snow lying along pts (its flat underside): w = half width, h = height, numbers or one per point."""
    pts = [Vector(q) for q in pts]; n = len(pts); w = [w] * n if isinstance(w, (int, float)) else w; h = [h] * n if isinstance(h, (int, float)) else h; V, F = [], []
    for i, q in enumerate(pts):
        t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]; t.normalize(); sd = t.cross(Z)
        sd = sd.normalized() if sd.length > .05 else X; up = sd.cross(t).normalized(); up = up if up.z > 0 else -up
        e = (.45 if i in (0, n - 1) else 1) if ends else 1; k = 1 + lumpy * nz(q, 1.3, seed + p.seed) * 1.6; m = 1 + lumpy * nz(q, 2.1, seed + 9)
        for j in range(seg + 1):
            a = math.pi * (-.10 + 1.2 * j / seg); s_ = math.sin(a)
            V.append(q + sd * (math.cos(a) * w[i] * e * k) + up * ((s_ if s_ > 0 else s_ * .8) * h[i] * e * m))
    s = seg + 1
    for i in range(n - 1):
        for j in range(seg):
            F.append((i * s + j, i * s + j + 1, (i + 1) * s + j + 1, (i + 1) * s + j))
        F.append((i * s + seg, i * s, (i + 1) * s, (i + 1) * s + seg))
    F += [tuple(range(s))[::-1], tuple((n - 1) * s + j for j in range(s))]
    return orient(p.mesh(V, F, SN, SNOW_TOP, snow=True))


def sheet(p, nu, nv, fn, mat, color, tint=None, closed=False, flip=False, **kw):
    """A cloth: fn(u, v) -> point, u and v in 0..1. Faces look along du x dv."""
    V = [Vector(fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]; s = nu + 1
    F = [(j * s + i, j * s + i + 1, (j + 1) * s + i + 1, (j + 1) * s + i) for j in range(nv) for i in range(nu)]
    if flip: F = [f[::-1] for f in F]
    C = [tint(i / nu, j / nv, V[j * s + i]) for j in range(nv + 1) for i in range(nu + 1)] if tint else None
    kw.setdefault('smooth', 75)
    return p.mesh(V, F, mat, color, tint=C, **kw)


def poly(p, pts, fn, mat, color, tint=None, flip=False, **kw):
    """A flat cut-out laid on a surface: pts (a, b) any simple outline, fn(a, b) -> point on the surface."""
    V = [Vector(fn(a, b)) for a, b in pts]; T = tessellate_polygon([[V3(a, b, 0) for a, b in pts]]); F = []
    for t in T:
        (a, b), (c, d), (e, f) = (pts[i] for i in t); F.append(tuple(t) if (c - a) * (f - b) - (d - b) * (e - a) > 0 else tuple(t)[::-1])
    if flip: F = [f[::-1] for f in F]
    kw = {**PLAIN, 'ao': .3, 'smooth': 80, **kw}
    return p.mesh(V, F, mat, color, tint=[tint(a, b) for a, b in pts] if tint else None, **kw)


def circle(r, n=8, a0=0.0, e=1.0, c=(0, 0)):
    return [(c[0] + r * math.cos(a0 + 2 * math.pi * i / n), c[1] + r * e * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def spikes(p, at, r, n, L, axis=(0, 0, 1), color='#f3d6a0', lean=.35, mat=WD, w=.34):
    """Fresh splinters: a crown of long thin wedges round a broken end."""
    at = Vector(at); ax = Vector(axis).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u); q = p.rnd; out = []
    for i in range(n):
        a = 2 * math.pi * i / n + q.uniform(-.2, .2); d = u * math.cos(a) + v * math.sin(a); s = ax.cross(d); l = L * q.uniform(.4, 1); b = at + d * r * q.uniform(.55, .95); ww = r * w * q.uniform(.8, 1.2)
        tip = b + ax * l + d * l * lean * q.uniform(.2, 1); lo = -ax * .06
        V = [b - s * ww + lo, b + s * ww + lo, b - d * ww * .9 + lo, tip, b + (tip - b) * .55 - s * ww * .75, b + (tip - b) * .55 + s * ww * .55]
        F = [(0, 1, 5, 4), (4, 5, 3), (1, 2, 5), (2, 3, 5), (2, 0, 4), (2, 4, 3)]; k = lin(color)
        out.append(orient(p.mesh(V, F, mat, WHITE, tint=[k * .55, k * .55, k * .4, k * 1.1, k, k], uv=[(0, 0), (.3, 0), (.3, .06), (0, .06)][:4] + [(0, 0), (.3, 0), (.3, .05)] * 5, smooth=25, **PLAIN)))
    return out


def icicle(p, at, L, r=.03, mat=IC, color='#bfe6f6', seg=4):
    at = Vector(at); j = p.rnd.uniform
    return p.tube([at + Z * .02, at - V3(j(-.02, .02), j(-.02, .02), .4) * L, at - V3(j(-.05, .05), j(-.05, .05), 1) * L], [r, r * .6, .002], mat, color, seg=seg, caps=False, smooth=90, ao=.3, **PLAIN)


def lantern(p, at, s=1.0, glow='glow_ffb45a', color='#4a3f3a', seg=6, hook=True):
    """at = the hook. Six lit panes between a cap and a base."""
    at = Vector(at); o = []
    o.append(p.lathe([(.10 * s, -.42 * s), (.115 * s, -.30 * s), (.115 * s, -.18 * s), (.085 * s, -.10 * s)], glow, WHITE, at=at, seg=seg, smooth=50))
    o.append(p.lathe([(.001, -.47 * s), (.135 * s, -.47 * s), (.135 * s, -.42 * s), (.09 * s, -.40 * s)], WD, color, at=at, seg=seg, smooth=30, **PLAIN))
    o.append(p.lathe([(.15 * s, -.13 * s), (.155 * s, -.10 * s), (.05 * s, .0), (.001, .02 * s)], WD, color, at=at, seg=seg, smooth=30, **PLAIN))
    for i in range(3):
        a = 2 * math.pi * i / 3 + .5; q = V3(math.cos(a), math.sin(a), 0) * .125 * s; o.append(p.tube([at + q - Z * .43 * s, at + q * .95 - Z * .11 * s], .012 * s, WD, color, seg=3, caps=False, **PLAIN))
    o.append(p.lathe([(.14 * s, -.095 * s), (.12 * s, -.03 * s), (.05 * s, .035 * s), (.001, .045 * s)], SN, SNOW_TOP, at=at, seg=seg, snow=1, smooth=180, **PLAIN))
    return o


# ================================================================ the rig
def sf_ship_rig():
    p = Prop('sf_ship_rig', kind='hero', seed=3); r = p.rnd; c12, s12 = math.cos(math.radians(12)), math.sin(math.radians(12))
    def S(x, h, z):             # ship's own space (athwart, up, towards the bow) -> Blender, leaning with her
        return V3(x * c12 - h * s12, -z, x * s12 + h * c12)
    UP = (S(0, 1, 0) - S(0, 0, 0)).normalized(); AT = (S(1, 0, 0) - S(0, 0, 0)).normalized()
    G = lambda x, y, z: V3(x, -z, y)
    OAK = '#b9753f'

    def plaster(q, n, c):       # rime driven on by the wind off the ice: thick on the arena side
        k = float(sm(.15, .85, n[0] * .8 + n[2] * .55 + .45 * nz(q, .9, 3) + .25 * nz(q, 3.1, 8))); return c + (RIME * .95 - c) * k * .85

    def spar(P, R, seg=8, col=OAK, **kw):
        o = p.tube(P, R, WD, col, seg=seg, smooth=60, wear=0, dirt=0, vary=.06, **kw); p.paint(o, fn=plaster); return o

    def hoops(z, hs, R):
        for h, q in zip(hs, R): ring(p, S(0, h, z), UP, q, .045, 8, '#6b6f78', WD, seg=3)

    def yard(z, h, L, R, tilt, yaw, loose=None, seed=0):
        ti, ya = math.radians(tilt), math.radians(yaw); n = 18
        def at(t, d=0.0, f=0.0):    # t -1..1 along the yard, d up, f forward
            x = t * L / 2; return S(x * math.cos(ti) * math.cos(ya), h + x * math.sin(ti), z + .42 + x * math.sin(ya) + f) + Z * (d - .05 * t * t)
        T = [-1 + 2 * i / 8 for i in range(9)]; spar([at(t) for t in T], [R * (.45 + .55 * (1 - abs(t) ** 2.2)) for t in T], 6)
        # the sail, rolled up by cold hands: fat between the gaskets
        lo, hi = (-.93, .93) if not loose else (-.93, loose)
        N = int(n * (hi - lo) / 1.86); q = []; rr = []
        for i in range(N * 2 + 1):
            t = lo + (hi - lo) * i / (N * 2); fat = (1.0 - .45 * abs(t) ** 2.5) * R * (2.0 if i % 2 else 1.42) * (1 + .22 * nz((t * 5, seed, 0), 1, 2)); q.append(at(t, -R * .75 - fat * .55, .05)); rr.append(fat if 0 < i < N * 2 else fat * .35)
        b = p.tube(q, rr, CV, '#e9d8b2', seg=7, smooth=85, wear=0, dirt=0, vary=.05); p.paint(b, bottom='#b9a88a')
        for i in range(2, N * 2 - 1, 4): ring(p, q[i] + Z * R * .4, (at(1) - at(-1)), rr[i] * 1.22, .035, 6, '#8d6a42', sq=1.15, seg=3)
        # snow lies in loaves with gaps where some of it has let go
        a = -.95
        while a < .9:
            e = min(.96, a + r.uniform(.35, .75)); m = max(4, int((e - a) * L / .9)); P = [at(a + (e - a) * i / m, R * .55) for i in range(m + 1)]; loaf(p, P, R * 1.25, R * r.uniform(1.25, 1.7), seg=4, seed=seed); a = e + r.uniform(.01, .07)
        # foot rope
        for s in (-1, 1): line(p, [at(s * .95, -.1, -.15), at(s * .72, -1.0, -.2), at(s * .42, -1.12, -.2), at(s * .1, -.75, -.15)], .03, rime=.8)
        return at

    F, M = 12, -12
    # --- foremast
    spar([S(0, 4, F), S(0, 9.5, F), S(0, 15.6, F)], [.50, .47, .40]); spar([S(0, 14, F + .42), S(0, 18, F + .42), S(0, 22.4, F + .40)], [.32, .28, .22]); spar([S(0, 21.4, F + .72), S(0, 24.6, F + .72), S(0, 27.5, F + .70)], [.19, .15, .07], 6)
    hoops(F, (8.2, 11, 13.4), (.51, .50, .46))
    p.lathe([(.001, -.06), (.12, -.05), (.12, .05), (.001, .07)], WD, '#e8c04c', at=S(0, 27.5, F + .7), seg=6, **PLAIN)
    A1 = yard(F, 12.6, 16, .30, 4.5, 40, loose=.40, seed=1); A2 = yard(F + .3, 17.7, 12.4, .25, -3.5, 31, seed=5); A3 = yard(F + .6, 22.8, 8.6, .20, 6, 45, seed=9)      # braced round, so the arena sees them broad

    def top(z, h, w, d):
        o = p.box((w, d, .14), WD, OAK, at=S(0, h, z), rot=(0, -12, 0), bevel=.03, dirt=0); p.paint(o, fn=plaster)
        for s in (-1, 1): p.box((w * .92, .12, .16), WD, '#8c5630', at=S(0, h - .14, z + s * d * .28), rot=(0, -12, 0), bevel=0, **PLAIN)
        q = S(.1, h + .06, z); loaf(p, [q + V3(-w * .42, 0, -w * .09), q + V3(-w * .2, 0, -w * .04), q + V3(w * .2, .05, w * .04), q + V3(w * .42, 0, w * .09)], d * .42, .20, seg=5, seed=4)
    top(F + .2, 14.4, 2.3, 1.9); top(F + .5, 21.5, 1.3, 1.0); top(M + .1, 12.4, 2.0, 1.6)
    # --- the corner of the fore course that got away and froze as it hung, on the arena side
    def loose(u, v):
        t = .42 + .53 * u; q = A1(t, -.30); drop = (3.5 - 1.2 * u + .5 * math.sin(u * 9)) * v; w = v ** 1.2
        return q + V3(-.55 * w - .5 * u * w + .16 * math.sin(u * 16 + v * 2) * (.3 + v), .28 * math.sin(u * 13 + 1) * (.35 + .65 * v) + .8 * w * (.5 - u), -drop)
    def lt(u, v, q): c = lin(CANVAS); return c * (.72 + .28 * math.sin(u * 13 + 1)) + (lin('#8fd0ea') - c) * float(sm(.6, 1, v)) * .7
    sheet(p, 14, 9, loose, CV, WHITE, tint=lt, **PLAIN)
    for i in range(8): u = (i + r.uniform(.1, .9)) / 8; icicle(p, loose(u, 1), r.uniform(.35, .95), .055, CV, '#d9f0fb', 3)
    # --- mizzen
    spar([S(0, 4, M), S(0, 8, M), S(0, 13.4, M)], [.42, .39, .33]); spar([S(0, 12, M + .36), S(0, 17, M + .36), S(0, 22.4, M + .34)], [.25, .20, .08], 6)
    hoops(M, (7.6, 10.2), (.43, .42))
    p.lathe([(.001, -.05), (.10, -.04), (.10, .05), (.001, .06)], WD, '#e8c04c', at=S(0, 22.4, M + .34), seg=6, **PLAIN)
    gaff = [S(0, 11.6, M - .3), S(0, 13.2, M - 2.6), S(0, 14.7, M - 5.0)]; boom = [S(0, 7.6, M - .3), S(.1, 7.9, M - 3.2), S(.25, 8.05, M - 6.2)]
    spar(gaff, [.13, .12, .08], 6); spar(boom, [.15, .14, .10], 6)
    # its sail, brailed up against the mast
    P, R_ = [], []
    for i in range(15):
        t = i / 14; P.append(S(.05 * math.sin(i * 2.1), 7.9 + 3.9 * t, M - .62 - .25 * t - .12 * math.sin(t * 3))); R_.append((.46 if i % 2 else .33) * (1.15 - .4 * t) * (1 if 0 < i < 14 else .4))
    b = p.tube(P, R_, CV, '#e9d8b2', seg=8, smooth=85, wear=0, dirt=0); p.paint(b, bottom='#b9a88a')
    for i in (2, 6, 10): ring(p, P[i], UP, R_[i] * 1.25, .035, 6, '#8d6a42', seg=3)
    loaf(p, [boom[0].lerp(boom[2], t) + Z * .08 for t in (.12, .3, .5, .7, .95)], .20, .26, seg=4, seed=2); loaf(p, [gaff[0].lerp(gaff[2], t) + Z * .07 for t in (.2, .4, .6, .9)], .14, .15, seg=4, seed=6)
    # --- mainmast: four metres of stump and a crown of splinters
    spar([S(0, 4, 0), S(0, 7, 0), S(.02, 10, 0)], [.56, .55, .53]); hoops(0, (7.4, 9.2), (.58, .57))
    spikes(p, S(.02, 9.95, 0), .50, 12, 1.7, UP + AT * .12, '#ffdf9f', .22, w=.46); spikes(p, S(.02, 9.95, 0), .30, 6, 2.7, UP + AT * .22, '#ffe9bd', .12, w=.62)
    p.blob(.48, SN, SNOW_TOP, at=S(-.08, 10.05, 0), scale=(1, 1, .45), sub=2, snow=1, **PLAIN)
    # --- shrouds and ratlines
    def shrouds(z0, h0, h1, foot, head, n, gap, rungs, back=-.5, r0=.048):
        for s in (-1, 1):
            a = [S(s * foot, h0, z0 + back - i * gap) for i in range(n)]; b = [S(s * head, h1, z0 - .05 - i * .05) for i in range(n)]
            for i in range(n): line(p, [a[i], a[i].lerp(b[i], .5), b[i]], r0, '#7d5c3a', rime=1.0)
            for k in range(rungs):
                t = (k + 1) / (rungs + 1.6); P = [a[i].lerp(b[i], t) - Z * (.0 if i in (0, n - 1) else .05) for i in range(n)]; P = [P[0], P[n // 2], P[-1]] if n > 3 else P
                line(p, P, .032, '#8d6a42', rime=1.0)
            for k in range(3 if rungs > 8 else 1):      # snow caught in the net
                t = r.uniform(.12, .55); i = r.randrange(n - 1); q = a[i].lerp(b[i], t).lerp(a[i + 1].lerp(b[i + 1], t), .5); d = (a[i + 1] - a[i]) * (1 - t) * .5; loaf(p, [q - d, q, q + d], .10, .16, seg=3, seed=k)
    shrouds(F, 5.74, 14.1, 4.45, .40, 5, .72, 12); shrouds(M, 5.74, 12.1, 4.45, .34, 4, .72, 10)
    shrouds(F + .4, 14.5, 21.2, 1.08, .16, 3, .45, 7, back=.35, r0=.042); shrouds(M + .3, 12.5, 17.6, .92, .12, 3, .4, 5, back=.3, r0=.042)
    # --- stays: the lines that draw her against the moon
    st = lambda a, b, s=.25, q=.04, n=5: line(p, sag(a, b, s, n), q, '#7d5c3a', rime=1.0)
    JB = S(0, 9.6, 21.3); JM = S(0, 8.6, 18.9)
    st(S(0, 14.8, F + .4), JM, .2, .05); st(S(0, 21.6, F + .6), JM.lerp(JB, .6), .3); st(S(0, 26.6, F + .75), JB, .35)
    for s in (-1, 1): st(S(s * .1, 21.4, F + .3), S(s * 4.45, 5.74, F - 4.6), .1, .035, 3); st(S(s * .05, 26.4, F + .6), S(s * 4.45, 5.74, F - 5.3), .15, .035, 4); st(S(s * .05, 21.6, M + .3), S(s * 4.45, 5.74, M - 3.6), .1, .035, 3)
    for at, h in ((A1, 15.3), (A2, 21.0), (A3, 25.2)):
        for s in (-1, 1): st(at(s * .95, .05), S(0, h, F + .4), .12 + .1 * (s > 0), .03, 3)
    st(A2(-.96), S(-.5, 12.3, M + .4), 1.6, .032, 8); st(A3(.95), S(.2, 17.4, M + .4), 1.9, .032, 8); st(S(0, 21.8, F + .3), S(0, 21.9, M + .5), 2.6, .035, 10)
    st(gaff[2], S(0, 17.2, M + .3), .2, .03, 3); st(gaff[1], S(0, 16.8, M + .3), .1, .03, 2); st(boom[2], gaff[2], .0, .03, 2)
    # the stay that parted, frozen in the middle of its last whip crack, high over the ice
    W = [S(.2, 14.6, F - .1), G(-.8, 13.0, 9.4), G(1.6, 11.3, 6.6), G(4.0, 10.1, 3.8), G(6.0, 9.7, 1.4), G(7.5, 10.2, -.5), G(8.2, 11.2, -1.6), G(8.2, 12.1, -1.5), G(7.7, 12.5, -.8), G(7.2, 12.2, -.3), G(7.1, 11.6, -.3)]
    line(p, curve(W, 3), .075, '#a57c4a', rime=1.0, taper=.8)
    for i in (3, 4, 5, 6): icicle(p, W[i].lerp(W[i - 1], .4), r.uniform(.3, .7), .035, CV, '#d9f0fb', 3)
    for k in range(3): line(p, [W[-1], W[-1] + V3(-.1 + .12 * k, .08 * k - .1, -.28), W[-1] + V3(-.22 + .22 * k, .12 * k - .16, -.45)], .022, '#d2a468')
    # broken shrouds, thrown over the rail and frozen there
    for z, h, x, k in ((.6, 2.9, 0, 0), (-.5, 3.7, 0, 1), (-1.6, 2.6, 0, 2), (1.7, 4.1, 0, 3)):
        line(p, curve([S(4.05, 5.2, z), S(4.30, 5.95, z + .03), S(4.62, 5.86, z + .06), S(4.67, 5.4, z + .10), S(4.66, 4.6 + .2 * (k % 2), z + .16 * (-1) ** k), S(4.68, h + .5, z + .1), S(4.72, h, z - .12)], 2), .055, '#8d6a42', rime=1.0, taper=.7)
    for s in (-1, 1): line(p, [S(.4 * s, 9.6, .1), S(.62 * s, 8.4, .3 * s), S(.6 * s, 7.0, .4 * s)], .04, '#8d6a42', rime=1)
    # --- washing day: it was windy when they hung it out, and it has not been warm since
    a, b = S(.3, 12.0, M + .5), S(.45, 10.1, -.45); W = sag(a, b, .55, 10); line(p, W, .035, '#c9a56c', rime=1)
    def on(t): i = min(9, int(t * 10)); return W[i].lerp(W[i + 1], t * 10 - i)
    d = (b - a).normalized()
    def cloth(t, pts, col, s=1.0, tilt=-.42, dark=.62):
        o = on(t) - Z * .03; dn = (-Z + d * tilt).normalized(); f = lambda e: lambda u, w: o + d * (u * s) + dn * (w * s) + X * (e + .10 * s * w * w + .05 * math.sin(u * 5))
        k = lin(col); tn = lambda u, w: k * (dark + (1 - dark) * min(1, .25 + abs(math.sin(u * 4 + w * 2.2)))) + (RIME - k) * float(sm(1.2, 1.9, w)) * .5
        poly(p, pts, f(.045), CV, WHITE, tint=tn, flip=True); poly(p, pts, f(-.045), CV, WHITE, tint=tn)
        m = len(pts); V = [f(e)(u, w) for e in (.045, -.045) for u, w in pts]; orient(p.mesh(V, [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], CV, mix(col, WHITE, .35), smooth=50, ao=.3, **PLAIN))
        lx = [u for u, w in pts if w < .02]; loaf(p, [o + d * min(lx) * s, o + d * (min(lx) + max(lx)) / 2 * s, o + d * max(lx) * s], .07, .09, seg=3)
    JOHN = [(-.34, 0), (.34, 0), (.37, .55), (.42, 1.25), (.46, 1.72), (.24, 1.75), (.14, 1.2), (.03, .72), (-.10, 1.2), (-.16, 1.75), (-.40, 1.72), (-.42, 1.2), (-.38, .55)]
    SHIRT = [(-.30, 0), (.30, 0), (.42, .06), (.98, .62), (.80, .84), (.42, .48), (.44, 1.35), (-.44, 1.35), (-.42, .48), (-.80, .84), (-.98, .62), (-.42, .06)]
    SOCK = [(-.13, 0), (.13, 0), (.13, .62), (.42, .80), (.44, .98), (.30, 1.05), (-.05, 1.0), (-.14, .75)]
    cloth(.17, SHIRT, '#efe9d8', 1.35); cloth(.44, JOHN, '#e23c2c', 1.45); cloth(.63, SOCK, '#f0b43c', 1.35); cloth(.75, SOCK, '#46a89c', 1.35); cloth(.90, JOHN, '#f0cfa4', .95)
    # --- ensign, limp from the gaff: one white penguin on dark blue
    o = gaff[2] + V3(.06, 0, -.15); fw, fh = 4.6, 3.0
    def flag(u, v):             # u out from the hoist, v down; the fly end has given up
        a = u * fw; dr = .62 * a ** 1.12; q = o + V3(.0, a * .60, -v * fh - dr * .50)
        return q + V3(.17 * math.sin(a * 2.7 + v * 1.2) * min(1, a) + .05 * math.sin(v * 5 + a), 0, .05 * math.sin(a * 2.7))
    def ft(u, v, q): k = lin('#2a62b8') * (.75 + .35 * math.cos(u * fw * 2.7 + v * 1.2)); return k + (RIME - k) * (.75 * float(sm(.10, .0, v)) + .55 * float(sm(.86, 1, v)) + .35 * float(sm(.93, 1, u)))
    sheet(p, 14, 6, flag, CV, WHITE, tint=ft, flip=False, **PLAIN)
    BODY = [(0, -.90), (.16, -.86), (.25, -.74), (.25, -.60), (.36, -.38), (.52, -.10), (.60, .20), (.52, .20), (.42, .02), (.44, .30), (.38, .62), (.24, .78), (.34, .90), (.04, .86), (-.04, .86), (-.34, .90), (-.24, .78), (-.38, .62), (-.44, .30), (-.42, .02), (-.52, .20), (-.60, .20), (-.52, -.10), (-.36, -.38), (-.25, -.60), (-.42, -.66), (-.25, -.76), (-.16, -.86)]
    BELLY = [(.0, -.46), (.18, -.30), (.26, .0), (.25, .38), (.14, .62), (-.14, .62), (-.25, .38), (-.26, .0), (-.18, -.30)]
    def em(e, k=1.0):
        def f(a, b):
            u, v = .42 + a * 1.22 / fw, .50 + b * 1.22 / fh; q = flag(u, v); du = flag(u + .01, v) - q; dv = flag(u, v + .01) - q; return q + dv.cross(du).normalized() * e * k
        return f
    for k in (1, -1):
        poly(p, BODY, em(.030, k), CV, '#ffffff', flip=k > 0); poly(p, BELLY, em(.045, k), CV, '#2a62b8', flip=k > 0); poly(p, circle(.05, 6, c=(-.10, -.72)), em(.045, k), CV, '#2a62b8', flip=k > 0)
    line(p, [gaff[2] + Z * .05, o + V3(0, -.02, -fh - .1), boom[2]], .028, '#c9a56c', rime=.6)
    # --- lanterns aloft
    lantern(p, S(1.35, 13.95, F + .2), 2.3); p.tube([S(.9, 14.35, F + .2), S(1.38, 14.32, F + .2), S(1.36, 13.9, F + .2)], .035, WD, '#4a3f3a', seg=4, **PLAIN)
    lantern(p, S(1.2, 11.95, M + .1), 2.3); p.tube([S(.8, 12.35, M + .1), S(1.24, 12.32, M + .1), S(1.21, 11.9, M + .1)], .035, WD, '#4a3f3a', seg=4, **PLAIN)
    print('rig hard tris', p.tri_count()); p.finish(budget=11000, off_centre=True)


# ================================================================ the sail that froze
def sf_frozen_sail():
    p = Prop('sf_frozen_sail', kind='hero', seed=11); r = p.rnd
    def top(x):
        a = abs(x); k = float(sm(2.42, 1.88, a)); hi = 2.31 + .035 * math.sin(x * 1.9 + .6) - .07 * abs(math.sin((x + 2.02) / .405 * math.pi)) ** 1.5; lo = 1.40 - .24 * float(sm(2.3, 2.8, a)) + .03 * math.sin(x * 9); return lo + (hi - lo) * k
    def half(x): return .445 * (1 - max(0, (abs(x) - 2.42) / .40) ** 3 * .55)
    PATCH = {-1: ((.95, 1.12), (-1.25, .92)), 1: ((-.95, 1.12), (1.2, .86))}
    def fold(x, z, s):          # sharp valleys, fat ridges, fanning out from the lashings on the yard
        stiff = max((float(sm(.42, .20, math.hypot((x - a) * 1.0, z - b))) for a, b in PATCH[s]), default=0)
        q = x * (1 - .13 * z) * 4.6 + 2.3 * nz((x * .8, z * .5, s * 3), 1, 2) + s * 1.1; v = abs(math.sin(q)); e = min(1, .45 + z * .8) * float(sm(2.78, 2.40, abs(x))) * (1 - .8 * stiff)
        small = float(sm(1.35, 2.2, z)) * abs(math.sin((x + 2.02) / .405 * math.pi + .8 * (2.3 - z) * s))      # gathers fanning down from each lashing
        return (.20 * (1 - v ** .55) * (.75 + .5 * nz((x * 1.7, s, 1), 1, 6)) + .055 * small + .035 * (1 - math.sin(x * 2.1 + z * 3.0 + s))) * e
    def side(x, z, s, out=0.0):
        t = min(1, z / top(x)); pr = max(0, 1 - t ** 7) ** .36; b = 1.06 + .12 * math.sin(t * math.pi * 1.1) - .10 * float(sm(.35, 0, t)) + .10 * float(sm(.12, 0, t)); lean = .10 * math.sin(x * 1.25) * (z / 2.4) ** 1.6 * float(sm(2.5, 1.9, abs(x)))
        return V3(x, s * ((half(x) * b - fold(x, z, s)) * pr + out) + lean, z)
    fr = [0, .09, .20, .33, .46, .59, .70, .80, .88, .94, .98]; n = 84; K = len(fr); V, F, C = [], [], []
    xs = [2.8 * (-1 + 2 * i / n) for i in range(n + 1)]; cw, blue, deep = lin(CANVAS), lin('#74c4e4'), lin('#2f8fbd')
    for x in xs:
        for s in (-1, 1):
            for f in fr if s < 0 else fr[::-1]:
                if s > 0 and f == fr[-1]:       # the crest
                    q = side(x, top(x), -1); V.append(q); C.append(cw * 1.05)
                q = side(x, f * top(x), s); V.append(q); w = float(sm(.75, .02, q.z + .16 * nz((x * 2, 0, s), 1.2, 4))); c = cw + (blue - cw) * w; c = c + (deep - c) * float(sm(.35, 0, q.z)) * .55
                fo = min(1.3, fold(x, q.z, s) / .2); c = c * (1.10 - .34 * fo); band = 1 if abs(q.z - 1.62) < .09 and abs(x) < 2.2 else 0; C.append(c * (.80 if band else 1))
    m = 2 * K + 1
    for i in range(n):
        for j in range(m - 1): F.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1))
    for e, i in ((0, 0), (1, n)):
        k = [i * m + j for j in range(m)]
        for j in range(K): f = (k[j], k[j + 1], k[m - 2 - j], k[m - 1 - j]); f = tuple(dict.fromkeys(f)); F.append(f if e else f[::-1])
    sail = orient(p.mesh(V, F, CV, WHITE, tint=np.clip(C, 0, 1), smooth=80, wear=0, dirt=0, vary=.03))
    # the yard, broken in the middle, lashed to the cloth below it
    Yz = lambda x: 2.375 + (.045 * x + .02 if x < .3 else -.05 * x + .05)
    y1 = p.tube([(-2.42, 0, Yz(-2.3) - .04), (-1.2, .02, Yz(-1.2)), (.22, .03, Yz(.22))], [.055, .08, .088], WD, '#b06f3c', seg=8, dirt=0, wear=0); y2 = p.tube([(.42, -.05, Yz(.42) - .03), (1.4, -.02, Yz(1.4) - .02), (2.36, .02, Yz(2.36) - .02)], [.088, .078, .05], WD, '#b06f3c', seg=8, dirt=0, wear=0)
    spikes(p, (.20, .03, Yz(.2)), .085, 7, .30, (1, -.1, .15), '#ffe0a4', .15); spikes(p, (.44, -.05, Yz(.44) - .03), .085, 6, .24, (-1, .1, .25), '#ffe0a4', .15)
    for i in range(11):
        x = -2.02 + i * .405
        if abs(x - .32) < .2: continue
        ring(p, (x, 0, Yz(x) - .075), (1, .15 * (-1) ** i, 0), .125, .021, 8, '#c8a066', sq=1.25, seg=4)
        if i % 3 == 1: line(p, [side(x, 2.26, -1, .02), side(x + .03, 2.12, -1, .035), side(x + .01, 1.98, -1, .02)], .016, '#c8a066', rime=.5)
    # two splintered spars hold it up, one at each end
    for s in (-1, 1):
        o = p.tube([(s * 2.70, .30 * s, -.05), (s * 2.30, .13 * s, 1.35), (s * 1.93, -.02 * s, 2.44)], [.085, .078, .070], WD, '#a4632f', seg=7, dirt=.2, wear=0); spikes(p, (s * 1.93, -.02 * s, 2.40), .066, 6, .17, (-s * .3, 0, 1), '#ffe0a4', .12)
        o = p.tube([(s * 2.66, -.33 * s, -.05), (s * 2.28, -.14 * s, 1.35), (s * 2.02, .0, 2.22)], [.07, .065, .05], WD, '#8c5630', seg=6, dirt=.2, wear=0)
        ring(p, (s * 2.0, 0, 2.31), (s * .3, 0, 1), .13, .024, 8, '#d9b274', seg=4); ring(p, (s * 2.02, 0, 2.26), (s * .5, .3, 1), .135, .024, 8, '#c8a066', seg=4)
    # bolt rope round both ends, with grommets beside it; reef points sticking out like quills
    for s in (-1, 1):
        x = s * 2.60; P = [side(x, z, -1, .012) for z in (.02, .3, .6, .9, 1.1)] + [V3(x, 0, top(x) + .02)] + [side(x, z, 1, .012) for z in (1.1, .9, .6, .3, .02)]; p.tube(P, .034, CV, '#d9b274', seg=5, smooth=80, **PLAIN)
        for sd in (-1, 1):
            for z in (.45, .80): q = side(x - s * .14, z, sd, .006); ring(p, q, (0, 1, 0), .032, .011, 7, '#a08a5a', seg=3)
    for sd in (-1, 1):
        for i in range(12):
            x = -2.0 + i * .364 + r.uniform(-.03, .03); q = side(x, 1.62, sd); L = r.uniform(.13, .17); p.tube([q - V3(0, sd * .02, 0), q + V3(r.uniform(-.02, .02), sd * L * .6, .015), q + V3(r.uniform(-.05, .05), sd * L, r.uniform(-.03, .05))], [.021, .019, .015], CV, '#ffe2b0', seg=4, smooth=80, **PLAIN)
    # darned patches; the second one was sewn by somebody in love, or short of time
    def patch(cx, cz, w, h, sd, col, rot=0.0, heart=None):
        cr, sr = math.cos(rot), math.sin(rot); at = lambda e: lambda a, b: side(cx + a * cr - b * sr, cz + a * sr + b * cr, sd, e); k = lin(col)
        sheet(p, 6, 5, lambda u, v: at(.016 if 0 < u < 1 and 0 < v < 1 else .010)((u - .5) * w, (v - .5) * h), CV, WHITE, tint=lambda u, v, q: k * (.88 + .16 * ((round(u * 6) + round(v * 5)) % 2)), flip=sd > 0, ao=.6, **PLAIN)
        if heart: poly(p, [(a * .92, b * .92) for a, b in ((0, -.16), (.07, -.08), (.15, .0), (.165, .07), (.13, .125), (.07, .13), (.01, .08), (-.045, .14), (-.11, .145), (-.155, .09), (-.15, .01), (-.08, -.07))], at(.04), CV, heart, flip=sd > 0)
        f = at(.024); m = []
        for t in [(i + .5) / 5 for i in range(5)]: m += [((t - .5) * w, h / 2, 0), ((t - .5) * w, -h / 2, 0)]
        for t in [(i + .5) / 4 for i in range(4)]: m += [(w / 2, (t - .5) * h, 1), (-w / 2, (t - .5) * h, 1)]
        V, F = [], []
        for a, b, o in m:
            j = r.uniform(-.012, .012); l, t = .034, .007; b0 = len(V); V += [f(a + (u * l if o else u * t + v * j), b + (v * t if o else v * l)) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; F.append((b0, b0 + 1, b0 + 2, b0 + 3) if sd < 0 else (b0 + 3, b0 + 2, b0 + 1, b0))
        p.mesh(V, F, CV, '#3b3f55', ao=0, **PLAIN)
    patch(.95, 1.12, .52, .44, -1, '#a9c0cf', .10, '#d8342c'); patch(-1.25, .92, .44, .36, -1, '#cfa262', -.14); patch(-.95, 1.12, .52, .44, 1, '#a9c0cf', -.10, '#d8342c'); patch(1.2, .86, .40, .40, 1, '#cfa262', .16)
    # frozen into the ice: a glassy skirt, icicles off yard and shoulders
    L = [(x, sd * r.uniform(.34, .40), .0, r.uniform(.20, .34), r.uniform(.10, .15), r.uniform(.14, .27)) for sd in (-1, 1) for x in [-2.5 + i * .42 for i in range(13)]] + [(s * 2.72, 0, 0, .13, .34, .22) for s in (-1, 1)]
    ice = p.snow_lumps(L, blend=.07, rough=.018, tris=480, mat=IC); p.paint(ice, color='#a8e4f6')
    p.bend(ice, lambda v: V3(max(-2.86, min(2.86, v.x)), max(-.53, min(.53, v.y)), v.z))
    for x in (-2.38, -2.25, 2.3, 2.18): icicle(p, (x, .01, Yz(x) - .08), r.uniform(.22, .5), .028)
    for i in range(16): x = r.uniform(-1.9, 1.9); icicle(p, V3(x, r.choice((-1, 1)) * .13, Yz(x) - .11), r.uniform(.10, .26), .018)
    # snow: a loaf on the yard, drifts on the shoulders and in the folds, a bank at the foot
    for a, b in ((-2.36, -1.1), (-1.02, .16), (.5, 1.52), (1.6, 2.3)): loaf(p, [V3(a + (b - a) * i / 6, .01, Yz(a + (b - a) * i / 6) + .045) for i in range(7)], .115, .095, seg=5, seed=a)
    p.snow_cap([sail], depth=.085, overhang=.35, angle=44, bank=.3, tris=700)
    p.bend(p.snow, lambda v: V3(v.x, v.y, v.z if v.z < 2.44 else 2.44 + (v.z - 2.44) * .6))
    p.snow_drift([sail], height=.12, reach=.20, tris=330)
    p.finish(budget=8800)


# ================================================================ the wall tent
def soft(p, pts, fn, mat, dark, light, edge=.03, flip=False):
    """A shadow with a soft rim: pts (a, b) counter-clockwise; dark inside, light(a, b) at the outer edge of the rim."""
    n = len(pts); out = []
    for i in range(n):
        a, b, c = (Vector(pts[(i + k) % n]).to_2d() for k in (-1, 0, 1)); t = (c - a).normalized(); out.append((b.x + t.y * edge, b.y - t.x * edge))
    P = list(pts) + out; V = [Vector(fn(a, b)) for a, b in P]; T = tessellate_polygon([[V3(a, b, 0) for a, b in pts]]); F = []
    for t in T:
        (a, b), (c, d), (e, f) = (pts[i] for i in t); F.append(tuple(t) if (c - a) * (f - b) - (d - b) * (e - a) > 0 else tuple(t)[::-1])
    F += [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    if flip: F = [f[::-1] for f in F]
    return p.mesh(V, F, mat, WHITE, tint=[dark(a, b) for a, b in pts] + [light(a, b) for a, b in out], **PLAIN)


# one man, one blanket, one very large book: outline of his shadow, counter-clockwise, in metres on the wall
READER = [(-.64, -.46), (.08, -.46), (.10, -.30), (.02, -.22), (.12, -.235), (.36, -.20), (.375, -.15), (.33, -.125), (.12, -.13), (.0, -.05), (-.12, .06),
          (-.13, .12), (-.07, .13), (-.08, .19), (-.12, .215), (-.05, .25), (-.105, .285), (-.11, .35), (-.17, .40), (-.23, .43), (-.22, .47), (-.26, .505), (-.305, .47), (-.30, .43), (-.37, .38), (-.41, .28), (-.39, .17), (-.43, .10), (-.52, .02), (-.60, -.16)]
BOOK = [(.40, -.125), (.44, -.115), (.625, .33), (.555, .375), (.52, .33), (.435, .245), (.355, .33), (.295, .40), (.215, .37)]


def sf_tent():
    p = Prop('sf_tent', kind='hero', seed=21); r = p.rnd; HX, HY, EV, RD = 1.52, 1.36, 1.24, 2.10; G = 'glow_c8762e'; OL = '#a59a4e'
    poles = [-1.52, -.76, .76, 1.52]
    def between(x):         # 0 at a pole, 1 in the middle of the panel
        for a, b in zip(poles, poles[1:]):
            if a <= x <= b: return math.sin(math.pi * (x - a) / (b - a))
        return 0
    def wall(x, f, s, out=0.0):         # f 0..1 up the wall
        z = f * EV * (1 - .02 * between(x)); return V3(x, s * (HY - .055 * between(x) * math.sin(math.pi * min(1, f * .95 + .05)) + .03 * (1 - f) ** 3 + .010 * math.sin(x * 21 + f * 5) * (1 - f) + out), z)
    def roof(x, f, s, out=0.0):         # f 0..1 eave to ridge
        b = between(x) * math.sin(math.pi * f) * .060; y = (HY + .05) * (1 - f) + .02; z = EV + .01 + (RD - EV) * f - .035 * between(x) * f; n = V3(0, .54, .84); q = V3(x * (1 + .02 * (1 - f)), y, z) + n * (out - b); return V3(q.x, s * q.y, q.z)
    cloth, frost, grime = lin(OL), lin('#cfe4f2'), lin('#5b5a34')
    def paint(q, x):
        c = cloth * (1 + .18 * nz((q.x * 1.6, q.y, q.z * 1.6), 1, 3)); seam = min(abs(x - a) for a in poles); c = c * (.62 if seam < .035 else 1); c = c + (grime - c) * .35 * float(sm(.2, -.4, nz(q, .9, 11)))
        k = float(sm(.95, .05, q.z + .30 * nz(q, 2.1, 5))); return (c + (frost - c) * k * .62).clip(0, 1)
    xs = sorted(set([round(a + e, 3) for a in poles[1:-1] for e in (-.036, -.030, .030, .036)] + [round(-HX + 2 * HX * i / 10, 3) for i in range(11)])); body = []
    def skin(fn, fs, s, keep=lambda x, f: True):
        V = [fn(x, f, s, -.035 if fn is wall and abs(x) < .70 and 0 < f < 1 else 0) for f in fs for x in xs]; n = len(xs); F = []
        for j in range(len(fs) - 1):
            for i in range(n - 1):
                if keep((xs[i] + xs[i + 1]) / 2, (fs[j] + fs[j + 1]) / 2): f = (j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i); F.append(f if s < 0 else f[::-1])
        o = p.mesh(V, F, CV, WHITE, tint=[paint(q, xs[i % n]) for i, q in enumerate(V)], smooth=60, dirt=0, wear=0, vary=.02); body.append(o); return o
    for s in (-1, 1):
        skin(wall, [0, .12, .30, .5, .7, .88, 1], s); skin(roof, [-.07, 0, .2, .4, .6, .8, 1], s)
    # gable ends, bellied a little inwards
    for s in (-1, 1):
        ys = [-1, -.72, -.4, -.12, .12, .4, .72, 1]; zs = [0, .3, .62, .93, EV, 1.45, 1.70, 1.92, RD - .02]; V, F = [], []; n = len(ys)
        for z in zs:
            h = HY + .01 if z <= EV else max(.02, (HY + .01) * (RD - z) / (RD - EV))
            for y in ys: V.append(V3(s * (HX + .015 - .05 * (1 - y * y) * math.sin(math.pi * min(1, z / 2.0))), y * h, z))
        F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(zs) - 1) for i in range(n - 1)]; F = F if s > 0 else [f[::-1] for f in F]
        body.append(p.mesh(V, F, CV, WHITE, tint=[paint(q, .3) for q in V], smooth=60, dirt=0, wear=0, vary=.02))
    ex = lambda y, z, out=0.0: V3(HX + .018 - .05 * (1 - min(1, (y / HY) ** 2)) * math.sin(math.pi * min(1, z / 2.0)) + out, y, z)
    # lamplight through the middle panel of both long walls, and the reader's shadow on it
    hot = lin('#ffffff')
    def glow(a, b):         # a, b from the lamp, which stands behind the book
        d = math.hypot((a - .30) / .80, (b - .12) / .62); k = .52 * math.exp(-d * d * 1.25); e = max(0, 1 - abs(a) / .735) * 8; v = max(0, min(1, (b + .60) / .16, (.60 - b) / .06)); edge = min(1, max(0, min(e, v)))
        return hot * (.035 + .62 * k * edge) * np.array([1, .95, .9])
    for s in (-1, 1):
        m = -s              # he faces the same way seen from inside and out: mirrored on the far wall
        P = lambda e: lambda a, b, s=s, m=m: wall(m * a, (b + .60) / EV, s, e)
        W = lambda u, v: P(.010)((u - .5) * 1.44, -.52 + v * 1.12)
        sheet(p, 12, 9, W, G, WHITE, tint=lambda u, v, q: glow((u - .5) * 1.44, -.52 + v * 1.12), **PLAIN)
        for shape, e in ((BOOK, .028), (READER, .032)): soft(p, [(a * 1.12, b * 1.12 + .02) for a, b in shape], P(e), G, lambda a, b: glow(a, b) * .16 + .004, glow, edge=.030)
        for a, b in ((-.735, 0), (.735, 0)):       # seam tapes frame the light
            p.tube([wall(a, f, s, .012) for f in (.02, .5, 1)], .022, CV, '#6f6a38', seg=4, caps=False, **PLAIN)
        p.tube([wall(x, 1.0, s, .035) for x in (-1.55, -.76, 0, .76, 1.55)], .030, CV, '#7d763c', seg=5, smooth=80, **PLAIN)
    # patches with big honest stitches
    def patch(fn, w, h, col, seed):
        sheet(p, 2, 2, lambda u, v: fn((u - .5) * w, (v - .5) * h, .030 if u == .5 or v == .5 else .022), CV, WHITE, tint=lambda u, v, q: lin(col) * (.9 + .2 * ((int(u * 2) + int(v * 2)) % 2)), **PLAIN)
        for i in range(4):
            for a, b in ((-w / 2, (i / 3 - .5) * h * .8), (w / 2, (i / 3 - .5) * h * .8)): q = fn(a, b, .016); q2 = fn(a + .045 * (1 if a < 0 else -1), b + .01, .02); p.tube([fn(a - .035, b, .018), fn(a + .035, b + .008, .034)], .007, CV, '#2f3340', seg=3, caps=False, **PLAIN)
    patch(lambda a, b, e: wall(-1.13 + a, .52 + b / EV, -1, e), .36, .32, '#7f9fb0', 1); patch(lambda a, b, e: roof(1.12 + a, .48 + b, -1, e), .34, .30, '#b5663c', 2); patch(lambda a, b, e: wall(1.13 - a, .60 + b / EV, 1, e), .32, .30, '#b5663c', 3)
    # the door, laced shut on the +X end; a boot-shaped lump at the bottom of it
    for sg in (-1, 1): p.tube([ex(sg * .055, .08, .012), ex(sg * .05, .7, .016), ex(sg * .055, 1.4, .012), ex(sg * .02, 1.86, .008)], .026, CV, '#6f6a38', seg=4, smooth=80, **PLAIN)
    V = [ex(y, z, .010) for z, y in [(.16 + i * .19, .085 * (-1) ** i) for i in range(9)]]; p.tube(V, .012, CV, '#e6cf9a', seg=3, **PLAIN); V = [ex(-y, z, .014) for z, y in [(.16 + i * .19, .085 * (-1) ** i) for i in range(9)]]; p.tube(V, .012, CV, '#e6cf9a', seg=3, **PLAIN)
    p.blob(.13, CV, '#8b8444', at=(HX - .02, -.40, .11), scale=(1.0, 1.75, .80), sub=2, amp=.05, dirt=.2, wear=0); p.blob(.10, CV, '#8b8444', at=(HX - .03, -.27, .27), scale=(.9, .95, 1.7), sub=2, amp=.04, dirt=.1, wear=0)
    # snowshoes, leaning by the door
    for y, z, a in ((.62, .47, 9), (.92, .45, -7)):
        a = math.radians(a); M = lambda u, w, e=0: ex(y + u * math.cos(a) - w * math.sin(a), z + u * math.sin(a) + w * math.cos(a), .035 + e)
        o = [(0, -.44), (.045, -.20), (.13, .05), (.135, .24), (.07, .38), (0, .41), (-.07, .38), (-.135, .24), (-.13, .05), (-.045, -.20), (0, -.44)]
        p.tube([M(u, w) for u, w in o], .016, WD, '#d79a55', seg=5, smooth=80, **PLAIN)
        for w, k in ((-.05, .10), (.10, .13), (.25, .12)): p.tube([M(-k, w), M(k, w + .02)], .009, WD, '#f0d3a0', seg=3, caps=False, **PLAIN)
        for sg in (-1, 1): p.tube([M(-.10 * sg, .0), M(.11 * sg, .30)], .008, WD, '#f0d3a0', seg=3, caps=False, **PLAIN)
    # poles through the ridge, guy ropes pegged tight against the walls, tin chimney
    for s in (-1, 1): p.cyl(.030, .18, WD, '#b57a42', at=(s * (HX - .0), 0, RD + .02), seg=6, dirt=0)
    for x in poles:
        for s in (-1, 1):
            a = roof(x, -.05, s, .02); b = V3(x + .05, s * (HY + .125), .03); p.tube([a, a.lerp(b, .5) + V3(0, 0, .0), b], .012, CV, '#e6cf9a', seg=3, caps=False, **PLAIN); p.tube([b + V3(0, s * .02, .10), b + V3(0, -s * .02, -.08)], [.022, .012], WD, '#b57a42', seg=4, **PLAIN)
    pipe = [p.cyl(.060, .56, WD, '#59616c', at=(-1.05, .22, 2.12), seg=9, bevel=.004, dirt=0, wear=0), p.lathe([(.11, 0), (.115, .015), (.001, .075)], WD, '#6b7480', at=(-1.05, .22, 2.41), seg=9, dirt=0, wear=0)]
    p.lathe([(.12, -.06), (.10, .0), (.058, .03)], WD, '#454c56', at=(-1.05, .22, 1.99), seg=9, dirt=0, wear=0)
    # snow: a saddle on the ridge, slabs sliding down the roof, blocks weighting the skirt
    for s in (-1, 1):
        n, m = 26, 5; ed = [.54 + .16 * nz((i * .35, s * 3, 0), 1, 3) + .10 * math.sin(i * .62 + s * 1.4) for i in range(n + 1)]; V, F = [], []
        for j in range(m + 1):
            for i in range(n + 1):
                x = (-HX - .06) + (2 * HX + .12) * i / n; dn = max(.14, ed[i]); f = 1 - dn * j / m; th = .125 * math.sqrt(max(0, 1 - (j / m) ** 3)) * (1 + .3 * nz((x * 2, f * 3, s), 1, 5)); e = float(sm(0, .12, min(i, n - i) / n + .035)); q = roof(max(-HX, min(HX, x)), f, s, th * e - .012 * (j == m)); q.x = x
                if j == 0: q = V3(x, 0, RD + .125 * e * (1 + .3 * nz((x * 2, 3, 0), 1, 5)) + .012)
                V.append(q)
        F = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(m) for i in range(n)]; F = [f if s < 0 else f[::-1] for f in F]
        F += [tuple(j * (n + 1) for j in range(m + 1))[::s * -1], tuple(j * (n + 1) + n for j in range(m + 1))[::s]]
        p.mesh(V, F, SN, SNOW_TOP, snow=True)
        x = -1.42
        while x < 1.3:
            w = r.uniform(.26, .42); h = r.uniform(.15, .24)
            if abs(x + w / 2) > .60 or h < .19: b = p.box((w, .15, h), SN, SNOW_TOP, at=(x + w / 2, s * (HY + .055), h / 2 - .01), rot=(0, r.uniform(-4, 4), r.uniform(-3, 3)), bevel=.045, segs=1, wonky=.02, snow=1, **PLAIN); b['smooth'] = 70
            x += w + r.uniform(.03, .12)
    for y in (-1.0, .02, .42, .85): b = p.box((.15, r.uniform(.28, .36), .17), SN, SNOW_TOP, at=(HX + .05, y, .075), rot=(r.uniform(-4, 4), 0, 0), bevel=.045, wonky=.02, snow=1, **PLAIN); b['smooth'] = 70
    for y in (-1.05, -.62, -.2, .24, .66, 1.08): b = p.box((.15, r.uniform(.30, .38), .19), SN, SNOW_TOP, at=(-HX - .05, y, .085), rot=(r.uniform(-4, 4), 0, 0), bevel=.045, wonky=.02, snow=1, **PLAIN); b['smooth'] = 70
    p.lathe([(.115, 0), (.10, .05), (.001, .075)], SN, SNOW_TOP, at=(-1.05, .22, 2.42), seg=9, snow=1, smooth=180, **PLAIN)
    print('tent', p.tri_count()); p.finish(budget=5000)


# ================================================================ the dog sledge
def sf_sledge():
    p = Prop('sf_sledge', kind='prop', seed=33); r = p.rnd; ASH, G = '#c98f52', 'glow_ffb45a'
    for y in (-.36, .36):
        p.tube([(-1.30, y, .05), (.55, y, .05), (.98, y, .09), (1.20, y, .20), (1.31, y, .38), (1.29, y, .54), (1.19, y, .60)], [.034, .034, .034, .033, .031, .029, .026], WD, ASH, seg=5, smooth=60, wear=.2, dirt=.2)
        for x in (-.95, .05, .85): p.tube([(x, y, .05), (x, y * .97, .30)], .030, WD, ASH, seg=5, caps=False, dirt=.2); p.cyl(.044, .07, CV, '#efd9a8', at=(x, y, .24), seg=5, bevel=0, **PLAIN)
    p.tube([(1.29, -.42, .53), (1.30, .42, .53)], .026, WD, ASH, seg=5, wear=0, dirt=0)
    for x in (-.95, -.45, .05, .5, .95): p.box((.09, .84, .045), WD, ASH, at=(x, 0, .305), bevel=.0, dirt=.2)
    # the load under its tarpaulin: bedrolls and boxes push it out
    LU = [(-.72, 0, .26, .55, .16), (-.12, -.1, .16, .5, .03), (.38, .05, .26, .5, .13), (.88, 0, .2, .5, -.02)]
    def T(u, v, out=0.0):           # u 0..1 along, v 0..1 from the front hem over the top to the back hem
        x = -1.20 + 2.30 * u; a = v * 2 - 1; s = -1 if a < 0 else 1; b = abs(a); hem = .34 + .035 * math.sin(u * 23 + s)
        if s < 0: hem += .20 * math.exp(-((x - .74) / .20) ** 2)                 # lifted at one corner; somebody is looking out
        top = .915 + sum(h * math.exp(-((x - cx) / w) ** 2) for cx, _, w, _, h in LU) * .55 - .10 * float(sm(.90, 1.10, x)) - .05 * float(sm(-1.05, -1.2, x))
        k = math.sin(u * 2.3 * 8.5 + s * 1.5 + 2 * nz((x * 2, 0, s), 1, 3)); wide = .435 + .018 * k * float(sm(.35, 1, b))
        if b < .40: y = b / .40 * wide * .86; z = top - .035 * (b / .4) ** 2 * (1 + .4 * k)
        else:
            t = (b - .40) / .60; e = min(1, t / .22); y = wide * (.86 + .14 * math.sin(e * math.pi / 2)) + .012 * math.sin(t * 9 + x * 4); z = top - .035 - .065 * (1 - math.cos(e * math.pi / 2)) - (top - .10 - hem) * max(0, (t - .10) / .90)
        q = V3(x, s * y, z); n = V3(0, s * (0 if b < .2 else .3 if b < .4 else 1), 1 if b < .4 else .12).normalized(); return q + n * out
    tc = lin('#b98a4c'); st = lin('#6e4c2c')
    def tt(u, v, q): c = tc * (1 + .22 * nz((q.x * 2, q.y * 2, q.z * 2), 1, 4)); c = c + (st - c) * float(sm(.18, .50, nz((q.x * 1.3, q.y * 1.3, q.z * 1.6), 1, 9))) * .7; return c + (lin('#d5e6f2') - c) * float(sm(.58, .34, q.z)) * .35
    tarp = sheet(p, 19, 12, T, CV, WHITE, tint=tt, dirt=0, wear=0, vary=0); hard = [tarp]
    for s, u in ((-1, 0), (1, 1)):          # closed ends, tucked in like a parcel
        L = [T(u, j / 12) for j in range(13)]; c = V3(L[0].x + s * .015, 0, .62); V = L + [c + (q - c) * .5 + X * s * .03 for q in L] + [c]; F = [(j, j + 1, 14 + j, 13 + j) for j in range(12)] + [(13 + j, 14 + j, 26) for j in range(12)]; F = F if s > 0 else [f[::-1] for f in F]
        p.mesh(V, F, CV, WHITE, tint=[tt(0, 0, q) * .85 for q in V], smooth=50, **PLAIN)
    p.box((2.2, .70, .50), WD, '#3a2a22', at=(-.05, 0, .59), bevel=0, **PLAIN)
    p.tube([(.20, -.27, 1.03), (.90, -.22, 1.00), (1.12, -.20, 1.01), (1.25, -.19, 1.05), (1.32, -.185, 1.13)], [.045, .045, .044, .038, .015], WD, '#e0563c', seg=4, smooth=30, **PLAIN)
    # diamond hitch
    def over(u0, u1, r_=.021, n=10, col='#f7e2b4'): p.tube([T(u0 + (u1 - u0) * i / n, .03 + .94 * i / n, .020) for i in range(n + 1)], r_, CV, col, seg=3, caps=False, smooth=80, **PLAIN)
    for a, b in ((.06, .50), (.50, .06), (.50, .94), (.94, .50)): over(a, b)
    # bedroll ends and a fuel tin at the back, a ski along the far side, one along the near side
    def roll(x, y, z, R, c1, c2, s=-1):
        p.cyl(R, .16, CV, c1, at=(x, y, z), rot=(0, 90, 0), seg=10, bevel=.02, **PLAIN); M = lambda a, b: V3(x + s * .083, y + a, z + b); q = []
        for i in range(12): t = i / 11; a = t * math.pi * 3.6; q.append(M(R * .86 * (1 - t * .85) * math.cos(a), R * .86 * (1 - t * .85) * math.sin(a)))
        p.tube(q, .012, CV, c2, seg=3, caps=False, **PLAIN)
    roll(-1.24, -.20, .52, .155, '#cf4a3a', '#ffd9a0'); roll(-1.24, .17, .50, .145, '#4d86a8', '#e8f2ea'); roll(-1.23, -.02, .76, .13, '#e2b24a', '#8c4a2a')
    for s, z, c in ((1, .47, '#e0563c'),):
        P = [(-1.0, s * .475, z), (.45, s * .475, z), (.86, s * .472, z + .015), (1.05, s * .46, z + .07), (1.13, s * .45, z + .16)]; V = [Vector(q) + V3(-.35 * (h > 0) * (i == 4) * .1, 0, h * (.040 if i < 4 else .018)) for i, q in enumerate(P) for h in (-1, 1)] if s > 0 or True else 0
        if s > 0: p.mesh([v + Y * .006 for v in V], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(4)], WD, c, uv=[(0, 0), (0, .08), (.5, .08), (.5, 0)] * 4, **PLAIN)
    # fuel tin on the near side, strapped on over the hem
    fx = -.86; p.box((.30, .15, .36), WD, '#c8483a', at=(fx, -.425, .54), bevel=.022, dirt=.2, wear=.5); p.box((.20, .010, .07), WD, '#f2e3c0', at=(fx, -.501, .46), bevel=0, **PLAIN); p.cyl(.03, .05, WD, '#e8d9b8', at=(fx + .07, -.43, .74), seg=7, **PLAIN)
    p.tube([(fx - .165, -.44, .62), (fx - .15, -.512, .62), (fx + .15, -.512, .62), (fx + .165, -.44, .62)], .016, CV, '#f7e2b4', seg=3, caps=False, **PLAIN)
    # the owl. It is stuffed. Probably.
    O = V3(.74, -.375, .47); B = '#d29a62'
    p.blob(.150, CV, B, at=O + V3(0, .0, -.05), scale=(1.0, .72, 1.05), sub=2, amp=.05, ao=.35, bottom='#f6e2b8', **PLAIN); p.blob(.125, CV, B, at=O + V3(0, -.03, .085), scale=(1.12, .80, .92), sub=2, amp=.03, ao=.35, **PLAIN)
    for s in (-1, 1):
        q = O + V3(s * .056, -.118, .095); p.lathe([(.058, 0), (.050, .014), (.001, .016)], CV, '#efdcb4', at=q, rot=(90, 0, s * 12), seg=8, **PLAIN); p.lathe([(.040, .014), (.034, .026), (.001, .028)], CV, '#ffc02e', at=q, rot=(90, 0, s * 12), seg=7, **PLAIN); p.lathe([(.019, .026), (.001, .036)], CV, '#0b0d12', at=q, rot=(90, 0, s * 12), seg=6, **PLAIN)
        p.tube([O + V3(s * .07, -.05, .165), O + V3(s * .108, -.06, .235)], [.030, .003], CV, B, seg=4, caps=False, **PLAIN)
    p.tube([O + V3(0, -.125, .085), O + V3(0, -.160, .062), O + V3(0, -.148, .028)], [.018, .014, .002], CV, '#4a4038', seg=4, **PLAIN)
    # handles and the lamp; harness in a coil on the nose
    for y in (-.36, .36): p.tube([(-1.02, y, .10), (-1.27, y, .60), (-1.33, y, 1.02)], .024, WD, ASH, seg=5, wear=0, dirt=.1)
    p.tube([(-1.33, -.40, 1.0), (-1.34, .40, 1.0)], .024, WD, ASH, seg=5, **PLAIN); lantern(p, (-1.335, -.40, .97), .72, G)
    for i in range(3): ring(p, (1.09 + .01 * i, .04 - .03 * i, .40 + .045 * i), (.10 * i, .05, 1), .165 - .012 * i, .024, 8, ('#c9553f', '#d9a45a', '#c9553f')[i], seg=4)
    p.tube([(1.20, -.10, .42), (1.31, -.18, .30), (1.33, -.22, .10), (1.27, -.33, .03)], .018, CV, '#c9553f', seg=4, smooth=80, **PLAIN)
    # snow: packed solid between the runners, a cap on the load
    p.snow_lumps([(x, 0, .05, .42, .40, .25) for x in (-.95, -.45, .05, .5, .88)] + [(-.6, -.38, .0, .6, .11, .16), (.45, -.38, .0, .6, .11, .17), (-.4, .38, .0, .6, .11, .17), (.5, .38, .0, .5, .11, .15)], blend=.10, rough=.018, tris=170)
    p.snow_cap([tarp], depth=.095, overhang=.35, angle=36, patchy=.30, tris=260)
    p.bend(p.snow, lambda v: V3(max(-1.33, min(1.33, v.x)), max(-.49, min(.49, v.y)), v.z if v.z < 1.06 else 1.06 + (v.z - 1.06) * .4))
    print('sledge', p.tri_count()); p.finish(budget=3040)


# ================================================================ letters
def letters(p, text, size, fn, mat, color, font=None, **kw):
    """Painted text laid on a surface: fn(a, b) -> point, a and b in metres from the middle of the line. Flat faces only."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.size = size; cu.resolution_u = 1; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.fill_mode = 'FRONT'
    if font and os.path.exists(font): cu.font = bpy.data.fonts.load(font)
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    P = [(v.co.x, v.co.y) for v in me.vertices]; F = [tuple(f.vertices) for f in me.polygons]; bpy.data.objects.remove(ob, do_unlink=True); V = [Vector(fn(a, b)) for a, b in P]; out = []
    for f in F:
        a = sum(P[f[i]][0] * P[f[(i + 1) % len(f)]][1] - P[f[(i + 1) % len(f)]][0] * P[f[i]][1] for i in range(len(f)))
        if abs(a) > 1e-9: out.append(f if a > 0 else f[::-1])
    return p.mesh(V, out, mat, color, uv=[P[i] for f in out for i in f] if mat.startswith('srf_') else None, **{**PLAIN, 'ao': .3, **kw})


# ================================================================ barrels
def sf_barrels():
    p = Prop('sf_barrels', kind='prop', seed=41); r = p.rnd; RU, H = 'srf_rust', .90
    rad = lambda z: .295 + .072 * math.sin(math.pi * min(1, max(0, (z + .06) / (H + .12)))) ** .8
    lids = []
    for bi, (cx, turn, tone) in enumerate(((-.42, .12, '#b87640'), (.42, .52, '#a4683a'))):
        n = 12; zs = [0, .14, .34, .56, .77, H]; V, F, C, uv = [], [], [], []; base = lin(tone)
        for k in range(n):
            a0 = turn + 2 * math.pi * k / n; a1 = turn + 2 * math.pi * (k + 1) / n; t = r.uniform(.74, 1.22); hue = np.array([1 + r.uniform(-.05, .05), 1, 1 - r.uniform(0, .10)]); uo = r.random() * 3
            for e, a, dr, dk in ((0, a0, -.014, .30), (1, a0 + .055, .004, 1), (2, a1 - .055, .004, 1.08), (3, a1, -.014, .30)):
                for z in zs: q = rad(z) + dr; V.append((cx + q * math.cos(a), q * math.sin(a), z)); C.append(np.clip(base * t * hue * dk * (.60 + .45 * z / H) + lin('#bfe0f2') * .5 * float(sm(.30, .0, z + .08 * nz((a * 2, z * 3, bi), 1, 4))), 0, 1))
            b = k * 4 * len(zs); m = len(zs)
            for e in range(3):
                for i in range(m - 1): F.append((b + e * m + i, b + (e + 1) * m + i, b + (e + 1) * m + i + 1, b + e * m + i + 1)); uv += [(zs[i] + uo, e * .05), (zs[i] + uo, e * .05 + .05), (zs[i + 1] + uo, e * .05 + .05), (zs[i + 1] + uo, e * .05)]
        ob = p.mesh(V, F, WD, WHITE, tint=C, smooth=60, wear=0, dirt=0, vary=0); ob.data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(uv, np.float32).ravel())
        for z, w, dz in ((.075, .060, 0), (.25, .052, .01), (.665, .052, -.01), (.835, .060, 0)):
            p.lathe([(rad(z - w / 2) + .002, -w / 2), (rad(z - w / 2) + .018, -w / 2 + .004), (rad(z + w / 2) + .018, w / 2 - .004), (rad(z + w / 2) + .002, w / 2)], RU, r.choice(('#a8623c', '#8d5236', '#b8744a')), at=(cx, 0, z), rot=(dz * 90, dz * 60, r.uniform(0, 40)), seg=12, smooth=50, wear=0, dirt=.1, vary=.2)
        lids.append(p.cyl(.292, .05, WD, tone, at=(cx, 0, H - .055), seg=13, bevel=0, wear=0, dirt=0)); p.lathe([(rad(H) + .006, H - .03), (rad(H) - .002, H + .006), (.264, H + .006), (.262, H - .04)], WD, '#d39a5c', at=(cx, 0, 0), rot=(0, 0, 14 * bi), seg=13, smooth=30, **PLAIN)
        # stencils, front and back
        on = lambda sgn, z0, e=.013, cx=cx: lambda a, b: (lambda R, t: V3(cx + sgn * (R + e) * math.sin(t), -sgn * (R + e) * math.cos(t), z0 + b))(rad(z0 + b), a / .36)
        for sg in (1, -1):
            if bi == 0: letters(p, 'SALT', .175, on(sg, .545), WD, '#fff3d8'); letters(p, 'PORK', .175, on(sg, .39), WD, '#fff3d8')
            else:
                letters(p, 'LIME JUICE', .092, on(sg, .345), WD, '#e4ff9a'); f = on(sg, .53, .022); g = on(sg, .53, .032); K = WHITE
                poly(p, [(-.052, -.085), (.052, -.085), (.058, -.035), (.092, -.01), (.10, .045), (.07, .09), (.0, .108), (-.07, .09), (-.10, .045), (-.092, -.01), (-.058, -.035)], f, WD, '#fff3d8')
                for s in (-1, 1): poly(p, circle(.025, 6, c=(s * .040, .022)), g, WD, '#23170f')
                poly(p, [(0, .0), (-.012, -.020), (.012, -.020)], g, WD, '#23170f')
                poly(p, [(-.050, -.030), (-.024, -.052), (.024, -.052), (.050, -.030), (.052, -.040), (.028, -.066), (-.028, -.066), (-.052, -.040)], g, WD, '#23170f')
    # bung with a frozen dribble; something got out before it set
    for cx, a, z in ((-.42, -68, .50), (.42, 68, .56)):
        t = math.radians(a); d = V3(math.sin(t), -math.cos(t), 0); q = V3(cx, 0, z) + d * (rad(z) + .01); p.cyl(.030, .05, WD, '#e0b070', at=q, rot=(90, 0, a), seg=7, bevel=.008, **PLAIN)
        dn = [V3(cx, 0, zz) + d * (rad(zz) + e) for zz, e in ((z - .02, .03), (z - .14, .022), (z - .27, .034), (z - .38, .018))]; p.tube(dn, [.016, .024, .020, .004], IC, '#e6ffd0' if cx > 0 else '#cdefff', seg=5, smooth=90, **PLAIN)
    # rope that ties the two together, in a figure of eight
    R_ = .390; P = []
    for i in range(12): a = math.radians(50 + 260 * i / 11); P.append((-.42 + R_ * math.cos(a) * .985, R_ * math.sin(a) * .985, .735 + .012 * math.sin(i)))
    Q = [(.42 - (x + .42), -y, .735 + .010 * math.sin(k * 2)) for k, (x, y, z) in enumerate(P)]
    p.tube(P + [(0, 0, .745)] + Q + [(0, 0, .74), P[0]], .024, WD, '#e3c48c', seg=3, caps=False, smooth=90, **PLAIN)
    # what is left of supper, and a cushion of snow
    c = V3(-.42, -.02, H - .025); p.lathe([(.150, .002), (.190, .034), (.185, .040), (.150, .020), (.135, .012), (.001, .010)], RU, '#dbe6ee', at=c, seg=12, smooth=40, **PLAIN)
    p.lathe([(.158, .012), (.13, .034), (.05, .046), (.001, .044)], IC, '#d6f4ff', at=c, seg=9, smooth=90, **PLAIN)
    fk = [c + V3(-.02, .01, .035), c + V3(.05, .02, .055), c + V3(.13, .035, .10), c + V3(.20, .05, .125)]; p.tube(fk, [.012, .009, .009, .013], RU, '#e6eef4', seg=4, **PLAIN)
    for k in (-1, 0, 1): p.tube([fk[0] + V3(.015, k * .016, 0), fk[0] + V3(-.07, k * .020, .012)], [.007, .004], RU, '#e6eef4', seg=3, caps=False, **PLAIN)
    for e, w in ((.215, .060),): loaf(p, [c + V3(.225 * math.cos(math.radians(a)), .225 * math.sin(math.radians(a)), .0) for a in range(70, 291, 28)], .055, .055, seg=4)
    p.lathe([(.300, -.045), (.330, -.015), (.322, .025), (.26, .062), (.14, .088), (.001, .094)], SN, SNOW_TOP, at=(.42, 0, H + .005), seg=16, wobble=.05, snow=1, smooth=180, **PLAIN)
    # cracked white ice gripping their feet
    for cx, s0 in ((-.42, -1), (.42, 1)):
        n = 8
        for i in range(n):
            a0 = 2 * math.pi * i / n + .15; a1 = a0 + 2 * math.pi / n - .07; am = (a0 + a1) / 2
            if abs(math.cos(am) + s0) < .35 and abs(math.sin(am)) < .5: continue
            ro = r.uniform(.425, .475); h = r.uniform(.05, .125); c0 = lin('#eefaff'); c1 = lin('#57b6da'); pt = lambda R, a, z: V3(cx + R * math.cos(a), R * math.sin(a), z)
            V = [pt(.33, a0, h * 1.5), pt(.33, a1, h * 1.35), pt(ro - .03, a1, h * .75), pt(ro + r.uniform(-.02, .02), am, h * .7), pt(ro - .03, a0, h * .8), pt(ro, a1, -.04), pt(ro + .03, am, -.04), pt(ro, a0, -.04), pt(.33, a0, -.04), pt(.33, a1, -.04)]
            orient(p.mesh(V, [(0, 1, 2, 3, 4), (4, 3, 6, 7), (3, 2, 5, 6), (2, 1, 9, 5), (0, 4, 7, 8), (5, 9, 8, 7, 6), (1, 0, 8, 9)], IC, WHITE, tint=[c0] * 5 + [c1] * 5, smooth=25, ao=.5, **PLAIN))
    print('barrels', p.tri_count()); p.finish(budget=3000)


# ================================================================ the low ridge, 44 copies
def sf_ridge_low():
    p = Prop('sf_ridge_low', kind='repeat', seed=52); r = p.rnd; HY = .50
    # a core of wind-packed snow, its ends cut flat so the next copy carries on
    n, xs = 10, [-1.64 + 3.28 * i / 10 for i in range(11)]; V, F = [], []
    prof = [(-.66, -.08), (-.52, .13), (-.41, .36), (-.24, .66), (-.12, .95), (.12, .95), (.24, .66), (.41, .36), (.52, .13), (.66, -.08)]; m = len(prof)
    for i, x in enumerate(xs):
        e = float(sm(0, .35, 1.64 - abs(x)))
        for y, z in prof: k = 1 + e * .45 * nz((x * 1.5, y * 1.4, z * 1.2), 1, 2); V.append((x, y * (1 + (k - 1) * .3), z * k if .05 < z < .5 else z))
    F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n) for j in range(m - 1)] + [tuple(range(m))[::-1], tuple(n * m + j for j in range(m))]
    orient(p.mesh(V, F, SN, SNOW_TOP, snow=True))
    # plates shoved up through it: thick, broken, blue where they cracked
    deep, mid, rim, wh = lin('#1b86b6'), lin('#6fcbe6'), lin('#f4fdff'), lin('#cfe9f6')
    def plate(x, y, w, h, t, tilt, roll, yaw):
        j = lambda a: r.uniform(-a, a); O = [(-.5, 0), (.5, 0), (.53 + j(.05), .50 + j(.1)), (.36 + j(.08), .94 + j(.06)), (-.12 + j(.12), 1.0), (-.50 + j(.05), .66 + j(.1))]; V, C, F = [], [], []; k = len(O)
        for q, yy, c0, c1 in ((1, -.5, mid, rim), (1, .5, mid, rim)):
            for a, b in O: V.append((a * w, yy * t + j(.012), b * h)); C.append((c0 + (c1 - c0) * min(1, b * 1.15)).clip(0, 1))
        for yy, s in ((-.42, 0), (.42, k)): V.append((j(.05) * w, yy * t, .40 * h)); C.append(deep + (mid - deep) * .45)
        F = [(i, (i + 1) % k, 2 * k) for i in range(k)] + [(k + (i + 1) % k, k + i, 2 * k + 1) for i in range(k)] + [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(1, k)]
        ob = orient(p.mesh(V, F, IC, WHITE, tint=C, smooth=22, wear=0, dirt=0, vary=.10, ao=.8)); return p.place(ob, (x, y, -.03), (tilt, roll, yaw))
    ice = []
    for x, y, w, h, t, a, b, c in ((-1.36, -.36, .70, .94, .18, 14, 16, 8), (-.72, -.41, .92, 1.10, .20, 16, 24, -6), (.72, -.42, .96, 1.12, .21, 17, 25, -7), (1.34, -.36, .62, .90, .17, 12, 14, 6),
                                   (1.36, .36, .70, .94, .18, -14, -16, 8), (.72, .41, .92, 1.10, .20, -16, -24, -6), (-.72, .42, .96, 1.12, .21, -17, -25, -7), (-1.34, .36, .62, .90, .17, -12, -14, 6)):
        ice.append(plate(x, y, w, h, t, -a, b, c))
    p.bend(ice, lambda v: V3(max(-1.63, min(1.63, v.x)), max(-.54, min(.54, v.y)), v.z if v.z < .97 else .97 + (v.z - .97) * .25))
    # and thick rounded snow over the top of everything
    P = [(-1.64 + 3.28 * i / 16, .06 * math.sin(i * 1.7) * (0 < i < 16), .965 - .035 * (0 < i < 16) * (.5 + .5 * math.sin(i * 1.27))) for i in range(17)]
    loaf(p, P, [.24] + [.24 + .075 * math.sin(i * 1.9) for i in range(1, 16)] + [.24], [.12] * 17, seg=6, lumpy=.0, ends=False)
    print('ridge', p.tri_count()); p.finish(budget=1200)


# ================================================================ a penguin
def sf_penguin():
    p = Prop('sf_penguin', kind='repeat', seed=61); FU = 'srfw_fur'; LE = 'srfw_leather'; KN = 'srfw_knit'
    #       z    half width  depth front  depth back   middle y (front is -Y)
    R = [(.035, .095, .085, .100, .015), (.075, .142, .130, .125, .005), (.15, .172, .162, .140, 0), (.25, .178, .168, .138, 0), (.35, .166, .152, .128, .004), (.44, .142, .126, .112, .008), (.51, .112, .100, .096, .010), (.565, .090, .086, .090, .006), (.62, .092, .092, .096, -.004), (.675, .090, .092, .094, -.010), (.73, .070, .072, .074, -.010), (.765, .036, .038, .038, -.008)]
    back, cream, warm, frost = lin('#2f4a72'), lin('#fff3da'), lin('#ffc548'), lin('#e4f0fb'); n = 16
    def at(k, z, wd, f, b, my):      # k around, 0 = front
        a = 2 * math.pi * k / n; s, c = math.sin(a), math.cos(a); return V3(wd * s * (1 + .06 * abs(s) * (1 - abs(c))), my - (f if c > 0 else b) * c, z)
    def on(k, z, e=0.0):             # a point on the finished body, e outside it
        for a, b in zip(R, R[1:]):
            if z <= b[0]: t = (z - a[0]) / (b[0] - a[0]); q = [a[i] + (b[i] - a[i]) * t for i in range(5)]; return at(k, z, q[1] + e, q[2] + e, q[3] + e, q[4])
    front = 3                        # columns each side of the middle that are pale
    V, C, F, N_ = [], [], [], []
    def strip(ks, col):
        b = len(V); w = len(ks)
        for z, wd, f, bk, my in R:
            for k in ks:
                kk = k
                if col == 1 and abs(k) == front or col == 0 and (k in (front, n - front)):      # the edge of the bib wanders in and out, and pinches at the neck
                    d = {0: .6, 1: .35, 2: 0, 3: -.1, 4: 0, 5: .35, 6: .8, 7: 1.3, 8: 1.9, 9: 2.3, 10: 2.6, 11: 2.8}[R.index((z, wd, f, bk, my))]; kk = (front - d) * (1 if k == front else -1)
                elif col == 1: d = {7: .43, 8: .63, 9: .77, 10: .87, 11: .93}.get(R.index((z, wd, f, bk, my)), 0); kk = k * (1 - d)
                q = at(kk, z, wd, f, bk, my); V.append(q); N_.append(V3(q.x / wd ** 2, (q.y - my) / f ** 2, 0).normalized() + Z * (.55 if z > .70 else -.5 if z < .09 else .25 if z > .30 and z < .55 else 0))
                if col == 1: c = cream + (warm - cream) * float(sm(.36, .50, z)) * .95; c = c + (back * .8 - c) * float(sm(.60, .68, z)); c = c + (frost - c) * .7 * float(sm(.70, .77, z)); c = c * (.80 + .2 * float(sm(.03, .2, z)))
                else: c = back * (1 + .30 * nz(q, 14, 1)) + (lin('#5d86b8') - back) * .35 * float(sm(.55, .3, z)); c = c + (frost - c) * float(np.clip(sm(.66, .77, z) * .75 + .75 * math.exp(-((z - .47) / .05) ** 2) * (.6 + nz(q, 22, 5)), 0, .9))
                C.append(c.clip(0, 1))
        for j in range(len(R) - 1):
            for i in range(w - 1): F.append((b + j * w + i, b + j * w + i + 1, b + (j + 1) * w + i + 1, b + (j + 1) * w + i))
    strip(list(range(-front, front + 1)), 1); strip(list(range(front, n - front + 1)), 0)
    N_ = [q.normalized() for q in N_]
    F = [f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).dot(N_[f[0]] + N_[f[2]]) >= 0 else f[::-1] for f in F]
    top = len(V); V.append(V3(0, -.008, .782)); C.append(frost); N_.append(Z.copy()); b = (n // 2 * 0) + len(R) * (2 * front + 1); w = n - 2 * front + 1; last = b + (len(R) - 1) * w; F += [(last + i, last + i + 1, top) for i in range(w - 1)]
    la = (len(R) - 1) * (2 * front + 1); F += [(la + i, la + i + 1, top) for i in range(2 * front)]
    F = [f if len(f) == 4 or (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).z > 0 else f[::-1] for f in F]
    p.mesh(V, F, FU, WHITE, tint=C, normals=N_, wear=0, dirt=.15, vary=0, ao=.8)
    # cheek patches, eyes, beak: chin up, unimpressed
    for s in (-1, 1):
        f = lambda e, s=s: lambda a, b: on(s * (3.35 + a), .640 + b, e); poly(p, [(-.55, .012), (-.35, -.030), (.15, -.045), (.60, -.020), (.72, .012), (.35, .030), (-.2, .034)], f(.004), FU, '#ffb62e', flip=s < 0)
        q = on(s * 2.0, .688, -.003); p.blob(.0165, LE, '#0c1016', at=q, sub=1, amp=0, **PLAIN); p.blob(.0055, LE, '#ffffff', at=q + V3(s * .004, -.014, .008), sub=0, amp=0, ao=0, **PLAIN)
        p.tube([on(s * 1.25, .700, .004), on(s * 2.0, .716, .006), on(s * 2.8, .710, .002)], [.004, .008, .003], FU, '#22365a', seg=4, caps=False, **PLAIN)
    p.tube([(0, -.075, .668), (0, -.125, .682), (0, -.172, .690), (0, -.196, .684)], [.036, .025, .013, .002], LE, '#38404e', seg=6, smooth=80, **PLAIN); p.tube([(0, -.080, .650), (0, -.130, .667), (0, -.165, .677)], [.026, .017, .003], LE, '#ff8a2a', seg=5, smooth=80, **PLAIN)
    # flippers, held a little away, as if the snow were beneath them
    for s in (-1, 1):
        L = [(.128, .485, .034, .022), (.180, .42, .052, .020), (.212, .33, .054, .017), (.228, .24, .042, .013), (.236, .185, .014, .006)]; V, F, C = [], [], []
        for x, z, w, t in L:
            for y, dx in ((-w, 0), (0, t), (w, 0), (0, -t)): V.append((s * (x + dx), .012 + y, z)); C.append(back * (.95 if dx >= 0 else 1) if dx >= 0 and y == 0 or y else cream * .9)
        for i in range(4):
            for k in range(4): F.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k))
        F += [(0, 1, 2, 3), (16, 17, 18, 19)]; orient(p.mesh(V, F, FU, WHITE, tint=C, smooth=70, ao=.7, **PLAIN))
        # feet: three broad toes
        fx = s * .078; V = [(fx, .03, .060), (fx - .038, .02, .012), (fx + .038, .02, .012), (fx - .062, -.150, .010), (fx - .030, -.130, .010), (fx, -.185, .010), (fx + .030, -.130, .010), (fx + .062, -.150, .010), (fx - .045, -.10, .036), (fx, -.115, .040), (fx + .045, -.10, .036), (fx, .06, .012)]
        orient(p.mesh(V, [(0, 1, 3, 8), (0, 8, 4, 9), (8, 3, 4), (0, 9, 6, 10), (9, 4, 5), (9, 5, 6), (0, 10, 7, 2), (10, 6, 7), (0, 2, 11), (0, 11, 1), (1, 11, 2, 7, 6, 5, 4, 3)], LE, '#ff8a30', smooth=40, **PLAIN))
    p.mesh([(-.06, .115, .075), (.06, .115, .075), (0, .175, .012), (0, .10, .015), (0, .12, .10)], [(0, 3, 2), (3, 1, 2), (4, 0, 2), (1, 4, 2)], FU, '#2f4a72', smooth=60, **PLAIN)
    # scarf, dull mustard, knitted by somebody aboard
    MU, DK = '#e0a52c', '#b57d1c'; K = 14; V, F, C = [], [], []
    for i in range(K):
        a = 2 * math.pi * i / K; d = V3(math.sin(a), -math.cos(a), 0); tilt = .018 * math.cos(a) * -1
        for rr, z in ((.088, .565), (.122, .555), (.128, .515), (.098, .500)): V.append(d * rr * V3(1, 1, 0).length / math.sqrt(2) + V3(0, .004, z + tilt)); C.append(lin(MU if i % 4 < 2 else DK) * (1.1 if z > .55 else .9))
    for i in range(K):
        for k in range(3): F.append((i * 4 + k, ((i + 1) % K) * 4 + k, ((i + 1) % K) * 4 + k + 1, i * 4 + k + 1))
    orient(p.mesh(V, F, KN, WHITE, tint=C, smooth=60, **PLAIN))
    for x, z1, y in ((.052, .330, -.158), (.090, .385, -.148)):
        for i in range(4): t0, t1 = i / 4, (i + 1) / 4; z0 = .525; P = lambda t: V3(x + .012 * t, -.118 + (y - .018 + .118) * min(1, t * 1.6), z0 + (z1 - z0) * t); a, b = P(t0), P(t1); w = .027 + .004 * t0; V = [a - X * w, a + X * w, b + X * (w + .001), b - X * (w + .001)]; V += [q + Y * .018 for q in V]; orient(p.mesh(V, [(0, 1, 2, 3), (1, 5, 6, 2), (4, 0, 3, 7)] + ([(3, 2, 6, 7)] if i == 3 else []), KN, MU if i % 2 == 0 else DK, smooth=30, **PLAIN))
    p.blob(.034, KN, MU, at=(.066, -.128, .520), scale=(1.1, .8, .9), sub=1, amp=.05, **PLAIN)
    print('penguin', p.tri_count()); p.finish(budget=1220)


# ================================================================ the gramophone
def sf_gramophone():
    p = Prop('sf_gramophone', kind='prop', seed=71); r = p.rnd; ME = 'srf_paint'; KN = 'srfw_knit'; OAK, BR = '#a8642f', '#ffc65a'
    # folded tartan blanket
    def tartan(x, y):
        c = lin('#c23a34'); s = lambda v, a, w: 1 if abs(((v + 5) % .15) - a) < w else 0
        c = c + (lin('#1f4f5e') - c) * .75 * (s(x, .04, .022) * .6 + s(y, .04, .022) * .6); return c + (lin('#ffe7b0') - c) * .8 * max(s(x, .12, .007), s(y, .12, .007))
    n = 14
    for z, w, d, a in ((.018, .262, .262, 1), (.050, .250, .252, -2)):
        V = [V3((-1 + 2 * i / n) * w, (-1 + 2 * j / n) * d, z + .016 + .004 * math.sin(i * .9 + j * .4)) for j in range(n + 1) for i in range(n + 1)] if a < 0 else []
        if a < 0: p.mesh(V, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n) if min(i, j, n - 1 - i, n - 1 - j) < 2], KN, WHITE, tint=[tartan(q.x, q.y) for q in V], smooth=80, **PLAIN)
        for s, ax in ((-1, 0), (1, 0), (-1, 1), (1, 1)):         # rounded edges
            m = 14; V = []
            for e, zz in ((0, .0165), (.012, 0), (0, -.0165)):
                for i in range(m + 1): u = -1 + 2 * i / m; q = V3(u * w, s * (d + e), z + zz) if ax else V3(s * (w + e), u * d, z + zz); V.append(q)
            orient(p.mesh(V, [(k * (m + 1) + i, k * (m + 1) + i + 1, (k + 1) * (m + 1) + i + 1, (k + 1) * (m + 1) + i) for k in range(2) for i in range(m)], KN, WHITE, tint=[tartan(q.x, q.y) for q in V], smooth=80, **PLAIN)) if s * (1 if ax else 1) > 0 else p.mesh(V, [(k * (m + 1) + i, k * (m + 1) + i + 1, (k + 1) * (m + 1) + i + 1, (k + 1) * (m + 1) + i)[::(-1 if ax else 1)] for k in range(2) for i in range(m)], KN, WHITE, tint=[tartan(q.x, q.y) for q in V], smooth=80, **PLAIN)
    # oak box with a plinth and a lid moulding
    z0 = .068; p.box((.44, .42, .035), WD, '#8d5026', at=(0, .01, z0 + .017), bevel=.010, dirt=0, wear=.5); p.box((.39, .37, .125), WD, OAK, at=(0, .01, z0 + .095), bevel=.008, dirt=0, wear=.4); p.box((.43, .41, .026), WD, '#8d5026', at=(0, .01, z0 + .168), bevel=.010, dirt=0, wear=.6)
    for x in (-.19, .19):
        for y in (-.17, .19): p.cyl(.017, .125, WD, '#c07a3c', at=(x, y, z0 + .095), seg=7, bevel=0, **PLAIN)
    top = z0 + .181
    p.box((.25, .012, .078), WD, '#ffcf66', at=(0, -.181, z0 + .097), bevel=.004, **PLAIN); letters(p, 'PLAY', .046, lambda a, b: V3(a, -.1890, z0 + .114 + b), WD, '#2a1608', ao=0); letters(p, 'LOUDER', .046, lambda a, b: V3(a, -.1890, z0 + .079 + b), WD, '#2a1608', ao=0)
    # record with a ring of snow on it, label, tone arm
    RC = V3(-.035, -.035, top); p.cyl(.152, .014, ME, '#5a5f68', at=RC + Z * .009, seg=16, bevel=.003, **PLAIN); p.cyl(.147, .008, ME, '#17181d', at=RC + Z * .020, seg=18, bevel=.002, **PLAIN); p.cyl(.050, .004, WD, '#e04a3a', at=RC + Z * .025, seg=12, bevel=0, **PLAIN); p.cyl(.006, .022, ME, BR, at=RC + Z * .032, seg=5, bevel=0, **PLAIN)
    loaf(p, [RC + V3(.112 * math.cos(math.radians(a)), .112 * math.sin(math.radians(a)), .022) for a in range(-40, 232, 30)], .026, .020, seg=4, lumpy=.35)
    # the horn: a morning glory, one petal the worse for wear
    A = V3(.115, .135, top); p.cyl(.030, .06, ME, BR, at=A + Z * .03, seg=9, bevel=.006, **PLAIN)
    path = curve([A + Z * .05, A + V3(.0, .02, .13), A + V3(-.015, .0, .215), A + V3(-.045, -.075, .265)], 3); p.tube(path, [.017, .017, .018, .018, .019, .020, .022, .024, .027, .031][:len(path)], ME, '#e8ae48', seg=8, smooth=80, **PLAIN)
    C0 = path[-1]; ax = V3(-.16, -1, .22).normalized(); ux = ax.cross(Z).normalized(); uz = ux.cross(ax).normalized(); PET = 9; K = PET * 3
    prof = [(.0, .029), (.045, .040), (.09, .058), (.13, .084), (.16, .118), (.178, .155), (.186, .186), (.180, .204)]; Vo, Co = [], []
    for j, (l, q) in enumerate(prof):
        f = j / (len(prof) - 1)
        for i in range(K):
            a = 2 * math.pi * i / K; pe = abs(math.sin(PET * a / 2)); rr = q * (1 + (.11 * f ** 2.2) * (pe ** .7 - .55)); ll = l + .016 * f ** 3 * (pe - .5); dent = math.exp(-((a - 2.15) / .26) ** 2) * f ** 2; rr *= 1 - .20 * dent; ll -= .030 * dent
            Vo.append(C0 + ax * ll + (ux * math.cos(a) + uz * math.sin(a)) * rr); groove = 1 - pe; Co.append(((lin('#ff8a08') * (1 - .55 * groove) * (.62 + .5 * f)) + lin('#ffd24a') * .8 * (j == len(prof) - 1)).clip(0, 1))
    F = [(j * K + i, j * K + (i + 1) % K, (j + 1) * K + (i + 1) % K, (j + 1) * K + i) for j in range(len(prof) - 1) for i in range(K)]
    fr = lin('#e8f6ff'); Ci = [c * .62 + (fr - c * .62) * float(np.clip(.80 * sm(1, 4, j) * sm(8.5, 5, j) + .4 * nz(Vo[j * K + i], 30, 3), 0, .12)) for j in range(len(prof)) for i, c in enumerate(Co[j * K:(j + 1) * K])]
    p.mesh([q - ax * .002 for q in Vo], [f[::-1] for f in F] if (Vo[F[0][1]] - Vo[F[0][0]]).cross(Vo[F[0][2]] - Vo[F[0][0]]).dot(Vo[F[0][0]] - C0 - ax * .02) < 0 else F, ME, WHITE, tint=Co, smooth=65, uv=[(Vo[i].x, Vo[i].z) for f in F for i in f], ao=.5, **PLAIN)
    FF = F if (Vo[F[0][1]] - Vo[F[0][0]]).cross(Vo[F[0][2]] - Vo[F[0][0]]).dot(Vo[F[0][0]] - C0 - ax * .02) < 0 else [f[::-1] for f in F]
    p.mesh([q + ax * .002 for q in Vo], FF, ME, WHITE, tint=np.clip(Ci, 0, 1), smooth=65, uv=[(Vo[i].x, Vo[i].z) for f in FF for i in f], ao=.8, **PLAIN)
    # tone arm from the elbow to the groove, with a fat sound box
    H = RC + V3(.062, .040, .060); p.tube(curve([A + Z * .062, A + V3(-.035, -.02, .085), H + V3(.03, .035, .02), H], 2), [.013, .012, .011, .011, .010, .010, .010][:7], ME, '#ffd98a', seg=6, smooth=80, **PLAIN); p.cyl(.030, .018, ME, '#eef2f6', at=H - Z * .008, rot=(70, 0, -40), seg=10, bevel=.005, **PLAIN); p.tube([H - Z * .012, RC + V3(.055, .030, .024)], .003, ME, '#eef2f6', seg=3, **PLAIN)
    # crank
    p.tube([(.195, .02, z0 + .10), (.232, .02, z0 + .10), (.240, .0, z0 + .06), (.244, -.035, z0 + .025)], .009, ME, '#c9ced6', seg=5, **PLAIN); p.tube([(.236, -.037, z0 + .025), (.274, -.037, z0 + .025)], [.013, .016], WD, '#e3b06a', seg=7, **PLAIN)
    # snow: along the top of the bell, on the box, on the blanket
    j = 5; arc = [Vo[j * K + i % K] + Z * .003 for i in range(int(K * .13), int(K * .40))]; loaf(p, arc, .020, .022, seg=4, lumpy=.3)
    for P, w, h in (([(-.20, .06, top), (-.195, .12, top), (-.16, .18, top), (-.08, .195, top), (.02, .20, top)], .024, .026), ([(-.245, -.12, .083), (-.24, -.19, .083), (-.20, -.235, .083), (-.10, -.24, .083)], .018, .018)): loaf(p, curve(P, 2), w, h, seg=4, lumpy=.4)
    print('gramophone', p.tri_count()); p.finish(budget=3050)


# ================================================================ a berg, far away
def sf_berg():
    p = Prop('sf_berg', kind='repeat', seed=81); r = p.rnd; lit, face, deep, turq = lin('#eef6ff'), lin('#cfe2ee'), lin('#93b8d2'), lin('#86d6d8')
    def block(outline, zt, base=1.05, step=1, seed=0, snow=1.0):
        """outline: [(x, y)] counter-clockwise from above; zt(x, y): height of the plateau. Sheer sides, fluted, with faint strata."""
        n = len(outline); cx = sum(q[0] for q in outline) / n; cy = sum(q[1] for q in outline) / n; V, C = [], []; lv = [(-2.0, base + .02), (.0, base), (.9, base - .012), (.36, 1.01), (.68, 1.0), (.95, 1.0), (1.0, .985)]; F = []
        for k, (h, q) in enumerate(lv):
            for i, (x, y) in enumerate(outline):
                top = zt(x, y); z = h if k < 3 else top * h; fl = 1 - .075 * (i % 2) * (k < 6); w = .75 * (2 < k < 6); V.append((cx + (x - cx) * q * fl + w * nz((x, y, k * 2.1), .35, 11), cy + (y - cy) * q * fl + w * nz((x, y, k * 2.1), .35, 12), z)); c = face + (deep - face) * (.85 * (i % 2) + .35 * float(sm(.7, .1, h if k > 2 else 0))); c = c + (lit - c) * (.55 if k == 6 else .18 * (k == 4)); c = turq * (.9 if k == 1 else 1.0) if k in (1, 2) else deep * .6 if k == 0 else c; C.append(c)
        F = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(6) for i in range(n)]
        p.mesh(V, F, SN, WHITE, tint=np.clip(C, 0, 1), smooth=22, wear=0, dirt=0, vary=0, ao=.5)
        S = [(x, y, zt(x, y) * .985 - .5 - .5 * nz((x, y, 6), .5, 5)) for x, y in [(cx + (a - cx) * 1.012, cy + (b - cy) * 1.012) for a, b in outline]] + [(cx + (a - cx) * .93, cy + (b - cy) * .90, zt(a, b) + 1.3) for a, b in outline] + [(cx + (a - cx) * .5, cy + (b - cy) * .5, zt(cx + (a - cx) * .5, cy + (b - cy) * .5) + 1.05) for a, b in outline] + [(cx, cy, zt(cx, cy) + 1.15)]
        G = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(2) for i in range(n)] + [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]
        if snow: p.mesh(S, G, SN, SNOW_TOP, snow=True)
    def ring_(pts, m, jit, seed):         # walk round a coarse outline and flute it
        o = []
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]; L = math.dist(a, b); k = max(1, round(L / m))
            for j in range(k): t = j / k; x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; o.append((x + jit * nz((x, y, seed), .45, 1), y + jit * nz((x, y, seed), .45, 7)))
        return o if len(o) % 2 == 0 else o[:-1]
    # the great table, tipped a little as it slumped
    main = ring_([(-10.5, -8.2), (-2, -9.6), (6, -8.4), (10.2, -7.6), (11, 2), (8, 8.6), (-4, 10.2), (-11, 7.0)], 2.5, 1.5, 0); block(main, lambda x, y: 11.0 + .10 * x + .05 * y + 2.6 * nz((x, y, 4), .16, 3) + 1.5 * float(sm(1.5, 3.2, x)))
    # it cracked: a lower slab has dropped away on the right
    slab = ring_([(12.0, -6.6), (15.8, -5.0), (16.4, 2), (13.2, 5.2), (12.0, 1.5)], 2.6, .8, 3); block(slab, lambda x, y: 8.4 - .5 * (x - 12) + .06 * y + 1.2 * nz((x, y, 2), .3, 3))
    # the spire at the far right, sharp and leaning
    sp = ring_([(16.6, -4.6), (20.6, -5.2), (22.6, -.5), (20.4, 3.6), (17.0, 2.4)], 2.6, .6, 5); n = len(sp); tip = (20.4, -.6, 17.2); V, C = [], []
    for k, (t, z) in enumerate(((1.08, -2), (1.04, 0), (1.02, .9), (.92, 5.0), (.74, 8.6), (.42, 12.4), (.20, 15.4))):
        for i, (x, y) in enumerate(sp): f = 1 - .16 * (i % 2); V.append((tip[0] + (x - tip[0]) * t * f - .06 * max(0, 9 - abs(z - 9)) * (k > 2), tip[1] + (y - tip[1]) * t * f, z + (2.2 * nz((x, y, k), .5, 2) if k > 2 else 0))); C.append((turq if k in (1, 2) else deep * .6 if k == 0 else face + (deep - face) * (.5 * (i % 2)) + (lit - face) * .10 * k).clip(0, 1))
    V.append(tip); C.append(lit); p.mesh(V, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(6) for i in range(n)] + [(6 * n + i, 6 * n + (i + 1) % n, 7 * n) for i in range(n)], SN, WHITE, tint=C, smooth=22, wear=0, dirt=0, vary=0, ao=.5)
    loaf(p, [(20.2, 1.6, 6.6), (20.5, .9, 9.8), (20.8, .2, 13.2)], [1.5, 1.1, .5], [.7, .6, .4], seg=4); loaf(p, [(17.6, -2.5, 6.4), (18.3, -1.8, 7.6), (18.9, -1.0, 9.2)], [.9, .8, .4], [.6, .5, .3], seg=4)
    # and at the other end an arch the sea began and did not finish: it reaches out, and stops short of its foot
    A = [(-8.6, .0, 8.4, 5.4), (-12.8, -.4, 9.0, 4.6), (-16.4, -.8, 8.4, 4.0), (-19.2, -1.0, 6.7, 3.7), (-20.6, -1.1, 4.9, 3.5), (-20.9, -1.1, 4.1, 3.1)]; V, C = [], []; m = 8
    for i, (x, y, z, q) in enumerate(A):
        nx, nz_ = (0, 1) if i < 2 else (-.45, .9) if i < 4 else (-.9, .42)
        for j in range(m): a = 2 * math.pi * j / m + .39; s, c = math.sin(a), math.cos(a); V.append((x + nx * s * q * .62, y + c * q * 1.05, z + nz_ * s * q * .62)); C.append((face + (deep - face) * float(sm(.2, -.8, s)) + (lit - face) * .7 * float(sm(.3, .9, s))).clip(0, 1))
    F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(5) for j in range(m)] + [tuple(5 * m + j for j in range(m))]; orient(p.mesh(V, F, SN, WHITE, tint=C, smooth=30, wear=0, dirt=0, vary=0, ao=.4))
    loaf(p, [(-9.5, 0, 11.3), (-12.8, -.6, 11.2), (-16.4, -1, 10.0), (-19.6, -1.2, 8.0), (-21.3, -1.2, 5.8)], [4.0, 3.7, 3.2, 2.6, 1.5], [1.7, 1.5, 1.3, 1.0, .6], seg=5)
    st = ring_([(-23.2, -3.6), (-18.0, -4.0), (-17.4, 1.4), (-22.0, 2.4)], 2.4, .5, 9); block(st, lambda x, y: 2.1 + .22 * (x + 20))
    print('berg', p.tri_count()); p.finish(budget=1220, ao_reach=6, off_centre=True)
