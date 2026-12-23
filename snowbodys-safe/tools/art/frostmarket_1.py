"""Frostmarket props, first set. Every fm_<name>() below builds one GLB; run them with
     node tools/art/make.mjs fm_fountain [fm_carousel ...] --mood night-market --close
Blender axes: Z up, the front faces -Y (which is +Z in the game). Sizes follow js/shared/levels/frostmarket.js."""
import kit
from kit import *

pi, sin, cos = math.pi, math.sin, math.cos
V3 = Vector
ST, IC, PT, CV, WD, PL, MT, PP, CL, RP = ('srf_' + s for s in 'stone ice paint canvas wood planks metal paper cloth rope'.split())
OX, CREAM, TEAL, GOLD, BRASS = '#a3262a', '#f0dfba', '#1f7f7c', '#d9a441', '#c8923a'


# ---------------------------------------------------------------- shapes that cost little
def frame(n, up=None):
    """Right, up and normal of a flat surface facing n, as its viewer sees them."""
    n = V3(n).normalized(); up = V3(up) if up else V3((0, 1, 0)) if abs(n.z) > .9 else V3((0, 0, 1))
    r = up.cross(n).normalized(); return r, n.cross(r), n


def slab(p, c, w, h, d, n=(0, -1, 0), mat=PL, col='#8a6244', b=.012, roll=0, wonk=0, up=None, **kw):
    """A board with bevelled front edges and no back (18 triangles). c = middle of its back face."""
    r, u, n = frame(n, up); c = V3(c); a = math.radians(roll); r, u = r * cos(a) + u * sin(a), u * cos(a) - r * sin(a)
    j = [(p.rnd.uniform(-wonk, wonk), p.rnd.uniform(-wonk, wonk)) for _ in range(4)]; V = []; b = min(b, d * .8, w * .3, h * .3)
    for e, z in ((0, 0), (0, d - b), (b, d)):
        for k, (x, y) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
            V.append(c + r * (x * (w / 2 - e) + j[k][0]) + u * (y * (h / 2 - e) + j[k][1]) + n * z)
    F = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in (0, 1) for k in range(4)] + [(8, 9, 10, 11)]
    return p.mesh(V, F, mat, col, **kw)


def bar(p, a, b, w, d, n=(0, -1, 0), mat=WD, col='#5a3d2a', cuts=0, ends=True, **kw):
    """A square timber from a to b lying on a surface that faces n: front and two sides, ends closed (10 triangles)."""
    a, b = V3(a), V3(b); n = V3(n).normalized(); t = (b - a).normalized(); s = t.cross(n) * w / 2; V, F = [], []; m = cuts + 1
    for i in range(m + 1):
        q = a.lerp(b, i / m); V += [q - s, q - s + n * d, q + s + n * d, q + s]
    for i in range(m):
        for k in range(3):
            j = i * 4 + k; F.append((j, j + 4, j + 5, j + 1))
    F += [(0, 1, 2, 3), (m * 4 + 3, m * 4 + 2, m * 4 + 1, m * 4)] if ends else []
    return p.mesh(V, [f[::-1] for f in F], mat, col, **kw)


def poly(p, pts, c, s=1, n=(0, -1, 0), mat=PT, col='#ffffff', d=0, b=0, off=.004, up=None, flip=False, roll=0, **kw):
    """A flat cut-out: 2D points (right, up). d > 0 gives it thickness and b a bevel: carved relief, signs, silhouettes."""
    r, u, n = frame(n, up); c = V3(c); a = math.radians(roll); r, u = r * cos(a) + u * sin(a), u * cos(a) - r * sin(a)
    P = [((-x if flip else x) * s, y * s) for x, y in pts]
    if sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) < 0:
        P.reverse()
    m = len(P); at = lambda q, z: c + r * q[0] + u * q[1] + n * z
    kw.setdefault('dirt', 0); kw.setdefault('wear', 0 if not d else .5)
    if not d:
        return p.mesh([at(q, off) for q in P], [tuple(range(m))], mat, col, **kw)
    I = []
    for i in range(m):                                               # inset ring
        a0, a1, a2 = (V3((*P[(i + k) % m], 0)) for k in (-1, 0, 1)); e1, e2 = (a1 - a0).normalized(), (a2 - a1).normalized()
        q = V3((-e1.y - e2.y, e1.x + e2.x, 0)); q = q.normalized() * b if q.length > 1e-3 else q; I.append((a1.x + q.x, a1.y + q.y))
    V = [at(q, 0) for q in P] + [at(q, d - b) for q in P] + ([at(q, d) for q in I] if b else [])
    k = 2 if b else 1
    F = [(j * m + i, j * m + (i + 1) % m, j * m + m + (i + 1) % m, j * m + m + i) for j in range(k) for i in range(m)] + [tuple(k * m + i for i in range(m))]
    return p.mesh(V, F, mat, col, **kw)


_F = {}
for row in '''A 0,0,.5,1 .5,1,1,0 .2,.38,.8,.38|B 0,0,0,1 0,1,.7,1 .7,1,.8,.55 0,.52,.85,.52 .85,.52,.9,0 0,0,.9,0|C 1,1,0,1 0,1,0,0 0,0,1,0
D 0,0,0,1 0,1,.7,1 .7,1,1,.6 1,.6,1,.3 1,.3,.7,0 .7,0,0,0|E 1,1,0,1 0,1,0,0 0,0,1,0 0,.5,.8,.5|F 0,0,0,1 0,1,1,1 0,.5,.8,.5|G 1,1,0,1 0,1,0,0 0,0,1,0 1,0,1,.45 1,.45,.55,.45
H 0,0,0,1 1,0,1,1 0,.5,1,.5|I .5,0,.5,1|K 0,0,0,1 0,.45,1,1 .3,.6,1,0|L 0,1,0,0 0,0,1,0|M 0,0,0,1 0,1,.5,.4 .5,.4,1,1 1,1,1,0|N 0,0,0,1 0,1,1,0 1,0,1,1|O 0,0,0,1 0,1,1,1 1,1,1,0 1,0,0,0
P 0,0,0,1 0,1,1,1 1,1,1,.45 1,.45,0,.45|R 0,0,0,1 0,1,1,1 1,1,1,.5 1,.5,0,.5 .4,.5,1,0|S 1,1,0,1 0,1,0,.52 0,.52,1,.48 1,.48,1,0 1,0,0,0|T .5,0,.5,1 0,1,1,1|U 0,1,0,0 0,0,1,0 1,0,1,1
V 0,1,.5,0 .5,0,1,1|W 0,1,.25,0 .25,0,.5,.6 .5,.6,.75,0 .75,0,1,1|Y 0,1,.5,.5 1,1,.5,.5 .5,.5,.5,0|2 0,1,1,1 1,1,1,.5 1,.5,0,.5 0,.5,0,0 0,0,1,0|. .4,0,.6,0'''.replace('\n', '|').split('|'):
    k, *seg = row.split(' '); _F[k] = [tuple(map(float, s.split(','))) for s in seg]


def text(p, s, c, h, n=(0, -1, 0), mat=PT, col='#ffffff', t=.16, w=.62, gap=.3, off=.004, roll=0, up=None, arch=0, jitter=0, **kw):
    """Hand-painted capitals, two triangles a stroke, centred on c."""
    r, u, n = frame(n, up); c = V3(c); a = math.radians(roll); r, u = r * cos(a) + u * sin(a), u * cos(a) - r * sin(a)
    adv = (w + gap) * h; W = len(s) * adv - gap * h; V, F = [], []
    for i, ch in enumerate(s):
        jy = p.rnd.uniform(-jitter, jitter) * h; mid = (i + .5) / len(s) * 2 - 1
        for x0, y0, x1, y1 in _F.get(ch, []):
            q = [((i * adv - W / 2) + x * w * h, (y - .5) * h + jy + arch * (1 - mid * mid)) for x, y in ((x0, y0), (x1, y1))]
            dx, dy = q[1][0] - q[0][0], q[1][1] - q[0][1]; L = math.hypot(dx, dy); e = t * h / 2; dx, dy = dx / L * e, dy / L * e; k = len(V)
            for (x, y), sx, sy in ((q[0], -dx + dy, -dy - dx), (q[1], dx + dy, dy - dx), (q[1], dx - dy, dy + dx), (q[0], -dx - dy, -dy + dx)):
                V.append(c + r * (x + sx) + u * (y + sy) + n * off)
            F.append((k, k + 1, k + 2, k + 3))
    kw.setdefault('dirt', 0); kw.setdefault('vary', .04); return p.mesh(V, F, mat, col, wear=0, **kw)


def grid(p, f, us, vs, mat, col, flip=False, **kw):
    """A smooth sheet through f(u, v), with the true normals of f."""
    P, N, F = [], [], []; e = 1e-3; m = len(vs)
    for u in us:
        for v in vs:
            P.append(V3(f(u, v))); a = V3(f(u + e, v)) - V3(f(u - e, v)); b = V3(f(u, v + e)) - V3(f(u, v - e)); n = a.cross(b); n = n.normalized() if n.length > 1e-12 else V3((0, 0, 1)); N.append(-n if flip else n)
    for i in range(len(us) - 1):
        for j in range(m - 1):
            q = (i * m + j, i * m + m + j, i * m + m + j + 1, i * m + j + 1); F.append(q[::-1] if flip else q)
    kw.setdefault('wear', 0); return p.mesh(P, F, mat, col, normals=N, **kw)


def stripes(p, f, n, vs, mat, cols, sub=2, lo=0, hi=1, flip=False, **kw):
    """The same sheet cut into n stripes along u, every colour its own part, so the edges stay sharp."""
    out = []
    for c, col in enumerate(cols):
        P, N, F = [], [], []; e = 1e-3; m = len(vs)
        for s in range(c, n, len(cols)):
            for i in range(sub + 1):
                u = lo + (hi - lo) * (s + i / sub) / n
                for v in vs:
                    a = V3(f(u + e, v)) - V3(f(u - e, v)); b = V3(f(u, v + e)) - V3(f(u, v - e)); q = a.cross(b); q = q.normalized() if q.length > 1e-12 else V3((0, 0, 1)); P.append(V3(f(u, v))); N.append(-q if flip else q)
                if i:
                    k = len(P) - 2 * m
                    for j in range(m - 1):
                        q = (k + j, k + m + j, k + m + j + 1, k + j + 1); F.append(q[::-1] if flip else q)
        out.append(p.mesh(P, F, mat, col, normals=N, wear=0, **kw))
    return out


def bulbs(p, pts, r, mat):
    """Round little lamps, 20 triangles each, all one part."""
    g = (1 + 5 ** .5) / 2; I = [V3(v).normalized() for v in ((-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1))]
    T = ((0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1))
    V, F, N = [], [], []
    for q in pts:
        k = len(V); V += [V3(q) + v * r for v in I]; N += I; F += [tuple(k + i for i in t) for t in T]
    return p.mesh(V, F, mat, '#ffffff', normals=N, wear=0, dirt=0, ao=0)


def domes(p, pts, r, n, mat, col, seg=7, rings=3, depth=.95, **kw):
    """The visible half of small round goods (apples, nuts), facing n; seg * (2 rings - 1) triangles each."""
    a_, b_, n = frame(n); V, F, N = [], [], []
    for q in pts:
        k = len(V); R = r * p.rnd.uniform(.88, 1.1); w = p.rnd.random(); V.append(V3(q) + n * R * depth); N.append(n)
        for i in range(1, rings + 1):
            t = pi / 2 * 1.1 * i / rings
            for j in range(seg):
                d = (a_ * cos(2 * pi * (j + w) / seg) + b_ * sin(2 * pi * (j + w) / seg)) * sin(t) + n * cos(t); V.append(V3(q) + d * R); N.append(d)
        F += [(k, k + 1 + j, k + 1 + (j + 1) % seg) for j in range(seg)] + [(k + 1 + i * seg + j, k + 1 + i * seg + seg + j, k + 1 + i * seg + seg + (j + 1) % seg, k + 1 + i * seg + (j + 1) % seg) for i in range(rings - 1) for j in range(seg)]
    return p.mesh(V, F, mat, col, normals=N, wear=0, dirt=0, **kw)


def polar(r, a, z=0):
    return V3((r * cos(a), r * sin(a), z))


def arcblock(p, prof, a0, a1, sub, mat, col, **kw):
    """A stone of a round wall: a closed (radius, z) outline swept from a0 to a1, with closed ends."""
    m = len(prof); V = [polar(r, a0 + (a1 - a0) * i / sub, z) for i in range(sub + 1) for r, z in prof]
    F = [(i * m + k, i * m + m + k, i * m + m + (k + 1) % m, i * m + (k + 1) % m) for i in range(sub) for k in range(m)] + [tuple(range(m)), tuple(sub * m + k for k in reversed(range(m)))]
    return p.mesh(V, F, mat, col, **kw)


def snow_ring(p, inner, outer, base, depth, seg, n=6, a0=0, a1=2 * pi, lip=.04, z_amp=.25, sd=0):
    """Snow lying in a ring (or a wedge of one) on a round thing, as one clean grid: smooth outlines for few triangles.
    inner/outer: angle -> radius; base: radius, angle -> height of what it lies on; depth in metres."""
    full = a1 - a0 > 6.28; inner = inner if callable(inner) else (lambda a, q=inner: q); outer = outer if callable(outer) else (lambda a, q=outer: q)
    def f(u, v):
        a = a0 + (a1 - a0) * u; x = -cos(pi * v); r0, r1 = inner(a), outer(a); r = (r0 + r1) / 2 + (r1 - r0) / 2 * x; h = math.sqrt(max(0, 1 - x ** 4))
        if not full:
            h *= min(1, math.sqrt(max(0, 1 - (2 * u - 1) ** 6)) + .001)
        q = polar(r, a); return V3((q.x, q.y, base(r, a) - lip * (1 - h) + depth * h * (1 + z_amp * nz((q.x, q.y, sd), 1.5, p.seed))))
    us = np.linspace(0, 1, seg + 1); vs = np.linspace(0, 1, n + 1); P, N, F = [], [], []; e = 2e-3
    for u in us:
        for v in vs:
            uu, vv = min(max(u, e) if not full else u, 1 - e if not full else 1), min(max(v, .012), .988); A = f(uu + e, vv) - f(uu - e, vv); B = f(uu, vv + e) - f(uu, vv - e); m = B.cross(A); m = -m if m.z < 0 and .1 < vv < .9 else m; P.append(f(u, v)); N.append(m.normalized() if m.length > 1e-12 else V3((0, 0, 1)))
    k = n + 1
    for i in range(seg):
        for j in range(n):
            F.append((i * k + j, i * k + j + 1, i * k + k + j + 1, i * k + k + j))
    return p.mesh(P, F, SNOW, SNOW_TOP, normals=N, snow=True)


