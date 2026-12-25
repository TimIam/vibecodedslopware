"""Glimmerfae (the Lanternmere Isles, Wickhaven): lighthouses, beached boats and shells on driftwood decks, striped
sailcloth for roofs. They sell light by weight and keep it in jars, under gingham, tied with string."""
import math
from mathutils import Vector
from bld_b_kit import P, tau, mix, srgb, nz, sstep, clamp
from bld_b_parts import *

G_WOOD, G_PLANK, G_SAIL, G_SHELL, G_WALL = 'srf_timber', 'srf_planks', 'srf_canvas', 'srfw_bone', 'srf_plaster'
DRIFT = P(G_WOOD, '#9c8a72', alt='#7c6c58', hi='#b8a88e', n=0.7, f=1.6, jit=0.14, grad=(0.84, 1.08), dirt=0.3)
DRIFT_L = DRIFT.but(c='#bcab8e', alt='#9a8870', hi='#d4c6aa')
DRIFT_D = DRIFT.but(c='#6c5a4a', alt='#54463a', hi='#84705c')
SAIL = P(G_SAIL, '#efe3c6', alt='#dccaa2', n=0.6, f=0.6, grad=(0.86, 1.05), dirt=0.1)
CORAL = P(G_SAIL, '#d9654e', alt='#bb4c42', n=0.6, f=0.6, grad=(0.86, 1.06), dirt=0.1)
AQUA = P(G_SAIL, '#3f9c9c', alt='#2f7c88', n=0.6, f=0.6, grad=(0.86, 1.06), dirt=0.1)
NAVY = P(G_SAIL, '#33466e', alt='#28365a', n=0.6, f=0.6, grad=(0.88, 1.06), dirt=0.1)
SUN = P(G_SAIL, '#e8b44a', alt='#cc922e', n=0.6, f=0.6, grad=(0.88, 1.06), dirt=0.1)
CORD = P(G_SAIL, '#dcc89a', alt='#b8a070', dirt=0.1, grad=(0.9, 1.05))
LIME = P(G_WALL, '#ece0c8', alt='#d6c4a4', lo='#a8a488', hi='#f4ecd8', n=0.6, f=0.7, grad=(0.86, 1.05), dirt=0.4)
LIME_C = P(G_WALL, '#d86a54', alt='#bc5046', lo='#94584a', n=0.6, f=0.7, grad=(0.88, 1.05), dirt=0.3)
LIME_A = P(G_WALL, '#4a9c9a', alt='#377c86', lo='#3c6a68', n=0.6, f=0.7, grad=(0.88, 1.05), dirt=0.3)
SHELLP = P(G_SHELL, '#efdcc6', alt='#e0b8a4', hi='#f8ecdc', n=0.7, f=0.8, grad=(0.86, 1.06), dirt=0.2)
PINK = P(G_SHELL, '#e89a8c', alt='#d07a78', hi='#f4bca8', n=0.7, f=0.9, grad=(0.86, 1.06), dirt=0.1)
BRASS = P(G_WOOD, '#c89a44', alt='#8f6a34', hi='#ecc674', dirt=0, grad=(0.85, 1.2))
IRONF = P(G_WOOD, '#565a62', alt='#7a6050', grad=(0.9, 1.1), dirt=0.2)
DOORC = P(G_WOOD, '#3f8f92', alt='#2f7078', hi='#5cb0ac', n=0.7, f=2, jit=0.12)
DOORP = DOORC.but(c='#d0604c', alt='#a84840', hi='#e08468')
WARM, CYAN, ROSE = P('glow_warm', '#fff'), P('glow_cyan', '#fff'), P('glow_pink', '#fff')
INKC = P(G_SAIL, '#7c2a30', dirt=0, jit=0, grad=(1, 1))


def deck(b, r, z, sq=1.0, w=0.36, paint=DRIFT_L, t=0.1, x0=0, y0=0, seg=0):
    """A round deck of loose boards laid along x."""
    n = int(2 * r * sq / w)
    for i in range(n):
        y = -r * sq + w * (i + 0.5) + (2 * r * sq - n * w) / 2
        h = r * math.sqrt(max(0.04, 1 - (y / (r * sq)) ** 2)) + b.rnd.uniform(-0.06, 0.06)
        b.box((2 * h, w * 0.93, t), (x0 + b.rnd.uniform(-.04, .04), y0 + y, z - t / 2 + b.rnd.uniform(-.012, .012)), paint.but(jit=0.16), bev=0, axis='x')


def piles(b, pts, z, r=0.15, up=0.0, collar=True):
    for x, y in pts:
        h = z + up * b.rnd.uniform(0.8, 1.15)
        b.tube([(x, y, -0.15), (x * 0.995, y * 0.995, h)], r, DRIFT_D, seg=7, cappaint=DRIFT_L, caps=(False, True))
        if collar and up:
            b.lathe([(r * 1.05, -0.07), (r * 1.3, -0.04), (r * 1.3, 0.05), (r * 1.05, 0.08)], CORD, seg=7, loc=(x, y, z + up * 0.45))


def stripes_tower(b, r0, r1, z0, z1, n, turn, paints, rows=9, per=3, loc=(0, 0), belly=0.0, sq=1.0):
    """A round tower painted in winding stripes; each stripe is its own strip, so the edge stays crisp."""
    for i in range(n):
        def f(u, v):
            a = tau * (i + u) / n + turn * v
            r = r0 + (r1 - r0) * v ** 0.75 + belly * math.sin(math.pi * v)
            return (loc[0] + math.cos(a) * r, loc[1] + math.sin(a) * r * sq, z0 + (z1 - z0) * v)
        b.surf(per, rows, f, paints[i % len(paints)], out=(loc[0], loc[1], (z0 + z1) / 2), crease=80)


def sail(b, c, belly, paints, n=6, per=1, nv=5, scallop=0.0, thick=0.03, out='keep'):
    """A cloth on four corners (low left, low right, top right, top left as seen from outside), striped along v."""
    c = [Vector(p) for p in c]
    belly = Vector(belly)
    for i in range(n):
        def f(u, v):
            uu = (i + u) / n
            p = c[0].lerp(c[1], uu).lerp(c[3].lerp(c[2], uu), v) + belly * math.sin(math.pi * uu) ** 0.8 * math.sin(math.pi * min(1, 0.15 + 0.85 * v) * 0.98)
            if v < 0.01 and scallop:
                p = p + (c[0] - c[3]).normalized() * scallop * math.sin(math.pi * u)
            return p
        fs = b.surf(max(per, 2 if scallop else 1), nv, f, paints[i % len(paints)], out=out, thick=thick or 0.03, crease=80, ghost=not thick)
        if not thick:
            b.open_ok(fs)


def parasol(b, r0, z0, r1, z1, n, paints, sag=0.14, nv=4, nu=3, val=0.3, sq=1.0, ribs=True, curve=1.3, seam=None):
    """A sailcloth roof on ribs: slack between them, a cut valance along the eave."""
    def f(i, u, t):
        a = tau * (i + u) / n + math.pi / n - math.pi / 2
        k = 1 - 0.045 * math.sin(math.pi * u) * (1 - t)
        r = (r0 + (r1 - r0) * t) * k
        return Vector((math.cos(a) * r, math.sin(a) * r * sq, z0 + (z1 - z0) * t ** curve - sag * math.sin(math.pi * u) * (1 - t) ** 0.7))
    for i in range(n):
        q = paints[i % len(paints)]
        b.open_ok(b.surf(nu, nv, lambda u, v: f(i, u, v), q, out=(0, 0, z0 - 2), crease=80))
        b.surf(4, 1, lambda u, v: f(i, u, 0) - Vector((0, 0, (val * (0.55 + 0.45 * math.sin(math.pi * u))) * v)), q.but(grad=(0.95, 1.02)), out=(0, 0, z0 - val / 2), thick=0.03, crease=80)
        if ribs:
            b.tube([f(i, 0, t) + Vector((0, 0, 0.03)) for t in (0, 0.35, 0.7, 1)], 0.05, seam or CORD, seg=5, caps=(False, False))
            e = f(i, 0, 0)
            b.lathe([(0.0, -0.09), (0.1, 0), (0.0, 0.1)], BRASS, seg=6, loc=e)
    with b.quiet():
        _parasol_lid(b, f, n)


def _parasol_lid(b, f, n):
    # one underside for the whole roof, following its eave (three.js shadows need it)
    pts = [f(i, u, 0) for i in range(n) for u in (0, 0.5)]
    c = sum(pts, Vector()) / len(pts)
    for i in range(len(pts)):
        b.ngon([pts[i], pts[(i + 1) % len(pts)], c], DRIFT_D, out=(0, 0, -1))


