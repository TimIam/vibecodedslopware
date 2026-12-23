"""Last Chair props, second artist: snowcat, hay bales, net roll, snow gun, ski rack, windbreak, crash net, deck chair.
Each function builds one GLB; the files in props/ named lc_*.py call them, so `node tools/art/make.mjs lc_snowcat` works.
Blender axes: Z up, the front faces -Y (the game's +Z). Sizes follow SHAPES in js/shared/levels/last-chair.js."""
import math, os, random
import numpy as np
import kit
from kit import *
from mathutils import Vector, Matrix, Euler

V3, UP = Vector, Vector((0, 0, 1))
pi, sin, cos = math.pi, math.sin, math.cos
PAINT, WOOD, GLOW = 'srf_paint', 'srf_wood', 'glow_ffcf8a'


class Prop(kit.Prop):
    def _add(self, ob, mat, color, smooth=35, fn=None, **kw):       # fn= straight from box(), tube() and the rest
        ob = super()._add(ob, mat, color, smooth, **kw)
        if fn:
            self.paint(ob, fn=fn)
        return ob

    def finish(self, *a, **k):
        if os.environ.get('HEAVY'):
            for n, c, o in sorted(((self.tri_count([o]), o['mat'], o) for o in self.parts), key=lambda t: -t[0])[:24]:
                print('  heavy', n, c, o.name, [round(v, 2) for v in np.mean([v.co for v in o.data.vertices], 0)])
        return super().finish(*a, **k)


class Bag:
    """Loose faces of one material, each with its own colour. Cheap way to make straws, strips, planks and decals."""
    def __init__(self, mat): self.mat, self.V, self.F, self.T, self.N = mat, [], [], [], []

    def face(self, pts, color, normal=None):
        k = len(self.V); cs = color if isinstance(color, list) else [color] * len(pts)
        self.V += [Vector(q) for q in pts]; self.F.append(tuple(range(k, k + len(pts)))); self.T += [lin(c) for c in cs]
        if normal is None:
            n = Vector((0, 0, 0))                             # Newell: safe for any flat polygon
            for a, b in zip(pts, list(pts[1:]) + [pts[0]]):
                a, b = Vector(a), Vector(b); n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            normal = n
        self.N += [tuple(Vector(q).normalized()) for q in normal] if isinstance(normal, list) else [tuple(Vector(normal).normalized())] * len(pts)

    def beam(self, a, b, w, h, up=(0, 0, 1), color='#ffffff', skip='', ends=None, b2=0.0, end=None):
        """A bar from a to b: w across, h along `up`. skip: sides left out, of 't' 'b' 'l' 'r' (seen along a->b) 's' start 'e' end.
        b2: chamfer of the four long edges."""
        a, b = Vector(a), Vector(b); t = (b - a).normalized(); r = t.cross(Vector(up)).normalized(); u = r.cross(t); W, H = w / 2, h / 2
        if b2:
            c = b2; ring = [(-W + c, H), (W - c, H), (W, H - c), (W, -H + c), (W - c, -H), (-W + c, -H), (-W, -H + c), (-W, H - c)]
            nm = ['t', 'tr', 'r', 'rb', 'b', 'bl', 'l', 'lt']
        else:
            ring = [(-W, H), (W, H), (W, -H), (-W, -H)]; nm = ['t', 'r', 'b', 'l']
        P = lambda o, q: o + r * q[0] + u * q[1]
        sk = skip.split(',')
        for i, n in enumerate(nm):
            if n in sk or (',' not in skip and any(c in skip for c in n)):
                continue
            q0, q1 = ring[i], ring[(i + 1) % len(ring)]
            self.face([P(a, q0), P(a, q1), P(b, q1), P(b, q0)], color)
        if 's' not in (sk if ',' in skip else skip): self.face([P(a, q) for q in ring][::-1], end or color)
        if 'e' not in (sk if ',' in skip else skip): self.face([P(b, q) for q in ring], end or color)

    def strip(self, pts, w, n, color, off=0.0, closed=False):
        """A flat ribbon along pts, lying on a surface with normal n (one vector, or one per point)."""
        pts = [Vector(q) for q in pts]; ns = [Vector(q).normalized() for q in n] if isinstance(n, list) else [Vector(n).normalized()] * len(pts)
        m = len(pts); L = []
        for i, q in enumerate(pts):
            t = (pts[(i + 1) % m] - pts[i - 1]) if closed else pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]
            s = ns[i].cross(t).normalized() * w / 2; L.append((q + ns[i] * off - s, q + ns[i] * off + s))
        for i in range(m if closed else m - 1):
            j = (i + 1) % m; c = color(i) if callable(color) else color
            self.face([L[i][0], L[j][0], L[j][1], L[i][1]], c, [ns[i], ns[j], ns[j], ns[i]])

    def put(self, p, **kw):
        if not self.F: return None
        kw = {**dict(wear=0, dirt=0, vary=.05), **kw}
        return p.mesh(self.V, self.F, self.mat, '#ffffff', normals=self.N, tint=self.T, **kw)


def grid(p, f, us, vs, mat, color, flip=False, thick=None, **kw):
    """Surface f(u, v) -> point over two lists of parameters."""
    m = len(vs); V = [Vector(f(u, v)) for u in us for v in vs]
    F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(len(us) - 1) for j in range(m - 1)]
    return p.mesh(V, [q[::-1] for q in F] if flip else F, mat, color, **kw)


def skirt(p, hx, hy, h=.16, reach=.34, n=40, inset=.05):
    """Snow lying against a rectangular foot, in clean soft rings. A drift with wind in it, for very few triangles."""
    sd = p.seed; ts = [2 * pi * k / n for k in range(n)]; V = []
    def edge(t):                                               # even steps round a rectangle with rounded corners
        per = [2 * hx, 2 * hy, 2 * hx, 2 * hy]; d = t / (2 * pi) * sum(per); c = [(-hx, -hy, 1, 0), (hx, -hy, 0, 1), (hx, hy, -1, 0), (-hx, hy, 0, -1)]
        for L, (x, y, u, v) in zip(per, c):
            if d <= L:
                q = V3((x + u * d, y + v * d, 0)); m = V3((v, -u, 0)); e = min(.5, .16 / L); k = d / L
                w = max(0, 1 - min(k, 1 - k) / e); return q, (m + V3((u, v, 0)) * (-w if k < .5 else w)).normalized()
            d -= L
        return V3((-hx, -hy, 0)), V3((-1, -1, 0)).normalized()
    E = [edge(t + 1e-6) for t in ts]
    for o, z in ((-inset, 1.08), (0.0, 1.0), (.22, .62), (.55, .22), (1.0, -.30)):
        for q, m in E:
            k = 1 + .38 * nz((q.x, q.y, 0), .9, sd) + .20 * nz((q.x, q.y, 5), 2.6, sd); g = 1 + .3 * nz((q.x, q.y, 9), 1.1, sd)
            a = q + m * (o if o < 0 else o * reach * g); V.append(V3((a.x, a.y, z * h * k if z > 0 else -.05)))
    F = [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for i in range(4) for k in range(n)]
    N = [V3((0, 0, 0)) for _ in V]
    for f in F:
        c = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]) + (V[f[2]] - V[f[0]]).cross(V[f[3]] - V[f[0]])
        for i in f: N[i] += c
    return p.mesh(V, F, SNOW, SNOW_TOP, normals=[c.normalized() for c in N], snow=True)


GLYPH = {'H': [[(0, 0), (0, 1)], [(.55, 0), (.55, 1)], [(0, .5), (.55, .5)]], 'O': [[(.3, 1), (.05, .8), (.02, .3), (.28, 0), (.54, .22), (.56, .75), (.3, 1)]],
         'W': [[(0, 1), (.18, 0), (.4, .7), (.62, 0), (.8, 1)]], "'": [[(.08, 1.05), (.04, .75)]], 'S': [[(.55, .85), (.3, 1), (.03, .78), (.3, .52), (.56, .27), (.28, 0), (0, .16)]],
         'M': [[(0, 0), (.08, 1), (.36, .35), (.64, 1), (.72, 0)]], 'Y': [[(0, 1), (.3, .5), (.6, 1)], [(.3, .5), (.3, 0)]], 'G': [[(.56, .84), (.3, 1), (.03, .7), (.05, .22), (.32, 0), (.56, .16), (.56, .46), (.32, .46)]],
         'R': [[(0, 0), (0, 1), (.42, .96), (.5, .72), (.38, .5), (0, .48)], [(.26, .48), (.58, 0)]], 'I': [[(.06, 1), (.06, 0)]], 'N': [[(0, 0), (0, 1), (.55, 0), (.55, 1)]], '1': [[(0, .75), (.2, 1), (.2, 0)]], '3': [[(0, .9), (.3, 1), (.5, .76), (.2, .53), (.54, .27), (.28, 0), (0, .12)]], '?': [[(0, .8), (.25, 1), (.5, .78), (.24, .45), (.24, .26)], [(.24, .1), (.24, -.02)]]}
WIDE = {'1': .25, 'W': .8, 'I': .12, "'": .1, 'M': .72, ' ': .25, '?': .5}


def text(p, bag, s, at, h, n, color, w, gap=.24):
    """Hand-painted capitals, centred at `at` on a surface facing n, h metres tall, brush width w."""
    n = V3(n).normalized(); rt = UP.cross(n).normalized(); at = V3(at); W = sum(WIDE.get(c, .57) + gap for c in s) - gap; x = -W / 2
    for c in s:
        for ln in GLYPH.get(c, []):
            q = [at + rt * (x + u) * h + UP * (v - .5) * h + UP * p.rnd.uniform(-.004, .004) for u, v in ln]
            bag.strip([q[0] + (q[0] - q[1]).normalized() * w * .3] + q[1:-1] + [q[-1] + (q[-1] - q[-2]).normalized() * w * .3], w, n, color, off=.004)
        x += WIDE.get(c, .57) + gap


# ---------------------------------------------------------------- snowcat
RED, DARK, STEEL, CREAM, CORAL = '#cf2d22', '#24262b', '#b9c1ca', '#f3e8d2', '#ff7a5c'


def ring_plan(hw, y0, y1, rf, bulge):
    """Outline of the cab at one height, seen from above, counter-clockwise from the front middle. Same count at every height:
    0-3 half the windscreen, 3-7 the round corner, 7-10 the side (door window, pillar, small window), 10-12 the back corner, 13 the middle of the back."""
    f = lambda x: y0 - bulge * (1 - (x / hw) ** 2)
    a = hw - rf; h = [(a * k / 3, f(a * k / 3)) for k in range(4)]
    yc = f(a) + rf
    h += [(a + rf * sin(t), yc - rf * cos(t)) for t in (pi / 8, pi / 4, 3 * pi / 8, pi / 2)]
    e = y1 - .14
    h += [(hw, yc + (e - yc) * k) for k in (.52, .60, 1)] + [(hw - .05, y1 - .04), (hw - .16, y1)]
    return h + [(0, y1)] + [(-x, y) for x, y in h[:0:-1]]