GOOSE = [(-.62, .30), (-.40, .16), (-.18, .10), (-.14, -.12), (-.26, -.16), (-.02, -.17), (-.04, .09), (.10, .10), (.14, -.10), (.04, -.15), (.28, -.14), (.22, .13), (.42, .27), (.50, .46),
         (.50, .72), (.56, .82), (.74, .84), (.58, .93), (.46, .98), (.36, .92), (.33, .76), (.34, .58), (.22, .50), (0, .52), (-.30, .44)]


# ================================================================ the fountain
def fm_fountain():
    p = Prop('fm_fountain', kind='hero', seed=11); R = p.rnd
    stone, dark = '#a39a8d', '#6d6a63'
    def moss(P, N, c):
        k = max(0, 1 - P[2] / .55) * (.55 + .7 * nz(P, 2.2, 3)) + .25 * max(0, nz(P, 3.4, 9) - .25)
        k = min(.8, max(0, k)); return c * (1 - k) + np.array([.055, .085, .03]) * k * (.7 + .5 * abs(nz(P, 9)))
    hard = []
    hard.append(p.lathe([(2.5, -.1), (2.6, .0), (2.6, .13), (2.55, .18), (2.44, .20), (2.40, .27), (2.38, .80), (2.44, .86), (2.44, .9)], ST, stone, seg=44, wobble=.004, wear=.3))
    # pilasters with a parade of carved geese between them; one of them is walking the wrong way
    for k in range(12):
        a = 2 * pi * k / 12 + .13; q = polar(2.375, a, .52); n = polar(1, a)
        hard += [slab(p, q, .24, .60, .10, n, ST, mix(stone, dark, R.uniform(0, .35)), b=.03, wear=.8), slab(p, polar(2.38, a, .25), .32, .12, .14, n, ST, stone, b=.03), slab(p, polar(2.38, a, .80), .32, .10, .13, n, ST, stone, b=.03)]
        a += pi / 12; n = polar(1, a)
        hard.append(poly(p, GOOSE, polar(2.36, a, .37), .47, n, ST, mix(stone, '#d8cdb8', .45), d=.075, b=.018, flip=k != 4, wear=.9, vary=.15))
    # rim: worn blocks, none quite level with its neighbour
    n = 18
    for k in range(n):
        a0 = 2 * pi * k / n; w = 2 * pi / n; g = .006 + R.random() * .006; z = R.uniform(-.018, .012); o = R.uniform(-.025, .0); c = mix(stone, '#c2b49c' if R.random() < .5 else dark, R.uniform(0, .5))
        hard.append(arcblock(p, [(2.10, .86 + z), (2.50 + o, .87 + z), (2.57 + o, .90 + z), (2.60 + o, .95 + z), (2.60 + o, 1.0 + z), (2.555 + o, 1.05 + z), (2.16, 1.05 + z), (2.10, 1.01 + z)], a0 + g, a0 + w - g, 2, ST, c, wear=.9, vary=.14, smooth=30))
    for o in hard:
        p.paint(o, fn=moss, dirt=.6)
    # the pool, frozen to the brim: rings of cloudy ice, white pressure cracks, darker where it is deep
    crack = [(R.uniform(0, 2 * pi), R.uniform(.5, 1)) for _ in range(9)]
    def pool(P, N, c):
        r = math.hypot(P[0], P[1]); m = .5 + .5 * nz(P, 1.6, 2) + .25 * nz(P, 5, 4); deep, pale = np.array([.045, .20, .34]), np.array([.42, .68, .80])
        t = min(1, max(0, .15 + .5 * m + .6 * max(0, r - 1.6))); return (deep + (pale - deep) * t) * (.55 + .45 * min(1, c.sum() / 1.2))
    H = lambda x, y: 1.035 + .018 * nz((x, y, 0), 1.7, 5) + .03 * sm(1.5, .9, math.hypot(x, y)) + .012 * math.sin(math.hypot(x, y) * 14) * sm(1.9, 1.0, math.hypot(x, y))
    rs, m = [.5, .85, 1.05, 1.25, 1.5, 1.75, 2.0, 2.14], 36
    pt = [(r * cos(2 * pi * (k + .5 * (i % 2)) / m), r * sin(2 * pi * (k + .5 * (i % 2)) / m)) for i, r in enumerate(rs) for k in range(m)]
    F = []
    for i in range(len(rs) - 1):
        for k in range(m):
            a, b, c, d = i * m + k, i * m + (k + 1) % m, i * m + m + k, i * m + m + (k + 1) % m
            F += [(a, c, d), (a, d, b)] if i % 2 else [(a, c, b), (b, c, d)]
    ice = p.mesh([(x, y, H(x, y)) for x, y in pt], F, IC, '#8fc4da', smooth=180, wear=0, dirt=0, vary=0); p.paint(ice, fn=pool)
    def strip(pts, w, mat, col, z=.004, **kw):
        V, F = [], []
        for i, q in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); s = V3((-t.y, t.x, 0)) * w * (1 if 0 < i < len(pts) - 1 else .15); V += [(*(q - s).xy, H(*(q - s).xy) + z), (*(q + s).xy, H(*(q + s).xy) + z)]
            if i:
                k = 2 * i; F.append((k - 2, k, k + 1, k - 1))
        return p.mesh(V, F, mat, col, wear=0, dirt=0, vary=0, **kw)
    for i, (a, L) in enumerate(crack):
        q, pts, d = polar(1.05, a), [], a + R.uniform(-.5, .5)
        for _ in range(7):
            pts.append(q.copy()); d += R.uniform(-.55, .55); q = q + polar(L * .19, d)
            if q.length > 2.1:
                break
        if i % 3 == 0:
            strip(pts, .035, IC, '#f2fbff', z=.003); strip(pts, .011, 'glow_66ccff', '#ffffff', z=.007)
        else:
            strip(pts, .013, IC, '#eefaff')
    for _ in range(26):                                             # wishes nobody will ever collect
        a, r = R.uniform(0, 2 * pi), R.uniform(1.15, 2.05); x, y = r * cos(a), r * sin(a)
        poly(p, [(cos(k * pi / 4), sin(k * pi / 4)) for k in range(8)], (x, y, H(x, y)), .055, (R.uniform(-.1, .1), R.uniform(-.1, .1), 1), IC, R.choice(['#f0ad3c', '#ffcf58', '#dfe6ea', '#d8803c']), d=.008, wear=0)
    # one lost mitten, half in the ice
    M = [(-.10, -.17), (.10, -.17), (.115, .02), (.20, .07), (.235, .15), (.19, .20), (.12, .15), (.115, .24), (.06, .315), (-.04, .32), (-.11, .24), (-.12, .05)]
    a = -1.22; q = polar(1.62, a, H(*polar(1.62, a).xy) - .012)
    poly(p, M, q, 1.0, (0.05, -.08, 1), IC, '#d8402f', d=.055, b=.02, roll=24, smooth=60); p.box((.25, .09, .075), IC, '#f3e6cf', at=q + V3((.075, -.165, .02)), rot=(4, 0, 24), bevel=.02)
    # the cascade: a carved stem, cold light in the middle, then two curtains of ice
    p.lathe([(.55, 1.0), (.50, 1.15), (.34, 1.3), (.30, 1.9), (.40, 2.15), (.62, 2.30), (.80, 2.36)], ST, stone, seg=16)
    for k in range(7):                                              # a cold light deep in the ice, seen only through the gaps
        a = 2 * pi * k / 7 + .2; bar(p, polar(.52, a, 1.02), polar(.50, a + .1, R.uniform(1.35, 1.75)), .075, .03, polar(1, a), 'glow_66ccff', '#ffffff')
    pale = ['#bfe6f5', '#9fd3ea', '#d9f3fb', '#86c3e0']
    def drip(a, r, top, L, w, foot=False, seg=5):
        c = R.choice(pale); wob = R.uniform(-.05, .05); q = lambda t, k: polar(r + .02 * sin(t * 9 + a * 5) - (.05 if not foot else 0) * t, a + wob * t, top - L * t)
        if foot:
            ts, rr = [0, .2, .55, .85, 1], [w * 1.3, w * 1.0, w * .74, w * 1.0, w * 1.8]
        else:
            ts, rr = [0, .18, .45, .75, 1], [w * 1.3, w, w * .72, w * .4, .002]
        def melt(P, N, c, top=top, L=L):
            return c * (1.0 + .5 * min(1, max(0, (P[2] - 1.0) / 1.4))) + np.array([.07, .12, .14])
        o = p.tube([q(t, 0) for t in ts], [x * (1 + .12 * R.uniform(-1, 1)) for x in rr[:-1]] + rr[-1:], IC, c, seg=seg, caps=False, smooth=180, wear=0, dirt=0, vary=.1, ao=.7); p.paint(o, fn=melt)
    for k in range(10):
        drip(2 * pi * (k + R.uniform(-.2, .2)) / 10, R.uniform(.60, .68), 2.40, 1.36, R.uniform(.11, .15), True, 5)
    for k in range(20):
        drip(2 * pi * (k + R.uniform(-.25, .25)) / 20, R.uniform(.80, .88), 2.44, R.uniform(.45, 1.12), R.uniform(.07, .105))
    for k in range(9):
        drip(2 * pi * (k + R.uniform(-.3, .3)) / 9, R.uniform(.80, .85), 2.44, 1.40, R.uniform(.08, .10), True, 6)
    for k in range(5):                                             # what fell, froze where it fell
        a = 2 * pi * (k + R.uniform(-.3, .3)) / 5; r = R.uniform(.74, .86); p.blob(R.uniform(.12, .19), IC, R.choice(pale), at=polar(r, a, 1.05), scale=(1, 1, R.uniform(.6, 1.5)), sub=2, amp=.12, wear=0, dirt=0, smooth=180, bottom='#4a9cc4')
    # the upper bowl and its beard
    bowl = p.lathe([(.80, 2.33), (1.02, 2.40), (1.22, 2.44), (1.31, 2.48), (1.35, 2.53), (1.35, 2.58), (1.30, 2.615), (1.18, 2.60), (1.12, 2.56)], ST, stone, seg=36, wobble=.006, wear=.8)
    p.lathe([(1.14, 2.58), (.9, 2.60), (.3, 2.63), (.0001, 2.63)], IC, '#8fcbe4', seg=24, wear=0, dirt=0)
    for k in range(18):
        a = 2 * pi * k / 18; p.paint(slab(p, polar(1.20, a, 2.47), .20, .10, .11, polar(1, a, -.45), ST, mix(stone, '#d0c4ae', R.random() * .6), b=.025), wear=.9)
    for k in range(26):
        a = 2 * pi * (k + R.uniform(-.35, .35)) / 26; L = R.uniform(.10, .36); w = .028 + L * .10; b = polar(1.325, a, 2.56)
        p.tube([b, b + polar(.02, a, -L * .45), b + polar(0, a, -L)], [w, w * .72, .002], IC, R.choice(pale), seg=6, caps=False, smooth=180, wear=0, dirt=0)
    # the goose
    p.lathe([(.42, 2.58), (.42, 2.70), (.36, 2.74), (.33, 2.80), (.0001, 2.80)], ST, stone, seg=14, wear=.8)
    g, gs = '#b3a99a', []
    pts = [(0, .43, 3.05), (0, .36, 3.01), (0, .22, 2.98), (0, .06, 2.96), (0, -.10, 2.97), (0, -.20, 3.03), (0, -.235, 3.12), (0, -.225, 3.22), (0, -.205, 3.31), (0, -.205, 3.36), (0, -.215, 3.42), (0, -.215, 3.46)]
    gs.append(p.tube(pts, [.02, .10, .20, .255, .25, .185, .125, .088, .082, .10, .085, .05], ST, g, seg=14, smooth=180, wear=.4, dirt=0))
    for s in (-1, 1):
        w = p.blob(1, ST, mix(g, '#d6cab5', .35), at=(s * .215, .10, 3.02), rot=(-10, s * -10, s * -7), scale=(.075, .27, .155), sub=2, amp=.05, smooth=180, wear=0, dirt=0); gs.append(w)
        for i in range(3):
            gs.append(p.tube([(s * .275, .0 + i * .03, 3.03 - i * .045), (s * .285, .16 + i * .02, 3.035 - i * .045), (s * .20, .33 + i * .01, 3.06 - i * .045)], [.012, .024, .006], ST, g, seg=4, smooth=60, dirt=0))
        p.blob(.016, ST, '#3a3833', at=(s * .083, -.235, 3.385), sub=1, amp=0, wear=0, dirt=0)
        p.box((.13, .19, .05), ST, g, at=(s * .13, -.12, 2.80), rot=(0, 0, s * 9), bevel=.02)
    for y, tip in ((-.262, -.30), (-.170, -.128)):                   # beak, wide open to the sky
        gs.append(p.tube([(0, y, 3.42), (0, (y + tip) / 2, 3.49), (0, tip, 3.545)], [.052, .036, .008], ST, '#c29a63', seg=6, smooth=80, dirt=0))
    p.tube([(0, -.215, 3.42), (0, -.215, 3.50), (.01, -.205, 3.555), (.04, -.17, 3.59), (.10, -.10, 3.585), (.155, -.045, 3.53), (.185, -.015, 3.45), (.195, -.005, 3.37)], [.030, .034, .040, .044, .038, .030, .020, .002], IC, '#d9f5ff', seg=7, smooth=180, wear=0, dirt=0)
    for x, y, z, r in ((-.03, -.20, 3.585, .02), (.215, .03, 3.42, .016), (.12, -.06, 3.60, .015)):
        p.blob(r, IC, '#e8faff', at=(x, y, z), sub=1, amp=.1, wear=0, dirt=0)
    wob = lambda q, amp, sd: (lambda a: q + amp * nz((cos(a) * 2.6, sin(a) * 2.6, sd), 1, 4))
    snow_ring(p, wob(2.10, .05, 1), wob(2.575, .07, 2), lambda r, a: 1.045 - .5 * max(0, r - 2.56), .085, 56, 7, lip=.05)
    snow_ring(p, wob(1.12, .05, 3), wob(1.345, .045, 5), lambda r, a: 2.605 - .5 * max(0, r - 1.32), .075, 40, 6, lip=.04)
    p.snow_cap(gs, depth=.045, angle=48, overhang=.3, tris=260, zmin=2.9)
    p.snow_drift(hard[0], height=.17, reach=.30, tris=620)
    p.finish()


