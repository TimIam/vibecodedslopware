"""Hearthfolk: thatch, warm timber framing, fieldstone; mill, bakery, harvest (Crumbton). Called by bld_a.py."""
import math
from bldkit import mix, mul, ns, sm, TAU, PARTS
from mathutils import Vector

OAK, OAK2, OAK3 = '#6b4527', '#7d5432', '#553519'
LIME, LIME2 = '#efdcb4', '#e8cfa0'
STONE = ('#a89c86', '#8f8674', '#b8a88c', '#9a8c78', '#877f72')
STRAW, STRAW_OLD, MOSS = '#d9a95a', '#a07c46', '#7d8442'
GREEN, RED, CREAM, GOLD = '#5f8246', '#c04a34', '#f3e6c6', '#e0ad3e'
CRUST, CRUST2 = '#c98a42', '#e3b469'
FLOWERS = ('#e2574a', '#f4c63e', '#f2efe2', '#d9688f')
REMAP = {'srf_stone_smooth': 'srf_plaster', 'srf_cloth': 'srf_plaster'}      # dressed stones and cloth: the paint says which


def posts(m, xs, z0, z1, w=0.2, d=0.075, col=OAK):
    for x in xs:
        m.boss(x - w / 2, x + w / 2, z0, z1, d, col, 'srf_timber', ch=0.03, wob=0.012, grain='z', jit=0.12)


def rails(m, x0, x1, zs, h=0.2, d=0.09, col=OAK):
    for z in zs:
        m.boss(x0, x1, z - h / 2, z + h / 2, d, col, 'srf_timber', ch=0.03, wob=0.012, jit=0.12)


def brace(m, x0, z0, x1, z1, bow=0.12, w=0.16, col=OAK2):
    v = Vector((-(z1 - z0), 0, x1 - x0)).normalized() * bow
    m.beam((x0, -0.025, z0), (x1, -0.025, z1), 0.09, w, col, up=(0, -1, 0.001), ch=0.022, bow=v, n=3, caps=False)


def base(m, w, d, h, proud=0.08, n=9, skip=()):
    """The fieldstone foot of the walls."""
    for f, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
        if f in skip:
            continue
        with m.wall(f, off + proud):
            s = span / 2 + proud
            m.panel(-s, s, 0, h, STONE[0], 'srf_stone_rubble', bulge=0.03, stain=0.2, hue=STONE[3], step=0.6)
            m.sheet(lambda u, v: (-s + 2 * s * u, proud * 1.2 * v, h + 0.03 * v), 4, 1, 2 * s, proud, mul(STONE[2], 1.08), 'srf_stone_rubble')
            m.stones(round(n * span / 6), -s + 0.02, s - 0.02, 0.0, h - 0.02, STONE, 'srf_stone_smooth', smin=0.26, smax=0.5, d=0.07)


def gingham(m, S, x0, x1, t0, t1, side, nx, nt, a=RED, b=CREAM, off=0.12):
    """The best tablecloth, pegged over a hole in the thatch."""
    def f(u, v):
        x = x0 + (x1 - x0) * u; t = t0 + (t1 - t0) * v + 0.012 * math.sin(u * 9)
        return S(x / (S.L / 2), t, side, off + 0.03 * ns(u * 3, v * 3, 1.0))
    for i in range(nx):
        for j in range(nt):
            c = b if (i + j) % 2 else (a if i % 2 else mix(a, b, 0.42))
            if (i % 2) and (j % 2): c = a
            elif (i % 2) or (j % 2): c = mix(a, b, 0.5)
            else: c = b
            q = [f(i / nx, j / nt), f((i + 1) / nx, j / nt), f((i + 1) / nx, (j + 1) / nt), f(i / nx, (j + 1) / nt)]
            m.poly(q if side < 0 else q[::-1], c, 'srf_cloth', smooth=False, jit=0.05)
    for u, v in ((0, 0), (1, 0), (0, 1), (1, 1), (0.5, 0), (0.5, 1)):
        p = f(u, v)
        m.beam(p + Vector((0, 0, -0.05)), p + Vector((0.02, side * 0.05, 0.14)), 0.05, 0.05, OAK2, ch=0.01)
    for (u0, v0), (u1, v1) in (((0, 0), (1, 0)), ((0, 0), (0, 1)), ((1, 0), (1, 1))):      # its thickness
        a_, b_ = f(u0, v0), f(u1, v1)
        q = [a_, b_, b_ - Vector((0, 0, 0.12)), a_ - Vector((0, 0, 0.12))]
        m.poly(q, mul(a, 0.7), 'srf_cloth', two=True)


def hen(m, loc, rz=0, s=1.0, col='#e8dcc4'):
    with m.at(loc, rz=rz, s=s):
        m.part('hen_body', (0, 0, 0.02), col, 'srf_plaster', s=(1.25, 0.95, 1.0), grad=(0.75, 1.05))
        m.box((0.16, 0.05, 0.3), (-0.24, 0, 0.28), mul(col, 0.8), 'srf_plaster', rot=(0, -28, 0), ch=0.02, taper=0.6)
        m.box((0.13, 0.03, 0.12), (0.03, 0, 0.58), '#d0342a', 'srf_plaster', ch=0.01)
        m.box((0.12, 0.05, 0.05), (0.12, 0, 0.47), '#e8a030', 'srf_plaster', ch=0.01)


def hatch(m, x, z, w, h, col=GREEN):
    """A hayloft door."""
    n = 4
    for i in range(n):
        a = x - w / 2 + w * i / n
        m.bar(a + 0.006, a + w / n - 0.006, z, z + h, 0.05, col, 'srf_planks', jit=0.1)
    for zz in (z + h * 0.15, z + h * 0.85):
        m.bar(x - w / 2, x + w / 2, zz - 0.05, zz + 0.05, 0.04, mul(col, 0.8), 'srf_planks', y=-0.05)
    m.beam((x - w / 2 + 0.05, -0.065, z + h * 0.18), (x + w / 2 - 0.05, -0.065, z + h * 0.82), 0.03, 0.1, mul(col, 0.8), 'srf_planks', up=(0, -1, 0), ch=0.01)
    for s in (-1, 1):
        m.boss(x + s * (w / 2 + 0.06) - 0.06, x + s * (w / 2 + 0.06) + 0.06, z - 0.05, z + h + 0.05, 0.09, OAK, 'srf_timber', ch=0.02, grain='z')
    m.boss(x - w / 2 - 0.16, x + w / 2 + 0.16, z + h, z + h + 0.14, 0.11, OAK, 'srf_timber', ch=0.02)
    m.boss(x - w / 2 - 0.16, x + w / 2 + 0.16, z - 0.12, z, 0.13, OAK, 'srf_timber', ch=0.02)