CAB = [(1.40, 1.235, -2.32, .10), (1.62, 1.255, -2.35, .11), (1.86, 1.25, -2.34, .12), (2.10, 1.225, -2.29, .12), (2.33, 1.18, -2.20, .11)]   # z, half width, front, bulge


def cab_at(z, off=0.0):
    zs = [c[0] for c in CAB]; g = lambda k: float(np.interp(z, zs, [c[k] for c in CAB]))
    return [V3((x, y, z)) for x, y in ring_plan(g(1) + off, g(2) - off, -.02 + off, .42 + off, g(3))]


def lc_snowcat():
    p = Prop('lc_snowcat', kind='hero', seed=11); a = p.sculta(); r = p.rnd
    chips = lin('#7d5a52')
    def enamel(q, n, c):                                     # sun-faded on top, chipped low down
        k = float(sm(.42, .6, nz((q[0], q[1], q[2] * 1.4), 3.4, 2))) * float(sm(1.35, .5, q[2])); return c * (1 - k * .8) + chips * k * .8
    red = [a[k] for k in ('head', 'boards', 'hood', 'wings', 'lip', 'slats')]
    p.paint(red, color=RED, wear=.9, dirt=.35, vary=.08, fn=enamel); p.tess([a['hood'], a['boards'], a['head']], .8); p.tess([a['blade'], a['edge'], a['lip']], .5)
    scr = lin('#e4ebf2')
    def steel(q, n, c):                                      # polished stripes where the snow slides
        k = float(sm(.1, .55, nz((q[0] * 6, q[2] * .5, 0), 1.2, 5))); return c * (1 - k * .5) + scr * k * .5
    p.paint(a['blade'], color='#8f9aa8', bottom='#c4ccd6', wear=.4, dirt=0, fn=steel); p.paint(a['edge'], wear=.8, dirt=0)
    p.paint([a['belly'], a['push'], a['ribs'], a['fendl'], a['fendr'], a['bed']], wear=.6, dirt=.2)
    p.paint(a['stacks'], color='#aab2bb', top='#4a4038', wear=.6)

    # --- red lower body, one smooth shell under the glass
    lev = [(.92, .0), (.96, .012), (1.16, .03), (1.33, .022), (1.385, .0), (1.40, -.03)]
    V, F = [], []
    for z, o in lev:
        b = [V3((q.x, q.y, z)) for q in cab_at(1.40, o)]; V += b
    m = len(b); F = [(i * m + k, i * m + (k + 1) % m, i * m + m + (k + 1) % m, i * m + m + k) for i in range(len(lev) - 1) for k in range(m)]
    F.append(tuple(range((len(lev) - 1) * m, len(lev) * m)))
    body = p.mesh(V, F, PAINT, RED, smooth=50, wear=.3, dirt=.2, bottom='#97201c', fn=enamel)
    # --- roof: same outline, thick rounded lid
    V, F = [], []
    for z, o in ((2.315, .0), (2.33, .045), (2.40, .065), (2.47, .03), (2.50, -.06)):
        V += [V3((q.x, q.y, z)) for q in cab_at(2.33, o)]
    F = [(i * m + k, i * m + (k + 1) % m, i * m + m + (k + 1) % m, i * m + m + k) for i in range(4) for k in range(m)] + [tuple(range(4 * m, 5 * m)), tuple(range(m))[::-1]]
    roof = p.mesh(V, F, PAINT, RED, smooth=50, wear=.4, dirt=0, top='#e0503c', fn=enamel)

    # --- glass, a lit cabin behind it, pillars in front
    zs = [1.40, 1.62, 1.86, 2.10, 2.33]; G = Bag('glass'); I = Bag(GLOW); D = Bag(PAINT)
    R = [cab_at(z) for z in zs]; W = m - 10                    # W: first index of the right-hand side, mirrored
    glass = [k % m for k in range(-7, 7)] + [7, 9, m - 8, m - 10]
    for k in glass:
        for i in range(4):
            k2 = (k + 1) % m; q = [R[i][k], R[i][k2], R[i + 1][k2], R[i + 1][k]]
            c = V3((0, -1.2, 0)); n = [(V3((v.x, (v.y + 1.2) * .9, 0)).normalized() + V3((0, 0, .1 * (i - 1)))) for v in q]
            G.face(q, '#a9c6d6', n)
    warm = lambda z, y=0: mix('#b5622c', '#24140f', float(sm(1.42, 2.25, z)))
    for k in (7, 8, 9, 10, 11, m - 8, m - 9, m - 10, m - 11, m - 12):                  # what you see through the side windows: warm below, dark above
        B0 = [cab_at(z, -.035) for z in zs]
        for i in range(4):
            k2 = (k + 1) % m; q = [B0[i][k], B0[i][k2], B0[i + 1][k2], B0[i + 1][k]]
            I.face(q, [warm(v.z) for v in q]); I.face(q[::-1], [warm(v.z) for v in q[::-1]])
    for x0, x1 in ((-1.2, -.6), (-.6, 0), (0, .6), (.6, 1.2)):   # rear wall of the cabin
        for z0, z1 in ((1.40, 1.75), (1.75, 2.32)):
            q = [V3((x0, -1.28, z0)), V3((x1, -1.28, z0)), V3((x1, -1.28, z1)), V3((x0, -1.28, z1))]
            I.face(q, [mix(warm(v.z), '#ffa95a', .62 * max(0, 1 - abs(v.x) / 1.2)) for v in q])
    I.face([V3((-1.2, -1.28, 1.41)), V3((-1.2, -2.3, 1.41)), V3((1.2, -2.3, 1.41)), V3((1.2, -1.28, 1.41))], '#4a2614')
    I.face([V3((-1.1, -1.28, 2.31)), V3((1.1, -1.28, 2.31)), V3((1.1, -2.15, 2.31)), V3((-1.1, -2.15, 2.31))], '#3a2114')
    I.face([V3((-.22, -1.7, 2.30)), V3((.22, -1.7, 2.30)), V3((.22, -1.95, 2.30)), V3((-.22, -1.95, 2.30))], '#ffffff')
    for x, w in ((-.62, .20), (-.32, .13), (-.05, .13), (.45, .34)):                    # dials and a screen on the dash, throwing light up the glass
        I.face([V3((x - w / 2, -2.135, 1.603)), V3((x + w / 2, -2.135, 1.603)), V3((x + w / 2, -1.96, 1.578)), V3((x - w / 2, -1.96, 1.578))], '#ffffff')
        I.face([V3((x - w / 2, -2.245, 1.47)), V3((x + w / 2, -2.245, 1.47)), V3((x + w / 2, -2.245, 1.51)), V3((x - w / 2, -2.245, 1.51))], '#d89a58')
    G.put(p, vary=0); I.put(p, vary=0, ao=0)
    def pillar(k, w, o=.03, col=RED, zz=zs):                    # a raised strip up the glass at outline point k
        L = []
        for z in zz:
            q = cab_at(z); k0 = k % m; t = (q[(k0 + 1) % m] - q[k0 - 1]).normalized(); n = V3((t.y, -t.x, 0)); c = q[k0]
            L.append([c - t * w / 2 - n * .02, c - t * (w / 2 - .012) + n * o, c + t * (w / 2 - .012) + n * o, c + t * w / 2 - n * .02])
        p.mesh([v for q in L for v in q], [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(len(L) - 1) for j in range(3)], PAINT, col, wear=.6, dirt=0, smooth=40)
    for k in (7, 8.5, 10.5):
        for s in (1, -1):
            if k == 7: pillar(s * 7, .085, .03, DARK)
            elif k == 8.5: pillar(s * 8, .12, .03); pillar(s * 9, .12, .03)
            else: pillar(s * 11, .22, .03)
    for ks in ((8, 9), (10, 12), (m - 9, m - 8), (m - 12, m - 10)):   # solid back corners, and the post between the windows
        for k in range(*ks):
            q0, q1 = cab_at(1.40, .012), cab_at(2.33, .012); D.face([q0[k], q0[k + 1], q1[k + 1], q1[k]], RED)
    for z, w in ((1.405, .05), (2.315, .05)):                   # rubber seals round the glass
        q = cab_at(z, .008); idx = [k % m for k in range(-11, 12)]
        ns = [V3((q[(k + 1) % m].y - q[k - 1].y, -(q[(k + 1) % m].x - q[k - 1].x), 0)).normalized() for k in idx]; D.strip([q[k] for k in idx], w, ns, DARK, off=.012)
    for x, lean in ((-.55, .34), (.30, .34)):                   # wipers
        P = lambda u, z: V3((u, float(np.interp(z, zs, [c[2] - c[3] * (1 - (u / c[1]) ** 2) for c in CAB])) - .02, z))
        D.strip([P(x, 1.42), P(x + lean * .5, 1.66), P(x + lean, 1.92)], .028, (0, -1, .05), DARK, off=.012)
        D.strip([P(x + lean - .17, 1.80), P(x + lean + .17, 2.06)], .03, (0, -1, .05), '#15171a', off=.006); D.strip([P(x + lean - .17, 1.80), P(x + lean + .17, 2.06)], .014, (0, -1, .05), '#59606a', off=.02)

    # --- seats and the toy penguin on its string
    seat = a['seat']; p.paint(seat, wear=.2, dirt=0, ao=.5); p.copy(seat, at=(.52, -1.52, 1.86)); p.place(seat, at=(-.52, -1.52, 1.86)); p.paint(a['dash'], wear=.4, dirt=0, ao=.5)
    px, py, pz = .02, -2.20, 1.92; kw = dict(wear=0, dirt=0, ao=.3, vary=.03, smooth=80)
    D.strip([V3((px, py, 2.31)), V3((px, py, pz + .17))], .012, (0, -1, 0), CREAM)
    peng = len(p.parts); b = p.blob(1, PAINT, '#2b3550', at=(px, py, pz), scale=(.105, .095, .15), sub=2, amp=0, **kw)
    p.bend(b, lambda v: V3((px + (v.x - px) * (1 - .8 * max(0, v.z - pz - .02)), v.y, v.z)))
    p.blob(1, PAINT, '#f7f3ea', at=(px, py - .036, pz - .025), scale=(.077, .072, .108), sub=2, amp=0, **kw)
    for s in (-1, 1):
        p.blob(1, PAINT, '#f7f3ea', at=(px + s * .034, py - .068, pz + .078), scale=(.031, .024, .034), sub=1, amp=0, **kw); p.blob(.012, PAINT, '#0c0e12', at=(px + s * .030, py - .096, pz + .080), sub=1, amp=0, **kw)
        p.blob(1, PAINT, '#f29a2e', at=(px + s * .045, py - .045, pz - .145), scale=(.042, .055, .018), sub=1, amp=0, **kw)
        p.blob(1, PAINT, '#1d2430', at=(px + s * .110, py - .01, pz + .0), rot=(0, s * -28, 0), scale=(.022, .045, .088), sub=1, amp=0, **kw)
    p.mesh([V3((px - .022, py - .088, pz + .058)), V3((px + .022, py - .088, pz + .058)), V3((px, py - .135, pz + .045)), V3((px, py - .09, pz + .035))], [(0, 2, 1), (0, 3, 2), (1, 2, 3)], PAINT, '#f5a02c', **kw)
    p.lathe([(.082, -.018), (.098, 0), (.082, .018)], PAINT, CORAL, at=(px, py, pz + .040), seg=10, **kw); p.box((.034, .016, .10), PAINT, CORAL, at=(px + .05, py - .095, pz - .015), rot=(10, 8, 0), bevel=.005, **kw)

    for o in p.parts[peng:]: p.place(o, at=(px * -.35, py * -.35, (pz + .15) * -.35), s=1.35)

    # --- tracks: belt, cleats, wheels
    c0, c1, rr, zc = -1.99, 1.92, .41, .485; path = []          # (y, z, outward normal) round the loop
    for t in np.linspace(pi / 2, 3 * pi / 2, 9): path.append((c0 + rr * cos(t), zc + rr * sin(t), cos(t), sin(t)))
    for y in np.linspace(c0, c1, 4)[1:-1]: path.append((y, zc - rr, 0, -1))
    for t in np.linspace(-pi / 2, pi / 2, 9): path.append((c1 + rr * cos(t), zc + rr * sin(t), cos(t), sin(t)))
    for y in np.linspace(c1, c0, 6)[1:-1]: path.append((y, zc + rr - .035 * sin(pi * (c1 - y) / (c1 - c0)), 0, 1))
    n = len(path); L = [0]
    for i in range(n): L.append(L[-1] + math.dist(path[i][:2], path[(i + 1) % n][:2]))
    def on(d):
        d %= L[-1]; i = next(j for j in range(n) if L[j + 1] >= d); k = (d - L[i]) / (L[i + 1] - L[i]); A, B = path[i], path[(i + 1) % n]
        q = [A[j] + (B[j] - A[j]) * k for j in range(4)]; e = math.hypot(q[2], q[3]); return q[0], q[1], q[2] / e, q[3] / e
    belts = []
    for s in (-1, 1):
        V, x0, x1 = [], s * .74, s * 1.315
        for y, z, ny, nzz in path:
            V += [(x0, y, z), (x1, y, z), (x1, y - ny * .065, z - nzz * .065), (x0, y - ny * .065, z - nzz * .065)]
        F = [(i * 4 + j, ((i + 1) % n) * 4 + j, ((i + 1) % n) * 4 + (j + 1) % 4, i * 4 + (j + 1) % 4) for i in range(n) for j in range(4)]
        belts += [p.mesh(V, F if s < 0 else [f[::-1] for f in F], PAINT, '#2a2c31', wear=0, dirt=.1, smooth=50)]
        N = 58
        for k in range(N):
            y, z, ny, nzz = on((k + .5) * L[-1] / N)
            if z < .11: continue     # under the snow
            t = V3((0, -nzz, ny)); o = V3((0, ny, nzz)); c = V3((0, y, z)); x0, x1 = (s * .72, s * 1.345) if s > 0 else (s * 1.345, s * .72)
            pr = [c - t * .042, c - t * .022 + o * .062, c + t * .022 + o * .062, c + t * .042]; col = mix('#8e979f', '#c9d0d6', r.random())
            e = [V3((x0, v.y, v.z)) for v in pr], [V3((x1, v.y, v.z)) for v in pr]
            for j in range(3): D.face([e[0][j], e[0][j + 1], e[1][j + 1], e[1][j]], '#e6ebee' if j == 1 else col)
            D.face(e[1] if s > 0 else e[0][::-1], '#dfe4e8')
        for y, R0 in ((c0, .37), (-1.18, .285), (-.42, .285), (.36, .285), (1.12, .285), (c1, .37)):
            hub = '#c9d0d6' if R0 > .33 else CREAM
            p.lathe([(R0, -.08), (R0, .07), (R0 * .78, .09), (R0 * .70, .04), (R0 * .30, .05), (1e-3, .11)], PAINT, '#26282d', at=(s * 1.16, y, zc - (.37 - R0)), rot=(0, 90 * s, 0), seg=12, smooth=40, wear=.2, dirt=.15,
                    fn=lambda q, nn, c, y=y, R0=R0, h=hub: lin(h) * float(np.clip(c[0] / lin('#26282d')[0], .3, 1.1)) if math.hypot(q[1] - y, q[2] - zc + (.37 - R0)) < R0 * .78 else c)
            p.nails([(s * 1.215, y + R0 * .5 * cos(t), zc - (.37 - R0) + R0 * .5 * sin(t)) for t in np.arange(5) * 2 * pi / 5 + r.random()], r=.026, normal=(s, 0, 0), mat=PAINT, color='#5b6169')
        # rubber flaps behind the tracks and in front of them
        for y, z0 in ((2.36, .16),):
            p.box((.60, .03, .74), PAINT, '#1e2024', at=(s * 1.02, y + .015, .53), rot=(-4, 0, 0), bevel=.008, wear=.3)

        # --- side trim: cream band, door lines, handle, tallies of flattened snowmen
        X = lambda y, z, o=.036: V3((s * (1.235 + o), y, z)); nn = (s, 0, 0); sg = 1 if s > 0 else -1
        def flat(pts, col, o=.036): D.face([X(y, z, o) for y, z in (pts if s > 0 else pts[::-1])], col)
        flat([(-1.90, .985), (-.16, .985), (-.16, 1.045), (-1.90, 1.045)], CREAM, .032)
        for ln in ([(-1.86, 1.06), (-1.86, 1.36)], [(-.86, 1.06), (-.86, 1.36)]): D.strip([X(y, z) for y, z in ln], .014, nn, '#5e1512')
        p.box((.035, .20, .045), PAINT, DARK, at=X(-1.02, 1.30, .05), bevel=.01, wear=.8, dirt=0)
        for j in range(4):
            y = -1.70 + j * .185; oc = lambda y, z, R: [(y + R * cos(t), z + R * sin(t)) for t in np.arange(8) * pi / 4 + pi / 8]
            flat(oc(y, 1.125, .054), '#fbfaf6'); flat(oc(y, 1.215, .036), '#fbfaf6', .037); flat([(y - .035, 1.245), (y + .035, 1.245), (y + .022, 1.285), (y - .022, 1.285)], DARK, .038)
            if j < 3:
                for u in (-1, 1): D.strip([X(y - .07, 1.17 - u * .075, .042), X(y + .07, 1.17 + u * .075, .042)], .018, nn, '#1c1d21')
        # rail to climb by, mirror
        p.tube([(s * 1.21, -.52, 1.46), (s * 1.315, -.52, 1.50), (s * 1.30, -.52, 2.16), (s * 1.17, -.52, 2.22)], .018, PAINT, CREAM, seg=6, caps=False, dirt=0, smooth=80)
        p.tube([(s * 1.10, -2.18, 1.42), (s * 1.27, -2.26, 1.56), (s * 1.28, -2.26, 1.74)], .014, PAINT, DARK, seg=5, caps=False, dirt=0, smooth=80); p.box((.13, .05, .24), PAINT, DARK, at=(s * 1.275, -2.25, 1.86), rot=(0, 0, s * -14), bevel=.02, dirt=0)
        # headlight, tail light
        for x, y, z, R0, d in ((s * .88, -2.445, 1.19, .115, -1), (s * 1.21, 2.79, 1.15, .05, 1)):
            p.lathe([(R0 * 1.12, -.05), (R0 * 1.18, .02), (R0 * 1.02, .035), (R0 * .95, .012)], PAINT, STEEL, at=(x, y, z), rot=(90 * (1 if d < 0 else -1), 0, s * 9 if d < 0 else 0), seg=14, smooth=50, dirt=0, wear=0)
            p.lathe([(R0 * .97, .012), (R0 * .6, .028), (1e-3, .034)], GLOW, '#ffffff', at=(x, y, z), rot=(90 * (1 if d < 0 else -1), 0, s * 9 if d < 0 else 0), seg=14, smooth=80)
    for k in range(5):                                          # grille between the headlights
        z = 1.05 + k * .062; D.strip([V3((x, -2.32 - .10 * (1 - (x / 1.235) ** 2) - .034, z)) for x in (-.55, -.28, 0, .28, .55)], .03, (0, -1, 0), '#3a0f0e' if k % 2 else CREAM if k == 2 else '#3a0f0e', off=.004)
    # light bar on the roof edge
    for x in (-.75, -.27, .27, .75):
        y = -2.405 + .05 * (abs(x) > .5); p.cyl(.098, .11, PAINT, DARK, at=(x, y, 2.50), rot=(90, 0, 0), seg=12, bevel=.012, dirt=0, smooth=40); p.lathe([(.084, .05), (.05, .064), (1e-3, .068)], GLOW, '#ffffff', at=(x, y, 2.50), rot=(90, 0, 0), seg=12, smooth=80)
    D.beam((-.95, -2.33, 2.45), (.95, -2.33, 2.45), .06, .06, color=DARK)
    # tiller comb: a toothed rubber skirt that leaves the corduroy
    for k in range(27):
        x = -1.33 + k * .0985; D.beam((x + .05, 2.72, .34), (x + .05, 2.80, .0), .066, .035, up=(0, 1, .2), color='#202227' if k % 2 else '#2c2f35', skip='bs')
    text(p, D, "HOW'S MY GROOMING?", (0, 2.786, 1.165), .138, (0, 1, 0), CREAM, .026)
    # spare gates and a shovel on the bed
    for x, c, dz in ((-.98, CORAL, 0), (-.93, '#2f77c8', .045), (-1.04, CORAL, .05)):
        p.tube([(x, .50, 1.25 + dz), (x + .03, 2.62, 1.27 + dz)], .024, PAINT, c, seg=6, dirt=0, smooth=80)
    D.put(p, dirt=.12, vary=.06)

    # --- snow
    p.snow_cap(roof, depth=.17, overhang=.25, tris=600)
    p.snow_cap([a['head']], depth=.10, overhang=.3, tris=160)
    p.snow_cap([a['bed'], a['boards']], depth=.17, overhang=.12, bank=.35, bridge=.8, tris=760)
    p.snow_cap([a['fendl'], a['fendr']], depth=.05, overhang=.1, tris=200, under=[body, a['bed'], a['boards'], a['head']])
    lump = [(-1.38 + k * .23, -2.85 - r.uniform(0, .03), 1.04 + r.uniform(-.02, .02), .19, .115, r.uniform(.09, .12)) for k in range(13)]
    p.snow_lumps(lump, blend=.08, rough=.02, tris=420, floor=.90)
    heap = [(-1.23 + k * .246, -2.86, .16 + r.uniform(-.04, .05), .24, .13 + r.uniform(-.015, .015), r.uniform(.22, .40)) for k in range(11)]
    p.snow_lumps(heap, blend=.1, rough=.035, tris=560)
    p.place(skirt(p, 1.33, 2.62, .19, .46, 60, inset=.62), at=(0, .12, 0))
    p.finish(ao_reach=1.0, dirt_height=.5)