# ================================================================ the carousel
def nodes_glb(name, parts, kind):
    """Join the GLBs of several Props into one file with a named node for each."""
    J, B = None, b''
    for node, file in parts:
        d = open(file, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); b = d[28 + n:]
        if J is None:
            J = {**g, 'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': []}
        re = []
        for m in g['materials']:
            i = next((i for i, x in enumerate(J['materials']) if x['name'] == m['name']), None)
            if i is None:
                J['materials'].append(m); i = len(J['materials']) - 1
            re.append(i)
        va, aa = len(J['bufferViews']), len(J['accessors'])
        for v in g['bufferViews']:
            v['byteOffset'] += len(B); J['bufferViews'].append(v)
        for a in g['accessors']:
            a['bufferView'] += va; J['accessors'].append(a)
        for q in g['meshes'][0]['primitives']:
            q['attributes'] = {k: v + aa for k, v in q['attributes'].items()}; q['indices'] += aa; q['material'] = re[q['material']]
        J['meshes'].append({'name': node, 'primitives': g['meshes'][0]['primitives']}); J['nodes'].append({'name': node, 'mesh': len(J['meshes']) - 1}); B += b
    J['extensionsUsed'] = sorted({'KHR_mesh_quantization'} | {e for m in J['materials'] for e in m.get('extensions', {})})
    J['scenes'] = [{'nodes': list(range(len(parts)))}]; J['buffers'] = [{'byteLength': len(B)}]; J['asset']['extras'] = {'kind': kind, 'budget': BUDGET[kind], 'offCentre': False}
    j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(kit.OUT, exist_ok=True)
    with open(os.path.join(kit.OUT, name + '.glb'), 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + B)


def mount(p, kind, a, z):
    """One animal in its own space (nose to -Y, saddle at the origin), then set on the ring facing the way it turns."""
    n0 = len(p.parts); T = lambda pts, r, col, seg=8, **k: p.tube(pts, r, PT, col, **{**dict(seg=seg, smooth=180, wear=0, dirt=0, vary=.05), **k})
    saddle = R0 = None
    def leg(x, y, z0, k, col, hoof, r=.055, back=False):
        """k swings the leg forwards (+) or back (-)."""
        kn = V3((x * 1.05, y - .16 * k, z0 - .27)); ft = kn + V3((0, .10 * (1 if back else 1.4) - .12 * k + (.10 if k < 0 else 0), -.24)); T([(x * .85, y, z0), kn, ft], [r * 1.5, r * .8, r * .6], col, 5)
        T([ft, ft + V3((0, -.02, -.07))], [r * .72, r * .95], hoof, 5)
    def body(col, belly, L=.52, r=.20, chest=.21, rise=0):
        o = T([(0, L, .06), (0, L * .82, .05), (0, L * .35, .0), (0, -.1, -.02), (0, -L * .62, .01 + rise), (0, -L * .92, .05 + rise)], [.05, r * .88, r * .98, r * .92, chest, chest * .55], col, 8, bottom=belly); return o
    if kind in ('reindeer', 'goat', 'hare'):
        col, belly, hoof = {'reindeer': ('#a8713f', '#ead9b8', '#3b2a20'), 'goat': ('#ece4d2', '#cbbda2', '#4a3a30'), 'hare': ('#b9b4ac', '#f3efe6', '#8e867c')}[kind]
        body(col, belly, chest=.21 if kind != 'hare' else .17, r=.20 if kind != 'hare' else .22)
        for x, y, k, bk in ((.11, -.34, 1, 0), (-.11, -.34, .5, 0), (.12, .34, -1, 1), (-.12, .34, -.6, 1)):
            leg(x, y, -.05, k * (1.2 if kind == 'hare' else 1), col, hoof, back=bk)
        if kind == 'reindeer':
            T([(0, -.40, .10), (0, -.52, .30), (0, -.58, .46), (0, -.60, .53)], [.15, .115, .09, .085], col, 9, bottom=belly)
            T([(0, -.52, .55), (0, -.62, .56), (0, -.74, .50), (0, -.86, .44), (0, -.89, .43)], [.06, .098, .078, .062, .03], col, 9); p.blob(.042, PT, '#d9342b', at=(0, -.90, .455), sub=1, amp=0, wear=0, dirt=0, smooth=180)
            for s in (-1, 1):
                T([(s * .05, -.57, .62), (s * .16, -.50, .80), (s * .25, -.50, .97), (s * .20, -.60, 1.10)], [.024, .021, .016, .006], '#e8d6b0', 5); T([(s * .15, -.51, .78), (s * .17, -.64, .88)], [.017, .005], '#e8d6b0', 4); T([(s * .24, -.50, .94), (s * .33, -.44, 1.06)], [.015, .005], '#e8d6b0', 4)
                T([(s * .08, -.55, .60), (s * .17, -.52, .63), (s * .22, -.50, .62)], [.022, .034, .006], col, 5)
            T([(0, .50, .10), (0, .60, .15), (0, .62, .10)], [.05, .05, .01], belly, 6)
        elif kind == 'goat':
            T([(0, -.40, .08), (0, -.52, .26), (0, -.56, .42)], [.15, .11, .085], col, 9)
            T([(0, -.48, .46), (0, -.58, .47), (0, -.70, .38), (0, -.79, .32)], [.055, .09, .066, .045], col, 9); T([(0, -.72, .32), (0, -.74, .20), (0, -.71, .10)], [.04, .038, .005], '#fbf6ea', 6)
            for s in (-1, 1):
                T([(s * .04, -.54, .53), (s * .07, -.48, .68), (s * .12, -.34, .74), (s * .16, -.22, .66), (s * .17, -.20, .58)], [.036, .032, .026, .017, .004], '#8a7350', 6); T([(s * .07, -.53, .49), (s * .20, -.50, .45)], [.028, .008], col, 5)
            T([(0, .50, .10), (0, .58, .22)], [.045, .01], col, 6)
        else:
            T([(0, -.38, .06), (0, -.50, .22), (0, -.55, .30)], [.14, .10, .09], col, 9)
            T([(0, -.46, .36), (0, -.56, .37), (0, -.67, .32), (0, -.72, .30)], [.07, .105, .082, .035], col, 9); p.blob(.02, PT, '#e08a86', at=(0, -.755, .325), sub=1, amp=0, wear=0, dirt=0)
            for s in (-1, 1):
                T([(s * .05, -.52, .44), (s * .08, -.42, .60), (s * .11, -.25, .72), (s * .12, -.12, .74)], [.03, .055, .048, .006], col, 6)
            p.blob(.10, PT, '#fbf8f2', at=(0, .56, .10), sub=2, amp=.1, wear=0, dirt=0, smooth=180)
    elif kind == 'goose':
        w, o = '#f4f1e8', '#e58a2b'
        T([(0, .66, .20), (0, .52, .13), (0, .28, .03), (0, 0, -.03), (0, -.26, .0), (0, -.42, .12), (0, -.47, .28), (0, -.44, .46), (0, -.44, .58), (0, -.50, .66)], [.02, .10, .22, .27, .245, .165, .095, .072, .07, .07], w, 9, bottom='#cfd6da')
        T([(0, -.42, .68), (0, -.52, .69), (0, -.60, .67)], [.05, .092, .055], w, 9); T([(0, -.60, .675), (0, -.70, .655), (0, -.77, .64)], [.052, .034, .008], o, 6)
        for s in (-1, 1):
            f = lambda u, v, s=s: (s * (.255 + .10 * v * (1 - u) + .05 * sin(pi * u)), -.24 + .74 * u, .14 - .02 * u - .22 * v * (1 - .55 * u) + .12 * u * u); vs = [0, .5, 1]
            grid(p, f, [0, .25, .5, .75, 1], vs, PT, '#e2e6e6', flip=s < 0, dirt=0); grid(p, lambda u, v: V3(f(u, v)) + V3((-s * .035, 0, 0)), [0, .5, 1], vs, PT, '#c3cbd0', flip=s > 0, dirt=0)
            T([(s * .10, .05, -.24), (s * .11, .10, -.40)], [.035, .025], o, 5); poly(p, [(0, .02), (.09, -.14), (.03, -.12), (0, -.17), (-.03, -.12), (-.09, -.14)], (s * .11, .10, -.42), 1, (0, 0, 1), PT, o, d=.02)
        T([(0, -.475, .30), (0, -.472, .36)], [.112, .098], TEAL, 9, caps=False)            # a ribbon round its neck
    elif kind == 'walrus':
        c, f = '#8a5c4a', '#6d4538'
        T([(0, .74, -.10), (0, .60, -.10), (0, .35, -.03), (0, .05, .0), (0, -.25, .04), (0, -.42, .16), (0, -.52, .32), (0, -.60, .42), (0, -.66, .42)], [.05, .12, .24, .30, .29, .24, .19, .16, .07], c, 9, bottom='#c08a72')
        for s in (-1, 1):
            p.blob(.10, PT, '#d9ad92', at=(s * .065, -.70, .36), scale=(1, .9, .8), sub=2, amp=.05, wear=0, dirt=0, smooth=180); T([(s * .065, -.73, .30), (s * .075, -.76, .12), (s * .065, -.72, -.06)], [.03, .026, .004], '#fff6dc', 6)
            T([(s * .22, -.30, -.10), (s * .36, -.36, -.26), (s * .46, -.30, -.36)], [.09, .075, .02], f, 6); T([(s * .05, .70, -.10), (s * .18, .90, -.02)], [.07, .012], f, 5); p.blob(.019, PT, '#1e1512', at=(s * .10, -.71, .47), sub=1, amp=0, wear=0, dirt=0)
        T([(-.10, -.69, .30), (0, -.79, .335), (.10, -.69, .30)], [.01, .032, .01], '#4a2d22', 5)
    elif kind == 'bathtub':
        w = '#f3f4f2'; prof = [(.0001, -.26), (.22, -.255), (.30, -.18), (.345, .06), (.375, .13), (.40, .155), (.385, .18), (.35, .165), (.32, .10), (.27, -.12), (.0001, -.15)]
        o = p.lathe(prof, PT, w, seg=16, smooth=180, wear=0, dirt=0); p.place(o, s=(.80, 1.65, 1)); p.bend(o, lambda v: V3((v.x, v.y, v.z + (.12 * max(0, v.y / .6) ** 2 if v.z > 0 else 0))))
        for sx in (-1, 1):
            for y in (-.36, .36):
                T([(sx * .17, y, -.20), (sx * .24, y * 1.12, -.27), (sx * .21, y * 1.12, -.37)], [.05, .035, .045], BRASS, 6)
        T([(0, -.60, .02), (0, -.70, .16), (0, -.68, .34), (0, -.56, .38), (0, -.50, .30)], [.028, .026, .026, .026, .034], BRASS, 7)
        for s in (-1, 1):
            p.cyl(.045, .03, PT, OX if s > 0 else '#2f6fb0', at=(s * .09, -.63, .24), rot=(90, 0, 0), seg=8, wear=0, dirt=0)
        for x, y, r in ((.05, -.2, .11), (-.12, .02, .10), (.06, .26, .12), (-.06, -.36, .10)):       # suds
            p.blob(r, PT, '#fdfdff', at=(x, y, .10), sub=2, amp=.05, wear=0, dirt=0, smooth=180)
    if kind != 'bathtub':                                            # blanket, saddle, girth
        r = {'goose': .275, 'walrus': .305}.get(kind, .205); c1, c2 = p.rnd.choice(((OX, CREAM), (TEAL, CREAM), ('#2d4a8a', GOLD)))
        for y0, y1, k, c in ((-.17, .17, 1.05, c1), (-.205, -.165, 1.075, GOLD), (.165, .205, 1.075, GOLD)):
            f = lambda u, v: (r * k * sin(u), y0 + (y1 - y0) * v, -.01 + r * k * cos(u)); grid(p, f, np.linspace(-1.9, 1.9, 9), [0, 1], PT, c, flip=False, dirt=0)
        T([(0, -.17, r + .10), (0, -.13, r + .035), (0, .02, r + .02), (0, .14, r + .05), (0, .17, r + .12)], [.045, .07, .10, .09, .04], '#6b2f22', 6)
    T([(0, 0, -1.0 - z + 1.35), (0, 0, 3.72 - z)], .026, BRASS, 6, caps=False)
    for i in range(3):
        p.blob(.042, PT, GOLD, at=(0, 0, (.62, 1.35, 1.9)[i]), sub=1, amp=0, scale=(1, 1, .7), smooth=180, wear=0, dirt=0) if i else None
    q = polar(2.3, a, z)
    for o in p.parts[n0:]:
        p.place(o, q, (0, 0, math.degrees(a) + 180))


def canopy(p, prof, n, cols, sub=2, sag=.05, mat=CV):
    """A round tent roof: stripes that sag between their seams. prof = [(radius, z)] from the rim to the top."""
    rs, zs = [q[0] for q in prof], [q[1] for q in prof]; vs = list(range(len(prof)))
    def f(u, v):
        v = min(len(prof) - 1, max(0, v)); r = float(np.interp(v, vs, rs)); z = float(np.interp(v, vs, zs)); s = abs(sin(u * n * pi)); return polar(r, u * 2 * pi, z - sag * s * r / rs[0])
    return stripes(p, f, n, vs, mat, cols, sub, dirt=0)


def valance(p, r, z, h, n, cols, scal=2, mat=CV, flare=.03, sub=6):
    """The scalloped cloth that hangs from the rim, one scallop to a stripe."""
    def f(u, v):
        s = abs(sin(u * n * pi)) ** .6; return polar(r + flare * v + .012 * sin(u * n * 2 * pi), u * 2 * pi, z - v * h * (.52 + .48 * s))
    return stripes(p, f, n, [0, 1], mat, cols, sub, flip=True, dirt=0)


