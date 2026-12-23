"""Frostmarket props, second artist. Each function builds one GLB; props/<name>.py calls it, so
`node tools/art/make.mjs fm_sleigh` works as for any other prop. Z up, metres, the front faces -Y."""
from kit import *
from trees import _Bag, _normals, _rings, bough

UP = Vector((0, 0, 1))
RED, GOLD, ICE, GREEN = '#b3202a', '#d9a03a', '#8fc7e6', '#2f6b4a'


class Prop(Prop):
    """The kit's Prop, but any part may be given its paint function (fn=) where it is made."""
    def _add(self, ob, mat, color, smooth=35, fn=None, **paint):
        super()._add(ob, mat, color, smooth, **paint)
        if fn: self.paint(ob, fn=fn)
        return ob


# ---------------------------------------------------------------- shared shapes
def slab(p, size, mat, col, at=(0, 0, 0), rot=(0, 0, 0), skip='', **kw):
    """A plain box without the sides named in skip ('+y' '-x' ...): 2 triangles a side, for things never seen close."""
    x, y, z = (s / 2 for s in size)
    V = [Vector((a * x, b * y, c * z)) for c in (-1, 1) for b in (-1, 1) for a in (-1, 1)]
    F = {'-z': (0, 2, 3, 1), '+z': (4, 5, 7, 6), '-y': (0, 1, 5, 4), '+y': (3, 2, 6, 7), '-x': (2, 0, 4, 6), '+x': (1, 3, 7, 5)}
    return p.place(p.mesh(V, [f for k, f in F.items() if k not in skip.split()], mat, col, **kw), at, rot)


def poly(p, pts, mat, col, at=(0, 0, 0), rot=(0, 0, 0), thick=0.0, **kw):
    """A flat shape facing -Y from (x, z) points, counter-clockwise as seen from the front. thick: gives it sides."""
    n = len(pts); V = [Vector((x, 0, z)) for x, z in pts]; F = [tuple(range(n))]
    if thick:
        V += [Vector((x, thick, z)) for x, z in pts]; F += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    kw.setdefault('wear', 0); kw.setdefault('smooth', 30)
    return p.place(p.mesh(V, F, mat, col, **kw), at, rot)


def ell(rx, rz, n=12, a0=0.0, x=0.0, z=0.0):
    return [(x + rx * math.cos(a0 + 2 * math.pi * i / n), z + rz * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def heart(s):
    return [(0, -1 * s), (.62 * s, -.28 * s), (.95 * s, .28 * s), (.80 * s, .72 * s), (.42 * s, .84 * s), (0, .48 * s), (-.42 * s, .84 * s), (-.80 * s, .72 * s), (-.95 * s, .28 * s), (-.62 * s, -.28 * s)]


def arch(w, h, n=6, z=0.0):
    """Door or window outline: straight sides, round top. h is the full height."""
    r = w / 2
    return [(-r, z), (r, z)] + [(r * math.cos(math.pi * i / n), z + h - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]


def staves(p, prof, n, mat, col, at=(0, 0, 0), groove=.014, gap=.16, tone=.16, rot=0.0, warm=None, **kw):
    """Coopered planks in one mesh: a groove, then a board whose tone differs from its neighbours."""
    V, F, T = [], [], []; m = len(prof)
    for k in range(n):
        q = 1 + p.rnd.uniform(-tone, tone); c = np.array([q * (1 + p.rnd.uniform(-.05, .05)), q, q * (1 + p.rnd.uniform(-.06, .06))])
        for j, (f, d, t) in enumerate(((0, groove, .34), (gap, 0, 1), (1 - gap * .15, 0, .94))):
            a = rot + 2 * math.pi * (k + f) / n
            for r, z in prof:
                V.append((math.cos(a) * (r - d), math.sin(a) * (r - d), z)); T.append(tuple(c * t))
    w = 3 * n
    for i in range(w):
        a, b = i * m, (i + 1) % w * m
        F += [(a + j, b + j, b + j + 1, a + j + 1) for j in range(m - 1)]
    return p.place(p.mesh(V, F, mat, col, tint=T, smooth=50, **kw), at)


def pillow(p, sx, sy, h, at=(0, 0, 0), rot=(0, 0, 0), n=12, sq=.5, over=.02, soft=.45, rings=3, lump=.18, dome=.0):
    """A soft pad of snow on a ledge sx by sy. sq: 1 = an ellipse, towards 0 = a rectangle."""
    sd = p.rnd.random() * 50; hx, hy = sx / 2, sy / 2; inset = min(hx, hy) * soft; prof = [(-over * .3, -.18), (-over, .38), (inset * .35, .86), (inset, 1.0)] if rings > 2 else [(-over, 0), (inset * .3, .8), (inset, 1.0)]
    V = [Vector((0, 0, h * (1.02 + dome)))]
    for ins, z in prof[::-1]:
        for k in range(n):
            a = 2 * math.pi * (k + .5) / n; c, s = math.cos(a), math.sin(a); q = 1 + lump * .5 * nz((c * 1.4, s * 1.4, sd))
            V.append(Vector((math.copysign(abs(c) ** sq, c) * (hx - ins * q), math.copysign(abs(s) ** sq, s) * (hy - ins * q), h * z * (1 + lump * nz((c * hx * 2, s * hy * 2, sd + 3))) if z > 0 else h * z)))
    F = _rings(n, len(prof)); N = _normals(V, F); low = [(1, 1, 1)] * (1 + n) + [(.98, .99, 1)] * n + [(.82, .90, 1.0)] * n + [(.62, .74, .95)] * n
    return p.place(p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q * .8 + UP * .25).normalized() for q in N], tint=low[:len(V)], snow=True), at, rot)


def ball(p, r, mat, col, at, seg=10, rings=5, cap=None, s=(1, 1, 1), **kw):
    pr = [(max(1e-4, r * math.sin(math.pi * i / rings)), -r * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
    kw.setdefault('wear', 0); kw.setdefault('dirt', 0)
    b = p.lathe(pr, mat, col, at=at, seg=seg, smooth=180, **kw)
    if s != (1, 1, 1):
        c = Vector(at); p.bend(b, lambda v: c + Vector(((v.x - c.x) * s[0], (v.y - c.y) * s[1], (v.z - c.z) * s[2])))
    if cap:
        p.cyl(r * .26, r * .3, mat, cap, at=(at[0], at[1], at[2] + r * 1.05), seg=6, bevel=0, wear=0, dirt=0)
    return b


def bulbs(p, pts, glow, r=.045, long=1.35, near=3.4):
    """Fairy lights, all in one mesh: rounder ones (18 triangles) below 3.4 m, 8 triangles each above."""
    V, F = [], []
    for q in pts:
        if q[2] < near:
            q = Vector(q); k = len(V); V += [q + UP * r * .95]
            for w, z in ((.92, .35), (.80, -.55)): V += [q + Vector((math.cos(a) * r * w, math.sin(a) * r * w, z * r * long)) for a in (i * math.pi / 3 for i in range(6))]
            F += [(k, k + 1 + i, k + 1 + (i + 1) % 6) for i in range(6)] + [(k + 1 + i, k + 7 + i, k + 7 + (i + 1) % 6, k + 1 + (i + 1) % 6) for i in range(6)]
            continue
        q = Vector(q); k = len(V); V += [q + Vector(d) * r for d in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, .9), (0, 0, -long))]
        F += [(k + i, k + (i + 1) % 4, k + 4) for i in range(4)] + [(k + (i + 1) % 4, k + i, k + 5) for i in range(4)]
    return p.mesh(V, F, glow, '#ffffff', smooth=180)


def star(p, R, r, t, mat, col, at, rot=(0, 0, 0), **kw):
    """Five fat ridged points."""
    V = [Vector((0, -t, 0)), Vector((0, t, 0))]; e = t * .28
    for i in range(10):
        a = math.pi / 2 + math.pi * i / 5; q = r if i % 2 else R; V += [Vector((q * math.cos(a), -e, q * math.sin(a))), Vector((q * math.cos(a), e, q * math.sin(a)))]
    F = []
    for i in range(10):
        a, b = 2 + 2 * i, 2 + 2 * ((i + 1) % 10); F += [(0, a, b)[::-1], (1, a + 1, b + 1), (a, a + 1, b + 1, b)]
    F = [f[::-1] for f in F]
    ob = p.mesh(V, F, mat, col, smooth=12, **kw); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    return p.place(ob, at, rot)


def wreath(p, at, R, r, n=14, seg=6, facing=1, bow=True, mat='srf_paint'):
    """A ring of fir, spiky on purpose, with a red bow. facing 1: towards -Y, -1: towards +Y."""
    V, F, T = [], [], []
    for i in range(n):
        a = 2 * math.pi * i / n; c = Vector((math.cos(a), 0, math.sin(a)))
        for k in range(seg):
            b = 2 * math.pi * (k + .5 * (i % 2)) / seg; q = r * (1.28 if (i + k) % 2 else .78)
            V.append(Vector((0, -math.sin(b) * q * .8, 0)) + c * (R + math.cos(b) * q)); e = .55 + .55 * ((i + k) % 2); T.append((e, e * 1.02, e * .8))
    for i in range(n):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg; c, d = ((i + 1) % n) * seg + k, ((i + 1) % n) * seg + (k + 1) % seg; F.append((a, b, d, c))
    ob = p.mesh(V, F, 'srfw_needle', '#3d7a50', tint=T, smooth=180, wear=0, dirt=0)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    p.place(ob, at)
    if bow:
        y = at[1] - facing * r * .9; z = at[2] - R
        for s in (-1, 1):
            poly2 = [(0, -.02), (s * .95 * r * 1.6, -.55 * r), (s * 1.9 * r, .15 * r), (s * 1.5 * r, 1.0 * r), (0, .02)]
            if (s < 0) == (facing > 0): poly2 = poly2[::-1]
            poly(p, poly2 if facing > 0 else poly2, mat, RED, at=(at[0], y, z), thick=.03 * facing)
        ball(p, r * .42, mat, '#c93038', (at[0], y - .01 * facing, z), seg=6, rings=3)


# ---------------------------------------------------------------- the great tree
def cone(z):
    return 1.85 - (z - 1.2) * (1.85 - .22) / 8.1


