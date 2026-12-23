"""Maple Court props, first half: plough, wagon, bear, mailbox + bins, kerb berm, hoop, two houses, swing set.
Each function below builds one GLB. The files in props/ named mc_*.py call them, so `node tools/art/make.mjs mc_plough` works.
Blender axes: Z up, the front faces -Y (the game's +Z). Sizes follow SHAPES in js/shared/levels/maple-court.js."""
import math, random, sys
import numpy as np
import kit
from kit import *

PAINT, GLASSF, CHROME = 'srf_paint', 'srfw_glass_frost', 'srf_chrome'


class Prop(kit.Prop):
    def _add(self, ob, mat, color, smooth=35, fn=None, **kw):       # fn= straight from box(), tube() and the rest
        ob = super()._add(ob, mat, color, smooth, **kw)
        if fn:
            self.fns = getattr(self, 'fns', {}); self.fns[ob.name] = fn
        return ob

    def finish(self, *a, **k):
        if os.environ.get('HEAVY'):
            for n, c, o in sorted(((self.tri_count([o]), o['mat'], o) for o in self.parts), key=lambda t: -t[0])[:22]:
                print('  heavy', n, c, o.name, [round(v, 2) for v in np.mean([v.co for v in o.data.vertices], 0)])
        return super().finish(*a, **k)


# ---------------------------------------------------------------- flat things drawn on surfaces
def frame(n, up=(0, 0, 1)):
    """Right and up vectors of a surface seen from outside, for normal n."""
    n = Vector(n).normalized(); r = Vector(up).cross(n).normalized(); return r, n.cross(r).normalized(), n


def poly(p, pts, mat, color, **kw):
    """One flat face; pts counter-clockwise seen from outside."""
    for k, v in dict(wear=0, dirt=0, vary=0).items():
        kw.setdefault(k, v)
    return p.mesh([Vector(q) for q in pts], [tuple(range(len(pts)))], mat, color, **kw)


def polys(p, list_, mat, color, **kw):
    for k, v in dict(wear=0, dirt=0, vary=0).items():
        kw.setdefault(k, v)
    V, F = [], []
    for pts in list_:
        F.append(tuple(range(len(V), len(V) + len(pts)))); V += [Vector(q) for q in pts]
    return p.mesh(V, F, mat, color, **kw)


def strokes(p, lines, at, n, w, mat, color, s=1.0, up=(0, 0, 1), jit=0.0, off=.004, wrap=None, **kw):
    """Brush strokes: lines = [[(x, y), ...], ...] on the surface at `at` facing n. w = brush width."""
    r, u, nn = frame(n, up); at = Vector(at); L = []
    for ln in lines:
        q = [Vector((x * s + p.rnd.uniform(-jit, jit), y * s + p.rnd.uniform(-jit, jit), 0)) for x, y in ln]
        E = []
        for i, a in enumerate(q):
            t = (q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]).normalized(); m = Vector((-t.y, t.x, 0)) * w * .5 * (1 + p.rnd.uniform(-.12, .12) * (jit > 0))
            e = t * w * .35 * (-1 if i == 0 else 1 if i == len(q) - 1 else 0)
            E.append((a + m + e, a - m + e))
        for (a, b), (c, d) in zip(E, E[1:]):
            L.append([b, d, c, a])
    f = lambda v: at + r * v.x + u * v.y + nn * off
    if wrap:
        f = wrap
    return polys(p, [[f(v) for v in q] for q in L], mat, color, **kw)


GLYPH = {'W': [[(0, 1), (.18, 0), (.4, .7), (.62, 0), (.8, 1)]], 'E': [[(.55, 1), (0, 1), (0, 0), (.58, 0)], [(0, .52), (.45, .52)]],
         'S': [[(.55, .85), (.3, 1), (.03, .78), (.3, .52), (.56, .27), (.28, 0), (0, .16)]], 'T': [[(0, 1), (.66, 1)], [(.33, 1), (.33, 0)]],
         'A': [[(0, 0), (.32, 1), (.64, 0)], [(.12, .36), (.52, .36)]], 'R': [[(0, 0), (0, 1), (.42, .96), (.5, .72), (.38, .5), (0, .48)], [(.26, .48), (.58, 0)]],
         'D': [[(0, 0), (0, 1), (.38, .92), (.58, .5), (.38, .06), (0, 0)]], 'I': [[(.1, 1), (.1, 0)]], 'F': [[(.55, 1), (0, 1), (0, 0)], [(0, .54), (.44, .54)]],
         'O': [[(.3, 1), (.05, .8), (.02, .3), (.28, 0), (.54, .22), (.56, .75), (.3, 1)]], 'L': [[(0, 1), (0, 0), (.52, 0)]], '7': [[(0, 1), (.58, 1), (.2, 0)]],
         'N': [[(0, 0), (0, 1), (.55, 0), (.55, 1)]], 'Y': [[(0, 1), (.3, .5), (.6, 1)], [(.3, .5), (.3, 0)]]}
WIDE = {'W': .8, 'I': .2, 'T': .66, 'A': .64, ' ': .32}


def text(s, h, gap=.22):
    """Strokes of a line of capitals, centred on (0, 0), h metres tall."""
    out, x = [], 0
    for c in s:
        out += [[((x + a) * h, (b - .5) * h) for a, b in ln] for ln in GLYPH.get(c, [])]; x += WIDE.get(c, .57) + gap
    w = (x - gap) * h
    return [[(a - w / 2, b) for a, b in ln] for ln in out]


def disc(p, at, n, r, mat, color, seg=14, off=.004, sy=1.0, **kw):
    a, u, nn = frame(n); at = Vector(at) + nn * off
    return poly(p, [at + a * math.cos(t) * r + u * math.sin(t) * r * sy for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)], mat, color, **kw)


def clip(pts, lo, hi):
    """Clip a 2D polygon to a rectangle."""
    for ax in (0, 1):
        for lim, sg in ((lo[ax], 1), (hi[ax], -1)):
            out = []
            for a, b in zip(pts, pts[1:] + pts[:1]):
                da, db = (a[ax] - lim) * sg, (b[ax] - lim) * sg
                if da >= 0: out.append(a)
                if (da >= 0) != (db >= 0):
                    t = da / (da - db); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            pts = out
            if not pts: return []
    return pts


def ring(p, pts, w, d, n, mat, color, **kw):
    """A flat frame round a hole: pts counter-clockwise, w wide outwards, standing d proud of the surface."""
    n = Vector(n).normalized(); P = [Vector(q) for q in pts]; c = sum(P, Vector()) / len(P); O = []
    for i, q in enumerate(P):
        a = (q - P[i - 1]).normalized().cross(n); b = (P[(i + 1) % len(P)] - q).normalized().cross(n); m = (a + b).normalized(); O.append(q + m * w / max(.3, m.dot(a)))
    k = len(P); V = [q + n * d for q in P] + [q + n * d for q in O] + O + P
    F = []
    for i in range(k):
        j = (i + 1) % k
        F += [(i, k + i, k + j, j), (k + i, 2 * k + i, 2 * k + j, k + j), (3 * k + i, i, j, 3 * k + j)]
    return p.mesh(V, F, mat, color, **kw)


def rusty(amount=1.0, spots=(), inside=None):
    """Paint function: rust that blooms low down, in patches, and around listed (x, y, z, r) spots."""
    a, b = lin('#7c3d1c'), lin('#4a2413')
    def f(q, n, c):
        k = .55 * nz(q, 1.7, 3) + .55 * nz(q, 5.5, 9) + .25 * nz(q, 13, 2) - .30 + .34 * max(0, 1 - q[2] / 1.5)
        for x, y, z, r in spots:
            k += .7 * max(0, 1 - math.dist(q, (x, y, z)) / r)
        k = float(sm(0, .28, k)) * amount
        c = c * (1 - k) + (a + (b - a) * (.5 + .5 * nz(q, 9, 5))) * k * .9
        return inside(q, n, c) if inside else c
    return f