# ---------------------------------------------------------------- hay
STRAW, HAY = 'srf_needle', ['#f0d690', '#e9c97c', '#f3dda0', '#e2bd6e']
TWINE = '#f0641e'


class Hay:
    """Bales in a box. Faces that nobody can see (bale against bale) are never made."""
    def __init__(self, p): self.p, self.B, self.bits = p, [], Bag('srf_cloth')

    def bale(self, at, size, ry=0.0, twine=True):              # size x, y, z; the straw is packed along the longer of x and y
        self.B.append((V3(at), size, math.radians(ry), twine))

    def inside(self, q, me):
        for i, (c, s, a, _t) in enumerate(self.B):
            d = q - c; x, y = d.x * cos(a) + d.y * sin(a), -d.x * sin(a) + d.y * cos(a)
            if i != me and abs(x) < s[0] / 2 - .02 and abs(y) < s[1] / 2 - .02 and abs(d.z) < s[2] / 2 - .015: return True
        return False

    def build(self, straws, damp=.5, frost=0.0):
        p, r, E = self.p, self.p.rnd, []
        for me, (c, s, a, tw) in enumerate(self.B):
            along = 0 if s[0] >= s[1] else 1; L, W, H = s[along] / 2, s[1 - along] / 2, s[2] / 2; b = .055; sd = r.random() * 50
            sec = [(W, H - b), (W - b, H), (-W + b, H), (-W, H - b), (-W, -H + b), (-W + b, -H), (W - b, -H), (W, -H + b)]
            st = [(-L, .86), (-L + .045, 1), (-L * .5, .955 if tw else 1.02), (0, 1.02), (L * .5, .955), (L - .045, 1), (L, .86)]
            def P(u, v, w):
                q = (u, v, w) if along == 0 else (-v, u, w); return c + V3((q[0] * cos(a) - q[1] * sin(a), q[0] * sin(a) + q[1] * cos(a), q[2]))
            rings = [[P(u, v * k + .014 * nz((u * 3, v * 3, w * 3), 1, sd), w * (k if abs(k - 1) < .1 else .9) + .012 * nz((u * 3, v * 3, w * 3), 1, sd + 9)) for v, w in sec] for u, k in st]
            V = [q for g in rings for q in g]; F = []
            cand = [(i * 8 + k, i * 8 + (k + 1) % 8, i * 8 + 8 + (k + 1) % 8, i * 8 + 8 + k) for i in range(6) for k in range(8)] + [tuple(range(48, 56)), tuple(range(8))[::-1]]
            for f in cand:
                m = sum((V[i] for i in f), V3((0, 0, 0))) / len(f); n = (V[f[1]] - V[f[0]]).cross(V[f[-1]] - V[f[0]]).normalized()
                if (n.z < -.8 and m.z < .1) or self.inside(m + n * .06, me): continue
                F.append(f)
                if len(f) == 4 and abs(n.x) + abs(n.y) + abs(n.z) > 1.25: E.append((V[f[0]], V[f[3]], n))      # the round edges bristle
                elif len(f) == 8: E += [(V[f[k]], V[f[(k + 1) % 8]], n) for k in range(8)]
            used = sorted({i for f in F for i in f}); re = {o: k for k, o in enumerate(used)}
            if not F: continue
            col = r.choice(HAY)
            def fn(q, n, k, sd=sd):
                w = float(sm(.42, .0, q[2] + .10 * nz(q, 3, sd))) * damp; k = k * (1 - w) + k * lin('#a07a52') * w
                if frost:
                    f = frost * float(sm(-.1, .7, -n[1] * .5 + n[0] * .6 + .35 * nz(q, 2.2, 3))) * float(sm(.2, 1.2, q[2])); k = k * (1 - f) + lin('#f4f7ff') * f
                return k
            p.mesh([V[i] for i in used], [tuple(re[i] for i in f) for f in F], STRAW, col, smooth=55, wear=0, dirt=0, vary=.10, fn=fn)
            for i in (2, 4):                                    # two lines of twine, cinched in
                if not tw and i == 2: continue
                for k in range(8):
                    q0, q1 = rings[i][k], rings[i][(k + 1) % 8]; n = (rings[i + 1][k] - q0).cross(q1 - q0).normalized(); n = -n if n.dot((q0 + q1) / 2 - c) < 0 else n
                    if (n.z < -.8) or self.inside((q0 + q1) / 2 + n * .06, me): continue
                    t = (q1 - q0).normalized() * .004; self.bits.strip([q0 - t, q1 + t], .026, n, TWINE, off=.010)
        w = [(q1 - q0).length for q0, q1, _n in E]
        for q0, q1, n in r.choices(E, weights=w, k=straws):
            q = q0.lerp(q1, r.random()); d = (n + V3((r.uniform(-.8, .8), r.uniform(-.8, .8), r.uniform(-.9, .5)))).normalized(); self.straw(q - d * .02, d, r.uniform(.05, .125))
        return self

    def straw(self, q, d, L, w=.011):
        r = self.p.rnd; s = d.cross(V3((r.uniform(-1, 1), r.uniform(-1, 1), 1))).normalized() * w / 2; col = r.choice(['#f6dfa0', '#eccb7c', '#dcb35f', '#fbeabc'])
        self.bits.face([q - s, q + s, q + d * L], col)

    def litter(self, n, hx, hy, out=.38):
        r = self.p.rnd
        for _ in range(n):
            t = r.random() * 2 * pi; k = 1 / max(abs(cos(t)) , abs(sin(t))); x, y = cos(t) * k * hx, sin(t) * k * hy; o = r.uniform(.05, out); l = math.hypot(x, y)
            q = V3((x + o * (cos(t) + .3 * np.sign(x)), y + o * np.sign(y) * (abs(y) >= hy * .99), max(.02, .10 * (1 - o / out)) + .02)); d = V3((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.1, .2))).normalized(); self.straw(q, d, r.uniform(.09, .18), .012)