def fm_great_tree():
    p = Prop('fm_great_tree', kind='hero', seed=31); r = p.rnd; W = 'srf_paint'
    needles, white = _Bag(), _Bag()
    # boughs: short, overlapping, drooping; every tip ends on the cone that stops snowballs
    z, tier, ph = 1.62, 0, 0.0
    while z < 9.25:
        dr = .86 - .16 * (z - 1.5) / 8; t = (z - 1.5) / 7.8; R = cone(max(1.2, z - .3 * (1 - t))); b0 = R * (.46 - .25 * t); L = (R + .06 - b0) / (1 - .1 * dr)
        n = max(4, round(2 * math.pi * R / (1.0 - .30 * t))); ph += 2.4
        for k in range(n):
            a = ph + 2 * math.pi * (k + r.uniform(-.13, .13)) / n; LL = L * r.uniform(.93, 1.04); big = R > .75
            bough(r, needles, white, Vector((math.cos(a) * b0, math.sin(a) * b0, z + r.uniform(-.07, .07))), a, LL, math.pi * R / n * .92, dr * r.uniform(.9, 1.12),
                  (.135 - .05 * t) * r.uniform(.7, 1.25) if r.random() > .07 else 0, teeth=4 if big else 3, st=4 if z < 3 else 3 if big else 2, light=r.uniform(.92, 1.15), roll=r.uniform(-.1, .1), dark=.10 * (1 - t), shoulder=big)
        # a ragged skirt of needles under every tier: what you see between the boughs
        m = max(9, round(R * 10.5)); hi = z + .20; lo = z - .62 + .2 * t; A = lambda i: ph + math.pi * i / m
        V = [Vector((math.cos(A(2 * i)) * cone(hi) * .74, math.sin(A(2 * i)) * cone(hi) * .74, hi)) for i in range(m)]
        for i in range(2 * m):
            q = (.985 if i % 2 else .86) * r.uniform(.97, 1.02); zz = lo + (0 if i % 2 else .17) + r.uniform(-.05, .05); V.append(Vector((math.cos(A(i)) * cone(max(1.2, zz)) * q, math.sin(A(i)) * cone(max(1.2, zz)) * q, zz)))
        Fr = []
        for i in range(m):
            a, b, c, d, e = i, (i + 1) % m, m + 2 * i, m + 2 * i + 1, m + (2 * i + 2) % (2 * m); Fr += [(a, c, d), (a, d, b), (b, d, e)]
        needles.add(V, Fr, [(Vector((v.x, v.y, 0)).normalized() + UP * .35).normalized() for v in V], [(.24, .27, .28)] * m + [(.95, 1, .95) if i % 2 else (.5, .55, .52) for i in range(2 * m)])
        z += .72 - .34 * t; tier += 1
    tint = []                                                                       # warm where the needles end
    for v, q in zip(needles.v, needles.t):
        e = float(sm(-.30, .10, math.hypot(v.x, v.y) - cone(max(1.2, v.z)))); tint.append((q[0] * (.72 + .85 * e), q[1] * (.80 + .42 * e), q[2] * (1.05 - .25 * e)))
    needles.t = tint
    C = []; zs = [1.0, 1.35, 2.4, 4.0, 6.0, 8.0, 9.5]                                 # the dark inside: closes every gap
    for z in zs[::-1]:
        C += [Vector((math.cos(a) * cone(max(1.2, z)) * .80, math.sin(a) * cone(max(1.2, z)) * .80, z)) for a in np.linspace(0, 2 * math.pi, 13)[:-1]]
    needles.add(C, _rings(12, len(zs), tip=False), [Vector((v.x, v.y, .3)).normalized() for v in C], [(.16, .20, .22)] * len(C))
    p.mesh(needles.v, needles.f, 'srfw_needle', '#2a7a62', normals=needles.n, tint=needles.t, vary=.14, wear=0, dirt=0, ao=0, smooth=180)
    p.mesh(white.v, white.f, SNOW, SNOW_TOP, normals=white.n, tint=white.t, snow=True, ao=0)
    on = lambda a, z, out=0.0: Vector((math.cos(a) * (cone(z) + out), math.sin(a) * (cone(z) + out), z))
    # rope garland in scallops, and the lights winding the other way
    pts = []; turns = 4.6; m = 84
    for i in range(m):
        t = i / (m - 1); a = -.6 + turns * 2 * math.pi * t ** .8; z = 1.75 + 7.0 * t; pts.append(on(a, z + .12 * abs(math.sin(a * 2)), .035 if 0 < i < m - 1 else -.4))
    rope = p.tube(pts, [.066 if i % 2 else .050 for i in range(m)], 'srfw_needle', '#ffffff', seg=5, wear=0, dirt=0, smooth=80, vary=0)
    at = rope.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')              # twisted red and gold
    for i, v in enumerate(rope.data.vertices): at.data[i].color = (*lin('#c8232c' if (i // 5 + i % 5) % 5 in (0, 1) else '#e3b258'), 1)
    q = []
    for i in range(70):
        t = i / 69; a = 1.1 - 7 * 2 * math.pi * t ** .78; q.append(on(a, 1.5 + 7.6 * t + r.uniform(-.05, .05), .07))
    bulbs(p, q, 'glow_ffb55a', r=.050)
    # baubles; the one at the front by the plaque is the cook's
    cols = [RED, GOLD, ICE, '#a81d2e', '#e0b04a', '#6fb2dc']
    for i in range(23):
        t = (i + .5) / 23; z = 1.95 + 6.6 * t ** 1.15; a = 2.39996 * i + .5; s = (.19 - .08 * t) * r.uniform(.88, 1.12)
        if abs(((a + math.pi / 2 + math.pi) % (2 * math.pi)) - math.pi) < .35 and z < 3.4: a += .7
        c = on(a, z, .15 - s); hi = Vector((-.3, -.5, .8))
        ball(p, s, W, cols[i % 6], c, seg=10 if z < 4.2 else 8, rings=5 if z < 4.2 else 4, cap='#caa24e' if z < 5 else None, fn=lambda P, N, k: k * (.62 + .6 * max(0, N[2] * .6 + .4)))
    d = 0.0                                                                          # saucepan, hung by its handle
    pan = [p.lathe([(.002, 0), (.150, 0), (.172, .02), (.180, .11), (.192, .115), (.184, .125), (.166, .11)], W, '#8b98a6', seg=16, wear=0, dirt=0, rot=(90, 0, 0), smooth=40),
           p.tube([(0, -.09, .17), (0, -.085, .30), (0, -.06, .44)], [.017, .020, .015], W, '#59606b', seg=6, wear=0, dirt=0), p.cyl(.026, .03, W, '#c9973a', at=(0, -.075, .43), rot=(90, 0, 0), seg=8, bevel=.004, wear=0, dirt=0)]
    p.bend(pan[0], lambda v: v + Vector((0, .055 * math.exp(-((v.x - .05) ** 2 + (v.z + .03) ** 2) / .005) * (1 if v.y > -.03 else 0), 0)) if v.y > -.03 else v)
    for o in pan:                                                                    # bottom outwards, where everybody can see the dent
        p.bend(o, lambda v: Vector((v.x, -v.y, v.z))); o.data.flip_normals(); p.place(o, (0, 0, 0), (-9, 7, 0)); p.place(o, (-.12, -cone(2.45) - .13, 2.32), (0, 0, -4))
    # star
    B = '#e0a83c'
    ham = lambda P, N, k: k * (1 + .35 * nz(P, 9, 2))
    st = star(p, .66, .30, .17, W, B, (0, 0, 10.24), dirt=0, wear=0, fn=ham); p.tess(st, .24)
    st = star(p, .40, .20, .13, W, '#c98d2c', (0, 0, 10.24), (0, 36, 90), dirt=0, wear=0, fn=ham)
    p.lathe([(.05, 9.95), (.075, 9.85), (.055, 9.7), (.13, 9.5), (.22, 9.30), (.24, 9.22)][::-1], W, '#b77d28', seg=10, dirt=0, wear=0)
    bulbs(p, [(.70 * math.cos(math.pi / 2 + 2 * math.pi * i / 5) * .98, 0, 10.24 + .655 * math.sin(math.pi / 2 + 2 * math.pi * i / 5) - .03) for i in range(5)], 'glow_ffb55a', r=.050, long=1)
    # planter: a giant barrel
    staves(p, [(1.86, -.08), (1.915, .22), (1.94, .52), (1.915, .82), (1.88, 1.02)], 30, W, '#7d3a2c', groove=.035, gap=.13, tone=.22, dirt=.7, wear=0, top='#94503a')
    p.lathe([(1.88, 1.0), (1.93, 1.0), (1.945, 1.05), (1.90, 1.08), (1.70, 1.07)], W, '#5e2f25', seg=30, wear=.6)
    for z, R in ((.16, 1.915), (.80, 1.935)):
        p.lathe([(R - .02, z - .07), (R + .022, z - .06), (R + .022 + (.012 if z < .5 else -.012), z + .06), (R - .02, z + .07)], W, '#3b424c', seg=30, dirt=.5, wear=.5, top='#525c68')
        p.nails([(math.cos(a) * (R + .024), math.sin(a) * (R + .024), z) for a in (-math.pi / 2 - .5, -math.pi / 2 + .5, math.pi / 2 - .5, math.pi / 2 + .5)], r=.03, normal=(0, -1, 0), mat=W, color='#6c7682')
    for f in (1, -1):                                                                # a plaque for each team
        y = -f * 1.955; o = poly(p, ell(.20, .20, 14), W, '#d3a044', at=(0, 0, 0), thick=.05, dirt=0); s = star(p, .13, .06, .03, W, '#8a5a1e', (0, -.004, 0), dirt=0, wear=0)
        for q in (o, s): p.place(q, (0, y, .50), (0, 0, 0 if f > 0 else 180))
        wreath(p, (0, y - f * .0, .50), .285, .068, n=16, seg=5, facing=f)
    # snow on the rim, heaped unevenly
    V = []; m = 40; T = []
    for rr, z, e in ((1.30, 1.06, 0), (1.62, 1.13, 1), (1.84, 1.125, 1), (1.955, 1.07, .6), (1.985, 1.02, .5), (1.93, .985, 0)):
        for k in range(m):
            a = 2 * math.pi * k / m; w = nz((math.cos(a) * 2, math.sin(a) * 2, rr * .5), 1, 4); V.append(Vector((math.cos(a) * rr * (1 + .008 * w * e), math.sin(a) * rr * (1 + .008 * w * e), z + .035 * w * e - (.05 * max(0, w) if rr > 1.93 else 0))))
        T += [(.62, .72, .92) if rr < 1.5 else (.66, .78, .97) if rr > 1.96 or z < 1 else (1, 1, 1)] * m
    F = _rings(m, 6, tip=False); p.mesh(V, F, SNOW, SNOW_TOP, normals=_normals(V, F), tint=T, snow=True)
    p.snow_drift(p.parts[-2:-1] if False else [o for o in p.parts if abs(max(v.co.z for v in o.data.vertices) - 1.02) < .001][:1], height=.24, reach=.34, tris=170)
    p.finish()


# ---------------------------------------------------------------- walls, windows, clocks
def frame(p, pts, w, d, mat, col, at=(0, 0, 0), rot=(0, 0, 0), inner=True, open_=False, **kw):
    """A raised border round an outline of (x, z) points lying on the wall plane; it stands d in front of it."""
    n = len(pts); P = [Vector((x, 0, z)) for x, z in pts]; O = []
    for i in range(n):
        a, b = (P[i] - P[i - 1]).normalized(), (P[(i + 1) % n] - P[i]).normalized()
        na, nb = Vector((a.z, 0, -a.x)), Vector((b.z, 0, -b.x)); m = (na + nb).normalized(); O.append(P[i] + m * w / max(.5, m.dot(na)))
    f = Vector((0, -d, 0)); V = [q + f for q in P] + [q + f for q in O] + O + P; F = []
    for i in range(n - 1 if open_ else n):
        j = (i + 1) % n; F += [(i, n + i, n + j, j), (n + i, 2 * n + i, 2 * n + j, n + j)]
        if inner: F.append((3 * n + i, i, j, 3 * n + j))
    kw.setdefault('wear', .3)
    return p.place(p.mesh(V, F, mat, col, smooth=30, **kw), at, rot)


def pane(p, pts, glow, at=(0, 0, 0), rot=(0, 0, 0), tint=(1, 1, 1), dim=.55):
    """A lit window: warmer and darker towards the top, as if the lamp stood on the table."""
    zs = [z for _, z in pts]; lo, hi = min(zs), max(zs); V = [Vector((x, 0, z)) for x, z in pts]; n = len(V); c = sum(V, Vector()) / n; c.z = lo + (hi - lo) * .42; V.append(c)
    T = [(tint[0] * dim, tint[1] * dim * .82, tint[2] * dim * .7) if tint[0] > .5 else tuple(t * dim for t in tint)] * n + [tint]
    return p.place(p.mesh(V, [(i, (i + 1) % n, n) for i in range(n)], glow, '#ffffff', tint=T, smooth=180), at, rot)


def window(p, x, z, w, h, Y, glow, mat, col, tint=(1, 1, 1), shutters=None, round_=False, bars=(1, 1), sill=True, rot=0, snow=True):
    """z: bottom of the opening; Y: the wall's front face (towards -Y). rot turns the whole wall round the origin."""
    pts = arch(w, h, 5) if round_ else [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]; r = (0, 0, rot); q = lambda v: Euler((0, 0, math.radians(rot))).to_matrix() @ Vector(v)
    pane(p, pts, glow, q((x, Y - .015, z)), r, tint); frame(p, pts, .085, .09, mat, col, q((x, Y, z)), r)
    for i in range(bars[0]):
        slab(p, (.045, .04, h), mat, col, q((x - w / 2 + w * (i + 1) / (bars[0] + 1), Y - .035, z + h / 2)), r, '+y +z -z', wear=0)
    for i in range(bars[1]):
        slab(p, (w, .04, .045), mat, col, q((x, Y - .035, z + h * (i + 1) / (bars[1] + 1))), r, '+y -x +x', wear=0)
    if sill:
        slab(p, (w + .34, .20, .09), mat, col, q((x, Y - .10, z - .10)), r, '+y', wear=.3)
        if snow: pillow(p, w + .32, .20, .11, q((x, Y - .10, z - .06)), r, n=8, rings=2, sq=.35)
    if shutters:
        for s in (-1, 1):
            slab(p, (w * .46, .06, h + .10), mat, shutters, q((x + s * (w * .74 + .09), Y - .04, z + h / 2)), r, '+y', vary=.2, dirt=0)
            for k in (.25, .75):
                slab(p, (w * .46, .03, .07), mat, mix(shutters, '#000000', .3), q((x + s * (w * .74 + .09), Y - .08, z + h * k)), r, '+y -x +x', dirt=0)


def numeral(p, n, R, h, Y, mat, col, rot):
    """One hour in fat Roman strokes, flat quads standing off the dial, feet towards the middle."""
    s = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n]; t = h * .19; wd = {'I': h * .30, 'V': h * .62, 'X': h * .62}; L = sum(wd[c] for c in s); k = min(1, h * 1.75 / L); x = -L * k / 2; Q = []
    for c in s:
        w = wd[c] * k; tt = t * max(.72, k)
        if c == 'I': Q.append([(x + w / 2 - tt / 2, 0), (x + w / 2 + tt / 2, 0), (x + w / 2 + tt / 2, h), (x + w / 2 - tt / 2, h)])
        if c == 'V': m = x + w / 2; Q += [[(m - tt * .5, 0), (m + tt * .5, 0), (x + tt * 1.05, h), (x, h)], [(m - tt * .3, 0), (m + tt * .5, 0), (x + w, h), (x + w - tt * .7, h)]]
        if c == 'X': Q += [[(x, 0), (x + tt, 0), (x + w, h), (x + w - tt, h)], [(x + w - tt * .75, 0), (x + w, 0), (x + tt * .75, h), (x, h)]]
        x += w
    a = -2 * math.pi * n / 12; V, F = [], []
    for q in Q:
        k = len(V); V += [Vector((px * math.cos(a) - (pz + R - h / 2) * math.sin(a), 0, px * math.sin(a) + (pz + R - h / 2) * math.cos(a))) for px, pz in q]; F.append((k, k + 1, k + 2, k + 3))
    return p.mesh([v + Vector((0, Y, 0)) for v in V], F, mat, col, wear=0, dirt=0, ao=0, vary=0)


def dial(p, R, Y, zc, mat, glow, rot, full=True):
    parts = len(p.parts); n = 28
    V = [Vector((0, 0, 0))] + [Vector((math.cos(2 * math.pi * i / n) * q * R, 0, math.sin(2 * math.pi * i / n) * q * R)) for q in (.72, 1) for i in range(n)]
    p.mesh(V, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)], glow, '#ffffff', tint=[(.62, .62, .62)] + [(.50, .50, .50)] * n + [(.22, .19, .15)] * n, smooth=180)
    p.lathe([(R * .98, .02), (R * 1.03, .19), (R * 1.18, 0)][::-1], mat, '#a8782e', rot=(90, 0, 0), seg=n, wear=.4, dirt=0)
    for h in range(1, 13): numeral(p, h, R * .78, R * .30, -.03, mat, '#14161c', 0)
    for ang, L, w in ((-(-2.5), .50, .085), (30, .88, .055)):                         # five to midnight
        w *= R; L *= R; a = math.radians(ang); o = poly(p, [(-w * .7, -L * .2), (w * .7, -L * .2), (w, L * .62), (w * 1.7, L * .68), (0, L), (-w * 1.7, L * .68), (-w, L * .62)], mat, '#14161c', thick=.03, dirt=0, ao=0)
        p.bend(o, lambda v: Vector((v.x * math.cos(a) - v.z * math.sin(a), v.y - .08, v.x * math.sin(a) + v.z * math.cos(a))))
    p.cyl(R * .10, .08, mat, '#a8782e', at=(0, -.10, 0), rot=(90, 0, 0), seg=8, bevel=.01, wear=0, dirt=0)
    for o in p.parts[parts:]: p.place(o, (0, Y, zc)); p.place(o, (0, 0, 0), (0, 0, rot))