# ================================================================= the plough
def mc_plough():
    p = Prop('mc_plough', kind='hero', seed=7)
    a = p.sculta(); OR, DK = '#e08a1e', '#26282c'
    p.tess(a['cab'], .5); p.tess(a['hopper'], .62); p.tess([a['blade'], a['edge']], .6); p.tess([a['riml'], a['rimr'], a['bumper']], .9)
    dark = lin('#1d1f24')
    def cabin(q, n, c):                                     # the inside of the cab is dark vinyl
        if abs(q[0]) < 1.135 and -3.50 < q[1] < -1.28 and 1.08 < q[2] < 2.62:
            return dark * 1.2
        return c
    p.paint(a['cab'], color='#f0a828', bottom='#c98022', wear=.7, dirt=.8, vary=.12, fn=rusty(1, [(1.2, -2.4, 1.1, .5), (-1.2, -2.4, 1.1, .5), (0, -1.2, .8, .6)], cabin))
    p.paint(a['hopper'], color='#eaa026', bottom='#bb7420', wear=.7, vary=.12, fn=rusty(1.15))
    p.paint([a['rimc'], a['riml'], a['rimr']], color='#c8781f', wear=.9, fn=rusty(1.1))
    scar = lin('#a9b2bd')
    def steel(q, n, c):
        k = float(sm(.25, .6, nz((q[0] * 5, q[1] * 1.2, q[2] * 1.2), 1.5, 4))); return c * (1 - k) + (lin('#6e4527') * k)
    p.paint(a['blade'], wear=.5, dirt=.3, vary=.1, bottom='#8a929c', fn=steel)
    p.paint([a['edge'], a['lip']], wear=1, dirt=.2, fn=rusty(.8)); p.paint(a['ribs'], fn=rusty(1))
    # rust-red ribs down both sides of the hopper, and one brace each
    for s in (-1, 1):
        for y in (-.62, .08, .78, 1.48, 2.18, 2.88):
            b = p.box((.10, .11, 1.18), PAINT, '#db8f22', at=(s * 1.195, y, 1.64), bevel=.02, wear=.9); p.paint(b, bottom='#8f4c1a', fn=rusty(1.2))
        for y in (3.40,):
            p.paint(p.box((.10, .14, 1.36), PAINT, '#db8f22', at=(s * 1.195, y, 1.58), bevel=.02, wear=.9), fn=rusty(1.2))
        p.box((.12, 4.6, .13), PAINT, '#33363b', at=(s * 1.18, 1.2, 1.02), bevel=.02, wear=.6)                       # sill
        # scrapes where a season of gritting ran down
        for k in range(7):
            y = p.rnd.uniform(-.9, 3.2); z = p.rnd.uniform(1.8, 2.1); L = p.rnd.uniform(.25, .7)
            w = p.rnd.uniform(.012, .035); q = [(s * 1.153, y - s * w, z), (s * 1.153, y - s * w * .5, z - L * .6), (s * 1.153, y, z - L), (s * 1.153, y + s * w * .3, z - L * .5), (s * 1.153, y + s * w, z)]
            poly(p, q, PAINT, p.rnd.choice(['#8d4b20', '#e2b066', '#7a3e1c', '#9a5a26']))
        for y in (-.27, 1.13, 2.53):                                                                                # amber side lights
            p.box((.05, .15, .08), PAINT, DK, at=(s * 1.235, y, 1.03), bevel=.01, wear=0); p.box((.03, .11, .05), 'glow_ffa21f', '#ffffff', at=(s * 1.258, y, 1.03), bevel=0)
        # wheels, sunk to the hubs
        for y, r in ((-2.36, .53), (.95, .53), (2.15, .53)):
            p.lathe([(.12, -.13), (.42, -.13), (.51, -.09), (.53, 0), (.51, .09), (.43, .14), (.34, .13), (.31, .05), (.13, .04), (.11, .13), (1e-3, .13)][3:], PAINT, '#24262a', at=(s * 1.03, y, .53), rot=(0, 90 * s, 0), seg=16, wear=0, dirt=.2,
                    fn=lambda q, n, c, y=y: lin('#c9b9a2') * .55 if math.hypot(q[1] - y, q[2] - .53) < .335 else c)
        for y in (.95, 2.15):                                                                                       # mudguards
            arc = [(y + math.cos(t) * .64, .53 + math.sin(t) * .60) for t in np.linspace(.35, math.pi - .35, 7)]; V = []
            for yy, z in arc: V += [(s * .84, yy, z), (s * 1.24, yy, z), (s * 1.24, yy, z - .05), (s * .84, yy, z - .05)]
            F = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(6) for k in range(4)]
            p.mesh(V, F if s > 0 else [f[::-1] for f in F], PAINT, '#2b2d31', wear=.3, smooth=50)
        arc = [(-2.36 + math.cos(t) * .665, .50 + math.sin(t) * .665) for t in np.linspace(.12, math.pi - .12, 9)]; V = []
        for (yy, z), t in zip(arc, np.linspace(.12, math.pi - .12, 9)):
            o = (math.cos(t) * .07, math.sin(t) * .07); V += [(s * 1.19, yy, z), (s * 1.245, yy, z), (s * 1.245, yy + o[0], z + o[1]), (s * 1.19, yy + o[0], z + o[1])]
        F = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(8) for k in range(4)]
        p.mesh(V, F[:: 1] if s < 0 else [f[::-1] for f in F], PAINT, '#33363b', wear=.4, smooth=50)
        # door: shut lines, handle, step, stencilled 7
        X = s * 1.2005
        P = lambda y, z: (X, y, z)
        strokes(p, [[(y * s, z) for y, z in [(-1.60, 2.54), (-1.60, 1.12), (-1.74, 1.02), (-1.76, .74)]], [(y * s, z) for y, z in [(-1.60, 2.54), (-3.20, 2.54)]], [(y * s, z) for y, z in [(-3.36, 1.36), (-3.02, 1.24), (-2.94, 1.10)]]],
                (X, 0, 0), (s, 0, 0), .018, PAINT, '#3b2412', off=.002)
        p.box((.045, .20, .05), PAINT, '#24262a', at=(s * 1.225, -1.76, 1.36), bevel=.012, wear=.8)
        win = [(-3.27, 1.50), (-2.02, 1.50), (-2.02, 2.42), (-3.14, 2.42)]
        W = [Vector((s * 1.19, y, z)) for y, z in (win if s > 0 else win[::-1])]
        ring(p, W, .035, .03, (s, 0, 0), PAINT, '#1f2125', wear=.2)
        poly(p, [q + Vector((-s * .03, 0, 0)) for q in W], 'glass', '#9fb8c8')
        f = [(-3.27, 1.50), (-2.02, 1.50), (-2.02, 2.05), (-2.3, 1.86), (-2.6, 1.95), (-2.9, 1.8), (-3.21, 1.98)]                # breath fog, rubbed off along the top
        for k in range(3):
            poly(p, [Vector((s * (1.166 + .003 * k), y, z - .04 * k)) for y, z in (f if s > 0 else f[::-1])], 'glass', '#f2f8ff')
        disc(p, (X, -2.55, 1.29), (s, 0, 0), .155, PAINT, '#f1e8d6', seg=18, off=.003)
        strokes(p, [[(-.055, .085), (.065, .085), (-.012, -.09)]], (X, -2.55, 1.29), (s, 0, 0), .036, PAINT, '#23252a', off=.007)
        # mirror on two arms, folded in tight
        for z in (1.72, 2.22):
            p.tube([(s * 1.19, -3.33, z), (s * 1.24, -3.45, z)], .014, PAINT, DK, seg=5, wear=0)
        p.box((.05, .17, .62), PAINT, '#2a2c30', at=(s * 1.245, -3.47, 1.97), bevel=.02, wear=.4)
        # exhaust stack / air intake behind the cab
        p.tube([(s * 1.02, -1.10, 1.0), (s * 1.02, -1.10, 2.36), (s * 1.06, -1.05, 2.50)], [.075, .075, .07], PAINT, '#5d6067', seg=10, fn=rusty(1.6), wear=.5)
        p.box((.30, .62, .06), PAINT, '#3a3d42', at=(s * 1.08, -1.52, .56), bevel=0)
    # a ladder on one side, a shovel and a broom on the other: each street side gets its own story
    for y in (2.40, 2.74):
        p.tube([(1.235, y, 1.12), (1.235, y, 2.24)], .017, PAINT, '#8b9097', seg=6, wear=.5)
    for z in (1.25, 1.47, 1.69, 1.91, 2.13):
        p.tube([(1.235, 2.40, z), (1.235, 2.74, z)], .013, PAINT, '#8b9097', seg=5, wear=0)
    p.tube([(-1.215, .42, 1.95), (-1.215, 1.62, 1.55)], .02, PAINT, '#a8793f', seg=6, wear=0)
    V = [(-1.20, 1.60, 1.42), (-1.20, 1.98, 1.28), (-1.20, 2.07, 1.50), (-1.20, 1.68, 1.68)]
    b = p.mesh([Vector(v) + Vector((-.028, 0, 0)) for v in V] + [Vector(v) for v in V], [(0, 3, 2, 1)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], PAINT, '#3f7fb5', wear=0)
    p.tube([(-1.215, .55, 1.30), (-1.215, 1.40, 1.36)], .018, PAINT, '#c79a58', seg=6, wear=0); p.box((.05, .10, .34), PAINT, '#b4392c', at=(-1.22, .50, 1.30), rot=(4, 0, 0), bevel=.01); p.box((.045, .13, .33), PAINT, '#d8b878', at=(-1.22, .40, 1.295), rot=(4, 0, 0), bevel=.02, wear=0)
    # windscreen: glass, breath fog on the inside of it, two clean arcs
    lean = lambda x, t: Vector((x, -3.575 + .163 * t, 1.53 + .92 * t))
    nw = Vector((0, -.92, .163)).normalized()
    poly(p, [lean(-1.01, 0), lean(1.01, 0), lean(1.01, 1), lean(-1.01, 1)], 'glass', '#8fb0c4')
    ring(p, [lean(-1.0, 0.01), lean(1.0, 0.01), lean(1.0, .99), lean(-1.0, .99)], .045, .02, nw, PAINT, '#1f2125', wear=.2)
    arc = lambda x: max([0] + [math.sqrt(max(0, R * R - (x - c) ** 2)) for c, R in ((-.44, .60), (.52, .62))]) / .934
    xs = np.linspace(-1.0, 1.0, 41)
    for k in range(3):
        q = []
        for x0, x1 in zip(xs, xs[1:]):
            q.append([lean(x0, min(.99, arc(x0) + .012 * k)) + nw * .003 * (k + 1), lean(x1, min(.99, arc(x1) + .012 * k)) + nw * .003 * (k + 1), lean(x1, .99) + nw * .003 * (k + 1), lean(x0, .99) + nw * .003 * (k + 1)])
        polys(p, q, 'glass', '#f4f9ff')
    for c, pts in ((-.44, None), (.52, 1)):
        b0 = lean(c, -.04) + nw * .035
        p.blob(.03, PAINT, DK, at=b0, sub=1, amp=0, wear=0)
        if pts:                                             # the stuck one, sprung out and up
            t1 = lean(c + .05, .62) + nw * .11; p.tube([b0, t1], [.012, .009], PAINT, '#1b1c1f', seg=5, wear=0)
            p.tube([lean(c + .02, .28) + nw * .10, lean(c + .10, 1.06) + nw * .10], .014, PAINT, '#141517', seg=5, wear=0)
        else:
            t1 = lean(c + .36, .10) + nw * .03; p.tube([b0, t1], [.012, .009], PAINT, '#1b1c1f', seg=5, wear=0)
            p.tube([lean(c - .06, .07) + nw * .022, lean(c + .60, .13) + nw * .022], .014, PAINT, '#141517', seg=5, wear=0)
    tk = lambda x, t: lean(-.20 + x, .02 + t) + nw * .017                                                             # the parking ticket
    poly(p, [tk(0, 0), tk(.17, .02), tk(.15, .29), tk(-.02, .27)], PAINT, '#f6e04c'); poly(p, [tk(.0, .20) + nw * .003, tk(.155, .22) + nw * .003, tk(.15, .27) + nw * .003, tk(-.012, .25) + nw * .003], PAINT, '#c5342a')
    for t in (.07, .11, .15):
        poly(p, [tk(.02, t) + nw * .003, tk(.13, t + .013) + nw * .003, tk(.13, t + .025) + nw * .003, tk(.02, t + .012) + nw * .003], PAINT, '#4a4a4a')
    # inside: dashboard, wheel, seats, flask, woolly hat
    p.box((2.2, .36, .30), PAINT, '#2c2f35', at=(0, -3.28, 1.36), bevel=.03, ao=.4); p.box((2.1, .3, .9), PAINT, '#4a3528', at=(0, -1.62, 1.75), bevel=.06, ao=.4)
    p.tube([(-.52 + math.cos(t) * .2, -3.02 - math.sin(t) * .06, 1.68 + math.sin(t) * .2) for t in np.linspace(0, 2 * math.pi, 13)], .016, PAINT, '#17181b', seg=5, caps=False, wear=0)
    p.lathe([(1e-3, 0), (.052, 0), (.052, .20), (.040, .225), (.046, .23), (.046, .30), (1e-3, .305)], PAINT, '#b3322a', at=(.14, -3.33, 1.51), seg=10, wear=0, dirt=0, ao=.3, fn=lambda q, n, c: lin('#d9dde2') if q[2] > 1.735 else c)
    p.lathe([(.145, 0), (.155, .05), (.135, .07), (.125, .13), (.07, .20), (1e-3, .215)], PAINT, '#3f8f8a', at=(.56, -3.32, 1.51), seg=12, wear=0, dirt=0, ao=.3, fn=lambda q, n, c: lin('#f0ead8') if q[2] < 1.575 or 1.62 < q[2] < 1.655 else c)
    p.blob(.055, PAINT, '#f0ead8', at=(.56, -3.32, 1.745), sub=2, amp=.2, wear=0, dirt=0, ao=.3)
    # nose: grille, lamps, a badge-shaped hole where the badge fell off
    F = -3.585
    p.box((1.36, .05, .34), PAINT, '#17181b', at=(0, F + .005, 1.19), bevel=.012, wear=0)
    for z in (1.07, 1.15, 1.23, 1.31):
        p.box((1.30, .05, .034), PAINT, '#9aa0a8', at=(0, F - .015, z), bevel=0, wear=0, dirt=.6)
    for s in (-1, 1):
        p.lathe([(.145, 0), (.155, .05), (.13, .06), (.12, .035), (1e-3, .03)], PAINT, '#2a2c30', at=(s * .90, F + .01, 1.20), rot=(90, 0, 0), seg=16, wear=.3)
        disc(p, (s * .90, F - .03, 1.20), (0, -1, 0), .12, PAINT, '#dfe6ea', seg=14); p.box((.12, .05, .06), 'glow_ffa21f', '#ffffff', at=(s * 1.09, F, 1.00), bevel=0)
    # roof: light bar and two amber beacons standing clear of the snow
    bar = p.box((1.9, .16, .08), PAINT, '#2a2c30', at=(0, -2.42, 2.80), bevel=.015)
    for x in (-.80, .80):
        p.cyl(.115, .10, PAINT, '#24262a', at=(x, -2.42, 2.84), seg=14, wear=.2)
        p.lathe([(.10, 0), (.102, .03), (.095, .12), (.07, .165), (1e-3, .18)], 'glow_ffa21f', '#ffffff', at=(x, -2.42, 2.885), seg=14)
    # tail: chevrons, spreader
    ch = []
    for s in (-1, 1):
        for k in range(-2, 9):
            x = k * .28; q = [(x, 0), (x + .14, 0), (x + .14 - .52, .62), (x - .52, .62)]; q = clip(q, (0, 0), (1.06, .62))
            if q:
                q = [(s * u, 3.516, 1.36 + v) for u, v in q]; ch.append(q if s < 0 else q)
    p.box((2.16, .04, .66), PAINT, '#f3d23a', at=(0, 3.485, 1.67), bevel=.01, dirt=.5)
    polys(p, [q[::-1] if q[0][0] + q[1][0] + q[2][0] > 0 else q for q in ch], PAINT, '#c4352a')
    for s in (-1, 1):
        p.box((.16, .06, .12), PAINT, '#24262a', at=(s * .98, 3.50, 1.16), bevel=.012); p.box((.12, .05, .08), 'glow_ffa21f', '#ffffff', at=(s * .98, 3.52, 1.16), bevel=0)
    p.cyl(.30, .05, PAINT, '#6b7078', at=(0, 3.20, .70), seg=16, fn=rusty(1.5)); p.box((.42, .22, .5), PAINT, '#c8781f', at=(0, 3.39, 1.05), rot=(-14, 0, 0), bevel=.03, fn=rusty(1.3))
    # the load: a heap of gritting salt, snowed over, still brown where it slipped
    V, F2 = [], []; nx, ny = 9, 18
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx * 2 - 1, j / ny * 2 - 1; h = (1 - abs(u) ** 2.4) * (1 - abs(v) ** 5)
            V.append((u * 1.09, 1.24 + v * 2.18, 2.08 + .27 * h * (1 + .35 * nz((u * 2, v * 4, 0), 1, 3))))
    F2 = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    heap = p.mesh(V, F2, PAINT, '#b89a7c', smooth=60, wear=0, dirt=0, vary=.35)
    for s in (-1, 1):
        for y0, y1, n in ((-.9, .3, 4), (1.3, 3.3, 7)):
            p.icicles((s * 1.245, y0, 2.21), (s * 1.245, y1, 2.21), n=n, length=.30, r=.02, seg=4, mat=PAINT, color='#d3e8f4')
    # --- snow
    p.snow_cap([a['cab']], depth=.185, overhang=.42, angle=50, tris=780)
    p.snow_cap([heap, a['riml'], a['rimr'], a['rimc'], a['hopper']], depth=.15, overhang=.4, tris=860)
    p.lathe([(.66, -.10), (.50, .02), (.30, .11), (.13, .17), (1e-3, .19)], PAINT, '#8f7d6b', at=(.28, 2.05, 2.36), seg=13, wobble=.45, wear=0, dirt=0, vary=.5, smooth=20, top='#c7b49c')   # where the salt shrugged its snow off
    for k in range(7):
        p.blob(.05, PAINT, '#a08d79', at=(.28 + p.rnd.uniform(-.7, .5), 2.05 + p.rnd.uniform(-.8, .8), 2.43), sub=0, amp=.3, wear=0, dirt=0, smooth=10)
    p.snow_cap([a['blade'], a['lip']], depth=.07, overhang=.4, patchy=.25, tris=260, res=1.2)
    p.snow_cap([a['bumper']], under=[a['cab'], a['blade']], depth=.06, tris=110)
    g = p.box((2.42, 7.0, 1.0), PAINT, DK, at=(0, 0, .3)); p.snow_drift(g, height=.60, reach=.50, wind=(.2, -.1), lumpy=.45, tris=700); p.drop(g)
    # what the blade was still carrying
    p.snow_lumps([(x, -4.02 + .05 * math.sin(x * 3), .20 + .10 * math.sin(x * 2.3 + 1), .34, .24, .30 + .10 * math.sin(x * 4)) for x in np.linspace(-1.4, 1.4, 9)] + [(.5, -4.08, .55, .24, .16, .2), (-.75, -4.06, .5, .28, .16, .2)], blend=.12, rough=.04, tris=560)
    p.finish(ao_reach=1.0, dirt_height=.9, off_centre=True)