def lc_hay_low():
    p = Prop('lc_hay_low', kind='prop', seed=21); r = p.rnd; h = Hay(p); H = .50
    for k in range(3):
        for s in (-1, 1): h.bale((-1.0 + k + r.uniform(-.004, .004), s * .25, H / 2), (1.0, .50, H + .01), r.uniform(-1.2, 1.2))
    x = -1.5
    for w in (.5, 1.0, .5, 1.0):
        z = H * 1.5 + r.uniform(-.01, .006)
        if w == .5: h.bale((x + w / 2, r.uniform(-.012, .012), z), (.5, 1.0, H), r.uniform(-1.6, 1.6))
        else:
            for s in (-1, 1): h.bale((x + w / 2, s * .25, z), (1.0, .50, H), r.uniform(-1.4, 1.4))
        x += w
    h.build(330); h.litter(46, 1.5, .5)
    # race banner along the front: red cloth, stapled, chevrons that point the wrong way at one end
    b = h.bits; f = lambda x, v: V3((x, -.535 - .014 * sin(x * 9) * (1 - v) - .006, .70 + .115 * (2 * v - 1) - .028 * abs(sin((x + 1.44) / .72 * pi)) + .01 * sin(x * 3)))
    X = np.linspace(-1.44, 1.44, 17)
    for i in range(16):
        q = [f(X[i], 0), f(X[i + 1], 0), f(X[i + 1], 1), f(X[i], 1)]; n = (q[1] - q[0]).cross(q[3] - q[0]).normalized(); b.face(q, mix('#d62a22', '#a81c1a', .5 + .5 * sin(X[i] * 9 + 1)), n)
    for k in range(7):
        x = -1.23 + k * .41; s = -1 if k == 6 else 1; F = lambda u, v: f(x + s * u, v) + V3((0, -.005, 0))
        for v0, v1 in ((.10, .5), (.5, .90)):
            u0, u1 = (-.05, .05) if v0 < .3 else (.05, -.05); q = [F(u0, v0), F(u0 + .075, v0), F(u1 + .075, v1), F(u1, v1)]; b.face(q if s > 0 else q[::-1], '#fbf3e4', (0, -1, 0))
    for x in np.linspace(-1.40, 1.40, 5): b.face([f(x - .025, .93) + V3((0, -.007, 0)), f(x + .025, .93) + V3((0, -.007, 0)), f(x + .025, 1.02) + V3((0, -.007, 0)), f(x - .025, 1.02) + V3((0, -.007, 0))], '#7c858f', (0, -1, 0))
    bales = list(p.parts); p.box((2.86, .86, .90), STRAW, '#8a6a3a', at=(0, 0, .5), bevel=0, wear=0); b.put(p, vary=.03, ao=.45)
    p.snow_cap(bales, depth=.105, overhang=.30, bridge=1.0, tris=620, smooth=1.3)
    skirt(p, 1.5, .5, .15, .40, 44); p.finish(ao_reach=.5, dirt_height=.3)


def lc_hay_tall():
    p = Prop('lc_hay_tall', kind='prop', seed=33); r = p.rnd; h = Hay(p); H = .472; D = .275
    for c in range(4):
        z = H * (c + .5)
        if c % 2 == 0:
            for x in (-.65, .65):
                for s in (-1, 1):
                    cut = c == 2 and x > 0 and s < 0             # its twine has given up
                    h.bale((x + r.uniform(-.006, .006), s * D - (.03 if c == 0 and x < 0 and s < 0 else 0), z), (1.3, .55, H + .008), r.uniform(-.9, .9), twine=not cut)
        else:
            h.bale((-.975, 0, z), (.65, 1.10, H + .008), r.uniform(-1.2, 1.2)); h.bale((.975, 0, z), (.65, 1.10, H + .008), r.uniform(-1.2, 1.2))
            for s in (-1, 1): h.bale((0, s * D, z), (1.3, .55, H + .008), r.uniform(-.9, .9))
    h.build(230, frost=.22); h.litter(26, 1.3, .55); b = h.bits
    for k in range(95):                                          # the beard under the burst bale
        x = .34 + r.gauss(0, .16); h.straw(V3((x, -.555 - r.uniform(0, .03), H * 2 + .20 + r.uniform(-.16, .12))), V3((r.uniform(-.35, .35), -.10, -1)).normalized(), r.uniform(.14, .34), .014)
    b.strip([V3((.33, -.56, H * 2 + .43)), V3((.30, -.59, H * 2 + .24)), V3((.37, -.60, H * 2 + .02)), V3((.33, -.585, H * 2 - .16))], .022, (0, -1, 0), TWINE, off=.01)
    bales = list(p.parts)
    # ski pole, stabbed in and leaning tight against the stack
    p.tube([(-.62, -.585, .02), (-.78, -.575, .62), (-.92, -.57, 1.18)], .013, 'srf_cloth', '#1fa79c', seg=5, wear=0, dirt=0, smooth=80)
    p.tube([(-.92, -.57, 1.17), (-.955, -.57, 1.30)], .021, 'srf_cloth', '#23262c', seg=6, wear=0, dirt=0); b.strip([V3((-.95, -.59, 1.28)), V3((-1.03, -.60, 1.16)), V3((-1.00, -.60, 1.04)), V3((-.94, -.595, 1.12)), V3((-.945, -.59, 1.27))], .02, (0, -1, 0), '#23262c')
    p.lathe([(.055, -.006), (.062, .004), (.012, .014)], 'srf_cloth', '#23262c', at=(-.65, -.585, .16), rot=(0, -14, 0), seg=8, wear=0, dirt=0)
    # somebody is in there: one mitten, waving
    m = dict(wear=0, dirt=0, smooth=80); at = V3((-.10, -.60, H * 3 + .02))
    p.tube([at + V3((.02, .08, -.02)), at + V3((0, -.02, .03)), at + V3((-.005, -.035, .06))], [.046, .050, .054], 'srf_cloth', '#f6ead2', seg=8, **m)
    p.blob(1, 'srf_cloth', '#ff6f52', at=at + V3((-.012, -.035, .135)), rot=(8, -10, 0), scale=(.062, .036, .088), sub=1, amp=0, **m); p.blob(1, 'srf_cloth', '#ff6f52', at=at + V3((.052, -.035, .105)), rot=(0, 42, 0), scale=(.026, .026, .052), sub=1, amp=0, **m)
    p.box((2.46, .96, 1.78), STRAW, '#8a6a3a', at=(0, 0, .93), bevel=0, wear=0); b.put(p, vary=.03, ao=.45)
    p.snow_cap(bales, depth=.115, overhang=.30, bridge=1.0, tris=430, smooth=1.3)
    skirt(p, 1.3, .55, .17, .42, 40); p.finish(ao_reach=.6, dirt_height=.3)