GOOSE = [(-.62, .30), (-.40, .16), (-.12, .06), (.16, .08), (.30, .22), (.36, .44), (.42, .60), (.54, .57), (.72, .55), (.58, .67), (.50, .78), (.38, .80), (.29, .72), (.24, .52), (.10, .42), (-.14, .44), (-.36, .42), (-.70, .52)]


def fm_clock_tower():
    p = Prop('fm_clock_tower', kind='hero', seed=12); S, Q, G = 'srf_stone', 'srf_plaster', 'glow_ffdf9e'; r = p.rnd
    stone, wall, beam, tile = '#74747e', '#cdb698', '#5a4032', '#8ea6c4'
    def block(s0, s1, z0, z1, mat, col, **kw):                                     # tapered square, no lid, no back
        V = [Vector((a * s / 2, b * s / 2, z)) for s, z in ((s0, z0), (s1, z1)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        o = p.mesh(V, [(0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (4, 5, 6, 7)], mat, col, **kw); p.tess(o, 1.5); return o
    block(4.95, 4.75, -.1, .75, S, '#5f606b', dirt=.6); block(4.55, 4.35, .75, 5.0, S, stone, vary=.16)
    block(4.05, 3.95, 5.0, 12.9, Q, wall, vary=.14, bottom='#b0977c', top='#d8c3a4')
    for z, w in ((5.0, 4.75), (9.0, 4.35)):                                        # string courses
        block(w, w + .12, z - .14, z + .14, S, '#8a8a92')
        pillow(p, w + .22, w + .22, .34, (0, 0, z + .13), n=20, sq=.16, rings=2, soft=.18)
    pillow(p, 4.85, 4.85, .30, (0, 0, .73), n=20, sq=.16, rings=2, soft=.10)
    for i in range(10):                                                             # quoins at the two front corners
        w = .78 if i % 2 else .52
        for s in (-1, 1): slab(p, (w, 1.30 - w, .70), S, mix('#85858d', '#6d6d78', r.random()), (s * (2.06 - w / 2 + .02), -(2.06 - (1.30 - w) / 2 + .02), 5.55 + i * .76), skip='+y ' + ('+x' if s < 0 else '-x'), wear=0, dirt=0)
    # rough blocks let into the stone foot
    for x, z, w in ((-1.55, 1.5, .8), (1.7, 2.3, .7), (-1.7, 3.6, .66), (1.45, 4.1, .9), (.4, 4.45, .8), (-1.35, 2.6, .55), (1.75, 1.25, .5)): slab(p, (w, .1, .42), S, mix(stone, '#97969c', r.random()), (x, -2.24 + z * .012, z), skip='+y', wear=.5)
    # door
    y = -2.27; D = arch(1.55, 2.75, 6); poly(p, D, Q, '#6d2a25', (0, y - .02, .75), vary=.2); frame(p, D, .34, .22, S, '#93929a', (0, y + .02, .75), wear=.5)
    for k in (-.38, 0, .38): slab(p, (.035, .02, 2.1), Q, '#33130f', (k, y - .035, 1.85), skip='+y -z +z', wear=0)
    for k in (1.35, 2.35): slab(p, (1.4, .03, .10), S, '#2d2f36', (0, y - .05, k), skip='+y', wear=0)
    pane(p, [(x, z) for x, z in ell(.34, .34, 8)], G, (0, y - .05, 2.86)); frame(p, ell(.34, .34, 8), .07, .08, S, '#33353d', (0, y - .02, 2.86))
    slab(p, (2.5, .75, .34), S, '#85858e', (0, -2.6, .14), skip='+y -z', wear=.5); pillow(p, 2.5, .7, .10, (0, -2.6, .30), n=12, sq=.35, rings=2)
    # stair windows climb round the shaft
    for a, zs in ((0, ((-.75, 6.1), (0, 7.6), (.75, 9.7), (0, 11.1))), (90, ((-.4, 6.9), (.5, 10.2))), (-90, ((.4, 6.9), (-.5, 10.2)))):
        for x, z in zs: window(p, x, z, .42, 1.0, -2.02, G, S, '#8b8b93', round_=True, bars=(0, 1), rot=a)
    # corbels and the timber clock stage
    block(4.05, 5.0, 12.2, 13.05, Q, beam, dirt=0)
    for a in (0, 90, -90):
        for x in (-1.75, -.6, .6, 1.75):
            o = slab(p, (.30, .75, .95), Q, '#5d4232', (0, 0, 0), skip='+y +z', dirt=0, wear=.3); p.bend(o, lambda v: Vector((v.x, v.y + (.62 if v.z < 0 and v.y < 0 else 0), v.z))); p.place(o, (x, -2.18, 12.55)); p.place(o, (0, 0, 0), (0, 0, a))
    block(4.72, 4.72, 13.0, 16.45, Q, '#e2cda6', dirt=0, ao=.3)
    for a in (0, 90, -90):
        for sz, x, z in (((5.0, .22, .32), 0, 13.12), ((5.0, .22, .30), 0, 16.32), ((.30, .22, 3.0), -2.33, 14.7), ((.30, .22, 3.0), 2.33, 14.7)):
            p.place(slab(p, sz, Q, beam, (x, -2.39, z), skip='+y', dirt=0, wear=.4), (0, 0, 0), (0, 0, a))
        for x, z, t in ((-1.83, 13.7, 45), (1.83, 13.7, -45), (-1.83, 15.75, -45), (1.83, 15.75, 45)): p.place(p.place(slab(p, (.20, .14, 1.35), Q, '#5a4030', skip='+y -z +z', dirt=0, wear=.3), (0, 0, 0), (0, t, 0)), (x, -2.38, z)); p.place(p.parts[-1], (0, 0, 0), (0, 0, a))
        dial(p, 1.36, -2.40, 14.72, S, G, a)
        p.place(slab(p, (5.0, .02, .02), Q, beam, (0, -2.4, 13.0)), (0, 0, 0), (0, 0, a))
        for o in p.icicles((-2.3, -2.44, 12.98), (2.3, -2.44, 12.98), n=7, length=1.0, r=.06, seg=3, mat=SNOW, color='#b9dcf4'): p.place(o, (0, 0, 0), (0, 0, a))
    pillow(p, 5.2, 5.2, .34, (0, 0, 16.46), n=20, sq=.28, rings=3, soft=.30)
    # belfry
    for x in (-1.14, 1.14):
        for yy in (-1.14, 1.14): slab(p, (.34, .34, 1.7), Q, '#8a6444', (x, yy, 17.25), skip='-z +z', dirt=0)
    for a in (0, 90, -90, 180):
        q = [(-.98, 0), (-.98, -.50), (-.70, -.22), (-.3, -.08), (.3, -.08), (.70, -.22), (.98, -.50), (.98, 0)]; p.place(poly(p, q, Q, '#9a7250', (0, -1.24, 18.05), thick=.16, dirt=0), (0, 0, 0), (0, 0, a))
        if a != 180: p.place(slab(p, (2.1, .10, .12), Q, '#6a4b38', (0, -1.20, 17.12), skip='-x +x', dirt=0), (0, 0, 0), (0, 0, a))
    ball(p, .15, G, '#ffffff', (-.62, -.62, 17.62), seg=6, rings=3); ball(p, .15, G, '#ffffff', (.62, .62, 17.62), seg=6, rings=3)      # somebody left the lamps on
    p.lathe([(.02, 17.98), (.20, 17.94), (.33, 17.78), (.40, 17.4), (.48, 17.2), (.62, 17.02), (.54, 17.0), (.02, 17.3)][::-1], S, '#c08a40', seg=12, dirt=0, wear=0, top='#dba552', ao=.5); p.blob(.11, S, '#5a4020', at=(0, 0, 17.0), sub=1, dirt=0)
    # spire: overlapping courses of slates, a witch's hat that has settled to one side
    crook = lambda v: v + Vector((.62 * max(0, (v.z - 18.0) / 3.7) ** 1.8, 0, 0)); half = lambda t: 1.60 * (1 - t) ** .96 + .05
    N = 11; roof = []
    for i in range(N):
        t0, t1 = i / N, (i + 1.12) / N; z0, z1 = 17.98 + 3.72 * t0, 17.98 + 3.72 * min(1, t1); a0, a1 = half(t0) + .05, half(min(1, t1)) - .02
        for k in range(4):
            m = max(2, round(a0 * 3.4)); V, F, T = [], [], []
            for j in range(m):                                                     # each slate its own tone
                x0, x1 = -1 + 2 * j / m, -1 + 2 * (j + 1) / m; b = r.uniform(-.05, .05); q = r.uniform(.72, 1.28); n0 = len(V)
                V += [Vector((x0 * a0, -a0, z0 + b)), Vector((x1 * a0, -a0, z0 + b)), Vector((x1 * a1, -a1, z1)), Vector((x0 * a1, -a1, z1))]; F.append((n0, n0 + 1, n0 + 2, n0 + 3)); T += [(q, q, q * 1.04)] * 2 + [(q * .7, q * .7, q * .75)] * 2
            if k == 2: V, F, T = V[:0], F[:0], T[:0]
            if V: roof.append(p.place(p.mesh(V, F, S, '#a9bad2', tint=T, wear=0, dirt=0, smooth=20), (0, 0, 0), (0, 0, 90 * k)))
    V = [Vector((a * half(0), b * half(0), 18.0)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; roof.append(p.mesh(V, [(3, 2, 1, 0)], Q, '#33241c', dirt=0))
    roof.append(slab(p, (.1, .1, .1), S, tile, (0, 0, 18.3)))
    for k, a in enumerate((0, 90, -90)):                                             # snow that has slid down to the eaves, and pads higher up
        m = 7; V, T = [], []
        for t, up, tn in ((-.012, -.08, .72), (-.03, .04, .9), (0, .15, 1), (.05, .15, 1), (.11, .12, 1), (.17, .08, .98), (.22, .0, .85)):
            for j in range(m + 1):
                x = -1 + 2 * j / m; tt = t + ((r.uniform(-.05, .06) if t > .15 else 0)); h = half(max(0, tt)) + (.10 if t < 0 else .0); V.append(Vector((x * h * 1.01, -h - up * .75, 17.98 + 3.72 * tt + up * .6))); T.append((tn * .9, tn * .96, 1))
        F = [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(6) for j in range(m)]
        roof.append(p.place(p.mesh(V, F, SNOW, SNOW_TOP, normals=[(n + UP * .3).normalized() for n in _normals(V, F)], tint=T, snow=True), (0, 0, 0), (0, 0, a)))
        for t, x, w in ():
            h = half(t); o = pillow(p, w * 1.5, w * .9, .13, n=7, rings=2, sq=.8); p.place(o, (0, 0, 0), (66, 0, 0)); p.place(o, (x * h, -h - .05, 17.98 + 3.72 * t)); roof.append(p.place(o, (0, 0, 0), (0, 0, a)))
    p.bend(roof, crook); tip = crook(Vector((0, 0, 21.62)))
    p.tube([tip - Vector((0, 0, .1)), tip + Vector((.02, 0, .30))], [.07, .035], S, '#b8823a', seg=5, dirt=0); ball(p, .14, S, '#c8923f', tip + Vector((0, 0, .06)), seg=8, rings=4)
    g = poly(p, [(x * .80, z * .56) for x, z in GOOSE], S, '#c8923f', tip + Vector((.0, -.03, .02)), thick=.07, dirt=0)
    p.finish(budget=5000)


def fm_house_b():
    p = Prop('fm_house_b', kind='prop', seed=77); B, Q, G = 'srf_brick', 'srf_plaster', 'glow_ffc070'; r = p.rnd
    wood, trim, blue, mustard = '#5a4334', '#d8cbb2', '#6f8fb4', '#c8922e'; Y = -2.72
    def walls(w, d, z0, z1, mat, col, **kw):
        o = slab(p, (w, d, z1 - z0), mat, col, (0, Y + d / 2, (z0 + z1) / 2), skip='+y -z +z', **kw); p.tess(o, 1.3); return o
    walls(6.3, 5.4, -.1, 3.15, B, '#a3523f', vary=.14); walls(6.42, 5.52, -.1, .42, B, '#6f5a58'); walls(6.3, 5.4, 3.15, 6.2, Q, blue, vary=.16, dirt=0, bottom='#587497')
    slab(p, (6.62, .34, .22), Q, trim, (0, Y - .02, 3.18), skip='+y', dirt=0); pillow(p, 6.6, .32, .13, (0, Y - .06, 3.28), n=12, rings=2, sq=.25)
    # stepped gable
    steps = [(3.30, 6.15, 6.85), (2.50, 6.85, 7.52), (1.70, 7.52, 8.16), (.86, 8.16, 8.78)]; out = [(-3.30, 6.0), (3.30, 6.0)]
    for h, z0, z1 in steps: out += [(h, z1 - .0001 if h > 3 else z1)] + ([(steps[steps.index((h, z0, z1)) + 1][0], z1)] if h > .9 else [])
    out += [(-x, z) for x, z in out[2:][::-1]]
    g = poly(p, out, Q, blue, (0, Y - .06, 0), thick=.45, dirt=0, vary=.12, top='#86a4c4')
    for i, (h, z0, z1) in enumerate(steps):
        nx = steps[i + 1][0] if i < 3 else 0
        for s in ((-1, 1) if i < 3 else (0,)):
            w = (h - nx + .10) if s else 2 * h + .16; x = s * (h + nx) / 2 + s * .03
            slab(p, (w, .60, .10), Q, trim, (x, Y + .16, z1 + .03), skip='-z', dirt=0); pillow(p, w + .02,   .62, .27 if s else .26, (x, Y + .16, z1 + .06), n=12, rings=3, sq=.34, soft=.6)
    pts = ell(.44, .44, 12); pane(p, pts, G, (0, Y - .08, 7.52)); frame(p, pts, .13, .12, Q, trim, (0, Y - .06, 7.52), dirt=0)
    for a in (0, 90): p.place(p.place(slab(p, (.05, .03, .88), Q, wood, skip='+y +z -z', wear=0, dirt=0), (0, 0, 0), (0, a, 0)), (0, Y - .10, 7.52))
    # roof under deep snow
    for s in (-1, 1):
        n = 6; V, T = [], []
        for q, up, tn in ((1.03, -.16, .60), (1.055, .05, .86), (.97, .20, 1), (.6, .26, 1), (.25, .28, 1), (0, .24, 1)):
            for j in range(n + 1):
                yy = Y + .30 + 5.15 * j / n; x = 3.42 * q; V.append(Vector((s * x, yy, 6.05 + (3.42 - x) * .585 + up + .07 * nz((x, yy, s), .8, 5) * (up > .1)))); T.append((tn * .9, tn * .96, 1))
        F = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(5) for j in range(n)]; F = F if s > 0 else [f[::-1] for f in F]
        p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q + UP * .25).normalized() for q in _normals(V, F)], tint=T, snow=True)
        slab(p, (.5, 5.2, .14), Q, wood, (s * 3.26, Y + 2.9, 6.02), skip='', dirt=0)
    slab(p, (.72, .72, 1.75), B, '#8d4636', (1.75, -.4, 7.85), skip='-z', dirt=0, vary=.1); slab(p, (.88, .88, .14), Q, trim, (1.75, -.4, 8.62), skip='-z', dirt=0); pillow(p, .88, .88, .20, (1.75, -.4, 8.68), n=9, rings=2)
    # ground floor: passage door, two windows
    D = arch(1.35, 2.42, 6); poly(p, D, Q, '#7c1f24', (-1.85, Y - .02, .1), vary=.15); frame(p, D, .22, .16, Q, trim, (-1.85, Y, .1), wear=.4)
    for k in (-.34, 0, .34): slab(p, (.035, .02, 1.7), Q, '#3d0c10', (-1.85 + k, Y - .03, 1.0), skip='+y -z +z', wear=0)
    f = [(x, z) for x, z in arch(1.15, 2.32, 6) if z > 1.7]; f = [(-.575, 1.80), (.575, 1.80)] + f[0:] ; pane(p, f, G, (-1.85, Y - .04, .1)); slab(p, (1.35, .05, .09), Q, trim, (-1.85, Y - .05, 1.86), skip='+y'); slab(p, (.05, .04, .6), Q, trim, (-1.85, Y - .05, 2.18), skip='+y')
    ball(p, .055, Q, '#d6a043', (-1.42, Y - .07, 1.1), seg=6, rings=3)
    window(p, .30, 1.05, .82, 1.15, Y, G, Q, trim, shutters=mustard); window(p, 2.20, 1.05, .82, 1.15, Y, G, Q, trim, shutters=mustard)
    # first floor: a warm one, the balcony, and somebody who is still up
    window(p, -2.15, 4.05, .82, 1.25, Y, G, Q, trim, shutters=mustard); window(p, 2.15, 4.05, .82, 1.25, Y, G, Q, trim, tint=(.03, .15, .75), shutters=mustard)
    window(p, 0, 3.45, 1.15, 1.95, Y, G, Q, trim, round_=True, bars=(1, 2), sill=False)
    slab(p, (2.15, .72, .14), Q, wood, (0, Y - .36, 3.33), skip='+y'); pillow(p, 2.1, .30, .10, (0, Y - .55, 3.38), n=8, rings=2)
    for x in (-.85, .85): poly(p, [(-.06, -.5), (.06, -.5), (.06, 0), (-.06, 0)], Q, wood, (x, Y - .22, 3.28), thick=.2)
    for x in np.linspace(-1.02, 1.02, 7): slab(p, (.05, .05, .74), Q, wood, (x, Y - .68, 3.76), skip='+y -z +z', wear=0)
    slab(p, (2.15, .09, .09), Q, wood, (0, Y - .68, 4.15), skip=''); pillow(p, 2.15, .13, .10, (0, Y - .68, 4.18), n=10, rings=2, sq=.3)
    for s in (-1, 1): slab(p, (.07, .68, .08), Q, wood, (s * 1.04, Y - .34, 4.15), skip='+y')
    a, b = [], []                                                                    # wreath on the railing (brick red bow, plaster green)
    n = 10; V = []; T = []
    for i in range(n):
        c = Vector((math.cos(2 * math.pi * i / n), 0, math.sin(2 * math.pi * i / n)))
        for q, y, t in ((.17, 0, .6), (.25, -.08, 1.2), (.35, 0, .7)): V.append(c * q * (1.12 if i % 2 else .94) + Vector((0, y, 0))); T.append((t, t, t))
    p.place(p.mesh(V, [(i * 3 + k, i * 3 + k + 1, ((i + 1) % n) * 3 + k + 1, ((i + 1) % n) * 3 + k) for i in range(n) for k in (0, 1)], Q, '#2f6b43', tint=T, wear=0, dirt=0, smooth=180), (0, Y - .74, 3.78))
    poly(p, [(-.16, -.14), (0, 0), (.16, -.14), (.15, .10), (0, .02), (-.15, .10)], Q, RED, (0, Y - .84, 3.55), thick=.03, dirt=0)
    # washing, frozen as stiff as boards, mid-flap
    p.tube([(-3.12, Y - .10, 3.98), (-2.1, Y - .34, 3.88), (-1.04, Y - .66, 4.08)], .013, Q, '#c9bda5', seg=3, caps=False, wear=0)
    john = [(-.17, 0), (-.20, -.35), (-.30, -.80), (-.16, -.84), (0, -.40), (.10, -.86), (.25, -.80), (.18, -.34), (.17, 0)][::1]
    shirt = [(-.17, 0), (-.40, -.20), (-.33, -.33), (-.18, -.22), (-.20, -.62), (.20, -.62), (.18, -.22), (.33, -.33), (.40, -.20), (.17, 0)]
    for q, c, x, y, z, ro in ((john, '#c23b36', -2.68, -.21, 3.92, (0, 14, 14)), (shirt, '#e9e2d0', -1.86, -.42, 3.92, (0, -9, 17))): poly(p, q, Q, c, (x, Y + y, z), ro, thick=.05, dirt=0)
    # drift against the door
    V, T = [], []; m = 9
    for q, h, t in ((0, 1, 1), (.35, .82, 1), (.75, .28, .95), (1.1, -.08, .8)):
        for j in range(m + 1):
            x = -3.2 + 6.4 * j / m; k = .20 + .55 * math.exp(-((x + 1.55) / .8) ** 2) + .16 * math.exp(-((x - 2.6) / .8) ** 2); V.append(Vector((x, Y + .02 - q * (.35 + .55 * k), k * h))); T.append((t, t, 1))
    F = [(i * (m + 1) + j, (i + 1) * (m + 1) + j, (i + 1) * (m + 1) + j + 1, i * (m + 1) + j + 1) for i in range(3) for j in range(m)]
    p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q + UP * .4).normalized() for q in _normals(V, F)], tint=T, snow=True)
    p.bend(p.parts, lambda v: v + Vector((-.0125 * max(0, v.z) ** 1.45 + .012 * math.sin(v.z * 1.3) * (v.z > .5), 0, 0)))
    p.finish(off_centre=True)