# ================================================================= the wagon
def mc_wagon():
    p = Prop('mc_wagon', kind='prop', seed=11); a = p.sculta()
    GR, CR, WD = '#24573f', 'srf_chrome', '#a8703f'
    salt = lin('#b9bcb4')
    def road(q, n, c):                                      # salt tide marks low down
        k = float(sm(.62, .30, q[2] + .10 * nz(q, 3, 2))) * .6 * (abs(n[2]) < .7); return c * (1 - k) + salt * .75 * k
    p.tess(a['body'], .8); p.paint(a['body'], color=GR, top='#2f7052', wear=.5, dirt=0, fn=road); p.paint(a['roof'], wear=.5, dirt=0)
    p.paint(a['core'], top='#dcebf4', bottom='#7f9fb0', wear=0, dirt=0, ao=.5)
    p.paint([a['bumpf'], a['bumpr'], a['rack']], wear=0, dirt=.2)
    lean = lambda y0, y1, t: y0 + (y1 - y0) * t
    glassx = lambda z: .78 - .12 * (z - .86) / .61
    for s in (-1, 1):
        X = s * .902; N = (s, 0, 0)
        # wood-look vinyl, cut round the arches
        arch = lambda y0, up: [(y0 + math.cos(t) * .455, .34 + math.sin(t) * .455) for t in np.linspace(.30, math.pi - .30, 6)]
        pts = [(2.33, .53), (2.33, .80), (-2.02, .80), (-1.98, .53)] + arch(-1.5, 0)[::-1] + [(-.98, .40), (.95, .40)] + arch(1.45, 0)[::-1]
        pts = [Vector((X, y, z)) for y, z in pts]
        w = poly(p, pts if s > 0 else pts[::-1], PAINT, WD, vary=.25); p.paint(w, bottom='#7d4c28')
        # cream trim along its top and bottom, plank lines inside it
        strokes(p, [[(y * s, .81) for y in (-2.03, 0, 2.34)], [(-.99 * s, .39), (.96 * s, .39)]], (X, 0, 0), N, .030, PAINT, '#dcc79a', off=.006)
        strokes(p, [[(y0 * s, z), (y1 * s, z)] for z, y0, y1 in ((.50, -.96, .92), (.60, -1.02, 1.0), (.70, -.98, 1.0), (.70, 1.95, 2.3), (.62, 1.98, 2.3))], (X, 0, 0), N, .010, PAINT, '#4f2d17', off=.003)
        strokes(p, [[(y * s, .16), (y * s, .88)] for y in (-.90, .10, 1.0)], (X, 0, 0), N, .014, PAINT, '#132a1f', off=.005)
        # a strip of it has let go and curled
        y = -.55 if s > 0 else .62; q = [(0, 0), (.02, -.10), (.09, -.16), (.13, -.12)]
        V = [Vector((X + s * (.004 + u * .45), y + e, .78 + v)) for u, v in q for e in (0, .20)]
        V = [Vector((v.x, v.y + (.03 * i if j else 0), v.z)) for i in range(4) for j, v in enumerate(V[i * 2:i * 2 + 2])]
        F = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(3)]; p.mesh(V + V, [f if s < 0 else f[::-1] for f in F] + [tuple(8 + k for k in (f[::-1] if s < 0 else f)) for f in F], PAINT, '#c09460', wear=0, dirt=0)
        poly(p, [(X + s * .004, y + e, z) for e, z in ([(0, .55), (.2, .57), (.2, .78), (0, .78)] if s > 0 else [(0, .78), (.2, .78), (.2, .57), (0, .55)])], PAINT, '#6f7f70')
        for yy in (-.74 + .82, 1.0 - .16):
            p.box((.03, .15, .035), CR, '#e2e6ea', at=(X + s * .012, yy, .845), bevel=0, dirt=0, wear=0)
        for y0 in (-1.50, 1.45):                            # tyres and hubcaps
            p.lathe([(.335, -.06), (.335, .02), (.30, .05), (.215, .045)], PAINT, '#1c1d20', at=(s * .83, y0, .34), rot=(0, 90 * s, 0), seg=14, wear=0, dirt=.3)
            p.lathe([(.215, .03), (.17, .06), (.07, .075), (1e-3, .08)], CR, '#dfe3e8', at=(s * .83, y0, .34), rot=(0, 90 * s, 0), seg=10, wear=0, dirt=.3)
        # greenhouse pillars: painted straps over the frosted glass
        for (y0, y1, wd) in ((-.90, -.34, .07), (.12, .16, .07), (1.04, 1.02, .07), (2.22, 2.05, .13)):
            z0, z1 = .87, 1.47; q = [Vector((s * (glassx(z0) + .012), y0 - wd / 2, z0)), Vector((s * (glassx(z0) + .012), y0 + wd / 2, z0)), Vector((s * (glassx(z1) + .012), y1 + wd / 2, z1)), Vector((s * (glassx(z1) + .012), y1 - wd / 2, z1))]
            b = [v - Vector((s * .03, 0, 0)) for v in q]; k = [(0, 1, 2, 3), (0, 3, 7, 4), (1, 5, 6, 2)]; p.mesh(q + b, k if s > 0 else [f[::-1] for f in k], PAINT, GR, wear=0, dirt=0)
        strokes(p, [[(-.93 * s, 0), (2.26 * s, 0)]], (s * .796, 0, .905), N, .028, CR, '#e2e6ea', off=.004, dirt=0)
        # somebody small drew in the frost
        nn = Vector((1, 0, .197)).normalized(); nn = Vector((s * nn.x, 0, nn.z)); c0 = Vector((s * (glassx(1.17) + .002), .60 if s > 0 else 1.58, 1.17)); ink = '#1d3442'
        L = [[(math.cos(t) * .20, math.sin(t) * .185) for t in np.linspace(.1, 2 * math.pi + .22, 13)], [(-.10, -.10), (-.03, -.045), (.045, -.05), (.10, -.105)], [(-.13, .10), (-.03, .055)], [(.13, .105), (.03, .055)], [(-.07, .035), (-.065, -.005)], [(.07, .035), (.068, -.005)]]
        if s < 0:
            L[1] = [(-.09, -.05), (0, -.065), (.09, -.045)]; L.append([(-.01, -.07), (-.005, -.13), (.035, -.13), (.04, -.065)])
        strokes(p, L, c0, nn, .034, PAINT, ink, off=.008, jit=.006)
        strokes(p, [[(-.05, .0), (-.045, -.10)], [(.06, .0), (.055, -.16)]], c0 + Vector((0, 0, -.17)), nn, .013, PAINT, ink, off=.008)      # it ran a little
        p.box((.07, .13, .10), PAINT, GR, at=(s * .87, -.80, .96), bevel=.02, dirt=0)
    # nose
    F = -2.375
    p.box((1.06, .05, .20), PAINT, '#17191b', at=(0, F, .66), bevel=0, dirt=0)
    for z in (.60, .66, .72):
        p.box((1.04, .05, .022), CR, '#e0e4e8', at=(0, F - .012, z), bevel=0, dirt=0, wear=0)
    for s in (-1, 1):
        p.box((.30, .06, .20), CR, '#d5dade', at=(s * .70, F, .66), bevel=.02, dirt=0, wear=0); p.box((.25, .04, .15), 'srfw_glass_frost', '#d8ecf6', at=(s * .70, F - .02, .66), bevel=0, dirt=0)
        p.box((.10, .05, .34), PAINT, '#a22a22', at=(s * .78, 2.385, .68), bevel=.015, dirt=0)
        # A pillars and wiper line
    p.box((1.44, .03, .04), PAINT, '#15171a', at=(0, -.90, .925), bevel=0, dirt=0)
    p.box((.50, .02, .13), PAINT, '#e9e2c8', at=(0, 2.395, .64), bevel=0, dirt=0); p.box((1.0, .03, .03), CR, '#dfe3e8', at=(0, 2.392, .82), bevel=0, dirt=0, wear=0)
    p.tube([(-.82, -1.02, .88), (-.80, -.98, 1.10), (-.84, -.90, 1.30), (-.74, -.84, 1.42)], [.006, .006, .005, .004], CR, '#cfd4d9', seg=4, dirt=0, wear=0)     # the aerial, after a disagreement
    top = [a['roof'], a['rack']]
    for y in (-.05, .85, 1.75):
        top.append(p.box((1.12, .05, .025), PAINT, '#26282b', at=(0, y, 1.585), bevel=0, dirt=0))
    p.snow_cap(top, depth=.205, overhang=.45, tris=440)
    p.snow_cap([a['body']], under=[a['core'], a['roof']], depth=.17, overhang=.35, zmin=.7, tris=430)
    p.snow_cap([a['bumpf'], a['bumpr']], under=[a['body']], depth=.05, tris=70)
    g = p.box((1.78, 4.72, 1.0), PAINT, GR, at=(0, 0, .3)); p.snow_drift(g, height=.33, reach=.42, wind=(.3, -.2), tris=250); p.drop(g)
    p.finish(ao_reach=.8, dirt_height=.5)


# ================================================================= mailbox and bins
def mc_mailbox_bins():
    p = Prop('mc_mailbox_bins', kind='prop', seed=5); a = p.sculta(); PL = 'srf_plastic'; p.drop(a.pop('wheels'))      # snowed in
    p.tess(a['pillar'], .3); p.paint(a['pillar'], top='#a8563f', bottom='#7a3a2c', wear=.4, dirt=.6); p.paint(a['cap'], mat='srf_brick', wear=.7)
    for k in ('bing', 'rimg', 'lidg', 'binb', 'rimb', 'lidb'):
        p.paint(a[k], wear=.35, dirt=.6, vary=.1)
    for x, g in ((-.70, 1), (.70, 0)):
        for s in (-1, 1):                                   # front and back: ribs, handle, three chasing arrows
            y = (-.318 if s < 0 else .292)
            for dx in (-.20, .20):
                p.box((.035, .025, .52), PL, '#2a6a42' if g else '#235592', at=(x + dx, y + s * .004, .52), rot=(4.5 if s < 0 else -2.6, 0, 0), bevel=.008, wear=0)
            for k in range(3):
                t = 2.094 * k + 1.571; A = [(.10 * math.cos(t - 1.0) * 1.15, .10 * math.sin(t - 1.0) * 1.15), (.115 * math.cos(t - .25), .115 * math.sin(t - .25)), (.115 * math.cos(t + .3), .115 * math.sin(t + .3))]
                strokes(p, [A], (x, y - (.012 if s < 0 else -.008), .52), (0, s, .07 if s < 0 else .04), .038, PL, '#e9eee6', off=.006)
                q = Vector((A[2][0], A[2][1], 0)); d = (Vector((A[2][0] - A[1][0], A[2][1] - A[1][1], 0))).normalized(); m = Vector((-d.y, d.x, 0)); r, u, nn = frame((0, s, .07 if s < 0 else .04))
                poly(p, [Vector((x, y - (.012 if s < 0 else -.008), .52)) + nn * .007 + r * v.x + u * v.y for v in (q - m * .042, q + d * .055, q + m * .042)], PL, '#e9eee6')
        # what the lids cannot close on
        dx = -.12 if g else .10
        p.box((.36, .30, .20), 'srf_paper', '#b98a56', at=(x + dx, -.20, .93), rot=(-14, 4, 6), bevel=.015, wonky=.022, wear=.6, dirt=0)
        p.box((.05, .302, .202), 'srf_paper', '#e2d2a8', at=(x + dx, -.202, .932), rot=(-14, 4, 6), bevel=0, wear=0, dirt=0)
        p.box((.20, .26, .15), 'srf_paper', '#a87744' if g else '#c5503f', at=(x - dx * 1.5, -.22, .92), rot=(-20, -8, -10), bevel=.012, wonky=.02, wear=.5, dirt=0)
    rib = lambda q, n, c: lin('#f3ead2') if math.sin((q[2] - .8) * 34 + q[0] * 30) > .35 else c
    p.tube([(-.93, -.16, .84), (-.95, -.22, .98), (-.98, -.29, 1.13), (-.985, -.30, 1.17)], .034, 'srf_paper', '#c2302c', seg=9, wear=0, dirt=0, fn=rib)
    # the letterbox: dented door hanging open on a wad of frozen complaints
    MT = 'srf_paper'
    for s in (-1, 1):
        y = s * .34
        p.box((.42, .03, .30), PL, '#33454f', at=(0, y, .98), bevel=.01, wear=.6, dirt=0)
        if s < 0:
            p.box((.34, .03, .20), PL, '#0f1214', at=(0, y - .006, .98), bevel=0, wear=0, dirt=0)
            for k in range(7):
                z = .90 + k * .024; w = p.rnd.uniform(.22, .30)
                p.box((w, .16, .012), MT, p.rnd.choice(['#efe9da', '#d9e4ea', '#e6d3a2', '#e9b9a8']), at=(p.rnd.uniform(-.02, .02), y + .045 - p.rnd.uniform(0, .035), z), rot=(p.rnd.uniform(-9, 9), p.rnd.uniform(-4, 4), p.rnd.uniform(-9, 9)), bevel=0, wear=0, dirt=0)
            d = p.box((.35, .018, .20), PL, '#4d6672', at=(0, -.352, .765), rot=(5, 0, 0), bevel=.006, wear=.9, dirt=0)
            p.tess(d, .12); p.bend(d, lambda v: v + Vector((0, .018 * math.exp(-((v.x - .05) ** 2 + (v.z - .77) ** 2) / .004), 0)))
        else:
            p.box((.34, .02, .035), PL, '#0f1214', at=(0, y + .012, 1.02), bevel=0, wear=0, dirt=0)
        n = (0, s, 0)                                       # the number of the house, both ways
        p.box((.26, .016, .17), PL, '#ece4cf', at=(0, s * .345, 1.19 if s < 0 else .72), bevel=.005, wear=0, dirt=0)
        strokes(p, [[(-.075, .03), (-.05, .055), (-.05, -.055)], [(.055, -.055), (.055, .055), (.0, -.02), (.075, -.02)]], (0, s * .354, 1.19 if s < 0 else .72), n, .018, PL, '#22282c')
    p.tube([(.25, -.352, .90), (.25, -.352, 1.17)], .009, PL, '#c33327', seg=5, wear=0, dirt=0); p.box((.012, .012, .012), PL, '#c33327', at=(.25, -.352, .90), bevel=0)
    p.box((.012, .02, .10), PL, '#d23a2c', at=(.25, -.356, 1.19), bevel=0, wear=0); poly(p, [(.25, -.360, 1.12), (.32, -.360, 1.135), (.32, -.360, 1.23), (.25, -.360, 1.24)], PL, '#d8392b')
    p.snow_cap([a['cap']], depth=.095, overhang=.28, tris=200)
    p.snow_cap([a['lidg'], a['lidb']], depth=.115, overhang=.30, tris=520)
    p.snow_lumps([(x, y, z, rx, ry, rz) for x in (-.345, .345) for y, z, rx, ry, rz in ((-.10, .30, .11, .26, .50), (.10, .34, .11, .26, .52))] +
                 [(x, y, .02, .32, .17, .22) for x in (-.8, -.3, .25, .8) for y in (-.27, .26)] + [(x, 0, .04, .16, .34, .26) for x in (-.94, .94)], blend=.08, rough=.02, tris=520)
    p.finish(ao_reach=.6)