def fm_carousel():
    out, kit.OUT = kit.OUT, kit.TMP; cols = [OX, CREAM]
    p = Prop('fm_carousel_base', kind='hero', seed=5); a = p.sculta('fm_carousel_base'); p.paint(list(a.values()), wear=.8, dirt=.6)
    for k in range(20):                                              # skirt boards, painted long ago
        an = 2 * pi * (k + .5) / 20
        if abs(an - 1.5 * pi) > .16:
            slab(p, polar(2.84, an, .17), .84, .30, .035, polar(1, an), PT, cols[k % 2] if k % 5 else TEAL, b=.012, wear=.9, dirt=.7, vary=.14); poly(p, [(-.17, 0), (0, .12), (.17, 0), (0, -.12)], polar(2.876, an, .17), 1, polar(1, an), PT, GOLD)
    p.snow_cap([a['step1'], a['step2']], under=[a['ring']], depth=.05, patchy=.2, tris=200)
    p.snow_drift(a['ring'], height=.17, reach=.32, tris=300); t0 = p.finish(ao_reach=.7)

    p = Prop('fm_carousel_spin', kind='hero', seed=9); a = p.sculta('fm_carousel_spin'); p.paint(list(a.values()), wear=.7, dirt=0)
    for pr, c in (([(1.08, .45), (1.08, 3.75)], CREAM), ([(1.20, .48), (1.20, .56), (1.14, .61)], GOLD), ([(1.10, 3.24), (1.24, 3.32), (1.24, 3.40), (1.10, 3.46)], GOLD), ([(1.10, .86), (1.17, .89), (1.17, .93), (1.10, .96)], GOLD)):
        p.lathe(pr, PT, c, seg=8, smooth=30, dirt=0, wear=.6)
    mir = lambda P, N, c: np.array([.36, .50, .60]) * (.55 + .5 * (P[2] - .7) / 2.6) + .16 * max(0, sin(P[2] * 2.3 + math.atan2(P[1], P[0]) * 5)) ** 3
    for k in range(8):                                               # eight tall mirrors in gilt frames
        an = 2 * pi * (k + .5) / 8; n = polar(1, an); c = polar(1.0, an, 1.95); r = V3((-sin(an), cos(an), 0))
        f = lambda u, v: c + n * .03 + r * u * .30 + V3((0, 0, v * 1.0 + (.13 * cos(u * pi / 2) if v > .9 else 0)))
        o = grid(p, f, [-1, 0, 1], [-1, -.4, .2, .92, 1], PT, '#a9c4d6', flip=False, dirt=0); p.paint(o, fn=mir)
        for s in (-1, 1):
            bar(p, c + r * s * .335 + V3((0, 0, -1.04)), c + r * s * .335 + V3((0, 0, 1.04)), .07, .06, n, PT, GOLD, wear=.8)
            bar(p, c + r * s * -.36 * -1 + V3((0, 0, 1.03)), c + V3((0, 0, 1.19)), .07, .06, n, PT, GOLD, wear=.8) if s > 0 else bar(p, c + V3((0, 0, 1.19)), c - r * .36 + V3((0, 0, 1.03)), .07, .06, n, PT, GOLD, wear=.8)
        bar(p, c - r * .36 + V3((0, 0, -1.03)), c + r * .36 + V3((0, 0, -1.03)), .08, .07, n, PT, GOLD, wear=.8)
        slab(p, polar(1.0, an, .70), .62, .28, .05, n, PT, TEAL if k % 2 else OX, wear=.8, dirt=0)
    roof = canopy(p, [(3.05, 3.86), (2.3, 4.24), (1.5, 4.60), (.16, 5.30)], 16, cols, 2, .06); valance(p, 3.02, 3.62, .30, 32, cols, sub=3)
    canopy(p, [(2.98, 3.80), (1.05, 3.95)], 16, ['#7d3a34', '#b9a98a'], 1, 0)
    for k in range(16):                                              # rounding boards
        an = 2 * pi * (k + .5) / 16; n = polar(1, an); slab(p, polar(2.97, an, 3.72), 1.19, .30, .05, n, PT, CREAM if k % 2 else TEAL, b=.02, wear=.9, dirt=0)
        poly(p, [(-.34, 0), (0, .10), (.34, 0), (0, -.10)], polar(3.02, an, 3.72), 1, n, PT, OX if k % 2 else GOLD, d=.018, wear=0); a2 = 2 * pi * k / 16; n = polar(1, a2)
        poly(p, [(-.085, .20), (.085, .20), (.10, 0), (0, -.25), (-.10, 0)], polar(3.05, a2, 3.74), 1, n, PT, GOLD, d=.06, b=.02, wear=.9)
    bulbs(p, [polar(3.16, 2 * pi * k / 16, 3.76) for k in range(16)] + [polar(3.10, 2 * pi * (k + .5) / 16, 3.895) for k in range(16)], .052, 'glow_ffc46b')
    bulbs(p, [polar(1.12, 2 * pi * k / 8, z) for k in range(8) for z in (2.3,)], .045, 'glow_ffc46b')
    p.lathe([(.20, 5.24), (.24, 5.30), (.10, 5.36), (.15, 5.44), (.13, 5.52), (.02, 5.60), (.0001, 5.60)], PT, GOLD, seg=10, smooth=60, dirt=0)
    for k, m in enumerate(('reindeer', 'goose', 'walrus', 'goat', 'reindeer', 'bathtub', 'goose', 'hare')):
        mount(p, m, 2 * pi * k / 8, 1.35 + (.16 if k % 2 else -.05) + (.05 if m == 'bathtub' else 0))
    # snow on the roof; at the front a slab has let go, bared the stripes and hangs over the edge
    top = lambda r, a: float(np.interp(r, [.16, 1.5, 2.3, 3.05, 3.3], [5.30, 4.60, 4.24, 3.86, 3.70])); gap = lambda a: math.exp(-(((a - 5.05 + pi) % (2 * pi) - pi) / .42) ** 6)
    snow_ring(p, .17, lambda a: 3.10 + .07 * nz((cos(a) * 3, sin(a) * 3, 0), 1, 2) - gap(a) * (1.45 + .12 * sin(a * 23)), top, .13, 54, 7, lip=.05, z_amp=.35)
    snow_ring(p, lambda a: 2.62 + .05 * sin(a * 21), lambda a: 3.42 + .05 * sin(a * 17), lambda r, a: top(min(r, 3.05), a) - 1.6 * max(0, r - 3.18) ** 2, .17, 14, 7, 4.82, 5.34, lip=.03, sd=3)
    t1 = p.finish(ao_reach=1.2)
    kit.OUT = out; nodes_glb('fm_carousel', [('base', os.path.join(kit.TMP, 'fm_carousel_base.glb')), ('spin', os.path.join(kit.TMP, 'fm_carousel_spin.glb'))], 'hero'); print('KIT fm_carousel:', t0 + t1, 'tris')


# ================================================================ market things
def snow_pad(p, x0, x1, y0, y1, base, depth, nx=10, ny=6, lip=.04, wob=.05, sd=0, z_amp=.25, hole=None, zmax=None):
    """Snow on a rectangular top (or a sloping one: base(x, y) -> z), thick and soft-edged, as one clean grid."""
    base = base if callable(base) else (lambda x, y, z=base: z); cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
    ex, ey = min(1, hx / .4), min(1, hy / .4)                         # width of the rolled edge, less on small pads
    ed = lambda d: math.sqrt(max(0, 1 - (1 - min(1, max(0, d))) ** 2))
    def f(a, b):
        """a, b in -1..1 across the pad."""
        rc = min(.45, .16 / min(1.6, max(.2, hx))), min(.45, .16 / min(1.6, max(.2, hy))); x, y = cx + hx * a * (1 - rc[0] * abs(b) ** 10 * abs(a)), cy + hy * b * (1 - rc[1] * abs(a) ** 10 * abs(b))
        x += wob * a ** 3 * abs(nz((a * 2, y * 1.6, sd), 1.7, p.seed)) * 1.5; y += wob * b ** 3 * abs(nz((x * 1.6, b * 2, sd + 5), 1.7, p.seed)) * 1.5
        h = ed((1 - abs(a)) * hx / (.13 * ex)) * ed((1 - abs(b)) * hy / (.13 * ey)); d = depth * (1 + z_amp * nz((x, y, sd), 1.4, p.seed)) * (hole(x, y) if hole else 1)
        z = base(x, y) - lip * (1 - h) + d * h; return V3((x, y, min(z, zmax) if zmax else z))
    def stops(n, h, k):
        q = [1, 1 - .022 * k / h, 1 - .085 * k / h] if n >= 5 else [1, 1 - .03 * k / h]; m = n - 2 * len(q) + 2; q = q[::-1]; return sorted(-t for t in q)[:-1] + list(np.linspace(-q[0], q[0], max(1, m) + 1)) + q[1:]
    us, vs = stops(nx, hx, ex), stops(ny, hy, ey); nx, ny = len(us) - 1, len(vs) - 1; P, N, F = [], [], []; e = 3e-3; k = ny + 1
    for u in us:
        for v in vs:
            lu, lv = 1 - .008 / hx, 1 - .008 / hy; uu, vv = max(-lu, min(lu, u)), max(-lv, min(lv, v)); m = (f(uu + e, vv) - f(uu - e, vv)).cross(f(uu, vv + e) - f(uu, vv - e)); P.append(f(u, v)); N.append(m.normalized() if m.length > 1e-12 else V3((0, 0, 1)))
    for i in range(nx):
        for j in range(ny):
            q = (i * k + j, i * k + k + j, i * k + k + j + 1, i * k + j + 1); F += [q] if (i + j) % 2 else [q[1:] + q[:1]]
    return p.mesh(P, F, SNOW, SNOW_TOP, normals=N, snow=True)


def slim(name):
    """Colours as bytes instead of shorts: many small bevelled boards mean many corners, and this keeps them under the size limit."""
    f = os.path.join(kit.OUT, name + '.glb'); d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); b = d[28 + n:]; out = b''
    col = {q['attributes']['COLOR_0'] for m in g['meshes'] for q in m['primitives']}
    for i, a in enumerate(g['accessors']):
        v = g['bufferViews'][a['bufferView']]; raw = b[v['byteOffset']:v['byteOffset'] + v['byteLength']]
        if i in col:
            raw = np.clip(np.round(np.frombuffer(raw, np.uint16) / 257), 0, 255).astype(np.uint8).tobytes(); a['componentType'] = 5121; v['byteStride'] = 4
        out += b'\0' * (-len(out) % 4); v['byteOffset'], v['byteLength'] = len(out), len(raw); out += raw
    out += b'\0' * (-len(out) % 4); g['buffers'] = [{'byteLength': len(out)}]; j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(f, 'wb') as h:
        h.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(out)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(out), 0x004E4942) + out)