# ---------------------------------------------------------------- cover
def tinted(ob, fn):
    """Tint every vertex of a part by fn(position) -> linear rgb. For glowing things too, which paint() leaves alone."""
    at = ob.data.color_attributes.get('Tint') or ob.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
    for v in ob.data.vertices: at.data[v.index].color = (*fn(v.co), 1)
    return ob


def strip(p, pts, r, mat, col, seg=3, **kw):
    kw.setdefault('wear', 0); kw.setdefault('dirt', 0); return p.tube(pts, r, mat, col, seg=seg, caps=False, smooth=80, **kw)


def skirt(p, hx, hy, h, reach, n=26, sq=.3, inset=.05, at=(0, 0)):
    """Snow banked against the foot of a block hx by hy (half sizes); it fades out just under the ground."""
    V, T = [], []; sd = p.rnd.random() * 40
    for ins, z, t in ((-inset, 1, .84), (reach * .22, .72, 1), (reach * .58, .24, 1), (reach, -.04, .92)):
        for k in range(n):
            a = 2 * math.pi * (k + .5) / n; c, q = math.cos(a), math.sin(a); w = 1 + .55 * nz((c * 2, q * 2, sd)); g = ins * (w if ins > 0 else 1)
            V.append(Vector((at[0] + math.copysign(abs(c) ** sq, c) * (hx + g), at[1] + math.copysign(abs(q) ** sq, q) * (hy + g), h * z * w if z > 0 else z))); T.append((t * .93, t * .97, 1))
    F = _rings(n, 4, tip=False)
    return p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q * .7 + UP * .5).normalized() for q in _normals(V, F)], tint=T, snow=True)