def rope(m, a, b, r=0.018, col='#b99a62'):
    m.beam(a, b, r * 2, r * 2, col, 'srf_plaster', ch=0, caps=False)


def register(model):
    hearth = dict(remap=REMAP)

    # ============================================================ houses, 5.8 x 4.9
    @model('bld_house_hearthfolk', **hearth)
    def _(m):
        """A thatched cottage whose roof has been mended with the good tablecloth."""
        W, D, z0 = 4.5, 3.4, 2.0
        S = m.Slope(5.4, 4.8, 3.05, sag=0.32, puff=0.10, wave=0.07, seed=3, hip=0.55, hip_t=0.62)
        base(m, W, D, 0.62)
        top = lambda y: z0 + 3.05 * (1 - abs(y) / 2.4) - 0.22
        for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
            with m.wall(f, off):
                s = span / 2
                if f[1] == 'y':
                    m.panel(-s, s, 0.55, 2.75, LIME, 'srf_plaster', hue=LIME2, bulge=0.04)
                else:
                    m.panel(-s, s, 0.55, 2.3, LIME, 'srf_plaster', hue=LIME2, bulge=0.04)
                    m.panel(-s, s, 2.2, 4.4, LIME, 'srf_plaster', hue=LIME2, top=lambda y: max(2.3, min(3.95, top(y))))
                posts(m, (-s + 0.08, s - 0.08), 0.6, 2.6 if f[1] == 'y' else 2.5, w=0.26)
                rails(m, -s, s, (0.68, 2.36), h=0.2)
        with m.wall('-y', D / 2):
            m.door(0, 0.13, 0.98, 1.92, col='#4f7a52', frame=OAK3, arch=0.12, planks=4)
            m.window(-1.42, 1.5, 0.78, 0.8, frame=OAK3, shut='#4f7a52', box=FLOWERS)
            m.window(1.42, 1.5, 0.78, 0.8, frame=OAK3, shut='#4f7a52')
            m.part('pie', (1.42, -0.2, 1.12), CRUST, 'srf_plaster', s=0.62, grad=(0.75, 1.12))
            posts(m, (-0.78, 0.78), 0.6, 2.3, w=0.17)
        with m.wall('+y', D / 2):
            posts(m, (-0.75, 0.75), 0.6, 2.3)
            m.window(0, 1.55, 0.85, 0.8, frame=OAK3, shut='#4f7a52')
            brace(m, -2.05, 0.8, -0.85, 2.25); brace(m, 2.05, 0.8, 0.85, 2.25)
        with m.wall('-x', W / 2):
            posts(m, (0,), 2.4, 4.2); rails(m, -0.95, 0.95, (3.35,), h=0.16)
            m.window(0, 1.55, 0.85, 0.8, frame=OAK3, shut='#4f7a52', box=FLOWERS)
            brace(m, -1.4, 0.8, -0.65, 2.25); brace(m, 1.4, 0.8, 0.65, 2.25)
        m.thatch(S, (0, 0, z0), nx=12, col=STRAW, old=STRAW_OLD, moss=MOSS, mossy=0.45, scal=5)
        gingham(m, S, -1.95, -0.85, 0.24, 0.62, -1, 6, 6, off=0.13)
        # the dormer over the door, a small loaf of its own
        d = m.Slope(2.3, 2.0, 1.12, sag=0.06, puff=0.16, wave=0.03, seed=8)
        with m.wall('-y', D / 2 - 0.1):
            m.panel(-0.62, 0.62, 2.35, 4.0, LIME, 'srf_plaster', top=lambda x: 3.95 - abs(x) * 0.95, step=0.5)
            m.window(0, 3.02, 0.66, 0.62, frame=OAK3, curtain=None, sill=None)
        m.thatch(d, (0, -1.03, 2.98), rz=90, thick=0.24, nx=5, col=STRAW, old=STRAW_OLD, moss=MOSS, mossy=0.24, scal=3, ridge_w=0.3, rods=False, lip=0.06)
        # the chimney breast, stone, built onto the gable; the woodpile keeps warm beside it
        m.box((0.85, 1.35, 2.5), (2.42, 0.1, 1.25), STONE[1], 'srf_stone_rubble', ch=0.1, taper=0.86)
        with m.wall('+x', 2.86):
            m.stones(10, -0.5, 0.7, 0.05, 2.3, STONE, 'srf_stone_smooth', smin=0.26, smax=0.46, y=0.03, d=0.07)
        m.chimney(2.38, 0.1, 2.4, 5.35, 0.78, 0.95, STONE, body=STONE[1], stones=6, taper=0.82)
        for i in range(3):
            for j in range(3 - i):
                m.tube([(2.5 + 0.0, -1.45 + j * 0.24 + i * 0.12, 0.13 + i * 0.2), (2.85, -1.45 + j * 0.24 + i * 0.12, 0.13 + i * 0.2)], 0.12, '#8a6238', 'srf_timber', seg=6, jit=0.2)
        m.barrel(-2.55, -1.5, s=0.78)

    @model('bld_house_hearthfolk_b', remap={**REMAP, 'srf_shingle_wood': 'srf_planks'})
    def _(m):
        """Gable to the street, the upper floor leaning out over the door. The hen owns the chimney."""
        W, D = 3.6, 3.7
        cx = -0.0
        S = m.Slope(4.75, 4.9, 3.0, sag=0.26, puff=0.10, wave=0.07, seed=21, hip=0.75, hip_t=0.5)
        base(m, W, D - 0.3, 0.7)
        for f, span, off in (('-y', W, 1.7), ('+y', W, 1.7), ('+x', D - 0.3, W / 2), ('-x', D - 0.3, W / 2)):
            with m.wall(f, off):
                s = span / 2
                m.panel(-s, s, 0.6, 2.3, LIME2, 'srf_plaster', hue=LIME, bulge=0.04)
                posts(m, (-s + 0.09, s - 0.09), 0.65, 2.2, w=0.26)
        # the jetty: joist ends, then the wider upper room
        m.under(-2.12, 2.12, -2.08, 1.88, 2.27)
        for x in (-1.6, -0.8, 0, 0.8, 1.6):
            m.beam((x, -2.12, 2.18), (x, 1.9, 2.18), 0.18, 0.2, OAK2, ch=0.03)
        top = lambda x: 2.75 + 3.0 * (1 - abs(x) / 2.45) - 0.22
        for f, span, off in (('-y', 4.1, 2.0), ('+y', 4.1, 1.8), ('+x', 3.8, 2.05), ('-x', 3.8, 2.05)):
            with m.wall(f, off):
                s = span / 2
                if f[1] == 'y':
                    m.panel(-s, s, 2.28, 4.55, LIME, 'srf_plaster', hue=LIME2, bulge=0.035, top=lambda x: max(2.9, min(4.5, top(x))))
                    posts(m, (-s + 0.09, s - 0.09), 2.3, 3.2, w=0.22)
                    posts(m, (-0.62, 0.62), 2.4, 4.3, w=0.17)
                    rails(m, -s, s, (2.38, ), h=0.24, d=0.11); rails(m, -1.5, 1.5, (3.72,), h=0.16)
                    brace(m, -1.85, 2.5, -0.72, 3.6); brace(m, 1.85, 2.5, 0.72, 3.6)
                    m.window(0, 3.08, 0.86, 0.82, frame=OAK3, shut='#a8472f', box=FLOWERS if f == '-y' else None)
                else:
                    m.panel(-s, s, 2.28, 3.02, LIME, 'srf_plaster', hue=LIME2, bulge=0.035)
                    rails(m, -s, s, (2.38,), h=0.24, d=0.11); posts(m, (-0.6, 0.6), 2.4, 3.2, w=0.17)
        with m.wall('-y', 1.7):
            m.door(0, 0.13, 0.98, 1.88, col='#a8472f', frame=OAK3)
            m.window(-1.18, 1.42, 0.62, 0.74, frame=OAK3); m.window(1.18, 1.42, 0.62, 0.74, frame=OAK3)
        for f in ('-x', '+y'):
            with m.wall(f, 1.8 if f == '-x' else 1.7):
                m.window(0, 1.45, 0.8, 0.76, frame=OAK3, shut='#a8472f')
        m.thatch(S, (0, 0.02, 2.75), rz=90, nx=9, col=STRAW, old=STRAW_OLD, moss=MOSS, mossy=0.33, scal=4)
        # lean-to on the side for the hens, with nest holes and a ramp
        with m.wall('+x', 1.8):
            Sx = m.Slope(3.0, 2.5, 0.75, sag=0.04, puff=0.0, wave=0.02, seed=5)
            m.under(-1.25, 1.25, -0.72, 0.0, 0.07)
            m.panel(-1.25, 1.25, 0.0, 1.55, '#8a6238', 'srf_planks', y=-0.72, bulge=0.0, step=1.2)
            for s in (-1, 1):
                q = [(s * 1.25, -0.72, 0), (s * 1.25, 0, 0), (s * 1.25, 0, 2.05), (s * 1.25, -0.72, 1.55)]
                m.poly(q[::s], '#7a5530', 'srf_planks')
            for i, x in enumerate((-0.8, 0.0, 0.8)):
                m.boss(x - 0.26, x + 0.26, 0.72, 1.22, 0.07, OAK2, 'srf_timber', y=-0.72, ch=0.03)
                m.boss(x - 0.19, x + 0.19, 0.79, 1.15, 0.01, '#2c1d12', 'srf_timber', y=-0.79, ch=0.002)
            m.blob(0.15, (0.8, -0.83, 0.88), '#e8dcc4', 'srf_plaster', s=(0.8, 0.8, 1.05))
            m.blob(0.15, (-0.86, -0.83, 0.88), '#d9a878', 'srf_plaster', s=(0.8, 0.8, 1.05))
            m.slabs(Sx, (0, 0.18, 1.42), ('#8f7a5a', '#7d6a4c', '#a08a64'), 'srf_shingle_wood', wid=0.42, sides=(-1,), verge=None, gone=0.0, mossy=0.30, thick=0.05)
        m.chimney(-1.15, 0.85, 3.6, 5.75, 0.72, 0.72, STONE, body=STONE[1], stones=5, pots=0)
        m.lathe([(0.0, 0.0), (0.36, 0.0), (0.46, 0.14), (0.4, 0.2), (0.26, 0.1), (0, 0.08)], (-1.15, 0.85, 5.96), '#a8843f', 'srf_thatch', seg=9, jit=0.1)
        hen(m, (-1.15, 0.85, 6.02), rz=-60, s=0.95)
        m.barrel(-2.2, -1.45, s=0.8)
        m.sack(-2.3, -0.75, s=0.85, rz=30)

    @model('bld_house_hearthfolk_c', **hearth)
    def _(m):
        """Fieldstone below, a cat-slide roof of split shingles patched with flour sacks, a wheel of cheese on the hoist."""
        W, D = 4.7, 3.5
        Z = 2.15
        S = m.Slope(5.5, 4.75, 2.75, sag=0.22, puff=0.03, wave=0.05, seed=31, skew=-0.35)
        for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
            with m.wall(f, off):
                s = span / 2
                gab = f[1] == 'x'
                m.panel(-s, s, 0, 2.55 if not gab else 2.3, STONE[0], 'srf_stone_rubble', hue=STONE[3], bulge=0.05, stain=0.2)
                m.stones(8 if not gab else 6, -s, s, 0.05, 2.2, STONE, 'srf_stone_smooth', smin=0.3, smax=0.55, d=0.08, avoid=((-0.85, 0.85, 0, 2.5), (-1.95, -0.95, 0.85, 2.0), (0.95, 1.95, 0.85, 2.0)))
                m.quoins(2.3, -s - 0.02, 0, STONE, 'srf_stone_smooth', side=1); m.quoins(2.3, s + 0.02, 0, STONE, 'srf_stone_smooth', side=-1)
                if gab:
                    sg = 1 if f == '+x' else -1
                    tp = lambda y: Z + 2.75 * (1 - abs(y + sg * 0.35 * 0) / 2.38) - 0.16
                    m.panel(-s, s, 2.2, 4.6, '#9a7446', 'srf_planks', top=lambda y: max(2.3, min(4.5, tp(y))), bulge=0.0, stain=0.2, step=0.6)
                    posts(m, [-1.2 + 0.4 * i for i in range(7) if i != 3], 2.3, 2.9, w=0.05, d=0.03, col=OAK2)
                    rails(m, -s, s, (2.3,), h=0.2, d=0.1)
                    m.window(0, 3.2, 0.6, 0.6, frame=OAK3, curtain=None)
                    m.window(0, 1.35, 0.8, 0.75, frame=OAK3, shut='#3f6f7a')
        with m.wall('-y', D / 2):
            m.door(0, 0.13, 1.0, 1.9, col='#3f6f7a', frame=OAK3, arch=0.14)
            m.window(-1.45, 1.42, 0.78, 0.78, frame=OAK3, shut='#3f6f7a', box=FLOWERS)
            m.window(1.45, 1.42, 0.78, 0.78, frame=OAK3, shut='#3f6f7a')
        with m.wall('+y', D / 2):
            m.window(-1.1, 1.4, 0.8, 0.75, frame=OAK3, shut='#3f6f7a'); m.window(1.1, 1.4, 0.8, 0.75, frame=OAK3, shut='#3f6f7a')
        wood = ('#8d7452', '#7a6344', '#a0875e', '#86704f', '#6f5a40')
        m.slabs(S, (0, 0, Z), wood, 'srf_shingle_wood', wid=0.42, ridge='#6f5a40', mossy=0.42, moss=MOSS, gone=0.025, slip=0.08, verge=OAK3)
        # flour sacks, tacked over the leaks
        for x, t, w, h, side, c in ((-1.75, 0.38, 0.95, 0.26, -1, '#e2cfa6'), (1.9, 0.62, 0.8, 0.22, -1, '#d8c096'), (0.9, 0.35, 1.1, 0.28, 1, '#e2cfa6'), (-1.6, 0.68, 0.8, 0.22, 1, '#cdb48a')):
            f = lambda u, v: Vector((0, 0, Z)) + S((x - w / 2 + w * u + 0.05 * v) / (S.L / 2), t - h / 2 + h * v, side, 0.085 + 0.02 * math.sin(6 * u + 5 * v))
            c = mix(c, '#b89a66', 0.35)
            m.sheet(f, 5, 4, w, 0.8, lambda u, v, c=c: mul(c, 0.84 + 0.24 * ns(u * 4 + x, v * 5) - (0.16 if min(u, v, 1 - u, 1 - v) < 0.05 else 0)), 'srf_cloth', flip=side > 0)
            q = [f(0.5 + 0.2 * math.cos(TAU * i / 8), 0.5 + 0.2 * math.sin(TAU * i / 8)) + Vector((0, side * 0.012, 0.02)) for i in range(8)]
            m.poly(q if side < 0 else q[::-1], mix(RED, c, 0.35), 'srf_cloth')
            for u, v in ((0.04, 0.06), (0.96, 0.06), (0.04, 0.94), (0.96, 0.94)):
                p = f(u, v)
                m.beam(p, p + Vector((0, side * 0.05, 0.09)), 0.06, 0.06, OAK2, ch=0)
        # the loft gable over the door, with the hoist
        d = m.Slope(2.0, 2.5, 1.35, sag=0.05, puff=0.02, wave=0.02, seed=9)
        with m.wall('-y', D / 2 + 0.05):
            m.panel(-0.95, 0.95, 2.35, 4.5, '#a07a4a', 'srf_planks', top=lambda x: 4.42 - abs(x) * 1.08, bulge=0, step=0.6)
            hatch(m, 0, 2.72, 0.85, 0.95, '#3f6f7a')
        m.slabs(d, (0, -1.4, 3.2), wood, 'srf_shingle_wood', wid=0.42, ridge='#6f5a40', mossy=0.30, moss=MOSS, rz=90, verge=OAK3, barge=(0.08, 0.2))
        m.beam((0, -2.75, 4.18), (0, -1.2, 4.18), 0.15, 0.17, OAK2)
        m.part('pulley', (0, -2.55, 4.02), OAK3, 'srf_timber', s=0.8)
        rope(m, (0, -2.56, 4.0), (0, -2.56, 3.42))
        m.part('cheese', (0, -2.5, 3.0), '#eab93e', 'srf_plaster', rot=(82, 0, 20), s=0.72)
        m.chimney(1.75, 0.75, 3.1, 5.4, 0.7, 0.7, STONE, body=STONE[3], stones=5)
        m.sack(-2.55, -1.35, s=0.9, rz=20); m.sack(-2.5, -0.8, s=0.8, rz=70)
        m.crate(2.62, -1.25, 0, 0.55, 0.8, 0.4, fill=('#d9742c', '#e08a34'), n=(2, 3))

    # ============================================================ the farm shop, 10.4 x 7.6
    def farmshop(m, second=False):
        straw = '#c9a468' if second else STRAW
        GREEN = '#a83e2c' if second else '#5f8246'
        W, D, cy = 8.6, 5.1, 0.55
        z0 = 2.7
        S = m.Slope(10.1, 6.5, 3.75, sag=0.42, puff=0.09, wave=0.09, seed=41, hip=1.25, hip_t=0.48)
        with m.at((0, cy, 0)):
            base(m, W, D, 0.75, n=2)
            top = lambda y: z0 + 3.75 * (1 - abs(y) / 3.25) - 0.25
            for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
                with m.wall(f, off):
                    s = span / 2
                    m.panel(-s, s, 0.7, 3.3, LIME, 'srf_plaster', hue=LIME2, bulge=0.04, step=0.85)
                    posts(m, (-s + 0.1, s - 0.1), 0.75, 3.2, w=0.3)
                    rails(m, -s, s, (0.82, 2.95), h=0.24, d=0.1)
                    if f[1] == 'x':
                        m.panel(-s, s, 3.2, 4.6, LIME, 'srf_plaster', hue=LIME2, top=lambda y: max(3.25, min(4.45, top(y))))
                        posts(m, (-0.95, 0.95), 0.8, 2.9)
                        brace(m, -2.3, 1.0, -1.05, 2.8); brace(m, 2.3, 1.0, 1.05, 2.8)
                        m.window(0, 1.85, 1.0, 1.0, frame=OAK3, shut=GREEN, box=FLOWERS)
                        m.window(0, 3.65, 0.66, 0.6, frame=OAK3, curtain=None, sill=None)
                    if f == '+y':
                        posts(m, (-2.6, -0.9, 0.9, 2.6), 0.8, 2.9)
                        m.window(-1.75, 1.85, 0.95, 0.95, frame=OAK3, shut=GREEN); m.window(1.75, 1.85, 0.95, 0.95, frame=OAK3, shut=GREEN)
                        m.door(0, 0.13, 0.95, 1.95, col=GREEN, frame=OAK3, pane=False)
                        brace(m, -4.0, 1.0, -2.75, 2.8); brace(m, 4.0, 1.0, 2.75, 2.8)
            m.thatch(S, (0, 0, z0), thick=0.42, nx=10, col=straw, old=STRAW_OLD, moss=MOSS, mossy=0.36, scal=8, ridge_w=0.75, lip=0.1)
            with m.wall('-y', D / 2):
                for s in (-1, 1):
                    m.window(s * 2.85, 1.85, 1.95, 1.15, frame=OAK3, mull=(4, 2), curtain=None)
                    posts(m, (s * 1.35,), 0.8, 2.9)
                m.door(0, 0.16, 1.3, 2.1, col='#8a4a2c', frame=OAK3, planks=5)
        # the porch: the hayloft leans out over the door on two posts
        fy = -2.75
        for s in (-1, 1):
            m.box((0.5, 0.5, 0.4), (s * 1.35, fy, 0.2), STONE[2], 'srf_stone_smooth', ch=0.07)
            m.beam((s * 1.35, fy, 0.35), (s * 1.35, fy, 2.75), 0.27, 0.27, OAK, ch=0.045)
            m.beam((s * 1.35, fy + 0.02, 2.05), (s * 0.55, fy + 0.02, 2.72), 0.14, 0.16, OAK2, bow=(-s * 0.08, 0, -0.08), up=(0, 1, 0))
            m.beam((s * 1.35, fy, 2.75), (s * 1.35, -1.9, 2.75), 0.22, 0.24, OAK)
        with m.wall('-y', -fy + 0.05):
            t = lambda x: 3.55 + 2.85 * (1 - abs(x) / 2.3) - 0.25
            m.panel(-1.65, 1.65, 2.75, 5.7, LIME2, 'srf_plaster', hue=LIME, top=lambda x: max(3.3, min(5.5, t(x))), bulge=0.03, step=0.6)
            rails(m, -1.75, 1.75, (2.82,), h=0.28, d=0.13); rails(m, -1.2, 1.2, (4.62,), h=0.17)
            posts(m, (-1.56, 1.56), 2.9, 3.7, w=0.2); posts(m, (-0.72, 0.72), 2.95, 5.0, w=0.17)
            brace(m, -1.45, 3.0, -0.8, 4.5); brace(m, 1.45, 3.0, 0.8, 4.5)
            hatch(m, 0, 3.12, 1.05, 1.3, GREEN)
        for s in (-1, 1):
            with m.wall('+x' if s > 0 else '-x', 1.65):
                a = (fy - 0.05) * s
                xs = sorted((a, -1.6 * s))
                m.panel(xs[0], xs[1], 2.75, 3.75, LIME2, 'srf_plaster', step=0.7)
        P = m.Slope(4.7, 4.6, 2.85, sag=0.12, puff=0.11, wave=0.05, seed=47, hip=0.55, hip_t=0.62)
        m.thatch(P, (0, -1.1, 3.55), rz=90, thick=0.34, nx=5, col=mul(straw, 1.05), old=STRAW_OLD, moss=MOSS, mossy=0.21, scal=4, ridge_w=0.6)
        # the hoist and today's pumpkin
        m.beam((0, -3.95, 4.86), (0, -1.6, 4.86), 0.2, 0.22, OAK2)
        m.part('pulley', (0, -3.72, 4.66), OAK3, 'srf_timber')
        rope(m, (0, -3.72, 4.6), (0, -3.72, 3.75))
        if second:
            m.part('cheese', (0, -3.72, 3.35), '#e2a73a', 'srf_plaster', rot=(82, 0, 10), s=0.95)
        else:
            pr = [(0.0, 0.0), (0.24, 0.02), (0.42, 0.18), (0.44, 0.36), (0.3, 0.54), (0.1, 0.56), (0.0, 0.5)]
            m.lathe(pr[1:-1], (0, -3.72, 3.08), '#dd7a26', 'srf_plaster', seg=12)
            for a in range(5):
                m.tube([(math.cos(a * TAU / 5) * r, math.sin(a * TAU / 5) * r - 3.72, 3.08 + z) for r, z in ((0.45, 0.16), (0.45, 0.4), (0.12, 0.6))], 0.06, '#e88f36', 'srf_plaster', seg=3, caps=False)
            m.beam((0, -3.72, 3.6), (0.03, -3.7, 3.8), 0.09, 0.09, '#5f7a34', 'srf_plaster')
        # awnings and the stall under each: the market is the shop front
        for s in (-1, 1):
            m.awning(s * 3.0, 2.72, 2.75, 1.4, 0.62, (('#3f7fa0' if s < 0 else '#d29a2e') if second else (GREEN if s < 0 else RED), CREAM), y=-1.98, n=7, posts=OAK2)
            fills = ((('#7fae4a', '#93bd58'), ('#d8432e', '#e25a3a'), ('#e8b83a', '#f0ca54')), (('#dd7a26', '#e88f36'), ('#8a4a8c', '#7a3f80'), ('#b8c860', '#a8bc50')))[s > 0]
            for i, x in enumerate((-0.92, 0.0, 0.92)):
                m.crate(s * 3.0 + x, -2.8, 0.62, 0.86, 0.78, 0.26, tilt=20, fill=fills[i], n=(3, 2))
            for x in (-1.25, 1.25):
                m.box((0.12, 0.8, 0.6), (s * 3.0 + x, -2.8, 0.3), OAK2, 'srf_planks', ch=0.02)
            m.box((2.7, 0.1, 0.5), (s * 3.0, -3.08, 0.32), '#a5794a', 'srf_planks', ch=0.02)
        m.lantern(0.95, -2.85, 2.2, s=1.1)
        # the great scales on the front ridge
        with m.at((0, -1.75, 6.05), rz=0):
          if second:        # the prize loaf, slashed and glazed, on a peel
            m.beam((0, 0, -0.3), (0, 0, 0.42), 0.16, 0.16, OAK3, ch=0.03)
            m.box((2.3, 1.0, 0.12), (0, 0, 0.45), OAK2, 'srf_planks', ch=0.03)
            m.part('loaf_big', (0, 0, 0.85), CRUST, 'srf_plaster', s=(1.05, 1.0, 0.95), grad=(0.7, 1.2))
          else:
              m.beam((0, 0, -0.2), (0, 0, 1.25), 0.15, 0.15, OAK3, ch=0.03)
              m.part('beam_scale', (0, 0, 1.25), '#c98f35', 'srf_plaster', rot=(0, -9, 0), s=(1.12, 1.6, 1.3))
              for s, dz in ((-1, -0.19), (1, 0.19)):
                  x = s * 1.24
                  for a in range(3):
                      q = a * TAU / 3
                      rope(m, (x, 0, 1.25 + dz), (x + math.cos(q) * 0.44, math.sin(q) * 0.44, 0.52 + dz), r=0.016, col='#8a6a2c')
                  m.part('pan', (x, 0, 0.4 + dz), '#e0ad3e', 'srf_plaster', s=1.08)
              m.part('loaf', (-1.24, 0, 0.42), CRUST, 'srf_plaster', s=1.35, grad=(0.8, 1.2), rz=20)
              hen(m, (1.24, 0, 0.66), rz=180, s=1.05)
        m.chimney(-2.9, 1.5, 4.6, 7.4, 0.95, 0.95, STONE, body=STONE[1], stones=2, pots=1)
        # round the sides: hay, sacks, a millstone leaned on the wall
        m.part('millstone', (4.72, 1.6, 0.6), STONE[2], 'srf_stone_smooth', rot=(0, 74, 0), s=0.95)
        for x, y, r, s in ((-4.72, -0.8, 10, 1.0), (-4.75, -0.2, 60, 0.92))[:1]:
            m.sack(x, y, 0 if s > 0.9 else 0.5, s=s, rz=r)
        m.barrel(4.75, -0.9)

    @model('bld_store_hearthfolk', **hearth)
    def _(m):
        """Crumbton's farm shop. The scales on the ridge weigh a loaf against a hen: fair weight, in all winds."""
        farmshop(m)

    @model('bld_store_hearthfolk_b', **hearth)
    def _(m):
        """The other farm shop: older straw, red shutters, a wheel of cheese on the hoist and the prize loaf on the ridge."""
        farmshop(m, True)

    # ============================================================ Crumbton: the mill and bakery, 13.6 x 7.2
    @model('bld_capital_hearthfolk', remap={**REMAP, 'srf_planks': 'srf_timber', 'glow_fire': 'glow_warm'})
    def _(m):
        """The mill that feeds the Vale. Its wheel is hung with shopping baskets: nobody ever brought them back."""
        # --- the mill: stone below, two framed floors, a steep hipped hat
        mx, my, W, D = -0.25, 0.55, 4.4, 4.6
        m.under(mx - 2.2, mx + 2.2, my - 2.3, my + 2.3, 0.07); m.under(mx - 2.4, mx + 2.4, my - 2.5, my + 2.5, 2.45)
        with m.at((mx, my, 0)):
            for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
                with m.wall(f, off):
                    s = span / 2
                    m.panel(-s, s, 0, 2.5, STONE[0], 'srf_stone_rubble', hue=STONE[3], bulge=0.05, stain=0.2, step=0.8)
                    if f in ('-y', '+y', '+x'):
                        m.stones(3, -s, s, 0.1, 2.3, STONE, 'srf_stone_smooth', smin=0.34, smax=0.6, d=0.09, avoid=((-0.95, 0.95, 0, 2.6),))
                    m.quoins(2.4, -s - 0.03, 0, STONE, 'srf_stone_smooth', side=1, h=0.6, a=0.56, b=0.36); m.quoins(2.4, s + 0.03, 0, STONE, 'srf_stone_smooth', side=-1, h=0.6, a=0.56, b=0.36)
            W2, D2 = 4.8, 5.0
            Z = 5.35
            top = lambda y: Z + 3.95 * (1 - abs(y) / 2.85) - 0.3
            for f, span, off in (('-y', W2, D2 / 2), ('+y', W2, D2 / 2), ('+x', D2, W2 / 2), ('-x', D2, W2 / 2)):
                with m.wall(f, off):
                    s = span / 2
                    m.panel(-s, s, 2.45, 5.8, LIME, 'srf_plaster', hue=LIME2, bulge=0.04, step=0.9)
                    posts(m, (-s + 0.11, s - 0.11), 2.55, 5.7, w=0.28)
                    rails(m, -s, s, (2.58,), h=0.32, d=0.14); rails(m, -s, s, (4.0,), h=0.2)
                    posts(m, (-0.72, 0.72), 2.7, 5.7)
                    if f[1] == 'x':
                        brace(m, -s + 0.25, 2.8, -0.8, 3.9); brace(m, s - 0.25, 2.8, 0.8, 3.9)
                        if f == '+x':
                            m.window(0, 3.3, 0.85, 0.85, frame=OAK3, shut=GREEN)
                        m.window(0, 4.75, 0.8, 0.8, frame=OAK3)
                        m.panel(-s, s, 5.7, 6.9, LIME, 'srf_plaster', hue=LIME2, top=lambda y: max(5.72, min(6.85, Z + 3.95 * (1 - abs(y) / 2.87) - 0.1)), step=0.6)
                        rails(m, -1.9, 1.9, (5.75,), h=0.2)
                    else:
                        brace(m, -s + 0.25, 4.15, -0.8, 5.3); brace(m, s - 0.25, 4.15, 0.8, 5.3)
                        for x in (-1.5, 1.5):
                            m.window(x, 3.32, 0.72, 0.82, frame=OAK3, shut=GREEN, box=FLOWERS if f == '-y' else None)
                        if f == '+y':
                            m.window(0, 3.32, 0.85, 0.85, frame=OAK3); m.window(0, 4.75, 0.8, 0.8, frame=OAK3)
            for x in (-2.0, 0, 2.0):
                m.beam((x, -2.75, 2.36), (x, -2.3, 2.36), 0.2, 0.22, OAK2)
            S = m.Slope(5.4, 5.75, 3.95, sag=0.22, puff=0.11, wave=0.08, seed=61, hip=1.55, hip_t=0.3)
            m.thatch(S, (0, 0, Z), inner=3, thick=0.42, nx=10, col=STRAW, old=STRAW_OLD, moss=MOSS, mossy=0.36, scal=4, ridge_w=0.7, lip=0.1)
            with m.wall('-y', D / 2):
                m.door(0.25, 0.16, 1.35, 2.1, col='#7a4a2c', frame=OAK3, arch=0.16, planks=5)
                m.lantern(1.25, -0.42, 1.95, arm=0.4)
        # the lucam: the hoist room hanging out of the roof, flour going up
        with m.at((mx, -0.1, 0.25)):
            with m.wall('-y', 2.45):
                m.panel(-0.75, 0.75, 4.35, 7.0, '#a07a4a', 'srf_planks', top=lambda x: 6.75 - abs(x) * 0.95, bulge=0, step=0.7, stain=0.2)
                hatch(m, 0, 4.72, 0.85, 1.15, GREEN)
                m.boss(-0.8, 0.8, 4.3, 4.5, 0.12, OAK, 'srf_timber', ch=0.03)
            for s in (-1, 1):
                with m.wall('+x' if s > 0 else '-x', 0.75):
                    xs = sorted((-2.45 * s, -1.2 * s))
                    m.panel(xs[0], xs[1], 4.35, 6.05, '#94703f', 'srf_planks', bulge=0, step=0.8, stain=0.2)
                m.beam((s * 0.6, -2.4, 4.35), (s * 0.6, -1.7, 3.55), 0.15, 0.17, OAK2)
            m.poly([(-0.75, -1.2, 4.35), (0.75, -1.2, 4.35), (0.75, -2.45, 4.35), (-0.75, -2.45, 4.35)], '#6b4a28', 'srf_planks')
            L = m.Slope(3.0, 2.3, 1.15, sag=0.05, puff=0.14, wave=0.03, seed=66)
            m.thatch(L, (0, -1.35, 5.72), inner=2, rz=90, thick=0.26, nx=5, col=mul(STRAW, 1.05), old=STRAW_OLD, moss=MOSS, mossy=0.18, scal=3, ridge_w=0.36, rods=False, lip=0.07)
            m.beam((0, -3.35, 6.0), (0, -1.8, 6.0), 0.17, 0.19, OAK2)
            m.part('pulley', (0, -3.15, 5.82), OAK3, 'srf_timber', s=0.9)
            rope(m, (0, -3.15, 5.8), (0, -3.15, 3.9))
            m.sack(0, -3.15, 3.35, s=0.95)
        # --- the bakery, low and warm, its oven a brick dome like a proud loaf
        bx, by = -4.05, 0.7
        with m.at((bx, by, 0)):
            m.under(-1.78, 1.7, -2.03, 2.03, 0.07)
            base(m, 3.4, 3.9, 0.7, n=5, skip=('+x',))
            for f, span, off in (('-y', 3.4, 1.95), ('+y', 3.4, 1.95), ('-x', 3.9, 1.7)):
                with m.wall(f, off):
                    s = span / 2
                    m.panel(-s, s, 0.65, 2.9, LIME2, 'srf_plaster', hue=LIME, bulge=0.04)
                    posts(m, (-s + 0.1, s - 0.1), 0.7, 2.7, w=0.26); rails(m, -s, s, (0.78, 2.6), h=0.2)
                    if f == '-x':
                        m.panel(-s, s, 2.85, 3.9, LIME2, 'srf_plaster', hue=LIME, top=lambda y: max(2.87, min(3.7, 2.3 + 2.1 * (1 - abs(y) / 2.45) - 0.05)), step=0.6)
                        m.window(-0.85, 1.7, 0.8, 0.85, frame=OAK3, shut=RED); brace(m, -1.75, 0.95, -1.45, 2.45)
                    if f == '+y':
                        m.window(0, 1.7, 0.95, 0.9, frame=OAK3, shut=RED); brace(m, -1.5, 0.95, -0.7, 2.45); brace(m, 1.5, 0.95, 0.7, 2.45)
            with m.wall('-y', 1.95):
                m.window(0.45, 1.75, 1.7, 1.0, frame=OAK3, mull=(4, 2))
                m.awning(0.45, 2.62, 2.2, 1.15, 0.5, (GOLD, CREAM), n=5)
                m.boss(-0.5, 1.4, 0.95, 1.08, 0.55, '#a5794a', 'srf_planks', ch=0.03)
                for i in range(5):
                    m.part('loaf', (-0.28 + i * 0.37, -0.34, 1.18), (CRUST, CRUST2)[i % 2], 'srf_plaster', rz=78 + i * 5, s=0.72, grad=(0.75, 1.18))
            BS = m.Slope(4.4, 4.9, 2.1, sag=0.2, puff=0.12, wave=0.07, seed=71, hip=0.7, hip_t=0.45)
            m.thatch(BS, (0.25, 0, 2.3), thick=0.36, nx=8, col=mul(STRAW, 0.97), old=STRAW_OLD, moss=MOSS, mossy=0.51, scal=4, ridge_w=0.55, ends=True)
        BR = ('#a8563a', '#934a32', '#b8684a', '#8a4630')
        with m.at((-5.25, -1.75, 0)):
            m.under(-1.5, 1.5, -0.62, 0.62, 0.07); m.under(-1.1, 1.1, -1.1, 1.1, 0.07); m.under(-0.62, 0.62, -1.5, 1.5, 0.07)
            def dome(u, v):
                a = u * TAU - math.pi / 2
                r = 1.42 * math.cos(v * math.pi / 2 * 0.93) ** 0.55
                return (math.cos(a) * r, math.sin(a) * r, 0.75 + 1.6 * math.sin(v * math.pi / 2))
            m.sheet(dome, 16, 6, 8.9, 2.6, lambda u, v: mix(BR[int(u * 16) % 4], '#d08a5a', v * 0.35), 'srf_stone_rubble')
            m.lathe([(1.5, 0.0), (1.55, 0.35), (1.46, 0.78)], (0, 0, 0), STONE[1], 'srf_stone_rubble', seg=16, jit=0)
            for k in range(18):
                a, v = m.r.uniform(0, TAU), m.r.uniform(0.08, 0.72)
                p = Vector(dome(a / TAU, v)); n = Vector((p.x, p.y, (p.z - 0.75) * 0.8)).normalized()
                with m.at(p, rot=(0, 0, math.degrees(math.atan2(n.y, n.x)) + 90)):
                    m.boss(-0.16, 0.16, -0.08, 0.08, 0.05, m.r.choice(BR), 'srf_stone_smooth', ch=0.02, wob=0.01, jit=0.15)
            with m.wall('-y', 1.28):
                m.boss(-0.62, 0.62, 0.6, 0.8, 0.5, STONE[2], 'srf_stone_smooth', ch=0.05)
                m.poly([(-0.42, -0.14, 0.8), (0.42, -0.14, 0.8), (0.42, -0.14, 1.12), (0.28, -0.14, 1.36), (0, -0.14, 1.46), (-0.28, -0.14, 1.36), (-0.42, -0.14, 1.12)], '#ff8a2a', 'glow_warm')
                path = [(math.cos(a) * 0.55, -0.12, 0.98 + math.sin(a) * 0.6) for a in [math.pi - math.pi * i / 8 for i in range(9)]]
                m.sweep([(-0.55, -0.12, 0.75)] + path + [(0.55, -0.12, 0.75)], m.oct(0.36, 0.22, 0.04), BR[2], 'srf_stone_rubble', up=(0, -1, 0))
                m.boss(-0.3, 0.3, 0.8, 0.95, 0.1, '#6b3a20', 'srf_timber', y=-0.12)
            m.beam((1.15, -1.55, 0.05), (0.75, -1.2, 2.1), 0.05, 0.07, OAK2, ch=0.01)
            m.box((0.36, 0.05, 0.5), (0.72, -1.17, 2.28), OAK2, rot=(-10, 0, 40), ch=0.015)
        m.chimney(-5.25, -1.55, 2.2, 4.3, 0.66, 0.66, BR, body=BR[1], stones=5, smoke=True)
        # --- the wheelhouse behind the wheel
        wx = 4.45
        with m.at((wx, 1.75, 0)):
            m.under(-2.1, 2.1, -1.6, 1.6, 0.07)
            for f, span, off in (('-y', 4.2, 1.6), ('+y', 4.2, 1.6), ('+x', 3.2, 2.1)):
                with m.wall(f, off):
                    s = span / 2
                    m.panel(-s - (0.45 if f == '-y' else 0), s + (0.45 if f == '+y' else 0), 0, 3.0 if f[1] == 'y' else 2.9, STONE[1], 'srf_stone_rubble', hue=STONE[3], bulge=0.05, stain=0.2, step=0.8)
                    m.stones(4, -s, s, 0.1, 2.6, STONE, 'srf_stone_smooth', smin=0.34, smax=0.6, d=0.09, avoid=((-0.7, 0.7, 0.8, 2.6),))
                    if f != '+y':
                        m.quoins(2.6, s + 0.03, 0, STONE, 'srf_stone_smooth', side=-1, h=0.5)
                    if f != '-y':
                        m.window(0, 1.7, 0.85, 0.85, frame=OAK3, shut=GREEN)
            WS = m.Slope(5.0, 4.3, 1.75, sag=0.12, puff=0.04, wave=0.04, seed=77)
            m.slabs(WS, (-0.1, 0, 2.6), ('#8d7452', '#7a6344', '#a0875e', '#6f5a40'), 'srf_timber', wid=0.46, ridge='#6f5a40', mossy=0.42, moss=MOSS, verge=OAK3)
            with m.wall('+x', 2.1):
                m.panel(-1.5, 1.5, 2.85, 4.2, '#94703f', 'srf_planks', top=lambda y: max(2.9, 4.2 - abs(y) * 0.82), bulge=0, step=0.7)
        # --- the wheel, face to the street, in its stone race
        wy, wz, R = -1.95, 2.5, 2.3
        for y in (wy - 0.42, wy + 0.42):
            m.part('mill_rim', (wx, y, wz), OAK2, 'srf_timber', grad=(0.7, 1.12), edge=0.1, rot=(0, 11, 0))
        m.part('mill_hub', (wx, wy, wz), '#4c4a4c', 'srf_timber', s=(1, 1.05, 1))
        for k in range(12):
            a = TAU * k / 12 + 0.2
            c, s = math.cos(a), math.sin(a)
            m.beam((wx + c * 2.0, wy, wz + s * 2.0), (wx + c * 2.28, wy, wz + s * 2.28), 0.95, 0.05, OAK, up=(-s, 0, c), ch=0)
        cols = ('#c8452f', '#3f7fa0', '#5f8246', '#e0ad3e')
        for k in range(8):
            a = TAU * (k + 0.5) / 8
            p = (wx + math.cos(a) * (R + 0.02), wy, wz + math.sin(a) * (R + 0.02))
            if p[2] < 0.75:
                continue
            tip = -math.degrees(math.cos(a)) * 0.35
            m.basket((p[0], p[1], p[2] - 0.34), cols[k % 4], rot=(0, tip, 0), s=(1.15, 1.3, 1.25))
        for s in (-1, 1):
            m.box((4.5, 0.36, 0.62), (4.5, wy + s * 0.95, 0.3), STONE[2], 'srf_stone_smooth', ch=0.07)
        with m.wall('-y', -wy + 1.13):
            m.stones(9, 2.3, 6.7, 0.0, 0.6, STONE, 'srf_stone_smooth', smin=0.3, smax=0.6, d=0.08)
        water = lambda u, v: mix('#2f6a78', '#d6ecea', min(1.0, max(0, 0.9 * ns(u * 11, v * 5) - 0.25 + (0.75 if abs(u - 0.5) < 0.16 else 0.0) + (0.5 if min(v, 1 - v) < 0.1 else 0.0))))
        m.under(2.25, 6.75, wy - 0.8, wy + 0.8, 0.34)
        m.sheet(lambda u, v: (2.25 + 4.5 * u, wy + 0.8 - 1.6 * v, 0.42 + 0.05 * ns(u * 6, v * 5)), 9, 3, 4.5, 1.6, water, 'water', flip=True)
        # the flume over the wheel, on trestles, and the water it lets go
        fz = 5.0
        m.under(4.62, 6.8, wy - 0.36, wy + 0.36, fz + 0.21)
        m.poly([(4.7, wy - 0.42, fz), (6.8, wy - 0.42, fz + 0.06), (6.8, wy + 0.42, fz + 0.06), (4.7, wy + 0.42, fz)], '#6b4a28', 'srf_timber')
        m.poly([(4.7, wy + 0.42, fz - 0.05), (6.8, wy + 0.42, fz), (6.8, wy - 0.42, fz), (4.7, wy - 0.42, fz - 0.05)], '#4b3218', 'srf_timber')
        for s in (-1, 1):
            m.beam((4.6, wy + s * 0.45, fz + 0.14), (6.8, wy + s * 0.45, fz + 0.2), 0.1, 0.42, OAK2)
        for x in (6.55,):
            for s in (-1, 1):
                m.beam((x + 0.1, wy + s * 0.62, 0), (x, wy + s * 0.4, fz), 0.18, 0.18, OAK)
            m.beam((x, wy - 0.7, fz - 0.12), (x, wy + 0.7, fz - 0.12), 0.18, 0.2, OAK)
            m.beam((x + 0.05, wy - 0.55, 1.2), (x + 0.02, wy + 0.45, 3.6), 0.1, 0.14, OAK2)
        m.sheet(lambda u, v: (6.78 - 2.1 * u, wy - 0.36 + 0.72 * v, fz + 0.24 + 0.02 * ns(u * 5, v * 4)), 6, 2, 2.1, 0.7, water, 'water', flip=True)
        m.sheet(lambda u, v: (4.68 - 0.42 * math.sin(v * 1.5), wy + 0.36 - 0.72 * u, fz + 0.24 - 1.0 * v ** 1.6), 3, 4, 0.7, 1.2, lambda u, v: mix('#7fc0cc', '#f2fbfa', v), 'water')
        m.sheet(lambda u, v: (4.68 - 0.42 * math.sin(v * 1.5), wy - 0.36 + 0.72 * u, fz + 0.23 - 1.0 * v ** 1.6), 3, 4, 0.7, 1.2, lambda u, v: mix('#7fc0cc', '#f2fbfa', v), 'water')
        # flour sacks by the door, a hand cart of loaves
        for x, y, r, z, s in ((1.75, -2.35, 20, 0, 1),):
            m.sack(x, y, z, s=s, rz=r)
        m.barrel(-2.35, -2.3, s=0.95); m.crate(-2.35, -3.0, 0, 0.75, 0.6, 0.4, rz=8, fill=(CRUST, CRUST2), n=(3, 2))