def gingham(b, r, z, h, c1, c2, n=12, frill=0.24, loc=(0, 0, 0), tie=True):
    """A jam-jar cloth: checks over the top, a frill below the string."""
    m = mix(srgb(c1), srgb(c2), 0.5)
    pt = [P(G_SAIL, c, dirt=0, jit=0.03, grad=(0.92, 1.03)) for c in (c1, m, c2)]
    rings = [(0.02, h), (r * 0.42, h * 0.97), (r * 0.8, h * 0.8), (r, h * 0.35), (r * 0.99, 0.0)]
    with b.at((loc[0], loc[1], loc[2] + z)):
        for j in range(4):
            for i in range(n):
                q = pt[(i % 2) + (j % 2)]
                b.surf(2 if j > 1 else 1, 1, lambda u, v: (lambda a, k: (math.cos(a) * k[0], math.sin(a) * k[0], k[1]))(tau * (i + u) / n, rings[j + round(v)]), q, out=(0, 0, -1), crease=85)
        for i in range(n):
            q = pt[i % 2]
            b.surf(2, 1, lambda u, v: (lambda a: (math.cos(a) * r * (0.99 + (0.24 + 0.07 * math.cos(tau * u)) * v), math.sin(a) * r * (0.99 + (0.24 + 0.07 * math.cos(tau * u)) * v), -frill * v * (1 + 0.15 * math.cos(tau * u))))(tau * (i + u) / n), q, out=(0, 0, 1), thick=0.03, crease=85)
        if tie:
            b.lathe([(r * 1.0, -0.05), (r * 1.06, 0.0), (r * 1.0, 0.06)], CORD, seg=n, crease=80)
            with b.at((0, -r * 1.05, 0)):
                for sx in (-1, 1):
                    b.tube(b.curve([(0, 0, 0), (sx * 0.2, -0.06, 0.13), (sx * 0.3, -0.06, 0.0), (0, 0, -0.01)], 2), 0.035, CORD, seg=4, caps=(False, False))
                    b.tube([(0, 0, 0), (sx * 0.12, -0.08, -0.26)], 0.03, CORD, seg=4)


def jar(b, r, h, glow, c1='#d9654e', c2='#f4ead2', n=8, tag=None):
    """A stoppered jar of loose light."""
    b.lathe([(r * 0.86, 0), (r, h * 0.08), (r, h * 0.66), (r * 0.76, h * 0.8)], P(glow, '#fff'), seg=n)
    b.lathe([(r * 1.02, 0.0), (r * 1.05, h * 0.05), (r * 0.9, h * 0.09)], BRASS, seg=n)
    b.lathe([(r * 0.78, h * 0.76), (r * 0.98, h * 0.7), (r * 0.8, h * 0.84), (r * 0.7, h), (0, h * 1.06)], P(G_SAIL, c1, alt=c2, n=0.9, f=5, dirt=0), seg=n, crease=70, out=(0, 0, h * .6))


def scallop(b, r, paint, n=9):
    """A scallop shell standing in the x-z plane, facing -y."""
    f = lambda u, v: (-math.cos(math.radians(8 + 164 * u)) * r * v, -0.07 * v * (1 + (1 if round(u * n * 2) % 2 else -0.4)) - 0.02, math.sin(math.radians(8 + 164 * u)) * r * v * 1.02)
    b.surf(n * 2, 2, f, paint, out=(0, 1, r / 2), thick=0.05, crease=40)


def fsteps(b, y, z, n=2, w=1.5):
    for i in range(n):
        b.box((w, 0.32, 0.09), (0, y - 0.3 * (i + 0.5), z * (1 - (i + 0.7) / (n + 0.4))), DRIFT_L, bev=0.02, axis='x')
    for sx in (-1, 1):
        b.beam((sx * w * 0.42, y, z - 0.1), (sx * w * 0.42, y - 0.3 * n - 0.05, -0.05), 0.09, 0.14, DRIFT_D, bev=0)


def rail(b, pts, h=0.62, paint=DRIFT_D, rope_p=CORD, lamps=None):
    pts = [Vector(p) for p in pts]
    for p in pts:
        b.beam(p - Vector((0, 0, 0.05)), p + Vector((0, 0, h + 0.08)), 0.09, 0.09, paint, bev=0)
    for p, q in zip(pts, pts[1:]):
        for k in ((0.5, 0.95) if h < 0.6 or len(pts) < 9 else (0.9,)):
            m = p.lerp(q, 0.5) + Vector((0, 0, h * k - 0.09))
            b.tube([p + Vector((0, 0, h * k)), m, q + Vector((0, 0, h * k))], 0.025, rope_p, seg=4, caps=(False, False))


def circle_pts(r, a0, a1, n, z, sq=1.0):
    return [(math.cos(math.radians(a0 + (a1 - a0) * i / (n - 1))) * r, math.sin(math.radians(a0 + (a1 - a0) * i / (n - 1))) * r * sq, z) for i in range(n)]


def hull_fn(L, W, H, z0, prow=0.9, sheer=0.35, up=1):
    """Half-section boat hull along y (bow at -y). f(s, t, k): side, 0 at the gunwale to 1 at the keel, 0 bow to 1 stern."""
    def f(s, t, k):
        y = -L / 2 + L * k
        w = W / 2 * (math.sin(math.pi * min(1, k * 0.86 + 0.0) ** 0.72) ** 0.62 if k > 0 else 0)
        w = max(w, 0.02)
        rise = sheer * (abs(k - 0.55) / 0.55) ** 2.2
        a = t * math.pi / 2
        x = s * w * math.cos(a) ** 0.72
        d = math.sin(a) ** 1.25
        yy = y - prow * (1 - t) * (1 - sstep(0, 0.3, k))
        z = z0 + (H * d * (1 - 0.35 * (1 - sstep(0.0, 0.25, k))) - rise * (1 - t)) * up
        return Vector((x, yy, z))
    return f