# ================================================================= the berm
def mc_kerb_berm():
    p = Prop('mc_kerb_berm', kind='repeat', seed=21); r = p.rnd; h = .042
    G = [np.arange(-1.85, 1.86, h), np.arange(-.72, .73, h), np.arange(-.14, 1.12, h)]
    X, Y, Z = np.meshgrid(*G, indexing='ij'); D = np.full(X.shape, 9.0)
    def add(c, half, rot, rad, k):
        nonlocal D
        M = Euler([math.radians(t) for t in rot]).to_matrix().transposed(); q = [M[i][0] * (X - c[0]) + M[i][1] * (Y - c[1]) + M[i][2] * (Z - c[2]) for i in range(3)]
        e = [np.abs(q[i]) - (half[i] - rad) for i in range(3)]
        d = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in e)) + np.minimum(np.maximum(np.maximum(e[0], e[1]), e[2]), 0) - rad
        t = np.clip(.5 + .5 * (D - d) / k, 0, 1); D = D + (d - D) * t - k * t * (1 - t)
    add((0, 0, .42), (1.54, .43, .50), (0, 0, 0), .14, .01)
    for i in range(20):                                     # slabs the blade broke and stacked, leaning every way
        s = -1 if i % 2 else 1; x = -1.36 + 2.72 * (i // 2 + r.uniform(.2, .8)) / 10; z = r.uniform(.16, .72)
        add((x, s * r.uniform(.33, .39), z), (r.uniform(.14, .25), r.uniform(.08, .13), r.uniform(.12, .22)), (r.uniform(-24, 24), r.uniform(-38, 38), r.uniform(-22, 22)), .03, .012)
    for s in (-1, 1):
        for z in (.25, .62): add((s * 1.46, r.uniform(-.2, .2), z), (.13, .22, .18), (r.uniform(-20, 20), r.uniform(-15, 15), r.uniform(-25, 25)), .03, .012)
    for i in range(7):                                      # and the soft new snow on top
        add((-1.32 + i * .44, r.uniform(-.06, .06), .85 + r.uniform(-.02, .025)), (.34, .36, .12), (r.uniform(-4, 4), r.uniform(-5, 5), 0), .11, .10)
    d = ((np.abs(X / 1.70) ** 4 + np.abs(Y / .60) ** 4) ** .25 - 1) * .55 + np.maximum(Z, 0) * 1.05; t = np.clip(.5 + .5 * (D - d) / .07, 0, 1); D = D + (d - D) * t - .07 * t * (1 - t)
    for i, j, k in np.argwhere(np.abs(D) < .12):
        q = (X[i, j, k], Y[i, j, k], Z[i, j, k]); D[i, j, k] -= .012 * nz(q, 7, 3) + .015 * nz(q, 3, 8)
    P, Q, N = kit._nets(kit._blur(-D / h, .45), (G[0][0], G[1][0], G[2][0]), h)
    ob = p._snow_obj(P, Q, N, P[:, 2] < -.07, 1010, .08, SNOW)
    grit, slush, blue = lin('#6f5f50'), lin('#a8a29c'), lin('#7fa9d8')
    def dirty(q, n, c):
        w = nz(q, 2.2, 5) * .16 + nz(q, 6, 1) * .10
        k = float(sm(.42, .05, q[2] + w)) * .80; g = float(sm(.22, .62, nz((q[0] * 2.2, q[1] * 2.2, q[2] * 6), 1.6, 7) + .25 * (q[2] < .55))) * float(sm(.86, .5, q[2])) * .55
        b = float(sm(.74, .34, c[1])) * .6 * (q[2] > .15)
        c = c * (1 - b) + blue * b * .8; c = c * (1 - g) + slush * g * .8; return c * (1 - k) + (grit if nz(q, 9, 2) > -.1 else slush) * k * (.45 + .6 * c[1])
    p.paint(ob, fn=dirty)
    PL = 'srf_plastic'                                      # a cone that lost, and Tuesday's paper
    w = lambda q, n, c: lin('#eee9e0') if .165 < (Vector(q) - foot).dot(axis) < .275 else c
    foot = Vector((.62, -.43, .47)); axis = Euler((math.radians(14), math.radians(64), 0)).to_matrix() @ Vector((0, 0, 1))
    p.lathe([(.17, 0), (.118, .155), (.114, .17), (.082, .27), (.079, .285), (.03, .43), (1e-3, .44)], PL, '#ee5a1c', at=(.62, -.43, .47), rot=(14, 64, 0), seg=10, wear=0, dirt=.5, fn=w)
    b = p.box((.36, .36, .035), PL, '#c9480f', at=(.61, -.43, .465), rot=(14, 64, 0), bevel=0, wear=0)
    p.cyl(.042, .34, PL, '#efe9d8', at=(-.70, .53, .60), rot=(48, 34, 0), seg=8, bevel=0, wear=0, fn=lambda q, n, c: lin('#5a5a5c') if math.sin(q[2] * 95) > .55 else c)
    p.finish(ao_reach=.45)


# ================================================================= the hoop
def mc_hoop():
    p = Prop('mc_hoop', kind='prop', seed=13); a = p.sculta(); IC = 'srfw_ice'
    p.paint(a['base'], top='#3a3f49', wear=.6, dirt=.5); p.paint(a['pole'], fn=rusty(1), wear=.3); p.tess(a['board'], .3); p.paint(a['frame'], fn=rusty(1.3)); p.paint(a['plate'], fn=rusty(1), wear=.7)
    p.paint(a['board'], wear=.4, vary=.14, dirt=0, bottom='#cfc6b2')
    # padding, once royal blue, split along the seams with the foam coming out
    pr = [(.066, .44)]
    for i in range(4):
        z = .46 + i * .42; pr += [(.082, z), (.096, z + .09), (.097, z + .30), (.082, z + .40)]
    p.lathe(pr + [(.066, 2.15)], PAINT, '#5b7fa6', seg=11, wobble=.05, wear=0, dirt=.6, top='#8ba6bd', vary=.15, smooth=60)
    for z, L, t in ((.62, .26, -1.3), (1.42, .30, -2.0), (1.10, .16, .6)):
        o = Vector((math.cos(t), math.sin(t), 0)); side = Vector((-o.y, o.x, 0)); q = o * .099 + Vector((0, 0, z))
        poly(p, [q - Vector((0, 0, L / 2)), q + side * .024 + o * .002, q + Vector((0, 0, L / 2)), q - side * .020 + o * .002], PAINT, '#e8d3a0')
    # two bent arms each side
    for s in (-1, 1):
        for z0, z1 in ((3.12, 3.42), (2.62, 2.90)):
            p.tube([(s * .05, 0, z0), (s * .10, -.22, z0 + .02), (s * .16, -.52, z1 - .05), (s * .20, -.77, z1)], .022, PAINT, '#454a53', seg=6, wear=0, fn=rusty(1.1))
    p.tube([(-.13, 0, 2.62), (.13, 0, 2.62)], .02, PAINT, '#454a53', seg=6, wear=0); p.tube([(-.13, 0, 3.12), (.13, 0, 3.12)], .02, PAINT, '#454a53', seg=6, wear=0)
    # board: sun-bleached square, border, a crack from somebody's better days
    n = (0, -1, 0); o = (0, -.885, 3.175)
    strokes(p, [[(-.61, -.385), (.61, -.385), (.61, .385), (-.61, .385), (-.61, -.40)]], o, n, .035, PAINT, '#c9826a')
    strokes(p, [[(-.24, -.17), (-.24, .21), (.24, .21), (.24, -.17), (-.26, -.17)]], o, n, .040, PAINT, '#c4705a')
    strokes(p, [[(.63, .10), (.50, .13), (.42, .06), (.33, .10), (.20, -.02)], [(.42, .06), (.38, -.10), (.43, -.20)], [(.50, .13), (.47, .25)]], o, n, .012, PAINT, '#4a4038', off=.007)
    # ring
    c = Vector((0, -1.195, 2.95)); R = .228
    p.tube([c + Vector((math.cos(t) * R, math.sin(t) * R, 0)) for t in np.linspace(0, 2 * math.pi, 19)], .017, PAINT, '#e8611a', seg=6, caps=False, wear=0, dirt=0, fn=rusty(.6))
    for s in (-1, 1):
        p.tube([(s * .10, -.92, 2.88), (s * .13, -1.02, 2.945)], .013, PAINT, '#d35516', seg=5, wear=0, dirt=0)
    # the net froze mid-swish, leaning with the wind
    rr = lambda k: (R * 1.0, R * .80, R * .62, R * .56)[k]; ofs = [Vector((.0, 0, -.015)), Vector((.03, .0, -.16)), Vector((.075, -.01, -.30)), Vector((.13, -.02, -.41))]
    at = lambda k, j: c + ofs[k] + Vector((math.cos(j * 2 * math.pi / 20) * rr(k), math.sin(j * 2 * math.pi / 20) * rr(k), 0))
    for j in range(0, 20, 2):
        for d in (-1, 1):
            p.tube([at(k, j + d * (k % 2)) for k in range(4)], .0085, IC, '#eef5f8', seg=3, caps=False, wear=0, dirt=0)
    for j in range(0, 20, 3):
        q = at(3, j); L = p.rnd.uniform(.08, .20); p.tube([q + Vector((0, 0, .03)), q - Vector((-.02, 0, L))], [.015, .001], IC, '#c9e6f4', seg=4, caps=False, wear=0, dirt=0)
    p.icicles((-.6, -.86, 2.76), (.6, -.86, 2.76), n=8, length=.26, r=.02, seg=4)
    # one scoop, one cherry
    p.snow_lumps([(0, c.y, 3.00, .205, .205, .13), (.012, c.y, 3.14, .165, .165, .13), (-.01, c.y + .01, 3.25, .085, .085, .07)], blend=.05, rough=.012, floor=2.92, tris=330)
    p.blob(.042, PAINT, '#c4202a', at=(-.012, c.y + .005, 3.345), sub=2, amp=0, wear=0, dirt=0); p.tube([(-.012, c.y, 3.38), (.0, c.y, 3.42), (.03, c.y, 3.45)], .005, PAINT, '#3f5a2c', seg=4, wear=0)
    p.snow_cap([a['board'], a['frame']], depth=.075, overhang=.4, tris=230, zmin=3.4, res=1.2)
    p.snow_cap([a['base']], under=[a['pole']], depth=.08, tris=220)
    p.snow_drift(a['base'], height=.17, reach=.42, lumpy=.2, tris=290)
    p.finish(ao_reach=.6, off_centre=True)


# ================================================================= the bear
def mc_inflatable_bear():
    p = Prop('mc_inflatable_bear', kind='hero', seed=3)
    T, T2, G = 'team_puffer', 'team2_puffer', 'glow_ffb35c'; FUR, PALE, INK = '#8f8f8f', '#ededed', '#1c1c1c'
    gore = lambda a, n: 1 - .05 * math.exp(-(min((a * n / (2 * math.pi)) % 1, 1 - (a * n / (2 * math.pi)) % 1) / .11) ** 2)       # pinched where the panels are sewn
    def spun(prof, n, mat, color, at=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), sub=6, phase=0, **kw):
        """Nylon panels: n gores round the axis, and little pleats beside every ring marked with a third value."""
        seg = n * sub; V, F = [], []
        for q in prof:
            r, z, pl = (*q, 0)[:3]
            for k in range(seg):
                t = 2 * math.pi * k / seg + phase; e = r * gore(t - phase, n) * (1 + pl * (.022 if k % 2 else -.014)); V.append((math.cos(t) * e * scale[0], math.sin(t) * e * scale[1], z * scale[2]))
        m = len(prof)
        for i in range(m - 1):
            for k in range(seg):
                k2 = (k + 1) % seg; F.append((i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k))
        F += [tuple(range(seg))[::-1], tuple((m - 1) * seg + k for k in range(seg))]
        for k, v in dict(wear=0, dirt=.15, vary=.05, smooth=75).items(): kw.setdefault(k, v)
        return p.place(p.mesh(V, F, mat, color, **kw), at, rot)
    ball = lambda m, k=0: [(math.sin(t), -math.cos(t), 0) for t in np.linspace(.16, math.pi - .16, m)]
    # --- body: trousers of fur below, jumper above
    fur = [(.74, .0), (.88, .05), (.955, .16), (.965, .30), (.93, .40, 1), (.895, .45)]
    jum = [(.90, .43), (.945, .47, 1), (.945, .53, 1), (.915, .56, 1), (.950, .62), (.965, .72), (.915, .87), (.82, 1.04), (.76, 1.23), (.69, 1.40), (.60, 1.54, 1), (.52, 1.64)]
    spun(fur, 10, T2, FUR, sub=4, bottom='#6a6a6a')
    def rib(q, n, c):
        a = math.atan2(q[1], q[0])
        if q[2] < .56: return c * (.34 + .66 * (math.sin(a * 30 + .4) > 0))
        return c
    spun(jum, 10, T, '#ffffff', sub=6, fn=rib)
    def onbody(a, z, off):
        pr = [(q[1], q[0]) for q in jum]; r = float(np.interp(z, [q[0] for q in pr], [q[1] for q in pr])) * gore(a, 10) + off; return Vector((math.cos(a) * r, math.sin(a) * r, z))
    # the pattern lets the light out: diamonds cut in the knit, zigzag rows above and below
    V, F, V2, F2 = [], [], [], []
    n = 30
    for k in range(n):
        a = 2 * math.pi * (k + .5) / n; w, hh = .070, .085; L, M = ((V, F) if k % 2 == 0 else (V2, F2)); b = len(L); s = 1 if k % 2 == 0 else .62
        L += [onbody(a, .72, .016), onbody(a - w * s, .72, .010), onbody(a, .72 - hh * s, .010), onbody(a + w * s, .72, .010), onbody(a, .72 + hh * s, .010)]
        M += [(b, b + 1, b + 2), (b, b + 2, b + 3), (b, b + 3, b + 4), (b, b + 4, b + 1)]
    p.mesh(V, F, G, '#ffffff'); p.mesh(V2, F2, T2, '#ffffff', wear=0, dirt=0)
    for z0, sg in ((.60, 1), (.84, -1)):
        V, F = [], []
        for k in range(60):
            a = 2 * math.pi * k / 60; zz = z0 + sg * (.030 if k % 2 else -.030); V += [onbody(a, zz - .015, .012), onbody(a, zz + .015, .012)]
        for k in range(60):
            j = (k + 1) % 60; F.append((k * 2, j * 2, j * 2 + 1, k * 2 + 1))
        p.mesh(V, F, T2, '#ffffff', wear=0, dirt=0)
    # --- fat tubes for limbs, ringed like sausages
    def limb(pts, rr, mat, color, seg=12, m=13, rings=3, fn=None):
        pts = [Vector(q) for q in pts]; out, rad = [], []
        for i in range(m):
            t = i / (m - 1) * (len(pts) - 1); k = min(int(t), len(pts) - 2); f = t - k; P0, P1, P2, P3 = pts[max(k - 1, 0)], pts[k], pts[k + 1], pts[min(k + 2, len(pts) - 1)]
            out.append(.5 * ((2 * P1) + (P2 - P0) * f + (2 * P0 - 5 * P1 + 4 * P2 - P3) * f * f + (3 * P1 - P0 - 3 * P2 + P3) * f ** 3))
            u = i / (m - 1); rad.append(float(np.interp(t, range(len(rr)), rr)) * (.90 + .10 * abs(math.sin(u * math.pi * rings)) ** .5))
        return p.tube(out, rad, mat, color, seg=seg, wear=0, dirt=0, vary=.04, smooth=80, fn=fn)
    for s in (-1, 1):
        limb([(s * .56, .10, 1.42), (s * .74, -.06, 1.26), (s * .765, -.34, 1.02), (s * .56, -.61, .95), (s * .37, -.72, .985)], [.17, .225, .225, .195, .17], T, '#ffffff')
        limb([(s * .40, -.715, .980), (s * .355, -.735, .990)], [.175, .185], T, '#8d8d8d', m=4, rings=1)                                                        # cuff
        spun(ball(8), 6, T2, FUR, at=(s * .265, -.765, 1.0), scale=(.165, .150, .160), sub=3)
        for j in range(3):
            p.blob(.05, T2, FUR, at=(s * .165, -.885, 1.055 - .065 * j), scale=(1.15, .9, .75), sub=1, amp=0, wear=0, dirt=0)
        # feet: soles towards you, pads and all
        spun(ball(9), 8, T2, FUR, at=(s * .455, -.60, .315), scale=(.305, .305, .315), rot=(90, 0, s * 10), sub=3, bottom='#707070')
        o = Vector((s * .49, -.895, .285)); p.blob(.13, T2, '#d8d8d8', at=o, scale=(1.05, .30, .92), sub=2, amp=0, wear=0, dirt=0, rot=(0, 0, s * 10))
        for dx, dz in ((-.125, .15), (0, .205), (.125, .15)):
            p.blob(.047, T2, '#d8d8d8', at=o + Vector((dx, .035 + .05 * abs(dx) - dz * -.07, dz)), scale=(1, .6, 1), sub=1, amp=0, wear=0, dirt=0)
    spun(ball(7), 6, T2, FUR, at=(0, .93, .40), scale=(.15, .13, .15), sub=2)
    # --- head: wide, heavy, pleased with itself
    H = Vector((0, 0, 2.035)); hs = (.70, .635, .455)
    spun([(math.sin(t) ** .86, -math.cos(t), 1 if i in (5, 7) else 0) for i, t in enumerate(np.linspace(.15, math.pi - .15, 13))], 8, T2, FUR, at=H, scale=hs, sub=6, phase=math.pi / 8, top='#a2a2a2')
    def face(x, z, off=0.0):
        u, w = x / hs[0], (z - H.z) / hs[2]; return Vector((x, -hs[1] * math.sqrt(max(.02, 1 - min(1, abs(u) ** 2.2 + abs(w) ** 2.3))) - off, z))
    for s in (-1, 1):
        spun(ball(8), 6, T2, FUR, at=(s * .50, .02, 2.395), scale=(.170, .11, .155), sub=3, rot=(0, s * 18, 0)); p.lathe([(.104, -.04), (.098, .0), (.07, .026), (1e-3, .036)], T2, '#e0e0e0', at=(s * .505, -.078, 2.392), rot=(90, 0, 0), seg=12, wear=0, dirt=0, smooth=80)
        spun(ball(8), 6, T2, '#a4a4a4', at=(s * .40, -.42, 1.905), scale=(.225, .185, .195), sub=3)                                                         # cheeks
        # half-shut eyes, looking down at you
        e = face(s * .215, 2.135, -.02)
        p.blob(.110, SNOW, '#ffffff', at=e, scale=(.96, .46, .98), sub=2, amp=0, wear=0, dirt=0); p.blob(.062, T2, INK, at=e + Vector((-.018, -.036, -.022)), scale=(.95, .40, 1.05), sub=2, amp=0, wear=0, dirt=0)
        p.blob(.018, SNOW, '#ffffff', at=e + Vector((-.034, -.064, .000)), sub=0, smooth=80, amp=0, wear=0, dirt=0)
        lid = [(1e-3, .118), (.06, .102), (.098, .066), (.118, .02), (.121, -.004), (.108, -.012)][::-1]
        p.lathe(lid, T2, '#7a7a7a', at=e + Vector((0, -.003, .012 + (.012 if s > 0 else 0))), rot=(0, s * -7, 0), seg=16, wear=0, dirt=0, smooth=80).data.transform(Matrix.Translation(e) @ Matrix.Diagonal((1, .52, 1, 1)) @ Matrix.Translation(-e))
        up = .055 if s > 0 else 0                            # one eyebrow knows something
        b = [face(s * x, z + up, .010) for x, z in ((.09, 2.250), (.14, 2.284 + up * .3), (.20, 2.302 + up * .5), (.27, 2.292 + up * .3), (.33, 2.256))]; p.tube(b, [.014, .030, .036, .028, .012], T2, '#3a3a3a', seg=7, wear=0, dirt=0)
    spun(ball(11), 6, T2, PALE, at=(0, -.575, 1.935), scale=(.275, .185, .185), sub=4)                                                                       # muzzle
    p.blob(.085, T2, INK, at=(0, -.745, 2.035), scale=(1.15, .62, .72), sub=2, amp=0, wear=0, dirt=0); p.blob(.02, SNOW, '#ffffff', at=(-.03, -.797, 2.062), scale=(1.4, .5, .7), sub=0, smooth=80, amp=0, wear=0, dirt=0)
    mz = lambda x, z: Vector((x, -.575 - .185 * math.sqrt(max(.03, 1 - (x / .275) ** 2 - ((z - 1.935) / .185) ** 2)) - .004, z))
    p.tube([mz(0, 1.985), mz(0, 1.90)], .011, T2, INK, seg=5, wear=0, dirt=0)
    p.tube([mz(x, z) for x, z in ((-.13, 1.885), (-.07, 1.865), (0, 1.885), (.09, 1.868), (.17, 1.915), (.215, 1.985))], [.008, .013, .013, .013, .013, .008], T2, INK, seg=6, wear=0, dirt=0)
    # --- scarf
    st = lambda q, n, c: c * (.05 if math.sin(math.atan2(q[1], q[0]) * 6) > .3 else 1)
    rr = [Vector((math.cos(t) * .565, math.sin(t) * .545 - .02, 1.605 + .025 * math.sin(t * 2 + 1))) for t in np.linspace(-1.2, 2 * math.pi - 1.0, 37)]
    p.tube(rr, [.110 + .010 * math.sin(i * 1.3) for i in range(36)] + [.10], T2, '#ffffff', seg=7, caps=True, wear=0, dirt=0, smooth=80, fn=st)
    st2 = lambda q, n, c: c * (.05 if math.sin(q[2] * 34) > .3 else 1)
    limb([(.30, -.50, 1.60), (.36, -.64, 1.46), (.38, -.735, 1.29), (.40, -.80, 1.21)], [.075, .095, .10, .105], T2, '#ffffff', seg=10, m=14, rings=2, fn=st2)
    # --- the mug, with inflatable steam
    mug = Vector((0, -.80, .84)); hoop = lambda q, n, c: lin('#ffffff') if .90 < q[2] < 1.14 else c
    p.lathe([(1e-3, 0), (.125, .0), (.155, .025), (.160, .30), (.170, .325), (.158, .345), (.138, .335), (.130, .30), (1e-3, .295)], T, '#ffffff', at=mug, seg=16, wear=0, dirt=0, smooth=60)
    heart = [(0, -.07), (.05, -.02), (.068, .025), (.045, .055), (.018, .05), (0, .028), (-.018, .05), (-.045, .055), (-.068, .025), (-.05, -.02)]
    poly(p, [mug + Vector((x, -math.sqrt(.162 ** 2 - x * x) - .004, .16 + z)) for x, z in heart], T2, '#ffffff')
    p.tube([mug + Vector((.05 * math.sin(k * 1.15), .01 * k, .30 + k * .052)) for k in range(8)], [.075, .085, .066, .074, .056, .060, .036, .008], SNOW, '#ffffff', seg=9, wear=0, dirt=0, smooth=80)
    # --- valve, ropes, pegs
    p.lathe([(.05, 0), (.05, .012), (.026, .016), (.026, .05), (1e-3, .052)], T2, '#e8e8e8', at=(.42, .865, .30), rot=(-90, 0, -24), seg=9, wear=0, dirt=0)
    for s in (-1, 1):
        k = Vector((s * .915, .22, .50)); g = Vector((s * 1.13, .34, .06)); p.tube([k, (k + g) / 2 + Vector((0, 0, -.02)), g], .010, T2, '#cfcfcf', seg=5, wear=0, dirt=0); p.blob(.035, T2, '#777777', at=k, sub=0, amp=0, wear=0)
        p.tube([g + Vector((s * .03, .02, -.12)), g + Vector((-s * .01, 0, .07))], .016, T2, '#3a3a3a', seg=6, wear=0, dirt=0)
    # --- snow: a hat it did not ask for, epaulettes, toes
    hard = [o for o in p.parts]; top = [o for o in hard if min(v.co.z for v in o.data.vertices) > 1.55 and o['mat'] == T2]
    p.snow_cap(top, depth=.075, overhang=.15, angle=42, zmin=2.28, tris=560)
    p.snow_cap([o for o in hard if o['mat'] == T], under=top, depth=.055, overhang=.15, angle=50, zmin=1.0, tris=600)
    g = p.cyl(.93, .8, T, '#ffffff', at=(0, 0, .3), seg=24); p.snow_drift(g, height=.20, reach=.42, tris=330); p.drop(g)
    p.finish(ao_reach=.8, dirt_height=.3)