# ---------------------------------------------------------------- rolled-up netting
def lc_net_roll():
    p = Prop('lc_net_roll', kind='prop', seed=5); r = p.rnd; PL, ORG = 'srf_plastic', '#ff5a1c'
    def sec(t, x, o=0.0, k=1.0):                                 # squared-off roll: point at angle t (0 = +Y, quarter turn = up)
        c, s = cos(t), sin(t); e = .62; y, z = np.sign(c) * abs(c) ** e, np.sign(s) * abs(s) ** e
        d = 1 - .055 * sum(math.exp(-((x - q) / .10) ** 2) for q in (-.88, 0, .88)) + .035 * nz((x * 1.6, y * 1.2, z * 1.2), 1.4, 3)
        return V3((x, (y * .415 * d + (o * y)) * k, .535 + (z * .415 * d + o * z) * k))
    M = 16; xs = [-1.38, -1.33, -1.0, -.88, -.76, -.45, -.12, 0, .12, .45, .76, .88, 1.0, 1.33, 1.38]
    V = [sec(2 * pi * k / M, x, 0, .95 if abs(x) > 1.36 else 1) for x in xs for k in range(M)]
    F = [(i * M + k, i * M + M + k, i * M + M + (k + 1) % M, i * M + (k + 1) % M)[::-1] for i in range(len(xs) - 1) for k in range(M)]
    sun = lambda q, n, c: c + (lin('#ffb489') - c) * .55 * float(sm(.2, .95, n[2]))
    core = p.mesh(V, F, 'srf_knit', '#b8431a', smooth=70, wear=0, dirt=.35, fn=sun, bottom='#7c2c16')
    B = Bag(PL)
    for s in (-1, 1):                                            # the ends: dark layers, and the net's edge winding inwards
        q = [sec(2 * pi * k / M, s * 1.38, 0, .95) for k in range(M)]; p.mesh(q, [tuple(range(M)) if s > 0 else tuple(range(M))[::-1]], 'srf_knit', '#5f2414', wear=0, dirt=0)
        T = np.linspace(0, 4.6 * 2 * pi, 64); pts = [sec(t * s + .5, s * 1.392, 0, .90 * (1 - t / T[-1]) + .10 + .012 * sin(t * 3.1)) for t in T]
        B.strip([V3((s * 1.392, q.y, q.z)) for q in pts], .040, (s, 0, 0), lambda i: mix('#ff6a28', '#d8430f', .5 + .5 * sin(i * 1.7)))
    # the weave: two families of flat strips running round the roll on the slant
    g, N = .175, 34; ang = np.linspace(-.24, pi + .24, N); arc = [0]
    for i in range(1, N): arc.append(arc[-1] + (sec(ang[i], .4) - sec(ang[i - 1], .4)).length)
    for d in (-1, 1):
        for j in range(-int(arc[-1] / g) - 9, int((arc[-1] + 1.5) / g) + 9):
            run = []
            for i in list(range(0, N - 1, 2)) + [N - 1]:
                x = j * g + d * arc[i]
                if abs(x) < 1.36: run.append((x, i))
            if len(run) < 2: continue
            pt = [sec(ang[i], x, .012 + .003 * d) for x, i in run]; ns = [V3((0, cos(ang[i]), sin(ang[i]))) for x, i in run]
            B.strip(pt, .030, ns, lambda i, ns=ns: mix(ORG, '#ffb088', .6 * float(sm(.2, 1, ns[i].z))))
    # a race bib, taken by the net at speed
    bib = lambda u, v, o=.032: (lambda q: q)(sec(pi - .52 + v * .92, .40 + u, o)); C = Bag(PL)
    for i in range(3):
        for j in range(2):
            q = [bib(-.2 + .4 * a / 2, 1 - b / 3) for a, b in ((j, i + 1), (j + 1, i + 1), (j + 1, i), (j, i))][::-1]; C.face(q, '#fffdf6')
    for ln, x0 in (([(0, .75), (.2, 1), (.2, 0)], -.12), ([(0, .9), (.3, 1), (.5, .76), (.2, .53), (.54, .27), (.28, 0), (0, .12)], .02)):
        pt = [bib(x0 + u * .22, .20 + (1 - v) * .60, .038) for u, v in ln]; C.strip(pt[::1], .040, (0, -1, .1), '#20242c')
    C.F and C.put(p, vary=0)
    # poles, strapped along the front shoulder
    for k, t in enumerate((2.30, 2.18, 2.06, 1.94, 2.12)):
        o = .034 if k < 4 else .078; x0, x1 = -1.30 + r.uniform(-.06, .05), 1.31 + r.uniform(-.05, .06); q0, q1 = sec(t, -.5, o), sec(t, .5, o); y, z = (q0.y + q1.y) / 2, (q0.z + q1.z) / 2
        p.tube([(x0, y, z), (0, y - .004, z - .006), (x1, y, z)], .023, PL, '#f4f2ea', seg=6, wear=0, dirt=0, smooth=80); p.tube([(x1 - .30, y, z), (x1 - .16, y, z)], .025, PL, '#e23b2a' if k % 2 else '#2c3140', seg=6, caps=False, wear=0, dirt=0, smooth=80)
    for x in (-.88, 0, .88):                                      # blue webbing and its buckles
        T = np.linspace(-.6, pi + .6, 17); bump = lambda t: .030 + .062 * math.exp(-((t - 2.12) / .26) ** 2)
        B.strip([sec(t, x + .008 * sin(t * 5), bump(t)) for t in T], .062, [V3((0, cos(t), sin(t))) for t in T], lambda i: '#2458b8' if i % 5 else '#2f6ad0')
        q = sec(2.62, x, .045); p.box((.085, .03, .075), PL, '#c3cad2', at=q, rot=(12, 0, 0), bevel=.01, wear=.5, dirt=0)
    for x in (-.86, .86): p.box((.17, .88, .13), 'srf_wood', '#8a6848', at=(x, 0, .062), rot=(0, 0, r.uniform(-3, 3)), bevel=.014, wonky=.006, wear=.7)
    for x0, y0, w in ((-1.12, -.47, .14), (.30, -.485, .17), (.62, .475, .14)):                               # slack loops lying on the snow
        T = np.linspace(0, 2 * pi, 11); B.strip([V3((x0 + w * cos(t), y0 + .075 * sin(t), .15 + .02 * sin(2 * t))) for t in T], .024, (0, 0, 1), ORG)
    B.put(p, vary=.04, fn=None)
    p.snow_cap([core], depth=.085, overhang=.2, angle=38, tris=360, patchy=.12)
    lumps = [(x, y, .02, .24, .17, .135 + r.uniform(-.02, .03)) for x in np.linspace(-1.22, 1.22, 9) for y in (-.27, .27)] + [(x, 0, .05, .3, .3, .16) for x in np.linspace(-1.1, 1.1, 6)]
    p.snow_lumps(lumps, blend=.10, rough=.02, tris=260); p.finish(ao_reach=.45, dirt_height=.3)