def hat(p, x, z, w, h, Y, cols, holes=False, bobble=None):
    """A knitted bobble hat pinned flat to a wall that faces -Y."""
    C = 'srf_canvas'; n = 7; rows = [(.50, 0, .07), (.52, .20, .09), (.47, .24, .075), (.47, .48, .09), (.38, .72, .08), (.20, .92, .05), (.02, 1.0, .02)]; V, F, T = [], [], []
    if holes: rows = [(.46, -.80, .05), (.50, -.62, .09), (.50, -.05, .11)] + rows[2:]
    for i, (q, zz, d) in enumerate(rows):
        for k in range(n):
            a = math.pi * k / (n - 1); V.append(Vector((-math.cos(a) * q * w, -math.sin(a) ** .6 * d - .004, zz * h)))
    m = [srgb(c) for c in cols]
    for i in range(len(rows) - 1):                                                  # each band its own colour, so the edges stay crisp
        c = lin(m[i % len(m)])
        for k in range(n - 1):
            F.append((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k)); T.append(c * (1.12 if (k + i) % 2 else .86))
    W = [V[i] for f in F for i in f]; N0 = _normals(V, F); N = [N0[i] for f in F for i in f]; G = [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(len(F))]
    p.place(p.mesh(W, G, C, '#ffffff', normals=N, tint=[t for t in T for _ in range(4)], wear=0, dirt=0, vary=.05), (x, Y, z), (0, p.rnd.uniform(-9, 9), 0))
    if bobble: b = p.blob(.055, C, bobble, at=(x, Y - .055, z + h * 1.04), sub=1, amp=.25, dirt=0, smooth=80)
    if holes:
        for a, b, r1, r2 in ((-.075, .02, .042, .036), (.075, .02, .042, .036), (0, -.115, .060, .028)): poly(p, ell(r1, r2, 7), C, '#120e14', (x + a, Y - .122, z + b), ao=0, dirt=0)


def folk(p, x, z, s, Y, mat, rot=0, c=('#d9d3bd', '#c8442f', '#d9a441', '#3d7a5a')):
    """A painted tulip: heart, stem, leaves, two dots. All of it paint-thin."""
    k = len(p.parts); f = lambda q, col, a, b: poly(p, q, mat, col, (a, Y, b), ao=.5, dirt=.2, vary=.2)
    f([(-.05 * s, -.95 * s), (.05 * s, -.95 * s), (.05 * s, .0), (-.05 * s, 0)], c[3], x, z)
    for m in (-1, 1):
        q = [(0, -.75 * s), (m * .55 * s, -.42 * s), (m * .72 * s, .02 * s), (m * .22 * s, -.28 * s)]; f(q if m > 0 else q[::-1], c[3], x, z); f(ell(.11 * s, .11 * s, 6), c[2], x + m * .72 * s, z + .42 * s)
    f(heart(.48 * s), c[1], x, z + .42 * s); p.parts[-1].data.vertices[0].co.y -= .0; f(heart(.22 * s), c[0], x, z + .42 * s); p.place(p.parts[-1], (0, -.004, 0))
    if rot:
        for o in p.parts[k:]: p.place(o, (0, 0, 0), (0, 0, rot))