# ================================================================= houses
class House:
    """Clapboard walls, lit windows, bulbs. A wall is given by a corner, its normal and a width; u runs right, z up, as seen from outside."""
    def __init__(self, p, glow):
        self.p, self.glow = p, glow

    def wall(self, at, n, w, z0, z1, color, row=.24, gable=None, step=1.5):
        """gable: function z -> (u0, u1) above the square part."""
        r, _u, nn = frame(n); at = Vector((at[0], at[1], 0)); V, F, T = [], [], []
        z = z0
        while z < z1 - .02:
            t = min(z + row, z1); a, b = (gable or (lambda q: (0, w)))(z), (gable or (lambda q: (0, w)))(t); a = (max(0, a[0]), min(w, a[1])); b = (max(0, b[0]), min(w, b[1]))
            if a[1] - a[0] < .05: break
            m = max(1, int(round((a[1] - a[0]) / step))); k = len(V); tone = 1 + self.p.rnd.uniform(-.07, .07)
            for i in range(m + 1):
                f = i / m; V += [at + r * (a[0] + (a[1] - a[0]) * f) + nn * .05 + Vector((0, 0, z)), at + r * (b[0] + (b[1] - b[0]) * f) + nn * .012 + Vector((0, 0, t))]; T += [(tone,) * 3, (tone * .72,) * 3]
            F += [(k + i * 2, k + i * 2 + 2, k + i * 2 + 3, k + i * 2 + 1) for i in range(m)]
            k = len(V); V += [at + r * a[0] + Vector((0, 0, z)), at + r * a[1] + Vector((0, 0, z)), at + r * a[1] + nn * .05 + Vector((0, 0, z)), at + r * a[0] + nn * .05 + Vector((0, 0, z))]; T += [(.35,) * 3] * 4; F.append((k, k + 1, k + 2, k + 3))
            z = t
        return self.p.mesh(V, F, PAINT, color, tint=T, wear=0, dirt=.5, vary=.05)

    def window(self, at, n, w, h, trim='#efe4cc', curtain='#a2392c', inside=None, bars=(2, 2), sill=True, blind=0, frame_w=.12):
        """at = centre on the wall face. inside: polygons in 0..1 window space, drawn as silhouettes."""
        p = self.p; r, u, nn = frame(n); c = Vector(at); f = lambda x, z, o=0.0: c + r * (x - .5) * w + u * (z - .5) * h + nn * o
        box = [f(0, 0, .055), f(1, 0, .055), f(1, 1, .055), f(0, 1, .055)]
        poly(p, box, self.glow, '#ffffff'); ring(p, box, frame_w, .07, n, PAINT, trim, wear=0, dirt=0)
        for q in inside or []:
            poly(p, [f(x, z, .062) for x, z in q], PAINT, '#3a1f16', ao=0)
        if curtain:
            polys(p, [[f(0, 1, .070), f(0, 0, .070), f(.10, .0, .070), f(.13, .35, .070), f(.30, .80, .070), f(.36, 1, .070)][::1], [f(1, 1, .070), f(.64, 1, .070), f(.70, .80, .070), f(.87, .35, .070), f(.90, 0, .070), f(1, 0, .070)]], PAINT, curtain, ao=0)
        if blind:
            k = int(blind * h / .085)
            polys(p, [[f(.02, 1 - (i + .82) * .085 / h, .068), f(.98, 1 - (i + .82) * .085 / h, .068), f(.98, 1 - i * .085 / h, .074), f(.02, 1 - i * .085 / h, .074)] for i in range(k)], PAINT, '#e8dcc0', ao=0)
        t = .022
        for i in range(1, bars[0]):
            x = i / bars[0]; poly(p, [f(x, 0, .085) - r * t, f(x, 0, .085) + r * t, f(x, 1, .085) + r * t, f(x, 1, .085) - r * t], PAINT, trim)
        for i in range(1, bars[1]):
            z = i / bars[1]; poly(p, [f(0, z, .086) - u * t, f(1, z, .086) - u * t, f(1, z, .086) + u * t, f(0, z, .086) + u * t], PAINT, trim)
        if sill:
            b = c - u * (h / 2 + .13) + nn * .12; s = (w + .40, .24, .09) if abs(nn.y) > .5 else (.24, w + .40, .09)
            self.sills = getattr(self, 'sills', []) + [p.box(s, PAINT, trim, at=b, bevel=0, wear=0, dirt=0)]
        return f

    def roof(self, a, b, c, d, color, t=.16):
        """A roof slope from its four corners (eave left, eave right, ridge right, ridge left, seen from outside), t thick."""
        q = [Vector(v) for v in (a, b, c, d)]; n = (q[1] - q[0]).cross(q[3] - q[0]).normalized(); lo = [v - n * t for v in q]
        o = self.p.mesh(q + lo, [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, 4 + i, 4 + (i + 1) % 4, (i + 1) % 4) for i in range(4)], PAINT, color, wear=0, dirt=0); return o

    def bulbs(self, lines, mats, step=.45, size=1.0, seg=5, wire=True, sag=0.0):
        """Fat bulbs hanging along lines; mats take turns. One mesh per colour."""
        M = {m: ([], []) for m in mats}; k = 0
        for a, b in lines:
            a, b = Vector(a), Vector(b); n = max(1, int((b - a).length / step))
            for i in range(n):
                t = (i + .5) / n; c = a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t) + .03)); V, F = M[mats[k % len(mats)]]; k += 1; o = len(V)
                R = [(.035, 0), (.075, -.07), (.055, -.15)]; ph = self.p.rnd.random() * 6
                for rr, z in R: V += [c + Vector((math.cos(ph + 2 * math.pi * j / seg) * rr, math.sin(ph + 2 * math.pi * j / seg) * rr, z)) * size for j in range(seg)]
                V.append(c + Vector((0, 0, -.20)) * size)
                for q in range(2): F += [(o + q * seg + j, o + (q + 1) * seg + j, o + (q + 1) * seg + (j + 1) % seg, o + q * seg + (j + 1) % seg) for j in range(seg)]
                F += [(o + 2 * seg + j, o + 3 * seg, o + 2 * seg + (j + 1) % seg) for j in range(seg)]
        for m, (V, F) in M.items():
            if V: self.p.mesh(V, F, m, '#ffffff', smooth=80)