# ---------------------------------------------------------------- snow gun
def lc_snow_gun():
    p = Prop('lc_snow_gun', kind='prop', seed=17); r = p.rnd; a = p.sculta(); YEL, DK, ICE = '#f7b41c', '#2a2d33', 'srfw_ice'
    p.paint(a['cheeks'], color=YEL, wear=.8); p.paint(a['housing'], bottom='#23425f', wear=.8); p.paint([a['skids'], a['deck'], a['arms'], a['turn']], wear=.6)
    Mx = Matrix.Translation((0, 0, 1.54)) @ Matrix.Rotation(math.radians(83), 4, 'X'); L = lambda x, y, z: Mx @ V3((x, y, z))          # local z runs out of the mouth, local y is up
    nl = lambda x, y, z=0: (Mx.to_3x3() @ V3((x, y, z))).normalized(); rot, at = (83, 0, 0), (0, 0, 1.54); P2 = lambda t, R, z: L(R * cos(t), R * sin(t), z)
    kw = dict(at=at, rot=rot, seg=20, smooth=42, dirt=0)
    barrel = p.lathe([(.47, -.80), (.52, -.86), (.565, -.80), (.52, -.60), (.515, .12), (.555, .34), (.575, .74), (.60, .80), (.54, .87), (.48, .40)], PAINT, YEL, wear=.5, vary=.06, **kw)
    p.lathe([(.485, .42), (1e-3, .42)], PAINT, '#16181d', wear=0, **kw); p.lathe([(1e-3, -.79), (.48, -.79)], PAINT, '#14161a', wear=0, **kw)
    B = Bag(PAINT); T = lambda n, o=0: [2 * pi * k / n + o for k in range(n)]
    for t in T(7):                                               # fan blades with a scimitar twist
        q = [P2(t, .11, .56), P2(t + .55, .11, .46), P2(t + .62, .46, .46), P2(t + .22, .47, .60)]; B.face(q, ['#6d747e', '#3b4048', '#4a505a', '#aab2bb'])
    p.lathe([(.15, .44), (.145, .60), (.08, .70), (1e-3, .73)], PAINT, '#d8402a', at=at, rot=rot, seg=10, smooth=60, dirt=0)
    for R0 in (.19, .30, .41): B.strip([P2(t, R0, .80) for t in T(18)], .016, nl(0, 0, 1), '#5a616b', closed=True)
    for t in T(10, .2): B.strip([P2(t, .13, .795), P2(t, .52, .795)], .018, nl(0, 0, 1), '#4a5059')
    for R0 in (.16, .27, .38): B.strip([P2(t, R0, -.80) for t in T(16)], .018, nl(0, 0, -1), '#79818b', closed=True)
    for t in T(12): B.strip([P2(t, .05, -.805), P2(t, .49, -.805)], .016, nl(0, 0, -1), '#79818b')
    for t in T(14, .1):                                          # brass nozzles on the ring
        c, n = P2(t, .57, .855), (nl(-cos(t) * .25, -sin(t) * .25, 1)); u = n.orthogonal().normalized(); v = n.cross(u); q = [c + (u * cos(k) + v * sin(k)) * .026 for k in T(4)]; e = [c + n * .055 + (u * cos(k) + v * sin(k)) * .015 for k in T(4)]
        for k in range(4): B.face([q[k], q[(k + 1) % 4], e[(k + 1) % 4], e[k]], '#d6a24a' if k % 2 else '#b9832f')
        B.face(e, '#f3d08a')
    # nose art: a grin, and two eyes that have seen the whole season
    out = lambda t, z, o=.006: P2(t, float(np.interp(z, [-.66, -.60, .12, .34, .74], [.555, .52, .515, .555, .575])) + o, z); ng = lambda t: nl(cos(t), sin(t))
    A = np.linspace(pi * 1.0 + .18, 2 * pi - .18, 16)
    for t0, t1 in zip(A, A[1:]):
        B.face([out(t0, .72), out(t1, .72), out(t1, .40), out(t0, .40)][::-1], '#8e1f1a', [ng(t0), ng(t1), ng(t1), ng(t0)][::-1]); tm = (t0 + t1) / 2
        B.face([out(t0, .725, .011), out(t1, .725, .011), out(tm, .575, .011)][::-1], '#fffaf0', ng(tm)); B.face([out(t0, .395, .011), out(tm, .53, .011), out(t1, .395, .011)][::-1], '#fffaf0', ng(tm))
    for s in (-1, 1):
        t0 = pi / 2 - s * 1.02
        for R0, c, o, dt, dz in ((.105, '#fffaf0', .012, 0, 0), (.048, '#15171b', .017, .03 * s, .03)):
            q = [out(t0 + dt + R0 * cos(k) / .555, .56 + dz + R0 * 1.15 * sin(k), o) for k in T(10)]; n = ng(t0 + dt); q = q if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) > 0 else q[::-1]; B.face(q, c, n)
        q = [out(t0 + s * .24, .44, .03), out(t0 + s * .13, .70, .03), out(t0 + s * .05, .70, .03), out(t0 + s * .16, .42, .03)]; n = ng(t0 + s * .1); q = q if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) > 0 else q[::-1]; B.face(q, '#1b1d22', n)      # cross eyebrows
    # hose reel at the front, a tail of hose, brass couplings, the lamp
    prof = [(.10, -.66)]
    for k in range(6): prof += [(.245, -.63 + k * .21), (.305, -.525 + k * .21)]
    prof += [(.245, .63), (.10, .66)]
    p.lathe(prof, PAINT, '#2a7fd0', at=(0, -.55, .50), rot=(0, 90, 0), seg=10, smooth=28, wear=0, dirt=.2, vary=.04)
    for s in (-1, 1): p.cyl(.33, .03, PAINT, '#d9dde0', at=(s * .665, -.55, .50), rot=(0, 90, 0), seg=12, bevel=0, wear=.4, dirt=.2)
    p.tube([(.40, -.84, .56), (.46, -.90, .34), (.62, -.92, .20), (.86, -.80, .19), (.90, -.40, .20), (.90, .30, .20)], .042, PAINT, '#2a7fd0', seg=6, wear=0, dirt=0, smooth=80)
    p.tube([(-.50, .94, .30), (-.60, .97, .62), (-.52, .74, 1.02), (-.42, .50, 1.20)], .040, PAINT, '#2a7fd0', seg=6, wear=0, dirt=0, smooth=80)
    for c, ro in (((.90, -.12, .20), (90, 0, 0)), ((-.60, .965, .60), (0, 0, 0))): p.cyl(.060, .10, PAINT, '#d6a24a', at=c, rot=ro, seg=6, bevel=0, wear=.8, dirt=0)
    B.put(p, vary=.04)
    p.cyl(.055, .05, PAINT, DK, at=(.62, -.02, .825), seg=8, bevel=0, dirt=0); p.lathe([(.040, 0), (.040, .05), (.024, .078), (1e-3, .085)], 'glow_7dffb0', '#ffffff', at=(.62, -.02, .845), seg=10, smooth=80)
    # ice round the mouth
    ts = T(20); w = dict(wear=0, dirt=0, smooth=80)
    q = [P2(t, .595 + .012 * sin(t * 7), .83 + .02 * sin(t * 5)) for t in ts + [ts[0]]]; p.tube(q, [.020 + .030 * abs(nz((cos(t) * 2, sin(t) * 2, 1), 1.5, 2)) + .012 * (sin(t) > .3) for t in ts] + [.03], ICE, '#d5ecf8', seg=4, caps=False, **w)
    for k in range(9):
        t = pi * 1.12 + k * pi * .76 / 8; c = P2(t, .60, .83); n = r.uniform(.10, .26) * (.65 + .5 * abs(cos(t))); p.tube([c + V3((0, 0, .02)), c - V3((0, 0, n * .45)), c - V3((0, 0, n))], [.024, .014, .001], ICE, '#cfe8f6', seg=4, caps=False, **w)
    p.snow_cap([barrel], depth=.055, overhang=.2, angle=40, tris=190)
    p.snow_cap([a['housing'], a['deck'], a['cheeks']], depth=.09, overhang=.25, tris=230, under=[barrel])
    skirt(p, .90, .93, .27, .36, 28); p.finish(ao_reach=.6, dirt_height=.35)


# ---------------------------------------------------------------- ski rack
def lc_ski_rack():
    p = Prop('lc_ski_rack', kind='prop', seed=14); r = p.rnd; S = Bag(PAINT); W = Bag(WOOD); K = 'srf_cloth'
    TEAL, MUS, COR, CRM, PLUM, NAVY = '#1c9c98', '#f0b02c', '#f2644c', '#f7ead0', '#6e2f66', '#24344f'
    SCH = [(TEAL, CRM, COR), (MUS, NAVY, CRM), (COR, CRM, PLUM), (CRM, TEAL, MUS), (PLUM, MUS, COR), (NAVY, COR, CRM), (TEAL, MUS, NAVY), (COR, MUS, TEAL)]
    lean = lambda z: .355 - .105 * z                              # how far from the middle the front of a ski is at height z
    def ski(bag, side, x, h, w, cols, m, wood=False, bind=True, split=.5):
        """One ski standing up. m = -1 / 1: which of the pair, mirrors the slant of the pattern."""
        zs = [0, .30, .47, .64, .80, .925, 1]; ws = [.92, .84, .82, .88, 1.0, .82, .28]; sk = [0, .05, .05, .05, .04, 0, 0]
        def pt(i, e, d=0.0):                                      # e = -1 / 1 left or right edge as seen from outside
            z = zs[i] * h + sk[i] * e * m; y = lean(z) + (.045 * ((zs[i] - .80) / .2) ** 2 if zs[i] > .8 else 0) - d; return V3((side * -1 * (x + e * w / 2 * ws[i]) * -1 if side > 0 else (x + e * w / 2 * ws[i]), -side * y, z))
        for i in range(6):
            q = [pt(i, -1), pt(i, 1), pt(i + 1, 1), pt(i + 1, -1)]; q = q if side > 0 else q[::-1]; c = cols[i]
            bag.face(q, c)
        for e in (-1, 1):
            for i, j in ((0, 4), (4, 6)):
                q = [pt(i, e), pt(i, e, .035), pt(j, e, .035), pt(j, e)]; q = q if side * e > 0 else q[::-1]; bag.face(q, '#c9ced4' if not wood else '#5c3d26')
        if bind:
            zb = .42 * h
            for z0, z1, c in ((zb, zb + .07, '#23262c'), (zb + .20, zb + .25, '#23262c')):
                P = lambda u, z, d: V3((x + u * w * .40, -side * (lean(z) + d), z)); f = [P(-1, z0, .035), P(1, z0, .035), P(1, z1, .028), P(-1, z1, .028)]; g = [P(-1, z0, 0), P(1, z0, 0), P(1, z1, 0), P(-1, z1, 0)]
                for q in ([f[0], f[1], f[2], f[3]], [f[3], f[2], g[2], g[3]]): bag.face(q if side > 0 else q[::-1], c)
        return pt(6, 0)
    tips = []
    for side in (1, -1):
        x = -1.475; k = 0; wide = 2.95 / 14
        while k < 14:
            if side > 0 and k == 9:                               # one snowboard among them, with a face
                w, h, c = .30, 1.70, x + wide * .75; n = 7; T0 = np.linspace(0, pi, n)
                pts = [(-w / 2, .0), (w / 2, .0), (w / 2 * .88, .8)] + [(w / 2 * cos(t), h - .18 + .18 * sin(t)) for t in T0] + [(-w / 2 * .88, .8)]
                S.face([V3((c + u, -(lean(z) + .012), z)) for u, z in pts], PLUM, (0, -1, -.1)); Y = lambda u, z, o: V3((c + u, -(lean(z) + .012 + o), z))
                for i in range(len(pts)):
                    q0, q1 = pts[i], pts[(i + 1) % len(pts)]; S.face([Y(*q0, 0), Y(*q0, -.04), Y(*q1, -.04), Y(*q1, 0)], CRM)
                for u in (-.055, .055): S.face([Y(u + .032 * cos(t), 1.36 + .042 * sin(t), .004) for t in np.arange(8) * pi / 4], CRM); S.face([Y(u + .012, 1.345 + 0, .007), Y(u + .030, 1.36, .007), Y(u + .012, 1.375, .007), Y(u - .006, 1.36, .007)], NAVY)
                S.face([Y(-.075, 1.24, .004), Y(-.03, 1.205, .004), Y(.03, 1.205, .004), Y(.075, 1.24, .004)], MUS); S.strip([Y(-.12, .34, 0), Y(.12, .52, 0)], .10, (0, -1, 0), COR, off=.005); S.strip([Y(-.12, .16, 0), Y(.12, .34, 0)], .05, (0, -1, 0), MUS, off=.005)
                for zb in (.62, 1.0): S.beam(Y(-.11, zb, .02), Y(.11, zb, .02), .10, .05, up=(0, -1, 0), color='#23262c', skip='b')
                tips.append((c, -(lean(h)), h)); x += wide * 1.5; k += 1.5
                if k % 1: x += 0
                continue
            c = x + wide / 2; h = r.uniform(1.60, 1.785); old = (side, int(k)) in ((1, 3), (-1, 6), (-1, 11)); kid = (side, int(k)) == (-1, 3)
            A, Bc, C = r.choice(SCH) if not old else ('#a8713c', '#a8713c', '#8a5527')
            pat = r.choice([[A, A, Bc, A, C, A], [A, Bc, A, Bc, A, C], [A, A, A, Bc, C, Bc], [Bc, C, A, A, A, Bc], [A, C, C, A, Bc, A]]) if not old else [mix(A, C, r.random() * .6) for _ in range(6)]
            if kid: h = 1.60
            for m in (-1, 1):
                if kid:                                            # child's skis hang from a peg, clear of the ground, spots and all
                    pass
                q = ski(W if old else S, side, c + m * wide * .245, h, wide * .455, pat, m, wood=old, bind=not old)
                if old:
                    zb = .46 * h; P = lambda u, z, o=.004: V3((c + m * wide * .245 + u, -side * (lean(z) + o), z)); f = [P(-.047, zb), P(.047, zb), P(.047, zb + .06), P(-.047, zb + .06)]; W.face(f if side > 0 else f[::-1], '#4a2c1c'); f = [P(-.043, h * .82), P(.043, h * .82), P(.043, h * .85), P(-.043, h * .85)]; W.face(f if side > 0 else f[::-1], '#c23a2c')
            tips.append((c, q.y, h)); x += wide; k += 1
    # frame: two A ends, rails, the board that shuts out the light
    for s in (-1, 1):
        for e in (-1, 1): W.beam((s * 1.555, e * .345, 0), (s * 1.555, e * .10, 1.68), .085, .11, up=(0, 1, 0), color=mix('#a9713f', '#8c5930', r.random()), skip='s', b2=.014)
        W.beam((s * 1.585, -.27, .52), (s * 1.585, .27, .52), .05, .12, color='#8c5930'); W.beam((s * 1.53, -.30, .24), (s * 1.53, .30, .24), .06, .52, color='#6f4727', skip='se')
        W.face([V3((s * 1.51, -s * -.32, 0)), V3((s * 1.51, s * -.32 * -1 * -1, 0)), V3((s * 1.51, s * -.17 * -1 * -1, 1.6)), V3((s * 1.51, s * .17, 1.6))][::-1], '#6f4727', (s, 0, 0))
    W.beam((-1.62, 0, 1.685), (1.62, 0, 1.685), .20, .11, color='#b07a45', b2=.016)
    for e in (-1, 1):
        q = [V3((-1.52, e * -(lean(0) - .03), 0)), V3((1.52, e * -(lean(0) - .03), 0)), V3((1.52, e * -.095, 1.68)), V3((-1.52, e * -.095, 1.68))]; W.face(q if e > 0 else q[::-1], '#5a3a22')
    S.put(p, vary=.03, dirt=.25); rack = W.put(p, vary=.06, dirt=.5)
    # poles hanging by their straps, one lost glove on a pole basket
    for side, x, c in ((1, -.62, TEAL), (1, -.55, TEAL), (-1, .28, COR), (-1, .36, COR)):
        y = -side * (lean(1.0) + .035); p.tube([(x, y - side * .0, 1.52), (x + .05, -side * (lean(.4) + .03), .34)], .011, PAINT, c, seg=5, wear=0, dirt=0, smooth=80); p.tube([(x, y, 1.62), (x, y, 1.50)], .019, PAINT, '#23262c', seg=5, wear=0, dirt=0, smooth=80)
        p.lathe([(.045, 0), (.048, .01), (.01, .02)], PAINT, '#23262c', at=(x + .045, -side * (lean(.45) + .03), .43), seg=7, wear=0, dirt=0)
    g = V3((1.02, -.285, 1.10)); kw = dict(wear=0, dirt=0, smooth=80)
    p.blob(1, K, COR, at=g, rot=(6, 0, 8), scale=(.060, .034, .080), sub=1, amp=0, **kw); p.blob(1, K, COR, at=g + V3((-.060, 0, .015)), rot=(0, -40, 0), scale=(.022, .024, .05), sub=1, amp=0, **kw); p.tube([g + V3((0, 0, -.06)), g + V3((0, 0, -.125))], [.044, .050], K, CRM, seg=8, **kw); p.tube([g + V3((.02, .01, -.10)), g + V3((.05, .03, .10)), g + V3((.04, .05, .28))], .006, K, CRM, seg=4, caps=False, **kw)
    # snow: on the crossbar, on the tips, packed at the feet
    top = p.box((3.2, .30, .05), WOOD, '#8c5930', at=(0, 0, 1.725), bevel=0); p.snow_cap([top], depth=.085, overhang=.15, tris=260); p.drop(top)
    for x, y, z in tips:
        if z < 1.77 and r.random() < .25: p.blob(1, SNOW, SNOW_TOP, at=(x + r.uniform(-.02, .02), y * .93, z + .004), scale=(r.uniform(.055, .085), .036, r.uniform(.022, .034)), sub=1, amp=.12, snow=1, wear=0, dirt=0, vary=0, smooth=180)
    q = p.box((3.1, .70, .10), WOOD, '#000000', at=(0, 0, .05), bevel=0); skirt(p, 1.60, .36, .15, .34, 36); p.drop(q)
    p.finish(ao_reach=.4, dirt_height=.3)