def fm_stall_b():
    p = Prop('fm_stall_b', kind='prop', seed=52); K, C, G = 'srf_planks', 'srf_canvas', 'glow_ffb55a'; r = p.rnd
    blue, cream, teal, old = '#6aa5c4', '#e6d9b8', '#1f8a86', '#8a6a4c'
    flake = lambda P, N, c: c + (lin(old) - c) * .4 * float(sm(.1, .5, nz(P, 5, 3)))                # the paint has come off here
    # counter, closed to the ground: boarded panels in a frame, on three sides
    for w, d, a in ((3.14, .92, 0), (1.84, 1.57, 90), (1.84, 1.57, -90)):
        o = slab(p, (w, .03, 1.06), K, blue, (0, -d + .015, .51), skip='+y -z +z -x +x', dirt=.6, fn=flake, vary=.12); p.tess(o, .4); p.place(o, (0, 0, 0), (0, 0, a))
        n = 3 if a == 0 else 2; ks = [(-w / 2 + w * i / n) for i in range(n + 1)]
        for x in ks: p.place(slab(p, (.14, .05, 1.10), K, '#4583a6', (max(-w / 2 + .07, min(w / 2 - .07, x)), -d - .012, .51), skip='+y -z +z', dirt=.6, wear=.3), (0, 0, 0), (0, 0, a))
        for z in (.10, .97): p.place(slab(p, (w, .04, .15), K, '#4583a6', (0, -d - .006, z), skip='+y -x +x', dirt=.6), (0, 0, 0), (0, 0, a))
        for i in range(n): folk(p, (ks[i] + ks[i + 1]) / 2, .53, .27, -d - .004, K, a)
    p.box((3.22, 1.80, .06), K, '#a98058', at=(0, -.05, 1.075), bevel=.018, wonky=.006, wear=.6, dirt=0)
    # back wall, boards from the ground to the awning; hats inside, a brace outside
    for i in range(11):
        x = -1.455 + i * .291; slab(p, (.287, .13, 2.44), K, mix('#8f7053', '#6f8f94', r.random() * .7), (x, .87 + r.uniform(-.008, .008), 1.18), (0, 0, r.uniform(-1, 1)), skip='-z +z', dirt=.5, vary=.25)
    for z in (.42, 1.95): slab(p, (3.16, .035, .15), K, '#7a5a42', (0, .95, z), skip='-y', wear=.4)
    folk(p, 0, 1.12, .50, -.958, K, 180, c=('#d9d3bd', '#b8402e', '#c9953f', '#4d8a68'))              # the painter's first attempt, round the back
    for x in (-1.52, 1.52): p.cyl(.066, 1.36, K, teal, at=(x, -.87, 1.76), seg=8, bevel=0, dirt=0, wear=.3); p.cyl(.085, .10, K, cream, at=(x, -.87, 1.17), seg=8, bevel=.01, dirt=0)
    slab(p, (3.2, .08, .10), K, '#4583a6', (0, -.87, 2.42)); 
    for x in (-1.56, 1.56): slab(p, (.07, 1.8, .10), K, '#4583a6', (x, 0, 2.42), skip='-y +y')
    # hats, all of them dreadful
    for x, z, w, hh, cols, bob in ((-1.22, 1.62, .34, .32, ('#c8442f', '#e6d9b8', '#c8442f', '#2f6b4a', '#e6d9b8', '#c8442f'), '#e6d9b8'), (-.72, 1.80, .30, .40, ('#d9a441', '#7a2f6b'), '#7a2f6b'), (.32, 1.66, .36, .30, ('#1f8a86', '#e58a3a', '#1f8a86', '#f0e0c0'), '#e58a3a'), (.80, 1.86, .29, .30, ('#e07a9a', '#8ab13f'), '#8ab13f'), (1.26, 1.58, .33, .40, ('#5a4a9a', '#e6d9b8', '#d9a441'), '#c8442f')): hat(p, x, z, w, hh, .80, cols, bobble=bob)
    hat(p, -.22, 1.86, .33, .30, .80, ('#c9b8d8', '#7d5a9a'), holes=True)
    # trays of glass balls bedded in straw. They glow a little: glass by lamplight
    pal = [(.40, .020, .06), (.02, .34, .9), (.75, .62, .25), (.06, .5, .12), (.32, .10, 1.4)]
    for t, x in enumerate((-1.02, 0, 1.02)):
        slab(p, (.92, .62, .10), K, old, (x, -.42, 1.115), skip='-z +z', wear=.5, dirt=0); slab(p, (.90, .60, .02), C, '#c9962f', (x, -.42, 1.135), skip='-z -x +x -y +y', dirt=0)
        for i in range(5):
            a = (x - .30 + .30 * (i % 3) + (.15 if i > 2 else 0) + r.uniform(-.02, .02), -.42 + (-.14 if i < 3 else .15) + r.uniform(-.02, .02), 1.185); c = pal[(i * 2 + t * 3 + i // 3) % 5]; q = r.uniform(.062, .078)
            o = ball(p, q, G, '#ffffff', a, seg=7, rings=4); tinted(o, lambda v, a=a, q=q, c=c: tuple(k * (.16 + 1.1 * max(0, (v - Vector(a)).normalized().dot(Vector((-.35, -.5, .75)))) ** 2) for k in c))
    # awning: six and a half stripes too many, near flat, with a scalloped edge
    n = 12; surf = lambda y: 2.60 - .045 * ((.1 - y) / 1.3) - .02 * math.cos(y * 3)
    top = []
    for col, odd in ((teal, 0), (cream, 1)):
        V, F = [], []
        for i in range(odd, n, 2):
            x0, x1 = -1.8 + 3.6 * i / n, -1.8 + 3.6 * (i + 1) / n; k = len(V)
            for y in (-1.34, -.1, 1.14): V += [Vector((x0, y, surf(y))), Vector((x1, y, surf(y)))]
            F += [(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 5, k + 4)]
        top.append(p.mesh(V, F, C, col, dirt=0, wear=0, ao=.6))
        for a, half_, w, m in ((0, 1.35, 3.6, 12), (90, 1.80, 2.5, 8), (-90, 1.80, 2.5, 8), (180, 1.15, 3.6, 12)):
            V, F = [], []
            for i in range(odd, m, 2):
                x0 = -w / 2 + w * i / m; dx = w / m; k = len(V); zt = 2.60
                V += [Vector((x0, -half_, zt)), Vector((x0 + dx, -half_, zt))] + [Vector((x0 + dx * (1 - q), -half_ - .012, z)) for q, z in ((0, 2.47), (.22, 2.415), (.5, 2.395), (.78, 2.415), (1, 2.47))]; F.append((k, k + 6, k + 5, k + 4, k + 3, k + 2, k + 1))
            o = p.mesh(V, F, C, col, dirt=0, wear=0, ao=.5); p.place(o, (0, 0, 0), (0, 0, a)); p.place(o, (0, -.10 if a in (90, -90) else 0, 0))
    q = slab(p, (3.58, 2.48, .02), K, old, (0, -.1, 2.56)); p.snow_cap(q, depth=.165, overhang=.38, tris=430); p.drop(q)
    bulbs(p, [(-1.65 + 3.3 * i / 8, -1.30, 2.365 + .02 * (i % 2)) for i in range(9)], G, r=.042, long=1.2, near=0)
    p.icicles((-1.7, 1.155, 2.43), (1.7, 1.155, 2.43), n=11, length=.30, r=.022, seg=3, mat=SNOW, color='#bfe0f5')
    pillow(p, 3.2, .20, .06, (0, -.86, 1.098), n=12, rings=2, sq=.3, lump=.5)
    p.finish()


def fm_gingerbread():
    p = Prop('fm_gingerbread', kind='prop', seed=9); B, J, I, G = 'srf_plaster', SNOW, 'srf_paint', 'glow_ffb040'; r = p.rnd
    ice, red, crust = '#ffeccb', '#c8232c', '#6b3417'; a = p.sculta()
    def baked(P, N, c):                                                               # dark at the edges, pale and crumbly where bitten
        e = max(float(sm(.80, 1.12, abs(P[0]))) * (abs(N[1]) > .7), float(sm(.62, .93, abs(P[1]))) * (abs(N[0]) > .7), float(sm(.35, .0, P[2])), float(sm(1.45, 1.7, P[2])))
        if P[0] > .8 and P[1] < -.6 and .1 < P[2] < 1.15 and abs(N[0]) < .985 and abs(N[1]) < .985 and P[2] < 1.7: return lin('#e0a45c') * (.8 + .3 * nz(P, 9))
        return c * (1 - .42 * e) * (1 + .14 * nz(P, 6))
    p.tess(a['body'], 1.0); p.paint(a['body'], wear=.2, dirt=.2, ao=.75, fn=baked); p.paint(a['top'], wear=.3, dirt=0, vary=.12)
    f, s = -.955, 1.155
    # icing piped along every seam
    pipe = lambda pts, q=.045, seg=6: p.tube(pts, [q * (1.12 if i % 2 else .9) for i in range(len(pts))], J, ice, seg=seg, smooth=80, wear=0, dirt=.15)
    for x, y in ((-1.13, -.93), (1.13, -.93), (-1.13, .93), (1.13, .93)):
        z0 = 1.02 if x > 0 and y < 0 else .0; pipe([(x, y, z) for z in np.linspace(z0, 1.74, 3 if z0 else 5)], .055, 5)
    # a thick iced cornice with drips
    for rot, w, d in ((0, 2.42, .97), (180, 2.42, .97), (90, 2.02, 1.17), (-90, 2.02, 1.17)):
        n = 6 if w > 2.2 else 5; V, F, pts = [], [], []                              # fat round tongues of icing
        for i in range(n):
            q = w / n; x0 = -w / 2 + q * i; L = r.uniform(.12, .30); pts += [(x0, .06 if i else .12), (x0 + q * .16, .05 + L * .55), (x0 + q * .40, .05 + L), (x0 + q * .62, .05 + L * .94), (x0 + q * .86, .05 + L * .5)]
        pts += [(w / 2, .12)]
        for x, L in pts: V += [Vector((x, -d + .02, 1.90)), Vector((x, -d - .035, 1.80)), Vector((x, -d - .012, 1.74 - L)), Vector((x, -d + .035, 1.74 - L))]
        for i in range(len(pts) - 1): F += [(4 * i + k, 4 * i + k + 1, 4 * i + k + 5, 4 * i + k + 4) for k in range(3)]
        o = p.mesh(V, F, J, ice, smooth=70, wear=0, dirt=0); p.place(o, (0, 0, 0), (0, 0, rot))
    # mansard: rows of round biscuits, an iced hip on every corner, a gumdrop ridge
    for rot, w0, w1, d0, d1 in ((0, 1.60, 1.40, .70, .60), (180, 1.60, 1.40, .70, .60), (90, 1.40, 1.20, .80, .70), (-90, 1.40, 1.20, .80, .70)):
        for j in range(2):
            t0 = .30 + j * .38; z = 1.86 + .54 * (t0 - .28); y = -(d0 + (d1 - d0) * (t0 - .28)); w = w0 + (w1 - w0) * t0; n = 6 if w > 1.4 else 5
            for i in range(n):
                q = w / n; o = poly(p, [(-q * .47, .235), (-q * .47, .06), (-q * .24, -.01), (q * .24, -.01), (q * .47, .06), (q * .47, .235)], B, mix('#a8662f', '#c98a45', r.random()), thick=.0, vary=.2, dirt=0); p.place(o, (0, 0, 0), (-10, 0, 0)); p.place(o, (-w / 2 + q * (i + .5), y - .045 + .0 * j, z)); p.place(o, (0, 0, 0), (0, 0, rot))
    for x in (-1, 1):
        for y in (-1, 1): pipe([(x * .80, y * .70, 1.88), (x * .755, y * .655, 2.14), (x * .71, y * .61, 2.40)], .05, 5)
    q = slab(p, (1.46, 1.26, .06), J, ice, (0, 0, 2.41), dirt=0, wear=0)
    gum = ['#c8232c', '#e0a030', '#3f8f4a', '#7a3f9a', '#e07a2a']
    for i in range(5): o = ball(p, .085, I, gum[i], (-.52 + .26 * i, 0, 2.535), seg=8, rings=3, s=(1, 1, 1.05), ao=.4)
    # door with a candy-cane frame, flush with the wall
    D = arch(.62, 1.18, 6); poly(p, D, B, '#5e2c14', (-.42, f - .012, .10), vary=.1, dirt=.2)
    path = [(-.36, 0)] + [(-.36, .45)] + [(.36 * math.cos(t), .92 + .36 * math.sin(t)) for t in np.linspace(math.pi, 0, 9)] + [(.36, .45), (.36, 0)]
    dense = []
    for (x0, z0), (x1, z1) in zip(path, path[1:]):
        k = max(1, round(math.dist((x0, z0), (x1, z1)) / .15)); dense += [(x0 + (x1 - x0) * i / k, z0 + (z1 - z0) * i / k) for i in range(k)]
    dense.append(path[-1])
    for i, (A, C) in enumerate(zip(dense, dense[1:])):                                # hard stripes: a new piece for each colour
        p.tube([(-.42 + A[0], f - .02, .06 + A[1]), (-.42 + C[0], f - .02, .06 + C[1])], .052, I, red if i % 2 else '#fbf3e4', seg=4, caps=False, wear=0, dirt=0, smooth=80, ao=.5)
    ball(p, .035, I, '#e0a030', (-.22, f - .03, .62), seg=6, rings=3); poly(p, heart(.12), J, ice, (-.42, f - .02, .92), ao=0)
    # sugar windows
    def win(x, z, w, h, rot, d, man=False, sh=True):
        k = len(p.parts); pts = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]; pane(p, pts, G, (x, -d - .012, z), dim=.5)
        frame(p, pts, .055, .05, J, ice, (x, -d, z), inner=False, wear=0, dirt=0)
        if man:                                                                         # he saw who took the bite
            m = [(-.05, -.02), (0, .06), (.05, -.02), (.11, -.02), (.065, .13), (.15, .25), (.115, .29), (.05, .20), (.045, .235), (.075, .29), (.06, .35), (0, .375), (-.06, .35), (-.075, .29), (-.045, .235), (-.05, .20), (-.115, .29), (-.15, .25), (-.065, .13), (-.11, -.02)]
            poly(p, m, B, '#4a2410', (x, -d - .022, z + .02), ao=0, dirt=0, vary=0)
            for e in (-.026, .026): poly(p, ell(.012, .015, 5), J, ice, (x + e, -d - .03, z + .325), ao=0, dirt=0, vary=0)
            poly(p, ell(.013, .02, 5), J, ice, (x, -d - .03, z + .275), ao=0, dirt=0, vary=0)
        else:
            slab(p, (.04, .03, h), J, ice, (x, -d - .02, z + h / 2), skip='+y -z +z', wear=0, dirt=0); slab(p, (w, .03, .04), J, ice, (x, -d - .02, z + h / 2), skip='+y -x +x', wear=0, dirt=0)
        if sh:
            for q in (-1, 1):
                cx = x + q * (w / 2 + .15); slab(p, (.19, .035, h + .06), B, '#c08542', (cx, -d - .015, z + h / 2), skip='+y', vary=.15, dirt=0, wear=.4)
                p.nails([(cx + a, -d - .034, z + b * h) for a, b in ((0, .25), (0, .75))], r=.016, mat=B, color='#6b3a18')
        slab(p, (w + .16, .07, .05), J, ice, (x, -d - .02, z - .07), skip='+y', wear=0, dirt=0)
        for o in p.parts[k:]: p.place(o, (0, 0, 0), (0, 0, rot))
    win(.52, 1.02, .44, .44, 0, .95, man=True); win(0, .62, .50, .58, 90, 1.15); win(0, .62, .50, .58, -90, 1.15); win(-.45, .66, .50, .56, 180, .95); win(.55, .66, .50, .56, 180, .95)
    # sweets pressed into the walls, air bubbles in the bake
    for x, y, z, c in ((-1.0, f, .30, 1), (-1.0, f, 1.28, 3), (.10, f, .42, 2), (-1.0, f, .80, 0)): ball(p, .06, I, gum[c], (x, y, z), seg=7, rings=4, s=(1, .6, 1))
    p.nails([(r.uniform(-1.0, .7), f + .002, r.uniform(.12, 1.4)) for _ in range(8)], r=.022, mat=B, color=crust)
    for q in (90, -90, 180): o = p.nails([(r.uniform(-.8, .8), -(1.152 if q != 180 else .952), r.uniform(.12, 1.45)) for _ in range(5)], r=.024, mat=B, color=crust); p.place(o, (0, 0, 0), (0, 0, q))
    # real snow on top of the pretend kind
    pillow(p, 1.52, 1.32, .10, (0, 0, 2.43), n=16, sq=.32, rings=3, soft=.5)
    V = []; T = []; m = 24                                                              # on the ledge round the mansard
    def rr(a, hx, hy, e=.22): c, s_ = math.cos(a), math.sin(a); return (math.copysign(abs(c) ** e, c) * hx, math.copysign(abs(s_) ** e, s_) * hy)
    for hx, hy, z, t in ((1.21, 1.01, 1.84, .7), (1.20, 1.00, 1.93, .95), (1.06, .88, 1.99, 1), (.80, .68, 2.03, .85)):
        for k in range(m): x, y = rr(2 * math.pi * (k + .5) / m, hx, hy); V.append(Vector((x, y, z + .028 * nz((x, y, z), 2.2, 6) * (z > 1.9)))); T.append((t * .9, t * .96, 1) if t < .9 else (t, t, 1))
    F = [(j * m + k, j * m + (k + 1) % m, (j + 1) * m + (k + 1) % m, (j + 1) * m + k) for j in range(3) for k in range(m)]
    p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q + UP * .3).normalized() for q in _normals(V, F)], tint=T, snow=True)
    skirt(p, 1.15, .95, .15, .28)
    p.finish()