LAMP = [[(.18, .0), (.22, .0), (.22, .42), (.18, .42)], [(.08, .42), (.32, .42), (.27, .66), (.13, .66)]]
CHAIR = [[(.40, 0), (.86, 0), (.88, .30), (.80, .34), (.80, .52), (.74, .60), (.54, .60), (.48, .52), (.48, .34), (.38, .30)]]
CAT = [[(.56, 0), (.78, 0), (.80, .16), (.73, .30), (.74, .40), (.70, .45), (.685, .40), (.645, .40), (.63, .45), (.59, .40), (.61, .30), (.55, .16)]]
TREE = [[(.34, 0), (.66, 0), (.60, .04), (.86, .10), (.68, .34), (.78, .36), (.62, .56), (.70, .58), (.50, .90), (.30, .58), (.38, .56), (.22, .36), (.32, .34), (.14, .10), (.40, .04)]]
SHELF = [[(.55, 0), (.95, 0), (.95, .72), (.55, .72)]]


def mc_house_ember():
    p = Prop('mc_house_ember', kind='hero', seed=17); G, R = 'glow_ffb35c', 'glow_ff3a22'; h = House(p, G)
    WALL, CREAM, ROOF, DOOR = '#b4543a', '#f0e3c8', '#4a3b3a', '#2f5146'; F = -4.0
    L, X1, Rr = -8.2, 3.7, 8.2; EV, RG, YB = 5.75, 8.65, 4.4; YM = (F + YB) / 2
    front = (0, -1, 0)
    # --- main block, front and both gables
    h.wall((L, F), front, X1 - L, 0, EV, WALL); w = YB - F
    slope = (RG - EV) / (w / 2); gab = lambda z: (0, w) if z <= EV else ((z - EV) / slope, w - (z - EV) / slope)
    h.wall((L, YB), (-1, 0, 0), w, 0, RG, WALL, gable=gab, step=2.2); h.wall((X1, F), (1, 0, 0), w, 2.4, RG, WALL, gable=gab, step=2.2)
    ov = .5; z = EV - ov * slope
    roofs = [h.roof((L - .45, F - ov, z), (X1 + .45, F - ov, z), (X1 + .45, YM, RG), (L - .45, YM, RG), ROOF), h.roof((X1 + .45, YB + .2, EV - .2 * slope), (L - .45, YB + .2, EV - .2 * slope), (L - .45, YM, RG), (X1 + .45, YM, RG), ROOF)]
    # --- cross gable over the banner
    GX, GW, GF = -.35, 3.3, F - .35; g0, g1 = GX - GW / 2, GX + GW / 2; sg = 1.05; GR = EV + GW / 2 * sg
    h.wall((g0, GF), front, GW, 3.1, GR, WALL, gable=lambda z: (0, GW) if z <= EV else ((z - EV) / sg, GW - (z - EV) / sg))
    for x, n in ((g0, -1), (g1, 1)):
        p.box((.05, .4, EV - 3.1), PAINT, WALL, at=(x, F - .16, (EV + 3.1) / 2), bevel=0, wear=0)
    yb = F + (GR - EV) / slope + .2; o = .38
    roofs += [h.roof((g0 - o, yb, EV - o * sg), (g0 - o, GF - .4, EV - o * sg), (GX, GF - .4, GR), (GX, yb, GR), ROOF), h.roof((g1 + o, GF - .4, EV - o * sg), (g1 + o, yb, EV - o * sg), (GX, yb, GR), (GX, GF - .4, GR), ROOF)]
    # --- garage wing
    GY = F - .55; gx = (X1 + Rr) / 2; gw = Rr - X1; ge = 3.0; gs = .92; gr = ge + gw / 2 * gs
    h.wall((X1, GY), front, gw, 0, gr, WALL, gable=lambda z: (0, gw) if z <= ge else ((z - ge) / gs, gw - (z - ge) / gs)); h.wall((Rr, GY), (1, 0, 0), 3.6 - GY, 0, ge, WALL, step=2.2)
    roofs += [h.roof((X1 - .4, 3.8, ge - .4 * gs), (X1 - .4, GY - .45, ge - .4 * gs), (gx, GY - .45, gr), (gx, 3.8, gr), ROOF), h.roof((Rr + .4, GY - .45, ge - .4 * gs), (Rr + .4, 3.8, ge - .4 * gs), (gx, 3.8, gr), (gx, GY - .45, gr), ROOF)]
    # trim: corner boards, fascias, bands
    for x, y, z0, z1 in ((L, F, 0, EV), (X1 - .06, GY, 0, ge), (Rr, GY, 0, ge), (g0, GF, 3.2, EV), (g1, GF, 3.2, EV)):
        p.box((.20, .20, z1 - z0), PAINT, CREAM, at=(x, y - .02, (z0 + z1) / 2), bevel=0, wear=0)
    def fascia(a, b, d=.26):
        a, b = Vector(a), Vector(b); n = Vector((0, -1, 0)) if abs(a.y - b.y) < .01 else Vector((1 if a.x > 0 else -1, 0, 0)); u = Vector((0, 0, d))
        q = [a - u, b - u, b, a]; r_, _u, _n = frame(n); q = q if (b - a).dot(r_) > 0 else [b - u, a - u, a, b]
        poly(p, [v + n * .012 for v in q], PAINT, CREAM)
    fascia((L - .45, F - ov, z), (X1 + .45, F - ov, z)); fascia((g0 - o, GF - .4, EV - o * sg), (GX, GF - .4, GR)); fascia((GX, GF - .4, GR), (g1 + o, GF - .4, EV - o * sg))
    fascia((X1 - .4, GY - .45, ge - .4 * gs), (gx, GY - .45, gr)); fascia((gx, GY - .45, gr), (Rr + .4, GY - .45, ge - .4 * gs))
    for x in (L - .45, X1 + .45):
        fascia((x, F - ov, z), (x, YM, RG)); fascia((x, YM, RG), (x, YB + .2, EV - .2 * slope))
    # --- windows, all lit
    A = [(.10, 0), (.10, .5)]
    h.window((-6.45, F, 4.45), front, 1.7, 1.45, inside=LAMP + CAT); h.window((GX, GF, 4.95), front, 1.7, 1.5, inside=TREE); h.window((2.35, F, 4.45), front, 1.3, 1.45, inside=SHELF)
    h.window((GX, GF, 6.62), front, .5, .5, curtain=None, bars=(1, 1), frame_w=.09, sill=False)
    h.window((-6.0, F, 1.85), front, 2.6, 1.75, inside=LAMP + CHAIR, bars=(3, 2)); h.window((1.75, F, 1.85), front, 2.2, 1.75, inside=TREE + SHELF, bars=(3, 2))
    h.window((L, .2, 1.85), (-1, 0, 0), 1.5, 1.6, inside=CHAIR); h.window((L, -.2, 4.5), (-1, 0, 0), 1.4, 1.4, inside=LAMP); h.window((L, .2, 6.9), (-1, 0, 0), .9, .9, curtain=None, sill=False)
    h.window((Rr, -1.0, 1.75), (1, 0, 0), 1.4, 1.2, inside=SHELF); h.window((X1, .2, 6.6), (1, 0, 0), .9, .9, curtain=None, sill=False)
    # front door with a wreath
    dx = GX - 1.2; p.box((1.15, .10, 2.2), PAINT, DOOR, at=(dx, F - .05, 1.55), bevel=.02, wear=0); ring(p, [(dx - .57, F - .06, .45), (dx + .57, F - .06, .45), (dx + .57, F - .06, 2.68), (dx - .57, F - .06, 2.68)], .14, .08, front, PAINT, CREAM, wear=0, dirt=0)
    poly(p, [(dx - .36, F - .105, 2.12), (dx + .36, F - .105, 2.12), (dx + .36, F - .105, 2.48), (dx - .36, F - .105, 2.48)], G, '#ffffff')
    p.tube([(dx + math.cos(t) * .26, F - .15, 1.62 + math.sin(t) * .26) for t in np.linspace(0, 2 * math.pi, 11)], .07, PAINT, '#3d6b3c', seg=5, caps=False, wear=0, dirt=0); p.blob(.08, PAINT, '#d23a2c', at=(dx, F - .2, 1.36), sub=1, amp=0, wear=0, dirt=0)
    # --- porch: deck, posts, roof
    P0, P1, PY = -7.9, 3.2, F - 1.9; p.box((P1 - P0, 1.9, .5), PAINT, '#8c5a44', at=((P0 + P1) / 2, F - .95, .22), bevel=0, wear=0)
    porch = h.roof((P0 - .3, PY - .3, 2.82), (P1 + .25, PY - .3, 2.82), (P1 + .25, F, 3.28), (P0 - .3, F, 3.28), ROOF, t=.14)
    p.box((P1 - P0 + .3, .14, .28), PAINT, CREAM, at=((P0 + P1) / 2, PY - .1, 2.60), bevel=0, wear=0)
    for x in (P0 + .1, -5.1, -2.75, -.35, P1 - .1):
        p.box((.17, .17, 2.1), PAINT, CREAM, at=(x, PY - .1, 1.45), bevel=.02, wear=0); p.box((.27, .27, .5), PAINT, CREAM, at=(x, PY - .1, .7), bevel=0, wear=0)
    for x0, x1 in ((P0 + .1, -5.1), (-5.1, -2.75), (-.35, P1 - .1)):                                                           # railings
        p.box((x1 - x0, .07, .08), PAINT, CREAM, at=((x0 + x1) / 2, PY - .1, 1.32), bevel=0, wear=0)
        n = int((x1 - x0) / .26); polys(p, [[(x0 + (i + .5) * (x1 - x0) / n - .035, PY - .11, .45), (x0 + (i + .5) * (x1 - x0) / n + .035, PY - .11, .45), (x0 + (i + .5) * (x1 - x0) / n + .035, PY - .11, 1.30), (x0 + (i + .5) * (x1 - x0) / n - .035, PY - .11, 1.30)] for i in range(n)], PAINT, CREAM)
    # --- garage door: panels, a lit row of panes, the basketball dent
    p.box((3.5, .06, 2.35), PAINT, '#e3d4b6', at=(gx, GY - .02, 1.17), bevel=0, wear=0, dirt=.6); ring(p, [(gx - 1.75, GY - .03, 0), (gx + 1.75, GY - .03, 0), (gx + 1.75, GY - .03, 2.35), (gx - 1.75, GY - .03, 2.35)], .16, .07, front, PAINT, CREAM, wear=0, dirt=0)
    for z0 in (.59, 1.17, 1.75):
        p.box((3.5, .02, .035), PAINT, '#8f7f66', at=(gx, GY - .055, z0), bevel=0, wear=0, dirt=0)
    for i in range(4):
        x = gx - 1.28 + i * .855; poly(p, [(x - .33, GY - .06, 1.86), (x + .33, GY - .06, 1.86), (x + .33, GY - .06, 2.22), (x - .33, GY - .06, 2.22)], G, '#ffffff')
        for z0 in (.12, .70, 1.28):
            poly(p, [(x - .33, GY - .056, z0), (x + .33, GY - .056, z0), (x + .33, GY - .056, z0 + .36), (x - .33, GY - .056, z0 + .36)], PAINT, '#cdbc9a')
    h.window((gx, GY, 3.75), front, .8, .7, curtain=None, bars=(2, 2), sill=False)
    # --- chimney
    p.box((.95, .95, 2.6), PAINT, '#94503c', at=(-4.9, YM + .6, 8.35), bevel=.02, wear=.4, vary=.2); cap = p.box((1.15, 1.15, .16), PAINT, '#b9a78c', at=(-4.9, YM + .6, 9.45), bevel=.02, wear=0)
    strokes(p, [[(-.47, q), (.47, q)] for q in np.arange(-.9, 1.2, .16)] + [[((k % 3) * .3 - .32 + (k // 3 % 2) * .15, q - .07), ((k % 3) * .3 - .32 + (k // 3 % 2) * .15, q + .07)] for k, q in enumerate(np.repeat(np.arange(-.98, 1.1, .16), 3)) if k % 2], (-4.9, YM + .125, 8.3), front, .018, PAINT, '#d0b79c')
    # --- the banner: a bedsheet and a point of principle
    bw, bh = 5.5, .98; bx, bz = -5.05, 3.98; by = lambda x, z: F - .30 - .10 * math.sin(x * 1.7 + 1) - .05 * math.sin(x * 4.1) * (bz + .5 - z)
    ZT = lambda x: bz + bh / 2 - .13 * (1 - ((x - bx) / (bw / 2)) ** 2) + .03 * math.sin(x * 3)
    V = []; m = 16
    for i in range(m + 1):
        x = bx - bw / 2 + bw * i / m
        for q in (0, .5, 1): zz = ZT(x) - bh * q * (1 + .03 * math.sin(x * 5)); V.append((x, by(x, zz), zz))
    cl = p.mesh(V, [(i * 3 + q + 1, i * 3 + q + 4, i * 3 + q + 3, i * 3 + q) for i in range(m) for q in (0, 1)], PAINT, '#f2ede2', smooth=60, wear=0, dirt=0, ao=.6)
    wr = lambda v: Vector((bx + v.x, by(bx + v.x, ZT(bx + v.x) - bh / 2 + v.y) - .015, ZT(bx + v.x) - bh / 2 + v.y))
    strokes(p, text('WE STARTED IT', .56, gap=.17), (0, 0, 0), front, .095, PAINT, '#c02a1e', jit=.012, wrap=wr, ao=0)
    for x, tx, tz in ((bx - bw / 2, -7.2, 4.9), (bx + bw / 2, -1.95, 5.0)):
        p.tube([(x, by(x, 4.4), ZT(x)), (tx, F - .12, tz)], .022, PAINT, '#d9c59a', seg=4, wear=0, dirt=0)
    # --- too many inflatables, too many ropes
    RY = PY + .62; RZ = 3.06
    def puff(prof, at, color, seg=14, **k): return p.lathe(prof, PAINT, color, at=at, seg=seg, smooth=80, wear=0, dirt=0, **k)
    # a mug
    mx = 2.35; puff([(.30, 0), (.40, .06), (.415, .35), (.417, .37), (.42, .60), (.42, .62), (.40, .84), (.44, .92), (.38, .98), (.33, .90), (.05, .88)], (mx, RY, RZ), '#c9392b', fn=lambda q, n, c: lin('#f2e6cc') if .36 < q[2] - RZ < .62 else lin('#5a2c18') if q[2] - RZ > .87 and math.hypot(q[0] - mx, q[1] - RY) < .345 else c)
    p.tube([(mx + .38, RY, RZ + .72), (mx + .66, RY, RZ + .70), (mx + .70, RY, RZ + .36), (mx + .38, RY, RZ + .24)], [.07, .085, .085, .07], PAINT, '#c9392b', seg=7, wear=0, dirt=0, smooth=80)
    for d in (-.12, .10): p.tube([(mx + d + .06 * math.sin(k * 1.4), RY, RZ + .92 + k * .11) for k in range(5)], [.06, .075, .06, .05, .012], PAINT, '#ffffff', seg=6, wear=0, dirt=0, smooth=80)
    # a chilli, standing on its stalk end for reasons of its own
    cx = -.95 + .1; pts = [(cx, RY, RZ), (cx - .06, RY, RZ + .32), (cx - .02, RY, RZ + .66), (cx + .16, RY, RZ + .98), (cx + .44, RY, RZ + 1.20)]
    p.tube(pts, [.22, .30, .25, .14, .02], PAINT, '#d8281c', seg=10, wear=0, dirt=0, smooth=80); p.tube([(cx, RY, RZ - .05), (cx, RY, RZ + .10)], [.33, .20], PAINT, '#4c8a3a', seg=9, wear=0, dirt=0)
    p.blob(.055, PAINT, '#ffffff', at=(cx - .17, RY - .25, RZ + .50), sub=1, amp=0, wear=0, dirt=0); p.blob(.055, PAINT, '#ffffff', at=(cx + .06, RY - .26, RZ + .50), sub=1, amp=0, wear=0, dirt=0)
    for d in (-.17, .06): p.blob(.026, PAINT, '#17130f', at=(cx + d + .02, RY - .30, RZ + .49), sub=1, amp=0, wear=0, dirt=0)
    # a rocking horse
    hx = .85; HR = '#e8b04a'; T3 = lambda P_, r_, c_=HR, sg_=8: p.tube([(hx + x, RY + y, RZ + z) for x, y, z in P_], r_, PAINT, c_, seg=sg_, wear=0, dirt=0, smooth=80)
    T3([(-.42, 0, .48), (-.22, 0, .52), (.10, 0, .50), (.28, 0, .56)], [.12, .22, .21, .15]); T3([(.24, 0, .56), (.42, 0, .82), (.46, 0, .98)], [.16, .13, .12]); T3([(.40, 0, .98), (.58, 0, .92), (.72, 0, .82)], [.12, .11, .08])
    T3([(.14, 0, .74), (.24, 0, .98), (.36, 0, 1.13)], [.04, .08, .03], '#a83325', 6); T3([(-.46, 0, .54), (-.66, 0, .48), (-.70, 0, .22)], [.05, .08, .02], '#a83325', 6)
    for s in (-1, 1):
        T3([(-.62, s * .17, .16), (-.30, s * .17, .03), (.10, s * .17, .02), (.52, s * .17, .16)], .05, '#a83325', 6)
        for a, b in ((-.30, -.42), (.20, .34)): T3([(a, s * .10, .42), (b, s * .17, .06)], [.09, .06], HR, 6)
    for x, zt in ((mx, .6), (cx, .55), (hx, .6)):                                                                               # ropes over, under and round
        for a, b in ((-.75, -.35), (.75, -.3), (-.55, .55), (.6, .6), (.15, -.75)):
            p.tube([(x + a * .32, RY + b * .30, RZ + zt), (x + a, max(PY - .25, RY + b), RZ + (RY + b - RY) * .24 - .02)], .014, PAINT, '#e8dcbc', seg=3, caps=False, wear=0, dirt=0)
        p.tube([(x + .47 * math.cos(t), RY + .47 * math.sin(t) * .95, RZ + .30 + .03 * math.sin(3 * t)) for t in np.linspace(0, 2 * math.pi, 11)], .016, PAINT, '#e8dcbc', seg=3, caps=False, wear=0, dirt=0)
    # --- bulbs on every edge
    e = .06
    h.bulbs([((L - .45, F - ov - e, z - .1), (g0 - o - .1, F - ov - e, z - .1)), ((g1 + o + .1, F - ov - e, z - .1), (X1 + .45, F - ov - e, z - .1)),
             ((g0 - o, GF - .4 - e, EV - o * sg - .1), (GX, GF - .4 - e, GR - .1)), ((GX, GF - .4 - e, GR - .1), (g1 + o, GF - .4 - e, EV - o * sg - .1)),
             ((X1 - .3, GY - .45 - e, ge - .4 * gs), (gx, GY - .45 - e, gr - .1)), ((gx, GY - .45 - e, gr - .1), (Rr + .4, GY - .45 - e, ge - .4 * gs - .1)),
             ((P0 - .3, PY - .3 - e, 2.72), (P1 + .1, PY - .3 - e, 2.72)), ((L - .5, F - ov, z - .1), (L - .5, YM, RG - .1)), ((L - .5, YM, RG - .1), (L - .5, YB, EV - .1)), ((Rr + .45, GY - .4, ge - .4 * gs - .1), (Rr + .45, 3.7, ge - .4 * gs - .1))], [R, G], step=.50, seg=4)
    # --- a foot of snow
    p.snow_cap(roofs[:4], depth=.34, overhang=.40, angle=66, tris=1500); p.snow_cap(roofs[4:], under=roofs[:4], depth=.30, overhang=.40, angle=66, tris=560)
    p.snow_cap([porch], under=roofs[:4], depth=.20, overhang=.40, tris=420); p.snow_cap([cap], depth=.22, overhang=.3, tris=110)
    p.snow_lumps([(x, PY - .25 + .1 * math.sin(x * 2), .0, 1.0, .75, .52 + .14 * math.sin(x * 1.7)) for x in np.arange(-7.8, 3.6, .95)] + [(-1.5, PY - .5, .1, 1.0, 1.0, .62), (-1.6, PY + .3, .45, .8, .7, .28)] + [(x, GY - .1, 0, .8, .55, .30) for x in (4.2, 5.2, 6.4, 7.4, 8.2)] + [(L - .1, y, 0, .6, .9, .7) for y in (-3, -1.4, .2, 1.8, 3.4)] + [(Rr + .1, y, 0, .6, .9, .6) for y in (-3.6, -2, -.4, 1.2, 2.8)], blend=.35, rough=.06, tris=900)
    p.finish(ao_reach=1.4, dirt_height=1.2, off_centre=True)


def mc_house_neighbour():
    p = Prop('mc_house_neighbour', kind='hero', seed=23); G, WH = 'glow_ffc98a', 'glow_fff0d2'; h = House(p, G)
    WALL, CREAM, ROOF = '#b3c0a6', '#ebe5d6', '#565a5e'; F = -4.0; L, Rr = -6.1, 6.1; EV, RG, YB = 3.0, 7.0, 4.2; YM = (F + YB) / 2; w = YB - F; sl = (RG - EV) / (w / 2); front = (0, -1, 0)
    gab = lambda z: (0, w) if z <= EV else ((z - EV) / sl, w - (z - EV) / sl)
    h.wall((L, F), front, Rr - L, 0, EV, WALL, row=.27, step=2); h.wall((L, YB), (-1, 0, 0), w, 0, RG, WALL, row=.34, gable=gab, step=3); h.wall((Rr, F), (1, 0, 0), w, 0, RG, WALL, row=.34, gable=gab, step=3)
    # stone skirt
    for n, a, k in ((front, (0, F - .04, .32), (Rr - L + .16, .14, .72)), ((1, 0, 0), (Rr + .04, YM, .32), (.14, w, .72)), ((1, 0, 0), (L - .04, YM, .32), (.14, w, .72))):
        p.tess(p.box(k, PAINT, '#a8a498', at=a, bevel=.02, wear=.4, vary=.3), 1.2)
    ov = .5; z = EV - ov * sl; roofs = [h.roof((L - .4, F - ov, z), (Rr + .4, F - ov, z), (Rr + .4, YM, RG), (L - .4, YM, RG), ROOF), h.roof((Rr + .4, YB + .1, EV - .1 * sl), (L - .4, YB + .1, EV - .1 * sl), (L - .4, YM, RG), (Rr + .4, YM, RG), ROOF)]
    # wide dormer
    d0, d1, DF, DT = -3.3, 2.3, F + .75, 5.75; h.wall((d0, DF), front, d1 - d0, EV + .70, DT, '#c2ccb4', row=.27, step=2)
    for x, n in ((d0, -1), (d1, 1)):
        q = [(x, DF, EV + .6), (x, DF, DT), (x, YM - .6, DT), (x, F + (DT - EV) / sl, DT - .02)]; q = [(x, DF, EV + .70), (x, F + (DT - EV) / sl, DT), (x, DF, DT)]; poly(p, q if n > 0 else q[::-1], PAINT, '#aab69c')
    dr = h.roof((d0 - .35, DF - .4, DT - .12), (d1 + .35, DF - .4, DT - .12), (d1 + .35, YM - .1, DT + .75), (d0 - .35, YM - .1, DT + .75), ROOF)
    for x, y, z0, z1 in ((L, F, 0, EV), (Rr, F, 0, EV), (d0, DF, EV + .6, DT), (d1, DF, EV + .6, DT)):
        p.box((.18, .18, z1 - z0), PAINT, CREAM, at=(x, y - .02, (z0 + z1) / 2), bevel=0, wear=0)
    for a, b, y, zz in ((L - .4, Rr + .4, F - ov - .012, z), (d0 - .35, d1 + .35, DF - .412, DT - .12)):
        poly(p, [(a, y, zz - .22), (b, y, zz - .22), (b, y, zz), (a, y, zz)], PAINT, CREAM)
    for x in (L - .4, Rr + .4):
        sx = 1 if x > 0 else -1
        for q in ([(F - ov, z), (YM, RG)], [(YM, RG), (YB + .1, EV - .1 * sl)]):
            (y0, z0), (y1, z1) = q; v = [(x + sx * .012, y0, z0 - .24), (x + sx * .012, y1, z1 - .24), (x + sx * .012, y1, z1), (x + sx * .012, y0, z0)]; poly(p, v if sx > 0 else v[::-1], PAINT, CREAM)
    # windows, blinds half down
    kw = dict(trim=CREAM, curtain=None, blind=.5)
    f = h.window((-3.7, F, 1.72), front, 2.3, 1.35, bars=(1, 1), trim=CREAM, curtain=None, blind=.62, inside=LAMP)
    c = f(.62, .66, .078)                                   # somebody is not getting involved
    poly(p, [f(.50, .60, .077), f(.74, .60, .077), f(.76, .66, .077), f(.74, .72, .077), f(.50, .72, .077), f(.48, .66, .077)], PAINT, '#24160f', ao=0)
    for dx in (-.115, .115):
        disc(p, c + Vector((dx, 0, 0)), front, .072, PAINT, '#ffffff', seg=8, ao=0); disc(p, c + Vector((dx + .018, -.004, -.008)), front, .034, PAINT, '#16181a', seg=6, ao=0)
    h.window((3.75, F, 1.72), front, 1.9, 1.25, bars=(2, 1), inside=CHAIR, **kw)
    for x in (-2.15, -.5, 1.15): h.window((x, DF, 4.82), front, 1.05, .95, bars=(2, 1), **kw)
    for x, n in ((L, -1), (Rr, 1)):
        h.window((x, YM - .8, 1.75), (n, 0, 0), 1.4, 1.2, bars=(2, 1), inside=LAMP, **kw); h.window((x, YM, 4.7), (n, 0, 0), 1.0, 1.0, bars=(2, 2), trim=CREAM, curtain='#7d8f96', sill=False)
    # door, canopy, porch light
    dx = .35; p.box((1.05, .10, 2.15), PAINT, '#5a6c74', at=(dx, F - .05, 1.32), bevel=.02, wear=0); ring(p, [(dx - .52, F - .06, .3), (dx + .52, F - .06, .3), (dx + .52, F - .06, 2.4), (dx - .52, F - .06, 2.4)], .12, .08, front, PAINT, CREAM, wear=0, dirt=0)
    step = p.box((1.7, 1.1, .30), PAINT, '#a8a498', at=(dx, F - .55, .12), bevel=.02, wear=0)
    can = [h.roof((dx - .95, F, 2.62), (dx - .95, F - 1.0, 2.62), (dx, F - 1.0, 3.12), (dx, F, 3.12), ROOF, t=.09), h.roof((dx + .95, F - 1.0, 2.62), (dx + .95, F, 2.62), (dx, F, 3.12), (dx, F - 1.0, 3.12), ROOF, t=.09)]
    for s in (-1, 1): p.box((.10, .10, 2.2), PAINT, CREAM, at=(dx + s * .78, F - .92, 1.45), bevel=0, wear=0)
    p.box((.14, .14, .24), G, '#ffffff', at=(dx + .82, F - .16, 1.95), bevel=.02); p.box((.20, .20, .05), PAINT, '#2c2f33', at=(dx + .82, F - .16, 2.10), bevel=0, wear=0)
    # chimney
    p.box((.8, .8, 1.9), PAINT, '#99948a', at=(4.0, YM + .4, 7.0), bevel=.03, vary=.25); cap = p.box((.95, .95, .12), PAINT, '#75726b', at=(4.0, YM + .4, 7.95), bevel=0, wear=0)
    # one tasteful string of lights
    h.bulbs([((L - .3, F - ov - .05, z - .12), (Rr + .3, F - ov - .05, z - .12))], [WH], step=.62, size=.8, seg=4)
    # FOR SALE, and has been since the inflatables
    s0 = Vector((-5.0, F - 1.75, 0)); p.box((.09, .09, 1.7), PAINT, '#f2efe6', at=s0 + Vector((0, 0, .6)), rot=(0, 7, 0), bevel=0, wear=0); b = Vector((.72, -.02, 1.06)); p.box((1.35, .05, .72), PAINT, '#f4f1e8', at=s0 + b, rot=(0, 7, 0), bevel=0, wear=0)
    a = math.radians(7); tilt = lambda v: s0 + b + Vector((v.x * math.cos(a) + v.y * math.sin(a), -.035, -v.x * math.sin(a) + v.y * math.cos(a)))
    strokes(p, [[(x, y + .16) for x, y in l] for l in text('FOR', .24)] + [[(x, y - .15) for x, y in l] for l in text('SALE', .24)], (0, 0, 0), front, .055, PAINT, '#b03527', wrap=tilt, ao=0)
    sg = p.box((1.35, .06, .02), PAINT, '#f4f1e8', at=s0 + b + Vector((.04, 0, .365)), rot=(0, 7, 0), bevel=0, wear=0)
    p.snow_cap([step], depth=.12, overhang=.3, tris=70)
    p.snow_cap(roofs + [dr], depth=.34, overhang=.42, angle=66, tris=1000); p.snow_cap(can, under=roofs, depth=.16, overhang=.35, angle=60, tris=130); p.snow_cap([cap], depth=.18, overhang=.3, tris=70); p.snow_cap([sg], depth=.09, overhang=.4, tris=60)
    p.snow_lumps([(x, F - .15, 0, 1.0, .65, .48 + .14 * math.sin(x * 1.9)) for x in np.arange(-5.8, 6.2, 1.1)] + [(L - .05, y, 0, .5, .9, .6) for y in (-3, -1.4, .2, 1.8, 3.4)] + [(Rr + .05, y, 0, .5, .9, .55) for y in (-3, -1.4, .2, 1.8, 3.4)] + [(s0.x + .3, s0.y, 0, .8, .55, .34), (s0.x + .8, s0.y + .6, 0, .8, .7, .25)], blend=.35, rough=.05, tris=520)
    p.finish(budget=5000, ao_reach=1.4, dirt_height=1.0, off_centre=True)


# ================================================================= swing set
def mc_swing_set():
    p = Prop('mc_swing_set', kind='prop', seed=9); RED, WHT = '#c5352b', '#efe9dc'; B = 1.76
    def candy(a, b, r, n, seg=6):
        a, b = Vector(a), Vector(b); V, F, C = [], [], []; t = (b - a).normalized(); u = t.orthogonal().normalized(); v = t.cross(u)
        for i in range(n + 1):                              # a barber's pole: rings of vertices, colour by band, two rings per edge
            for e in (0, 1):
                f = (i + (0 if e == 0 else .001)) / n; c = a.lerp(b, min(1, f)); V += [c + (u * math.cos(2 * math.pi * (k + i * .5) / seg) + v * math.sin(2 * math.pi * (k + i * .5) / seg)) * r for k in range(seg)]
                C += [lin(RED) if (i + (1 if e else 0)) % 2 else lin(WHT)] * seg
        for i in range(n):
            o, q = (i * 2 + 1) * seg, (i * 2 + 2) * seg
            for k in range(seg): F += [(o + k, o + (k + 1) % seg, q + k), (o + (k + 1) % seg, q + (k + 1) % seg, q + k)]
        return p.mesh(V, F, PAINT, '#ffffff', tint=C, wear=0, dirt=.3, smooth=70, fn=rusty(.75, [(*a, .16), (*b, .16)]))
    top = candy((-1.72, 0, B), (1.72, 0, B - .03), .050, 26)
    for s in (-1, 1):
        for d in (-1, 1): candy((s * 1.58, d * .03, B + .02), (s * 1.68, d * .74, -.20), .040, 11)
        candy((s * 1.625, -.36, .92), (s * 1.625, .36, .92), .026, 6, 5)
        p.box((.16, .17, .17), PAINT, '#7a3b22', at=(s * 1.58, 0, B), bevel=.03, fn=rusty(1.4))
    def drift(x, y):
        e = max(0, 1 - ((x / 2.15) ** 4 + (y / 1.12) ** 4)); h = .30 * e ** .8 * (1 + .30 * nz((x, y, 0), 1.0, 4)) + .13 * math.exp(-((x + .62) ** 2 + (y - .1) ** 2) / .25) + .10 * sum(math.exp(-((x - s * 1.66) ** 2 + (y - d * .60) ** 2) / .05) for s in (-1, 1) for d in (-1, 1)); return h * min(1, e * 4) - .035 * (1 - e)
    chain = lambda pts, n: [p.tube(pts, [.013 if i % 2 else .007 for i in range(len(pts))], PAINT, '#6d6259', seg=4, caps=False, wear=0, dirt=0)]
    way = lambda P_, n: [Vector((np.interp(t, np.linspace(0, 1, len(P_)), [q[0] for q in P_]), np.interp(t, np.linspace(0, 1, len(P_)), [q[1] for q in P_]), np.interp(t, np.linspace(0, 1, len(P_)), [q[2] for q in P_]))) for t in np.linspace(0, 1, n)]
    # swing one: the seat is part of the ground now
    sx, sy = -.70, .02; zz = drift(sx, sy)
    for s in (-1, 1):
        x = sx + s * .23; chain(way([(x, 0, B - .04), (x - .02, .05, 1.25), (x + s * .07, .16, .85), (x + s * .13, .10, zz + .10), (x + s * .03, .02, zz + .03)], 21), 0)
        p.tube([(x, -.055, B), (x, 0, B + .06), (x, .055, B), (x, 0, B - .06), (x, -.055, B)], .012, PAINT, '#5a4a3e', seg=4, caps=False, wear=0)
    p.box((.52, .20, .035), PAINT, '#2f5fa0', at=(sx, sy, zz + .035), rot=(9, -7, 6), bevel=.012, wear=.7, dirt=0)
    # swing two went over the bar, twice, and stayed
    sx = .72
    for s in (-1, 1):
        x = sx + s * .20; pts = [(x + .012 * k + s * .004 * k, math.sin(-k * math.pi / 4) * .068, B - .01 + math.cos(k * math.pi / 4) * .068) for k in range(0, 18)]
        end = Vector((x + .19, .10, 1.40 - s * .055)); chain([Vector(q) for q in pts] + [Vector(pts[-1]).lerp(end, t) for t in (.33, .66, 1)], 0)
        chain([Vector((x, 0, B + .06)), Vector((x - .01, -.05, B + .03)), Vector((x, -.07, B - .05))], 0)
    p.box((.50, .19, .035), PAINT, '#2f5fa0', at=(sx + .20, .10, 1.385), rot=(28, 15, 5), bevel=.012, wear=.7, dirt=0)
    p.icicles((-1.5, 0, B - .04), (1.5, 0, B - .06), n=13, length=.30, r=.017, seg=4)
    p.snow_cap([top], depth=.135, overhang=.35, angle=80, res=1.3, tris=420)
    # the drift, with one small person's walk up to it and away again
    steps = [(-1.95 + i * .27, -.55 + .16 * math.sin(i * .9) + (.055 if i % 2 else -.055), .15 * math.cos(i * .9) * .9) for i in range(8)] + [(.22 + i * .26, -.50 - .10 * i + (.055 if i % 2 else -.055), -.4) for i in range(5)]
    g = .036; xs, ys = np.arange(-2.2, 2.21, g), np.arange(-1.16, 1.17, g); H = np.zeros((len(xs), len(ys)))
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            h = drift(x, y); k = 0
            for a, b, t in steps:
                u, v = (x - a) * math.cos(t) + (y - b) * math.sin(t), -(x - a) * math.sin(t) + (y - b) * math.cos(t); d = math.sqrt((u / .095) ** 2 + (v / .048) ** 2); k = max(k, float(sm(1.25, .7, d))); h += .018 * math.exp(-((d - 1.5) / .35) ** 2)
            H[i, j] = h - .085 * k
    P = np.array([(x, y, H[i, j]) for i, x in enumerate(xs) for j, y in enumerate(ys)]); m = len(ys); Q = np.array([(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(len(xs) - 1) for j in range(m - 1)])
    gx, gy = np.gradient(H, g); N = np.stack([-gx.ravel(), -gy.ravel(), np.ones(gx.size)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True)
    hard = p.tri_count([o for o in p.parts if not o.get('is_snow')]); p._snow_obj(P, Q, N, P[:, 2] < -.022, max(500, 3000 - 430 - hard), .08, SNOW)
    p.finish(ao_reach=.6, dirt_height=.5)


if 'ONLY' in globals():
    globals()[ONLY]()