# ---------------------------------------------------------------- windbreak
def lc_windbreak():
    p = Prop('lc_windbreak', kind='prop', seed=9); r = p.rnd; W = Bag(WOOD); TM = 'team_wood'; HON = ['#f0bd74', '#e6ad62', '#f6ca88', '#dca057']
    posts = [-3.17, -1.07, 1.07, 3.17]; edge = 'b,rb,bl,r,l,s,e'; G = Bag('glow_ffb45a'); Tm = Bag(TM)
    for s in (-1, 1):                                             # s = -1: the front
        n = V3((0, s, 0)); xa, xb = (-1, 1) if s < 0 else (1, -1)
        bays = [(posts[i] + .10, posts[i + 1] - .10) for i in range(3)]
        for bi, (x0, x1) in enumerate(bays):
            z = .50; rows = [.205, .20, .21, .19, .205, .20, .21]
            for i, h in enumerate(rows):                          # planks lie flush and overlap in depth, so there is never a gap
                o = .135 + r.uniform(0, .010); t = r.uniform(-.004, .004); a, b = (x0, x1) if s < 0 else (x1, x0); col = mix(r.choice(HON), '#c98c4c', r.random() * .35)
                (Tm if i == 5 else W).beam((a, s * (o - .03), z + h / 2 + t), (b, s * (o - .03), z + h / 2 - t), h + .004, .06, up=n, color='#f4f0ea' if i == 5 else col, skip='b,rb,bl,s,e' if i == 6 else edge, b2=.012); z += h
            for i, z in enumerate((.12, .335)):                   # front of the bench
                a, b = (x0, x1) if s < 0 else (x1, x0); W.beam((a, s * .20, z), (b, s * .20, z), .225, .06, up=n, color=mix(r.choice(HON), '#8c5b30', .5), skip=edge, b2=.012)
            for k in range(3): W.beam((x0, s * (.152 + k * .042), .470 + r.uniform(-.003, .003)), (x1, s * (.152 + k * .042), .470), .036, .035, color=r.choice(HON), skip='b,s,e')       # seat slats
            W.face([V3((x0, s * .13, .45)), V3((x1, s * .13, .45)), V3((x1, s * .25, .45)), V3((x0, s * .25, .45))] if s > 0 else [V3((x0, s * .25, .45)), V3((x1, s * .25, .45)), V3((x1, s * .13, .45)), V3((x0, s * .13, .45))], '#4c3018')
            # pennants on a line under the rail
            N = 8
            sagz = lambda u: 1.90 - .085 * (1 - (2 * u - 1) ** 2); X = lambda u: x0 + (x1 - x0) * u; y = s * .178
            W.strip([V3((X(u), y, sagz(u))) for u in np.linspace(0, 1, 6)], .014, n, '#f3e6cc')
            for k in range(N):
                u0, u1, um = (k + .08) / N, (k + .92) / N, (k + .5) / N + r.uniform(-.01, .01); q = [V3((X(u0), y, sagz(u0))), V3((X(um), y + s * .012, sagz(um) - .20)), V3((X(u1), y, sagz(u1)))]
                (Tm if k % 2 == 0 else W).face(q if s < 0 else q[::-1], '#ffffff' if k % 2 == 0 else '#f7ecd6', n)
            # snowflakes sawn out of the boards: dark behind, a pale cut edge
            if (bi == 1) == (s < 0):
                c = V3(((x0 + x1) / 2, s * .1475, 1.13)); rt = V3((-s, 0, 0)); Rr = .37
                for k in range(6):
                    t = k * pi / 3 + pi / 6; d, e = rt * cos(t) + UP * sin(t), rt * -sin(t) + UP * cos(t)
                    ln = [[c + d * .035, c + d * Rr]] + [[c + d * (q * Rr), c + d * (q * Rr + l) + e * l * v] for q, l in ((.42, .105), (.68, .085)) for v in (-.95, .95)]
                    for g in ln: W.strip([g[0] - UP * .007, g[1] - UP * .007], .040, n, '#f0c589', off=.0015); W.strip(g, .034, n, '#1c120c', off=.004)
    for x in posts:                                               # chunky posts, chamfered, right through the wall
        W.beam((x, 0, 0), (x, 0, 1.93), .26, .49, up=(0, 1, 0), color=mix('#d59a58', '#bb8044', r.random()), skip='s,e', b2=.03)
        for s in (-1, 1):
            for z in (.30, 1.72):
                q = V3((x, s * .247, z)); W.face([q + V3((.035 * cos(t), 0, .035 * sin(t) * -s)) for t in np.arange(6) * pi / 3], '#5b4a3c', (0, s, 0))
    for x0, x1 in ((-3.30, -1.1), (-1.1, 1.12), (1.12, 3.30)): W.beam((x0, 0, 1.975 + r.uniform(-.004, .004)), (x1, 0, 1.975), .50, .10, color=r.choice(HON), skip='s,e' if x0 > -3 and x1 < 3 else ('e,' if x0 < -3 else 's,'), b2=.022)
    W.beam((-3.25, 0, 1.0), (3.25, 0, 1.0), .19, 1.9, color='#4c3018')
    wood = W.put(p, vary=.08, dirt=.4); Tm.put(p, vary=.04, dirt=.1)
    def lantern(x, s):
        q = V3((x, s * .285, 1.36)); D = '#3b4148'; k = dict(wear=.6, dirt=0)
        p.tube([(x, s * .23, 1.66), (x, s * .29, 1.68), (x, s * .29, 1.56)], .010, WOOD, D, seg=4, caps=False, **k)
        p.lathe([(.075, -.14), (.080, -.115), (.062, -.10)], WOOD, D, at=q, seg=8, **k); p.lathe([(.082, .09), (.050, .135), (.020, .165), (1e-3, .17)], WOOD, D, at=q, seg=8, **k); p.lathe([(.052, -.105), (.060, 0), (.052, .095)], 'glow_ffb45a', '#ffffff', at=q, seg=8, smooth=80)
        for t in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4): p.tube([q + V3((.066 * cos(t), .066 * sin(t), -.11)), q + V3((.066 * cos(t), .066 * sin(t), .10))], .006, WOOD, D, seg=3, caps=False, **k)
    lantern(-1.07, -1); lantern(1.07, 1)
    # a blanket over the rail, and somebody's mug on the bench
    BL = ['#b8372f', '#f2e6cf', '#2d5a6b', '#f2e6cf', '#b8372f']; prof = [(-.268, 1.42), (-.272, 1.70), (-.272, 2.00), (-.245, 2.045), (.245, 2.045), (.272, 2.00), (.270, 1.66)]; Bk = Bag(WOOD)
    for i, (w0, w1) in enumerate(((0, .10), (.10, .16), (.16, .44), (.44, .50), (.50, .60))):
        for (y0, z0), (y1, z1) in zip(prof, prof[1:]): Bk.face([V3((1.75 + w0, y0, z0)), V3((1.75 + w1, y0, z0)), V3((1.75 + w1, y1, z1)), V3((1.75 + w0, y1, z1))], BL[i])
    for k in range(10): x = 1.77 + k * .062; Bk.face([V3((x - .012, -.268, 1.425)), V3((x, -.27, 1.36)), V3((x + .012, -.268, 1.425))], '#f2e6cf', (0, -1, 0)); Bk.face([V3((x - .012, .270, 1.665)), V3((x + .012, .270, 1.665)), V3((x, .272, 1.60))], '#f2e6cf', (0, 1, 0))
    blanket = Bk.put(p, vary=.05)
    for x, s, c in ((-2.35, -1, '#f1efe6'), (.45, 1, '#7fb4c4')):
        q = V3((x, s * .20, .488)); p.lathe([(.036, 0), (.042, .01), (.042, .085), (.045, .09), (.036, .088), (.034, .03), (1e-3, .03)], WOOD, c, at=q, seg=10, smooth=60, wear=0, dirt=0, fn=lambda v, n, k: lin('#2a3a5c') if v[2] > .572 else k); p.tube([q + V3((.040, 0, .07)), q + V3((.072, 0, .062)), q + V3((.072, 0, .03)), q + V3((.040, 0, .018))], .007, WOOD, c, seg=4, caps=False, wear=0, dirt=0)
    rail = p.box((6.6, .50, .10), WOOD, '#000000', at=(0, 0, 1.975), bevel=0); p.snow_cap([rail], depth=.125, overhang=.22, tris=560, smooth=1.4); p.drop(rail)
    seat = p.box((6.2, .49, .02), WOOD, '#000000', at=(0, 0, .478), bevel=0); core = p.box((6.4, .30, 1.4), WOOD, '#000000', at=(0, 0, 1.19), bevel=0); p.snow_cap([seat], depth=.035, overhang=.1, patchy=.55, tris=170, under=[core], bank=1.4); p.drop(seat); p.drop(core)
    foot = p.box((6.6, .49, .4), WOOD, '#000000', at=(0, 0, .2), bevel=0); skirt(p, 3.3, .245, .11, .28, 56); p.drop(foot)
    p.finish(ao_reach=.45, dirt_height=.4)