def fm_barrel_bar():
    p = Prop('fm_barrel_bar', kind='prop', seed=41); W, M, G = 'srf_wood', 'srf_metal', 'glow_ff7a2a'; r = p.rnd; a = p.sculta()
    for i, x in enumerate((-.84, 0, .84)):
        at = (x, 0, 0); rot = r.random(); turn = math.degrees(rot) + 360 * .08 / 13        # hoops bend where the staves meet
        def wine(P, N, c, x=x, i=i):                                                    # the drink runs down from the rim
            ang = math.atan2(P[1], P[0] - x); q = float(sm(.15, .55, nz((math.cos(ang) * 2.2, math.sin(ang) * 2.2, i * 7), 1, 5))) * float(sm(.25, 1.0, P[2])); return c * (1 - q * np.array([.45, .82, .78]))
        staves(p, [(.408, -.04), (.420, .36), (.420, .74), (.406, 1.10)], 13, W, ['#a8703f', '#8f5c34', '#b07a48'][i], at, groove=.016, gap=.18, tone=.17, rot=rot, wear=0, dirt=.6, fn=wine)
        p.lathe([(.406, 1.095), (.398, 1.115), (.350, 1.110)], W, '#8a5a34', at=at, rot=(0, 0, turn), seg=13, wear=.5, dirt=0)
        for z, R in ((.13, .409), (.62, .417), (.99, .407)): p.lathe([(R + .002, z - .036), (R + .017, z - .030), (R + .017, z + .030), (R + .002, z + .036)], M, '#6a7280', at=at, rot=(0, 0, turn), seg=13, wear=.6, dirt=.5, vary=.12)
    p.paint([a['urn']], wear=0, dirt=0, bottom='#5a2a1a', ao=.7, fn=lambda P, N, c: c * (1 + .5 * nz(P, 8, 2)))
    p.bend(a['urn'], lambda v: v * 1 if (v - Vector((.10, -.17, 1.36))).length > .11 else Vector((v.x - .022, v.y + .03, v.z)))    # it has been dropped before
    p.paint([v for k, v in a.items() if k != 'urn'], wear=0, dirt=0, ao=.6)
    p.cyl(.178, .06, G, '#ffffff', at=(0, 0, 1.165), seg=12, bevel=0); tinted(p.parts[-1], lambda v: (1, 1, 1) if nz(v, 14) > 0 else (.45, .30, .25))
    for i in range(11): q = 2 * math.pi * i / 11; slab(p, (.045, .03, .075), M, '#33363d', (math.sin(q) * .19, -math.cos(q) * .19, 1.165), (0, 0, math.degrees(q)), skip='-z +z', wear=0, dirt=0)
    p.lathe([(.15, 1.195), (.205, 1.195), (.21, 1.215), (.15, 1.225)], M, '#33363d', seg=14, dirt=0)
    p.lathe([(.215, 1.115), (.24, 1.115), (.235, 1.128), (.215, 1.13)], M, '#33363d', seg=14, dirt=0)
    for x in (-.42, .42): slab(p, (.16, .22, 1.05), W, '#2a1a12', (x, 0, .50), skip='-x +x -z +z', wear=0, dirt=0, ao=0)
    # snow on the lids, thin round the hot urn
    for x in (-.84, .84): pillow(p, .79, .79, .060, (x, 0, 1.095), n=13, sq=1, rings=3, soft=.35, lump=.22)
    V = []; T = []; m = 14
    for R, z, t in ((.400, 1.10, .7), (.392, 1.14, 1), (.315, 1.15, 1), (.262, 1.115, .8)):
        for k in range(m): q = 2 * math.pi * k / m; V.append(Vector((math.cos(q) * R, math.sin(q) * R, z + .010 * nz((math.cos(q), math.sin(q), R), 3)))); T.append((t * .92, t * .96, 1))
    F = [(j * m + k, j * m + (k + 1) % m, (j + 1) * m + (k + 1) % m, (j + 1) * m + k) for j in range(3) for k in range(m)]; p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q + UP * .3).normalized() for q in _normals(V, F)], tint=T, snow=True)
    # orange slices and two tin mugs, frozen where they were put down
    for x, y, t in ((-1.04, -.16, 8), (-.95, -.24, -6), (.72, -.22, 5)):
        n = 8; V = [Vector((0, 0, .013))]; T = [(1.2, 1.25, 1.5)]
        for R, z, c in ((.046, .013, 1), (.060, .010, 0), (.060, -.012, 0)):
            for k in range(n): q = 2 * math.pi * k / n; V.append(Vector((math.cos(q) * R, math.sin(q) * R, z))); T.append((1.1, 1.0 if k % 3 else 1.6, .8 if k % 3 else 3) if c else (.95, .50, .2))
        p.place(p.mesh(V, _rings(n, 3), W, '#f29a3a', tint=T, wear=0, dirt=0, ao=0, smooth=30), (x, y, 1.160), (t, t, 0))
    for x, y, q, c in ((-.74, -.17, 200, '#9fb4c2'), (.98, -.16, -40, '#c24a40')):                     # stuck fast, still half full
        k = len(p.parts); p.lathe([(.050, .0), (.054, .062), (.049, .062), (.047, .045), (.001, .045)], M, c, seg=7, wear=0, dirt=0, smooth=60, ao=.4, fn=lambda P, N, u: lin('#4a0f1c') if P[2] < 1.182 and N[2] > .6 else u); strip(p, [(.050, 0, .054), (.084, 0, .046), (.080, 0, .016), (.050, 0, .010)], .008, M, c)
        for o in p.parts[k:]: p.place(o, (x, y, 1.128), (0, 0, q))
    skirt(p, 1.22, .36, .13, .30, n=20, sq=.35, inset=.10)
    p.finish()


def fm_log_stack():
    p = Prop('fm_log_stack', kind='prop', seed=63); K, W, M = 'srf_bark', 'srf_wood', 'srf_metal'; r = p.rnd
    slab(p, (2.36, .66, .96), K, '#4d392b', (0, 0, .44), skip='-z', wear=0, dirt=0, ao=0)
    bark = ['#8a6547', '#75543e', '#98745a', '#9c8570', '#7d5640']
    bv, bf, bt, wv, wf, wt = [], [], [], [], [], []; z = .115; row = 0
    def log(x, z, R, split):
        n = 7; ph = r.random() * 6; o = [(math.cos(ph + 2 * math.pi * k / n) * R * r.uniform(.92, 1.06), math.sin(ph + 2 * math.pi * k / n) * R * r.uniform(.92, 1.06)) for k in range(n)]
        if split: o = [(px, pz) if px * math.cos(ph) + pz * math.sin(ph) < R * .12 else (px * .25 + math.cos(ph) * R * .1, pz * .25 + math.sin(ph) * R * .1) for px, pz in o]
        tone = lin(bark[r.randrange(5)]) * r.uniform(.8, 1.2); hue = np.array([r.uniform(.92, 1.1), 1, r.uniform(.85, 1.08)]) * r.uniform(.82, 1.12)
        for s in (-1, 1):
            Y = s * (.448 - r.random() ** 2 * .07); k = len(bv)
            bv.extend([Vector((x + a, Y - s * .16, z + b)) for a, b in o] + [Vector((x + a * .93, Y, z + b * .93)) for a, b in o])
            bt.extend([tuple(tone * .7)] * n + [tuple(tone * .9)] * n)
            for j in (0,): bf.extend([(k + j * n + i, k + j * n + (i + 1) % n, k + j * n + n + (i + 1) % n, k + j * n + n + i)[::(1 if s < 0 else -1)] for i in range(n)])
            k = len(wv); off = (r.uniform(-.15, .15) * R, r.uniform(-.15, .15) * R)
            wv.append(Vector((x + off[0], Y, z + off[1]))); wt.append(tuple(lin('#a5622f') * hue))
            for q, c in ((.40, '#dcae70'), (.90, '#e8c78e')): wv.extend([Vector((x + a * q + off[0] * (1 - q), Y, z + b * q + off[1] * (1 - q))) for a, b in o]); wt.extend([tuple(lin(c) * hue)] * n)
            wf.extend([(k, k + 1 + i, k + 1 + (i + 1) % n)[::(1 if s < 0 else -1)] for i in range(n)] + [(k + 1 + i, k + 1 + n + i, k + 1 + n + (i + 1) % n, k + 1 + (i + 1) % n)[::(1 if s < 0 else -1)] for i in range(n)])
    for row, (z, R0, n) in enumerate(((.13, .15, 8), (.375, .15, 8), (.62, .15, 8), (.85, .13, 9))):
        w = 2.34 / n; x = -1.17
        rs = [R0 * r.uniform(.84, 1.10) for _ in range(n)]; k = 2.34 / (2 * sum(rs)); 
        for R in rs: R *= k; x += R; log(x, z + r.uniform(-.012, .012), min(R * 1.05, .165), r.random() < .22); x += R
    p.mesh(bv, bf, K, '#ffffff', tint=bt, wear=0, dirt=.5, vary=.1, smooth=70, ao=.8); p.mesh(wv, wf, W, '#ffffff', tint=wt, wear=0, dirt=.35, vary=.1, smooth=20, ao=.7)
    # a stout upright at each corner, a brace across each end
    for x in (-1.235, 1.235):
        for y in (-.36, .36): p.box((.115, .115, 1.14), W, '#7a5638', at=(x, y, .49), rot=(0, 0, r.uniform(-6, 6)), bevel=.02, wear=.5, dirt=.6, wonky=.006)
        for t in (-1, 1): o = slab(p, (.045, 1.05, .10), W, '#8f6a48', wear=.4, dirt=.4); p.place(o, (0, 0, 0), (t * 46, 0, 0)); p.place(o, (x + (.032 if x > 0 else -.032) * t, 0, .52))
        p.nails([(x + math.copysign(.062, x), y, z_) for y in (-.33, .33) for z_ in (.18, .86)], r=.02, normal=(math.copysign(1, x), 0, 0), mat=M)
    # orange lichen on the uprights
    for x, z_, s, q in ((-1.235, .72, -1, .040), (-1.222, .63, -1, .024), (1.24, .34, -1, .036), (1.235, .80, 1, .042), (-1.24, .45, 1, .034), (-1.228, .53, 1, .020)): o = poly(p, ell(q, q * 1.2, 7), K, '#e0902f', ao=0, dirt=0); p.place(o, (0, 0, 0), (0, 0, 0 if s < 0 else 180)); p.place(o, (x, s * .424, z_))
    skirt(p, 1.18, .42, .08, .22, n=16, sq=.2)
    # snow quilt
    n = 15; prof = [(-.452, .93, .60), (-.462, 1.02, .85), (-.40, 1.09, 1), (-.20, 1.12, 1), (.0, 1.115, 1), (.20, 1.12, 1), (.40, 1.09, 1), (.462, 1.02, .85), (.452, .93, .60)]; V, T = [], []
    for i in range(n + 1):
        x = -1.2 + 2.4 * i / n; e = min(1, (1.205 - abs(x)) / .16) ** .5 if abs(x) < 1.2 else 0; tr = math.exp(-((x - .1) / .62) ** 2)
        for y, z_, t in prof: k = nz((x, y, 1), 1.8, 2); V.append(Vector((x, y * (.93 + .07 * e), (z_ - .95) * (.25 + .75 * e) + .95 + .035 * k * (z_ > 1) - (.03 if z_ > 1.1 else 0) * (abs(y) < .1) * tr + (0 if z_ > 1 else .05 * nz((x * 2.4, y, 4), 1, 1))))); T.append((t * .92, t * .97, 1))
    m = len(prof); F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(n) for j in range(m - 1)]
    p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q + UP * .2).normalized() for q in _normals(V, F)], tint=T, snow=True)
    # the axe: head sunk in, haft lying along the top
    p.tube([(-.30, -.06, 1.115), (.05, -.05, 1.128), (.42, -.055, 1.12), (.62, -.05, 1.115)], [.017, .015, .016, .021], W, '#e0b272', seg=6, wear=0, dirt=0, ao=0)
    V = [Vector(q) for q in ((-.40, -.10, 1.148), (-.25, -.10, 1.148), (-.23, .02, 1.143), (-.18, .13, 1.10), (-.47, .13, 1.10), (-.41, .02, 1.143), (-.40, -.10, 1.09), (-.25, -.10, 1.09), (-.23, .02, 1.09), (-.18, .13, 1.09), (-.47, .13, 1.09), (-.41, .02, 1.09))]
    p.mesh(V, [(0, 1, 2, 5), (5, 2, 3, 4)] + [(i + 6, (i + 1) % 6 + 6, (i + 1) % 6, i) for i in range(6)], M, '#d8453a', wear=0, dirt=0, ao=0, smooth=30, fn=lambda P, N, c: lin('#cdd6de') if P[1] > .1 else c)
    p.finish()