def fm_stall_a():
    p = Prop('fm_stall_a', kind='prop', seed=21); R = p.rnd; W1, W2, DK = '#a06f45', '#8c5c38', '#5e3d28'
    p.box((3.08, 1.78, 1.10), PL, '#3a2a20', at=(0, 0, .50), bevel=0)
    for s in (-1, 1):                                                # counter: painted boards, nailed up by somebody in a hurry
        m = 8 if s < 0 else 5; wd = 3.12 / m
        for k in range(m):
            slab(p, (-1.56 + (k + .5) * wd, s * .885, .50), wd - .015, 1.10, .05, (0, s, 0), PL, mix(W1, W2, R.random()) if k % 2 or s > 0 else '#b13a30', b=.015, wonk=.008, vary=.14, wear=.7, dirt=.7)
        for k in range(3):
            slab(p, (s * 1.535, -.613 + k * .613, .50), .60, 1.10, .05, (s, 0, 0), PL, mix(W1, W2, R.random()), b=.015, wonk=.008, vary=.14, wear=.7, dirt=.7)
        bar(p, (-1.55, s * .925, .22), (1.55, s * .925, .19), .12, .025, (0, s, 0), PL, DK)
    for k in range(3):
        slab(p, (0, -.62 + k * .62, 1.045), 3.2, .60, .05, (0, 0, 1), PL, mix('#b98a58', W1, R.random() * .6), b=.014, wonk=.006, wear=.8, dirt=0)
    # goods, sunk in trays
    for x0, x1, y0, y1 in ((-1.32, -.42, -.80, -.16), (.28, 1.42, -.78, .10)):
        for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
            bar(p, (*a, 1.09), (*b, 1.09), .045, .05, (0, 0, 1), PL, W2, dirt=0)
    slab(p, (-.87, -.48, 1.095), .86, .60, .014, (0, 0, 1), CV, '#3a1c10', b=.004, dirt=0)
    pts = [(-1.23 + .148 * (k % 6) + .05 * (k // 6 % 2) - .02 + R.uniform(-.015, .015), -.68 + .175 * (k // 6) + R.uniform(-.015, .015), 1.105 + R.uniform(0, .02)) for k in range(18)]; R.shuffle(pts)
    for i, c in enumerate(('#7d3b1d', '#a05a2e', '#5f2a16')):       # roast chestnuts, shoulder to shoulder
        domes(p, pts[i::3], .078, (0, 0, 1), CV, c, 7, 2, .8, ao=.6)
    def wheel(x, y, z, r, a0, a1, h, col='#f2bb3f'):
        o = arcblock(p, [(.004, z), (r, z), (r, z + h * .8), (r - .02, z + h), (.004, z + h)], a0, a1, 7, CV, col, dirt=0, wear=0, vary=.06, smooth=50)
        def fn(P, N, c):
            return c * (np.array([.75, .16, .08]) if math.hypot(P[0] - x, P[1] - y) > r - .03 and abs(N[2]) < .6 else 1)
        p.place(o, (x, y, 0)); p.paint(o, fn=fn); return o
    wheel(.62, -.44, 1.09, .27, .5, 5.6, .09); wheel(1.13, -.50, 1.09, .22, -2.6, 2.4, .075, '#f7dc8a'); wheel(1.02, -.10, 1.09, .15, 0, 2 * pi - .01, .08)
    # back wall
    p.box((3.14, .06, 1.36), PL, '#3a2a20', at=(0, .87, 1.705), bevel=0, dirt=0)
    for k in range(6):
        for s in (-1, 1):
            slab(p, (-1.333 + k * .5333, .87, 1.765 + R.uniform(-.012, .01)), .52, 1.27, .076, (0, s, 0), PL, mix(W1, '#7b5236', R.random()), b=.014, wonk=.006, vary=.16, wear=.6, dirt=0)
    for z in (1.45, 2.15):
        bar(p, (-1.58, .945, z), (1.58, .945, z + .03), .11, .015, (0, 1, 0), PL, DK)
    bar(p, (-1.5, .945, 1.47), (1.5, .945, 2.14), .10, .012, (0, 1, 0), PL, DK)
    text(p, 'NO CREDIT', (.0, .957, 2.30), .11, (0, 1, 0), PL, '#e9dcc0', jitter=.1)
    bar(p, (-1.5, .795, 2.27), (1.5, .795, 2.25), .05, .03, (0, -1, 0), PL, DK)
    for x, L, c in ((-1.38, .42, '#8a5a38'), (-1.18, .52, '#70452a')):     # ladles
        p.tube([(x, .755, 2.29), (x, .75, 2.25), (x + .01, .755, 2.27 - L)], [.013, .015, .017], PL, c, seg=5, caps=False, smooth=80, dirt=0)
        p.lathe([(.0001, -.075), (.055, -.05), (.07, 0), (.0001, -.03)], PL, c, at=(x + .01, .75, 2.27 - L), rot=(18, 0, 0), seg=6, smooth=60, dirt=0)
    for x0, x1, drop in ((-.98, -.36, .34), (-.70, -.20, .52)):      # sausages
        n = 10; P = [(x0 + (x1 - x0) * t, .755, 2.26 - drop * (1 - (2 * t - 1) ** 2)) for t in np.linspace(0, 1, n)]
        p.tube(P, [.013 if i % 3 == 0 else .052 for i in range(n)], CV, '#c84a30', seg=4, smooth=80, dirt=0, vary=.2)
    slab(p, (.62, .795, 1.95), .92, .46, .035, (0, -1, 0), PL, '#8b5c38', b=.02, roll=-3, dirt=0); slab(p, (.62, .765, 1.95), .82, .36, .008, (0, -1, 0), PL, '#26302c', b=.004, roll=-3, dirt=0, wear=0)
    for s, z, hh in (('CHEESE', 2.045, .095), ('ALSO CHEESE', 1.88, .062)):
        text(p, s, (.62 - (1.95 - z) * -.05, .756, z), hh, (0, -1, 0), PL, '#f4f1e4', roll=-3, jitter=.08, t=.15)
    # the big cheese has a tenant
    o = p.lathe([(.265, 0), (.27, .08), (.25, .10), (.0001, .10)], CV, '#f6bd3e', at=(1.22, .795, 1.43), rot=(90, 0, 0), seg=16, smooth=30, dirt=0, wear=0)
    p.paint(o, fn=lambda P, N, c: c * (np.array([.75, .16, .08]) if math.hypot(P[0] - 1.22, P[2] - 1.43) > .235 else 1))
    for x, z, r in ((1.10, 1.52, .035), (1.32, 1.57, .025), (1.36, 1.38, .03)):
        poly(p, [(cos(k * pi / 3), sin(k * pi / 3)) for k in range(6)], (x, .695, z), r, (0, -1, 0), PL, '#8a5a14')
    arch = [(-.5, 0), (.5, 0), (.5, .7), (.3, 1.05), (0, 1.2), (-.3, 1.05), (-.5, .7)]
    poly(p, arch, (1.24, .695, 1.20), .10, (0, -1, 0), PL, '#6b2a18', d=.012); poly(p, arch, (1.24, .683, 1.215), .075, (0, -1, 0), 'glow_ffb55a', '#ffffff'); slab(p, (1.24, .795, 1.165), .34, .035, .13, (0, -1, 0), PL, DK, b=.01)
    # posts and awning
    for s in (-1, 1):
        p.tube([(s * 1.52, -.87, 1.05), (s * 1.525, -.875, 1.7), (s * 1.52, -.87, 2.52)], [.07, .064, .06], PL, '#7d5335', seg=8, caps=False, smooth=60, dirt=0); bar(p, (s * 1.52, -1.25, 2.47), (s * 1.52, .9, 2.52), .07, .06, (0, 0, 1), PL, DK)
    bar(p, (-1.7, -.87, 2.47), (1.7, -.87, 2.47), .07, .06, (0, 0, 1), PL, DK)
    zz = lambda x, y: 2.635 - .055 * max(0, (1.15 - y) / 2.5) - .035 * sin(pi * (x + 1.8) / 3.6) * sin(pi * min(1, max(0, (1.15 - y) / 2.5)))
    CC = ['#b8302c', '#f3e4c4']
    stripes(p, lambda u, v: (-1.78 + 3.56 * u, 1.14 - 2.47 * v, zz(-1.78 + 3.56 * u, 1.14 - 2.47 * v) - .014 * abs(sin(u * 12 * pi))), 12, [0, .33, .66, 1], CV, CC, 2, flip=True, dirt=0)
    sc = lambda t: .50 + .50 * abs(sin(t)) ** .6
    for y, fl, sg in ((-1.33, False, -1), (1.14, True, 1)):
        stripes(p, lambda u, v: (-1.78 + 3.56 * u, y + sg * .02 * v, zz(-1.78 + 3.56 * u, y) - v * .175 * sc(u * 12 * pi)), 12, [0, 1], CV, CC, 4 if sg < 0 else 2, flip=not fl, dirt=0)
    for sx in (-1, 1):
        stripes(p, lambda u, v: (sx * (1.78 + .02 * v), 1.14 - 2.47 * u, zz(sx * 1.78, 1.14 - 2.47 * u) - v * .175 * sc(u * 8 * pi)), 8, [0, 1], CV, CC, 2, flip=sx > 0, dirt=0)
    bulbs(p, [(-1.62 + .54 * k, -1.36, 2.445 + .012 * (k % 2)) for k in range(7)], .035, 'glow_ffb55a')
    snow_pad(p, -1.80, 1.80, -1.36, 1.17, zz, .105, 13, 7, lip=.03, wob=.03, zmax=2.75)
    snow_pad(p, -.24, .22, -.93, -.45, 1.095, .05, 5, 4, lip=.02); snow_pad(p, -1.6, -.2, .30, .78, 1.095, .05, 6, 3, lip=.02, sd=3); snow_pad(p, .5, 1.6, .25, .75, 1.095, .045, 5, 3, lip=.02, sd=7)
    p.snow_drift([o for o in p.parts if o['mat'] == PL][:20], height=.16, reach=.30, tris=160)
    p.finish(); slim('fm_stall_a')


def fm_wagon():
    p = Prop('fm_wagon', kind='prop', seed=31); R = p.rnd; a = p.sculta(); GR, DG, RED = '#2f7050', '#1d4a3a', '#a5352c'
    p.paint([a['body']], bottom='#1a3a30', dirt=.5); p.paint([o for k, o in a.items() if k != 'body'], wear=.8, dirt=.4)
    B = 1.02; bays = [-2.36, -1.18, 0, 1.18, 2.36]
    def window(x, z, s):
        n = (0, s, 0); poly(p, [(-.24, -.28), (.24, -.28), (.24, .28), (.12, .38), (0, .41), (-.12, .38), (-.24, .28)], (x, s * (B + .02), z), 1, n, 'glow_ffb55a', '#ffffff')
        for q0, q1 in (((x, z - .28), (x, z + .40)), ((x - .24, z + .04), (x + .24, z + .04))):
            bar(p, (q0[0], s * (B + .025), q0[1]), (q1[0], s * (B + .025), q1[1]), .03, .02, n, WD, '#e8cf98', dirt=0)
        for e in (-1, 1):
            slab(p, (x + e * .385, s * (B + .015), z + .02), .25, .66, .05, n, PT, RED, b=.014, roll=e * R.uniform(0, 3), wear=.9, dirt=0); poly(p, [(0, .06), (.05, .02), (0, -.07), (-.05, .02)], (x + e * .385, s * (B + .064), z + .12), 1.1, n, PT, '#f0dfba')
        slab(p, (x, s * B, z - .33), .70, .07, .08, n, PT, GOLD, b=.014, wear=.8, dirt=0)
    for s in (-1, 1):
        n = (0, s, 0)
        for k in range(3):                                           # skirt
            slab(p, (-2.0 + k * 2.0, s * B, .28), 1.985, .72, .035, n, WD, mix('#7a5238', '#5b3b29', R.random()), b=.012, wonk=.008, vary=.14, wear=.7, dirt=.7)
        for x in (-2.0, 2.0):                                        # wheels let into the skirt
            c = V3((x, s * (B + .03), .43)); r_, u_, n_ = frame(n); w0 = R.random(); m = 14; V, F = [], []
            for r, z in ((.52, 0), (.52, .045), (.42, .045)):
                V += [c + (r_ * cos(2 * pi * k / m) + u_ * sin(2 * pi * k / m)) * r + n_ * z for k in range(m)]
            F = [(j * m + k, j * m + (k + 1) % m, j * m + m + (k + 1) % m, j * m + m + k) for j in range(2) for k in range(m)]; p.mesh(V, F, WD, '#b5382d', smooth=40, wear=0, dirt=.7)
            for k in range(8):
                t = 2 * pi * k / 8 + w0; d = r_ * cos(t) + u_ * sin(t); bar(p, c + d * .06, c + d * .43, .055, .03, n, WD, '#d9a441', ends=False, dirt=.5)
            poly(p, [(cos(k * pi / 4), sin(k * pi / 4)) for k in range(8)], c, .10, n, PT, GOLD, d=.05)
        for k in range(6):
            x = -2.95 + 1.18 * k; slab(p, (x, s * B, 1.42), .13, 1.36, .07, n, PT, GOLD, b=.02, wear=.9, dirt=0, vary=.1); poly(p, [(0, .07), (.045, 0), (0, -.07), (-.045, 0)], (x, s * (B + .07), 1.42), 1, n, PT, RED)
        what = ['panel', 'win', 'door', 'win', 'panel'] if s < 0 else ['win', 'panel', 'goose', 'panel', 'win']
        for x, w in zip(bays, what):
            if w == 'win':
                window(x, 1.45, s); continue
            slab(p, (x, s * B, 1.42), .94, 1.26, .03, n, PT, DG if w != 'goose' else '#f0dfba', b=.02, wear=.8, dirt=.2)
            y = s * (B + .03)
            for q0, q1 in (((-.40, -.56), (.40, -.56)), ((.40, -.56), (.40, .56)), ((.40, .56), (-.40, .56)), ((-.40, .56), (-.40, -.56))):
                a_, b_ = (min(q0[i], q1[i]) for i in (0, 1)); c_, d_ = (max(q0[i], q1[i]) for i in (0, 1)); poly(p, [(a_ - .013, b_ - .013), (c_ + .013, b_ - .013), (c_ + .013, d_ + .013), (a_ - .013, d_ + .013)], (x, y, 1.42), 1, n, PT, GOLD, flip=s > 0)
            if w == 'panel':
                for q in ((0, 0, 1.0), (0, .36, .5), (0, -.36, .5)):
                    poly(p, [(0, .20), (.05, .06), (.18, 0), (.05, -.06), (0, -.20), (-.05, -.06), (-.18, 0), (-.05, .06)], (x + q[0], y, 1.42 + q[1]), q[2], n, PT, GOLD if q[1] else RED, d=0 if q[1] else .02, wear=0)
            if w == 'goose':
                poly(p, GOOSE, (x - .06, y, 1.22), .66, n, PT, '#fbfaf4'); poly(p, GOOSE, (x - .06, y, 1.222), .70, n, PT, '#2c3a42', off=.002); poly(p, [(.50, .84), (.76, .82), (.52, .92)], (x - .06, y, 1.22), .66, n, PT, '#e58a2b', off=.007); text(p, 'WANTED', (x, y, 1.09), .10, n, PT, RED)
            if w == 'door':
                slab(p, (x, y, 1.12), .72, .62, .035, n, WD, '#a5532f', b=.02, wear=.9, dirt=.5); slab(p, (x, y, 1.735), .72, .54, .03, n, WD, '#8f4628', b=.02, roll=1.5, wear=.9, dirt=0)
                poly(p, [(0, .13), (.10, 0), (0, -.13), (-.10, 0)], (x, y - .03, 1.80), 1, n, 'glow_ffb55a', '#ffffff'); H = [(cos(t) * r, sin(t) * r * 1.15) for r, ts in ((.105, np.linspace(-1.0, 4.14, 9)), (.06, np.linspace(4.14, -1.0, 9))) for t in ts]
                poly(p, H, (x, y - .035, 1.27), 1, n, PT, '#cfd6da', d=.018, wear=0); p.blob(.025, PT, GOLD, at=(x + .28, y - .045, 1.36), sub=1, amp=0, wear=0, dirt=0, smooth=180)
        slab(p, (0, s * B, 2.33), 5.7, .34, .05, n, PT, '#f0dfba', b=.02, wear=.9, dirt=0, vary=.04); text(p, 'FLEA CIRCUS' if s < 0 else 'GONE SOUTH', (0, s * (B + .05), 2.31), .20, n, PT, RED, t=.24, gap=.45, w=.75)
    for x in (-1.77, .62):                                            # flat lanterns
        for w, h, d, m, c, z in ((.17, .28, .04, PT, '#33373c', 1.95), (.11, .19, .05, 'glow_ffb55a', '#ffffff', 1.95), (.23, .05, .07, PT, '#33373c', 2.11)):
            slab(p, (x if x < 0 else .59, -(B + .068 if x < 0 else B + .068), z), w, h, d, (0, -1, 0), m, c, b=.012, dirt=0)
    for s in (-1, 1):                                                # ends
        for y in (-.52, .52):
            slab(p, (s * 2.95, y, 1.50), .94, 1.75, .04, (s, 0, 0), PT, DG, b=.025, wear=.8, dirt=.2); poly(p, [(0, .5), (.24, 0), (0, -.5), (-.24, 0)], (s * 2.99, y, 1.5), 1, (s, 0, 0), PT, GOLD); poly(p, [(0, .42), (.19, 0), (0, -.42), (-.19, 0)], (s * 2.993, y, 1.5), 1, (s, 0, 0), PT, RED)
        slab(p, (s * 2.95, 0, .28), 2.05, .72, .035, (s, 0, 0), WD, '#6b4630', b=.012, dirt=.7)
    f = lambda y: 2.62 + .175 * (1 - (y / 1.2) ** 2)
    grid(p, lambda u, v: (-3.08 + 6.16 * u, -1.19 + 2.38 * v, f(-1.19 + 2.38 * v)), [0, 1], np.linspace(0, 1, 7), WD, '#5a3a2a', dirt=0)
    for s in (-1, 1):
        poly(p, [(-1.18, -.07)] + [(1.18, -.07)] + [(y, f(y) - 2.62 + .01) for y in np.linspace(1.18, -1.18, 9)], (s * 3.0, 0, 2.62), 1, (s, 0, 0), PT, GOLD, d=.08, b=.02)
    p.cyl(.11, .5, PT, '#5a4a48', at=(1.9, .74, 2.73), seg=10, bevel=.02, smooth=50, dirt=0)
    snow_pad(p, -3.13, 3.13, -1.23, 1.23, lambda x, y: f(y) - .05 * max(0, abs(y) - 1.05) / .15, .165, 18, 8, lip=.035, wob=.045, zmax=2.965, z_amp=.35)
    p.snow_drift([a['body']], height=.26, reach=.34, tris=300); p.finish(ao_reach=.9); slim('fm_wagon')


def fm_gift_tower():
    p = Prop('fm_gift_tower', kind='prop', seed=41); R = p.rnd; BLUE, SIL, PLUM, MUS = '#24407f', '#c3ccd8', '#8a3a72', '#dfa02f'
    p.box((2.1, 1.7, 1.85), PP, '#1c2030', at=(0, 0, .9), bevel=0); p.box((1.3, 1.1, .5), PP, '#1c2030', at=(0, 0, 2.05), bevel=0)
    AX = {'F': ((1, 0, 0), (0, 0, 1), (0, -1, 0)), 'B': ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), 'R': ((0, 1, 0), (0, 0, 1), (1, 0, 0)), 'L': ((0, -1, 0), (0, 0, 1), (-1, 0, 0)), 'T': ((1, 0, 0), (0, 1, 0), (0, 0, 1))}
    def parcel(x0, x1, y0, y1, z0, z1, col, rib, faces, ribs=(0, 0), rot=0, deco=None):
        """A big soft box: rounded, a little inflated, creased; ribbons follow the same surface."""
        c = V3(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); h = V3(((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)); sd = R.random() * 50; ro = .055; tw = math.radians(rot)
        def S(q, off=0):
            k = V3([max(-1, min(1, q[i])) * h[i] for i in range(3)]); i = V3([max(-(h[j] - ro), min(h[j] - ro, k[j])) for j in range(3)]); d = k - i; d = d.normalized() if d.length > 1e-6 else V3((0, 0, 0))
            m = max(range(3), key=lambda j: abs(q[j])); o = [q[j] for j in range(3) if j != m]; puff = .022 * (1 - o[0] ** 2) * (1 - o[1] ** 2) + .014 * nz(k, 3.1, sd) - .012
            P = i + d * (ro + off + puff); t = tw * (.5 + .5 * q[2]); return c + V3((P.x * cos(t) - P.y * sin(t), P.x * sin(t) + P.y * cos(t), P.z))
        T = [-1, -.87, 0, .87, 1]
        for fc in faces:
            r, u, n = (V3(q) for q in AX[fc]); g = lambda a, b, off=0: S(n + r * a + u * b, off)
            shade = 1 if fc != 'T' else 1.05; grid(p, g, T, T, PP, tuple(np.clip(srgb(col) * shade, 0, 1)), dirt=.55, vary=.07)
            hh = lambda e: abs(h.dot(e)); wr = .062
            for at, along in ((ribs[0], u), (ribs[1], r)):
                if at is None or (fc != 'T' and along == r) and at is None:
                    continue
                if along == u:
                    w = wr / hh(r); at_ = at if fc in 'FT' else (-at if fc == 'B' else 0); grid(p, lambda a, b: g(at_ + a * w, b, .013), [-1, 1], [-1, -.87, -.4, .4, .87, 1], CL, rib, dirt=.3)
                elif fc == 'T' or ribs[1] is not None:
                    w = wr / hh(u); grid(p, lambda a, b: g(a, at + b * w, .015), [-1, -.87, -.4, .4, .87, 1], [-1, 1], CL, rib, dirt=.3)
            if deco and fc != 'T':
                for _ in range(deco[1]):
                    a, b = R.choice((-1, 1)) * R.uniform(.26, .74), R.uniform(-.74, .74); q = g(a, b, .002); s = R.uniform(.7, 1.25) * .05; m = 5 if deco[0] == 'star' else 6; ph = R.random()
                    pts = [(cos(ph + k * pi / 5) * (1 if k % 2 else .42), sin(ph + k * pi / 5) * (1 if k % 2 else .42)) for k in range(10)] if m == 5 else [(cos(ph + k * pi / 3), sin(ph + k * pi / 3)) for k in range(6)]
                    nn = (g(a + .06, b) - g(a - .06, b)).cross(g(a, b + .06) - g(a, b - .06)); poly(p, pts, q, s, tuple(nn), PP, deco[2], off=.004)
        return S
    parcel(-1.19, .12, -.92, .98, -.03, 1.20, BLUE, SIL, 'FBL', (0, None), deco=('star', 5, '#e8edf5'))
    parcel(.08, 1.19, -.98, .14, -.03, 1.27, MUS, PLUM, 'FRT', (0, None), rot=2, deco=('dot', 6, '#f8e2a4'))
    parcel(.08, 1.18, .10, .98, -.03, 1.52, PLUM, SIL, 'BR', (.1, None))
    parcel(-1.17, -.03, -.97, .34, 1.15, 1.88, SIL, '#c23a3a', 'FLT', (-.1, 0), rot=-3)
    parcel(-1.18, .34, .28, .98, 1.15, 1.86, MUS, BLUE, 'BLT', (0, None))
    parcel(-.12, 1.17, -.96, .20, 1.23, 1.89, PLUM, MUS, 'FRT', (.15, None), rot=3, deco=('dot', 6, '#d99ac4'))
    parcel(.28, 1.16, .16, .96, 1.47, 1.86, BLUE, MUS, 'BRT', (0, None))
    parcel(-.77, .77, -.67, .67, 1.86, 2.36, BLUE, '#d8b04a', 'FBRLT', (0, 0), rot=-4, deco=('star', 5, '#dfe6f2'))
    # a bicycle wheel, very well disguised
    c = V3((-.56, -.955, .66)); prof = [(.0001, .055), (.05, .055), (.07, .02), (.30, .012), (.44, .022), (.49, .052), (.545, .062), (.59, .042), (.605, 0), (.59, -.03)]
    o = p.lathe(prof[::-1], PP, '#dfa02f', seg=22, smooth=70, dirt=.4, wear=0); p.place(o, c, (90, 0, 0))
    for k in range(9):
        t = 2 * pi * k / 9 + .2; d = V3((cos(t), 0, sin(t))); e = V3((-sin(t), 0, cos(t))) * .022; q = [c + d * .07 + V3((0, -.022, 0)), c + d * .47 + V3((0, -.03, 0))]
        p.mesh([q[0] - e, q[0] + e, q[1] + e, q[1] - e, q[0] + V3((0, -.02, 0)), q[1] + V3((0, -.018, 0))], [(0, 3, 5, 4), (1, 4, 5, 2)], PP, '#f3c65f', smooth=80, wear=0, dirt=0)
    for t in (.7, 2.5, 4.4):
        d = V3((cos(t), 0, sin(t))); p.tube([c + d * .43 + V3((0, -.02, 0)), c + d * .54 + V3((0, -.075, 0)), c + d * .625 + V3((0, -.01, 0))], .02, RP, '#e6d3a6', seg=5, caps=False, dirt=0)
    def tag(q, n, s, roll, L=.44, ln=(0, .2)):
        q = V3(q); r, u, m = frame(n); a = math.radians(roll); b = q + u * ln[1] + r * ln[0]; poly(p, [(-L / 2, -.10), (L / 2 - .07, -.10), (L / 2, -.05), (L / 2, .05), (L / 2 - .07, .10), (-L / 2, .10)], q, 1, n, PP, '#f0e2c0', d=.014, roll=roll, wear=0); text(p, s, q + m * .014, .085, n, PP, '#3a2c28', roll=roll, t=.2, jitter=.06)
        e = q + (r * cos(a) + u * sin(a)) * L * .44 + m * .016; p.tube([e, e.lerp(b, .5) + m * .02, b], .009, RP, '#d8c08c', seg=4, caps=False, dirt=0)
    tag((-.52, -1.03, 1.16), (0, -1, 0), 'A HAT', 8, .50, (.30, .22)); tag((.66, -1.0, .78), (0, -1, 0), 'BRICKS', -7, .56, (.05, .3)); tag((.62, 1.0, .95), (0, 1, 0), 'SOCKS', 6, .52, (.1, .28)); tag((1.20, -.42, 1.02), (1, 0, 0), '2 MUM', -5, .5, (.1, .2))
    snow_pad(p, -.80, .80, -.70, .70, 2.355, .10, 10, 7, lip=.05, wob=.05, zmax=2.47)
    for k in range(6):                                               # the bow
        t = 2 * pi * k / 6 + .3; d = V3((cos(t), sin(t), 0)); e = V3((-sin(t), cos(t), 0)); b = V3((-.05, -.1, 2.42)); W = .085
        g = lambda u, v: b + d * (.36 * sin(pi * u) ** .8 * (1 - .15 * cos(2 * pi * u))) * (1 if u < 2 else 1) + V3((0, 0, .02 + .145 * sin(2 * pi * u) * (-.55 if u > .5 else 1) * .9 + .02)) + e * v * W * (.35 + .65 * sin(pi * u))
        grid(p, g, np.linspace(.001, .999, 9), [-1, 1], CL, '#e8b94a', dirt=0)
    domes(p, [(-.05, -.1, 2.47)], .115, (0, 0, 1), CL, '#d9a53a', 8, 3)
    snow_pad(p, -1.17, -.78, -.92, .92, 1.87, .09, 4, 8, lip=.05, sd=2); snow_pad(p, .79, 1.16, -.90, .90, 1.87, .09, 4, 8, lip=.05, sd=4); snow_pad(p, -.72, .72, -.97, -.70, 1.87, .08, 8, 4, lip=.05, sd=6); snow_pad(p, -.72, .72, .70, .96, 1.85, .08, 8, 4, lip=.05, sd=8)
    p.snow_drift(p.parts[0], height=.24, reach=.42, tris=220); p.finish()


def fm_crates():
    p = Prop('fm_crates', kind='prop', seed=51); R = p.rnd; TN = ['#b98a55', '#a87643', '#c79c68', '#94673f']
    def crate(x0, x1, z0, z1, ends, col, open_=False, lid=True):
        cx, cz, w, h = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0; p.box((w - .05, .90, h - (.10 if open_ else .02)), PL, '#3b281b', at=(cx, 0, cz - (.05 if open_ else 0)), bevel=0, vary=0)
        n = 3; bh = h / n
        for s in (-1, 1):
            for k in range(n):
                if open_ and s < 0 and k == n - 1:
                    continue
                slab(p, (cx + R.uniform(-.006, .006), s * .445, z0 + bh * (k + .5)), w - .012, bh - .022, .035, (0, s, 0), PL, mix(col, R.choice(TN), .5), b=.011, roll=R.uniform(-.5, .5), wonk=.005, vary=.18, wear=.9, dirt=.6)
            for x in (x0 + .055, x1 - .055):
                slab(p, (x, s * .478, cz), .09, h - .02, .024, (0, s, 0), PL, mix(col, '#6f4a2c', .45), b=.010, wear=.9, dirt=.6)
        for s in ends:
            x = x1 if s > 0 else x0
            for k in range(n):
                slab(p, (x - s * .045, 0, z0 + bh * (k + .5)), .90, bh - .022, .035, (s, 0, 0), PL, mix(col, R.choice(TN), .5), b=.011, vary=.18, wear=.9, dirt=.6)
    crate(-1.19, -.005, -.02, .55, (-1,), TN[0]); crate(.005, 1.19, -.02, .54, (1,), TN[1])
    crate(-1.17, -.36, .555, 1.05, (-1,), TN[2]); crate(-.345, .40, .555, 1.04, (), TN[3], open_=True); crate(.415, 1.18, .545, 1.05, (1,), TN[0])
    for x, w in ((-.765, .80), (.80, .75)):
        for k in range(3):
            slab(p, (x, -.32 + k * .32, 1.035), w, .31, .03, (0, 0, 1), PL, TN[k], b=.01, vary=.15, dirt=0)
    # the lid somebody has been at, and why
    for k in range(3):
        c = V3((.03, -.29 + k * .30, 1.095 - .033 * k)); o = slab(p, c, .74, .285, .028, (0, .13, 1), PL, TN[(k + 1) % 4], b=.01, vary=.15, dirt=0, wear=.9)
        slab(p, c, .74, .285, .004, (0, -.13, -1), PL, '#6b4a2e', dirt=0, b=.001, wear=0)
    ap = [(-.26 + .105 * k + R.uniform(-.01, .01), -.41 + .02 * (k % 2), .985 + R.uniform(-.01, .01)) for k in range(6)]; up = (0, -1, .45)
    domes(p, ap[::2] + [(-.09, -.425, .905)], .060, up, CV, '#e02a20', 8, 3, 1, ao=.5); domes(p, ap[1::2] + [(.13, -.43, .90)], .058, up, CV, '#e8542c', 8, 3, 1, ao=.5)
    def straw(q, n, k, L=.12):
        q, n = V3(q), V3(n); V, F = [], []
        for _ in range(k):
            a = q + V3((R.uniform(-.09, .09), 0, 0)); d = (n + V3((R.uniform(-.8, .8), R.uniform(-.1, .1), R.uniform(-1.0, .25)))).normalized() * L * R.uniform(.6, 1.2); w = V3((.006, 0, .006)); i = len(V); V += [a - w, a + w, a + d * .6 + w * .8 + V3((0, 0, .005)), a + d + V3((0, 0, -.03))]; F += [(i, i + 1, i + 2), (i, i + 2, i + 3)] if n.y < 0 else [(i + 2, i + 1, i), (i + 3, i + 2, i)]
        p.mesh(V, F, RP, '#e6c468', wear=0, dirt=0, vary=.25)
    straw((-.22, -.46, .88), (0, -1, 0), 8); straw((.24, -.46, .88), (0, -1, 0), 7); straw((.7, -.47, .175), (0, -1, 0), 6); straw((.0, .47, .72), (0, 1, 0), 6); straw((-.8, .47, .36), (0, 1, 0), 6)
    for c, n in (((-1.195, 0, .36), (-1, 0, 0)), ((1.195, 0, .34), (1, 0, 0)), ((-.38, -.485, .41), (0, -1, 0)), ((.60, .485, .41), (0, 1, 0))):       # rope handles
        r_, u_, n_ = frame(n); c = V3(c); P = [c + r_ * x + u_ * z + n_ * d for x, z, d in ((-.15, .02, -.01), (-.145, .015, .03), (-.08, -.075, .035), (0, -.10, .035), (.08, -.075, .035), (.145, .015, .03), (.15, .02, -.01))]
        p.tube(P, .017, RP, '#d9c08a', seg=5, caps=False, smooth=80, dirt=.2)
    ink = '#33231a'
    text(p, 'FRAGILE', (.60, -.481, .275), .125, (0, -1, 0), PL, ink, roll=180, t=.2); poly(p, GOOSE, (-.86, -.481, .17), .32, (0, -1, 0), PL, ink); text(p, 'THIS SIDE UP', (-.6, .481, .275), .085, (0, 1, 0), PL, ink, roll=90 * 2, t=.2)
    poly(p, GOOSE, (.62, .481, .66), .28, (0, 1, 0), PL, ink, flip=True); text(p, 'FROST MKT', (-.765, -.481, .80), .075, (0, -1, 0), PL, ink, t=.18)
    # canvas thrown over one end
    path = [(-.515, .66), (-.525, .86), (-.51, 1.065), (-.45, 1.095), (0, 1.080), (.45, 1.095), (.51, 1.065), (.525, .88), (.515, .74)]
    def drape(u, v):
        t = u * (len(path) - 1); i = min(int(t), len(path) - 2); f = t - i; y = path[i][0] + (path[i + 1][0] - path[i][0]) * f; z = path[i][1] + (path[i + 1][1] - path[i][1]) * f; hang = max(0, 1.05 - z)
        return (.74 + .465 * v + .03 * sin(u * 19) * (1 - v), y * (1 + .05 * hang * sin(v * 9)), z + .02 * sin(v * 11 + u * 3) * (1 if hang > .1 else .2))
    CC = '#7f8f63'; grid(p, drape, np.linspace(0, 1, 14), np.linspace(0, 1, 4), CV, CC, flip=True, dirt=0)
    grid(p, lambda u, v: (1.205 + .012 * sin(u * 17) * v, -.50 + 1.0 * u, 1.07 - v * (.36 + .05 * sin(u * 8))), np.linspace(0, 1, 9), [0, .5, 1], CV, CC, flip=True, dirt=0)
    snow_pad(p, -1.20, -.37, -.49, .49, 1.06, .10, 8, 7, lip=.05, wob=.04, zmax=1.175); snow_pad(p, -.33, .39, -.36, .47, lambda x, y: 1.105 - .115 * (y + .3), .07, 6, 6, lip=.03, wob=.04, sd=3, zmax=1.18); snow_pad(p, .46, 1.17, -.44, .45, 1.08, .085, 6, 6, lip=.045, wob=.05, sd=6, zmax=1.175)
    p.snow_drift([o for o in p.parts if o['mat'] == PL][:12], height=.13, reach=.34, tris=240); p.finish(); slim('fm_crates')


def fm_ticket_booth():
    p = Prop('fm_ticket_booth', kind='prop', seed=61); R = p.rnd; a = p.sculta(); p.paint(list(a.values()), wear=.9, dirt=.5); B = 1.03; ICE = '#eaf3fa'
    if 'glow' in a:
        p.paint(a['glow'], wear=0)
    frost = lambda P, N, c: c + (np.array([.72, .80, .90]) - c) * min(.75, max(0, .62 - P[2] * 1.5 + .35 * nz(P, 3.5, 2)))
    for n in ((0, -1, 0), (0, 1, 0), (1, 0, 0), (-1, 0, 0)):
        n = V3(n); r, u, _ = frame(n)
        for k in (0, 2, 4, 6):
            o = slab(p, n * B + r * (-.87 + .29 * k) + u * 1.61, .284, 1.22, .035, n, PT, OX if k % 2 == 0 else CREAM, b=.008, vary=.1, wear=.9, dirt=0)
        for e in (-1, 1):
            o = slab(p, n * B + r * e * .50 + u * .56, .88, .60, .045, n, PT, TEAL, b=.03, wear=.9, dirt=.4); p.paint(o, fn=frost); poly(p, [(-.32, 0), (0, .19), (.32, 0), (0, -.19)], n * (B + .045) + r * e * .5 + u * .56, 1, n, PT, GOLD, d=.012, wear=0)
        o = slab(p, n * B + u * .11, 2.04, .24, .065, n, PT, '#5a2420', b=.03, wear=.8); p.paint(o, fn=frost)
    # front: brass-barred window, the sign, the frozen tickets
    F = (0, -1, 0); poly(p, [(-.42, -.30), (.42, -.30), (.42, .22), (.30, .38), (.12, .46), (-.12, .46), (-.30, .38), (-.42, .22)], (0, -1.07, 1.62), 1, F, 'glow_ffc46b', '#ffffff')
    for x in (-.28, -.14, 0, .14, .28):
        bar(p, (x, -1.078, 1.34), (x, -1.078, 1.62 + .43 - abs(x) * .55), .026, .022, F, PT, BRASS, dirt=0)
    arc = [(-.47, 1.30), (-.47, 1.85), (-.34, 2.03), (-.14, 2.13), (.14, 2.13), (.34, 2.03), (.47, 1.85), (.47, 1.30)]
    for q0, q1 in zip(arc, arc[1:]):
        bar(p, (q0[0], -1.06, q0[1]), (q1[0], -1.06, q1[1]), .10, .05, F, PT, GOLD, wear=.9, dirt=0)
    for c in ('#c9d4dc',):                                            # nobody is in
        poly(p, [(-.16, 0), (.16, 0), (.15, .10), (.05, .14), (.07, .20), (.06, .29), (0, .33), (-.06, .29), (-.07, .20), (-.05, .14), (-.15, .10)], (.12, -1.071, 1.33), 1.0, F, PT, '#4a2a18', off=.003)
    poly(p, [(-.47, -.15), (.47, -.13), (.45, .15), (-.46, .14)], (.03, -1.125, 1.02), 1, F, PT, '#f6edd6', d=.03, b=.008, roll=-9, wear=.9, vary=.1); text(p, 'CLOSED', (.03, -1.155, 1.02), .16, F, PT, OX, roll=-9, t=.22)
    for x in (-.36, .42):
        p.tube([(x, -1.13, 1.02 - x * .16 + .12), (x * .6, -1.125, 1.30)], .008, PT, '#6a5540', seg=4, caps=False, dirt=0)
    def splat(q, n, s, k=10):
        ph = R.random() * 6; pts = [(cos(ph + 2 * pi * (i + R.uniform(-.25, .25)) / k) * q_, sin(ph + 2 * pi * (i + R.uniform(-.25, .25)) / k) * q_) for i in range(k) for q_ in (R.uniform(.72, 1.12),)]; poly(p, pts, q, s, n, SNOW, '#f6faff', d=.42 * s, b=.34 * s, off=0, wear=0, vary=0, smooth=80)
        a_, b_, _ = frame(n)
        for _ in range(3):                                           # crumbs
            t = R.uniform(0, 6.3); poly(p, [(cos(i * pi / 2.5), sin(i * pi / 2.5)) for i in range(5)], V3(q) + (a_ * cos(t) + b_ * sin(t)) * s * R.uniform(1.3, 1.9), s * R.uniform(.12, .24), n, SNOW, '#f6faff', d=.012, wear=0, vary=0)
    splat((-.44, -1.15, 1.20), F, .10); splat((.17, -1.15, .87), F, .07); splat((.62, -1.066, 1.72), F, .12); splat((1.066, -.80, 1.92), (1, 0, 0), .11); splat((-1.066, .80, 1.40), (-1, 0, 0), .11)
    tk = lambda u, v: (.62 + .11 * v - .02 * u, -1.115 - .012 * sin(u * 20) - .11 * math.sin(min(1, u * 1.6) * pi) , 1.345 - .62 * max(0, u) ** 1.6 + .16 * sin(min(1, u * 1.9) * pi)); grid(p, tk, np.linspace(0, 1, 11), [0, 1], PT, '#f7e7b8', dirt=0); grid(p, lambda u, v: V3(tk(u, v)) + V3((0, .008, 0)), np.linspace(0, 1, 11), [0, 1], PT, '#e2c98e', flip=True, dirt=0)
    for u in (.2, .4, .6, .8):
        q0, q1 = V3(tk(u, .08)), V3(tk(u, .92)); bar(p, q0 + V3((0, -.004, 0)), q1 + V3((0, -.004, 0)), .012, .003, F, PT, OX, dirt=0, wear=0)
    # the sides face the two teams
    def board(n, w, h, z, col=CREAM):
        n = V3(n); pts = [(-w, -h), (w, -h), (w, h * .55), (w * .7, h * .85), (0, h), (-w * .7, h * .85), (-w, h * .55)]; poly(p, pts, n * (B + .03) + V3((0, 0, z)), 1, n, PT, GOLD, d=.028, b=.012, wear=.9); poly(p, [(x * .91, y * .91) for x, y in pts], n * (B + .058) + V3((0, 0, z)), 1, n, PT, col, off=.004); return n * (B + .064) + V3((0, 0, z))
    c = board((1, 0, 0), .62, .56, 1.60); n = (1, 0, 0); poly(p, GOOSE, c + V3((0, -.02, -.32)), .62, n, PT, '#3a4650', off=.002)
    ring = [(cos(t) * r, sin(t) * r) for r, ts in ((.44, np.linspace(0, 2 * pi, 17)), (.37, np.linspace(2 * pi, 0, 17))) for t in ts]
    for k in range(16):
        t0, t1 = 2 * pi * k / 16, 2 * pi * (k + 1) / 16; poly(p, [(cos(t0) * .37, sin(t0) * .37), (cos(t0) * .44, sin(t0) * .44), (cos(t1) * .44, sin(t1) * .44), (cos(t1) * .37, sin(t1) * .37)], c + V3((0, 0, .0)), 1, n, PT, '#cf2b2b', off=.006)
    poly(p, [(-.40, -.035), (.40, -.035), (.40, .035), (-.40, .035)], c, 1, n, PT, '#cf2b2b', off=.007, roll=-45)
    c = board((-1, 0, 0), .62, .56, 1.60, '#f0dfba'); n = (-1, 0, 0); text(p, 'RIDES', c + V3((0, 0, .20)), .26, n, PT, OX, t=.22); text(p, '2 COINS', c + V3((0, 0, -.10)), .14, n, PT, '#1d5c5a', t=.2); text(p, 'NO REFUNDS', c + V3((0, 0, -.36)), .085, n, PT, '#4a2a22', t=.2)
    c = board((0, 1, 0), .72, .60, 1.62, '#7db7c4'); n = (0, 1, 0)          # the champion
    poly(p, [(-.60, -.50), (.60, -.50), (.60, -.30), (.2, -.24), (-.3, -.30), (-.60, -.22)], c, 1, n, PT, '#f4f7fb', off=.001); g = c + V3((.04, 0, -.42)); poly(p, GOOSE, g, .80, n, PT, '#2c3a42', off=.0025); poly(p, GOOSE, g + V3((0, 0, .012)), .765, n, PT, '#fbfaf4', off=.005)
    poly(p, [(.51, .83), (.75, .83), (.55, .93)], g, .78, n, PT, '#e58a2b', off=.008); poly(p, [(-.32, .40), (-.02, .50), (.20, .48), (.18, .20), (-.20, .16)], g, .78, n, PT, OX, off=.008); poly(p, [(.31, .93), (.36, 1.08), (.50, 1.10), (.58, 1.0), (.72, .97), (.70, .94)], g, .78, n, PT, OX, off=.009); poly(p, [(.46, .94), (.51, .94), (.51, .90), (.46, .90)], g, .78, n, PT, '#181818', off=.009)
    # lamps under the eaves, one a side, and the tent roof
    bulbs(p, [polar(1.45, 2 * pi * k / 10 + .13, 2.36) for k in range(10)], .040, 'glow_ffc46b'); C = [CREAM, OX]
    canopy(p, [(1.44, 2.50), (.76, 2.68)], 16, C, 1, 0); canopy(p, [(.80, 2.68), (.45, 2.86), (.05, 3.16)], 16, C, 1, .0); valance(p, 1.44, 2.50, .19, 16, C, sub=3); valance(p, .80, 2.70, .09, 16, C[::-1], sub=2)
    p.lathe([(.04, 3.12), (.085, 3.20), (.085, 3.25), (.05, 3.29), (.0001, 3.30)], PT, GOLD, seg=8, smooth=80, dirt=0)
    lo = lambda r, t: float(np.interp(r, [.76, 1.1, 1.44, 1.6], [2.68, 2.575, 2.50, 2.44])); hi = lambda r, t: float(np.interp(r, [.05, .45, .80, .9], [3.16, 2.86, 2.68, 2.62])); w = lambda q, m, s: (lambda t: q + m * nz((cos(t) * 2.4, sin(t) * 2.4, s), 1, 6))
    snow_ring(p, .74, lambda t: 1.48 + .04 * abs(nz((cos(t) * 2.4, sin(t) * 2.4, 1), 1, 6)), lo, .10, 28, 4, lip=.0); snow_ring(p, .06, w(.60, .22, 4), hi, .07, 16, 3, lip=.03)
    p.snow_drift(a['body'], height=.20, reach=.32, tris=200); p.finish(ao_reach=.8); slim('fm_ticket_booth')


def fm_light_mast():
    p = Prop('fm_light_mast', kind='repeat', seed=71); R = p.rnd; IRON = '#5b6068'
    lean = lambda z: V3((.035 * sin(z * 1.1) * (6.4 - z) / 3.2 + .10 * (1 - z / 6.4) * .5, .03 * sin(z * .8 + 1) * (6.4 - z) / 3.2, 0))        # crooked, but dead on the axis at the hooks
    zs = [.25, 1.1, 2.2, 3.4, 4.6, 5.7, 6.55]; o = p.tube([lean(z) + V3((0, 0, z)) for z in zs], [.105, .098, .092, .088, .080, .072, .062], WD, '#8b6243', seg=8, smooth=60, dirt=.4)
    p.paint(o, fn=lambda P, N, c: c * (np.array([1.65, 1.6, 1.4]) if nz((math.atan2(P[1], P[0]) * .8, 0, P[2]), 1.1, 2) > .05 else np.array([.62, .55, .52])))
    for z, s in ((1.7, 1), (2.9, -1), (3.9, 1)):
        q = lean(z) + V3((0, 0, z)); p.tube([q, q + V3((s * .17, -.03, .06))], [.025, .014], WD, '#6b4630', seg=4, dirt=0)
    for s in (-1, 1):                                                # crate of stones
        slab(p, (0, s * .255, .23), .60, .54, .045, (0, s, 0), WD, '#8a5f3c', b=.015, wonk=.012, dirt=.7); slab(p, (s * .255, 0, .23), .52, .54, .045, (s, 0, 0), WD, '#77502f', b=.015, wonk=.012, dirt=.7)
        bar(p, (-.30, s * .30, .36), (.30, s * .30, .34), .09, .012, (0, s, 0), WD, '#5c3e28')
    for x, y, r in ((.16, -.15, .14), (-.15, .15, .13)):
        p.blob(r, WD, '#8c9096', at=(x, y, .47), sub=1, amp=.2, scale=(1, 1, .75), dirt=0, wear=0, smooth=30)
    p.cyl(.085, .10, MT, IRON, at=(0, 0, 6.40), seg=8, bevel=.015, dirt=0)
    for s in (-1, 1):
        p.tube([(s * .07, 0, 6.38), (s * .17, 0, 6.38), (s * .19, 0, 6.44)], [.014, .014, .010], MT, IRON, seg=4, dirt=0); p.tube([(0, s * .07, 6.38), (0, s * .16, 6.39), (0, s * .17, 6.44)], [.014, .014, .010], MT, IRON, seg=4, dirt=0)
    q = lean(5.4); p.tube([q + V3((0, -.05, 5.62)), q + V3((0, -.15, 5.66)), q + V3((0, -.19, 5.56))], .013, MT, IRON, seg=4, caps=False, dirt=0)      # tin-shaded lamp
    p.lathe([(.145, 5.43), (.15, 5.445), (.06, 5.54), (.03, 5.59), (.0001, 5.60)], MT, '#a9443a', at=(q.x, q.y - .17, 0), seg=10, smooth=60, dirt=0, wear=.5); bulbs(p, [(q.x, q.y - .17, 5.425)], .058, 'glow_ffb55a')
    n = 19; p.tube([lean(1.75 + .012 * i) + polar(.112, i * 1.05, 1.75 + .010 * i) for i in range(n)], .018, WD, '#d9c08a', seg=4, smooth=80, dirt=0)
    b = lean(4.75) + V3((.07, 0, 4.95)); f = lambda u, v: b + V3((u * .62, .05 * sin(u * 6) * u, -.02 * u - (v * (1 - u) * .34) - .12 * u * u - .17 * u))
    for lo, hi, c in ((0, .34, '#b8302c'), (.34, .67, '#f3e4c4'), (.67, .98, '#b8302c')):
        for fl in (False, True):
            grid(p, f, [lo, (lo + hi) / 2, hi], [0, 1], WD, c, flip=fl, dirt=0)
    snow_ring(p, .0001, .10, lambda r, t: 6.54 - r * .5, .155, 8, 3, lip=.05, z_amp=.1); snow_pad(p, -.29, .29, -.29, .29, .50, .09, 6, 6, lip=.05, wob=.05)
    p.snow_drift(p.parts[4], height=.16, reach=.35, tris=70); p.finish(budget=900, off_centre=True)


def fm_house_a():
    p = Prop('fm_house_a', kind='prop', seed=81); R = p.rnd; PS = 'srf_plaster'; G = 'glow_ffc070'; BM = '#4a3023'; OC = ['#d9c7a4', '#e8c07c', '#ecca88']
    F = (0, -1, 0); lv = [(0, 3.0, 6.1, -2.45), (3.0, 5.35, 6.45, -2.65), (5.35, 7.45, 6.75, -2.85)]               # z0, z1, width, y of the front
    for i, (z0, z1, w, y) in enumerate(lv):
        o = grid(p, lambda u, v: (-w / 2 + w * u, y, z0 + (z1 - z0) * v), np.linspace(0, 1, 7), [0, .5, 1], PS, OC[i], dirt=.5, vary=.1)
        for s in (-1, 1):
            grid(p, lambda u, v: (s * w / 2, y + (2.9 - y) * u, z0 + (z1 - z0) * v), [0, .5, 1], [0, 1], PS, OC[i], flip=s < 0, dirt=.5)
        if i:
            p.mesh([(-w / 2, y, z0), (w / 2, y, z0), (w / 2, y + .3, z0), (-w / 2, y + .3, z0)], [(3, 2, 1, 0)], WD, BM); bar(p, (-w / 2 - .04, y, z0 + .10), (w / 2 + .04, y, z0 + .10), .24, .09, F, WD, BM, cuts=1)
            for k in range(7):
                slab(p, (-w / 2 + .3 + (w - .6) * k / 6, y + .22, z0 - .09), .15, .16, .30, F, WD, '#5d3f2d', b=.03, dirt=0)
    poly(p, [(-3.38, 0), (3.38, 0), (0, 2.75)], (0, -2.85, 7.45), 1, F, PS, OC[2], off=0, dirt=0)
    # timbers, bowed with age
    def beam(x0, z0, x1, z1, y, w=.17, bow=0, cuts=1, d=.07):
        o = bar(p, (x0, y, z0), (x1, y, z1), w * R.uniform(.88, 1.15), d, F, WD, mix(BM, '#6a4631', R.random()), cuts=cuts, wear=0, dirt=0); L = math.hypot(x1 - x0, z1 - z0); t = V3((x1 - x0, 0, z1 - z0)) / L
        if bow:
            p.bend(o, lambda q: q + V3((-t.z, 0, t.x)) * bow * math.sin(pi * max(0, min(1, (q - V3((x0, y, z0))).dot(t) / L))))
    for i in (1, 2):
        z0, z1, w, y = lv[i]; z0 += .2
        for x in (-w / 2 + .09, w / 2 - .09, -w * .165, w * .165):
            beam(x, z0, x, z1, y)
        for s in (-1, 1):
            beam(s * (w / 2 - .15), z0 + .05, s * (w / 2 - .62), z1 - .1, y, .14, s * .10, 2)
        beam(-w / 2, z0 + .52, w / 2, z0 + .52, y, .12)
    beam(-3.22, 7.46, 3.22, 7.46, -2.85, .24, -.05, 3, .10); beam(-1.75, 8.72, 1.75, 8.72, -2.85, .16)
    for s in (-1, 1):
        beam(s * 3.52, 7.08, 0, 9.90, -2.92, .26, s * .13, 4, .13); beam(s * 1.02, 7.5, s * 1.02, 8.7, -2.85); beam(s * 2.6, 7.55, s * 1.15, 8.6, -2.85, .13, s * .10, 2)
    beam(0, 8.75, 0, 9.9, -2.85)
    def window(x, z, w, h, y, cat=False, box=True):
        poly(p, [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], (x, y, z), 1, F, G, '#ffffff', off=.02); y -= .02
        for a, b, t in (((x, z), (x, z + h), .045), ((x - w / 2, z + h * .36), (x + w / 2, z + h * .36), .04), ((x - w / 2, z + h * .68), (x + w / 2, z + h * .68), .04)):
            bar(p, (a[0], y, a[1]), (b[0], y, b[1]), t, .02, F, WD, '#e9dcc0', dirt=0, wear=0)
        for a, b, t in (((x - w / 2 - .04, z - .05), (x - w / 2 - .04, z + h + .05), .11), ((x + w / 2 + .04, z - .05), (x + w / 2 + .04, z + h + .05), .11), ((x - w / 2 - .1, z + h + .05), (x + w / 2 + .1, z + h + .05), .13)):
            bar(p, (a[0], y + .02, a[1]), (b[0], y + .02, b[1]), t, .08, F, WD, BM, dirt=0, wear=0)
        if cat:
            poly(p, [(-.17, 0), (.15, 0), (.17, .12), (.10, .27), (.09, .33), (.115, .40), (.10, .50), (.05, .45), (-.02, .45), (-.07, .50), (-.085, .39), (-.05, .32), (-.10, .24), (-.17, .10), (-.24, .13), (-.27, .24), (-.31, .22), (-.27, .07)], (x - .02, y - .021, z + .02), 1.15, F, WD, '#140d0c')
        if box:
            slab(p, (x, y, z - .15), w + .24, .20, .24, F, WD, R.choice(['#8a3a2c', '#2f5d4a']), b=.02, dirt=0); snow_pad(p, x - w / 2 - .13, x + w / 2 + .13, y - .27, y - .0, z - .06, .13, 5, 3, lip=.05, wob=.05, sd=x + z)
        else:
            slab(p, (x, y, z - .08), w + .24, .08, .14, F, WD, BM, b=.015, dirt=0)
    for k, x in enumerate((-2.12, 0, 2.12)):
        window(x, 3.92, .84, 1.08, -2.65, cat=k == 2); window(x * 1.03, 6.14, .80, .98, -2.85, box=k != 1)
    window(0, 7.68, .80, .84, -2.85, box=False)
    # the shop: a bowed window and a green door
    bx, n = -1.35, 6; A = [V3((bx + 1.35 * sin(t), -2.45 - .42 * (cos(t) - cos(1.15)) / (1 - cos(1.15)), 0)) for t in np.linspace(-1.15, 1.15, n + 1)]; A = [V3((bx + (q.x - bx) * 1.05, q.y, 0)) for q in A]
    V, Q = [], []
    for z in (.95, 2.42):
        V += [q + V3((0, 0, z)) for q in A]
    p.mesh(V, [(i, i + 1, i + n + 2, i + n + 1) for i in range(n)], G, '#ffffff')
    for z0, z1, o, c in ((-.05, .95, .05, '#2f5d4a'), (2.42, 2.72, .09, '#2f5d4a')):
        q = [V3((bx + (a.x - bx) * (1 + o * .5), a.y - o, 0)) for a in A]; m = n + 1; p.mesh([a + V3((0, 0, z0)) for a in q] + [a + V3((0, 0, z1)) for a in q] + [(a.x, -2.45, z1) for a in q] + [(a.x, -2.45, z0) for a in q], [(j * m + i, j * m + i + 1, j * m + m + i + 1, j * m + m + i) for j in range(3) for i in range(n)], WD, c, smooth=20, dirt=.6)
    for i, a in enumerate(A):
        nn = V3((sin(-1.15 + 2.3 * i / n) * .7, -1, 0)); bar(p, a + V3((0, 0, .95)), a + V3((0, 0, 2.42)), .06, .035, nn, WD, '#e9dcc0', dirt=0, wear=0)
        if i < n:
            nn = V3((sin(-1.15 + 2.3 * (i + .5) / n) * .7, -1, 0))
            for z in (1.45, 1.94):
                bar(p, a + V3((0, 0, z)), A[i + 1] + V3((0, 0, z)), .04, .025, nn, WD, '#e9dcc0', dirt=0, wear=0)
    snow_pad(p, bx - 1.45, bx + 1.45, -3.02, -2.46, lambda x, y: 2.70 - .30 * max(0, abs(x - bx) - .9) * (1 if y < -2.7 else 0), .17, 8, 4, lip=.06, wob=.10)
    slab(p, (1.55, -2.45, 1.10), 1.02, 2.2, .07, F, WD, '#24674c', b=.03, wear=.6, dirt=.7)
    for z, h in ((.62, .75), (1.48, .62)):
        for s in (-1, 1):
            slab(p, (1.55 + s * .23, -2.52, z), .34, h, .03, F, WD, '#2f7d5c', b=.025, dirt=.4)
    poly(p, [(-.45, 0), (.45, 0), (.38, .20), (.2, .32), (0, .36), (-.2, .32), (-.38, .20)], (1.55, -2.47, 2.27), 1, F, G, '#ffffff')
    for s in (-1, 1):
        bar(p, (1.55 + s * .58, -2.45, -.05), (1.55 + s * .58, -2.45, 2.68), .17, .13, F, WD, BM, dirt=.6)
    slab(p, (1.55, -2.45, .04), 1.5, .16, .50, F, WD, '#8b8b90', b=.03); bar(p, (.80, -2.45, 2.70), (2.30, -2.45, 2.70), .16, .30, F, WD, BM)
    # wrought sign: a boot
    p.tube([(2.62, -2.45, 2.62), (2.62, -3.0, 2.70), (2.62, -3.28, 2.66)], .025, WD, '#22242a', seg=4, dirt=0); BT = [(-.16, .30), (.10, .30), (.09, .02), (.24, -.08), (.34, -.10), (.36, -.22), (-.17, -.22), (-.15, 0)]
    for s in (-1, 1):
        poly(p, BT, (2.62, -2.98, 2.32), 1.05, (s, 0, 0), WD, '#c2853c', d=.035, flip=s < 0, wear=0)
    # roof, snow and the chimney
    rz = lambda x: 7.18 + 2.98 * (1 - abs(x) / 3.62) - .16 * sin(pi * min(1, abs(x) / 3.62))
    for s in (-1, 1):
        grid(p, lambda u, v: (s * 3.66 * v, -3.0 + 5.95 * u, rz(3.66 * v) - .05), [0, 1], [0, .25, .5, .75, 1], WD, '#5a3f33', flip=s < 0, dirt=0); grid(p, lambda u, v: (s * 3.66 * v, -3.0 + 5.95 * u, rz(3.66 * v) - .12), [0, 1], [0, .5, 1], WD, '#3a2820', flip=s > 0, dirt=0)
    p.box((.72, .72, 2.1), PS, '#a4553f', at=(1.95, .9, 9.0), rot=(3, 5, 0), bevel=.03, dirt=0); p.box((.86, .86, .16), PS, '#7f4234', at=(1.87, .85, 9.98), rot=(3, 5, 0), bevel=.03, dirt=0)
    snow_pad(p, -3.72, 3.72, -3.13, 2.98, lambda x, y: rz(x), .34, 16, 8, lip=.10, wob=.10, z_amp=.35); snow_pad(p, 1.42, 2.32, .40, 1.30, 10.05, .16, 5, 5, lip=.05)
    for s in (-1, 1):
        p.icicles((s * 3.62, -2.95, 7.2), (s * 3.62, -.6, 7.2), 3, .55, .05, 4, SNOW, '#bfe0f2')
        for k in range(4):
            x = s * (.7 + .75 * k + R.uniform(-.15, .15)); p.icicles((x, -3.0, rz(x) - .06), (x + .2, -3.0, rz(x + .2) - .06), 1, .6, .045, 4, SNOW, '#bfe0f2')
    snow_pad(p, 2.45, 2.80, -3.3, -2.45, 2.70, .07, 3, 4, lip=.03); snow_pad(p, -3.2, 3.2, -3.35, -2.30, lambda x, y: .10 + .12 * (y + 2.9), .18, 10, 4, lip=.26, wob=.2, hole=lambda x, y: .25 if 1.0 < x < 2.1 else 1)
    crook = lambda q: V3((q.x + .055 * sin(q.z * .62) + .012 * q.z * (q.z / 10) - .012 * q.x * sin(q.z * .9), q.y, q.z + (.05 * sin(q.x * 1.15 + .6) * min(1, q.z / 3) if q.z > 1.5 else 0)))
    for o in p.parts:
        nn = [tuple(n.vector) for n in o.data.corner_normals] if o.data.has_custom_normals else None
        for v in o.data.vertices:
            v.co = crook(v.co)
        if nn:
            o.data.normals_split_custom_set(nn)
    p.finish(ao_reach=1.0); slim('fm_house_a')