# ---------------------------------------------------------------- crash fence, one 4 m section
def lc_crash_net():
    p = Prop('lc_crash_net', kind='repeat', seed=3); r = p.rnd; N = Bag('srf_canvas'); PL = 'srf_plastic'
    zt = lambda x: 1.74 - .075 * (1 - (x / 2) ** 2); zb = lambda x: .13 + .02 * cos(x * 3)
    yy = lambda x, z: -.045 + .085 * (z / 1.8) ** 1.4 + .030 * (1 - (x / 2) ** 2) * sin(pi * min(1, z / 1.7)) + .010 * sin(x * pi * 1.5) * sin(z * 2.2)
    g = .16
    for d in (-1, 1):
        for j in range(-26, 27):
            x0 = j * g * 1.0; lo, hi = zb(0), zt(0); pts = []
            for z in np.linspace(.10, 1.74, 6):
                x = x0 + d * (z - .92); pts.append((x, z))
            q = []                                               # clip the slanted line to the section and to the hems
            for (xa, za), (xb, zb_) in zip(pts, pts[1:]):
                for k in (0, .5):
                    x, z = xa + (xb - xa) * k, za + (zb_ - za) * k
                    q.append((x, z))
            q.append(pts[-1]); q = [(x, z) for x, z in q if abs(x) <= 2.0 + 1e-6 and zb(x) - .02 <= z <= zt(x) + .02]
            if not q: continue
            e = [(q[0][0], q[0][1])]                             # push both ends out to the pole or the rope
            for (x, z), sg in ((q[0], -1), (q[-1], 1)):
                k = 0
                while abs(x + sg * d * k) < 2 and zb(x) < z + sg * k < zt(x + sg * d * k) and k < .4: k += .01
                e.append((x + sg * d * k, z + sg * k))
            run = [e[1]] + q[1:-1:3] + [e[2]]; col = r.choice(['#ff4a1e', '#f8431b', '#ff5a2a'])
            if math.dist(run[0], run[-1]) < .05: continue
            N.strip([V3((x, yy(x, z) + .003 * d, z)) for x, z in run], .021, (0, -1, 0), lambda i, run=run, col=col: mix(col, '#ff9a70', .5 * run[i][1] / 1.8))
    N.put(p, vary=.03, ao=.4)
    for f, c, R0 in ((zt, '#2b3140', .015), (zb, '#2b3140', .013)): p.tube([(x, yy(x, f(x)), f(x)) for x in np.linspace(-2, 2, 9)], R0, PL, c, seg=4, caps=False, wear=0, dirt=0, smooth=80)
    for s in (-1, 1):                                             # the right one is a hair thicker, so neighbours never flicker where they share a pole
        R0 = .024 if s > 0 else .021; y0 = -.055; q = [(s * 2, y0 + .115 * (max(0, z) / 1.9) ** 1.5, z) for z in (-.05, .6, 1.2, 1.9)]
        p.tube(q, [R0, R0, R0 * .95, R0 * .85], PL, '#f6f4ec', seg=6, wear=0, dirt=.1, smooth=80, fn=lambda v, n, c: lin('#e2452c') if v[2] > 1.85 else c)
        for z in (.22, .95, 1.70): p.tube([(s * 2 - .035, yy(2, z) - .012, z), (s * 2 + .035, yy(2, z) - .012, z + .012)], .030 if s > 0 else .028, PL, '#2b3140', seg=5, caps=False, wear=0, dirt=0)
    # a pennant that has already been hit once
    base = p.box((4.0, .05, .05), PL, '#000000', at=(0, -.03, .03), bevel=0); p.snow_drift([base], height=.21, reach=.30, tris=330, wind=(.1, -1)); p.drop(base)
    # the drift is trimmed to the section so that neighbours meet
    sn = p.snow[-1]; p.bend(sn, lambda v: V3((max(-2.02, min(2.02, v.x)), v.y, v.z)))
    p.finish(ao_reach=.3, dirt_height=.2)


# ---------------------------------------------------------------- deck chair
def lc_deck_chair():
    p = Prop('lc_deck_chair', kind='repeat', seed=8); W = Bag(WOOD); C = Bag('srf_canvas'); BE, BR = '#e6bd84', '#d2a044'
    for s in (-1, 1):
        x = s * .315; W.beam((x, -.50, .40), (x, .47, 0), .034, .058, up=(0, 0, 1), color=BE); x = s * .275
        W.beam((x, -.40, 0), (x, .50, .95), .034, .058, up=(0, -1, 1), color=mix(BE, '#c9965a', .4)); x = s * .318
        W.beam((x, -.47, .565), (x, .24, .600), .085, .034, color='#efca94', b2=.009); W.beam((x, -.40, .37), (x, -.42, .56), .030, .045, up=(0, 1, 0), color=BE, skip='se')
        W.beam((x, .14, .575), (x, .33, .26), .024, .036, up=(0, 1, 0), color=BE, skip='se')
        for y, z in ((-.156, .258), (.185, .600)): W.face([V3((s * .3585, y + .030 * cos(t), z - .0 + .030 * sin(t))) for t in (np.arange(6) * pi / 3 if s > 0 else -np.arange(6) * pi / 3)], BR, (s, 0, 0))
    for a, z in ((-.49, .405), (.485, .93), (.42, .03), (-.36, .05)): W.beam((-.33, a, z), (.33, a, z), .036, .036, color=BE, skip='se')
    # the sling: seven stripes, sagging
    top, bot = V3((0, .475, .955)), V3((0, -.50, .425)); n = 9; f = lambda u: (lambda q: q)(bot.lerp(top, u) + V3((0, .10 * sin(pi * u) , -.27 * sin(pi * u ** .72)))); E = [-.245, -.18, -.105, -.035, .035, .105, .18, .245]
    for i in range(7):
        for k in range(n):
            a, b = f(k / n), f((k + 1) / n); C.face([V3((E[i], a.y, a.z)), V3((E[i + 1], a.y, a.z)), V3((E[i + 1], b.y, b.z)), V3((E[i], b.y, b.z))], '#ff7355' if i % 2 == 0 else '#fbefd8')
    W.put(p, vary=.06, dirt=.25); C.put(p, vary=.03, smooth=60)
    # sheepskin over the back, thick and lumpy
    prof = [(.255, .665), (.365, .82), (.455, .955), (.50, 1.0), (.55, .955), (.555, .80), (.545, .64)]; V, F = [], []; m = 6
    for i, (y, z) in enumerate(prof):
        for j in range(m):
            u = j / (m - 1) * 2 - 1; w = .235 + .035 * nz((i, 0, u), 1.3, 4) - (.05 if i in (0, 6) else 0); o = .022 * nz((u * 3, i * .9, 0), 1.2, 7); V.append((u * w, y - (.035 + o) * (1 - i / 3) * (1 - .6 * u * u), z + (.0 + o) * (1 - abs(i - 3) / 3) - .02 * u * u))
    F = [(i * m + j, i * m + j + 1, i * m + m + j + 1, i * m + m + j) for i in range(6) for j in range(m - 1)]; p.mesh(V, F, 'srfw_fur', '#fbf1de', smooth=180, wear=0, dirt=0)
    p.lathe([(.032, 0), (.036, .07), (.030, .068), (1e-3, .055)], WOOD, '#d8402e', at=(.318, -.36, .585), seg=7, smooth=60, wear=0, dirt=0)
    q = f(.38); p.snow_lumps([(0, q.y, q.z + .035, .22, .17, .085), (.06, q.y + .10, q.z + .055, .15, .12, .08), (-.08, q.y - .12, q.z + .035, .14, .12, .06)], blend=.06, rough=.012, tris=230, floor=.12)
    arm = [p.box((.075, .5, .02), WOOD, '#000000', at=(s * .318, -.02 if s < 0 else .05, .603), bevel=0) for s in (-1, 1)]; p.snow_cap(arm, depth=.03, overhang=.1, tris=110); [p.drop(o) for o in arm]
    p.finish(ao_reach=.4, dirt_height=.2)


if 'ONLY' in globals():
    globals()[ONLY]()