def fm_sleigh():
    p = Prop('fm_sleigh', kind='prop', seed=18); I, M, C = 'srf_paint', 'srf_metal', 'srf_cloth'; r = p.rnd; a = p.sculta(); gold = '#e0b04c'
    p.paint([a['near'], a['far'], a['hull']], wear=.35, dirt=.25, vary=.12, bottom='#74131c', ao=.8); p.paint([a['runner1'], a['runner2']], color='#d0a045', mat=I, wear=.5, dirt=.3)
    line = [(-1.10, .20), (-.93, .165), (.86, .165), (.97, .24), (1.03, .37), (1.05, .57), (1.08, .79), (1.13, .95), (1.10, 1.02), (1.05, .98), (1.00, .88), (.90, .78), (.62, .725), (-.47, .725), (-.77, .795), (-.96, .925), (-1.08, 1.04), (-1.17, 1.06), (-1.20, .96), (-1.15, .70), (-1.10, .20)]
    for s in (-1, 1):
        Y = s * .549; strip(p, [(x, Y, z) for x, z in line], .010, I, gold)
        f = lambda q, c, x, z, d=0: p.place(p.place(poly(p, q if s < 0 else [(-u, w) for u, w in q][::-1][::1], I, c, ao=0, dirt=0), (0, 0, 0), (0, 0, 0 if s < 0 else 180)), (x, s * (.550 + d), z))
        for x, z, q in ((.80, .40, 1), (-.98, .50, 1)):                                    # painted flourish
            f(heart(.085), gold, x, z)
            for m in (-1, 1): f(ell(.05, .022, 6, .4 * m), gold, x + m * .12, z - .03)
        for x, z, m in ((-1.11, .215, 1), (.87, .215, -1)):                                 # brass corner irons
            for sz, dx, dz in (((.26, .014, .07), .13 * m, 0), ((.07, .014, .24), .035 * m, .10)): slab(p, sz, M, '#c99a45', (x + dx - .035 * m, s * .552, z + dz - .05), skip='-z ' + ('+y' if s < 0 else '-y'), wear=.4, dirt=.3)
        b = [(-.30 + .19 * i, .555 - .055 * math.sin(math.pi * i / 6)) for i in range(7)] if s > 0 else [(-.05 + .145 * i, .575 - .055 * math.sin(math.pi * i / 6)) for i in range(7)]
        o = p.tube([(x, s * .556, z) for x, z in b], .026, C, '#9a6238', seg=4, caps=False, wear=0, dirt=0)                      # harness strap with its bells
        for x, z in b: ball(p, .036, M, '#e8bd55', (x, s * .580, z - .035), seg=5, rings=3)
    slab(p, (.05, 1.0, .10), M, '#c99a45', (-1.215, 0, .92), skip='+x', wear=.4)
    # the load, flat to the top: sacks, parcels, nothing addressed to you
    def parcel(sz, c, rib, at, rot):
        k = len(p.parts); p.box(sz, C, c, bevel=.022, wear=.2, dirt=0, wonky=.008, vary=.12)
        for w in ((.055, sz[1] + .012, sz[2] + .012), (sz[0] + .012, .055, sz[2] + .012)): slab(p, w, I, rib, skip='-z', wear=0, dirt=0)
        for o in p.parts[k:]: p.place(o, at, rot)
    parcel((.44, .52, .40), '#3f6f58', '#e8d9b0', (.70, -.24, .955), (0, 0, 5)); parcel((.46, .42, .36), '#d9c08a', RED, (.68, .26, .935), (0, 0, -7)); parcel((.40, .44, .42), '#3c5f8f', gold, (-.74, .26, .945), (0, 0, 4))
    def sack(at, s, c):
        o = p.lathe([(.001, -.24), (.20, -.23), (.275, -.06), (.24, .12), (.07, .22), (.10, .275), (.001, .27)], C, c, seg=9, wobble=.13, dirt=0, wear=0, smooth=80, vary=.1); p.bend(o, lambda v: Vector((v.x * s[0], v.y * s[1], v.z * s[2]))); p.place(o, at, (r.uniform(-7, 7), r.uniform(-7, 7), r.random() * 90)); strip(p, [Vector(at) + Vector((math.cos(q) * .075, math.sin(q) * .075, .21 * s[2])) for q in np.linspace(0, 6.28, 7)], .013, C, '#7a5a3a')
    sack((.22, .22, .93), (1.0, 1.0, .95), '#b08e60'); sack((-.26, .25, .94), (1.05, 1.0, .92), '#a07c50'); sack((-.80, -.24, .94), (.95, .95, .92), '#bd9c6c')
    bed = pillow(p, 1.98, 1.02, .30, (0, 0, .74), n=14, rings=3, sq=.35)      # the parcels sit in a bed of snow
    # tartan blanket thrown over the near side
    n, m = 9, 12; path = [(.10, 1.150), (-.05, 1.165), (-.22, 1.16), (-.38, 1.14), (-.48, 1.09), (-.545, .99), (-.572, .87), (-.580, .76), (-.590, .65), (-.600, .55), (-.608, .46), (-.606, .38), (-.595, .33)]; G = []
    for j in range(m + 1):
        for i in range(n + 1):
            x = -.60 + .62 * i / n; y, z = path[j]; w = max(0, (j - 4) / 8); G.append(Vector((x + .02 * w * math.sin(j), y - .016 * w * (1 + math.sin(i * 1.9)), z + (.012 * math.sin(i * 1.3 + j) if j < 5 else -.03 * w * math.sin(i * .9)))))
    V, F, T, N = [], [], [], []; N0 = _normals(G, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i)[::-1] for j in range(m) for i in range(n)])
    bx, by = [0, 1, 0, 0, 2, 0, 0, 1, 0], [0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 2, 0]; col = {0: lin('#1f5a3c'), 1: lin('#16264f'), 2: lin('#e8c040')}
    for j in range(m):
        for i in range(n):
            q = [j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1]; k = len(V); V += [G[u] for u in q]; N += [N0[u] for u in q]; F.append((k, k + 1, k + 2, k + 3)); c = (col[bx[i]] + col[by[j]]) / 2 if bx[i] or by[j] else lin('#a8242c'); T += [tuple(c)] * 4
    blanket = p.mesh(V, F, C, '#ffffff', normals=N, tint=T, wear=0, dirt=0, vary=0, ao=.7)
    # the parking ticket, under the strap
    o = poly(p, [(-.055, -.09), (.055, -.09), (.055, .09), (-.055, .09)], I, '#f4e27a', thick=.004, ao=0, dirt=0, vary=0); p.place(o, (.312, -.592, .415), (0, 7, 0))
    for z, w in ((.05, .07), (.02, .08), (-.01, .06), (-.04, .08)): o = poly(p, [(-w / 2, -.006), (w / 2, -.006), (w / 2, .006), (-w / 2, .006)], I, '#c23b30' if z == .05 else '#3a3a48', ao=0, dirt=0); p.place(o, (.312 + z * .12, -.598, .405 + z), (0, 7, 0))
    # one quilt of snow over the load, broken only by the blanket; a dab in the curl of each runner
    p.snow_cap([o for o in p.parts if o not in (blanket, bed)], under=[blanket], depth=.045, overhang=.4, zmin=.7, tris=490, smooth=1.3)
    for s in (-1, 1): pillow(p, .16, .08, .07, (1.19, s * .55, .59), n=7, rings=2, sq=1)
    skirt(p, 1.16, .56, .15, .24, n=26)
    p.finish()


def fm_rail():
    p = Prop('fm_rail', kind='repeat', seed=5); K, G = 'srf_planks', 'glow_ffb55a'; r = p.rnd; green = '#4d977a'; n = 8; w = 2.36 / n
    # tongue-and-groove: a board, a V, a board. Both faces, from 0.3 m under the ground to the cap
    for s in (-1, 1):
        V, F, T = [], [], []; zs = (-.31, .02, .62, .90)
        for i in range(n):
            t = 1 + r.uniform(-.16, .16); k = len(V)
            for z in zs:
                bare = float(z > .8); c = lin(green) * t * (.80 if z < .1 else 1) * (1 - bare) + lin('#9a7a58') * t * bare; x0, x1 = -1.18 + w * i + .0015, -1.18 + w * (i + 1) - .0015
                V += [Vector((x0, s * .050, z)), Vector((x0 + .022, s * .067, z)), Vector((x1 - .022, s * .067, z)), Vector((x1, s * .050, z))]; T += [tuple(c * .30), tuple(c), tuple(c * .94), tuple(c * .30)]
            for j in range(len(zs) - 1):
                for q in range(3): a = k + j * 4 + q; F.append((a, a + 1, a + 5, a + 4)[::(1 if s < 0 else -1)])
        p.mesh(V, F, K, '#ffffff', tint=T, wear=0, dirt=0, vary=.12, smooth=20, ao=.3, grain=(0, 0, 1))
        slab(p, (2.36, .016, .11), K, '#3d7f66', (0, s * .072, .20), skip=('+y' if s < 0 else '-y') + ' -x +x -z', dirt=.3)
    slab(p, (2.4, .08, 1.2), K, '#1c3a30', (0, 0, .29), skip='-x +x -z +z', wear=0, dirt=0, ao=0)     # nothing to peep through
    for s in (-1, 1): slab(p, (.075, .16, 1.23), K, '#3d7f66', (s * 1.2125, 0, .305), skip='-z +z ' + ('-x' if s < 0 else '+x'), dirt=.5, wear=0, grain=(0, 0, 1))
    # snow cap: starts and ends with the same shape, so a row of these has one unbroken quilt
    prof = [(-.076, .875, .62), (-.088, .925, .86), (-.050, .982, 1), (.0, .995, 1), (.050, .982, 1), (.088, .925, .86), (.076, .875, .62)]; m = len(prof); V, T = [], []; N = 9
    for i in range(N + 1):
        e = math.sin(math.pi * i / N) ** .5 if 0 < i < N else 0
        for y, z, t in prof: q = nz((i * .61, y * 5, 2), 1, 3) * e; V.append(Vector((-1.25 + 2.5 * i / N, y * (1 + .10 * q), z + .035 * q * (1 if z > .9 else 1.6) - .012 * e * (z > .95)))); T.append((t * .92, t * .97, 1))
    F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(N) for j in range(m - 1)]
    p.mesh(V, F, SNOW, SNOW_TOP, normals=[(q + UP * .15).normalized() for q in _normals(V, F)], tint=T, snow=True)
    # one swag of fir with three bulbs, inside 3 cm of the boards
    n = 11; sag = lambda x: .80 - .27 * (1 - (x / 1.16) ** 2); V, F, T = [], [], []
    for i in range(n):
        x = -1.16 + 2.32 * i / (n - 1); q = (.075 if i % 2 else .045) * (.6 if i in (0, n - 1) else 1)
        for k, (dy, dz) in enumerate(((.25, 1), (-.62, .35), (-.62, -.45), (.25, -1.05))): V.append(Vector((x + (.03 if k in (0, 3) else 0), -.068 + min(.0, dy) * .058, sag(x) + dz * q))); e = 1.15 if (i % 2 and k in (0, 3)) else .75; T.append((e, e, e * .9))
    F = [(i * 4 + k, i * 4 + k + 1, (i + 1) * 4 + k + 1, (i + 1) * 4 + k)[::-1] for i in range(n - 1) for k in range(3)]
    p.mesh(V, F, 'srfw_needle', '#3f8f62', tint=T, wear=0, dirt=0, ao=0, smooth=180)
    V, F = [], []
    for x in (-.62, 0, .62):
        k = len(V); c = Vector((x, -.086, sag(x) - .06)); V += [c + Vector((0, -.022, 0))] + [c + Vector((math.cos(a) * .034, .006, math.sin(a) * .042)) for a in (i * math.pi / 3 for i in range(6))]; F += [(k, k + 1 + i, k + 1 + (i + 1) % 6) for i in range(6)]
    p.mesh(V, F, G, '#ffffff', smooth=180)
    p.finish(budget=560)
