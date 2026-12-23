"""Last Chair props, first set: everything of the lift itself, the finish arch, a gate, and the two buildings behind the spawns.

  node tools/art/make.mjs lc_station [lc_tower ...] --mood dawn --close

Every lc_<name>() below builds one GLB; props/lc_<name>.py is a two-line starter. Hard parts are in sculta/lc_<name>.sculta.
Blender axes: Z up, the front faces -Y (+Z in the game). Sizes follow the SHAPES table in js/shared/levels/last-chair.js."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import *

pi, sin, cos, V3 = math.pi, math.sin, math.cos, Vector
PT, MT, PL, ST, WD, CL, IC, RB = ('srf_' + s for s in 'paint metal plastic stone wood cloth ice rubber'.split())


class Prop(kit.Prop):
    shift = (0, 0, 0)            # moved by this when written: things that hang are built at their real height, so light and dirt come out right

    def _add(self, ob, mat, color, smooth=35, fn=None, **kw):
        ob = super()._add(ob, mat, color, smooth, **kw)
        if os.environ.get('HEAVY'):
            q = sys._getframe(1)
            while q and not q.f_code.co_name.startswith('lc_'): q = q.f_back
            ob['line'] = q.f_lineno if q else 0
        if fn:
            self.fns = getattr(self, 'fns', {}); self.fns[ob.name] = fn
        return ob

    def _write(self, P, N, *a):
        N = np.where(np.linalg.norm(N, axis=1, keepdims=True) < .5, (0, 0, 1.), N)       # slivers have no direction of their own
        return super()._write(P + np.array(self.shift if not os.environ.get('LC_HANG') else (0, 0, 0), float), N, *a)      # LC_HANG=1: leave it up there, for pictures

    def finish(self, *a, **k):
        if os.environ.get('HEAVY'):
            L = {}
            for o in self.parts:
                if not o.get('is_snow'): L[o['line']] = L.get(o['line'], 0) + self.tri_count([o])
            print('  triangles by source line:', sorted(((n, l) for l, n in L.items()), reverse=True)[:16])
        n = super().finish(*a, **k); V = kit._tris(self.parts)[0] + np.array(self.shift, float)
        print('  bounds (game x, y, z)', *(f'{V[:, i].min() * s:.2f}..{V[:, i].max() * s:.2f}' for i, s in ((0, 1), (2, 1), (1, -1))), f'hard {self.tri_count([o for o in self.parts if not o.get("is_snow")])}'); return n


# ---------------------------------------------------------------- shapes that cost little
def frame(n, up=None):
    """Right, up and normal of a flat surface facing n, as its viewer sees them."""
    n = V3(n).normalized(); up = V3(up) if up else V3((0, 1, 0)) if abs(n.z) > .9 else V3((0, 0, 1))
    r = up.cross(n).normalized(); return r, n.cross(r), n


def slab(p, c, w, h, d, n=(0, -1, 0), mat=WD, col='#8a6244', b=.012, roll=0, wonk=0, up=None, **kw):
    """A board with bevelled front edges and no back (18 triangles). c = middle of its back face."""
    r, u, n = frame(n, up); c = V3(c); a = math.radians(roll); r, u = r * cos(a) + u * sin(a), u * cos(a) - r * sin(a)
    j = [(p.rnd.uniform(-wonk, wonk), p.rnd.uniform(-wonk, wonk)) for _ in range(4)]; V = []; b = min(b, d * .8, w * .3, h * .3)
    for e, z in ((0, 0), (0, d - b), (b, d)):
        for k, (x, y) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
            V.append(c + r * (x * (w / 2 - e) + j[k][0]) + u * (y * (h / 2 - e) + j[k][1]) + n * z)
    F = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in (0, 1) for k in range(4)] + [(8, 9, 10, 11)]
    return p.mesh(V, F, mat, col, **kw)


def poly(p, pts, c, s=1, n=(0, -1, 0), mat=PT, col='#ffffff', d=0, b=0, off=.004, up=None, flip=False, roll=0, back=False, **kw):
    """A flat cut-out of 2D points (right, up); d > 0 gives it thickness, b a bevel."""
    r, u, n = frame(n, up); c = V3(c); a = math.radians(roll); r, u = r * cos(a) + u * sin(a), u * cos(a) - r * sin(a)
    P = [((-x if flip else x) * s, y * s) for x, y in pts]
    if sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) < 0:
        P.reverse()
    m = len(P); at = lambda q, z: c + r * q[0] + u * q[1] + n * z
    kw.setdefault('dirt', 0); kw.setdefault('wear', 0 if not d else .4)
    if not d:
        return p.mesh([at(q, off) for q in P], [tuple(range(m))], mat, col, **kw)
    I = []
    for i in range(m):
        a0, a1, a2 = (V3((*P[(i + k) % m], 0)) for k in (-1, 0, 1)); e1, e2 = (a1 - a0).normalized(), (a2 - a1).normalized()
        q = V3((-e1.y - e2.y, e1.x + e2.x, 0)); q = q.normalized() * b if q.length > 1e-3 else q; I.append((a1.x + q.x, a1.y + q.y))
    V = [at(q, 0) for q in P] + [at(q, d - b) for q in P] + ([at(q, d) for q in I] if b else []); k = 2 if b else 1
    F = [(j * m + i, j * m + (i + 1) % m, j * m + m + (i + 1) % m, j * m + m + i) for j in range(k) for i in range(m)] + [tuple(k * m + i for i in range(m))] + ([tuple(range(m))[::-1]] if back else [])
    return p.mesh(V, F, mat, col, **kw)


def disc(p, c, r, n, mat, col, seg=12, off=.004, **kw):
    return poly(p, [(r * cos(2 * pi * i / seg), r * sin(2 * pi * i / seg)) for i in range(seg)], c, 1, n, mat, col, off=off, **kw)


def grid(p, f, us, vs, mat, col, flip=False, tint=None, **kw):
    """A smooth sheet through f(u, v), with the true normals of f."""
    P, N, F, T = [], [], [], []; e = 1e-3; m = len(vs)
    for u in us:
        for v in vs:
            P.append(V3(f(u, v))); n = (V3(f(u + e, v)) - V3(f(u - e, v))).cross(V3(f(u, v + e)) - V3(f(u, v - e))); n = n.normalized() if n.length > 1e-12 else V3((0, 0, 1)); N.append(-n if flip else n)
            if tint: T.append(tint(u, v))
    for i in range(len(us) - 1):
        for j in range(m - 1):
            q = (i * m + j, i * m + m + j, i * m + m + j + 1, i * m + j + 1); F.append(q[::-1] if flip else q)
    kw.setdefault('wear', 0); return p.mesh(P, F, mat, col, normals=N, tint=T or None, **kw)


def quilt(p, f, nu, nv, mat, colf, puff=.03, shear=0, ts=(0, .1, .5, .9, 1), tv=None, seam=.42, skip=(), **kw):
    """Sewn foam pads: f(u, v) -> (point, outward normal), u and v 0..1, cut into nu x nv pillows that swell by puff.
    colf(i, j) = colour of a pillow. shear slants the channels by so many pillows from bottom to top."""
    tv = tv or ts; B = lambda a: 1 - (2 * a - 1) ** 4; V, N, F, T = [], [], [], []; e = .004
    for i in range(nu):
        for j in range(nv):
            if (i, j) in skip: continue
            w = p.rnd.uniform(.8, 1.12); c = lin(colf(i, j)) * p.rnd.uniform(.92, 1.06)
            def g(a, b):
                q, n = f((i + a + shear * (j + b) / nv) / nu, (j + b) / nv); return V3(q) + V3(n) * puff * B(min(max(a, 0), 1)) * B(min(max(b, 0), 1)) * w
            k = len(V)
            for a in ts:
                for b in tv:
                    V.append(g(a, b)); aa, bb = min(max(a, e), 1 - e), min(max(b, e), 1 - e)
                    n = (g(aa + e, bb) - g(aa - e, bb)).cross(g(aa, bb + e) - g(aa, bb - e)).normalized(); n = -n if n.dot(V3(f((i + a + shear * (j + b) / nv) / nu, (j + b) / nv)[1])) < 0 else n; N.append(n)
                    T.append(c * (seam if a in (0, 1) or b in (0, 1) else .88 if min(a, 1 - a, b, 1 - b) < .2 else 1))
            m = len(tv)
            for x in range(len(ts) - 1):
                for y in range(m - 1):
                    q = (k + x * m + y, k + x * m + m + y, k + x * m + m + y + 1, k + x * m + y + 1); F.append(q if (V[q[1]] - V[q[0]]).cross(V[q[2]] - V[q[0]]).dot(N[q[0]] + N[q[2]]) > 0 else q[::-1])
    kw.setdefault('dirt', .5); return p.mesh(V, F, mat, '#ffffff', normals=N, tint=T, wear=0, vary=.05, **kw)


def rsq(s, h, r):
    """Walk round a square with round corners (half size h): s 0..1 -> point and outward normal, starting on the -Y side."""
    a = h - r; L = 2 * a + pi * r / 2; q = (s % 1) * 4; k = int(q); t = (q - k) * L
    if t < 2 * a: x, y, nx, ny = -a + t, -h, 0, -1
    else: g = (t - 2 * a) / r; x, y, nx, ny = a + r * sin(g), -a - r * cos(g), sin(g), -cos(g)
    for _ in range(k): x, y, nx, ny = -y, x, -ny, nx
    return x, y, nx, ny


def chips(p, rects, n, size=(.02, .06), mat=PT, rust='#5d3320', steel='#9a9ea2', streak=.5):
    """Knocks in paint: small crisp patches, rust at the rim, bare steel in the middle, now and then a rusty tear below.
    rects = [(corner, right vector, up vector)] of flat faces."""
    for _ in range(n):
        o, a, b = p.rnd.choice(rects); o, a, b = V3(o), V3(a), V3(b); nn = a.cross(b).normalized(); ra, ub = a.normalized(), b.normalized()
        c = o + a * p.rnd.uniform(.06, .94) + b * p.rnd.uniform(.04, .96) ** 1.2; s = p.rnd.uniform(*size); m = p.rnd.randint(5, 7); w = [p.rnd.uniform(.6, 1.15) for _ in range(m)]
        sh = lambda k, off: [c + ra * cos(2 * pi * i / m) * s * w[i] * k + ub * sin(2 * pi * i / m) * s * w[i] * k * .8 + nn * off for i in range(m)]
        p.mesh(sh(1.25, .003), [tuple(range(m))], mat, rust, wear=0, dirt=0)
        if s > size[0] * 1.3: p.mesh(sh(.8, .0055), [tuple(range(m))], mat, steel, wear=0, dirt=0)
        if p.rnd.random() < streak: L = s * p.rnd.uniform(2.5, 6); p.mesh([c + ra * s * .5 + nn * .002, c - ra * s * .5 + nn * .002, c - ub * L + nn * .002], [(0, 1, 2)], mat, mix(rust, '#8a2a20', .5), wear=0, dirt=0)


def rowof(a, b, n):
    a, b = V3(a), V3(b); return [a.lerp(b, (i + .5) / n) for i in range(n)]


def boards(p, at, n, w, z0, z1, bw, mat, cols, d=.03, holes=(), top=None, seg=2, gap=.10, up=False, **kw):
    """A wall of upright boards, each its own tone, slightly proud of dark gaps. at = left foot as seen from outside.
    holes = [(u0, u1, z0, z1)] stay open; top(u) -> height for gables. 6 triangles a board and piece."""
    r, _u, nn = frame(n); at = V3((at[0], at[1], 0)); k = max(1, round(w / bw)); bw = w / k; V, F, T = [], [], []
    for i in range(k):
        a, b = i * bw, (i + 1) * bw; tone = lin(p.rnd.choice(cols)) * p.rnd.uniform(.82, 1.12); e = bw * gap; dz = p.rnd.uniform(-.006, .006); spans = [(z0, None)]
        for u0, u1, h0, h1 in holes:
            if b > u0 + .01 and a < u1 - .01: spans = [(z0, h0), (h1, None)]
        for s0, s1 in spans:
            ta, tb = (s1, s1) if s1 is not None else (top(a), top(b)) if top else (z1, z1)
            if max(ta, tb) - s0 < .03: continue
            q = len(V)
            for m in range(seg + 1):
                f = m / seg
                for x, o, t in ((a, 0, .3), (a + e, d + dz, 1), (b - e, d + dz, .94), (b, 0, .3)):
                    zt = ta + (tb - ta) * (x - a) / bw; V.append(at + r * x + nn * o + V3((0, 0, s0 + (zt - s0) * f))); T.append(tone * t)
            F += [(q + m * 4 + c, q + m * 4 + c + 1, q + m * 4 + 5 + c, q + m * 4 + 4 + c) for m in range(seg) for c in range(3)]
    kw.setdefault('dirt', .5); return p.mesh(V, F, mat, '#ffffff', tint=T, wear=0, vary=.06, smooth=20, grain=(0, 0, 1), **kw)


def mitten(p, at, s, n, mat, col, cuff, roll=0):
    """A lost mitten, hanging by its cuff."""
    r, u, nn = frame(n); a = math.radians(roll); r, u = r * cos(a) + u * sin(a), u * cos(a) - r * sin(a); at = V3(at); T = lambda x, y, z=0: at + (r * x + u * y + nn * z) * s
    p.tube([T(0, 0, .22), T(0, -.35, .24), T(.02, -.75, .26), T(.02, -1.15, .26), T(.02, -1.38, .25)], [.26 * s, .30 * s, .40 * s, .34 * s, .10 * s], mat, col, seg=8, smooth=80, wear=0, dirt=0)
    p.tube([T(-.26, -.45, .24), T(-.50, -.72, .26), T(-.56, -.98, .26)], [.13 * s, .16 * s, .07 * s], mat, col, seg=6, smooth=80, wear=0, dirt=0)
    p.tube([T(0, .14, .22), T(0, .04, .22), T(0, -.14, .22)], [.31 * s, .34 * s, .31 * s], mat, cuff, seg=8, smooth=60, wear=0, dirt=0)


# ================================================================= the station
def lc_station():
    p = Prop('lc_station', kind='hero', seed=7); a = p.sculta(); G = 'glow_ffb45a'; RED, DRED, GREY, DK = '#b42a24', '#8f211e', '#8b9197', '#34373b'
    def grime(q, n, c):          # soot and meltwater, heavier under the bands and at the corners
        k = .30 * max(0, nz((q[0] * 2.2, q[1] * 2.2, q[2] * .5), 1.4, 5)) + .22 * max(0, 1 - abs(q[2] - 2.95) / .5) + .2 * max(0, 1 - abs(q[2] - 1.75) / .35)
        s = max(0, nz(q, .9, 11)) * .35; c = c * (1 - s) + np.array(lin('#c4574a')) * s                              # sun-bleached patches
        return c * (1 - k) + lin('#33211d') * k
    red = [a[k] for k in ('core', 'ang1', 'ang2', 'ang3', 'ang4', 'band1', 'band2', 'cap', 'capneck', 'deck', 'body')]
    p.tess([a[k] for k in ('core', 'capneck')], .55); p.tess([a['foot']], .5)
    p.paint(red, wear=.9, dirt=0, vary=.06, fn=grime)
    def stain(q, n, c):
        k = max(0, nz((q[0], q[1], q[2] * .4), 2.2, 3)) * .5; return c * (1 - k * .6) * (1 + .12 * nz(q, 6, 2))
    p.paint(a['foot'], wear=.6, dirt=.7, bottom='#77736c', fn=stain)
    p.paint(a['axle'], fn=lambda q, n, c: c * (.55 + .6 * max(0, sin(q[2] * 23) * .3 + .5)) if abs(q[2] - 5.35) < .35 else c * .7); p.paint(a['boss'], dirt=0)
    # --- quilted pads round the foot, slanted black and yellow
    def pad(u, v):
        x, y, nx, ny = rsq(u, .772, .11); return (x, y, .50 + 1.12 * v), (nx, ny, 0)
    quilt(p, pad, 20, 1, PT, lambda i, j: '#e3a81c' if i % 2 else '#2a2a2d', puff=.034, shear=1.7, ts=(0, .12, .5, .88, 1), tv=(0, .06, .25, .5, .75, .94, 1), fn=lambda q, n, c: c * (1 - .28 * max(0, nz(q, 3, 8))))
    for z in (.47, 1.63):                                                                                             # welted rims
        p.tube([V3((*rsq(i / 24, .775, .11)[:2], z)) for i in range(25)], .027, PT, '#1f2023', seg=6, wear=0, caps=False)
    poly(p, [(-.15, -.075), (.15, -.075), (.15, .075), (-.15, .075)], (.36, -.812, 1.05), roll=38, mat=PT, col='#b8bcc0', d=.006); poly(p, [(-.15, -.07), (.15, -.07), (.15, .07), (-.15, .07)], (.37, -.815, 1.05), roll=-44, mat=PT, col='#a9adb2', d=.008)   # tape over the last incident
    # --- rivets
    for k in range(4):
        n = V3(((0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0))[k]); r = frame(n)[0]; f = lambda x, z, o: r * x + n * o + V3((0, 0, z)); P = []
        for s in (-1, 1): P += rowof(f(s * .665, 1.85, .79), f(s * .665, 3.02, .79), 6) + rowof(f(s * .665, 3.30, .79), f(s * .665, 4.42, .79), 6)
        p.nails(P + rowof(f(-.76, 1.72, .80), f(.76, 1.72, .80), 8), r=.030, normal=n, mat=PT, color='#c23b33')
        p.nails(rowof(f(-.76, 3.21, .80), f(.76, 3.21, .80), 8) + rowof(f(-.76, 3.10, .80), f(.76, 3.10, .80), 8) + rowof(f(-.74, 4.75, .80), f(.74, 4.75, .80), 7), r=.030, normal=n, mat=PT, color='#c23b33')
        if k in (0, 2):          # crossed flat bars above; the plate goes below
            for g in (-1, 1): slab(p, f(0, 3.86, .705 + (.012 if g > 0 else 0)), 1.62, .13, .028, n, PT, RED, b=.008, roll=g * 41, wear=.8, dirt=0, fn=grime)
            slab(p, f(0, 3.86, .74), .30, .30, .022, n, PT, RED, b=.01, roll=45, wear=.9, dirt=0); p.nails([f(x, 3.86 + z, .762) for x, z in ((-.1, 0), (.1, 0), (0, .1), (0, -.1))], r=.024, normal=n, mat=PT, color='#c23b33')
        if k == 1:
            for g in (-1, 1): slab(p, f(0, 3.86, .705 + (.012 if g > 0 else 0)), 1.62, .13, .028, n, PT, RED, b=.008, roll=g * 41, wear=.8, dirt=0, fn=grime)
    # access plates: front with a hinged lid and a padlock, back a round gauge that has given up
    for y, n in ((-1, (0, -1, 0)), (1, (0, 1, 0))):
        slab(p, (0, y * .71, 2.40), .86, .98, .045, n, PT, '#8a9096', b=.014, wear=1, dirt=0, vary=.1); slab(p, (0, y * .755, 2.40), .70, .82, .022, n, PT, '#a4a9ad', b=.012, wear=1, dirt=0, roll=y * .6)
        p.nails([(x, y * .756, z) for x in (-.39, 0, .39) for z in (1.96, 2.84)] + [(x, y * .756, 2.40) for x in (-.39, .39)], r=.028, normal=n, mat=PT, color='#6e747a')
    p.box((.10, .035, .13), PT, '#c8922e', at=(.22, -.785, 2.36), bevel=.015, dirt=0); p.tube([(.185, -.785, 2.42), (.185, -.785, 2.50), (.22, -.785, 2.53), (.255, -.785, 2.50), (.255, -.785, 2.42)], .011, PT, '#d8dbde', seg=5, dirt=0)
    p.cyl(.20, .05, PT, '#c9a24a', at=(0, .79, 2.50), rot=(90, 0, 0), seg=18, dirt=0); disc(p, (0, .812, 2.50), .165, (0, 1, 0), PT, '#ece5d2', seg=18)
    for i in range(7): t = math.radians(-120 + 40 * i); poly(p, [(-.007, .115), (.007, .115), (.007, .150), (-.007, .150)], (0, .812, 2.50), n=(0, 1, 0), roll=math.degrees(t), col='#2b2b2e', off=.007)
    poly(p, [(-.012, -.03), (.012, -.03), (.004, .125), (-.004, .125)], (0, .812, 2.50), n=(0, 1, 0), roll=-128, col='#c2281e', off=.010)
    # --- ladder, flush in the -X face
    for s in (-1, 1): p.box((.05, .05, 3.0), PT, GREY, at=(-.755, s * .23, 3.16), bevel=.010, dirt=0, wear=.8)
    for i in range(9): p.tube([(-.765, -.23, 1.82 + i * .32), (-.765, .23, 1.82 + i * .32)], .017, PT, '#a7adb2', seg=6, caps=False, dirt=0, wear=0)
    # --- drive-house: the bonnet of an old truck, half asleep. Nose at +X
    def hood(x, t):
        k = math.sqrt(max(0, 1 - (max(0, x - .95) / .68) ** 2)); kb = math.sqrt(max(0, 1 - (max(0, -x - 1.25) / .42) ** 2)); W = 1.30 * (.90 + .10 * k) * (.96 + .04 * kb); H = .40 * (.30 + .70 * k) * (.72 + .28 * kb)
        s, c = sin(t), cos(t); return V3((x, W * math.copysign(abs(s) ** .82, s), 6.48 + H * abs(c) ** .72))
    ts = [math.radians(d) for d in (-90, -84, -74, -58, -36, -14, 14, 36, 58, 74, 84, 90)]; xs = [-1.62, -1.55, -1.4, -.9, 0, .8, 1.05, 1.25, 1.42, 1.54, 1.60]
    hd = grid(p, hood, xs, [t if abs(t) < 1.57 else t * .9999 for t in ts], PT, RED, dirt=0, fn=grime); H = [hd]
    for x, fl in ((1.60, 0), (-1.62, 1)):
        q = [hood(x, t) for t in ts]; p.mesh(q, [tuple(range(len(q))) if fl else tuple(range(len(q)))[::-1]], PT, DRED, dirt=0)
    for s in (-1, 1): p.tube([hood(x, s * pi / 2 * .999) + V3((0, 0, -.005)) for x in xs], .032, PT, '#c0392f', seg=6, dirt=0, wear=0)
    p.tube([hood(1.60, t) for t in ts], .030, PT, '#c0392f', seg=6, dirt=0, wear=0)
    p.tube([hood(x, 0) + V3((0, 0, .004)) for x in xs[1:]], .022, PT, '#c9cdd0', seg=5, dirt=0, wear=0)                 # chrome spine
    # grille: seven bars and a tired mouth of a frame
    p.box((.05, 1.02, .40), PT, '#1d1c1e', at=(1.47, 0, 6.22), bevel=.02, dirt=0)
    for i in range(7): y = (i - 3) * .135; p.box((.05, .055, .36 - .05 * abs(i - 3) / 3), PT, '#c5cacd', at=(1.515, y, 6.215 + .012 * abs(i - 3)), bevel=.014, dirt=0, wear=0)
    p.box((.10, 1.86, .11), PT, '#c5cacd', at=(1.56, 0, 6.045), bevel=.03, segs=2, dirt=0, wear=0)                      # bumper
    for s in (-1, 1):                                                                                                 # headlamps with heavy lids
        L = V3((1.49, s * .80, 6.27)); p.lathe([(1e-3, -.06), (.165, -.06), (.185, .02), (.185, .055), (.160, .065), (.150, .035)], PT, '#c5cacd', at=L, rot=(0, 90, 0), seg=16, dirt=0, wear=0, smooth=50)
        p.lathe([(.152, .035), (.10, .072), (1e-3, .088)], G, '#ffffff', at=L, rot=(0, 90, 0), seg=14, smooth=80)
        def lid(u, v, s=s, L=L): g = pi * u; q = .196 * sin(v * pi / 2); return L + V3((.065 + .105 * cos(v * pi / 2), q * cos(g), q * sin(g) * (1 if v < .01 else 1) + .0))
        o = grid(p, lid, np.linspace(0, 1, 9), [.001, .35, .7, 1], PT, '#c0392f', dirt=0, flip=True); p.bend(o, lambda q, L=L, s=s: L + Matrix.Rotation(math.radians(-10 * s), 3, 'X') @ (q - L) + V3((0, 0, -.015)))
    # louvres and hatch down each side, stack and tank behind
    for s in (-1, 1):
        n = (0, s, 0)
        for g, m in ((-.86, 6), (.72, 7)):
            slab(p, (g, s * 1.105, 6.235), .118 * m + .06, .43, .012, n, PT, '#3a1512', b=.004, wear=0, dirt=0)
            for i in range(m):
                x = g + (i - (m - 1) / 2) * .118; r = frame(n)[0]; b = V3((x, s * 1.12, 6.235)); q = [b - r * .052, b + r * .038 + V3(n) * .048]; Z = V3((0, 0, .185))
                p.mesh([q[0] - Z, q[1] - Z, q[1] + Z, q[0] + Z, b + r * .05 + Z, b + r * .05 - Z], [(0, 1, 2, 3), (1, 5, 4, 2), (3, 2, 4), (0, 5, 1)], PT, '#c0392f', dirt=0, wear=0)
        slab(p, (-.06, s * 1.12, 6.235), .62, .44, .03, n, PT, RED, b=.014, dirt=0, wear=.9); p.box((.16, .04, .035), PT, '#c5cacd', at=(-.06, s * 1.17, 6.36), bevel=.012, dirt=0, wear=0); p.nails([(-.06 + x, s * 1.15, 6.235 + z) for x in (-.27, .27) for z in (-.18, .18)], r=.02, normal=n, mat=PT, color='#7d1d19')
        p.nails(rowof((-1.6, s * 1.35, 5.925), (1.6, s * 1.35, 5.925), 16), r=.026, normal=n, mat=PT, color='#c23b33')
    # work lamps under the eaves, one each side, so both teams get the warm light
    for s in (-1, 1): p.tube([(.02, s * 1.10, 6.48), (.02, s * 1.24, 6.47), (.02, s * 1.28, 6.42)], .016, PT, DK, seg=5, dirt=0); p.lathe([(.10, -.055), (.085, -.01), (.03, .03), (1e-3, .035)], PT, DK, at=(.02, s * 1.265, 6.40), seg=10, dirt=0, smooth=60); p.blob(.052, G, '#ffffff', at=(.02, s * 1.265, 6.345), sub=1, amp=0)
    st = p.lathe([(.075, 0), (.075, .55), (.10, .58), (.10, .66), (.07, .68), (.05, .62)], PT, '#6b6f74', at=(-1.38, .62, 6.18), rot=(0, -7, 0), seg=10, dirt=0, smooth=50); p.box((.13, 1.0, .30), PT, '#6b6f74', at=(-1.56, -.25, 6.18), bevel=.05, segs=2, dirt=0, wear=.7)
    # paint knocks
    R = [((-.70, -.713, 1.82), (1.4, 0, 0), (0, 0, 2.6)), ((.70, .713, 1.82), (-1.4, 0, 0), (0, 0, 2.6)), ((.713, -.70, 1.82), (0, 1.4, 0), (0, 0, 2.6)), ((-.713, .70, 1.82), (0, -1.4, 0), (0, 0, 2.6))]
    E = [((s * .55 - (.0 if s < 0 else 0), -.791, 1.82), (.24, 0, 0), (0, 0, 2.6)) for s in (-1.4, 1)] + [((.791, -.78, 1.82), (0, .22, 0), (0, 0, 2.6)), ((.791, .56, 1.82), (0, .22, 0), (0, 0, 2.6)), ((.78, .791, 1.82), (-.22, 0, 0), (0, 0, 2.6)), ((-.56, .791, 1.82), (-.22, 0, 0), (0, 0, 2.6)), ((-.791, .78, 1.82), (0, -.22, 0), (0, 0, 2.6)), ((-.791, -.56, 1.82), (0, -.22, 0), (0, 0, 2.6))]
    chips(p, R, 26, (.02, .055)); chips(p, E, 34, (.016, .045)); chips(p, [((-1.65, -1.353, 5.87), (3.3, 0, 0), (0, 0, .11)), ((1.65, 1.353, 5.87), (-3.3, 0, 0), (0, 0, .11))], 16, (.014, .030), streak=0)
    p.icicles((-1.45, -1.30, 6.45), (1.2, -1.30, 6.45), 17, .34, .022, seg=4, mat=SNOW, color='#bfe0f2'); p.icicles((1.2, 1.30, 6.45), (-1.45, 1.30, 6.45), 17, .34, .022, seg=4, mat=SNOW, color='#bfe0f2')
    p.snow_cap([hd], depth=.215, overhang=.22, angle=62, tris=950); p.snow_cap([a['deck'], a['body']], under=[hd], depth=.05, overhang=.2, tris=260)
    p.snow_drift([a['foot']], height=.30, reach=.60, lumpy=.6, tris=700)
    p.finish(ao_reach=1.1)


# ================================================================= the tower
def lc_tower():
    p = Prop('lc_tower', kind='hero', seed=23); a = p.sculta(); GAL, DK = '#c9d1d6', '#33363a'; ORG, BLU = '#d9762f', '#3f6f9c'
    def zinc(q, n, c):           # spangle, white rust and streaks down from every joint
        k = .16 * nz((q[0] * 3, q[1] * 3, q[2] * .7), 1.6, 4); r = max(0, 1 - abs(q[2] - 3.35) / .5) * max(0, nz((q[0], q[1], 0), 6, 9)) * .8 + max(0, 1 - abs(q[2] - 6.0) / .5) * max(0, nz((q[0], q[1], 1), 7, 2)) * .6
        c = c * (1 + k); return c * (1 - r) + lin('#7d4a2c') * r
    prof = [(.32, z) for z in (-1.5, -.2)] + [(.32 - .062 * z / 6.4, z) for z in (.8, 1.9, 2.05, 2.7, 3.35, 4.1, 4.8, 5.5, 6.0, 6.35)]
    p.lathe(prof, MT, GAL, seg=20, wear=0, dirt=0, fn=zinc, smooth=60); p.paint([a[k] for k in a if a[k]['mat'] == MT], wear=.7, dirt=0, fn=zinc)
    p.nails([V3((.335 * cos(t), .335 * sin(t), 3.812)) for t in np.linspace(0, 2 * pi, 12, endpoint=False)], r=.022, normal=(0, 0, 1), mat=MT, color='#6d747a'); p.nails([V3((.335 * cos(t), .335 * sin(t), 3.688)) for t in np.linspace(0, 2 * pi, 12, endpoint=False)], r=.022, normal=(0, 0, -1), mat=MT, color='#6d747a')
    # --- crash pad
    B = V3((.02, -.01, 0))
    def pad(u, v):
        t = 2 * pi * u - pi / 2; z = -.38 + 2.30 * v; R = .578 + .012 * sin(z * 5 + 1) + .008 * sin(3 * t); return B * max(0, z) + V3((R * cos(t), R * sin(t), z)), (cos(t), sin(t), 0)
    fade = lambda q, n, c: c * (1 - .20 * max(0, nz(q, 2.4, 6))) + np.array([.10, .10, .11]) * max(0, nz(q, 1.6, 12)) * .8
    quilt(p, pad, 13, 6, PL, lambda i, j: BLU if j in (0, 1, 5) else ORG, puff=.034, fn=fade, dirt=.6)
    tp = lambda t, z, o=0.0: V3(pad((t + pi / 2) / (2 * pi), (z + .38) / 2.30)[0]) + V3((cos(t), sin(t), 0)) * o
    p.mesh([tp(2 * pi * i / 26, 1.92) for i in range(26)] + [V3((.27 * cos(2 * pi * i / 26), .27 * sin(2 * pi * i / 26), 1.95)) for i in range(26)], [(i, (i + 1) % 26, 26 + (i + 1) % 26, 26 + i) for i in range(26)], PL, '#2c4f70', wear=0)
    p.tube([tp(2 * pi * i / 26, 1.92, .010) for i in range(27)], .024, PL, '#25425e', seg=6, caps=False, wear=0, dirt=0)
    for z in (.42, 1.28):        # straps, buckle, loose tail
        t0 = -1.25 if z < 1 else -1.75; V = []
        for i in range(31):
            t = t0 + 2 * pi * i / 30
            for dz, o in ((-.047, .020), (-.040, .058), (.040, .058), (.047, .020)): V.append(tp(t, z + dz + .012 * sin(2 * t), o - .005 * (i % 2)))
        p.mesh(V, [(i * 4 + k, i * 4 + 4 + k, i * 4 + 5 + k, i * 4 + 1 + k) for i in range(30) for k in range(3)], PL, '#26282c', smooth=60, wear=0, dirt=.2)
        n = (cos(t0), sin(t0), 0); c = tp(t0, z, .056); r, u, nn = frame(n)
        for g in (-1, 1): p.tube([c + r * g * .075 - u * .062, c + r * g * .075 + u * .062], .013, MT, '#c6cbcf', seg=6, dirt=0); p.tube([c - r * .075 + u * g * .062, c + r * .075 + u * g * .062], .013, MT, '#c6cbcf', seg=6, dirt=0)
        p.tube([c - r * .01 - u * .05 + nn * .012, c - r * .01 + u * .05 + nn * .012], .011, MT, '#c6cbcf', seg=5, dirt=0)
        p.mesh([c + r * .05 + u * .035 + nn * .012, c + r * .05 - u * .035 + nn * .012, c + r * .20 - u * .07 + nn * .045, c + r * .19 + u * .0 + nn * .045, c + r * .27 - u * .19 + nn * .02, c + r * .235 - u * .20 + nn * .02], [(0, 1, 2, 3), (3, 2, 4, 5)], PL, '#26282c', wear=0, dirt=0)
    # the split seam: foam bulging between two curling lips
    ts = 2 * pi * 11 / 13 - pi / 2; zs = np.linspace(.60, 1.16, 9); wd = [max(.004, .052 * sin(pi * (i / 8)) ** .7) for i in range(9)]
    p.tube([tp(ts + .012 * sin(i * 2.1), z, .004 + .026 * sin(pi * i / 8)) for i, z in enumerate(zs)], [w * (1.05 + .22 * (i % 2)) for i, w in enumerate(wd)], PL, '#ecd58c', seg=8, smooth=70, wear=0, dirt=0, fn=lambda q, n, c: c * (1 + .25 * nz(q, 22, 4)))
    for g in (-1, 1):
        V = []
        for i, z in enumerate(zs): w = wd[i] / .6; V += [tp(ts + g * (w + .07), z, .024), tp(ts + g * w * 1.05, z, .034 + .012 * (i % 2) + wd[i] * .5), tp(ts + g * w * .75, z, .018)]
        F = [(i * 3 + k, i * 3 + 3 + k, i * 3 + 4 + k, i * 3 + 1 + k) for i in range(8) for k in (0, 1)]; p.mesh(V, F if g < 0 else [f[::-1] for f in F], PL, '#b85f24', smooth=60, wear=0, dirt=0, fn=fade)
    for i in range(3): p.blob(.028 - .005 * i, PL, '#ecd58c', at=tp(ts - .1 + .13 * i, .50 - .12 * i, .055), sub=1, amp=.3, wear=0, dirt=0)
    # and somebody has put a plaster on the other bad place
    for t0, z0, ro in ((.95, 1.02, 32), (2.55, .92, -24)):
        c0 = V3((t0, z0, 0)); a0 = math.radians(ro)
        def pl(x, y, o): X, Y = x * cos(a0) - y * sin(a0), x * sin(a0) + y * cos(a0); return tp(t0 + X / .62, z0 + Y, o)
        xs = [-.21, -.195, -.15, -.07, 0, .07, .15, .195, .21]; h = [.035, .062, .072, .072, .072, .072, .072, .062, .035]
        V = [pl(x, y * h[i], .043 if abs(y) < 1 else .030) for i, x in enumerate(xs) for y in (-1, -.85, .85, 1)]; p.mesh(V, [(i * 4 + k, i * 4 + 4 + k, i * 4 + 5 + k, i * 4 + 1 + k) for i in range(8) for k in range(3)], PL, '#e2b48c', smooth=60, wear=0, dirt=0)
        V = [pl(x, y * .058, .050) for x in (-.062, 0, .062) for y in (-1, 0, 1)]; p.mesh(V, [(i * 3 + k, i * 3 + 3 + k, i * 3 + 4 + k, i * 3 + 1 + k) for i in range(2) for k in range(2)], PL, '#f0d9bd', wear=0, dirt=0)
        for g in (-1, 1):
            for x in (.105, .135, .165):
                for y in (-.03, 0, .03): q = pl(g * x, y, .046); n = V3((q.x, q.y, 0)).normalized(); r = frame(n)[0]; p.mesh([q - r * .006, q + V3((0, 0, -.006)), q + r * .006, q + V3((0, 0, .006))], [(0, 1, 2, 3)], PL, '#a87a56', wear=0, dirt=0, ao=0)
    # --- rungs up the -X side, number plate facing both ways along the slope
    for i in range(11): z = 2.32 + .345 * i; R = .32 - .062 * z / 6.4; p.tube([(-R + .03, -.14, z), (-R - .10, -.14, z), (-R - .10, .14, z), (-R + .03, .14, z)], .014, MT, '#b5bcc1', seg=5, caps=False, dirt=0, wear=0)
    for s in (-1, 1):
        p.box((.30, .05, .05), MT, '#7d858b', at=(0, s * .30, 2.86), bevel=0, dirt=0); p.cyl(.215, .022, PL, '#b5312a', at=(0, s * .345, 2.86), rot=(90, 0, 0), seg=20, bevel=.006, dirt=0, wear=.5); disc(p, (0, s * .357, 2.86), .175, (0, s, 0), PL, '#ece7da', seg=20, off=.002); p.nails([(0, s * .360, 2.99), (0, s * .360, 2.73)], r=.018, normal=(0, s, 0), mat=MT, color='#6d747a')
        for x in (-.27, 0, .27):          # sheaves: rubber tyre, bright flanges, bolt. Tops at 6.95
            C = V3((x, s * 2.205, 6.825)); rot = (-90 * s, 0, 0)
            p.lathe([(.100, -.050), (.133, -.048), (.133, -.030), (.123, -.020), (.123, .020), (.133, .030), (.133, .048), (.100, .050)], PL, '#222326', at=C, rot=rot, seg=18, wear=0, dirt=0, smooth=30)
            p.lathe([(.102, .044), (.060, .030), (.045, .062), (1e-3, .066)], MT, '#b9c0c5', at=C, rot=rot, seg=12, wear=0, dirt=0, smooth=40)
        p.nails([(x, s * 2.078, 6.825) for x in (-.27, 0, .27)], r=.03, normal=(0, -s, 0), mat=MT, color='#6d747a')
        for g in (-1, 1): p.tube([(g * .15, s * .30, 6.80), (g * .10, s * .95, 6.85)], .016, MT, '#8b9398', seg=5, dirt=0)
    p.nails([(g * .26, s * y, 6.62 + z) for g in (-1,) for s in (-1, 1) for y in (.17,) for z in (-.12, .12)], r=.026, normal=(-1, 0, 0), mat=MT, color='#6d747a'); p.nails([(.26, s * .17, 6.62 + z) for s in (-1, 1) for z in (-.12, .12)], r=.026, normal=(1, 0, 0), mat=MT, color='#6d747a')
    p.icicles((.12, .5, 6.47), (.12, 1.9, 6.60), 7, .22, .014, seg=4, mat=SNOW, color='#bfe0f2'); p.icicles((-.12, -1.9, 6.60), (-.12, -.5, 6.47), 7, .22, .014, seg=4, mat=SNOW, color='#bfe0f2')
    rim = grid(p, lambda u, v: tp(2 * pi * u, 1.93, -.01 - .27 * v), np.linspace(0, 1, 27), (0, 1), PL, '#2c4f70')
    p.snow_cap([rim], depth=.075, overhang=.35, angle=70, tris=560); p.drop(rim)
    p.snow_cap([a['top']], depth=.075, overhang=.35, tris=430)
    g = p.cyl(.60, .8, PL, '#ffffff', at=(0, 0, .3), seg=24); p.snow_drift(g, height=.20, reach=.42, tris=360); p.drop(g)
    p.finish(ao_reach=.9, off_centre=True)


# ================================================================= the bull-wheel
def lc_bullwheel():
    p = Prop('lc_bullwheel', kind='prop', seed=31); a = p.sculta(); Z = 5.35; p.shift = (0, 0, -Z)
    ring = lambda q, col, seg: p.lathe(q + q[:1], PT, col, seg=seg, smooth=30)
    ring([(1.90, -.18), (2.18, -.20), (2.20, -.17), (2.06, -.05), (2.06, .05), (2.20, .17), (2.18, .20), (1.90, .18)], '#ad2820', 44)
    hub = ring([(.27, -.20), (.40, -.20), (.45, -.12), (.56, -.11), (.58, -.09), (.58, .09), (.56, .11), (.45, .12), (.40, .20), (.27, .20)], '#83888d', 22)
    base = [a.pop(k) for k in ('web0', 'fa0', 'fb0')]
    for i in range(1, 8):
        for o in base: q = p.copy(o, rot=(0, 0, 45 * i)); p.paint(q, color='#ad2820' if i % 2 else '#a3241e')
    def worn(q, n, c):           # bright at the groove, black grease thrown outwards from the hub, rust between
        r = math.hypot(q[0], q[1]); t = math.atan2(q[1], q[0]); k = max(0, 1 - abs(r - 2.09) / .10) * (.55 + .45 * nz((q[0] * 3, q[1] * 3, 0), 1.5, 2)) if r > 1.95 else 0
        c = c * (1 - k) + lin('#b9bcbd') * k; g = max(0, 1 - (r - .4) / .75) * (.35 + .5 * max(0, sin(t * 8 * 3 + 1))) + max(0, nz((q[0], q[1], 0), 3, 7)) * .3; g = min(.85, max(0, g)); return c * (1 - g) + lin('#1d1512') * g
    p.tess(base, .5); p.paint([o for o in p.parts if o is not hub], wear=.9, dirt=0, fn=worn); p.paint(hub, wear=.9, dirt=0, fn=lambda q, n, c: c * (1 - .45 * max(0, nz(q, 5, 3))))
    p.lathe([(2.115, -.055), (2.085, 0), (2.115, .055)], RB, '#1c1c1f', seg=44, smooth=60, wear=0, dirt=0)
    for z, n in ((-.112, (0, 0, -1)), (.112, (0, 0, 1))): p.nails([(.515 * cos(t), .515 * sin(t), z) for t in np.linspace(0, 2 * pi, 12, endpoint=False)], r=.034, normal=n, mat=PT, color='#a9aeb2')
    p.nails([(r * cos(t) - s * w * sin(t), r * sin(t) + s * w * cos(t), -.176) for t in np.arange(8) * pi / 4 for s in (-1, 1) for r, w in ((2.0, .09),)], r=.03, normal=(0, 0, -1), mat=PT, color='#a9aeb2')
    for o in p.parts: o.data.transform(Matrix.Translation((0, 0, Z)))
    for i in range(8):           # rime on the top faces: a drift in each spoke, crusts on the rim
        a0 = i * pi / 4; ra, rb = p.rnd.uniform(.62, .95), p.rnd.uniform(1.35, 1.86); rt = V3((cos(a0), sin(a0), 0)); sd = V3((-sin(a0), cos(a0), 0))
        grid(p, lambda u, v: rt * (ra + (rb - ra) * u) + sd * (v - .5) * (.33 - .13 * (ra + (rb - ra) * u - .44) / 1.5) + V3((0, 0, Z + .015 + .055 * (4 * u * (1 - u)) ** .5 * (.55 + .8 * abs(2 * v - 1)) if 0 < u < 1 else Z + .01)), [.001, .18, .5, .82, .999], [0, .5, 1], SNOW, SNOW_TOP, snow=True)
    for t0, dt in ((.2, .75), (1.5, .4), (2.5, .95), (4.1, .6), (5.2, .8)): grid(p, lambda u, v: V3((cos(t0 + dt * u), sin(t0 + dt * u), 0)) * (1.915 + .25 * v) + V3((0, 0, Z + .185 + .035 * sin(pi * min(max(u, 0), 1)) ** .5 * sin(pi * min(max(v, 0), 1)) ** .5)), [.001, .15, .5, .85, .999], [.001, .5, .999], SNOW, SNOW_TOP, snow=True)
    p.finish(ao_reach=.5)


# ================================================================= the chair
def lc_chair():
    p = Prop('lc_chair', kind='repeat', seed=41); Z = 5.0; p.shift = (0, 0, -Z); GAL, OAK = '#9aa3a8', ['#b57a40', '#a66c36', '#c08648']
    q = lambda x, y, z: V3((x, y, Z + z))
    # grip, and the arm: it steps out to -X past the sheaves, comes down behind the seat, and forks into the frame
    p.box((.13, .20, .15), MT, '#6b7277', at=q(-.05, 0, -.035), bevel=.03, dirt=0); p.box((.05, .26, .06), MT, '#c79a35', at=q(-.03, 0, .035), bevel=.015, dirt=0, wear=0)
    p.tube([q(-.06, 0, -.04), q(-.17, .0, -.07), q(-.215, .01, -.18), q(-.21, .04, -.52), q(-.12, .16, -.80), q(-.02, .27, -1.06), q(0, .325, -1.32), q(0, .315, -1.62)], [.036] * 6 + [.034, .032], MT, GAL, seg=6, dirt=0, wear=0, smooth=70)
    side = [(.30, -1.18), (.325, -1.16), (.33, -1.24), (.22, -1.70), (.17, -1.805), (.06, -1.825), (-.30, -1.80), (-.385, -1.82), (-.40, -1.90)]
    for s in (-1, 1): p.tube([q(s * .76, y, z) for y, z in side[2:]], .024, MT, GAL, seg=5, dirt=0, wear=0, smooth=70)
    p.tube([q(-.76, .33, -1.24), q(-.74, .345, -1.17), q(-.66, .35, -1.14), q(.66, .35, -1.14), q(.74, .345, -1.17), q(.76, .33, -1.24)], .024, MT, GAL, seg=6, caps=False, dirt=0, wear=0, smooth=70)
    p.tube([q(-.76, -.30, -1.815), q(.76, -.30, -1.815)], .018, MT, GAL, seg=5, caps=False, dirt=0, wear=0); p.tube([q(-.76, .20, -1.80), q(.76, .20, -1.80)], .018, MT, GAL, seg=5, caps=False, dirt=0, wear=0)
    seat, back = [], []
    for i in range(4): seat.append(p.box((1.50, .125, .034), WD, OAK[i % 3], at=q(0, -.315 + .142 * i, -1.772 - .006 * i), rot=(1.5, 0, 0), bevel=.010, dirt=0, wear=.7))
    for i in range(3): z = -1.60 + .155 * i; back.append(p.box((1.50, .030, .13), WD, OAK[(i + 1) % 3], at=q(0, .205 + (z + 1.70) * .235, z), rot=(-13, 0, 0), bevel=.010, dirt=0, wear=.7))
    # safety bar, tipped up over the back, with its footrest folded
    bar = [(.76, .30, -1.30), (.80, .16, -1.02), (.79, -.10, -.80), (.70, -.17, -.755)]
    p.tube([q(-x, y, z) for x, y, z in bar] + [q(x, y, z) for x, y, z in bar[::-1]], .021, MT, '#c8a03a', seg=6, dirt=0, wear=0, smooth=70)
    p.tube([q(-.02, .27, -1.06), q(.0, .31, -1.14)], .02, MT, GAL, seg=5, dirt=0)
    for s in (-1, 1): p.tube([q(s * .42, -.36, -1.80), q(s * .42, -.43, -2.05), q(s * .42, -.40, -2.262)], .016, MT, GAL, seg=5, dirt=0, wear=0)
    p.tube([q(-.52, -.40, -2.278), q(.52, -.40, -2.278)], .022, MT, '#8b9399', seg=6, dirt=0, wear=0)
    # the crust on the seat, with the print of two passengers who did get off
    def crust(u, v):
        x, y = -.73 + 1.46 * u, -.36 + .50 * v; e = min(u, 1 - u) * 1.46; g = min(v, 1 - v) * .50; h = .058 * min(1, e / .06) ** .5 * min(1, g / .05) ** .5 if min(e, g) > 0 else 0
        for c in (-.36, .36):
            for d in (-.085, .085): h -= .043 * math.exp(-(((x - c - d) / .085) ** 2 + ((y + .06) / .135) ** 2) ** 1.5)
        return q(x, y, -1.758 + max(-.004, h))
    grid(p, crust, [.001, .035, .10, .17, .22, .265, .32, .39, .5, .61, .68, .735, .78, .83, .90, .965, .999], [.002, .12, .42, .72, .92, .998], SNOW, SNOW_TOP, snow=True)
    def pillow(u, v):          # on the top rail, thicker at one end
        t = pi * v; h = (.10 + .045 * sin(3.2 * u + .6) + .015 * sin(17 * u)) * min(1, max(0, min(u, 1 - u)) / .07) ** .5; return q(-.72 + 1.44 * u, .335 - .062 * cos(t) * (.4 + .6 * min(1, max(0, min(u, 1 - u)) / .05) ** .5), -1.165 + h * max(0, sin(t)) ** .75 + .015 * min(0, sin(t) - .5))
    grid(p, pillow, [.001, .04, .2, .4, .6, .8, .96, .999], [0, .12, .35, .6, .85, 1], SNOW, SNOW_TOP, snow=True)
    p.icicles(q(-.6, -.37, -1.80), q(.7, -.37, -1.80), 6, .13, .011, seg=3, mat=SNOW, color='#cfe8f6')
    p.finish(ao_reach=.5, off_centre=True)


# ================================================================= the finish
LET = {'F': (1.36, [(0, 0), (0, 1), (1.36, 1), (1.28, .72), (.44, .72), (.44, .60), (1.14, .60), (1.07, .34), (.44, .34), (.44, 0)]), 'I': (.44, [(0, 0), (0, 1), (.44, 1), (.44, 0)]),
       'N': (1.50, [(0, 0), (0, 1), (.42, 1), (1.08, .44), (1.08, 1), (1.50, 1), (1.50, 0), (1.10, 0), (.42, .57), (.42, 0)]), 'H': (1.46, [(0, 0), (0, 1), (.44, 1), (.44, .64), (1.02, .64), (1.02, 1), (1.46, 1), (1.46, 0), (1.02, 0), (1.02, .36), (.44, .36), (.44, 0)]),
       'S': (1.42, [(.06, 0), (0, .27), (.94, .27), (1.0, .32), (.94, .38), (.24, .38), (.08, .44), (0, .56), (0, .82), (.08, .95), (.24, 1), (1.34, 1), (1.42, .73), (.48, .73), (.42, .68), (.48, .63), (1.18, .63), (1.34, .57), (1.42, .45), (1.42, .18), (1.34, .05), (1.18, 0)])}


def lc_finish_arch():
    p = Prop('lc_finish_arch', kind='hero', seed=53); R, W, DK, AL = '#c22f2b', '#ece9e2', '#232528', '#a2a9ae'; HOT, GO = 'glow_ff5a3c', 'glow_7dff9a'
    scuff = lambda q, n, c: c * (1 - .16 * max(0, nz(q, 2.6, 4))) - np.array([.10, .10, .09]) * c * max(0, 1 - q[2] / .8)
    for s in (-1, 1):
        def pad(u, v, s=s): x, y, nx, ny = rsq(u, .270, .06); return (s * 2.7 + x, y, -.05 + 3.33 * v), (nx, ny, 0)
        quilt(p, pad, 8, 7, PL, lambda i, j: R if j % 2 == 0 else W, puff=.030, fn=scuff, dirt=.7)
        for j in range(1, 7): z = -.05 + 3.33 * j / 7; p.tube([V3((s * 2.7 + rsq(i / 20, .272, .06)[0], rsq(i / 20, .272, .06)[1], z)) for i in range(21)], .010, PL, '#8d2320', seg=4, caps=False, wear=0, dirt=0)
        # lacing up the outside, timing eye inside
        for i in range(12):
            z = .22 + .25 * i; x = s * 3.004; p.tube([(x, -.05, z), (x + s * .008, 0, z + .06), (x, .05, z + .12)], .008, PL, '#f4f1e8', seg=4, wear=0, dirt=0); p.tube([(x, .05, z), (x + s * .004, 0, z + .06), (x, -.05, z + .12)], .008, PL, '#f4f1e8', seg=4, wear=0, dirt=0)
        e = s * 2.405; p.box((.09, .20, .26), PL, DK, at=(e - s * .03, 0, 1.02), bevel=.02, dirt=0); p.lathe([(.062, -.03), (.066, .02), (.05, .024), (.046, .004)], PL, '#4a4e54', at=(e - s * .078, 0, 1.06), rot=(0, -90 * s, 0), seg=14, dirt=0, wear=0); disc(p, (e - s * .085, 0, 1.06), .047, (-s, 0, 0), HOT if s > 0 else GO, '#ffffff', seg=12)
        p.tube([(e - s * .03, .03, .90), (e - s * .02, .06, .6), (e - s * .025, -.02, .3), (e - s * .02, .02, .02)], .009, PL, DK, seg=5, dirt=0, wear=0)
        p.box((.50, .50, .16), PL, AL, at=(s * 2.7, 0, 3.32), bevel=.03, dirt=0)
    # one post is wearing goggles
    g = lambda u, z, o=.0: V3((-2.7 + rsq(u, .30 + o, .08)[0], rsq(u, .30 + o, .08)[1], z))
    V = [g(i / 24, 2.62 + dz + .03 * cos(2 * pi * i / 24 - pi / 4), .012) for i in range(25) for dz in (-.045, .045)]; p.mesh(V, [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(24)], PL, '#2f8f86', wear=0, dirt=0, smooth=60)
    lens = [(.27, .02), (.265, .085), (.20, .125), (.08, .115), (0, .095), (-.08, .115), (-.20, .125), (-.265, .085), (-.27, .02), (-.24, -.07), (-.15, -.11), (-.06, -.09), (0, -.035), (.06, -.09), (.15, -.11), (.24, -.07)]
    poly(p, lens, (-2.7, -.302, 2.645), s=1.0, mat=PL, col='#1d1e22', d=.065, b=.02, wear=0); poly(p, lens, (-2.7, -.366, 2.645), s=.84, mat=PL, col='#e08a2c', off=.004, top='#f6cf62', bottom='#b03a5a', wear=0); poly(p, [(-.17, .02), (-.13, .06), (-.06, .06), (-.13, -.05)], (-2.7, -.367, 2.66), mat=PL, col='#fff0c8', off=.008)
    # --- truss, seen from below
    for y in (-.20, .20):
        for z in (3.44, 3.98): p.tube([(-2.96, y, z), (2.96, y, z)], .030, PL, AL, seg=7, dirt=0, wear=0)
        for i in range(12): x = -2.9 + i * .4833; p.tube([(x, y, 3.44 if i % 2 else 3.98), (x + .4833, y, 3.98 if i % 2 else 3.44)], .016, PL, '#8d959b', seg=5, caps=False, dirt=0, wear=0)
    for i in range(13): x = -2.9 + i * .4833; p.tube([(x, -.20, 3.44), (x, .20, 3.44)], .016, PL, '#8d959b', seg=5, caps=False, dirt=0, wear=0); i < 12 and p.tube([(x, -.20 if i % 2 else .20, 3.44), (x + .4833, .20 if i % 2 else -.20, 3.44)], .014, PL, '#8d959b', seg=5, caps=False, dirt=0, wear=0)
    lid = p.box((5.94, .50, .03), PL, '#7f878d', at=(0, 0, 4.03), bevel=.008, dirt=0)
    # --- banner, both faces: taut, laced to the frame, one corner has let go
    Z0, Z1, X = 3.385, 4.02, 2.93; hs = .335; gap = .17; total = sum(LET[c][0] for c in 'FINISH') + gap * 5
    for s in (-1, 1):
        r = frame((0, s, 0))[0]
        def cloth(u, v, s=s, r=r):
            x = -X + 2 * X * u; z = Z0 + (Z1 - Z0) * v; pull = .010 * sin(u * 2 * pi * 9) * (abs(2 * v - 1) ** 3); y = .268 + pull
            k = max(0, (u - .935) / .065) * max(0, 1 - v / .55)          # the loose corner curls up and out
            if s > 0: k = 0
            return r * (x - k * .10) + V3((0, s * (y + min(.028, k * .06)), z + k * .22))
        us = sorted(set([*np.linspace(0, .92, 28), .935, .955, .975, 1])); grid(p, cloth, us, [0, .10, .32, .62, .90, 1], PL, '#f1ece0', flip=False, vary=.03, dirt=0, smooth=80, fn=lambda q, n, c: c * (1 - .14 * max(0, nz((q[0], 0, q[2] * .4), 2.2, 3))))
        def on(x, z, o): return r * x + V3((0, s * (.281 + o), z))
        # chequers: two rows under the lettering, up to the torn corner
        for col, ph in ((DK, 0), ):
            V, F = [], []
            for row in range(2):
                for i in range(76):
                    if (i + row) % 2 == ph: continue
                    x0 = -X + i * 2 * X / 76; x1 = x0 + 2 * X / 76
                    if s < 0 and x1 > X * .86: continue
                    k = len(V); z = Z0 + .012 + row * .068; V += [on(x0, z, 0), on(x1, z, 0), on(x1, z + .068, 0), on(x0, z + .068, 0)]; F.append((k, k + 1, k + 2, k + 3))
            p.mesh(V, F, PL, col, wear=0, dirt=0, vary=.03)
        x = -total * hs / 2
        for ch in 'FINISH':
            w, P = LET[ch]; sk = lambda q, x=x: (x + (q[0] + .16 * (q[1] - .5)) * hs, 3.625 + q[1] * hs)
            for dx, dz, o, col in ((.022, -.022, .001, '#1f2a3a'), (0, 0, .004, R)):
                V = [on(sk(q)[0] + dx, sk(q)[1] + dz, o) for q in P[::-1]]; p.mesh(V, [tuple(range(len(V)))], PL, col, wear=0, dirt=0, vary=.02)
            x += (w + gap) * hs
        for e in (-1, 1):                                                                                            # speed bars and a peak at each end
            for i in range(3): a = e * (1.50 + .17 * i); p.mesh([on(a + e * q[0] * 1.0, 3.625 + q[1] * hs, .001) for q in ([(0, 0), (.09, 0), (.19, .5), (.09, 1), (0, 1), (.10, .5)] if e > 0 else [(0, 0), (.10, .5), (0, 1), (.09, 1), (.19, .5), (.09, 0)])], [tuple(range(6))], PL, ('#e0862c', '#d8562c', R)[2 - i], wear=0, dirt=0)
            c = e * 2.40; p.mesh([on(c + q[0], 3.62 + q[1], .001) for q in ((-.26, 0), (.26, 0), (.12, .20), (.06, .14), (-.06, .34))], [(0, 1, 2, 3, 4)], PL, '#27466b', wear=0, dirt=0); p.mesh([on(c + q[0], 3.62 + q[1], .003) for q in ((-.125, .23), (-.07, .20), (-.04, .235), (.0, .20), (.028, .195), (-.06, .34))], [(0, 1, 2, 3, 4, 5)], PL, '#ffffff', wear=0, dirt=0)
        p.nails([on(-X + .06 + i * (2 * X - .12) / 23, 3.995, .004) for i in range(24)], r=.018, normal=(0, s, 0), mat=PL, color='#b99a4a')
        # lamps: a red and a green in deep hoods
        for x, m in ((-2.78, HOT), (2.78, GO)):
            C = V3((x, s * .285, 3.80)); p.box((.17, .05, .25), PL, DK, at=C, bevel=.02, dirt=0, wear=0); disc(p, C + V3((0, s * .025, .0)), .058, (0, s, 0), m, '#ffffff', seg=12, off=.006)
    for x in (-2.985, 2.985): p.box((.03, .46, .60), PL, '#7f878d', at=(x, 0, 3.72), bevel=.008, dirt=0)
    # a good throw, still up there
    sp = [(math.cos(t) * k, math.sin(t) * k) for t, k in zip(np.linspace(0, 2 * pi, 15)[:-1], (.17, .09, .15, .10, .19, .10, .13, .09, .17, .10, .21, .10, .14, .10))]
    p.snow_lumps([(1.22, -.285, 3.74, .115, .035, .11), (1.32, -.285, 3.80, .05, .022, .05), (1.14, -.285, 3.64, .06, .024, .07), (1.30, -.285, 3.65, .045, .02, .05), (1.11, -.285, 3.80, .04, .02, .04), (1.24, -.285, 3.56, .025, .016, .06), (1.37, -.285, 3.70, .025, .015, .025)], blend=.035, rough=.006, tris=260)
    for s in (-1, 1): p.icicles((-2.4, s * .27, 3.39), (2.3, s * .27, 3.39), 13, .13, .011, seg=4, mat=SNOW, color='#bfe0f2')
    p.snow_cap([lid], depth=.135, overhang=.25, smooth=3, res=.6, tris=560)
    for s in (-1, 1): g = p.box((.6, .6, .8), PL, '#ffffff', at=(s * 2.7, 0, .3)); p.snow_drift(g, height=.18, reach=.42, lumpy=.6, tris=420); p.drop(g)
    p.finish(ao_reach=.7)


# ================================================================= the lift hut
def lc_lift_hut():
    p = Prop('lc_lift_hut', kind='prop', seed=61); r = p.rnd; G = 'glow_ffc37a'; BR = ['#5a3c28', '#64432c', '#503423', '#6b4a33']; TR, GN, DK = '#8a2f26', '#33564c', '#2a2c30'
    top = lambda y: 2.36 - .30 * abs(y)
    # stone sill, boards, corner posts
    for n, w, at in (((0, -1, 0), 2.6, (-1.3, -1.1)), ((1, 0, 0), 2.2, (1.3, -1.1)), ((0, 1, 0), 2.6, (1.3, 1.1)), ((-1, 0, 0), 2.2, (-1.3, 1.1))):
        ri, _u, nn = frame(n); o = V3((*at, 0)); x = 0; ws = [r.uniform(.8, 1.25) for _ in range(5)]; k = w / sum(ws)
        for q in ws: q *= k; h = r.uniform(.50, .58); slab(p, o + ri * (x + q / 2) - nn * .10 + V3((0, 0, .32 - h / 2)), q - .012, h, .115 + r.uniform(-.012, .012), n, PT, r.choice(['#7d7f80', '#8a8782', '#70757a', '#928b80']), b=.035, wonk=.018, dirt=.7, wear=.5, vary=.12); x += q
        g = (lambda u: top(u - 1.1)) if n[0] else None; hole = [(.34, 1.86, 1.0, 1.93)] if n == (0, -1, 0) else [(.62, 1.42, .30, 1.93)] if n == (1, 0, 0) else []
        boards(p, o - nn * .045 + ri * 0, n, w, .30, 2.05, .165, WD, BR, d=.035, holes=hole, top=g, seg=1 if n[1] >= 0 else 2)
        p.mesh([o + nn * -.05 + V3((0, 0, .3)), o + ri * w + nn * -.05 + V3((0, 0, .3)), o + ri * w - nn * .05 + V3((0, 0, 2.03)), o - nn * .05 + V3((0, 0, 2.03))], [(0, 1, 2, 3)], WD, '#1c120c', wear=0)
        p.box((.13, .13, 1.80), WD, '#4a3020', at=(at[0] * .955, at[1] * .945, 1.18), bevel=.02, dirt=.4)
    # window: warm, frosted in the corners, and the operator has been like that since Tuesday
    x0, x1, z0, z1, y = -.96, .56, 1.0, 1.93, -1.062; f = lambda x, z, o: (x0 + (x1 - x0) * x, y - o, z0 + (z1 - z0) * z)
    p.mesh([f(0, 0, 0), f(1, 0, 0), f(1, 1, 0), f(0, 1, 0)], [(0, 1, 2, 3)], G, '#ffffff')
    man = [(.16, 0), (.17, .13), (.24, .22), (.36, .26), (.37, .38), (.42, .49), (.50, .53), (.585, .49), (.63, .39), (.625, .30), (.68, .25), (.74, .17), (.78, .06), (.78, 0)]; p.mesh([f(a, b, .004) for a, b in man], [tuple(range(len(man)))[::-1]], PT, '#6b3b22', wear=0, dirt=0, ao=0)
    cap = [(.375, .37), (.36, .47), (.42, .62), (.50, .665), (.57, .63), (.625, .53), (.60, .47), (.49, .50)]; p.mesh([f(a, b, .006) for a, b in cap], [tuple(range(len(cap)))[::-1]], PT, '#9a3b28', wear=0, dirt=0, ao=0); disc(p, f(.455, .72, .004), .052, (0, -1, 0), PT, '#c8683c', seg=8, off=.004, ao=0)
    mug = lambda pts, col: p.mesh([f(a, b, .012) for a, b in pts], [tuple(range(len(pts)))[::-1]], PT, col, wear=0, dirt=0, ao=0)
    mug([(.795, 0), (.79, .27), (.885, .27), (.88, 0)], '#a8392a'); p.tube([f(.88, .23, .012), f(.925, .21, .012), f(.925, .11, .012), f(.88, .08, .012)], .012, PT, '#a8392a', seg=4, caps=False, wear=0, dirt=0)
    for x0_, z0_, m in ((.815, .33, 5), (.86, .36, 4)): c = [(x0_ + .011 * sin(i * 1.5), z0_ + .055 * i) for i in range(m)]; w = [.009 * sin(pi * (i + .35) / (m - .3)) for i in range(m)]; mug([(a + e, b) for (a, b), e in zip(c[::-1], w[::-1])] + [(a - e, b) for (a, b), e in zip(c, w)], '#f2d9a6')
    for cx, cz, sx, sz in ((0, 0, 1, 1), (1, 0, -1, 1), (0, 1, 1, -1), (1, 1, -1, -1)):
        k = r.uniform(.8, 1.15); q = [(0, 0), (.30, 0), (.20, .07), (.17, .05), (.10, .16), (.075, .13), (.045, .30), (0, .42)]; q = [f(cx + sx * a * k, cz + sz * b * k, .010) for a, b in q]; p.mesh(q, [tuple(range(8)) if sx * sz > 0 else tuple(range(8))[::-1]], SNOW, '#e4f1fb', wear=0, dirt=0, ao=0)
    for x in (.0, 1.0): slab(p, f(x, .5, -.01), .10, 1.06, .055, mat=PT, col=TR, b=.015, dirt=0, wear=.8)
    for z in (0, 1): slab(p, f(.5, z, -.01), 1.72, .10, .065, mat=PT, col=TR, b=.015, dirt=0, wear=.8)
    slab(p, f(1 / 3, .5, 0), .045, .93, .035, mat=PT, col=TR, b=.01, dirt=0); slab(p, f(2 / 3, .5, 0), .045, .93, .035, mat=PT, col=TR, b=.01, dirt=0); slab(p, f(.5, .70, 0), 1.52, .04, .030, mat=PT, col=TR, b=.01, dirt=0)
    sill = p.box((1.78, .13, .05), PT, '#7c2a22', at=(-.2, -1.10, .955), bevel=.012, dirt=0)
    # the stop button. Taped over.
    p.box((.24, .09, .34), PT, '#e0a92a', at=(.93, -1.10, 1.42), bevel=.025, dirt=0, wear=.9); p.lathe([(.03, 0), (.035, .03), (.075, .035), (.080, .06), (.06, .085), (1e-3, .092)], PT, '#cf2a1c', at=(.93, -1.14, 1.47), rot=(90, 0, 0), seg=10, smooth=60, dirt=0, wear=0)
    for g in (-1, 1): p.mesh([V3((.93, -1.158, 1.47)) + V3((cos(math.radians(g * 42)), 0, sin(math.radians(g * 42)))) * a + V3((-sin(math.radians(g * 42)), 0, cos(math.radians(g * 42)))) * b + V3((0, -y_, 0)) for a, y_ in ((-.17, -.012), (-.07, .072 + g * .002), (.07, .072 + g * .002), (.17, -.012)) for b in (-.022, .022)], [(0, 2, 3, 1), (2, 4, 5, 3), (4, 6, 7, 5)], PT, '#d6d3c8', wear=0, dirt=0)
    p.tube([(.93, -1.09, 1.25), (.93, -1.085, .9), (.96, -1.085, .5), (.96, -1.08, .2)], .014, PT, DK, seg=5, caps=False, dirt=0, wear=0)
    # door on +X
    boards(p, (1.262, -.48), (1, 0, 0), .80, .30, 1.93, .16, PT, [GN, '#2e4f46', '#3a6054'], d=.03, seg=1)
    for u in (-.50, .34): slab(p, (1.255, u, 1.13), .09, 1.70, .05, (1, 0, 0), PT, TR, b=.015, dirt=.3)
    slab(p, (1.255, -.08, 1.96), .94, .10, .055, (1, 0, 0), PT, TR, b=.015, dirt=0); slab(p, (1.285, -.08, .62), .74, .10, .02, (1, 0, 0), PT, GN, b=.008, dirt=0); slab(p, (1.285, -.08, 1.60), .74, .10, .02, (1, 0, 0), PT, GN, b=.008, dirt=0); p.blob(.035, PT, '#d1a54a', at=(1.33, .22, 1.08), sub=1, amp=0, dirt=0)
    # -X wall: shovel on two nails, one mitten waiting for its owner
    n = (-1, 0, 0); p.tube([(-1.325, .35, .92), (-1.325, .33, 1.78)], .018, WD, '#b98a55', seg=6, dirt=0); p.tube([(-1.325, .25, 1.80), (-1.325, .41, 1.80)], .020, PT, TR, seg=6, dirt=0)
    slab(p, (-1.305, .355, .72), .36, .42, .035, n, PT, '#c23a2c', b=.02, roll=2, dirt=.2, wear=1); slab(p, (-1.335, .355, .76), .06, .32, .02, n, PT, '#d9584a', b=.01, roll=2, dirt=0)
    p.nails([(-1.31, .27, 1.72), (-1.31, .41, 1.72)], r=.025, normal=n, mat=PT, color=DK); mitten(p, (-1.285, -.42, 1.66), .21, n, PT, '#d8742c', '#f0e2c4', roll=6); p.nails([(-1.335, -.42, 1.70)], r=.022, normal=n, mat=PT, color=DK)
    # roof
    def sl(s): e = 1.22; return p.mesh([(-1.42 * s, s * -e, 2.02), (1.42 * s, s * -e, 2.02), (1.42 * s, 0, 2.41), (-1.42 * s, 0, 2.41)] + [(-1.42 * s, s * -e, 1.95), (1.42 * s, s * -e, 1.95), (1.42 * s, 0, 2.34), (-1.42 * s, 0, 2.34)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (3, 7, 4, 0)], WD, '#6a4a32', wear=0, dirt=0)
    ro = [sl(1), sl(-1)]
    for s in (-1, 1): p.icicles((-1.35, s * 1.24, 1.99), (1.35, s * 1.24, 1.99), 5, .25, .017, seg=4, mat=SNOW, color='#bfe0f2')
    ch = p.lathe([(.085, 0), (.085, .36), (.075, .40)], PT, '#74797d', at=(-.72, -.70, 2.12), rot=(3, 5, 0), seg=9, dirt=0); p.lathe([(.05, -.06), (.05, 0), (.13, 0), (.12, .015), (1e-3, .075)], PT, '#8a8f93', at=(-.68, -.725, 2.565), rot=(3, 9, 0), seg=9, dirt=0)
    p.snow_cap(ro, depth=.20, overhang=.42, angle=60, bank=.1, tris=250)
    g = p.box((2.6, 2.2, .8), PT, '#ffffff', at=(0, 0, .3), bevel=.1); p.snow_drift(g, height=.30, reach=.50, lumpy=.6, tris=155); p.drop(g); p.finish(ao_reach=.7)


# ================================================================= the gate
def lc_slalom_gate():
    p = Prop('lc_slalom_gate', kind='repeat', seed=71); r = p.rnd; p.budget = 600; RED = '#c8372a'
    def pole(s, z): return V3((s * .6 + s * .012 * sin(z * 2.2) + (.035 if s > 0 else -.01) * (z / 1.9) ** 2, .018 * sin(z * 1.6 + s), z))
    scuff = lambda q, n, c: c * (1 + .9 * max(0, nz((q[0], q[1], q[2] * 2), 5, 3)) * float(sm(.7, 1.0, q[2]) * (1 - sm(1.35, 1.7, q[2]))))
    for s in (-1, 1):
        p.tube([pole(s, z) for z in (.17, .6, .95, 1.3, 1.65, 1.9)], [.021, .020, .019, .018, .017, .014], PL, '#d8402f', seg=6, smooth=80, dirt=0, wear=0, fn=scuff); p.tube([pole(s, z) for z in (-.05, .045, .06, .15, .17)], [.034, .034, .025, .025, .018], PL, '#26282b', seg=6, dirt=0, wear=0)
        p.tube([pole(s, z) + V3((-.017, -.008, 0)) for z in (.45, .9, 1.4, 1.88)], [.006, .014, .017, .008], SNOW, '#eef6ff', seg=4, caps=False, smooth=80, wear=0, dirt=0)
        m = 9; V, N, F = [], [], []; w = [r.uniform(.85, 1.2) for _ in range(m)]
        for R, z in ((.045, .015), (.11, .085), (.20, .055), (.33, -.03)):
            for i in range(m): t = 2 * pi * i / m; V.append(pole(s, 0) + V3((R * w[i] * cos(t), R * w[i] * .9 * sin(t), z + (.02 * sin(t * 2 + s) if .1 < R < .3 else 0)))); N.append(V3((cos(t) * (-.7 if R < .1 else .1 if R < .15 else .45), sin(t) * (-.7 if R < .1 else .1 if R < .15 else .45), .9)).normalized())
        p.mesh(V, [(j * m + i, j * m + m + i, j * m + m + (i + 1) % m, j * m + (i + 1) % m) for j in range(3) for i in range(m)], SNOW, SNOW_TOP, normals=N, snow=True)
    def cloth(u, v): a, b = pole(-1, .8 + .65 * v), pole(1, .8 + .65 * v); q = a.lerp(b, u); q.y -= .042 * sin(pi * u) * (1 + .3 * sin(5 * v + 4 * u)); q.z += -.022 * sin(pi * u) * (2 * v - 1); return q
    E = .075; H = .12; us = np.linspace(E, 1 - E, 7); tone = lambda q, n, c: c * (1 - .15 * max(0, nz(q, 4, 5)))
    grid(p, cloth, us, np.linspace(H, 1 - H, 4), CL, RED, dirt=0, fn=tone, bottom='#a92d22')
    for uu, vv in (([0, E], (0, H, .5, 1 - H, 1)), ([1 - E, 1], (0, H, .5, 1 - H, 1)), (us, (0, H)), (us, (1 - H, 1))): grid(p, cloth, uu, vv, CL, '#f2eee4', dirt=0, vary=.03)
    a, b = V3(cloth(.62, .30)), V3(cloth(.74, .66)); d = (b - a).normalized()                       # one racer took the short way; it has been mended since
    p.mesh([a + V3((0, -.004, 0)), a.lerp(b, .5) + V3((.012, -.006, -.004)), b + V3((0, -.004, 0)), a.lerp(b, .5) + V3((-.012, -.006, .004))], [(0, 1, 2, 3)], CL, '#4a1410', dirt=0, wear=0, ao=0)
    for i in range(5): c = a.lerp(b, .1 + .2 * i); g = V3((d.z, 0, -d.x)); g = (g + d * r.uniform(-.4, .4)).normalized() * .032; p.mesh([c - g - d * .005 + V3((0, -.008, 0)), c + g - d * .005 + V3((0, -.008, 0)), c + g + d * .005 + V3((0, -.008, 0)), c - g + d * .005 + V3((0, -.008, 0))], [(0, 1, 2, 3)], CL, '#f2eee4', dirt=0, wear=0, ao=0)
    for s in (-1, 1):
        for z in (.83, 1.42): p.tube([pole(s, z - .022), pole(s, z + .022)], .030, PL, '#26282b', seg=5, dirt=0, wear=0)
    p.finish(ao_reach=.4)


# ================================================================= buildings
def logs(p, at, n, w, z0, z1, row, cols, rng=None, step=5.5, mat=WD):
    """A log wall: half-round courses, each its own tone. rng(z) -> (u0, u1) for gables."""
    r, _u, nn = frame(n); at = V3((at[0], at[1], 0)); V, N, F, T = [], [], [], []; z = z0; an = [math.radians(a) for a in (-86, -40, 0, 40, 86)]
    while z < z1 - row * .4:
        u0, u1 = rng(z + row / 2) if rng else (0, w)
        if u1 - u0 > .25:
            m = max(1, round((u1 - u0) / step)); t = lin(p.rnd.choice(cols)) * p.rnd.uniform(.85, 1.12); k = len(V); bow = p.rnd.uniform(-.02, .02)
            for i in range(m + 1):
                x = u0 + (u1 - u0) * i / m
                for a in an: V.append(at + r * x + nn * (.14 * cos(a)) + V3((0, 0, z + row / 2 + sin(a) * row * .5 + bow * sin(pi * i / m)))); N.append(nn * cos(a) + V3((0, 0, sin(a)))); T.append(t * (.32 if abs(a) > 1.2 else .8 if a < 0 else 1.05))
            F += [(k + i * 5 + j, k + i * 5 + 5 + j, k + i * 5 + 6 + j, k + i * 5 + 1 + j) for i in range(m) for j in range(4)]
        z += row
    return p.mesh(V, F, mat, '#ffffff', normals=N, tint=T, wear=0, dirt=0, vary=.05, grain=tuple(r))


def rubble(p, at, n, w, z0, z1, sw, sh, cols, avoid=(), mat=ST, step=None):
    """A fieldstone wall: rough courses of pillowy stones (10 triangles each) over dark mortar. avoid = (u0, u1, z0, z1) left open."""
    r, u, nn = frame(n); at = V3((at[0], at[1], 0)); R = p.rnd; m = round((z1 - z0) / sh); k = round(w / sw); V, F, T = [], [], []
    for j in range(m):
        za, zb = z0 + (z1 - z0) * j / m, z0 + (z1 - z0) * (j + 1) / m; xs = [0] + sorted(w * (i + (.5 if j % 2 else 0) + R.uniform(-.28, .28)) / k for i in range(1, k)) + [w]
        for a, b in zip(xs, xs[1:]):
            if any(a > c - .1 and b < d + .1 and za > e - .1 and zb < f + .1 for c, d, e, f in avoid): continue
            q = len(V); g = .035; h = R.uniform(.05, .13); t = lin(R.choice(cols)) * R.uniform(.8, 1.15); J = lambda: R.uniform(-.05, .05); o = [(a + g + J() * .5, za + g + J()), (b - g + J() * .5, za + g + J()), (b - g + J() * .5, zb - g + J()), (a + g + J() * .5, zb - g + J())]; c = ((a + b) / 2, (za + zb) / 2)
            V += [at + r * x + V3((0, 0, z)) for x, z in o] + [at + r * (c[0] + (x - c[0]) * R.uniform(.62, .80)) + V3((0, 0, c[1] + (z - c[1]) * R.uniform(.52, .72))) + nn * h for x, z in o]; T += [t * .45] * 4 + [t] * 4
            F += [(q + i, q + (i + 1) % 4, q + 4 + (i + 1) % 4, q + 4 + i) for i in range(4)] + [(q + 4, q + 5, q + 6, q + 7)]
    return p.mesh(V, F, mat, '#ffffff', tint=T, wear=0, dirt=.5, vary=.05, smooth=60)


def stones(p, at, n, w, z0, z1, k, cols, size=(.22, .42), avoid=(), mat=ST):
    """Fieldstones standing proud of a wall, never two on top of each other."""
    r, u, nn = frame(n); at = V3((at[0], at[1], 0)); done = []
    for _ in range(k * 14):
        if len(done) >= k: break
        s = p.rnd.uniform(*size); x, z = p.rnd.uniform(s, w - s), p.rnd.uniform(z0 + s * .7, z1 - s * .7)
        if any(a - s < x < b + s and c - s * .8 < z < d + s * .8 for a, b, c, d in avoid) or any(math.hypot((x - a) / 1.15, (z - b) * 1.15) < (s + c) * .93 for a, b, c in done): continue
        done.append((x, z, s)); m = p.rnd.randint(5, 7); ph = p.rnd.random(); q = [(s * p.rnd.uniform(.82, 1.12) * 1.12 * cos(2 * pi * (i + ph) / m), s * p.rnd.uniform(.82, 1.12) * .78 * sin(2 * pi * (i + ph) / m)) for i in range(m)]
        poly(p, q, at + r * x + V3((0, 0, z)), n=n, mat=mat, col=p.rnd.choice(cols), d=p.rnd.uniform(.06, .11), b=.045 if size[0] > .2 else 0, wear=.5, vary=.14, smooth=50)


def lit(p, G, at, n, w, h, frm='#e6dcc6', bars=(3, 2), t=.11, sill=None, inside=(), frost=0, mat=WD, dark='#5a3018', d=.10):
    """A glowing window with frame and glazing bars; at = centre on the wall. inside: silhouettes in 0..1 window space."""
    r, u, nn = frame(n); c = V3(at); f = lambda x, z, o: c + r * (x - .5) * w + u * (z - .5) * h + nn * o
    p.mesh([f(0, 0, .03), f(1, 0, .03), f(1, 1, .03), f(0, 1, .03)], [(0, 1, 2, 3)], G, '#ffffff')
    for q, col in inside: q = q if sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q))) > 0 else q[::-1]; p.mesh([f(a, b, .038) for a, b in q], [tuple(range(len(q)))], mat, col or dark, wear=0, dirt=0, ao=0)
    if frost:
        for cx, cz, sx, sz in ((0, 0, 1, 1), (1, 0, -1, 1), (0, 1, 1, -1), (1, 1, -1, -1)): k = p.rnd.uniform(.7, 1.2) * frost; q = [f(cx + sx * a * k, cz + sz * b * k, .044) for a, b in ((0, 0), (.30, 0), (.20, .07), (.17, .05), (.10, .16), (.075, .13), (.045, .30), (0, .42))]; p.mesh(q, [tuple(range(8)) if sx * sz > 0 else tuple(range(8))[::-1]], SNOW, '#e4f1fb', wear=0, dirt=0, ao=0)
    V = [f(x, z, 0) + r * (2 * x - 1) * t * e + u * (2 * z - 1) * t * e + nn * o for e, o in ((0, .03), (.12, d), (1, d), (1, 0)) for x, z in ((0, 0), (1, 0), (1, 1), (0, 1))]
    p.mesh(V, [(i * 4 + j, i * 4 + 4 + j, i * 4 + 4 + (j + 1) % 4, i * 4 + (j + 1) % 4) for i in range(3) for j in range(4)], mat, frm, dirt=0, wear=0)
    V, F = [], []
    for hor, m in ((0, bars[0]), (1, bars[1])):
        for i in range(1, m):
            k = len(V); e = u * .028 if hor else r * .028; a, b = (f(0, i / m, .055), f(1, i / m, .055)) if hor else (f(i / m, 0, .058), f(i / m, 1, .058)); V += [a - e, b - e, b + e, a + e] if hor else [a - e, a + e, b + e, b - e]; F.append((k, k + 1, k + 2, k + 3))
    if V: p.mesh(V, F, mat, frm, dirt=0, wear=0, ao=.5)
    if sill is not None: sill.append(p.box((w + .4, .24, .08) if abs(nn.y) > .5 else (.24, w + .4, .08), mat, frm, at=f(.5, 0, .10) - u * (t + .03), bevel=0, dirt=0, wear=0))
    return f


def slope(p, q, mat, col, th=.16, **kw):
    """A roof slab from its four corners (eave left, eave right, ridge right, ridge left, seen from outside)."""
    q = [V3(v) for v in q]; n = (q[1] - q[0]).cross(q[3] - q[0]).normalized(); lo = [v - n * th for v in q]
    return p.mesh(q + lo, [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, 4 + i, 4 + (i + 1) % 4, (i + 1) % 4) for i in range(4)], mat, col, wear=0, dirt=0, **kw)


def fatcicles(p, a, b, n, L, r):
    p.icicles(a, b, n, L, r, seg=4, mat=SNOW, color='#bfe0f2')


HEAD = lambda x, z, s: [(x + s * .8 * cos(t), z + s * sin(t)) for t in np.linspace(0, 2 * pi, 8)[:-1]]


def lc_lodge():
    p = Prop('lc_lodge', kind='hero', seed=83); r = p.rnd; G = 'glow_ffb866'; F = -6.0; X = 11.6; BK = 4.6
    LOG, STN = ['#8a5a34', '#7c4f2d', '#966540', '#83552f'], ['#8d8a86', '#7a7d82', '#9c948a', '#6d7076', '#a59a8a']; CR, GRN, RED, DK = '#eadfc6', '#2f5a4a', '#a8352a', '#4a2f1e'
    EZ, EY, RZ, RY = 5.75, -7.5, 10.75, -.6; k = (RZ - EZ) / (RY - EY); BY = 6.0; bz = lambda y: EZ + (y - EY) * k if y < RY else RZ - (y - RY) * k
    sills = []
    # --- walls: stone below, logs above
    win = [(-9.5, 2.3), (-6.2, 2.3), (-2.9, 2.3), (6.6, 2.5), (9.8, 2.0)]; door = 2.3
    for n, w, at in (((0, -1, 0), 2 * X, (-X, F)), ((1, 0, 0), BK - F, (X, F)), ((-1, 0, 0), BK - F, (-X, BK))):
        ri, _u, nn = frame(n); o = V3((*at, 0)); m = round(w / 1.45); gridp = lambda u, v: o + ri * w * u + V3((0, 0, -.4 + 3.95 * v)) + nn * (.02 + .02 * nz((u * w, v * 3, at[0]), 1.1))
        grid(p, gridp, np.linspace(0, 1, m + 1), np.linspace(0, 1, 4), ST, '#6f6d6c', dirt=.6, vary=.12)
        av = [(x + X - ww / 2 - .1, x + X + ww / 2 + .1, 1.0, 2.8) for x, ww in win] + [(door + X - 1.4, door + X + 1.4, 0, 3.1)] if n[0] == 0 else [(w / 2 - 1.0, w / 2 + 1.0, 1.0, 2.6)]
        rubble(p, (at[0] + n[0] * .04, at[1] + n[1] * .04), n, w, -.1, 3.4, *((1.2, .59) if n[0] == 0 else (1.6, .78)), STN, av)
        rng = None
        if n[0]:
            def rng(z, w=w, s=n[0]):
                ya, yb = EY + (z + .35 - EZ) / k, RY + (RZ - z - .35) / k; ya, yb = max(F, ya), min(BK, yb); return (ya - F, yb - F) if s > 0 else (BK - yb, BK - ya)
        p.mesh([o - nn * .1 + ri * a + V3((0, 0, z)) for a, z in (((0, 3.3), (w, 3.3), (w, bz(at[1] + ri.y * w) - .25), (w - (BK - RY) if n[0] > 0 else BK - RY, RZ - .3), (0, bz(at[1]) - .25)) if n[0] else ((0, 3.3), (w, 3.3), (w, 6.5), (0, 6.5)))], [tuple(range(5 if n[0] else 4))], WD, '#1d120b', wear=0, dirt=0)
        logs(p, at, n, w, 3.5, 6.6 if not n[0] else 10.2, .40, LOG, rng)
        if n[0]: lit(p, G, V3((n[0] * (X + .12), (F + BK) / 2, 1.85)), n, 2.0, 1.5, GRN, (3, 2)); lit(p, G, V3((n[0] * (X + .12), (F + BK) / 2 - .4, 5.0)), n, 1.7, 1.4, GRN, (2, 2))
    for s in (-1, 1):                                      # log ends crossing at the corners
        for i in range(7): z = 3.70 + .40 * i; hx = [(.18 * cos(t), .18 * sin(t)) for t in np.linspace(0, 2 * pi, 8)[:-1]]; poly(p, hx, (s * X, F, z), mat=WD, col='#c49460', d=.46, wear=0, fn=lambda q, n, c: c if n[1] < -.7 else c * .5)
        for i in range(0, 7, 2): poly(p, hx, (s * X, F, 3.70 + .40 * i), n=(s, 0, 0), mat=WD, col='#c49460', d=.46, wear=0, fn=lambda q, n, c: c if abs(n[0]) > .7 else c * .5)
    # --- the great gable, off centre and none too symmetrical
    GX0, GX1, AX, GY = -8.9, .5, -3.5, F - .25; GL, GR_, AZ = 5.3, 6.0, 11.1; kl, kr = (AZ - GL) / (AX - GX0), (AZ - GR_) / (GX1 - AX)
    gr = lambda z: (max(0, (z + .45 - GL) / kl), (GX1 - GX0) - max(0, (z + .45 - GR_) / kr))
    logs(p, (GX0, GY), (0, -1, 0), 0, 3.5, 7.0, .36, LOG, gr); boards(p, (GX0, GY), (0, -1, 0), GX1 - GX0, 6.9, 0, .34, WD, ['#8f6a45', '#7f5b3a', '#9a7550'], d=.10, top=lambda u: max(6.9, min(GL + u * kl, GR_ + (GX1 - GX0 - u) * kr) - .30), seg=1)
    slab(p, ((GX0 + GX1) / 2, GY - .05, 6.92), GX1 - GX0 - .5, .26, .22, mat=WD, col=DK, b=.03, dirt=0)
    gw = [(-6.35, 7.25), (-1.20, 7.25), (-1.95, 8.30), (-3.5, 10.05), (-5.05, 8.45)]; y = GY - .12        # tall glazing with a party going on
    p.mesh([(x, y, z) for x, z in gw], [tuple(range(5))], G, '#ffffff')
    def shade(q, col='#5a3018', o=.01): q = q if sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q))) > 0 else q[::-1]; p.mesh([(a, y - o, b) for a, b in q], [tuple(range(len(q)))], WD, col, wear=0, dirt=0, ao=0)
    for x, h, arm in ((-5.6, .80, 1), (-4.75, .92, 0), (-2.55, .86, -1), (-1.85, .72, 0)):
        shade([(x - .24, 7.25), (x + .24, 7.25), (x + .22, 7.25 + h * .72), (x + .10, 7.25 + h * .84), (x - .10, 7.25 + h * .84), (x - .22, 7.25 + h * .72)]); shade(HEAD(x, 7.25 + h * 1.0, .15))
        if arm: shade([(x + arm * .16, 7.25 + h * .62), (x + arm * .20, 7.25 + h * .78), (x + arm * .46, 7.25 + h * 1.12), (x + arm * .52, 7.25 + h * 1.04)]); shade([(x + arm * .44, 7.25 + h * 1.08), (x + arm * .62, 7.25 + h * 1.12), (x + arm * .60, 7.25 + h * 1.38), (x + arm * .42, 7.25 + h * 1.34)], '#8a4a20')
    shade([(-3.75, 7.25), (-3.25, 7.25), (-3.05, 7.50), (-3.30, 7.48), (-3.12, 7.85), (-3.33, 7.82), (-3.5, 8.45), (-3.67, 7.82), (-3.88, 7.85), (-3.70, 7.48), (-3.95, 7.50)], '#3f4a24')
    bar = lambda a, b, w, d=.10, col=CR: slab(p, ((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2), w, math.dist(a, b), d, mat=WD, col=col, b=.015, roll=-math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])), dirt=0, wear=.3)
    for a, b in zip(gw, gw[1:] + gw[:1]): bar(a, b, .16, .14)
    for x, zt in ((-5.05, 8.45), (-3.5, 10.0), (-1.95, 8.3)): bar((x, 7.25), (x, zt), .09)
    bar((-5.05, 8.38), (-1.95, 8.38), .09)
    # carved truss out at the edge of the roof
    ty = GY - 1.22
    def beam(a, b, w, d=.16, col=DK): slab(p, ((a[0] + b[0]) / 2, ty + d, (a[1] + b[1]) / 2), w, math.dist(a, b), d, mat=WD, col=col, b=.03, roll=-math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])), dirt=0, wear=.5); slab(p, ((a[0] + b[0]) / 2, ty, (a[1] + b[1]) / 2), w, math.dist(a, b), d, (0, 1, 0), WD, col, b=0, roll=math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])), dirt=0, wear=0)
    fl, fr = lambda x: GL + (x - GX0) * kl, lambda x: GR_ + (GX1 - x) * kr
    beam((-5.3, fl(-5.3) - .35), (-2.1, fr(-2.1) - .35), .20); beam((AX, 8.75), (AX, AZ - .45), .22); beam((-4.6, 9.0), (AX, 10.2), .14); beam((-2.6, 9.0), (AX, 10.2), .14)
    poly(p, [(-.09, 0), (0, -.34), (.09, 0), (.17, .10), (.17, .34), (-.17, .34), (-.17, .10)], (AX, ty, 8.55), mat=WD, col='#b07a45', d=.10, b=.02, back=True)
    # --- roofs
    RC = '#51453c'; roofs = [slope(p, [(-X - 1.1, EY, EZ), (X + 1.3, EY, EZ), (X + 1.3, RY, RZ), (-X - 1.1, RY, RZ)], WD, RC, .20), slope(p, [(X + 1.3, BY, bz(BY)), (-X - 1.1, BY, bz(BY)), (-X - 1.1, RY, RZ), (X + 1.3, RY, RZ)], WD, RC, .20)]
    f0, bk, o = GY - 1.35, .3, .75
    roofs += [slope(p, [(GX0 - o, bk, GL - o * kl), (GX0 - o, f0, GL - o * kl), (AX, f0, AZ), (AX, bk, AZ)], WD, RC, .20), slope(p, [(GX1 + o, f0, GR_ - o * kr), (GX1 + o, bk, GR_ - o * kr), (AX, bk, AZ), (AX, f0, AZ)], WD, RC, .20)]
    for (xa, za), (xb, zb) in (((GX0 - o, GL - o * kl), (AX, AZ)), ((AX, AZ), (GX1 + o, GR_ - o * kr))): L = V3((xb - xa, 0, zb - za)).normalized(); d = V3((L.z, 0, -L.x)) * .34; a, b = V3((xa, f0 - .05, za)), V3((xb, f0 - .05, zb)); p.mesh([a + d, b + d, b, a, a + d + V3((0, .12, 0)), b + d + V3((0, .12, 0))], [(0, 1, 2, 3), (4, 5, 1, 0)], WD, '#6d4a30', wear=0, dirt=0)
    p.box((2 * X + 2.4, .12, .32), WD, '#6d4a30', at=(.1, EY - .02, EZ - .12), bevel=.02, dirt=0)
    for s, x in ((1, X + 1.32), (-1, -X - 1.12)):
        for y0, z0 in ((EY, EZ), (BY, bz(BY))): q = [(x, y0, z0 - .32), (x, y0, z0 + .03), (x, RY, RZ + .03), (x, RY, RZ - .32)]; p.mesh(q, [(0, 1, 2, 3) if (s > 0) == (y0 > 0) else (3, 2, 1, 0)], WD, '#6d4a30', wear=0, dirt=0)
    # dormers, with a sleepless guest
    for i, x in enumerate((4.3, 8.5)):
        dy, w, zb, ze, zt = -5.2, 1.05, bz(-5.2) - .1, 8.65, 9.75; yr = lambda z: EY + (z - EZ) / k
        boards(p, (x - w, dy), (0, -1, 0), 2 * w, zb, 0, .3, WD, ['#8f6a45', '#7f5b3a', '#9a7550'], d=.05, top=lambda u: min(ze + u * (zt - ze) / w, ze + (2 * w - u) * (zt - ze) / w) - .1, seg=1)
        for s in (-1, 1): p.mesh([(x + s * w, dy, zb), (x + s * w, dy, ze), (x + s * w, yr(ze), ze)], [(0, 1, 2) if s < 0 else (2, 1, 0)], WD, '#6f4c30', wear=0, dirt=0); e = .34; sl = (zt - ze) / w; q = [(x + s * (w + e), dy - .45, ze - e * sl), (x + s * (w + e), yr(ze), ze - e * sl), (x, yr(zt) + .1, zt), (x, dy - .45, zt)]; roofs.append(slope(p, q if s > 0 else [q[1], q[0], q[3], q[2]], WD, RC, .13))
        ins = [(HEAD(.46, .50, .15), None), ([(.18, 0), (.76, 0), (.70, .30), (.56, .38), (.36, .38), (.22, .30)], None), ([(.31, .56), (.62, .56), (.70, .74), (.86, .66), (.80, .88), (.60, .86)], '#a8452c'), (HEAD(.86, .62, .07), '#e8c08a')] if i else []
        lit(p, G, (x, dy - .05, 8.12), (0, -1, 0), 1.15, 1.05, CR, (2, 2) if not i else (1, 1), sill=sills, inside=ins)
    # --- balcony
    b0, b1 = -7.30, F; flr = p.box((2 * X - .1, b0 * -1 + b1 + .15, .14), WD, '#7a5638', at=(0, (b0 + b1) / 2, 3.47), bevel=.02, dirt=0); p.box((2 * X, .14, .26), WD, DK, at=(0, b0, 3.38), bevel=.03, dirt=0)
    for i in range(13): p.box((.17, 1.45, .20), WD, '#5e3f28', at=(-X + .3 + i * (2 * X - .6) / 12, (b0 + b1) / 2 - .16, 3.24), bevel=0, dirt=0)
    out = [(.06, 0), (.115, .27), (.05, .46), (.115, .65), (.06, .90)]; out = out + [(-a, b) for a, b in out[::-1]]
    n = 40; V, Fc, T = [], [], []; gap = (door - .95, door + .95)
    for i in range(n):
        x = -X + .35 + i * (2 * X - .7) / (n - 1)
        if gap[0] < x < gap[1]: continue
        q = len(V); t = lin(r.choice(['#a8763f', '#9c6c3a', '#b38049'])) * r.uniform(.85, 1.1); m = len(out)
        V += [(x + a, b0 - .02, 3.55 + b) for a, b in out]; T += [t] * m; Fc.append(tuple(q + j for j in range(m)))
    p.mesh(V, Fc, WD, '#ffffff', tint=T, wear=0, dirt=0, grain=(0, 0, 1)); rail = [p.box((gap[0] + X, .16, .10), WD, DK, at=((gap[0] - X) / 2, b0, 4.47), bevel=.02, dirt=0), p.box((X - gap[1], .16, .10), WD, DK, at=((gap[1] + X) / 2, b0, 4.47), bevel=.02, dirt=0)]
    BRK = [(0, 0), (.78, 0), (.78, -.10), (.52, -.16), (.44, -.30), (.28, -.34), (.22, -.52), (.10, -.58), (.10, -.80), (0, -.84)]
    for x in (-X + .15, -9.75, .85, 5.15, 7.4, X - .15): p.box((.22, .22, 2.25), WD, DK, at=(x, b0, 4.62), bevel=.03, dirt=0, wear=.6); [poly(p, BRK, (x + s * .11, b0 - .05, 5.72), mat=WD, col='#7a5232', off=0, flip=s < 0) for s in (-1, 1) if abs(x + s) < X]
    for x in (-X + .15, -7.8, -4.5, -1.1, door - 1.45, door + 1.45, 8.3, X - .15): p.box((.28, .28, 3.5), WD, DK, at=(x, b0 + .08, 1.55), bevel=.035, dirt=.6, wear=.6); [poly(p, BRK, (x + s * .14, b0 + .02, 3.26), mat=WD, col='#7a5232', off=0, flip=s < 0) for s in (-1, 1) if abs(x + s) < X]
    # balcony doors and windows
    for x, w in ((-6.9, 1.5), (-3.5, 2.2), (-.9, 1.3)): lit(p, G, (x, GY - .13, 4.75), (0, -1, 0), w, 1.9, CR, (2 if w < 2 else 4, 3))
    for x, ins in ((2.4, ()), (6.3, [([(.0, 0), (.0, 1), (.30, 1), (.20, .5), (.06, 0)], '#a8452c'), ([(1, 0), (1, 1), (.70, 1), (.80, .5), (.94, 0)], '#a8452c')]), (9.6, [([(.0, 0), (.0, 1), (.30, 1), (.20, .5), (.06, 0)], '#a8452c'), ([(1, 0), (1, 1), (.70, 1), (.80, .5), (.94, 0)], '#a8452c')])):
        lit(p, G, (x, F - .13, 4.85), (0, -1, 0), 1.5, 1.6, CR, (2, 2), inside=ins)
        for s in (-1, 1): slab(p, (x + s * 1.18, F - .13, 4.85), .50, 1.72, .06, mat=WD, col=GRN, b=0, dirt=0, wear=.6); poly(p, [(0, -.10), (.11, .02), (.09, .10), (.04, .10), (0, .05), (-.04, .10), (-.09, .10), (-.11, .02)], (x + s * 1.18, F - .19, 5.25), mat=WD, col='#ecdcae', off=.006)
    # --- ground floor windows: dinner is on
    table = [([(0, .0), (1, 0), (1, .22), (0, .22)], '#7a3d1c')]
    for i, (x, w) in enumerate(win):
        ins = list(table) + [q for j, a in enumerate((.16, .38, .62, .84)) if (i + j) % 4 for q in ((HEAD(a, .53, .085), None), ([(a - .085, .22), (a + .085, .22), (a + .07, .40), (a, .46), (a - .07, .40)], None))]
        lit(p, G, (x, F - .16, 1.88), (0, -1, 0), w, 1.75, CR, (4, 2), t=.14, sill=sills, inside=ins, frost=.5); slab(p, (x, F - .12, 3.0), w + .7, .24, .20, mat=WD, col=DK, b=0, dirt=0)
    lit(p, G, (-.35, F - .16, 1.95), (0, -1, 0), .75, 1.2, CR, (2, 2), t=.12, sill=sills)
    # --- the door, its lamps, and the management
    for s in (-1, 1):
        boards(p, (door + (s - 1) * .56, F - .20), (0, -1, 0), 1.12, .25, 2.75, .28, WD, [RED, '#9b2f25', '#b53d30'], d=.05, seg=1)
        for z in (.75, 2.2): slab(p, (door + s * .56, F - .25, z), .96, .10, .025, mat=WD, col='#2b2422', b=.01, dirt=0); 
        lit(p, G, (door + s * .56, F - .245, 1.72), (0, -1, 0), .50, .50, '#2b2422', (2, 2), t=.05, d=.05); p.tube([(door + s * .10, F - .26, 1.05), (door + s * .10, F - .36, 1.12), (door + s * .10, F - .36, 1.42), (door + s * .10, F - .26, 1.49)], .03, WD, '#d6a849', seg=6, dirt=0, wear=0)
        slab(p, (door + s * 1.27, F - .10, 1.45), .26, 2.9, .26, mat=WD, col=DK, b=.04, dirt=.4)
        p.tube([(door + s * 1.45, b0 - .06, 2.75), (door + s * 1.45, b0 - .32, 2.80), (door + s * 1.45, b0 - .34, 2.70)], .025, WD, '#2b2422', seg=5, dirt=0); p.lathe([(.05, -.02), (.10, .02), (.12, .28)], G, '#ffffff', at=(door + s * 1.45, b0 - .34, 2.32), seg=6); p.lathe([(.18, 0), (.10, .10), (1e-3, .16)], WD, '#2b2422', at=(door + s * 1.45, b0 - .34, 2.58), seg=6, dirt=0); p.cyl(.12, .05, WD, '#2b2422', at=(door + s * 1.45, b0 - .34, 2.30), seg=6, bevel=0, dirt=0)
    slab(p, (door, F - .10, 2.95), 2.95, .34, .30, mat=WD, col=DK, b=.04, dirt=0)
    for z, d in ((.02, 1.3), (.14, .7)): p.box((3.1 - z * 3, d, .26), ST, '#8d8a86', at=(door, F - .2 - d / 2, z), bevel=.04, wonky=.02)
    # carved moose, in goggles, where the railing should have been
    M = V3((door, b0 - .06, 4.30)); FUR = '#8c5a30'; carve = lambda q, n, c: c * (.82 + .30 * abs(sin(q[2] * 9 + 3 * nz(q, 1.4, 2))))
    poly(p, [(-.80, -.72), (.80, -.72), (.95, -.1), (.55, .62), (0, .80), (-.55, .62), (-.95, -.1)], M + V3((0, .10, -.02)), mat=WD, col=DK, d=.12, b=.03, back=True)
    p.tube([M + V3(q) for q in ((0, .0, -.05), (0, -.30, .02), (0, -.50, .10), (0, -.68, .0), (0, -.86, -.20), (0, -1.0, -.36), (0, -1.08, -.46))], [.40, .38, .33, .27, .25, .27, .15], WD, FUR, seg=10, smooth=70, dirt=0, wear=0, fn=carve)
    for s in (-1, 1):
        p.blob(.055, WD, '#2a1a10', at=M + V3((s * .13, -1.13, -.38)), sub=1, amp=0, dirt=0); p.tube([M + V3((s * .30, -.32, .18)), M + V3((s * .52, -.36, .30)), M + V3((s * .66, -.40, .26))], [.07, .10, .02], WD, FUR, seg=6, smooth=70, dirt=0, wear=0)
        ant = [(.14, .10), (.40, .10), (.62, .18), (.80, .02), (.88, .22), (1.08, .14), (1.10, .38), (1.34, .40), (1.26, .62), (1.44, .80), (1.20, .84), (1.18, 1.06), (.98, .90), (.82, 1.04), (.76, .78), (.60, .74), (.52, .46), (.30, .30), (.14, .28)]
        poly(p, ant, M + V3((0, -.30, .12)), mat=WD, col='#d8b880', d=.10, b=.03, flip=s < 0, back=True, smooth=40, bottom='#b58a52')
        p.blob(.17, WD, '#e2822a', at=M + V3((s * .155, -.62, .22)), scale=(1, .55, .85), sub=1, amp=0, dirt=0, wear=0, top='#ffd27a', bottom='#a83a5c', smooth=80); p.lathe([(.17, -.05), (.215, -.04), (.215, .03), (.165, .045)], WD, '#20242a', at=M + V3((s * .155, -.63, .22)), rot=(90, 0, 0), seg=10, dirt=0, wear=0)
    p.tube([M + V3((.36 * sin(t), -.42 - .16 * cos(t), .24 + .10 * cos(t))) for t in np.linspace(-2.2, 2.2, 11)], .055, WD, '#2f8f86', seg=5, dirt=0, wear=0)
    # --- somebody's long johns, frozen stiff in the wind
    p.tube([(5.15, b0 - .16, 5.52), (6.3, b0 - .16, 5.42), (7.4, b0 - .16, 5.52)], .012, WD, '#e8dcc0', seg=4, dirt=0, wear=0)
    suit = [(-.15, 0), (-.08, -.04), (.08, -.04), (.15, 0), (.32, -.02), (.62, -.30), (.52, -.42), (.27, -.24), (.24, -.62), (.34, -1.22), (.17, -1.24), (.02, -.76), (-.10, -1.22), (-.28, -1.18), (-.24, -.62), (-.27, -.24), (-.58, -.36), (-.65, -.22), (-.32, -.02)]
    poly(p, suit, (6.05, b0 - .13, 5.42), mat=WD, col='#c43a2e', n=(.18, -1, .10), roll=9, d=.10, b=.03, back=True, smooth=50, wear=0); [p.blob(.022, WD, '#f0e6d0', at=(6.05 - .16 * z * .0 + .02, b0 - .25 + z * .02, 5.28 - z), sub=0, amp=0, dirt=0) for z in (0, .14, .28)]
    for x in (6.85, 7.08): poly(p, [(-.07, 0), (.07, 0), (.07, -.30), (.20, -.40), (.17, -.50), (-.03, -.48), (-.07, -.38)], (x, b0 - .13, 5.46), mat=WD, col='#e0c060' if x < 7 else '#4a7a9a', roll=12, d=.06, b=.015, back=True, wear=0)
    # --- firewood, skis
    for x0, x1, rows in ((5.35, 7.85, 3), (8.8, 11.0, 2), (-7.4, -5.0, 2)):
        for j in range(rows):
            x = x0 + (j % 2) * .17
            while x < x1: s = r.uniform(.15, .195); m = 6; ph = r.random(); poly(p, [(s * r.uniform(.9, 1.08) * cos(2 * pi * (i + ph) / m), s * r.uniform(.9, 1.08) * sin(2 * pi * (i + ph) / m)) for i in range(m)], (x, F - .55 - r.uniform(0, .07), .17 + j * .285), mat=WD, col=r.choice(['#d8b078', '#c99a62', '#e0bd8a', '#b98850']), d=.12, wear=0, dirt=.3, vary=.12, fn=lambda q, n, c: c if n[1] < -.8 else c * .35); x += .345
        p.box((x1 - x0 + .1, .5, rows * .285 - .02), WD, '#3a2618', at=((x0 + x1) / 2 - .05, F - .31, rows * .145), bevel=0, wear=0)
    SK = [(-.05, 0), (.05, 0), (.04, .9), (.055, 1.75), (.035, 1.95), (0, 2.02), (-.035, 1.95), (-.055, 1.75), (-.04, .9)]
    for i, (x, c, ro) in enumerate(((-1.05, '#d8562c', 5), (-.93, '#d8562c', 1), (.42, '#3f7fae', -3), (.55, '#3f7fae', -7), (4.35, '#e0b23a', 4), (4.48, '#e0b23a', 0), (4.78, '#4f9a72', -4), (4.92, '#4f9a72', -8))): poly(p, SK, (x, F - .78, .04), mat=WD, col=c, n=(0, -1, .27), roll=ro, d=.035, top='#efe6d2', dirt=0)
    p.mesh([(X, BK, -.3), (-X, BK, -.3), (-X, BK, 6.4), (X, BK, 6.4)], [(0, 1, 2, 3)], ST, '#6f6d6c', dirt=0, wear=0)      # plain back: nobody goes there, but the sun does
    pent = p.mesh([(GX0 + .3, EY, EZ), (GX1 - .2, EY, EZ), (GX1 - .2, GY - .02, bz(GY)), (GX0 + .3, GY - .02, bz(GY))], [(0, 1, 2, 3)], WD, RC, wear=0)
    # --- chimneys
    ch = []
    for x, y, zb, zt, w, d in ((2.0, -1.5, 9.3, 11.75, 1.35, 1.1), (10.2, -2.9, 8.2, 11.25, 1.5, 1.2)):
        p.tess(p.box((w, d, zt - zb), ST, '#77736f', at=(x, y, (zb + zt) / 2), bevel=0, wonky=.04, dirt=0), 1.6); stones(p, (x - w / 2, y - d / 2), (0, -1, 0), w, zb + .3, zt - .15, 7, STN, (.17, .30)); stones(p, (x + w / 2, y - d / 2), (1, 0, 0), d, zb + .3, zt - .15, 3, STN, (.19, .30)); stones(p, (x - w / 2, y + d / 2), (-1, 0, 0), d, zb + .3, zt - .15, 3, STN, (.19, .30))
        ch.append(p.box((w + .3, d + .3, .16), ST, '#9c968e', at=(x, y, zt), bevel=.03, dirt=0)); [p.lathe([(.17, 0), (.15, .35), (.18, .38), (.12, .40)], ST, '#8a5240', at=(x + s * w * .24, y, zt + .06), seg=8, dirt=0) for s in (-1, 1)]
    # --- a hundred winters: ridge and floors sag, the whole house leans on its good side
    def sag(v):
        t = float(sm(3.0, 10.5, v.z)); return V3((v.x + .16 * t * (v.z - 3) / 8, v.y, v.z - .42 * t * math.exp(-((v.x - 5.2) / 4.2) ** 2) - .10 * float(sm(2.8, 3.6, v.z)) * math.exp(-((v.x - 6.5) / 3) ** 2)))
    p.tess(roofs, 4.6); p.bend([o for o in p.parts], sag)
    fatcicles(p, sag(V3((1.6, EY - .05, EZ - .2))), sag(V3((X + 1.1, EY - .05, EZ - .2))), 10, .8, .055); fatcicles(p, sag(V3((-X - .9, EY - .05, EZ - .2))), sag(V3((-9.9, EY - .05, EZ - .2))), 6, .8, .05); fatcicles(p, (GX0 - .5, f0 - .02, GL - .45 * kl - .3), (AX - .9, f0 - .02, AZ - .9 * kl - .3), 8, .6, .05); fatcicles(p, (AX + .7, f0 - .02, AZ - .7 * kr - .3), (GX1 + .5, f0 - .02, GR_ - .5 * kr - .3), 7, .6, .05)
    p.snow_cap(roofs, depth=.52, overhang=.45, angle=66, smooth=1.4, tris=780); p.snow_cap([pent], depth=.30, overhang=.3, tris=170); p.drop(pent); p.snow_cap(ch, depth=.26, overhang=.3, tris=110); p.snow_cap(rail, depth=.13, overhang=.35, tris=165, under=None); p.snow_cap(sills, depth=.09, overhang=.2, tris=170)
    g = [p.box((door - 1.9 + X, .8, 1), ST, '#fff', at=((door - 1.9 - X) / 2, F - .1, .3)) if False else p.box((X + door - 1.9, 10.4, 1), ST, '#ffffff', at=((door - 1.9 - X) / 2, -.8, .3)), p.box((X - door - 1.9, 10.4, 1), ST, '#ffffff', at=((X + door + 1.9) / 2, -.8, .3))]
    p.snow_drift(g, height=.42, reach=1.5, tris=250); [p.drop(q) for q in g]
    p.finish(ao_reach=1.6, off_centre=True)


def lc_patrol_hut():
    p = Prop('lc_patrol_hut', kind='hero', seed=97); r = p.rnd; G = 'glow_ffd9a0'; F, X, BK = -4.0, 5.55, 3.4; EY, EZ, RY, RZ, BY = -4.65, 2.72, -.2, 4.55, 3.9; k = (RZ - EZ) / (RY - EY); RED, WH, DK = '#b5352b', '#e9e6de', '#2b2f35'
    BL = ['#6d8496', '#5f7688', '#7b91a1', '#66808f', '#879aa6']; bz = lambda y: EZ + (y - EY) * k if y < RY else RZ - (y - RY) * k
    weather = lambda q, n, c: c * (1 - .28 * max(0, nz((q[0] * 2, q[1] * 2, q[2] * .5), 1.2, 6))) + np.array([.16, .16, .15]) * max(0, nz((q[0] * 3, q[1] * 3, q[2] * .4), 1.7, 14)) * .6
    for n, w, at, hole in (((0, -1, 0), 2 * X, (-X, F), []), ((1, 0, 0), BK - F, (X, F), []), ((-1, 0, 0), BK - F, (-X, BK), [])):
        ri, _u, nn = frame(n); o = V3((*at, 0)); tp = (lambda u, s=n[0]: bz(F + u if s > 0 else BK - u) - .14) if n[0] else (lambda u: 2.86)
        boards(p, o - nn * .04, n, w, .32, 0, .235, WD, BL, d=.04, holes=hole, top=tp, fn=weather); slab(p, o + ri * w / 2 - nn * .1 + V3((0, 0, .08)), w + .06, .66, .16, n, WD, '#6f7274', b=.03, dirt=.8)
        for u in (0, w): p.box((.17, .17, 2.75), WD, WH, at=o + ri * u + V3((0, 0, 1.45)), bevel=.02, dirt=.5, wear=.7)
        if n[0]: lit(p, G, o + ri * w * .5 + V3((0, 0, 1.75)) + nn * .02, n, 1.3, .95, RED, (3, 2), mat=PT, frost=.8)
    # --- race control: a glazed bay leaning out over the course
    a0, a1, z0, z1, y0, y1 = -5.0, -1.2, .95, 2.52, F - .55, F - .85; zz = lambda v: z0 + (z1 - z0) * v; yy = lambda v: y0 + (y1 - y0) * v
    boards(p, (a0, F - .58), (0, -1, 0), a1 - a0, .15, .92, .235, WD, BL, d=.04, seg=1, fn=weather); [boards(p, (x, F - .55 if s > 0 else F), (s, 0, 0), .55, .15, .92, .235, WD, BL, d=.03, seg=1, fn=weather) for x, s in ((a1, 1), (a0, -1))]
    sill = p.box((a1 - a0 + .2, .74, .09), PT, RED, at=((a0 + a1) / 2, F - .36, .95), bevel=.02, dirt=0, wear=.8)
    W = lambda x, v, o=0.0: V3((x, yy(v) - o, zz(v))); p.mesh([W(a0, 0), W(a1, 0), W(a1, 1), W(a0, 1)], [(0, 1, 2, 3)], G, '#ffffff')
    for x, s in ((a1, 1), (a0, -1)): q = [(x, y0, z0), (x, F, z0), (x, F, z1), (x, y1, z1)]; p.mesh(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], G, '#ffffff'); p.tube([(x, y0, z0), (x, y1, z1)], .06, PT, RED, seg=4, dirt=0, wear=0); p.box((.10, .10, z1 - z0), PT, RED, at=(x, F - .02, (z0 + z1) / 2), bevel=0, dirt=0)
    sh = lambda q, col='#5a3420', o=.008: p.mesh([W(a0 + (a1 - a0) * a, b, o) for a, b in (q if sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q))) > 0 else q[::-1])], [tuple(range(len(q)))], PT, col, wear=0, dirt=0, ao=0)
    sh([(0, 0), (1, 0), (1, .14), (0, .14)], '#7a4526')
    for x, h, look in ((.13, .52, 1), (.50, .60, 0), (.82, .47, -1)):
        sh([(x - .072, .14), (x + .072, .14), (x + .066, h - .12), (x + .02, h - .05), (x - .02, h - .05), (x - .066, h - .12)]); sh([(x + .034 * cos(t), h + .035 + .092 * sin(t)) for t in np.linspace(0, 2 * pi, 10)[:-1]])
        if look: sh([(x + look * .02, h + .02), (x + look * .02, h + .085), (x + look * .085, h + .10), (x + look * .085, h + .0)], '#2c1c14', .012); sh([(x + look * .05, h - .16), (x + look * .075, h - .14), (x + look * .072, h + .02), (x + look * .052, h + .02)])
        else: sh([(x - .040, h + .06), (x + .040, h + .06), (x + .034, h + .16), (x - .034, h + .16)], '#a8452c', .012); sh([(x - .004, .14), (x + .004, .14), (x + .004, .36), (x - .004, .36)], '#2c1c14', .014); sh([(x + .012 * cos(t), .39 + .036 * sin(t)) for t in np.linspace(0, 2 * pi, 8)[:-1]], '#2c1c14', .015)
    for i in range(4):                                     # panes, each frosted in its corners
        u0, u1 = i / 4, (i + 1) / 4
        for cx, cz, sx, sz in ((u0, 0, 1, 1), (u1, 0, -1, 1), (u0, 1, 1, -1), (u1, 1, -1, -1)): m = r.uniform(.6, 1.2) * .25; sh([(cx + sx * a * m, cz + sz * b * m * 2.6) for a, b in ((0, 0), (.42, 0), (.26, .07), (.22, .05), (.12, .16), (.09, .13), (.05, .30), (0, .42))], '#eef6ff', .016)
    for i in range(5): x = a0 + (a1 - a0) * i / 4; p.tube([W(x, 0, .02), W(x, 1, .02)], .045 if i % 4 else .065, PT, RED, seg=4, dirt=0, wear=0)
    for v in (0, 1): p.tube([W(a0 - .03, v, .02), W(a1 + .03, v, .02)], .065, PT, RED, seg=4, dirt=0, wear=0)
    # --- door with a mountain on it
    dx = .30; boards(p, (dx - .47, F - .02), (0, -1, 0), .94, .12, 2.15, .235, PT, [RED, '#a92f26', '#bd3f33'], d=.05, seg=1)
    for s in (-1, 1): slab(p, (dx + s * .55, F, 1.15), .15, 2.2, .12, mat=PT, col=WH, b=.02, dirt=.5)
    slab(p, (dx, F, 2.27), 1.35, .16, .14, mat=PT, col=WH, b=.02, dirt=0); disc(p, (dx, F - .07, 1.52), .33, (0, -1, 0), PT, '#f2efe6', seg=20, off=.006)
    ic = lambda q, col, o: p.mesh([(dx + a, F - .07 - o, 1.52 + b) for a, b in q], [tuple(range(len(q)))], PT, col, wear=0, dirt=0, ao=0); ic([(-.26, -.15), (.26, -.15), (.13, .08), (.07, .02), (-.06, .22)], '#27466b', .010); ic([(-.135, .105), (-.09, .075), (-.055, .11), (-.02, .075), (.012, .11), (-.06, .22)], '#f2efe6', .013)
    p.tube([(dx + .36, F - .06, 1.0), (dx + .36, F - .13, 1.02), (dx + .36, F - .13, 1.18), (dx + .36, F - .06, 1.20)], .02, PT, '#c9cdd0', seg=5, dirt=0, wear=0); p.lathe([(.16, 0), (.12, .06), (1e-3, .10)], PT, DK, at=(dx, F - .28, 2.46), seg=10, dirt=0); p.blob(.07, G, '#ffffff', at=(dx, F - .28, 2.43), sub=1, amp=0); p.tube([(dx, F, 2.60), (dx, F - .28, 2.60), (dx, F - .28, 2.55)], .018, PT, DK, seg=5, dirt=0)
    lit(p, G, (3.55, F - .02, 1.95), (0, -1, 0), 1.35, .85, RED, (3, 2), mat=PT, frost=.8)
    # --- rescue toboggan standing by the door, ropes on their pegs
    T0 = V3((1.62, F - .42, .10)); ln = V3((0, .155, 1)).normalized(); ti = lambda u, v: T0 + V3((.34 * (2 * u - 1) * (1 - .25 * max(0, v - .8) / .2), -.10 * (1 - (2 * u - 1) ** 4) * 0 - .16 * max(0, (v - .82) / .18) ** 2, 0)) + ln * 2.25 * v + V3((0, .10 * (1 - (2 * u - 1) ** 6), 0))
    grid(p, ti, [0, .04, .14, .5, .86, .96, 1], [0, .3, .6, .82, .9, 1], PT, '#e2761f', dirt=.2, smooth=60); grid(p, lambda u, v: ti(u, v) + V3((0, .02, 0)), [0, .5, 1], [0, .82, .9, 1], PT, '#b85a16', flip=True, dirt=0)
    for u in (0, 1): p.tube([ti(u, v) for v in (0, .5, .82, .92, 1)], .028, PT, WH, seg=6, dirt=0, wear=0); p.tube([ti(u, .02), ti(u, .02) + V3((0, -.10, .02)), ti(u, .30) + V3((0, -.13, 0)), ti(u, .34)], .016, PT, '#c9cdd0', seg=5, dirt=0, wear=0)
    for v in (.28, .52, .74): p.mesh([ti(u, v + d) + V3((0, -.035, 0)) for u in (0, .5, 1) for d in (-.02, .02)], [(0, 2, 3, 1), (2, 4, 5, 3)], PT, DK, wear=0, dirt=0)
    for x, c, R in ((2.42, '#d9b23c', .24), (4.95, '#4f86a8', .22)):
        for i in range(3): p.tube([(x + (R - .03 * i) * sin(t) * .82, F - .10 - .03 * i, 1.95 - R * 1.1 + (R * 1.25 + .02 * i) * cos(t)) for t in np.linspace(0, 2 * pi, 13)], .024, PT, c, seg=5, caps=False, dirt=0, wear=0)
        p.tube([(x, F - .02, 1.99), (x, F - .22, 2.03)], .022, PT, DK, seg=5, dirt=0); p.tube([(x - .05, F - .19, 1.97), (x + .05, F - .19, 1.86), (x - .04, F - .19, 1.80), (x + .05, F - .19, 1.74)], .024, PT, c, seg=5, dirt=0, wear=0)
    # --- roof: standing-seam steel. Half its snow has already left.
    RX = X + .45; fr = slope(p, [(-RX, EY, EZ), (RX, EY, EZ), (RX, RY, RZ), (-RX, RY, RZ)], PT, '#4f6472', .12); bk = slope(p, [(RX, BY, bz(BY)), (-RX, BY, bz(BY)), (-RX, RY, RZ), (RX, RY, RZ)], PT, '#4f6472', .12); p.tess([fr], 1.4)
    p.paint(fr, color='#7390a0', fn=lambda q, n, c: c * (1 - .16 * max(0, nz((q[0] * 2.5, q[1] * .4, 0), 1.3, 3))))
    for i in range(11): x = 1.0 + i * .48; p.tube([(x, EY, EZ + .02), (x, RY, RZ + .02)], .022, PT, '#8fa9b8', seg=4, caps=True, dirt=0, wear=0)
    p.box((2 * RX, .10, .22), PT, WH, at=(0, EY - .01, EZ - .08), bevel=.02, dirt=0)
    for x in (-RX - .02, RX + .02):
        for y_, z_ in ((EY, EZ), (BY, bz(BY))): q = [(x, y_, z_ - .22), (x, y_, z_ + .02), (x, RY, RZ + .02), (x, RY, RZ - .22)]; p.mesh(q, [(0, 1, 2, 3) if (x > 0) == (y_ > 0) else (3, 2, 1, 0)], PT, WH, wear=0, dirt=0)
    p.mesh([(X, BK, 0), (-X, BK, 0), (-X, BK, 2.9), (X, BK, 2.9)], [(0, 1, 2, 3)], WD, '#5f7688', dirt=0, wear=0)
    # horn on the ridge, wind sock on its mast
    H = V3((-1.9, RY - .05, RZ + .62)); p.tube([(-1.9, RY, RZ - .1), (-1.9, RY, RZ + .62)], .035, PT, DK, seg=6, dirt=0)
    for s in (-1, 1): d = V3((s * .75, -1, -.08)).normalized(); ax = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); h = p.lathe([(.07, -.16), (.085, -.02), (.05, .02), (.07, .16), (.13, .30), (.25, .42), (.265, .425), (.235, .40), (.10, .24), (1e-3, .20)], PT, '#c9ccc8', seg=14, dirt=0, wear=0, smooth=50); h.data.transform(Matrix.Translation(H) @ ax)
    m0 = V3((X - .35, .9, 0)); p.tube([m0 + V3((0, 0, bz(.9) - .2)), m0 + V3((0, 0, 5.42))], [.04, .028], PT, WH, seg=6, dirt=0); p.blob(.05, PT, RED, at=m0 + V3((0, 0, 5.44)), sub=1, amp=0, dirt=0)
    sk = [m0 + V3((-.05 - .30 * i, -.05 * i, 5.24 - .022 * i * i)) for i in range(6)]; rs = [.20, .185, .165, .145, .125, .105]
    for i in range(5): p.tube([sk[i], sk[i + 1]], [rs[i], rs[i + 1]], PT, '#e2701f' if i % 2 == 0 else WH, seg=10, caps=False, dirt=0, wear=0, smooth=70)
    p.tube([sk[5], sk[5] + V3((.02, 0, 0))], [.104, .09], PT, '#5a2c10', seg=10, dirt=0, wear=0)
    fatcicles(p, (-RX + .2, EY - .05, EZ - .15), (.5, EY - .05, EZ - .15), 13, .42, .03)
    # --- snow: the back and the left stay; the right has come down, with one patroller in it
    keep = p.mesh([(-RX, EY, EZ), (.75, EY, EZ), (.45, -3.2, bz(-3.2)), (.95, -2.0, bz(-2.0)), (.65, -1.0, bz(-1.0)), (.9, RY, RZ), (-RX, RY, RZ)], [tuple(range(7))], PT, '#4f6472', wear=0)
    p.snow_cap([keep, bk], depth=.44, overhang=.45, angle=60, tris=1250); p.drop(keep); p.snow_cap([sill], under=[fr], depth=.06, overhang=.2, tris=80)
    crest = p.mesh([(1.0, RY - .30, bz(RY - .30)), (RX, RY - .22, bz(RY - .22)), (RX, RY + .2, RZ), (1.0, RY + .2, RZ)], [(0, 1, 2, 3)], PT, '#4f6472', wear=0); p.snow_cap([crest], depth=.30, overhang=.2, tris=140); p.drop(crest)
    L = [(1.9 + i * .62 + r.uniform(-.1, .1), F - .85 - r.uniform(0, .25), .10, .62 + r.uniform(0, .15), .60, .66 + .16 * sin(i * 1.7 + 1)) for i in range(6)] + [(2.0 + i * .75, F - 1.45 - r.uniform(0, .25), .0, .50, .42, .38 + r.uniform(0, .12)) for i in range(5)] + [(1.6 + r.uniform(0, 4), F - 1.75 - r.uniform(0, .35), .08, *([r.uniform(.12, .2)] * 3)) for _ in range(9)]
    p.snow_lumps(L, blend=.16, rough=.045, tris=1100)
    PX = V3((3.35, F - 1.05, .85))
    for s, ro in ((-1, 16), (1, -21)): poly(p, [(-.055, 0), (.055, 0), (.045, .7), (.062, 1.10), (.04, 1.26), (0, 1.32), (-.04, 1.26), (-.062, 1.10), (-.045, .7)], PX + V3((s * .16, 0, -.25)), s=1.3, mat=PT, col='#2f8f86', n=(s * .3, -1, .10), roll=ro, d=.035, b=.01, back=True, top='#f0e2b0', dirt=0); p.box((.16, .30, .13), PT, DK, at=PX + V3((s * .19 - ro * .001, .13, .10)), rot=(80, ro, 0), bevel=.035, dirt=0)
    A = V3((4.35, F - 1.10, .70)); p.tube([A + V3((0, 0, -.2)), A + V3((.05, -.03, .18)), A + V3((.02, -.05, .38))], [.10, .095, .085], PT, RED, seg=8, smooth=70, dirt=0, wear=0); p.tube([A + V3((.02, -.05, .36)), A + V3((.02, -.05, .44))], [.10, .10], PT, WH, seg=8, dirt=0, wear=0)
    p.tube([A + V3((.02, -.05, .42)), A + V3((.02, -.06, .54)), A + V3((.02, -.06, .66)), A + V3((.02, -.06, .74))], [.07, .10, .09, .03], PT, '#e0a92a', seg=8, smooth=80, dirt=0, wear=0); p.tube([A + V3((.09, -.06, .50)), A + V3((.18, -.07, .60)), A + V3((.20, -.07, .67))], [.04, .045, .02], PT, '#e0a92a', seg=6, smooth=80, dirt=0, wear=0)
    g = p.box((X + .0, 7.4, 1), PT, '#ffffff', at=(-X / 2 - .3, -.3 - .1, .3)); p.snow_drift(g, height=.36, reach=1.0, tris=420); p.drop(g)
    p.finish(ao_reach=1.4, off_centre=True)


if 'ONLY' in globals():
    globals()[ONLY]()