def register(model):
    @model('bld_house_glimmerfae', dirt='#8a8468')
    def _(b):
        # a lighthouse the size of a cottage: the lamp is a jam jar of fireflies, best before dawn
        ZD, SQ = 0.42, 1.0
        deck(b, 2.42, ZD, 1.02)
        piles(b, [(math.cos(math.radians(a)) * 2.3, math.sin(math.radians(a)) * 2.34) for a in (-50, -8, 32, 72, 108, 148, 188, 230)], ZD, up=0.62)
        fsteps(b, -2.42, ZD, 2, 1.5)
        b.lathe([(1.72, ZD - 0.05), (1.68, ZD + 0.16), (1.5, ZD + 0.26)], P(G_WALL, '#8f9a94', alt='#75807e', dirt=0.6), seg=20, crease=40)
        stripes_tower(b, 1.52, 1.0, ZD + 0.2, 3.62, 6, 1.9, (LIME, LIME_C), rows=9, per=4)
        # gallery
        b.lathe([(0.95, 3.35), (1.36, 3.6), (1.42, 3.62), (1.42, 3.74), (0.8, 3.74)], DRIFT_L, seg=18, crease=35, out=(0, 0, 3.5))
        G = circle_pts(1.33, 0, 360, 11, 3.72)
        rail(b, G, h=0.42)
        # the jar
        zj = 3.74
        b.lathe([(0.94, 0), (1.02, 0.06), (1.03, 0.16), (0.94, 0.22)], BRASS, seg=18, loc=(0, 0, zj), crease=40)
        b.lathe([(0.86, 0.14), (0.98, 0.26), (0.98, 0.9), (0.84, 1.2), (0.56, 1.36), (0.54, 1.5)], P('glass_bfeadf_26', '#fff'), seg=18, loc=(0, 0, zj))
        b.lathe([(0.78, 0.2), (0.86, 0.34), (0.8, 0.52), (0, 0.6)], WARM, seg=12, loc=(0, 0, zj), mod=lambda a, r, z: (r, z + 0.05 * math.sin(3 * a)))
        for i in range(9):
            a = i * 2.4
            drop(b, 0.075, (math.cos(a) * 0.62, math.sin(a) * 0.62, zj + 0.62 + 0.06 * i), WARM if i % 3 else CYAN, seg=5)
        gingham(b, 0.62, zj + 1.5, 0.3, '#c9483c', '#f6ecd6', n=14, frill=0.24)
        with b.at((0.68, -0.68, zj + 0.98), rz=45, rot=(-4, 0, 0)):                     # the label
            b.box((0.82, 0.05, 0.5), (0, -0.05, -0.28), PAPER, bev=0, axis='x')
            for t, z, s in (('BEST BEFORE', -0.17, 0.125), ('DAWN', -0.37, 0.24)):
                with b.at((0, -0.085, z)):
                    b.text(t, s, 0.01, P(G_WOOD, '#a83226', dirt=0, jit=0), bold=0.004)
        # the way in: an arch of driftwood, a striped sail for a porch
        with b.at((0, -1.5, ZD)):
            b.box((1.5, 0.42, 0.14), (0, 0, 1.98), DRIFT, bev=0.03, axis='x')
            door(b, DOORC, DRIFT_L, IRONF, w=1.0, h=1.86, n=4, fr=0.18, window='glow_warm')
        for sx in (-1, 1):
            b.tube([(sx * 1.25, -2.22, ZD), (sx * 1.2, -2.36, 2.34)], 0.075, DRIFT, seg=6)
        sail(b, [(-1.25, -2.4, 2.3), (1.25, -2.4, 2.3), (0.84, -1.0, 3.12), (-0.84, -1.0, 3.12)], (0, 0.02, -0.1), (CORAL, SAIL), n=7, nv=4, scallop=0.17, out='up')
        for a, z in ((38, 1.25), (-40, 1.2), (28, 2.55), (140, 1.3), (205, 1.35), (165, 2.6)):
            with on_wall(b, a, 1.37 if z < 2 else 1.18, z + 0.25, tilt=-6):
                round_window(b, 0.27 if z < 2 else 0.22, DRIFT_L, 'glow_warm', seg=10, t=0.1)
        # a lean-to at the back, half a rowing boat stood on its end
        with b.at((0, 1.42, ZD), rz=180):
            f = lambda s, t, v: (s * 0.72 * math.sin(math.pi * min(1, 0.5 + 0.5 * v)) ** 0.7 * math.cos(t * math.pi / 2) ** 0.7, 0.35 - 0.95 * math.sin(t * math.pi / 2) * (1 - 0.65 * v ** 3), 2.35 * v)
            for s in (-1, 1):
                b.surf(5, 7, lambda u, v: f(s, u, v), P(G_WOOD, '#3f8f92', alt='#2f7078', dirt=0.4), out=(0, 0.6, 1.0), crease=80, swap=True)
            b.tube([f(1, 1, v / 6) for v in range(7)], 0.06, DRIFT_L, seg=5)
        # rail, floats, a net, spare jars
        rail(b, circle_pts(2.24, -52, 42, 5, ZD, 1.02), h=0.6); rail(b, circle_pts(2.24, 138, 232, 5, ZD, 1.02), h=0.6)
        for i, (x, y, z) in enumerate(((1.95, -1.2, 0.68), (2.1, 0.9, 0.72), (-1.9, -1.3, 0.7), (-2.05, 0.9, 0.7))):
            drop(b, 0.17, (x * 1.06, y * 1.06, z), CYAN, seg=7)
        with b.at((-1.55, -1.45, ZD)):
            jar(b, 0.2, 0.5, 'glow_warm')
        with b.at((1.5, -1.62, ZD), rz=-14):
            crate(b, DRIFT, 0.5, 0.42, 0.32, slats=2)
            with b.at((-0.1, 0, 0.08)):
                jar(b, 0.13, 0.4, 'glow_cyan', '#3f9c9c')
            with b.at((0.13, 0.05, 0.08)):
                jar(b, 0.11, 0.34, 'glow_warm')

    @model('bld_house_glimmerfae_b', dirt='#8a8468')
    def _(b):
        # a fishing boat turned over for a roof; the lettering on its side was always a promise: FREE SHIPPING
        ZD = 0.42
        for i in range(14):
            y = -2.4 + 4.95 * (i + 0.5) / 14
            b.box((4.7 + b.rnd.uniform(-.1, .1), 0.33, 0.1), (b.rnd.uniform(-.04, .04), y, ZD - 0.05), DRIFT_L.but(jit=0.16), bev=0, axis='x')
        piles(b, [(sx * 2.25, y) for sx in (-1, 1) for y in (-2.2, -0.7, 0.8, 2.3)], ZD, up=0.5)
        fsteps(b, -2.4, ZD, 2, 1.5)
        W, Y0, Y1, ZW = 1.72, -1.7, 1.95, 2.3
        WALL = P(G_PLANK, '#d8cdb4', alt='#bcae92', hi='#e8dfca', n=0.7, f=0.8, grad=(0.82, 1.04), dirt=0.45)
        for sx in (-1, 1):
            b.surf(4, 3, lambda u, v: (sx * W, Y0 + (Y1 - Y0) * u, ZD + (ZW - ZD) * v), WALL, out=(0, 0, 1))
        for y in (Y0, Y1):
            b.surf(4, 3, lambda u, v: (-W + 2 * W * u, y, ZD + (ZW + 0.25 - ZD) * v), WALL, out=(0, 0, 1))
        for sx in (-1, 1):
            for y in (Y0, Y1):
                b.beam((sx * W, y, ZD), (sx * W, y, ZW + 0.1), 0.2, 0.2, DRIFT, bev=0.03)
        HULL = P(G_PLANK, '#3f8c90', alt='#2e6c78', hi='#62aeaa', n=0.8, f=0.9, grad=(0.8, 1.08), dirt=0.1)
        BOOT = P(G_PLANK, '#c9553f', alt='#a03c34', hi='#e07a58', n=0.8, f=0.9, grad=(0.84, 1.08), dirt=0.1)
        CREAM = P(G_PLANK, '#efe4ca', alt='#d8c8a4', grad=(0.92, 1.05), dirt=0.05)
        f1 = hull_fn(4.75, 4.75, 2.2, 2.5, prow=0.5, sheer=0.42)
        f = lambda s, t, k: (lambda p: Vector((p.x, 0.05 - p.y, p.z)))(f1(s, t, k))
        for s in (-1, 1):
            for t0, t1, q, n in ((0.0, 0.44, HULL, 3), (0.44, 0.53, CREAM, 1), (0.53, 1.0, BOOT, 4)):
                b.surf(13, n, lambda u, v: f(s, t0 + (t1 - t0) * v, u), q, out=(0, 0, 2.2), crease=80)
            L = [f(s, 0, i / 13) for i in range(14)]
            b.sweep(b.rect(0.17, 0.2, 0.03), L, DRIFT_L, up=(0, 0, 1), crease=50)                  # gunwale
            b.surf(13, 1, lambda u, v: Vector((f(s, 0, u).x * (1 - v), f(s, 0, u).y, f(s, 0, u).z + 0.02)), DRIFT_D, out=(0, 0, 9))
        # transom
        T = [f(-1, i / 5, 1) for i in range(6)] + [f(1, 1 - i / 5, 1) for i in range(1, 6)]
        b.ngon([(p.x * 0.97, p.y + 0.22, p.z - 0.04) for p in T], WALL, out=(0, -1, 0))
        for i in range(5):
            b.beam((T[i] + Vector((0, 0, 0))), T[i + 1], 0.2, 0.16, DRIFT_L, bev=0, up=(0, -1, 0)); b.beam(T[10 - i], T[9 - i], 0.2, 0.16, DRIFT_L, bev=0, up=(0, -1, 0))
        with b.at((0, T[5].y + 0.16, 3.35)):
            round_window(b, 0.42, DRIFT_L, 'glow_warm', seg=12, t=0.13)
        K = [f(1, 1, i / 10) + Vector((0, 0, 0.06)) for i in range(11)]
        b.sweep(b.rect(0.16, 0.3, 0.03), [f(1, 0.0, 0) + Vector((0, 0.05, -0.1)), f(1, 0.5, 0) + Vector((0, 0.05, 0.1))] + K, DRIFT, up=(1, 0, 0), crease=50)
        # portholes and lettering
        for s, k in ((1, 0.36), (1, 0.66), (-1, 0.36), (-1, 0.66)):
            p, q = f(s, 0.6, k), f(s, 0.75, k)
            t = (q - p)
            tilt = math.degrees(math.atan2(abs(t.x), t.z))
            with b.at(tuple(p.lerp(q, 0.4)), rz=90 * s, rot=(-tilt, 0, 0)):
                round_window(b, 0.27, BRASS, 'glow_warm', seg=11, t=0.11, depth=0.2)
        for s in (-1, 1):
            p, q = f(s, 0.12, 0.52), f(s, 0.34, 0.52)
            t = q - p
            with b.at(tuple(p.lerp(q, 0.5) + Vector((s * 0.05, 0, 0.0))), rz=90 * s, rot=(-math.degrees(math.atan2(abs(t.x), t.z)), 0, 0)):
                b.text('FREE SHIPPING', 0.44, 0.025, CREAM.but(mat=G_WOOD), bold=0.012)
        with b.at((0, Y0 - 0.02, ZD)):
            door(b, DOORP, DRIFT_L, IRONF, w=1.0, h=1.75, n=4, fr=0.18, flat=0.6, window='glow_warm')
        for sx in (-1, 1):
            with b.at((sx * 1.15, Y0 - 0.02, ZD + 0.72)):
                arch_window(b, 0.5, 0.75, DRIFT_L, 'glow_warm', bars=(1, 1))
            for y in (-0.7, 0.95):
                with b.at((sx * (W + 0.02), y, ZD + 0.62), rz=90 * sx):
                    arch_window(b, 0.8, 0.85, DRIFT_L, 'glow_warm', bars=(1, 1), flat=0.5)
        with b.at((0.55, Y1 + 0.02, ZD), rz=180):
            door(b, DOORC, DRIFT_L, IRONF, w=0.8, h=1.6, n=3, fr=0.14, flat=0.4, straps=False)
        with b.at((-0.85, Y1 + 0.02, ZD + 0.7), rz=180):
            round_window(b, 0.3, DRIFT_L, 'glow_warm', seg=10)
        p = f(1, 0, 0)                                                                         # the bow lamp
        b.beam((0, p.y - 0.1, p.z + 0.25), (0, p.y + 0.35, p.z + 0.42), 0.08, 0.08, DRIFT, bev=0)
        with b.at((0, p.y + 0.3, p.z + 0.4)):
            lantern(b, BRASS, 'glow_cyan', s=1.5, seg=7, drop=0.12)
        # a green bottle for a chimney, corked
        with b.at((-0.62, 1.1, 4.1), rot=(0, -9, 0)):
            b.lathe([(0.27, -0.3), (0.27, 0.5), (0.12, 0.72), (0.11, 1.0), (0.15, 1.02), (0.15, 1.1), (0, 1.1)], P(G_WOOD, '#4f8a5c', alt='#3a6c4c', hi='#8cc490', dirt=0, grad=(0.85, 1.2)), seg=11, crease=60)
        # net with floats over the right flank, oars, jars, a bird that has seen worse
        N = lambda u, v: f(1, 0.62 * (1 - v) + 0.02, 0.26 - 0.2 * u) + Vector((0.09, 0, 0.06))
        for i in range(5):
            b.tube([N(i / 4, v / 5) for v in range(6)], 0.018, CORD, seg=3, caps=(False, False)); b.tube([N(v / 4, i / 4) for v in range(5)], 0.018, CORD, seg=3, caps=(False, False))
        for i in range(4):
            drop(b, 0.13, N(i / 3, 1.0) + Vector((0.08, 0, -0.1)), CYAN, seg=7)
        for s in (-1, 1):
            b.tube([(-2.05, 0.2 + s * 0.35, ZD), (-1.86, 0.0 - s * 0.4, 2.35)], 0.04, DRIFT_L, seg=5); b.box((0.05, 0.22, 0.6), (-1.87, -s * 0.36, 2.1), CORAL.but(mat=G_WOOD), bev=0.0, axis='z', rot=(0, 0, 0))
        with b.at((-1.55, -2.1, ZD)):
            jar(b, 0.19, 0.48, 'glow_warm', '#3f9c9c')
        with b.at((-1.95, -1.75, ZD)):
            jar(b, 0.15, 0.38, 'glow_cyan')
        with b.at((1.6, -2.05, ZD), rz=12):
            crate(b, DRIFT, 0.62, 0.45, 0.36, slats=2, fill=PINK.but(mat=G_WOOD))
        with b.at((0, 1.3, 4.86), rz=60):
            bird(b, P(G_WOOD, '#efe8da', alt='#c8c4bc', dirt=0), P(G_WOOD, '#e09a3a', dirt=0), 1.2)
        rail(b, [(2.2, y, ZD) for y in (-2.2, -0.7, 0.8, 2.3)], h=0.5); rail(b, [(-2.2, y, ZD) for y in (0.8, 2.3)], h=0.5)

    @model('bld_house_glimmerfae_c', dirt='#8a8468')
    def _(b):
        # a turban shell with a door in its mouth. The stripes go all the way round and they do scan
        ZD = 0.36
        deck(b, 2.5, ZD, 1.0)
        piles(b, [(math.cos(math.radians(a)) * 2.38, math.sin(math.radians(a)) * 2.34) for a in (-48, -5, 40, 85, 130, 175, 228)], ZD, up=0.5)
        fsteps(b, -2.45, ZD, 2, 1.5)
        AX, AY = -0.62, 0.42
        TH = 2.75 * tau                                                       # total turning; ends facing the front
        K = 0.50                                                              # size left after a whole turn
        def frame(t):                                                         # t 0 at the mouth, 1 at the apex
            th = TH * t
            k = K ** (th / tau)
            r, R = 1.42 * k, 0.86 * k
            z = 1.62 * k + 3.05 * (1 - k) - 0.05
            a = 0.0 + th
            return th, k, r, R, z, a
        def f(u, t):
            th, k, r, R, z, a = frame(t)
            q = tau * u
            rr = r * (1 + 0.035 * math.cos(6 * q)) * (1 + 0.10 * math.exp(-t * 55))
            rad = R + math.cos(q) * rr
            c, s = math.cos(a), math.sin(a)
            zz = z + math.sin(q) * rr * 1.06
            return Vector((AX + c * rad, AY + s * rad - 0.62 * math.exp(-t * 34), max(zz, 0.2)))
        bars, t, i = [], 0.0, 0
        W = (3, 1, 1, 2, 1, 3, 2, 1, 1, 1, 3, 2, 1, 2, 2, 1, 1, 3, 1, 2, 1, 1, 2, 3)
        while t < 0.985:
            d = 0.0085 * W[i % len(W)] * (1.0 + 0.8 * t)
            bars.append((t, min(1, t + d), i % 2)); t += d; i += 1
        INKB = P(G_SHELL, '#3a3f66', alt='#2c2f50', hi='#5a5f8a', n=0.7, f=0.9, grad=(0.86, 1.08), dirt=0.1)
        for t0, t1, d in bars:
            b.surf(16, 1, lambda u, v: f(u, t0 + (t1 - t0) * v), INKB if d else SHELLP, cu=True, out='keep', flip=True, crease=80)
        e = frame(1)
        # the mouth: a rolled pink lip, a wall set back inside it
        lip = [f(i / 20, 0.0) for i in range(21)]
        mc = sum((Vector(p) for p in lip[:-1]), Vector()) / 20
        b.tube([p for p in lip if p.z > 0.22], 0.17, PINK, seg=7)
        b.surf(20, 1, lambda u, v: Vector(lip[round(u * 20) % 20]).lerp(mc + (Vector(lip[round(u * 20) % 20]) - mc) * 0.9 + Vector((0, 0.45, 0)), v), PINK, cu=True, out='keep', crease=80)
        b.surf(20, 1, lambda u, v: Vector(lip[round(u * 20) % 20]).lerp(mc + (Vector(lip[round(u * 20) % 20]) - mc) * 0.9 + Vector((0, 0.45, 0)), v), PINK, cu=True, out='keep', flip=True, crease=80)
        b.ngon([tuple(mc + (p - mc) * 0.92 + Vector((0, 0.4, 0))) for p in lip[:-1]], PINK.but(c='#a8605f', alt='#8a4c56'), out=(0, -1, 0))
        with b.at((mc.x, mc.y + 0.32, ZD)):
            door(b, DOORC, DRIFT_L, IRONF, w=1.0, h=1.85, n=4, fr=0.17, window='glow_warm')
        for sx in (-1, 1):                                                                     # the digits belong under the bars
            b.beam((-1.5 + sx * 0.55, -2.12, ZD - 0.1), (-1.5 + sx * 0.55, -2.1, ZD + 0.95), 0.09, 0.09, DRIFT_D, bev=0)
        with b.at((-1.5, -2.2, ZD + 0.8), rot=(-14, 0, 0)):
            b.box((1.6, 0.08, 0.62), (0, 0, 0), PAPER, bev=0.02, axis='x')
            x = -0.68
            for i, w in enumerate((2, 1, 3, 1, 1, 2, 1, 3, 1, 1, 2, 2, 1, 1, 3, 1, 1, 2, 1)):
                if i % 2 == 0:
                    b.box((0.045 * w, 0.02, 0.34), (x + 0.0225 * w, -0.045, 0.1), P(G_WOOD, '#2c2f50', dirt=0, jit=0), bev=0)
                x += 0.045 * w
            with b.at((0, -0.055, -0.2)):
                b.text('0 12345 67890 5', 0.19, 0.012, P(G_WOOD, '#2c2f50', dirt=0, jit=0), bold=0.004)
        # windows let into the whorls
        for t, q, r in ((0.10, 0.06, 0.32), (0.2, 0.04, 0.3), (0.29, 0.06, 0.28), (0.40, 0.09, 0.2), (0.49, 0.08, 0.2), (0.6, 0.1, 0.17)):
            p, n = f(q, t), None
            du, dt = f(q + 0.02, t) - f(q - 0.02, t), f(q, t + 0.004) - f(q, t - 0.004)
            n = du.cross(dt).normalized()
            th, k, rr, R, z, a = frame(t)
            if n.dot(p - Vector((AX + math.cos(a) * R, AY + math.sin(a) * R, z))) < 0:
                n = -n
            with b.at(tuple(p + n * 0.02), rz=math.degrees(math.atan2(n.y, n.x)) + 90, rot=(-math.degrees(math.asin(clamp(n.z, -1, 1))), 0, 0)):
                round_window(b, r, DRIFT_L, 'glow_warm', seg=10, t=0.09)
        tip = f(0.25, 1.0)
        with b.at((AX, AY, tip.z - 0.12)):                                                     # a lamp on the apex
            b.lathe([(0.3, -0.1), (0.24, 0.12), (0.28, 0.2)], BRASS, seg=9, crease=40)
            b.lathe([(0.24, 0.2), (0.3, 0.42), (0.2, 0.66)], CYAN, seg=9)
            b.lathe([(0.36, 0.62), (0.2, 0.8), (0.05, 0.92), (0, 1.1)], BRASS, seg=9, out=(0, 0, 0.5), crease=50)
        # the annex: a smaller shell, a washing line with one striped sock, floats
        with b.at((1.62, 1.05, ZD), rz=-60, rot=(0, 0, 0)):
            for i in range(16):
                t0, t1 = i / 16, (i + 1) / 16
                g = lambda u, t: (lambda k, a, q: Vector((math.cos(a) * (0.42 * k + math.cos(q) * 0.62 * k), math.sin(a) * (0.42 * k + math.cos(q) * 0.62 * k), 0.6 * k + 1.25 * (1 - k) + math.sin(q) * 0.62 * k)))(0.45 ** (t * 2.2), t * 2.2 * tau, tau * u)
                b.surf(10, 1, lambda u, v: g(u, t0 + (t1 - t0) * v), PINK if i % 2 else SHELLP, cu=True, out='keep', flip=True, crease=80)
        rail(b, circle_pts(2.32, -46, 20, 4, ZD), h=0.5); rail(b, circle_pts(2.32, 95, 228, 6, ZD), h=0.5)
        for x, y in ((1.75, -1.3), (-2.2, -1.2), (-1.4, 1.95)):
            drop(b, 0.19, (x * 1.04, y * 1.04, ZD + 0.2), CYAN, seg=7)
        with b.at((1.35, -1.75, ZD)):
            jar(b, 0.2, 0.5, 'glow_warm')
        with b.at((1.05, -1.95, ZD)):
            jar(b, 0.14, 0.36, 'glow_cyan', '#3f9c9c')

    @model('bld_store_glimmerfae', dirt='#8a8468')
    def _(b):
        # the light shop: two parasols of striped sail over an open deck, and round the drum between them the stock,
        # jars of loose light sold by the scoop. The scoop is on the roof, so you know they mean it
        ZD = 0.45
        deck(b, 4.0, ZD, 1.0, w=0.42)
        P8 = [(math.cos(math.radians(22.5 + 45 * i)), math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
        piles(b, [(x * 3.88, y * 3.88) for x, y in P8], ZD, r=0.2, up=0.0)
        for x, y in P8:                                                          # posts with scallop capitals
            b.beam((x * 3.3, y * 3.3, ZD), (x * 3.3, y * 3.3, 2.95), 0.22, 0.22, DRIFT, bev=0.04)
            b.lathe([(0.2, 0), (0.27, 0.05), (0.27, 0.14), (0.2, 0.2)], CORD, seg=8, loc=(x * 3.3, y * 3.3, 2.35))
        fsteps(b, -4.0, ZD, 2, 2.0)
        b.lathe([(2.05, ZD), (2.0, 1.4), (1.95, 3.6)], SHELLP.but(c='#e6d6bc', alt='#cdb99a', dirt=0.4), seg=22)
        for i in range(12):
            a = tau * i / 12
            b.beam((math.cos(a) * 2.06, math.sin(a) * 2.06, ZD), (math.cos(a) * 1.98, math.sin(a) * 1.98, 3.4), 0.12, 0.16, DRIFT_D, bev=0, up=(math.cos(a), math.sin(a), 0), caps=(False, False))
        parasol(b, 4.12, 3.0, 1.62, 4.25, 12, (CORAL, SAIL), sag=0.15, val=0.36, nv=4, nu=4)
        # the drum: jars between brass hoops
        b.lathe([(1.72, 4.1), (1.8, 4.2), (1.8, 4.32), (1.5, 4.36)], BRASS, seg=20, crease=35)
        for i in range(10):
            a = 360 * i / 10 + 9
            with on_wall(b, a, 1.38, 4.34):
                b.lathe([(0.3, 0), (0.37, 0.08), (0.37, 0.72), (0.25, 0.9), (0.25, 1.0)], (WARM, CYAN, ROSE)[i % 3] if i < 9 else CYAN, seg=8)
                b.lathe([(0.28, 0.88), (0.36, 0.9), (0.36, 1.04), (0.2, 1.08)], BRASS, seg=8, crease=35)
        parasol(b, 2.35, 5.45, 0.32, 6.6, 10, (AQUA, SAIL), sag=0.1, val=0.3, nv=3, nu=3)
        # the scoop, standing in the crown, heaped
        with b.at((0, 0, 6.5), rz=-45, rot=(0, 22, 0)):
            b.tube([(0, 0, 0), (0, 0, 0.62)], 0.09, BRASS, seg=7); b.tube([(0, 0, 0.0), (0, 0, 0.3)], 0.13, CORAL, seg=7)
            b.lathe([(0.1, 0.55), (0.46, 0.72), (0.62, 1.05), (0.57, 1.06), (0.4, 0.8)], BRASS, seg=12, crease=50, out=(0, 0, 1.0))
            for x, y, z, r in ((0.2, 0.1, 1.02, 0.24), (-0.18, 0.16, 1.0, 0.22), (0.0, -0.2, 1.02, 0.23), (0.02, 0.05, 1.26, 0.21)):
                b.blob(r, (x, y, z), (ROSE, CYAN, WARM)[int(r * 100) % 3], sub=1, amp=0.05)
        # door, windows
        with b.at((0, -2.06, ZD)):
            door(b, DOORC, DRIFT_L, IRONF, w=1.35, h=2.1, n=5, fr=0.22, window='glow_warm')
            with b.at((0, -0.12, 2.32)):
                scallop(b, 0.5, PINK)
        for a in (-50, 50, 90, 130, 180, 230):
            with on_wall(b, a, 2.02, 1.35):
                arch_window(b, 0.8, 1.15, DRIFT_L, 'glow_warm', bars=(1, 1))
        # counters of pick'n'mix round the front, bins with a sneeze-guard lip
        for i, a in enumerate((-62, 62, 100, 142, 218, 262)):
            with on_wall(b, a, 3.28, ZD):
                b.box((1.75, 0.7, 0.72), (0, 0, 0.36), DRIFT, bev=0.03, axis='x')
                b.box((1.9, 0.82, 0.08), (0, 0, 0.76), DRIFT_L, bev=0.0, axis='x')
                for k in range(3):
                    with b.at((-0.56 + 0.56 * k, -0.02, 0.8)):
                        jar(b, 0.21, 0.52, ('glow_warm', 'glow_cyan', 'glow_pink')[(k + i) % 3], ('#d9654e', '#3f9c9c', '#e8b44a')[(k + i) % 3], n=7)
        with b.at((-1.55, -4.0, ZD), rz=-10):                                       # the price, by weight
            b.beam((0, 0.05, -0.2), (0, 0.05, 1.75), 0.11, 0.11, DRIFT_D, bev=0)
            with b.at((0, -0.02, 1.95), rot=(-7, 0, 0)):
                price_tag(b, 1.35, 0.8)
                b.box((1.24, 0.03, 0.56), (0, -0.045, -0.6), PAPER, bev=0)
                for t, z, s in (('LOOSE LIGHT', -0.44, 0.2), ('2g a scoop', -0.72, 0.22)):
                    with b.at((0, -0.07, z)):
                        b.text(t, s, 0.012, P(G_WOOD, '#a83226', dirt=0, jit=0), bold=0.006)
        for i, a in enumerate((-45, 0, 45, 90, 135, 180, 225)):                       # floats at the eave
            q = math.radians(a + 0)
            x, y = math.cos(q) * 4.0, math.sin(q) * 4.0
            b.tube([(x, y, 2.75), (x, y, 2.35)], 0.015, CORD, seg=3, caps=(False, False)); drop(b, 0.15, (x, y, 2.22), CYAN, seg=7)
        rail(b, circle_pts(3.82, 24, 156, 7, ZD), h=0.55)

    @model('bld_store_glimmerfae_b', dirt='#8a8468')
    def _(b):
        # a beached trader that never sailed again: a shop door in her side, hatches for counters, and across the
        # mainsail in letters you can read from the pier: EVERYTHING MUST GLOW
        ZD = 0.4
        HULL = P(G_PLANK, '#d8cdb4', alt='#bcae92', hi='#ece4d0', n=0.7, f=0.8, grad=(0.82, 1.05), dirt=0.3)
        BOOT = P(G_PLANK, '#2f6f7c', alt='#24545f', hi='#4a949a', n=0.8, f=0.9, grad=(0.8, 1.06), dirt=0.4)
        BAND = P(G_PLANK, '#cf5c48', alt='#a8443c', grad=(0.9, 1.05), dirt=0.05)
        f0 = hull_fn(7.7, 4.6, 2.75, 2.85, prow=0.55, sheer=0.0, up=-1)
        def f(s, t, k):                                                           # along x, bow to the right, sheer up at the ends
            p = f0(s, t, k)
            rise = (0.95 * max(0, 0.42 - k) ** 2 / 0.176 + 0.55 * max(0, k - 0.62) ** 2 / 0.144) * (1 - t) ** 0.8
            return Vector((-p.y, p.x + 0.35, p.z + rise))
        for s in (-1, 1):
            for t0, t1, q, n in ((0.0, 0.1, BAND, 1), (0.1, 0.46, HULL, 3), (0.46, 1.0, BOOT, 4)):
                b.surf(15, n, lambda u, v: f(s, t0 + (t1 - t0) * v, u), q, out=(0, 0.35, 2.4), crease=80)
            b.sweep(b.rect(0.2, 0.22, 0.04), [f(s, 0, i / 15) + Vector((0, 0, 0.05)) for i in range(16)], DRIFT, up=(0, 0, 1), crease=50)
        b.surf(12, 4, lambda u, v: (lambda A, C: A.lerp(C, v))(f(-1, 0.12, u), f(1, 0.12, u)), DRIFT_L.but(mat=G_PLANK), out='up')
        T = [f(-1, i / 5, 1) for i in range(6)] + [f(1, 1 - i / 5, 1) for i in range(1, 6)]
        b.ngon([tuple(p) for p in T], HULL, out=(-1, 0, 0))
        with b.at((-3.98, 0.35, 2.35), rz=-90, rot=(4, 0, 0)):
            arch_window(b, 1.5, 0.7, DRIFT_L, 'glow_warm', bars=(3, 0), flat=0.3)
        b.sweep(b.rect(0.2, 0.3, 0.04), [f(1, 0.0, 0) + Vector((0.05, 0, 0.42)), f(1, 0.0, 0) + Vector((0.05, 0, 0)), f(1, 0.4, 0) + Vector((0.05, 0, 0)), f(1, 0.75, 0.02), f(1, 1, 0.12), f(1, 1, 0.5), f(1, 1, 1)], DRIFT_D, up=(0, 1, 0), crease=50)
        for x in (-2.7, -1.2, 1.4, 2.6):                                             # props keep her upright
            for s in (-1, 1):
                b.tube([(x + 0.1, 0.35 + s * 2.75, -0.1), (x, 0.35 + s * 1.9, 1.35)], 0.09, DRIFT, seg=6)
        b.box((6.4, 0.5, 0.3), (0, 0.35, 0.13), DRIFT_D, bev=0.04, axis='x')
        # deckhouse
        with b.at((-1.9, 0.35, 2.75)):
            b.surf(4, 2, lambda u, v: (-1.35 + 2.7 * u, -1.05, 1.5 * v), HULL, out=(0, 0, .7)); b.surf(4, 2, lambda u, v: (-1.35 + 2.7 * u, 1.05, 1.5 * v), HULL, out=(0, 0, .7))
            for sx in (-1, 1):
                b.surf(3, 2, lambda u, v: (sx * 1.35, -1.05 + 2.1 * u, 1.5 * v), HULL, out=(0, 0, .7))
            for sx in (-1, 1):
                for sy in (-1, 1):
                    b.beam((sx * 1.35, sy * 1.05, 0), (sx * 1.35, sy * 1.05, 1.55), 0.16, 0.16, DRIFT, bev=0.02)
            for sy in (-1, 1):
                for x in (-0.7, 0.7):
                    with b.at((x, sy * 1.07, 0.55), rz=0 if sy < 0 else 180):
                        arch_window(b, 0.75, 0.75, DRIFT_L, 'glow_warm', bars=(1, 0))
            with b.at((1.37, 0, 0.1), rz=90):
                door(b, DOORP, DRIFT_L, IRONF, w=0.75, h=1.3, n=3, fr=0.13, straps=False)
            for sy in (-1, 1):
                sail(b, [(-1.7, sy * 1.55, 1.42), (1.7, sy * 1.55, 1.42), (1.55, 0, 2.25), (-1.55, 0, 2.25)], (0, 0, -0.1), (AQUA, SAIL), n=9, nv=3, scallop=0.18, out='up')
            b.tube([(-1.75, 0, 2.27), (1.75, 0, 2.27)], 0.07, DRIFT_L, seg=6)
        # the shop door in the side, a gangway, two hatches with awnings
        yf = -1.98
        with b.at((0, yf + 0.0, 0.0)):
            b.box((1.9, 0.9, 0.12), (0, 0.1, 0.42), DRIFT_L, bev=0.0, axis='x')
            for sx in (-1, 1):
                b.box((0.24, 0.5, 2.6), (sx * 0.86, 0.12, 1.55), DRIFT, bev=0.05, axis='z')
            b.box((2.3, 0.62, 0.24), (0, 0.08, 2.86), DRIFT, bev=0.05, axis='x')
            b.ngon([(-0.8, 0.12, 0.45), (0.8, 0.12, 0.45), (0.8, 0.12, 2.8), (-0.8, 0.12, 2.8)], DARK, out=(0, -1, 0))
            with b.at((0, 0.05, 0.48)):
                door(b, DOORC, DRIFT_L, IRONF, w=1.3, h=2.15, n=5, fr=0.2, flat=0.5, window='glow_warm')
            with b.at((0, -0.3, 2.86)):
                scallop(b, 0.62, PINK)
            fsteps(b, -0.35, 0.44, 3, 1.7)
            b.floor(1.7, 0.1, 2.0, z=0.45)
        for sx in (-1, 1):
            x = sx * 2.35
            with b.at((x, f(-1, 0.3, 0.5 - sx * 0.3).y - 0.05, 1.62)):
                arch_window(b, 1.5, 0.95, DRIFT, 'glow_warm', bars=(2, 0), flat=0.25, t=0.14, depth=0.45, sill=False)
                b.box((1.9, 0.75, 0.1), (0, -0.42, -0.06), DRIFT_L, bev=0.03, axis='x')
                for q in (-0.7, 0.7):
                    b.beam((q, -0.7, -0.1), (q, 0.05, -0.75), 0.09, 0.09, DRIFT_D, bev=0)
                for k in range(3):
                    with b.at((-0.55 + 0.55 * k, -0.5, 0)):
                        jar(b, 0.18, 0.46, ('glow_warm', 'glow_cyan')[k % 2], ('#d9654e', '#3f9c9c', '#e8b44a')[k], n=7)
                sail(b, [(-1.05, -1.15, 1.02), (1.05, -1.15, 1.02), (0.95, 0.0, 1.5), (-0.95, 0.0, 1.5)], (0, 0, -0.06), (CORAL, SAIL), n=6, nv=2, scallop=0.15, out='up')
        for i, x in enumerate((-2.6, -0.9, 0.9, 2.6)):                                 # the far side has portholes
            k = 0.5 - x / 7.9
            p, q = f(1, 0.2, k), f(1, 0.4, k)
            with b.at(tuple(p.lerp(q, 0.5) + Vector((0, 0.03, 0))), rz=180, rot=(8, 0, 0)):
                round_window(b, 0.34, BRASS, 'glow_warm', seg=11, t=0.12, depth=0.2)
        # masts and the lateen
        b.tube([(1.0, 0.35, 0.6), (0.95, 0.35, 7.0)], [0.17, 0.1], DRIFT, seg=8)
        Y0, Y1 = Vector((3.55, 0.12, 3.75)), Vector((-1.95, 0.12, 7.6))
        b.tube([Y0, Y0.lerp(Y1, 0.5) + Vector((0, 0, 0.08)), Y1], [0.09, 0.11, 0.05], DRIFT_L, seg=6)
        C = Vector((-2.55, 0.0, 4.55))                                              # clew
        n = 9
        for i in range(n):
            def g(u, v):
                k = (i + v) / n
                a = Y1.lerp(Y0, k)
                lo = C.lerp(Y0 + Vector((-0.1, 0, -0.1)), k)
                p = a.lerp(lo, u)
                return p + Vector((0, -0.75 * math.sin(math.pi * u) ** 0.8 * math.sin(math.pi * clamp(k * 0.9 + 0.08)) ** 0.8, 0))
            b.surf(7, 1, g, SAIL if i % 4 != 3 else AQUA, out=(0, 3, 5), thick=0.03, crease=80)
        with b.at((0.05, -0.80, 5.0), rot=(0, 0, 0)):
            for t, x, z, s in (('EVERYTHING', -0.42, 0.62, 0.5), ('MUST GLOW', -0.0, -0.02, 0.56)):
                with b.at((x, 0, z), rot=(0, 4, 0)):
                    b.text(t, s, 0.04, INKC, bold=0.02)
        b.tube([(0.95, 0.35, 6.95), (3.95, 0.35, 3.75)], 0.018, CORD, seg=3, caps=(False, False)); b.tube([(0.95, 0.35, 6.95), (-3.9, 0.35, 3.4)], 0.018, CORD, seg=3, caps=(False, False))
        with b.at((0.95, 0.35, 6.95)):                                                 # masthead: a jar for a lamp
            jar(b, 0.24, 0.62, 'glow_warm', n=9)
        for i in range(6):
            p = Vector((0.95, 0.35, 6.95)).lerp(Vector((3.95, 0.35, 3.75)), (i + 1) / 7)
            drop(b, 0.1, (p.x, p.y, p.z - 0.14), CYAN if i % 2 else WARM, seg=5)
        p = f(1, 0, 0)
        with b.at((p.x - 0.18, 0.35, p.z + 0.62)):
            lantern(b, BRASS, 'glow_cyan', s=1.7, seg=7, drop=0.05)
        # ashore: rope coil, crate, floats, anchor
        with b.at((-3.2, -2.6, 0)):
            for z, r in ((0.06, 0.42), (0.17, 0.38), (0.28, 0.33)):
                b.sweep([(math.cos(tau * i / 5) * 0.06, math.sin(tau * i / 5) * 0.06) for i in range(5)], [(math.cos(tau * i / 12) * r, math.sin(tau * i / 12) * r, z) for i in range(13)], CORD, up=(0, 0, 1), caps=(False, False), crease=80)
        with b.at((3.3, -2.75, 0), rz=20):
            crate(b, DRIFT, 0.75, 0.6, 0.45, slats=2)
            with b.at((-0.12, 0, 0.1)):
                jar(b, 0.17, 0.5, 'glow_cyan')
            with b.at((0.18, 0.08, 0.1)):
                jar(b, 0.14, 0.42, 'glow_warm', '#3f9c9c')
        for x, y in ((-2.7, 3.0), (3.0, 2.9), (0.2, 3.2)):
            drop(b, 0.26, (x, y, 0.24), CYAN, seg=8)

    @model('bld_capital_glimmerfae', dirt='#7c8478')
    def _(b):
        # Wickhaven: a lighthouse on a sea stack, piers stacked round it like shelves, cabins under striped sail; on the
        # tower a dial of opening hours, and under it, on chains, the sign the whole island turns over at dawn
        ROCK = P('srfw_stone_smooth', '#8d918c', alt='#6c7674', up='#98a478', n=0.9, f=0.6, grad=(0.72, 1.08), dirt=0.6)
        ph = 1.3
        def lay(a, r, z):
            q = 0.10 * math.sin(3 * a + ph + z * 0.5) + 0.07 * math.sin(7 * a + z) + 0.05 * math.sin(13 * a - z * 2)
            return (r * (1 + q), z + 0.1 * math.sin(4 * a + r))
        b.lathe([(5.5, -0.1), (5.35, 0.35), (4.7, 0.6), (4.45, 0.75), (4.3, 1.5), (3.9, 1.75), (3.7, 2.6), (3.35, 2.85), (3.15, 3.9), (2.75, 4.2), (2.6, 4.6), (0, 4.6)], ROCK, seg=30, mod=lay, crease=30)
        # pier one: a horseshoe of boards at 1.55, open at the front for the stair
        def pier(z, r0, r1, a0, a1, n, post=True):
            for i in range(n):
                q0, q1 = math.radians(a0 + (a1 - a0) * i / n), math.radians(a0 + (a1 - a0) * (i + 0.93) / n)
                h = b.rnd.uniform(-0.015, 0.015); e = b.rnd.uniform(-0.07, 0.07)
                P4 = lambda zz: [(math.cos(q0) * r0, math.sin(q0) * r0, zz), (math.cos(q0) * (r1 + e), math.sin(q0) * (r1 + e), zz), (math.cos(q1) * (r1 + e), math.sin(q1) * (r1 + e), zz), (math.cos(q1) * r0, math.sin(q1) * r0, zz)]
                T, U = P4(z + h), P4(z + h - 0.12)
                pt = DRIFT_L.but(jit=0.16)
                b.surf(1, 1, lambda u, v: Vector(T[0 if u < .5 else 3]).lerp(Vector(T[1 if u < .5 else 2]), v), pt, cu=True, out='up', swap=True)
                b.surf(1, 1, lambda u, v: Vector((T if v > .5 else U)[1 if u < .5 else 2]), pt, out=(0, 0, z - 0.06))
            m = max(3, int(abs(a1 - a0) / 26))
            for i in range(m + 1):
                q = math.radians(a0 + (a1 - a0) * i / m)
                x, y = math.cos(q) * (r1 - 0.25), math.sin(q) * (r1 - 0.25)
                b.tube([(x * 1.03, y * 1.03, -0.15), (x, y, z - 0.1)], 0.16, DRIFT_D, seg=6, caps=(False, False))
        pier(1.55, 3.4, 5.75, -62, 242, 42)
        pier(3.3, 2.6, 4.35, -20, 170, 23); pier(3.3, 2.6, 4.2, 196, 262, 9)
        rail(b, circle_pts(5.6, -58, 238, 13, 1.55), h=0.6); rail(b, circle_pts(4.2, -18, 60, 5, 3.3), h=0.55); rail(b, circle_pts(4.2, 110, 168, 4, 3.3), h=0.55)
        # stairs to the great door
        for i in range(9):
            z = 0.12 + 0.31 * i; y = -5.55 + 0.32 * i
            b.box((2.5 - 0.06 * i, 0.4, 0.14), (0, y, z), DRIFT_L, bev=0.0, axis='x')
        for sx in (-1, 1):
            b.beam((sx * 1.15, -5.7, -0.1), (sx * 0.92, -2.7, 2.72), 0.16, 0.3, DRIFT_D, bev=0)
            for i in range(3):
                y = -5.5 + 1.25 * i; z = 0.15 + 1.2 * i
                b.beam((sx * 1.2, y, z), (sx * 1.2, y, z + 0.95), 0.12, 0.12, DRIFT_D, bev=0)
                with b.at((sx * 1.2, y, z + 0.95)):
                    jar(b, 0.15, 0.38, 'glow_warm', n=7)
        b.box((2.4, 1.3, 0.16), (0, -2.45, 2.82), DRIFT_L, bev=0.0, axis='x')
        # the tower
        b.lathe([(2.5, 2.7), (2.4, 3.1), (2.25, 4.4), (2.28, 4.6), (2.1, 4.7)], P(G_WALL, '#a8b0a6', alt='#8a9690', dirt=0.4), seg=24, crease=40)
        stripes_tower(b, 2.1, 1.42, 4.65, 10.3, 8, 2.5, (LIME, LIME_A), rows=11, per=3)
        with b.at((0, -2.4, 2.9)):
            for sx in (-1, 1):
                b.box((0.3, 0.5, 2.3), (sx * 0.98, 0, 1.15), DRIFT, bev=0.06, axis='z')
            b.box((2.6, 0.6, 0.3), (0, -0.02, 2.42), DRIFT, bev=0.06, axis='x')
            with b.at((0, -0.05, 0)):
                door(b, DOORC, DRIFT_L, IRONF, w=1.5, h=2.2, n=5, fr=0.22, flat=0.5, window='glow_warm')
        # the dial of hours: night is for sleeping, the gold wedge is when they are open
        with b.at((0, -1.78, 7.75), rot=(-6, 0, 0)):
            with b.at(rot=(90, 0, 0)):
                b.lathe([(1.18, -0.3), (1.2, 0.1), (1.08, 0.17), (1.02, 0.08)], BRASS, seg=24, crease=35, out=(0, 0, -2))
                with b.quiet():
                    b.disc(1.15, (0, 0, -0.25), DRIFT_D, seg=12, out=(0, 0, -1))
                b.disc(1.05, (0, 0, 0.07), P(G_WOOD, '#f0e6cc', alt='#dccda6', dirt=0), seg=24)
                for a0, a1, q, z in ((-200, 20, P(G_WOOD, '#2f4a72', dirt=0, grad=(1, 1)), 0.09), (-160, -20, P(G_WOOD, '#e2a83c', alt='#cf8e2c', dirt=0, grad=(1, 1)), 0.1)):
                    b.surf(12, 1, lambda u, v: (lambda a: (math.cos(a) * (0.05 + 0.78 * v), math.sin(a) * (0.05 + 0.78 * v), z))(math.radians(a0 + (a1 - a0) * u)), q, out=(0, 0, -9), crease=80)
                for i in range(12):
                    a = tau * i / 12
                    b.beam((math.cos(a) * 0.82, math.sin(a) * 0.82, 0.12), (math.cos(a) * 0.98, math.sin(a) * 0.98, 0.12), 0.07 if i % 3 == 0 else 0.04, 0.03, INKC.but(mat=G_WOOD), bev=0, up=(0, 0, 1))
                b.beam((0, 0, 0.16), (-0.2, 0.55, 0.16), 0.1, 0.04, DRIFT_D, bev=0, up=(0, 0, 1), taper=0.4); b.beam((0, 0, 0.18), (0.72, 0.34, 0.18), 0.08, 0.04, DRIFT_D, bev=0, up=(0, 0, 1), taper=0.4)
                b.lathe([(0.1, 0.12), (0.1, 0.24), (0, 0.27)], BRASS, seg=8)
        with b.at((0, -2.5, 6.0), rot=(-8, 0, 0)):                                  # OPEN
            for sx in (-1, 1):
                b.tube([(sx * 0.75, 0, 0.36), (sx * 0.5, 0.3, 0.98)], 0.035, IRONF, seg=4, caps=(False, False))
            b.box((2.2, 0.14, 0.82), (0, 0, 0), DRIFT_D, bev=0.05, axis='x')
            b.box((2.0, 0.05, 0.64), (0, -0.07, 0), P(G_WOOD, '#7c2a30', dirt=0), bev=0.0, axis='x')
            with b.at((0, -0.11, 0)):
                b.text('OPEN', 0.62, 0.03, WARM, bold=0.012)
        # windows wind up the tower with the stripe
        for i in range(9):
            a, z = 42 + i * 43, 5.35 + 0.5 * i
            if abs((a % 360 + 180) % 360 - 180) < 34:
                continue
            r = 2.1 + (1.42 - 2.1) * ((z - 4.65) / 5.65) ** 0.75
            with on_wall(b, a, r - 0.02, z, tilt=-7):
                arch_window(b, 0.55, 0.85, DRIFT_L, 'glow_warm', bars=(1, 1))
        # gallery and lamp
        b.lathe([(1.36, 9.8), (1.95, 10.2), (2.05, 10.24), (2.05, 10.42), (1.1, 10.42)], DRIFT_L, seg=22, crease=35, out=(0, 0, 10.0))
        rail(b, circle_pts(1.93, 0, 360, 10, 10.4), h=0.5)
        b.lathe([(1.22, 10.4), (1.26, 10.72), (1.12, 10.76)], BRASS, seg=16, crease=35)
        b.lathe([(1.08, 10.7), (1.16, 11.2), (1.08, 11.95)], WARM, seg=16)
        for i in range(8):
            a = tau * (i + 0.5) / 8
            b.tube([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((1.12, 10.7), (1.21, 11.2), (1.12, 11.98))], 0.05, BRASS, seg=5, caps=(False, False))
        with b.at((0, 0, 11.32)):
            b.lathe([(1.2, -0.05), (1.26, 0), (1.2, 0.05)], BRASS, seg=16, crease=40)
        parasol(b, 1.75, 12.0, 0.2, 13.35, 10, (CORAL, SAIL), sag=0.08, val=0.3, nv=3, nu=2, seam=BRASS)
        b.tube([(0, 0, 13.2), (0, 0, 14.0)], 0.06, BRASS, seg=6); b.lathe([(0.0, -0.2), (0.17, -0.05), (0.17, 0.06), (0, 0.2)], BRASS, seg=8, loc=(0, 0, 13.65))
        sail(b, [(0.02, 0, 13.55), (0.95, -0.12, 13.72), (0.95, -0.12, 13.72), (0.02, 0, 14.0)], (0, 0.05, 0), (AQUA,), n=1, per=3, nv=1)
        # cabins on the piers
        def cabin(a, r, z, w, d, h, cols, dr, wall):
            q = math.radians(a)
            with b.at((math.cos(q) * r, math.sin(q) * r, z), rz=a + 90):
                b.floor(w, -d / 2, d / 2)
                for sy in (-1, 1):                                           # a coarse lining under each sail: the shadow needs an underside, the eye does not
                    with b.quiet():
                        b.open_ok(b.surf(4, 2, lambda u, v: ((u - 0.5) * (w + 0.6), sy * (d / 2 + 0.43) * (1 - v), h - 0.22 + (d * 0.5 + 0.17) * v - 0.1 * math.sin(math.pi * u) * math.sin(math.pi * (0.15 + 0.83 * v))), DRIFT_D, out='down'))
                for sy in (-1, 1):
                    b.surf(2, 1, lambda u, v: (-w / 2 + w * u, sy * d / 2, h * v), wall, out=(0, 0, h / 2))
                for sx in (-1, 1):
                    b.surf(2, 1, lambda u, v: (sx * w / 2, -d / 2 + d * u, h * v), wall, out=(0, 0, h / 2))
                    b.ngon([(sx * w / 2, -d / 2, h), (sx * w / 2, d / 2, h), (sx * w / 2, 0, h + d * 0.42)], wall, out=(sx, 0, 0))
                    for sy in (-1, 1):
                        b.beam((sx * w / 2, sy * d / 2, 0), (sx * w / 2, sy * d / 2, h), 0.15, 0.15, DRIFT, bev=0)
                    with b.at((sx * w / 2, 0, h * 0.32), rz=90 * sx):
                        arch_window(b, 0.55, 0.7, DRIFT_L, 'glow_warm', bars=(1, 1))
                for sy in (-1, 1):
                    sail(b, [(-w / 2 - 0.3, sy * (d / 2 + 0.35), h - 0.12), (w / 2 + 0.3, sy * (d / 2 + 0.35), h - 0.12), (w / 2 + 0.24, 0, h + d * 0.5), (-w / 2 - 0.24, 0, h + d * 0.5)], (0, 0, -0.1), cols, n=7, nv=3, scallop=0.15, thick=0, out='up')
                b.tube([(-w / 2 - 0.35, 0, h + d * 0.5 + 0.02), (w / 2 + 0.35, 0, h + d * 0.5 + 0.02)], 0.055, DRIFT_L, seg=5)
                with b.at((-w * 0.18, -d / 2 - 0.02, 0)):
                    door(b, dr, DRIFT_L, IRONF, w=0.75, h=1.4, n=3, fr=0.13, straps=False)
                with b.at((w * 0.28, -d / 2 - 0.02, h * 0.35)):
                    arch_window(b, 0.55, 0.65, DRIFT_L, 'glow_warm', bars=(1, 1))
        CW = P(G_WALL, '#e6dac0', alt='#ccbb98', dirt=0.4); CW2 = P(G_WALL, '#8fbcb4', alt='#6f9c9a', dirt=0.4); CW3 = P(G_WALL, '#e0a48e', alt='#c4826e', dirt=0.4)
        cabin(-30, 4.55, 1.55, 2.3, 1.6, 1.7, (CORAL, SAIL), DOORC, CW)
        cabin(212, 4.55, 1.55, 2.2, 1.6, 1.65, (AQUA, SAIL), DOORP, CW3)
        cabin(38, 3.4, 3.3, 2.1, 1.45, 1.6, (SUN, SAIL), DOORP, CW2)
        cabin(92, 4.6, 1.55, 2.6, 1.7, 1.75, (NAVY, SAIL), DOORP, CW)
        cabin(140, 3.4, 3.3, 2.1, 1.45, 1.6, (CORAL, SAIL), DOORC, CW2)
        # strings of floats, tide pools, boats' lamps
        for (a0, r0, z0), (a1, r1, z1) in (((-30, 4.6, 4.3), (-75, 2.0, 7.0)), ((212, 4.6, 4.3), (255, 2.0, 7.0)), ((38, 3.5, 5.9), (70, 1.9, 9.2)), ((92, 4.7, 4.5), (110, 2.0, 8.4))):
            A, C = [Vector((math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r, z)) for a, r, z in ((a0, r0, z0), (a1, r1, z1))]
            for i, p in enumerate(rope(b, A, C, 0.45, CORD, r=0.02, n=6, seg=3)):
                drop(b, 0.12, (p.x, p.y, p.z - 0.13), CYAN if i % 2 else WARM, seg=5)
        for a, r, s in ((-78, 5.1, 0.42), (-104, 5.15, 0.5), (-116, 4.9, 0.3)):
            q = math.radians(a); x, y = math.cos(q) * r + (0.9 if a > -90 else -0.9), math.sin(q) * r
            b.lathe([(s * 1.35, 0.3), (s * 1.2, 0.52), (s, 0.5), (s * 0.95, 0.42)], ROCK, seg=11, loc=(x, y, 0), crease=40, mod=lambda a, r, z: (r * (1 + 0.08 * math.sin(3 * a)), z))
            b.disc(s, (x, y, 0.45), P('glow_cyan', '#fff'), seg=11)
        for i in range(9):
            a = tau * i / 9 + 0.2
            if abs(math.degrees(a) - 270) < 22:
                continue
            q = b.rnd.uniform(0.35, 0.6)
            b.blob(q, (math.cos(a) * 5.45, math.sin(a) * 5.45, 0.1), ROCK, scale=(1.2, 1, 0.8), sub=1, amp=0.18, rot=(0, 0, i * 40), crease=38)
